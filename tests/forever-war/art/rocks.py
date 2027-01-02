# blender -b --python rocks.py -- <cache> <work>
# Reduces scanned CC0 rocks to game meshes and bakes their colour and relief
# from the full scan onto one shared atlas.
import bpy, bmesh, sys, os, glob, math, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import ROCKS

cache, work = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(work, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 4
SIZE = 2048
TRIS = {'rock1': 1400, 'rock2': 1200, 'rock3': 700, 'rock4': 900, 'rock5': 1200, 'cliff1': 2400}
pairs = []
for i, (name, src) in enumerate(ROCKS.items()):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glob.glob(f'{cache}/ph/{src}/*.gltf')[0])
    new = [o for o in bpy.data.objects if o not in before]
    ms = [o for o in new if o.type == 'MESH']; others = [o for o in new if o.type != 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(ms) > 1: bpy.ops.object.join()
    hi = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in others: bpy.data.objects.remove(o)
    co = np.zeros(len(hi.data.vertices) * 3, np.float32); hi.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lo_, hi_ = co.min(0), co.max(0); ext = (hi_ - lo_)
    k = 2.0 / max(ext[0], ext[1])  # normalise to 2 m across
    co = (co - [(lo_[0] + hi_[0]) / 2, (lo_[1] + hi_[1]) / 2, lo_[2]]) * k + [i * 5, 0, 0]
    hi.data.vertices.foreach_set('co', co.astype(np.float32).ravel()); hi.data.update()
    lo = hi.copy(); lo.data = hi.data.copy(); lo.name = name; sc.collection.objects.link(lo)
    bm = bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002); bm.to_mesh(lo.data); bm.free()
    while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
    md = lo.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, TRIS[name] / max(1, len(lo.data.polygons))); md.use_collapse_triangulate = True
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    bpy.ops.object.modifier_apply(modifier='d')
    for p in lo.data.polygons: p.use_smooth = True
    lo.data.materials.clear()
    pairs.append((name, hi, lo, i * 5))
    print('##', name, len(lo.data.polygons), flush=True)

# join lows with a group attribute, unwrap together
for gi, (name, hi, lo, _) in enumerate(pairs):
    a = lo.data.attributes.new('g', 'INT', 'FACE'); a.data.foreach_set('value', [gi] * len(lo.data.polygons))
bpy.ops.object.select_all(action='DESELECT')
for _, _, lo, _ in pairs: lo.select_set(True)
bpy.context.view_layer.objects.active = pairs[0][2]
bpy.ops.object.join(); low = bpy.context.view_layer.objects.active
bpy.ops.object.select_all(action='DESELECT')
for _, hi, _, _ in pairs: hi.select_set(True)
bpy.context.view_layer.objects.active = pairs[0][1]; bpy.ops.object.join(); high = bpy.context.view_layer.objects.active

bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.context.view_layer.objects.active = low
low.data.uv_layers.new(name='uv')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
mat = bpy.data.materials.new('low'); mat.use_nodes = True; low.data.materials.append(mat)
node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = node
high.select_set(True)
bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = 0.06; bk.max_ray_distance = 0.2; bk.margin = 8


def bake(kind, fname, **kw):
    img = bpy.data.images.new(fname, SIZE, SIZE, alpha=False)
    if kind != 'DIFFUSE': img.colorspace_settings.name = 'Non-Color'
    node.image = img
    bpy.ops.object.bake(type=kind, **kw)
    img.filepath_raw = f'{work}/{fname}.png'; img.file_format = 'PNG'; img.save()
    print('## baked', fname, flush=True)


bake('DIFFUSE', 'rocks_a', pass_filter={'COLOR'})
bake('NORMAL', 'rocks_n')
bake('ROUGHNESS', 'rocks_r')


def dump(ob):
    me = ob.data; me.calc_loop_triangles(); n = len(me.loop_triangles)
    co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
    tl = np.zeros(n * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.zeros(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    pi = np.zeros(n, np.int32); me.loop_triangles.foreach_get('polygon_index', pi)
    g = np.zeros(len(me.polygons), np.int32); me.attributes['g'].data.foreach_get('value', g)
    cn = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn)
    uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv)
    V = co.reshape(-1, 3)[tv].reshape(-1, 3, 3).copy(); G = g[pi]; V[..., 0] -= G[:, None] * 5
    f = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    return f(V), f(cn.reshape(-1, 3)[tl].reshape(-1, 3, 3)), uv.reshape(-1, 2)[tl].reshape(-1, 3, 2), G


V, N, U, G = dump(low)
md = low.modifiers.new('d', 'DECIMATE'); md.ratio = 0.2; md.use_collapse_triangulate = True
bpy.ops.object.select_all(action='DESELECT'); low.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
LV, LN, LU, LG = dump(low)
np.savez(f'{work}/rocks_m.npz', V=V, N=N, U=U, G=G, LV=LV, LN=LN, LU=LU, LG=LG, names=np.array(list(ROCKS)))
print('## done', flush=True)
