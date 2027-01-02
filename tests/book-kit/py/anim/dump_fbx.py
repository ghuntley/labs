"""Blender: dump skeletons and motion from FBX (or .blend) files as .npz in kit space
(+y up, facing +z, left +x).

  blender -b --python dump_fbx.py -- OUTDIR [--max SECONDS] [--fps N] [--all] file.fbx ...

Each .npz holds: names, parent, R0 (J,3,3), P0 (J,3) rest transforms, E0 (J,3) rest tails,
and for animated files R (F,J,3,3), P (F,J,3), fps, total.
"""
import bpy, sys, os, re
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
out = args.pop(0)
maxs, want_fps, keep_all, files = 30.0, 30.0, False, []
while args:
    a = args.pop(0)
    if a == '--max': maxs = float(args.pop(0))
    elif a == '--fps': want_fps = float(args.pop(0))
    elif a == '--all': keep_all = True
    else: files.append(a)
os.makedirs(out, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # blender -> kit

BIPED = re.compile(r'^Bip\d+ (Pelvis|Spine\d?|Neck\d?|Head|MJaw|[LR]Eye|MNose|[LR] (Clavicle|UpperArm|Forearm|Hand|Thigh|Calf|Foot|Toe0|Finger\d\d?))$')


def split(M):
    R = M[..., :3, :3] / np.maximum(np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True), 1e-9)
    return C @ R, M[..., :3, 3] @ C.T


def load(f):
    if f.endswith('.blend'):
        bpy.ops.wm.open_mainfile(filepath=f)
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=True, ignore_leaf_bones=False, use_image_search=False)


for f in files:
    stem = os.path.basename(f).split('.')[0]
    if os.path.exists(os.path.join(out, stem + '.npz')):
        continue
    try:
        load(f)
    except Exception as e:
        print('FAIL', f, e, flush=True); continue
    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    if not arms:
        print('FAIL no armature', f, flush=True); continue
    arm = max(arms, key=lambda o: len(o.data.bones))
    allb = [b.name for b in arm.data.bones]
    names = allb if keep_all or not any(BIPED.match(n) for n in allb) else [n for n in allb if BIPED.match(n)]
    idx = {n: i for i, n in enumerate(names)}
    par = []
    for n in names:
        p = arm.data.bones[n].parent
        while p is not None and p.name not in idx: p = p.parent
        par.append(idx[p.name] if p is not None else -1)
    W = np.array(arm.matrix_world)
    R0, P0 = split(W @ np.array([np.array(arm.data.bones[n].matrix_local) for n in names]))
    E0 = np.array([np.array(arm.data.bones[n].tail_local) for n in names]) @ W[:3, :3].T + W[:3, 3]
    E0 = E0 @ C.T
    rec = dict(names=np.array(names), parent=np.array(par), R0=R0.astype('f4'), P0=P0.astype('f4'), E0=E0.astype('f4'))
    act = arm.animation_data.action if arm.animation_data else None
    if act is not None and act.frame_range[1] - act.frame_range[0] > 1:
        sc = bpy.context.scene
        a, b = act.frame_range
        fps = sc.render.fps / sc.render.fps_base
        total = (b - a) / fps
        dur = min(total, maxs)
        n = max(2, int(round(dur * want_fps)) + 1)
        pbs = [arm.pose.bones[k] for k in names]
        M = np.zeros((n, len(names), 4, 4))
        for i in range(n):
            fr = a + (i / (n - 1)) * dur * fps
            fi = int(np.floor(fr + 1e-6))
            sc.frame_set(fi, subframe=max(0.0, min(1.0, fr - fi)))
            W = np.array(arm.matrix_world)
            M[i] = W @ np.array([np.array(pb.matrix) for pb in pbs])
        R, P = split(M)
        rec.update(R=R.astype('f4'), P=P.astype('f4'), fps=(n - 1) / dur, total=total)
        print('dumped', stem, n, round(total, 1), flush=True)
    else:
        print('dumped rest', stem, len(names), flush=True)
    np.savez(os.path.join(out, stem + '.npz'), **rec)
