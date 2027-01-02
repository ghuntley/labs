"""blender -b -P props_bl.py : import, join and decimate the scanned props."""
import bpy, bmesh, sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import PROPS, SRC

WELD = {'rockC'}
ONLY = {'fern': 'fern_02_b', 'mcrate': '_a'}
os.makedirs(SRC + '/props', exist_ok=True)
for name, (a, budget, _) in PROPS.items():
    out = f'{SRC}/props/{name}.npz'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/mod/{a}/{a}.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if name in ONLY: obs = [o for o in obs if o.name.endswith(ONLY[name])]
    bm = bmesh.new()
    for o in obs:
        me = o.data.copy(); me.transform(o.matrix_world)
        drop = {i for i, s in enumerate(o.material_slots) if s.material and any(w in s.material.name for w in ('glass', 'bulb', 'chandelier_01_lamp'))}
        t = bmesh.new(); t.from_mesh(me)
        if drop: bmesh.ops.delete(t, geom=[f for f in t.faces if f.material_index in drop], context='FACES')
        t.to_mesh(me); t.free(); bm.from_mesh(me)
    if name in WELD: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    me = bpy.data.meshes.new('j'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('j', me); bpy.context.scene.collection.objects.link(ob)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if tris > budget:
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = budget / tris; md.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    ev.calc_loop_triangles()
    nl = len(ev.loops)
    co = np.zeros(len(ev.vertices) * 3, np.float32); ev.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    vi = np.zeros(nl, np.int32); ev.loops.foreach_get('vertex_index', vi)
    nr = np.zeros(nl * 3, np.float32); ev.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    uv = np.zeros(nl * 2, np.float32); ev.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    tl = np.zeros(len(ev.loop_triangles) * 3, np.int32); ev.loop_triangles.foreach_get('loops', tl)
    key = np.hstack([vi[:, None], np.round(nr * 50), np.round(uv * 4096)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    cv = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    P = cv(co[vi[first]]); N = cv(nr[first]); T = uv[first].copy(); T[:, 1] = 1 - T[:, 1]
    np.savez(out, P=P, N=N, T=T, I=inv.ravel()[tl])
    print(name, tris, '->', len(tl) // 3, np.ptp(P, 0).round(2))
