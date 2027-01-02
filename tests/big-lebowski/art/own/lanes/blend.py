"""Modelling through Blender: quad cages smoothed by subdivision, bevelled solids and booleans.
Coordinates in and out are game space (Y up)."""
import math
import numpy as np
import bpy, bmesh
import bridge
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def tob(p): return (float(p[0]), float(-p[2]), float(p[1]))


class Cage:
    """A quad cage with a material slot per face and optional creases. Coincident vertices merge."""
    def __init__(s):
        s.v, s.f, s.slots, s.crease, s.key = [], [], [], {}, {}

    def vert(s, p):
        k = (round(float(p[0]), 4), round(float(p[1]), 4), round(float(p[2]), 4))
        i = s.key.get(k)
        if i is None: i = s.key[k] = len(s.v); s.v.append(tuple(float(c) for c in p))
        return i

    def slot(s, name):
        if name not in s.slots: s.slots.append(name)
        return s.slots.index(name)

    def face(s, idx, mat):
        idx = list(dict.fromkeys(idx))
        if len(idx) >= 3: s.f.append((idx, s.slot(mat)))

    def edge(s, a, b, w=1.):
        if a != b: s.crease[frozenset((a, b))] = w

    def grid(s, G, mat, rows=(), cols=(), w=1.):
        """G[r][c] points. mat: name or fn(r, c) -> name or None to leave a hole. rows/cols: creased lines."""
        I = [[s.vert(p) for p in row] for row in G]
        for r in range(len(I) - 1):
            for c in range(len(I[0]) - 1):
                m = mat(r, c) if callable(mat) else mat
                if m: s.face([I[r][c], I[r][c + 1], I[r + 1][c + 1], I[r + 1][c]], m)
        for r in rows:
            for c in range(len(I[0]) - 1): s.edge(I[r][c], I[r][c + 1], w)
        for c in cols:
            for r in range(len(I) - 1): s.edge(I[r][c], I[r + 1][c], w)
        return I

    def build(s, levels=1, recalc=True, solid=0, sharp=None, bevel=0, keep=True):
        me = bpy.data.meshes.new('cage'); me.from_pydata([tob(p) for p in s.v], [], [f for f, _ in s.f]); me.update()
        for n in s.slots: me.materials.append(bpy.data.materials.get(n) or bpy.data.materials.new(n))
        me.polygons.foreach_set('material_index', [k for _, k in s.f])
        bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
        if s.crease:
            cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
            for e in bm.edges:
                w = s.crease.get(frozenset((e.verts[0].index, e.verts[1].index)))
                if w: e[cl] = w
        if recalc: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces: f.smooth = True
        bm.to_mesh(me); bm.free()
        o = link(me)
        if bevel: mod(o, 'BEVEL', width=bevel, segments=2, limit_method='ANGLE')
        if levels: mod(o, 'SUBSURF', levels=levels, render_levels=levels, boundary_smooth='PRESERVE_CORNERS' if keep else 'ALL')
        if solid: mod(o, 'SOLIDIFY', thickness=solid, offset=-1, use_even_offset=False)
        if sharp: sharpen(o, sharp)
        return o


def link(me, name='o'):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, b in k.items(): setattr(m, a, b)
    return m


def sharpen(o, deg=40):
    """Applies modifiers and splits normals along edges sharper than `deg`."""
    apply(o); bm = bmesh.new(); bm.from_mesh(o.data)
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(deg)
    for f in bm.faces: f.smooth = True
    bm.to_mesh(o.data); bm.free(); return o


def apply(o):
    if not o.modifiers: return o
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old); return o


def parts(o):
    """{slot: (v, n, t)} of an object, which is then dropped."""
    out = {}
    for k, v, n, u, t in bridge.extract(o):
        name = o.material_slots[k].material.name.split('.')[0] if k < len(o.material_slots) and o.material_slots[k].material else '*'
        out[name] = (v, n, t)
    drop(o); return out


def emit(m, o, mats):
    """Adds object `o` to kit mesh m. mats: {slot: (surface, tint) | fn(v, n, t)} or one (surface, tint)."""
    P = parts(o)
    for name, (v, n, t) in P.items():
        spec = mats if isinstance(mats, tuple) else mats.get(name, mats.get('*'))
        if spec is None: continue
        if callable(spec): spec(v, n, t)
        else:
            with m.use(*spec): m.add(v, t, n)
    return P


def drop(o):
    me = o.data; bpy.data.objects.remove(o)
    if me and not me.users: bpy.data.meshes.remove(me)


def solid(vf, bevel=.01, seg=2, sharp=40, levels=0, mat=None):
    """A hard-surface solid from (verts, faces) in game space, bevelled."""
    V, F = vf
    me = bpy.data.meshes.new('s'); me.from_pydata([tob(p) for p in V], [], [list(f) for f in F]); me.update()
    if mat: me.materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = link(me)
    if bevel: mod(o, 'BEVEL', width=bevel, segments=seg, limit_method='ANGLE', angle_limit=math.radians(30))
    if levels: mod(o, 'SUBSURF', levels=levels, render_levels=levels)
    return sharpen(o, sharp)


def prism(outline, a, b, axis='x'):
    """(verts, faces) of a 2D outline extruded along an axis. outline is (z, y) for x, (x, y) for z, (x, z) for y."""
    P = {'x': lambda u, v, w: (w, v, u), 'z': lambda u, v, w: (u, v, w), 'y': lambda u, v, w: (u, w, v)}[axis]
    n = len(outline); V = [P(u, v, a) for u, v in outline] + [P(u, v, b) for u, v in outline]
    F = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    return V, F


def cube(x0, y0, z0, x1, y1, z1):
    return prism([(z0, y0), (z1, y0), (z1, y1), (z0, y1)], x0, x1, 'x')


def cylinder(r, a, b, axis='x', c=(0, 0), n=24):
    return prism([(c[0] + r * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(2 * math.pi * i / n)) for i in range(n)], a, b, axis)


def join(*vfs):
    V, F = [], []
    for v, f in vfs:
        o = len(V); V += list(v); F += [[i + o for i in q] for q in f]
    return V, F


def cut(o, vf, mat=None, op='DIFFERENCE'):
    """Boolean with a cutter solid. Faces left by the cutter take slot `mat`."""
    apply(o); c = solid(vf, 0, mat=mat)
    mod(o, 'BOOLEAN', operation=op, object=c, solver='EXACT', material_mode='TRANSFER', use_self=False)
    apply(o); drop(c); return o


def bvh(P):
    """A BVH over {slot: (v, n, t)} or one (v, n, t)."""
    L = list(P.values()) if isinstance(P, dict) else [P]
    V, T, off = [], [], 0
    for v, n, t in L: V.append(v); T.append(np.asarray(t) + off); off += len(v)
    return BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(T).tolist(), all_triangles=True)


def hit(B, o, d, far=20.):
    h = B.ray_cast(Vector(o), Vector(d), far)
    return None if h[0] is None else (np.array(h[0]), np.array(h[1]))
