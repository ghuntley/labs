# Blender helpers for baking Mindforge's pre-rendered sprites.
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else '/tmp/art'
os.makedirs(OUT, exist_ok=True)
rad = math.radians
TILT = 38  # degrees from vertical
K = math.sin(rad(TILT))
MATS = {}
ROOT = None


def srgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c[:3]) + (1,)


def reset(samples=48):
    global ROOT
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.cycles.diffuse_bounces = 2
    s.cycles.glossy_bounces = 2
    s.cycles.transparent_max_bounces = 6
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Filmic' if 'Filmic' in [i.identifier for i in s.view_settings.bl_rna.properties['view_transform'].enum_items] else 'AgX'
    try:
        s.view_settings.view_transform = 'Khronos PBR Neutral'
    except Exception:
        pass
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    # gradient sky so metals have something to reflect
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = srgb('#1a1c2c')
    ramp.color_ramp.elements[1].position = 0.8; ramp.color_ramp.elements[1].color = srgb('#c8d4ff')
    bg.inputs[1].default_value = 0.7
    ROOT = None
    return s


def mat(name, color, rough=0.45, metal=0.0, emit=0.0, grime=0.0, coat=0.0, alpha=1.0, panel=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = srgb(color)
        b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    if grime:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9; nz.inputs['Detail'].default_value = 6
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        c = srgb(color)
        ramp.color_ramp.elements[0].position = 0.3
        ramp.color_ramp.elements[0].color = tuple(v * (1 - grime) for v in c[:3]) + (1,)
        ramp.color_ramp.elements[1].position = 0.62
        ramp.color_ramp.elements[1].color = c
        nt.links.new(nz.outputs['Fac'], ramp.inputs[0])
        height = nz.outputs['Fac']
        colr = ramp.outputs[0]
        if panel:
            # tri-planar-ish panel seams from a brick texture on a skewed mapping
            mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0.0, 0.0, 0.0)
            geo = nt.nodes.new('ShaderNodeNewGeometry')
            vm = nt.nodes.new('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'
            sx = nt.nodes.new('ShaderNodeSeparateXYZ'); cx = nt.nodes.new('ShaderNodeCombineXYZ')
            nt.links.new(geo.outputs['Position'], sx.inputs[0])
            a1 = nt.nodes.new('ShaderNodeMath'); a1.operation = 'MULTIPLY_ADD'; a1.inputs[1].default_value = 0.7
            nt.links.new(sx.outputs['Z'], a1.inputs[0]); nt.links.new(sx.outputs['Y'], a1.inputs[2])
            a2 = nt.nodes.new('ShaderNodeMath'); a2.operation = 'MULTIPLY_ADD'; a2.inputs[1].default_value = 0.6
            nt.links.new(sx.outputs['Z'], a2.inputs[0]); nt.links.new(sx.outputs['X'], a2.inputs[2])
            nt.links.new(a2.outputs[0], cx.inputs['X']); nt.links.new(a1.outputs[0], cx.inputs['Y'])
            br = nt.nodes.new('ShaderNodeTexBrick')
            br.inputs['Scale'].default_value = panel; br.inputs['Mortar Size'].default_value = 0.012; br.inputs['Mortar Smooth'].default_value = 0.3
            br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (0.72, 0.72, 0.76, 1); br.inputs['Mortar'].default_value = (0.25, 0.25, 0.3, 1)
            br.inputs['Brick Width'].default_value = 0.9; br.inputs['Row Height'].default_value = 0.45
            nt.links.new(cx.outputs[0], br.inputs['Vector'])
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 0.75
            nt.links.new(colr, mx.inputs[6]); nt.links.new(br.outputs['Color'], mx.inputs[7]); colr = mx.outputs[2]
            ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = -1.0
            nt.links.new(br.outputs['Fac'], ad.inputs[0]); nt.links.new(height, ad.inputs[2]); height = ad.outputs[0]
        # ambient occlusion grime in crevices
        ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.35; ao.samples = 4
        nt.links.new(colr, ao.inputs['Color'])
        nt.links.new(ao.outputs['Color'], b.inputs['Base Color'])
        bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.3; bp.inputs['Distance'].default_value = 0.015
        nt.links.new(height, bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    MATS[name] = m
    return m


def glow(color, k=4.0):
    k = round(k * 0.42, 2)
    key = f'g{color}{k}'
    if key in MATS: return MATS[key]
    m = mat(key, color, 0.4, 0, emit=k)
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)
    return m


def group(loc=(0, 0, 0), rz=0, parent=None, scale=1):
    o = bpy.data.objects.new('g', None)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent or ROOT
    o.location = loc
    o.rotation_euler = (0, 0, rad(rz))
    o.scale = (scale,) * 3 if not hasattr(scale, '__len__') else scale
    return o


def _obj(bm, m, loc, rot=(0, 0, 0), parent=None, bevel=0, seg=2, smooth=False):
    me = bpy.data.meshes.new('m')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('o', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    if smooth or bevel:
        for p in me.polygons: p.use_smooth = True
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = rad(40)
        md.harden_normals = False
        wn = o.modifiers.new('n', 'WEIGHTED_NORMAL'); wn.keep_sharp = True
    elif smooth:
        me.set_sharp_from_angle(angle=rad(50))
    o.parent = parent or ROOT
    o.location = loc
    o.rotation_euler = [rad(a) for a in rot]
    return o


def box(m, x, y, z, w, d, h, bevel=0.03, rz=0, rx=0, ry=0, p=None, top=1.0):
    """Box sitting with its base at z. `top` tapers the upper face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    tx, ty = (top, top) if not hasattr(top, '__len__') else top
    for v in bm.verts:
        up = v.co.z > 0
        v.co = Vector((v.co.x * w * (tx if up else 1), v.co.y * d * (ty if up else 1), (v.co.z + 0.5) * h))
    return _obj(bm, m, (x, y, z), (rx, ry, rz), p, min(bevel, min(w, d, h) * 0.45))


def cyl(m, x, y, z, r, h, r2=None, n=32, bevel=0.02, rx=0, ry=0, rz=0, p=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, h / 2))
    return _obj(bm, m, (x, y, z), (rx, ry, rz), p, min(bevel, h * 0.4, r * 0.4), smooth=n > 10)


def prism(m, pts, z, h, x=0, y=0, bevel=0.03, rz=0, p=None, top=1.0, rx=0, ry=0):
    bm = bmesh.new()
    lo = [bm.verts.new((a, b, 0)) for a, b in pts]
    tx, ty = top if hasattr(top, '__len__') else (top, top)
    hi = [bm.verts.new((a * tx, b * ty, h)) for a, b in pts]
    bm.faces.new(lo[::-1]); bm.faces.new(hi)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    return _obj(bm, m, (x, y, z), (rx, ry, rz), p, min(bevel, h * 0.45))


def ngon(r, n=8, rot=22.5):
    return [(r * math.cos(rad(rot + i * 360 / n)), r * math.sin(rad(rot + i * 360 / n))) for i in range(n)]


def chamf(w, d, c):
    a, b = w / 2, d / 2
    return [(a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b)]


def slab(m, x, y, z, w, d, h, c=0.15, bevel=0.03, top=1.0, rz=0, p=None):
    return prism(m, chamf(w, d, c), z, h, x, y, bevel, rz, p, top)


def ball(m, x, y, z, r, sz=1.0, p=None, sub=3, smooth=True, jitter=0, seed=0, sx=1, sy=1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    rnd = random.Random(seed)
    for v in bm.verts:
        k = 1 + rnd.uniform(-jitter, jitter) if jitter else 1
        v.co = Vector((v.co.x * k * sx, v.co.y * k * sy, v.co.z * k * sz))
    return _obj(bm, m, (x, y, z), (0, 0, 0), p, 0, smooth=smooth)


def lathe(m, prof, x=0, y=0, z=0, n=40, p=None, rx=0, ry=0, rz=0, smooth=True, arc=360):
    bm = bmesh.new()
    full = arc >= 360
    cnt = n if full else n + 1
    rings = [[bm.verts.new((r * math.cos(rad(arc) * i / n), r * math.sin(rad(arc) * i / n), h)) for i in range(cnt)] for r, h in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % cnt
            try: bm.faces.new((a[i], a[j], b[j], b[i]))
            except ValueError: pass
    if not full:
        for idx in (0, cnt - 1):
            try: bm.faces.new([r[idx] for r in rings])
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return _obj(bm, m, (x, y, z), (rx, ry, rz), p, 0, smooth=smooth)


def ring(m, x, y, z, r, t, h=None, n=48, p=None, rx=0, ry=0, rz=0, arc=360):
    h = t if h is None else h
    return lathe(m, [(r - t, -h), (r + t, -h), (r + t, h), (r - t, h), (r - t, -h)], x, y, z, n, p, rx, ry, rz, smooth=False, arc=arc)


def torus(m, x, y, z, r, t, p=None, rx=0, ry=0, rz=0, n=48):
    prof = [(r + t * math.cos(a * math.pi / 6), t * math.sin(a * math.pi / 6)) for a in range(13)]
    return lathe(m, prof, x, y, z, n, p, rx, ry, rz)


def pipe(m, pts, r=0.05, p=None):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, q in zip(sp.bezier_points, pts):
        bp.co = q; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('pipe', cu); bpy.context.scene.collection.objects.link(o)
    cu.materials.append(m); o.parent = p or ROOT
    return o


def strut(m, a, b, r=0.04, p=None, n=8):
    a, b = Vector(a), Vector(b); d = b - a
    o = cyl(m, 0, 0, 0, r, d.length, n=n, bevel=0, p=p)
    o.location = a
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


def crystal(m, x, y, z, r, h, rx=0, ry=0, rz=0, n=6, p=None, tip=0.3):
    return lathe(m, [(0, -h * 0.1), (r, 0), (r, h * (1 - tip)), (0, h)], x, y, z, n, p, rx, ry, rz, smooth=False)


def shard(m, x, y, z, r, h, rx=0, ry=0, rz=0, n=6, p=None):
    return lathe(m, [(0, -h / 2), (r, 0), (0, h / 2)], x, y, z, n, p, rx, ry, rz, smooth=False)


def light(kind, energy, rot=(0, 0, 0), color=(1, 1, 1), loc=(0, 0, 10), angle=6, size=5):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = color
    if kind == 'SUN': d.angle = rad(angle)
    if kind == 'AREA': d.size = size
    if kind == 'POINT': d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = [rad(a) for a in rot]
    return o


def rig(shadow=True):
    """Key light from the upper left, cool rim from the right."""
    global ROOT
    # sun rotation: light comes from -x, +y (upper left on screen)
    k = light('SUN', 3.4, (0, 0, 0), (1.0, 0.95, 0.88), angle=7)
    k.rotation_euler = Vector((0.5, -0.42, -0.76)).to_track_quat('-Z', 'Y').to_euler()
    f = light('SUN', 0.9, (0, 0, 0), (0.6, 0.7, 1.0), angle=20)
    f.rotation_euler = Vector((-0.6, 0.6, -0.5)).to_track_quat('-Z', 'Y').to_euler()
    f.data.use_shadow = False
    ROOT = bpy.data.objects.new('root', None); bpy.context.scene.collection.objects.link(ROOT)
    ROOT.scale = (1, 1 / math.cos(rad(TILT)), 1)
    if shadow:
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30)
        me = bpy.data.meshes.new('floor'); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('floor', me); bpy.context.scene.collection.objects.link(o); o.is_shadow_catcher = True
    return ROOT


def shoot(name, w, h, ppu, cx=0.0, cy=0.0):
    """Render a w x h tile window centred on screen point (cx, cy), in tiles, y up."""
    s = bpy.context.scene
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = max(w, h); cd.clip_end = 300; cd.sensor_fit = 'AUTO'
    cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam
    t = rad(TILT)
    up = Vector((0, math.cos(t), math.sin(t))); back = Vector((0, -math.sin(t), math.cos(t)))
    cam.location = Vector((cx, 0, 0)) + up * cy + back * 60
    cam.rotation_euler = (t, 0, 0)
    s.render.resolution_x = round(w * ppu); s.render.resolution_y = round(h * ppu); s.render.resolution_percentage = 100
    s.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def clear():
    for o in list(bpy.data.objects):
        if o.type in ('MESH', 'CURVE', 'EMPTY') and o.name not in ('root', 'floor'):
            bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)


def horn(m, pts, widths, p=None, flat=1.0, n=6, smooth=False):
    """Sweep a tapered tube through points in the local XZ/any plane. pts: [(x,y,z)], widths per point."""
    bm = bmesh.new()
    P = [Vector(q) for q in pts]
    rings = []
    for i, c in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        side = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
        u = t.cross(side).normalized(); v = t.cross(u).normalized()
        w = widths[i]
        rings.append([bm.verts.new(c + u * (math.cos(a) * w) + v * (math.sin(a) * w * flat)) for a in [k * 2 * math.pi / n + math.pi / n for k in range(n)]])
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return _obj(bm, m, (0, 0, 0), (0, 0, 0), p, 0, smooth=smooth)
