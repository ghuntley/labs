# Poly Haven models (CC0), reduced in Blender and moved into the shared atlases made by fetch_scans.py.
import os, json, bpy, bmesh
from mathutils import Vector
from kit import M, Model

CACHE = os.environ.get('JUMPER_SRC', '/tmp/jumper-src')
HERE = os.path.dirname(os.path.abspath(__file__))
SCANS = json.load(open(os.path.join(HERE, 'scans.json')))


def build_scan(name):
    a, tris, _ = SCANS[name]
    layout = json.load(open(f'{CACHE}/mod/layout.json'))
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for mt in list(bpy.data.materials): bpy.data.materials.remove(mt)
    bpy.ops.import_scene.gltf(filepath=f'{CACHE}/mod/{a}/{a}.gltf')
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs)
    parts = []
    for o in obs:
        me = o.data.copy(); me.transform(o.matrix_world)
        tmp = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(tmp)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
        if total > tris:
            d = tmp.modifiers.new('d', 'DECIMATE'); d.ratio = tris / total
        dg = bpy.context.evaluated_depsgraph_get()
        bm = bmesh.new(); bm.from_object(tmp, dg)
        names = [s.material.name if s.material else '' for s in tmp.material_slots] or ['']
        parts.append((bm, names))
        bpy.data.objects.remove(tmp); bpy.data.meshes.remove(me)
    vs = [v.co for bm, _ in parts for v in bm.verts]
    lo = Vector([min(v[i] for v in vs) for i in range(3)]); hi = Vector([max(v[i] for v in vs) for i in range(3)])
    c = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    m = Model(name, ao=.6)
    for bm, names in parts:
        bmesh.ops.translate(bm, verts=bm.verts, vec=-c)
        for i, n in enumerate(names):
            key = f'{a}/{n}'
            if key not in layout: key = next(k for k in layout if k.startswith(a + '/'))
            atlas, u0, v0, s = layout[key]
            sub = bm.copy()
            bmesh.ops.delete(sub, geom=[f for f in sub.faces if f.material_index != i], context='FACES')
            if not sub.faces: sub.free(); continue
            uv = sub.loops.layers.uv.active
            if uv is None: uv = sub.loops.layers.uv.new('uv')
            for f in sub.faces:
                for l in f.loops:
                    u, v = l[uv].uv
                    l[uv].uv = (u0 + min(1, max(0, u)) * s, v0 + min(1, max(0, v)) * s)
            for cl in list(sub.loops.layers.float_color.values()): sub.loops.layers.float_color.remove(cl)
            m.add(sub, M(atlas), True, sharp=60, keep=True)
        bm.free()
    m.export()
