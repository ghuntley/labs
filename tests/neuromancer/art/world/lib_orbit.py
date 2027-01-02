# Fittings of Marcus Garvey and the Zion cluster.
import math, random
import numpy as np
from orbitgeo import *
from kit import piece, family
import art, bl

DEPS = ('orbitgeo.py',)
BODY = ['#6a6c64', '#8a8272', '#4e5650', '#7a5a3a', '#5a6068', '#a09a88', '#3e4244', '#6e3a2c']

def _unit(g, seed, w=0.5, h=0.3, d=0.22):
    """A salvaged instrument box, back at z=0, centred."""
    R = random.Random(seed); c = R.choice(BODY); b = enamel(c); k = seed % 6
    g.box(b, -w / 2, -h / 2, 0, w / 2, h / 2, d, 0.012, skip='z')
    g.box(enamel('#2a2c2c'), -w / 2 + 0.02, -h / 2 + 0.02, d, w / 2 - 0.02, h / 2 - 0.02, d + 0.008, 0.004, skip='z')
    z = d + 0.011; iw, ih = w - 0.07, h - 0.07
    if k == 0:
        face(g, 0, -iw * 0.25, 0, z, ih, ih); leds(g, seed, iw * 0.27, ih * 0.15, z, iw * 0.38, ih * 0.6); face(g, 4, iw * 0.27, -ih * 0.33, z, iw * 0.38, ih * 0.28)
    elif k == 1:
        face(g, 2, -iw * 0.15, 0, z, iw * 0.65, ih); leds(g, seed + 3, iw * 0.35, 0, z, iw * 0.25, ih * 0.9)
        for i in range(4): g.rod(steel(), (-iw * 0.4 + i * iw * 0.15, 0, z), (-iw * 0.4 + i * iw * 0.15, 0.02, z + 0.04), 0.005, 4)
    elif k == 2:
        screen(g, seed % 4, -iw * 0.14, 0, z, iw * 0.68, ih * 0.92, 1.3); face(g, 3, iw * 0.36, -ih * 0.1, z, iw * 0.24, ih * 0.6)
        g.box(b, -w / 2, h / 2 - 0.02, d, w / 2 - w * 0.25, h / 2, d + 0.07, 0.005)
    elif k == 3:
        face(g, 13, -iw * 0.22, 0, z, ih, ih); face(g, 6 if seed % 2 else 12, iw * 0.28, 0.02, z, iw * 0.36, ih * 0.8)
    elif k == 4:
        face(g, 1, -iw * 0.25, 0, z, ih, ih); face(g, 10, iw * 0.25, 0, z, iw * 0.45, ih)
        g.cyl(enamel('#b02a20'), iw * 0.25, 0, z, 0.025, 0.03, 10, axis='z')
    else:
        face(g, 11, -iw * 0.2, 0, z, iw * 0.55, ih); leds(g, 2 + 4 * (seed % 4), iw * 0.3, 0, z, iw * 0.36, ih * 0.9, 1.8, 'pulse')
    for sx in (-1, 1): g.pipe(steel('#707070'), [(sx * (w / 2 - 0.012), -h * 0.3, d), (sx * (w / 2 - 0.012), -h * 0.3, d + 0.04), (sx * (w / 2 - 0.012), h * 0.3, d + 0.04), (sx * (w / 2 - 0.012), h * 0.3, d)], 0.007, 0.015, 5)
    if seed % 2: strip(g, (-w / 2, h / 2 - 0.1, z + 0.004), (-w / 2 + 0.12, h / 2, z + 0.004), 0.04, R.choice(['#a0a098', '#c8b080', '#a03028']))
    for i in range(R.randint(1, 3)):
        x = R.uniform(-w * 0.4, w * 0.4); g.tube(wire(R.choice(WIRE)), spline([(x, -h / 2, d * 0.5), (x + 0.02, -h / 2 - 0.12, d * 0.6), (x + R.uniform(-0.2, 0.2), -h / 2 - 0.3, 0.02)], 4), 0.009, 5, caps=False)
for i, (w, h, d) in enumerate([(0.5, 0.3, 0.2), (0.6, 0.26, 0.16), (0.46, 0.36, 0.3), (0.44, 0.3, 0.22), (0.55, 0.32, 0.18), (0.5, 0.28, 0.24), (0.36, 0.24, 0.15), (0.7, 0.3, 0.2)]):
    family(f'ob_unit{i}', _unit, i, w, h, d, ground=False)

def _bag(g, seed, w=0.5, h=0.32, d=0.3):
    """Soft stowage bag strapped to a wall, back at z=0."""
    R = random.Random(seed); c = ['#b8b0a0', '#6a6a50', '#8a4a2a', '#4a5a68', '#a08040'][seed % 5]
    g.add(cloth(c, 'fabric'), soft(w, h, d, 0.4, seed, 0.018), T(0, 0, d / 2))
    st = cloth('#2a2a26')
    for sx in (-0.25, 0.25):
        g.box(st, sx * w - 0.02, -h * 0.47, d * 0.9, sx * w + 0.02, h * 0.47, d + 0.012, 0)
        g.box(st, sx * w - 0.02, h * 0.44, 0.02, sx * w + 0.02, h * 0.5, d * 0.95, 0)
        g.cc(steel(), sx * w, -h * 0.1, d + 0.015, 0.05, 0.04, 0.015, 0)
    face(g, [14, 9, 12, 6, 8][seed % 5], 0, h * 0.08, d + 0.014, min(0.14, w * 0.3), min(0.12, h * 0.4))
    g.pipe(st, [(-0.08, h * 0.3, d), (-0.06, h * 0.3, d + 0.04), (0.06, h * 0.3, d + 0.04), (0.08, h * 0.3, d)], 0.01, 0.02, 4)
for i, s in enumerate([(0.5, 0.32, 0.3), (0.4, 0.4, 0.28), (0.62, 0.3, 0.32), (0.36, 0.26, 0.24), (0.45, 0.5, 0.3)]):
    family(f'ob_bag{i}', _bag, i, *s, ground=False)

@piece(ground=False)
def ob_tanks(g):
    """Three gas bottles in a cradle, back at z=0."""
    for i, c in enumerate(['#4a7a50', '#b8b4a8', '#a0602a']):
        x = (i - 1) * 0.24; m = enamel(c)
        g.lathe(m, x, -0.5, 0.13, [(0, 0), (0.09, 0), (0.11, 0.03), (0.11, 0.8), (0.09, 0.9), (0.04, 0.96), (0.03, 1.0)], 14)
        g.cyl(brass(), x, 0.5, 0.13, 0.025, 0.08, 8); g.cyl(enamel('#202020'), x, 0.58, 0.13, 0.04, 0.02, 8)
        g.cyl(tape('#d8d0c0'), x, 0.1, 0.13, 0.112, 0.1, 14, caps='')
        g.tube(wire(), spline([(x, 0.55, 0.15), (x, 0.62, 0.25), (x * 0.5, 0.75, 0.1), (0, 0.8, 0.0)], 3), 0.012, 5, caps=False)
    for y in (-0.3, 0.2): g.box(cloth('#3a3a30'), -0.37, y, 0.24, 0.37, y + 0.05, 0.255, 0); g.box(steel('#606060'), -0.38, y, 0, 0.38, y + 0.05, 0.03, 0)
    g.cc(enamel('#505050'), 0.12, -0.05, 0.27, 0.1, 0.1, 0.04, 0.01); face(g, 0, 0.12, -0.05, 0.292, 0.09, 0.09)

@piece(ground=False)
def ob_coil(g):
    """A coil of cable hung on a hook."""
    for i in range(5):
        r = 0.17 + (i % 3) * 0.012; g.add(wire('#8a5a18'), torus(r, 0.012, 18, 5), xf((i - 2) * 0.008, -0.17 - i * 0.006, 0.04 + i * 0.02, rx=PI / 2, s=(1, 1, 1.25)))
    g.rod(steel(), (0, 0.03, 0), (0, 0.03, 0.16), 0.012); g.rod(steel(), (0, 0.03, 0.16), (0, 0.08, 0.17), 0.012)
    g.tube(wire('#8a5a18'), spline([(0.15, -0.2, 0.1), (0.2, -0.45, 0.12), (0.12, -0.6, 0.1)], 4), 0.012, 5); g.cc(rubber(), 0.12, -0.62, 0.1, 0.04, 0.07, 0.04, 0.005)

@piece(ground=False)
def ob_tools(g):
    """Hand tools held to a board by elastic."""
    g.box(Mat('sheet', '#5a5e58'), -0.35, -0.25, 0, 0.35, 0.25, 0.02, 0.005, skip='z')
    R = random.Random(3)
    for i in range(8):
        x = -0.28 + i * 0.08; L_ = R.uniform(0.16, 0.34); k = i % 4
        if k == 0: g.box(steel('#b0b0b0'), x - 0.012, -L_ / 2, 0.025, x + 0.012, L_ / 2, 0.035, 0); g.torus(steel('#b0b0b0'), x, L_ / 2, 0.03, 0.025, 0.01, 10, 4, axis='z')
        elif k == 1: g.cyl(plastic(R.choice(['#b02a20', '#c8a020', '#2a5a8a'])), x, -L_ / 2, 0.04, 0.016, 0.11, 8); g.rod(steel(), (x, -L_ / 2 + 0.1, 0.04), (x, L_ / 2, 0.04), 0.005, 4)
        elif k == 2: g.box(wood('#8a6a48'), x - 0.013, -L_ / 2, 0.025, x + 0.013, L_ / 2, 0.05, 0); g.box(iron('#404040'), x - 0.05, L_ / 2 - 0.02, 0.02, x + 0.05, L_ / 2 + 0.025, 0.06, 0.005)
        else:
            for s in (-1, 1): g.beam(plastic('#a02a20'), (x + s * 0.025, -L_ / 2, 0.035), (x, 0.03, 0.035), 0.015, 0.015, 0)
            g.beam(steel(), (x, 0.03, 0.035), (x, L_ / 2, 0.035), 0.02, 0.012, 0)
    for y in (-0.08, 0.08): g.box(cloth('#202020'), -0.34, y, 0.058, 0.34, y + 0.02, 0.064, 0)

@piece(ground=False)
def ob_lamp(g):
    """Caged work light, back at z=0. The set supplies its light."""
    g.box(iron('#3a3a38'), -0.16, -0.07, 0, 0.16, 0.07, 0.04, 0.01, skip='z')
    g.rod(lampglow('#ffd8a8', 9), (-0.12, 0, 0.075), (0.12, 0, 0.075), 0.03, 8)
    for x in (-0.1, -0.03, 0.04, 0.11): g.tube(iron(), [(x, -0.065, 0.04), (x, -0.04, 0.12), (x, 0.04, 0.12), (x, 0.065, 0.04)], 0.005, 4, caps=False)
    g.rod(iron(), (-0.14, 0, 0.12), (0.14, 0, 0.12), 0.005, 4)

@piece(ground=False)
def ob_manifold(g):
    """Pipe manifold with valves and gauges, back at z=0, 1.2 m wide."""
    for j, (y, c) in enumerate([(-0.2, '#7a7468'), (0.0, '#8a5a30'), (0.2, '#4a6a5a')]):
        g.rod(enamel(c) if j != 1 else metal('#b07848', 0.4), (-0.6, y, 0.08), (0.6, y, 0.08), 0.035 - j * 0.006, 10, caps=False)
        for x in (-0.45, 0.45): g.cyl(steel('#707070'), x, y, 0.08, 0.05, 0.03, 10, axis='x')
    valve(g, -0.2, -0.2, 0.2, 0.08); valve(g, 0.25, 0.0, 0.19, 0.065, '#c8a020')
    g.rod(steel(), (0.05, 0.2, 0.08), (0.05, 0.36, 0.1), 0.012); g.cyl(brass(), 0.05, 0.42, 0.08, 0.07, 0.04, 14, axis='z'); face(g, 0, 0.05, 0.42, 0.122, 0.11, 0.11)
    g.pipe(metal('#b07848', 0.4), [(-0.35, 0.2, 0.08), (-0.35, 0.5, 0.08), (-0.6, 0.5, 0.08)], 0.018)
    g.cyl(tape(), 0.35, -0.2, 0.08, 0.04, 0.08, 10, axis='x', caps='')

def _rack(g, seed, w=0.6, h=1.5, d=0.45):
    """Open equipment rack standing on the floor, front +z."""
    R = random.Random(seed); f = iron('#3a3c3c')
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(f, sx * w / 2, 0, sz * d / 2, 0.035, h, 0.035, 0)
    g.cb(f, 0, h - 0.03, 0, w, 0.03, d, 0); g.cb(f, 0, 0, 0, w, 0.05, d, 0)
    y = 0.08; z = d / 2
    while y < h - 0.2:
        u = R.choice([0.1, 0.14, 0.18, 0.24]); u = min(u, h - 0.05 - y)
        if R.random() < 0.15: y += u; continue
        c = R.choice(BODY); g.box(enamel(c), -w / 2 + 0.02, y, -d / 2 + 0.05, w / 2 - 0.02, y + u - 0.01, z, 0.006, skip='z')
        k = R.randrange(5); cy = y + u / 2; zz = z + 0.003
        if k == 0: leds(g, R.choice([0, 4, 8, 12]), -w * 0.2, cy, zz, w * 0.45, u * 0.7); face(g, 10, w * 0.25, cy, zz, w * 0.35, u * 0.8)
        elif k == 1: face(g, 4, 0, cy, zz, w * 0.85, u * 0.7)
        elif k == 2: face(g, 15, -w * 0.2, cy, zz, w * 0.45, u * 0.8); leds(g, R.choice([1, 5, 9]), w * 0.25, cy, zz, w * 0.3, u * 0.7)
        elif k == 3: face(g, 2, 0, cy, zz, w * 0.85, u * 0.8)
        else: face(g, 11, -w * 0.15, cy, zz, w * 0.55, u * 0.8); leds(g, 2, w * 0.3, cy, zz, w * 0.25, u * 0.8, 1.6, 'pulse')
        if R.random() < 0.4: droop(g, (-w * 0.3, cy, zz), (w * R.uniform(0, 0.4), max(0.1, cy - 0.3), zz + 0.03), 2, 0.08, 0.007, 0.03, R.randrange(99), seg=6)
        y += u
    loom(g, [(w / 2 + 0.03, h, 0), (w / 2 + 0.05, h * 0.5, 0.05), (w / 2 + 0.04, 0.05, 0.1)], 4, 0.012, 0.03, seed, ties=3)
family('ob_rack0', _rack, 1); family('ob_rack1', _rack, 2, 0.6, 1.1, 0.45); family('ob_rack2', _rack, 3, 0.7, 1.9, 0.5)

@piece(cell=0.2, maxpts=200)
def ob_scrubber(g):
    """The enormous old Russian air scrubber, daubed with lions and liners."""
    w, h, d = 1.25, 1.75, 0.62; b = enamel('#7c8678')
    g.cb(iron('#3a3a36'), 0, 0, 0, w + 0.06, 0.12, d + 0.04, 0.01)
    body = bl.bevel(rbox(w, h, d, 0).xf(T(0, 0.12 + h / 2, 0)), 0.05, 3)
    g.add(b, body)
    z = d / 2 + 0.004
    g.panel(oa.M('ob_scrubber'), -0.12, 0.12 + h / 2, z, 0.95, 1.3)
    for (x0, y0, x1, y1) in ((-0.62, 0.32, 0.38, 0.345), (-0.62, 1.645, 0.38, 1.67), (0.355, 0.32, 0.38, 1.67)): g.box(enamel('#5e685c'), x0, y0, d / 2, x1, y1, d / 2 + 0.02, 0.005)
    # instrument column
    g.box(enamel('#5e685c'), 0.4, 0.4, d / 2, 0.6, 1.65, d / 2 + 0.06, 0.01, skip='z')
    for i, y in enumerate((1.5, 1.28)): g.cyl(brass('#a08050'), 0.5, y, d / 2 + 0.06, 0.085, 0.03, 16, axis='z'); face(g, 0, 0.5, y, d / 2 + 0.092, 0.13, 0.13)
    leds(g, 0, 0.5, 1.08, d / 2 + 0.063, 0.15, 0.14); face(g, 2, 0.5, 0.88, d / 2 + 0.063, 0.16, 0.18); valve(g, 0.5, 0.6, d / 2 + 0.14, 0.07)
    for y in (0.6, 1.4): g.cyl(steel('#606060'), -0.6, y, d / 2 + 0.02, 0.02, 0.14, 8)
    # side louvres and plumbing
    for sx in (-1, 1):
        with g.at(sx * w / 2, 0, 0, sx * PI / 2):
            face(g, 4, 0, 1.3, 0.004, 0.42, 0.6); face(g, 13, 0, 0.6, 0.004, 0.4, 0.4)
            g.pipe(metal('#a87048', 0.45), [(0.24, 0.2, 0.0), (0.24, 0.2, 0.06), (0.24, 1.7, 0.06), (0.24, 1.7, 0.0)], 0.022)
    # top works
    t = 0.12 + h
    for x, r in ((-0.35, 0.13), (0.05, 0.09)):
        g.cyl(steel('#80807a'), x, t, 0, r + 0.04, 0.05, 16); g.cyl(steel('#8a8a84'), x, t, 0, r, 0.3, 16, caps='')
    g.cb(enamel('#5e685c'), 0.38, t, 0.05, 0.3, 0.2, 0.3, 0.02); face(g, 1, 0.38, t + 0.1, 0.203, 0.18, 0.16)
    strip(g, (-0.55, 0.5, z + 0.003), (-0.3, 0.42, z + 0.003), 0.05); strip(g, (0.1, 1.55, z + 0.003), (0.3, 1.6, z + 0.003), 0.05, '#b8a070')

@piece(ground=False)
def ob_web(g):
    """Elastic g-web slung along z, with a sleeping bag and harness."""
    u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 15))
    s = np.sin(v * PI); wdt = 0.36 * s ** 0.5 + 0.03
    P = np.stack([u * wdt, 0.25 * (2 * v - 1) ** 2 + u ** 2 * 0.16 * s, (v - 0.5) * 2.0], -1)
    g.add(oa.tile('ob_net', '#b09a70', sc=0.7), grid(P))
    for j in (0, -1): g.tube(cloth('#8a3a2a'), P[:, j], 0.012, 5, caps=False)
    for sg in (-1, 1):
        g.rod(steel(), (-0.12, 0.25, sg * 1.0), (0.12, 0.25, sg * 1.0), 0.015)
        for x in (-0.1, 0, 0.1): g.rod(cloth('#a08a60'), (x, 0.25, sg), (0, 0.45, sg * 1.3), 0.008, 4)
    m = soft(0.5, 0.14, 1.3, 0.6, 3, 0.02, 12, 10); m.P[:, 1] += 0.25 * (m.P[:, 2] / 1.0) ** 2
    g.add(oa.M('ob_cloth1', '#c0b0a0', mode='cloth'), fit_top(m, 0.5, 1.3), T(0, 0.1, 0.1))
    g.add(cloth('#b8b0a0'), pillow(0.36, 0.26, 0.1, 6), xf(0, 0.2, -0.68, rx=0.3))
    for z in (-0.2, 0.35): g.tube(cloth('#c89020'), [(-0.36, 0.16, z), (-0.2, 0.2, z), (0.2, 0.2, z), (0.36, 0.16, z)], 0.012, 4)

@piece()
def ob_seat(g):
    """Maelcum's pilot couch, patched and sprayed."""
    f = enamel('#3e3c38'); c = leather('#5a4030')
    g.cyl(iron(), 0, 0, 0, 0.2, 0.05, 12); g.cyl(steel('#707070'), 0, 0.05, 0, 0.06, 0.3, 10)
    g.add(f, soft(0.6, 0.12, 0.6, 0.3), T(0, 0.36, 0)); g.add(c, cushion(0.5, 0.1, 0.52, 0.3, 4), T(0, 0.4, 0.02))
    with g.at(0, 0.85, -0.3, rx=-0.22):
        g.add(f, soft(0.62, 1.0, 0.12, 0.3)); g.add(c, cushion(0.46, 0.1, 0.8, 0.3, 4), xf(0, -0.02, 0.04, rx=PI / 2))
        g.add(c, cushion(0.3, 0.1, 0.2, 0.4, 3), xf(0, 0.55, 0.03, rx=PI / 2))
        for sx in (-1, 1):
            g.add(f, soft(0.1, 0.7, 0.2, 0.5, n=8, m=6), T(sx * 0.3, -0.05, 0.08)); g.beam(cloth('#c8a020'), (sx * 0.12, 0.42, 0.15), (sx * 0.08, -0.35, 0.16), 0.05, 0.012, 0)
        strip(g, (-0.2, 0.15, -0.065), (0.2, 0.22, -0.065), 0.05, '#707068', n=(0, 0, -1))
        g.box(enamel('#3a3a38'), -0.15, -0.3, -0.08, 0.15, 0.0, -0.05, 0.01)
    for sx in (-1, 1): g.cb(c, sx * 0.34, 0.62, 0.02, 0.08, 0.06, 0.42, 0.02); g.cb(iron(), sx * 0.32, 0.4, -0.1, 0.04, 0.22, 0.06, 0)
    g.rod(rubber(), (0.34, 0.68, 0.18), (0.34, 0.8, 0.2), 0.018)

@piece(ground=False)
def ob_crt(g):
    """Deep monitor on a swing arm, screen centred at origin facing +z."""
    b = enamel('#8a8270')
    g.add(b, bl.bevel(rbox(0.5, 0.4, 0.12).xf(T(0, 0, -0.06)), 0.015, 2))
    sideext(g, b, [(-0.12, -0.17), (-0.12, 0.17), (-0.4, 0.08), (-0.4, -0.1)], 0.36, bev=0.02)
    screen(g, 1, 0, 0.01, 0.004, 0.4, 0.3, 1.5)
    strip(g, (0.12, 0.2, 0.008), (0.26, 0.08, 0.008), 0.04, '#c8b080'); face(g, 9, -0.2, -0.17, 0.008, 0.1, 0.1)
    g.tube(wire(), spline([(0, 0, -0.4), (0.05, -0.2, -0.45), (0, -0.5, -0.4)], 4), 0.012, 5, caps=False)

@piece(ground=False)
def ob_suit(g):
    """An empty pressure suit hanging by its shoulders, helmet beside it."""
    o = cloth('#b86a2a', 'fabric'); w_ = cloth('#b8b0a0', 'fabric')
    g.add(o, soft(0.46, 0.62, 0.28, 0.55, 1, 0.015), T(0, 0, 0.16))
    for sx in (-1, 1):
        g.tube(o, spline([(sx * 0.22, 0.22, 0.16), (sx * 0.32, -0.05, 0.18), (sx * 0.3, -0.35, 0.24)], 4), np.linspace(0.085, 0.06, 9), 8)
        g.ball(rubber('#303030'), sx * 0.3, -0.4, 0.25, 0.06, 8, sy=1.3)
        g.tube(o, spline([(sx * 0.12, -0.25, 0.16), (sx * 0.14, -0.65, 0.18), (sx * 0.13, -1.05, 0.16)], 4), np.linspace(0.11, 0.08, 9), 8)
        g.add(rubber('#404040'), soft(0.15, 0.14, 0.26, 0.5, n=8, m=6), T(sx * 0.13, -1.12, 0.2))
    g.torus(steel(), 0, 0.31, 0.16, 0.13, 0.025, 16, 6); g.cc(w_, 0, 0.05, 0.31, 0.22, 0.16, 0.06, 0.02); leds(g, 3, -0.04, 0.06, 0.343, 0.08, 0.08, 1.2)
    g.tube(rubber('#505050'), spline([(0.08, 0, 0.33), (0.2, -0.15, 0.36), (0.2, -0.25, 0.25)], 4), 0.02, 6)
    for i, c in enumerate(RASTA): g.box(cloth(c), -0.2, -0.22 + i * 0.025, 0.29, 0.2, -0.195 + i * 0.025, 0.305, 0)
    g.ball(enamel('#c8c4b8'), 0.55, 0.1, 0.18, 0.16, 14); g.ball(Mat('plain', '#c89030', 0.12, 1.0), 0.55, 0.1, 0.25, 0.125, 12, sc=(1, 0.8, 0.9))
    g.rod(steel(), (0.55, 0.25, 0.18), (0.55, 0.4, 0), 0.01); g.rod(steel(), (0, 0.3, 0.16), (0, 0.45, 0), 0.012)

# ------------------------------------------------------------------ Zion
def _cab(g, seed, kind=0):
    """Hand-built sound system cabinet."""
    R = random.Random(seed); w, h, d = [(1.0, 1.1, 0.8), (1.0, 0.7, 0.7), (0.8, 0.5, 0.6)][kind]
    c = ['#6a2a20', '#2e5a38', '#8a6a28', '#3a3a38'][seed % 4]; b = wood(c)
    g.cb(b, 0, 0, 0, w, h, d, 0.015); z = d / 2
    g.box(paint('#161616', 0.8), -w / 2 + 0.05, 0.05, z - 0.01, w / 2 - 0.05, h - 0.05, z + 0.004, 0, skip='z')
    def cone(x, y, r):
        g.lathe(rubber('#2a2a2a', 0.7), x, y, z + 0.005, [(r, 0.03), (r * 0.9, 0.035), (r * 0.35, 0.0), (r * 0.3, 0.0)], 18, axis='z')
        g.lathe(paint('#3a3a3a', 0.5), x, y, z + 0.005, [(r * 0.32, 0.0), (r * 0.2, 0.03), (0, 0.04)], 12, axis='z')
        g.torus(steel('#606060'), x, y, z + 0.03, r, 0.012, 18, 4, axis='z')
    if kind == 0: cone(0, h * 0.55, 0.36); g.box(paint('#050505'), -0.3, 0.08, z, 0.3, 0.16, z + 0.008, 0)
    elif kind == 1: cone(-0.23, h / 2, 0.2); cone(0.23, h / 2, 0.2)
    else:
        for x in (-0.18, 0.18): g.box(iron('#505050'), x - 0.15, 0.12, z, x + 0.15, h - 0.12, z + 0.03, 0.01); g.box(paint('#080808'), x - 0.12, 0.15, z + 0.03, x + 0.12, h - 0.15, z + 0.035, 0)
    for sx in (-1, 1):
        for y in (0, h - 0.08): g.cc(steel('#707070'), sx * (w / 2 - 0.03), y + 0.04, z - 0.03, 0.075, 0.085, 0.075, 0)
    for i, k in enumerate(RASTA): g.box(paint(k, 0.7), w / 2, h * 0.4 + i * 0.07, -d / 2 + 0.05, w / 2 + 0.004, h * 0.4 + i * 0.07 + 0.07, d / 2 - 0.05, 0); g.box(paint(k, 0.7), -w / 2 - 0.004, h * 0.4 + i * 0.07, -d / 2 + 0.05, -w / 2, h * 0.4 + i * 0.07 + 0.07, d / 2 - 0.05, 0)
family('ob_cab0', _cab, 0, 0); family('ob_cab1', _cab, 1, 1); family('ob_cab2', _cab, 2, 2); family('ob_cab3', _cab, 3, 0)

@piece()
def ob_drum(g):
    """Kete drum."""
    g.lathe(wood('#7a4a28'), 0, 0, 0, [(0, 0), (0.13, 0), (0.12, 0.1), (0.17, 0.45), (0.18, 0.7)], 16)
    g.add(leather('#c8b090'), disc(0.185, 16), T(0, 0.705, 0)); g.torus(cloth('#5a4030'), 0, 0.7, 0, 0.185, 0.015, 16, 4)
    for i in range(12):
        a = i * TAU / 12; g.rod(cloth('#c0b090'), (math.cos(a) * 0.19, 0.7, math.sin(a) * 0.19), (math.cos(a + 0.26) * 0.165, 0.4, math.sin(a + 0.26) * 0.165), 0.006, 3, caps=False)
    for i, c in enumerate(RASTA): g.cyl(paint(c), 0, 0.5 + i * 0.04, 0, 0.176 + i * 0.002, 0.04, 16, caps='')

@piece()
def ob_cook(g):
    """Communal cook station: drums, a burner and big pots."""
    g.cb(Mat('sheet', '#5a6058'), 0, 0, 0, 1.8, 0.85, 0.7, 0.015)
    g.cb(steel('#808080'), 0, 0.85, 0, 1.9, 0.04, 0.78, 0.01)
    for x in (-0.6, 0, 0.6): face(g, 4 if x else 6, x, 0.45, 0.353, 0.45, 0.45)
    for x, r, h in ((-0.5, 0.24, 0.36), (0.1, 0.2, 0.28), (0.6, 0.16, 0.2)):
        g.cyl(iron(), x, 0.89, 0, r * 0.8, 0.04, 12); g.torus(glow('#ff7020', 3), x, 0.93, 0, r * 0.7, 0.012, 12, 4)
        g.lathe(steel('#a0a0a0', 0.35), x, 0.95, 0, [(0, 0), (r, 0), (r, h), (r + 0.015, h), (r - 0.01, h), (r - 0.01, h - 0.06)], 18)
        g.add(paint('#6a5a20', 0.4), disc(r - 0.01, 14), T(x, 0.95 + h - 0.05, 0))
    g.rod(wood('#a08060'), (0.1, 1.15, 0), (0.25, 1.45, 0.1), 0.012)
    for x in (-0.9, 0.9): g.rod(iron(), (x, 0.89, -0.33), (x, 1.9, -0.33), 0.02)
    g.cb(wood('#7a5a40'), 0, 1.6, -0.22, 1.9, 0.03, 0.3, 0.005)
    R = random.Random(2)
    for i in range(9):
        x = -0.8 + i * 0.2; c = R.choice(['#8a3a20', '#c8a040', '#4a6a30', '#b0a890', '#6a4020'])
        g.cyl(Mat('plain', c, 0.3), x, 1.63, -0.22, R.uniform(0.05, 0.07), R.uniform(0.12, 0.24), 10); g.cyl(steel(), x, 1.63, -0.22, 0.02, 0.01, 6)

@piece()
def ob_grow(g):
    """Hydroponic rack: three troughs under grow tubes. Plants are placed by the set."""
    f = steel('#70746e'); w, d = 2.0, 0.7
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(f, sx * w / 2, 0, sz * d / 2, 0.04, 2.5, 0.04, 0)
    for y in (0.35, 1.15, 1.95):
        g.cb(plastic('#c8c8c0', 0.5), 0, y - 0.14, 0, w, 0.14, 0.5, 0.02); g.floor(paint('#2a2018', 0.9), -w / 2 + 0.04, -0.21, w / 2 - 0.04, 0.21, y + 0.003)
        g.box(lampglow('#ffd0f0', 5), -w / 2 + 0.1, y + 0.52, -0.03, w / 2 - 0.1, y + 0.55, 0.03, 0); g.box(f, -w / 2, y + 0.55, -0.06, w / 2, y + 0.58, 0.06, 0)
    g.pipe(plastic('#303438'), [(w / 2 + 0.06, 0, 0.2), (w / 2 + 0.06, 1.9, 0.2), (w / 2 - 0.05, 1.9, 0.2)], 0.025)
    g.cb(plastic('#3a5a7a'), 0, 0, 0, 0.8, 0.2, 0.5, 0.02)

@piece(ground=False)
def ob_nest(g):
    """Sleeping nook: a pallet bed with blankets, against a wall at z=0."""
    for i in range(6): g.box(wood('#7a6048'), -1.05 + i * 0.36, 0.1, 0.05, -0.75 + i * 0.36, 0.14, 1.05, 0)
    for z in (0.1, 0.95): g.box(wood('#6a5040'), -1.05, 0, z, 1.05, 0.1, z + 0.08, 0)
    g.add(cloth('#a09888'), cushion(2.0, 0.18, 0.95, 0.15, 5), T(0, 0.14, 0.55))
    col_ = rbox(1.3, 0.2, 0.95).xf(T(0.3, 0.24, 0.55))
    m = bl.cloth(1.5, 1.3, (0.3, 0.42, 0.6), [col_, rbox(4, 0.1, 4).xf(T(0, -0.05, 0))], n=22, frames=40, jitter=0.08, seed=3)
    two(g, oa.M('ob_cloth2', '#d0c0b0', mode='cloth'), fit_top(m.xf(T(-0.3, 0, -0.6)), 1.5, 1.3), T(0.3, 0, 0.6))
    g.add(cloth('#c8c0b0'), pillow(0.4, 0.6, 0.14, 6), xf(-0.72, 0.38, 0.55, 0.1))
