"""The Lafayette: stairwell, eighth floor and the props hosted in room 1313."""
import math, random
from contextlib import contextmanager
import numpy as np
import mats, arch, detail, craft, scans
from mats import M, E, decal
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, balustrade, curtain, CROWN
from props import P, item, pi, books, jar, mug, glassware, legs, crt, TOYS, bottle, stack
from props2 import car, toilet, bin_, wheel
from sets import setdef, dress, kitdef, common, R_, onwall, tag, sign, skyline, facade_windows, fire_escape, P_mirror, handset, phone
from detail import mark, floor_mark, ceil_mark, walls_of, room_marks, along, scatter, seeded, paper, wad, can, cup, lying_bottle, chips, slat, brickbit, cardboard, flatcard, bucket, paintcans, leaning, sack, coil, bookpile, shoes, basket, toy, doormat, newspapers, bagsmall, bottles, milkcrate, valve, toolbox, tyre, outlet, vent, conduit, cable, cornice, roofplant, awning, on


# ================================================================ stairs
@setdef('stairs', dist=2.5, gain=0.05, amb=(0.5, 0.5, 0.45), grime=0.15, rays=10)
def stairs(G, L, D):
    common(G, L)
    for s in L['slabs']:
        x0, y0, z0, x1, y1, z1 = s['b']; near = -1 < y1 < 9
        G.flat('checker', x0, z0, x1, z1, y1, sub=0.6 if near else 2); G.flat('plaster_dirty', x0, z0, x1, z1, y0, down=True, sub=1.5)
        ez = z0 if z0 > 0 else z1
        G.ext('satin', -1.8, y0 - 0.05, ez - 0.05, 1.8, y1 + 0.08, ez + 0.05, '#cfc6b0')
        balustrade(G, (-1.88, y1 + 0.08, ez), (1.88, y1 + 0.08, ez), 0.9, not near)
    W = R_(L, 'well')
    for S in sides(W):
        with S.frame(G):
            for lvl in range(-12, 12, 4):
                base = lvl + 16 + (0 if S.side != 'n' else 2)
                if S.side in 'ns':
                    for a, b in S.spans(base, base + 1.2):
                        G.ext('panel_old', a, base, 0, b, base + 1.1, 0.03, skip='n'); run(G, 'wood_dark', arch.RAIL, a, b, base + 1.1)
                    run(G, 'plaster_dirty', [(o * 1.6, u * 1.6) for o, u in CROWN], 0, S.L, base + 3.7)
                    for c in (1.2, S.L - 1.2):
                        if any(abs(c - g['c']) < 1.6 and abs(g['sill'] - base) < 1 for g in S.gaps): continue
                        # blind arch
                        G.ext('plaster_dirty', c - .6, base + 1.3, 0, c + .6, base + 2.6, 0.01, skip='n')
                        G.tube('marble', [(c + .65 * math.cos(t), base + 2.6 + .65 * math.sin(t), 0.03) for t in np.linspace(0, pi, 10)], 0.05, n=5)
                        for s in (-1, 1): G.box('marble', c + s * .65, base + 1.3, 0.03, 0.1, 1.3, 0.06)
                else:
                    for c in np.arange(0.3, S.L, 2.65): G.box('plaster_dirty', c, base, 0.06, 0.4, 4, 0.12, skip='ntb')
                    run(G, 'plaster_dirty', [(o * 1.4, u * 1.4) for o, u in CROWN], 0, S.L, base + 3.9)
    # skylight
    G.flat('sky', -4, -5.6, 4, 5.6, 14.5, down=True)
    for i in range(9): G.box('iron', -4 + i, 13.9, 0, 0.08, 0.12, 11.2)
    for j in range(12): G.box('iron', 0, 13.9, -5.5 + j, 8, 0.12, 0.08)
    for (x, y, z) in ((-3, 2.2, 5.55), (3, 6.2, 5.55), (-2.6, 4.2, -5.55), (3, 4.2, -5.55)):
        with G.at(x, y, z, ry=pi if z > 0 else 0): P['sconce'](G, .2, .35, .15, {})
    with G.at(0, 6, -5.6):
        with G.at(-0.8, 0, 0.05): doorleaf(G, 'wood_dark', 1.6, 2.6)
        casing(G, 'marble', 1.6, 2.6, 0, 0.16, 0.06)
    with G.at(1.5, 4, 9, ry=pi):
        with G.at(-0.6, 0, 0.05): doorleaf(G, 'wood_dark', 1.2, 2.4)
    # The cat's doorway: a worn sill over the seam, a work lamp stand and a heap of fallen plaster.
    G.flat('checker', -0.8, -5.8, 0.8, -5.6, 2.0); G.flat('carpet_pat', -0.8, -5.9, 0.8, -5.8, 2.0); G.ext('brass', -0.8, 1.99, -5.82, 0.8, 2.008, -5.78, 0.6)
    with G.at(0.95, 2, -5.25):
        G.rod('iron', (0, 0, 0), (0, 2.6, 0), 0.02, n=6); G.rod('iron', (0.25, 0, -0.1), (0.25, 2.6, -0.1), 0.02, n=6)
        for y in (0.5, 1.1, 1.7): G.rod('iron', (0, y, 0), (0.25, y + 0.3, -0.1), 0.012, n=5)
        for k in range(5):
            c = ['#b8401e', '#c8a060', '#2a2a2a', '#b8401e', '#8a8a70'][k]; o = k * 0.035
            G.tube('satin', [(o, 2.6, 0.03), (o + 0.05, 1.6, 0.08), (o - 0.04, 0.8, 0.1 + k * .02), (o - 0.1, 0.15, 0.2 + k * .05), (o - 0.25 + k * .08, 0.02, 0.45), (o + 0.1, 0.02, 0.7 - k * .05)], 0.012, c, n=5)
    # Behind the cat: a shallow lobby with a dado, a column, a gilt frame left leaning and fallen plaster.
    CR = R_(L, 'catroom')
    for S in sides(CR):
        with S.frame(G):
            run(G, 'panel_old', [(0.03, 0), (0.03, 0.2), (0, 0.24)], 0, S.L)
            wall(G, 'paint', 0, S.L, 0.24, 0.95, 0.01, '#6a6a58', sub=0.6)
            run(G, 'plaster_dirty', [(o * 1.6, u * 1.6) for o, u in arch.RAIL], 0, S.L, 0.97)
            run(G, 'plaster_dirty', [(o * 1.6, u * 1.6) for o, u in CROWN], 0, S.L, S.h)
            for x in np.arange(0.5, S.L - 0.3, 0.9):
                for sx in (-1, 1): G.box('plaster_dirty', x + sx * 0.33, 0.36, 0.02, 0.04, 0.48, 0.025)
                for yy in (0.36, 0.8): G.box('plaster_dirty', x, yy, 0.02, 0.7, 0.04, 0.025)
    with G.at(-0.35, 2, -8.12):
        G.box('plaster_dirty', 0, 0, 0, 0.56, 0.5, 0.4, bev=0.015); G.box('plaster_dirty', 0, 0.5, 0, 0.5, 0.06, 0.4, bev=0.01)
        G.lathe('plaster_dirty', 0, 0.56, 0, [(0.24, 0), (0.24, 0.06), (0.2, 0.1), (0.22, 0.14), (0.19, 0.2), (0.17, 2.4), (0.24, 2.6), (0.26, 2.84)], '#c8c0a8', n=18)
    with G.at(-1.15, 2.0, -7.95, ry=0.25), G.at(rx=-0.14):
        P['giltmirror'](G, 0.85, 1.35, 0.08, {})
        G.panel(decal('art3'), 0, 0.675, 0.02, 0.72, 1.22)
    with G.at(-1.9, 2, -7.3, ry=0.6): P['sheeted'](G, 0.9, 1.0, 0.8, {})
    with G.at(1.0, 2, -7.75):
        for i in range(60):
            a, q = G.r(0, 6.28), G.r() ** 0.8; x, z = math.cos(a) * q * 0.8, math.sin(a) * q * 0.4; y = (1 - q) ** 1.5 * 0.45
            with G.at(x, y, z, ry=G.r(0, 3), rx=G.r(-.5, .5), rz=G.r(-.5, .5)):
                if i % 9 == 0: G.box('timber', 0, 0, 0, G.r(.5, 1.0), 0.025, 0.07)
                elif i % 6 == 0: G.box('brick', 0, 0, 0, 0.21, 0.07, 0.1, '#a09080')
                else: s = G.r(.06, .2); G.prism('rubble', [(0, 0), (s, 0.02), (s * .8, s * .7), (s * .2, s * .9)], 0, G.r(.02, .06), G.pick(['#b0a890', '#8a8070', '#c0b8a0']))
        G.rock('rubble', 0, -0.05, 0, 0.5, '#7a7060', sy=0.5)
    for i in range(3):
        with G.at(1.9 + i * 0.12, 2, -7.9, rx=-0.25, rz=G.r(-.1, .1)): G.box('planks', 0, 0, 0, 0.16, 1.6 + i * 0.2, 0.03, G.r(.6, .9))
    with G.at(0.45, 2, -7.6): G.lathe('satin', 0, 0, 0, [(.12, 0), (.15, .3), (.155, .31), (.14, .31), (.13, .2)], '#a8a498', n=12)
    with G.at(-0.9, 2, -7.45): G.cyl('metal', 0, 0, 0, 0.085, 0.19, '#a8a8a0', n=10); G.cyl('metal', 0.2, 0, -0.05, 0.085, 0.19, '#8a7a60', n=10)
    for i in range(16):
        x, z = G.r(-1.3, 1.3), G.pick([G.r(-7.7, -7.1), G.r(-6.35, -6.0)])
        G.rock('rubble', x, 2, z, G.r(.02, .05), G.pick(['#b0a890', '#8a8070']), sy=0.5)
    # A drop cloth bunched in the near corner and more cable across the threshold.
    G.sheet('cloth2', lambda u, v: (0.55 + u * 0.9, 2.01 + 0.12 * math.sin(pi * u) * math.sin(pi * v) * (0.6 + 0.4 * math.sin(u * 13 + v * 7)), -6.0 - v * 0.4), 12, 6, '#6e6858', uv=(0.9, 0.4))
    # Cable coiled on the tiles in front of the right jamb, and more hanging beside it.
    for k, c in enumerate(['#b8401e', '#c8a060', '#2a2a2a']):
        G.tube('satin', [(0.72 + k * 0.05 + math.cos(t) * (0.2 - k * 0.03), 2.015 + t * 0.004 + k * 0.01, -5.35 + math.sin(t) * (0.16 - k * 0.02)) for t in np.linspace(0, 3.5 * pi, 26)], 0.012, c, n=5)
        G.tube('satin', [(0.9 + k * 0.04, 3.6, -5.45), (0.84 + k * 0.05, 3.0, -5.42), (0.8 + k * 0.06, 2.5, -5.4 + k * 0.03), (0.78 + k * 0.05, 2.1, -5.36), (0.85, 2.02, -5.3)], 0.012, c, n=5)
    for k, c in enumerate(['#b8401e', '#c8a060']):
        G.tube('satin', [(1.0 + k * .1, 2.02, -5.2), (0.7 + k * .08, 2.03, -5.5), (0.62 + k * .1, 2.03, -5.8), (0.75 + k * .1, 2.02, -6.1), (1.3, 2.02, -6.3 - k * .05), (1.8, 2.02, -7.0)], 0.013, c, n=5)
    with G.at(-1.25, 2, -5.3, ry=0.3):  # a dark crate in the foreground
        G.box('timber', 0, 0, 0, 0.6, 0.5, 0.45, '#6a5a48', bev=0.01)
        for y in (0.05, 0.4): G.box('wood_dark', 0, y, 0, 0.62, 0.06, 0.47)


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
            if C.free(p, 0.3, 0.8) and not (y == 2 and x > 0):
                with C.layer(1), G.at(x, y, wz, ry=pi if z0 > 0 else 0): C.pick([paintcans, bucket, sack, leaning])(C)
        # moulded fascia on the landing edge
        ez = z0 if z0 > 0 else z1; sg = 1 if z0 > 0 else -1
        G.ext('satin', -1.8, y - 0.42, ez - 0.02, 1.8, y - 0.35, ez + sg * 0.12, '#cfc6b0', bev=0.015)
    # Brass stair rods on the runners.
    for s in C.L['stairs']:
        if s.get('lod'): continue
        (x, y, z), (w, rise, L) = s['p'], s['s']; n = max(2, round(rise / 0.17)); dz, dy = L / n, rise / n
        with G.at(x, y, z, ry=s['r']), C.layer(1):
            for i in range(1, n): G.rod('brass', (-w / 2 + 0.42, i * dy + 0.02, -L / 2 + i * dz - 0.05), (w / 2 - 0.42, i * dy + 0.02, -L / 2 + i * dz - 0.05), 0.008, n=4)
    cat = R_(C.L, 'catroom')
    room_marks(C, cat, ['crack', 'peel', 'stain'], ['dust'], ['stain'], 1.8, z=0.008, band=(1.1, 2.9), fz=0.004)


# ================================================================ eighth
@setdef('eighth', dist=1.8, gain=0.2, amb=(0.26, 0.28, 0.25), grime=0.22, rays=10)
def eighth(G, L, D):
    common(G, L)
    for R in L['rooms']:
        x0, z0, x1, z1 = R['b']; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        if R['style'] == 'grand' and x1 - x0 > 5:
            G.lathe('plaster_dirty', cx, 3.6, cz, [(0, -.08), (.3, -.06), (.5, -.02), (.6, 0)], n=16, cap=False)
            G.rod('brass', (cx, 3.55, cz), (cx, 3.0, cz), 0.015); G.torus('brass', cx, 3.0, cz, 0.4, 0.02)
            for i in range(6): a = i * pi / 3; G.cyl('dimlamp' if i % 2 else 'porcelain', cx + .4 * math.cos(a), 3.0, cz + .4 * math.sin(a), 0.025, 0.12, n=6); G.rod('brass', (cx, 3.1, cz), (cx + .4 * math.cos(a), 3.0, cz + .4 * math.sin(a)), 0.01, n=4)
        if R['id'].startswith('corr'):
            for z in np.arange(z0 + 2, z1, 5): dome(G, 0, 3.6, z, 0.2, 'dimlamp')
    B = R_(L, 'bath')
    with G.at(-10.8, 0, -9.85, ry=pi): toilet(G, 0, 0)
    with onwall(G, B, 'w', -10.4, 1.3): P_mirror(G)
    with onwall(G, B, 's', -12.5, 1.2):
        with G.at(0, 0, 0.05, rx=pi / 2): G.torus('brass', 0, 0, 0, 0.1, 0.01)
    dome(G, -12, 3.2, -12, 0.15, 'tube')
    for rid, sd, a, k in (('roomA', 's', -6, 2), ('roomB', 's', -3.5, 4), ('roomC', 'n', -6, 5), ('roomD', 's', 5, 1), ('roomE', 'n', 6, 6), ('corr', 'e', 8, 3), ('corr', 'w', -9, 2)):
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
    for (x, z) in ((-7, 6), (-4, -4), (6, 6), (-7.5, -14)):  # holes in the ceiling with hanging lath
        G.flat('void', x - .6, z - .5, x + .6, z + .5, 3.59, down=True)
        for i in range(6): G.rod('timber', (x - .6 + i * .22, 3.58, z - .5), (x - .6 + i * .22 + G.r(-.1, .1), 3.58 - G.r(0, .5), z + G.r(-.1, .5)), 0.015, n=4)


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
                                with C.layer(1): G.sheet('curtain', lambda u, v, x=x, L=L: (x + (u - .5) * 0.4, 3.0 - v * L, 0.04 + 0.25 * v * v + 0.02 * math.sin(u * 6)), 3, 5, '#8a7c64', uv=(0.4, L))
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
    for x, z in ((-7, 6), (-7.5, -14)):   # ragged plaster lips around the lit ceiling holes
        for i in range(14):
            a = i / 14 * math.tau
            with G.at(x + math.cos(a) * 0.68, 3.56, z + math.sin(a) * 0.58, ry=-a, rz=C.r(0.1, 0.6)): G.box('rubble', 0, -0.02, 0, C.r(.15, .3), 0.03, C.r(.15, .3), 0.8)


# ================================================================ movable props (kit.glb)
@kitdef('hotel')
def kit(G):
    N = G.node
    with N('k_drape'):  # one half, hanging from its outer edge at x=0 toward +x
        curtain(G, 0.75, 0, 3.3, 1.5, 0, '#6e5a48', 8, 0.06)
    with N('k_coats'):
        for i in range(4):
            ph = i * 1.7
            G.sheet('leather2', lambda u, v, ph=ph, i=i: ((u - .5) * 1.3 * math.cos(ph * .3) - (v - .5) * .8 * math.sin(ph * .3) + i * .05, 0.02 + i * 0.03 + 0.16 * math.sin(pi * u) * math.sin(pi * v) * (0.6 + 0.4 * math.sin(u * 13 + v * 7 + ph)) + 0.02 * math.sin(v * 20 + ph), (v - .5) * .8 + (u - .5) * .3 * math.sin(ph)), 18, 12, ['#1a1a1c', '#2a2a22', '#141416', '#3a3a30'][i])
    with N('k_wallhole'):
        pts = [(math.cos(a) * .55 * G.r(.8, 1.1), 0.6 + math.sin(a) * .65 * G.r(.85, 1.1)) for a in np.linspace(0, math.tau, 17)[:-1]]
        pts = [(x, max(0.02, y)) for x, y in pts]
        G.add('void', [(0, .6, .012)] + [(x, y, .012) for x, y in pts], [(0, 0, 1)] * 17, [(0, 0)] * 17, [(0, 1 + i, 1 + (i + 1) % 16) for i in range(16)])
        for i, (x, y) in enumerate(pts):
            G.rock('rubble', x, y - 0.05, 0.02, G.r(.06, .12))
            if i % 2: G.rod('timber', (x, y, 0.03), (x * .7, 0.6 + (y - .6) * .75, 0.03), 0.012, n=4)
        for i in range(25): G.rock('rubble', G.r(-.7, .7), 0, G.r(.05, .8), G.r(.03, .1))
    with N('k_rotary'): phone(G, True)
    with N('k_handset'): handset(G)
    with N('k_phonetable'):
        G.box('wood_worn', 0, 0.73, 0, 0.9, 0.05, 0.6, bev=0.01); G.box('wood_dark', 0, 0.62, 0, 0.8, 0.11, 0.5); legs(G, 'wood_dark', 0.9, 0.6, 0.73, 0.03, 0.07, turned=True)
    with N('k_poster'): G.panel(decal('pinup'), 0, 0.5, 0.01, 0.7, 1.0)
    with N('k_brickfill'): G.box('brick', 0, 0, 0, 2.6, 3.0, 0.1)
    with N('k_guncase'):
        G.box('satin', 0, 0, 0, 1.1, 0.16, 0.5, '#2a2c2a', bev=0.02); G.box('cloth', 0, 0.16, 0, 1.0, 0.005, 0.42, '#3a3a3a')
        for s in (-1, 1): G.box('chrome', s * .3, 0.1, 0.25, 0.06, 0.05, 0.02)
    with N('k_guncaselid'): G.box('satin', 0, 0, 0.25, 1.1, 0.1, 0.5, '#2a2c2a', bev=0.02)
    with N('k_guns'):
        for s in (-1, 1):
            with G.at(0, 0.2, s * 0.1): G.box('iron', 0, -0.03, 0, 0.8, 0.07, 0.06); G.rod('iron', (0.3, 0, 0), (0.48, 0, 0), 0.02); G.cyl('blackp', 0.05, -0.04, 0, 0.09, 0.08)
