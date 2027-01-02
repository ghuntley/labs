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
            clump=0.55, clump_var=0.09, relief=0.4, card_w=0.018, card_lift=0.0025, fly=0.004, fly_n=24, contrast=1.3, var=0.1)


def G(line, thick, flow, L, seed, **k):
    meta = {m: k.pop(m) for m in ('sway', 'hang') if m in k}
    k = {**BASE, **k}
    k['clump_var'] = max(k['clump_var'], 0.08); k['relief'] = max(k['relief'], 0.35)
    if k['tex'] >= 768: k.setdefault('grid', (26, 60)); k['grid'] = (26, 60)
    # the mass of hair is made of locks, so its surface swells and dips along the comb
    bump = k.pop('bump', 0.25)
    def lumpy(P, N, e):
        v = np.asarray(thick(P, N, e), float)
        return v * (1 + bump * (fbm3(P * [1.6, 1.0, 0.8], 55, 2, seed + 50) - 0.5) * 2.5 * ss(0.004, 0.012, v))
    return Groom(line, lumpy, flow, L, seed, **k).build(CUR, **meta)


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


def thin(seed, H=0.006, recede=0.03, sparse=0.7, **k):
    """Thinning hair combed back."""
    dens = lambda P, e: 1 - (1 - sparse) * ss(0.35, 0.39, P[..., 1]) * (0.6 + 0.8 * fbm3(P.reshape(-1, 3), 40, 2, seed).reshape(e.shape))
    return combed(seed, H, 0.004, 0.07, hairline(front=0.008, recede=recede, nape=0.004, burn=0.006), 0.0, **{'density': dens, 'fade': 0.012, 'solid': 0.02, 'cards': 120, **k})


def balding(seed, H=0.006, **k):
    base = hairline(nape=0.004, burn=0.006)
    line = lambda P: np.minimum(base(P), np.interp(az(P), [0, 0.8, 1.05, 1.3, 1.6, 2.2, 3.15], [0.0, 0.0, 0.335, 0.35, 0.358, 0.356, 0.35]) - P[..., 1])
    return G(line, lambda P, N, e: H * ramp(e, 0.02), lambda P, N: V3(P[:, 0] * 3, -0.8 * one(P[:, 0]), -0.6 * one(P[:, 0])), 0.035, seed, **{'fade': 0.012, 'solid': 0.02, 'cards': 80, 'strands': 14000, 'clumps': 200, **k})


def tufts(n=120, L=0.03, w=0.018, up=0.5, tiles=(0, 1, 2), where=None, jit=0.25, also=None):
    """Locks that rise out of the volume, follow the comb and settle again, breaking up its outline."""
    def extra(g, hm):
        rng = g.rng; P = g.roots(n, lo=0.014, weight=where or (lambda P, e: 0.15 + top(P, 0.32, 0.37)))
        K = 7; t = np.linspace(0, 1, K)
        Ls = L * 1.5 * rng.uniform(0.7, 1.3, len(P))
        SP, ln = g.trace(P, Ls, K - 1, jit * 0.6, stop=False)
        for i in range(len(P)):
            q = SP[i]; e = g.at(g.E, q); th = g.at(g.TH, q)
            out = np.where(e < 0.004)[0]
            if len(out):
                if out[0] < 4: continue
                q, th = q[:out[0]], th[:out[0]]
            tt = np.linspace(0, 1, len(q))
            rise = up * 0.012 * rng.uniform(0.5, 1.3) * np.clip(0.3 + th / 0.012, 0.3, 1.2)
            h = -np.minimum(th, 0.008) * (1 - ss(0, 0.35, tt)) + rise * np.sin(np.pi * np.minimum(tt * 0.85, 1)) ** 0.8 + 0.001
            g.add_card(hm, g.surf(q, h), w * rng.uniform(0.7, 1.3), int(rng.choice(tiles)), taper=0.6, twist=rng.normal(0, 0.15), fade=0.9, a0=0.55 + 0.15 * rng.random())
        if also: also(g, hm)
    return extra


HI = dict(tex=768)
add('loose', swept, 5, H=0.012, side=0.008, L=0.06, lift=0.007, across=0.8, line=hairline(front=-0.006, nape=-0.002, soft=0.7, ear=-0.008, temple=-0.008), mess=0.8, tex=1024, cards=360, card_lift=0.003,
    fly=0.006, fly_n=40, sway=0.35, solid=0.012, extra=tufts(160, 0.04, 0.02, 0.6, (0, 1, 2, 6)))
add('crew', crop, 6, H=0.008, side=0.004, L=0.02, line=hairline(recede=0.010, nape=0.006, burn=0.004), cards=160, fly_n=0, jitter=0.2, solid=0.012, extra=tufts(120, 0.02, 0.014, 0.3, (1, 2, 3)), bump=0.15, **HI)
add('neat', parted, 9, 0.034, 0.009, 0.055, 0.0025, 0.8, hairline(recede=0.006, nape=0.008, burn=0.008), 0.004, extra=tufts(70, 0.03, 0.018, 0.3), **HI)
add('officer', swept, 7, H=0.009, side=0.0035, L=0.045, lift=0.006, across=0.3, line=hairline(recede=0.008, nape=0.008, burn=0.008, soft=0.3), mess=0.4, cards=200, card_lift=0.0015, fly_n=10, fly=0.003, extra=tufts(90, 0.035, 0.018, 0.3), bump=0.2, **HI)
add('crop', crop, 8, H=0.007, side=0.0035, L=0.022, extra=tufts(90, 0.02, 0.014, 0.3, (1, 2, 3)), bump=0.15)
add('buzz', crop, 10, H=0.002, side=0.0015, L=0.008, line=hairline(recede=0.008, nape=0.008, burn=0.008), cards=0, fade=0.01, solid=0.02, scalp=0.8, jitter=0.3, fly_n=0)
add('grey_crop', crop, 11, H=0.008, side=0.004, L=0.02, line=hairline(front=0.004, recede=0.016, nape=0.006, burn=0.008), sweep=0.1, fwd=-0.6, extra=tufts(100, 0.022, 0.014, 0.3, (1, 2, 3)), bump=0.15, **HI)
add('parted', parted, 12, -0.032, 0.011, 0.065, 0.004, 0.6, hairline(recede=0.006, nape=0.004), 0.005, extra=tufts(70, 0.035, 0.02, 0.3))
add('statesman', parted, 13, 0.036, 0.011, 0.08, 0.004, 1.0, hairline(front=0.006, recede=0.018, nape=0.004, burn=0.006), 0.007, extra=tufts(80, 0.045, 0.02, 0.25), bump=0.2, **HI)
add('slick', combed, 14, H=0.008, side=0.004, L=0.09, line=hairline(front=0.004, recede=0.014, nape=0.004, burn=0.004), lift=0.006, extra=tufts(70, 0.045, 0.02, 0.25))
add('quiff', swept, 15, H=0.012, side=0.003, L=0.05, lift=0.016, across=0.4, line=hairline(recede=0.004, nape=0.006, burn=0.006), mess=0.5, extra=tufts(120, 0.035, 0.018, 0.6))
add('messy', swept, 16, H=0.014, side=0.008, L=0.05, lift=0.008, across=-0.5, line=hairline(front=-0.003, nape=-0.004, soft=0.6, ear=-0.008), mess=1.0, cards=300, card_lift=0.004, fly=0.008, fly_n=50,
    extra=tufts(180, 0.035, 0.02, 0.7, (0, 1, 6), jit=0.5), sway=0.3)
add('fringe', swept, 17, H=0.012, side=0.005, L=0.05, lift=0.008, across=-0.7, line=hairline(front=-0.004, nape=0.002, soft=0.6), mess=0.6, extra=tufts(100, 0.035, 0.02, 0.45))
add('thin', thin, 18)
add('wispy', thin, 19, H=0.008, recede=0.025, sparse=0.6, cards=200, card_lift=0.004, fly=0.01, fly_n=60, jitter=0.15, wave=0.15, extra=tufts(60, 0.035, 0.016, 0.5, (2, 3), jit=0.4))
add('balding', balding, 20)
add('curly', curly, 21, H=0.018, side=0.012, card_lift=0.003, card_w=0.018, cards=320)
add('coils', curly, 22, H=0.007, side=0.004, curl=140, amp=0.002, cards=60, card_w=0.014, card_lift=0.001, fly_n=0)
add('unkempt', swept, 23, H=0.014, side=0.010, L=0.07, lift=0.004, across=0.3, line=hairline(front=0.004, recede=0.016, nape=-0.008, ear=-0.01), mess=1.0, cards=300, card_lift=0.005, fly=0.01, fly_n=60,
    extra=tufts(180, 0.045, 0.02, 0.7, (0, 1, 6), jit=0.5))


# ------------------------------------------------------------------ longer hair
import locks as LK
import beard as BD


def fem(**k): return hairline(**{'soft': 1.0, 'front': -0.002, 'nape': -0.004, **k})
def LH(fn=LK.long_hair, **k): return lambda: fn(CUR, **k)


def strands_by_face(n=3, L=0.12, x=0.045):
    """A few fine strands loose beside the face."""
    def f(hm, g, sh, rng):
        for sg in (1, -1):
            for i in range(n):
                r = LK.on(np.array([sg * (x + 0.01 * i), 0.35 - 0.008 * i, 0.09 - 0.01 * i]), 0.004)
                P = LK.curve([r, r + [sg * 0.02, -0.03, 0.0], [sg * (0.078 + 0.006 * i), 0.27, 0.06 - 0.01 * i], [sg * (0.075 + 0.01 * i), 0.33 - L * rng.uniform(0.8, 1.2), 0.05]], 10)
                hm.add(P, np.linspace(0.012, 0.006, 10), LK.outward(P), 12, rng.random(), 0, 0.6, 2, 0, 0.6, 4)
    return f


def fringe_(n=60, end=0.338, sweep=0.0, spread=0.062):
    def f(hm, g, sh, rng):
        for i in range(n):
            u = (i + rng.random()) / n * 2 - 1; x = u * spread
            r = LK.on(np.array([x * 0.5, 0.40, 0.05 + rng.uniform(0, 0.02)]), 0.006)
            e = end + 0.012 * abs(u) ** 2 + rng.uniform(-0.004, 0.004)
            t = np.linspace(0, 1, 8)
            P = np.array([LK.on(np.array([lerp(x * 0.5, x + sweep * 0.02, q), lerp(r[1], e, q), lerp(r[2], 0.13, min(1, q * 1.6))]), 0.008 + 0.004 * np.sin(q * 3) + 0.002 * (i % 3)) for q in t])
            hm.add(P, 0.02 * (1 - 0.3 * t), LK.outward(P), int(rng.choice((8, 9, 10, 11))), rng.random(), 0, 0.6, 2, 0, 0.6, 1 + i % 2)
    return f


STYLES['long'] = LH(line=fem(), seed=31, part=0.015, end=-0.12, a0=1.3, vol=0.011, lift=0.007, fore=0.16, wide=0.012, gap=0.04, n=90, tex=768, wave=0.005, wf=2.0, loose=0.25,
                    shape=lambda q: 0.08 * (1 - q) ** 3)
STYLES['bob'] = LH(line=fem(), seed=32, part=-0.025, end=0.185, a0=1.2, vol=0.015, lift=0.011, brow=0.006, wide=0.014, curl=0.018, n=70, w=0.036, tex=768, loose=0.2, shape=lambda q: -0.02 * (1 - q), sway=0.8)
STYLES['shoulder'] = LH(line=fem(), seed=33, part=0.02, end=0.165, a0=1.2, vol=0.012, lift=0.007, wide=0.014, curl=0.012, n=64, wave=0.004, wf=1.5, loose=0.3, shape=lambda q: -0.01 * (1 - q))
STYLES['crop_f'] = LH(line=fem(front=0.004), seed=34, part=-0.02, end=0.225, a0=1.35, vol=0.013, lift=0.012, wide=0.012, curl=0.02, drop=0.31, n=64, w=0.034, tex=768, wave=0.004, wf=1.5, loose=0.5, shape=lambda q: 0.02 * (1 - q) ** 2, sway=0.5)
STYLES['wavy'] = LH(line=fem(), seed=35, part=0.025, end=0.0, a0=1.2, vol=0.013, lift=0.008, fore=0.25, wide=0.018, gap=0.035, n=60, wave=0.010, wf=3.0, loose=0.4, tiles=(8, 13), locks=(13, 10), shape=lambda q: 0.06 * (1 - q) ** 2)
STYLES['kid'] = LH(line=fem(front=-0.004), seed=36, part=0.0, end=0.20, a0=1.05, vol=0.012, lift=0.003, wide=0.012, curl=0.012, n=56, w=0.036, form='child', extra=fringe_(), sway=0.6)
STYLES['shag'] = LH(line=hairline(front=0.0, recede=0.006, soft=0.6), seed=37, part=0.01, end=0.185, a0=1.25, vol=0.014, lift=0.010, wide=0.014, tuck=0.0, curl=-0.012, form='m', n=70, w=0.034, tex=768,
                    wave=0.008, wf=2.0, loose=1.2, tiles=(9, 13), locks=(10, 11, 13), shape=lambda q: 0.05 * (1 - q) ** 1.5, cap=dict(jitter=0.12, wave=0.2, clump=0.65),
                    brow=0.012, extra=lambda hm, g, sh, rng: [g.loose(hm, x, r, s, 3, 0.014, (2, 3)) for x, r, s in ((-0.03, 0.022, -0.9), (-0.012, 0.026, -0.6), (0.025, 0.02, 0.9))])
STYLES['mane'] = LH(line=fem(), seed=38, part=0.0, end=0.06, a0=1.2, vol=0.02, lift=0.02, wide=0.04, fore=0.3, gap=0.05, form='m', n=80, w=0.045, wave=0.012, wf=5, loose=0.5, tiles=(13,), locks=(13, 9), depth_=0.02,
                    cap=dict(curl=40, curl_a=0.006, jitter=0.4))


def bun(at, r=0.035, h=0.028, **k):
    def f():
        a = LK.on(np.array(at, float)); ax = norm(a - C0)
        def ex(g, hm):
            LK.knot(hm, g.rng, a + ax * h * 0.6, ax, r, h, 50, r * 0.6); LK.ring(hm, g.rng, a + ax * 0.006, ax, r * 0.7, 0.01, 4)
        return LK.gathered(CUR, k.get('line', fem()), a, extra=ex, **{m: v for m, v in k.items() if m != 'line'})
    return f


def tail(at, L=0.22, r=0.028, form='f', **k):
    def f():
        a = LK.on(np.array(at, float)); ax = norm(a - C0)
        def ex(g, hm):
            P = LK.curve([a, a + ax * 0.035 + [0, 0.005, 0], a + ax * 0.06 + [0, -0.05, 0], a + [0, -L * 0.6, -0.06], a + [0, -L, -0.07]], 16)
            P[3:] = LK.clear(P[3:], 0.04, form, -1); P = ndimage.gaussian_filter1d(P, 1.0, axis=0, mode='nearest')
            q = np.linspace(0, 1, 16)
            LK.bundle(hm, g.rng, P, r * np.interp(q, [0, 0.2, 0.5, 1], [0.5, 1.0, 0.9, 0.35]), 60, 0.03, 1.0, wave=0.004)
            LK.ring(hm, g.rng, P[1], P[2] - P[0], r * 0.62)
        return LK.gathered(CUR, k.get('line', fem()), a, extra=ex, hang=[round(float(a[1]), 3), round(float(a[1] - L), 3)], chest=0.3, **{m: v for m, v in k.items() if m != 'line'})
    return f


STYLES['bun'] = bun([0, 0.285, -0.08], 0.038, 0.028, vol=0.012, seed=41, tex=768, part=0.015)
STYLES['bun_hi'] = bun([0, 0.35, -0.07], 0.032, 0.026, vol=0.006, seed=42)
STYLES['topknot'] = bun([0, 0.41, -0.01], 0.028, 0.032, vol=0.005, seed=43, line=hairline(soft=0.5, recede=0.008))
STYLES['pony'] = tail([0, 0.33, -0.08], 0.22, 0.028, seed=44)
STYLES['tied'] = tail([0, 0.27, -0.08], 0.12, 0.02, 'm', seed=45, line=hairline(soft=0.6, recede=0.006), vol=0.008)
STYLES['under_hat'] = lambda: LK.gathered(CUR, hairline(recede=0.01, soft=0.5), LK.on(np.array([0, 0.40, -0.03])), 0.002, 46, 256, cards=0, fly_n=0)


# ------------------------------------------------------------------ beards
def B(name, kind, **k): STYLES[name] = lambda: BD.make(CUR, kind, **k)
B('b_full', 'full', seed=3, H=0.004, L=0.013, drop=0.003, hang=0.018, n=160, tex=768, fill=0.4, gain=0.8, hk=dict(w=0.010, mess=0.35, out=0.25, tiles=(1, 2, 3, 6)))
B('b_trim', 'full', seed=4, H=0.004, L=0.009, drop=0.004, hang=0.010, n=100, fill=0.5, hk=dict(w=0.010, mess=0.15))
B('b_short', 'short', seed=5, H=0.002, L=0.006, drop=0.003, fill=0.3, gain=0.7, cards=160, card_w=0.005, most=0.8)
B('b_sage', 'sage', seed=6, H=0.003, L=0.012, hang=0.05, n=50, fill=0.5, hk=dict(w=0.008, mess=0.2, gather=1.0, out=0.2, tiles=(1, 2, 3, 11)))
B('b_scrag', 'full', seed=7, H=0.003, L=0.014, drop=0.004, hang=0.06, n=90, fill=0.3, gain=0.7, hk=dict(w=0.009, mess=0.4, gather=0.8, tiles=(1, 2, 3, 11)))
B('b_curl', 'full', seed=8, H=0.007, L=0.012, hang=0.022, n=180, jitter=0.5, wave=0.5, fill=0.65, tiles=(7, 6), hk=dict(w=0.014, mess=0.5, tiles=(7, 6)))
B('b_goat', 'goatee', seed=9, H=0.003, L=0.008, fill=0.6)
