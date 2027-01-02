#!/usr/bin/env python3
"""Measures rendered cues: spectral balance, stereo width, quietest stretch, loop seam and how much the layer adds.
  measure.py [DIR]"""
import glob, os, sys
import numpy as np, soundfile as sf
from scipy import signal

D = sys.argv[1] if len(sys.argv) > 1 else '/tmp/w/music'
db = lambda x: 10 * np.log10(x + 1e-12)
print(f"{'cue':14} {'<120':>5} {'-500':>5} {'-2k':>5} {'-6k':>5} {'>6k':>5} {'side':>5} {'low':>5} {'seam':>5} {'layer':>5}")
for f in sorted(glob.glob(D + '/*.wav')):
    if f.endswith('.hi.wav'): continue
    x, sr = sf.read(f); h = f[:-4] + '.hi.wav'; lay = ''
    if os.path.exists(h):
        y, _ = sf.read(h); lay = f'{db((y ** 2).mean()) - db((x ** 2).mean()):5.1f}'; x = x + y
    m, s = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    fr, P = signal.welch(m, sr, nperseg=4096); tot = P.sum()
    B = [db(P[(fr >= a) & (fr < b)].sum() / tot) for a, b in ((0, 120), (120, 500), (500, 2000), (2000, 6000), (6000, 1e9))]
    n = sr; e = db((m[:len(m) // n * n].reshape(-1, n) ** 2).mean(1))
    w = sr // 20; seam = abs(db((m[-w:] ** 2).mean()) - db((m[:w] ** 2).mean()))
    print(f"{os.path.basename(f)[:-4]:14} " + ' '.join(f'{b:5.1f}' for b in B) + f" {db((s ** 2).mean()) - db((m ** 2).mean()):5.1f} {e.min() - np.median(e):5.1f} {seam:5.1f} {lay}")
