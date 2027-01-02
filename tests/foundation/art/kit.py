# Blender modelling and rendering helpers for the Foundation art scripts.
import bpy, bmesh, math, os, random, json, sys
import numpy as np
from mathutils import Vector, Matrix, Euler, noise

PH = os.environ.get('FND_CACHE', '/tmp/src') + '/ph'
R = random.Random(7)

def reset(seed=7):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    R.seed(seed); MATS.clear(); _props.clear()
    return bpy.context.scene

# ------------------------------------------------------------------ materials
MATS = {}
_props = {}
def _new(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; return m, nt, nt.nodes['Principled BSDF']

def mat(name, col=(.5, .5, .5), metal=0., rough=.5, emit=None, strength=0., coat=0., trans=0., ior=1.45, alpha=1., grime=0., bump=0., gscale=4.):
    if name in MATS: return MATS[name]
    m, nt, p = _new(name)
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Transmission Weight'].default_value = trans; p.inputs['IOR'].default_value = ior
    p.inputs['Alpha'].default_value = alpha
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = strength
    if grime or bump:
        tc = nt.nodes.new('ShaderNodeTexCoord'); nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = gscale; nz.inputs['Detail'].default_value = 8; nz.inputs['Roughness'].default_value = .6
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        if grime:
            mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .35; mr.inputs[2].default_value = .65
            mr.inputs[3].default_value = max(0, rough - grime); mr.inputs[4].default_value = min(1, rough + grime)
            nt.links.new(nz.outputs[0], mr.inputs[0]); nt.links.new(mr.outputs[0], p.inputs['Roughness'])
            cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[1].position = .7
            k = 1 - grime * 1.2
            cr.color_ramp.elements[0].color = (col[0] * k, col[1] * k, col[2] * k, 1); cr.color_ramp.elements[1].color = (*col, 1)
            nt.links.new(nz.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], p.inputs['Base Color'])
        if bump:
            b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .05
            nt.links.new(nz.outputs[0], b.inputs['Height']); nt.links.new(b.outputs[0], p.inputs['Normal'])
    m.diffuse_color = (*col, 1)
    MATS[name] = m; return m

def glow(name, col, strength=5.):
    if name in MATS: return MATS[name]
    m, nt, p = _new(name)
    p.inputs['Base Color'].default_value = (0, 0, 0, 1); p.inputs['Emission Color'].default_value = (*col, 1); p.inputs['Emission Strength'].default_value = strength
    p.inputs['Roughness'].default_value = 1; p.inputs['Specular IOR Level'].default_value = 0
    MATS[name] = m; return m

def tex(name, asset, scale=1., tint=None, rough=None, metal=0., bump=1., sat=1., val=1., coat=0., rmul=1.):
    """Box-projected PBR texture from Poly Haven. scale = metres per tile."""
    if name in MATS: return MATS[name]
    m, nt, p = _new(name); N, L = nt.nodes, nt.links
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale,) * 3
    geo = N.new('ShaderNodeNewGeometry'); L.new(geo.outputs['Position'], mp.inputs[0])
    def img(kind, data):
        f = f'{PH}/{asset}_{kind}.jpg'
        if not os.path.exists(f): return None
        n = N.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f, check_existing=True); n.projection = 'BOX'; n.projection_blend = .25
        if data: n.image.colorspace_settings.name = 'Non-Color'
        L.new(mp.outputs[0], n.inputs[0]); return n
    d = img('Diffuse', False); out = d.outputs[0]
    if sat != 1 or val != 1:
        h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = val; L.new(out, h.inputs['Color']); out = h.outputs[0]
    if tint:
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        L.new(out, mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); out = mx.outputs[2]
    L.new(out, p.inputs['Base Color'])
    r = img('Rough', True)
    if rough is not None: p.inputs['Roughness'].default_value = rough
    elif r:
        if rmul != 1:
            mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = rmul; mm.use_clamp = True; L.new(r.outputs[0], mm.inputs[0]); L.new(mm.outputs[0], p.inputs['Roughness'])
        else: L.new(r.outputs[0], p.inputs['Roughness'])
    p.inputs['Metallic'].default_value = metal; p.inputs['Coat Weight'].default_value = coat
    if bump:
        b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = min(1, bump * .5); b.inputs['Distance'].default_value = .02 * scale
        L.new(d.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    MATS[name] = m; return m

def windows(name, col=(.3, .3, .32), lit=(1, .7, .4), strength=3., cell=(3, 3, 3.5), frac=.3, metal=.5, rough=.4, seed=0., fill=(.36, .28), pane=(.02, .025, .03)):
    """Facade with a grid of randomly lit windows."""
    if name in MATS: return MATS[name]
    m, nt, p = _new(name); N, L = nt.nodes, nt.links
    geo = N.new('ShaderNodeNewGeometry')
    dv = N.new('ShaderNodeVectorMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = cell; L.new(geo.outputs['Position'], dv.inputs[0])
    fl = N.new('ShaderNodeVectorMath'); fl.operation = 'FLOOR'; L.new(dv.outputs[0], fl.inputs[0])
    fr = N.new('ShaderNodeVectorMath'); fr.operation = 'FRACTION'; L.new(dv.outputs[0], fr.inputs[0])
    wn = N.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '4D'; wn.inputs['W'].default_value = seed; L.new(fl.outputs[0], wn.inputs['Vector'])
    gt = N.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 1 - frac; L.new(wn.outputs[0], gt.inputs[0])
    # window mask inside the cell
    sb = N.new('ShaderNodeVectorMath'); sb.operation = 'SUBTRACT'; sb.inputs[1].default_value = (.5, .5, .5); L.new(fr.outputs[0], sb.inputs[0])
    ab = N.new('ShaderNodeVectorMath'); ab.operation = 'ABSOLUTE'; L.new(sb.outputs[0], ab.inputs[0])
    sp = N.new('ShaderNodeSeparateXYZ'); L.new(ab.outputs[0], sp.inputs[0])
    def lt(sock, v):
        n = N.new('ShaderNodeMath'); n.operation = 'LESS_THAN'; n.inputs[1].default_value = v; L.new(sock, n.inputs[0]); return n.outputs[0]
    def op(o, a, b):
        n = N.new('ShaderNodeMath'); n.operation = o
        for i, s in enumerate((a, b)):
            if isinstance(s, float): n.inputs[i].default_value = s
            else: L.new(s, n.inputs[i])
        return n.outputs[0]
    # use the horizontal axis that varies across each wall
    sn = N.new('ShaderNodeSeparateXYZ'); an = N.new('ShaderNodeVectorMath'); an.operation = 'ABSOLUTE'; L.new(geo.outputs['Normal'], an.inputs[0]); L.new(an.outputs[0], sn.inputs[0])
    hx = op('MAXIMUM', op('MULTIPLY', lt(sp.outputs[1], fill[0]), sn.outputs[0]), op('MULTIPLY', lt(sp.outputs[0], fill[0]), sn.outputs[1]))
    mask = op('MULTIPLY', hx, lt(sp.outputs[2], fill[1]))
    # cluster lit windows by floor and block
    dv2 = N.new('ShaderNodeVectorMath'); dv2.operation = 'DIVIDE'; dv2.inputs[1].default_value = (cell[0] * 6, cell[1] * 6, cell[2] * 2); L.new(geo.outputs['Position'], dv2.inputs[0])
    fl2 = N.new('ShaderNodeVectorMath'); fl2.operation = 'FLOOR'; L.new(dv2.outputs[0], fl2.inputs[0])
    wn2 = N.new('ShaderNodeTexWhiteNoise'); wn2.noise_dimensions = '3D'; L.new(fl2.outputs[0], wn2.inputs['Vector'])
    L.new(op('MULTIPLY', op('ADD', wn.outputs[0], op('MULTIPLY', op('SUBTRACT', wn2.outputs[0], .5), .8)), 1.), gt.inputs[0])
    p.inputs['Emission Color'].default_value = (*lit, 1)
    L.new(op('MULTIPLY', op('MULTIPLY', mask, gt.outputs[0]), op('MULTIPLY', op('ADD', op('MULTIPLY', wn2.outputs[0], 1.), .3), float(strength))), p.inputs['Emission Strength'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (*col, 1); mx.inputs[7].default_value = (*pane, 1)
    L.new(mask, mx.inputs[0]); L.new(mx.outputs[2], p.inputs['Base Color'])
    p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    MATS[name] = m; return m

# ------------------------------------------------------------------ geometry batches
class Geo:
    """Accumulates many primitives into one mesh per material."""
    def __init__(s): s.parts = {}
    def add(s, m, V, F, M=None, smooth=False):
        V = np.asarray(V, np.float64)
        if M is not None:
            A = np.array(M); V = V @ A[:3, :3].T + A[:3, 3]
        k = (m.name, smooth); P = s.parts.setdefault(k, [m, [], [], 0])
        P[1].append(V); P[2].extend([tuple(i + P[3] for i in f) for f in F]); P[3] += len(V)
    def box(s, m, c, size, rz=0., rx=0., ry=0., taper=1., M=None):
        x, y, z = (v / 2 for v in size); tx, ty = (taper, taper) if not isinstance(taper, tuple) else taper
        V = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * tx, -y * ty, z), (x * tx, -y * ty, z), (x * tx, y * ty, z), (-x * tx, y * ty, z)]
        F = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        T = Matrix.Translation(c) @ Euler((rx, ry, rz)).to_matrix().to_4x4()
        s.add(m, V, F, (M @ T) if M else T)
    def lathe(s, m, prof, c=(0, 0, 0), n=32, M=None, smooth=True, a0=0., a1=2 * math.pi, cap=True, sx=1., sy=1.):
        """prof: list of (r, z). Revolved around Z."""
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6; k = n if full else n + 1
        ang = np.linspace(a0, a1, n + 1)[:k]
        V = [(r * math.cos(a) * sx, r * math.sin(a) * sy, z) for r, z in prof for a in ang]
        F = []
        for i in range(len(prof) - 1):
            for j in range(n):
                j2 = (j + 1) % k; F.append((i * k + j, i * k + j2, (i + 1) * k + j2, (i + 1) * k + j))
        if cap and full:
            if prof[0][0] > 1e-6: F.append(tuple(range(k - 1, -1, -1)))
            if prof[-1][0] > 1e-6: F.append(tuple(range((len(prof) - 1) * k, len(prof) * k)))
        T = Matrix.Translation(c)
        s.add(m, V, F, (M @ T) if M else T, smooth)
    def cyl(s, m, c, r, h, n=24, r2=None, M=None, axis='z', smooth=True):
        r2 = r if r2 is None else r2
        T = Matrix.Translation(c) @ AX[axis]
        s.lathe(m, [(r, -h / 2), (r2, h / 2)], n=n, M=(M @ T) if M else T, smooth=smooth)
    def ball(s, m, c, r, n=24, sc=(1, 1, 1), M=None, half=False):
        a0 = 0 if half else -math.pi / 2
        prof = [(max(1e-4, r * math.cos(a)), r * math.sin(a) * sc[2]) for a in np.linspace(a0, math.pi / 2, n // 2 + 1)]
        s.lathe(m, prof, c, n=n, M=M, sx=sc[0], sy=sc[1], cap=half)
    def torus(s, m, c, R1, r, n=48, k=10, M=None, axis='z', a0=0., a1=2 * math.pi):
        prof = [(R1 + r * math.cos(a), r * math.sin(a)) for a in np.linspace(-math.pi / 2, 1.5 * math.pi, k + 1)]
        T = Matrix.Translation(c) @ AX[axis]
        s.lathe(m, prof, n=n, M=(M @ T) if M else T, cap=False, a0=a0, a1=a1)
    def beam(s, m, a, b, w, h=None, round_=False, n=8):
        a, b = Vector(a), Vector(b); d = b - a; L = d.length
        if L < 1e-6: return
        T = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        if round_: s.lathe(m, [(w / 2, -L / 2), ((h or w) / 2, L / 2)], n=n, M=T)
        else: s.box(m, (0, 0, 0), (w, h or w, L), M=T)
    def loft(s, m, rings, M=None, smooth=True, cap=True):
        """rings: list of equal-length point loops."""
        k = len(rings[0]); V = [p for r in rings for p in r]; F = []
        for i in range(len(rings) - 1):
            for j in range(k): F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
        if cap: F += [tuple(range(k - 1, -1, -1)), tuple(range((len(rings) - 1) * k, len(rings) * k))]
        s.add(m, V, F, M, smooth)
    def prism(s, m, pts, z0, z1, M=None):
        s.loft(m, [[(x, y, z0) for x, y in pts], [(x, y, z1) for x, y in pts]], M, smooth=False)
    def build(s, name='geo', bevel=0., seg=2, angle=40):
        objs = []
        for (mn, sm), (m, Vs, F, _) in s.parts.items():
            me = bpy.data.meshes.new(f'{name}_{mn}'); V = np.concatenate(Vs)
            me.from_pydata(V.tolist(), [], F); me.materials.append(m)
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
            o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
            if sm:
                me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
                me.set_sharp_from_angle(angle=math.radians(angle))
            if bevel and not sm:
                b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = False
            objs.append(o)
        s.parts = {}
        return objs

AX = {'z': Matrix(), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(-math.pi / 2, 4, 'X')}
def at(x=0, y=0, z=0, rz=0., rx=0., ry=0., s=1.):
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Scale(s, 4)

def section(w, h, n=16, p=2., z0=0.):
    """Superellipse cross-section."""
    out = []
    for a in np.linspace(0, 2 * math.pi, n, endpoint=False):
        c, s_ = math.cos(a), math.sin(a)
        out.append((w * math.copysign(abs(c) ** (2 / p), c), h * math.copysign(abs(s_) ** (2 / p), s_) + z0))
    return out

# ------------------------------------------------------------------ props, lights, world
def prop(asset, loc, rz=0., s=1., h=None, override=None):
    before = set(bpy.data.objects)
    if asset in _props:
        objs = []
        for me, mw in _props[asset]:
            c = bpy.data.objects.new(asset, me); bpy.context.scene.collection.objects.link(c); c.matrix_world = mw; objs.append(c)
    else:
        bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{asset}/{asset}.gltf')
        new = [o for o in bpy.data.objects if o not in before]
        bpy.context.view_layer.update()
        objs = [o for o in new if o.type == 'MESH']
        for o in objs:
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        for o in new:
            if o.type != 'MESH': bpy.data.objects.remove(o)
        _props[asset] = [(o.data, o.matrix_world.copy()) for o in objs]
    pts = [o.matrix_world @ Vector(b) for o in objs for b in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    if h: s = h / (hi.z - lo.z)
    ctr = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    T = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(-ctr)
    for o in objs:
        o.matrix_world = T @ o.matrix_world
        if override:
            o.data = o.data.copy(); o.data.materials.clear(); o.data.materials.append(override)
    return objs

def light(kind, loc, energy, col=(1, 1, 1), target=None, size=1., size_y=None, spot=60, blend=.5):
    l = bpy.data.lights.new('l', kind); l.energy = energy; l.color = col
    if kind == 'AREA':
        l.size = size
        if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    elif kind == 'SUN': l.angle = math.radians(size)
    else: l.shadow_soft_size = size
    if kind == 'SPOT': l.spot_size = math.radians(spot); l.spot_blend = blend
    o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.visible_camera = False; o.visible_glossy = False; o.visible_transmission = False
    if target is not None: o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def world(col=(0, 0, 0), strength=1., hdri=None, rot=0., path=None):
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bpy.context.scene.world = w
    nt = w.node_tree; bg = nt.nodes['Background']; bg.inputs[0].default_value = (*col, 1); bg.inputs[1].default_value = strength
    f = path or (f'{PH}/{hdri}.hdr' if hdri else None)
    if f:
        e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f)
        tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value[2] = math.radians(rot)
        nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], bg.inputs[0])
    return w

def fog(c, size, density=.01, col=(1, 1, 1), aniso=.3):
    m = bpy.data.materials.new('fog'); m.use_nodes = True; nt = m.node_tree; nt.nodes.remove(nt.nodes['Principled BSDF'])
    v = nt.nodes.new('ShaderNodeVolumePrincipled'); v.inputs['Density'].default_value = density; v.inputs['Color'].default_value = (*col, 1); v.inputs['Anisotropy'].default_value = aniso
    nt.links.new(v.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
    g = Geo(); g.box(m, c, size); return g.build('fog')[0]

def camera(loc, target, lens=28, shift=(0, 0), dof=None, fstop=4.):
    c = bpy.data.cameras.new('c'); c.lens = lens; c.clip_start = .05; c.clip_end = 20000; c.shift_x, c.shift_y = shift
    o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if dof: c.dof.use_dof = True; c.dof.focus_distance = dof; c.dof.aperture_fstop = fstop
    bpy.context.scene.camera = o; return o

def terrain(m, size, n, height, c=(0, 0, 0), seed=0, scale=1., ridged=False, flat=None):
    xs = np.linspace(-size / 2, size / 2, n); V = []
    off = Vector((seed * 13.1, seed * 7.7, 0))
    for y in xs:
        for x in xs:
            p = Vector((x / size * scale, y / size * scale, 0)) + off
            h = noise.ridged_multi_fractal(p, 1., 2.1, 7, 1., 2.) * .5 if ridged else noise.fractal(p, 1., 2.1, 7)
            z = h * height
            if flat: z = flat(x, y, z)
            V.append((x + c[0], y + c[1], z + c[2]))
    F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)]
    g = Geo(); g.add(m, V, F, smooth=True); return g.build('terrain', angle=180)[0]

def setup(w, h, samples=64, exposure=0., look='AgX - Medium High Contrast', bounces=6, clamp=8.):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.cycles.samples = samples; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .05
    s.cycles.use_denoising = True; s.cycles.max_bounces = bounces; s.cycles.diffuse_bounces = 2; s.cycles.glossy_bounces = 3; s.cycles.transmission_bounces = 4
    s.cycles.transparent_max_bounces = 12; s.cycles.sample_clamp_indirect = clamp; s.cycles.caustics_reflective = False; s.cycles.caustics_refractive = False
    s.cycles.volume_bounces = 1; s.cycles.volume_step_rate = 4
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.view_settings.view_transform = 'AgX'
    try: s.view_settings.look = look
    except Exception as e: print('look', e)
    s.view_settings.exposure = exposure
    return s

def render(path, depth=None):
    """Render the beauty pass and, optionally, a normalised inverse-depth pass (near, far)."""
    s = bpy.context.scene
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGB'
    s.render.filepath = path + '.png'; bpy.ops.render.render(write_still=True)
    if not depth: return
    near, far = depth
    m = bpy.data.materials.new('depth'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    cd = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value = near; mr.inputs[2].default_value = far; mr.inputs[3].default_value = 1; mr.inputs[4].default_value = 0
    em = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(cd.outputs['View Z Depth'], mr.inputs[0]); nt.links.new(mr.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], o.inputs[0])
    for ob in s.objects:
        if ob.name.startswith('fog') or ob.get('nodepth'): ob.hide_render = True
    vl = bpy.context.view_layer; vl.material_override = m
    world((0, 0, 0), 0)
    s.camera.data.dof.use_dof = False
    s.cycles.samples = 4; s.cycles.use_denoising = False; s.cycles.max_bounces = 0
    s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.view_settings.exposure = 0
    s.render.resolution_percentage = 25; s.render.film_transparent = False
    s.render.filepath = path + '_d.png'; bpy.ops.render.render(write_still=True)

def sky(hdri, strength=1., sun_az=90., sun=0., col=(1, .8, .6), elev=None, size=2.):
    """HDRI rotated so its brightest point lies at azimuth sun_az (degrees, 0=+x, 90=+y), with an optional matching sun lamp."""
    w = world(strength=strength, hdri=hdri)
    nt = w.node_tree; e = [n for n in nt.nodes if n.type == 'TEX_ENVIRONMENT'][0]; mp = [n for n in nt.nodes if n.type == 'MAPPING'][0]
    W, H = e.image.size; px = np.empty(W * H * 4, np.float32); e.image.pixels.foreach_get(px)
    L = px.reshape(H, W, 4)[..., :3].sum(-1); j, i = np.unravel_index(L.argmax(), L.shape)
    u = (i + .5) / W; el = ((j + .5) / H - .5) * math.pi
    phi = (u - .5) * 2 * math.pi  # blender equirect: u = .5 - atan2(y, x)/2pi
    src = -phi; dst = math.radians(sun_az)
    mp.inputs['Rotation'].default_value[2] = src - dst
    if sun:
        el = math.radians(elev) if elev is not None else max(el, .08)
        light('SUN', (math.cos(dst) * math.cos(el), math.sin(dst) * math.cos(el), math.sin(el)), sun, col, (0, 0, 0), size)
    return w

def gradient_sky(stops, strength=1.):
    """Sky coloured by elevation: stops = [(elev 0..1, (r,g,b)), ...]."""
    w = world(strength=strength); nt = w.node_tree; bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
    e = cr.color_ramp.elements
    for i, (p, c) in enumerate(stops):
        el = e[i] if i < 2 else e.new(p); el.position = p; el.color = (*c, 1)
    return w
