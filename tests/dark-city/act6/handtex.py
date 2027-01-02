"""Paints the skin of the hand posed by hand.py and packs hand.bin.
   python3 handtex.py
Creases, ridges and colour are laid out in the hand's rest frame, so they run unbroken across UV seams."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from common import *

H = np.load(f'{WORK}/hand.npz')
mask = H['mask']; N = mask.shape[0]


def soft(a, s):
    """Blurs within the islands only."""
    w = nd.gaussian_filter(mask.astype(np.float32), s) + 1e-6
    return np.stack([nd.gaussian_filter(np.where(mask, a[..., i], 0), s) / w for i in range(a.shape[-1])], -1)


P = H['rest'][mask].astype(np.float64) * 1000          # millimetres
RN = soft(H['rn'], 6)[mask].astype(np.float64); RN /= np.linalg.norm(RN, axis=1, keepdims=True) + 1e-9
lab = soft(H['lab'], 5)[mask]; J = H['J'] * 1000

VOL = spectral((64, 64, 64), 1.2, 5, 2)


def n3(p, f, o=0):
    """3D noise in 0..1 with features about f mm across."""
    q = (p / f * 8 + o * 17.3).T
    return nd.map_coordinates(VOL, q, order=1, mode='grid-wrap')


def f3(p, f, o=0, k=3):
    s = sum(n3(p, f / 2 ** i, o + i) / 2 ** i for i in range(k)); return np.clip((s / (2 - 2 ** (1 - k)) - .5) * 1.6 + .5, 0, 1)


def cells(p, f, seed=0):
    """Distance to the nearest and second nearest of scattered points."""
    r = np.random.default_rng(seed); lo, hi = p.min(0) - f, p.max(0) + f
    n = int(np.prod(hi - lo) / f ** 3); pts = lo + r.random((n, 3)) * (hi - lo)
    d, _ = cKDTree(pts).query(p, 2, workers=-1); return d[:, 0] / f, d[:, 1] / f


def curve(pts, n=40):
    pts = np.asarray(pts, float); t = np.linspace(0, 1, len(pts)); u = np.linspace(0, 1, n)
    from scipy.interpolate import CubicSpline
    return CubicSpline(t, pts)(u), u


def line(q, pts, w):
    c, u = curve(pts, 120); d, i = cKDTree(c).query(q, workers=-1); s = u[i]
    taper = np.sin(np.clip(s, 0, 1) * np.pi) ** .6
    return np.exp(-(d / (w * (.4 + .6 * taper))) ** 2) * taper


# ---- where each texel lies along its digit
best = np.full(len(P), 1e9); dig = np.zeros(len(P), int); along = np.zeros(len(P)); side = np.zeros(len(P)); across = np.zeros(len(P))
marks = []
for i, js in enumerate(J):
    acc = 0; mk = [0]
    for k in range(3):
        a, b = js[k], js[k + 1]; ax = b - a; L = np.linalg.norm(ax); ax /= L
        up = np.array([0, 0, 1.]) if i < 4 else np.array([.3, -.7, .65]); up = up - ax * (up @ ax); up /= np.linalg.norm(up); sd = np.cross(ax, up)
        q = P - a; t = np.clip(q @ ax, -4 if k == 0 else 0, L); c = q - t[:, None] * ax; d = np.linalg.norm(c, axis=1)
        w = d < best; best[w] = d[w]; dig[w] = i; along[w] = acc + t[w]; side[w] = RN[w] @ up; across[w] = c[w] @ sd
        acc += L; mk.append(acc)
    marks.append(mk)
marks = np.array(marks)
isf = ss(.02, .4, lab[:, 1]) * ss(18, 13, best)
tot = marks[dig, 3]; u = along / tot

palmness = ss(-.2, .6, side * isf + RN[:, 2] * (1 - isf))
nail = ss(.35, .7, lab[:, 2])
wob = (n3(P, 30, 1) - .5) * 2

# ---- creases of the fingers
crease = np.zeros(len(P)); fine = np.zeros(len(P))
for k, offs in ((0, [(13, 1.0), (15.5, .5)]), (1, [(-2.2, .7), (0, 1.0), (2.4, .6)]), (2, [(0, 1.0), (1.8, .4)])):
    for o, s in offs:
        at = marks[dig, k] + o + across * .08 * (1 if k != 1 else -.5) + wob * .8 + .04 * across ** 2 * .3
        g = np.exp(-((along - at) / .9) ** 2) * s
        if k == 0: g = g * (dig < 4)
        crease = np.maximum(crease, g * ss(-.3, .3, side))
        # wrinkles over the knuckle on the back
        if k: fine = np.maximum(fine, np.exp(-((along - marks[dig, k]) / 5) ** 2) * ss(0, -.5, side) * (.5 + .5 * np.sin(along * 4 + wob * 6)))
crease *= isf; fine *= isf

# ---- creases of the palm
q = P[:, :2] + np.c_[wob, (n3(P, 30, 7) - .5) * 2] * 2
inpalm = (1 - isf) * ss(0, .5, RN[:, 2])
ix, md, rg, lt, th = J[0, 0], J[1, 0], J[2, 0], J[3, 0], J[4, 1]
heart = line(q, [(lt[0] - 22, lt[1] - 14), (rg[0] - 20, rg[1]), (md[0] - 14, md[1] - 2), (ix[0] - 4, md[1] + 10)], .9)
head = line(q, [(ix[0] - 24, ix[1] + 10), (md[0] - 30, md[1] + 6), (rg[0] - 38, rg[1]), (lt[0] - 46, lt[1] + 2)], .9)
life = line(q, [(ix[0] - 24, ix[1] + 10), (md[0] - 40, md[1] + 2), (md[0] - 62, md[1] - 6), (18, md[1] - 4), (6, md[1] + 2)], 1.1)
fate = line(q, [(14, md[1] - 12), (40, md[1] - 10), (md[0] - 16, md[1] - 6)], .6) * .6
wrist = (line(q, [(2, -30), (0, 0), (3, 30)], 1.0) + line(q, [(-5, -28), (-7, 0), (-4, 28)], .8) * .6)
pc = np.clip(heart + head + life + fate + wrist, 0, 1) * inpalm
# the web of lesser lines
d1, d2 = cells(P + wob[:, None] * 2, 7, 3)
web = (1 - ss(0, .16, d2 - d1)) * ss(.45, .8, n3(P, 25, 11)) * inpalm
crease = np.maximum(crease, pc)

# ---- ridges and pores
tipc = J[dig, 2] * .45 + J[dig, 3] * .55
rr = np.linalg.norm(P - tipc, axis=1)
ridge_f = np.sin(np.where(u > .72, rr, along + across * .3) * 2 * np.pi / 1.1 + wob * 5)
ridge_p = np.sin((P[:, 0] * .8 + P[:, 1] * .6) * 2 * np.pi / 1.3 + wob * 8 + f3(P, 30, 4) * 30)
ridge = (ridge_f * isf + ridge_p * (1 - isf)) * palmness
e1, e2 = cells(P, 1.6, 9)
pore = (1 - ss(.1, .5, e1))
grain = f3(P, 3, 21)

height = -crease * .8 - web * .2 - fine * .4 + ridge * .05 - pore * .08 * (1 - palmness * .5) + (grain - .5) * .2 + (f3(P, 25, 30) - .5) * .6
height *= 1 - nail

# ---- colour
base, red, pale, deep = rgb('c49a80'), rgb('b8705c'), rgb('d2ae98'), rgb('7a4a3a')
mott = f3(P, 18, 40, 4); mott2 = f3(P, 6, 50)
flush = np.clip(ss(.6, 1, u) * isf * .7 + ss(.4, .8, mott) * .4 + np.exp(-((along - marks[dig, 1]) / 6) ** 2) * isf * .3, 0, 1)
hollow = np.exp(-(((P[:, 0] - 62) / 22) ** 2 + ((P[:, 1] - 0) / 18) ** 2)) * inpalm
col = mix(np.tile(base, (len(P), 1)), red, flush * .45)
col = mix(col, pale, hollow * .5 + (1 - palmness) * 0)
col = mix(col, rgb('a87c64'), (1 - palmness) * .5)
col *= (.96 + .08 * mott2)[:, None]
col = mix(col, deep, np.clip(crease * .4 + web * .08 + fine * .15, 0, 1))
col = mix(col, rgb('c8a090'), nail * .8)
rough = .5 + (mott2 - .5) * .16 + crease * .1 - flush * .06 - .05 * palmness
rough = rough * (1 - nail) + .28 * nail


def img(v, fill=0.):
    o = np.full((N, N) + v.shape[1:], fill, np.float32); o[mask] = v; return bleed(o, mask)


hm = nd.gaussian_filter(img(height), .8)
nm = normal_map(hm, 2.2, tile=False)
ao = H['ao'][..., 0]; ao2 = H['ao2']
occ = np.clip(ao * .75 + ao2 * .25, 0, 1); occ = bleed(nd.gaussian_filter(bleed(occ, mask), 1.2), mask)
C = nd.gaussian_filter(img(col), (.7, .7, 0))
# a share of the occlusion goes into the colour, warmed as light under skin is
C = C * (1 - (1 - occ[..., None]) * np.array([.35, .5, .55]))
save('hand_c', C, 88); save('hand_n', nm, 90)
save('hand_m', np.stack([.25 + .75 * occ, img(rough, .5), np.zeros_like(occ)], -1), 88)

M = Meshes(wrist=H['wrist'].round(3).tolist(), tips=H['PJ'][:, 3].round(3).tolist())
M.add('hand', H['p'], H['n'], H['t'], H['uv'])
M.add('hand~', H['p~'], H['n~'], H['t~'], H['uv~'])
M.save('hand')
