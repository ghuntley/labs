"""Hairstyles and beards of the cast. Short hair is groomed over the scalp (groom.py); hair that hangs, is tied
or is wound into a knot is laid as layered strand cards."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from groom import Groom, C0, dome, to_sph, grid_lookup, from_sph
import hair

STYLES = {}
CUR = ''


def style(f=None, name=None):
    def d(fn): STYLES[name or fn.__name__] = fn; return fn
    return d(f) if f else d


def add(name, fn, *a, **k): STYLES[name] = lambda: fn(*a, **k)
def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def az(P): return np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)   # 0 front .. pi back


# hairline height by azimuth: forehead, temple, sideburn, over the ear, nape
HA = np.array([0.0, 0.3, 0.55, 0.75, 0.90, 1.00, 1.06, 1.10, 1.14, 1.20, 1.26, 1.30, 1.38, 1.41, 1.47, 1.60, 1.72, 1.82, 1.92, 2.10, 2.4, 2.8, 3.15])
HY = np.array([.362, .362, .363, .362, .359, .355, .350, .344, .336, .330, .318, .296, .294, .303, .309, .311, .308, .300, .286, .268, .254, .248, .247])


def hairline(front=0.0, recede=0.0, nape=0.0, burn=0.0, temple=0.0, peak=0.0, soft=0.0, ear=0.0):
    """Offsets in metres; positive values raise the line."""
    A2 = np.linspace(0, 3.15, 320)
    w = lambda *v: np.interp(A2, v[0], v[1])
    Y = np.interp(A2, HA, HY)
    if soft: Y = lerp(Y, w([0, 0.5, 0.8, 1.0, 1.1, 1.2, 1.32, 1.45, 1.6, 1.8, 2.0, 2.4, 3.15], [.362, .361, .357, .350, .338, .326, .308, .308, .310, .300, .280, .256, .248]), soft)
    Y = Y + front * w([0, 0.9, 1.15], [1, 0.8, 0])
    Y += recede * w([0, 0.25, 0.65, 0.9, 1.08], [0.2, 0.45, 1.0, 0.8, 0])
    Y -= peak * w([0, 0.25], [1, 0])
    Y += temple * w([0.95, 1.12, 1.28], [0, 1, 0])
    Y += burn * w([1.25, 1.30, 1.38, 1.42], [0, 1, 1, 0])
    Y += ear * w([1.4, 1.5, 1.75, 1.9], [0, 1, 1, 0])
    Y += nape * w([1.9, 2.4], [0, 1])
    Y = ndimage.gaussian_filter1d(Y, 5.0, mode='nearest')
    return lambda P: P[..., 1] - np.interp(az(P), A2, Y)


def top(P, a=0.335, b=0.375): return ss(a, b, P[..., 1])
def front(P, a=0.0, b=0.1): return ss(a, b, P[..., 2])
def back(P, a=0.0, b=-0.05): return ss(a, b, P[..., 2])
def ramp(e, d=0.02): return ss(-0.002, d, e) ** 0.8
def g3(P, c, r): return np.exp(-(((P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))
def one(x): return np.ones_like(x)
def lump(P, seed, f=24, k=0.5): return 1 + (fbm3(P, f, 2, seed) - 0.5) * k


def comb(topf, side=(-0.8, -0.6), backf=None, a=0.33, b=0.375, whorl=None):
    """Flow over the head: topf(x,y,z) on top, (down, back) on the sides, down at the back."""
    def flow(P, N):
        x, y, z = P.T
        s = V3(x * 3, side[0] * one(x), side[1] * one(x))
        bk = backf(x, y, z) if backf else V3(x * 4, -one(x), -0.3 * one(x))
        d = lerp(s, bk, ss(1.7, 2.4, az(P))[:, None])
        d = lerp(norm(d), norm(topf(x, y, z)), top(P, a, b)[:, None])
        if whorl is not None:
            r = P - np.asarray(whorl); k = 0.35 * np.exp(-(np.linalg.norm(r, axis=1) / 0.03) ** 2)[:, None]
            d = lerp(norm(d), norm(r + np.cross(N, r) * 0.4), k)
        return d
    return flow


BASE = dict(fade=0.009, solid=0.016, wobble=0.005, ragged=0.010, edge_cards=0, over=0.004, tex=512, cards=220, grid=(20, 48), clumps=420,
            clump=0.5, clump_var=0.07, relief=0.3, card_w=0.018, card_lift=0.0025, fly=0.005, fly_n=30)


def G(line, thick, flow, L, seed, **k):
    meta = {m: k.pop(m) for m in ('sway', 'hang') if m in k}
    return Groom(line, thick, flow, L, seed, **{**BASE, **k}).build(CUR, **meta)


# ------------------------------------------------------------------ short hair
def swept(seed, H=0.012, side=0.004, L=0.06, lift=0.010, across=0.4, line=None, mess=0.5, loose=(), **k):
    """Longer on top, pushed up and across."""
    line = line or hairline(recede=0.004, nape=0.0, soft=0.6, temple=-0.004, ear=-0.006)
    def thick(P, N, e):
        t = top(P, 0.325, 0.385)
        v = side + H * t + lift * g3(P, [0.012 * np.sign(across or 1), 0.388, 0.09], [0.055, 0.03, 0.045])
        return v * lump(P, seed, 22, mess) * ramp(e, 0.03) * (0.4 + 0.6 * ss(0.25, 0.32, P[:, 1]))
    topf = lambda x, y, z: V3(across * (0.6 + 0.8 * ss(-0.03, 0.09, z)) + x * 3, lerp(0.0, 0.5, ss(-0.03, 0.09, z)), lerp(-1.0, -0.55, ss(-0.03, 0.09, z)))
    flow = comb(topf, (-0.9, -0.6), a=0.32, b=0.375, whorl=[0.0, 0.38, -0.04])
    def extra(g, hm):
        for x, r, s in loose: g.loose(hm, x, r, s)
    o = dict(jitter=0.06 + 0.1 * mess, wave=0.1 * mess, wave_f=70, smooth=2.5, extra=extra, lift=lambda P: 0.5 + 1.2 * top(P))
    return G(line, thick, flow, lambda P, e: 0.03 + L * top(P, 0.31, 0.37), seed, **{**o, **k})


def parted(seed, part=0.035, H=0.010, L=0.06, side=0.003, back_=0.7, line=None, quiff=0.004, **k):
    """Side parting. part>0 puts it on the wearer's left."""
    sg = 1 if part >= 0 else -1
    line = line or hairline(recede=0.008, nape=0.004)
    def thick(P, N, e):
        x = P[:, 0] * sg; px = abs(part); t = top(P, 0.335, 0.385)
        groove = np.exp(-((x - px) / 0.006) ** 2) * ss(-0.02, 0.04, P[:, 2])
        v = side + H * t * (0.55 + 0.45 * ss(px + 0.005, px - 0.03, x)) + quiff * g3(P, [sg * (px - 0.035), 0.385, 0.09], [0.045, 0.03, 0.05])
        return v * (1 - 0.5 * groove) * ramp(e, 0.02) * (0.4 + 0.6 * ss(0.23, 0.30, P[:, 1]))
    def topf(x, y, z):
        d = np.where(x * sg - abs(part) > 0, 1.0, -1.0) * sg
        return V3(d * (0.9 - 0.5 * ss(0.02, -0.05, z)), 0.2 * one(x), -back_ * one(x) - ss(0.03, -0.04, z))
    flow = comb(topf, (-0.6, -1.0), a=0.335, b=0.37, whorl=[0.01 * sg, 0.375, -0.045])
    o = dict(clumps=500, clump=0.4, clump_var=0.05, relief=0.22, jitter=0.04, wave=0.05, wave_f=70, card_w=0.02, card_lift=0.0015, over=0.006, card_tile=(0, 5), fly_n=12)
    return G(line, thick, flow, lambda P, e: 0.025 + L * top(P), seed, **{**o, **k})


def combed(seed, H=0.006, side=0.003, L=0.09, line=None, lift=0.0, **k):
    """Combed straight back."""
    line = line or hairline(soft=0.6, nape=0.004)
    thick = lambda P, N, e: (side + H * top(P) + lift * g3(P, [0, 0.385, 0.09], [0.06, 0.03, 0.05])) * ramp(e, 0.018)
    flow = lambda P, N: V3(P[:, 0] * 2.0, lerp(-0.5, 0.2, top(P, 0.30, 0.37)) - 0.8 * ss(-0.02, -0.07, P[:, 2]), -one(P[:, 0]))
    o = dict(clumps=600, clump=0.45, clump_var=0.05, relief=0.2, jitter=0.03, cards=160, card_w=0.022, card_lift=0.001, card_tile=(0, 5), fly_n=8)
    return G(line, thick, flow, lambda P, e: L * (0.6 + 0.4 * top(P)), seed, **{**o, **k})


def crop(seed, H=0.006, side=0.003, L=0.025, line=None, sweep=0.2, fwd=0.8, **k):
    line = line or hairline(recede=0.006, nape=0.006, burn=0.004)
    thick = lambda P, N, e: (side + H * top(P)) * ramp(e, 0.018) * (0.4 + 0.6 * ss(0.23, 0.30, P[:, 1]))
    flow = comb(lambda x, y, z: V3(sweep * one(x) + x * 4, 0.1 * one(x), fwd * one(x)), (-1.0, 0.1), whorl=[0.01, 0.38, -0.04])
    o = dict(jitter=0.12, clump=0.5, over=0.008, cards=160, fly_n=10, fly=0.003)
    return G(line, thick, flow, lambda P, e: 0.016 + L * top(P), seed, **{**o, **k})


def tousled(seed, H=0.014, side=0.007, L=0.045, fringe=0.016, sweep=0.4, line=None, mess=0.9, **k):
    """Uncombed hair falling forward over the forehead."""
    line = line or hairline(front=-0.003, nape=-0.004, soft=0.5, ear=-0.006)
    thick = lambda P, N, e: (side + H * top(P, 0.32, 0.38)) * lump(P, seed, 26, mess) * ramp(e, 0.02) * (0.5 + 0.5 * ss(0.24, 0.31, P[:, 1]))
    flow = comb(lambda x, y, z: V3(sweep * one(x) + x * 5, 0.0 * one(x), 0.9 * one(x) + (z + 0.04) * 6), (-1.0, 0.15), whorl=[0.01, 0.38, -0.04])
    o = dict(over=lambda P: 0.005 + fringe * front(P, 0.03, 0.10), wisp=1.0, wave=0.15, jitter=0.16, clump=0.65, clumps=320, clump_var=0.09, relief=0.4,
             cards=300, card_lift=0.004, fly=0.008, fly_n=50, smooth=2.2, card_tile=(0, 1, 6))
    return G(line, thick, flow, lambda P, e: 0.025 + L * top(P, 0.31, 0.37), seed, **{**o, **k})


def curly(seed, H=0.02, side=0.012, line=None, curl=90, amp=0.004, **k):
    line = line or hairline(soft=0.6, nape=0.004)
    thick = lambda P, N, e: (side + (H - side) * top(P, 0.31, 0.38)) * lump(P, seed, 45, 0.8) * ramp(e, 0.025)
    flow = comb(lambda x, y, z: V3(x * 6, 0.2 * one(x), z * 8 + 0.1), (-1.0, 0.0))
    o = dict(curl=curl, curl_a=amp, jitter=0.8, clump=0.3, clumps=700, clump_var=0.1, relief=0.5, cards=260, card_tile=(7,), card_w=0.022, card_lift=0.004, over=0.012, smooth=2.0, solid=0.018, card_in=0.012)
    return G(line, thick, flow, lambda P, e: 0.035 + 0 * e, seed, **{**o, **k})


add('loose', swept, 5, H=0.016, side=0.007, L=0.06, lift=0.010, across=0.8, line=hairline(front=-0.006, nape=-0.002, soft=0.7, ear=-0.008, temple=-0.008), mess=0.7, tex=768, cards=360, card_lift=0.003, fly=0.006, fly_n=40, sway=0.35, solid=0.012)
add('crew', crop, 6, H=0.006, side=0.0025, L=0.014, line=hairline(recede=0.008, nape=0.008, burn=0.008), cards=120, fly_n=0, tex=768, jitter=0.2)
add('neat', parted, 9, 0.034, 0.009, 0.055, 0.0025, 0.8, hairline(recede=0.006, nape=0.008, burn=0.008), 0.004, tex=768)
