# blender -b --python extract.py -- [avatar or clip ...]
# Imports Rocketbox avatars and motion capture in Blender and dumps them for build.py and anim.py.
import bpy, sys, os, glob, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import SRC, WORK, SHAPES, BONES, NT, src_name

def load(p):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=p, use_anim=True)
    return next(o for o in bpy.data.objects if o.type == 'ARMATURE')

def avatar(name):
    out = f'{WORK}/raw/{name}.npz'
    if os.path.exists(out): return
    arm = load(f'{SRC}/rb/{name}/{name}_facial.fbx')
    bones = [b.name for b in arm.data.bones]
    par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    M = np.array([arm.matrix_world @ b.matrix_local for b in arm.data.bones])
    P, N, W, S, I, UV, TM, mats = [], [], [], [], [], [], [], []
    off = 0
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        me = o.data; me.calc_loop_triangles(); mw = np.array(o.matrix_world); nv = len(me.vertices)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        sh = np.zeros((nv, len(SHAPES), 3))
        if me.shape_keys:
            kb = me.shape_keys.key_blocks
            co = np.empty(nv * 3); kb[0].data.foreach_get('co', co); co = co.reshape(-1, 3)
            for i, mix in enumerate(SHAPES.values()):
                for k, w in mix.items():
                    if k not in kb: print('MISSING', name, k); continue
                    d = np.empty(nv * 3); kb[k].data.foreach_get('co', d); sh[:, i] += (d.reshape(-1, 3) - co) * w
        nr = np.empty(nv * 3); me.vertices.foreach_get('normal', nr)
        gi = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
        w = np.zeros((nv, len(bones)), np.float32)
        for v in me.vertices:
            for g in v.groups:
                if gi[g.group] >= 0: w[v.index, gi[g.group]] += g.weight
        nt = len(me.loop_triangles)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
        uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv)
        P.append(co @ mw[:3, :3].T + mw[:3, 3]); N.append(nr.reshape(-1, 3) @ mw[:3, :3].T); S.append(sh @ mw[:3, :3].T); W.append(w)
        I.append(tv.reshape(-1, 3) + off); UV.append(uv.reshape(-1, 2)[tl].reshape(-1, 3, 2)); TM.append(tm + len(mats))
        mats += [m.name for m in me.materials]; off += nv
    cat = lambda a: np.concatenate(a).astype(np.float32)
    np.savez(out, P=cat(P), N=cat(N), W=cat(W), S=cat(S), I=np.concatenate(I), UV=cat(UV), TM=np.concatenate(TM), M=M,
             meta=json.dumps({'bones': [b.replace('Bip01 ', '') for b in bones], 'par': par, 'mats': mats}))
    print('EXTRACTED', name, off, mats, flush=True)

def clip(name):
    out = f'{WORK}/mocap/{name}.npz'
    if os.path.exists(out): return
    arm = load(f'{SRC}/anim/{name}.fbx')
    f0, f1 = map(int, arm.animation_data.action.frame_range)
    loco = 'walk' in name or 'run' in name
    step = 1 if loco else 2
    f1 = min(f1, f0 + 30 * 16)
    names = ['Bip01 ' + src_name(b) for b in BONES[:NT]]
    M = []
    for f in range(f0, f1 + 1, step):
        bpy.context.scene.frame_set(f); mw = arm.matrix_world
        M.append([np.array(mw @ arm.pose.bones[b].matrix) for b in names])
    np.savez(out, M=np.array(M, np.float32), fps=bpy.context.scene.render.fps / step)
    print('MOCAP', name, len(M), flush=True)

os.makedirs(f'{WORK}/raw', exist_ok=True); os.makedirs(f'{WORK}/mocap', exist_ok=True)
names = sys.argv[sys.argv.index('--') + 1:]
if not names:
    names = sorted(os.listdir(f'{SRC}/rb')) + sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{SRC}/anim/*.fbx'))
for n in names:
    try:
        if os.path.exists(f'{SRC}/anim/{n}.fbx'): clip(n)
        elif os.path.exists(f'{SRC}/rb/{n}/{n}_facial.fbx'): avatar(n)
    except Exception as e:
        import traceback; traceback.print_exc(); print('FAIL', n, e, flush=True)
