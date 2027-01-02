# Set-building helpers for the orbital and Freeside places.
import math, random
import numpy as np
from tk import *
from tk import api, LK, lc
import orbitart as oa
import orbitgeo as og
from orbitgeo import face, leds, screen, strip, loom, droop, hose, valve, soft, fit_uv, fit_top, hanging, bolts4, text, wire, tape, tinted, WIRE

UNITS = [f'ob_unit{i}' for i in range(8)]
BAGS = [f'ob_bag{i}' for i in range(5)]

def hullpt(a, z, r, cy=1.3): return (math.cos(a) * r, cy + math.sin(a) * r, z)
def skin(s, mat, r, a0, a1, z0, z1, cy=1.3, n=None, lit='lm'):
    """A curved plate on the inside of the drum; a=0 is +x, pi/2 the top."""
    n = n or max(2, int(abs(a1 - a0) * r / 0.15))
    A_, Z_ = np.meshgrid(np.linspace(a0, a1, n + 1), [z0, z1])
    P = np.stack([np.cos(A_) * r, cy + np.sin(A_) * r, Z_], -1)
    s.add(mat, grid(P, np.stack([Z_, A_ * r], -1), flip=True), lit=lit)

def worklight(s, x, y, z=0.0, c=2800, i=2.0, rz=0.0, **k):
    s.put('ob_lamp', x, y, z, 0, rz=rz, tint=None if isinstance(c, (int, float)) else c)
    if i: s.lamp(x, y, z + 0.3, c, i, rad=0.1, **k)

def fillwall(s, x0, x1, y0, y1, names, z=0.0, gap=0.06, skip=0.1, lod=0, jit=0.04):
    """Pack wall-mounted pieces into a rectangle of the current wall."""
    R = s.R; y = y0
    while y < y1 - 0.2:
        x = x0 + R.uniform(0, gap * 2); rowh = 0
        while x < x1 - 0.25:
            n = R.choice(names); pc = kit.get(n); w = pc.hi[0] - pc.lo[0]; h = min(pc.hi[1] - pc.lo[1], pc.hi[1] * 2 if n.startswith('ob_unit') else 9)
            if x + w > x1 or y + h > y1 + 0.05:
                if x + w > x1: break
                x += 0.3; continue
            if R.random() > skip: s.put(n, x + w / 2, y + h / 2, z, 0, rz=R.uniform(-jit, jit), lod=lod)
            x += w + R.uniform(gap * 0.3, gap * 2); rowh = max(rowh, h)
        y += (rowh or 0.3) + gap

def cloth_hang(s, mat, x, y, z, w, h, seed=0, **k):
    """Two-sided hanging cloth with its top edge at y."""
    two(s, mat, hanging(w, h, seed, **k), T(x, y - h, z))

def bunting(s, a, b, n=14, sag=0.5, cols=og.RASTA, size=0.3):
    P = catenary(a, b, sag, n); s.tube(wire('#2a2420'), P, 0.008, 3, caps=False)
    ms = {c: [] for c in cols}
    for i in range(n):
        p, q = P[i], P[i + 1]; m = (p + q) / 2 - (0, size, 0); p2, q2 = p + (q - p) * 0.1, p + (q - p) * 0.9
        V = np.array([p2, q2, m]); N = np.tile(norm(np.cross(q2 - p2, m - p2)), (3, 1))
        ms[cols[i % len(cols)]].append(Mesh(V, N, np.array([[0, 1], [1, 1], [0.5, 0]]), [[0, 1, 2]]))
    for c, l in ms.items(): s.add(Mat('plain', c, 0.9, mode='cut'), join(l))

def mat_on_floor(s, name, x, z, w, d, ry=0.0, y=0.0, c='#b0a898'):
    with s.at(x, y, z, ry):
        u, v = np.meshgrid(np.linspace(-0.5, 0.5, 9), np.linspace(-0.5, 0.5, 9))
        h = 0.012 + 0.012 * fbm(np.stack([u * 5 + x, v * 5 + z, u * 0], -1), 2, 3)
        m = grid(np.stack([u * w, h, -v * d], -1), np.stack([u + 0.5, v + 0.5], -1)); s.add(oa.M(name, c, mode='cloth'), m, lit='vl')
