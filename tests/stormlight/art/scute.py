"""Plates of armour and carapace grown over fitted forms. Shared by armoury.py and hair.py."""
import math
import numpy as np
from kit import grid, norm, join, spline, frames, autosmooth

# What the shader makes of a piece: see js/cast.js.
KINDS = {n: 16 + i for i, n in enumerate('plate ornate trim steel chitin horn gem visor mail hide cord strap plain flute seam hoop hoop2'.split())}


def mark(m, name, slot, layer, shade=1.0, size=(0.1, 0.1), seed=0.5):
    """Tags a piece. `tan` carries its width and length in metres and a number of its own."""
    n = len(m.v); m.a['cut'] = np.full(n, float(KINDS[name]))
    m.a['slot'] = np.full(n, float(slot)); m.a['layer'] = np.full(n, float(layer))
    m.a['shade'] = np.broadcast_to(np.asarray(shade, float), (n,)).copy()
    h = m.a.pop('uv', None)
    m.a['hang'] = np.clip(h if h is not None else np.full((n, 2), 0.5), 0, 1)
    m.a['tan'] = np.tile([min(size[0], 1.2) / 1.2, min(size[1], 1.2) / 1.2, seed], (n, 1))
    return m


class Form:
    """A surface around an axis. at(a, t) gives points; a = 0 looks along `front`, a > 0 turns toward `side`."""
    def __init__(s, C, R, front, side, k=1.0):
        s.C, s.R, s.F, s.S, s.k = np.asarray(C, float), np.asarray(R, float), norm(front), norm(side), k
        s.n, s.m = s.R.shape

    def rad(s, a, t):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float))
        i = np.clip(t, 0, 1) * (s.n - 1); i0 = np.minimum(i.astype(int), s.n - 2); fi = i - i0
        j = (a / (2 * math.pi) % 1) * s.m; j0 = j.astype(int) % s.m; fj = j - np.floor(j); j1 = (j0 + 1) % s.m
        R = s.R
        r = (R[i0, j0] * (1 - fj) + R[i0, j1] * fj) * (1 - fi) + (R[i0 + 1, j0] * (1 - fj) + R[i0 + 1, j1] * fj) * fi
        c = s.C[i0] * (1 - fi[..., None]) + s.C[i0 + 1] * fi[..., None]
        # beyond either end the axis carries on
        c = c + (s.C[-1] - s.C[0]) * (t - np.clip(t, 0, 1))[..., None]
        return r, c

    def at(s, a, t, off=0.0):
        r, c = s.rad(a, t); a = np.asarray(a, float)
        d = np.cos(a)[..., None] * s.F + np.sin(a)[..., None] * s.S
        return c + d * (r + off)[..., None]

    def nrm(s, a, t):
        e = 0.02; a = np.asarray(a, float); t = np.asarray(t, float)
        n = norm(np.cross(s.at(a + e, t) - s.at(a - e, t), s.at(a, t + e) - s.at(a, t - e)))
        d = np.cos(a)[..., None] * s.F + np.sin(a)[..., None] * s.S
        return np.where((n * d).sum(-1, keepdims=True) < 0, -n, n)


def slab(P, N, th, closed=False, lip=0.0, under=0.6, edges='b', bevel=0.004):
    """Gives a grid of points thickness: a turned edge on the sides named (t top, b bottom, l, r)."""
    P = np.asarray(P, float); R, C, _ = P.shape
    th = np.broadcast_to(np.asarray(th, float), (R, C))[..., None]
    uu, vv = np.meshgrid(np.linspace(0, 1, C), np.linspace(0, 1, R)); UV = np.stack([uu, vv], -1); S = np.ones((R, C))
    main = grid(P, closed, uv=UV); main.a['shade'] = S.ravel().copy()
    p = main.v[main.t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    if (fn * main_n(N, main.t)).sum() < 0: main.flip()
    out = [main]

    def edge(E, I, n, t, uv, close=False):
        o = norm(E - I)
        rows = [E, E + o * bevel - n * t * 0.25, E + o * bevel * 0.6 - n * t * 0.8, E - o * bevel * 1.5 - n * t * 1.3]
        sh = [1.0, 1.15, 0.8, under]
        if lip:
            rows = [E, E + n * lip + o * bevel * 0.3, E + o * bevel * 1.6 + n * lip * 0.5, E + o * bevel * 1.4 - n * t * 0.6, E - o * bevel - n * t * 1.3]; sh = [1.0, 1.2, 1.2, 0.8, under]
        g = grid(np.array(rows), close, uv=np.array([uv] * len(rows))); g.a['shade'] = np.repeat(sh, len(E))
        q = g.v[g.t]; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
        if (f * main_n(np.array([o + n * 0.5] * len(rows)), g.t)).sum() < 0: g.flip()
        out.append(g)
    if 'b' in edges: edge(P[-1], P[-2], N[-1], th[-1], UV[-1], closed)
    if 't' in edges: edge(P[0], P[1], N[0], th[0], UV[0], closed)
    if 'l' in edges and not closed: edge(P[:, 0], P[:, 1], N[:, 0], th[:, 0], UV[:, 0])
    if 'r' in edges and not closed: edge(P[:, -1], P[:, -2], N[:, -1], th[:, -1], UV[:, -1])
    return join(out)


def main_n(N, t): return N.reshape(-1, 3)[t].mean(1)


def patch(F, a, t, h, nu=12, nv=8, closed=False, us=None, vs=None):
    """Samples a patch of a form. a, t, h: functions of (u in -1..1, v in 0..1)."""
    u = np.linspace(-1, 1, nu + (1 if closed else 0)) if us is None else np.asarray(us, float)
    if closed: u = u[:-1]
    v = np.linspace(0, 1, nv) if vs is None else np.asarray(vs, float)
    U, V = np.meshgrid(u, v); A, T = a(U, V), t(U, V); A, T = np.broadcast_arrays(A, T)
    P = F.at(A, T); N = F.nrm(A, T); H = np.broadcast_to(np.asarray(h(U, V), float), U.shape)
    return P + N * H[..., None], N, U, V


_rng = np.random.default_rng(11)


def finish(P, N, name, slot, layer, th=0.008, closed=False, lip=0.0, shade=None, edges='b', angle=None, bevel=0.003, seed=None):
    """A finished plate with its own coordinates for the shader."""
    R, C, _ = P.shape
    L = np.linalg.norm(np.diff(P, axis=0), axis=2).sum(0).mean(); W = np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1).mean()
    m = slab(P, N, th, closed, lip, edges=edges, bevel=bevel)
    if shade is not None: m.a['shade'][:R * C] *= np.broadcast_to(shade, (R, C)).ravel()
    m = mark(m, name, slot, layer, m.a['shade'], (W, L), _rng.random() if seed is None else seed)
    if angle: m = autosmooth(m, angle)
    return m.normals()


def horn(pts, r, n=10, seg=8, flat=0.6, up=(0, 1, 0), ridges=0.0, taper=0.9):
    """A curved, tapering spike with a keeled section and growth rings."""
    path = spline(pts, n); t = np.linspace(0, 1, n)
    rad = r * (1 - t) ** taper + 0.0006
    if ridges: rad = rad * (1 + 0.1 * np.sin(t * ridges * 2 * math.pi) * (1 - t))
    _, A, B = frames(path, up)
    ang = np.linspace(0, 2 * math.pi, seg + 1)
    cx, cy = np.cos(ang), np.sin(ang); cy = np.where(cy > 0, cy * (1 + 0.35 * cy ** 4), cy * 0.8)
    P = path[:, None] + A[:, None] * (rad[:, None] * cx)[..., None] + B[:, None] * (rad[:, None] * cy * flat)[..., None]
    m = grid(P)
    p = m.v[m.t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    if (fn * (p.mean(1) - path[m.t[:, 0] // (seg + 1)])).sum() < 0: m.flip()
    m.normals(); nn = m.n.reshape(n, seg + 1, 3); e = norm(nn[:, 0] + nn[:, -1]); nn[:, 0] = e; nn[:, -1] = e
    m.a['shade'] = np.repeat(0.6 + 0.5 * t, seg + 1)
    return m


def blade(pts, w, th, n=10, up=(1, 0, 0), prof=None):
    """A swept fin with a diamond section: `up` is the direction of its width."""
    path = spline(pts, n); t = np.linspace(0, 1, n)
    W = w * (prof(t) if prof else np.sin(np.clip(t * 0.85 + 0.15, 0, 1) * math.pi) ** 0.8) + 0.0005
    T = th * (1 - t * 0.8) + 0.0003
    _, A, B = frames(path, up)
    sec = np.array([[0, 1], [1, 0.1], [0, -1], [-1, 0.1], [0, 1]], float)
    P = path[:, None] + A[:, None] * (T[:, None] * sec[:, 0])[..., None] + B[:, None] * (W[:, None] * sec[:, 1])[..., None]
    m = grid(P); p = m.v[m.t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    if (fn * (p.mean(1) - path[m.t[:, 0] // 5])).sum() < 0: m.flip()
    m.a['shade'] = np.repeat(0.7 + 0.4 * t, 5)
    return autosmooth(m, 50)
