"""A few modelling helpers for blocking out sets. UVs are in metres. For real architecture use py/build."""
import math
import numpy as np
from .util import unit, xform, basis
import kitgeo


def quad(a, b, c, d, uv=None, **kw):
    """Counter-clockwise quad a-b-c-d seen from the front."""
    P = np.array([a, b, c, d], float)
    n = unit(np.cross(P[1] - P[0], P[2] - P[0]))
    if uv is None:
        w, h = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[3] - P[0])
        uv = [[0, h], [w, h], [w, 0], [0, 0]]
    return kitgeo.Mesh(P, [[0, 1, 2], [0, 2, 3]], np.tile(n, (4, 1)), uv, **kw)


def world_uv(m, scale=1.0):
    """Box-projected UVs in metres, continuous across pieces."""
    P, N = m.pos.astype(float), m.nrm
    ax = np.abs(N).argmax(1)
    uv = np.zeros((len(P), 2))
    s = np.sign(N[np.arange(len(P)), ax])
    x, y, z = ax == 0, ax == 1, ax == 2
    uv[x] = np.c_[-P[x, 2] * s[x], -P[x, 1]]
    uv[y] = np.c_[P[y, 0], P[y, 2] * s[y]]
    uv[z] = np.c_[P[z, 0] * s[z], -P[z, 1]]
    m['uv'] = uv / scale
    return m


def box(c, size, bevel=0.0, inside=False, skip=(), **kw):
    """Axis-aligned box. `bevel` chamfers the edges. skip: faces to omit, e.g. ('-y',)."""
    c, h = np.asarray(c, float), np.asarray(size, float) / 2
    if bevel > 0:
        return _bevel_box(c, h, min(bevel, h.min() * 0.9), **kw)
    P, N, I = [], [], []
    names = ['+x', '-x', '+y', '-y', '+z', '-z']
    for f in range(6):
        if names[f] in skip:
            continue
        ax, sg = f // 2, 1 - 2 * (f % 2)
        n = np.zeros(3); n[ax] = sg
        u = np.zeros(3); u[(ax + 1) % 3] = 1
        v = np.cross(n, u)
        o = len(P)
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            P.append(c + (n + u * su + v * sv) * h); N.append(-n if inside else n)
        I += [[o, o + 2, o + 1], [o, o + 3, o + 2]] if inside else [[o, o + 1, o + 2], [o, o + 2, o + 3]]
    return world_uv(kitgeo.Mesh(np.array(P), I, np.array(N), **kw))


def span(x0, y0, z0, x1, y1, z1, **kw):
    a, b = np.minimum([x0, y0, z0], [x1, y1, z1]).astype(float), np.maximum([x0, y0, z0], [x1, y1, z1]).astype(float)
    return box((a + b) / 2, b - a, **kw)


def _bevel_box(c, h, b, **kw):
    """Box with chamfered edges and normals that roll over the chamfer."""
    P, N, I = [], [], []
    inner = h - b
    for ax in range(3):
        for sg in (1, -1):
            n = np.zeros(3); n[ax] = sg
            u = np.zeros(3); u[(ax + 1) % 3] = 1
            v = np.cross(n, u)
            hu, hv = abs(u) @ h, abs(v) @ h
            us = [-hu, -hu + b, hu - b, hu]; vs = [-hv, -hv + b, hv - b, hv]
            o = len(P)
            for j in range(4):
                for i in range(4):
                    p = n * h[ax] + u * us[i] + v * vs[j]
                    q = np.clip(p, -inner, inner)
                    d = unit(p - q)
                    P.append(c + q + d * b)
                    # flat in the middle, tilted 45 degrees on the rim: reads as a rounded edge
                    N.append(d if (i in (0, 3) or j in (0, 3)) else n)
            for j in range(3):
                for i in range(3):
                    k = o + j * 4 + i
                    I += [[k, k + 1, k + 5], [k, k + 5, k + 4]]
    m = kitgeo.Mesh(np.array(P), I, np.array(N), **kw)
    # project per face so that chamfers do not smear
    fn = np.repeat(np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1.]]), 16, 0)
    keep = m.nrm.copy(); m['nrm'] = fn; world_uv(m); m['nrm'] = keep
    return m


def lathe(profile, seg=32, c=(0, 0, 0), **kw):
    """Revolve [(radius, y), ...] (bottom to top, outside on the right) about y."""
    pr = np.asarray(profile, float)
    t = np.gradient(pr, axis=0)
    n2 = unit(np.c_[t[:, 1], -t[:, 0]])
    a = np.linspace(0, 2 * math.pi, seg + 1)
    ca, sa = np.cos(a), np.sin(a)
    P = np.stack([pr[:, :1] * ca, np.repeat(pr[:, 1:], seg + 1, 1), pr[:, :1] * sa], -1).reshape(-1, 3) + c
    N = np.stack([n2[:, :1] * ca, np.repeat(n2[:, 1:], seg + 1, 1), n2[:, :1] * sa], -1).reshape(-1, 3)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]
    R = pr[:, 0].max()
    uv = np.stack(np.meshgrid(a * R, -L), -1).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(len(pr) - 1), np.arange(seg), indexing='ij')
    k = (i * (seg + 1) + j).ravel()
    I = np.r_[np.c_[k, k + seg + 1, k + 1], np.c_[k + 1, k + seg + 1, k + seg + 2]]
    return kitgeo.Mesh(P, I, N, uv, **kw)


def cylinder(c, r, h, seg=24, r2=None, **kw):
    """Upright cylinder standing on c."""
    r2 = r if r2 is None else r2
    e = min(0.004, r * 0.1)
    return lathe([(0, 0), (r - e, 0), (r, e), (r, e), (r2, h - e), (r2, h - e), (max(r2 - e, 0), h), (0, h)], seg, c, **kw)


def sphere(c, r, seg=32, **kw):
    t = np.linspace(-math.pi / 2, math.pi / 2, seg // 2 + 1)
    return lathe(np.c_[np.cos(t) * r, np.sin(t) * r], seg, c, **kw)


def extrude(profile, a, b, up=(0, 1, 0), caps=True, **kw):
    """Sweep a closed 2D profile [(x, y)...] (counter-clockwise) from point a to point b."""
    pr = np.asarray(profile, float)
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a; L = np.linalg.norm(d); d = d / L
    rgt, u = basis(d, up)
    # looking along -d, x right and y up; counter-clockwise profile seen from b
    W = lambda p, o: o + np.outer(p[:, 0], rgt) + np.outer(p[:, 1], u)
    P, N, UV, I = [], [], [], []
    s = 0.0
    for i in range(len(pr)):
        p, q = pr[i], pr[(i + 1) % len(pr)]
        e = q - p; l = np.linalg.norm(e)
        if l < 1e-9:
            continue
        n = (rgt * e[1] - u * e[0]) / l
        o = len(P)
        A, B = W(np.array([p, q]), a), W(np.array([p, q]), b)
        P += [A[0], A[1], B[1], B[0]]; N += [n] * 4
        UV += [[0, s], [0, s + l], [L, s + l], [L, s]]
        I += [[o, o + 1, o + 2], [o, o + 2, o + 3]]
        s += l
    if caps:
        for o3, sg in ((a, -1), (b, 1)):
            o = len(P); cen = pr.mean(0)
            pts = np.r_[[cen], pr]
            P += list(W(pts, o3)); N += [d * sg] * len(pts); UV += list(pts)
            for i in range(len(pr)):
                i1, i2 = o + 1 + i, o + 1 + (i + 1) % len(pr)
                I.append([o, i1, i2] if sg > 0 else [o, i2, i1])
    return kitgeo.Mesh(np.array(P), I, np.array(N), np.array(UV), **kw)


def grid(x0, z0, x1, z1, nx, nz, height=None, y=0.0, **kw):
    X, Z = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(z0, z1, nz + 1))
    Y = np.full_like(X, y) + (height(X, Z) if height else 0)
    P = np.c_[X.ravel(), Y.ravel(), Z.ravel()]
    j, i = np.meshgrid(np.arange(nz), np.arange(nx), indexing='ij')
    k = (j * (nx + 1) + i).ravel()
    I = np.r_[np.c_[k, k + nx + 1, k + 1], np.c_[k + 1, k + nx + 1, k + nx + 2]]
    return kitgeo.Mesh(P, I, None, np.c_[X.ravel(), Z.ravel()], **kw)


def wall(a, b, height, thick=0.2, openings=(), y=0.0, **kw):
    """Straight wall from a=(x,z) to b=(x,z). The inner face is on the left walking a->b seen from above
    (to the +normal side: n = (-dz, dx)). openings: [(centre along wall, width, sill, top), ...].
    Returns (mesh, [dict(pos, normal, size)]) with one portal per opening."""
    a, b = np.array([a[0], y, a[1]], float), np.array([b[0], y, b[1]], float)
    d = b - a; L = np.linalg.norm(d); d /= L
    n = np.array([-d[2], 0, d[0]])
    yaw = math.atan2(-d[2], d[0])
    cuts = sorted(openings)
    parts, x = [], 0.0
    M = xform(a, yaw)

    def seg(x0, x1, y0, y1):
        if x1 - x0 > 1e-4 and y1 - y0 > 1e-4:
            parts.append(span(x0, y0, -thick, x1, y1, 0))
    holes = []
    for cx, w, s, t in cuts:
        seg(x, cx - w / 2, 0, height); seg(cx - w / 2, cx + w / 2, 0, s); seg(cx - w / 2, cx + w / 2, t, height)
        x = cx + w / 2
        holes.append(dict(pos=list(a + d * cx + [0, (s + t) / 2, 0] - n * thick * 0.5), normal=list(n), size=[w, t - s]))
    seg(x, L, 0, height)
    m = world_uv(kitgeo.merge(parts).transformed(M))
    if kw:
        m.materials = [kitgeo._material(kw.get('material'), kw.get('params'))]
    return m, holes
