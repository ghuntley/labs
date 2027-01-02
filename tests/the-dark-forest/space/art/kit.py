# Hard-surface modelling kit, adapted from tests/xwing/art. Game space: y up, +z forward.
import math
import numpy as np

def V(*a):
    return np.array(a if len(a) > 1 else a[0], dtype=np.float64)

def norm(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)

def rot(axis, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    if axis == 'x': return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], float)
    if axis == 'y': return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], float)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float)

def frame(o, ex, ey, ez=None):
    """3x4 transform whose columns are the given axes."""
    ex, ey = norm(ex), norm(ey)
    ez = norm(np.cross(ex, ey)) if ez is None else norm(ez)
    return np.column_stack([ex, ey, ez, V(o)])

def T(x=0, y=0, z=0):
    return np.column_stack([np.eye(3), V(x, y, z)])

def RT(R, t=(0, 0, 0)):
    return np.column_stack([R, V(t)])

def mul(A, B):
    return np.column_stack([A[:, :3] @ B[:, :3], A[:, :3] @ B[:, 3] + A[:, 3]])

def apply(M, p):
    return np.asarray(p, float) @ M[:, :3].T + M[:, 3]


def chamfer(pts, r, seg=1):
    """Round or cut the corners of a closed 2D polygon."""
    P = np.asarray(pts, float); n = len(P); out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        ri = r[i] if hasattr(r, '__len__') else r
        da, dc = a - b, c - b
        la, lc = np.linalg.norm(da), np.linalg.norm(dc)
        if ri <= 0 or la < 1e-9 or lc < 1e-9:
            out.append(b); continue
        d = min(ri, la * 0.45, lc * 0.45)
        p, q = b + da / la * d, b + dc / lc * d
        for k in range(seg + 1):
            t = k / seg
            out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    return np.array(out)


def area2(P):
    P = np.asarray(P, float)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def inset(P, d):
    """Offset a CCW polygon inward by d (mitred)."""
    P = np.asarray(P, float)
    e0 = norm(P - np.roll(P, 1, 0)); e1 = norm(np.roll(P, -1, 0) - P)
    n0 = np.column_stack([-e0[:, 1], e0[:, 0]]); n1 = np.column_stack([-e1[:, 1], e1[:, 0]])
    m = norm(n0 + n1)
    k = np.clip((m * n1).sum(1), 0.35, 1)
    return P + m * (d / k)[:, None]


def earclip(P):
    P = np.asarray(P, float); idx = list(range(len(P))); tris = []
    if area2(P) < 0: idx.reverse()
    def cross(a, b, c): return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1; n = len(idx); done = False
        for i in range(n):
            ia, ib, ic = idx[i - 1], idx[i], idx[(i + 1) % n]
            a, b, c = P[ia], P[ib], P[ic]
            if cross(a, b, c) <= 1e-12: continue
            ok = True
            for j in idx:
                if j in (ia, ib, ic): continue
                p = P[j]
                if cross(a, b, p) >= 0 and cross(b, c, p) >= 0 and cross(c, a, p) >= 0: ok = False; break
            if ok:
                tris.append((ia, ib, ic)); idx.pop(i); done = True; break
        if not done:
            # degenerate remainder: fan it
            for i in range(1, len(idx) - 1): tris.append((idx[0], idx[i], idx[i + 1]))
            return tris
    if len(idx) == 3: tris.append(tuple(idx))
    return tris


class Part:
    def __init__(s, v, f, mat, smooth=40):
        s.v = np.asarray(v, float).reshape(-1, 3); s.f = [tuple(x) for x in f]
        s.mat = mat if isinstance(mat, list) else [mat] * len(s.f)
        s.smooth = smooth; s.group = 0; s.lod = 0; s.uvs = 1.0
        s.closed = True; s.twin = None


class Model:
    def __init__(s, detail=1.0):
        s.parts = []; s.group = 0; s.M = T(); s.detail = detail; s.lod = 0; s.uvs = 1.0
        s.rng = np.random.default_rng(7)
        s.marks = {}

    def add(s, part):
        part.v = apply(s.M, part.v)
        if np.linalg.det(s.M[:, :3]) < 0: part.f = [f[::-1] for f in part.f]
        part.group = s.group; part.lod = s.lod; part.uvs = s.uvs
        if s.detail < 1 and s.lod: return part
        s.parts.append(part); return part

    def seg(s, n, lo=6):
        return max(lo, int(round(n * (1 if s.detail >= 1 else 0.45))))

    # ---------------------------------------------------------------- loft
    def loft(s, rings, mat, cap0=True, cap1=True, closed=True, smooth=40, capmat=None, mats=None, flip=False):
        """Skin a list of rings. Rings run CCW when looking from the last ring to the first."""
        R = [np.asarray(r, float) for r in rings]; n = len(R[0]); m = len(R)
        v = np.concatenate(R); f = []; fm = []
        for i in range(m - 1):
            for j in range(n if closed else n - 1):
                a, b = i * n + j, i * n + (j + 1) % n
                f.append((a, b, b + n, a + n))
                fm.append(mats(i, j) if mats else mat)
        cm = capmat or mat
        if closed and cap0: f.append(tuple(range(n))[::-1]); fm.append(cm)
        if closed and cap1: f.append(tuple(range((m - 1) * n, m * n))); fm.append(cm)
        p = Part(v, f, fm, smooth)
        if closed and (cap0 or cap1 or m > 1):
            if volume(p) < 0 and closed: p.f = [q[::-1] for q in p.f]
        if flip: p.f = [q[::-1] for q in p.f]
        p.closed = closed
        return s.add(p)

    # ---------------------------------------------------------------- lathe
    def lathe(s, prof, mat, c=(0, 0, 0), axis='z', seg=24, a0=0, a1=360, smooth=50, mats=None, sx=1, sy=1, capside=False):
        """prof: [(t, r)] along the axis. Outward faces when t increases along the outside."""
        full = abs(a1 - a0) >= 360
        seg = s.seg(seg)
        k = seg if full else seg + 1
        ang = np.radians(np.linspace(a0, a1, seg + 1))[:k]
        rings = []
        for (t, r) in prof:
            u, w = np.cos(ang) * r * sx, np.sin(ang) * r * sy
            tt = np.full(k, float(t))
            if axis == 'z': ring = np.column_stack([u, w, tt])
            elif axis == 'x': ring = np.column_stack([tt, u, w])
            else: ring = np.column_stack([w, tt, u])
            rings.append(ring + V(c))
        n = k; m = len(rings); v = np.concatenate(rings); f = []; fm = []
        for i in range(m - 1):
            if abs(prof[i][1]) < 1e-9 and abs(prof[i + 1][1]) < 1e-9: continue
            for j in range(seg):
                a, b = i * n + j, i * n + (j + 1) % n
                f.append((a, b, b + n, a + n)); fm.append(mats[i] if mats else mat)
        if capside and not full:
            f.append(tuple(i * n for i in range(m))[::-1]); fm.append(mat)
            f.append(tuple(i * n + n - 1 for i in range(m))); fm.append(mat)
        p = Part(v, f, fm, smooth); p.closed = full
        return s.add(p)

    def cyl(s, a, b, r, mat, seg=12, r1=None, bev=0.0, caps=True):
        a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d)
        r1 = r if r1 is None else r1
        prof = [(0, 0)] if caps else []
        if bev and s.detail >= 1: prof += [(0, r - bev), (bev, r), (L - bev, r1), (L, r1 - bev)]
        else: prof += [(0, r), (L, r1)]
        if caps: prof += [(L, 0)]
        ez = d / L; up = V(0, 1, 0) if abs(ez[1]) < 0.9 else V(1, 0, 0)
        ex = norm(np.cross(up, ez)); ey = np.cross(ez, ex)
        M0 = s.M; s.M = mul(M0, frame(a, ex, ey, ez))
        p = s.lathe(prof, mat, seg=seg); s.M = M0
        return p

    def sphere(s, c, r, mat, seg=16, rings=8, sc=(1, 1, 1), a0=-90, a1=90, axis='y'):
        prof = [(r * math.sin(math.radians(a0 + (a1 - a0) * i / rings)), max(0, r * math.cos(math.radians(a0 + (a1 - a0) * i / rings)))) for i in range(rings + 1)]
        if axis == 'y': return s.lathe(prof, mat, c, 'y', seg, smooth=80, sx=sc[2], sy=sc[0])
        if axis == 'z': return s.lathe(prof, mat, c, 'z', seg, smooth=80, sx=sc[0], sy=sc[1])
        return s.lathe(prof, mat, c, 'x', seg, smooth=80, sx=sc[1], sy=sc[2])

    # ---------------------------------------------------------------- prism
    def prism(s, poly, h, mat, M=None, bev=0.02, top=1.0, side=None, bottom=True, topmat=None, h0=0.0, shift=(0, 0), bev0=None):
        """Extrude a 2D polygon (in local xy) along local +z from h0 to h0+h."""
        P = np.asarray(poly, float)
        if area2(P) < 0: P = P[::-1]
        if s.detail < 1: bev = 0
        b0 = (bev if bottom else 0) if bev0 is None else (bev0 if s.detail >= 1 else 0)
        c = P.mean(0)
        Q = c + (P - c) * top + V(shift)
        def ring(A, z): return np.column_stack([A, np.full(len(A), z)])
        rings = []
        if b0 > 0: rings += [ring(inset(P, b0), h0), ring(P, h0 + b0)]
        else: rings += [ring(P, h0)]
        if bev > 0: rings += [ring(Q, h0 + h - bev), ring(inset(Q, bev), h0 + h)]
        else: rings += [ring(Q, h0 + h)]
        n = len(P); m = len(rings); v = np.concatenate(rings); f = []; fm = []
        for i in range(m - 1):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n
                f.append((a, b, b + n, a + n)); fm.append(side or mat)
        for t in earclip(Q): f.append(tuple((m - 1) * n + i for i in t)); fm.append(topmat or mat)
        if bottom:
            for t in earclip(P): f.append(t[::-1]); fm.append(mat)
        if M is not None: v = apply(M, v)
        p = Part(v, f, fm, 35)
        if M is not None and np.linalg.det(M[:, :3]) < 0: p.f = [q[::-1] for q in p.f]
        return s.add(p)

    def slab(s, poly, y0, y1, mat, **k):
        """Prism from an (x, z) outline, extruded upward."""
        M = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0]], float)
        # local (x, y, z) -> (x, z, y): mirrored, prism() fixes winding
        return s.prism(poly, y1 - y0, mat, M=M, h0=y0, **k)

    def fin(s, poly, x0, x1, mat, **k):
        """Prism from a (z, y) outline, extruded along +x."""
        M = np.array([[0, 0, -1, 0], [0, 1, 0, 0], [1, 0, 0, 0]], float)
        return s.prism(poly, x1 - x0, mat, M=M, h0=-x1, **k)

    def box(s, c, size, mat, bev=0.02, R=None, top=1.0, bottom=True, **k):
        """Chamfered box; `top` tapers the +y face."""
        sx, sy, sz = size
        P = [(-sx / 2, -sz / 2), (sx / 2, -sz / 2), (sx / 2, sz / 2), (-sx / 2, sz / 2)]
        bev = min(bev, sx * 0.3, sy * 0.3, sz * 0.3)
        # local x->x, y->-z, z->y
        B = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
        if R is not None: B = R @ B
        return s.prism(P, sy, mat, M=RT(B, c), bev=bev, top=top, bottom=bottom, h0=-sy / 2, **k)

    def tube(s, path, r, mat, seg=8, caps=True):
        P = np.asarray(path, float); seg = s.seg(seg, 4)
        d = norm(np.gradient(P, axis=0))
        up = V(0, 1, 0) if abs(d[0][1]) < 0.9 else V(1, 0, 0)
        ex = norm(np.cross(up, d[0])); rings = []
        ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
        for i, p in enumerate(P):
            ex = norm(ex - d[i] * ex.dot(d[i])); ey = np.cross(d[i], ex)
            ri = r[i] if hasattr(r, '__len__') else r
            rings.append(p + ri * (np.cos(ang)[:, None] * ex + np.sin(ang)[:, None] * ey))
        return s.loft(rings, mat, caps, caps, smooth=70)

    def quad(s, pts, mat, double=False):
        p = Part(pts, [tuple(range(len(pts)))], mat); p.closed = False
        s.add(p)
        if double:
            q = Part(pts, [tuple(range(len(pts)))[::-1]], mat); q.closed = False; s.add(q)
        return p

    def greeble(s, M, w, l, hmax, mats, n=20, seed=1, bev=0.012, pipes=0.3, fill=1.0):
        """Scatter machinery over a w x l rectangle in local xz, growing +y."""
        rng = np.random.default_rng(seed)
        M0, l0, u0 = s.M, s.lod, s.uvs
        s.M = mul(M0, M); s.lod = 1; s.uvs = min(u0, 0.6)
        if s.detail >= 1:
            # coarse blocks on a jittered grid, then pipes
            cols = max(1, int(round(math.sqrt(n * w / l)))); rows = max(1, int(round(n / cols)))
            cw, cl = w / cols, l / rows
            for i in range(cols):
                for j in range(rows):
                    if rng.random() > fill: continue
                    cx = -w / 2 + (i + 0.5) * cw; cz = -l / 2 + (j + 0.5) * cl
                    mat = mats[rng.integers(len(mats))]
                    kind = rng.random()
                    if kind < pipes:
                        r = min(cw, cl) * rng.uniform(0.18, 0.34)
                        s.cyl((cx, r, cz - cl * 0.5), (cx, r, cz + cl * 0.5), r, mat, seg=8, caps=False)
                        if rng.random() < 0.6:
                            s.cyl((cx, r, cz - cl * 0.12), (cx, r, cz + cl * 0.12), r * 1.3, mats[rng.integers(len(mats))], seg=8)
                    elif kind < pipes + 0.15:
                        r = min(cw, cl) * rng.uniform(0.25, 0.42); h = hmax * rng.uniform(0.4, 1)
                        s.cyl((cx, 0, cz), (cx, h, cz), r, mat, seg=10, bev=bev)
                    else:
                        bw, bl = cw * rng.uniform(0.55, 0.95), cl * rng.uniform(0.55, 0.95); h = hmax * rng.uniform(0.25, 0.9)
                        ox, oz = (cw - bw) * rng.uniform(-.5, .5), (cl - bl) * rng.uniform(-.5, .5)
                        s.box((cx + ox, h / 2, cz + oz), (bw, h, bl), mat, bev=bev, bottom=False)
                        if rng.random() < 0.45:
                            h2 = hmax * rng.uniform(0.15, 0.35)
                            s.box((cx + ox, h + h2 / 2, cz + oz), (bw * 0.5, h2, bl * rng.uniform(0.3, 0.7)), mats[rng.integers(len(mats))], bev=0, bottom=False)
        s.M, s.lod, s.uvs = M0, l0, u0

    def mirror_x(s, start):
        """Duplicate parts added since `start` across x=0."""
        out = []
        for p in s.parts[start:]:
            q = Part(p.v * V(-1, 1, 1), [f[::-1] for f in p.f], list(p.mat), p.smooth)
            q.group, q.lod, q.uvs, q.closed = p.group, p.lod, p.uvs, p.closed; q.twin = p
            out.append(q)
        s.parts += out
        return out


def volume(p):
    v = p.v - p.v.mean(0); tot = 0.0
    for f in p.f:
        a = v[f[0]]
        for i in range(1, len(f) - 1):
            tot += np.dot(a, np.cross(v[f[i]], v[f[i + 1]]))
    return tot


def bez(pts, n=8):
    """Catmull-Rom through points."""
    P = np.asarray(pts, float); P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(P[-2]); return np.array(out)


def triangulate(p):
    """Return triangles (k,3) and per-corner normals (k,3,3) with angle smoothing, plus face ids."""
    v = p.v
    # weld coincident vertices for normal smoothing
    key = np.round(v * 2000).astype(np.int64)
    _, wid = np.unique(key, axis=0, return_inverse=True); wid = wid.reshape(-1)
    fn, fa, tris, fid = [], [], [], []
    for i, f in enumerate(p.f):
        P = v[list(f)]
        nrm = np.zeros(3)
        Q = np.roll(P, -1, 0)
        nrm = np.array([((P[:, 1] - Q[:, 1]) * (P[:, 2] + Q[:, 2])).sum(), ((P[:, 2] - Q[:, 2]) * (P[:, 0] + Q[:, 0])).sum(), ((P[:, 0] - Q[:, 0]) * (P[:, 1] + Q[:, 1])).sum()])
        a = np.linalg.norm(nrm); fn.append(nrm / a if a > 1e-12 else nrm); fa.append(a)
        if a < 1e-10: continue
        if len(f) == 3: tt = [(0, 1, 2)]
        elif len(f) == 4:
            tt = [(0, 1, 2), (0, 2, 3)]
        else:
            ax = np.argmax(np.abs(nrm)); o = [k for k in range(3) if k != ax]
            P2 = P[:, o]
            tt = earclip(P2)
            if area2(P2) < 0: tt = [t[::-1] for t in tt]
        for t in tt:
            w = [wid[f[k]] for k in t]
            if w[0] == w[1] or w[1] == w[2] or w[0] == w[2]: continue
            tris.append([f[k] for k in t]); fid.append(i)
    fn = np.array(fn); fa = np.array(fa)
    adj = {}
    for i, f in enumerate(p.f):
        if fa[i] < 1e-10: continue
        for w in set(wid[list(f)]): adj.setdefault(w, []).append(i)
    cosl = math.cos(math.radians(p.smooth)); cache = {}
    N = np.zeros((len(tris), 3, 3))
    for ti, (t, i) in enumerate(zip(tris, fid)):
        for k in range(3):
            ck = (wid[t[k]], i)
            n = cache.get(ck)
            if n is None:
                js = adj[ck[0]]; F = fn[js]; ok = F @ fn[i] > cosl
                n = norm((F[ok] * fa[js][ok][:, None]).sum(0)); cache[ck] = n
            N[ti, k] = n
    return np.array(tris, int).reshape(-1, 3), N, np.array(fid, int)
