# Ships, boats and deck fittings for land_bake.py. Waterline at y=0, bow toward +z.
import math, random
import numpy as np
from land_heroes import *

def interp(st, z):
    A = np.array(st); return [float(np.interp(z, A[:, 0], A[:, k])) for k in range(1, A.shape[1])]

def hull(m, mat, st, n=12, sub=4, flare=.25, vee=.3, deck=None, th=0):
    """Ship hull. st: (z, halfbeam, keel, sheer). Returns a function giving (beam, keel, sheer) at z."""
    full = spline(st, sub)
    def half(w, k, t, z):
        pts = []
        for i in range(n + 1):
            s = i / n; a = s * math.pi / 2
            x = (1 - vee) * math.sin(a) ** .55 + vee * s ** .8
            y = (1 - vee) * (1 - math.cos(a)) ** 1.6 * .5 + (1 - vee) * s * .5 + vee * s
            x *= 1 - flare * (1 - s) ** 1.5
            pts.append((max(w, .02) * x, k + (t - k) * y))
        return pts
    secs = []
    for z, w, k, t in full:
        h = half(w, k, t, z); secs.append([(-x, y, z) for x, y in reversed(h[1:])] + [(x, y, z) for x, y in h])
    m.loft(mat, secs)
    if deck:
        m.loft(deck, [[(-w * .97, t - .05 * (1 + th), z), (w * .97, t - .05 * (1 + th), z), (w * .96, t + .04 * (1 + th), z), (-w * .96, t + .04 * (1 + th), z)] for z, w, k, t in full])
    return lambda z: interp(full, z)

def rail(m, mat, pts, h=1.0, r=.03, step=2.0, mid=True):
    P = [Vector(p) for p in pts]
    for k in ((1, .5) if mid else (1,)): m.tube(mat, [tuple(p + Vector((0, h * k, 0))) for p in P], r, n=4, cap=False)
    for a, b in zip(P, P[1:]):
        L = (b - a).length; c = max(1, round(L / step))
        for i in range(c + (1 if b is P[-1] else 0)):
            q = a.lerp(b, i / c); m.tube(mat, [tuple(q), tuple(q + Vector((0, h, 0)))], r, n=4, cap=False)

def house(m, mat, w, d, h, x, y, z, r=1.0, n=4, taper=1.0, back=None):
    """Deckhouse with rounded corners in plan."""
    def ring(k, yy):
        W, D = w / 2 * k, d / 2 * k; out = []
        for cx, cz, a0, rr in ((1, 1, 0, r), (-1, 1, 90, r), (-1, -1, 180, r if back is None else back), (1, -1, 270, r if back is None else back)):
            rr = min(rr, W * .95, D * .95)
            for i in range(n + 1):
                a = math.radians(a0 + 90 * i / n); out.append((x + cx * (W - rr) + rr * math.cos(a), yy, z + cz * (D - rr) + rr * math.sin(a)))
        return out
    return m.loft(mat, [ring(1, y), ring(taper, y + h)])

def barrel(m, mat, a, b, r, n=10):
    a, b = Vector(a), Vector(b)
    m.tube(mat, [tuple(a.lerp(b, t)) for t in (0, .25, .27, .6, .98, 1)], [r * 1.5, r * 1.3, r * 1.15, r * .9, r * .8, r * .9], n=n)

def gunturret(m, g, g2, dark, cloth, s=1.0, guns=3, fine=True):
    """Main turret in the frame of the original: 8 wide, 10 long, barrels to z=17."""
    with m.at(s=s):
        m.cyl(g2, 4, 1.6, 0, .8, 0, n=28 if fine else 16)
        lo = [(-3.0, 5.2), (3.0, 5.2), (4.0, 3.4), (4.0, -4.2), (3.2, -5.2), (-3.2, -5.2), (-4.0, -4.2), (-4.0, 3.4)]
        hi = [(-2.7, 3.4), (2.7, 3.4), (3.6, 2.2), (3.7, -4.0), (3.0, -5.0), (-3.0, -5.0), (-3.7, -4.0), (-3.6, 2.2)]
        m.loft(g, [[(x, 1.5, z) for x, z in lo], [(x, 2.0, z) for x, z in lo], [(x, 4.3, z) for x, z in hi], [(x * .96, 4.45, z * .97) for x, z in hi]])
        xs = [0] if guns == 1 else [(i - (guns - 1) / 2) * 2.0 for i in range(guns)]
        for x in xs:
            m.box(dark, 1.3, 1.7, .5, x, 3.0, 4.25, rx=-38)
            m.tube(cloth, [(x, 2.9, 4.0), (x, 3.0, 4.9), (x, 3.05, 5.6)], [.75, .78, .58], n=12 if fine else 8)
            barrel(m, g2, (x, 3.0, 5.0), (x, 3.8, 17), .42, 14 if fine else 8)
            m.cyl(dark, .26, .05, x, 3.8, 17.02, axis='z', n=10)
        m.box(g, 10.4, .8, 1.1, 0, 3.7, -3.4, b=.1)
        for sd in (-1, 1):
            m.box(dark, .1, .4, .6, sd * 5.2, 3.7, -3.4); m.box(g2, .8, .5, .9, sd * 2.2, 4.65, 1.2, b=.08); m.box(dark, .5, .12, .05, sd * 2.2, 4.7, 1.66)
            m.box(g2, .12, 1.5, 1.0, sd * 3.95, 2.8, -1.2)
            if fine:
                for i in range(6): m.rod(g2, (sd * (4.02 - i * .04), 2.1 + i * .38, 1.6), (sd * (4.02 - i * .04), 2.1 + i * .38, 2.2), .03, n=4)
                for i in range(4): m.cyl(g2, .25, .5, sd * 1.2 * (i % 2 + .5), 2.3 + (i // 2) * .7, -5.3, axis='x', n=8)
        m.cyl(g2, .6, .2, 0, 4.5, -1, n=14)
        if fine: rail(m, g2, [(-3.3, 4.45, 1.8), (-3.4, 4.45, -3.8), (-2.8, 4.45, -4.7), (2.8, 4.45, -4.7), (3.4, 4.45, -3.8), (3.3, 4.45, 1.8)], .9, .03, 1.6)

NAVY = '#6c747c'
def navy(c=NAVY, **k): return S(c, .6, .15, PAINT, **{'rust': .35, 'wear': .6, 'tex': 'b_blue', 'amt': .5, **k})

# ---------------------------------------------------------------- battleship
def warship(m):
    m.micro = False
    ports = [pane([(z, 3.6), (z + .7, 3.6), (z + .7, 4.3), (z, 4.3)], tw=0, col=(.05, .05, .06), f=.5) for z in range(-62, 56, 4)]
    hp = navy(seam=(9, 3), sw=.08, stripes=[(-10, .6, hx('#5e2a24')), (.6, 1.6, hx('#1c1c1e'))], panes=ports, rust=.5)
    g = navy(seam=(5, 2.6), sw=.06); g2 = navy('#5e666e'); dk = DARK(); ir = S('#33363a', .6, .5, METAL, kind='metal', marks=False)
    deck = S('#8a7e68', .85, 0, WOOD, kind='wood', tex='b_deck', ts=.6, rot=True); cl = S('#8a8a80', .9, 0, CLOTH, kind='cloth')
    H = hull(m, hp, [(-82, 5, -1, 5.2), (-74, 8.5, -3, 5.2), (-55, 12, -5, 5.3), (-20, 13.5, -6, 5.5), (20, 13.2, -6, 5.8), (50, 10.5, -6, 6.6), (70, 6, -5, 7.8), (82, 2.4, -3, 8.8), (88, .2, 2, 9.4)], n=8, sub=4, flare=.2, vee=.35, deck=deck, th=1)
    for s in (-1, 1):
        rail(m, g2, [(s * (H(z)[0] - .2), H(z)[2], z) for z in range(-78, 86, 8)], 1.1, .06, 6, False)
        m.box(dk, .6, 1.6, 2, s * (H(72)[0] - .3), 5.6, 72, ry=s * 20)
    for z, y, d in ((52, 8.0, 1), (37, 11.0, 1), (-50, 7.0, -1), (-35, 10.0, -1)):
        m.cyl(g2, 4.6, y - 4, 0, (y + 4) / 2, z, n=18)
        with m.at(0, y - .6, z, ry=0 if d > 0 else 180): gunturret(m, g, g2, dk, cl, 1.1, 3, False)
    # superstructure
    win = navy(seam=(5, 2.6), sw=.06, panes=[pane([(z, 7.4), (z + .8, 7.4), (z + .8, 8.2), (z, 8.2)], tw=0, f=.6) for z in range(-24, 26, 3)] + [pane([(z, 7.4), (z + .8, 7.4), (z + .8, 8.2), (z, 8.2)], 'front', tw=0, f=.6) for z in range(-5, 6, 2)])
    house(m, win, 15, 54, 5, 0, 5.5, 0, r=4, back=3)
    house(m, g, 11, 30, 4, 0, 10.5, 8, r=4, back=2); house(m, g, 9, 12, 4, 0, 10.5, -20, r=2)
    br = navy(panes=[pane([(z, 19.6), (z + 1.2, 19.6), (z + 1.2, 20.6), (z, 20.6)], v, tw=0, f=.3, col=(.04, .06, .08)) for v in ('side', 'front') for z in [i * 1.5 for i in range(-6, 20)]])
    house(m, g, 8, 14, 4.5, 0, 14.5, 14, r=3.5, back=1.5); house(m, g2, 15, 8, .5, 0, 18.8, 17, r=3)
    house(m, br, 11, 7, 2.2, 0, 19.2, 17.5, r=3); house(m, g2, 12, 8, .4, 0, 21.4, 17.5, r=3)
    house(m, g, 6, 8, 6, 0, 21.8, 13, r=2.5, taper=.85); house(m, g2, 8, 9, .4, 0, 27.6, 13, r=3)
    m.cyl(g, 2, 2.6, 0, 29.3, 14, n=12); m.box(g, 9, .9, 1.1, 0, 30, 14); m.box(g, 3, 2, 3.5, 0, 31.5, 13.5)
    # funnels
    for z, top, r in ((-3, 25, 3.6), (-15, 24, 3.0)):
        m.loft(g, [[(r * k * math.cos(a), y, z - (y - 10) * .12 + r * 1.5 * k * math.sin(a)) for a in [i / 16 * 6.283 for i in range(16)]] for y, k in ((10, 1.1), (14, 1), (top, .92))])
        m.loft(dk, [[(r * k * math.cos(a), y, z - (y - 10) * .12 + r * 1.5 * k * math.sin(a)) for a in [i / 16 * 6.283 for i in range(16)]] for y, k in ((top - 2, .95), (top + .3, .94))])
        m.cyl(g2, r * 1.3, .4, 0, top - 6, z - (top - 16) * .12, n=14, s=(1, 1, 1.4))
    # masts
    for z, y0, top in ((9, 20, 44), (-23, 14, 38)):
        m.rod(g, (0, y0, z), (0, top, z - 1), .5, n=8, r2=.2)
        for s in (-1, 1): m.rod(g, (s * 3.5, y0 - 4, z - 4), (0, top - 12, z - .5), .35)
        m.box(g, 13, .4, .4, 0, top - 8, z - .7); m.box(g, 7, .3, .3, 0, top - 3, z - .9); m.cyl(g2, 2, .4, 0, top - 12, z - .5, n=10)
        m.box(g2, 5, 2.2, .3, 0, top - 10.5, z + 1.2)
    m.rod(ir, (0, 43, 8), (0, 37.5, -24), .06, n=3); m.rod(ir, (0, 40, 8), (0, 9.5, 86), .06, n=3); m.rod(ir, (0, 37, -24), (0, 5.5, -80), .06, n=3)
    m.cyl(g, 1.6, 2.2, 0, 15.6, -20, n=10); m.box(g, 6, .7, .9, 0, 16.4, -20)
    for s in (-1, 1):
        for i, z in enumerate((-22, -11, 0, 11, 22)):
            y = H(z)[2]
            with m.at(s * 10, y, z, ry=s * (60 if z > 0 else 120)):
                m.cyl(g2, 1.8, 1.2, 0, .6, 0, n=12); m.box(g, 3.2, 2.0, 4, 0, 2.1, 0, taper=(.85, .75)); 
                for x in (-.6, .6): m.rod(g2, (x, 2.2, 1.5), (x, 3.2, 7), .18, n=6)
        for i, z in enumerate((-26, -6, 6, 24)):
            x = s * (5.6 if abs(z) > 20 else 6.6); m.cyl(g2, 1.5, 1.2, x, 11.1, z, n=10); m.rod(ir, (x, 11.5, z), (x + s * 1.8, 13.2, z + .5), .12, n=4)
        for z in (-10,): body(m, cl, [(z - 3.5, .2, 11.2, 11.8, s * 5.5), (z, 1.1, 10.8, 12.2, s * 5.5), (z + 3.5, .2, 11.2, 11.9, s * 5.5)], n=8, sq=2.5, sub=2)
        m.rod(g, (s * 4, 14, -9), (s * 4, 20, -9), .4); m.rod(g, (s * 4, 18, -9), (s * 9, 24, -16), .3, r2=.15)
        m.cyl(g2, 1, .8, s * 3, H(66)[2] + .4, 66, n=10); m.rod(ir, (s * 3, H(66)[2] + .15, 66), (s * 1.5, H(80)[2] + .15, 80), .2, n=4)
        for z in (-68, 62): m.cyl(g2, 1.6, 1.2, s * (H(z)[0] - 2.5), H(z)[2] + .6, z, n=10)
    m.box(g2, 1.2, 1, 14, 0, 6.2, -70, ry=20)
    sides(m, '61', H(64)[0] - .2, 5.0, 64, 1.3, d=2.5, col=(.85, .85, .82))

# ---------------------------------------------------------------- freighter
def freighter(m):
    m.micro = False
    hp = S('#34383c', .65, .15, PAINT, seam=(8, 2.6), sw=.07, stripes=[(-10, .5, hx('#6a2e24')), (.5, 1.2, hx('#8a8478'))], rust=1.0, wear=1, tex='b_sheet', amt=.5)
    w = S('#b8b4a8', .6, .1, PAINT, rust=.7, wear=.8, panes=[pane([(z, 9.6), (z + .8, 9.6), (z + .8, 10.4), (z, 10.4)], tw=0, f=.6) for z in range(-14, 16, 3)] + [pane([(z, 15.2), (z + 1.3, 15.2), (z + 1.3, 16.3), (z, 16.3)], v, tw=0, f=.4) for v in ('side', 'front') for z in [i * 1.8 for i in range(-6, 10)]])
    w2 = S('#a8a498', .6, .1, PAINT, rust=.7, wear=.8); ms = S('#8a6e48', .7, .1, PAINT, rust=.6); dk = DARK(); ir = S('#2e2e2e', .6, .5, METAL, kind='metal')
    deck = S('#5a4a42', .8, .2, METAL, kind='metal', rust=1.2, seam=(6, 3), sw=.06, tex='b_sheet', amt=.5); tarp = S('#4e5444', .95, 0, CLOTH, kind='cloth')
    H = hull(m, hp, [(-70, 4, 0, 7.5), (-62, 7.5, -3, 7.2), (-40, 9, -5, 7), (30, 9, -5, 7.2), (52, 7, -5, 8), (64, 3.4, -4, 9), (71, .2, 0, 9.8)], n=8, sub=4, flare=.15, vee=.25, deck=deck, th=1)
    for s in (-1, 1): rail(m, w2, [(s * (H(z)[0] - .2), H(z)[2], z) for z in range(-66, 70, 8)], 1.1, .06, 6, False)
    house(m, w, 14, 26, 4, 0, 7, 0, r=1); house(m, w, 11, 16, 3.2, 0, 11, 3, r=1); house(m, w, 10, 6, 3, 0, 14.2, 8, r=1); house(m, w2, 18, 4, .4, 0, 14, 9, r=.5); house(m, w2, 11, 7, .4, 0, 17.2, 8, r=1)
    fn = S('#8a6e48', .7, .1, PAINT, rust=.6, stripes=[(19, 21, hx('#7a2a22')), (22.5, 30, hx('#1a1a1a'))])
    m.loft(fn, [[(2.6 * math.cos(a), y, -5 - (y - 11) * .1 + 3.4 * math.sin(a)) for a in [i / 16 * 6.283 for i in range(16)]] for y in (11, 24)])
    for z in (-48, -30, 26, 44):
        y = H(z)[2]; m.box(hp, 9, 1.2, 11, 0, y + .6, z); m.box(tarp, 8.6, .5, 10.6, 0, y + 1.4, z, taper=(.9, .95))
    for z in (-39, 35, 58):
        y = H(z)[2]; top = y + (26 if z < 50 else 20); m.rod(ms, (0, y, z), (0, top, z), .55, n=8, r2=.25); m.box(ms, 6, .4, 1.5, 0, y + 12, z)
        if z < 50:
            for s in (-1, 1):
                for d in (-1, 1):
                    e = (s * 2.5, y + 11, z + d * 13); m.rod(ms, (s * 1.5, y + 2.5, z + d), e, .25, n=6); m.rod(ir, (0, y + 14, z), e, .06, n=3)
                m.rod(ir, (0, top - 3, z), (s * 8.5, y, z - 3), .06, n=3); m.cyl(ms, .5, 10, s * 4, y + 5, z, n=8)
            m.box(w2, 8, 2.4, 4, 0, y + 1.2, z)
    m.rod(ir, (0, 33, 35), (0, 33, -39), .06, n=3)
    house(m, w2, 10, 8, 3, 0, 7.2, -62, r=2)
    for s in (-1, 1):
        for z in (-6, 4): body(m, w2, [(z - 4, .2, 12.5, 13, s * 7.5), (z, 1.2, 11.8, 13.2, s * 7.5), (z + 4, .2, 12.5, 13.1, s * 7.5)], n=8, sq=2.5, sub=2)
        for z in (-10, 12): m.tube(w2, [(s * 5, 11, z), (s * 5, 14, z), (s * 5, 14.8, z + .6)], [.5, .5, .8], n=8)
    wd = S('#7a6448', .85, 0, WOOD, kind='wood')
    for i, (x, z) in enumerate([(-6.5, 22), (6.5, 28), (-6.5, -28), (6.5, -46), (-6.5, 46)]): m.box(wd, 2.4, 2.2, 3, x, H(z)[2] + 1.1, z)

# ---------------------------------------------------------------- submarines
def uboat(m):
    slots = [pane([(z, 1.05), (z + .9, 1.05), (z + .9, 1.3), (z, 1.3)], tw=0, col=(.03, .03, .03), f=.4) for z in [i * 1.3 for i in range(-14, 16)]]
    slots += [pane([(z, .7), (z + .5, .7), (z + .5, .9), (z, .9)], tw=0, col=(.03, .03, .03), f=.4) for z in [i * 2.1 + .3 for i in range(-8, 10)]]
    h = navy('#646a6e', seam=(4, 1.6), sw=.025, stripes=[(-10, .15, hx('#2e2c2c'))], panes=slots, rust=.6, wear=.8)
    g = navy('#6a7074', seam=(2.5, 1.4), sw=.02, rust=.5, wear=.8); g2 = navy('#555b60'); ir = IRON(); dk = DARK()
    deck = S('#5a5046', .85, 0, WOOD, kind='wood', tex='b_deck', ts=.6, rot=True)
    st = [(-33, .1, -.6, .2), (-28, 1.2, -2.2, .9), (-18, 2.5, -3.4, 1.5), (-5, 2.9, -3.8, 1.7), (10, 2.8, -3.8, 1.8), (22, 1.9, -3.2, 2.1), (30, .7, -2.0, 2.5), (34, .05, .5, 2.8)]
    body(m, h, st, n=24, sq=2.2, sub=4)
    body(m, h, [(-16, 1.5, -2, -.5), (-11, 3.3, -2.6, .5), (0, 3.5, -2.7, .6), (9, 3.2, -2.6, .5), (14, 1.5, -2, -.5)], n=20, sq=2.2, sub=3)
    cs = [(-29, .3, .4, 1.0), (-22, 1.2, .6, 1.6), (-14, 1.9, .8, 1.95), (10, 2.0, .8, 2.15), (24, 1.2, 1.2, 2.55), (31, .3, 1.8, 2.85), (33.5, .05, 2.4, 2.95)]
    full = spline(cs, 4)
    m.loft(h, [[(-w * 1.15, k, z), (w * 1.15, k, z), (w, t, z), (-w, t, z)] for z, w, k, t in full])
    m.loft(deck, [[(-w * .97, t - .05, z), (w * .97, t - .05, z), (w * .95, t + .04, z), (-w * .95, t + .04, z)] for z, w, k, t in full])
    D = lambda z: interp(full, z)
    # conning tower
    def tw(k, y, dz=0):
        return [(1.45 * k * math.cos(a) * (1 if math.sin(a) > 0 else .85), y, dz + (3.6 if math.sin(a) > 0 else 3.2) * k * math.sin(a) + .8) for a in [i / 24 * 6.283 for i in range(24)]]
    m.loft(g, [tw(1.12, 1.9), tw(1.0, 3.0), tw(.97, 5.4)])
    m.loft(g2, [tw(.97, 4.6), tw(1.1, 4.75, .2), tw(.98, 4.9)])
    m.loft(dk, [tw(.88, 5.38), tw(.88, 5.43)])
    m.cyl(g2, 1.7, .15, 0, 4.2, -4.3, n=18); m.cyl(g2, 1.3, .15, 0, 3.2, -6.6, n=14)
    for R, y, z in ((1.7, 4.2, -4.3), (1.3, 3.2, -6.6)):
        rail(m, ir, [(R * math.cos(a), y, z + R * math.sin(a)) for a in [math.radians(150 + i * 30) for i in range(9)]], 1.0, .035, 1.0)
        m.cyl(ir, .15, 1, 0, y + .5, z - .4, n=8); m.rod(ir, (0, y + 1.1, z), (0, y + 1.9, z - 2.4), .05); m.box(g2, 1.0, .7, .05, 0, y + 1.2, z - .8, rx=20)
    for s in (-1, 1): m.rod(g2, (s * 1, 4.2, -4.5), (s * .6, 2, -4.5), .08)
    st_ = S('#8a8e92', .35, .8, METAL, kind='metal', marks=False)
    m.cyl(g2, .3, 1.4, 0, 6.0, 1.5, n=10); m.cyl(st_, .12, 3, 0, 7.6, 1.5, n=8); m.cyl(st_, .1, 2.2, 0, 6.5, .1, n=8); m.box(ir, .2, .3, .3, 0, 9.1, 1.5)
    m.torus(ir, .4, .03, .8, 6.0, 2.2, rx=90, n=12, m=4)
    # deck gun
    y = D(10)[2]; m.cyl(g2, .5, .9, 0, y + .45, 10, r2=.3, n=12); m.box(g2, .5, .5, 1.4, 0, y + 1.1, 10); barrel(m, g2, (0, y + 1.15, 10.5), (0, y + 1.4, 14), .1)
    m.box(g, 1.6, 1.1, .06, 0, y + 1.2, 10.8, rx=-15)
    for z in (16, -12, 20): m.cyl(g2, .5, .2, 0, D(z)[2] + .1, z, n=14)
    m.mark('hatch', 0, 2.4, 16); m.mark('tower', 0, 5.4, 0)
    for s in (-1, 1):
        rail(m, ir, [(s * (D(z)[0] - .1), D(z)[2], z) for z in (-10, -4, 4, 8)], .9, .025, 2)
        m.rod(ir, (s * .8, 5.6, 3.5), (0, 3.6, 32.5), .03, n=3); m.rod(ir, (s * .8, 5.4, -2), (s * .3, 1.6, -29), .03, n=3)
        airfoil(m, g2, [(s * .5, 1.8, 27, -1.2, .12), (s * 3.2, 1.1, 26.6, -1.2, .1)]); airfoil(m, g2, [(s * .3, 1.8, -29, -1.2, .12), (s * 2.8, 1.2, -29.4, -1.2, .1)])
        airfoil(m, g2, [(-2.6, 1.2, -30.5, s * 1.0, .1), (-.4, 1.4, -30.4, s * 1.0, .1)], vertical=True)
        prop(m, s * 1.3, -1.8, -28.5, .7, S('#8a7040', .4, .9, METAL, kind='metal', marks=False), 3, False)
        m.rod(g2, (s * 1.3, -1.8, -22), (s * 1.3, -1.8, -28.5), .12)
    m.rod(g2, (0, 2.9, 32.5), (0, 3.7, 32.5), .06)

def vmillion(m, wreck=False):
    f = dict(foul=.6) if wreck else {}
    slots = [pane([(z, .8), (z + 1.0, .8), (z + 1.0, 1.05), (z, 1.05)], tw=0, col=(.03, .03, .03), f=.5) for z in [i * 1.6 for i in range(-9, 14)]]
    slots += [line([(-3, 3), (3, 3)], w=.02), line([(0, 2.4), (0, 5.8)], w=.02)]
    h = navy('#4c555c', seam=(5, 2.2), sw=.012, stripes=[(-10, -.2, hx('#2a2a2c'))], panes=slots, rust=1.6 if wreck else .3, wear=.6, **f)
    g = navy('#545d64', seam=(3, 1.8), sw=.01, rust=1.6 if wreck else .3, **f); g2 = navy('#3e454b', rust=1.4 if wreck else .3, **f)
    deck = S('#3a3c3e', .9, .1, PAINT, tex='b_tread', ts=.3, amt=.5, seam=(4, 2.4), sw=.008, rust=.2, **f)
    st = [(-36, .2, -.3, .3), (-28, 1.6, -2.5, 1.2), (-15, 3.2, -4.5, 2.0), (10, 3.3, -4.6, 2.1), (25, 2.4, -3.6, 1.9), (33, 1.0, -2, 1.2), (36, .1, -.3, .3)]
    body(m, h, st, n=28, sq=2.2, sub=4)
    # flat casing: the walked deck lies at y=2.05 between z=-22 and -9
    cs = [(-27, .4, .8, 1.5), (-23, 1.5, 1.0, 2.0), (-20, 1.9, 1.0, 2.05), (14, 1.9, 1.0, 2.12), (22, 1.4, 1.0, 2.05), (28, .5, 1.0, 1.8)]
    full = spline(cs, 3)
    m.loft(g2, [[(-w * 1.25, k, z), (w * 1.25, k, z), (w, t - .05, z), (-w, t - .05, z)] for z, w, k, t in full])
    m.loft(deck, [[(-w, t - .06, z), (w, t - .06, z), (w * .98, t, z), (-w * .98, t, z)] for z, w, k, t in full])
    # sail
    def sail(y, k=1.0, dz=0):
        out = []
        for i in range(28):
            a = 2 * math.pi * i / 28; t = (1 - math.cos(a)) / 2
            yt = 5 * .2 * (.2969 * math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1036 * t ** 4)
            out.append((math.copysign(min(yt * 15, 1.3), math.sin(a) + 1e-9) * k, y, 7.5 + dz - t * 15.5 * (.9 + .1 * k)))
        return out
    m.loft(g, [sail(1.8, 1.25), sail(2.6, 1.02), sail(5.9, .95, -.4), sail(6.35, .8, -.8)])
    m.box(DARK(), 1.0, .1, 1.6, 0, 6.36, 4.2)
    stl = S('#8a8e92', .35, .8, METAL, kind='metal', marks=False, **f)
    for z, t in ((2.5, 1.6), (1.2, 1.0), (-.4, .7), (-2, 1.2)): m.cyl(stl, .13, t, 0, 6.3 + t / 2, z, n=8)
    for s in (-1, 1):
        airfoil(m, g, [(s * 1.0, 2.2, 3.6, 4.7, .14), (s * 3.6, 1.5, 3.2, 4.7, .12)])
        airfoil(m, g, [(s * .8, 3.2, -28, -.3, .12), (s * 5, 1.8, -29.2, -.3, .1)])
    airfoil(m, g, [(-.3, 3.4, -28.5, 0, .12), (3.2, 2, -30, 0, .1)], vertical=True); airfoil(m, g, [(-3.6, 1.8, -30, 0, .1), (-.5, 3, -29, 0, .12)], vertical=True)
    prop(m, 0, 0, -36.2, 1.8, S('#8a7040', .4, .9, METAL, kind='metal', marks=False, **f), 5, False)
    for z, y in ((18, 2.1), (-11, 2.05), (-19, 2.05)): m.cyl(g2, .6, .08, 0, y + .02, z, n=16); m.cyl(g, .45, .1, 0, y + .03, z, n=14)
    for z in (12, 24, -25):
        for s in (-1, 1): m.box(g2, .12, .2, .5, s * (interp(full, z)[0] - .15), interp(full, z)[2] + .08, z)
    if not wreck: sides(m, 'V', 1.3, 4.0, 0, .8, d=.4, col=(.8, .8, .78))
    m.mark('hatch', 0, 2.2, 18); m.mark('tower', 0, 6.3, 0)

# ---------------------------------------------------------------- boats
def workboat(m):
    ports = [pane([(z, .75), (z + .4, .75), (z + .4, 1.05), (z, 1.05)], tw=.05, trim=(.6, .6, .6), tm=1, tr=.3, f=.6) for z in [i * 1.4 for i in range(-2, 5)]]
    hp = S('#1f3f6a', .4, .05, PAINT, stripes=[(-5, .1, hx('#6a2a24')), (.1, .25, hx('#d0d0c8')), (1.2, 1.3, hx('#d0d0c8'))], panes=ports, rust=.3, wear=.6, tex='b_blue', amt=.4)
    w = S('#cfcfc8', .4, 0, PAINT, rust=.25, wear=.5, tex='b_blue', amt=.3)
    cab = S('#cfcfc8', .4, 0, PAINT, rust=.25, wear=.5, tex='b_blue', amt=.3, panes=[pane([(z, 3.0), (z + 1.0, 3.0), (z + 1.0, 3.8), (z, 3.8)], tw=.05, f=.6) for z in (.0, 1.3, 2.6)] + [pane([(x, 3.0), (x + 1.0, 3.0), (x + 1.0, 3.8), (x, 3.8)], 'front', tw=.05, f=.5) for x in (-1.7, -.5, .7)]
            + [pane([(1.7, 5.0), (3.7, 5.0), (3.5, 5.65), (1.7, 5.65)], tw=.04, f=.6), pane([(-1.1, 5.0), (1.1, 5.0), (1.0, 5.65), (-1.0, 5.65)], 'front', tw=.04, f=.5), pane([(-.9, 5.1), (.9, 5.1), (.9, 5.6), (-.9, 5.6)], 'back', zr=(1, 2), tw=.04, f=.5)]
            + [pane([(.2, 1.8), (1.0, 1.8), (1.0, 3.7), (.2, 3.7)], 'back', zr=(-1, 0), col=(.45, .3, .18), r=.5, m=0, tw=.04), pane([(-1.5, 2.9), (-.3, 2.9), (-.3, 3.7), (-1.5, 3.7)], 'back', zr=(-1, 0), tw=.05)])
    deck = S('#8a6a48', .8, 0, WOOD, kind='wood', tex='b_deck', ts=.8, rot=True); y = S('#c89a20', .5, .2, PAINT, rust=.5, wear=.9); stl = CHROME(); ir = IRON()
    H = hull(m, hp, [(-9, 2.6, -.8, 1.5), (-4, 3, -1.4, 1.55), (3, 3, -1.4, 1.8), (7, 2.1, -1.0, 2.3), (9.2, .9, -.3, 2.65), (10.2, .08, 1.2, 2.85)], n=8, sub=4, flare=.25, vee=.4, deck=deck)
    for s in (-1, 1):
        m.tube(RUB(), [(s * (H(z)[0] + .02), H(z)[2] - .08, z) for z in np.linspace(-9, 10, 20)], .07, n=6)
        rail(m, stl, [(s * (H(z)[0] - .1), H(z)[2], z) for z in np.linspace(-8.8, 9.6, 12)], .95, .025, 1.6)
        m.torus(S('#d06020', .5), .3, .07, s * 2.06, 2.5, .5, rz=90, n=14, m=6)
        for i in range(6): m.cyl(y, .1, .7, s * 2.5, 1.95, -3.5 + i * .25, n=8); m.cyl(stl, .03, .1, s * 2.5, 2.35, -3.5 + i * .25, n=5)
        m.box(deck, .3, .06, 1.7, s * 2.5, 2.05, -2.9)
        m.rod(y, (s * 2.3, 1.5, -7.5), (s * 2.0, 5, -9.5), .12, n=8); m.rod(y, (s * 2.3, 1.5, -6.3), (s * 2.15, 3.4, -8.6), .06)
        for z in (-6, -1, 4): m.ball(S('#d8d8d0', .5, 0, MATTE, kind='matte'), .2, s * (H(z)[0] + .2), 1.0, z, s=(1, 2, 1), n=8, m=6)
    m.rod(y, (-2.05, 5, -9.5), (2.05, 5, -9.5), .12, n=8); m.rod(ir, (0, 5, -9.5), (0, 3, -9.5), .02, n=4)
    house(m, cab, 4, 5, 2.6, 0, 1.5, 2, r=1.0, back=.2); house(m, w, 4.4, 6.4, .18, 0, 4.1, 1.6, r=1.1, back=.3)
    house(m, cab, 2.6, 2.8, 1.6, 0, 4.25, 2.7, r=.7, back=.2, taper=.94); house(m, w, 3, 3.3, .14, 0, 5.85, 2.6, r=.8, back=.3)
    rail(m, stl, [(-2.1, 4.28, 1.5), (-2.1, 4.28, -1.5), (2.1, 4.28, -1.5), (2.1, 4.28, 1.5)], .8, .025, 1.4)
    m.rod(w, (0, 6, 2.4), (0, 9, 2.2), .09, r2=.05); m.box(w, 2.4, .08, .08, 0, 7.6, 2.3); m.box(w, 1.8, .16, .25, 0, 6.9, 2.5); m.box(w, .3, .3, .3, 0, 6.7, 2.4)
    m.ball(w, .35, .8, 4.9, .2, s=(1, .85, 1)); m.cyl(w, .1, .4, .8, 4.45, .2, n=8); m.rod(w, (-1.5, 4.3, 0), (-1.6, 8.5, -.2), .025, n=4, r2=.01)
    m.cyl(S('#d8d8d0', .5, 0, MATTE, kind='matte'), .35, 1.2, -.8, 4.7, -.6, axis='x', n=12)
    m.box(ir, 1.6, .3, 1, 0, 1.7, -5); m.cyl(S('#8a7a58', .9, 0, CLOTH, kind='cloth'), .35, 1.1, 0, 2.2, -5, axis='x', n=14)
    for s in (-1, 1): m.cyl(y, .48, .06, s * .58, 2.2, -5, axis='x', n=14); m.box(y, .1, .6, .7, s * .7, 2.0, -5)
    m.box(S('#7a6448', .85, 0, WOOD, kind='wood'), 1.2, .8, 1, -1.5, 2.0, -2.5); m.box(S('#a84020', .5), 1, .6, .8, 1.4, 1.9, -6.2, b=.04)
    m.cyl(ir, .25, .4, 0, H(7.5)[2] + .2, 7.5, n=10)

def pamboat(m):
    wd = S('#7a5a3c', .75, 0, WOOD, kind='wood', tex='b_wood', ts=1.2, stripes=[(.3, .42, hx('#a83228')), (.42, .48, hx('#d8d0b8')), (.22, .3, hx('#2a5a8a'))])
    inner = S('#6a5038', .85, 0, WOOD, kind='wood', tex='b_wood'); bam = S('#b09a60', .55, 0, WOOD, kind='wood', tex='b_bamboo', ts=.8)
    st = []
    for i in range(13):
        t = i / 12; z = -7 + 14 * t; k = math.sin(math.pi * t) ** .6
        st.append((z, .04 + .62 * k, -.4 * k + .3 * (1 - k), .55 + .55 * (1 - k) ** 2))
    full = spline(st, 3)
    def sec(z, w, k, t, s=1.0, lift=0):
        return [(w * s * math.copysign(abs(math.sin(a)) ** .7, math.sin(a)), t - (t - k - lift) * math.cos(a) ** .8, z) for a in [(-1 + 2 * i / 10) * math.pi / 2 for i in range(11)]]
    m.loft(wd, [sec(*q) for q in full], cap=False, close=False)
    m.loft(inner, [sec(*q, s=.92, lift=.08) for q in full], cap=False, close=False, flip=True)
    for s in (-1, 1): m.tube(inner, [(s * w * .97, t, z) for z, w, k, t in full], .04, n=5)
    m.loft(inner, [[(-w * .8, .22, z), (w * .8, .22, z), (w * .8, .26, z), (-w * .8, .26, z)] for z, w, k, t in full if abs(z) < 4.5])
    for z in (-4, -2, 2.5, 4): w, k, t = interp(full, z); m.box(inner, w * 1.8, .05, .25, 0, t - .15, z)
    for d in (-1, 1): m.tube(wd, [(0, .5, d * 6.4), (0, 1.1, d * 7.0), (0, 1.6, d * 7.3)], [.08, .07, .04], n=6)
    for s in (-1, 1):
        for o in (-.1, .1): m.tube(bam, [(s * 3.2 + o, .55, -5), (s * 3.2 + o, .2, -4.3), (s * 3.2 + o, .08, -3.5), (s * 3.2 + o, .08, 3.5), (s * 3.2 + o, .2, 4.3), (s * 3.2 + o, .6, 5)], [.05, .09, .1, .1, .09, .05], n=8)
        for z in (-3, 0, 3):
            m.tube(bam, [(0, .68, z), (s * 1.2, .85, z), (s * 2.4, .7, z), (s * 3.1, .35, z), (s * 3.2, .15, z)], .05, n=6)
            m.rod(bam, (s * 2.6, .62, z), (s * 3.2, .15, z + .6), .03, n=5); m.rod(bam, (s * 2.6, .62, z), (s * 3.2, .15, z - .6), .03, n=5)
        m.rod(bam, (s * 1.8, .8, -3), (s * 1.8, .8, 3), .035, n=5)
    for s in (-1, 1):
        for i in range(8): m.rod(bam, (s * (.8 + i * .13), .9 - i * .012, -3), (s * (.8 + i * .13), .9 - i * .012, 0), .05, n=5)
    th = S('#8a7a58', 1, 0, CLOTH, kind='cloth', tex='b_weave', ts=1.5, amt=1)
    shell(m, th, lambda u, v: ((u - .5) * 2.0, 1.75 + .5 * math.sin(u * math.pi), -3.2 + v * 5.2), 10, 6, .04)
    for z in (-3, -.6, 1.8):
        for s in (-1, 1): m.rod(bam, (s * .55, .5, z), (s * .85, 1.95, z), .035, n=5)
    m.rod(bam, (0, .3, 3.0), (0, 6.5, 2.8), .07, n=6, r2=.035)
    sail = S('#b8a888', .95, 0, CLOTH, kind='cloth', stitch=1.0)
    shell(m, sail, lambda u, v: (.3 * math.sin(u * math.pi) * math.sin(v * math.pi) + .05, 2.7 + v * (3.6 - 3.3 * u) + .1 * u, 2.9 - .2 * v - u * 4.2), 6, 6, .02)
    m.rod(bam, (.05, 2.7, 3.0), (.05, 2.8, -1.4), .04, n=5)
    m.box(S('#3a3a3a', .5, .5, METAL, kind='metal'), .3, .35, .4, .5, .9, -4.6); m.rod(IRON(), (.5, .8, -4.7), (.7, -.4, -5.6), .04)

def liferaft(m):
    c = S('#7a7a70', .85, 0, CLOTH, kind='cloth', tint=True, fold=.6); fl = S('#6a5a44', .9, 0, WOOD, kind='wood', tex='b_wood', ts=.8); rp = S('#8a7c5c', .9, 0, CLOTH, kind='cloth')
    def path(t, k=1.0):
        a = t * 2 * math.pi; return (1.15 * k * math.copysign(abs(math.cos(a)) ** .6, math.cos(a)), 1.75 * k * math.copysign(abs(math.sin(a)) ** .6, math.sin(a)))
    secs = []
    for i in range(41):
        t = i / 40; x, z = path(t); x2, z2 = path(t + .01); d = Vector((x2 - x, 0, z2 - z)).normalized(); o = Vector((d.z, 0, -d.x))
        r = .27 * (1 - .06 * (abs(math.sin(t * math.pi * 16)) > .97))
        secs.append([tuple(Vector((x, .25, z)) + o * r * math.cos(b) + Vector((0, r * .9 * math.sin(b), 0))) for b in [j / 10 * 6.283 for j in range(10)]])
    m.loft(c, secs, cap=False)
    for i in range(9): m.box(fl, 1.9, .04, .3, 0, .12, -1.3 + i * .325)
    m.tube(rp, [(path(i / 64, 1.0)[0] * 1.24, .3 - .12 * abs(math.sin(i / 64 * math.pi * 12)), path(i / 64, 1.0)[1] * 1.16) for i in range(65)], .015, n=4, cap=False)

def turret(m):
    gunturret(m, navy(seam=(2.5, 1.6), sw=.012, rivet=.15), navy('#5e666e'), DARK(), S('#8a8a80', .9, 0, CLOTH, kind='cloth'))

def vent(m):
    g = navy('#8a8e90', tint=True); red = S('#7a2a20', .7, 0, PAINT, dirt=.5)
    path = [(0, 0, 0), (0, .6, 0), (0, 1.1, 0), (0, 1.35, .04), (0, 1.55, .15), (0, 1.68, .32), (0, 1.74, .5)]
    rs = [.28, .28, .29, .31, .36, .43, .5]
    m.tube(g, path, rs, n=18, cap=False); m.tube(red, path[2:][::-1], [r - .03 for r in rs[2:][::-1]], n=18, cap=False)
    m.cyl(DARK(), .3, .02, 0, 1.3, .05, n=14, rx=20); m.cyl(g, .4, .08, 0, .04, 0, n=16); m.cyl(g, .32, .06, 0, .9, 0, n=16)
    m.torus(g, .49, .03, 0, 1.74, .5, rx=108, n=18, m=4)

def bollard(m):
    ir = S('#2c2c2e', .55, .5, METAL, kind='metal', rust=.8, wear=1)
    m.box(ir, 1.2, .1, .5, 0, .05, 0, b=.02)
    for s in (-1, 1):
        m.lathe(ir, [(.2, .1), (.15, .18), (.13, .4), (.15, .46), (.19, .5), (.19, .55), (.15, .58), (0, .59)], x=s * .35, n=16)
        for d in (-1, 1): m.cyl(ir, .03, .04, s * .52, .12, d * .18, n=6)

def rov(m):
    y = S('#d0a020', .45, 0, PAINT, wear=.25, rust=0, amt=.08); al = S('#a0a4a8', .4, .9, METAL, kind='metal', marks=False); ir = IRON(); bk = S('#222222', .6, 0, MATTE, kind='rubber')
    m.box(y, .8, .26, 1.1, 0, .36, 0, b=.06, seg=2); m.box(bk, .82, .03, 1.0, 0, .36, 0)
    for s in (-1, 1):
        m.tube(al, [(s * .38, .24, -.5), (s * .38, -.1, -.5), (s * .38, -.12, -.45), (s * .38, -.12, .45), (s * .38, -.1, .5), (s * .38, .24, .5)], .02, n=6)
        m.rod(al, (s * .38, -.12, 0), (s * .38, .24, 0), .02); m.rod(al, (-.38, -.1, s * .4), (.38, -.1, s * .4), .02)
        m.cyl(bk, .1, .22, s * .3, .1, -.42, axis='z', n=12, cap=False); m.cyl(ir, .04, .2, s * .3, .1, -.42, axis='z', n=8)
        m.cyl(ir, .06, .12, s * .26, .14, .52, axis='z', n=10); m.cyl(LAMP_(), .05, .02, s * .26, .14, .585, axis='z', n=10)
        m.cyl(bk, .08, .05, s * .22, .5, 0, n=10)
    m.cyl(al, .12, .6, 0, .1, 0, axis='z', n=14); m.ball(GLASS_(), .11, 0, .1, .32)
    m.tube(al, [(.15, -.05, .4), (.15, -.08, .62), (.1, -.05, .72)], .02, n=5); m.torus(al, .05, .012, 0, .49, 0, rx=-90, n=10, m=4, arc=180)
    sides(m, 'ROV-2', .4, .42, 0, .035, d=.03, col=(.1, .1, .1))

SEA = dict(mud=0, dust=.2, under=True, sharp=50)
PACKS = {
    'fleet': {
        'warship': (warship, 1024, 8, dict(SEA, ao=10, scale=12, wet=(0, 1.5), lod=.3)),
        'freighter': (freighter, 1024, 8, dict(SEA, ao=8, scale=10, wet=(0, 1.5))),
        'uboat': (uboat, 1024, 8, dict(SEA, ao=4, scale=5, wet=(0, .6))),
        'vmillion': (vmillion, 1024, 8, dict(SEA, ao=4, scale=5, wet=(0, .5))),
    },
    'craft': {
        'workboat': (workboat, 1024, 8, dict(SEA, ao=2, scale=2.5, wet=(0, .3))),
        'pamboat': (pamboat, 768, 6, dict(SEA, ao=1.5, scale=2, wet=(0, .2))),
        'turret': (turret, 768, 6, dict(SEA, ao=3, scale=3, under=False)),
        'wreck': (lambda m: vmillion(m, True), 512, 4, dict(SEA, ao=4, scale=5, age=1.3)),
        'liferaft': (liferaft, 512, 4, dict(SEA, ao=.6, scale=1)),
        'rov': (rov, 512, 4, dict(SEA, ao=.3, scale=.4)),
        'vent': (vent, 256, 2, dict(SEA, ao=.5)),
        'bollard': (bollard, 256, 2, dict(SEA, ao=.4)),
    },
}
