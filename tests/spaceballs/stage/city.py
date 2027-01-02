# Building blocks of Spaceball City: spherical halls girdled with lit windows, the glazed galleries that join them,
# and kerbs studded with lamps.
import math, random
import numpy as np
from geo import *
import geo

WARM = '#ffd9a8'


class Orb:
    """A sphere of radius r centred `cy` above the origin. Angle 0 faces +z and turns toward +x."""
    def __init__(s, r, cy): s.r, s.cy = r, cy
    def rad(s, y): return np.sqrt(np.maximum(s.r ** 2 - (np.asarray(y, float) - s.cy) ** 2, 0))
    def pt(s, a, y, off=0.0):
        a, y = np.broadcast_arrays(A(a), A(y)); k = (s.r + off) / s.r; rr = s.rad(y) * k
        return np.stack([np.sin(a) * rr, s.cy + (y - s.cy) * k, np.cos(a) * rr], -1)
    def nrm(s, P): return norm(P - (0, s.cy, 0))
    def patch(s, a0, a1, y0, y1, na, ny, off=0.0, uv=None, tile=None):
        """A piece of the surface. a0, a1 may be functions of y."""
        t = np.linspace(0, 1, ny + 1); e0, e1 = math.asin(np.clip((y0 - s.cy) / s.r, -1, 1)), math.asin(np.clip((y1 - s.cy) / s.r, -1, 1))
        y = s.cy + s.r * np.sin(e0 + (e1 - e0) * t)
        A0 = a0(y) if callable(a0) else np.full_like(y, a0); A1 = a1(y) if callable(a1) else np.full_like(y, a1)
        u = np.linspace(0, 1, na + 1); aa = A0[:, None] + (A1 - A0)[:, None] * u[None]; yy = np.broadcast_to(y[:, None], aa.shape)
        P = s.pt(aa, yy, off)
        if uv is not None: UV = np.stack(np.broadcast_arrays(uv[0] + (uv[2] - uv[0]) * u[None], uv[1] + (uv[3] - uv[1]) * t[:, None]), -1)
        else:
            circ = TAU * s.r
            if tile: circ = max(1, round(circ / tile)) * tile
            UV = np.stack([aa / TAU * circ, (e0 + (e1 - e0) * t)[:, None] * s.r + 0 * aa], -1)
        return grid(P, UV, s.nrm(P))
    def label(s, a, y, w, h, off=0.03, na=16, ny=6):
        """A decal w x h metres wrapped on the surface, centred at angle a and height y."""
        half = lambda yy: w / 2 / np.maximum(s.rad(yy), 1)
        return s.patch(lambda yy: a - half(yy), lambda yy: a + half(yy), y - h / 2, y + h / 2, na, ny, off, uv=(0, 0, 1, 1))
    def band(s, y, h, pitch, na=None, off=0.02, a0=0.0, a1=TAU):
        """A strip of windows round the sphere; one window per unit of u."""
        n = max(4, round((a1 - a0) * float(s.rad(y)) / pitch))
        return s.patch(a0, a1, y - h / 2, y + h / 2, na or n, 1, off, uv=(0, 0, n, 1))
    def front(s, x, y):
        """Depth of the surface at (x, y) on the +z side."""
        return np.sqrt(np.maximum(s.r ** 2 - A(x) ** 2 - (A(y) - s.cy) ** 2, 0))
    def shell(s, n=64, rows=None, door=None, y0=-0.2, tile=None, gaps=()):
        """The whole skin above y0. door=(half width, height) cuts a rectangular doorway at angle 0.
        gaps: [(y0, y1)] bands left open."""
        top = s.cy + s.r * 0.9995
        cuts = sorted({y0, top, *([door[1]] if door else []), *[v for g in gaps for v in g]})
        ms = []; step = (top - y0) / (rows or n // 3)
        for a, b in zip(cuts[:-1], cuts[1:]):
            if any(g0 - 1e-6 <= a and b <= g1 + 1e-6 for g0, g1 in gaps): continue
            k = max(1, round((b - a) / step))
            if door and b <= door[1] + 1e-6:
                hw = door[0]; f = lambda yy: np.arcsin(np.clip(hw / s.rad(yy), -1, 1))
                ms.append(s.patch(f, lambda yy: TAU - f(yy), a, b, n, max(k, 4), tile=tile))
            else: ms.append(s.patch(0, TAU, a, b, n, k, tile=tile))
        return join(ms)
    def reveal(s, hw, h, depth, n=8):
        """Jambs and soffit running back from the cut doorway to z=depth."""
        ms = []
        y = np.linspace(0, h, n + 1)
        for sx in (-1, 1):
            z0 = s.front(sx * hw, y); P = np.stack([np.stack([np.full_like(y, sx * hw), y, z0], -1), np.stack([np.full_like(y, sx * hw), y, np.full_like(y, depth)], -1)], 1)
            m = grid(P, np.stack([P[..., 2], P[..., 1]], -1), np.broadcast_to([-sx, 0, 0.0], P.shape), flip=sx > 0); ms.append(m)
        x = np.linspace(-hw, hw, n + 1); z0 = s.front(x, h)
        P = np.stack([np.stack([x, np.full_like(x, h), z0], -1), np.stack([x, np.full_like(x, h), np.full_like(x, depth)], -1)], 0)
        ms.append(grid(P, np.stack([P[..., 0], P[..., 2]], -1), np.broadcast_to([0, -1.0, 0], P.shape), flip=True))
        return [face(m) for m in ms]


def face(m):
    """Wind triangles to agree with their normals."""
    a, b, c = m.P[m.I[:, 0]], m.P[m.I[:, 1]], m.P[m.I[:, 2]]
    if (np.cross(b - a, c - a) * m.N[m.I[:, 0]]).sum() < 0: m.I = m.I[:, ::-1]
    return m


def along(path, step, start=0.5):
    """Points and headings every `step` metres along a 2D polyline."""
    P = A(path); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); L = np.r_[0, np.cumsum(seg)]; out = []
    n = max(1, int(L[-1] / step)); st = L[-1] / n
    for i in range(n):
        d = (i + start) * st; k = min(len(seg) - 1, np.searchsorted(L, d) - 1); k = max(k, 0); t = (d - L[k]) / max(seg[k], 1e-9)
        p = P[k] + (P[k + 1] - P[k]) * t; e = (P[k + 1] - P[k]) / max(seg[k], 1e-9); out.append((p, math.atan2(e[0], e[1]), st))
    return out
