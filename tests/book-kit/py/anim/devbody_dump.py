"""Blender: dump a Rocketbox avatar mesh for the development bodies.
  blender -b --python devbody_dump.py -- out.npz avatar.fbx"""
import bpy, sys, json
import numpy as np

out, path = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=path, use_anim=False)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
bones = [b.name for b in arm.data.bones]
par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
M = np.array([np.array(arm.matrix_world @ b.matrix_local) for b in arm.data.bones])
P, N, W, I, UV, TM, mats = [], [], [], [], [], [], []
off = 0
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    me = o.data; me.calc_loop_triangles(); mw = np.array(o.matrix_world); nv = len(me.vertices)
    co = np.empty(nv * 3); me.vertices.foreach_get('co', co)
    nr = np.empty(nv * 3); me.vertices.foreach_get('normal', nr)
    gi = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
    w = np.zeros((nv, len(bones)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            if gi[g.group] >= 0: w[v.index, gi[g.group]] += g.weight
    nt = len(me.loop_triangles)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv)
    P.append(co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]); N.append(nr.reshape(-1, 3) @ mw[:3, :3].T); W.append(w)
    I.append(tv.reshape(-1, 3) + off); UV.append(uv.reshape(-1, 2)[tl].reshape(-1, 3, 2)); TM.append(tm + len(mats))
    mats += [m.name for m in me.materials]; off += nv
np.savez(out, P=np.concatenate(P), N=np.concatenate(N), W=np.concatenate(W), I=np.concatenate(I), UV=np.concatenate(UV), TM=np.concatenate(TM), M=M,
         meta=json.dumps({'bones': bones, 'par': par, 'mats': mats}))
