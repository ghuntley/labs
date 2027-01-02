# Hard-surface assembly: material ids, per-part tone, occlusion baked in Blender.
import os, math, subprocess
import numpy as np
from kit import *
from tex import write_model, fbm, vnoise

MAT = {'hull': 0, 'grey': 1, 'dark': 2, 'accent': 3, 'glow': 4, 'lamp': 5, 'mirror': 6}
here = os.path.dirname(os.path.abspath(__file__))


class Cap(Model):
    def __init__(s, seed=3):
        super().__init__(); s.rng = np.random.default_rng(seed)
        s.tone = 0.5; s.em = 0.3; s.vary = 0.25; s.sub = 0; s.low = False
        s.hard = []; s.engines = []

    def add(s, part):
        p = super().add(part)
        p.tone = float(np.clip(s.tone + s.rng.uniform(-1, 1) * s.vary, 0, 1)); p.em = s.em; p.sub = s.sub
        return p

    def blk(s, c, size, mat='hull', taper=1.0, R=None, bottom=False, shift=(0, 0)):
        """Cheap flat box (10 triangles)."""
        sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
        tx, tz = (taper, taper) if np.isscalar(taper) else taper
        ox, oz = shift
        v = np.array([(-sx, -sy, -sz), (sx, -sy, -sz), (sx, -sy, sz), (-sx, -sy, sz),
                      (-sx * tx + ox, sy, -sz * tz + oz), (sx * tx + ox, sy, -sz * tz + oz), (sx * tx + ox, sy, sz * tz + oz), (-sx * tx + ox, sy, sz * tz + oz)])
        f = [(4, 7, 6, 5), (3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4)]
        if bottom: f.append((0, 1, 2, 3))
        small = min(size); wear = None
        if mat not in ('lamp', 'glow', 'mirror') and small > (1.5 if not s.lod else 6):
            # micro-bevel: chamfer the top rim and the upright corners
            b = min(small * 0.12, 2.5)
            def octo(Q):
                o = []
                for i in range(4):
                    p, a, c2 = Q[i], Q[i - 1], Q[(i + 1) % 4]
                    o += [p + norm(a - p) * b, p + norm(c2 - p) * b]
                return np.array(o)
            top = v[4:]; ctr = top.mean(0); lo = v[:4]
            mid = top + (lo - top) / np.maximum(np.linalg.norm(lo - top, axis=1, keepdims=True), 1e-6) * b
            cap = np.array([p + norm(ctr - p) * b * 1.3 for p in top])
            rings = [octo(lo), octo(mid), octo(cap)]
            if bottom: rings = [octo(np.array([p + norm(lo.mean(0) - p) * b * 1.3 for p in lo])), octo(lo + (top - lo) / np.maximum(np.linalg.norm(lo - top, axis=1, keepdims=True), 1e-6) * b)] + rings[1:]
            v = np.concatenate(rings); f = []
            for r in range(len(rings) - 1):
                for j in range(8): f.append((r * 8 + j, r * 8 + (j + 1) % 8, (r + 1) * 8 + (j + 1) % 8, (r + 1) * 8 + j))
            f.append(tuple(range(len(v) - 8, len(v))))
            if bottom: f.append(tuple(range(8)))
            if volume(Part(v, f, mat)) < 0: f = [q[::-1] for q in f]
            wear = 1.0
        if R is not None: v = v @ np.asarray(R).T
        v = v + V(c)
        p = s.add(Part(v, f, mat, 1))
        if wear: p.wear = wear
        return p

    def cyl(s, a, b, r, mat, seg=12, r1=None, bev=0.0, caps=True):
        if not bev and caps and r > 4 and mat not in ('lamp', 'glow', 'mirror'):
            L = np.linalg.norm(V(b) - V(a)); bev = min(r * 0.1, L * 0.2, 2.0)
        return super().cyl(a, b, r, mat, seg, r1, bev, caps)

    def clutter(s, n, size, seed=0):
        """Procedural clutter and silhouette detail: fittings, vents and masts grown on exposed hull faces."""
        rng = np.random.default_rng(seed); cand = []
        for p in s.parts:
            if p.lod or len(p.f) < 4: continue
            for i, f in enumerate(p.f):
                if p.mat[i] not in ('hull', 'grey') or len(f) != 4: continue
                Q = p.v[list(f)]; nrm = np.cross(Q[2] - Q[0], Q[3] - Q[1]); a = np.linalg.norm(nrm) / 2
                if a > size * size * 1.5: cand.append((Q.mean(0), nrm / (2 * a), a, norm(Q[1] - Q[0])))
        if not cand: return
        w = np.array([c[2] for c in cand]); w /= w.sum()
        l0 = s.lod; s.lod = 1; M0 = s.M; s.M = T()
        for k in rng.choice(len(cand), n, p=w):
            c, up, a, fw = cand[k]; fw = norm(fw - up * (fw @ up)); sd = np.cross(up, fw); R = np.column_stack([sd, up, fw])
            z = size * rng.uniform(0.5, 1.3); r = rng.random()
            if r < 0.12: s.cyl(c - up * z * 0.2, c + up * z * rng.uniform(2, 4), z * 0.08, 'dark', seg=5, r1=z * 0.03, caps=False)
            elif r < 0.3: s.cyl(c - fw * z * 1.5 + up * z * 0.15, c + fw * z * 1.5 + up * z * 0.15, z * 0.18, 'grey', seg=6, caps=False)
            elif r < 0.36:
                e0 = s.em; s.em = 0.8; s.blk(c, (z * 0.4, z * 0.4, z * 0.4), 'lamp', R=R); s.em = e0
            else: s.blk(c + up * z * 0.1, (z, z * rng.uniform(0.3, 0.7), z * rng.uniform(1, 2.4)), ['hull', 'grey', 'dark'][rng.integers(3)], (0.85, 0.9), R=R)
        s.lod = l0; s.M = M0

    def mirror_x(s, start):
        src = s.parts[start:]
        out = super().mirror_x(start)
        for a, b in zip(src, out): b.tone, b.em, b.sub = a.tone, a.em, a.sub
        return out

    def city(s, M, w, l, hmax, n, seed, mats=('hull', 'hull', 'grey', 'grey', 'dark'), fill=0.8, inside=None, lamps=0.04, big=0.12):
        """Dense machinery over a w x l patch in local xz, growing +y."""
        rng = np.random.default_rng(seed); M0 = s.M; l0 = s.lod
        s.M = mul(M0, M)
        cols = max(1, int(round(math.sqrt(n * w / l)))); rows = max(1, int(round(n / cols)))
        cw, cl = w / cols, l / rows
        for i in range(cols):
            for j in range(rows):
                if rng.random() > fill: continue
                cx = -w / 2 + (i + 0.5) * cw; cz = -l / 2 + (j + 0.5) * cl
                if inside is not None and not inside(apply(s.M, V(cx, 0, cz))): continue
                mat = mats[rng.integers(len(mats))]; k = rng.random()
                isbig = rng.random() < big
                s.lod = 0 if isbig else 1
                bw, bl = cw * rng.uniform(0.5, 1.0), cl * rng.uniform(0.5, 1.3)
                h = hmax * (rng.uniform(0.6, 1.3) if isbig else rng.uniform(0.15, 0.7))
                if k < 0.12:   # pipe run
                    r = min(cw, cl) * 0.22
                    s.cyl((cx, r * 0.8, cz - cl), (cx, r * 0.8, cz + cl), r, 'grey', seg=6, caps=False)
                elif k < 0.2:
                    r = min(cw, cl) * rng.uniform(0.25, 0.45)
                    s.cyl((cx, -h * 0.3, cz), (cx, h, cz), r, mat, seg=8)
                elif k < 0.2 + lamps:
                    e0 = s.em; s.em = rng.uniform(0.3, 1)
                    s.blk((cx, h * 0.2, cz), (bw * 0.5, h * 0.5, bl * 0.25), 'lamp'); s.em = e0
                else:
                    tp = (rng.uniform(0.6, 1), rng.uniform(0.7, 1)) if rng.random() < 0.4 else 1.0
                    s.blk((cx, h * 0.35, cz), (bw, h * 1.3, bl), mat, tp)
                    if rng.random() < 0.35 and s.lod:
                        s.blk((cx + bw * 0.1, h * 1.15, cz), (bw * 0.5, h * 0.4, bl * 0.5), mats[rng.integers(len(mats))])
        s.M = M0; s.lod = l0

    def engine(s, c, r, L, seg=20, glow=True):
        x, y, z = c
        prof = [(z - L, r * 0.8), (z - L * 0.5, r * 0.85), (z - L * 0.45, r * 0.95), (z - L * 0.3, r * 0.95), (z - L * 0.25, r * 0.88), (z, r * 1.08), (z, r * 0.98), (z - L * 0.35, r * 0.6), (z - L * 0.4, 0)]
        s.lathe(prof, 'grey', (x, y, 0), 'z', seg, mats=['grey', 'hull', 'hull', 'grey', 'grey', 'dark', 'dark', 'glow' if glow else 'dark'])
        s.engines.append([round(x, 1), round(y, 1), round(z, 1), round(r, 1)])

    def hp(s, kind, p, r, n=(0, 1, 0)):
        s.hard.append({'k': kind, 'p': [round(float(v), 1) for v in p], 'r': r, 'n': list(n)})


def R3(P, z): P = np.asarray(P, float); return np.column_stack([P, np.full(len(P), z)])
def sym(P):  # right half (x>=0) from top centre to bottom centre -> closed ring
    P = [tuple(p) for p in P]; return P + [(-x, y) for x, y in P[::-1] if x > 1e-6]


def terrace(m, outline, y0, y1, mat='hull', taper=0.94, shift=(0, 0), side=None, bev=2.0):
    return m.slab(outline, y0, y1, mat, bev=bev, top=taper, side=side, bottom=False, shift=shift)


def wedge_outline(z0, z1, w0, w1, notch=0):
    P = [(w0, z0), (w1, z1), (-w1, z1), (-w0, z0)] if w0 > 0 else [(0, z0), (w1, z1), (-w1, z1)]
    return P


# ------------------------------------------------------------------ assembly
def subdivide(Vt, Nt, attrs, maxlen):
    """Split long edges (midpoint of the longest edge) so vertex AO has support."""
    outV, outN, outA = [], [], []
    stack = [(Vt[i], Nt[i], attrs[i]) for i in range(len(Vt))]
    while stack:
        v, n, a = stack.pop()
        L = [np.linalg.norm(v[(k + 1) % 3] - v[k]) for k in range(3)]
        k = int(np.argmax(L))
        if L[k] <= maxlen or maxlen <= 0:
            outV.append(v); outN.append(n); outA.append(a); continue
        i0, i1, i2 = k, (k + 1) % 3, (k + 2) % 3
        mv = (v[i0] + v[i1]) / 2; mn = norm(n[i0] + n[i1])
        stack.append((np.array([v[i0], mv, v[i2]]), np.array([n[i0], mn, n[i2]]), a))
        stack.append((np.array([mv, v[i1], v[i2]]), np.array([mn, n[i1], n[i2]]), a))
    return np.array(outV), np.array(outN), np.array(outA)


def assemble(m):
    Vs, Ns, As = [], [], []
    for p in m.parts:
        t, n, fid = triangulate(p)
        if not len(t): continue
        v = p.v[t]
        a = np.array([(MAT[p.mat[f]], p.tone, p.em, p.lod, 0.0) for f in fid])
        # edge wear gathers on chamfers: faces that lean between the part's main axes
        fn = norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])); ar = np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1)
        if p.smooth <= 40 and len(fn) > 12:
            big = fn[np.argsort(-ar)[:12]]; lean = np.abs(fn @ big.T).max(1)
            a[:, 4] = ((lean < 0.93) & (ar < np.median(ar) * 3)).astype(float)
        if p.sub: v, n, a = subdivide(v, n, a, p.sub)
        Vs.append(v); Ns.append(n); As.append(a)
    return np.concatenate(Vs), np.concatenate(Ns), np.concatenate(As)


def bake_ao(V_, N_, radius, work, name, rays=16, occ=None):
    src, dst = f'{work}/{name}_ao.npz', f'{work}/{name}_ao.npy'
    np.savez(src, V=V_, N=N_, occ=np.ones(len(V_), bool) if occ is None else occ)
    subprocess.run(['blender', '-b', '--python-exit-code', '1', '--python', os.path.join(here, 'ao.py'), '--', src, dst, str(radius), str(rays)], check=True, stdout=subprocess.DEVNULL)
    return np.load(dst)


def pack(V_, N_, A, ao):
    k = len(V_)
    key = np.column_stack([np.round(V_.reshape(-1, 3) * 20), np.round(N_.reshape(-1, 3) * 20)]).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    avg = np.bincount(inv, ao.ravel()) / np.bincount(inv)
    ao = np.round(avg[inv].reshape(-1, 3) * 48) / 48
    uv = np.zeros((k, 3, 2)); uv[..., 0] = ao; uv[..., 1] = np.round(A[:, 2:3] * 8) / 8
    ex = np.zeros((k, 3, 2), np.uint8); ex[..., 0] = np.round(A[:, 1:2] * 32) * 7; ex[..., 1] = np.round(A[:, 4:5] * 255)
    return (V_, N_, uv, A[:, 0].astype(int), ex)


# ------------------------------------------------------------------ asteroids
def icosphere(n):
    t = (1 + 5 ** 0.5) / 2
    v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    v = [norm(np.array(p, float)) for p in v]
    for _ in range(n):
        cache = {}; nf = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: cache[k] = len(v); v.append(norm(v[a] + v[b]))
            return cache[k]
        for a, b, c in f:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a); nf += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        f = nf
    return np.array(v), np.array(f)


def rock_shape(d, seed):
    rng = np.random.default_rng(seed); o = rng.uniform(0, 50, 3)
    r = 1 + (fbm(d * 0.9 + o, 3) - 0.5) * 1.1
    rid = 1 - np.abs(fbm(d * 1.8 + o + 9, 4) * 2 - 1); r += (rid - 0.75) * 0.3
    r += (fbm(d * 5 + o, 3) - 0.5) * 0.16
    # planar fractures
    for _ in range(11):
        n = norm(rng.normal(size=3)); c = rng.uniform(0.6, 0.85); dp = d @ n
        lim = c / np.maximum(dp, 1e-3); r = np.where(dp > 0.1, np.minimum(r, lim + (r - 1) * 0.35), r)
    cav = np.zeros(len(d))
    for _ in range(14):
        n = norm(rng.normal(size=3)); s = rng.uniform(0.12, 0.45)
        q = np.arccos(np.clip(d @ n, -1, 1)) / s
        bowl = np.where(q < 1, (q * q - 1) * 0.45, 0) + 0.12 * np.exp(-((q - 1) / 0.25) ** 2)
        r += bowl * s; cav += np.clip(-bowl, 0, 1) * 1.5
    return r, cav


def rocks(work, out):
    meshes = []
    shapes = [(1.25, 0.85, 1.0), (1.0, 0.9, 1.1), (1.5, 0.75, 0.9), (1.0, 1.0, 0.95)]
    for i, sc in enumerate(shapes):
        for lvl in (4, 2):
            d, f = icosphere(lvl)
            r, cav = rock_shape(d, 50 + i)
            p = d * r[:, None] * np.array(sc)
            p /= np.sqrt((p ** 2).sum(1).mean())  # rms radius 1
            fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
            vn = np.zeros_like(p)
            for k in range(3): np.add.at(vn, f[:, k], fn)
            vn = norm(vn)
            ao = np.clip(1 - cav * 0.8 - np.clip(1 - r, 0, 1) * 1.2, 0.3, 1)
            uv = np.zeros((len(p), 2)); uv[:, 0] = ao
            meshes.append((p[f], vn[f], uv[f], np.zeros(len(f), int)))
    write_model(f'{out}/rocks.bin', meshes, {'n': len(shapes)})


