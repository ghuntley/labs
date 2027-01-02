# blender -b --python tests/left-hand-of-darkness/art/extract.py -- <cache dir> <Avatar> ...
# Imports Rocketbox avatars in Blender and dumps mesh, skin weights, joints and a few facial shapes for cast.py.
import bpy, sys, os, json
import numpy as np

# Facial shapes kept for lip sync and expression: name -> [(shape key, weight)]
SHAPES = {
    'aa': [('AA_VI_10_aa', 1)], 'oo': [('AA_VI_13_O', 1)], 'ee': [('AA_VI_11_E', 1)],
    'blink': [('AK_09_EyeBlinkLeft', 1), ('AK_10_EyeBlinkRight', 1)],
    'smile': [('AK_44_MouthSmileLeft', 1), ('AK_45_MouthSmileRight', 1), ('AK_07_CheekSquintLeft', .5), ('AK_08_CheekSquintRight', .5)],
    'frown': [('AK_01_BrowDownLeft', 1), ('AK_02_BrowDownRight', 1), ('AK_30_MouthFrownLeft', .8), ('AK_31_MouthFrownRight', .8), ('AK_19_EyeSquintLeft', .4), ('AK_20_EyeSquintRight', .4)],
    'sad': [('AK_03_BrowInnerUp', 1), ('AK_30_MouthFrownLeft', .8), ('AK_31_MouthFrownRight', .8)],
    'wide': [('AK_21_EyeWideLeft', 1), ('AK_22_EyeWideRight', 1), ('AK_04_BrowOuterUpLeft', .8), ('AK_05_BrowOuterUpRight', .8), ('AK_03_BrowInnerUp', .5)],
}

args = sys.argv[sys.argv.index('--') + 1:]
cache = args[0]
for name in args[1:]:
    out = f'{cache}/raw/{name}.npz'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{cache}/rb/{name}/{name}_facial.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = [b.name for b in arm.data.bones]
    par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    J = np.array([arm.matrix_world @ b.head_local for b in arm.data.bones])
    P, N, UV, W, M, S, mats = [], [], [], [], [], [], []
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles()
        mw = np.array(o.matrix_world)
        nv = len(me.vertices)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        sh = np.zeros((nv, len(SHAPES), 3), np.float32)
        if me.shape_keys:
            kb = me.shape_keys.key_blocks
            base = np.empty(nv * 3); kb[0].data.foreach_get('co', base); base = base.reshape(-1, 3)
            for i, mix in enumerate(SHAPES.values()):
                for k, w in mix:
                    if k not in kb: print('MISSING', name, k); continue
                    d = np.empty(nv * 3); kb[k].data.foreach_get('co', d)
                    sh[:, i] += (d.reshape(-1, 3) - base) * w
            co = base
        sh = sh @ mw[:3, :3].T
        co = co @ mw[:3, :3].T + mw[:3, 3]
        gi = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
        w = np.zeros((nv, len(bones)), np.float32)
        for v in me.vertices:
            for g in v.groups:
                if gi[g.group] >= 0: w[v.index, gi[g.group]] += g.weight
        base_m = len(mats)
        for m in me.materials: mats.append({'name': m.name, 'imgs': []})
        nt = len(me.loop_triangles)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ mw[:3, :3].T
        cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-9
        P.append(co[tv]); N.append(cn[tl]); UV.append(uv[tl]); W.append(w[tv]); M.append(tm + base_m); S.append(sh[tv])
    os.makedirs(f'{cache}/raw', exist_ok=True)
    np.savez(out, P=np.concatenate(P).astype(np.float32), N=np.concatenate(N).astype(np.float32), UV=np.concatenate(UV).astype(np.float32),
             W=np.concatenate(W).astype(np.float16), M=np.concatenate(M), S=np.concatenate(S).astype(np.float16), J=J,
             meta=json.dumps({'bones': bones, 'par': par, 'mats': mats, 'shapes': list(SHAPES)}))
    print('EXTRACTED', name, [m['name'] for m in mats], flush=True)
