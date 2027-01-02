"""Blender: dump the facial blend shapes of Rocketbox *_facial.fbx avatars as .npz in game space.
blender -b --python dump_face.py -- OUTDIR file_facial.fbx ..."""
import bpy, sys, os
import numpy as np

KEYS = ['AA_VI_01_PP', 'AA_VI_02_FF', 'AA_VI_06_CH', 'AA_VI_07_SS', 'AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U',
        'AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_03_BrowInnerUp', 'AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight',
        'AK_07_CheekSquintLeft', 'AK_08_CheekSquintRight', 'AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight',
        'AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight', 'AK_21_EyeWideLeft', 'AK_22_EyeWideRight', 'AK_25_JawOpen',
        'AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight', 'AK_36_MouthPressLeft', 'AK_37_MouthPressRight', 'AK_42_MouthShrugLower',
        'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight', 'AK_48_MouthUpperUpLeft', 'AK_49_MouthUpperUpRight',
        'AK_50_NoseSneerLeft', 'AK_51_NoseSneerRight', 'AU_41_LidDroop', 'AU_61_EyesTurnLeft', 'AU_63_EyesUp']
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]; os.makedirs(out, exist_ok=True)
for f in args[1:]:
    name = os.path.basename(f).replace('_facial.fbx', '')
    dst = os.path.join(out, name + '.npz')
    if os.path.exists(dst): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=False)
    V, D = [], []
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.data.shape_keys: continue
        kb = o.data.shape_keys.key_blocks; n = len(o.data.vertices); M = np.array(o.matrix_world)
        get = lambda k: (lambda a: (k.data.foreach_get('co', a), a.reshape(-1, 3))[1])(np.empty(n * 3))
        base = get(kb[0]); d = np.zeros((n, len(KEYS), 3), np.float32)
        for i, k in enumerate(KEYS):
            if k in kb: d[:, i] = (get(kb[k]) - base) @ M[:3, :3].T @ C.T
            else: print('MISSING', name, k)
        V.append((base @ M[:3, :3].T + M[:3, 3]) @ C.T); D.append(d)
    V, D = np.concatenate(V), np.concatenate(D)
    keep = np.abs(D).max((1, 2)) > 1e-5
    np.savez_compressed(dst, V=V[keep], D=D[keep].astype(np.float16), keys=KEYS)
    print('dumped', name, keep.sum(), flush=True)
