# blender -b --python cast_extract.py -- <src dir> <out dir> <reference anim+cast dir> [names...]
# Adapted from tests/neuromancer/art/cast_extract.py, adding the avatars' facial shapes.
# Imports Microsoft Rocketbox avatars (MIT), folds their biped onto the shared
# 26-bone rig and re-poses the limbs into that rig's T-pose.
import bpy, sys, os, json, zlib, struct, glob
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, REF = args[:3]
names = args[3:] or sorted(os.listdir(SRC))

def meta(f):
    b = zlib.decompress(open(f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n])

A = meta(REF + '/anim.bin'); BONES = A['bones']; PAR = A['par']; BI = {b: i for i, b in enumerate(BONES)}
REFS = {0: np.array(meta(REF + '/cast/vale.bin')['J']).reshape(-1, 3), 1: np.array(meta(REF + '/cast/ines.bin')['J']).reshape(-1, 3)}

MAP = {'Pelvis': 'hips', 'Spine': 'spine', 'Spine1': 'chest', 'Spine2': 'chest2', 'Neck': 'neck', 'Head': 'head'}
for s in 'LR':
    MAP.update({f'{s} Clavicle': 'clav' + s, f'{s} UpperArm': 'ua' + s, f'{s} Forearm': 'fa' + s, f'{s} Hand': 'hand' + s,
                f'{s} Finger2': 'fing' + s, f'{s} Finger21': 'fing2' + s, f'{s} Thigh': 'th' + s, f'{s} Calf': 'sh' + s,
                f'{s} Foot': 'ft' + s, f'{s} Toe0': 'toe' + s})

FACE = {'MJaw': (0, 1), 'MBottomLip': (0, 1), 'MTongue': (0, 1), 'MMiddleEyebrow': (2, 0.7)}
for s in 'LR':
    FACE.update({s + 'MouthBottom': (0, 1), s + 'Masseter': (0, 0.5), s + 'MouthCorner': (3, 1), 
                 s + 'InnerEyebrow': (2, 1), s + 'OuterEyebrow': (2, 0.8)})

SHAPES = {
    'aa': [('AA_VI_10_aa', 1)], 'oo': [('AA_VI_13_O', 1)], 'ee': [('AA_VI_11_E', 1)],
    'blink': [('AK_09_EyeBlinkLeft', 1), ('AK_10_EyeBlinkRight', 1)],
    'smile': [('AK_44_MouthSmileLeft', 1), ('AK_45_MouthSmileRight', 1), ('AK_07_CheekSquintLeft', .5), ('AK_08_CheekSquintRight', .5)],
    'frown': [('AK_01_BrowDownLeft', 1), ('AK_02_BrowDownRight', 1), ('AK_30_MouthFrownLeft', .8), ('AK_31_MouthFrownRight', .8), ('AK_19_EyeSquintLeft', .4), ('AK_20_EyeSquintRight', .4)],
    'sad': [('AK_03_BrowInnerUp', 1), ('AK_30_MouthFrownLeft', .8), ('AK_31_MouthFrownRight', .8)],
    'wide': [('AK_21_EyeWideLeft', 1), ('AK_22_EyeWideRight', 1), ('AK_04_BrowOuterUpLeft', .8), ('AK_05_BrowOuterUpRight', .8), ('AK_03_BrowInnerUp', .5)],
}

def target(name):
    n = name.split(' ', 1)[-1]
    if n in MAP: return MAP[n]
    if 'Finger' in n:
        s, f = n[0], n.split('Finger')[1]
        if f[0] == '0': return 'hand' + s
        return ('fing' if len(f) == 1 else 'fing2') + s
    if 'Toe' in n: return 'toe' + n[0]
    return 'head'

def conv(v): return np.array([v[0], v[2], -v[1]])

def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())

def frame(d, side):
    d = d / np.linalg.norm(d); s = side - d * np.dot(side, d); s /= np.linalg.norm(s)
    return np.stack([d, s, np.cross(d, s)], 1)

CHILD = {}
for s in 'LR':
    CHILD.update({'ua' + s: 'fa' + s, 'fa' + s: 'hand' + s, 'hand' + s: 'fing' + s, 'fing' + s: 'fing2' + s, 'th' + s: 'sh' + s, 'sh' + s: 'ft' + s, 'ft' + s: 'toe' + s})

def extract(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=glob.glob(f'{SRC}/{name}/*.fbx')[0])
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    head = {b.name.split(' ', 1)[-1]: conv(arm.matrix_world @ b.head_local) for b in arm.data.bones}
    fem = 1 if 'Female' in name else 0
    J0 = np.zeros((26, 3))
    for k, v in MAP.items(): J0[BI[v]] = head[k]
    R = REFS[fem]
    J = J0.copy(); ROT = [np.eye(3)] * 26
    for i, b in enumerate(BONES):
        p = PAR[i]
        if p >= 0:
            J[i] = J[p] + ROT[p] @ (J0[i] - J0[p]); ROT[i] = ROT[p]
        if b in CHILD:
            c = BI[CHILD[b]]
            d0, d1 = J0[c] - J0[i], R[c] - R[i]
            if b.startswith('hand') or b.startswith('fing'):
                s = b[-1]
                side0 = head[f'{s} Finger1'] - head[f'{s} Finger4']
                ROT[i] = frame(d1, np.array([0, 0, 1.])) @ frame(d0, side0).T
            elif b.startswith('ft'):
                # keep the sole flat: only straighten the splay
                a0 = np.arctan2(d0[0], d0[2]); a1 = np.arctan2(d1[0], d1[2]); a = a1 - a0
                ca, sa = np.cos(a), np.sin(a)
                ROT[i] = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
            else:
                ROT[i] = rot_between(d0, d1)
    me = mesh.data
    nv = len(me.vertices)
    co = np.zeros(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    M = np.array(mesh.matrix_world)
    S = np.zeros((nv, len(SHAPES), 3), np.float32)
    if mesh.data.shape_keys:
        kb = me.shape_keys.key_blocks
        base = np.zeros(nv * 3); kb[0].data.foreach_get('co', base); base = base.reshape(-1, 3)
        for i, mix in enumerate(SHAPES.values()):
            for k, w in mix:
                if k not in kb: print('MISSING', name, k); continue
                d = np.zeros(nv * 3); kb[k].data.foreach_get('co', d); S[:, i] += (d.reshape(-1, 3) - base) * w
        co = base
        S = S @ M[:3, :3].T; S = np.stack([S[..., 0], S[..., 2], -S[..., 1]], -1).astype(np.float32)
    co = co @ M[:3, :3].T + M[:3, 3]; co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    nr = np.zeros(nv * 3); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3) @ M[:3, :3].T
    nr = np.stack([nr[:, 0], nr[:, 2], -nr[:, 1]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
    gmap = {g.index: BI[target(g.name)] for g in mesh.vertex_groups}
    # face channels kept apart so the game can move the jaw, brows and mouth corners
    fmap = {g.index: FACE.get(g.name.split(' ', 1)[-1]) for g in mesh.vertex_groups}
    W = np.zeros((nv, 26)); F = np.zeros((nv, 4))
    for v in me.vertices:
        for g in v.groups:
            W[v.index, gmap[g.group]] += g.weight
            if fmap[g.group]:
                c, k = fmap[g.group]; F[v.index, c] += g.weight * k
    F /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    W[W.sum(1) == 0, 0] = 1; W /= W.sum(1, keepdims=True)
    P = np.zeros_like(co); N = np.zeros_like(co)
    for i in range(26):
        w = W[:, i:i + 1]
        P += w * ((co - J0[i]) @ ROT[i].T + J[i]); N += w * (nr @ ROT[i].T)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    me.calc_loop_triangles()
    uv = me.uv_layers[0].data
    mats = [m.name.split('_', 1)[1] for m in me.materials]
    tris = np.array([t.vertices[:] for t in me.loop_triangles])
    tuv = np.array([[uv[l].uv[:] for l in t.loops] for t in me.loop_triangles])
    tm = np.array([t.material_index for t in me.loop_triangles])
    eye = head['LEye']; nose = head['MNose']; lip = head['MUpperLip']
    F[:, 1] = 0  # filled in by cast_build with the shade inside the mouth
    np.savez(f'{OUT}/{name}.npz', P=P, N=N, W=W, J=J, tris=tris, uv=tuv, tm=tm, mats=np.array(mats), eye=eye, nose=nose, lip=lip, fem=fem, F=F, jaw=head['MJaw'], S=S)
    print('OK', name, nv, len(tris), mats)

os.makedirs(OUT, exist_ok=True)
for n in names:
    try: extract(n)
    except Exception as e:
        import traceback; traceback.print_exc(); print('FAIL', n, e)
