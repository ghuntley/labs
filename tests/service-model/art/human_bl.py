# Blender: bring a Rocketbox avatar into the shared T-pose rig and dump it.
# blender -b --python human_bl.py -- <fbx> <out.npz> [girth]
import bpy, sys, math
import numpy as np
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
girth = float(args[2]) if len(args) > 2 else 0.0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')

BONES = 'hips spine chest chest2 neck head clavL uaL faL handL fingL fing2L clavR uaR faR handR fingR fing2R thL shL ftL toeL thR shR ftR toeR'.split()
MAP = {'Bip01 Pelvis': 'hips', 'Bip01 Spine': 'spine', 'Bip01 Spine1': 'chest', 'Bip01 Spine2': 'chest2', 'Bip01 Neck': 'neck', 'Bip01 Head': 'head'}
for s in 'LR':
    p = f'Bip01 {s} '
    MAP.update({p + 'Clavicle': 'clav' + s, p + 'UpperArm': 'ua' + s, p + 'Forearm': 'fa' + s, p + 'Hand': 'hand' + s,
                p + 'Thigh': 'th' + s, p + 'Calf': 'sh' + s, p + 'Foot': 'ft' + s, p + 'Toe0': 'toe' + s})
    for f in '1234':
        MAP[p + f'Finger{f}'] = 'fing' + s; MAP[p + f'Finger{f}1'] = 'fing2' + s; MAP[p + f'Finger{f}2'] = 'fing2' + s

def owner(name):
    b = arm.data.bones.get(name)
    while b and b.name not in MAP: b = b.parent
    return BONES.index(MAP[b.name]) if b else 0

W = arm.matrix_world
Wi = W.inverted()
def head(n): return W @ arm.pose.bones[n].head
def upd(): bpy.context.view_layer.update()
def rotate(n, R):
    pb = arm.pose.bones[n]; M = W @ pb.matrix; t = M.translation.copy()
    pb.matrix = Wi @ (Matrix.Translation(t) @ R.to_4x4() @ Matrix.Translation(-t) @ M); upd()
def aim(n, child, d):
    cur = (head(child) - head(n)).normalized()
    rotate(n, cur.rotation_difference(Vector(d).normalized()).to_matrix())

for s, sx in (('L', 1), ('R', -1)):
    p = f'Bip01 {s} '
    X = (sx, 0, 0)
    aim(p + 'UpperArm', p + 'Forearm', X); aim(p + 'Forearm', p + 'Hand', X); aim(p + 'Hand', p + 'Finger2', X)
    # roll the hand so the knuckles run front to back, index forward (-y in Blender)
    k = head(p + 'Finger1') - head(p + 'Finger4'); k.x = 0
    rotate(p + 'Hand', k.normalized().rotation_difference(Vector((0, -1, 0))).to_matrix())
    for f in '1234':
        aim(p + f'Finger{f}', p + f'Finger{f}1', X); aim(p + f'Finger{f}1', p + f'Finger{f}2', X)
    aim(p + 'Thigh', p + 'Calf', (0, 0.0075, -1)); aim(p + 'Calf', p + 'Foot', (0, 0.08, -1))
    d = head(p + 'Toe0') - head(p + 'Foot'); d.x = 0
    aim(p + 'Foot', p + 'Toe0', d)

dg = bpy.context.evaluated_depsgraph_get()
ev = mesh.evaluated_get(dg); me = ev.to_mesh()
me.calc_loop_triangles()
MW = mesh.matrix_world
def g(v): return (v.x, v.z, -v.y)

J = {}
for k, v in MAP.items():
    if v not in J or k.endswith('Finger2') or k.endswith('Finger21'): J[v] = g(head(k))
J['toeL'] = (J['toeL'][0], 0.002, J['toeL'][2]); J['toeR'] = (J['toeR'][0], 0.002, J['toeR'][2])
eye = g(head('Bip01 LEye'))

gmap = {vg.index: owner(vg.name) for vg in mesh.vertex_groups}
nv = len(me.vertices)
P = np.array([g(MW @ v.co) for v in me.vertices], np.float32)
N = np.array([g((MW.to_3x3() @ v.normal).normalized()) for v in me.vertices], np.float32)
Wt = np.zeros((nv, 26), np.float32)
for v in mesh.data.vertices:
    for e in v.groups: Wt[v.index, gmap[e.group]] += e.weight
Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-6)

if girth > 0:  # a heavier build: swell the trunk and limbs
    y = P[:, 1]; x = P[:, 0]
    trunk = Wt[:, :4].sum(1)
    belly = np.exp(-((y - 1.12) / 0.2) ** 2) * trunk
    P[:, 0] += x * 0.28 * girth * belly
    P[:, 2] += np.where(P[:, 2] > 0, 0.11, -0.03) * girth * belly * np.clip(np.abs(P[:, 2]) / 0.1, 0, 1)
    limb = Wt[:, [7, 8, 13, 14, 18, 19, 22, 23]].sum(1) + Wt[:, 4]
    P += N * (0.018 * girth * limb)[:, None]
    jaw = Wt[:, 5] * np.clip((1.66 - y) / 0.08, 0, 1)
    P += N * (0.012 * girth * jaw)[:, None]

uvl = me.uv_layers.active.data
mats = [m.name for m in me.materials]
tri = np.array([t.vertices[:] for t in me.loop_triangles], np.int32)
loops = np.array([t.loops[:] for t in me.loop_triangles], np.int32)
mi = np.array([t.material_index for t in me.loop_triangles], np.int32)
uv = np.array([d.uv[:] for d in uvl], np.float32)[loops]
np.savez(out, P=P, N=N, W=Wt, tri=tri, uv=uv, mi=mi, mats=np.array(mats), J=np.array([J[b] for b in BONES]), eye=np.array(eye))
print('dumped', out, len(tri), mats)
