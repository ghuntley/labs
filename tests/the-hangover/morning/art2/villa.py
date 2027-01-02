"""Furniture of the villa.  blender -b --python villa.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from soft import *

reset()
P = Pack('villa', size=2048, ao=0.4)
C = cells('morning/arch/cells-villa.js'); ART = 'morning/art/villa.webp'

linen = mat('linen', '#b8b2a8', 0.92, tex='rough_linen', tile=0.35, var=0.5, bump=0.5, wrinkle=0.012, mottle=0.05)
linen2 = mat('linen2', '#8f8a83', 0.92, tex='Fabric062', tile=0.4, var=0.5, bump=0.5, wrinkle=0.01)
rust = mat('rust', '#b4521c', 0.85, tex='velour_velvet', tile=0.3, var=0.6, wrinkle=0.01, mottle=0.12)
ochre = mat('ochre', '#b88a3a', 0.9, tex='Fabric062', tile=0.3, var=0.7, wrinkle=0.01)
taupe = mat('taupe', '#6e6258', 0.9, tex='curly_teddy_natural', tile=0.4, var=0.6, bump=0.8, wrinkle=0.012)
slate = mat('slate', '#4c5a6c', 0.88, tex='velour_velvet', tile=0.3, var=0.6, wrinkle=0.01, mottle=0.1)
white = mat('white', '#dcd8d0', 0.9, tex='cotton_jersey', tile=0.4, var=0.3, bump=0.3, wrinkle=0.015, wscale=5, two=True)
throw = mat('throw', '#6e6258', 0.9, tex='curly_teddy_natural', tile=0.4, var=0.6, bump=0.8, wrinkle=0.012, two=True)
runner = mat('runner', '#8a4a2a', 0.85, tex='velour_velvet', tile=0.3, var=0.6, wrinkle=0.01, mottle=0.12, two=True)
cream = mat('cream', '#c4b8a6', 0.8, tex='leather_white', tile=0.4, var=0.4, wrinkle=0.006)
leather = mat('leather', '#1c1a1a', 0.42, tex='leather_white', tile=0.4, var=0.8, bump=0.5, wrinkle=0.006, rvar=0.1)
cognac = mat('cognac', '#7a4424', 0.45, tex='leather_white', tile=0.4, var=0.8, bump=0.5, wrinkle=0.006)
wood = mat('wood', '#33221a', 0.38, tex='Wood051', tile=1.2, var=1.2, bump=0.2, wear=0.4, wear_col='#6a4a34', rvar=0.08)
woodv = mat('woodv', '#33221a', 0.38, tex='Wood051', tile=1.2, var=1.2, bump=0.2, rot=(0, PI / 2, 0), wear=0.4, wear_col='#6a4a34')
stone = mat('stone', '#b8ad9e', 0.3, tex='Travertine009', tile=1.0, var=1.5, bump=0.2)
dmarble = mat('dmarble', '#ffffff', 0.18, tex='Marble006', tile=1.2, keep=True, bump=0.05)
chrome, brass, shade, glass = slot('metal', '#c0c0c0'), slot('brass', '#b89050'), slot('shade', '#ffe0b0'), slot('glass', '#8899aa')
lacq = slot('lacquer', '#101010')

# ---------------------------------------------------------------- seating
def pillows(m, w, which=(0, 1, 2, 3), mats=(rust, ochre, taupe, rust)):
    e = w / 2 - 0.5
    spots = [(-e, 0.68, -0.06, 0.35, -0.3, 0.08), (-e + 0.42, 0.66, -0.1, 0.1, -0.25, -0.05), (e - 0.42, 0.66, -0.1, -0.1, -0.25, 0.05), (e, 0.68, -0.06, -0.35, -0.3, -0.08)]
    for i in which:
        x, y, z, ry, rx, rz = spots[i]; s = 0.5 if i in (0, 3) else 0.44
        pillow(m, mats[i], s, s, 0.17, x, y, z, ry=ry, rx=rx, rz=rz)

if (m := P.piece('vsofa', density=0.8)):
    sofa(m, linen, 3.3, 1.05, 3, base=wood, seed=1); pillows(m, 3.3)
if (m := P.piece('vsofa_mess', density=0.8)):
    sofa(m, linen, 3.3, 1.05, 3, base=wood, seed=2, mess=1); pillows(m, 3.3, (0,))
    pillow(m, ochre, 0.46, 0.46, 0.16, 0.5, 0.53, 0.15, flat=True, ry=0.6, squash=0.3)
    # a throw dragged over the arm
    cols = [block(3.3, 0.46, 1.05), block(0.22, 0.62, 1.05, 1.54), block(3.3, 0.8, 0.3, 0, 0, -0.37)]
    m.add(soft_drape('throw1', 1.2, 1.6, (1.4, 1.0, 0.15), cols, ry=0.5, seed=3, tris=1600), throw, angle=90)
if (m := P.piece('vsofa_torn', density=0.8)):
    sofa(m, linen, 3.3, 1.05, 3, base=wood, seed=3, mess=2)
    pillow(m, rust, 0.5, 0.5, 0.17, 1.1, 0.62, 0.0, ry=-0.6, rx=-0.7, rz=0.3)
    cols = [block(3.3, 0.46, 1.05), block(0.22, 0.62, 1.05, -1.54), block(3.3, 0.8, 0.3, 0, 0, -0.37)]
    cols.append(block(0.9, 0.2, 0.5, -0.85, 0.46, 0.12, b=0.06, ry=0.5))
    m.add(soft_drape('duvet_sofa3', 1.5, 1.7, (-0.9, 1.05, 0.45), cols, gather=0.85, amp=0.07, seed=4, ry=0.3, tris=1600, bend=1.2), white, angle=90)

if (m := P.piece('vcushion')): cushion(m, linen, 0.94, 0.18, 0.84, 0, 0, 0, seed=9, wr=0.012, sag=0.02)
for i, mt in enumerate((rust, ochre, slate)):
    if (m := P.piece(f'vpillow{i}', density=1.2)): pillow(m, mt, 0.48, 0.48, 0.16, 0, 0.075, 0, flat=True, squash=0.25 * i)

def club(m, body, acc):
    """Curved lounge chair."""
    m.lathe(wood, [(0, 0.0), (0.3, 0.0), (0.3, 0.06), (0, 0.06)], seg=24)
    rings = []
    for i in range(25):
        a = -2.2 + 4.4 * i / 24; e = abs(a) / 2.2
        top = 0.95 - 0.42 * sstep(0.25, 0.95, e); R = 0.4 + 0.03 * (1 - e)
        ca, sa = math.sin(a), -math.cos(a)
        prof = [(R - 0.02, 0.08), (R + 0.05, 0.2), (R + 0.08 + 0.06 * (1 - e), top - 0.1), (R + 0.05 + 0.06 * (1 - e), top), (R - 0.02 + 0.05 * (1 - e), top - 0.01), (R - 0.07, top - 0.15), (R - 0.1, 0.4), (R - 0.1, 0.1)]
        rings.append([(ca * r, y, sa * r) for r, y in [(p.x, p.y) for p in spline(prof, 14, True)]])
    m.loft(body, rings, angle=85)
    m.lathe(body, [(0, 0.06), (0.36, 0.06), (0.4, 0.12), (0.4, 0.3), (0, 0.3)], seg=28)
    m.lathe(body, [(0, 0.3), (0.33, 0.3), (0.36, 0.34), (0.36, 0.42), (0.32, 0.47), (0.15, 0.485), (0, 0.485)], 0, 0, 0.05, seg=28)
    pillow(m, acc, 0.44, 0.26, 0.13, 0, 0.62, -0.2, kind='lumbar', rx=-0.25)

if (m := P.piece('vclub')): club(m, cream, slate)
if (m := P.piece('vclub2')): club(m, cognac, taupe)

if (m := P.piece('vottoman')):
    def tuft(q, n, u):
        if n.y > 0.5:
            gx, gz = (u.x * 2) % 1 - .5, (u.z * 2) % 1 - .5; q = q.copy(); q.y -= 0.03 * math.exp(-(gx * gx + gz * gz) * 30) * n.y
        return q
    m.box(wood, 0.86, 0.1, 0.86, b=0.01); cushion(m, leather, 0.95, 0.34, 0.95, 0, 0.09, 0, r=0.07, n=(16, 5, 16), dent=tuft, crown=0.01)

# ---------------------------------------------------------------- tables and casework
if (m := P.piece('vctable')):
    # a thick stone top on a bronze frame over a lower shelf
    m.box(dmarble, 1.62, 0.06, 1.62, 0, 0.402, 0, b=0.012, seg=3)
    m.box(brass, 1.56, 0.03, 1.56, 0, 0.372, 0, b=0.004, seg=1)
    m.box(wood, 1.5, 0.04, 1.5, 0, 0.1, 0, b=0.008)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(brass, 0.05, 0.38, 0.05, sx * 0.75, 0, sz * 0.75, b=0.006, seg=1)
    m.box(wood, 1.2, 0.1, 1.2, 0, 0, 0, b=0.005)
    for i in range(2): m.box(mat(f'bk{i}', ['#6a2a1a', '#2a3a4a'][i], 0.5), 0.36, 0.05, 0.3, -0.35 + i * 0.02, 0.14 + i * 0.05, 0.3, ry=0.2 * i, b=0.004, seg=1)
if (m := P.piece('vstable')):
    m.lathe(dmarble, [(0, 0), (0.2, 0), (0.2, 0.03), (0.18, 0.04), (0, 0.04)], seg=32)
    for i in range(3):
        a = i * TAU / 3; m.tube(brass, [(math.sin(a) * .12, 0.04, math.cos(a) * .12), (math.sin(a) * .05, 0.3, math.cos(a) * .05), (math.sin(a) * .16, 0.56, math.cos(a) * .16)], 0.012, n=10)
    m.lathe(wood, [(0, 0.555), (0.27, 0.555), (0.29, 0.57), (0.29, 0.59), (0.28, 0.6), (0, 0.6)], seg=40)
if (m := P.piece('vlamp', density=1.2, ground=False)): table_lamp(m, stone, shade, chrome, 0.66, 0.22)
if (m := P.piece('vflamp', density=0.8)):
    m.lathe(dmarble, [(0, 0), (0.17, 0), (0.17, 0.04), (0.15, 0.05), (0, 0.05)], seg=28)
    m.tube(chrome, [(0, 0.05, 0), (0, 1.3, 0), (0, 1.75, 0.15), (0, 1.95, 0.6), (0, 1.85, 1.0)], 0.013, n=24)
    m.lathe(shade, [(0.24, 0), (0.17, 0.26), (0.164, 0.26), (0.234, 0)], 0, 1.58, 1.0, seg=32)
if (m := P.piece('vconsole')):
    m.box(wood, 1.8, 0.05, 0.46, 0, 0.8, 0, b=0.008); m.box(wood, 1.7, 0.14, 0.42, 0, 0.66, 0, b=0.006)
    for i in (-1, 0, 1): m.box(woodv, 0.55, 0.11, 0.015, i * 0.565, 0.675, 0.215, b=0.004); m.box(brass, 0.14, 0.012, 0.02, i * 0.565, 0.725, 0.23, b=0.003, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(brass, 0.03, 0.8, 0.03, sx * 0.86, 0, sz * 0.2, b=0.004, seg=1)
        m.box(brass, 0.025, 0.025, 0.4, sx * 0.86, 0.15, 0, b=0.003, seg=1)
    m.box(wood, 1.7, 0.03, 0.38, 0, 0.16, 0, b=0.005)
if (m := P.piece('vnstand')):
    m.box(wood, 0.5, 0.12, 0.38); case(m, wood, 0.6, 0.45, 0.46, y=0.12, cols=1, rows=2, front=woodv, pull=brass, top=dmarble)
if (m := P.piece('vdresser', density=0.8)):
    legs4(m, brass, 1.9, 0.46, 0.16, 0.018, sq=True); case(m, wood, 2.0, 0.68, 0.5, y=0.16, cols=3, rows=2, front=woodv, pull=brass, top=stone)
if (m := P.piece('vcredenza', density=0.7)):
    m.box(wood, 2.5, 0.1, 0.4); case(m, wood, 2.6, 0.72, 0.46, y=0.1, cols=4, rows=1, front=woodv, pull=brass, top=dmarble)

# ---------------------------------------------------------------- bedroom
def bedbase(m):
    m.box(wood, 1.9, 0.1, 2.1, 0, 0, 0.03); m.soft(taupe, 2.14, 0.26, 2.3, 0, 0.08, 0.03, r=0.04, n=(12, 3, 12), crown=0.005)
if (m := P.piece('vbed', density=0.6)):
    bedbase(m); m.soft(white, 2.0, 0.26, 2.18, 0, 0.32, 0.03, r=0.06, n=(10, 3, 10))
    cols = [block(2.14, 0.34, 2.3, 0, 0, 0.03), block(2.0, 0.58, 2.18, 0, 0, 0.03, b=0.06)]
    m.add(modify(decimate(face(cached('duvet3', lambda: relax(cloth(sheet_bm(2.5, 1.95, 0.06, 0, 0.64, 0.4, wave=0.015), cols, frames=40, bend=6, stiff=15, thick=0.02, mass=0.6), 3))), 1400), ('SOLIDIFY', {'thickness': 0.03, 'offset': 0})), white, angle=90)
    m.add(drape('runner3', 2.6, 0.5, (0, 0.72, 0.75), cols, res=0.06, frames=40, wave=0.005, bend=4, stiff=15, thick=0.05, mass=0.6), runner, angle=85)
    for sx in (-1, 1):
        pillow(m, white, 0.85, 0.55, 0.2, sx * 0.48, 0.8, -0.88, kind='bed', rx=-0.35)
        pillow(m, white, 0.8, 0.5, 0.2, sx * 0.46, 0.76, -0.68, kind='bed', rx=-0.5)
    pillow(m, rust, 0.6, 0.3, 0.15, 0, 0.74, -0.52, kind='lumbar', rx=-0.4)
if (m := P.piece('vbed_mess', density=0.6)):
    bedbase(m); m.soft(white, 2.0, 0.26, 2.18, 0, 0.32, 0.03, r=0.06, n=(14, 3, 14), wr=0.012)
    cols = [block(2.14, 0.34, 2.3, 0, 0, 0.03), block(2.0, 0.58, 2.18, 0, 0, 0.03, b=0.06), moved(bm_ico(0.25, 2), 0.3, 0.55, 0.3, s=(1.6, .7, 1.2))]
    def rumpled():
        f = lambda u, v: ((u - .5) * 2.6 * 0.8 + 0.35 + math.sin(v * 8) * .1, 1.0 + math.sin(u * 13) * .13 + math.cos(v * 9) * .1, (.5 - v) * 2.2 * 0.8 + 0.45)
        return relax(cloth(bm_grid(44, 38, f), cols, frames=50, bend=3, stiff=12, thick=0.02), 2)
    m.add(modify(decimate(face(clip(cached('bedmess3', rumpled), -1.4, -1.2, 1.4, 1.45)), 1600), ('SOLIDIFY', {'thickness': 0.025, 'offset': 0})), white, angle=90)
    pillow(m, white, 0.85, 0.55, 0.2, -0.5, 0.8, -0.85, kind='bed', rx=-0.4, ry=0.2)
    pillow(m, white, 0.8, 0.5, 0.18, 0.4, 0.67, -0.6, kind='bed', flat=True, ry=0.7, squash=0.4)
    pillow(m, rust, 0.6, 0.3, 0.15, -0.3, 0.66, -0.3, kind='lumbar', flat=True, ry=-0.5)
if (m := P.piece('vbedframe', density=0.6)):
    slat = mat('slat', '#b08a5c', 0.7, tex='Wood049', tile=0.8)
    for sx in (-1, 1): m.soft(taupe, 0.1, 0.26, 2.3, sx * 1.02, 0.08, 0.03, r=0.03, n=(2, 3, 10))
    for z in (-1.07, 1.13): m.soft(taupe, 2.14, 0.26, 0.1, 0, 0.08, z, r=0.03, n=(10, 3, 2))
    m.box(wood, 1.9, 0.08, 2.1, 0, 0, 0.03)
    for i in range(13):
        z = -0.95 + i * 0.165
        if i in (5, 6): m.box(slat, 1.9, 0.02, 0.08, 0.1 * (i - 5.5), 0.12 + 0.03 * (i - 5), z, ry=0.35 * (i - 5.5) * 2, rz=0.05, b=0)
        else: m.box(slat, 1.94, 0.02, 0.08, 0, 0.25, z, b=0.004, seg=1, ry=0.04 * ((i * 7) % 3 - 1))
if (m := P.piece('vhead', density=0.45, ground=False)):
    m.box(wood, 4.3, 2.9, 0.05, 0, 0.1, 0.025)
    for i in range(6):
        for j in range(4): m.soft(cream, 0.69, 0.69, 0.1, (i - 2.5) * 0.7, 0.5 + j * 0.7, 0.08, r=0.04, n=(5, 5, 2), crown=0.025, c=True)
if (m := P.piece('vbpillow')): pillow(m, white, 0.75, 0.48, 0.17, 0, 0.08, 0, kind='bed', flat=True, squash=0.3)

# ---------------------------------------------------------------- piano
if (m := P.piece('vpiano', density=0.8)):
    out = [(-0.75, 0.72), (0.75, 0.72), (0.75, 0.25)] + [(p.x, p.y) for p in spline([(0.75, 0.25), (0.62, -0.15), (0.3, -0.45), (0.1, -0.8), (-0.05, -1.1), (-0.4, -1.2), (-0.68, -1.05), (-0.75, -0.6)], 28)][1:]
    def inset(pts, k):
        c = Vector((-0.15, -0.1)); return [tuple(Vector(p).lerp(c, k)) for p in pts]
    inner = inset(out, 0.07)
    # rim as a ring
    n = len(out); bm = bmesh.new()
    O0 = [bm.verts.new((x, 0.64, z)) for x, z in out]; O1 = [bm.verts.new((x, 0.98, z)) for x, z in out]
    I1 = [bm.verts.new((x, 0.98, z)) for x, z in inner]; I0 = [bm.verts.new((x, 0.86, z)) for x, z in inner]
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((O0[i], O0[j], O1[j], O1[i])); bm.faces.new((O1[i], O1[j], I1[j], I1[i])); bm.faces.new((I1[i], I1[j], I0[j], I0[i]))
    bm.faces.new(O0); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); m.add(bm, lacq)
    def plate(g, col, vec):
        s = g.sep(vec); st = g.wave(g.coords(1, (0, 0, 0.5)), 60, axis='X')
        holes = g.ramp(g.voronoi(vec, 9), [(0.18, 0.0), (0.24, 1.0)])
        c = g.mix(g.math('MULTIPLY', st, 0.5), '#b08a3a', '#e0d0a0'); c = g.mix(holes, '#3a2410', c)
        return {'col': c, 'metal': g.math('MULTIPLY', holes, 0.8), 'h': st, 'depth': 0.003}
    m.slab(mat('plate', rough=0.35, build=plate), inner, 0.02, 0.86)
    for a, b in [((-0.6, 0.5), (-0.4, -1.0)), ((-0.1, 0.5), (-0.3, -0.95)), ((0.4, 0.5), (-0.1, -0.6)), ((-0.7, 0.1), (0.5, -0.1))]:
        m.tube(brass, [(a[0], 0.9, a[1]), (b[0], 0.9, b[1])], 0.018, seg=6)
    m.push(-0.75, 0.99, 0, rz=0.55); m.slab(lacq, [(x + 0.75, z) for x, z in out], 0.025, 0, b=0.006); m.pop()
    m.tube(lacq, [(0.66, 0.97, 0.3), (0.47, 1.72, 0.3)], 0.012, seg=6)
    m.box(lacq, 1.5, 0.1, 0.34, 0, 0.6, 0.88, b=0.01)
    for s in (-1, 1): m.ext(lacq, [(0, 0), (0.32, 0), (0.32, 0.08), (0.26, 0.12), (0.1, 0.14), (0, 0.26)], 0.12, s * 0.69, 0.7, 0.72, ry=-PI / 2, b=0.008)
    ivory = mat('ivory', '#e8e2d4', 0.25); ebony = mat('ebony', '#111111', 0.3)
    kw = 1.26 / 52
    for i in range(52):
        x = -0.63 + kw * (i + .5); m.box(ivory, kw - 0.0015, 0.025, 0.15, x, 0.7, 0.95, b=0)
        if i < 51 and (i % 7) in (0, 2, 3, 5, 6): m.box(ebony, kw * 0.55, 0.014, 0.095, x + kw / 2, 0.725, 0.925, b=0)
    m.box(lacq, 1.26, 0.2, 0.03, 0, 0.72, 0.86, rx=-0.3, b=0.005)
    m.box(lacq, 0.9, 0.02, 0.08, 0, 0.99, 0.62); m.box(lacq, 0.85, 0.3, 0.018, 0, 1.0, 0.6, rx=-0.3, b=0.006)
    for x, z in ((-0.62, 0.72), (0.62, 0.72), (-0.38, -0.98)):
        m.box(lacq, 0.13, 0.08, 0.13, x, 0.57, z); m.lathe(lacq, [(0.035, 0.08), (0.045, 0.12), (0.04, 0.16), (0.06, 0.5), (0.065, 0.58)], x, 0, z, seg=12)
        m.cyl(brass, 0.04, 0.04, x, 0.05, z, seg=12); m.cyl(brass, 0.03, 0.03, x - 0.015, 0.03, z, rz=-PI / 2, seg=10)
    for s in (-1, 1): m.tube(lacq, [(s * 0.1, 0.62, 0.55), (s * 0.07, 0.12, 0.58)], 0.018)
    m.box(lacq, 0.28, 0.07, 0.1, 0, 0.08, 0.58, b=0.01)
    for i in (-1, 0, 1): m.box(brass, 0.03, 0.012, 0.1, i * 0.08, 0.09, 0.67, b=0.004, seg=1)
if (m := P.piece('vpbench')):
    cushion(m, leather, 0.82, 0.09, 0.36, 0, 0.43, 0, r=0.03); m.box(lacq, 0.8, 0.07, 0.34, 0, 0.37, 0); legs4(m, lacq, 0.8, 0.34, 0.38, 0.018, 0.028)

# ---------------------------------------------------------------- bar
if (m := P.piece('vstool')):
    for s in (-1, 1): m.tube(chrome, [(s * .19, 0.0, .2), (s * .19, 0.72, .18), (s * .19, 0.74, -.16), (s * .19, 1.0, -.22)], 0.013, n=14); m.tube(chrome, [(s * .19, 0, -.2), (s * .19, 0.73, -.16)], 0.013)
    m.tube(chrome, [(-.19, .28, .19), (.19, .28, .19)], 0.011); m.tube(chrome, [(-.19, .28, -.19), (-.19, .28, .19)], 0.01); m.tube(chrome, [(.19, .28, -.19), (.19, .28, .19)], 0.01)
    cushion(m, leather, 0.42, 0.07, 0.4, 0, 0.73, 0.01, r=0.025, pipe=False, n=(6, 3, 6))
    cushion(m, leather, 0.4, 0.05, 0.16, 0, 0.93, -0.2, rx=PI / 2 - 0.2, c=True, r=0.02, pipe=False, n=(6, 3, 4))
if (m := P.piece('vbucket', density=1.3)):
    m.lathe(chrome, [(0, 0), (0.08, 0), (0.085, 0.01), (0.09, 0.08), (0.12, 0.2), (0.135, 0.225), (0.128, 0.228), (0.112, 0.2), (0.08, 0.05), (0, 0.05)], seg=28)
    for s in (-1, 1): m.tube(chrome, [(s * .118, .18, -.03), (s * .15, .17, 0), (s * .118, .18, .03)], 0.006, n=6)
    ice = mat('ice', '#c8d8e0', 0.1)
    R = random.Random(3)
    for i in range(9): a = R.random() * 6; q = R.random() * .08; m.box(ice, .035, .035, .035, math.cos(a) * q, .17, math.sin(a) * q, ry=a, rx=a * 2, b=0.006, seg=1)

G = {'green': mat('g_green', '#12240f', 0.12), 'amber': mat('g_amber', '#6a3208', 0.12), 'clear': mat('g_clear', '#a8b4b8', 0.1, metal=0.3), 'dark': mat('g_dark', '#1a0c0c', 0.12), 'blue': mat('g_blue', '#1c3c78', 0.12)}
foil = mat('foil', '#c8a048', 0.3, metal=1); cap = mat('cap', '#151515', 0.4); alu = mat('alu', '#b8b8bc', 0.3, metal=1)
L = [pic(f'lab{i}', ART, C[f'lab{i}'], 0.6) for i in range(8)]
for i, (k, g, f) in enumerate([('champ', 'green', foil), ('wine', 'dark', cap), ('spirit', 'amber', cap), ('spirit', 'clear', alu), ('beer', 'amber', None), ('wine', 'green', foil), ('spirit', 'blue', cap)]):
    if (m := P.piece(f'vbot{i}', density=2.5, ground=False)): bottle(m, G[g], L[[6, 0, 2, 3, 7, 4, 5][i]], f, k)
for i in range(3):
    if (m := P.piece(f'vcan{i}', density=3, ground=False)): can(m, pic(f'can{i}', ART, C[f'can{i}'], 0.3, metal=0.5), alu, crush=0.45 if i == 2 else 0)
if (m := P.piece('vbotrow', density=1.3, ground=False)):  # a metre of back-bar bottles
    R = random.Random(5); x = -0.55
    while x < 0.55:
        k = R.choice(['wine', 'spirit', 'spirit', 'champ']); g = R.choice(list(G)); s = R.uniform(.9, 1.15)
        bottle(m, G[g], R.choice(L), R.choice([foil, cap, alu]), k, x, 0, R.uniform(-.03, .03), seg=8, ry=R.uniform(-.4, .4), s=s); x += R.uniform(.1, .13)
if (m := P.piece('vglass', ground=False)):
    m.lathe(glass, [(0, 0), (0.04, 0), (0.042, 0.1), (0.039, 0.1), (0.037, 0.012), (0, 0.012)], seg=14)
    m.lathe(G['amber'], [(0, 0.013), (0.036, 0.013), (0.037, 0.05), (0, 0.05)], seg=14)
if (m := P.piece('vflute', ground=False)):
    m.lathe(glass, [(0, 0), (0.035, 0), (0.004, 0.012), (0.004, 0.1), (0.025, 0.14), (0.03, 0.23)], seg=12)

# ---------------------------------------------------------------- decor
if (m := P.piece('vpendant', ground=False, density=0.6)):
    m.cyl(brass, 0.12, 0.03, 0, -0.03, 0)
    for i, (r, y) in enumerate([(0.75, -0.75), (0.52, -0.95), (0.3, -1.12)]):
        m.lathe(brass, [(r, y), (r + .02, y), (r + .02, y + .04), (r, y + .04), (r, y)], seg=48)
        m.lathe(shade, [(r - .005, y - .16), (r - .005, y), (r - .012, y), (r - .012, y - .16)], seg=48, flute=24, famp=0.02)
        for k in range(3): a = k * TAU / 3 + i; m.tube(brass, [(0, 0, 0), (math.sin(a) * r, y + .04, math.cos(a) * r)], 0.003, seg=4)
if (m := P.piece('vbooks', density=1.5)):
    pg = mat('pages', '#d8d0c0', 0.8)
    for i, (w, d, t) in enumerate([(.34, .26, .045), (.3, .23, .035), (.26, .2, .03)]):
        y = sum([.045, .035, .03][:i]); cv = pic(f'mag{i}', ART, C[f'mag{i}'], 0.4)
        m.push(ry=i * 0.15); m.box(pg, w - .01, t - .008, d - .01, 0, y + .004, 0, b=0); m.box(mat(f'cov{i}', ['#3a3a3a', '#181820', '#2a4a6a'][i], .5), w, .004, d, 0, y, 0, b=0); m.box(mat(f'cov{i}', '#000'), w, .004, d, 0, y + t - .004, 0, b=0)
        m.card(cv, d, w, 0, y + t + .001, 0, rx=-PI / 2, rz=PI / 2); m.pop()
if (m := P.piece('vtray', density=1.5)):
    m.box(wood, 0.5, 0.015, 0.34, b=0.004)
    for s in (-1, 1): m.box(wood, 0.5, 0.05, 0.015, 0, 0, s * .165, b=0.003, seg=1); m.box(wood, 0.015, 0.05, 0.34, s * .245, 0, 0, b=0.003, seg=1)
    wax = mat('wax', '#e6dcc8', 0.5)
    for x, z, h in ((-.12, 0, .16), (0, .04, .11), (.12, -.03, .08)): m.cyl(wax, .045, h, x, .015, z, seg=16, b=.005)

for name, src, kw in [('vlion', 'lion_head', dict(tris=4000, scale=1.3, density=1.5)), ('vbust', 'marble_bust_01', dict(tris=3000, scale=1.2)), ('vhorse', 'horse_statue_01', dict(tris=3000, scale=2.2)),
                      ('vvase', 'ceramic_vase_01', dict(tris=700)), ('vvase2', 'ceramic_vase_03', dict(tris=500)), ('vbrass', 'brass_vase_03', dict(tris=800, scale=1.5))]:
    if P.want(name): P.add(Scan(name, src, **kw))

# ---------------------------------------------------------------- bathroom
porc = slot('ceramic', '#f0f0f0')
if (m := P.piece('vtub', ground=True)):
    prof = [(p.x, p.y) for p in spline([(0.3, 0.0), (0.4, 0.08), (0.47, 0.35), (0.5, 0.6), (0.485, 0.625), (0.46, 0.6), (0.42, 0.35), (0.34, 0.14), (0.25, 0.1)], 22)]
    m.lathe(porc, [(0, 0)] + prof + [(0, 0.1)], seg=56, mod=lambda p, a: (p.x * 0.95, p.y + 0.07 * abs(math.cos(a)) ** 4 * sstep(0.2, 0.6, p.y), p.z * 1.95))
if (m := P.piece('vtoilet')):
    m.lathe(porc, [(0, 0.12), (0.1, 0.14), (0.17, 0.28), (0.19, 0.4), (0.17, 0.41), (0.12, 0.3), (0, 0.26)], 0, 0, 0.05, seg=28, sc=(1, 1, 1.35))
    m.box(porc, 0.3, 0.26, 0.3, 0, 0.15, -0.18, b=0.06, seg=3)
    m.lathe(porc, [(0, 0.415), (0.185, 0.415), (0.19, 0.43), (0.17, 0.445), (0, 0.45)], 0, 0, 0.06, seg=28, sc=(1, 1, 1.35))
if (m := P.piece('vbasin')):
    m.lathe(porc, [(0, 0), (0.13, 0), (0.2, 0.06), (0.23, 0.14), (0.222, 0.145), (0.19, 0.07), (0.12, 0.02), (0, 0.02)], seg=32, sc=(1.15, 1, 0.85))
    m.cyl(chrome, 0.02, 0.005, 0, 0.02, 0)
    m.tube(chrome, [(0, 0, -0.25), (0, 0.3, -0.25), (0, 0.34, -0.2), (0, 0.3, -0.1)], 0.014, n=12, seg=10)
    for s in (-1, 1): m.cyl(chrome, 0.018, 0.07, s * 0.12, 0, -0.25, seg=10); m.box(chrome, 0.07, 0.012, 0.015, s * 0.14, 0.07, -0.25, b=0.004, seg=1)

terry = mat('terry', '#d8d2c6', 0.95, tex='terry_cloth', tile=0.3, var=0.5, bump=0.8, wrinkle=0.015, two=True)
if (m := P.piece('vrobe', ground=False, density=0.8)): robe(m, terry)
if (m := P.piece('vtowels', density=1.0)):  # a stack of folded towels
    for i in range(3): m.soft(mat('terry1', '#d8d2c6', 0.95, tex='terry_cloth', tile=0.3, var=0.5, bump=0.8), 0.34, 0.06, 0.26, 0.005 * i, i * 0.058, 0, r=0.025, n=(8, 3, 6), crown=0.006, wr=0.003, seed=i, ry=0.04 * (i - 1))
if (m := P.piece('vrailtowel', ground=False)): m.add(hung('t1'), terry, angle=90)  # over a rail at y 0

# curtains: the cloth takes a library surface so each room can colour it
if (m := P.piece('vcurtain', ground=False)): m.add(curtain_bm('c1', 1.2, 3.1, 7, 0.06, 1), slot('drape', '#6a6058'), angle=90)
if (m := P.piece('vsheer', ground=False)): m.add(curtain_bm('c2', 1.6, 3.1, 11, 0.035, 2, tris=1800), slot('sheer', '#eeeeee'), angle=90)

if (m := P.piece('vbar', density=0.6)):  # bar counter, front toward +z
    m.box(wood, 2.3, 0.1, 0.4, 0, 0, -0.04)
    m.box(wood, 2.4, 0.95, 0.5, 0, 0.1, 0, b=0.01)
    for i in range(30): m.cyl(woodv, 0.04, 0.86, -1.16 + i * 0.08, 0.14, 0.25, seg=8)
    m.box(brass, 2.44, 0.02, 0.56, 0, 1.03, 0.02, b=0.004, seg=1)
    m.box(dmarble, 2.5, 0.05, 0.64, 0, 1.05, 0.03, b=0.012, seg=3)
    m.tube(brass, [(-1.15, 0.2, 0.4), (1.15, 0.2, 0.4)], 0.02, seg=10)
    for x in (-1, 0, 1): m.tube(brass, [(x, 0.2, 0.4), (x, 0.2, 0.28)], 0.012)

P.bake('morning/villa', nsize=2048, msize=1024, quality=80)
