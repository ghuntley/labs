"""Bakes the tailoring of garments into one atlas laid out over the body.

  python weave.py [OUT_DIR]

tailor.webp, four tiles of 512: the front of the torso, its back, a sleeve unrolled
(x along the arm, y around it) and a trouser leg unrolled (x around, y down).
  r  height of folds
  g  seams of fitted garments (coats, gowns)
  b  seams and patches of plain garments
Coordinates are metres on a body 1.8 m tall; js/cast.js reads them back.
"""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
N = 512
# tile extents: torso x -0.3..0.3, y 0.95..1.6; arm x 0.18..0.8; leg y 0.1..1.05
TORSO = (-0.3, 0.3, 0.95, 1.6); ARM = (0.18, 0.8); LEG = (0.1, 1.05)
WAIST, NECK, SHO, ELB, WRI, KNEE = 1.126, 1.551, 1.443, 0.488, 0.76, 0.525


class Tile:
    def __init__(s, ext, wrap=None, seed=0):
        s.x0, s.x1, s.y0, s.y1 = ext; s.wrap = wrap; s.r = np.random.default_rng(seed)
        v, u = (np.mgrid[0:N, 0:N] + 0.5) / N
        s.X = s.x0 + u * (s.x1 - s.x0); s.Y = s.y1 - v * (s.y1 - s.y0); s.h = np.zeros((N, N))
        s.L = [Image.new('L', (N * 2, N * 2)) for _ in range(2)]; s.D = [ImageDraw.Draw(i) for i in s.L]

    def d(s, a, ax):
        if s.wrap == ax:
            p = (s.x1 - s.x0) if ax == 0 else (s.y1 - s.y0); return (a + p / 2) % p - p / 2
        return a

    def fold(s, cx, cy, ang, L, w, amp, bend=0.0):
        dx, dy = s.d(s.X - cx, 0), s.d(s.Y - cy, 1); ca, sa = math.cos(ang), math.sin(ang)
        u = (dx * ca + dy * sa) / L; v = (-dx * sa + dy * ca) - bend * L * u * u
        env = np.clip(1 - u * u, 0, 1) ** 1.2; ww = w * (0.35 + 0.65 * env)
        s.h += amp * env * (np.exp(-(v / ww) ** 2) - 0.8 * np.exp(-((v - ww * 1.5) / (ww * 0.7)) ** 2))

    def px(s, p): return [((x - s.x0) / (s.x1 - s.x0) * N * 2, (s.y1 - y) / (s.y1 - s.y0) * N * 2) for x, y in p]

    def seam(s, ch, pts, w=3, val=255, both=False, dash=False):
        for sg in ((1, -1) if both else (1,)):
            P = s.px([(x * sg, y) for x, y in pts])
            if dash:
                for i in range(0, len(P) - 1, 2): s.D[ch].line(P[i:i + 2], fill=val, width=w)
            else: s.D[ch].line(P, fill=val, width=w, joint='curve')

    def out(s):
        h = ndimage.gaussian_filter(s.h, 1.2, mode='wrap' if s.wrap is not None else 'nearest')
        h = np.clip(0.5 + h * 0.4, 0, 1)
        ch = [ndimage.gaussian_filter(np.asarray(i.resize((N, N), Image.BOX), float) / 255, 0.8) for i in s.L]
        return np.stack([h, *ch], -1)


def bez(a, b, c, n=40):
    a, b, c = map(np.asarray, (a, b, c)); t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c


def torso(back, seed):
    T = Tile(TORSO, seed=seed); r = T.r
    for i in range(16):  # gathers above the belt
        x = r.uniform(-0.2, 0.2); T.fold(x, WAIST + r.uniform(0.04, 0.1), math.pi / 2 + r.normal(0, 0.35), r.uniform(0.04, 0.09), r.uniform(0.006, 0.012), r.uniform(0.4, 0.9), r.normal(0, 0.2))
    for sg in (1, -1):
        for i in range(6):  # pulls from the armpit
            x, y = sg * r.uniform(0.09, 0.17), SHO - r.uniform(0.08, 0.22)
            T.fold(x, y, (0.7 if sg > 0 else math.pi - 0.7) + r.normal(0, 0.2), r.uniform(0.05, 0.1), r.uniform(0.007, 0.013), r.uniform(0.4, 0.8), r.normal(0, 0.2))
        for i in range(5):
            T.fold(sg * r.uniform(0.02, 0.18), r.uniform(1.0, 1.45), r.uniform(0, 3.14), r.uniform(0.06, 0.12), r.uniform(0.012, 0.02), r.uniform(0.2, 0.4), r.normal(0, 0.3))
    # fitted: princess seams, armholes, side seams
    T.seam(0, bez((0.15, SHO - 0.06), (0.06, WAIST + 0.12), (0.11, 0.96)), 4, both=True)
    T.seam(0, bez((0.158, SHO - 0.065), (0.068, WAIST + 0.12), (0.118, 0.96), 120), 2, 150, True, True)
    T.seam(0, bez((0.17, SHO + 0.1), (0.15, SHO - 0.02), (0.2, SHO - 0.12)), 4, both=True)
    T.seam(0, bez((0.0, WAIST + 0.005), (0.1, WAIST), (0.22, WAIST + 0.01)), 4, both=True)
    if back:
        T.seam(0, [(0, 1.6), (0, 0.95)], 4); T.seam(0, bez((0.0, SHO - 0.03), (0.1, SHO - 0.02), (0.2, SHO - 0.06)), 4, both=True)
        T.seam(1, bez((0.0, SHO - 0.01), (0.1, SHO), (0.22, SHO - 0.03)), 5, both=True)
    else:
        T.seam(0, bez((0.06, SHO + 0.1), (0.12, SHO + 0.02), (0.2, SHO + 0.03)), 4, both=True)
        # pocket welt
        T.seam(0, [(0.09, WAIST + 0.2), (0.15, WAIST + 0.205)], 5, both=True)
        T.seam(1, bez((0.0, NECK - 0.13), (0.06, NECK - 0.12), (0.09, NECK - 0.04)), 4, 160, both=True)
    # plain: side seams, armholes and a darned patch
    T.seam(1, bez((0.18, SHO + 0.1), (0.16, SHO - 0.03), (0.2, SHO - 0.14)), 5, both=True)
    T.seam(1, bez((0.19, SHO - 0.12), (0.17, WAIST + 0.1), (0.2, 0.96)), 5, both=True)
    cx, cy = (-0.09, WAIST + 0.13) if not back else (0.08, SHO - 0.15)
    box = [(cx - 0.035, cy - 0.03), (cx + 0.035, cy - 0.035), (cx + 0.04, cy + 0.03), (cx - 0.03, cy + 0.035), (cx - 0.035, cy - 0.03)]
    T.D[1].polygon(T.px(box), fill=70); T.seam(1, box, 4)
    return T.out()


def arm(seed):
    C = 0.36  # girth; y = 0 is the front of the arm, +C/4 the top
    T = Tile((*ARM, -C / 2, C / 2), wrap=1, seed=seed); r = T.r
    for i in range(22):
        x = ELB + r.normal(0, 0.05); T.fold(x, r.uniform(-C / 2, C / 2), math.pi / 2 + r.normal(0, 0.45), r.uniform(0.05, 0.1), r.uniform(0.006, 0.011), r.uniform(0.5, 1.0), r.normal(0, 0.25))
    for i in range(12):
        T.fold(WRI - r.uniform(0.03, 0.14), r.uniform(-C / 2, C / 2), math.pi / 2 + r.normal(0, 0.4), r.uniform(0.04, 0.08), r.uniform(0.005, 0.009), r.uniform(0.4, 0.8), r.normal(0, 0.2))
    for i in range(8):
        T.fold(r.uniform(0.24, 0.38), r.uniform(-C / 2, C / 2), r.normal(0.6, 0.3), r.uniform(0.05, 0.1), r.uniform(0.008, 0.014), r.uniform(0.3, 0.6), r.normal(0, 0.2))
    T.seam(0, [(0.2, -C / 4), (0.8, -C / 4)], 4); T.seam(0, [(0.2, C * 0.36), (0.8, C * 0.36)], 4)
    T.seam(0, [(0.25, -C / 2), (0.25, C / 2)], 5); T.seam(0, bez((0.258, -C / 2), (0.258, 0), (0.258, C / 2), 100), 2, 150, dash=True)
    T.seam(1, [(0.2, -C / 4), (0.8, -C / 4)], 5); T.seam(1, [(0.27, -C / 2), (0.27, C / 2)], 5)
    T.seam(1, bez((0.28, -C / 2), (0.28, 0), (0.28, C / 2), 80), 3, 180, dash=True)
    return T.out()


def leg(seed):
    C = 0.5  # x = 0 front, +C/4 outside
    T = Tile((-C / 2, C / 2, *LEG), wrap=0, seed=seed); r = T.r
    for i in range(20):
        T.fold(r.uniform(-C / 2, C / 2), KNEE + r.normal(0, 0.06), r.normal(0, 0.35), r.uniform(0.06, 0.12), r.uniform(0.007, 0.013), r.uniform(0.5, 1.0), r.normal(0, 0.25))
    for i in range(12):
        T.fold(r.uniform(-C / 2, C / 2), r.uniform(0.72, 0.95), r.normal(0.6, 0.3), r.uniform(0.07, 0.14), r.uniform(0.008, 0.014), r.uniform(0.4, 0.8), r.normal(0, 0.2))
    for i in range(8):
        T.fold(r.uniform(-C / 2, C / 2), r.uniform(0.2, 0.42), r.normal(0, 0.3), r.uniform(0.06, 0.1), 0.01, 0.6)
    T.seam(0, [(C / 4, 0.1), (C / 4, 1.05)], 4); T.seam(0, [(-C / 4, 0.1), (-C / 4, 1.05)], 4)
    T.seam(0, [(0, 0.3), (0, 0.9)], 3, 90)  # pressed crease
    T.seam(1, [(C / 4, 0.1), (C / 4, 1.05)], 5); T.seam(1, [(-C / 4, 0.1), (-C / 4, 1.05)], 5)
    return T.out()


if __name__ == '__main__':
    os.makedirs(f'{OUT}/tex', exist_ok=True)
    A = np.concatenate([np.concatenate([torso(False, 1), torso(True, 2)], 1), np.concatenate([arm(3), leg(4)], 1)], 0)
    Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/tex/tailor.webp', quality=88, method=5)
    print('tailor', os.path.getsize(f'{OUT}/tex/tailor.webp') // 1024, 'KB')
