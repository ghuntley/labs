# Blender modelling and path-tracing kit for the sets of Electric Sheep.
# Coordinates are Blender's: x right, y forward (away from the default camera), z up.
import bpy, bmesh, math, os, json, random, glob
import numpy as np
from mathutils import Vector, Matrix, Euler, noise

CACHE = os.environ.get('PH', '/tmp/w/ph')
GEN = os.environ.get('GEN', '/tmp/w/gen')
rng = random.Random(7)
_mats, _models, _info = {}, {}, {}
META = {}

def reset(seed=7):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear(); _models.clear(); _info.clear(); META.clear(); META.update(marks={}, lights=[], screens=[], glows=[])
    rng.seed(seed)
    s = bpy.context.scene; s.render.engine = 'CYCLES'
    s.world = bpy.data.worlds.new('w')
    return s

def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

# ------------------------------------------------------------------ materials
def _new(name):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    return m, nt, b

def _img(nt, path, data=False):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True)
    if data: n.image.colorspace_settings.name = 'Non-Color'
    return n

def _find(d, k):
    g = glob.glob(f'{d}/{k}.*'); return g[0] if g else None

_avgs = {}
def _avg(d):
    if d not in _avgs:
        im = bpy.data.images.load(_find(d, 'diff'), check_existing=True); n = im.size[0] * im.size[1]
        a = np.empty(n * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(-1, 4)[::97, :3] ** 2.2
        _avgs[d] = float((a @ np.array([.2126, .7152, .0722])).mean())
    return _avgs[d]

def cloth(name, col, tex='rough_linen', scale=0.5, rough=0.95, sheen=0.6): return mat(name, tex=tex, scale=scale, rough=rough, dye=col, sheen=sheen)

def mat(name, col=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, emit=None, k=1.0, tex=None, scale=1.0, tint=None, bump=1.0,
        coat=0.0, glass=0.0, alpha=1.0, sheen=0.0, img=None, grime=0.0, sat=1.0, val=1.0, rot=0.0, sss=0.0, spec=0.5, box=True, ior=1.45, dye=None):
    if name in _mats: return _mats[name]
    m, nt, b = _new(name); N, L = nt.nodes, nt.links
    I = b.inputs
    I['Base Color'].default_value = (*col, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal
    I['Specular IOR Level'].default_value = spec
    if coat: I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = 0.08
    if glass: I['Transmission Weight'].default_value = glass; I['IOR'].default_value = ior
    if alpha < 1: I['Alpha'].default_value = alpha
    if sheen: I['Sheen Weight'].default_value = sheen
    if sss: I['Subsurface Weight'].default_value = sss; I['Subsurface Scale'].default_value = 0.02
    base = None
    if tex:
        d = f'{CACHE}/tex/{tex}'
        if not os.path.isdir(d):
            import fetch; fetch.fetch(CACHE, 'tex:' + tex); print('FETCHED tex:' + tex)
        tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1 / scale,) * 3; mp.inputs['Rotation'].default_value[2] = rot
        L.new(tc.outputs['Object' if box else 'UV'], mp.inputs[0])
        def T(k, data=False):
            p = _find(d, k)
            if not p: return None
            n = _img(nt, p, data); L.new(mp.outputs[0], n.inputs[0])
            if box: n.projection = 'BOX'; n.projection_blend = 0.2
            return n
        c = T('diff'); base = c.outputs[0]
        if sat != 1 or val != 1:
            h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = val
            L.new(base, h.inputs['Color']); base = h.outputs[0]
        if dye:  # replace the hue, keep the weave
            bw = N.new('ShaderNodeRGBToBW'); L.new(base, bw.inputs[0])
            avg = _avg(d); mr = N.new('ShaderNodeMath'); mr.operation = 'MULTIPLY'; mr.inputs[1].default_value = 1 / max(avg, 0.02); L.new(bw.outputs[0], mr.inputs[0])
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            mx.inputs[6].default_value = (*dye, 1); L.new(mr.outputs[0], mx.inputs[7]); base = mx.outputs[2]
        if tint:
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            L.new(base, mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); base = mx.outputs[2]
        r = T('rough', True)
        if r:
            mr = N.new('ShaderNodeMapRange'); mr.inputs[3].default_value = max(0, rough - 0.35); mr.inputs[4].default_value = min(1, rough + 0.35)
            L.new(r.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], I['Roughness'])
        if bump:
            hgt = T('disp', True)
            if hgt:
                bn = N.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = min(1, 0.6 * bump); bn.inputs['Distance'].default_value = 0.01 * scale * bump
                L.new(hgt.outputs[0], bn.inputs['Height']); L.new(bn.outputs[0], I['Normal'])
    if img:
        n = _img(nt, img if img.startswith('/') else f'{GEN}/{img}.png'); base = n.outputs[0]
        if alpha == 0: L.new(n.outputs[1], I['Alpha']); I['Alpha'].default_value = 1
        if emit == 'img': L.new(base, I['Emission Color']); I['Emission Strength'].default_value = k; emit = None
    if grime:
        tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.3; nz.inputs['Detail'].default_value = 8
        L.new(tc.outputs['Object'], nz.inputs[0])
        cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.35; cr.color_ramp.elements[1].position = 0.65
        cr.color_ramp.elements[0].color = (1 - grime * 0.8, 1 - grime * 0.82, 1 - grime * 0.85, 1)
        L.new(nz.outputs[0], cr.inputs[0])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        if base: L.new(base, mx.inputs[6])
        else: mx.inputs[6].default_value = (*col, 1)
        L.new(cr.outputs[0], mx.inputs[7]); base = mx.outputs[2]
    if base: L.new(base, I['Base Color'])
    if emit: I['Emission Color'].default_value = (*emit, 1); I['Emission Strength'].default_value = k
    _mats[name] = m
    _info[name] = dict(tex=tex, scale=scale, rough=rough, metal=metal, plain=not (emit or glass or img or alpha < 1), cloth=bool(sheen), grime=grime, coat=coat,
                       bump=bn if tex and bump and hgt else None, hgt=hgt if tex and bump else None)
    return m

def M(m): return _mats[m] if isinstance(m, str) else m

def glow(name, col, k=5.0):
    if name in _mats: return _mats[name]
    m, nt, b = _new(name); nt.nodes.remove(b)
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = k
    nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0]); _mats[name] = m; return m

def pane(name='pane', col=(0.9, 0.95, 1.0), refl=0.08):
    """Thin window glass that lets light through."""
    if name in _mats: return _mats[name]
    m, nt, b = _new(name); nt.nodes.remove(b); N, L = nt.nodes, nt.links
    t = N.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (*col, 1)
    g = N.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = 0.05
    lw = N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = refl
    mx = N.new('ShaderNodeMixShader'); L.new(lw.outputs[0], mx.inputs[0]); L.new(t.outputs[0], mx.inputs[1]); L.new(g.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], N['Material Output'].inputs[0]); _mats[name] = m; return m

# ------------------------------------------------------------------ geometry
def obj(name, bm, m=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False, bevel=0, parent=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me), parent)
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]
    if m is not None: me.materials.append(M(m))
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'; md.harden_normals = False
    return o

def box(size, loc, m, bevel=0.006, rot=(0, 0, 0), name='box', parent=None):
    """Box of full size centred at loc."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    return obj(name, bm, m, loc, rot, bevel=min(bevel, min(size) * 0.3) if bevel else 0, parent=parent)

def slab(x0, x1, y0, y1, z0, z1, m, bevel=0.004, **kw):
    return box((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, bevel, **kw)

def cyl(r, h, loc, m, seg=32, r2=None, rot=(0, 0, 0), bevel=0, name='cyl', parent=None, caps=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = obj(name, bm, m, loc, rot, smooth=True, bevel=bevel, parent=parent)
    autosmooth(o); return o

def autosmooth(o, ang=40):
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(ang): e.smooth = False
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return o

def ball(r, loc, m, scale=(1, 1, 1), seg=24, rot=(0, 0, 0), name='ball', parent=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return obj(name, bm, m, loc, rot, smooth=True, parent=parent)

def rod(a, b, r, m, seg=12, parent=None, r2=None):
    a, b = Vector(a), Vector(b); d = b - a
    o = cyl(r, d.length, (a + b) / 2, m, seg, r2, parent=parent)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); return o

def lathe(profile, loc, m, seg=32, rot=(0, 0, 0), parent=None, name='lathe'):
    """profile: [(r, z), ...] bottom to top."""
    bm = bmesh.new(); rings = []
    for r, z in profile:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(name, bm, m, loc, rot, smooth=True, parent=parent)

def quad(w, h, loc, m, rot=(0, 0, 0), name='quad', parent=None):
    """Upright textured card facing -y (toward the default camera)."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new()
    vs = [bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(vs)
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
    return obj(name, bm, m, loc, rot, parent=parent)

def tube(pts, r, m, parent=None, res=8):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; cu.resolution_u = res
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (*c, 1)
    sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    cu.materials.append(M(m)); return link(bpy.data.objects.new('tube', cu), parent)

def loft(sections, m, loc=(0, 0, 0), rot=(0, 0, 0), sub=2, parent=None, name='loft', cap=True):
    """sections: list of rings of (x,y,z), equal length."""
    bm = bmesh.new(); rings = [[bm.verts.new(p) for p in s] for s in sections]; n = len(sections[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj(name, bm, m, loc, rot, smooth=True, parent=parent)
    if sub: md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = sub
    return o

def rrect(w, h, r, n=4):
    """Rounded rectangle ring in 2D."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def group(loc=(0, 0, 0), rot=0, name='grp', scale=1, parent=None):
    o = link(bpy.data.objects.new(name, None), parent); o.location = loc
    o.rotation_euler = (0, 0, math.radians(rot)) if not isinstance(rot, tuple) else [math.radians(a) for a in rot]
    o.scale = (scale,) * 3; return o

def cushion(size, loc, m, rot=(0, 0, 0), parent=None, puff=0.25):
    w, d, h = size; secs = []
    for t, k in ((-0.5, 0.8), (-0.42, 0.97), (0, 1.0), (0.42, 0.97), (0.5, 0.8)):
        secs.append([(x * k, y * k, t * h) for x, y in rrect(w, d, min(w, d) * puff, 3)])
    return loft(secs, m, loc, rot, 2, parent)

# ------------------------------------------------------------------ scanned props
def _load(name):
    if name in _models: return _models[name]
    if not os.path.isdir(f'{CACHE}/model/{name}'):
        import fetch; fetch.fetch(CACHE, 'model:' + name); print('FETCHED model:' + name)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{CACHE}/model/{name}/{name}.gltf')
    new = [o for o in bpy.data.objects if o not in before]
    col = bpy.data.collections.new(name)
    for o in new:
        for c in o.users_collection: c.objects.unlink(o)
        col.objects.link(o)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    _models[name] = (col, lo, hi); return _models[name]

def prop(name, loc, rot=0, s=1.0, h=None, tilt=(0, 0), center=True, parent=None, only=None):
    """Instance a scanned model with its base at loc. Front faces -y at rot 0."""
    col, lo, hi = _load(name)
    if only is not None:
        key = f'{name}#{only}'
        if key not in _models:
            ms = sorted([o for o in col.objects if o.type == 'MESH'], key=lambda o: o.name)
            src = ms[only % len(ms)]; c2 = bpy.data.collections.new(key); c2.objects.link(src)
            pts = [src.matrix_world @ Vector(c) for c in src.bound_box]
            _models[key] = (c2, Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)]))
        col, lo, hi = _models[key]
    if h: s = h / (hi.z - lo.z)
    off = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)) if center else Vector((0, 0, lo.z))
    col.instance_offset = off
    o = link(bpy.data.objects.new(name, None), parent); o.instance_type = 'COLLECTION'; o.instance_collection = col
    o.location = loc; o.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(rot)); o.scale = (s,) * 3
    o['size'] = [(hi[i] - lo[i]) * s for i in range(3)]
    return o

def recolor(name, tint=None, sat=None, val=None, hue=None):
    col, _, _ = _load(name)
    for o in col.objects:
        if o.type != 'MESH': continue
        for sl in o.material_slots:
            nt = sl.material.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not b: continue
            inp = b.inputs['Base Color']
            if not inp.links: continue
            src = inp.links[0].from_socket
            hs = nt.nodes.new('ShaderNodeHueSaturation')
            if sat is not None: hs.inputs['Saturation'].default_value = sat
            if val is not None: hs.inputs['Value'].default_value = val
            if hue is not None: hs.inputs['Hue'].default_value = hue
            nt.links.new(src, hs.inputs['Color']); out = hs.outputs[0]
            if tint:
                mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
                nt.links.new(out, mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); out = mx.outputs[2]
            nt.links.new(out, inp)

# ------------------------------------------------------------------ architecture
def wall(a, b, h, m, t=0.2, z=0, holes=(), name='wall'):
    """Wall from a to b (xy). holes: (u0, u1, v0, v1) measured along the wall from a."""
    a, b = Vector((*a, 0)), Vector((*b, 0)); d = b - a; L = d.length; ang = math.degrees(math.atan2(d.y, d.x))
    g = group((a.x, a.y, z), ang, name)
    us = sorted({0, L, *[min(max(u, 0), L) for hh in holes for u in hh[:2]]})
    for u0, u1 in zip(us, us[1:]):
        if u1 - u0 < 1e-4: continue
        mid = (u0 + u1) / 2; cuts = sorted((hh[2], hh[3]) for hh in holes if hh[0] <= mid <= hh[1]); v = 0
        for v0, v1 in cuts + [(h, h)]:
            if v0 - v > 1e-4: slab(u0, u1, -t / 2, t / 2, v, v0, m, 0, parent=g)
            v = max(v, v1)
    return g

def window(g, u0, u1, v0, v1, frame, cols=2, rows=1, fw=0.05, glass=True, depth=0.08):
    for (a, b, c, d) in ((u0, u1, v0, v0 + fw), (u0, u1, v1 - fw, v1), (u0, u0 + fw, v0, v1), (u1 - fw, u1, v0, v1)):
        slab(a, b, -depth / 2, depth / 2, c, d, frame, 0.004, parent=g)
    for i in range(1, cols):
        u = u0 + (u1 - u0) * i / cols; slab(u - fw / 2, u + fw / 2, -depth / 2, depth / 2, v0, v1, frame, 0.004, parent=g)
    for j in range(1, rows):
        v = v0 + (v1 - v0) * j / rows; slab(u0, u1, -depth / 2, depth / 2, v - fw / 2, v + fw / 2, frame, 0.004, parent=g)
    if glass:
        o = slab(u0, u1, -0.003, 0.003, v0, v1, pane(), 0, parent=g); o['nodepth'] = 1

def blinds(g, u0, u1, v0, v1, m, n=24, ang=35, y=-0.14):
    for i in range(n):
        v = v0 + (v1 - v0) * (i + 0.5) / n
        box((u1 - u0, (v1 - v0) / n * 1.3, 0.004), ((u0 + u1) / 2, y, v), m, 0, rot=(ang, 0, 0), parent=g)

def curtain(x0, x1, y, z0, z1, m, folds=10, amp=0.05, rot=0):
    bm = bmesh.new(); nx, nz = folds * 6, 8; vs = []
    for j in range(nz + 1):
        row = []
        for i in range(nx + 1):
            u = i / nx; v = j / nz
            row.append(bm.verts.new((x0 + (x1 - x0) * u, y + math.sin(u * folds * 2 * math.pi) * amp * (0.7 + 0.3 * v) + noise.noise(Vector((u * 5, v * 3, 0))) * 0.02, z0 + (z1 - z0) * v)))
        vs.append(row)
    for j in range(nz):
        for i in range(nx): bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    return obj('curtain', bm, m, rot=(0, 0, rot), smooth=True)

def room(w, d, h, floor, wallm, ceil=None, y0=-1.5, holes=None, back=True):
    """Room spanning x in [-w/2,w/2], y in [y0, y0+d]. holes: {'n':[], 'e':[], 'w':[], 's':[]}"""
    holes = holes or {}; x0, x1, y1 = -w / 2, w / 2, y0 + d
    slab(x0 - 0.2, x1 + 0.2, y0 - 0.2, y1 + 0.2, -0.2, 0, floor, 0, name='floor')
    if ceil: slab(x0 - 0.2, x1 + 0.2, y0 - 0.2, y1 + 0.2, h, h + 0.2, ceil, 0, name='ceil')
    W = {'n': wall((x0 - 0.1, y1 + 0.1), (x1 + 0.1, y1 + 0.1), h, wallm, holes=[(a + 0.1, b + 0.1, c, e) for a, b, c, e in holes.get('n', ())]),
         'w': wall((x0 - 0.1, y0), (x0 - 0.1, y1), h, wallm, holes=holes.get('w', ())),
         'e': wall((x1 + 0.1, y0), (x1 + 0.1, y1), h, wallm, holes=holes.get('e', ()))}
    if back: W['s'] = wall((x0 - 0.1, y0 - 0.1), (x1 + 0.1, y0 - 0.1), h, wallm, holes=holes.get('s', ()))
    return W

def door(g, u0, u1, h, m, frame, y=0.0, open_=0):
    for a, b, c, d in ((u0 - 0.07, u0, 0, h + 0.07), (u1, u1 + 0.07, 0, h + 0.07), (u0, u1, h, h + 0.07)):
        slab(a, b, y - 0.13, y + 0.13, c, d, frame, 0.006, parent=g)
    hinge = group((u0, y, 0), open_, parent=g); w = u1 - u0
    slab(0, w, -0.02, 0.02, 0.01, h, m, 0.005, parent=hinge)
    for z0, z1 in ((0.2, h * 0.45), (h * 0.52, h - 0.15)):
        slab(0.12, w - 0.12, -0.03, -0.02, z0, z1, m, 0.008, parent=hinge)
    ball(0.03, (w - 0.08, -0.06, 1.0), mat('brass', (0.8, 0.6, 0.3), 0.3, 1), parent=hinge)
    return hinge

def skirting(w, d, y0, m, h=0.1):
    y1 = y0 + d
    slab(-w / 2, w / 2, y1 - 0.02, y1, 0, h, m); slab(-w / 2, -w / 2 + 0.02, y0, y1, 0, h, m); slab(w / 2 - 0.02, w / 2, y0, y1, 0, h, m)

def scatter_paper(cx, cy, rx, ry, n, z=0.0, mats=None, size=0.13):
    mats = mats or [mat('paper', (0.24, 0.22, 0.19), 0.9, grime=0.7), mat('paper2', (0.17, 0.16, 0.14), 0.9, grime=0.7), mat('paper3', (0.18, 0.14, 0.1), 0.9, grime=0.6)]
    bms = [bmesh.new() for _ in mats]
    for i in range(n):
        bm = bms[i % len(mats)]
        x, y = cx + rng.uniform(-rx, rx), cy + rng.uniform(-ry, ry); a = rng.uniform(0, 6.28); s = size * rng.uniform(0.3, 1.4)
        zz = z + 0.003 + rng.uniform(0, 0.01)
        ca, sa = math.cos(a), math.sin(a); lift = rng.uniform(0, 0.05)
        pts = [(-s / 2, -s * 0.65, 0), (s / 2, -s * 0.65, lift * 0.3), (s / 2, 0, lift * 0.5), (-s / 2, 0, lift * 0.2), (s / 2, s * 0.65, lift), (-s / 2, s * 0.65, 0)]
        v = [bm.verts.new((x + px * ca - py * sa, y + px * sa + py * ca, zz + pz)) for px, py, pz in pts]
        bm.faces.new((v[0], v[1], v[2], v[3])); bm.faces.new((v[3], v[2], v[4], v[5]))
    for bm, m in zip(bms, mats): obj('paper', bm, m)

def rubble(cx, cy, rx, ry, n, m, s=0.08, z=0, heap=0.0):
    bm = bmesh.new()
    for i in range(n):
        u, v = rng.gauss(0, 0.5), rng.gauss(0, 0.5)
        if abs(u) > 1.3 or abs(v) > 1.3: continue
        r = s * rng.uniform(0.3, 1.4); zz = z + r * 0.3 + heap * max(0, 1 - math.hypot(u, v))
        mtx = Matrix.Translation((cx + u * rx, cy + v * ry, zz)) @ Euler((rng.random() * 3, rng.random() * 3, rng.random() * 3)).to_matrix().to_4x4() @ Matrix.Diagonal((r, r * rng.uniform(0.5, 1), r * rng.uniform(0.3, 0.8), 1))
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1, matrix=mtx)
    return obj('rubble', bm, m)

def terrain(size, n, fn, m, loc=(0, 0, 0)):
    bm = bmesh.new(); sx, sy = size if isinstance(size, tuple) else (size, size)
    vs = [[bm.verts.new(((i / n - 0.5) * sx, (j / n - 0.5) * sy, 0)) for i in range(n + 1)] for j in range(n + 1)]
    for row in vs:
        for v in row: v.co.z = fn(v.co.x + loc[0], v.co.y + loc[1])
    for j in range(n):
        for i in range(n): bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    return obj('terrain', bm, m, loc, smooth=True)

def fbm(x, y, o=5):
    return noise.fractal(Vector((x, y, 0.37)), 1.0, 2.0, o)

# ------------------------------------------------------------------ light
def light(kind, loc, k, col=(1, 1, 1), target=None, size=0.2, size_y=None, cone=60, blend=0.4, key=None, rt=None, shadow=True):
    """key: export to the runtime rig with strength `rt` (order 0 casts shadows)."""
    L = bpy.data.lights.new('L', kind); L.energy = k; L.color = col
    if kind == 'AREA':
        L.size = size
        if size_y: L.shape = 'RECTANGLE'; L.size_y = size_y
    elif kind == 'SUN': L.angle = math.radians(size if size > 0.3 else 2)
    else: L.shadow_soft_size = size
    if kind == 'SPOT': L.spot_size = math.radians(cone); L.spot_blend = blend
    o = link(bpy.data.objects.new('L', L)); o.location = loc
    if target is not None: o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'AREA': o.visible_camera = False
    if key is not None:
        e = dict(order=key, col=list(col), k=rt if rt is not None else 5, size=0.2)
        if kind == 'SUN':
            d = (Vector(loc) - Vector(target)).normalized(); e['dir'] = cv(d)
        else: e['pos'] = cv(loc); e['range'] = 14
        META['lights'].append(e)
    return o

def world(col=(0.05, 0.05, 0.05), k=1.0, hdri=None, rot=0, sat=1.0, tint=None, bg=None):
    w = bpy.context.scene.world
    if not w.node_tree: w.use_nodes = True
    nt = w.node_tree; N, L = nt.nodes, nt.links; N.clear()
    out = N.new('ShaderNodeOutputWorld'); b = N.new('ShaderNodeBackground'); b.inputs[1].default_value = k
    b.inputs[0].default_value = (*col, 1)
    if hdri:
        tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value[2] = math.radians(rot)
        e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{CACHE}/hdri/{hdri}/{hdri}.hdr')
        L.new(tc.outputs[0], mp.inputs[0]); L.new(mp.outputs[0], e.inputs[0])
        hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = sat; L.new(e.outputs[0], hs.inputs['Color']); src = hs.outputs[0]
        if tint:
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
            L.new(src, mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); src = mx.outputs[2]
        L.new(src, b.inputs[0])
    L.new(b.outputs[0], out.inputs[0])

def haze(lo, hi, density=0.02, col=(1, 1, 1), aniso=0.3):
    m, nt, b = _new('haze'); nt.nodes.remove(b)
    v = nt.nodes.new('ShaderNodeVolumePrincipled'); v.inputs['Density'].default_value = density
    v.inputs['Color'].default_value = (*col, 1); v.inputs['Anisotropy'].default_value = aniso
    nt.links.new(v.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
    o = slab(lo[0], hi[0], lo[1], hi[1], lo[2], hi[2], m, 0, name='haze'); o['nodepth'] = 1; return o

# ------------------------------------------------------------------ metadata for the runtime
def cv(p): return [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]

def mark(name, loc, face=None, pose=None):
    """A named point. face: xy point an actor standing here looks toward."""
    e = {'p': cv(loc)}
    if pose: e['pose'] = pose
    if face is not None: e['yaw'] = round(math.atan2(face[0] - loc[0], -(face[1] - loc[1])), 4)
    META['marks'][name] = e

def screen(name, loc, w, h, rot=0, tilt=0):
    """Live screen quad, facing -y at rot 0."""
    META['screens'].append(dict(id=name, p=cv(loc), w=w, h=h, yaw=round(math.radians(rot), 4), tilt=round(math.radians(tilt), 4)))

def lamp(loc, col, r=0.5, k=1.0, flicker=0):
    META['glows'].append(dict(p=cv(loc), col=list(col), r=r, k=k, f=flicker))

# ------------------------------------------------------------------ rendering
def camera(loc, target, hfov=80):
    c = bpy.data.cameras.new('cam'); c.sensor_fit = 'HORIZONTAL'; c.angle = math.radians(hfov); c.clip_start = 0.05; c.clip_end = 5000
    o = link(bpy.data.objects.new('cam', c)); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o; return o

def _cycles(samples, w, h):
    s = bpy.context.scene; c = s.cycles
    c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.04; c.use_denoising = True
    c.max_bounces = 4; c.diffuse_bounces = 2; c.glossy_bounces = 2; c.transmission_bounces = 4; c.transparent_max_bounces = 8; c.volume_bounces = 0
    c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False; c.blur_glossy = 1.0
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGB'
    s.view_settings.view_transform = 'Standard'

def _render(path):
    s = bpy.context.scene; s.render.filepath = path; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()

def _depth(path, w, h):
    s = bpy.context.scene; vl = bpy.context.view_layer
    m, nt, b = _new('depthpass'); nt.nodes.remove(b)
    cd = nt.nodes.new('ShaderNodeCameraData'); e = nt.nodes.new('ShaderNodeEmission')
    cmb = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(cd.outputs['View Z Depth'], cmb.inputs[0]); nt.links.new(cd.outputs['View Distance'], cmb.inputs[1])
    nt.links.new(cmb.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0])
    hidden = [o for o in s.objects if o.get('nodepth') and not o.hide_render]
    for o in hidden: o.hide_render = True
    vl.material_override = m
    keep = (s.cycles.samples, s.cycles.use_denoising, s.cycles.filter_width, s.cycles.max_bounces)
    s.cycles.samples = 1; s.cycles.use_denoising = False; s.cycles.filter_width = 0.01; s.cycles.max_bounces = 0
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.image_settings.color_depth = '32'
    bg = [n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND'][0]; k = bg.inputs[1].default_value; bg.inputs[1].default_value = 0
    a = _render(path)
    bg.inputs[1].default_value = k; vl.material_override = None
    s.cycles.samples, s.cycles.use_denoising, s.cycles.filter_width, s.cycles.max_bounces = keep
    s.render.image_settings.color_depth = '16'
    for o in hidden: o.hide_render = False
    d = a[..., 0]; d[d <= 0] = 4000; return d

RES = (1536, 1024)

def insert(out, name, loc, target, hfov, at, zoom=3.2, res=(1152, 864), samples=20, exposure=1.0):
    """A sharper crop of the same view, for close-ups. `at` is the world point to centre on."""
    cam = camera(loc, target, hfov); bpy.context.view_layer.update()
    v = cam.matrix_world.inverted() @ Vector(at); t = math.tan(math.radians(hfov) / 2); ty = t / 1.5
    w, h = res; hw = 1 / zoom; hh = hw * 1.5 * h / w  # half extents in plate uv
    cu = min(1 - hw / 2, max(hw / 2, (v.x / -v.z / t + 1) / 2)); cw = min(1 - hh / 2, max(hh / 2, (1 - v.y / -v.z / ty) / 2))
    c = cam.data; c.angle = 2 * math.atan(t * hw)
    c.shift_x = (cu - 0.5) / hw; c.shift_y = -(cw - 0.5) / 1.5 / hw
    _cycles(samples, w, h)
    img = _render(f'{out}/{name}_i.exr')
    np.save(f'{out}/{name}_i.npy', (img * exposure).astype(np.float16))
    if 'fog' in META: np.save(f'{out}/{name}_id.npy', _depth(f'{out}/{name}_id.exr', w // 2, h // 2))
    json.dump([cu - hw / 2, cw - hh / 2, hw, hh], open(f'{out}/{name}_i.crop', 'w'))

def shoot(out, name, loc, target, hfov=80, res=None, samples=40, probe=None, exposure=1.0, preview=False, close=None, **extra):
    res = res or RES
    os.makedirs(out, exist_ok=True)
    cam = camera(loc, target, hfov); bpy.context.view_layer.update()
    w, h = res
    if preview: w, h, samples = 480, 320, 12
    _cycles(samples, w, h)
    img = _render(f'{out}/{name}.exr')
    np.save(f'{out}/{name}.npy', (img * exposure).astype(np.float16))
    dw, dh = (w, h) if 'fog' in META else (480, round(480 * h / w))
    np.save(f'{out}/{name}_d.npy', _depth(f'{out}/{name}_d.exr', dw, dh))
    fwd = (Vector(target) - Vector(loc)).normalized()
    meta = json.loads(json.dumps(META))
    meta['lights'].sort(key=lambda e: e.pop('order'))
    meta.update(cam=cv(loc), fwd=cv(fwd), hfov=hfov, aspect=w / h, exposure=exposure, **extra)
    json.dump(meta, open(f'{out}/{name}.json', 'w'))
    if preview: return
    # environment probe at the subject
    p = probe or (Vector(loc) + fwd * 3)
    pc = bpy.data.cameras.new('probe'); pc.type = 'PANO'; pc.panorama_type = 'EQUIRECTANGULAR'
    po = link(bpy.data.objects.new('probe', pc)); po.location = p; po.rotation_euler = (math.pi / 2, 0, 0)  # looks +y = three -z
    bpy.context.scene.camera = po
    _cycles(32, 256, 128)
    np.save(f'{out}/{name}_e.npy', (_render(f'{out}/{name}_e.exr') * exposure).astype(np.float16))
    json.dump(meta, open(f'{out}/{name}.json', 'w'))
    if close: insert(out, name, loc, target, hfov, close[0], close[1] if len(close) > 1 else 3.2, samples=samples, exposure=exposure)

def fog(col, density, start=0.0, height=0.0, base=0.0, sun=None, sunk=0.0, maxf=1.0, sky=None):
    """Atmospheric perspective applied in post from the depth pass (see plates.py)."""
    META['fog'] = dict(col=list(col), density=density, start=start, height=height, base=base, maxf=maxf, sun=cv(sun) if sun else None, sunk=sunk, sky=sky)
