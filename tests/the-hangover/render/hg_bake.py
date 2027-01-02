"""Blender helpers for the renderer, extending tests/the-hangover/tools/hgb.py.

    import sys, os
    sys.path[:0] = [os.path.join(REPO, 'tests/the-hangover/tools'), os.path.join(REPO, 'tests/the-hangover/render')]
    import hgb, hg_bake

    hg_bake.bake([obj, ...], reach=0.4)                         # occlusion and curvature per vertex
    hg_bake.light('lamp1', at=(0, 2.5, 0), power=12, color='#ffc890')
    hg_bake.probe('fill', at=(2, 1.5, 0), color='#ffb080', power=0.3, radius=4)
    hg_bake.export('morning/villa.glb')                         # hgb.export plus the baked data

Positions given to light() and probe() are in game coordinates (Y up).
"""
import base64, json, math, os, random, sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import hgb  # noqa: E402

ATTR = '_hg'


def _tree(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for o in objs:
        if o.type != 'MESH': continue
        e = o.evaluated_get(dg); m = e.to_mesh(); base = len(verts); w = o.matrix_world
        verts += [w @ v.co for v in m.vertices]; polys += [[base + i for i in p.vertices] for p in m.polygons]
        e.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys, epsilon=0.0)


def apply_modifiers(o):
    """Make modifiers real so that baking sees the final mesh."""
    if not o.modifiers: return o
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear(); o.data = me
    return o


def bake(objs, reach=0.4, rays=24, occluders=None, floor=None, curve=4.0, smooth=1, dirt=None, strength=1.0):
    """Store per-vertex data in the `_hg` attribute, which R.model reads on library and treated materials:
    x = ambient occlusion (1 open), y = curvature (0.5 flat, above convex), z = extra dirt (0 none).

    reach      metres over which nearby geometry occludes
    floor      Blender z of an imaginary ground that also occludes
    dirt       optional function (x, y, z) in game coordinates -> 0..1 extra dirt
    Vertex data needs a reasonably dense mesh. Apply modifiers first (this does it for you).
    """
    objs = [apply_modifiers(o) for o in objs if o.type == 'MESH']
    rnd = random.Random(7)
    dirs = []
    for i in range(rays):  # cosine-weighted spiral
        u = (i + 0.5) / rays; r = math.sqrt(u); a = i * 2.39996
        dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    tree = _tree(occluders or objs)
    eps = reach * 0.004
    for o in objs:
        me = o.data; w = o.matrix_world; nm = w.to_3x3().inverted().transposed()
        n = len(me.vertices)
        if not n: continue
        co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        no = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
        ao = np.ones(n, np.float32); out = np.zeros((n, 3), np.float32)
        for i in range(n):
            p = w @ Vector(co[i]); N = (nm @ Vector(no[i])).normalized()
            if dirt: out[i, 2] = min(1, max(0, dirt(p.x, p.z, -p.y)))
            T = N.orthogonal().normalized(); B = N.cross(T)
            rot = rnd.random() * 6.283; c, s = math.cos(rot), math.sin(rot)
            T, B = T * c + B * s, B * c - T * s
            q = p + N * eps; hit = 0.0
            for x, y, z in dirs:
                d = T * x + B * y + N * z
                h = tree.ray_cast(q, d, reach)
                dist = h[3] if h[0] is not None else reach
                if floor is not None and d.z < -1e-4:
                    dist = min(dist, max(0.0, (q.z - floor) / -d.z))
                hit += 1 - dist / reach
            ao[i] = 1 - strength * hit / rays
        ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
        a, b = ed[:, 0], ed[:, 1]
        dv = co[b] - co[a]; L = np.maximum(np.linalg.norm(dv, axis=1), 1e-6); dv /= L[:, None]
        k = ((no[b] - no[a]) * dv).sum(1)
        acc = np.zeros(n, np.float32); cnt = np.zeros(n, np.float32)
        for idx in (a, b):
            np.add.at(acc, idx, k); np.add.at(cnt, idx, 1)
        cv = acc / np.maximum(cnt, 1)

        def blur(v):
            s_ = v.copy(); c_ = np.ones(n, np.float32)
            np.add.at(s_, a, v[b]); np.add.at(s_, b, v[a]); np.add.at(c_, a, 1); np.add.at(c_, b, 1)
            return s_ / c_
        for _ in range(smooth):
            ao = blur(ao)
        cv = 0.6 * cv + 0.4 * blur(cv)
        out[:, 0] = np.clip(ao, 0, 1); out[:, 1] = np.clip(0.5 + cv * curve * 0.5, 0, 1)
        write(o, out)
    return objs


def write(o, data):
    """Store an (n, 3) array of [occlusion, curvature, dirt] on a mesh."""
    me = o.data
    if ATTR in me.attributes: me.attributes.remove(me.attributes[ATTR])
    at = me.attributes.new(ATTR, 'FLOAT_VECTOR', 'POINT')
    at.data.foreach_set('vector', np.asarray(data, np.float32).ravel())


def _empty(name, at, key, d):
    e = bpy.data.objects.new(name, None); e.location = hgb.g2b(*at); e.empty_display_size = 0.2
    bpy.context.scene.collection.objects.link(e)
    e[key] = json.dumps(d)
    return e


def light(name, at, power=10, color='#ffffff', range=12, aim=None, angle=0.6, **kw):
    """A practical light that R.model turns into R.light(). `aim` is a game-space point and makes it a spot.
    Other keywords (penumbra, shadow, flicker, glow, priority) pass straight through."""
    d = dict(type='spot' if aim else 'point', power=power, color=color, range=range, **kw)
    if aim: d.update(dir=[aim[i] - at[i] for i in (0, 1, 2)], angle=angle)
    return _empty(name, at, 'hg_light', d)


def probe(name, at, color=None, power=0.3, radius=5, reflect=False, box=None):
    """A soft pool of fill light, or with reflect=True the place to capture reflections from (box in game space)."""
    d = dict(reflect=True, **({'box': box} if box else {})) if reflect else dict(color=color or '#ffffff', power=power, radius=radius)
    return _empty(name, at, 'hg_probe', d)


def mirror(o, **kw):
    """Mark a flat mesh as a planar mirror (R.mirror)."""
    o['hg_mirror'] = json.dumps(kw)
    return o


def bake_volume(path, lo, hi, spacing=1.0, lamps=(), sun=None, indoor=True, rays=32, albedo=(0.5, 0.47, 0.42), objs=None):
    """Bake an irradiance volume from the real geometry for env.baked = 'assets/<path>'.
    lo, hi: game-space corners. lamps: [dict(at=, power=, color=)] (defaults to every light() in the scene).
    sun: dict(dir=[x,y,z] toward the sun, power=3, color='#fff0dc')."""
    objs = objs or [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tree = _tree(objs)
    B = lambda v: Vector(hgb.g2b(*v))
    if not lamps:
        lamps = []
        for o in bpy.context.scene.objects:
            if 'hg_light' in o: lamps.append(dict(json.loads(o['hg_light']), b=o.matrix_world.translation.copy()))
    L = [(l.get('b') or B(l['at']), np.array(hgb.srgb(l.get('color', '#ffffff'))) * l.get('power', 10), l.get('range', 12)) for l in lamps]
    S = (B(sun['dir']).normalized(), np.array(hgb.srgb(sun.get('color', '#fff0dc'))) * sun.get('power', 3)) if sun else None
    size = [hi[i] - lo[i] for i in range(3)]; n = [max(2, round(s / spacing)) for s in size]
    dirs = []
    for i in range(rays):
        y = 1 - 2 * (i + 0.5) / rays; r = math.sqrt(1 - y * y); a = i * 2.39996
        dirs.append(Vector((math.cos(a) * r, math.sin(a) * r, y)))
    reach = 14 if indoor else 24; alb = np.array(albedo)
    data = np.zeros((n[2], n[1], n[0], 4), np.float32); dd = np.zeros((n[2], n[1], n[0], 3), np.float32)
    cache = {}

    def direct(p, N):
        key = (round(p.x * 4), round(p.y * 4), round(p.z * 4), round(N.x), round(N.y), round(N.z))
        if key in cache: return cache[key]
        e = np.zeros(3); q = p + N * 0.02
        if S and N.dot(S[0]) > 0 and tree.ray_cast(q, S[0], 200)[0] is None: e += S[1] * N.dot(S[0])
        for lp, c, r in L:
            v = lp - q; d = v.length
            if d > r or d < 1e-3: continue
            v /= d; nl = N.dot(v)
            if nl <= 0 or tree.ray_cast(q, v, d - 0.05)[0] is not None: continue
            e += c * nl * (1 - (d / r) ** 4) ** 2 / (d * d + 0.35)
        cache[key] = e * alb; return cache[key]

    for k in range(n[2]):
        for j in range(n[1]):
            for i in range(n[0]):
                p = B([lo[a] + (t + 0.5) / n[a] * size[a] for a, t in enumerate((i, j, k))])
                acc = np.zeros(3); vec = Vector(); op = ws = 0.0
                for d in dirs:
                    w = 1 if indoor else max(0, d.z + 0.2); ws += w
                    h, N, _, t = tree.ray_cast(p, d, reach)
                    if h is None: op += w; continue
                    if N.dot(d) > 0: N = -N
                    op += w * (min(1, 0.35 + t / 5) if indoor else min(0.6, t / reach))
                    e = direct(h, N); acc += e; vec += d * float(e.sum())
                tot = acc.sum()
                data[k, j, i, :3] = acc / rays * (1 / (1 - min(0.7, alb.mean())) if indoor else 1)
                data[k, j, i, 3] = op / ws if ws else 1
                if tot > 1e-6: dd[k, j, i] = (vec.x / tot, vec.z / tot, -vec.y / tot)
    rng = max(0.05, float(np.percentile(data[..., :3], 99.5)))
    enc = data.copy(); enc[..., :3] = np.sqrt(np.clip(data[..., :3] / rng, 0, 1))
    b64 = lambda a: base64.b64encode(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8).tobytes()).decode()
    full = path if os.path.isabs(path) else os.path.join(hgb.ASSETS, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, 'w') as f:
        json.dump(dict(n=n, lo=list(lo), size=size, range=rng, data=b64(enc), dir=b64(dd * 0.5 + 0.5)), f)
    return full


def export(path, objects=None, **kw):
    """hgb.export that also writes the baked vertex data."""
    return hgb.export(path, objects, export_attributes=True, **kw)
