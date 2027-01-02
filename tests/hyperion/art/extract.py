# blender -b --python tests/hyperion/art/extract.py -- <cache dir> <Avatar> ...
# Imports Rocketbox FBX avatars in Blender and dumps mesh, skin weights and joints for cast.py.
import bpy, sys, os, json, glob
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
cache = args[0]
for name in args[1:]:
    out = f'{cache}/raw/{name}.npz'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{cache}/rb/{name}/{name}.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = [b.name for b in arm.data.bones]
    par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    J = np.array([arm.matrix_world @ b.head_local for b in arm.data.bones])
    P, N, UV, W, M, mats = [], [], [], [], [], []
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles()
        mw = np.array(o.matrix_world)
        nv = len(me.vertices)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        gi = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
        w = np.zeros((nv, len(bones)), np.float32)
        for v in me.vertices:
            for g in v.groups:
                if gi[g.group] >= 0: w[v.index, gi[g.group]] += g.weight
        base = len(mats)
        for m in me.materials:
            imgs = [os.path.basename(n.image.filepath) for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image] if m.node_tree else []
            mats.append({'name': m.name, 'imgs': imgs})
        nt = len(me.loop_triangles)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ mw[:3, :3].T
        cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-9
        P.append(co[tv]); N.append(cn[tl]); UV.append(uv[tl]); W.append(w[tv]); M.append(tm + base)
    os.makedirs(f'{cache}/raw', exist_ok=True)
    np.savez(out, P=np.concatenate(P).astype(np.float32), N=np.concatenate(N).astype(np.float32), UV=np.concatenate(UV).astype(np.float32),
             W=np.concatenate(W).astype(np.float16), M=np.concatenate(M), J=J, meta=json.dumps({'bones': bones, 'par': par, 'mats': mats}))
    print('EXTRACTED', name, [m['name'] for m in mats])
