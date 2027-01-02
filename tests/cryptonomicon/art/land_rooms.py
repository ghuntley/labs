# Renders the rooms and shops seen through windows. Each is a box of known size, furnished
# with scanned props and lit in Cycles, photographed from a fixed eye so that the window
# shader can reproject the picture with parallax.
#   blender -b --python land_rooms.py -- <work dir> <out dir> [names...]
import bpy, sys, os, math, random, json
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
work, out = args[:2]; only = args[2:]
os.makedirs(out, exist_ok=True)
W, H, D, EYE = 3.2, 3.0, 3.6, 3.2  # must match js/gfx/land/windows.js
R = random.Random(1); U = R.uniform
MATS, LIB = {}, {}

def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); LIB.clear()
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5
    sc.render.resolution_x = sc.render.resolution_y = 512; sc.render.pixel_aspect_x = W / H
    sc.view_settings.view_transform = 'Standard'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.02, .02, .02, 1)
    cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'HORIZONTAL'; cam.angle = 2 * math.atan(W / 2 / EYE); cam.clip_start = EYE - .05
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (0, -EYE, H / 2); co.rotation_euler = (math.pi / 2, 0, 0)
    return sc

def mat(tex=None, col=(1, 1, 1), rough=.6, scale=1.0, metal=0, emit=0, alpha=1):
    k = (tex, col, rough, scale, metal, emit, alpha)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    if tex:
        tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3
        nt.links.new(tc.outputs['Object'], mp.inputs[0])
        im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(f'{work}/tex/{tex}_c.jpg', check_existing=True); im.projection = 'BOX'; im.projection_blend = .2
        nt.links.new(mp.outputs[0], im.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        nt.links.new(im.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*col, 1); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    MATS[k] = m; return m

def link(o, m=None):
    if m: o.data.materials.append(m)
    return o
def box(m, w, d, h, x, y, z, rz=0, rx=0, bev=.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2)); o = bpy.context.object; o.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True); o.rotation_euler = (rx, 0, rz)
    if bev and min(w, d, h) > .03: md = o.modifiers.new('b', 'BEVEL'); md.width = min(bev, min(w, d, h) / 3); md.segments = 2
    return link(o, m)
def cyl(m, r, h, x, y, z, r2=None, n=20, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z + h / 2), rotation=rot)
    o = bpy.context.object; bpy.ops.object.shade_smooth(); return link(o, m)
def ball(m, r, x, y, z, s=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=16, ring_count=10); o = bpy.context.object; o.scale = s; bpy.ops.object.shade_smooth(); return link(o, m)

def prop(name, x, y, z=0, rz=0, h=None, s=1.0, w=None):
    """A scanned prop standing at x,y,z; h or w fits its height or width."""
    if name not in LIB:
        k = name if os.path.isdir(f'{work}/models/{name}') else 'f_' + name
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{work}/models/{k}/{k}.gltf')
        new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
        lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
        col = bpy.data.collections.new(name); col.instance_offset = ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)
        for o in new:
            for c in o.users_collection: c.objects.unlink(o)
            col.objects.link(o)
        LIB[name] = (col, hi - lo)
    col, size = LIB[name]
    if h: s = h / size.z
    if w: s = w / size.x
    e = bpy.data.objects.new(name, None); e.instance_type = 'COLLECTION'; e.instance_collection = col
    e.location = (x, y, z); e.rotation_euler = (0, 0, rz); e.scale = (s, s, s); bpy.context.scene.collection.objects.link(e)
    return size.z * s

def light(x, y, z, power, col=(1, .78, .55), size=.3, kind='POINT'):
    L = bpy.data.lights.new('l', kind); L.energy = power; L.color = col
    if kind == 'AREA': L.size = size
    else: L.shadow_soft_size = size
    o = bpy.data.objects.new('l', L); o.location = (x, y, z); bpy.context.scene.collection.objects.link(o); return o

def shell(wall, floor, ceil=None, skirt=None):
    ceil = ceil or mat('ceiling', (1, .97, .92), .8, .5)
    box(floor, W + .4, D + .4, .1, 0, D / 2, -.1, bev=0); box(ceil, W + .4, D + .4, .1, 0, D / 2, H, bev=0)
    box(wall, W + .4, .1, H, 0, D + .05, 0, bev=0)
    for s in (-1, 1): box(wall, .1, D, H, s * (W / 2 + .05), D / 2, 0, bev=0)
    if skirt:
        box(skirt, W, .03, .15, 0, D - .01, 0)
        for s in (-1, 1): box(skirt, .03, D, .15, s * (W / 2 - .01), D / 2, 0)

def door(m, x, frame=None):
    frame = frame or m
    box(frame, 1.05, .06, 2.2, x, D - .03, 0); box(m, .88, .08, 2.1, x, D - .04, 0)
    for z in (.25, 1.15): box(m, .6, .1, .7, x, D - .05, z)
    ball(mat(None, (.8, .6, .3), .3, metal=1), .03, x + .33, D - .12, 1.0)

def pendant(x, y, z, power=60, col=(1, .75, .5), shade=(.9, .8, .6)):
    cyl(mat(None, (.05, .05, .05)), .008, H - z, x, y, z)
    cyl(mat(None, shade, .6, emit=2.5), .22, .22, x, y, z - .2, r2=.1)
    light(x, y, z - .35, power, col, .1)

def shelves(m, x, y, w, h, n, d=.4, z0=.1):
    for s in (-1, 1): box(m, .05, d, h, x + s * w / 2, y, 0)
    zs = [z0 + i * (h - z0) / n for i in range(n + 1)]
    for z in zs: box(m, w, d, .04, x, y, z)
    return [z + .04 for z in zs[:-1]]

def row(x0, x1, step, fn):
    x = x0
    while x < x1: x += fn(x) or step

PAL = [(.5, .08, .05), (.08, .2, .4), (.7, .5, .1), (.1, .3, .15), (.8, .75, .65), (.3, .12, .05), (.6, .25, .05), (.15, .15, .18)]
def goods(x0, x1, y, z, kind, hmax=.4):
    x = x0 + .03
    while x < x1 - .1:
        c = R.choice(PAL)
        if kind == 'tins':
            r = U(.04, .07); h = U(.1, .2); m = mat(None, c, .35, metal=.3)
            for i in range(R.randint(1, 2)):
                if (i + 1) * h < hmax: cyl(m, r, h, x + r, y, z + i * h, n=14); cyl(mat(None, (.8, .75, .6), .6), r * 1.01, h * .5, x + r, y, z + i * h + h * .25, n=14)
            x += r * 2 + .015
        elif kind == 'jars':
            r = U(.06, .1); h = U(.15, .3); m = mat(None, R.choice([(.35, .18, .08), (.1, .15, .3), (.7, .68, .6), (.2, .3, .25)]), .2)
            ball(m, r, x + r, y, z + h * .45, (1, 1, h * .5 / r)); cyl(m, r * .5, h * .2, x + r, y, z + h * .85); cyl(mat(None, (.5, .05, .03), .8), r * .6, .03, x + r, y, z + h)
            x += r * 2 + .02
        elif kind == 'bottles':
            r = .04; h = U(.22, .32); m = mat(None, R.choice([(.1, .25, .08), (.3, .12, .03), (.5, .5, .45), (.25, .03, .03)]), .1)
            cyl(m, r, h * .65, x + r, y, z, n=12); cyl(m, r, h * .15, x + r, y, z + h * .65, r2=.015, n=12); cyl(m, .015, h * .2, x + r, y, z + h * .8, n=8)
            cyl(mat(None, (.85, .8, .65), .7), r * 1.02, h * .25, x + r, y, z + h * .2, n=12); x += .1
        elif kind == 'bolts':
            r = .07; m = mat(R.choice(['satin', 'velvet', 'jacquard', 'linen']), tuple(min(1, v * 1.6 + .15) for v in c), .5, 2)
            for i in range(2):
                o = cyl(m, r, .5, x + r, y, z + r - .25 + i * .13, rot=(math.pi / 2, 0, 0), n=12)
            x += .145
        elif kind == 'books':
            t = U(.03, .07); h = U(.2, .3); box(mat(None, tuple(v * .6 for v in c), .6), t, .18, h, x + t / 2, y, z, bev=0); x += t + .004
        elif kind == 'boxes':
            w = U(.15, .35); h = min(hmax, U(.15, .35)); m = mat(None, tuple(min(1, v * 1.3 + .1) for v in c), .4)
            box(m, w, .25, h, x + w / 2, y, z); box(mat(None, (.9, .9, .85), .4), w * .7, .01, h * .4, x + w / 2, y - .126, z + h * .35, bev=0)
            box(mat(None, R.choice(PAL), .4), w * .5, .012, h * .12, x + w / 2, y - .128, z + h * .15, bev=0); x += w + .02
        elif kind == 'packets':
            w = U(.08, .14); h = U(.12, .22); m = mat(None, tuple(min(1, v * 1.4 + .1) for v in c), .35)
            for i in range(R.randint(2, 4)):
                if x + w > x1: break
                box(m, w, .12, h, x + w / 2, y, z, bev=0); box(mat(None, (.9, .88, .8), .4), w * .8, .01, h * .3, x + w / 2, y - .062, z + h * .4, bev=0); x += w + .01
            x += .02

def counter(m, x, y, w=2.2, top=None):
    box(m, w, .6, .95, x, y, 0); box(top or m, w + .08, .68, .05, x, y, .95)
    for i in range(int(w / .55)): box(m, .42, .03, .6, x - w / 2 + .3 + i * .55, y - .31, .18)

def drawers(m, x, y, w, h, nx, nz):
    box(m, w, .4, h, x, y, 0); br = mat(None, (.8, .6, .3), .3, metal=1); lab = mat(None, (.8, .72, .55), .8)
    for i in range(nx):
        for j in range(nz):
            cx, cz = x - w / 2 + (i + .5) * w / nx, .5 + j * (h - .5) / nz
            box(m, w / nx - .03, .03, (h - .5) / nz - .03, cx, y - .21, cz); box(lab, .08, .01, .05, cx, y - .228, cz + .1, bev=0); ball(br, .015, cx, y - .235, cz + .05)

ROOMS = {}
def room(fn): ROOMS[fn.__name__] = fn; return fn
WOOD = lambda c=(1, 1, 1): mat('walnut', c, .4, .8)
PAPER = lambda c=(1, 1, 1): mat('wallpaper', c, .8, .5)
FLOOR = lambda: mat('oldfloor', (1, 1, 1), .5, .5)

# ---- homes and offices
@room
def parlour():
    shell(PAPER((.9, .75, .6)), FLOOR(), skirt=WOOD()); door(WOOD(), .9)
    prop('ArmChair_01', -.7, 2.4, rz=.5); prop('side_table_01', .1, 2.9); prop('fancy_picture_frame_01', -.7, D - .03, 1.4, h=.8)
    prop('ceramic_vase_01', .1, 2.9, .55, h=.35); prop('potted_plant_02', -1.25, 1.4, h=1.2); prop('ArmChair_01', .9, 1.9, rz=-.9); box(mat('jacquard', (.8, .4, .3), .9, 1), 2, 1.6, .01, -.2, 2, 0, bev=0); pendant(0, 1.8, 2.5)
@room
def tearoom():
    shell(PAPER((1, .9, .75)), FLOOR(), skirt=WOOD((.6, .4, .3)))
    prop('chinese_cabinet', -.8, D - .35, h=2.1); prop('chinese_screen_panels', .8, D - .3, h=1.9)
    prop('chinese_tea_table', 0, 2.0, h=.6); prop('chinese_armchair', -1.0, 1.9, rz=1.2); prop('chinese_armchair', 1.0, 1.9, rz=-1.2)
    prop('antique_ceramic_vase_01', 0, 2.0, .6, h=.4)
    ball(mat(None, (1, .3, .1), .6, emit=3), .22, 0, 1.8, 2.4, (1, 1, .85)); cyl(mat(None, (.05, .05, .05)), .008, .5, 0, 1.8, 2.55); light(0, 1.6, 2.1, 70, (1, .6, .35))
@room
def salon():
    shell(PAPER((.6, .75, .65)), FLOOR(), skirt=WOOD())
    prop('Sofa_01', 0, D - .6); prop('fancy_picture_frame_02', 0, D - .03, 1.3, h=.9); prop('vintage_grandfather_clock_01', -1.25, D - .3)
    prop('potted_plant_02', 1.2, 2.6, h=1.3); prop('Chandelier_03', 0, 1.8, 2.2, h=.8); light(0, 1.8, 2.2, 80)
    box(mat('velvet', (.7, .3, .3), .9, 1), 2.2, 1.8, .01, 0, 2, 0, bev=0)
@room
def bedroom():
    shell(PAPER((.85, .8, .9)), FLOOR(), skirt=WOOD())
    box(WOOD(), 1.5, 2, .4, -.6, 2.5, 0); box(WOOD(), 1.5, .08, 1.2, -.6, D - .06, 0); box(mat('jacquard', (.9, .8, .7), .9, 1.5), 1.45, 1.95, .22, -.6, 2.5, .4, bev=.08)
    box(mat('linen', (1.6, 1.6, 1.6), .9, 2), 1.0, .4, .14, -.6, 3.2, .6, bev=.06)
    prop('drawer_cabinet', .95, D - .3, h=1.0); prop('fancy_picture_frame_01', .95, D - .03, 1.4, h=.6)
    cyl(mat(None, (1, .8, .55), .6, emit=3), .16, .22, .95, D - .3, 1.2, r2=.1); cyl(WOOD(), .03, .2, .95, D - .3, 1.0); light(.9, D - .6, 1.4, 45); light(0, 1.2, 2.6, 25)
@room
def office40():
    shell(PAPER((.8, .85, .75)), FLOOR(), skirt=WOOD())
    box(WOOD((.8, .7, .6)), W, .04, 1.1, 0, D - .02, 0)
    for i in range(3):
        g = mat(None, (.25, .3, .25), .5, metal=.3); box(g, .45, .6, 1.35, -1.2 + i * .48, D - .35, 0)
        for j in range(4): box(g, .4, .02, .28, -1.2 + i * .48, D - .66, .08 + j * .32); box(mat(None, (.7, .7, .7), .3, metal=1), .12, .03, .02, -1.2 + i * .48, D - .68, .22 + j * .32)
    door(WOOD(), .9); box(WOOD(), 1.5, .8, .05, .2, 1.7, .72); box(WOOD(), .45, .7, .72, -.3, 1.7, 0); box(WOOD(), .45, .7, .72, .7, 1.7, 0)
    box(mat(None, (.03, .03, .03), .3), .4, .35, .18, .2, 1.7, .77); box(mat(None, (.9, .9, .85)), .3, .22, .06, -.3, 1.6, .77)
    pendant(.2, 1.7, 2.3, 70, shade=(.3, .6, .35))
@room
def colonial():
    shell(mat('whitewood', (1, .95, .85), .7, .5), FLOOR(), ceil=WOOD((.7, .6, .5)))
    for i in range(5): box(WOOD((.6, .5, .4)), W, .15, .15, 0, .4 + i * .75, H - .15)
    prop('GothicCabinet_01', -.7, D - .4, h=2.1); prop('ClassicConsole_01', .8, D - .3, w=1.2); prop('ceramic_vase_03', .8, D - .3, .95, h=.4)
    prop('fancy_picture_frame_02', .8, D - .03, 1.5, h=.8); prop('Rockingchair_01', .3, 1.8, rz=-.5); prop('potted_plant_04', -.9, 1.6, h=.9)
    pendant(0, 1.8, 2.4, 70)
@room
def office90():
    shell(mat('ceiling', (.9, .92, .9), .8, .5), mat('hessian', (.4, .45, .5), .9, 1))
    for x in (-.8, .8):
        for y in (1.2, 2.6): box(mat(None, (.9, .97, 1), .5, emit=6), 1.2, .3, .03, x, y, H - .03, bev=0); light(x, y, H - .2, 45, (.9, .97, 1), 1, 'AREA')
    for x, y in ((-.7, 2.9), (.7, 1.7)):
        prop('metal_office_desk', x, y, w=1.5); box(mat(None, (.75, .72, .65), .5), .4, .4, .36, x, y, .78); box(mat(None, (.3, .6, .9), .3, emit=2), .32, .01, .25, x, y - .205, .84, bev=0)
        prop('SchoolChair_01', x + .2, y - .7, rz=2.8)
    for i in range(3): box(mat(None, (.6, .6, .58), .5, metal=.3), .45, .6, 1.3, .5 + i * .46 - .2, D - .3, 0)
    prop('potted_plant_02', -1.2, 1.2, h=1.4)
@room
def flat90():
    shell(mat('ceiling', (.95, .9, .85), .8, .5), mat('ply', (1, .9, .8), .4, .5))
    prop('Sofa_01', -.5, D - .6); box(mat('ply', (.6, .45, .35), .5), 1.1, .45, .5, 1.0, D - .3, 0); prop('television_02', 1.0, D - .3, .5, h=.5)
    prop('fancy_picture_frame_01', -.5, D - .03, 1.4, h=.7); prop('potted_plant_02', -1.25, 1.3, h=1.3)
    cyl(mat(None, (.1, .1, .1), .4, metal=1), .015, 1.5, .45, D - .3, 0); cyl(mat(None, (1, .85, .65), .6, emit=3), .2, .25, .45, D - .3, 1.45, r2=.14); light(.45, D - .6, 1.7, 50); light(0, 1.5, 2.7, 30)

# ---- shops
@room
def herbalist():
    shell(WOOD((.7, .55, .45)), FLOOR(), ceil=WOOD((.5, .4, .3)))
    drawers(WOOD((.8, .5, .35)), 0, D - .2, 3.1, 2.5, 10, 8)
    for x in (-1, -.3, .4, 1.1): goods(x - .3, x + .3, D - .2, 2.5, 'jars')
    counter(WOOD((.7, .45, .3)), 0, 1.6, 2.6); goods(-1.2, -.3, 1.6, 1.0, 'jars'); prop('brass_pot_01', .7, 1.6, 1.0, h=.3)
    for s in (-1, 1): ball(mat(None, (1, .25, .08), .6, emit=3), .2, s * .8, 1.0, 2.45, (1, 1, .85)); light(s * .8, 1.0, 2.1, 60, (1, .65, .4))
@room
def silk():
    shell(PAPER((1, .85, .7)), FLOOR())
    for z in shelves(WOOD(), 0, D - .25, 3.1, 2.6, 6, .5): goods(-1.5, 1.5, D - .25, z, 'bolts')
    counter(WOOD(), .3, 1.5, 2.0)
    for i in range(5): box(mat('satin', tuple(min(1, v * 1.6 + .15) for v in PAL[i]), .4, 2), .5, .35, .08, -.3 + (i % 3) * .55, 1.5, 1.0 + (i // 3) * .08)
    for i, c in enumerate(PAL[:4]): box(mat('satin', tuple(min(1, v * 1.6 + .15) for v in c), .35, 1.5), .5, .02, 1.9, -1.3 + i * .12, .6 + i * .5, .7, rz=1.2)
    pendant(-.6, 1.4, 2.5, 60); pendant(.7, 2.2, 2.5, 60)
@room
def grocer():
    shell(PAPER((.95, .9, .8)), FLOOR())
    for i, z in enumerate(shelves(WOOD((1, .9, .8)), 0, D - .22, 3.1, 2.5, 5)): goods(-1.5, 1.5, D - .25, z, ['tins', 'bottles', 'tins', 'jars', 'packets'][i])
    counter(WOOD(), -.6, 1.7, 1.6, mat('marble', (1, 1, 1), .3)); prop('CashRegister_01', -.9, 1.7, 1.0, h=.45)
    for i, f in enumerate(['food_apple_01', 'lemon', 'food_pears_asian_01']):
        x = .6 + (i % 2) * .6; z = .3 + (i // 2) * .45; y = 1.0 + (i // 2) * .5
        box(mat('ply', (.8, .7, .6), .8), .55, .45, z + .15, x, y, 0)
        for a in range(5):
            for b in range(4): prop(f, x - .2 + a * .1, y - .15 + b * .1, z + .15, rz=U(0, 6), h=.1)
    prop('bananas', -.2, 1.7, 1.0, h=.2); pendant(0, 1.5, 2.5, 90)
@room
def teahouse():
    shell(mat('boards', (1.3, 1.1, 1), .7, .5), FLOOR(), ceil=WOOD((.5, .4, .3)))
    for i, z in enumerate(shelves(WOOD(), 0, D - .2, 3.0, 2.3, 4)): goods(-1.45, 1.45, D - .2, z, 'jars' if i % 2 else 'tins')
    for x, y in ((-.8, 1.3), (.8, 2.0)):
        cyl(WOOD(), .5, .05, x, y, .72, n=24); cyl(WOOD(), .06, .72, x, y, 0)
        prop('stool', x - .1, y - .7, h=.45); prop('stool', x + .65, y + .1, h=.45)
        ball(mat(None, (.8, .8, .85), .2), .09, x, y, .85); [cyl(mat(None, (.85, .85, .9), .2), .035, .05, x + dx, y + .2, .77) for dx in (-.2, .2)]
        ball(mat(None, (1, .5, .2), .6, emit=3), .2, x, y, 2.4); light(x, y, 2.05, 60, (1, .7, .45))
@room
def curio():
    shell(PAPER((.8, .6, .5)), FLOOR())
    prop('chinese_cabinet', 0, D - .35, h=2.3); prop('vintage_grandfather_clock_01', -1.25, D - .3); prop('GothicCabinet_01', 1.1, D - .4, h=1.9)
    box(WOOD(), 2.4, .6, .8, 0, 1.2, 0); box(mat('velvet', (.6, .1, .1), .9), 2.4, .6, .02, 0, 1.2, .8, bev=0)
    for i, (n, h) in enumerate([('antique_ceramic_vase_01', .5), ('brass_vase_01', .45), ('mantel_clock_01', .3), ('ceramic_vase_01', .4), ('brass_pot_01', .25)]): prop(n, -.95 + i * .48, 1.2, .82, h=h)
    prop('Chandelier_03', 0, 1.6, 2.2, h=.8); light(0, 1.4, 2.1, 100)
@room
def bakery():
    shell(mat('whitewood', (1, .95, .9), .6, .5), mat('terrazzo', (1, 1, 1), .4, .5))
    crust = mat(None, (.55, .3, .1), .6)
    for z in shelves(mat('ply', (1, .9, .8), .6), 0, D - .22, 3.0, 2.2, 4):
        x = -1.35
        while x < 1.4: ball(crust, .1, x, D - .25, z + .07, (1.3, 1, .7)); x += .28
    counter(mat('whitewood', (.5, .7, .6), .5), 0, 1.3, 2.8, mat('marble', (1, 1, 1), .3))
    for i in range(12): prop(R.choice(['croissant', 'hamburger_buns']), -1.2 + i * .22, 1.2 + (i % 2) * .2, 1.0, rz=U(0, 6), w=.18)
    for i in range(3): prop('basket2', -1 + i, 2.4, h=.5)
    pendant(-.7, 1.5, 2.5, 70); pendant(.7, 1.5, 2.5, 70)
@room
def electronics():
    shell(mat('ceiling', (.9, .9, .92), .8, .5), mat('terrazzo', (1, 1, 1), .3, .5))
    for y in (.8, 2, 3): box(mat(None, (.95, .98, 1), .5, emit=8), 2.6, .15, .03, 0, y, H - .03, bev=0); light(0, y, H - .2, 70, (.95, .98, 1), 1.5, 'AREA')
    st = mat(None, (.7, .7, .72), .4, metal=.5)
    for i, z in enumerate(shelves(st, 0, D - .25, 3.1, 2.4, 4, .5)):
        if i in (1, 2):
            for j in range(5):
                x = -1.2 + j * .6; box(mat(None, (.08, .08, .09), .4), .52, .4, .42, x, D - .3, z); box(mat(None, R.choice([(.3, .6, 1), (.9, .5, .3), (.4, .9, .6), (.8, .8, 1)]), .3, emit=2.5), .4, .01, .3, x, D - .505, z + .07, bev=0)
        else: goods(-1.5, 1.5, D - .3, z, 'boxes', .5)
    box(mat(None, (.85, .85, .85), .4), 2.2, .7, .8, 0, 1.3, 0)
    for i in range(4): prop('boombox', -.8 + i * .53, 1.3, .8, w=.45)
    for i in range(6): box(mat(None, R.choice(PAL), .4), .3, .3, .25 * (1 + i % 3), -1.35 + (i % 2) * 2.7, .6 + (i // 2) * .4, 0)
@room
def mart():
    shell(mat('ceiling', (1, 1, 1), .8, .5), mat('terrazzo', (1.1, 1.1, 1.1), .3, .5))
    for y in (.8, 2, 3): box(mat(None, (1, 1, .95), .5, emit=8), 2.6, .15, .03, 0, y, H - .03, bev=0); light(0, y, H - .2, 70, (1, 1, .95), 1.5, 'AREA')
    box(mat(None, (.9, .95, 1), .5, emit=1.5), 3.1, .05, 2.1, 0, D - .05, .1, bev=0)
    st = mat(None, (.8, .8, .8), .4)
    for z in (.3, .7, 1.1, 1.5): box(st, 3.1, .3, .03, 0, D - .25, z); goods(-1.5, 1.5, D - .25, z + .03, 'bottles')
    for z in shelves(st, .5, 1.6, 1.8, 1.4, 3, .5): goods(-.38, 1.38, 1.5, z, 'packets')
    box(st, .8, .6, .95, -1.1, 1.2, 0); goods(-1.45, -.75, 1.1, .95, 'packets')

if __name__ == '__main__':
    for i, (n, fn) in enumerate(ROOMS.items()):
        if only and n not in only: continue
        R.seed(i + 3); sc = scene(); fn()
        light(0, -.5, 2.2, 25, (1, .95, .9), 2, 'AREA').rotation_euler = (math.pi / 2, 0, 0)
        sc.render.filepath = f'{out}/{i:02d}_{n}.png'; bpy.ops.render.render(write_still=True)
    json.dump(list(ROOMS), open(f'{out}/rooms.json', 'w'))
