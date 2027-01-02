# Pieces for 3Jane's country: overgrown ruins, hothouse plants and decadent furnishings.
import math, random
import numpy as np
from straygeo import *
from kit import piece, family
import art, bl
import strayart as sa
from lib_nature import Cards, leafm, limb, fronds

DEPS = ('straygeo.py',)
LK = 6.0
MON, BAN, ORC, BRO = (sa.sub(i, 2, 2, 0.04) for i in range(4))
STONE = Mat('ashlar', '#a8a49c')
LIME = Mat('travertine', '#b0aca4')
GILT = brass('#a88448', 0.35)
SILK = '#a89890'


def leaves(c='#ffffff', sway=0.4): return sa.M('sl_leaves', c, mode='leaf', z=sway)


def _monstera(g, seed, n=11, L=1.0):
    R = random.Random(seed); ms = []; st = Mat('plain', '#3a5a24', 0.5)
    for i in range(n):
        a = i * 2.4 + R.uniform(-0.3, 0.3); d = A((math.cos(a), 0, math.sin(a))); h = L * R.uniform(0.5, 1.3); r = L * R.uniform(0.3, 0.7)
        e = d * r + (0, h, 0); g.tube(st, [(0, 0, 0), d * r * 0.3 + (0, h * 0.7, 0), e], 0.015 * L, 3, caps=False)
        l = L * R.uniform(0.7, 1.0); ms.append(leafcard(e - d * l * 0.08, d, l, l, MON, 0.35, 0.75, 4, 0.12, R.uniform(-0.2, 0.2)))
    g.add(leaves(), join(ms))
family('sl_monstera', _monstera, 1, nolod=1); family('sl_monstera2', _monstera, 2, 14, 1.4, nolod=1)


def _banana(g, seed, n=9, L=2.4):
    R = random.Random(seed); ms = []; st = Mat('plain', '#5a6a34', 0.6)
    g.cyl(st, 0, 0, 0, 0.14, L * 0.7, 8, r2=0.09, caps='')
    for i in range(n):
        a = i * 2.4; d = A((math.cos(a), 0, math.sin(a))); b = A((0, L * R.uniform(0.5, 0.75), 0)) + d * 0.05
        l = L * R.uniform(0.7, 1.1); ms.append(leafcard(b, d, l, l * 0.9, BAN, R.uniform(1.0, 1.6), R.uniform(0.9, 1.5), 5, 0.1, R.uniform(-0.3, 0.3)))
    g.add(leaves('#e8f0d8'), join(ms))
family('sl_banana', _banana, 3, nolod=1, cell=0.8)


def _blooms(g, seed, n=7, r=0.6):
    R = random.Random(seed); ms = []
    for i in range(n):
        a = i * 2.4; d = r * (0.4 + 0.6 * R.random()); o = A((math.cos(a), 0, math.sin(a))); p = o * d; k = R.uniform(0.6, 0.9)
        uv = BRO if i % 3 else ORC
        ms.append(card(p + (0, k * 0.42, 0), o + (0, 0.5, 0), (0, 1, 0), k, k, uv, o * 0.5 + (0, 1, 0), R.uniform(0.8, 1.1)))
    g.add(leaves(), join(ms))
    fronds(g, R, (0, 0, 0), 8, 0.9, leafm('fern', sway=0.4), 0.8, 1.0, 0.7, 3)
family('sl_blooms', _blooms, 4, nolod=1, lit='p')


def _vine(g, seed, w=2.0, L=4.0, n=9, bloom=0.15):
    """Creepers hanging from y=0, spread along x."""
    R = random.Random(seed); cs = Cards(R); ms = []; st = Mat('plain', '#3a3020', 0.8)
    for i in range(n):
        x = R.uniform(-w / 2, w / 2); l = L * R.uniform(0.35, 1.0); z = R.uniform(-0.15, 0.15)
        P = spline([(x, 0.1, z), (x + R.uniform(-0.2, 0.2), -l * 0.4, z + R.uniform(-0.1, 0.2)), (x + R.uniform(-0.3, 0.3), -l, z + R.uniform(0, 0.2))], 4)
        g.tube(st, P, 0.012, 3, caps=False)
        for j in range(int(l * 5)):
            t = R.random() ** 1.4; p = P[min(len(P) - 1, int(t * len(P)))] + (R.uniform(-0.15, 0.15), 0, R.uniform(-0.1, 0.1)); k = (0.75 - 0.4 * t) * R.uniform(0.8, 1.2)
            f = (R.uniform(-1, 1), R.uniform(-0.2, 0.5), R.uniform(0.2, 1))
            if R.random() < bloom: ms.append(card(p, f, (R.uniform(-0.5, 0.5), -1, 0), 0.6, 0.6, ORC, (0, 0.5, 1)))
            else: cs.add(p, k, p - (0, -0.3, 1), face=f, shade=R.uniform(0.6, 1.0))
    cs.done(g, leafm('ivy', '#c0d8b0', 0.5))
    if ms: g.add(leaves(), join(ms))
family('sl_vine', _vine, 5, nolod=1, ground=False, lit='p'); family('sl_vine2', _vine, 6, 3.0, 6.0, 12, 0.1, nolod=1, ground=False, lit='p')
family('sl_vine3', _vine, 7, 1.5, 2.2, 7, 0.3, nolod=1, ground=False, lit='p')


def _bigtree(g, seed):
    """A hothouse tree with buttress roots and a broad crown."""
    R = random.Random(seed); B = Mat('bark', '#a89888'); cs = Cards(R); ms = []
    top = A((0.6, 6.5, 0.2)); P = limb(g, B, [(0, -0.3, 0), (0.2, 2.5, -0.2), (-0.1, 4.5, 0.3), top], 0.55, 0.3, 10, 4)
    for i in range(6):
        a = i * TAU / 6 + R.uniform(-0.3, 0.3); d = A((math.cos(a), 0, math.sin(a)))
        limb(g, B, [d * 0.2 + (0, 1.8, 0), d * 0.8 + (0, 0.5, 0), d * 1.8 + (0, -0.2, 0)], 0.25, 0.08, 6, 3)
    C = top + (0, 1.5, 0)
    for i in range(7):
        a = i * TAU / 7 + R.uniform(-0.3, 0.3); d = A((math.cos(a), 0, math.sin(a))); s0 = P[8 + i % 5]
        e = top + d * R.uniform(3, 4.5) + (0, R.uniform(0.5, 2.5), 0); Q = limb(g, B, [s0, (s0 + e) / 2 + (0, 0.8, 0), e], 0.22, 0.06, 6, 3)
        for _ in range(26):
            o = A([R.gauss(0, 1.1), R.gauss(0.2, 0.5), R.gauss(0, 1.1)]); cs.add(e + o, R.uniform(1.9, 2.7), C - (0, 1, 0), shade=0.6 + 0.4 * min(1, max(0, o[1] + 0.6)))
        for _ in range(4):
            o = A([R.gauss(0, 1.2), -0.6, R.gauss(0, 1.2)]); ms.append(card(e + o, (R.uniform(-1, 1), 0, R.uniform(-1, 1)), (0, -1, 0), 1.1, 1.1, ORC, (0, 1, 0.2)))
    cs.done(g, leafm('leaves_b', '#d0e8c0', 0.4)); g.add(leaves(), join(ms))
family('sl_bigtree', _bigtree, 8, nolod=1, cell=1.5, maxpts=120)


def _ruinwall(g, seed, w=3.0, h=3.2, d=0.6, arch=True):
    """A broken stretch of the old labyrinth, coursed in stone, with an arched gap."""
    R = random.Random(seed); ch = 0.4; rows = int(h / ch); ms = []
    ph = R.uniform(0, 6); slope = R.uniform(-0.5, 0.5)
    topf = lambda x: h * (0.62 + 0.25 * math.sin(x * 1.3 + ph) + slope * x / w * 0.6) + R.uniform(-0.15, 0.15)
    tops = {}
    for j in range(rows + 2):
        x = -w / 2 - (0.3 if j % 2 else 0); y = j * ch
        while x < w / 2 - 0.05:
            bw = R.uniform(0.5, 0.9); a, b = max(x, -w / 2), min(x + bw, w / 2); x += bw; c = (a + b) / 2
            if b - a < 0.15: continue
            key = round(c * 2); tops.setdefault(key, topf(c))
            if y > (max(tops[key], 3.0) if arch and abs(c) < 1.4 else tops[key]): continue
            if arch and abs(c) < 0.75 and y < 1.6 + math.sqrt(max(0, 0.75 ** 2 - c ** 2)): continue
            o = R.uniform(-0.03, 0.03); m = cbox(b - a - 0.015, ch - 0.012, d + o * 2, 0.03).xf(xf(c, y + ch / 2, o, R.uniform(-0.02, 0.02)))
            m = m.copy(); m.UV = m.UV + (c, y); ms.append(tint(m, [R.uniform(0.75, 1.1) * (0.7 + 0.3 * min(1, y / 1.2))] * 3))
    g.add(STONE, join(ms))
    if arch:
        for k in range(9):
            a = (k + 0.5) * PI / 9; g.add(LIME, cbox(0.3, 0.4, d + 0.08, 0.03), xf(math.cos(a) * 0.95, 1.6 + math.sin(a) * 0.95, 0, rz=a - PI / 2))
    for _ in range(7):
        r = R.uniform(0.12, 0.3); g.add(STONE, shard(R.randrange(99), 10, 0.6), xf(R.uniform(-w / 2, w / 2), r * 0.3, R.choice([-1, 1]) * (d / 2 + R.uniform(0.1, 0.5)), R.uniform(0, 6), s=r))
family('sl_ruinwall', _ruinwall, 1, cell=0.5, maxpts=120); family('sl_ruinwall2', _ruinwall, 2, 4.0, 4.0, 0.6, False, cell=0.5, maxpts=120)
family('sl_ruinwall3', _ruinwall, 3, 2.2, 2.0, 0.6, False, cell=0.5, maxpts=80)


def _column(g, seed, h=6.0, broken=False):
    """Fluted column, whole or snapped."""
    R = random.Random(seed); r = 0.42
    g.cb(LIME, 0, 0, 0, 1.2, 0.3, 1.2, 0, skip='y'); g.lathe(LIME, 0, 0.3, 0, [(0.55, 0), (0.56, 0.08), (0.48, 0.18), (r, 0.3)], 14)
    n = 24; th = np.linspace(0, TAU, n + 1); ys = np.linspace(0.6, h, 4); T_, Y = np.meshgrid(th, ys)
    rr = r * (1 - 0.12 * (Y / 8)) * (1 - 0.08 * (np.arange(n + 1) % 2))
    if broken: Y = Y.copy(); Y[-1] += 0.5 * np.sin(th + seed) + 0.2 * np.sin(th * 5); Y[-1, -1] = Y[-1, 0]
    P = np.stack([np.sin(T_) * rr, Y, np.cos(T_) * rr], -1); m = grid(P); g.add(LIME, shade(m, lambda p: 0.65 + 0.35 * np.clip(p[:, 1] / 2, 0, 1)))
    if broken: g.add(LIME, cap(np.c_[P[-1, :-1, 0], -P[-1, :-1, 2]], 0), T(0, h - 0.3, 0) @ Rx(-PI / 2))
    else:
        g.lathe(LIME, 0, h, 0, [(r * 0.9, 0), (r, 0.1), (r * 1.35, 0.45)], 14); g.cb(LIME, 0, h + 0.45, 0, 1.25, 0.2, 1.25, 0)
        g.cyl(GILT, 0, h + 0.05, 0, r * 1.02, 0.08, 14, caps='')
family('sl_column', _column, 1, cell=0.6, maxpts=80); family('sl_column2', _column, 2, 3.0, True, cell=0.6, maxpts=60)


@piece(cell=1.0, maxpts=120)
def sl_arcade(g):
    """One bay of a ruined arcade, 5 m wide, running along x."""
    with g.at(-2.5, 0, 0): _column(g, 1, 5.0)
    P = [(-2.5, 5.65), (-1.9, 5.65)] + [(math.cos(a) * 1.9, 5.9 + math.sin(a) * 1.9) for a in np.linspace(PI, 0, 13)] + [(1.9, 5.65), (2.5, 5.65), (2.5, 8.4), (-2.5, 8.4)]
    g.ext(STONE, P, 0.9, z=-0.45); g.box(LIME, -2.5, 8.4, -0.6, 2.5, 8.75, 0.6, 0)
    g.sweep(LIME, [(-0.12, -0.5), (0.12, -0.5), (0.12, 0.5), (-0.12, 0.5)], [(math.cos(a) * 1.95, 5.9 + math.sin(a) * 1.95, 0) for a in np.linspace(0, PI, 11)], closed=True, up=(0, 0, 1), caps=False)
    g.cb(GILT, 0, 7.7, 0, 0.4, 0.6, 1.05, 0)


@piece(cell=0.5)
def sl_planter(g):
    """A great stone urn spilling foliage."""
    g.lathe(LIME, 0, 0, 0, [(0.5, 0), (0.5, 0.15), (0.3, 0.25), (0.25, 0.5), (0.6, 0.7), (0.8, 1.0), (0.85, 1.15), (0.75, 1.15), (0.7, 1.05)], 20)
    g.torus(GILT, 0, 1.0, 0, 0.8, 0.03, 24, 4); g.add(Mat('plain', '#2a2018', 1), disc(0.72, 16), T(0, 1.06, 0))
    with g.at(0, 1.05, 0): _monstera(g, 11, 9, 1.1)
    fronds(g, random.Random(3), (0, 1.05, 0), 10, 1.6, leafm('fern', sway=0.4), 0.8, 1.3, 0.7, 4)


@piece(ground=False, lit='p')
def sl_lantern(g):
    """Pierced brass lantern hanging from y=0."""
    g.rod(GILT, (0, 0, 0), (0, -0.6, 0), 0.008, 3, caps=False)
    g.lathe(GILT, 0, -0.85, 0, [(0.2, 0), (0.16, 0.1), (0.05, 0.22), (0.02, 0.28)], 8, angle=20)
    g.add(art.lit('mosaic', 2.0, '#ffb070', z=1.0), lathe([(0.08, -0.5), (0.2, -0.3), (0.22, -0.15), (0.19, 0)], 8, uvfit=True, angle=20), T(0, -0.85, 0))
    for i in range(8): a = i * TAU / 8; g.tube(GILT, [(math.sin(a) * r, -0.85 + y, math.cos(a) * r) for r, y in ((0.08, -0.5), (0.205, -0.3), (0.225, -0.15), (0.195, 0))], 0.01, 3, caps=False)
    g.lathe(GILT, 0, -1.55, 0, [(0, 0), (0.03, 0.12), (0.09, 0.2)], 8)


@piece(cell=0.3)
def sl_divan(g):
    """A low heap of silk cushions on a gilt daybed."""
    R = random.Random(4); g.cb(GILT, 0, 0.15, 0, 2.4, 0.1, 1.2, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): g.lathe(GILT, sx * 1.1, 0, sz * 0.5, [(0.03, 0), (0.06, 0.08), (0.04, 0.15)], 8)
        g.tube(GILT, spline([(sx * 1.2, 0.2, 0.55), (sx * 1.3, 0.6, 0.55), (sx * 1.15, 0.75, 0.55)], 4), 0.03, 6); g.tube(GILT, spline([(sx * 1.2, 0.2, -0.55), (sx * 1.3, 0.6, -0.55), (sx * 1.15, 0.75, -0.55)], 4), 0.03, 6)
        g.cyl(cloth('#6a1030'), sx * 1.05, 0.55, -0.55, 0.16, 1.1, 12, axis='z')
    g.add(cloth('#7a1838'), cushion(2.3, 0.2, 1.15, 0.3), T(0, 0.25, 0))
    for i in range(6):
        g.add(sa.M('sl_silk', SILK, mode='cloth'), fit(pillow(0.55, 0.55, 0.22, 5), sa.sub(i, 2, 2)), xf(-0.8 + i * 0.32, 0.65, -0.35 + R.uniform(-0.1, 0.1), R.uniform(-0.4, 0.4), 1.0 + R.uniform(-0.2, 0.2)))


@piece(cell=0.6, maxpts=100)
def sl_canopy(g):
    """A pavilion of gilt poles and draped silk."""
    r = 1.9; H = 3.2; pts = [(math.cos(a) * r, math.sin(a) * r) for a in np.arange(6) * TAU / 6]
    for x, z in pts: g.cyl(GILT, x, 0, z, 0.04, H, 8); g.ball(GILT, x, H + 0.08, z, 0.08, 8); g.cyl(GILT, x, 0, z, 0.1, 0.15, 8, r2=0.05)
    th, t = np.meshgrid(np.linspace(0, TAU, 37), np.linspace(0, 1, 7))
    seg = (th % (TAU / 6)) / (TAU / 6); sag = np.sin(seg * PI) * 0.25 * t
    rr = r * 1.02 * t * (math.cos(PI / 6) / np.cos((seg - 0.5) * TAU / 6)); y = H + 1.3 * (1 - t) ** 1.5 - sag
    two(g, sa.M('sl_silk', SILK, mode='cloth', x=0.5), fit(grid(np.stack([np.cos(th) * rr, y, np.sin(th) * rr], -1)), sa.sub(0, 2, 2)))
    g.lathe(GILT, 0, H + 1.25, 0, [(0.1, 0), (0.05, 0.2), (0.1, 0.3), (0, 0.6)], 8)
    for i, (x, z) in enumerate(pts):
        x2, z2 = pts[(i + 1) % 6]; a = math.atan2(-(z2 - z), x2 - x)
        with g.at((x + x2) / 2, H, (z + z2) / 2, a):
            two(g, sa.M('sl_silk', SILK, mode='cloth'), hanging(r, 0.5, i, 6, 0.04, nx=12, ny=2, uv=sa.sub(2, 2, 2), sag=0.3))
            if i % 2 == 0:
                for sx in (-1, 1): two(g, sa.M('sl_silk', SILK, mode='cloth'), hanging(0.5, H - 0.1, i + sx, 4, 0.05, nx=10, ny=4, uv=sa.sub(1, 2, 2), flare=0.5), T(sx * (r / 2 - 0.3), 0, 0))


@piece()
def sl_censer(g):
    """Standing brass fire bowl."""
    g.lathe(GILT, 0, 0, 0, [(0.3, 0), (0.28, 0.05), (0.08, 0.15), (0.05, 0.6), (0.09, 0.7), (0.05, 0.8), (0.06, 1.1), (0.35, 1.25), (0.42, 1.4), (0.38, 1.4), (0, 1.3)], 16)
    g.add(glow('#ff5010', 3, z=1.0), disc(0.33, 12), T(0, 1.37, 0))


@piece(cell=0.5)
def sl_dive(g):
    """Diving stage of pale stone; the board reaches toward +z at 3.05 m."""
    g.add(LIME, loft([np.c_[np.sin(t) * w, np.full(24, y), -0.5 + np.cos(t) * d] for t in [np.linspace(0, TAU, 24, endpoint=False)] for y, w, d in ((0, 0.9, 0.9), (0.3, 0.75, 0.75), (1.5, 0.5, 0.55), (2.6, 0.6, 0.7), (2.9, 0.8, 0.85))]))
    g.cb(LIME, 0, 2.85, -0.5, 1.6, 0.12, 1.6, 0.03); g.cb(Mat('plain', '#d8d0c0', 0.4), 0, 2.97, 0.6, 0.6, 0.08, 3.6, 0.02)
    g.torus(GILT, 0, 1.5, -0.5, 0.54, 0.04, 24, 5); g.torus(GILT, 0, 0.3, -0.5, 0.77, 0.04, 24, 5)
    for sx in (-0.3, 0.3): g.rod(GILT, (sx, 0, -1.45), (sx, 3.9, -1.45), 0.025)
    for i in range(10): g.rod(GILT, (-0.3, 0.3 + i * 0.3, -1.45), (0.3, 0.3 + i * 0.3, -1.45), 0.015, 6)
    for sx in (-0.75, 0.75): g.pipe(GILT, [(sx, 2.97, -1.25), (sx, 3.95, -1.25), (sx, 3.95, 0.25), (sx, 2.97, 0.25)], 0.025, 0.15)


@piece(lit='p', ground=False)
def sl_lily(g):
    """Floating candles and petals."""
    R = random.Random(2)
    for i in range(9):
        a = i * 2.4; r = 0.3 + i * 0.22; x, z = math.cos(a) * r, math.sin(a) * r * 1.6
        g.add(Mat('plain', '#2a5a2a', 0.4), disc(0.16, 10), T(x, 0.01, z))
        for k in range(6): b = k * TAU / 6; g.add(Mat('plain', '#f0c0d0', 0.5, e=0.3), rbox(0.05, 0.01, 0.1), xf(x + math.sin(b) * 0.06, 0.04, z + math.cos(b) * 0.06, b, 0.5))
        g.ball(lampglow('#ffb050', 10), x, 0.08, z, 0.02, 6, sy=1.6)


@piece()
def sl_cage(g):
    """A tall gilt birdcage on a stand."""
    g.lathe(GILT, 0, 0, 0, [(0.3, 0), (0.25, 0.05), (0.04, 0.15), (0.03, 1.0), (0.4, 1.1), (0.4, 1.15), (0, 1.15)], 16)
    for i in range(16):
        a = i * TAU / 16; g.tube(GILT, [(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((0.4, 1.15), (0.42, 1.8), (0.3, 2.15), (0.05, 2.35))], 0.008, 3, caps=False)
    for y, r in ((1.5, 0.41), (1.8, 0.42), (2.15, 0.3)): g.torus(GILT, 0, y, 0, r, 0.012, 20, 4)
    g.ball(GILT, 0, 2.4, 0, 0.06, 8); g.ball(lampglow('#ffb060', 4), 0, 1.6, 0, 0.1, 10)


@piece(cell=0.4, maxpts=80)
def sl_seat(g):
    """A white-enamelled pool chair with gilt scrollwork."""
    w = Mat('plain', '#e4e0d6', 0.35); c = cloth('#c8b8a0')
    g.add(c, cushion(0.62, 0.12, 0.6, 0.3, 4), T(0, 0.34, 0.03))
    g.add(w, torus(0.36, 0.025, 20, 5), T(0, 0.33, 0))
    for sx in (-1, 1):
        for sz in (-1, 1): g.tube(w, spline([(sx * 0.3, 0, sz * 0.3), (sx * 0.24, 0.18, sz * 0.24), (sx * 0.27, 0.34, sz * 0.25)], 3), 0.02, 5)
        g.tube(w, spline([(sx * 0.3, 0.34, 0.25), (sx * 0.36, 0.62, 0.25), (sx * 0.36, 0.62, -0.2)], 4), 0.02, 5)
        g.ball(GILT, sx * 0.36, 0.62, 0.28, 0.035, 6)
    # fan back
    for i in range(11):
        a = (i - 5) * 0.16; e = (math.sin(a) * 0.75, 0.4 + math.cos(a) * 0.85, -0.38 - 0.05 * math.cos(a))
        g.tube(w, [(math.sin(a) * 0.2, 0.36, -0.28), (e[0] * 0.6, 0.4 + (e[1] - 0.4) * 0.55, -0.36), e], 0.014, 4, caps=False); g.ball(GILT, *e, 0.025, 5)
    for k in (0.5, 0.8):
        g.tube(w, [(math.sin(a) * 0.75 * k, 0.4 + math.cos(a) * 0.85 * k, -0.37) for a in np.linspace(-0.8, 0.8, 9)], 0.014, 4, caps=False)
    g.add(sa.M('sl_silk', SILK, mode='cloth'), fit(pillow(0.45, 0.4, 0.16, 5), sa.sub(1, 2, 2)), xf(0, 0.62, -0.24, rx=1.3))
    g.mark('seat', 0, 0.46, 0)
