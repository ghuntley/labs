# Grows leaves, fronds and whole distant trees in Blender and renders them to
# alpha cards. blender -b --python foliage.py -- <out dir>
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, Euler, noise

out = sys.argv[sys.argv.index('--') + 1]
os.makedirs(out, exist_ok=True)

def scene(w, h, scale, cx=0, cz=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
    bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.9
    L = bpy.data.lights.new('s', 'SUN'); L.energy = 1.6; L.angle = 0.3
    lo = bpy.data.objects.new('s', L); sc.collection.objects.link(lo); lo.rotation_euler = Euler((math.radians(50), 0, math.radians(-30)))
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = scale
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (cx, -20, cz); co.rotation_euler = (math.pi / 2, 0, 0); cam.clip_end = 100
    return sc

MATS = {}
def mat(col, var=0.25):
    key = (col, var)

    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.6
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'
    nt.links.new(a.outputs[0], b.inputs['Base Color'])
    MATS[key] = m; return m

class Grow:
    def __init__(s, seed):
        s.bm = bmesh.new(); s.cl = s.bm.loops.layers.color.new('col'); s.r = random.Random(seed)
    def face(s, vs, col):
        try: f = s.bm.faces.new(vs)
        except ValueError: return
        for l in f.loops: l[s.cl] = (*col, 1)
        f.smooth = True
    def jit(s, c, a=.2):
        k = 1 + s.r.uniform(-a, a); h = s.r.uniform(-a, a) * .5
        return (max(0, c[0] * k * (1 + h)), max(0, c[1] * k), max(0, c[2] * k * (1 - h)))
    def leaf(s, p, d, L, W, col, up=Vector((0, -1, 0)), n=5, droop=.2, shape=.7, roll=0):
        p = Vector(p); d = Vector(d).normalized()
        side = d.cross(up)
        if side.length < 1e-3: side = d.orthogonal()
        side.normalize(); nrm = side.cross(d)
        if roll:
            q = Matrix.Rotation(roll, 3, d); side = q @ side; nrm = q @ nrm
        rows = []
        for i in range(n + 1):
            t = i / n; w = W * math.sin(math.pi * t ** shape) ** .8
            c = p + d * L * t - Vector((0, 0, droop * L * t * t))
            rows.append((s.bm.verts.new(c - side * w), s.bm.verts.new(c + nrm * w * .25), s.bm.verts.new(c + side * w)))
        c2 = tuple(v * .82 for v in col)
        for a, b in zip(rows, rows[1:]):
            s.face((a[0], a[1], b[1], b[0]), col); s.face((a[1], a[2], b[2], b[1]), c2)
    def stem(s, pts, r0, r1, col, n=5):
        pts = [Vector(p) for p in pts]; rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = d.orthogonal().normalized(); b = d.cross(a); r = r0 + (r1 - r0) * i / (len(pts) - 1)
            rings.append([s.bm.verts.new(p + (a * math.cos(k / n * 6.283) + b * math.sin(k / n * 6.283)) * r) for k in range(n)])
        for A, B in zip(rings, rings[1:]):
            for k in range(n): s.face((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]), col)
    def done(s, name):
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); me.materials.append(mat((1, 1, 1)))
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        bpy.context.scene.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)

G1, G2, G3, BARK = (.10, .22, .04), (.16, .28, .05), (.07, .16, .05), (.07, .05, .035)

def branch(g, p, d, L, depth, col, leafL, leafW, dens, r=.02):
    p = Vector(p); d = Vector(d).normalized(); pts = [p]
    for i in range(4):
        d = (d + Vector((g.r.uniform(-.25, .25), g.r.uniform(-.2, .2), g.r.uniform(-.2, .25)))).normalized()
        pts.append(pts[-1] + d * L / 4)
    g.stem(pts, r, r * .3, BARK, 4)
    for i in range(dens):
        t = g.r.uniform(.25, 1); k = min(3, int(t * 4)); q = pts[k].lerp(pts[k + 1], t * 4 - k)
        sd = 1 if i % 2 else -1
        ld = (d * .6 + d.cross(Vector((0, 1, 0))).normalized() * sd * g.r.uniform(.4, 1.2) + Vector((0, g.r.uniform(-.5, .5), g.r.uniform(-.3, .3)))).normalized()
        g.leaf(q, ld, leafL * g.r.uniform(.7, 1.2), leafW * g.r.uniform(.8, 1.2), g.jit(col, .3), roll=g.r.uniform(-.8, .8), n=4)
    if depth:
        for i in range(4):
            k = 1 + i % 3; sd = 1 if (i + int(L * 100)) % 2 else -1
            side = d.cross(Vector((0, 1, 0))).normalized()
            branch(g, pts[k], d + side * sd * .9 + Vector((0, g.r.uniform(-.4, .4), .2)), L * .6, depth - 1, col, leafL, leafW, dens, r * .6)

# broadleaf cluster
scene(512, 512, 3.0, 0, 1.3); g = Grow(1)
for a in (-.7, 0, .7): branch(g, (0, 0, 0), (a, 0, 1), 1.1, 1, G1, .32, .09, 9)
g.done('leaf')
# small-leaf cluster
scene(512, 512, 3.0, 0, 1.3); g = Grow(2)
for a in (-.8, -.3, .3, .8): branch(g, (0, 0, 0), (a, 0, 1), 1.1, 1, G2, .16, .05, 26)
g.done('leaf2')
# autumn cluster
scene(512, 512, 3.0, 0, 1.3); g = Grow(3)
for a in (-.7, 0, .7): branch(g, (0, 0, 0), (a, 0, 1), 1.1, 1, (.45, .2, .03), .24, .1, 12)
g.done('autumn')
# palm frond, along +z in the card
scene(256, 1024, 4.0, 0, 2.0); g = Grow(4)
g.stem([(0, 0, 0), (0, 0, 2), (0, 0, 3.9)], .03, .005, (.2, .2, .08))
for i in range(46):
    t = .08 + .9 * i / 46; L = .62 * math.sin(math.pi * min(1, t * 1.05 + .05)) ** .6 + .08
    for sd in (-1, 1): g.leaf((0, 0, t * 3.9), (sd, g.r.uniform(-.2, .2), .75 + t * .6), L, .035, g.jit((.13, .24, .05), .2), droop=0, n=3, roll=g.r.uniform(-.5, .5))
g.done('frond')
# pine bough
scene(512, 512, 2.0, 0, 1.0); g = Grow(5)
def bough(p, d, L, dep):
    p = Vector(p); d = Vector(d).normalized(); g.stem([p, p + d * L], .015, .004, BARK, 3)
    n = int(L * 120)
    for i in range(n):
        t = i / n; q = p + d * L * t; sd = 1 if i % 2 else -1
        side = d.cross(Vector((0, 1, 0)))
        g.leaf(q, d * .8 + side * sd + Vector((0, g.r.uniform(-.6, .6), 0)), .16, .014, g.jit((.06, .14, .06), .3), n=2, droop=0)
        if i % 3 == 0: g.leaf(q, d * .8 + side * sd, .14, .035, g.jit((.05, .12, .05), .3), n=2, droop=0)
    if dep:
        for i in range(12 if dep == 2 else 4):
            t = .08 + i * (.075 if dep == 2 else .2); sd = 1 if i % 2 else -1
            bough(p + d * L * t, d + d.cross(Vector((0, 1, 0))) * sd * 1.1, L * (.55 if dep == 2 else .4) * (1 - t * .7), dep - 1)
bough((0, 0, .05), (0, 0, 1), 1.85, 2); g.done('bough')
# banana / big tropical leaf
scene(256, 512, 2.0, 0, 1.0); g = Grow(6)
g.stem([(0, 0, 0), (0, 0, 1.9)], .02, .005, (.25, .3, .1))
for i in range(40):
    t = .15 + .83 * i / 40; w = .42 * math.sin(math.pi * (t - .12) / .9) ** .6
    for sd in (-1, 1):
        if g.r.random() < .08: continue
        z = t * 1.95; c = g.jit((.12, .26, .04), .08)
        vs = [g.bm.verts.new(v) for v in ((0, 0, z), (sd * w, .05, z + .12), (sd * w, .05, z + .165), (0, 0, z + .045))]
        g.face(vs, c)
g.done('banana')
# grass tuft
scene(512, 256, 2.0, 0, .5); g = Grow(7)
for i in range(160):
    x = g.r.uniform(-.9, .9); g.leaf((x, g.r.uniform(-.2, .2), 0), (g.r.uniform(-.4, .4), 0, 1), g.r.uniform(.4, .95), .025, g.jit((.16, .24, .06), .35), n=3, droop=.1, shape=.4)
g.done('grass')
# hanging vines
scene(256, 512, 4.0, 0, 2.0); g = Grow(8)
for k in range(5):
    x = g.r.uniform(-.6, .6); L = g.r.uniform(2, 3.9); pts = [(x + .1 * math.sin(i + k), 0, 4 - L * i / 10) for i in range(11)]
    g.stem(pts, .015, .008, (.1, .1, .05), 3)
    for i in range(int(L * 14)):
        t = g.r.random(); g.leaf((x + .1 * math.sin(t * 10 + k), 0, 4 - L * t), (g.r.uniform(-1, 1), -.2, g.r.uniform(-1, .3)), .16, .07, g.jit(G1, .3), n=3)
g.done('vine')
# fern frond
scene(256, 512, 2.0, 0, 1.0); g = Grow(9)
g.stem([(0, 0, 0), (0, 0, 1.95)], .012, .003, (.1, .15, .05), 3)
for i in range(26):
    t = .1 + .88 * i / 26; L = .48 * math.sin(math.pi * (t * .9 + .1)) ** .8
    for sd in (-1, 1): g.leaf((0, 0, t * 1.95), (sd, 0, .35), L, .045, g.jit((.1, .25, .05), .15), droop=0, n=4)
g.done('fern')

# distant whole trees
def crown(g, c, R, n, col, sz):
    c = Vector(c)
    for i in range(n):
        v = Vector((g.r.gauss(0, 1), g.r.gauss(0, 1), g.r.gauss(0, 1))).normalized() * R * g.r.random() ** .4
        q = c + Vector((v.x, v.y * .6, v.z * .7))
        k = .55 + .6 * (v.z / R * .5 + .5)
        g.leaf(q, v + Vector((0, 0, .3)), sz, sz * .4, tuple(x * k for x in g.jit(col, .3)), n=2, roll=g.r.uniform(-1, 1))
scene(512, 512, 16, 0, 7.8); g = Grow(10)
g.stem([(0, 0, 0), (.2, 0, 5), (0, 0, 9)], .6, .3, BARK, 6)
for i in range(9):
    a = i / 9 * 6.283; c = (4 * math.cos(a) * g.r.uniform(.5, 1.1), 2 * math.sin(a), 10.5 + g.r.uniform(-1, 2.5))
    g.stem([(0, 0, 7), c], .25, .1, BARK, 4); crown(g, c, 3, 500, G1, .7)
g.done('tree_far')
scene(256, 512, 16, 0, 7.8); g = Grow(11)
g.stem([(0, 0, 0), (0, 0, 15)], .35, .05, BARK, 6)
for i in range(2600):
    t = g.r.random() ** 1.1; z = 2.5 + t * 13; R = 3.4 * (1 - t) + .2; a = g.r.uniform(0, 6.283); rr = R * g.r.uniform(.4, 1)
    d = Vector((math.cos(a), math.sin(a), -.35))
    g.leaf((d.x * rr * .5, d.y * rr * .5, z), d, rr * .7 + .4, .28, g.jit((.05, .12, .06), .35), n=2, up=Vector((0, 0, 1)))
g.done('pine_far')
scene(512, 512, 14, 0, 6.8); g = Grow(12)
pts = [(1.2 * (i / 8) ** 2, 0, 10 * i / 8) for i in range(9)]; g.stem(pts, .28, .18, (.1, .08, .06), 6)
top = Vector(pts[-1])
for k in range(14):
    a = k / 14 * 6.283; d = Vector((math.cos(a), math.sin(a), 0)); up = g.r.uniform(.3, 1.2); prev = top
    for i in range(1, 25):
        t = i / 24; q = top + d * 5 * t + Vector((0, 0, 4 * up * t - 5 * t * t))
        g.stem([prev, q], .05, .04, (.15, .15, .06), 3); prev = q
        side = d.cross(Vector((0, 0, 1)))
        for sd in (-1, 1): g.leaf(q, side * sd + d * .5 + Vector((0, 0, -.6)), 1.1 * math.sin(math.pi * t) + .2, .09, g.jit((.12, .22, .05), .25), n=2, droop=.1)
g.done('palm_far')
