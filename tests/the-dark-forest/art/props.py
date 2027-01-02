"""Vehicles, buildings, monuments and small things for the places of the story, modelled in Blender.
  blender -b --python props.py -- [road|world|things ...] [preview]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

BRONZE, GOLD, BLACKG = '#8a6a48', '#d8b060', '#1c1e22'


def wheel(m, x, z, r=0.34, w=0.24):
    with m((x, r, z), (0, 0, 90)):
        m.lathe([(r * 0.6, -w / 2), (r * 0.93, -w / 2), (r, -w * 0.3), (r, w * 0.3), (r * 0.93, w / 2), (r * 0.6, w / 2)], mat='plain', col='#1a1a1c', seg=18)
        m.cyl((0, -w / 2 + 0.02, 0), r * 0.62, w - 0.04, 'steel', '#a0a4a8', 12)


def lamps(m, x, y, zf, zb, w=0.35):
    for s in (-1, 1):
        m.box((s * x, y, zf), (w, 0.12, 0.06), 'glow', '#fff0d8'); m.box((s * x, y, zb), (w, 0.12, 0.06), 'glow', '#c01810')


# ================================================================== vehicles
@model('road')
def car(m):
    """A saloon car, 4.6 m long."""
    C = '#6a2a28'
    loft(m, [(-2.3, 0.8, 0.25, 0.62), (-2.1, 0.9, 0.34, 0.62), (1.8, 0.9, 0.32, 0.6), (2.3, 0.8, 0.22, 0.55)], 'gloss', C, 16, 5)
    loft(m, [(-1.6, 0.78, 0.05, 0.92), (-0.9, 0.68, 0.5, 0.92), (0.4, 0.68, 0.5, 0.92), (1.2, 0.8, 0.05, 0.9)], 'glass', '#1a2028', 12, 4)
    m.box((0, 1.42, -0.25), (1.2, 0.05, 1.3), 'gloss', C, 0.02)
    for s in (-1, 1):
        for z in (-1.4, 1.4): wheel(m, s * 0.82, z)
        m.box((s * 0.72, 1.15, -0.25), (0.05, 0.5, 0.1), 'gloss', C, rot=(0, 0, s * 12)); m.box((s * 0.98, 1.0, 0.8), (0.15, 0.1, 0.1), 'gloss', C, 0.03)
    lamps(m, 0.6, 0.68, 2.3, -2.3); m.box((0, 0.55, 2.31), (0.7, 0.15, 0.03), 'plain', '#151517')
    for z in (-2.3, 2.3): m.box((0, 0.4, z), (1.6, 0.14, 0.12), 'plain', '#222226', 0.04)


@model('road')
def jeep(m):
    C = '#4a5a48'
    m.box((0, 0.85, 0), (1.9, 0.7, 4.2), 'gloss', C, 0.08); m.box((0, 1.5, -0.4), (1.7, 0.65, 2.6), 'glass', '#1a2028', 0.05)
    m.box((0, 1.86, -0.4), (1.8, 0.08, 2.8), 'gloss', C, 0.03)
    for s in (-1, 1):
        for z in (-1.7, -0.6, 0.9): m.box((s * 0.86, 1.5, z), (0.06, 0.65, 0.1), 'gloss', C)
        for z in (-1.35, 1.35): wheel(m, s * 0.9, z, 0.42, 0.3); m.box((s * 0.95, 0.9, z), (0.2, 0.1, 1.0), 'plain', '#1c1c1e')
    lamps(m, 0.65, 0.95, 2.11, -2.11, 0.3); m.box((0, 0.9, 2.11), (0.8, 0.3, 0.03), 'plain', '#151517')
    m.box((0, 0.55, 2.15), (2.0, 0.2, 0.2), 'plain', '#222226', 0.03); m.cyl((0, 1.1, -2.1), 0.38, 0.25, 'plain', '#1a1a1c', 16, rot=(-90, 0, 0))
    for s in (-1, 1): m.tube([(s * 0.7, 1.98, -1.6), (s * 0.7, 1.98, 0.8)], 0.025, 'steel', STEEL, 5)


@model('road')
def armored(m):
    """An armored escort vehicle."""
    C = '#3a4038'
    loft(m, [(-3, 1.2, 0.6, 1.2), (-2.6, 1.3, 0.8, 1.3), (1.8, 1.3, 0.8, 1.3), (3, 1.1, 0.4, 1.1)], 'hull', C, 8, 5, False)
    m.box((0, 1.75, 2.3), (1.8, 0.4, 0.1), 'glass', '#151a20', rot=(-40, 0, 0))
    m.cyl((0, 2.1, -0.3), 0.7, 0.4, 'hull', C, 10, r2=0.55); m.box((0, 2.55, 0.2), (1.0, 0.12, 0.25), 'glow', '#2050ff')
    for s in (-1, 1):
        for z in (-1.9, 1.9): wheel(m, s * 1.2, z, 0.58, 0.45)
        for k in range(3): m.box((s * 1.3, 1.6, -1.8 + k * 1.1), (0.05, 0.3, 0.6), 'glass', '#151a20')
    lamps(m, 0.8, 1.2, 3.01, -3.01); antenna(m, (1, 2.1, -2.4), 1.8, 0.02)


@model('road')
def bus(m):
    C = '#c8c4b0'
    m.box((0, 1.7, 0), (2.5, 2.6, 10), 'gloss', C, 0.15); m.box((0, 2.1, 0), (2.54, 1.0, 9.2), 'glow', '#6a5a38')
    for k in range(8): m.box((0, 2.1, -4.6 + k * 1.31), (2.58, 1.05, 0.1), 'gloss', C)
    m.box((0, 1.9, 5.0), (2.2, 1.5, 0.05), 'glass', '#1a2028'); m.box((0, 1.2, 0), (2.54, 0.25, 10.02), 'plain', '#3a5a7a')
    for s in (-1, 1):
        for z in (-3, 3.2): wheel(m, s * 1.15, z, 0.5, 0.35)
    lamps(m, 0.9, 0.8, 5.01, -5.01)


@model('road')
def flycar(m):
    """A wheel-less car of the underground city."""
    t = np.linspace(0, 1, 10)
    loft(m, [(-2.4 + 4.8 * u, 0.15 + 0.95 * math.sin(u * math.pi) ** 0.6, 0.1 + 0.5 * math.sin(u * math.pi) ** 0.7, 0) for u in t], 'gloss', '#e4e6ea', 16, 2.4)
    loft(m, [(-1.2, 0.5, 0.1, 0.4), (-0.3, 0.8, 0.4, 0.4), (0.8, 0.75, 0.35, 0.38), (1.6, 0.4, 0.05, 0.3)], 'glass', '#1a2634', 12, 2.4)
    m.box((0, -0.5, 0), (1.0, 0.06, 2.6), 'glow', '#60c0ff'); m.box((0, 0, 2.3), (0.8, 0.06, 0.1), 'glow', '#e0f0ff'); m.box((0, 0, -2.3), (0.8, 0.06, 0.1), 'glow', '#ff3020')
    m.bake = dict(ground=False, rays=6)


@model('road')
def flycar2(m):
    m.ball((0, 0, 0), (1, 0.55, 2.3), 'gloss', '#ffffff', 8); m.box((0, -0.5, 0), (1, 0.15, 2.4), 'glow', '#ffffff')
    m.bake = dict(ground=False, rays=2)


@model('road')
def sailboat(m):
    loft(m, [(-3, 0.9, 0.45, 0.3), (-1.5, 1.3, 0.6, 0.2), (0.5, 1.25, 0.6, 0.2), (2.2, 0.7, 0.5, 0.3), (3.4, 0.03, 0.3, 0.5)], 'gloss', '#e8e6e0', 14, 2.6)
    m.box((0, 0.8, -0.6), (1.9, 0.06, 4.2), 'planks', '#c8a080'); m.box((0, 1.0, 0.6), (1.3, 0.4, 1.6), 'gloss', '#e8e6e0', 0.1)
    m.box((0, 0.45, -0.3), (2.62, 0.08, 3.5), 'plain', '#2a4a7a')
    m.cyl((0, 0.8, 1.0), 0.07, 8.5, 'steel', STEEL, 8, r2=0.04); m.tube([(0, 1.8, 1.0), (0.6, 1.8, -2.2)], 0.05, 'steel', STEEL, 6)
    def sail(a, b, c, bulge):
        n = 8; P = np.zeros((n + 1, n + 1, 3)); a, b, c = map(np.array, (a, b, c))
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = i / n, j / n; p = a + (b - a) * u; p = p + (c - p) * v
                P[i, j] = p + np.array([bulge * math.sin(u * math.pi) * (1 - v), 0, 0])
        m.raw(geo.grid(P), 'cloth2', '#f0ece0')
    sail((0.02, 1.9, 0.95), (0.6, 1.9, -2.1), (0.02, 9.1, 1.0), 0.35); sail((0, 1.0, 3.3), (0.7, 1.4, 1.3), (0, 8, 1.1), 0.3)
    m.tube([(0, 9.2, 1.0), (0, 0.8, 3.35)], 0.01, 'steel', STEEL, 3); m.tube([(0, 9.2, 1.0), (0, 0.8, -2.9)], 0.01, 'steel', STEEL, 3)
    m.bake = dict(ground=False, rays=6)


@model('road')
def barrier(m):
    """A checkpoint barrier arm on its post, reaching along +x."""
    m.box((0, 0.6, 0), (0.5, 1.2, 0.5), 'gloss', '#c8a020', 0.04)
    for k in range(10): m.box((0.5 + k * 0.6, 1.0, 0), (0.6, 0.12, 0.1), 'gloss', '#c02020' if k % 2 else '#e8e8e8')
    m.ball((0, 1.3, 0), 0.1, 'glow', '#ff3020', 8)


@model('road')
def booth(m):
    m.box((0, 0.1, 0), (3, 0.2, 3), 'concrete', '#a0a0a0'); m.box((0, 0.7, 0), (2, 1.0, 2), 'concrete', '#b0b0a8')
    m.box((0, 1.7, 0), (1.9, 1.0, 1.9), 'glow', '#5a5040')
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.95, 1.7, sz * 0.95), (0.12, 1.0, 0.12), 'steel', '#404448')
    m.box((0, 2.35, 0), (2.8, 0.3, 2.8), 'concrete', '#909088', 0.04)


@model('road')
def guardrail(m):
    m.box((0, 0.7, 0), (4, 0.3, 0.06), 'steel', '#a0a4a8')
    for x in (-1.5, 0.5): m.box((x, 0.4, -0.08), (0.12, 0.8, 0.12), 'steel', '#707478')


@model('road')
def jersey(m):
    m.prism([(-0.3, 0), (0.3, 0), (0.3, 0.1), (0.12, 0.35), (0.08, 0.9), (-0.08, 0.9), (-0.12, 0.35), (-0.3, 0.1)], 3, 'concrete', '#b0aca4', rot=(0, 90, 0))


@model('road')
def pole(m):
    """A roadside power pole."""
    m.cyl((0, 0, 0), 0.16, 9, 'planks', '#8a7a68', 8, r2=0.11); m.box((0, 8.3, 0), (2.4, 0.12, 0.12), 'planks', '#8a7a68')
    for x in (-1, 0, 1): m.cyl((x, 8.36, 0), 0.05, 0.2, 'gloss', '#c8c8c0', 6)


@model('road')
def overpass(m):
    """A road bridge crossing along x, 60 m wide."""
    m.box((0, 7, 0), (80, 1.2, 10), 'concrete', '#a8a49c', 0.1)
    for s in (-1, 1):
        m.box((0, 8.1, s * 4.8), (80, 1.0, 0.4), 'concrete', '#b0aca4')
        for x in (-11, 11, -30, 30): m.cyl((x, 0, s * 3), 0.7, 6.5, 'concrete', '#a09c94', 12)
    for x in (-11, 11, -30, 30): m.box((x, 6.2, 0), (1.8, 0.8, 9), 'concrete', '#a09c94')


@model('road')
def sign(m):
    for s in (-1, 1): m.cyl((s * 1.2, 0, 0), 0.06, 3.5, 'steel', STEEL, 6)
    m.box((0, 3, 0.08), (3.2, 1.4, 0.06), 'gloss', '#2a6a48'); m.box((0, 3.2, 0.12), (2.2, 0.18, 0.01), 'plain', '#e8e8e8'); m.box((-0.4, 2.8, 0.12), (1.4, 0.14, 0.01), 'plain', '#e8e8e8')


# ================================================================== buildings and monuments
def roof(m, w, d, y, h, col='#6a6c70', over=0.6, lift=0.25):
    """A curved tiled roof with its ridge along x."""
    n = 10; W, D = w / 2 + over, d / 2 + over
    for s in (-1, 1):
        P = np.zeros((n + 1, 7, 3))
        for i in range(n + 1):
            x = -W + 2 * W * i / n; e = abs(x) / W
            for j in range(7):
                v = j / 6; P[i, j] = (x, y + h * (1 - v) ** 1.5 + lift * e ** 4 * v, s * D * v)
        v_, t, u = geo.grid(P); t = geo.outward(v_, t, (0, y - 5, 0))
        m.raw((v_, t, u), 'rooftile', col); m.raw((v_ - [0, 0.12, 0], t[:, ::-1], u), 'wood', '#5a4030')
    m.box((0, y + h + 0.05, 0), (2 * W + 0.2, 0.3, 0.3), 'concrete', '#55575a', 0.05)
    for s in (-1, 1): m.prism([(-d / 2, 0), (d / 2, 0), (0, h * 0.95)], 0.2, 'greybrick', '#8a8a88', (s * (w / 2 - 0.1), y, 0), (0, 90, 0))


@model('world')
def hutong(m):
    """A courtyard house of old Beijing, 9 m wide, door toward +z."""
    m.box((0, 0.2, 0), (9.4, 0.4, 6.4), 'stone', '#a8a49c'); m.box((0, 1.9, -0.4), (9, 3, 5), 'greybrick', '#8c8c8a')
    roof(m, 9, 6, 3.4, 2.0)
    for x in (-4.3, -1.5, 1.5, 4.3): m.cyl((x, 0.4, 2.8), 0.13, 3.0, 'wood', '#8a2a20', 10)
    m.box((0, 3.25, 2.8), (9, 0.3, 0.25), 'wood', '#3a5a50')
    m.box((0, 1.5, 2.12), (1.5, 2.2, 0.08), 'wood', '#8a2a20')
    for s in (-1, 1):
        m.box((s * 2.9, 1.9, 2.12), (2.0, 1.4, 0.06), 'glow', '#6a4a28')
        for k in range(6): m.box((s * 2.9 - 1 + k * 0.4, 1.9, 2.17), (0.05, 1.4, 0.05), 'wood', '#6a2a20')
        for k in range(4): m.box((s * 2.9, 1.2 + k * 0.467, 2.17), (2.0, 0.05, 0.05), 'wood', '#6a2a20')
        m.ball((s * 1.5, 2.7, 3.1), (0.22, 0.28, 0.22), 'glow', '#c02818', 10)
    m.box((0, 0.1, 3.5), (2.2, 0.2, 0.6), 'stone', '#a8a49c')


@model('world')
def hutongwall(m):
    m.box((0, 1.4, 0), (8, 2.8, 0.4), 'greybrick', '#8c8c8a'); m.box((0, 0.25, 0), (8, 0.5, 0.46), 'stone', '#908c84')
    roof(m, 8, 0.4, 2.8, 0.4, over=0.2, lift=0)


@model('world')
def moongate(m):
    """A gateway in a courtyard wall, 6 m wide."""
    for s in (-1, 1):
        m.box((s * 2.1, 1.6, 0), (1.8, 3.2, 0.6), 'greybrick', '#8c8c8a'); m.box((s * 1.25, 1.5, 0), (0.2, 3, 0.7), 'wood', '#8a2a20')
        m.box((s * 1.15, 1.4, -0.5), (0.08, 2.6, 1.1), 'wood', '#9a2a20')
        m.cyl((s * 1.7, 0, 0.6), 0.25, 0.7, 'marble', '#b0aca4', 10)
    m.box((0, 3.1, 0), (6, 0.5, 0.6), 'greybrick', '#8c8c8a'); roof(m, 4, 1.6, 3.4, 1.0)


@model('world')
def lodge(m):
    """A timber lodge beside the lake, 14 m wide, porch toward +z."""
    m.box((0, 0.5, 0), (14, 1.0, 9), 'fieldstone', '#c8c0b0'); m.box((0, 2.8, -0.5), (13, 3.6, 7.5), 'planks', '#c8a888')
    for s in (-1, 1):
        m.box((0, 6.0, -0.5 + s * 2.4), (15, 0.25, 6.0), 'shingle', '#5a5048', rot=(s * 32, 0, 0))
        m.prism([(-3.75, 0), (3.75, 0), (0, 2.6)], 0.3, 'planks', '#c8a888', (s * 6.35, 4.6, -0.5), (0, 90, 0))
        for x in (2.6, 4.8):
            m.box((s * x, 2.8, 3.27), (1.5, 1.8, 0.06), 'glow', '#7a5428'); m.box((s * x, 2.8, 3.32), (0.08, 1.8, 0.06), 'wood', '#4a3424'); m.box((s * x, 2.8, 3.32), (1.5, 0.08, 0.06), 'wood', '#4a3424')
            m.box((s * x, 1.85, 3.35), (1.8, 0.1, 0.25), 'wood', '#4a3424')
    m.box((0, 2.2, 3.27), (1.4, 2.4, 0.1), 'darkwood', '#c0a080')
    m.box((0, 0.95, 4.8), (14, 0.15, 3), 'planks', '#b09878'); m.box((0, 3.9, 4.8), (14.4, 0.15, 3.4), 'shingle', '#5a5048', rot=(10, 0, 0))
    for x in (-6.8, -3.4, -1.2, 1.2, 3.4, 6.8): m.box((x, 2.4, 6.1), (0.2, 2.9, 0.2), 'wood', '#6a4a30')
    for s in (-1, 1): m.box((s * 4, 1.9, 6.1), (5.6, 0.08, 0.1), 'wood', '#6a4a30')
    for k in range(4): m.box((0, 0.12 + k * 0.22, 7.3 - k * 0.3), (2.4, 0.24, 0.3), 'planks', '#b09878')
    m.box((4.5, 5, -2), (1.4, 8, 1.4), 'fieldstone', '#c8c0b0')


@model('world')
def prefab(m):
    """A prefabricated house of New Life Village."""
    m.box((0, 0.15, 0), (8.4, 0.3, 6.4), 'concrete', '#b0a898'); m.box((0, 1.7, 0), (8, 2.8, 6), 'corrugated', '#c8b8a0')
    m.box((0, 3.25, 0), (8.8, 0.2, 6.8), 'corrugated', '#7a8a94', rot=(5, 0, 0))
    m.box((-1.5, 1.35, 3.02), (1.0, 2.1, 0.08), 'metal', '#6a7a80')
    for x in (1.2, 2.9, -3.0): m.box((x, 1.9, 3.02), (1.1, 1.0, 0.06), 'glow', '#7a6038'); m.box((x, 1.9, 3.05), (1.2, 0.06, 0.06), 'steel', '#606468')
    m.box((-1.5, 2.7, 3.8), (2.4, 0.08, 1.6), 'corrugated', '#7a8a94', rot=(8, 0, 0))
    for x in (-2.6, -0.4): m.cyl((x, 0, 4.5), 0.04, 2.6, 'steel', STEEL, 6)
    m.cyl((2.5, 3.3, -1.5), 0.7, 1.2, 'gloss', '#3a5a7a', 14); m.box((-1.5, 3.8, -0.5), (3, 0.06, 1.8), 'glass', '#1c2a48', rot=(25, 0, 0))
    m.box((4.2, 2.0, 1), (0.4, 0.6, 0.9), 'gloss', '#c8c8c4', 0.03)


@model('world')
def greenhouse(m):
    a = np.linspace(0, math.pi, 13)
    for z in np.linspace(-6, 6, 7): m.tube([(math.cos(t) * 3, math.sin(t) * 3, z) for t in a], 0.05, 'steel', STEEL, 4, caps=False)
    P = np.array([[(math.cos(t) * 3, math.sin(t) * 3, z) for z in (-6, 6)] for t in a])
    m.raw(geo.grid(P), 'clear', '#e0e8e0')
    for x in (-1.8, -0.6, 0.6, 1.8):
        m.box((x, 0.15, 0), (0.7, 0.3, 11), 'soil', '#ffffff')
        for k in range(10): m.ball((x, 0.5, -5 + k * 1.1), (0.35, 0.3, 0.4), 'plain', '#4a7a30', 6, bump=0.3, seed=k)


@model('world')
def ruin(m):
    """The broken shell of a tower half buried in sand."""
    r = np.random.default_rng(3)
    for k in range(9):
        w = 20 - max(0, k - 5) * 4; x = (20 - w) / 2 * (1 if k % 2 else 0.3)
        m.box((x, k * 3.5 + 0.2, 0), (w, 0.4, 14), 'concrete', '#a89880')
        for i in range(6):
            for j in (-1, 1):
                cx = -9.5 + i * 3.8
                if abs(cx - x) < w / 2 and r.random() < 0.85: m.box((cx, k * 3.5 + 1.9, j * 6.6), (0.6, 3.2, 0.6), 'concrete', '#988870')
        if k < 6 and r.random() < 0.8: m.box((r.uniform(-5, 5), k * 3.5 + 1.9, 6.8), (r.uniform(4, 9), 3, 0.3), 'windows', '#a89880')
    m.box((0, 14, 0), (6, 28, 5), 'concrete', '#908068')
    m.bake = dict(dist=5, rays=6)


@model('world')
def carrier(m):
    """The unfinished carrier Tang, 160 m long along z."""
    r = np.random.default_rng(8)
    secs = [(-80, 10, 9, 12), (-60, 14, 12, 12), (-20, 16, 12, 12), (30, 15, 12, 12), (60, 8, 12, 13), (82, 1, 8, 17)]
    loft(m, secs, 'rust', '#b0a8a0', 12, 3.5, False)
    loft(m, [(z, w * 1.01, h * 0.35, y - h * 0.66) for z, w, h, y in secs], 'hull', '#8a3a30', 12, 3.5, False)
    m.box((0, 24.3, -15), (40, 1.0, 120), 'deck', '#8a8c90')
    m.box((14, 30, -10), (7, 11, 24), 'hull', '#8a9098', 0.3, taper=(0.9, 0.9)); m.box((14, 37.5, -8), (5, 4, 12), 'hull', '#9aa0a8', 0.2)
    truss(m, (14, 39, -10), (14, 52, -10), 2.5, 6, 0.15)
    for k in range(12):  # open frames at the bow
        z = 46 + k * 2.8; w = 11 - k * 0.8
        m.box((0, 24, z), (w * 2, 0.5, 0.5), 'rust', '#c0a090')
    for s in (-1, 1):
        for k in range(8): m.box((s * 9, 0.5, -60 + k * 15), (3, 1.5, 3), 'concrete', '#888480')
        for k in range(10):  # scaffolding
            z = -50 + k * 10
            truss(m, (s * 18.5, 0, z), (s * 18.5, 22, z), 1.6, 8, 0.07, 'steel', '#a08a50')
            if k < 9:
                for y in (6, 12, 18): m.box((s * 18.5, y, z + 5), (1.6, 0.15, 10), 'planks', '#c0a080')
        for k in range(14): m.box((s * 16.1, r.uniform(8, 20), r.uniform(-30, 30)), (0.3, r.uniform(1, 3), r.uniform(2, 6)), 'plain', '#15161a')
    m.bake = dict(dist=8, rays=5)


@model('world')
def crane(m):
    """A gantry crane spanning 50 m along x."""
    C = '#b0482a'
    for s in (-1, 1):
        for z in (-6, 6): m.tube([(s * 25, 0, z), (s * 25, 45, z * 0.3)], 1.0, 'hull', C, 6)
        m.box((s * 25, 1, 0), (3, 2, 16), 'hull', C); m.box((s * 25, 15, 0), (1.5, 1.5, 10), 'hull', C)
    m.box((0, 47, 0), (70, 5, 6), 'hull', C, 0.2)
    for k in range(14): m.box((-32 + k * 5, 47, 3.05), (0.4, 5, 0.2), 'hull', '#8a3820')
    m.box((8, 51, 0), (8, 3, 7), 'hull', '#c8c0b0'); m.tube([(7, 45, 0), (7, 30, 0)], 0.1, 'steel', DARK, 4); m.tube([(9, 45, 0), (9, 30, 0)], 0.1, 'steel', DARK, 4)
    m.box((8, 29.5, 0), (3, 1.5, 1.5), 'hull', '#c8a020'); m.ball((-35, 50, 0), 0.5, 'glow', '#ff3020', 6); m.ball((35, 50, 0), 0.5, 'glow', '#ff3020', 6)


@model('world')
def tanker(m):
    """The deck of Judgment Day, 90 m along z with its surface at y=0 and the bow toward -z."""
    W = '#d8d8d4'
    outline = [(-11, 45), (11, 45), (12, 30), (12, -25), (8, -38), (0, -46), (-8, -38), (-12, -25), (-12, 30)]
    wing(m, outline, 1.0, 'deck', '#7a5a50', at=(0, -0.5, 0))
    n = len(outline)
    for i in range(n):  # hull sides and rails
        (x0, z0), (x1, z1) = outline[i], outline[(i + 1) % n]
        v = np.array([(x0, 0, z0), (x1, 0, z1), (x1 * 0.95, -12, z1 * 0.97), (x0 * 0.95, -12, z0 * 0.97)])
        t = geo.outward(v, np.array([[0, 1, 2], [0, 2, 3]]), (0, -6, 0)); m.raw((v, t, np.zeros((4, 2))), 'hull', W, smooth=False)
        L = math.hypot(x1 - x0, z1 - z0); k = max(1, int(L / 2.5))
        for j in range(k): m.tube([(x0 + (x1 - x0) * j / k, 0, z0 + (z1 - z0) * j / k), (x0 + (x1 - x0) * j / k, 1.1, z0 + (z1 - z0) * j / k)], 0.03, 'steel', W, 4, caps=False)
        for y in (0.55, 1.1): m.tube([(x0, y, z0), (x1, y, z1)], 0.03, 'steel', W, 4, caps=False)
    for k in range(5): m.tube([(-1 + k * 0.5, 0.8, 20), (-1 + k * 0.5, 0.8, -30)], 0.18, 'metal', '#8a8c88', 8)
    for z in range(-28, 20, 6): m.box((0, 0.4, z), (3, 0.8, 0.3), 'metal', '#6a6c68')
    m.box((0, 2.2, -5), (1.4, 0.1, 50), 'plate', '#8a8c88')
    for z in range(-28, 20, 8): m.box((0, 1.1, z), (0.2, 2.2, 0.2), 'metal', '#6a6c68')
    for z in (-20, -5, 10):
        for s in (-1, 1): m.cyl((s * 6, 0, z), 1.0, 0.8, 'metal', '#8a6a50', 14); m.cyl((s * 6, 0.8, z), 0.1, 0.5, 'steel', STEEL, 6); ring(m, (s * 6, 1.3, z), 0.35, 0.03, 'steel', '#a03020', 12, 4)
    # superstructure aft
    for i in range(4):
        m.box((0, 1.6 + i * 3.2, 30 + i * 0.5), (18 - i * 2, 3.2, 12 - i), 'hull', W, 0.1)
        for k in range(8): m.box((-7 + i + k * (14 - 2 * i) / 7, 2 + i * 3.2, 23.97 + i), (0.9, 0.8, 0.06), 'glow' if (k * 3 + i) % 4 == 0 else 'glass', '#806030' if (k * 3 + i) % 4 == 0 else '#151a20')
    m.box((0, 11.2, 28), (26, 0.4, 3), 'hull', W); m.cyl((0, 12.8, 34), 2, 6, 'hull', '#3a4a5a', 14, r2=1.6)
    truss(m, (0, 12.8, 28), (0, 20, 28), 1.2, 5, 0.08, 'steel', W); m.ball((3, 14, 30), 1.4, 'gloss', W, 14)
    truss(m, (0, 0, -36), (0, 14, -36), 1.0, 7, 0.08, 'steel', W); m.ball((0, 14.3, -36), 0.25, 'glow', '#fff0d0', 8)
    for s in (-1, 1):
        m.cyl((s * 4 - 1, 0.7, -33), 0.6, 2, 'metal', '#4a5a4a', 12, rot=(0, 0, -90)); m.box((s * 4, 0.3, -33), (2.4, 0.6, 1.4), 'metal', '#4a5a4a')
        for z in (-24, 0, 18): m.cyl((s * 11, 0, z), 0.25, 0.6, 'metal', '#2a2c30', 10)
    m.bake = dict(ground=False, rays=6, dist=4)


@model('world')
def secretariat(m):
    """A tall glass slab of offices, 70 m wide and 150 m high."""
    m.box((0, 78, 0), (70, 144, 20), 'glass', '#3a5a60'); m.box((0, 78, 0), (70.6, 144, 19), 'marble', '#d8d4cc')
    for k in range(36):
        m.box((0, 8 + k * 4, 0), (70.2, 0.5, 20.3), 'steel', '#a0a8b0')
    for k in range(0, 36, 1):
        if k % 9 == 4: m.box((0, 10 + k * 4, 0), (70.3, 3.4, 20.4), 'plain', '#20262a')
    r = np.random.default_rng(2)
    for _ in range(90): m.box((r.uniform(-33, 33), 10 + 4 * r.integers(35), 10.05 * r.choice([-1, 1])), (r.uniform(2, 6), 2.2, 0.1), 'glow', '#5a5040')
    m.box((0, 3, 0), (60, 6, 16), 'concrete', '#b0aca4')
    m.bake = dict(rays=3)


@model('world')
def assembly(m):
    """The low, curved hall of the General Assembly with its entrance toward +z."""
    m.box((0, 10, 0), (60, 20, 40), 'marble', '#d8d4cc', 0.3, taper=(1.05, 1.1))
    m.ball((0, 20, 0), (12, 6, 12), 'marble', '#c8c4bc', 24)
    m.box((0, 6, 20.5), (40, 10, 0.4), 'glow', '#6a5430')
    for k in range(21): m.box((-20 + k * 2, 6, 20.8), (0.3, 10, 0.5), 'marble', '#d8d4cc')
    m.box((0, 5.5, 24), (16, 0.5, 8), 'marble', '#d8d4cc', 0.1)
    for s in (-1, 1): m.cyl((s * 7, 0, 27), 0.3, 5.3, 'steel', STEEL, 10)
    for k in range(3): m.box((0, 0.1 + k * 0.15, 24 - k), (44 - k * 2, 0.2, 8), 'granite', '#a0a0a0')


@model('world')
def knotgun(m):
    """A giant bronze revolver with its barrel tied in a knot."""
    m.box((0, 0.6, 0), (2.4, 1.2, 1.2), 'granite', '#8a8a88', 0.03)
    with m((0, 2.0, 0)):
        m.prism([(-1.3, -0.8), (-0.8, -0.8), (-0.5, 0.2), (-1.0, 0.3)], 0.3, 'steel', BRONZE, bev=0.08)
        m.box((-0.6, 0.45, 0), (1.2, 0.5, 0.3), 'steel', BRONZE, 0.06)
        m.cyl((-0.7, 0.5, 0), 0.36, 0.7, 'steel', BRONZE, 12, rot=(0, 0, -90))
        ring(m, (-0.4, 0.05, 0), 0.2, 0.04, 'steel', BRONZE, 12, 5, (90, 0, 0))
        pts = [(0, 0.65, 0), (0.6, 0.65, 0)]
        for i in range(1, 16):
            t = i / 15 * 2 * math.pi; pts.append((0.9 + 0.45 * math.sin(t) + i * 0.02, 1.05 - 0.42 * math.cos(t), 0.18 * math.sin(t * 2)))
        pts += [(1.5, 0.7, 0), (1.9, 1.0, 0)]
        m.tube(pts, 0.15, 'steel', BRONZE, 10, n=40)


@model('world')
def statue(m):
    """A bronze figure raising a hammer over a sword."""
    m.box((0, 0.8, 0), (2, 1.6, 1.6), 'granite', '#9a9894', 0.04)
    with m((0, 1.6, 0), sc=1.6):
        B_ = lambda pts, r: m.tube(pts, r, 'steel', BRONZE, 10, n=8)
        B_([(-0.3, 0, 0.2), (-0.25, 0.5, 0.15), (-0.12, 0.95, 0)], [0.08, 0.1, 0.13]); B_([(0.3, 0, -0.25), (0.22, 0.5, -0.1), (0.12, 0.95, 0)], [0.08, 0.1, 0.13])
        B_([(0, 0.9, 0), (0, 1.25, 0.05), (0, 1.5, 0.05)], [0.18, 0.2, 0.22]); m.ball((0, 1.72, 0.08), (0.12, 0.15, 0.13), 'steel', BRONZE, 12)
        B_([(0.22, 1.45, 0.05), (0.4, 1.75, 0), (0.3, 2.1, 0)], [0.08, 0.07, 0.06]); B_([(-0.22, 1.45, 0.05), (-0.4, 1.2, 0.3), (-0.3, 1.05, 0.55)], [0.08, 0.07, 0.06])
        m.tube([(0.3, 2.0, 0.1), (0.25, 2.4, -0.2)], 0.03, 'steel', BRONZE, 6); m.box((0.25, 2.42, -0.22), (0.3, 0.15, 0.15), 'steel', BRONZE)
        m.tube([(-0.3, 1.05, 0.55), (0.1, 1.1, 0.6), (0.5, 1.4, 0.6)], [0.04, 0.05, 0.01], 'steel', BRONZE, 6, n=8, flat=0.3)


@model('world')
def flagpole(m):
    m.cyl((0, 0, 0), 0.08, 10, 'steel', '#d0d0d0', 8, r2=0.04); m.ball((0, 10.05, 0), 0.1, 'steel', GOLD, 8)
    P = np.array([[(0.05 + i * 0.25, 9.8 - j * 0.3 - i * 0.03, 0.12 * math.sin(i * 0.9) * i / 8) for j in range(5)] for i in range(9)])
    m.raw(geo.grid(P), 'cloth2', '#ffffff')


@model('world')
def obelisk(m):
    m.box((0, 0.2, 0), (1.8, 0.4, 1.8), 'cragrock', '#3a3a3c'); m.box((0, 2.0, 0), (1.1, 3.2, 1.1), 'cragrock', '#2e2e30', taper=(0.6, 0.6))
    m.box((0, 3.9, 0), (0.66, 0.6, 0.66), 'cragrock', '#2e2e30', taper=(0.02, 0.02)); m.box((0, 1.6, 0.5), (0.6, 0.4, 0.05), 'steel', BRONZE, rot=(-4, 0, 0))


@model('world')
def monument(m):
    """The Faith Monument: black granite with lines of gold."""
    m.box((0, 0.25, 0), (6, 0.5, 3), 'granite', '#606064', 0.03); m.box((0, 3.0, 0), (4, 5, 1), 'gloss', '#101114', 0.04)
    r = np.random.default_rng(6)
    for j in range(4):
        x = -1.5
        while x < 1.3:
            w = r.uniform(0.2, 0.6); m.box((x + w / 2, 4.2 - j * 0.5, 0.51), (w, 0.16, 0.02), 'glow', '#806020'); x += w + 0.15
    for i in range(4):
        with m((0, 4.9, 0.52), (0, 0, i * 90)): m.prism([(-0.06, 0), (0.06, 0), (0, 0.35)], 0.03, 'steel', '#e0e0e8')


@model('world')
def faithcenter(m):
    m.box((0, 4, 0), (24, 8, 14), 'marble', '#c8c8c8', 0.1); m.box((0, 3, 7.05), (8, 6, 0.2), 'glass', '#1a2028')
    m.box((0, 2, 7.2), (3, 4, 0.1), 'glow', '#8090b0')
    for k in range(9): m.box((-11 + k * 2.75, 4, 7.2), (0.4, 8, 0.5), 'marble', '#d8d8d8')
    m.box((0, 8.3, 0), (25, 0.6, 15), 'granite', '#505054', 0.05)


def grave(m, kind):
    C = ['#3a3c40', '#8a8884', '#5a5c60'][kind]
    m.box((0, 0.1, 0), (1.1, 0.2, 0.6), 'granite', C, 0.02)
    if kind == 0: m.box((0, 0.8, 0), (0.75, 1.2, 0.16), 'gloss', '#16171a', 0.015)
    elif kind == 1:
        pts = [(-0.38, 0), (0.38, 0), (0.38, 0.8)] + [(0.38 * math.cos(a), 0.8 + 0.25 * math.sin(a)) for a in np.linspace(0.3, 2.84, 7)] + [(-0.38, 0.8)]
        m.prism(pts, 0.16, 'granite', C, (0, 0.2, 0), bev=0.015)
    else: m.box((0, 0.6, 0), (0.9, 0.8, 0.2), 'granite', C, 0.02, taper=(0.9, 1))
    for j in range(4): m.box((0, 1.05 - j * 0.13 - (0.2 if kind == 2 else 0), 0.085 if kind < 2 else 0.105), (0.4 - (j % 2) * 0.12, 0.04, 0.01), 'plain', '#a89868' if kind == 0 else '#2a2a2a')
    m.box((0, 0.04, 1.1), (0.9, 0.08, 1.6), 'granite' if kind != 1 else 'soil', C if kind != 1 else '#ffffff')


@model('world')
def grave1(m): grave(m, 0)
@model('world')
def grave2(m): grave(m, 1)
@model('world')
def grave3(m): grave(m, 2)


@model('world')
def pyramid(m):
    """The great pyramid of the Three Body game."""
    m.box((0, 40, 0), (120, 80, 120), 'blocks', '#a89878', taper=(0.01, 0.01), uvs=3)
    m.box((0, 6, 56), (8, 12, 10), 'plain', '#0a0806')
    m.bake = dict(rays=2)


@model('world')
def dais(m):
    for k in range(5): m.box((0, 0.25 + k * 0.5, 0), (14 - k * 2, 0.5, 10 - k * 1.5), 'blocks', '#8a7a68', 0.03)
    m.box((0, 3.0, -1), (2, 1.0, 1.2), 'darkwood', '#c08060', 0.05); m.box((0, 4.2, -1.6), (2.2, 3.4, 0.25), 'gloss', '#1a1416', 0.05)
    m.box((0, 6.0, -1.6), (3, 0.3, 0.5), 'steel', GOLD)
    for s in (-1, 1):
        for z in (-3, 3):
            m.cyl((s * 6, 0.5, z), 0.15, 1.6, 'steel', BRONZE, 8); m.lathe([(0.2, 2.1), (0.6, 2.4), (0.6, 2.5), (0, 2.4)], (s * 6, 0, z), 'steel', BRONZE, 12)
            m.ball((s * 6, 2.6, z), (0.4, 0.35, 0.4), 'glow', '#ff7020', 8)
        m.cyl((s * 3.2, 2, -2), 0.08, 7, 'wood', '#3a2a20', 6); m.drape((s * 3.2 + 0.8 * s, 6.5, -2), 1.5, 4, 'velvet', '#2a2024', 4, 0.06)


@model('world')
def rocket(m):
    """A heavy launch vehicle, 56 m tall."""
    m.lathe([(0, 6), (4, 6), (4.2, 8), (4.2, 44), (3, 52), (0, 56)], mat='hull', col='#b8683a', seg=24)
    for s in (-1, 1):
        m.lathe([(1.2, 4), (1.9, 6), (1.9, 46), (1.2, 50), (0, 52)], (s * 6.5, 0, 0), 'gloss', '#e4e4e0', 18)
        for y in (14, 24, 34): m.cyl((s * 6.5, y, 0), 1.95, 0.5, 'gloss', '#303034', 18)
    with m((0, 0, 7)):
        loft(m, [(0, 3, 2.5, 0), (20, 3, 2.6, 0), (30, 2.2, 2, -0.5), (36, 0.2, 0.2, -1.5)], 'gloss', '#e8e8e4', 14, 2.6, at=(0, 10, 0), rot=(-90, 0, 0))
        for s in (-1, 1): m.prism([(s * 2.5, 12), (s * 11, 10), (s * 11, 13), (s * 2.5, 30)], 0.8, 'gloss', '#e0e0dc', (0, 0, -1.5))
        m.prism([(0, 11), (7, 9), (7, 11), (0, 18)], 0.5, 'gloss', '#e0e0dc', (0, 0, 2), (0, -90, 0))
    m.bake = dict(rays=5, dist=8, ground=False)


@model('world')
def gantry(m):
    """The pad and service tower the rocket leaves behind."""
    m.box((0, 1.5, 0), (30, 3, 30), 'concrete', '#a8a49c')
    for s in (-1, 1): m.box((s * 6.5, 3.5, 0), (5, 1, 5), 'steel', '#6a6a6a')
    truss(m, (-14, 3, -6), (-14, 64, -6), 6, 12, 0.25, 'steel', '#8a4a3a')
    for y in (25, 45): m.box((-9, y, -3), (10, 1.5, 2), 'steel', '#8a4a3a')
    m.cyl((-14, 64, -6), 0.3, 14, 'steel', '#c8c8c8', 6, r2=0.1)
    m.bake = dict(rays=5, dist=8)


@model('world')
def reactor(m):
    """The domed hall of a fusion test base."""
    m.cyl((0, 0, 0), 20, 10, 'concrete', '#c8c8c4', 40); m.lathe([(20, 10), (19, 15), (15, 21), (8, 25), (0, 26)], mat='hull', col='#d0d4d8', seg=40)
    ring(m, (0, 10, 0), 20.3, 0.4, 'glow', '#60a0ff', 48, 4)
    m.box((26, 6, 0), (20, 12, 16), 'concrete', '#b8b8b4')
    for k in range(3): m.cyl((-28, 0, -10 + k * 10), 3.5, 22, 'concrete', '#b0b0ac', 16, r2=2.5)
    for k in range(4): m.tube([(18, 3 + k, 4), (40, 3 + k, 4), (40, 0, 4)], 0.4, 'steel', STEEL, 6)
    m.bake = dict(rays=5, dist=8)


def _ct(m, seed, hi=True):
    """One of the colossal trees of the underground city, its buildings hanging like leaves. 200 m tall."""
    r = np.random.default_rng(seed); H = 200
    m.tube([(0, 0, 0), (3, 60, 2), (-2, 130, -2), (0, H, 0)], [11, 7, 5, 2], 'bark', '#e8d8c0', 14 if hi else 6, n=12 if hi else 5)
    if hi:
        for i in range(6):
            a = i * 1.05; m.tube([(math.cos(a) * 5, 14, math.sin(a) * 5), (math.cos(a) * 12, 3, math.sin(a) * 12), (math.cos(a) * 22, -1, math.sin(a) * 22)], [4, 3, 1], 'bark', '#e8d8c0', 8, n=6)
        for k in range(8): ring(m, (1, 20 + k * 22, 0), 9.5 - k * 0.9, 0.4, 'glow', '#80c0ff', 20, 4)
    nb = 16 if hi else 9
    for i in range(nb):
        y = 50 + i * (H - 60) / nb; a = i * 2.4 + seed; L = 55 - i * (30 / nb) + r.uniform(-6, 6)
        d = np.array([math.cos(a), 0, math.sin(a)]); p0 = np.array([0, y, 0]); p1 = p0 + d * L * 0.5 + [0, 12, 0]; p2 = p0 + d * L + [0, 14, 0]
        m.tube([p0, p1, p2], [2.6, 1.6, 0.5], 'bark', '#e8d8c0', 6 if hi else 4, n=6 if hi else 3, caps=False)
        for k in range(4 if hi else 2):
            f = 0.45 + k * (0.18 if hi else 0.4); p = p0 + d * L * f + [0, 12, 0] + np.array([-d[2], 0, d[0]]) * r.uniform(-5, 5)
            s = r.uniform(5, 8); c = p - [0, s * 1.5 + 2, 0]
            m.tube([p, c + [0, s, 0]], 0.3, 'steel', STEEL, 3, caps=False)
            col = ['#ffd890', '#a0e0ff', '#c0ffc0', '#ffc0a0'][r.integers(4)]
            m.ball(c, (s * 0.8, s * 1.4, s * 0.8), 'gloss', '#e8ecf0', 10 if hi else 6)
            m.ball(c, (s * 0.83, s * 0.5, s * 0.83), 'glow', hexc(col) * 0.45, 10 if hi else 6)
    m.bake = dict(rays=3, dist=15)


@model('world')
def citytree(m): _ct(m, 1)
@model('world')
def citytree2(m): _ct(m, 2, False)


@model('world')
def memorial(m):
    """The Great Ravine Memorial: gaunt bronze arms reaching out of the sand."""
    r = np.random.default_rng(12)
    m.cyl((0, 0, 0), 6, 0.3, 'granite', '#6a6a6a', 32); m.ball((0, 0.2, 0), (5.6, 0.6, 5.6), 'sand', '#ffffff', 24)
    for i in range(14):
        a = r.uniform(0, 6.28); d = r.uniform(0, 4); b = np.array([math.cos(a) * d, 0.4, math.sin(a) * d]); h = r.uniform(1.8, 4.5) * (1.2 - d / 6)
        lean = np.array([r.normal() * 0.4, 0, r.normal() * 0.4]); e = b + [0, h * 0.55, 0] + lean; w = b + [0, h, 0] + lean * 1.3 + r.normal(size=3) * 0.2
        k = h / 3
        m.tube([b, e, w], [0.2 * k, 0.14 * k, 0.1 * k], 'steel', '#6a5a44', 8, n=8)
        m.ball(w + [0, 0.15 * k, 0], (0.16 * k, 0.2 * k, 0.08 * k), 'steel', '#6a5a44', 8)
        for f in range(5):
            o = np.array([(f - 2) * 0.07 * k, 0.28 * k, 0]); m.tube([w + o, w + o * 1.6 + [0, 0.2 * k, 0.03], w + o * 1.8 + [0, 0.32 * k, 0.12 * k]], [0.035 * k, 0.03 * k, 0.015 * k], 'steel', '#6a5a44', 4)


@model('world')
def billboard(m):
    m.cyl((0, 0, 0), 0.15, 2, 'steel', '#d0d4d8', 10); m.box((0, 3.2, 0), (4.4, 2.6, 0.15), 'gloss', '#e0e4e8', 0.06)
    m.quad((0, 3.2, 0.08), 4.2, 2.4, 'screen', uv=SCR[2]); m.quad((0, 3.2, -0.08), 4.2, 2.4, 'screen', rot=(0, 180, 0), uv=SCR[1])


@model('world')
def kiosk(m):
    """An open-air cafe of the underground city."""
    m.cyl((0, 0, 0), 3, 1.05, 'gloss', '#e4e6ea', 28); m.cyl((0, 1.05, 0), 3.2, 0.08, 'marble', '#f0f0f0', 28)
    ring(m, (0, 0.5, 0), 3.02, 0.04, 'glow', '#60c0ff', 32, 4); m.cyl((0, 1, 0), 0.4, 2.6, 'gloss', '#e4e6ea', 12)
    m.lathe([(0, 3.4), (4.5, 3.5), (4.6, 3.6), (0, 4.2)], mat='gloss', col='#eef0f2', seg=32); ring(m, (0, 3.48, 0), 4.2, 0.06, 'glow', '#ffd8a0', 32, 4)
    for i in range(6):
        a = i * 1.047; m.cyl((math.cos(a) * 3.8, 0, math.sin(a) * 3.8), 0.05, 0.7, 'steel', STEEL, 6); m.cyl((math.cos(a) * 3.8, 0.7, math.sin(a) * 3.8), 0.25, 0.08, 'gloss', '#e08a50', 12)


@model('world')
def bamboo(m):
    """A clump of bamboo."""
    r = np.random.default_rng(5)
    for i in range(9):
        b = np.array([r.normal() * 0.5, 0, r.normal() * 0.5]); h = r.uniform(8, 13); lean = b * 1.5 + r.normal(size=3) * 0.3; lean[1] = 0
        pts = [b + lean * (t ** 2) + [0, h * t, 0] for t in np.linspace(0, 1, 8)]
        m.tube(pts, np.linspace(0.06, 0.02, 8), 'gloss', '#5a7a3a', 6, caps=False)
        for k in range(1, 10):
            t = k * 0.55 / h; m.cyl(b + lean * t ** 2 + [0, h * t, 0], 0.066 - t * 0.04, 0.03, 'gloss', '#8a9a6a', 6, caps=False)
        for k in range(16):
            t = r.uniform(0.5, 1); p = b + lean * t ** 2 + [0, h * t, 0]; a = r.uniform(0, 6.28); d = np.array([math.cos(a), -0.5, math.sin(a)])
            s = np.array([-d[2], 0, d[0]]) * 0.06; L = r.uniform(0.5, 0.9)
            v = np.array([p, p + d * L * 0.4 + s, p + d * L, p + d * L * 0.4 - s]); m.raw((v, [[0, 1, 2], [0, 2, 3]], np.zeros((4, 2))), 'petal', '#4a6a2a', nrm=np.tile([0, 1, 0.2], (4, 1)))
    m.bake = dict(rays=3)


@model('world')
def stonelantern(m):
    C = '#8a8a84'
    m.cyl((0, 0, 0), 0.4, 0.2, 'granite', C, 6); m.cyl((0, 0.2, 0), 0.15, 0.8, 'granite', C, 8); m.cyl((0, 1.0, 0), 0.35, 0.15, 'granite', C, 6)
    m.cyl((0, 1.15, 0), 0.2, 0.35, 'glow', '#c08040', 6)
    for i in range(6): m.cyl((math.cos(i * 1.047) * 0.25, 1.15, math.sin(i * 1.047) * 0.25), 0.04, 0.35, 'granite', C, 4)
    m.cyl((0, 1.5, 0), 0.55, 0.35, 'granite', C, 6, r2=0.1); m.ball((0, 1.9, 0), 0.1, 'granite', C, 8)


@model('world')
def cypress(m):
    """A graveyard cypress: a narrow flame of dark foliage."""
    r = np.random.default_rng(21); H = 8.0; UP = np.array([0, 1., 0])
    m.tube([(0, -0.4, 0), (0, 0.5, 0), (0.03, 4, 0), (0, 7.4, 0)], [0.26, 0.17, 0.1, 0.02], 'pinebark', '#b09888', 8, caps=False)
    ys, rs = [0.7, 1.3, 2.2, 3.5, 5, 6.5, 7.6, 8.1], [0.35, 0.8, 0.98, 0.95, 0.75, 0.45, 0.18, 0.0]
    rad = lambda y: np.interp(y, ys, rs)
    m.lathe([(q * 0.62, y) for y, q in zip(ys, rs)], mat='plain', col='#141c10', seg=10)
    V, T, U, N, C = [], [], [], [], []
    def card(b, up, side, w, h, tile, out, g):
        u0, v0 = (tile % 4) / 4 + 0.003, 1 - (tile // 4 + 1) / 4 + 0.003; u1, v1 = u0 + 0.244, v0 + 0.244
        if r.random() < 0.5: u0, u1 = u1, u0
        k = len(V); s = side * w / 2
        V.extend([b - s, b + s, b + s + up * h, b - s + up * h]); T.extend([[k, k + 1, k + 2], [k, k + 2, k + 3]]); U.extend([[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
        N.extend([norm(out - side * 0.4), norm(out + side * 0.4), norm(out + side * 0.4 + UP * 0.5), norm(out - side * 0.4 + UP * 0.5)])
        col = np.array([0.62, 0.78, 0.6]) * g; C.extend([col * 0.55, col * 0.55, col, col])
    for i in range(230):
        y = 0.6 + 7.0 * (i + r.random()) / 230; a = i * 2.4 + r.uniform(-0.3, 0.3)
        o = np.array([math.cos(a), 0, math.sin(a)]); tg = np.array([-o[2], 0, o[0]])
        lump = 1 + 0.12 * math.sin(a * 3 + y * 1.7); R = rad(y) * lump
        depth = r.uniform(0.55, 0.95); h = r.uniform(1.0, 1.5) * (0.6 + 0.5 * min(1, R + 0.2))
        b = o * R * depth * 0.8 + UP * y
        up = norm(UP + o * r.uniform(0.15, 0.45) + tg * r.normal(0, 0.15))
        side = norm(tg + o * r.uniform(-0.9, 0.9)); side = norm(side - up * (side @ up))
        card(b, up, side, h * 0.85, h, 0 if i % 2 else 12, norm(o + UP * 0.3), (0.45 + 0.6 * (depth - 0.4)) * (0.85 + 0.25 * y / H) * r.uniform(0.85, 1.1))
    for i in range(3):
        a = i * 1.05; s = np.array([math.cos(a), 0, math.sin(a)]); card(UP * 7.2, UP, s, 0.6, 1.2, 0, norm(UP + np.cross(s, UP)), 1.0)
    m.raw((np.array(V), np.array(T), np.array(U)), 'leaf', uv='keep', nrm=np.array(N), cols=np.clip(np.array(C), 0, 1))
    m.bake = dict(rays=6)


@model('world')
def tower(m):
    """A city block for skylines, 30 m square and 80 m tall."""
    m.box((0, 40, 0), (30, 80, 30), 'windows', '#c8ccd0'); m.box((0, 81, 0), (31, 2, 31), 'concrete', '#a0a0a0'); m.box((4, 85, 0), (10, 6, 10), 'concrete', '#909090')
    m.cyl((-6, 82, 5), 0.3, 14, 'steel', STEEL, 4); m.bake = dict(rays=2)


@model('world')
def watertower(m):
    for i in range(4):
        a = i * 1.571 + 0.78; m.tube([(math.cos(a) * 3, 0, math.sin(a) * 3), (math.cos(a) * 2, 10, math.sin(a) * 2)], 0.15, 'rust', '#c0b0a0', 5)
    m.lathe([(0, 9.5), (3, 10), (3, 14), (0, 15.5)], mat='corrugated', col='#a8a098', seg=18)


# ================================================================== small things
@model('things')
def ant(m):
    """A brown ant, built 1 unit long."""
    C = '#6a3a20'
    m.ball((0, 0.22, 0.36), (0.13, 0.11, 0.14), 'gloss', C, 14); m.ball((0, 0.22, 0.08), (0.08, 0.09, 0.17), 'gloss', C, 12)
    m.ball((0, 0.22, -0.12), 0.04, 'gloss', C, 8); m.ball((0, 0.24, -0.36), (0.17, 0.15, 0.22), 'gloss', '#4a2814', 16)
    for k in range(3): ring(m, (0, 0.24, -0.28 - k * 0.08), 0.165 - abs(k - 1) * 0.015, 0.008, 'gloss', '#2a160c', 16, 4, (90, 0, 0))
    for s in (-1, 1):
        m.ball((s * 0.11, 0.26, 0.38), 0.035, 'gloss', '#0a0806', 8)
        m.tube([(s * 0.05, 0.3, 0.46), (s * 0.14, 0.45, 0.55), (s * 0.2, 0.4, 0.75)], [0.012, 0.01, 0.012], 'gloss', C, 4)
        m.tube([(s * 0.06, 0.17, 0.47), (s * 0.02, 0.15, 0.56)], [0.02, 0.005], 'gloss', '#3a2010', 4)
    m.bake = dict(rays=6, ground=False)


@model('things')
def antleg(m):
    """One leg reaching along +x from the hip."""
    m.tube([(0, 0, 0), (0.16, 0.1, 0), (0.3, -0.2, 0.02)], [0.018, 0.015, 0.008], 'gloss', '#5a3018', 5); m.bake = dict(rays=2, ground=False)


@model('things')
def spider(m):
    m.ball((0, 0, -0.3), (0.3, 0.25, 0.38), 'gloss', '#3a3028', 12); m.ball((0, 0, 0.15), (0.18, 0.14, 0.2), 'gloss', '#2a221c', 10)
    for s in (-1, 1):
        for k in range(4): m.tube([(s * 0.1, 0, 0.2 - k * 0.06), (s * 0.5, 0.3 - k * 0.2 + 0.3, 0.1), (s * 0.8, 0.5 - k * 0.35, 0)], [0.03, 0.025, 0.01], 'gloss', '#2a221c', 4)
    m.bake = dict(rays=3, ground=False)


@model('things')
def blade(m):
    """A blade of grass seen at an ant's scale."""
    P = np.array([[((i - 1) * 0.5 * (1 - t ** 2), t * 12, t * t * 4 + (0.1 if i == 1 else 0)) for t in np.linspace(0, 1, 10)] for i in range(3)])
    m.raw(geo.grid(P), 'petal', '#6a7a3a'); m.bake = dict(rays=2)


@model('things')
def tv(m):
    m.box((0, 0.3, 0), (1.4, 0.6, 0.5), 'darkwood', '#e0c0a0', 0.01); m.box((0, 0.95, 0), (0.8, 0.65, 0.5), 'gloss', '#2a2a2c', 0.04)
    m.quad((-0.05, 0.97, 0.255), 0.6, 0.48, 'screen', uv=SCR[3]); m.box((0.33, 0.8, 0.255), (0.04, 0.04, 0.01), 'glow', '#ff2010')


@model('things')
def fishbowl(m):
    m.cyl((0, 0, 0), 0.3, 0.9, 'wood', '#6a5040', 12)
    m.lathe([(0.12, 0.9), (0.24, 1.0), (0.26, 1.12), (0.2, 1.26), (0.17, 1.3)], mat='clear', col='#c0e0ff', seg=20)
    m.cyl((0, 0.92, 0), 0.14, 0.04, 'plain', '#8a7a60', 12)
    for x in (-0.06, 0.07): m.ball((x, 1.22, 0.03), (0.05, 0.02, 0.015), 'gloss', '#e07020', 8)


@model('things')
def laptop(m):
    m.box((0, 0.015, 0), (0.36, 0.025, 0.25), 'gloss', '#3a3c40', 0.005)
    with m((0, 0.03, -0.12), (-15, 0, 0)): m.box((0, 0.12, 0), (0.36, 0.24, 0.015), 'gloss', '#3a3c40'); m.quad((0, 0.12, 0.01), 0.32, 0.2, 'screen', uv=SCR[3])


@model('things')
def fan(m):
    """A wall ventilation fan centred on the origin, facing +z."""
    m.box((0, 0, 0), (0.8, 0.8, 0.1), 'metal', '#7a8078', 0.02); m.cyl((0, 0, 0.05), 0.33, 0.01, 'plain', '#0c0c0c', 20, rot=(90, 0, 0))
    for i in range(4):
        with m((0, 0, 0.08), (0, 0, i * 90)): m.box((0.16, 0, 0), (0.26, 0.12, 0.01), 'steel', '#8a8a80', rot=(25, 0, 0))
    for k in range(-3, 4): m.box((0, k * 0.1, 0.12), (0.7, 0.012, 0.012), 'steel', '#606460')
    m.tube([(0.3, -0.4, 0.06), (0.3, -1.2, 0.06)], 0.006, 'plain', '#c8c0b0', 3); m.bake = dict(ground=False)


@model('things')
def redphone(m):
    m.box((0, 0.06, 0), (0.22, 0.12, 0.24), 'gloss', '#b01c18', 0.03, taper=(0.7, 0.8)); m.cyl((0, 0.1, 0.06), 0.06, 0.02, 'gloss', '#e0e0d8', 14, rot=(30, 0, 0))
    m.tube([(-0.13, 0.13, -0.05), (-0.08, 0.17, -0.05), (0.08, 0.17, -0.05), (0.13, 0.13, -0.05)], 0.03, 'gloss', '#b01c18', 8)


@model('things')
def suitcase(m):
    m.box((0, 0.12, 0), (0.7, 0.24, 0.45), 'leather', '#6a6a70', 0.03); m.box((0, 0.36, -0.24), (0.7, 0.45, 0.08), 'leather', '#6a6a70', 0.02, rot=(-10, 0, 0))
    m.box((0, 0.27, 0), (0.5, 0.08, 0.36), 'linen', '#2a3040', 0.03)


@model('things')
def wine(m):
    m.lathe([(0, 0), (0.04, 0), (0.04, 0.2), (0.015, 0.25), (0.015, 0.31), (0, 0.31)], mat='glass', col='#1a3020', seg=12)
    for x in (-0.15, 0.15):
        m.lathe([(0, 0), (0.035, 0), (0.005, 0.01), (0.005, 0.09), (0.04, 0.14), (0.035, 0.2)], (x, 0, 0.1), 'clear', '#ffffff', 12)
        m.ball((x, 0.135, 0.1), (0.033, 0.025, 0.033), 'gloss', '#6a0818', 10)


@model('things')
def cask(m):
    with m((0, 0.4, 0), (0, 0, 90)):
        m.lathe([(0, -0.5), (0.3, -0.5), (0.38, 0), (0.3, 0.5), (0, 0.5)], mat='planks', col='#a09080', seg=16)
        for y in (-0.35, 0.35): ring(m, (0, y, 0), 0.335, 0.015, 'rust', '#ffffff', 16, 4)
    for x in (-0.3, 0.3): m.box((x, 0.08, 0), (0.1, 0.16, 0.7), 'wood', '#5a4030')


@model('things')
def meteorites(m):
    m.box((0, 0.4, 0), (1.4, 0.8, 0.7), 'darkwood', '#e0c0a0', 0.02); m.box((0, 0.81, 0), (1.3, 0.02, 0.6), 'velvet', '#6a1a20')
    for i in range(3):
        with m((-0.4 + i * 0.4, 0.82, 0)): rock(m, (0.12, 0.1, 0.1), 30 + i, 'steel', '#5a5450', 6, True, 0.35)


@model('things')
def cup(m):
    m.lathe([(0, 0), (0.25, 0), (0.05, 0.1), (0.04, 0.7), (0.3, 0.75), (0, 0.76)], mat='gloss', col='#f0f0f0', seg=20)
    m.cyl((0, 0.76, 0), 0.035, 0.1, 'gloss', '#ffffff', 12, r2=0.045); ring(m, (0, 0.78, 0), 0.04, 0.006, 'glow', '#ff8040', 12, 4)


@model('things')
def medbed(m):
    m.lathe([(0, 0), (0.5, 0), (0.3, 0.4), (0, 0.45)], mat='gloss', col='#e8ecf0', seg=20)
    m.box((0, 0.55, 0), (1.0, 0.2, 2.1), 'gloss', '#f0f2f4', 0.08, seg=2); m.box((0, 0.7, 0), (0.9, 0.12, 2.0), 'linen', '#d0e0ea', 0.05, seg=2)
    m.box((0, 0.8, -0.75), (0.6, 0.1, 0.35), 'linen', '#ffffff', 0.04, seg=2); m.box((0, 0.5, 0), (1.02, 0.03, 2.0), 'glow', '#60c0ff')
    screen(m, (0.75, 1.3, -0.7), 0.6, 0.4, 1, (0, -30, 0), False)


@model('things')
def lounge(m):
    m.box((0, 0.3, 0), (2.4, 0.45, 1.0), 'linen', '#c8b8a8', 0.18, seg=3); m.box((0, 0.7, -0.38), (2.4, 0.6, 0.3), 'linen', '#c8b8a8', 0.14, seg=3)
    for s in (-1, 1): m.box((s * 1.1, 0.55, 0), (0.3, 0.4, 1.0), 'linen', '#c8b8a8', 0.14, seg=3)
    m.box((0, 0.06, 0), (2.0, 0.03, 0.8), 'glow', '#ffc890')


@model('things')
def robot(m):
    """A serving robot."""
    m.lathe([(0, 0.2), (0.2, 0.25), (0.28, 0.8), (0.25, 1.2), (0.12, 1.35), (0, 1.36)], mat='gloss', col='#f0f0f2', seg=18)
    m.ball((0, 1.5, 0), (0.18, 0.15, 0.18), 'gloss', '#f0f0f2', 14); m.box((0, 1.52, 0.16), (0.2, 0.04, 0.04), 'glow', '#ff3020')
    ring(m, (0, 0.22, 0), 0.2, 0.03, 'glow', '#60c0ff', 16, 4)
    for s in (-1, 1): m.tube([(s * 0.26, 1.15, 0), (s * 0.4, 0.95, 0.2), (s * 0.3, 1.0, 0.5)], 0.035, 'steel', STEEL, 6)
    m.cyl((0, 1.03, 0.5), 0.3, 0.02, 'steel', '#d0d0d0', 16)


@model('things')
def scanner(m):
    """The ring of the mental seal imager."""
    ring(m, (0, 1.4, 0), 1.2, 0.3, 'gloss', '#e8ecf0', 36, 10, (90, 0, 0)); ring(m, (0, 1.4, 0), 0.92, 0.04, 'glow', '#60a0ff', 36, 4, (90, 0, 0))
    m.box((0, 0.2, 0), (2, 0.4, 1), 'gloss', '#d0d4d8', 0.08); m.box((0, 0.95, 1.2), (0.6, 0.1, 2.4), 'gloss', '#f0f0f0', 0.04); m.box((0, 0.45, 1.8), (0.4, 0.9, 0.5), 'gloss', '#d0d4d8', 0.05)


@model('things')
def vitrine(m):
    m.box((0, 0.5, 0), (1.0, 1.0, 0.8), 'marble', '#d8d0c4', 0.02); m.box((0, 1.4, 0), (0.9, 0.8, 0.7), 'clear', '#ffffff')
    m.lathe([(0, 1.0), (0.1, 1.0), (0.2, 1.2), (0.18, 1.4), (0.08, 1.55), (0.12, 1.65), (0, 1.65)], mat='gloss', col='#3a5a8a', seg=16)


@model('things')
def goldmask(m):
    m.box((0, 0.55, 0), (0.8, 1.1, 0.8), 'marble', '#3a3a3e', 0.02); m.box((0, 1.5, 0), (0.7, 0.8, 0.7), 'clear', '#ffffff')
    m.ball((0, 1.5, 0), (0.16, 0.22, 0.12), 'steel', GOLD, 16); m.box((0, 1.42, -0.05), (0.46, 0.5, 0.12), 'steel', '#c8a050', 0.05, taper=(0.7, 1))
    for s in (-1, 1): m.box((s * 0.06, 1.54, 0.11), (0.06, 0.02, 0.02), 'gloss', '#1a2a6a')


@model('things')
def bust(m):
    m.box((0, 0.6, 0), (0.6, 1.2, 0.6), 'marble', '#b8b0a4', 0.02); m.ball((0, 1.35, 0), (0.28, 0.16, 0.16), 'marble', '#f0ece4', 14)
    m.cyl((0, 1.4, 0), 0.07, 0.15, 'marble', '#f0ece4', 10); m.ball((0, 1.66, 0.02), (0.12, 0.16, 0.14), 'marble', '#f0ece4', 14)


@model('things')
def tomatoes(m):
    r = np.random.default_rng(1)
    for _ in range(9): m.ball((r.normal() * 0.4, 0.04, r.normal() * 0.4), (0.05, 0.04, 0.05), 'gloss', '#c02818', 8)


@model('things')
def backpack2(m):
    m.box((0, 0.3, 0), (0.4, 0.6, 0.28), 'linen', '#4a5040', 0.08, seg=2); m.box((0, 0.22, 0.16), (0.28, 0.25, 0.1), 'linen', '#3a4034', 0.04)
    m.tube([(0.25, 0.2, 0), (0.25, 0.9, 0)], 0.02, 'wood', '#8a6a48', 6); m.prism([(-0.1, 0.25), (0.1, 0.25), (0.09, 0.08), (0, 0), (-0.09, 0.08)], 0.015, 'steel', '#707478', (0.25, 0, 0))


@model('things')
def dig(m):
    m.box((0, 0.01, 0), (1.0, 0.02, 2.0), 'plain', '#0a0806'); m.ball((1.2, 0, 0), (0.7, 0.45, 1.1), 'mud', '#ffffff', 12, bump=0.2)
    m.tube([(1.2, 0.3, 0), (1.3, 1.3, 0.1)], 0.025, 'wood', '#8a6a48', 6); m.box((1.3, 1.32, 0.1), (0.15, 0.04, 0.04), 'wood', '#8a6a48')


@model('things')
def bouquet(m):
    m.cyl((0, 0, 0), 0.03, 0.35, 'plain', '#e8e4d8', 8, r2=0.14, rot=(70, 0, 0))
    for i in range(7): m.ball((math.cos(i) * 0.09, 0.12 + math.sin(i) * 0.08, 0.36), 0.05, 'plain', '#f4f0e8' if i % 3 else '#e8c860', 6)


@model('things')
def crib(m):
    m.box((0, 0.4, 0), (0.7, 0.1, 1.3), 'wood', '#e8e0d0'); m.box((0, 0.5, 0), (0.62, 0.1, 1.22), 'linen', '#f0e8e0', 0.03)
    for s in (-1, 1):
        m.box((s * 0.34, 0.95, 0), (0.04, 0.04, 1.3), 'wood', '#e8e0d0'); m.box((0, 0.5, s * 0.65), (0.7, 1.0, 0.04), 'wood', '#e8e0d0')
        for k in range(10): m.box((s * 0.34, 0.7, -0.58 + k * 0.13), (0.025, 0.5, 0.025), 'wood', '#e8e0d0')
    m.box((0, 0.56, 0.1), (0.4, 0.01, 0.3), 'plain', '#ffffff', rot=(0, 15, 0))


@model('things')
def sunlamp(m):
    m.cyl((0, 0, 0), 0.3, 0.05, 'steel', STEEL, 12); m.cyl((0, 0, 0), 0.03, 2.0, 'steel', STEEL, 6)
    m.box((0, 2.1, 0), (1.0, 0.6, 0.15), 'gloss', '#d0d0d0', 0.03, rot=(20, 0, 0)); m.box((0, 2.07, 0.08), (0.9, 0.5, 0.02), 'glow', '#fff0d0', rot=(20, 0, 0))


@model('things')
def notebook(m):
    m.box((0, 0.01, 0), (0.16, 0.02, 0.22), 'leather', '#8a6040'); m.box((0, 0.022, 0), (0.15, 0.005, 0.21), 'plain', '#f0ead8'); m.tube([(0.1, 0.03, -0.08), (0.12, 0.03, 0.08)], 0.005, 'plain', '#d0a020', 5)
    m.bake = dict(ground=False)


@model('things')
def lectern(m):
    m.box((0, 0.55, 0), (0.8, 1.1, 0.5), 'marble', '#4a6a5a', 0.03, taper=(1.2, 1.1)); m.cyl((0, 0.75, 0.27), 0.18, 0.02, 'steel', GOLD, 16, rot=(90, 0, 0))


@model('things')
def seats(m):
    """A curved row of delegates' desks, 8 m wide, facing -z."""
    for i in range(6):
        a = (i - 2.5) * 0.12
        with m((math.sin(a) * 12, 0, math.cos(a) * 12 - 12), (0, math.degrees(a), 0)):
            m.box((0, 0.4, 0), (1.42, 0.8, 0.5), 'wood', '#b08a60'); m.box((0, 0.45, 0.8), (0.55, 0.1, 0.5), 'leather', '#c0a080'); m.box((0, 0.8, 1.05), (0.55, 0.7, 0.1), 'leather', '#c0a080')
            m.box((0, 0.2, 0.8), (0.1, 0.4, 0.1), 'steel', DARK)


@model('things')
def cabinseat(m):
    m.box((0, 0.25, 0), (0.5, 0.5, 0.5), 'metal', DARK); m.box((0, 0.5, 0), (0.65, 0.18, 0.65), 'leather', '#e8d8c0', 0.06, seg=2)
    m.box((0, 0.95, -0.3), (0.65, 0.9, 0.18), 'leather', '#e8d8c0', 0.07, rot=(-10, 0, 0), seg=2)
    for s in (-1, 1): m.box((s * 0.36, 0.68, 0), (0.1, 0.2, 0.6), 'leather', '#e8d8c0', 0.04)


@model('things')
def figure(m):
    """A distant member of a crowd."""
    for s in (-1, 1): m.tube([(s * 0.1, 0, 0), (s * 0.1, 0.9, 0)], [0.06, 0.09], 'plain', '#505050', 5, caps=False); m.tube([(s * 0.22, 1.4, 0), (s * 0.27, 0.85, 0.03)], [0.06, 0.04], 'plain', '#ffffff', 4, caps=False)
    m.lathe([(0.16, 0.85), (0.17, 1.1), (0.21, 1.38), (0.08, 1.5)], mat='plain', col='#ffffff', seg=7, sz=0.65)
    m.ball((0, 1.63, 0), (0.1, 0.12, 0.11), 'plain', '#c8a088', 7); m.bake = dict(rays=2)


@model('things')
def kneeler(m):
    """A kneeling pilgrim in luminous clothes."""
    for s in (-1, 1): m.tube([(s * 0.12, 0.08, -0.4), (s * 0.12, 0.08, 0.05), (s * 0.11, 0.55, -0.05)], 0.08, 'plain', '#808080', 5)
    m.tube([(0, 0.55, -0.05), (0, 1.05, 0.05)], [0.16, 0.19], 'plain', '#ffffff', 7, flat=0.7, up=(0, 0, 1))
    m.ball((0, 1.22, 0.1), (0.1, 0.12, 0.11), 'plain', '#c8a088', 7)
    ring(m, (0, 1.05, 0.05), 0.12, 0.025, 'glow', '#ffffff', 8, 3); ring(m, (0, 0.65, -0.03), 0.17, 0.02, 'glow', '#ffffff', 8, 3)
    m.bake = dict(rays=2)


@model('things')
def floater(m):
    """A distant crew member adrift in weightlessness, centred on the chest."""
    m.tube([(0, -0.3, 0), (0, 0.25, 0)], [0.15, 0.2], 'plain', '#ffffff', 6, flat=0.7, up=(0, 0, 1)); m.ball((0, 0.45, 0), 0.12, 'plain', '#c8a088', 6)
    for s in (-1, 1):
        m.tube([(s * 0.1, -0.3, 0), (s * 0.12, -0.7, 0.12), (s * 0.12, -1.1, 0)], [0.09, 0.07, 0.05], 'plain', '#c0c0c0', 4, caps=False)
        m.tube([(s * 0.2, 0.2, 0), (s * 0.35, -0.25, 0.1)], [0.06, 0.04], 'plain', '#ffffff', 4, caps=False)
    m.bake = dict(rays=1, ground=False)


def _sheet(m, P, col, shade=None, mat='linen', centre=(0, 1, 0)):
    """A sheet of cloth through the grid P[around, along], shaded per vertex."""
    v, t, _ = geo.grid(P); t = geo.outward(v, t, centre)
    L = lambda Q: np.concatenate([np.zeros(Q.shape[:1] + (1,)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=2), 1)], 1)
    uv = np.stack([L(P.transpose(1, 0, 2)).T, L(P)], -1).reshape(-1, 2) / 0.5
    g = np.ones(len(v)) if shade is None else np.broadcast_to(shade, P.shape[:2]).ravel()
    m.raw((v, t, uv), mat, uv='keep', cols=np.clip(hexc(col) * g[:, None], 0, 1))


def _cloak(m, prof, col, folds=11, amp=0.05, seed=0, gap=None, rag=0.0, n=72, k=18, lean=0.0):
    """A folded cloak hanging through (y, half width, half depth) from hem to neck. gap(u) opens the front."""
    r = np.random.default_rng(seed); ph = r.uniform(0, 6.28, 3)
    pr = geo.spline(prof, k); u = np.linspace(0, 1, k)
    g0 = np.array([gap(x) if gap else 0.0 for x in u])
    s = np.linspace(0, 1, n + 1)[:, None]; A = g0 + s * (2 * np.pi - 2 * g0)
    Y = pr[:, 0][None, :] + 0 * A
    f = np.sin(A * folds + ph[0] + 0.8 * np.sin(A * 3 + ph[1]) + u * 1.5) * 0.7 + np.sin(A * (folds * 2 + 1) + ph[2]) * 0.3
    d = amp * (1 - u) ** 1.3
    W, D = pr[:, 1] + f * d, pr[:, 2] + f * d
    if rag: Y = Y + rag * (1 - u) ** 6 * (0.5 + 0.5 * np.sin(A * 17 + ph[1]) * np.sin(A * 7 + ph[0]))
    P = np.stack([np.sin(A) * W, Y, np.cos(A) * D + lean * u], -1)
    _sheet(m, P, col, (0.72 + 0.28 * f * (1 - u) + 0.2 * u) * (0.8 + 0.25 * u), centre=(0, pr[:, 0].mean(), 0))


@model('things')
def hunter(m):
    """A cloaked hunter of the dark forest, its face lost in a deep hood."""
    C, C2, VOID, IRON = '#30343c', '#262930', '#040405', '#3c3e44'
    # body under the cloak
    for s in (-1, 1):
        z = 0.08 * s
        m.tube([(s * 0.11, 0.95, 0), (s * 0.13, 0.5, z + 0.04), (s * 0.14, 0.08, z)], [0.1, 0.075, 0.06], 'linen', '#1c1e22', 10, n=6)
        m.ball((s * 0.14, 0.07, z + 0.06), (0.07, 0.07, 0.15), 'leather', '#806050', 10)
    m.lathe([(0.17, 0.85), (0.16, 1.05), (0.2, 1.3), (0.19, 1.42), (0.08, 1.52)], mat='linen', col='#1e2026', seg=16, sz=0.7)
    m.lathe([(0.172, 1.0), (0.172, 1.07)], mat='leather', col='#c0a080', seg=16, sz=0.74)
    m.box((0, 1.035, 0.13), (0.07, 0.06, 0.02), 'steel', IRON)
    # long cloak, parted at the front, and a shorter mantle over the shoulders
    _cloak(m, [(0.04, 0.43, 0.36), (0.5, 0.34, 0.28), (1.0, 0.27, 0.22), (1.35, 0.27, 0.2), (1.5, 0.14, 0.13)], C, 13, 0.07, 3, gap=lambda u: 0.42 * (1 - u) ** 1.5 + 0.02, rag=0.12, lean=0.03)
    _cloak(m, [(1.1, 0.35, 0.27), (1.28, 0.32, 0.24), (1.42, 0.27, 0.2), (1.5, 0.19, 0.16), (1.56, 0.12, 0.13)], C2, 9, 0.035, 8, rag=0.1, n=60, k=12, lean=0.05)
    # cowl
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    m.raw(geo.tube(np.stack([np.sin(a) * 0.14, 1.52 + 0.012 * np.sin(a * 5) - 0.03 * np.cos(a), np.cos(a) * 0.14 + 0.05], 1), 0.04, 10, closed=True), 'linen', C2)
    # hood: rings from the back of the head to the brim, the brim drawn forward to a peak
    th = np.linspace(0, 2 * np.pi, 41)[:, None]; u = np.linspace(0, 1, 16)[None, :]
    prof = geo.spline([(0.0, -0.27, 0.07), (0.07, -0.17, 0.04), (0.135, -0.05, 0.02), (0.15, 0.07, 0.01), (0.14, 0.18, -0.005), (0.13, 0.25, -0.02)], 16)
    R, Z, O = prof[:, 0], prof[:, 1], prof[:, 2]
    cx, cy = np.sin(th), np.cos(th)
    peak = np.maximum(cy, 0) ** 6
    fold = 1 + 0.05 * np.sin(th * 7 + u * 3) * (1 - u)
    low = np.maximum(-cy, 0)
    X = cx * R * (0.85 + 0.35 * low) * fold; Y = 1.67 + O + cy * R * 1.2 * fold + peak * 0.04 * u ** 2 - low ** 2 * 0.06
    Zz = 0.06 + Z + (peak * 0.08 - low * 0.1) * u ** 2
    P = np.stack([X + 0 * u, Y + 0 * u, Zz + 0 * th], -1)
    _sheet(m, P, C, 0.75 + 0.3 * u + 0 * th, centre=(0, 1.67, 0.05))
    inner = np.stack([X * 0.93, 1.67 + (Y - 1.67) * 0.93, Zz - 0.012], -1)
    v, t, uv = geo.grid(inner); t = geo.outward(v, t, (0, 1.67, 0.05))[:, ::-1]
    m.raw((v, t, uv), 'plain', VOID)
    m.raw(geo.tube(P[:-1, -1], 0.01, 6, closed=True, up=(0, 0, 1)), 'linen', C)
    m.ball((0, 1.66, 0.08), (0.1, 0.13, 0.1), 'plain', VOID, 12)
    # arms and the long weapon they carry
    A0, A1 = np.array([-0.2, 1.02, 0.12]), np.array([0.12, 1.3, 1.05])
    d = norm(A1 - A0); at = lambda k: A0 + d * k
    for sh, el, hd in (((-0.22, 1.4, 0.03), (-0.3, 1.12, 0.02), at(0.22) - [0, 0.04, 0]), ((0.22, 1.4, 0.03), (0.27, 1.13, 0.25), at(0.62) - [0, 0.05, 0])):
        sh, el = np.array(sh), np.array(el); cuff = el + (hd - el) * 0.85
        m.tube([sh, el, cuff], [0.07, 0.055, 0.06], 'linen', C2, 10, n=8)
        m.ball(el + (hd - el) * 0.4 - [0, 0.07, 0], (0.035, 0.08, 0.09), 'linen', C2, 10, rot=(0, math.degrees(math.atan2(*(hd - el)[[0, 2]])), 0))
        m.ball(hd, (0.045, 0.045, 0.055), 'leather', '#a08070', 8)
    m.tube([at(-0.15), at(0.0), at(0.2)], [0.05, 0.035, 0.04], 'darkwood', '#c0a090', 8, flat=1.5)
    m.tube([at(0.18), at(0.7)], [0.04, 0.03], 'steel', IRON, 8, flat=1.3)
    m.tube([at(0.7), at(1.2)], [0.02, 0.016], 'steel', IRON, 8)
    m.tube([at(1.12), at(1.25)], [0.03, 0.026], 'steel', '#303236', 8)
    m.tube([at(0.3) + [0, 0.075, 0], at(0.6) + [0, 0.075, 0]], [0.022, 0.028], 'steel', '#303236', 8)
    for k in (0.36, 0.54): m.tube([at(k), at(k) + [0, 0.07, 0]], 0.012, 'steel', IRON, 4)
    m.bake = dict(rays=16, dist=0.4)


@model('things')
def bunting(m):
    pts = [(x, -0.6 * (1 - (x / 5) ** 2), 0) for x in np.linspace(-5, 5, 21)]; m.tube(pts, 0.01, 'plain', '#303030', 3)
    for i, (x, y, z) in enumerate(pts[1:-1]): m.ball((x, y - 0.12, z), 0.1, 'glow', ['#ff5030', '#ffc040', '#40c0ff', '#80ff60'][i % 4], 6)
    m.bake = dict(ground=False, rays=1)


@model('things')
def container(m):
    m.box((0, 1.3, 0), (2.44, 2.6, 6.1), 'corrugated', '#ffffff', 0.02)
    for s in (-1, 1): m.box((s * 0.4, 1.3, 3.07), (0.05, 2.4, 0.05), 'steel', '#606060')


@model('things')
def drum(m):
    m.cyl((0, 0, 0), 0.3, 0.9, 'rust', '#a0b0c0', 14)
    for y in (0.3, 0.6): ring(m, (0, y, 0), 0.3, 0.015, 'rust', '#a0b0c0', 14, 4)


@model('things')
def pallet(m):
    for k in range(5): m.box((-0.5 + k * 0.25, 0.13, 0), (0.18, 0.03, 1.2), 'planks', '#e0c8a0')
    for z in (-0.5, 0, 0.5): m.box((0, 0.06, z), (1.2, 0.1, 0.1), 'planks', '#c0a880')
    m.box((0, 0.5, 0), (1.0, 0.7, 1.0), 'linen', '#8a8070', 0.05)


@model('things')
def floodlight(m):
    m.cyl((0, 0, 0), 0.15, 12, 'steel', '#808488', 8, r2=0.1); m.box((0, 12, 0.2), (2, 0.8, 0.3), 'metal', DARK, rot=(30, 0, 0)); m.box((0, 11.92, 0.35), (1.8, 0.6, 0.05), 'glow', '#fff0d8', rot=(30, 0, 0))


if __name__ == '__main__':
    run(lite=('flycar2', 'citytree', 'citytree2', 'secretariat', 'tower', 'ruin', 'carrier', 'figure', 'kneeler', 'floater', 'bamboo', 'tanker', 'greenhouse'))
