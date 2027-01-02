#!/usr/bin/env python3
"""Masters and encodes everything to fit 12 MB, then writes js/audio/bank.js.
   python3 encode.py [music|effects|manifest] [music budget in kB]"""
import sys, os, json, glob
import numpy as np
from dsp import *

PAD = .25  # seconds of wrapped audio either side of every loop


def focus(x, want=.6):
    """Keeps the lows centred and the image no wider than a low-bitrate stereo file carries well."""
    m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    s = hp(s, 150)
    em, es = float(np.mean(m.astype(np.float64) ** 2)), float(np.mean(s.astype(np.float64) ** 2)) + 1e-12
    k = min(1.0, np.sqrt(em * (1 - want) / (1 + want) / es))
    return f32(np.stack([m + s * k, m - s * k], 1))


def master(x, loop=True, target=-20, ref=None):
    def chain(y):
        y = focus(hp(y, 32))
        y = peak(y, 280, -1.5, .8)      # clear mud
        y = peak(y, 2600, -2.0, .7)     # leave the presence band to the voices
        y = shelf(y, 9000, 1.0)
        return y
    y = circ(chain, x, 1.0) if loop else chain(x)
    g = ref if ref is not None else db(target - loud(y))
    y = y * g
    glue = lambda z: limit(comp(z, -20, 1.8, .03, .3), .84)
    return (circ(glue, y, 1.5) if loop else glue(y)), g


def wrap(x): k = N(PAD); return np.concatenate([x[-k:], x, x[:k]])


def load_stems(name):
    meta = json.load(open(f'{WORK}/stems/{name}.json'))
    return meta, {L: np.load(f'{WORK}/stems/{name}.{L}.npy') for L in meta['layers']}


def prepare(name):
    meta, st = load_stems(name); loop = meta['loop']
    base = st[0]; full = base.copy(); trim_ = {}
    for L in st:
        if L:
            # an added layer supports the base and never outweighs it
            trim_[L] = db(min(meta['layer_db'], loud(base) - 3 - loud(st[L])))
            full += np.tile(st[L], (int(np.ceil(len(base) / len(st[L]))), 1))[:len(base)] * trim_[L]
    # loudness target applies to the full arrangement; the base alone sits a little under it
    lf, lb = loud(full), loud(base)
    g = db(meta['lufs'] + 1.5 - (lf * .6 + lb * .4))
    out = {0: master(base, loop, ref=g)[0]}
    for L in st:
        if L: out[L] = master(st[L], loop, ref=g * trim_[L])[0]
    return meta, out


RATES = [32, 40, 48, 56, 64, 80, 96]


def main(budget=7900):
    names = sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{WORK}/stems/*.json'))
    info = {}
    for n in names:
        meta, st = prepare(n); info[n] = (meta, st)
        for L, x in st.items(): save(f'{WORK}/master/{n}.{L}.wav', x)
    # scale bitrates to the budget, protecting the cues that matter most
    def cost(n, k):
        meta, st = info[n]; c = 0
        for L, x in st.items(): c += rate(meta, L, k) * (len(x) / SR + 2 * PAD) / 8
        return c
    def rate(meta, L, k):
        want = (meta['kbps'] if L == 0 else meta['lkbps']) * (k ** (1 / meta['prio']))
        return min(RATES, key=lambda r: abs(r - want)) if L == 0 else min(RATES[:5], key=lambda r: abs(r - want))
    k = 1.6
    while sum(cost(n, k) for n in names) > budget and k > .5: k -= .01
    man = {}; total = 0
    os.makedirs(f'{OUT}/music', exist_ok=True)
    for f in glob.glob(f'{OUT}/music/*.mp3'): os.remove(f)
    for n in names:
        meta, st = info[n]; files = []
        for L, x in st.items():
            kb = rate(meta, L, k); fn = f'{n}.mp3' if L == 0 else f'{n}-{L}.mp3'
            y = x if (L == 0 or kb >= 56) else mono(x) * min(1.5, rms(x) / rms(mono(x)))
            if y.ndim == 1: y = limit(y, .89) if pk(y) > .89 else y
            total += mp3(f'{OUT}/music/{fn}', wrap(y) if meta['loop'] else y, kb, out_sr=32000 if kb <= 64 else 44100)
            files.append([fn, round(len(x) / SR, 5)])
            print(f'{fn:22s} {len(x)/SR:5.1f}s {kb}k {"mono" if y.ndim == 1 else "st"} {loud(x):6.1f} LUFS pk {todb(pk(x)):.1f}')
        man[n] = dict(files=files, bpm=meta['bpm'], beats=meta['beats'], rest=meta['rest'], key=meta['key'], loop=meta['loop'])
    json.dump(man, open(f'{WORK}/music.json', 'w'), indent=0)
    print(f'music total {total/1e3:.0f} kB (scale {k:.2f})')



# ------------------------------------------------------------------ effects, loops and the manifest
SYNC, GAP = .05, .12
BANK_KBPS = {'core': 48, 'tune': 48, 'fight': 48, 'world': 40, 'street': 40, 'city': 40, 'amb': 32}
KEYS = {'C': 0, 'C#': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}


def effects():
    import soundfile as sf, sfx, loops
    from concurrent.futures import ThreadPoolExecutor
    for sub in ('sfx', 'loops'):
        os.makedirs(f'{OUT}/{sub}', exist_ok=True)
        for f in glob.glob(f'{OUT}/{sub}/*.mp3'): os.remove(f)
    man = {'banks': {}, 'sfx': {}, 'loops': {}}; jobs = []
    groups = {}
    for name, (f, bank, level, n) in sfx.FX.items(): groups.setdefault(bank, []).append((name, n))
    for bank, items in groups.items():
        t = np.arange(N(.004)) / SR; tick = f32(np.sin(2 * np.pi * 2000 * (t - .002)) * np.hanning(len(t)) * .8)
        parts = [np.zeros(N(SYNC) - len(t) // 2, np.float32), tick, np.zeros(N(.25), np.float32)]; pos = sum(map(len, parts))
        for name, n in items:
            v = []
            for i in range(n):
                x = sf.read(f'{WORK}/sfx/{name}.{i}.wav', dtype='float32')[0]
                v.append([round(pos / SR, 4), round(len(x) / SR, 4)]); parts += [x, np.zeros(N(GAP), np.float32)]; pos += len(x) + N(GAP)
            man['sfx'][name] = {'b': bank, 'v': v}
        man['banks'][bank] = {'f': f'sfx/{bank}.mp3'}
        if BANK_KBPS[bank] < 48: man['banks'][bank]['hz'] = 24000
        jobs.append((f'{OUT}/sfx/{bank}.mp3', np.concatenate(parts), BANK_KBPS[bank]))
    for name, (f, d, level, kbps) in loops.LOOPS.items():
        x = sf.read(f'{WORK}/loops/{name}.wav', dtype='float32')[0]
        man['loops'][name] = {'f': f'loops/{name}.mp3', 'len': round(len(x) / SR, 5)}
        if kbps < 48: man['loops'][name]['hz'] = 24000
        jobs.append((f'{OUT}/loops/{name}.mp3', wrap(x), kbps))
    with ThreadPoolExecutor(4) as ex: sizes = list(ex.map(lambda j: mp3(j[0], j[1], j[2], out_sr=32000 if j[2] >= 48 else 24000), jobs))
    json.dump(man, open(f'{WORK}/effects.json', 'w'))
    print(f'effects and loops {sum(sizes) / 1e3:.0f} kB')


def manifest():
    mus = json.load(open(f'{WORK}/music.json')); fx = json.load(open(f'{WORK}/effects.json'))
    M = {}
    for n, m in mus.items():
        k = m['key']; root = KEYS[k[:-1] if k.endswith('m') else k]
        M[n] = {'f': m['files'], 'bpm': m['bpm'], 'beats': m['beats'], 'rest': m['rest'], 'key': root}
        if not m['loop']: M[n]['once'] = True
    def block(d): return '{\n' + ''.join(f'    {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))},\n' for k, v in d.items()) + '  }'
    js = ('// Generated by tests/dark-city/audio/encode.py. Do not edit.\n'
          f'export const BANK = {{\n  pad: {PAD}, sync: {SYNC},\n  music: {block(M)},\n  banks: {block(fx["banks"])},\n  loops: {block(fx["loops"])},\n  sfx: {block(fx["sfx"])},\n}};\n')
    open(f'{GAME}/js/audio/bank.js', 'w').write(js)
    total = sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/**/*', recursive=True) if os.path.isfile(f))
    print(f'all audio assets {total / 1e6:.2f} MB')


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if what in ('all', 'effects'): effects()
    if what in ('all', 'music'):
        other = sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/**/*', recursive=True) if os.path.isfile(f) and '/music/' not in f)
        main(float(sys.argv[2]) if len(sys.argv) > 2 else (11.85e6 - other) / 1e3)  # the whole folder must stay under 12 MB
    manifest()
