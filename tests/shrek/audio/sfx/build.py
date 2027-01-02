#!/usr/bin/env python3
"""Builds games/shrek/assets/audio/sfx.mp3 and amb.mp3 from the recordings in sources.json and the sounds in synth.py.

  build.py [--wav DIR] [--only name,name]
"""
import argparse, json, os, re, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
from fetch import path
import dsp, synth, packfile, manifest
from dsp import SR, N
from catalog import SOUNDS, LOOPS, AMB, BUILT, HIT, SWING, HEAVY

BASE, BED, PAD, AMB_SEC = -17.0, -24.0, .25, 18
ROARS = os.environ.get('ROARS', '/tmp/w/roars')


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


def voiced(name, n):
    """Roars performed in Shrek's voice (produce.py roars), the fiercest unbroken ones first. Takes heard as words are left out."""
    f = f'{ROARS}/sfx-{name}.zip'
    if not os.path.exists(f): return []
    sys.path.append(os.path.join(HERE, '../voice/kit')); import studio
    m, takes, _ = studio.read(f); lo, hi = {'roar': (1.2, 4), 'roar_small': (.5, 1.8), 'growl': (.7, 3)}[name]
    wordless = lambda t: re.fullmatch(r'[gh]*r*a*w*r*g*h*|g*r+|h?[aeiou]*r+m?', re.sub(r'[^a-z]', '', t.get('heard', '').lower()))
    ok = [(t.get('A', 0) + .3 * t.get('sim', 0) - t.get('gap', 0), a) for t, a in zip(m['takes'], takes) if lo <= t['dur'] <= hi and not t.get('cut') and t.get('gap', 0) < .2 and wordless(t)]
    return [dsp.trim(a, 35) for _, a in sorted(ok, key=lambda x: -x[0])[:n]]


def effect(name, S, src):
    res, to, got = [], BASE + S['db'], take(name, S, src)
    own = voiced(name, S['n']) if S.get('own') else []
    for i in range(max(len(got), len(own))):
        a = got[i % len(got)] if got else own[i]
        if S.get('pitch'): a = dsp.pitch(a, S['pitch'])
        if S.get('cut') == 'bed': a = dsp.fade(a[:N(S['len'])], min(.25, S['len'] * .12), S['len'] * .3)
        a = dsp.filt(a, 'high', 40 if S['db'] >= 0 or name in HEAVY else 90)
        if own and got:   # the beast in front, the character's own voice deepened beneath it
            v = dsp.level(dsp.filt(dsp.pitch(own[i % len(own)], -5), 'high', 70), to); a = dsp.level(dsp.balance(a, .6), to)
            a = dsp.mix((a, 1, 0), (dsp.fade(v[:len(a)], .02, .3), S['own'], 0))
        if name in HIT or name.startswith(('step', 'hoof', 'knock.')): a = dsp.prompt(a, .02 if name.startswith(('step', 'hoof')) else .03, 12)
        elif name in SWING: a = dsp.prompt(a, SWING[name], 10)
        elif S.get('cut') != 'bed': a = dsp.prompt(a, .08, 24)
        most = S['len'] * 1.15
        if len(a) > N(most): a = dsp.fade(a[:N(most)], 0, most * .25)
        a = dsp.level(dsp.balance(a, .7 if name in HEAVY else .5), to)
        at = dsp.onset(a, 10) if name in HIT or name == 'step_heavy' else 0
        if S.get('deep'): a = dsp.mix((a, 1, 0), (dsp.fade(dsp.filt(dsp.pitch(a, -12), 'band', [60, 700])[:len(a)], .01, .4), S['deep'] * 1.5, 0))
        if S.get('many'): a = dsp.mix((a, 1, 0), *[(dsp.pitch(a, k), .6, d) for k, d in ((-2.5, .05), (1.8, .09), (-1, .13), (3, .03))])
        for u, g, d in S.get('under', []): a = dsp.mix((a, 1, 0), (dsp.level(np.asarray(synth.LAYERS[u](i), np.float32), to), g, d + at))
        res.append(dsp.fade(dsp.settle(dsp.balance(a, .75 if name in HEAVY else .6), to), .002, .03))
    # too few distinct recordings: vary the ones there are
    k = 0
    while res and len(res) < min(S['n'], 3):
        res.append(dsp.pitch(res[k % len(res)], (1.2, -1.3, 2)[k % 3])); k += 1
    return res


def bed(name, S, src, base):
    x = .6 if name in LOOPS else 1.5; to = base + S['db']
    if name in BUILT: sec = AMB_SEC; a = np.zeros(N(sec + x + .1), np.float32)
    else:
        got = take(name, S, src)
        if not got: return None
        a = got[0]
        if S.get('pitch'): a = dsp.pitch(a, S['pitch'])
        a = dsp.filt(a, 'high', 35 if name in HEAVY else 70)
        if S.get('lp'): a = dsp.filt(a, 'low', S['lp'])
        sec = min(min(S['len'], 6) if name in LOOPS else AMB_SEC, len(a) / SR - x - .05); a = a[:N(sec + x + .1)]
        if name in AMB: a = dsp.even(a, 9)
        a = dsp.settle(dsp.balance(a, .7 if name in HEAVY else .4, .2), to, 20, 16)
    for u, g in S.get('mix', []):
        b = synth.BEDS[u](len(a) / SR + .1) if u in synth.BEDS else bed(u, LOOPS[u], src, to) if u in LOOPS else bed(u, AMB[u], src, to)
        if b is None: continue
        b = np.tile(np.asarray(b, np.float32), len(a) // len(b) + 1)[:len(a)]; a = a + g * dsp.level(b, to)
    return dsp.loop(dsp.settle(dsp.balance(a, .7 if name in HEAVY else .5, .2), to, 20, 16), sec, x)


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
        else: fx[n] = [dsp.fade(dsp.settle(dsp.balance(dsp.trim(np.asarray(f(i), np.float32), 45), .7), BASE + g), .001, .04) for i in range(k)]
    for n, S in {**AMB, **BUILT}.items():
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
            off, size, st = pk.add(packfile.mp3(np.concatenate([x, np.zeros(N(.03), np.float32)]), SR, 40)); idx[n].append([off, size, round(len(x) / SR, 3), st]); secs += len(x) / SR
    for n in sorted(loops):
        off, size, st = pk.add(packfile.mp3(padded(loops[n]), SR, 32)); idx[n] = [[off, size, round(len(loops[n]) / SR, 4), st, PAD]]
    print(f"sfx: {len(idx)} sounds, {secs:.0f}s, {pk.write(packfile.OUT + '/sfx.mp3', {'clips': idx}) / 1e6:.2f} MB")
    pk, idx = packfile.Pack(), {}
    for n in sorted(amb):
        off, size, st = pk.add(packfile.mp3(padded(amb[n]), SR, 32)); idx[n] = [off, size, round(len(amb[n]) / SR, 4), st, PAD]
    print(f"amb: {len(idx)} beds, {pk.write(packfile.OUT + '/amb.mp3', {'clips': idx}) / 1e6:.2f} MB")
    manifest.write()


if __name__ == '__main__': main()
