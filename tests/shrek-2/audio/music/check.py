"""Checks every cue: bars add up, notes sit in range, strong beats mostly agree with the chords."""
import re, sys, glob, os
import cues, sampler
from score import parse, Part

RANGE = {}
def rng(inst):
    if inst not in RANGE:
        src = sampler.DEFS[inst][0].__code__.co_consts
        name = next((k for k in src if isinstance(k, str)), None)
        f = f'{sampler.VSCO}/{name}.sfz'
        if name and os.path.exists(f):
            t = open(f).read(); RANGE[inst] = (min(map(int, re.findall(r'lokey=(\d+)', t))), max(map(int, re.findall(r'hikey=(\d+)', t))))
        else: RANGE[inst] = (0, 127)
    return RANGE[inst]

bad, seen = [], []
orig = Part.mel
def mel(s, t, text, *a, **k):
    if isinstance(text, str):
        for i, b in enumerate(text.split('|')):
            L = parse(b)[1]
            if abs(L - s.cue.meter) > 1e-6 and '|' in text: bad.append(f'{s.cue.name}: bar {i + 1} has {L} beats: {b.strip()}')
        notes, L = parse(text); tr = a[1] if len(a) > 1 else k.get('tr', 0)
        if not k.get('harm'):
            for x, d, p, f in notes:
                if d >= 1 and abs((t + x) - round(t + x)) < 1e-6:
                    c = s.cue.at(t + x); q = (p + tr) % 12
                    if q not in c.pcs and any((q - r) % 12 in (1, 11) and (q - r) % 12 == 1 for r in c.pcs): seen.append(f'{s.cue.name} bar {int((t + x) // s.cue.meter) + 1}: {p + tr} over {c.name}')
    return orig(s, t, text, *a, **k)
Part.mel = mel
total = 0
for n, fn in cues.CUES.items():
    try: c = fn()
    except Exception as e: print('FAIL', n, repr(e)); continue
    sec = c.beats * c.spb; total += sec
    for P in c.parts.values():
        lo, hi = rng(P.inst); out = [e[2] for e in P.ev if not lo - 2 <= e[2] <= hi + 2]
        if out: bad.append(f'{n}: {P.inst} out of range {lo}-{hi}: {min(out)}..{max(out)} ({len(out)}/{len(P.ev)})')
        if any(e[0] >= c.beats for e in P.ev): bad.append(f'{n}: {P.inst} past the end')
    print(f'{n:15} {c.bpm:4} {sec:5.1f}s layers {sorted({p.layer for p in c.parts.values()})}')
print(len(cues.CUES), 'cues', round(total / 60, 1), 'min')
print('\n'.join(dict.fromkeys(bad))); print('clashes:'); print('\n'.join(dict.fromkeys(seen)))
