# blender -b --python tests/diaspora/art/foliage.py -- <out dir>
# Grows leaf sprays, fronds and grass in 3D and renders them to cards for the foliage atlas.
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[sys.argv.index('--') + 1]
os.makedirs(OUT, exist_ok=True)
V = Vector


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.cycles.max_bounces = 3
    s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 512
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.1
    l = bpy.data.lights.new('l', 'SUN'); l.energy = 1.6; l.angle = .3
    o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.rotation_euler = (math.radians(50), 0, math.radians(-30))
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2
    co = bpy.data.objects.new('c', c); s.collection.objects.link(co); s.camera = co
    co.location = (0, -5, 0); co.rotation_euler = (math.radians(90), 0, 0)
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'
    nt.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .55
    return m


class G:
    def __init__(s): s.bm = bmesh.new(); s.cl = s.bm.loops.layers.float_color.new('c')
    def strip(s, pts, widths, side, c0, c1, fold=.2):
        rows = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            sd = (side - t * side.dot(t)).normalized(); n = t.cross(sd)
            w = widths[i]
            rows.append([s.bm.verts.new(p - sd * w + n * w * fold), s.bm.verts.new(p), s.bm.verts.new(p + sd * w + n * w * fold)])
        for i in range(len(pts) - 1):
            for k in range(2):
                f = s.bm.faces.new((rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k])); f.smooth = True
                for l, j in zip(f.loops, (i, i, i + 1, i + 1)):
                    u = j / (len(pts) - 1); e = .85 if l.vert is not rows[j][1] else 1.1
                    l[s.cl] = tuple((a + (b - a) * u) * e for a, b in zip(c0, c1)) + (1,)
    def leaf(s, p, d, L, W, c, rnd, droop=.2, n=5, shape=.7):
        d = d.normalized(); side = d.cross(V((rnd.uniform(-.5, .5), -1, rnd.uniform(-.5, .5)))).normalized()
        pts = [p + d * L * (i / n) + V((0, 0, -droop * L * (i / n) ** 2)) for i in range(n + 1)]
        ws = [W * math.sin(math.pi * min(.999, (i / n) * .96 + .04)) ** shape for i in range(n + 1)]
        s.strip(pts, ws, side, tuple(x * .7 for x in c), tuple(x * 1.15 for x in c))
    def done(s, m, name):
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); me.materials.append(m)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        bpy.context.scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(o)


def jit(c, r, k=.25): f = r.uniform(1 - k, 1 + k); return (c[0] * f * r.uniform(.85, 1.2), c[1] * f, c[2] * f * r.uniform(.8, 1.2))
BARK = (.12, .08, .05)


def spray(name, c, L, W, count, seed, twigs=9):
    r = random.Random(seed); g = G()
    for t in range(twigs):
        a = (t / twigs) * 2 * math.pi + r.uniform(-.3, .3)
        d = V((math.cos(a), r.uniform(-.3, .3), math.sin(a))).normalized()
        ln = r.uniform(.55, .78); o = V((r.uniform(-.1, .1), r.uniform(-.2, .2), r.uniform(-.1, .1)))
        pts = [o + d * ln * i / 5 for i in range(6)]
        g.strip(pts, [.012 * (1 - i / 6) for i in range(6)], V((-d.z, 0, d.x)), BARK, BARK)
        for i in range(count):
            u = r.uniform(.1, 1); p = o + d * ln * u
            ld = (d + V((r.uniform(-1, 1), r.uniform(-.6, .6), r.uniform(-1, 1))) * .9)
            g.leaf(p, ld, L * r.uniform(.7, 1.2), W * r.uniform(.8, 1.2), jit(c, r), r)
    g.done(M, name)


def conifer(name, c, seed):
    r = random.Random(seed); g = G()
    def branch(o, d, ln, depth):
        pts = [o + d * ln * i / 6 + V((0, 0, -.08 * (i / 6) ** 2)) for i in range(7)]
        g.strip(pts, [.015 * (1 - i / 7) * (1 if depth else .6) for i in range(7)], V((-d.z, 0, d.x)), BARK, BARK)
        for i in range(int(ln * 160)):
            u = r.random(); p = o + d * ln * u + V((0, 0, -.08 * u * u))
            sd = V((-d.z, 0, d.x)) * r.choice((-1, 1))
            g.leaf(p, d * .6 + sd + V((0, r.uniform(-.6, .6), 0)), r.uniform(.07, .12), .012, jit(c, r), r, .1, 2)
        if depth:
            for i in range(1, 9):
                u = i / 10; p = o + d * ln * u
                for sg in (-1, 1):
                    nd = (Matrix.Rotation(sg * r.uniform(.6, 1), 3, 'Y') @ d)
                    branch(p, nd, ln * .5 * (1 - u * .8), 0)
    branch(V((-.95, 0, 0)), V((1, 0, .05)).normalized(), 1.85, 1)
    g.done(M, name)


def frond(name, c, seed, n=26, w=.035):
    r = random.Random(seed); g = G()
    f = lambda u: V((.08 * math.sin(u * 3), 0, -.97 + 1.9 * u))
    g.strip([f(i / 10) for i in range(11)], [.015 * (1 - i / 11) for i in range(11)], V((1, 0, 0)), (.2, .2, .08), c)
    for i in range(n):
        u = .08 + .9 * i / n; L = .62 * math.sin(math.pi * (u * .85 + .12)) + .05
        for sg in (-1, 1): g.leaf(f(u), V((sg, r.uniform(-.2, .2), .55 + r.uniform(-.1, .1))), L, w, jit(c, r, .15), r, .35, 5)
    g.done(M, name)


def grass(name, c, tip, seed, n=90, h=1.8, w=.022):
    r = random.Random(seed); g = G()
    for i in range(n):
        x = r.gauss(0, .28); x = max(-.6, min(.6, x)); H = h * r.uniform(.45, 1); lean = x * .7 + r.uniform(-.3, .3)
        o = V((x, r.uniform(-.2, .2), -1))
        pts = [o + V((lean * (k / 6) ** 2 * .8, 0, H * k / 6 - abs(lean) * .3 * (k / 6) ** 2)) for k in range(7)]
        cc = jit(c, r); g.strip(pts, [w * (1 - (k / 6) ** 1.5) + .001 for k in range(7)], V((1, r.uniform(-.5, .5), 0)), tuple(v * .35 for v in cc), jit(tip, r, .2))
    g.done(M, name)


def broad(name, c, seed):
    r = random.Random(seed); g = G()
    for i in range(9):
        a = -1.3 + 2.6 * i / 8 + r.uniform(-.1, .1); d = V((math.sin(a), r.uniform(-.3, .3), math.cos(a)))
        o = V((0, 0, -.95)); p = o + d * r.uniform(.5, .8)
        g.strip([o, o.lerp(p, .5), p], [.015] * 3, V((d.z, 0, -d.x)), (.1, .15, .05), (.1, .15, .05))
        g.leaf(p, d, r.uniform(.7, .95), .2, jit(c, r), r, .25, 8, .6)
    g.done(M, name)


def alien(name, seed):
    """Pale, many-fingered fans that the game tints for the Janus forest."""
    r = random.Random(seed); g = G()
    for i in range(13):
        a = -1.4 + 2.8 * i / 12; d = V((math.sin(a), r.uniform(-.2, .2), math.cos(a)))
        o = V((0, 0, -.9)); L = r.uniform(1.3, 1.75) * (1 - abs(a) * .3)
        g.leaf(o, d, L, .07, jit((.62, .62, .62), r, .2), r, .1, 8, .5)
        for k in range(5):
            p = o + d * L * (.3 + k * .13)
            for sg in (-1, 1): g.leaf(p, Matrix.Rotation(sg * .7, 3, 'Y') @ d, .16, .03, jit((.7, .7, .7), r, .2), r, 0, 3)
    g.done(M, name)


def vine(name, seed):
    r = random.Random(seed); g = G()
    for t in range(7):
        x = -.8 + t * .27; L = r.uniform(1.0, 1.9); ph = r.uniform(0, 6)
        pts = [V((x + .07 * math.sin(ph + k * .8), r.uniform(-.1, .1) * 0 + t * .03, .98 - L * k / 10)) for k in range(11)]
        g.strip(pts, [.012] * 11, V((1, 0, 0)), (.1, .1, .04), (.1, .14, .04))
        for k in range(1, 11):
            for sg in (-1, 1):
                if r.random() < .8: g.leaf(pts[k], V((sg, r.uniform(-.4, .4), -.6)), r.uniform(.12, .2), .05, jit((.08, .16, .03), r), r, .2, 4)
    g.done(M, name)


M = setup()
spray('oak', (.09, .16, .03), .2, .06, 26, 1)
spray('small', (.12, .17, .04), .13, .035, 50, 2, 11)
vine('vine', 3)
frond('palm', (.1, .17, .03), 4)
grass('grass', (.1, .16, .04), (.28, .3, .1), 5)
broad('broad', (.06, .15, .03), 6)
frond('fern', (.08, .16, .03), 7, 20, .06)
alien('alien', 8)
