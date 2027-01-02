# Prop authoring: collects modelled pieces with materials, bones and draw classes, then hands them to bake.py.
# Geometry helpers come from ../kit/geo.py; booleans, bevels, subdivision and cloth run in Blender through ../kit/bl.py.
import os, sys, math, random, contextlib, json, hashlib
HERE = os.path.dirname(os.path.abspath(__file__))
for d in ('../pipe', '../kit'):
    d = os.path.abspath(os.path.join(HERE, d))
    if d not in sys.path: sys.path.insert(0, d)
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import numpy as np
from scipy.interpolate import PchipInterpolator
from common import srgb2lin, lin2srgb, hexc, lin, u8, save_img, load_img, rnd, r3, GAME, ASSETS, LIB, SRC, REPO
import geo, bl, fetch, glb, baker
from geo import (A, norm, T, Ry, Rx, Rz, Sc, xf, align, tp, td, Mesh, join, grid_idx, vnormals, grid, boxuv, weld, soup, dedup, quad, rbox, cbox,
                 lathe, cyl, sphere, torus, disc, area2, ccw, rrect, chamfer_rect, circle, arc, fillet, spline, offset2, tri2, cap, extrude, slab,
                 frames, sweep, tube, catenary, loft, superellipsoid, cushion, resmooth, pillow, subdivide, PI, TAU)
from nz import fbm, ridge, cells, ss, mix, sample

OUT = os.path.join(ASSETS, 'props')
WORK = os.path.join(LIB, 'props')
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
USED = set()   # CC0 sources touched by this build


def C(c, k=1.0):
    """Linear colour."""
    return lin(c, k)


# ------------------------------------------------------------------ materials
class Surf:
    """A painted surface. kind names a painter in mats.py; p holds its parameters.
    cls: draw class (one draw call each). dens: texel density multiplier."""
    uv = 'keep'; s = 1.0; rot = 0; lit = None
    def __init__(s, kind='flat', c='#808080', r=0.5, m=0.0, cls='body', dens=1.0, **p):
        s.kind, s.c, s.r, s.m, s.cls, s.dens, s.p = kind, c, r, m, cls, dens, p
        s.key = repr((kind, c, r, m, cls, dens, sorted((k, v if not (callable(v) or isinstance(v, np.ndarray)) else id(v)) for k, v in p.items())))
    def but(s, **k):
        d = dict(kind=s.kind, c=s.c, r=s.r, m=s.m, cls=s.cls, dens=s.dens, **s.p); d.update(k); return Surf(**d)
    __call__ = but


class Piece:
    __slots__ = ('mesh', 'mat', 'L', 'LN', 'bone', 'dens', 'X', 'J', 'W', 'seed', 'hi', 'keepuv', 'size', 'lod', 'tag', 'occ', 'share', 'lods')


class Prop(geo.Geo):
    def __init__(s, name, res=1024, seed=1, **o):
        super().__init__(seed); s.name = name; s.res = res; s.o = o; s.pieces = []
        s.bones = [('root', -1, (0.0, 0.0, 0.0))]; s.bidx = {'root': 0}; s.cur = 0
        s.classes = {'body': {}}; s.decals = []; s.meta = {}; s.dens = 1.0; s.keepuv = False; s.lodk = 0; s.tag = None; s.occ = True
        s.post = []; s.bev = 0.006; s.R = np.random.default_rng(seed); s.grain = None; s.extra_tex = {}

    # -- structure
    def bone(s, name, at=(0, 0, 0), parent='root'):
        s.bidx[name] = len(s.bones); s.bones.append((name, s.bidx[parent], tuple(float(v) for v in s.w(at)))); return name
    @contextlib.contextmanager
    def on(s, name, at=None, parent=None):
        if name not in s.bidx: s.bone(name, at if at is not None else (0, 0, 0), parent or s.bones[s.cur][0])
        old = s.cur; s.cur = s.bidx[name]
        try: yield s
        finally: s.cur = old
    def cls(s, name, **k): s.classes[name] = k
    def mark(s, k, x=0, y=0, z=0): s.marks[k] = r3(s.w(x, y, z), 4)

    def add(s, mat, mesh, m=None, lit=None, X=None, skin=None, hi=None, dens=None, keepuv=None, grain=None, L=None, share=None, lods=None):
        """share: pieces with the same key and topology reuse the texels of the first. lods: [I1, I2] explicit coarser index lists."""
        if mesh is None or not len(mesh.I): return s
        W = s.M if m is None else s.M @ m
        g = mesh.xf(W); g.UV = np.array(mesh.UV, float); g.I = np.array(g.I, np.int32)
        q = Piece(); q.mesh = g; q.mat = mat; q.bone = s.cur; q.dens = (dens if dens is not None else 1.0) * s.dens * mat.dens
        q.keepuv = s.keepuv if keepuv is None else keepuv; q.lod = s.lodk; q.tag = s.tag; q.occ = s.occ and share is None and lods is None; q.share = share; q.lods = lods
        q.seed = len(s.pieces) * 7.31 + 1.7
        # local frame for painting, with x along the longest side so that grain follows the timber
        sc = np.linalg.norm(W[:3, :3], axis=0); Lp = mesh.P * sc; Ln = mesh.N
        ext = np.ptp(Lp, 0) if len(Lp) else np.ones(3)
        gr = grain if grain is not None else s.grain
        if L is not None: q.L, q.LN = A(L), Ln.copy()
        else:
            if gr is None: gr = int(np.argmax(ext))
            order = [gr] + [i for i in range(3) if i != gr]
            q.L = Lp[:, order]; q.LN = Ln[:, order]
        q.size = np.ptp(q.L, 0)
        q.X = np.zeros((len(g.P), 4)) if X is None else np.broadcast_to(A(X), (len(g.P), 4)).copy()
        if skin is None: q.J = q.W = None
        else: q.J, q.W = skin
        q.hi = None if hi is None else hi.xf(W)
        s.pieces.append(q); return q

    def last(s): return s.pieces[-1]

    def decal(s, img, at, n, up=(0, 1, 0), w=0.3, h=None, depth=0.1, **k):
        """Project an RGBA image (sRGB, top row up) onto surfaces facing n. k: wear, rough, metal, bump, only (tags), emit."""
        img = np.asarray(img, np.float32)
        if img.ndim == 2: img = np.dstack([np.ones(img.shape + (3,), np.float32) * C(k.pop('c', '#e8e0c8')), img])
        else: img = np.dstack([srgb2lin(img[..., :3]), img[..., 3] if img.shape[2] > 3 else np.ones(img.shape[:2], np.float32)])
        h = h or w * img.shape[0] / img.shape[1]
        n = s.wd(n); up = s.wd(up); r = norm(np.cross(up, n)); u = np.cross(n, r)
        s.decals.append(dict(img=img.astype(np.float32), at=s.w(at), n=n, r=r, u=u, w=w, h=h, depth=depth, **k))

    @contextlib.contextmanager
    def mirror(s, ax=0):
        n0 = len(s.pieces); yield s
        v = np.ones(3); v[ax] = -1; M = s.M @ Sc(*v) @ np.linalg.inv(s.M)
        for q in s.pieces[n0:]:
            c = Piece()
            for f in Piece.__slots__: setattr(c, f, getattr(q, f))
            c.mesh = q.mesh.xf(M); c.seed = q.seed + 3.3; c.hi = None if q.hi is None else q.hi.xf(M)
            s.pieces.append(c)

    def tris(s): return sum(len(q.mesh.I) for q in s.pieces)
    def bounds(s):
        P = np.concatenate([q.mesh.P for q in s.pieces]); return P.min(0), P.max(0)

    # -- extra primitives
    def rb(s, mat, x, y, z, w, h, d, r=0.01, seg=2, **k):
        """Softly rounded box centred on the point."""
        return s.add(mat, rbox(w, h, d, r, seg), T(x, y, z), **k)
    def blob(s, mat, x, y, z, w, h, d, e=0.5, e2=None, n=20, m=12, **k):
        return s.add(mat, superellipsoid(w, h, d, e, e2, n, m), T(x, y, z), **k)
    def bolt(s, mat, at, n, r=0.01, h=None, hexn=6):
        h = h or r * 0.6; at = A(at)
        return s.add(mat, lathe([(r * 1.3, -h * 0.2), (r * 1.3, h * 0.15), (r, h * 0.2), (r, h * 0.8), (r * 0.8, h), (0, h)], hexn, angle=40), align(at, at + A(n)) @ Rx(PI / 2))
    def rivet(s, mat, at, n, r=0.008):
        at = A(at); return s.add(mat, lathe([(r, -r * 0.2), (r * 0.8, r * 0.35), (0, r * 0.55)], 6, angle=80), align(at, at + A(n)) @ Rx(PI / 2))
    def rope(s, mat, path, r, n=8, loop=False, caps=True):
        """Tube whose local frame runs along the rope (L.x = length, L.yz = around)."""
        path = A(path)
        if loop and not np.allclose(path[0], path[-1]): path = np.vstack([path, path[:1]])
        t, S, U = frames(path[:-1] if loop else path, (0, 1, 0), loop)
        if loop: t, S, U = (np.vstack([q, q[:1]]) for q in (t, S, U))
        rr = np.broadcast_to(A(r), (len(path),))
        a = np.linspace(0, TAU, n + 1); cs, sn = np.cos(a), np.sin(a)
        D = S[:, None] * cs[None, :, None] + U[:, None] * sn[None, :, None]
        P = path[:, None] + D * rr[:, None, None]
        Ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        r0 = float(rr.max())
        UV = np.stack(np.meshgrid(a * r0, Ln), -1)
        g = Mesh(P.reshape(-1, 3), D.reshape(-1, 3), UV.reshape(-1, 2), grid_idx(n + 1, len(path)))
        L = np.stack([np.broadcast_to(Ln[:, None], cs[None].repeat(len(path), 0).shape), np.broadcast_to(cs * r0, (len(path), n + 1)), np.broadcast_to(sn * r0, (len(path), n + 1))], -1).reshape(-1, 3)
        return s.add(mat, g, L=L)
    def spring(s, mat, a, b, r, w, turns=7, n=10):
        a, b = A(a), A(b); L = float(np.linalg.norm(b - a)); t = np.linspace(0, 1, int(turns * n) + 1)
        with s.at(m=align(a, b)): s.tube(mat, np.c_[np.cos(t * turns * TAU) * r, np.sin(t * turns * TAU) * r, t * L], w, 5, caps=False)
    def ring(s, mat, x, y, z, r0, r1, h, n=24, axis='y', bev=0.0):
        b = min(bev, h / 3, (r1 - r0) / 3)
        pr = [(r0, 0), (r1 - b, 0), (r1, b), (r1, h - b), (r1 - b, h), (r0, h), (r0, 0)] if b else [(r0, 0), (r1, 0), (r1, h), (r0, h), (r0, 0)]
        return s.lathe(mat, x, y, z, pr, n, axis=axis, angle=40)


# ------------------------------------------------------------------ modelling helpers
def curve(keys):
    K = A(keys); K = K[np.argsort(K[:, 0])]
    f = PchipInterpolator(K[:, 0], K[:, 1:], axis=0, extrapolate=False)
    return lambda z: f(np.clip(z, K[0, 0], K[-1, 0]))
def fn1(keys):
    K = A(keys); f = PchipInterpolator(K[:, 0], K[:, 1], extrapolate=False)
    return lambda z: f(np.clip(z, K[0, 0], K[-1, 0]))

def outward(m, c=None):
    c = m.P.mean(0) if c is None else A(c)
    a, b, d = m.P[m.I[:, 0]], m.P[m.I[:, 1]], m.P[m.I[:, 2]]
    v = (np.cross(b - a, d - a) * ((a + b + d) / 3 - c)).sum()
    return m.flip() if v < 0 else m

def capring(r, out):
    r = A(r); c = r.mean(0); k = len(r); I = np.array([(0, 1 + j, 1 + (j + 1) % k) for j in range(k)])
    Q = np.vstack([c, r]); fn = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]]).sum(0)
    if fn @ A(out) < 0: I = I[:, ::-1]
    N = np.tile(norm(out), (k + 1, 1)); return Mesh(Q, N, boxuv(Q, N), I)

def skin(R, closed=True, caps=True, UV=None):
    """Smooth skin through rings R[n][k][3], facing outward."""
    R = A(R)
    if closed: R = np.concatenate([R, R[:, :1]], 1)
    g = grid(R, UV)
    cen = R.mean(1, keepdims=True); nn = g.N.reshape(R.shape)
    if ((R - cen) * nn).sum() < 0: g = g.flip()
    if not (closed and caps): return g
    ms = [g]; c0, c1 = R[0].mean(0), R[-1].mean(0)
    for i, j in ((0, 1), (-1, -2)):
        r = R[i, :-1]
        if np.ptp(r, 0).max() > 1e-5: ms.append(capring(r, R[i].mean(0) - R[j].mean(0)))
    return join(ms)

class Body:
    """Smooth hull along z. keys: (z, half width, half height, centre y[, centre x]). e < 1 is boxy."""
    def __init__(s, keys, e=1.0, low=1.0, eb=None, shape=None):
        keys = [tuple(k) + (0.0,) * (5 - len(k)) for k in keys]
        s.f = curve(keys); s.z0 = min(k[0] for k in keys); s.z1 = max(k[0] for k in keys); s.e = e; s.eb = eb or e; s.low = low; s.shape = shape
    def p(s, z, a, off=0.0):
        """a=0 is +x, a=pi/2 the top."""
        z, a = np.broadcast_arrays(A(z), A(a)); q = s.f(z); w, h, cy, cx = q[..., 0], q[..., 1], q[..., 2], q[..., 3]
        c, sn = np.cos(a), np.sin(a); e = np.where(sn < 0, s.eb, s.e)
        x = np.sign(c) * np.abs(c) ** e * w; y = np.sign(sn) * np.abs(sn) ** e * h * np.where(sn < 0, s.low, 1.0)
        if s.shape: x, y = s.shape(z, a, x, y, w, h)
        P = np.stack([cx + x, cy + y, z], -1)
        if np.any(A(off) != 0): P = P + s.n(z, a) * A(off)[..., None]
        return P
    def n(s, z, a):
        z, a = A(z), A(a); dz = (s.z1 - s.z0) * 0.004
        du = s.p(z, a + 0.01) - s.p(z, a - 0.01); dv = s.p(np.minimum(z + dz, s.z1), a) - s.p(np.maximum(z - dz, s.z0), a)
        return norm(np.cross(du, dv))
    def skin(s, z0=None, z1=None, a0=0.0, a1=TAU, nz=24, na=24, off=0.0, caps=None, zs=None):
        z0 = s.z0 if z0 is None else z0; z1 = s.z1 if z1 is None else z1
        full = abs(a1 - a0 - TAU) < 1e-6
        Z, An = np.meshgrid(np.linspace(z0, z1, nz + 1) if zs is None else zs, np.linspace(a0, a1, na + 1), indexing='ij')
        P = s.p(Z, An, off); m = grid(P)
        if caps is None: caps = full
        if not caps: return m
        ms = [m]
        for i, sg in ((0, -1), (-1, 1)):
            r = P[i, :-1]
            if np.ptp(r, 0).max() > 1e-4: ms.append(capring(r, (0, 0, sg)))
        return join(ms)
    def line(s, z0, z1, a, n=16, off=0.0, a1=None):
        t = np.linspace(0, 1, n); return s.p(z0 + (z1 - z0) * t, a + ((a if a1 is None else a1) - a) * t, off)
    def hoop(s, z, n=32, off=0.0, a0=0.0, a1=TAU): return s.p(np.full(n + 1, z), np.linspace(a0, a1, n + 1), off)

def limb(path, r, n=10, flat=1.0, up=(0, 1, 0), caps=True, shape=None):
    """Organic tube along a path with per-point radius; flat squashes the section vertically."""
    path = A(path); t, S, U = frames(path, up)
    r = np.broadcast_to(A(r), (len(path),)); fl = np.broadcast_to(A(flat), (len(path),))
    a = np.linspace(0, TAU, n, endpoint=False); cs, sn = np.cos(a), np.sin(a)
    k = 1.0 if shape is None else shape(np.linspace(0, 1, len(path))[:, None], a[None])
    k = np.broadcast_to(k, (len(path), n))
    R = path[:, None] + (S[:, None] * (cs * k)[..., None] + U[:, None] * (sn * k * fl[:, None])[..., None]) * r[:, None, None]
    return skin(R, True, caps)

def foil(secs, n=10, caps=True, camber=0.0, chord=(0, 0, -1), t0=0.0, t1=1.0):
    """Wing through sections [(x, y, z_lead, chord, thickness)]. Chord runs along `chord`."""
    S = A(secs); span = norm(np.gradient(S[:, :3], axis=0)); ch = norm(chord)
    t = t0 + (t1 - t0) * (1 - np.cos(np.linspace(0, PI, n + 1))) / 2
    prof = 5 * (0.2969 * np.sqrt(t) - 0.126 * t - 0.3516 * t ** 2 + 0.2843 * t ** 3 - 0.1036 * t ** 4)
    cam = camber * 4 * t * (1 - t)
    tt = np.r_[t[::-1], t[1:]]; pp = np.r_[-prof[::-1], prof[1:]]; cc = np.r_[cam[::-1], cam[1:]]
    R = []
    for (x, y, z, c, th), d in zip(S, span):
        up = norm(np.cross(d, ch))
        if up[1] < -1e-6 or (abs(up[1]) < 1e-6 and up[0] < 0): up = -up
        R.append(A((x, y, z)) + ch * (tt * c)[:, None] + up * (pp * th + cc * c)[:, None])
    return skin(A(R), True, caps)

def prism(pts, d, bev=0.0, seg=1, **k): return extrude(pts, d, bev, seg, z0=-d / 2, **k)
def flatp(pts, d, bev=0.0, seg=1, **k): return extrude([(x, -z) for x, z in pts], d, bev, seg, z0=-d / 2, **k).xf(Rx(-PI / 2))
def sidep(pts, d, bev=0.0, seg=1, **k): return extrude([(-z, y) for z, y in pts], d, bev, seg, z0=-d / 2, **k).xf(Ry(PI / 2))

def hard(secs, bev=0.0, seg=1, angle=30):
    """Faceted hull through rings, bevelled in Blender."""
    S = A(secs); n, k = S.shape[:2]; P = S.reshape(-1, 3).tolist(); I = grid_idx(k, n, wrap_u=True).tolist()
    for i, flip in ((0, True), (n - 1, False)):
        c = len(P); P.append(S[i].mean(0).tolist())
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k; I.append((c, b, a) if flip else (c, a, b))
    P, I = A(P), np.array(I); c = P.mean(0)
    a, b, d = P[I[:, 0]] - c, P[I[:, 1]] - c, P[I[:, 2]] - c
    if (np.cross(b - a, d - a) * a).sum() < 0: I = I[:, ::-1]
    return bl.mod((P, I), ('bevel', bev, seg), angle=angle) if bev else soup(P, I, angle)

def deform(m, f, smooth=True):
    m = m.copy(); m.P = A(f(m.P.copy())); return resmooth(m) if smooth else m
def roughen(m, amp, freq=4.0, seed=0, oct=3):
    m = m.copy(); idx, inv = weld(m.P, 1e-5); N = vnormals(m.P[idx], inv[m.I])
    d = (fbm(m.P[idx], freq, oct, seed) - 0.5) * 2 * amp; m.P = m.P + (N * d[:, None])[inv]; return resmooth(m)
def smoothprof(pts, n=4):
    p = spline(pts, n); p[:, 0] = np.maximum(p[:, 0], 0); return [tuple(q) for q in p]
def along(path, n):
    """Resample a polyline to n evenly spaced points."""
    p = A(path); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, L[-1], n)
    return np.stack([np.interp(t, L, p[:, i]) for i in range(p.shape[1])], 1)
def solid(m, t):
    """Give an open sheet thickness in Blender."""
    return bl.mod(m, ('solidify', t, 0), angle=60)


# ------------------------------------------------------------------ SDF sculpting
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def sd_ell(P, c, r, R=None):
    q = P - A(c)
    if R is not None: q = q @ A(R)[:3, :3]
    r = A(r); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def sd_sph(P, c, r): return np.linalg.norm(P - A(c), axis=-1) - r
def sd_cap(P, a, b, ra, rb=None):
    a, b = A(a), A(b); rb = ra if rb is None else rb; ba = b - a; pa = P - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1); return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (ra + (rb - ra) * h)
def sd_chain(P, pts, rs, k=0.0):
    d = None
    for i in range(len(pts) - 1):
        e = sd_cap(P, pts[i], pts[i + 1], rs[i], rs[i + 1]); d = e if d is None else smin(d, e, k)
    return d
def sd_box(P, c, h, r=0.0, R=None):
    q = P - A(c)
    if R is not None: q = q @ A(R)[:3, :3]
    q = np.abs(q) - (A(h) - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def sd_cyl(P, c, r, h, ax=1, rr=0.0):
    q = P - A(c); o = [i for i in range(3) if i != ax]
    d0 = np.hypot(q[..., o[0]], q[..., o[1]]) - r + rr; d1 = np.abs(q[..., ax]) - h + rr
    return np.minimum(np.maximum(d0, d1), 0) + np.hypot(np.maximum(d0, 0), np.maximum(d1, 0)) - rr

def sdf_grad(f, P, e):
    g = np.zeros_like(P)
    for i in range(3):
        d = np.zeros(3); d[i] = e; g[:, i] = f(P + d) - f(P - d)
    return norm(g)

def sculpt(f, lo, hi, vox, tris=None, smooth=2):
    """Mesh an SDF. Returns (low, high). The low mesh is decimated and carries the field's normals."""
    from skimage import measure
    lo, hi = A(lo) - vox * 2, A(hi) + vox * 2; n = np.ceil((hi - lo) / vox).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * vox for i in range(3)]
    V = np.empty(n, np.float32); Y, Z = np.meshgrid(ax[1], ax[2], indexing='ij')
    step = max(1, 400000 // (n[1] * n[2]))
    for i in range(0, n[0], step):
        xs = ax[0][i:i + step]; P = np.stack(np.broadcast_arrays(xs[:, None, None], Y[None], Z[None]), -1).reshape(-1, 3)
        V[i:i + step] = f(P).reshape(len(xs), n[1], n[2])
    v, F, _, _ = measure.marching_cubes(V, 0.0, spacing=(vox, vox, vox))
    v = v + lo; F = F.astype(np.int64)
    N = sdf_grad(f, v, vox * 0.5)
    a, b, c = v[F[:, 0]], v[F[:, 1]], v[F[:, 2]]
    if (np.cross(b - a, c - a) * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
    # drop specks
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    E = np.r_[F[:, :2], F[:, 1:]]; G = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(v), len(v)))
    nc, lab = cg.connected_components(G, directed=False)
    if nc > 1:
        cnt = np.bincount(lab); keep = cnt[lab[F[:, 0]]] > max(30, cnt.max() * 0.01); F = F[keep]
    H = Mesh(v, N, np.zeros((len(v), 2)), F)
    if not tris or len(F) <= tris: return H, H
    I = baker.simplify(v, F, tris, None, None, 0.2, 0)
    u, inv = np.unique(I, return_inverse=True); w = v[u]; I = inv.reshape(-1, 3)
    for _ in range(smooth):  # relax and reproject
        acc = np.zeros_like(w); cnt = np.zeros(len(w))
        for i, j in ((0, 1), (1, 2), (2, 0)):
            np.add.at(acc, I[:, i], w[I[:, j]]); np.add.at(cnt, I[:, i], 1); np.add.at(acc, I[:, j], w[I[:, i]]); np.add.at(cnt, I[:, j], 1)
        w = w * 0.6 + 0.4 * acc / np.maximum(cnt, 1)[:, None]
        g = sdf_grad(f, w, vox * 0.5); w = w - g * np.clip(f(w), -vox, vox)[:, None]
    return Mesh(w, sdf_grad(f, w, vox * 0.7), np.zeros((len(w), 2)), I), H


# ------------------------------------------------------------------ scans
def scan(p, src, m=None, tris=None, only=None, skip=None, tint=None, dens=1.0, cls='body', **k):
    """Add a CC0 Poly Haven model, rebaked into this prop's atlas."""
    import mats
    USED.add('ph-model:' + src)
    parts, ms = glb.read(fetch.ph_model(src))
    tot = sum(len(q['I']) for q in parts)
    for q in parts:
        if only and not any(o in q['name'] for o in only): continue
        if skip and any(o in q['name'] for o in skip): continue
        d = ms[q['mat']]; g = Mesh(q['P'], q['N'], q['UV'], q['I']).xf(q['M'])
        if d['glass'] or d['mode'] == 'BLEND':
            if 'glass' not in p.classes: continue
            mat = Surf('flat', '#ffffff', 0.05, cls='glass')
        else: mat = mats.scanned(src + ':' + str(q['mat']), d, tint, dens, cls, **k)
        hi = None
        if tris and tot > tris:
            tgt = max(60, int(len(g.I) * tris / tot))
            I = baker.simplify(g.P, g.I, tgt, np.c_[g.N, g.UV].astype(np.float32), [0.3, 0.3, 0.3, 2, 2], 0.05, 0)
            u, inv = np.unique(I, return_inverse=True); hi = g; g = Mesh(g.P[u], g.N[u], g.UV[u], inv.reshape(-1, 3))
        p.add(mat, g, m, keepuv=True, hi=hi)

def scan_bounds(src, only=None):
    parts, _ = glb.read(fetch.ph_model(src))
    P = np.concatenate([tp(q['M'], q['P']) for q in parts if not only or any(o in q['name'] for o in only)]); return P.min(0), P.max(0)


# ------------------------------------------------------------------ tiling texture sets
def h2n(h, strength=1.0, wrap=True):
    """Height image -> OpenGL normal map (0..1). strength scales slope per pixel."""
    h = np.asarray(h, np.float32)
    if wrap: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    else: dy, dx = np.gradient(h)
    n = norm(np.dstack([-dx * strength, dy * strength, np.ones_like(h)])); return (n * 0.5 + 0.5).astype(np.float32)

def tnoise(n, f, seed=0, oct=4, m=None):
    """Tileable fractal noise image, 0..1."""
    m = m or n; R = np.random.default_rng(seed); out = np.zeros((m, n), np.float32); amp = 1.0; tot = 0
    import cv2
    for o in range(oct):
        fx, fy = max(1, int(f * 2 ** o)), max(1, int(f * 2 ** o * m / n))
        g = R.random((fy, fx)).astype(np.float32); g3 = np.tile(g, (3, 3))
        up = cv2.resize(g3, (n * 3, m * 3), interpolation=cv2.INTER_CUBIC)[m:2 * m, n:2 * n]
        out += up * amp; tot += amp; amp *= 0.5
    out /= tot; return np.clip((out - 0.5) * 1.8 + 0.5, 0, 1)

def tileset(p, cls, c, h, r, ao=None, metal=0.0, strength=4.0, height=False, q=80, **k):
    """Register a class drawn with its own (tiling) maps. c is linear rgb."""
    sh = h.shape; f = lambda v: np.broadcast_to(np.asarray(v, np.float32), sh)
    ao = f(1.0) if ao is None else ao
    files = {}
    small = k.pop('small', {})
    for key, im in (('c', lin2srgb(c)), ('n', h2n(h, strength)), ('o', np.dstack([h if height else ao, f(r), f(metal)]))):
        im = np.clip(im, 0, 1).astype(np.float32)
        if key in small:
            import cv2; im = cv2.resize(im, None, fx=small[key], fy=small[key], interpolation=cv2.INTER_AREA)
        nm = f'{cls}{key}'; p.extra_tex[nm] = (im, q); files[key] = f'{p.name}_{nm}.webp'
    p.cls(cls, atlas='-', rep=1, **files, **k)
    return Surf('flat', cls=cls)
