# Finishing pass for the plainer sets, run before they are rendered: hand-placed
# dressing and decals, then surface imperfections, worn edges, dirt in the creases,
# micro-bevels, panel seams and true displacement on coarse ground and masonry.
# It runs after a set is built, so the set itself comes out as it was.
import bpy, bmesh, math, os, random
from mathutils import Vector, noise
import kit, props
from kit import _mats, _info, box, slab, cyl, rod, obj, mat, prop, tube, lathe, ball, quad, group, cloth, glow, light, cushion, curtain, rubble, recolor

IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/electric-sheep/assets/img')

COARSE = {'brick_wall_006': 0.012, 'worn_asphalt': 0.01, 'concrete_floor_worn_001': 0.006, 'concrete_wall_008': 0.006, 'weathered_planks': 0.008}
SEAMED = ('concrete', 'garage_floor')
R = random.Random(0)

class G:
    """Shorthand for wiring nodes."""
    def __init__(s, nt): s.N, s.L = nt.nodes, nt.links
    def put(s, sock, v):
        if isinstance(v, bpy.types.NodeSocket): s.L.new(v, sock)
        elif v is not None: sock.default_value = v
    def node(s, t, *a, **kw):
        n = s.N.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        for i, v in enumerate(a): s.put(n.inputs[i], v)
        return n
    def math(s, op, a, b=None, c=None, clamp=False): return s.node('ShaderNodeMath', a, b, c, operation=op, use_clamp=clamp).outputs[0]
    def rng(s, v, a, b, c=0., d=1.): return s.node('ShaderNodeMapRange', v, a, b, c, d).outputs[0]
    def mix(s, f, a, b, blend='MIX'):
        n = s.node('ShaderNodeMix', data_type='RGBA', blend_type=blend); s.put(n.inputs[0], f); s.put(n.inputs[6], a); s.put(n.inputs[7], b); return n.outputs[2]
    def mixf(s, f, a, b):
        n = s.node('ShaderNodeMix', data_type='FLOAT'); s.put(n.inputs[0], f); s.put(n.inputs[2], a); s.put(n.inputs[3], b); return n.outputs[0]
    def scale(s, v, k):
        n = s.node('ShaderNodeVectorMath', v, operation='SCALE'); n.inputs['Scale'].default_value = k; return n.outputs[0]
    def img(s, path, vec, data=True, boxy=True):
        n = kit._img(s.N[0].id_data, path, data); s.put(n.inputs[0], vec)
        if boxy: n.projection = 'BOX'; n.projection_blend = 0.25
        return n

def src(sock): return sock.links[0].from_socket if sock.links else (tuple(sock.default_value) if hasattr(sock.default_value, '__len__') else sock.default_value)

def finish_mat(name, m, I, K, big):
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    if not b or not I['plain']: return
    g = G(nt); P = b.inputs; age = K['age']; tex = I['tex'] or ''
    metal = I['metal'] > 0.5; soft = I['cloth'] or any(w in tex for w in ('carpet', 'linen', 'wool', 'velvet', 'fabric', 'hessian', 'denim', 'jacquard')) and 'leather' not in tex
    if name in ('mirror', 'water', 'screenoff', 'groundfar', 'roofdark') or name.startswith('keep') or I['rough'] < 0.08: return
    geo = g.node('ShaderNodeNewGeometry'); pos = geo.outputs['Position']
    col, rough = src(P['Base Color']), src(P['Roughness'])
    wear = g.node('ShaderNodeSeparateColor', g.img(f'{IMG}/wear.webp', g.scale(pos, 0.45 if big else 1.1)).outputs[0]).outputs
    wide = g.node('ShaderNodeSeparateColor', g.img(f'{IMG}/wear.webp', g.scale(pos, 0.13)).outputs[0]).outputs
    # uneven gloss: smudges, and scratches on hard finishes
    if not soft:
        r = g.math('MULTIPLY_ADD', g.math('SUBTRACT', wear[0], 0.5), 0.35 + 0.2 * age, rough)
        if I['rough'] < 0.7: r = g.math('MULTIPLY_ADD', wear[1], 0.35, r)
        rough = g.math('ADD', r, 0.0, clamp=True)
        if I['coat']: g.put(P['Coat Roughness'], g.rng(wear[0], 0.3, 0.7, 0.03, 0.25))
    # broad mottling, so that no surface is one flat tone
    mott = g.rng(wide[0], 0.25, 0.75, 1 - 0.16 * age, 1 + 0.14 * age)
    col = g.mix(1.0, col, mott, 'MULTIPLY')
    if not tex and not soft:
        col = g.mix(1.0, col, g.rng(wear[0], 0.2, 0.8, 0.9, 1.06), 'MULTIPLY')
    nrm = g.node('ShaderNodeSeparateXYZ', geo.outputs['Normal']).outputs
    if big:
        # grime climbs from the floor; rain and soot run down walls
        z = g.node('ShaderNodeSeparateXYZ', pos).outputs[2]
        upright = g.rng(g.math('ABSOLUTE', nrm[2]), 0.5, 0.2)
        foot = g.math('MULTIPLY', g.rng(g.math('MULTIPLY_ADD', wide[2], 0.5, z), 0.75, 0.2), upright)
        streak = g.math('MULTIPLY', g.rng(wide[2], 0.55, 0.85), upright)
        dirt = g.math('MULTIPLY', g.math('MAXIMUM', foot, g.math('MULTIPLY', streak, 0.8 if K.get('out') else 0.45)), age, clamp=True)
        col = g.mix(dirt, col, (0.55, 0.5, 0.44, 1), 'MULTIPLY')
        if not soft: rough = g.mixf(dirt, rough, 0.9)
    # dirt gathers in creases and corners
    ao = g.node('ShaderNodeAmbientOcclusion', None, 0.35 if big else 0.08, samples=4)
    cav = g.math('MULTIPLY', g.rng(ao.outputs['AO'], 0.8, 0.2), 0.25 + 0.4 * age, clamp=True)
    cav = g.math('MULTIPLY', cav, g.rng(wear[0], 0.2, 0.7, 0.5, 1.2), clamp=True)
    col = g.mix(cav, col, (0.55, 0.5, 0.44, 1), 'MULTIPLY')
    if not soft and not big:
        # convex edges rubbed through
        ins = g.node('ShaderNodeAmbientOcclusion', None, 0.03 if big else 0.012, samples=4, inside=True, only_local=True)
        edge = g.math('MULTIPLY', g.rng(ins.outputs['AO'], 0.8, 0.45), g.rng(wear[0], 0.3, 0.6, 0.2, 1.4), clamp=True)
        edge = g.math('MULTIPLY', edge, min(1, 0.4 + age * 0.7), clamp=True)
        if metal:
            col = g.mix(edge, col, (1.5, 1.5, 1.5, 1), 'MULTIPLY'); rough = g.mixf(edge, rough, 0.22)
        elif 0.2 < I['metal'] or name.startswith('paint') or name in ('fr', 'filecab', 'booth', 'rad', 'kcab', 'ftop', 'tentf', 'duct') or name.startswith('enamel'):
            col = g.mix(edge, col, (0.32, 0.31, 0.3, 1) if 'kcab' != name else (0.25, 0.17, 0.1, 1)); rough = g.mixf(edge, rough, 0.4)
            if name != 'kcab': g.put(P['Metallic'], g.mixf(edge, I['metal'], 1.0))
        else:
            col = g.mix(g.math('MULTIPLY', edge, 0.7), col, g.mix(1.0, g.mix(1.0, col, (1.7, 1.6, 1.5, 1), 'MULTIPLY'), (0.03, 0.025, 0.02, 1), 'ADD'))
    g.put(P['Base Color'], col); g.put(P['Roughness'], rough)
    # micro-bevels on every hard edge
    bump = I['bump']
    if not soft and not big:
        bev = g.node('ShaderNodeBevel', 0.006 if big else 0.003, samples=4).outputs[0]
        if bump: g.put(bump.inputs['Normal'], bev)
        else:
            bump = g.node('ShaderNodeBump', 0.12, 0.002); g.put(bump.inputs['Height'], wear[0]); g.put(bump.inputs['Normal'], bev); g.put(P['Normal'], bump.outputs[0])
        if I['coat']: g.put(P['Coat Normal'], bev)
    # seams between cast panels
    if big and K.get('seams') and any(w in tex for w in SEAMED):
        sx = g.node('ShaderNodeSeparateXYZ', pos).outputs
        horiz = g.math('ADD', sx[0], sx[1]); vert = g.math('ADD', sx[2], g.math('MULTIPLY', sx[1], g.rng(nrm[2], 0.5, 0.7)))
        horiz = g.mixf(g.rng(nrm[2], 0.5, 0.7), horiz, sx[0])
        uv = g.node('ShaderNodeCombineXYZ', horiz, vert).outputs[0]
        br = g.node('ShaderNodeTexBrick', uv, offset=0.0); br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 2.4; br.inputs['Row Height'].default_value = 1.2 if 'floor' not in tex and 'terrazzo' not in tex else 2.4
        br.inputs['Mortar Size'].default_value = 0.006; br.inputs['Mortar Smooth'].default_value = 0.6
        seam = br.outputs['Factor']
        g.put(P['Base Color'], g.mix(seam, col, (0.55, 0.55, 0.55, 1), 'MULTIPLY'))
        if bump:
            b2 = g.node('ShaderNodeBump', 0.8, 0.006, invert=True); g.put(b2.inputs['Height'], seam); g.put(b2.inputs['Normal'], bump.outputs[0]); g.put(P['Normal'], b2.outputs[0])
    # real relief
    if tex in COARSE and I['hgt'] and big and K.get('relief', True):
        d = g.node('ShaderNodeDisplacement', I['hgt'].outputs[0], 0.6, COARSE[tex] * min(1.6, I['scale'] / 2.5))
        g.put(nt.nodes['Material Output'].inputs['Displacement'], d.outputs[0]); m.displacement_method = 'BOTH'
        return True

def bounds(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)])

def surfaces(K, cam):
    users = {}
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0]:
            users.setdefault(o.data.materials[0].name, []).append(o)
    for name, m in list(_mats.items()):
        I = _info.get(name); obs = users.get(m.name)
        if not I or not obs: continue
        sizes = [sorted((lambda a, b: b - a)(*bounds(o))) for o in obs]
        near = [o for o in obs if (Vector(o.matrix_world.translation) - cam).length < 60 or max(o.dimensions) > 20]
        if not near or max(max(s) for s in sizes) > 3000: continue
        big = max(s[1] for s in sizes) > 1.8
        if finish_mat(name, m, I, K, big):
            for o, s in zip(obs, sizes):
                if s[1] < 0.4 or o.get('nodepth') or len(o.data.polygons) > 80000: continue
                for md in list(o.modifiers):
                    if md.type == 'BEVEL': o.modifiers.remove(md)
                md = o.modifiers.new('dice', 'SUBSURF'); md.subdivision_type = 'SIMPLE'; md.use_adaptive_subdivision = True; md.adaptive_pixel_size = 4.0

def reskin(old, new):
    """Give everything made of one material another."""
    a, b = _mats[old], kit.M(new)
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE'):
            for i, m in enumerate(o.data.materials):
                if m == a: o.data.materials[i] = b

def drop(test):
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and o.data.materials and o.data.materials[0] and test(o, o.data.materials[0].name): bpy.data.objects.remove(o)

def papered(name, img, scale=1.0, rough=0.8, grime=0.2, val=1.0):
    """A generated texture tiled over walls."""
    m, nt, b = kit._new(name); g = G(nt)
    t = g.img(f'{kit.GEN}/{img}.png', g.scale(g.node('ShaderNodeTexCoord').outputs['Object'], 1 / scale), data=False); t.projection_blend = 0.05
    nz = g.node('ShaderNodeTexNoise', g.node('ShaderNodeTexCoord').outputs['Object'], 1.3, 8).outputs[0]
    c = g.mix(1.0, t.outputs[0], g.rng(nz, 0.35, 0.65, val * (1 - grime * 0.8), val), 'MULTIPLY')
    g.put(b.inputs['Base Color'], c); b.inputs['Roughness'].default_value = rough
    bn = g.node('ShaderNodeBump', 0.3, 0.002); g.put(bn.inputs['Height'], t.outputs[0]); g.put(b.inputs['Normal'], bn.outputs[0])
    _mats[name] = m; _info[name] = dict(tex=img, scale=scale, rough=rough, metal=0, plain=True, cloth=False, grime=grime, coat=0, bump=bn, hgt=None)
    return m

# ------------------------------------------------------------------ decals
def decal(img, c, w, h=None, n=(0, -1, 0), spin=0.0, k=1.0, tint=None, rough=0.8, lift=0.004):
    """A flat mark lying on the surface at c that faces n. On floors the top of the image points along +y."""
    h = h or w; name = f'd_{img}_{k}_{tint}_{rough}'
    if name not in _mats:
        m, nt, b = kit._new(name); g = G(nt); t = kit._img(nt, f'{kit.GEN}/{img}.png'); t.extension = 'EXTEND'
        g.put(b.inputs['Base Color'], g.mix(1.0, t.outputs[0], (*tint, 1), 'MULTIPLY') if tint else t.outputs[0])
        g.put(b.inputs['Alpha'], g.math('MULTIPLY', t.outputs[1], k)); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.3
        _mats[name] = m
    n = Vector(n).normalized(); up = Vector((0, 0, 1)) if abs(n.z) < 0.7 else Vector((0, 1, 0))
    x = up.cross(n).normalized(); y = n.cross(x); a = math.radians(spin)
    x, y = x * math.cos(a) + y * math.sin(a), y * math.cos(a) - x * math.sin(a)
    bm = bmesh.new(); uv = bm.loops.layers.uv.new(); c = Vector(c) + n * lift
    f = bm.faces.new([bm.verts.new(c + x * i * w / 2 + y * j * h / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = t
    o = obj('decal', bm, name); o['nodepth'] = 1; o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False
    return o

UP, S, E, W_ = (0, 0, 1), (0, -1, 0), (1, 0, 0), (-1, 0, 0)
def floor(img, x, y, w, h=None, spin=0, k=0.8, z=0.0, **kw): return decal(img, (x, y, z), w, h, UP, spin, k, **kw)

# ------------------------------------------------------------------ fittings
def pipes(a, b, n=3, r=0.03, m='steel', step=(0, 0, -1), every=1.5):
    a, b = Vector(a), Vector(b); L = (b - a).length; d = (b - a).normalized()
    for i in range(n):
        o = Vector(step) * (i * r * 3.4); rr = r * (1 - i * 0.2); rod(a + o, b + o, rr, m, 14)
        for k in range(int(L / every) + 1):
            c = a + d * min(L - 0.05, 0.3 + k * every) + o; rod(c - d * 0.03, c + d * 0.03, rr * 1.35, m, 14)

def vent(c, w, h, rot=0, m='steel'):
    g = group(c, rot); box((w, 0.03, h), (0, -0.015, 0), m, 0.006, parent=g); box((w - 0.06, 0.01, h - 0.06), (0, -0.03, 0), 'black', 0, parent=g)
    n = int((h - 0.06) / 0.04)
    for i in range(n): box((w - 0.07, 0.03, 0.008), (0, -0.04, -h / 2 + 0.05 + i * (h - 0.1) / max(1, n - 1)), m, 0, rot=(35, 0, 0), parent=g)

def cable(pts, r=0.01, m='rubber'): return tube(pts, r, m)
def sag(a, b, drop_=0.3, r=0.01, m='rubber'):
    a, b = Vector(a), Vector(b); return cable([a.lerp(b, t / 8) - Vector((0, 0, drop_ * 4 * (t / 8) * (1 - t / 8))) for t in range(9)], r, m)
def trail(pts, r=0.012, z=0.0): return cable([(x, y, z + r) for x, y in pts], r)

def crown(w, y0, y1, h, m='cream'):
    for t, d in ((0.03, 0.09), (0.06, 0.06), (0.11, 0.03)):
        slab(-w / 2, w / 2, y1 - d, y1, h - t, h, m, 0.005)
        for s in (-1, 1): slab(s * w / 2, s * (w / 2 - d), y0, y1, h - t, h, m, 0.005)

def panels(g, u0, u1, z0, z1, m, cell=0.7, d=0.0):
    """Raised panelling on a wall group whose face is at y = d, looking toward -y."""
    slab(u0, u1, d - 0.015, d, z0, z1, m, 0.003, parent=g); slab(u0, u1, d - 0.04, d, z1, z1 + 0.05, m, 0.01, parent=g)
    n = max(1, round((u1 - u0) / cell))
    for i in range(n):
        a = u0 + (u1 - u0) * i / n; b = u0 + (u1 - u0) * (i + 1) / n
        slab(a + 0.07, b - 0.07, d - 0.03, d - 0.01, z0 + 0.14, z1 - 0.1, m, 0.012, parent=g)

def frame_on(g, u0, u1, z0, z1, m, t=0.025, d=0.0, p=0.02):
    """A moulded rectangle."""
    for a, b, c, e in ((u0, u1, z0, z0 + t), (u0, u1, z1 - t, z1), (u0, u0 + t, z0, z1), (u1 - t, u1, z0, z1)):
        slab(a, b, d - p, d, c, e, m, 0.006, parent=g)

def books(p, n=5, a=0):
    z = p[2]
    for i in range(n):
        t = R.uniform(0.025, 0.045); c = R.choice([(0.2, 0.05, 0.04), (0.05, 0.09, 0.13), (0.08, 0.12, 0.07), (0.3, 0.22, 0.12), (0.12, 0.08, 0.05)])
        w, l, r = R.uniform(0.15, 0.2), R.uniform(0.21, 0.26), a + R.uniform(-12, 12)
        g = group((p[0] + R.uniform(-.015, .015), p[1] + R.uniform(-.015, .015), z), r)
        box((w, l, t), (0, 0, t / 2), mat(f'fb{c}', c, 0.6, grime=0.3), 0.003, parent=g); box((w - 0.01, l - 0.012, t - 0.008), (0.007, 0, t / 2), 'paperw', 0, parent=g); z += t
    return z

def files(p, n=8, a=0):
    z = p[2]; m = mat('manila', (0.5, 0.4, 0.24), 0.8, grime=0.3)
    for i in range(n):
        t = R.uniform(0.012, 0.035); box((0.24, 0.31, t), (p[0], p[1], z + t / 2), m if i % 3 else 'paperw', 0.003, rot=(0, 0, a + R.uniform(-10, 10))); z += t
    return z

def wastebin(p):
    lathe([(0.001, 0), (0.12, 0), (0.15, 0.32), (0.145, 0.32), (0.115, 0.01), (0.001, 0.01)], p, mat('enamelbin', (0.2, 0.22, 0.2), 0.5, 0.5, grime=0.4), 24)
    for i in range(4): ball(0.05, (p[0] + R.uniform(-.06, .06), p[1] + R.uniform(-.06, .06), p[2] + 0.29), 'paperw', seg=8)

def blanket(c, w, d, m, over=0.2, sides=(-1, 1), foot=True, rot=0, fold=0.02, seed=0):
    """Cloth lying on a top of size w x d at c, hanging `over` down the chosen sides."""
    bm = bmesh.new(); nx, ny = 48, 48; vs = []
    ex0, ex1, ey0 = (over if -1 in sides else 0), (over if 1 in sides else 0), (over if foot else 0)
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            u = -w / 2 - ex0 + (w + ex0 + ex1) * i / nx; v = -d / 2 - ey0 + (d + ey0) * j / ny
            ox = max(0, abs(u) - w / 2); oy = max(0, -d / 2 - v); o = max(ox, oy)
            nz = noise.noise(Vector((u * 3 + seed, v * 3, seed))) ; nz2 = noise.noise(Vector((u * 9, v * 9 + seed, 3)))
            rip = math.sin((v if ox > oy else u) * 22 + nz * 4) * 0.012 * min(1, o * 8)
            out = 0.03 * math.sin(min(1, o / 0.05) * 1.57) + rip + o * 0.08
            x = math.copysign(w / 2 + out, u) if ox else u; y = -d / 2 - out if oy else v
            z = -max(0, o - 0.02) + (fold * (nz + 0.4 * nz2) + fold) * (1 - min(1, o * 10))
            row.append(bm.verts.new((x, y, z)))
        vs.append(row)
    for j in range(ny):
        for i in range(nx): bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    o = obj('cloth', bm, m, c, (0, 0, rot), smooth=True); o.modifiers.new('t', 'SOLIDIFY').thickness = 0.012
    return o

def stack(c, names, a=0):
    z = c[2]
    for nm in names:
        o = prop(nm, (c[0] + R.uniform(-.03, .03), c[1] + R.uniform(-.03, .03), z), a + R.uniform(-12, 12)); z += o['size'][2] * 0.98
    return z

def crate(c, a=0, s=(0.8, 0.45, 0.3), m=None):
    """A field case with ribs and latches."""
    m = m or mat('enamelcase', (0.09, 0.11, 0.08), 0.55, grime=0.4); w, d, h = s; g = group(c, a)
    box((w, d, h), (0, 0, h / 2), m, 0.015, parent=g); box((w + 0.02, d + 0.02, 0.03), (0, 0, h * 0.72), m, 0.008, parent=g)
    for x in (-0.3, 0.3):
        box((0.04, d + 0.03, h + 0.01), (x * w, 0, h / 2), m, 0.008, parent=g); box((0.05, 0.02, 0.08), (x * w * 0.6, -d / 2 - 0.012, h * 0.7), 'steel', 0.004, parent=g)
    return g

def cone(c):
    x, y, z = c; o = mat('cone2', (0.75, 0.18, 0.02), 0.55, grime=0.4)
    box((0.36, 0.36, 0.03), (x, y, z + 0.015), 'rubber', 0.01, rot=(0, 0, R.uniform(0, 90)))
    lathe([(0.14, 0.03), (0.03, 0.62), (0.001, 0.62)], c, o, 24)
    lathe([(0.0985, 0.26), (0.0815, 0.35)], c, mat('refl', (0.8, 0.8, 0.8), 0.3), 24)

def beacon(c, col=(1, 0.45, 0.05), k=12):
    x, y, z = c; cyl(0.07, 0.05, (x, y, z + 0.025), 'black', 16); o = cyl(0.055, 0.1, (x, y, z + 0.1), glow(f'bc{col}', col, 10), 16); o.visible_shadow = False
    light('POINT', (x, y, z + 0.2), k, col, size=0.05)

def tank(c, r=2.2, h=4.0, legs=4.0):
    """A rooftop water tower."""
    x, y, z = c; wood = mat('tankw', tex='weathered_planks', scale=2, rough=0.9, grime=0.5, val=0.7); iron = mat('tanki', (0.06, 0.055, 0.05), 0.7, 0.5)
    for i in range(4):
        a = i * 1.5708 + 0.785; b = a + 1.5708; p = (x + math.cos(a) * r * 0.85, y + math.sin(a) * r * 0.85); q = (x + math.cos(b) * r * 0.85, y + math.sin(b) * r * 0.85)
        rod((*p, z), (*p, z + legs), 0.12, iron, 8); rod((*p, z), (*q, z + legs), 0.04, iron, 6); rod((*q, z), (*p, z + legs), 0.04, iron, 6)
    cyl(r * 1.15, 0.2, (x, y, z + legs), iron, 24); cyl(r, h, (x, y, z + legs + h / 2), wood, 32)
    for k in range(6): cyl(r + 0.03, 0.06, (x, y, z + legs + 0.3 + k * h / 6), iron, 32)
    cyl(r * 1.08, r * 0.7, (x, y, z + legs + h + r * 0.35), iron, 32, r2=0.05); ball(0.15, (x, y, z + legs + h + r * 0.7), iron, seg=8)

def mast(c, h=8, m='steel'):
    x, y, z = c
    for i in range(3):
        a = i * 2.094; rod((x + math.cos(a) * 0.5, y + math.sin(a) * 0.5, z), (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, z + h), 0.03, m, 6)
    for k in range(int(h)):
        for i in range(3):
            f0, f1 = k / h, (k + 1) / h; a, b = i * 2.094, (i + 1) * 2.094; r0, r1 = 0.5 - 0.4 * f0, 0.5 - 0.4 * f1
            rod((x + math.cos(a) * r0, y + math.sin(a) * r0, z + k), (x + math.cos(b) * r1, y + math.sin(b) * r1, z + k + 1), 0.015, m, 4)
    rod((x, y, z + h), (x, y, z + h + 2), 0.02, m, 6)
    for k in (0.6, 0.8): rod((x - 0.8, y, z + h * k), (x + 0.8, y, z + h * k), 0.02, m, 6)

def stackpipe(c, r=0.15, h=1.2, m='rust'):
    x, y, z = c; cyl(r * 1.6, 0.15, (x, y, z + 0.07), m, 20); cyl(r, h, (x, y, z + h / 2), m, 20)
    cyl(r * 1.1, 0.05, (x, y, z + h * 0.6), m, 20); cyl(r * 1.9, r * 1.2, (x, y, z + h + r * 1.1), m, 20, r2=0.02)
    for i in range(3): a = i * 2.09; rod((x + math.cos(a) * r, y + math.sin(a) * r, z + h - 0.05), (x + math.cos(a) * r * 1.3, y + math.sin(a) * r * 1.3, z + h + r * 0.7), 0.012, m, 6)

def mesh_fence(a, b, h=2.2, z=0.0, m='steel'):
    a, b = Vector((*a, z)), Vector((*b, z)); L = (b - a).length; d = (b - a).normalized(); n = max(1, round(L / 2.5))
    for i in range(n + 1): p = a + d * (L * i / n); rod(p, p + Vector((0, 0, h)), 0.035, m, 10)
    rod(a + Vector((0, 0, h)), b + Vector((0, 0, h)), 0.025, m, 8)
    bm = bmesh.new(); s = 0.12; up = Vector((0, 0, 1))
    for sg in (-1, 1):
        t = -h
        while t < L:
            u0, u1 = max(0, t), min(L, t + h)
            if u1 > u0:
                p = a + d * u0 + up * ((u0 - t) if sg > 0 else h - (u0 - t)); q = a + d * u1 + up * ((u1 - t) if sg > 0 else h - (u1 - t))
                e = up * 0.004; bm.faces.new([bm.verts.new(v) for v in (p - e, q - e, q + e, p + e)])
            t += s
    obj('mesh', bm, m)['nodepth'] = 1

def duct(a, b, w=0.5, h=0.35, m=None):
    m = m or mat('duct', (0.3, 0.31, 0.31), 0.55, 0.7, grime=0.6); a, b = Vector(a), Vector(b); L = (b - a).length
    g = group((a + b) / 2, math.degrees(math.atan2(b.y - a.y, b.x - a.x))); box((L, w, h), (0, 0, 0), m, 0.01, parent=g)
    for i in range(int(L / 1.2) + 1): box((0.04, w + 0.04, h + 0.04), (-L / 2 + 0.1 + i * 1.2, 0, 0), m, 0.006, parent=g)

def socket(c, rot=0):
    g = group(c, rot); box((0.08, 0.012, 0.12), (0, -0.006, 0), 'cream', 0.003, parent=g)
    for z in (-0.025, 0.025): box((0.03, 0.004, 0.02), (0, -0.013, z), 'black', 0, parent=g)

def jars(x0, x1, y, z, n=8):
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n; h = R.uniform(0.1, 0.22); r = R.uniform(0.03, 0.05)
        c = R.choice([(0.3, 0.15, 0.05), (0.1, 0.2, 0.15), (0.5, 0.5, 0.45), (0.15, 0.2, 0.3), (0.4, 0.35, 0.2)])
        cyl(r, h, (x, y + R.uniform(-.03, .03), z + h / 2), mat(f'jar{c}', c, 0.25, coat=0.5), 16); cyl(r * 1.05, 0.025, (x, y, z + h + 0.01), 'steel', 16)

def wallshelf(c, w, rot=0, m='darkwood', d=0.25):
    g = group(c, rot); box((w, d, 0.03), (0, -d / 2, -0.015), m, 0.005, parent=g)
    for s in (-0.4, 0.4): rod((s * w, 0, -0.2), (s * w, -d * 0.8, -0.03), 0.01, 'steel', 8, parent=g)

# ------------------------------------------------------------------ sets
DRESS = {}
def dress(age, **kw):
    def f(fn): DRESS[fn.__name__] = (fn, dict(age=age, **kw)); return fn
    return f

@dress(0.35, relief=False)
def bedroom():
    y1, H = 4.5, 2.7
    reskin('bwall', papered('bwall2', 'wp3', 1.6, 0.85, 0.25, 0.8))
    trim = mat('trim', (0.55, 0.52, 0.46), 0.45, grime=0.15)
    crown(5.4, -1, y1, H, trim)
    back = group((0, y1, 0)); east = group((2.7, 0, 0), -90); west = group((-2.7, 0, 0), 90)
    # east group: local x runs toward -y, local -y toward -x
    panels(back, -2.7, 2.7, 0, 1.05, 'walnut', 0.675); panels(east, -4.5, 1, 0, 0.82, 'walnut', 0.7); panels(west, -1, 4.5, 0, 1.05, 'walnut', 0.7)
    # window casing, sill, curtains and a radiator
    frame_on(east, -2.88, -0.72, 0.84, 2.38, trim, 0.08, 0, 0.03); slab(-2.95, -0.65, -0.1, 0, 0.86, 0.9, trim, 0.008, parent=east)
    cur = cloth('bcur', (0.32, 0.2, 0.1), 'rough_linen', 0.5)
    for a, b in ((0.3, 0.95), (2.65, 3.3)):
        o = curtain(a, b, 0, 0.05, 2.5, cur, 6, 0.05); o.rotation_euler.z = math.pi / 2; o.location.x = 2.56
    rod((2.56, 0.2, 2.52), (2.56, 3.4, 2.52), 0.015, 'brass')
    props.radiator((2.58, 1.8, -0.05), -90, 14)
    # prints over the beds
    props.frame((-1.25, y1 - 0.01, 1.75), 0.5, 0.6, 'print0', 0, 'darkwood', 0.035); props.frame((1.25, y1 - 0.01, 1.75), 0.5, 0.6, 'print1', 0, 'darkwood', 0.035)
    # bedding that hangs over the frames
    drop(lambda o, m: m in ('bl1', 'bl2'))
    for x, m, sd in ((-1.2, 'bl1', 1), (1.2, 'bl2', 5)):
        blanket((x, 3.05, 0.565), 1.0, 1.4, m, 0.24, fold=0.025, seed=sd)
        cushion((1.04, 0.28, 0.05), (x, 3.72, 0.6), 'linen', puff=0.2)
        for sx in (-1, 1):
            for sy in (-1, 1): cyl(0.025, 0.16, (x + sx * 0.48, 3.35 + sy * 0.98, 0.08), 'darkwood', 12, r2=0.035)
        box((1.16, 0.09, 0.05), (x, 4.4, 1.02), 'darkwood', 0.012)
    blanket((-1.2, 2.62, 0.61), 1.06, 0.4, cloth('throw', (0.35, 0.3, 0.2), 'poly_wool_herringbone', 0.4), 0.3, foot=False, fold=0.015, seed=9)
    props.flat((-1.15, 3.1, 0.62), 0.2, 0.27, 'sidney', 25, 0.012)
    # bedside and corners
    books((-0.5, 4.2, 0), 6, 10); props.flat((-0.5, 4.2, 0.215), 0.16, 0.21, 'news', -10, 0.006)
    for dx in (0, 0.13): cushion((0.1, 0.26, 0.06), (0.42 + dx, 2.75 + dx * 0.3, 0.035), cloth('slip', (0.12, 0.08, 0.06)), rot=(0, 0, 20 + dx * 100), puff=0.4)
    books((2.1, 3.6, 0), 5, 60)
    prop('vintage_suitcase', (-2.3, 3.3, 0), 80, 0.9, only=0)
    socket((0.45, y1 - 0.03, 0.3)); socket((-2.0, y1 - 0.03, 1.25), 0)
    # ceiling light, off
    lathe([(0.001, -0.14), (0.12, -0.12), (0.2, -0.04), (0.21, 0)], (0.2, 2.6, H), mat('keepglass', (0.7, 0.65, 0.55), 0.3, sss=0.3), 32); cyl(0.22, 0.02, (0.2, 2.6, H - 0.01), 'brass')
    decal('d_damp0', (2.0, y1, 2.25), 1.0, k=0.25)

@dress(0.9, out=True, seams=True)
def checkpoint():
    # overpass: girders, pier caps, markings and lamps beneath
    for y in (16.6, 19, 23, 25.4): slab(-40, 40, y - 0.3, y + 0.3, 7.3, 8, 'cconc', 0.03)
    for x in range(-36, 37, 4): slab(x - 0.2, x + 0.2, 16.6, 25.4, 7.5, 8, 'cconc', 0.02)
    for x in (-12, -4, 4, 12):
        slab(x - 1.6, x + 1.6, 19.8, 22.2, 6.6, 7.5, 'cconc', 0.05); slab(x - 0.9, x + 0.9, 19.8, 22.2, 0, 0.6, 'cconc', 0.04)
        decal('d_hazard', (x, 20, 1.3), 1.4, 0.35, lift=0.012); decal('d_run0', (x, 20, 5.2), 1.4, 2.8, k=0.8, lift=0.012)
        decal('d_hazard', (x + (0.7 if x < 0 else -0.7), 21, 1.3), 2.0, 0.35, E if x < 0 else W_, lift=0.012)
    decal('d_lane', (-4, 20, 2.6), 1.3, 0.33, lift=0.012)
    sod = (1, 0.6, 0.25)
    for x in (-8, 0, 8):
        box((1.6, 0.4, 0.12), (x, 21, 7.9), glow('sod', sod, 12), 0); light('POINT', (x, 21, 7.2), 900, sod, size=0.6)
    light('POINT', (0, 17, 4), 200, (0.6, 0.7, 1), size=1.5)
    # a lit gantry sign and more of the queue
    for x in (-3.2, 3.2): rod((x, 12.5, 0), (x, 12.5, 4.6), 0.07, 'steel')
    rod((-3.2, 12.5, 4.5), (3.2, 12.5, 4.5), 0.06, 'steel'); rod((-3.2, 12.5, 3.7), (3.2, 12.5, 3.7), 0.04, 'steel')
    props.frame((0, 12.4, 4.1), 3.6, 0.9, 's_wedge', 0, 'black', 0.05, emit=0.7)
    for x in (-2.4, 2.4): beacon((x, 12.5, 4.55))
    for x, y, c in ((1.2, 24, (0.2, 0.1, 0.1)), (-0.8, 38, (0.3, 0.3, 0.3)), (2.5, 46, (0.1, 0.12, 0.2))): props.hovercar((x, y, 0.05), R.uniform(-6, 6), c)
    mesh_fence((-12, 13.5), (-3.4, 12.6)); mesh_fence((3.4, 12.6), (12, 14.5))
    # road markings and wear
    for x in (-1.3, 1.3): floor('d_paint', x, 8, 6, 0.12, 90, 0.4, tint=(0.6, 0.45, 0.15), rough=0.6)
    floor('d_stop', 0, 6.6, 2.0, 1.0, 0, 0.4, tint=(0.6, 0.6, 0.6), rough=0.6); floor('d_paint', 0, 5.9, 2.5, 0.2, 0, 0.4, tint=(0.6, 0.6, 0.6), rough=0.6)
    floor('d_oil0', -0.6, 2.6, 1.8, k=0.7, rough=0.3); floor('d_oil1', 1.4, 7.2, 2.2, spin=70, k=0.7, rough=0.3); floor('d_crack0', 0.8, 2.4, 2.0, spin=40, k=0.8)
    drop(lambda o, m: m == 'cone')
    for i in range(6): cone((-3.2 - (i % 2) * 0.1, 3 + i * 1.0, 0))
    for x in (-2.1, 2.1): beacon((x, 8.6, 1.2)); box((0.5, 0.5, 0.08), (x, 8.6, 0.04), 'rubber', 0.01)
    for i in (-3, -2, 2, 3): beacon((i * 1.7, 9 + abs(i) * 0.5, 1.1), k=6)
    # the booth
    reskin('booth', mat('booth2', tex='blue_metal_plate', scale=2.5, rough=0.5, metal=0.4, grime=0.4, sat=0.6, val=0.8))
    drop(lambda o, m: m == 'bw')
    fr = mat('enameltrim', (0.1, 0.11, 0.13), 0.5, 0.3, grime=0.3)
    quad(1.7, 1.0, (2.595, 5.25, 1.7), mat('bwin', img='booth_in', emit='img', k=1.6, rough=0.15), rot=(0, 0, -90))
    side = group((2.6, 0, 0), -90); frame_on(side, -6.16, -4.34, 1.14, 2.26, fr, 0.06, 0, 0.05); slab(-5.27, -5.23, -0.03, 0, 1.2, 2.2, fr, 0.005, parent=side)
    slab(-6.25, -4.25, -0.25, 0, 1.1, 1.14, 'steel', 0.008, parent=side)
    slab(2.45, 5.15, 3.85, 6.65, 2.8, 2.95, fr, 0.02); slab(2.57, 5.03, 3.97, 6.53, 0, 0.25, fr, 0.01)
    for y in (4.0, 6.5): box((0.08, 0.08, 2.8), (2.6, y, 1.4), fr, 0.01)
    vent((2.6, 5.6, 0.65), 0.6, 0.4, -90, fr); decal('d_sfpd', (2.6, 4.75, 0.7), 0.7, 0.23, W_, k=0.8)
    decal('d_run1', (2.6, 5.0, 2.5), 1.2, 0.6, W_, k=0.5)
    prop('security_camera_01', (2.5, 4.2, 2.5), -60)
    light('AREA', (2.4, 5.25, 1.7), 15, (0.6, 0.85, 1), (0, 5.25, 1.2), size=1.5, size_y=0.8)
    # canopy frame
    reskin('tent', cloth('tent2', (0.1, 0.12, 0.16), 'rough_linen', 1.0))
    for y in (2.5, 4.5, 6.5): rod((-2.6, y, 3.76), (2.6, y, 3.76), 0.03, 'steel')
    for x in (-2.6, 2.6):
        rod((x, 2.5, 3.76), (x, 6.5, 3.76), 0.03, 'steel')
        for y in (2.5, 6.5):
            cyl(0.16, 0.12, (x, y, 0.06), 'rubber', 16); rod((x, y, 3.3), (x * 0.82, y, 3.76), 0.02, 'steel', 8)
    slab(-2.8, 2.8, 6.68, 6.7, 3.55, 3.8, 'tent2', 0)
    sag((-2.6, 6.5, 3.6), (2.6, 6.5, 3.6), 0.25)
    # table and kit
    reskin('ftop', mat('ftop2', tex='green_metal_rust', scale=1.5, rough=0.45, metal=0.3, sat=0.4, val=0.8))
    for y in (3.42, 3.98): rod((-0.63, y, 0.7), (0.63, y, 0.7), 0.015, 'steel')
    for x in (-0.63, 0.63): rod((x, 3.42, 0.25), (x, 3.98, 0.25), 0.012, 'steel'); rod((x, 3.42, 0.25), (x, 3.7, 0.72), 0.01, 'steel', 8)
    props.mug((0.6, 3.95, 0.76)); prop('signal_flashlight', (0.2, 3.98, 0.78), 60, tilt=(90, 0))
    crate((2.2, 5.0, 0), 80); crate((2.2, 5.05, 0.3), 95, (0.6, 0.4, 0.25)); prop('Megaphone_01', (2.2, 5.0, 0.55), 200)
    prop('metal_jerrycan', (-2.75, 5.5, 0), 20); trail([(-2.0, 5.9), (-1.8, 5.2), (-1.2, 4.6), (-0.7, 4.2), (-0.62, 4.0)])
    cable([(-2.3, 6.1, 0.5), (-2.5, 6.4, 0.3), (-2.55, 6.5, 1.5), (-2.55, 6.5, 3.7)], 0.012)
    crate((-2.9, 8.6, 0), 10, (1.0, 0.5, 0.4)); crate((-2.9, 8.6, 0.4), 0, (0.8, 0.45, 0.3))

@dress(0.9, out=True)
def tenderloin():
    cap = mat('cap', tex='concrete_wall_008', scale=2, rough=0.9, grime=0.6)
    slab(-10.05, 10.05, 11.94, 12.36, 1.0, 1.08, cap, 0.015)
    for x in range(-8, 9, 4): slab(x - 0.2, x + 0.2, 11.9, 12, 0, 1.0, 'tpar', 0.01)
    for x in (-5, 0.2, 3.5): decal('d_run0' if x < 1 else 'd_run1', (x, 12, 0.5), 1.6, 1.0, k=0.7, lift=0.015)
    # coops get timber frames, tin roofs and straw
    wood = mat('coopw', tex='weathered_planks', scale=1.2, rough=0.9, grime=0.5); tin = mat('tin', tex='corrugated_iron', scale=1.2, rough=0.6, metal=0.5, grime=0.6, val=0.6)
    straw = mat('straw', tex='withered_grass', scale=0.8, rough=1, tint=(1.1, 0.95, 0.7))
    cages = [o for o in bpy.context.scene.objects if o.name.startswith('cage')]
    for i, o in enumerate(cages):
        g = o.parent; h = max(v.co.z for v in o.data.vertices)
        for sx in (-1, 1):
            for sy in (-1, 1): box((0.07, 0.07, h + (0.25 if sy < 0 and i else 0)), (sx, sy * 0.9, (h + (0.25 if sy < 0 and i else 0)) / 2), wood, 0.01, parent=g)
        for z in (0.12, h): box((2.07, 0.05, 0.08), (0, -0.9, z), wood, 0.01, parent=g); box((2.07, 0.05, 0.08), (0, 0.9, z), wood, 0.01, parent=g); box((0.05, 1.8, 0.08), (1, 0, z), wood, 0.01, parent=g); box((0.05, 1.8, 0.08), (-1, 0, z), wood, 0.01, parent=g)
        box((1.95, 1.75, 0.02), (0, 0, 0.065), straw, 0, parent=g)
        if i:
            box((2.3, 2.1, 0.03), (0, 0, h + 0.15), tin, 0.005, rot=(8, 0, 0), parent=g)
            box((2.0, 0.03, h), (0, 0.92, h / 2), wood, 0.005, parent=g)
        else:
            box((2.0, 0.03, h * 0.6), (0, 0.92, h * 0.3), wood, 0.005, parent=g)
        rod((-0.9, 0.5, 0.5), (0.9, 0.5, 0.5), 0.02, wood, 8, parent=g)
    # the stair head
    slab(4.4, 8.1, 6.9, 11.1, 3.0, 3.18, cap, 0.02)
    for x in (5.55, 6.85): box((0.1, 0.12, 2.3), (x, 6.96, 1.15), 'rust', 0.01)
    box((1.4, 0.12, 0.1), (6.2, 6.96, 2.25), 'rust', 0.01)
    pipes((4.42, 7.1, 2.6), (4.42, 10.9, 2.6), 3, 0.05, 'rust'); pipes((4.42, 10.6, 0), (4.42, 10.6, 2.6), 2, 0.05, 'rust', (0, -1, 0))
    prop('exterior_aircon_unit', (4.3, 8.6, 1.2), -90, only=1); prop('utility_box_02', (4.25, 9.8, 0), -90)
    vent((5.0, 7.0, 2.3), 0.6, 0.5, 0, 'rust'); decal('d_condemned', (5.05, 7.0, 1.4), 0.95, 0.24, k=0.8, lift=0.015)
    decal('d_run1', (5.0, 7.0, 2.4), 1.0, 1.2, k=0.6, lift=0.015); box((0.3, 0.15, 0.12), (6.2, 6.92, 2.55), 'black', 0.02)
    stackpipe((5.5, 9.5, 3.18), 0.2, 1.0); mast((7.2, 10, 3.18), 5, 'rust')
    # billboard bracing and lamps
    for z in (0.6, 1.7): rod((-8, 11, z), (-6, 11, z + 1.1), 0.035, 'rust', 8); rod((-6, 11, z), (-8, 11, z + 1.1), 0.035, 'rust', 8)
    slab(-8.4, -5.6, 10.4, 11, 2.7, 2.76, 'rust', 0.01)
    for x in (-7.8, -6.2): rod((x, 10.9, 6.4), (x, 10.2, 6.7), 0.025, 'rust', 8); box((0.3, 0.2, 0.12), (x, 10.2, 6.7), 'black', 0.01)
    # roof furniture
    stackpipe((-6.6, 9.5, 0), 0.18, 1.4); stackpipe((0.1, 11.4, 0), 0.12, 1.0); stackpipe((-2.9, 11.3, 0), 0.2, 0.8)
    duct((0.6, 11.6, 0.35), (4.4, 11.6, 0.35), 0.4, 0.3)
    props.tower(17, 40, 14, 14, -40, 1, 3, 1.5, 0.9); tank((14, 36, 1.5), 2.4, 4.2, 4)
    props.tower(-24, 50, 16, 14, -40, 6, 1, 1.5, 0.9); tank((-20, 46, 6.5), 2.8, 4.6, 5)
    # clutter at the edges
    prop('Barrel_01', (3.3, 10.9, 0), 40); prop('Barrel_01', (-6.2, 7.6, 0), 0); prop('wooden_crate_01', (-2.6, 8.0, 0), 70); prop('compost_bags', (-2.6, 7.0, 0), 30, 0.8, only=3)
    prop('watering_can_metal_01', (-2.7, 5.6, 0), 120, 1.4); prop('old_tyre', (3.0, 9.0, 0.08), 0, tilt=(90, 0)); prop('old_tyre', (3.05, 9.0, 0.24), 50, tilt=(90, 0))
    prop('trashbag', (-5.8, 5.2, 0), 30); prop('metal_trash_can', (-6.0, 6.3, 0), 0, only=4)
    for i in range(5): box((1.8, 0.14, 0.03), (2.2 + R.uniform(-.2, .2), 8.2 + R.uniform(-.3, .3), 0.02 + i * 0.03), wood, 0.005, rot=(0, 0, R.uniform(-30, 30)))
    props.weeds(-1, 11.8, 8, 0.15, 40, 0, 0.4)
    floor('d_oil0', 2.6, 3.6, 2.6, k=0.7, lift=0.012); floor('d_oil1', -0.8, 6.5, 2.0, spin=50, k=0.6, lift=0.012); floor('d_crack1', -1.2, 3.4, 2.6, spin=60, lift=0.012); floor('d_damp1', 0.5, 8.5, 3, k=0.6, lift=0.012)

@dress(0.3, relief=False)
def elevator():
    y1, H = 2.0, 2.6
    wood = mat('keepwood', tex='rosewood_veneer1', scale=1.2, rough=0.45, dye=(0.09, 0.045, 0.025))
    back = group((0, y1, 0)); east = group((1.3, 0, 0), -90); west = group((-1.3, 0, 0), 90)
    def bay(g, u):
        for z0, z1 in ((0.25, 0.8), (1.1, 2.2)):
            frame_on(g, u - 0.24, u + 0.24, z0, z1, wood, 0.05, 0, 0.025); frame_on(g, u - 0.16, u + 0.16, z0 + 0.08, z1 - 0.08, 'bronze', 0.008, 0, 0.008)
    for u in (-0.975, -0.325, 0.325): bay(back, u)
    frame_on(back, 0.975 - 0.24, 0.975 + 0.24, 0.25, 0.8, wood, 0.04, 0, 0.025)
    for k in range(4):
        y = -1.2 + 0.8 * k + 0.41; bay(east, -y); bay(west, y)
    for g, a, b in ((back, -1.3, 1.3), (east, -2, 1.2), (west, -1.2, 2)):
        slab(a, b, -0.02, 0, 0, 0.14, 'bronze', 0.005, parent=g); slab(a, b, -0.05, 0, 2.36, 2.42, 'bronze', 0.008, parent=g); slab(a, b, -0.03, 0, 2.42, H, 'ewall', 0.005, parent=g)
    # rail brackets
    for x in (-1.0, 0, 1.0): rod((x, y1, 0.95), (x, y1 - 0.08, 0.95), 0.012, 'brass')
    for s in (-1, 1):
        for y in (-0.3, 0.7, 1.7): rod((s * 1.3, y, 0.95), (s * 1.22, y, 0.95), 0.012, 'brass')
    # floor indicator in the frieze
    box((0.62, 0.03, 0.13), (0, y1 - 0.06, 2.5), 'black', 0.005)
    for i in range(9): cyl(0.022, 0.01, (-0.24 + i * 0.06, y1 - 0.078, 2.5), glow('eb', (1, .6, .2), 4) if i == 5 else mat('dimb', (0.3, 0.22, 0.12), 0.3), 16, rot=(90, 0, 0))
    props.frame((0.975, y1 - 0.005, 1.75), 0.28, 0.07, 's_lift', 0, 'brass', 0.01)
    # coffered ceiling with a grille over the light
    for i in range(7): box((0.015, 1.0, 0.03), (-0.5 + i / 6, 0.7, H - 0.04), 'bronze', 0.003)
    for j in range(7): box((1.0, 0.015, 0.03), (0, 0.2 + j / 6, H - 0.04), 'bronze', 0.003)
    for x in (-0.9, 0.9): slab(x - 0.04, x + 0.04, -1.2, y1, H - 0.06, H, wood, 0.008)
    for y in (-0.4, 1.6): slab(-1.3, 1.3, y - 0.04, y + 0.04, H - 0.06, H, wood, 0.008)
    # inlaid floor border
    inl = mat('inlay', (0.03, 0.03, 0.03), 0.2, coat=0.5)
    for a in ((-1.15, 1.15, 1.75, 1.85), (-1.15, -1.05, -1.2, 1.85), (1.05, 1.15, -1.2, 1.85)): slab(*a, 0, 0.003, inl, 0)
    # warm sconces on the side walls
    for s in (-1, 1):
        g = group((s * 1.3, 1.21, 1.75), -90 * s); box((0.1, 0.03, 0.3), (0, -0.015, 0), 'brass', 0.008, parent=g)
        o = cyl(0.045, 0.24, (0, -0.08, 0), glow('esc', (1, 0.72, 0.42), 1.0), 16, parent=g); o.visible_shadow = False
        for z in (-0.13, 0.13): cyl(0.055, 0.03, (0, -0.08, z), 'brass', 16, parent=g)
        light('POINT', (s * 1.0, 1.21, 1.75), 3, (1, 0.75, 0.45), size=0.08)
    light('AREA', (0, 0.4, 2.3), 8, (1, 0.85, 0.65), (0, 2, 1.0), size=1.5, size_y=0.6)

@dress(0.7, seams=True, relief=False)
def vet():
    y1, H = 5.5, 3.0
    reskin('ceil', mat('vceil', tex='ceiling_interior', scale=2.5, rough=0.9, grime=0.4, val=0.7))
    tee = mat('tee', (0.25, 0.25, 0.24), 0.7, grime=0.4)
    for i in range(-5, 6): box((0.02, 6.5, 0.012), (i * 0.6, 2.25, H - 0.006), tee, 0)
    for j in range(11): box((6.4, 0.02, 0.012), (0, -1 + j * 0.6, H - 0.006), tee, 0)
    duct((-2.9, -1, 2.78), (-2.9, 5.5, 2.78), 0.45, 0.3); duct((2.95, -1, 2.8), (2.95, 4.6, 2.8), 0.4, 0.28)
    pipes((-2.6, 5.44, 2.85), (0.6, 5.44, 2.85), 2, 0.025); pipes((0.3, 5.44, 1.4), (0.3, 5.44, 2.8), 1, 0.02)
    slab(-3.2, 3.2, y1 - 0.04, y1, 1.4, 1.44, 'steel', 0.008)
    for s in (-1, 1): slab(s * 3.2, s * 3.18, -1, y1, 0, 1.4, 'vtile', 0); slab(s * 3.2, s * 3.16, -1, y1, 1.4, 1.44, 'steel', 0.008)
    # between window and bench
    props.frame((-0.15, y1 - 0.01, 2.0), 0.7, 0.51, 'schem', 0, 'steel', 0.025)
    prop('fire_alarm', (0.45, y1 - 0.02, 1.6), 0, 1.5)
    # under and around the bench
    slab(0.7, 3.1, y1 - 0.7, y1 - 0.1, 0.2, 0.23, 'bench', 0.005)
    for i, x in enumerate((1.0, 1.45, 2.3)): prop('plastic_crate_01' if i != 1 else 'cardboard_box_01', (x, y1 - 0.4, 0.23), 90 + i * 5)
    prop('metal_tool_chest', (2.8, y1 - 0.4, 0.23), 0, 0.8)
    for i in range(10):
        x = 0.85 + i * 0.23; z = 2.15
        if i % 3 == 0: lathe([(0.07, -0.01), (0.09, -0.01), (0.09, 0.01), (0.07, 0.01), (0.07, -0.01)], (x, y1 - 0.06, z - 0.05), R.choice(['rubber', 'red', 'steel']), 20, (90, 0, 0))
        elif i % 3 == 1: rod((x, y1 - 0.06, z - 0.15), (x, y1 - 0.06, z + 0.05), 0.012, 'oak', 8); box((0.1, 0.03, 0.035), (x, y1 - 0.06, z + 0.06), 'steel', 0.005)
        else: box((0.16, 0.02, 0.12), (x, y1 - 0.05, z), 'steel', 0.005)
    box((1.2, 0.08, 0.04), (1.9, y1 - 0.08, 2.34), glow('vstrip', (0.9, 1, 0.95), 2), 0); light('AREA', (1.9, y1 - 0.3, 2.3), 25, (0.9, 1, 0.95), (1.9, y1 - 0.4, 0.9), size=1.2, size_y=0.1)
    # stocked shelving
    drop(lambda o, m: abs(o.location.x - 2.85) < 0.01 and 2.9 < o.location.y < 3.5 and m in ('cb', 'pc', 'steel'))
    for k, z in enumerate((0.065, 0.672, 1.278)):
        prop(['cardboard_box_01', 'plastic_crate_01', 'cardboard_box_01'][k], (2.9, 2.98, z), 90)
        if k == 1:
            for i, n in enumerate(('multi_cleaner_bottle', 'plastic_bottle_gallon', 'can_rusted')): prop(n, (2.85, 3.3 + i * 0.13, z), -90)
        else: prop('medical_box' if k == 2 else 'plastic_crate_01', (2.9, 3.45, z), 90, 0.8 if k == 2 else 1)
    # behind the desk
    wallshelf((-1.7, y1 - 0.02, 1.25), 1.6, 0, 'steel', 0.22); jars(-2.4, -1.5, y1 - 0.13, 1.25, 8); files((-1.15, y1 - 0.14, 1.25), 5, 90)
    files((-2.85, 5.0, 1.32), 7, 90); wastebin((-0.3, 4.3, 0)); files((-2.3, 3.6, 0.79), 4, 15)
    recolor('korean_fire_extinguisher_01', sat=0.6, val=0.7); prop('korean_fire_extinguisher_01', (0.25, 5.3, 0), 0)
    # bedding in the cages and sacks on top
    for i in range(3):
        for j in range(2): cushion((0.5, 0.6, 0.05), (-2.8, 2.0 + j * 0.75, i * 0.62 + 0.09), 'towel', puff=0.2)
    prop('compost_bags', (-2.8, 2.4, 1.85), 0, 0.8, only=0)
    # floor
    floor('d_oil0', 1.6, 4.4, 1.6, k=0.6); floor('d_damp0', -0.8, 2.6, 2.2, k=0.5); floor('d_crack0', 0.6, 2.0, 1.8, spin=70, k=0.7)
    floor('d_hazard', 1.9, 4.55, 2.6, 0.12, k=0.6)
    decal('d_damp1', (-2.95, y1, 2.3), 0.8, k=0.5); decal('d_crack1', (0.2, y1, 2.5), 0.7, spin=20, k=0.6)
    trail([(2.0, 3.7), (2.3, 4.1), (2.2, 4.6), (2.6, 5.0)])

@dress(1.0, seams=True)
def stairwell():
    iron = mat('rpipe', tex='rusty_metal_02', scale=1, rough=0.7, metal=0.5)
    # a painted dado
    dado = mat('dado', tex='concrete_wall_008', scale=3, rough=0.6, dye=(0.08, 0.13, 0.11), grime=0.6)
    slab(-2.9, -2.89, -3, 8, 0, 1.3, dado, 0); slab(2.89, 2.9, -3, 8, 0, 1.3, dado, 0); slab(-3, 3, 7.89, 7.9, 0, 1.3, dado, 0)
    for x in (-2.885, 2.885): slab(x - 0.005, x + 0.005, -3, 8, 1.3, 1.36, 'black', 0)
    slab(-3, 3, 7.88, 7.89, 1.3, 1.36, 'black', 0)
    # services
    pipes((-2.8, -3, 2.9), (-2.8, 7.8, 2.9), 3, 0.05, iron); pipes((-2.75, 7.75, 0), (-2.75, 7.75, 6.5), 2, 0.07, iron, (1, 0, 0))
    pipes((2.82, -3, 5.6), (2.82, 7.9, 5.6), 2, 0.05, iron)
    pipes((-2.6, 7.8, 2.15), (0.4, 7.8, 2.15), 2, 0.04, iron)
    prop('power_box_01', (-2.72, 4.2, 1.3), 90, 1.3); rod((-2.86, 4.3, 1.95), (-2.86, 4.3, 2.6), 0.02, 'steel'); rod((-2.86, 4.1, 0), (-2.86, 4.1, 1.3), 0.02, 'steel')
    props.frame((-2.88, 4.25, 2.2), 0.5, 0.125, 's_hv', 90, 'black', 0.01)
    # markings
    decal('d_fl14', (2.9, 4.6, 3.9), 1.5, n=W_, k=0.75, lift=0.012)
    decal('d_run0', (1.4, 7.9, 3.05), 1.8, 1.1, k=0.8, lift=0.012); decal('d_run1', (2.9, 1.5, 4.2), 2.0, 2.6, W_, k=0.7, lift=0.012)
    decal('d_damp1', (2.9, 1.4, 2.6), 2.2, n=W_, k=0.7, lift=0.012)
    decal('d_crack0', (2.9, 6.6, 4.8), 2.0, n=W_, spin=15, lift=0.012); decal('d_damp0', (-0.5, 7.9, 4.5), 2.4, k=0.7, lift=0.012)
    # window bars and nosings
    for i in range(1, 4): box((0.05, 0.06, 1.6), (0.6 + i * 0.4, 8, 4.4), iron, 0.005)
    box((1.6, 0.06, 0.05), (1.4, 8, 4.4), iron, 0.005); slab(0.5, 2.3, 7.8, 8, 3.52, 3.6, 'scon', 0.01)
    for i in range(14): box((2.2, 0.04, 0.012), (1.6, 2.02 + i * 0.28, (i + 1) * 0.18), mat('nose', (0.35, 0.28, 0.1), 0.6, grime=0.7), 0)
    for i in range(14):
        if i % 3: rod((0.5, 2.1 + i * 0.28, i * 0.18 + 0.18), (0.5, 2.1 + i * 0.28, i * 0.18 + 1.06), 0.01, 'steel', 8)
    for x in (-0.25, 0, 0.25): rod((x, 5.92, 2.52), (x, 5.92, 3.5), 0.012, 'steel', 8)
    # abandoned things under the landing
    prop('trashbag', (-2.4, 6.6, 0), 20, 1.2); prop('trashbag', (-1.9, 7.3, 0), 100); stack((-0.6, 7.4, 0), ['cardboard_box_01', 'cardboard_box_01'], 20)
    prop('wooden_crate_02', (0.0, 6.8, 0), 15)
    prop('Television_01', (0.0, 6.8, 0.46), -20)
    blanket((-1.4, 6.4, 0.12), 0.9, 1.6, cloth('matt', (0.3, 0.27, 0.22), 'rough_linen'), 0.1, rot=10, fold=0.03)
    sag((-2.8, 3, 2.6), (-2.8, 6, 2.6), 0.5)
    floor('d_oil1', -0.8, 1.2, 2.4, k=0.6, lift=0.01); floor('d_damp1', 0.4, 0.6, 2.5, k=0.6, lift=0.01)
    rubble(2.6, 1.2, 0.3, 0.8, 40, 'scon', 0.06, heap=0.15)

@dress(0.9, relief=False)
def squat():
    y1, H = 5.3, 2.7
    iron = mat('rpipe', tex='rusty_metal_02', scale=1, rough=0.7, metal=0.5)
    kit.skirting(6, 6.5, -1.2, 'dwood', 0.12); crown(6, -1.2, y1, H, 'dceil')
    pipes((-2.92, 5.2, 0), (-2.92, 5.2, H), 1, 0.035, iron)
    rod((-2.9, y1 - 0.18, 2.47), (-0.25, y1 - 0.18, 2.47), 0.012, 'brass')
    slab(-2.4, -0.4, y1 - 0.08, y1, 0.86, 0.9, 'dwood', 0.008)
    # cupboard doors
    for i in range(4):
        x = 0.55 + 0.2 + i * 0.4; box((0.38, 0.02, 0.66), (x, y1 - 0.36, 1.85), 'kcab', 0.006); box((0.015, 0.03, 0.1), (x + (0.14 if i % 2 == 0 else -0.14), y1 - 0.38, 1.62), 'chrome', 0.004)
    prop('cardboard_box_01', (0.9, y1 - 0.2, 2.2), 90, 0.7); books((1.7, y1 - 0.18, 2.2), 4, 90)
    for i in range(4): props.plate((1.6, y1 - 0.2, 0.92 + i * 0.015))
    for i in range(3): quad(0.12, 0.15, (2.4 + i * 0.13, y1 - 0.755, 1.45 - (i % 2) * 0.4), mat('img_doc0', img='doc', rough=0.6), rot=(0, i * 7 - 6, 0))
    prop('cardboard_box_01', (2.58, y1 - 0.4, 1.75), 80, 0.9)
    # Isidore's hoard
    wallshelf((0.1, y1, 1.75), 0.7, 0, 'dwood', 0.22); prop('book_encyclopedia_set_01', (0.05, y1 - 0.11, 1.75), 0, 0.9)
    books((-0.45, 4.95, 0), 7); books((-2.6, 4.2, 0), 8, 70)
    props.flat((1.75, 2.7, 0.75), 0.18, 0.24, 'mag1', -20, 0.01); prop('wine_bottles_01', (1.2, 3.1, 0.75), 0, only=1)
    books((2.7, 2.6, 0), 6, 80); prop('jug_01', (2.75, 2.95, 0), 30)
    for s in (-1, 1): rod((-1.3, 4.4, 0.9), (-1.3 + s * 0.25, 4.4, 1.3), 0.004, 'chrome', 6)
    trail([(-1.4, 4.5), (-1.0, 4.9), (-0.6, 5.2)], 0.008); socket((3.0, 3.1, 0.3), -90)
    # decay
    decal('d_damp0', (0.1, y1, 2.3), 1.1, k=0.7); decal('d_damp1', (3.0, 2.2, 2.1), 1.6, n=W_, k=0.7); decal('d_run0', (-1.4, y1, 0.45), 1.6, 0.85, k=0.6)
    decal('d_crack0', (-3.0, 4.0, 2.0), 1.2, n=E, spin=10)
    decal('d_damp1', (-1.0, 3.6, H), 2.0, n=(0, 0, -1), k=0.6)
    floor('d_damp0', -0.6, 2.6, 1.8, k=0.5)
DRESS['squat_dark'] = DRESS['squat']

def apply(name, v):
    if name not in DRESS: return
    fn, K = DRESS[name]; R.seed(fn.__name__); kit.rng.seed(fn.__name__)
    bpy.context.view_layer.update(); fn(); bpy.context.view_layer.update()
    surfaces(K, Vector(v['loc']))
    print(f'FINISH {name}', flush=True)
