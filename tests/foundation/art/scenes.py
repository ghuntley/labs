# blender -b --python scenes.py -- <outdir> <scale%> <samples> name [name...]
# Path-traced sets for the Chronicle. Each returns (near, far) for its depth pass.
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, noise
from kit import *
import ships
from people import person, crowd

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('FND_WORK', '/tmp/r')
pi = math.pi
def gold(): return mat('gold', (1, .72, .36), 1, .28, grime=.12, gscale=6)
def steel(): return mat('steel', (.55, .56, .58), 1, .32, grime=.12, gscale=5)
def bronze(): return mat('bronze', (.45, .30, .18), 1, .38, grime=.15, gscale=5)
def blackm(): return mat('blackm', (.03, .03, .035), .6, .3, grime=.1)
def glassm(name='glass', col=(.9, .95, 1), r=.02, refl=.25):
    # thin architectural glazing: mostly clear with a fresnel sheen
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); t = nt.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (*col, 1)
    gl = nt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = r
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = refl
    mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(lw.outputs['Fresnel'], mx.inputs[0]); nt.links.new(t.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs[0])
    return m

def holo(name, col, strength=3., alpha=.35):
    """Additive translucent light."""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeBsdfTransparent')
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .4
    ad = nt.nodes.new('ShaderNodeAddShader'); mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY_ADD'
    mm.inputs[1].default_value = strength; mm.inputs[2].default_value = strength * alpha
    e.inputs[0].default_value = (*col, 1)
    nt.links.new(lw.outputs['Facing'], mm.inputs[0]); nt.links.new(mm.outputs[0], e.inputs[1])
    nt.links.new(e.outputs[0], ad.inputs[0]); nt.links.new(t.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], o.inputs[0])
    MATS[name] = m; return m

def image_emit(name, path, strength=1., alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path); t.extension = 'CLIP' if alpha else 'EXTEND'; e.inputs[1].default_value = strength
    nt.links.new(t.outputs[0], e.inputs[0])
    if alpha:
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); ad = nt.nodes.new('ShaderNodeAddShader')
        nt.links.new(e.outputs[0], ad.inputs[0]); nt.links.new(tr.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], o.inputs[0])
    else: nt.links.new(e.outputs[0], o.inputs[0])
    return m

def card(m, c, w, h, rot=(pi / 2, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); o.data.materials.append(m); return o

def chair(g, T, m, frame):
    g.box(m, (0, 0, .46), (.5, .5, .08), M=T); g.box(m, (0, .25, .78), (.5, .07, .6), rx=-.12, M=T)
    for sx in (-1, 1):
        for sy in (-1, 1): g.box(frame, (sx * .22, sy * .22, .22), (.04, .04, .44), M=T)

def column(g, m, x, y, h, r, z=0, cap=None, flute=True):
    cap = cap or m
    g.box(cap, (x, y, z + r * .3), (r * 2.8, r * 2.8, r * .6))
    g.lathe(cap, [(r * 1.35, r * .6), (r * 1.35, r * .8), (r * 1.15, r), (r * 1.2, r * 1.15), (r, r * 1.35)], (x, y, z))
    if flute:
        n = 48; ring = lambda rr, zz: [(x + rr * (1 - .06 * (k % 2)) * math.cos(k / n * 2 * pi), y + rr * (1 - .06 * (k % 2)) * math.sin(k / n * 2 * pi), z + zz) for k in range(n)]
        g.loft(m, [ring(r, r * 1.3), ring(r * .97, h * .5), ring(r * .86, h - r * 1.4)], smooth=False)
    else: g.lathe(m, [(r, r * 1.3), (r * .86, h - r * 1.4)], (x, y, z))
    g.lathe(cap, [(r * .86, h - r * 1.45), (r * .95, h - r * 1.3), (r * .92, h - r * 1.15), (r * 1.35, h - r * .5)], (x, y, z))
    g.box(cap, (x, y, z + h - r * .25), (r * 2.9, r * 2.9, r * .5))

def galaxy_card(c, size, rot, strength=3.):
    o = card(image_emit('gal', f'{WORK}/galaxy_card.png', strength, True), c, size, size, rot); o['nodepth'] = 1; o.visible_shadow = False; return o

def stars(strength=1., rot=0):
    return world(strength=strength, path=os.environ.get('FND_CACHE', '/tmp/src') + '/starmap.exr', rot=rot)

def scr(name, c, w, h, rot=(pi / 2, 0, 0), strength=2., add=False):
    o = card(image_emit(name, f'{WORK}/{name}.png', strength, add), c, w, h, rot)
    if add: o['nodepth'] = 1; o.visible_shadow = False
    return o

def decal(name, path, c, size, rot, col, metal=1., emit=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path)
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = .3
    if emit: p.inputs['Emission Color'].default_value = (*col, 1); p.inputs['Emission Strength'].default_value = emit
    nt.links.new(t.outputs[0], p.inputs['Alpha'])
    o = card(m, c, size, size, rot); o['nodepth'] = 1; return o

def cloth(name, col): 
    m = mat(name, col, 0, .9, bump=.2, gscale=40); p = m.node_tree.nodes['Principled BSDF']; p.inputs['Sheen Weight'].default_value = .15; p.inputs['Specular IOR Level'].default_value = .2; return m

def drape(g, m, a, b, z0, z1, folds=10, depth=.12):
    a, b = Vector((*a, 0)), Vector((*b, 0)); d = b - a; n = Vector((-d.y, d.x, 0)).normalized(); V = []; F = []; k = folds * 6
    for j, z in enumerate((z0, z1)):
        for i in range(k + 1):
            p = a + d * (i / k) + n * depth * math.sin(i / k * folds * 2 * pi); V.append((p.x, p.y, z))
    F = [(i, i + 1, k + 2 + i, k + 1 + i) for i in range(k)]
    g.add(m, V, F, smooth=True)

def armchair(g, T, m, frame, high=1.):
    g.box(m, (0, 0, .42), (.62, .58, .14), M=T); g.box(m, (0, .28, .45 + .4 * high), (.62, .12, .8 * high), rx=-.1, M=T)
    for sd in (-1, 1): g.box(m, (sd * .34, 0, .55), (.1, .58, .3), M=T)
    g.box(frame, (0, 0, .18), (.5, .45, .36), M=T, taper=1.2)

def face(x, y, tx, ty): return math.atan2(tx - x, -(ty - y))

def ship(name, loc, rz=0., s=1., rx=0., ry=0.):
    objs = ships.make(name); T = at(*loc, rz=rz, rx=rx, ry=ry, s=s)
    for o in objs: o.matrix_world = T
    return objs

def tower_block(g, m, x, y, w, d, h, z=0, tiers=3, spire=None, cap=None):
    zz = z
    for t in range(tiers):
        hh = h * (.5 if t == 0 else .5 / max(1, tiers - 1)) if tiers > 1 else h
        g.box(m, (x, y, zz + hh / 2), (w, d, hh))
        if cap: g.box(cap, (x, y, zz + hh), (w * 1.04, d * 1.04, max(.5, h * .01)))
        zz += hh; w *= .72; d *= .72
    if spire: g.cyl(spire, (x, y, zz + h * .12), w * .25, h * .24, n=8, r2=0.01)

# ======================================================================= sets
def vault():
    g = Geo()
    wall = tex('wall', 'concrete_wall_008', 5, tint=(.42, .45, .5), val=.7)
    floor = tex('floor', 'granite_tile', 3, tint=(.35, .36, .4), rough=.12, val=.5)
    dark = blackm(); br = bronze()
    warm = glow('warm', (1, .62, .3), 5); cool = glow('cool', (.45, .72, 1), 5)
    RAD = 11
    g.cyl(floor, (0, 0, -.1), RAD + 1, .2, n=64)
    for k in range(32):
        a = k / 32 * 2 * pi; T = at(math.cos(a) * RAD, math.sin(a) * RAD, 0, a)
        g.box(wall, (.3, 0, 4), (.6, 2.3, 8), M=T)
        g.box(dark, (-.3, 1.08, 4), (1.0, .4, 8), M=T)
        g.box(br, (-.82, 1.08, 4), (.06, .1, 8), M=T)
        g.box(dark, (-.05, 0, 1.0), (.1, 2.2, .08), M=T); g.box(dark, (-.05, 0, 6.6), (.1, 2.2, .08), M=T)
        if k % 2 == 0: g.box(warm, (-.02, 0, 3.8), (.04, .08, 4.2), M=T)
        pts = [(math.cos(a) * RAD * math.cos(t), math.sin(a) * RAD * math.cos(t), 8 + 5 * math.sin(t)) for t in np.linspace(0, 1.35, 10)]
        for p, q in zip(pts, pts[1:]): g.beam(dark, p, q, .35, .5)
    g.ball(wall, (0, 0, 8), RAD + .4, 48, (1, 1, .5), half=True)
    g.torus(br, (0, 0, 8), RAD - .3, .15, 64); g.torus(warm, (0, 0, 7.8), RAD - .5, .03, 96, 6)
    for r in (6, 8.5): g.torus(br, (0, 3, .005), r, .03, 96, 4)
    cy = 3
    for i, r in enumerate((4.2, 3.7, 3.2)): g.cyl(floor if i != 1 else dark, (0, cy, .1 + i * .2), r, .2, n=64)
    g.torus(cool, (0, cy, .61), 3.0, .02, 96, 6); g.torus(br, (0, cy, .4), 3.7, .04, 96, 6); g.torus(warm, (0, cy, .2), 4.2, .02, 96, 4)
    S, H, z0 = 1.7, 3.2, .6
    for sx in (-1, 1):
        for sy in (-1, 1): g.box(br, (sx * S, cy + sy * S, z0 + H / 2), (.06, .06, H))
    for zz in (z0 + .03, z0 + H):
        for sd in (-1, 1): g.box(br, (0, cy + sd * S, zz), (2 * S, .07, .07)); g.box(br, (sd * S, cy, zz), (.07, 2 * S, .07))
    g.box(dark, (0, cy, z0 + H + .18), (3.9, 3.9, .3), taper=.85); g.box(glow('dim', (.45, .72, 1), 1.5), (0, cy, z0 + H + .02), (3.0, 3.0, .02))
    g.cyl(dark, (0, cy, z0 + H + 4.4), .5, 8, n=16)
    g.box(dark, (0, cy, z0 + .02), (3.3, 3.3, .04))
    for r in (.6, .9, 1.2, 1.5): g.torus(cool, (0, cy, z0 + .05), r, .01, 64, 4)
    seat = tex('seat', 'brown_leather', 1, tint=(.35, .3, .3))
    for row, r in enumerate((5.4, 6.9, 8.4)):
        n = 11 + row * 3
        if row: g.lathe(floor, [(r - .75, 0), (r - .75, row * .3), (r + .75, row * .3), (r + .75, 0)], (0, cy, 0), 48, a0=pi * 1.05, a1=pi * 1.95, cap=False, smooth=False)
        for k in range(n):
            a = pi * (1.1 + .8 * k / (n - 1))
            if abs(a - 1.5 * pi - .2) < .22: continue
            armchair(g, at(math.cos(a) * r, cy + math.sin(a) * r, row * .3, a - pi / 2), seat, dark, .8)
    g.build('vault', bevel=.02)
    gl = Geo(); gm = glassm('cube', (.92, .97, 1), .02)
    for sd in (-1, 1): gl.box(gm, (0, cy + sd * S, z0 + H / 2), (2 * S, .02, H)); gl.box(gm, (sd * S, cy, z0 + H / 2), (.02, 2 * S, H))
    for o in gl.build('glass'): o['nodepth'] = 1; o.visible_shadow = False
    hm = holo('seldon', (.35, .65, 1), 3, .25)
    objs = prop('wheelchair_01', (0, cy, z0 + .05), .3, h=1.0, override=hm)
    objs += person((0.0, cy - .02, z0 + .08), .3, 'sit', age='old', hair='short01', hair_col=(.7, .7, .7), cloth_col=(.5, .55, .6), eye='blue', scale=1.1)
    for o in objs:
        o.visible_shadow = False
        for sl in o.material_slots:
            if sl.material is hm: continue
            sl.material = sl.material.copy(); nt = sl.material.node_tree; p = nt.nodes['Principled BSDF']
            src = p.inputs['Base Color'].links[0].from_socket if p.inputs['Base Color'].links else None
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (.45, .75, 1, 1)
            if src: nt.links.new(src, mx.inputs[6])
            else: mx.inputs[6].default_value = p.inputs['Base Color'].default_value
            nt.links.new(mx.outputs[2], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.1
    # motes of projected light
    mo = Geo()
    for _ in range(90): mo.ball(cool, (R.uniform(-1.5, 1.5), cy + R.uniform(-1.5, 1.5), z0 + R.uniform(.1, 3)), R.uniform(.003, .007), 6)
    for o in mo.build('motes'): o['nodepth'] = 1
    light('AREA', (0, cy, z0 + H - .1), 120, (.55, .75, 1), (0, cy, 0), 2.5)
    light('POINT', (0, cy - .8, 1.8), 120, (.5, .7, 1), size=.4)
    light('SPOT', (0, cy - 3, 11), 2500, (.6, .75, 1), (0, cy, 0), .3, 35)
    for a in (.4, 1.57, 2.7, 4.0, 5.4): light('POINT', (math.cos(a) * 9.5, math.sin(a) * 9.5, 3.5), 160, (1, .62, .3), size=1)
    world((0, 0, 0), 0)
    camera((2.4, -5.6, 2.6), (-.4, cy, 2.3), 26)
    return (3, 22), .3

def hall():
    """Trantor's Debarkation Building."""
    g = Geo()
    floor = tex('floor', 'granite_tile', 6, tint=(.5, .5, .52), rough=.12, val=.6)
    wall = mat('wall', (.30, .29, .28), .8, .38, grime=.15, gscale=.05)
    dark = mat('dk', (.08, .08, .09), .6, .4)
    fac = windows('fac', (.2, .2, .22), (1, .8, .55), 3, (3, 3, 4), .25)
    white = glow('white', (1, .93, .85), 6)
    g.box(floor, (0, 300, -.5), (1200, 1400, 1))
    # colossal piers marching into the haze
    for i in range(14):
        y = 40 + i * 70
        for sd in (-1, 1):
            x = sd * 90
            g.box(wall, (x, y, 150), (14, 18, 300), taper=(.8, .8))
            g.box(dark, (x - sd * 7.2, y, 60), (1, 6, 120)); g.box(white, (x - sd * 7.8, y, 80), (.3, 1, 140))
            g.box(wall, (x, y, 6), (24, 28, 12), taper=.8)
            # great arches overhead
            pts = [(sd * 90 * math.cos(t), y, 180 + 90 * math.sin(t)) for t in np.linspace(0, pi / 2, 12)]
            for p, q in zip(pts, pts[1:]): g.beam(wall, p, q, 8, 10)
            g.box(fac, (sd * 160, y + 35, 100), (60, 70, 200 + R.uniform(0, 80)))
        g.box(white, (0, y + 35, 268), (60, 30, 1))
        if i % 3 == 1:
            g.box(wall, (0, y, 70 + i * 6), (180, 8, 4)); g.box(white, (0, y, 67.8 + i * 6), (170, 1, .3))
    g.box(dark, (0, 400, 290), (500, 1400, 4))
    # far wall pierced by tunnel mouths
    g.box(wall, (0, 1000, 150), (600, 10, 300))
    ring = glow('ring', (.5, .8, 1), 10)
    g.box(glow('far', (1, .9, .8), 1.2), (0, 1006, 150), (900, 2, 400))
    for i in range(-6, 7):
        for j in range(6):
            c = (i * 26 + (j % 2) * 13, 994, 40 + j * 30); g.cyl(dark, c, 9, 2, 20, axis='y'); g.torus(ring, (c[0], 992.5, c[2]), 9, .5, 24, 4, axis='y')
    # light trails across the floor
    cols = [(1, .6, .2), (.3, .8, 1), (.5, 1, .6), (1, .4, .5), (.8, .6, 1)]
    for k in range(26):
        m = glow(f'tr{k % 5}', cols[k % 5], 3); x = R.uniform(-60, 60); ph = R.uniform(0, 6); amp = R.uniform(3, 14); fr = R.uniform(.01, .03)
        pts = [(x + amp * math.sin(y * fr + ph), y, .02) for y in range(-20, 700, 8)]
        for p, q in zip(pts, pts[1:]):
            d = Vector(q) - Vector(p); g.box(m, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, .02), (.1, d.length + .05, .03), rz=-math.atan2(d.x, d.y))
    # inspection desks
    for i in range(8):
        for sd in (-1, 1):
            for j in range(3):
                x, y = sd * (18 + j * 16), 30 + i * 45
                g.box(wall, (x, y, .55), (4, 1.2, 1.1)); g.box(white, (x, y - .61, .9), (3.6, .02, .06)); g.box(dark, (x, y + 1, 2), (.2, .2, 4)); g.box(ring, (x, y + 1, 4.2), (2.5, .1, .6))
    # hovering sign and taxis
    sign = glow('sign', (1, .75, .3), 14)
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = 'TAXIS TO ALL POINTS'; cu.align_x = 'CENTER'; cu.size = 5; cu.extrude = .1
    to = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(to); to.location = (10, 110, 26); to.rotation_euler = (pi / 2, 0, 0); cu.materials.append(sign)
    cab = mat('cab', (.8, .6, .1), .5, .3); gl = mat('gl', (.02, .03, .05), .8, .1); jet = glow('jet', (.5, .8, 1), 20)
    for _ in range(70):
        x, y, z = R.uniform(-70, 70), R.uniform(60, 800), R.uniform(12, 160); T = at(x, y, z, R.uniform(-.3, .3))
        g.ball(cab, (0, 0, 0), 1, 16, (1.3, 2.6, .8), M=T); g.ball(gl, (0, .4, .35), 1, 12, (1, 1.6, .6), M=T); g.ball(jet, (0, -2.5, 0), .4, 8, M=T)
    g.build('hall')
    crowd(900, (-75, 75, 14, 360), seed=3, protos=10)
    for i in range(6): light('AREA', (0, 60 + i * 120, 250), 9e5, (1, .93, .85), (0, 60 + i * 120, 0), 60)
    world((.3, .3, .32), .1)
    camera((-6, -10, 5), (6, 200, 40), 20)
    return (5, 700), 0

def city(g, seed, extent, n, hmax, mats, clear=None, z0=0, spires=.3, cap=None, near=60):
    r = random.Random(seed)
    for _ in range(n):
        a = r.uniform(0, 2 * pi); d = near + (extent - near) * r.random() ** 1.3
        x, y = math.cos(a) * d, math.sin(a) * d
        if clear and clear(x, y): continue
        w = r.uniform(15, 60) * (1 + d / 3000); h = hmax * (.15 + r.random() ** 2.5) * (1 + .6 * noise.noise(Vector((x / 900, y / 900, seed))))
        h = max(h, 10); m = r.choice(mats)
        k = r.random()
        if k < .6: tower_block(g, m, x, y, w, w * r.uniform(.6, 1.4), h, z0, r.randint(1, 4), cap if r.random() < spires else None, cap)
        elif k < .8:
            g.cyl(m, (x, y, z0 + h / 2), w / 2, h, 16, r2=w * .4); g.ball(cap or m, (x, y, z0 + h), w * .4, 16, (1, 1, .6), half=True)
        else: g.box(m, (x, y, z0 + h * .3), (w * 1.6, w * 1.6, h * .6), taper=.6)

def tower():
    """Observation terrace above Trantor's metal skin."""
    g = Geo()
    deck = tex('deck', 'metal_plate', 3, tint=(.7, .7, .72), metal=.8, rmul=.8)
    st = steel(); Z = 150
    g.cyl(deck, (0, -8, Z - .5), 14, 1, 64); g.cyl(st, (0, -8, Z - 20), 13, 38, 48, r2=14)
    g.torus(st, (0, -8, Z + 1.5), 13.8, .05, 96, 8); g.torus(st, (0, -8, Z + .8), 13.8, .03, 96, 6); g.torus(st, (0, -8, Z + .1), 13.8, .12, 96, 6)
    for k in range(60):
        a = k / 60 * 2 * pi; g.cyl(st, (math.cos(a) * 13.8, -8 + math.sin(a) * 13.8, Z + .75), .035, 1.5, 8)
    mats = [windows('f1', (.42, .43, .45), (1, .85, .6), 1.5, (4, 4, 4), .06, .8, .35, 0, (.45, .18), (.12, .13, .15)), windows('f2', (.30, .31, .34), (1, .85, .6), 1.5, (3, 3, 8), .05, .8, .4, 1, (.2, .45), (.1, .1, .12)),
            windows('f3', (.52, .51, .50), (1, .8, .6), 1.5, (5, 5, 5), .04, .7, .4, 2, (.3, .25), (.2, .2, .22))]
    cap = mat('cap', (.5, .5, .52), .9, .35)
    g.box(mat('gnd', (.25, .25, .27), .6, .5, grime=.2, gscale=.01), (0, 0, -1), (20000, 20000, 2))
    city(g, 1, 7000, 4000, 260, mats, clear=lambda x, y: y < -200 or (abs(x) < 200 and y < 900), cap=cap, near=500)
    city(g, 2, 3000, 5000, 70, mats, clear=lambda x, y: y < -100, cap=cap, near=60)
    # monumental spires
    for x, y, h in ((-900, 2600, 800), (1100, 3200, 1000), (250, 5000, 1300), (-2600, 4000, 900)):
        tower_block(g, mats[0], x, y, h * .16, h * .16, h * .7, 0, 5, None, cap); g.cyl(cap, (x, y, h * .85), h * .03, h * .3, 12, r2=1)
        g.torus(cap, (x, y, h * .45), h * .14, h * .008, 48, 6)
    
    g.build('city')
    for x, y, z, a in ((-60, 160, 190, .8), (120, 300, 230, 2.2), (30, 500, 260, 1.2), (-300, 700, 300, -.5)): ship('escort', (x, y, z), a, 1.2)
    person((-2.6, 5.0, Z), face(-2.6, 5.0, -3, 20), 'stand', age='young', cloth='male_casualsuit05', cloth_col=(.25, .3, .38), hair='short04')
    sky('kloppenheim_06_puresky', 1.0, 60, 3, (1, .85, .7), 14)
    camera((1.5, -3, Z + 3.4), (0, 400, Z - 10), 24)
    return (4, 5000), 0

def shelves(g, wood, x0, x1, y, z0, z1, M=None):
    cols = [mat(f'bk{i}', c, 0, .6) for i, c in enumerate(((.12, .03, .025), (.04, .06, .1), (.05, .08, .05), (.16, .11, .06), (.06, .05, .05), (.22, .19, .15)))]
    g.box(wood, ((x0 + x1) / 2, y + .18, (z0 + z1) / 2), (x1 - x0, .04, z1 - z0), M=M)
    n = int((z1 - z0) / .42)
    for i in range(n + 1):
        z = z0 + i * (z1 - z0) / n; g.box(wood, ((x0 + x1) / 2, y, z), (x1 - x0, .36, .035), M=M)
        if i == n: break
        x = x0 + .05
        while x < x1 - .1:
            w = R.uniform(.03, .07); h = R.uniform(.24, .34)
            if R.random() > .06: g.box(R.choice(cols), (x + w / 2, y + .02, z + .02 + h / 2), (w * .95, .24, h), M=M)
            x += w
    for x in np.linspace(x0, x1, max(2, int((x1 - x0) / 1.2) + 1)): g.box(wood, (x, y, (z0 + z1) / 2), (.05, .38, z1 - z0), M=M)

def office(night=False):
    """A study: Seldon's on Trantor, or the Mayor's on Terminus."""
    g = Geo()
    wood = tex('wood', 'dark_wood', 2, rmul=.7); top = tex('top', 'rosewood_veneer1', 1.5, rough=.25, coat=.5)
    wall = tex('wall', 'concrete_wall_008', 3, tint=(.5, .48, .45) if not night else (.4, .42, .48), val=.8)
    floor = tex('floor', 'dark_wood', 3, rough=.3, val=.7)
    br = gold() if not night else bronze(); dark = blackm()
    g.box(floor, (0, 0, -.05), (14, 14, .1)); g.box(wall, (0, 0, 4.25), (14, 14, .1))
    g.box(wall, (-6, 0, 2), (.2, 14, 4.4)); g.box(wall, (6, 0, 2), (.2, 14, 4.4)); g.box(wall, (0, -6, 2), (14, .2, 4.4))
    # window wall
    g.box(wall, (-4.5, 4, 2), (3, .3, 4.4)); g.box(wall, (4.5, 4, 2), (3, .3, 4.4)); g.box(wall, (0, 4, .35), (6, .4, .7)); g.box(wall, (0, 4, 3.9), (6, .4, .7))
    for x in np.linspace(-3, 3, 5): g.box(dark, (x, 4, 2.1), (.08, .15, 3))
    g.box(dark, (0, 4, 2.7), (6, .12, .06))
    for x in (-5.2, -4.4, 3.6, 4.4, 5.2): g.box(wood, (x, 3.8, 2), (.7, .08, 4))
    shelves(g, wood, -3.5, 3, 0, .1, 3.4, at(-5.7, 0, 0, pi / 2)); shelves(g, wood, -3.5, 3, 0, .1, 3.4, at(5.7, 0, 0, -pi / 2))
    for y in (-3, -1, 1, 3): g.box(wood, (0, y, 4.1), (12, .25, .25))
    # desk
    g.box(top, (0, 1.2, .78), (2.8, 1.1, .07)); g.box(br, (0, 1.2, .74), (2.7, 1.0, .02))
    for sd in (-1, 1): g.box(wood, (sd * 1.05, 1.2, .37), (.6, .95, .74)); [g.box(br, (sd * 1.05, .72, .2 + k * .22), (.2, .02, .02)) for k in range(3)]
    g.box(wood, (0, .8, .5), (1.6, .04, .5))
    rug = cloth('rug', (.07, .02, .02) if not night else (.03, .04, .07)); g.box(rug, (0, .6, .01), (5, 4, .02))
    # calculator pad with red symbols
    g.box(mat('pad', (.3, .3, .32), .3, .3), (.2, 1.0, .825), (.42, .28, .02), rz=.15)
    scr('scr_red' if not night else 'scr_orbit', (.2, 1.0, .837), .36, .22, (0, 0, .15), 3)
    h = scr('scr_curve' if not night else 'scr_orbit', (.2, 1.05, 1.35), 1.1, .7, (pi / 2, 0, .1), 2.5, True)
    # cigar box, papers, globe
    g.box(steel(), (-.8, 1.0, .86), (.3, .2, .09), rz=-.2)
    paper = mat('paper', (.8, .78, .72), 0, .8)
    for k in range(6): g.box(paper, (.85 + R.uniform(-.05, .05), 1.3, .82 + k * .006), (.22, .3, .004), rz=R.uniform(-.3, .3))
    g.cyl(br, (-1.0, 1.5, .83), .08, .03); g.cyl(br, (-1.0, 1.5, 1.0), .012, .34); g.lathe(glow('lamp', (1, .7, .4), 4), [(.16, 1.12), (.08, 1.25)], (-1.0, 1.5, 0), cap=False)
    g.lathe(mat('shade', (.1, .2, .12), .2, .3), [(.17, 1.13), (.09, 1.27), (0.01, 1.28)], (-1.0, 1.5, 0), cap=False)
    # orrery
    g.cyl(br, (3.6, 2.6, .5), .05, 1); g.cyl(wood, (3.6, 2.6, .05), .35, .1)
    for k in range(4): g.torus(br, (3.6, 2.6, 1.5), .5 - k * .08, .012, 48, 6, M=None, axis='xyz'[k % 3])
    g.ball(glow('sun', (1, .7, .3), 6), (3.6, 2.6, 1.5), .1)
    g.build('office', bevel=.008)
    prop('mid_century_lounge_chair', (0, 2.3, 0), 0)
    prop('mid_century_lounge_chair', (-2.0, -.5, 0), face(-2.0, -.5, 0, 1.2)); prop('mid_century_lounge_chair', (1.9, -.7, 0), face(1.9, -.7, 0, 1.2))
    prop('book_encyclopedia_set_01', (-.45, 1.55, .815), 0, h=.26)
    prop('marble_bust_01', (-4.3, 3.2, 1.2), .5, h=.7)
    b = Geo(); b.box(wall, (-4.3, 3.2, .6), (.5, .5, 1.2)); 
    # the world outside
    if not night:
        iv = windows('iv', (.6, .58, .54), (1, .9, .7), 1, (4, 4, 5), .1, .6, .3, 0, (.4, .2), (.25, .26, .3))
        city(b, 4, 2500, 1500, 220, [iv], clear=lambda x, y: y < 500, z0=-120, cap=steel(), near=500)
        for k in range(12):
            a = k / 12 * pi; pts = [(900 * math.cos(t) * math.cos(a), 700 + 900 * math.cos(t) * math.sin(a), -60 + 500 * math.sin(t)) for t in np.linspace(0, pi, 24)]
            for p, q in zip(pts, pts[1:]): b.beam(steel(), p, q, 4)
        sky('belfast_sunset_puresky', .8, 110, 6, (1, .75, .55), 22)
    else:
        f = windows('nf', (.05, .05, .06), (1, .75, .45), 2, (3, 3, 3.5), .15, .3, .5)
        city(b, 8, 2500, 900, 90, [f], clear=lambda x, y: y < 700, z0=-110, cap=dark, near=700)
        stars(1.5, 40); galaxy_card((-300, 4000, 900), 4200, (math.radians(78), math.radians(15), 0), .8)
        light('SUN', (3, 10, 6), .3, (.6, .7, 1), (0, 0, 0), 3)
    b.build('out')
    light('POINT', (-1.0, 1.5, 1.05), 40, (1, .65, .35), size=.08)
    light('AREA', (1.5, -3, 3.5), 90 if not night else 30, (1, .85, .7), (0, 1.2, .8), 3)
    light('AREA', (0, 3.6, 2.2), 120 if not night else 60, (.9, .95, 1) if not night else (.5, .65, 1), (0, 0, 1), 4, 2)
    light('POINT', (.2, .8, 1.3), 6, (1, .3, .2) if not night else (.3, .7, 1), size=.2)
    for sd in (-1, 1): light('AREA', (sd * 4.5, 0, 3.8), 30, (1, .75, .5), (sd * 5.7, 0, 1.5), 1, 5)
    camera((1.2, -3.4, 1.5), (-.2, 1.6, 1.5), 24, dof=4.8, fstop=4)
    return (2, 12), .6 if not night else 1.0
def study(): return office(True)

def court():
    """Tribunal of the Commission of Public Safety."""
    g = Geo()
    marble = tex('marble', 'marble_01', 4, tint=(.6, .6, .62), rough=.2, sat=.3)
    floor = tex('floor', 'marble_tiles', 4, tint=(.35, .33, .33), rough=.1)
    darkst = tex('ds', 'dark_rock', 4, tint=(.5, .5, .55), rough=.3)
    au = gold(); red = cloth('red', (.2, .012, .012))
    g.box(floor, (0, 0, -.1), (40, 50, .2))
    g.box(darkst, (0, 14, 10), (40, 1, 20)); g.box(darkst, (0, 0, 18), (40, 50, 1)); g.box(darkst, (0, -20, 10), (40, 1, 20))
    for sd in (-1, 1):
        g.box(darkst, (sd * 16, 0, 10), (1, 50, 20))
        for i in range(7):
            y = -14 + i * 4.5; column(g, marble, sd * 11, y, 14, .6, cap=au)
            g.box(glow('slit', (1, .8, .6), 3), (sd * 15.4, y + 2.2, 8), (.1, .5, 9))
        g.box(marble, (sd * 11, 0, 14.6), (2.4, 40, 1.2)); g.box(au, (sd * 9.78, 0, 14.6), (.05, 40, .2))
    # dais and bench
    for i in range(5): g.box(marble, (0, 9 + i * .4, .15 + i * .3), (16 - i * .6, 8 - i * .8, .3))
    for k in range(-8, 9):
        a = k * .07; x, y = math.sin(a) * 12, 18 - math.cos(a) * 12 + 1
        g.box(darkst, (x, y, 2.1), (.86, .8, 1.2), rz=a); g.box(au, (x, y, 2.73), (.88, 1.0, .06), rz=a); g.box(au, (x, y - .41, 2.1), (.05, .02, 1.0), rz=a)
    for k in range(5):
        a = (k - 2) * .2; x, y = math.sin(a) * 12, 19 - math.cos(a) * 12 + 1.2
        armchair(g, at(x, y, 1.5, a), red, au, 1.8 if k == 2 else 1.4)
        person((x, y - .05, 1.5), a, 'desk', age=R.choice(['old', 'middleage']), race=R.choice(['caucasian', 'asian', 'african']), hair=None, cloth='male_elegantsuit01', cloth_col=(.45, .03, .03))
    # great emblem and banners
    g.cyl(darkst, (0, 13.4, 9), 5, .4, 64, axis='y'); g.torus(au, (0, 13.2, 9), 5, .2, 96, 8, axis='y'); g.torus(glow('halo', (1, .7, .4), 8), (0, 13.4, 9), 5.4, .08, 96, 6, axis='y')
    decal('emb', f'{WORK}/emblem.png', (0, 13.15, 9), 8.5, (pi / 2, 0, 0), (1, .72, .35), 1, .4)
    for sd in (-1, 1):
        for x in (7, 9.5):
            drape(g, red, (sd * x - .9, 13.2), (sd * x + .9, 13.2), 3, 16, 6, .12); g.box(au, (sd * x, 13.1, 16), (2.2, .2, .2))
    # the dock
    g.cyl(marble, (0, 0, .15), 1.6, .3, 48); g.torus(au, (0, 0, 1.3), 1.4, .04, 48, 6, a0=pi * .1, a1=pi * .9)
    g.torus(au, (0, 0, .31), 1.6, .04, 64, 6)
    for k in range(9):
        a = pi * .1 + k / 8 * pi * .8; g.cyl(au, (math.cos(a) * 1.4, math.sin(a) * 1.4, .8), .025, 1, 8)
    # galleries
    for sd in (-1, 1):
        for r_ in range(4):
            g.box(darkst, (sd * (5.5 + r_ * 1.2), -3, .2 + r_ * .2), (1.2, 12, .4 + r_ * .4)); g.box(red, (sd * (5.6 + r_ * 1.2), -3, .6 + r_ * .4), (.6, 11.5, .4))
    g.box(red, (0, -8, .01), (2.4, 14, .02))
    g.build('court', bevel=.02)
    person((0, 0, .3), pi, 'stand', age='old', hair=None, cloth='male_elegantsuit01', cloth_col=(.3, .3, .33))
    for sd in (-1, 1):
        person((sd * 3, 4, 0), 0, 'clasp', age='young', hair=None, cloth='male_worksuit01', cloth_col=(.08, .08, .1))
        for r_ in range(3):
            for k in range(6):
                if R.random() < .45: person((sd * (5.5 + r_ * 1.2), -8 + k * 2 + R.uniform(-.3, .3), .4 + r_ * .4 - .05), -sd * pi / 2, 'sit', sex=R.choice(['male', 'female']), hair='short02', hair_col=(.2, .15, .1), cloth='male_elegantsuit01', cloth_col=R.choice([(.1, .1, .2), (.25, .2, .1), (.15, .05, .1), (.2, .2, .2)]))
    light('SPOT', (0, -1, 16), 9000, (1, .95, .9), (0, 0, 0), .3, 16, .4)
    light('SPOT', (0, 0, 15), 9000, (1, .85, .7), (0, 8, 2), .5, 40, .6)
    light('AREA', (0, 12, 9), 1500, (1, .7, .4), (0, 0, 4), 8)
    for sd in (-1, 1):
        for i in range(3): light('AREA', (sd * 14, -8 + i * 9, 9), 700, (1, .85, .7), (0, -8 + i * 9, 2), 2, 8)
    world((0, 0, 0), 0)
    camera((-3.5, -9.5, 2.6), (.8, 8, 4.6), 24)
    return (5, 30), .2

def council():
    """Council chamber on Terminus."""
    g = Geo()
    wood = tex('wood', 'dark_wood', 2, rough=.35, val=.9, sat=.45); conc = tex('conc', 'concrete_wall_008', 4, tint=(.6, .6, .62), val=.8)
    floor = tex('floor', 'terrazzo_tiles', 4, tint=(.5, .5, .5), rough=.25)
    seat = cloth('seat', (.03, .07, .1)); br = bronze(); dark = blackm()
    g.cyl(floor, (0, 0, -.1), 30, .2, 64)
    # tiered hemicycle
    for i in range(7):
        r = 7 + i * 1.6; z = (i + 1) * .55
        g.lathe(conc, [(r, 0), (r, z), (r + 1.6, z), (r + 1.6, 0)], n=64, a0=-.15 * pi, a1=1.15 * pi, cap=False, smooth=False)
        g.lathe(wood, [(r + .1, z), (r + .1, z + .8), (r + .5, z + .8), (r + .5, z + .75), (r + .15, z + .75), (r + .15, z)], n=64, a0=-.15 * pi, a1=1.15 * pi, cap=False, smooth=False)
        n = int(r * 1.3 * pi / 1.1)
        for k in range(n):
            a = -.13 * pi + (k + .5) / n * 1.26 * pi
            if min(abs(a - q) for q in (.15 * pi, .5 * pi, .85 * pi)) < .05: continue
            x, y = math.cos(a) * (r + 1.05), math.sin(a) * (r + 1.05)
            armchair(g, at(x, y, z, a - pi / 2), seat, dark, .9)
            if R.random() < .12 and i < 5: person((x, y, z), a - pi / 2, 'desk', sex=R.choice(['male', 'female']), race=R.choice(['caucasian', 'asian', 'african']), hair_col=(.15, .1, .07), cloth='male_casualsuit05', cloth_col=R.choice([(.2, .2, .22), (.3, .25, .2), (.1, .15, .25)]))
    for k in range(48):
        a = k / 48 * 2 * pi; T = at(math.cos(a) * 19.5, math.sin(a) * 19.5, 0, a)
        g.box(wood if k % 2 else conc, (0, 0, 7), (.8, 2.7, 14), M=T); g.box(br, (-.5, 1.3, 7), (.3, .15, 14), M=T)
    g.lathe(conc, [(20, 14), (14, 17), (6, 19), (5, 19)], n=64, cap=False)
    for k in range(24):
        a = k / 24 * 2 * pi; g.beam(wood, (math.cos(a) * 19.5, math.sin(a) * 19.5, 13.8), (math.cos(a) * 5.5, math.sin(a) * 5.5, 18.8), .3, .6)
    g.cyl(glow('sky', (.9, .95, 1), 4), (0, 0, 19.2), 5.5, .2, 48)
    for r, z in ((12, 12.5), (9, 13.5)): g.torus(glow('ringl', (1, .85, .65), 4), (0, 0, z), r, .06, 96, 6)
    # central table with a projected star map
    g.lathe(wood, [(2.2, 0), (2.6, .8), (3.4, .8), (3.4, .9), (2.2, .9), (2.2, 0)], n=64, cap=False)
    g.cyl(dark, (0, 0, .5), 2.2, 1, 48); g.torus(glow('cy', (.3, .8, 1), 6), (0, 0, 1.0), 2.1, .03, 64, 6)
    galaxy_card((0, 0, 3.4), 7, (math.radians(25), 0, 0), 1.8)
    hm = glow('hm', (1, .3, .25), 10); hc = glow('hc', (.4, .8, 1), 8)
    for _ in range(60):
        a, r = R.uniform(0, 6.3), R.uniform(.3, 2.6); g.ball(hm if _ < 8 else hc, (math.cos(a) * r * 1.3, math.sin(a) * r * 1.2, 3.4 + math.sin(a) * r * .55 + R.uniform(-.1, .1)), .04, 8)
    for k in range(6):
        a = pi * (1.15 + k * .14); armchair(g, at(math.cos(a) * 4.1, math.sin(a) * 4.1, 0, a - pi / 2), seat, br)
    g.build('council', bevel=.01)
    person((1.5, -4.8, 0), face(1.5, -4.8, 0, 5), 'gesture', age='middleage', build='max', muscle='max', cloth='male_casualsuit05', cloth_col=(.3, .22, .15), hair='short02', hair_col=(.1, .07, .05), scale=1.08)
    light('AREA', (0, 0, 18.5), 6000, (.9, .95, 1), (0, 0, 0), 9)
    light('POINT', (0, 0, 3), 400, (.4, .7, 1), size=1)
    light('SPOT', (1.5, -6, 14), 5000, (1, .95, .9), (1.5, -4.8, 0), .3, 14)
    for a in (.5, 1.57, 2.6, 4.7): light('AREA', (math.cos(a) * 12, math.sin(a) * 12, 11.5), 1500, (1, .85, .65), (math.cos(a) * 12, math.sin(a) * 12, 0), 6)
    world((0, 0, 0), 0)
    camera((-5, -13, 5.5), (1, 3, 3.2), 22)
    return (6, 40), 0

def palace():
    """The restored wing of the Viceregal Palace on Anacreon."""
    g = Geo()
    marble = tex('marble', 'marble_01', 3, tint=(.8, .78, .75), rough=.25, sat=.4)
    floor = tex('floor', 'marble_tiles', 3, tint=(.4, .38, .38), rough=.08, sat=.3)
    au = gold(); red = cloth('red', (.22, .015, .02)); blue = cloth('blue', (.03, .05, .15))
    g.box(floor, (0, 10, -.1), (30, 70, .2)); g.box(red, (0, 8, .01), (3, 50, .02))
    for sd in (-1, 1): g.box(au, (sd * 1.55, 8, .012), (.08, 50, .02))
    wallm = tex('pw', 'marble_01', 5, tint=(.45, .42, .4), rough=.4, sat=.4)
    for sd in (-1, 1):
        for i in range(9):
            y = -12 + i * 5
            column(g, marble, sd * 8, y, 11, .5, cap=au); column(g, marble, sd * 8, y + 1.3, 11, .5, cap=au)
            # tall arched windows
            g.box(wallm, (sd * 13, y + .65, 8), (1, 2.4, 16))
            g.box(wallm, (sd * 13, y + 3.15, 1), (1, 3, 2)); g.box(wallm, (sd * 13, y + 3.15, 13.5), (1, 3, 5))
            g.box(au, (sd * 13, y + 3.15, 6.5), (.1, .08, 9)); [g.box(au, (sd * 13, y + 3.15, 3 + k * 2), (.1, 3, .08)) for k in range(4)]
            if i % 2: drape(g, blue, (sd * 8.8, y + 1.9), (sd * 8.8, y + 4.4), 4, 10.5, 7, .1)
        g.box(marble, (sd * 8, 8, 11.6), (2, 50, 1.2)); g.box(au, (sd * 6.98, 8, 11.4), (.06, 50, .25)); g.box(wallm, (sd * 10.5, 8, 12.4), (6, 50, .4))
    # coffered barrel vault strewn with atomo bulbs
    g.lathe(wallm, [(8, -26), (8, 26)], n=32, M=at(0, 8, 12) @ AX['y'], a0=pi, a1=2 * pi, cap=False)
    bulbs = [glow(f'b{i}', c, 12) for i, c in enumerate(((1, .8, .5), (.5, .7, 1), (1, .5, .6), (.6, 1, .7)))]
    for i in range(10):
        y = -12 + i * 5; g.torus(au, (0, y, 12), 7.9, .15, 32, 6, axis='y', a0=pi, a1=2 * pi)
    for _ in range(500):
        a = R.uniform(.1, pi - .1); g.ball(R.choice(bulbs), (7.8 * math.cos(a), R.uniform(-12, 30), 12 + 7.8 * math.sin(a)), .06, 6)
    g.box(wallm, (0, 32, 10), (30, 1, 22)); g.box(wallm, (0, -16, 10), (30, 1, 22))
    # throne
    for i in range(6): g.box(marble, (0, 26 + i * .3, .15 + i * .3), (12 - i, 8 - i * .6, .3))
    rh = mat('rhodium', (.85, .85, .88), 1, .15)
    g.box(rh, (0, 26, 2.3), (2.2, 1.6, 1.0)); g.box(red, (0, 25.9, 2.9), (1.7, 1.3, .25))
    g.box(rh, (0, 26.7, 4.6), (2.2, .4, 4.2), taper=(.7, 1)); g.box(red, (0, 26.48, 4.3), (1.5, .05, 2.6), taper=(.8, 1))
    for sd in (-1, 1): g.box(rh, (sd * 1.05, 26, 3.2), (.3, 1.6, .8)); g.ball(au, (sd * 1.05, 25.2, 3.6), .2)
    for k in range(11):
        a = pi * (.1 + .8 * k / 10); g.beam(au, (math.cos(a) * .8, 26.7, 6.4 + math.sin(a) * .5), (math.cos(a) * 2.6, 26.7, 6.4 + math.sin(a) * 2.4), .12, .02, True)
    g.ball(glow('aura', (1, .85, .6), 20), (0, 26.6, 6.9), .5)
    g.torus(glow('aura2', (.7, .85, 1), 10), (0, 26, 1.85), 2.2, .05, 64, 6)
    drape(g, red, (-6, 31.3), (6, 31.3), 0, 18, 24, .2)
    decal('emb', f'{WORK}/emblem.png', (0, 31, 13), 7, (pi / 2, 0, 0), (1, .72, .35), 1, .5)
    g.build('palace', bevel=.02)
    for y in (-4, 6, 16):
        prop('Chandelier_01', (0, y, 10.5), 0, h=3.2); light('POINT', (0, y, 11.5), 1200, (1, .75, .45), size=.8)
    for sd in (-1, 1):
        prop('gothic_statue', (sd * 6.5, 22, 0), sd * -.5, h=4, override=marble)
        crowd(16, (min(sd * 3.5, sd * 6.5), max(sd * 3.5, sd * 6.5), 8, 21), cols=((.15, .02, .03), (.04, .05, .14), (.2, .14, .05), (.05, .1, .08), (.25, .23, .2)), poses=('stand', 'clasp', 'gesture'), face=(0, 14), robe=.5, seed=4 + sd, protos=6)
    sky('belfast_sunset_puresky', 1.0, 200, 6, (1, .7, .45), 30)
    light('SPOT', (0, 16, 16), 12000, (1, .9, .75), (0, 26, 3), .5, 30)
    light('POINT', (0, 25, 5), 600, (.7, .85, 1), size=1)
    camera((2.5, -9, 2.4), (-.5, 26, 6.2), 24)
    return (5, 45), 0

def terminus(snow=False):
    """Terminus City from a balcony above Cyclopedia Square."""
    g = Geo()
    conc = tex('conc', 'brushed_concrete', 3, tint=(.85, .83, .8), val=1.3)
    pave = tex('pave', 'snow_02', 4) if snow else tex('pave', 'granite_tile', 4, tint=(.7, .7, .7), rough=.35)
    white = mat('wh', (.75, .74, .7), .1, .45, grime=.08, gscale=.3)
    roofm = tex('roof', 'snow_02', 6) if snow else mat('roofm', (.5, .5, .5), .3, .5)
    glass = mat('gls', (.05, .08, .1), .9, .08)
    fac = windows('tf', (.62, .61, .58), (1, .72, .42), 1.6, (2.4, 2.4, 3.4), .22 if snow else .12, .1, .5, 0, (.44, .2), (.05, .07, .09))
    fac2 = windows('tf2', (.45, .42, .40), (1, .78, .5), 1.6, (1.8, 1.8, 3.4), .18 if snow else .1, .2, .5, 3, (.25, .32), (.05, .07, .09))
    # balcony
    g.box(conc, (0, -3, -.2), (16, 8, .4)); g.box(steel(), (0, 1, 1.05), (16, .06, .05))
    for x in np.arange(-8, 8.1, 1.6): g.box(steel(), (x, 1, .52), (.04, .04, 1.05))
    g.box(conc, (0, 1, .05), (16, .2, .1))
    Z = -45
    g.cyl(pave, (0, 600, Z - 20), 2600, 40, 64)
    # the Encyclopedia Building: a stepped drum crowned by a dome
    cx, cy = 60, 330
    for i, (r, h) in enumerate(((95, 10), (80, 14), (66, 16))):
        z = Z + sum(hh for _, hh in ((95, 10), (80, 14), (66, 16))[:i])
        g.cyl(fac, (cx, cy, z + h / 2), r, h, 96); g.cyl(roofm if snow else white, (cx, cy, z + h), r + 2, 1.5, 96)
    for k in range(72):
        a = k / 72 * 2 * pi; g.box(white, (cx + math.cos(a) * 81, cy + math.sin(a) * 81, Z + 17), (3, 1.2, 14), rz=a)
    g.ball(mat('dome', (.75, .78, .8), .9, .25), (cx, cy, Z + 40), 60, 64, (1, 1, .7), half=True)
    for k in range(24):
        a = k / 24 * 2 * pi; pts = [(cx + 60.5 * math.cos(t) * math.cos(a), cy + 60.5 * math.cos(t) * math.sin(a), Z + 40 + 42.4 * math.sin(t)) for t in np.linspace(0, 1.5, 10)]
        for p, q in zip(pts, pts[1:]): g.beam(white, p, q, 1.2)
    g.cyl(white, (cx, cy, Z + 100), 3, 40, 12, r2=.3)
    # the Vault, a dark monolith, and City Hall tower
    g.box(mat('mono', (.08, .08, .09), .8, .25), (-150, 260, Z + 25), (22, 22, 50), taper=.8); g.box(glow('vl', (.4, .75, 1), 6), (-150, 249.5, Z + 25), (1, 3, 40))
    tower_block(g, fac, -40, 520, 40, 40, 170, Z, 4, steel(), white)
    # low modernist blocks along avenues
    r = random.Random(3); leaf = mat('leaf', (.6, .62, .65) if snow else (.05, .09, .04), 0, .9, grime=.3, bump=1, gscale=.8)
    for i in range(-14, 15):
        for j in range(1, 22):
            x, y = i * 55 + r.uniform(-5, 5), j * 55
            if math.hypot(x - cx, y - cy) < 140 or abs(x) < 30 and y < 300 or math.hypot(x + 150, y - 260) < 40 or math.hypot(x + 40, y - 520) < 50: continue
            if r.random() < .15 + j * .02:
                for _ in range(14): g.ball(leaf, (x + r.uniform(-22, 22), y + r.uniform(-22, 22), Z + 3), r.uniform(2, 3.5), 8, (1, 1, 1.3))
                continue
            for _ in range(5): g.ball(leaf, (x + r.choice((-25, 25)), y + r.uniform(-22, 22), Z + 2.5), r.uniform(1.8, 3), 8, (1, 1, 1.3))
            w, d, h = r.uniform(20, 40), r.uniform(15, 38), r.uniform(8, 20) + (r.random() ** 4) * (50 if j > 5 else 5)
            m = r.choice((fac, fac2)); g.box(m, (x, y, Z + h / 2), (w, d, h)); g.box(roofm, (x, y, Z + h + .4), (w + 1, d + 1, .8))
            if r.random() < .5: g.box(white, (x + w * .2, y, Z + h + 2), (w * .3, d * .4, 3))
    # square, fountain, lamps
    g.cyl(white, (0, 150, Z + .5), 14, 1, 48); g.cyl(mat('water', (.05, .1, .12), .5, .05), (0, 150, Z + 1.02), 13, .05, 48); g.cyl(steel(), (0, 150, Z + 8), 1.2, 16, 12, r2=.2)
    lamp = glow('lampc', (1, .8, .5), 15)
    for y in range(40, 300, 25):
        for sd in (-1, 1): g.cyl(steel(), (sd * 26, y, Z + 3), .15, 6, 6); g.ball(lamp, (sd * 26, y, Z + 6.2), .5, 8)
    # spaceport
    g.cyl(conc, (420, 700, Z + 1), 120, 2, 48)
    for k in range(6): a = k; g.cyl(lamp, (420 + 115 * math.cos(a), 700 + 115 * math.sin(a), Z + 4), 1.5, 4, 8)
    g.build('terminus')
    ship('trader', (400, 690, Z + 12), .6, 5); ship('liner', (700, 1400, Z + 330), 1.9, 7, rx=.12)
    ship('escort', (-300, 900, Z + 260), -1.3, 3)
    if not snow: crowd(60, (-22, 22, 60, 230), z=Z, seed=9, protos=6)
    # hills and sea
    land = tex('land', 'snow_02' if snow else 'aerial_grass_rock', 300, val=1 if snow else .8)
    def fl(x, y, z):
        d = math.hypot(x, y + 6000); k = min(1, max(0, (d - 1800) / 2500)); sea = min(1, max(0, (x - 500) / 2500))
        return (abs(z) * .45 + 60) * k * (1 - sea) - 40 - 200 * sea * k
    terrain(land, 16000, 200, 1400, (0, 6000, Z), 4, 6, True, fl)
    s = Geo(); s.box(mat('sea', (.02, .05, .07), .2, .08, bump=.3, gscale=.05), (0, 5000, Z - 8), (30000, 30000, 1)); s.build('sea')
    if snow:
        sky('snow_field_puresky', .5, 120, .5, (.7, .8, 1), 20, 10)
        fl_ = Geo(); sm = mat('flake', (1, 1, 1), 0, .5, emit=(.8, .85, 1), strength=.6)
        for _ in range(1500):
            d = R.uniform(4, 60); fl_.ball(sm, (R.uniform(-1, 1) * d * .8, d, R.uniform(-.6, .6) * d), .008 + d * .0008, 4)
        for o in fl_.build('flakes'): o['nodepth'] = 1
    else:
        gradient_sky([(0, (.9, .42, .22)), (.06, (.35, .2, .25)), (.16, (.07, .08, .18)), (.5, (.01, .015, .04))], 1.0)
        light('SUN', (8, 6, 1.2), 1.5, (1, .55, .35), (0, 0, 0), 4); light('SUN', (-3, -5, 6), .25, (.5, .6, 1), (0, 0, 0), 20)
        galaxy_card((-1500, 9000, 2300), 12000, (math.radians(80), math.radians(-10), 0), 1.3)
    camera((-2, -1.5, 2.2), (20, 330, -22), 24)
    return (3, 3000), (.3 if snow else 1.0)
def snow(): return terminus(True)

def bridge():
    """Control room of a trader."""
    g = Geo()
    hullm = tex('hm', 'metal_plate_02', 2, tint=(.55, .55, .55), metal=.7)
    paint = mat('pm', (.16, .16, .16), .4, .45, grime=.2, gscale=3); dark = blackm(); st = steel()
    orange = mat('or', (.6, .25, .05), .2, .5, grime=.2)
    floor = tex('fl', 'metal_plate', 1.5, metal=.8, tint=(.5, .5, .5))
    g.box(floor, (0, 0, -.05), (8, 10, .1))
    # octagonal pressure hull
    sec = [(-3, 0), (-3.4, 1.2), (-3, 2.4), (-1.8, 3.1), (1.8, 3.1), (3, 2.4), (3.4, 1.2), (3, 0)]
    for i in range(6):
        y = -4 + i * 1.4
        for p, q in zip(sec, sec[1:]): g.beam(paint, (p[0], y, p[1]), (q[0], y, q[1]), .18, .25)
    for p, q in zip(sec, sec[1:]):
        g.add(hullm, [(p[0] * 1.03, -4.5, p[1] * 1.02), (q[0] * 1.03, -4.5, q[1] * 1.02), (q[0] * 1.03, 3, q[1] * 1.02), (p[0] * 1.03, 3, p[1] * 1.02)], [(0, 1, 2, 3)])
    g.box(hullm, (0, -4.5, 1.5), (7, .1, 3.4))
    # canopy frame
    front = [(-2.4, 1.0), (-2.8, 1.7), (-2.5, 2.5), (-1.5, 2.9), (1.5, 2.9), (2.5, 2.5), (2.8, 1.7), (2.4, 1.0)]
    for (p, q), (p2, q2) in zip(zip(sec, sec[1:]), zip(front, front[1:])):
        g.beam(dark, (p2[0], 4.6, p2[1]), (q2[0], 4.6, q2[1]), .12); g.beam(dark, (p[0], 3, p[1]), (p2[0], 4.6, p2[1]), .12)
    g.add(hullm, [(-3, 3, 0), (3, 3, 0), (2.2, 4.6, 1), (-2.2, 4.6, 1)], [(0, 1, 2, 3)])
    for x in (-1.1, 1.1): g.beam(dark, (x, 4.6, 1), (x * .8, 4.6, 2.9), .07)
    # consoles
    g.box(paint, (0, 3.3, .4), (5, 1, .8)); g.box(dark, (0, 2.85, .85), (5, .9, .08), rx=.35)
    names = ['scr_amber', 'scr_orbit', 'scr_text', 'scr_amber2', 'scr_orbit']
    for i, n in enumerate(names):
        x = (i - 2) * .95; g.box(dark, (x, 3.4, 1.2), (.8, .06, .5), rx=-.25); scr(n, (x, 3.36, 1.21), .74, .45, (pi / 2 - .25, 0, 0), 1.5)
    leds = [glow(f'l{i}', c, 2.5) for i, c in enumerate(((1, .5, .1), (.2, 1, .4), (1, .15, .1), (.3, .7, 1)))]
    for _ in range(160):
        x, t = R.uniform(-2.4, 2.4), R.uniform(-.38, .38); g.box(R.choice(leds) if R.random() < .5 else st, (x, 2.85 + t * .94, .9 + t * .34), (.04, .03, .02), rx=.35)
    for sd in (-1, 1):
        g.box(paint, (sd * 2.8, .5, .5), (.7, 4, 1)); g.box(dark, (sd * 2.75, .5, 1.02), (.7, 4, .05))
        for k in range(3):
            y = -.8 + k * 1.3; g.box(dark, (sd * 3.15, y, 1.7), (.08, 1.1, .75)); scr(names[(k + sd) % 5], (sd * 3.1, y, 1.7), 1.0, .64, (pi / 2, 0, -sd * pi / 2), 1.6)
        for k in range(18): g.box(R.choice(leds), (sd * 2.7 + R.uniform(-.25, .25), R.uniform(-1.4, 2.4), 1.05), (.04, .04, .02))
        for k in range(3): g.cyl(st if k else orange, (sd * (1.2 + k * .18), -.7, 2.95), .05, 7.5, 10, axis='y')
        g.box(glow('strip', (1, .8, .6), 4), (sd * 2.4, -.5, 2.72), (.08, 6, .04), ry=sd * .5)
        # seats
        T = at(sd * 1.0, 1.7, 0, pi); lea = tex('lea', 'brown_leather', .8, tint=(.6, .5, .45))
        armchair(g, T, lea, dark, 1.1); g.box(lea, (0, .36, 1.45), (.35, .12, .25), M=T)
    for k in range(8): g.box(dark, (0, -3.5 + k * .8, .005), (5.6, .04, .01))
    g.build('bridge', bevel=.01)
    prop('old_military_crate', (-2.0, -1.8, 0), .3, h=.5); prop('vintage_spacecraft_instrument', (2.7, -1.2, 1.05), -pi / 2, h=.35)
    # outside: a planet limb and an escort
    stars(2.5, 100)
    planet_ball((-330, 1000, -260), 430, 'terra')
    galaxy_card((600, 1500, 450), 1300, (math.radians(70), .3, 0), 1.5)
    ship('escort', (25, 90, 12), 2.0, 1.3, ry=.2); ship('escort', (60, 160, -4), 2.2, 1.3)
    light('SUN', (10, -2, 5), 4, (1, .92, .85), (0, 0, 0), 1)
    light('AREA', (0, 2.6, 1.6), 40, (1, .7, .4), (0, 0, 1), 4, .5)
    light('AREA', (0, -1, 2.9), 50, (1, .85, .7), (0, -1, 0), 2, 3)
    light('AREA', (0, 6, 2), 300, (.6, .7, 1), (0, 0, 1), 5)
    camera((.2, -1.6, 1.8), (0, 4, 1.6), 18)
    return (1.5, 12), .5

def planet_ball(c, r, kind):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r, location=c); o = bpy.context.object
    bpy.ops.object.shade_smooth(); o.rotation_euler = (.3, .2, 1)
    m = bpy.data.materials.new('pl'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HERE, '../../../games/foundation/assets', kind + '.webp'))
    nt.links.new(t.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .9; p.inputs['Specular IOR Level'].default_value = .1
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .3; nt.links.new(t.outputs[0], b.inputs['Height']); nt.links.new(b.outputs[0], p.inputs['Normal'])
    o.data.materials.append(m)
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .25
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[1].color = (.3, .55, 1, 1)
    nt.links.new(lw.outputs['Facing'], cr.inputs[0]); nt.links.new(cr.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = .8
    return o

def foundry():
    """A decaying Korellian steel foundry."""
    g = Geo()
    brick = tex('brick', 'factory_brick', 4, val=.5, sat=.6); rust = tex('rust', 'metal_plate_02', 3, metal=.7, tint=(.5, .42, .38))
    iron = tex('iron', 'corrugated_iron', 4, metal=.5, tint=(.4, .38, .36)); floor = tex('fl', 'concrete_floor_worn_001', 5, val=.6, rmul=.7)
    dark = mat('dk', (.06, .06, .06), .8, .5, grime=.2)
    melt = glow('melt', (1, .28, .03), 6); hot = glow('hot', (1, .45, .1), 10)
    g.box(floor, (0, 20, -.1), (40, 100, .2))
    for sd in (-1, 1):
        g.box(brick, (sd * 16, 20, 6), (1, 100, 12)); g.box(iron, (sd * 16, 20, 19), (1, 100, 6))
        for i in range(12):
            y = -20 + i * 7
            g.box(brick, (sd * 16, y, 14), (1, 2.5, 4.5)); g.box(rust, (sd * 13, y, 11), (.8, .8, 22)); g.box(rust, (sd * 12.3, y, 14), (1, .6, .6))
            for k in range(3): g.box(dark, (sd * 16, y + 2 + k * 1.5, 14), (.15, .1, 4.5))
            g.beam(rust, (sd * 13, y, 20), (0, y, 25), .4, .6); g.beam(rust, (sd * 13, y, 20), (0, y, 20), .3)
            for k in range(1, 6): g.beam(rust, (sd * 13 * (1 - k / 6), y, 20), (sd * 13 * (1 - (k + (1 if k % 2 else -1)) / 6), y, 20 + 5 * (k + (1 if k % 2 else -1)) / 6), .15)
        g.box(rust, (sd * 12.3, 20, 14.6), (.6, 90, .8))
        g.box(iron, (sd * 9, 20, 22.6), (15, 100, .3), ry=sd * .36)
        g.box(rust, (sd * 11, 20, 8), (3, 80, .2))
        for i in range(40): g.box(dark, (sd * 9.6, -20 + i * 2, 8.6), (.05, .05, 1.2))
        g.box(dark, (sd * 9.6, 20, 9.2), (.06, 80, .06))
    g.box(brick, (0, 62, 13), (34, 1, 26)); g.box(brick, (0, -25, 13), (34, 1, 26))
    # furnaces
    for i, (x, y) in enumerate(((-7, 22), (7, 34), (-6, 48))):
        g.lathe(rust, [(4.5, 0), (4.5, 3), (3.6, 9), (2.2, 13), (1.5, 14), (1.5, 26)], (x, y, 0), 32)
        for z in (3, 6, 9, 12): g.torus(dark, (x, y, z), 4.55 - (z - 3) * .15 - (max(0, z - 9) * .2), .15, 32, 6)
        g.box(melt, (x + (2.5 if x < 0 else -2.5), y - 3.6, 1.6), (2, .6, 1.8), rz=.6 if x < 0 else -.6)
        light('POINT', (x * .6, y - 6, 2), 1500, (1, .4, .1), size=1.5)
        g.beam(rust, (x, y, 12), (x * 1.8, y + 4, 16), 1.6, round_=True, n=12)
    # channel of molten metal and a pouring ladle
    g.box(dark, (1, 38, .1), (2.2, 50, .3)); g.box(melt, (1, 38, .26), (.7, 50, .05))
    g.box(rust, (0, 12, 15.5), (25, 2, 1.5)); g.box(dark, (2, 12, 14.5), (3, 3, 1))
    for sd in (-1, 1): g.cyl(dark, (2 + sd, 12, 11.5), .05, 6, 6)
    T = at(2, 12, 7.5, ry=.9)
    g.lathe(rust, [(1.4, -1.6), (2, 1.6), (1.85, 1.6), (1.3, -1.4)], n=32, M=T); g.cyl(melt, (0, 0, 1.2), 1.8, .05, 32, M=T); g.torus(dark, (0, 0, 0), 1.75, .15, 32, 6, M=T)
    g.beam(hot, (3.6, 12, 6.6), (3.9, 12, .3), .35, .25, True, 10); g.cyl(dark, (3.9, 12, .6), 1.6, 1.2, 24); g.cyl(melt, (3.9, 12, 1.21), 1.4, .02, 24)
    for _ in range(250): g.ball(hot, (3.9 + R.gauss(0, 1.2), 12 + R.gauss(0, 1.2), 1.2 + abs(R.gauss(0, 1.5))), R.uniform(.01, .03), 4)
    # demonstration bench with cut plate
    g.box(dark, (-3, 3, .9), (3, 1.4, .1)); [g.box(dark, (-3 + sx * 1.3, 3 + sy * .5, .45), (.1, .1, .9)) for sx in (-1, 1) for sy in (-1, 1)]
    g.box(steel(), (-3.5, 3, 1.0), (.9, .8, .08), rz=.1); g.box(steel(), (-2.4, 3.05, 1.0), (.9, .8, .08), rz=-.15); g.box(glow('cut', (.5, .8, 1), 10), (-2.95, 3, 1.0), (.02, .8, .09))
    for i in range(8): g.box(rust, (8 + (i % 2) * .1, 2 + i // 4 * 5, .15 + (i % 4) * .3), (3, 4, .25))
    g.build('foundry')
    for x, y in ((-10, 5), (10, 18), (-11, 12), (9, 8)): prop('barrel_03', (x, y, 0), R.uniform(0, 6), h=1.1)
    person((-3.2, 4.3, 0), face(-3.2, 4.3, -3, 0), 'gesture', build='max', muscle='max', cloth='male_casualsuit05', cloth_col=(.25, .18, .12), hair_col=(.08, .06, .05), scale=1.08)
    crowd(5, (-6.5, -5.2, 1, 5), face=(-3, 3), cols=((.2, .18, .15), (.3, .28, .25), (.12, .12, .14)), poses=('stand', 'clasp'), seed=2, protos=4)
    light('POINT', (3.9, 11, 3), 3000, (1, .45, .12), size=1)
    for y in (10, 25, 40): light('AREA', (1, y, 1), 500, (1, .4, .1), (1, y, 10), 1, 12)
    world((.5, .6, .8), .6)
    light('SUN', (-20, 10, 30), 4, (.65, .78, 1), (0, 20, 0), 2)
    light('SPOT', (-3, 1, 12), 3000, (1, .9, .8), (-3, 3, 0), .3, 30)
    camera((5.5, -6, 2.6), (-1.5, 16, 5.5), 22)
    return (4, 70), 1.0

def reactor():
    """Six-storey Imperial generators on Siwenna."""
    g = Geo()
    conc = tex('conc', 'concrete_panels', 6, tint=(.6, .62, .65)); floor = tex('fl', 'concrete_floor_worn_001', 6, rough=.2, val=.5)
    casing = mat('cas', (.35, .34, .32), .8, .35, grime=.15, gscale=.5); dark = mat('dk', (.07, .07, .08), .8, .4, grime=.15, gscale=1)
    cu = mat('cu', (.8, .45, .25), 1, .3, grime=.1); core = glow('core', (.25, .6, 1), 5); amber = glow('amb', (1, .6, .2), 8)
    g.box(floor, (0, 40, -.5), (120, 200, 1)); g.box(conc, (0, 40, 50), (120, 200, 1))
    for sd in (-1, 1): g.box(conc, (sd * 40, 40, 25), (1, 200, 50))
    g.box(conc, (0, 130, 25), (100, 1, 50)); g.box(conc, (0, -40, 25), (100, 1, 50))
    for i in range(4):
        for sd in (-1, 1):
            x, y = sd * 18, 15 + i * 30
            g.lathe(dark, [(10, 0), (10, 2), (8, 3)], (x, y, 0), 48)
            g.cyl(core, (x, y, 14), 3.2, 22, 32)
            for k in range(9):
                z = 4.5 + k * 2.4; rr = 7.5 - abs(k - 4) * .35
                g.lathe(casing if k % 2 == 0 else cu, [(4, z - .9), (rr - .5, z - .9), (rr, z - .4), (rr, z + .4), (rr - .5, z + .9), (4, z + .9)], (x, y, z * 0), 48, cap=False)
            for k in range(8):
                a = k / 8 * 2 * pi; g.beam(dark, (x + 9 * math.cos(a), y + 9 * math.sin(a), 2), (x + 6 * math.cos(a), y + 6 * math.sin(a), 27), .9, 1.4)
            g.lathe(casing, [(7, 25), (7, 27), (4, 31), (2, 32), (2, 50)], (x, y, 0), 48)
            g.torus(amber, (x, y, 26), 7.05, .12, 48, 6)
            for k in range(3): g.beam(cu, (x + sd * 6, y - 3 + k * 3, 10 + k * 5), (sd * 40, y - 3 + k * 3, 10 + k * 5), 1.2, round_=True, n=12)
            light('POINT', (x - sd * 9, y, 12), 12000, (.3, .65, 1), size=3)
    # gantry
    g.box(dark, (0, 45, 12), (4, 170, .4))
    for sd in (-1, 1):
        g.box(steel(), (sd * 2, 45, 13.1), (.06, 170, .06))
        for i in range(85): g.box(steel(), (sd * 2, -40 + i * 2, 12.6), (.05, .05, 1.1))
        g.box(amber, (sd * 2.02, 45, 12), (.03, 170, .08))
    for i in range(10): g.box(conc, (0, -30 + i * 16, 47), (80, 2, 5)); g.box(glow('cl', (1, .9, .8), 5), (0, -22 + i * 16, 49.4), (10, 1, .2))
    g.build('reactor')
    person((.6, 6, 12.2), pi, 'stand', build='max', muscle='max', cloth='male_casualsuit05', cloth_col=(.2, .15, .1), hair_col=(.08, .06, .05), scale=1.08)
    person((-.8, 7, 12.2), pi * .8, 'gesture', build='max', hair=None, cloth='male_elegantsuit01', cloth_col=(.5, .45, .35), scale=.95)
    light('AREA', (0, 40, 46), 25000, (1, .9, .8), (0, 40, 0), 20, 100)
    world((0, 0, 0), 0)
    camera((3.5, -6, 15), (-2, 40, 15), 18)
    return (5, 140), 0

def ruins():
    """Onum Barr's refuge among the ruins of Siwenna."""
    g = Geo()
    stone = tex('stone', 'castle_brick_broken_06', 4, tint=(.8, .75, .7)); plaster = tex('plaster', 'damaged_plaster', 3, tint=(.85, .8, .7))
    marble = tex('mar', 'large_sandstone_blocks', 3, tint=(.8, .78, .75), sat=.5)
    # the cottage
    hx, hy = -6, 14
    g.box(plaster, (hx, hy, 2), (8, 6, 4)); g.prism(tex('rf', 'corrugated_iron', 2, tint=(.45, .35, .3)), [(-4.6, 0), (4.6, 0), (0, 2.6)], -3.5, 3.5, M=at(hx, hy, 4, rx=pi / 2))
    warm = glow('win', (1, .6, .25), 8); wd = tex('wd', 'dark_wood', 1.5)
    g.box(wd, (hx + 1, hy - 3.02, 1.1), (1.2, .1, 2.2)); g.box(warm, (hx + 1.25, hy - 3.05, 1.05), (.6, .1, 2.0))
    for dx in (-2.2, 2.9): g.box(warm, (hx + dx, hy - 3.02, 2.2), (1.1, .1, 1.2)); g.box(wd, (hx + dx, hy - 3.08, 2.2), (.08, .06, 1.2)); g.box(wd, (hx + dx, hy - 3.08, 2.2), (1.1, .06, .08)); g.box(stone, (hx + dx, hy - 3.1, 1.55), (1.4, .3, .12))
    g.box(stone, (hx - 2.5, hy + 1, 5.5), (1, 1, 3)); g.box(stone, (hx, hy - 3.6, .1), (9, 1.4, .2))
    light('POINT', (hx + 1.3, hy - 4, 1.5), 150, (1, .6, .3), size=.5); light('POINT', (hx - 2.2, hy - 3.8, 2.2), 60, (1, .6, .3), size=.4)
    # garden fence and beds
    for i in range(14):
        if i in (6, 7): continue
        g.box(wd, (hx - 7 + i, hy - 8, .5), (.1, .1, 1 + R.uniform(-.1, .1)), rx=R.uniform(-.1, .1))
    g.box(wd, (hx - 4.5, hy - 8, .8), (5, .05, .08)); g.box(wd, (hx + 3.5, hy - 8, .8), (5, .05, .08))
    soil = tex('soil', 'coast_sand_rocks_02', 3, tint=(.5, .4, .3))
    for i in range(4): g.box(soil, (hx + 6.5, hy - 6 + i * 1.6, .12), (3, 1, .25))
    # broken colonnade
    r = random.Random(8)
    for i in range(10):
        x, y = 12 + i * 1.0, 22 + i * 8; h = r.choice([3, 5, 8, 14, 14, 11])
        if h == 14: column(g, marble, x, y, 14, 1.0)
        else:
            g.box(marble, (x, y, .4), (2.8, 2.8, .8)); g.cyl(marble, (x, y, h / 2), 1.0, h, 20, r2=.93)
            g.cyl(marble, (x + r.uniform(2, 4), y + r.uniform(-2, 2), .9), .95, r.uniform(2, 5), 16, M=None, axis='x')
    for _ in range(120):
        x, y = r.uniform(-40, 50), r.uniform(5, 90)
        if abs(x - hx) < 9 and abs(y - hy) < 10: continue
        s_ = r.uniform(.3, 2.2); g.box(r.choice((stone, marble)), (x, y, s_ * .2), (s_ * 1.4, s_, s_ * .8), r.uniform(0, 3), r.uniform(-.4, .4), r.uniform(-.4, .4))
    # shattered skyline
    dead = windows('dead', (.22, .2, .19), (1, .6, .3), 2, (8, 8, 9), .01, .2, .8, 0, (.3, .3), (.1, .09, .09))
    for _ in range(90):
        x, y = r.uniform(-1600, 1600), r.uniform(1100, 2600); w = r.uniform(40, 110); h = r.uniform(60, 380); a = r.uniform(0, 1)
        # sheared towers: stacked slabs with a ragged crown
        n = 6
        for k in range(n):
            f = 1 - (k / n) ** 3 * r.uniform(.2, .7)
            g.box(dead, (x + (1 - f) * w * .3, y, (k + .5) * h / n - 10), (w * f, w * (.6 + .4 * f), h / n + 1), a)
    g.ball(dead, (-500, 1300, -30), 200, 32, (1, 1, .8), half=True)
    g.box(mat('cube', (.15, .15, .16), .6, .5), (600, 1500, 110), (260, 260, 260)); g.box(glow('pc', (.4, .7, 1), 6), (600, 1369, 180), (200, 2, 5))
    g.build('ruins', bevel=.03)
    ground = tex('gnd', 'aerial_grass_rock', 25, tint=(.9, .8, .65), sat=.7)
    terrain(ground, 400, 120, 3, (0, 100, -.3), 2, 12, False, lambda x, y, z: z * min(1, max(0, (math.hypot(x - hx, y + 100 - hy) - 14) / 30)))
    terrain(tex('far', 'aerial_rocks_02', 400, tint=(.8, .7, .6)), 8000, 100, 500, (0, 2500, -60), 5, 4, True, lambda x, y, z: z * min(1, max(0, (y + 600) / 1500)) - 5)
    big = Geo(); big.box(ground, (0, 1000, -1.5), (8000, 8000, 1)); big.build('g')
    prop('dead_tree_trunk', (4, 6, 0), .8, s=1.5); prop('namaqualand_boulder_02', (-14, 8, -.3), 1, h=2.5); prop('namaqualand_boulder_02', (16, 4, -.3), 2, h=1.8)
    for i in range(12): prop('fern_02', (hx + 5.5 + (i % 3), hy - 6 + (i // 3) * 1.6, .2), r.uniform(0, 6), h=.5)
    person((hx + 2.2, hy - 4.2, .2), face(hx + 2.2, hy - 4.2, 2, 0), 'stand', age='old', build='min', hair='short01', hair_col=(.8, .8, .8), cloth='male_casualsuit01', cloth_col=(.25, .22, .18), robe=cloth('rb', (.2, .17, .14)))
    ship('escort', (45, 95, 2.2), 2.4, 1.4)
    sky('wasteland_clouds_puresky', .3, 75, 3, (1, .55, .3), 7)
    camera((4, -10, 2.4), (-4, 20, 5), 22)
    return (3, 1500), .3

NAMES = ['vault', 'hall', 'tower', 'office', 'study', 'court', 'council', 'palace', 'terminus', 'snow', 'bridge', 'foundry', 'reactor', 'ruins']

def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    out, pct, spp = a[0], int(a[1]), int(a[2])
    for name in a[3:] or NAMES:
        t = time.time(); reset(5)
        depth, exp = globals()[name]()
        setup(int(1920 * pct / 100), int(1080 * pct / 100), spp, exp)
        render(f'{out}/{name}', depth if pct >= 80 else None)
        print(f'RENDERED {name} {time.time() - t:.0f}s', flush=True)
if __name__ == '__main__': main()
