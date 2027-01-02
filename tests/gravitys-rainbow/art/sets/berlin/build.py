"""Berlin, July 1945: Säure's vaulted cellar and a shattered avenue leading to a lime tree by a villa."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from land import *
from works import *
from PIL import Image, ImageDraw
import fonts

s = Set('berlin'); R = s.R
s.outdoor(density=6, cell=0.4, volcell=1.3, vol=(-15, 0, -65, 17, 5, 10)); s.trimax = 120000; s.budget = 2.6e6; s.hero = 4; s.own = 14; s.keep = ['rbrick2', 'flag', 'setts', 'wornbrick']; s.sizes = dict(rbrick2=1024, setts=1024, flag=768, scarred2=512, meadow=512, slates2=256); s.nmax = 512
s.flooris('stone'); s.weather('ash', 0.4)

BR = Mat('rbrick2', '#b8aca0'); BR2 = Mat('wornbrick', '#a89890'); TW = wood('#4a3626')
s.layout(block=[[-6, 1, -4.7, 7, 1.1], [5.0, 6.6, 6, 8.4, 1.3], [-0.8, 3.7, 0.8, 4.9, 0.8], [-8, -14, -2, -12.5, 2], [1, -24, 7, -22, 2.2], [-7, -36, -1, -34, 2], [2, -44, 8, -42.5, 2], [-0.7, -58.7, 0.7, -57.3, 4], [8, -62, 13, -58, 3]])

# ------------------------------------------------------------------ the cellar
X0, X1, Z0, Z1, WH, VR = -7.4, 6.3, -0.3, 9.3, 2.3, 1.7
s.indoors(X0, 0, -4, X1, 4.2, Z1); s.flooris('stone', X0, Z0, X1, Z1)
cell = s.cell; s.cell = 0.22
cx = (X0 + X1) / 2; hw = (X1 - X0) / 2
with s.mode(lmk=3):
    s.floor(Mat('flag', '#a09890'), X0, Z0, X1, Z1)
    s.vault(BR, X0, X1, Z0, Z1, WH, VR, 20)
    for z in (2.2, 4.6, 7.0): s.vaultrib(BR2, cx, z, hw, VR, WH, 0.18, sq=True); [s.cb(BR2, x, 0, z, 0.4, WH, 0.4, 0.02) for x in (X0 + 0.1, X1 - 0.1)]
    s.wallq(BR, X0, Z1, X0, Z0, 0, WH); s.wallq(BR, X1, Z0, X1, Z1, 0, WH)
    s.gable(BR, cx, Z1, hw, VR, WH, N_, below=WH)
    with s.at(cx, 0, Z0):
        s.wallface(BR, -hw, hw, 0, WH, [(-cx, 0, 2.6, WH)], 0.3)
        s.gable(BR, 0, 0, hw, VR, WH)
# passage out under the ruin
s.floor(Mat('flag', '#a09890'), -1.3, -4.2, 1.3, Z0)
s.wallq(BR2, -1.3, Z0, -1.3, -4.2, 0, 2.3); s.wallq(BR2, 1.3, -4.2, 1.3, Z0, 0, 2.3); s.vault(BR2, -1.3, 1.3, -4.2, Z0, 2.3, 0.6, 10)
for i in range(6): s.box(Mat('flag', '#a09890'), -1.3, 0, -3.9 + i * 0.6, 1.3, 0.012, -3.86 + i * 0.6, 0)
s.pendant(0, 2.5, -2, 2.9, 2400, 1.5, kind='bulb')
s.blocker(X0 - 1, 0, -4, X0 - 0.05, 6, Z1 + 1); s.blocker(X1 + 0.05, 0, -4, X1 + 1, 6, Z1 + 1); s.blocker(X0, 0, Z1 + 0.05, X1, 6, Z1 + 1); s.blocker(X0, 4.1, Z0, X1, 6, Z1)
s.blocker(X0, 0, -4, -1.35, 6, Z0 - 0.05); s.blocker(1.35, 0, -4, X1, 6, Z0 - 0.05); s.blocker(-1.4, 3.0, -4, 1.4, 6, Z0)

# bar
with s.at(-4.75, 0, 4, E_):
    s.counter(-3, 3, 0.6, 1.08, Mat('bplanks', '#8a7058'), Mat('table', '#a08870'), rail=False)
    for i, n in enumerate(('bottle2', 'tumbler', 'pint', 'bottle8', 'wine2', 'tumbler', 'candles2')): s.put(n, -1.2 + i * 0.4, 1.08, -0.3 + (i % 2) * 0.12, i)
    s.paper(pics.doc('MANIFEST', 'Consignment ........\nConsignee ........\nDestination ........\n\n[ nothing entered ]', None, 11), 2.0, 1.085, -0.25, 0.24, 0.2); s.setmark('k3', 2.0, 1.18, -0.25)
    s.paper(pics.doc('PURCHASE ORDER', 'Account: T. Slothrop\nDate: 1926\nTerms as agreed with\nthe guardian.\nDeliver on maturity.', 'PAID', 12), -2.0, 1.085, -0.25, 0.24, -0.15); s.setmark('k4', -2.0, 1.18, -0.25)
    s.put('wstool', 1.0, 0, 0.5, 1, (1, 1.5, 1)); s.put('wstool', -1.1, 0, 0.5, 2, (1, 1.5, 1))
with s.at(X0, 0, 4, E_):
    s.shelving(-3.6, -0.4, 2.2, 0.4, 5, TW, ['bottlerow0', 'bottlerow1', 'bottlerow2'])
    s.shelving(0.4, 3.6, 2.2, 0.4, 5, TW, ['goodsrow0', 'goodsrow1', 'goodsrow2'])
s.put('keg', -6.6, 0, 8.5, far=1); s.put('keg', -6.7, 0, 0.2, 1, far=1)
s.setmark('bar', -4.0, 0, 4.2, E_)

# evidence table
y = s.desk(0, 4.3, 0, 1.7, 1.2, 0.8, Mat('table', '#a08870'), TW)
s.put('folders1', -0.5, y, 4.0, 0.3, 1.2); s.paper(pics.doc('FUNDING', 'Laboratory account.\nSource: [ redacted ]\nvia Zürich clearing.', 'SECRET', 13), -0.5, y + 0.065, 4.0, 0.22, 0.3); s.setmark('k1', -0.5, y + 0.15, 4.0)
s.put('ledger', 0.45, y, 4.6, -0.3, 1.1); s.setmark('k2', 0.45, y + 0.12, 4.6)
s.candle(0.5, y, 3.95, 0.14, 0.4); s.candle(-0.55, y, 4.65, 0.1, 0); s.put('bottle4', 0.65, y, 4.1); s.put('tumbler', 0.1, y, 3.95); s.put('ashtray', -0.1, y, 4.7)
s.put('bentchair', -1.3, 0, 4.5, E_ + 0.3); s.put('bentchair', 0.2, 0, 3.2, 0.2)
s.pendant(0, 2.4, 4.3, 3.9, 2700, 2.6, r=0.3, live=True, cone=90)


def arcmap():
    pics.USED.add('mapgermany'); c = art.src('mapgermany'); h, w = c.shape[:2]; c = art.rs(c[int(h * 0.1):int(h * 0.6), int(w * 0.2):int(w * 0.8)], 768, 640)
    im = Image.fromarray(u8(pics.aged(c, 0.5, 3, 2))); d = ImageDraw.Draw(im)
    pts = [(600 - 480 * t, 520 - 1500 * t * (1 - t) * 0.9 - 100 * t) for t in np.linspace(0, 1, 40)]; d.line(pts, fill=(170, 20, 20), width=7)
    d.ellipse([570, 490, 630, 550], outline=(170, 20, 20), width=6); d.text((560, 570), 'HEIDE', font=fonts.font('chalk', 40), fill=(170, 20, 20), anchor='mm')
    return dict(c=art.arr(im), r=0.7)


pics.USED.add('mapgermany')
with s.at(-2.5, 0, Z1, N_):
    s.pic(pics.crop('bmap', 'maplondon', (0.35, 0.35, 0.7, 0.7), (768, 640)), 0, 1.7, 1.5, w=1.8, frame='wood'); s.pins(0, 1.7, 1.6, 1.3, 40); s.setmark('k5', 0, 1.7, 0.1)
    s.key((0.5, 3.0, 1.8), (0, 1.7, 0), 3000, 1.0, 50)
with s.at(2.9, 0, Z0):
    s.pic(drawn('arcmap', arcmap, 1.2), 0, 1.65, 1.5, w=1.8, frame='wood'); s.setmark('k6', 0, 1.65, 0.1)
    s.key((-0.5, 3.0, 1.8), (0, 1.65, 0), 3000, 1.0, 50)

# opera posters and the piano
opera = [pics.notice([('Staatsoper', 0.8, 'fraktur'), ('DER BARBIER', 1.2, 'fat'), ('VON SEVILLA', 1.2, 'fat'), 'Gioacchino Rossini', ('Komische Oper in zwei Akten', 0.6, 'book')], accent='#a02018'),
         pics.notice([('Philharmonie', 0.8, 'fraktur'), ('BEETHOVEN', 1.5, 'roman'), 'Neunte Symphonie', ('d-moll op. 125', 0.7, 'book')]),
         pics.notice([('Heute', 0.8, 'fraktur'), ('TANNHÄUSER', 1.3, 'ultra'), 'Grosse romantische Oper', ('Anfang 19 Uhr', 0.7)], '#e8d8b0', '#3a1a20'),
         pics.notice([('VARIETÉ', 1.4, 'deco'), ('Wintergarten', 1.0, 'serif'), 'Täglich 8 Uhr', ('Musik · Tanz · Akrobatik', 0.6)], '#1a2a4a', '#e0c890', accent='#a02018')]
s.put('upright', 5.85, 0, 7.5, W_)
s.layout(block=[b for b in s.L['blocks'] if b[0] != 5.0] + [[5.5, 6.7, 6, 8.3, 1.3]])
s.setmark('piano', 4.6, 0, 7.3, -1.9)
s.candle(5.95, 1.34, 7.0, 0.15, 0.4); s.put('bottle0', 5.95, 1.34, 8.0); s.put('candles', 5.95, 1.34, 7.6, W_)
with s.at(X1, 0, 4.5, W_):
    s.poster(opera[0], -0.2, 1.5, 1.1, tilt=0.03); s.poster(opera[2], 1.2, 1.55, 1.0, tilt=0.02)
with s.at(1.5, 0, Z1, N_): s.poster(opera[3], 0, 1.75, 1.1, tilt=-0.03); s.poster(opera[1], -3.6, 1.6, 1.1, tilt=0.05)
# contraband
for (x, z, n, k) in ((5.6, 0.6, 'wcrate2', 2), (5.7, 2.9, 'wcrate', 3), (4.6, 0.3, 'wcrate4', 1), (-0.4, 8.8, 'wcrate', 2), (3.4, 8.8, 'wcrate2', 2)):
    s.stack([n], x, z, k, R.uniform(-0.2, 0.2))
s.block(4.0, 0, 6, 1.1, 1.6); s.block(5.2, 2.5, 6, 3.3, 1.6); s.block(-0.9, 8.4, 0.1, 9, 1.4); s.block(2.8, 8.3, 4.0, 9, 1.6)
s.put('wireless', 4.6, 1.0, 0.3, -0.4); s.put('sacks', 5.8, 0, 3.9); s.put('sacks2', 5.7, 0, 1.7, 1); s.put('vsuitcase', -0.4, 1.4, 8.8, 0.1)
s.put('rugpile', -4.6, 0, 8.6, 0.1, 0.8); s.block(-5.3, 8.1, -3.4, 9, 1)
s.put('sidetable', 1.6, 0, 8.9); s.put('gramophone', 1.6, 0.55, 8.9, PI + 0.4); s.block(1.3, 8.6, 1.9, 9, 1)
# the costume on its stand
with s.group('costume'), s.at(5.5, 0, 5.6, W_):
    s.cyl(TW, 0, 0, 0, 0.25, 0.04, 12); s.cyl(TW, 0, 0, 0, 0.025, 1.6, 8)
    u, v = np.meshgrid(np.linspace(-2.2, 2.2, 30), np.linspace(0, 1, 10)); r = 0.2 + v * 0.3 + 0.03 * np.sin(u * 9) * v
    s.add(cloth('#1e5a34', 'velvet'), grid(np.stack([np.sin(u) * r, 1.5 - v * 1.25, -np.cos(u) * r], -1), flip=True))
    s.add(steel('#a0a0a0', 0.35), sphere(0.14, 14, 8, t0=0), T(0, 1.62, 0)); s.torus(brass(), 0, 1.63, 0, 0.14, 0.015, 16, 4)
    for sx in (-1, 1): s.tube(Mat('plain', '#d8ccb0', 0.5), spline([(sx * 0.12, 1.7, 0), (sx * 0.25, 1.75, 0), (sx * 0.3, 1.95, 0.03)], 5), 0.035, 8, r2=0.005)
s.block(5.2, 5.3, 6, 5.9, 1.8)
s.pendant(-4.6, 2.4, 2.5, 3.3, 2600, 1.5, kind='bulb', live=True); s.pendant(-4.6, 2.4, 5.8, 3.3, 2600, 1.5, kind='bulb')
s.pendant(3.8, 2.5, 6.8, 3.5, 2600, 1.5, kind='bulb', live=True); s.stringlights((-4, 3.0, 1.2), (4, 3.0, 8.4), 16, 0.4, 2400, 0.8)
s.rug('rug2', 2.6, 6.6, 3, 2.2, 0.2, c='#908070')
s.keyon('bar', 1, 2800, 1.0); s.keyon('piano', -1, 2800, 0.9); s.fill(0, 2.5, 4.5, 2800, 0.25, 9)
# more tables and goods everywhere
for (x, z) in ((-2.6, 6.9), (2.9, 2.4)):
    s.put('bartable', x, 0, z); s.tabletop(x, 0.76, z, 'bar', 0.25, 4); s.candle(x, 0.76, z, 0.1, 0.3); s.around(x, z, 2, 0.75, 'bentchair', x, 0.4); s.block(x - 0.45, z - 0.45, x + 0.45, z + 0.45, 0.8)
with s.at(-3.2, 0, Z0): s.shelving(-1.2, 1.2, 2.0, 0.45, 4, TW, ['goodsrow0', 'goodsrow1', 'bottlerow1'])
s.block(-4.4, 0, -2.0, 0.3, 2)
s.put('vsuitcase2', 5.6, 1.6, 0.6, 1.4); s.put('churn', -1.3, 0, 8.9); s.put('duffel', 3.4, 1.6, 8.8, 0.3); s.put('bottlerow0', 5.7, 2.1, 2.9, W_); s.put('keg', 0.6, 0, 8.9, far=1)
for (x, z) in ((-3.5, 1.5), (4.5, 4.3)): s.fdecal('stain', x, z, 2, a=0.5)
with s.at(X1, 0, 4.5, W_): s.decal('damp', 0, 1.2, 3, a=0.5); s.decal('soot', -2, 1.8, 3, 1.2, a=0.5)
s.probe(0, 1.6, 6, (X0, 0, Z0, X1, 4, Z1))
s.cell = cell

# ------------------------------------------------------------------ the avenue
ROAD = Mat('setts', '#908c88', mode='std'); RUB = Mat('rubble', '#8a8078'); RUB2 = Mat('brickgravel', '#a09088')
s.floor(ROAD, -9, -52, 9, -4); s.floor(Mat('tarmac', '#908c88', mode='std'), 9, -31, 20, -21)
for sx in (-1, 1):
    for o in (-0.7, 0.7): s.box(iron('#4a4644', 0.6), sx * 2.2 + o - 0.04, 0, -52, sx * 2.2 + o + 0.04, 0.012, -4, 0, skip='y')
# the house over the cellar
with s.at(0, 0, -4.2, N_):
    s.wallface(Mat('scarred3', '#a09890'), -9, 9, 0, 4.5, [(0, 0, 2.6, 2.9)])
    s.ext(Mat('scarred3', '#a09890'), [(-1.3, 2.3)] + [(px, 2.3 + py) for px, py in vaultprof(1.3, 0.6, 10)][1:-1] + [(1.3, 2.3), (1.3, 2.9), (-1.3, 2.9)], 0.3, z=-0.3)
    with s.at(0, 4.5, 0): s.ruinwall(Mat('scarred', '#a09890'), -9, 9, 9, 5, 0.5, [(c, f * 3.6 + 0.8, 1.3, 2.2) for f in range(2) for c in (-6, -3, 0, 3, 6)], 1.2, seed=3)
    s.stencil('KELLER', 2.6, 2.0, 0.5, '#d8d0b8', 'chalk'); s.sign('Bei Säure', -2.8, 2.4, 0.5, fg='#e0c890', bg='#3a1a14', e=0, d=0.03, f='fraktur', wear=0.7)
    s.walllamp(1.9, 3.2, 2300, 4, 0.6, 10, live=True)
    s.mound(-6, 0.8, 3, 1.5, 1.5, RUB); s.mound(6.5, 0.6, 2.5, 1.2, 1.2, RUB2)
s.block(-8, -5.5, -3.5, -4, 1.2); s.block(4.5, -5.2, 8, -4, 1.0)
s.floor(RUB, -9, -4, 9, 10, 5.5)

STYLES['berlin'].update(walls=[Mat('scarred', '#a8a098'), Mat('scarred2', '#a8a098'), Mat('cracked', '#a09890')], ground=Mat('scarred3', '#a09890'))


def front(x, z, ry, w, i):
    if i == 2: s.house(x, z, ry, w, 5, 'berlin', D=10, on=0.1, e=1.2, c='#ffa860', sides='lr', chimneys=False)
    else: s.shellruin(x, z, ry, w, 4 + i % 2, 11, STYLES['berlin']['walls'][i % 3], inner=[Mat('wornplaster', '#a09888'), Mat('wp_damask2', '#908880'), Mat('brokenplaster', '#a09890')][i % 3], seed=i * 7 + 1, keep=0.55 + 0.15 * (i % 3))


for i, z in enumerate((-9.5, -20.5, -31.5, -42.5)): front(-9.5, z, E_, 11, i)
for i, z, w in ((5, -9.5, 11), (6, -18, 6), (7, -35, 8), (8, -44, 10)): front(9.5, z, W_, w, i)
# side street
front(17.5, -26, W_, 12, 9)
with s.at(13.5, 0, -30.6): s.ruinwall(Mat('scarred2', '#a8a098'), -4, 4, 8, 11, 0.5, [(-1.5, 4.5, 1.3, 2.2), (1.5, 4.5, 1.3, 2.2)], 1, seed=21)
with s.at(13.5, 0, -21.4, N_): s.ruinwall(Mat('scarred', '#a8a098'), -4, 4, 10, 6, 0.5, [(0, 4.5, 1.3, 2.2)], 1, seed=22)
s.put('rubble2', 15.5, 0, -28.5, 1, 0.7, tint='#a09890'); s.block(13.5, -30, 16, -27, 1.2)
s.put('handcart', 12, 0, -23.3, 1.4); s.brickstack(14.8, -23.2, 0.2); s.block(11, -24, 16, -22, 1)

# rubble banks along the fronts
for i in range(22):
    sx = 1 if i % 2 else -1; z = -6 - i * 2.0 + R.uniform(-1, 1)
    if sx > 0 and -31 < z < -21: continue
    s.mound(sx * 9.8, z, R.uniform(2.2, 3.4), R.uniform(2.5, 4), R.uniform(1.2, 3.0), RUB if i % 3 else RUB2, 10)
    if i % 3 == 0: s.joist((sx * 8.5, 0.5, z), (sx * 10, R.uniform(3, 5), z + R.uniform(-2, 2)), 0.15, 0.25, '#2e2620')
for i, (x, z) in enumerate(((-8.6, -18), (8.6, -12), (-8.8, -28), (8.8, -38), (-8.5, -40), (8.7, -47))): s.put(['rubble1', 'rubble4'][i % 2], x, 0.2, z, i * 1.7, 0.8, tint='#a09890')
BM = (Mat('rbrick', '#908880'), Mat('wornbrick', '#908880'), RUB)
s.bricks(-8, -50, 8, -5, 260, mats=BM, k=1.2); s.bricks(-8, -50, 8, -5, 60, mats=BM, k=2.2, lod=0)
for i in range(12): s.fdecal(R.choice(['dirt', 'scorch', 'crack0', 'crack2']), R.uniform(-6, 6), R.uniform(-48, -6), R.uniform(2, 5), ry=i, a=0.6)

# cover: checkpoint, toppled tram, lorry, second checkpoint
def checkpoint(x0, x1, z, lines, flip=1):
    c = (x0 + x1) / 2; w = x1 - x0
    s.put('sandbags2', c - w / 4, 0, z, 0, (w / 2 / 3.6, 1.5, 2.2), far=1); s.put('sandbags2', c + w / 4, 0, z, PI, (w / 2 / 3.6, 1.5, 2.2), far=1)
    s.put('sentrybox', x0 + 0.8 if flip > 0 else x1 - 0.8, 0, z - 0.1, 0.3 * flip, 0.95)
    s.signpost(c + 0.8 * flip, z + 0.55, 0, lines, 2.0, bg='#8a867c', h=1.7)
    s.stack(['wcrate2'], x1 - 0.7 if flip > 0 else x0 + 0.7, z, 2, 0.1)


checkpoint(-8, -2, -13.25, [('HALT!', 1.4), 'CONTROL POINT', ('KONTROLLPUNKT', 0.8)])
with s.at(-2.2, 1.1, -13.25, rz=1.25):
    for i in range(10): s.rod(paint('#a02820' if i % 2 else '#d8d4c8', 0.6), (i * 0.5, 0, 0), (i * 0.5 + 0.5, 0, 0), 0.05, 8)
s.tram(4.2, 0.0, -23.2, PI / 2 + 0.12, -0.16, 7.0, '#a89878')
s.layout(block=[b if b[1] != -24 else [0.8, -24.6, 7.6, -21.8, 2.2] for b in s.L['blocks']])
s.lorry(-4, 0, -35, PI / 2 - 0.05, 0.04); s.smoke(-2.2, 1.5, -35, 1.2); s.fdecal('scorch', -4, -35, 8, a=0.8)
checkpoint(2, 8, -43.25, [('ATTENTION', 1.2), 'YOU ARE LEAVING', 'THE BRITISH SECTOR'], -1)
for (x, z) in ((6.5, -15), (-6.8, -25), (7, -33), (-6.5, -46)): s.put('hedgehog', x, 0, z, x); s.block(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 1.0)
s.brickstack(6.8, -28.5, 1.5, 2, 1.3); s.brickstack(-6.9, -8.5, 1.6); s.block(6.3, -29.5, 7.3, -27.5, 1.3); s.block(-7.4, -9.3, -6.4, -7.7, 1.2)
# lamps and fires
for (x, z) in ((-3, -11.8), (3, -41.8)):
    s.put('bstove', x, 0, z); s.fire(x, 0.9, z, 0.6); s.lamp(x, 1.4, z + 0.6, 1900, 3, r=10, rad=0.2, live=True)
for (x, z) in ((-1.8, -13.3), (1.8, -43.3)):
    s.cyl(TW, x, 0, z, 0.07, 4.2, 6); s.rod(TW, (x, 4.1, z), (x + 0.8 * float(np.sign(x)), 4.1, z), 0.04, 5); s.cagelamp(x + 0.8 * float(np.sign(x)), 3.8, z, 4.1, 3000, 4, 14, live=True)
for (x, y, z) in ((-13, 2, -20), (13, 3, -35), (-14, 4, -42)):
    s.fire(x, y, z, 1.6); s.smoke(x, y + 1, z, 3); s.lamp(x * 0.75, y + 1.5, z, 1800, 14, r=16, rad=0.6, live=True); s.fx('embers', (x, y, z), scale=2)
for z in (-10, -27, -39):
    s.cable(rubber(), (-9.5, 8, z), (9.5, 7, z - 4), 1.5, 0.015); s.tube(rubber(), spline([(9.5, 7.5, z + 3), (8.5, 3, z + 3.5), (8.2, 0.05, z + 5), (7, 0.03, z + 7)], 6), 0.015, 4)
with s.at(7.5, 0, -18, rz=0.25): s.gaslamp(0, 0, 4.5, on=False)
with s.at(-9.45, 0, -31.5, E_): s.stencil('WASSER 200 m', 0, 2.0, 0.5, '#e0d8c0', 'chalk', z=0.05)

# ------------------------------------------------------------------ the villa garden
def lawn(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float); n = noise2(x * 0.2, z * 0.2, 4) - 0.5
    return n * 0.25 - 0.35 * np.exp(-((x + 8) ** 2 + (z + 56) ** 2) / 6) + 0.2 * np.exp(-((np.hypot(x + 8, z + 56) - 3.5) ** 2) / 1.5)


s.layered(-30, -80, 30, -50, lawn, [(Mat('sandpath', '#a09890'), lambda x, z: 1.2 - np.hypot(x + 8, z + 56) / 4 + sm(3, 1, np.abs(x - 0.5 * np.sin(z * 0.3))) * (z > -57)), (Mat('meadow', '#a8a090'), None)], 48, 24)
# broken garden wall
for sx in (-1, 1):
    with s.at(sx * 11.5, 0, -50.3): s.ruinwall(Mat('cracked', '#a09890'), -3.5, 3.5, 2.2, 1.2, 0.4, (), 0.4)
    s.cb(Mat('sandblocks', '#a09890'), sx * 7.6, 0, -50.3, 0.8, 3, 0.8, 0.03); s.ball(Mat('sandblocks', '#a09890'), sx * 7.6, 3.3, -50.3, 0.35, 10)
s.ironrail((-14.5, -50), (-14.5, -64), 2.2, cheap=True); s.ironrail((14.5, -50), (14.5, -64), 2.2, cheap=True)
# the lime
s.put('lime', 0, -0.1, -58, 0.7, 1.0, tint='#b0a898')
for i in range(6): a = i * 1.05; s.tube(Mat('bark', '#a09080'), [(math.cos(a) * 0.2, 0.5, -58 + math.sin(a) * 0.2), (math.cos(a) * 0.8, 0.05, -58 + math.sin(a) * 1.0), (math.cos(a) * 1.6, -0.1, -58 + math.sin(a) * 1.6)], 0.18, 6, r2=0.05)
s.mound(0.9, -56.4, 0.7, 0.6, 0.35, Mat('sandpath', '#807060'), 8); s.put('spade', 1.0, 0.1, -56.4, 0.5, rz=0.3)
with s.group('parcel'), s.at(0, 0.0, -56.8, 0.4):
    s.cb(Mat('cardboard', '#a08060'), 0, 0, 0, 0.45, 0.28, 0.32, 0.02); s.cb(cloth('#c8b890'), 0, -0.005, 0, 0.02, 0.29, 0.33, 0); s.cb(cloth('#c8b890'), 0, -0.005, 0, 0.46, 0.29, 0.02, 0)
s.setmark('parcel', 0, 0.3, -56.8)
s.key((-4, 6, -52), (0, 0.5, -57), '#a0b0d8', 3, 50, live=True); s.gaslamp(5.5, -53, 3.6, 2400, 5, 12, live=True); s.gaslamp(-5.5, -53.5, 3.6, 2400, 4, 12)
# a garden pavilion and the villa behind
with s.at(10.5, 0, -60, -0.3):
    s.cyl(Mat('sandblocks', '#a09890'), 0, -0.2, 0, 2.6, 0.6, 8)
    for i in range(8):
        a = i * TAU / 8; hh = 3.2 if i not in (2, 3) else 1.2 + i * 0.3
        s.column(Mat('render', '#a8a090'), math.sin(a) * 2.1, math.cos(a) * 2.1, 0.2, hh, 0.4, kind='classic' if hh > 3 else 'round', n=10)
    s.add(Mat('render', '#a8a090'), lathe([(2.4, 0), (2.4, 0.5), (2.0, 0.5), (2.0, 0)], 12, 3.0, 3.0 + 4.2), T(0, 3.6, 0))
    s.rod(Mat('render', '#a8a090'), (0.5, 0.6, 1), (2.2, 0.6, -0.5), 0.2, 10)
with s.mode(lmk=0.3):
    s.house(-2, -68, S_, 26, 3, 'berlin', D=12, wall=Mat('cracked', '#b0a898'), ground=Mat('sandblocks', '#a09890'), on=0.25, e=1.2, sides='lr', fl=4.2, bay=3.6)
    for o in (-4.5, -1.5, 1.5, 4.5): s.column(Mat('render', '#b0a898'), o - 2, -66, 0.35, 8.5, 0, kind='classic', n=12)
    bx(s, Mat('render', '#b0a898'), -7.2, 8.5, -68, 3.2, 9.3, -65.5, ''); s.ext(Mat('render', '#b0a898'), [(-7.4, 9.3), (3.4, 9.3), (-2, 11.8)], 2.6, z=-68)
for (x, z, k) in ((-12, -61, 'baretree'), (-20, -58, 'tree2'), (20, -56, 'tree'), (-22, -70, 'tree2'), (22, -68, 'baretree2'), (18, -62, 'tree3')): s.put(k, x, 0, z, x, 1.2, far=1, tint='#b0a898')
s.put('drift2', -9, -0.2, -60, 0.8, 1.2, far=1); s.block(-11, -61, -7, -59, 0.8)
s.trees(['bush', 'bush2'], -14, -64, 14, -62.5, 10, inst=True, gap=2); s.grass(-14, -64, 14, -51, 120, ('tuft', 'tuft2'), f=lawn, ok=lambda x, z: abs(x) > 2)
s.put('statue', -5, 0, -62.5, 0.5, 1.2, far=1); s.block(-5.7, -63.2, -4.3, -61.8, 2)

# ------------------------------------------------------------------ beyond
with s.mode(lmk=0.1):
    s.floor(RUB, -200, -200, 200, 100, -0.3)
    for i in range(8):
        a = i / 8 * TAU; r = R.uniform(45, 70); x, z = math.sin(a) * r, -30 + math.cos(a) * r
        if abs(x) < 25 and z < -60: continue
        s.shellruin(x, z, a + PI, 14, 5, 10, Mat('scarred', '#a8a098'), near=False, seed=100 + i)
with s.mode(lit='far'):
    # a shattered dome and a gate of columns on the skyline
    s.dome(-90, -190, 18, 0, Mat('sandblocks', '#807870'), Mat('lead', '#606060'))
    for i in range(6): s.cyl(Mat('sandblocks', '#807870'), 60 + i * 6, 0, -170, 1.6, 16, 8)
    bx(s, Mat('sandblocks', '#807870'), 57, 16, -174, 93, 21, -166, ''); bx(s, Mat('sandblocks', '#807870'), 68, 21, -173, 82, 25, -167, '')
    s.smokestack(120, -60, 60, 0, 3); s.spire(-120, -40, 60, 0, Mat('sandblocks', '#807870'))
s.cityscape(0, -30, 80, 260, 70, 0, (10, 24), ('far_dark', 'far_brick'), ('slates2',), seed=8)
for (x, z) in ((-60, -120), (50, -130), (90, -20)): s.smoke(x, 15, z, 12)

s.probe(0, 2, -18); s.probe(0, 2, -40); s.probe(0, 2, -55)
s.sky('industrial_sunset_puresky', 0.35, face=(-0.5, 0, -1), sun=False, tint='#b8c4e0', sat=0.6, ground='#201c18')
s.sun((12, 207), '#ffb080', 0.7, 0.03)
s.xk = 0.8
s.look(fog=dict(color=[0.06, 0.06, 0.07], density=0.009, height=40, start=8), grade='dusk', night=0.35, saturation=0.85, contrast=1.08, vignette=0.32, far=800, vol=dict(density=0.015, lights=1.0, ambient=0.15, sun=0.6))
for t in ('scarred', 'scarred2', 'scarred3', 'cracked'): s.opts[t] = dict(dirt=0.6, macro=0.8)
s.opts['setts'] = dict(wet=0.15, puddle=0.1, dirt=0.5, macro=0.8)
s.wind = 0.3

s.shot('cellar', (3.2, 1.62, 7.8), (-4, 1.4, 3), 66)
s.shot('piano', (-3, 1.62, 2), (5, 1.3, 7.5), 64)
s.shot('street', (0.5, 1.62, -5.5), (0, 3, -30), 64)
s.shot('tram', (-5, 1.7, -17), (4, 2, -26), 62)
s.shot('back', (0, 1.8, -47), (-1, 3, -20), 62)
s.shot('tree', (3, 1.7, -50.5), (-1, 3.5, -62), 64)
s.establish("Säure's cellar", (4.5, 2.0, 1.5), (-4, 1.3, 6), 58)
s.establish('The argument', (-2.5, 1.7, 2.5), (4.5, 1.3, 7.5), 55)
s.establish('The parcel', (2, 2.2, -6), (-1, 4, -35), 55)
s.establish('The trade', (2.5, 2.0, 7.5), (-1, 1.0, 3.5), 55)
done(s)
