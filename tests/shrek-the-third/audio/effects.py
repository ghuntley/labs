#!/usr/bin/env python3
"""Builds the sound effects and ambience beds.
  effects.py pick WORK     choose among the candidates gathered by fetch.py and write sources.json
  effects.py build WORK    cut the chosen recordings and pack them into assets/audio/
  effects.py credits       write assets/audio/CREDITS.md
"""
import json, math, os, re, subprocess, sys, urllib.request
import numpy as np
from scipy.signal import butter, sosfilt
from catalog import SFX, BEDS

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/shrek-the-third'))
SRC = os.path.join(HERE, 'sources.json')
SR = 32000
BED = 16.0
# Recordings that stand in for others: name -> (source, semitones, level change)
DERIVED = {'step': ('step_dirt', 0, 0), 'step_heavy': ('step_dirt', -5, 3), 'step_carpet': ('step_grass', -3, -3), 'drawbridge': ('gate', -5, 1), 'trapdoor': ('door_slam', -3, 0)}
SUSTAIN = {'cheer', 'applause', 'laugh_crowd', 'boo', 'aww', 'pour', 'wind_gust', 'fire_breath', 'wings', 'snore', 'scrub', 'scribble', 'munch', 'riser', 'heartbeat', 'coconuts', 'baby_cry', 'baby_laugh', 'crank', 'sword_fight'}


MUSICAL = {'drumroll', 'cymbal', 'kazoo', 'horn', 'gong', 'bell', 'rimshot', 'slide_up', 'slide_down', 'foghorn', 'sparkle', 'magic', 'riser', 'impact_cine', 'whistle'}
VOCAL = {'grunt', 'sneeze', 'cough', 'gasp', 'cheer', 'laugh_crowd', 'boo', 'aww', 'scream', 'giggle', 'baby_laugh', 'baby_cry', 'raspberry', 'burp', 'applause'}


def load(f, most=60):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-t', str(most), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)
def flt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def env(x, w=.01):
    n = int(SR * w); m = len(x) // n
    return 10 * np.log10((x[:m * n].reshape(m, n) ** 2).mean(1) + 1e-12) if m else np.array([-120.])
def fade(x, a=.004, b=.05):
    x = x.copy(); i, j = min(len(x) // 2, int(a * SR)), min(len(x) // 2, int(b * SR))
    if i: x[:i] *= np.linspace(0, 1, i)
    if j: x[-j:] *= np.linspace(1, 0, j) ** 1.5
    return x


def onsets(x, d, n):
    """Start times of the n cleanest separate hits in a longer recording."""
    e = env(x); top = np.percentile(e, 99); hits = []
    i = 5
    while i < len(e) - 10:
        if e[i] > top - 14 and e[i] - e[i - 5:i].min() > 10:
            pk = e[i:i + 8].max(); pre = e[max(0, i - 15):i - 2].mean() if i > 4 else -90
            hits.append((pk - pre, max(0, i - 1) / 100)); i += int(d * 100)
        else: i += 1
    return sorted(t for _, t in sorted(hits, reverse=True)[:n])


def window(x, d):
    """Start of the steadiest, fullest stretch."""
    e = env(x, .1); w = int(d * 10)
    if len(e) <= w: return 0.0
    best, at = -1e9, 0
    for i in range(0, len(e) - w, 3):
        seg = e[i:i + w]; v = seg.mean() - 1.5 * seg.std() - .5 * max(0, seg.max() - np.median(seg) - 10)
        if v > best: best, at = v, i
    return at / 10


def trim(x, d, name=''):
    e = env(x); top = e.max(); on = np.where(e > top - 32)[0]
    if not len(on): return 0.0, 0.0
    a = max(0, on[0] - 1) / 100; b = (on[-1] + 2) / 100
    if name == 'riser': a = max(a, b - d)
    return a, min(b - a, d)


def level(x, db):
    e = env(x, .05); act = e[e > e.max() - 20]; cur = 10 * np.log10((10 ** (act / 10)).mean())
    x = x * 10 ** ((db - cur) / 20); pk = np.abs(x).max()
    if pk > .95: x = np.where(np.abs(x) > .6, np.sign(x) * (.6 + .38 * np.tanh((np.abs(x) - .6) / .38)), x)
    return x


def loop(x, xf=1.5):
    n = int(xf * SR); r = np.linspace(0, 1, n); y = x[:-n].copy(); y[:n] = x[:n] * np.sqrt(r) + x[-n:] * np.sqrt(1 - r); return y


def shift(x, st):
    if not st: return x
    k = 2 ** (st / 12); return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)


# ------------------------------------------------------------------ choosing
class Ears:
    def __init__(s, work):
        import torch
        from transformers import ClapModel, ClapProcessor, ASTFeatureExtractor, ASTForAudioClassification
        torch.set_num_threads(2); s.t = torch
        s.clap = ClapModel.from_pretrained(work + '/clap').eval(); s.cp = ClapProcessor.from_pretrained(work + '/clap')
        s.ast = ASTForAudioClassification.from_pretrained(work + '/ast').eval(); s.af = ASTFeatureExtractor.from_pretrained(work + '/ast')
        s.lab = s.ast.config.id2label; s.inv = {v: k for k, v in s.lab.items()}
    def vec(s, o):
        o = o if s.t.is_tensor(o) else o.pooler_output
        o = o.float().numpy(); return o / np.linalg.norm(o, axis=-1, keepdims=True)
    def text(s, ts):
        with s.t.inference_mode(): return s.vec(s.clap.get_text_features(**s.cp(text=ts, return_tensors='pt', padding=True)))
    def prep(s, xs):
        b = [x[:SR * 10].astype(np.float32) for x in xs]
        return [np.tile(np.concatenate([x, np.zeros(3200, np.float32)]), 3) if len(x) < SR else x for x in b]
    def audio(s, xs):
        import soxr
        with s.t.inference_mode(): return s.vec(s.clap.get_audio_features(**s.cp(audio=[soxr.resample(x, SR, 48000) for x in s.prep(xs)], sampling_rate=48000, return_tensors='pt')))
    def tags(s, xs):
        import soxr
        with s.t.inference_mode(): return s.t.sigmoid(s.ast(**s.af([soxr.resample(x, SR, 16000) for x in s.prep(xs)], sampling_rate=16000, return_tensors='pt')).logits).numpy()
    def p(s, P, *names): return max(float(P[s.inv[n]]) for n in names if n in s.inv)
    def top(s, P, k=3): return ', '.join(s.lab[int(i)] for i in np.argsort(-P)[:k])


def cuts(name, x):
    q, d, n = SFX[name][:3]
    if q[0] == '~':
        if d < 1: return [(t, d) for t in onsets(x, d, n)]
        return [(window(x, d + .5), d + .5)]
    a, l = trim(x, d, name); return [(a, l)] if l > .03 else []


def pick(work, only=()):
    C = json.load(open(work + '/cands.json')); E = Ears(work)
    have = json.load(open(SRC)) if os.path.exists(SRC) else {}
    keys = [k for k in C if C[k] and (k.split(':')[1] in only if only else k not in have)]
    desc = {k: (SFX[k[4:]][3] if k.startswith('sfx') else BEDS[k[4:]][1]) for k in keys}
    T = dict(zip(keys, E.text([f'The sound of {desc[k]}.' for k in keys])))
    modern = E.text(['The sound of car traffic and engines.', 'The sound of music playing.', 'The sound of a person talking.'])
    for k in keys:
        kind, name = k.split(':'); rows = []
        for c in C[k][:6]:
            x = load(f"{work}/raw/{c['id']}.mp3", 40)
            if len(x) < 800 or np.abs(x).max() < .01: continue
            cs = [(window(x, BED + 1.5), BED + 1.5)] if kind == 'bed' else cuts(name, x)
            if not cs: continue
            if kind == 'sfx' and SFX[name][0][0] == '~' and SFX[name][1] < 1 and len(cs) < 2: continue
            seg = np.concatenate([x[int(a * SR):int((a + l) * SR)] for a, l in cs])
            rows.append((c, cs, seg / (np.abs(seg).max() + 1e-9) * .7))
        if not rows: print('NONE', k); continue
        A = E.audio([r[2] for r in rows]); keep = np.argsort(-(A @ T[k]))[:4 if kind == 'bed' else 3]
        rows, A = [rows[i] for i in keep], A[keep]; P = E.tags([r[2] for r in rows]) if kind == 'bed' else np.zeros((len(rows), 527))
        words = set(re.findall(r'[a-z]{3,}', (SFX[name][0] if kind == 'sfx' else BEDS[name][0]).lower()))
        sc = []
        for (c, cs, seg), a, p in zip(rows, A, P):
            v = float(a @ T[k]) + .012 * math.log10(c['dl'] + 10) + .03 * sum(w in c['title'].lower() for w in words) / max(1, len(words))
            v -= .3 * E.p(p, 'Music', 'Musical instrument') * (0 if name in ('drumroll', 'cymbal', 'kazoo', 'horn', 'gong', 'bell', 'rimshot', 'chimes', 'slide_up', 'slide_down') else 1)
            if kind == 'sfx':
                if name not in VOCAL: v -= .5 * max(0, float(a @ modern[2]) - float(a @ T[k]) + .1)
                if name not in MUSICAL: v -= .5 * max(0, float(a @ modern[1]) - float(a @ T[k]) + .1)
            if kind == 'bed':
                v -= .4 * E.p(p, 'Vehicle', 'Car', 'Traffic noise, roadway noise', 'Aircraft', 'Siren') + .3 * max(0, float(a @ modern[0]) - .2)
                e = env(seg, .1); v -= .01 * max(0, e.std() - 5)
            else:
                d = SFX[name][1]
                if cs[0][1] < d * .35: v -= .05
                if SFX[name][0][0] != '~' and c['dur'] > d * 1.6 and name not in SUSTAIN: v -= .04
            sc.append(v)
        order = np.argsort(sc)[::-1]; n = 1 if kind == 'bed' else SFX[name][2]
        chosen = []
        for i in order:
            c, cs, _ = rows[i]
            if chosen and sc[i] < sc[order[0]] - .12: break
            for a, l in cs[:n - len(chosen)]: chosen.append({'src': c['src'], 'at': round(a, 2), 'len': round(l, 2), 'by': c['user'], 'title': c['title']})
            if len(chosen) >= n: break
        have[k] = chosen
        print(f"{k:18} {sc[order[0]]:.2f} {rows[order[0]][0]['title'][:44]:44} [{E.top(P[order[0]])}]", flush=True)
        json.dump(have, open(SRC, 'w'), indent=0, ensure_ascii=False)


# ------------------------------------------------------------------ building
def raw(work, src):
    f = f"{work}/raw/{src.split('/')[1].split('_')[0]}.mp3"
    if not os.path.exists(f):
        os.makedirs(work + '/raw', exist_ok=True)
        open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(f'https://cdn.freesound.org/previews/{src}-hq.mp3', headers={'User-Agent': 'Mozilla/5.0'})).read())
    return load(f)


def enc(path, a, kbps, rate=SR):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', str(rate), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', path], input=a.astype('<f4').tobytes(), check=True)


def build(work):
    import soxr, stingers
    S = json.load(open(SRC)); clips = {}
    for name, (q, d, n, _, db) in SFX.items():
        for c in S.get('sfx:' + name, []):
            x = raw(work, c['src'])[int(c['at'] * SR):int((c['at'] + c['len']) * SR)]
            x = flt(x, 'high', 40 if db > -21 else 90)
            long = q[0] == '~' and d >= 1 or name in SUSTAIN
            x = fade(x, .08 if long and name != 'riser' else .003, min(.6, len(x) / SR * .3) if long or c['len'] >= d - .01 else .03)
            clips.setdefault(name, []).append(level(x, db))
    for name, (src, st, dd) in DERIVED.items():
        if src not in clips: continue
        clips[name] = [level(shift(x, st), SFX[src][4] + dd) for x in clips[src]]
    for name, (x, db) in stingers.make().items(): clips[name] = [level(soxr.resample(x, 44100, SR), db)]
    # Two banks: the sounds every chapter needs, and the rest.
    core = re.compile(r'^(ui_|step|note_|prompt|coin|pickup|tick|count|go$|objective|checkpoint|success|fail|tada|secret|heal|chime|page|jump|land|roll|cloth|whoosh|punch|slap|bonk|thud|body_fall|block|clang|swish|ko$|grab|throw|wood_break|grunt|charge|boing|poof|sad_trombone|fanfare|hoof)')
    index, gap = {}, np.zeros(int(.12 * SR))
    for bank in ('core', 'more'):
        parts, at = [gap], len(gap)
        for name in sorted(clips):
            if bool(core.match(name)) != (bank == 'core'): continue
            for x in clips[name]:
                index.setdefault(name, []).append([bank, round(at / SR, 4), round(len(x) / SR, 4)])
                parts += [x, gap]; at += len(x) + len(gap)
        enc(f'{GAME}/assets/audio/sfx-{bank}.mp3', np.concatenate(parts), 56)
    beds = {}
    for name, (_, _, db) in BEDS.items():
        if 'bed:' + name not in S: continue
        c = S['bed:' + name][0]; x = raw(work, c['src'])[int(c['at'] * SR):int((c['at'] + c['len']) * SR)]
        x = loop(level(flt(x, 'high', 60), db)); h = SR // 2
        enc(f'{GAME}/assets/audio/amb/{name}.mp3', np.concatenate([x[-h:], x, x[:h]]), 40, 24000); beds[name] = round(len(x) / SR, 4)
    open(f'{GAME}/audio/bank.js', 'w').write('// Generated by tests/shrek-the-third/audio/effects.py.\n// effect: [[bank, start, seconds], ...]; bed: loop seconds (0.5 s padding at both ends).\nexport const BANK = ' + json.dumps(index, separators=(',', ':')).replace(']],', ']],\n') + ';\nexport const BEDS = ' + json.dumps(beds) + ';\n')
    print(len(index), 'effects,', len(beds), 'beds')


if __name__ == '__main__':
    if sys.argv[1] == 'pick': pick(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'build': build(sys.argv[2])


def credits():
    S = json.load(open(SRC)); seen = {}
    for k, v in S.items():
        if k == 'sfx:trapdoor': continue
        for c in v: seen[c['src']] = c
    rows = sorted(seen.values(), key=lambda c: (c['by'].lower(), c['title'].lower()))
    head = open(os.path.join(HERE, 'credits-head.md')).read()
    body = '\n'.join(f"- \"{c['title'].strip()}\" by {c['by']}, freesound.org/s/{c['src'].split('/')[1].split('_')[0]}/" for c in rows)
    open(f'{GAME}/assets/audio/CREDITS.md', 'w').write(head.rstrip() + '\n' + body + '\n')


if __name__ == '__main__' and sys.argv[1] == 'credits': credits()
