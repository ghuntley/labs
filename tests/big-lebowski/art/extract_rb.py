"""Blender: unpack Rocketbox FBX avatars, animals and motion clips into .npz files.
blender -b --python extract_rb.py -- SRC_DIR OUT_DIR [names...]
Output is Y-up, facing +Z, metres."""
import bpy, sys, os, glob, json
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, only = args[0], args[1], set(args[2:])
os.makedirs(OUT, exist_ok=True)
C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])

MORPHS = {
    'blink': {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1},
    'talk': {'AA_VI_10_aa': 1},
    'oo': {'AA_VI_13_O': 1},
    'smile': {'AK_44_MouthSmileLeft': 1, 'AK_45_MouthSmileRight': 1, 'AK_07_CheekSquintLeft': .5, 'AK_08_CheekSquintRight': .5},
    'sad': {'AK_03_BrowInnerUp': 1, 'AK_30_MouthFrownLeft': 1, 'AK_31_MouthFrownRight': 1},
    'angry': {'AK_01_BrowDownLeft': 1, 'AK_02_BrowDownRight': 1, 'AK_19_EyeSquintLeft': .6, 'AK_20_EyeSquintRight': .6, 'AK_50_NoseSneerLeft': .4, 'AK_51_NoseSneerRight': .4},
    'fear': {'AK_21_EyeWideLeft': 1, 'AK_22_EyeWideRight': 1, 'AK_03_BrowInnerUp': 1, 'AK_04_BrowOuterUpLeft': .7, 'AK_05_BrowOuterUpRight': .7, 'AK_46_MouthStretchLeft': .6, 'AK_47_MouthStretchRight': .6},
}


# Single facial movements, kept apart so that build_cast.py can mix expressions from them.
def _lr(a, b, c): return {f'AK_{a:02d}_{c}Left': 1, f'AK_{b:02d}_{c}Right': 1}
KEYS = {
    'aa': {'AA_VI_10_aa': 1}, 'E': {'AA_VI_11_E': 1}, 'O': {'AA_VI_13_O': 1}, 'browDown': _lr(1, 2, 'BrowDown'),
    'browIn': {'AK_03_BrowInnerUp': 1}, 'browOut': _lr(4, 5, 'BrowOuterUp'), 'cheek': _lr(7, 8, 'CheekSquint'),
    'squint': _lr(19, 20, 'EyeSquint'), 'wide': _lr(21, 22, 'EyeWide'), 'frown': _lr(30, 31, 'MouthFrown'),
    'funnel': {'AK_32_MouthFunnel': 1}, 'press': _lr(36, 37, 'MouthPress'), 'smile': _lr(44, 45, 'MouthSmile'),
    'stretch': _lr(46, 47, 'MouthStretch'), 'upUp': _lr(48, 49, 'MouthUpperUp'), 'sneer': _lr(50, 51, 'NoseSneer'),
    'lookL': {'AK_16_EyeLookOutLeft': 1, 'AK_14_EyeLookInRight': 1}, 'lookD': _lr(11, 12, 'EyeLookDown'), 'au1': {'AU_01_InnerBrowRaiser': 1},
    'au2': {'AU_02_OuterBrowRaiser': 1}, 'au4': {'AU_04_BrowLowerer': 1}, 'au7': {'AU_07_LidTightener': 1},
    'au12': {'AU_12_LipCornerPuller': 1}, 'au15': {'AU_15_LipCornerDepressor': 1}, 'au17': {'AU_17_ChinRaiser': 1},
    'au20': {'AU_20_LipStretcher': 1}, 'au41': {'AU_41_LidDroop': 1},
}


def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=True)


def mat(m):
    a = C @ np.array(m)
    s = np.linalg.norm(a[:3, :3], axis=0)
    a[:3, :3] /= s
    return a


def avatar(name):
    d = f'{SRC}/{name}'
    f = f'{d}/{name}_facial.fbx'
    if not os.path.exists(f): f = f'{d}/{name}.fbx'
    load(f)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    bones = [b.name for b in arm.data.bones]
    bi = {b: i for i, b in enumerate(bones)}
    rest = np.array([mat(arm.matrix_world @ b.matrix_local) for b in arm.data.bones])
    par = [bi[b.parent.name] if b.parent else -1 for b in arm.data.bones]
    out = dict(bones=np.array(bones), rest=rest, par=np.array(par))
    V, N, UV, T, M, W, mats = [], [], [], [], [], [], []
    morph = {k: [] for k in MORPHS}; keys = {k: [] for k in KEYS}
    base = 0
    for o in meshes:
        me = o.data
        me.calc_loop_triangles()
        X = C @ np.array(o.matrix_world)
        nv = len(me.vertices)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        w = np.zeros((nv, len(bones)), np.float32)
        gi = {g.index: bi.get(g.name, -1) for g in o.vertex_groups}
        for v in me.vertices:
            for g in v.groups:
                if gi[g.group] >= 0: w[v.index, gi[g.group]] += g.weight
        nt = len(me.loop_triangles)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        nr = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        key = np.concatenate([tv[:, None], np.round(uv[tl] * 8192), np.round(nr[tl] * 20)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        src = tv[first]
        xf = lambda p: p @ X[:3, :3].T + X[:3, 3]
        V.append(xf(co[src])); N.append(nr[tl[first]] @ X[:3, :3].T); UV.append(uv[tl[first]])
        T.append(inv.reshape(-1, 3) + base); M.append(tm + len(mats)); W.append(w[src])
        mats += [m.name for m in me.materials]
        kb = me.shape_keys.key_blocks if me.shape_keys else {}
        for table, into in ((MORPHS, morph), (KEYS, keys)):
            for k, mix in table.items():
                dlt = np.zeros_like(co)
                for kk, s in mix.items():
                    if kk in kb:
                        c2 = np.empty(nv * 3); kb[kk].data.foreach_get('co', c2); dlt += (c2.reshape(-1, 3) - co) * s
                into[k].append(dlt[src] @ X[:3, :3].T)
        base += len(src)
    n = np.concatenate(N); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    out.update(v=np.concatenate(V), n=n, uv=np.concatenate(UV), t=np.concatenate(T), m=np.concatenate(M), w=np.concatenate(W), mats=np.array(mats))
    for k in MORPHS: out['k_' + k] = np.concatenate(morph[k]).astype(np.float32)
    if not os.path.exists(f'{OUT}/{name}.npz'): np.savez(f'{OUT}/{name}.npz', **out)
    np.savez_compressed(f'{OUT}/keys_{name}.npz', **{k: np.concatenate(v).astype(np.float32) for k, v in keys.items()})


KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in
        ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger1', 'Finger11', 'Finger2', 'Finger21', 'Thigh', 'Calf', 'Foot', 'Toe0')]


def clip(f):
    name = os.path.basename(f).replace('.max.fbx', '')
    load(f)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    act = arm.animation_data.action
    a, b = int(act.frame_range[0]), int(act.frame_range[1])
    sc = bpy.context.scene
    G = []
    helper = bpy.data.objects.get('MotionExtractionHelper')
    H = []
    for fr in range(a, b + 1):
        sc.frame_set(fr)
        mw = arm.matrix_world
        G.append([mat(mw @ arm.pose.bones['Bip01 ' + k].matrix) for k in KEEP])
        H.append(mat(helper.matrix_world) if helper else np.eye(4))
    np.savez(f'{OUT}/anim_{name}.npz', bones=np.array(['Bip01 ' + k for k in KEEP]), G=np.array(G, np.float32), H=np.array(H, np.float32), fps=sc.render.fps)


for d in sorted(os.listdir(SRC)):
    if d == 'anim' or (only and d not in only): continue
    if not os.path.exists(f'{OUT}/{d}.npz') or (os.path.exists(f'{SRC}/{d}/{d}_facial.fbx') and not os.path.exists(f'{OUT}/keys_{d}.npz')): avatar(d); print('done', d, flush=True)
for f in sorted(glob.glob(f'{SRC}/anim/*.fbx')):
    name = os.path.basename(f).replace('.max.fbx', '')
    if only and name not in only and 'anim' not in only: continue
    k, n = map(int, os.environ.get('SHARD', '0/1').split('/'))
    if sum(map(ord, name)) % n != k: continue
    if not os.path.exists(f'{OUT}/anim_{name}.npz'): clip(f); print('done', name, flush=True)
