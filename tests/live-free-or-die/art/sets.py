# blender -b --python sets.py -- <outdir> [scale] [names...]
# Builds the interiors in Blender and renders each as a 120 x 68 degree plate for the game.
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import reset, world, light, mat, pbr, prop, render, link, CACHE

R = random.Random(1)


class Kit:
    """Collects boxes and cylinders per material so that a busy room stays a handful of objects."""
    def __init__(s): s.b = {}
    def bm(s, m, bev):
        k = (m.name, bev)
        if k not in s.b: s.b[k] = (bmesh.new(), m)
        return s.b[k][0]
    def M(s, c, size, rot): return Matrix.Translation(c) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1))
    def box(s, m, c, size, rot=(0, 0, 0), bev=0.012):
        bmesh.ops.create_cube(s.bm(m, bev), size=1, matrix=s.M(c, size, rot))
    def cyl(s, m, c, r, h, rot=(0, 0, 0), n=24, r2=None, bev=0.0):
        g = bmesh.ops.create_cone(s.bm(m, bev), cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h, matrix=s.M(c, (1, 1, 1), rot))
        for v in g['verts']:
            for f in v.link_faces:
                if len(f.verts) == 4: f.smooth = True
    def rod(s, m, a, b, r, n=10):
        a, b = Vector(a), Vector(b); q = (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        g = bmesh.ops.create_cone(s.bm(m, 0), cap_ends=True, segments=n, radius1=r, radius2=r, depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ q)
        for v in g['verts']:
            for f in v.link_faces:
                if len(f.verts) == 4: f.smooth = True
    def ball(s, m, c, r, sc=(1, 1, 1), n=24):
        g = bmesh.ops.create_uvsphere(s.bm(m, 0), u_segments=n, v_segments=n // 2, radius=r, matrix=s.M(c, sc, (0, 0, 0)))
        for v in g['verts']:
            for f in v.link_faces: f.smooth = True
    def ring(s, m, c, rad, r, rot=(0, 0, 0), n=48, k=8, a0=0, a1=360):
        bm = s.bm(m, 0); M = s.M(c, (1, 1, 1), rot); rows = []
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n); row = []
            for j in range(k):
                b = 2 * math.pi * j / k; d = rad + r * math.cos(b); row.append(bm.verts.new(M @ Vector((d * math.cos(a), d * math.sin(a), r * math.sin(b)))))
            rows.append(row)
        for i in range(n):
            for j in range(k):
                f = bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][(j + 1) % k], rows[i][(j + 1) % k])); f.smooth = True
    def done(s):
        for (n, bev), (bm, m) in s.b.items():
            me = bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); me.materials.append(m); o = link(bpy.data.objects.new(n, me))
            if bev: md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = 2; md.limit_method = 'ANGLE'
        s.b = {}


K = Kit()
def glow(col, k=5): return mat('glow', (0, 0, 0), emit=col, k=k)
def metal(col=(0.5, 0.5, 0.52), rough=0.35): return mat('metal', col, rough, 1.0, bump=0.05, scale=40)
def paint(col, rough=0.45, m=0.0):
    """Painted surface with smudged roughness and patches of grime."""
    x = mat('paint', col, rough, m, bump=0.04, scale=60, var=0.08); nt = x.node_tree; b = nt.nodes['Principled BSDF']
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 6; n.inputs['Detail'].default_value = 10
    r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .35; r.inputs[2].default_value = .65; r.inputs[3].default_value = max(.05, rough - .15); r.inputs[4].default_value = min(1, rough + .2)
    nt.links.new(n.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Roughness'])
    g = nt.nodes.new('ShaderNodeMapRange'); g.inputs[1].default_value = .3; g.inputs[2].default_value = .5; nt.links.new(n.outputs[0], g.inputs[0])
    src = b.inputs['Base Color'].links[0].from_socket; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (col[0] * .6, col[1] * .55, col[2] * .5, 1)
    nt.links.new(g.outputs[0], mx.inputs[0]); nt.links.new(src, mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    return x
def P(src, scale=2.0, **k): return pbr(src, scale, **k)
def met(src, scale=2.0, m=0.6, **k):
    x = pbr(src, scale, **k); x.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = m; return x


def image(path, k=2.0, alpha=False):
    m = bpy.data.materials.new('img'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True)
    e.inputs[1].default_value = k; nt.links.new(t.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0]); return m


def quad(m, c, w, h, yaw=0, tilt=0):
    """An upright picture facing the camera (-y), turned by yaw degrees."""
    me = bpy.data.meshes.new('q'); me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(); [setattr(uv.data[i], 'uv', p) for i, p in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]
    me.materials.append(m); o = link(bpy.data.objects.new('q', me)); o.location = c; o.rotation_euler = (math.radians(-tilt), 0, math.radians(yaw)); return o


SCR = {}
def screen(c, w, i=0, yaw=0, tilt=0, k=2.5, h=None, frame=True):
    h = h or w * 9 / 16; key = (i, k)
    if key not in SCR: SCR[key] = image(f'{CACHE}/scr/{"wall" if i == "wall" else "s" + str(i % 6)}.png', k)
    quad(SCR[key], c, w, h, yaw, tilt)
    if frame:
        M = Euler((math.radians(-tilt), 0, math.radians(yaw))).to_matrix(); off = M @ Vector((0, 0.03, 0))
        bmesh.ops.create_cube(K.bm(FRAME[0], 0.008), size=1, matrix=Matrix.Translation(Vector(c) + off) @ M.to_4x4() @ Matrix.Diagonal((w + 0.06, 0.05, h + 0.06, 1)))
FRAME = [None]


def room(w, d, h, floor, wall, ceil=None, back=True, y0=-3):
    """Floor, ceiling and walls of a box from y0 to d, centred on x."""
    L = d - y0; cy = (d + y0) / 2
    K.box(floor, (0, cy, -0.1), (w, L, 0.2), bev=0); K.box(ceil or wall, (0, cy, h + 0.1), (w, L, 0.2), bev=0)
    for s in (-1, 1): K.box(wall, (s * (w / 2 + 0.1), cy, h / 2), (0.2, L, h), bev=0)
    K.box(wall, (0, y0 - 0.1, h / 2), (w, 0.2, h), bev=0)
    if back: K.box(wall, (0, d + 0.1, h / 2), (w, 0.2, h), bev=0)


def greeble(m, c, w, h, n, depth=0.08, axis='y', mats=None):
    for _ in range(n):
        a, b = R.uniform(-w / 2, w / 2), R.uniform(-h / 2, h / 2); sw, sh, sd = R.uniform(.05, .5), R.uniform(.04, .3), R.uniform(.3, 1) * depth
        mm = R.choice(mats) if mats else m
        if axis == 'y': K.box(mm, (c[0] + a, c[1], c[2] + b), (sw, sd * 2, sh), bev=0.005)
        else: K.box(mm, (c[0], c[1] + a, c[2] + b), (sd * 2, sw, sh), bev=0.005)


def chair(c, yaw=0, m=None, f=None):
    x, y, z = c; a = math.radians(yaw); bx, by = -math.sin(a), math.cos(a)
    m = m or LEATHER[0]; f = f or FRAME[0]
    K.cyl(f, (x, y, z + 0.22), 0.03, 0.44, n=8); K.cyl(f, (x, y, z + 0.03), 0.28, 0.04, n=5)
    K.box(m, (x, y, z + 0.47), (0.5, 0.5, 0.1), (0, 0, yaw), 0.03); K.box(m, (x + bx * 0.25, y + by * 0.25, z + 0.85), (0.48, 0.09, 0.7), (-8, 0, yaw), 0.03)
LEATHER = [None]


def console(c, yaw, body, i=0, w=1.8, n=2, lit=None):
    x, y, z = c; a = math.radians(yaw); M = Matrix.Rotation(a, 3, 'Z')
    at = lambda u, v, h: Vector(c) + M @ Vector((u, v, h))
    K.box(body, at(0, 0, 0.38), (w, 0.7, 0.76), (0, 0, yaw), 0.02); K.box(FRAME[0], at(0, -0.05, 0.78), (w + 0.05, 0.85, 0.05), (0, 0, yaw))
    K.box(FRAME[0], at(0, -0.15, 0.82), (0.5, 0.18, 0.02), (0, 0, yaw), 0.005)
    if lit: K.box(lit, at(0, -0.36, 0.7), (w * 0.9, 0.02, 0.03), (0, 0, yaw), 0)
    for j in range(n):
        u = (j - (n - 1) / 2) * (w / n); K.box(FRAME[0], at(u, 0.25, 0.95), (0.05, 0.05, 0.3), (0, 0, yaw), 0)
        screen(at(u, 0.2, 1.2), min(0.8, w / n - 0.08), i + j, yaw, 8)


def stars(k=1.0, col=(0.6, 0.7, 1.0)):
    nt = bpy.context.scene.world.node_tree; bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord'); v = nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 260
    nt.links.new(tc.outputs['Generated'], v.inputs['Vector']); r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0.09; r.inputs[2].default_value = 0.0; r.inputs[4].default_value = 3 * k
    nt.links.new(v.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], bg.inputs[1]); bg.inputs[0].default_value = (*col, 1)


def planet(c, r, src, k=1.0, tint=None, spin=0):
    """A lit globe seen through a window."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r, location=c, rotation=(0.3, 0.2, spin)); o = bpy.context.object
    for p in o.data.polygons: p.use_smooth = True
    m = bpy.data.materials.new('pl'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(src)
    g = nt.nodes.new('ShaderNodeNewGeometry'); d = nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = Vector((-0.7, -0.5, 0.5)).normalized()
    nt.links.new(g.outputs['Normal'], d.inputs[0]); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -0.1; mr.inputs[2].default_value = 0.9; mr.inputs[4].default_value = k
    nt.links.new(d.outputs['Value'], mr.inputs[0]); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(mr.outputs[0], e.inputs[1])
    col = t.outputs[0]
    if tint:
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*tint, 1); nt.links.new(col, mx.inputs[6]); col = mx.outputs[2]
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.25; mx2 = nt.nodes.new('ShaderNodeMix'); mx2.data_type = 'RGBA'; mx2.inputs[7].default_value = (0.3, 0.55, 1.0, 1)
    nt.links.new(lw.outputs['Facing'], mx2.inputs[0]); nt.links.new(col, mx2.inputs[6]); nt.links.new(mx2.outputs[2], e.inputs[0]); nt.links.new(e.outputs[0], out.inputs[0])
    o.data.materials.append(m); o.visible_diffuse = False; o.visible_shadow = False; return o


def haze(c, size, d=0.01, col=(1, 1, 1)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.scale = size
    m = bpy.data.materials.new('haze'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); v = nt.nodes.new('ShaderNodeVolumePrincipled')
    v.inputs['Density'].default_value = d; v.inputs['Color'].default_value = (*col, 1); v.inputs['Anisotropy'].default_value = 0.4; nt.links.new(v.outputs[0], out.inputs['Volume']); o.data.materials.append(m)


def glass(col=(0.9, 0.95, 1.0), rough=0.02):
    m = mat('glass', col, rough); m.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value = 1.0; return m


def holo(col, k=3, a=0.5):
    m = bpy.data.materials.new('holo'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = k; t = nt.nodes.new('ShaderNodeBsdfTransparent'); ad = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(e.outputs[0], ad.inputs[0]); nt.links.new(t.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], out.inputs[0]); return m


def holo_system(c, r, col=(0.2, 0.6, 1.0)):
    h = holo(col, 2.5); K.ball(holo((1, 0.7, 0.3), 12), c, r * 0.08)
    for i, f in enumerate((0.35, 0.55, 0.75, 1.0)):
        K.ring(h, c, r * f, r * 0.006, (12, 0, 0), 64, 4); a = i * 1.9 + 0.5
        p = Euler((math.radians(12), 0, 0)).to_matrix() @ Vector((math.cos(a) * r * f, math.sin(a) * r * f, 0)); K.ball(holo(col, 8), Vector(c) + p, r * 0.035, n=12)
    light('POINT', c, power=60 * r, col=col, size=r * 0.3)


def books(c, w, h, yaw=0, rows=5):
    """A bookcase full of spines."""
    M = Matrix.Rotation(math.radians(yaw), 3, 'Z'); at = lambda u, v, z: Vector(c) + M @ Vector((u, v, z)); wood = P('dark_wood', 1.5, val=1.3)
    K.box(wood, at(0, 0.17, h / 2), (w, 0.04, h), (0, 0, yaw)); [K.box(wood, at(s * w / 2, 0, h / 2), (0.05, 0.36, h), (0, 0, yaw)) for s in (-1, 1)]
    cols = [mat('bk', c2, 0.6, var=0.3, scale=30) for c2 in ((.3, .05, .04), (.05, .12, .25), (.08, .2, .1), (.4, .3, .15), (.15, .1, .08), (.5, .45, .35))]
    for r in range(rows + 1): K.box(wood, at(0, 0, r * h / rows + 0.02), (w, 0.36, 0.04), (0, 0, yaw))
    for r in range(rows):
        u = -w / 2 + 0.06
        while u < w / 2 - 0.1:
            t, bh = R.uniform(.03, .07), h / rows * R.uniform(.6, .85)
            if R.random() > .08: K.box(R.choice(cols), at(u + t / 2, 0.02, r * h / rows + 0.04 + bh / 2), (t * .95, 0.24, bh), (0, 0, yaw), 0)
            u += t


def clutter(names, cx, cy, z, n, sx, sy, h=None):
    for i in range(n): prop(R.choice(names), (cx + R.uniform(-sx, sx), cy + R.uniform(-sy, sy), z), R.uniform(0, 360), h=h)


# ------------------------------------------------------------------ rooms. Each returns (camera, target).
def control():
    """Mission control: tiered consoles before a wall of displays."""
    wall = P('concrete_wall_008', 3, val=0.5); floor = P('dirty_carpet', 2, tint=(0.5, 0.55, 0.7)); body = paint((0.32, 0.34, 0.38), 0.4, 0.3); blue = glow((0.3, 0.6, 1), 6)
    room(16, 11, 6, floor, wall, paint((0.05, 0.05, 0.06)))
    screen((0, 10.9, 3.4), 9, 'wall', k=3, h=3.4)
    for s in (-1, 1):
        for j in range(2): screen((s * 6.2, 10.9, 2.5 + j * 1.8), 2.8, j + (s > 0) * 2, k=2.2)
    for row, (y, z) in enumerate(((7.5, 0), (4.6, 0.4))):
        if z: K.box(floor, (0, y - 2.5, z / 2), (16, 7.4, z), bev=0)
        for i in range(-2, 3):
            x = i * 2.6; yy = y - abs(i) * 0.35; yaw = -i * 9
            console((x, yy, z), yaw, body, i + row * 2 + 3, 2.3, 3, blue); chair((x - 0.2, yy - 0.9, z), yaw + 180 + R.uniform(-25, 25))
    for x in range(-6, 7, 3):
        K.box(FRAME[0], (x, 4, 5.8), (0.3, 14, 0.4)); K.box(glow((0.7, 0.8, 1), 3), (x + 1.5, 4, 5.98), (0.12, 10, 0.03), bev=0)
    for s in (-1, 1):
        for j in range(4): K.box(body, (s * 7.8, 1 + j * 2.4, 1.2), (0.4, 2.0, 2.4)); greeble(FRAME[0], (s * 7.6, 1 + j * 2.4, 1.2), 1.6, 2, 14, 0.05, 'x', [FRAME[0], body, blue])
    light('AREA', (0, 4, 5.5), (0, 4, 0), 500, (0.7, 0.8, 1), 8); light('AREA', (0, 9.5, 3), (0, 0, 1), 300, (0.3, 0.55, 1), 6)
    return (1.2, 0.6, 2.5), (0, 10, 2.3)


def warroom():
    """A situation room under the Pentagon."""
    wall = P('dark_paneled_wood', 2.5, val=0.7); floor = P('dirty_carpet', 2, tint=(0.35, 0.4, 0.6)); wood = P('walnut_veneer', 1.5, rough=0.25, val=0.6)
    room(11, 9, 3.6, floor, wall, paint((0.08, 0.08, 0.09)))
    screen((0, 8.95, 2.0), 4.6, 1, k=2.4); screen((-4.0, 8.95, 2.0), 2.4, 3, k=2.2); screen((4.0, 8.95, 2.0), 2.4, 4, k=2.2)
    for s in (-1, 1):
        for j in range(3): screen((s * 5.45, 2 + j * 2.4, 1.9), 1.8, j + 2 + (s > 0), -s * 90, k=1.8)
    K.box(wood, (0, 4.6, 0.76), (2.4, 5.6, 0.08), bev=0.03); K.box(FRAME[0], (0, 4.6, 0.36), (1.2, 4.4, 0.72))
    K.box(glow((0.2, 0.5, 1), 0.6), (0, 4.6, 0.805), (0.5, 4.2, 0.01), bev=0)
    for s in (-1, 1):
        for j in range(5):
            y = 2.4 + j * 1.1; chair((s * 1.65, y, 0), -s * 90 + R.uniform(-10, 10)); K.box(paint((0.8, 0.8, 0.75)), (s * 0.85, y, 0.81), (0.3, 0.22, 0.015), (0, 0, R.uniform(-10, 10)), 0)
            K.cyl(glass(), (s * 0.6, y + 0.25, 0.86), 0.035, 0.12, n=12)
    chair((0, 7.9, 0), 0)
    K.box(FRAME[0], (0, 4.6, 3.5), (1.6, 5.4, 0.15)); [K.box(glow((1, 0.9, 0.75), 3), (s * 0.5, 4.6, 3.42), (0.12, 5.1, 0.02), bev=0) for s in (-1, 1)]
    light('AREA', (0, 4.6, 3.3), (0, 4.6, 0), 350, (1, 0.9, 0.78), 3); light('AREA', (0, 8, 2), (0, 0, 1), 160, (0.4, 0.6, 1), 4); light('AREA', (0, 0, 3.3), (0, 4, 0), 150, (1, .9, .8), 5)
    for s in (-1, 1):  # flags
        K.rod(metal((0.8, 0.6, 0.3)), (s * 2.6, 8.4, 0), (s * 2.6, 8.4, 2.6), 0.02); K.ball(metal((0.8, 0.6, 0.3)), (s * 2.6, 8.4, 2.65), 0.06)
        K.cyl(P('velour_velvet', 0.5, tint=(0.15, 0.2, 0.6) if s < 0 else (0.6, 0.1, 0.1)), (s * 2.6, 8.4, 1.7), 0.22, 1.6, n=10, r2=0.04)
    return (0.9, -0.6, 1.9), (0, 8, 1.4)


def office():
    """A corner office high over the city."""
    floor = P('dirty_carpet', 2, tint=(0.45, 0.42, 0.4)); wood = P('dark_paneled_wood', 2.2); top = P('walnut_veneer', 1.5, rough=0.2, val=0.7); ceil = paint((0.5, 0.5, 0.5), 0.8)
    room(12, 8, 3.4, floor, wood, ceil, back=False)
    # skyline beyond the glass
    world((0.35, 0.45, 0.65), 1.2); light('SUN', (0, 0, 10), (4, -6, 5), 3, (1, 0.85, 0.7), 0.05)
    tw = [paint(c, 0.25, 0.6) for c in ((0.25, 0.3, 0.38), (0.4, 0.38, 0.36), (0.2, 0.24, 0.3))]; win = glow((1, 0.8, 0.55), 1.5)
    for i in range(90):
        x, y, w, h = R.uniform(-260, 260), R.uniform(90, 420), R.uniform(14, 34), R.uniform(60, 220); z0 = -150
        K.box(R.choice(tw), (x, y, z0 + h / 2), (w, w, h), bev=0)
        for j in range(0, int(h), 8):
            if R.random() < 0.6: K.box(win, (x + R.uniform(-w / 4, w / 4), y - w / 2 - 0.2, z0 + j), (w * R.uniform(.2, .8), 0.3, 2.2), bev=0)
    K.box(paint((0.2, 0.22, 0.25)), (0, 250, -150), (900, 500, 1), bev=0)
    for x in range(-6, 7, 2): K.box(FRAME[0], (x, 8, 1.7), (0.1, 0.15, 3.4))
    K.box(FRAME[0], (0, 8, 0.15), (12, 0.2, 0.3)); K.box(FRAME[0], (0, 8, 3.3), (12, 0.2, 0.2))
    K.box(top, (0, 4.4, 0.76), (1.8, 4.4, 0.07), bev=0.03)
    for y in (3.0, 5.8): K.box(metal(), (0, y, 0.37), (0.9, 0.1, 0.74))
    for s in (-1, 1):
        for j in range(4): chair((s * 1.3, 2.8 + j * 1.05, 0), -s * 90 + R.uniform(-12, 12)); prop('office_notepads', (s * 0.6, 2.8 + j * 1.05, 0.8), s * 90 + R.uniform(-15, 15))
    prop('classic_laptop', (0.5, 3.9, 0.8), 80); prop('classic_laptop', (-0.5, 5.0, 0.8), -100)
    for j in range(3): books((-5.75, 2.5 + j * 1.6, 0), 1.5, 2.4, 90)
    prop('potted_plant_01', (5.2, 7.3, 0), 0, h=1.8); prop('potted_plant_02', (-5.2, 7.3, 0), 0, h=1.5); prop('hanging_picture_frame_01', (5.95, 4, 1.2), -90, h=1.2)
    prop('sofa_02', (5.2, 4, 0), -90)
    K.box(FRAME[0], (0, 4.4, 2.8), (0.3, 3.6, 0.06)); K.box(glow((1, 0.92, 0.8), 8), (0, 4.4, 2.76), (0.22, 3.5, 0.02), bev=0)
    for y in (3, 5.8): K.rod(FRAME[0], (0, y, 2.8), (0, y, 3.4), 0.008)
    light('AREA', (0, 4.4, 2.7), (0, 4.4, 0), 200, (1, 0.9, 0.8), 2.5); light('AREA', (0, 7.6, 1.8), (0, 0, 1), 700, (0.8, 0.88, 1), 6); light('AREA', (0, 1, 3.2), (0, 3, 0), 250, (1, 0.92, 0.85), 5)
    for x in (-3.5, 3.5):
        for y in (2, 4, 6): K.box(glow((1, .95, .9), 4), (x, y, 3.39), (1.2, 0.6, 0.02), bev=0)
    return (1.6, 0.2, 1.7), (-0.3, 8, 1.3)


def hold():
    """The worn cargo hold of an old freighter."""
    wall = met('metal_plate_02', 2.5, 0.5, val=0.7); floor = met('metal_plate', 2, 0.6); rib = met('rusty_metal_02', 2, 0.5, val=0.8); warm = glow((1, 0.65, 0.3), 8); teal = glow((0.2, 1, 0.8), 5)
    room(10, 16, 5, floor, wall, wall)
    for y in range(0, 17, 3):
        for s in (-1, 1): K.box(rib, (s * 4.8, y, 2.2), (0.4, 0.4, 4.4)); K.box(rib, (s * 4.2, y, 4.5), (0.4, 0.4, 1.8), (0, -s * 45, 0))
        K.box(rib, (0, y, 4.85), (8, 0.4, 0.3)); K.box(warm, (0, y + 1.5, 4.97), (2.5, 0.25, 0.04), bev=0)
        light('AREA', (0, y + 1.5, 4.8), (0, y + 1.5, 0), 260, (1, 0.72, 0.45), 2.5)
    for s in (-1, 1):
        for j, r in enumerate((0.12, 0.08, 0.16)): K.rod(metal((0.45, 0.4, 0.35)) if j != 1 else paint((0.5, 0.3, 0.05)), (s * (4.5 - j * 0.05), -3, 3.2 + j * 0.35), (s * (4.5 - j * 0.05), 16, 3.2 + j * 0.35), r)
        for y in range(1, 16, 3): greeble(wall, (s * 5, y + 0.5, 1.6), 2.2, 2.2, 16, 0.12, 'x', [wall, rib, FRAME[0]])
    # airlock
    K.box(rib, (0, 15.9, 2), (4.4, 0.3, 4)); K.box(met('green_metal_rust', 2, 0.4), (0, 15.75, 1.8), (3.4, 0.2, 3.4)); K.box(teal, (0, 15.6, 3.75), (3, 0.05, 0.08), bev=0)
    for s in (-1, 1): K.box(teal, (s * 1.9, 15.7, 1.8), (0.06, 0.05, 3), bev=0)
    light('POINT', (0, 14.5, 2.5), power=200, col=(0.3, 1, 0.8), size=1)
    cr = ['old_military_crate', 'wooden_crate_02', 'wooden_crate_01', 'industrial_pastic_container']
    for s in (-1, 1):
        for y in (3, 5.5, 8, 10.5, 13):
            if R.random() < 0.5:
                for k in range(R.randint(1, 3)): prop(R.choice(cr), (s * 3.7 + R.uniform(-.1, .1), y, k * 0.62), R.uniform(-10, 10) + 90, h=0.62)
            else:
                for k in range(3): prop(R.choice(['Barrel_01', 'barrel_03']), (s * (3.4 + (k % 2) * 0.7), y + k * 0.5, 0), R.uniform(0, 360), h=1.0)
    # a table of sample cups
    K.box(metal((0.4, 0.4, 0.42)), (0.6, 5.5, 0.9), (1.4, 3.2, 0.06)); [K.box(FRAME[0], (0.6 + a, 5.5 + b, 0.45), (0.06, 0.06, 0.9)) for a in (-.6, .6) for b in (-1.5, 1.5)]
    cup = paint((0.85, 0.85, 0.8), 0.6)
    for i in range(8):
        for j in range(18): K.cyl(cup, (0.1 + i * 0.14, 4.3 + j * 0.14, 0.97), 0.03, 0.08, n=10, r2=0.045)
    prop('hand_truck', (-2.4, 6.5, 0), 30); prop('tool_cart', (2.6, 9, 0), -60); prop('cardboard_box_01', (-1.2, 4.2, 0), 20); prop('cardboard_box_01', (-1.5, 4.8, 0), 50)
    haze((0, 7, 2.5), (10, 18, 5), 0.012)
    return (-0.8, 0.5, 1.8), (0.3, 14, 1.7)


def bar():
    """Kolu's bar on Glalkod."""
    wall = met('green_metal_rust', 2.5, 0.4, val=0.5); floor = P('concrete_floor_worn_001', 3, rough=0.25, val=0.6); top = met('metal_plate_02', 1.5, 0.8, rough=0.25)
    mag, cyan, amb = glow((1, 0.15, 0.6), 10), glow((0.1, 0.8, 1), 10), glow((1, 0.55, 0.15), 6)
    room(12, 9, 4, floor, wall, paint((0.04, 0.04, 0.05)))
    K.box(wall, (0, 6.5, 0.55), (8, 0.7, 1.1)); K.box(top, (0, 6.4, 1.13), (8.3, 1.0, 0.08), bev=0.03); K.box(cyan, (0, 6.13, 1.02), (8, 0.03, 0.04), bev=0); K.box(mag, (0, 6.13, 0.08), (8, 0.03, 0.04), bev=0)
    for x in range(-4, 5): K.box(top, (x, 6.14, 0.55), (0.05, 0.05, 1.0), bev=0)
    cols = [(1, .5, .1), (.2, 1, .5), (.7, .2, 1), (.1, .6, 1), (1, .2, .2)]
    G = [mat('liq', c, 0.1, emit=c, k=2.5) for c in cols]
    for j in range(4):
        z = 1.3 + j * 0.5; K.box(top, (0, 8.8, z), (7, 0.4, 0.04)); K.box(amb, (0, 8.98, z + 0.25), (7, 0.02, 0.4), bev=0) if j == -1 else K.box(amb, (0, 8.62, z - 0.03), (7, 0.02, 0.02), bev=0)
        x = -3.3
        while x < 3.3:
            r, h = R.uniform(.04, .09), R.uniform(.15, .35); g = R.choice(G)
            if R.random() < .3: K.ball(g, (x, 8.8, z + r + .02), r * 1.2, n=12)
            else: K.cyl(g, (x, 8.8, z + h / 2 + .02), r, h, n=12); K.cyl(g, (x, 8.8, z + h + .06), r * .35, .1, n=8)
            x += r * 2 + R.uniform(.04, .2)
    for i in range(6): prop('bar_chair_round_01', (-3 + i * 1.2, 5.5 + R.uniform(-.1, .2), 0), R.uniform(0, 360), h=0.8)
    for i in range(8): K.cyl(R.choice(G), (R.uniform(-3.5, 3.5), 6.3, 1.23), 0.04, 0.12, n=10)
    # neon signs
    K.ring(mag, (-4.8, 8.95, 2.6), 0.6, 0.03, (90, 0, 0)); K.ring(cyan, (-4.8, 8.95, 2.6), 0.35, 0.03, (90, 0, 0)); K.rod(mag, (-5.6, 8.93, 2.3), (-4.0, 8.93, 2.9), 0.03)
    for i in range(5): K.rod(cyan if i % 2 else mag, (4.2 + i * 0.3, 8.95, 1.8), (4.2 + i * 0.3, 8.95, 2.4 + R.random()), 0.03)
    screen((0, 8.9, 3.6), 1.4, 5, k=3)
    for s in (-1, 1):
        for j in range(2):
            x, y = s * 4.6, 2.5 + j * 3; K.cyl(top, (x, y, 0.8), 0.6, 0.06); K.cyl(FRAME[0], (x, y, 0.4), 0.08, 0.8); K.ring(mag if j else cyan, (x, y, 0.78), 0.6, 0.015)
            K.ball(amb, (x, y, 0.92), 0.08); K.cyl(P('leather_red_02', 1), (x + s * 0.9, y, 0.25), 0.5, 0.5); K.box(P('leather_red_02', 1), (s * 5.85, y, 0.8), (0.3, 2.2, 1.6), bev=0.05)
            K.rod(FRAME[0], (x, y, 4), (x, y, 2.6), 0.01); K.ball(glow((1, .4, .7) if j else (.3, .8, 1), 6), (x, y, 2.5), 0.15)
        for j in range(3): K.rod(top, (s * 5.9, -3, 3 + j * 0.25), (s * 5.9, 9, 3 + j * 0.25), 0.08)
    for y in (2, 4, 6, 8): K.box(FRAME[0], (0, y, 3.85), (12, 0.3, 0.3))
    light('POINT', (0, 7.8, 2.5), power=250, col=(1, .6, .3), size=2); light('POINT', (-4.5, 8, 2.6), power=200, col=(1, .2, .6), size=.6); light('POINT', (4.8, 8, 2.4), power=200, col=(.1, .8, 1), size=.6)
    light('AREA', (0, 3, 3.7), (0, 3, 0), 150, (.6, .4, 1), 5)
    haze((0, 3, 2), (12, 12, 4), 0.02)
    return (0.8, 0.8, 1.6), (-0.2, 9, 1.6)


def lounge():
    """Gorku's dining room, open to the stars."""
    floor = P('marble_tiles', 3, rough=0.12, val=0.5); gold = metal((0.9, 0.65, 0.3), 0.25); white = paint((0.45, 0.43, 0.4), 0.3); dark = P('marble_01', 2, rough=0.15, tint=(0.25, 0.25, 0.3))
    stars(1.5); planet((30, 120, 12), 45, f'{CACHE}/scr/giant.jpg', 1.6, (1.0, 0.8, 0.75), 1.0)
    K.cyl(floor, (0, 5, -0.1), 9, 0.2, n=64); K.cyl(white, (0, 5, 4.6), 9, 0.3, n=64); K.ring(glow((1, 0.8, 0.55), 6), (0, 5, 4.43), 5, 0.05, n=64); K.ring(gold, (0, 5, 0.01), 4, 0.03, n=64)
    for i in range(-6, 7):
        a = math.radians(i * 18); x, y = math.sin(a) * 8.8, 5 + math.cos(a) * 8.8
        K.cyl(gold, (x, y, 2.2), 0.09, 4.5, n=12); K.cyl(white, (x, y, 0.2), 0.3, 0.4, n=16)
        if i % 3 == 0: prop(R.choice(['pachira_aquatica_01', 'calathea_orbifolia_01', 'potted_plant_02']), (math.sin(a + .15) * 8, 5 + math.cos(a + .15) * 8, 0), R.uniform(0, 360), h=R.uniform(1.2, 2.4))
    K.ring(gold, (0, 5, 4.3), 8.8, 0.12, n=64); K.ring(white, (0, 5, 0.3), 8.8, 0.1, n=64)
    K.cyl(dark, (0, 6, 0.78), 1.7, 0.08, n=48); K.ring(gold, (0, 6, 0.78), 1.7, 0.04); K.cyl(gold, (0, 6, 0.38), 0.5, 0.76, r2=0.25)
    for i in range(7):
        a = i / 7 * 6.283 + 0.3; x, y = math.cos(a) * 2.2, 6 + math.sin(a) * 2.2
        if y < 4.5 and abs(x) < 1.5: continue
        prop('dining_chair_02', (x, y, 0), math.degrees(a) - 90, h=1.1)
        px, py = math.cos(a) * 1.3, 6 + math.sin(a) * 1.3; K.cyl(white, (px, py, 0.83), 0.16, 0.02); K.cyl(gold, (px + .2, py + .15, 0.9), 0.04, 0.16, n=10, r2=0.06)
    K.ball(holo((0.3, 0.8, 1), 6), (0, 6, 1.4), 0.18); K.ring(holo((0.3, 0.8, 1), 4), (0, 6, 1.4), 0.32, 0.01, (60, 20, 0)); prop('brass_vase_01', (0, 6, 0.82), 0, h=0.35)
    for i in range(5): K.ring(glow((1, .85, .6), 5), (0, 6, 3.2 + i * 0.22), 1.4 - i * 0.25, 0.025)
    light('POINT', (0, 6, 3.3), power=500, col=(1, .82, .6), size=1); light('AREA', (0, 12, 2.5), (0, 4, 1), 400, (.6, .7, 1), 8)
    for s in (-1, 1): prop('mid_century_lounge_chair', (s * 5.2, 6.5, 0), -s * 70); K.cyl(gold, (s * 5.8, 8, 0.6), 0.25, 1.2); prop('marble_bust_01' if s < 0 else 'horse_statue_01', (s * 5.8, 8, 1.2), -s * 40, h=0.6)
    return (0.5, 1.2, 1.7), (0, 10, 1.6)


def bridge():
    """The galley-bridge of Monkey Business."""
    wall = met('metal_plate_02', 2, 0.4, tint=(0.9, 0.8, 0.65)); floor = met('metal_plate', 1.5, 0.6, val=0.7); body = paint((0.35, 0.3, 0.25), 0.5, 0.3); amb = glow((1, 0.6, 0.25), 6)
    stars(1.5); planet((-40, 150, -62), 80, f'{CACHE}/scr/earth.jpg', 1.8, None, 2.0)
    room(9, 7, 3.2, floor, wall, wall, back=False)
    K.box(wall, (0, 7, 0.5), (9, 0.3, 1.0)); K.box(wall, (0, 7, 3.0), (9, 0.3, 0.5))
    for x in (-4.2, -1.5, 1.5, 4.2): K.box(body, (x, 7, 1.9), (0.25, 0.4, 2.2), (-10, 0, 0))
    for i, x in enumerate((-2.8, 0, 2.8)): console((x, 6.2, 0), -x * 5, body, i + 1, 2.4, 3, amb)
    chair((-1.4, 4.6, 0), 190); chair((1.4, 4.6, 0), 170)
    K.cyl(body, (0, 3.2, 0.45), 0.7, 0.9, r2=0.9); K.cyl(glow((0.2, 0.6, 1), 0.5), (0, 3.2, 0.91), 0.8, 0.02); holo_system((0, 3.2, 1.5), 0.8)
    for s in (-1, 1):
        for j in range(3):
            y = 1 + j * 2; K.box(body, (s * 4.4, y, 1.6), (0.25, 0.3, 3.2)); greeble(body, (s * 4.5, y + 1, 1.6), 1.5, 2.4, 26, 0.1, 'x', [body, FRAME[0], wall, body, FRAME[0]]); [K.box(amb, (s * 4.4, y + 0.5 + k * 0.2, 2.6), (0.05, 0.1, 0.05), bev=0) for k in range(5)]
        K.rod(metal(), (s * 3.8, -3, 3.0), (s * 3.8, 7, 3.0), 0.1); K.rod(paint((0.6, 0.3, 0.05)), (s * 3.5, -3, 3.05), (s * 3.5, 7, 3.05), 0.06)
    for y in (0, 2, 4, 6): K.box(body, (0, y, 3.1), (9, 0.25, 0.2)); K.box(glow((1, .85, .7), 4), (0, y + 1, 3.18), (3, 0.15, 0.03), bev=0)
    prop('korean_fire_extinguisher_01', (4.2, 2.5, 0.8), -90); prop('plastic_crate_01', (-3.6, 3.6, 0), 10); prop('plastic_crate_01', (-3.6, 3.6, 0.3), 25)
    light('AREA', (0, 3, 3.0), (0, 3, 0), 160, (1, .85, .7), 4); light('AREA', (0, 6.6, 2), (0, 0, 1), 150, (.5, .7, 1), 5)
    return (0.4, 0.0, 1.75), (0, 8, 1.5)


def lair():
    """A command centre carved into an old copper mine."""
    rock = P('rock_face_03', 5, val=0.6, tint=(0.85, 0.85, 0.9), sat=0.5); floor = P('smooth_concrete_floor', 4, rough=0.3, val=0.6); steel = metal((0.3, 0.3, 0.32), 0.4); body = paint((0.2, 0.22, 0.25), 0.4, 0.4)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1, location=(0, 8, 2)); o = bpy.context.object; o.scale = (16, 18, 11)
    t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = 0.25; t.noise_depth = 4; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = 0.18; d.texture_coords = 'LOCAL'
    o.data.materials.append(rock); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
    K.box(floor, (0, 8, -0.1), (40, 44, 0.2), bev=0)
    K.box(steel, (0, 19, 5), (17, 0.6, 7.4)); screen((0, 18.65, 5), 16, 'wall', k=5, h=6, frame=False)
    for x in (-6, 0, 6): K.box(steel, (x, 19.2, 1), (0.5, 0.5, 2))
    for s in (-1, 1):
        for j in range(3): screen((s * 10.5, 16 - j * 0.2, 2.5 + j * 2.0), 3.2, j + (s > 0) * 3, -s * 30, k=2.2)
        K.box(steel, (s * 10.7, 16.2, 4), (0.4, 0.4, 9))
        # catwalk
        K.box(steel, (s * 11, 8, 4), (2.5, 16, 0.15)); K.rod(steel, (s * 9.8, 0, 5), (s * 9.8, 16, 5), 0.04)
        for y in range(0, 17, 2): K.rod(steel, (s * 9.8, y, 4), (s * 9.8, y, 5), 0.03); (y % 4 == 0) and K.box(steel, (s * 10, y, 2), (0.3, 0.3, 4))
        K.box(glow((1, .6, .25), 8), (s * 9.75, 8, 3.95), (0.04, 16, 0.06), bev=0)
    blue = glow((0.3, 0.6, 1), 5)
    for i in range(-3, 4):
        a = math.radians(i * 16); x, y = math.sin(a) * 8, 4 + math.cos(a) * 8; console((x, y, 0), -i * 16, body, i + 3, 2.1, 2, blue); chair((math.sin(a) * 7, 4 + math.cos(a) * 7, 0), 180 - i * 16 + R.uniform(-20, 20))
    K.cyl(body, (0, 7, 0.45), 1.3, 0.9, n=40); K.cyl(glow((0.2, 0.6, 1), 0.5), (0, 7, 0.91), 1.2, 0.02, n=40); holo_system((0, 7, 2.0), 1.5)
    for y in (2, 8, 14):
        K.box(steel, (0, y, 9), (22, 0.4, 0.4))
        for x in (-6, 0, 6): K.rod(steel, (x, y, 9), (x, y, 7.6), 0.02); K.cyl(glow((1, .75, .5), 15), (x, y, 7.55), 0.3, 0.1); light('POINT', (x, y, 7.2), power=300, col=(1, .75, .5), size=0.4)
    light('AREA', (0, 17, 5), (0, 0, 2), 1500, (0.35, 0.6, 1), 10)
    prop('old_military_crate', (-7, 5, 0), 20); prop('old_military_crate', (-7.2, 6.2, 0), 5); prop('portable_generator', (7.5, 5, 0), -30)
    haze((0, 10, 5), (30, 30, 12), 0.004)
    return (1.5, 2.5, 2.8), (0, 18, 3.6)


def cabin():
    """A farmhouse kitchen in the New Hampshire hills."""
    wall = P('wood_plank_wall', 2.5, val=1.6); floor = P('old_wood_floor', 2.5); beam = P('dark_wood', 1.5); stone = P('rustic_stone_wall', 2)
    room(8, 6, 2.8, floor, wall, wall)
    for x in range(-3, 4, 2): K.box(beam, (x * 1.0, 1.5, 2.7), (0.2, 9, 0.22))
    # hearth
    K.box(stone, (-1.8, 5.7, 1.4), (2.4, 0.7, 2.8), bev=0.03); K.box(mat('soot', (0.01, 0.01, 0.01), 0.9), (-1.8, 5.34, 0.6), (1.2, 0.05, 0.9), bev=0); K.box(beam, (-1.8, 5.25, 1.35), (2.7, 0.35, 0.14))
    fire = glow((1, 0.4, 0.08), 25)
    for i in range(14): K.ball(fire, (-1.8 + R.uniform(-.4, .4), 5.3, R.uniform(.2, .55)), R.uniform(.05, .13), (1, .5, 1.6), 10)
    for i in range(3): K.cyl(beam, (-1.8, 5.25, 0.22 + i * 0.03), 0.07, 0.8, (0, 90, i * 25 - 25), 8)
    light('POINT', (-1.8, 4.9, 0.6), power=180, col=(1, .5, .2), size=0.4)
    prop('mantel_clock_01', (-1.8, 5.2, 1.42), 0); prop('Lantern_01', (-2.8, 5.2, 1.42), 0)
    # window onto a cold evening
    win = glow((0.45, 0.6, 1.0), 2.5); K.box(win, (1.8, 5.98, 1.6), (1.6, 0.02, 1.2), bev=0)
    for dx in (-0.8, 0, 0.8): K.box(beam, (1.8 + dx, 5.95, 1.6), (0.07, 0.1, 1.3))
    for dz in (-0.6, 0, 0.6): K.box(beam, (1.8, 5.95, 1.6 + dz), (1.7, 0.1, 0.07))
    cur = P('rough_linen', 0.6, tint=(0.7, 0.25, 0.2))
    for s in (-1, 1): K.box(cur, (1.8 + s * 1.0, 5.9, 1.6), (0.35, 0.06, 1.6), bev=0.02)
    light('AREA', (1.8, 5.7, 1.6), (1.8, 0, 1), 80, (.5, .65, 1), 1.5)
    prop('WoodenTable_01', (1.0, 3.4, 0), 90, h=0.78)
    for (x, y, a) in ((0.0, 3.4, 90), (2.0, 3.3, -80), (1.0, 4.3, 5)): prop('dining_chair_02', (x, y, 0), a, h=0.95)
    prop('tea_set_01', (1.0, 3.4, 0.78), 20); prop('jug_01', (0.7, 3.6, 0.78), 0, h=0.25); prop('wooden_bowl_01', (1.3, 3.2, 0.78), 0)
    prop('Rockingchair_01', (-2.6, 3.6, 0), 50); books((3.75, 4.8, 0), 1.4, 2.0, -90); prop('drawer_cabinet', (0.2, 5.7, 0), 0, h=0.9)
    prop('hanging_picture_frame_01', (0.2, 5.97, 1.4), 0, h=0.7); prop('wooden_bucket_01', (-0.4, 5.2, 0), 0)
    for i in range(12): K.cyl(P('dark_wood', 0.5, val=1.5), (-3.5 + (i % 4) * 0.16, 5.6, 0.08 + (i // 4) * 0.15), 0.08, 0.5, (90, 0, 0), 8)
    K.rod(FRAME[0], (1.0, 3.4, 2.8), (1.0, 3.4, 2.1), 0.01); K.cyl(paint((0.15, 0.3, 0.2)), (1.0, 3.4, 2.05), 0.25, 0.18, r2=0.05); K.ball(glow((1, .8, .5), 30), (1.0, 3.4, 1.95), 0.06)
    light('POINT', (1.0, 3.4, 1.85), power=90, col=(1, .78, .55), size=0.1); light('AREA', (0, 0.5, 2.5), (0, 4, 1), 220, (1, .8, .6), 3); light('AREA', (-2, 3, 2.6), (-2, 3, 0), 80, (1, .8, .6), 2)
    K.box(P('dirty_carpet', 1, tint=(0.8, 0.4, 0.3)), (0.8, 3.4, 0.005), (3.2, 2.4, 0.01), bev=0)
    return (0.0, 0.6, 1.55), (-0.4, 6, 1.25)


def aug():
    """Cori's augmentation parlour."""
    wall = P('large_grey_tiles', 2, tint=(0.5, 0.7, 0.7), val=0.6); floor = P('anti_skid_tiles', 2, val=0.5); steel = metal((0.6, 0.62, 0.65), 0.25); grn = glow((0.2, 1, 0.6), 6)
    room(8, 7, 3.4, floor, wall, paint((0.1, 0.12, 0.12)))
    K.cyl(steel, (0, 4, 0.4), 0.3, 0.8); K.box(P('fabric_leather_02', 1, tint=(0.3, 0.4, 0.45)), (0, 4, 0.9), (0.9, 2.2, 0.16), bev=0.05); K.box(steel, (0, 4, 0.8), (1.0, 2.3, 0.06))
    K.ring(steel, (0, 4.6, 1.2), 0.9, 0.08, (90, 0, 0)); K.ring(grn, (0, 4.6, 1.2), 0.81, 0.02, (90, 0, 0))
    K.cyl(steel, (0, 4, 3.0), 0.7, 0.15); K.cyl(glow((0.8, 1, 0.95), 12), (0, 4, 2.92), 0.6, 0.02)
    for i in range(5):  # surgical arms
        a = i * 1.256; p0 = Vector((math.cos(a) * 0.9, 4 + math.sin(a) * 0.9, 3.4)); p1 = p0 + Vector((math.cos(a) * 0.4, math.sin(a) * 0.4, -0.8)); p2 = Vector((math.cos(a) * 0.5, 4 + math.sin(a) * 0.6, 1.7 + R.random() * 0.3))
        K.rod(steel, p0, p1, 0.04); K.rod(steel, p1, p2, 0.03); K.ball(FRAME[0], p1, 0.07); K.rod(steel, p2, p2 + Vector((-math.cos(a) * .15, -math.sin(a) * .15, -.3)), 0.01); K.ball(glow((1, .2, .2), 10), p2, 0.03)
    for i in range(6):  # specimen tanks
        x = -3.2 + i * 1.28; c = [(0.2, 1, 0.6), (0.2, 0.7, 1), (0.8, 0.3, 1)][i % 3]
        K.cyl(glass(c, 0.05), (x, 6.5, 1.3), 0.4, 1.8); K.cyl(glow(c, 4), (x, 6.5, 0.42), 0.36, 0.03); K.cyl(glow(c, 4), (x, 6.5, 2.18), 0.36, 0.03); K.box(glow(c, 1.5), (x, 6.97, 1.3), (0.5, 0.02, 1.7), bev=0); K.cyl(steel, (x, 6.5, 0.2), 0.48, 0.4); K.cyl(steel, (x, 6.5, 2.35), 0.48, 0.3); K.rod(steel, (x, 6.5, 2.5), (x, 6.5, 3.4), 0.08)
        K.ball(mat('spec', (0.5, 0.3, 0.3), 0.4, sss=0.5, bump=0.5), (x, 6.5, 1.3 + R.uniform(-.3, .3)), 0.16, (1, 1, 1.6))
    for s in (-1, 1):
        for j in range(2): screen((s * 3.95, 2.5 + j * 2, 1.8), 1.5, 2 if j else 5, -s * 90, k=2.5)
        K.box(steel, (s * 3.6, 3.5, 0.9), (0.7, 4, 0.05)); K.box(FRAME[0], (s * 3.6, 3.5, 0.44), (0.6, 3.8, 0.88))
    prop('chemistry_set', (-3.6, 2.5, 0.93), 90); prop('industrial_microscope', (3.6, 3, 0.93), -90); prop('medical_box', (3.6, 4.5, 0.93), -70); prop('tool_cart', (1.8, 3.2, 0), -20)
    light('SPOT', (0, 4, 2.85), (0, 4, 0), 400, (.8, 1, .95), 0.5, 80); light('AREA', (0, 5.8, 1.5), (0, 0, 1), 150, (.3, 1, .7), 5)
    haze((0, 3, 1.7), (8, 8, 3.4), 0.015)
    return (1.3, 0.6, 1.8), (-0.2, 6, 1.3)


SETS = {f.__name__: f for f in (control, warroom, office, hold, bar, lounge, bridge, lair, cabin, aug)}


def shoot(name, out, scale):
    global R
    R = random.Random(name); SCR.clear(); bl._props.clear(); K.b = {}
    s = reset(int(1600 * scale), int(906 * scale), 40 if scale >= 1 else 16, threads=int(os.environ.get('THREADS', 3)))
    s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 3; s.cycles.volume_bounces = 0; s.cycles.sample_clamp_indirect = 6; s.cycles.adaptive_threshold = 0.03
    world((0.01, 0.01, 0.012), 1.0); FRAME[0] = paint((0.03, 0.03, 0.035), 0.4, 0.5); LEATHER[0] = P('brown_leather', 0.8, val=0.35)
    loc, tgt = SETS[name](); K.done()
    c = bpy.data.cameras.new('cam'); c.type = 'PANO'; c.clip_start = 0.05; c.clip_end = 5000
    for o in (c, getattr(c, 'cycles', None)):
        if o is None: continue
        for k, v in (('panorama_type', 'EQUIRECTANGULAR'), ('longitude_min', math.radians(-60)), ('longitude_max', math.radians(60)), ('latitude_min', math.radians(-36)), ('latitude_max', math.radians(32))):
            if hasattr(o, k): setattr(o, k, v)
    o = link(bpy.data.objects.new('cam', c)); o.location = loc; d = Vector(tgt) - Vector(loc)
    o.rotation_euler = (math.pi / 2, 0, math.atan2(-d.x, d.y)); s.camera = o
    render(f'{out}/{name}.png')


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; os.makedirs(a[0], exist_ok=True); sc = float(a[1]) if len(a) > 1 else 1
    for n in a[2:] or SETS: shoot(n, a[0], sc); print('SET', n, flush=True)
