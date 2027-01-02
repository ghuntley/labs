"""Ships, machines and furniture for every set, modelled in Blender.
  blender -b --python props.py -- [ships|earth|space|bits ...] [preview]
Models stand on y=0 and face +z. Flying craft are centred on the origin."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import geo
from geo import hexc, norm
from kit import Model, export
from pack import args
from trees import crown, tuft, Cards

REG = {}
def model(group):
    def deco(f): REG.setdefault(group, []).append(f); return f
    return deco

OAK, WALNUT, CREAM, BRASS, IRON, GOLD, WHITE = '#b98a5c', '#6e4a30', '#e8e0cc', '#c9a04a', '#2c2c30', '#e8b848', '#f2f2ee'
AIR = dict(ground=False)


def legs(m, w, d, h, t=0.05, col=OAK, mat='wood', inset=0.06):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset)), (t, h, t), mat, col, 0.006)


def plate(m, at, r=0.12, col='#f0ece2'): m.lathe([(0, 0), (r * .6, 0), (r, 0.018), (r * .98, 0.022), (r * .6, 0.008), (0, 0.008)], at, 'gloss', col, 14)
def cup(m, at, col='#f0ece2', fill='#8a5a30', s=1.0):
    with m(at, sc=s):
        m.lathe([(0, 0), (0.03, 0), (0.045, 0.06), (0.04, 0.06), (0.03, 0.01), (0, 0.01)], mat='gloss', col=col, seg=12)
        m.cyl((0, 0.045, 0), 0.04, 0.004, 'gloss', fill, 10); m.ring((0.05, 0.032, 0), 0.016, 0.005, 'gloss', col, 10, 5, rot=(90, 0, 0))
def pint(m, at, fill=1.0):
    x, y, z = at
    m.cyl(at, 0.03, 0.13 * fill, 'gloss', '#6a2c0c', 10, r2=0.03 + 0.012 * fill)
    if fill > 0.5: m.cyl((x, y + 0.13 * fill, z), 0.042, 0.025, 'plain', '#f0e8d0', 10)
    m.cyl(at, 0.032, 0.16, 'clear', '#ffffff', 10, r2=0.044, caps=False)
def bottle(m, at, col='#2a5a30', s=1.0):
    m.lathe([(0, 0), (0.035, 0), (0.037, 0.18), (0.014, 0.24), (0.013, 0.3), (0, 0.3)], at, 'gloss', col, 8, sc=s)
def greeble(m, r, n, box, mat, cols, s=(0.5, 2.0), h=(0.2, 1.0), face='y'):
    """Scatter machinery over a face. box = (x0, x1, a0, a1, level)."""
    x0, x1, a0, a1, lv = box
    for _ in range(n):
        w, d, hh = r.uniform(*s), r.uniform(*s), r.uniform(*h); x, a = r.uniform(x0, x1), r.uniform(a0, a1); c = cols[r.integers(len(cols))]
        if face == 'y': m.box((x, lv + hh / 2, a), (w, hh, d), mat, c)
        elif face == '-y': m.box((x, lv - hh / 2, a), (w, hh, d), mat, c)
        elif face == 'x': m.box((lv + hh / 2 * np.sign(lv), a, x), (hh, d, w), mat, c)
        else: m.box((x, a, lv + hh / 2 * np.sign(lv)), (w, d, hh), mat, c)
def nozzle(m, at, r, L, col='#50545a', glow='#ff9040', rot=(-90, 0, 0)):
    with m(at, rot):
        m.lathe([(r * 0.7, 0), (r * 0.8, L * 0.4), (r, L), (r * 0.9, L), (r * 0.6, L * 0.5)], mat='steel', col=col, seg=16)
        m.cyl((0, L * 0.55, 0), r * 0.65, 0.02 * r, 'glow', glow, 16)
def fin(m, poly, th, at, rot, mat='hull', col=WHITE): m.prism(poly, th, mat, col, at, rot, bev=th * 0.3)


# ================================================================== ships
@model('ships')
def heart(m):
    """The Heart of Gold: a hundred and fifty metres of dazzling white running shoe."""
    secs = [(-20, 0.5, 0.5, 0.5, 1.0, 1.2), (-19.5, 3.6, 4.5, 2.6, 0.6, 1.3), (-17, 5.2, 6.4, 3.0, 0.4, 1.3), (-12, 5.8, 6.6, 3.2, 0.2, 1.3), (-6, 6.0, 5.4, 3.2, 0, 1.3),
            (2, 6.4, 3.8, 3.0, -0.2, 1.4), (10, 6.6, 2.6, 2.6, -0.4, 1.5), (16, 5.6, 1.9, 2.0, -0.2, 1.5), (20, 3.4, 1.2, 1.2, 0.3, 1.4), (21.5, 0.3, 0.2, 0.2, 0.6, 1.2)]
    m.hull(secs, 'hull', '#f4f4f0', 48, 40, uvs=1.5, soft=1.4)
    # gold sole stripe and swooping flank
    sole = [(z, w * 0.97, 0.3 * min(1, w / 3), b * 0.62, y - b * 0.45, sq) for z, w, t, b, y, sq in secs]
    m.hull(sole, 'steel', GOLD, 40, 32, soft=1.4)
    for s in (-1, 1):
        pts = [(s * w * 0.99, y + 0.6 + 2.6 * max(0, (-z - 2) / 16) ** 1.5, z) for z, w, *_r in secs[2:9] for y in [_r[2]]]
        m.tube(pts, [0.3, 0.4, 0.38, 0.3, 0.24, 0.16, 0.06], 'steel', GOLD, 8, n=20, flat=0.6, up=(1, 0, 0))
        # canopy glazing
        m.tube([(s * 4.6, 3.2, -9), (s * 5.0, 2.6, -4), (s * 4.9, 2.0, 1), (s * 3.6, 1.7, 6), (0, 1.75, 9)], [0.2, 0.7, 0.75, 0.6, 0.5], 'glass', '#18202c', 10, n=20, flat=0.6)
        nozzle(m, (s * 2.4, -0.2, -18.6), 1.5, 2.4, '#b8bcc0', '#ffc860')
        fin(m, [(0, 0), (7, 0), (1.5, 4.5), (-1, 4.5)], 0.4, (s * 5.6, -0.8, -17), (0, -90, 0))
        m.tube([(s * 6.2, -1.2, -14), (s * 8.6, -1.6, -17)], [1.6, 0.5], 'hull', '#f4f4f0', 10, flat=0.25)
        m.ball((s * 8.7, -1.6, -17), 0.3, 'glow', '#ff4030' if s > 0 else '#40ff80', 8)
    # the little gold box at the heart
    m.rbox((0, 6.75, -13), (1.6, 1.0, 1.6), 0.15, 'steel', GOLD)
    m.box((0, 6.8, -13), (1.7, 0.12, 1.7), 'glow', '#ffd070')
    for i in range(5): m.tube([(-2.2 + i * 0.1, 5.75 - i * 0.42, -8 + i * 2.2), (0, 6.0 - i * 0.42, -7.6 + i * 2.2), (2.2 - i * 0.1, 5.75 - i * 0.42, -8 + i * 2.2)], 0.12, 'steel', GOLD, 6, n=8)
    m.bake = dict(ground=False, dist=4)


@model('ships')
def vogonship(m):
    """A Vogon constructor ship: a vast yellow slab."""
    r = np.random.default_rng(5); Y, Y2, D = '#d8a820', '#b88a18', '#4a4438'
    m.box((0, 0, 0), (40, 14, 22), 'hull2', Y, 0.6, uvs=2)
    m.box((0, 8, -1), (30, 3, 16), 'hull2', Y2, 0.4, uvs=2); m.box((-6, 11, -2), (10, 4, 9), 'hull2', Y, 0.3, uvs=2)
    m.box((0, -7.6, 0), (34, 1.6, 17), 'hull2', D, 0.3, uvs=2); m.box((0, -8.45, 0), (14, 0.2, 9), 'plain', '#050505')
    for x in range(-18, 19, 6): m.box((x, 0, 0), (1.2, 15, 23), 'hull2', Y2, 0.2, uvs=2)
    for y in (-4, 4): m.box((0, y, 0), (40.8, 0.8, 22.8), 'hull2', D, uvs=2)
    greeble(m, r, 40, (-18, 18, -5.5, 5.5, 11), 'hull2', [Y, Y2, D], (1, 4), (0.3, 1.5), 'z'); greeble(m, r, 30, (-18, 18, -5.5, 5.5, -11), 'hull2', [Y, Y2, D], (1, 4), (0.3, 1.5), 'z')
    greeble(m, r, 30, (-14, 14, -8, 6, 9.5), 'hull2', [Y, Y2, D], (1, 4), (0.5, 3)); greeble(m, r, 16, (-9, 9, -5, 5, 20), 'hull2', [Y2, D], (1, 4), (0.5, 2), 'x'); greeble(m, r, 16, (-9, 9, -5, 5, -20), 'hull2', [Y2, D], (1, 4), (0.5, 2), 'x')
    for i in range(14):
        for z in (-11.1, 11.1):
            if r.random() < 0.7: m.box((-17 + i * 2.6, 1.5 * (1 if i % 2 else -1), z), (1.4, 0.6, 0.3), 'glow', '#ffb040')
    for x in (-14, -8, 8, 14):
        for z in (-6, 6): m.cyl((x, -8.6, z), 1.2, 0.3, 'glow', '#ff8030', 12)
    for x in (-8, -4): m.cyl((x, 13, -2), 0.3, 8, 'steel', D, 6); m.ball((x, 21, -2), 0.5, 'glow', '#ff3020', 6)
    m.bake = dict(ground=False, dist=6, rays=8)


@model('ships')
def boat(m):
    """Zaphod's sun-powered ion-drive speedboat."""
    m.hull([(-4, 0.2, 0.1, 0.1, 0, 2), (-3.9, 1.5, 0.4, 0.4, 0, 2), (-1, 1.6, 0.5, 0.5, 0, 1.8), (2, 1.2, 0.45, 0.45, 0.05, 1.5), (4, 0.5, 0.25, 0.25, 0.15, 1.3), (4.8, 0.02, 0.02, 0.02, 0.2, 1)], 'gloss', '#f4f0e8', 28, 24)
    m.hull([(-3.95, 1.52, 0.08, 0.12, 0.05, 2), (-1, 1.63, 0.08, 0.12, 0.05, 1.8), (2, 1.23, 0.08, 0.12, 0.1, 1.5), (4, 0.52, 0.06, 0.08, 0.2, 1.3), (4.7, 0.02, 0.02, 0.02, 0.25, 1)], 'gloss', '#ff6a10', 20, 20)
    m.rbox((0, 0.45, -1.0), (2.2, 0.2, 2.6), 0.08, 'leather', '#c03020')
    m.rbox((0, 0.85, -2.2), (2.2, 0.8, 0.3), 0.12, 'leather', '#c03020', rot=(-12, 0, 0))
    for s in (-1, 1):
        m.rbox((s * 1.1, 0.7, -1.1), (0.25, 0.5, 2.3), 0.1, 'leather', '#c03020')
        fin(m, [(0, 0), (2.2, 0), (0.3, 1.3), (-0.4, 1.3)], 0.12, (s * 1.3, 0.3, -3.9), (0, -90, 0), 'gloss', '#ff6a10')
        nozzle(m, (s * 0.8, 0, -3.9), 0.35, 0.5, '#c0c0c0', '#60c0ff')
    m.ball((0, 0.5, 0.7), (1.1, 0.6, 0.9), 'clear', '#a0d0ff', 16)
    m.box((0, 0.5, 2.2), (1.2, 0.04, 1.4), 'glass', '#203060', rot=(4, 0, 0))
    m.mark('seat', (0, 0.5, -1.7)); m.bake = AIR


@model('ships')
def aircar(m):
    """Slartibartfast's aircar, like an upturned fish bowl."""
    m.lathe([(0, -0.9), (1.2, -0.85), (2.2, -0.5), (2.6, -0.1), (2.6, 0.1), (2.3, 0.25), (0, 0.25)], mat='steel', col='#c8ccd4', seg=40, sc=(1, 1, 1.35))
    m.ring((0, 0, 0), 2.6, 0.07, 'glow', '#80c0ff', 48, 6, sc=(1, 1, 1.35))
    m.cyl((0, -0.95, 0), 1.0, 0.06, 'glow', '#80c0ff', 24)
    m.lathe([(2.3, 0.2), (2.25, 0.8), (1.9, 1.5), (1.2, 2.0), (0, 2.2)], mat='clear', col='#c0e0ff', seg=32, sc=(1, 1, 1.35))
    for s in (-1, 1):
        m.rbox((s * 0.7, 0.5, -0.2), (0.8, 0.3, 0.8), 0.12, 'leather', '#806050'); m.rbox((s * 0.7, 1.0, -0.6), (0.8, 1.0, 0.2), 0.1, 'leather', '#806050', rot=(-10, 0, 0))
        m.mark('seat' + ('L' if s > 0 else 'R'), (s * 0.7, 0.62, -0.2))
    m.rbox((0, 0.7, 1.3), (1.8, 0.5, 0.5), 0.15, 'gloss', '#30343c'); m.quad((0, 0.96, 1.3), 1.4, 0.3, 'panel', rot=(-90, 0, 0), uv=(0, 0.75, 1, 1))
    m.bake = AIR


@model('ships')
def scooter(m):
    """Young Zaphod's souped-up tri-jet scooter."""
    m.hull([(-2.2, 0.1, 0.1, 0.1, 0, 1.2), (-2.1, 0.5, 0.4, 0.35, 0, 1.3), (-0.5, 0.6, 0.45, 0.4, 0, 1.3), (1.2, 0.45, 0.5, 0.3, 0.1, 1.2), (2.6, 0.15, 0.15, 0.1, 0.1, 1), (2.9, 0.01, 0.01, 0.01, 0.1, 1)], 'gloss', '#c02080', 20, 16)
    m.rbox((0, 0.5, -0.7), (0.6, 0.2, 1.2), 0.08, 'leather', '#302020')
    m.ball((0, 0.55, 0.9), (0.4, 0.4, 0.7), 'clear', '#a0ffd0', 12)
    m.tube([(-0.6, 0.9, 0.3), (0, 0.8, 0.5), (0.6, 0.9, 0.3)], 0.04, 'steel', '#cccccc', 6)
    for x, y in ((-0.9, -0.2), (0.9, -0.2), (0, -0.6)):
        m.tube([(x, y, -1.8), (x, y, 0.6)], [0.28, 0.2], 'steel', '#d0a040', 12); nozzle(m, (x, y, -1.8), 0.3, 0.4, '#806040', '#60ff90')
    for s in (-1, 1): fin(m, [(0, 0), (1.4, 0), (0.2, 1.0)], 0.08, (s * 0.9, 0, -1.8), (0, -90, 0), 'gloss', '#f0c020')
    m.mark('seat', (0, 0.55, -0.8)); m.bake = AIR


@model('ships')
def cruiser(m):
    """The shark-like police cruiser from Blagulon Kappa."""
    G, D = '#4e6e60', '#2e423a'
    m.hull([(-14, 0.6, 0.8, 0.6, 0.5, 1), (-10, 1.8, 2.0, 1.6, 0.3, 1.1), (-3, 3.6, 3.4, 2.6, 0, 1.2), (4, 3.6, 3.2, 2.4, 0, 1.2), (10, 2.4, 2.0, 1.6, -0.2, 1.2), (14, 0.9, 0.7, 0.7, -0.4, 1.1), (15.5, 0.05, 0.05, 0.05, -0.5, 1)], 'hull2', G, 36, 28, uvs=1.2)
    fin(m, [(-4, 0), (3, 0), (-3, 6), (-5, 6)], 0.6, (0, 2.6, -2), (0, -90, 0), 'hull2', D)
    fin(m, [(-1, 0), (2, 0), (-3, 6), (-4, 6)], 0.5, (0, 0.8, -12.5), (0, -90, 0), 'hull2', D); fin(m, [(-1, 0), (2, 0), (-2, -3.5), (-3, -3.5)], 0.5, (0, 0.2, -12.5), (0, -90, 0), 'hull2', D)
    for s in (-1, 1):
        m.tube([(s * 3, -1.2, 3), (s * 6, -2.2, 0), (s * 8.5, -3, -3)], [2.2, 1.4, 0.3], 'hull2', D, 10, n=8, flat=0.15)
        for i in range(4): m.box((s * (3.62 - i * 0.02), 0.2, 3.5 - i * 0.9), (0.15, 2.2, 0.3), 'plain', '#101614', rot=(15, 0, 0))
        m.ball((s * 1.9, 0.6, 10.5), (0.4, 0.3, 0.9), 'glass', '#101820', 10)
        nozzle(m, (s * 1.6, 0.2, -10.5), 0.9, 1.5, '#30383a', '#101010')
    m.box((0, 3.3, 3), (1.6, 0.4, 0.6), 'glass', '#203050', 0.1)
    m.bake = AIR


@model('ships')
def missile(m):
    m.lathe([(0, 0), (0.5, 0), (0.55, 0.3), (0.55, 4.5), (0.4, 5.6), (0.15, 6.3), (0, 6.5)], (0, 0, -3), 'gloss', '#d8d8d0', 16, rot=(90, 0, 0))
    m.cyl((0, 0, 0.8), 0.57, 0.4, 'gloss', '#c02020', 16, rot=(90, 0, 0)); m.cyl((0, 0, -3.05), 0.4, 0.1, 'glow', '#ffa040', 12, rot=(90, 0, 0))
    for i in range(4): fin(m, [(0, 0), (1.4, 0), (0.3, 1.0), (0, 1.0)], 0.08, (0, 0, -3), (0, -90, 45 + i * 90), 'gloss', '#c02020')
    m.bake = AIR


@model('ships')
def freighter(m):
    """An Arcturan megafreighter."""
    r = np.random.default_rng(11)
    m.box((0, 0, 0), (8, 8, 120), 'hull2', '#707880', 0.5, uvs=2)
    for i in range(10):
        z = -45 + i * 9
        for sx in (-1, 1):
            for sy in (-1, 1):
                if r.random() < 0.85: m.box((sx * 9, sy * 5, z), (10, 9, 8), 'corrugated', ['#a04a30', '#3a6a8a', '#b08a30', '#5a7a50', '#808890'][r.integers(5)], 0.3, uvs=2)
    m.hull([(58, 14, 10, 10, 0, 2), (70, 12, 9, 8, 0, 2), (80, 5, 4, 4, 0, 1.6), (82, 0.5, 0.5, 0.5, 0, 1)], 'hull2', '#9098a0', 12, 20, uvs=2)
    m.box((0, 5, 76), (14, 1.5, 4), 'glow', '#80c0ff', rot=(20, 0, 0))
    m.box((0, 0, -62), (30, 22, 14), 'hull2', '#606870', 1, uvs=2)
    for x in (-9, 0, 9):
        for y in (-5, 5): nozzle(m, (x, y, -69), 4, 6, '#404448', '#60a0ff')
    for i in range(12): m.ball((0, 4.3, -50 + i * 9), 0.6, 'glow', '#ff4030', 6)
    m.bake = dict(ground=False, dist=10, rays=6)


def warship(m, col, glow, seed):
    r = np.random.default_rng(seed)
    m.hull([(-6, 0.5, 0.3, 0.3, 0, 2), (-5.8, 2.4, 1.0, 0.8, 0, 2), (-1, 2.2, 1.1, 0.8, 0, 1.8), (4, 1.0, 0.6, 0.5, 0, 1.6), (7, 0.1, 0.1, 0.1, 0, 1)], 'hull2', col, 14, 12, uvs=0.5)
    m.box((0, 1.3, -3), (1.2, 1.0, 2.0), 'hull2', col, 0.1, taper=(0.7, 0.7)); m.box((0, 1.5, -2.05), (0.8, 0.2, 0.2), 'glow', glow)
    for s in (-1, 1):
        m.tube([(s * 2, 0, -3), (s * 4.5, -0.4, -4.5)], [1.4, 0.5], 'hull2', col, 6, flat=0.15); m.tube([(s * 4.5, -0.4, -5), (s * 4.5, -0.4, -1)], 0.15, 'steel', '#606060', 6)
        nozzle(m, (s * 1.1, 0, -5.8), 0.6, 0.8, '#404040', glow)
    greeble(m, r, 8, (-1.2, 1.2, -1, 3, 0.7), 'hull2', [col, '#505050'], (0.3, 0.8), (0.2, 0.5))
    m.bake = dict(ground=False, rays=6)
@model('ships')
def warship1(m): warship(m, '#8a4a50', '#ff5080', 1)
@model('ships')
def warship2(m): warship(m, '#4a6a8a', '#50c0ff', 2)


@model('ships')
def asteroid(m):
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), 28, 18); r = np.random.default_rng(3)
    d = 1 + 0.22 * geo.noise3(v * 1.2, 3) + 0.08 * geo.noise3(v * 3.5, 4) + 0.03 * geo.noise3(v * 9, 5)
    for _ in range(10):
        c = norm(r.normal(size=3)); k = r.uniform(0.2, 0.45); q = np.linalg.norm(v - c, axis=1) / k
        d -= 0.12 * np.clip(1 - q * q, 0, 1); d += 0.04 * np.exp(-((q - 1) / 0.15) ** 2)
    v = v * d[:, None] * [5, 4, 4.5]
    m.raw((v, t, u), 'cragrock', uvs=0.8, cols=np.clip(hexc('#a09890') * (0.6 + 0.5 * (d - 0.7))[:, None], 0, 1)); m.bake = dict(ground=False, dist=2)


@model('ships')
def debris(m):
    r = np.random.default_rng(8)
    for i in range(7):
        p = r.uniform(-3, 3, 3); m.box(p, (r.uniform(2, 6), r.uniform(0.3, 1.5), r.uniform(2, 5)), 'hull2', ['#808890', '#a06040', '#606870'][i % 3], 0.1, rot=tuple(r.uniform(0, 180, 3)))
    m.ball((0, 0, 0), 0.8, 'glow', '#ff6020', 8); m.bake = dict(ground=False, rays=6)


@model('ships')
def seastack(m):
    v, t, u = geo.lathe([(7, -4), (6.5, 0), (5.5, 4), (5, 9), (4.2, 13), (3, 16), (1.2, 17.5), (0, 18)], 24)
    k = 1 + 0.25 * geo.noise3(v * 0.15, 2) + 0.1 * geo.noise3(v * 0.6, 3) + 0.05 * np.sin(v[:, 1] * 1.5)
    v = v * np.stack([k, np.ones_like(k), k], 1)
    m.raw((v, t, u), 'cragrock', uvs=1.5, cols=np.clip(hexc('#c8a888') * (0.55 + 0.03 * v[:, 1])[:, None], 0, 1)); m.bake = dict(ground=False, dist=5, rays=8)


@model('ships')
def scaffold(m):
    """A gantry of the Magrathean factory floor."""
    C = '#8a9098'
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 4, 0, sz * 4), (0.8, 80, 0.8), 'steel', C)
    for i in range(-5, 5):
        y = i * 8
        for s in (-1, 1):
            m.box((0, y, s * 4), (8, 0.5, 0.5), 'steel', C); m.box((s * 4, y, 0), (0.5, 0.5, 8), 'steel', C)
            m.box((0, y + 4, s * 4), (0.3, 11, 0.3), 'steel', C, rot=(0, 0, 45 * (1 if i % 2 else -1)))
        m.ball((4, y, 4), 0.6, 'glow', '#ffc060', 6)
    m.bake = dict(ground=False, rays=4)


@model('ships')
def hoop(m):
    m.ring((0, 0, 0), 1, 0.06, 'gloss', '#ff5040', 40, 8, rot=(90, 0, 0)); m.bake = AIR


@model('ships')
def buoy(m):
    m.lathe([(0, -1), (1.2, -0.5), (1.3, 0.5), (0.5, 1.5), (0.2, 5), (0, 5)], mat='gloss', col='#e04020', seg=14)
    m.cyl((0, 2, 0), 0.5, 0.8, 'gloss', '#f0f0f0', 12, r2=0.42); m.ball((0, 5.2, 0), 0.4, 'glow', '#ffd040', 8); m.bake = AIR


# ================================================================== Earth
def gable(m, w, d, h, rise, wall, wcol, roof='rooftile', rcol='#ffffff', over=0.4):
    m.box((0, h / 2, 0), (w, h, d), wall, wcol)
    m.prism([(-d / 2, 0), (d / 2, 0), (0, rise)], w, wall, wcol, (0, h, 0), (0, 90, 0))
    L = math.hypot(d / 2, rise); a = math.degrees(math.atan2(rise, d / 2))
    for s in (-1, 1):
        ext = L + over; cz = s * (d / 4 + over / 2 * math.cos(math.radians(a))); cy = h + rise / 2 - over / 2 * math.sin(math.radians(a)) + 0.08
        m.box((0, cy, cz), (w + over * 2, 0.16, ext), roof, rcol, rot=(s * a, 0, 0))
        m.box((0, h - 0.15, s * (d / 2 + over * 0.8)), (w + over * 2, 0.18, 0.06), 'wood', '#e8e4dc')


def win(m, x, y, z, w=1.0, h=1.4, ry=0, lit=False, trim='#eeeae0'):
    with m((x, y, z), (0, ry, 0)):
        m.quad((0, 0, 0.03), w, h, 'glow' if lit else 'glass', '#c88a40' if lit else '#28323e')
        for s in (-1, 1): m.box((s * w / 2, 0, 0.05), (0.1, h + 0.1, 0.1), 'wood', trim); m.box((0, s * h / 2, 0.06), (w + 0.16, 0.1, 0.12), 'wood', trim)
        m.box((0, 0, 0.05), (0.06, h, 0.05), 'wood', trim); m.box((0, h * 0.2, 0.05), (w, 0.06, 0.05), 'wood', trim)
        m.box((0, -h / 2 - 0.08, 0.1), (w + 0.3, 0.08, 0.22), 'concrete', '#b0aca4')


@model('earth')
def cottage(m):
    """Arthur's house: squat, squarish, built of brick, with four front windows of displeasing proportions."""
    W, D, H = 8, 7, 5.2
    gable(m, W, D, H, 2.2, 'brick', '#ffffff')
    m.box((0, -0.4, 0), (W + 0.1, 1.2, D + 0.1), 'concrete', '#8a847c')
    win(m, -2.3, 1.6, D / 2, 1.7, 1.3); win(m, 2.4, 1.7, D / 2, 1.2, 1.5); win(m, -2.0, 4.0, D / 2, 1.1, 1.0); win(m, 1.9, 3.95, D / 2, 1.8, 1.15)
    win(m, W / 2, 3.9, 0.5, 1.0, 1.1, 90); win(m, -W / 2, 1.7, -1, 1.2, 1.2, -90); win(m, 1.5, 1.7, -D / 2, 1.4, 1.2, 180); win(m, -1.5, 4, -D / 2, 1.2, 1.1, 180)
    m.box((0.2, 1.05, D / 2 + 0.03), (0.95, 2.1, 0.08), 'wood', '#4a6a50'); m.box((0.2, 2.15, D / 2 + 0.06), (1.15, 0.12, 0.12), 'wood', '#eeeae0')
    for s in (-1, 1): m.box((0.2 + s * 0.53, 1.05, D / 2 + 0.06), (0.1, 2.1, 0.12), 'wood', '#eeeae0')
    m.box((0.2, 2.5, D / 2 + 0.4), (1.6, 0.1, 0.8), 'rooftile', '#ffffff', rot=(12, 0, 0)); m.box((0.2, 0.0, D / 2 + 0.4), (1.5, 0.3, 0.8), 'concrete', '#a09a90')
    m.ball((0.55, 1.05, D / 2 + 0.1), 0.04, 'steel', BRASS, 6)
    m.box((2.6, 6.6, -0.8), (0.9, 2.6, 0.7), 'brick'); m.box((2.6, 7.95, -0.8), (1.05, 0.12, 0.85), 'concrete', '#908a80')
    for x in (2.4, 2.8): m.cyl((x, 8, -0.8), 0.13, 0.4, 'plain', '#a0583a', 8)
    m.cyl((-W / 2 - 0.05, 0, D / 2 + 0.08), 0.05, H, 'plain', '#303030', 6)


@model('earth')
def rubble(m):
    r = np.random.default_rng(4)
    v, t, u = geo.ellipsoid((0, 0, 0), (4.5, 1.3, 4), 20, 10); v = v * (1 + 0.2 * geo.noise3(v * 0.8, 1))[:, None]; v[:, 1] = np.maximum(v[:, 1], -0.3)
    m.raw((v, t, u), 'brick', '#c0a8a0')
    for i in range(70):
        a, d = r.uniform(0, 6.28), math.sqrt(r.random()) * 5.2; y = max(0.05, 1.25 * (1 - (d / 4.6) ** 2))
        m.box((math.cos(a) * d, y, math.sin(a) * d * 0.9), (0.24, 0.08, 0.12) if i % 3 else (0.7, 0.4, 0.25), 'brick', '#e0c8c0', rot=tuple(r.uniform(-40, 40, 3)))
    for i in range(10):
        a = r.uniform(0, 6.28); d = r.uniform(0.5, 3.5)
        m.box((math.cos(a) * d, 1.0 - d * 0.2, math.sin(a) * d), (0.15, 0.2, r.uniform(2, 4)), 'planks', '#c0a890', rot=(r.uniform(-30, 30), r.uniform(0, 180), 0))
    m.box((-3, 1.2, -2.5), (2.5, 2.6, 0.3), 'brick', rot=(0, 10, 0)); m.prism([(-1.25, 0), (1.25, 0), (0.4, 0.6), (-0.3, 0.3), (-1.25, 1.1)], 0.3, 'brick', '#ffffff', (-3, 2.5, -2.5), (0, 10, 0))
    m.box((1.5, 1.0, 2.2), (0.95, 0.08, 2.0), 'wood', '#4a6a50', rot=(20, 30, 8))
    for i in range(6): m.box((r.uniform(-3, 3), 0.9, r.uniform(-3, 3)), (1.4, 0.1, 1.0), 'rooftile', rot=tuple(r.uniform(-35, 35, 3)))


@model('earth')
def bulldozer(m):
    Y, D, K = '#e8b010', '#2a2a2c', '#3a3834'
    for s in (-1, 1):
        x = s * 1.25
        m.rbox((x, 0.55, 0), (0.7, 1.1, 4.0), 0.5, 'plain', K, n=4)
        for i in range(22):  # tread cleats
            a = i / 22; L = 2.9; per = 2 * L + math.pi * 1.1; q = a * per
            if q < L: z, y, ang = -L / 2 + q, 1.1, 0
            elif q < L + math.pi * 0.55: th = (q - L) / 0.55; z, y, ang = L / 2 + 0.55 * math.sin(th), 0.55 + 0.55 * math.cos(th), math.degrees(th)
            elif q < 2 * L + math.pi * 0.55: z, y, ang = L / 2 - (q - L - math.pi * 0.55), 0.0, 0
            else: th = (q - 2 * L - math.pi * 0.55) / 0.55; z, y, ang = -L / 2 - 0.55 * math.sin(th), 0.55 - 0.55 * math.cos(th), math.degrees(th)
            m.box((x, y, z), (0.74, 0.07, 0.1), 'steel', '#5a5650', rot=(ang, 0, 0))
        for z in (-1.45, -0.7, 0, 0.7, 1.45): m.cyl((x + s * 0.33, 0.55 if abs(z) > 1 else 0.35, z), 0.42 if abs(z) > 1 else 0.25, 0.06, 'gloss', Y, 14, rot=(0, 0, -90 * s))
        m.box((s * 1.75, 0.6, 1.0), (0.18, 0.3, 3.4), 'gloss', Y, 0.03)
        m.tube([(s * 0.8, 1.9, 1.2), (s * 1.1, 1.2, 2.9)], 0.09, 'steel', '#c0c0c0', 8)
        m.box((s * 0.85, 2.4, -1.7), (0.1, 1.6, 0.1), 'gloss', Y); m.box((s * 0.85, 2.4, -0.2), (0.1, 1.6, 0.1), 'gloss', Y)
    m.box((0, 1.1, 0), (1.8, 1.0, 3.8), 'gloss', Y, 0.06)
    m.box((0, 1.85, 0.9), (1.5, 0.9, 2.0), 'gloss', Y, 0.1, seg=2)
    m.box((0, 1.6, 1.92), (1.2, 1.1, 0.05), 'plain', D)
    for i in range(8): m.box((0, 1.15 + i * 0.13, 1.95), (1.15, 0.04, 0.04), 'steel', '#707070')
    for s in (-1, 1):
        for i in range(6): m.box((s * 0.76, 1.9, 0.3 + i * 0.22), (0.03, 0.5, 0.08), 'plain', D)
    m.cyl((0.45, 2.3, 1.2), 0.08, 1.0, 'steel', '#404040', 8)
    m.box((0, 3.25, -0.95), (2.0, 0.12, 1.9), 'gloss', Y, 0.04); m.box((0, 1.9, -1.2), (0.7, 0.5, 0.6), 'leather', '#303030', 0.05); m.box((0, 2.3, -1.5), (0.7, 0.7, 0.12), 'leather', '#303030', 0.04)
    m.box((0, 2.4, -0.2), (1.6, 1.5, 0.03), 'clear', '#c0d0d8')
    # blade
    prof = [(0, 0), (0.25, 0.05), (0.05, 0.5), (0.0, 0.9), (0.1, 1.3), (0.3, 1.6), (0.15, 1.65), (-0.12, 1.3), (-0.2, 0.9), (-0.15, 0.45)]
    m.prism([(-a, b) for a, b in prof], 4.0, 'gloss', Y, (0, 0.02, 3.0), (0, 90, 0))
    m.box((0, 0.08, 3.15), (4.0, 0.16, 0.2), 'steel', '#8a8478')
    for x in (-1.4, -0.5, 0.5, 1.4): m.box((x, 0.8, 2.8), (0.1, 1.3, 0.25), 'gloss', Y)
    m.box((0, 1.2, -2.1), (1.6, 0.8, 0.5), 'gloss', Y, 0.05); m.box((0, 0.6, -2.5), (0.2, 1.2, 0.3), 'steel', '#505050', rot=(-20, 0, 0))
    m.ball((0, 3.4, -0.95), 0.1, 'glow', '#ff8010', 8)


@model('earth')
def inn(m):
    """The Horse and Groom."""
    gable(m, 12, 7, 5.4, 2.6, 'plaster', '#e8dcc0', 'shingle', '#707078')
    m.box((0, 0.0, 0), (12.1, 1.6, 7.1), 'stone')
    for x in (-4, -1.8, 1.8, 4): win(m, x, 1.8, 3.5, 1.3, 1.2, lit=True, trim='#3a2a20'); win(m, x, 4.2, 3.5, 1.0, 1.1, trim='#3a2a20')
    m.box((0, 1.1, 3.53), (1.3, 2.2, 0.1), 'darkwood'); m.box((0, 3.0, 3.56), (5, 0.6, 0.08), 'wood', '#2a4a34')
    for x in (-4.5, 4.5): m.box((x, 7.2, 0), (1, 3, 0.8), 'brick')
    m.cyl((7.5, 0, 5), 0.08, 4, 'darkwood', '#ffffff', 8); m.box((7.0, 3.8, 5), (1.2, 0.08, 0.08), 'darkwood'); m.box((6.9, 3.2, 5), (0.9, 1.0, 0.06), 'wood', '#8a2a20')


@model('earth')
def village(m):
    gable(m, 7, 5.5, 4.6, 2.2, 'stone', '#ffffff', 'shingle', '#808088')
    for x in (-2, 2): win(m, x, 1.6, 2.75, 1.1, 1.2); win(m, x, 3.6, 2.75, 1.0, 1.0)
    m.box((0, 1.0, 2.78), (0.9, 2.0, 0.08), 'wood', '#7a3028'); m.box((-2.5, 6.4, 0), (0.8, 2.2, 0.7), 'stone'); m.box((0, -0.5, 0), (7.1, 1.2, 5.6), 'stone')


@model('earth')
def church(m):
    gable(m, 14, 7, 6, 4, 'stone', '#ffffff', 'shingle', '#606068')
    m.box((-9, 7, 0), (5, 14, 5), 'stone'); m.cyl((-9, 14, 0), 3.2, 9, 'shingle', '#606068', 4, r2=0, rot=(0, 45, 0))
    for x in (-4, 0, 4): m.box((x, 3.2, 3.52), (1.2, 3, 0.1), 'glass', '#202830')
    m.box((0, -1, 0), (14, 2, 7), 'stone'); m.box((-9, -1, 0), (5, 2, 5), 'stone')


@model('earth')
def hedge(m):
    r = np.random.default_rng(2)
    m.rbox((0, 0.7, 0), (4, 1.5, 1.1), 0.4, 'plain', '#2c3a1c', n=2)
    for i in range(5): crown(m, (-1.6 + i * 0.8, 0.8, 0), (0.7, 0.8, 0.7), 'oak', 12, 1.1, i + 3, (0.8, 0.95, 0.75))
    m.bake = dict(rays=4)


@model('earth')
def barrier(m):
    for x in (-1, 1): m.box((x, 0.5, 0), (0.08, 1.0, 0.08), 'wood', '#dddddd'); m.box((x, 0.04, 0), (0.1, 0.08, 0.6), 'wood', '#dddddd')
    for i in range(8): m.box((-1.05 + i * 0.3, 0.85, 0.06), (0.3, 0.25, 0.04), 'plain', '#c02020' if i % 2 else '#f0f0f0')
    m.ball((1, 1.08, 0), 0.08, 'glow', '#ff9010', 8)


@model('earth')
def cone(m):
    m.box((0, 0.02, 0), (0.4, 0.04, 0.4), 'plain', '#e05010'); m.cyl((0, 0.04, 0), 0.15, 0.7, 'gloss', '#f05a10', 12, r2=0.03); m.cyl((0, 0.35, 0), 0.1, 0.15, 'gloss', '#f0f0f0', 12, r2=0.075)


@model('earth')
def phonebox(m):
    R_ = '#b01818'
    m.box((0, 0.1, 0), (1.05, 0.2, 1.05), 'gloss', R_); m.box((0, 2.4, 0), (1.1, 0.3, 1.1), 'gloss', R_, 0.03); m.ball((0, 2.55, 0), (0.55, 0.18, 0.55), 'gloss', R_, 12)
    m.box((0, 1.2, 0), (0.9, 2.1, 0.9), 'glass', '#30383c')
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.46, 1.2, sz * 0.46), (0.12, 2.2, 0.12), 'gloss', R_)
    for k in range(4):
        with m(rot=(0, k * 90, 0)):
            for i in range(7): m.box((0, 0.6 + i * 0.24, 0.47), (0.85, 0.04, 0.04), 'gloss', R_)
            for x in (-0.2, 0.2): m.box((x, 1.35, 0.47), (0.04, 1.6, 0.04), 'gloss', R_)
            m.box((0, 0.4, 0.47), (0.9, 0.4, 0.05), 'gloss', R_); m.box((0, 2.38, 0.555), (0.6, 0.12, 0.02), 'glow', '#c8c0a0')


@model('earth')
def postbox(m):
    m.lathe([(0, 0), (0.3, 0), (0.3, 0.15), (0.26, 0.2), (0.26, 1.35), (0.31, 1.4), (0.28, 1.5), (0.15, 1.58), (0, 1.6)], mat='gloss', col='#b01818', seg=18)
    m.box((0, 1.2, 0.25), (0.25, 0.04, 0.05), 'plain', '#101010'); m.cyl((0, 0, 0), 0.305, 0.12, 'gloss', '#151515', 18)


@model('earth')
def bar(m):
    """A pub counter, four metres long, customers on +z."""
    m.box((0, 0.52, 0), (4, 1.04, 0.6), 'darkwood', '#ffffff', 0.02); m.box((0, 1.08, 0.05), (4.15, 0.07, 0.8), 'darkwood', '#e0c0a0', 0.02)
    for i in range(5): m.box((-1.6 + i * 0.8, 0.55, 0.31), (0.65, 0.7, 0.03), 'darkwood', '#c8a888', 0.01)
    m.tube([(-2, 0.2, 0.45), (2, 0.2, 0.45)], 0.025, 'steel', BRASS, 8)
    for x in (-1.5, 0, 1.5): m.tube([(x, 0.2, 0.3), (x, 0.2, 0.45)], 0.015, 'steel', BRASS, 6)
    for i, c in enumerate(('#e8e0c8', '#202020', '#8a2020')):
        x = -0.9 + i * 0.35; m.cyl((x, 1.11, -0.15), 0.04, 0.15, 'steel', BRASS, 8); m.tube([(x, 1.25, -0.15), (x, 1.6, -0.08)], [0.02, 0.03], 'gloss', c, 8); m.box((x, 1.48, -0.07), (0.06, 0.09, 0.01), 'plain', '#d8c080')
    pint(m, (0.5, 1.115, 0.2)); pint(m, (0.65, 1.115, 0.25)); pint(m, (1.3, 1.115, 0.1), 0.3)


@model('earth')
def backbar(m):
    r = np.random.default_rng(6)
    m.box((0, 0.45, 0), (3.6, 0.9, 0.5), 'darkwood', '#ffffff', 0.02); m.box((0, 1.6, -0.22), (3.6, 1.5, 0.05), 'mirror', '#a0a0a0')
    for x in (-1.8, -0.6, 0.6, 1.8): m.box((x, 1.6, -0.1), (0.08, 1.5, 0.3), 'darkwood')
    m.box((0, 2.38, -0.08), (3.8, 0.12, 0.4), 'darkwood', '#ffffff', 0.02)
    for y in (0.9, 1.35, 1.8):
        if y > 1: m.box((0, y - 0.02, -0.1), (3.6, 0.04, 0.28), 'darkwood')
        x = -1.7
        while x < 1.7:
            if min(abs(x - 0.6), abs(x + 0.6)) > 0.1: bottle(m, (x, y, -0.1 + r.uniform(-0.05, 0.05)), ['#2a5a30', '#7a4a18', '#c8c8b8', '#5a1818', '#a8782a', '#30406a'][r.integers(6)], r.uniform(0.8, 1.1))
            x += r.uniform(0.11, 0.2)


@model('earth')
def barstool(m):
    m.cyl((0, 0.7, 0), 0.19, 0.07, 'leather', '#a03020', 16); m.ring((0, 0.28, 0), 0.17, 0.012, 'steel', BRASS, 16, 5)
    for i in range(4): a = i * 1.5708 + 0.78; m.tube([(math.cos(a) * 0.2, 0, math.sin(a) * 0.2), (math.cos(a) * 0.13, 0.7, math.sin(a) * 0.13)], 0.02, 'darkwood', '#ffffff', 6)


@model('earth')
def pubtable(m):
    m.cyl((0, 0.72, 0), 0.4, 0.04, 'darkwood', '#ffffff', 20); m.cyl((0, 0, 0), 0.04, 0.72, 'steel', IRON, 8); m.lathe([(0.25, 0), (0.2, 0.04), (0.05, 0.12), (0, 0.12)], mat='steel', col=IRON, seg=12)
    pint(m, (0.12, 0.76, 0.05), 0.8); pint(m, (-0.15, 0.76, -0.1), 0.2)


@model('earth')
def peanuts(m):
    for i in range(6): m.rbox(((i % 3) * 0.09 - 0.09, 0.015 + (i // 3) * 0.03, (i % 2) * 0.03), (0.08, 0.025, 0.12), 0.01, 'gloss', '#d8a020' if i % 2 else '#c04020', rot=(0, i * 25, 0), n=1)


@model('earth')
def darts(m):
    m.box((0, 0, 0), (0.7, 0.7, 0.08), 'darkwood'); m.cyl((0, 0, 0.04), 0.23, 0.03, 'plain', '#1a1a1a', 20, rot=(90, 0, 0))
    m.ring((0, 0, 0.072), 0.17, 0.008, 'plain', '#b02020', 24, 4, rot=(90, 0, 0)); m.ring((0, 0, 0.072), 0.1, 0.008, 'plain', '#208040', 20, 4, rot=(90, 0, 0)); m.cyl((0, 0, 0.07), 0.015, 0.005, 'plain', '#b02020', 8, rot=(90, 0, 0))
    m.bake = AIR


@model('earth')
def cafetable(m):
    m.cyl((0, 0.73, 0), 0.42, 0.03, 'wood', '#d8b890', 24); m.cyl((0, 0, 0), 0.035, 0.73, 'steel', '#303030', 8); m.cyl((0, 0, 0), 0.25, 0.03, 'steel', '#303030', 16)
    plate(m, (0.05, 0.76, 0.2), 0.08); cup(m, (0.05, 0.77, 0.2))
    m.lathe([(0, 0), (0.06, 0), (0.1, 0.06), (0.09, 0.12), (0.04, 0.16), (0.015, 0.19), (0, 0.19)], (-0.15, 0.76, -0.05), 'gloss', '#6a8aa8', 14)
    m.tube([(-0.07, 0.82, -0.05), (0.0, 0.88, -0.05), (0.02, 0.92, -0.05)], [0.02, 0.012, 0.01], 'gloss', '#6a8aa8', 6)
    m.cyl((0.15, 0.76, -0.15), 0.04, 0.08, 'gloss', '#f0f0f0', 10)


@model('earth')
def newspaper(m):
    m.box((0, 0.008, 0), (0.3, 0.015, 0.4), 'plain', '#e4e0d4', rot=(0, 12, 0))
    with m(rot=(0, 12, 0)):
        m.box((0, 0.017, -0.15), (0.25, 0.002, 0.04), 'plain', '#202020')
        for i in range(3):
            for j in range(8): m.box((-0.09 + i * 0.09, 0.017, -0.08 + j * 0.03), (0.07, 0.002, 0.012), 'plain', '#8a8a88')


@model('earth')
def napkin(m):
    m.box((0, 0.004, 0), (0.16, 0.006, 0.16), 'plain', '#ffffff', rot=(0, -15, 0)); m.tube([(-0.05, 0.015, 0.03), (0.08, 0.015, -0.04)], 0.006, 'gloss', '#2040c0', 6)


@model('earth')
def cafecounter(m):
    m.box((0, 0.5, 0), (3, 1.0, 0.65), 'wood', '#7a9a8a', 0.02); m.box((0, 1.02, 0), (3.1, 0.05, 0.75), 'marble', '#e8e4dc', 0.01)
    m.box((-0.6, 1.27, 0), (1.2, 0.45, 0.5), 'clear', '#ffffff'); m.box((-0.6, 1.5, 0), (1.22, 0.03, 0.52), 'steel', '#c0c0c0')
    for i, c in enumerate(('#5a3020', '#e8c8a0', '#d08090')):
        x = -1.0 + i * 0.4; plate(m, (x, 1.05, 0), 0.15); m.cyl((x, 1.06, 0), 0.12, 0.1, 'plain', c, 14); m.cyl((x, 1.16, 0), 0.122, 0.02, 'gloss', '#f8f4ec', 14)
    m.rbox((0.8, 1.27, -0.05), (0.6, 0.45, 0.4), 0.05, 'steel', '#c8c8c8'); m.box((0.8, 1.35, 0.16), (0.5, 0.1, 0.02), 'gloss', '#a02020')
    for i in range(3): cup(m, (0.65 + i * 0.15, 1.5, -0.05), fill='#f0ece2')


@model('earth')
def payphone(m):
    m.box((0, 0, 0.08), (0.3, 0.5, 0.16), 'gloss', '#404850', 0.02); m.box((0.04, 0.05, 0.165), (0.12, 0.16, 0.01), 'steel', '#c0c0c0')
    m.rbox((-0.09, 0.02, 0.2), (0.06, 0.26, 0.06), 0.02, 'gloss', '#151515'); m.tube([(-0.09, -0.1, 0.2), (-0.12, -0.5, 0.18), (-0.05, -0.25, 0.1)], 0.01, 'steel', '#888888', 5, n=8)
    m.bake = AIR


@model('earth')
def kettle(m):
    m.lathe([(0, 0), (0.1, 0), (0.11, 0.05), (0.09, 0.15), (0.05, 0.19), (0, 0.2)], mat='steel', col='#d0d0d0', seg=16)
    m.tube([(0.08, 0.08, 0), (0.15, 0.13, 0), (0.17, 0.18, 0)], [0.025, 0.018, 0.014], 'steel', '#d0d0d0', 8)
    m.tube([(-0.07, 0.16, 0), (0, 0.3, 0), (0.07, 0.16, 0)], 0.012, 'plain', '#202020', 6, n=8)
    m.cyl((0.22, 0, 0.05), 0.04, 0.1, 'gloss', '#c84a30', 10); m.cyl((0.22, 0.095, 0.05), 0.035, 0.01, 'gloss', '#3a2010', 10)


@model('earth')
def radio(m):
    m.rbox((0, 0.13, 0), (0.42, 0.26, 0.16), 0.03, 'wood', '#a07040'); m.box((-0.07, 0.13, 0.08), (0.22, 0.18, 0.01), 'linen', '#c8b890')
    m.box((0.12, 0.16, 0.081), (0.1, 0.06, 0.01), 'glow', '#a08040')
    for x in (0.09, 0.15): m.cyl((x, 0.07, 0.08), 0.018, 0.02, 'gloss', '#e8e0c8', 8, rot=(90, 0, 0))
    m.tube([(0.15, 0.26, -0.05), (0.3, 0.6, -0.05)], 0.004, 'steel', '#cccccc', 4)


@model('earth')
def basin(m):
    m.lathe([(0, 0), (0.12, 0), (0.08, 0.1), (0.07, 0.65), (0.2, 0.75), (0.28, 0.85), (0.26, 0.86), (0.15, 0.78), (0, 0.77)], mat='gloss', col='#f0f0ec', seg=20, sc=(1.1, 1, 0.85))
    for x in (-0.1, 0.1): m.cyl((x, 0.84, -0.17), 0.02, 0.08, 'steel', '#d0d0d0', 8)
    m.box((0, 1.5, -0.24), (0.6, 0.75, 0.03), 'wood', '#e0d8c8'); m.quad((0, 1.5, -0.22), 0.52, 0.67, 'mirror', '#e0e8f0')
    m.cyl((0.2, 0.85, -0.1), 0.03, 0.09, 'gloss', '#60a0c0', 8); m.tube([(0.2, 0.9, -0.1), (0.22, 1.02, -0.1)], 0.006, 'gloss', '#e04040', 4)


@model('earth')
def bathtub(m):
    m.rbox((0, 0.28, 0), (1.7, 0.56, 0.75), 0.08, 'gloss', '#e8ece8'); m.rbox((0, 0.55, 0), (1.5, 0.04, 0.58), 0.02, 'gloss', '#b8c4c4')
    m.box((0, 0.25, 0.38), (1.7, 0.5, 0.02), 'tiles', '#a8c8b8')
    for x in (-0.1, 0.1): m.cyl((-0.78, 0.56, x), 0.025, 0.08, 'steel', '#d0d0d0', 8)


@model('earth')
def railings(m):
    m.box((0, 1.0, 0), (3, 0.05, 0.06), 'gloss', '#e8e8e0'); m.box((0, 0.15, 0), (3, 0.04, 0.04), 'gloss', '#e8e8e0')
    for i in range(20): m.box((-1.425 + i * 0.15, 0.5, 0), (0.025, 1.0, 0.025), 'gloss', '#e8e8e0')
    m.box((-1.5, 0.55, 0), (0.08, 1.1, 0.08), 'gloss', '#e8e8e0')


@model('earth')
def beachhut(m):
    gable(m, 2.4, 2.6, 2.2, 0.8, 'siding', '#ffffff', 'shingle', '#606060', 0.15)
    m.box((0, 1.0, 1.32), (1.6, 1.9, 0.05), 'siding', '#d0d0d0'); m.box((0, 1.0, 1.35), (0.04, 1.9, 0.03), 'wood', '#ffffff')
    m.box((0, -0.1, 0.5), (2.6, 0.3, 3.8), 'planks')


@model('earth')
def pier(m):
    m.box((0, 5, -60), (10, 0.6, 120), 'planks')
    for z in range(0, -121, -8):
        for x in (-4.5, 0, 4.5): m.cyl((x, -6, z), 0.25, 11, 'steel', '#3a4044', 6, caps=False)
        m.box((0, 2, z), (12, 0.2, 0.2), 'steel', '#3a4044', rot=(0, 0, 30))
    for x in (-5, 5): m.box((x, 6.3, -60), (0.1, 0.1, 120), 'gloss', '#f0f0f0')
    m.box((0, 8.3, -110), (16, 6, 14), 'plaster', '#f0e8d8'); m.lathe([(6, 0), (5.5, 2), (4, 4), (1.5, 5.5), (0, 7)], (0, 11.3, -110), 'steel', '#6aa090', 20)
    m.bake = dict(ground=False, rays=4)


@model('earth')
def hotel(m):
    """A seaside terrace."""
    m.box((0, 6, 0), (16, 12, 10), 'plaster', '#f0e8d8'); m.box((0, 12.2, 0), (16.4, 0.5, 10.4), 'plaster', '#ffffff')
    for i in range(5):
        for j in range(3): win(m, -6 + i * 3, 2 + j * 3.6, 5, 1.4, 2.0)
    for j in (1, 2): m.box((0, j * 3.6 + 0.8, 5.6), (16, 0.15, 1.2), 'concrete', '#d8d8d0'); m.box((0, j * 3.6 + 1.8, 6.15), (16, 0.06, 0.06), 'steel', '#303840')
    m.box((0, 3.4, 6), (16, 0.1, 2.2), 'linen', '#c04040', rot=(15, 0, 0))
    m.bake = dict(rays=6)


@model('earth')
def palm(m):
    r = np.random.default_rng(7); H = 7
    pts = [(0.8 * (t ** 1.6), H * t, 0) for t in np.linspace(0, 1, 8)]
    m.tube(pts, np.linspace(0.28, 0.16, 8) * (1 + 0.06 * np.sin(np.arange(8) * 3)), 'bark', '#d8c8b0', 10, n=16)
    top = np.array(pts[-1])
    for i in range(11):
        a = i * 2.4; up = 0.9 - (i / 11) * 1.1; L = r.uniform(2.8, 3.6); d = np.array([math.cos(a), 0, math.sin(a)]); side = np.array([-d[2], 0, d[0]])
        spine = [top + d * L * t + [0, L * (up * t - 0.9 * t * t), 0] for t in np.linspace(0, 1, 9)]
        m.tube(spine, np.linspace(0.05, 0.01, 9), 'plain', '#6a7a30', 4, caps=False)
        V, T = [], []
        for k in range(1, 16):
            t = k / 16; p = spine[0] + d * L * t + [0, L * (up * t - 0.9 * t * t), 0]; w = 0.75 * math.sin(t * 3.0 + 0.2)
            for s in (-1, 1):
                tip = p + side * s * w + d * 0.35 - [0, 0.3 * w + 0.1, 0]; o = len(V)
                V += [p, p + d * 0.16, tip]; T += [[o, o + 1, o + 2], [o, o + 2, o + 1]]
        V = np.array(V); m.raw((V, np.array(T), np.zeros((len(V), 2))), 'plain', '#4a7a2a' if i % 2 else '#5a8a30', nrm=np.tile([0, 1, 0.], (len(V), 1)))
    for i in range(3): m.ball(top + [0.2 * math.cos(i * 2), -0.25, 0.2 * math.sin(i * 2)], 0.14, 'plain', '#5a4020', 8)
    m.bake = dict(rays=4)


@model('earth')
def parasol(m):
    m.cyl((0, 0, 0), 0.03, 2.4, 'wood', '#e0d0b0', 6)
    mod = lambda A, R_, Y: (R_ * (1 + 0.04 * np.cos(A * 12)), Y)
    m.lathe([(1.4, 1.9), (1.0, 2.2), (0, 2.5)], mat='linen', col='#ffffff', seg=24, mod=mod); m.lathe([(0, 2.48), (1.0, 2.18), (1.4, 1.88)], mat='linen', col='#e0e0e0', seg=24, mod=mod)
    m.lathe([(1.42, 1.75), (1.4, 1.9)], mat='linen', col='#ffffff', seg=48, mod=lambda A, R_, Y: (R_ * (1 + 0.03 * np.sin(A * 24)), Y))


@model('earth')
def cow(m):
    W_, B_ = '#f0ece4', '#202020'
    m.hull([(-1.1, 0.05, 0.05, 0.05, 1.1, 1.5), (-1.0, 0.38, 0.4, 0.4, 1.1, 1.6), (0, 0.45, 0.4, 0.48, 1.08, 1.5), (0.8, 0.38, 0.42, 0.42, 1.1, 1.5), (1.0, 0.05, 0.05, 0.05, 1.15, 1.2)], 'plain', W_, 16, 16)
    for p, s in (((0.3, 1.2, 0.2), (0.2, 0.3, 0.4)), ((-0.32, 1.1, -0.4), (0.18, 0.3, 0.35)), ((0.1, 1.42, -0.6), (0.3, 0.12, 0.3))): m.ball(p, s, 'plain', B_, 10)
    m.tube([(0, 1.2, 0.8), (0, 0.9, 1.25), (0, 0.55, 1.45)], [0.28, 0.2, 0.15], 'plain', W_, 10, n=6); m.ball((0, 0.48, 1.5), (0.14, 0.12, 0.14), 'plain', '#d8a0a0', 8)
    for s in (-1, 1):
        m.ball((s * 0.25, 0.95, 1.2), (0.12, 0.05, 0.07), 'plain', B_, 6)
        for z in (-0.75, 0.65): m.tube([(s * 0.22, 0.9, z), (s * 0.22, 0, z)], [0.12, 0.07], 'plain', W_, 8)


@model('earth')
def stumps(m):
    for x in (-0.11, 0, 0.11): m.cyl((x, 0, 0), 0.02, 0.72, 'wood', '#e8d0a0', 6)
    m.box((0, 0.73, 0), (0.24, 0.02, 0.02), 'wood', '#e8d0a0')


# ================================================================== aboard and beyond
@model('space')
def guidebook(m):
    """The Guide itself, an oversized calculator."""
    m.rbox((0, 0, 0), (0.6, 0.8, 0.08), 0.035, 'gloss', '#2a3038', n=3)
    m.rbox((0, 0, 0.035), (0.56, 0.76, 0.02), 0.01, 'gloss', '#3c4654', n=2)
    m.quad((0, 0.14, 0.047), 0.46, 0.36, 'screen', '#ffffff')
    for i in range(6):
        for j in range(3): m.rbox((-0.19 + i * 0.076, -0.14 - j * 0.07, 0.05), (0.058, 0.05, 0.02), 0.008, 'gloss', ['#d8d8d0', '#d8d8d0', '#e06030'][j] if i < 5 else '#40a060', n=1)
    m.bake = AIR


@model('space')
def shipseat(m):
    m.lathe([(0, 0), (0.28, 0), (0.25, 0.04), (0.07, 0.12), (0.06, 0.32), (0.2, 0.38), (0, 0.38)], mat='steel', col='#d8d8d8', seg=20)
    m.rbox((0, 0.42, 0.02), (0.6, 0.14, 0.58), 0.06, 'gloss', '#f0f0ec'); m.rbox((0, 0.49, 0.04), (0.48, 0.05, 0.46), 0.02, 'leather', '#e8a040')
    m.rbox((0, 0.85, -0.27), (0.6, 0.9, 0.14), 0.06, 'gloss', '#f0f0ec', rot=(-12, 0, 0)); m.rbox((0, 0.85, -0.2), (0.46, 0.7, 0.05), 0.02, 'leather', '#e8a040', rot=(-12, 0, 0))
    for s in (-1, 1): m.rbox((s * 0.32, 0.62, 0), (0.08, 0.07, 0.45), 0.03, 'gloss', '#f0f0ec'); m.box((s * 0.3, 0.52, -0.05), (0.04, 0.2, 0.1), 'steel', '#d0d0d0')


@model('space')
def wrappedseat(m):
    shipseat(m); m.rbox((0, 0.85, 0), (0.78, 1.0, 0.78), 0.2, 'clear', '#e0f0ff'); m.box((0.2, 1.0, 0.395), (0.15, 0.1, 0.005), 'plain', '#f0f0f0')


@model('space')
def shipconsole(m):
    m.rbox((0, 0.4, -0.1), (2.2, 0.8, 0.6), 0.15, 'gloss', WHITE)
    m.rbox((0, 0.85, 0.05), (2.4, 0.12, 0.95), 0.05, 'gloss', WHITE, rot=(12, 0, 0))
    m.quad((0, 0.915, 0.08), 2.1, 0.7, 'panel', rot=(-78, 0, 0), uv=(0, 0.5, 1.5, 1.0))
    m.box((0, 0.3, 0.205), (1.8, 0.04, 0.02), 'glow', '#c89030')
    m.rbox((0, 1.25, -0.35), (1.6, 0.6, 0.08), 0.04, 'gloss', '#e8e8e4', rot=(-10, 0, 0)); m.quad((0, 1.26, -0.305), 1.45, 0.48, 'screen', '#60c0ff', rot=(-10, 0, 0))


@model('space')
def nutrimatic(m):
    m.rbox((0, 0.95, 0), (0.9, 1.9, 0.6), 0.12, 'gloss', WHITE)
    m.box((0, 1.05, 0.29), (0.45, 0.45, 0.05), 'plain', '#202428'); m.box((0, 0.84, 0.36), (0.45, 0.03, 0.18), 'steel', '#c0c0c0')
    m.cyl((0, 0.855, 0.36), 0.035, 0.1, 'gloss', '#f0f0f0', 10, r2=0.045); m.cyl((0, 0.95, 0.36), 0.04, 0.01, 'gloss', '#8a9a50', 10)
    m.quad((0, 1.55, 0.305), 0.6, 0.3, 'screen', '#ffb040'); m.quad((0.33, 1.05, 0.305), 0.14, 0.4, 'panel', uv=(0, 0.75, 0.2, 1))
    m.box((0, 0.4, 0.305), (0.6, 0.05, 0.01), 'glow', '#c89030')


@model('space')
def shipdoor(m):
    m.rbox((0, 1.35, 0), (2.2, 2.7, 0.2), 0.08, 'gloss', '#d8d8d4'); m.rbox((0, 1.25, 0.08), (1.7, 2.4, 0.1), 0.04, 'gloss', '#f4f4f0')
    m.box((0, 1.25, 0.135), (0.02, 2.4, 0.01), 'plain', '#606060'); m.box((0, 2.55, 0.11), (1.2, 0.05, 0.02), 'glow', '#40c080')
    m.box((1.0, 1.3, 0.11), (0.08, 0.2, 0.02), 'glow', '#c89030')
    for s in (-1, 1): m.box((s * 0.4, 1.6, 0.135), (0.3, 0.5, 0.01), 'glass', '#304050')


@model('space')
def bunk(m):
    m.rbox((0, 0.2, 0), (1.2, 0.4, 2.2), 0.12, 'gloss', WHITE); m.rbox((0, 0.45, 0), (1.05, 0.16, 2.05), 0.07, 'linen', '#e8e4dc')
    m.rbox((0, 0.58, -0.75), (0.7, 0.14, 0.4), 0.06, 'linen', '#ffffff'); m.cloth((0, 0.54, 0.35), 1.0, 1.3, 0.12, 'linen', '#d89040', 12, 0.015)
    m.rbox((0, 0.7, -1.1), (1.3, 1.4, 0.15), 0.07, 'gloss', WHITE); m.box((0, 1.2, -1.02), (0.9, 0.05, 0.02), 'glow', '#c8a060'); m.box((0, 0.08, 0), (1.22, 0.03, 2.0), 'glow', '#806030')


@model('space')
def lounge(m):
    m.rbox((0, 0.2, 0), (2.4, 0.4, 0.95), 0.18, 'gloss', WHITE); m.rbox((0, 0.42, 0.08), (2.1, 0.14, 0.75), 0.06, 'velvet', '#e08030')
    m.rbox((0, 0.65, -0.38), (2.4, 0.7, 0.25), 0.12, 'gloss', WHITE); m.rbox((0, 0.7, -0.24), (2.1, 0.45, 0.1), 0.05, 'velvet', '#e08030')
    for s in (-1, 1): m.rbox((s * 1.15, 0.5, 0), (0.22, 0.4, 0.95), 0.1, 'gloss', WHITE)


@model('space')
def podtable(m):
    m.lathe([(0, 0), (0.3, 0), (0.08, 0.15), (0.06, 0.6), (0.5, 0.72), (0.5, 0.76), (0, 0.76)], mat='gloss', col=WHITE, seg=28)
    m.cyl((0.15, 0.76, 0.1), 0.04, 0.1, 'gloss', '#e08030', 10); m.cyl((-0.2, 0.76, -0.05), 0.04, 0.1, 'gloss', '#f0f0f0', 10)


@model('space')
def mousecage(m):
    m.box((0, 0.03, 0), (0.5, 0.06, 0.3), 'gloss', '#e06030', 0.01)
    for i in range(11):
        x = -0.24 + i * 0.048; m.tube([(x, 0.05, -0.14), (x, 0.3, -0.14), (x, 0.3, 0.14), (x, 0.05, 0.14)], 0.004, 'steel', '#d0d0d0', 3, caps=False)
    for z in (-0.14, 0.14): m.tube([(-0.24, 0.3, z), (0.24, 0.3, z)], 0.005, 'steel', '#d0d0d0', 3)
    m.ring((0.1, 0.16, 0), 0.09, 0.008, 'gloss', '#f0c020', 16, 4, rot=(90, 0, 0), flat=4)


@model('space')
def bigbutton(m):
    m.lathe([(0, 0), (0.35, 0), (0.2, 0.1), (0.15, 0.9), (0.35, 1.0), (0.35, 1.08), (0, 1.08)], mat='gloss', col=WHITE, seg=24)
    m.lathe([(0.25, 1.08), (0.25, 1.14), (0.2, 1.2), (0, 1.22)], mat='glow', col='#c01810', seg=24)


@model('space')
def hatch(m):
    with m((0, 1.6, 0), (90, 0, 0)):
        m.cyl((0, 0, 0), 1.6, 0.2, 'steel', '#c8ccd0', 40); m.cyl((0, 0.2, 0), 1.3, 0.08, 'gloss', '#e8e8e4', 40); m.ring((0, 0.28, 0), 1.3, 0.04, 'glow', '#c89030', 40, 6)
        m.cyl((0, 0.28, 0), 0.35, 0.03, 'glass', '#101820', 20)
        for i in range(8): a = i * 0.785; m.box((math.cos(a) * 1.45, 0.22, math.sin(a) * 1.45), (0.2, 0.08, 0.12), 'steel', '#808890', rot=(0, -math.degrees(a), 0))


@model('space')
def cargo(m):
    m.rbox((0, 0.5, 0), (1.2, 1.0, 1.0), 0.08, 'hull', '#d8d8d4', n=2); m.box((0, 0.5, 0), (1.22, 0.1, 1.02), 'gloss', '#e08030')
    m.rbox((0.1, 1.3, 0), (0.8, 0.6, 0.7), 0.06, 'hull', '#c8ccd0', rot=(0, 15, 0), n=2)


@model('space')
def shiprib(m):
    """One arch of the Heart of Gold's corridor."""
    pts = [(-2.6, 0, 0), (-2.7, 1.4, 0), (-2.2, 2.8, 0), (-1.0, 3.5, 0), (1.0, 3.5, 0), (2.2, 2.8, 0), (2.7, 1.4, 0), (2.6, 0, 0)]
    m.tube(pts, 0.22, 'gloss', WHITE, 10, n=24, flat=0.7, up=(0, 0, 1))
    m.tube([(x * 0.93, y * 0.94, z) for x, y, z in pts[1:-1]], 0.04, 'glow', '#c8a060', 6, n=16)
    m.bake = dict(rays=4)


@model('space')
def holotable(m):
    m.lathe([(0, 0), (0.6, 0), (0.4, 0.2), (0.35, 0.7), (0.9, 0.85), (0.9, 0.95), (0.8, 0.95), (0, 0.9)], mat='gloss', col=WHITE, seg=32)
    m.cyl((0, 0.92, 0), 0.75, 0.02, 'glow', '#204060', 32); m.ring((0, 0.95, 0), 0.9, 0.02, 'steel', GOLD, 32, 6)


# ---- Vogon
VG, VD, VR = '#8a9070', '#4a4c40', '#c8b8a0'
@model('space')
def vogonseat(m):
    m.box((0, 0.25, 0), (1.4, 0.5, 1.2), 'hull2', VD, 0.05, uvs=0.4); m.rbox((0, 0.55, 0.05), (1.2, 0.2, 1.0), 0.08, 'leather', '#806040')
    m.box((0, 1.3, -0.55), (1.4, 1.8, 0.3), 'hull2', VG, 0.06, uvs=0.4); m.rbox((0, 1.2, -0.38), (1.1, 1.2, 0.15), 0.06, 'leather', '#806040')
    for s in (-1, 1): m.box((s * 0.72, 0.75, 0), (0.25, 0.3, 1.1), 'hull2', VG, 0.04, uvs=0.4); m.quad((s * 0.72, 0.905, 0.2), 0.2, 0.5, 'panel', rot=(-90, 0, 0), uv=(0, 0.75, 0.25, 1))
    for i in range(5): m.cyl((-0.6 + i * 0.3, 2.2, -0.55), 0.06, 0.4 + 0.2 * (2 - abs(i - 2)), 'rust', VR, 6, r2=0.01)


@model('space')
def poetrychair(m):
    m.box((0, 0.2, 0), (0.5, 0.4, 0.5), 'rust', VR, 0.03); m.box((0, 0.43, 0.02), (0.6, 0.08, 0.6), 'leather', '#605040', 0.02)
    m.box((0, 1.0, -0.3), (0.6, 1.2, 0.08), 'hull2', VD, 0.02, uvs=0.3)
    for s in (-1, 1):
        m.box((s * 0.33, 0.68, 0.05), (0.08, 0.06, 0.6), 'steel', '#707070'); m.box((s * 0.33, 0.55, 0.28), (0.05, 0.25, 0.05), 'steel', '#707070')
        m.ring((s * 0.33, 0.72, 0.2), 0.06, 0.015, 'leather', '#402010', 10, 4, rot=(90, 0, 0))
        m.tube([(s * 0.2, 1.5, -0.3), (s * 0.5, 1.9, -0.4), (s * 0.7, 1.0, -0.6), (s * 0.8, 0.03, -0.9), (s * 1.2, 0.03, -2)], 0.025, 'plain', '#202020' if s > 0 else '#602020', 5, n=12)
    m.tube([(0, 1.6, -0.3), (0, 1.95, -0.2), (0, 1.95, 0.05)], 0.04, 'steel', '#707070', 6, n=6)
    m.lathe([(0.2, 0), (0.2, 0.08), (0.12, 0.18), (0, 0.2)], (0, 1.72, 0.05), 'steel', '#8a8a80', 16)
    for i in range(6): a = i * 1.047; m.ball((math.cos(a) * 0.2, 1.76, 0.05 + math.sin(a) * 0.2), 0.025, 'glow', '#80ff40' if i % 2 else '#ff4020', 6)


@model('space')
def lectern(m):
    m.box((0, 0.6, 0), (0.7, 1.2, 0.5), 'hull2', VG, 0.04, taper=(0.8, 0.8), uvs=0.4); m.box((0, 1.25, 0), (1.0, 0.08, 0.7), 'rust', VR, 0.02, rot=(-20, 0, 0))
    m.box((0, 1.32, 0), (0.6, 0.06, 0.4), 'plain', '#d8d0a0', rot=(-20, 0, 0)); m.box((0, 0.7, 0.25), (0.4, 0.4, 0.03), 'steel', BRASS)


@model('space')
def vogonbank(m):
    m.box((0, 1.3, 0), (2.4, 2.6, 0.9), 'hull2', VG, 0.05, uvs=0.5); m.box((0, 0.5, 0.6), (2.4, 1.0, 0.5), 'hull2', VD, 0.04, uvs=0.5)
    m.quad((0, 1.01, 0.6), 2.2, 0.4, 'panel', '#c0d080', rot=(-90, 0, 0), uv=(0, 0.25, 1.5, 0.5))
    for i in range(3): m.box((-0.75 + i * 0.75, 1.75, 0.46), (0.65, 0.6, 0.06), 'plain', '#202018'); m.quad((-0.75 + i * 0.75, 1.75, 0.495), 0.55, 0.48, 'screen', '#90d040')
    m.quad((0, 2.3, 0.455), 2.2, 0.3, 'panel', '#d0c080', uv=(0, 0.75, 2, 1))
    for x in (-0.8, 0.6, 0.9): m.tube([(x, 2.6, 0), (x, 3.2, -0.1), (x, 3.5, -0.6)], 0.08, 'rust', VR, 8, n=6)


@model('space')
def pipes(m):
    for i, (y, r_) in enumerate(((0.3, 0.12), (0.6, 0.08), (0.85, 0.15), (1.2, 0.06))):
        m.tube([(-2, y, 0.2), (2, y, 0.2)], r_, 'rust' if i % 2 else 'grime', VR, 10, caps=False)
        for x in (-1.2, 0.4, 1.6): m.tube([(x - 0.04, y, 0.2), (x + 0.04, y, 0.2)], r_ * 1.3, 'steel', '#606058', 10)
    m.tube([(0.9, 0.85, 0.2), (0.9, 0.85, 0.5)], 0.04, 'steel', '#606058', 6); m.ring((0.9, 0.85, 0.5), 0.16, 0.025, 'gloss', '#a02010', 14, 5, rot=(90, 0, 0))
    for x in (-1.7, 1.0): m.box((x, 0.75, 0.08), (0.1, 1.4, 0.16), 'steel', '#404038')
    m.bake = AIR


@model('space')
def mattress(m):
    v, t, u = geo.rbox((0, 0.14, 0), (0.6, 0.14, 1.0), 0.12, 5); v = v + (0.03 * geo.noise3(v * 3, 2))[:, None]
    m.raw((v, t, u), 'linen', cols=np.clip(hexc('#a8a080') * (0.75 + 0.3 * geo.noise3(v * 2.5, 5))[:, None], 0, 1))
    m.cloth((0.1, 0.3, 0.3), 1.0, 0.9, 0.2, 'linen', '#7a5a48', 12, 0.05, 3)


@model('space')
def clutter(m):
    r = np.random.default_rng(3)
    m.box((0, 0.3, 0), (0.8, 0.6, 0.6), 'grime', '#c0c0a0', 0.03, rot=(0, 20, 0)); m.cyl((0.8, 0, 0.2), 0.3, 0.8, 'rust', VR, 14)
    m.lathe([(0, 0), (0.2, 0), (0.25, 0.1), (0.25, 0.3), (0.23, 0.3), (0.2, 0.05), (0, 0.05)], (0, 0.6, 0), 'steel', '#707068', 14)
    for i in range(8):
        a = r.uniform(0, 6.28); d = r.uniform(0.6, 1.2); p = (math.cos(a) * d, 0, math.sin(a) * d * 0.7)
        if i % 3 == 0: m.cyl(p, 0.05, 0.14, 'steel', '#a0a090', 8)
        elif i % 3 == 1: m.ball((p[0], 0.08, p[2]), (0.25, 0.1, 0.2), 'linen', ['#6a5a40', '#5a6040', '#704030'][i % 3 - 1 + (i % 2)], 8, bump=0.3, seed=i)
        else: bottle(m, p, '#4a5a20', 1.2)


@model('space')
def lightswitch(m):
    m.box((0, 0, 0.06), (0.3, 0.45, 0.12), 'rust', VR, 0.02); m.tube([(0, 0, 0.1), (0, 0.15, 0.3)], 0.02, 'steel', '#a0a0a0', 6); m.ball((0, 0.16, 0.31), 0.045, 'glow', '#ff3010', 8)
    m.tube([(0, 0.2, 0.05), (0, 1.6, 0.05)], 0.025, 'steel', '#505048', 6); m.bake = AIR


@model('space')
def blastdoor(m):
    m.box((0, 1.5, 0), (3.0, 3.0, 0.3), 'hull2', VD, 0.06, uvs=0.5); m.box((0, 1.35, 0.15), (2.2, 2.6, 0.15), 'hull2', '#c8a020', 0.05, uvs=0.5)
    for i in range(6): m.box((-0.9 + i * 0.36, 0.3, 0.23), (0.16, 0.5, 0.02), 'plain', '#151515', rot=(0, 0, 30))
    m.ring((0, 1.4, 0.3), 0.4, 0.04, 'steel', '#808080', 20, 6, rot=(90, 0, 0))
    for k in range(3): m.box((0, 1.4, 0.3), (0.8, 0.05, 0.05), 'steel', '#808080', rot=(0, 0, k * 60))
    m.ball((0, 2.85, 0.2), 0.1, 'glow', '#ff2010', 8)


@model('space')
def cagelamp(m):
    m.cyl((0, 0, 0), 0.02, 0.8, 'steel', '#303030', 5); m.lathe([(0.3, -0.2), (0.1, 0), (0, 0)], mat='grime', col='#c0c0a0', seg=14); m.lathe([(0, -0.01), (0.1, -0.01), (0.3, -0.21)], mat='plain', col='#a0a090', seg=14)
    m.ball((0, -0.2, 0), 0.08, 'glow', '#c0d080', 8); m.bake = AIR


# ---- lab
@model('space')
def submeson(m):
    m.box((0, 0.45, 0), (1.0, 0.9, 0.8), 'hull', '#8090a0', 0.04, uvs=0.4); m.quad((0, 0.5, 0.405), 0.8, 0.5, 'panel', uv=(0, 0.5, 0.8, 1))
    m.cyl((0, 0.9, 0), 0.3, 0.1, 'steel', '#c0c0c0', 20); m.cyl((0, 1.0, 0), 0.25, 0.6, 'clear', '#c0e0ff', 20, caps=False); m.cyl((0, 1.6, 0), 0.3, 0.08, 'steel', '#c0c0c0', 20)
    m.ball((0, 1.3, 0), (0.16, 0.13, 0.2), 'glow', '#c060a0', 12, bump=0.15)
    for i in range(3): m.ring((0, 1.15 + i * 0.15, 0), 0.27, 0.015, 'steel', '#d08040', 20, 5)


@model('space')
def goldbrick(m):
    m.box((0, 0.06, 0), (0.4, 0.12, 0.18), 'steel', '#ffc840', 0.01, taper=(0.85, 0.75))
    for i in range(6): a = i * 1.047; m.ball((math.cos(a) * 0.35, 0.25 + 0.1 * (i % 2), math.sin(a) * 0.35), 0.015, 'glow', '#ffd060', 6)


@model('space')
def generator(m):
    m.box((0, 0.15, 0), (0.6, 0.3, 0.4), 'steel', '#a0a8b0', 0.02); m.quad((0, 0.15, 0.205), 0.5, 0.2, 'panel', uv=(0.5, 0.75, 1, 1))
    for x in (-0.2, 0.2): m.cyl((x, 0.3, 0), 0.03, 0.4, 'steel', '#d08040', 8); m.ball((x, 0.72, 0), 0.06, 'steel', '#e0e0e0', 10)
    plate(m, (0.55, 0, 0.1), 0.09); cup(m, (0.55, 0.01, 0.1)); m.tube([(0.3, 0.15, 0), (0.45, 0.3, 0.05), (0.55, 0.06, 0.1)], 0.008, 'plain', '#c02020', 4, n=8)


@model('space')
def balloons(m):
    for i, c in enumerate(('#e03040', '#f0c020', '#3080e0', '#40b060', '#e060c0')):
        a = i * 1.3; p = (math.cos(a) * 0.35, 2.0 + 0.25 * (i % 3), math.sin(a) * 0.35)
        m.ball(p, (0.2, 0.25, 0.2), 'gloss', c, 12); m.tube([(0, 0, 0), (p[0] * 0.5, 1, p[2] * 0.5), (p[0], p[1] - 0.25, p[2])], 0.005, 'plain', '#eeeeee', 3, caps=False)


@model('space')
def bunting(m):
    pts = [(x, -0.5 * (1 - (x / 3) ** 2), 0) for x in np.linspace(-3, 3, 13)]; m.tube(pts, 0.01, 'plain', '#eeeeee', 3, caps=False)
    cols = ['#e03040', '#f0c020', '#3080e0', '#40b060', '#e060c0', '#f08020']
    for i in range(12):
        (x0, y0, _), (x1, y1, _) = pts[i], pts[i + 1]; v = np.array([[x0, y0, 0], [x1, y1, 0], [(x0 + x1) / 2, (y0 + y1) / 2 - 0.45, 0]])
        m.raw((v, [[0, 2, 1], [0, 1, 2]], np.zeros((3, 2))), 'plain', cols[i % 6], nrm=np.tile([0, 0, 1.], (3, 1)))
    m.bake = AIR


# ---- conservatory
@model('space')
def spiralstair(m):
    m.cyl((0, 0, 0), 0.1, 4.6, 'gloss', WHITE, 12); rail = []
    for i in range(18):
        a = i * 0.42; y = 0.22 * (i + 1)
        with m((0, y, 0), (0, math.degrees(a), 0)):
            m.prism([(-0.08, 0), (0.08, 0), (0.36, 1.3), (-0.36, 1.3)], 0.06, 'marble', '#f0ece4', (0, 0, 0), (90, 0, 0))
            m.cyl((0, 0, 1.25), 0.015, 0.95, 'steel', GOLD, 5)
        rail.append((math.sin(a) * 1.25, y + 0.95, math.cos(a) * 1.25))
    m.tube(rail, 0.03, 'steel', GOLD, 6, n=36)


@model('space')
def sundial(m):
    m.lathe([(0, 0), (0.5, 0), (0.5, 0.1), (0.3, 0.2), (0.18, 0.5), (0.22, 0.8), (0.45, 0.95), (0.45, 1.05), (0, 1.05)], mat='marble', col='#e8e4dc', seg=24)
    m.cyl((0, 1.05, 0), 0.4, 0.02, 'steel', GOLD, 24); m.prism([(0, 0), (0.35, 0), (0, 0.3)], 0.02, 'steel', GOLD, (0, 1.07, -0.15), (0, -90, 0))
    for i in range(12): a = i * 0.5236; m.box((math.cos(a) * 0.33, 1.075, math.sin(a) * 0.33), (0.03, 0.01, 0.03), 'glow', '#40c0ff' if i % 3 else '#ff8040')


@model('space')
def fountain(m):
    m.lathe([(0, 0), (1.6, 0), (1.6, 0.45), (1.45, 0.5), (1.4, 0.2), (0, 0.2)], mat='marble', col='#ece8e0', seg=40); m.cyl((0, 0.36, 0), 1.42, 0.02, 'gloss', '#3a90b0', 40)
    m.lathe([(0.2, 0.3), (0.12, 0.9), (0.6, 1.1), (0.6, 1.18), (0.1, 1.15), (0.08, 1.6), (0.25, 1.7), (0, 1.75)], mat='marble', col='#ece8e0', seg=24)


@model('space')
def wicker(m):
    m.lathe([(0, 0), (0.3, 0), (0.25, 0.3), (0.36, 0.42), (0, 0.42)], mat='linen', col='#c8a870', seg=18); m.cyl((0, 0.42, 0), 0.32, 0.08, 'linen', '#f0e8d8', 18)
    a = np.linspace(1.3, 2 * np.pi - 1.3, 17); f = np.linspace(0, 1, 5); A, F = np.meshgrid(a, f, indexing='ij')
    H = 0.25 + 0.4 * np.clip(-np.cos(A) + 0.3, 0, 1); R_ = 0.33 + 0.1 * F
    G = np.stack([np.sin(A) * R_, 0.4 + H * F, np.cos(A) * R_], -1); v, t, u = geo.grid(G); t = geo.outward(v, t, (0, 0.6, 0))
    m.raw((v, t, u), 'linen', '#c8a870'); m.raw((v * [0.96, 1, 0.96], t[:, ::-1], u), 'linen', '#b89860')
    m.tube(G[:, -1], 0.025, 'linen', '#b89860', 6)


@model('space')
def planter(m):
    m.lathe([(0, 0), (0.25, 0), (0.4, 0.5), (0.45, 0.55), (0.45, 0.62), (0, 0.58)], mat='gloss', col=WHITE, seg=18)
    tuft(m, 'fern', 4, 1.5, at=(0, 0.55, 0), lean=0.6); tuft(m, 'fern', 3, 1.1, at=(0.1, 0.55, 0.05), lean=0.9)


@model('space')
def glassarch(m):
    pts = [(10 * math.cos(a), 4 + 6 * math.sin(a), 0) for a in np.linspace(0, math.pi, 13)]
    m.tube([(10, 0, 0)] + pts + [(-10, 0, 0)], 0.12, 'gloss', WHITE, 6, n=30); m.bake = dict(rays=4)


# ---- Deep Thought and Magrathea
@model('space')
def deepthought(m):
    """Deep Thought's console: a wall of lamps around a single screen."""
    B, T_ = '#5a5048', '#c8a048'
    m.box((0, 0.2, 0), (8, 0.4, 2.4), 'marble', '#3a3430', 0.05); m.box((0, 3.4, -0.5), (7, 6, 1.2), 'hull', B, 0.1, uvs=0.8)
    m.box((0, 6.6, -0.5), (5, 0.6, 1.0), 'hull', B, 0.1, uvs=0.8); m.box((0, 7.3, -0.5), (2.4, 1.0, 0.8), 'steel', T_, 0.1, taper=(0.6, 0.8))
    m.box((0, 3.8, 0.12), (3.6, 2.6, 0.2), 'steel', T_, 0.06); m.quad((0, 3.8, 0.225), 3.2, 2.2, 'glass', '#0a0c10')
    for s in (-1, 1):
        for j in range(4): m.quad((s * 2.65, 2.0 + j * 1.15, 0.11), 1.3, 1.0, 'panel', uv=((j % 2) * 0.5, (j // 2) * 0.5, (j % 2) * 0.5 + 0.5, (j // 2) * 0.5 + 0.5))
        m.cyl((s * 3.7, 0.4, -0.3), 0.35, 6.5, 'steel', T_, 16)
        for y in (1.5, 3.5, 5.5): m.ring((s * 3.7, y, -0.3), 0.37, 0.06, 'steel', '#806030', 16, 6)
    m.box((0, 0.9, 0.7), (4.5, 1.0, 0.9), 'hull', B, 0.06, uvs=0.6); m.quad((0, 1.41, 0.75), 4.2, 0.7, 'panel', rot=(-90, 0, 0), uv=(0, 0.5, 3, 1))
    m.quad((0, 5.7, 0.11), 3.4, 0.8, 'panel', uv=(0, 0.75, 2, 1.25)); m.quad((0, 2.0, 0.11), 3.4, 0.6, 'panel', uv=(0, 0, 2.5, 0.5))
    m.mark('screen', (0, 3.8, 0.24))


@model('space')
def highchair(m):
    m.box((0, 0.44, 0), (0.6, 0.1, 0.6), 'velvet', '#803040', 0.03); legs(m, 0.6, 0.6, 0.42, 0.06, GOLD, 'steel')
    m.box((0, 1.05, -0.28), (0.6, 1.2, 0.08), 'steel', GOLD, 0.02); m.box((0, 1.05, -0.23), (0.46, 1.0, 0.04), 'velvet', '#803040', 0.01)
    for s in (-1, 1): m.box((s * 0.3, 0.7, 0), (0.06, 0.05, 0.55), 'steel', GOLD); m.box((s * 0.3, 0.58, 0.24), (0.05, 0.25, 0.05), 'steel', GOLD)


@model('space')
def bonechair(m):
    """A chair that looks as if it were made from the ribcage of a stegosaurus."""
    B = '#d8d0b8'
    m.tube([(0, 0.1, 0.3), (0, 0.35, 0), (0, 0.5, -0.35), (0, 1.1, -0.45), (0, 1.7, -0.3)], [0.05, 0.07, 0.08, 0.06, 0.03], 'plain', B, 8, n=14)
    for i in range(9):
        t = i / 8; y = 0.4 + t * 1.15; z = 0.1 - 0.5 * min(1, t * 3) + 0.1 * max(0, t - 0.6); w = 0.38 * math.sin(0.5 + t * 2.4)
        m.ball((0, y, z), 0.07 - 0.03 * t, 'plain', B, 8)
        for s in (-1, 1):
            if t < 0.3: m.tube([(0, y, z), (s * w, y + 0.05, z + 0.25), (s * w * 0.8, 0.0, z + 0.45)], [0.035, 0.03, 0.02], 'plain', B, 6, n=8)
            else: m.tube([(0, y, z), (s * w, y + 0.05, z + 0.1), (s * w * 1.1, y, z + 0.45)], [0.03, 0.025, 0.008], 'plain', B, 6, n=8)
    m.rbox((0, 0.45, 0.05), (0.5, 0.08, 0.5), 0.04, 'leather', '#806050')
    for s in (-1, 1): m.tube([(s * 0.35, 0.7, 0.1), (s * 0.3, 0.9, 0.5), (s * 0.6, 1.6, 0.8), (s * 0.8, 3.5, 0.6)], 0.008, 'plain', '#303030', 3, n=10, caps=False)


@model('space')
def papers(m):
    r = np.random.default_rng(5)
    for i in range(5):
        x, z, h = r.uniform(-0.5, 0.5), r.uniform(-0.4, 0.4), r.uniform(0.2, 0.8)
        for j in range(int(h / 0.06)): m.box((x + r.uniform(-0.03, 0.03), 0.03 + j * 0.06, z + r.uniform(-0.03, 0.03)), (0.4, 0.055, 0.3), 'plain', ['#e8e0c8', '#d8d0b8', '#a8c0d8', '#e0d0a0'][r.integers(4)], rot=(0, r.uniform(-25, 25) + i * 40, 0))
    for i in range(10): m.box((r.uniform(-1, 1), 0.005 + i * 0.002, r.uniform(-0.8, 0.8)), (0.3, 0.004, 0.22), 'plain', '#ece6d4', rot=(0, r.uniform(0, 180), 0))
    for i in range(4): m.tube([(-0.6 + i * 0.1, 0.05, 0.6), (-0.1 + i * 0.1, 0.05 + (i % 2) * 0.08, 0.9)], 0.04, 'plain', '#d8ccb0', 8)


@model('space')
def award(m):
    """A Perspex block set on a base of black wood."""
    m.box((0, 0.04, 0), (0.3, 0.08, 0.18), 'gloss', '#151515', 0.01); m.box((0, 0.26, 0), (0.22, 0.36, 0.1), 'clear', '#e0f0ff', 0.01)
    m.tube([(-0.08, 0.15, 0), (-0.02, 0.22, 0), (-0.05, 0.27, 0), (0.03, 0.3, 0), (0.0, 0.36, 0), (0.07, 0.4, 0)], 0.008, 'steel', GOLD, 4)
    m.box((0, 0.04, 0.092), (0.18, 0.04, 0.005), 'steel', GOLD)


@model('space')
def trophy(m):
    m.box((0, 0.05, 0), (0.2, 0.1, 0.2), 'marble', '#303030', 0.01)
    m.lathe([(0, 0.1), (0.07, 0.1), (0.02, 0.18), (0.02, 0.25), (0.1, 0.35), (0.11, 0.45), (0.1, 0.45), (0, 0.32)], mat='steel', col=GOLD, seg=16)
    for s in (-1, 1): m.ring((s * 0.11, 0.38, 0), 0.04, 0.01, 'steel', GOLD, 10, 4, rot=(90, 0, 0))


@model('space')
def plinth(m):
    m.box((0, 0.5, 0), (0.5, 1.0, 0.5), 'marble', '#e0dcd4', 0.02); m.box((0, 1.02, 0), (0.56, 0.04, 0.56), 'steel', GOLD, 0.01)


@model('space')
def glasstable(m):
    m.box((0, 0.78, 0), (1.8, 0.03, 0.8), 'clear', '#d0f0ff', 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl((sx * 0.8, 0, sz * 0.32), 0.02, 0.77, 'steel', '#d0d0d0', 8)


@model('space')
def earthmodel(m):
    m.lathe([(0, 0), (0.5, 0), (0.45, 0.1), (0.12, 0.3), (0.1, 0.8), (0.3, 0.95), (0, 0.95)], mat='steel', col=BRASS, seg=24)
    v, t, u = geo.ellipsoid((0, 1.6, 0), 0.65, 48, 24); m.raw((v, t, u), 'globe', uv='keep')
    m.ring((0, 1.6, 0), 0.75, 0.02, 'steel', BRASS, 48, 6, rot=(90, 0, 20))


@model('space')
def banquet(m):
    """A long glass table heaped with exotic food."""
    m.rbox((0, 0.78, 0), (4.4, 0.06, 1.6), 0.03, 'gloss', '#c8dce4', n=2); m.box((0, 0.74, 0), (4.3, 0.03, 1.5), 'glow', '#304850')
    for x in (-1.6, 1.6): m.lathe([(0, 0), (0.4, 0), (0.1, 0.2), (0.08, 0.6), (0.3, 0.75), (0, 0.75)], (x, 0, 0), 'steel', '#d8d8d8', 20)
    r = np.random.default_rng(9); y = 0.81
    for x in (-1.5, -0.5, 0.5, 1.5):
        for z in (-0.55, 0.55):
            plate(m, (x, y, z), 0.16); m.lathe([(0, 0), (0.04, 0), (0.008, 0.02), (0.008, 0.1), (0.045, 0.14), (0.04, 0.22)], (x + 0.22, y, z * 0.8), 'clear', '#ffffff', 10); m.cyl((x + 0.22, y + 0.13, z * 0.8), 0.035, 0.04, 'gloss', '#801030', 8)
    m.lathe([(0, 0), (0.3, 0), (0.36, 0.03), (0, 0.02)], (-0.9, y, 0), 'steel', GOLD, 20); m.ball((-0.9, y + 0.14, 0), (0.26, 0.14, 0.18), 'gloss', '#a0582a', 14)
    m.lathe([(0, 0), (0.1, 0), (0.05, 0.1), (0.3, 0.2), (0, 0.16)], (0.9, y, 0), 'steel', GOLD, 20)
    for i in range(12):
        a = i * 2.4; d = 0.2 * math.sqrt(i / 12); m.ball((0.9 + math.cos(a) * d, y + 0.25 + 0.12 * (1 - d / 0.2), math.sin(a) * d), r.uniform(0.05, 0.08), 'gloss', ['#e04030', '#f0a020', '#80c030', '#9040c0', '#30c0c0'][i % 5], 8)
    for x in (-1.9, 1.9, 0.0):
        m.lathe([(0, 0), (0.2, 0), (0.25, 0.08), (0, 0.05)], (x, y, 0), 'gloss', '#f0f0f0', 14); m.ball((x, y + 0.08, 0), (0.2, 0.07, 0.2), 'plain', ['#60a040', '#e8d8a0', '#c06080'][int(x + 2) % 3], 10, bump=0.2, seed=int(x * 10) + 30)
    for x in (-0.4, 0.4): m.cyl((x, y, -0.25), 0.02, 0.25, 'plain', '#f0ece0', 8); m.ball((x, y + 0.28, -0.25), (0.015, 0.03, 0.015), 'glow', '#ffa040', 6)


@model('space')
def tumbler(m):
    m.cyl((0, 0, 0), 0.035, 0.1, 'clear', '#ffffff', 12, r2=0.042, caps=False); m.cyl((0, 0.005, 0), 0.033, 0.04, 'gloss', '#c08030', 12, r2=0.036)


@model('space')
def transport(m):
    """A mouse's floating glass transport."""
    m.lathe([(0, -0.04), (0.12, -0.03), (0.16, 0), (0.15, 0.01), (0, 0.01)], mat='steel', col='#d8d8e0', seg=20); m.ring((0, 0, 0), 0.16, 0.008, 'glow', '#60c0ff', 24, 4)
    m.lathe([(0.14, 0.01), (0.13, 0.1), (0.08, 0.17), (0, 0.19)], mat='clear', col='#c0e0ff', seg=16); m.bake = AIR


@model('space')
def compbank(m):
    m.box((0, 1.1, 0), (3.0, 2.2, 1.0), 'hull', '#6a7480', 0.05, uvs=0.5); m.box((0, 2.25, 0), (3.1, 0.1, 1.1), 'steel', '#40464e', 0.02)
    for i in range(3):
        x = -1 + i
        m.quad((x, 1.6, 0.505), 0.85, 0.8, 'panel', uv=((i % 2) * 0.5, 0.5, (i % 2) * 0.5 + 0.5, 1)); m.quad((x, 0.6, 0.505), 0.85, 0.8, 'panel', uv=(0.5 - (i % 2) * 0.5, 0, 1 - (i % 2) * 0.5, 0.5))
        m.quad((x, 1.1, -0.505), 0.85, 1.6, 'panel', rot=(0, 180, 0), uv=(0, 0, 0.5, 1))
    for x in (-1.5, -0.5, 0.5, 1.5): m.box((x, 1.1, 0), (0.06, 2.2, 1.04), 'steel', '#40464e')


@model('space')
def wreckbank(m):
    r = np.random.default_rng(2)
    m.box((0, 0.6, 0), (3.0, 1.2, 1.0), 'hull2', '#3a3a3c', 0.05, uvs=0.5)
    for i in range(6): m.box((-1.25 + i * 0.5, 1.3 + r.uniform(0, 0.3), r.uniform(-0.1, 0.1)), (0.5, r.uniform(0.3, 0.9), 0.95), 'hull2', '#2e2e30', 0.05, rot=(r.uniform(-8, 8), 0, r.uniform(-10, 10)), uvs=0.5)
    for i in range(8): m.ball((r.uniform(-1.4, 1.4), 0.03, r.uniform(0.5, 1.3)), (r.uniform(0.2, 0.5), 0.05, r.uniform(0.2, 0.4)), 'steel', '#505050', 8, bump=0.3, seed=i)
    for i in range(6): m.box((r.uniform(-1.3, 1.3), r.uniform(0.3, 1.3), 0.51), (r.uniform(0.1, 0.4), 0.03, 0.02), 'glow', '#ff5010', rot=(0, 0, r.uniform(-40, 40)))


@model('space')
def mural(m):
    """An ancient mosaic of a world being built."""
    m.box((0, 1.6, 0), (4.4, 3.2, 0.2), 'sandstone', '#a09888', 0.03); m.quad((0, 1.6, 0.105), 4.0, 2.8, 'mosaic', '#c0b0a0', uv=(0, 0, 1.4, 1))
    with m((0, 1.6, 0.11), (90, 0, 0)):
        m.cyl((0, 0, 0), 0.8, 0.02, 'plain', '#3a6a8a', 28); m.ring((0, 0.02, 0), 1.05, 0.04, 'steel', GOLD, 36, 4, sc=(1.3, 0.4, 0.6))
        for s in (-1, 1): m.cyl((s * 1.5, 0, -0.8), 0.22, 0.02, 'glow', '#a06020', 16)
        for i in range(7): m.box((-1.6 + i * 0.53, 0.02, 1.15), (0.12, 0.03, 0.3), 'plain', '#c8b890')


@model('space')
def passage(m):
    m.box((0, 1.5, -0.3), (2.6, 3.0, 0.2), 'plain', '#030303')
    for s in (-1, 1): m.box((s * 1.6, 1.6, 0), (0.7, 3.4, 1.2), 'hull2', '#70747a', 0.08, uvs=0.6)
    m.box((0, 3.4, 0), (4.0, 0.7, 1.3), 'hull2', '#70747a', 0.08, uvs=0.6); m.box((0, 3.0, 0.3), (2.4, 0.06, 0.1), 'glow', '#406080')
    for i in range(3): m.box((0, -0.02 + 0.0, 0.8 + i * 0.5), (2.6, 0.06, 0.45), 'concrete', '#606060')


@model('space')
def spire(m):
    """A tower of the city around Deep Thought's square."""
    m.cyl((0, 0, 0), 8, 30, 'sandstone', '#e8d8c0', 16, r2=7, ); m.cyl((0, 30, 0), 8, 1.5, 'steel', GOLD, 16)
    m.lathe([(7, 31.5), (7.5, 35), (5, 41), (2, 45), (0.4, 50), (0, 56)], mat='steel', col='#4a90a0', seg=16)
    for j in range(4):
        for i in range(8):
            a = i * 0.785 + j * 0.39; m.box((math.sin(a) * 7.6 - 0, 6 + j * 6, math.cos(a) * 7.6), (1.6, 3.5, 0.6), 'glass', '#283848', rot=(0, math.degrees(a), 0))
    m.bake = dict(rays=4)


@model('space')
def arcade(m):
    m.box((0, 7, 0), (20, 14, 10), 'sandstone', '#f0e0c8'); m.box((0, 14.3, 0), (21, 0.8, 11), 'marble', '#f0ece4')
    for i in range(5):
        x = -8 + i * 4; m.box((x, 2.5, 5.02), (2.4, 5, 0.1), 'plain', '#3a3028'); m.cyl((x - 2, 0, 5.5), 0.4, 6, 'marble', '#f0ece4', 10)
        for j in range(2): m.box((x, 8.5 + j * 3.2, 5.02), (1.6, 2.2, 0.1), 'glass', '#283848')
    m.box((0, 6.2, 5.5), (20.4, 0.5, 1.6), 'marble', '#f0ece4'); m.bake = dict(rays=4)


@model('space')
def bystander(m):
    """A distant member of a crowd."""
    m.lathe([(0, 0), (0.25, 0), (0.22, 0.9), (0.26, 1.35), (0.1, 1.5), (0, 1.5)], mat='plain', col='#ffffff', seg=6)
    m.ball((0, 1.65, 0), 0.14, 'plain', '#e0b090', 6); m.tube([(0.2, 1.35, 0), (0.4, 1.9, 0)], 0.06, 'plain', '#ffffff', 4, caps=False)
    m.bake = dict(rays=2)


@model('space')
def banner(m):
    m.cyl((0, 0, 0), 0.08, 8, 'steel', GOLD, 6); m.drape((0.9, 5.5, 0), 1.6, 4.5, 'velvet', '#ffffff', 4, 0.08); m.ball((0, 8.1, 0), 0.18, 'steel', GOLD, 8)


@model('space')
def podium(m):
    m.cyl((0, 0, 0), 2.2, 0.3, 'marble', '#f0f0f0', 40); m.ring((0, 0.3, 0), 2.2, 0.04, 'glow', '#ff8020', 48, 6)
    m.lathe([(0, 0.3), (0.3, 0.3), (0.12, 0.6), (0.12, 1.2), (0.4, 1.4), (0, 1.42)], (0, 0, 0.9), 'gloss', WHITE, 20); m.cyl((0, 1.42, 0.9), 0.3, 0.01, 'glow', '#c06010', 20)


@model('space')
def hooloovoo(m):
    m.lathe([(0, 0), (0.4, 0), (0.15, 0.2), (0.1, 1.0), (0.3, 1.1), (0, 1.1)], mat='steel', col='#d0d0d0', seg=20)
    m.prism([(-0.3, 0), (0.3, 0), (0, 0.52)], 0.5, 'clear', '#80a0ff', (0, 1.2, 0)); m.prism([(-0.15, 0.08), (0.15, 0.08), (0, 0.34)], 0.3, 'glow', '#2040ff', (0, 1.2, 0))


@model('space')
def robocam(m):
    m.ball((0, 0, 0), 0.3, 'gloss', WHITE, 16); m.cyl((0, 0, 0.2), 0.15, 0.2, 'steel', '#303030', 14, rot=(90, 0, 0)); m.cyl((0, 0, 0.4), 0.11, 0.01, 'glass', '#203060', 14, rot=(90, 0, 0))
    m.ball((0.15, 0.22, 0.15), 0.04, 'glow', '#ff2010', 6); m.ring((0, 0, 0), 0.42, 0.025, 'steel', '#c0c0c0', 24, 5); m.bake = AIR


@model('space')
def bubble(m):
    m.cyl((0, 0, 0), 1.6, 0.15, 'steel', '#d0d0d0', 32); m.ball((0, 1.2, 0), 1.8, 'clear', '#d0f0ff', 24)
    with m((0, 0.15, 0), sc=0.9):
        m.rbox((0, 0.25, 0), (2.0, 0.4, 0.9), 0.15, 'leather', '#e03020'); m.rbox((0, 0.7, -0.35), (2.0, 0.7, 0.25), 0.12, 'leather', '#e03020')
        for s in (-1, 1): m.rbox((s * 0.95, 0.5, 0), (0.25, 0.4, 0.9), 0.1, 'leather', '#e03020')


@model('space')
def domehalf(m):
    A, Bq = np.meshgrid(np.linspace(0, np.pi, 25), np.linspace(0, np.pi / 2, 13), indexing='ij')
    v, t, u = geo.grid(np.stack([20 * np.cos(Bq) * np.sin(A), 16 * np.sin(Bq), 20 * np.cos(Bq) * np.cos(A)], -1)); t = geo.outward(v, t, (0, 0, 0))
    m.raw((v, t, u * [12, 3]), 'hull', '#f0f0ec', uv='keep'); m.raw((v * 0.98, t[:, ::-1], u * [12, 3]), 'hull', '#a0a0a0', uv='keep')
    m.bake = dict(rays=4, dist=6)


@model('space')
def landing(m):
    m.cyl((0, -1, 0), 26, 1.3, 'concrete', '#c8c4bc', 64); m.ring((0, 0.3, 0), 24, 0.2, 'glow', '#c89030', 96, 4); m.ring((0, 0.3, 0), 14, 0.15, 'plain', '#e08030', 64, 4)
    m.bake = dict(rays=2)


@model('space')
def whalefrag(m):
    v, t, u = geo.ellipsoid((0, 0.1, 0), (0.7, 0.25, 0.5), 12, 8); v = v * (1 + 0.3 * geo.noise3(v * 2, 6))[:, None]; m.raw((v, t, u), 'gloss', '#3a3a40')


# ================================================================== things to grab and dodge
@model('bits')
def key(m):
    m.rbox((0, 0, 0), (0.5, 0.32, 0.04), 0.02, 'gloss', '#f0f0f0', n=2); m.box((0, 0.08, 0.022), (0.5, 0.07, 0.005), 'glow', '#ff9020'); m.box((-0.14, -0.05, 0.022), (0.1, 0.08, 0.006), 'steel', GOLD); m.bake = AIR
@model('bits')
def doughnut(m):
    m.ring((0, 0, 0), 0.2, 0.1, 'plain', '#c88848', 20, 10, rot=(90, 0, 0)); m.ring((0, 0, 0.04), 0.2, 0.095, 'gloss', '#f080b0', 20, 8, rot=(90, 0, 0), flat=0.8)
    r = np.random.default_rng(1)
    for i in range(14): a = r.uniform(0, 6.28); d = r.uniform(0.15, 0.25); m.box((math.cos(a) * d, math.sin(a) * d, 0.115), (0.04, 0.012, 0.012), 'plain', ['#ffffff', '#40c0ff', '#ffe040'][i % 3], rot=(0, 0, r.uniform(0, 180)))
    m.bake = AIR
@model('bits')
def biro(m):
    with m(rot=(0, 0, 35)):
        m.cyl((0, -0.3, 0), 0.035, 0.5, 'clear', '#e0f0ff', 6); m.cyl((0, -0.3, 0), 0.012, 0.5, 'plain', '#2040c0', 5); m.cyl((0, 0.2, 0), 0.04, 0.16, 'gloss', '#2040c0', 8)
        m.cyl((0, -0.38, 0), 0.005, 0.08, 'steel', BRASS, 8, r2=0.035); m.box((0.05, 0.26, 0), (0.015, 0.14, 0.02), 'gloss', '#2040c0')
    m.bake = AIR
@model('bits')
def dish(m):
    with m(rot=(70, 0, 0), sc=2.4): plate(m, (0, 0, 0), 0.14); m.ring((0, 0.02, 0), 0.13, 0.006, 'steel', GOLD, 20, 4)
    m.bake = AIR
@model('bits')
def cell(m):
    m.cyl((0, -0.2, 0), 0.1, 0.4, 'glow', '#30c0ff', 12)
    for y in (-0.26, 0.2): m.cyl((0, y, 0), 0.12, 0.06, 'steel', '#a0a8b0', 12)
    for i in range(3): a = i * 2.09; m.box((math.cos(a) * 0.11, 0, math.sin(a) * 0.11), (0.02, 0.42, 0.02), 'steel', '#a0a8b0')
    m.bake = AIR
@model('bits')
def drone(m):
    m.ball((0, 0, 0), (0.45, 0.35, 0.45), 'gloss', '#e8e8e8', 16); m.ring((0, 0, 0), 0.5, 0.06, 'steel', '#404850', 24, 6)
    m.ball((0, 0.02, 0.38), (0.16, 0.1, 0.1), 'glow', '#ff2010', 10); m.ball((0, 0.38, 0), 0.08, 'glow', '#2060ff', 8)
    for s in (-1, 1): m.tube([(s * 0.3, -0.2, 0.1), (s * 0.4, -0.5, 0.3)], 0.04, 'steel', '#404850', 6)
    m.bake = AIR
@model('bits')
def fish(m):
    m.hull([(-0.4, 0.02, 0.04, 0.04, 0, 1), (-0.1, 0.1, 0.2, 0.18, 0, 1), (0.2, 0.11, 0.2, 0.18, 0, 1), (0.4, 0.05, 0.08, 0.1, -0.02, 1), (0.45, 0.01, 0.01, 0.01, -0.03, 1)], 'gloss', '#7a8a50', 12, 12)
    fin(m, [(0, 0), (0.25, 0.22), (0.18, 0), (0.25, -0.22)], 0.02, (0, 0, -0.36), (0, 90, 0), 'gloss', '#a06030')
    for s in (-1, 1): m.ball((s * 0.09, 0.06, 0.28), 0.045, 'gloss', '#f0e040', 8); m.ball((s * 0.125, 0.06, 0.29), 0.02, 'gloss', '#000000', 6)
    for i in range(5): m.cyl((-0.06 + i * 0.03, -0.12, 0.38), 0.012, 0.06, 'plain', '#ffffff', 4, r2=0)
    m.bake = AIR
@model('bits')
def babelfish(m):
    m.tube([(0, 0, -0.1), (0.02, 0.01, -0.03), (-0.01, 0, 0.04), (0, 0, 0.1)], [0.005, 0.025, 0.028, 0.012], 'glow', '#c0a010', 8, n=10); m.bake = AIR
@model('bits')
def friedegg(m):
    m.lathe([(0, 0), (0.3, 0), (0.28, 0.02), (0, 0.03)], mat='gloss', col='#f8f8f0', seg=16, mod=lambda A, R_, Y: (R_ * (1 + 0.12 * np.sin(A * 3 + 1)), Y)); m.ball((0.03, 0.03, 0), (0.1, 0.06, 0.1), 'gloss', '#f0a010', 10); m.bake = AIR
@model('bits')
def towel(m):
    m.rbox((0, 0.05, 0), (0.5, 0.1, 0.35), 0.04, 'linen', '#e8c040'); m.box((0.15, 0.05, 0), (0.05, 0.105, 0.355), 'linen', '#c84a30')


@model('bits')
def petunias(m):
    """A glazed bowl of petunias, seen close enough to count the petals."""
    r = np.random.default_rng(4)
    body = geo.spline([(0.11, 0.0), (0.13, 0.012), (0.2, 0.05), (0.255, 0.11), (0.285, 0.17), (0.29, 0.2)], 14)
    prof = [(0, 0.004), *map(tuple, body), (0.302, 0.208), (0.304, 0.22), (0.294, 0.228), (0.28, 0.222), (0.272, 0.19), (0, 0.17)]
    v, t, u = geo.lathe(prof, 48)
    A = np.arctan2(v[:, 0], v[:, 2]); y = v[:, 1]
    cream, blue = hexc('#ece4d2'), hexc('#3a5a9a')
    band = ((y > 0.125) & (y < 0.15)) | (y > 0.204) | ((y > 0.06) & (y < 0.075))
    cols = np.where(band[:, None], blue, cream) * (0.97 + 0.03 * np.sin(A * 7 + y * 40))[:, None]
    m.raw((v, t, u), 'gloss', cols=cols)
    m.lathe([(0.278, 0.2), (0.2, 0.225), (0.1, 0.24), (0, 0.245)], mat='plain', col='#3a2a1c', seg=24)

    def frame(d, spin=0.0):
        d = norm(d); a = norm(np.cross(d, [0.3, 0.1, 1.0])); b = np.cross(a, d)
        c, s_ = math.cos(spin), math.sin(spin); a, b = a * c + b * s_, b * c - a * s_
        return np.stack([a, d, b], 1)

    parts, tints = [], []
    def add(g, R, at, col):
        v, t, u = geo.xf(g, R, at); parts.append((v, t, u)); tints.append(col)

    def leaf(at, d, L, W):
        s_, w = np.meshgrid(np.linspace(0, 1, 6), np.linspace(-1, 1, 5), indexing='ij')
        half = W * np.sin(np.pi * np.clip(s_ * 0.92 + 0.04, 0, 1)) ** 0.8
        P = np.stack([w * half, 0.25 * L * s_ - 0.45 * L * s_ ** 2 + 0.5 * np.abs(w) * half, s_ * L], -1)
        g = geo.grid(P, flip=True)
        base = hexc(['#3f7a2c', '#4c8a30', '#356a28', '#5a8f34'][r.integers(4)])
        col = base * (0.7 + 0.4 * s_.ravel())[:, None] * (1 + 0.25 * (np.abs(w.ravel()) < 0.1))[:, None]
        z = norm(d); x = norm(np.cross([0, 1, 0], z)); R = np.stack([x, np.cross(z, x), z], 1)
        add(g, R, at, np.clip(col, 0, 1))

    PAL = [('#f060b0', '#8a1860'), ('#b070f0', '#50208a'), ('#ff8aa0', '#a02850'), ('#d868e0', '#702080'), ('#f8d0ec', '#b040a0'), ('#9a78f0', '#3a2088')]

    def bloom(at, d, S):
        pet, throat = map(hexc, PAL[r.integers(len(PAL))])
        A, s_ = np.meshgrid(np.linspace(0, 2 * np.pi, 36), np.array([0, 0.35, 0.55, 0.72, 0.88, 1.0]), indexing='ij')
        lobe = np.cos(A * 5); vein = np.exp(-((1 - lobe) * 6)); edge = np.abs(np.sin(A * 2.5 + np.pi / 2)) ** 0.6
        flare = np.clip((s_ - 0.4) / 0.6, 0, 1)
        rad = S * (0.1 + 0.12 * s_ + 0.85 * flare ** 0.8 * (0.86 + 0.2 * edge * flare))
        hgt = S * (0.75 * np.minimum(s_, 0.5) * 1.2 + 0.22 * np.sin(flare * 2.6) + 0.04 * lobe * flare + 0.03 * np.sin(A * 15) * flare ** 2)
        P = np.stack([np.sin(A) * rad, hgt, np.cos(A) * rad], -1)
        v, t, u = geo.grid(P, flip=True)
        k = np.clip((s_.ravel() - 0.45) / 0.35, 0, 1)[:, None]
        col = throat * (1 - k) + pet * k
        col = col * (1 - 0.35 * vein.ravel()[:, None] * (1 - flare.ravel()[:, None] * 0.7)) * (0.9 + 0.12 * flare.ravel()[:, None])
        add((v, t, u), frame(d, r.uniform(0, 6.28)), at, np.clip(col, 0, 1))

    m.ball((0, 0.25, 0), (0.25, 0.1, 0.25), 'plain', '#2c4a20', 14, bump=0.2, seed=3)
    for i in range(80):
        a = i * 2.4 + r.uniform(-0.2, 0.2); k = math.sqrt((i + 0.5) / 80)
        p = np.array([math.cos(a) * 0.24 * k, 0.36 - 0.13 * k * k, math.sin(a) * 0.24 * k])
        b = a + r.uniform(-0.6, 0.6)
        leaf(p, [math.cos(b), 0.5 - 0.9 * k + r.uniform(-0.2, 0.2), math.sin(b)], r.uniform(0.1, 0.15), r.uniform(0.035, 0.05))
    for i in range(26):
        a = i * 2.4 + 0.7; k = math.sqrt((i + 0.3) / 26)
        p = np.array([math.cos(a) * 0.27 * k, 0.37 - 0.15 * k * k + r.uniform(-0.01, 0.015), math.sin(a) * 0.27 * k])
        bloom(p, [math.cos(a) * (0.2 + 1.5 * k) + r.uniform(-0.2, 0.2), 1 - 0.75 * k, math.sin(a) * (0.2 + 1.5 * k) + r.uniform(-0.2, 0.2)], r.uniform(0.07, 0.09))
    m.raw(geo.merge(parts), 'petal', cols=np.concatenate(tints))
    m.bake = dict(ground=False, dist=0.15)


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG); only = [g for g in a if g not in REG and g != 'preview']
    for g in groups:
        bl.reset(); ms = []
        for f in REG[g]:
            if only and f.__name__ not in only: continue
            m = Model(f.__name__); f(m); ms.append(m)
        export(g if not only else 'test', ms, preview=pv, rays=10)
