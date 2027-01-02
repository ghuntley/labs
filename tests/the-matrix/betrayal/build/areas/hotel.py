"""The Lafayette: stairwell, eighth floor and the props hosted in room 1313."""
import math, random
from contextlib import contextmanager
import numpy as np
import mats, arch, detail, craft, scans
from mats import M, E, decal
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, curtain, CROWN
from props import P, item, pi, books, jar, mug, glassware, legs, crt, TOYS, bottle, stack
from props2 import car, toilet, bin_, wheel
from sets import setdef, dress, kitdef, common, R_, onwall, tag, sign, skyline, facade_windows, fire_escape, P_mirror, handset, phone
from detail import mark, floor_mark, ceil_mark, walls_of, room_marks, along, scatter, seeded, paper, wad, can, cup, lying_bottle, chips, slat, brickbit, cardboard, flatcard, bucket, paintcans, leaning, sack, coil, bookpile, shoes, basket, toy, doormat, newspapers, bagsmall, bottles, milkcrate, valve, toolbox, tyre, outlet, vent, conduit, cable, cornice, roofplant, awning, on


from hotel_props import *
import decay


# ================================================================ stairs
@setdef('stairs', dist=2.5, gain=0.05, amb=(0.5, 0.5, 0.45), grime=0.18, rays=10)
def stairs(G, L, D):
    stock(G, 'stairs_props', {'frame', 'case', 'bag', 'ladder', 'toolbox', 'jerry'})
    common(G, L)
    for s in L['slabs']:
        x0, y0, z0, x1, y1, z1 = s['b']; near = -1 < y1 < 9
        G.flat('hotel_floor' if near else 'checker', x0, z0, x1, z1, y1, sub=0.6 if near else 2); G.flat('plaster_dirty', x0, z0, x1, z1, y0, down=True, sub=1.5)
        ez = z0 if z0 > 0 else z1
        G.ext('hstone2', -1.8, y0 - 0.05, ez - 0.05, 1.8, y1 + 0.08, ez + 0.05)
        balustrade(G, (-1.88, y1 + 0.08, ez), (1.88, y1 + 0.08, ez), 0.9, not near)
    W = R_(L, 'well')
    for S in sides(W):
        with S.frame(G):
            for lvl in range(-12, 12, 4):
                base = lvl + 16 + (0 if S.side != 'n' else 2); near = 0 <= lvl <= 4
                if S.side in 'ns':
                    for a, b in S.spans(base, base + 1.2):
                        G.ext('hjoin2', a, base, 0, b, base + 1.1, 0.03, skip='n'); run(G, 'hjoin2', [(o * 1.5, u * 1.5) for o, u in arch.RAIL], a, b, base + 1.1)
                        run(G, 'hjoin3', [(0.05, 0), (0.05, 0.18), (0.03, 0.22)], a, b, base)
                        if near:
                            n = max(1, round((b - a) / 0.9)); pw = (b - a) / n
                            if pw > 0.5:
                                with G.tier('hi'):
                                    for i in range(n): panel(G, 'hotel_join', a + pw * (i + .5), base + 0.32, pw - 0.2, 0.64, 0.03)
                    run(G, 'htrim3', [(o * 1.6, u * 1.6) for o, u in CROWN], 0, S.L, base + 3.7)
                    for c in (1.2, S.L - 1.2):
                        if any(abs(c - g['c']) < 1.6 and abs(g['sill'] - base) < 1 for g in S.gaps): continue
                        # blind arch
                        G.ext('plaster_dirty', c - .6, base + 1.3, 0, c + .6, base + 2.6, 0.01, skip='n')
                        G.tube('htrim3', [(c + .65 * math.cos(t), base + 2.6 + .65 * math.sin(t), 0.03) for t in np.linspace(0, pi, 16 if near else 10)], 0.05, n=6 if near else 5)
                        for s in (-1, 1): G.box('htrim3', c + s * .65, base + 1.3, 0.03, 0.1, 1.3, 0.06)
                        if near: G.bx('htrim3', c, base + 3.17, 0.05, 0.14, 0.2, 0.1, r=0.01); G.bx('htrim3', c, base + 1.24, 0.05, 1.5, 0.07, 0.1, r=0.01)
                else:
                    for c in np.arange(0.3, S.L, 2.65): G.box('htrim3', c, base, 0.06, 0.4, 4, 0.12, skip='ntb')
                    run(G, 'htrim3', [(o * 1.4, u * 1.4) for o, u in CROWN], 0, S.L, base + 3.9)
    # skylight, some panes boarded or gone
    G.flat('hsky', -4, -5.6, 4, 5.6, 14.5, down=True)
    for i in range(9): G.box('iron', -4 + i, 13.9, 0, 0.08, 0.12, 11.2)
    for j in range(12): G.box('iron', 0, 13.9, -5.5 + j, 8, 0.12, 0.08)
    with G.sharp():
        for i in range(8):
            for j in range(11):
                if G.r() < 0.3: G.flat('planks', -4 + i, -5.5 + j, -3 + i, -4.5 + j, 14.0, 0.5, down=True)
    for (x, y, z) in ((-3, 2.2, 5.55), (3, 6.2, 5.55), (-2.6, 4.2, -5.55), (3, 4.2, -5.55)):
        with G.at(x, y, z, ry=pi if z > 0 else 0): P['sconce'](G, .2, .35, .15, {})
    with G.at(0, 6, -5.6):
        with G.at(-0.8, 0, 0.05): doorleaf(G, 'wood_dark', 1.6, 2.6)
        casing(G, 'htrim3', 1.6, 2.6, 0, 0.16, 0.06)
    with G.at(1.5, 4, 9, ry=pi):
        with G.at(-0.6, 0, 0.05): doorleaf(G, 'wood_dark', 1.2, 2.4)

    # Holes torn through to the lath, and the plaster that fell from them.
    def ruin(hi):
        for side, a, y, w, h, sd in (('n', -1.9, 4.3, 0.9, 0.7, 1), ('n', 3.3, 3.6, 0.7, 0.9, 2), ('w', -1.0, 3.4, 1.3, 1.0, 3), ('w', 2.2, 2.6, 0.8, 0.8, 4), ('e', 0.8, 5.6, 1.4, 1.1, 5), ('e', -2.0, 4.6, 0.9, 0.7, 6),
                                     ('s', -0.6, 6.2, 1.2, 0.9, 7), ('s', 2.6, 2.3, 1.0, 0.8, 8), ('w', -4.4, 4.4, 0.8, 0.9, 9), ('e', 4.3, 6.3, 0.9, 0.8, 10), ('n', 2.0, 8.3, 1.2, 0.9, 11)):
            with onwall(G, W, side, a, y): decay.torn(G, w, h, lip='htrim3', seed=sd)
        for x, y, z, w, h, d, sd in ((-3.4, 2, -5.2, 1.0, 0.25, 0.6, 1), (3.3, 2, -5.2, 0.9, 0.2, 0.6, 2), (-0.6, 4, 5.2, 1.2, 0.25, 0.6, 3), (2.8, 0, 5.2, 1.3, 0.3, 0.7, 4), (-3.5, 4, 5.1, 0.8, 0.2, 0.7, 5), (2.2, 6, -5.2, 1.2, 0.3, 0.6, 6)):
            with G.at(x, y, z): decay.heap(G, w, h, d, n=24, laths=3, seed=sd)
        # debris on the treads
        for s in L['stairs']:
            if s.get('lod'): continue
            (x, y, z), (w, rise, Ln) = s['p'], s['s']; n = max(2, round(rise / 0.17)); dz, dy = Ln / n, rise / n
            with G.at(x, y, z, ry=s['r']):
                sx = -1 if abs(G.world((1, 0, 0))[0]) < abs(x) else 1
                for i in range(G.q(22, 6)):
                    k = G.rng.randrange(n); px = sx * G.r(0.55, 1.0) if i % 3 else G.r(-0.6, 0.6)
                    with G.at(px, (k + 1) * dy + 0.01, -Ln / 2 + (k + G.r(0.3, 0.9)) * dz, ry=G.r(0, 6)): decay.lump(G, 'rubble', G.r(0.02, 0.06), G.r(0.6, 1), 0.5, i)
                # a dado rail climbing the wall
                G.sweep('hjoin2', [(-0.03, -0.04), (0.03, -0.04), (0.03, 0.03), (0, 0.05), (-0.03, 0.03)], [(sx * (w / 2 - 0.02), 1.1, -Ln / 2), (sx * (w / 2 - 0.02), rise + 1.1, Ln / 2)])
        # cables slung across the well and down its corners
        decay.hang(G, (-1.9, 7.5, -2), (1.9, 8.2, 1.5), 1.6, 0.015); decay.hang(G, (-1.9, 5.0, 2.5), (1.9, 5.4, 0.5), 1.2, 0.012, '#7a3a1e')
        decay.hang(G, (1.9, 3.1, -2.8), (-1.9, 1.2, 2.0), 1.0, 0.012)
        for k in range(3): decay.cord(G, [(-1.7 + k * .05, 8.9, 2.9), (-1.6 + k * .06, 6, 2.85 - k * .03), (-1.65 + k * .05, 3, 2.9), (-1.6, -2, 2.85)], 0.012, ['#2a2a2a', '#8a3a1e', '#6a6a60'][k], wob=0.03, seed=k)
        put('ladder', 3.3, 0, 4.9, ry=0.4); put('bag', -3.5, 4, 4.4, ry=0.3); put('bag', -3.45, 4.17, 4.45, ry=0.5); put('jerry', 3.6, 4, 3.6, ry=1.2)
        put('toolbox', 0.4, 0, 5.3, ry=0.2)
        with G.at(-3.3, 6, -5.0): decay.crumple(G, 1.2, 0.9, 0.2, seed=3)
    lods(G, ruin)
    catroom(G, L)


def catroom(G, L):
    """The doorway the cat crosses and the shallow lobby behind it."""
    G.flat('hotel_floor', -0.8, -5.8, 0.8, -5.6, 2.0); G.flat('hcarpet', -0.8, -5.9, 0.8, -5.8, 2.0)
    G.bx('hstone2', 0, 1.99, -5.8, 1.6, 0.03, 0.14, r=0.008)
    G.flat('concrete_worn', -2.6, -8.3, 2.6, -7.55, 2.006, 0.8, sub=0.6)   # bare boards along the far wall
    CR = R_(L, 'catroom')
    for s in (-1, 1): G.ext('hpale', s * 0.8, 2, -5.9, s * 0.79, 4.6, -5.6, skip='tb')
    def build(hi):
        with G.at(0, 2, -5.6): architrave(G, 'hpale', 1.6, 2.6, wd=0.2, dp=0.06)
        with G.at(0, 2, -5.9, ry=pi): architrave(G, 'hotel_join', 1.6, 2.6)
        for S in sides(CR):
            with S.frame(G):
                run(G, 'hjoin3', [(0.03, 0), (0.03, 0.2), (0, 0.24)], 0, S.L)
                wall(G, 'hotel_join', 0, S.L, 0.24, 0.62, 0.01, sub=0.6)
                run(G, 'hotel_join', [(o * 1.8, u * 1.6) for o, u in arch.RAIL], 0, S.L, 0.64)
                run(G, 'htrim3', [(o * 1.6, u * 1.6) for o, u in CROWN], 0, S.L, S.h)
                n = max(1, round(S.L / 0.95)); pw = S.L / n
                for i in range(n):
                    x = pw * (i + .5); panel(G, 'hpale', x, 0.3, pw - 0.22, 0.26, 0.01)
                    panel(G, 'htrim3', x, 0.8, pw - 0.22, 1.9, 0.0, b=0.05, dp=0.03)
        with onwall(G, CR, 'n', 0.2, 2.9): decay.peel(G, 0.4, 0.8, seed=2)
        with G.at(-0.25, 2, -8.15): column(G, 3.4, 0.2)
        with G.at(-1.05, 2.0, -8.05, ry=0.25), G.at(rx=-0.1): put('frame', h=1.6)
        with G.at(-2.0, 2, -7.2, ry=0.6): decay.sheet(G, 0.9, 1.0, 0.8, seed=2)
        with G.at(0.85, 2, -7.9): tangle(G, 0.75, 0.36, 0.55, '#5e5848', 0.026, 14, 3)
        with G.at(1.5, 2, -7.95): decay.heap(G, 1.0, 0.22, 0.6, n=30, laths=4, seed=5)
        with G.at(0.3, 2, -8.05): decay.crumple(G, 0.5, 0.35, 0.08, '#6a6454', seed=4)
        for i in range(3):
            with G.at(2.0 + i * 0.14, 2, -7.95, rx=-0.22, rz=G.r(-.1, .1)): G.bx('planks', 0, 0, 0, 0.16, 1.6 + i * 0.2, 0.03, G.r(.6, .9))
        put('bag', 1.75, 2, -7.3, ry=0.4); paintcan(G, -1.5, 2, -7.5)
        for i in range(G.q(16, 6)):
            x, z = G.r(-1.4, 1.4), G.r(-7.9, -7.2)
            with G.at(x, 2.01, z, ry=G.r(0, 6)): decay.lump(G, 'rubble', G.r(.015, .04), G.r(.5, .8), 0.5, i)
        # Foreground right: a stand hung with cables and a tangle of extension leads.
        with G.at(1.12, 2, -5.0, ry=-0.35): rack(G, 0.55, 2.2, 0.45)
        with G.at(0.66, 2, -5.35): decay.coil(G, 0.2, 5, '#a8441c', 0.011, 1, [(-0.1, 0.015, -0.3), (-0.15, 0.015, -0.6), (0.3, 0.015, -0.9)])
        with G.at(0.74, 2.01, -5.15): decay.coil(G, 0.17, 4, '#7a7468', 0.01, 2, [(-0.3, 0.015, -0.2), (-0.3, 0.015, -0.8)])
        with G.at(0.6, 2.02, -5.2): decay.coil(G, 0.13, 3, '#a8441c', 0.011, 3)
        # Foreground left: a dark case and boards leaning on the wall.
        put('case', -1.1, 2, -5.2, ry=0.9, sc=1.1)
        for i in range(4):
            with G.at(-1.5 - i * 0.16, 2, -5.25 - i * 0.02, rx=-0.18, rz=G.r(-.06, .06)): G.bx('planks', 0, 0, 0, 0.14, 1.9, 0.03, G.r(.4, .6))
    lods(G, build)


@dress('stairs')
def dress_stairs(C):
    G = C.G; W = R_(C.L, 'well')
    for S in sides(W):
        with S.frame(G):
            for lvl in (0, 4, 8):
                base = lvl + 16 + (2 if S.side == 'n' else 0)
                for a, b in S.spans(base + 1.2, base + 3.3):
                    for i in range(int((b - a) / 2.2)):
                        w = C.r(0.9, 1.5); kind = C.pick(['crack', 'crack2', 'leak', 'peel', 'spall', 'stain'])
                        mark(C, kind, C.r(a + w / 2, max(a + w / 2, b - w / 2)), base + (2.6 if kind == 'leak' else C.r(1.9, 2.5)), w, w, 0.015 if S.side in 'ns' else 0.01, layer=1 + i % 2)
                if S.side in 'ew':   # capitals and bases on the pilasters
                    for c in np.arange(0.3, S.L, 2.65):
                        G.box('plaster_dirty', c, base + 3.45, 0.09, 0.52, 0.14, 0.18, skip='n'); G.box('plaster_dirty', c, base + 3.59, 0.11, 0.6, 0.08, 0.22, skip='n')
                        G.box('plaster_dirty', c, base + 1.0, 0.07, 0.26, 2.3, 0.13, 0.85, skip='n')
    for y, z0, z1 in ((0, 3, 5.6), (2, -5.6, -3), (4, 3, 5.6), (6, -5.6, -3), (8, 3, 5.6)):
        for i in range(4): floor_mark(C, C.pick(['dust', 'crack', 'stain', 'scuff']), C.r(-3.3, 3.3), y, C.r(z0 + .6, z1 - .6), C.r(0.9, 1.5), layer=1 + i % 2)
        wz = z1 - 0.3 if z0 > 0 else z0 + 0.3
        scatter(C, -3.8, wz - 0.15, 3.8, wz + 0.15, 10, [chips, chips, slat, paper], y=y, clear=0.7)
        for x in (-3.6, 3.6):
            p = (x, y, wz)
            if C.free(p, 0.3, 0.8) and y in (8,):
                with C.layer(1), G.at(x, y, wz, ry=pi if z0 > 0 else 0): C.pick([paintcans, bucket, sack, leaning])(C)
        # moulded fascia on the landing edge
        ez = z0 if z0 > 0 else z1; sg = 1 if z0 > 0 else -1
        G.ext('hstone2', -1.8, y - 0.42, ez - 0.02, 1.8, y - 0.35, ez + sg * 0.12, bev=0.015)
    # Brass stair rods on the runners.
    for s in C.L['stairs']:
        if s.get('lod'): continue
        (x, y, z), (w, rise, L) = s['p'], s['s']; n = max(2, round(rise / 0.17)); dz, dy = L / n, rise / n
        with G.at(x, y, z, ry=s['r']), C.layer(1):
            for i in range(1, n): G.rod('brass', (-w / 2 + 0.42, i * dy + 0.02, -L / 2 + i * dz - 0.05), (w / 2 - 0.42, i * dy + 0.02, -L / 2 + i * dz - 0.05), 0.008, n=4)
    cat = R_(C.L, 'catroom')
    room_marks(C, cat, ['crack', 'peel', 'stain'], ['dust'], ['stain'], 2.4, z=0.006, band=(0.8, 2.9), fz=0.004)


# ================================================================ eighth
@setdef('eighth', dist=1.8, gain=0.2, amb=(0.26, 0.28, 0.25), grime=0.22, rays=10)
def eighth(G, L, D):
    G.near = lambda p, size: p[0] < 1.7   # the rooms east of the corridor are glimpsed only
    stock(G, 'eighth_props', {'chand', 'fallen', 'chair', 'chest', 'bag', 'ladder', 'case', 'frame'})
    common(G, L)
    for R in L['rooms']:
        x0, z0, x1, z1 = R['b']; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        if R['style'] == 'grand' and x1 - x0 > 5:
            G.lathe('plaster_dirty', cx, 3.6, cz, [(0, -.08), (.3, -.06), (.5, -.02), (.6, 0)], n=16, cap=False)
            if R['id'] in ('roomB', 'roomC'):
                with G.at(cx, 3.55, cz, rz=0.12 if R['id'] == 'roomC' else 0): put('chand', sc=1.1, inst=True)
                continue
            if R['id'] == 'roomA': continue
            G.rod('brass', (cx, 3.55, cz), (cx, 3.0, cz), 0.015); G.torus('brass', cx, 3.0, cz, 0.4, 0.02)
            for i in range(6): a = i * pi / 3; G.cyl('dimlamp' if i % 2 else 'porcelain', cx + .4 * math.cos(a), 3.0, cz + .4 * math.sin(a), 0.025, 0.12, n=6); G.rod('brass', (cx, 3.1, cz), (cx + .4 * math.cos(a), 3.0, cz + .4 * math.sin(a)), 0.01, n=4)
    def ruin(hi):
        A = R_(L, 'roomA')
        # Room A, where the crew gather: heavy drapes left hanging, a fallen chandelier and abandoned luggage.
        with onwall(G, A, 's', -7.4):
            drape(G, -0.5, 3.25, 1.15, '#5e5a50', 3); drape(G, 0.55, 3.25, 1.1, '#5e5a50', 7, drop=0.9)
            G.rod('brass', (-1.3, 3.28, 0.16), (1.3, 3.28, 0.16), 0.02)
        with G.at(-6.0, 0.6, 11.3, rx=1.3, ry=0.5): put('fallen', sc=1.5)
        with G.at(-6.0, 0, 11.4): decay.heap(G, 1.5, 0.35, 1.0, n=30, laths=4, seed=30)
        # Raised fields and pilasters on the wall behind them.
        S = Side(A, 's')
        with S.frame(G):
            n = round(S.L / 1.3); pw = S.L / n
            for i in range(n):
                c = pw * (i + .5)
                G.bx('panel_old', c, 1.3, 0.01, pw - 0.5, 1.6, 0.03, 0.9, r=0.012, skip='n'); panel(G, 'panel_old', c, 1.22, pw - 0.36, 1.76, 0.0, 1.0, b=0.05, dp=0.03)
                if i: G.bx('panel_old', c - pw / 2, 1.05, 0.03, 0.14, 2.2, 0.06, 0.85, r=0.01, skip='n'); G.bx('panel_old', c - pw / 2, 3.05, 0.05, 0.22, 0.12, 0.1, r=0.01, skip='n')
        with G.at(-4.6, 0, 4.5): decay.heap(G, 1.3, 0.4, 0.8, n=40, laths=5, seed=31)
        with onwall(G, A, 'n', -4.6, 2.2, 0.035): decay.torn(G, 0.9, 1.0, lip='htrim3', seed=32)
        with onwall(G, A, 's', -3.6, 2.3, 0.035): decay.torn(G, 1.1, 0.8, lip='htrim3', seed=33)
        put('case', -7.2, 0, 4.4, ry=0.2); put('case', -7.3, 0.12, 5.0, ry=0.6, rx=-pi / 2)
        put('chest', -2.1, 0, 11.4, ry=-1.4)
        with onwall(G, R_(L, 'roomB'), 'w', 1.5, 2.2, 0.035): decay.torn(G, 1.2, 1.0, lip='htrim3', seed=34)
        with onwall(G, R_(L, 'roomC'), 'n', -8.2, 2.2, 0.035): decay.torn(G, 1.0, 1.1, lip='htrim3', seed=35)
        with onwall(G, R_(L, 'corr'), 'e', -3, 2.0, 0.035): decay.torn(G, 1.0, 0.9, lip='htrim3', seed=36)
        put('ladder', -9.0, 0, -9.0, ry=0.3)
        put('bag', -4.4, 0, -15.5, ry=1.5); put('bag', -4.4, 0.17, -15.5, ry=1.7)
        with G.at(-6.6, 0, -9.6, ry=0.3), G.at(rx=-0.15): put('frame', h=1.2)
        for x, z in ((-7, 6), (-7.5, -14), (-4, -4)):
            with G.at(x, 0, z): decay.heap(G, 1.1, 0.12, 0.9, n=24, laths=3, seed=int(-x * 7))
    lods(G, ruin)
    for R in L['rooms']:
        if R['id'].startswith('corr'):
            for z in np.arange(R['b'][1] + 2, R['b'][3], 5): dome(G, 0, 3.6, z, 0.2, 'dimlamp')
    B = R_(L, 'bath')
    with G.at(-10.8, 0, -9.85, ry=pi): toilet(G, 0, 0)
    with onwall(G, B, 'w', -10.4, 1.3): P_mirror(G)
    with onwall(G, B, 's', -12.5, 1.2):
        with G.at(0, 0, 0.05, rx=pi / 2): G.torus('brass', 0, 0, 0, 0.1, 0.01)
    dome(G, -12, 3.2, -12, 0.15, 'tube')
    for rid, sd, a, k in (('roomB', 's', -3.5, 4), ('roomC', 'n', -6, 5), ('roomD', 's', 5, 1), ('roomE', 'n', 6, 6), ('corr', 'e', 8, 3), ('corr', 'w', -9, 2)):
        with onwall(G, R_(L, rid), sd, a, 1.5, 0.05):
            with G.at(rz=G.r(-.08, .08)): P['frame'](G, 0.9, 1.1, 0.04, {'art': k})
    with G.at(-8.9, 0, -0.3, ry=pi / 2):
        G.box('wood_dark', 0, 0, 0, 0.5, 1.0, 0.4, bev=0.01); G.box('hide', 0, 1.0, 0, 0.4, 0.06, 0.3, '#5a1e1a'); G.box('paper', 0, 1.06, 0, 0.36, 0.01, 0.26)
    with onwall(G, R_(L, 'corr'), 's', 0):
        with G.at(-0.8, 0, 0.05): doorleaf(G, 'wood_dark', 1.6, 2.6)
    for (x, z) in ((-3, 2.8), (7.5, -2), (-8.5, -9), (3, 8), (-4.5, -10.5)):
        with G.at(x, 0, z): P['rubble'](G, 1.2, 0.25, 1.0, {})
    for (x, z, r) in ((8.6, -3, -1.57), (-9.3, -5.2, 1.57), (4, 0.3, 0)):
        with G.at(x, 0, z, ry=r): P['radiator'](G, 1.2, 0.8, 0.22, {})
    for (x, z) in ((-5.6, 8), (-5.6, -1.5), (-5.6, -11.5), (5.3, 4.5), (5.3, -6)):
        with G.at(x, 0.004, z, ry=G.r(-.1, .1), sc=(1.1, 1, 1.1)): P['rug'](G, 4, 0, 3.2, {'old': 1})
    for i in range(26):  # fallen planks and plaster
        x, z = G.r(-9.3, 8.7), G.r(-15.5, 11.5)
        if abs(x) < 1.8 or (x > 0 and (z > 8.8 or z < -11.8)): continue
        with G.at(x, 0.02, z, ry=G.r(0, 3), rz=G.r(-.05, .05)): G.box('timber' if i % 2 else 'plaster_dirty', 0, 0, 0, G.r(.4, 1.4) if i % 2 else G.r(.2, .5), 0.03, 0.1 if i % 2 else G.r(.2, .4))
    for k, (x, z) in enumerate(((-7, 6), (-4, -4), (6, 6), (-7.5, -14))):  # holes in the ceiling with hanging lath
        with G.at(x, 3.6, z, rx=pi / 2), G.tier('hi'): decay.torn(G, 1.3, 1.1, back='void', lip='plaster_dirty', seed=40 + k, depth=0.04, studs=False, strips=10)
        with G.tier('lo'): G.flat('void', x - .6, z - .5, x + .6, z + .5, 3.59, down=True)
        for i in range(6): decay.lath(G, (x - .6 + i * .22, 3.58, z - .5), (x - .6 + i * .22 + G.r(-.1, .1), 3.58 - G.r(0, .5), z + G.r(-.1, .5)))


@dress('eighth')
def dress_eighth(C):
    G = C.G
    for R in C.L['rooms']:
        if R['style'] == 'grand':
            room_marks(C, R, ['crack', 'crack2', 'leak', 'peel', 'stain', 'spall'], ['dust', 'stain', 'soot'], ['stain', 'crack2', 'soot'], 3.4 if R['id'].startswith('room') else 5, z=0.008, band=(1.15, 3.1), fz=0.02)
            if R['id'].startswith('room'):
                along(C, R, [paintcans, bucket, leaning, sack, cardboard, coil, brickbit, chips], every=3.2, depth=0.3, r=0.35, clear=1.1)
                x0, z0, x1, z1 = R['b']; scatter(C, x0 + .3, z0 + .3, x1 - .3, z1 - .3, 16, [chips, slat, paper, wad], y=0.018, clear=0.6)
                # beamed border on the ceiling
                for (a, b, c, d) in ((x0 + .8, z0 + .8, x1 - .8, z0 + .95), (x0 + .8, z1 - .95, x1 - .8, z1 - .8), (x0 + .8, z0 + .8, x0 + .95, z1 - .8), (x1 - .95, z0 + .8, x1 - .8, z1 - .8)):
                    G.ext('plaster_dirty', a, 3.48, b, c, 3.6, d, skip='t')
                # torn strips of wallpaper hanging off
                for S in walls_of(C, R):
                    with S.frame(G):
                        for a, b in S.spans(1, 3):
                            if b - a > 2 and C.r() < 0.6:
                                x = C.r(a + .5, b - .5); L = C.r(0.5, 1.0)
                                with C.layer(1), G.at(x, 3.0, 0.035): decay.peel(G, 0.4, L, seed=int(x * 10))
            else:
                scatter(C, -1.3, R['b'][1], 1.3, R['b'][3], 14, [chips, paper, slat], clear=0.6)
                for z in np.arange(R['b'][1] + 4.5, R['b'][3], 5): G.ext('plaster_dirty', -1.4, 3.4, z, 1.4, 3.6, z + 0.25, skip='tew')
        else: room_marks(C, R, ['leak', 'rust', 'crack', 'damp', 'moss'], ['stain', 'dust'], ['stain', 'moss'], 2.0, z=0.025)
    # Chipped brick edges around the bricked-up windows and loose bricks on the sills.
    for R in C.L['rooms']:
        for S in sides(R):
            for g in S.gaps:
                if not g.get('bricked'): continue
                with S.frame(G), G.at(g['c'], 0, 0):
                    for i in range(9):
                        s = C.pick((-1, 1)); G.box('brick', s * (g['w'] / 2 - 0.06), C.r(g['sill'], g['h'] - 0.1), -0.12, 0.14, 0.065, 0.1, C.r(.7, 1))
                    mark(C, 'dust', 0, g['sill'] + 0.4, 2.0, 0.8, -0.15)
                    for i in range(4):
                        with G.at(C.r(-1, 1), g['sill'] + 0.01, 0.0, ry=C.r(-.5, .5)): G.box('brick', 0, 0, 0, 0.2, 0.065, 0.1)
    B = R_(C.L, 'bath')
    G.tube('rust', [(-13.9, 3.0, -14.4), (-13.9, 3.0, -9.6)], 0.04, n=8); G.cyl('rust', -13.9, 0, -9.65, 0.04, 3.0, n=8)
    with on(C, B, 's', -11.8): vent(C, 0, 2.6, 0.5, 0.3)


# ================================================================ movable props (kit-hotel.glb)
@kitdef('hotel')
def kit(G):
    N = G.node
    with N('k_drape'):  # one half, hanging from its outer edge at x=0 toward +x
        def f(u, v):
            ph = u * 9 * math.tau + 1.2 * np.sin(u * 8)
            return u * 1.5, v * 3.3 + 0.02 * np.sin(ph) * (1 - v), (np.sin(ph) + 0.4 * np.sin(ph * 2.3)) * 0.06 * (1.2 - 0.5 * v)
        G.surf('curtain', f, 54, 6, lambda u, v: np.array(hexc('#6e5a48')) * (0.7 + 0.3 * v)[..., None], uv=(1.5, 3.3))
    with N('k_coats'):
        for i in range(4):
            with G.at(i * 0.08 - 0.1, i * 0.035, (i % 2) * 0.1 - 0.05, ry=i * 0.9): decay.crumple(G, 1.3 - i * 0.1, 0.85, 0.16, ['#1a1a1c', '#2a2a22', '#141416', '#3a3a30'][i], seed=i + 1, m='leather2')
        # a sleeve trailing off the heap
        G.sweep('leather2', circle(0.06, 10, 0.025), spline([(0.2, 0.12, 0.1), (0.5, 0.06, 0.3), (0.75, 0.03, 0.35)], 6), '#1a1a1c')
    with N('k_wallhole'):
        with G.at(0, 0.62, 0): decay.torn(G, 1.1, 1.3, back='void', lip='rubble', seed=7, depth=0.06, studs=False, strips=12)
        with G.at(0, 0, 0.4): decay.heap(G, 1.4, 0.12, 0.7, n=40, laths=5, seed=9)
    with N('k_rotary'): phone(G, True)
    with N('k_handset'): handset(G)
    with N('k_phonetable'):
        G.rbox('wood_worn', 0, 0.73, 0, 0.9, 0.05, 0.6, r=0.012); G.box('wood_dark', 0, 0.62, 0, 0.8, 0.11, 0.5); legs(G, 'wood_dark', 0.9, 0.6, 0.73, 0.03, 0.07, turned=True)
        G.box('wood_dark', 0, 0.16, 0, 0.8, 0.025, 0.5)
    with N('k_poster'):
        # creased where it was folded
        G.surf(decal('pinup'), lambda u, v: ((u - .5) * 0.7, v, 0.01 + 0.012 * np.abs((u * 2) % 1 - 0.5) + 0.01 * np.abs((v * 3) % 1 - 0.5)), 8, 12, uv=(1, 1))
    with N('k_brickfill'): G.box('brick', 0, 0, 0, 2.6, 3.0, 0.1)
    with N('k_guncase'):
        G.rbox('satin', 0, 0, 0, 1.1, 0.16, 0.5, '#2a2c2a', r=0.02); G.box('cloth', 0, 0.16, 0, 1.0, 0.005, 0.42, '#3a3a3a')
        for s in (-1, 1):
            G.rbox('chrome', s * .3, 0.1, 0.252, 0.06, 0.05, 0.02, r=0.005)
            for t in (-1, 1): G.rbox('iron', s * 0.53, -0.002, t * 0.23, 0.06, 0.05, 0.06, r=0.01)
        G.tube('rubber', fillet([(-0.08, 0.08, 0.25), (-0.08, 0.08, 0.29), (0.08, 0.08, 0.29), (0.08, 0.08, 0.25)], 0.02), 0.012, n=8)
    with N('k_guncaselid'):
        G.rbox('satin', 0, 0, 0.25, 1.1, 0.1, 0.5, '#2a2c2a', r=0.02); G.box('cloth', 0, -0.004, 0.25, 1.0, 0.005, 0.42, '#3a3a3a')
        for x in (-0.35, 0, 0.35): G.rbox('satin', x, 0.098, 0.25, 0.04, 0.012, 0.4, '#2a2c2a', r=0.005)
    with N('k_guns'):
        for s in (-1, 1):
            with G.at(0, 0.2, s * 0.1, rx=pi / 2):
                G.rbox('iron', 0, -0.03, 0, 0.42, 0.07, 0.05, r=0.008); G.rod('iron', (0.2, 0.01, 0), (0.42, 0.01, 0), 0.014, n=10); G.rod('iron', (0.2, 0.01, 0), (0.3, 0.01, 0), 0.024, n=10)
                G.rbox('wood_dark', -0.32, -0.05, 0, 0.24, 0.08, 0.04, r=0.012); G.rbox('wood_dark', -0.1, -0.13, 0, 0.04, 0.1, 0.035, r=0.01)
                with G.at(0.06, -0.1, -0.025, rx=pi / 2): G.cyl('blackp', 0, 0, 0, 0.09, 0.05, n=20)
