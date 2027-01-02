# Textures every set shares: grime and surface imperfections.
import sys, os
import numpy as np, cv2
from common import *
import fetch
from gentex import pnoise, blur, sstep

def ch(i, k, S=512): return load_img(fetch.acg(i)[k], 'L', S)
def normz(a, lo=1, hi=99): lo, hi = np.percentile(a, [lo, hi]); return np.clip((a - lo) / (hi - lo + 1e-6), 0, 1)
def centered(a, sd=0.18): return np.clip(0.5 + (a - a.mean()) / (a.std() + 1e-6) * sd, 0, 1)

def grime():
    S = 512
    smudge = centered(ch('Smear002', 'r') * 0.6 + pnoise(S, 6, 3) * 0.25 + ch('Scratches003', 'o') * 0.5)
    dirt = normz(blur(ch('SurfaceImperfections008', 'o'), 1.0) * 0.6 + pnoise(S, 8, 7, 5) * 0.6)
    macro = centered(pnoise(S, 4, 11, 5), 0.2)
    save_img(np.dstack([smudge, dirt, macro]), f'{OUT}/grime.webp', 82)

if __name__ == '__main__': grime()
