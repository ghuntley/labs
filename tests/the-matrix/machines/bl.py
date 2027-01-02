"""Blender side of the machine pipeline: voxel remeshing and decimation for distant shells,
unwrapping, and Cycles previews."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector
from kit import Mesh, norm, vnormals


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_b(v): v = np.asarray(v); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def to_g(v): v = np.asarray(v); return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def obj(name, v, f, n=None, uv=None, col=None):
    me = bpy.data.meshes.new(name); v = to_b(v).astype(np.float32); f = np.asarray(f, np.int32)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    if n is not None: me.normals_split_custom_set_from_vertices(to_b(n).astype(np.float32).tolist())
    if uv is not None:
        l = me.uv_layers.new(name='UVMap'); u = np.asarray(uv, np.float32)[f.ravel()].copy(); u[:, 1] = 1 - u[:, 1]; l.data.foreach_set('uv', u.ravel())
    if col is not None:
        a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def select(objs):
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old); return o


def read(o, uv=True):
    """Mesh in game space with split normals and UVs."""
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = to_g(co.reshape(-1, 3))
    cn = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', cn); cn = to_g(cn.reshape(-1, 3))
    tl = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl); tv = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tv)
    U = np.zeros((nt * 3, 2))
    if uv and me.uv_layers:
        u = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', u); U = u.reshape(-1, 2)[tl].astype(float); U[:, 1] = 1 - U[:, 1]
    V, N = co[tv].astype(float), cn[tl].astype(float)
    key = np.round(np.c_[V * 5000, N * 100, U * 20000]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return Mesh(V[first], N[first], U[first], inv.reshape(-1, 3))


def shell(v, f, voxel, tris, smooth=2, angle=66, unwrap=True, margin=0.01, sharp=60):
    """A watertight, simplified envelope of a triangle soup, unwrapped."""
    o = obj('shell', v, f)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.adaptivity = 0
    if smooth: s = o.modifiers.new('s', 'SMOOTH'); s.factor = 0.5; s.iterations = smooth
    apply(o)
    # keep only the outer skin: drop enclosed bubbles
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); seen = set(); isl = []
    for v0 in bm.verts:
        if v0.index in seen: continue
        st = [v0]; seen.add(v0.index); cur = []
        while st:
            a = st.pop(); cur.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); st.append(b)
        isl.append(cur)
    big = max(len(i) for i in isl)
    bmesh.ops.delete(bm, geom=[a for i in isl if len(i) < big * 0.05 for a in i], context='VERTS'); bm.to_mesh(o.data); bm.free()
    o.data.calc_loop_triangles(); n0 = len(o.data.loop_triangles)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / max(n0, 1)); d.use_collapse_triangulate = True; apply(o)
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(sharp))
    if unwrap: unwrap_obj(o, angle, margin)
    r = read(o); bpy.data.objects.remove(o); return r


def unwrap_obj(o, angle=66, margin=0.01):
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def decimate(m, ratio, sharp=50):
    o = obj('d', m.v, m.f, m.n, m.uv)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True; apply(o)
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(sharp)); r = read(o); bpy.data.objects.remove(o); return r


# ------------------------------------------------------------------ previews
def _img(name, a, data):
    H, W = a.shape[:2]; im = bpy.data.images.new(name, W, H, alpha=False, is_data=data)
    px = np.ones((H, W, 4), np.float32); px[..., :3] = a[::-1]; im.pixels.foreach_set(px.ravel()); im.pack(); return im


def material(name, col=(0.3, 0.3, 0.3), rough=0.4, metal=0.8, emit=None, maps=None, vcol=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*emit[:3], 1); p.inputs['Emission Strength'].default_value = emit[3]
    if vcol:
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'; t.links.new(a.outputs[0], p.inputs['Base Color'])
    if maps:
        c, o, n = maps
        def tex(nm, a, d): x = t.nodes.new('ShaderNodeTexImage'); x.image = _img(name + nm, a, d); return x
        tc, to = tex('c', c, False), tex('o', o, True)
        n2 = n.copy(); xy = n2[..., :2] * 2 - 1; n2[..., 2] = np.sqrt(np.clip(1 - (xy ** 2).sum(-1), 0, 1)) * 0.5 + 0.5
        tn = tex('n', n2, True)
        sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(to.outputs[0], sp.inputs[0])
        mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 0.7
        t.links.new(tc.outputs[0], mx.inputs[6]); t.links.new(sp.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], p.inputs['Base Color'])
        t.links.new(sp.outputs[1], p.inputs['Roughness']); t.links.new(sp.outputs[2], p.inputs['Metallic'])
        nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(tn.outputs[0], nm.inputs['Color']); t.links.new(nm.outputs[0], p.inputs['Normal'])
    return m


def preview(path, views, centre=(0, 0, 0), dist=6, res=(800, 600), samples=24, lens=60, dark=False):
    """views: {name: direction from the centre to the camera}."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
    k = 0.25 if dark else 1.0
    cr.color_ramp.elements[0].color = (0.03 * k, 0.035 * k, 0.04 * k, 1); cr.color_ramp.elements[1].position = 0.8; cr.color_ramp.elements[1].color = (0.9 * k, 1.0 * k, 1.1 * k, 1)
    cd = bpy.data.cameras.new('c'); cd.lens = lens; cd.clip_end = dist * 20; cd.clip_start = dist / 100
    cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    lights = []
    for nm, e, col in (('k', 1.0, (1, 0.97, 0.94)), ('r', 0.8, (0.7, 0.85, 1.0))):
        ld = bpy.data.lights.new(nm, 'AREA'); ld.energy = e * 60 * dist * dist; ld.size = dist * 0.5; ld.color = col
        lo = bpy.data.objects.new(nm, ld); sc.collection.objects.link(lo); lights.append(lo)
    c = Vector(to_b(np.array(centre, float)))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for name, d in views.items():
        dd, cc, ds = (d if isinstance(d, tuple) and len(d) == 3 and hasattr(d[0], '__len__') else (d, centre, dist))
        c = Vector(to_b(np.array(cc, float))); D = Vector(to_b(norm(dd)))
        cam.location = c + D * ds; cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        side = D.cross(Vector((0, 0, 1))).normalized()
        for lo, off in zip(lights, (D + side * 0.9 + Vector((0, 0, 1.1)), -D - side * 0.8 + Vector((0, 0, 0.6)))):
            lo.location = c + off.normalized() * dist; lo.rotation_euler = (c - lo.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}_{name}.jpg'; bpy.ops.render.render(write_still=True)
    for o in lights + [cam]: bpy.data.objects.remove(o)


def show(k, mats, B=None, groups=None, place=None, hi=False, emit=(1, 0.05, 0.1, 6)):
    """Put a kit in the scene for previews. place: {group: [matrices]}."""
    import bake
    from kit import T
    surf = material('surf', maps=(B.col, B.orm, B.nrm)) if B else material('clay', vcol=True, rough=0.45, metal=0.6)
    glow = material('glow', (0.05, 0, 0), emit=emit)
    objs = []
    for g in (groups or [g for g in k.groups if not g.startswith('@')]):
        for M in (place or {}).get(g, [np.eye(4)]):
            for kind in ('surf', 'glow'):
                V, N, U, C, Fc = [], [], [], [], []; nv = 0
                items = [(p, None) for p in k.parts if p.group == g]
                for i in k.insts:
                    if i['group'] == g: items += [(p, i['m']) for p in k.parts if p.group == '@' + i['proto']]
                for p, im in items:
                    if (p.kind == 'surf') != (kind == 'surf'): continue
                    m = (p.hi if hi else p.lo)
                    if m is None or not len(m.f): continue
                    m = m.xf(M if im is None else M @ im)
                    V.append(m.v); N.append(m.n); U.append(m.uv); Fc.append(m.f + nv); nv += len(m.v)
                    if not B and kind == 'surf': C.append(np.tile(np.asarray(mats[p.mat]['col']) * 2.2 * (0.8 + 0.4 * p.seed), (len(m.v), 1)))
                if not V: continue
                o = obj(g + kind, np.vstack(V), np.vstack(Fc), np.vstack(N), np.vstack(U) if B and kind == 'surf' else None, np.vstack(C) if C else None)
                o.data.materials.append(surf if kind == 'surf' else glow); objs.append(o)
    return objs
