"""The Orpheus, a faded 1930s picture palace, seen from the stalls."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from land import *

s = Set('theatre'); R = s.R
s.hall(density=7, cell=0.4); s.volcell = 1.4; s.vol = (-12, 0, -14, 12, 8, 12); s.trimax = 110000; s.spp = 96
GILT = Mat('gilt'); PLAST = Mat('plaster', '#b8a080'); PLAST2 = Mat('plaster2', '#8a6a58'); VEL = cloth('#5a1016', 'velvet'); DAM = Mat('wp_damask', '#c0a090', sc=1.6)
CARP = Mat('decocarpet'); WD = Mat('dwood', '#a08070')
HW, ZF, ZB, H = 13.0, -13.0, 16.0, 13.0
SW, SH, SY, SZ = 10.0, 6.4, 5.2, -16.0

rake = lambda z: max(0.0, (z - 5) * 0.12)

# ------------------------------------------------------------------ floor and seats
s.floor(CARP, -HW, ZF, HW, 5)
q4(s, CARP, (-HW, 0, 5), (-HW, rake(ZB), ZB), (HW, rake(ZB), ZB), (HW, 0, 5))
seats = []
for r in range(17):
    z = -8 + r * 1.0 + 0.0
    for sx in (-1, 1):
        for i in range(15):
            x = sx * (1.64 + i * 0.56); zz = z - (abs(x) ** 2) * 0.006
            if r == 12 and sx > 0 and i == 1: x, zz = 2.2, 4.0
            y = rake(zz); s.put('cinemaseat', x, y, zz, PI + x * 0.012, inst=True)
            if abs(x - 2.2) < 0.9 and abs(zz - 4) < 0.6: continue
            if r == 11 and sx > 0 and i < 3: continue
            if R.random() < 0.55: seats.append([round(x, 2), round(y, 2), round(zz, 2), round(PI + x * 0.012, 3)])
R.shuffle(seats); seats.sort(key=lambda p: math.hypot(p[0] - 2.2, p[2] - 4) * R.uniform(0.6, 1.6))
s.cfg['spawns'] = dict(seats=seats[:90])
for r in range(0, 17, 2):
    for sx in (-1, 1): s.ball(lampglow('#ffb060', 3), sx * 1.33, rake(-8 + r) + 0.3, -8 + r, 0.03, 6)

# ------------------------------------------------------------------ proscenium and stage
OW, OH = 13.0, 9.0   # opening
s.box(WD, -9, 0, SZ - 1, 9, 1.3, ZF + 1.2, 0.03); s.box(GILT, -9.05, 1.2, ZF + 1.15, 9.05, 1.36, ZF + 1.28, 0.02)
with s.at(0, 0, ZF + 1.2): s.raised(WD, -9, 9, 0.1, 1.2, 14, 0.12, GILT)
s.quad(DARK, (-8, 0, SZ - 0.3), (16, 0, 0), (0, 12, 0))
for sx in (-1, 1): s.wallq(DARK, sx * 8, SZ - 0.3 if sx < 0 else ZF, sx * 8, ZF if sx < 0 else SZ - 0.3, 0, 12)
s.ceil(DARK, -8, SZ - 0.3, 8, ZF, 12)
s['screen'] = dict(pos=[0, SY, SZ], w=SW, h=SH)


def arch(w, h, r=2.5, n=8):
    """Outline of the opening with rounded shoulders, left foot to right foot."""
    P = [(-w / 2, 0)]
    P += [(-w / 2 + r - r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(0, PI / 2, n)]
    P += [(w / 2 - r + r * math.sin(a), h - r + r * math.cos(a)) for a in np.linspace(0, PI / 2, n)]
    return P + [(w / 2, 0)]


with s.at(0, 1.3, ZF):
    inner = arch(OW, OH)
    s.ext(PLAST2, [(-HW - 1, -1.3), (-OW / 2, -1.3)] + inner + [(OW / 2, -1.3), (HW + 1, -1.3), (HW + 1, H), (-HW - 1, H)], 0.5, z=-0.5)
    # stepped gilded orders
    for k in range(4):
        a, b = arch(OW + k * 0.9, OH + k * 0.45, 2.5 + k * 0.45), arch(OW + (k + 1) * 0.9, OH + (k + 1) * 0.45, 2.95 + k * 0.45)
        s.ext(GILT if k % 2 == 0 else PLAST, b + a[::-1], 0.25 + k * 0.2, z=0, bev=0.04)
    # sunburst crest
    for i in range(17):
        a = PI * (0.08 + 0.84 * i / 16); L = 2.6 if i % 2 else 1.8
        s.beam(GILT, (math.cos(a) * 0.6, OH + 1.6 + math.sin(a) * 0.4, 0.9), (math.cos(a) * L * 1.6, OH + 1.6 + math.sin(a) * L * 0.6, 0.9), 0.12, 0.08, 0)
    s.add(GILT, cap(list(arc(0.9, 0, PI, 16))), T(0, OH + 1.6, 0.95))
    s.sign('ORPHEUS', 0, OH + 0.95, 0.55, z=0.5, fg='#e8c070', bg='#3a1414', e=0.5, d=0.5, f='deco', border=False, frame=GILT)
# curtains
for sx in (-1, 1):
    u, v = np.meshgrid(np.linspace(0, 1, 40), np.linspace(0, 1, 16))
    wdt = 1.0 + 1.6 * (v - 0.35) ** 2 * 3; wdt = np.minimum(wdt, 3.0)
    X = sx * (OW / 2 + 0.2 - u * wdt); Y = 1.3 + v * OH; Z = ZF - 0.7 + np.sin(u * 9 * TAU) * 0.12 * (0.6 + 0.4 * (1 - v))
    s.add(VEL, grid(np.stack([X, Y, Z], -1), np.stack([u * 4, v * 9], -1)), lit='vl')
    s.torus(GILT, sx * (OW / 2 - 0.3), 1.3 + 0.35 * OH, ZF - 0.7, 0.55, 0.05, 16, 5)
# swagged valance
for i in range(5):
    u, v = np.meshgrid(np.linspace(0, 1, 20), np.linspace(0, 1, 10)); cx = (i - 2) * OW / 5
    drop = (0.5 + 1.1 * np.sin(u * PI)) * v
    s.add(VEL, grid(np.stack([cx + (u - 0.5) * OW / 5, 1.3 + OH - drop, ZF - 0.5 + 0.08 * np.sin(v * 20) + 0.1 * v], -1)), lit='vl')
    s.add(GILT, tube([(cx + (t - 0.5) * OW / 5, 1.3 + OH - 0.5 - 1.1 * math.sin(t * PI), ZF - 0.4) for t in np.linspace(0, 1, 14)], 0.04, 5))
s.box(VEL, -OW / 2, 1.3 + OH - 0.5, ZF - 0.6, OW / 2, 1.3 + OH + 0.5, ZF - 0.55, 0)

# organ chambers flanking the stage
for sx in (-1, 1):
    with s.at(sx * 10.6, 0, ZF + 0.2, -sx * 0.35):
        s.box(PLAST, -2.2, 0, -1.5, 2.2, 11, 0.3, 0.03)
        with s.at(0, 0, 0.3):
            s.quad(Mat('organpipes'), (-1.4, 4.5, 0.01), (2.8, 0, 0), (0, 5, 0))
            for i in range(8): bx(s, GILT, -1.4 + i * 0.4 - 0.03, 4.5, 0, -1.4 + i * 0.4 + 0.03, 9.5, 0.08)
            for j in range(6): bx(s, GILT, -1.4, 4.5 + j - 0.03, 0, 1.4, 4.5 + j + 0.03, 0.08)
            s.mouldframe(GILT, 0, 7, 2.8, 5, 0.35)
            s.ext(GILT, list(arc(1.75, 0, PI, 14, 0, 9.85)) + list(arc(1.4, PI, 0, 14, 0, 9.85)), 0.15)
            for o in (-1.9, 1.9): s.column(GILT, o, 0.2, 0.18, 9.5, 0.5, kind='classic', n=10)
            s.pdoor(0, 1.6, 2.4, '#3a1a14', GILT, double=True)
            s.sign('EXIT', 0, 3.2, 0.4, fg='#ff5030', bg='#200804', e=3, d=0.08, f='deco', border=False)
            s.lamp(0, 3.0, 0.8, '#ff4020', 1.2, r=6, bake=False, name='exit')
            s.key((0, 3.8, 1.2), (0, 8, 0), '#ffb070', 5, 70)

# ------------------------------------------------------------------ side walls
for sx in (-1, 1):
    with s.at(sx * HW, 0, 1.5, -sx * PI / 2):
        L = ZB - ZF
        s.wallface(DAM, -L / 2, L / 2, 0, H)
        s.box(WD, -L / 2, 0, 0, L / 2, 2.6, 0.08, 0.01, skip='z'); s.trim(GILT, 'rail', -L / 2, L / 2, 2.6, 0.08, 2)
        for i in range(7):
            x = -L / 2 + 2 + i * (L - 4) / 6
            s.box(PLAST, x - 0.5, 0, 0, x + 0.5, H - 1, 0.5, 0.03, skip='z')
            for o in (-0.25, 0, 0.25): bx(s, GILT, x + o - 0.04, 3, 0.5, x + o + 0.04, H - 2, 0.56)
            s.box(GILT, x - 0.65, H - 1.8, 0, x + 0.65, H - 1, 0.7, 0.04); s.box(GILT, x - 0.6, 0, 0, x + 0.6, 0.6, 0.6, 0.03)
            # deco sconce
            for k, hh in enumerate((0.5, 0.8, 1.1, 0.8, 0.5)): bx(s, lampglow('#ffc080', 2.5), x + (k - 2) * 0.12 - 0.05, 4.2, 0.56, x + (k - 2) * 0.12 + 0.05, 4.2 + hh, 0.7)
            bx(s, GILT, x - 0.35, 4.05, 0.5, x + 0.35, 4.2, 0.75)
            s.lamp(x, 4.8, 1.2, 2400, 3, r=10, rad=0.3, **({'live': True} if i % 3 == 1 else {}))
            if i < 6:
                c = x + (L - 4) / 12
                s.mouldframe(GILT, c, 7.2, 2.6, 5.5, 0.25)
                s.ext(GILT, list(arc(1.55, 0, PI, 12, c, 10.2)) + list(arc(1.3, PI, 0, 12, c, 10.2)), 0.1)
                if i in (1, 4): s.curtain(VEL, c, 2.5, 5.4, 4.5, 0.12, 10, 0.08)
                else: s.pic(['art14', 'art8', 'art5', 'art2', 'art0', 'art11'][i], c, 7.2, 3.4, w=2.2, frame='gold')
                if i == 2:
                    with s.at(0, 0, 0.08): s.sign('EXIT', c, 3.3, 0.4, fg='#ff5030', bg='#200804', e=3, d=0.08, f='deco', border=False)
                    s.lamp(c, 3.2, 0.9, '#ff4020', 1.0, r=6, bake=False, name='exit')
        s.trim(GILT, 'cornice', -L / 2, L / 2, H - 1, 0.3, 3); s.trim(PLAST, 'crown2', -L / 2, L / 2, H, 0, 4)

# ------------------------------------------------------------------ ceiling, dome, chandelier
s.ceil(PLAST2, -HW, ZF, HW, ZB, H)
for z in np.arange(ZF + 2, ZB, 4.2):
    if abs(z - 1) < 5: continue
    s.box(PLAST, -HW, H - 0.7, z - 0.4, HW, H, z + 0.4, 0.04, skip='Y'); s.box(GILT, -HW, H - 0.78, z - 0.15, HW, H - 0.7, z + 0.15, 0)
for x in (-8, -4, 4, 8):
    for (a, b) in ((ZF, -4.5), (6.5, ZB)): s.box(PLAST, x - 0.25, H - 0.5, a, x + 0.25, H, b, 0.03, skip='Y')
for x in (-10.5, -6, -2, 2, 6, 10.5):
    for z in (-9, 9.9, 14.1):
        if z < ZB - 1: s.cyl(GILT, x, H - 0.12, z, 0.5, 0.12, 10, r2=0.7)
with s.at(0, H - 0.02, 1):
    for k, r in enumerate((6.5, 5.6, 4.6, 3.4)):
        s.add(GILT if k % 2 == 0 else PLAST, lathe([(r, -0.9 + k * 0.2), (r - 0.5, -0.9 + k * 0.2), (r - 0.5, -0.7 + k * 0.2), (r, -0.7 + k * 0.2)], 40), None)
        s.add(GILT if k % 2 == 0 else PLAST, lathe([(r, -0.7 + k * 0.2), (r - 0.5, -0.7 + k * 0.2), (r - 0.5, -0.9 + k * 0.2), (r, -0.9 + k * 0.2)], 40))
    s.add(Mat('plaster', '#3a4a6a'), disc(3.0, 32).flip(), T(0, -0.05, 0))
    for i in range(24): a = i * TAU / 24; s.beam(GILT, (math.cos(a) * 0.8, -0.1, math.sin(a) * 0.8), (math.cos(a) * 2.9, -0.1, math.sin(a) * 2.9), 0.06, 0.05, 0)
    s.add(lampglow('#ffb870', 2), torus(5.05, 0.05, 40, 4), T(0, -0.75, 0))
s['dome'] = [0, H - 0.2, 1]
# tiered deco chandelier
with s.at(0, 8.6, 1):
    s.rod(GILT, (0, 2, 0), (0, 4.4, 0), 0.05, 6)
    for k, (r, y) in enumerate(((0.5, 0), (0.9, 0.5), (1.4, 1.0), (1.9, 1.5))):
        s.lathe(lampglow('#ffd8a0', 1.6), 0, y, 0, [(r * 0.8, 0), (r, 0.5)], 16, angle=15); s.torus(GILT, 0, y + 0.5, 0, r, 0.05, 24, 5); s.torus(GILT, 0, y, 0, r * 0.8, 0.04, 20, 4)
        s.add(GILT, disc(r * 0.8, 16).flip(), T(0, y, 0))
        for i in range(16): a = i * TAU / 16; s.rod(GILT, (math.sin(a) * r * 0.8, y, math.cos(a) * r * 0.8), (math.sin(a) * r, y + 0.5, math.cos(a) * r), 0.02, 4, caps=False)
    s.lathe(GILT, 0, -0.6, 0, [(0, 0), (0.15, 0.3), (0.4, 0.6)], 12)
s.lamp(0, 8.2, 1, 2500, 14, r=22, rad=1.0, live=True)

# ------------------------------------------------------------------ balcony and back wall
BY = 5.2
s.box(PLAST, -HW, BY - 0.6, 9, HW, BY, ZB, 0.03)
with s.at(0, BY - 0.6, 9, N_):
    s.box(PLAST, -HW, 0, 0, HW, 1.7, 0.3, 0.03); s.raised(PLAST2, -HW, HW, 0.3, 1.4, 16, 0.12, GILT); s.box(GILT, -HW, 1.7, -0.05, HW, 1.85, 0.4, 0.03); s.box(GILT, -HW, -0.05, 0, HW, 0.12, 0.36, 0.02)
for r in range(4):
    s.box(CARP, -HW, BY, 10.5 + r, HW, BY + 0.4 * (r + 1), ZB, 0)
    for i in range(-18, 19):
        if abs(i) > 1: s.put('cinemaseat', i * 0.6, BY + 0.4 * (r + 1), 11 + r, PI, inst=True)
for x in (-9, -4.5, 4.5, 9): s.column(GILT, x, 9.6, 0.25, BY - 0.6, 0, kind='classic', n=12)
with s.at(0, 0, ZB, N_):
    s.wallface(DAM, -HW, HW, 0, H)
    for x in (-6, 6): s.pdoor(x, 2, 2.6, '#3a1a14', GILT, double=True); s.curtain(VEL, x - 1.6, 1, 3.2, 0, 0.2); s.curtain(VEL, x + 1.6, 1, 3.2, 0, 0.2)
    s.box(PLAST2, -3, 7.5, 0, 3, 10.5, 1.5, 0.03)
    for x in (-1.5, 0, 1.5): s.quad(lampglow('#c8d8ff', 6) if x == 0 else DARK, (x - 0.3, 8.7, 1.51), (0.6, 0, 0), (0, 0.5, 0))
s.setmark('projector', 0, 8.95, ZB - 1.6)

# ------------------------------------------------------------------ light
s.wash((0, SY, SZ + 1.5), SW, SH, (0, -0.1, 1), '#c8d4ff', 30)
s.key((0, SY, SZ + 6), (0, 0, 4), '#c8d4ff', 60, 120, bake=False, name='screen', r=25, rad=2.0)
s.key((0, H - 1.5, 1), (0, 0, 1.5), '#a8c0ff', 50, 70, bake=False, name='above', r=20, rad=1.0)
s.key((1.5, 5, 1), (0, 1.5, -3), '#ffd8b0', 6, 30, bake=False, name='spot', r=12)
s.fill(0, 5, 0, '#c0a890', 2, 20)

s.probe(0, 3, 0, (-HW, 0, ZF, HW, H, ZB))
s.xk = 0.8
s.look(background=[0, 0, 0], fog=dict(color=[0.01, 0.008, 0.008], density=0.006), grade='tungsten', vignette=0.35, far=200, vol=dict(density=0.012, lights=0.8, ambient=0.05), autoExposure=False)
s.fx('film', (0, 8.95, ZB - 1.6), target=[0, SY, SZ], scale=SW / 2)

s.shot('seat', (2.2, 1.17, 4), (0, 4.2, -16), 64)
s.shot('aisle', (2.2, 1.17, 4), (0, 1.5, -3), 40)
s.shot('wide', (-8, 4, 8), (3, 5, -14), 66)
s.shot('ceiling', (2.2, 1.17, 4), (0, 12, -1), 70)
s.shot('back', (0, 2, -9), (0, 5, 14), 66)
s.shot('dark', (2.2, 1.17, 4), (0, 4.2, -16), 64, events=['filmsnaps'])
s.establish('The Orpheus', (-6, 3.2, 7.5), (2, 4.5, -14), 58)
done(s)
