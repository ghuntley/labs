# blender -b --python props_extract.py -- <cache dir> <out dir> [names...]
# Imports CC0 Poly Haven props, simplifies them to budget and dumps raw arrays.
import bpy, bmesh, sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import MODELS

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = args[:2]
ONLY = {'ac': 'exterior_aircon_unit', 'fern': 'fern_02_b', 'shrub': 'shrub_02_a', 'cart': 'CoffeeCart_01_cart'}
DROP = {'bin': 'rust', 'case': 'suitcase_02', 'hydrant': 'aged', 'binder': 'closed'}

def run(k):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = f'{SRC}/models/{k}/{k}.gltf'
    G = json.load(open(path))
    bpy.ops.import_scene.gltf(filepath=path)
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    if k in ONLY: obs = [o for o in obs if o.name == ONLY[k]]
    if k in DROP: obs = [o for o in obs if DROP[k] not in o.name]
    gm = {m['name']: m for m in G['materials']}
    def img(t):
        if not t: return ''
        return f"{SRC}/models/{k}/" + G['images'][G['textures'][t['index']]['source']]['uri']
    total = sum(len(o.data.polygons) for o in obs)
    budget = MODELS[k][1]
    parts = {}
    for o in obs:
        me = o.data.copy(); me.transform(o.matrix_world)
        ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
        if total > budget:
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = max(0.002, budget / total); md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh(); m2.calc_loop_triangles()
        nv = len(m2.vertices); co = np.zeros(nv * 3, np.float32); m2.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        nt = len(m2.loop_triangles)
        if not nt: continue
        tl = np.zeros(nt * 3, np.int32); m2.loop_triangles.foreach_get('loops', tl)
        tv = np.zeros(nt * 3, np.int32); m2.loop_triangles.foreach_get('vertices', tv)
        tm = np.zeros(nt, np.int32); m2.loop_triangles.foreach_get('material_index', tm)
        nl = len(m2.loops); uv = np.zeros(nl * 2, np.float32)
        if m2.uv_layers: m2.uv_layers[0].data.foreach_get('uv', uv)
        nr = np.zeros(nl * 3, np.float32); m2.corner_normals.foreach_get('vector', nr)
        uv = uv.reshape(-1, 2)[tl].reshape(-1, 3, 2); nr = nr.reshape(-1, 3)[tl].reshape(-1, 3, 3); P = co[tv].reshape(-1, 3, 3)
        for mi in np.unique(tm):
            name = m2.materials[mi].name if m2.materials[mi] else ''
            s = tm == mi
            parts.setdefault(name, []).append((P[s], nr[s], uv[s]))
        ev.to_mesh_clear()
    out = {}; info = []
    allP = np.concatenate([p for v in parts.values() for p, _, _ in v]).reshape(-1, 3)
    lo, hi = allP.min(0), allP.max(0); c = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
    cv = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    for i, (name, v) in enumerate(sorted(parts.items(), key=lambda x: -sum(len(p) for p, _, _ in x[1]))):
        m = gm.get(name, {}); pb = m.get('pbrMetallicRoughness', {})
        out[f'P{i}'] = cv(np.concatenate([p for p, _, _ in v]) - c); out[f'N{i}'] = cv(np.concatenate([n for _, n, _ in v])); out[f'U{i}'] = np.concatenate([u for _, _, u in v])
        info.append(dict(name=name, d=img(pb.get('baseColorTexture')), n=img(m.get('normalTexture')), a=img(pb.get('metallicRoughnessTexture')),
                         col=pb.get('baseColorFactor', [1, 1, 1, 1]), alpha=m.get('alphaMode', ''), em=m.get('emissiveFactor', [0, 0, 0]),
                         rough=pb.get('roughnessFactor', 0.6), metal=pb.get('metallicFactor', 0)))
    np.savez(f'{OUT}/{k}.npz', info=json.dumps(info), **out)
    print('OK', k, sum(len(v) for kk, v in out.items() if kk[0] == 'P'), [round(float(x), 2) for x in cv(hi - lo) * [1, 1, -1]], [i['name'] for i in info])

os.makedirs(OUT, exist_ok=True)
for k in args[2:] or MODELS:
    try: run(k)
    except Exception as e:
        import traceback; traceback.print_exc(); print('FAIL', k, e)
