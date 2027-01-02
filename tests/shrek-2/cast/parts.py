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
