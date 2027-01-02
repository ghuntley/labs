"""Blender: imports the Rocketbox (MIT) avatars, animals and motion capture and dumps
simplified skinned meshes and sampled bone transforms for cast.py.
   blender -b --python extract_cast.py -- SRC_DIR OUT_DIR"""
import bpy, sys, os, glob, math
import numpy as np
from mathutils import Matrix, Quaternion, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import HUMAN, BEAST, BIRD

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(out, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # blender -> game


def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=True)
    return [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]


def short(n): return n.split(' ', 1)[1] if ' ' in n else n


def xf(M):
    M = np.array(M); R = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0)
    return C @ R @ C.T, C @ M[:3, 3]


def owner(bone, table):
    while bone is not None:
        s = short(bone.name)
        if s in table: return table[s]
        bone = bone.parent
    return 0


def dump_mesh(arm, mesh, rig):
    table = {b: i for i, (_, b, _) in enumerate(rig)}
    bones = {short(b.name): b for b in arm.data.bones}
    R, P = zip(*[xf(arm.matrix_world @ bones[b].matrix_local) for _, b, _ in rig])
    gmap = {g.index: owner(arm.data.bones.get(g.name), table) for g in mesh.vertex_groups}
    me = mesh.data
    me.calc_loop_triangles()
    W = np.array(mesh.matrix_world)
    nv = len(me.vertices)
    co = np.zeros(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    co = (co @ W[:3, :3].T + W[:3, 3]) @ C.T
    wts = np.zeros((nv, len(rig)))
    for v in me.vertices:
        for g in v.groups: wts[v.index, gmap[g.group]] += g.weight
    wts /= np.maximum(wts.sum(1, keepdims=True), 1e-9)
    nl = len(me.loops)
    uv = np.zeros(nl * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nr = np.zeros(nl * 3); me.corner_normals.foreach_get('vector', nr); nr = (nr.reshape(-1, 3) @ W[:3, :3].T) @ C.T
    nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    nt = len(me.loop_triangles)
    tl = np.zeros(nt * 3, int); me.loop_triangles.foreach_get('loops', tl)
    tv = np.zeros(nt * 3, int); me.loop_triangles.foreach_get('vertices', tv)
    tm = np.zeros(nt, int); me.loop_triangles.foreach_get('material_index', tm)
    return dict(co=co, w=wts, uv=uv, nr=nr, tl=tl.reshape(-1, 3), tv=tv.reshape(-1, 3), tm=tm, R=np.array(R), P=np.array(P),
                mats=np.array([m.name for m in me.materials]))


def curl(arm, mesh):
    """Relax the fingers into a loose curl and bake that into the rest mesh."""
    pre = arm.data.bones[0].name.split(' ')[0]
    arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    for s in 'LR':
        for f in range(1, 5):
            for j, a in (('', 22), ('1', 30), ('2', 22)):
                pb = arm.pose.bones.get(f'{pre} {s} Finger{f}{j}')
                if pb: pb.rotation_quaternion = Quaternion((0, 0, 1), math.radians(a + f * 4))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    new = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    mesh.modifiers.clear(); mesh.data = new


for d in sorted(os.listdir(src)):
    if d == 'anim' or os.path.exists(f'{out}/{d}.npz'): continue
    f = glob.glob(f'{src}/{d}/*.fbx')
    if not f: continue
    arm = load(f[0])
    mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    rig = BIRD if d == 'sparrow' else BEAST if d in ('horse', 'dog', 'beagle') else HUMAN
    if rig is HUMAN: curl(arm, mesh)
    data = dump_mesh(arm, mesh, rig)
    # eyes and crown for fitting hats and glasses
    bones = {short(b.name): b for b in arm.data.bones}
    if 'LEye' in bones: data['eye'] = xf(arm.matrix_world @ bones['LEye'].matrix_local)[1]
    if 'L Finger2' in bones: data['knuckle'] = xf(arm.matrix_world @ bones['L Finger2'].matrix_local)[1]
    # low detail copy for crowds
    m = mesh.modifiers.new('dec', 'DECIMATE'); m.ratio = 0.22; m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    mesh.data = bpy.data.meshes.new_from_object(mesh.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); mesh.modifiers.clear()
    lo = dump_mesh(arm, mesh, rig)
    for k in ('co', 'w', 'uv', 'nr', 'tl', 'tv', 'tm'): data['lo_' + k] = lo[k]
    np.savez(f'{out}/{d}.npz', **data)
    print('cast', d, len(data['tv']), len(lo['tv']))

for f in sorted(glob.glob(f'{src}/anim/*.fbx')):
    k = os.path.basename(f)[:-4]
    if os.path.exists(f'{out}/anim_{k}.npz'): continue
    arm = load(f)
    sc = bpy.context.scene
    a, b = [int(x) for x in arm.animation_data.action.frame_range]
    b = min(b, a + 30 * 9)
    pre = arm.data.bones[0].name.split(' ')[0]
    helper = bpy.data.objects.get('MotionExtractionHelper')
    Rs, Ps, H = [], [], []
    for fr in range(a, b + 1):
        sc.frame_set(fr)
        r, p = zip(*[xf(arm.matrix_world @ arm.pose.bones[f'{pre} {bn}'].matrix) for _, bn, _ in HUMAN])
        Rs.append(r); Ps.append(p); H.append(C @ np.array(helper.matrix_world.translation) if helper else np.zeros(3))
    np.savez(f'{out}/anim_{k}.npz', R=np.array(Rs), P=np.array(Ps), H=np.array(H))
    print('anim', k, len(Rs))
