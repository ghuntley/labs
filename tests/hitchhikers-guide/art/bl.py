"""Helpers shared by the Blender build scripts. Arrays are in game space (Y up, +Z front)."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for p in os.environ.get('HG_BPY', '/tmp/hg/art/bpy').split(':'):
    if p and p not in sys.path: sys.path.append(p)
sys.dont_write_bytecode = True
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree


def to_b(v): v = np.asarray(v, float); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def to_g(v): v = np.asarray(v, float); return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
def B(x, y, z): return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 32
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    return sc


def mesh_obj(name, v, t, uv=None, nrm=None, smooth=True):
    me = bpy.data.meshes.new(name)
    v = to_b(v); t = np.asarray(t, np.int32)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel())
    me.loops.add(t.size); me.loops.foreach_set('vertex_index', t.ravel())
    me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(len(t), dtype=np.int32) * 3)
    me.update(calc_edges=True)
    if uv is not None:
        l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.asarray(uv, np.float32)[t.ravel()].ravel())
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    if nrm is not None: me.normals_split_custom_set_from_vertices(to_b(nrm).tolist())
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def select(ob):
    for o in bpy.context.scene.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear(); ob.data = me
    return ob


def verts(ob, world=True):
    me = ob.data; a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3).astype(float)
    if world:
        M = np.array(ob.matrix_world); a = a @ M[:3, :3].T + M[:3, 3]
    return to_g(a)


def tris(ob):
    me = ob.data; me.calc_loop_triangles()
    a = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', a)
    return a.reshape(-1, 3)


def extract(ob, uv=True, attrs=()):
    """Split mesh into render vertices. Returns dict of arrays in game space."""
    me = ob.data; me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float)
    M = np.array(ob.matrix_world)
    co = to_g(co @ M[:3, :3].T + M[:3, 3])
    N = np.linalg.inv(M[:3, :3]).T
    cn = to_g(cn @ N.T); cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9)
    cols = [vi[li][:, None].astype(np.int64), np.round(cn[li] * 200).astype(np.int64)]
    U = None
    if uv and me.uv_layers:
        U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)[li]
        cols.append(np.round(U * 4096).astype(np.int64))
    A = {}
    for name in attrs:
        at = me.attributes[name]; n = {'FLOAT': 1, 'FLOAT_VECTOR': 3, 'FLOAT_COLOR': 4, 'BYTE_COLOR': 4, 'FLOAT2': 2, 'INT': 1}[at.data_type]
        buf = np.empty(len(at.data) * n, np.float32); at.data.foreach_get({'FLOAT_VECTOR': 'vector', 'FLOAT_COLOR': 'color', 'BYTE_COLOR': 'color'}.get(at.data_type, 'value'), buf)
        buf = buf.reshape(-1, n); A[name] = buf[li] if at.domain == 'CORNER' else buf[vi[li]]
        if at.domain == 'CORNER': cols.append(np.round(A[name] * 255).astype(np.int64))
    key = np.concatenate(cols, 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = vi[li][first]
    out = dict(pos=co[src], nrm=cn[li][first], tri=inv.reshape(-1, 3), mat=mi, src=src)
    if U is not None: out['uv'] = U[first]
    for k, a in A.items(): out[k] = a[first]
    return out


def ao_rays(v, n, t, rays=24, dist=0.5, occluders=None, seed=1, bias=0.002):
    """Ambient occlusion per vertex, traced with Blender's BVH."""
    ov, ot = (v, t) if occluders is None else occluders
    bvh = BVHTree.FromPolygons([tuple(p) for p in np.asarray(ov).tolist()], np.asarray(ot).tolist())
    rng = np.random.default_rng(seed)
    # cosine-weighted hemisphere in tangent space
    k = np.arange(rays) + 0.5; r = np.sqrt(k / rays); a = k * 2.39996
    H = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    n = np.asarray(n, float)
    ref = np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    T = np.cross(n, ref); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); Bt = np.cross(n, T)
    rot = rng.random(len(v)) * 6.283
    c, s = np.cos(rot)[:, None], np.sin(rot)[:, None]
    T2 = T * c + Bt * s; B2 = Bt * c - T * s
    D = H[None, :, 0:1] * T2[:, None] + H[None, :, 1:2] * B2[:, None] + H[None, :, 2:3] * n[:, None]
    O = (np.asarray(v) + n * bias).tolist(); D = D.tolist()
    out = np.ones(len(v)); cast = bvh.ray_cast
    for i in range(len(v)):
        o = O[i]; occ = 0.0
        for d in D[i]:
            h = cast(o, d, dist)
            if h[0] is not None: occ += 1 - h[3] / dist
        out[i] = 1 - occ / rays
    return out


def vnormals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.zeros_like(v, dtype=float)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def material(name, color=(0.8, 0.8, 0.8), rough=0.6, metal=0.0, tex=None, alpha=False, emit=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = 2
    if tex:
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(tex, check_existing=True)
        nt.links.new(n.outputs['Color'], p.inputs['Base Color'])
        if alpha: nt.links.new(n.outputs['Alpha'], p.inputs['Alpha'])
    m.diffuse_color = (*color, 1)
    return m


def preview(path, eye, target, lens=50, res=(800, 800), samples=24, light=3.0):
    sc = bpy.context.scene
    cam = bpy.data.objects.get('pvcam')
    if not cam:
        cam = bpy.data.objects.new('pvcam', bpy.data.cameras.new('pvcam')); sc.collection.objects.link(cam)
        sun = bpy.data.objects.new('pvsun', bpy.data.lights.new('pvsun', 'SUN')); sc.collection.objects.link(sun)
        sun.data.energy = light; sun.data.angle = 0.2; sun.rotation_euler = (math.radians(50), 0, math.radians(30))
        bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.55, 0.6, 0.7, 1); bg.inputs[1].default_value = 0.8
    cam.location = B(*eye); d = B(*target) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens; cam.data.clip_end = 5000
    sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = res; sc.cycles.samples = samples
    sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)


def simplify(v, t, uv, target, protect=None):
    """Collapse-decimate a split mesh in Blender, keeping uv seams. Returns v, t, uv, nrm."""
    ob = mesh_obj('tmp', v, t, uv=uv)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    if protect is not None:
        dl = bm.verts.layers.deform.verify()
        for i, bv in enumerate(bm.verts): bv[dl][0] = float(protect[i])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(ob.data); bm.free()
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / len(t)); m.use_collapse_triangulate = True
    if protect is not None:
        ob.vertex_groups.new(name='p'); m.vertex_group = 'p'; m.invert_vertex_group = True; m.vertex_group_factor = 4
    apply_mods(ob)
    e = extract(ob)
    me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return e['pos'], e['tri'], e['uv'].astype(float), e['nrm']
