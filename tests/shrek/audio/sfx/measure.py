#!/usr/bin/env python3
"""Measures built sounds: length, loudness, peak, time to the main hit, brightness and loop seams.

  measure.py [DIR] [--tag]     --tag also asks the audio tagger what each sound is
"""
import glob, os, sys
import numpy as np, soundfile as sf
from scipy import signal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dsp
from dsp import SR

D = next((a for a in sys.argv[1:] if not a.startswith('-')), '/tmp/w/sfx')
clips = {os.path.basename(f)[:-4]: sf.read(f, dtype='float32')[0] for f in sorted(glob.glob(D + '/*.wav'))}
tags = {}
if '--tag' in sys.argv:
    import find
    tags = find.tag({k: v for k, v in clips.items() if k.endswith('.0') or k.startswith(('amb.', 'loop_'))})
print(f"{'sound':20} {'sec':>5} {'loud':>6} {'peak':>5} {'hit':>5} {'Hz':>6} {'<150':>5} {'seam':>5}")
for k, a in clips.items():
    e = dsp.env(a); fr, P = signal.welch(a, SR, nperseg=min(2048, len(a))); tot = P.sum() + 1e-20
    seam = ''
    if k.startswith(('amb.', 'loop_')):
        w = SR // 2; seam = f"{abs(10 * np.log10((a[-w:] ** 2).mean() + 1e-12) - 10 * np.log10((a[:w] ** 2).mean() + 1e-12)):5.1f}"
    t = ' ' + find.show(tags[k]) if k in tags else ''
    print(f"{k:20} {len(a) / SR:5.2f} {dsp.loud(a):6.1f} {np.abs(a).max():5.2f} {np.argmax(e) / 100:5.2f} {(fr * P).sum() / tot:6.0f} {P[fr < 150].sum() / tot:5.2f} {seam:>5}{t}")
