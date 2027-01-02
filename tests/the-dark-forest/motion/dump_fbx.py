"""Blender: dumps Rocketbox skeletons and motion as .npz in game space (+y up, facing +z, left +x).
  blender -b --python dump_fbx.py -- OUTDIR file.fbx ..."""
import bpy, os, sys
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
out, files = args[0], args[1:]
os.makedirs(out, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
for s in 'LR':
    KEEP += [f'{s} {b}' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]
    for f in range(5): KEEP += [f'{s} Finger{f}', f'{s} Finger{f}1', f'{s} Finger{f}2']


def grab(arm, bones, rest=False):
    W = np.array(arm.matrix_world)
    M = W @ np.array([np.array(arm.data.bones[n].matrix_local if rest else arm.pose.bones[n].matrix) for n in bones])
    R = M[:, :3, :3] / np.linalg.norm(M[:, :3, :3], axis=1, keepdims=True)
    return C @ R, M[:, :3, 3] @ C.T


for f in files:
    name = os.path.basename(f).split('.')[0]; dst = os.path.join(out, name + '.npz')
    if os.path.exists(dst): continue
    anim = f.endswith('.max.fbx')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=anim, ignore_leaf_bones=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    by = {(b.name.split(' ', 1)[-1] if b.name.startswith('Bip') else b.name): b.name for b in arm.data.bones}
    keys = [k for k in KEEP if k in by]; bones = [by[k] for k in keys]
    if not anim:
        R, P = grab(arm, bones, True); np.savez(dst, bones=keys, R=R.astype('f4'), P=P.astype('f4')); continue
    sc = bpy.context.scene
    act = (arm.animation_data and arm.animation_data.action) or bpy.data.actions[0]
    a, b = int(act.frame_range[0]), int(act.frame_range[1])
    fps = sc.render.fps / sc.render.fps_base; total = (b - a) / fps
    b = min(b, a + int(24 * fps))
    R, P = [], []
    for fr in range(a, b + 1):
        sc.frame_set(fr); r, p = grab(arm, bones); R.append(r); P.append(p)
    np.savez(dst, bones=keys, R=np.array(R, 'f4'), P=np.array(P, 'f4'), fps=fps, total=total)
    print('dumped', name, len(R), round(total, 1), flush=True)
