"""Batched modelling kit for act 3, on top of the gfx Blender pipeline.

Geometry is gathered per material in game coordinates (x right, y up, z south) and handed to
Blender as a few merged meshes. A transform stack lets parts be authored in local space.

    import kit as K
    K.begin()
    stone = K.M('stone_castle', tint='#c8b8a0')
    with K.at(3, 0, 2, yaw=1.57):
        K.box(stone, 0, 1, 0, 2, 2, 0.5)
    K.finish('assets/ball/thing.glb')
"""
import sys, os, math, random, json, contextlib, subprocess, tempfile
import numpy as np
import bpy, bmesh
from mathutils import Matrix, Vector, noise
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'gfx'))
import s2gfx as X

TAU = math.tau
PI = math.pi
R = random.Random(7)


class Batch:
    def __init__(s):
        s.v, s.n, s.uv, s.c, s.f = [], [], [], [], []


S = {}


def begin(seed=7):
    X.reset()
    R.seed(seed)
    S.update(groups={'static': {}}, cur='static', stack=[Matrix.Identity(4)], col=(1, 1, 1), meta={}, shade=None, mats={}, extra={}, grain=None)


def lin(c):
    if c is None:
        return (1, 1, 1)
    if isinstance(c, (int, float)):
        return (c, c, c)
    return X.rgb(c)


def M(mid, tint=None, tag=None, **kw):
    """Library material. vc=True multiplies by vertex colour."""
    if tint:
        kw['tint'] = tint
    if kw.pop('vc', False):
        kw['vertexColors'] = True
    key = mid + str(tag) + json.dumps(kw, sort_keys=True)
    if key not in S['mats']:
        S['mats'][key] = X.lib(mid, tag=tag, preview=False, **kw)
        if tag:
            S['mats'][key]['tag'] = tag
    return S['mats'][key]


class Skin:
    """A tinted use of a shared scanned surface. Many skins share one material; the tint goes into vertex colours."""
    def __init__(s, mat, col, k, grain):
        s.mat, s.name, s.col, s.k, s.grain = mat, mat.name, np.array(col), k, grain


def glow(c='#ffc070', k=3.0, tag=None):
    return M('glow', c, tag=tag, emissive=c, glow=k)


def lamp(name='lamp', k=3.0, **kw):
    """Emissive surface coloured per vertex; the view drives its brightness by name."""
    key = 'lamp:' + name
    if key not in S['mats']:
        S['mats'][key] = X.pbr('lamp_' + name, '#ffffff', 0.5, noshade=True, vertexColors=True, lamp=k, noUv=True, **kw)
    return S['mats'][key]


def tex(name, color, rough=0.6, metal=0.0, height=None, pom=0.0, **kw):
    """Custom textured material from arrays or paths."""
    m = X.pbr(name, color, rough, metal, height=height, pom=pom, **kw)
    return m


# ------------------------------------------------------------------ transforms
@contextlib.contextmanager
def at(x=0, y=0, z=0, yaw=0, s=1, rx=0, rz=0):
    sc = s if isinstance(s, (tuple, list)) else (s, s, s)
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Diagonal((*sc, 1))
    S['stack'].append(S['stack'][-1] @ m)
    try:
        yield
    finally:
        S['stack'].pop()


@contextlib.contextmanager
def along(a, b):
    """Local +Y runs from a to b. Yields the length."""
    a, b = Vector(a), Vector(b)
    d = b - a
    q = Vector((0, 1, 0)).rotation_difference(d.normalized())
    S['stack'].append(S['stack'][-1] @ Matrix.Translation(a) @ q.to_matrix().to_4x4())
    try:
        yield d.length
    finally:
        S['stack'].pop()


@contextlib.contextmanager
def tint(c):
    old = S['col']
    n = lin(c)
    S['col'] = tuple(o * k for o, k in zip(old, n))
    try:
        yield
    finally:
        S['col'] = old


@contextlib.contextmanager
def group(name, origin=(0, 0, 0), **extras):
    """Everything inside becomes its own node (for moving parts)."""
    old = S['cur']
    S['cur'] = name
    S['groups'].setdefault(name, {})
    S['meta'][name] = (origin, extras)
    try:
        yield
    finally:
        S['cur'] = old


def W(p):
    return tuple(S['stack'][-1] @ Vector(p))


# ------------------------------------------------------------------ core emit
def emit(mat, V, F, N=None, UV=None, col=None, C=None):
    """V: (n,3) local positions. F: list of index tuples (counter-clockwise seen from outside).
    N: per-vertex normals or None for flat. UV: per-vertex or None for metric box projection."""
    V = np.asarray(V, dtype=np.float64).reshape(-1, 3)
    if not len(V) or not F:
        return
    m = np.array(S['stack'][-1])
    A, t = m[:3, :3], m[:3, 3]
    P = V @ A.T + t
    skin = mat if isinstance(mat, Skin) else None
    if skin:
        mat = skin.mat
    g = S['groups'][S['cur']]
    b = g.get(mat.name)
    if b is None:
        b = g[mat.name] = Batch()
        b.mat = mat
    flip = np.linalg.det(A) < 0
    base = np.array(S['col']) * np.array(lin(col))
    uvf = None
    if skin:
        base = base * skin.col; k_ = skin.k
        gr = S['grain'] if skin.grain and UV is None else None
        if gr is not None:
            # grain runs along v, following the long axis of the piece
            ax = (A @ gr[0]); ax = ax / np.linalg.norm(ax); off = gr[1]

            def uvf(p, n):
                p = np.asarray(p); n = np.broadcast_to(n, p.shape)
                side = np.cross(n, ax); sl = np.linalg.norm(side, axis=1, keepdims=True)
                side = np.where(sl > 0.2, side / np.maximum(sl, 1e-6), np.cross(n, np.array([0.577, 0.577, 0.577])))
                along_ = np.cross(side, n)
                return (np.stack([(p * side).sum(1), (p * along_).sum(1)], 1) * k_ + off).tolist()
        else:
            uvf = lambda p, n: (np.asarray(_boxuv(p, n, per=n.ndim == 2)) * k_).tolist()
        if UV is not None:
            UV = (np.asarray(UV, dtype=np.float64) * k_).tolist()
    if N is None:
        # flat: split per face
        out_v, out_n, out_uv, out_c, out_f = [], [], [], [], []
        k = len(b.v)
        for f in F:
            if len(f) < 3:
                continue
            pts = P[list(f)]
            nrm = _newell(pts)
            l = np.linalg.norm(nrm)
            if l < 1e-12:
                continue
            nrm /= l
            if flip:
                nrm = -nrm
            uv = UV and [UV[i] for i in f] or (uvf(pts, nrm) if uvf else _boxuv(pts, nrm))
            idx = list(range(k, k + len(f)))
            out_v.extend(pts.tolist()); out_n.extend([nrm.tolist()] * len(f)); out_uv.extend(uv)
            out_c.extend([(base * np.array(C[i])).tolist() for i in f] if C is not None else [base.tolist()] * len(f))
            out_f.append(idx[::-1] if flip else idx)
            k += len(f)
        b.v += out_v; b.n += out_n; b.uv += out_uv; b.c += out_c; b.f += out_f
        return
    N = np.asarray(N, dtype=np.float64) @ np.linalg.inv(A)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    if UV is None:
        UV = uvf(P, N) if uvf else _boxuv(P, N, per=True)
    k = len(b.v)
    b.v += P.tolist(); b.n += N.tolist(); b.uv += [tuple(u) for u in UV]
    b.c += (np.asarray(C) * base).tolist() if C is not None else [base.tolist()] * len(P)
    b.f += [[k + i for i in (f[::-1] if flip else f)] for f in F]


def _newell(p):
    q = np.roll(p, -1, axis=0)
    return np.array([np.sum((p[:, 1] - q[:, 1]) * (p[:, 2] + q[:, 2])), np.sum((p[:, 2] - q[:, 2]) * (p[:, 0] + q[:, 0])), np.sum((p[:, 0] - q[:, 0]) * (p[:, 1] + q[:, 1]))])


def _boxuv(p, n, per=False):
    if per:
        ax = np.argmax(np.abs(n), axis=1)
        u = np.where(ax == 0, -p[:, 2] * np.sign(n[:, 0] + 1e-9), np.where(ax == 1, p[:, 0], p[:, 0] * np.sign(n[:, 2] + 1e-9)))
        v = np.where(ax == 1, -p[:, 2], p[:, 1])
        return np.stack([u, v], 1).tolist()
    ax = int(np.argmax(np.abs(n)))
    if ax == 0:
        return [(-z * (1 if n[0] > 0 else -1), y) for x, y, z in p]
    if ax == 1:
        return [(x, -z) for x, y, z in p]
    return [(x * (1 if n[2] > 0 else -1), y) for x, y, z in p]


# ------------------------------------------------------------------ primitives
def box(mat, x, y, z, sx, sy, sz, b=0.02, col=None, yaw=0, skip=''):
    """Chamfered box by centre. Chamfers carry the face normals, which reads as a soft bevel."""
    if yaw:
        with at(x, y, z, yaw):
            return box(mat, 0, 0, 0, sx, sy, sz, b, col, 0, skip)
    h = (sx / 2, sy / 2, sz / 2)
    b = min(b, min(h) * 0.6)
    V, N, F = [], [], []
    names = {(0, 1): 'e', (0, -1): 'w', (1, 1): 't', (1, -1): 'b', (2, 1): 's', (2, -1): 'n'}
    idx = {}
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for sg in (1, -1):
            q = []
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = [0, 0, 0]; p[a] = sg * h[a]; p[u] = su * (h[u] - b); p[v] = sv * (h[v] - b)
                key = [0, 0, 0]; key[a] = sg; key[u] = su; key[v] = sv
                idx[(a, *key)] = len(V)
                q.append(len(V))
                V.append((p[0] + x, p[1] + y, p[2] + z))
                n = [0, 0, 0]; n[a] = sg; N.append(n)
            if names[(a, sg)] not in skip:
                F.append(q if sg > 0 else q[::-1])
    if b > 1e-5:
        for a in range(3):
            u, v = (a + 1) % 3, (a + 2) % 3
            # edge running along a, between faces u and v
            for su in (1, -1):
                for sv in (1, -1):
                    def I(face, sa):
                        key = [0, 0, 0]; key[a] = sa; key[u] = su; key[v] = sv
                        return idx[(face, *key)]
                    q = [I(u, -1), I(v, -1), I(v, 1), I(u, 1)]
                    F.append(q if su * sv > 0 else q[::-1])
        for i in (1, -1):
            for j in (1, -1):
                for k in (1, -1):
                    q = [idx[(0, i, j, k)], idx[(1, i, j, k)], idx[(2, i, j, k)]]
                    F.append(q if i * j * k > 0 else q[::-1])
    if isinstance(mat, Skin) and mat.grain:
        ax = np.zeros(3); ax[int(np.argmax(h))] = 1; old = S['grain']; S['grain'] = (ax, np.array([R.random(), R.random()]))
        emit(mat, V, F, N, None, col); S['grain'] = old
        return
    emit(mat, V, F, N, None, col)


def slab(mat, x0, y0, z0, x1, y1, z1, b=0.02, col=None, skip=''):
    box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), b, col, 0, skip)


def quad(mat, a, b, c, d, uv=None, col=None):
    emit(mat, [a, b, c, d], [(0, 1, 2, 3)], None, uv, col)


def lathe(mat, prof, x=0, y=0, z=0, n=16, col=None, arc=TAU, a0=0, sharp=50, wob=0, sy=1, C=None, inside=False):
    """Turn a profile [(r, y)...] listed bottom to top on the outside."""
    prof = [(max(r, 0.0), h) for r, h in prof]
    if inside:
        prof = prof[::-1]
    segs = []
    for i in range(len(prof) - 1):
        dr, dh = prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]
        l = math.hypot(dr, dh) or 1e-9
        segs.append((dh / l, -dr / l, l))
    rmax = max(r for r, _ in prof) or 1
    cs = math.cos(math.radians(sharp))
    V, N, UV, F, CC = [], [], [], [], []
    run = 0
    full = abs(arc - TAU) < 1e-6
    ph = R.random() * 6

    def ring(i, nr, nh, run):
        r, h = prof[i]
        k0 = len(V)
        for j in range(n + 1):
            a = a0 + arc * j / n
            w = 1 + (wob * math.sin(a * 5 + ph + h * 3) * math.sin(a * 3 + h * 7) if wob else 0)
            sa, ca = math.sin(a), math.cos(a)
            V.append((x + sa * r * w, y + h, z + ca * r * w)); N.append((sa * nr, nh, ca * nr)); UV.append((a * rmax, run))
            if C is not None:
                CC.append(C[i])
        return k0
    prev = None
    for i, (nr, nh, l) in enumerate(segs):
        if prev is not None:
            k0 = prev
        else:
            k0 = ring(i, nr, nh, run)
        run += l
        nxt = segs[i + 1] if i + 1 < len(segs) else None
        if nxt and nr * nxt[0] + nh * nxt[1] > cs:
            mr, mh = nr + nxt[0], nh + nxt[1]; ml = math.hypot(mr, mh) or 1
            k1 = ring(i + 1, mr / ml, mh / ml, run); prev = k1
        else:
            k1 = ring(i + 1, nr, nh, run); prev = None
        for j in range(n):
            a, b2, c, d = k0 + j, k0 + j + 1, k1 + j + 1, k1 + j
            if prof[i][0] < 1e-6 and prof[i + 1][0] < 1e-6:
                continue
            if prof[i][0] < 1e-6:
                F.append((a, c, d))
            elif prof[i + 1][0] < 1e-6:
                F.append((a, b2, c))
            else:
                F.append((a, b2, c, d))
    emit(mat, V, F, N, UV, col, CC or None)


def cyl(mat, x, y, z, r, h, r2=None, n=16, col=None, b=0.0, cap=True, bot=False):
    r2 = r if r2 is None else r2
    p = ([(0, 0)] if bot else []) + ([(r, 0), (r2, h - b), (r2 - b, h)] if b else [(r, 0), (r2, h)]) + ([(0, h)] if cap and r2 > 0 else [])
    lathe(mat, p, x, y, z, n, col)


def ball(mat, x, y, z, r, s=(1, 1, 1), n=12, col=None, wob=0):
    m = max(3, n // 2)
    prof = [(math.sin(PI * i / m) * r, -math.cos(PI * i / m) * r) for i in range(m + 1)]
    prof[0] = (0, -r); prof[-1] = (0, r)
    if s == (1, 1, 1):
        lathe(mat, prof, x, y, z, n, col, sharp=80, wob=wob)
    else:
        with at(x, y, z, s=s):
            lathe(mat, prof, 0, 0, 0, n, col, sharp=80, wob=wob)


def torus(mat, x, y, z, R_, r, n=24, m=8, col=None, arc=TAU, a0=0):
    prof = [(R_ + r * math.cos(TAU * i / m - PI / 2), r * math.sin(TAU * i / m - PI / 2)) for i in range(m + 1)]
    lathe(mat, prof, x, y, z, n, col, arc, a0, sharp=100)


def disc(mat, x, y, z, r, n=32, col=None, r0=0, uvfit=False, down=False):
    V, N, UV, F = [], [], [], []
    for j in range(n + 1):
        a = TAU * j / n
        for rr in (r0, r):
            px, pz = math.sin(a) * rr, math.cos(a) * rr
            V.append((x + px, y, z + pz)); N.append((0, -1 if down else 1, 0))
            UV.append((0.5 + px / r / 2, 0.5 - pz / r / 2) if uvfit else (x + px, -(z + pz)))
    for j in range(n):
        k = j * 2
        f = (k, k + 1, k + 3, k + 2) if r0 > 0 else (k, k + 1, k + 3)
        F.append(f[::-1] if down else f)
    emit(mat, V, F, N, UV, col)


def tube(mat, path, r, n=6, col=None, cap=False, closed=False):
    pts = [Vector(p) for p in path]
    if closed:
        pts = pts + [pts[0]]
    rs = list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)
    if closed and len(rs) < len(pts):
        rs.append(rs[0])
    V, N, UV, F = [], [], [], []
    side, run = None, 0
    for i, p in enumerate(pts):
        if closed and (i == 0 or i == len(pts) - 1):
            t = (pts[1] - pts[-2]).normalized()
        else:
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if side is None:
            side = t.cross(Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0))).normalized()
        side = (side - t * side.dot(t))
        if side.length < 1e-6:
            side = t.orthogonal()
        side.normalize(); up = t.cross(side)
        if i:
            run += (p - pts[i - 1]).length
        for j in range(n + 1):
            a = TAU * j / n
            d = side * math.cos(a) + up * math.sin(a)
            V.append(tuple(p + d * rs[i])); N.append(tuple(d)); UV.append((a * rs[0], run))
    for i in range(len(pts) - 1):
        for j in range(n):
            k = i * (n + 1) + j
            F.append((k, k + 1, k + n + 2, k + n + 1))
    emit(mat, V, F, N, UV, col)
    if cap and not closed:
        e = (len(pts) - 1) * (n + 1)
        emit(mat, V[:n], [tuple(range(n))[::-1]], None, None, col)
        emit(mat, V[e:e + n], [tuple(range(n))], None, None, col)


def rod(mat, a, b, r, n=6, col=None, r2=None, cap=True):
    tube(mat, [a, b], [r, r if r2 is None else r2], n, col, cap)


def beam(mat, a, b, w, d=None, col=None, bev=0.015):
    with along(a, b) as L:
        box(mat, 0, L / 2, 0, w, L, d or w, bev, col)


def _area(o):
    return sum(o[i][0] * o[(i + 1) % len(o)][1] - o[(i + 1) % len(o)][0] * o[i][1] for i in range(len(o))) / 2


def prism(mat, outline, z0, z1, col=None, holes=(), b=0.0, back=True, front=True, smooth=False, uvfit=None):
    """Extrude an (x, y) outline along z from z0 to z1. Optional holes and front chamfer."""
    o = list(outline)
    if _area(o) < 0:
        o = o[::-1]
    hs = [list(h) if _area(h) < 0 else list(h)[::-1] for h in holes]
    loops = [o] + hs
    flat = [p for l in loops for p in l]
    tris = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in l] for l in loops])
    uv = [((p[0] - uvfit[0]) / (uvfit[2] - uvfit[0]), (p[1] - uvfit[1]) / (uvfit[3] - uvfit[1])) for p in flat] if uvfit else None

    def cap(z, flipc):
        F = []
        for t in tris:
            a, bb, c = (flat[i] for i in t)
            ccw = (bb[0] - a[0]) * (c[1] - a[1]) - (bb[1] - a[1]) * (c[0] - a[0]) > 0
            F.append(tuple(t) if ccw != flipc else tuple(t)[::-1])
        emit(mat, [(p[0], p[1], z) for p in flat], F, [(0, 0, -1 if flipc else 1)] * len(flat), uv or [(p[0], p[1]) for p in flat], col)
    if front:
        cap(z1, False)
    if back and z1 != z0:
        cap(z0, True)
    if z1 == z0:
        return
    for l in loops:
        n = len(l)
        if smooth:
            V, N, F = [], [], []
            for i in range(n):
                p0, p1, p2 = Vector(l[i - 1]), Vector(l[i]), Vector(l[(i + 1) % n])
                e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
                nn = (Vector((e1.y, -e1.x)) + Vector((e2.y, -e2.x))).normalized()
                for z in (z0, z1):
                    V.append((p1.x, p1.y, z)); N.append((nn.x, nn.y, 0))
                j = (i + 1) % n
                F.append((i * 2, j * 2, j * 2 + 1, i * 2 + 1))
            emit(mat, V, F, N, None, col)
        else:
            V = [(p[0], p[1], z0) for p in l] + [(p[0], p[1], z1) for p in l]
            emit(mat, V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], None, None, col)


def floor(mat, outline, y0, y1, col=None, holes=()):
    """Extrude an (x, z) outline upward."""
    with at(rx=-PI / 2):
        prism(mat, [(x, -z) for x, z in outline], y0, y1, col, [[(x, -z) for x, z in h] for h in holes], back=False)


def grid(mat, fn, nu, nv, col=None, uv=(1, 1), flip=False, cfn=None, two=False):
    """Parametric sheet fn(u, v) -> (x, y, z)."""
    P = np.array([[fn(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], dtype=np.float64)
    du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0)
    N = np.cross(du, dv)
    if flip:
        N = -N
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    UV = [(i / nu * uv[0], j / nv * uv[1]) for j in range(nv + 1) for i in range(nu + 1)]
    F = []
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i
            f = (k, k + 1, k + nu + 2, k + nu + 1)
            F.append(f[::-1] if flip else f)
    C = [cfn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)] if cfn else None
    emit(mat, P.reshape(-1, 3), F, N.reshape(-1, 3), UV, col, C)
    if two:
        emit(mat, P.reshape(-1, 3), [f[::-1] for f in F], -N.reshape(-1, 3), UV, col, C)


def blob(mat, x, y, z, r, s=(1, 1, 1), amp=0.25, freq=1.3, sub=2, col=None, seed=None, flat=False, under=0.55, cut=None):
    """Lumpy rock or foliage mass, darker underneath."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    off = Vector(((seed if seed is not None else R.random() * 100), 3.1, 7.7))
    V, N, C = [], [], []
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + amp * noise.noise(d * freq + off) + amp * 0.4 * noise.noise(d * freq * 2.7 + off)
        p = (x + d.x * r * k * s[0], y + d.y * r * k * s[1], z + d.z * r * k * s[2])
        if cut is not None and p[1] < cut:
            p = (p[0], cut, p[2])
        V.append(p); N.append((d.x / s[0], d.y / s[1], d.z / s[2]))
        g = under + (1 - under) * (d.y * 0.5 + 0.5); C.append((g, g, g))
    F = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    if under >= 1:
        C = None
    if flat:
        emit(mat, V, F, None, None, col, C)
    else:
        emit(mat, V, F, N, [(p[0] + p[2] * 0.7, p[1] + p[2] * 0.4) for p in V], col, C)



def loft(mat, rings, col=None, closed=True, cap0=False, cap1=False, flat=False, C=None, uvk=1.0, flip=False):
    """Skin a list of rings (each a list of points). Rings run counter-clockwise seen from the far end
    (i.e. around +Y as (sin a, y, cos a) when stacking upward)."""
    rings = [list(r) + ([r[0]] if closed else []) for r in rings]
    P = np.array(rings, dtype=np.float64)  # (nr, np, 3)
    nr, npt, _ = P.shape
    du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0)
    if closed:
        d = P[:, 1] - P[:, -2]; du[:, 0] = d; du[:, -1] = d
    N = np.cross(du, dv)
    if flip:
        N = -N
    L = np.linalg.norm(N, axis=2, keepdims=True)
    N = np.where(L > 1e-10, N / np.maximum(L, 1e-10), dv / np.maximum(np.linalg.norm(dv, axis=2, keepdims=True), 1e-9))
    su = np.concatenate([np.zeros((nr, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), axis=1)], 1)
    sv = np.concatenate([np.zeros((1, npt)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), axis=0)], 0)
    su = np.broadcast_to(su.max(0), su.shape) if su.max() > 0 else su
    UV = (np.stack([su, sv], 2).reshape(-1, 2) * uvk).tolist()
    F = []
    for i in range(nr - 1):
        for j in range(npt - 1):
            k = i * npt + j
            f = (k, k + 1, k + npt + 1, k + npt)
            F.append(f[::-1] if flip else f)
    CC = None
    if C is not None:
        CC = [lin(c) for c in C for _ in range(npt)]
    V = P.reshape(-1, 3)
    emit(mat, V, F, None if flat else N.reshape(-1, 3), None if flat else UV, col, CC)
    m = npt - 1 if closed else npt
    if cap0:
        f = tuple(range(m))[::-1]; emit(mat, rings[0][:m], [f[::-1] if flip else f], None, None, col)
    if cap1:
        f = tuple(range(m)); emit(mat, rings[-1][:m], [f[::-1] if flip else f], None, None, col)


def ringpts(r, y, n=16, x=0, z=0, rz=None, a0=0):
    rz = r if rz is None else rz
    return [(x + math.sin(a0 + TAU * i / n) * r, y, z + math.cos(a0 + TAU * i / n) * rz) for i in range(n)]


def rrect(w, d, r, n=3, y=0, x=0, z=0):
    """Rounded rectangle ring, same winding as ringpts."""
    r = min(r, w / 2, d / 2); out = []
    for cx, cz, a0 in ((w / 2 - r, d / 2 - r, 0), (w / 2 - r, -d / 2 + r, 1), (-w / 2 + r, -d / 2 + r, 2), (-w / 2 + r, d / 2 - r, 3)):
        for i in range(n + 1):
            a = (a0 + i / n) * PI / 2
            out.append((x + cx + math.sin(a) * r, y, z + cz + math.cos(a) * r))
    return out


def sweep(mat, prof, path, col=None, up=(0, 1, 0), closed=False, cap=True, flat=True):
    """Sweep a 2D profile [(out, up)...] along a path. `out` points to the left of travel... see below.
    Profile is listed counter-clockwise in (side, up)."""
    pts = [Vector(p) for p in path]; U = Vector(up); n = len(pts); rings = []
    prof = list(prof)
    if _area(prof) < 0:
        prof = prof[::-1]
    for i, p in enumerate(pts):
        a = pts[(i - 1) % n] if closed or i > 0 else p; b = pts[(i + 1) % n] if closed or i < n - 1 else p
        t1 = (p - a).normalized() if (p - a).length > 1e-9 else (b - p).normalized()
        t2 = (b - p).normalized() if (b - p).length > 1e-9 else t1
        t = (t1 + t2).normalized()
        side = t.cross(U).normalized(); u2 = side.cross(t).normalized()
        miter = 1 / max(0.4, t.dot(t1))
        rings.append([tuple(p + side * (q[0] * miter) + u2 * q[1]) for q in prof])
    if closed:
        rings.append(rings[0])
    # side x up = -t, so counter-clockwise in (side, up) is clockwise seen from the far end
    loft(mat, rings, col, True, cap and not closed, cap and not closed, flat, flip=True)


def moulding(mat, path, h=0.3, d=0.15, col=None, closed=False, kind='cornice'):
    """Trim running along a wall path; the trim projects to the right of travel (travel +X on a +Z wall)."""
    if kind == 'cornice':
        prof = [(-0.02, 0), (d * 0.3, 0), (d * 0.4, h * 0.25), (d * 0.8, h * 0.55), (d, h * 0.7), (d, h), (-0.02, h)]
    elif kind == 'base':
        prof = [(-0.02, 0), (d, 0), (d, h * 0.6), (d * 0.6, h * 0.8), (d * 0.5, h), (-0.02, h)]
    elif kind == 'round':
        prof = [(-0.02, 0)] + [(math.sin(PI * i / 6) * d, h * (0.5 - 0.5 * math.cos(PI * i / 6))) for i in range(7)] + [(-0.02, h)]
    else:
        prof = [(-0.02, 0), (d * 0.8, 0), (d, h * 0.2), (d, h * 0.8), (d * 0.8, h), (-0.02, h)]
    sweep(mat, prof, path, col, closed=closed, flat=kind != 'round')


def panel(mat, x0, y0, x1, y1, z=0, uv=None, col=None):
    """Flat quad in the XY plane facing +Z. uv=(u0,v0,u1,v1) in 0..1 with v up."""
    u0, v0, u1, v1 = uv or (0, 0, 1, 1)
    emit(mat, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], [(0, 0, 1)] * 4, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], col)


def bulb(mat, x, y, z, r=0.05, col=None):
    """Cheap octahedral light."""
    V = [(x + r, y, z), (x - r, y, z), (x, y + r, z), (x, y - r, z), (x, y, z + r), (x, y, z - r)]
    N = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    F = [(0, 2, 4), (4, 2, 1), (1, 2, 5), (5, 2, 0), (4, 3, 0), (1, 3, 4), (5, 3, 1), (0, 3, 5)]
    emit(mat, V, F, N, [(0, 0)] * 6, col)


def card(mat, c, right, up, nrm=None, uv=(0, 0, 1, 1), col=None, C=None, two=False):
    """Textured card centred on c with half-extent vectors."""
    c, r, u = Vector(c), Vector(right), Vector(up)
    V = [tuple(c - r - u), tuple(c + r - u), tuple(c + r + u), tuple(c - r + u)]
    n = tuple(nrm) if nrm is not None else tuple(r.cross(u).normalized())
    u0, v0, u1, v1 = uv
    UV = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    emit(mat, V, [(0, 1, 2, 3)], [n] * 4, UV, col, C)
    if two:
        emit(mat, V, [(3, 2, 1, 0)], [tuple(-k for k in n)] * 4, UV, col, C)


def jit(a=0.1):
    return 1 - R.random() * a


def rnd(a, b):
    return R.uniform(a, b)

# ------------------------------------------------------------------ shapes
def arch(w, h, n=10, y0=0, x0=0, rise=None):
    """Outline of a round-topped opening, counter-clockwise from bottom left."""
    r = w / 2; rise = r if rise is None else rise
    pts = [(x0 - r, y0), (x0 + r, y0)]
    for i in range(n + 1):
        a = PI * i / n
        pts.append((x0 + math.cos(a) * r, y0 + h - rise + math.sin(a) * rise))
    return pts


def gothic(w, h, n=8, y0=0, x0=0):
    r = w / 2; spring = y0 + h - w * 0.866
    pts = [(x0 - r, y0), (x0 + r, y0)]
    for i in range(n + 1):
        a = (PI / 3) * i / n; pts.append((x0 - r + math.cos(a) * w, spring + math.sin(a) * w))
    for i in range(n - 1, -1, -1):
        a = (PI / 3) * i / n; pts.append((x0 + r - math.cos(a) * w, spring + math.sin(a) * w))
    return pts


def circle(r, n=24, x=0, y=0, ry=None):
    return [(x + math.cos(TAU * i / n) * r, y + math.sin(TAU * i / n) * (ry or r)) for i in range(n)]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def star(r, r2=None, k=5, x=0, y=0, rot=PI / 2):
    r2 = r2 or r * 0.45
    return [(x + math.cos(rot + PI * i / k) * (r if i % 2 == 0 else r2), y + math.sin(rot + PI * i / k) * (r if i % 2 == 0 else r2)) for i in range(k * 2)]


def frame(mat, outer, inner, z0, z1, col=None, back=False):
    prism(mat, outer, z0, z1, col, [inner], back=back)


def archband(mat, w, h, t, z0, z1, x0=0, y0=0, n=12, col=None, legs=True, rise=None):
    """Moulding around an arched opening."""
    r = w / 2; rise = r if rise is None else rise; sp = y0 + h - rise
    inner = [(x0 + math.cos(PI * i / n) * r, sp + math.sin(PI * i / n) * rise) for i in range(n + 1)]
    outer = [(x0 + math.cos(PI * i / n) * (r + t), sp + math.sin(PI * i / n) * (rise + t)) for i in range(n + 1)]
    if legs:
        inner = [(x0 + r, y0)] + inner + [(x0 - r, y0)]
        outer = [(x0 + r + t, y0)] + outer + [(x0 - r - t, y0)]
    prism(mat, outer + inner[::-1], z0, z1, col, back=False)


def spline(pts, n=8):
    P = [Vector(p) for p in pts]; out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)))
    out.append(tuple(P[-1]))
    return out


def sag(a, b, drop, n=12):
    return [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n - drop * 4 * (i / n) * (1 - i / n), a[2] + (b[2] - a[2]) * i / n) for i in range(n + 1)]


# ------------------------------------------------------------------ output
def _build(name, batches, origin, extras):
    me = bpy.data.meshes.new(name)
    V, N, UV, C, loops, starts, mi = [], [], [], [], [], [], []
    ox, oy, oz = origin
    shade = S['shade']
    for k, b in enumerate(batches.values()):
        me.materials.append(b.mat)
        base = len(V)
        P = np.array(b.v); Nn = np.array(b.n); Cc = np.array(b.c)
        if shade and (name == 'static' or extras.get('shade')) and b.mat.name.startswith(('lib_', 'scan_')) and not b.mat.name.startswith('lib_glow'):
            sh = shade(P, Nn); Cc = Cc * (sh[:, None] if sh.ndim == 1 else sh)
        if (np.abs(Cc - 1) > 0.01).any():
            b.mat['vertexColors'] = True
        V += np.stack([P[:, 0] - ox, -(P[:, 2] - oz), P[:, 1] - oy], 1).tolist()
        N += np.stack([Nn[:, 0], -Nn[:, 2], Nn[:, 1]], 1).tolist()
        UV += b.uv; C += Cc.tolist()
        for f in b.f:
            starts.append(len(loops)); loops += [base + i for i in f]; mi.append(k)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', np.array(V, np.float32).ravel())
    me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', np.array(loops, np.int32))
    me.polygons.add(len(starts)); me.polygons.foreach_set('loop_start', np.array(starts, np.int32))
    me.polygons.foreach_set('material_index', np.array(mi, np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(starts), bool))
    me.update(calc_edges=True)
    li = np.array(loops, np.int32)
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', np.array(UV, np.float32)[li].ravel())
    Ca = np.array(C, np.float32)
    if (Ca < 0.999).any() or (Ca > 1.001).any():
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.concatenate([np.clip(Ca, 0, 1), np.ones((len(Ca), 1), np.float32)], 1).ravel())
        me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = 0
    me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location = X.G(ox, oy, oz)
    o['o'] = [float(ox), float(oy), float(oz)]
    for k, v in extras.items():
        if k != 'shade':
            o[k] = v
    return o


def finish(path, **kw):
    if '/' not in path:
        path = f'assets/ball/{path}.glb'
    path = os.path.join(X.GAME, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for name, batches in S['groups'].items():
        batches = {k: b for k, b in batches.items() if b.f}
        if not batches:
            continue
        origin, extras = S['meta'].get(name, ((0, 0, 0), {}))
        if name == 'static' and S['extra']:
            extras = {**extras, 'x': json.dumps(S['extra'], separators=(',', ':'))}
        _build(name, batches, origin, extras)
    raw = os.path.join(tempfile.gettempdir(), 'bal-' + os.path.basename(path))
    X.export(raw, compress=False, **kw)
    subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), raw, path], check=True)
    print(f'[ball] {os.path.basename(path)} {os.path.getsize(path) / 1024:.0f} KB')
    return path


def ground_shade(y0=0.0, h=1.5, lo=0.6, var=0.08):
    """Cheap contact darkening near the floor plus broad variation, baked to vertex colour."""
    def f(P, N):
        t = np.clip((P[:, 1] - y0) / h, 0, 1)
        g = lo + (1 - lo) * (t * t * (3 - 2 * t))
        g = np.where(N[:, 1] > 0.7, np.maximum(g, 0.92), g)
        g = np.where(N[:, 1] < -0.5, g * 0.8, g)
        v = 1 - var * (0.5 + 0.5 * np.sin(P[:, 0] * 0.7 + P[:, 2] * 0.45) * np.sin(P[:, 1] * 0.9 + P[:, 2] * 0.3))
        return g * v
    S['shade'] = f


def bake_ao(groups=('static',), dist=2.0, rays=12, strength=0.7, ground=None, occluders=(), cell=0.05):
    """Multiplies ambient occlusion traced against the gathered geometry into vertex colours."""
    from mathutils.bvhtree import BVHTree
    skip = lambda n: n.startswith(('lamp_', 'lent_', 'lib_glow', 'leaves', 'sprays'))
    P, I, off = [], [], 0
    for gname in (*groups, *occluders):
        for n, b in S['groups'].get(gname, {}).items():
            if skip(n) or not b.f: continue
            P += b.v; I += [(off + f[0], off + f[k], off + f[k + 1]) for f in b.f for k in range(1, len(f) - 1)]; off += len(b.v)
    if ground is not None:
        P += [(-500, ground, -500), (500, ground, -500), (500, ground, 500), (-500, ground, 500)]; I += [(off, off + 1, off + 2), (off, off + 2, off + 3)]
    tree = BVHTree.FromPolygons(P, I, all_triangles=True); cast = tree.ray_cast
    dirs = []
    for i in range(rays):
        r = math.sqrt((i + 0.5) / rays) * 0.95; a = i * 2.39996; dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r)))
    cache = {}
    for gname in groups:
        for n, b in S['groups'].get(gname, {}).items():
            if skip(n) or not b.f: continue
            V = np.array(b.v); N = np.array(b.n); ao = np.ones(len(V))
            keys = np.concatenate([np.round(V / cell), np.round(N * 2.5)], 1).astype(np.int64).tolist()
            for k, key in enumerate(keys):
                key = tuple(key); v = cache.get(key)
                if v is None:
                    nx, ny, nz = N[k]
                    if abs(ny) < 0.9: tx, ty, tz = -nz, 0.0, nx
                    else: tx, ty, tz = 0.0, nz, -ny
                    l = math.sqrt(tx * tx + ty * ty + tz * tz) or 1; tx, ty, tz = tx / l, ty / l, tz / l
                    bx, by, bz = ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx
                    e = dist * 0.015; o = (V[k, 0] + nx * e, V[k, 1] + ny * e, V[k, 2] + nz * e); occ = 0.0
                    for a, c, d in dirs:
                        h = cast(o, (a * tx + c * bx + d * nx, a * ty + c * by + d * ny, a * tz + c * bz + d * nz), dist)
                        if h[0] is not None: occ += 1 - 0.7 * (h[3] / dist) ** 1.5
                    v = cache[key] = 1 - strength * occ / rays
                ao[k] = v
            b.c = (np.array(b.c) * np.stack([ao, ao, np.minimum(1, ao * (1.05 - 0.05 * ao))], 1)).tolist()
    print(f'[ball] occlusion traced at {len(cache)} points')
