# blender -b --python tests/time-enough-for-love/art/extract_beasts.py -- <cache dir> <Animal> ...
# Dumps Rocketbox animals with their skeletons for beasts.py.
import bpy, sys, os, json
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
cache = args[0]
os.makedirs(f'{cache}/rawan', exist_ok=True)
for name in args[1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{cache}/an/{name}/{name}.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = [b.name for b in arm.data.bones]
    par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    J = np.array([arm.matrix_world @ b.head_local for b in arm.data.bones])
    o = next(o for o in bpy.data.objects if o.type == 'MESH')
    me = o.data; me.calc_loop_triangles(); mw = np.array(o.matrix_world); nv = len(me.vertices)
    co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    gi = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
    w = np.zeros((nv, len(bones)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            if gi[g.group] >= 0: w[v.index, gi[g.group]] += g.weight
    nt = len(me.loop_triangles)
    tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ mw[:3, :3].T
    cn /= np.linalg.norm(cn, axis=-1, keepdims=True) + 1e-9
    np.savez(f'{cache}/rawan/{name}.npz', P=co[tv], N=cn[tl], UV=uv[tl], W=w[tv], J=J, meta=json.dumps({'bones': bones, 'par': par}))
    print('EXTRACTED', name, flush=True)
