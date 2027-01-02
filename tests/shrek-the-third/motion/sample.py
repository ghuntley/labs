# blender -b --python tests/shrek-the-third/motion/sample.py -- <cache dir> [part parts]
# Samples Rocketbox motion capture in Blender: world matrices of the bones the shared rig uses.
import bpy, sys, os, glob
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
cache = args[0]
part, parts = (int(args[1]), int(args[2])) if len(args) > 2 else (0, 1)
core = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
arm = ['Clavicle', 'UpperArm', 'Forearm', 'Hand']
leg = ['Thigh', 'Calf', 'Foot', 'Toe0']
fing = ['Finger1', 'Finger11', 'Finger12', 'Finger2', 'Finger21', 'Finger22', 'Finger4']
names = ['Bip01 ' + n for n in core + [f'{s} {b}' for s in 'LR' for b in arm] + [f'{s} {b}' for s in 'LR' for b in leg] + [f'{s} {b}' for s in 'LR' for b in fing]]
os.makedirs(f'{cache}/npz', exist_ok=True)


def load(p):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=p, use_image_search=False)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')


if part == 0:
    for g, av in (('m', 'Male_Adult_12'), ('f', 'Female_Adult_07')):
        out = f'{cache}/npz/bind_{g}.npz'
        if os.path.exists(out): continue
        a = load(f'{cache}/rb/{av}.fbx')
        np.savez(out, M=np.array([a.matrix_world @ a.data.bones[n].matrix_local for n in names]))

for i, p in enumerate(sorted(glob.glob(f'{cache}/anim/*.fbx'))):
    if i % parts != part: continue
    n = os.path.basename(p)[:-4]
    out = f'{cache}/npz/{n}.npz'
    if os.path.exists(out): continue
    a = load(p)
    f0, f1 = map(int, a.animation_data.action.frame_range)
    fast = any(k in n for k in ('_walk_', '_run_', 'dancing', 'cheer', 'clap', 'wave', 'knock', 'turn', 'laugh', 'talk', 'shrug'))
    step = 1 if fast else 2
    total = (f1 - f0) / 30
    f1 = min(f1, f0 + 30 * 20)
    bones = [a.pose.bones.get(b) for b in names]
    M = []
    for f in range(f0, f1 + 1, step):
        bpy.context.scene.frame_set(f)
        mw = a.matrix_world
        M.append([np.array(mw @ b.matrix) if b else np.eye(4) for b in bones])
    np.savez(out, M=np.array(M, np.float32), fps=30 / step, total=total)
    print('MOCAP', n, len(M), total, flush=True)
