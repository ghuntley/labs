# Bridge to Blender for the modelling that wants a real modeller: booleans, bevels,
# subdivision surfaces, remeshing, solidify and cloth simulation. Results are cached.
# Works in-process under `blender -b`, otherwise through a background Blender worker.
import os, sys, pickle, subprocess, hashlib, struct, atexit, tempfile
import numpy as np
from common import WORK, HERE
import shape3 as geo
from shape3 import Mesh, weld, soup, grid, A

CACHE = f'{WORK}/bl'; os.makedirs(CACHE, exist_ok=True)
try:
    import bpy; INSIDE = True
except ImportError: INSIDE = False

_w = None
def _worker():
    global _w
    if _w is None or _w[0].poll() is not None:
        d = tempfile.mkdtemp(prefix='bsbl'); a, b = d + '/in', d + '/out'; os.mkfifo(a); os.mkfifo(b)
        p = subprocess.Popen([os.environ.get('BLENDER', 'blender'), '-b', '--factory-startup', '--python', os.path.join(HERE, 'blw.py'), '--', a, b], stdout=open(f'{WORK}/bl.log', 'a'), stderr=subprocess.STDOUT)
        fi = open(a, 'wb'); fo = open(b, 'rb'); _w = (p, fi, fo)
        atexit.register(lambda: p.poll() is None and p.kill())
    return _w

def call(op, **k):
    blob = pickle.dumps((op, k)); key = hashlib.md5(blob + open(os.path.join(HERE, 'blw.py'), 'rb').read()).hexdigest()[:16]
    f = f'{CACHE}/{op}.{key}.pkl'
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    if INSIDE:
        import blw; r = blw.OPS[op](**k)
    else:
        p, fi, fo = _worker(); fi.write(struct.pack('<Q', len(blob)) + blob); fi.flush()
        n = struct.unpack('<Q', fo.read(8))[0]; ok, r = pickle.loads(fo.read(n))
        if not ok: raise RuntimeError(f'blender {op}: {r}')
    pickle.dump(r, open(f, 'wb')); return r

def raw(m):
    """Mesh -> welded (V, F)."""
    if isinstance(m, tuple): return (np.asarray(m[0], np.float32), np.asarray(m[1], np.int32))
    idx, inv = weld(m.P, 1e-5); F = inv[m.I]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return (m.P[idx].astype(np.float32), F.astype(np.int32))

def mod(m, *mods, angle=40):
    """Run a modifier stack. mods: ('bevel', width, seg) ('subsurf', n) ('solidify', t) ('remesh', voxel) ('decimate', ratio)
    ('smooth', n) ('displace', strength, scale) ('bool', 'DIFFERENCE'|'UNION'|'INTERSECT', mesh) ('wire', t) ('array', n, offset)"""
    out = []
    for md in mods: out.append((md[0], md[1], raw(md[2])) if md[0] == 'bool' else tuple(md))
    V, F = call('mods', mesh=raw(m), mods=out)
    return soup(V, F, angle)
def bevel(m, w=0.01, seg=2, angle=50): return mod(m, ('bevel', w, seg), angle=angle)
def subsurf(m, n=2): return mod(m, ('subsurf', n), angle=180)
def cut(m, *others, bev=0.0, seg=2):
    return mod(m, *[('bool', 'DIFFERENCE', o) for o in others], *([('bevel', bev, seg)] if bev else []), angle=50)
def union(m, *others, bev=0.0, seg=2):
    return mod(m, *[('bool', 'UNION', o) for o in others], *([('bevel', bev, seg)] if bev else []), angle=50)
def blob(ms, voxel=0.02, smooth=5, ratio=0.3):
    """Fuse overlapping shapes into one organic skin."""
    return mod(geo.join(ms), ('remesh', voxel), ('smooth', smooth), ('decimate', ratio), angle=180)

def cloth(w, d, at, colliders, n=40, frames=60, mass=0.3, stiff=5.0, ry=0.0, shrink=0.0, jitter=0.0, seed=0, pin=None, thick=0.0):
    """Drop a w x d sheet centred at `at` onto collider meshes. Returns a smooth mesh with UVs in metres."""
    nx = n; nz = max(4, int(round(n * d / w)))
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-d / 2, d / 2, nz + 1))
    P = np.stack([u, np.zeros_like(u), v], -1)
    if jitter: P[..., 1] += (geo.fbm(P * 3 + seed, 3, seed) - 0.5) * jitter
    P = geo.tp(geo.xf(*at, ry=ry), P.reshape(-1, 3)).reshape(P.shape)
    pins = None if pin is None else np.asarray(pin(u / w + 0.5, v / d + 0.5), np.float32).ravel()
    V = call('cloth', P=P.astype(np.float32), cols=[raw(c) for c in colliders], frames=frames, mass=mass, stiff=stiff, shrink=shrink, pins=pins)
    UV = np.stack([u + w / 2, v + d / 2], -1)
    return grid(V.reshape(P.shape), UV, flip=True)

def hang(P, colliders=(), pins=None, frames=50, **k):
    """Simulate an arbitrary grid P[v][u] as cloth."""
    P = A(P); V = call('cloth', P=P.astype(np.float32), cols=[raw(c) for c in colliders], frames=frames, pins=None if pins is None else np.asarray(pins, np.float32).ravel(), **k)
    return grid(V.reshape(P.shape))

def text3d(s, font, size=1.0, depth=0.1, bev=0.01):
    V, F = call('text', s=s, font=font, size=size, depth=depth, bev=bev); return soup(V, F, 40)
