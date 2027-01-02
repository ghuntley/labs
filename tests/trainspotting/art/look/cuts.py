"""Haircuts, grown with groom.py. Each takes a seed and a few measures and returns a Groom."""
import numpy as np
from scipy import ndimage
from geo import *
from groom import Groom


def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def az(P): return np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)   # 0 in front, pi behind
def top(P, a=0.335, b=0.375): return ss(a, b, P[..., 1])
def front(P, a=0.0, b=0.1): return ss(a, b, P[..., 2])
def ramp(e, d=0.02): return ss(-0.002, d, e) ** 0.8
def g3(P, c, r): return np.exp(-(((P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))


# height of the hairline round the head: forehead, temple, sideburn, over the ear, nape
HA = [0.0, 0.3, 0.55, 0.75, 0.90, 1.00, 1.06, 1.10, 1.14, 1.20, 1.26, 1.30, 1.38, 1.41, 1.47, 1.60, 1.72, 1.82, 1.92, 2.10, 2.4, 2.8, 3.15]
HY = [.362, .362, .363, .362, .359, .355, .350, .344, .336, .330, .318, .296, .294, .303, .309, .311, .308, .300, .286, .268, .254, .248, .247]


def line(front=0.0, recede=0.0, nape=0.0, burn=0.0, temple=0.0, ear=0.0, soft=0.3):
    """A hairline. Positive offsets raise it, in metres."""
    A = np.linspace(0, 3.15, 320); w = lambda a, v: np.interp(A, a, v)
    Y = lerp(np.interp(A, HA, HY), w([0, 0.5, 0.8, 1.0, 1.1, 1.2, 1.32, 1.45, 1.6, 1.8, 2.0, 2.4, 3.15], [.362, .361, .357, .350, .338, .326, .308, .308, .310, .300, .280, .256, .248]), soft)
    Y = Y + front * w([0, 0.9, 1.15], [1, 0.8, 0]) + recede * w([0, 0.25, 0.65, 0.9, 1.08], [0.2, 0.45, 1.0, 0.8, 0])
    Y += temple * w([0.95, 1.12, 1.28], [0, 1, 0]) + burn * w([1.25, 1.30, 1.38, 1.42], [0, 1, 1, 0])
    Y += ear * w([1.4, 1.5, 1.75, 1.9], [0, 1, 1, 0]) + nape * w([1.9, 2.4], [0, 1])
    Y = ndimage.gaussian_filter1d(Y, 5.0, mode='nearest')
    return lambda P: P[..., 1] - np.interp(az(P), A, Y)


def comb(topf, side=(-0.8, -0.6), a=0.33, b=0.375, whorl=(0.01, 0.38, -0.04)):
    """Flow: topf(x, y, z) over the crown, (down, back) at the sides, downward behind."""
    def flow(P, N):
        x, y, z = P.T; o = np.ones_like(x)
        d = lerp(V3(x * 3, side[0] * o, side[1] * o), V3(x * 4, -o, -0.3 * o), ss(1.7, 2.4, az(P))[:, None])
        d = lerp(norm(d), norm(topf(x, y, z)), top(P, a, b)[:, None])
        r = P - np.asarray(whorl); k = 0.35 * np.exp(-(np.linalg.norm(r, axis=1) / 0.03) ** 2)[:, None]
        return lerp(norm(d), norm(r + np.cross(N, r) * 0.4), k)
    return flow


BASE = dict(fade=0.009, solid=0.016, wobble=0.004, ragged=0.010, edge_cards=0, over=0.004, tex=768, grid=(22, 52), clump_var=0.06, relief=0.25)


def make(ln, thick, flow, L, seed, **k): return Groom(ln, thick, flow, L, seed, **{**BASE, **k})


def tapered(P, e):
    """Hair thins out toward the nape and the sideburns."""
    return lerp(1.0, 0.1 + 0.9 * ss(-0.005, 0.045, e), ss(0.34, 0.29, P[..., 1]))


def buzz(seed=1, H=0.003, side=0.0015, L=0.007, thin=0.95, ln=None, **k):
    """Clipped close all over, the scalp showing through between uneven tufts."""
    ln = ln or line(recede=0.008, nape=0.006, burn=0.006)
    nz = lambda P, f, i: fbm3(P.reshape(-1, 3), f, 3, seed + i).reshape(P.shape[:-1]) - 0.5
    thick = lambda P, N, e: (side + (H - side) * top(P)) * ramp(e, 0.02) * (1 + 2.0 * nz(P, 90, 1))
    flow = comb(lambda x, y, z: V3(x * 4 + 0.1, 0.1 + 0 * x, 0.8 + 0 * x), (-1.0, 0.1))
    dens = lambda P, e: np.clip(thin * (0.85 + 0.15 * top(P, 0.28, 0.37)) * (1 + 0.4 * nz(P, 60, 2) + 0.5 * nz(P, 220, 3)) * lerp(1.0, 0.4 + 0.6 * ss(0, 0.03, e), ss(0.32, 0.27, P[..., 1])), 0, 1)
    return make(ln, thick, flow, lambda P, e: L * (0.7 + 0.5 * top(P)) * (1 + 1.0 * nz(P, 90, 1)), seed, **{**dict(cards=0, jitter=0.18, clump=0.25, clumps=2500, strands=70000, width=0.5, fade=0.015, solid=0.024,
                                                                                      wobble=0.009, feather=0.005, broken=0.6, density=dens, scalp=0.7, stand=0.55, guides=1600, guide_k=3, guide_lo=-0.004, guide_ramp=0.025,
                                                                                      relief=0.3, clump_var=0.07, var=0.13, along=0.6, smooth=2.0), **k})


def back(seed=1, H=0.010, side=0.002, L=0.06, sweep=0.3, quiff=0.006, mess=0.1, ln=None, **k):
    """Short back and sides, the top pushed up and back."""
    ln = ln or line(recede=0.006, nape=0.004, burn=0.004)
    def thick(P, N, e):
        t = top(P, 0.335, 0.385); f = front(P, -0.03, 0.1)
        lump = 1 + (fbm3(P, 25, 2, seed) - 0.5) * 4 * mess * t
        v = side + H * t * (0.7 + 0.5 * f) + quiff * g3(P, [0.03 * sweep, 0.388, 0.09], [0.05, 0.03, 0.04])
        return v * lump * ramp(e, 0.03) * (0.15 + 0.85 * ss(0.26, 0.34, P[:, 1]))
    flow = comb(lambda x, y, z: V3(sweep + x * 4, 0.5 + 0 * x, -1 + 0 * x), (-0.7, -0.8), a=0.32, b=0.38)
    Lf = lambda P, e: 0.02 + L * top(P) * (0.5 + 0.5 * front(P, -0.05, 0.08))
    return make(ln, thick, flow, Lf, seed, **{**dict(density=tapered, scalp=0.7, wobble=0.007, clumps=600, clump=0.45, jitter=mess * 0.8, wave=0.06, wave_f=90, cards=420, card_w=0.018, card_lift=0.0025,
                                                     lift=lambda P: 0.4 + 1.3 * top(P), fly=0.005, fly_n=40, card_mask=lambda P, e: 0.15 + top(P, 0.34, 0.38)), **k})


def crop(seed=1, H=0.007, side=0.003, L=0.03, sweep=0.2, fwd=0.8, mess=0.12, fringe=0.0, ln=None, **k):
    """Short and brushed forward or across."""
    ln = ln or line(recede=0.006, nape=0.006, burn=0.004)
    thick = lambda P, N, e: (side + H * top(P)) * (1 + (fbm3(P, 25, 2, seed) - 0.5) * 3 * mess) * ramp(e, 0.018) * (0.4 + 0.6 * ss(0.23, 0.30, P[:, 1]))
    flow = comb(lambda x, y, z: V3(sweep + x * 4, 0.1 + 0 * x, fwd + 0 * x), (-1.0, 0.1))
    o = dict(density=tapered, jitter=mess, clump=0.5, over=0.008, card_w=0.018, cards=300, card_lift=0.002, fly=0.004, fly_n=25)
    if fringe: o.update(over=lambda P: 0.004 + fringe * front(P, 0.03, 0.10), wisp=1.0)
    return make(ln, thick, flow, lambda P, e: 0.016 + L * top(P), seed, **{**o, **k})


def parted(seed=1, part=0.035, H=0.011, L=0.06, side=0.003, back_=0.7, quiff=0.004, ln=None, **k):
    """A side parting; part > 0 lies on the wearer's left."""
    sg = 1 if part >= 0 else -1; px = abs(part)
    ln = ln or line(recede=0.008, nape=0.004)
    def thick(P, N, e):
        x = P[:, 0] * sg; t = top(P, 0.335, 0.385)
        groove = np.exp(-((x - px) / 0.006) ** 2) * ss(-0.02, 0.04, P[:, 2])
        v = side + H * t * (0.55 + 0.45 * ss(px + 0.005, px - 0.03, x)) + quiff * g3(P, [sg * (px - 0.035), 0.385, 0.09], [0.045, 0.03, 0.05])
        return v * (1 - 0.5 * groove) * ramp(e, 0.02) * (0.4 + 0.6 * ss(0.23, 0.30, P[:, 1]))
    def topf(x, y, z):
        d = np.where(x * sg - px > 0, 1.0, -1.0) * sg
        return V3(d * (0.9 - 0.5 * ss(0.02, -0.05, z)), 0.2 + 0 * x, -back_ - ss(0.03, -0.04, z))
    flow = comb(topf, (-0.6, -1.0), a=0.335, b=0.37, whorl=(0.01 * sg, 0.375, -0.045))
    return make(ln, thick, flow, lambda P, e: 0.025 + L * top(P), seed, **{**dict(density=tapered, clumps=600, clump=0.4, jitter=0.04, wave=0.05, wave_f=70, cards=300, card_w=0.02, card_lift=0.0015, over=0.006, card_tile=(0, 5)), **k})


CUTS = dict(buzz=buzz, back=back, crop=crop, parted=parted)


LOOKS = ('c', 'gain', 'rough', 'shine', 'sway', 'fibres')


def grow(o, seed=1, seen=None):
    """`seen`: (angles, offsets from headmaps.hairline, trust) of the hairline in the photographs, which the cut follows."""
    from headmaps import hairline
    o = {k: v for k, v in o.items() if k not in LOOKS}
    style = o.pop('style'); ln = line(**o.pop('line', {})); follow = o.pop('follow', 1.0); deepest = o.pop('deepest', 0.016)
    if seen is not None and follow:
        A, off, tr = seen; base = ln
        k = np.clip(tr * follow, 0, 1) * ss(1.75, 1.5, A)
        off = np.clip(off, -deepest, 0.015) * lerp(1.0, 0.75, ss(0.8, 1.1, A))
        ln = lambda P: lerp(base(P), hairline(P) - np.interp(az(P), A, off), np.interp(az(P), A, k))
    tex, G, under = CUTS[style](seed, ln=ln, **o).build()
    return tex, G, under
