# Further modelled pieces.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl

LK = 6.0
def L(g, p, c=3000, i=3, **k): g.point(p, c, i * LK, **k)
def lc(c): return tuple(float(v) for v in lin2srgb(kelvin(c))) if isinstance(c, (int, float)) else hexc(c)
def sideext(g, mat, prof, w, x=0.0, **k):
    """Extrude a side profile given in (z, y) across x, centred."""
    return g.ext(mat, [(-a, b) for a, b in prof], w, x=x - w / 2, axis='x', **k)
def slope(g, mat, a, b, w, off=0.004, uv=(0, 0, 1, 1), x=0.0):
    """A picture lying on the slope from a=(z,y) at the bottom to b=(z,y) at the top."""
    d = norm(A((b[0] - a[0], b[1] - a[1]))); n = A((d[1], -d[0])) * off
    g.add(mat, quad((x - w / 2, a[1] + n[1], a[0] + n[0]), (w, 0, 0), (0, b[1] - a[1], b[0] - a[0]), uv=uv))
def ring(g, mat, x, y, z, r0, r1, d, n=32, bev=0.01):
    g.ext(mat, circle(r1, n), d, x, y, z, holes=[circle(r0, n)], bev=bev)
def bolts(g, mat, x, y, z, r, n=8, s=0.015):
    for i in range(n): a = i * TAU / n; g.cyl(mat, x + math.cos(a) * r, y + math.sin(a) * r, z, s, s * 0.6, 6, axis='z', caps='t')
@piece()
def typewriter(g):
    k = enamel('#1e2420'); sideext(g, k, [(-0.18, 0), (0.18, 0), (0.18, 0.06), (0.0, 0.14), (-0.05, 0.2), (-0.18, 0.2)], 0.4, bev=0.01)
    slope(g, art.M('keys'), (0.17, 0.065), (0.01, 0.136), 0.32)
    g.cyl(rubber(), -0.24, 0.23, -0.1, 0.03, 0.48, 12, axis='x'); g.add(art.M('paper'), quad((-0.1, 0.25, -0.12), (0.2, 0, 0), (0, 0.18, -0.06), uv=(0, 0, 1, 1)))
@piece()
def dintable(g):
    """Clothed dining table."""
    c = cloth('#f0ece4'); u, v = np.meshgrid(np.linspace(0, TAU, 65), np.linspace(0, 1, 9))
    r = 0.72 + v * 0.12 + np.sin(u * 16) * 0.03 * v; y = 0.76 - v * 0.55
    m = grid(np.stack([np.sin(u) * r, y, np.cos(u) * r], -1), flip=True); g.add(c, m); g.add(c, disc(0.72, 32), T(0, 0.76, 0))
    g.cyl(iron(), 0, 0, 0, 0.05, 0.7, 8); g.cyl(iron(), 0, 0, 0, 0.35, 0.03, 16)
    for i in range(4):
        a = i * TAU / 4 + 0.4; x, z = math.sin(a) * 0.5, math.cos(a) * 0.5
        g.lathe(ceramic('#f4f2ec'), x, 0.76, z, [(0, 0.004), (0.08, 0.004), (0.13, 0.02), (0.08, 0.01), (0, 0.01)], 16)
        g.lathe(glass('#c0c8d0', 0.25), x * 0.7 + z * 0.3, 0.76, z * 0.7 - x * 0.3, [(0.035, 0), (0.004, 0.01), (0.004, 0.09), (0.035, 0.12), (0.04, 0.15), (0.032, 0.2)], 10)
    g.lathe(brass(), 0, 0.76, 0, [(0.06, 0), (0.015, 0.04), (0.012, 0.15)], 10); g.lathe(lampglow(lc(2200), 3), 0, 0.9, 0, [(0.1, 0), (0.06, 0.13)], 14)
    L(g, (0, 1.15, 0), 2300, 1.2, rad=0.08, rng=6)
@piece()
def parasol(g):
    g.cyl(wood('#8a6a48'), 0, 0, 0, 0.025, 2.5, 8); g.cyl(iron(), 0, 0, 0, 0.25, 0.06, 12)
    m = lathe([(1.4, 2.1), (0.7, 2.35), (0, 2.55)], 8, angle=20); g.add(cloth('#f0ece0'), m); g.add(cloth('#f0ece0'), m.flip())
@piece()
def lounger(g):
    w = wood('#a07850'); c = cloth('#f0ece4')
    g.cb(w, 0, 0.25, 0, 0.7, 0.06, 1.9, 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(w, sx * 0.3, 0, sz * 0.85, 0.05, 0.25, 0.05, 0.005)
    g.add(c, cushion(0.64, 0.08, 1.25, 0.2), T(0, 0.31, 0.3))
    with g.at(0, 0.33, -0.33, rx=0.7): g.add(c, cushion(0.64, 0.08, 0.7, 0.2), T(0, 0, -0.35)); g.cb(w, 0, -0.04, -0.35, 0.7, 0.04, 0.7, 0.005)
    g.mark('seat', 0, 0.4, 0)
@piece()
def deckchair(g):
    """Folding canvas chair."""
    w = wood('#a07850')
    for sx in (-0.28, 0.28):
        g.beam(w, (sx, 0, 0.4), (sx, 0.95, -0.4), 0.03, 0.04); g.beam(w, (sx * 1.1, 0, -0.4), (sx * 1.1, 0.45, 0.35), 0.03, 0.04)
    u, v = np.meshgrid(np.linspace(-0.26, 0.26, 5), np.linspace(0, 1, 10))
    P = np.stack([u, 0.45 + v * 0.5 - np.sin(v * PI) * 0.3, 0.35 - v * 0.75], -1); m = grid(P); c = cloth('#e8e0d0', 'stripe'); g.add(c, m); g.add(c, m.flip())
    g.mark('seat', 0, 0.42, 0)

def scanmesh(src, tris=8000):
    import kit
    q = kit.load_scan('tmp', src, tris, 256); return Mesh(q.P, q.N, q.UV, q.I)
@piece()
def fireplace(g):
    st = Mat('ashlar', '#c0b8b0'); g.box(st, -1.1, 0, -0.3, -0.6, 1.3, 0.3, 0.02); g.box(st, 0.6, 0, -0.3, 1.1, 1.3, 0.3, 0.02); g.box(st, -1.1, 1.0, -0.3, 1.1, 1.3, 0.3, 0.02)
    g.box(Mat('dwood'), -1.25, 1.3, -0.3, 1.25, 1.4, 0.4, 0.02); g.box(paint('#151210', 0.9), -0.6, 0, -0.3, 0.6, 1.0, -0.2, 0); g.box(st, -1.2, 0, 0.3, 1.2, 0.06, 0.7, 0.01)
    for i in range(3): g.rod(Mat('bark'), (-0.35, 0.1 + i * 0.05, 0.1 - i * 0.1), (0.35, 0.12, 0.0 + i * 0.05 - 0.1), 0.06, 8)
    g.box(glow('#ff5010', 4), -0.35, 0.0, -0.15, 0.35, 0.05, 0.15, 0)
@piece(ground=False)
def gull(g):
    w = paint('#e8e8e8', 0.8); g.ball(w, 0, 0, 0, 0.08, 8, sc=(1, 1, 3))
    for sx in (-1, 1):
        P = np.array([[[0, 0, 0.1], [sx * 0.3, 0.1, 0.12], [sx * 0.7, 0.02, -0.05]], [[0, 0, -0.1], [sx * 0.3, 0.1, -0.1], [sx * 0.7, 0.02, -0.1]]])
        m = grid(P); g.add(w, m); g.add(w, m.flip())
