# Bakes each arena: a lit diorama backdrop plus pillar and brick sprites.
# blender -b --python arenas.py -- OUTDIR theme [theme...]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit, bmesh

W, H = 15, 11
K = 0.8                      # vertical foreshortening of the floor
ELEV = math.degrees(math.asin(K))
UP = math.sqrt(1 - K * K)    # screen rise per unit height
PX = int(os.environ.get('PX', 64))
MX, MY = 5, 4                # scenery margin in cells
SAMPLES = int(os.environ.get('SAMPLES', 48))

args = sys.argv[sys.argv.index('--') + 2:]


def P(x, y, z=0):
    """Grid coords (cell centres at integers) to Blender coords."""
    return (x - 7, 5 - y, z)


def M(c, rough=0.5, metal=0.0, coat=0.0, emit=0.0):
    return mat(f'm{c}{rough}{metal}{coat}{emit}', c, rough, metal, coat, emit)


def ground_mat(name, a, b, c, scale=1.5, checker=0.12, bump=0.2, rough=0.8, kind='noise', lines=None, metal=0.0):
    """Floor: noise between a and b, multiplied by a per-cell checker of colour c."""
    m = mat(name, a, rough, metal)
    nt = m.node_tree
    N_, L = nt.nodes, nt.links
    bs = N_['Principled BSDF']
    geo = N_.new('ShaderNodeNewGeometry')
    mp = N_.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (7.5, 5.5, 0)
    L.new(geo.outputs['Position'], mp.inputs[0])
    if kind == 'voronoi':
        tx = N_.new('ShaderNodeTexVoronoi'); tx.feature = 'DISTANCE_TO_EDGE'; out = tx.outputs['Distance']
    elif kind == 'wave':
        tx = N_.new('ShaderNodeTexWave'); tx.inputs['Distortion'].default_value = 5; tx.inputs['Detail'].default_value = 3; out = tx.outputs['Fac']
    else:
        tx = N_.new('ShaderNodeTexNoise'); tx.inputs['Detail'].default_value = 6; out = tx.outputs['Fac']
    tx.inputs['Scale'].default_value = scale
    L.new(mp.outputs[0], tx.inputs['Vector'])
    ramp = N_.new('ShaderNodeValToRGB')
    e0, e1 = ramp.color_ramp.elements
    e0.position, e1.position = (0.0, 0.08) if kind == 'voronoi' else (0.3, 0.7)
    e0.color, e1.color = srgb(a), srgb(b)
    L.new(out, ramp.inputs[0])
    col = ramp.outputs[0]
    if kind == 'voronoi':
        tx2 = N_.new('ShaderNodeTexNoise'); tx2.inputs['Scale'].default_value = 3; tx2.inputs['Detail'].default_value = 6
        L.new(mp.outputs[0], tx2.inputs['Vector'])
        mx = N_.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'OVERLAY'
        mx.inputs[0].default_value = 0.5
        L.new(col, mx.inputs[6]); L.new(tx2.outputs['Color'], mx.inputs[7]); col = mx.outputs[2]
    ch = N_.new('ShaderNodeTexChecker'); ch.inputs['Scale'].default_value = 1
    ch.inputs['Color1'].default_value = (1, 1, 1, 1)
    ch.inputs['Color2'].default_value = srgb(c)
    L.new(mp.outputs[0], ch.inputs['Vector'])
    mx = N_.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
    mx.inputs[0].default_value = checker
    L.new(col, mx.inputs[6]); L.new(ch.outputs['Color'], mx.inputs[7])
    L.new(mx.outputs[2], bs.inputs['Base Color'])
    fine = N_.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 18; fine.inputs['Detail'].default_value = 4
    L.new(mp.outputs[0], fine.inputs['Vector'])
    add = N_.new('ShaderNodeMath'); add.operation = 'ADD'
    L.new(out, add.inputs[0]); L.new(fine.outputs['Fac'], add.inputs[1])
    bp = N_.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
    L.new(add.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], bs.inputs['Normal'])
    return m


def plane(m, w, h, loc=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.object
    o.scale = (w, h, 1); o.location = loc
    o.data.materials.append(m)
    return o


def bricks(prefix, base, mortar, parent, w=0.92, h=0.62, rows=3, jitter=0.02, mats=None, seed=1):
    """A stack of individual bricks."""
    rnd = random.Random(seed)
    mats = mats or [base]
    box(mortar, (0, 0, h / 2 - 0.01), (w - 0.08, w - 0.08, h - 0.06), parent=parent, bevel=0.02)
    bh = h / rows
    for r in range(rows):
        z = bh * (r + 0.5)
        course = ((-0.25, 0.5), (0.25, 0.5)) if r % 2 == 0 else ((-0.375, 0.25), (0, 0.5), (0.375, 0.25))
        for j in (-0.25, 0.25):
            for (c_, ww) in course:
                box(rnd.choice(mats), (c_ * w, j * w + rnd.uniform(-jitter, jitter) * 0.5, z), (ww * w - 0.025, w / 2 - 0.025, bh - 0.025),
                    rot=(0, 0, rnd.uniform(-1.5, 1.5)), parent=parent, bevel=0.04, seg=2)


def crate(parent, wood, frame, w=0.88, h=0.66, metal=None):
    box(wood, (0, 0, h / 2), (w - 0.06, w - 0.06, h - 0.06), parent=parent, bevel=0.02)
    t = 0.11
    e = w / 2 - t / 2
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(frame, (sx * e, sy * e, h / 2), (t, t, h), parent=parent, bevel=0.02, seg=2)
        for z in (t / 2, h - t / 2):
            box(frame, (0, sx * e, z), (w, t, t), parent=parent, bevel=0.02, seg=2)
            box(frame, (sx * e, 0, z), (t, w, t), parent=parent, bevel=0.02, seg=2)
    L = math.hypot(w - 2 * t, h - 2 * t)
    box(frame, (0, -e - 0.01, h / 2), (L, 0.06, 0.09), rot=(0, math.degrees(math.atan2(h - 2 * t, w - 2 * t)), 0), parent=parent, bevel=0.015, seg=2)
    box(frame, (0, 0, h - 0.04), (w * 1.05, 0.1, 0.05), rot=(0, 0, 45), parent=parent, bevel=0.015, seg=2)
    if metal:
        for sx in (-1, 1):
            for sy in (-1, 1):
                box(metal, (sx * e, sy * e, h - t / 2), (t + 0.02, t + 0.02, t + 0.02), parent=parent, bevel=0.02, seg=2)


def border(fn, step=1.0, out=0.0):
    """Call fn(x, y, side, i) around the rim in grid coords."""
    i = 0
    x = -1.0
    while x <= W + 1e-6:
        fn(x, -1 - out, 'n', i); fn(x, H + out, 's', i); i += 1; x += step
    y = -1 + step
    while y < H - 1e-6:
        fn(-1 - out, y, 'w', i); fn(W + out, y, 'e', i); i += 1; y += step


def scatter(n, fn, seed=0, near=1.6, far=6):
    rnd = random.Random(seed)
    pts = []
    tries = 0
    while len(pts) < n and tries < n * 30:
        tries += 1
        x, y = rnd.uniform(-MX - 1, W + MX), rnd.uniform(-MY - 1.5, H + MY + 1)
        d = max(-x, x - (W - 1), -y, y - (H - 1))
        if d < near or d > far: continue
        if y > H and y < H + 2.2: continue
        if any((x - a) ** 2 + (y - b) ** 2 < 1.2 for a, b in pts): continue
        pts.append((x, y))
        fn(x, y, rnd, d)


def tree(x, y, rnd, leaf, bark, sc=1.0, kind='round'):
    r = empty(loc=P(x, y, 0)); r.scale = (sc,) * 3
    r.rotation_euler.z = rnd.uniform(0, 6)
    cyl(bark, (0, 0, 0.5), 0.18, 1.0, r2=0.12, parent=r, seg=10)
    if kind == 'pine':
        for i in range(3):
            cyl(leaf, (0, 0, 1.0 + i * 0.55), 0.8 - i * 0.2, 1.0, r2=0.05, parent=r, seg=12, smooth=False)
    else:
        for i in range(6):
            a = i * 1.3
            ico(leaf, (math.cos(a) * 0.4 * (i > 0), math.sin(a) * 0.4 * (i > 0), 1.4 + (0.4 if i == 0 else rnd.uniform(-.1, .2))),
                0.55 if i else 0.65, parent=r, sub=2, smooth=True, jitter=0.12, seed=i + int(x * 10))
    return r


def rock(m, loc, sc, seed, flat=0.7):
    return ico(m, loc, (sc, sc * 0.9, sc * flat), rot=(0, 0, seed * 40), sub=2, jitter=0.18, seed=seed)


def crystal(m, loc, sc, seed, parent=None, n=4):
    rnd = random.Random(seed)
    r = empty(parent=parent, loc=loc)
    for i in range(n):
        h = sc * rnd.uniform(0.6, 1.3) * (1.3 if i == 0 else 0.8)
        c = empty(parent=r, rot=(rnd.uniform(-30, 30) * (i > 0), rnd.uniform(-30, 30) * (i > 0), rnd.uniform(0, 90)))
        cyl(m, (0, 0, h / 2), sc * 0.2, h, parent=c, seg=6, smooth=False)
        cyl(m, (0, 0, h + sc * 0.15), sc * 0.2, sc * 0.3, r2=0, parent=c, seg=6, smooth=False)
    return r


def setup_lights(sun=(1, 0.95, 0.88), energy=3.5, sky=(0.6, 0.7, 1.0), amb=0.6, rot=(40, 0, -35)):
    s = bpy.context.scene
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*sky, 1); bg.inputs[1].default_value = amb
    light('SUN', energy, rot, sun, angle=6)


# ------------------------------------------------------------------ themes
THEMES = {}
def theme(f):
    THEMES[f.__name__] = f
    return f


@theme
def meadow():
    T = {}
    T['light'] = dict(energy=3.6, amb=0.7)
    stone = noisy('stone', '#8d93a3', '#c3c7cf', 5, 0.6, 0.4)
    stone2 = noisy('stone2', '#6f7586', '#9aa0ad', 7, 0.7, 0.4)
    moss = noisy('moss', '#3f8a2a', '#79b83a', 9, 0.9, 0.5)
    def pillar(r, v):
        box(stone2, (0, 0, 0.08), (0.98, 0.98, 0.16), parent=r, bevel=0.04)
        box(stone, (0, 0, 0.36), (0.84, 0.84, 0.5), parent=r, bevel=0.06)
        box(stone, (0, 0, 0.64), (0.96, 0.96, 0.16), parent=r, bevel=0.05)
        box(stone2, (0, 0, 0.73), (0.6, 0.6, 0.06), parent=r, bevel=0.03)
        if v: ico(moss, (0.25, 0.2, 0.74), (0.25, 0.2, 0.07), parent=r, sub=2, smooth=True, jitter=0.2)
    reds = [noisy(f'r{i}', a, b, 8, 0.7, 0.4) for i, (a, b) in enumerate((('#a8402a', '#d8694a'), ('#b5502e', '#e07a50'), ('#96382a', '#c45a40')))]
    def brick(r, v):
        bricks('b', reds[0], M('#6a4a3a', 0.9), r, mats=reds, seed=v + 3)
    def scene():
        plane(ground_mat('g', '#4a8f34', '#62a83e', '#6a8a60', 0.8, 0.6, 0.35), W, H)
        plane(ground_mat('o', '#3d7f2c', '#5a9a34', '#ffffff', 0.5, 0, 0.4), 60, 60, (0, 0, -0.02))
        hedge = noisy('hedge', '#2c6e2a', '#5aa83a', 10, 0.9, 1.0)
        wallm = noisy('wallm', '#7a6a5a', '#a89880', 6, 0.8, 0.5)
        def rim(x, y, side, i):
            hgt = 0.4 if side == 's' else 0.65
            box(wallm, P(x, y, hgt / 2), (1, 1, hgt), bevel=0.06, seg=2)
            if side == 's': box(stone, P(x, y, hgt + 0.03), (0.98, 0.98, 0.08), bevel=0.03, seg=1)
            else: box(hedge, P(x, y, hgt + 0.12), (1.04, 0.9, 0.36) if side == 'n' else (0.9, 1.04, 0.36), bevel=0.15, seg=3)
        border(rim)
        leaf = noisy('leaf', '#2f7a2e', '#6cb83c', 4, 0.8, 0.6)
        leaf2 = noisy('leaf2', '#3c8a3a', '#9ccc48', 4, 0.8, 0.6)
        bark = noisy('bark', '#5a3a22', '#7a5232', 6, 0.9, 0.5)
        fl = [M(c, 0.5) for c in ('#ff5a6a', '#ffd23a', '#ffffff', '#c07aff')]
        def deco(x, y, rnd, d):
            k = rnd.random()
            if y > H and d < 3.5: k = 0.9
            if k < 0.45 and d > 2.8: tree(x, y, rnd, rnd.choice((leaf, leaf2)), bark, rnd.uniform(0.9, 1.4))
            elif k < 0.65:
                for j in range(3): ico(hedge, P(x + rnd.uniform(-.4, .4), y + rnd.uniform(-.3, .3), 0.25), rnd.uniform(.35, .55), sub=2, smooth=True, jitter=.15, seed=j)
            elif k < 0.75: rock(stone2, P(x, y, 0.1), rnd.uniform(.3, .6), int(x * 7))
            else:
                c = rnd.choice(fl)
                for j in range(9): ball(c, P(x + rnd.uniform(-.6, .6), y + rnd.uniform(-.6, .6), 0.06), 0.07, seg=8)
        scatter(90, deco, 4, 1.9)
    return pillar, brick, scene, T


@theme
def temple():
    T = {'light': dict(sun=(1, 0.88, 0.7), energy=4.0, sky=(0.9, 0.75, 0.6), amb=0.6)}
    sand = noisy('sand', '#d8b078', '#f4dcaa', 5, 0.8, 0.5)
    sand2 = noisy('sand2', '#a87a44', '#c89c60', 6, 0.8, 0.5)
    gold = M('#e8b030', 0.3, 0.8)
    lapis = M('#2a5ab8', 0.35, coat=0.5)
    def pillar(r, v):
        box(sand2, (0, 0, 0.08), (0.96, 0.96, 0.16), parent=r, bevel=0.03)
        o = cyl(sand, (0, 0, 0.45), 0.36, 0.6, parent=r, seg=48)
        for vt in o.data.vertices:
            a = math.atan2(vt.co.y, vt.co.x); k = 1 + 0.05 * math.cos(a * 12)
            vt.co.x *= k; vt.co.y *= k
        cyl(lapis, (0, 0, 0.62), 0.385, 0.08, parent=r)
        cyl(gold, (0, 0, 0.25), 0.385, 0.05, parent=r)
        box(sand, (0, 0, 0.8), (0.92, 0.92, 0.14), parent=r, bevel=0.04)
        if v: cyl(gold, (0, 0, 0.95), 0.3, 0.18, r2=0, rot=(0, 0, 45), parent=r, seg=4, smooth=False)
    clay = [noisy(f'c{i}', a, b, 7, 0.85, 0.5) for i, (a, b) in enumerate((('#9a5a34', '#c07a48'), ('#8a4e30', '#b06a40'), ('#a8683a', '#cc8650')))]
    def brick(r, v):
        if v == 0:
            bricks('b', clay[0], M('#5a3a24', 0.9), r, rows=2, mats=clay, seed=5)
        else:
            box(clay[1], (0, 0, 0.12), (0.9, 0.9, 0.24), parent=r, bevel=0.04)
            pot = noisy('pot', '#b85a2a', '#d8804a', 6, 0.5, 0.2)
            for (x, y, sc) in ((-0.18, 0.12, 1), (0.2, 0.15, 0.85), (0.02, -0.22, 0.9)):
                lathe(pot, [(0, 0), (0.12, 0), (0.2, 0.15), (0.19, 0.28), (0.09, 0.38), (0.12, 0.45), (0.08, 0.45), (0, 0.4)], (x, y, 0.24), parent=r, s=sc)
                torus(lapis, (x, y, 0.24 + 0.22 * sc), 0.2 * sc, 0.015, parent=r)
    def scene():
        plane(ground_mat('g', '#8a6a50', '#b89878', '#907868', 1.0, 0.6, 0.3, kind='voronoi'), W, H)
        plane(ground_mat('o', '#c89858', '#d8ac6c', '#ffffff', 1.2, 0, 0.12, kind='wave'), 60, 60, (0, 0, -0.05))
        def rim(x, y, side, i):
            hgt = 0.4 if side == 's' else 0.75
            box(sand if i % 2 else sand2, P(x, y, hgt / 2), (0.98, 0.98, hgt), bevel=0.05, seg=2)
            if side == 'n': box(lapis, P(x, y + 0.5, 0.5), (0.7, 0.04, 0.12), bevel=0.01, seg=1)
            if i % 4 == 0 and side != 's':
                cyl(gold, P(x, y, hgt + 0.12), 0.35, 0.25, r2=0, rot=(0, 0, 45), seg=4, smooth=False)
        border(rim)
        bark = noisy('bark', '#6a4a2a', '#8a6a40', 8, 0.9, 0.6, kind='wave')
        palm = noisy('palm', '#3a7a2a', '#7aa83a', 5, 0.7, 0.3)
        def deco(x, y, rnd, d):
            k = rnd.random()
            if y > H and d < 3.5: k = 0.95
            if k < 0.3:
                r = empty(loc=P(x, y, 0))
                tube(bark, [(0, 0, 0), (0.1, 0, 1), (0.3, 0, 2)], 0.13, parent=r)
                for j in range(7):
                    f = empty(parent=r, loc=(0.3, 0, 2), rot=(0, 20, j * 51))
                    ball(palm, (0.6, 0, 0), (0.7, 0.18, 0.04), parent=f, seg=12)
            elif k < 0.42 and d > 4.2 and y < 4:
                cyl(sand, P(x, y, 1.2), 2.0, 2.4, r2=0, rot=(0, 0, 45), seg=4, smooth=False)
            elif k < 0.6:
                cyl(sand2, P(x, y, 0.9), 0.3, 1.8, r2=0.2, rot=(0, 0, 45), seg=4, smooth=False)
                cyl(gold, P(x, y, 1.95), 0.2, 0.3, r2=0, rot=(0, 0, 45), seg=4, smooth=False)
            elif k < 0.8: box(sand2, P(x, y, 0.15), (0.8, 0.5, 0.4), rot=(rnd.uniform(-10, 10), 0, rnd.uniform(0, 90)), bevel=0.05)
            else: rock(sand2, P(x, y, 0.05), rnd.uniform(.2, .5), int(y * 9))
        scatter(60, deco, 8, 2.0)
    return pillar, brick, scene, T


@theme
def foundry():
    T = {'light': dict(sun=(1, 0.85, 0.7), energy=3.2, sky=(0.6, 0.65, 0.8), amb=0.7)}
    steel = noisy('steel', '#6a7a90', '#a0b0c4', 6, 0.4, 0.2, metal=0.5)
    dark = noisy('dark', '#2c3444', '#46526a', 6, 0.5, 0.2, metal=0.4)
    haz = M('#f0b020', 0.4)
    def pillar(r, v):
        box(dark, (0, 0, 0.35), (0.94, 0.94, 0.7), parent=r, bevel=0.06)
        box(steel, (0, 0, 0.72), (0.8, 0.8, 0.1), parent=r, bevel=0.03)
        for sx in (-1, 1):
            for sy in (-1, 1): cyl(steel, (sx * .3, sy * .3, 0.78), 0.05, 0.05, parent=r, seg=8)
        for i in range(4):
            box(haz if i % 2 == 0 else M('#202020'), (-0.33 + i * 0.22, -0.47, 0.2), (0.2, 0.03, 0.14), parent=r, bevel=0.005, seg=1)
        if v: cyl(M('#ff5020', emit=3), (0, 0, 0.8), 0.12, 0.08, parent=r, bevel=0.03)
        else: cyl(dark, (0, 0, 0.8), 0.18, 0.08, parent=r, bevel=0.02)
    wood = noisy('wood', '#9a6a3a', '#c08a50', 3, 0.7, 0.3, kind='wave', stretch=(1, 4, 4))
    frame = noisy('frame', '#6a4424', '#8a5a30', 6, 0.7, 0.3)
    def brick(r, v):
        if v == 0: crate(r, wood, frame, metal=steel)
        else:
            rust = noisy('rust', '#a03a20', '#d0602a', 6, 0.5, 0.3, metal=0.3)
            box(frame, (0, 0, 0.05), (0.92, 0.92, 0.1), parent=r, bevel=0.02)
            for (x, y) in ((-0.22, 0.2), (0.22, 0.2), (0, -0.2)):
                cyl(rust, (x, y, 0.4), 0.22, 0.6, parent=r, bevel=0.03)
                for z in (0.25, 0.55): torus(dark, (x, y, z), 0.22, 0.02, parent=r)
                cyl(haz, (x, y, 0.705), 0.12, 0.01, parent=r)
    def scene():
        plane(ground_mat('g', '#7a7068', '#948a80', '#a09890', 1.2, 0.6, 0.25, rough=0.7), W, H)
        plane(ground_mat('o', '#2a2a2e', '#3a3836', '#ffffff', 0.7, 0, 0.4), 60, 60, (0, 0, -0.3))
        def rim(x, y, side, i):
            hgt = 0.4 if side == 's' else 0.7
            box(dark, P(x, y, hgt / 2 - 0.15), (1, 1, hgt + 0.3), bevel=0.04, seg=2)
            box(M('#c89020', 0.5) if i % 2 else M('#252525'), P(x, y, hgt + 0.02), (0.96, 0.22, 0.05) if side in 'ns' else (0.22, 0.96, 0.05), bevel=0.01, seg=1)
        border(rim)
        pipe = noisy('pipe', '#7a4a30', '#a0603a', 4, 0.5, 0.3, metal=0.5)
        lava = noisy('lava', '#c02800', '#ff8a10', 2.5, 0.5, 0)
        nt = lava.node_tree; bsdf = nt.nodes['Principled BSDF']
        nt.links.new(bsdf.inputs['Base Color'].links[0].from_socket, bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 0.8
        for sx in (-1, 1):
            for j, off in enumerate((2.3, 2.9)):
                cyl(pipe if j else steel, (sx * (7 + off), 0, 0.3 + j * 0.3), 0.22 - j * 0.06, 40, rot=(90, 0, 0))
            for y in range(-8, 9, 3): torus(dark, (sx * 9.3, y, 0.3), 0.24, 0.06, rot=(90, 0, 0))
            plane(lava, 1.2, 40, (sx * 11.3, 0, -0.25))
            for x_ in range(-10, 11, 4): box(dark, (sx * 11.3, x_, -0.1), (1.8, 0.5, 0.3), bevel=0.04, seg=1)
            light('POINT', 800, loc=(sx * 11, 0, 1.5), color=(1, 0.45, 0.1))
        cyl(pipe, (0, 7.6, 0.4), 0.3, 40, rot=(0, 90, 0))
        for x in range(-12, 13, 4):
            cyl(dark, (x, 9, 1), 1.0, 2.6, bevel=0.05)
            cyl(lava, (x, 9, 2.31), 0.7, 0.02)
            box(steel, (x + 2, 8.6, 0.5), (1.2, 1.2, 1.6), bevel=0.05)
        for x in range(-12, 13, 3): box(dark, (x, -8, 0), (2.5, 1.5, 0.8), bevel=0.05)
    return pillar, brick, scene, T


@theme
def mine():
    T = {'light': dict(sun=(0.75, 0.8, 1.0), energy=2.6, sky=(0.5, 0.45, 0.8), amb=0.8)}
    rockm = noisy('rock', '#4a4458', '#7a7290', 4, 0.8, 0.8)
    rock2 = noisy('rock2', '#3a3446', '#5a5470', 5, 0.8, 0.8)
    cy_ = M('#30b8e8', 0.15, coat=1, emit=0.45)
    mg = M('#b050e0', 0.15, coat=1, emit=0.45)
    def pillar(r, v):
        box(rock2, (0, 0, 0.25), (0.94, 0.94, 0.5), parent=r, bevel=0.12)
        ico(rockm, (0, 0, 0.45), (0.5, 0.5, 0.35), parent=r, sub=2, jitter=0.12, seed=v)
        crystal(cy_ if v else mg, (0.05, 0, 0.62), 0.42, v + 2, parent=r)
    wood = noisy('wood', '#8a5a30', '#b07a44', 3, 0.7, 0.3, kind='wave', stretch=(1, 4, 4))
    frame = noisy('frame', '#5a3a20', '#7a5030', 6, 0.7, 0.3)
    dirt = [noisy(f'd{i}', a, b, 6, 0.9, 0.8) for i, (a, b) in enumerate((('#7a5a40', '#a07a58'), ('#6a4c38', '#8a6a50')))]
    def brick(r, v):
        if v == 0: crate(r, wood, frame)
        else:
            bricks('d', dirt[0], M('#3a2a20', 1), r, rows=2, mats=dirt, seed=9)
            for i in range(4): ico(M('#ffc030', 0.3, 0.8, emit=0.3), (-0.3 + i * 0.2, -0.46 + (i % 2) * 0.4, 0.3 + (i % 2) * 0.33), 0.07, parent=r, sub=1)
    def scene():
        plane(ground_mat('g', '#6a6070', '#8a7c88', '#a090b0', 1.3, 0.6, 0.4), W, H)
        plane(ground_mat('o', '#2a2430', '#3a3240', '#ffffff', 0.6, 0, 0.6), 60, 60, (0, 0, -0.05))
        def rim(x, y, side, i):
            hgt = 0.35 if side == 's' else 0.6
            box(rock2, P(x, y, hgt / 2), (1.02, 1.02, hgt), bevel=0.15, seg=2)
            if i % 3 == 0:
                box(frame, P(x, y, hgt + 0.1), (0.25, 0.25, 0.3 + (0.5 if side == 'n' else 0)), bevel=0.03, seg=1)
        border(rim)
        box(wood, P(7, -1, 1.25), (17.5, 0.3, 0.25), bevel=0.03)
        for x in (1, 7, 13):
            ball(M('#ffb040', emit=8), P(x, -0.8, 1.0), 0.12)
            light('POINT', 150, loc=P(x, 0, 1.5), color=(1, 0.7, 0.35))
        def deco(x, y, rnd, d):
            k = rnd.random()
            low = y > H and d < 3.5
            if k < 0.2:
                c = rnd.choice((cy_, mg))
                crystal(c, P(x, y, 0), rnd.uniform(0.5, 1.2) * (0.5 if low else 1), int(x * 13 + y), n=5)
                if rnd.random() < 0.35: light('POINT', 120, loc=P(x, y, 1.2), color=(0.3, 0.8, 1) if c == cy_ else (0.9, 0.4, 1))
            else: rock(rnd.choice((rockm, rock2)), P(x, y, 0.2), rnd.uniform(0.5, 1.3) * (0.5 if low else 1), int(x * 5 + y * 3), 0.9)
        scatter(80, deco, 3, 1.9)
    return pillar, brick, scene, T


@theme
def jungle():
    T = {'light': dict(sun=(1, 0.95, 0.8), energy=3.6, sky=(0.6, 0.85, 0.75), amb=0.7)}
    st = noisy('st', '#8a8a90', '#b8b4b0', 5, 0.8, 0.6)
    moss = noisy('moss', '#2a6a2a', '#5a9a30', 8, 0.9, 0.8)
    def pillar(r, v):
        box(st, (0, 0, 0.4), (0.86, 0.86, 0.8), parent=r, bevel=0.1)
        dk = M('#2a3028', 0.9)
        for sx in (-1, 1):
            box(dk, (sx * 0.18, -0.43, 0.5), (0.18, 0.04, 0.12), parent=r, bevel=0.02)
        box(st, (0, -0.45, 0.62), (0.7, 0.1, 0.1), parent=r, bevel=0.03)
        box(st, (0, -0.46, 0.42), (0.12, 0.12, 0.2), parent=r, bevel=0.03)
        box(dk, (0, -0.43, 0.2), (0.44, 0.04, 0.12), parent=r, bevel=0.02)
        for i in range(3): box(M('#d8d0b0'), (-0.13 + i * 0.13, -0.45, 0.22), (0.08, 0.03, 0.07), parent=r, bevel=0.01, seg=1)
        ico(moss, (0.1 * v - 0.05, 0.05, 0.8), (0.48, 0.46, 0.12), parent=r, sub=2, smooth=True, jitter=0.15, seed=v)
    bam = noisy('bam', '#b89a48', '#d8c070', 4, 0.5, 0.2)
    node = M('#7a6a2a', 0.6)
    def brick(r, v):
        if v == 0:
            for i in range(4):
                for j in range(4):
                    h = 0.6 + ((i * 7 + j * 3) % 4) * 0.04
                    x, y = -0.33 + i * 0.22, -0.33 + j * 0.22
                    cyl(bam, (x, y, h / 2), 0.105, h, parent=r, seg=12)
                    cyl(node, (x, y, h * 0.5), 0.115, 0.03, parent=r, seg=12)
                    cyl(M('#5a4a20'), (x, y, h + 0.001), 0.07, 0.005, parent=r, seg=10)
            box(M('#8a3a20', 0.8), (0, 0, 0.3), (0.92, 0.92, 0.06), parent=r, bevel=0.02)
        else:
            terra = [noisy('t1', '#b0603a', '#d08050', 6, 0.8, 0.5), noisy('t2', '#a0553a', '#c07048', 6, 0.8, 0.5)]
            bricks('t', terra[0], M('#4a3020', 1), r, rows=2, mats=terra, seed=4)
            ico(moss, (-0.2, 0.15, 0.63), (0.25, 0.2, 0.06), parent=r, sub=2, smooth=True, jitter=0.2)
    def scene():
        plane(ground_mat('g', '#4e6a3a', '#6e7e48', '#90a080', 1.1, 0.6, 0.4, kind='voronoi'), W, H)
        plane(ground_mat('o', '#1f4a24', '#2f6a2a', '#ffffff', 0.6, 0, 0.6), 60, 60, (0, 0, -0.05))
        log = noisy('log', '#5a3a22', '#7a5434', 5, 0.9, 0.8)
        for y, z in ((-1, 0.35), (H, 0.2)):
            cyl(log, P(7, y, z), 0.45 if y < 0 else 0.35, 17, rot=(0, 90, 0), seg=16)
        for x in (-1, W):
            cyl(log, P(x, 5, 0.3), 0.42, 13, rot=(90, 0, 0), seg=16)
        def rim(x, y, side, i):
            if i % 3 == 0: ico(moss, P(x, y, 0.72 if side != 's' else 0.52), (0.5, 0.4, 0.12), sub=2, smooth=True, jitter=0.2, seed=i)
        border(rim)
        l1 = noisy('l1', '#1f6a2a', '#4aa040', 4, 0.6, 0.4)
        l2 = noisy('l2', '#2a7a4a', '#7ac040', 4, 0.6, 0.4)
        fl = [M('#ff4a5a', 0.4), M('#ffa020', 0.4), M('#ff70c0', 0.4)]
        def deco(x, y, rnd, d):
            k = rnd.random()
            low = y > H and d < 3.5
            if k < 0.35 and not low and d > 3.0: tree(x, y, rnd, rnd.choice((l1, l2)), log, rnd.uniform(1.1, 1.6))
            else:
                r = empty(loc=P(x, y, 0.1))
                lm = rnd.choice((l1, l2))
                for j in range(7):
                    f = empty(parent=r, rot=(0, -25, j * 51 + rnd.uniform(0, 30)))
                    ball(lm, (0.45, 0, 0), (0.5, 0.2, 0.04), parent=f, seg=10)
                if k > 0.7: ball(rnd.choice(fl), (0, 0, 0.3), 0.14, parent=r, seg=10)
        scatter(110, deco, 5, 1.8)
    return pillar, brick, scene, T


@theme
def rink():
    T = {'light': dict(sun=(0.95, 0.97, 1.0), energy=2.8, sky=(0.6, 0.75, 1.0), amb=0.7)}
    ice = noisy('ice', '#5aa8e8', '#a8dcff', 3, 0.12, 0.15)
    ice.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 1
    deep = noisy('deep', '#2a5aa8', '#4a80c8', 4, 0.25, 0.2)
    snow = noisy('snow', '#e4eef8', '#ffffff', 8, 0.8, 0.3)
    def pillar(r, v):
        box(deep, (0, 0, 0.36), (0.92, 0.92, 0.72), parent=r, bevel=0.1)
        box(ice, (0, 0, 0.4), (0.96, 0.7, 0.4), parent=r, bevel=0.08)
        box(snow, (0, 0, 0.75), (0.9, 0.9, 0.14), parent=r, bevel=0.07)
        if v: crystal(ice, (0.1, 0.1, 0.78), 0.35, 3, parent=r, n=3)
    def brick(r, v):
        if v == 0:
            # wrapped present
            wrapm = noisy('wrap', '#c8283a', '#e8485a', 6, 0.4, 0.1)
            rib = M('#ffd040', 0.3, 0.5)
            box(wrapm, (0, 0, 0.28), (0.84, 0.84, 0.56), parent=r, bevel=0.04)
            box(wrapm, (0, 0, 0.52), (0.9, 0.9, 0.14), parent=r, bevel=0.03)
            box(rib, (0, 0, 0.3), (0.16, 0.92, 0.61), parent=r, bevel=0.01)
            box(rib, (0, 0, 0.3), (0.92, 0.16, 0.615), parent=r, bevel=0.01)
            for sx in (-1, 1): torus(rib, (sx * 0.12, 0, 0.68), 0.1, 0.04, rot=(90, sx * 20, 0), parent=r)
        else:
            box(noisy('sled', '#8a5a34', '#b07a48', 4, 0.7, 0.3), (0, 0, 0.12), (0.9, 0.9, 0.24), parent=r, bevel=0.06)
            ball(snow, (0, 0, 0.42), 0.3, parent=r)
            ball(snow, (0, 0, 0.78), 0.21, parent=r)
            torus(M('#e83a3a'), (0, 0, 0.62), 0.17, 0.05, parent=r)
            for sx in (-1, 1): ball(M('#111111'), (sx * 0.07, -0.18, 0.83), 0.03, parent=r, seg=8)
            cyl(M('#ff8020'), (0, -0.26, 0.77), 0.035, 0.16, r2=0, rot=(90, 0, 0), parent=r, seg=8)
    def scene():
        plane(ground_mat('g', '#7aa4c8', '#94b8d6', '#a0b4d0', 0.7, 0.5, 0.05, rough=0.2), W, H)
        plane(ground_mat('o', '#b8c8dc', '#d4e0ee', '#ffffff', 0.5, 0, 0.3), 60, 60, (0, 0, -0.05))
        red, blue = M('#c04a5a', 0.4), M('#4a6ab8', 0.4)
        lr, lb = M('#b088a0', 0.3), M('#7890c0', 0.3)
        torus(lr, (0, 0, 0), 2.2, 0.05, s=(1, 1, 0.05))
        box(lr, (0, 0, 0), (0.1, H, 0.005), bevel=0)
        for x in (-4, 4): box(lb, (x, 0, 0), (0.14, H, 0.005), bevel=0)
        def rim(x, y, side, i):
            hgt = 0.4 if side == 's' else 0.7
            box(M('#e0e8f0', 0.4), P(x, y, hgt / 2), (1, 1, hgt), bevel=0.05, seg=2)
            box(red if (i // 2) % 2 else blue, P(x, y, hgt + 0.03), (1, 0.4, 0.08) if side in 'ns' else (0.4, 1, 0.08), bevel=0.03, seg=1)
        border(rim)
        pine = noisy('pine', '#1f5a4a', '#3a7a5a', 5, 0.8, 0.4)
        bark = M('#5a3a2a', 0.9)
        def deco(x, y, rnd, d):
            low = y > H and d < 3.5
            if rnd.random() < 0.6 and not low:
                sc = rnd.uniform(0.9, 1.5)
                t = tree(x, y, rnd, pine, bark, sc, 'pine')
                for i in range(3): cyl(snow, (0, 0, 1.25 + i * 0.55), 0.45 - i * 0.12, 0.55, r2=0.03, parent=t, seg=12, smooth=False)
            else: ball(snow, P(x, y, 0), (rnd.uniform(.6, 1.2), rnd.uniform(.5, 1), 0.35))
        scatter(80, deco, 6, 2.0)
    return pillar, brick, scene, T


@theme
def manor():
    T = {'light': dict(sun=(0.8, 0.8, 1.0), energy=3.0, sky=(0.6, 0.5, 0.85), amb=1.0)}
    grave = noisy('grave', '#6a6878', '#9a98a8', 5, 0.8, 0.5)
    grave2 = noisy('grave2', '#4a4858', '#6a6878', 5, 0.8, 0.5)
    def pillar(r, v):
        box(grave2, (0, 0, 0.1), (0.94, 0.94, 0.2), parent=r, bevel=0.04)
        if v == 0:
            box(grave, (0, 0, 0.45), (0.74, 0.5, 0.6), parent=r, bevel=0.06)
            cyl(grave, (0, 0, 0.72), 0.37, 0.5, rot=(90, 0, 0), parent=r, bevel=0.05)
            box(grave2, (0, -0.26, 0.6), (0.08, 0.04, 0.4), parent=r, bevel=0.01)
            box(grave2, (0, -0.26, 0.66), (0.28, 0.04, 0.08), parent=r, bevel=0.01)
        else:
            box(grave, (0, 0, 0.45), (0.6, 0.6, 0.6), parent=r, bevel=0.05)
            box(grave2, (0, 0, 0.78), (0.8, 0.8, 0.12), parent=r, bevel=0.03)
            ball(M('#80ffb0', emit=1.5), (0, 0, 0.98), 0.14, parent=r)
    wood = noisy('wood', '#8a4a2a', '#b06a3a', 3, 0.6, 0.3, kind='wave', stretch=(1, 4, 4))
    frame = noisy('frame', '#5a2e1c', '#7a4428', 6, 0.6, 0.3)
    def brick(r, v):
        if v == 0: crate(r, wood, frame, metal=M('#b08a40', 0.4, 0.8))
        else:
            pk = noisy('pk', '#d8601a', '#f08a2a', 5, 0.45, 0.2)
            box(frame, (0, 0, 0.1), (0.9, 0.9, 0.2), parent=r, bevel=0.03)
            o = ball(pk, (0, 0, 0.48), (0.42, 0.42, 0.32), parent=r, seg=48)
            for vt in o.data.vertices:
                a = math.atan2(vt.co.y, vt.co.x); k = 1 + 0.06 * math.cos(a * 10); vt.co.x *= k; vt.co.y *= k
            cyl(M('#4a6a2a'), (0, 0, 0.84), 0.05, 0.14, parent=r, seg=8)
            g = M('#ffd040', emit=2)
            for sx in (-1, 1): cyl(g, (sx * 0.15, -0.4, 0.56), 0.08, 0.06, r2=0.0, rot=(0, 0, 0), parent=r, seg=3, s=(1, 0.6, 1.6), smooth=False)
            box(g, (0, -0.41, 0.4), (0.3, 0.06, 0.07), parent=r, bevel=0.02)
    def scene():
        plane(ground_mat('g', '#3e4a48', '#56645e', '#a0a0b8', 1.0, 0.7, 0.3, kind='voronoi'), W, H)
        plane(ground_mat('o', '#1e2a2a', '#2e3a34', '#ffffff', 0.6, 0, 0.5), 60, 60, (0, 0, -0.05))
        iron = M('#2a2834', 0.4, 0.7)
        def rim(x, y, side, i):
            hgt = 0.3 if side == 's' else 0.45
            box(grave2, P(x, y, hgt / 2), (1, 1, hgt), bevel=0.05, seg=2)
            if side != 's':
                for o in (-0.25, 0.25):
                    px, py = (x + o, y) if side == 'n' else (x, y + o)
                    cyl(iron, P(px, py, hgt + 0.3), 0.03, 0.6, seg=6)
                    cyl(iron, P(px, py, hgt + 0.65), 0.06, 0.14, r2=0, seg=6)
            if i % 4 == 1:
                box(grave, P(x, y, hgt / 2 + 0.2), (0.6, 0.6, hgt + 0.4), bevel=0.05, seg=2)
                ball(M('#ffb050', emit=6), P(x, y, hgt + 0.55), 0.13, seg=12)
        border(rim)
        for (x, y) in ((-1, -1), (W, -1), (-1, H), (W, H), (7, -1)):
            light('POINT', 200, loc=P(x, y, 1.6), color=(1, 0.65, 0.35))
        dead = noisy('dead', '#2a2028', '#4a3a40', 5, 0.9, 0.5)
        def deco(x, y, rnd, d):
            k = rnd.random(); low = y > H and d < 3.5
            if k < 0.3 and not low:
                r = empty(loc=P(x, y, 0))
                tube(dead, [(0, 0, 0), (0.1, 0, 1), (-0.1, 0, 2.2)], 0.2, parent=r, taper=[1.3, 0.8, 0.3])
                for j in range(4):
                    a = j * 1.7 + rnd.random()
                    tube(dead, [(0, 0, 1.2 + j * 0.2), (math.cos(a) * .5, math.sin(a) * .5, 1.7 + j * .2), (math.cos(a) * .9, math.sin(a) * .9, 2.3 + j * .1)], 0.08, parent=r, taper=[1, .7, .2])
            elif k < 0.75:
                r = empty(loc=P(x, y, 0), rot=(rnd.uniform(-10, 10), rnd.uniform(-10, 10), rnd.uniform(-20, 20)))
                box(grave, (0, 0, 0.35), (0.6, 0.2, 0.7), parent=r, bevel=0.04, seg=2)
                cyl(grave, (0, 0, 0.7), 0.3, 0.2, rot=(90, 0, 0), parent=r, seg=16)
            else: ico(M('#2a3a30', 0.9), P(x, y, 0.2), 0.45, sub=2, smooth=True, jitter=0.2)
        scatter(70, deco, 11, 2.0)
    return pillar, brick, scene, T


@theme
def reactor():
    T = {'light': dict(sun=(0.85, 0.95, 1.0), energy=3.0, sky=(0.5, 0.7, 0.8), amb=0.8)}
    hull = noisy('hull', '#4a5468', '#6a7690', 6, 0.35, 0.15, metal=0.5)
    trim = M('#c8d0d8', 0.3, 0.6)
    glow = M('#40ff90', emit=1.5)
    def pillar(r, v):
        box(hull, (0, 0, 0.12), (0.96, 0.96, 0.24), parent=r, bevel=0.05)
        cyl(hull, (0, 0, 0.45), 0.4, 0.5, parent=r, seg=8, bevel=0.03, smooth=False)
        cyl(glow if v else M('#40c0ff', emit=1.5), (0, 0, 0.45), 0.41, 0.08, parent=r, seg=8, smooth=False)
        cyl(trim, (0, 0, 0.74), 0.44, 0.1, parent=r, seg=8, bevel=0.02, smooth=False)
        cyl(hull, (0, 0, 0.82), 0.25, 0.1, parent=r, seg=16, bevel=0.03)
    yel = noisy('yel', '#b87a18', '#d89a28', 6, 0.45, 0.2)
    def brick(r, v):
        if v == 0: crate(r, yel, M('#3a3a40', 0.5, 0.4), metal=trim)
        else:
            box(hull, (0, 0, 0.06), (0.92, 0.92, 0.12), parent=r, bevel=0.03)
            for (x, y) in ((-0.22, -0.22), (0.22, -0.22), (-0.22, 0.22), (0.22, 0.22)):
                cyl(yel, (x, y, 0.38), 0.2, 0.54, parent=r, bevel=0.03, seg=20)
                cyl(M('#202020'), (x, y, 0.38), 0.205, 0.1, parent=r, seg=20)
                cyl(glow, (x, y, 0.655), 0.1, 0.01, parent=r, seg=12)
    def scene():
        plane(ground_mat('g', '#34403f', '#46544f', '#8090a0', 1.5, 0.7, 0.2, rough=0.6), W, H)
        plane(ground_mat('o', '#1a2026', '#262e36', '#ffffff', 0.8, 0, 0.3), 60, 60, (0, 0, -0.4))
        def rim(x, y, side, i):
            hgt = 0.4 if side == 's' else 0.7
            box(hull, P(x, y, hgt / 2 - 0.2), (1, 1, hgt + 0.4), bevel=0.05, seg=2)
            box(M('#6a7684', 0.4, 0.5), P(x, y, hgt + 0.02), (0.8, 0.8, 0.06), bevel=0.02, seg=1)
            if i % 2 == 0: box(glow, P(x, y, hgt + 0.06), (0.5, 0.12, 0.03) if side in 'ns' else (0.12, 0.5, 0.03), bevel=0)
        border(rim)
        def deco(x, y, rnd, d):
            low = y > H and d < 3.5
            k = rnd.random()
            if k < 0.4 and not low:
                h = rnd.uniform(1.2, 2.4)
                cyl(hull, P(x, y, 0), 0.6, 0.8, seg=16)
                cyl(M('#30d080', 0.2, emit=0.8), P(x, y, h / 2 + 0.3), 0.4, h, seg=16)
                cyl(trim, P(x, y, h + 0.35), 0.55, 0.2, seg=16)
                if rnd.random() < 0.4: light('POINT', 150, loc=P(x, y + 0.8, 1.5), color=(0.3, 1, 0.6))
            elif k < 0.7: box(hull, P(x, y, 0.1), (1.1, 1.1, rnd.uniform(0.6, 1.4) * (0.6 if low else 1)), bevel=0.06, seg=2)
            else: cyl(trim, P(x, y, -0.1), 0.15, 3, rot=(0, 90, rnd.choice((0, 90))), seg=10)
        scatter(60, deco, 12, 2.2)
    return pillar, brick, scene, T


@theme
def common():
    iron = noisy('iron', '#3a3a44', '#5c5c6a', 6, 0.4, 0.3, metal=0.5)
    def pillar(r, v):
        box(iron, (0, 0, 0.4), (0.98, 0.98, 0.8), parent=r, bevel=0.07)
        box(M('#d83a2a', 0.4), (0, 0, 0.81), (0.7, 0.7, 0.04), parent=r, bevel=0.01)
        for a in (45, -45): box(iron, (0, 0, 0.84), (0.8, 0.14, 0.05), rot=(0, 0, a), parent=r, bevel=0.01)
        for i in range(3): box(M('#f0b020', 0.4), (-0.3 + i * 0.3, -0.495, 0.4), (0.14, 0.02, 0.5), rot=(0, 25, 0), parent=r, bevel=0)
    return pillar, None, None, {'light': dict(energy=3.4, amb=0.8)}


# ------------------------------------------------------------------ bake
def bake(name):
    s = reset(SAMPLES, 64, 64)
    pillar, brick, scene, T = THEMES[name]()
    setup_lights(**T['light'])
    only = os.environ.get('ONLY', '')
    if only != 'bg':
        # Sprite frame in screen cells, with the cell centre at (cxo, cyo).
        fw, fh = 2.0, 2.25
        cxo, cyo = 0.75, 1.6   # where the cell centre lands in the frame (screen cells)
        s.render.resolution_x, s.render.resolution_y = int(fw * PX * 1.5), int(fh * PX * 1.5)
        # target such that origin projects to (cxo, cyo)
        dx = fw / 2 - cxo
        dy = cyo - fh / 2      # screen-up offset of frame centre
        cam = camera(ELEV, max(fw, fh), (dx, dy / K, 0))
        catcher = plane(M('#808080'), 8, 8)
        catcher.is_shadow_catcher = True
        for kind, fn in (('pillar', pillar), ('brick', brick)):
            if not fn: continue
            for v in ((0, 1) if scene else (0,)):
                r = empty()
                fn(r, v)
                render(f'{name}_{kind}{v}')
                clear(keep=(catcher,))
        clear()
        bpy.data.objects.remove(cam)
    if only != 'tiles' and scene:
        scene()
        fw, fh = W + 2 * MX, (H + 2 * MY) * K
        s.render.resolution_x, s.render.resolution_y = int(fw * PX), int(fh * PX)
        s.render.film_transparent = False
        camera(ELEV, fw, (0, 0, 0))
        render(f'{name}_bg')


for n in (args or THEMES):
    bake(n)
