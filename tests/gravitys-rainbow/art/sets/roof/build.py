"""Pirate Prentice's Chelsea roof at a December dawn: banana glasshouse, open leads and the breakfast room."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from town import *
from lib_period import bunch, banana

s = Set('roof'); R = s.R
s.layout(walk=[[-9, -5, 9, 5], [-1.0, 4.8, 1.4, 6.0], [-6, 5.9, 6, 12]],
         block=[[-9, -5, -7.4, 5, 1], [-4.2, -5, -3.0, -1.0, 1], [-4.2, 1.5, -3.0, 5, 1], [-2.8, -5, -2.5, -1.0, 1.0], [-2.8, 1.5, -2.5, 5, 1.0],
                [-7.4, -5, -4.2, -4.3, 1], [-7.4, 4.3, -4.2, 5, 1],
                [-2, 7.7, 2, 8.7, 0.8], [-6, 11.0, -2.4, 12, 1], [3.6, 11.2, 6, 12, 1.1], [4, -5, 5.4, -3.8, 3], [-6, 7.2, -5.3, 10.2, 1], [5.4, 6.6, 6, 8.0, 1]])
s.density = 14; s.cell = 0.25; s.volcell = 0.8; s.vol = (-10, 0, -6, 10, 4.5, 13); s.spp = 128
s.flooris('stone'); s.flooris('wood', -6.3, 5.6, 6.3, 12.3); s.indoors(-6.3, 0, 5.6, 6.3, 3.2, 12.3); s.indoors(-9.3, 0, -5.3, -2.6, 4.5, 5.3)

BRICK = Mat('stock', '#b8a898'); COPING = Mat('render', '#8a8478'); IRONW = paint('#8e9086', 0.5); LEAD = Mat('lead', '#a0a4a8')
GL = glass('#90a8b8', 0.1)

# ------------------------------------------------------------------ the leads
GX0, GX1, GZ0, GZ1 = -9.3, -2.6, -5.3, 5.3
s.floor(LEAD, GX1, -5.3, 9.3, 5.3); s.floor(LEAD, 6.6, 5.3, 9.3, 12.6); s.floor(LEAD, -9.3, 5.3, -6.6, 12.6)
s.floor(Mat('brickfloor', '#b0a090'), GX0, GZ0, GX1, GZ1)
# duckboards across the leads
for i in range(60):
    x = -2.3 + i * 0.16
    if x > 7.6: break
    s.box(Mat('planks', '#b0a8a0'), x, 0.02, -0.35, x + 0.12, 0.045, 0.85, 0, skip='y')
for z in (-0.2, 0.7): bx(s, Mat('planks', '#807870'), -2.3, 0, z - 0.04, 7.3, 0.02, z + 0.04, 'y')


def parapet(a, b, h=1.05):
    (x0, z0), (x1, z1) = a, b
    s.box(BRICK, min(x0, x1), -0.5, min(z0, z1), max(x0, x1), h, max(z0, z1), 0, skip='y')
    s.box(COPING, min(x0, x1) - 0.05, h, min(z0, z1) - 0.05, max(x0, x1) + 0.05, h + 0.1, max(z0, z1) + 0.05, 0.015)


parapet((GX1, -5.6), (9.6, -5.3)); parapet((9.3, -5.6), (9.6, 12.9)); parapet((6.6, 12.6), (9.6, 12.9)); parapet((-9.6, 5.3), (-9.3, 12.9)); parapet((-9.6, 12.6), (-6.6, 12.9))
# the body of the house below
bx(s, Mat('far_brick'), -9.6, -22, -5.6, 9.6, -0.5, 12.9, 'yY')
with s.at(9.6, 0, 3.6, E_): s.trim(COPING, 'cornice', -9.3, 9.3, -0.6, 0, 1.2)
# chimney stack on the leads
s.box(BRICK, 4.0, 0, -5.3, 5.4, 2.6, -3.8, 0, skip='y'); s.box(BRICK, 3.93, 2.3, -5.3, 5.47, 2.45, -3.73, 0.01); s.box(COPING, 3.95, 2.6, -5.3, 5.45, 2.7, -3.75, 0.02)
for i, (px, pz) in enumerate(((4.4, -4.9), (5.0, -4.9), (4.4, -4.2), (5.0, -4.2))):
    h = 0.6 + 0.2 * (i % 2); s.lathe(Mat('paint', '#8a4c34' if i % 2 else '#a08058', 0.8), px, 2.7, pz, [(0.17, 0), (0.13, h - 0.12), (0.17, h - 0.1), (0.16, h), (0.12, h), (0.11, h - 0.3)], 12)
s.smoke(4.4, 3.4, -4.9, 0.8)
with s.at(4.7, 0, -3.8): s.decal('soot', 0, 1.9, 1.4, 0.8, a=0.7); s.stencil('A.R.P.', 0, 1.2, 0.25, '#d8d0b8')
# firewatch post: sandbags, buckets, a stirrup pump, a deckchair and binoculars
s.put('sandbags', 7.6, 0, -4.9, 0.05); s.put('sandbags3', 8.9, 0, -3.0, PI / 2 + 0.1)
s.block(6.3, -5, 9, -4.6, 0.9); s.block(8.6, -4.6, 9, -2.0, 0.6)
for i in range(3):
    x = 1.2 + i * 0.4; s.lathe(enamel('#8a1c14'), x, 0.55, -5.1, [(0, 0), (0.1, 0), (0.14, 0.28), (0.13, 0.28), (0.1, 0.05)], 12); s.add(Mat('sand', '#a89878'), disc(0.13, 10), T(x, 0.8, -5.1))
    s.rod(BLACKIRON, (x, 0.83, -5.1), (x, 1.0, -5.3), 0.006, 4)
s.beam(wood('#5a4632'), (0.9, 1.0, -5.27), (2.3, 1.0, -5.27), 0.05, 0.08)
with s.at(1.6, 0, -5.3): s.stencil('FIRE', 0, 0.35, 0.2, '#d8d0b8')
s.put('deck1', 7.4, 0, 3.4, 2.0); s.put('wcrate3', 8.3, 0, 2.4, 0.3); s.put('binoculars', 8.3, 0.45, 2.4, 1.0); s.put('mug', 8.15, 0.45, 2.5); s.put('helmet', 8.4, 0.45, 2.3)
s.block(7.0, 2.1, 8.7, 3.9, 0.8)
s.put('churn', -1.9, 0, -4.8); s.put('keg', -1.2, 0, -4.8, 1); s.put('wcan', -0.5, 0, -4.9, 2); s.block(-2.4, -5, -0.8, -4.5, 0.9)
s.put('ladder2', 7.0, 0, 10.5, E_)
# washing line and a wireless aerial
s.rod(wood('#5a4632'), (8.8, 0, 11.5), (8.8, 5.5, 11.5), 0.04, 6); s.cable(rubber(), (8.8, 5.4, 11.5), (5.5, 5.4, 10), 0.3, 0.006)
for (x, z) in ((2.5, -2.5), (6.5, 1.5), (0.5, 3.5)): s.fdecal('dirt', x, z, 3, a=0.5, ry=x)
# a glazed roof lantern over the stairwell, and vent stacks
for (x, z, h) in ((-0.2, -5.0, 1.6), (8.9, 4.8, 1.3), (3.3, -5.0, 0.9)):
    s.cyl(BLACKIRON, x, 0, z, 0.06, h, 8, caps=''); s.cyl(BLACKIRON, x, h, z, 0.1, 0.12, 8, r2=0.02)
with s.at(7.9, 0, 7.0, PI / 2):
    s.box(BRICK, -0.9, 0, -0.6, 0.9, 0.45, 0.6, 0, skip='y')
    with s.at(0, 0, 0.6):
        s.pitched(Mat('paint', '#3a4048', 0.15), 1.8, 1.2, 0.45, 0.45, 0.05, IRONW, t=0)
        for i in range(7):
            for sz in (0, -1.2): s.beam(IRONW, (-0.9 + i * 0.3, 0.46, sz), (-0.9 + i * 0.3, 0.91, -0.6), 0.03, 0.03, 0)

# ------------------------------------------------------------------ glasshouse
EAVE, RIDGE = 2.5, 4.3; GM = (GX0 + GX1) / 2; HW = (GX1 - GX0) / 2


def gwall(x, z, ry, L, door=None):
    """Knee wall and glazing of one side of the glasshouse, seen from inside."""
    with s.at(x, 0, z, ry):
        n = round(L / 0.6); bw = L / n; spans = [(-L / 2, L / 2)] if not door else [(-L / 2, door[0]), (door[1], L / 2)]
        for a, b in spans:
            s.box(Mat('rbrick', '#c0b0a0'), a, 0, -0.2, b, 0.6, 0, 0, skip='y'); s.box(IRONW, a, 0.6, -0.24, b, 0.66, 0.04, 0.01)
            s.quad(GL, (a, 0.66, -0.1), (b - a, 0, 0), (0, EAVE - 0.66, 0))
            k = max(1, round((b - a) / 0.6))
            for i in range(k + 1):
                px = a + (b - a) * i / k; t = 0.05 if i % 4 == 0 or i == k else 0.018
                bx(s, IRONW, px - t, 0.66, -0.14, px + t, EAVE, -0.06, 'yY')
            for yy in (1.3, 1.95): bx(s, IRONW, a, yy - 0.015, -0.12, b, yy + 0.015, -0.08, 'xX')
        bx(s, IRONW, -L / 2, EAVE - 0.08, -0.18, L / 2, EAVE + 0.04, -0.02, '')
        if door:
            for px, sg in ((door[0], -1), (door[1], 1)):
                bx(s, IRONW, px - 0.05, 0, -0.16, px + 0.05, EAVE, -0.04, 'y')
                with s.at(px, 0, -0.3, 0):  # a sliding leaf pushed aside
                    w = (door[1] - door[0]) / 2 * sg
                    a, b = min(0, w), max(0, w)
                    s.box(Mat('pplanks', '#6a7068'), a, 0.05, -0.02, b, 0.8, 0.02, 0.005); s.rectframe(IRONW, (a + b) / 2, 1.55, b - a - 0.1, 1.4, 0.05, 0.04, -0.02)
                    s.quad(GL, (a, 0.8, 0), (b - a, 0, 0), (0, 1.5, 0)); bx(s, IRONW, (a + b) / 2 - 0.015, 0.8, -0.02, (a + b) / 2 + 0.015, 2.3, 0.02, '')


gwall(GX0, 0, E_, 10.6); gwall(GX1, 0, W_, 10.6, (-1.0, 1.5)); gwall(GM, GZ0, S_, 6.7); gwall(GM, GZ1, N_, 6.7)
# roof: ridge along z
for sx in (-1, 1):
    xe = GM + sx * HW
    q = [(xe, EAVE, GZ0), (xe, EAVE, GZ1), (GM, RIDGE, GZ1), (GM, RIDGE, GZ0)]
    q4(s, GL, *q)
    for i in range(19):
        z = GZ0 + i * 10.6 / 18; t = 0.07 if i % 3 == 0 else 0.03
        s.beam(IRONW, (xe, EAVE, z), (GM, RIDGE, z), t, t * 1.3, 0)
        if i % 3 == 0 and 0 < i < 18:  # curved brackets
            s.tube(IRONW, spline([(xe - sx * 0.1, EAVE - 0.7, z), (xe - sx * 0.25, EAVE - 0.1, z), (xe - sx * 0.9, EAVE + 0.4, z)], 4), 0.02, 5, caps=False)
    for t in (0.35, 0.7): s.beam(IRONW, (xe + (GM - xe) * t, EAVE + (RIDGE - EAVE) * t, GZ0), (xe + (GM - xe) * t, EAVE + (RIDGE - EAVE) * t, GZ1), 0.04, 0.05, 0)
    # rolled blinds on the west slope
    if sx < 0:
        for z in (-4.4, 2.6):
            a = A((GM - 0.1, RIDGE + 0.02, z)); b = A((GM - 1.6, RIDGE - 1.6 / HW * (RIDGE - EAVE) + 0.08, z))
            s.quad(cloth('#8a7a60', 'canvascloth'), b, (0, 0, 1.7), a - b); s.rod(wood('#6a5a48'), b, b + (0, 0, 1.7), 0.06, 8)
for z in (GZ0 - 0.1, GZ1 + 0.1):
    t3(s, GL, (GX0, EAVE, z), (GX1, EAVE, z), (GM, RIDGE, z))
    for i in range(1, 11):
        x = GX0 + i * 6.7 / 11; y = RIDGE - abs(x - GM) / HW * (RIDGE - EAVE); bx(s, IRONW, x - 0.018, EAVE, z - 0.03, x + 0.018, y, z + 0.03, 'yY')
    s.lathe(IRONW, GM, RIDGE, z, [(0.06, 0), (0.03, 0.2), (0.07, 0.3), (0.01, 0.6), (0, 0.6)], 8)
bx(s, IRONW, GM - 0.06, RIDGE - 0.1, GZ0 - 0.2, GM + 0.06, RIDGE + 0.08, GZ1 + 0.2, '')
for i in range(36):  # cresting
    z = GZ0 + i * 0.3; s.cyl(IRONW, GM, RIDGE + 0.08, z, 0.02, 0.22 if i % 2 else 0.14, 4, r2=0.002, caps='')
for z in np.arange(GZ0 + 10.6 / 6, GZ1 - 0.5, 10.6 / 6): s.rod(IRONW, (GX0, EAVE, z), (GX1, EAVE, z), 0.012, 4, caps=False)
# heating pipes along the knee wall
s.pipes((GX0 + 0.08, 0.15, GZ0 + 0.2), (GX0 + 0.08, 0.15, GZ1 - 0.2), 3, 0.04, [iron('#3a3430')], side=(0, 1, 0), flanges=3)

# beds and plants
def bed(x0, z0, x1, z1, h=0.45):
    w = Mat('bplanks', '#a89888')
    for (a, b, c, d) in ((x0, z0, x1, z0 + 0.06), (x0, z1 - 0.06, x1, z1), (x0, z0, x0 + 0.06, z1), (x1 - 0.06, z0, x1, z1)): s.box(w, a, 0, b, c, h, d, 0.008)
    s.floor(Mat('soil', '#807060'), x0 + 0.05, z0 + 0.05, x1 - 0.05, z1 - 0.05, h - 0.06)


bed(-9.2, -5.2, -7.5, 5.2); bed(-4.2, -5.2, -2.9, -1.1); bed(-4.2, 1.6, -2.9, 5.2)
plants = [('b1', -8.2, -3.0, 1), ('b2', -8.2, 1.8, 1), ('b3', -3.5, -2.8, -1), ('b4', -3.5, 3.1, -1)]
for i, (m, x, z, sx) in enumerate(plants):
    nm = f'banana{i % 3}'; it = s.put(nm, x, 0.39, z, i * 1.7, 0.95); top = s.pmark(it, 'top')
    c = A((x + sx * 0.62, 1.62 + 0.08 * (i % 2), z + 0.1))
    s.tube(Mat('paint', '#5a6a2a', 0.6), spline([top - (0, 0.1, 0), top + (sx * 0.3, 0.12, 0.05), c + (0, 0.5, 0), c + (0, 0.3, 0)], 5), 0.025, 6, caps=False)
    with s.group(m): bunch(s, c, 1.25, '#c09a2c', i)
    s.setmark(m, *c)
for i, (x, z, k) in enumerate(((-8.5, -4.5, 0.85), (-8.6, -1.6, 1.1), (-8.4, -0.3, 0.9), (-8.6, 0.8, 1.05), (-8.4, 3.2, 1.0), (-8.5, 4.5, 0.85), (-3.5, -4.4, 0.85), (-3.4, -1.7, 0.7), (-3.5, 4.5, 0.8), (-3.4, 2.1, 0.65))): s.put(f'banana{(i + 1) % 3}', x, 0.39, z, i * 2.3, k)
# undergrowth
for i in range(14):
    z = -4.9 + i * 0.75; s.put(['fernscan', 'anthurium', 'calathea'][i % 3], -7.9 + R.uniform(-0.1, 0.1), 0.39, z, R.uniform(0, 6), R.uniform(1.0, 1.4), lod=1 if i % 2 else 0)
for i, z in enumerate((-4.9, -3.8, -1.6, 2.0, 4.0, 4.9)): s.put(['fernscan', 'anthurium', 'calathea'][i % 3], -3.95, 0.39, z, R.uniform(0, 6), 1.1)
s.put('pachira', -8.6, 0.39, 0.5, 1, 1.2); s.put('pachira2', -3.4, 0.39, -1.7, 2, 1.2)
# hanging baskets
for (x, z) in ((-6.8, -2.5), (-5.0, 2.2), (-6.6, 3.4)):
    s.rod(BLACKIRON, (x, 2.5, z), (x, 2.25, z), 0.006, 4); s.lathe(Mat('wicker'), x, 2.05, z, [(0, 0), (0.15, 0.05), (0.2, 0.2)], 10); s.put('fernscan', x, 2.2, z, x, 0.7)

# potting bench at the north end
with s.at(GM, 0, -4.85):
    w = Mat('planks', '#b0a090'); s.box(w, -1.5, 0.85, -0.35, 1.5, 0.9, 0.35, 0.008); s.box(w, -1.5, 0.25, -0.3, 1.5, 0.28, 0.3, 0)
    for sx in (-1.4, 0, 1.4):
        for sz in (-0.3, 0.3): s.cb(w, sx, 0, sz, 0.07, 0.85, 0.07, 0.006)
    s.box(w, -1.5, 0.9, -0.35, 1.5, 1.15, -0.32, 0)
    for i in range(3, 7): s.put('claypot', 0.3 + i * 0.12, 0.9, R.uniform(-0.15, 0.15), i, R.uniform(0.6, 1.0), lod=1)
    for i in range(3): s.put('claypot', -1.2, 0.9 + i * 0.08, 0.1, i, 0.9)
    s.put('seedtray', -0.6, 0.9, 0.05, 0.2, 1.4); s.put('seedtray', -0.2, 0.9, -0.1, -0.1, 1.4); s.put('trowel', 0.2, 0.9, 0.15, 1.2); s.put('wcan', 0.45, 0.9, -0.05, 0.8, 1.3)
    s.put('plant3', 1.25, 0.9, 0.1, 0, 1.3); s.put('sacks', -0.8, 0.28, 0, 0.3, 0.75); s.put('sacks2', 0.6, 0.28, 0, 1.3, 0.75); s.put('bucket', 1.1, 0.28, 0, 0, 0.9)
    s.paper(pics.doc('Feeding rota', 'Mondays: soot and bonemeal.\nThursdays: whatever the Ministry sends.', hand=True), -0.95, 0.9, -0.12, 0.2, 0.2)
    lantern(s, 1.0, 1.75, -0.2, 2300, 2.5, 8, live=True); s.rod(BLACKIRON, (1.0, 2.3, -0.2), (1.0, 2.5, -0.2), 0.006, 4)
# coke stove and clutter at the south end
s.put('bstove', -6.6, 0, 4.8, PI); s.cyl(BLACKIRON, -6.6, 0.8, 5.0, 0.07, 3.4, 10, caps='')
s.add(lampglow('#ff6018', 6), disc(0.2, 10), T(-6.6, 0.87, 4.8)); s.lamp(-6.6, 1.2, 4.3, 1900, 3, r=8, rad=0.2, live=True); s.fx('embers', (-6.6, 0.9, 4.8), scale=0.5)
s.put('bucket2', -5.6, 0, 4.85); s.put('sacks', -4.8, 0, 4.8, 0.4); s.put('spade', -5.1, 0, 5.1, 0.3, rx=0.15); s.put('wstool', -7.1, 0, 4.0, 0.5)
s.put('basket2', -7.1, 0.44, 4.0, 0.3)
for i in range(6): s.add(art.M('bananadry', '#a09080', mode='cut'), quad((-0.1, 0, 0.3), (0.2, 0, 0), (0, 0.01, -0.6), uv=(0, 0, 1, 1)), xf(R.choice([-7.2, -4.5]) + R.uniform(-0.2, 0.2), 0.01 + i * 0.002, R.uniform(-4, 4), R.uniform(0, 6)))
s.pendant(GM, 3.0, 0.3, top=RIDGE - 0.1, c=2500, i=4, r=0.25, shade=enamel('#3a4a3a'), live=True)
s.stringlights((GX0 + 0.3, 2.45, -3.5), (GX1 - 0.3, 2.45, -1.5), 12, 0.3, 2300, 1.0); s.stringlights((GX0 + 0.3, 2.45, 1.5), (GX1 - 0.3, 2.45, 3.5), 12, 0.3, 2300, 1.0)
s.steam(-8.9, 0.5, -1.5, 0.5)

# ------------------------------------------------------------------ breakfast room
KX0, KX1, KZ0, KZ1, KH = -6.3, 6.3, 5.6, 12.3, 3.1
holes = dict(n=[(0.2, 0, 2.4, 2.4), (4.0, 0.9, 1.8, 1.6), (-2.6, 1.0, 0.9, 1.4)], e=[(9.6, 0.9, 1.8, 1.6)], s=[(0.6, 0.9, 1.8, 1.6)], w=[])
WALLP = Mat('wp_damask2', '#d8d0c0'); TRIMW = wood('#4a3020')
W = s.room(KX0, KZ0, KX1, KZ1, KH, Mat('boards2', '#c0a890'), WALLP, Mat('plaster', '#c8bca8'), holes, 0.3, skirt='skirt2', crown='crown', wains=(Mat('wainscot', '#4a5a48'), 1.0), trimc=TRIMW)
s.casing(KX0, KZ0, KX1, KZ1, KH + 0.2, BRICK, 0.3, holes)
with s.at(0, 0, KZ1 + 0.3): s.pitched('slates', 13.2, 7.3, KH + 0.2, 2.2, 0.3, BRICK)
s.chimstack(-4.0, KH + 1.0, 11.0, 1.6, 2.6, BRICK, 3); s.smoke(-4.0, KH + 4.3, 11.0, 1.0)
s.floor(Mat('boards2', '#c0a890'), -1.0, 5.3, 1.4, 5.6)
# outside face of the doorway and windows
with s.at(0.2, 0, 5.3, N_):
    s.rectframe(paint('#2a3a30', 0.5), 0, 1.2, 2.4, 2.4, 0.1, 0.06, bottom=False)
    for sx in (-1, 1):
        with s.at(sx * 1.2, 0, 0.08, sx * 3.0):
            a, b = (-1.2, 0) if sx > 0 else (0, 1.2); f = paint('#2a3a30', 0.5)
            s.box(f, a, 0, -0.025, b, 0.9, 0.025, 0.006); s.rectframe(f, (a + b) / 2, 1.6, 1.04, 1.3, 0.08, 0.05, -0.025); s.quad(GL, (a, 0.9, 0), (1.2, 0, 0), (0, 1.4, 0))
            bx(s, f, (a + b) / 2 - 0.02, 0.9, -0.02, (a + b) / 2 + 0.02, 2.3, 0.02, '')
    s.walllamp(0, 3.0, 2500, 3, 0.4, 8)
    s.sign('MIND THE STEP', -1.9, 0.6, 0.16, fg='#e8e0c8', bg='#2a3a30', e=0, d=0.01, f='cond')
with s.at(0, 0, 5.3, N_):
    for (p, y0, w, h) in holes['n'][1:]: s.trim(COPING, 'sill', -p - w / 2 - 0.08, -p + w / 2 + 0.08, y0); bx(s, COPING, -p - w / 2 - 0.1, y0 + h, 0, -p + w / 2 + 0.1, y0 + h + 0.22, 0.03)

s.beams(TRIMW, KX0, KZ0, KX1, KZ1, KH, 2.1, 0.18, 0.22, 'z')
with W['n']:
    s.doorway(lx(W['n'], 0.2), 2.4, 2.4, frame=TRIMW)
    s.inwin(lx(W['n'], 4.0), 0.9, 1.8, 1.6, light=2.5, c='#90a8d8', drape_='#1e1c1a', dtex='tweed', tape=True)
    s.inwin(lx(W['n'], -2.6), 1.0, 0.9, 1.4, light=1.2, c='#90a8d8', cols=2)
    s.against('coatstand', lx(W['n'], -1.6), 0.1); s.put('radiator', lx(W['n'], 4.0), 0, 0.15)
    s.pic('art8', lx(W['n'], -5.0), 1.85, 0.9); s.pic('photo1', lx(W['n'], 2.3), 1.8, 0.45, frame='black'); s.poster('poster7', lx(W['n'], 5.7), 1.7, 0.6, tilt=0.04)
with W['e']:
    s.inwin(lx(W['e'], 9.6), 0.9, 1.8, 1.6, light=3, c='#c0a8b0', drape_='#1e1c1a', dtex='tweed')
    t = s.against('wtable4', lx(W['e'], 7.3))
    s.put('wireless', lx(W['e'], 7.1), 0.83, 0.3, 0.1); s.put('bookstack', lx(W['e'], 7.75), 0.83, 0.3, 0.4)
    s.pic('mapeurope', lx(W['e'], 7.3), 1.95, 1.0, frame='wood'); s.pins(lx(W['e'], 7.3), 1.95, 1.1, 0.8, 18, cols=('#c02020', '#e0c020'))
    s.pic('art14', lx(W['e'], 11.4), 2.0, 0.7)
with W['s']:
    L = lambda p: lx(W['s'], p)
    s.inwin(L(0.6), 0.9, 1.8, 1.6, light=2, c='#90a8d8', drape_='#5a2a24')
    # chimney breast and range
    x = L(-4.0); s.box(Mat('rbrick', '#c8b8a8'), x - 1.3, 0, 0, x + 1.3, KH, 0.12, 0.01, skip='z'); s.box(TRIMW, x - 1.45, 1.75, 0, x + 1.45, 1.85, 0.4, 0.012)
    s.put('range', x, 0, 0.5); s.put('kettle1', x - 0.45, 0.9, 0.5, 0.5); s.put('frypan', x + 0.45, 0.93, 0.55, 2.6); s.put('bpot', x + 0.05, 0.88, 0.65)
    s.setmark('stove', x, 1.05, 0.8); s.steam(x + 0.45, 1.0, 0.55, 0.5); s.lamp(x, 0.5, 1.2, 1900, 1.5, r=5)
    s.row(['jar', 'carton1', 'mug', 'carton3', 'bvase2', 'tin'], x - 1.3, x + 1.3, 1.85, 0.25, gap=(0.1, 0.4))
    s.rod(BLACKIRON, (x - 1.2, 1.6, 0.3), (x + 1.2, 1.6, 0.3), 0.012)
    for i in range(5):
        px = x - 1.0 + i * 0.5
        if abs(px - x) < 0.2: continue
        s.put('saucepan' if i % 2 else 'frypan', px, 1.3, 0.3, 0, 0.9, rz=PI / 2, lod=1)
    # sink and worktop
    s.put('sink', L(-1.9), 0, 0.3); s.counter(L(-1.45), L(-0.5), 0.6, 0.92, paint('#5a6a58', 0.5), Mat('table'), z=0.6, rail=False, over=0.03)
    s.quad(Mat('subway', '#c8c0a8'), (L(-2.4), 0.92, 0.012), (1.9, 0, 0), (0, 0.7, 0))
    s.put('cboard', L(-1.0), 0.92, 0.3, 0.2); s.put('loaf', L(-1.0), 0.96, 0.3, 0.3); s.put('bowl1', L(-0.7), 0.92, 0.35); s.put('enameljug', L(-1.3), 0.92, 0.15)
    s.wallshelf(L(-1.5), 1.8, 1.7, 0.25, TRIMW, ['jar', 'carton0', 'carton2', 'mug', 'pot', 'jug', 'tin'])
    s.put('wclock', L(2.6), 2.3, 0.01, sc=1.4)
    s.poster(pics.notice([('BANANA', 1.6, 'fat'), 'BREAKFAST', ('Omelettes · Fritters', 0.6, 'book'), ('Crêpes · Kasha · Bread', 0.6, 'book'), ('By order of the Mess', 0.5, 'hand')], accent='#a06a10'), L(2.6), 1.55, 0.6)
    # sideboard with the telephone
    x = L(4.7); s.counter(x - 1.1, x + 1.1, 0.6, 1.1, Mat('dwood'), Mat('table'), z=0.75, rail=False, over=0.04)
    s.put('phone', L(4.6), 1.1, 0.5, 0.2, 1.2); s.setmark('phone', L(4.6), 1.25, 0.5)
    s.paper(pics.doc('Messages', 'Rang twice. Would not leave a name.\nThe Firm again. Urgent, as usual.', hand=True), L(4.1), 1.1, 0.5, 0.21, -0.2)
    s.tablelamp(L(5.4), 1.1, 0.35, 2600, 1.5); s.put('folders1', L(3.85), 1.1, 0.3, 0.3)
    s.pinboard(L(3.9), 1.95, 1.1, 0.8, 10, extra=('photo2',))
with W['w']:
    L = lambda p: lx(W['w'], p)
    s.against('dresser1', L(8.7))
    s.put('bowl1', L(8.4), 0.92, 0.42); s.put('bananas', L(9.0), 0.92, 0.42, 0.5); s.put('jug', L(8.1), 0.92, 0.4)
    s.pdoor(L(6.5), 0.95, 2.1, '#4a5a48', TRIMW); s.pic('art10', L(10.6), 1.9, 0.8)

# the long table
s.put('refectory', 0, 0, 8.2, 0, (1.08, 1, 1)); TY = 0.77
s.box(cloth('#c8b8a0', 'gingham'), -1.9, TY, 8.0, 1.9, TY + 0.004, 8.4, 0, skip='y')
for i, x in enumerate((-1.4, -0.5, 0.5, 1.4)):
    s.put('setting', x, TY, 7.9, PI + R.uniform(-0.1, 0.1)); s.put('setting', x + 0.1, TY, 8.5, R.uniform(-0.1, 0.1))
s.put('pancakes', -0.95, TY + 0.004, 8.2); s.put('pancakes', 0.95, TY + 0.004, 8.2, 1, 0.9); s.put('bananas', 0.0, TY + 0.004, 8.2, 0.3, 1.3); s.put('teapot', 0.45, TY, 8.22, 2)
s.put('enameljug', -0.45, TY, 8.2); s.put('loaf', 1.65, TY, 8.2, 1.4); s.put('jar', -1.65, TY, 8.2); s.put('candelabra', -1.3, TY, 8.22, 0, 0.7, light=0.6)
s.put('bottle2', 1.3, TY, 8.2); s.put('camera', 1.72, TY + 0.01, 8.52, 1.2, 1.3)
s.setmark('stage', 0, 1.1, 8.2)
for x, r_ in ((-1.4, 0.1), (0.6, -0.15), (1.5, 0.2)): s.put('wchair' if x > 0 else 'bentchair', x, 0, 7.45, r_)
for x, r_ in ((0.4, 0.1), (1.4, -0.2)): s.put('bentchair', x, 0, 8.98, PI + r_)
s.put('wchair', -2.4, 0, 8.2, E_ + 0.2)
s.rug('rug0', 0, 8.3, 5.6, 3.6, c='#c0b0a0')
for x in (-1.0, 1.0): s.pendant(x, 2.3, 8.2, c=2700, i=3.2, r=0.28, shade=enamel('#6a2a1c'), live=True)
s.keyon('table', 1, 2800, 1.2); s.keyon('side', -1, 2800, 1.2)
s.fill(0, 2.2, 9.5, 2800, 1.2, 8); s.fill(-4, 2.0, 10, 2600, 0.8, 6)
# odds and ends of a bohemian household
s.put('globe1', 5.6, 0, 10.7, 0.5); s.block(5.3, 10.4, 6, 11, 1)
s.put('clubchair', -4.6, 0, 6.5, 0.8); s.block(-5.1, 6.0, -4.1, 7.0, 0.8); s.put('floorlamp', -3.9, 0, 6.0, light=0.7)
s.put('bookstack', -4.0, 0, 6.9, 0.4, 1.3); s.put('vsuitcase', 2.2, 0, 12.0, PI + 0.1)
s.grime(5, a=0.35)
s.probe(0, 1.6, 9.0, (KX0, 0, KZ0, KX1, KH, KZ1)); s.probe(GM, 1.6, 0, (GX0, 0, GZ0, GX1, 3.5, GZ1)); s.probe(4, 1.6, 0)

# ------------------------------------------------------------------ London below
G0 = -22.0
def river(x, z):
    """Distance from the middle of the Thames, which bends across the east."""
    c = 150 + 60 * math.sin(z / 160.0) + (z * 0.25); return abs(x - c)

with s.mode(lmk=0.01): s.floor(Mat('concrete', '#404040'), -900, -900, 900, 900, G0)
# river as a ribbon
zs = np.linspace(-900, 900, 61); cs = 150 + 60 * np.sin(zs / 160.0) + zs * 0.25
P = np.stack([np.stack([cs + 55, np.full_like(zs, G0 + 0.3), zs], -1), np.stack([cs - 55, np.full_like(zs, G0 + 0.3), zs], -1)], 1)
s.add(water('#1a2430'), grid(P[::-1]), lit='vl')
# neighbours
near = [(-22, 4, 10, 20, 23, 'stock'), (26, 4, 12, 22, 19.5, 'stock'), (0, -24, 30, 12, 21, 'stock'), (2, 34, 30, 12, 22, 'rbrick'), (30, -26, 14, 14, 20, 'rbrick'), (-26, -22, 14, 16, 23, 'stock'), (30, 32, 14, 16, 20, 'stock')]
for i, (x, z, w, d, h, m) in enumerate(near):
    with s.mode(lmk=0.15), s.at(x, G0, z + d / 2):
        bx(s, Mat('far_brick' if i % 2 else 'far_dark'), -w / 2, 0, -d, w / 2, h, 0, 'y')
        bx(s, Mat(m), -w / 2 - 0.05, h - 1.2, -d - 0.05, w / 2 + 0.05, h + 0.6, 0.05, 'yY'); bx(s, COPING, -w / 2 - 0.2, h - 0.1, -d - 0.2, w / 2 + 0.2, h + 0.15, 0.2, '')
        if w >= d: s.pitched('slates', w - 0.4, d - 0.4, h, d * 0.28, 0, Mat(m), t=0)
        else:
            with s.at(0, 0, -0.2): s.pitched('slates', w - 0.4, d - 0.4, h, w * 0.28, 0, Mat(m), 'z', 0)
        for k in (-0.3, 0.05, 0.35):
            px, pz = (k * w, -d / 2) if w >= d else (0, -d / 2 + k * d)
            s.chimstack(px, h + min(w, d) * 0.15, pz, 2.2, min(w, d) * 0.14 + 1.6, Mat(m), 4, PI / 2 if w >= d else 0, cheap=i > 3)
        if i in (1, 2): s.smoke(0, h + 6, -d / 2, 2.0)
ok = lambda x, z: river(x, z) > 75 and not (abs(x) < 45 and -45 < z < 55)
s.cityscape(0, 0, 45, 260, 170, G0, (14, 25), ok=ok, seed=3, roofs=('slates',))
s.cityscape(0, 0, 260, 700, 180, G0, (16, 30), ok=ok, w=(30, 70), d=(14, 24), seed=4, lmk=0.01, roofs=('slates',))
with s.mode(lmk=0.02):
    s.dome(420, -260, 16, G0); s.spire(60, -150, 55, G0); s.spire(330, 120, 60, G0); s.spire(-120, -200, 48, G0); s.spire(250, -420, 70, G0, w=9)
    # power station across the river
    bx(s, Mat('far_brick', '#c0a090'), 300, G0, 180, 420, G0 + 40, 240, 'y')
    for (x, z) in ((305, 185), (415, 185), (305, 235), (415, 235)): s.smokestack(x, z, 95, G0, 5, Mat('render', '#b0a898'))
    for (x, z) in ((520, -60), (560, 40), (480, -380)): s.smokestack(x, z, 70, G0, 3.5)
    # a bridge
    z = 60; c = 150 + 60 * math.sin(z / 160.0) + z * 0.25; bx(s, Mat('render', '#707070'), c - 70, G0 + 6, z - 8, c + 70, G0 + 8, z + 8, '')
    for k in (-40, 0, 40): bx(s, Mat('render', '#707070'), c + k - 3, G0, z - 8, c + k + 3, G0 + 6, z + 8, 'y')
for i, (x, z) in enumerate(((235, -90), (250, -130), (228, -40), (270, 150), (120, -200), (128, -240))):
    c = 150 + 60 * math.sin(z / 160.0) + z * 0.25; s.put('crane', c + (62 if i < 4 else -62), G0, z, -PI / 2 + 0.3 * i if i < 4 else PI / 2, 1.2)
for (x, y, z, r_) in ((180, 110, -160, 0.4), (320, 140, 60, 0.6), (90, 120, 200, 0.3), (260, 90, -330, 0.5), (-150, 130, -250, 0.5)):
    s.put('barrage', x, y, z, r_, 1.3, nocast=True)

# ------------------------------------------------------------------ light
s.sky('belfast_sunset_puresky', 1.0, face=(1, 0, -0.15), sun=False, tint='#c8d4ff', sat=0.9, ground='#202020')
s.sun((7, 98), '#ff9a60', 2.2, 0.03)
s.xk = 1.0
s.look(fog=dict(color=[0.13, 0.14, 0.22], density=0.0016, height=80, base=-22), grade='dawn', vignette=0.3, far=3000, vol=dict(density=0.006, sun=0.5, lights=0.6, ambient=0.1)); s.wind = 0.15
s.opts['lead'] = dict(wet=0.3, puddle=0.3, macro=0.8); s.opts['rbrick'] = dict(dirt=0.3, moss=0.15); s.opts['stock'] = dict(dirt=0.3, macro=0.6)

s.shot('start', (1.5, 1.62, 3.2), (-6, 1.6, -1.0), 62)
s.shot('glasshouse', (-5.6, 1.6, 3.6), (-6.2, 1.7, -4), 64)
s.shot('east', (3.0, 1.7, 1.5), (60, 6, -8), 60)
s.shot('leads', (8.5, 2.2, -2.0), (-3, 1.4, 5), 62)
s.shot('kitchen', (0.8, 1.62, 6.0), (-1.5, 1.0, 11), 64)
s.shot('table', (4.6, 1.7, 10.4), (-3, 1.1, 8.3), 60)
s.establish('The glasshouse', (7.5, 2.4, 3.5), (-5, 1.8, -1.5), 55)
s.establish('Breakfast', (4.6, 1.7, 10.4), (-3, 1.1, 8.3), 55)
done(s)
