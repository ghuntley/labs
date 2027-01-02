"""blender -b --python tavern.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU
from mathutils import Vector, noise

WOOD, DARK, IRON = 'w#5a3a24', 'w#3a2416', 'm#2e2c30'


def crooked(m, x, z, r, h, lean=0.8, roof='h#3e3a44', st='lib_stone_rough'):
    """A leaning round tower with a bent witch-hat roof."""
    off = lambda t: (lean * t * t, 0.3 * lean * math.sin(t * 3))
    def body(u, v):
        a = u * TAU; ox, oz = off(v * 0.5); rr = r * (1.12 - 0.15 * v) * (1 + 0.04 * noise.noise(Vector((math.cos(a) * 2, v * 4, math.sin(a) * 2 + x))))
        return (x + ox + math.sin(a) * rr, v * h, z + oz + math.cos(a) * rr)
    m.grid(st, 20, 8, body, close_u=True, uv=lambda c: (math.atan2(c.x - x, c.z - z) * r, c.y))
    H = r * 3.2
    def cone(u, v):
        a = u * TAU; ox, oz = off(0.5 + v * 1.6); rr = r * 1.3 * (1 - v) ** 1.5 + 0.02
        return (x + ox + math.sin(a) * rr, h - 0.2 + v * H, z + oz + math.cos(a) * rr)
    m.grid(roof, 20, 12, cone, close_u=True, uv=lambda c: (math.atan2(c.x - x, c.z - z) * r, c.y))
    ox, oz = off(0.5); m.cyl(DARK, x + ox, h - 0.4, z + oz, r * 1.25, 0.25, n=20)


def appleinn():
    # The Poisoned Apple from outside. Door in the big tower at (3, 0, 3.3), facing +Z.
    m = Model('appleinn', 31); ST = 'lib_stone_rough'; RF = 'h#3e3a44'
    m.box(ST, -3, 0, -1, 10, 5, 7, b=0.1, cuts=2)
    m.prism(ST, [(-3.5, 0), (3.5, 0), (0, 4.5)], 10, x=-3, y=5, z=-1, ry=math.pi / 2)
    for s in (-1, 1):
        m.grid(RF, 12, 6, lambda u, v, s=s: (-8.6 + u * 11.2, 9.8 - v * 5.2 - 0.3 * math.sin(u * 3.1) - 0.2 * math.sin(v * 3), -1 + s * v * 4.3) if s > 0 else (2.6 - u * 11.2, 9.8 - v * 5.2 - 0.3 * math.sin((1 - u) * 3.1) - 0.2 * math.sin(v * 3), -1 - v * 4.3), thick=0.2)
    for dx in (-5.5, -2):
        m.box(ST, dx, 5.2, 1.2, 1.8, 2.2, 2, b=0.05); m.prism(RF, [(-1.2, 0), (1.2, 0), (0, 1.6)], 2.6, x=dx, y=7.3, z=1.2)
        m.prism('e#e88a30', arch(0.8, 1.2, 5), 0.1, x=dx, y=5.9, z=2.22)
    for dx in (-6, -2.5):
        m.prism(DARK, arch(1.6, 2.0, 6), 0.2, x=dx, y=1.6, z=2.52); m.prism('e#e88a30', arch(1.2, 1.6, 6), 0.2, x=dx, y=1.8, z=2.56)
        m.box(DARK, dx, 1.8, 2.68, 0.08, 1.6, 0.06, b=0); m.box(DARK, dx, 2.6, 2.68, 1.2, 0.08, 0.06, b=0)
    crooked(m, 3.5, 0, 3.3, 7.5, 0.9); crooked(m, -8.3, -2, 1.8, 8.5, -0.7); crooked(m, 0, -5, 2, 10, 0.6)
    m.prism(DARK, arch(2.4, 3.4, 8), 0.8, x=3.5, z=3.4); m.prism('e#d8701e', arch(1.8, 3.0, 8), 0.8, x=3.5, z=3.45)
    m.prism(WOOD, [(-0.9, 0), (-0.2, 0), (-0.2, 2.9), (-0.9, 2.1)], 0.1, x=3.5, z=3.9)
    for k in range(3): m.box(ST, 3.5, 0, 4.2 + k * 0.0, 3 - k * 0.3, 0.12, 1.2)
    m.box(ST, -5, 6, -3, 1.1, 5.5, 1.1, rz=0.06); m.box(ST, -5.3, 11.4, -3, 1.4, 0.4, 1.4)
    # hanging apple sign
    m.beam(IRON, (6.3, 4.2, 2.2), (8.2, 4.2, 3.4), 0.1)
    m.cyl(IRON, 7.8, 3.4, 3.15, 0.02, 0.8, n=4)
    m.meta('g#a01820', [(7.65, 2.9, 3.15, 0.38), (7.95, 2.9, 3.15, 0.38), (7.8, 2.7, 3.15, 0.36), (8.3, 2.95, 3.3, -0.25)], res=0.05)
    m.cyl(WOOD, 7.8, 3.2, 3.15, 0.04, 0.3, n=5); m.ball('k#4a8a2a', 8.0, 3.45, 3.15, 0.18, 0.04, 0.09, n=1)
    m.save()


def piano():
    m = Model('piano', 32); W = 'w#3a2018'
    m.box(W, 0, 0, -0.1, 1.7, 1.45, 0.5, b=0.03); m.box(W, 0, 1.45, -0.1, 1.8, 0.06, 0.6)
    m.box(W, 0, 0.68, 0.3, 1.7, 0.1, 0.4)
    m.box('g#e8e0c8', 0, 0.78, 0.32, 1.5, 0.03, 0.28, b=0)
    for i in range(28):
        if i % 7 in (2, 6): continue
        m.box('g#151515', -0.72 + i * 0.053, 0.81, 0.26, 0.028, 0.025, 0.16, b=0)
    for s in (-1, 1):
        m.box(W, s * 0.8, 0.68, 0.32, 0.1, 0.2, 0.42); m.lathe(W, s * 0.78, 0, 0.42, [(0.05, 0), (0.04, 0.3), (0.06, 0.5), (0.04, 0.7)], n=8)
    m.box('w#4a2a1e', 0, 0.95, 0.16, 1.3, 0.4, 0.03); m.box('f#d8ccb0', 0, 0.98, 0.2, 0.5, 0.3, 0.01, rx=-0.2, b=0)
    m.box(W, 0, 0.45, 1.0, 0.9, 0.08, 0.4); [m.box(W, i * 0.4, 0, 1.0 + j * 0.15, 0.05, 0.45, 0.05, b=0) for i in (-1, 1) for j in (-1, 1)]
    # tip jar and candle
    m.lathe('t#c8d8e0', 0.55, 1.51, -0.1, [(0.08, 0), (0.02, 0.05), (0.02, 0.12), (0.14, 0.22), (0.1, 0.36)], n=12, cap=False)
    m.cyl('m#d0a040', 0.55, 1.66, -0.1, 0.1, 0.06, n=10)
    m.cyl('v#e0d0b0', -0.6, 1.51, -0.1, 0.04, 0.2, n=8); m.ball('E#ffb040', -0.6, 1.75, -0.1, 0.02, 0.04, 0.02, n=1)
    m.save()


def pooltable():
    m = Model('pooltable', 33)
    m.box(WOOD, 0, 0.6, 0, 3.0, 0.25, 1.7, b=0.04); m.box('c#2a6a3a', 0, 0.85, 0, 2.7, 0.02, 1.4, b=0)
    for s in (-1, 1):
        m.box(DARK, 0, 0.85, s * 0.78, 3.0, 0.1, 0.16); m.box(DARK, s * 1.43, 0.85, 0, 0.16, 0.1, 1.7)
        for t in (-1, 1): m.lathe(WOOD, s * 1.2, 0, t * 0.6, [(0.1, 0), (0.14, 0.15), (0.08, 0.35), (0.13, 0.5), (0.1, 0.62)], n=10)
        for k in (-1, 0, 1): m.cyl('f#0a0a0a', k * 1.33, 0.86, s * 0.69, 0.08, 0.1, n=8)
    cols = ['#e8c020', '#2040c0', '#c02020', '#602080', '#e87020', '#208040', '#802020', '#101010']
    i = 0
    for row in range(4):
        for k in range(row + 1):
            m.ball('g' + cols[i % 8], 0.6 + row * 0.07, 0.91, (k - row / 2) * 0.08, 0.04, n=1); i += 1
    m.ball('g#f0f0e8', -0.7, 0.91, 0.1, 0.04, n=1)
    m.save()


def bull():
    # Mechanical bull. Origin at the pivot; rider sits near y = 0.75.
    m = Model('bull', 34); L = 'w#6a4028'
    m.meta(L, [(0, 0.45, 0, 0.4, 0.9, 0.9, 1.7), (0, 0.55, 0.55, 0.38), (0, 0.6, 1.0, 0.25, 0.9, 1.0, 1.2), (0, 0.5, 1.25, 0.16)], res=0.05, dec=0.6)
    for s in (-1, 1):
        m.tube('f#e8dcc0', [(s * 0.15, 0.75, 0.95), (s * 0.45, 0.8, 1.0), (s * 0.55, 1.1, 1.1)], lambda u: 0.06 * (1 - u) + 0.01, n=6)
        m.ball('g#101010', s * 0.17, 0.68, 1.15, 0.04, n=1)
        for t in (-1, 1): m.tube(L, [(s * 0.2, 0.3, t * 0.45), (s * 0.22, -0.1, t * 0.55)], 0.09, n=6)
    m.torus('m#d0a040', 0, 0.42, 1.42, 0.07, 0.015, n=10, m=5, rx=1.57)
    m.box('c#8a1a20', 0, 0.72, -0.05, 0.6, 0.1, 0.6, b=0.04)
    m.tube(L, [(0, 0.55, -0.7), (0, 0.4, -1.0), (0.1, 0.1, -1.05)], 0.03, n=5)
    m.save()


def skull():
    m = Model('skull', 35); B = 'v#d8ccb0'
    m.meta(B, [(0, 0.13, 0, 0.11, 1, 0.95, 1.15), (0, 0.06, 0.07, 0.07, 1.1, 0.8, 1), (0.045, 0.12, 0.12, -0.035), (-0.045, 0.12, 0.12, -0.035)], res=0.012, dec=0.5)
    m.box(B, 0, 0, 0.06, 0.1, 0.03, 0.08, b=0.01)
    m.cyl('v#f0e4c8', 0, 0.22, 0, 0.025, 0.12, n=8); m.ball('E#ffb040', 0, 0.37, 0, 0.016, 0.035, 0.016, n=1)
    m.save()


run({'appleinn': appleinn, 'piano': piano, 'pooltable': pooltable, 'bull': bull, 'skull': skull})
