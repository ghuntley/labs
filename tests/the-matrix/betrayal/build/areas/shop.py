"""The TV repair shop and the props hosted on the ship's deck."""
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


# ================================================================ tvshop
@setdef('tvshop', dist=1.5, gain=0.07, amb=(0.42, 0.47, 0.45), grime=0.15)
def tvshop(G, L, D):
    common(G, L)
    S = R_(L, 'shop')
    for z in (-4, 0, 4):
        G.rod('iron', (0, 3.8, z), (0, 3.2, z), 0.01); G.lathe('dull', 0, 3.0, z, [(.3, 0), (.06, .22)], '#2e4a3e', cap=False); G.lathe('porcelain', 0, 3.0, z, [(.06, .2), (.29, 0)], cap=False)
        G.ball('dimlamp' if z < 4 else 'lamp', 0, 3.05, z, 0.06, n=8)
    with onwall(G, S, 'e', 0.55, 2.9): sign(G, 'onsale', 0, 0, 0.08, 1.0, 0.4)
    with onwall(G, S, 'n', 1.15, 1.4): P['poster'](G, .45, .7, .02, {'art': 4})
    with onwall(G, S, 'w', -0.0, 3.25): sign(G, 'repairs', 0, 0, 0.08, 1.3, 0.4)
    for (x, z, r) in ((-2.3, -6.2, .3), (2.4, 6.3, 0), (-2.5, 6.6, 1)):
        with G.at(x, 0, z, ry=r): P['tvstack'](G, .8, 1.3, .6, {})
    with G.at(-1.9, 0, 5.3): P['stool'](G, .38, .6, .38, {})
    for i in range(6):
        sx = 1 if i % 2 else -1; z = -5 + i * 1.8; G.tube('rubber', [(sx * 2.9, .015, z), (sx * 2.5, .015, z + .3), (sx * 2.3, .015, z + .9), (sx * 2.6, .015, z + 1.3)], 0.012, n=4)
    G.tube('rubber', [(-3.5, 3.3, -6.9), (-3.5, 3.1, 0), (-3.5, 3.3, 6.9)], 0.02, n=4)


@dress('tvshop')
def dress_tvshop(C):
    G = C.G; S = R_(C.L, 'shop')
    room_marks(C, S, ['crack', 'leak', 'peel', 'stain', 'spall'], ['scuff', 'stain', 'dust', 'oil'], ['stain', 'soot'], 2.4)
    room_marks(C, R_(C.L, 'shopfront'), ['peel', 'scuff'], ['gum'], [], 2)
    # Conduit and junction boxes above the shelving, a dado rail and a ceiling fan.
    conduit(C, [(3.55, 3.2, -6.8), (3.55, 3.2, 6.8)], 0.018); conduit(C, [(3.55, 3.2, 0.6), (3.55, 1.2, 0.6)], 0.014)
    G.tube('rust', [(-3.4, 3.55, -6.9), (-3.4, 3.55, 6.9)], 0.04, n=8)
    for z in (-2, 2):
        G.rod('iron', (0, 3.8, z), (0, 3.35, z), 0.015); G.cyl('dull', 0, 3.25, z, 0.12, 0.12, '#5a5048', n=10)
        for i in range(4):
            with G.at(0, 3.3, z, ry=i * pi / 2 + z, rx=0.15): G.box('wood_dark', 0.4, 0, 0, 0.6, 0.012, 0.14)
    with on(C, S, 'w', -0.2): vent(C, 0, 0.25, 0.6, 0.3)
    for x in (-2.2, 2.2):
        with on(C, S, 'n', x): mark(C, 'leak', 0, 0.3, 1.4, 0.5, 0.01); G.box('wood_dark', 0, 0.46, 0.05, 1.7, 0.05, 0.12, bev=0.01)
    for x, z, f in ((2.6, -5.3, coil), (-2.6, -4.8, cardboard), (2.6, 0.6, toolbox), (-2.7, 3.2, newspapers), (1.2, -6.6, coil), (2.6, 3.6, cardboard)):
        if C.free((x, 0, z), 0.2, 0.8):
            with C.layer(1), G.at(x, 0, z, ry=C.r(0, 3)): f(C)
    scatter(C, -2.7, -6.5, 2.7, 4, 22, [paper, wad, cup, chips], clear=0.5)
    for i in range(5):
        s = 1 if i % 2 else -1; z = -5.5 + i * 2.3; cable(C, (s * 3.3, 2.9, z), (s * 3.3, 2.9, z + 1.6), 0.5, 0.01)
    # Stock on top of the shelving.
    for it in C.L['items']:
        if it['k'] != 'tvshelf': continue
        w = it['s'][0]
        with G.at(*it['p'], ry=it['r']):
            G.box('planks', 0, 2.8, 0, w, 0.04, it['s'][2])
            x = -w / 2 + 0.4
            while x < w / 2 - 0.4:
                if C.r() < 0.7:
                    with C.layer(), G.at(x, 2.84, 0, ry=C.r(-.2, .2), sc=0.8): C.pick([cardboard, newspapers, coil])(C)
                x += C.r(0.7, 1.3)


# ================================================================ movable props (kit.glb)
@kitdef('shop')
def kit(G):
    N = G.node
    with N('k_deskphone'): phone(G, False)
    with N('k_handset'): handset(G)
    with N('k_jackchair'):
        G.cyl('iron', 0, 0, 0, 0.3, 0.08); G.cyl('steel', 0, 0, 0, 0.08, 0.5)
        G.soft('hide', 0, 0.48, 0, 0.6, 0.12, 0.6, '#2a3038', 0.04)
        with G.at(0, 0.52, -0.28, rx=-(pi / 2 - 0.44)): G.soft('hide', 0, 0, -0.06, 0.6, 0.95, 0.12, '#2a3038', 0.04); G.box('iron', 0, 0, -0.14, 0.4, 0.9, 0.05)
        with G.at(0, 0.52, 0.28, rx=pi / 2 + 0.3): G.soft('hide', 0, 0, -0.06, 0.5, 0.7, 0.1, '#2a3038', 0.04)
    with N('k_arcrifle'):
        G.box('iron', 0, 0.05, 0, 0.08, 0.12, 0.5, bev=0.01); G.rod('steel', (0, 0.12, 0.2), (0, 0.12, 0.75), 0.025)
        for i in range(7):
            with G.at(0, 0.12, 0.3 + i * 0.06, rx=pi / 2): G.torus('copper', 0, 0, 0, 0.05, 0.012, n=12, k=5)
        G.box('blue', 0, 0.17, 0, 0.04, 0.03, 0.2); G.box('iron', 0, 0.06, -0.4, 0.06, 0.1, 0.3, bev=0.01); G.box('rubber', 0, -0.06, -0.1, 0.04, 0.12, 0.06)
        G.rod('steel', (0.05, 0.1, -0.2), (0.05, 0.1, 0.5), 0.012)
    with N('k_stash'):
        G.box('dull', 0, 0, 0, 1.2, 0.3, 0.6, '#4a5058', bev=0.02)
        with G.at(0, 0.3, 0, ry=pi / 2): G.box('iron', 0, 0, 0, 0.08, 0.1, 0.9)
    with N('k_tarp'):
        G.sheet('cloth2', lambda u, v: ((u - .5) * 1.5, max(0.01, 0.48 - max(0, abs(u - .5) - .36) * 3.5 - max(0, abs(v - .5) - .3) * 2.5) + 0.02 * math.sin(u * 20 + v * 8), (v - .5) * 1.0), 16, 12, '#4a4e44')
