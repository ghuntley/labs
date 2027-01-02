"""The back alley, the drive, the tenement and the streets, with the vehicles."""
import math, random
from contextlib import contextmanager
import numpy as np
import mats, arch, detail, craft, scans
from mats import M, E, decal
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, balustrade, curtain, CROWN
from props import P, item, pi, books, jar, mug, glassware, legs, crt, TOYS, bottle, stack
from props2 import car, toilet, bin_, wheel
from sets import setdef, dress, kitdef, common, R_, onwall, tag, sign, skyline, facade_windows, fire_escape, P_mirror
from detail import mark, floor_mark, ceil_mark, walls_of, room_marks, along, scatter, seeded, paper, wad, can, cup, lying_bottle, chips, slat, brickbit, cardboard, flatcard, bucket, paintcans, leaning, sack, coil, bookpile, shoes, basket, toy, doormat, newspapers, bagsmall, bottles, milkcrate, valve, toolbox, tyre, outlet, vent, conduit, cable, cornice, roofplant, awning, on, CELLS


# ================================================================ alley
@setdef('alley', dist=3.0, rays=12, floor=0.4, grime=0.15)
def alley(G, L, D):
    common(G, L)
    G.flat('asphalt', -40, -4.5, 40, 4.5, 0, sub=1.0)
    G.ext('concrete', -24, 0, 4.0, 24, 0.12, 4.5, sub=2)
    # hotel wall with recessed courses and a doorway
    with G.at(0, 0, -4.5):
        wall(G, 'brick', -24, -1.6, 0, 26, sub=1.5); wall(G, 'brick', -0.4, 24, 0, 26, sub=1.5); wall(G, 'brick', -1.6, -0.4, 0, 1.1); wall(G, 'brick', -1.6, -0.4, 3.4, 26, sub=1.5)
        with G.at(-1, 1.1, 0):
            arch.reveal(G, 'concrete_d', 1.2, 2.3, 0, 1.2); G.panel('void', 0, 1.15, -1.2, 1.2, 2.3); G.flat('concrete_d', -.6, -1.2, .6, 0, 0)
            casing(G, 'satin', 1.2, 2.3, 0, 0.1, 0.05, '#2e4a3a')
            G.box('iron', 0, 2.55, 0.15, 0.3, 0.08, 0.3); G.box('lamp', 0, 2.5, 0.18, 0.2, 0.05, 0.18)
        for y in np.arange(0.6, 5, 0.6):
            for a, b in ((-24, -7.2), (-0.2, 3.6), (7.4, 24)) if y < 3.8 else ((-24, -7.2), (-0.2, 24)): G.ext('brick', a, y, 0, b, y + 0.08, 0.04, 0.8, skip='n')
        # double delivery doors
        with G.at(-4.6, 1.1, 0):
            G.box('concrete_d', 0, 0, 0.02, 2.9, 2.9, 0.04)
            for s in (0, 1):
                with G.at(-1.3 + s * 1.3, 0, 0.08): doorleaf(G, 'satin', 1.3, 2.7, '#2e4a3a', 'iron', 0.08, (2, 3))
            casing(G, 'concrete', 2.7, 2.75, 0, 0.18, 0.12)
            sign(G, 'delivery', 0, 3.35, 0.08, 1.8, 0.5)
        with G.at(5.5, 0, 0):
            G.quad('shutter', (-1.8, 0, .03), (1.8, 0, .03), (1.8, 3.4, .03), (-1.8, 3.4, .03)); G.box('iron', 0, 3.4, 0.2, 3.9, 0.45, 0.4)
            for s in (-1, 1): G.box('iron', s * 1.85, 0, 0.06, 0.12, 3.4, 0.12)
            G.box('concrete', 0, 4.2, 0.9, 5, 0.2, 1.8, bev=0.03)
        with G.at(2.6, 2.2, 0):
            G.panel('glassd', 0, 0.6, 0.01, 0.5, 1.2)
            for i in range(5): G.rod('iron', (-.2 + i * .1, 0, .06), (-.2 + i * .1, 1.2, .06), 0.012, n=4)
            G.box('concrete', 0, -0.08, 0.06, 0.7, 0.08, 0.14)
        tag(G, 'playbill', -13.6, 1.7, 0.9, 1.3, 0.05)
        facade_windows(G, -24, 24, 6.5, 25, 3.0, 3.6)
        fire_escape(G, 12, 6.2, 5); fire_escape(G, -17, 6.2, 5)
        for x in (-9.5, 8.6, 18): G.cyl('rust', x, 0, 0.12, 0.07, 26, n=8, cap=False)
        G.tube('iron', [(-24, 4.9, 0.1), (24, 4.9, 0.1)], 0.04, n=6)
        for x in (16, -20): G.box('dull', x, 1.2, 0.12, 0.6, 0.8, 0.24, '#6a706c', bev=0.02); G.rod('iron', (x, 2, 0.1), (x, 4.9, 0.1), 0.03)
    with G.at(0, 0, 4.5, ry=pi):
        wall(G, 'brick2', -24, 24, 0, 9, sub=1.5); G.ext('concrete', -24, 9, -1, 24, 9.25, 0.1)
        for x in range(-22, 24, 6): G.box('brick2', x, 0, 0.15, 0.7, 9, 0.3, skip='nb')
        tag(G, 'tag1', -8, 1.8, 3.5, 1.8); tag(G, 'tag2', 8, 1.6, 3, 1.5); tag(G, 'noparking', 0, 2.6, 0.6, 0.8)
        facade_windows(G, -24, 24, 5.2, 8.5, 6, 3.6, 2.2, 1.4)
    for s in (-1, 1):
        with G.at(s * 24, 0, 0, ry=-s * pi / 2):
            wall(G, 'brick', -5, 5, 0, 14, sub=2); facade_windows(G, -5, 5, 4.5, 13, 3, 3.6)
            with G.at(0, 0, 0.05): P['gate'](G, 8, 3, 0.1, {'gap': 0.01})
    # dock
    G.ext('concrete', -7, 0.85, -4.5, 0.5, 1.1, -2.5, bev=0.02); G.ext('concrete_d', -6.9, 0, -4.5, 0.4, 0.85, -2.75, sub=1)
    for x in np.arange(-6.9, 0.6, 1.22): G.box('timber', x, 0, -2.62, 0.18, 0.86, 0.18, bev=0.01)
    G.ext('iron', -7, 1.0, -2.52, 0.5, 1.11, -2.48)
    G.box('paint', -4.6, 0.35, -2.5, 1.8, 0.4, 0.03, '#c8c4b4'); tag(G, 'keepclear', -4.6, 0.55, 1.7, 0.36, -2.48)
    for x in (-7, -5.1, -3.2, -1.3, 0.5): G.rod('iron', (x, 1.1, -2.55), (x, 2.05, -2.55), 0.024)
    for y in (2.05, 1.6): G.rod('iron', (-7, y, -2.55), (0.5, y, -2.55), 0.024); G.rod('iron', (-7, y, -2.55), (-7, y, -4.5), 0.024)
    G.rod('iron', (0.5, 2.05, -2.55), (0.5, 2.05, -2.75), 0.024)
    with G.node('far', noshadow=1): skyline(G, 0, 0, 45, 110, 26, 25, 90)


@dress('alley')
def dress_alley(C):
    G = C.G
    for z, ry, kinds in ((-4.5, 0, ['leak', 'rust', 'damp', 'crack', 'soot', 'flyers', 'moss']), (4.5, pi, ['leak', 'damp', 'crack2', 'spall', 'flyers', 'moss', 'rust'])):
        with G.at(0, 0, z, ry=ry):
            zz = 0.05 if z < 0 else 0.01
            for x in np.arange(-20, 21, 2.6):
                x += C.r(-.8, .8); kind = C.pick(kinds)
                if z < 0 and (-7.5 < x < 0.5 or 3.3 < x < 7.7 or abs(x + 13.6) < 1.2): continue
                if z > 0 and min(abs(x - p) for p in range(-22, 24, 6)) < 1.0: continue
                w = C.r(1.2, 2.2)
                y = {'leak': 4.8 - w * .6, 'rust': 4.8 - w * .6, 'damp': w * .45, 'moss': w * .4}.get(kind, C.r(1.2, 3.2))
                mark(C, kind, x, y, w, w * (1.2 if kind in ('leak', 'rust') else 0.9), zz)
            if z > 0:
                cornice(G, 'concrete', -24, 24, 8.9, 0.45, dentil=0.5)
                for x in (-13, 5, 17): vent(C, x, 3.4, 0.9, 0.6)
                conduit(C, [(-22, 4.3, 0.33), (22, 4.3, 0.33)], 0.02)
                for x in (-19, -7, 11):
                    with G.at(x, 0, 0.12): G.cyl('rust', 0, 0, 0, 0.07, 9, n=8, cap=False); [G.cyl('iron', 0, y, 0, 0.09, 0.06, n=8) for y in (1, 3.5, 6, 8.5)]
            else:
                cornice(G, 'concrete', -24, 24, 25.6, 0.9, dentil=0.6)
                cornice(G, 'concrete', -24, 24, 5.6, 0.3)
                for x in (-9.5, 8.6, 18):
                    for y in np.arange(1, 12, 2.2): G.cyl('iron', x, y, 0.12, 0.09, 0.06, n=8)
                    mark(C, 'rust', x, 1.0, 0.8, 1.8, 0.05)
                # gas meters and a caged bulkhead
                with G.at(-11.5, 0, 0):
                    for i in range(3):
                        G.soft('dull', i * 0.5 - 0.5, 1.3, 0.2, 0.32, 0.4, 0.22, '#8a8c84', 0.05, n=1); G.cyl('iron', i * 0.5 - 0.5, 0, 0.15, 0.025, 1.3, n=6); G.cyl('iron', i * 0.5 - 0.5, 1.7, 0.15, 0.025, 0.6, n=6)
                    G.rod('iron', (-0.6, 2.3, 0.15), (0.6, 2.3, 0.15), 0.035)
                conduit(C, [(0.0, 3.75, 0.08), (0.0, 4.6, 0.08), (3.4, 4.6, 0.08), (3.4, 2.0, 0.08)])
                # brackets under the canopy
                for x in (3.3, 7.7): G.rod('iron', (x, 3.4, 0.05), (x, 4.2, 1.5), 0.03, n=6)
    for x in (-14, -3, 9, 18): roofplant(C, x, 9.2, 8 + C.r(0, 3))
    G.ext('concrete_d', -24, 8.9, 5.4, 24, 9.2, 14, skip='b')
    for x in (-12, 3, 14): cable(C, (x, 7.5, -4.5), (x + 2, 7.8, 4.5), 0.7, 0.015)
    # dock edge: bumpers and chipped nosing
    for x in (-6.3, -2.6, -0.1): G.box('rubber', x, 0.55, -2.45, 0.25, 0.45, 0.12, bev=0.02)
    for i in range(16): floor_mark(C, C.pick(['oil', 'crack', 'crack2', 'stain', 'gum', 'dust']), C.r(-18, 18), 0, C.r(-2, 3.5), C.r(1.2, 2.6), layer=1 + i % 2)
    floor_mark(C, 'tyre', 12, 0, 1.3, 2.2, 8, rot=pi / 2); floor_mark(C, 'oil', 6.2, 0, 1.3, 2.4); floor_mark(C, 'stain', 10, 0, -3.2, 3)
    for x, z in ((-16, -3.9), (-15, 3.9), (16, 3.9), (7.9, -4.1), (-10.4, -4.1), (4.5, 4.0), (-9, 4.0), (12.5, 4.0), (17, -3.9)):
        p = (x, 0, z)
        if C.free(p, 0.3, 0.8):
            C.take(p, 0.3)
            with C.layer(1), G.at(x, 0.12 if z > 4 else 0, z, ry=0 if z < 0 else pi): C.pick([cardboard, milkcrate, tyre, bottles, newspapers, bucket])(C)
    scatter(C, -18, -4.3, 18, 3.9, 40, [paper, wad, can, cup, lying_bottle, chips], clear=0.4)


# ================================================================ drive
@setdef('drive', skip=True)
def drive(G, L, D):
    # Cabin, slightly enlarged so cameras fit. Front is +Z, driver on +X.
    hw = 0.98; W = '#1c1a1a'
    G.ext('carpet', -hw, -0.05, -1.7, hw, 0.05, 1.3, '#2a2a2a')
    for s in (-1, 1):
        G.ext('hide', s * hw, 0, -1.7, s * (hw + .08), 0.92, 1.3, W); G.ext('wood_dark', s * (hw - .01), 0.7, -1.6, s * (hw + .01), 0.82, 1.1)
        G.ext('rubber', s * (hw - .03), 0.9, -1.7, s * (hw + .1), 0.95, 1.3)
        G.box('hide', s * (hw - .05), 0.6, -0.7, 0.1, 0.06, 0.5, '#2a2626', bev=0.02); G.box('hide', s * (hw - .05), 0.6, 0.3, 0.1, 0.06, 0.5, '#2a2626', bev=0.02)
        for z0, z1 in ((-1.75, -1.25), (1.3, 0.75)): G.tube('rubber', [(s * hw, 0.9, z0), (s * (hw - .12), 1.42, z1)], 0.05)
        G.tube('rubber', [(s * hw, 0.92, -0.2), (s * (hw - .12), 1.42, -0.2)], 0.035, n=6)
        G.tube('rubber', [(s * (hw - .12), 1.41, -1.25), (s * (hw - .12), 1.41, 0.75)], 0.035, n=6)
    G.ext('cloth', -hw + .1, 1.42, -1.3, hw - .1, 1.47, 0.8, '#4a4844', sub=0.5)
    G.ext('hide', -hw, 0, -1.8, hw, 0.95, -1.6, W); G.ext('hide', -hw, 0.9, -1.75, hw, 0.95, -1.2, W)
    # seats
    for z in (-0.75, 0.25):
        G.soft('hide', 0, 0.1, z + 0.05, 1.8, 0.34, 0.6, '#2c2424', 0.08)
        for i in range(8): G.soft('hide', -0.77 + i * 0.22, 0.4, z + 0.05, 0.21, 0.06, 0.56, '#332a2a', 0.03, n=1)
        with G.at(0, 0.4, z - 0.3, rx=-0.18):
            G.soft('hide', 0, 0, 0, 1.8, 0.68, 0.16, '#2c2424', 0.07)
            for i in range(8): G.soft('hide', -0.77 + i * 0.22, 0.04, 0.08, 0.21, 0.6, 0.05, '#332a2a', 0.025, n=1)
            G.box('chrome', 0, 0.66, -0.07, 1.7, 0.02, 0.02)   # a sixties bench seat, no headrests
    G.soft('hide', 0, 0.6, 1.15, 1.96, 0.38, 0.45, '#1e1c1c', 0.08); G.box('steel', 0, 0.78, 0.92, 1.8, 0.03, 0.02, '#505050')
    for i in range(3):
        with G.at(0.28 + i * 0.14, 0.86, 0.925, rx=-pi / 2): G.cyl('chrome', 0, 0, 0, 0.055, 0.01); G.cyl('lcd' if i == 1 else 'blackp', 0, 0.01, 0, 0.045, 0.003)
    with G.at(0.42, 0.9, 0.72, rx=-1.15): G.torus('blackp', 0, 0, 0, 0.19, 0.016, n=24); G.rod('chrome', (-.19, 0, 0), (.19, 0, 0), 0.012); G.rod('blackp', (0, 0, 0), (0, -0.35, 0), 0.03)
    G.box('blackp', 0, 1.28, 0.85, 0.24, 0.07, 0.03, bev=0.01); G.rod('blackp', (0, 1.34, 0.85), (0, 1.43, 0.8), 0.01)
    G.ext('gloss', -1.0, 0.3, 1.3, 1.0, 0.9, 3.0, '#0c0e10', bev=0.08); G.ext('gloss', -1.0, 0.3, -3.0, 1.0, 0.93, -1.75, '#0c0e10', bev=0.08)
    for s in (-1, 1): G.ext('gloss', s * 1.04, 0.3, -1.8, s * 1.1, 0.92, 1.35, '#0c0e10')

    # City chunks, 60 m long, scrolled by the view. Road along Z; kerbs at x = ±7, building line at ±11.
    def chunk(name, seed, special=None):
        G.rng = random.Random(seed)
        with G.node(name, noshadow=1):
            G.flat('asphalt', -7, 0, 7, 60, 0)
            for z in range(0, 60, 6): G.flat('paint', -0.08 + 3.5, z, 0.08 + 3.5, z + 3, 0.01, '#c8b060'); G.flat('paint', 3.7, z, 3.86, z + 3, 0.01, '#c8b060')
            for s in (-1, 1):
                G.ext('pave', s * 7, 0, 0, s * 12, 0.15, 60, skip='b'); G.ext('concrete', s * 7, 0, 0, s * 7.2, 0.16, 60, skip='b')
                with G.at(s * 11.5, 0, 30, ry=-s * pi / 2):
                    x = -30.0; i = 0; fixed = [22, 16, 22] if special and s < 0 else None
                    while x < 29:
                        w = fixed[i] if fixed else G.pick([10, 12, 15, 20]); w = min(w, 30 - x)
                        if 30 - x - w < 6: w = 30 - x
                        sp = special if (special and s < 0 and x <= 0 < x + w) else None
                        shopfront(G, x, x + w, sp, seed * 10 + i); x += w; i += 1
                for z in (8, 38):
                    X = s * 7.5; G.cyl('iron', X, 0, z, 0.09, 7, n=6, r2=0.06); G.tube('iron', [(X, 7, z), (X - s * .8, 7.6, z), (X - s * 2, 7.6, z)], 0.05, n=5); G.box('frost', X - s * 2, 7.45, z, 0.6, 0.1, 0.3)
                with G.at(s * 7.6, 0.15, 22): P['hydrant'](G, .4, .8, .4, {})
                with G.at(s * 7.8, 0.15, 50): G.cyl('dull', 0, 0, 0, 0.3, 0.9, '#2e4a3a', n=10)
                for z in (15, 27, 45):
                    if G.r() < 0.35 and not (special and s < 0):
                        with G.at(s * 5.9, 0, z, ry=0 if s < 0 else pi): car(G, 1.85, 1.45, 4.5, G.pick(['#5a1e1a', '#2a3a4a', '#8a8474', '#c8a020', '#303030']), 'car', simple=True)
    for i in range(3): chunk(f'chunk{i}', i + 1)
    for i, sp in enumerate(('noodles', 'club', 'office')): chunk('chunk_' + sp, 10 + i, sp)
    with G.node('far', noshadow=1):
        skyline(G, 0, 0, 90, 200, 40, 40, 160, 5)


def shopfront(G, x0, x1, sp, seed):
    w = x1 - x0; c = (x0 + x1) / 2; h = G.r(14, 40); m = G.pick(['brick', 'brick2', 'concrete', 'fac4'])
    if sp == 'office':
        G.ext('fac3', x0, 0, -20, x1, 120, 0, skip='b'); G.ext('concrete_d', x0, 0, -1, x1, 6, 0.3)
        G.panel('glassd', c, 2.6, 0.32, w - 2, 4.6)
        for i in range(int(w / 2) + 1): G.box('steel', x0 + 1 + i * (w - 2) / int(w / 2), 0.3, 0.36, 0.1, 4.6, 0.1)
        G.box('steel', c, 5, 1.5, 8, 0.3, 3); sign(G, 'office', c, 9, 0.4, 9, 1.6); return
    if sp == 'club':
        G.ext('brick_dark', x0, 0, -15, c - 2, h, 0, skip='b'); G.ext('brick_dark', c + 2, 0, -15, x1, h * .8, 0, skip='b'); G.ext('brick_dark', c - 2, 0, -15, c + 2, h, -10)
        G.flat('asphalt', c - 2, -10, c + 2, 0, 0.16); sign(G, 'club', c, 3.4, -9.9, 2.6, 0.9); G.box('iron', c, 0, -9.95, 1.4, 2.4, 0.1)
        G.box('neon', c - 1.95, 0.5, -5, 0.06, 0.06, 8); G.box('neon', c + 1.95, 2.8, -5, 0.06, 0.06, 8)
        facade_windows(G, x0, c - 2, 5, h - 1); facade_windows(G, c + 2, x1, 5, h * .8 - 1); return
    fm = G.pick(['fac1', 'fac2', 'fac4', 'fac1'])
    G.ext(fm, x0, 4.5, -15, x1, h, 0, skip='b'); G.ext('concrete', x0, 4.3, -0.2, x1, 4.7, 0.25); G.ext('concrete', x0, h, -15, x1, h + 0.6, 0.3)
    Q = random.Random(seed * 7 + 1)
    detail.cornice(G, 'concrete', x0, x1, h, 0.7); G.ext('concrete_d', x0, 4.7, 0, x1, 4.85, 0.35, skip='n')
    for x in (x0 + 0.2, x1 - 0.2): G.box('concrete_d' if fm != 'fac2' else 'concrete', x, 4.8, 0.1, 0.4, h - 5.4, 0.2, skip='ntb')
    for y in np.arange(10.5, h - 3, 6 if fm != 'fac2' else 9): G.ext('concrete', x0, y, 0, x1, y + 0.2, 0.15, skip='n')
    G.box('concrete_d', c + Q.uniform(-w / 4, w / 4), h + 0.6, -5, Q.uniform(2, 4), Q.uniform(2, 4), 3, skip='b')
    if Q.random() < 0.4:
        tx = c + Q.uniform(-2, 2)
        for a in range(4): G.rod('iron', (tx + math.cos(a * 1.57) * 1.2, h + 0.6, -4 + math.sin(a * 1.57) * 1.2), (tx + math.cos(a * 1.57) * 1.2, h + 3, -4 + math.sin(a * 1.57) * 1.2), 0.1, n=4)
        G.lathe('planks', tx, h + 3, -4, [(1.7, 0), (1.6, 3), (0, 4)], '#8a7a6a', n=10)
    if Q.random() < 0.35 and w > 11 and not sp:
        with G.at(x0 + 1.0, 7.5, 0.7): G.box('iron', 0, 0, 0, 0.2, 3.2, 1.1); G.box(Q.choice(['red', 'amber', 'neon', 'frost']), 0, 0.2, 0, 0.24, 2.8, 0.8)
    G.ext(m if m != 'fac4' else 'concrete', x0, 0, -15, x1, 4.5, -0.3, skip='b')
    for x in (x0 + 0.25, x1 - 0.25): G.box('concrete_d', x, 0, -0.1, 0.5, 4.5, 0.5)
    n = max(1, int(w / 6)); sw = (w - 1) / n
    for i in range(n):
        cx = x0 + 0.5 + sw * (i + .5)
        if sp == 'noodles':
            G.panel(decal('win0'), cx, 1.7, -0.28, sw - 0.4, 2.6); sign(G, 'noodles', cx, 3.7, 0.1, sw - 0.3, 1.1)
            for k in range(5): G.ball('red', cx - sw / 2 + 0.6 + k * (sw - 1.2) / 4, 2.9, 0.8, 0.2, n=8, sy=1.2)
            with G.at(cx, 3.15, 0): detail.awning(G, sw - 0.4, 1.3, 0.4, '#a82a1a', '#c8b890')
            continue
        G.panel(G.pick([decal('win1'), decal('win2'), 'glassd', decal('win0'), decal('win3')]), cx, 1.7, -0.28, sw - 0.4, 2.4)
        G.box('iron', cx, 0, -0.2, sw - 0.3, 0.5, 0.2); G.box('iron', cx, 0.5, -0.24, 0.08, 2.4, 0.1)
        sign(G, f'shop{(seed + i) % 8}', cx, 3.65, 0.05, sw - 0.4, 0.8)
        if G.r() < 0.5:
            with G.at(cx, 3.2, 0): detail.awning(G, sw - 0.5, 1.4, 0.5, G.pick(['#2e5a4a', '#7a2a2a', '#2a3a5a', '#8a7a4a']), '#b8b0a0' if (seed + i) % 3 == 0 else None, 0.8 if (seed + i) % 3 == 0 else 1.6)


@dress('drive')
def dress_drive(C):
    G = C.G; hw = 0.98
    # Cabin trim: door seams, handles, window cranks, speaker grilles, visors and belts.
    for s in (-1, 1):
        with G.at(s * hw, 0, 0, ry=-s * pi / 2):
            X = lambda z: z * s
            for z in (-1.2, -0.2, 0.85): G.box('blackp', X(z), 0.1, 0.002, 0.012, 0.8, 0.006)
            G.box('chrome', 0.2 * s, 0.83, 0.012, 2.6, 0.012, 0.012); G.box('chrome', 0.2 * s, 0.685, 0.012, 2.6, 0.012, 0.012)
            for z in (-0.7, 0.3):
                G.box('chrome', X(z + 0.32), 0.74, 0.02, 0.12, 0.025, 0.03, bev=0.008)
                with G.at(X(z + 0.15), 0.5, 0, rx=pi / 2): G.cyl('chrome', 0, 0, 0, 0.025, 0.02, n=10); G.box('chrome', 0.04, 0.02, 0, 0.09, 0.012, 0.015)
                G.box('hide', X(z), 0.2, 0.01, 0.6, 0.18, 0.02, '#2a2626', bev=0.008)
                for i in range(6): G.box('hide', X(z) - 0.25 + i * 0.1, 0.42, 0.006, 0.012, 0.16, 0.012, '#3a3232')
                G.box('cloth', X(z - 0.42), 0.75, 0.03, 0.05, 0.6, 0.01, '#2a2a2a')
        G.soft('cloth', s * 0.42, 1.385, 0.62, 0.42, 0.03, 0.18, '#44423e', 0.012, n=1)
        G.tube('chrome', [(s * (hw - .005), 0.93, -1.6), (s * (hw - .005), 0.93, 1.2)], 0.006, n=4)
    G.box('satin', 0, 1.405, -0.2, 0.16, 0.015, 0.08, '#8a8678')
    for x in (-0.5, 0, 0.5): G.box('cloth', x, 1.415, -0.25, 0.01, 0.006, 2.0, '#2e2c2a')
    G.box('cloth', 0, 1.415, -0.2, 1.7, 0.006, 0.01, '#2e2c2a')
    G.box('blackp', -0.45, 0.68, 0.925, 0.4, 0.14, 0.01); G.box('chrome', -0.45, 0.78, 0.918, 0.06, 0.02, 0.015)
    G.box('blackp', -0.05, 0.8, 0.925, 0.22, 0.08, 0.01)
    for i in range(5): G.box('chrome', -0.13 + i * 0.04, 0.81, 0.918, 0.025, 0.015, 0.01)
    for s in (-1, 1):
        with G.at(s * 0.5, 0.95, -1.45): G.cyl('blackp', 0, 0, 0, 0.09, 0.005, n=12)
    # Street furniture and roof lines in each chunk.
    for name in [g for g in G.groups if g.startswith('chunk')]:
        g0 = G.group; G.group = name
        try:
            with G.sharp():
                for s in (-1, 1):
                    for z in (4, 18, 33, 47, 56):
                        if s < 0 and not name[-1].isdigit() and 18 < z < 42: continue
                        with G.at(s * 7.6, 0.15, z + C.r(-1, 1)):   # parking meter
                            G.cyl('iron', 0, 0, 0, 0.03, 1.1, n=5, cap=False); G.box('dull', 0, 1.1, 0, 0.14, 0.24, 0.18, '#5a6060')
                    for z in (12, 42):
                        with G.at(s * 10.9, 0.15, z + C.r(-2, 2), ry=-s * pi / 2):
                            if s < 0 and not name[-1].isdigit(): continue
                            C.pick([cardboard, newspapers, bagsmall, milkcrate])(C)
                    for z in range(5, 60, 11): floor_mark_here(C, C.pick(['oil', 'crack', 'stain', 'gum']), s * C.r(1, 6.5), 0, z + C.r(-3, 3), C.r(1.5, 3))
                    for z in range(3, 60, 9): floor_mark_here(C, C.pick(['gum', 'stain', 'crack']), s * C.r(8, 10.5), 0.15, z, C.r(1, 2))
        finally: G.group = g0


def floor_mark_here(C, kind, x, y, z, w):
    """Decal kept in the current group, for geometry that moves."""
    i = CELLS.index(kind); e = 0.004; u0, u1 = (i % 4) / 4 + e, (i % 4 + 1) / 4 - e; v1, v0 = 1 - (i // 4) / 4 - e, 1 - (i // 4 + 1) / 4 + e
    with C.G.at(x, y + 0.008, z, ry=C.r(0, 6.28)): C.G.flat('marks', -w / 2, -w / 2, w / 2, w / 2, 0, uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


# ================================================================ tenement
@setdef('tenement', dist=1.5, gain=0.16, amb=(0.42, 0.45, 0.42), grime=0.12)
def tenement(G, L, D):
    common(G, L)
    for R in L['rooms']:
        x0, z0, x1, z1 = R['b']; y = R['y'] + R['h']
        if R['style'] == 'lift':
            b = R['y']
            for S in sides(R):
                with S.frame(G):
                    for a, c in S.spans(0, 2):
                        n = int((c - a) / 0.07)
                        for i in range(n): G.box('slats', a + (i + .5) * (c - a) / n, 0.1, 0.015, (c - a) / n - 0.015, 2.3, 0.03, G.r(.8, 1.1), skip='ntb')
                        if S.side != 's':
                            G.rod('wood_mid', (a + .15, 0.92, 0.09), (c - .15, 0.92, 0.09), 0.025)
                            for t in (.3, c - .3): G.rod('brass', (t, 0.92, 0.03), (t, 0.92, 0.09), 0.012)
            G.box('steel', 0, y - 0.04, -0.3, 1.3, 0.04, 1.5); G.box('tube', 0, y - 0.05, -0.3, 1.1, 0.02, 1.3)
            with G.at(0.86, b, 0.97, ry=pi):
                G.box('steel', 0, 0.8, 0, 0.26, 1.1, 0.03, bev=0.005)
                for i in range(2):
                    for j in range(12):
                        with G.at((i - .5) * 0.1, 0.95 + j * 0.07, 0.015, rx=pi / 2): G.cyl('amber' if (i, j) == (1, 5) else 'porcelain', 0, 0, 0, 0.018, 0.012, n=8)
            G.box('frost', 0, b + 2.3, 0.99, 1.0, 0.14, 0.02)
            tag(G, 'tag3', 0.1, b + 1.6, 0.7, 0.5, z0 + 0.035)
    lob = R_(L, 'lobby')
    fluoro(G, 0, 3.0, 3.4, 1.4); fluoro(G, -7, 2.8, 3.4, 1.4); fluoro(G, -1.8, 3.0, 3.4); fluoro(G, 1.8, 3.0, 3.4)
    with onwall(G, lob, 's', 0.3):
        tag(G, 'tag1', 0.9, 1.9, 2.4, 1.3); tag(G, 'tag2', -1.6, 1.3, 1.8, 1.0)
        for i in range(7):
            with G.at(G.r(-2.8, 2.8), G.r(0.4, 2.6), 0.005, rz=pi / 4): G.cbox('gloss', 0, 0, 0, 0.13, 0.13, 0.03, '#8a2a1e', bev=0.01)
    with onwall(G, lob, 'n', 0.85, 1.2): G.box('steel', 0, -0.1, 0.01, 0.1, 0.2, 0.02); G.box('amber', 0, -0.02, 0.02, 0.04, 0.04, 0.01)
    with onwall(G, lob, 'n', 0, 2.45): G.box('steel', 0, -0.1, 0.01, 0.5, 0.2, 0.03); G.box('amber', 0.1, -0.03, 0.03, 0.05, 0.06, 0.01)
    with onwall(G, lob, 'n', -2.2, 1.5): tag(G, 'notice', 0, 0, 0.6, 0.8)
    ves = R_(L, 'vestibule')
    with onwall(G, ves, 's', -6, 1.5): tag(G, 'tag3', 0, 0, 1.6, 1.0)
    with onwall(G, ves, 's', -9, 1.6): tag(G, 'notice', 0, 0, 0.5, 0.7)
    U = 12
    for z in np.arange(4, 27, 4.5): dome(G, 0, U + 2.7, z, 0.17, 'tube')
    dome(G, -0.3, U + 2.7, 28.6, 0.2, 'tube'); dome(G, -0.5, U + 2.6, 31.5)
    hall, alc = R_(L, 'hall'), R_(L, 'alcove')
    with onwall(G, hall, 'e', 17.5, 1.5): tag(G, 'rabbit', 0, 0, 1.6, 1.2)
    with onwall(G, hall, 'w', 24, 1.4): tag(G, 'tag2', 0, 0, 2.2, 1.2)
    with onwall(G, hall, 'e', 25, 1.5): tag(G, 'tag1', 0, 0, 2.2, 1.2)
    with onwall(G, hall, 'w', 9.5, 1.5): tag(G, 'tag3', 0, 0, 1.2, 0.8)
    with onwall(G, alc, 's', 1.6, 1.5): tag(G, 'tag1', 0, 0, 2.4, 1.6)
    with onwall(G, alc, 's', -2.1, 1.4): tag(G, 'tag2', 0, 0, 1.6, 1.4)
    with onwall(G, alc, 'e', 28.6, 1.5): tag(G, 'tag3', 0, 0, 2, 1.3)
    with onwall(G, alc, 'w', 28.6, 1.5): tag(G, 'tag2', 0, 0, 2, 1.3)
    G.tube('dull', [(0.9, U + 2.6, 1.3), (0.9, U + 2.6, 27)], 0.03, '#8a3a2a', n=6)
    with onwall(G, R_(L, 'beyond'), 's', -0.5, 1.3): P['frame'](G, 0.5, 0.6, 0.04, {'art': 2})


@dress('tenement')
def dress_tenement(C):
    G = C.G; lob, ves, hall, alc = (R_(C.L, i) for i in ('lobby', 'vestibule', 'hall', 'alcove'))
    room_marks(C, lob, ['crack', 'leak', 'peel', 'scuff', 'damp'], ['stain', 'scuff', 'gum', 'crack'], ['stain', 'crack2'], 2.6)
    room_marks(C, ves, ['leak', 'peel', 'scuff', 'crack2', 'spall'], ['stain', 'gum', 'scuff'], ['stain'], 2.4)
    room_marks(C, hall, ['crack', 'leak', 'scuff', 'damp', 'stain'], ['scuff', 'stain', 'gum', 'crack'], ['stain', 'crack'], 3.2)
    room_marks(C, alc, ['scuff', 'damp'], ['scuff', 'stain'], ['stain'], 2.5)
    for R in (lob, ves, hall, alc):
        for S in walls_of(C, R):
            with S.frame(G):
                run(G, 'plaster_dirty' if R['y'] < 1 else 'concrete', [(o * .6, u * .6) for o, u in CROWN], 0, S.L, S.h)
                if R is hall:
                    for a, b in S.spans(0.8, 1.0): run(G, 'dull', [(0, -0.04), (0.02, -0.03), (0.02, 0.03), (0, 0.04)], a, b, 0.9, '#5a6a60')
    U = 12
    # Services along the corridor ceiling.
    G.tube('galv', [(-0.95, U + 2.55, 1.3), (-0.95, U + 2.55, 27)], 0.018, n=6, cap=False); G.tube('galv', [(-0.88, U + 2.58, 1.3), (-0.88, U + 2.58, 27)], 0.014, n=6, cap=False)
    for z in np.arange(3, 27, 3):
        G.box('iron', 0.9, U + 2.56, z, 0.1, 0.14, 0.03); G.box('dull', -0.92, U + 2.5, z + 1, 0.14, 0.1, 0.14, '#7a7e7c')
    for z in (6, 15, 24): G.cyl('brass', 0.9, U + 2.5, z, 0.012, 0.08, n=6)
    for z in (8.5, 17.5): G.ext('concrete', -1.1, U + 2.45, z, 1.1, U + 2.7, z + 0.3, skip='tew')
    for g in hall['gaps']:
        if g['kind'] != 'closed': continue
        with on(C, hall, g['side'], g['at']):
            with G.at(0, 0, 0.3): doormat(C)
            with C.layer(1), G.at(0.75, 1.45, 0): G.box('satin', 0, 0, 0.01, 0.06, 0.1, 0.02, '#c8c0a8')
            mark(C, 'scuff', 0, 0.3, 1.2, 0.5, 0.015)
            if C.r() < 0.6:
                with C.layer(), G.at(-0.85, 0, 0.2): C.pick([newspapers, shoes, cardboard])(C)
    with on(C, hall, 'w', 14.5): vent(C, 0, 2.05, 0.6, 0.3)
    with on(C, hall, 'e', 8): vent(C, 0, 2.05, 0.6, 0.3)
    with on(C, hall, 'w', 3.5): G.box('dull', 0, 1.1, 0.05, 0.5, 0.7, 0.1, '#6a706c', bev=0.01); conduit(C, [(0, 1.8, 0.03), (0, 2.55, 0.03)])
    with on(C, alc, 'e', 28.6): G.box('dull', 0, 0.5, 0.04, 0.5, 0.5, 0.08, '#6a706c', bev=0.01)   # rubbish chute
    with on(C, alc, 'n', 2.2): conduit(C, [(0, 2.6, 0.04), (0, 1.6, 0.04)])
    # Lobby.
    G.tube('dull', [(-3.1, 2.85, 1.4), (3.1, 2.85, 1.4)], 0.04, '#7a4a3a', n=8); G.tube('galv', [(-10.9, 2.68, 2.35), (-3.4, 2.68, 2.35)], 0.02, n=6)
    G.cyl('dull', 3.05, 0, 1.4, 0.04, 2.85, '#7a4a3a', n=8)
    with on(C, lob, 'e', 4.9): vent(C, 0, 2.3, 0.6, 0.3)
    with on(C, lob, 'n', 2.2): G.box('steel', 0, 1.1, 0.02, 0.3, 0.45, 0.04, bev=0.008); [G.box('blackp', -0.08 + (i % 3) * 0.08, 1.15 + (i // 3) * 0.06, 0.042, 0.03, 0.03, 0.01) for i in range(12)]
    with on(C, ves, 's', -10.3): G.box('dull', 0, 1.0, 0.06, 0.4, 0.6, 0.12, '#5a6a60', bev=0.01)
    with G.at(-10.4, 0, 3.4, ry=pi / 2): G.box('rubber', 0, 0, 0, 1.6, 0.015, 0.9, skip='b')
    for x, z, f in ((-5.4, 2.45, newspapers), (-8.6, 2.45, cardboard), (2.8, 5.2, bagsmall), (-2.8, 5.3, bucket)):
        with C.layer(1), G.at(x, 0, z, ry=C.r(0, 3)): f(C)
    scatter(C, -10.5, 2.3, 3, 5.4, 14, [paper, wad, cup], clear=0.5)
    scatter(C, -1.0, 2, 1.0, 29.5, 16, [paper, wad], y=U, clear=0.5)
    for b in (0, U):   # kick plates and ceiling grid in the lift cars
        for S in sides(R_(C.L, 'lift0' if b == 0 else 'lift1')):
            with S.frame(G):
                for a, c in S.spans(0, 2): G.ext('steel', a, 0, 0, c, 0.12, 0.035, skip='nb'); G.ext('steel', a, 2.4, 0, c, 2.46, 0.04, skip='n')
        for i in range(1, 4): G.box('steel', -0.55 + i * 0.275, b + 2.54, -0.3, 0.015, 0.015, 1.3)
        for i in range(1, 5): G.box('steel', 0, b + 2.54, -0.95 + i * 0.26, 1.1, 0.015, 0.015)


# ================================================================ streets
@setdef('streets', dist=4, rays=8, floor=0.45, grime=0.18)
def streets(G, L, D):
    import props3  # noqa: F401
    common(G, dict(L, items=[i for i in L['items'] if not i.get('chase')]))
    with G.node('chase'):  # roadblocks that only appear for the chase
        for it in L['items']:
            if it.get('chase'):
                with G.at(*it['p'], ry=it['r']): P[it['k']](G, *it['s'], it)
    for s in L['slabs']:
        x0, y0, z0, x1, y1, z1 = s['b']; k = s['k']
        if k == 'asphalt':
            if s.get('road'):
                mx, _, mz = D['props']['manhole']['pos']; manhole(G, mx, mz, (-130, z0, 140, z1))
                for x in range(-120, 130, 6): G.flat('paint', x, -0.08, x + 3, 0.08, 0.01, '#b8a050')
                for z in (-4.4, 4.4): G.flat('concrete_d', -70, z - 0.2, 70, z + 0.2, 0.006)
                for x in (-27, 16):  # crosswalks
                    for i in range(8): G.flat('paint', x - 1.5, -4 + i * 1.05, x + 1.5, -3.5 + i * 1.05, 0.012, '#b8b8b0')
                for x in range(-50, 60, 17): G.flat('grate', x, -4.45, x + 0.9, -4.05, 0.012); G.flat('grate', x + 7, 4.05, x + 7.9, 4.45, 0.012)
                for i in range(14):  # tar patches
                    x, z = G.r(-50, 50), G.r(-4, 3); pw, pd = G.r(1, 4), G.r(.6, 1.6)
                    if not (x < mx + 0.8 and x + pw > mx - 0.8 and z < mz + 0.8 and z + pd > mz - 0.8): G.flat('asphalt', x, z, x + pw, z + pd, 0.004, 0.6)
            else:
                G.flat('asphalt', x0, z0, x1, z1, 0, sub=3)
                cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
                if x1 - x0 > z1 - z0: G.flat('concrete_d', x0, cz - .25, x1, cz + .25, 0.005)
                else: G.flat('concrete_d', cx - .25, z0, cx + .25, z1, 0.005)
                G.flat('grate', cx - .4, cz - .4, cx + .4, cz + .4, 0.01)
        elif k == 'sidewalk':
            e = s.get('ext', 0); a, b = x0 - (70 if e in (-1, 2) else 0), x1 + (80 if e in (1, 2) else 0)
            G.ext('pave', a, 0, z0, b, 0.15, z1, skip='b')
            kz = z1 if z1 < 0 else z0; G.ext('concrete', a, 0, kz - 0.1, b, 0.16, kz + 0.1, skip='b')
        elif k == 'farblock': G.ext('fac2', x0, 0, z0, x1, y1, z1, skip='b')
        elif k == 'warehouse': warehouse(G, s)
    for (x0, x1) in ((-130, -70), (70, 140)):
        G.ext('fac1', x0, 0, -40, x1, 22, -7, skip='b'); G.ext('fac4', x0, 0, 7, x1, 26, 30, skip='b')
    # crash debris and scorch
    for i in range(40): G.rock('rust', G.r(-15, -2), 0, G.r(-4, -1.2), G.r(.04, .16), sy=0.4)
    for i in range(5):
        with G.at(G.r(-11, -3), 0.02, G.r(-3.2, -2), ry=G.r(0, 3)): G.box('rust', 0, 0, 0, G.r(.3, .8), 0.03, G.r(.2, .5))
    G.cyl('paint', -7, 0, -4.4, 4.2, 0.007, '#1a1816', n=18)
    with G.at(-3.2, 0, -2.6, ry=0.4): G.soft('cloth', 0, 0, 0, 1.8, 0.3, 0.7, '#2a2e30', 0.12, puff=0.05)
    # overhead cables and a covered walkway across the alleys
    for (a, b, y) in [((17, -12), (23, -13), 6), ((17, -18), (23, -17), 7), ((17, -25), (23, -26), 5.5), ((-36, -15), (-30, -16), 6), ((-36, -23), (-30, -22), 7),
                      ((33, -37), (34, -31), 6), ((44, -37), (43, -31), 7), ((56, -45), (62, -46), 6), ((56, -52), (62, -51), 7), ((48, -66), (49, -60), 6)]:
        for k in range(2):
            G.tube('rubber', [(a[0] + (b[0] - a[0]) * t + k * .3 * (a[1] != b[1]), y - 0.8 * math.sin(pi * t) - k * .3, a[1] + (b[1] - a[1]) * t + k * .3) for t in np.linspace(0, 1, 8)], 0.015, n=3, cap=False)
    G.ext('corrugated', 17, 6.5, -24, 23, 9.5, -21, '#8a7a6a'); G.ext('iron', 17, 6.3, -24.1, 23, 6.5, -20.9)
    for i in range(3):
        for z, s in ((-20.98, 1), (-24.02, -1)):
            with G.at(18 + i * 2, 8, z, ry=0 if s > 0 else pi): G.panel('glassd', 0, 0, 0, 1.4, 1.2)
    for x in (39, 50): G.tube('rust', [(x, 5.2, -37), (x, 5.2, -31)], 0.18, n=10, cap=False); G.tube('iron', [(x + .5, 5.0, -37), (x + .5, 5.0, -31)], 0.08, n=6, cap=False)
    G.tube('rust', [(56, 4.8, -56), (62, 4.8, -56)], 0.15, n=10, cap=False)
    # street name signs
    for (x, z, n) in ((16.5, -4.8, 'st_franklin'), (28.5, -60.5, 'st_erie')):
        G.cyl('galv', x, 0, z, 0.04, 3.4, n=6)
        for s in (0, pi):
            with G.at(x, 3.2, z, ry=s + pi / 2): G.panel(decal(n), 0, 0, 0.02, 1.3, 0.28)
    with G.node('far', noshadow=1): skyline(G, 10, -30, 130, 220, 40, 30, 120, 8)


def manhole(G, x, z, b, r=0.4):
    """Road surface opened over a brick-lined shaft with an iron frame."""
    x0, z0, x1, z1 = b; e = 0.8
    for q in ((x0, z0, x - e, z1), (x + e, z0, x1, z1), (x - e, z0, x + e, z - e), (x - e, z + e, x + e, z1)): G.flat('asphalt', *q, 0)
    n = 32; V, F = [], []
    for i in range(n):
        a = i / n * math.tau; c, s = math.cos(a), math.sin(a); k = e / max(abs(c), abs(s))
        V += [(x + c * r, 0, z + s * r), (x + c * k, 0, z + s * k)]
        j = (i + 1) % n; F += [(2 * i, 2 * j, 2 * i + 1), (2 * j, 2 * j + 1, 2 * i + 1)]
    V = np.array(V); G.add('asphalt', V, [(0, 1, 0)] * len(V), V[:, [0, 2]] * [1, -1], F)
    G.lathe('rubber', x, -0.12, z, [(r, 0.132), (r, 0)], 0.5, n=32, cap=False); G.lathe('iron', x, 0, z, [(r + 0.09, 0), (r + 0.08, 0.012), (r, 0.012)], n=32, cap=False)
    G.lathe('brick_dark', x, -2.6, z, [(0.62, 2.2), (0.62, 0)], 0.15, n=20, cap=False); G.lathe('brick_dark', x, -0.4, z, [(r, 0.28), (0.5, 0.16), (0.62, 0)], 0.2, n=20, cap=False)
    G.cyl('void', x, -2.6, z, 0.62, 0.01, n=20)
    for i in range(6): G.rod('iron', (x - 0.5, -0.5 - i * 0.3, z - 0.18), (x - 0.5, -0.5 - i * 0.3, z + 0.18), 0.015, n=5)


def shutter(G, x, w=3.0, h=3.2):
    G.quad('shutter', (x - w / 2, 0, .08), (x + w / 2, 0, .08), (x + w / 2, h, .08), (x - w / 2, h, .08))
    G.box('iron', x, h, 0.18, w + 0.3, 0.4, 0.36, skip='n')
    for s in (-1, 1): G.box('iron', x + s * (w / 2 + 0.06), 0, 0.08, 0.12, h, 0.16, skip='nb')


def backdoor(G, x):
    c = G.pick(['#4a5a5a', '#5a3a30', '#3a4a3a', '#6a6a60'])
    G.box('concrete_d', x, 0, 0.04, 1.4, 2.4, 0.08, skip='nb'); G.box('dull', x, 0, 0.08, 1.1, 2.2, 0.06, c, skip='nb')
    G.box('iron', x, 1.0, 0.14, 0.8, 0.05, 0.06); G.box('concrete', x, 0, 0.3, 1.6, 0.12, 0.5, skip='nb')
    G.box('iron', x, 2.6, 0.15, 0.3, 0.08, 0.3); G.box('lamp', x, 2.55, 0.18, 0.2, 0.05, 0.18)
    if G.r() < 0.5:
        with G.at(x, 2.9, 0.5, rx=0.25): G.box('corrugated', 0, 0, 0, 2.0, 0.04, 1.1)


def wallkit(G, x):
    """Meters, vents and conduit on an alley wall."""
    r = G.r()
    if r < 0.3:
        G.box('dull', x, 1.2, 0.12, 0.6, 0.8, 0.24, '#6a706c', bev=0.02); G.rod('iron', (x, 2, 0.08), (x, 4.4, 0.08), 0.03, n=5)
        G.box('dull', x + 0.6, 1.3, 0.1, 0.35, 0.5, 0.2, '#7a7a70')
    elif r < 0.55:
        G.box('iron', x, 2.6, 0.06, 1.0, 0.8, 0.12, skip='n')
        for i in range(6): G.box('dull', x, 2.68 + i * 0.12, 0.13, 0.9, 0.05, 0.04, '#5a5a58', skip='n')
    elif r < 0.8:
        G.box('dull', x, 3.0, 0.4, 1.2, 0.8, 0.8, '#8a8e8a', bev=0.03); G.panel('grate', x, 3.4, 0.81, 0.9, 0.6)
        for s in (-1, 1): G.rod('iron', (x + s * .5, 3.0, 0.7), (x + s * .5, 2.5, 0), 0.02, n=4)
    else:
        G.panel('glassd', x, 2.2, 0.02, 1.2, 1.0)
        for i in range(7): G.box('iron', x - 0.54 + i * 0.18, 1.7, 0.08, 0.025, 1.0, 0.025, skip='tb')
        G.box('concrete', x, 1.62, 0.08, 1.4, 0.08, 0.16, skip='n')


def warehouse(G, s):
    x0, y0, z0, x1, y1, z1 = s['b']; m = {1: 'brick2', 2: 'brick', 3: 'brickw'}.get(s.get('brick'), 'concrete')
    G.ext(m, x0, 0, z0, x1, y1, z1, skip='bt', sub=4); G.ext('concrete_d', x0 - .1, y1, z0 - .1, x1 + .1, y1 + 0.5, z1 + .1, skip='b')
    if x1 - x0 > 25 and G.r() < 0.7:  # rooftop water tank
        tx, tz = G.r(x0 + 6, x1 - 6), G.r(z0 + 6, z1 - 6)
        for a in range(4): G.rod('iron', (tx + 1.5 * math.cos(a * 1.57 + .7), y1, tz + 1.5 * math.sin(a * 1.57 + .7)), (tx + 1.5 * math.cos(a * 1.57 + .7), y1 + 3, tz + 1.5 * math.sin(a * 1.57 + .7)), 0.1, n=4)
        G.lathe('planks', tx, y1 + 3, tz, [(2.2, 0), (2.0, 4), (0, 5.2)], '#8a7a6a', n=12)
    F = {'s': ((x0 + x1) / 2, z1, 0, x1 - x0), 'n': ((x0 + x1) / 2, z0, pi, x1 - x0), 'e': (x1, (z0 + z1) / 2, pi / 2, z1 - z0), 'w': (x0, (z0 + z1) / 2, -pi / 2, z1 - z0)}
    for f in s.get('faces', ''):
        cx, cz, ry, w = F[f]
        with G.at(cx, 0, cz, ry=ry):
            loc = lambda a: (a - cx) if f == 's' else (cx - a) if f == 'n' else (cz - a) if f == 'e' else (a - cz)
            lo, hi = -w / 2, w / 2
            sp = s.get('span', {}).get(f)
            if sp: lo, hi = sorted((loc(sp[0]), loc(sp[1])))
            G.ext('concrete_d', lo, 0, 0, hi, 0.6, 0.06, skip='nb')
            if s.get('shops'):
                shops(G, lo, hi, y1); continue
            facade_windows(G, lo + 1, hi - 1, 5.5, y1 - 1, 4.5, 4, 2.6, 2.0, dark=0.9)
            for x in np.arange(lo + 0.3, hi, 9): G.box(m, x, 0, 0.12, 0.6, y1, 0.24, skip='nb')
            if 'bay' in s and f == 's':
                b = loc(s['bay'])
                G.panel('void', b, 2.2, 0.07, 6, 4.4); G.quad('shutter', (b - 3, 3.2, .1), (b + 3, 3.2, .1), (b + 3, 4.4, .1), (b - 3, 4.4, .1))
                for q in (-1, 1): G.box('concrete', b + q * 3.2, 0, 0.2, 0.4, 4.8, 0.4)
                G.box('concrete', b, 4.4, 0.2, 6.8, 0.5, 0.4); sign(G, 'freight', b + 9, 4.6, 0.3, 6, 1.0)
                for q in (14, 20, -14): shutter(G, b + q, 3.2, 3.4)
                backdoor(G, b - 8); wallkit(G, b + 5); wallkit(G, b - 19)
                G.tube('rust', [(lo, 4.95, 0.3), (hi, 4.95, 0.3)], 0.06, n=6, cap=False)
                tag(G, 'tag3', b - 11, 1.7, 2.6, 1.5, 0.02)
            elif f in s.get('alley', ''):
                shop = loc(s['shop']) if 'shop' in s and f == 's' else None
                if shop is not None:
                    b = shop
                    G.box('satin', b, 0, 0.1, 7, 3.6, 0.2, '#2e4a3e'); G.panel('glassd', b, 1.25, 0.21, 1.3, 2.5)
                    for q in (-1, 1):
                        G.panel(decal('win3'), b + q * 2.1, 1.7, 0.21, 2.2, 2.0)
                        for i in range(9): G.box('iron', b + q * 2.1 - 1 + i * .25, 0.7, 0.25, 0.03, 2, 0.03)
                    sign(G, 'tvrepair', b, 3.2, 0.3, 5.5, 0.8); G.box('red', b, 2.6, 0.25, 1.4, 0.08, 0.08)
                    with G.at(b + 3.8, 4.6, 0.8, ry=pi / 2):
                        G.box('iron', 0, -1.2, 0, 1.0, 2.4, 0.16)
                        for q in (0, pi):
                            with G.at(ry=q): G.panel(decal('tvblade'), 0, 0, 0.09, 0.9, 2.3)
                x = lo + G.r(2.5, 5); i = 0
                while x < hi - 2:
                    if shop is None or abs(x - shop) > 6.5:
                        k = (i + int(abs(cx + cz))) % 4
                        if k == 0: shutter(G, x)
                        elif k == 1: backdoor(G, x)
                        elif k == 2: tag(G, G.pick(['tag1', 'tag2', 'tag3']), x, 1.7, 3, 1.6, 0.02)
                        else: wallkit(G, x)
                        if k < 2 and x + 3.5 < hi - 1 and (shop is None or abs(x + 3.5 - shop) > 5): wallkit(G, x + 3.5)
                    x += G.r(7, 10); i += 1
                if hi - lo > 8:
                    G.tube('iron', [(lo, 4.4, 0.3), (hi, 4.4, 0.3)], 0.05, n=5, cap=False)
                    G.tube('rust', [(lo, 4.6, 0.32), (hi, 4.6, 0.32)], 0.08, n=6, cap=False)
                if hi - lo > 20: fire_escape(G, (lo + hi) / 2 + 3, 5.2, 2, 4)
            else:
                for x in np.arange(lo + 5, hi - 3, 11):
                    if G.r() < 0.6: shutter(G, x)
                    else: backdoor(G, x)
                    if x + 6 < hi: tag(G, G.pick(['tag1', 'tag2', 'tag3']), x + 4.5, 1.7, 3, 1.6, 0.02)
                if hi - lo > 20: fire_escape(G, (lo + hi) / 2 + 3, 5.2, 2, 4)
                if hi - lo > 30: sign(G, 'storage', lo + 20, 4.6, 0.3, 6, 1.0)
            G.cyl('rust', lo + 2, 0, 0.3, 0.08, y1, n=6, cap=False)


def shops(G, lo, hi, top):
    """A run of tired storefronts opposite the warehouses."""
    x = lo + 12; i = 0
    facade_windows(G, lo + 1, hi - 1, 6, top - 1, 3.6, 3.8, 1.6, 2.0, dark=0.9)
    G.ext('concrete_d', lo, 4.6, 0, hi, 5.0, 0.3, skip='n')
    while x < hi - 12:
        w = 9.0; c = x + w / 2
        G.box('concrete_d', x, 0, 0.15, 0.6, 4.6, 0.3, skip='nb')
        if i % 3 == 2: shutter(G, c, 6, 3.2)
        else:
            G.box('iron', c, 0, 0.1, w - 1.2, 0.6, 0.2, skip='nb'); G.panel(decal(f'win{1 + i % 3}') if i % 2 else 'glassd', c, 1.8, 0.08, w - 1.4, 2.4)
            for k in range(4): G.box('iron', c - (w - 1.4) / 2 + k * (w - 1.4) / 3, 0.6, 0.12, 0.08, 2.4, 0.1, skip='ntb')
            if i % 2:
                with G.at(c, 3.4, 0): detail.awning(G, w - 1.6, 1.6, 0.5, G.pick(['#2e5a4a', '#7a2a2a', '#2a3a5a', '#8a7a4a']), '#b8b0a0' if i % 4 == 1 else None, 0.8)
        sign(G, f'shop{(i * 3 + 1) % 8}', c, 3.95, 0.25, w - 2, 0.9)
        x += w; i += 1
    for x in (lo + 40, hi - 45): fire_escape(G, x, 5.8, 3, 3.8)


@dress('streets')
def dress_streets(C):
    G = C.G
    F = lambda x0, z0, x1, z1: {'s': ((x0 + x1) / 2, z1, 0, x1 - x0), 'n': ((x0 + x1) / 2, z0, pi, x1 - x0), 'e': (x1, (z0 + z1) / 2, pi / 2, z1 - z0), 'w': (x0, (z0 + z1) / 2, -pi / 2, z1 - z0)}
    for s in C.L['slabs']:
        if s['k'] != 'warehouse': continue
        x0, _, z0, x1, y1, z1 = s['b']
        for f in s.get('faces', ''):
            cx, cz, ry, w = F(x0, z0, x1, z1)[f]
            with G.at(cx, 0, cz, ry=ry):
                loc = lambda a: (a - cx) if f == 's' else (cx - a) if f == 'n' else (cz - a) if f == 'e' else (a - cz)
                lo, hi = -w / 2, w / 2; sp = s.get('span', {}).get(f)
                if sp: lo, hi = sorted((loc(sp[0]), loc(sp[1])))
                lo, hi = max(lo, -55), min(hi, 55)
                with G.sharp(): cornice(G, 'concrete_d', lo, hi, y1 - 0.1, 0.6, dentil=1.2 if hi - lo < 60 else 0)
                for x in np.arange(lo + 6, hi - 3, 14): roofplant(C, x + C.r(-3, 3), y1 + 0.5, -C.r(2.5, 6))
                alley_ = f in s.get('alley', '')
                for i, x in enumerate(np.arange(lo + 2, hi - 1, 4.5 if alley_ else 6)):
                    x += C.r(-1.5, 1.5); kind = C.pick(['leak', 'rust', 'damp', 'crack2', 'soot', 'flyers', 'spall', 'moss'])
                    if 'shop' in s and abs(x - loc(s['shop'])) < 5: continue
                    if 'bay' in s and f == 's' and abs(x - loc(s['bay'])) < 4.5: continue
                    if s.get('shops'): kind = C.pick(['leak', 'crack2', 'rust']); ww = C.r(1.5, 2.5); mark(C, kind, x, C.r(7, 12), ww, ww, 0.012, layer=1 + i % 2); continue
                    ww = C.r(1.4, 2.6); y = {'leak': 4.3 - ww * .6, 'rust': 4.3 - ww * .6, 'damp': 0.6 + ww * .4, 'moss': 0.6 + ww * .35}.get(kind, C.r(1.6, 3.0))
                    mark(C, kind, x, y, ww, ww * (1.2 if kind in ('leak', 'rust') else 0.85), 0.012, layer=1 + i % 2)
                    if alley_ and i % 2 == 0:
                        p = G.world((x + 1, 0, 0.4))
                        if C.free(p, 0.35, 1.5):
                            C.take(p, 0.35)
                            with C.layer(), G.at(x + 1, 0, 0.4): C.pick([cardboard, milkcrate, tyre, bottles, flatcard, bucket])(C)
                if alley_ and hi - lo > 10:
                    for x in np.arange(lo + 4, hi, 8): G.box('iron', x, 4.3, 0.17, 0.05, 0.45, 0.34, skip='n')
    for i in range(46):
        x, z = C.r(-46, 40), C.r(-4, 4)
        if math.hypot(x - 2, z - 1.5) < 2.5: continue
        floor_mark(C, C.pick(['oil', 'crack', 'crack2', 'stain', 'oil']), x, 0.006, z, C.r(1.5, 3.5), layer=1 + i % 2)
    for x, z in ((-16, -1.5), (-10, 0.5), (8, 2.5), (24, -1)): floor_mark(C, 'tyre', x, 0.008, z, 2.4, 9, rot=pi / 2 + C.r(-.15, .15))
    floor_mark(C, 'soot', -7, 0.01, -3.5, 11, 8, rot=0)
    for i in range(24):
        x = C.r(-45, 40); z = C.pick((-5.8, 5.8))
        if z < 0 and (-36 < x < -30 or 17 < x < 23): continue
        floor_mark(C, C.pick(['gum', 'stain', 'crack']), x, 0.15, z, C.r(1, 1.8), layer=1 + i % 2)
    for s in C.L['slabs']:
        if s['k'] == 'asphalt' and not s.get('road'):
            x0, _, z0, x1, _, z1 = s['b']
            for i in range(8): floor_mark(C, C.pick(['oil', 'crack', 'stain', 'dust', 'moss']), C.r(x0 + 1, x1 - 1), 0.006, C.r(z0 + 1, z1 - 1), C.r(1.2, 2.4), layer=1 + i % 2)
            scatter(C, x0 + .2, z0 + .2, x1 - .2, z1 - .2, 9, [paper, wad, can, cup, lying_bottle], clear=0.5)
    scatter(C, -45, -4.4, 40, 4.4, 24, [paper, wad, can, cup], clear=1.5)
    # Kerbside clutter on the pavement.
    for x in np.arange(-44, 40, 5.5):
        for z, ry in ((-6.6, 0), (6.6, pi)):
            if z < 0 and (-37 < x < -29 or 16 < x < 24 or -12 < x < -2): continue
            p = (x + C.r(-1, 1), 0.15, z)
            if C.free(p, 0.4, 1.5) and C.free((p[0], 0, z), 0.4, 1.5):
                with C.layer(), G.at(*p, ry=ry): C.pick([cardboard, newspapers, milkcrate, bagsmall])(C)


# ================================================================ movable props (kit.glb)
@kitdef('city')
def kit(G):
    N = G.node
    with N('k_car'): car(G, 2.0, 1.45, 5.4, '#0c0e10', 'sedan')
    with N('k_cruiser'):
        car(G, 2.0, 1.45, 5.0, '#e0e0dc', 'car')
        for s in (-1, 1): G.box('gloss', s * 1.0, 0.36, -0.2, 0.02, 0.5, 2.0, '#101418')
        G.box('blackp', 0, 0.5, 2.55, 1.0, 0.4, 0.06); G.box('blackp', 0, 1.45, -0.3, 1.3, 0.05, 0.3)
        G.box('red', -0.33, 1.5, -0.3, 0.6, 0.1, 0.26, bev=0.02); G.box('blue', 0.33, 1.5, -0.3, 0.6, 0.1, 0.26, bev=0.02)
    with N('k_truck'):
        G.box('satin', 0, 1.0, -1.0, 2.5, 2.4, 6.0, '#b8b8b0', bev=0.04)
        for i in range(12): G.box('steel', 0, 1.0, -3.9 + i * 0.52, 2.53, 2.4, 0.05)
        G.box('satin', 0, 0.6, 3.0, 2.3, 2.0, 1.9, '#7a2a20', bev=0.12); G.box('glassd', 0, 1.7, 3.93, 2.0, 0.7, 0.06); G.box('iron', 0, 0.5, 0, 1.2, 0.5, 7.6)
        G.box('chrome', 0, 0.5, 3.98, 2.4, 0.25, 0.15); G.box('blackp', 0, 0.9, 3.96, 1.2, 0.6, 0.04)
        for s in (-1, 1):
            for z in (-3, -1.9, 3): wheel(G, s * 1.05, z, 0.5, 0.35, s)
    for i, c in enumerate(['#6a2a24', '#c8c4b8', '#2a3a50', '#c8a020']):
        with N(f'k_traffic{i}'): car(G, 1.85, 1.45, 4.5, c, 'car', simple=True)
    with N('k_openbin'): bin_(G, 0.36, 0.9, False, fill=False)  # view/litter.js fills it
    with N('k_door'): doorleaf(G, 'satin', 1.0, 2.15, '#3e5a48', 'chrome', panels=(1, 2))
    with N('k_doorwood'): doorleaf(G, 'satin', 1.1, 2.25, '#2e4a3a', 'iron', 0.06, panels=(2, 3))
    with N('k_liftleaf'):
        G.box('steel', 0, 0, 0, 0.55, 2.15, 0.04, bev=0.005); G.box('iron', 0.27, 0, 0, 0.01, 2.15, 0.045)
    with N('k_manhole'):
        G.lathe('dull', 0, 0, 0, [(0, 0), (0.39, 0), (0.4, 0.01), (0.4, 0.07), (0.39, 0.08), (0, 0.08)], '#4a4c4a', n=32)
        for R in (0.36, 0.24, 0.12): G.torus('dull', 0, 0.08, 0, R, 0.008, '#5e605e', n=32, k=4)
        for i in range(16):
            with G.at(0, 0.08, 0, ry=i * pi / 8): G.box('dull', 0.24, -0.004, 0, 0.24, 0.012, 0.014, '#5e605e', skip='b')
        for s in (-1, 1): G.box('rubber', s * 0.3, 0.08, 0.06, 0.05, 0.004, 0.02)
    with N('k_cane'):  # upright, tip on the floor
        G.rod('porcelain', (0, 0, -0.1), (0, 0, 1.1), 0.011); G.rod('gloss', (0, 0, 0.9), (0, 0, 1.1), 0.012, '#c02020'); G.rod('rubber', (0, 0, -0.1), (0, 0, 0.1), 0.016)
