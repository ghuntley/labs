# blender -b --python tests/feed/art/mocap.py -- <cache dir>
# Samples Rocketbox motion capture in Blender: world matrices of the bones the shared rig uses.
import bpy, sys, os, glob, json
import numpy as np

cache = sys.argv[sys.argv.index('--') + 1]
core = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
arm_ = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger2', 'Finger21']
leg = ['Thigh', 'Calf', 'Foot', 'Toe0']
names = core + [f'L {b}' for b in arm_] + [f'R {b}' for b in arm_] + [f'L {b}' for b in leg] + [f'R {b}' for b in leg]
names = ['Bip01 ' + n for n in names]
extra = ['Bip01 L Finger1', 'Bip01 L Finger4', 'Bip01 L Finger22', 'Bip01 R Finger1', 'Bip01 R Finger4', 'Bip01 R Finger22']
os.makedirs(f'{cache}/mocap', exist_ok=True)


def load(p):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=p)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


for g, av in (('m', 'Male_Adult_12'), ('f', 'Female_Adult_07')):
    out = f'{cache}/mocap/bind_{g}.npz'
    if os.path.exists(out): continue
    a = load(f'{cache}/rb/{av}/{av}.fbx')
    np.savez(out, M=np.array([a.matrix_world @ a.data.bones[n].matrix_local for n in names + extra]))

only = sys.argv[sys.argv.index('--') + 2:]
for p in sorted(glob.glob(f'{cache}/anim/*.fbx')):
    n = os.path.basename(p).split('.')[0]
    out = f'{cache}/mocap/{n}.npz'
    if os.path.exists(out) or (only and n not in only): continue
    a = load(p)
    f0, f1 = map(int, a.animation_data.action.frame_range)
    step = 1 if 'walk' in n else 3
    f1 = min(f1, f0 + 30 * (40 if 'gestic_talk' in n else 14))  # anim.py keeps the liveliest stretch of a talk
    M = []
    for f in range(f0, f1 + 1, step):
        bpy.context.scene.frame_set(f)
        mw = a.matrix_world
        M.append([np.array(mw @ a.pose.bones[b].matrix) for b in names])
    np.savez(out, M=np.array(M, np.float32), fps=30 / step)
    print('MOCAP', n, len(M), flush=True)
