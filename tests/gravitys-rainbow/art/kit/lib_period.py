# Modelled fittings of the 1940s. Each stands on y=0 facing +z.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, pics, bl
from lib_hero import LK, L, lc, sideext, slope, ring, bolts
from lib_props import legs4, face
from lib_nature import leafm, Cards, limb, fronds, rdir, _tree, _bush, _patch, _tuft, _conifer, K as NK
from gentex import pnoise, blur, sstep, mix, col

BAKE = lambda c='#141210': Mat('plain', c, 0.22, 0)
OAK = lambda: wood('#6a4a2c'); MAHOG = lambda: wood('#4a2618'); PINE = lambda: wood('#a07c50')
CAST = lambda: iron('#232325', 0.55)


# ------------------------------------------------------------------ small things
@piece()
def phone(g):
    """Black Bakelite desk telephone."""
    k = BAKE()
    g.add(k, superellipsoid(0.2, 0.1, 0.22, 0.45, 0.4, 20, 10), T(0, 0.05, 0))
    g.cb(k, 0, 0.08, -0.04, 0.1, 0.05, 0.06, 0.015)
    with g.at(0, 0.085, 0.06, rx=-0.75):
        g.cyl(k, 0, 0, 0, 0.05, 0.02, 20); g.cyl(metal('#c8c8c0', 0.3), 0, 0.02, 0, 0.045, 0.004, 20); g.cyl(ceramic('#e8e0c8'), 0, 0.024, 0, 0.018, 0.002, 12)
        for i in range(10): a = i * 0.5; g.cyl(k, math.cos(a) * 0.032, 0.024, math.sin(a) * 0.032, 0.006, 0.002, 6)
    g.tube(k, spline([(-0.1, 0.14, -0.04), (-0.05, 0.165, -0.04), (0.05, 0.165, -0.04), (0.1, 0.14, -0.04)], 4), 0.016, 8)
    for sx in (-1, 1): g.lathe(k, sx * 0.105, 0.115, -0.04, [(0, 0), (0.035, 0), (0.035, 0.015), (0.018, 0.035), (0, 0.035)], 12)
    g.tube(cloth('#2a2420'), spline([(-0.11, 0.12, -0.04), (-0.18, 0.01, 0.0), (-0.14, 0.006, 0.12), (-0.05, 0.006, 0.14), (-0.08, 0.03, 0.05)], 5), 0.005, 5)


@piece()
def wireless(g):
    """Table radio in a walnut cabinet."""
    w = Mat('walnut'); g.ext(w, rrect(0.46, 0.32, 0.08, 5, 0, 0.17), 0.22, z0=-0.11, bev=0.015, seg=2)
    g.panel(cloth('#8a7450', 'weave'), -0.08, 0.18, 0.113, 0.22, 0.2, uv=None)
    for i in range(3): g.cb(w, -0.15 + i * 0.07, 0.08, 0.115, 0.015, 0.2, 0.01, 0.003)
    g.panel(Mat('plain', '#d8c090', 0.3, e=0.5), 0.12, 0.2, 0.113, 0.12, 0.1)
    for x in (0.08, 0.16): g.cyl(BAKE('#3a2414'), x, 0.09, 0.11, 0.02, 0.025, 10, axis='z')


@piece()
def gramophone(g):
    w = Mat('walnut'); g.cb(w, 0, 0, 0, 0.36, 0.16, 0.36, 0.01); g.cyl(BAKE(), 0, 0.16, 0, 0.14, 0.012, 24); g.cyl(Mat('plain', '#8a2020', 0.5), 0, 0.172, 0, 0.045, 0.002, 16)
    g.tube(brass(), spline([(0.1, 0.17, 0.05), (0.14, 0.2, -0.12), (0.05, 0.3, -0.15), (0, 0.36, -0.1)], 4), 0.015, 8)
    with g.at(0, 0.36, -0.1, rx=1.0): g.lathe(brass('#c8a050', 0.28), 0, 0, 0, [(0.02, 0), (0.03, 0.1), (0.06, 0.2), (0.13, 0.28), (0.24, 0.33), (0.25, 0.34)], 24); g.lathe(brass('#a08040', 0.35), 0, 0, 0, [(0.02, 0), (0.03, 0.1), (0.06, 0.2), (0.13, 0.28), (0.24, 0.33)], 24, inside=True)


@piece()
def inkwell(g):
    g.cb(Mat('dwood'), 0, 0, 0, 0.2, 0.02, 0.1, 0.005)
    for x in (-0.05, 0.05): g.cb(glass('#8090a0', 0.5), x, 0.02, 0, 0.05, 0.05, 0.05, 0.008); g.cyl(brass(), x, 0.07, 0, 0.015, 0.015, 8)


@piece()
def tray(g):
    """Wire in-tray with papers."""
    m = iron('#303030')
    for j in range(2):
        y = j * 0.09; g.cb(m, 0, y, 0, 0.26, 0.006, 0.34, 0)
        for sx in (-1, 1): g.cb(m, sx * 0.13, y, 0, 0.006, 0.05, 0.34, 0)
        g.cb(m, 0, y, -0.17, 0.26, 0.05, 0.006, 0)
        g.cb(Mat('paper', '#d8d0b8'), 0, y + 0.006, 0, 0.21, 0.02 + j * 0.01, 0.29, 0); g.floor(art.M('docs'), -0.105, -0.145, 0.105, 0.145, y + 0.028 + j * 0.01, uv=art.sub(j * 5))


def _folder(g, seed, c):
    R = random.Random(seed); y = 0
    for i in range(R.randint(2, 6)):
        t = R.uniform(0.01, 0.03)
        with g.at(R.uniform(-0.02, 0.02), y, R.uniform(-0.02, 0.02), R.uniform(-0.2, 0.2)):
            g.cb(Mat('paper', R.choice([c, '#b89a68', '#a08860', '#8a7a68'])), 0, 0, 0, 0.25, t, 0.33, 0.002); g.cb(Mat('paper', '#e0d8c0'), 0.004, t * 0.2, 0, 0.246, t * 0.6, 0.31, 0)
        y += t
    g.floor(art.M('docs'), -0.08, -0.1, 0.08, 0.1, y + 0.002, uv=art.sub(seed))
for i, c in enumerate(['#b89868', '#8a5a48', '#6a7060']): family(f'folders{i}', _folder, i * 3 + 1, c)


def _mess(g, seed, r=0.4, n=14):
    """Papers strewn over a desk."""
    R = random.Random(seed); m = art.M('docs')
    for i in range(n):
        a, d = R.uniform(0, TAU), r * math.sqrt(R.random())
        g.add(m, quad((-0.105, 0, 0.14), (0.21, 0, 0), (0, 0.004, -0.28), uv=art.sub(R.randrange(16))), xf(math.cos(a) * d, 0.003 + i * 0.0015, math.sin(a) * d * 0.6, R.uniform(0, TAU)))
for i in range(3): family(f'mess{i}', _mess, i)
family('messbig', _mess, 9, 1.2, 30)


@piece()
def ledger(g):
    g.cb(leather('#4a1a14'), 0, 0, 0, 0.5, 0.012, 0.36, 0.003); g.cb(Mat('paper', '#d8ccb0'), 0, 0.012, 0, 0.48, 0.03, 0.34, 0.004); g.floor(art.M('ledger'), -0.24, -0.17, 0.24, 0.17, 0.043, uv=(0, 0, 1, 1))


@piece()
def reel(g):
    m = metal('#a8a8a4', 0.35)
    for i in range(3): g.cyl(m, i * 0.01, i * 0.04, 0, 0.18, 0.038, 24, bev=0.004)
    with g.at(0.3, 0.18, 0, rx=PI / 2, rz=0.3):
        for z in (-0.02, 0.015): g.ext(m, circle(0.18, 28), 0.004, z=z, holes=[circle(0.04, 12, math.cos(a) * 0.11, math.sin(a) * 0.11) for a in np.arange(5) * TAU / 5])
        g.cyl(BAKE('#2a1c14'), 0, 0, -0.016, 0.14, 0.032, 24, axis='z')


@piece()
def filmproj(g):
    """16 mm projector on a stand."""
    k = enamel('#3a3e3a'); legs4(g, CAST(), 0.5, 0.5, 1.0, 0.015, sq=True); g.cb(OAK(), 0, 1.0, 0, 0.6, 0.03, 0.6, 0.005); g.cb(OAK(), 0, 0.4, 0, 0.5, 0.02, 0.5, 0)
    g.cb(k, 0, 1.03, 0, 0.2, 0.3, 0.4, 0.02); g.cyl(BAKE(), 0, 1.2, 0.2, 0.035, 0.12, 12, axis='z'); g.cyl(lampglow('#fff0d0', 6), 0, 1.2, 0.32, 0.028, 0.005, 12, axis='z')
    for z in (-0.22, 0.2):
        g.beam(k, (0.08, 1.3, z * 0.5), (0.08, 1.55, z), 0.03, 0.03); g.cyl(metal('#a0a0a0'), 0.1, 1.55, z, 0.17, 0.02, 24, axis='x'); g.cyl(BAKE('#2a1c14'), 0.098, 1.55, z, 0.12, 0.024, 20, axis='x')
    g.mark('lens', 0, 1.2, 0.33)


@piece()
def globe1(g):
    """Terrestrial globe on a stand."""
    w = MAHOG(); g.lathe(w, 0, 0, 0, [(0.25, 0), (0.25, 0.04), (0.06, 0.1), (0.04, 0.5), (0.07, 0.6), (0.03, 0.7)], 16)
    m = lathe([(0.25 * math.cos(a), 0.25 * math.sin(a)) for a in np.linspace(-PI / 2, PI / 2, 17)], 32, angle=80, uvfit=True)
    with g.at(0, 0.98, 0, rz=0.4): g.add(art.M('mapeurope', '#d8c8a0'), m); g.torus(brass(), 0, 0, 0, 0.27, 0.01, 32, 6, axis='z')
    g.torus(w, 0, 0.98, 0, 0.32, 0.025, 32, 6)


@piece()
def helmet(g):
    """Tin helmet."""
    m = enamel('#4a4c3a'); g.lathe(m, 0, 0, 0, [(0.16, 0), (0.16, 0.008), (0.11, 0.03), (0.1, 0.07), (0.06, 0.11), (0, 0.12)], 20)


@piece()
def sandbag(g):
    m = displace(superellipsoid(0.6, 0.18, 0.34, 0.55, 0.5, 14, 8), 0.012, 8, 3); g.add(cloth('#e8dcc0', 'hessian'), m, T(0, 0.085, 0))


def _sandbags(g, seed, n=4, rows=5):
    R = random.Random(seed); base = displace(superellipsoid(0.62, 0.2, 0.36, 0.55, 0.5, 10, 6), 0.015, 7, seed)
    for j in range(rows):
        k = n - (j // 3)
        for i in range(k):
            x = (i - (k - 1) / 2) * 0.56 + (0.14 if j % 2 else -0.14) * 0.8
            g.add(cloth(R.choice(['#e8dcc0', '#cfc4a8', '#ffffff']), 'hessian'), base, xf(x, 0.09 + j * 0.16, R.uniform(-0.03, 0.03), R.uniform(-0.08, 0.08), 0, R.uniform(-0.04, 0.04)))
family('sandbags', _sandbags, 1, cell=0.3); family('sandbags2', _sandbags, 2, 6, 7, cell=0.3); family('sandbags3', _sandbags, 3, 3, 3)


def _sack(g, seed, c='#e8d8b8'):
    m = displace(superellipsoid(0.5, 0.7, 0.36, 0.7, 0.8, 14, 10), 0.03, 5, seed).copy(); m.P[:, 0] *= 1 - 0.5 * np.clip((m.P[:, 1] - 0.15) / 0.2, 0, 1); m.P[:, 2] *= 1 - 0.5 * np.clip((m.P[:, 1] - 0.15) / 0.2, 0, 1)
    g.add(cloth(c, 'hessian'), resmooth(m), T(0, 0.33, 0)); g.torus(cloth('#5a4a30'), 0, 0.6, 0, 0.09, 0.012, 10, 4)
family('sacks', _sack, 1); family('sacks2', _sack, 5, '#ffffff')


def _wcrate(g, w, h, d, label='FRAGILE'):
    m = Mat('rplanks', '#c8b090'); e = wood('#8a6a48'); g.cb(m, 0, 0.01, 0, w - 0.03, h - 0.02, d - 0.03, 0.004)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(e, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.06, h, 0.06, 0.005)
        for y in (0, h - 0.06): g.cb(e, 0, y, sx * (d / 2 - 0.012), w, 0.06, 0.025, 0.004); g.cb(e, sx * (w / 2 - 0.012), y, 0, 0.025, 0.06, d, 0.004)
        g.beam(e, (-w / 2 + 0.06, 0.06, sx * (d / 2 - 0.012)), (w / 2 - 0.06, h - 0.06, sx * (d / 2 - 0.012)), 0.02, 0.06)
    if label:
        n, a = art.stencil(label, '#1a1612'); g.panel(art.dec(n, 0.8), 0, h * 0.5, d / 2 + 0.004, min(w * 0.7, 0.1 * a), min(w * 0.7, 0.1 * a) / a)
family('wcrate', _wcrate, 0.9, 0.7, 0.6); family('wcrate2', _wcrate, 1.2, 0.8, 0.8, 'STORES'); family('wcrate3', _wcrate, 0.6, 0.45, 0.45, 'No. 7'); family('wcrate4', _wcrate, 1.0, 1.0, 1.0, 'THIS WAY UP')


@piece()
def churn(g):
    g.lathe(metal('#a0a4a8', 0.4), 0, 0, 0, [(0, 0), (0.19, 0), (0.19, 0.45), (0.11, 0.58), (0.11, 0.68), (0.14, 0.72), (0.13, 0.75), (0, 0.74)], 20)
    for y in (0.12, 0.4): g.torus(metal('#909498'), 0, y, 0, 0.19, 0.01, 20, 4)


@piece()
def kettle1(g):
    m = enamel('#3a5a78'); g.lathe(m, 0, 0, 0, [(0, 0), (0.1, 0), (0.11, 0.03), (0.09, 0.12), (0.05, 0.15), (0.01, 0.16), (0.012, 0.18), (0, 0.185)], 18)
    g.tube(m, spline([(0.08, 0.05, 0), (0.14, 0.09, 0), (0.17, 0.15, 0)], 4), 0.022, 8, r2=0.01); g.tube(CAST(), spline([(-0.07, 0.13, 0), (0, 0.26, 0), (0.07, 0.13, 0)], 5), 0.006, 5)


@piece()
def frypan(g):
    g.lathe(CAST(), 0, 0, 0, [(0, 0), (0.12, 0), (0.14, 0.045), (0.135, 0.045), (0.115, 0.006), (0, 0.006)], 20); g.beam(CAST(), (0.13, 0.035, 0), (0.33, 0.06, 0), 0.03, 0.012)


@piece()
def saucepan(g):
    m = metal('#b87333', 0.3); g.lathe(m, 0, 0, 0, [(0, 0), (0.1, 0), (0.1, 0.11), (0.095, 0.11), (0.095, 0.005), (0, 0.005)], 18); g.beam(CAST(), (0.1, 0.09, 0), (0.28, 0.12, 0), 0.025, 0.012)


@piece()
def loaf(g): g.add(Mat('plain', '#a8703a', 0.7), displace(superellipsoid(0.26, 0.12, 0.13, 0.7, 0.6, 14, 8), 0.006, 20), T(0, 0.055, 0))


@piece()
def pancakes(g):
    g.lathe(ceramic('#e8e4d8'), 0, 0, 0, [(0, 0.004), (0.08, 0.004), (0.14, 0.02), (0.138, 0.023), (0.08, 0.01), (0, 0.01)], 20)
    for i in range(7): g.cyl(Mat('plain', '#c08a40' if i % 2 else '#b07a34', 0.6), 0.004 * math.sin(i * 2), 0.012 + i * 0.014, 0.004 * math.cos(i * 3), 0.1, 0.014, 14)


@piece()
def setting(g):
    """One place setting."""
    g.lathe(ceramic('#c8c4b8'), 0, 0, 0, [(0.08, 0.004), (0.13, 0.02), (0.128, 0.023), (0.08, 0.01), (0, 0.01)], 16, angle=30)
    g.add(ceramic('#3a5a8a'), disc(0.122, 16, 0.112), T(0, 0.0195, 0))
    for sx in (-1, 1): g.cb(metal('#c0c0c0', 0.25), sx * 0.17, 0, 0, 0.018, 0.006, 0.19, 0)
    with g.at(0.2, 0, -0.16):
        from lib_props import cup; cup(g)


@piece()
def enameljug(g): g.lathe(enamel('#d8d4c4'), 0, 0, 0, [(0, 0), (0.07, 0), (0.09, 0.08), (0.06, 0.2), (0.07, 0.26), (0.065, 0.26), (0.055, 0.2)], 16); g.add(enamel('#d8d4c4'), torus(0.06, 0.01, 12, 5, -PI / 2, PI / 2), xf(-0.07, 0.15, 0, PI / 2, PI / 2))


# ------------------------------------------------------------------ furniture
def _refectory(g, w=3.6, d=1.0):
    m = Mat('table', '#b09070'); l = wood('#5a3c24')
    for i in range(4): g.cb(m, 0, 0.72, -d / 2 + (i + 0.5) * d / 4, w, 0.05, d / 4 - 0.004, 0.008)
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.4); g.cb(l, x, 0, 0, 0.1, 0.08, d * 0.85, 0.01); g.cb(l, x, 0.64, 0, 0.1, 0.08, d * 0.85, 0.01)
        g.lathe(l, x, 0.08, 0, [(0.06, 0), (0.08, 0.1), (0.05, 0.2), (0.09, 0.3), (0.05, 0.45), (0.06, 0.56)], 12)
    g.cb(l, 0, 0.2, 0, w - 0.8, 0.08, 0.06, 0.01)
family('refectory', _refectory, cell=0.3)


@piece()
def form(g):
    """Long bench."""
    m = wood('#6a4a2c'); g.cb(m, 0, 0.42, 0, 2.0, 0.04, 0.3, 0.008)
    for sx in (-0.8, 0.8):
        for sz in (-1, 1): g.beam(m, (sx, 0, sz * 0.14), (sx, 0.42, sz * 0.08), 0.05, 0.05)
    g.cb(m, 0, 0.15, 0, 1.6, 0.04, 0.04, 0.005); g.mark('seat', 0, 0.46, 0)


def _wdesk(g, w=1.5, d=0.75, m=None):
    """Pedestal office desk."""
    m = m or OAK(); g.cb(m, 0, 0.73, 0, w, 0.035, d, 0.008); g.cb(leather('#2e3a2c'), 0, 0.765, 0.03, w * 0.5, 0.003, d * 0.6, 0)
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.24); g.cb(m, x, 0.05, 0, 0.42, 0.68, d - 0.06, 0.006); g.cb(m.k(0.7), x, 0, 0, 0.4, 0.05, d - 0.1, 0)
        for i in range(3):
            g.cb(m.k(1.1), x, 0.08 + i * 0.215, d / 2 - 0.03, 0.38, 0.2, 0.02, 0.006); g.cc(brass(), x, 0.19 + i * 0.215, d / 2 - 0.005, 0.1, 0.015, 0.02, 0.004)
    g.cb(m, 0, 0.25, -d / 2 + 0.05, w - 0.9, 0.48, 0.02, 0.004); g.cb(m, 0, 0.63, d / 2 - 0.04, w - 0.92, 0.09, 0.02, 0.005)
family('wdesk', _wdesk); family('wdesk2', _wdesk, 1.7, 0.85, MAHOG())


@piece()
def wfilecab(g):
    m = OAK(); g.cb(m, 0, 0, 0, 0.5, 1.35, 0.65, 0.008)
    for i in range(4):
        y = 0.06 + i * 0.32; g.cb(m.k(1.1), 0, y, 0.325, 0.44, 0.3, 0.02, 0.006); g.cc(brass(), 0, y + 0.12, 0.34, 0.12, 0.02, 0.02, 0.004); g.panel(Mat('paper', '#e0d8c0'), 0, y + 0.21, 0.337, 0.1, 0.05)


@piece()
def pigeonholes(g):
    m = OAK(); w, h, d = 1.6, 1.2, 0.35; R = random.Random(3)
    g.cb(m.k(0.6), 0, 0, -d / 2, w, h, 0.02, 0)
    for i in range(7): g.cb(m, -w / 2 + i * w / 6, 0, 0, 0.02, h, d, 0.003)
    for j in range(6): g.cb(m, 0, j * h / 5, 0, w, 0.02, d, 0.003)
    for i in range(6):
        for j in range(5):
            if R.random() < 0.75: g.cb(Mat('paper', R.choice(['#d8d0b8', '#b89a68', '#c8c0a8'])), -w / 2 + (i + 0.5) * w / 6, j * h / 5 + 0.02, 0.02, 0.22, R.uniform(0.03, 0.16), 0.3, 0)


@piece('range')
def cooker(g):
    """Cast-iron kitchen range."""
    k = CAST(); c = enamel('#cfc6a8'); b = metal('#b8b8b0', 0.3)
    g.cb(k, 0, 0, 0, 1.5, 0.85, 0.65, 0.015); g.cb(k, 0, 0.85, 0, 1.54, 0.03, 0.68, 0.008)
    for x in (-0.45, 0.45):
        g.cb(c, x, 0.15, 0.325, 0.5, 0.55, 0.03, 0.02, seg=2); g.rod(b, (x - 0.15, 0.62, 0.38), (x + 0.15, 0.62, 0.38), 0.012); g.cyl(k, x, 0.88, 0, 0.2, 0.02, 24)
        g.cyl(k, x, 0.9, 0, 0.21, 0.03, 24, r2=0.18) if x > 0 else None
    g.cb(k.k(1.4), 0, 0.3, 0.325, 0.3, 0.3, 0.03, 0.01); g.panel(glow('#ff6018', 3), 0, 0.42, 0.343, 0.18, 0.05)
    g.rod(b, (-0.78, 0.84, 0.42), (0.78, 0.84, 0.42), 0.015)
    for x in (-0.7, 0.7): g.rod(b, (x, 0.84, 0.33), (x, 0.84, 0.42), 0.01)
    g.cyl(k, 0, 0.88, -0.22, 0.08, 2.4, 14, caps=''); g.cb(k, 0, 0.88, -0.31, 1.5, 0.5, 0.03, 0.005)


@piece()
def sink(g):
    """Butler sink on brick piers."""
    for x in (-0.3, 0.3): g.cb(Mat('rbrick'), x, 0, 0, 0.12, 0.62, 0.45, 0.005)
    c = ceramic('#e4e0d4'); g.cb(c, 0, 0.62, 0, 0.8, 0.05, 0.5, 0.01)
    for (x, z, w, d) in ((0, 0.23, 0.8, 0.04), (0, -0.23, 0.8, 0.04), (-0.38, 0, 0.04, 0.5), (0.38, 0, 0.04, 0.5)): g.cb(c, x, 0.62, z, w, 0.28, d, 0.012)
    for x in (-0.15, 0.15): g.pipe(brass(), [(x, 1.1, -0.26), (x, 1.1, -0.12), (x, 1.04, -0.12)], 0.012); g.cb(brass(), x, 1.11, -0.18, 0.07, 0.012, 0.012, 0)


@piece()
def dresser1(g):
    """Welsh dresser with plates."""
    m = wood('#7a5a38'); g.cb(m, 0, 0, 0, 1.5, 0.88, 0.5, 0.01); g.cb(Mat('table'), 0, 0.88, 0.02, 1.56, 0.04, 0.56, 0.01)
    for i in range(3): x = -0.48 + i * 0.48; g.cb(m.k(1.1), x, 0.1, 0.25, 0.44, 0.55, 0.02, 0.008); g.cb(m.k(1.1), x, 0.68, 0.25, 0.44, 0.16, 0.02, 0.006); g.ball(brass(), x, 0.76, 0.27, 0.015, 8); g.ball(brass(), x + 0.15, 0.4, 0.27, 0.015, 8)
    g.cb(m.k(0.8), 0, 0.92, -0.24, 1.5, 1.2, 0.02, 0)
    for x in (-0.74, 0.74): g.cb(m, x, 0.92, -0.13, 0.03, 1.2, 0.24, 0.005)
    g.cb(m, 0, 2.12, -0.12, 1.6, 0.08, 0.3, 0.01)
    for j in range(3):
        y = 1.25 + j * 0.3; g.cb(m, 0, y, -0.14, 1.46, 0.025, 0.2, 0.004)
        for i in range(5):
            with g.at(-0.56 + i * 0.28, y + 0.15, -0.17, rx=PI / 2 - 0.2): g.lathe(ceramic(['#c4c0b4', '#a8b0b8', '#b8a888'][j]), 0, 0, 0, [(0.12, 0.02), (0.07, 0.008), (0, 0.008)], 12); g.add(ceramic('#34507a'), disc(0.105, 12, 0.095), T(0, 0.017, 0))


@piece()
def radiator(g):
    m = enamel('#b8b0a0')
    for i in range(14): g.cb(m, -0.42 + i * 0.065, 0.1, 0, 0.045, 0.62, 0.16, 0.015)
    for y in (0.15, 0.67): g.rod(m, (-0.45, y, 0), (0.45, y, 0), 0.025)
    for x in (-0.42, 0.425): g.cb(m, x, 0, 0, 0.04, 0.12, 0.14, 0.005)
    g.pipe(metal('#b87333'), [(0.45, 0.15, 0), (0.55, 0.15, 0), (0.55, 0, 0)], 0.012)


@piece()
def upright(g):
    """Upright piano."""
    w = Mat('dwood', '#a08070'); g.cb(w, 0, 0, -0.1, 1.5, 1.3, 0.4, 0.012); g.cb(w, 0, 1.3, -0.09, 1.56, 0.04, 0.46, 0.01)
    g.cb(w, 0, 0.64, 0.2, 1.5, 0.08, 0.24, 0.01); g.floor(art.M('piano'), -0.64, 0.14, 0.64, 0.3, 0.735, uv=(0, 0, 1, 1)); g.cb(ceramic('#e0d8c0'), 0, 0.72, 0.22, 1.28, 0.014, 0.16, 0)
    for x in (-0.7, 0.7): g.cb(w, x, 0.64, 0.2, 0.1, 0.16, 0.26, 0.015); g.lathe(w, x, 0, 0.26, [(0.04, 0), (0.03, 0.1), (0.045, 0.3), (0.025, 0.5), (0.04, 0.64)], 10)
    with g.at(0, 0, 0.1):
        for x in (-0.35, 0.35): g.box(w.k(1.2), x - 0.28, 0.85, 0, x + 0.28, 1.22, 0.015, 0.01)
    g.box(w.k(1.2), -0.6, 0.12, 0.1, 0.6, 0.58, 0.115, 0.01)
    for x in (-0.05, 0.05): g.cb(brass(), x, 0.06, 0.15, 0.03, 0.015, 0.1, 0.004)
    with g.at(0, 0.95, 0.14, rx=-0.25): g.panel(art.M('score'), 0, 0, 0, 0.4, 0.28)
    g.cb(w, 0, 0.46, 0.75, 0.7, 0.06, 0.34, 0.01); g.add(leather('#3a1a14'), cushion(0.66, 0.05, 0.3), T(0, 0.52, 0.75))
    with g.at(0, 0, 0.75): legs4(g, w, 0.7, 0.34, 0.46, 0.02, sq=True)


@art.made('score', 1.4)
def _score():
    im, d = art.canvas(420, 300, (226, 218, 196)); R = random.Random(2)
    for s_ in range(5):
        y = 30 + s_ * 54
        for l in range(5): d.line([20, y + l * 6, 400, y + l * 6], fill=(70, 66, 60))
        for i in range(22): x = 40 + i * 16; yy = y + R.randint(-1, 9) * 3; d.ellipse([x - 4, yy - 3, x + 4, yy + 3], fill=(30, 30, 30)); d.line([x + 4, yy, x + 4, yy - 18], fill=(30, 30, 30))
    return dict(c=pics.aged(art.arr(im), 0.5), r=0.85)


@piece()
def coatstand(g):
    w = wood('#3a2416'); g.cyl(w, 0, 0, 0, 0.025, 1.85, 8); g.ball(w, 0, 1.87, 0, 0.04, 8)
    for i in range(4):
        a = i * PI / 2; c, s_ = math.cos(a), math.sin(a)
        g.tube(w, spline([(0, 0.4, 0), (c * 0.15, 0.15, s_ * 0.15), (c * 0.28, 0, s_ * 0.28)], 4), 0.018, 6); g.tube(w, spline([(0, 1.6, 0), (c * 0.14, 1.62, s_ * 0.14), (c * 0.18, 1.74, s_ * 0.18)], 4), 0.012, 6)
    # a greatcoat and a hat
    u, v = np.meshgrid(np.linspace(0, TAU, 25), np.linspace(0, 1, 9)); r = 0.08 + 0.13 * np.sin(np.minimum(v * 4, 1) * PI / 2) + 0.02 * np.sin(u * 7) * v
    P = np.stack([0.16 + np.cos(u) * r * 0.6, 1.68 - v * 1.1, np.sin(u) * r * 1.3], -1); g.add(cloth('#5a5040', 'tweed'), grid(P))
    g.lathe(cloth('#2a2a2c', 'tweed'), -0.14, 1.72, 0.02, [(0.17, 0), (0.1, 0.01), (0.09, 0.11), (0.05, 0.12), (0, 0.1)], 18)


@piece()
def lectern(g):
    w = Mat('dwood'); g.lathe(w, 0, 0, 0, [(0.3, 0), (0.3, 0.05), (0.1, 0.12), (0.06, 0.3), (0.08, 0.5), (0.05, 0.8), (0.08, 0.95)], 14)
    with g.at(0, 1.0, 0, rx=0.35): g.cc(w, 0, 0, 0, 0.7, 0.03, 0.5, 0.008); g.cc(w, 0, 0.03, 0.24, 0.7, 0.05, 0.02, 0.004)


@piece()
def easel(g):
    w = PINE()
    for sx in (-1, 1): g.beam(w, (sx * 0.4, 0, 0.15), (sx * 0.05, 1.9, -0.1), 0.04, 0.03)
    g.beam(w, (0, 0, -0.6), (0, 1.8, -0.1), 0.04, 0.03); g.cb(w, 0, 0.8, 0.08, 0.9, 0.04, 0.08, 0.005)


@piece()
def blackboard(g):
    w = OAK(); g.cb(w, 0, 0.7, 0, 1.8, 1.15, 0.05, 0.01); g.panel(art.M(pics.board(seed=3)), 0, 1.275, 0.028, 1.7, 1.05)
    for sx in (-0.95, 0.95): g.cb(w, sx, 0, 0, 0.06, 1.9, 0.06, 0.008); g.cb(w, sx, 0, 0, 0.08, 0.06, 0.7, 0.008)
    g.cb(w, 0, 0.68, 0.05, 1.8, 0.02, 0.08, 0.004)


@piece()
def labbench(g):
    w = OAK(); g.cb(w, 0, 0.08, 0, 2.4, 0.8, 0.7, 0.008); g.cb(Mat('dwood', '#605048', r=0.4), 0, 0.88, 0, 2.5, 0.05, 0.8, 0.01); g.cb(w.k(0.6), 0, 0, 0, 2.3, 0.08, 0.6, 0)
    for i in range(5):
        x = -0.96 + i * 0.48; g.cb(w.k(1.1), x, 0.12, 0.35, 0.44, 0.52, 0.02, 0.006); g.cb(w.k(1.1), x, 0.68, 0.35, 0.44, 0.16, 0.02, 0.006); g.ball(brass(), x, 0.76, 0.37, 0.014, 8); g.ball(brass(), x + 0.16, 0.5, 0.37, 0.014, 8)


@piece()
def seancetable(g):
    u, v = np.meshgrid(np.linspace(0, TAU, 73), np.linspace(0, 1, 10)); r = 0.85 + v * 0.1 + np.sin(u * 18) * 0.035 * v
    c = cloth('#4a1420', 'velvet'); g.add(c, grid(np.stack([np.sin(u) * r, 0.76 - v * 0.72, np.cos(u) * r], -1), flip=True)); g.add(c, disc(0.86, 40), T(0, 0.76, 0))
    g.torus(gold('#a08040'), 0, 0.06, 0, 0.95, 0.012, 48, 4)


@piece()
def maptable(g):
    """Plotting table, 3 x 2 m, top at 0.92."""
    w = OAK(); g.cb(w, 0, 0.84, 0, 3.1, 0.08, 2.1, 0.012)
    for sx in (-1.4, 0, 1.4):
        for sz in (-0.9, 0.9): g.cb(w, sx, 0, sz, 0.1, 0.84, 0.1, 0.01)
    for sz in (-0.9, 0.9): g.cb(w, 0, 0.2, sz, 2.8, 0.08, 0.05, 0.008); g.cb(w, 0, 0.7, sz * 1.05, 2.9, 0.14, 0.04, 0.006)
    for sx in (-1.4, 1.4): g.cb(w, sx, 0.2, 0, 0.05, 0.08, 1.8, 0.008)


@piece()
def roulette(g):
    w = MAHOG(); out = rrect(3.0, 1.5, 0.5, 6)
    g.slab(w, out, 0.1, 0.72, bev=0.03, seg=2); g.slab(w.k(0.7), rrect(2.4, 1.0, 0.3, 4), 0.72, 0, bev=0.01)
    g.poly(cloth('#1c5434', 'baize'), rrect(2.8, 1.3, 0.42, 6), 0.822); g.floor(art.M('roulette'), -0.4, -0.42, 1.28, 0.42, 0.825, uv=(0, 0, 1, 1))
    g.lathe(w, -0.9, 0.82, 0, [(0.45, 0), (0.45, 0.08), (0.4, 0.1), (0.36, 0.04), (0, 0.04)], 32)
    for i in range(24):
        a0 = i * TAU / 24; g.add(Mat('plain', '#8a1a18' if i % 2 else '#141414', 0.3), lathe([(0.34, 0.045), (0.2, 0.05)], 2, a0, a0 + TAU / 24), T(-0.9, 0.82, 0))
    g.lathe(brass(), -0.9, 0.86, 0, [(0.2, 0), (0.05, 0.06), (0.02, 0.16), (0.03, 0.18), (0, 0.2)], 16)
    R = random.Random(4)
    for _ in range(14): g.cyl(Mat('plain', R.choice(['#a02020', '#e0d8c0', '#204080', '#208040']), 0.4), R.uniform(-0.2, 1.1), 0.826, R.uniform(-0.3, 0.3), 0.02, R.uniform(0.01, 0.05), 10)


@piece()
def cardtable(g):
    w = MAHOG(); out = np.vstack([arc(1.1, 0, PI, 20)]); g.slab(w, out * (1, 0.9) - (0, 0.4), 0.08, 0.7, bev=0.02, seg=2)
    g.poly(cloth('#1c5434', 'baize'), (arc(1.0, 0, PI, 20)) * (1, 0.88) - (0, 0.36), 0.782)
    for x, z in ((-0.8, -0.3), (0.8, -0.3), (0, 0.4)): g.lathe(w, x, 0, z, [(0.05, 0), (0.04, 0.2), (0.07, 0.4), (0.05, 0.7)], 10)
    R = random.Random(2)
    for i in range(8): g.add(Mat('paper', '#f0ece0'), quad((-0.03, 0, 0.045), (0.06, 0, 0), (0, 0, -0.09)), xf(R.uniform(-0.6, 0.6), 0.785 + i * 0.001, R.uniform(-0.2, 0.3), R.uniform(0, 3)))


@piece()
def kennel(g):
    """Wire-fronted laboratory kennel."""
    m = enamel('#8a9088'); g.cb(m, 0, 0, 0, 1.0, 0.1, 0.9, 0.01); g.cb(m, 0, 1.0, 0, 1.0, 0.04, 0.9, 0.01); g.cb(m, 0, 0.1, -0.44, 1.0, 0.9, 0.02, 0)
    for x in (-0.49, 0.49): g.cb(m, x, 0.1, 0, 0.02, 0.9, 0.9, 0)
    for i in range(11): g.rod(steel('#707070'), (-0.45 + i * 0.09, 0.1, 0.44), (-0.45 + i * 0.09, 1.0, 0.44), 0.006, 4, caps=False)
    g.rod(steel('#707070'), (-0.5, 0.55, 0.44), (0.5, 0.55, 0.44), 0.01, 4); g.add(cloth('#e0c890', 'hessian'), displace(rbox(0.8, 0.06, 0.7, 0.02, 1, sub=0.2), 0.02, 6), T(0, 0.13, 0))


@piece()
def briefcase(g):
    l = leather('#4a2a18'); g.cb(l, 0, 0, 0, 0.44, 0.1, 0.32, 0.015, seg=2)
    for x in (-0.12, 0.12): g.cc(brass(), x, 0.06, 0.162, 0.04, 0.03, 0.01, 0.003)
    g.tube(l, [(-0.06, 0.05, 0.16), (-0.05, 0.05, 0.2), (0.05, 0.05, 0.2), (0.06, 0.05, 0.16)], 0.01)


@piece()
def cot(g):
    m = CAST(); g.cb(m, 0, 0.4, 0, 0.8, 0.04, 1.9, 0.005); legs4(g, m, 0.8, 1.9, 0.4, 0.015, 0.02)
    g.add(cloth('#a8a090', 'stripes'), cushion(0.76, 0.1, 1.84, 0.1, 6, 0.03), T(0, 0.44, 0)); g.add(cloth('#5a5444', 'tweed'), cushion(0.8, 0.08, 0.5, 0.2), T(0, 0.54, 0.6)); g.add(cloth('#c8c0b0'), pillow(0.55, 0.35, 0.12), T(0, 0.6, -0.7))


# ------------------------------------------------------------------ street
@piece()
def pillarbox(g):
    r = enamel('#9a1a14'); g.lathe(CAST(), 0, 0, 0, [(0.3, 0), (0.3, 0.12), (0.27, 0.15)], 24)
    g.lathe(r, 0, 0.15, 0, [(0.26, 0), (0.25, 1.15), (0.29, 1.18), (0.3, 1.24), (0.27, 1.27), (0.2, 1.36), (0.08, 1.41), (0, 1.42)], 28, angle=40)
    g.torus(r, 0, 1.05, 0, 0.255, 0.015, 28, 5); g.torus(r, 0, 0.3, 0, 0.26, 0.015, 28, 5)
    g.cc(BAKE(), 0, 1.17, 0.245, 0.24, 0.035, 0.04, 0.005); g.cc(r, 0, 1.21, 0.26, 0.3, 0.02, 0.06, 0.005)
    g.panel(Mat('paper', '#d8d0b8'), 0, 0.92, 0.262, 0.16, 0.2); g.cc(r.k(0.8), 0, 0.92, 0.25, 0.2, 0.24, 0.02, 0.005)


@piece()
def phonebox(g):
    r = enamel('#9a1a14'); g.cb(Mat('concrete', '#808080'), 0, 0, 0, 1.0, 0.1, 1.0, 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(r, sx * 0.42, 0.1, sz * 0.42, 0.1, 2.2, 0.1, 0.01)
    g.cb(r, 0, 2.3, 0, 0.98, 0.08, 0.98, 0.01); g.add(r, superellipsoid(0.94, 0.4, 0.94, 0.6, 0.3, 16, 8), T(0, 2.36, 0))
    n, a = art.sign('TELEPHONE', '#101010', '#e8e4d8', 'sans', border=False, wear=0.1)
    for i in range(4):
        with g.at(ry=i * PI / 2):
            g.box(r, -0.4, 0.1, 0.4, 0.4, 0.45, 0.45, 0.005); g.box(r, -0.4, 2.05, 0.4, 0.4, 2.3, 0.45, 0.005); g.panel(art.M(n), 0, 2.18, 0.453, 0.6, 0.6 / a)
            for x in (-0.36, -0.2, 0.2, 0.36): g.box(r, x - 0.015, 0.45, 0.41, x + 0.015, 2.05, 0.44, 0)
            for j in range(9): g.box(r, -0.37, 0.45 + j * 0.2 - 0.012, 0.41, 0.37, 0.45 + j * 0.2 + 0.012, 0.44, 0)
            g.quad(glass('#607080', 0.3), (-0.37, 0.45, 0.425), (0.74, 0, 0), (0, 1.6, 0))
    g.cb(BAKE(), 0, 1.1, -0.3, 0.3, 0.5, 0.15, 0.01)


@piece()
def trestle(g):
    """Police trestle barrier."""
    w = paint('#c8c4b8', 0.7)
    for sx in (-1, 1):
        for sz in (-1, 1): g.beam(w, (sx, 0, sz * 0.3), (sx, 1.0, 0), 0.05, 0.05)
    g.cc(w, 0, 0.85, 0.06, 2.4, 0.22, 0.03, 0.005); n, a = art.sign('POLICE  ·  DANGER', '#1a2a5a', '#d8d4c8', 'cond', border=False, wear=0.5); g.panel(art.M(n), 0, 0.85, 0.078, min(2.2, 0.18 * a), 0.18)


@piece()
def boom(g):
    """Checkpoint barrier pole."""
    g.cb(wood('#5a5040'), -2.6, 0, 0, 0.2, 1.2, 0.2, 0.01); g.cb(wood('#5a5040'), 2.6, 0, 0, 0.12, 1.0, 0.12, 0.01)
    for i in range(12): g.rod(paint('#a02820' if i % 2 else '#d8d4c8', 0.6), (-3.2 + i * 0.5, 1.05, 0.14), (-2.7 + i * 0.5, 1.05, 0.14), 0.05, 8)
    g.cb(Mat('concrete', '#707070'), -3.2, 0.85, 0.14, 0.4, 0.4, 0.3, 0.02)


@piece()
def sentrybox(g):
    w = Mat('pplanks', '#6a6a58'); g.cb(w, 0, 0, -0.55, 1.2, 2.3, 0.06, 0.005)
    for x in (-0.57, 0.57): g.cb(w, x, 0, 0, 0.06, 2.3, 1.16, 0.005)
    g.ext(w, [(-0.75, 2.3), (0.75, 2.3), (0, 2.75)], 1.4, z0=-0.7, bev=0.01); g.cb(w, 0, 2.0, 0.55, 1.2, 0.3, 0.06, 0.005); g.cb(w, 0, 0, 0, 1.2, 0.08, 1.16, 0.005)


@piece()
def hedgehog(g):
    m = Mat('rust3')
    with g.at(0, 0.75, 0, rx=0.6, rz=0.6):
        for R_ in (np.eye(4), Rx(PI / 2), Ry(PI / 2)):
            with g.at(m=R_): g.cc(m, 0, 0, 0, 0.12, 0.02, 2.0, 0); g.cc(m, 0.05, 0.05, 0, 0.02, 0.12, 2.0, 0)


def _rubble(g, seed, r=2.0, h=1.0, n=60, mats=('rubble',)):
    R = random.Random(seed)
    u, v = np.meshgrid(np.linspace(0, TAU, 25), np.linspace(0, 1, 9)); rr = v * r
    X, Z = np.cos(u) * rr, np.sin(u) * rr * 0.8; nz_ = fbm(np.stack([X * 0.8, Z * 0.8, X * 0 + seed], -1), 3, seed)
    Y = h * (1 - v) ** 1.3 * (0.6 + 0.8 * nz_) - 0.05; Y[:, -1] = Y[:, 0]
    g.add(Mat(mats[0]), grid(np.stack([X, Y, Z], -1), np.stack([X, Z], -1), flip=True))
    bits = [Mat('rbrick'), Mat('stock'), Mat('rubble'), Mat('brokenplaster')]; b = rbox(0.22, 0.07, 0.11, 0, skip='y')
    for _ in range(n):
        a, t = R.uniform(0, TAU), R.uniform(0.1, 1.15); y = h * max(0, 1 - t) ** 1.3 * 0.95
        k = R.choice([1, 1, 1, 1.6, 2.5]); g.add(R.choice(bits) if k < 2 else Mat('rubble'), b, xf(math.cos(a) * t * r, y, math.sin(a) * t * r * 0.8, R.uniform(0, 6), R.uniform(-0.6, 0.6), R.uniform(-0.6, 0.6), k))
    for _ in range(max(2, n // 15)):
        a = R.uniform(0, TAU); p = A((math.cos(a) * r * 0.3, h * 0.6, math.sin(a) * r * 0.3)); q = p + A((math.cos(a + 1) * r, R.uniform(-0.6, 0.5) * h, math.sin(a + 1) * r * 0.7)); q[1] = max(q[1], 0.05)
        g.beam(wood(R.choice(['#5a4632', '#2a2420', '#6a5a48'])), p, q, 0.08, 0.18)
family('rubble1', _rubble, 1, cell=0.4); family('rubble2', _rubble, 2, 3.5, 1.8, 90, cell=0.5); family('rubble3', _rubble, 3, 1.0, 0.4, 30); family('rubble4', _rubble, 4, 2.5, 1.2, 60, ('brickgravel',), cell=0.4)


@piece()
def handcart(g):
    w = Mat('planks', '#a08868'); g.cb(w, 0, 0.6, 0, 1.1, 0.05, 1.8, 0.005)
    for sx in (-0.55, 0.55):
        g.cb(w, sx, 0.65, 0, 0.04, 0.3, 1.8, 0.005); g.beam(wood('#6a5038'), (sx * 0.9, 0.6, 0.8), (sx * 0.8, 0.75, 2.0), 0.05, 0.05)
        with g.at(sx * 1.15, 0.45, 0, rz=PI / 2):
            g.torus(CAST(), 0, 0, 0, 0.44, 0.025, 24, 5)
            for i in range(10): a = i * TAU / 10; g.rod(wood('#6a5038'), (0, 0, 0), (math.cos(a) * 0.43, 0, math.sin(a) * 0.43), 0.015, 4)
    for sz in (-0.9, 0.9): g.cb(w, 0, 0.65, sz, 1.1, 0.3, 0.04, 0.005)
    g.cb(w, 0, 0, -0.7, 0.05, 0.6, 0.05, 0)


@piece()
def chimney(g):
    """Chimney stack with pots."""
    b = Mat('stock', '#b0a090'); g.cb(b, 0, 0, 0, 2.2, 2.0, 0.7, 0.01); g.cb(b, 0, 1.8, 0, 2.35, 0.12, 0.85, 0.01); g.cb(Mat('concrete', '#807868'), 0, 2.0, 0, 2.3, 0.1, 0.8, 0.02)
    for i in range(4): g.lathe(Mat('plain', '#8a4a30', 0.8) if i % 2 else Mat('plain', '#a08058', 0.8), -0.75 + i * 0.5, 2.1, 0, [(0.14, 0), (0.11, 0.4 + 0.1 * (i % 2)), (0.14, 0.45 + 0.1 * (i % 2)), (0.13, 0.55 + 0.1 * (i % 2)), (0.1, 0.55 + 0.1 * (i % 2)), (0.09, 0.3)], 12)


@piece(ground=False)
def barrage(g):
    """Barrage balloon, 19 m long."""
    m = cloth('#8a8c88', 'canvascloth'); pr = [(3.2 * math.sin(t * PI) ** 0.7 * (1.15 - 0.4 * t), -9 + 18 * t) for t in np.linspace(0, 1, 15)]
    g.add(m, lathe(pr, 16, angle=80), Rx(PI / 2))
    for a in (PI / 2, PI / 2 + 2.1, PI / 2 - 2.1):
        with g.at(rz=a + PI): g.add(m, superellipsoid(0.8, 5, 6, 0.8, 0.8, 10, 8), T(0, 3.2, -6))


@piece(lit='p')
def crane(g):
    """Distant dockside crane."""
    m = Mat('plain', '#2a2a2c', 0.8)
    for sx in (-3, 3):
        for sz in (-3, 3): g.beam(m, (sx, 0, sz), (sx * 0.6, 14, sz * 0.6), 0.6, bev=0)
    g.cb(m, 0, 14, 0, 5, 5, 6, 0); g.beam(m, (0, 17, 2), (0, 34, 26), 1.0, 1.4, bev=0); g.beam(m, (0, 19, 0), (0, 26, -1), 0.8, bev=0); g.beam(m, (0, 26, -1), (0, 34, 26), 0.2, bev=0); g.beam(m, (0, 34, 26), (0, 18, 26), 0.15, bev=0)


def _parasol(g, c):
    g.cyl(PINE(), 0, 0, 0, 0.022, 2.5, 8); g.cyl(CAST(), 0, 0, 0, 0.22, 0.05, 12)
    for i in range(8):
        a0, a1 = i * TAU / 8, (i + 1) * TAU / 8; m = cloth(c if i % 2 else '#e8e0cc', 'canvascloth')
        g.add(m, lathe([(1.35, 1.9), (1.35, 2.05), (1.0, 2.2), (0.5, 2.4), (0, 2.52)], 2, a0, a1))
        g.rod(PINE(), (0, 1.9, 0), (math.sin(a0) * 0.9, 2.22, math.cos(a0) * 0.9), 0.008, 4)
for i, c in enumerate(['#a83a2a', '#2a5a8a', '#c8902a', '#3a7a5a']): family(f'parasol{i}', _parasol, c)


def _deck(g, c):
    from lib_hero import deckchair
    n0 = len(g.parts); deckchair(g)
    for p in g.parts[n0:]:
        if p.mat.tex == 'stripe': p.mat = cloth(c, 'stripes')
for i, c in enumerate(['#b04a3a', '#3a6a9a', '#4a8a5a', '#d0a040']): family(f'deck{i}', _deck, c)


@piece()
def tub(g):
    """Half-barrel planter."""
    g.lathe(Mat('bplanks', '#a08060'), 0, 0, 0, [(0.36, 0), (0.42, 0.3), (0.44, 0.55), (0.41, 0.55), (0.4, 0.48)], 20)
    for y, r in ((0.12, 0.385), (0.42, 0.43)): g.torus(CAST(), 0, y, 0, r, 0.012, 20, 4)
    g.add(Mat('soil'), disc(0.41, 16), T(0, 0.49, 0))


# ------------------------------------------------------------------ plants
def _bananaleaf(seed, dry=0.0):
    def b():
        w, h = 256, 768; R = random.Random(seed); y, x = np.mgrid[0:h, 0:w].astype(np.float32); u = (x / w - 0.5) * 2; v = 1 - y / h
        half = np.maximum(np.sin(np.clip((v - 0.06) / 0.94, 0, 1) * PI), 0) ** 0.55 * 0.95; o = (np.abs(u) < half).astype(np.float32)
        vein = (v * 90 - np.abs(u) * 9); vn = 0.5 + 0.5 * np.sin(vein * TAU / 2)
        for _ in range(int(10 + dry * 20)):  # tears along the veins
            side = R.choice([-1, 1]); v0 = R.uniform(0.15, 0.9); depth = R.uniform(0.2, 0.8); line = v - np.abs(u) * 0.1
            o[(np.sign(u) == side) & (np.abs(line - v0) < 0.002 + 0.006 * np.abs(u)) & (np.abs(u) > 1 - depth)] = 0
        n = art.nz(w, h, 6, seed, 4); rib = sstep(0.05, 0.015, np.abs(u))
        c = mix(col('#2c4a1a'), col('#4e6a26'), n * 0.9 + vn * 0.08); c = c * (0.94 + 0.08 * vn[..., None])
        edge = sstep(0.75, 1.0, np.abs(u) / np.maximum(half, 0.05) + (n - 0.5) * 0.5 + dry * 0.8); c = mix(c, col('#8a6a30') * (0.7 + 0.5 * n[..., None]), edge * (0.5 + dry * 0.5))
        c = mix(c, col('#8a9a60'), rib * 0.8); o = np.maximum(o, (np.abs(u) < 0.04) & (v < 0.5)).astype(np.float32)
        return dict(c=c.astype(np.float32), o=o, n=art.nrm(vn * 0.15 + rib * 2, 3), r=0.45)
    return b
art.CAT['bananaleaf'] = (_bananaleaf(1), 1 / 3); art.CAT['bananaleaf2'] = (_bananaleaf(2, 0.1), 1 / 3); art.CAT['bananadry'] = (_bananaleaf(3, 0.8), 1 / 3)


def banana(g, p, d, L=0.18, r=0.02, m=None):
    d = norm(d); p = A(p); up = A((0, 1, 0)); pts = [p + d * L * t + up * L * 0.5 * t * t for t in np.linspace(0, 1, 5)]
    g.tube(m or Mat('ceramic', '#c8a030', 0.45), pts, [r * 0.4, r, r * 1.05, r * 0.85, r * 0.3], 5, caps=False)


def bunch(g, c, k=1.0, ripe='#c09a2c', seed=0):
    """A hanging hand of bananas centred on c."""
    R = random.Random(seed); c = A(c); m = Mat('ceramic', ripe, 0.45); st = Mat('paint', '#5a6a2a', 0.6)
    g.rod(st, c + (0, 0.3 * k, 0), c - (0, 0.3 * k, 0), 0.018 * k, 6)
    for j in range(3):
        y = 0.12 - j * 0.11
        for i in range(6):
            a = i * TAU / 6 + j * 0.4; d = A((math.cos(a), -0.2, math.sin(a))); banana(g, c + A((0, y * k, 0)) + d * 0.02, d, 0.17 * k * R.uniform(0.9, 1.1), 0.021 * k, m)
    g.ball(Mat('plain', '#5a1a30', 0.5), c[0], c[1] - 0.36 * k, c[2], 0.05 * k, 8, sy=1.5)


@piece(ground=False)
def bunch1(g): bunch(g, (0, 0, 0), 1.2)
@piece(ground=False)
def bunch2(g): bunch(g, (0, 0, 0), 1.1, '#9aa838', 3)


def _bananaplant(g, seed, h=1.7, n=13, L=1.6):
    R = random.Random(seed); st = Mat('bark2', '#8a9a60')
    top = A((R.uniform(-0.1, 0.1), h, R.uniform(-0.1, 0.1))); limb(g, st, [(0, 0, 0), (top[0] * 0.4, h * 0.5, top[2] * 0.4), top], 0.11, 0.06, 10, 4)
    g.cyl(Mat('bark', '#a09070'), 0, 0, 0, 0.15, 0.6, 10, r2=0.1, caps='')
    for i in range(n):
        a = i * 2.4 + R.uniform(-0.3, 0.3); d = A((math.cos(a), 0, math.sin(a))); sd = A((-d[2], 0, d[0])); age = i / n
        l = L * R.uniform(0.8, 1.15); rise = 1.5 - age * 1.1; droop = 0.8 + age * 0.8
        t = np.linspace(0, 1, 9)[:, None]; s = np.linspace(-1, 1, 5)[None, :]
        c = top - (0, age * 0.25, 0) + d * (t * l * (0.55 + 0.35 * age)) + A((0, 1, 0)) * (l * (rise * t * 0.8 - droop * t * t * 0.7))
        P = c[:, None] + sd * (s[..., None] * l * 0.2) - A((0, 1, 0)) * (np.abs(s)[..., None] ** 1.5 * l * 0.06) + A((0, 1, 0)) * (np.sin(t * 14 + i)[..., None] * np.abs(s)[..., None] * 0.015)
        m = grid(P, np.stack(np.broadcast_arrays(s * 0.5 + 0.5, t), -1))
        g.add(leafm('bananadry' if age > 0.85 else 'bananaleaf' if i % 2 else 'bananaleaf2'), m)
    g.mark('top', *top)
for i in range(3): family(f'banana{i}', _bananaplant, i + 1, 1.5 + i * 0.2, cell=0.4, nolod=1)


def _heather(seed, c0, c1, fl):
    def b():
        R = random.Random(seed); S = 512; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); A_, B_ = np.array(art.rgb8(c0)), np.array(art.rgb8(c1))
        for i in range(170):
            x = S * (0.5 + R.gauss(0, 0.17)); h = S * R.uniform(0.35, 0.9) * (1 - min(0.8, abs(x / S - 0.5) * 1.6)); ln = (x - S / 2) * 0.5 + R.uniform(-40, 40); sh = 0.55 + 0.5 * i / 170
            pts = [(x + ln * t * t, S - h * t) for t in np.linspace(0, 1, 7)]
            d.line(pts, fill=tuple(int(v * sh) for v in A_) + (255,), width=5)
            for j in range(2, 7):
                px, py = pts[j]; t = j / 6
                for _ in range(4):
                    ox, oy = R.gauss(0, 9), R.gauss(0, 9); cc = np.array(art.rgb8(R.choice(fl))) if t > 0.45 and R.random() < 0.75 else B_
                    r = R.uniform(3, 6); d.ellipse([px + ox - r, py + oy - r, px + ox + r, py + oy + r], fill=tuple(int(min(255, v * sh * R.uniform(0.8, 1.15))) for v in cc) + (255,))
        return art.foliage(art.arr(im).copy(), 0.8)
    from PIL import Image, ImageDraw
    return b
art.CAT['heatherc'] = (_heather(1, '#3a3020', '#4a5028', ['#8a5a90', '#a06aa0', '#7a4a80', '#b080b0']), 1)
art.CAT['heatherc2'] = (_heather(2, '#3a3020', '#50502a', ['#7a5088', '#9060a0', '#6a5a40']), 1)
art.CAT['gorsec'] = (_heather(3, '#2a3018', '#3a4a20', ['#e0b020', '#d0a018', '#4a5a28', '#3a4a20']), 1)
art.CAT['drygrass'] = (art.tuft(8, '#5a5030', '#b0a070', 110, 256, 3, lean=0.6, wide=0.4), 1)
art.CAT['juniper'] = (art.cluster('LeafSet019', 160, 0.2, 11, (0.7, 0.9, 0.85)), 1)
art.CAT['birchl'] = (art.cluster('LeafSet024', 200, 0.12, 12, (1.0, 1.05, 0.6)), 1)
family('heather1', _patch, 21, 'heatherc', 1.0, 12, 0.5, 1.5, 0.4, lit='p'); family('heather2', _patch, 22, 'heatherc2', 1.0, 12, 0.45, 1.5, 0.4, lit='p')
family('drypatch', _patch, 23, 'drygrass', 1.0, 10, 0.45, 1.6, 0.6, lit='p')
family('gorse', _bush, 5, 0.9, 'gorsec', 50); family('heathbush', _bush, 6, 0.5, 'heatherc', 24)


def _birch(g, seed, h=9.0):
    R = random.Random(seed); B = Mat('birch'); lean = A((R.uniform(-0.6, 0.6), 0, R.uniform(-0.6, 0.6)))
    P = limb(g, B, [(0, -0.2, 0), lean * 0.3 + (0, h * 0.35, 0), lean * 0.8 + (0.2, h * 0.7, 0), lean + (0, h, 0)], 0.16, 0.03, 8, 4); cs = Cards(R); C = lean + (0, h * 0.68, 0)
    for i in range(16):
        t = 0.35 + 0.6 * i / 16; s0 = P[int(t * (len(P) - 1))]; a = i * 2.4; L = h * 0.28 * (1.1 - t * 0.8) * R.uniform(0.8, 1.2); d = norm((math.cos(a), 0.7, math.sin(a)))
        e = s0 + d * L; Q = limb(g, Mat('plain', '#3a302a', 0.8), [s0, s0 + d * L * 0.6 + (0, 0.2, 0), e - (0, 0.3, 0)], 0.04, 0.01, 4, 2)
        for _ in range(16): cs.add(Q[R.randrange(1, len(Q))] + A((R.gauss(0, 0.4), R.gauss(-0.3, 0.4), R.gauss(0, 0.4))), R.uniform(0.8, 1.2), C, shade=R.uniform(0.7, 1.05))
    cs.done(g, leafm('birchl'))
family('birch1', _birch, 1, **NK); family('birch2', _birch, 2, 7.0, **NK); family('birch3', _birch, 3, 11.0, **NK)


def _juniper(g, seed, h=3.5):
    R = random.Random(seed); g.cyl(Mat('bark'), 0, 0, 0, 0.1, h * 0.8, 6, r2=0.03, caps=''); cs = Cards(R)
    for _ in range(110):
        t = R.random(); r = (0.75 * math.sin(min(1, t * 1.3 + 0.15) * PI * 0.95) + 0.1) * h / 3.5; a = R.uniform(0, TAU)
        p = A((math.cos(a) * r * R.uniform(0.6, 1), 0.2 + t * h, math.sin(a) * r * R.uniform(0.6, 1))); cs.add(p, 0.9, (0, p[1] - 0.3, 0), shade=0.6 + 0.4 * t)
    cs.done(g, leafm('juniper'))
family('juniper1', _juniper, 1, **NK); family('juniper2', _juniper, 2, 2.4, **NK)
family('lime', _tree, 31, 13.0, 0.42, 'leaves_a', 'bark', 800, 0.14, 0.3, **NK)
family('scotspine', _conifer, 7, 14.0, 0.2, 'needles', '#b0c0b0', **NK)
