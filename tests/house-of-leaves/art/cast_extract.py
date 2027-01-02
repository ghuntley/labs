# blender -b --python cast_extract.py -- <fbx> <out.npz>
# Pulls a skinned mesh, its weights and rest joints out of an FBX.
import bpy, sys, json
import numpy as np

src, dst = sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src, use_anim=False)
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
conv = lambda v: (v[0], v[2], -v[1])
bones = []
if arm:
    for b in arm.data.bones:
        bones.append({'n': b.name, 'p': b.parent.name if b.parent else None,
                      'h': conv(arm.matrix_world @ b.head_local), 't': conv(arm.matrix_world @ b.tail_local)})
bi = {b['n']: i for i, b in enumerate(bones)}
P, N, UV, W, M, T, mats = [], [], [], [], [], [], []
off = 0
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    me = o.data; me.calc_loop_triangles()
    mw = np.array(o.matrix_world)
    co = np.array([v.co[:] for v in me.vertices]); co = co @ mw[:3, :3].T + mw[:3, 3]
    co = co[:, [0, 2, 1]] * [1, 1, -1]
    w = np.zeros((len(me.vertices), max(1, len(bones))), np.float32)
    gm = {g.index: bi.get(g.name) for g in o.vertex_groups}
    for v in me.vertices:
        for g in v.groups:
            k = gm.get(g.group)
            if k is not None: w[v.index, k] += g.weight
    uvl = me.uv_layers[0].data
    cn = me.corner_normals
    key = {}; base = len(mats)
    mats += [m.name if m else '' for m in me.materials] or ['']
    for t in me.loop_triangles:
        tri = []
        for l, vi in zip(t.loops, t.vertices):
            uv = uvl[l].uv; n = cn[l].vector
            k = (vi, round(uv[0], 5), round(uv[1], 5), round(n[0], 2), round(n[1], 2), round(n[2], 2), t.material_index)
            if k not in key:
                key[k] = off; off += 1
                nn = mw[:3, :3] @ np.array(n[:])
                P.append(co[vi]); N.append(conv(nn)); UV.append((uv[0], 1 - uv[1])); W.append(w[vi]); M.append(base + t.material_index)
            tri.append(key[k])
        T.append(tri)
np.savez(dst, P=np.array(P), N=np.array(N), UV=np.array(UV), W=np.array(W), M=np.array(M), T=np.array(T),
         meta=json.dumps({'bones': bones, 'mats': mats}))
