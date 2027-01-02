"""Blender: imports the models listed in models.py, thins them and leaves their geometry for scanpack.py.
blender -b --python north/scanx.py [-- name ...]"""
import bpy, bmesh, os, sys, json, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import models as MD

C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
os.makedirs(f'{MD.SRC}/nscan', exist_ok=True)


def cells(n):
    """Where each material sits in a model's square, (x, y, size) from the lower left. The most used takes the most room."""
    if n <= 1: return [(0, 0, 1)]
    if n <= 4: return [(0, .25, .75)] + [(.75, .75 - i * .25, .25) for i in range(n - 1)]
    G = math.ceil(math.sqrt(n)); return [((i % G) / G, (i // G) / G, 1 / G) for i in range(n)]


for _, k, spec in MD.every():
    out = MD.cache(k)
    if only and k not in only or not only and os.path.exists(out): continue
    a = spec['asset']; d = f'{MD.SRC}/phm/{a}'; path = f'{d}/{a}.gltf'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    J = json.load(open(path))
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if spec.get('pick'): objs = [o for o in objs if spec['pick'] in o.name]
    for o in bpy.context.scene.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; me = o.data
    drop = tuple(spec.get('drop', ())) + (() if spec.get('keepglass') else ('glass', 'bulb'))
    bm = bmesh.new(); bm.from_mesh(me)
    gone = {i for i, m in enumerate(me.materials) if m and any(w in m.name.lower() for w in drop)}
    if gone and any(f.material_index not in gone for f in bm.faces): bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gone], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me); bm.free()
    me.calc_loop_triangles(); n0 = len(me.loop_triangles)
    if n0 > spec['tris']:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = spec['tris'] / n0
        bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles()
    nv, nl, nt = len(me.vertices), len(me.loops), len(me.loop_triangles)
    co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ C.T
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    uv = np.empty(nl * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nr = np.empty(nl * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3) @ C.T

    def img(ref): return f'{d}/' + J['images'][J['textures'][ref['index']]['source']]['uri'] if ref else ''
    used = sorted(set(mi.tolist()), key=lambda m: -(mi == m).sum()); G = np.array(cells(len(used))); mats = []
    slot = {m: i for i, m in enumerate(used)}
    for m in used:
        nm = me.materials[m].name if me.materials[m] else ''
        jm = next((x for x in J['materials'] if x.get('name') == nm), J['materials'][0]); pbr = jm.get('pbrMetallicRoughness', {})
        mats.append(dict(diff=img(pbr.get('baseColorTexture')), nor=img(jm.get('normalTexture')), arm=img(pbr.get('metallicRoughnessTexture')), ao=img(jm.get('occlusionTexture')),
                         base=pbr.get('baseColorFactor', [1, 1, 1, 1])[:3], rough=pbr.get('roughnessFactor', 1), metal=pbr.get('metallicFactor', 1)))
    U = uv[tl].copy()
    # bring stray coordinates home, a triangle at a time
    T3 = U.reshape(-1, 3, 2); sh = np.floor(T3.mean(1, keepdims=True)); T3 -= sh; U = np.clip(T3.reshape(-1, 2), 0, 1)
    if len(used) > 1:
        q = G[np.repeat([slot[m] for m in mi], 3)]; U = q[:, :2] + (U * .98 + .01) * q[:, 2:]
    key = np.c_[tv, np.round(U * 4096), np.round(nr[tl] * 8)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v, n = co[tv[first]], nr[tl[first]]
    r = spec.get('ry', 0); R = np.array([[math.cos(r), 0, math.sin(r)], [0, 1, 0], [-math.sin(r), 0, math.cos(r)]])
    v, n = v @ R.T * spec.get('sc', 1), n @ R.T
    lo, hi = v.min(0), v.max(0); v = v - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    np.savez(out, v=v, n=n, uv=U[first], t=inv.reshape(-1, 3), mats=json.dumps(mats), cells=G)
    print('scan', k, n0, '->', nt, (hi - lo).round(2), [me.materials[m].name for m in used], flush=True)
