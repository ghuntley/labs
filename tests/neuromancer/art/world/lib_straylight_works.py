# Pieces for the false cave, the library stacks and the service bay.
import math, random
import numpy as np
from straygeo import *
from kit import piece, family
import art, bl
import strayart4 as sa
import strayscan as ss

DEPS = ('straygeo.py', 'strayscan.py')
WHITE = painted('#a8a8a2', 0.45, 0.5)
GREY = painted('#5a6470', 0.5, 0.8)
RUST = Mat('rust2', '#908880', sc=0.5)


# ------------------------------------------------------------------ cave
@piece(ground=False, lit='p')
def sl_cagelamp(g):
    """An archaic incandescent globe behind a rusty curve of grating; back at z=0."""
    X = ss.Mix(g); q = ss.scan('industrial_caged_sconce', 1800, 512, only='sconce_a$', origin='wall')
    X.add(q, 0, 0, 0, 0, 1.5); g.ball(lampglow('#ffc060', 9), 0, 0.06, 0.19, 0.055, 10, sy=1.3)
    return X.done()


def _scan(g, src, tris, res, sat=0.3, gain=1.0, **o):
    X = ss.Mix(g); X.add(ss.scan(src, tris, res, sat=sat, gain=gain, **o)); return X.done()
family('sl_rockface', _scan, 'rock_face_01', 3000, 1024, 0.35, 0.9, cell=0.8, maxpts=100)
family('sl_rockface2', _scan, 'rock_face_02', 2000, 512, 0.35, 0.9, cell=0.6, maxpts=60)


@piece(lit='p')
def sl_projector(g):
    """A small display unit with a lens."""
    g.lathe(Mat('plastic', '#1a1a1c', 0.4), 0, 0, 0, [(0.16, 0), (0.16, 0.03), (0.1, 0.07), (0.05, 0.08)], 16); g.add(lampglow('#80c0ff', 4), disc(0.045, 12), T(0, 0.082, 0))


# ------------------------------------------------------------------ stacks
def _bay(g, seed, w=1.25, H=3.4, d=0.36):
    """One bay of white steel library shelving with labelled books; centred, front +z."""
    R = random.Random(seed)
    for sx in (-1, 1):
        g.cb(WHITE, sx * (w / 2 - 0.015), 0, 0, 0.03, H, d, 0.004)
        g.cb(WHITE.k(0.8), sx * (w / 2 - 0.015), 0, d / 2, 0.04, H, 0.02, 0)
    g.cb(WHITE.k(0.5), 0, 0, -d / 2 + 0.01, w - 0.04, H, 0.02, 0)
    g.cb(WHITE, 0, 0, 0, w - 0.04, 0.12, d, 0.004); g.cb(WHITE, 0, H - 0.04, 0.01, w + 0.01, 0.05, d + 0.03, 0.006)
    n = 8; sh = (H - 0.16) / n; iw = w - 0.07
    for j in range(n):
        y = 0.12 + j * sh
        if j: g.cb(WHITE, 0, y - 0.025, 0, iw, 0.025, d - 0.02, 0)
        g.panel(sa.M('sl_labels'), R.uniform(-0.4, 0.4), y - 0.012, d / 2 - 0.008, 0.07, 0.035, 0, sa.sub(R.randrange(8), 2, 4))
        row = R.randrange(4); bh = sh - 0.07; z = d / 2 - 0.05
        x = -iw / 2; k = R.randint(3, 6)
        cuts = sorted([0] + [R.uniform(0.1, 0.9) for _ in range(k - 1)] + [1])
        for a, b in zip(cuts, cuts[1:]):
            if b - a < 0.04: continue
            if R.random() < 0.08 and b - a < 0.3:
                # a gap, with a few books lying flat
                for q in range(R.randint(1, 3)): g.cb(Mat('plain', R.choice(['#4a2420', '#24303a', '#3a3424', '#2a3a2a']), 0.6), x + (a + b) / 2 * iw, y + q * 0.04, 0.02, min(0.22, (b - a) * iw), 0.038, 0.2, 0)
                continue
            hh = bh * R.uniform(0.85, 1.0); zz = z + R.uniform(-0.03, 0.01); x0, x1 = x + a * iw, x + b * iw
            g.quad(sa.M('sl_books', R.choice(['#ffffff', '#e0d8d0', '#d0d0d8'])), (x0, y, zz), (x1 - x0, 0, 0), (0, hh, 0), uv=sa.bookrow(row, False, (a, b)))
            g.box(Mat('plain', '#3a3028', 0.8), x0, y, zz - 0.22, x1, hh + y, zz - 0.002, 0, skip='zZy')
family('sl_bay', _bay, 1, cell=0.5, maxpts=40); family('sl_bay2', _bay, 2, cell=0.5, maxpts=40); family('sl_bay3', _bay, 3, cell=0.5, maxpts=40)


@piece(cell=0.4, maxpts=30)
def sl_bayend(g):
    """The end panel of a run of stacks, with its catalogue card; faces +z."""
    g.cb(WHITE, 0, 0, 0, 0.8, 3.42, 0.05, 0.008)
    for sx in (-1, 1): g.cb(WHITE.k(0.85), sx * 0.36, 0, 0.03, 0.05, 3.42, 0.02, 0.004)
    for y in (0.3, 1.2, 2.6): g.cb(WHITE.k(0.9), 0, y, 0.03, 0.6, 0.7, 0.01, 0.004)
    g.cb(brass('#a88448', 0.4), 0, 1.95, 0.03, 0.5, 0.27, 0.02, 0.004)


@piece(cell=0.3, maxpts=40)
def sl_trolley(g):
    """A steel book trolley."""
    R = random.Random(4)
    for sx in (-1, 1):
        for sz in (-1, 1): g.rod(WHITE, (sx * 0.45, 0.1, sz * 0.2), (sx * 0.45, 1.05, sz * 0.2), 0.015, 6); g.cyl(rubber(), sx * 0.45, 0.05, sz * 0.2 - 0.02, 0.05, 0.04, 10, axis='z')
    for j, y in enumerate((0.2, 0.6)):
        g.cb(WHITE, 0, y, 0, 0.92, 0.03, 0.44, 0.004)
        g.quad(sa.M('sl_books'), (-0.4, y + 0.03, 0.12), (0.7, 0, 0), (0, 0.28, 0), uv=sa.bookrow(j + 1, False, (0.1, 0.7)))
        g.box(Mat('plain', '#3a3028', 0.8), -0.4, y + 0.03, -0.1, 0.3, y + 0.31, 0.118, 0, skip='Zy')
    g.rod(WHITE, (-0.45, 1.05, -0.2), (-0.45, 1.05, 0.2), 0.015, 6); g.rod(WHITE, (0.45, 1.05, -0.2), (0.45, 1.05, 0.2), 0.015, 6)


@piece(ground=False, lit='p')
def sl_striplight(g):
    """A suspended strip light, 2 m along z, hanging from y=0."""
    for z in (-0.7, 0.7): g.rod(GREY, (0, 0, z), (0, -0.6, z), 0.005, 3, caps=False)
    g.cb(WHITE, 0, -0.68, 0, 0.22, 0.08, 2.0, 0.01); g.ceil(lampglow('#fff0dc', 5), -0.08, -0.95, 0.08, 0.95, -0.685)


@piece(cell=0.3, maxpts=40)
def sl_catalogue(g):
    """A card catalogue cabinet; back at z=0."""
    X = ss.Mix(g); q = ss.scan('vintage_wooden_drawer_01', 1200, 512, tint='#b09888'); X.add(q, 0, 0, 0.34, 0, (0.9, 1.1, 0.66))
    X.add(ss.scan('book_encyclopedia_set_01', 1200, 256, only='book0[1-8]$'), 0.2, 1.2, 0.3)
    return X.done()


@piece(cell=0.2, maxpts=40)
def sl_terminal(g):
    """An old monitor on a steel stand; its screen sits at (0, 1.21, 0)."""
    g.cb(WHITE, 0, 0, -0.15, 0.5, 0.85, 0.4, 0.01)
    g.cb(painted('#8a8478', 0.5), 0, 0.88, -0.25, 0.95, 0.68, 0.45, 0.03); g.cb(painted('#6a665e', 0.5), 0, 0.98, -0.6, 0.6, 0.48, 0.3, 0.03)
    for i in range(4): g.cyl(metal(), 0.3 - i * 0.07, 0.91, -0.03, 0.015, 0.02, 8, axis='z')


# ------------------------------------------------------------------ hangar
@piece(cell=0.6, maxpts=240)
def sl_builder(g):
    """A bulbous construction vehicle with piston-driven arms; front +z, about 5 m across."""
    hull = painted('#8a6a30', 0.5, 1.0); dark = painted('#3a3e44', 0.5, 0.8); ch = chrome('#c0c4c8', 0.2)
    body = bl.subsurf(lathe([(0, 0), (1.3, 0.1), (1.9, 0.7), (2.0, 1.5), (1.7, 2.4), (1.0, 2.9), (0, 3.0)], 16), 1)
    g.add(hull, body, xf(0, 1.0, 0, s=(1, 1, 1.25)))
    g.add(dark, torus(1.98, 0.12, 32, 6), xf(0, 2.3, 0, s=(1, 1, 1.25)))
    g.add(dark, lathe([(1.2, 0), (1.6, 0.3), (1.7, 0.5)], 24), xf(0, 0.85, 0, s=(1, 1, 1.25)))
    # cab glazing
    g.add(Mat('plain', '#101820', 0.08, 0.6), sphere(1, 20, 10, t0=0.1, t1=0.9), xf(0, 2.75, 0.9, s=(1.25, 1.2, 1.5)))
    for a in (-0.6, 0, 0.6): g.tube(dark, [(math.sin(a) * 1.27 * math.cos(t), 2.75 + 1.22 * math.sin(t), 0.9 + math.cos(a) * 1.52 * math.cos(t)) for t in np.linspace(0.1, 0.9, 6)], 0.04, 5)
    # open hatch on the flank
    with g.at(1.93, 2.0, -0.3, PI / 2):
        g.cc(Mat('plain', '#080808', 0.9), 0, 0, 0, 0.9, 1.3, 0.2, 0.05); g.cc(lampglow('#ffb060', 1.5), 0, 0.3, 0.1, 0.5, 0.3, 0.01, 0)
        with g.at(-0.5, 0, 0.1, -1.9): g.cc(hull, 0.45, 0, 0, 0.9, 1.3, 0.08, 0.03)
        for i in range(4): g.rod(ch, (-0.3, -0.9 - i * 0.3, 0.1), (0.3, -0.9 - i * 0.3, 0.1), 0.02, 5)
        for sx in (-0.3, 0.3): g.rod(ch, (sx, -0.6, 0.1), (sx, -2.0, 0.1), 0.02, 5)
    # legs
    for i in range(4):
        a = i * TAU / 4 + PI / 4; d = A((math.sin(a), 0, math.cos(a) * 1.2))
        p0, p1, p2 = d * 1.3 + (0, 1.4, 0), d * 2.0 + (0, 1.5, 0), d * 2.1 + (0, 0.1, 0)
        g.rod(dark, p0, p1, 0.16, 8); g.ball(dark, *p1, 0.22, 10); g.rod(hull, p1, p1 + (p2 - p1) * 0.55, 0.15, 8); g.rod(ch, p1 + (p2 - p1) * 0.5, p2, 0.08, 8)
        g.cyl(dark, p2[0], 0, p2[2], 0.4, 0.12, 12, r2=0.3)
    # arms
    for sx in (-1, 1):
        s0 = A((sx * 1.6, 2.6, 1.3)); e = A((sx * 2.3, 1.9 + 0.4 * sx, 2.3)); w = A((sx * 1.5, 1.2 + 0.7 * sx, 3.3))
        g.ball(dark, *s0, 0.38, 12); g.rod(hull, s0, e, 0.24, 10, 0.2); g.ball(dark, *e, 0.28, 12); g.rod(hull, e, w, 0.2, 10, 0.15); g.ball(dark, *w, 0.2, 10)
        for (a, b) in ((s0, e), (e, w)):
            o = A((0, 0.3, 0)); m = a + (b - a) * 0.55; g.rod(dark, a + o, m + o, 0.07, 8); g.rod(ch, m + o, b + o * 0.7, 0.04, 6)
        g.cable(rubber(), s0 + (0, -0.2, 0), e + (0, -0.2, 0), 0.4, 0.04)
        f = norm(w - e)
        for k in (-1, 0, 1):
            sd = norm(np.cross(f, (0, 1, 0))) * k * 0.15 + (0, -0.12 if k == 0 else 0.05, 0)
            g.tube(dark, [w, w + f * 0.3 + sd * 1.6, w + f * 0.6 + sd], [0.06, 0.05, 0.02], 5)
    # thrusters, tanks and lamps
    for sx in (-1, 1):
        g.lathe(dark, sx * 0.9, 2.2, -2.1, [(0.3, 0), (0.35, 0.3), (0.55, 0.8), (0.5, 0.8), (0.25, 0.3)], 16, axis='-z')
        g.add(painted('#a0a4a8', 0.4), cyl(0.3, 1.8, 14, bev=0.1), xf(sx * 1.0, 3.75, -1.6, rx=PI / 2))
        g.cyl(dark, sx * 0.7, 1.7, 2.25, 0.16, 0.15, 12, axis='z'); g.add(lampglow('#fff0d0', 5), disc(0.12, 12), xf(sx * 0.7, 1.7, 2.41, rx=PI / 2))
    g.rod(dark, (0.4, 3.9, -0.6), (0.5, 5.0, -0.8), 0.02, 4); g.ball(lampglow('#ff3020', 6), 0.5, 5.0, -0.8, 0.06, 8)
    g.add(M('hazard'), lathe([(2.01, 0), (2.01, 0.18)], 32), xf(0, 2.0, 0, s=(1, 1, 1.25)))
    for i in range(10):
        a = i * TAU / 10 + 0.3
        g.tube(dark, [(math.sin(a) * r, 1.0 + h, math.cos(a) * r * 1.25) for r, h in ((1.92, 0.75), (2.02, 1.5), (1.72, 2.4), (1.02, 2.92))], 0.035, 4, caps=False)
    for i in range(6):
        a = 2.2 + i * 0.35
        with g.at(math.sin(a) * 1.95, 2.75, math.cos(a) * 2.44, a, -0.25): g.cc(dark, 0, 0, 0, 0.5, 0.4, 0.15, 0.03); g.cc(steel('#808488'), 0, 0, 0.08, 0.36, 0.05, 0.03, 0)


@piece(cell=0.3, maxpts=50)
def sl_redcart(g):
    """A cartlike red drone on grey balloon tyres."""
    red = painted('#7a1c14', 0.4, 0.8)
    g.add(red, rbox(1.1, 0.5, 1.6, 0.12, 3), T(0, 0.65, 0)); g.add(painted('#2a2c30'), rbox(0.9, 0.15, 1.3, 0.05, 2), T(0, 0.95, -0.1))
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.add(rubber('#6a6c70'), sphere(0.28, 14, 10), xf(sx * 0.62, 0.28, sz * 0.5, s=(0.75, 1, 1))); g.cyl(metal(), sx * 0.8, 0.28, sz * 0.5, 0.12, 0.04, 10, axis='x' if sx > 0 else '-x')
    g.rod(metal(), (0.3, 1.0, 0.5), (0.3, 1.5, 0.5), 0.03, 6); g.add(red, rbox(0.3, 0.16, 0.2, 0.05, 2), T(0.3, 1.55, 0.5)); g.ball(lampglow('#ff4020', 6), 0.3, 1.55, 0.6, 0.04, 8)
    for sx in (-1, 1): g.ball(lampglow('#ffe0b0', 3), sx * 0.3, 0.7, 0.8, 0.06, 8)
    g.cb(painted('#3a3c40'), 0, 1.02, -0.2, 0.6, 0.3, 0.6, 0.03); g.cb(M('hazard'), 0, 0.45, 0.79, 0.8, 0.08, 0.03, 0)


@piece(cell=1.5, maxpts=80, ground=False)
def sl_gantry(g):
    X = ss.Mix(g); X.add(ss.scan('overhead_crane', 5000, 512, drop='rails', origin='top', sat=0.7)); return X.done()


@piece(cell=0.4, maxpts=40)
def sl_compressor(g):
    X = ss.Mix(g); X.add(ss.scan('old_military_compressor', 2500, 512, noglass=True)); return X.done()


@piece(cell=1.0, maxpts=30)
def sl_duct(g):
    """A 6 m run of air duct along z."""
    m = Mat('scuffed', '#8a8e94', 0.5, 0.8); g.cc(m, 0, 0, 0, 1.2, 0.8, 5.4, 0.02)
    for z in np.linspace(-2.7, 2.7, 5): g.cc(GREY, 0, 0, z * 0.99, 1.28, 0.88, 0.06, 0)
    g.ceil(Mat('plain', '#151515', 0.8), -0.4, -0.5, 0.4, 0.5, -0.405)


@piece(cell=0.6, maxpts=40)
def sl_cradle(g):
    """A steel service cradle holding a spare engine."""
    y = painted('#8a6a28', 0.5, 0.9)
    for sx in (-1, 1):
        g.cb(y, sx * 0.8, 0.1, 0, 0.12, 0.15, 2.6, 0.01)
        for sz in (-1, 1): g.cb(y, sx * 0.7, 0.2, sz * 0.8, 0.1, 0.9, 0.1, 0.01); g.cyl(rubber(), sx * 0.8, 0.1, sz * 1.1, 0.1, 0.08, 10, axis='x')
    for sz in (-1, 1): g.cb(y, 0, 0.9, sz * 0.8, 1.5, 0.1, 0.12, 0.01)
    g.lathe(steel('#8a8c90'), 0, 1.6, -1.2, [(0.2, 0), (0.5, 0.1), (0.6, 0.6), (0.55, 1.2), (0.35, 1.5), (0.5, 2.0), (0.75, 2.6), (0.7, 2.6), (0.3, 1.7)], 20, axis='z')
    for z in (-0.9, -0.5, -0.1): g.torus(GREY, 0, 1.6, z, 0.6, 0.04, 20, 5, axis='z')
    for i in range(5): a = i * 1.3; g.tube(metal('#b08060'), [(math.cos(a) * 0.62, 1.6 + math.sin(a) * 0.62, -1.0), (math.cos(a) * 0.7, 1.6 + math.sin(a) * 0.7, -0.4), (math.cos(a) * 0.45, 1.6 + math.sin(a) * 0.45, 0.3)], 0.03, 5)


# ------------------------------------------------------------------ 3Jane's country
@piece(cell=0.2, maxpts=80)
def sl_poolseat(g):
    """A pale gilt-framed armchair by the pool."""
    X = ss.Mix(g); X.add(ss.scan('armchair', 2500), 0, 0, -0.08, 0, (1.05, 0.95, 1.05)); g.mark('seat', 0, 0.46, 0); return X.done()
