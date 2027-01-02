"""Hair styles for the cast. Short styles are groomed here, hanging styles come from locks.py and some others from MakeHuman."""
import numpy as np
from geo import *
from groom import Groom, C0
from hair import imported

STYLES = {}
CUR = ''
def style(f=None, name=None):
    def d(fn): STYLES[name or fn.__name__] = fn; return fn
    return d(f) if f else d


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
def g3(P, c, r): return np.exp(-((( P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))
def one(x): return np.ones_like(x)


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


# soft, feathered edges read as hair; hard ones read as a helmet
SOFT = dict(fade=0.009, solid=0.016, wobble=0.004, ragged=0.010, edge_cards=0, over=0.004)


def G(*a, **k):
    meta = {m: k.pop(m) for m in ('cloth', 'face') if m in k}
    k = {**SOFT, **k, 'edge_cards': 0}
    k['fade'] = max(k['fade'], 0.008); k['solid'] = max(k['solid'], 0.014)
    k['clump_var'] = k.get('clump_var', 0.08) * 0.7; k['relief'] = k.get('relief', 0.3) * 0.7
    return Groom(*a, **k).build(CUR, **meta)


@style
def tousle():
    """Unstyled: pushed loosely up and across, with a few fine strands falling onto the forehead and enough
    length at the sides to reach the tops of the ears."""
    base = hairline(front=0.0, recede=0.006, nape=-0.004, burn=-0.002, soft=0.8, temple=-0.006, ear=-0.012)
    # the hair sits a little lower where the sweep ends
    line = lambda P: base(P) + 0.010 * ss(-0.03, 0.03, P[..., 0]) * ss(0.075, 0.05, P[..., 0]) * front(P, 0.03, 0.09)
    def thick(P, N, e):
        y, z = P[:, 1], P[:, 2]
        lump = 1 + (fbm3(P, 22, 2, 5) - 0.5) * 0.8
        v = 0.007 + 0.010 * top(P, 0.32, 0.385) + 0.016 * g3(P, [0.012, 0.388, 0.095], [0.055, 0.03, 0.045])
        v = v * (1 - 0.25 * back(P, -0.01, -0.08)) * (1 - 0.3 * ss(0.38, 0.41, y) * ss(0.06, -0.02, z))
        r = lerp(ramp(e, 0.03), ramp(e + 0.006, 0.024), front(P, 0.03, 0.09))
        return v * lump * r * (0.45 + 0.55 * ss(0.25, 0.31, y))
    def topf(x, y, z):
        f = ss(-0.03, 0.09, z)
        return V3(0.35 + 0.35 * f + x * 3, lerp(0.0, 0.5, f), lerp(-1.0, -0.5, f))
    flow = comb(topf, (-0.9, -0.6), a=0.32, b=0.37, whorl=[0.0, 0.38, -0.04])
    # one calm direction for the sheen, so that it does not gather in a patch where the strands turn
    shade = comb(lambda x, y, z: V3(0.35 * one(x) + x * 3, 0.4 * one(x), -one(x)), (-0.8, -0.7), a=0.32, b=0.38)
    def extra(g, hm):
        for x, reach, sweep in ((-0.018, 0.016, 0.4), (-0.004, 0.024, 0.6), (0.012, 0.026, 0.8), (0.028, 0.018, 1.0)): g.loose(hm, x, reach, sweep)
    return G(line, thick, flow, lambda P, e: 0.035 + 0.045 * top(P, 0.31, 0.37), 5, clumps=420, clump=0.55, clump_var=0.08, relief=0.4, jitter=0.12, wave=0.12, wave_f=70,
             smooth=2.5, cards=260, card_w=0.02, card_lift=0.003, fly=0.006, fly_n=40, shade_flow=shade, extra=extra)

def parted(seed, part=0.035, H=0.011, L=0.06, side=0.003, back_=0.7, line=None, quiff=0.004, **k):
    """Classic side parting. part>0 puts the parting on the wearer's left."""
    sg = 1 if part >= 0 else -1
    line = line or hairline(recede=0.008, nape=0.004)
    def thick(P, N, e):
        x = P[:, 0] * sg; px = abs(part); t = top(P, 0.335, 0.385)
        groove = np.exp(-((x - px) / 0.006) ** 2) * ss(-0.02, 0.04, P[:, 2])
        main = ss(px + 0.005, px - 0.03, x)
        v = side + H * t * (0.55 + 0.45 * main) + quiff * g3(P, [sg * (px - 0.035), 0.385, 0.09], [0.045, 0.03, 0.05])
        return v * (1 - 0.5 * groove) * ramp(e, 0.02) * (0.4 + 0.6 * ss(0.23, 0.30, P[:, 1]))
    def topf(x, y, z):
        xx = x * sg - abs(part)
        d = np.where(xx > 0, 1.0, -1.0) * sg
        return V3(d * (0.9 - 0.5 * ss(0.02, -0.05, z)), 0.2 * one(x), -back_ * one(x) - ss(0.03, -0.04, z))
    flow = comb(topf, (-0.6, -1.0), a=0.335, b=0.37, whorl=[0.01 * sg, 0.375, -0.045])
    Lf = lambda P, e: 0.025 + L * top(P)
    o = dict(clumps=600, clump=0.4, clump_var=0.06, relief=0.25, jitter=0.04, wave=0.05, wave_f=70, cards=260, card_w=0.02, card_lift=0.0015, over=0.006, card_tile=(0, 5))
    o.update(k)
    return G(line, thick, flow, Lf, seed, **o)

def slick(seed, H=0.005, side=0.003, L=0.09, line=None, lift=0.0, **k):
    line = line or hairline(soft=0.6, nape=0.004)
    def thick(P, N, e):
        return (side + H * top(P) + lift * g3(P, [0, 0.385, 0.09], [0.06, 0.03, 0.05])) * ramp(e, 0.018)
    def flow(P, N):
        x, y, z = P.T
        return V3(x * 2.0, lerp(-0.5, 0.2, top(P, 0.30, 0.37)) - 0.8 * ss(-0.02, -0.07, z), -one(x))
    o = dict(clumps=700, clump=0.45, clump_var=0.06, relief=0.22, jitter=0.025, cards=160, card_w=0.022, card_lift=0.0008, card_tile=(0, 5), over=0.004, fade=0.004, solid=0.008, edge_cards=40)
    o.update(k)
    return G(line, thick, flow, lambda P, e: L * (0.6 + 0.4 * top(P)), seed, **o)

# ------------------------------------------------------------------ shared short styles
LO = dict(tex=512, cards=140, grid=(18, 44), clumps=400)


def lo(**k): return {**LO, **k}


def crop(seed, H=0.006, side=0.003, L=0.025, line=None, sweep=0.2, fwd=0.8, **k):
    line = line or hairline(recede=0.006, nape=0.006, burn=0.004)
    thick = lambda P, N, e: (side + H * top(P)) * ramp(e, 0.018) * (0.4 + 0.6 * ss(0.23, 0.30, P[:, 1]))
    flow = comb(lambda x, y, z: V3(sweep * one(x) + x * 4, 0.1 * one(x), fwd * one(x)), (-1.0, 0.1), whorl=[0.01, 0.38, -0.04])
    return G(line, thick, flow, lambda P, e: 0.016 + L * top(P), seed, **lo(**{'jitter': 0.12, 'clump': 0.5, 'over': 0.008, 'card_w': 0.018, **k}))


style(lambda: crop(6), 'crop')
style(lambda: crop(7, 0.003, 0.002, 0.008, hairline(recede=0.01, nape=0.008, burn=0.008), cards=0, edge_cards=0, fade=0.01, solid=0.02, scalp=0.8, jitter=0.3), 'buzz')
style(lambda: crop(8, 0.012, 0.006, 0.04, hairline(front=-0.004, nape=0.0), 0.6, 0.7, over=lambda P: 0.004 + 0.017 * front(P, 0.03, 0.10), wisp=1.0, wave=0.15, jitter=0.15, clump=0.6), 'shaggy')
style(lambda: parted(9, 0.03, 0.010, 0.06, 0.004, 0.4, hairline(recede=0.004, nape=0.002), 0.003, **lo()), 'parted')
style(lambda: parted(10, 0.04, 0.008, 0.07, 0.005, 0.8, hairline(front=0.012, recede=0.03, nape=0.004, burn=0.006), 0.004, **lo(fade=0.012)), 'receding')
style(lambda: slick(11, 0.009, 0.005, 0.09, hairline(front=0.008, recede=0.02, nape=0.004, burn=0.004), 0.006, **lo()), 'slickback')


def curly(seed, H=0.02, side=0.012, line=None, curl=90, amp=0.004, **k):
    line = line or hairline(soft=0.6, nape=0.004)
    def thick(P, N, e):
        lump = (fbm3(P, 45, 2, seed) - 0.5) * 0.8
        return (side + (H - side) * top(P, 0.31, 0.38)) * (1 + lump) * ramp(e, 0.025)
    flow = comb(lambda x, y, z: V3(x * 6, 0.2 * one(x), (z - 0.0) * 8 + 0.1), (-1.0, 0.0))
    o = lo(curl=curl, curl_a=amp, jitter=0.8, clump=0.3, clumps=700, clump_var=0.12, relief=0.6, cards=260, card_tile=(7,), card_w=0.022, card_lift=0.004, over=0.012, smooth=2.0, solid=0.018, card_in=0.012, fly=0.006, fly_n=40)
    o.update(k)
    return G(line, thick, flow, lambda P, e: 0.035 + 0 * e, seed, **o)


style(lambda: curly(12, 0.022, 0.016), 'curly')
style(lambda: curly(14, 0.008, 0.005, hairline(recede=0.004, nape=0.006), 140, 0.002, cards=60, card_w=0.014, card_lift=0.001, fly_n=0), 'coils')


@style
def perm():
    """A short set perm: rounded volume, brushed back off the forehead, full over the ears."""
    line = hairline(soft=0.9, nape=-0.004, ear=-0.02, front=0.002)
    def thick(P, N, e):
        lump = (fbm3(P, 38, 2, 21) - 0.5) * 1.3
        v = 0.026 + 0.010 * top(P, 0.32, 0.39) + 0.010 * g3(P, [0, 0.385, 0.08], [0.06, 0.03, 0.04])
        v = v * (0.6 + 0.4 * ss(0.24, 0.30, P[:, 1]))
        return v * (1 + lump) * ramp(e, 0.018)
    flow = comb(lambda x, y, z: V3(x * 5 + 0.2, 0.4 * one(x), -one(x)), (-0.8, -0.6), a=0.32, b=0.37)
    return G(line, thick, flow, lambda P, e: 0.05 + 0 * e, 21, **lo(curl=55, curl_a=0.006, jitter=0.5, clump=0.5, clumps=500, clump_var=0.14, relief=0.7,
             cards=260, card_tile=(7,), card_w=0.024, card_lift=0.004, contrast=1.3, over=0.008, smooth=2.0, card_in=0.014, fly_n=0, grid=(22, 52), scalp_in=0.010, scalp=0.6))


@style
def balding():
    """Horseshoe of short hair around a bare crown."""
    base = hairline(nape=0.004, burn=0.006)
    line = lambda P: np.minimum(base(P), np.interp(az(P), [0, 0.8, 1.05, 1.3, 1.6, 2.2, 3.15], [0.0, 0.0, 0.335, 0.35, 0.358, 0.356, 0.35]) - P[..., 1])
    thick = lambda P, N, e: 0.006 * ramp(e, 0.02)
    flow = lambda P, N: V3(P[:, 0] * 3, -0.8 * one(P[:, 0]), -0.6 * one(P[:, 0]))
    return G(line, thick, flow, 0.035, 15, **lo(fade=0.012, solid=0.02, cards=80, edge_cards=0, strands=14000, clumps=200))


@style
def spikes():
    """Crop gelled into short spikes."""
    line = hairline(soft=0.5, nape=0.004, burn=0.006)
    thick = lambda P, N, e: (0.003 + 0.008 * top(P)) * ramp(e, 0.015)
    flow = comb(lambda x, y, z: V3(x * 5 + 0.2, 0.6 * one(x), 0.5 * one(x)), (-0.8, 0.3))
    def extra(g, hm):
        P = g.roots(200, lo=0.012, weight=lambda P, e: top(P, 0.33, 0.37))
        N = norm(g.at(g.NV, P)); rng = g.rng
        for p, n in zip(P, N):
            d = norm(n + [0.1, 0.4, 0.6] + rng.normal(0, 0.3, 3)); L = rng.uniform(0.012, 0.022)
            t = np.linspace(0, 1, 4)[:, None]; q = g.surf(p[None], -0.004) + d * L * t + np.array([0, -0.004, 0.006]) * t ** 2
            for tw in (0, 1):
                nn = norm(np.cross(d, [1, 0, 0.] if tw else [0, 0, 1.]))
                g.add_card(hm, q, rng.uniform(0.014, 0.022), 5, taper=0.8, nrm=np.tile(norm(nn * 0.5 + n), (4, 1)), fade=0.2, a0=0.5)
    return G(line, thick, flow, lambda P, e: 0.015 + 0.02 * top(P), 16, **lo(tex=768, jitter=0.2, clump=0.7, cards=80, extra=extra))

@style
def pixie():
    """Short, swept across the brow with wisps at the nape."""
    line = hairline(soft=1.0, nape=0.0, front=-0.004, burn=-0.004, temple=-0.008)
    def thick(P, N, e):
        return (0.004 + 0.008 * top(P, 0.33, 0.385) + 0.004 * g3(P, [0.02, 0.375, 0.10], [0.05, 0.03, 0.04])) * ramp(e + 0.008 * front(P), 0.018)
    flow = comb(lambda x, y, z: V3(1.1 * one(x) + x * 2, -0.1 * one(x), lerp(-1.0, 0.4, ss(-0.02, 0.07, z))), (-0.9, -0.4), a=0.335, b=0.375, whorl=[-0.02, 0.38, -0.03])
    return G(line, thick, flow, lambda P, e: 0.035 + 0.04 * top(P, 0.32, 0.37), 17, clumps=300, clump=0.7, clump_var=0.07, relief=0.35, jitter=0.06, wave=0.08, wave_f=70,
             over=lambda P: 0.004 + (0.008 + 0.012 * ss(-0.04, 0.03, P[..., 0])) * front(P, 0.02, 0.10), wisp=1.0, ragged=0.008, cards=300, card_w=0.018, card_lift=0.0015, card_tile=(0, 5), fade=0.005, solid=0.01, tex=512, grid=(18, 44))


# ------------------------------------------------------------------ imported styles
def swing(V, y0=0.27, cols=8, rows=5, single=False, **kw):
    """Cloth grid following the hanging part of a hairstyle."""
    y1 = np.percentile(V[:, 1], 2)
    if y0 - y1 < 0.06: return None
    ys = np.linspace(y0, y1, rows)
    if single:
        P = np.array([V[np.abs(V[:, 1] - y) < 0.03].mean(0) if (np.abs(V[:, 1] - y) < 0.03).any() else V.mean(0) for y in ys]); P[:, 1] = ys; P = P[:, None]
    else:
        a = np.arctan2(V[:, 0], V[:, 2]) % (2 * np.pi); lo_, hi_ = np.percentile(a, [3, 97])
        A = np.linspace(lo_ + 0.1, hi_ - 0.1, cols); P = np.zeros((rows, cols, 3))
        for i, y in enumerate(ys):
            for j, t in enumerate(A):
                k = (np.abs(V[:, 1] - y) < 0.04) & (np.abs(a - t) < 0.4)
                r = np.hypot(V[k, 0], V[k, 2]).mean() if k.sum() > 3 else (np.hypot(P[i - 1, j, 0], P[i - 1, j, 2]) if i else 0.09)
                P[i, j] = [r * np.sin(t), y, r * np.cos(t)]
        P = ndimage.gaussian_filter(P, (0.7, 0.7, 0), mode='nearest')
    free = np.clip(np.arange(rows) / (rows - 1) * 1.3, 0, 1)[:, None] * np.ones((1, P.shape[1]))
    return dict(P=P, free=free, closed=False, y0=float(y0), y1=float(y0 - 0.08), **{'stiff': 0.08, 'maxD': 0.08, 'drag': 4.0, 'collide': ['upperChest', 'head', 'upperArm'], 'pad': 0.03, 'hk': 0.3, **kw})


def imp(name, src, move=None, **kw):
    def f():
        hm, meta = imported(name, src, **{'tris': 3500, 'n': 512, **kw})
        if not kw.get('scalp', True): meta['face'] = 1
        if move is not None:
            V = hm.shells[0][0]
            if move.get('single'): V = V[V[:, 2] < -0.06]
            c = swing(V, **move)
            if c: meta['cloth'] = c
        return hm, meta
    STYLES[name] = f


def trim_below(y, k=0.5):
    def e(V):
        V[:, 1] = np.where(V[:, 1] < y, y + (V[:, 1] - y) * k, V[:, 1]); return V
    return e


def widen(k=1.1, c=(0, 0.30, 0.02)):
    def e(V):
        c_ = np.array(c); d = V - c_; d[:, [0, 2]] *= k; return c_ + d
    return e


# ------------------------------------------------------------------ leads
style(lambda: crop(30, 0.004, 0.0025, 0.010, hairline(recede=0.014, nape=0.008, burn=0.008), cards=0, fade=0.01, solid=0.02, scalp=0.85, jitter=0.3, tex=768, grid=(22, 52)), 'crew')
style(lambda: parted(31, 0.034, 0.013, 0.07, 0.005, 0.7, hairline(recede=0.004, nape=0.004, burn=0.004), 0.008, tex=768), 'neat')
style(lambda: slick(32, 0.014, 0.007, 0.10, hairline(front=0.006, recede=0.016, nape=0.0, burn=0.0), 0.012, tex=768, clumps=400, clump=0.6), 'swept')
style(lambda: slick(33, 0.006, 0.004, 0.10, hairline(soft=0.7, nape=0.004, front=-0.002), 0.003, **lo()), 'slick')


@style
def silver():
    """Thin white hair brushed straight back from a high forehead, fuller over the ears."""
    line = hairline(front=0.014, recede=0.03, nape=0.0, burn=0.004, ear=-0.006)
    def thick(P, N, e):
        return (0.008 + 0.004 * top(P) + 0.006 * g3(np.abs(P) * [1, 0, 0] + P * [0, 1, 1], [0.075, 0.33, 0.0], [0.03, 0.03, 0.05])) * ramp(e, 0.025)
    flow = lambda P, N: V3(P[:, 0] * 2.0, lerp(-0.3, 0.3, top(P, 0.30, 0.37)) - 0.8 * ss(-0.02, -0.07, P[:, 2]), -one(P[:, 0]))
    return G(line, thick, flow, lambda P, e: 0.06 + 0.03 * top(P), 34, tex=768, clumps=300, clump=0.6, jitter=0.08, wave=0.12, cards=220, card_w=0.02, card_lift=0.002, fade=0.014, solid=0.024, scalp=0.6)


@style
def mop():
    """Untidy medium hair falling forward over the brow."""
    line = hairline(front=-0.006, nape=-0.006, soft=0.8, ear=-0.014, temple=-0.006)
    thick = lambda P, N, e: (0.010 + 0.012 * top(P, 0.32, 0.385)) * (1 + (fbm3(P, 20, 2, 36) - 0.5) * 0.9) * ramp(e, 0.02)
    flow = comb(lambda x, y, z: V3(0.4 * one(x) + x * 5, -0.2 * one(x), one(x)), (-1.0, 0.0), whorl=[0.01, 0.39, -0.03])
    def extra(g, hm):
        for x, r, s in ((-0.03, 0.02, 0.3), (-0.015, 0.028, 0.4), (0.0, 0.03, 0.5), (0.015, 0.026, 0.6), (0.03, 0.02, 0.7)): g.loose(hm, x, r, s, 4, 0.018, (0, 1, 5))
    return G(line, thick, flow, lambda P, e: 0.04 + 0.04 * top(P), 36, **lo(clumps=300, clump=0.6, jitter=0.15, wave=0.15, cards=200, card_w=0.02, card_lift=0.003, extra=extra))


@style
def underhat():
    """The hair that shows below a hat brim."""
    base = hairline(nape=-0.004, burn=0.0, ear=-0.006)
    line = lambda P: np.minimum(base(P), np.interp(az(P), [0, 0.9, 1.2, 1.5, 3.15], [0.0, 0.0, 0.36, 0.35, 0.33]) - P[..., 1])
    thick = lambda P, N, e: 0.008 * ramp(e, 0.02)
    flow = lambda P, N: V3(P[:, 0] * 3, -0.8 * one(P[:, 0]), -0.6 * one(P[:, 0]))
    return G(line, thick, flow, 0.04, 37, **lo(fade=0.01, solid=0.018, cards=80, strands=12000, clumps=200))


def lift_fringe(V):
    """Keep a fringe above the brows."""
    f = ss(0.06, 0.11, V[:, 2]) * ss(0.075, 0.05, np.abs(V[:, 0]))
    V[:, 1] += f * np.maximum(0, 0.37 - V[:, 1]) * 0.6
    return V


# ------------------------------------------------------------------ imported styles
imp('feathered', 'culturalibre_hair_05', tris=3000, n=768, edit=lift_fringe)
imp('bob', 'toigo_blunt_bob')
imp('bangs', 'cortu_straight_bangs', move=dict(y0=0.27, maxD=0.05))
imp('long', 'long01', move=dict(y0=0.26, maxD=0.10), tris=4000)
imp('wavy', 'elvs_adrienne_hair', move=dict(y0=0.27, maxD=0.10), tris=4000)
imp('pony', 'ponytail01', move=dict(y0=0.30, single=True, maxD=0.12, stiff=0.05))
imp('bun', 'elvs_braid_bun', tris=3500)
imp('locks', 'elvs_braided_rows', tris=4500, move=dict(y0=0.27, maxD=0.06))
imp('updo', 'elvs_50s_updo', tris=3500)
imp('wavybob', 'elvs_wavy_bob', tris=3500)
imp('eighties', 'elvs_that_80s_babe_hair', tris=4500, n=768, move=dict(y0=0.26, maxD=0.08))
imp('hippy', 'elvs_lady_hippy_hair', tris=4000, move=dict(y0=0.26, maxD=0.08))
imp('scruff', 'elvs_scruffy_beard1', tris=2000, scalp=False, n=256)

# ------------------------------------------------------------------ groomed for one character
import beard, locks
style(lambda: beard.goatee(CUR), 'goatee')
style(lambda: beard.full_beard(CUR, 5, cheek=0.004, vol=0.007, drop=0.012, neck=0.02, cards=220, hangn=140), 'fullbeard')
style(lambda: beard.full_beard(CUR, 6, cheek=0.0, vol=0.004, drop=0.004, neck=0.018, cards=120, hangn=40, tex=512, tris=1000, strands=16000), 'shortbeard')
style(lambda: beard.moustache(CUR, 7, w=0.040, top=0.253, droop=0.022, vol=0.005, hang=0.022, sweep=1.0, n=180), 'walrus')
style(lambda: beard.moustache(CUR, 8, w=0.033, top=0.252, droop=0.010, vol=0.004, hang=0.009, n=80), 'tache')
style(lambda: beard.pencil(CUR), 'pencil')

LONG = dict(n=16, rows=16, size=640, fill=3)
def lh(name, **kw): style(lambda: locks.long_hair(name, **kw), name)
lh('maude', part=0.0, end=0.205, endb=0.215, vol=0.012, crown=0.004, open=1.05, open2=1.1, wide=0.104, deep=0.106, flare=0.004, R=0.02, turn=1.2, wave=0.0, loose=0.2, rough=0.0, ragged=0.0, fringe=0.322, fringew=1.05, seed=12, swing=0.0, var=0.05, rim=0.12)
lh('bunny', part=0.0, end=0.02, endb=-0.02, vol=0.016, crown=0.008, open=1.15, open2=1.3, front=1.7, wide=0.11, deep=0.11, flare=0.015, wave=0.012, wf=22, loose=1.0, rough=0.5, ragged=0.2, seed=13, swing=0.08, rows=24, tint=0.5)
lh('uli', part=0.0, back=0.3, end=0.15, endb=0.11, vol=0.008, crown=0.0, open=1.3, open2=1.7, wide=0.098, deep=0.10, flare=0.004, wave=0.002, loose=0.8, rough=0.5, ragged=0.3, recede=0.01, seed=14, depth=0.014, swing=0.05)
lh('smokey', part=0.0, end=0.08, endb=0.05, vol=0.008, crown=0.0, open=1.25, open2=1.6, wide=0.098, deep=0.10, flare=0.004, wave=0.003, loose=0.8, rough=0.5, ragged=0.3, recede=0.015, seed=15, depth=0.014, swing=0.06, **LONG)
lh('lank', part=0.02, end=0.20, endb=0.18, vol=0.012, open=1.2, open2=1.5, wide=0.102, flare=0.008, wave=0.005, loose=1.3, rough=0.8, ragged=0.3, seed=16, swing=0.03, **LONG)
lh('shoulder', part=0.025, end=0.17, endb=0.16, vol=0.016, crown=0.008, open=1.15, open2=1.4, wide=0.108, flare=0.012, R=0.03, turn=2.5, wave=0.006, loose=0.6, rough=0.5, ragged=0.1, seed=17, swing=0.04, **LONG)

def cut_to(y, k=0.4, w=1.0, back=0.0, narrow=1.0):
    """Shorten hanging hair below y and draw it in or back."""
    def e(V):
        low = ss(y + 0.08, y - 0.05, V[:, 1])
        V[:, 0] *= w * lerp(1, narrow, low)
        V[:, 2] -= back * ss(0.36, 0.25, V[:, 1])
        V[:, 1] = np.where(V[:, 1] < y, y + (V[:, 1] - y) * k, V[:, 1])
        return V
    return e


def swept_back(fn, k=1.0):
    """Draw hair that falls over the forehead back and aside, as if pushed off the face."""
    def e(V):
        V = fn(V); x, y, z = V.T
        f = ss(0.04, 0.11, z) * k
        ax = np.abs(x)
        # lift the middle and open the sides
        V[:, 1] += 0.022 * f * ss(0.06, 0.0, ax) * ss(0.42, 0.36, y)
        V[:, 2] -= 0.03 * f * ss(0.40, 0.30, y)
        V[:, 0] += np.sign(x) * 0.018 * f * ss(0.39, 0.33, y)
        return V
    return e

imp('dude', 'elvs_short_daisy_hair', edit=swept_back(cut_to(0.27, 1.4, 1.02, 0.01, 0.95), 0.9), cut=lambda V: V[:, 1] - 0.2, tris=4500, n=768, move=dict(y0=0.27, maxD=0.05))
