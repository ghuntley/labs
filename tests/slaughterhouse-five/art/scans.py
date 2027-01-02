"""Blender: imports CC0 Poly Haven props, joins and decimates them and dumps meshes for models.py.
   blender -b --python scans.py -- OUT_DIR"""
import bpy, bmesh, sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import MODELS, SRC

out = sys.argv[sys.argv.index('--') + 1]
os.makedirs(out, exist_ok=True)
ONE = {'rock1', 'suitcase', 'crutches', 'cans'}  # keep a single piece of a set

for k, (i, target, _) in MODELS.items():
    if os.path.exists(f'{out}/{k}.npz'): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    g = json.load(open(f'{SRC}/models/{i}/m.gltf'))
    info = {}
    for mt in g['materials']:
        pbr = mt.get('pbrMetallicRoughness', {})
        def uri(t): return g['images'][g['textures'][t['index']]['source']]['uri'] if t else None
        info[mt['name']] = dict(c=uri(pbr.get('baseColorTexture')), a=uri(pbr.get('metallicRoughnessTexture')), f=pbr.get('baseColorFactor', [.8, .8, .8, 1]),
                                r=pbr.get('roughnessFactor', 1), m=pbr.get('metallicFactor', 1), blend=mt.get('alphaMode') == 'BLEND')
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/models/{i}/m.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    drop = {'trashcan': 'rust', 'hydrant': 'aged'}.get(k)
    if drop:
        for o in [o for o in obs if drop in o.name]: bpy.data.objects.remove(o); obs.remove(o)
    if k in ONE:
        obs.sort(key=lambda o: o.name); keep = obs[:1] if k != 'suitcase' else [o for o in obs if '01' in o.name] or obs[:1]
        if k == 'cans': keep = obs
        for o in obs:
            if o not in keep: bpy.data.objects.remove(o)
        obs = keep
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    if ob.data.shape_keys: ob.shape_key_clear()
    names = [s.material.name if s.material else '' for s in ob.material_slots]
    bm = bmesh.new(); bm.from_mesh(ob.data)
    dead = [f for f in bm.faces if info.get(names[f.material_index], {}).get('blend')]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(ob.data); n = len(bm.faces); bm.free()
    if n > target:
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = target / n; md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
    me = ob.data; me.calc_loop_triangles()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=0.9)
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    co = np.zeros(nv * 3); me.vertices.foreach_get('co', co)
    uv = np.zeros(nl * 2); me.uv_layers[0].data.foreach_get('uv', uv)
    nr = np.zeros(nl * 3); me.corner_normals.foreach_get('vector', nr)
    tl = np.zeros(nt * 3, int); me.loop_triangles.foreach_get('loops', tl)
    tv = np.zeros(nt * 3, int); me.loop_triangles.foreach_get('vertices', tv)
    tm = np.zeros(nt, int); me.loop_triangles.foreach_get('material_index', tm)
    C = lambda a: a.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
    co, nr, uv = C(co), C(nr), uv.reshape(-1, 2)
    np.savez(f'{out}/{k}.npz', V=co[tv], N=nr[tl], U=uv[tl], M=tm, info=json.dumps([info.get(n, dict(c=None, a=None, f=[.5, .5, .5, 1], r=.6, m=0)) for n in names]))
    print('scan', k, n, '->', nt, flush=True)
