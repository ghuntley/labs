"""Weapons and hand props. Grip at the origin, haft along +Y, edge or point of aim along +Z."""
import math, numpy as np
from sculpt import *
from gear import spike, unit
import orc

# polygon (u, v) -> (z, y)
YZ = np.array([[0, 0, -1.], [0, 1, 0], [1, 0, 0]])


def new():
    g = Sculpt(); orc.mats(g)
    g.material('blue', 'cloth', '#24386a', '#18244a', rough=0.9, scale=160, bump=0.4)
    g.material('holy', 'glow', '#ffd060', '#fff4c0', rough=0.3, scale=60, bump=0, emit=1)
    g.material('fel', 'glow', '#b050ff', '#f0c0ff', rough=0.3, scale=60, bump=0, emit=1)
    g.material('darkwood', 'wood', '#3e2a1c', '#1e140e', rough=0.65, scale=60, bump=0.4)
    g.k = 0.006
    return g


def blade(g, pts, th, c=(0, 0, 0), wedge=0.06, **kw):
    g.poly(c, pts, th, bevel=min(0.004, th * 0.3), wedge=wedge, R=YZ, **kw)


def arc(c, r, a0, a1, n=10, sy=1.0):
    return [(c[0] + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c[1] + r * sy * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def haft(g, y0, y1, r=0.03, mat='wood', wrap=((-0.12, 0.14),)):
    g.use(mat); g.cyl((0, y0, 0), (0, y1, 0), r, r * 0.95, rnd=0.008)
    for a, b in wrap:
        g.cyl((0, a, 0), (0, b, 0), r * 1.18, rnd=0.006, mat='leather')
        n = int((b - a) / 0.035)
        for i in range(n): g.torus((0, a + (i + 0.5) * (b - a) / n, 0), r * 1.18, 0.006, R=(8, 0, 0), mat='leather2', k=0.003)


def axe(tier):
    g = new()
    metal, trim, edge = [('iron', 'bronze', 'steel'), ('iron', 'bronze', 'steel'), ('blackiron', 'gold', 'steel')][tier]
    top = 1.05
    haft(g, -0.55, top + 0.12, 0.032, 'wood' if tier < 2 else 'darkwood', ((-0.14, 0.14), (0.36, 0.56)) if tier else ((-0.14, 0.14),))
    g.use(metal)
    g.cyl((0, -0.62, 0), (0, -0.52, 0), 0.03, 0.045, rnd=0.01)
    if tier: spike(g, (0, -0.6, 0), (0, -1, 0), 0.12, 0.03)
    hy = top - 0.12
    g.cyl((0, hy - 0.17, 0), (0, hy + 0.17, 0), 0.055, 0.05, rnd=0.01)
    for y in (-0.15, 0.15): g.torus((0, hy + y, 0), 0.055, 0.016, mat=trim)
    S = [0.85, 1.0, 1.18][tier]

    def half(sg, sc=1.0):
        k = S * sc
        if tier == 0:   # bearded cleaver
            pts = [(0.03, 0.13), (0.2, 0.15), (0.36, 0.24)] + [(0.16 + u, v) for u, v in arc((0, -0.04), 0.25, 60, -75, 12, 1.25)] + [(0.2, -0.36), (0.17, -0.14), (0.03, -0.1)]
            return [(u * 1.05, v * 1.05) for u, v in pts]
        pts = [(0.03, 0.10 * k), (0.14 * k, 0.11 * k), (0.17 * k, 0.20 * k), (0.15 * k, 0.36 * k)] + [(0.12 * k + u * 0.85, v) for u, v in arc((0, 0), 0.36 * k, 68, -68, 16)] + [(0.15 * k, -0.36 * k), (0.17 * k, -0.20 * k), (0.14 * k, -0.11 * k), (0.03, -0.10 * k)]
        return [(u * sg, v) for u, v in pts]
    sides = [(1, 1.0)] + ([(-1, 0.8 if tier == 1 else 1.0)] if tier else [])
    for sg, sc in sides:
        g.use(metal)
        with g.group(k=0.004):
            blade(g, half(sg, sc), 0.036, c=(0, hy, 0), wedge=0.1)
            if tier == 0:
                for (u, v) in ((0.42, 0.05), (0.40, -0.16), (0.36, 0.2)):
                    g.cyl((-0.1, hy + v, u + 0.01), (0.1, hy + v, u + 0.01), 0.022, op='sub', k=0.005)
            if tier >= 1:
                g.cyl((-0.1, hy, sg * 0.2 * S * sc), (0.1, hy, sg * 0.2 * S * sc), 0.045 * S, op='sub', k=0.006)
        # bright edge
        k = S * sc
        with g.group('paint', mat=edge, soft=0.01):
            g.cyl((-0.1, hy, sg * 0.12 * k), (0.1, hy, sg * 0.12 * k), 0.5 * k)
            g.cyl((-0.2, hy, sg * 0.06 * k), (0.2, hy, sg * 0.06 * k), 0.31 * k, op='sub')
            g.box((0, hy, sg * 0.45 * k), (0.2, 0.6, 0.2 * k), op='int')
        if tier == 2:
            for a in (-40, -20, 0, 20, 40):
                u, v = 0.10 * k + math.cos(math.radians(a)) * 0.25 * k, math.sin(math.radians(a)) * 0.25 * k
                g.box((0, hy + v, sg * u), (0.1, 0.012, 0.03), R=(a * sg, 0, 0), op='paint', mat='rune', soft=0.004)
            g.torus((0, hy, sg * 0.2 * S), 0.05 * S, 0.014, R=(0, 0, 90), mat='gold')
    if tier == 0:
        g.use(metal); g.box((0, hy, -0.09), (0.045, 0.07, 0.07), r=0.015)
    g.use(trim if tier else metal)
    spike(g, (0, hy + 0.17, 0), (0, 1, 0), 0.16 + 0.08 * tier, 0.04, sq=(0.6, 1.2))
    g.ell((0, hy, 0), (0.07, 0.07, 0.07), mat=trim if tier else metal)
    if tier == 2: g.ell((0, hy, 0), (0.085, 0.04, 0.04), mat='rune')
    if tier >= 1:
        for i in range(3): g.torus((0, hy - 0.24 - i * 0.03, 0), 0.036, 0.012, mat='redcloth' if i == 1 else 'rope')
    return g


def cleaver(g, tier):
    metal, trim = [('iron', 'iron'), ('steel', 'bronze'), ('blackiron', 'gold')][tier]
    haft(g, -0.12, 0.12, 0.028, 'darkwood', ((-0.1, 0.1),))
    g.use(trim)
    g.ell((0, -0.15, 0), 0.04)
    g.box((0, 0.14, 0.01), (0.035, 0.025, 0.11), r=0.012)
    L = [0.62, 0.72, 0.82][tier]; W = [1.0, 1.1, 1.3][tier]
    mid = lambda t: 0.10 * math.sin(t * 2.2) * t * 1.6 - 0.02 * t
    wid = lambda t: (0.035 + 0.045 * math.sin(min(t * 1.25, 1) * 2.6) ** 2) * W * max(0.0, 1 - max(0, t - 0.7) / 0.3) ** 0.8
    ts = np.linspace(0, 1, 16)
    front = [(mid(t) + wid(t) * 1.2, 0.15 + L * t) for t in ts]
    back = [(mid(t) - wid(t) * 0.8, 0.15 + L * t) for t in ts[-2::-1]]
    if tier >= 1: back = [(u - (0.03 if (i % 2 and i > 8) else 0), v) for i, (u, v) in enumerate(back)]
    g.use(metal); blade(g, front + back, 0.02, wedge=0.05)
    if tier == 2:
        g.tube([(0, 0.15 + L * t, mid(t) + wid(t) * 1.2) for t in ts[2:-1]], 0.03, op='paint', mat='steel', soft=0.01, n=1)
    if tier:
        for sx in (1, -1):
            g.tube([(0.018 * sx, 0.15 + L * t, mid(t)) for t in np.linspace(0.08, 0.7, 8)], 0.011, op='paint', mat='venom' if tier == 2 else 'blackiron', soft=0.004, n=2)
        spike(g, (0, 0.14, 0.11), (0, 0.6, 1), 0.09, 0.024, mat=trim)
        spike(g, (0, 0.14, -0.09), (0, 0.6, -1), 0.08, 0.022, mat=trim)
    if tier == 2: g.ell((0, 0.14, 0.01), (0.045, 0.03, 0.03), mat='venom')


def sword(tier):
    g = new(); cleaver(g, tier); return g


def bow(tier):
    """Held at origin; limbs along Y, string toward -Z."""
    g = new()
    wood, trim = [('wood', 'bone'), ('darkwood', 'bronze'), ('blackiron', 'gold')][tier]
    H = [0.72, 0.8, 0.86][tier]
    g.use(wood, k=0.01)
    for sg in (1, -1):
        pts = [(0, 0, 0), (0, 0.2 * H * sg, -0.01), (0, 0.5 * H * sg, -0.09), (0, 0.8 * H * sg, -0.2), (0, 0.95 * H * sg, -0.21), (0, 1.02 * H * sg, -0.16)]
        g.tube(pts, [0.04, 0.04, 0.036, 0.028, 0.02, 0.014], n=4, sq=(1.25, 0.85))
        g.tube([pts[4], pts[5], (0, 1.08 * H * sg, -0.10)], [0.02, 0.016, 0.004], n=3, mat='bone' if tier < 2 else 'gold', k=0.005)
        for i in (1, 2, 3):
            g.ell(pts[i], (0.056 - i * 0.006, 0.03, 0.046 - i * 0.005), mat=trim, k=0.004)
        if tier >= 1:
            spike(g, pts[2], (0, 0.5 * sg, 1), 0.10 + 0.05 * tier, 0.022, mat='bone' if tier == 1 else 'steel', k=0.005)
        if tier == 2:
            for i in (2, 3):
                p = A(pts[i]); q = A(pts[i - 1])
                blade(g, [(q[2], q[1]), (p[2] + 0.13, p[1] + 0.06 * sg), (p[2] + 0.01, p[1] + 0.02 * sg)][::sg], 0.014, wedge=0.04, mat='steel')
            g.tube([A(p) for p in pts[1:4]], [0.05, 0.046, 0.036], sq=(1.4, 0.16), op='paint', mat='rune', soft=0.004, n=3)
    g.cyl((0, -0.1, 0), (0, 0.1, 0), 0.042, rnd=0.008, mat='leather')
    g.meta = dict(tip=[0, 0.95 * H, -0.215])
    return g


def arrow():
    g = new(); g.use('wood', k=0.002)
    g.cyl((0, 0, -0.5), (0, 0, 0.4), 0.009, rnd=0.002)
    g.cone((0, 0, 0.39), (0, 0, 0.52), 0.028, 0.003, sq=(1, 0.4), hint=(0, 1, 0), mat='steel')
    for i in range(3):
        a = i * 2.094
        o = A([math.cos(a), math.sin(a), 0]) * 0.02
        g.cone(A([0, 0, -0.48]) + o, A([0, 0, -0.34]) + o * 0.6, 0.018, 0.008, sq=(1, 0.3), hint=(-math.sin(a), math.cos(a), 0), mat='feather')
    return g


def staff(tier):
    g = new()
    wood = ['wood', 'darkwood', 'darkwood'][tier]
    g.use(wood, k=0.02)
    pts = [(0.0, -0.9, 0), (0.015, -0.5, 0.01), (0, 0, 0), (-0.012, 0.4, 0.01), (0.01, 0.75, 0)]
    g.tube(pts, [0.024, 0.03, 0.032, 0.034, 0.042], n=4)
    for y in (-0.5, 0.45, 0.7): g.ell((0, y, 0), 0.045)
    g.cyl((0, -0.12, 0), (0, 0.12, 0), 0.037, rnd=0.006, mat='leather', k=0.004)
    top = A([0, 0.78, 0])
    trim = ['rope', 'bronze', 'gold'][tier]
    for i in range(3): g.torus(top + A([0, -0.04 * i, 0]), 0.045, 0.014, mat=trim if i != 1 else 'redcloth', k=0.004)
    n = [3, 4, 5][tier]; S = [1.0, 1.2, 1.4][tier]
    c = top + A([0, 0.2 * S, 0])
    for i in range(n):
        a = i / n * 6.283; d = A([math.cos(a), 0, math.sin(a)])
        g.tube([top, top + d * 0.10 * S + A([0, 0.08, 0]), c + d * 0.14 * S, c + d * 0.10 * S + A([0, 0.14 * S, 0]), c + d * 0.03 + A([0, 0.22 * S, 0])],
               [0.036, 0.032, 0.026, 0.018, 0.006], n=4, mat=wood if tier < 2 else ('gold' if i % 2 else 'bone'), k=0.01)
    g.use('spirit', k=0.004)
    with g.group(k=0.004):
        g.ell(c, (0.075 * S, 0.12 * S, 0.075 * S))
        for i in range(6):
            a = i / 6 * 6.283
            g.plane(c + A([math.cos(a) * 0.055 * S, 0, math.sin(a) * 0.055 * S]), (math.cos(a), 0.25, math.sin(a)), k=0.004)
    if tier >= 1:
        g.use('bone', k=0.01)
        sk = top + A([0, -0.02, 0.07])
        g.ell(sk, (0.06, 0.065, 0.06)); g.box(sk + A([0, -0.055, 0.02]), (0.035, 0.025, 0.03), r=0.01)
        for x in (1, -1):
            g.ell(sk + A([0.025 * x, 0, 0.055]), 0.018, op='sub', mat='mouth', k=0.004)
            if tier == 2: g.tube([sk + A([0.05 * x, 0.03, 0]), sk + A([0.16 * x, 0.06, 0]), sk + A([0.2 * x, 0.2, 0.02])], [0.025, 0.018, 0.004], n=4)
    for i in range(4):
        a = i * 1.57 + 0.6; st = top + A([math.cos(a) * 0.05, -0.08, math.sin(a) * 0.05])
        e = st + A([math.cos(a) * 0.04, -0.12 - 0.04 * (i % 2), math.sin(a) * 0.04])
        g.cone(st, e, 0.007, mat='rope', k=0.003)
        spike(g, e, (math.cos(a) * 0.2, -1, math.sin(a) * 0.2), 0.14, 0.024, sq=(1, 0.35), hint=(math.cos(a), 0, math.sin(a)), mat='feather' if i % 2 else 'hairw', k=0.003)
    g.meta = dict(tip=c.tolist())
    return g


# ---- enemy arms
def longsword(big=False):
    g = new(); S = 1.5 if big else 1.0
    with g.at(s=S):
        haft(g, -0.14, 0.1, 0.022, 'leather', ())
        g.use('gold' if big else 'bronze'); g.ell((0, -0.17, 0), 0.035)
        g.box((0, 0.12, 0), (0.03, 0.022, 0.15), r=0.012)
        for z in (1, -1): g.ell((0, 0.13, 0.15 * z), 0.03)
        w = 0.05 if big else 0.04
        g.use('steel'); blade(g, [(-w, 0.13), (w, 0.13), (w * 0.85, 0.85), (0, 1.0), (-w * 0.85, 0.85)], 0.014, wedge=0.035)
        g.box((0, 0.45, 0), (0.05, 0.28, 0.008), op='paint', mat='holy' if big else 'iron', soft=0.003)
    return g


def shield(big=False):
    """Faces +Z, centred at origin."""
    g = new(); S = 1.35 if big else 1.0
    with g.at(s=S):
        pts = [(-0.26, 0.36), (0.26, 0.36), (0.27, 0.05)] + [(0.27 * math.cos(t * 1.5708), 0.05 - 0.5 * math.sin(t * 1.5708) ** 1.2) for t in np.linspace(0.1, 1, 8)]
        pts = pts + [(-u, v) for u, v in pts[-2:1:-1]]
        trim = 'gold' if big else 'steel'
        g.use(trim); g.poly((0, 0, 0), pts, 0.025, bevel=0.01)
        inner = [(u * 0.86, v * 0.88) for u, v in pts]
        g.poly((0, 0, 0.012), inner, 0.022, bevel=0.008, mat='blue')
        g.poly((0, 0.02, -0.02), inner, 0.012, mat='wood')
        g.use('gold', k=0.004)
        for i in range(12):  # sunburst
            a = i * math.pi / 6; L = 0.2 if i % 2 == 0 else 0.14
            d = np.array([math.cos(a), math.sin(a)]); n = np.array([-d[1], d[0]])
            c = np.array([0, 0.06])
            g.poly((0, 0, 0.034), [c + d * 0.05 + n * 0.03, c + d * L, c + d * 0.05 - n * 0.03], 0.01, bevel=0.004)
        g.ell((0, 0.06, 0.04), (0.075, 0.075, 0.03), mat='holy' if big else trim)
    return g


def crossbow():
    g = new(); g.use('wood')
    g.box((0, 0.03, 0.15), (0.03, 0.04, 0.36), r=0.012)
    g.box((0, -0.04, 0.0), (0.025, 0.07, 0.035), r=0.01, R=(15, 0, 0))
    g.use('iron')
    for x in (1, -1):
        g.tube([(0, 0.05, 0.45), (0.18 * x, 0.05, 0.43), (0.32 * x, 0.05, 0.34)], [0.022, 0.018, 0.012], n=3)
        g.cone((0.32 * x, 0.05, 0.34), (0, 0.08, 0.12), 0.006, mat='rope', k=0.002)
    g.cone((0, 0.085, 0.1), (0, 0.085, 0.55), 0.01, mat='steel', k=0.002)
    return g


def mace():
    g = new(); haft(g, -0.15, 0.6, 0.025)
    g.use('gold'); g.ell((0, 0.66, 0), 0.07)
    for i in range(6):
        a = i * 60
        g.box((math.cos(math.radians(a)) * 0.07, 0.66, math.sin(math.radians(a)) * 0.07), (0.05, 0.09, 0.012), r=0.006, R=(0, -a, 0), mat='steel')
    g.ell((0, 0.78, 0), 0.035, mat='holy')
    return g


def club():
    g = new(); g.use('darkwood', k=0.03)
    with g.group(noise=0.008, freq=9):
        g.cone((0, -0.3, 0), (0, 1.1, 0), 0.045, 0.17)
        g.ell((0, 1.1, 0), 0.17)
    g.use('iron', k=0.006)
    for y, r in ((0.6, 0.125), (0.95, 0.165)): g.torus((0, y, 0), r, 0.025, flat=0.6)
    for i in range(10):
        a = i * 2.4; y = 0.68 + i * 0.055; r = 0.045 + 0.125 * (y + 0.3) / 1.4
        d = A([math.cos(a), 0.1, math.sin(a)])
        spike(g, A([0, y, 0]) + unit(d) * (r - 0.03), d, 0.2, 0.045, k=0.006, mat="steel" if i % 2 else "bone")
    return g


def hammer():
    """The Warden's maul."""
    g = new(); haft(g, -0.6, 1.1, 0.035, 'darkwood', ((-0.15, 0.15), (0.35, 0.55)))
    g.use('gold'); g.ell((0, -0.64, 0), 0.055)
    for y in (0.25, 0.7, 0.85): g.torus((0, y, 0), 0.04, 0.015)
    c = A([0, 1.15, 0])
    g.use('steel'); g.box(c, (0.13, 0.15, 0.26), r=0.03)
    for z in (1, -1):
        g.box(c + A([0, 0, 0.27 * z]), (0.16, 0.18, 0.06), r=0.025, mat='gold')
        g.box(c + A([0, 0, 0.34 * z]), (0.11, 0.13, 0.03), r=0.02, mat='steel')
    g.box(c, (0.14, 0.05, 0.16), r=0.01, mat='gold')
    g.ell(c, (0.16, 0.07, 0.07), mat='holy')
    spike(g, c + A([0, 0.14, 0]), (0, 1, 0), 0.2, 0.05, mat='gold')
    return g


def spear():
    g = new(); haft(g, -0.8, 1.2, 0.024, 'wood', ((-0.1, 0.1),))
    g.use('steel'); blade(g, [(0, 1.18), (0.06, 1.3), (0, 1.6), (-0.06, 1.3)], 0.018, wedge=0.05)
    g.cyl((0, 1.12, 0), (0, 1.22, 0), 0.032, mat='iron')
    return g


ALL = {
    'axe0': (lambda: axe(0), 1800), 'axe1': (lambda: axe(1), 2600), 'axe2': (lambda: axe(2), 3200),
    'fang0': (lambda: sword(0), 900), 'fang1': (lambda: sword(1), 1100), 'fang2': (lambda: sword(2), 1500),
    'bow0': (lambda: bow(0), 1200), 'bow1': (lambda: bow(1), 1500), 'bow2': (lambda: bow(2), 2200),
    'staff0': (lambda: staff(0), 1800), 'staff1': (lambda: staff(1), 2200), 'staff2': (lambda: staff(2), 2800),
    'arrow': (arrow, 240), 'sword': (longsword, 700), 'shield': (shield, 900), 'xbow': (crossbow, 700), 'mace': (mace, 800),
    'club': (club, 1800), 'hammer': (hammer, 1800), 'gsword': (lambda: longsword(True), 900), 'gshield': (lambda: shield(True), 1000), 'spear': (spear, 400),
}

if __name__ == '__main__':
    import sys
    from PIL import Image
    names = sys.argv[1:] or list(ALL)
    ims = []
    for n in names:
        g = ALL[n][0](); lo, hi = g.bounds(); c = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2
        d = unit((1, 0.25, 0.45)) if 'shield' not in n else unit((0.4, 0.2, 1))
        ims.append(g.preview(None, c + d * r * 3.2, c, 0.33, (300, 300)))
    cols = 6; rows = (len(ims) + cols - 1) // cols
    out = Image.new('RGB', (300 * cols, 300 * rows))
    for i, im in enumerate(ims): out.paste(im, (300 * (i % cols), 300 * (i // cols)))
    out.save(WORK + '/arms.png')
