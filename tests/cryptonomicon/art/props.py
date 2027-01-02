# Simplifies Poly Haven props in Blender and packs them with one shared atlas.
# blender -b --python props.py -- <models dir> <work out dir>
import bpy, bmesh, sys, os, json, math
import numpy as np

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(out, exist_ok=True)
# name: (triangle budget, atlas cell size in 128px units, keep only first object)
SPEC = {
    'crate': (500, 2), 'mcrate': (700, 2), 'barrel': (500, 2), 'wbarrel': (700, 2), 'desk': (900, 2), 'table': (700, 2),
    'chair': (700, 2), 'armchair': (1200, 2), 'sofa': (1200, 2), 'laptop': (900, 2), 'case': (700, 2),
    'shelf': (900, 2), 'lamp': (500, 1), 'jerrycan': (500, 1), 'rock': (900, 2), 
    'bed': (900, 2), 'rtable': (700, 2), 'cabinet': (800, 2), 'bench': (600, 2),
    'buoy': (400, 1), 'tv': (500, 1), 'sack': (300, 1), 'rack': (900, 2), 'stump': (800, 2),
    'cannon': (1500, 2), 'bust': (1000, 1), 'clock': (900, 2), 'monobloc': (600, 1), 'generator': (1200, 2),
    'compressor': (1600, 2), 'fern': (1500, 2), }
meta = {}
for name, (budget, cell) in SPEC.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{src}/{name}/{name}.gltf')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if name in ('fern', 'plant', 'case', 'mcrate') and len(objs) > 1:
        objs = sorted(objs, key=lambda o: -len(o.data.polygons))[:1]
    # gather
    for o in objs:
        o.data = o.data.copy()
        mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world.identity()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    # pick the material with most faces; others share its texture slot list
    mats = list(o.data.materials)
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
    imgs = [image(m) for m in mats]
    count = np.bincount([p.material_index for p in o.data.polygons], minlength=len(mats))
    main = int(np.argmax([c if imgs[i] else -1 for i, c in enumerate(count)]))
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if imgs[f.material_index] != imgs[main]], context='FACES')
    bmesh.ops.triangulate(bm, faces=bm.faces)
    if name not in ('fern', 'plant'): bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(o.data); bm.free()
    n = len(o.data.polygons)
    if n > budget:
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = budget / n; md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles()
    try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception: pass
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(50))
    uvl = me.uv_layers.active.data; cn = me.corner_normals
    key = {}; P, N, UV, I = [], [], [], []
    for t in me.loop_triangles:
        for li in t.loops:
            vi = me.loops[li].vertex_index; uv = uvl[li].uv; nn = cn[li].vector
            k = (vi, round(uv.x, 3), round(uv.y, 3), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1))
            if k not in key:
                key[k] = len(P); c = me.vertices[vi].co
                P.append((c.x, c.z, -c.y)); N.append((nn.x, nn.z, -nn.y)); UV.append((uv.x % 1.0001, uv.y % 1.0001))
            I.append(key[k])
    P = np.array(P, np.float32); lo, hi = P.min(0), P.max(0)
    P -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    np.savez(f'{out}/{name}.npz', p=P, n=np.array(N, np.float32), uv=np.array(UV, np.float32), i=np.array(I, np.uint32))
    meta[name] = dict(img=imgs[main], cell=cell, size=[round(float(v), 3) for v in hi - lo])
    print('PROP', name, len(I) // 3, meta[name]['size'], len(set(imgs)), flush=True)
json.dump(meta, open(f'{out}/meta.json', 'w'))
