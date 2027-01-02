"""blender -b --python rb_extract.py -- Name...  Dumps Rocketbox meshes, joints and facial shapes to npz."""
import bpy, sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import rocketbox, facial, CACHE

# Expression shapes kept for the game, in order. Each mixes ARKit or viseme shapes.
SHAPES = {
    'open': {'AA_VI_10_aa': 1.0, 'AK_25_JawOpen': 0.25},
    'round': {'AA_VI_13_O': 1.0},
    'wide': {'AA_VI_11_E': 1.0},
    'press': {'AA_VI_01_PP': 1.0},
    'blink': {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1},
    'smile': {'AK_44_MouthSmileLeft': 1, 'AK_45_MouthSmileRight': 1, 'AK_07_CheekSquintLeft': 0.6, 'AK_08_CheekSquintRight': 0.6},
    'frown': {'AK_30_MouthFrownLeft': 1, 'AK_31_MouthFrownRight': 1, 'AK_03_BrowInnerUp': 1},
    'anger': {'AK_01_BrowDownLeft': 1, 'AK_02_BrowDownRight': 1, 'AK_19_EyeSquintLeft': 0.6, 'AK_20_EyeSquintRight': 0.6, 'AK_50_NoseSneerLeft': 0.5, 'AK_51_NoseSneerRight': 0.5},
    'raise': {'AK_04_BrowOuterUpLeft': 1, 'AK_05_BrowOuterUpRight': 1, 'AK_03_BrowInnerUp': 0.5, 'AK_21_EyeWideLeft': 0.7, 'AK_22_EyeWideRight': 0.7},
    'smirk': {'AK_44_MouthSmileLeft': 0.9, 'AK_28_MouthDimpleLeft': 0.6, 'AK_05_BrowOuterUpRight': 0.7},
    'lookL': {'AU_61_EyesTurnLeft': 1},
    'lookU': {'AU_63_EyesUp': 1},
}

def conv(v): return (v[0], v[2], -v[1])

for name in sys.argv[sys.argv.index('--') + 1:]:
    out = f'{CACHE}/rb/{name}.f.npz'
    if os.path.exists(out): continue
    rocketbox(name); fbx = facial(name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=fbx)
    arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    joints = {b.name: [conv(arm.matrix_world @ b.head_local), b.parent.name if b.parent else ''] for b in arm.data.bones}
    me = ob.data; me.calc_loop_triangles()
    M = ob.matrix_world; N = M.to_3x3().inverted().transposed()
    P = np.array([conv(M @ v.co) for v in me.vertices])
    gn = [g.name for g in ob.vertex_groups]
    W = np.zeros((len(me.vertices), len(gn)), np.float32)
    for v in me.vertices:
        for g in v.groups: W[v.index, g.group] = g.weight
    uv = me.uv_layers.active.data
    T = np.array([t.vertices[:] for t in me.loop_triangles])
    UV = np.array([[uv[l].uv[:] for l in t.loops] for t in me.loop_triangles])
    NR = np.array([[conv((N @ me.corner_normals[l].vector).normalized()) for l in t.loops] for t in me.loop_triangles])
    MI = np.array([t.material_index for t in me.loop_triangles])
    mats = [m.name for m in me.materials]
    K = np.zeros((len(SHAPES), len(P), 3), np.float32)
    if me.shape_keys:
        kb = me.shape_keys.key_blocks
        def co(k):
            a = np.empty(len(P) * 3, np.float32); kb[k].data.foreach_get('co', a); return a.reshape(-1, 3)
        base = co(kb[0].name); R = np.array(M.to_3x3())
        for i, mix in enumerate(SHAPES.values()):
            for k, w in mix.items():
                if k in kb: d = (co(k) - base) @ R.T; K[i] += w * np.stack([d[:, 0], d[:, 2], -d[:, 1]], 1)
    np.savez(out, P=P, W=W, T=T, UV=UV, NR=NR, MI=MI, K=K, meta=json.dumps(dict(joints=joints, groups=gn, mats=mats, shapes=list(SHAPES))))
    print('extracted', name, mats, np.abs(K).max((1, 2)).round(4))
