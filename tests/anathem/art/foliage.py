"""blender -b --python foliage.py -- OUTDIR
Models leaf sprays, a fir bough, grass tufts and a palm frond, and renders them
to alpha cards with Cycles."""
import bpy, bmesh, math, random, sys, os
from math import sin, cos, pi
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[sys.argv.index('--') + 1]
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 768
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 2.2; sun.data.angle = 0.3
    sun.rotation_euler = (0.5, 0.3, 0.4); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2
    cam.location = (0, 0, 5); sc.collection.objects.link(cam); sc.camera = cam
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'; nt.links.new(a.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    return m


class G:
    def __init__(s): s.bm = bmesh.new(); s.c = s.bm.loops.layers.color.new('col')
    def face(s, pts, cols):
        f = s.bm.faces.new([s.bm.verts.new(p) for p in pts]); f.smooth = True
        for l, c in zip(f.loops, cols): l[s.c] = (*c, 1)
    def leaf(s, o, d, L, W, col, curl=0.15, n=5, shape=0.7, roll=0.0):
        d = Vector(d).normalized(); side = d.cross(Vector((0, 0, 1)))
        if side.length < 1e-3: side = Vector((1, 0, 0))
        side.normalize(); up = side.cross(d)
        R = Matrix.Rotation(roll, 3, d); side = R @ side; up = R @ up
        o = Vector(o); prev = None
        for i in range(n + 1):
            t = i / n; w = W * sin(pi * min(t, 0.999) ** shape) * (1 if i < n else 0.02) + 0.002
            c = o + d * L * t - up * curl * L * t * t
            row = [c - side * w + up * w * 0.25, c, c + side * w + up * w * 0.25]
            k = 0.75 + 0.35 * t
            cc = [tuple(x * k * 0.85 for x in col), tuple(min(1, x * k * 1.25) for x in col), tuple(x * k * 0.85 for x in col)]
            if prev:
                for j in (0, 1): s.face([prev[0][j], prev[0][j + 1], row[j + 1], row[j]], [prev[1][j], prev[1][j + 1], cc[j + 1], cc[j]])
            prev = (row, cc)
    def stem(s, pts, w, col=(0.12, 0.08, 0.05)):
        for i in range(len(pts) - 1):
            a, b = Vector(pts[i]), Vector(pts[i + 1]); d = (b - a).normalized(); sd = d.cross(Vector((0, 0, 1))).normalized()
            w0 = w * (1 - i / len(pts) * 0.7); w1 = w * (1 - (i + 1) / len(pts) * 0.7)
            s.face([a - sd * w0, a + sd * w0, b + sd * w1, b - sd * w1], [col] * 4)
    def done(s, m, name):
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); me.materials.append(m)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        bpy.context.scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)


def jit(c, a=0.25):
    k = random.uniform(1 - a, 1 + a); h = random.uniform(-0.15, 0.15)
    return (max(0, c[0] * k * (1 + h)), c[1] * k, max(0, c[2] * k * (1 - h)))


def spray(name, base, L, W, count, seed, shape=0.7):
    random.seed(seed); m = reset(); g = G()
    def branch(o, ang, length, depth, w):
        pts = [Vector(o)]; a = ang
        for i in range(6):
            a += random.uniform(-0.2, 0.2); pts.append(pts[-1] + Vector((cos(a), sin(a), random.uniform(-0.15, 0.15))) * length / 6)
        g.stem(pts, w)
        for i in range(1, 7):
            for sgn in (-1, 1):
                if random.random() < count:
                    b = a + sgn * random.uniform(0.4, 1.2)
                    d = (cos(b), sin(b), random.uniform(-0.5, 0.6))
                    l = L * random.uniform(0.7, 1.25)
                    g.leaf(pts[i], d, l, l * W, jit(base), shape=shape, roll=random.uniform(-0.8, 0.8))
            if depth and i in (2, 3, 4, 5):
                branch(pts[i], a + random.choice((-1, 1)) * random.uniform(0.5, 1.0), length * 0.55, depth - 1, w * 0.6)
    for k in range(11):
        a = k / 11 * 2 * pi + random.uniform(-0.3, 0.3)
        branch((random.uniform(-0.15, 0.15), random.uniform(-0.15, 0.15), random.uniform(-0.3, 0.3)), a, 0.6, 1, 0.012)
    g.done(m, name)


def pine():
    random.seed(4); m = reset(); g = G(); base = (0.06, 0.14, 0.05)
    def twig(o, a, length, w):
        d = Vector((cos(a), sin(a), 0)); o = Vector(o); e = o + d * length; g.stem([o, e], w)
        n = int(length / 0.012)
        for i in range(n):
            p = o + d * length * i / n
            for sgn in (-1, 1):
                b = a + sgn * random.uniform(0.6, 1.1); l = 0.075 * (1 - 0.5 * i / n) * random.uniform(0.8, 1.2)
                q = p + Vector((cos(b), sin(b), random.uniform(-0.4, 0.4))) * l; sd = Vector((-sin(b), cos(b), 0)) * 0.007
                c = jit(base, 0.3); c2 = tuple(x * 1.5 for x in c)
                g.face([p - sd, p + sd, q], [c, c, c2])
    g.stem([(0, -1, 0), (0, 0.95, 0)], 0.02)
    twig((0, -0.9, 0), pi / 2, 1.85, 0.015)
    for i in range(16):
        t = i / 16; y = -0.85 + t * 1.7
        for sgn in (-1, 1):
            L = 0.85 * (1 - t * 0.8) * (0.6 + 0.4 * sin(min(1, t * 3 + 0.3) * pi / 2))
            a = pi / 2 + sgn * 1.0; twig((0, y, 0), a, L, 0.008)
            for k in (0.3, 0.55, 0.75):
                o = Vector((0, y, 0)) + Vector((cos(a), sin(a), 0)) * L * k
                twig(o, a - sgn * 0.7, L * 0.35, 0.005); twig(o, a + sgn * 0.6, L * 0.3, 0.005)
    g.done(m, 'pine')


def tuft(name, base, flowers=None, seed=1, n=90, tall=1.7):
    random.seed(seed); m = reset(); g = G()
    for i in range(n):
        x = random.gauss(0, 0.3); x = max(-0.7, min(0.7, x)); L = tall * random.uniform(0.35, 1.0) * (1 - abs(x) * 0.5)
        lean = x * 0.9 + random.uniform(-0.3, 0.3); z = random.uniform(-0.3, 0.3); c = jit(base, 0.35); w = random.uniform(0.012, 0.024)
        prev = None
        for k in range(7):
            t = k / 6; p = Vector((x + lean * t * t * 0.8, -1 + L * t * (1 - 0.25 * abs(lean) * t), z)); ww = w * (1 - t * 0.95)
            cc = tuple(v * (0.35 + 0.9 * t) for v in c)
            row = (p - Vector((ww, 0, 0)), p + Vector((ww, 0, 0.01)))
            if prev: g.face([prev[0][0], prev[0][1], row[1], row[0]], [prev[1], prev[1], cc, cc])
            prev = (row, cc)
    if flowers:
        for i in range(14):
            x = random.uniform(-0.6, 0.6); top = Vector((x * 1.2, -1 + tall * random.uniform(0.6, 1.0), 0.35))
            g.stem([(x, -1, 0.3), top], 0.008, (0.08, 0.14, 0.03)); c = jit(random.choice(flowers), 0.1)
            for k in range(6):
                a = k / 6 * 2 * pi; g.leaf(top, (cos(a), sin(a), 0.2), 0.07, 0.03, c, n=3)
    g.done(m, name)


def frond():
    random.seed(8); m = reset(); g = G(); base = (0.12, 0.22, 0.05)
    g.stem([(0, -1, 0), (0, 0.95, 0)], 0.02, (0.2, 0.2, 0.08))
    for i in range(34):
        t = i / 34; y = -0.8 + t * 1.7; L = 0.75 * sin(pi * (0.15 + t * 0.8)) + 0.1
        for sgn in (-1, 1):
            a = pi / 2 - sgn * (1.15 - t * 0.6)
            g.leaf((0, y, 0), (cos(a), sin(a), random.uniform(-0.2, 0.2)), L, 0.035, jit(base, 0.15), n=5, curl=0.1, roll=random.uniform(-0.4, 0.4))
    g.done(m, 'frond')


spray('leaf', (0.10, 0.2, 0.035), 0.17, 0.3, 1, 1)
spray('leaf2', (0.2, 0.22, 0.05), 0.22, 0.42, 0.9, 2, 0.9)
pine(); tuft('tuft', (0.16, 0.26, 0.06), n=160); tuft('bloom', (0.15, 0.25, 0.06), [(0.9, 0.7, 0.05), (0.95, 0.9, 0.8), (0.8, 0.5, 0.05)], 5, 110, 1.5); frond()
tuft('dry', (0.36, 0.28, 0.12), seed=11, n=120, tall=1.3)
spray('ivy', (0.06, 0.13, 0.04), 0.13, 0.5, 1, 21, 0.6)
