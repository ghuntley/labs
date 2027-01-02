"""Movable props shared by every set, exported once to kit.glb. Each node is a prototype at the origin."""
import math
import numpy as np
from mats import decal
from props import P, legs, crt, pi, TOYS
from props2 import car, bin_, wheel
from arch import doorleaf, curtain


def build(G):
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
    with N('k_pedsink'): P['pedsink'](G, 0.65, 0.95, 0.5, {})
    with N('k_bathmirror'):
        G.box('chrome', 0, 0, 0, 0.7, 0.9, 0.03, bev=0.01); G.panel('mirror', 0, 0.45, 0.018, 0.64, 0.84)
    with N('k_tilepanel'):
        for i in range(5):
            for j in range(16):
                if G.r() < 0.08: continue
                G.box('porcelain', -0.4 + i * 0.2, j * 0.1, 0, 0.195, 0.095, 0.03, G.pick(['#cfc9a8', '#c4c0a0', '#d6d0b4']), skip='n')
    with N('k_grate'):
        G.box('grate', 0, 0, 0, 1.4, 0.05, 1.4)
        for s in (-1, 1): G.box('rust', s * .7, 0, 0, 0.06, 0.06, 1.46); G.box('rust', 0, 0, s * .7, 1.46, 0.06, 0.06)
        for i in range(13): G.box('rust', -0.6 + i * 0.1, 0.05, 0, 0.025, 0.012, 1.4, skip='b')
        G.torus('brass', 0.4, 0.07, 0.4, 0.07, 0.012, n=12)
    with N('k_manhole'):
        G.lathe('dull', 0, 0, 0, [(0, 0), (0.39, 0), (0.4, 0.01), (0.4, 0.07), (0.39, 0.08), (0, 0.08)], '#4a4c4a', n=32)
        for R in (0.36, 0.24, 0.12): G.torus('dull', 0, 0.08, 0, R, 0.008, '#5e605e', n=32, k=4)
        for i in range(16):
            with G.at(0, 0.08, 0, ry=i * pi / 8): G.box('dull', 0.24, -0.004, 0, 0.24, 0.012, 0.014, '#5e605e', skip='b')
        for s in (-1, 1): G.box('rubber', s * 0.3, 0.08, 0.06, 0.05, 0.004, 0.02)
    with N('k_deskphone'): phone(G, False)
    with N('k_rotary'): phone(G, True)
    with N('k_handset'): handset(G)
    with N('k_phonetable'):
        G.box('wood_worn', 0, 0.73, 0, 0.9, 0.05, 0.6, bev=0.01); G.box('wood_dark', 0, 0.62, 0, 0.8, 0.11, 0.5); legs(G, 'wood_dark', 0.9, 0.6, 0.73, 0.03, 0.07, turned=True)
    with N('k_jackchair'):
        G.cyl('iron', 0, 0, 0, 0.3, 0.08); G.cyl('steel', 0, 0, 0, 0.08, 0.5)
        G.soft('hide', 0, 0.48, 0, 0.6, 0.12, 0.6, '#2a3038', 0.04)
        with G.at(0, 0.52, -0.28, rx=-(pi / 2 - 0.44)): G.soft('hide', 0, 0, -0.06, 0.6, 0.95, 0.12, '#2a3038', 0.04); G.box('iron', 0, 0, -0.14, 0.4, 0.9, 0.05)
        with G.at(0, 0.52, 0.28, rx=pi / 2 + 0.3): G.soft('hide', 0, 0, -0.06, 0.5, 0.7, 0.1, '#2a3038', 0.04)
    with N('k_poster'): G.panel(decal('pinup'), 0, 0.5, 0.01, 0.7, 1.0)
    with N('k_brickfill'): G.box('brick', 0, 0, 0, 2.6, 3.0, 0.1)
    with N('k_guncase'):
        G.box('satin', 0, 0, 0, 1.1, 0.16, 0.5, '#2a2c2a', bev=0.02); G.box('cloth', 0, 0.16, 0, 1.0, 0.005, 0.42, '#3a3a3a')
        for s in (-1, 1): G.box('chrome', s * .3, 0.1, 0.25, 0.06, 0.05, 0.02)
    with N('k_guncaselid'): G.box('satin', 0, 0, 0.25, 1.1, 0.1, 0.5, '#2a2c2a', bev=0.02)
    with N('k_guns'):
        for s in (-1, 1):
            with G.at(0, 0.2, s * 0.1): G.box('iron', 0, -0.03, 0, 0.8, 0.07, 0.06); G.rod('iron', (0.3, 0, 0), (0.48, 0, 0), 0.02); G.cyl('blackp', 0.05, -0.04, 0, 0.09, 0.08)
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
    with N('k_cane'):  # upright, tip on the floor
        G.rod('porcelain', (0, 0, -0.1), (0, 0, 1.1), 0.011); G.rod('gloss', (0, 0, 0.9), (0, 0, 1.1), 0.012, '#c02020'); G.rod('rubber', (0, 0, -0.1), (0, 0, 0.1), 0.016)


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


def handset(G):
    G.tube('blackp', [(-.1, .03, 0), (-.06, .06, 0), (0, .065, 0), (.06, .06, 0), (.1, .03, 0)], 0.017, n=8)
    for s in (-1, 1): G.lathe('blackp', s * .1, 0, 0, [(.03, 0), (.032, .015), (.02, .04)], n=12)


def phone(G, rotary):
    G.side2d('blackp', [(-.11, 0), (.11, 0), (.11, .04), (.0, .1), (-.11, .1)], -0.1, 0.1)
    G.box('blackp', 0, 0, 0, 0.22, 0.025, 0.23, bev=0.01)
    with G.at(0, 0.07, 0.055, rx=0.5):
        if rotary:
            G.cyl('chrome', 0, -0.005, 0, 0.055, 0.012, n=20); G.cyl('porcelain', 0, 0.007, 0, 0.02, 0.003)
            for i in range(10): a = i * 0.52; G.cyl('blackp', math.cos(a) * .04, 0.007, math.sin(a) * .04, 0.008, 0.002, n=8)
        else:
            for i in range(3):
                for j in range(4): G.box('porcelain', (i - 1) * .025, -0.004, (j - 1.5) * .022, 0.018, 0.01, 0.016, '#b8b8b0')
    for s in (-1, 1): G.box('blackp', s * .06, 0.09, -0.05, 0.02, 0.04, 0.05)
    G.tube('blackp', [(-0.1 - 0.03 * k / 10 + 0.012 * math.cos(k), 0.03 + 0.012 * math.sin(k) - k * 0.0005, -0.05 + k * 0.004) for k in range(40)], 0.004, n=4)
