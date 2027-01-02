#!/usr/bin/env python3
"""Chooses among the candidate recordings fetch.py gathered, by listening to them.

  find.py [name ...]     writes sources.json: for each sound, the recordings and the cuts taken from them

Two listeners judge each cut: CLAP (does it match the description?) and an AudioSet tagger
(is it that kind of sound, and is it free of music, traffic and chatter?). Neither ships with the game.
"""
import json, math, os, pickle, re, sys, warnings
warnings.filterwarnings('ignore')
import numpy as np, soxr
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dsp
from dsp import SR
from fetch import ALL, D, HERE, path
from catalog import LOOPS, AMB

OUT = os.path.join(HERE, 'sources.json')
CROWD = {'gasp_crowd', 'laugh_crowd', 'cheer', 'boo', 'aww', 'applause', 'village', 'crowd_small', 'crowd_arena', 'crowd_hush', 'party', 'cathedral'}
MODERN = ['Vehicle', 'Car', 'Traffic noise, roadway noise', 'Aircraft', 'Siren', 'Vehicle horn, car horn, honking', 'Train', 'Motorcycle', 'Telephone', 'Television', 'Gunshot, gunfire']
_m = {}


def models():
    if not _m:
        import torch
        from transformers import ClapModel, ClapProcessor, ASTFeatureExtractor, ASTForAudioClassification
        torch.set_num_threads(int(os.environ.get('THREADS', os.cpu_count())))
        for d, repo in (('clap', 'laion/larger_clap_general'), ('ast', 'MIT/ast-finetuned-audioset-10-10-0.4593')):
            if not os.path.exists(f'{D}/{d}/config.json'):
                from huggingface_hub import snapshot_download; snapshot_download(repo, local_dir=f'{D}/{d}')
        _m.update(t=torch, clap=ClapModel.from_pretrained(D + '/clap').eval(), cp=ClapProcessor.from_pretrained(D + '/clap'),
                  ast=ASTForAudioClassification.from_pretrained(D + '/ast').eval(), ap=ASTFeatureExtractor.from_pretrained(D + '/ast'))
        _m['L'] = {v: int(k) for k, v in _m['ast'].config.id2label.items()}
    return _m


def _vec(o):
    o = o if hasattr(o, 'norm') else o.pooler_output
    o = o.float().numpy(); return o / (np.linalg.norm(o, axis=-1, keepdims=True) + 1e-9)


def describe(texts):
    m = models()
    with m['t'].inference_mode(): return _vec(m['clap'].get_text_features(**m['cp'](text=list(texts), return_tensors='pt', padding=True)))


def listen(a):
    """-> (CLAP embedding, AudioSet probabilities)"""
    m = models(); a = dsp.norm(a[:SR * 10], .7)
    if len(a) < SR: a = np.pad(a, (0, SR - len(a)))
    with m['t'].inference_mode():
        x = soxr.resample(a, SR, 48000).astype(np.float32)
        e = _vec(m['clap'].get_audio_features(**m['cp'](audio=[x], sampling_rate=48000, return_tensors='pt')))[0]
        y = soxr.resample(a, SR, 16000).astype(np.float32)
        p = m['t'].sigmoid(m['ast'](**m['ap'](y, sampling_rate=16000, return_tensors='pt')).logits)[0].numpy()
    return e, p


def tags(p, n=4):
    L = models()['ast'].config.id2label
    return ', '.join(f'{L[int(i)]} {p[i]:.2f}' for i in np.argsort(-p)[:n])


def cuts(name, S, a):
    """-> [(start, length, audio)] worth considering from one recording."""
    if name in LOOPS or name in AMB or S.get('cut') == 'bed':
        x = 1.5 if name in AMB else .6; need = S['len'] + x
        if len(a) < SR * min(need, S['len'] * .6): return []
        at = dsp.bed(a, need, steady=S.get('cut') != 'bed'); return [(at, need, a[dsp.N(at):dsp.N(at + need)])]
    parts = dsp.slices(a, S['len'], 6) if S.get('cut') == 'many' else [dsp.whole(a, S['len'])]
    return [(i, len(p) / SR, p) for i, p in enumerate(parts) if len(p) > SR * .05]


def choose(name, C, cache):
    S = ALL[name]; L = models()['L']; want = describe([f"The sound of {S['like']}."])[0]
    long = name in LOOPS or name in AMB; rows = []
    for r in C:
        k = (name, r['id'], S['len'], S.get('cut'))
        if k not in cache:
            try: a = dsp.load(path(r['id']), 90 if long else 40)
            except Exception: a = np.zeros(0, np.float32)
            cs = cuts(name, S, a) if len(a) > SR * .05 else []
            if not cs: cache[k] = None; continue
            if S.get('cut') == 'many': heard = np.concatenate([np.concatenate([c[2], np.zeros(SR // 5, np.float32)]) for c in cs[:4]])
            else: heard = cs[0][2]
            e = dsp.env(a); e1, p = listen(heard)
            if long and len(heard) > SR * 14:
                e2, p2 = listen(heard[-SR * 10:]); e1 = (e1 + e2) / np.linalg.norm(e1 + e2); p = np.maximum(p, p2)
            cache[k] = dict(e=e1, p=p, cuts=[(c[0], c[1]) for c in cs], snr=float(np.percentile(e, 98) - np.percentile(e, 5)), clip=float((np.abs(a) > .99).mean()), wobble=float(dsp.env(heard).std()))
        c = cache[k]
        if not c: continue
        p = c['p']; sim = float(c['e'] @ want)
        tag = max([p[L[t]] for t in S.get('tag', '').split('|') if t in L] or [0])
        bad = p[L['Music']] * (1.5 if long else 1) + max(p[L[t]] for t in MODERN) * (2 if long else .5)
        if name not in CROWD: bad += p[L['Speech']] * (1.5 if long else .8)
        if long: bad += p[L['Wind noise (microphone)']] * .5 + p[L['Static']] + p[L['Hum']] * .5 + max(0, c['wobble'] - 8) * .03
        else: bad += max(0, 25 - c['snr']) * .01
        bad += min(.3, c['clip'] * 30)
        prior = .02 * math.log10(r['dl'] + 10) + (.03 * (r['rate'] - 4) if r['votes'] > 3 else 0)
        if S.get('cut') == 'many': prior += .02 * min(len(c['cuts']), S['n'])
        sc = sim + .25 * math.sqrt(tag) - .5 * bad + prior
        rows.append((sc, r, c, sim, tag, bad))
    rows.sort(key=lambda x: -x[0])
    if not rows: print(f'{name:14} NOTHING'); return []
    picked, left = [], S['n']
    for i, (sc, r, c, *_ ) in enumerate(rows):
        if left <= 0 or (i and sc < rows[0][0] - .15): break
        take = c['cuts'][:left if S.get('cut') == 'many' and (i or len(rows) == 1 or S['len'] < .6) else min(left, 2 if S.get('cut') == 'many' else 1)]
        left -= len(take)
        picked.append({'id': r['id'], 'user': r['user'], 'title': r['title'], 'mp3': r['mp3'], **({'dur': round(r['dur'])} if r['dur'] > 100 else {}), 'cuts': [[round(s, 2), round(d, 2)] for s, d in take]})
    sc, r, c, sim, tag, bad = rows[0]
    print(f"{name:14} {sim:.2f} tag{tag:.2f} bad{bad:.2f} [{len(picked)}/{len(rows)}] {r['title'][:40]!r} -> {tags(c['p'], 3)}", flush=True)
    return picked


if __name__ == '__main__':
    C = json.load(open(D + '/cands.json')); src = json.load(open(OUT)) if os.path.exists(OUT) else {}
    cf = D + '/heard.pkl'; cache = pickle.load(open(cf, 'rb')) if os.path.exists(cf) else {}
    for i, n in enumerate(sys.argv[1:] or [n for n in ALL if n in C]):
        got = choose(n, C[n], cache)
        if got: src[n] = got
        if i % 10 == 9: pickle.dump(cache, open(cf, 'wb'))
    pickle.dump(cache, open(cf, 'wb'))
    with open(OUT, 'w') as f: f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(src[k], ensure_ascii=False)}' for k in ALL if k in src) + '\n}\n')
