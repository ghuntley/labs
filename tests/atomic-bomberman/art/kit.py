# Shared Blender helpers for baking Atomic Bomberman's pre-rendered sprites.
# Run with: blender -b --python tests/atomic-bomberman/art/<script>.py -- <outdir>
import bpy, bmesh, math, sys, os
from mathutils import Vector, Euler, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/art'
os.makedirs(OUT, exist_ok=True)
R = math.radians


def reset(samples=32, w=128, h=128):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.cycles.diffuse_bounces = 2
    s.cycles.glossy_bounces = 2
    s.cycles.transparent_max_bounces = 4
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    s.render.use_persistent_data = True
    world = bpy.data.worlds.new('w')
    s.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.75, 0.8, 1.0, 1)
    bg.inputs[1].default_value = 0.55
    MATS.clear()
    return s


def srgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c[:3]) + (1,)


MATS = {}


def mat(name, color, rough=0.4, metal=0.0, coat=0.0, emit=0.0, tint=False, alpha=1.0, spec=0.5):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.08
    b.inputs['Specular IOR Level'].default_value = spec
    if emit:
        b.inputs['Emission Color'].default_value = srgb(color)
        b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    m['tint'] = tint
    MATS[name] = m
    return m


def noisy(name, c1, c2, scale=6, rough=0.6, bump=0.3, kind='noise', detail=4, metal=0.0, stretch=(1, 1, 1), c3=None):
    """Procedural two-tone material with bump."""
    m = mat(name, c1, rough, metal)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = stretch
    nt.links.new(tc.outputs['Object'], mp.inputs[0])
    if kind == 'voronoi':
        tx = nt.nodes.new('ShaderNodeTexVoronoi')
        tx.feature = 'DISTANCE_TO_EDGE'
        out = tx.outputs['Distance']
    elif kind == 'wave':
        tx = nt.nodes.new('ShaderNodeTexWave')
        tx.inputs['Distortion'].default_value = 6
        tx.inputs['Detail'].default_value = detail
        out = tx.outputs['Fac']
    elif kind == 'brick':
        tx = nt.nodes.new('ShaderNodeTexBrick')
        tx.inputs['Color1'].default_value = srgb(c1)
        tx.inputs['Color2'].default_value = srgb(c2)
        tx.inputs['Mortar'].default_value = srgb(c3 or '#302018')
        tx.inputs['Mortar Size'].default_value = 0.03
        mp.inputs['Rotation'].default_value = (R(90), 0, 0)
        out = tx.outputs['Fac']
    else:
        tx = nt.nodes.new('ShaderNodeTexNoise')
        tx.inputs['Detail'].default_value = detail
        out = tx.outputs['Fac']
    tx.inputs['Scale'].default_value = scale
    nt.links.new(mp.outputs[0], tx.inputs['Vector'])
    if kind == 'brick':
        nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    else:
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.0 if kind == 'voronoi' else 0.3
        ramp.color_ramp.elements[1].position = 0.12 if kind == 'voronoi' else 0.7
        ramp.color_ramp.elements[0].color = srgb(c1)
        ramp.color_ramp.elements[1].color = srgb(c2)
        nt.links.new(out, ramp.inputs[0])
        nt.links.new(ramp.outputs[0], b.inputs['Base Color'])
    if bump:
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.invert = kind == 'brick'
        nt.links.new(out, bp.inputs['Height'])
        nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


def _finish(o, m, parent=None, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), smooth=True):
    if m is not None:
        o.data.materials.append(m)
    if smooth and o.type == 'MESH':
        for p in o.data.polygons:
            p.use_smooth = True
    o.parent = parent
    o.location = loc
    o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    o.rotation_euler = [R(a) for a in rot]
    return o


def empty(name='e', parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    return _finish(o, None, parent, loc, (1, 1, 1), rot)


def _obj(bm, name='m'):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def ball(m, loc=(0, 0, 0), s=1, rot=(0, 0, 0), parent=None, seg=32):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg // 2), radius=1)
    return _finish(_obj(bm), m, parent, loc, s, rot)


def ico(m, loc=(0, 0, 0), s=1, rot=(0, 0, 0), parent=None, sub=2, smooth=False, jitter=0, seed=0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    if jitter:
        import random
        rnd = random.Random(seed)
        for v in bm.verts:
            v.co *= 1 + rnd.uniform(-jitter, jitter)
    return _finish(_obj(bm), m, parent, loc, s, rot, smooth)


def box(m, loc=(0, 0, 0), s=(1, 1, 1), rot=(0, 0, 0), parent=None, bevel=0.1, seg=3):
    """Box of full size s with bevelled edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    o = _obj(bm)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL')
        md.width = bevel
        md.segments = seg
        wn = o.modifiers.new('n', 'WEIGHTED_NORMAL')
        wn.keep_sharp = True
    return _finish(o, m, parent, loc, (1, 1, 1), rot, bool(bevel))


def cyl(m, loc=(0, 0, 0), r=0.5, h=1, rot=(0, 0, 0), parent=None, r2=None, seg=32, bevel=0.0, s=(1, 1, 1), smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = _obj(bm)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL')
        md.width = bevel
        md.segments = 3
        md.limit_method = 'ANGLE'
        o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return _finish(o, m, parent, loc, s, rot, smooth)


def torus(m, loc=(0, 0, 0), r=0.5, t=0.1, rot=(0, 0, 0), parent=None, s=(1, 1, 1)):
    bm = bmesh.new()
    A, B = 40, 12
    vs = [[bm.verts.new(((r + t * math.cos(b * 2 * math.pi / B)) * math.cos(a * 2 * math.pi / A),
                         (r + t * math.cos(b * 2 * math.pi / B)) * math.sin(a * 2 * math.pi / A),
                         t * math.sin(b * 2 * math.pi / B))) for b in range(B)] for a in range(A)]
    for a in range(A):
        for b in range(B):
            bm.faces.new((vs[a][b], vs[(a + 1) % A][b], vs[(a + 1) % A][(b + 1) % B], vs[a][(b + 1) % B]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _finish(_obj(bm), m, parent, loc, s, rot)


def tube(m, pts, r=0.05, parent=None, loc=(0, 0, 0), taper=None):
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 4
    cu.use_fill_caps = True
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
        if taper:
            sp.points[i].radius = taper[i]
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(pts))
    o = bpy.data.objects.new('tube', cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(m)
    return _finish(o, m=None, parent=parent, loc=loc)


def lathe(m, prof, loc=(0, 0, 0), parent=None, seg=40, s=(1, 1, 1), rot=(0, 0, 0)):
    """Revolve a list of (radius, z)."""
    bm = bmesh.new()
    rings = []
    for r, z in prof:
        rings.append([bm.verts.new((r * math.cos(a * 2 * math.pi / seg), r * math.sin(a * 2 * math.pi / seg), z)) for a in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('lathe')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('lathe', me)
    bpy.context.scene.collection.objects.link(o)
    return _finish(o, m, parent, loc, s, rot)


def extrude(m, pts, depth=0.2, loc=(0, 0, 0), rot=(90, 0, 0), parent=None, bevel=0.03, s=1):
    """Extrude a 2D outline. Default rotation stands it up facing -Y."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -depth / 2)) for x, y in pts]
    f = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, depth))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('ex')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('ex', me)
    bpy.context.scene.collection.objects.link(o)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL')
        md.width = bevel
        md.segments = 3
        md.limit_method = 'ANGLE'
        o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return _finish(o, m, parent, loc, s, rot, bool(bevel))


def text(m, body, size=1, depth=0.1, loc=(0, 0, 0), rot=(90, 0, 0), parent=None, font=None, bevel=0.02):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = body
    cu.size = size
    cu.extrude = depth
    cu.bevel_depth = bevel
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    if font:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(m)
    return _finish(o, None, parent, loc, (1, 1, 1), rot)


def light(kind='SUN', energy=3, rot=(50, 0, -35), color=(1, 1, 1), loc=(0, 0, 5), size=1.0, angle=8):
    d = bpy.data.lights.new('l', kind)
    d.energy = energy
    d.color = color
    if kind == 'SUN':
        d.angle = R(angle)
    elif kind == 'AREA':
        d.size = size
    o = bpy.data.objects.new('l', d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = [R(a) for a in rot]
    return o


def studio(key=3.2, rim=2.5, fill=0.8):
    light('SUN', key, (48, 0, -38), (1, 0.96, 0.9), angle=10)
    light('SUN', rim, (-60, 0, 30), (0.75, 0.85, 1.0), angle=15)
    light('SUN', fill, (70, 0, 60), (0.9, 0.9, 1.0), angle=30)


def camera(elev=35, scale=2.0, target=(0, 0, 0.5), azim=0):
    d = bpy.data.cameras.new('c')
    d.type = 'ORTHO'
    d.ortho_scale = scale
    d.clip_end = 200
    o = bpy.data.objects.new('c', d)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    e, a = R(elev), R(azim)
    dirv = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    o.location = Vector(target) + dirv * 30
    o.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
    return o


def render(name):
    s = bpy.context.scene
    s.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)


def clear(keep=()):
    for o in list(bpy.data.objects):
        if o.type not in ('LIGHT', 'CAMERA') and o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)


def mask_setup():
    """Write a 'mask' AOV (1 on tintable materials) beside each render."""
    s = bpy.context.scene
    vl = bpy.context.view_layer
    a = vl.aovs.add()
    a.name = 'mask'
    a.type = 'VALUE'
    for m in MATS.values():
        n = m.node_tree.nodes.new('ShaderNodeOutputAOV')
        n.aov_name = 'mask'
        n.inputs['Value'].default_value = 1.0 if m.get('tint') else 0.0
    ng = bpy.data.node_groups.new('comp', 'CompositorNodeTree')
    s.compositing_node_group = ng
    rl = ng.nodes.new('CompositorNodeRLayers')
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    go = ng.nodes.new('NodeGroupOutput')
    ng.links.new(rl.outputs['Image'], go.inputs[0])
    fo = ng.nodes.new('CompositorNodeOutputFile')
    fo.directory = OUT
    fo.format.media_type = 'IMAGE'
    fo.format.file_format = 'PNG'
    fo.format.color_mode = 'BW'
    fo.save_as_render = False
    fo.file_output_items.new('FLOAT', 'mask')
    ng.links.new(rl.outputs['mask'], fo.inputs[0])
    return fo
