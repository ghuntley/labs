# blender -b --python cast_mocap.py -- <work dir> [part of parts]
# Samples Rocketbox motion capture in <work dir>/anim for cast_anim.py. The bind pose is the
# same T-pose cast_blender.py gives every body, so clips fit the shared 26-bone rig exactly.
import bpy, sys, os, glob
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
work = args[0]; part, parts = (int(args[1]), int(args[2])) if len(args) > 2 else (0, 1)
os.makedirs(f'{work}/mocap', exist_ok=True)
BONES = ["hips","spine","chest","chest2","neck","head","clavL","uaL","faL","handL","fingL","fing2L","clavR","uaR","faR","handR","fingR","fing2R","thL","shL","ftL","toeL","thR","shR","ftR","toeR"]
SRC = ["Pelvis","Spine","Spine1","Spine2","Neck","Head"]
for s in 'LR': SRC += [f"{s} Clavicle", f"{s} UpperArm", f"{s} Forearm", f"{s} Hand", f"{s} Finger2", f"{s} Finger21"]
for s in 'LR': SRC += [f"{s} Thigh", f"{s} Calf", f"{s} Foot", f"{s} Toe0"]

def load(p):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=p)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')

def mats(arm): return np.array([np.array(arm.matrix_world @ arm.pose.bones['Bip01 ' + n].matrix) for n in SRC], np.float32)

def bind(arm):
    if arm.animation_data: arm.animation_data.action = None
    for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    W = arm.matrix_world; Wi = W.inverted()
    def head(n): return W @ arm.pose.bones['Bip01 ' + n].head

    def aim(n, child, target):
        pb = arm.pose.bones['Bip01 ' + n]
        h = head(n); d = (head(child) - h).normalized()
        q = d.rotation_difference(Vector(target).normalized())
        R = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h)
        pb.matrix = Wi @ R @ W @ pb.matrix
        bpy.context.view_layer.update()

    def twist(n, axis, cur, target):
        pb = arm.pose.bones['Bip01 ' + n]; h = head(n); a = Vector(axis).normalized()
        c = cur - a * cur.dot(a); t = Vector(target); t = t - a * t.dot(a)
        q = c.normalized().rotation_difference(t.normalized())
        R = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h)
        pb.matrix = Wi @ R @ W @ pb.matrix
        bpy.context.view_layer.update()

    for s, sx in (('L', 1), ('R', -1)):
        ax = (sx, 0, 0)
        aim(f'{s} UpperArm', f'{s} Forearm', ax)
        aim(f'{s} Forearm', f'{s} Hand', ax)
        aim(f'{s} Hand', f'{s} Finger2', ax)
        # palm down: index finger forward (-y in Blender)
        twist(f'{s} Hand', ax, head(f'{s} Finger1') - head(f'{s} Finger4'), (0, -1, 0))
        for f in '1234':
            aim(f'{s} Finger{f}', f'{s} Finger{f}1', ax)
            aim(f'{s} Finger{f}1', f'{s} Finger{f}2', ax)
        leg = (0, 0.04, -1)
        aim(f'{s} Thigh', f'{s} Calf', (0, 0.007, -1))
        aim(f'{s} Calf', f'{s} Foot', (0, 0.08, -1))
        d = head(f'{s} Toe0') - head(f'{s} Foot')
        aim(f'{s} Foot', f'{s} Toe0', (0, -Vector((d.x, d.y)).length, d.z))

    return mats(arm)

if part == 0:
    for g, av in (('m', 'Male_Adult_08'), ('f', 'Female_Adult_02')):
        out = f'{work}/mocap/bind_{g}.npz'
        if not os.path.exists(out): np.savez(out, M=bind(load(f'{work}/fbx/{av}.fbx')))

for p in sorted(glob.glob(f'{work}/anim/*.fbx'))[part::parts]:
    n = os.path.basename(p).split('.')[0]; out = f'{work}/mocap/{n}.npz'
    if os.path.exists(out): continue
    a = load(p)
    f0, f1 = map(int, a.animation_data.action.frame_range)
    full = (f1 - f0) / 30
    step = 1 if 'walk' in n else 2
    f1 = min(f1, f0 + 30 * 16)
    M = []
    for f in range(f0, f1 + 1, step):
        bpy.context.scene.frame_set(f); M.append(mats(a))
    np.savez(out, M=np.array(M, np.float32), fps=30 / step, full=full)
    print('MOCAP', n, len(M), full, flush=True)
