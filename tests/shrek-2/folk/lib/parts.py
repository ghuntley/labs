"""Reusable character parts: ears, hair, hats, belts, buttons and other trimmings."""
import math
import numpy as np
from kit import *
from surf import *
from head import falloff


def trumpet_ear(base, d, L=0.11, r0=0.022, r1=0.014, r2=0.036, bend=(0, 0.01, 0), flat=0.85, n=14, seg=14, up=(0, 1, 0)):
    """Ogre ear: a stalk flaring into a hollow trumpet. Returns mesh with 'inner' and 't' attributes."""
    base, d = A(base), norm(d)
    t = np.linspace(0, 1, n)
    P = base - d * 0.02 + np.outer(t, d * (L + 0.02)) + np.outer(t ** 2, bend)
    rad = r0 + (r1 - r0) * sstep(0, 0.4, t) + (r2 - r1) * sstep(0.55, 1.0, t) ** 1.6
    T, B, N = frames_along(P, up)
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ring = lambda i, rr, off=0.0, c=None: (P[i] if c is None else c) + T[i] * off + np.outer(np.cos(ang) * rr, B[i]) + np.outer(np.sin(ang) * rr * flat, N[i])
    rows = [ring(i, rad[i]) for i in range(n)]; inner = [0.0] * n; tt = list(t)
    w = r2 * 0.16
    for off, rr, k in ((w * 0.8, r2 - w * 0.2, 0.1), (w * 0.9, r2 - w, 0.4), (0, r2 - w * 1.5, 0.7), (-L * 0.12, r2 * 0.5, 1), (-L * 0.25, r2 * 0.2, 1), (-L * 0.3, 0.001, 1)):
        rows.append(ring(n - 1, rr, off)); inner.append(k); tt.append(1.0)
    m = grid(np.array(rows), close_u=True)
    per = lambda x: np.concatenate([np.repeat(x, seg), x])
    m.a['inner'] = per(np.array(inner)); m.a['t'] = per(np.array(tt))
    return m


def human_ear(c, size=1.0, out=18, tilt=-10, point=0.0, n=10):
    """Left human ear centred at c, as a cupped shell. Returns mesh with 'inner'."""
    # outline in (back, up) of the ear, starting at the top of the root going around to the lobe
    ol = np.array([(0.0, 0.018), (-0.004, 0.028), (-0.016, 0.031), (-0.028, 0.022), (-0.031, 0.006), (-0.026, -0.012), (-0.018, -0.026), (-0.008, -0.031), (0.0, -0.024), (0.004, -0.005)])
    ol = ol * size; ol[2:5, 1] += point * size * np.array([0.01, 0.03, 0.012]); ol[3, 0] -= point * 0.012 * size
    O = spline(ol, 3, closed=True); ctr = A(-0.010, -0.002) * size
    rows = []; inner = []
    # (scale toward centre, depth out of head, inner flag)
    for s, dpt, k in ((0.55, -0.004, 0), (0.9, 0.004, 0), (1.0, 0.010, 0), (1.02, 0.0135, 0.1), (0.95, 0.0155, 0.2), (0.84, 0.0135, 0.5), (0.74, 0.009, 0.7), (0.55, 0.0085, 0.8), (0.36, 0.004, 1.0), (0.05, 0.002, 1.0)):
        q = ctr + (O - ctr) * s
        # depth grows toward the back of the ear so it stands off the skull
        lift = dpt * size * (0.35 + 0.65 * sstep(0.004 * size, -0.03 * size, q[:, 0])) 
        rows.append(np.stack([lift, q[:, 1], q[:, 0]], 1)); inner.append(k)
    G = np.array(rows); m = grid(G, close_u=True)
    seg = len(O); m.a['inner'] = np.concatenate([np.repeat(inner, seg), inner])
    # the bowl should face +x
    if (m.n[:, 0] * (m.a['inner'] > 0.6)).sum() < 0: m.flip()
    m.xform(rot=rotm(tilt, -out, 0)); m.move(c)
    return m


def soft_ear(c, size=1.0, out=20, tilt=-12, point=0.0):
    """Left human ear with helix, antihelix and lobe, rooted at c."""
    ol = np.array([(0.002, 0.012), (0.000, 0.024), (-0.010, 0.031), (-0.022, 0.029), (-0.030, 0.018), (-0.031, 0.004), (-0.027, -0.010), (-0.020, -0.022), (-0.012, -0.030), (-0.004, -0.029), (0.000, -0.020), (0.003, -0.004)]) * size
    if point:
        ol = ol + np.array([(0, 0), (0, 0.004), (-0.006, 0.012), (-0.022, 0.030), (-0.030, 0.034), (-0.016, 0.014), (-0.006, 0.004), (-0.002, 0), (0, 0), (0, 0), (0, 0), (0, 0)]) * point * size
    O = spline(ol, 1, closed=True) if not point else spline(ol, 4, closed=True)[[0, 4, 8, 11, 13, 15, 16, 17, 19, 22, 25, 28, 32, 36, 40, 44]]; n = len(O); ctr = A(-0.008, -0.004) * size
    u = np.arange(n) / n
    lobe = sstep(0.55, 0.75, u) * sstep(0.95, 0.8, u); root = sstep(0.82, 0.95, u) + sstep(0.08, 0.0, u)
    back = sstep(0.004 * size, -0.03 * size, O[:, 0])
    rows, inner = [], []
    for s, dpt, k in ((0.6, -0.006, 0), (0.97, 0.006, 0), (1.02, 0.012, 0.1), (0.90, 0.0135, 0.3), (0.76, 0.010, 0.55), (0.52, 0.007, 0.85), (0.08, 0.002, 1.0)):
        q = ctr + (O - ctr) * s
        d = dpt * size * (0.3 + 0.7 * back)
        if k > 0.2: d = lerp(d, 0.008 * size * (0.4 + 0.6 * back), lobe * 0.8)
        d = d * (1 - 0.6 * np.clip(root, 0, 1))
        rows.append(np.stack([d, q[:, 1], q[:, 0]], 1)); inner.append(k * (1 - lobe * 0.7))
    m = grid(np.array(rows), close_u=True); I_ = np.array(inner); m.a['inner'] = np.concatenate([I_.ravel(), I_[:, 0]])
    if (m.n[:, 0] * (m.a['inner'] > 0.6)).sum() < 0: m.flip()
    m.xform(rot=rotm(tilt, -out, 0)); m.move(c)
    return m
