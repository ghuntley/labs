"""Encode rendered effects, music and ambience and write audio/bank.js.
python bank.py [--only sfx,music,amb] [--music-kbps 48] [--amb-kbps 36] [--sfx-kbps 40]
With no --only, everything rendered under $MXA_WORK is encoded; the index always covers what is on disk."""
import argparse, glob, json, os
import numpy as np
import dsp

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix'))
OUT = os.path.join(GAME, 'assets/audio')
INDEX = os.path.join(GAME, 'audio/bank.js')
PAD = 0.25   # wrapped audio either side of a loop, so codec edges never reach the seam
GAP = 0.12


def load_index():
    if not os.path.exists(INDEX): return {'files': [], 'sfx': {}, 'music': {}, 'amb': {}, 'voice': {}}
    s = open(INDEX).read(); return json.loads(s[s.index('{'):s.rindex('}') + 1])


# Per cue: (lo, hi, target). The upper layer fades in between intensities lo and hi, matched to the range scenes
# use for that cue. target is the loudness in LUFS at the middle of that range, before the mixer's music bus.
# Cues with no range are folded into one layer, because scenes only ever play them flat out.
MIXES = {
    'action': (None, None, -18), 'action_big': (None, None, -17.5), 'lobby': (None, None, -17.5),
    'chase': (0.45, 0.9, -18.5), 'rescue': (0.5, 0.95, -18.5), 'duel': (0.3, 0.9, -18.5), 'finale': (0.25, 0.9, -18.5),
    'dojo': (0.4, 0.9, -19.5), 'training': (0.35, 0.85, -19.5), 'club': (0.15, 0.85, -19.5), 'title': (0.2, 0.75, -19),
    'bullet_time': (0.3, 1.0, -19), 'rebirth': (0.25, 0.85, -19.5), 'resolve': (0.25, 0.85, -20),
    'tension': (0.25, 0.8, -20.5), 'dread': (0.3, 0.85, -21), 'betrayal': (0.35, 0.75, -20.5), 'wasteland': (0.5, 0.95, -20.5),
    'wonder': (0.3, 0.8, -21.5), 'noir': (0.2, 0.6, -21.5), 'sorrow': (0.2, 0.7, -21.5), 'death': (0.3, 0.8, -22),
    'mystery': (0.15, 0.55, -22), 'oracle': (0.2, 0.6, -22.5), 'ship': (0.25, 0.65, -22.5), 'stealth': (0.3, 0.8, -22.5),
}
SWELL = 4   # dB between the ends of the range for single-layer cues


def layer_mix(L, u=0.5): return L[0] if len(L) == 1 else (1 - 0.2 * u) * L[0] + u * L[1]


def centred(x, keep=1.0):
    """Pull a lopsided layer back toward the middle, leaving up to `keep` dB of lean."""
    k = dsp.hp(x, 100); e = (k ** 2).sum(0) + 1e-12; lean = 10 * np.log10(e[1] / e[0])
    fix = lean - np.clip(lean, -keep, keep)
    return x * np.array([dsp.db(fix / 2), dsp.db(-fix / 2)])


def seamless(x, ms=4):
    """Remove any step at the loop point by easing the last few milliseconds onto the first sample."""
    k = dsp.N(ms / 1000); x = x.copy(); step = (x[-1] + (x[-1] - x[-2])) - x[0]
    w = np.linspace(0, 1, k); x[-k:] -= step * (w[:, None] if x.ndim == 2 else w)
    return x


def padded(x):
    x = seamless(x); k = dsp.N(PAD); return np.concatenate([x[-k:], x, x[:k]])


def secs(n): return round(n / dsp.SR, 6)


def sfx(kbps):
    groups = {}
    for f in sorted(glob.glob(f'{dsp.WORK}/sfx/*.wav')):
        n, i = os.path.basename(f)[:-4].rsplit('.', 1); groups.setdefault(n, []).append(f)
    parts, idx, pos = [np.zeros(dsp.N(GAP))], {}, dsp.N(GAP)
    for n, fs in groups.items():
        for f in fs:
            x = dsp.load(f); loop = n.startswith('loop_'); y = padded(x) if loop else x
            idx.setdefault(n, []).append([0, secs(pos + (dsp.N(PAD) if loop else 0)), secs(len(x))])
            parts += [y, np.zeros(dsp.N(GAP))]; pos += len(y) + dsp.N(GAP)
    size = dsp.opus(np.concatenate(parts), f'{OUT}/sfx/sfx.ogg', kbps)
    print(f'sfx {len(idx)} sounds, {pos / dsp.SR:.0f}s, {size / 2 ** 20:.2f} MB')
    return ['sfx/sfx.ogg'], idx


def music(kbps):
    idx, size, tot = {}, 0, 0
    for f in sorted(glob.glob(f'{dsp.WORK}/music/*.json')):
        n = os.path.basename(f)[:-5]; m = json.load(open(f))
        L = [dsp.load(f'{dsp.WORK}/music/{n}.{i}.wav', 2) for i in range(m['layers'])]
        lo, hi, target = MIXES.get(n, (0.25, 0.85, -20))
        if lo is None and len(L) > 1: L = [layer_mix(L, 1.0)]
        L = [centred(x) for x in L]
        pk = dsp.peak(sum(L))
        if pk > 0.95: L = [x * (0.95 / pk) for x in L]
        g = target - dsp.lufs(layer_mix(L)) + (SWELL / 2 if len(L) == 1 and lo is not None else 0)
        parts, starts, pos = [], [], 0
        for x in L:
            y = x if m.get('once') else padded(x)
            starts.append(secs(pos + (0 if m.get('once') else dsp.N(PAD)))); parts.append(y); pos += len(y)
        size += dsp.opus(np.concatenate(parts), f'{OUT}/music/{n}.ogg', m.get('kbps', kbps)); tot += pos / dsp.SR
        e = {'len': secs(len(L[0])), 'bar': m['bar'], 'layers': starts}
        e['gain'] = round(float(dsp.db(g)), 3)
        if lo is not None: e['lo'], e['hi'] = lo, hi
        if lo is not None and len(L) == 1: e['swell'] = SWELL
        for k in ('gain', 'thin', 'fade'):
            if k in m: e[k] = m[k]
        if m.get('once'): e['once'] = 1
        idx[n] = e
    print(f'music {len(idx)} cues, {tot:.0f}s, {size / 2 ** 20:.2f} MB')
    return idx


def amb(kbps):
    idx, size, tot = {}, 0, 0
    for f in sorted(glob.glob(f'{dsp.WORK}/amb/*.wav')):
        n = os.path.basename(f)[:-4]; x = dsp.load(f, 2)
        meta = json.load(open(f[:-4] + '.json')) if os.path.exists(f[:-4] + '.json') else {}
        size += dsp.opus(padded(x), f'{OUT}/amb/{n}.ogg', kbps); tot += len(x) / dsp.SR
        idx[n] = {'off': secs(dsp.N(PAD)), 'len': secs(len(x)), **meta}
    print(f'ambience {len(idx)} beds, {tot:.0f}s, {size / 2 ** 20:.2f} MB')
    return idx


def write(B):
    B['voice'] = {os.path.basename(f)[:-5]: len(json.load(open(f))['lines']) for f in sorted(glob.glob(f'{OUT}/voice/*.json'))}
    j = lambda v: json.dumps(v, separators=(',', ':'))
    body = ',\n'.join(f'"{k}":' + (j(v) if not isinstance(v, dict) or k == 'voice' else '{\n' + ',\n'.join(f'{j(a)}:{j(b)}' for a, b in v.items()) + '\n}') for k, v in B.items())
    open(INDEX, 'w').write('// Generated by tests/the-matrix/audio/sound/bank.py. Offsets and lengths are in seconds.\nexport const BANK = {\n' + body + '\n};\n')
    total = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
    print(f"voice {sum(B['voice'].values())} lines in {len(B['voice'])} packs; all audio assets {total / 2 ** 20:.2f} MB")


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='sfx,music,amb')
    ap.add_argument('--music-kbps', type=int, default=48); ap.add_argument('--amb-kbps', type=int, default=36); ap.add_argument('--sfx-kbps', type=int, default=40)
    a = ap.parse_args(); B = load_index(); only = a.only.split(',')
    if 'sfx' in only: B['files'], B['sfx'] = sfx(a.sfx_kbps)
    if 'music' in only: B['music'] = music(a.music_kbps)
    if 'amb' in only: B['amb'] = amb(a.amb_kbps)
    write(B)
