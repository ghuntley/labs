"""Cloth dropped and settled in Blender: blankets, heaps of washing, curtains. Results are cached by their inputs.
Outside Blender every call returns a flat stand-in, so sets can still be dry-run."""
import os, math, json, hashlib
import numpy as np

CACHE = os.environ.get('TS_SRC', '/tmp/ts/src') + '/ncloth'
try:
    import bpy, bmesh
except ImportError:
    bpy = None


def grid(w, d, step=.05):
    nx, nz = max(3, round(w / step) + 1), max(3, round(d / step) + 1)
    X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, nx), np.linspace(-d / 2, d / 2, nz))
    return np.stack([X, np.zeros_like(X), Z], -1)


def _obj(name, v, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([(float(x), float(-z), float(y)) for x, y, z in v], [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def _quads(r, c): return [(j * c + i, j * c + i + 1, (j + 1) * c + i + 1, (j + 1) * c + i) for j in range(r - 1) for i in range(c - 1)]


def _box(x0, y0, z0, x1, y1, z1):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def _blob(x, y, z, rx, ry, rz):
    v, f = [], []; n, m = 12, 6
    for j in range(m + 1):
        b = -math.pi / 2 + math.pi * j / m
        for i in range(n):
            a = 2 * math.pi * i / n; v.append((x + rx * math.cos(b) * math.cos(a), y + ry * math.sin(b), z + rz * math.cos(b) * math.sin(a)))
    for j in range(m):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    return v, f


def settle(sheets, boxes=(), blobs=(), frames=50, stiff=1., mass=.4, thick=.012, pin=None, floor=True, quality=6, shrink=0., flat=None):
    """Drops one or more grids of points (rows, cols, 3) onto boxes [(x0,y0,z0,x1,y1,z1)] and blobs [(x,y,z,rx,ry,rz)].
    pin: per sheet a boolean grid of held points. Returns the settled grids."""
    one = isinstance(sheets, np.ndarray); S = [np.asarray(sheets, float)] if one else [np.asarray(s, float) for s in sheets]
    P = [pin] if one and pin is not None else (pin or [None] * len(S))
    h = hashlib.sha1(json.dumps([boxes, blobs, frames, stiff, mass, thick, floor, quality, shrink], default=float).encode())
    for s in S: h.update(np.round(s, 4).tobytes())
    for p in P:
        if p is not None: h.update(np.asarray(p, bool).tobytes())
    path = f'{CACHE}/{h.hexdigest()[:16]}.npz'
    if os.path.exists(path):
        D = np.load(path); out = [D[f'a{i}'] for i in range(len(S))]
    elif bpy is None:
        out = [flat(s) if flat else s * [1, 0, 1] + [0, .1, 0] for s in S]
    else:
        sc = bpy.context.scene
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        sc.frame_start, sc.frame_end = 1, frames; sc.frame_set(1)
        cols = [_box(*b) for b in boxes] + [_blob(*b) for b in blobs] + ([_box(-6, -1, -6, 6, 0, 6)] if floor else [])
        for i, (v, f) in enumerate(cols):
            o = _obj(f'c{i}', v, f); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
            o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = thick * .6; o.collision.cloth_friction = 20
        objs = []
        for i, (s, p) in enumerate(zip(S, P)):
            r, c, _ = s.shape; o = _obj(f's{i}', s.reshape(-1, 3), _quads(r, c))
            md = o.modifiers.new('cloth', 'CLOTH'); k = md.settings
            k.quality = quality; k.mass = mass; k.tension_stiffness = 15; k.compression_stiffness = 15; k.shear_stiffness = 8; k.bending_stiffness = stiff
            k.air_damping = 2; k.shrink_min = shrink
            cs = md.collision_settings; cs.distance_min = thick; cs.collision_quality = 3; cs.use_self_collision = True; cs.self_distance_min = thick * .7; cs.self_friction = 10
            md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
            if p is not None:
                g = o.vertex_groups.new(name='pin'); g.add([int(j) for j in np.where(np.asarray(p).ravel())[0]], 1., 'REPLACE'); k.vertex_group_mass = 'pin'
            objs.append(o)
        for f in range(1, frames + 1): sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get(); out = []
        for o, s in zip(objs, S):
            me = o.evaluated_get(dg).to_mesh(); a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
            out.append(np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).reshape(s.shape))
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        os.makedirs(CACHE, exist_ok=True); np.savez(path, **{f'a{i}': o for i, o in enumerate(out)})
    return out[0] if one else out


def thrown(w, d, y=.5, x=0, z=0, turn=0., squeeze=1., wave=.08, seed=0, step=.05, tilt=0.):
    """A sheet held in the air before it falls: turned, gathered and rippled so that it lands in folds."""
    r = np.random.default_rng(seed); G = grid(w, d, step); X, Z = G[..., 0].copy(), G[..., 2].copy()
    Y = np.full_like(X, y) + tilt * X
    for i in range(3):
        a, f, p = r.uniform(0, 3.14), r.uniform(5, 11), r.uniform(0, 6)
        Y += wave * np.sin((X * math.cos(a) + Z * math.sin(a)) * f + p) / (1 + i * .5)
    X, Z = X * squeeze, Z * squeeze
    c, s = math.cos(turn), math.sin(turn)
    return np.stack([x + X * c + Z * s, Y, z - X * s + Z * c], -1)


def smooth(G, k=.3, n=1):
    """Takes the kinks out of a settled grid."""
    G = G.copy()
    for _ in range(n):
        P = np.pad(G, ((1, 1), (1, 1), (0, 0)), mode='edge'); A = (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:]) / 4
        G[1:-1, 1:-1] = G[1:-1, 1:-1] * (1 - k) + A[1:-1, 1:-1] * k
    return G


def inflate(w=.6, d=.6, pressure=6., seed=0, step=.035, frames=40, shrink=-.08, drop=True, press=0.):
    """A cushion sewn from two panels and blown up, then let fall. Returns (top, bottom) grids sharing their seam, centred on the origin.
    `press` sinks the middle as if sat on."""
    key = hashlib.sha1(json.dumps(['inf', w, d, pressure, seed, step, frames, shrink, drop, press]).encode()).hexdigest()[:16]
    path = f'{CACHE}/{key}.npz'
    G = grid(w, d, step); r, c, _ = G.shape
    u, v = G[..., 0] / (w / 2), G[..., 2] / (d / 2)
    if os.path.exists(path):
        D = np.load(path); return D['a'], D['b']
    if bpy is None:
        p = np.sqrt(np.clip((1 - u ** 2) * (1 - v ** 2), 0, 1)) * min(w, d) * .15
        return G + np.stack([0 * p, p, 0 * p], -1), G - np.stack([0 * p, p, 0 * p], -1)
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    rng = np.random.default_rng(seed)
    idx = np.arange(r * c).reshape(r, c); inner = idx[1:-1, 1:-1].ravel()
    low = idx.copy(); low[1:-1, 1:-1] = r * c + np.arange(len(inner)).reshape(r - 2, c - 2)
    P = G.reshape(-1, 3).copy(); bulge = ((1 - u ** 2) * (1 - v ** 2)).ravel()
    wob = (np.sin(u * 5 + rng.uniform(0, 6)) * np.sin(v * 4 + rng.uniform(0, 6))).ravel()
    y0 = .5
    top = P.copy(); top[:, 1] = y0 + .03 * bulge + .006 * wob * bulge
    bot = P[inner].copy(); bot[:, 1] = y0 - .03 * bulge[inner]
    verts = np.vstack([top, bot])
    F = [(idx[j, i], idx[j + 1, i], idx[j + 1, i + 1], idx[j, i + 1]) for j in range(r - 1) for i in range(c - 1)]
    F += [(low[j, i], low[j, i + 1], low[j + 1, i + 1], low[j + 1, i]) for j in range(r - 1) for i in range(c - 1)]
    o = _obj('cush', verts, [tuple(int(q) for q in f) for f in F])
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    if drop:
        f = _obj('floor', *_box(-3, -1, -3, 3, 0, 3)); bm = bmesh.new(); bm.from_mesh(f.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(f.data); bm.free()
        f.modifiers.new('c', 'COLLISION'); f.collision.thickness_outer = .005
    md = o.modifiers.new('cloth', 'CLOTH'); k = md.settings
    k.quality = 8; k.mass = .2; k.tension_stiffness = 10; k.compression_stiffness = 10; k.shear_stiffness = 5; k.bending_stiffness = .2
    k.use_pressure = True; k.uniform_pressure_force = pressure; k.shrink_min = shrink; k.air_damping = 1
    if not drop: k.effector_weights.gravity = 0
    md.collision_settings.distance_min = .006
    md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
    sc.frame_start, sc.frame_end = 1, frames
    for f in range(1, frames + 1): sc.frame_set(f)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
    a = np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
    A, B = a[idx], a[low]
    ctr = (np.minimum(A.min((0, 1)), B.min((0, 1))) + np.maximum(A.max((0, 1)), B.max((0, 1)))) / 2
    A, B = A - ctr, B - ctr
    if press:
        q = np.exp(-((A[..., 0] / (w * .28)) ** 2 + (A[..., 2] / (d * .28)) ** 2)); A[..., 1] -= (A[..., 1] - B[..., 1]) * press * q
    os.makedirs(CACHE, exist_ok=True); np.savez(path, a=A, b=B)
    return A, B
