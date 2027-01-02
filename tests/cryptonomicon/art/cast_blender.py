# blender -b --python cast_blender.py -- <src.fbx> <out.npz>
# Re-poses a Rocketbox avatar into the T-pose of the shared 26-bone rig and
# dumps skinned geometry in game space (+y up, facing +z), with facial shapes when the source has them.
import bpy, sys, re, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from faces import SHAPES, GAIN

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if arm.animation_data: arm.animation_data.action = None
for pb in arm.pose.bones:
    pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()

BONES = ["hips","spine","chest","chest2","neck","head","clavL","uaL","faL","handL","fingL","fing2L","clavR","uaR","faR","handR","fingR","fing2R","thL","shL","ftL","toeL","thR","shR","ftR","toeR"]
SRC = ["Pelvis","Spine","Spine1","Spine2","Neck","Head"]
for s in 'LR': SRC += [f"{s} Clavicle", f"{s} UpperArm", f"{s} Forearm", f"{s} Hand", f"{s} Finger2", f"{s} Finger21"]
for s in 'LR': SRC += [f"{s} Thigh", f"{s} Calf", f"{s} Foot", f"{s} Toe0"]
MAP = {'Bip01 ' + s: i for i, s in enumerate(SRC)}

def bone_index(name):
    if name in MAP: return MAP[name]
    m = re.match(r'Bip01 ([LR]) Finger(\d)(\d?)', name)
    if m:
        s, f, k = m.groups()
        if f == '0': return BONES.index('hand' + s)
        return BONES.index(('fing' if k == '' else 'fing2') + s)
    b = arm.data.bones.get(name)
    while b is not None:
        if b.name in MAP: return MAP[b.name]
        b = b.parent
    return 0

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

g = lambda v: (v.x, v.z, -v.y)
J = np.array([g(head(n)) for n in SRC], np.float32)
eye = np.array(g(head('LEye')), np.float32)
LM = ['LEye', 'REye', 'MUpperLip', 'MNose', 'MJaw']
lm = np.array([g(head(n)) for n in LM], np.float32)

dg = bpy.context.evaluated_depsgraph_get()
P, N, UV, JI, JW, TRI, MAT, mats, SH, EW, SRC = [], [], [], [], [], [], [], [], [], [], []
base = 0
for o in meshes:
    ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
    mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed()
    gmap = {vg.index: bone_index(vg.name) for vg in o.vertex_groups}
    vw = []
    for v in o.data.vertices:
        acc = {}
        for gr in v.groups:
            if gr.weight > 0 and gr.group in gmap:
                k = gmap[gr.group]; acc[k] = acc.get(k, 0) + gr.weight
        top = sorted(acc.items(), key=lambda t: -t[1])[:4] or [(0, 1.0)]
        tot = sum(w for _, w in top)
        top += [(0, 0.0)] * (4 - len(top))
        vw.append(([k for k, _ in top], [w / tot for _, w in top]))
    nv = len(o.data.vertices); sh = np.zeros((nv, len(SHAPES), 3), np.float32)
    if o.data.shape_keys:
        kb = o.data.shape_keys.key_blocks; M3 = np.array(mw.to_3x3())
        def co(k): a = np.empty(nv * 3, np.float32); k.data.foreach_get('co', a); return a.reshape(-1, 3)
        b0 = co(kb[0])
        for i, (n, mix) in enumerate(SHAPES.items()):
            for k, w in mix.items():
                if k in kb: sh[:, i] += (co(kb[k]) - b0) * w * GAIN[n]
        sh = (sh @ M3.T)[..., [0, 2, 1]] * np.array([1, 1, -1], np.float32)
    ew = np.zeros((nv, 3), np.float32); names = {vg.index: vg.name for vg in o.vertex_groups}
    for v in o.data.vertices:
        for gr in v.groups:
            n = names[gr.group]
            if n == 'Bip01 LEye': ew[v.index, 0] += gr.weight
            elif n == 'Bip01 REye': ew[v.index, 1] += gr.weight
            elif 'lip' in n.lower() or 'Mouth' in n: ew[v.index, 2] += gr.weight
    uvl = me.uv_layers.active.data
    moff = len(mats); mats += [m.name for m in me.materials]
    key = {}
    cn = me.corner_normals
    for t in me.loop_triangles:
        tri = []
        for li in t.loops:
            vi = me.loops[li].vertex_index
            uv = uvl[li].uv; n = (nm @ cn[li].vector).normalized()
            k = (vi, round(uv.x, 4), round(uv.y, 4), round(n.x, 1), round(n.y, 1), round(n.z, 1), t.material_index)
            if k not in key:
                key[k] = len(P)
                P.append(g(mw @ me.vertices[vi].co)); N.append(g(n)); UV.append((uv.x, uv.y))
                JI.append(vw[vi][0]); JW.append(vw[vi][1]); SH.append(sh[vi]); EW.append(ew[vi]); SRC.append(base + vi)
            tri.append(key[k])
        TRI.append(tri); MAT.append(moff + t.material_index)
    base += nv
np.savez(out, P=np.array(P, np.float32), N=np.array(N, np.float32), UV=np.array(UV, np.float32), JI=np.array(JI, np.uint8),
         JW=np.array(JW, np.float32), T=np.array(TRI, np.int32), M=np.array(MAT, np.int32), mats=np.array(mats), J=J, eye=eye, lm=lm, S=np.array(SH, np.float32), EW=np.array(EW, np.float32), W=np.array(SRC, np.int32))
print('DONE', out, len(P), len(TRI), mats)
