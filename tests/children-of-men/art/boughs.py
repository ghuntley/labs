"""Blender: grows boughs in three dimensions from scanned leaves and renders each as a card
for build_flora.py: colour under a soft sky (which carries its own occlusion) and surface normals.
blender -b --python boughs.py -- [names...]"""
import bpy, os, sys, math, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import LEAVES

SRC = os.environ.get('COM_SRC', '/tmp/com/src')
OUT = f'{SRC}/boughs'; os.makedirs(OUT, exist_ok=True)
RES = int(os.environ.get('BOUGH_RES', 768))


def nrm(v): v = np.asarray(v, float); return v / max(np.linalg.norm(v), 1e-9)


def image(path, data=False):
    im = bpy.data.images.load(path, check_existing=True)
    if data: im.colorspace_settings.name = 'Non-Color'
    return im


def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def islands(mask):
    """Bounding boxes of the separate leaves in an opacity map, found on a coarse grid."""
    H, W = mask.shape; c = 8
    g = mask[:H // c * c, :W // c * c].reshape(H // c, c, W // c, c).mean((1, 3)) > .2
    seen = np.zeros_like(g); out = []
    for y, x in zip(*np.nonzero(g)):
        if seen[y, x]: continue
        st = [(y, x)]; seen[y, x] = 1; pts = []
        while st:
            p = st.pop(); pts.append(p)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                q = (p[0] + dy, p[1] + dx)
                if 0 <= q[0] < g.shape[0] and 0 <= q[1] < g.shape[1] and g[q] and not seen[q]: seen[q] = 1; st.append(q)
        if len(pts) < 60: continue
        pts = np.array(pts); (y0, x0), (y1, x1) = pts.min(0), pts.max(0) + 1
        out.append((max(0, x0 - 1) * c / W, max(0, y0 - 1) * c / H, min(g.shape[1], x1 + 1) * c / W, min(g.shape[0], y1 + 1) * c / H))
    return out


class Grow:
    def __init__(s, seed):
        s.r = np.random.default_rng(seed); s.v, s.f, s.uv, s.c, s.mi = [], [], [], [], []

    def u(s, a=0., b=1.): return float(s.r.uniform(a, b))
    def j(s, k=1.): return s.r.normal(0, k, 3)

    def quad(s, i, mi): s.f.append(i); s.mi.append(mi)

    def twig(s, pts, r0, r1, seg=5):
        base = len(s.v); n = len(pts)
        for i, p in enumerate(pts):
            t = nrm(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]); a = nrm(np.cross(t, [0.3, 0.2, 1])); b = np.cross(t, a)
            r = r0 + (r1 - r0) * i / (n - 1)
            for k in range(seg):
                q = k / seg * 6.283; s.v.append(p + (a * math.cos(q) + b * math.sin(q)) * r); s.uv.append((0, 0)); s.c.append((1, 1, 1))
        for i in range(n - 1):
            for k in range(seg):
                o = base + i * seg; s.quad((o + k, o + (k + 1) % seg, o + seg + (k + 1) % seg, o + seg + k), 1)

    def leaf(s, p, d, face, L, box, col, sideways=False, curl=.25, fold=.25):
        """A blade from its stalk at p along d, its upper side turned toward face."""
        u0, v0, u1, v1 = box
        asp = (v1 - v0) / (u1 - u0) if sideways else (u1 - u0) / (v1 - v0)
        d = nrm(d); side = nrm(np.cross(d, face)); n = np.cross(side, d)
        W = L * asp / 2; base = len(s.v); T = (0, .35, .7, 1)
        for t in T:
            for w in (-1, 0, 1):
                q = p + d * L * t + side * W * w + n * L * (fold * abs(w) * .5 * math.sin(math.pi * min(t, .99)) - curl * t * t)
                s.v.append(q); s.c.append(col)
                if sideways: s.uv.append((u1 - (u1 - u0) * t, v0 + (v1 - v0) * (w + 1) / 2))
                else: s.uv.append((u0 + (u1 - u0) * (w + 1) / 2, v0 + (v1 - v0) * t))
        for i in range(3):
            for k in range(2):
                o = base + i * 3 + k; s.quad((o, o + 1, o + 4, o + 3), 0)


def bough(g, boxes, L, gap, shoots=7, depth=2, spread=1.3, thick=.6, tuft=3, reach=1.1, fork=.4):
    """Shoots of unequal length fan out from a stalk at the foot of the card, x across, y up, z toward the viewer."""
    def col():
        k = g.u(.8, 1.2); w = g.u(-.1, .14); return (k * (1 + w), k, k * (1 - w))

    def put(p, d):
        face = nrm(np.array([p[0] * .6, p[1] * .4 + .3, 1.]) + g.j(.5))
        g.leaf(p, d, face, L * g.u(.75, 1.2), boxes[g.r.integers(len(boxes))], col(), curl=g.u(.05, .4), fold=g.u(-.1, .5))

    def shoot(p, d, ln, r, lv):
        n = max(3, int(ln / gap)); pts = [p]; d = nrm(d); ph = g.u(0, 6.28); bend = g.j(.05)
        for i in range(n):
            d = nrm(d + g.j(.1) + bend + np.array([0, .03, -pts[-1][2] * .25]))
            pts.append(pts[-1] + d * ln / n)
        g.twig(pts, r, r * .4)
        for i in range(1, len(pts)):
            t = i / (len(pts) - 1); e = nrm(pts[i] - pts[i - 1]); a = nrm(np.cross(e, [0, 0, 1.])); b = np.cross(e, a)
            if lv < depth or t > .12:
                ph += 2.4; o = a * math.cos(ph) + b * math.sin(ph) * .6
                put(pts[i], e * g.u(.5, 1.1) + o + g.j(.2))
            if lv > 0 and .15 < t < .95 and g.u() < fork * gap / .06:
                sgn = 1 if g.u() < .5 else -1
                shoot(pts[i], e * .8 + a * sgn * g.u(.5, 1.1) + b * g.u(-.7, .7), max(.15, ln * g.u(.4, .65) * (1.1 - .5 * t)), r * .6, lv - 1)
        e = nrm(pts[-1] - pts[-2])
        for k in range(tuft): put(pts[-1], e + g.j(.6) * [1, 1, .5])

    root = np.array([0, -.16, 0.]); mid = np.array([0, 0, 0.])
    g.twig([root, (root + mid) / 2 + g.j(.02), mid], .016, .012)
    for k in range(shoots):
        a = (k / (shoots - 1) * 2 - 1) * spread + g.u(-.15, .15)
        z = g.u(-1, 1) * thick
        st = root + (mid - root) * g.u(.5, 1.)
        ln = reach * g.u(.7, 1.05) * (1 - .35 * abs(a) / spread)
        shoot(st, [math.sin(a), math.cos(a), z * .6], ln, .01, depth)
    for k in range(6):  # short shoots that fill the heart
        a = g.u(-2.4, 2.4); shoot(mid, [math.sin(a), math.cos(a), g.u(-.8, .8)], reach * .4, .008, 1)


def conifer(g, boxes):
    def put(p, d, L):
        face = nrm(np.array([0, 0, 1.]) + g.j(.45)); k = g.u(.75, 1.25)
        g.leaf(p, d, face, L, boxes[g.r.integers(len(boxes))], (k, k, k), sideways=True, curl=g.u(-.1, .25), fold=g.u(0, .4))
    main = [np.array([g.u(-.02, .02), -.95 + i * .17, 0]) for i in range(11)]
    g.twig(main, .014, .005)
    for i in range(1, 10):
        t = i / 10; ln = .8 * (1 - t * .7) * g.u(.85, 1.1)
        for s in (-1, 1):
            for z in (-.6, 0, .6):
                d = nrm([s, g.u(.45, .8), z + g.u(-.2, .2)])
                pts = [main[i] + d * ln * k / 4 + [0, .03 * k * k * .3, 0] for k in range(5)]
                g.twig(pts, .007, .003)
                for k in range(1, 5):
                    put(pts[k - 1], d + g.j(.35) * [1, 1, .5], max(.4, ln * .9) * g.u(.8, 1.1))
    put(main[8], [0, 1, 0], .4)


def material(name, tex=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    N = lambda t: nt.nodes.new(t); link = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    dif = N('ShaderNodeBsdfDiffuse'); tra = N('ShaderNodeBsdfTranslucent'); both = N('ShaderNodeMixShader'); both.inputs[0].default_value = .3
    link(dif.outputs[0], both.inputs[1]); link(tra.outputs[0], both.inputs[2])
    geo = N('ShaderNodeNewGeometry')
    enc = N('ShaderNodeVectorMath'); enc.operation = 'MULTIPLY_ADD'; enc.inputs[1].default_value = (.5, .5, .5); enc.inputs[2].default_value = (.5, .5, .5)
    em = N('ShaderNodeEmission'); link(enc.outputs[0], em.inputs[0])
    mode = N('ShaderNodeMixShader'); link(both.outputs[0], mode.inputs[1]); link(em.outputs[0], mode.inputs[2])
    if tex:
        c = N('ShaderNodeTexImage'); c.image = image(tex + 'Color.jpg')
        o = N('ShaderNodeTexImage'); o.image = image(tex + 'Opacity.jpg', True)
        nm = N('ShaderNodeTexImage'); nm.image = image(tex + 'NormalGL.jpg', True)
        nmap = N('ShaderNodeNormalMap'); link(nm.outputs[0], nmap.inputs['Color'])
        at = N('ShaderNodeVertexColor'); at.layer_name = 'col'
        mul = N('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'; link(c.outputs[0], mul.inputs[0]); link(at.outputs[0], mul.inputs[1])
        link(mul.outputs[0], dif.inputs[0]); link(mul.outputs[0], tra.inputs[0])
        link(nmap.outputs[0], dif.inputs['Normal']); link(nmap.outputs[0], enc.inputs[0])
        tr = N('ShaderNodeBsdfTransparent'); cut = N('ShaderNodeMixShader')
        link(o.outputs[0], cut.inputs[0]); link(tr.outputs[0], cut.inputs[1]); link(mode.outputs[0], cut.inputs[2]); link(cut.outputs[0], out.inputs[0])
    else:
        dif.inputs[0].default_value = tra.inputs[0].default_value = (.1, .08, .06, 1); both.inputs[0].default_value = 0
        link(geo.outputs['Normal'], enc.inputs[0]); link(mode.outputs[0], out.inputs[0])
    return m, mode


KINDS = {
    'oak': dict(seed=5, L=.19, gap=.055, shoots=10, tuft=4),
    'small': dict(seed=11, L=.14, gap=.03, shoots=12, tuft=5, fork=.55),
    'beech': dict(seed=3, L=.2, gap=.05, shoots=10, tuft=3),
    'fir': dict(seed=7),
}


def render(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; a = LEAVES[name]; tex = glob.glob(f'{SRC}/acg/{a}/*_Color.jpg')[0][:-9]
    boxes = islands(pixels(image(tex + 'Opacity.jpg', True))[..., 0])
    k = dict(KINDS[name]); g = Grow(k.pop('seed'))
    if name == 'fir': conifer(g, boxes)
    else: bough(g, boxes, **k)
    V = np.array(g.v); lo, hi = V.min(0), V.max(0); k = 1.94 / max(hi[:2] - lo[:2])
    V = (V - (lo + hi) / 2) * k; g.v = V
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in g.v], [], g.f); me.update()
    lm, m0 = material('leaf', tex); wm, m1 = material('wood')
    me.materials.append(lm); me.materials.append(wm)
    me.polygons.foreach_set('material_index', g.mi); me.polygons.foreach_set('use_smooth', [True] * len(g.f))
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    me.uv_layers.new(name='uv').data.foreach_set('uv', np.array(g.uv, np.float32)[vi].ravel())
    ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[np.array(g.c), np.ones(len(g.c))].astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 2; cam = bpy.data.objects.new('c', cd); cam.location = (0, 0, 5)
    sc.collection.objects.link(cam); sc.camera = cam
    # a soft sky, brighter overhead and in front
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (1, 1, 1, 1)
    tc = nt.nodes.new('ShaderNodeTexCoord'); dt = nt.nodes.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; dt.inputs[1].default_value = tuple(nrm([-.2, .8, .6]))
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -1; mr.inputs[3].default_value = .15; mr.inputs[4].default_value = 1.6
    nt.links.new(tc.outputs['Generated'], dt.inputs[0]); nt.links.new(dt.outputs['Value'], mr.inputs[0]); nt.links.new(mr.outputs[0], bg.inputs[1])
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.transparent_max_bounces = 64; sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 2
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = RES; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'
    for mode, smp, tag in ((0, 32, 'c'), (1, 8, 'n')):
        m0.inputs[0].default_value = m1.inputs[0].default_value = mode
        sc.cycles.samples = smp; sc.cycles.use_denoising = mode == 0
        sc.render.filepath = f'{OUT}/{name}_{tag}.exr'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath); np.save(f'{OUT}/{name}_{tag}.npy', pixels(im)[::-1].astype(np.float16)); os.remove(sc.render.filepath)
    print('BOUGH', name, len(g.f), 'faces', flush=True)


only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for name in only or KINDS: render(name)
