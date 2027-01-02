"""Blender: import Rocketbox FBX avatars and animations and dump them as .npz
in game space (+Y up, facing +Z, character's left +X).
blender -b --python dump_fbx.py -- OUTDIR file.fbx ..."""
import bpy, sys, os, json
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
out, files = args[0], args[1:]
os.makedirs(out, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # blender -> game


def arr(m):
    return np.array([list(r) for r in m])


for f in files:
    name = os.path.basename(f).split('.')[0]
    dst = os.path.join(out, name + '.npz')
    if os.path.exists(dst):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=f.endswith('.max.fbx'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bones = [b.name for b in arm.data.bones]
    par = [bones.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    if f.endswith('.max.fbx'):
        sc = bpy.context.scene
        act = arm.animation_data.action if arm.animation_data else None
        a, b = (int(act.frame_range[0]), int(act.frame_range[1])) if act else (sc.frame_start, sc.frame_end)
        b = min(b, a + 300)
        R, P = [], []
        for fr in range(a, b + 1):
            sc.frame_set(fr)
            W = arr(arm.matrix_world)
            ms = [W @ arr(arm.pose.bones[n].matrix) for n in bones]
            R.append([C @ (m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)) for m in ms])
            P.append([C @ m[:3, 3] for m in ms])
        np.savez(dst, bones=bones, par=par, R=np.array(R, 'f4'), P=np.array(P, 'f4'), fps=sc.render.fps)
        print('dumped', name, len(R))
        continue
    W = arr(arm.matrix_world)
    ms = [W @ arr(b.matrix_local) for b in arm.data.bones]
    R = np.array([C @ (m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)) for m in ms])
    P = np.array([C @ m[:3, 3] for m in ms])
    V, N, UV, T, M, WI, WW, mats = [], [], [], [], [], [], [], []
    base = 0
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        me = o.data
        me.calc_loop_triangles()
        OW = arr(o.matrix_world)
        gmap = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
        co = np.array([v.co[:] for v in me.vertices])
        co = (co @ OW[:3, :3].T + OW[:3, 3]) @ C.T
        wi = np.zeros((len(co), 4), int); ww = np.zeros((len(co), 4))
        for v in me.vertices:
            gs = sorted(((g.weight, gmap[g.group]) for g in v.groups if gmap[g.group] >= 0 and g.weight > 0), reverse=True)[:4]
            for k, (w, i) in enumerate(gs):
                wi[v.index, k] = i; ww[v.index, k] = w
        uv = me.uv_layers[0].data
        cn = me.corner_normals
        key = {}
        mb = len(mats); mats += [m.name if m else '' for m in me.materials] or ['']
        for t in me.loop_triangles:
            tri = []
            for li in t.loops:
                vi = me.loops[li].vertex_index
                u = tuple(uv[li].uv); n = tuple(cn[li].vector)
                k = (vi, round(u[0], 5), round(u[1], 5), tuple(round(x, 2) for x in n))
                if k not in key:
                    key[k] = len(V)
                    V.append(co[vi]); UV.append(u); N.append(C @ (OW[:3, :3] @ np.array(n))); WI.append(wi[vi]); WW.append(ww[vi])
                tri.append(key[k])
            T.append(tri); M.append(mb + t.material_index)
    N = np.array(N); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    np.savez(dst, bones=bones, par=par, R=R, P=P, V=np.array(V), N=N, UV=np.array(UV), T=np.array(T), M=np.array(M),
             WI=np.array(WI), WW=np.array(WW), mats=mats)
    print('dumped', name, len(V), len(T), mats)
