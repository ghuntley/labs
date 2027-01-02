# Simplifies CC0 Poly Haven furniture and fittings in Blender, keeping every material.
#   blender -b --python rooms_props.py -- <models dir> <work out dir> [pack]
import bpy, bmesh, sys, os, json, math, re
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[:2]
os.makedirs(out, exist_ok=True)
SPEC = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rooms_props.json')))

def image(mat):
    if not mat or not mat.node_tree: return None
    for n in mat.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            st = [l.from_node for l in n.inputs['Base Color'].links]
            while st:
                k = st.pop()
                if k.type == 'TEX_IMAGE' and k.image: return bpy.path.abspath(k.image.filepath)
                st += [l.from_node for i in k.inputs for l in i.links]
    return None

for pack, spec in SPEC.items():
    if len(args) > 2 and pack != args[2]: continue
    meta = {}
    for name, (asset, budget, cell, *opt) in spec.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=f'{src}/{asset}/{asset}.gltf')
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        if 'largest' in opt and len(objs) > 1: objs = sorted(objs, key=lambda o: -o.dimensions.z)[:1]
        for o in objs:
            o.data = o.data.copy(); mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world.identity()
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        mats = list(o.data.materials); imgs = [None if m and re.search('glass|flame|bulb', m.name, re.I) else image(m) for m in mats]
        slots = []
        for i in imgs:
            if i and i not in slots: slots.append(i)
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not imgs[f.material_index]], context='FACES')
        bmesh.ops.triangulate(bm, faces=bm.faces)
        plant = 'plant' in name
        if not plant: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(o.data); bm.free()
        n = len(o.data.polygons)
        if n > budget:
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = budget / n; md.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier='d')
        me = o.data
        try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        except Exception: pass
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(50)); me.calc_loop_triangles()
        uvl = me.uv_layers.active.data; cn = me.corner_normals
        key = {}; P, N, UV, S, I = [], [], [], [], []
        for t in me.loop_triangles:
            sl = slots.index(imgs[t.material_index])
            u0 = [uvl[li].uv for li in t.loops]
            ox, oy = math.floor(sum(u.x for u in u0) / 3), math.floor(sum(u.y for u in u0) / 3)
            for li in t.loops:
                vi = me.loops[li].vertex_index; uv = uvl[li].uv; nn = cn[li].vector; u, v = uv.x - ox, uv.y - oy
                k = (vi, sl, round(u, 3), round(v, 3), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1))
                if k not in key:
                    key[k] = len(P); c = me.vertices[vi].co
                    P.append((c.x, c.z, -c.y)); N.append((nn.x, nn.z, -nn.y)); UV.append((u, v)); S.append(sl)
                I.append(key[k])
        P = np.array(P, np.float32) * next((float(q[6:]) for q in opt if q.startswith('scale=')), 1.0); lo, hi = P.min(0), P.max(0)
        P -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
        np.savez(f'{out}/{name}.npz', p=P, n=np.array(N, np.float32), uv=np.array(UV, np.float32), s=np.array(S, np.int32), i=np.array(I, np.uint32))
        names = [next(m.name for m, i in zip(mats, imgs) if i == s) for s in slots]
        meta[name] = dict(asset=asset, imgs=slots, mats=names, cell=cell, size=[round(float(v), 3) for v in hi - lo], use=np.bincount(S, minlength=len(slots)).tolist())
        print('PROP', name, len(I) // 3, meta[name]['size'], names, [m.name for m, i in zip(mats, imgs) if not i], flush=True)
    json.dump(meta, open(f'{out}/{pack}.json', 'w'))
