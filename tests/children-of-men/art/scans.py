"""Blender: import Poly Haven models, decimate them and dump geometry for build_props.
blender -b --python scans.py"""
import bpy, bmesh, os, sys, json, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import MODELS, MODEL_SRC
SRC = os.environ.get('COM_SRC', '/tmp/com/src')
os.makedirs(f'{SRC}/scans', exist_ok=True)
PICK = {'fern': 'fern_02_a', 'shrub': 'shrub_03_a', 'rock': 'rock01', 'suitcase': 'suitcase_01', 'nettle': 'tall_a'}
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])

for name, a in MODEL_SRC.items():
    out = f'{SRC}/scans/{name}.npz'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = f'{SRC}/phm/{a}/{a}.gltf'
    bpy.ops.import_scene.gltf(filepath=path)
    J = json.load(open(path))
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if name in PICK: objs = [o for o in objs if PICK[name] in o.name]
    for o in bpy.context.scene.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    drop = [i for i, m in enumerate(me.materials) if m and ('glass' in m.name or 'bulb' in m.name)]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in drop], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me); bm.free()
    me.calc_loop_triangles(); n0 = len(me.loop_triangles); target = MODELS[a]
    if n0 > target:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = target / n0
        bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles()
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ C.T
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    uv = np.empty(nl * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nr = np.empty(nl * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3) @ C.T
    key = np.c_[tv, np.round(uv[tl] * 4096), np.round(nr[tl] * 8)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = co[tv[first]]
    lo, hi = v.min(0), v.max(0); v = v - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    mat = next(m for m in J['materials'] if 'glass' not in m['name'])
    def img(ref):
        if not ref: return ''
        return f"{SRC}/phm/{a}/" + J['images'][J['textures'][ref['index']]['source']]['uri']
    pbr = mat.get('pbrMetallicRoughness', {})
    np.savez(out, v=v, n=nr[tl[first]], uv=uv[tl[first]], t=inv.reshape(-1, 3), diff=img(pbr.get('baseColorTexture')), nor=img(mat.get('normalTexture')),
             arm=img(pbr.get('metallicRoughnessTexture')), alpha=mat.get('alphaMode', '') == 'MASK')
    print('scan', name, n0, '->', nt, (hi - lo).round(2), flush=True)
