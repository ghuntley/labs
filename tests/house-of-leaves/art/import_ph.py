# blender -b --python import_ph.py -- outdir [names]
# Decimates CC0 glTF models and dumps geometry plus texture paths.
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kitlist import PH, ONLY
args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]; os.makedirs(out, exist_ok=True)
CACHE = os.environ.get('HOL_CACHE', '/tmp/hol/src')

def texinfo(g, d, m):
    def img(t):
        if not t: return None
        return os.path.join(d, g['images'][g['textures'][t['index']]['source']]['uri'])
    p = m.get('pbrMetallicRoughness', {})
    return dict(c=img(p.get('baseColorTexture')), r=img(p.get('metallicRoughnessTexture')), n=img(m.get('normalTexture')), col=p.get('baseColorFactor', [0.8, 0.8, 0.8, 1]),
                metal=p.get('metallicFactor', 1.0), rough=p.get('roughnessFactor', 1.0), mode=m.get('alphaMode', 'OPAQUE'), name=m.get('name', ''))

for name in (args[1:] or PH):
    a, target, _ = PH[name]; d = f'{CACHE}/mod/{a}'; g = json.load(open(f'{d}/{a}.gltf'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{d}/{a}.gltf')
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    if name in ONLY: obs = [o for o in obs if ONLY[name] in o.name and not (name == 'bin' and 'lid' in o.name)]
    mats = {m['name']: texinfo(g, d, m) for m in g['materials']}
    total = sum(len(o.data.polygons) for o in obs)
    P, N, UV, MI, I = [], [], [], [], []; used = []
    for o in obs:
        n0 = len(o.data.polygons)
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
        ratio = min(1, target / total)
        if ratio < 0.95 and n0 > 60:
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = max(ratio, 40 / n0); md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
        mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed()
        uvl = me.uv_layers[0].data if me.uv_layers else None; cn = me.corner_normals; key = {}
        for t in me.loop_triangles:
            slot = me.materials[t.material_index] if me.materials else None
            mn = slot.name.split('.')[0] if slot else ''
            info = mats.get(mn) or next(iter(mats.values()))
            if info['mode'] == 'BLEND' and ('glass' in mn or 'film' in mn): continue
            if mn not in used: used.append(mn)
            mi = used.index(mn)
            for l, vi in zip(t.loops, t.vertices):
                uv = uvl[l].uv if uvl else (0.5, 0.5); n = cn[l].vector
                k = (vi, round(uv[0], 4), round(uv[1], 4), round(n[0], 1), round(n[1], 1), round(n[2], 1), mi)
                if k not in key:
                    key[k] = len(P); w = mw @ me.vertices[vi].co; nn = (nm @ n).normalized()
                    P.append((w.x, w.z, -w.y)); N.append((nn.x, nn.z, -nn.y)); UV.append((uv[0], 1 - uv[1])); MI.append(mi)
                I.append(key[k])
        ev.to_mesh_clear()
    P = np.array(P, np.float32); N = np.array(N, np.float32); I = np.array(I, np.int32)
    lo, hi = P.min(0), P.max(0); P -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    # ambient occlusion
    size = float(np.linalg.norm(hi - lo)); dist = min(1.0, size * 0.3)
    V = [Vector(p) for p in P]; F = I.reshape(-1, 3).tolist(); o = len(V); e = size * 2
    bvh = BVHTree.FromPolygons(V + [Vector((-e, -0.01, -e)), Vector((e, -0.01, -e)), Vector((e, -0.01, e)), Vector((-e, -0.01, e))], F + [[o, o + 1, o + 2, o + 3]])
    K = 10; dirs = [Vector((math.sqrt((i + .5) / K) * math.cos(i * 2.4), math.sqrt((i + .5) / K) * math.sin(i * 2.4), math.sqrt(1 - (i + .5) / K))) for i in range(K)]
    AO = np.ones(len(P), np.float32); cache = {}
    for i, v in enumerate(V):
        n = Vector(N[i]); k = (round(v.x, 2), round(v.y, 2), round(v.z, 2), round(n.x), round(n.y), round(n.z))
        if k not in cache:
            q = Vector((0, 0, 1)).rotation_difference(n); org = v + n * (size * 0.006); occ = 0
            for dd in dirs:
                h = bvh.ray_cast(org, q @ dd, dist)
                if h[0] is not None: occ += 1 - h[3] / dist * 0.6
            cache[k] = 1 - 0.7 * occ / K
        AO[i] = cache[k]
    info = [mats.get(m) or next(iter(mats.values())) for m in used]
    np.savez(f'{out}/{name}.npz', P=P, N=N, UV=np.array(UV, np.float32), MI=np.array(MI), I=I, AO=AO, info=json.dumps(info), alpha=f'{d}/alpha.png' if os.path.exists(f'{d}/alpha.png') else '')
    print('PH', name, len(I) // 3, np.round(hi - lo, 2))
