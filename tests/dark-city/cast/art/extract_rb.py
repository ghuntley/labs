"""Blender: unpack Rocketbox motion clips and heads into .npz files, Y up, facing +Z, metres.
blender -b --python extract_rb.py -- SRC_DIR [names...]"""
import bpy, sys, os, glob
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
SRC, only = args[0], set(args[1:])
OUT = f'{SRC}/npz'; os.makedirs(OUT, exist_ok=True)
C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in
        ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger1', 'Finger11', 'Finger2', 'Finger21', 'Thigh', 'Calf', 'Foot', 'Toe0')]


def load(f, anim):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=anim)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def mat(m):
    a = C @ np.array(m); a[:3, :3] /= np.linalg.norm(a[:3, :3], axis=0); return a


def avatar(name):
    arm = load(f'{SRC}/rb/{name}/{name}.fbx', False)
    bones = [b.name for b in arm.data.bones]
    rest = np.array([mat(arm.matrix_world @ b.matrix_local) for b in arm.data.bones])
    V, UV, T = [], [], []
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles(); X = C @ np.array(o.matrix_world)
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ X[:3, :3].T + X[:3, 3]
        nt = len(me.loop_triangles)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        ids = [i for i, m in enumerate(me.materials) if m.name.endswith('_head')]
        k = np.repeat(np.isin(tm, ids), 3)
        V.append(co[tv[k]]); UV.append(uv[tl[k]])
    np.savez(f'{OUT}/{name}.npz', bones=np.array(bones), rest=rest, v=np.concatenate(V), uv=np.concatenate(UV))


def clip(f, name):
    arm = load(f, True); act = arm.animation_data.action
    a, b = int(act.frame_range[0]), int(act.frame_range[1])
    moving = '_walk_' in name or '_run_' in name
    step = 1 if moving else 2
    if not moving: b = min(b, a + 30 * 14)
    pb = [arm.pose.bones['Bip01 ' + k] for k in KEEP]; G = []
    for fr in range(a, b + 1, step):
        bpy.context.scene.frame_set(fr); mw = arm.matrix_world
        G.append([mat(mw @ p.matrix) for p in pb])
    np.savez(f'{OUT}/anim_{name}.npz', bones=np.array(KEEP), G=np.array(G, np.float32), fps=bpy.context.scene.render.fps / step)


for d in sorted(os.listdir(f'{SRC}/rb')):
    if d == 'anim' or (only and d not in only) or os.path.exists(f'{OUT}/{d}.npz'): continue
    avatar(d); print('done', d, flush=True)
for f in sorted(glob.glob(f'{SRC}/rb/anim/*.fbx')):
    name = os.path.basename(f).replace('.max.fbx', '')
    if (only and name not in only) or os.path.exists(f'{OUT}/anim_{name}.npz'): continue
    clip(f, name); print('done', name, flush=True)
