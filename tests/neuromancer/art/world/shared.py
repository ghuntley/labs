# Textures every set shares: grime and surface imperfections.
import sys, os
import numpy as np, cv2
from common import *
import fetch
from gentex import pnoise, blur, sstep

def ch(i, k, S=1024): return load_img(fetch.acg(i)[k], 'L', S)
def normz(a, lo=1, hi=99): lo, hi = np.percentile(a, [lo, hi]); return np.clip((a - lo) / (hi - lo + 1e-6), 0, 1)
def centered(a, sd=0.18): return np.clip(0.5 + (a - a.mean()) / (a.std() + 1e-6) * sd, 0, 1)

def grime():
    S = 1024
    smudge = centered(ch('Smear002', 'r') * 0.6 + pnoise(S, 6, 3) * 0.25 + ch('Scratches003', 'o') * 0.5)
    dirt = normz(blur(ch('SurfaceImperfections008', 'o'), 1.0) * 0.6 + pnoise(S, 8, 7, 5) * 0.6)
    macro = centered(pnoise(S, 4, 11, 5), 0.2)
    save_img(np.dstack([smudge, dirt, macro]), f'{OUT}/grime.webp', 88)

def earth():
    """NASA Blue Marble, its cloud composite, Black Marble and the water mask (public domain), via games/earth/data."""
    E = f'{REPO}/games/earth/data'; S = (2048, 1024)
    c = load_img(f'{E}/color.webp', 'RGB', S); cl = load_img(f'{E}/clouds.webp', 'L', S); nt = load_img(f'{E}/night.webp', 'L', S)
    mk = load_img(f'{E}/mask.webp', 'RGB', S)
    save_img(c, f'{OUT}/sky/earth.webp', 82)
    save_img(np.dstack([cl, nt, mk[..., 0]]), f'{OUT}/sky/earthx.webp', 80)

if __name__ == '__main__':
    earth()
    grime()
    import art; art.rooms_atlas(f'{OUT}/rooms.webp')
    os.makedirs(f'{OUT}/sky', exist_ok=True); save_img(art.rs(art.src('aerial'), 1024, 1024), f'{OUT}/sky/land.webp', 82)
