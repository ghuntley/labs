#!/usr/bin/env python3
"""Builds games/shrek/assets/audio/sfx.mp3 and amb.mp3 from the recordings in sources.json and the sounds in synth.py.

  build.py [--wav DIR] [--only name,name]
"""
import argparse, json, os, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import dsp, synth, packfile, manifest
from dsp import SR, N
from catalog import SOUNDS, LOOPS, AMB
from fetch import path

BASE, BED, PAD = -17.0, -24.0, .25


def take(name, S, src):
    out = []
    for r in src.get(name, []):
        a = dsp.load(path(r['id']), 90 if name in LOOPS or name in AMB else 40)
        if S.get('cut') == 'many':
            cs = dsp.slices(a, S['len'], 6); out += [cs[int(i)] for i, _ in r['cuts'] if int(i) < len(cs)]
        elif name in LOOPS or name in AMB or S.get('cut') == 'bed':
            s, d = r['cuts'][0]; out.append(a[N(s):N(s + d)])
        else: out.append(dsp.whole(a, S['len']))
    return out


def effect(name, S, src):
    res = []
    for i, a in enumerate(take(name, S, src)):
        if S.get('pitch'): a = dsp.pitch(a, S['pitch'])
        if S.get('cut') == 'bed': a = dsp.fade(a[:N(S['len'])], min(.25, S['len'] * .12), S['len'] * .3)
        a = dsp.level(dsp.filt(a, 'high', 40 if S['db'] >= 0 else 90), BASE + S['db'])
        for u, g, d in S.get('under', []): a = dsp.mix((a, 1, 0), (dsp.level(synth.LAYERS[u](i), BASE + S['db']), g, d))
        res.append(dsp.fade(dsp.level(a, BASE + S['db']), .002, .03))
    # too few distinct recordings: vary the ones there are
    k = 0
    while res and len(res) < min(S['n'], 3):
        res.append(dsp.pitch(res[k % len(res)], (1.2, -1.3, 2)[k % 3])); k += 1
    return res


def bed(name, S, src, base):
    got = take(name, S, src)
    if not got: return None
    a = got[0]; x = 1.5 if name in AMB else .6
    if S.get('pitch'): a = dsp.pitch(a, S['pitch'])
    a = dsp.filt(a, 'high', 35 if name in ('volcano', 'lava', 'dungeon', 'keep') else 60)
    if name in AMB: a = dsp.even(a, 9)
    sec = min(S['len'], len(a) / SR - x - .05)
    a = dsp.level(a, base + S['db'])
    for u, g in S.get('mix', []):
        b = synth.LAYERS[u](sec + x + .1) if u in synth.LAYERS else bed(u, LOOPS[u], src)
        if b is None: continue
        b = np.tile(b, len(a) // len(b) + 1)[:len(a)]; a = a + g * dsp.level(b, base + S['db'])
    return dsp.loop(dsp.level(a, base + S['db']), sec, x)


def padded(a): n = N(PAD); return np.concatenate([a[-n:], a, a[:n]])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--wav'); ap.add_argument('--only'); a = ap.parse_args()
    src = json.load(open(os.path.join(HERE, 'sources.json'))); only = a.only.split(',') if a.only else None
    want = lambda n: not only or n in only
    if a.wav: os.makedirs(a.wav, exist_ok=True)
    fx, amb, missing = {}, {}, []
    for n, S in SOUNDS.items():
        if want(n):
            fx[n] = effect(n, S, src)
            if not fx[n]: missing.append(n); del fx[n]
    loops = {}
    for n, S in LOOPS.items():
        if want(n):
            b = bed(n, S, src, BASE - 3)
            if b is None: missing.append(n)
            else: loops[n] = b
    for n, (f, g, k, lp) in synth.MADE.items():
        if not want(n): continue
        if n.startswith('amb_'): amb[n[4:]] = dsp.level(f(0), BED + g)
        elif lp: loops[n] = dsp.level(f(0), BASE - 3 + g)
        else: fx[n] = [dsp.fade(dsp.level(dsp.trim(np.asarray(f(i), np.float32), 50), BASE + g), .001, .04) for i in range(k)]
    for n, S in AMB.items():
        if want(n):
            b = bed(n, S, src, BED)
            if b is None: missing.append(n)
            else: amb[n] = b
    if a.wav:
        for n, v in fx.items():
            for i, x in enumerate(v): sf.write(f'{a.wav}/{n}.{i}.wav', x, SR)
        for n, x in {**loops, **{'amb.' + k: v for k, v in amb.items()}}.items(): sf.write(f'{a.wav}/{n}.wav', x, SR)
    if missing: print('missing:', ' '.join(missing))
    if only: return
    pk, idx, secs = packfile.Pack(), {}, 0
    for n in sorted(fx):
        idx[n] = []
        for x in fx[n]:
            off, size, st = pk.add(packfile.mp3(np.concatenate([x, np.zeros(N(.03), np.float32)]), SR, 48)); idx[n].append([off, size, round(len(x) / SR, 3), st]); secs += len(x) / SR
    for n in sorted(loops):
        off, size, st = pk.add(packfile.mp3(padded(loops[n]), SR, 40)); idx[n] = [[off, size, round(len(loops[n]) / SR, 4), st, PAD]]
    print(f"sfx: {len(idx)} sounds, {secs:.0f}s, {pk.write(packfile.OUT + '/sfx.mp3', {'clips': idx}) / 1e6:.2f} MB")
    pk, idx = packfile.Pack(), {}
    for n in sorted(amb):
        off, size, st = pk.add(packfile.mp3(padded(amb[n]), SR, 40)); idx[n] = [off, size, round(len(amb[n]) / SR, 4), st, PAD]
    print(f"amb: {len(idx)} beds, {pk.write(packfile.OUT + '/amb.mp3', {'clips': idx}) / 1e6:.2f} MB")
    manifest.write()


if __name__ == '__main__': main()
