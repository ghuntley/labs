# Helpers for the restaurant, the cells, Haniwa and Rue Jules Verne.
import math, random
import numpy as np
from tk import *
from tk import api, LK, lc
import orbitart as oa, orbitart2
import orbitgeo as og
from orbitgeo import two, hanging, tinted
from art import sub

def swag(s, mat, x0, x1, y, drop, z=0.0, n=3, trim=None, seed=0):
    """A festoon of cloth gathered between two points."""
    u, v = np.meshgrid(np.linspace(0, 1, 11), np.linspace(0, 1, 7))
    b = np.sin(u * PI) ** 0.8
    yy = y - (1 - v) * (0.12 + drop * b); zz = z + np.sin(v * n * TAU) * 0.035 * b + 0.08 * b * (1 - v * 0.5)
    m = grid(np.stack([x0 + u * (x1 - x0), yy, zz], -1)); s.add(mat.but(mode='cut'), m)
    if trim is not None: s.tube(trim, np.c_[x0 + u[0] * (x1 - x0), yy[0], zz[0]], 0.02, 3, caps=False)

def tied(s, mat, x, h, w, side=1, z=0.1, tie=1.3, seed=0, cord=None, y=0.0):
    """A curtain drawn back and tied at one side."""
    m = hanging(w, h, seed, folds=5, depth=0.07, sag=0.0, nx=15, ny=9)
    P = m.P.copy(); t = np.clip(1 - np.abs(P[:, 1] - tie) / np.where(P[:, 1] > tie, h - tie, tie * 1.6), 0, 1) ** 1.6
    k = 1 - 0.72 * t; edge = side * w / 2; P[:, 0] = edge + (P[:, 0] - edge) * k; P[:, 2] *= 1 + 0.6 * t
    m.P = P; m = resmooth(m); s.add(mat.but(mode='cut'), m, T(x, y, z))
    if cord is not None: s.torus(cord, x + edge - side * w * 0.14, y + tie, z, w * 0.15, 0.02, 8, 3)

def railrun(s, pts, wood_, metal_, h=1.0, y=0.0, c='#c8a050', tex='ob_gilt'):
    """Rosewood handrail over gilt fretwork."""
    fret = oa.M(tex, c)
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = A((a[0], y, a[1])), A((b[0], y, b[1])); L = np.linalg.norm(b - a); n = max(1, round(L / 1.6)); d = (b - a) / n
        for i in range(n):
            s.add(fret, quad(a + d * i + (0, 0.1, 0), d, (0, h - 0.14, 0), uv=(0, 0, 1, 1)))
            p = a + d * i; s.cb(wood_, p[0], y, p[2], 0.07, h, 0.07, 0)
        s.beam(wood_, a + (0, h, 0), b + (0, h, 0), 0.12, 0.07, 0.015); s.beam(metal_, a + (0, 0.1, 0), b + (0, 0.1, 0), 0.04, 0.04, 0)
    s.cb(wood_, pts[-1][0], y, pts[-1][1], 0.07, h, 0.07, 0)

def deco_lamp(s, x, y, z, top, c=2600, i=4, r=0.5, e=3.0):
    """Stepped tiers of frosted glass on a brass stem."""
    g = gold('#c8a050', 0.3); gl = lampglow(lc(c), e)
    s.rod(g, (x, y + 0.3, z), (x, top, z), 0.015, 5, caps=False)
    for j, (k, o) in enumerate(((1.0, 0.15), (0.72, -0.05), (0.45, -0.23))):
        s.lathe(gl, x, y + o, z, [(r * k * 0.9, 0), (r * k, 0.2)], 8, angle=20); s.lathe(gl, x, y + o, z, [(r * k * 0.9, 0), (r * k, 0.2)], 8, inside=True)
        s.cyl(g, x, y + o + 0.2, z, r * k * 1.03, 0.03, 8, caps='')
    s.add(gl, disc(r * 0.4, 8).flip(), T(x, y - 0.23, z))
    if i: s.lamp(x, y - 0.4, z, c, i, rad=r * 0.5)

def festoon(s, a, b, n=10, sag=0.4, c=2400, i=0.8, e=8):
    """A cheap string of bulbs."""
    P = catenary(a, b, sag, n); s.tube(Mat('plain', '#101010', 0.8), P, 0.007, 3, caps=False)
    V = np.array([(1, 0, 0), (-1, 0, 0), (0, 1.2, 0), (0, -1.2, 0), (0, 0, 1), (0, 0, -1)]) * 0.035
    I = np.array([(0, 2, 4), (4, 2, 1), (1, 2, 5), (5, 2, 0), (4, 3, 0), (1, 3, 4), (5, 3, 1), (0, 3, 5)])
    s.add(lampglow(lc(c), e), join([Mesh(V + p - (0, 0.04, 0), norm(V), V[:, :2], I) for p in P[1:-1]]))
    if i: s.strip(P[1] - (0, 0.1, 0), P[-2] - (0, 0.1, 0), c, i * LK, key=False)

def lux(s, i, x, y, z, w, h=None, e=1.4):
    s.panel(oa.scr('ob_lux', e, x=i * 0.21), x, y, z, w, h or w, 0, sub(i, 2, 2, 0.01))

def ribbon(s, pts, w=0.24, twist=3.0, k=8):
    """Continuous printout following a path."""
    P = spline(pts, k); t, S, U = frames(P); tw = np.linspace(0, twist, len(P))
    W = S * np.cos(tw)[:, None] + U * np.sin(tw)[:, None]; G = np.stack([P - W * w / 2, P + W * w / 2], 1)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))] / (w * 2); ms = []
    # resample so that each piece spans one repeat
    n = max(1, int(L[-1])); q = np.linspace(0, n, n * 6 + 1); R_ = np.stack([np.stack([np.interp(q, L, G[:, j, c]) for c in range(3)], 1) for j in range(2)], 1)
    for i in range(n): ms.append(grid(R_[i * 6:i * 6 + 7], np.stack(np.meshgrid([0, 1], np.linspace(0, 1, 7)), -1)))
    s.add(paperm(), paper(join(ms)))

def pad(s, mat, x0, x1, y0, y1, d=0.05, z=0.0):
    """One upholstered wall pad."""
    e = np.array([0, 0.06, 0.2, 0.5, 0.8, 0.94, 1.0]); u, v = np.meshgrid(e, e)
    b = (np.sin(u * PI) ** 0.35) * (np.sin(v * PI) ** 0.35)
    P = np.stack([x0 + u * (x1 - x0), y0 + v * (y1 - y0), z + d * b], -1); s.add(mat, grid(P, P[..., :2]), lit='vl')

def padded_rail(s, a, b, mat, mount, out=(0, 0, 0.1), r=0.028):
    a, b, o = A(a), A(b), A(out); s.tube(mat, [a + o, b + o], r, 8)
    for p in (a, b): s.ball(mount, *(p + o), r * 1.05, 8)
    for t in (0.1, 0.9): p = a + (b - a) * t; s.rod(mount, p, p + o, 0.014, 6, caps=False)

def paper(m, k=0.6):
    """Paper lit softly from both sides."""
    m = m.copy(); m.N = norm(m.N * 0.5 + np.array([0.3, -0.5, 0.3])); return m
def paperm(): return oa.M('ob_print', '#e8e8e0', mode='leaf', z=0.0, e=0.35)
