# Vegetation for the heath and the coast.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family as _family
import art
from lib_nature import leafm, Cards, limb, fronds, rdir, _tree, _bush, _patch, _tuft, _conifer, K as NK
DEPS = ('lib_nature.py', 'lib_period.py')
from lib_period import _heather

art.CAT['ling'] = (_heather(11, '#2e2618', '#4a4426', ['#6e4a68', '#7e5878', '#5e4058', '#8a6a80', '#5a4a30']), 1)
art.CAT['ling2'] = (_heather(12, '#2e2618', '#50482a', ['#64485e', '#5a4a30', '#6a5a38', '#74506c']), 1)
art.CAT['furze'] = (art.cluster('LeafSet019', 200, 0.16, 14, (0.8, 0.95, 0.7), flowers='FlowerSet001', fk=0.3, ft=(1.5, 1.2, 0.2)), 1)
art.CAT['moor'] = (art.tuft(18, '#3a3420', '#8a7c50', 120, 256, 3, lean=0.6, wide=0.4), 1)
art.CAT['rush'] = (art.tuft(19, '#2a3018', '#6a7038', 90, 256, 4, lean=0.4), 1)
art.CAT['silverleaf'] = (art.cluster('LeafSet024', 150, 0.1, 15, (0.95, 1.0, 0.7), spread=0.4), 1)


def family(n, f, *a, **k): k.setdefault('nolod', 1); _family(n, f, *a, **k)


def _cushion(g, seed, leaf='heatherc', r=1.0, n=16, s=0.5):
    """A mounded clump of heather: leaning cards over a dome."""
    R = random.Random(seed); ms = []
    for i in range(n):
        a = R.uniform(0, TAU); d = r * math.sqrt(R.random()); c = np.array([math.cos(a) * d, -0.05, math.sin(a) * d])
        k = s * R.uniform(0.7, 1.3) * (1.15 - 0.5 * d / r); b = R.uniform(0, PI)
        for o in (0, 1.2, 2.3)[:2 if i % 2 else 3]:
            u = np.array([math.cos(b + o), 0, math.sin(b + o)]) * k * 1.5; lean = np.array([-math.sin(b + o), 0, math.cos(b + o)]) * k * R.uniform(-0.5, 0.5)
            q = quad(c - u / 2, u, lean + (0, k, 0), uv=(0, 0, 1, 1)); q.N = norm(q.P - np.array([0, -1.2, 0])); ms.append(q)
    g.add(leafm(leaf), join(ms))


family('heathA', _cushion, 1, 'ling', lit='p'); family('heathB', _cushion, 2, 'ling2', 1.1, 16, 0.45, lit='p'); family('heathC', _cushion, 3, 'ling', 2.2, 14, 0.9, lit='p')
family('moorgrass', _cushion, 4, 'moor', 1.0, 10, 0.5, lit='p'); family('sedge', _cushion, 5, 'rush', 0.8, 10, 0.6, lit='p')
family('furzebush', _bush, 15, 0.9, 'furze', 70)


def _farpine(g, seed, h=14.0):
    R = random.Random(seed); g.cyl(Mat('pinebark'), 0, -0.5, 0, 0.3, h * 0.8, 5, r2=0.1, caps=''); cs = Cards(R)
    for i in range(16):
        t = R.random(); y = h * (0.45 + 0.5 * t); r = h * 0.2 * (1 - t * 0.7); a = R.uniform(0, TAU)
        cs.add((math.cos(a) * r * 0.6, y, math.sin(a) * r * 0.6), h * 0.3, (0, y - 2, 0))
    cs.done(g, leafm('needles', '#a0b0a0'))


family('farpine', _farpine, 1, lit='p')


def _scots(g, seed, h=13.0):
    """Scots pine: bare trunk and a flattened, broken crown."""
    R = random.Random(seed); B = Mat('pinebark', '#c0a090')
    P = limb(g, B, [(0, -0.3, 0), (0.3, h * 0.4, 0.1), (-0.2, h * 0.75, 0), (0.2, h, 0.2)], 0.32, 0.06, 8, 3); cs = Cards(R)
    for i in range(11):
        t = 0.55 + 0.42 * i / 11; s0 = P[int(t * (len(P) - 1))]; a = i * 2.4; L = h * 0.26 * (1.25 - t) * 1.6 * R.uniform(0.7, 1.2)
        e = s0 + (math.cos(a) * L, L * 0.35, math.sin(a) * L); limb(g, B, [s0, (s0 + e) / 2 - (0, 0.3, 0), e], 0.1, 0.03, 5, 2)
        for _ in range(22): cs.add(e + (R.gauss(0, 0.9), R.gauss(0.2, 0.4), R.gauss(0, 0.9)), 2.0, (0, h * 0.7, 0))
    cs.done(g, leafm('needles', '#c8d0b8'))


family('scots1', _scots, 3, **NK); family('scots2', _scots, 8, 10.0, **NK)


def _jun(g, seed, h=3.5):
    R = random.Random(seed); cs = Cards(R)
    for k in range(3):
        o = np.array([math.cos(k * 2.1), 0, math.sin(k * 2.1)]) * 0.3; hh = h * (1 - k * 0.22)
        g.cyl(Mat('bark'), o[0], 0, o[2], 0.07, hh * 0.8, 5, r2=0.02, caps='')
        for _ in range(80):
            t = R.random(); r = (0.55 * math.sin(min(1, t * 1.2 + 0.2) * PI) ** 0.8 + 0.08) * hh / 3.5; a = R.uniform(0, TAU)
            p = o * (1 + t) + (math.cos(a) * r, 0.2 + t * hh, math.sin(a) * r); cs.add(p, 0.7, o + (0, p[1] - 0.6, 0), up=(0, 1, 0))
    cs.done(g, leafm('juniper', '#c0c8b8'))


family('junA', _jun, 4, **NK); family('junB', _jun, 9, 2.6, **NK)


def _datepalm(g, seed, h=7.0):
    """Canary date palm: stout scarred trunk and a full crown."""
    R = random.Random(seed); B = Mat('bark2', '#a89880'); lean = R.uniform(0.1, 0.5)
    pr = [(0.42 - 0.1 * t + (0.03 if i % 2 else 0), t * h - 0.2) for i, t in enumerate(np.linspace(0, 1, 24))] + [(0.5, h), (0.3, h + 0.5), (0, h + 0.7)]
    m = lathe(pr, 10, angle=70).copy(); m.P[:, 0] += lean * (m.P[:, 1] / h) ** 2; g.add(B, m)
    top = (lean, h + 0.4, 0)
    fronds(g, R, top, 16, 3.8, leafm('palm', '#a8b898'), 0.55, 1.0, 0.5, 6)
    fronds(g, R, top, 10, 3.2, leafm('palm', '#a8b898'), 1.3, 0.9, 0.5, 6, 0.7)


family('datepalm', _datepalm, 1, **NK); family('datepalm2', _datepalm, 5, 5.0, **NK)


def _kentia(g, seed=3, pot=False):
    y = 0.0
    if pot:
        g.lathe(Mat('paint', '#a86a48', 0.8), 0, 0, 0, [(0, 0), (0.2, 0), (0.3, 0.45), (0.33, 0.46), (0.33, 0.55), (0.29, 0.55), (0.28, 0.5)], 16); g.add(Mat('soil'), disc(0.28, 12), T(0, 0.5, 0)); y = 0.5
    fronds(g, random.Random(seed), (0, y, 0), 14, 1.5, leafm('palm', '#a8b898'), 1.0, 1.1, 0.5, 5, 0.8)


family('kentia', _kentia); family('potkentia', _kentia, 4, True)


# ------------------------------------------------------------------ fittings placed in great numbers
def _seat(g, c='#6a1418'):
    """Cinema seat facing +z."""
    v = cloth(c, 'velvet'); k = iron('#2a2420', 0.6)
    g.add(v, cbox(0.48, 0.12, 0.46, 0.04), T(0, 0.42, 0.02))
    g.add(v, cbox(0.5, 0.62, 0.1, 0.04), xf(0, 0.72, -0.24, rx=-0.15))
    g.box(wood('#3a2418'), -0.25, 0.42, -0.33, 0.25, 1.0, -0.3, 0)
    for sx in (-1, 1): g.box(k, sx * 0.28 - 0.02, 0, -0.25, sx * 0.28 + 0.02, 0.62, 0.2, 0, skip='y'); g.box(wood('#3a2418'), sx * 0.28 - 0.035, 0.62, -0.22, sx * 0.28 + 0.035, 0.66, 0.26, 0)


_family('cinemaseat', _seat, nolod=1)


def _bulb(g, on=True):
    """A factory bulb at ten times life size, standing on its cap."""
    g.lathe(brass('#b09050', 0.35), 0, 0, 0, [(0.05, 0), (0.12, 0.03), (0.13, 0.08), (0.12, 0.12), (0.13, 0.16), (0.12, 0.2), (0.13, 0.26)], 10)
    pr = [(0.13, 0.26), (0.15, 0.4), (0.26, 0.58), (0.3, 0.72), (0.26, 0.88), (0.14, 0.98), (0, 1.0)]
    g.lathe(lampglow('#ffb060', 3.0) if on else Mat('plain', '#8a8478', 0.1, 0.6), 0, 0, 0, pr, 12, angle=80)


_family('bigbulb', _bulb, True, nolod=1, ground=False); _family('bigbulboff', _bulb, False, nolod=1, ground=False)


def _silver(g, seed, h=10.0):
    """Silver birch with weeping sprays."""
    R = random.Random(seed); B = Mat('birch', '#d8d4cc'); lean = A((R.uniform(-0.8, 0.8), 0, R.uniform(-0.8, 0.8)))
    P = limb(g, B, [(0, -0.3, 0), lean * 0.3 + (0, h * 0.35, 0), lean * 0.8 + (0.2, h * 0.7, 0), lean + (0, h, 0)], 0.17, 0.025, 8, 4); cs = Cards(R); C = lean + (0, h * 0.62, 0)
    tw = Mat('paint', '#3a302a', 0.8)
    for i in range(22):
        t = 0.32 + 0.64 * i / 22; s0 = P[int(t * (len(P) - 1))]; a = i * 2.4 + R.uniform(-0.3, 0.3); L = h * 0.3 * math.sin(min(1, (t - 0.2) * 1.25) * PI) ** 0.7 * R.uniform(0.7, 1.15) + 0.4
        d = A((math.cos(a), 0, math.sin(a))); m = s0 + d * L * 0.55 + (0, L * 0.45, 0); e = s0 + d * L + (0, L * 0.25, 0)
        limb(g, tw, [s0, m, e], 0.045, 0.01, 4, 2)
        for _ in range(13):
            q = s0 + (e - s0) * R.uniform(0.35, 1.05) + (R.gauss(0, 0.35), L * 0.3 - abs(R.gauss(0, 0.7)), R.gauss(0, 0.35))
            cs.add(q, R.uniform(0.8, 1.3), C - (0, 1, 0), up=(R.uniform(-0.3, 0.3), -1, R.uniform(-0.3, 0.3)), ar=0.8)
    cs.done(g, leafm('silverleaf', '#d8dcc0'))


family('silver1', _silver, 1, **NK); family('silver2', _silver, 2, 8.0, **NK); family('silver3', _silver, 3, 12.0, **NK)
