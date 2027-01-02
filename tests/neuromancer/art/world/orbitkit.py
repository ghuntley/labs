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


# ------------------------------------------------------------------ outdoors
def spindle(s, night=False, i=None, sun=(0.25, 1, 0.3), si=4.0, k=1.0, haze=0.6, sc='#fff0dc'):
    import orbitflora
    land = orbitflora.skyland()
    if night:
        s.skyfx('spindle', top='#04060e', hor='#141a30', sun='#8090ff', k=1, p=[1, 1, 0, 0], land=land)
        s.hdri('overcast', i or 0.15, show=False, tint='#8090d0')
    else:
        s.skyfx('spindle', top='#3a70b8', hor='#b4cce0', sun='#fff0d8', k=k, p=[0, haze, 0, 0], land=land)
        s.hdri('clear', i or 1.0, show=False, sun=False)
        if si: s.sun(sun, sc, si)

def ground(s, mat, x0, z0, x1, z1, holes=(), step=1.0, col=None, y=0.0, f=None):
    """Subdivided ground with rectangular holes and per-vertex colour."""
    def cuts(a, b, extra):
        v = sorted(set([a, b] + [e for e in extra if a < e < b])); out = [v[0]]
        for p, q in zip(v[:-1], v[1:]): n = max(1, round((q - p) / step)); out += list(np.linspace(p, q, n + 1)[1:])
        return np.array(out)
    xs = cuts(x0, x1, [h[i] for h in holes for i in (0, 2)]); zs = cuts(z0, z1, [h[i] for h in holes for i in (1, 3)])[::-1]
    X, Z = np.meshgrid(xs, zs); Y = (f(X, Z) if f else 0 * X) + y
    m = grid(np.stack([X, Y, Z], -1), np.stack([X, -Z], -1))
    c = m.P[m.I].mean(1); keep = np.ones(len(c), bool)
    for h in holes: keep &= ~((c[:, 0] > h[0]) & (c[:, 0] < h[2]) & (c[:, 2] > h[1]) & (c[:, 2] < h[3]))
    m.I = m.I[keep]
    if col is not None: m.C = np.asarray(col(m.P[:, 0], m.P[:, 2]))
    s.add(mat, m, lit='lm'); return m

def sward(s, x0, z0, x1, z1, step, pick, jit=0.45, sc=(0.9, 1.3), lod=1, f=None):
    """Even cover on a jittered grid. pick(x, z) -> piece name, (name, scale) or None."""
    R = s.R; n = 0
    for x in np.arange(x0 + step / 2, x1, step):
        for z in np.arange(z0 + step / 2, z1, step):
            px, pz = x + R.uniform(-jit, jit) * step, z + R.uniform(-jit, jit) * step; k = pick(px, pz)
            if not k: continue
            nm, q = k if isinstance(k, tuple) else (k, 1.0)
            s.put(nm, px, float(f(px, pz)) if f else 0.0, pz, R.uniform(0, 6.28), q * R.uniform(*sc), lod=lod if n % 2 else 2, nocast=True, lit='p'); n += 1
    return n

def fpatch(s, name, x, z, w, a=1.0, c='#ffffff', y=0.0, mode='decal'):
    m = oa.dec(name, a, c) if mode == 'decal' else oa.M(name, c, mode=mode)
    s.add(m, quad((-w / 2, 0, w / 2), (w, 0, 0), (0, 0, -w), uv=(0, 0, 1, 1)), xf(x, y + 0.012, z, s.R.uniform(0, 6.28)))

def flagstone(s, mat, x, z, r, sq=0.8, h=0.04, n=9, ry=None):
    R = s.R; a = np.linspace(0, TAU, n, endpoint=False) + R.uniform(0, 1); rr = r * np.array([R.uniform(0.75, 1.15) for _ in a]); a = a + np.array([R.uniform(-0.2, 0.2) for _ in a])
    p = fillet(np.c_[np.cos(a) * rr, np.sin(a) * rr * sq], r * 0.12, 1)
    with s.at(x, 0, z, R.uniform(-0.4, 0.4) if ry is None else ry): s.slab(mat, p, h + 0.05, -0.05, bev=0.015, caps='t')

def rect_d(x, z, r):
    """Distance outside rectangle r (negative inside)."""
    dx = np.maximum(r[0] - x, x - r[2]); dz = np.maximum(r[1] - z, z - r[3])
    return np.where((dx > 0) & (dz > 0), np.hypot(np.maximum(dx, 0), np.maximum(dz, 0)), np.maximum(dx, dz))
