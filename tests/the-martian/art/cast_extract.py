"""blender -b --python cast_extract.py -- <cache> <work> [who...]
Pulls meshes, skin weights and motion out of the Rocketbox FBX files."""
import bpy, sys, os, glob, math
import numpy as np
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import BONES, PARENT, BI, owner

args = sys.argv[sys.argv.index('--') + 1:]
cache, work, only = args[0], args[1], args[2:]
os.makedirs(work, exist_ok=True)
C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, use_anim=True, ignore_leaf_bones=False)
    return [o for o in bpy.data.objects if o not in before]


def g(m):
    m = C @ m
    loc, rot, _ = m.decompose()
    return np.array(loc), np.array([rot.x, rot.y, rot.z, rot.w])


def avatar(who):
    clear()
    objs = load(glob.glob(f'{cache}/rb/{who}/*.fbx')[0])
    arm = next(o for o in objs if o.type == 'ARMATURE'); ob = next(o for o in objs if o.type == 'MESH')
    P, Q = zip(*[g(arm.matrix_world @ arm.data.bones['Bip01 ' + b].matrix_local) for b in BONES])
    me = ob.data; me.calc_loop_triangles()
    M = C @ ob.matrix_world; N3 = M.to_3x3().normalized()
    gmap = {vg.index: BI[owner(vg.name)] for vg in ob.vertex_groups}
    nv = len(me.vertices)
    W = np.zeros((nv, len(BONES)), np.float32)
    co = np.zeros((nv, 3), np.float32)
    for v in me.vertices:
        co[v.index] = M @ v.co
        for e in v.groups: W[v.index, gmap[e.group]] += e.weight
    nt = len(me.loop_triangles)
    tl = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    tv = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
    mi = np.zeros(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    cn = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn)
    cn = cn.reshape(-1, 3) @ np.array(N3).T
    uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv)
    mats = [m.name.split('_', 1)[1] for m in me.materials]
    np.savez(f'{work}/{who}.npz', P=np.array(P), Q=np.array(Q), co=co, W=W, tv=tv, n=cn[tl], uv=uv.reshape(-1, 2)[tl], mi=mi, mats=np.array(mats))
    print('avatar', who, nt, mats)


# name: (max seconds, fps)
LEN = {'walk': 9, 'run': 9, 'limp': 9}
for who in only or sorted(d for d in os.listdir(f'{cache}/rb') if os.path.isdir(f'{cache}/rb/{d}') and d != 'anim'):
    if who != 'anim': avatar(who)

if not only or 'anim' in only:
    out = {}
    for f in sorted(glob.glob(f'{cache}/rb/anim/*.fbx')):
        name = os.path.basename(f)[:-4]; kind = name[2:]
        clear(); objs = load(f)
        arm = next(o for o in objs if o.type == 'ARMATURE')
        a, b = [int(x) for x in arm.animation_data.action.frame_range]
        sc = bpy.context.scene
        loco = kind in LEN
        step = 1 if loco else 3
        if not loco: b = min(b, a + 900)
        Ps, Qs = [], []
        for fr in range(a, b + 1, step):
            sc.frame_set(fr)
            p, q = zip(*[g(arm.matrix_world @ arm.pose.bones['Bip01 ' + bn].matrix) for bn in BONES])
            Ps.append(p); Qs.append(q)
        out[name + '_p'] = np.array(Ps, np.float32); out[name + '_q'] = np.array(Qs, np.float32); out[name + '_fps'] = np.array(30 / step)
        print('anim', name, a, b, len(Ps))
    np.savez(f'{work}/anim.npz', **out)
