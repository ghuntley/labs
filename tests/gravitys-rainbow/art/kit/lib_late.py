# Further modelled pieces and rocks.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl
from lib_hero import LK, L, lc, sideext, slope, ring, bolts, scanmesh
from lib_props import _books, _chair, _rtable


def hullsec(secs, n=16, e=0.5):
    """Rings for a lofted hull from [(z, half width, y0, y1)]."""
    out = []
    for z, w, y0, y1 in secs:
        a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
        f = lambda v: np.sign(v) * np.abs(v) ** e
        out.append(np.c_[f(c) * w, (y0 + y1) / 2 + f(s) * (y1 - y0) / 2, np.full(n, z)])
    return out


@piece(cell=0.4)
def fourposter(g):
    """Canopied bed, head toward -z."""
    w = Mat('dwood'); v = cloth('#5a1018', 'velvet'); W, Ln = 2.1, 2.6
    g.cb(w, 0, 0.15, 0, W, 0.3, Ln, 0.02); g.add(cloth('#c8bca8'), rbox(W - 0.1, 0.25, Ln - 0.1, 0.06, 2), T(0, 0.55, 0))
    g.cb(w, 0, 0.4, -Ln / 2, W, 1.5, 0.1, 0.02); g.cb(Mat('tufted', '#5a1018'), 0, 0.8, -Ln / 2 + 0.06, W - 0.4, 0.9, 0.05, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.lathe(w, sx * W / 2, 0, sz * Ln / 2, [(0.09, 0), (0.09, 0.6), (0.06, 0.7), (0.1, 0.9), (0.05, 1.3), (0.05, 3.0), (0.08, 3.1), (0.08, 3.3), (0.03, 3.4), (0.06, 3.5), (0, 3.6)], 12)
            d = drape(0.6, 2.9, 5, 0.05, seed=sx * 3 + sz); M_ = xf(sx * (W / 2 - 0.25), 0.05, sz * Ln / 2); g.add(v, d, M_); g.add(v, d.flip(), M_)
        g.cb(v, sx * W / 2, 2.9, 0, 0.05, 0.4, Ln, 0.01); g.cb(v, 0, 2.9, sx * Ln / 2, W, 0.4, 0.05, 0.01); g.cb(gold(), 0, 2.9, sx * (Ln / 2 + 0.03), W, 0.04, 0.01, 0)
        g.add(cloth('#c8bca8'), pillow(0.8, 0.45, 0.18), xf(sx * 0.5, 0.76, -0.95, rx=0.2))
    g.cb(v, 0, 3.25, 0, W, 0.04, Ln, 0)
    c = bl.cloth(W + 0.8, 2.2, (0, 0.8, 0.45), [rbox(W, 0.68, Ln, 0.05).xf(T(0, 0.34, 0))], n=36, frames=45, jitter=0.12, seed=6)
    m = cloth('#7a5a30', 'damask'); g.add(m, c); g.add(m, c.flip())


@piece()
def woodstove(g):
    """Rusted iron stove with an open firebox toward +z."""
    r = Mat('rust2', '#a09088', sc=0.5); k = iron('#2a2420')
    g.cb(r, 0, 0.2, 0, 0.9, 0.08, 0.6, 0.01); g.cb(r, 0, 0.85, 0, 1.0, 0.08, 0.7, 0.015); g.cb(r, 0, 0.28, -0.27, 0.9, 0.57, 0.06, 0.01)
    for sx in (-1, 1):
        g.cb(r, sx * 0.42, 0.28, 0, 0.06, 0.57, 0.6, 0.01)
        for sz in (-1, 1): g.cyl(k, sx * 0.38, 0, sz * 0.24, 0.04, 0.2, 8)
    g.cb(r, 0, 0.72, 0.27, 0.9, 0.13, 0.06, 0.01)
    with g.at(-0.4, 0.3, 0.32, -1.9): g.cb(r, 0.38, 0, 0, 0.76, 0.42, 0.04, 0.01)
    g.cyl(k, 0, 0.93, -0.1, 0.1, 2.0, 12, caps=''); g.cyl(k, 0, 1.4, -0.1, 0.115, 0.06, 12)
    g.cb(glow('#ff5010', 5, z=1.0), 0, 0.28, 0, 0.7, 0.04, 0.4, 0)
    for i in range(4): g.rod(Mat('bark', '#807870'), (-0.3, 0.34 + (i % 2) * 0.06, -0.12 + i * 0.08), (0.3, 0.36, 0.1 - i * 0.07), 0.04, 6)


@piece()
def driftpile(g):
    R = random.Random(5); m = Mat('bark2', '#a8a49c')
    for j in range(4):
        for i in range(5 - j):
            z = (i - (4 - j) / 2) * 0.13; y = 0.06 + j * 0.11; o = R.uniform(-0.15, 0.15)
            g.tube(m, [(-0.6 + o, y, z), (o, y + 0.02, z + R.uniform(-0.03, 0.03)), (0.6 + o, y, z)], R.uniform(0.045, 0.065), 7, r2=0.04)


@piece()
def libladder(g):
    w = Mat('dwood')
    for sx in (-0.22, 0.22): g.beam(w, (sx, 0, 0.9), (sx, 3.0, 0), 0.04, 0.07)
    for i in range(1, 10): t = i / 10; g.cb(w, 0, t * 3.0, 0.9 * (1 - t), 0.44, 0.03, 0.1, 0.005)


family('cafechair', _chair, wood('#b08a60'), iron('#202020'), 'bent')
family('giltchair', _chair, cloth('#7a1a24', 'velvet'), gold('#b08a40', 0.35))
family('irontable', _rtable, 0.75, 0.75, paint('#e8e8e0', 0.4), paint('#e8e8e0', 0.4))


@piece()
def breakfast(g):
    """Breakfast laid for four on a 0.75 m round table."""
    from lib_props import plate, cup, teapot
    for i in range(4):
        a = i * PI / 2; x, z = math.sin(a) * 0.5, math.cos(a) * 0.5
        with g.at(x, 0, z): plate(g); g.ball(Mat('plain', '#c88840', 0.6), 0, 0.03, 0, 0.04, 8, sc=(1.4, 0.7, 0.8))
        with g.at(x * 0.9 - z * 0.45, 0, z * 0.9 + x * 0.45): cup(g)
        g.cyl(glass('#ffc080', 0.3), x * 0.75 + z * 0.4, 0, z * 0.75 - x * 0.4, 0.03, 0.13, 10); g.cyl(Mat('plain', '#f09020', 0.3), x * 0.75 + z * 0.4, 0.005, z * 0.75 - x * 0.4, 0.026, 0.09, 10)
    with g.at(0.1, 0, 0.05): teapot(g)
    g.lathe(ceramic('#e0e8f0'), -0.15, 0, -0.1, [(0, 0), (0.04, 0), (0.05, 0.1), (0.03, 0.16)], 10)
    for i in range(5): g.ball(Mat('plain', ['#e04060', '#f0d040', '#f0f0f0'][i % 3], 0.7), -0.15 + math.cos(i * 1.3) * 0.04, 0.22 + (i % 2) * 0.03, -0.1 + math.sin(i * 1.3) * 0.04, 0.03, 6)


def crag(seed=0, n=24, m=14, amp=0.3, f=1.2):
    """A unit rock with fractured faces."""
    g = sphere(1, n, m); idx, inv = weld(g.P, 1e-4); P = g.P[idx]
    R = np.random.default_rng(seed); d = np.ones(len(P))
    for _ in range(9):
        nn = norm(R.normal(size=3)); k = P @ nn; cut = R.uniform(0.6, 0.85); d = np.minimum(d, np.where(k > 0.05, cut / np.maximum(k, 0.05), 9))
    d = d * (1 + (fbm(P * f * 1.5 + seed, 4, seed) - 0.5) * 2 * amp)
    return soup(P * d[:, None], inv[g.I], 55)
def _crag(g, seed, c='#909090', tex='rock'):
    m = crag(seed, 28, 18).xf(T(0, 0.35, 0) @ Sc(1, 0.8, 0.85)); g.add(Mat(tex, c), m)
family('crag', _crag, 1); family('crag2', _crag, 2); family('crag3', _crag, 7)


@piece()
def scaffold(g):
    m = steel('#8a8c90')
    for sx in (-1.2, 1.2):
        for sz in (-0.5, 0.5): g.rod(m, (sx, 0, sz), (sx, 4, sz), 0.025, 6)
        g.rod(m, (sx, 0.2, -0.5), (sx, 2, 0.5), 0.02, 6); g.rod(m, (sx, 2, 0.5), (sx, 3.8, -0.5), 0.02, 6)
    for y in (1.0, 2.0, 3.0, 4.0):
        for sz in (-0.5, 0.5): g.rod(m, (-1.2, y, sz), (1.2, y, sz), 0.02, 6)
    g.cb(Mat('planks'), 0, 2.0, 0, 2.4, 0.05, 1.0, 0); g.cb(Mat('planks'), 0, 3.0, 0, 2.4, 0.05, 1.0, 0)
    g.rod(m, (-1.2, 0.2, -0.5), (1.2, 2.0, -0.5), 0.02, 6)
