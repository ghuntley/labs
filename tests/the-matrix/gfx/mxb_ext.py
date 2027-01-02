"""Extended Blender pipeline for The Matrix sets. Superset of tests/the-matrix/tools/mxb.py.

    import sys, os
    sys.path.insert(0, os.path.join(REPO, 'tests/the-matrix/gfx'))
    import mxb_ext as mx

    mx.reset()
    mx.room('hall', -5, -5, 5, 5, 3.2, floor='wood_floor', wall=mx.lib('wallpaper', 'green', tint='#5a6a50'),
            ceiling='plaster', holes=[('n', 0, 1.6, 0.9, 2.5)])
    mx.light('lamp', (0, 2.8, 0), color='#ffd9a0', intensity=12, range=10)
    mx.probe('p', (0, 1.6, 0), box=(-5, 0, -5, 5, 3.2, 5))
    mx.finish('assets/<owner>/hall.glb', bake='lightmap')

Everything in mxb is re-exported, so swapping the import keeps old scripts working.
All coordinates are GAME coordinates (x right, y up, z toward the default camera side), metres.
Light intensities use the same units as R.addLight at runtime.
"""
import bpy, bmesh, math, os, sys, json, struct, tempfile, random
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../tools'))
import mxb
from mxb import *  # noqa: F401,F403
from mxb import _hex

with open(os.path.join(HERE, 'matlib.json')) as _f:
    _LIB = json.load(_f)
MATERIALS = _LIB['materials']
TEXDIR = os.path.join(mxb.GAME, 'assets/gfx/tex')
PREVIEW = os.environ.get('MX_PREVIEW', '1') != '0'   # wire real library textures for look-dev in Blender

_state = {'colliders': [], 'anchors': {}, 'lights': []}


def to_game(v):
    """Blender coords -> game coords tuple."""
    return (round(v[0], 4), round(v[2], 4), round(-v[1], 4))


def reset():
    _state.update(colliders=[], anchors={}, lights=[])
    return mxb.reset()


# ------------------------------------------------------------------ materials

def resolve(mid):
    k = mid[4:].split('__')[0] if mid.startswith('lib_') else mid
    k = _LIB['aliases'].get(k, k)
    if k not in MATERIALS:
        import difflib
        raise KeyError(f"unknown library material '{mid}'. Close: {difflib.get_close_matches(k, MATERIALS, 4)}")
    return k


def _img(path, data=False):
    im = bpy.data.images.load(path, check_existing=True)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im


def _sock(node, name, kind='RGBA', out=False):
    for s in (node.outputs if out else node.inputs):
        if s.name == name and s.type == kind and s.enabled:
            return s
    return node.inputs[name] if not out else node.outputs[name]


def lib(mid, tag=None, **props):
    """Library material with a faithful Blender preview. Same naming and extras as mxb.lib.
    Extra props understood at runtime: wear, macro, glow, bump, rot, opacity, dirt, lit, glow_k, mode,
    scroll, sss, sheen, puddles, uv='world', reflect, seed, own=1, double=True."""
    rid = resolve(mid)
    d = MATERIALS[rid]
    name = f'lib_{mid}' + (f'__{tag}' if tag else '')
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    if d['double'] and 'double' not in props:
        props['double'] = True
    enc = {k: (json.dumps(v) if isinstance(v, (list, tuple, dict)) else v) for k, v in props.items()}
    m = mxb.lib(mid, tag, **enc)
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N.get('Principled BSDF')
    tint = props.get('tint') or props.get('color') or d['color']
    base = _hex(tint) if tint else tuple(d['avg'])
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Roughness'].default_value = props.get('rough', d['rough'])
    b.inputs['Metallic'].default_value = props.get('metal', d['metal'])
    m.diffuse_color = (*base, 1)
    kind = d['kind']
    if kind in ('emissive', 'screen'):
        e = _hex(props.get('emit') or tint or '#ffffff')
        b.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)
        b.inputs['Emission Color'].default_value = (*e, 1)
        b.inputs['Emission Strength'].default_value = props.get('emit_k', d['emitK']) * (0.3 if kind == 'screen' else 1)
        return m
    if props.get('emit'):
        b.inputs['Emission Color'].default_value = (*_hex(props['emit']), 1)
        b.inputs['Emission Strength'].default_value = props.get('emit_k', 1.0)
    if kind == 'glass':
        b.inputs['Alpha'].default_value = props.get('opacity', 0.15)
        b.inputs['Roughness'].default_value = 0.05
        return m
    if not PREVIEW or not d['tex'] or kind in ('water', 'void'):
        return m
    size = d['size'] * props.get('scale', 1)
    uv = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1 / size, 1 / size, 1)
    mp.inputs['Rotation'].default_value[2] = props.get('rot', 0)
    L.new(uv.outputs['UV'], mp.inputs['Vector'])

    def tex(ch, data):
        t = N.new('ShaderNodeTexImage'); t.image = _img(os.path.join(TEXDIR, f"{d['tex']}_{ch}.webp"), data)
        L.new(mp.outputs['Vector'], t.inputs['Vector']); return t
    if 'c' in d['maps']:
        t = tex('c', False); out = t.outputs['Color']
        if tint:
            bw = N.new('ShaderNodeRGBToBW'); L.new(out, bw.inputs[0])
            lum = 0.2126 * d['avg'][0] + 0.7152 * d['avg'][1] + 0.0722 * d['avg'][2]
            mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            L.new(bw.outputs[0], _sock(mix, 'A'))
            _sock(mix, 'B').default_value = (*[c / max(lum, 1e-3) for c in base], 1)
            out = _sock(mix, 'Result', out=True)
        L.new(out, b.inputs['Base Color'])
        if d['cutout']:
            L.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if 'o' in d['maps']:
        t = tex('o', True); sp = N.new('ShaderNodeSeparateColor'); L.new(t.outputs['Color'], sp.inputs[0])
        if 'rough' not in props:
            L.new(sp.outputs[1], b.inputs['Roughness'])
        if 'metal' not in props:
            L.new(sp.outputs[2], b.inputs['Metallic'])
    if 'n' in d['maps']:
        t = tex('n', True); sp = N.new('ShaderNodeSeparateColor'); L.new(t.outputs['Color'], sp.inputs[0])
        cb = N.new('ShaderNodeCombineColor'); cb.inputs[2].default_value = 1
        L.new(sp.outputs[0], cb.inputs[0]); L.new(sp.outputs[1], cb.inputs[1])
        nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = d['nk'] * props.get('bump', 1)
        L.new(cb.outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    return m


def M(m):
    """Accept a material or a library id."""
    return lib(m) if isinstance(m, str) else m


def glow(color='#ffffff', k=4.0, tag=None, **props):
    """Emissive library material."""
    return lib('emissive', tag or f"{color.strip('#')}_{k}".replace('.', '_'), emit=color, emit_k=k, **props)


# ------------------------------------------------------------------ modelling

def _fin(o, uv=True, col=None, mat=None):
    bpy.context.view_layer.update()
    if uv and o.type == 'MESH':
        box_uv(o)
    if col is not None:
        _state['colliders'].append(col)
    return o


def _surf(m):
    m = M(m)
    return MATERIALS[resolve(m.name)]['surf'] if m and m.name.startswith('lib_') else 'concrete'


def block(name, base, size, mat='concrete', bevel=0.0, yaw=0.0, solid=False, seg=2):
    """Box standing on `base` (centre of its bottom face). solid=True records a collider."""
    c = (base[0], base[1] + size[1] / 2, base[2])
    o = mxb.box(name, c, size, M(mat), bevel=bevel, seg=seg, yaw=yaw)
    col = {'box': [round(v, 3) for v in (*c, *size)], 'mat': _surf(mat)} if solid else None
    if col and yaw:
        col['yaw'] = round(yaw, 4)
    return _fin(o, col=col)


def span(name, lo, hi, mat='concrete', **kw):
    """Box between two corners."""
    lo, hi = [min(a, b) for a, b in zip(lo, hi)], [max(a, b) for a, b in zip(lo, hi)]
    return block(name, ((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2), [h - l for l, h in zip(lo, hi)], mat, **kw)


def column(name, base, r, h, mat='concrete', n=24, r2=None, solid=False):
    o = mxb.cyl(name, base, r, h, M(mat), n=n, r2=r2)
    bpy.context.view_layer.update()
    me = o.data; uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        cap = abs(p.normal.z) > 0.7
        if cap:
            p.use_smooth = False
        angs = [math.atan2(me.vertices[me.loops[li].vertex_index].co.y, me.vertices[me.loops[li].vertex_index].co.x) for li in p.loop_indices]
        if max(angs) - min(angs) > math.pi:
            angs = [a + 2 * math.pi if a < 0 else a for a in angs]
        for li, a in zip(p.loop_indices, angs):
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (co.x, co.y) if cap else (a * r, co.z)
    return _fin(o, uv=False, col={'cyl': [base[0], base[1], base[2], r, h], 'mat': _surf(mat)} if solid else None)


def quad(name, corners, mat='concrete', uv01=False):
    """Single quad from four game-space corners, counter-clockwise seen from the front.
    uv01=True maps 0..1 (use for `screen` and decals)."""
    bm = bmesh.new(); vs = [bm.verts.new(G(*c)) for c in corners]; bm.faces.new(vs)
    o = obj_from_bm(name, bm, M(mat))
    if uv01:
        uv = o.data.uv_layers.new(name='UVMap')
        for i, t in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
            uv.data[i].uv = t
        return _fin(o, uv=False)
    return _fin(o)


def floor(name, x0, z0, x1, z1, y=0.0, mat='concrete', down=False, div=0):
    """Horizontal plane. div>0 subdivides every `div` metres (for vertex bakes)."""
    bm = bmesh.new()
    nx = max(1, round((x1 - x0) / div)) if div else 1; nz = max(1, round((z1 - z0) / div)) if div else 1
    V = [[bm.verts.new(G(x0 + (x1 - x0) * i / nx, y, z0 + (z1 - z0) * j / nz)) for i in range(nx + 1)] for j in range(nz + 1)]
    for j in range(nz):
        for i in range(nx):
            f = [V[j][i], V[j + 1][i], V[j + 1][i + 1], V[j][i + 1]]
            bm.faces.new(f[::-1] if down else f)
    return _fin(obj_from_bm(name, bm, M(mat)))


def panel(name, c, w, h, yaw=0.0, mat='screen', uv01=True):
    """Upright quad centred at c, facing game direction (sin yaw, 0, cos yaw)."""
    rx, rz = math.cos(yaw) * w / 2, -math.sin(yaw) * w / 2
    return quad(name, [(c[0] - rx, c[1] - h / 2, c[2] - rz), (c[0] + rx, c[1] - h / 2, c[2] + rz),
                       (c[0] + rx, c[1] + h / 2, c[2] + rz), (c[0] - rx, c[1] + h / 2, c[2] - rz)], mat, uv01)


def wall(name, a, b, h, mat='plaster', t=0.2, y=0.0, holes=(), solid=True):
    """Wall from a=(x,z) to b=(x,z), centred on that line. holes: [(at, width, sill, top)] with `at`
    measured in metres from a. Axis-aligned walls record colliders."""
    dx, dz = b[0] - a[0], b[1] - a[1]; Ln = math.hypot(dx, dz); ux, uz = dx / Ln, dz / Ln
    yaw = math.atan2(-uz, ux)
    out = []

    def seg(s0, s1, y0, y1):
        if s1 - s0 < 1e-3 or y1 - y0 < 1e-3:
            return
        m = (s0 + s1) / 2
        out.append(block(f'{name}_{len(out)}', (a[0] + ux * m, y + y0, a[1] + uz * m), (s1 - s0, y1 - y0, t), mat, yaw=yaw, solid=solid))
    s = 0.0
    for at, w, sill, top in sorted(holes):
        seg(s, at - w / 2, 0, h); seg(at - w / 2, at + w / 2, 0, sill); seg(at - w / 2, at + w / 2, top, h); s = at + w / 2
    seg(s, Ln, 0, h)
    return out


def room(name, x0, z0, x1, z1, h=3.0, floor='concrete', wall='plaster', ceiling='plaster', y=0.0, t=0.2, holes=(), solid=True, skip=''):
    """Interior whose clear floor spans x0..x1, z0..z1. holes: [(side, at, width, sill, top)] where side is
    n(-z) s(+z) e(+x) w(-x) and `at` is the absolute x or z of the opening centre, as in core/kit.js room()."""
    g = globals(); out = []
    if floor:
        out.append(g['floor'](name + '_floor', x0, z0, x1, z1, y, floor))
    if ceiling:
        out.append(g['floor'](name + '_ceil', x0, z0, x1, z1, y + h, ceiling, down=True))
        if solid:
            _state['colliders'].append({'min': [x0, y + h, z0], 'max': [x1, y + h + t, z1], 'mat': _surf(ceiling), 'tag': 'ceiling'})
    sides = {'n': ((x0 - t, z0 - t / 2), (x1 + t, z0 - t / 2), x0 - t), 's': ((x0 - t, z1 + t / 2), (x1 + t, z1 + t / 2), x0 - t),
             'w': ((x0 - t / 2, z0), (x0 - t / 2, z1), z0), 'e': ((x1 + t / 2, z0), (x1 + t / 2, z1), z0)}
    for sd, (a, b, o0) in sides.items():
        if sd in skip:
            continue
        hs = [(at - o0, w, s0, s1) for (s, at, w, s0, s1) in holes if s == sd]
        out += g['wall'](f'{name}_{sd}', a, b, h, wall, t, y, hs, solid)
    return out


def window(name, c, w, h, yaw=0.0, frame='wood_dark', glass='glass', bars=(1, 1), depth=0.12, fw=0.06):
    """Framed window centred at c. yaw as for panel()."""
    out = []; cs, sn = math.cos(yaw), math.sin(yaw)
    P = lambda u, v: (c[0] + cs * u, c[1] + v, c[2] - sn * u)
    for i, (u, v, sw, sh) in enumerate([(0, -h / 2, w, fw), (0, h / 2 - fw, w, fw), (-w / 2 + fw / 2, -h / 2, fw, h), (w / 2 - fw / 2, -h / 2, fw, h)]):
        out.append(block(f'{name}_f{i}', P(u, v), (sw, sh, depth), frame, yaw=yaw))
    for i in range(1, bars[0] + 1):
        out.append(block(f'{name}_v{i}', P(-w / 2 + w * i / (bars[0] + 1), -h / 2), (fw * 0.6, h, depth * 0.6), frame, yaw=yaw))
    for i in range(1, bars[1] + 1):
        out.append(block(f'{name}_h{i}', P(0, -h / 2 + h * i / (bars[1] + 1)), (w, fw * 0.6, depth * 0.6), frame, yaw=yaw))
    if glass:
        out.append(panel(name + '_g', c, w, h, yaw, glass, uv01=False))
    return out


def stairs(name, base, w, rise, run, n=12, mat='concrete', yaw=0.0, solid=True):
    """Steps climbing toward local +z (before yaw) from `base`, the centre of the bottom edge."""
    out = []; cs, sn = math.cos(yaw), math.sin(yaw)
    for i in range(n):
        d = run * (i + 0.5) / n
        out.append(block(f'{name}_{i}', (base[0] + sn * d, base[1], base[2] + cs * d), (w, rise * (i + 1) / n, run / n), mat, yaw=yaw))
    if solid:
        _state['colliders'].append({'ramp': [base[0] + sn * run / 2, base[1], base[2] + cs * run / 2, w, rise, run], 'yaw': yaw, 'mat': _surf(mat)})
    return out


def pipe(name, pts, r=0.05, mat='metal_rust', n=10):
    """Tube through a list of points."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(0, n // 4 - 1)
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*G(*q), 1)
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    select([o]); bpy.ops.object.convert(target='MESH'); o = bpy.context.view_layer.objects.active
    o.data.materials.append(M(mat))
    for p in o.data.polygons:
        p.use_smooth = True
    return _fin(o)


def lathe(name, base, profile, mat='metal_dark', n=24):
    """Surface of revolution from [(radius, height), ...]."""
    bm = bmesh.new(); rings = []
    for r, h in profile:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), h)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(name, bm, M(mat), smooth=True); o.location = G(*base)
    return _fin(o)


def extrude(name, outline, y0, h, mat='concrete', bevel=0.0):
    """Prism from a floor outline [(x, z), ...]."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new(G(x, y0, z)) for x, z in outline])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, h))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=0.5)
    return _fin(obj_from_bm(name, bm, M(mat)))


def scatter(src, pts, seed=1, scale=(1, 1), spin=True):
    """Linked copies of `src` at points, drawn as one InstancedMesh at runtime."""
    rnd = random.Random(seed); out = []
    for i, p in enumerate(pts):
        o = instance(src, p, yaw=rnd.uniform(0, 6.283) if spin else 0, s=rnd.uniform(*scale)); out.append(o)
    return out


def instance(src, pos, yaw=0.0, s=1.0):
    """Linked duplicate standing with its base at `pos`. All copies sharing mesh data become one draw call."""
    src['mx_inst'] = src.data.name
    lift = -min(v[2] for v in src.bound_box) * s
    o = src.copy(); o.location = G(*pos) + Vector((0, 0, lift)); o.rotation_euler = Euler((src.rotation_euler.x, src.rotation_euler.y, yaw)); o.scale = (s, s, s)
    bpy.context.scene.collection.objects.link(o)
    return o


def prop(o, pid, origin=None):
    """Mark an object (or list, joined) as prop_<pid>. Origin moves to `origin` or the base centre."""
    if isinstance(o, (list, tuple)):
        o = join(list(o), 'prop_' + pid) if len(o) > 1 else o[0]
    o.name = 'prop_' + pid
    bpy.context.view_layer.update()
    if origin is None:
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        w = Vector(((min(v.x for v in bb) + max(v.x for v in bb)) / 2, (min(v.y for v in bb) + max(v.y for v in bb)) / 2, min(v.z for v in bb)))
    else:
        w = G(*origin)
    o.data.transform(Matrix.Translation(-(o.matrix_world.inverted() @ w)))
    o.matrix_world = Matrix.Translation(w) @ o.matrix_world.to_3x3().to_4x4()
    return o


def tag(o, **flags):
    """Set node extras: noshadow, norecv, nogi, fixed, refl, mx_detail (minimum q.detail), shadow2."""
    for ob in (o if isinstance(o, (list, tuple)) else [o]):
        for k, v in flags.items():
            ob[k] = v
    return o


def collider(lo, hi, mat='concrete', **kw):
    _state['colliders'].append({'min': list(lo), 'max': list(hi), 'mat': mat, **kw})


def anchor(name, pos, yaw=0.0):
    _state['anchors'][name] = [round(pos[0], 3), round(pos[1], 3), round(pos[2], 3), round(yaw, 4)]


# ------------------------------------------------------------------ lights and markers

def _aim(o, d):
    o.rotation_euler = G(*d).to_track_quat('-Z', 'Y').to_euler()


def _empty(name, pos, key, d, direction=None):
    o = bpy.data.objects.new(name, None); o.empty_display_size = 0.3; o.location = G(*pos)
    bpy.context.scene.collection.objects.link(o)
    o[key] = json.dumps(d)
    if direction is not None:
        _aim(o, direction)
    return o


def light(name, pos, color='#ffffff', intensity=10.0, range=12.0, target=None, angle=0.6, penumbra=0.5, type=None, radius=0.05,
          runtime=True, bake=True, **extra):
    """Practical light in runtime units (same numbers as R.addLight). Creates a Cycles light for baking
    and previews, and a marker the runtime turns into a live light.
    extra: shadow, flicker, volumetric, specular, priority, beam, only, bounce. runtime=False bakes only."""
    type = type or ('spot' if target else 'point')
    d = dict(type=type, color=color, intensity=intensity, range=range, name=name, **extra)
    if radius != 0.05:
        d['radius'] = radius
    spot = type in ('spot', 'area')
    direction = None
    if spot:
        tgt = target or (pos[0], pos[1] - 1, pos[2])
        direction = tuple(t - p for t, p in zip(tgt, pos))
        d.update(target=list(tgt), angle=angle if type == 'spot' else extra.get('angle', 1.3), penumbra=penumbra if type == 'spot' else 1.0)
    if bake:
        ld = bpy.data.lights.new(name, 'SPOT' if spot else 'POINT')
        ld.energy = intensity * 4 * math.pi; ld.color = _hex(color); ld.shadow_soft_size = max(radius, 0.02)
        if spot:
            ld.spot_size = min(math.pi, d['angle'] * 2); ld.spot_blend = d['penumbra']
        lo = bpy.data.objects.new('L_' + name, ld); lo.location = G(*pos); bpy.context.scene.collection.objects.link(lo)
        if direction:
            _aim(lo, direction)
    if runtime:
        _state['lights'].append(d)
        return _empty('light_' + name, pos, 'mx_light', d, direction)


def sun(direction=(0.4, 0.8, 0.3), color='#ffffff', intensity=3.0, soft=1.0):
    """Sun for baking and previews. `direction` points toward the sun, as in env.sun.dir."""
    ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = intensity; ld.color = _hex(color); ld.angle = math.radians(1.5 * soft)
    o = bpy.data.objects.new('L_sun', ld); bpy.context.scene.collection.objects.link(o)
    _aim(o, tuple(-v for v in direction)); o['mx_sun'] = 1
    return o


def world(color='#b8c4c8', intensity=0.5):
    """Uniform sky for baking. `intensity` matches env.ambient.intensity."""
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (*_hex(color), 1); bg.inputs[1].default_value = intensity / math.pi
    return w


def volume(name, pos, type='fog', target=None, **d):
    """Local volume marker; fields as R.addVolume (size, density, color, intensity, length, ...)."""
    d = dict(type=type, **d)
    if target:
        d['target'] = list(target)
    return _empty('vol_' + name, pos, 'mx_volume', d)


def probe(name, pos, box=None, **d):
    """Reflection probe. box=(x0,y0,z0,x1,y1,z1) enables box projection."""
    if box:
        d['box'] = list(box)
    return _empty('probe_' + name, pos, 'mx_probe', d)


# ------------------------------------------------------------------ optimisation

def _meshes(objs=None):
    return [o for o in (objs if objs is not None else bpy.context.scene.objects) if o.type == 'MESH']


def _static(o):
    return o.type == 'MESH' and not o.name.startswith(('prop_', 'col_', 'frag_')) and not o.get('mx_inst') and not o.get('keep') and o.parent is None


def _kind(o):
    for s in o.material_slots:
        if s.material and s.material.name.startswith('lib_'):
            return MATERIALS[resolve(s.material.name.split('.')[0])]['kind']
    return 'own'


def ensure_uv(objs=None):
    bpy.context.view_layer.update()
    for o in _meshes(objs):
        if not o.data.uv_layers:
            box_uv(o)
        elif o.data.uv_layers[0].name not in ('UVMap',) and _static(o):
            o.data.uv_layers[0].name = 'UVMap'


def merge_static(cell=0, objs=None):
    """Join static meshes that share flags (and optionally a `cell`-metre grid square) to cut draw calls.
    Props, colliders, instances and objects tagged keep=1 stay separate."""
    ensure_uv(objs)
    groups = {}
    for o in _meshes(objs):
        if not _static(o):
            continue
        k = _kind(o)
        flags = tuple(sorted((a, str(o[a])) for a in o.keys()))
        c = o.matrix_world @ (sum((Vector(v) for v in o.bound_box), Vector()) / 8)
        key = (k if k in ('glass', 'emissive', 'screen', 'mirror', 'water') else 'solid', flags, (math.floor(c.x / cell), math.floor(c.y / cell)) if cell else ())
        groups.setdefault(key, []).append(o)
    out = []
    for i, (key, g) in enumerate(groups.items()):
        for o in g:
            if o.modifiers or o.data.users > 1:
                o.data = o.data.copy(); apply_all(o)
        o = join(g, f'static_{key[0]}_{i}') if len(g) > 1 else g[0]
        out.append(o)
    return out


def cull_outside(objs, lo, hi, pad=0.02):
    """Delete faces lying outside the box lo..hi and facing away from it (backs of walls). Saves
    lightmap space and triangles in enclosed interiors."""
    c = G(*[(a + b) / 2 for a, b in zip(lo, hi)]); half = Vector([(h - l) / 2 for l, h in zip(lo, hi)]); half = Vector((half.x, half.z, half.y))
    for o in _meshes(objs):
        bm = bmesh.new(); bm.from_mesh(o.data); Mw = o.matrix_world; N3 = Mw.to_3x3(); kill = []
        for f in bm.faces:
            p = Mw @ f.calc_center_median() - c; n = (N3 @ f.normal).normalized()
            if any(abs(p[i]) > half[i] + pad and n[i] * p[i] > 0 and abs(n[i]) > 0.9 for i in range(3)):
                kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()
    return objs


def report(objs=None):
    objs = _meshes(objs); seen = set(); calls = 0; t = 0
    for o in objs:
        if o.name.startswith('col_'):
            continue
        t += tris([o])
        if o.get('mx_inst'):
            if o.data.name in seen:
                continue
            seen.add(o.data.name)
        calls += max(1, len({p.material_index for p in o.data.polygons}))
    msg = f'[mx] {len(objs)} meshes, ~{calls} draw calls, {t} triangles'
    if calls > 250 or t > 400000:
        msg += '  WARNING: over the per-set budget (250 calls / 400k tris)'
    print(msg)
    return calls, t


# ------------------------------------------------------------------ baking

def _cycles(samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'
    sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 4; sc.cycles.sample_clamp_indirect = 10
    return sc


def _bakeable(objs=None):
    return [o for o in _meshes(objs) if _static(o) and _kind(o) in ('std', 'facade', 'own') and not o.get('nobake')]


class _BakeScope:
    """Hide what must not block light and optionally exclude the sun."""
    def __init__(self, include_sun):
        self.hidden = []
        for o in bpy.context.scene.objects:
            if o.hide_render:
                continue
            if (o.type == 'MESH' and (o.name.startswith(('col_', 'prop_')) or _kind(o) in ('glass',))) or (o.get('mx_sun') and not include_sun):
                o.hide_render = True; self.hidden.append(o)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        for o in self.hidden:
            o.hide_render = False


def _blur(a, mask, r=1):
    import numpy as np
    acc = a * mask[..., None]; w = mask.astype(np.float32)
    for ax in (0, 1):
        acc = sum(np.roll(acc, i, ax) * (r + 1 - abs(i)) for i in range(-r, r + 1))
        w = sum(np.roll(w, i, ax) * (r + 1 - abs(i)) for i in range(-r, r + 1))
    return acc / np.maximum(w, 1e-6)[..., None], w > 0


def _save(arr, path, quality=90):
    """Write display-encoded values unchanged."""
    import numpy as np
    h, w = arr.shape[:2]
    img = bpy.data.images.new('mx_out', w, h, alpha=False)
    px = np.ones((h, w, 4), np.float32); px[..., :3] = arr
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = path; img.file_format = 'WEBP' if path.endswith('.webp') else 'PNG'
    img.save(filepath=path, quality=quality)
    bpy.data.images.remove(img)


def _abs(path):
    return path if os.path.isabs(path) else os.path.join(mxb.GAME, path)


def bake_lightmap(objs, path, size=1024, samples=64, lm_range=None, include_sun=False, denoise=1, unwrap=True):
    """Bake diffuse light into a shared lightmap (same convention as mxb.bake_lightmap).
    lm_range=None picks one from the bright end of the bake. By default the sun is left out so it stays
    dynamic with live shadows; include_sun=True bakes it and tells the runtime to skip its diffuse."""
    import numpy as np
    path = _abs(path); os.makedirs(os.path.dirname(path), exist_ok=True)
    objs = list(objs); ensure_uv(objs)
    if unwrap:
        lightmap_uv(objs, margin=max(0.003, 4 / size))
    sc = _cycles(samples)
    img = bpy.data.images.new('lm_bake', size, size, alpha=True, float_buffer=True)
    img.generated_color = (0, 0, 0, 0)
    added = []
    for m in {s.material for o in objs for s in o.material_slots if s.material}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; added.append((m, n))
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers['lm']
    select(objs)
    with _BakeScope(include_sun):
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, use_clear=True)
    for m, n in added:
        m.node_tree.nodes.remove(n)
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers[0]; o.data.uv_layers[0].active_render = True; o['lm'] = 1
    px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(size, size, 4)
    bpy.data.images.remove(img)
    c = px[..., :3]; mask = (px[..., 3] > 0.5) & (c.sum(-1) > 0) if (px[..., 3] < 0.5).any() else c.sum(-1) > 0
    if not mask.any():
        mask = np.ones(mask.shape, bool)
    if lm_range is None:
        lm_range = float(max(0.25, np.percentile(c[mask].max(-1), 98.5) * 1.25))
    c = np.minimum(c, lm_range)
    for _ in range(denoise):
        b, _m = _blur(c, mask, 1); c = np.where(mask[..., None], b, c)
    filled = mask.copy()
    for _ in range(6):  # dilate into the gutters
        b, grown = _blur(c, filled, 2); c = np.where(filled[..., None], c, b); filled = filled | grown
    v = np.clip(c / lm_range, 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    _save(v, path)
    sc['lm'] = os.path.basename(path); sc['lm_range'] = round(lm_range, 4)
    if include_sun:
        sc['lm_sun'] = 1
    print(f'[mx] lightmap {path} range {lm_range:.2f}')
    return path


def subdivide(o, step=0.5):
    """Split long edges so vertex lighting has somewhere to live."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(8):
        long = [e for e in bm.edges if e.calc_length() > step * 1.4]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bm.to_mesh(o.data); bm.free()
    return o


def _colors(o, name='mxcol'):
    me = o.data
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    a = me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = a
    return a


def bake_vertex(objs, samples=64, vrange=None, include_sun=False, step=0.5):
    """Cheaper alternative to lightmaps: bake diffuse light per vertex. Subdivides to `step` metres."""
    import numpy as np
    objs = list(objs); sc = _cycles(samples)
    for o in objs:
        if step:
            subdivide(o, step)
        _colors(o)
    select(objs)
    sc.render.bake.target = 'VERTEX_COLORS'
    with _BakeScope(include_sun):
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True)
    sc.render.bake.target = 'IMAGE_TEXTURES'
    data = []
    for o in objs:
        a = o.data.color_attributes['mxcol']; buf = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', buf); data.append(buf.reshape(-1, 4))
    allc = np.concatenate(data)[:, :3]
    vrange = vrange or float(max(0.25, np.percentile(allc.max(-1), 98.5) * 1.25))
    for o, buf in zip(objs, data):
        buf[:, :3] = np.sqrt(np.clip(buf[:, :3] / vrange, 0, 1)); buf[:, 3] = 1
        o.data.color_attributes['mxcol'].data.foreach_set('color', buf.ravel()); o['vbake'] = round(vrange, 4)
    if include_sun:
        sc['lm_sun'] = 1
    return vrange


def masks(o, wear=1.0, grime=1.0, wet=0.0, ground=0.0, seed=0):
    """Paint per-vertex masks the runtime reads: R edge wear (convex edges), G grime (near the ground
    and in cavities), B wetness. Subdivide large faces first for variation."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    rnd = random.Random(seed); val = {}
    for v in bm.verts:
        conv = 0.0; conc = 0.0
        for e in v.link_edges:
            if len(e.link_faces) == 2:
                a = e.calc_face_angle_signed(0)
                conv = max(conv, a); conc = max(conc, -a)
        h = (o.matrix_world @ v.co).z - ground
        g = max(0.0, 1 - h / 0.8) * 0.7 + min(1, conc) * 0.6
        val[v.index] = (min(1, conv / 1.2) * wear, min(1, g * (0.7 + 0.6 * rnd.random())) * grime, wet, 1)
    bm.free()
    a = _colors(o)
    for i, l in enumerate(me.loops):
        a.data[i].color = val[l.vertex_index]
    o['masks'] = 1
    return o


def bake_probes(path, lo, hi, step=1.5, samples=64, include_sun=True, res=16):
    """Bake an irradiance probe grid to a .mxgi file. The runtime loads it instead of computing one,
    which gives characters and props Cycles-quality bounce light. Reference it from the glb
    (automatic) or env.gi."""
    import numpy as np
    path = _abs(path); os.makedirs(os.path.dirname(path), exist_ok=True)
    sc = _cycles(samples)
    n = [max(2, int(round((h - l) / step)) + 1) for l, h in zip(lo, hi)]
    st = [(h - l) / (k - 1) for l, h, k in zip(lo, hi, n)]
    cd = bpy.data.cameras.new('mxprobe'); cd.type = 'PANO'
    try:
        cd.panorama_type = 'EQUIRECTANGULAR'
    except AttributeError:
        cd.cycles.panorama_type = 'EQUIRECTANGULAR'
    cam = bpy.data.objects.new('mxprobe', cd); sc.collection.objects.link(cam)
    cam.rotation_euler = (math.pi / 2, 0, 0)  # looks along Blender +Y = game -Z
    old = (sc.camera, sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage, sc.render.filepath)
    W, H = res * 2, res
    sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'
    # directions per pixel in game space
    u = (np.arange(W) + 0.5) / W; v = (np.arange(H) + 0.5) / H   # v=0 bottom row
    lon = (u - 0.5) * 2 * np.pi; lat = (v - 0.5) * np.pi
    lon, lat = np.meshgrid(lon, lat)
    D = np.stack([np.cos(lat) * np.sin(lon), np.sin(lat), -np.cos(lat) * np.cos(lon)], -1).reshape(-1, 3)
    wgt = np.cos(lat).reshape(-1); wgt = wgt / wgt.sum()
    out = np.zeros((n[0] * n[1] * n[2], 12), np.float32)
    tmp = os.path.join(tempfile.mkdtemp(), 'p.exr'); sc.render.filepath = tmp
    with _BakeScope(include_sun):
        for k in range(n[2]):
            for j in range(n[1]):
                for i in range(n[0]):
                    cam.location = G(lo[0] + i * st[0], lo[1] + j * st[1], lo[2] + k * st[2])
                    bpy.ops.render.render(write_still=True)
                    im = bpy.data.images.load(tmp); px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im)
                    c = np.minimum(px.reshape(-1, 4)[:, :3], 50) * wgt[:, None]
                    c0 = c.sum(0) * np.pi; c1 = (c.T @ D) * 2 * np.pi
                    out[i + n[0] * (j + n[1] * k)] = np.concatenate([c0[:, None], c1], 1).ravel()
    sc.camera, sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage, sc.render.filepath = old
    bpy.data.objects.remove(cam)
    scale = float(max(1e-3, np.abs(out).max()))
    head = json.dumps({'min': list(lo), 'step': st, 'n': n, 'scale': scale})
    head += ' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(b'MXGI' + struct.pack('<I', len(head)) + head.encode() + np.round(out / scale * 32767).astype('<i2').tobytes())
    sc['gi'] = os.path.basename(path)
    print(f'[mx] probes {path} {n}')
    return path


# ------------------------------------------------------------------ preview and export

def preview(path, pos, look, fov=50, size=(960, 540), samples=32, exposure=0.0):
    """Quick Cycles still from a game-space camera, to judge a set before loading it in the game."""
    sc = _cycles(samples)
    cd = bpy.data.cameras.new('mxprev'); cd.sensor_fit = 'VERTICAL'; cd.angle_y = math.radians(fov); cd.clip_start = 0.05; cd.clip_end = 3000
    cam = bpy.data.objects.new('mxprev', cd); sc.collection.objects.link(cam); cam.location = G(*pos)
    cam.rotation_euler = (G(*look) - G(*pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'; sc.view_settings.exposure = exposure; sc.cycles.use_denoising = True
    sc.render.filepath = path
    hidden = [o for o in sc.objects if o.name.startswith('col_') and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    bpy.ops.render.render(write_still=True)
    for o in hidden:
        o.hide_render = False
    bpy.data.objects.remove(cam)
    return path


def _strip_preview():
    """Library textures must not be embedded in the glb."""
    saved = []
    for m in bpy.data.materials:
        if not m.name.startswith('lib_') or not m.node_tree:
            continue
        b = m.node_tree.nodes.get('Principled BSDF')
        if not b:
            continue
        for l in list(m.node_tree.links):
            if l.to_node == b:
                saved.append((m, l.from_socket, l.to_socket)); m.node_tree.links.remove(l)
    return saved


def export(path, objs=None, anim=False, **kw):
    """mxb.export that strips preview textures and carries vertex bakes and masks."""
    saved = _strip_preview()
    has_col = any(o.data.color_attributes.get('mxcol') for o in _meshes(objs))
    if has_col:
        for o in _meshes(objs):
            a = o.data.color_attributes.get('mxcol')
            if a:
                o.data.color_attributes.active_color = a
                o.data.color_attributes.render_color_index = o.data.color_attributes.find('mxcol')
        kw.setdefault('export_vertex_color', 'ACTIVE'); kw.setdefault('export_all_vertex_colors', False)
    try:
        return mxb.export(path, objs, anim, **kw)
    finally:
        for m, a, b in saved:
            m.node_tree.links.new(a, b)


def write_layout(path):
    """Write recorded colliders and anchors as an ES module for the set definition."""
    path = _abs(path); os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        f.write('// Generated by mxb_ext.write_layout.\n')
        f.write(f"export const colliders = {json.dumps(_state['colliders'])};\nexport const anchors = {json.dumps(_state['anchors'])};\n")
    return path


def finish(path, bake=None, merge=True, cell=0, size=1024, samples=64, include_sun=False, layout=None, **kw):
    """One call to wrap up a set: UVs, merge, optional bake ('lightmap' | 'vertex'), report, export."""
    ensure_uv()
    if merge:
        merge_static(cell)
    if bake == 'lightmap':
        bake_lightmap(_bakeable(), os.path.splitext(path)[0] + '.lm.webp', size=size, samples=samples, include_sun=include_sun)
    elif bake == 'vertex':
        bake_vertex([o for o in _bakeable() if _kind(o) != 'own'], samples=samples, include_sun=include_sun)
    if layout:
        write_layout(layout)
    report()
    return export(path, **kw)
