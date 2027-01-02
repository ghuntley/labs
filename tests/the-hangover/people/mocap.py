"""Blender: samples Rocketbox motion capture into .npz files of world matrices (Y up, facing +Z).
    blender -b --python mocap.py -- SRC [part parts]"""
import bpy, glob, os, sys
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
SRC = args[0]; part, parts = (int(args[1]), int(args[2])) if len(args) > 2 else (0, 1)
OUT = f'{SRC}/mocap'; os.makedirs(OUT, exist_ok=True)
C = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in
        ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger01', 'Finger02', 'Finger1', 'Finger11', 'Finger2', 'Finger21', 'Finger22', 'Finger4', 'Thigh', 'Calf', 'Foot', 'Toe0')]


def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=True)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def mat(m):
    a = C @ np.array(m); a[:3, :3] /= np.linalg.norm(a[:3, :3], axis=0); return a


files = sorted(glob.glob(f'{SRC}/anim/*.fbx'))
for i, f in enumerate(files):
    if i % parts != part: continue
    name = os.path.basename(f).split('.')[0]; out = f'{OUT}/{name}.npz'
    if os.path.exists(out): continue
    arm = load(f)
    if name.startswith('bind'):
        np.savez(out, bones=np.array(KEEP), G=np.array([[mat(arm.matrix_world @ arm.data.bones['Bip01 ' + k].matrix_local) for k in KEEP]], np.float32)); continue
    a, b = (int(x) for x in arm.animation_data.action.frame_range)
    moving = '_walk' in name or '_run' in name or 'sit_down' in name or 'stand_up' in name
    step = 1 if moving else 2
    b = min(b, a + 30 * 14)
    sc = bpy.context.scene; pb = [arm.pose.bones['Bip01 ' + k] for k in KEEP]; G = []
    for fr in range(a, b + 1, step):
        sc.frame_set(fr); mw = arm.matrix_world
        G.append([mat(mw @ p.matrix) for p in pb])
    np.savez(out, bones=np.array(KEEP), G=np.array(G, np.float32), fps=sc.render.fps / step)
    print('MOCAP', name, len(G), flush=True)
