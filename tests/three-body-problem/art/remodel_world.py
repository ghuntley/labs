"""Remodelled outdoor props: the tanker, a lorry, and the things of the countryside."""
import math, random
import numpy as np
from craft import *
from props import tanker_sec, hull_ring

REG = Registry(); model = REG.model


def railing(m, pts, h=1.1, step=4, mat='shipw', r=.06):
    P = np.array(pts, float)
    for k in (1, .5): sweep(m, mat, P + (0, h * k, 0), circle(r, 3), caps=False)
    for a, b in zip(P, P[1:]):
        n = max(1, int(np.linalg.norm(b - a) / step))
        for i in range(n + 1): p = a + (b - a) * i / n; m.cyl(mat, p, p + (0, h, 0), r, n=3, cap=False)


@model(ao=.3, lod=2.5)
def tanker(m):
    """Judgment Day, an old tanker rebuilt around a second Red Coast. js/world/slices.js cuts this hull along the same measures,
    and keeps only per-vertex data, so nothing here uses atlas tiles."""
    rr = random.Random(12); m.opts['grain'] = .9
    zs = list(np.linspace(-100, 100, 61))
    def skin(mat, y0, y1, rows, zz=zs, out=0, shade=None):
        for s in (1, -1):
            P = []
            for y in np.linspace(y0, y1, rows):
                row = []
                for z in zz:
                    w = tanker_sec(z) + out; k = .9 + .1 * min(1, max(0, (y + 8) / 3)) if y < -5 else 1
                    row.append((s * w * k, y, z))
                P.append(row)
            P = np.array(P); t = shade(P) if shade else None
            if s > 0: P = P[:, ::-1]; t = None if t is None else t[:, ::-1]
            surf(m, mat, P, tint=t, smooth=40)
        for z, d in ((zz[0], -1), (zz[-1], 1)):
            w = tanker_sec(z) + out; q = [(-w, y0, z), (w, y0, z), (w, y1, z), (-w, y1, z)]
            m.mesh(mat, q, [(0, 1, 2, 3) if d > 0 else (3, 2, 1, 0)], smooth=0)
    grime = lambda P: .75 + .5 * ss(2, 10, P[..., 1]) + nz(P * [1, .3, 1], .08, 2) * .5
    skin('hullp', 2.4, 10, 6, shade=grime); skin('keelp', -8, 2.4, 5)
    skin('shipw', 8.7, 9.1, 2, zs[1:-1], .06)
    m.loft('keelp', [[(-tanker_sec(z) * .9, -8, z), (tanker_sec(z) * .9, -8, z), (tanker_sec(z) * .9, -7.9, z), (-tanker_sec(z) * .9, -7.9, z)] for z in zs[::6]], smooth=0)
    outline = lambda k, zz=zs: [(tanker_sec(z) * k, z) for z in zz] + [(-tanker_sec(z) * k, z) for z in zz[::-1]]
    m.extrude('deckp', outline(1.0), .3, c=(0, 10.05, 0), plane='xz', bevel=0)
    bow = [z for z in zs if z >= 75]
    skin('hullp', 10, 12.5, 2, bow); m.extrude('deckp', outline(.99, bow), .3, c=(0, 12.55, 0), plane='xz', bevel=0)
    m.box('hullp', (0, 11.3, bow[0]), (tanker_sec(bow[0]) * 2, 2.6, .3), 0)
    for s in (1, -1):
        # anchors in their hawse pockets, draught marks, scuppers
        with at(m, s * (tanker_sec(84) + .1), 7, 84, ry=s * 35):
            m.cyl('void', (0, 1.2, 0), (s * .1, 1.2, 0), 1.3, n=12); m.box('castiron', (s * .3, 0, 0), (.5, 3.2, .5), 0)
            for d in (1, -1): rod(m, 'castiron', (s * .3, -1.5, 0), (s * .3, -.4, d * 1.3), .5, .6)
        with fine(m):
            for z in (-90, 0, 70):
                for i in range(8): m.box('shipw', (s * (tanker_sec(z) + .03), 3 + i * .7, z), (.05, .3, .8 if i % 2 else .5), 0)
            for z in range(-80, 70, 12): m.box('rust', (s * (tanker_sec(z) + .02), 7.2, z + rr.uniform(-3, 3)), (.04, rr.uniform(1.5, 3.5), .35), 0)
        edge = [(s * (tanker_sec(z) - .3), 10.2, z) for z in range(-96, 76, 8)]
        railing(m, edge)
        railing(m, [(s * (tanker_sec(z) - .3), 12.7, z) for z in (77, 85, 92, 97)])
        for z in (-94, -60, -30, 0, 30, 55):
            x = s * (tanker_sec(z) - 1.6); m.box('dark', (x, 10.3, z), (1.2, .2, 2.4), 0)
            for d in (-.6, .6): m.cyl('dark', (x, 10.3, z + d), (x, 11.2, z + d), .35, n=8); m.cyl('dark', (x, 11.2, z + d), (x, 11.35, z + d), .45, n=8)
        for z in range(-58, 70, 14):
            if abs(z - 20) < 9 or abs(z - 40) < 7 or abs(z + 20) < 5: continue
            revolve(m, 'grey', [(1.5, 10.2), (1.5, 11), (1.65, 11), (1.65, 11.2), (1.2, 11.5), (0, 11.6)], (s * 8.5, 0, z), 14)
            m.cyl('signal', (s * 5.2, 10.2, z + 5), (s * 5.2, 13.5, z + 5), .3, n=8); revolve(m, 'signal', [(.3, 13.5), (.6, 13.7), (.6, 14), (0, 14.3)], (s * 5.2, 0, z + 5), 10)
            m.cyl('grey', (s * 3.6, 11, z + 2), (s * 8, 11, z + 2), .3, n=6); m.ring('mustard', (s * 6, 11.7, z + 2), .4, .06, n=10, k=3)
    # pipe run and catwalk
    for i, x in enumerate((-3.6, -2.6, -1.6, 1.6, 2.6, 3.6)):
        for a, b in ((-68, 12), (28, 75)): m.cyl(['grey', 'mustard', 'grey', 'army', 'grey', 'signal'][i], (x, 11 + (i % 2) * .3, a), (x, 11 + (i % 2) * .3, b), .42 - (i % 3) * .06, n=8)
    for a, b in ((-68, 11), (29, 75)):
        m.box('grey', (0, 12.6, (a + b) / 2), (2, .2, b - a), 0)
        for s in (1, -1): railing(m, [(s, 12.7, a), (s, 12.7, b)], 1, 5)
        for z in np.arange(a + 2, b, 8):
            m.box('dark', (0, 10.5, z), (8.5, .3, .4), 0)
            for s in (1, -1): m.box('dark', (s * .8, 11.4, z), (.25, 2.4, .25), 0)
    # manifold and hose crane
    m.box('dark', (0, 10.6, -20), (24, .8, 6), 0)
    for k in range(5):
        z = -22 + k; pipe(m, 'grey', [(-12, 12.2, z), (-12, 11.5, z), (12, 11.5, z), (12, 12.2, z)], .35, 6, bend=.5, seg=2)
        for s in (1, -1): m.cyl('signal', (s * 12, 12.2, z), (s * 12, 12.4, z), .48, n=8)
    m.cyl('mustard', (-9, 10, -27), (-9, 17, -27), .9, .7, 10); m.box('mustard', (-9, 17.8, -27), (2.4, 2, 3), .2, seg=1)
    rod(m, 'mustard', (-9, 18, -26), (-9, 22, -10), .9, 1.1); m.cyl('dark', (-9, 21, -27.5), (-9, 22.4, -10), .06, n=3); m.cyl('mustard', (-9, 18.5, -27.5), (-9, 21, -27.5), .3, n=6)
    m.cyl('dark', (-9, 21.6, -10.5), (-9, 15, -10.5), .06, n=3); m.box('dark', (-9, 14.8, -10.5), (.6, .8, .6), 0)
    # accommodation block
    for i in range(5):
        w, d = 24 - i * 2.5, 16 - i; y = 10 + i * 3.4
        m.box('shipw', (0, y + 1.7, -78), (w, 3.4, d), 0)
        m.box('grey', (0, y + 3.35, -78), (w + 1.6, .25, d + 1.6), 0)
        if i < 4: railing(m, [(-w / 2 - .7, y + 3.45, -78 - d / 2 - .7), (-w / 2 - .7, y + 3.45, -78 + d / 2 + .7), (w / 2 + .7, y + 3.45, -78 + d / 2 + .7), (w / 2 + .7, y + 3.45, -78 - d / 2 - .7)], 1, 6)
        n = int(w // (1.8 if i == 4 else 2.6))
        for k in range(n):
            x = (k - (n - 1) / 2) * (w - 1) / n; ww = (w - 1) / n * (.85 if i == 4 else .5)
            lit = 'warmlamp' if rr.random() < .22 else 'glass'
            m.box(lit, (x, y + 2, -78 + d / 2), (ww, 1.3 if i == 4 else 1.1, .2), 0)
            if i < 4: m.box('glass', (x, y + 2, -78 - d / 2), (ww, 1.1, .2), 0)
        for s in (1, -1):
            for k in range(5): m.box('warmlamp' if rr.random() < .2 else 'glass', (s * w / 2, y + 2, -78 - d / 2 + (k + .5) * d / 5), (.2, 1.1, 1.3), 0)
            if i < 3: rod(m, 'grey', (s * (w / 2 + .5), y + .2, -84), (s * (w / 2 + .5), y + 3.4, -80), .8, .15)
    m.box('shipw', (0, 24.2, -74), (32, .5, 4), 0)
    railing(m, [(-16, 24.4, -76), (-16, 24.4, -72), (16, 24.4, -72), (16, 24.4, -76)], 1.1, 4)
    for s in (1, -1):
        rod(m, 'shipw', (s * 8, 20, -74), (s * 14, 24, -74), .5); m.box('lred' if s > 0 else 'lgreen', (s * 15.8, 25.8, -74), (.5, .6, .8), 0)
        # enclosed lifeboat in davits
        with at(m, s * 13.6, 15.5, -78):
            secs = [(-4.5, .3, .3), (-3.5, 1.2, 1.0), (-1.5, 1.5, 1.3), (1.5, 1.5, 1.3), (3.5, 1.2, 1.0), (4.5, .3, .3)]
            m.hull('orange', [(z, w, -h * .7, h) for z, w, h in secs], 12, 2.5)
            m.box('glass', (0, .6, 0), (2.75, .35, 3), 0)
            for z in (-3, 3): pipe(m, 'shipw', [(-s * 2.5, -2, z), (-s * 2.5, 2.5, z), (0, 2.8, z), (0, 1, z)], .2, 5, bend=.8, seg=2)
    revolve(m, 'hullp', [(3.5, 10), (3.3, 20), (3.1, 28)], (0, 0, -90), 18); revolve(m, 'signal', [(3.12, 28), (3.07, 30)], (0, 0, -90), 18)
    revolve(m, 'soot', [(3.07, 30), (3, 32), (2.6, 32), (2.6, 30), (0, 30)], (0, 0, -90), 18)
    for k in range(3): m.cyl('dark', (-1 + k, 30, -90), (-1 + k, 33.5 - k * .5, -90), .35, n=8)
    # masts and radar
    m.cyl('shipw', (0, 27, -80), (0, 35, -80), .5, .2, 8); m.box('shipw', (0, 31.5, -80), (8, .3, .4), 0); m.box('grey', (0, 30, -78.5), (5, .3, .6), 0, rot=(0, 20, 0))
    m.box('shipw', (0, 29.6, -79), (1.5, .3, 2.5), 0); m.ball('warmlamp', (0, 35.2, -80), .35, 8)
    for s in (1, -1): m.ball('shipw', (s * 4.5, 28.6, -76), 1.3, 12); m.cyl('shipw', (s * 4.5, 27, -76), (s * 4.5, 27.6, -76), .6, n=8)
    m.cyl('shipw', (0, 12, 85), (0, 27, 85), .7, .3, 8); m.box('shipw', (0, 22, 85), (6, .3, .4), 0); m.box('shipw', (0, 24, 85), (2.4, 1.2, 2), 0); m.ball('warmlamp', (0, 27.3, 85), .5, 8)
    for s in (1, -1):
        m.cyl('dark', (s * 4, 13.5, 80), (s * 6.5, 13.5, 80), .9, n=10); m.box('army', (s * 5.2, 13, 80), (3.5, .8, 2), 0)
        m.cyl('dark', (0, 26, 85), (s * 10, 12.7, 77), .05, n=3, cap=False)
    # the second Red Coast
    revolve(m, 'grey', [(7, 10), (7, 12), (5, 12.2)], (0, 0, 20), 24)
    revolve(m, 'sheet', [(5, 12), (4.6, 17), (4, 22), (0, 22)], (0, 0, 20), 24)
    for y in (15, 19): m.ring('sheet2', (0, y, 20), 4.8 - (y - 15) * .12, .2, n=24, k=4)
    railing(m, [(math.sin(a) * 6.7, 12, 20 + math.cos(a) * 6.7) for a in np.linspace(0, TAU, 17)], 1.1, 3)
    for s in (1, -1):
        m.box('sheet', (s * 8, 12, 40), (5, 4, 10), .1, seg=1)
        for k in range(4): m.box('glass', (s * 10.52, 12.6, 36.5 + k * 2.3), (.1, 1, 1.4), 0)
        m.box('dark', (s * 8, 11.3, 34.98), (1.4, 2.4, .1), 0)
        revolve(m, 'grey', [(1.6, 14), (1.6, 14.8)], (s * 8, 0, 40), 14); m.ball('shipw', (s * 8, 16.3, 40), 2.3, 18)
        m.box('grey', (s * 8, 14.5, 43.5), (2, 1, 1.5), 0)
        m.box('sheet', (s * 3.6, 23.5, 20), (1.3, 5, 3.4), .1, taper=(1, .5), seg=1)
        pipe(m, 'cable', [(s * 6, 10.6, 36), (s * 6, 10.6, 28), (s * 4.5, 13, 23)], .3, 5)
    m.cyl('dark', (-4.4, 25, 20), (4.4, 25, 20), .8, n=10)
    with at(m, 0, 26, 20, rx=35): dish_plain(m, 16, 5)


def dish_plain(m, R, depth):
    """A reflector without atlas tiles, for the sliced ship."""
    f = R * R / (4 * depth); y = lambda r: r * r / (4 * f); n = 48
    edges = [0, .15, .35, .55, .75, 1]; rr = random.Random(5)
    for j, (a, b) in enumerate(zip(edges, edges[1:])):
        segs = [8, 12, 16, 24, 24][j]
        for i in range(segs):
            g = .004
            prof = [(R * t, y(R * t)) for t in np.linspace(a + (g if j else 0), b - g, 3)]
            revolve(m, 'white', prof[::-1], n=max(2, n // segs), arc=TAU / segs - .006, a0=i * TAU / segs, tint=rr.uniform(.82, 1.0), smooth=60)
    revolve(m, 'sheet2', [(R * t, y(R * t) - .25) for t in np.linspace(0, 1, 7)], n=n, smooth=60)
    m.ring('sheet2', (0, depth - .1, 0), R, .25, n=n, k=4)
    low = lambda t: y(R * t) - (R * .17 * (1 - t) + .4); st = [.15, .4, .7, .98]
    pt = lambda a, t, yy: (math.sin(a) * R * t, yy, math.cos(a) * R * t)
    for i in range(16):
        a = i / 16 * TAU; sweep(m, 'sheet2', [pt(a, t, low(t)) for t in st], circle(.14, 4), caps=False)
        for t0, t1 in zip(st, st[1:]):
            m.cyl('sheet2', pt(a, t0, low(t0)), pt(a, t1, y(R * t1) - .25), .1, n=3, cap=False); m.cyl('sheet2', pt(a, t0, low(t0)), pt(a, t0, y(R * t0) - .25), .1, n=3, cap=False)
    for t in (.4, .7): m.ring('sheet2', (0, low(t), 0), R * t, .14, n=32, k=4)
    revolve(m, 'sheet2', [(0, -3.5), (2.6, -3.5), (2.6, 0)], n=16)
    for i in range(4):
        a = i / 4 * TAU + .78; m.cyl('sheet', pt(a, .65, y(R * .65)), pt(a, .05, f + .8), .16, .1, 5)
    revolve(m, 'sheet', [(0, f + 1.6), (1, f + 1.6), (1.1, f), (.5, f - .6), (.7, f - 1.5), (0, f - 1.5)], n=12)
    revolve(m, 'dark', [(1.1, 0), (.7, 2), (1.1, 3.2), (0, 3)], n=12)


@model(lod=.15)
def lorry(m):  # a long-nosed army truck of the 1950s pattern
    from vehicles import tyre
    G = 'olive'
    for s in (1, -1): m.box('dark', (s * .45, .85, .2), (.12, .25, 8.2), .01, seg=1)
    for z in (-3.5, -1, 1.5, 3.8): m.box('dark', (0, .85, z), (1, .15, .12), 0)
    # cargo bed with drop sides
    planks(m, G, (0, 1.2, -1.15), 2.4, 5.4, .08, 8, along='z')
    for s in (1, -1):
        for k in range(3): m.box(G, (s * 1.2, 1.32 + k * .17, -1.15), (.05, .15, 5.4), .01, seg=1); m.box(G, (0, 1.32 + k * .17, -1.15 + s * 2.7), (2.4, .15, .05), .01, seg=1)
        for z in np.linspace(-3.8, 1.5, 6): m.box('army2', (s * 1.235, 1.45, z), (.04, .62, .08), 0)
        m.box('army2', (s * 1.0, 1.08, -2.25), (.5, .05, 2.6), .01, seg=1)
        m.box('taillens', (s * .9, 1.05, -3.87), (.2, .1, .04), 0)
    # canvas tilt over hoops
    zs = np.linspace(-3.8, 1.5, 21); a = np.linspace(0, math.pi, 15)
    A, Z = np.meshgrid(a, zs); sag = .04 * np.abs(np.sin((Z + 3.8) / 5.3 * 5 * math.pi))
    cx = np.cos(A); cy = np.sin(A)
    X = 1.2 * np.sign(cx) * np.abs(cx) ** .5 * (1 - sag); Y = 1.72 + 1.0 * np.abs(cy) ** .6 - sag
    P = np.stack([X, Y, Z], -1); P[..., 1] += nz(P, 1.5, 3) * .02
    surf(m, 'army', P[:, ::-1], two=True, smooth=80)
    m.mesh('army2', [tuple(p) for p in P[-1]], [tuple(range(15))], two=True, smooth=0)
    m.mesh('void', [(p[0] * .97, p[1], -3.3) for p in P[0]], [tuple(range(15))], two=True, smooth=0)
    m.cyl('army', (-.9, 2.55, -3.82), (.9, 2.55, -3.82), .1, n=8)
    # cab
    m.extrude(G, [(1.7, 1.0), (3.05, 1.0), (3.05, 1.75), (2.9, 2.4), (2.75, 2.52), (1.85, 2.52), (1.7, 2.4)], 2.1, bevel=.08, seg=2)
    for s in (1, -1):
        m.box('carglass', (s * .48, 2.08, 2.985), (.85, .52, .03), .01, rot=(-13, 0, 0), seg=1)
        m.extrude('carglass', [(2.0, 1.82), (2.9, 1.82), (2.8, 2.32), (2.0, 2.32)], .03, (s * 1.05, 0, 0), bevel=0)
        m.box('dark', (s * 1.06, 1.65, 2.15), (.03, .04, .15), 0); m.box('dark', (s * 1.1, .95, 2.4), (.3, .04, .8), 0)
        rod(m, 'dark', (s * 1.05, 1.9, 2.95), (s * 1.25, 2.1, 3.0), .02); m.box('dark', (s * 1.25, 2.15, 3.0), (.04, .22, .14), .01, seg=1)
    # bonnet, wings, grille
    m.hull(G, [(3.0, .72, 1.05, 1.85, 5), (3.6, .66, 1.05, 1.8, 5), (4.15, .58, 1.05, 1.72, 5), (4.25, .52, 1.08, 1.66, 5)], 20)
    m.box('dark', (0, 1.36, 4.25), (.8, .5, .04), .02, seg=1)
    with fine(m):
        for k in range(9): m.box(G, (-.36 + k * .09, 1.36, 4.28), (.03, .48, .03), 0)
        for s in (1, -1):
            for k in range(6): m.box('void', (s * .69, 1.5, 3.2 + k * .1), (.03, .25, .03), 0)
    m.box('dark', (0, .85, 4.35), (2.4, .22, .18), .03, seg=1)
    for s in (1, -1):
        arc = [(s * .95, .55 + math.sin(t) * .72, 3.55 + math.cos(t) * .75) for t in np.linspace(.1, math.pi - .1, 12)]
        sweep(m, G, arc, [(-.02, -.28), (.02, -.28), (.03, .28), (-.02, .28)], up=(1, 0, 0))
        m.cyl(G, (s * .85, 1.42, 3.95), (s * .85, 1.42, 4.15), .14, n=14); m.cyl('lampoff', (s * .85, 1.42, 4.15), (s * .85, 1.42, 4.17), .11, n=14)
        for z in (3.55, -1.6, -2.9): tyre(m, (s * 1.02, .52, z), .52, .36, s, G, 6, 20)
    for z in (3.55, -1.6, -2.9): m.cyl('dark', (-1, .52, z), (1, .52, z), .07, n=6)
    m.cyl('army2', (-.85, .85, .8), (-.85, .85, 1.5), .25, n=12)


# ---------------------------------------------------------------- the countryside
class Strands:
    """Many loose blades gathered into one mesh."""
    def __init__(self): self.V, self.F, self.T = [], [], []

    def blade(self, pts, w, side, t0=.7, t1=1.1, two=False):
        """A tapering strip through pts, `side` across it."""
        side = np.asarray(side, float); o = len(self.V); n = len(pts)
        for i, p in enumerate(pts[:-1]):
            k = i / (n - 1); ww = w * (1 - k * .6); p = np.asarray(p, float)
            self.V += [p - side * ww, p + side * ww]; self.T += [t0 + (t1 - t0) * k] * 2
        self.V.append(np.asarray(pts[-1], float)); self.T.append(t1)
        F = [(o + 2 * i, o + 2 * i + 1, o + 2 * i + 3, o + 2 * i + 2) for i in range(n - 2)] + [(o + 2 * (n - 2), o + 2 * (n - 2) + 1, o + 2 * (n - 1))]
        self.F += F
        if two:
            q = len(self.V) - o; self.V += self.V[o:]; self.T += self.T[o:]; self.F += [tuple(i + q for i in f[::-1]) for f in F]

    def done(self, m, mat, **k):
        return m.mesh(mat, self.V, self.F, tint=np.array(self.T), smooth=0, wear=0, **k)


def face_out(S, start, centre):
    """Turn the faces added since `start` away from a vertical axis."""
    for i in range(start, len(S.F)):
        f = S.F[i]; a, b, c = (S.V[j] for j in f[:3]); n = np.cross(b - a, c - a); d = a - centre; d[1] = 0
        if n @ d < 0: S.F[i] = f[::-1]


@model(lod=.3)
def haystack(m):  # straw ricked around a pole in overlapping courses, combed down and roped
    rr = random.Random(8)
    prof = spline([(1.22, -.04), (1.36, .4), (1.4, .9), (1.28, 1.5), (1.0, 2.05), (.6, 2.5), (.25, 2.78), (.04, 2.9)], 4)
    rad = lambda y: np.interp(y, prof[:, 1], prof[:, 0])
    def lump(a, y): return 1 + .045 * np.sin(a * 3 + y * 1.3) + .03 * np.sin(a * 5 - y * 2.1 + 1) + .02 * np.sin(a * 11 + y * 4)
    n = 40; a = np.linspace(0, TAU, n, endpoint=False)
    A, Y = np.meshgrid(a, prof[:, 1]); R = rad(Y) * lump(A, Y) * .97
    P = np.stack([np.sin(A) * R, Y, np.cos(A) * R], -1)
    surf(m, 'hay2', P, wrap=True, tint=.55 + .35 * ss(0, 1.5, Y), smooth=80, grain=1, wear=0)
    # courses, each hanging over the one below
    S = Strands()
    courses = [(.05, .75), (.55, 1.25), (1.05, 1.75), (1.55, 2.2), (2.0, 2.6), (2.4, 2.9)]
    for j, (y0, y1) in enumerate(courses):
        rows = np.linspace(0, 1, 5); T, A = np.meshgrid(rows, a, indexing='ij')
        rag = np.array([rr.uniform(-.07, .07) for _ in a])[None, :]
        Y = np.minimum(y0 + (y1 - y0) * T + rag * (1 - T), 2.9)
        out = .09 * (1 - T) ** 1.3 * (1 - .5 * j / 6) - .01 * T
        R = rad(Y) * lump(A, Y) + out + .02 * np.sin(A * 17 + j)
        P = np.stack([np.sin(A) * R, Y, np.cos(A) * R], -1)
        tone = (1.12 - .55 * T ** .8) * (.75 + .25 * ss(0, 1.2, Y)) * (1 + .12 * np.sin(A * 7 + j * 2))
        surf(m, 'hay', P, wrap=True, tint=tone, smooth=80, grain=1, wear=0)
        # loose ends along the hem
        for i in range(int(150 * (1 - j / 9))):
            b = rr.uniform(0, TAU); y = y0 + rr.uniform(.1, .4); L = rr.uniform(.25, .5); d = np.array([math.sin(b), 0, math.cos(b)]); side = np.array([d[2], 0, -d[0]])
            pts = []
            for k in (0, .5, 1):
                yy = max(.0, y - L * k); r = rad(yy) * lump(b, yy) + .06 + .08 * k
                pts.append(d * r + side * rr.uniform(-.03, .03) + (0, yy, 0))
            s0 = len(S.F); g = rr.uniform(.85, 1.2); S.blade(pts, rr.uniform(.012, .022), side, g * .8, g * 1.1); face_out(S, s0, np.zeros(3))
    # straw fallen about the foot
    for i in range(90):
        b = rr.uniform(0, TAU); r = rr.uniform(1.2, 1.5); c = np.array([math.sin(b) * r, .015 + rr.uniform(0, .03), math.cos(b) * r]); q = rr.uniform(0, TAU); d = np.array([math.sin(q), 0, math.cos(q)]) * .14
        S.blade([c - d, c, c + d], .012, (-d[2] / .14, 0, d[0] / .14), .8, 1.0)
    with fine(m): S.done(m, 'hay', grain=1)
    # ropes over the crown, weighted with bricks
    for i in range(4):
        b = i / 4 * TAU + .4; d = np.array([math.sin(b), 0, math.cos(b)])
        pts = [d * (rad(y) * lump(b, y) + .07) + (0, y, 0) for y in np.linspace(2.75, 1.3, 9)]
        sweep(m, 'rope', pts, circle(.014, 4), caps=False)
        e = pts[-1]; m.box('terracotta', e - (0, .1, 0), (.22, .11, .1), .01, rot=(0, math.degrees(b), 8), seg=1)
    m.ring('rope', (0, 2.72, 0), .36, .025, n=16, k=4)
    m.cyl('timber2', (0, 2.6, 0), (.03, 3.15, .01), .045, .035, 7)


@model(ao=0)
def wheat(m):  # a clump of ripe wheat, repeated by the hundred: stay under 400 triangles
    rr = random.Random(9); S = Strands(); E = Strands()
    def ear(base, d, L, tone):
        # a spindle of six faces, kinked to suggest grains
        d = d / np.linalg.norm(d); u = np.cross(d, (0, 0, 1.)); u /= np.linalg.norm(u); v = np.cross(d, u); o = len(E.V)
        E.V.append(base); E.T.append(tone * .7)
        for k, (t, r) in enumerate(((.35, .02), (.75, .016))):
            c = base + d * L * t + np.array([d[0], 0, d[2]]) * .03 * t
            for i in range(3):
                q = i / 3 * TAU + k * .9; E.V.append(c + (u * math.cos(q) + v * math.sin(q)) * r); E.T.append(tone * (.85 + .25 * k))
        E.V.append(base + d * L * 1.25 + np.array([d[0], 0, d[2]]) * .05); E.T.append(tone * 1.2)
        F = []
        for i in range(3):
            a, b = o + 1 + i, o + 1 + (i + 1) % 3
            F += [(o, b, a), (a, b, b + 3, a + 3), (a + 3, b + 3, o + 7)]
        E.F += F
    for i in range(13):
        ang = i * 2.4; r = .34 * math.sqrt((i + .5) / 13); x, z = math.cos(ang) * r - .05, math.sin(ang) * r * .85
        h = rr.uniform(.74, .94); lean = np.array([math.cos(ang), 0, math.sin(ang)]) * rr.uniform(.06, .14); side = np.array([-math.sin(ang + .7), 0, math.cos(ang + .7)])
        b = np.array([x, 0, z]); top = b + lean + (0, h, 0); mid = b + lean * .35 + (0, h * .55, 0)
        tone = rr.uniform(.85, 1.15)
        S.blade([b, mid, top], .009, side, .45 * tone, tone, two=True)
        if i % 2 == 0:
            q = ang + 1.3; o = np.array([math.cos(q), 0, math.sin(q)]); s0 = b + lean * .2 + (0, h * .4, 0)
            S.blade([s0, s0 + o * .1 + (0, .16, 0), s0 + o * .2 + (0, .1, 0)], .014, (-o[2], 0, o[0]), .6, .95, two=True)
        ear(top - (0, .02, 0), lean * 3.5 + (0, 1, 0), .13, tone)
    S.done(m, 'stalk', grain=1); m.mesh('ear', E.V, E.F, tint=np.array(E.T), smooth=180, recalc=True, wear=0, grain=1)


def block(m, mat, a0, a1, r0, r1, y0, y1, seed, tone=1, seg=3):
    """One curved, roughly dressed stone of a round wall."""
    rr = random.Random(seed); b = .025; da = b / r1
    def ring(ins, y, grow=0):
        A = np.linspace(a0 + ins / r1, a1 - ins / r1, seg + 1)
        o = [(math.sin(t) * (r1 - ins + grow), y, math.cos(t) * (r1 - ins + grow)) for t in A]
        i = [(math.sin(t) * (r0 + ins), y, math.cos(t) * (r0 + ins)) for t in A[::-1]]
        return o + i
    R = np.array([ring(b, y0), ring(0, y0 + b), ring(0, (y0 + y1) / 2, .012), ring(0, y1 - b), ring(b, y1)])
    R = R + nz(R, 6, seed)[..., None] * np.array([.008, .006, .008])
    return surf(m, mat, R, wrap=True, caps=True, recalc=True, smooth=50, tint=tone)


def bucket_(m, c, r=.13, h=.26, mat='timber', water=True):
    with at(m, *c):
        revolve(m, mat, [(0, 0), (r * .8, 0), (r, h), (r * .9, h), (r * .72, .02), (0, .02)], n=14, grain=1)
        for t in (.2, .8): m.ring('castiron', (0, h * t, 0), r * (.8 + .2 * t) + .004, .008, n=14, k=4)
        if water: revolve(m, 'water', [(r * .86, h * .8), (0, h * .8)], n=14)
        sweep(m, 'rope', [(math.cos(t) * r, h + math.sin(t) * r, 0) for t in np.linspace(0, math.pi, 9)], circle(.008, 4), caps=False)


@model(lod=.12)
def well(m):  # a village well of dressed stone with a windlass and a tiled roof
    rr = random.Random(3)
    revolve(m, 'soil', [(.86, 0), (.86, .7), (.72, .7), (.72, 0)], n=20)
    for j in range(4):
        n = 11; y = j * .175
        for i in range(n):
            a = (i + .5 * (j % 2)) / n * TAU
            g = rr.uniform(.75, 1.15) * (.8 + .08 * j); tone = (g * .85, g * 1.0, g * .75) if j == 0 and rr.random() < .6 else g
            block(m, 'fieldstone', a + .006, a + TAU / n - .006, .7, .89 + rr.uniform(-.01, .015), y + .004, y + .172, j * 20 + i, tone)
    for i in range(8):
        a = i / 8 * TAU; block(m, 'fieldstone', a + .005, a + TAU / 8 - .005, .68, .95, .7, .8, 100 + i, rr.uniform(1.05, 1.25), 4)
    revolve(m, 'fieldstone', [(.71, .72), (.71, .1)], n=20, tint=.4)
    revolve(m, 'water', [(.72, .25), (0, .25)], n=20)
    # windlass frame
    for s in (1, -1):
        m.box('timber2', (s * .98, 1.1, 0), (.12, 2.2, .13), .012, seg=1)
        m.box('fieldstone', (s * .98, .08, 0), (.22, .16, .26), .02, seg=1)
        m.box('timber2', (s * .98, 2.15, 0), (.1, .1, 1.5), .01, seg=1)
        m.box('timber2', (s * .98, 2.36, 0), (.1, .4, .1), .01, seg=1)
        for d in (1, -1): rod(m, 'timber2', (s * .98, 1.8, 0), (s * .98, 2.12, d * .4), .06, bev=.01)
        rod(m, 'timber2', (s * .98, 1.85, 0), (s * .68, 2.15, 0), .06, bev=.01)
        m.box('castiron', (s * .98, 1.5, 0), (.135, .16, .145), .005, seg=1)
    m.box('timber2', (0, 2.15, 0), (2.1, .09, .09), .01, seg=1); m.box('timber2', (0, 2.54, 0), (2.3, .09, .1), .01, seg=1)
    for d in (1, -1): m.box('timber2', (0, 2.2, d * .62), (2.3, .08, .09), .01, seg=1)
    # drum, rope and crank
    revolve(m, 'timber', [(0, -.92), (.05, -.92), (.05, -.6), (.13, -.6), (.13, -.56), (.1, -.55), (.1, .55), (.13, .56), (.13, .6), (.05, .6), (.05, .92), (0, .92)], (0, 1.5, 0), 14, (0, 0, -90))
    turns = 12; t = np.linspace(0, turns * TAU, turns * 10)
    sweep(m, 'rope', np.stack([-.3 + t / t[-1] * .36, 1.5 + np.cos(t) * .115, np.sin(t) * .115], 1), circle(.015, 5), smooth=90)
    m.cyl('rope', (.06, 1.5, .115), (.06, 1.2, .115), .013, n=5)
    bucket_(m, (.06, .81, .115))
    m.cyl('castiron', (1.0, 1.5, 0), (1.1, 1.5, 0), .02, n=6); rod(m, 'castiron', (1.09, 1.5, 0), (1.09, 1.3, .12), .025, .04)
    m.cyl('timber', (1.09, 1.3, .12), (1.2, 1.3, .12), .022, n=8)
    # roof of grey tiles over rafters
    for d in (1, -1):
        for x in np.linspace(-1.08, 1.08, 8): rod(m, 'timber2', (x, 2.58, 0), (x, 2.1, d * .86), .05, .06)
        with at(m, 0, 2.38, d * .43, rx=d * 29):
            m.box('timber', (0, 0, 0), (2.3, .03, 1.02), 0)
            for i in range(13):
                x = -1.08 + i * .18
                sweep(m, 'fieldstone', [(x, .03, -.5), (x, .03, .52)], [(.06, 0), (.045, .045), (0, .06), (-.045, .045), (-.06, 0)], tint=rr.uniform(.42, .55), smooth=70)
                with fine(m):
                    for k in range(4): m.box('fieldstone', (x + .09, .025, -.36 + k * .25), (.1, .02, .02), 0) if i < 12 else None
    m.cyl('fieldstone', (-1.15, 2.63, 0), (1.15, 2.63, 0), .07, n=8); m.tint(m.parts['body'][-1][0], .45)
    for s in (1, -1): m.tint(m.box('fieldstone', (s * 1.1, 2.68, 0), (.1, .12, .12), .02, seg=1), .45)


def spoked(m, c, R, side, n=12):
    with at(m, *c):
        rot = (0, 0, -90)
        revolve(m, 'timber', [(R - .08, -.035), (R - .015, -.035), (R - .015, .035), (R - .08, .035), (R - .08, -.035)], n=32, rot=rot)
        revolve(m, 'castiron', [(R - .018, -.04), (R, -.04), (R, .04), (R - .018, .04), (R - .018, -.04)], n=32, rot=rot)
        revolve(m, 'timber2', [(0, -.09), (.07, -.09), (.1, -.04), (.1, .04), (.07, .09), (0, .09)], n=12, rot=rot)
        for o in (-.06, .06): m.ring('castiron', (o, 0, 0), .088, .01, 'x', 12, 4)
        for i in range(n):
            a = i / n * TAU; d = np.array([0, math.cos(a), math.sin(a)])
            m.cyl('timber', d * .08, d * (R - .07), .022, .016, 6, cap=False)
        m.cyl('castiron', (side * .08, 0, 0), (side * .12, 0, 0), .03, n=8)


@model(lod=.1)
def cart(m):  # a two-wheeled handcart, bed at .84
    rr = random.Random(5)
    planks(m, ['timber', 'wood2', 'timber2'], (0, .82, 0), 1.4, 2.2, .04, 7, along='z', gap=.008, jit=.002)
    for s in (1, -1):
        # shafts run the length of the bed and curve down to the grips
        path = spline([(s * .52, .75, -1.1), (s * .52, .75, 0), (s * .5, .75, 1.0), (s * .45, .64, 1.9), (s * .4, .5, 2.8)], 4)
        sweep(m, 'timber2', path, rect(.08, .1, .015), scale=np.linspace(1, .6, len(path)), grain=2)
        for k in range(2): m.tint(m.box('timber', (s * .7, .93 + k * .16, 0), (.035, .14, 2.2), .006, seg=1), rr.uniform(.8, 1.15))
        for z in (-1.05, -.35, .35, 1.05):
            m.box('timber2', (s * .735, .95, z), (.04, .46, .07), .006, seg=1)
            bolts(m, 'castiron', [(s * .755, .93, z), (s * .755, 1.09, z)], .012, (s, 0, 0))
        m.box('timber2', (s * .52, .64, 0), (.1, .14, .3), .01, seg=1)
        spoked(m, (s * .84, .55, 0), .55, s)
        m.cyl('timber2', (s * .5, .72, 1.0), (s * .5, .3, 1.05), .03, .025, 6)
    for z in (-1.0, -.4, .4, 1.0): m.box('timber2', (0, .77, z), (1.45, .06, .08), .008, seg=1)
    for k in range(2): m.tint(m.box('timber', (0, .93 + k * .16, 1.09), (1.36, .14, .035), .006, seg=1), rr.uniform(.85, 1.1))
    m.cyl('timber2', (-.46, .66, 1.75), (.46, .66, 1.75), .025, n=6)
    m.cyl('castiron', (-.85, .55, 0), (.85, .55, 0), .03, n=8)


@model(ao=.4)
def stump(m):  # cut flat at .62; a book rests on one of these
    n = 15; a = np.linspace(0, TAU, n, endpoint=False); ys = np.array([-.1, .05, .2, .4, .6, .62])
    A, Y = np.meshgrid(a, ys); flare = (1 - ss(-.1, .45, Y)) ** 1.5
    root = (np.cos(A * 5) * .5 + .5) ** 2
    R = .4 + .08 * (1 - ss(0, .6, Y)) + flare * (.05 + .22 * root) + .012 * np.sin(A * 7)
    R = np.where(Y > .61, .375, R)
    P = np.stack([np.sin(A) * R, Y, np.cos(A) * R], -1)
    surf(m, 'bark', P, wrap=True, tint=.7 + .5 * ss(-.1, .6, Y), smooth=80, grain=1)
    m.decal('endgrain', (0, .62, 0), .77, .77, '+y', n=15, lift=0)


def log_(m, a, b, r0, r1, seed, n=10, seg=4, tone=1.0, ends=(1, 1)):
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); d /= L
    u = np.cross(d, (0, 1, 0)); u /= np.linalg.norm(u); v = np.cross(d, u)
    A, T = np.meshgrid(np.linspace(0, TAU, n, endpoint=False), np.linspace(0, 1, seg))
    R = (r0 + (r1 - r0) * T) * (1 + .04 * np.sin(A * 3 + seed + T * 2))
    C = a + T[..., None] * d * L + u * (np.sin(T * 3 + seed) * r0 * .06)[..., None]
    P = C + (np.cos(A)[..., None] * u + np.sin(A)[..., None] * v) * R[..., None]
    surf(m, 'bark', P, wrap=True, tint=tone, smooth=80, grain=int(np.argmax(np.abs(d))), wear=0)
    for k, (row, sg) in enumerate(((P[0], -1), (P[-1], 1))):
        if not ends[k]: continue
        c = row.mean(0); V = np.vstack([c, row]); uv = np.vstack([[.5, .5], np.stack([.5 + .47 * np.cos(A[0] + seed), .5 + .47 * np.sin(A[0] + seed)], 1)])
        F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        if sg < 0: F = [f[::-1] for f in F]
        m.mesh('decal', V, F, uv, 'endgrain', smooth=0, tint=tone)


@model(lod=.3)
def logpile(m):
    rr = random.Random(11)
    for j in range(4):
        for i in range(6 - j):
            x = (i - (5 - j) / 2) * .42; y = .2 + j * .36; r = rr.uniform(.18, .21); o = rr.uniform(-.15, .15)
            flip = rr.random() < .5; r0, r1 = (r, r * .88) if flip else (r * .88, r)
            log_(m, (x, y, -2.4 + o), (x + rr.uniform(-.02, .02), y, 2.4 + o), r0, r1, i + j * 7, 10, 5, rr.uniform(.8, 1.2))
            if j == 3 or i in (0, 5 - j):
                with fine(m):
                    z = rr.uniform(-1.8, 1.8); q = rr.uniform(-1, 1); d = np.array([math.sin(q), math.cos(q), .2])
                    c = np.array([x, y, z]); m.cyl('bark', c + d * .15, c + d * .27, .04, .03, 5)
    for z in (-1.6, 1.6):
        m.box('timber2', (0, .04, z), (2.6, .08, .16), 0)
        for s in (1, -1): m.cyl('timber2', (s * 1.28, 0, z), (s * 1.3, .8, z), .05, .04, 6)


@model(lod=.5)
def trunk(m):  # a felled larch lying along z, its needles turning gold
    rr = random.Random(6)
    y = lambda z: .4 - (z + 8) / 16 * .25; r = lambda z: .42 - (z + 8) / 16 * .3
    log_(m, (0, .4, -8), (0, .15, 8), .42, .12, 3, 16, 16, ends=(1, 1))
    S = Strands()
    for i in range(34):
        z = -2 + i * .28 + rr.uniform(-.1, .1); a = rr.uniform(-1.9, 1.9); L = rr.uniform(1.2, 2.0) * (1 - max(z, 0) / 13)
        d = np.array([math.sin(a), math.cos(a), .45]); d /= np.linalg.norm(d)
        b = np.array([0, y(z), z]); e = b + d * L; e[1] = max(.08, e[1]); e[0] = np.clip(e[0], -1.9, 1.9)
        mid = (b + e) / 2 + (0, -.08, 0)
        sweep(m, 'bark', [b, mid, e], circle(.035, 4), scale=[1, .6, .2], caps=False)
        for k in range(16):
            t = rr.uniform(.3, 1.05); c = b + (e - b) * t + np.array([rr.uniform(-.2, .2), rr.uniform(-.1, .1), rr.uniform(-.2, .2)])
            q = d * .6 + np.array([rr.uniform(-.8, .8), rr.uniform(-.7, .2), rr.uniform(-.5, .8)]); q /= np.linalg.norm(q)
            side = np.cross(q, (0, 1, .3)); side /= np.linalg.norm(side); g = rr.uniform(.7, 1.2); ln = rr.uniform(.3, .5)
            S.blade([c - q * .1, c + q * ln * .4, c + q * ln - (0, .08, 0)], .07, side, g * .7, g, two=True)
    S.done(m, 'leaf2', grain=1)


@model(lod=.6)
def watchtower(m):
    k = lambda y: 1.8 - y / 7 * .6; rr = random.Random(2)
    C = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    for sx, sz in C:
        m.cyl('timber2', (sx * 1.8, 0, sz * 1.8), (sx * 1.2, 7, sz * 1.2), .13, .1, 8)
        m.box('concrete', (sx * 1.8, .15, sz * 1.8), (.45, .3, .45), .03, seg=1)
        m.box('timber2', (sx * 1.35, 8.2, sz * 1.35), (.12, 2.4, .12), .01, seg=1)
    for (ax, az), (bx, bz) in zip(C, C[1:] + C[:1]):
        p = lambda cx, cz, y: (cx * k(y), y, cz * k(y))
        for y0, y1 in ((.6, 2.6), (2.6, 4.7), (4.7, 6.8)):
            rod(m, 'timber', p(ax, az, y0), p(bx, bz, y1), .07, .12); rod(m, 'timber', p(bx, bz, y0), p(ax, az, y1), .07, .12)
            rod(m, 'timber2', p(ax, az, y1), p(bx, bz, y1), .1, .14)
    planks(m, ['timber', 'timber2'], (0, 7.0, 0), 3.1, 3.1, .12, 10, gap=.01, bev=0)
    for i in range(4):
        with at(m, ry=i * 90):
            for j in range(5):
                if i == 2 and j < 5:
                    for s in (1, -1): m.tint(m.box('wood2', (s * .9, 7.15 + j * .2, 1.4), (1.0, .18, .04), 0), rr.uniform(.8, 1.1))
                else: m.tint(m.box('wood2', (0, 7.15 + j * .2, 1.4), (2.8, .18, .04), 0), rr.uniform(.8, 1.1))
            m.box('timber2', (0, 8.08, 1.4), (3.0, .06, .16), 0); m.box('timber2', (0, 9.3, 1.35), (2.9, .12, .12), 0)
            for s in (1, -1): rod(m, 'timber2', (s * 1.35, 8.8, 1.35), (s * .9, 9.28, 1.35), .07)
            # hipped roof of boards
            q = [(-2.0, 9.25, 2.0), (2.0, 9.25, 2.0), (0, 10.35, 0)]
            m.mesh('army2', q, [(0, 1, 2)], two=True, smooth=0)
            with fine(m):
                for t in np.linspace(-.8, .8, 7): rod(m, 'olive', (t * 2.0, 9.28, 2.0), (t * .3, 10.2, .3), .04)
            rod(m, 'olive', (2.0, 9.27, 2.0), (0, 10.38, 0), .08)
    m.cyl('dark', (0, 10.3, 0), (0, 10.9, 0), .03, .01, 5)
    # ladder
    for s in (1, -1): rod(m, 'timber2', (s * .3, 0, -2.3), (s * .3, 7.6, -1.5), .06, .08)
    with fine(m):
        for y in np.arange(.3, 7.2, .35): m.cyl('timber', (-.3, y, -2.3 + y / 7.6 * .8), (.3, y, -2.3 + y / 7.6 * .8), .025, n=4, cap=False)
    # searchlight
    m.cyl('dark', (1.0, 8.1, 1.4), (1.0, 8.4, 1.4), .03, n=6); m.cyl('army', (1.0, 8.55, 1.25), (1.0, 8.5, 1.6), .16, .2, 12); m.cyl('lampoff', (1.0, 8.5, 1.6), (1.0, 8.5, 1.62), .17, n=12)


@model(lod=.2)
def loudspeaker(m):
    revolve(m, 'timber2', [(.11, 0), (.1, 1), (.09, 4), (.075, 6), (0, 6.05)], n=10, grain=1)
    revolve(m, 'concrete', [(.2, 0), (.18, .25), (.1, .3)], n=10)
    m.box('timber', (0, 5.4, 0), (1.0, .08, .08), .01, seg=1)
    horn = [(.0, 0), (.07, 0), (.08, .03), (.08, .14), (.05, .17), (.05, .3), (.07, .45), (.12, .6), (.2, .72), (.3, .8), (.29, .8), (.19, .72), (.11, .6), (.06, .45), (.04, .3)]
    for s in (1, -1):
        with at(m, s * .12, 5.6, 0, rz=-s * 100):
            revolve(m, 'dove', horn, n=18, smooth=50)
            revolve(m, 'dove', [(.04, .3), (.045, .55), (.03, .68), (0, .72)], n=10)
            m.ring('grey', (0, .8, 0), .3, .012, n=18, k=4)
        rod(m, 'castiron', (s * .3, 5.42, 0), (s * .3, 5.52, 0), .03)
    for y in (5.3, 5.5): m.ring('castiron', (0, y, 0), .09, .015, n=10, k=4)
    m.box('grey', (0, 2.6, .13), (.24, .32, .12), .01, seg=1)
    with fine(m):
        sweep(m, 'cable', [(0, 2.75, .12), (.02, 4, .1), (0, 5.4, .1), (.15, 5.6, .05)], circle(.01, 4), caps=False)
        for y in (3.3, 4.3): m.ring('castiron', (0, y, 0), .1, .008, n=8, k=3)


@model(ao=0)
def redflag(m):
    m.cyl('timber', (0, 0, 0), (0, 6, 0), .045, .03, 8); m.ball('gilt', (0, 6.03, 0), .06, 10)
    def f(u, v):
        w = np.sin(u * 7 - v * 1.5) * .12 * u + np.sin(u * 15 + v * 4) * .02 * u
        return np.stack([.03 + u * 2.15, 5.9 - (1 - v) * 1.4 - u * u * .25, w], -1)
    u, v = np.meshgrid(np.linspace(0, 1, 20), np.linspace(0, 1, 10))
    cloth(m, 'cloth', f, 20, 10, tint=.85 + .15 * np.cos(u * 7 - v * 1.5))


@model(lod=.1)
def crate(m):
    rr = random.Random(4); m.box('timber2', (0, .5, 0), (.92, .92, .92), 0)
    for i in range(4):
        with at(m, ry=i * 90):
            for j in range(5): m.tint(m.box('wood2', (0, .1 + j * .2, .47), (.98, .19, .025), .004, seg=1), rr.uniform(.85, 1.15))
            for s in (1, -1):
                m.box('timber', (s * .45, .5, .495), (.1, 1.0, .03), .005, seg=1); m.box('timber', (0, .5 + s * .45, .495), (.8, .1, .03), .005, seg=1)
            rod(m, 'timber', (-.38, .12, .495), (.38, .88, .495), .03, .09)
            if i % 2 == 0: m.decal('stencil', (-.15, .7, .483), .3, .15, '+z', mat='wood2', lift=.002)
    planks(m, 'wood2', (0, .975, 0), .98, .98, .025, 5, gap=.01)
    for s in (1, -1): m.box('timber', (0, 1.0, s * .45), (1.0, .03, .1), .005, seg=1)


@model(lod=.1)
def barrel(m):
    prof = [(0, .01), (.27, .01), (.28, 0), (.295, 0), (.3, .015), (.29, .03), (.29, .28), (.305, .3), (.305, .32), (.29, .34), (.29, .58), (.305, .6), (.305, .62), (.29, .64), (.29, .87), (.3, .885), (.295, .9), (.28, .9), (.275, .885), (0, .885)]
    revolve(m, 'paint', prof, n=28, wob=lambda A, T: 1 - .03 * np.exp(-((A - 2) / .3) ** 2) * np.exp(-((T - .5) / .06) ** 2))
    m.cyl('steel', (.18, .885, 0), (.18, .9, 0), .035, n=10); m.cyl('steel', (-.2, .885, .05), (-.2, .895, .05), .02, n=8)
