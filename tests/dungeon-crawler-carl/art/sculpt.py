"""Python front end for the SDF sculpt kernel (adapted from tests/orc-gladiators/art).
Retopology and occlusion go through Blender (blend.py)."""
import ctypes, os, math, json, struct, subprocess, gzip, hashlib
import numpy as np
from contextlib import contextmanager

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('ART_WORK', '/tmp/dcc/art')
os.makedirs(WORK, exist_ok=True)
_lib = None


def lib():
    global _lib
    if _lib is None:
        src = os.path.join(HERE, 'sculpt.cpp')
        tag = hashlib.md5(open(src, 'rb').read()).hexdigest()[:10]
        so = os.path.join(WORK, f'libsculpt-{tag}.so')
        if not os.path.exists(so):
            subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', '-shared', '-fPIC', src, '-o', so], check=True)
        _lib = ctypes.CDLL(so)
    return _lib


def fp(a): return np.ascontiguousarray(a, np.float32)
def ptr(a): return a.ctypes.data_as(ctypes.c_void_p)
F = ctypes.c_float

T = dict(ell=0, cone=1, box=2, cyl=3, torus=4, poly=5, plane=6, begin=7, end=8)
O = dict(add=0, sub=1, int=2, paint=3)
K = dict(skin=0, metal=1, leather=2, cloth=3, bone=4, hair=5, wood=6, stone=7, glow=8, chitin=9, mail=10, eye=11, fur=12, flat=13, rope=14, gem=15, tortie=16, scale=17, sequin=18, plaid=19, vein=20, stripe=21, furz=22)


def hexc(c):
    if isinstance(c, str):
        c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)


def rot(rx=0, ry=0, rz=0):
    """Local->world rotation from degrees, applied X then Y then Z."""
    x, y, z = map(math.radians, (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def frame(axis, hint=(0, 0, 1)):
    """Local->world with local Y along axis and local Z toward hint."""
    y = np.array(axis, float); y /= np.linalg.norm(y)
    h = np.array(hint, float)
    if abs(np.dot(h / np.linalg.norm(h), y)) > 0.98: h = np.array([1., 0, 0]) if abs(y[0]) < 0.9 else np.array([0, 1., 0])
    x = np.cross(y, h); x /= np.linalg.norm(x)
    z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def A(v): return np.array(v, float)


class Sculpt:
    def __init__(self, mats=None, bones=None):
        self.prims, self.pv = [], []
        self.mats = mats if mats is not None else {}
        self.bones = bones if bones is not None else []
        self.mat, self.bone, self.k, self.soft = 0, -1, 0.02, 0.004
        self.stack = []
        self.xf = [(np.eye(3), np.zeros(3), 1.0)]

    # -- state
    def material(self, name, kind, col, col2=None, rough=0.6, metal=0.0, scale=100, bump=0.3, emit=0.0, wear=0.5, skin=0.0):
        if name not in self.mats:
            c1 = hexc(col); c2 = hexc(col2) if col2 else c1
            self.mats[name] = (len(self.mats), [*c1, *c2, rough, metal, K[kind], scale, bump, emit, wear, skin])
        return self.mats[name][0]

    def use(self, mat=None, bone=None, k=None, soft=None):
        if mat is not None: self.mat = self.mats[mat][0] if isinstance(mat, str) else mat
        if bone is not None: self.bone = self.bones.index(bone) if isinstance(bone, str) else bone
        if k is not None: self.k = k
        if soft is not None: self.soft = soft
        return self

    @contextmanager
    def at(self, pos=(0, 0, 0), R=None, s=1.0):
        R0, t0, s0 = self.xf[-1]
        R = np.eye(3) if R is None else (rot(*R) if isinstance(R, tuple) else R)
        self.xf.append((R0 @ R, t0 + R0 @ (A(pos) * s0), s0 * s))
        try: yield
        finally: self.xf.pop()

    def W(self, p):
        R0, t0, s0 = self.xf[-1]
        return t0 + R0 @ (A(p) * s0)

    def _push(self, typ, c, R, a, ext, op='add', k=None, mat=None, bone=None, soft=None, lohi=None):
        R0, t0, s0 = self.xf[-1]
        c = t0 + R0 @ (A(c) * s0); Rw = R0 @ R
        a = list(a) + [0] * (8 - len(a))
        if mat is None: m = self.mat if op in ('add', 'paint') else -1
        else: m = self.mats[mat][0] if isinstance(mat, str) else mat
        b = self.bone if bone is None else (self.bones.index(bone) if isinstance(bone, str) else bone)
        if lohi is None:
            e = np.abs(Rw) @ A(ext)
            lo, hi = c - e, c + e
        else: lo, hi = lohi
        kk = (self.k if k is None else k) * s0
        sf = (self.soft if soft is None else soft) * s0
        self.prims.append([T[typ], O[op], m, b, kk, sf, *c, *Rw.T.flatten(), *a, *lo, *hi, 0])
        return self

    @property
    def s(self): return self.xf[-1][2]

    def _R(self, r): return np.eye(3) if r is None else (rot(*r) if isinstance(r, tuple) else r)

    def ell(self, c, r, R=None, **kw):
        r = A([r] * 3 if np.isscalar(r) else r) * self.s
        return self._push('ell', c, self._R(R), r, r, **kw)

    def cone(self, a, b, r1, r2=None, sq=(1, 1), hint=(0, 0, 1), bulge=0, at=1, **kw):
        a, b = A(a), A(b); r2 = r1 if r2 is None else r2
        d = b - a; L = np.linalg.norm(d)
        R = frame(d, hint); s = self.s
        rm = (max(r1, r2) + max(bulge, 0)) * max(1, *sq) * s
        wa, wb = self.W(a), self.W(b)
        return self._push('cone', a, R, [L * s, r1 * s, r2 * s, sq[1], sq[0], bulge * s, at], None,
                          lohi=(np.minimum(wa, wb) - rm, np.maximum(wa, wb) + rm), **kw)

    def tube(self, pts, radii, n=4, **kw):
        """Catmull-rom chain of cones."""
        P = [A(p) for p in pts]
        if np.isscalar(radii): radii = [radii] * len(P)
        E = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
        out, rr = [], []
        for i in range(len(P) - 1):
            p0, p1, p2, p3 = E[i:i + 4]
            for j in range(n):
                t = j / n
                out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
                rr.append(radii[i] + (radii[i + 1] - radii[i]) * t)
        out.append(P[-1]); rr.append(radii[-1])
        for i in range(len(out) - 1): self.cone(out[i], out[i + 1], rr[i], rr[i + 1], **kw)
        return self

    def box(self, c, half, r=0.005, R=None, **kw):
        h = A(half) * self.s
        return self._push('box', c, self._R(R), [*h, min(r * self.s, h.min())], h, **kw)

    def cyl(self, a, b, r, r2=None, rnd=0.004, hint=(0, 0, 1), **kw):
        a, b = A(a), A(b); r2 = r if r2 is None else r2; s = self.s
        d = b - a; L = np.linalg.norm(d)
        return self._push('cyl', (a + b) / 2, frame(d, hint), [r * s, L / 2 * s, rnd * s, r2 * s], [max(r, r2) * s, L / 2 * s, max(r, r2) * s], **kw)

    def torus(self, c, R1, r2, R=None, flat=1.0, **kw):
        s = self.s
        return self._push('torus', c, self._R(R), [R1 * s, r2 * s, flat], [(R1 + r2) * s, r2 * s / min(flat, 1), (R1 + r2) * s], **kw)

    def poly(self, c, pts, th, bevel=0.003, wedge=0, R=None, **kw):
        s = self.s; pts = A(pts) * s
        off = len(self.pv); self.pv += list(pts.flatten())
        e = np.abs(pts).max(0)
        return self._push('poly', c, self._R(R), [off, len(pts), th * s, bevel * s, wedge * s], [e[0], e[1], th * s], **kw)

    def plane(self, c, n, **kw):
        kw.setdefault('op', 'int')
        return self._push('plane', c, frame(n), [], [50, 50, 50], **kw)

    @contextmanager
    def group(self, op='add', k=None, mat=None, shell=0, inset=0, grow=0, soft=None, noise=0, freq=10, nk=0):
        i0 = len(self.prims)
        self.prims.append([T['begin'], 0, -1, -1, 0, 0] + [0] * 27)
        yield
        lo, hi, kmax = self._bounds(i0 + 1, len(self.prims))
        pad = (abs(grow) + shell + noise * 1.5) * self.s + 0.01 + kmax
        lo, hi = lo - pad, hi + pad
        m = -1 if mat is None else (self.mats[mat][0] if isinstance(mat, str) else mat)
        kk = (self.k if k is None else k) * self.s; sf = (self.soft if soft is None else soft) * self.s
        self.prims[i0][1] = O[op]
        self.prims[i0][26:32] = [*lo, *hi]; self.prims[i0][32] = len(self.prims)
        self.prims.append([T['end'], O[op], m, -1, kk, sf] + [0] * 12 + [shell * self.s, inset * self.s, grow * self.s, noise * self.s, freq / self.s, nk, 0, 0] + [*lo, *hi, 0])

    def _bounds(self, i0, i1):
        lo, hi, kmax = np.full(3, 1e9), np.full(3, -1e9), 0
        i = i0
        while i < i1:
            p = self.prims[i]
            if p[0] != T['plane']:
                if p[1] == 0:
                    lo = np.minimum(lo, p[26:29]); hi = np.maximum(hi, p[29:32]); kmax = max(kmax, p[4])
                elif p[1] == 2:
                    lo = np.maximum(lo, p[26:29]); hi = np.minimum(hi, p[29:32])
            i = int(p[32]) + 1 if p[0] == T['begin'] else i + 1
        return lo, hi, kmax

    @contextmanager
    def layer(self, src, bones=None, grow=0.015, thick=0.0, mat=None, k=0.004, op='add', bone=None, **nz):
        """A conforming layer over src's primitives; the body of the with-block carves its outline."""
        ids = None if bones is None else {self.bones.index(b) for b in bones}
        with self.group(op, k=k, mat=mat):
            with self.group(grow=grow if not thick else 0, shell=thick, inset=-grow + thick if thick else 0, **nz):
                self.include(src, lambda p: ids is None or p[3] in ids, bone=bone)
            yield

    def include(self, other, pred=None, bone=None):
        """Copy another sculpt's solid primitives (optionally filtered) into this one."""
        off = len(self.prims); poff = len(self.pv)
        self.pv += other.pv
        b = None if bone is None else (self.bones.index(bone) if isinstance(bone, str) else bone)
        if pred is None:
            for p in other.prims:
                p = list(p)
                if p[0] == T['poly']: p[18] += poff
                if p[0] == T['begin']: p[32] += off
                if b is not None: p[3] = b
                self.prims.append(p)
        else:
            depth = 0
            for p in other.prims:
                if p[0] == T['begin']: depth += 1; continue
                if p[0] == T['end']: depth -= 1; continue
                if depth or p[1] != 0 or not pred(p): continue
                p = list(p)
                if p[0] == T['poly']: p[18] += poff
                if b is not None: p[3] = b
                self.prims.append(p)
        return self

    def sub(self):
        return Sculpt(self.mats, self.bones)

    # -- evaluation
    def bind(self):
        pr = fp(self.prims); po = fp(self.pv or [0]); ma = fp([v[1] for v in sorted(self.mats.values())] or [[0.5] * 14])
        lib().set_scene(ptr(pr), len(self.prims), ptr(po), len(po), ptr(ma), len(ma))

    def bounds(self):
        lo, hi, _ = self._bounds(0, len(self.prims))
        return lo - 0.03, hi + 0.03

    def preview(self, path, eye, at, fov=0.4, size=(640, 640), color=True):
        from PIL import Image
        self.bind()
        img = np.zeros((size[1], size[0], 3), np.float32)
        lib().preview(ptr(img), size[0], size[1], ptr(fp([*eye, *at, fov])), int(color))
        im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
        if path: im.save(path)
        return im

    def sheet(self, path, at, dist, views=((0, 5), (40, 10), (90, 5), (180, 10)), fov=0.35, size=480, color=True):
        from PIL import Image
        out = Image.new('RGB', (size * len(views), size))
        for i, (yaw, pitch) in enumerate(views):
            y, p = math.radians(yaw), math.radians(pitch)
            eye = A(at) + dist * A([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
            out.paste(self.preview(None, eye, at, fov, (size, size), color), (i * size, 0))
        out.save(path)

    def dist(self, pts):
        pts = fp(pts).reshape(-1, 3); o = np.zeros(len(pts), np.float32)
        lib().eval_pts(ptr(pts), len(pts), ptr(o)); return o

    def surf(self, origin, direction, far=1.5):
        """First surface point hit marching from origin along direction (call bind() first)."""
        o, d = A(origin), A(direction); d = d / np.linalg.norm(d)
        ts = np.linspace(0, far, 300)
        ds = self.dist(o + ts[:, None] * d)
        i = int(np.argmax(ds < 0))
        if ds[i] >= 0: return o + d * far
        a, b = ts[max(i - 1, 0)], ts[i]
        for _ in range(12):
            m = (a + b) / 2
            if self.dist([o + d * m])[0] < 0: b = m
            else: a = m
        return o + d * b

    def mesh(self, h, tris, bounds=None):
        from skimage import measure
        self.bind()
        lo, hi = bounds if bounds is not None else self.bounds()
        lo, hi = A(lo), A(hi)
        n = np.ceil((hi - lo) / h).astype(int) + 1
        g = np.zeros(n, np.float32)
        lib().grid(ptr(g), *map(int, n), F(lo[0]), F(lo[1]), F(lo[2]), F(h))
        g[0], g[-1], g[:, 0], g[:, -1], g[:, :, 0], g[:, :, -1] = 1, 1, 1, 1, 1, 1
        v, f, _, _ = measure.marching_cubes(g, 0.0, spacing=(h, h, h))
        v = v + lo
        # drop specks
        v, f = clean(v, f)
        if len(f) > tris: v, f = decimate(v, f, tris)
        v, f = clean(np.asarray(v, float), np.asarray(f))
        # orient outward
        fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        c = v[f].mean(1)
        sn = self.normals(c, h)
        if (np.einsum('ij,ij->i', fn, sn) > 0).mean() < 0.5: f = f[:, ::-1].copy()
        return v, f

    def normals(self, v, e):
        v = fp(v); o = np.zeros_like(v); lib().normals(ptr(v), len(v), F(e), ptr(o)); return o

    def weights(self, v, soft=0.03):
        v = fp(v); nb = len(self.bones); o = np.zeros((len(v), nb), np.float32)
        lib().bone_w(ptr(v), len(v), nb, F(soft), ptr(o)); return o


_bl = None
def blender(op, arrays, **kw):
    """Run one job in the persistent Blender worker."""
    global _bl
    if _bl is None:
        _bl = subprocess.Popen(['blender', '-b', '--factory-startup', '--python', os.path.join(HERE, 'blend.py')],
                               stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
    i, o = f'{WORK}/job{os.getpid()}.npz', f'{WORK}/out{os.getpid()}.npz'
    np.savez(i, **arrays)
    _bl.stdin.write(json.dumps(dict(op=op, inp=i, out=o, **kw)) + '\n'); _bl.stdin.flush()
    log = []
    while True:
        line = _bl.stdout.readline()
        if not line: raise RuntimeError('blender died\n' + ''.join(log[-30:]))
        if line.startswith('@@ok'): break
        if line.startswith('@@err'): raise RuntimeError(line + ''.join(log[-30:]))
        log.append(line)
    return dict(np.load(o))


def decimate(v, f, tris):
    import fast_simplification
    if len(f) > tris * 8:
        v, f = fast_simplification.simplify(np.asarray(v, np.float32), np.asarray(f, np.int32), target_count=int(tris * 6), agg=7)
    r = blender('decimate', dict(v=v, f=f), tris=int(tris))
    return r['v'].astype(float), r['f'].astype(np.int64)


def clean(v, f, min_faces=12):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    e = np.concatenate([f[:, :2], f[:, 1:]])
    n, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v), len(v))), directed=False)
    cnt = np.bincount(lab[f[:, 0]], minlength=n)
    f = f[cnt[lab[f[:, 0]]] >= min_faces]
    used, inv = np.unique(f, return_inverse=True)
    return v[used], inv.reshape(-1, 3)


def vnormals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for i in range(3): np.add.at(n, f[:, i], fn)
    # folded fins cancel out; give those vertices the normal of their largest face
    bad = np.linalg.norm(n, axis=1) < 1e-3 * np.median(np.linalg.norm(fn, axis=1))
    if bad.any():
        order = np.argsort(np.linalg.norm(fn, axis=1))
        for i in range(3):
            k = f[order, i]; m = bad[k]; n[k[m]] = fn[order][m]
        n[np.linalg.norm(n, axis=1) == 0] = (0, 1, 0)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def smooth_w(w, f, it=6, a=0.5):
    from scipy.sparse import coo_matrix, diags
    n = len(w)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    M = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); M.data[:] = 1
    M = diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1)) @ M
    for _ in range(it): w = (1 - a) * w + a * (M @ w)
    return w


def tangents(v, n, uv, f):
    p0, p1, p2 = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    t0, t1, t2 = uv[f[:, 0]], uv[f[:, 1]], uv[f[:, 2]]
    e1, e2, d1, d2 = p1 - p0, p2 - p0, t1 - t0, t2 - t0
    r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    r = np.where(np.abs(r) < 1e-12, 1e-12, r)
    T_ = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / r[:, None]
    B_ = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / r[:, None]
    t = np.zeros_like(v); b = np.zeros_like(v)
    for i in range(3): np.add.at(t, f[:, i], T_); np.add.at(b, f[:, i], B_)
    t = t - n * (n * t).sum(1, keepdims=True)
    bad = np.linalg.norm(t, axis=1) < 1e-9
    t[bad] = np.cross(n[bad], [0.3, 0.9, 0.1])
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    w = np.where((np.cross(n, t) * b).sum(1) < 0, -1.0, 1.0)
    return np.concatenate([t, w[:, None]], 1)


class Part:
    def __init__(self, name, sc, h, tris, density=1.0, bone=None, soft=0.03, smooth=6, wfn=None, bounds=None, bake=None, mirror=False):
        self.name, self.sc = name, sc
        self.v, self.f = sc.mesh(h, tris, bounds)
        self.n = vnormals(self.v, self.f)
        self.density, self.mirror = density, mirror
        self.bake = dict(search=max(h * 4, 0.012), eps=h * 0.5, ao=0.12, cav=0.006, bump=0.0015, aok=1.3)
        if bake: self.bake.update(bake)
        nb = len(sc.bones)
        if nb:
            if bone is not None:
                self.w = np.zeros((len(self.v), nb), np.float32); self.w[:, sc.bones.index(bone)] = 1
            else:
                w = sc.weights(self.v, soft)
                if wfn: w = wfn(self.v, w)
                empty = w.sum(1) < 1e-6
                if empty.any():
                    from scipy.spatial import cKDTree
                    if (~empty).any(): w[empty] = w[~empty][cKDTree(self.v[~empty]).query(self.v[empty])[1]]
                    else: w[empty, 0] = 1
                self.w = smooth_w(w, self.f, smooth) if smooth else w
        else: self.w = None
        print(f'  {name}: {len(self.f)} tris', flush=True)


def dilate(img, mask):
    from scipy import ndimage
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


def unwrap(parts, size=1024, pad=4):
    """Chart and pack every part into one shared atlas."""
    import xatlas
    atlas = xatlas.Atlas(); area = 0
    for p in parts:
        v = p.v * p.density
        area += 0.5 * np.linalg.norm(np.cross(v[p.f[:, 1]] - v[p.f[:, 0]], v[p.f[:, 2]] - v[p.f[:, 0]]), axis=1).sum()
        atlas.add_mesh(fp(v), np.ascontiguousarray(p.f, np.uint32), fp(p.n))
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.0; co.max_cost = 4.0
    po = xatlas.PackOptions(); po.padding = pad; po.bilinear = True; po.blockAlign = True
    po.texels_per_unit = size * math.sqrt(0.62 / area); po.resolution = 0
    atlas.generate(co, po)
    for i, p in enumerate(parts):
        vm, idx, uv = atlas[i]; p.vm, p.idx, p.uv = vm, idx.astype(np.int64), uv.astype(float)
    return atlas.width, atlas.height


def bake_atlas(parts, size=1024, pad=4):
    W, H = unwrap(parts, size, pad)
    alb = np.zeros((H, W, 3), np.float32); nor = np.zeros_like(alb); orm = np.zeros_like(alb); ext = np.zeros((H, W, 2), np.float32)
    full = np.zeros((H, W), bool)
    for i, p in enumerate(parts):
        vm, idx, uv = p.vm, p.idx, p.uv
        v, n = p.v[vm], p.n[vm]
        p.tan = tangents(v, n, uv, idx)
        g = np.zeros((H, W, 10), np.float32); mask = np.zeros((H, W), np.int32)
        lib().raster(ptr(fp(v)), ptr(fp(n)), ptr(fp(p.tan)), ptr(fp(uv)), ptr(np.ascontiguousarray(idx, np.int32)), len(idx), W, H, ptr(g), ptr(mask))
        mask[full] = 0
        p.sc.bind()
        b = p.bake
        lib().bake(ptr(g), ptr(mask), W, H, ptr(fp([b['search'], b['eps'], b['ao'], b['cav'], b['bump'], b['aok']])), ptr(alb), ptr(nor), ptr(orm), ptr(ext))
        full |= mask > 0
    alb, nor, orm, ext = (dilate(x, full) for x in (alb, nor, orm, ext))
    return alb, nor, orm, ext


def save_tex(prefix, tex, size, q=80, msize=None):
    from PIL import Image
    alb, nor, orm, ext = tex
    def im(a, s=size):
        return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((s, s), Image.LANCZOS)
    im(alb).save(prefix + '_a.webp', quality=q, method=5)
    nn = nor / (np.linalg.norm(nor, axis=2, keepdims=True) + 1e-9)
    im(nn * 0.5 + 0.5).save(prefix + '_n.webp', quality=q - 8, method=5)
    # R = occlusion, G = roughness, B = metal above one half, emission below it.
    metal, emit = orm[..., 2], np.clip(ext[..., 0], 0, 1)
    b = np.where(emit > 0.02, 0.5 - 0.5 * emit, 0.5 + 0.5 * metal)
    o = np.stack([orm[..., 0], orm[..., 1], b], 2)
    im(o, msize or size // 2).save(prefix + '_m.webp', quality=85, method=5)


def sample(img, uv):
    H, W = img.shape[:2]
    x = np.clip((uv[:, 0] * W).astype(int), 0, W - 1); y = np.clip((uv[:, 1] * H).astype(int), 0, H - 1)
    return img[y, x]


def planes(a):
    """Split an integer array into byte planes (all low bytes, then all high bytes)."""
    a = np.ascontiguousarray(a)
    return a.view(np.uint8).reshape(len(a), -1, a.itemsize).transpose(2, 1, 0).tobytes()


def delta(a):
    a = a.astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1,) + a.shape[1:], np.int64))
    return (d & 0xffff).astype('<u2')


def pack(path, parts, tex, skel=None, extra=None):
    """Gzip'd binary: [u32 jsonLen][json][buffers]. See games/dungeon-crawler-carl/js/mesh.js."""
    allv = np.concatenate([p.v for p in parts])
    lo, hi = allv.min(0) - 1e-3, allv.max(0) + 1e-3
    B = {k: [] for k in ('pos', 'nrm', 'uv', 'si', 'sw', 'idx')}
    meta, vo, io = [], 0, 0
    for p in parts:
        # reorder vertices by first use for tighter deltas
        flat = p.idx.reshape(-1); _, first = np.unique(flat, return_index=True)
        order = flat[np.sort(first)]; remap = np.full(len(p.vm), -1); remap[order] = np.arange(len(order))
        vm, idx, uv = p.vm[order], remap[p.idx], p.uv[order]
        v, n = p.v[vm], p.n[vm]
        skin = p.mask[order] if hasattr(p, 'mask') else sample(tex[3][..., 1], uv)
        B['pos'].append(np.round((v - lo) / (hi - lo) * 16383))
        B['nrm'].append(np.concatenate([np.round(n * 127), np.round(skin[:, None]) * 127], 1).astype('i1'))
        B['uv'].append(np.round(np.clip(uv, 0, 1) * 16383))
        if p.w is not None:
            w = p.w[vm]
            top = np.argsort(-w, 1)[:, :4]; tw = np.take_along_axis(w, top, 1)
            tw = tw / (tw.sum(1, keepdims=True) + 1e-9)
            tw[tw < 0.03] = 0; tw /= tw.sum(1, keepdims=True)
            q = np.round(tw * 63).astype(int) * 4; q[:, 0] += 255 - q.sum(1)
            top[q == 0] = 0
            B['si'].append(top.astype('u1')); B['sw'].append(q.astype('u1'))
        B['idx'].append(idx + vo)
        meta.append(dict(name=p.name, i0=io, ni=int(idx.size), **getattr(p, 'meta', {})))
        vo += len(v); io += idx.size
    head = dict(lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), nv=vo, ni=io, parts=meta)
    if skel: head['bones'] = [[b[0], [x[0] for x in skel].index(b[1]) if b[1] else -1, *[round(float(c), 4) for c in b[2]]] for b in skel]
    if extra: head.update(extra)
    C = {k: np.concatenate(v) for k, v in B.items() if v}
    idx = C['idx'].reshape(-1).astype(np.int64)
    # indices as offsets back from the running maximum
    hw = np.maximum.accumulate(np.concatenate([[-1], idx[:-1]])) + 1
    code = hw - idx
    assert code.max() < 65536, code.max()
    enc = [('idx', planes(code.astype('<u2'))), ('pos', planes(delta(C['pos']))), ('uv', planes(delta(C['uv'])))]
    for k in ('nrm', 'si', 'sw'):
        if k in C: enc.append((k, C[k].T.tobytes()))
    head['off'] = {}; blob = b''
    for k, raw in enc: head['off'][k] = [len(blob), len(raw)]; blob += raw
    js = json.dumps(head, separators=(',', ':')).encode()
    data = gzip.compress(struct.pack('<I', len(js)) + js + blob, 9, mtime=0)
    open(path, 'wb').write(data)
    print(f'{path}: {vo} verts {io // 3} tris {len(data) // 1024} KB', flush=True)


def split(p, face_mask, name, density):
    """Move some faces to a sibling part (shared normals, so no crack) with its own texel density."""
    import copy
    q = copy.copy(p); q.name = name; q.density = density
    def sub(o, f):
        used, inv = np.unique(f, return_inverse=True)
        o.v, o.n, o.f = p.v[used], p.n[used], inv.reshape(-1, 3)
        o.w = None if p.w is None else p.w[used]
    f = p.f; src = copy.copy(p)
    sub(q, f[face_mask]); sub(p, f[~face_mask])
    return q


def build(name, parts, outdir, skel=None, size=1024, extra=None, q=80):
    import time, pickle
    t = time.time()
    tex = bake_atlas(parts, size)
    print(f'  baked {tex[0].shape} in {time.time() - t:.0f}s', flush=True)
    os.makedirs(outdir, exist_ok=True)
    save_tex(os.path.join(outdir, name), tex, size, q)
    pack(os.path.join(outdir, name + '.bin'), parts, tex, skel, extra)
    return tex


def transfer(src_part, blend=None):
    """Weights copied from the nearest vertices of another part."""
    from scipy.spatial import cKDTree
    tree = cKDTree(src_part.v)
    def f(v, w):
        d, i = tree.query(v, k=6)
        ww = 1 / (d + 0.01); ww /= ww.sum(1, keepdims=True)
        out = (src_part.w[i] * ww[..., None]).sum(1)
        return out if blend is None else blend(v, w, out)
    return f


def cull_inside(p, solid, depth=0.004):
    """Drop faces buried inside another sculpt."""
    solid.bind()
    d = solid.dist(p.v)
    keep = ~(d[p.f] < -depth).all(1)
    used, inv = np.unique(p.f[keep], return_inverse=True)
    p.v, p.n, p.f = p.v[used], p.n[used], inv.reshape(-1, 3)
    if p.w is not None: p.w = p.w[used]
    return p
