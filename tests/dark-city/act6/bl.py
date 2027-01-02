"""Modelling, baking and export helpers for the Blender scripts of the opening.
Everything is authored in the game's frame: Y up, fronts toward +Z."""
import math, os
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

TAU, PI = math.tau, math.pi


def V(*a): return np.array(a if len(a) == 3 else a[0], float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def lerp(a, b, t): return a + (b - a) * t


def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    M = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]
    T = np.eye(4); T[:3, :3] = M; return T
def move(x=0, y=0, z=0): T = np.eye(4); T[:3, 3] = (x, y, z); return T
def scale(x, y=None, z=None): return np.diag([x, x if y is None else y, x if z is None else z, 1.])
def chain(*ms):
    T = np.eye(4)
    for m in ms: T = T @ m
    return T
def frame(o, y, x=None):
    """A transform whose +Y runs along y from origin o."""
    y = unit(y)
    if x is None: x = V(1, 0, 0) if abs(y[0]) < .9 else V(0, 0, 1)
    x = unit(np.asarray(x, float) - y * np.dot(x, y)); z = np.cross(x, y)
    T = np.eye(4); T[:3, 0], T[:3, 1], T[:3, 2], T[:3, 3] = x, y, z, o; return T


def spline(pts, n=8, closed=False):
    P = np.asarray(pts, float)
    if closed: Q = np.vstack([P[-1], P, P[0], P[1]])
    else: Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(len(Q) - 3):
        a, b, c, d = Q[i:i + 4]
        for t in np.arange(n) / n:
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return np.array(out)


def arc(cx, cy, r, a0, a1, n=12, ry=None):
    a = np.linspace(a0, a1, n + 1); return np.c_[cx + r * np.cos(a), cy + (ry or r) * np.sin(a)]


def resample(P, step):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    s = np.linspace(0, d[-1], max(2, int(round(d[-1] / step)) + 1))
    return np.stack([np.interp(s, d, P[:, i]) for i in range(P.shape[1])], 1)


def fillet(pts, r, n=3):
    """Rounds the corners of a polyline."""
    P = np.asarray(pts, float); out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        k = min(r, lu * .45, lv * .45); p, q = b + u / lu * k, b + v / lv * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    out.append(P[-1]); return np.array(out)


class Mesh:
    """Accumulates polygons with per-corner UVs and a material slot per face."""
    def __init__(s): s.v, s.f, s.uv, s.m, s.n = [], [], [], [], 0; s.T = np.eye(4); s.mat = 0; s.stack = []

    def at(s, T):
        m = s
        class C:
            def __enter__(c): m.stack.append(m.T); m.T = m.T @ T; return m
            def __exit__(c, *a): m.T = m.stack.pop()
        return C()

    def add(s, v, f, uv=None, mat=None):
        """v: (n,3); f: list of index tuples; uv: per vertex (n,2) or per corner list."""
        v = np.asarray(v, float); w = v @ s.T[:3, :3].T + s.T[:3, 3]
        flip = np.linalg.det(s.T[:3, :3]) < 0
        per_v = uv is not None and isinstance(uv, np.ndarray) and uv.shape == (len(v), 2)
        for i, face in enumerate(f):
            c = [tuple(uv[j]) for j in face] if per_v else (list(uv[i]) if uv is not None else [(0., 0.)] * len(face))
            g = [j + s.n for j in face]
            if flip: g, c = g[::-1], c[::-1]
            s.f.append(g); s.uv.append(c); s.m.append(s.mat if mat is None else mat)
        s.v.append(w); s.n += len(v); return s

    def grid(s, G, uv=None, wrap=False, wrapv=False, flip=False, mat=None):
        """G[r][c] -> quads. Faces look along (c x r)."""
        G = np.asarray(G, float); R, C = G.shape[:2]
        if uv is None:
            u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[R // 2], axis=0), axis=1))]; w = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, C // 2], axis=0), axis=1))]
            uv = np.stack(np.meshgrid(u, w), -1)
        idx = np.arange(R * C).reshape(R, C); f = []
        for r in range(R - 1 + wrapv):
            for c in range(C - 1 + wrap):
                q = (idx[r, c], idx[r, (c + 1) % C], idx[(r + 1) % R, (c + 1) % C], idx[(r + 1) % R, c])
                f.append(q[::-1] if flip else q)
        return s.add(G.reshape(-1, 3), f, np.asarray(uv).reshape(-1, 2), mat)

    def lathe(s, prof, seg=48, a0=0., a1=TAU, mod=None, uvrect=None, axis='y', mat=None, cap=False):
        """Turns a profile [(r, h)] about +Y (or +Z). The outside lies to the right of travel (h rising)."""
        P = np.asarray(prof, float); full = abs(a1 - a0 - TAU) < 1e-6
        a = np.linspace(a0, a1, seg + 1)
        r = np.repeat(P[:, :1], seg + 1, 1); h = np.repeat(P[:, 1:], seg + 1, 1)
        if mod is not None: r = mod(r, h, a[None, :])
        G = np.stack([r * np.cos(a), h, -r * np.sin(a)], -1)
        if axis == 'z': G = G[..., [0, 2, 1]] * [1, -1, 1]
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = P[:, 0].mean() * (a1 - a0)
        u, w = np.meshgrid(np.linspace(0, 1, seg + 1), d / max(d[-1], 1e-9))
        if uvrect: x0, y0, x1, y1 = uvrect; uv = np.stack([x0 + u * (x1 - x0), y0 + w * (y1 - y0)], -1)
        else: uv = np.stack([u * L, w * d[-1]], -1)
        return s.grid(G, uv, mat=mat)

    def tube(s, path, r, seg=8, closed=False, caps=True, prof=None, up=None, twist=0., uvrect=None, mat=None, flat=1.):
        """Sweeps a circle (or a 2D profile) along a path. r may be a function of 0..1."""
        P = np.asarray(path, float); n = len(P)
        if closed: D = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
        else: D = unit(np.gradient(P, axis=0))
        N = np.zeros_like(P)
        u0 = np.asarray(up if up is not None else ((0, 0, 1) if abs(D[0][2]) < .9 else (0, 1, 0)), float)
        N[0] = unit(u0 - D[0] * np.dot(u0, D[0]))
        for i in range(1, n):
            q = (u0 if up is not None else N[i - 1]); N[i] = unit(q - D[i] * np.dot(q, D[i]))
        B = np.cross(D, N)
        if prof is None:
            a = np.linspace(0, TAU, seg + 1); pr = np.c_[np.cos(a), np.sin(a) * flat]
        else: pr = np.asarray(prof, float); pr = np.vstack([pr, pr[:1]])
        t = np.linspace(0, 1, n); k = np.array([r(x) for x in t]) if callable(r) else np.full(n, float(r))
        if closed: P, N, B, k, t = (np.concatenate([x, x[:1]]) for x in (P, N, B, k, t))
        G = np.empty((len(P), len(pr), 3))
        for i in range(len(P)):
            c, sn = math.cos(twist * t[i]), math.sin(twist * t[i]); q = pr @ np.array([[c, sn], [-sn, c]])
            G[i] = P[i] + (q[:, :1] * N[i] + q[:, 1:] * B[i]) * k[i]
        if uvrect:
            x0, y0, x1, y1 = uvrect; u, w = np.meshgrid(np.linspace(x0, x1, len(pr)), np.linspace(y0, y1, len(P))); uv = np.stack([u, w], -1)
        else: uv = None
        s.grid(G, uv, mat=mat)
        if caps and not closed:
            for i, rev in ((0, True), (len(P) - 1, False)):
                ring = G[i, :-1]; f = list(range(len(ring)))
                cuv = np.tile(uv[i, 0], (len(ring), 1)) if uv is not None else ring[:, :2]
                s.add(ring, [f[::-1] if rev else f], cuv, mat)
        return s

    def box(s, lo, hi, bev=0., mat=None, seg=1):
        lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float)
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector(lo + (np.array(v.co) + .5) * (hi - lo))
        if bev > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, (hi - lo).min() * .45), segments=seg, affect='EDGES', profile=.5)
        return s.bm(bm, mat)

    def bm(s, bm, mat=None, free=True):
        bm.verts.index_update(); v = np.array([x.co[:] for x in bm.verts]); f = [[x.index for x in q.verts] for q in bm.faces]
        if free: bm.free()
        return s.add(v, f, None, mat)

    def prism(s, pts, z0, z1, holes=(), bev=0., mat=None, seg=1):
        """Extrudes an outline in XY from z0 to z1."""
        cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
        for ring in [pts, *holes]:
            sp = cu.splines.new('POLY'); sp.points.add(len(ring) - 1)
            for p, (x, y) in zip(sp.points, ring): p.co = (x, y, 0, 1)
            sp.use_cyclic_u = True
        d = z1 - z0
        if bev > 0: cu.extrude = max(d / 2 - bev, 1e-5); cu.bevel_depth = bev; cu.bevel_resolution = seg - 1; cu.offset = -bev
        else: cu.extrude = d / 2
        ob = bpy.data.objects.new('c', cu); bpy.context.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, (z0 + z1) / 2))
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)
        return s.bm(bm, mat)

    def ball(s, c, r, seg=12, sz=(1, 1, 1), mat=None):
        a = np.linspace(-PI / 2, PI / 2, max(4, seg // 2) + 1)
        with s.at(chain(move(*c), scale(*sz))): return s.lathe(np.c_[np.maximum(np.cos(a), 0) * r, np.sin(a) * r], seg, mat=mat)

    def obj(s, name, weld=1e-5, sharp=50, mats=()):
        me = bpy.data.meshes.new(name); me.from_pydata(np.vstack(s.v).tolist(), [], s.f)
        uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', np.array([c for f in s.uv for c in f], np.float32).ravel())
        me.polygons.foreach_set('material_index', s.m)
        for m in mats: me.materials.append(m)
        if weld:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
            bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=weld); bm.to_mesh(me); bm.free()
        ob = link(bpy.data.objects.new(name, me)); smooth(ob, sharp); return ob


def link(ob): bpy.context.scene.collection.objects.link(ob); return ob


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32
    w = bpy.data.worlds.new('w'); sc.world = w; return sc


def smooth(ob, deg=50):
    me = ob.data; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if deg is not None: me.set_sharp_from_angle(angle=math.radians(deg))
    me.update()


def select(ob, *more):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in (ob, *more): o.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply(ob):
    """Bakes modifiers into the mesh."""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear(); ob.data = me; return ob


def copy(ob, name=None):
    o = ob.copy(); o.data = ob.data.copy(); o.name = name or ob.name + '.c'; return link(o)


def decimate(ob, target):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n > target:
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / n; m.use_collapse_triangulate = True; apply(ob)
    return ob


def subsurf(ob, lv=1):
    m = ob.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = lv; return apply(ob)


def unwrap(ob, margin=.004, angle=66):
    select(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin); bpy.ops.object.mode_set(mode='OBJECT')


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3).astype(float)


def set_verts(ob, v): ob.data.vertices.foreach_set('co', np.asarray(v, np.float32).ravel()); ob.data.update()


def extract(ob, mat=None, world=True):
    """Triangles of an object (or of one material slot) with split normals and UVs."""
    me = ob.data; me.calc_loop_triangles()
    nt, nl = len(me.loop_triangles), len(me.loops)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
    if mat is not None:
        mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi); tl = tl[mi == mat]
    lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    uv = np.zeros(nl * 2, np.float32)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    P = verts(ob)
    if world:
        M = np.array(ob.matrix_world); P = P @ M[:3, :3].T + M[:3, 3]; cn = unit(cn @ np.linalg.inv(M[:3, :3]))
    L = tl.ravel()
    key = np.c_[lv[L], np.round(cn[L] * 200), np.round(uv[L] * 20000)].astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    K = L[first]
    return dict(p=P[lv[K]], n=cn[K].astype(float), uv=uv[K].astype(float), t=inv.reshape(-1, 3), vi=lv[K])


# ---------------------------------------------------------------- ray-traced occlusion per vertex
def bvh(objs):
    V_, F, n = [], [], 0
    for ob in objs:
        me = ob.data; me.calc_loop_triangles(); M = np.array(ob.matrix_world); P = verts(ob) @ M[:3, :3].T + M[:3, 3]
        t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t)
        V_.append(P); F.append(t.reshape(-1, 3) + n); n += len(P)
    return BVHTree.FromPolygons(np.vstack(V_).tolist(), np.vstack(F).tolist())


def occlusion(tree, P, N, dist=1., rays=24, eps=None):
    eps = eps or dist * .004
    i = np.arange(rays) + .5; r = np.sqrt(i / rays) * .97; a = i * 2.399963
    H = np.c_[r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)]
    key = np.round(np.c_[P / (dist * .01), N * 3]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    p, n = P[first], N[first]
    up = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1, 0.]], [[1, 0, 0.]])
    T = unit(np.cross(up, n)); B = np.cross(n, T)
    ang = np.random.default_rng(1).random(len(p))[:, None] * TAU; ca, sa = np.cos(ang), np.sin(ang)
    T, B = T * ca + B * sa, B * ca - T * sa
    out = np.ones(len(p)); rc = tree.ray_cast
    for s0 in range(0, len(p), 2000):
        sl = slice(s0, s0 + 2000)
        D = (H[None, :, :1] * T[sl, None] + H[None, :, 1:2] * B[sl, None] + H[None, :, 2:] * n[sl, None]).tolist()
        O = (p[sl] + n[sl] * eps).tolist()
        for j, o in enumerate(O):
            ov = Vector(o); occ = 0.
            for d in D[j]:
                h = rc(ov, d, dist)[3]
                if h is not None: occ += 1 - (h / dist) ** 1.5
            out[s0 + j] = 1 - occ / rays
    return out[inv.ravel()]


# ---------------------------------------------------------------- baking to images
def material(name, color=(.8, .8, .8), metal=0., rough=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    return m


def bake(ob, kind, size, samples=32, dist=None, src=None, extrude=.05, margin=8):
    """Bakes AO, NORMAL or EMIT of an object into a float array, top row first."""
    sc = bpy.context.scene; sc.cycles.samples = samples
    if dist: sc.world.light_settings.distance = dist
    w, h = (size, size) if isinstance(size, int) else size
    img = bpy.data.images.new('bake', w, h, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    img.generated_color = (0, 0, 0, 0)
    if not ob.data.materials: ob.data.materials.append(material('m'))
    nodes = []
    for m in ob.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; nodes.append((m, n))
    sc.render.bake.margin = margin; sc.render.bake.use_clear = True
    if src: select(ob, *src); bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=extrude, max_ray_distance=extrude * 2)
    else: select(ob); bpy.ops.object.bake(type=kind, use_selected_to_active=False)
    a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a)
    for m, n in nodes: m.node_tree.nodes.remove(n)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1].copy()


def emit_material(name, build):
    """A material that emits whatever socket build(nodes, links) returns."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(build(nt.nodes, nt.links), e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0]); return m


def bake_emit(ob, build, size, samples=4, **kw):
    keep = list(ob.data.materials); m = emit_material('e', build)
    if not keep: ob.data.materials.append(m)
    for i in range(len(keep)): ob.data.materials[i] = m
    a = bake(ob, 'EMIT', size, samples, **kw)
    for i, k in enumerate(keep): ob.data.materials[i] = k
    if not keep: ob.data.materials.clear()
    return a


BIAS = 64.   # emission cannot go negative


def _biased(nodes, links, s):
    a = nodes.new('ShaderNodeVectorMath'); a.operation = 'ADD'; a.inputs[1].default_value = (BIAS, BIAS, BIAS); links.new(s, a.inputs[0]); return a.outputs[0]


def attr_socket(name):
    def b(nodes, links):
        n = nodes.new('ShaderNodeAttribute'); n.attribute_name = name; return _biased(nodes, links, n.outputs['Vector'])
    return b


def geo_socket(which='Position'):
    def b(nodes, links): return _biased(nodes, links, nodes.new('ShaderNodeNewGeometry').outputs[which])
    return b


def bake_vec(ob, build, size):
    a = bake_emit(ob, build, size, 1, margin=0); return a[..., :3] - BIAS, a[..., 0] > 0


def set_attr(ob, name, a):
    a = np.asarray(a, np.float32)
    if a.ndim == 1: a = np.repeat(a[:, None], 3, 1)
    at = ob.data.attributes.get(name) or ob.data.attributes.new(name, 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', a.ravel())


def preview(path, eye, at, lens=50, size=(800, 450), samples=24, up='Y'):
    """A quick look at the scene, for checking models."""
    sc = bpy.context.scene; cam = bpy.data.cameras.new('cam'); cam.lens = lens; cam.clip_start = .01
    ob = link(bpy.data.objects.new('cam', cam)); sc.camera = ob
    e, t = Vector(eye), Vector(at); f = (t - e).normalized(); u = Vector((0, 1, 0) if up == 'Y' else (0, 0, 1))
    r = f.cross(u).normalized(); u = r.cross(f)
    M = Matrix((r, u, -f)).transposed().to_4x4(); M.translation = e; ob.matrix_world = M
    w = sc.world; w.use_nodes = True; bg = w.node_tree.nodes.get('Background')
    if bg: bg.inputs[0].default_value = (.3, .3, .32, 1); bg.inputs[1].default_value = .6
    L = bpy.data.lights.new('k', 'SUN'); L.energy = 3; L.angle = .3; lo = link(bpy.data.objects.new('k', L))
    d = (r * -.6 + u * -.8 + f * .6).normalized(); lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = size; sc.cycles.samples = samples; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ob); bpy.data.objects.remove(lo)


# ---------------------------------------------------------------- structure
def _frame(a, b, up=(0, 1, 0)):
    a, b = np.asarray(a, float), np.asarray(b, float); z = unit(b - a); up = np.asarray(up, float)
    if abs(np.dot(z, up)) > .98: up = V(0, 0, 1) if abs(z[2]) < .9 else V(1, 0, 0)
    x = unit(np.cross(up, z)); y = np.cross(z, x)
    T = np.eye(4); T[:3, 0], T[:3, 1], T[:3, 2], T[:3, 3] = x, y, z, a; return T, float(np.linalg.norm(b - a))


def _section(s, prof, L, cuts=0, caps=True, mat=None):
    """Extrudes a closed 2D section along +Z, counter-clockwise seen from +Z."""
    pr = np.asarray(prof, float)
    if 0.5 * np.sum(pr[:, 0] * np.roll(pr[:, 1], -1) - np.roll(pr[:, 0], -1) * pr[:, 1]) < 0: pr = pr[::-1]
    ring = np.vstack([pr, pr[:1]]); zs = np.linspace(0, L, cuts + 2)
    G = np.array([[(x, y, z) for x, y in ring] for z in zs])
    s.grid(G, mat=mat)
    if caps:
        for z, rev in ((0, True), (L, False)):
            f = list(range(len(pr))); s.add(np.c_[pr, np.full(len(pr), z)], [f[::-1] if rev else f], pr.copy(), mat)
    return s


def _beam(s, a, b, w, h=None, up=(0, 1, 0), c=0., cuts=0, caps=True, mat=None):
    h = h or w; T, L = _frame(a, b, up); x, y = w / 2, h / 2
    pr = [(-x + c, -y), (x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c)] if c else [(-x, -y), (x, -y), (x, y), (-x, y)]
    with s.at(T): return s.section(pr, L, cuts, caps, mat)


def _ibeam(s, a, b, w, h, t=None, up=(0, 1, 0), cuts=0, caps=True, mat=None):
    t = t or max(.012, w * .12); T, L = _frame(a, b, up); x, y, k = w / 2, h / 2, t / 2
    pr = [(-x, -y), (x, -y), (x, -y + t), (k, -y + t), (k, y - t), (x, y - t), (x, y), (-x, y), (-x, y - t), (-k, y - t), (-k, -y + t), (-x, -y + t)]
    with s.at(T): return s.section(pr, L, cuts, caps, mat)


def _sweep(s, path, prof, up=(0, 0, 1), caps=True, closed=False, mat=None):
    """Sweeps a section along a path; prof x runs along `up`, y across."""
    pr = np.asarray(prof, float)
    if 0.5 * np.sum(pr[:, 0] * np.roll(pr[:, 1], -1) - np.roll(pr[:, 0], -1) * pr[:, 1]) < 0: pr = pr[::-1]
    return s.tube(path, 1., prof=pr, up=up, caps=caps, closed=closed, mat=mat)


def _bar(s, path, w, t, up=(0, 0, 1), c=0., **kw):
    """A flat bar: w across the path, t thick along `up`."""
    x, y = t / 2, w / 2
    pr = [(-x + c, -y), (x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c)] if c else [(-x, -y), (x, -y), (x, y), (-x, y)]
    return s.sweep(path, pr, up, **kw)


def _stud(s, p, n=(0, 0, 1), r=.015, mat=None):
    with s.at(frame(p, n)):
        a = np.linspace(0, TAU, 7)[:-1]
        v = [(r * math.cos(q), 0, -r * math.sin(q)) for q in a] + [(0, r * .7, 0)]
        return s.add(v, [(i, (i + 1) % 6, 6) for i in range(6)], None, mat)


def _cyl(s, a, b, r, seg=10, r2=None, caps=True, mat=None):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); r2 = r if r2 is None else r2
    pr = ([(0, 0)] if caps else []) + [(r, 0), (r2, L)] + ([(0, L)] if caps else [])
    with s.at(frame(a, b - a)): return s.lathe(pr, seg, mat=mat)


def _slab(s, lo, hi, c=0., mat=None, axis=1, cuts=0):
    """A box as an extruded, chamfered section."""
    lo, hi = np.minimum(lo, hi).astype(float), np.maximum(lo, hi).astype(float); m = (lo + hi) / 2; d = hi - lo
    a, b = m.copy(), m.copy(); a[axis] = lo[axis]; b[axis] = hi[axis]
    if axis == 1: return s.beam(a, b, d[0], d[2], up=(0, 0, 1), c=c, cuts=cuts, mat=mat)
    if axis == 0: return s.beam(a, b, d[2], d[1], up=(0, 1, 0), c=c, cuts=cuts, mat=mat)
    return s.beam(a, b, d[0], d[1], up=(0, 1, 0), c=c, cuts=cuts, mat=mat)


Mesh.section, Mesh.beam, Mesh.ibeam, Mesh.sweep, Mesh.bar, Mesh.stud, Mesh.cyl, Mesh.slab = _section, _beam, _ibeam, _sweep, _bar, _stud, _cyl, _slab


def xy(pts, z=0.): return np.array([(p[0], p[1], z) for p in pts], float)


def scroll(cx, cy, r, a0, turns=1.5, d=1, n=24, k=.85):
    t = np.linspace(0, 1, n); a = a0 + d * t * turns * TAU; q = r * (1 - k * t)
    return np.c_[cx + q * np.cos(a), cy + q * np.sin(a)]


class Kit:
    """Collects pieces of architecture for `pieces()` in js/acts/act6/models.js."""
    def __init__(s, slots, **meta):
        from common import Meshes
        s.M = Meshes(**meta); s.slots = list(slots); s.objs = []

    def mesh(s): return Mesh()
    def i(s, slot): return s.slots.index(slot)

    def piece(s, name, fn, dist=.6, rays=16, sharp=40, low=True, ground=None):
        """fn(mesh, hi) draws the piece; a lighter twin is drawn with hi False."""
        for hi in ((True, False) if low else (True,)):
            m = Mesh(); m.use = lambda slot, m=m: setattr(m, 'mat', s.i(slot)); fn(m, hi)
            ob = m.obj(name + ('' if hi else '~'), weld=1e-4, sharp=sharp)
            occ = [ob]
            if ground is not None:
                g = Mesh().slab((-50, ground - 1, -50), (50, ground, 50)).obj('ground'); occ.append(g)
            tree = bvh(occ)
            for j, slot in enumerate(s.slots):
                e = extract(ob, j)
                if not len(e['t']): continue
                P, N, uv, t = e['p'], e['n'], e['uv'], e['t']
                # faces drawn without UVs get them projected in metres
                bare = np.all(uv == 0, 1)
                if bare.any():
                    ax = np.abs(N).argmax(1); pr = np.where(ax[:, None] == 0, P[:, [2, 1]], np.where(ax[:, None] == 1, P[:, [0, 2]], P[:, [0, 1]]))
                    uv = np.where(bare[:, None], pr, uv)
                ao = occlusion(tree, P, N, dist, rays if hi else 8) if slot != 'glow' else None
                s.M.add(f'{name}/{slot}' + ('' if hi else '~'), P, N, t, uv, ao=ao)
            if ground is not None: bpy.data.objects.remove(occ[1])
            print(f'  {ob.name}: {sum(len(p.vertices) - 2 for p in ob.data.polygons)} tris', flush=True)
            if hi: s.objs.append(ob)
            else: bpy.data.objects.remove(ob)
        return s.objs[-1]

    def save(s, name): s.M.save(name)
