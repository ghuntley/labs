"""The morning after: wreckage for the villa.  blender -b --python wreck.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from soft import *

reset()
P = Pack('wreck', size=2048, ao=0.3)
C = cells('morning/arch/cells-villa.js'); ART = 'morning/art/villa.webp'
R = random.Random(11)

sheetm = mat('sheet', '#d6d2ca', 0.9, tex='cotton_jersey', tile=0.4, var=0.3, wrinkle=0.02, wscale=6, two=True)
terry = mat('terry', '#d8d2c6', 0.95, tex='terry_cloth', tile=0.3, var=0.5, bump=0.8, wrinkle=0.015, two=True)
def garment(n, c, t='cotton_jersey'): return mat(n, c, 0.9, tex=t, tile=0.3, var=0.5, wrinkle=0.02, wscale=8, two=True, mottle=0.08)
denim, red, navy, mustard, black = garment('denim', '#3a4c68', 'denim_fabric'), garment('red', '#8a2424'), garment('navy', '#232a3a'), garment('mustard', '#c09030', 'crepe_satin'), garment('black', '#1e1e22')
sheer = mat('sheer', '#d8d4cc', 0.9, tex='rough_linen', tile=0.4, var=0.3, wrinkle=0.02, two=True)
fluff = mat('fluff', '#e4e0d8', 1.0, tex='curly_teddy_natural', tile=0.2, var=0.4, bump=1.0, depth=0.01)
rust = mat('rust', '#b4521c', 0.85, tex='velour_velvet', tile=0.3, var=0.6, wrinkle=0.015, two=True)
grey = mat('grey', '#b8b2a8', 0.92, tex='rough_linen', tile=0.35, var=0.5, wrinkle=0.015, two=True)
card = mat('card', '#b89a70', 0.85, tex='Cardboard002', tile=0.5, var=0.6)
wood = mat('wood', '#33221a', 0.4, tex='Wood051', tile=1.0, var=1.2, wear=0.8, wear_col='#8a6444')
raw = mat('raw', '#a88458', 0.8, tex='Wood049', tile=0.6)

# ---------------------------------------------------------------- cloth
if (m := P.piece('wheap0', density=0.8)): m.add(crumple('h0', 2.2, 1.9, 1, 0.2, 0.6, 1000, thick=0.025, bend=3), sheetm, angle=90)
if (m := P.piece('wheap1', density=0.8)): m.add(crumple('h1', 1.7, 1.5, 4, 0.14, 0.62, 1400), sheetm, angle=90)
for i, mt in enumerate((denim, red, navy, mustard, black)):
    if (m := P.piece(f'wrag{i}', density=1.0)):
        if i in (0, 4): m.add(crumple(f'r{i}', 0.6, 1.1, 10 + i, 0.05, 0.78, 800, trousers), mt, angle=90)
        else: m.add(crumple(f'r{i}', 1.0, 0.8, 10 + i, 0.05, 0.72, 800, shirt), mt, angle=90)
if (m := P.piece('wtowel')): m.add(crumple('t0', 1.3, 0.75, 21, 0.08, 0.68, 600, thick=0.012), terry, angle=90)
if (m := P.piece('wtowel1')): m.add(crumple('t1', 1.0, 0.6, 22, 0.05, 0.72, 700), terry, angle=90)

if (m := P.piece('wcurtain', ground=False, density=0.6)):  # a sheer torn half off its track, 3 m tall, hanging from y 3.1
    def cur():
        f = lambda u, v: ((u - .5) * 2.2, 3.1 - v * 3.3, math.sin(u * 40) * 0.06)
        return relax(cloth(bm_grid(44, 48, f), [], frames=70, pin=lambda p: 1.0 if p.y > 3.09 and p.x < -0.3 else 0.0, bend=0.6, stiff=10), 2)
    m.add(decimate(face(cached('curtain2', cur), (0, 0, 1)), 2400), sheer, angle=90)
if (m := P.piece('wswing', ground=False, density=0.8)):  # knotted sheets slung from the ceiling
    for s in (-1, 1):
        pts = spline([(s * 0.55, 3.5, 0), (s * 0.46, 2.4, 0.05), (s * 0.38, 1.3, 0), (s * 0.33, 0.8, 0)], 40)
        rad = lambda i, a: (0.05 + 0.02 * math.sin(i * 0.5) + 0.03 * math.exp(-((i - 14) / 1.5) ** 2) + 0.03 * math.exp(-((i - 27) / 1.5) ** 2)) * (1 + 0.25 * math.sin(a * 4 + i * 0.7))
        m.loft(sheetm, [[(p.x + math.cos(a) * rad(i, a), p.y, p.z + math.sin(a) * rad(i, a)) for a in [k / 12 * TAU for k in range(12)]] for i, p in enumerate(pts)], angle=90)
    m.grid(sheetm, 14, 8, lambda u, v: ((u - .5) * 0.68, 0.82 - math.sin(u * PI) * 0.22 + abs(v - .5) * .12 * math.sin(u * PI) + 0.01 * math.sin(v * 20), (v - .5) * (0.12 + 0.3 * math.sin(u * PI))))

# ---------------------------------------------------------------- torn soft furnishings
def torn(m, mt, w, t, d, seed):
    r = random.Random(seed)
    def gash(q, n, u):
        g = math.exp(-((u.z - 0.2 * math.sin(u.x * 5 + seed)) / 0.18) ** 2) * sstep(0.9, 0.5, abs(u.x))
        return q - n * g * t * 0.45 * max(0, n.y)
    m.add(bm_soft(w, t, d, t * .45, n=(12, 4, 8), crown=0.02, wr=0.012, seed=seed, dent=gash), mt, T(0, t / 2, 0), angle=85)
    for i in range(8):
        x = r.uniform(-.35, .35) * w; z = 0.2 * math.sin(x / w * 10 + seed) * d / 2
        b = bm_ico(r.uniform(.03, .06) * (w / .6) ** .5, 1 if i % 2 else 2); warp(b, lambda p, i=i: p * (1 + .35 * nz(p, 30, i)))
        m.add(b, fluff, T(x, t * r.uniform(.8, 1.05), z + r.uniform(-.03, .03), s=(1.2, .8, 1)), angle=90)
    for i in range(8):
        a = r.random() * 6; q = r.uniform(.55, .9) * w; b = bm_ico(r.uniform(.015, .04), 1)
        m.add(b, fluff, T(math.cos(a) * q, .015, math.sin(a) * q * .8, s=(1.3, .6, 1)), angle=90)
if (m := P.piece('wtorn0', density=1.2)): torn(m, rust, 0.5, 0.15, 0.48, 1)
if (m := P.piece('wtorn1', density=1.0)): torn(m, grey, 0.9, 0.18, 0.8, 2)
if (m := P.piece('wtorn2', density=1.0)): torn(m, sheetm, 0.72, 0.16, 0.46, 3)

# ---------------------------------------------------------------- broken and toppled furniture
if (m := P.piece('wchair')):  # dining chair on its back, one leg snapped
    up = mat('up', '#7a3a22', 0.5, tex='leather_white', tile=0.4, var=0.8)
    m.push(0, 0.3, 0, rx=-PI / 2 + 0.12, rz=0.1)
    m.push(0, -0.45, 0)
    cushion(m, up, 0.46, 0.08, 0.44, 0, 0.42, 0, r=0.03, n=(6, 3, 6)); cushion(m, up, 0.44, 0.06, 0.4, 0, 0.75, -0.24, rx=PI / 2 - .15, c=True, r=0.025, n=(6, 3, 6))
    for sx in (-1, 1):
        m.tube(wood, [(sx * .2, 0, -.24), (sx * .2, .45, -.2), (sx * .2, .95, -.28)], 0.018, r1=0.015)
        if sx > 0: m.tube(wood, [(sx * .2, 0, .2), (sx * .2, .43, .19)], 0.014, r1=0.02)
        else: m.tube(wood, [(sx * .2, .3, .19), (sx * .2, .43, .19)], 0.018); m.cyl(raw, 0.015, 0.05, sx * .2, .26, .19, r2=0.002, seg=5)
    m.pop(); m.pop()
    m.tube(wood, [(0.5, 0.018, 0.3), (0.75, 0.018, 0.45)], 0.014, r1=0.018)
if (m := P.piece('wplanks')):
    for i in range(6):
        L = R.uniform(.3, .8); pts = [(0, 0), (L, 0.0), (L + .06, .02), (L - .02, .04), (L + .04, .07), (0, .07)]
        m.ext(wood if i % 2 else raw, pts, 0.02, R.uniform(-.4, .2), 0.012 + i * 0.012, R.uniform(-.3, .3), ry=R.random() * 6, rx=-PI / 2 + R.uniform(-.1, .1))
if (m := P.piece('wlampdown')):
    cer = mat('cer', '#b8ad9e', 0.3, tex='Travertine009', tile=0.6, var=1.5); sh = mat('sh', '#d8ccb4', 0.9, tex='rough_linen', tile=0.3, two=True)
    m.push(0, 0.16, 0, rz=PI / 2 + 0.22)
    table_lamp(m, cer, sh, slot('metal'), 0.66, 0.22); m.pop()
if (m := P.piece('wframe')):  # fallen picture
    m.push(0, 0.03, 0, rx=-PI / 2 + 0.05)
    for s in (-1, 1): m.box(wood, 0.8, 0.04, 0.03, 0, s * .3 - .02, 0); m.box(wood, 0.04, 0.64, 0.03, s * .4, -.32, 0)
    m.card(pic('art1', ART, C['art1']), 0.76, 0.56, 0, 0, 0.005); m.pop()

# ---------------------------------------------------------------- party debris
def pizza(m, x, y, z, ry=0, left=6, lid=1.9):
    top = pic('pbox', ART, C['pizzabox'], 0.8); pz = pic('pz', ART, C['pizza'], 0.6)
    m.push(x, y, z, ry=ry); S = 0.42
    m.box(card, S, 0.006, S, b=0)
    for s in (-1, 1): m.box(card, S, 0.045, 0.006, 0, 0, s * S / 2, b=0); m.box(card, 0.006, 0.045, S, s * S / 2, 0, 0, b=0)
    m.push(0, 0.045, -S / 2, rx=-lid if lid else 0)
    m.box(card, S, 0.006, S, 0, 0, S / 2, b=0); m.card(top, S, S, 0, 0.007, S / 2, rx=-PI / 2); m.pop()
    if left:
        bm = bmesh.new(); L = bm.loops.layers.uv.new('src'); c = bm.verts.new((0, .02, 0)); n = left * 4
        ring = [bm.verts.new((math.cos(i / 32 * TAU) * .18, .02 + (.008 if i % 2 else 0), math.sin(i / 32 * TAU) * .18)) for i in range(n + 1)]
        for a, b in zip(ring, ring[1:]):
            f = bm.faces.new((c, b, a))
            for l in f.loops: l[L].uv = (l.vert.co.x / .36 + .5, l.vert.co.z / .36 + .5)
        m.add(bm, pz)
    m.pop()
if (m := P.piece('wpizza', density=1.3)): pizza(m, 0, 0, 0, left=5, lid=1.8)
if (m := P.piece('wpizza1', density=1.3)): pizza(m, 0, 0, 0, left=0, lid=0); pizza(m, 0.03, 0.052, 0.02, 0.3, left=0, lid=0); pizza(m, -0.02, 0.104, 0, -0.2, left=3, lid=2.2)

cupm = mat('cup', '#b01c1c', 0.35, two=True); cupw = mat('cupw', '#e8e8e8', 0.4, two=True)
def cup(m, x, y, z, **r):
    m.push(x, y, z, **r); m.lathe(cupm, [(0, 0), (0.03, 0), (0.046, 0.115)], seg=12); m.lathe(cupw, [(0.047, 0.112), (0.047, 0.12), (0.044, 0.118), (0.029, 0.006), (0, 0.006)], seg=12); m.pop()
if (m := P.piece('wcup', density=2)): cup(m, 0, 0, 0)
if (m := P.piece('wcups', density=1.5)):
    cup(m, 0, 0, 0); cup(m, .15, .04, .05, ry=1, rz=PI / 2 - .13); cup(m, -.12, .04, .14, ry=2.5, rz=PI / 2 - .13); cup(m, .05, 0, -.14)

alu = mat('alu', '#b8b8bc', 0.3, metal=1)
cans = [pic(f'can{i}', ART, C[f'can{i}'], 0.3, metal=0.5) for i in range(6)]
if (m := P.piece('wpyramid', density=1.6)):
    n = 7
    for j in range(n):
        for i in range(n - j): can(m, cans[(j) % 2], alu, (i - (n - j - 1) / 2) * 0.07, j * 0.122, 0, seg=10, ry=R.uniform(-.5, .5))
if (m := P.piece('wcans', density=1.8)):
    for i in range(6):
        a = i * 1.1; q = 0.1 + 0.05 * i
        if i < 2: can(m, cans[i + 2], alu, math.cos(a) * q, 0, math.sin(a) * q, seg=10)
        else: can(m, cans[i], alu, math.cos(a) * q, 0.033, math.sin(a) * q, seg=10, crush=0.4 * (i % 2), ry=a * 2, rz=PI / 2)

def flatcard(m, mt, w, d, x, y, z, ry, tilt=0.0): m.card(mt, w, d, x, y, z, ry=ry, rx=-PI / 2 + tilt)
cards = [pic(f'card{i}', ART, C[f'card{i}'], 0.4) for i in range(4)] + [pic('cardb', ART, C['cardback'], 0.4)]
if (m := P.piece('wcards', density=3, ground=False)):
    for i in range(22): flatcard(m, R.choice(cards), .063, .088, R.gauss(0, .22), .003 + i * .0006, R.gauss(0, .18), R.random() * 6)
if (m := P.piece('wcash', density=3, ground=False)):
    cash = pic('cash', ART, C['cash'], 0.7)
    for i in range(14): flatcard(m, cash, .156, .066, R.gauss(0, .25), .004 + i * .0008, R.gauss(0, .2), R.random() * 6, R.uniform(-.05, .05))
if (m := P.piece('wchips', density=3, ground=False)):
    ch = [pic(f'chip{i}', ART, C[f'chip{i}'], 0.4) for i in range(5)]; side = [mat(f'cs{i}', c, .4) for i, c in enumerate(['#b01820', '#1840a0', '#187040', '#181818', '#d0d0d0'])]
    def chip(i, x, y, z, h=0.004):
        m.lathe(side[i], [(0.02, 0), (0.02, h)], x, y, z, seg=12)
        bm = bmesh.new(); L = bm.loops.layers.uv.new('src'); f = bm.faces.new([bm.verts.new((math.cos(-k / 12 * TAU) * .02, h, math.sin(-k / 12 * TAU) * .02)) for k in range(12)])
        for l in f.loops: l[L].uv = (l.vert.co.x / .04 + .5, l.vert.co.z / .04 + .5)
        m.add(bm, ch[i], T(x, y, z))
    for s in range(5): chip(s, R.uniform(-.1, .1), 0, R.uniform(-.1, .1), R.uniform(.02, .07))
    for s in range(16): chip(R.randrange(5), R.gauss(0, .15), 0.001 * (s % 3), R.gauss(0, .12))
if (m := P.piece('wpapers', density=1.5, ground=False)):
    pp = pic('paper', ART, C['paper'], 0.8); mg = pic('mag3', ART, C['mag3'], 0.4)
    for i in range(7):
        x, z, a = R.gauss(0, .3), R.gauss(0, .25), R.random() * 6; k = R.uniform(0, .03)
        m.grid(pp if i else mg, 3, 3, lambda u, v, k=k: ((u - .5) * .21, k * (u - .5) ** 2 * 4 + (u * v) * k, (.5 - v) * .29), M=T(x, .004 + i * .002, z, a))

bal = [mat(f'bal{i}', c, 0.22, metal=0.6 if i else 0.0) for i, c in enumerate(['#9a1820', '#c8a040', '#b8b8c0'])]
if (m := P.piece('wballoons', density=0.8)):
    for i in range(4):
        r = R.uniform(.11, .15); b = bm_ball(r, 14); warp(b, lambda p, i=i: Vector((p.x, p.y * .8 + nz(p, 12, i) * .01, p.z * 1.1)))
        m.add(b, bal[i % 3], T(R.uniform(-.3, .3), r * .8, R.uniform(-.3, .3), R.random() * 6), angle=90)
if (m := P.piece('wballoon', ground=False)):
    b = bm_ball(0.15, 16); warp(b, lambda p: Vector((p.x, p.y * 1.2 - (0.03 if p.y < -0.13 else 0), p.z))); m.add(b, bal[1], angle=90)
    m.tube(cupw, [(0, -.2, 0), (.03, -.6, 0), (-.02, -1.1, .02)], 0.002, seg=3, n=8)

if (m := P.piece('wcase')):  # open suitcase spilling clothes
    shell = mat('shell', '#2c3038', 0.4, rvar=0.1, wear=0.5)
    m.soft(shell, 0.7, 0.14, 0.46, 0, 0, 0, r=0.04, n=(8, 3, 6)); m.soft(shell, 0.7, 0.1, 0.46, 0, 0.36, -0.27, rx=PI / 2 - .2, c=True, r=0.04, n=(8, 3, 6))
    m.add(soft_drape('case1', 0.9, 0.8, (0.05, 0.5, 0.1), [block(0.7, 0.15, 0.46)], res=0.035, ry=0.4, seed=1, tris=800, thick=0.0), denim, angle=90)
    m.add(soft_drape('case2', 0.6, 0.6, (-0.15, 0.55, 0.15), [block(0.7, 0.18, 0.46)], res=0.035, ry=1.2, seed=2, tris=600), mustard, angle=90)
if (m := P.piece('wshoe', density=2)):
    lea = mat('lea', '#1a1412', 0.3)
    m.loft(lea, [[(math.cos(a) * w, .012 + (math.sin(a) * .5 + .5) * h, z) for a in [k / 10 * TAU for k in range(10)]] for z, w, h in [(-.14, .03, .07), (-.1, .042, .08), (-.03, .04, .085), (.04, .048, .06), (.11, .042, .04), (.15, .02, .025)]])
if (m := P.piece('wicebucket')):
    m.push(0, 0.12, 0, rz=PI / 2 - .2); m.lathe(slot('metal'), [(0, 0), (0.08, 0), (0.09, 0.08), (0.12, 0.2), (0.135, 0.225), (0.112, 0.2), (0.08, 0.05), (0, 0.05)], seg=20); m.pop()
if (m := P.piece('wbox')):
    m.box(card, 0.5, 0.35, 0.4, b=0.01)
    for s in (-1, 1): m.box(card, 0.5, 0.005, 0.2, 0, 0.35, s * 0.28, rx=s * 0.6, c=True, b=0)
if (m := P.piece('wsign')):  # a borrowed road sign
    y_ = mat('yel', '#d8a810', 0.4, wear=0.6); k_ = mat('blk', '#151515', 0.5)
    m.push(0, 0.02, 0, rx=-PI / 2 + 0.03, rz=PI / 4); m.box(y_, 0.6, 0.6, 0.01, c=True, b=0.004)
    m.ext(k_, [(-.05, -.2), (.05, -.2), (.05, .05), (.14, .05), (0, .22), (-.14, .05), (-.05, .05)], 0.004, 0, 0, 0.007); m.pop()
    m.tube(alu, [(-0.9, 0.025, 0.3), (0.6, 0.025, 0.5)], 0.025)

for name, src, kw in [('wgnome', 'garden_gnome', dict(tris=2500, scale=1.2)), ('wduck', 'rubber_duck_toy', dict(tris=600, scale=2.5)), ('wboombox', 'boombox', dict(tris=1500)), ('wfootball', 'american_football', dict(tris=500))]:
    if P.want(name): P.add(Scan(name, src, density=1.3, **kw))

P.bake('morning/wreck', nsize=1024, msize=1024, quality=78)
