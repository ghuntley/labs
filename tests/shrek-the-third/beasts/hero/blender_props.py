"""Hard-surface costume pieces modelled in Blender, where bevel and boolean modifiers give cleaner edges than clay.
  blender -b --factory-startup -P tests/shrek-the-third/beasts/hero/blender_props.py
Writes props/<name>.npz in game space (y up, z forward) at unit size; props.py scales and places them."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'props'); os.makedirs(OUT, exist_ok=True)


def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def bevel(o, w, seg=2, ang=40):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang); return o


def boolean(o, cut, op='DIFFERENCE'):
    m = o.modifiers.new('c', 'BOOLEAN'); m.object = cut; m.operation = op; m.solver = 'EXACT'; cut.hide_render = True; cut.hide_set(True); return o


def save(name, objs, smooth=40):
    dg = bpy.context.evaluated_depsgraph_get(); V, N, F, G = [], [], [], []; off = 0
    for gi, o in enumerate(objs):
        e = o.evaluated_get(dg); me = e.to_mesh(); me.transform(o.matrix_world)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        for f in bm.faces: f.smooth = True
        for ed in bm.edges:
            if len(ed.link_faces) == 2 and ed.calc_face_angle(0) > math.radians(smooth): ed.smooth = False
        bm.to_mesh(me); bm.free(); me.update()
        key = {}
        for p in me.polygons:
            tri = []
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index; n = me.corner_normals[li].vector
                k = (vi, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if k not in key:
                    c = me.vertices[vi].co; key[k] = off; off += 1
                    V.append((c.x, c.z, -c.y)); N.append((n.x, n.z, -n.y)); G.append(gi)
                tri.append(key[k])
            F.append(tri)
        e.to_mesh_clear()
    np.savez_compressed(os.path.join(OUT, name + '.npz'), v=np.array(V, np.float32), n=np.array(N, np.float32), f=np.array(F, np.int32), g=np.array(G, np.int8))
    print(name, len(F), 'tris'); clear()


def lathe(prof, seg=32, name='l', arc=None):
    """Closed profile (r, z) revolved about Z."""
    bm = bmesh.new(); rings = []
    n = seg if arc is None else seg + 1
    for i in range(n):
        a = (2 * math.pi * i / seg) if arc is None else arc[0] + (arc[1] - arc[0]) * i / seg
        rings.append([bm.verts.new((r * math.sin(a), -r * math.cos(a), z)) for r, z in prof])
    k = len(prof)
    for i in range(seg):
        A, B = rings[i], rings[(i + 1) % n]
        for j in range(k): bm.faces.new((A[j], B[j], B[(j + 1) % k], A[(j + 1) % k]))
    if arc is not None: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj(name, bm)


def box(c, h, name='b', rot=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
    M = Matrix.Translation(c) @ (rot or Matrix.Identity(4)) @ Matrix.Diagonal((*h, 1)); bmesh.ops.transform(bm, matrix=M, verts=bm.verts); return obj(name, bm)


def ball(c, r, name='s', u=10, v=6, s=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Diagonal((*s, 1)), verts=bm.verts); return obj(name, bm)


def cyl(c, r, h, name='c', seg=16, rot=None, r2=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ (rot or Matrix.Identity(4)), verts=bm.verts); return obj(name, bm)


def prism(pts, depth, name='p', M=None):
    """Extrude a 2D outline (x, z) along y."""
    bm = bmesh.new(); a = [bm.verts.new((x, -depth / 2, z)) for x, z in pts]; b = [bm.verts.new((x, depth / 2, z)) for x, z in pts]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[i], a[j], b[j], b[i]))
    if M: bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj(name, bm)


def torus(c, R, r, name='t', seg=16, sides=6, M=None, stretch=0.0):
    bm = bmesh.new(); rings = []
    for i in range(seg):
        a = 2 * math.pi * (i + 0.5) / seg; cx, cy = math.cos(a), math.sin(a); sx = stretch if cx > 0 else -stretch
        rings.append([bm.verts.new((sx + (R + r * math.cos(b)) * cx, (R + r * math.cos(b)) * cy, r * math.sin(b))) for b in [2 * math.pi * j / sides for j in range(sides)]])
    for i in range(seg):
        for j in range(sides): bm.faces.new((rings[i][j], rings[(i + 1) % seg][j], rings[(i + 1) % seg][(j + 1) % sides], rings[i][(j + 1) % sides]))
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ (M or Matrix.Identity(4)), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj(name, bm)


def join(objs, name='j'):
    bm = bmesh.new(); dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        me = o.evaluated_get(dg).to_mesh(); me.transform(o.matrix_world); bm.from_mesh(me)
    for o in objs: bpy.data.objects.remove(o)
    return obj(name, bm)


RX = lambda d: Matrix.Rotation(math.radians(d), 4, 'X'); RY = lambda d: Matrix.Rotation(math.radians(d), 4, 'Y'); RZ = lambda d: Matrix.Rotation(math.radians(d), 4, 'Z')
clear()

# ---- crown: radius 1, band 0.4 tall, eight fleur points. Groups: metal, gems, velvet cap.
def crown(name, points=8, tall=1.0, cap=True):
    parts = [bevel(lathe([(1.0, 0), (1.08, 0), (1.12, 0.42), (1.04, 0.42)], 48), 0.015, 1)]
    parts += [torus((0, 0, 0.03), 1.08, 0.04, seg=48), torus((0, 0, 0.41), 1.12, 0.04, seg=48)]
    gems = []
    for i in range(points):
        a = 360 * i / points; R = RZ(a); big = i % 2 == 0; h = (0.75 if big else 0.5) * tall; w = 0.30 if big else 0.2
        M = R @ Matrix.Translation((0, -1.08, 0.40)) @ RX(12)
        if big:   # fleur-de-lis
            pts = [(-w * 0.5, 0), (w * 0.5, 0), (w * 0.35, h * 0.25), (w * 0.95, h * 0.42), (w * 1.0, h * 0.62), (w * 0.72, h * 0.66), (w * 0.55, h * 0.52), (w * 0.3, h * 0.5),
                   (w * 0.42, h * 0.72), (0, h), (-w * 0.42, h * 0.72), (-w * 0.3, h * 0.5), (-w * 0.55, h * 0.52), (-w * 0.72, h * 0.66), (-w * 1.0, h * 0.62), (-w * 0.95, h * 0.42), (-w * 0.35, h * 0.25)]
        else: pts = [(-w, 0), (w, 0), (w * 0.4, h * 0.5), (0, h), (-w * 0.4, h * 0.5)]
        parts.append(bevel(prism(pts, 0.07, M=M), 0.018, 1))
        parts.append(ball(M @ Vector((0, 0, h)), 0.07, u=8, v=5))
        g = ball((0, 0, 0), 0.13 if big else 0.09, u=8, v=4, s=(1, 0.5, 1.15)); g.matrix_world = R @ Matrix.Translation((0, -1.11, 0.22)); gems.append(g)
        g2 = ball((0, 0, 0), 0.07, u=6, v=4, s=(1, 0.6, 1.3)); g2.matrix_world = M @ Matrix.Translation((0, -0.04, h * 0.3)); gems.append(g2)
    out = [join(parts), join(gems)]
    if cap: out.append(ball((0, 0, 0.38), 1.03, u=24, v=10, s=(1, 1, 0.62 * tall)))
    save(name, out)

crown('crown')
crown('circlet', 10, 0.7, False)

# ---- shackle: inner radius 1, axis Z, lock toward -Y (front in game space)
body = lathe([(1.0, -0.42), (1.22, -0.42), (1.22, 0.42), (1.0, 0.42)], 24)
lug = box((0, -1.32, 0), (0.22, 0.2, 0.36)); hinge = cyl((0, 1.28, 0), 0.2, 0.9, seg=10)
s = join([bevel(body, 0.05, 1), bevel(lug, 0.05, 1), bevel(hinge, 0.04, 1), torus((0, -1.62, 0), 0.2, 0.07, seg=12, M=RY(90))] + [ball((1.22 * math.sin(a), -1.22 * math.cos(a), 0), 0.09, u=6, v=4) for a in (0.9, 1.6, 2.3, -0.9, -1.6, -2.3)])
save('shackle', [s])
save('link', [torus((0, 0, 0), 0.5, 0.19, seg=8, sides=4, stretch=0.35)], 80)

# ---- medal: radius 1, facing -Y
disc = bevel(cyl((0, 0, 0), 1.0, 0.22, seg=32, rot=RX(90)), 0.05, 2)
star = [(math.sin(i * math.pi / 5) * (0.62 if i % 2 == 0 else 0.27), math.cos(i * math.pi / 5) * (0.62 if i % 2 == 0 else 0.27)) for i in range(10)]
save('medal', [join([disc, torus((0, -0.11, 0), 0.82, 0.06, seg=32, M=RX(90)), bevel(prism(star, 0.12, M=Matrix.Translation((0, -0.14, 0))), 0.025, 1), torus((0, 0, 1.1), 0.18, 0.07, seg=12, M=RX(90))])])

# ---- mortarboard: board half width 1
save('mortarboard', [join([bevel(box((0, 0, 0), (1, 1, 0.035)), 0.02, 2), bevel(cyl((0, 0, 0.06), 0.09, 0.07, seg=12), 0.02, 1)])])

# ---- buckle: half width 1, facing -Y
fr = box((0, 0, 0), (1, 0.16, 0.8)); boolean(fr, box((0, 0, 0), (0.7, 0.5, 0.52)))
save('buckle', [join([bevel(fr, 0.07, 2), bevel(box((0.05, -0.12, 0), (0.85, 0.08, 0.09)), 0.03, 1)])])

# ---- heater shield: half width 1, facing -Y
pts = [(-1, 1.1), (1, 1.1)] + [(math.cos(t) * 1.0 if False else (1 - t ** 1.8), 0.2 - 1.5 * t) for t in [i / 8 for i in range(9)]] + [(-(1 - t ** 1.8), 0.2 - 1.5 * t) for t in [i / 8 for i in range(7, -1, -1)]]
outer = prism(pts, 0.2); inner = prism([(x * 0.78, z * 0.78) for x, z in pts], 0.3, M=Matrix.Translation((0, -0.05, 0)))
save('shield', [bevel(outer, 0.05, 1), bevel(inner, 0.04, 1)])

# ---- brooch: radius 1, facing -Y. Groups: metal, gem.
petals = [ball((0.78 * math.cos(a), 0, 0.78 * math.sin(a)), 0.24, u=8, v=5, s=(1, 0.6, 1)) for a in [i * math.pi / 4 for i in range(8)]]
save('brooch', [join(petals + [torus((0, -0.08, 0), 0.58, 0.1, seg=20, M=RX(90)), cyl((0, 0.05, 0), 0.7, 0.15, rot=RX(90))]), ball((0, -0.12, 0), 0.52, u=10, v=5, s=(1, 0.55, 1))])
