# blender -b --python tests/spaceballs/cast/extract.py -- <cache dir> <Avatar> ...
# Imports Rocketbox avatars in Blender and dumps mesh, skin weights, joints and facial shape keys for cast.py.
import bpy, sys, os, json
import numpy as np

# Shape keys kept for mixing visemes and expressions in cast.py.
KEYS = ['AA_VI_01_PP', 'AA_VI_02_FF', 'AA_VI_03_TH', 'AA_VI_06_CH', 'AA_VI_07_SS', 'AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U',
        'AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_03_BrowInnerUp', 'AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight', 'AK_06_CheekPuff',
        'AK_07_CheekSquintLeft', 'AK_08_CheekSquintRight', 'AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight',
        'AK_13_EyeLookInLeft', 'AK_14_EyeLookInRight', 'AK_17_EyeLookUpLeft', 'AK_18_EyeLookUpRight',
        'AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight', 'AK_21_EyeWideLeft', 'AK_22_EyeWideRight', 'AK_23_JawForward', 'AK_24_JawLeft', 'AK_25_JawOpen', 'AK_27_MouthClose',
        'AK_28_MouthDimpleLeft', 'AK_29_MouthDimpleRight', 'AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight', 'AK_32_MouthFunnel', 'AK_33_MouthLeft',
        'AK_34_MouthLowerDownLeft', 'AK_35_MouthLowerDownRight',
        'AK_36_MouthPressLeft', 'AK_37_MouthPressRight', 'AK_38_MouthPucker', 'AK_40_MouthRollLower', 'AK_41_MouthRollUpper', 'AK_42_MouthShrugLower', 'AK_43_MouthShrugUpper',
        'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight',
        'AK_46_MouthStretchLeft', 'AK_47_MouthStretchRight', 'AK_48_MouthUpperUpLeft', 'AK_49_MouthUpperUpRight',
        'AK_50_NoseSneerLeft', 'AK_51_NoseSneerRight', 'AK_52_TongueOut', 'AU_41_LidDroop', 'AU_61_EyesTurnLeft', 'AU_62_EyesTurnRight', 'AU_63_EyesUp', 'AU_64_EyesDown',
        'AU_01_InnerBrowRaiser', 'AU_02_OuterBrowRaiser', 'AU_04_BrowLowerer', 'AU_05_UpperLidRaiser', 'AU_06_CheekRaiser', 'AU_09_NoseWrinkler', 'AU_10_UpperLipRaiser',
        'AU_12_LipCornerPuller', 'AU_15_LipCornerDepressor', 'AU_16_LowerLipDepressor', 'AU_17_ChinRaiser', 'AU_18_LipPuckerer', 'AU_20_LipStretcher', 'AU_25_LipsPart',
        'AU_26_JawDrop', 'AU_27_MouthStretch', 'HB_06_MouthInflated', 'HB_07_MouthSmile', 'HB_08_TongueOut', 'HB_11_TongueDown', 'SR_23_Mouth_Ape_Shape', 'SR_42_Tongue_LongStep1']

args = sys.argv[sys.argv.index('--') + 1:]
cache = args[0]
for name in args[1:]:
    out = f'{cache}/face/{name}.npz'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{cache}/rb/{name}/{name}_facial.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = [b.name for b in arm.data.bones]
    par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    J = np.array([arm.matrix_world @ b.head_local for b in arm.data.bones])
    P, N, UV, W, M, S, SI, mats = [], [], [], [], [], [], [], []
    base_s = 0
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles()
        mw = np.array(o.matrix_world)
        nv = len(me.vertices)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        sh = np.zeros((nv, len(KEYS), 3), np.float32)
        if me.shape_keys:
            kb = me.shape_keys.key_blocks
            base = np.empty(nv * 3); kb[0].data.foreach_get('co', base); base = base.reshape(-1, 3)
            d = np.empty(nv * 3)
            for i, k in enumerate(KEYS):
                if k not in kb: print('MISSING', name, k); continue
                kb[k].data.foreach_get('co', d); sh[:, i] = d.reshape(-1, 3) - base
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
        P.append(co[tv]); N.append(cn[tl]); UV.append(uv[tl]); W.append(w[tv]); M.append(tm + base_m)
        # only the vertices that move carry shapes
        mov = np.nonzero(np.abs(sh).max((1, 2)) > 1e-5)[0]; row = np.full(nv, -1, np.int32); row[mov] = np.arange(len(mov)) + base_s; base_s += len(mov)
        S.append(sh[mov]); SI.append(row[tv])
    os.makedirs(f'{cache}/face', exist_ok=True)
    np.savez_compressed(out, P=np.concatenate(P).astype(np.float32), N=np.concatenate(N).astype(np.float32), UV=np.concatenate(UV).astype(np.float32),
             W=np.concatenate(W).astype(np.float16), M=np.concatenate(M), S=np.concatenate(S).astype(np.float16), SI=np.concatenate(SI), J=J,
             meta=json.dumps({'bones': bones, 'par': par, 'mats': mats, 'keys': KEYS}))
    print('EXTRACTED', name, [m['name'] for m in mats], flush=True)
