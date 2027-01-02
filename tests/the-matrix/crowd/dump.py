"""Blender: dump Rocketbox FBX bodies and motion as .npz in game space (+Y up, facing +Z, left = +X).

  blender -b --factory-startup --python dump.py -- OUTDIR MAXSECONDS file.fbx ...

Bodies keep every corner of every triangle, skin weights and the rest skeleton.
Motion keeps world rotations and positions of the body bones for each frame.
"""
import os, sys
import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
out, maxs, files = args[0], float(args[1]), args[2:]
os.makedirs(out, exist_ok=True)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)


def short(n):
    return n.split(' ', 1)[-1] if n.startswith('Bip') else n


def grab(arm, bones, rest=False):
    W = np.array(arm.matrix_world)
    M = W @ np.array([np.array(arm.data.bones[n].matrix_local if rest else arm.pose.bones[n].matrix) for n in bones])
    R = M[:, :3, :3] / np.linalg.norm(M[:, :3, :3], axis=1, keepdims=True)
    return C @ R, M[:, :3, 3] @ C.T


def body_bone(k):
    if k.endswith('Nub'):
        return False
    return k in ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'MJaw', 'LEye', 'REye') or k[:2] in ('L ', 'R ')


for f in files:
    name = os.path.basename(f).split('.')[0]
    dst = os.path.join(out, name + '.npz')
    if os.path.exists(dst):
        continue
    anim = f.endswith('.max.fbx')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f, use_anim=anim, ignore_leaf_bones=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    if anim:
        bones = [b.name for b in arm.data.bones if body_bone(short(b.name))]
        keys = [short(b) for b in bones]
        sc = bpy.context.scene
        act = arm.animation_data.action if arm.animation_data and arm.animation_data.action else bpy.data.actions[0]
        a, b = int(act.frame_range[0]), int(act.frame_range[1])
        fps = sc.render.fps / sc.render.fps_base
        total = (b - a) / fps
        b = min(b, a + int(maxs * fps))
        R, P, H = [], [], []
        helper = bpy.data.objects.get('MotionExtractionHelper')
        for fr in range(a, b + 1):
            sc.frame_set(fr)
            r, p = grab(arm, bones)
            R.append(r); P.append(p)
            H.append(np.array(helper.matrix_world.translation) @ C.T if helper else np.zeros(3))
        np.savez(dst, bones=keys, R=np.array(R, 'f4'), P=np.array(P, 'f4'), H=np.array(H, 'f4'), fps=fps, total=total)
        print('dumped', name, len(R), fps, round(total, 1), flush=True)
        continue

    bones = [b.name for b in arm.data.bones]
    keys = [short(b) for b in bones]
    par = [bones.index(arm.data.bones[b].parent.name) if arm.data.bones[b].parent else -1 for b in bones]
    R0, P0 = grab(arm, bones, True)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    o = max(meshes, key=lambda m: len(m.data.vertices))
    me = o.data
    me.calc_loop_triangles()
    nv, nt = len(me.vertices), len(me.loop_triangles)
    co = np.zeros(nv * 3, 'f4'); me.vertices.foreach_get('co', co)
    W = np.array(o.matrix_world)
    pos = (co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3]) @ C.T
    tv = np.zeros(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', tv)
    tl = np.zeros(nt * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl)
    tm = np.zeros(nt, 'i4'); me.loop_triangles.foreach_get('material_index', tm)
    nl = len(me.loops)
    uv = np.zeros(nl * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv)
    nr = np.zeros(nl * 3, 'f4'); me.corner_normals.foreach_get('vector', nr)
    nr = nr.reshape(-1, 3) @ W[:3, :3].T @ C.T
    nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    gmap = [bones.index(g.name) if g.name in bones else -1 for g in o.vertex_groups]
    wi = np.zeros((nv, 6), 'i4'); ww = np.zeros((nv, 6), 'f4')
    for v in me.vertices:
        gs = sorted(((g.weight, gmap[g.group]) for g in v.groups if g.weight > 0 and gmap[g.group] >= 0), reverse=True)[:6]
        for k, (w, i) in enumerate(gs):
            wi[v.index, k] = i; ww[v.index, k] = w
    mats = [m.name if m else '' for m in me.materials]
    np.savez(dst, bones=keys, parent=np.array(par), R=R0.astype('f4'), P=P0.astype('f4'), pos=pos.astype('f4'),
             tri=tv.reshape(-1, 3), uv=uv.reshape(-1, 2)[tl].reshape(-1, 3, 2), nrm=nr[tl].reshape(-1, 3, 3).astype('f4'),
             mat=tm, mats=mats, wi=wi, ww=ww, others=[m.name for m in meshes])
    print('dumped', name, nv, nt, mats, [m.name for m in meshes], flush=True)
