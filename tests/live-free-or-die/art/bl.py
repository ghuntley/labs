# Small helpers shared by the Blender scripts.
import bpy, math, os, glob
from mathutils import Vector, Euler

CACHE = os.environ.get('LFD_CACHE', '/tmp/lf/src')


def reset(w=512, h=512, samples=48, transparent=False, threads=3):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples
    s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.transparent_max_bounces = 12
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = 100
    s.render.film_transparent = transparent; s.render.threads_mode = 'FIXED'; s.render.threads = threads
    s.view_settings.view_transform = 'AgX'
    try: s.view_settings.look = 'AgX - Medium High Contrast'
    except Exception: pass
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    w_ = bpy.data.worlds.new('w'); s.world = w_; w_.use_nodes = True
    return s


def world(col=(0.05, 0.05, 0.06), k=1.0):
    bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (*col, 1); bg.inputs[1].default_value = k


def look(o, target):
    d = Vector(target) - o.location; o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def link(o):
    bpy.context.scene.collection.objects.link(o); return o


def camera(loc, target, lens=50):
    c = bpy.data.cameras.new('cam'); c.lens = lens; c.clip_start = 0.01; c.clip_end = 100000
    o = link(bpy.data.objects.new('cam', c)); o.location = loc; look(o, target); bpy.context.scene.camera = o; return o


def light(kind, loc, target=(0, 0, 0), power=100, col=(1, 1, 1), size=1.0, spot=60):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = col
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = size
    else: l.shadow_soft_size = size
    if kind == 'SPOT': l.spot_size = math.radians(spot); l.spot_blend = 0.5
    o = link(bpy.data.objects.new('l', l)); o.location = loc; look(o, target); return o


def mat(name, col=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None, k=1.0, sss=0.0, coat=0.0, alpha=1.0, bump=0.0, scale=20.0, var=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = k
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Scale'].default_value = 0.02
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.08
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if bump or var:
        tc = nt.nodes.new('ShaderNodeTexCoord'); n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 8
        nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        if bump:
            bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.02
            nt.links.new(n.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
        if var:
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
            mx.inputs[6].default_value = (*[c * (1 - var) for c in col], 1); mx.inputs[7].default_value = (*[min(1, c * (1 + var)) for c in col], 1)
            r = nt.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = 0.35; r.inputs[2].default_value = 0.65
            nt.links.new(n.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], mx.inputs[0]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    return m


def pbr(src, scale=1.0, tint=None, rough=None, bump=1.0, val=1.0, sat=1.0):
    """Box-projected scanned material from Poly Haven."""
    d = f'{CACHE}/tex/{src}'
    m = bpy.data.materials.new(src); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale,) * 3
    geo = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(geo.outputs['Position'], mp.inputs[0])
    def img(k, data=False):
        f = f'{d}/{k}.jpg'
        if not os.path.exists(f): return None
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); t.projection = 'BOX'; t.projection_blend = 0.25
        if data: t.image.colorspace_settings.name = 'Non-Color'
        nt.links.new(mp.outputs[0], t.inputs[0]); return t
    c = img('Diffuse'); out = c.outputs[0]
    if val != 1 or sat != 1:
        h = nt.nodes.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value = val; h.inputs['Saturation'].default_value = sat; nt.links.new(out, h.inputs['Color']); out = h.outputs[0]
    if tint:
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*tint, 1)
        nt.links.new(out, mx.inputs[6]); out = mx.outputs[2]
    nt.links.new(out, b.inputs['Base Color'])
    r = img('Rough', True)
    if rough is not None: b.inputs['Roughness'].default_value = rough
    elif r: nt.links.new(r.outputs[0], b.inputs['Roughness'])
    n = img('nor_gl', True)
    if n and bump:
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = bump; nt.links.new(n.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m


def put(o, m=None, smooth=False, bev=0.0):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if bev:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bev; md.segments = 2; md.limit_method = 'ANGLE'
    return o


def box(c, s, m=None, bev=0.01, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=[math.radians(a) for a in rot]); o = bpy.context.object; o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return put(o, m, bev=bev)


def cyl(c, r, h, m=None, rot=(0, 0, 0), n=32, r2=None, bev=0.0):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=c, rotation=[math.radians(a) for a in rot])
    else: bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2, depth=h, location=c, rotation=[math.radians(a) for a in rot])
    o = bpy.context.object; put(o, m, True, bev)
    try: bpy.ops.object.shade_auto_smooth()
    except Exception: pass
    return o


def ball(c, r, m=None, s=(1, 1, 1), rot=(0, 0, 0), n=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=n // 2, radius=r, location=c, rotation=[math.radians(a) for a in rot]); o = bpy.context.object; o.scale = s
    return put(o, m, True)


def torus(c, R, r, m=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=c, rotation=[math.radians(a) for a in rot], major_segments=64, minor_segments=12)
    return put(bpy.context.object, m, True)


def rod(a, b, r, m=None, n=12, r2=None):
    a, b = Vector(a), Vector(b); o = cyl((a + b) / 2, r, (b - a).length, m, n=n, r2=r2); o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); return o


_props = {}
def prop(name, loc, rz=0, s=1.0, h=None):
    """Places a scanned Poly Haven model with its base at loc."""
    if name not in _props or _props[name][0].name not in bpy.data.collections:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{CACHE}/mod/{name}/{name}.gltf')
        new = [o for o in bpy.data.objects if o not in before]; col = bpy.data.collections.new(name)
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
        lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
        for o in new:
            for c in o.users_collection: c.objects.unlink(o)
            col.objects.link(o)
        col.instance_offset = ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z); _props[name] = (col, hi - lo)
    col, dim = _props[name]
    if h: s = h / dim.z
    o = link(bpy.data.objects.new(name, None)); o.instance_type = 'COLLECTION'; o.instance_collection = col
    o.location = loc; o.rotation_euler = (0, 0, math.radians(rz)); o.scale = (s, s, s); return o


def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)


def studio(target, d=1.0, warm=(1.0, 0.86, 0.72), cool=(0.45, 0.65, 1.0)):
    """Three-point portrait lighting."""
    t = Vector(target)
    light('AREA', t + Vector((-0.9, -1.1, 0.6)) * d, t, 55 * d * d, warm, 0.9 * d)
    light('AREA', t + Vector((1.1, -0.9, 0.0)) * d, t, 10 * d * d, (0.7, 0.8, 1.0), 1.2 * d)
    light('AREA', t + Vector((0.8, 0.7, 0.5)) * d, t, 60 * d * d, cool, 0.5 * d)
    light('AREA', t + Vector((-0.8, 0.8, 0.3)) * d, t, 25 * d * d, warm, 0.5 * d)
