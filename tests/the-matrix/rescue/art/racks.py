"""The Construct armoury: racking, the guns packed into it, and pictures of whole bays for the distance.
Layout comes from acts/rescue/armoury.js. Writes assets/rescue/racks.glb and tex/racks_c.webp."""
import sys, os, math, random, json, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit

lay = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"""
import * as A from '{os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/acts/rescue/armoury.js'))}';
console.log(JSON.stringify({{bay: A.BAY, guns: A.GUNS, kinds: [...Array(A.KINDS).keys()].map(k => ({{fill: A.fill(k, k * 10), shelf: A.hasShelf(k), board: A.hasBoard(k)}}))}}));
"""]))
BAY = lay['bay']
b = B('racks', micro=0.004, least=0.025)

# One material for every gun keeps each kind to a single draw.
STEEL = P('#34373a', 'gloss'); STEEL2 = P('#4a4e52', 'gloss'); POLY = P('#232425', 'gloss'); WOOD = P('#7a4420', 'gloss'); WOOD2 = P('#55301a', 'gloss')
OLIVE = P('#3a4030', 'gloss'); TAN = P('#6e6248', 'gloss'); BRASS = P('#a8843a', 'gloss'); RED = P('#7a1c14', 'gloss')
FRAME = P('#8a8e90', 'satin'); FRAME2 = P('#5c6062', 'satin'); RUB = P('#202222', 'satin')


# Guns are drawn side-on in XY, muzzle toward +X and top toward +Y, then stood on their butts.
def sl(pts, d, m=STEEL, bev=0.004):
    if b.lo: b.slab(pts, d, m)
    else: b.extrude(pts, d, m, bev, 0, (), 1)


def bx(x0, y0, x1, y1, d=0.04, m=STEEL):
    b.mm(x0, y0, -d / 2, x1, y1, d / 2, m)


def tb(x0, x1, y, r, m=STEEL, r2=None, n=8):
    if b.lo: return bx(x0, y - r, x1, y + r, r * 2, m)
    b.rod((x0, y, 0), (x1, y, 0), r, m, n, True, r2)


def guard(pts, r):
    b.tube(bend([(x, y, 0) for x, y in pts], r, 2), 0.004, STEEL, 4)


def grip(x, y, m=POLY, l=0.11):
    sl([(x - 0.022, y), (x + 0.024, y), (x + 0.012, y - 0.04), (x - 0.012, y - l), (x - 0.058, y - l + 0.012), (x - 0.03, y - 0.03)], 0.03, m, 0.006)
    if not b.lo:
        guard([(x + 0.02, y - 0.032), (x + 0.085, y - 0.032), (x + 0.09, y)], 0.01)
        bx(x + 0.035, y - 0.022, x + 0.042, y, 0.006)


def mag(x, y, w, l, curve, m=STEEL2, d=0.026):
    n = 2 if b.lo else 5
    f = [(x + w + curve * (i / n) ** 2, y - l * i / n) for i in range(n + 1)]
    r = [(x + curve * (i / n) ** 2, y - l * i / n - 0.01 * i / n) for i in range(n, -1, -1)]
    sl(f + r, d, m, 0.003)
    if not b.lo:
        e = f[-1]; q = r[0]; sl([(q[0] - 0.004, q[1] + 0.01), (e[0] + 0.004, e[1] + 0.01), (e[0] + 0.004, e[1] - 0.004), (q[0] - 0.004, q[1] - 0.004)], d + 0.006, m, 0.002)


def scope(x0, x1, y):
    tb(x0, x1, y, 0.016); tb(x1 - 0.02, x1 + 0.08, y, 0.017, STEEL, 0.028); tb(x0 - 0.07, x0, y, 0.022, STEEL, 0.018)
    for x in (x0 + 0.05, x1 - 0.07): bx(x, y - 0.05, x + 0.02, y, 0.024)
    if not b.lo: b.cyl((x0 + x1) / 2, y, 0, 0.012, 0.035, STEEL2, 8)


def m16():
    sl([(-0.14, -0.035), (0.1, -0.035), (0.12, 0.0), (0.12, 0.04), (-0.14, 0.04), (-0.15, 0.0)], 0.04)
    tb(0.12, 0.42, 0.012, 0.03, POLY, 0.024, 12); tb(0.42, 0.6, 0.012, 0.01); tb(0.57, 0.62, 0.012, 0.013, STEEL2)
    sl([(0.42, 0.02), (0.47, 0.02), (0.455, 0.1), (0.44, 0.1)], 0.016)
    sl([(-0.14, 0.035), (-0.4, 0.03), (-0.4, -0.1), (-0.36, -0.1), (-0.14, -0.02)], 0.042, POLY, 0.008)
    bx(-0.41, -0.1, -0.395, 0.03, 0.044, STEEL)
    grip(-0.08, -0.035); mag(0.02, -0.035, 0.065, 0.17, 0.035)
    if b.lo: bx(-0.12, 0.04, 0.1, 0.09, 0.02)
    else:
        sl([(-0.13, 0.04), (-0.1, 0.04), (-0.08, 0.075), (0.07, 0.075), (0.09, 0.04), (0.11, 0.04), (0.08, 0.095), (-0.11, 0.095)], 0.02, STEEL, 0.003)
        for i in range(4): tb(0.16 + i * 0.065, 0.168 + i * 0.065, 0.012, 0.031 - i * 0.0014, STEEL, n=8)


def ak():
    sl([(-0.13, -0.03), (0.13, -0.03), (0.13, 0.03), (0.1, 0.045), (-0.11, 0.045), (-0.13, 0.025)], 0.036, STEEL2)
    sl([(0.13, -0.025), (0.3, -0.018), (0.3, 0.025), (0.13, 0.03)], 0.046, WOOD, 0.008)
    tb(0.16, 0.3, 0.04, 0.016, WOOD); tb(0.3, 0.4, 0.04, 0.01); tb(0.3, 0.56, 0.008, 0.01)
    sl([(0.5, 0.01), (0.54, 0.01), (0.53, 0.07), (0.515, 0.07)], 0.014)
    sl([(-0.13, 0.02), (-0.2, 0.0), (-0.37, -0.02), (-0.37, -0.14), (-0.2, -0.06), (-0.13, -0.03)], 0.04, WOOD, 0.008)
    grip(-0.08, -0.03, WOOD2); mag(0.02, -0.03, 0.065, 0.2, 0.1, STEEL2, 0.028)


def g3():
    sl([(-0.16, -0.03), (0.12, -0.03), (0.14, 0.0), (0.36, 0.01), (0.36, 0.045), (-0.16, 0.045)], 0.042)
    sl([(0.14, -0.03), (0.38, -0.015), (0.38, 0.02), (0.14, 0.02)], 0.052, OLIVE, 0.008)
    tb(0.36, 0.6, 0.005, 0.011); tb(0.56, 0.62, 0.005, 0.014, STEEL2)
    if not b.lo: b.tube(arc((0.5, 0.05, 0), 0.014, 0, 2 * PI, 8, 'yz')[:-1], 0.003, STEEL, 4, closed=True); bx(0.495, 0.01, 0.505, 0.04, 0.01)
    sl([(-0.16, 0.04), (-0.42, 0.02), (-0.42, -0.11), (-0.16, -0.03)], 0.044, OLIVE, 0.008)
    grip(-0.1, -0.03); mag(0.03, -0.03, 0.075, 0.14, 0.015)


def shotgun():
    sl([(-0.12, -0.035), (0.1, -0.035), (0.1, 0.04), (-0.08, 0.04), (-0.12, 0.02)], 0.042, STEEL2)
    tb(0.1, 0.6, 0.022, 0.013); tb(0.1, 0.52, -0.01, 0.013)
    tb(0.22, 0.4, -0.012, 0.026, WOOD, n=12)
    if not b.lo:
        for i in range(5): tb(0.25 + i * 0.03, 0.258 + i * 0.03, -0.012, 0.0275, WOOD2, n=12)
        bx(0.5, -0.02, 0.52, 0.03, 0.03)
        guard([(-0.1, -0.035), (-0.09, -0.07), (-0.02, -0.07), (-0.01, -0.035)], 0.01)
        for i in range(4): b.cyl(-0.06 + i * 0.026, -0.03, 0.03, 0.011, 0.055, RED, 8)
    sl([(-0.12, 0.02), (-0.2, 0.0), (-0.42, -0.02), (-0.42, -0.15), (-0.2, -0.06), (-0.12, -0.035)], 0.042, WOOD, 0.01)


def sniper():
    sl([(-0.45, 0.03), (-0.2, 0.02), (-0.14, 0.0), (0.4, 0.0), (0.42, 0.03), (0.4, -0.03), (0.1, -0.04), (-0.08, -0.04), (-0.13, -0.12), (-0.17, -0.11), (-0.16, -0.05), (-0.45, -0.12)], 0.048, TAN, 0.008)
    tb(-0.14, 0.12, 0.02, 0.018); tb(0.12, 0.66, 0.02, 0.014, STEEL, 0.011)
    scope(-0.08, 0.14, 0.085); bx(0.0, -0.09, 0.09, -0.04, 0.03)
    if not b.lo:
        b.rod((-0.1, 0.02, 0.02), (-0.11, -0.01, 0.06), 0.005, STEEL2, 6); b.ball(-0.11, -0.01, 0.062, 0.011, STEEL, 8)
        for s in (-1, 1): b.rod((0.36, -0.04, s * 0.015), (0.56, -0.05, s * 0.02), 0.006, STEEL, 6)


def lmg():
    sl([(-0.18, -0.05), (0.2, -0.05), (0.2, 0.06), (-0.16, 0.065), (-0.18, 0.04)], 0.07)
    bx(-0.1, 0.06, 0.14, 0.085, 0.075, STEEL2)
    tb(0.2, 0.42, 0.0, 0.032, POLY); tb(0.42, 0.64, 0.01, 0.014); tb(0.2, 0.5, -0.03, 0.012)
    sl([(-0.18, 0.04), (-0.42, 0.03), (-0.42, -0.11), (-0.3, -0.08), (-0.18, -0.04)], 0.05, POLY, 0.008)
    grip(-0.12, -0.05); bx(0.0, -0.19, 0.15, -0.05, 0.1, OLIVE)
    if not b.lo:
        for i in range(5): b.rod((0.05, 0.05 - i * 0.022, 0.045 + i * 0.004), (0.11, 0.05 - i * 0.022, 0.045 + i * 0.004), 0.007, BRASS, 6)
        bx(0.22, 0.06, 0.34, 0.08, 0.02, POLY); bx(0.24, 0.03, 0.26, 0.06, 0.015)


def mp5():
    tb(-0.14, 0.26, 0.025, 0.02); bx(-0.12, -0.03, 0.1, 0.02, 0.04, POLY)
    sl([(0.12, -0.03), (0.26, -0.015), (0.26, 0.02), (0.12, 0.02)], 0.05, POLY, 0.008)
    tb(0.26, 0.33, 0.012, 0.011)
    if not b.lo: b.tube(arc((0.27, 0.06, 0), 0.014, 0, 2 * PI, 8, 'yz')[:-1], 0.003, STEEL, 4, closed=True)
    bx(0.265, 0.03, 0.275, 0.06, 0.012); bx(-0.12, 0.04, -0.09, 0.065, 0.03)
    sl([(-0.14, 0.04), (-0.36, 0.02), (-0.36, -0.1), (-0.14, -0.02)], 0.04, POLY, 0.008)
    grip(-0.07, -0.03); mag(0.05, -0.03, 0.04, 0.18, 0.05, STEEL, 0.024)


def uzi():
    bx(-0.12, -0.02, 0.13, 0.045, 0.045); bx(-0.1, 0.045, 0.11, 0.055, 0.035, STEEL2)
    tb(0.13, 0.2, 0.01, 0.012); tb(0.13, 0.15, 0.01, 0.02, STEEL2)
    bx(-0.03, -0.13, 0.025, -0.02, 0.034, POLY); bx(-0.02, -0.27, 0.016, -0.13, 0.024, STEEL2)
    bx(0.05, -0.04, 0.12, -0.02, 0.048, POLY)
    if not b.lo:
        guard([(0.025, -0.06), (0.08, -0.06), (0.085, -0.04)], 0.008)
        for x in (-0.1, 0.1): bx(x, 0.05, x + 0.02, 0.08, 0.03)


def pistol():
    sl([(-0.06, 0.0), (0.14, 0.0), (0.14, 0.03), (0.13, 0.036), (-0.055, 0.036)], 0.026, STEEL2, 0.003)
    bx(-0.05, -0.014, 0.12, 0.0, 0.024)
    sl([(-0.05, 0.0), (0.005, 0.0), (-0.02, -0.11), (-0.072, -0.105), (-0.055, -0.03)], 0.03, POLY, 0.005)
    if not b.lo: guard([(0.0, -0.04), (0.05, -0.04), (0.055, -0.012)], 0.01)


BUILD = dict(m16=m16, ak=ak, g3=g3, shotgun=shotgun, sniper=sniper, lmg=lmg, mp5=mp5, uzi=uzi, pistol=pistol)


def bounds(name):
    V = [v for m, g in b.parts[name].values() for v in g.v]
    return [min(v[i] for v in V) for i in range(3)], [max(v[i] for v in V) for i in range(3)]


def stand(name):
    """Turn a side-on gun upright: +X -> +Y, -Y (magazine) -> +Z, butt on the origin, scaled to its listed length."""
    lo, hi = bounds(b.cur); k = lay['guns'][name][0] / (hi[0] - lo[0]) if name != 'pistol' else 1.0
    oy = lo[0] if name != 'pistol' else 0.03
    f = lambda v: (v[2], v[0], -v[1])
    for m, g in b.parts[b.cur].values():
        g.v = [(v[2] * k, (v[0] - oy) * k, -v[1] * k) for v in g.v]
        g.n = [f(n) for n in g.n]


for name, fn in BUILD.items():
    def make(lo, fn=fn, name=name): fn(); stand(name)
    b.tiers(name, make, solo=1, aod=0.08)


# ------------------------------------------------------------------ racking
W, H, D = BAY['w'], BAY['h'], BAY['d']


def frame(lo):
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.025)
        for sz in (-1, 1):
            z = sz * (D / 2 - 0.02)
            b.blk(x, 0, z, 0.045, H, 0.035, FRAME, skip='y')
            if not lo:
                for i in range(11): b.quad((x - 0.006, 0.2 + i * 0.19, z + 0.0185), (x + 0.006, 0.2 + i * 0.19, z + 0.0185), (x + 0.006, 0.23 + i * 0.19, z + 0.0185), (x - 0.006, 0.23 + i * 0.19, z + 0.0185), RUB)
            b.blk(x, 0, z, 0.07, 0.1, 0.06, FRAME2)
        for y in (0.3, 1.1, 1.9): b.box(x, y, 0, 0.02, 0.03, D - 0.04, FRAME2)
        if not lo:
            for y in (0.3, 1.1): b.beam((x, y, -D / 2 + 0.03), (x, y + 0.8, D / 2 - 0.03), 0.015, 0.02, FRAME2)
    y = BAY['low']
    # butt trough
    b.box(0, y - 0.015, 0, W - 0.06, 0.03, 0.42, FRAME2)
    for sz in (-1, 1): b.box(0, y - 0.01, sz * (D / 2 - 0.02), W - 0.06, 0.06, 0.03, FRAME)
    # rails that carry the guns, front and back
    for yy, z in ((0.75, -0.06), (0.8, -0.22), (1.2, -0.2), (1.45, 0.06), (1.5, -0.14), (2.05, 0.1), (2.1, -0.1)):
        if lo: b.box(0, yy, z, W - 0.06, 0.035, 0.035, FRAME, skip='xX')
        else: b.rod((-W / 2 + 0.03, yy, z), (W / 2 - 0.03, yy, z), 0.018, FRAME, 8, False)
    if not lo:
        for i in range(16):
            x = -0.79 + i * 0.105
            b.box(x, 0.75, 0.0, 0.012, 0.02, 0.1, FRAME2, skip='z'); b.box(x, 2.05, 0.16, 0.012, 0.02, 0.1, FRAME2, skip='z')
    for sz in (-1, 1): b.box(0, H - 0.03, sz * (D / 2 - 0.02), W - 0.06, 0.05, 0.03, FRAME)


b.tiers('frame', frame, solo=1, aod=0.3)
b.part('shelf', solo=1, noao=1); b.box(0, 0.845, 0.02, W - 0.06, 0.03, 0.4, FRAME); b.box(0, 1.3, 0.0, W - 0.06, 0.03, 0.03, FRAME)
b.part('board', solo=1, noao=1)
b.box(0, 1.68, 0.05, W - 0.1, 0.96, 0.02, P('#9a9e9e', 'satin'))


b.finish(ao=dict(dist=0.2, rays=12, k=0.65))

# ------------------------------------------------------------------ pictures of whole bays for the far end of the aisle
sc = bpy.context.scene
src = {o.name: o for o in sc.objects}
for o in src.values(): o.hide_render = True
for m in bpy.data.materials:
    nt = m.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.35 if 'gloss' in m.name else 0.5
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 2.2
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 2.5; sun.rotation_euler = (0.6, 0.3, 0.4)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
PX = 512; sc.render.resolution_x = PX; sc.render.resolution_y = PX
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.4; cam.location = mxb.G(0, 1.2, 5); cam.rotation_euler = (PI / 2, 0, 0)
G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def put(name, M):
    o = bpy.data.objects.new('i', src.get(name + '_hi', src.get(name)).data); sc.collection.objects.link(o)
    o.matrix_world = G2B @ M @ G2B.inverted(); return o


tiles = []
for k, K in enumerate(lay['kinds']):
    objs = [put('frame', Matrix.Identity(4))]
    if K['shelf']: objs.append(put('shelf', Matrix.Identity(4)))
    if K['board']: objs.append(put('board', Matrix.Identity(4)))
    for it in K['fill']:
        s = it.get('s', 1)
        M = Matrix.Translation((it['x'], it['y'], it['z'])) @ Matrix.Rotation(it.get('tilt', 0), 4, 'X') @ Matrix.Rotation(it.get('roll', 0), 4, 'Z') @ Matrix.Rotation(it['yaw'], 4, 'Y') @ Matrix.Scale(s, 4)
        objs.append(put(it['gun'], M))
    sc.render.filepath = f'{TMP}/rack{k}.png'; bpy.ops.render.render(write_still=True); tiles.append(sc.render.filepath)
    for o in objs: bpy.data.objects.remove(o)
out = os.path.join(OUT, 'tex/racks_c.webp')
subprocess.run(['python3', '-c', f"""
from PIL import Image, ImageFilter
A = Image.new('RGBA', ({PX * 2}, {PX * 2}))
for i, t in enumerate({tiles!r}): A.paste(Image.open(t), ((i % 2) * {PX}, (i // 2) * {PX}))
# bleed colour under the clear texels so that mipmaps keep no dark fringe
rgb = A.convert('RGB'); bg = Image.new('RGB', A.size, (70, 70, 70)); bg.paste(rgb, mask=A.split()[3].point(lambda v: 255 if v > 100 else 0))
bg.putalpha(A.split()[3]); bg.save({out!r}, quality=85, method=6)
"""], check=True)
print('== racks atlas', os.path.getsize(out) // 1024, 'KiB')
subprocess.run(['python3', os.path.join(HERE, 'rush.py')], check=True)
