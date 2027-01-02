"""blender -b --python siege.py -- [name ...]
Props for the catacombs and the theatre being built in the castle yard."""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU
from mathutils import Vector, noise


def gargoyle():
    # Crouching stone gargoyle on a corbel. Back at z = 0, leans out toward +Z.
    m = Model('gargoyle', 71)
    ST, ST2 = 'r#6a6670', 'r#56525c'
    m.box(ST2, 0, -0.5, 0.5, 1.1, 0.5, 1.0, b=0.05, taper=(1.3, 1.3))
    m.box(ST, 0, 0, 0.55, 1.5, 0.15, 1.3, b=0.04)
    m.meta(ST, [(0, 0.6, 0.5, 0.38, 1, 1.1, 1), (0, 1.0, 0.8, 0.34), (0, 1.25, 1.15, 0.26), (0, 1.18, 1.45, 0.15, 1, 0.8, 1.3),
                ('cap', (0.3, 0.9, 0.8), (0.35, 0.2, 1.05), 0.1), ('cap', (-0.3, 0.9, 0.8), (-0.35, 0.2, 1.05), 0.1),
                (0.35, 0.45, 0.45, 0.22), (-0.35, 0.45, 0.45, 0.22)], res=0.06, dec=0.6)
    for s in (-1, 1):
        m.tube(ST2, [(s * 0.15, 1.42, 1.1), (s * 0.3, 1.65, 1.0), (s * 0.32, 1.8, 0.8)], lambda u: 0.07 * (1 - u) + 0.01, n=6)
        m.ball('f#1a1820', s * 0.12, 1.3, 1.36, 0.05, n=1)
        # folded wing
        pts = [(0, 0), (0.5, 0.9), (1.1, 1.3), (1.0, 0.7), (1.2, 0.5), (0.8, 0.4), (0.85, 0.1), (0.5, 0.15)]
        m.prism(ST2, [(s * x, y) for x, y in pts] if s > 0 else [(s * x, y) for x, y in pts][::-1], 0.06, x=s * 0.2, y=0.7, z=0.45, ry=s * 0.5, b=0.02)
        m.tube(ST, [(s * 0.2, 0.8, 0.5), (s * 0.6, 1.6, 0.3), (s * 1.15, 2.0, -0.05)], 0.05, n=6)
    m.box('f#1a1820', 0, 1.08, 1.55, 0.18, 0.05, 0.2, b=0)
    m.save()


def propdragon():
    # Pantomime dragon head on carrying poles. Faces +Z, about 3 m long.
    m = Model('propdragon', 72)
    RED, RED2, DARK = 'k#b83a48', 'k#8a2438', 'f#3a1018'
    m.meta(RED, [(0, 1.9, 0, 0.55, 1, 0.95, 1.1), (0, 1.8, 0.8, 0.36, 1, 0.8, 1.6), (0, 1.85, 1.35, 0.3, 1.1, 0.8, 1), (0, 1.4, -0.6, 0.42, 1, 1.2, 1.2)], res=0.07, dec=0.6)
    m.ball(RED2, 0, 1.42, 0.85, 0.3, 0.12, 0.65, n=2, rot=(0.25, 0, 0))
    m.ball(DARK, 0, 1.58, 0.9, 0.26, 0.1, 0.55, n=1)
    for i in range(5):
        for s in (-1, 1): m.cyl('k#f4ecd8', s * 0.22, 1.66, 0.6 + i * 0.18, 0.04, 0.12, r2=0, n=5, rx=math.pi)
    for s in (-1, 1):
        m.ball('k#f8f4e8', s * 0.36, 2.15, 0.38, 0.2, 0.22, 0.16, n=2)
        m.ball('g#1a1010', s * 0.42, 2.15, 0.52, 0.08, 0.1, 0.05, n=1)
        m.tube(RED2, [(s * 0.18, 2.38, 0.45), (s * 0.38, 2.45, 0.4), (s * 0.55, 2.35, 0.25)], 0.06, n=6)
        m.ball(DARK, s * 0.13, 1.98, 1.6, 0.07, 0.05, 0.05, n=1)
        for k in range(3):
            a = 0.5 + k * 0.45
            m.tube(RED2, [(s * 0.4, 2.0 - k * 0.2, -0.2), (s * (0.7 + 0.2 * k), 2.3 - k * 0.3, -0.6), (s * (0.9 + 0.25 * k), 2.6 - k * 0.45, -1.0)], lambda u: 0.09 * (1 - u) + 0.02, n=6)
        m.cyl('w#8a6038', s * 0.45, 1.3, -1.8, 0.04, 3.2, n=6, rx=math.pi / 2)
    for k in range(5):
        a = (k - 2) * 0.3
        m.tube(RED2, [(math.sin(a) * 0.3, 2.3, 0.0), (math.sin(a) * 0.6, 2.8, -0.2), (math.sin(a) * 0.9, 3.1 - abs(a) * 0.3, -0.6)], lambda u: 0.08 * (1 - u) + 0.03, n=6)
        m.ball(RED2, math.sin(a) * 0.9, 3.1 - abs(a) * 0.3, -0.6, 0.06, n=1)
    # cloth body trailing behind
    m.grid(RED2, 12, 10, lambda u, v: (math.cos(u * math.pi) * (0.6 + 0.1 * math.sin(v * 12)), 1.0 + math.sin(u * math.pi) * 0.7 - v * 0.3, -0.6 - v * 2.2), thick=0.03)
    m.save()


def showtower():
    # The half-built tower for Charming's show, with a bridge and scaffolding. About 20 m tall.
    m = Model('showtower', 73)
    ST, ST2, WOOD = 'lib_castle_stone|#b09a80', 's#9a8670', 'w#7a5a3a'
    R, H = 3.0, 13.0
    def body(u, v):
        a = u * TAU; r = R * (1.12 - 0.15 * v) + 0.05 * noise.noise(Vector((math.cos(a) * 3, v * 8, math.sin(a) * 3)))
        return (math.sin(a) * r, v * H, math.cos(a) * r)
    m.grid(ST, 28, 12, body, close_u=True, uv=lambda c: (math.atan2(c.x, c.z) * R, c.y))
    # corbels and parapet
    for i in range(20):
        a = i / 20 * TAU
        m.box(ST2, math.sin(a) * 2.95, H - 0.8, math.cos(a) * 2.95, 0.4, 0.8, 0.6, ry=a, b=0.03)
    m.lathe(ST2, 0, H, 0, [(3.3, 0), (3.35, 0.6), (3.2, 0.7)], n=28)
    # shingled witch-hat roof
    for k in range(9):
        t0, t1 = k / 9, (k + 1.3) / 9
        f = lambda t: 4.0 * (1 - min(t, 1)) ** 1.5
        m.lathe('w#6a4a34' if k % 2 else 'w#5a3e2c', 0, H + 0.6 + t0 * 8, 0, [(f(t0) + 0.12, 0), (f(t1), (t1 - t0) * 8)], n=24, cap=False)
    m.cyl('m#c8a040', 0, H + 8.2, 0, 0.08, 1.8, r2=0.02, n=6)
    # window and a jagged hole in the wall
    m.prism('f#1a1410', arch(1.2, 2.0, 6), 0.3, y=9.5, z=2.85)
    m.box(WOOD, 0, 9.3, 3.3, 2.0, 0.2, 1.2)
    hole = [(math.cos(i / 11 * TAU) * (0.9 + 0.4 * m.rnd.random()), math.sin(i / 11 * TAU) * (1.3 + 0.4 * m.rnd.random())) for i in range(11)]
    m.prism('f#140e0a', hole, 0.4, x=0.6, y=5.5, z=3.0, ry=0.2, b=0)
    # bridge to the east
    m.box(WOOD, 9, 8, 0, 13, 0.25, 2.2)
    for s in (-1, 1):
        m.box(WOOD, 9, 9.1, s * 1.05, 13, 0.12, 0.12)
        for i in range(7): m.box(WOOD, 3 + i * 2, 8.2, s * 1.05, 0.12, 1.0, 0.12, b=0.01)
        m.beam(WOOD, (3, 4, s * 0.9), (8, 8, s * 0.9), 0.25)
    # scaffold on the west
    for x in (-7, -4):
        for z in (-2, 2): m.box(WOOD, x, 0, z, 0.2, 12, 0.2, b=0.01)
    for y in (3, 6, 9, 11.8):
        m.box('w#9a7a50', -5.5, y, 0, 3.4, 0.12, 4.4, b=0.01)
        m.beam(WOOD, (-7, y - 3, -2), (-7, y, 2), 0.12); m.beam(WOOD, (-7, y - 3, 2), (-4, y, 2), 0.12)
    m.save()


run({'gargoyle': gargoyle, 'propdragon': propdragon, 'showtower': showtower})
