# blender -b --python cast_import.py -- <fbx> <out.npz>
# Imports a Rocketbox avatar, straightens it into the shared T-pose and dumps
# the posed mesh with weights folded onto the 26-bone game rig.
import sys, os, re, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector, Matrix
from rig import BONES, FACE, fold, face

src, dst = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src, use_anim=False)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if arm.animation_data:
    arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
W = arm.matrix_world
Wi = W.inverted()


def head(n):
    return W @ arm.pose.bones['Bip01 ' + n].head


def aim(n, child, target):
    """Rotate bone n about its head so that the vector to `child` matches target (world)."""
    pb = arm.pose.bones['Bip01 ' + n]
    a, b = head(n), head(child)
    q = (b - a).normalized().rotation_difference(Vector(target).normalized())
    M = W @ pb.matrix
    R = Matrix.Translation(a) @ q.to_matrix().to_4x4() @ Matrix.Translation(-a)
    pb.matrix = Wi @ (R @ M)
    bpy.context.view_layer.update()


def roll(n, axis, ang):
    pb = arm.pose.bones['Bip01 ' + n]
    a = head(n)
    R = Matrix.Translation(a) @ Matrix.Rotation(ang, 4, Vector(axis)) @ Matrix.Translation(-a)
    pb.matrix = Wi @ (R @ (W @ pb.matrix))
    bpy.context.view_layer.update()


for s, sx in (('L', 1), ('R', -1)):
    ax = (sx, 0, 0)
    aim(f'{s} UpperArm', f'{s} Forearm', ax)
    aim(f'{s} Forearm', f'{s} Hand', ax)
    aim(f'{s} Hand', f'{s} Finger2', ax)
    # palm down, thumb forward (-y in Blender)
    k = head(f'{s} Finger1') - head(f'{s} Finger4')
    ang = math.atan2(k.z, -k.y)  # angle of knuckle line above the forward axis
    roll(f'{s} Hand', (1, 0, 0), ang)
    k2 = head(f'{s} Finger1') - head(f'{s} Finger4')
    if abs(k2.z) > abs(k.z) + 1e-4:
        roll(f'{s} Hand', (1, 0, 0), -2 * ang)
    for f in '1234':
        aim(f'{s} Finger{f}', f'{s} Finger{f}1', ax)
        aim(f'{s} Finger{f}1', f'{s} Finger{f}2', ax)
    foot = (W @ arm.pose.bones[f'Bip01 {s} Foot'].matrix).copy()
    aim(f'{s} Thigh', f'{s} Calf', (0, 0.007, -1))
    aim(f'{s} Calf', f'{s} Foot', (0, 0.08, -1))
    pb = arm.pose.bones[f'Bip01 {s} Foot']
    foot.translation = head(f'{s} Foot')
    pb.matrix = Wi @ foot
    bpy.context.view_layer.update()
    t = head(f'{s} Toe0') - head(f'{s} Foot')
    aim(f'{s} Foot', f'{s} Toe0', (0, t.y, t.z))

from rig import SRC
J = np.array([head(SRC[b])[:] for b in BONES])
eye = np.array(head('LEye')[:]) if 'Bip01 LEye' in arm.pose.bones else J[5] + [0.03, -0.09, 0.1]
has_face = 'Bip01 MJaw' in arm.pose.bones
FJ = np.array([head('MJaw')[:], (0, eye[1], eye[2]), head('MMiddleEyebrow')[:]]) if has_face else np.array([J[5]] * 3)

dg = bpy.context.evaluated_depsgraph_get()
V, N, UV, JI, JW, T, TM, mats = [], [], [], [], [], [], [], []
base = 0
for o in meshes:
    names = [g.name for g in o.vertex_groups]
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    nv = len(me.vertices)
    co = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    M = np.array(o.matrix_world)
    co = co @ M[:3, :3].T + M[:3, 3]
    wts = np.zeros((nv, len(BONES) + len(FACE)), np.float32)
    gmap = [fold(n) for n in names]
    fmap = [face(n) for n in names]
    for v in o.data.vertices:
        for g in v.groups:
            fi, share = fmap[g.group]
            if fi >= 0:
                wts[v.index, len(BONES) + fi] += g.weight * share
            wts[v.index, gmap[g.group]] += g.weight * (1 - share)
    nl = len(me.loops)
    cn = np.zeros(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3) @ M[:3, :3].T
    cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9)
    uv = np.zeros(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    lv = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    nt = len(me.loop_triangles)
    tl = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
    tm = np.zeros(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
    for m in me.materials:
        img = ''
        if m and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image and 'color' in n.image.filepath.lower():
                    img = os.path.basename(n.image.filepath.replace('\\', '/'))
        mats.append((m.name if m else '') + '|' + img)
    V.append(co[lv]); N.append(cn); UV.append(uv); JW.append(wts[lv]); T.append(tl + base); TM.append(tm + len(mats) - len(me.materials))
    base += nl
g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
np.savez(dst, V=g(np.concatenate(V)), N=g(np.concatenate(N)), UV=np.concatenate(UV), W=np.concatenate(JW),
         T=np.concatenate(T), TM=np.concatenate(TM), J=g(J), FJ=g(FJ), eye=g(eye), mats=np.array(mats))
print('OK', src, base, mats)
