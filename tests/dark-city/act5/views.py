"""What shows through the windows of act 5's fronts: small furnished rooms behind curtains, blinds and frosted
glass, path traced in Blender.
   blender -b --python views.py [-- names...]     renders to $SRC/act5/views/
   python3 views.py                               gathers them into assets/act5/views.webp"""
import math, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from src import *

DIR = f'{WORK}/views'
TALL, WIDE, SQ = (256, 448), (512, 256), (384, 384)
VIEWS = {'sheer': TALL, 'pale': TALL, 'drape': TALL, 'drape2': TALL, 'blind': TALL, 'shade': TALL, 'room': TALL, 'lace': TALL, 'murk': TALL, 'hall': TALL,
         'frost': SQ, 'wire': WIDE, 'factory': WIDE, 'shop0': WIDE, 'shop1': WIDE, 'shop2': WIDE, 'mirror': SQ}


def render(names):
    sys.path.append(os.path.join(HERE, '../act6'))
    import bpy
    from mathutils import Vector, Matrix
    import bl
    from bl import Mesh, move, rot, chain, scale, PI, TAU
    os.makedirs(DIR, exist_ok=True)

    def mat(col, rough=.6, metal=0., emit=0., trans=0., sheer=0., tex=None, tile=1.):
        m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; out = nt.nodes['Material Output']
        b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
        if trans: b.inputs['Transmission Weight'].default_value = trans
        if tex:
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex, check_existing=True)
            if tile:
                t.projection = 'BOX'; t.projection_blend = .2
                tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / tile,) * 3
                nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], t.inputs[0])
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            mx.inputs[7].default_value = (*col, 1); nt.links.new(t.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        if sheer:  # thin cloth that lets light through
            tr = nt.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (*col, 1)
            mx = nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .6; nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2])
            tp = nt.nodes.new('ShaderNodeBsdfTransparent'); m2 = nt.nodes.new('ShaderNodeMixShader'); m2.inputs[0].default_value = sheer
            nt.links.new(mx.outputs[0], m2.inputs[1]); nt.links.new(tp.outputs[0], m2.inputs[2]); nt.links.new(m2.outputs[0], out.inputs[0])
        return m

    def scan(a): return scan_dir(a) + '/diff.jpg'
    def put(mesh, m, sharp=40):
        o = mesh.obj('o', weld=0, sharp=sharp); o.data.materials.append(m); return o
    def box(lo, hi, m, bev=.01): return put(Mesh().box(lo, hi, bev), m)
    def lamp(p, e, col=(1, .72, .42), r=.08):
        L = bpy.data.lights.new('l', 'POINT'); L.energy = e; L.color = col; L.shadow_soft_size = r; o = bl.link(bpy.data.objects.new('l', L)); o.location = p; return o
    def model(a, p, turn=0, s=1.):
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=model_dir(a))
        T = Matrix.Translation(p) @ Matrix.Rotation(math.radians(turn), 4, 'Y') @ Matrix.Rotation(-PI / 2, 4, 'X') @ Matrix.Scale(s, 4)
        for o in set(bpy.data.objects) - before:
            if o.parent is None: o.matrix_world = T @ o.matrix_world

    # The room runs from z = 0 (the window) back to z = -D.
    def room(W, H, D, wall, floor=(.25, .16, .1), dado=None, tex='plaster_grey_04'):
        wm = mat(wall, .8, tex=scan(tex), tile=2.5); fm = mat(floor, .4, tex=scan('wood_planks_grey'), tile=2)
        box((-W, -.1, -D), (W, 0, .5), fm, 0); box((-W, H, -D), (W, H + .1, .5), mat((.7, .68, .6), .9), 0)
        box((-W, 0, -D - .1), (W, H, -D), wm, 0); box((-W - .1, 0, -D), (-W, H, .5), wm, 0); box((W, 0, -D), (W + .1, H, .5), wm, 0)
        box((-W, 0, .3), (W, H, .4), wm, 0).visible_camera = False
        if dado:
            dm = mat(dado, .4); box((-W, 0, -D), (W, 1.0, -D + .03), dm); box((-W, 0, -D), (-W + .03, 1.0, .3), dm); box((W - .03, 0, -D), (W, 1.0, .3), dm)
            box((-W, 1.0, -D), (W, 1.06, -D + .06), dm); box((-W, H - .15, -D), (W, H, -D + .12), mat((.7, .68, .6)))

    def curtain(x0, x1, y0, y1, z, m, folds=8, depth=.06, tie=None, seed=0):
        r = np.random.default_rng(seed); nu, nv = folds * 8, 12; G = np.zeros((nv + 1, nu + 1, 3)); ph = r.random() * 6
        for j in range(nv + 1):
            v = j / nv; a, b = x0, x1
            if tie is not None:
                k = .65 * math.exp(-((v - .35) / .25) ** 2); a, b = lerp_(x0, tie, k), lerp_(x1, tie, k)
            for i in range(nu + 1):
                u = i / nu; G[j, i] = (a + (b - a) * u, y0 + (y1 - y0) * v, z + depth * (math.sin(u * folds * TAU + ph + v * .8) + .4 * math.sin(u * folds * 2.3 * TAU + 1)))
        return put(Mesh().grid(G), m, None)
    lerp_ = lambda a, b, t: a + (b - a) * t

    def picture(x, y, z, w, h, n):
        box((x - w / 2 - .05, y - h / 2 - .05, z), (x + w / 2 + .05, y + h / 2 + .05, z + .04), mat((.5, .35, .15), .35, 1))
        me = Mesh(); me.add([(x - w / 2, y - h / 2, z + .045), (x + w / 2, y - h / 2, z + .045), (x + w / 2, y + h / 2, z + .045), (x - w / 2, y + h / 2, z + .045)], [(0, 1, 2, 3)], np.array([(0, 0), (1, 0), (1, 1), (0, 1.)]))
        put(me, mat((1, 1, 1), .5, tex=f'{ASSETS}/pictures/painting{n}.webp', tile=0))

    def tablelamp(x, y, z, e=40, col=(1, .7, .4), shade=(.9, .75, .5)):
        me = Mesh()
        with me.at(move(x, y, z)): me.lathe([(.1, 0), (.1, .03), (.03, .08), (.08, .2), (.02, .35), (.015, .45)], 16)
        put(me, mat((.6, .45, .2), .3, 1))
        me = Mesh()
        with me.at(move(x, y + .36, z)): me.lathe([(.22, 0), (.13, .28)], 24)
        put(me, mat(shade, .8, sheer=.15), None); lamp((x, y + .48, z), e, col, .04)

    def pendant(x, y, z, top, e=80, col=(1, .72, .42)):
        put(Mesh().cyl((x, y, z), (x, top, z), .008, 6), mat((.05, .05, .05)))
        put(Mesh().ball((x, y, z), .14, 20), mat(col, .5, emit=6), None).visible_shadow = False
        lamp((x, y, z), e, col, .12)

    def chandelier(x, y, z, top, e=120):
        g = mat((.7, .5, .2), .3, 1); me = Mesh().cyl((x, y, z), (x, top, z), .015, 6); gl = Mesh()
        for i in range(6):
            a = i / 6 * TAU; p = (x + .4 * math.cos(a), y, z + .4 * math.sin(a)); me.tube(bl.spline([(x, y - .1, z), ((x + p[0]) / 2, y - .2, (z + p[2]) / 2), p], 4), .012, 5); gl.ball((p[0], y + .08, p[2]), .05, 10, (1, 1.4, 1))
        put(me, g); put(gl, mat((1, .85, .6), emit=10), None).visible_shadow = False; lamp((x, y + .1, z), e, (1, .8, .55), .3)

    def door(x, z, col=(.2, .12, .07)):
        dm = mat(col, .4); box((x - .5, 0, z), (x + .5, 2.2, z + .05), dm)
        for a, b in ((.2, 1.0), (1.2, 2.0)):
            for s in (-1, 1): box((x + s * .22 - .16, a, z + .05), (x + s * .22 + .16, b, z + .07), dm)
        put(Mesh().ball((x + .4, 1.0, z + .1), .035), mat((.7, .5, .2), .3, 1))

    def table(x, z, w=.8, h=.75, d=.5, col=(.2, .11, .06)):
        wm = mat(col, .35); me = Mesh().box((x - w / 2, h - .05, z - d / 2), (x + w / 2, h, z + d / 2), .01)
        for sx in (-1, 1):
            for sz in (-1, 1): me.box((x + sx * (w / 2 - .05) - .025, 0, z + sz * (d / 2 - .05) - .025), (x + sx * (w / 2 - .05) + .025, h, z + sz * (d / 2 - .05) + .025))
        put(me, wm)

    def bottles(x0, x1, y, z, r, k=1.):
        groups = {}
        x = x0
        while x < x1:
            c = int(r.integers(0, 5)); h = r.uniform(.2, .34) * k; q = r.uniform(.03, .045) * k
            me = groups.setdefault(c, Mesh())
            with me.at(move(x, y, z + r.uniform(-.03, .03))): me.lathe([(q, 0), (q, h * .6), (q * .35, h * .8), (q * .35, h), (0, h)], 10)
            x += q * 2 + r.uniform(.01, .08)
        cols = [(.5, .25, .05), (.1, .3, .12), (.6, .55, .4), (.4, .08, .05), (.15, .2, .4)]
        for c, me in groups.items(): put(me, mat(cols[c], .15, trans=.6))

    def shelves(x0, x1, z, ys, r, kind='bottles'):
        wm = mat((.18, .1, .06), .4)
        for y in ys:
            box((x0, y - .03, z), (x1, y, z + .3), wm, .005)
            if kind == 'bottles': bottles(x0 + .05, x1 - .05, y, z + .15, r)
            else:
                groups = {}; x = x0 + .03
                while x < x1 - .2:
                    c = int(r.integers(0, 6)); w, h = r.uniform(.08, .25), r.uniform(.1, .3)
                    groups.setdefault(c, Mesh()).box((x, y, z + .05), (x + w, y + h, z + .25), .005); x += w + r.uniform(.01, .1)
                for c, me in groups.items(): put(me, mat([(.5, .1, .08), (.6, .5, .3), (.15, .25, .4), (.7, .68, .6), (.2, .35, .2), (.6, .4, .1)][c], .5))

    def parlour(seed, wall=(.55, .5, .38), e=1.):
        r = np.random.default_rng(seed); D = 4.5
        room(1.8, 3.8, D, wall, dado=(.22, .14, .09))
        door(-.9 if seed % 2 else .9, -D); picture(.7 if seed % 2 else -.6, 1.9, -D, .9, .7, seed % 7)
        table(.7 if seed % 2 else -.6, -D + .35, 1.0); tablelamp(.8 if seed % 2 else -.5, .75, -D + .35, 50 * e)
        model('ArmChair_01' if seed % 2 else 'Sofa_01', (-.5 if seed % 2 else .5, 0, -2.6), 30 if seed % 2 else -20)
        return D

    def cam(w, h, cy, size, dist=6., name=''):
        sc = bpy.context.scene; c = bpy.data.cameras.new('c'); c.sensor_fit = 'VERTICAL'; c.angle_y = 2 * math.atan(h / 2 / dist); c.clip_start = dist - .25
        o = bl.link(bpy.data.objects.new('c', c)); o.location = (0, cy, dist); sc.camera = o
        sc.render.resolution_x, sc.render.resolution_y = size; sc.cycles.samples = 64; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
        sc.cycles.transparent_max_bounces = 16; sc.view_settings.view_transform = 'Standard'
        sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.filepath = f'{DIR}/{name}.exr'
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f'{DIR}/{name}.exr'); a = np.empty(size[0] * size[1] * 4, np.float32); im.pixels.foreach_get(a)
        np.save(f'{DIR}/{name}.npy', a.reshape(size[1], size[0], 4)[::-1, :, :3])

    for name in names:
        sc = reset_(); r = np.random.default_rng(len(name) * 7 + ord(name[-1])); size = VIEWS[name]
        W, H, cy = 1.4, 2.45, 1.9
        sheer = lambda c=(.95, .9, .8), k=.25: mat(c, .9, sheer=k)
        if name == 'sheer':
            parlour(1); pendant(.3, 3.0, -2.5, 3.8, 150); curtain(-1, 1, .3, 3.5, -.15, sheer(), 9, .05)
        elif name == 'pale':
            parlour(2, (.6, .6, .55)); chandelier(0, 2.9, -2.2, 3.8, 220); curtain(-1, 1, .3, 3.5, -.15, sheer((.95, .95, .9), .3), 11, .05, seed=2)
        elif name in ('drape', 'drape2'):
            two = name == 'drape2'; parlour(3 if two else 4, (.5, .42, .34) if not two else (.45, .5, .42)); chandelier(.2, 2.9, -2.8, 3.8, 160)
            dm = mat((.08, .2, .14) if two else (.35, .07, .05), .9)
            curtain(-1.1, -.25, .3, 3.5, -.2, dm, 6, .08, tie=-1.0, seed=1); curtain(.25, 1.1, .3, 3.5, -.2, dm, 6, .08, tie=1.0, seed=2)
            curtain(-1.1, 1.1, 2.85, 3.4, -.12, dm, 12, .05, seed=3)
            if two: curtain(-1, 1, .3, 3.5, -.35, sheer(k=.5), 8, .04)
        elif name == 'blind':
            parlour(5); pendant(-.3, 3.0, -2.2, 3.8, 200); me = Mesh()
            for y in np.arange(1.3, 3.2, .06):
                with me.at(chain(move(0, y, -.1), rot('x', .6))): me.box((-.8, -.003, -.028), (.8, .003, .028))
            me.box((-.8, 1.25, -.13), (.8, 1.29, -.07)); put(me, mat((.6, .55, .45), .5))
        elif name == 'shade':
            parlour(6); pendant(.4, 2.8, -1.6, 3.8, 220)
            box((-.8, 1.7, -.1), (.8, 3.3, -.095), sheer((.85, .7, .45), .05), 0); put(Mesh().cyl((-.8, 1.7, -.1), (.8, 1.7, -.1), .015, 8), mat((.2, .12, .06)))
            put(Mesh().cyl((0, 1.55, -.1), (0, 1.7, -.1), .004, 4), mat((.1, .1, .1)))
        elif name == 'room':
            parlour(0, e=1.6); pendant(.5, 3.0, -2.0, 3.8, 120); curtain(-1.2, -.5, .3, 3.5, -.2, mat((.3, .2, .1), .9), 5, .07)
        elif name == 'lace':
            parlour(7, (.5, .45, .4)); pendant(0, 3.0, -2.5, 3.8, 160)
            curtain(-1, 1, .6, 1.9, -.12, sheer((.95, .93, .88), .4), 16, .03); curtain(-1, 1, 2.7, 3.3, -.12, sheer((.95, .93, .88), .4), 16, .03, seed=4)
        elif name == 'murk':
            room(1.8, 3.4, 4, (.5, .5, .4)); door(.6, -4); table(-.6, -3.4); tablelamp(-.6, .75, -3.4, 60, (1, .85, .5))
            box((-.8, 2.2, -.1), (.8, 3.3, -.095), sheer((.7, .65, .45), .1), 0)
        elif name == 'hall':
            W, H, cy = 2.0, 3.0, 1.5; D = 7
            room(1.2, 3.4, D, (.6, .5, .36), dado=(.2, .12, .07))
            wm = mat((.2, .11, .06), .35); me = Mesh(); run = Mesh()
            for i in range(14):
                me.box((.1, 0, -2.5 - i * .28 - .28), (1.2, (i + 1) * .19, -2.5 - i * .28), .005); run.box((.3, (i + 1) * .19, -2.5 - i * .28 - .28), (1.0, (i + 1) * .19 + .01, -2.5 - i * .28 + .01))
                me.cyl((.13, (i + 1) * .19, -2.64 - i * .28), (.13, (i + 1) * .19 + .9, -2.64 - i * .28), .018, 6)
            me.cyl((.13, 1.09, -2.64), (.13, 1.09 + 13 * .19, -2.64 - 13 * .28), .035, 8); me.box((.07, 0, -2.6), (.19, 1.25, -2.48), .01)
            put(me, wm); put(run, mat((.3, .05, .04), .9)); box((-.6, 0, -D), (.0, .01, 0), mat((.3, .05, .04), .9), 0)
            door(-.55, -D); pendant(-.2, 2.7, -2.2, 3.4, 120); lamp((-.3, 2.6, -5.5), 80)
            table(-.95, -1.6, .4, .8, .9); tablelamp(-.95, .8, -1.6, 25)
        elif name == 'frost':
            W, H, cy = 1.6, 1.6, 1.8; room(1.5, 3.2, 4, (.7, .7, .55)); lamp((.3, 2.9, -2.6), 300, (1, .95, .7), .6); lamp((-.6, 1.6, -3.2), 80, (1, .95, .7), .5); door(-.5, -4)
            box((.35, 0, -1.6), (.8, 1.5, -1.2), mat((.2, .15, .1)))
            g = mat((1, 1, .95), .4, trans=1); box((-1, .8, -.02), (1, 2.8, 0), g, 0)
        elif name in ('wire', 'factory'):
            W, H, cy = 3.2, 1.6, 2.2; D = 8
            room(4, 5, D, (.6, .55, .5), (.3, .3, .3), tex='brick_wall_09')
            col = (1, .85, .55) if name == 'wire' else (.95, 1, .7)
            for x, z in ((-1.5, -2.5), (1.2, -4.5), (-.5, -6.5), (2.5, -2)):
                me = Mesh()
                with me.at(move(x, 3.4, z)): me.lathe([(.3, 0), (.08, .18), (.05, .25)], 16); me.cyl((0, .2, 0), (0, 1.6, 0), .01, 4)
                put(me, mat((.1, .15, .1), .4)); put(Mesh().ball((x, 3.4, z), .07), mat(col, emit=20)).visible_shadow = False; lamp((x, 3.3, z), 400, col)
            im = mat((.15, .17, .16), .5, .6)
            for x in (-2.5, 0, 2.5): box((x - .12, 0, -5.1), (x + .12, 5, -4.9), im)
            box((-4, 4.2, -5.1), (4, 4.5, -4.9), im)
            for i in range(6):
                x, z = r.uniform(-3, 3), r.uniform(-7, -1.5); s = r.uniform(.5, 1.2)
                if i % 2: model('wooden_crate_02', (x, 0, z), r.uniform(0, 90), 1.6); model('wooden_crate_01', (x, .74, z), r.uniform(0, 90), 1.6)
                else: box((x - s / 2, 0, z - .4), (x + s / 2, 1.2 + s, z + .4), im, .05); put(Mesh().cyl((x, 1.2 + s, z), (x, 5, z), .08, 10), im)
            put(Mesh().cyl((-4, 3.0, -7.7), (4, 3.0, -7.7), .15, 12), im)
            if name == 'wire': box((-2, 1, -.02), (2, 3.4, 0), mat((1, 1, .95), .18, trans=1), 0)
        elif name.startswith('shop'):
            W, H, cy = 4.0, 2.0, 1.7; k = int(name[-1]); D = 4.5
            col = [(1, .75, .45), (.9, 1, .8), (1, .6, .35)][k]
            room(2.6, 3.4, D, [(.6, .5, .38), (.5, .58, .5), (.5, .3, .22)][k], dado=(.2, .12, .07))
            shelves(-2.4, 2.4, -D, (1.0, 1.5, 2.0, 2.5), r, 'goods' if k == 1 else 'bottles')
            box((-2.2, 0, -2.6), (2.2, 1.0, -2.0), mat((.2, .1, .06), .35), .02); box((-2.3, 1.0, -2.7), (2.3, 1.05, -1.9), mat((.6, .58, .5) if k != 2 else (.25, .12, .06), .25))
            for x in (-1.4, 0, 1.4): pendant(x, 2.6, -2.6 if k else -2.2, 3.4, 110, col)
            if k == 2:
                box((-2.4, 1.0, -D), (2.4, 2.9, -D + .01), mat((.8, .8, .8), .05, 1), 0)
                for x in (-1.5, -.5, .5, 1.5):
                    me = Mesh()
                    with me.at(move(x, 0, -1.5)): me.lathe([(.2, 0), (.2, .03), (.03, .08), (.03, .7), (.2, .72), (.2, .8), (0, .8)], 16)
                    put(me, mat((.3, .05, .04), .4))
            else: bottles(-1.8, -.6, 1.05, -2.3, r); model('CashRegister_01', (.9, 1.05, -2.3), 180, .8)
            if k == 0: shelves(-2.0, -.2, -.8, (.8, 1.3), r, 'goods')
        elif name == 'mirror':
            W, H, cy = 1.4, 1.4, 1.8; room(2.5, 3.5, 8, (.5, .56, .48), dado=(.7, .7, .66))
            for x in (-1.2, 1.2):
                put(Mesh().cyl((x - .6, 2.9, -4), (x + .6, 2.9, -4), .025, 8), mat((.9, 1, .95), emit=8)); lamp((x, 2.7, -4), 160, (.9, 1, .95), .5)
            lamp((0, 2.6, -1.5), 80, (.9, 1, .95), .5)
            box((-2.5, 1.3, -8), (2.5, 1.36, -7.95), mat((.4, .45, .4)))
            # a bench along the far wall, a rail of coats, a notice
            wm = mat((.25, .15, .08), .4); box((-1.6, .4, -8), (1.0, .46, -7.5), wm); box((-1.6, .6, -8), (1.0, 1.0, -7.93), wm)
            for x in (-1.5, .9): box((x - .03, 0, -7.95), (x + .03, .4, -7.55), wm)
            box((1.2, 1.8, -8), (2.3, 1.9, -7.96), wm)
            for i, c in enumerate(((.12, .1, .08), (.2, .18, .14))):
                put(Mesh().ball((1.45 + i * .55, 1.35, -7.85), .22, 16, (1, 2.4, .5)), mat(c, .9), None)
            picture(-.3, 1.9, -8, .7, .5, 4)
            model('BarberShopChair_01', (1.0, 0, -4.5), 250)
        cam(W, H, cy, size, name=name); print('rendered', name, flush=True)



def reset_():
    import bpy, bl
    sc = bl.reset(); w = sc.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
    return sc


def gather():
    from common import blur, noise, grid, ss, mix, lum, z
    from art import pack, grain
    level = {'sheer': .62, 'pale': .74, 'drape': .42, 'drape2': .45, 'blind': .45, 'shade': .5, 'room': .36, 'lace': .5, 'murk': .4, 'hall': .36, 'frost': .62, 'wire': .42, 'factory': .36, 'shop0': .4, 'shop1': .4, 'shop2': .36, 'mirror': .36}
    cells = {}
    for i, n in enumerate(VIEWS):
        a = np.load(f'{DIR}/{n}.npy'); sh = a.shape[:2]; xx, yy = grid(sh)
        a = np.minimum(a, np.percentile(a, 99.7) * 3)
        # expose so that the encoded mean lands on the level asked for
        k = 1.
        for _ in range(12):
            e = 1 - np.exp(-a * k); k *= (level[n] / max(float((lum(e) ** (1 / 2.2)).mean()), 1e-3)) ** 2.2
        e = (1 - np.exp(-a * k)) ** (1 / 2.2)
        if n == 'frost':  # an evenly lit pane, as obscured glass in a small hall is
            e = np.stack([blur(e[..., c], 14, 'nearest') for c in range(3)], -1)
            e = mix(e, np.ones_like(e) * np.array([.78, .78, .6], np.float32), .45) * (.85 + .2 * np.exp(-((xx - .5) ** 2 + (yy - .35) ** 2) * 3))[..., None]
        if n in ('pale', 'sheer'): e = .5 * e + .5 * np.sqrt(e) * np.array([1, .97, .88], np.float32)
        if n == 'mirror':  # old silvering, spotted toward the edges
            e = np.stack([blur(e[..., c], 1.5, 'nearest') for c in range(3)], -1) * np.array([.92, 1, .95], np.float32)
            rim = ss(.25, 0, np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)))
            e = e * (1 - .5 * ss(.6, .8, noise(sh, 20, 4, 4)) * rim)[..., None]
        e = e + .25 * np.stack([blur(np.maximum(e[..., c] - .7, 0), 6, 'nearest') for c in range(3)], -1)
        # grime on the glass, heavier toward the frame
        edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
        g = np.clip(z(grain('dirty_concrete', sh, px=512, off=(i * 37, i * 91))), -2, 2)
        dirt = ss(.2, 0, edge) * .35 + .05 * g + .12 * ss(.6, 1, yy)
        if n == 'frost': dirt = dirt * .4
        if n in ('wire', 'factory'):
            dirt = dirt + .2 * ss(.5, .9, noise(sh, 6, i, 4))
            X, Y = xx * sh[1], yy * sh[0]
            if n == 'wire': e = e * (1 - .25 * (((X + Y) % 14 < 1.5) | ((X - Y) % 14 < 1.5)))[..., None]
            else:
                r = np.random.default_rng(3); P = r.random((4, 6)); cell = P[(yy * 4).astype(int), (xx * 6).astype(int)]
                e = e * np.where(cell < .15, .25, .8 + .3 * cell)[..., None]
        e = e * (1 - np.clip(dirt, 0, .7))[..., None]
        cells[n] = np.clip(e, 0, 1)
    # an unlit room: the faintest of its curtains
    d = cells['drape2'][:, ::-1]; cells['dark'] = np.repeat(lum(d)[..., None], 3, -1) * np.array([.07, .08, .09], np.float32) + .02
    pack('views', cells, 1600, q=82)


if __name__ == '__main__':
    try: import bpy
    except ImportError: gather()
    else: render(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(VIEWS))
