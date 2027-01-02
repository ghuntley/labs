#!/usr/bin/env python3
"""Checks every cue: bars add up, tempos match games/shrek/audio/cues.js, and melodies sit on their chords."""
import os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cues import CUES

src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../games/shrek/audio/cues.js')).read()
table = lambda n: {k: int(v) for k, v in re.findall(r'(\w+): (\d+)', re.search(n + r' = \{(.*?)\}', src, re.S).group(1))}
TEMPO, METER = table('TEMPO'), table('METER')


def fit(c):
    """Share of strong-beat melody time spent on chord tones."""
    good = tot = 0
    for p in c.parts:
        if p.inst == 'perc': continue
        for t, d, q, v, k in p.ev:
            if abs(t - round(t)) < 1e-6 and d >= 1 and 'legato' in k:
                tot += d; good += d * (q % 12 in c.chord(t).pcs or (q - 2) % 12 in c.chord(t).pcs and d < 1.5)
    return good / tot if tot else 1


bad = 0; secs = 0; lay = 0
for n in sorted(set(TEMPO) | set(CUES)):
    if n not in CUES or n not in TEMPO: print('missing', n); bad += 1; continue
    c = CUES[n]()
    if c.bpm != TEMPO[n] or c.m != METER.get(n, 4): c.warn.append(f'tempo {c.bpm}/{c.m} differs from cues.js')
    L = c.beats * c.spb; secs += L; hi = any(p.layer for p in c.parts); lay += L * hi
    for p in c.parts:
        for t, *_ in p.ev:
            if t >= c.beats + 1e-6: c.warn.append(f'{p.inst} runs past the end'); break
    f = fit(c)
    print(f'{n:14} {L:5.1f}s {"+layer" if hi else "      "} fit {f:.2f}  {len(c.parts)} parts')
    for w in c.warn: print('   ', w); bad += 1
print(f'{secs:.0f}s of music, {lay:.0f}s of layers')
sys.exit(1 if bad else 0)
