"""Blender: dump Rocketbox FBX skeletons and motion as .npz in game space
(+Y up, facing +Z, character's left +X).
blender -b --python dump_fbx.py -- OUTDIR maxSeconds file.fbx ...
Adapted from tests/the-matrix/anim/dump_fbx.py."""
import bpy, sys, os
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
out, maxs, files = args[0], float(args[1]), args[2:]
os.makedirs(out, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # blender -> game
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'MJaw', 'LEye', 'REye', 'MNose']
for s in 'LR':
    KEEP += [f'{s} {b}' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]
    for f in range(5):
        KEEP += [f'{s} Finger{f}', f'{s} Finger{f}1', f'{s} Finger{f}2']


def short(n):
    return n.split(' ', 1)[-1] if n.startswith('Bip') else n


def grab(arm, bones, rest=False):
    W = np.array(arm.matrix_world)
    M = np.array([np.array(arm.data.bones[n].matrix_local if rest else arm.pose.bones[n].matrix) for n in bones])
    M = W @ M
    R = M[:, :3, :3] / np.linalg.norm(M[:, :3, :3], axis=1, keepdims=True)
    return C @ R, M[:, :3, 3] @ C.T


for f in files:
    name = os.path.basename(f).split('.')[0]
    dst = os.path.join(out, name + '.npz')
    if os.path.exists(dst):
        continue
    anim = f.endswith('.max.fbx')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=anim, ignore_leaf_bones=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    by = {short(b.name): b.name for b in arm.data.bones}
    keys = [k for k in KEEP if k in by]
    bones = [by[k] for k in keys]
    R0, P0 = grab(arm, bones, True)
    if not anim:
        np.savez(dst, bones=keys, R=R0.astype('f4'), P=P0.astype('f4'))
        print('dumped', name, len(keys), flush=True)
        continue
    sc = bpy.context.scene
    act = arm.animation_data.action if arm.animation_data else None
    if act is None:
        act = bpy.data.actions[0]
    a, b = int(act.frame_range[0]), int(act.frame_range[1])
    fps = sc.render.fps / sc.render.fps_base
    total = (b - a) / fps
    b = min(b, a + int(maxs * fps))
    R, P = [], []
    step = 1 if ('walk' in name or 'run' in name) else 2
    for fr in range(a, b + 1, step):
        sc.frame_set(fr)
        r, p = grab(arm, bones)
        R.append(r); P.append(p)
    np.savez(dst, bones=keys, R=np.array(R, 'f4'), P=np.array(P, 'f4'), R0=R0.astype('f4'), P0=P0.astype('f4'), fps=fps / step, total=total)
    print('dumped', name, len(R), fps, round(total, 1), flush=True)
