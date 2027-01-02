"""Blender: unpacks Rocketbox motion into .npz files, Y up, facing +Z, metres.
blender -b --python extract.py -- SRC_DIR [part/parts]"""
import bpy, sys, os, glob, re
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
SRC = args[0]; part, parts = map(int, (args[1] if len(args) > 1 else '0/1').split('/'))
OUT = f'{SRC}/npz'; os.makedirs(OUT, exist_ok=True)
C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in
        ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger1', 'Finger11', 'Finger2', 'Finger21', 'Thigh', 'Calf', 'Foot', 'Toe0')]
LONG = re.compile('gestic_talk|gestic_listen|work_|sit_chair_idle|sit_table_idle|idle_')


def load(f, anim):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=anim)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def mat(m):
    a = C @ np.array(m); a[:3, :3] /= np.linalg.norm(a[:3, :3], axis=0); return a


def clip(f, name):
    arm = load(f, True); act = arm.animation_data.action
    a, b = int(act.frame_range[0]), int(act.frame_range[1])
    moving = re.search('_walk_|_run_|turn_', name)
    step = 1 if moving else 2
    if not moving: b = min(b, a + 30 * (24 if LONG.search(name) else 14))
    pb = [arm.pose.bones['Bip01 ' + k] for k in KEEP]; G = []
    for fr in range(a, b + 1, step):
        bpy.context.scene.frame_set(fr); mw = arm.matrix_world
        G.append([mat(mw @ p.matrix) for p in pb])
    np.savez(f'{OUT}/anim_{name}.npz', bones=np.array(KEEP), G=np.array(G, np.float32), fps=bpy.context.scene.render.fps / step)


if part == 0:
    for d in sorted(os.listdir(f'{SRC}/rb')):
        if d == 'anim' or os.path.exists(f'{OUT}/{d}.npz'): continue
        arm = load(f'{SRC}/rb/{d}/{d}.fbx', False)
        np.savez(f'{OUT}/{d}.npz', bones=np.array([b.name for b in arm.data.bones]), rest=np.array([mat(arm.matrix_world @ b.matrix_local) for b in arm.data.bones]))
for i, f in enumerate(sorted(glob.glob(f'{SRC}/rb/anim/*.fbx'))):
    name = os.path.basename(f).replace('.max.fbx', '')
    if i % parts != part or os.path.exists(f'{OUT}/anim_{name}.npz'): continue
    try: clip(f, name); print('done', name, flush=True)
    except Exception as e: print('FAIL', name, e, flush=True)
