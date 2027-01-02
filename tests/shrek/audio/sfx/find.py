#!/usr/bin/env python3
"""Chooses among the candidate recordings fetch.py gathered, by listening to them.

  find.py [name ...]     writes sources.json: for each sound, the recordings and the cuts taken from them

A CED audio tagger (Apache-2.0, run through audio.cpp) says whether each cut is the right kind of sound
and whether it is free of music, traffic and chatter. The tagger does not ship with the game.
"""
import json, math, os, pickle, re, shutil, subprocess, sys, tempfile
import numpy as np, soundfile as sf, soxr
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dsp
from dsp import SR
from fetch import ALL, D, HERE, path, curl
from catalog import LOOPS, AMB, PICK

OUT = os.path.join(HERE, 'sources.json')
CLI = os.path.join(os.environ.get('HV_HOME', '/tmp/hv'), 'acpp/audiocpp_cli')
CROWD = {'gasp_crowd', 'laugh_crowd', 'cheer', 'boo', 'aww', 'applause', 'village', 'crowd_small', 'crowd_arena', 'crowd_hush', 'party'}
VOCAL = {'roar', 'roar_small', 'growl', 'burp', 'gulp', 'sniff', 'kiss', 'whistle', 'snore', 'slurp', 'spit', 'dragon_roar', 'dragon_growl', 'dragon_whimper', 'bray'}
HEAVY = {'rumble', 'volcano', 'lava', 'thunder', 'explosion_small', 'fire_breath', 'loop_roarfire', 'boulder_roll', 'sky', 'wind', 'loop_lava',
         'dragon_roar', 'dragon_growl', 'dragon_purr', 'roar', 'step_heavy', 'land_heavy'}
MODERN = ['Vehicle', 'Car', 'Traffic noise, roadway noise', 'Aircraft', 'Siren', 'Vehicle horn, car horn, honking', 'Train', 'Motorcycle', 'Telephone', 'Television',
          'Gunshot, gunfire', 'Chainsaw', 'Lawn mower', 'Power tool', 'Beep, bleep', 'Alarm']


def tag(clips):
    """{key: audio} -> {key: {label: probability}}"""
    model = D + '/ced.gguf'
    if not os.path.exists(model): curl('https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/CED-GGUF/ced-small-f32.gguf', model)
    d = tempfile.mkdtemp(dir=D); os.mkdir(d + '/in'); keys = list(clips)
    for i, k in enumerate(keys):
        a = dsp.norm(clips[k][:SR * 20], .7)
        if len(a) < SR: a = np.pad(a, (0, SR - len(a)))
        sf.write(f'{d}/in/{i}.wav', soxr.resample(a, SR, 16000), 16000)
    subprocess.run([CLI, '--family', 'ced', '--task', 'cls', '--model', model, '--backend', 'cpu', '--threads', os.environ.get('THREADS', '4'), '--batch-audio-dir', d + '/in',
                    '--out-dir', d + '/o', '--batch-manifest-out', d + '/m.json', '--request-option', 'top_k=40'], check=True, capture_output=True)
    res = {keys[int(r['id'])]: {s['label']: s['score'] for s in r['custom_schema_output']['data']['scores']} for r in json.load(open(d + '/m.json'))['requests']}
    shutil.rmtree(d); return res


def show(p, n=3): return ', '.join(f'{k} {v:.2f}' for k, v in sorted(p.items(), key=lambda x: -x[1])[:n])


def cuts(name, S, a):
    """-> [(start or index, length, audio)] worth considering from one recording."""
    if name in LOOPS or name in AMB or S.get('cut') == 'bed':
        x = 1.5 if name in AMB else .6; need = S['len'] + x
        if len(a) < SR * min(need, S['len'] * .6): return []
        at = dsp.bed(a, need, steady=S.get('cut') != 'bed'); return [(at, need, a[dsp.N(at):dsp.N(at + need)])]
    parts = dsp.slices(a, S['len'], 6) if S.get('cut') == 'many' else [dsp.whole(a, S['len'])]
    return [(i, len(p) / SR, p) for i, p in enumerate(parts) if len(p) > SR * .05]


def prepare(name, r):
    S = ALL[name]; long = name in LOOPS or name in AMB
    try: a = dsp.load(path(r['id']), 90 if long else 40)
    except Exception: return None, None
    cs = cuts(name, S, a) if len(a) > SR * .05 else []
    if not cs: return None, None
    if S.get('cut') == 'many':
        heard = np.concatenate([np.concatenate([c[2], np.zeros(SR // 4, np.float32)]) for c in cs[:5]])
        if len(heard) < SR * 2: heard = np.tile(heard, 3)
    else: heard = cs[0][2]
    e = dsp.env(a); h = dsp.env(heard)
    return dict(cuts=[(c[0], c[1]) for c in cs], snr=float(np.percentile(e, 98) - np.percentile(e, 5)), clip=float((np.abs(a) > .99).mean()), wobble=float(h.std()),
                onset=float(np.argmax(h > h.max() - 12)) / 100, len=float(np.mean([c[1] for c in cs]))), heard


def rate(name, r, c):
    S = ALL[name]; p = c['p']; g = lambda k: p.get(k, 0); long = name in LOOPS or name in AMB
    hit = max([g(t) for t in S.get('tag', '').split('|') if t] or [0])
    # On short impacts the tagger often mistakes a thump for a drum or a gunshot.
    bad = (g('Music') * 1.5 + max(g(t) for t in MODERN) * 2 if long else g('Music') * .3) + g('Singing') * (1 if long else .3) + g('Distortion') + g('Static')
    if name not in CROWD: bad += max(g('Speech'), g('Conversation'), g('Narration, monologue')) * (1.5 if long else .3 if name in VOCAL else .8)
    if long and name not in HEAVY: bad += g('Engine')
    if long:
        if name not in ('wind', 'sky', 'volcano'): bad += g('Wind noise (microphone)') * .6
        bad += g('Mains hum') + g('Hum') * .3 + (0 if name == 'village' else g('Dog') * .5) + max(0, c['wobble'] - 7) * .04
    else:
        bad += max(0, 25 - c['snr']) * .01
        if S.get('cut') != 'bed':
            bad += max(0, c['onset'] - .3) * .5
            if c['len'] < S['len'] * .2: bad += .2
    bad += min(.4, c['clip'] * 30)
    words = set(re.findall(r'[a-z]{3,}', S['q'].lower())); text = (r['title'] + ' ' + ' '.join(r['tags'])).lower()
    prior = .06 * math.log10(r['dl'] + 10) + (.08 * (r['rate'] - 4) if r['votes'] > 3 else 0) + .1 * min(3, sum(w in text for w in words))
    if S.get('cut') == 'many': prior += .05 * min(len(c['cuts']), S['n'])
    return math.sqrt(hit) * (1 if long else .7) - bad + prior, hit, bad


def choose(name, C, cache):
    S = ALL[name]; rows = []
    for r in C:
        c = cache.get((name, r['id'], S['len'], S.get('cut')))
        if c: sc, hit, bad = rate(name, r, c); rows.append((sc, r, c, hit, bad))
    rows.sort(key=lambda x: -x[0]); hand = PICK.get(name)
    if hand: rows = sorted([x for x in rows if x[1]['id'] in hand], key=lambda x: hand.index(x[1]['id']))
    if not rows: print(f'{name:14} NOTHING'); return []
    picked, left = [], S['n']; many = S.get('cut') == 'many'
    for i, (sc, r, c, *_) in enumerate(rows):
        if left <= 0 or (i and not hand and sc < rows[0][0] - .5): break
        share = -(-S['n'] // len(rows)) if hand else left if S['len'] < .6 or i or len(rows) == 1 else 2
        take = c['cuts'][:min(left, share) if many else 1]
        left -= len(take)
        picked.append({'id': r['id'], 'user': r['user'], 'title': r['title'], 'mp3': r['mp3'], **({'dur': round(r['dur'])} if r['dur'] > 100 else {}), 'cuts': [[round(s, 2), round(d, 2)] for s, d in take]})
    sc, r, c, hit, bad = rows[0]
    print(f"{name:14} {sc:5.2f} tag{hit:.2f} bad{bad:.2f} [{sum(len(p['cuts']) for p in picked)}/{S['n']}] {r['title'][:38]!r} -> {show(c['p'])}", flush=True)
    return picked


if __name__ == '__main__':
    C = json.load(open(D + '/cands.json')); src = json.load(open(OUT)) if os.path.exists(OUT) else {}
    cf = D + '/tagged.pkl'; cache = pickle.load(open(cf, 'rb')) if os.path.exists(cf) else {}
    names = sys.argv[1:] or [n for n in ALL if n in C]
    for b in range(0, len(names), 12):
        todo = {}
        for n in names[b:b + 12]:
            for r in C[n]:
                k = (n, r['id'], ALL[n]['len'], ALL[n].get('cut'))
                if k in cache: continue
                cache[k], heard = prepare(n, r)
                if heard is not None: todo[k] = heard
        if todo:
            for k, p in tag(todo).items(): cache[k]['p'] = p
            pickle.dump(cache, open(cf, 'wb'))
        for n in names[b:b + 12]:
            got = choose(n, C[n], cache)
            if got: src[n] = got
    with open(OUT, 'w') as f: f.write('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(src[k], ensure_ascii=False)}' for k in ALL if k in src) + '\n}\n')
