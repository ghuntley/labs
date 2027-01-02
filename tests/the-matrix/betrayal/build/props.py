"""Furniture and clutter. Each builder works in item space: base centre at the origin, front toward +Z."""
import math
import numpy as np
from mats import decal
from arch import curtain, doorleaf

P = {}
def item(*names):
    def deco(f):
        for n in names: P[n] = f
        return f
    return deco
pi = math.pi
BOOKS = ['#7a2a22', '#2e4a3a', '#2a3a5a', '#8a6a30', '#5a3a50', '#a89a78', '#3a3a36', '#6a4a2a']
TOYS = ['#c83a2a', '#2a6ac8', '#e0b020', '#3a9a4a', '#e07a20']


def legs(G, m, w, d, h, r=0.025, inset=0.05, col=None, turned=False):
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - inset), sz * (d / 2 - inset)
            if turned: G.lathe(m, x, 0, z, [(r * .6, 0), (r, h * .1), (r * .7, h * .5), (r * 1.2, h * .8), (r, h)], col, n=8)
            else: G.box(m, x, 0, z, r * 2, h, r * 2, col, bev=0.005)


def books(G, x, y, z, w, hmax=0.26, d=0.18):
    a = x - w / 2
    while a < x + w / 2 - 0.05:
        t = G.r(0.025, 0.06); h = hmax * G.r(0.7, 1)
        if G.r() < 0.08: a += 0.08; continue
        G.box('satin', a + t / 2, y, z, t * 0.95, h, d * G.r(0.8, 1), G.pick(BOOKS), skip='bn'); a += t


def stack(G, x, y, z, n=3):
    for i in range(n):
        with G.at(x, y + i * 0.04, z, ry=G.r(-.3, .3)): G.box('satin', 0, 0, 0, 0.24, 0.038, 0.17, G.pick(BOOKS), bev=0.004)


def pot(G, x, y, z, r=0.12, h=0.14, m='steel', col=None, lid=True):
    G.lathe(m, x, y, z, [(r * .9, 0), (r, 0.01), (r, h), (r * 1.05, h)], col, n=16)
    if lid: G.lathe(m, x, y + h, z, [(r * 1.04, 0), (r * .7, 0.025), (0.02, 0.035), (0.02, 0.055), (0, 0.06)], col, n=16)
    for s in (-1, 1): G.box('blackp', x + s * (r + 0.03), y + h - 0.04, z, 0.06, 0.02, 0.05)


def bottle(G, x, y, z, h=0.25, col='#3a5a2a', m='gloss'):
    r = h * 0.15; G.lathe(m, x, y, z, [(r, 0), (r, h * .6), (r * .35, h * .78), (r * .35, h)], col, n=10)


def jar(G, x, y, z, r=0.06, h=0.16, col='#d8d0b8'):
    G.lathe('porcelain', x, y, z, [(r * .9, 0), (r, h * .1), (r, h * .8), (r * .8, h * .85)], col, n=12); G.cyl('wood_mid', x, y + h * .85, z, r * .85, h * .15, n=12)


def bowl(G, x, y, z, r=0.12, col='#d8d0c0'):
    G.lathe('porcelain', x, y, z, [(r * .4, 0), (r * .8, r * .25), (r, r * .6), (r * .93, r * .6), (r * .7, r * .25), (0, r * .12)], col, n=16)


def mug(G, x, y, z, col='#c8c0b0'):
    G.lathe('porcelain', x, y, z, [(0.035, 0), (0.04, 0.09), (0.035, 0.09), (0.03, 0.01)], col, n=10)
    with G.at(x + 0.04, y + 0.045, z, rx=pi / 2): G.torus('porcelain', 0, 0, 0, 0.025, 0.006, col, n=8, k=4, a0=-pi / 2, a1=pi / 2)


def pull(G, x, y, z, L=0.1, vert=False):
    if vert: G.tube('brass', [(x, y - L / 2, z), (x, y - L / 2, z + 0.025), (x, y + L / 2, z + 0.025), (x, y + L / 2, z)], 0.006, n=5)
    else: G.tube('brass', [(x - L / 2, y, z), (x - L / 2, y, z + 0.025), (x + L / 2, y, z + 0.025), (x + L / 2, y, z)], 0.006, n=5)


def cabdoor(G, x, y, z, w, h, col, m='satin', handle='r'):
    G.box(m, x, y, z + 0.01, w - 0.01, h - 0.01, 0.02, col, bev=0.006)
    G.box(m, x, y + 0.06, z + 0.02, max(0.02, w - 0.13), max(0.02, h - 0.13), 0.012, col, bev=0.005)
    if handle in 'rl': pull(G, x + (1 if handle == 'r' else -1) * (w / 2 - 0.05), y + (h - 0.12 if y < 0.5 else 0.12) if h > 0.3 else y + h / 2, z + 0.02, 0.1, True)
    elif handle == 'c': pull(G, x, y + h / 2, z + 0.02)


# ---------------------------------------------------------------- home
@item('bench')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, h - 0.05, 0, w, 0.05, d, bev=0.01); legs(G, 'wood_dark', w, d, h - 0.05, 0.03, turned=True)
    G.soft('brocade', 0, h - 0.01, 0, w - 0.1, 0.05, d - 0.06, '#8a4a3a', r=0.02); G.box('wood_dark', 0, 0.12, 0, w - 0.1, 0.03, 0.03)


@item('sunclock')
def _(G, w, h, d, o):
    with G.at(0, h / 2, 0, rx=pi / 2):
        G.cyl('brass', 0, 0, 0, 0.14, 0.04, n=20); G.cyl('porcelain', 0, 0.04, 0, 0.12, 0.005, n=20)
        for i in range(24):
            a = i / 24 * math.tau; L = w / 2 * (1 if i % 2 else 0.75); G.rod('brass', (math.cos(a) * .13, 0.015, math.sin(a) * .13), (math.cos(a) * L, 0.015, math.sin(a) * L), 0.006, n=4)
    G.box('blackp', 0.03, h / 2, 0.05, 0.08, 0.01, 0.005); G.box('blackp', 0, h / 2, 0.05, 0.01, 0.1, 0.005)


@item('frame')
def _(G, w, h, d, o):
    m = 'brass' if o.get('art', 0) % 2 else 'wood_dark'
    for s in (-1, 1): G.box(m, s * w / 2, -0.02, 0, 0.05, h + 0.04, 0.04, bev=0.01); G.box(m, 0, (h if s > 0 else -0.03), 0, w + 0.05, 0.05, 0.04, bev=0.01)
    G.panel(decal(f"art{o.get('art', 1)}"), 0, h / 2 + 0.01, 0.005, w, h)


@item('poster')
def _(G, w, h, d, o): G.panel(decal(f"poster{o.get('art', 1)}"), 0, h / 2, 0.012, w, h)


@item('hanging')
def _(G, w, h, d, o):
    G.rod('wood_dark', (-w / 2 - 0.05, h, 0.03), (w / 2 + 0.05, h, 0.03), 0.015)
    G.sheet('cloth2', lambda u, v: ((u - .5) * w * (0.6 + 0.4 * min(1, v * 3)), v * h, 0.03 + 0.01 * math.sin(u * 20)), 12, 6, '#a8743c')
    for i in range(5): G.box('cloth', 0, h * (0.3 + i * 0.13), 0.045, w * 0.8, 0.04, 0.005, ['#6a2a20', '#2e4a4a', '#d8c8a0'][i % 3])
    for i in range(14): x = (i / 13 - .5) * w * .6; G.rod('cloth', (x, 0, 0.03), (x, -0.12, 0.03), 0.006, '#c8b088', n=3)


@item('plant')
def _(G, w, h, d, o):
    G.lathe('satin', 0, 0, 0, [(0.12, 0), (0.18, 0.3), (0.2, 0.32), (0.2, 0.36), (0.17, 0.36), (0.17, 0.32)], '#9a5a3a'); G.cyl('paint', 0, 0.3, 0, 0.17, 0.03, '#3a2a1a')
    for i in range(22):
        a = G.r(0, 6.28); L = G.r(0.5, 1) * (h - 0.3); sp = G.r(0.15, 0.4)
        def f(u, v, a=a, L=L, sp=sp):
            r = sp * v * v; wd = 0.05 * math.sin(pi * min(v, 0.98)) * (u - .5) * 2
            return (math.cos(a) * r - math.sin(a) * wd, 0.32 + L * math.sin(v * 1.9) * 0.95, math.sin(a) * r + math.cos(a) * wd)
        G.sheet('leaf', f, 2, 6, G.pick(['#3e6a2e', '#4a7a34', '#2e5a2a']))


@item('sidetable', 'lowtable')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, h - 0.04, 0, w, 0.04, d, bev=0.01); G.box('wood_dark', 0, h - 0.16, 0, w - 0.08, 0.12, d - 0.08); legs(G, 'wood_dark', w, d, h - 0.04, turned=True)
    pull(G, 0, h - 0.1, d / 2 - 0.04)
    if o.get('top') == 'bowl': bowl(G, -0.15, h, 0, 0.13, '#4a6a7a'); G.lathe('porcelain', 0.22, h, 0, [(.05, 0), (.08, .12), (.03, .25), (.04, .3)], '#a85a3a')
    else: stack(G, -0.2, h, 0, 4); mug(G, 0.2, h, 0.05, '#7a8a5a'); G.box('paper', 0.15, h, -0.1, 0.2, 0.01, 0.15)


def upholstered(G, w, h, d, col, seats=3, m='brocade'):
    G.soft(m, 0, 0.12, 0, w, 0.22, d, col, 0.05); legs(G, 'wood_dark', w, d, 0.13, 0.03, 0.08, turned=True)
    G.soft(m, 0, 0.3, -d / 2 + 0.12, w - 0.1, h - 0.3, 0.24, col, 0.1, puff=0.02)
    for s in (-1, 1): G.soft(m, s * (w / 2 - 0.1), 0.14, 0, 0.2, 0.48, d, col, 0.09)
    cw = (w - 0.4) / seats
    for i in range(seats):
        x = -w / 2 + 0.2 + cw * (i + .5); G.soft(m, x, 0.32, 0.08, cw - 0.01, 0.14, d - 0.22, col, 0.06, puff=0.015)
        with G.at(x, 0.44, -d / 2 + 0.3, rx=-0.2): G.soft(m, 0, 0, 0, cw - 0.02, h - 0.48, 0.14, col, 0.06, puff=0.02)


@item('sofa')
def _(G, w, h, d, o):
    upholstered(G, w, h, d, '#b07a78')
    for x, c, a in ((-0.85, '#4a6a3a', 0.3), (0.85, '#6a3a5a', -0.3), (0.0, '#4a6a3a', 0.1)):
        with G.at(x, 0.46, -0.08, ry=a, rx=-0.3): G.soft('cloth', 0, 0, 0, 0.38, 0.36, 0.1, c, 0.05, puff=0.04)


@item('armchair')
def _(G, w, h, d, o): upholstered(G, w, h, d, '#7a6a48', 1)


@item('oldsofa')
def _(G, w, h, d, o):
    upholstered(G, w, h, d, '#6a5a40', 2, 'hide'); G.box('card', 0.3, 0.465, 0.1, 0.3, 0.01, 0.25)


@item('relief')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, -0.02, -0.01, w + 0.04, h + 0.04, 0.03); G.panel('relief', 0, h / 2, 0.012, w, h)


@item('sconce')
def _(G, w, h, d, o):
    G.box('brass', 0, 0, -0.03, 0.08, 0.2, 0.02, bev=0.008); G.tube('brass', [(0, 0.08, -0.03), (0, 0.06, 0.06), (0, 0.14, 0.1)], 0.01)
    if o.get('dim'): G.lathe('dimlamp', 0, 0.14, 0.1, [(0.05, 0), (0.09, 0.14), (0.085, 0.14)], n=12)
    else: G.lathe('shade', 0, 0.14, 0.1, [(0.05, 0), (0.09, 0.14)], n=16, cap=False); G.torus('brass', 0, 0.28, 0.1, 0.09, 0.005, n=16, k=4)


@item('rug')
def _(G, w, h, d, o): G.flat('rug_old' if o.get('old') else 'rug', -w / 2, -d / 2, w / 2, d / 2, 0.012, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], sub=0.5)


@item('chesstable')
def _(G, w, h, d, o):
    G.box('wood_mid', 0, h - 0.04, 0, w, 0.04, d, bev=0.01); legs(G, 'wood_mid', w, d, h - 0.04, 0.025, turned=True)
    G.flat('checker', -0.2, -0.2, 0.2, 0.2, h + 0.004, uv=[(0, 0), (2.4, 0), (2.4, 2.4), (0, 2.4)])
    for i in range(14):
        x, z = (G.rng.randrange(8) - 3.5) * 0.05, (G.rng.randrange(8) - 3.5) * 0.05
        if i % 2: G.rod('chrome', (x, h, z), (x + 0.01, h + 0.07, z), 0.004, n=4); G.ball('chrome', x + 0.01, h + 0.08, z, 0.012, n=6, sz=0.4)
        else: G.lathe('blackp', x, h, z, [(.016, 0), (.008, .03), (.012, .05), (0, .065)], n=8)


@item('chair')
def _(G, w, h, d, o):
    G.box('wood_mid', 0, 0.42, 0, w, 0.04, d, bev=0.01); legs(G, 'wood_mid', w, d, 0.42, 0.02, 0.03)
    for s in (-1, 1): G.box('wood_mid', s * (w / 2 - 0.03), 0.42, -d / 2 + 0.03, 0.04, h - 0.42, 0.04)
    G.box('wood_mid', 0, h - 0.14, -d / 2 + 0.03, w, 0.12, 0.03, bev=0.01)
    for i in (-1, 0, 1): G.box('wood_mid', i * 0.1, 0.46, -d / 2 + 0.03, 0.03, h - 0.6, 0.02)


def glassware(G, x, y, z, w, n=6):
    for i in range(n):
        px = x - w / 2 + w * (i + .5) / n; hh = G.r(0.1, 0.24); c = G.pick(['#c87a20', '#d89a30', '#a85a18', '#e0b060'])
        if i % 3 == 0: G.lathe('gloss', px, y, z, [(.035, 0), (.006, .01), (.006, .08), (.04, .12), (.04, .17)], c, n=10)
        elif i % 3 == 1: bottle(G, px, y, z, hh, c)
        else: bowl(G, px, y, z, 0.07, c)


@item('vitrine')
def _(G, w, h, d, o):
    m = 'wood_dark'; G.box(m, 0, 0, 0, w, 0.8, d, bev=0.01); G.box(m, 0, h - 0.1, 0, w + 0.06, 0.1, d + 0.04, bev=0.02)
    for i in (-1, 1): cabdoor(G, i * w / 4, 0.1, d / 2, w / 2 - 0.04, 0.62, None, m, 'l' if i > 0 else 'r')
    G.box(m, 0, 0.8, -d / 2 + 0.02, w, h - 0.9, 0.03)
    for s in (-1, 0, 1): G.box(m, s * (w / 2 - 0.03), 0.8, d / 2 - 0.03, 0.05, h - 0.9, 0.05); G.box(m, s * (w / 2 - 0.03), 0.8, -d / 2 + 0.03, 0.05, h - 0.9, 0.05)
    for k in range(3):
        y = 0.8 + k * 0.42
        if k: G.box(m, 0, y - 0.02, 0, w - 0.06, 0.025, d - 0.06)
        glassware(G, 0, y + 0.005, 0, w - 0.2, 7)
    for s in (-1, 1): G.panel('glass', s * w / 4, 0.8 + (h - 0.9) / 2, d / 2 - 0.03, w / 2 - 0.06, h - 0.9)


@item('fluted')
def _(G, w, h, d, o):
    n = int(w / 0.06)
    for i in range(n): G.lathe('satin', -w / 2 + (i + .5) * w / n, 0.1, 0, [(0.03, 0), (0.03, h - 0.2)], '#cfc4a8', n=6, cap=False, a0=0, a1=pi)
    G.box('satin', 0, 0, 0.02, w + 0.04, 0.12, 0.06, '#cfc4a8'); G.box('satin', 0, h - 0.1, 0.02, w + 0.04, 0.1, 0.06, '#cfc4a8')


@item('legcabinet')
def _(G, w, h, d, o):
    m = 'wood_mid'; legs(G, m, w, d, 0.5, 0.025); G.box(m, 0, 0.5, 0, w, 0.4, d, bev=0.01)
    for i in (-1, 1): cabdoor(G, i * w / 4, 0.53, d / 2, w / 2 - 0.03, 0.34, None, m, 'c')
    G.box('satin', 0.1, 0, 0, 0.4, 0.38, 0.36, '#d8d8d0', bev=0.03)
    for s in (-1, 1): G.box(m, s * (w / 2 - 0.02), 0.9, -0.08, 0.03, h - 0.9, d - 0.16)
    G.box(m, 0, 0.9, -d / 2 + 0.01, w, h - 0.9, 0.02)
    for k in range(3):
        y = 0.9 + k * 0.34; G.box(m, 0, y + 0.32, -0.08, w, 0.025, d - 0.16)
        if k == 1: glassware(G, 0, y, -0.08, w - 0.2, 5)
        else: books(G, -0.1, y + (0.005 if k else 0), -0.08, w - 0.3)


def crt(G, x, y, z, w, h, d, col='#2a2a2a', m='satin', scr='glassd', ry=0, simple=False):
    with G.at(x, y, z, ry=ry):
        G.box(m, 0, 0, d * 0.15, w, h, d * 0.7, col, bev=0 if simple else min(0.03, h * 0.08), skip='b' if simple else '')
        G.box(m, 0, h * 0.12, -d * 0.32, w * 0.7, h * 0.72, d * 0.36, col, skip='sb')
        sw, sh = w * 0.74, h * 0.76; cx = -w * 0.08
        if simple: G.panel(scr, cx, h / 2, d / 2 + 0.004, sw, sh)
        else:
            G.box('blackp', cx, h / 2 - sh / 2 - 0.015, d / 2, sw + 0.03, sh + 0.03, 0.01)
            G.sheet(scr, lambda u, v: (cx + (u - .5) * sw, h / 2 + (v - .5) * sh, d / 2 + 0.006 + 0.02 * math.sin(pi * u) * math.sin(pi * v)), 4, 4)
        for k in range(2):
            with G.at(w * 0.4, h * (0.65 - k * 0.25), d / 2, rx=pi / 2): G.cyl('chrome' if not simple else 'paint', 0, 0, 0, h * 0.06, 0.02, None if not simple else '#888880', n=8)


@item('console_tv')
def _(G, w, h, d, o):
    legs(G, 'wood_dark', w, d, 0.25, 0.03, turned=True); G.box('wood_mid', 0, 0.25, 0, w, h - 0.25, d, bev=0.02)
    G.box('blackp', 0, 0.39, d / 2, 0.8, 0.6, 0.02); G.box('cloth', 0.52, 0.4, d / 2, 0.16, 0.4, 0.015, '#6a5a40'); G.box('wood_dark', -0.52, 0.4, d / 2, 0.16, 0.58, 0.015)
    for k in range(2):
        with G.at(0.52, 0.9 - k * 0.0, d / 2, rx=pi / 2): G.cyl('brass', (k - .5) * 0.08, 0, 0, 0.025, 0.03, n=10)
    G.box('blackp', -0.3, h, 0, 0.4, 0.08, 0.28, bev=0.01); bowl(G, 0.35, h, 0, 0.1, '#5a7a8a')


@item('ottoman')
def _(G, w, h, d, o):
    r = w / 2; G.lathe('brocade', 0, 0, 0, [(r * .9, 0.04), (r, 0.1), (r, h - 0.08), (r * .93, h - 0.02), (r * .6, h), (0, h)], '#a89a80', n=20); G.torus('cloth', 0, h - 0.08, 0, r, 0.012, '#6a5a40')


@item('floorlamp')
def _(G, w, h, d, o):
    G.lathe('brass', 0, 0, 0, [(.15, 0), (.14, .03), (.03, .06), (.015, .1), (.015, h - .3)]); G.lathe('shade', 0, h - 0.36, 0, [(.24, 0), (.15, .32)], n=18, cap=False)
    G.torus('brass', 0, h - 0.04, 0, 0.15, 0.006, n=18, k=4); G.cyl('cloth', 0, h - 0.42, 0, 0.24, 0.06, '#a8783a', n=18, cap=False)


def spoon(G, x, y, z, a, bend=1.0):
    with G.at(x, y, z, ry=a):
        pts = [(0.07 * math.cos(t * 5 * bend) * bend + t * 0.12 * (1 - bend * .6), 0.01 + 0.02 * math.sin(t * 7) * bend + 0.02, 0.05 * math.sin(t * 6 * bend)) for t in np.linspace(0, 1, 10)]
        G.tube('chrome', pts, 0.005, n=5); e = pts[-1]; G.ball('chrome', e[0], e[1], e[2], 0.022, n=8, sy=0.35, sx=1.4)


@item('knots')
def _(G, w, h, d, o):
    for i in range(6): spoon(G, G.r(-w / 2, w / 2), 0, G.r(-d / 2, d / 2), G.r(0, 6.28), G.r(0.6, 1.2))


@item('toys')
def _(G, w, h, d, o):
    for i in range(12):
        with G.at(G.r(-w / 2, w / 2), 0.012, G.r(-d / 2, d / 2), ry=G.r(0, 3)): G.box('satin', 0, 0, 0, 0.06, 0.06, 0.06, G.pick(TOYS), bev=0.006)
    for i in range(5): G.torus('satin', 0.3, 0.03 + i * 0.03, -0.2, 0.07 - i * 0.01, 0.016, TOYS[i], n=12)
    G.ball('gloss', -0.4, 0.1, 0.25, 0.09, '#c83a2a')


# ---------------------------------------------------------------- kitchen
CAB = '#a8705e'; TOP = '#a8b89a'


@item('counter')
def _(G, w, h, d, o):
    top = o.get('top')
    G.box('paint', 0, 0, -0.04, w, 0.1, d - 0.08, '#3a2a24'); G.box('satin', 0, 0.1, -0.01, w, h - 0.14, d - 0.02, CAB)
    if top == 'sink':
        sw = 0.9; c = -0.1
        G.ext('satin', -w / 2, h - 0.04, -d / 2, c - sw / 2, h, d / 2 + 0.03, TOP, bev=0.008); G.ext('satin', c + sw / 2, h - 0.04, -d / 2, w / 2, h, d / 2 + 0.03, TOP, bev=0.008)
        G.ext('satin', c - sw / 2, h - 0.04, -d / 2, c + sw / 2, h, -0.2, TOP); G.ext('satin', c - sw / 2, h - 0.04, 0.22, c + sw / 2, h, d / 2 + 0.03, TOP)
        G.ext('steel', c - sw / 2, h, -0.22, c + sw / 2, h + 0.006, 0.24)
        for s in (-1, 1): G.box('dull', c + s * 0.21, h + 0.006, 0.02, 0.38, 0.002, 0.36, '#55585a')
        G.tube('chrome', [(c, h, -0.2), (c, h + 0.22, -0.2), (c, h + 0.26, -0.14), (c, h + 0.2, -0.04)], 0.013)
        for s in (-1, 1): G.cyl('chrome', c + s * 0.1, h, -0.2, 0.02, 0.06, n=8)
        # dish rack
        rx = c - sw / 2 - 0.3
        for i in range(9): G.tube('chrome', [(rx - 0.2 + i * 0.05, h + 0.12, -0.17), (rx - 0.2 + i * 0.05, h + 0.02, -0.15), (rx - 0.2 + i * 0.05, h + 0.02, 0.15), (rx - 0.2 + i * 0.05, h + 0.12, 0.17)], 0.004, n=3)
        for zz in (-0.17, 0.17): G.rod('chrome', (rx - 0.2, h + 0.12, zz), (rx + 0.2, h + 0.12, zz), 0.005, n=4)
        for i in range(5):
            with G.at(rx - 0.15 + i * 0.06, h + 0.14, 0, rz=pi / 2 - 0.15): G.lathe('porcelain', 0, 0, 0, [(0.06, 0), (0.11, 0.015), (0.11, 0.02), (0, 0.008)], n=16)
        bottle(G, c + 0.6, h, -0.18, 0.22, '#6aa83a'); G.box('satin', c + 0.75, h, 0.05, 0.1, 0.03, 0.07, '#e0c040', bev=0.01); mug(G, c + 0.9, h, 0.1, '#b85a3a'); jar(G, c + 1.15, h, -0.15)
    else:
        G.box('satin', 0, h - 0.04, 0.015, w, 0.04, d + 0.03, TOP, bev=0.008)
    if top != 'corner':
        n = max(1, round(w / 0.5)); cw = w / n
        for i in range(n):
            x = -w / 2 + cw * (i + .5); cabdoor(G, x, h - 0.22, d / 2 - 0.02, cw, 0.16, CAB, handle='c'); cabdoor(G, x, 0.12, d / 2 - 0.02, cw, h - 0.35, CAB, handle='r' if i % 2 == 0 else 'l')
    if top == 'crock':
        G.lathe('porcelain', -0.3, h, -0.12, [(.07, 0), (.08, .16), (.07, .16), (.06, .02)], '#c8b890')
        for i in range(6): a = i * 1.1; G.rod('wood_light', (-0.3, h + 0.05, -0.12), (-0.3 + math.cos(a) * .07, h + 0.34, -0.12 + math.sin(a) * .07), 0.008, n=4); G.ball('wood_light', -0.3 + math.cos(a) * .075, h + 0.36, -0.12 + math.sin(a) * .075, 0.025, n=6, sy=1.4, sz=0.4)
        G.box('wood_light', 0.15, h, 0.02, 0.4, 0.025, 0.28, bev=0.008); bowl(G, 0.4, h, -0.15, 0.1, '#6a8a9a')
        for i in range(3): G.ball('satin', 0.1 + i * 0.07, h + 0.06, 0.03 * i - 0.03, 0.035, '#c8402a', n=8)
    if top == 'canisters':
        for i in range(4): jar(G, -0.7 + i * 0.17, h, -0.18, 0.07, 0.26 - i * 0.04, '#d8c8a0')
        G.lathe('chrome', 0.15, h, -0.1, [(.09, 0), (.1, .08), (.06, .17), (.02, .19), (0, .21)]); G.tube('chrome', [(0.23, h + 0.06, -0.1), (0.3, h + 0.15, -0.1)], 0.015)
        G.soft('chrome', 0.55, h, -0.12, 0.28, 0.18, 0.16, None, 0.04); bowl(G, 0.1, h, 0.15, 0.14, '#e0d8c0')
        G.box('steel', -0.5, h, 0.12, 0.4, 0.012, 0.28)
        for i in range(6): G.ball('paint', -0.62 + (i % 3) * 0.12, h + 0.015, 0.06 + (i // 3) * 0.12, 0.04, '#b07a40', n=8, sy=0.3)
    if top == 'pots':
        pot(G, -0.35, h, -0.05, 0.14, 0.18, 'satin', '#b85a2a'); pot(G, 0.05, h, -0.1, 0.1, 0.1); G.box('wood_mid', 0.4, h, -0.15, 0.14, 0.2, 0.2, bev=0.01)
        for i in range(3): bowl(G, 0.4, h + i * 0.03, 0.12, 0.1, '#c8a060')
    if top == 'corner': jar(G, 0, h, -0.1, 0.09, 0.3, '#7a9a8a')


@item('uppercab')
def _(G, w, h, d, o):
    G.box('satin', 0, 0, 0, w, h, d, CAB); n = max(1, round(w / 0.45)); cw = w / n
    for i in range(n): cabdoor(G, -w / 2 + cw * (i + .5), 0.01, d / 2, cw, h - 0.02, CAB, handle='r' if i % 2 == 0 else 'l')
    if o.get('calendar'): G.panel(decal('calendar'), 0.6, h / 2, d / 2 + 0.03, 0.3, 0.36)


@item('backsplash')
def _(G, w, h, d, o): G.quad('tilegreen', (-w / 2, 0, 0.012), (w / 2, 0, 0.012), (w / 2, h, 0.012), (-w / 2, h, 0.012), sub=0.5)


@item('walloven')
def _(G, w, h, d, o):
    G.box('satin', 0, 0, 0, w, 0.75, d, CAB); cabdoor(G, 0, 0.12, d / 2, w, 0.6, CAB)
    G.box('porcelain', 0, 0.75, 0, w, 0.8, d, bev=0.01); G.box('porcelain', 0, 1.55, -0.05, w, 0.4, d - 0.1, '#d8d0c0')
    G.box('blackp', 0, 0.85, d / 2, w - 0.2, 0.36, 0.01); G.panel('oven', 0, 1.03, d / 2 + 0.007, w - 0.3, 0.26)
    for k in range(2): G.box('iron', 0, 0.97 + k * 0.1, d / 2 + 0.008, w - 0.3, 0.008, 0.004)
    G.rod('chrome', (-0.25, 1.3, d / 2 + 0.04), (0.25, 1.3, d / 2 + 0.04), 0.012); G.box('blackp', 0, 1.4, d / 2, w - 0.1, 0.1, 0.01)
    for i in range(3):
        with G.at(-0.2 + i * 0.2, 1.45, d / 2, rx=pi / 2): G.cyl('chrome', 0, 0, 0, 0.025, 0.03, n=10)


@item('range')
def _(G, w, h, d, o):
    G.box('porcelain', 0, 0, 0, w, 0.92, d, bev=0.012); G.box('porcelain', 0, 0.92, -d / 2 + 0.04, w, 0.2, 0.08, bev=0.01)
    G.box('blackp', 0, 0.3, d / 2, w - 0.24, 0.26, 0.01); G.rod('chrome', (-0.3, 0.66, d / 2 + 0.04), (0.3, 0.66, d / 2 + 0.04), 0.012)
    for i in range(6):
        with G.at(-0.3 + i * 0.12, 0.8, d / 2, rx=pi / 2): G.cyl('blackp', 0, 0, 0, 0.025, 0.03, n=10)
    for sx in (-1, 1):
        for sz in (-1, 1): G.cyl('iron', sx * 0.19, 0.92, sz * 0.13 + 0.03, 0.1, 0.015, n=12); G.torus('iron', sx * 0.19, 0.94, sz * 0.13 + 0.03, 0.07, 0.008, n=10, k=4)
    pot(G, -0.19, 0.94, -0.1, 0.12, 0.16); pot(G, 0.19, 0.94, 0.16, 0.11, 0.1, 'satin', '#a84a2a'); pot(G, 0.19, 0.94, -0.1, 0.09, 0.12, 'steel', lid=False)
    G.box('cloth', 0.15, 0.42, d / 2 + 0.055, 0.2, 0.26, 0.015, '#c8b060')


@item('fridge')
def _(G, w, h, d, o):
    G.soft('satin', 0, 0.03, 0, w, h - 0.03, d, '#d8ccb0', 0.05)
    G.box('paint', 0, 1.2, d / 2, w - 0.04, 0.012, 0.01, '#4a4438')
    for y in (0.85, 1.28): G.box('chrome', -w / 2 + 0.08, y, d / 2 + 0.02, 0.03, 0.25, 0.04, bev=0.01)
    for i in range(34):
        with G.at(G.r(-0.25, 0.33), G.r(0.5, 1.65), d / 2 + 0.004, rz=G.r(-.5, .5)): G.cbox('gloss', 0, 0, 0, 0.035, 0.045, 0.01, G.pick(TOYS))
    for i in range(3):
        with G.at(G.r(-.2, .25), G.r(0.7, 1.5), d / 2 + 0.003, rz=G.r(-.1, .1)): G.panel(decal(f'drawing{i}'), 0, 0, 0, 0.18, 0.22)
    for i, c in enumerate(['#8a2a2a', '#2a4a7a', '#c8a040']):
        with G.at(0, h + i * 0.07, 0, ry=G.r(-.2, .2)): G.box('satin', 0, 0, 0, 0.55, 0.068, 0.36, c, bev=0.005)
    for i in range(3): bowl(G, 0.05, h + 0.21 + i * 0.04, 0, 0.14, '#e0e0d0')


@item('vasestand')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, h - 0.04, 0, w, 0.04, d, bev=0.01); legs(G, 'wood_dark', w, d, h - 0.04, 0.02, 0.04, turned=True); G.box('wood_dark', 0, 0.2, 0, w - 0.08, 0.02, d - 0.08)


@item('plaque')
def _(G, w, h, d, o):
    G.box('wood_dark', 0, 0, 0, w, h, d, bev=0.012); G.panel(decal('plaque'), 0, h / 2, d / 2 + 0.003, w - 0.05, h - 0.04)


@item('roundtable')
def _(G, w, h, d, o):
    r = w / 2; G.lathe('satin', 0, h - 0.035, 0, [(r - .01, 0), (r, .01), (r, .03), (r - .01, .035)], '#c8b898', n=28); G.torus('chrome', 0, h - 0.018, 0, r, 0.018, n=28)
    G.lathe('chrome', 0, 0, 0, [(.25, 0), (.24, .02), (.04, .06), (.035, h - .03)], n=16)
    k = r / 0.475
    G.lathe('glass', -0.2 * k, h, -0.2 * k, [(.06, 0), (.07, .03), (.05, .03), (.04, .01)], n=12); G.cyl('glassd', -0.2 * k, h, -0.2 * k, 0.06, 0.025, n=12)
    G.box('satin', -0.3 * k, h, 0.0, 0.06, 0.02, 0.09, '#c8c0a0'); mug(G, -0.15 * k, h, 0.25 * k, '#5a7a6a'); G.cyl('porcelain', 0.12 * k, h, 0.3 * k, 0.02, 0.08, n=8)


@item('dinette')
def _(G, w, h, d, o):
    for s in (-1, 1): G.tube('chrome', [(s * .19, 0, .19), (s * .19, .42, .19), (s * .19, .42, -.19), (s * .19, h, -.24)], 0.013); G.rod('chrome', (s * .19, 0, -.22), (s * .19, .42, -.19), 0.013)
    G.soft('hide', 0, 0.41, 0, 0.43, 0.06, 0.43, '#8a3a2a', 0.025)
    with G.at(0, 0.62, -0.22, rx=-0.1): G.soft('hide', 0, 0, 0, 0.42, 0.26, 0.05, '#8a3a2a', 0.02)


@item('stool')
def _(G, w, h, d, o):
    for i in range(4): a = i * pi / 2 + .78; G.rod('chrome', (math.cos(a) * .2, 0, math.sin(a) * .2), (math.cos(a) * .13, h - .05, math.sin(a) * .13), 0.012)
    G.torus('chrome', 0, 0.2, 0, 0.17, 0.01, n=16); G.lathe('hide', 0, h - 0.07, 0, [(.17, 0), (.19, .02), (.19, .05), (.16, .07), (0, .075)], '#8a3a2a', n=18)
