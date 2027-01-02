"""A crossroads on the Lüneburg Heath in late summer, after rain."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from land import *
from PIL import Image, ImageDraw, ImageFilter
import fonts

s = Set('heath'); R = s.R
s.outdoor(density=6, cell=0.4, volcell=1.5, vol=(-20, 0, -20, 20, 6, 20)); s.trimax = 90000; s.hero = 5
s.flooris('grass')

T1 = curve([(0, 160), (8, 80), (-3, 40), (0, 14), (0, 0), (2, -16), (-6, -45), (10, -100), (30, -220)])
T2 = curve([(-220, 30), (-90, 10), (-40, 4), (-16, 1), (0, 0), (16, -2), (45, -10), (100, 5), (220, -20)])
ST = curve([(-60, -120), (-40, -60), (-24, -28), (-17, -14), (-14.2, -8), (-15.5, -2), (-22, 8), (-34, 20), (-60, 40), (-120, 60)])
WL = -0.3


def td_(x, z): return np.minimum(pathdist(T1, x, z), pathdist(T2, x, z))
def sd_(x, z): return pathdist(ST, x, z)


def ground(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float); r = np.hypot(x, z)
    big = (noise2(x * 0.006 + 3, z * 0.006, 11) - 0.5) * 2; mid = (noise2(x * 0.04, z * 0.04, 12) - 0.5) * 2; fine = (noise2(x * 0.3, z * 0.3, 13) - 0.5) * 2
    out = sm(16, 70, r); far_ = sm(60, 400, r)
    y = fine * 0.12 + mid * (0.25 + 2.5 * out) + big * 40 * far_ + far_ * 10
    d = td_(x, z); y = y - 0.06 * sm(1.8, 0.8, d)
    q = sd_(x, z); y = y * sm(1.5, 14, q) + (-0.55 + 0.6 * sm(0.4, 2.2, q)) * sm(14, 1.5, q) + fine * 0.05
    return y


g = lambda x, z: float(ground(x, z))
HEATH = Mat('moorland'); GRASS = Mat('meadow', '#e8dcc0'); TRACK = Mat('sandpath', '#c8b8a0'); BED = Mat('riverbed')
ax = spread(0, 24, 900, 96, 22)
s.layered(0, 0, 0, 0, ground, [
    (BED, lambda x, z: sm(2.4, 1.4, sd_(x, z))),
    (TRACK, lambda x, z: sm(1.7, 0.9, td_(x, z) + (noise2(x * 0.5, z * 0.5, 3) - 0.5) * 1.2) * (np.hypot(x, z) < 200)),
    (GRASS, lambda x, z: np.maximum(sm(0.52, 0.6, noise2(x * 0.07, z * 0.07, 21)), sm(4.5, 2.5, sd_(x, z)) * 0.9) + sm(3.0, 1.5, td_(x, z)) * 0.4 * sm(0.4, 0.6, noise2(x * 0.2, z * 0.2, 4))),
    (HEATH, None)], xs=ax, zs=ax, lmk=0.7)
# a smoother ribbon keeps the near track crisp
for T_ in (T1, T2):
    near = [p for p in T_ if np.hypot(*p) < 60][::3]
    s.ribbon(TRACK, near, 1.9, ground, 0.02, 4, 3, wob=0.35)
near = [p for p in ST if np.hypot(*p) < 70][::2]
s.ribbon(water('#2a3a30'), near, 3.4, lambda x, z: x * 0 + WL, 0.0, 2, 3, lit='vl', wob=0)
s.cfg['water'] = dict(deep='#141a10', shallow='#7a7048', clarity=1.2, waves=0.25, waveScale=0.3, flow=[-0.2, 0.6], speed=1.0, foam=0.04, caustic=0.6)

# ------------------------------------------------------------------ fingerpost
GREY = Mat('planks', '#a8a090')
with s.at(2, 0, -2, 0.3):
    s.cb(wood('#7a7064'), 0, -0.2, 0, 0.16, 3.3, 0.16, 0.02); s.lathe(wood('#7a7064'), 0, 3.1, 0, [(0.12, 0), (0.13, 0.04), (0.05, 0.14), (0, 0.2)], 4, a0=PI / 4, a1=PI / 4 + TAU, angle=20)
    for i, (name, a) in enumerate((('Cuxhaven', PI), ('Berlin', 0.2), ('Nordhausen', -PI / 2 + 0.3), ('Lüneburg', PI / 2 + 0.2))):
        with s.at(0, 2.85 - i * 0.27, 0, a - 0.3 + PI, rz=R.uniform(-0.07, 0.07)):
            s.ext(wood('#8a8070'), [(0.05, -0.1), (1.0, -0.1), (1.15, 0), (1.0, 0.1), (0.05, 0.1)], 0.03, z=-0.015, bev=0.005)
            n, ar = art.sign(name, '#2a2622', '#a89c88', 'old', border=False, wear=0.9)
            w = min(0.9, 0.17 * ar); s.panel(art.M(n), 0.55, 0, 0.018, w, 0.17); s.panel(art.M(n), 0.55, 0, -0.018, w, 0.17, PI)
    for i in range(5): s.rock(math.cos(i * 1.3) * 0.3, math.sin(i * 1.3) * 0.3, 0.15, -0.03, Mat('rock', '#a0a098'), n=8)
s.setmark('h1', 2, 2.4, -2)

# ------------------------------------------------------------------ the stream and the harmonica
for i in range(70):
    p = ST[R.randrange(len(ST))]
    if np.hypot(*p) > 45: continue
    x, z = p[0] + R.gauss(0, 1.2), p[1] + R.gauss(0, 1.2); k = R.uniform(0.1, 0.4)
    s.add(Mat('rock', R.choice(['#a09c94', '#8a8880'])), crag(i % 7, 10, 6), xf(x, g(x, z), z, i, s=(k, k * 0.6, k * 0.8)), lit='vl')
hx, hz = -12.9, -8.0
s.rock(hx, hz, 0.35, g(hx, hz) - 0.12, Mat('rock', '#a09c94'), 0.5, seed=3); s.rock(hx - 0.5, hz - 0.3, 0.3, g(hx - 0.5, hz - 0.3) - 0.1, Mat('rock', '#8a8880'), 0.7, seed=5); s.rock(hx - 0.3, hz + 0.5, 0.25, g(hx - 0.3, hz + 0.5) - 0.1, Mat('rock', '#a09c94'), 0.7, seed=6)
top = g(hx, hz) - 0.12 + 0.35 * 0.5 * 0.35 + 0.35 * 0.5 * 0.8
with s.group('h2'), s.at(hx, top, hz, 0.6):
    s.cb(chrome('#d0d0d0', 0.2), 0, 0, 0, 0.16, 0.035, 0.045, 0.008); s.cb(wood('#5a2a18'), 0, 0.01, 0, 0.165, 0.015, 0.05, 0)
    for i in range(10): s.cc(DARK, -0.063 + i * 0.014, 0.018, 0.026, 0.008, 0.01, 0.002, 0)
s.setmark('h2', hx, top + 0.1, hz)
for i in range(40):
    p = ST[R.randrange(len(ST))]; x, z = p[0] + R.choice([-1, 1]) * R.uniform(1.8, 3.2), p[1] + R.uniform(-1, 1)
    if np.hypot(x, z) < 40 and math.hypot(x - hx, z - hz) > 1.5 and float(td_(x, z)) > 2: s.put('sedge', x, g(x, z) - 0.05, z, i, R.uniform(0.6, 1.0), inst=True, nocast=True)
# stepping stones where the track crosses
for i in range(5): s.rock(-20.2 + i * 0.1 - (i - 2) * 0.7, 1.6, 0.4, -0.45, Mat('rock', '#a09c94'), 0.6, n=10)

# ------------------------------------------------------------------ gorse and the newspaper
def scrap():
    w, h = 384, 512; im, d = art.canvas(w, h, (214, 206, 186)); r = random.Random(4)
    d.text((w / 2, 40), 'MB DROPP', font=fonts.font('ultra', 58), fill=(30, 28, 26), anchor='mm')
    ph = Image.new('L', (300, 220), 70); q = ImageDraw.Draw(ph)
    for _ in range(60):
        a, rr = r.uniform(0, TAU), r.uniform(0, 1); cx, cy, k = 150 + math.cos(a) * 80 * rr, 70 + math.sin(a) * 30 * rr, r.uniform(14, 30); q.ellipse([cx - k, cy - k, cx + k, cy + k], fill=r.randint(170, 235))
    for _ in range(30): cx, cy, k = 150 + r.gauss(0, 8), r.uniform(80, 190), r.uniform(10, 18); q.ellipse([cx - k, cy - k, cx + k, cy + k], fill=r.randint(140, 200))
    q.rectangle([0, 195, 300, 220], fill=40); im.paste(ph.filter(ImageFilter.GaussianBlur(5)).convert('RGB'), (42, 85))
    for c in range(3):
        for j in range(16): d.line([42 + c * 102, 320 + j * 10, 42 + c * 102 + r.randint(70, 94), 320 + j * 10], fill=(90, 86, 80), width=3)
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w], np.float32)[:, None, None]; n = art.nz(w, h, 10, 5, 4)
    e = np.minimum.reduce([x, 1 - x, y, 1 - y]); o = (e + (n - 0.5) * 0.25 > 0.06).astype(np.float32)
    return dict(c=pics.aged(art.arr(im), 0.9, 4, 1), o=o, r=0.9)


s.put('furzebush', 11.2, g(11.2, 9.2) - 0.1, 9.2, 0.5, 1.5); s.put('furzebush', 12.0, g(12, 8.4) - 0.1, 8.4, 2, 1.1); s.put('furzebush', 10.8, g(10.8, 10.2) - 0.1, 10.2, 4, 1.0)
u, v = np.meshgrid(np.linspace(-0.2, 0.2, 6), np.linspace(-0.26, 0.26, 7))
s.add(art.M(drawn('scrap', scrap, 0.75), mode='cut'), grid(np.stack([u, v, 0.05 * np.sin(u * 9) + 0.04 * np.cos(v * 7)], -1), np.stack([u / 0.4 + 0.5, v / 0.52 + 0.5], -1)), xf(9.95, 0.75, 9.0, -PI / 2 - 0.3, -0.3, 0.2))
s.setmark('h3', 9.9, 0.75, 9.0)

# ------------------------------------------------------------------ erratics and groves
for (n, x, z, k) in (('mossrock1', -10.5, 7.5, 1.2), ('mossrock4', -11.6, 8.4, 1.0), ('mossrock8', -9.6, 6.6, 1.3)): s.put(n, x, g(x, z) - 0.25, z, x, k)
s.layout(block=[[1.85, -2.15, 2.15, -1.85, 3], [-12.4, 6.2, -9.2, 9.2, 1.6], [10.2, 8.2, 12.4, 10.4, 1.5]])
marks = [(m[0], m[2]) for m in s.G['marks'].values()]
clear = lambda x, z, r=3.0: float(td_(x, z)) > r and float(sd_(x, z)) > r and all(math.hypot(x - a, z - b) > r for a, b in marks) and not (abs(x) < 4 and z < 0)

for (n, x, z, k) in (('mossrock3', 14, -12, 1.3), ('mossrock11', -6, -15, 1.2), ('mossrock13', 6, 15, 1.0), ('mossrock1', 26, 14, 1.6), ('mossrock4', -28, -12, 1.5)):
    s.put(n, x, g(x, z) - 0.3, z, z, k, far=1)
    if abs(x) < 18 and abs(z) < 18: s.block(x - 1, z - 1, x + 1, z + 1, 1)
for (x, z) in ((-9, 11), (15, -8), (-15, 14), (13, 4), (-4, -16.5), (9, -14)):
    for i in range(R.randint(2, 4)):
        px, pz = x + R.gauss(0, 1.3), z + R.gauss(0, 1.3)
        if clear(px, pz, 2.2): s.put(R.choice(['junA', 'junB']), px, g(px, pz) - 0.1, pz, R.uniform(0, 6), R.uniform(0.7, 1.2), inst=True)
s.put('silver1', -11.5, g(-11.5, 10.5), 10.5, 1, inst=True); s.put('silver2', 14.5, g(14.5, -10), -10, 2, inst=True); s.put('silver3', -19, g(-19, -12), -12, 3, inst=True)
s.put('stump', 5, g(5, -12) - 0.1, -12, 1, 0.7, far=1); s.put('drift', -7, g(-7, 12), 12, 0.8, far=1)

ok = lambda x, z: clear(x, z, 4)
for (cx, cz, n) in ((30, -30, 9), (-35, 30, 8), (38, 25, 7), (-30, -40, 8), (55, -5, 6), (-10, 50, 6), (20, 45, 5)):
    s.trees(['silver1', 'silver2', 'silver3'], cx - 8, cz - 8, cx + 8, cz + 8, n, (0.8, 1.3), g, ok, 3, inst=True)
s.trees(['junA', 'junB'], -60, -60, 60, 60, 70, (0.7, 1.5), g, lambda x, z: ok(x, z) and max(abs(x), abs(z)) > 17, 3, inst=True)
s.trees(['furzebush'], -50, -50, 50, 50, 30, (0.8, 1.5), g, lambda x, z: ok(x, z) and max(abs(x), abs(z)) > 16, 4, inst=True)
s.trees(['scots1', 'scots2'], -90, -90, 90, 90, 16, (0.9, 1.3), g, lambda x, z: ok(x, z) and math.hypot(x, z) > 45, 6, inst=True)
# the far pine line
for i in range(420):
    a = R.uniform(0, TAU); r = R.uniform(130, 260) + 40 * math.sin(a * 3)
    if float(noise2(math.cos(a) * 2, math.sin(a) * 2, 5)) < 0.42: continue
    x, z = math.sin(a) * r, math.cos(a) * r; s.put('farpine', x, g(x, z) - 0.5, z, i, R.uniform(1.0, 1.6), inst=True, nocast=True)

# ground cover
def cover(x, z):
    d, q = float(td_(x, z)), float(sd_(x, z))
    if d < R.uniform(1.2, 2.0) or q < 1.8: return
    if q < 4: return R.choice(['sedge', 'moorgrass'])
    grassy = float(noise2(x * 0.07, z * 0.07, 21)) > 0.56
    return R.choice(['moorgrass', 'moorgrass', 'heathB']) if grassy or R.random() < 0.12 else R.choice(['heathA', 'heathA', 'heathB'])


n = 0
for _ in range(2600):
    x, z = R.uniform(-26, 26), R.uniform(-26, 26); k = cover(x, z)
    if k: s.put(k, x, g(x, z), z, R.uniform(0, 6), R.uniform(0.8, 1.3), inst=True, nocast=True, lod=1 if n % 2 else 0); n += 1
for _ in range(900):
    a, r = R.uniform(0, TAU), R.uniform(26, 75); x, z = math.sin(a) * r, math.cos(a) * r
    if max(abs(x), abs(z)) > 26 and cover(x, z): s.put('heathC' if R.random() < 0.8 else 'moorgrass', x, g(x, z) - 0.1, z, a, R.uniform(1.0, 1.6), inst=True, nocast=True, lod=1)
s.fx('leaves', (0, 3, 0), scale=12)

# threads hang in open air; keep them off the obstacles
s.setmark('k6', 1.5, 1.5, 8)

s.probe(0, 2, 4); s.probe(-11, 1.5, -8)
s.sky('farm_field_puresky', 1.0, face=(0.25, 0, 1), sat=0.8)
s.look(fog=dict(color=[0.36, 0.39, 0.44], density=0.0025, height=60, start=20), grade='neutral', sun=0.6, contrast=1.08, saturation=0.95, vignette=0.25, far=2500, vol=dict(density=0.004, sun=0.6, ambient=0.1))
s['after'] = dict(sun=1.25, sunTint=[1.0, 0.9, 0.75], saturation=1.12, temp=0.25, fog=dict(color=[0.5, 0.5, 0.5], density=0.0014, height=60, start=30), exposure=1.08)
s.opts['moorland'] = dict(macro=1.0, detile=1, wet=0.15, puddle=0); s.opts['meadow'] = dict(macro=1.0, detile=1); s.opts['sandpath'] = dict(wet=0.4, puddle=0.35, macro=0.7); s.opts['riverbed'] = dict(wet=0.6, puddle=0)
s.wind = 0.6

s.shot('start', (0, 1.62, 14), (0.5, 1.8, -10), 64)
s.shot('post', (-1.5, 1.6, 2.5), (2, 2.3, -2), 55)
s.shot('stream', (-9.5, 1.5, -5), (-15, -0.2, -10), 60)
s.shot('gorse', (6.5, 1.5, 8), (11, 0.8, 9), 60)
s.shot('wide', (14, 3.5, 16), (-6, 1, -8), 60)
s.shot('bow', (0, 1.62, 6), (0, 60, -200), 70, events=['rainbow'])
s.establish('The crossroads', (10, 2.6, 15), (-2, 1.5, -6), 55)
done(s)
