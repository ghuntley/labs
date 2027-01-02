"""Modelling operations beyond primitives: booleans, bevels, subdivision, remeshing, cloth and 3D text.

Booleans run in-process (manifold3d); the rest go to a background Blender. Every result is cached on disk.
All functions take and return geo.Mesh in game space.
"""
import os, sys, pickle, subprocess, hashlib, struct, atexit, tempfile, shutil, math
import numpy as np
from .common import WORK, HERE
from . import geo
from .geo import Mesh, weld, soup, grid, A, norm, join

CACHE = f'{WORK}/model'; os.makedirs(CACHE, exist_ok=True)
WORKER = os.path.join(HERE, 'native', 'blworker.py')
try:
    import bpy; INSIDE = True
except ImportError: INSIDE = False

_w = None
def _worker():
    global _w
    if _w is None or _w[0].poll() is not None:
        d = tempfile.mkdtemp(prefix='kitbl'); a, b = d + '/in', d + '/out'; os.mkfifo(a); os.mkfifo(b)
        exe = os.environ.get('BLENDER') or shutil.which('blender') or '/usr/local/bin/blender'
        p = subprocess.Popen([exe, '-b', '--factory-startup', '--python', WORKER, '--', a, b], stdout=open(f'{WORK}/blender.log', 'a'), stderr=subprocess.STDOUT)
        fi = open(a, 'wb'); fo = open(b, 'rb'); _w = (p, fi, fo)
        atexit.register(lambda: p.poll() is None and p.kill())
    return _w


def call(op, **k):
    blob = pickle.dumps((op, k)); key = hashlib.md5(blob + open(WORKER, 'rb').read()).hexdigest()[:16]
    f = f'{CACHE}/{op}.{key}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    if INSIDE:
        sys.path.insert(0, os.path.dirname(WORKER)); import blworker; r = blworker.OPS[op](**k)
    else:
        p, fi, fo = _worker(); fi.write(struct.pack('<Q', len(blob)) + blob); fi.flush()
        h = fo.read(8)
        if len(h) < 8: raise RuntimeError(f'blender died during {op}; see {WORK}/blender.log')
        ok, r = pickle.loads(fo.read(struct.unpack('<Q', h)[0]))
        if not ok: raise RuntimeError(f'blender {op}: {r}')
    pickle.dump(r, open(f + f'.{os.getpid()}', 'wb')); os.replace(f + f'.{os.getpid()}', f); return r


def raw(m):
    """Mesh -> welded (V, F)."""
    if isinstance(m, tuple): return (np.asarray(m[0], np.float32), np.asarray(m[1], np.int32))
    if isinstance(m, (list,)): m = join(m)
    idx, inv = weld(m.P, 1e-5); F = inv[m.I]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return (m.P[idx].astype(np.float32), F.astype(np.int32))


def mod(m, *mods, angle=40, dissolve=True):
    """Run a Blender modifier stack: ('bevel', w, seg[, limit]) ('subsurf', n) ('solidify', t[, off]) ('remesh', voxel)
    ('decimate', ratio) ('smooth', n) ('displace', strength, scale) ('bool', op, mesh) ('wire', t) ('bend', angle) ('screw', angle)."""
    out = [(md[0], md[1], raw(md[2])) if md[0] == 'bool' else tuple(md) for md in mods]
    V, F = call('mods', mesh=raw(m), mods=out, dissolve=dissolve)
    return soup(V, F, angle)


def bevel(m, w=0.01, seg=2, angle=50, limit=35): return mod(m, ('bevel', w, seg, limit), angle=angle)
def subsurf(m, n=2): return mod(m, ('subsurf', n), angle=180)
def solidify(m, t=0.01, offset=-1, angle=50): return mod(m, ('solidify', t, offset), angle=angle, dissolve=False)
def remesh(m, voxel=0.02, smooth=3): return mod(m, ('remesh', voxel), *([('smooth', smooth)] if smooth else []), angle=180)
def decimate(m, ratio=0.5, angle=50): return mod(m, ('decimate', ratio), angle=angle, dissolve=False)
def smooth(m, n=5): return mod(m, ('smooth', n), angle=180, dissolve=False)
def roughen(m, strength=0.01, scale=0.2, voxel=None):
    return mod(m, *([('remesh', voxel)] if voxel else []), ('displace', strength, scale), angle=180, dissolve=False)
def blob(ms, voxel=0.02, smooth=5, ratio=0.3):
    """Fuse overlapping shapes into one organic skin."""
    return mod(join(ms), ('remesh', voxel), ('smooth', smooth), ('decimate', ratio), angle=180)


# ------------------------------------------------------------------ booleans
def _man(m):
    import manifold3d as mf
    V, F = raw(m)
    r = mf.Manifold(mf.Mesh(vert_properties=V, tri_verts=F.astype(np.uint32)))
    if r.status() != mf.Error.NoError or r.is_empty(): raise ValueError(f'not a closed solid: {r.status()}')
    return r


def _boolean(op, m, others, bev, seg, angle):
    try:
        import manifold3d as mf
        a = _man(m); bs = [_man(o) for o in others]
        b = mf.Manifold.batch_boolean(bs, mf.OpType.Add) if len(bs) > 1 else bs[0]
        r = {'DIFFERENCE': lambda: a - b, 'UNION': lambda: a + b, 'INTERSECT': lambda: a ^ b}[op]()
        me = r.to_mesh(); V, F = np.asarray(me.vert_properties)[:, :3], np.asarray(me.tri_verts)
        return mod((V, F), ('bevel', bev, seg), angle=angle) if bev else soup(V, F, angle)
    except (ImportError, ValueError):
        return mod(m, *[('bool', op, o) for o in others], *([('bevel', bev, seg)] if bev else []), angle=angle)


def cut(m, *others, bev=0.0, seg=2, angle=40): return _boolean('DIFFERENCE', m, others, bev, seg, angle)
def union(m, *others, bev=0.0, seg=2, angle=40): return _boolean('UNION', m, others, bev, seg, angle)
def intersect(m, *others, bev=0.0, seg=2, angle=40): return _boolean('INTERSECT', m, others, bev, seg, angle)


# ------------------------------------------------------------------ cloth
def _thick(g, t):
    """Give a sheet thickness so that its edges read."""
    if t <= 0: return g
    b = Mesh(g.P - g.N * t, -g.N, g.UV, g.I[:, ::-1])
    e = np.sort(np.concatenate([g.I[:, [0, 1]], g.I[:, [1, 2]], g.I[:, [2, 0]]]), 1); d = np.concatenate([g.I[:, [0, 1]], g.I[:, [1, 2]], g.I[:, [2, 0]]])
    _, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); E = d[cnt[inv.ravel()] == 1]
    a0, a1 = g.P[E[:, 0]], g.P[E[:, 1]]; b0, b1 = b.P[E[:, 0]], b.P[E[:, 1]]
    n = norm(np.cross(a1 - a0, b0 - a0)); k = len(E)
    P = np.stack([a0, b0, b1, a1], 1).reshape(-1, 3); N = np.repeat(n, 4, 0); o = np.arange(k)[:, None] * 4
    I = np.concatenate([o + [0, 1, 2], o + [0, 2, 3]])
    uv = np.stack([g.UV[E[:, 0]], g.UV[E[:, 0]] + t, g.UV[E[:, 1]] + t, g.UV[E[:, 1]]], 1).reshape(-1, 2)
    return join([g, b, Mesh(P, N, uv, I)])


def cloth(w, d, at, colliders, n=40, frames=60, mass=0.3, stiff=5.0, yaw=0.0, shrink=0.0, jitter=0.0, seed=0, pin=None, thick=0.006, bend=0.5, tilt=0.0, selfcol=False):
    """Drop a w x d sheet centred at `at` onto collider meshes. UVs in metres."""
    nx = n; nz = max(4, int(round(n * d / w)))
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-d / 2, d / 2, nz + 1))
    P = np.stack([u, np.zeros_like(u), v], -1)
    if jitter: P[..., 1] += (geo.fbm(P * 3 + seed, 3, seed) - 0.5) * jitter
    P = geo.tp(geo.xf(*at, yaw, tilt), P.reshape(-1, 3)).reshape(P.shape)
    pins = None if pin is None else np.asarray(pin(u / w + 0.5, v / d + 0.5), np.float32).ravel()
    V = call('cloth', P=P.astype(np.float32), cols=[raw(c) for c in colliders], frames=frames, mass=mass, stiff=stiff, shrink=shrink, pins=pins, bend=bend, selfcol=selfcol)
    return _thick(grid(V.reshape(P.shape), np.stack([u + w / 2, v + d / 2], -1), flip=True), thick)


def hang(P, colliders=(), pins=None, frames=50, thick=0.0, UV=None, **k):
    """Simulate an arbitrary grid P[v][u] as cloth."""
    P = A(P); V = call('cloth', P=P.astype(np.float32), cols=[raw(c) for c in colliders], frames=frames, pins=None if pins is None else np.asarray(pins, np.float32).ravel(), **k)
    return _thick(grid(V.reshape(P.shape), UV), thick)


def curtain(w, h, gather=1.8, folds=None, n=None, frames=60, seed=0, tie=None, floor=True, thick=0.0):
    """A curtain hanging in the xy plane from y=h to y=0, centred on x=0. `gather` is cloth width over hung width.
    tie=(height 0..1, side -1|1) pulls it aside."""
    folds = folds or max(3, int(w / 0.14)); nx = n or folds * 8; ny = max(12, int(h / 0.06))
    u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    R = np.random.default_rng(seed); ph = np.cumsum(R.uniform(0.7, 1.3, nx + 1)); ph = ph / ph[-1] * folds * math.tau
    amp = w * (gather - 1) / (folds * 4) * 1.3
    x = (u - 0.5) * w; z = np.sin(ph)[None] * amp * np.ones_like(v)
    P = np.stack([x, v * h, z], -1); pins = (v > 0.999).astype(np.float32)
    if tie:
        ty, side = tie; k = np.exp(-((v - ty) / 0.25) ** 2); anchor = side * w / 2
        P[..., 0] = x + ((anchor + (x - anchor) * 0.3) - x) * np.where(v < ty, np.maximum(k, 0.75), k)
        pins = np.maximum(pins, (np.abs(v - ty) < 0.6 / ny).astype(np.float32))
    cols = [geo.rbox(w * 4, 0.1, 2).move(0, -0.05, 0)] if floor else []
    V = call('cloth', P=P.astype(np.float32), cols=[raw(c) for c in cols], frames=frames, mass=0.4, stiff=5.0, shrink=0.0, pins=pins.ravel(), bend=1.0)
    return _thick(grid(V.reshape(P.shape), np.stack([u * w * gather, v * h], -1)), thick)


def inflate(m, pressure=5.0, frames=30, shrink=0.0, colliders=(), gravity=0.0, stiff=15.0):
    """Blow up a closed mesh with cloth pressure."""
    V, F = raw(m)
    R = call('inflate', V=V, F=F, pressure=pressure, frames=frames, shrink=shrink, stiff=stiff, cols=[raw(c) for c in colliders], gravity=gravity)
    return soup(R, F, 180)


def text(s, size=1.0, depth=0.1, bev=0.01, font=None):
    """Extruded text in the xy plane facing +z, centred."""
    V, F = call('text', s=s, font=font, size=size, depth=depth, bev=bev); return soup(V, F, 40)
