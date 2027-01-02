"""The Côte d'Azur in spring 1945: beach, casino terrace and the gardens down to the harbour gate."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from land import *
from PIL import Image, ImageDraw

s = Set('riviera'); R = s.R
s.outdoor(density=6, cell=0.4, volcell=1.3, vol=(-17, 0, -13, 41, 5, 22)); s.trimax = 120000; s.budget = 3.5e6; s.hero = 4; s.own = 18
s.flooris('sand'); s.flooris('stone', -13, -13, 13, 4); s.flooris('dirt', 12, -11, 41, 9)
s.glintc = '#8090a0'
WALL = Mat('render', '#e6d6b8'); TRIM = Mat('render', '#f2ead8'); BASE = Mat('portland', '#f0e4d0', sc=0.7); PAVE = Mat('patio', '#f0e8dc')
SAND = Mat('goldsand'); WET = Mat('wetsand'); SHINGLE = Mat('shingle3'); GRAV = Mat('palegravel', '#f0e4d0'); LAWN = Mat('grass', '#a8b890')
LIME = Mat('limerock', '#f0e4d4')
SEA = -0.12

s.layout(block=[[-8, -8, -6, -6, 0.8], [3, -8.8, 6, -7.2, 0.9], [-12, -12, -7, -10.8, 1.1], [8, 8, 10, 10, 1.6], [16, -10, 18, -6.5, 2], [22, -5.5, 24, -2, 2], [28, -10, 30, -6.5, 2], [33, -6, 35, -4.5, 2], [-0.6, -5, 0.6, -4, 0.8]])

# ------------------------------------------------------------------ beach and sea
def shore(x): return 17.0 + 1.2 * np.sin(np.asarray(x) * 0.13 + 1) + 0.5 * np.sin(np.asarray(x) * 0.41) + np.maximum(0, np.abs(x) - 40) * 0.6


def beach(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float); d = z - shore(x)
    n = noise2(x * 0.15, z * 0.15, 3) - 0.5
    y = 0.0 + n * 0.12 * sm(-1, -5, d)
    y = y + np.where(d > -3, -0.04 * (d + 3), 0) - np.maximum(0, d - 4) * 0.07
    y = np.maximum(y, -14)
    out = sm(17, 30, np.abs(x)); return y + out * (n * 1.5 + 0.4) * sm(0, -8, d)


xs = spread(0, 24, 400, 64, 12); zs = np.r_[np.linspace(3.5, 28, 44), np.geomspace(30, 300, 8)]
s.layered(0, 0, 0, 0, beach, [(WET, lambda x, z: sm(-1.0, 1.0, z - shore(x))), (SHINGLE, lambda x, z: sm(6.5, 5.0, z + (noise2(x * 0.2, z * 0.2, 8) - 0.5) * 4)), (SAND, None)], xs=xs, zs=zs, lmk=0.8)
s.sea(-1500, 10, 1500, 1500, SEA, '#1a6a80')
s.cfg['water'] = dict(deep='#083a68', shallow='#30b8c0', clarity=5, waves=0.4, waveScale=1.0, foam=0.2, caustic=0.8, flow=[0.1, -0.3])

# rocks
for (x, z, r, k) in ((9, 9, 1.3, 1.0), (9.7, 9.6, 0.9, 0.8), (8.4, 9.5, 0.7, 0.7), (9.3, 8.3, 0.8, 0.9)): s.rock(x, z, r, -0.2, LIME, k)
s.put('crocks', 20, -0.3, 14, 0.5, 1.6); s.put('crocks', -20, -0.3, 12, 2.5, 1.8); s.put('crocks', 19, -0.6, 20, 1.5, 1.4); s.put('crocks', -19.5, -0.6, 19, 4, 1.5)
for i in range(14):
    sx = R.choice([-1, 1]); x, z = sx * R.uniform(17, 34), R.uniform(6, 26); s.rock(x, z, R.uniform(0.8, 3.0), float(beach(x, z)) - 0.4, LIME, 0.8, n=14)
for i in range(30):
    x, z = R.uniform(-16, 16), R.uniform(4.5, 16); k = R.uniform(0.05, 0.16)
    with s.detail(1): s.add(LIME, crag(i % 6, 8, 5), xf(x, float(beach(x, z)), z, i, s=(k, k * 0.6, k)))
s.put('drift', -13, 0, 13.5, 0.6, far=1); s.put('drift2', 14.5, -0.1, 6.5, 2.2, 0.8, far=1)

# Tantivy's camp
s.put('parasol0', -7.6, 0, 10.2, 0.3); s.put('deck1', -7.9, 0, 11.2, 0.5); s.put('deck3', -6.9, 0, 9.9, 0.9)
s.block(-8.3, 10.8, -7.5, 11.6, 0.8)
s.towel(-5.2, 0, 11.8, 0.4, '#c04a3a'); s.towel(-8.8, 0, 12.6, -0.2, '#3a6a9a')
s.add(cloth('#e8d8c8', 'gingham'), displace(rbox(1.6, 0.02, 1.4, 0, sub=0.2), 0.02, 3, 2), xf(-5.0, 0.03, 9.6, 0.3))
s.put('basket2', -5.3, 0.04, 9.4, 0.3, 1.6); s.put('wine3', -4.6, 0.04, 9.5); s.put('loaf', -4.9, 0.04, 9.9, 1); s.put('plate', -4.5, 0.04, 10.0); s.put('wineglass', -4.7, 0.04, 9.8); s.put('croissant', -4.5, 0.06, 10.0)
s.put('uke', -7.9, 0.5, 11.25, 0.5, 1.1, rx=-1.0); s.put('lemon', -5.5, 0.04, 9.9)
s.setmark('stage', -6.5, 1.1, 11)
# Bloat's bucket and camera
s.put('bucket', 7.7, 0, 10.8, 0.5); s.put('wcrate3', 7.6, 0, 8.6, 0.4); s.put('camera', 7.6, 0.45, 8.6, -1.2, 1.3); s.put('binoculars', 7.75, 0.45, 8.7, 0.5)
# rows of parasols beyond the arena
for i, (x, z) in enumerate(((-14, 7), (-11, 6.2), (-14.5, 11), (13.5, 8), (14, 12), (5, 5.8), (-22, 8), (-26, 10), (24, 7), (-30, 7))):
    y = float(beach(x, z)); s.put(f'parasol{i % 4}', x, y, z, i); s.put(f'deck{(i + 1) % 4}', x - 0.6, y, z + 0.5, 0.2 + R.uniform(-0.3, 0.3)); s.put(f'deck{(i + 2) % 4}', x + 0.7, y, z + 0.4, -0.2)
    if abs(x) < 16: s.block(x - 1, z, x + 1.1, z + 1, 0.8)
s.boat(-15, 15.5, 0.5, 4.2, 0.25, '#e8e4d8', '#a83a2a', roll=0.12); s.block(-16, 13.8, -14, 17, 0.7)
s.boat(22, 34, 1.2, 9, SEA, '#f0ece0', '#2a4a6a', mast=12); s.boat(-30, 60, -0.8, 11, SEA, '#f0ece0', '#2a4a6a', mast=15, sail=True)
s.boat(70, 140, 2.0, 12, SEA, '#f0ece0', '#2a4a6a', mast=16, sail=True); s.boat(-120, 220, 1.0, 14, SEA, '#e0e0d8', '#333333', mast=18, sail=True)
s.put('buoy', 12, SEA - 0.6, 45, 0, 1.2, far=1)
for i in range(5): s.put('gull', R.uniform(-20, 20), R.uniform(8, 16), R.uniform(20, 40), R.uniform(0, 6), nocast=True)
# bathing huts along the west
for i in range(6):
    with s.at(-20 - i * 2.6, 0.2, 5.5):
        c = ['#4a7a9a', '#c8a040', '#a84a3a'][i % 3]
        s.cb(Mat('pplanks', '#f0ece0'), 0, 0, 0, 2.2, 2.3, 2.0, 0.01)
        with s.at(0, 0, 1.0): s.pitched(paint(c, 0.6), 2.2, 2.0, 2.3, 0.7, 0.15, Mat('pplanks', '#f0ece0'), 'z', 0.06); s.pdoor(0, 0.9, 1.9, c, paint('#f0ece0'))

# ------------------------------------------------------------------ the causeway and raised banks
def bank(x0, z0, x1, z1, h=1.1, rail=True):
    s.box(BASE, x0, -0.5, z0, x1, h, z1, 0.02, skip='y'); s.box(TRIM, x0 - 0.06, h, z0 - 0.06, x1 + 0.06, h + 0.12, z1 + 0.06, 0.02)
    s.floor(LAWN, x0 + 0.3, z0 + 0.3, x1 - 0.3, z1 - 0.3, h + 0.13)
    if rail: s.balus(TRIM, (x0 + 0.2, z1 - 0.15), (x1 - 0.2, z1 - 0.15), 0.95, h + 0.12)


bank(-40, -0.2, -3.3, 3.8); bank(3.3, -1.7, 33.6, 3.8)
s.balus(TRIM, (-3.45, 0), (-3.45, 3.6), 0.95, 1.22); s.balus(TRIM, (3.45, 0), (3.45, 3.6), 0.95, 1.22)
s.balus(TRIM, (12.5, -1.55), (33.4, -1.55), 0.95, 1.22)
s.floor(PAVE, -3.3, 0, 3.3, 4.2, 0.01)
for i in range(3): s.box(TRIM, -3.3, -0.1, 4.2 + i * 0.35, 3.3, 0.01 - i * 0.02, 4.55 + i * 0.35, 0.01)
for sx in (-1, 1): s.stoneurn(sx * 3.8, 3.3, 1.22, 0.8); s.stoneurn(sx * 3.8, 0.3, 1.22, 0.8)
for x in (-30, -22, -15, -8, 8, 15, 22, 29):
    s.put('datepalm' if x % 2 else 'datepalm2', x + R.uniform(-1, 1), 1.2, R.uniform(1.2, 2.2), R.uniform(0, 6), R.uniform(0.9, 1.3), inst=True)
for x in np.arange(-36, 33, 3.1):
    if abs(x) < 5: continue
    s.put(R.choice(['bush', 'bush3', 'bougain', 'bush2', 'kentia']), x + R.uniform(-0.5, 0.5), 1.2, R.uniform(0.6, 2.8), R.uniform(0, 6), R.uniform(0.8, 1.3), inst=True)
for x in (-10, -18, 10, 20, 27):
    with s.at(x, 0, 3.8): s.climber(0, 0.9, 5, 1.2, 'bougain', 30)

# ------------------------------------------------------------------ terrace
s.floor(PAVE, -12.6, -12.6, 12.6, 0)
INL = Mat('patio', '#a89078')
for i in range(-12, 13, 6): s.floor(INL, i - 0.15, -12.6, i + 0.15, 0, 0.004)
for j in (-10.5, -4.5): s.floor(INL, -12.6, j - 0.15, 12.6, j + 0.15, 0.005)
s.add(INL, disc(2.6, 48, 2.3), T(0, 0.007, -4.5)); s.add(INL, disc(1.2, 32), T(0, 0.007, -4.5))

# the casino front
FZ = -13.0


def casino(w=44.0):
    with s.at(0, 0, FZ, S_):
        gh, fl = 5.2, 4.4; H = gh + 2 * fl; nb = 11; bw = w / nb; bays = [-w / 2 + (i + 0.5) * bw for i in range(nb)]
        # ground floor arcade
        holes = [(b, 0.0, 2.6, 4.2) for b in bays]
        s.wallface(BASE, -w / 2, w / 2, 0, gh, holes, 0.5)
        for i, b in enumerate(bays):
            # arched head infill
            r = 1.3; sp = 2.9
            s.ext(BASE, [(b - r, sp)] + [(b + r * math.cos(a), sp + r * math.sin(a)) for a in np.linspace(PI, 0, 14)][1:-1] + [(b + r, sp), (b + r, 4.2), (b - r, 4.2)], 0.5, z=-0.5)
            s.ext(TRIM, list(arc(r + 0.22, 0, PI, 14, b, sp)) + list(arc(r, PI, 0, 14, b, sp)), 0.08)
            bx(s, TRIM, b - 0.18, sp + r - 0.05, 0, b + 0.18, sp + r + 0.4, 0.16)
            gm, uv = glint(s, True, '#ffd8a0', 0.9, 'hotel' if i % 2 else 'cafe')
            s.panel(gm, b, 2.1, -0.5, 2.6, 4.2, 0, uv)
            fr = paint('#3a4a44', 0.4)
            for o in (-1.25, -0.42, 0.42, 1.25): bx(s, fr, b + o - 0.05, 0, -0.5, b + o + 0.05, sp + (1.2 if abs(o) < 1 else 0), -0.4)
            for y in (0.05, 1.0, sp): bx(s, fr, b - r, y - 0.05, -0.5, b + r, y + 0.05, -0.4)
            if i % 2 == 0 and abs(b) > 5: s.awning(b, 4.6, 3.0, 1.6, 0.8, '#b8503a', True)
        for i in range(nb + 1):
            x = -w / 2 + i * bw
            s.column(TRIM, x, 0.35, 0.28, gh - 0.4, 0, TRIM, 'classic', 14)
            if 2 < i < nb - 2 and i % 2: s.sconce(x, 3.0, 3000, 0, 'globe')
        bx(s, TRIM, -w / 2 - 0.3, gh - 0.4, 0, w / 2 + 0.3, gh + 0.3, 0.8, ''); s.trim(TRIM, 'cornice', -w / 2 - 0.3, w / 2 + 0.3, gh + 0.3, 0.8, 0.8)
        s.balus(TRIM, (-w / 2, 0.65), (w / 2, 0.65), 0.95, gh + 0.3)
        # upper floors
        hs = [(b, gh + 0.6 + f * fl, 1.7, 3.0) for f in range(2) for b in bays]
        s.wallface(WALL, -w / 2, w / 2, gh, H, hs, 0.25)
        for (b, y0, ww, hh) in hs:
            s.sash(b, y0, ww, hh, 0.25, paint('#f0ece0', 0.45), 2, 4, False, stone=TRIM, head='ped' if y0 < gh + 2 else 'hood')
            if y0 > gh + 2: s.shutters(b, y0, ww, hh, '#6a8a80', R.random() < 0.25)
        for i in range(nb + 1):
            x = -w / 2 + i * bw; bx(s, TRIM, x - 0.35, gh + 0.3, 0, x + 0.35, H - 0.6, 0.15, 'zy'); bx(s, TRIM, x - 0.45, H - 1.1, 0, x + 0.45, H - 0.6, 0.25)
        s.trim(TRIM, 'string', -w / 2, w / 2, gh + fl + 0.2, 0, 1.5)
        s.trim(TRIM, 'cornice', -w / 2, w / 2, H, 0, 2.2); bx(s, TRIM, -w / 2, H, -0.3, w / 2, H + 0.2, 0.9, '')
        s.balus(TRIM, (-w / 2, 0.2), (w / 2, 0.2), 0.95, H + 0.2, 0.45, True)
        # mansard and central dome
        roofm = Mat('slates', '#a8b0b8')
        q4(s, roofm, (-w / 2, H, -0.3), (w / 2, H, -0.3), (w / 2 - 1.5, H + 4, -2.5), (-w / 2 + 1.5, H + 4, -2.5))
        q4(s, roofm, (w / 2, H, -0.3), (w / 2, H, -20), (w / 2 - 1.5, H + 4, -18), (w / 2 - 1.5, H + 4, -2.5)); q4(s, roofm, (-w / 2, H, -20), (-w / 2, H, -0.3), (-w / 2 + 1.5, H + 4, -2.5), (-w / 2 + 1.5, H + 4, -18))
        s.floor(roofm, -w / 2 + 1.5, -18, w / 2 - 1.5, -2.5, H + 4)
        for b in bays[::2]:
            if abs(b) > 5: s.dormer(b, H + 0.8, -0.9, TRIM, roofm, w=1.6)
        s.wallq(WALL, w / 2, 0, w / 2, -20, 0, H); s.wallq(WALL, -w / 2, -20, -w / 2, 0, 0, H)
        # centrepiece
        bx(s, WALL, -6.2, gh + 0.3, 0, 6.2, H + 1.5, 1.2, 'z')
        for o in (-4, 0, 4):
            with s.at(0, 0, 1.2):
                for f in range(2): s.sash(o, gh + 0.8 + f * fl, 1.8, 3.0, -0.06, paint('#f0ece0', 0.45), 2, 4, False, stone=TRIM, head='arch', sill=False)
        for o in (-6, -2, 2, 6): s.column(TRIM, o, 1.5, 0.3, H - gh - 0.8, gh + 0.3, TRIM, 'classic', 12)
        with s.at(0, 0, 1.9):
            bx(s, TRIM, -6.6, H - 0.5, -2, 6.6, H + 0.4, 0, ''); s.ext(TRIM, [(-6.8, H + 0.4), (6.8, H + 0.4), (0, H + 3.4)], 2.0, z=-2.0)
            s.ext(WALL, [(-5.4, H + 0.8), (5.4, H + 0.8), (0, H + 2.9)], 0.05, z=0)
            s.sign('GRAND CASINO', 0, H - 0.05, 0.7, fg='#c8a050', bg='#3a4a44', e=0, d=0.03, f='roman', border=False)
        with s.at(0, H, -6):
            s.cyl(WALL, 0, 0, 0, 5.5, 6, 24, caps='t')
            for i in range(12): a = i * TAU / 12; s.cyl(TRIM, math.sin(a) * 5.7, 3, math.cos(a) * 5.7, 0.25, 3, 8, caps='')
            s.cyl(TRIM, 0, 6, 0, 6.1, 0.5, 24)
            s.lathe(Mat('patina', '#90b0a0'), 0, 6.5, 0, [(5.6 * math.cos(a) * (1 + 0.08 * math.sin(a * 2)), 6.5 * math.sin(a)) for a in np.linspace(0, 1.45, 10)], 24)
            s.lathe(TRIM, 0, 12.8, 0, [(1.0, 0), (0.9, 2.2), (1.2, 2.4), (0.4, 3.2), (0.1, 5), (0, 5.2)], 10)
        for sx in (-1, 1):
            with s.at(sx * (w / 2 - 3), H, -4):
                s.cyl(WALL, 0, 0, 0, 3.2, 5, 16, caps='t'); s.cyl(TRIM, 0, 5, 0, 3.6, 0.4, 16)
                s.lathe(Mat('patina', '#90b0a0'), 0, 5.4, 0, [(3.3 * math.cos(a), 4 * math.sin(a)) for a in np.linspace(0, 1.5, 8)], 16); s.cyl(TRIM, 0, 9.2, 0, 0.3, 2, 6, r2=0.02)
        # entrance canopy
        s.box(paint('#3a4a44', 0.4), -3, 4.3, 0, 3, 4.5, 2.2, 0.02); s.box(cloth('#8a2a24', 'canvascloth'), -3.05, 3.95, 2.15, 3.05, 4.5, 2.25, 0)
        for sx in (-1, 1): s.box(cloth('#8a2a24', 'canvascloth'), sx * 3 - 0.05, 3.95, 0, sx * 3 + 0.05, 4.5, 2.2, 0)
        s.sign('SALONS DE JEU', 0, 4.22, 0.4, z=2.25, fg='#e8d8a8', bg='#8a2a24', e=0, d=0, f='deco', border=False)


casino()
# west side: a garden wall with creeper
s.box(BASE, -13.2, 0, -13, -12.6, 3.0, 0, 0.02); s.box(TRIM, -13.3, 3.0, -13, -12.5, 3.15, 0, 0.02)
with s.at(-12.6, 0, -6, E_):
    s.climber(-3, 2.2, 6, 2, 'bougain', 50); s.climber(3, 2.0, 5, 2.5, 'ivy', 40)
    s.put('lionhead', 0, 1.8, 0, sc=1.5, far=1)
s.lathe(TRIM, -12.6, 0, -6, [(1.0, 0), (1.0, 0.6), (1.1, 0.65), (1.1, 0.75), (0.9, 0.75), (0.9, 0.4)], 16, a0=0, a1=PI)
s.add(water('#2a8a9a'), lathe([(0.92, 0), (0, 0)], 16, 0, PI), T(-12.6, 0.62, -6), lit='vl'); s.block(-12, -7.1, -11.5, -4.9, 0.7)
# east piers into the garden
for z in (-11.5, -1.0):
    s.box(BASE, 12.3, 0, z - 1.3, 13.0, 3.2, z + 1.3, 0.02); s.stoneurn(12.65, z, 3.2, 0.9, TRIM, None)

# bar
with s.at(-9.5, 0, -10.9):
    s.counter(-2.4, 2.4, 0.6, 1.08, paint('#e8e0cc', 0.4), Mat('marble', mode='std'), z=0.0)
    for i in range(4): s.put('stool', -1.8 + i * 1.2, 0, 0.5, i)
    for i, n in enumerate(('wine3', 'wine1', 'bottle2', 'bottle6', 'wineglass', 'wineglass', 'tumbler')): s.put(n, -2.0 + i * 0.33, 1.08, -0.35 + (i % 2) * 0.15, i)
    s.put('notepads', 0.6, 1.08, -0.15, 0.3, 1.6); s.paper(pics.doc('Table 9', '08.10 eggs, two.\n08.22 scratches left ear.\n08.40 asks for the Major.\n09.05 asks again.', None, 4, hand=True), 0.9, 1.085, -0.15, 0.2, -0.2)
    s.setmark('c2', 0.8, 1.2, -0.15)
with s.at(-9.5, 0, -12.55): s.backbar(-2.3, 2.3, 1.0, 3, 0.4, body=paint('#e8e0cc', 0.4), mirror_=False)
s.block(-12, -10.8, -7, -10.2, 0.8)
# chess
s.rtab(0, -4.5, 0.5, 0.76, Mat('marble', mode='std'), BLACKIRON); s.put('chessset', -0.05, 0.76, -4.5, 0.2, 0.9)
s.put('bookstack', 0.33, 0.76, -4.35, 0.5, 0.8); s.put('folders1', 0.3, 0.76, -4.7, 0.2, 0.7); s.setmark('c1', 0.33, 0.95, -4.4)
s.setmark('chess', 0, 0, -5.35, S_); s.sit('chess', 'giltchair', 0.05); s.put('giltchair', 0.2, 0, -3.6, PI + 0.3)
# roulette and the microphone
s.put('roulette', 4.5, 0, -8.0)
with s.at(4.5, 0.55, -7.45):
    s.cyl(chrome('#c0c0c0', 0.25), 0, 0, 0, 0.05, 0.08, 12, axis='z'); s.ball(iron('#303030'), 0, 0, 0.1, 0.06, 10, sc=(1, 1.3, 0.8)); s.rod(chrome(), (0, 0, 0.02), (0, 0.17, 0.02), 0.01)
s.tube(rubber(), spline([(4.5, 0.55, -7.5), (4.6, 0.1, -7.5), (5.2, 0.01, -7.3), (6.5, 0.01, -8.5), (7, 0.01, -12.9)], 6), 0.01, 4)
s.setmark('c3', 4.5, 0.55, -7.3)
for (x, z, a) in ((3.6, -6.9, PI), (5.6, -6.9, PI + 0.3), (6.4, -8, W_)): s.put('giltchair', x, 0, z, a)
# card table and briefcase
s.put('cardtable', -7, 0, -7, 0.0, (0.95, 1, 1.6)); s.put('briefcase', -6.9, 0.785, -6.9, 0.4)
s.paper(pics.doc('MANIFEST', 'Item: one.\nNumber: none.\nHousing: black.\nDestination: Mittelwerk, Nordhausen.', 'SECRET', 5), -6.5, 0.79, -6.8, 0.21, -0.3)
s.setmark('c4', -6.9, 0.95, -6.9)
for a in (-1.2, 1.3): s.put('giltchair', -7 + math.sin(a) * 1.5, 0, -7 + math.cos(a) * 1.3, a + PI)
# café tables at the edges
for (x, z) in ((9.5, -10.5), (9.8, -3.0), (-10, -2.8), (5.5, -2.6)):
    s.put('irontable', x, 0, z, 0); s.around(x, z, 3, 1.05, 'cafechair', R.uniform(0, 3), 0.3)
    s.tabletop(x, 0.75, z, 'dinner', 0.3, 4); s.block(x - 0.8, z - 0.8, x + 0.8, z + 0.8, 0.8)
s.put('parasol2', 9.8, 0, -3.0); s.put('parasol1', -10, 0, -2.8)
for x in (-4.2, 4.2): s.stoneurn(x, -12.0, 0, 0.9); s.block(x - 0.4, -12, x + 0.4, -11.6, 1)
for (x, z) in ((-11.9, -9.2), (11.7, -0.8), (-4.2, -0.7), (7.2, -12.2)): s.put('potkentia', x, 0, z, x, 1.4)
s.put('chalkboard', -2.6, 0, -12.0, 0.2)
s.crowd('riviera', 6, area=[-11, -11, 11, -1], seed=3)

# ------------------------------------------------------------------ gardens
def ingarden(x, z): return ((x > 12) & (x < 40.5) & (z > -10.5) & (z < -1.5)) | ((x > 33.5) & (x < 40.5) & (z > -2) & (z < 12))


s.floor(GRAV, 12.6, -10.6, 40.6, -1.7); s.floor(GRAV, 33.6, -1.7, 40.6, 14)
with s.mode(lmk=0.3): s.floor(LAWN, 12.6, -40, 70, -10.6); s.floor(LAWN, 40.6, -10.6, 70, 9)
s.hedgebox(13, -12.2, 42, -10.5, 2.6, dens=4); s.hedgebox(40.5, -10.5, 42.2, 8.5, 2.6, dens=4); s.hedgebox(32.2, 3.8, 33.6, 8.5, 2.4, dens=4)
s.hedgebox(16, -10.5, 18, -6.5, 2.2); s.hedgebox(22, -5.5, 24, -1.7, 2.2); s.hedgebox(28, -10.5, 30, -6.5, 2.2)
for (x, z) in ((17, -6.9), (23, -5.1), (29, -6.9)): s.topiary(x, 2.6, z, 0.55)
# a pavilion on the last block
with s.at(34, 0, -5.25):
    s.cb(BASE, 0, 0, 0, 2.2, 0.3, 1.7, 0.02); s.cb(WALL, 0, 0.3, 0, 1.9, 2.3, 1.4, 0.02); s.cb(TRIM, 0, 2.6, 0, 2.3, 0.25, 1.8, 0.03)
    s.lathe(Mat('patina', '#90b0a0'), 0, 2.85, 0, [(1.3, 0), (1.0, 0.5), (0.4, 1.0), (0.1, 1.3), (0, 1.8)], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=20)
    for ry, o in ((0, 0.7), (PI, 0.7), (PI / 2, 0.95), (-PI / 2, 0.95)):
        with s.at(ry=ry), s.at(0, 0, o): s.panel(art.M('grille', '#6a8a80'), 0, 1.5, 0.01, 0.9, 1.5); s.rectframe(TRIM, 0, 1.5, 0.9, 1.5, 0.08, 0.05)
with s.at(34, 0, -4.55): s.climber(0.6, 2.2, 1.5, 1.5, 'bougain', 16)
# statuary and benches in the bays
for (x, z, ry) in ((20, -10.0, 0), (26, -2.4, PI), (37.5, -9.8, 0)):
    with s.at(x, 0, z, ry):
        s.cb(TRIM, 0, 0, 0, 0.9, 1.1, 0.9, 0.03); s.cb(TRIM, 0, 1.1, 0, 1.05, 0.12, 1.05, 0.02); s.put('bust', 0, 1.22, 0, 0, 1.6, far=1, inst=True)
    s.block(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 1.1)
s.put('parkbench', 14.5, 0, -9.9, 0); s.put('parkbench', 26.2, 0, -9.9, 0); s.put('statue', 39.3, 0, -9.2, -0.8, 1.3, far=1); s.block(38.6, -10, 40, -8.5, 2)
for (x, z) in ((20.5, -2.3), (31, -2.3), (32, -9.9), (34.3, 2), (39.8, 4.5)): s.stoneurn(x, z, 0, 0.75, TRIM, 'bush3')
for (x, z) in ((34.3, 2), (39.8, 4.5)): s.block(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1)
for i in range(16): s.put('cypress', 14 + i * 2.2 + R.uniform(-0.5, 0.5), 0, -14 - R.uniform(0, 5), i, R.uniform(0.8, 1.3), inst=True)
for i in range(8): s.put(R.choice(['cypress', 'datepalm', 'tree3']), R.uniform(44, 56), 0, R.uniform(-14, 6), i, R.uniform(0.9, 1.3), inst=True)
for i in range(10): s.put(R.choice(['datepalm', 'cypress', 'tree']), R.uniform(-45, -16), 0, R.uniform(-25, -2), i, R.uniform(1, 1.4), inst=True)
with s.mode(lmk=0.2): s.floor(LAWN, -80, -60, 12.6, -0.2, -0.02); s.floor(LAWN, 12.6, -60, 70, -40)
# flower borders
for (x0, x1, z) in ((18.3, 27.7, -10.2), (13.3, 21.7, -2.0), (24.3, 33, -2.0)):
    for x in np.arange(x0, x1, 1.1):
        if any(abs(x - q) < 1.2 for q in (20, 26, 14.5, 26.2, 20.5, 31)): continue
        s.put(R.choice(['bush3', 'bougain', 'bush']), x, -0.1, z, R.uniform(0, 6), 0.55, inst=True)

# harbour gate and quay
with s.at(37, 0, 8.6, N_):
    for sx in (-1, 1):
        s.cb(BASE, sx * 2.0, 0, 0, 0.9, 3.6, 0.9, 0.03); s.cb(TRIM, sx * 2.0, 3.6, 0, 1.1, 0.2, 1.1, 0.03); s.ball(TRIM, sx * 2.0, 4.15, 0, 0.35, 14)
        s.box(BASE, sx * 2.4, 0, -0.25, sx * 6, 1.0, 0.25, 0.02); s.ironrail((sx * 2.4, 0), (sx * 6, 0), 1.8, 1.0)
        with s.at(sx * 1.55, 0, 0, -sx * 1.2):
            s.ironrail((0, 0), (-sx * 1.5, 0), 2.8, 0.1, 0.12)
            for y in (0.6, 2.2): s.beam(BLACKIRON, (0, y, 0), (-sx * 1.5, y, 0), 0.04, 0.04, 0)
    s.tube(BLACKIRON, [(2.0 * math.cos(a), 3.3 + 1.0 * math.sin(a), 0) for a in np.linspace(0, PI, 16)], 0.04, 6)
    s.tube(BLACKIRON, [(2.0 * math.cos(a), 3.3 + 0.6 * math.sin(a), 0) for a in np.linspace(0, PI, 16)], 0.025, 5)
    s.sign('PORT', 0, 4.05, 0.4, fg='#d8b860', bg='#1e1e20', e=0, d=0.02, f='roman', border=False)
    lantern(s, 0, 3.0, 0, i=0)
s.box(BASE, 28, -3, 9, 80, 0.0, 16, 0.03); s.floor(Mat('quaystone'), 28, 9, 80, 16, 0.005)
for x in range(30, 80, 6): s.put('bollard', x, 0, 15.5)
s.put('wcrate', 41, 0, 12, 0.3); s.put('keg', 42.5, 0, 12.5); s.put('wcrate3', 33, 0, 13, 1)
for i in range(6): s.boat(31 + i * 7, 22 + (i % 2) * 2, PI + R.uniform(-0.1, 0.1), R.uniform(7, 11), SEA, R.choice(['#f0ece0', '#e8e0d0', '#3a5a7a']), '#8a3a2a', mast=R.uniform(10, 15))
s.gaslamp(35, 12, on=False); s.gaslamp(46, 12, on=False)

# ------------------------------------------------------------------ the coast beyond
HILL = Mat('hillside')
hills = [s.farhill(HILL, -420, 180, 260, 380, 130, -5, 40, 3), s.farhill(HILL, 480, 260, 240, 420, 160, -5, 40, 5), s.farhill(HILL, 0, -110, 160, 60, 30, -2, 32, 11)]
s.farhill(Mat('hillgrass'), 0, -420, 700, 300, 220, -5, 44, 7); s.farhill(HILL, -150, -900, 900, 300, 380, -5, 40, 9)
with s.mode(lit='far'):
    n = 0
    for i in range(600):
        side = i % 3
        x, z = [(R.uniform(-400, -170), R.uniform(-50, 450)), (R.uniform(250, 460), R.uniform(-50, 550)), (R.uniform(-130, 130), R.uniform(-130, -55))][side]
        y = hills[side](x, z)
        if not 3 < y < (70 if side < 2 else 30): continue
        w = R.uniform(8, 16) if side < 2 else R.uniform(7, 12); s.cityblock(x, z, w, 9, R.uniform(8, 14), y - 4, R.uniform(-0.3, 0.3), Mat('far_render', R.choice(['#ffe8c8', '#ffd8b0', '#ffffff', '#f0c8a0'])), 'pantile', chim=False)
        n += 1
        if n > 80: break
    # lighthouse on the point
    ly = hills[1](400, 560); s.cyl(paint('#f0ece4'), 400, ly - 5, 560, 6, 40, 10, r2=4); s.cyl(paint('#a03020'), 400, ly + 35, 560, 4.5, 6, 10)
flush(s)

s.probe(0, 2, 10); s.probe(0, 2, -6); s.probe(26, 2, -6)
s.sky('kloofendal_48d_partly_cloudy_puresky', 1.0, face=(0.6, 0, 0.8))
s.look(fog=dict(color=[0.55, 0.68, 0.85], density=0.0006, height=300, start=40), grade='summer', vignette=0.2, far=3000, vol=0)
s.opts['goldsand'] = dict(macro=0.7, detile=1); s.opts['patio'] = dict(macro=0.4); s.opts['palegravel'] = dict(macro=0.7, detile=1); s.opts['render'] = dict(dirt=0.2, macro=0.4); s.opts['grass'] = dict(macro=0.8)
s.wind = 0.4

s.shot('start', (-4, 1.62, 9), (-1, 1.0, 19), 64)
s.shot('camp', (-2.5, 1.6, 13.5), (-8, 1.2, 9), 60)
s.shot('casino', (4, 1.7, 12), (-2, 6, -13), 62)
s.shot('terrace', (0.5, 1.62, -0.8), (-1, 1.6, -10), 64)
s.shot('bar', (8, 1.8, -5), (-8, 1.5, -10), 60)
s.shot('garden', (13, 1.62, -4), (30, 1.5, -6.5), 62)
s.shot('gate', (36.5, 1.62, -3), (37.5, 2, 12), 62)
s.establish('The beach', (6, 2.2, 5.5), (-6, 1.0, 16), 55)
s.establish('The casino', (8, 2.4, -1.5), (-6, 2.5, -11), 55)
s.establish('The back stairs', (13, 1.8, -3.5), (30, 1.5, -6.5), 55)
done(s)
