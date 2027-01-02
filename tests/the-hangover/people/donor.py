"""Blender: dumps the heads of Rocketbox avatars (MIT) with their skin weights and facial shape keys.
    blender -b --python donor.py -- SRC [names...]"""
import bpy, glob, os, re, sys
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]; SRC = args[0]; only = set(args[1:])
C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
KEEP = re.compile(r'^(AA_VI_(01|02|06|10|11|13|14)|AK_|AU_(01|04|06|09|10|12|15|17|20|25|27|41|44|45|6[1-4])_)')


def bone(n):
    n = n.replace('Bip01 ', '')
    m = {'Pelvis': 'hips', 'Spine': 'spine', 'Spine1': 'chest', 'Spine2': 'upperChest', 'Neck': 'neck', 'L Clavicle': 'shoulderL', 'R Clavicle': 'shoulderR',
         'L UpperArm': 'upperArmL', 'R UpperArm': 'upperArmR', 'LEye': 'eyeL', 'REye': 'eyeR'}
    return m.get(n, 'head' if ' ' not in n else 'upperChest')


for d in sorted(glob.glob(f'{SRC}/rb/*')):
    name = os.path.basename(d); out = f'{d}/face.npz'; fbx = f'{d}/{name}_facial.fbx'
    if (only and name not in only) or os.path.exists(out) or not os.path.exists(fbx): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=fbx, use_anim=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = [b.name.replace('Bip01 ', '') for b in arm.data.bones]
    J = np.array([(C @ np.array(arm.matrix_world @ b.matrix_local))[:3, 3] for b in arm.data.bones])
    res = dict(bones=np.array(bones), J=J)
    o = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    me = o.data; me.calc_loop_triangles(); X = C @ np.array(o.matrix_world); nv = len(me.vertices)
    kb = me.shape_keys.key_blocks
    co = np.empty(nv * 3); kb[0].data.foreach_get('co', co); co = co.reshape(-1, 3)
    keys = [k.name for k in kb if KEEP.match(k.name)]
    S = np.zeros((len(keys), nv, 3), np.float32); tmp = np.empty(nv * 3)
    for i, k in enumerate(keys): kb[k].data.foreach_get('co', tmp); S[i] = (tmp.reshape(-1, 3) - co) @ X[:3, :3].T
    co = co @ X[:3, :3].T + X[:3, 3]
    nt = len(me.loop_triangles); tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3); tl = tl.reshape(-1, 3)
    tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ X[:3, :3].T
    names = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'shoulderR', 'upperArmL', 'upperArmR', 'eyeL', 'eyeR']
    gi = [names.index(bone(g.name)) for g in o.vertex_groups]; jaw = [i for i, g in enumerate(o.vertex_groups) if re.search('Jaw|BottomLip|Tongue|MouthBottom', g.name)]
    W = np.zeros((nv, len(names)), np.float32); jw = np.zeros(nv, np.float32)
    for v in me.vertices:
        for g in v.groups:
            W[v.index, gi[g.group]] += g.weight
            if g.group in jaw: jw[v.index] += g.weight
    kind = np.array([0] * nt)
    for i, m in enumerate(me.materials): kind[tm == i] = 1 if 'head' in m.name else 2 if 'opacity' in m.name else 0
    sel = kind > 0; used, inv = np.unique(tv[sel], return_inverse=True)
    res.update(v=co[used].astype(np.float32), t=inv.reshape(-1, 3).astype(np.int32), uv=uv[tl[sel]].astype(np.float32), n=cn[tl[sel]].astype(np.float32), kind=kind[sel].astype(np.int8),
               W=W[used], wn=np.array(names), jaw=jw[used], S=S[:, used].astype(np.float16), keys=np.array(keys),
               body=co[np.unique(tv[~sel])].astype(np.float32), mats=np.array([m.name for m in me.materials]))
    np.savez_compressed(out, **res); print('DONOR', name, [m.name for m in me.materials], flush=True)
