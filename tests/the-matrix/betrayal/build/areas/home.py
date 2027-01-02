"""The Oracle's apartment."""
import math, random
from contextlib import contextmanager
import numpy as np
import mats, arch, detail, craft, scans
from mats import M, E, decal
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, balustrade, curtain, CROWN
from props import P, item, pi, books, jar, mug, glassware, legs, crt, TOYS, bottle, stack
from props2 import car, toilet, bin_, wheel
from sets import setdef, dress, kitdef, common, R_, onwall, tag, sign, skyline, facade_windows, fire_escape, P_mirror
from detail import mark, floor_mark, ceil_mark, walls_of, room_marks, along, scatter, seeded, paper, wad, can, cup, lying_bottle, chips, slat, brickbit, cardboard, flatcard, bucket, paintcans, leaning, sack, coil, bookpile, shoes, basket, toy, doormat, newspapers, bagsmall, bottles, milkcrate, valve, toolbox, tyre, outlet, vent, conduit, cable, cornice, roofplant, awning, on


# ================================================================ oracle
@setdef('oracle', dist=1.2, gain=0.07, amb=(0.62, 0.58, 0.52), grime=0.04)
def oracle(G, L, D):
    common(G, L)
    W, K, E = R_(L, 'waiting'), R_(L, 'kitchen'), R_(L, 'entry')
    arch.coffer(G, W, 1.0)
    dome(G, -5, 2.8, -4.4, 0.2); dome(G, 3.4, 2.75, -7, 0.22); dome(G, 2.8, 2.6, -3.9, 0.12)
    # floral paper on the kitchen's south and west walls
    for S in sides(K):
        if S.side in 'sw':
            with S.frame(G):
                for a, b in S.spans(0, 3): wall(G, 'floral', a, b, 1.0, 2.75, 0.004, sub=0.6); run(G, 'wood_light', arch.RAIL, a, b, 1.0)
    with onwall(G, K, 'w', -6.45, 1.35): P['frame'](G, 0.5, 0.6, 0.04, {'art': 3})
    with onwall(G, K, 's', 5.3, 1.5):
        G.box('wood_light', 0, 0, 0.1, 1.0, 0.03, 0.2)
        for i in range(6): props_jar(G, -0.4 + i * 0.16, 0.03, 0.1)
        for i in range(4):
            with G.at(-0.36 + i * 0.24, -0.12, 0.08): mug(G, 0, 0, 0, ['#c8a060', '#6a8a9a', '#b85a3a', '#e0e0d0'][i])
    with onwall(G, K, 'e', -5.6, 1.6):
        with G.at(rx=pi / 2): G.cyl('gloss', 0, 0, 0, 0.16, 0.04, '#b85a3a', n=20); G.cyl('porcelain', 0, 0.04, 0, 0.14, 0.005, n=20)
    # hanging utensils over the west counter
    with onwall(G, K, 'w', -8.4, 1.45):
        G.rod('chrome', (-.5, 0, .04), (.5, 0, .04), 0.008)
        for i in range(7): x = -0.42 + i * 0.14; G.rod('steel', (x, 0, .04), (x, -0.22, .04), 0.006, n=4); G.ball('steel' if i % 2 else 'wood_light', x, -0.25, 0.04, 0.03, n=8, sz=0.4)
    with G.at(5.75, 1.1, -8.2): G.lathe('satin', 0, 0, 0, [(.05, 0), (.06, .1)], '#b86a4a', n=10); G.ball('paint', 0, 0.15, 0, 0.08, '#4a7a34', n=8)
    # waiting room extras
    with onwall(G, W, 's', -0.6, 0):
        with G.at(0, 0, 0.2):
            G.box('wood_dark', 0, 0, 0, 1.1, 0.9, 0.36, bev=0.01)
    for j in range(2):
        with G.at(-0.6, 0.08 + j * 0.42, 2.8, ry=pi): G.box('paint', 0, 0, 0.181, 1.0, 0.36, 0.005, '#1a120c'); books(G, 0, 0, 0.2, 0.96, 0.3, 0.05)
    with G.at(-0.6, 0.9, 2.8): glassware(G, 0, 0, 0, 0.8, 4)
    with G.at(-3.6, 0, -2.65): P['plant'](G, .5, 1.4, .5, {})
    with G.at(1.75, 0, -2.6):
        G.cyl('wood_dark', 0, 0, 0, 0.03, 0.6); G.cyl('wood_dark', 0, 0.6, 0, 0.25, 0.03, n=18); G.cyl('wood_dark', 0, 0, 0, 0.18, 0.03)
        G.lathe('porcelain', 0, 0.63, 0, [(.06, 0), (.1, .12), (.03, .28)], '#4a6a8a', n=12); G.lathe('shade', 0, 0.88, 0, [(.17, 0), (.1, .22)], n=16, cap=False)
    with onwall(G, W, 'e', 0, 1.3): P['frame'](G, 0.5, 0.7, 0.04, {'art': 6})
    # bead rod
    G.rod('wood_dark', (2.15, 2.12, -4.7), (3.45, 2.12, -4.7), 0.015)
    with G.at(-3.5, 0, -5.3): P['plant'](G, .5, 1.1, .5, {})
    with G.at(-5.5, 0, -4.4): P['rug'](G, 3.6, 0, 1.1, {})
    # wainscot and picture rail warm up the waiting room
    for S in sides(W):
        with S.frame(G):
            for a, b in S.spans(0, 1.0):
                wall(G, 'wood_mid', a, b, 0.13, 0.85, 0.006, '#c8a888', sub=0.6); run(G, 'wood_dark', arch.RAIL, a, b, 0.86)
                for x in np.arange(a + 0.3, b - 0.1, 0.6): G.box('wood_dark', x, 0.13, 0.01, 0.05, 0.72, 0.02, skip='ntb')
            for a, b in S.spans(2.5, 2.7): run(G, 'wood_dark', arch.RAIL, a, b, 2.6)
    with onwall(G, W, 'w', -1.4, 1.3): P['frame'](G, 0.6, 0.8, 0.04, {'art': 2})
    with onwall(G, W, 's', 3.0, 1.5): P['frame'](G, 0.4, 0.5, 0.04, {'art': 1})
    with G.at(3.55, 0, 0.1): P['plant'](G, .5, 1.5, .5, {})
    with G.at(-0.3, 0, 2.0, ry=0.4): G.soft('brocade', 0, 0.01, 0, 0.5, 0.12, 0.5, '#6a7a5a', 0.05, puff=0.03)
    for i in range(5):
        with G.at(G.r(-1.5, 0.5), 0.016 + i * .001, G.r(-1.2, 0.2), ry=G.r(0, 3)): G.flat('paper', -.14, -.1, .14, .1, 0, G.pick(['#ffffff', '#f0e0c0', '#e0e8f0']))


def props_jar(G, x, y, z): jar(G, x, y, z, 0.05, G.r(.1, .18), G.pick(['#d8c8a0', '#b86a4a', '#7a9a8a']))


@dress('oracle')
def dress_oracle(C):
    G = C.G; W, K, E = R_(C.L, 'waiting'), R_(C.L, 'kitchen'), R_(C.L, 'entry')
    room_marks(C, W, ['crack', 'stain'], [], [], 5, band=(1.0, 2.5), k=1.0)
    room_marks(C, K, [], ['scuff'], [], 4.0)
    room_marks(C, E, ['crack'], ['scuff'], ['stain'], 5, band=(1.1, 2.5))
    with on(C, K, 'n', 3.3): mark(C, 'stain', 0, 1.3, 0.8, 0.45, 0.03)
    # Stepped inner moulding in each coffer and a picture light over the relief.
    for i in range(8):
        for j in range(6):
            x, z = -3.5 + i, -2.5 + j
            with C.layer(2), G.sharp():
                for s in (-1, 1): G.box('satin', x + s * 0.44, 2.875, z, 0.04, 0.025, 0.92, '#c4bca8', skip='t'); G.box('satin', x, 2.875, z + s * 0.44, 0.84, 0.025, 0.04, '#c4bca8', skip='t')
    with on(C, W, 'n', 0, 2.2): G.rod('brass', (-0.3, 0.05, 0.15), (0.3, 0.05, 0.15), 0.025); G.rod('brass', (0, 0, 0), (0, 0.05, 0.15), 0.01)
    for S in walls_of(C, W):
        with S.frame(G):
            for a, b in S.spans(0, 1.0):
                run(G, 'wood_dark', [(0, 0), (0.02, 0), (0.02, 0.06), (0, 0.07)], a, b, 0.13)
                if b - a > 1.5: outlet(C, (a + b) / 2 + 0.15, 0.3, 0.006)
    for S in walls_of(C, K):
        with S.frame(G): run(G, 'cream', [(o * .7, u * .7) for o, u in CROWN], 0, S.L, S.h)
    G.box('satin', 3.6, 2.65, -9.41, 5.2, 0.1, 0.4, '#a8705e', bev=0.01)   # pelmet over the cabinets
    # Odds and ends at home.
    for x, z, f in ((-6.7, -5.35, shoes), (-4.5, -5.4, basket), (3.7, -2.7, bookpile), (-1.6, 2.75, basket), (0.85, 2.75, bookpile), (4.75, -5.0, basket)):
        with C.layer(1), G.at(x, 0, z, ry=C.r(-.4, .4)): f(C)
    for x, z in ((-1.3, -0.2), (0.6, -1.0), (-0.2, 0.6)):
        with C.layer(2), G.at(x, 0, z): toy(C)
    with C.layer(1):
        # teapot and fruit on the side table, plants on the sill
        G.lathe('porcelain', 5.3, 0.85, -5.0, [(.06, 0), (.1, .06), (.08, .12), (.03, .15), (0, .17)], '#c8b890', n=12)
        for i, c in enumerate(['#c8402a', '#d8a030', '#7a9a3a']): G.ball('satin', 5.12 + i * 0.03, 0.9, -5.05 + (i - 1) * 0.04, 0.035, c, n=8)
        for z in (-7.0, -7.9):
            G.lathe('satin', 6.25, 1.11, z, [(.04, 0), (.055, .09)], '#b86a4a', n=10)
            for i in range(7):
                a = i * 0.9; G.sheet('leaf', lambda u, v, a=a, z=z: (6.25 + math.cos(a) * v * .1 - math.sin(a) * (u - .5) * .05 * math.sin(pi * min(v, .97) + .03), 1.2 + 0.12 * math.sin(v * 2.2), z + math.sin(a) * v * .1 + math.cos(a) * (u - .5) * .05 * math.sin(pi * min(v, .97) + .03)), 2, 3, '#4a7a34')
        # tea towel on a hook
        with on(C, K, 's', 4.6, 1.5): G.sheet('curtain', lambda u, v: ((u - .5) * 0.25, -v * 0.4, 0.03 + 0.012 * math.sin(u * 12)), 6, 3, '#c8c0a0', uv=(0.25, 0.4))
        G.cyl('porcelain', 3.9, 0.92, -9.45, 0.06, 0.28, '#e8e4d8', n=12)   # paper towel roll
    # coat hooks with a coat in the hall
    with on(C, E, 's', -4.8, 1.7):
        G.box('wood_dark', 0, 0, 0.015, 0.8, 0.1, 0.03, bev=0.008)
        for i in range(4): G.rod('brass', (-0.3 + i * 0.2, 0.05, 0.03), (-0.3 + i * 0.2, 0.08, 0.1), 0.008, n=5)
        G.sheet('cloth2', lambda u, v: (0.1 + (u - .5) * (0.5 - 0.3 * v), -0.85 + v * 0.92, 0.08 + 0.04 * math.sin(u * 14) * (1 - v) + 0.05 * math.sin(pi * u)), 10, 6, '#5a4a3a', uv=(0.5, 0.9))


# ================================================================ movable props (kit.glb)
@kitdef('home')
def kit(G):
    N = G.node
    for i in range(5):
        with N(f'k_block{i}'):
            G.box('satin', 0, -0.04, 0, 0.08, 0.08, 0.08, TOYS[i], bev=0.008)
            for a in range(4):
                with G.at(ry=a * pi / 2): G.panel(decal(f'abc{i}'), 0, 0, 0.0415, 0.06, 0.06)
    with N('k_vase'): vase(G)
    with N('k_shards'):
        for i in range(26):
            a, r = G.r(0, 6.28), G.r(0, 0.45)
            with G.at(math.cos(a) * r, 0.004, math.sin(a) * r, ry=G.r(0, 6)): G.prism('gloss', [(0, 0), (G.r(.02, .06), 0), (G.r(0, .04), G.r(.02, .06))], 0, 0.006, '#3a8a5a')
        G.cyl('water', 0, 0.002, 0, 0.3, 0.002, n=14)
        for i in range(6):
            a = i * 1.1; e = (math.cos(a) * .3, 0.02, math.sin(a) * .3); G.rod('satin', (0, 0.01, 0), e, 0.005, '#4a7a34', n=4); flower(G, *e)
    with N('k_cookies'):
        G.lathe('porcelain', 0, 0, 0, [(.08, 0), (.15, .015), (.15, .02), (.08, .008), (0, .008)], n=24)
        for i in range(7):
            a = i / 6 * math.tau; r = 0.075 if i < 6 else 0; cookie(G, math.cos(a) * r, 0.012 + (0.02 if i == 6 else 0), math.sin(a) * r)


def flower(G, x, y, z):
    c = G.pick(['#e88aa8', '#f0b0c0', '#d85a80', '#f4e0e8'])
    for k in range(5): a = k * 1.2566; G.ball('satin', x + math.cos(a) * .018, y, z + math.sin(a) * .018, 0.016, c, n=6, sy=0.5)
    G.ball('satin', x, y + 0.006, z, 0.009, '#e8c040', n=5)


def vase(G):
    G.lathe('gloss', 0, 0, 0, [(.05, 0), (.08, .06), (.085, .12), (.05, .2), (.045, .24), (.06, .27), (.05, .27), (.04, .22)], '#3a8a5a', n=18)
    for i in range(9):
        a = i * 2.4; r = 0.04 + 0.08 * (i % 3) / 2; e = (math.cos(a) * r, 0.36 + 0.1 * ((i * 7) % 5) / 4, math.sin(a) * r)
        G.tube('satin', [(0, 0.2, 0), (e[0] * .4, 0.3, e[2] * .4), e], 0.004, '#4a7a34', n=4); flower(G, *e)
        G.ball('satin', e[0] * .6, 0.31, e[2] * .6, 0.025, '#3e6a2e', n=5, sy=0.3)


def cookie(G, x, y, z):
    G.lathe('paint', x, y, z, [(.036, 0), (.04, .006), (.034, .014), (0, .017)], '#c08a48', n=12)
    for k in range(6): a = k * 2.1 + x * 50; G.ball('satin', x + math.cos(a) * .022 * (k % 2 + .4), y + 0.015, z + math.sin(a) * .022 * (k % 2 + .4), 0.006, '#3a2010', n=5)
