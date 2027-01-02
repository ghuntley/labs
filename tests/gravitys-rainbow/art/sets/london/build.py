"""A bombed south London terrace on a wet winter afternoon, and the ACHTUNG office off its east side."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from town import *
from PIL import Image, ImageDraw

s = Set('london'); R = s.R
s.outdoor(density=7, cell=0.35, volcell=1.2, vol=(-17, 0, -35, 17, 5, 23)); s.spp = 96; s.trimax = 150000; s.budget = 5e6; s.hero = 6
s.flooris('stone'); s.flooris('dirt', -17, -31, -6.3, -13); s.flooris('wood', 6.3, 5.5, 17, 16.5); s.indoors(6.6, 0, 5.5, 16.5, 3.4, 16.5)
s.weather('rain', 0.55); s.wet = 0.6

FX = 6.6   # building line
BRICK = Mat('stock', '#a89c90'); SOOT = Mat('sootbrick'); STUCCO = Mat('render', '#9a9488')
STYLES['london'].update(walls=[Mat('stock', '#a89c90'), Mat('stock2', '#a8a098'), Mat('stock', '#8c847c')], ground=Mat('render', '#847e74'), trim=Mat('render', '#8e877a'), frame=paint('#b0a898', 0.6))

# ------------------------------------------------------------------ street
ROAD = Mat('setts', '#a0a0a0'); WALK = Mat('flags', '#a8a8a8')
s.floor(ROAD, -4.2, -40, 4.2, 28)
with s.mode(lmk=0.2): s.floor(ROAD, -4.2, -140, 4.2, -40); s.floor(ROAD, -4.2, 28, 4.2, 120)
for sx in (-1, 1):
    a, b = sorted((sx * 4.2, sx * (FX + 0.4)))
    segs = [(-40, 28)] if sx > 0 else [(-40, -30.5), (-13.5, 28)]
    for z0, z1 in segs:
        s.floor(WALK, a, z0, b, z1, 0.0)
        k = sx * 4.2; bx(s, Mat('render', '#6a6864'), k - 0.12, -0.02, z0, k + 0.12, 0.012, z1, 'y')
    with s.mode(lmk=0.2): s.floor(WALK, a, -140, b, -40); s.floor(WALK, a, 28, b, 120)
for z in (-27, -9, 7, 17): s.fdecal('manhole', R.uniform(-2, 2), z, 0.8)
for i in range(10): s.fdecal(R.choice(['oil', 'dirt', 'stain']), R.uniform(-3.5, 3.5), R.uniform(-34, 22), R.uniform(1.2, 3), ry=R.uniform(0, 6), a=0.6)

# ------------------------------------------------------------------ frontages
H = dict(on=0.14, tape=0.15, light=1.5, e=1.0)


def run(x, z0, z1, ry, specials=(), **o):
    """Houses along z between z0 < z1. specials: [(zc, w, kwargs)]"""
    for cz, w, m in lots(R, z1, z0, [(c, w) for c, w, _ in specials], 5.2, 6.8):
        k = dict(H); k.update(o); fl = R.choice([3, 3, 4])
        if m: k.update(next(v for c, ww, v in specials if c == cz)); fl = k.pop('floors', fl)
        if k.pop('skip', False): continue
        s.house(x, cz, ry, w, fl, k.pop('style', 'london'), **k)


def laundry(s, w, gh):
    s.shopfront(w, 'Excelsior Laundry', '#2c3a4a', '#e0d8c0', 'kitchen', True, 1.1, 3, gh, 'old', 'SHIRTS · COLLARS · HOUSEHOLD', door=0.0)
    for i in range(2): s.box(STUCCO, -0.8, 0, -0.8, 0.8, 0.3 - i * 0.15, -0.3 + i * 0.3, 0.01, skip='y')
    s.put('basket2', 1.3, 0, 0.35, 0.2, 1.8); s.add(cloth('#c8c4b8'), cushion(0.5, 0.15, 0.35, 0.5), T(1.3, 0.3, 0.35)); s.put('sacks2', 1.9, 0, 0.3, 0.4)
    s.steam(0, 0.1, 0.3, 0.6)


def officefront(s, w, gh):
    # local +x runs toward +z on the east side; centre z = 11
    L = lambda z: z - 11.0
    hs = [(L(11.25), 0, 2.2, 2.7), (L(7.6), 0.9, 1.6, 1.7), (L(14.5), 0.9, 1.6, 1.7)]
    s.wallface(STUCCO, -w / 2, w / 2, 0, gh, hs, 0.4)
    s.rectframe(paint('#1c2420', 0.5), L(11.25), 1.35, 2.2, 2.7, 0.14, 0.08, bottom=False)
    s.trim(STUCCO, 'hood', L(11.25) - 1.5, L(11.25) + 1.5, 3.1, 0.05, 1.5)
    s.sign('A.C.H.T.U.N.G.', L(11.25) + 1.75, 1.7, 0.22, fg='#d8c080', bg='#1a1a1a', e=0, d=0.01, f='serif')
    s.walllamp(L(11.25) - 1.6, 2.9, 2500, 2, 0.6, 10, live=True)
    for z in (7.6, 14.5): s.trim(STUCCO, 'sill', L(z) - 0.9, L(z) + 0.9, 0.9); bx(s, STUCCO, L(z) - 0.9, 2.6, 0, L(z) + 0.9, 2.85, 0.03)
    s.put('sandbags3', L(7.6), 0, 0.3, 0, 0.9)


pub = dict(name='The Rose & Crown', c='#3a1414', room='pub', e=1.3, light=5, f='fat', sub='WINES · SPIRITS · ALES')
chips = dict(name='J. Fryer & Sons', c='#23382c', room='shop', e=1.2, light=4, f='slab', sub='FISH SUPPERS', awn='#7a3a2a')
news = dict(name='H. Cobb, Newsagent', c='#1e2a3a', room='books', e=1.0, light=3, f='serif', sub='TOBACCONIST')
shut = dict(name='Pell & Daughter', c='#4a4030', room='empty', on=False, f='old', sub='DRAPERS', tape=True)
run(FX, -40, 28, W_, [(4.0, 5.6, dict(shop=laundry)), (11.0, 11.0, dict(shop=officefront, D=11, floors=4, gh=3.6)), (-12, 7.5, dict(shop=pub, wall=Mat('rbrick3', '#a09088'))), (20.5, 6, dict(shop=shut))])
with s.at(FX, 0, -12, W_): s.hangsign(3.4, 4.6, 'ROSE & CROWN', '#e0c070', '#3a1414', 1.0, 0.8, 'fat'); s.put('keg', -3.2, 0, 0.5); s.put('keg', -2.5, 0, 0.45, 1)
run(-FX, -13.5, 28, E_, [(-8.5, 6.5, dict(shop=chips, sides='r')), (9, 6, dict(shop=news))])
run(-FX, -40, -30.5, E_, [(-33.5, 6, dict(sides='l'))])
with s.mode(lmk=0.25):
    for sx, ry in ((1, W_), (-1, E_)):
        run(sx * FX, -110, -40, ry, near=False, light=0); run(sx * FX, 28, 90, ry, near=False, light=0)
    # a railway viaduct closes the north end and a church the south
    with s.at(0, 0, -75, S_):
        for i in range(-3, 4): s.archway(SOOT, i * 12, 9, 5, 8, 1.5, top=12)
        bx(s, SOOT, -42, 12, -4.2, 42, 12.5, 4.2, ''); bx(s, Mat('render', '#6a665e'), -42, 11.6, 4, 42, 12, 4.3)
        for i in range(-3, 5): bx(s, SOOT, i * 12 - 7, 0, 4, i * 12 - 5, 11.6, 4.6)
        for i in range(4): bx(s, paint('#3a2420', 0.6), -20 + i * 13, 12.5, -1.4, -8 + i * 13, 16, 1.4, 'y')
    s.spire(6, 120, 60, 0, Mat('portland', '#908880'), 9)
    s.cityblock(0, 105, 40, 14, 16, 0, 0, 'far_dark')
with s.at(-FX, 0, 9, E_):
    # news bill
    with s.at(-2.2, 0, 0.5, 0.3):
        s.box(wood('#4a3a2a'), -0.3, 0, -0.02, 0.3, 0.9, 0.02, 0); s.panel(art.M(pics.notice([('Evening Courier', 0.7, 'fraktur'), ('ANOTHER', 1.3), ('INCIDENT', 1.3), ('IN SOUTH', 1.3), ('LONDON', 1.3)], accent='#a02020')), 0, 0.48, 0.025, 0.52, 0.7)
for (x, z, ry, p) in ((-FX, 14.2, E_, 'poster0'), (FX, -17.5, W_, 'poster4'), (-FX, 1.0, E_, 'poster3'), (FX, -24, W_, 'poster7'), (-FX, -12.6, E_, 'poster5')):
    with s.at(x, 0, z, ry): s.poster(p, 0, 1.6, 0.75, z=0.1, tilt=R.uniform(-0.03, 0.03))
with s.at(-FX, 0, -12.9, E_): s.sign('GALENA STREET  S.E.', 0.6, 3.3, 0.3, fg='#1a1a1a', bg='#d8d4c8', e=0, d=0.03, f='cond')
with s.at(FX, 0, -27, W_): s.stencil('SHELTER', 0, 2.0, 0.4, '#d8d0b0', z=0.1)

# ------------------------------------------------------------------ bomb site
CX, CZ = -12.5, -21.5


def ground(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    r = np.hypot(x - CX, (z - CZ) * 0.8); n = noise2(x * 0.4, z * 0.4, 5)
    edge = np.clip(np.minimum.reduce([x + 16.5, -6.5 - x, z + 30.5, -13.5 - z]) / 3, 0, 1)
    dip = -0.25 * np.exp(-(r / 3.0) ** 2)
    rim = 0.35 * np.exp(-((r - 4.5) / 1.5) ** 2)
    out = np.clip((-x - 14.8) / 3, 0, 1) * 3.0 + np.clip((np.abs(z + 22) - 7.0) / 2, 0, 1) * 1.3
    return (dip + rim) * edge + (n - 0.5) * 0.4 * edge + out * (0.6 + n)


s.terrain(Mat('rubble', '#b0a8a0'), -22, -32, -4.2, -12, ground, 44, 48)
s.fdecal('scorch', CX, CZ, 7, y=-0.12, a=0.8)
# exposed party walls with the ghosts of rooms
for z, ry, papers in ((-30.5, S_, ['wp_floral', 'wp_stripe', 'wp_damask2', 'morris']), (-13.5, N_, ['wp_damask', 'wp_trellis', 'wp_floral', 'wp_stripe'])):
    with s.at(-13, 0, z, ry):
        for f in range(3):
            for k in range(2):
                x0 = -5 + k * 5 + 0.15; y0 = f * 3.3 + 0.2
                s.quad(Mat(papers[(f + k * 2) % 4], '#a09890'), (x0, y0, 0.02), (4.7, 0, 0), (0, 3.0, 0))
                bx(s, wood('#3a2c22'), x0, y0, 0.02, x0 + 4.7, y0 + 0.18, 0.05)
            bx(s, Mat('brokenplaster'), -5, f * 3.3 + 3.2, 0, 5, f * 3.3 + 3.5, 0.12)
            for i in range(12):
                if R.random() < 0.55:
                    px = -4.8 + i * 0.85; L = R.uniform(0.4, 2.6); s.joist((px, f * 3.3 + 3.3, 0), (px + R.uniform(-0.2, 0.2), f * 3.3 + 3.3 - R.uniform(0, 1.2) * L * 0.5, L), c='#3a2e24')
            # chimney breast and grate
            cx = 0.0; bx(s, Mat(papers[f % 4], '#a09890'), cx - 0.9, f * 3.3 + 0.2, 0, cx + 0.9, f * 3.3 + 3.3, 0.4, 'zy')
            bx(s, BLACKIRON, cx - 0.55, f * 3.3 + 0.2, 0.4, cx + 0.55, f * 3.3 + 1.3, 0.46); bx(s, DARK, cx - 0.3, f * 3.3 + 0.2, 0.46, cx + 0.3, f * 3.3 + 1.0, 0.47)
            bx(s, wood('#4a3a2c'), cx - 0.7, f * 3.3 + 1.3, 0.4, cx + 0.7, f * 3.3 + 1.38, 0.62, '')
            if R.random() < 0.8:
                with s.at(R.choice([-3, 3]), f * 3.3 + 2.0, 0.03, rz=R.uniform(-0.3, 0.3)): s.pic(art.pick('art', R.randrange(16)), 0, 0, 0.6, frame='wood')
        s.decal('soot', -2, 8.5, 6, 3, z=0.03, a=0.7); s.decal('leak', 2.5, 5.5, 5, 2.5, z=0.03, a=0.7)
        s.chimstack(0, 10, -0.6, 2.4, 3.5, BRICK, 4)
# back wall, half standing
with s.at(-17.5, 0, -22, E_):
    s.ruinwall(Mat('brokenbrick', '#a09890'), -9, 9, 10, 6, 0.5, [(c, f * 3.3 + 1, 1.1, 1.8) for f in range(3) for c in (-6, -2, 2, 6)], 1.3, seed=4)
    s.chimstack(-4, 6, 0.3, 2.0, 6.5, BRICK, 3); bx(s, BRICK, -5, 0, 0, -3, 6, 0.65)
    for f in range(3):
        bx(s, BLACKIRON, -4.5, f * 3.3 + 0.6, 0.65, -3.5, f * 3.3 + 1.6, 0.7); bx(s, DARK, -4.25, f * 3.3 + 0.6, 0.7, -3.75, f * 3.3 + 1.3, 0.71)
        if f < 2: s.quad(Mat(['wp_damask', 'wp_floral'][f], '#908880'), (2.8, f * 3.3 + 0.3, 0.02), (2.4, 0, 0), (0, 2.8, 0)); s.quad(Mat('wp_stripe', '#908880'), (-8.6, f * 3.3 + 0.3, 0.02), (1.8, 0, 0), (0, 2.8, 0))
        bx(s, Mat('boards2', '#706050'), -8.5, f * 3.3 + 3.2, 0, -5.2 + f, f * 3.3 + 3.4, 1.6 - f * 0.5, '') if f < 2 else None
    s.decal('soot', 0, 6, 8, 3, z=0.03, a=0.8)
    s.ruinwall(BRICK, 2, 8, 4, 6.5, 0.4, [(5, 1, 1.1, 1.8)], 0.8, z=1.2, seed=8)
with s.at(-19, 0, -22, E_):
    for k in (-5, 4): s.ruinwall(SOOT, k - 4, k + 4, 3, 2, 0.4, (), 0.8, z=-6)
with s.mode(lmk=0.2):
    for i in range(5): s.cityblock(-34 - (i % 2) * 8, -44 + i * 11, 12, 10, 9 + (i * 7) % 5, 0, PI / 2, 'far_dark' if i % 2 else 'far_brick')
with s.at(-9, 0, -30.3, S_): s.ruinwall(BRICK, -2.4, 2.4, 5.5, 1.5, 0.4, [(-1, 1, 1.0, 1.6)], 0.6, z=0.6, seed=2)
with s.at(-8.5, 0, -13.7, N_): s.ruinwall(BRICK, -2, 2, 1.2, 4.5, 0.4, (), 0.6, z=0.6, seed=3)
# a leaning remnant that threatens the street
with s.at(-6.9, 0, -29.3, E_, rx=0.06): s.ruinwall(BRICK, -1.2, 1.2, 7.5, 6, 0.45, [(0, 4.2, 1.0, 1.7)], 0.5, seed=11)
s.block(-7.4, -30, -6.4, -28.2, 3)
for i in range(3): s.joist((-4.8, 0, -29.8 + i * 0.7), (-6.6, 4.5, -29.8 + i * 0.7), 0.15, 0.15, '#6a5640')

s.put('rubble2', -14.2, -0.2, -28, 0.4, 0.75); s.put('rubble1', -10.25, -0.1, -21.25, 1.0, 0.6); s.put('rubble4', -18.5, 0.8, -18, 2, 1.2); s.put('rubble2', -19, 1.0, -25, 1, 1.1)
for i, (x, z, k) in enumerate(((-15, -15.5, 1.5), (-11, -29.5, 1.4), (-5.6, -25, 0.8), (-12.5, -14.6, 1.6), (-15.8, -19.5, 1.8), (-16, -23.5, 1.6), (-7.6, -14.4, 1.0), (-9.6, -29.8, 1.0), (-5.5, -21, 0.6))): s.put('rubble3', x, float(ground(x, z)) - 0.1, z, i * 1.3, k)
s.put('rubble1', -16.3, 0.3, -21.5, 2.0, 1.0); s.put('rubble1', -13.5, 0.1, -14.3, 0.2, 0.8); s.put('rubble4', -11.5, 0.0, -30.2, 0.1, 0.7)
# a collapsed floor leaning on the heap
with s.at(-15.5, 1.2, -17.5, 1.2, rz=0.5):
    for i in range(9): s.box(Mat('boards2', '#807060'), -1.6 + R.uniform(0, 0.6), 0, i * 0.2 - 0.9, 1.6 - R.uniform(0, 0.8), 0.04, i * 0.2 - 0.72, 0)
with s.at(-12, 0.6, -29.3, 0.3, rx=0.9):
    for i in range(7): s.box(Mat('boards2', '#807060'), -1.4 + R.uniform(0, 0.5), 0, i * 0.2 - 0.7, 1.4 - R.uniform(0, 0.6), 0.04, i * 0.2 - 0.52, 0)
BM = (Mat('rbrick', '#908880'), Mat('stock', '#807870'), Mat('rubble'))
for (cx, cz) in ((-9, -16), (-14, -20), (-10, -25), (-7, -22), (-12, -18.5), (-5, -23), (-11, -27.5)):
    s.bricks(cx - 1.5, cz - 1.5, cx + 1.5, cz + 1.5, 30, lambda x, z: float(ground(x, z)), BM)
s.bricks(-16, -30, -7, -14, 70, lambda x, z: float(ground(x, z)), BM, 1.8, 0)
for i in range(14):
    x, z = R.uniform(-18, -14.5) if i < 8 else R.uniform(-15, -9), R.uniform(-29, -15) if i < 8 else R.choice([-29.6, -14.4])
    a = R.uniform(0, 6); L = R.uniform(2, 4.5); y = float(ground(x, z))
    s.joist((x, y, z), (x + math.cos(a) * L * 0.7, y + R.uniform(0.2, 2.5), z + math.sin(a) * L * 0.7), c=R.choice(['#3a2e24', '#5a4836', '#2a221c']))
for i in range(10):
    x, z = R.uniform(-15, -7.5), R.uniform(-29, -15)
    s.add(wood(R.choice(['#4a3a2c', '#2e2620'])), rbox(R.uniform(0.8, 2), 0.03, 0.16), xf(x, float(ground(x, z)) + 0.03, z, R.uniform(0, 6), 0, R.uniform(-0.1, 0.1)))
# what is left of a household
s.put('ironbed', -15.2, 0.2, -26.3, 0.7, rx=0.2, rz=0.15); s.put('wchair', -14.6, 0.1, -16.2, 2, rx=1.3); s.put('radiator', -16.2, 0.5, -20, 1.4, rx=-0.4)
s.put('armchair', -10.4, 0.3, -21.3, 2.2, rx=0.15, rz=-0.2, far=1)
with s.at(-13.6, 0.3, -27.2, 0.5, rx=-1.2): s.pdoor(0, c='#4a5a48')
# f1 broken bricks and half a teapot
g1 = float(ground(-8, -18)); s.put('rubble3', -8.2, g1 - 0.15, -18, 0.5, 0.7); s.put('teapot', -7.9, g1 + 0.12, -17.9, 1, 1.4, rz=0.5); s.setmark('f1', -8, g1 + 0.35, -18)
# f2 fallen beam and a stopped clock
g2 = float(ground(-12.5, -24.5)); s.joist((-14.5, g2 + 1.6, -26.5), (-11.2, g2 + 0.1, -23.6), 0.25, 0.3); s.joist((-13.8, g2 + 0.1, -23.4), (-12.2, g2 + 1.0, -25.6), 0.15, 0.25, '#2e2620')
s.box(Mat('rbrick'), -12.8, g2 - 0.1, -24.7, -12.3, g2 + 0.3, -24.3, 0.01); s.put('mclock', -12.55, g2 + 0.3, -24.5, 1.0, 1.5); s.setmark('f2', -12.5, g2 + 0.5, -24.5)
# f3 twisted panel
g3 = float(ground(-8.5, -27)); u, v = np.meshgrid(np.linspace(-0.7, 0.7, 9), np.linspace(-0.5, 0.5, 7))
P = np.stack([u, 0.25 + 0.3 * np.sin(u * 2.5) + 0.2 * v * u * 2 + 0.03 * np.sin(u * 30), v], -1); two(s, Mat('rustcorr'), grid(P), xf(-8.7, g3, -27.2, 0.6))
s.setmark('f3', -8.5, g3 + 0.45, -27)
s.smoke(-13, 0.2, -22, 1.6); s.smoke(-15, 1, -27.5, 1.2); s.fx('embers', (-13.5, 0.5, -26.5), scale=1.0); s.lamp(-13.5, 1.2, -25.5, 1900, 4, r=9, live=True); s.fire(-13.8, 0.6, -26.8, 0.8)
# cordon
for z in (-28.5, -25.5, -17.5): s.put('trestle', -6.0, 0, z, PI / 2 + R.uniform(-0.1, 0.1))
s.put('sandbags', -5.6, 0, -14.6, PI / 2 - 0.3, 0.8)
for z in (-27, -19.2):
    s.cyl(enamel('#8a1c14'), -5.9, 0, z, 0.1, 0.2, 10); s.ball(lampglow('#ff3010', 6), -5.9, 0.28, z, 0.08, 8); s.lamp(-5.9, 0.5, z, '#ff5020', 0.5, r=4)
s.put('handcart', -3.9, 0, -35.5, 0.3); s.put('bstove', -5.3, 0, -12.6); s.fire(-5.3, 0.9, -12.6, 0.6); s.lamp(-5.3, 1.4, -12.6, 1900, 3, r=9, rad=0.2, live=True)
s.block(-5.7, -13, -4.9, -12.2, 1)
s.tube(cloth('#6a5a48', 'canvascloth'), spline([(-2, 0.04, -36), (-4, 0.04, -30), (-5.5, 0.04, -24), (-9, -0.05, -22.5)], 8), 0.04, 6)
s.keyon('cordon', 1, '#b0c0e0', 1.5, 3, 3.5)

# ------------------------------------------------------------------ street furniture
# blast walls, hoardings and the clutter of a long war
for (x, z, ry) in ((FX, -20.5, W_), (-FX, 3.6, E_)):
    with s.at(x, 0, z + 0.0, ry):
        s.box(Mat('rbrick', '#908880'), -1.3, 0, 0.5, 1.3, 2.2, 0.85, 0, skip='y'); s.stencil('E.W.S.' if x > 0 else 'A.R.P. POST 7', 0, 1.5, 0.3, '#d8d0b8', z=0.85)
        s.poster('poster4' if x > 0 else 'poster0', 0.7, 0.8, 0.6, z=0.85)
s.block(5.7, -21.8, 6, -19.2, 2); s.block(-6, 2.3, -5.7, 4.9, 2)
s.put('barrels', -1.5, 0, 27.5, 0.2, far=1); s.put('car', 2.5, 0, -42, 0.2, far=1)
for z in (-30, -6, 14): s.cable(rubber(), (-FX, 7.5, z), (FX, 7.8, z + 3), 0.7, 0.012); s.cable(rubber(), (-FX, 8.2, z + 1), (FX, 7.6, z - 2), 0.9, 0.01)
s.put('pillarbox', -5.0, 0, -3.0, E_); s.block(-5.3, -3.3, -4.7, -2.7, 1.5); s.setmark('p1', -5.0, 1.2, -3.0)
s.setmark('p2', 6.2, 0.8, 4.0)
s.gameprop('car', 4.6, 0, -3.75, 0)
s.put('sandbags2', -5.2, 0, 15.5, PI / 2, 0.85); s.put('phonebox', -5.9, 0, 18.6, E_); s.block(-6.4, 18.1, -5.4, 19.1, 2.5)
s.setmark('p3', -3.6, 0, 19.2, N_ + 0.3)
for i, (x, z) in enumerate(((-4.5, -11), (4.5, -22), (4.5, 0.5), (-4.5, 6), (-4.5, 20.5), (4.5, 17), (-4.5, -33))):
    s.gaslamp(x, z, 3.8, 2400, 5 if i < 6 else 3, 12, **({'live': True} if i in (0, 2, 3, 4) else {}))
for z in (-60, -48, 40, 55): s.gaslamp(4.5 if z % 4 else -4.5, z, 3.8, 2400, 4, 12)
s.put('trashcan', 6.1, 0, -6.8, 1); s.put('trashcan', -6.2, 0, 1.6, 2); s.put('churn', -6.2, 0, -5.0); s.put('wcrate3', -6.2, 0, 12.6, 0.2); s.put('wcrate', 6.1, 0, 24, 0.1)
s.put('handcart', 5.6, 0, -28, 0.1); s.block(5.0, -29.5, 6, -26, 1)
for z in (-36.5, 24.5):
    for x in (-2.6, 0, 2.6): s.put('trestle', x, 0, z, R.uniform(-0.05, 0.05) + (PI if z > 0 else 0))
s.litter(-6, -34, 6, 22, 40, kinds=('paper', 'leaf', 'paper'))
for (x, z) in ((11, -20), (-11, 5), (11, 20), (-11, -36)): s.smoke(x, 15, z, 1.5)
s.crowd('london', 5, paths=[[[-5.2, 30], [-5.2, 80]], [[5.2, 80], [5.2, 30]], [[-2, 40], [3, 70]]])

# ------------------------------------------------------------------ the office
def carpic():
    """A surveillance snapshot of a black saloon."""
    w, h = 384, 256; im = Image.new('L', (w, h), 150); d = ImageDraw.Draw(im); r = random.Random(3)
    d.rectangle([0, 0, w, 150], fill=105)
    for i in range(8): d.rectangle([i * 50 + 10, 20, i * 50 + 36, 80], fill=60); d.rectangle([i * 50 + 12, 100, i * 50 + 34, 150], fill=70)
    d.rectangle([0, 150, w, h], fill=125)
    d.rounded_rectangle([60, 130, 330, 190], 18, fill=22); d.chord([110, 88, 270, 190], 180, 360, fill=25); d.rectangle([130, 125, 260, 150], fill=25)
    d.polygon([(140, 132), (150, 106), (190, 102), (190, 132)], fill=95); d.polygon([(198, 132), (198, 102), (235, 106), (250, 132)], fill=95)
    for x in (110, 280): d.ellipse([x - 26, 164, x + 26, 216], fill=12); d.ellipse([x - 11, 179, x + 11, 201], fill=110)
    d.rectangle([322, 140, 334, 175], fill=140)
    a = np.asarray(im, np.float32) / 255; a = art.blur(a, 1.6, False); y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    a = a * (1 - 0.5 * ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 2) + (np.random.default_rng(1).random((h, w)) - 0.5) * 0.12
    a[:10] = a[-10:] = 0.85; a[:, :10] = a[:, -10:] = 0.85
    return dict(c=np.dstack([a, a * 0.95, a * 0.86]).astype(np.float32), r=0.4)
art.CAT['carpic'] = (carpic, 1.5)

OX0, OX1, OZ0, OZ1, OH = 7.0, 16.3, 5.7, 16.3, 3.2
s.layout(walk=[[-6, -34, 6, 22], [-16, -30, -6, -14], [5.8, 10.3, 7.5, 12.2], [7.3, 6, 16, 16]])
TW = wood('#3e2c20')
holes = dict(w=[(11.25, 0, 2.2, 2.7), (7.6, 0.9, 1.6, 1.7), (14.5, 0.9, 1.6, 1.7)], s=[(12, 0.9, 1.8, 1.7)])
with s.mode(lmk=2.5):
    W = s.room(OX0, OZ0, OX1, OZ1, OH, Mat('ofloor', '#b0a090'), {'*': Mat('wornplaster', '#c8c0a8'), 'e': Mat('wp_stripe', '#b0a898')}, Mat('plaster', '#b8b0a0'), holes, 0.4,
               skirt='skirt', crown='crown', wains=(Mat('wainscot', '#5a6048'), 1.0), trimc=TW)
s.floor(Mat('checker'), FX - 0.4, 10.15, OX0, 12.35, 0.004)
s.blocker(OX1, 0, OZ0, OX1 + 0.5, 4, OZ1); s.blocker(OX0, 0, OZ0 - 0.5, OX1, 4, OZ0); s.blocker(OX0, OH, OZ0, OX1, OH + 0.5, OZ1)
s.beams(TW, OX0, OZ0, OX1, OZ1, OH, 2.6, 0.16, 0.2, 'z')
cell = s.cell; s.cell = 0.2
with W['w'] as w:
    s.doorway(lx(w, 11.25), 2.2, 2.7, frame=TW)
    for z in (7.6, 14.5): s.inwin(lx(w, z), 0.9, 1.6, 1.7, 0.4, light=3, c='#a8b8d0', drape_='#22201e', dtex='tweed', tape=True)
    s.put('radiator', lx(w, 7.6), 0, 0.15)
    # the snapshot pinned beside the window
    x = lx(w, 13.1); s.pinboard(x, 1.6, 0.9, 1.0, 5, False); s.panel(art.M('carpic'), x, 1.62, 0.06, 0.6, 0.4); s.setmark('car', x, 1.62, 0.1)
with W['s'] as w:
    s.inwin(lx(w, 12), 0.9, 1.8, 1.7, 0.4, light=3, c='#a8b8d0', pane=lampglow('#8090a8', 0.8))
    s.against('bookcase', lx(w, 9.2)); s.against('wfilecab', lx(w, 14.2)); s.against('wfilecab', lx(w, 14.75)); s.against('filecab', lx(w, 15.3))
    s.put('folders0', lx(w, 14.2), 1.35, 0.35, 0.2); s.put('folders2', lx(w, 14.75), 1.35, 0.35, -0.3); s.put('helmet', lx(w, 15.3), 1.32, 0.35)
    s.pdoor(lx(w, 10.5), 0.9, 2.1, '#4a5040', TW); s.put('wclock', lx(w, 10.5), 2.7, 0.01, sc=1.3)
with W['n'] as w:
    # the ukulele on its hook
    x = lx(w, 9.0); bx(s, TW, x - 0.5, 1.55, 0, x + 0.5, 1.65, 0.03)
    s.put('uke', x, 0.85, 0.08, 0, 1.25, rz=0.08); s.setmark('uke', x, 1.15, 0.15)
    s.put('helmet', x + 0.35, 1.45, 0.12, 0, 1, rx=1.3)
    s.poster('poster6', lx(w, 8.0), 1.7, 0.7, tilt=-0.03); s.poster('poster2', lx(w, 10.2), 1.75, 0.6, tilt=0.04)
    s.against('pigeonholes', lx(w, 12.2), y=0.9); s.counter(lx(w, 11.4), lx(w, 13.0), 0.45, 0.9, wood('#6a4a2c'), Mat('table'), z=0.45, rail=False, over=0.02)
    s.pic('mapeurope', lx(w, 14.6), 1.9, 1.2, frame='wood')
    s.against('wtable4', lx(w, 14.6)); s.put('radio', lx(w, 14.4), 0.83, 0.3); s.put('kettle1', lx(w, 15.05), 0.83, 0.3, 2)
with W['e'] as w:
    x = lx(w, 10.3); mp = pics.crop('mapwall', 'maplondon', (0.3, 0.3, 0.75, 0.75), (1024, 800))
    s.pic(mp, x, 1.75, 1.9, w=2.6, frame='wood'); s.pins(x, 1.75, 2.3, 1.6, 70); s.setmark('map', x, 1.75, 0.1)
    s.shelving(lx(w, 12.2), lx(w, 15.2), 2.0, 0.4, 5, wood('#6a4a2c'), flat='files')
    s.against('coatstand', lx(w, 6.9), 0.2); s.poster('poster1', lx(w, 8.1), 2.2, 0.6)
s.keep = ['mapwall']
s.layout(block=[b for b in s.L['blocks'] if b[0] < 7] + [[10, 7.5, 11.8, 8.4, 0.8], [12.4, 7.5, 13.3, 9.3, 0.8], [15.6, 12.1, 16, 15.3, 2], [11.4, 6, 15.3, 6.4, 1], [8.5, 15.6, 9.9, 16, 2], [13.9, 15.5, 16, 16, 1.3]])

# Slothrop's sedimentary desk
s.put('wdesk', 10.9, 0, 7.95, 0, (1.15, 1, 1.1)); Y = 0.765
s.put('mess0', 10.9, Y, 7.95, 0.1); s.put('mess1', 11.2, Y + 0.01, 8.0, 1.4, 0.8); s.put('folders0', 10.3, Y, 7.75, 0.4); s.put('folders1', 10.32, Y + 0.06, 7.76, 1.0); s.put('folders2', 11.5, Y, 7.75, 0.7)
s.put('bookstack', 10.7, Y, 7.7, 0.3); s.put('mug', 11.25, Y, 8.2); s.put('mug', 10.5, Y, 8.25, 2); s.put('ashtray', 11.0, Y + 0.02, 8.25); s.put('cheesebox', 11.2, Y + 0.02, 7.7, 0.4, 1.3)
s.put('typewriter', 10.9, Y + 0.02, 7.95, 0.25); s.put('bottle4', 10.15, Y, 8.0); s.put('desklamp', 11.65, Y, 7.7, -0.6, 0.8, far=1)
s.lamp(11.5, 1.5, 7.9, 2700, 1.2, r=5)
s.setmark('desk', 10.9, 0.98, 8.0)
s.put('tray', 11.6, Y + 0.01, 8.15, 0.2); s.paper(pics.doc('MEMORANDUM', 'Subject: Lt. T. Slothrop.\nTo be reassigned for observation with immediate effect.\nAuthority: [      ]', 'SECRET'), 11.6, Y + 0.06, 8.15, 0.21, 0.2); s.setmark('memo', 11.6, 0.95, 8.15)
# the black fragment
with s.at(10.3, Y + 0.03, 8.15, 0.5):
    s.paper('news1', 0, -0.005, 0, 0.3, 0.2); two(s, Mat('scuffed', '#18181a', 0.7, 0.3), lathe([(0.25, -0.09), (0.26, 0.0), (0.25, 0.09)], 6, -0.45, 0.45), T(0, -0.2, 0) @ Rx(-PI / 2))
s.setmark('frag', 10.3, 0.88, 8.15)
s.put('bentchair', 10.9, 0, 8.85, PI + 0.4); s.put('mess2', 10.0, 0, 8.9, 1, tint='#a09888'); s.put('folders1', 9.8, 0, 7.6, 0.3, 1.5)
# Tantivy's immaculate desk
s.put('wdesk', 12.85, 0, 8.4, E_, (1.15, 1, 1.1)); s.put('banklamp', 12.65, Y, 7.85, E_); s.put('tray', 12.7, Y, 9.0, E_); s.put('phone', 12.7, Y, 8.65, E_); s.put('inkwell', 12.75, Y, 8.3, E_)
s.paper('paper', 13.0, Y + 0.004, 8.4, 0.21, E_); s.put('mug', 13.05, Y, 7.9)
s.setmark('desk2', 14.0, 0, 8.6, W_)
s.rug('rug0', 11.8, 11.8, 4.2, 3.0, c='#908070')
# a trestle of recovered debris and the day's files
y = s.desk(12.6, 13.6, 0.0, 2.0, 0.9, 0.8, Mat('table', '#a09080'), wood('#4a3a2a')); s.block(11.6, 13.15, 13.6, 14.05, 0.8)
s.put('folders0', 11.9, y, 13.5, 0.2); s.put('folders2', 11.95, y + 0.06, 13.5, 0.6); s.put('wcrate3', 13.2, y, 13.6, 0.1, 0.8); s.put('mess1', 12.5, y, 13.6, 0.3, 0.8, tint='#b0a898')
s.put('magnifier', 12.6, y + 0.03, 13.8, 0.4, rx=PI / 2); s.put('omcrate', 12.4, 0, 13.6, 0.1); s.put('box', 13.9, 0, 13.7, 0.4); s.put('box', 13.9, 0.34, 13.7, 0.9, 0.8)
for i in range(5): s.put(f'folders{i % 3}', 15.6, i * 0.08, 11.75, i * 0.4, 1.2)
s.put('wfilecab', 15.9, 0, 8.4, W_); s.put('wfilecab', 15.9, 0, 7.85, W_); s.block(15.5, 7.5, 16, 8.7, 1.3); s.put('folders1', 15.9, 1.35, 8.4, 1.2)
s.stack(['box'], 7.8, 9.4, 2, 0.3); s.put('mcrate', 8.0, 0, 6.4, 0.1, far=1)
s.put('clubchair', 9.0, 0, 14.3, 2.2); s.block(8.5, 13.8, 9.5, 14.8, 0.8); s.put('stable2', 9.9, 0, 15.0); s.put('wireless', 9.9, 0.55, 15.0, 2.6, 0.9)
s.put('globe1', 14.6, 0, 14.6, 1); s.block(14.3, 14.3, 14.9, 14.9, 1)
for (x, z) in ((11, 8.3), (13.5, 10.5), (11, 13.5)): s.pendant(x, 2.45, z, c=2700, i=2.6, r=0.24, live=True)
s.keyon('desk2', -1, 2900, 1.2); s.fill(12, 2.2, 11, 3000, 1.0, 9)
s.grime(5, a=0.4); s.cell = cell
s.probe(0, 1.8, -18); s.probe(0, 1.8, 6); s.probe(12, 1.6, 11, (OX0, 0, OZ0, OX1, OH, OZ1))

# ------------------------------------------------------------------ light
s.sky('overcast_soil_puresky', 1.0, sun=False, tint='#b8c4d8', sat=0.6, ground='#303030')
s.xk = 0.75
s.look(fog=dict(color=[0.2, 0.22, 0.26], density=0.012, height=40), grade='winter', rain=0.5, vignette=0.3, far=600, vol=dict(density=0.012, lights=1.0, ambient=0.15))
for t in ('stock', 'stock2', 'render', 'brokenbrick', 'rubble', 'sootbrick'): s.opts[t] = dict(wet=0.25, dirt=0.6, macro=0.8)
s.opts['setts'] = dict(wet=0.65, puddle=0.5, rain=0.6); s.opts['flags'] = dict(wet=0.6, puddle=0.4, rain=0.6)
for t in ('ofloor', 'wornplaster', 'wp_stripe', 'wainscot', 'plaster', 'checker'): s.opts[t] = dict(wet=0, rain=0)

s.shot('start', (1.5, 1.62, -7), (-6, 2.5, -20), 62)
s.shot('site', (-6.5, 1.7, -17), (-16, 3, -26), 64)
s.shot('street', (-1, 1.62, -10), (1, 2.5, 20), 62)
s.shot('north', (2, 1.7, 16), (-2, 3, -20), 60)
s.shot('office', (8.2, 1.62, 12.5), (14, 1.2, 8.5), 64)
s.shot('desk', (12.2, 1.6, 10.2), (10.6, 0.9, 7.6), 55)
s.establish('The incident', (3.5, 2.2, -6), (-10, 3, -22), 55)
s.establish('The feeling', (-2.5, 1.8, -12), (2, 2.5, 15), 55)
s.establish('The office', (8.2, 1.8, 13.5), (14, 1.2, 8.5), 55)
done(s)
