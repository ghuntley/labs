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

from home_props import *


def drape(G, x, y0, y1, w, z, col, folds=6, depth=0.05, tie=0.0, side=1, seed=0, m='curtain'):
    """Hanging curtain with uneven folds, optionally gathered toward `side`."""
    def f(u, v):
        g = tie * np.exp(-((v - 0.38) / 0.2) ** 2) + tie * 0.35 * (v < 0.38)
        ph = u * folds * math.tau + seed + 0.8 * np.sin(u * 7 + seed)
        X = (u - 0.5) * w; X = X * (1 - g) + side * w * 0.5 * g
        return x + X, y0 + (y1 - y0) * v + 0.01 * np.sin(ph) * (1 - v), z + (np.sin(ph) + 0.35 * np.sin(ph * 2.1 + 1)) * depth * (0.6 + 0.5 * (1 - v)) * (1 + g)
    G.surf(m, f, folds * G.q(5, 3), G.q(8, 4) if tie else G.q(4, 2), col, uv=(w, y1 - y0))


def sash(G, g, t, trim):
    """Timber sash window with a soft view beyond."""
    w, h, y0 = g['w'], g['h'], g['sill']; H = h - y0; zf = -t * 0.6
    arch.reveal(G, trim, w, h, y0, t)
    G.panel('home_view', 0, (y0 + h) / 2, -t - 0.02, w + 0.1, H + 0.1)
    def build(hi):
        c = '#cfcab4'
        for s in (-1, 1): G.bx('home_paint', s * (w / 2 - 0.03), y0, zf, 0.06, H, 0.08, c)
        for yy in (y0, h - 0.06): G.bx('home_paint', 0, yy, zf, w, 0.06, 0.08, c)
        G.bx('home_paint', 0, y0 + H / 2 - 0.025, zf, w, 0.05, 0.07, c)
        n = 3 if w > 1.6 else 2
        for i in range(1, n): G.bx('home_paint', -w / 2 + w * i / n, y0, zf, 0.035, H, 0.05, c)
        casing(G, trim, w, h, y0, 0.09, 0.03, sill=True)
        if g.get('curtain') == 'olive':
            for s in (-1, 1):
                drape(G, s * (w / 2 + 0.08), 0.02, h + 0.2, 0.6, 0.13, '#7a7448', 6, 0.045, 0.3, s, s * 2)
                drape(G, s * (w / 2 - 0.2), y0 - 0.05, h + 0.15, 0.4, 0.05, '#d8d4c0', 5, 0.02, 0, 0, s)
            G.rod('hbrass', (-w / 2 - 0.45, h + 0.22, 0.13), (w / 2 + 0.45, h + 0.22, 0.13), 0.014)
            for s in (-1, 1): G.ball('hbrass', s * (w / 2 + 0.46), h + 0.22, 0.13, 0.03, n=10); G.rod('hbrass', (s * (w / 2 + 0.3), h + 0.22, 0), (s * (w / 2 + 0.3), h + 0.22, 0.13), 0.008, n=5)
        else:
            for s in (-1, 1):
                drape(G, s * (w / 2 - 0.1), y0 + 0.01, h + 0.05, 0.5, 0.07, '#c0a860', 6, 0.028, 0.55, s, s)
                G.torus('cloth', s * (w / 2 + 0.06), y0 + (H + 0.04) * 0.38, 0.07, 0.07, 0.015, '#a08848', n=12)
            drape(G, 0, h - 0.14, h + 0.12, w + 0.36, 0.1, '#c0a860', 16, 0.02)
            G.rod('hbrass', (-w / 2 - 0.2, h + 0.12, 0.1), (w / 2 + 0.2, h + 0.12, 0.1), 0.01)
            # security grille on the lower sash
            if hi:
                for i in range(-8, 9):
                    for s in (-1, 1):
                        a = np.array([i * 0.14, y0 + 0.06]); b = a + [s * 0.5, H / 2 - 0.1]
                        ts = np.linspace(0, 1, 30); p = a + (b - a) * ts[:, None]; p = p[np.abs(p[:, 0]) < w / 2 - 0.06]
                        if len(p) > 1: G.rod('iron', (*p[0], zf - 0.05), (*p[-1], zf - 0.05), 0.005, n=3, cap=False)
            put('succ', -0.45, y0 + 0.01, 0.0, sc=0.9); put('succ', 0.5, y0 + 0.01, 0.0, sc=0.75, ry=2)
    lods(G, build)


arch.WINDOWS['waiting'] = arch.WINDOWS['kitchen'] = sash


def pendant(G, x, y, z, r=0.2):
    G.cyl('hbrass', x, y - 0.02, z, 0.06, 0.02, n=12); G.rod('hbrass', (x, y, z), (x, y - 0.12, z), 0.008, n=6)
    G.turn('porcelain', x, y - 0.12 - r * 0.8, z, [(r * .5, 0), (r, r * .3), (r * .9, r * .6), (r * .3, r * .8)], '#e8e4d4', n=20, smooth=3)


# ================================================================ oracle
@setdef('oracle', dist=1.2, gain=0.07, amb=(0.6, 0.6, 0.56), grime=0.05)
def oracle(G, L, D):
    stock(G)
    common(G, L)
    W, K, E = R_(L, 'waiting'), R_(L, 'kitchen'), R_(L, 'entry')
    arch.coffer(G, W, 1.0)
    dome(G, -5, 2.8, -4.4, 0.2); pendant(G, 3.4, 2.75, -7, 0.22); dome(G, 2.8, 2.6, -3.9, 0.12, 'dimlamp')
    # paper on the kitchen's south and west walls above a painted dado
    for S in sides(K):
        with S.frame(G):
            run(G, 'hceil', [(o * .7, u * .7) for o, u in CROWN], 0, S.L, S.h)
            if S.side in 'sw':
                for a, b in S.spans(0, 3): wall(G, 'home_paper', a, b, 0.95, 2.7, 0.004, sub=0.6); run(G, 'htrim', arch.RAIL, a, b, 0.95)
    G.box('home_paint', 3.6, 2.2, -9.41, 5.2, 0.55, 0.38, np.array(hexc(CAB)) * 0.85, skip='nt')   # bulkhead over the cupboards

    def extras(hi):
        with onwall(G, K, 'w', -8.3, 1.6): frame(G, 0.2, 0.26, 4, 'hwood2', False)
        with onwall(G, K, 'w', -7.55, 1.5): frame(G, 0.24, 0.3, 1, 'hwood', False)
        with onwall(G, K, 'w', -6.45, 1.3): frame(G, 0.46, 0.56, 5, 'hwood')
        with onwall(G, K, 'w', -5.6, 1.5): frame(G, 0.3, 0.26, 2, 'hbrass', False)
        with onwall(G, K, 'e', -5.6, 1.95): put('wclock', sc=1.1)
        with onwall(G, K, 'e', -6.45, 1.75): G.card(SH, uv('calendar'), 0, 0, 0.006, 0.3, 0.39)
        with onwall(G, K, 's', 1.6, 1.45): frame(G, 0.5, 0.4, 0, 'hwood2')
        # rail of utensils over the west counter
        with onwall(G, K, 'w', -8.25, 1.46):
            G.rod('chrome', (-.3, 0, .04), (.3, 0, .04), 0.007)
            for s in (-1, 1): G.rod('chrome', (s * .28, 0, 0), (s * .28, 0, .04), 0.007)
            for i in range(5):
                x = -0.24 + i * 0.12; m = 'halu' if i % 2 else 'hwood3'
                G.rod(m, (x, -0.01, .045), (x, -0.2, .045), 0.006, n=5)
                if i == 1: G.lathe(m, x, -0.25, 0.06, [(0, 0), (0.03, 0.01), (0.04, 0.04)], n=12, cap=False)
                elif i == 3: G.box(m, x, -0.29, 0.045, 0.07, 0.09, 0.005)
                else: G.ball(m, x, -0.235, 0.045, 0.028, n=10, sy=1.4, sz=0.3)
        # pedal bin
        with G.at(5.75, 0, -6.2): G.lathe('satin', 0, 0, 0, [(.13, 0), (.16, .45), (.15, .45), (.13, .05)], '#8a8a78', n=16)
        # tea towel and broom by the fridge
        with onwall(G, K, 's', 4.58, 1.55): G.rod('hbrass', (0, 0, 0), (0, 0.02, 0.06), 0.008); towel(G, 0, 0.02, 0.05, 0.2, 0.42, '#c0a890', seed=5)
        with onwall(G, K, 'e', -6.2, 1.2):
            G.box('hwood2', 0, 0, 0.01, 0.4, 0.08, 0.02); towel(G, 0, 0.04, 0.05, 0.3, 0.4, '#b0b8a0', seed=7)
        G.rod('hwood', (2.15, 2.12, -4.7), (3.45, 2.12, -4.7), 0.015)
        # waiting room
        with onwall(G, W, 'e', 0, 1.35): frame(G, 0.46, 0.6, 4, 'hbrass', False)
        with onwall(G, W, 'w', -1.4, 1.35): frame(G, 0.7, 0.56, 1, 'hwood')
        with onwall(G, W, 'w', -2.3, 1.5): frame(G, 0.3, 0.36, 5, 'hwood2', False)
        with onwall(G, W, 's', 3.0, 1.55): frame(G, 0.36, 0.44, 5, 'hwood2')
        with onwall(G, W, 'n', 3.72, 1.5): frame(G, 0.3, 0.36, 3, 'hwood', False)
        with onwall(G, W, 'n', -1.85, 1.15): G.bx('satin', 0, 0, 0.006, 0.08, 0.12, 0.012, '#cfc8b4', r=0.004); G.box('satin', 0, 0.045, 0.014, 0.015, 0.03, 0.01, '#cfc8b4')
        # curtains behind the television
        with onwall(G, W, 's', 1.4, 0):
            for s in (-1, 1): drape(G, s * 1.0, 0.02, 2.6, 0.7, 0.08, '#6e6a44', 7, 0.04, seed=s)
            G.rod('hbrass', (-1.45, 2.62, 0.08), (1.45, 2.62, 0.08), 0.014)
        pillow(G, -0.25, 0.09, 2.05, 0.5, '#6a7a5a', 0.4, 0.0, seed=8); pillow(G, -1.5, 0.09, 2.2, 0.46, '#8a5a4a', 1.1, 0.0, seed=9)
        put('basket2', -3.0, 0, 2.75, sc=1.8); put('basket2', 3.7, 0, -2.65, sc=1.6, ry=1)
        pile(G, 0.72, 0, 2.8, 5); pile(G, 2.05, 0, 2.82, 4)
        for i in range(4):
            with G.at(G.r(-1.6, -0.9), 0.015 + i * .001, G.r(-0.3, 0.3), ry=G.r(0, 3)): G.quad(SH, (-.14, 0, .1), (.14, 0, .1), (.14, 0, -.1), (-.14, 0, -.1), None, quad_uv(f'draw{i % 3}'))
        # hall
        with onwall(G, E, 's', -4.8, 1.7):
            G.bx('hwood', 0, 0, 0.015, 0.8, 0.1, 0.03)
            for i in range(4): G.tube('hbrass', [(-0.3 + i * 0.2, 0.05, 0.03), (-0.3 + i * 0.2, 0.04, 0.08), (-0.3 + i * 0.2, 0.09, 0.1)], 0.008, n=5)
            for x, c, L_ in ((-0.1, '#5a4a3a', 0.9), (0.3, '#4a5a50', 0.75)):
                rings = [np.column_stack([x + circle(1, 16)[:, 0] * (0.06 + 0.17 * min(1, t * 4)) * (1 + 0.06 * np.sin(np.arange(16) * 2.3)), np.full(16, 0.08 - t * L_), 0.1 + circle(1, 16)[:, 1] * (0.03 + 0.06 * min(1, t * 3))]) for t in np.linspace(1, 0, 8)]
                G.loft('home_velvet', rings, c, flip=True)
        put('basket2', -4.5, 0, -5.35, sc=1.7)
    lods(G, extras)
    G.flat('home_rug', -7.3, -4.95, -3.7, -3.85, 0.01, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], sub=0.5)
    # dado and picture rail in the waiting room
    for S in sides(W):
        with S.frame(G):
            for a, b in S.spans(0, 1.0): run(G, 'htrim2', arch.RAIL, a, b, 0.86)
            for a, b in S.spans(2.5, 2.7): run(G, 'htrim2', arch.RAIL, a, b, 2.62)


@dress('oracle')
def dress_oracle(C):
    G = C.G; W, K, E = R_(C.L, 'waiting'), R_(C.L, 'kitchen'), R_(C.L, 'entry')
    room_marks(C, W, [], ['scuff'], [], 7, band=(1.0, 2.5), k=0.6)
    room_marks(C, K, [], ['scuff'], ['stain'], 4.0)
    room_marks(C, E, ['crack'], ['scuff'], ['stain'], 5, band=(1.1, 2.5))
    with on(C, K, 'n', 3.3): mark(C, 'stain', 0, 1.35, 0.8, 0.4, 0.03)
    with on(C, K, 'e', -7.6): mark(C, 'stain', 0.9, 1.3, 0.5, 0.4, 0.01)
    for i in range(8):
        for j in range(6):
            x, z = -3.5 + i, -2.5 + j
            with C.layer(2), G.sharp():
                for s in (-1, 1): G.box('satin', x + s * 0.44, 2.875, z, 0.04, 0.025, 0.92, '#c4bca8', skip='t'); G.box('satin', x, 2.875, z + s * 0.44, 0.84, 0.025, 0.04, '#c4bca8', skip='t')
    for S in walls_of(C, W):
        with S.frame(G):
            for a, b in S.spans(0, 1.0):
                if b - a > 1.5: outlet(C, (a + b) / 2 + 0.15, 0.3, 0.006)
    with on(C, K, 'n', 4.4): outlet(C, 0, 1.25, 0.024)
    with on(C, K, 'n', 1.9): outlet(C, 0, 1.3, 0.024)
    with C.layer(1), G.at(-6.7, 0, -5.35, ry=0.3): shoes(C)


# ================================================================ movable props (kit-home.glb)
@kitdef('home')
def kit(G):
    N = G.node
    for i in range(5):
        with N(f'k_block{i}'):
            G.rbox('satin', 0, -0.04, 0, 0.08, 0.08, 0.08, ['#a8483a', '#4a6a98', '#c8a048', '#5a8a5a', '#b87a48'][i], r=0.008)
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
