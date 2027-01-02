"""Places scanned props (propkits.py) into a kit.B builder. Runs inside Blender.

    K = Kit('kit_tech'); K.put(b, 'bag', x, y, z, yaw=0.3, h=0.7)
"""
import bpy, bmesh, json, math, os, re
from mathutils import Vector, Matrix
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scans, propkits
from kit import SURF


class Kit:
    def __init__(s, kit, color='#ffffff', **kw):
        s.kit = kit; s.S, s.items = propkits.KITS[kit]; s.cells = propkits.cells(kit); s.cache = {}
        s.mat = SURF(kit, kit, color, finish=dict(imperfect=0.3, weather=0.3, wear=0.1), **kw)

    def get(s, name):
        if name in s.cache: return s.cache[name]
        pid, _, budget, o = s.items[name]
        path = scans.model(pid); j = json.load(open(path))
        names = {m.get('name', ''): i for i, m in enumerate(j.get('materials', []))}
        before = set(bpy.data.objects); bmats = set(bpy.data.materials)
        bpy.ops.import_scene.gltf(filepath=path)
        new = [ob for ob in bpy.data.objects if ob not in before]
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
        for ob in new:
            if ob.type != 'MESH' or not propkits.keep(re.sub(r'\.\d+$', '', ob.name), o, 'node'): continue
            me = ob.data; src = me.uv_layers.active; W = ob.matrix_world
            vs = [bm.verts.new(W @ v.co) for v in me.vertices]
            rect = []
            for sl in ob.material_slots:
                mn = sl.material.name if sl.material else ''
                mi = names.get(mn, names.get(re.sub(r'\.\d+$', '', mn)))
                rect.append(s.cells.get((name, mi)))
            for p in me.polygons:
                r = rect[p.material_index] if p.material_index < len(rect) else None
                if not r: continue
                try: f = bm.faces.new([vs[i] for i in p.vertices])
                except ValueError: continue
                x, y, w, h = r; pad = 1.0
                for l, li in zip(f.loops, p.loop_indices):
                    u, v = src.data[li].uv if src else (0.5, 0.5)
                    if w <= 12: u = v = 0.5
                    u = min(1, max(0, u)); v = min(1, max(0, v))
                    l[uvl].uv = ((x + pad + u * (w - 2 * pad)) / s.S, 1 - (y + pad + (1 - v) * (h - 2 * pad)) / s.S)
        for ob in new: bpy.data.objects.remove(ob)
        for m in list(bpy.data.materials):
            if m not in bmats: bpy.data.materials.remove(m)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bmesh.ops.triangulate(bm, faces=bm.faces)
        me = bpy.data.meshes.new('scan'); bm.to_mesh(me); bm.free()
        n = len(me.polygons)
        if n > budget:
            ob = bpy.data.objects.new('scan', me); bpy.context.scene.collection.objects.link(ob)
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = budget / n; md.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); me = me2
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(o.get('sharp', 50)))
        R = Matrix.Rotation(math.radians(o.get('yaw', 0)), 3, 'Y')
        G = lambda v: R @ Vector((v.x, v.z, -v.y))
        P = [G(v.co) for v in me.vertices]
        lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)])
        c = (lo + hi) / 2; org = o.get('origin', 'base')
        off = {'base': Vector((c.x, lo.y, c.z)), 'top': Vector((c.x, hi.y, c.z)), 'back': Vector((c.x, c.y, lo.z)), 'keep': Vector()}[org]
        uv = me.uv_layers.active.data; cn = me.corner_normals
        V, U, N, F, seen = [], [], [], [], {}
        for p in me.polygons:
            f = []
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index; t = uv[li].uv; nn = cn[li].vector
                k = (vi, round(t.x, 5), round(t.y, 5), round(nn.x, 2), round(nn.y, 2), round(nn.z, 2))
                if k not in seen:
                    seen[k] = len(V); V.append(tuple(P[vi] - off)); U.append((t.x, t.y)); N.append(tuple(G(nn)))
                f.append(seen[k])
            F.append(tuple(f))
        bpy.data.meshes.remove(me)
        s.cache[name] = (V, U, N, F, tuple(hi - lo))
        return s.cache[name]

    def size(s, name): return s.get(name)[4]

    def put(s, b, name, x=0, y=0, z=0, yaw=0, sc=1, h=None, w=None, rx=0, rz=0, mat=None):
        """Stand a prop at (x, y, z). h or w scales it to that height or width."""
        V, U, N, F, d = s.get(name)
        if h: sc = h / d[1]
        if w: sc = w / d[0]
        with b.at(x, y, z, yaw, rx, rz, sc): b.add(mat or s.mat, V, F, True, U, N)
        k = sc if isinstance(sc, (int, float)) else sc[1]
        return tuple(v * k for v in d)


if __name__ == '__main__':
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for kit in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else propkits.KITS):
        K = Kit(kit)
        for n in K.items:
            V, U, N, F, d = K.get(n); print('[scan]', kit, n, len(F), ' '.join(f'{v:.2f}' for v in d))
