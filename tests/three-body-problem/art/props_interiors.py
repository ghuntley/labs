"""Furniture and small things for the rooms on Earth. Built through models.py: `models.py -- rooms rooms2`."""
import math, random
import numpy as np
from mathutils import Vector, Matrix, Euler
import craft
from craft import at, fine, ss, nz, surf, cushion, drape, cloth, circle, rect, spline, sweep, pipe, rod, revolve, turned, slab, planks, leg, framed, pull, knob, drawer, bolts, lying_book

REG = {}
TAU = math.tau
BOOKS = ['book1', 'book2', 'book3', 'book4', 'book5', 'oldpaper', 'canvas', 'manila', 'slate', 'olive', 'rust']
# Plainer entries swapped for ones that answer light like the real thing.
BETTER = {'crystal': 'clearglass', 'card': 'kraft', 'iron': 'castiron', 'alloy2': 'alu', 'cloth': 'upholstery', 'paper': 'oldpaper', 'straw': 'wicker', 'brass': 'brass2'}


G = ['rooms']


def model(name=None, ao=.6):
    def deco(f):
        def run(m):
            f(m); m.lod = .04 if ao >= .5 else 0
            for k, l in m.parts.items(): m.parts[k] = [(o, BETTER.get(mat, mat)) for o, mat in l]
        REG.setdefault(G[0], []).append((name or f.__name__, ao, run)); return f
    return deco


def mark(m): return len(m.parts[m.cur])


def moved(m, start, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    mx = Matrix.Translation((x, y, z)) @ Euler([math.radians(a) for a in (rx, ry, rz)], 'YXZ').to_matrix().to_4x4() @ Matrix.Scale(s, 4); R = np.array(mx.to_3x3())
    for ob, _ in m.parts[m.cur][start:]:
        ob.data.transform(mx); ob.data.update(); ex = m.extra.get(ob.name)
        if ex and 'facing' in ex: v = R @ ex['facing']; ex['facing'] = v / np.linalg.norm(v)


def B(m, mat, x, y, z, w, h, d, bev=.006, **k):
    """Box standing on y."""
    return m.box(mat, (x, y + h / 2, z), (w, h, d), bev, seg=1, **k)


def C(m, mat, x, y, z, r, h, r2=None, n=12, **k): return m.cyl(mat, (x, y, z), (x, y + h, z), r, r2, n, **k)


def L(m, mat, prof, x=0, y=0, z=0, n=16, **k): return m.lathe(mat, prof, (x, y, z), n=n, smooth=60, **k)


def legs(m, mat, x, z, h, r=.02, r2=None, n=8):
    for sx in (1, -1):
        for sz in (1, -1): C(m, mat, sx * x, 0, sz * z, r, h, r2, n)


def sqlegs(m, mat, x, z, h, r=.022):
    for sx in (1, -1):
        for sz in (1, -1): leg(m, mat, sx * x, sz * z, h, r, .75)


def pole(m, mat, a, b, r, R, n=10):
    """A rough branch."""
    a, b = np.array(a, float), np.array(b, float); k = 6
    path = [a + (b - a) * t + (np.array([R.uniform(-1, 1) for _ in range(3)]) * r * .15 if 0 < t < 1 else 0) for t in np.linspace(0, 1, k)]
    return sweep(m, mat, path, circle(r, n), scale=[R.uniform(.9, 1.08) for _ in range(k)], smooth=80)


class Foliage:
    """Many folded leaves gathered into one mesh."""
    def __init__(self): self.V, self.F, self.T = [], [], []

    def leaf(self, p, yaw, pitch, l, w=.5, tone=1.0):
        p = np.array(p, float); d = np.array([math.cos(yaw) * math.cos(pitch), math.sin(pitch), math.sin(yaw) * math.cos(pitch)]); s = np.array([-math.sin(yaw), 0, math.cos(yaw)]); up = np.cross(s, d)
        o = len(self.V)
        for i, t in enumerate((0, .25, .5, .75, 1)):
            hw = l * w * .5 * math.sin(math.pi * min(max(t, .04), .98)) ** .8; c = p + d * l * t - up * l * .25 * t * t
            for k in (-1, 0, 1): self.V.append(c + s * hw * k + up * abs(k) * hw * .25); self.T.append(tone * (.85 + .2 * t + (.12 if k == 0 else 0)))
            if i:
                for k in (0, 1): q = o + (i - 1) * 3 + k; self.F.append((q, q + 1, q + 4, q + 3))

    def build(self, m, mat): m.mesh(mat, self.V, self.F, tint=np.array(self.T), smooth=80, two=True)


def bloom(m, mat, c, r, a=0):
    for k, (s, y) in enumerate(((1, 0), (.65, .3))):
        revolve(m, mat, [(0, 0), (r * .5 * s, r * .2), (r * s, r * .7), (r * .8 * s, r * .75), (0, r * .3)], np.add(c, (0, r * y, 0)), 15, (15, math.degrees(a) + k * 30, 0), wob=lambda A, T: 1 + .25 * np.cos(A * 5) * T, smooth=70, recalc=True)


# ---------------------------------------------------------------- small vessels
GLASS = {'green': 'greenglass', 'crystal': 'clearglass', 'tileg': 'greenglass', 'chitin': 'tea', 'leather': 'amberglass'}


def bottle(m, mat='green', label='paper', cap='gold', h=.28, r=.036, n=14):
    n = max(n, 12)
    revolve(m, GLASS.get(mat, mat), [(0, 0), (r * .9, 0), (r, .01), (r, h * .58), (r * .93, h * .64), (r * .8, h * .7), (r * .5, h * .77), (r * .38, h * .82), (r * .36, h), (0, h)], n=n, recalc=True, smooth=60)
    if label: revolve(m, 'decal', [(r * 1.03, h * .2), (r * 1.03, h * .46)], n=8, arc=2.2, a0=-1.1, tile='bottlelabel' if label in ('paper', 'red', 'bone') else 'label', smooth=70)
    if cap: C(m, cap, 0, h * .9, 0, r * .42, h * .11, n=10)


def handle(m, mat, x, y0, y1, out, r):
    sweep(m, mat, spline([(x - .003, y0, 0), (x + out * .8, y0 - .004, 0), (x + out, (y0 + y1) / 2, 0), (x + out * .7, y1 + .006, 0), (x - .006, y1, 0)], 3), circle(r, 6), smooth=80)


def plate(m, r, x=0, y=0, z=0, h=.018, mat='porcelain'):
    revolve(m, mat, [(0, 0), (r * .5, 0), (r * .55, h * .2), (r, h * .85), (r * .98, h), (r * .55, h * .4), (0, h * .4)], (x, y, z), 20, recalc=True, smooth=60)


def cup(m, mat='porcelain', r=.04, h=.07, fill='tea', n=12, c=(0, 0, 0)):
    L(m, mat, [(0, 0), (r * .6, 0), (r * .7, .008), (r * .9, h * .5), (r, h), (r * .9, h), (r * .8, h * .7), (0, h * .7)], *c, n=n)
    if fill: C(m, 'tea' if fill == 'leather' else fill, c[0], c[1] + h * .7, c[2], r * .84, .004, n=n)


def bowl(m, mat='porcelain', r=.08, fill=None, n=14, c=(0, 0, 0)):
    L(m, mat, [(0, 0), (r * .45, 0), (r * .5, r * .12), (r * .85, r * .4), (r, r * .75), (r * .93, r * .75), (r * .7, r * .4), (0, r * .25)], *c, n=n)
    if fill: C(m, fill, c[0], c[1] + r * .5, c[2], r * .86, r * .08, n=n)


def book(m, R, x, y, z, t, h, d, mat=None, lean=0):
    craft.book(m, (x, y, z), t, h, d, R.randrange(32), lean, cover=mat)


def shelfrow(m, R, x0, x1, y, z, hmax, d=.2, gaps=.12):
    x = x0
    while x < x1 - .03:
        if R.random() < gaps and x1 - x > .3:
            yy = y
            for _ in range(R.randint(2, 5)):
                t = R.uniform(.025, .045); lying_book(m, (x + .13, yy, z), d * .85, t, .22, R.randrange(32), 90 + R.uniform(-6, 6)); yy += t
            x += .28; continue
        t = R.uniform(.02, .055); h = hmax * R.uniform(.68, .95); dd = d * R.uniform(.75, 1)
        if x + t > x1: break
        book(m, R, x + t / 2, y, z + (d - dd) / 2 * R.choice([0, 1, -1]), t * .96, h, dd); x += t

# ---------------------------------------------------------------- command centre
@model()
def inmeet(m):
    """One of several plain tables pushed together: 1.5 x 1.75, long side along z."""
    slab(m, 'wood2', (0, .75, 0), 1.5, 1.74, .04, r=.03, edge=.008, wear=.6)
    slab(m, 'walnut', (0, .727, 0), 1.49, 1.73, .012, r=.03, edge=.003)
    for s in (-1, 1):
        B(m, 'wood', s * .68, .64, 0, .03, .09, 1.6); B(m, 'wood', 0, .64, s * .8, 1.36, .09, .03)
        for t in (-1, 1): leg(m, 'wood', s * .68, t * .8, .73, .03, .7)


@model()
def intower(m):
    """Beige tower PC of the early 2000s."""
    B(m, 'beige', 0, 0, 0, .2, .44, .45, .01); B(m, 'bone', 0, .01, .226, .19, .42, .012, .004)
    for i in range(3): B(m, 'bone2', 0, .36 - i * .05, .233, .15, .04, .006, 0); B(m, 'grey', .05, .365 - i * .05, .237, .02, .008, .004, 0)
    m.cyl('grey', (0, .16, .23), (0, .16, .24), .018, n=10); B(m, 'lgreen', .05, .16, .234, .01, .01, .005, 0)
    for i in range(5): B(m, 'grey', 0, .04 + i * .016, .233, .12, .006, .004, 0)


@model()
def inserver(m):
    """Servers stacked on the floor with routers thrown on top."""
    R = random.Random(3); y = 0
    for i in range(5):
        h = R.choice([.09, .09, .13])
        with at(m, R.uniform(-.02, .02), y, R.uniform(-.03, .03), ry=R.uniform(-5, 5)):
            B(m, 'dark', 0, 0, 0, .46, h, .62, .005); v = (i % 4) / 4
            m.decal('rackface', (0, h / 2, .31), .45, h - .008, sub=(0, v, 1, v + .22))
            for s in (-1, 1): B(m, 'steel', s * .24, .005, .3, .02, h - .01, .02, 0); pull(m, (s * .24, h / 2, .31), h * .6, 'steel', vert=True, out=.02, r=.005)
        y += h
    for i in range(2):
        with at(m, .02 * i, y + i * .045, .12 - i * .1, ry=12 - i * 25):
            B(m, ['slate', 'sheet'][i], 0, 0, 0, .4, .045, .28, .005); B(m, 'trim', 0, .012, .141, .36, .02, .004, 0)
            for j in range(12): B(m, 'lgreen' if R.random() < .7 else 'amber', -.16 + j * .028, .018, .144, .012, .008, .004, 0)
            for j in range(5):
                x = -.14 + j * .06; m.limb(R.choice(['book2', 'mustard', 'grey', 'cable']), [(x, .02, .14), (x + .02, 0, .24), (x + .05, -y * .5, .36), (x + .1, -y + .01 - i * .045, .5)], .006, n=5, sub=3)


@model()
def inprojscreen(m):
    """Pull-up projection screen on a tripod. The picture goes at z=.03, centred y=1.75, 1.9 x 1.2."""
    for i in range(3):
        a = i * TAU / 3 + .5; m.cyl('dark', (0, .7, -.05), (math.sin(a) * .55, 0, -.05 + math.cos(a) * .55), .012, n=6)
    C(m, 'steel', 0, .5, -.05, .015, 2.0, n=8)
    m.cyl('dark', (-1.02, 1.1, 0), (1.02, 1.1, 0), .04, n=10)
    B(m, 'trim', 0, 1.12, .015, 2.0, 1.3, .01, 0); B(m, 'white', 0, 1.15, .02, 1.9, 1.2, .004, 0)
    m.cyl('steel', (-1.0, 2.43, .015), (1.0, 2.43, .015), .012, n=6); m.cyl('steel', (0, 2.43, .015), (0, 2.5, -.05), .008, n=5)


@model()
def inprojcart(m):
    B(m, 'dark', 0, .95, 0, .6, .03, .5); B(m, 'dark', 0, .3, 0, .56, .02, .46)
    legs(m, 'steel', .27, .22, .95, .014)
    for sx in (-1, 1):
        for sz in (-1, 1): m.ball('rubber', (sx * .27, .03, sz * .22), .035, 8)
    B(m, 'beige', 0, .98, 0, .32, .11, .26, .02); m.cyl('trim', (.08, 1.035, .12), (.08, 1.035, .17), .04, n=12); m.cyl('cool', (.08, 1.035, .17), (.08, 1.035, .172), .03, n=12)
    B(m, 'trim', -.08, 1.0, .131, .1, .06, .004, 0); B(m, 'trim', 0, .32, 0, .4, .2, .3, .01)


@model()
def inwhiteboard(m):
    """Mobile whiteboard; the face is at z=.016, centred y=1.4, 1.7 x .85."""
    B(m, 'alloy2', 0, .95, 0, 1.78, .93, .03, .005); B(m, 'white', 0, .975, .012, 1.7, .85, .006, 0); B(m, 'alloy2', 0, .95, .04, 1.2, .015, .06, 0)
    for i, c in enumerate(['red', 'blue', 'trim']): m.cyl(c, (-.3 + i * .16, .975, .045), (-.18 + i * .16, .975, .045), .01, n=6)
    for s in (-1, 1):
        C(m, 'steel', s * .93, .06, 0, .018, 1.5, n=8); B(m, 'dark', s * .93, .05, 0, .05, .04, .6)
        m.cyl('dark', (s * .88, 1.4, 0), (s * .93, 1.4, 0), .02, n=8)
        for z in (-.27, .27): m.ball('rubber', (s * .93, .03, z), .03, 8)


@model()
def inprinter(m):
    B(m, 'grey', 0, 0, 0, .6, .6, .55, .01); B(m, 'beige', 0, .6, 0, .62, .4, .58, .02); B(m, 'bone', 0, 1.0, -.02, .6, .06, .52, .015)
    for i in range(3): B(m, 'bone2', 0, .08 + i * .17, .276, .54, .15, .01, 0); B(m, 'trim', 0, .18 + i * .17, .283, .16, .02, .01, 0)
    B(m, 'trim', 0, .78, .29, .4, .1, .01, 0); B(m, 'beige', .42, .8, 0, .24, .02, .3, .004, rot=(0, 0, 12)); B(m, 'paper', .42, .825, 0, .2, .03, .26, 0, rot=(0, 0, 12))
    B(m, 'screen', .15, 1.0, .27, .14, .01, .06, 0)


@model()
def incooler(m):
    B(m, 'white', 0, 0, 0, .32, .98, .32, .02); B(m, 'grey', 0, .62, .161, .2, .2, .01, 0); B(m, 'alloy2', 0, .6, .19, .22, .02, .08, .004)
    B(m, 'red', -.05, .76, .18, .03, .05, .04, .005); B(m, 'blue', .05, .76, .18, .03, .05, .04, .005)
    L(m, 'crystal', [(0, 0), (.04, 0), (.13, .1), (.14, .16), (.14, .4), (.12, .44), (0, .44)], 0, .98, 0, n=16)
    for y in (1.2, 1.3): m.ring('crystal', (0, y, 0), .14, .008, n=16, k=4)
    C(m, 'white', .19, .7, 0, .04, .25, n=10)


@model()
def inflightcase(m):
    def case(w, h, d):
        B(m, 'trim', 0, 0, 0, w, h, d, .01)
        for sx in (-1, 1):
            for sz in (-1, 1): B(m, 'alloy2', sx * w / 2, 0, sz * d / 2, .025, h, .025, 0); [B(m, 'steel', sx * w / 2, yy, sz * d / 2, .06, .06, .06, .015) for yy in (0, h - .06)]
        for y in (0, h * .7, h - .02):
            B(m, 'alloy2', 0, y, 0, w + .012, .02, d + .012, 0)
        for s in (-1, 1): B(m, 'steel', s * w * .28, h * .7 - .04, d / 2 + .008, .06, .1, .012, .003)
        B(m, 'dark', 0, h * .4, d / 2 + .006, .16, .08, .012, .003)
    case(.8, .5, .55); s = mark(m); case(.6, .36, .45); moved(m, s, .05, .5, 0, ry=9)


@model()
def inreel(m):
    for s in (-1, 1): m.cyl('orange', (s * .12, .22, 0), (s * .14, .22, 0), .2, n=18)
    m.cyl('rubber', (-.12, .22, 0), (.12, .22, 0), .15, n=16)
    for i in range(6): m.ring('rubber', (-.1 + i * .04, .22, 0), .15, .02, 'x', n=16, k=4)
    for s in (-1, 1): m.tube('steel', [(s * .17, .01, -.18), (s * .17, .22, 0), (s * .17, .01, .18)], .012, n=6); m.cyl('steel', (s * .17, .01, -.2), (s * .17, .01, .2), .012, n=6)
    m.tube('steel', [(-.17, .22, 0), (-.17, .5, 0), (.17, .5, 0), (.17, .22, 0)], .012, n=6)


@model(ao=.4)
def inashtray(m):
    revolve(m, 'clearglass', [(0, 0), (.065, 0), (.08, .012), (.08, .03), (.062, .035), (.05, .012), (0, .012)], n=24, wob=lambda a, t: 1 - .06 * (np.cos(a * 4) > .93) * (t > .3), recalc=True)
    C(m, 'ash', 0, .012, 0, .05, .006, n=16)
    for i in range(6):
        a = i * 1.3; p = np.array([math.cos(a) * .015, .024, math.sin(a) * .015]); q = np.array([math.cos(a + .4) * .05, .03 + i * .002, math.sin(a + .4) * .05])
        m.cyl('oldpaper', p, (p + q) / 2, .0045, n=6); m.cyl('mustard', (p + q) / 2, q, .0045, n=6)
    m.cyl('tape', (.05, .036, 0), (.13, .05, .02), .011, n=10); m.cyl('ash', (.05, .036, 0), (.04, .034, -.002), .011, .009, n=10)


@model(ao=.4)
def inteajar(m):
    """Lidded tea mug of a Chinese meeting room."""
    revolve(m, 'porcelain', [(0, 0), (.034, 0), (.036, .005), (.042, .12), (.038, .12), (0, .11)], n=20, recalc=True)
    for i in range(3): revolve(m, 'decal', [(.0378, .025), (.0412, .1)], n=7, arc=TAU / 3, a0=i * TAU / 3, tile='qinghua', smooth=70)
    revolve(m, 'porcelain', [(0, .118), (.045, .118), (.046, .122), (.03, .135), (.01, .14), (.008, .145), (.013, .152), (0, .157)], n=20, recalc=True, smooth=60)
    handle(m, 'porcelain', .04, .1, .035, .03, .007)


@model(ao=.4)
def inenamel(m):
    """White enamel mug with a red rim."""
    revolve(m, 'enamelw', [(0, 0), (.04, 0), (.043, .004), (.045, .1), (.041, .1), (.04, .08), (0, .08)], n=20, recalc=True)
    m.ring('signal', (0, .1, 0), .044, .004, n=20, k=4); C(m, 'tea', 0, .08, 0, .04, .003, n=16)
    revolve(m, 'decal', [(.0448, .025), (.0458, .08)], n=8, arc=1.3, a0=-.65, tile='peony', smooth=70)
    handle(m, 'enamelw', .044, .085, .025, .032, .007)


@model(ao=.4)
def infiles(m):
    R = random.Random(5); y = 0
    for i in range(7):
        t = R.uniform(.02, .05); c = R.choice(['kraft', 'manila', 'kraft', 'book2', 'book1', 'oldpaper'])
        with at(m, R.uniform(-.015, .015), y, R.uniform(-.015, .015), ry=R.uniform(-10, 10)):
            for yy in (0, t - .003): B(m, c, 0, yy, 0, .25, .003, .33, 0)
            B(m, c, -.124, 0, 0, .004, t, .33, 0); m.paint(B(m, 'oldpaper', 0, .003, 0, .24, t - .006, .31, 0), 'pages', '+x')
        y += t
    m.decal('folder', (0, y, 0), .24, .32, '+y', lift=.001)
    m.decal('doc', (.01, y + .002, .01), .21, .29, '+y', rot=(0, 20, 0), lift=.001, grid=3, bulge=.004); m.cyl('trim', (-.05, y + .012, .05), (.08, y + .012, -.02), .005, n=6)


@model(ao=.4)
def inbinders(m):
    for i in range(6):
        c = ['book2', 'book2', 'book5', 'book1', 'book3', 'slate'][i]
        with at(m, -.17 + i * .068, 0, 0, rz=-14 if i == 5 else 0):
            B(m, c, 0, 0, 0, .065, .31, .27, .004); m.decal('label', (0, .19, .135), .045, .14, lift=.001, rot=(0, 0, 0)); m.cyl('trim', (0, .06, .135), (0, .06, .139), .014, n=10); m.ring('steel', (0, .06, .138), .015, .002, 'z', n=10, k=3)


@model(ao=.4)
def innoodles(m):
    """Instant noodle cups and an opened takeaway box."""
    for x, z, a in ((0, 0, 0), (.13, .06, 1.5)):
        revolve(m, 'oldpaper', [(0, 0), (.035, 0), (.05, .108), (.053, .11), (.048, .11), (.045, .09), (0, .09)], (x, 0, z), 20, recalc=True)
        revolve(m, 'signal', [(.0405, .035), (.0485, .095)], (x, 0, z), 20, smooth=70); revolve(m, 'mustard', [(.0445, .06), (.0462, .072)], (x, 0, z), 20, smooth=70)
        C(m, 'broth', x, .09, z, .045, .004, n=16)
        with at(m, x, .11, z, ry=math.degrees(a)): cloth(m, 'alu', lambda u, v: np.stack([(u - .5) * .09 * np.sqrt(np.clip(1 - (v - .3) ** 2 * 2, .1, 1)), v ** 2 * .06, -v * .07], -1), 6, 5)
        for o in (0, .012): m.cyl('bamboo', (x + o, .09, z), (x + .05 + o * 1.5, .2, z + .02), .003, .0045, n=5)
    with at(m, -.2, 0, .02, ry=15):
        m.box('oldpaper', (0, .025, 0), (.17, .05, .12), .006, seg=1, taper=(1.2, 1.2)); B(m, 'rice', -.04, .05, 0, .09, .008, .11, .004); B(m, 'meat', .05, .05, 0, .08, .008, .11, .004)
        for i in range(6): m.ball('veg' if i % 2 else 'meat', (.02 + (i % 3) * .03, .06, -.03 + (i // 3) * .05), (.014, .007, .012), 6)
        m.box('oldpaper', (0, .075, -.005), (.19, .03, .13), .008, seg=1, taper=(.9, .9), rot=(-8, 0, 0))


@model(ao=.4)
def innameplate(m):
    m.extrude('white', [(-.04, 0), (.04, 0), (0, .09)], .22, plane='zy', bevel=0); B(m, 'red', 0, .0, 0, .225, .012, .085, 0)


@model(ao=.4)
def inmic(m):
    B(m, 'trim', 0, 0, 0, .12, .03, .16, .01); B(m, 'lred', 0, .03, .04, .02, .005, .02, 0)
    m.limb('dark', [(0, .03, -.04), (0, .2, -.04), (0, .32, .04), (0, .35, .14)], .006, n=6); m.cyl('rubber', (0, .35, .13), (0, .355, .19), .013, n=8)


@model(ao=.4)
def inkeyboard(m):
    B(m, 'dark', 0, 0, 0, .45, .022, .16, .006); m.decal('keyboard', (0, .022, 0), .44, .15, '+y', lift=.001)
    B(m, 'book2', .36, 0, 0, .2, .004, .18, 0); m.ball('dark', (.36, .015, 0), (.03, .018, .05), 12)


@model(ao=.3)
def incctv(m):
    """Wall camera; the wall is at z=0."""
    B(m, 'white', 0, -.06, .01, .1, .12, .02); m.cyl('white', (0, 0, 0), (0, 0, .14), .015, n=6)
    s = mark(m); B(m, 'white', 0, -.05, 0, .1, .1, .26, .015); B(m, 'white', 0, .05, .02, .12, .01, .3, 0); m.cyl('glass', (0, 0, .13), (0, 0, .14), .035, n=12); B(m, 'lred', .03, .025, .132, .01, .01, .005, 0)
    moved(m, s, 0, .04, .16, rx=22)


@model()
def inaircon(m):
    """Floor-standing cabinet air conditioner."""
    B(m, 'white', 0, 0, 0, .52, 1.8, .32, .03); B(m, 'trim', 0, 1.25, .161, .4, .4, .005, 0)
    for i in range(8): B(m, 'white', 0, 1.27 + i * .048, .168, .4, .015, .02, 0, rot=(20, 0, 0))
    B(m, 'grey', 0, 1.05, .162, .2, .08, .006, 0); B(m, 'dimg', 0, 1.07, .166, .1, .04, .004, 0)
    for i in range(10): B(m, 'beige', 0, .15 + i * .05, .162, .4, .02, .006, 0)


@model(ao=.3)
def insplit(m):
    """Wall-mounted air conditioner; back at z=0."""
    B(m, 'white', 0, 0, .11, .9, .28, .22, .04); B(m, 'trim', 0, .03, .221, .78, .05, .005, 0); B(m, 'beige', 0, .2, .221, .8, .006, .004, 0); B(m, 'lgreen', .35, .12, .222, .02, .01, .004, 0)


# ---------------------------------------------------------------- Ding Yi's flat
def carton(m, R, w, h, d, open_=False, mat='card'):
    if open_:
        t = .008; B(m, mat, 0, 0, 0, w, t, d, 0)
        for s in (-1, 1):
            B(m, mat, s * w / 2, 0, 0, t, h, d, 0); B(m, mat, 0, 0, s * d / 2, w, h, t, 0)
            a = R.uniform(20, 60); fl = d * .45
            k = mark(m); B(m, mat, 0, 0, fl / 2, w, t, fl, 0); moved(m, k, 0, h, s * d / 2, rx=a if s > 0 else a, ry=0 if s > 0 else 180)
            k = mark(m); B(m, mat, 0, 0, fl / 2, d, t, fl, 0); moved(m, k, s * w / 2, h, 0, rx=R.uniform(-30, 50), ry=90 * s)
        for i in range(6): book(m, R, -w / 2 + .06 + i * (w - .1) / 6, .01, 0, .05, h * R.uniform(.8, 1.05), d * .7, lean=R.uniform(-5, 5))
        m.decal('carton', (0, h / 2, d / 2 + t / 2), w - .02, h - .02)
    else:
        B(m, mat, 0, 0, 0, w, h, d, .006); B(m, 'manila', 0, h, 0, w + .004, .003, .06, 0)
        for s in (-1, 1): B(m, 'manila', s * w / 2, h - .1, 0, .004, .1, .06, 0)
        for f, sg in (('+z', 1), ('-z', -1)): m.decal('carton', (0, h / 2, sg * d / 2), w - .02, h - .02)


@model()
def inmoving(m):
    R = random.Random(11)
    carton(m, R, .6, .42, .45)
    s = mark(m); carton(m, R, .5, .36, .4, mat='kraft'); moved(m, s, .02, .42, 0, ry=8)
    s = mark(m); carton(m, R, .4, .28, .32); moved(m, s, -.02, .78, .02, ry=-12)
    s = mark(m); carton(m, R, .55, .4, .42, mat='kraft'); moved(m, s, .64, 0, .05, ry=-6)
    s = mark(m); carton(m, R, .5, .34, .4, True); moved(m, s, .62, .4, .05, ry=5)


@model()
def incarton(m):
    R = random.Random(12); carton(m, R, .55, .38, .42, True)


@model()
def intv(m):
    """Flat television still standing on its box."""
    B(m, 'kraft', 0, 0, 0, 1.2, .5, .5, .01); m.decal('stencil', (-.2, .28, .25), .5, .16, mat='kraft'); m.decal('label', (.4, .12, .25), .16, .14)
    B(m, 'gloss', 0, .5, 0, .4, .02, .25, .008); B(m, 'dark', 0, .52, -.03, .1, .1, .05)
    B(m, 'gloss', 0, .6, 0, 1.1, .68, .08, .012); m.decal('screen0', (0, .94, .04), 1.0, .58)
    B(m, 'dark', .45, .5, .15, .05, .02, .16, .005)


@model(ao=.4)
def inbrandy(m):
    revolve(m, 'amberglass', [(0, 0), (.05, 0), (.058, .01), (.06, .03), (.06, .12), (.05, .155), (.04, .17), (.02, .195), (.016, .21), (.015, .27), (0, .27)], n=20, recalc=True, smooth=60)
    revolve(m, 'decal', [(.0612, .045), (.0612, .115)], n=10, arc=1.8, a0=-.9, tile='bottlelabel', smooth=70); C(m, 'gold', 0, .24, 0, .018, .04, n=12)
    for x, z in ((.14, .06), (.05, .15)):
        revolve(m, 'clearglass', [(0, 0), (.03, 0), (.03, .004), (.005, .012), (.005, .05), (.025, .065), (.04, .085), (.042, .11), (.03, .14), (.027, .14), (.036, .1), (0, .07)], (x, 0, z), 18, recalc=True, smooth=70)
        C(m, 'broth', x, .09, z, .036, .012, .037, n=16)


@model(ao=.4)
def inempties(m):
    R = random.Random(4)
    kinds = [('green', 'paper', 'gold'), ('green', 'red', 'steel'), ('varnish', 'bone', 'gold'), ('crystal', 'red', 'red'), ('tileg', 'manila', 'trim')]
    for i, (x, z) in enumerate([(0, 0), (.1, .05), (-.08, .09), (.03, .14), (.2, -.04), (-.15, -.03)]):
        s = mark(m); bottle(m, *kinds[i % 5], h=R.uniform(.24, .31)); moved(m, s, x, 0, z, ry=R.uniform(0, 360))
    for i, (x, z, a) in enumerate([(.3, .2, 40), (-.25, .22, -70), (.05, .32, 100)]):
        s = mark(m); bottle(m, *kinds[(i + 1) % 5]); moved(m, s, x, .036, z, rx=90, ry=a)


@model()
def inbeercrate(m):
    w, h, d = .5, .28, .34
    B(m, 'green', 0, 0, 0, w, .02, d, 0)
    for s in (-1, 1):
        for y in (.02, .18): B(m, 'green', 0, y, s * d / 2, w, .09, .015, 0); B(m, 'green', s * w / 2, y, 0, .015, .09, d, 0)
        for i in range(7): B(m, 'green', -w / 2 + i * w / 6, 0, s * d / 2, .02, h, .018, 0)
        for i in range(5): B(m, 'green', s * w / 2, 0, -d / 2 + i * d / 4, .018, h, .02, 0)
    for i in range(6):
        for j in range(4):
            if (i * 7 + j * 3) % 5 == 0: continue
            L(m, 'tileg', [(.03, .05), (.03, .2), (.013, .26), (.013, .32), (0, .32)], -.2 + i * .08, 0, -.12 + j * .08, n=7)


@model()
def inladder(m):
    for s in (-1, 1):
        m.cyl('alloy2', (s * .25, 0, .35), (s * .2, 1.6, 0), .018, n=6); m.cyl('alloy2', (s * .25, 0, -.35), (s * .2, 1.6, 0), .018, n=6)
    for i in range(1, 6): y = i * .27; B(m, 'alloy', 0, y, .35 * (1 - y / 1.6), .48 - i * .015, .025, .09, .004)
    B(m, 'orange', 0, 1.58, 0, .46, .05, .16, .01); m.cyl('steel', (-.23, .7, .2), (-.23, .7, -.2), .006, n=4); m.cyl('steel', (.23, .7, .2), (.23, .7, -.2), .006, n=4)


@model()
def inpaint(m):
    for x, z, y in ((0, 0, 0), (.34, .08, 0), (.02, .02, .36)):
        C(m, 'white', x, y, z, .15, .34, .16, n=16); C(m, 'blue', x, y + .1, z, .156, .14, .159, n=16, cap=False); C(m, 'alloy2', x, y + .34, z, .165, .02, n=16)
    B(m, 'grey', -.1, 0, .38, .4, .05, .3, .01); B(m, 'white', -.1, .05, .38, .34, .004, .24, 0)
    m.cyl('linen', (-.22, .09, .4), (.02, .09, .4), .035, n=10); m.tube('steel', [(.02, .09, .4), (.05, .09, .4), (-.1, .12, .5), (-.1, .14, .6)], .005, n=4); m.cyl('red', (-.1, .14, .6), (-.1, .16, .74), .015, n=8)


@model()
def inmattress(m):
    cushion(m, 'linen', (0, .1, 0), (1.4, .2, 2.0), r=.05, puff=.01, crease=.006, res=.12, pipe='navy')
    drape(m, 'upholstery', (.05, .2, .3), 1.3, 1.2, (.1, .1, .12, 0), rumple=.07, th=.04, rot=(0, 6, 0), res=.07)
    cushion(m, 'linen', (-.3, .26, -.7), (.6, .12, .4), r=.05, pinch=.8, puff=.03, rot=(0, 10, 0), under=1)


@model()
def insuitcase(m):
    B(m, 'navy', 0, .05, 0, .45, .65, .26, .04)
    for i in range(4): B(m, 'navy', -.15 + i * .1, .1, .13, .03, .55, .02, .008)
    for s in (-1, 1): C(m, 'steel', s * .1, .7, -.08, .01, .3, n=6); m.ball('rubber', (s * .18, .03, -.08), .03, 8)
    B(m, 'trim', 0, .99, -.08, .24, .03, .04, .01)


@model(ao=.3)
def incuerack(m):
    B(m, 'walnut', 0, 0, 0, .5, .06, .12); B(m, 'walnut', 0, 1.2, -.02, .5, .05, .1); B(m, 'walnut', 0, 0, -.05, .5, 1.25, .02, 0)
    for i in range(4): C(m, 'log', -.18 + i * .12, .06, .01, .015, 1.45, .007, n=8); C(m, 'ebony', -.18 + i * .12, .06, .01, .016, .5, .014, n=8)


# ---------------------------------------------------------------- Ye Wenjie's home
def woodseat(m, n, seed):
    """Wooden-framed seating of an 1980s Chinese flat, with cloth covers and crocheted doilies."""
    w = n * .6 + .06; e = w / 2 + .03; U = 'upholstery'
    slab(m, 'walnut', (0, .26, 0), w, .72, .08, r=.015, edge=.01)
    for s in (-1, 1):
        for t in (-1, 1): turned(m, 'walnut', (s * (w / 2 - .05), 0, t * .31), .23, .03, 'taper', 10)
    B(m, 'walnut', 0, .3, -.36, w, .55, .04, .01, rot=(-8, 0, 0)); slab(m, 'walnut', (0, .86, -.4), w + .04, .07, .04, r=.02)
    for i in range(n):
        x = (i - (n - 1) / 2) * .6
        cushion(m, U, (x, .37, .04), (.595, .14, .62), r=.05, puff=.02, sag=.015, crease=.008, seed=seed + i, res=.07, pipe='piping')
        cushion(m, U, (x, .68, -.25), (.595, .14, .5), r=.06, puff=.03, sag=.01, crease=.01, seed=seed + 10 + i, res=.07, rot=(80, 0, 0), pipe='piping', under=.6)
        with at(m, x, .68, -.25, rx=-10):
            cloth(m, 'linen', lambda u, v: np.stack([(u - .5) * (.3 - .04 * (v < .1) * np.cos(u * 30)), np.where(v < .6, .06 + v / .6 * .19 + .012 * np.cos(u * 30) * (v < .05), .25 + .035 * np.sin((v - .6) / .4 * 3)), np.where(v < .6, .108 - .03 * (v / .6) ** 3 + .003 * np.sin(u * 20), .078 - (v - .6) / .4 * .16)], -1), 16, 14)
    for s in (-1, 1):
        slab(m, 'walnut', (s * e, .62, .01), 0.08, .78, .04, r=.035, edge=.012, wear=.8)
        for z in (-.31, .3): turned(m, 'walnut', (s * e, .24, z), .37, .026, 'baluster', 10)
        for z in (-.15, 0, .15): turned(m, 'walnut', (s * e, .3, z), .3, .014, 'spool', 8)
        B(m, 'walnut', s * e, .28, 0, .04, .04, .64)
        drape(m, 'canvas', (s * e, .64, .08), .08, .26, (.04, .04, 0, 0), fold=.004, rumple=.002, th=.004, res=.03, r=.015)


@model()
def insofa(m): woodseat(m, 3, 1)


@model()
def inarmchair(m): woodseat(m, 1, 20)


@model()
def inteatable(m):
    """Low tea table with a glass top."""
    slab(m, 'walnut', (0, .44, 0), 1.1, .55, .04, r=.03, edge=.01); B(m, 'wood', 0, .46, 0, 1.04, .008, .5, 0); m.tint(C(m, 'linen', 0, .468, 0, .16, .002, n=24), (.9, .88, .8))
    for s in (-1, 1):
        B(m, 'walnut', 0, .36, s * .23, 1.0, .06, .02); B(m, 'walnut', s * .5, .36, 0, .02, .06, .46)
        for t in (-1, 1): leg(m, 'walnut', s * .5, t * .23, .42, .024, .6)
    B(m, 'walnut', 0, .14, 0, 1.0, .02, .46, .005)
    R = random.Random(2)
    for i in range(5): lying_book(m, (-.25 + (i > 2) * .4, .16 + (i % 3) * .025, 0), .2, .024, .27, i * 7, 90 + R.uniform(-10, 10), top='cover2' if i in (2, 4) else None)


@model()
def inbookcase(m):
    """Glazed bookcase over cupboards."""
    R = random.Random(21); w, h, d = 1.2, 2.1, .36
    B(m, 'walnut', 0, 0, -d / 2 + .01, w, h, .02, 0)
    for s in (-1, 1): B(m, 'walnut', s * (w / 2 - .015), 0, 0, .03, h, d, .005)
    B(m, 'walnut', 0, h - .04, .01, w + .04, .05, d + .03, .01); B(m, 'walnut', 0, 0, 0, w, .08, d, .005)
    B(m, 'wood', 0, .08, 0, w - .06, .62, d - .02, 0)
    for s in (-1, 1): framed(m, 'walnut', (s * .285, .39, d / 2 - .015), .55, .56, inner='wood'); knob(m, (s * .05, .5, d / 2 + .005))
    for i in range(4):
        y = .7 + i * .34; B(m, 'walnut', 0, y, 0, w - .06, .025, d - .02, 0); shelfrow(m, R, -w / 2 + .04, w / 2 - .04, y + .025, .02, .31, .22)
    for s in (-1, 1):  # glazing bars of the sliding doors
        x = s * .285
        for xx in (-.28, .28): B(m, 'walnut', x + xx, .72, d / 2 - .01 + s * .008, .025, 1.34, .015, 0)
        for y in (.72, 1.39, 2.04): B(m, 'walnut', x, y, d / 2 - .01 + s * .008, .58, .025, .015, 0)


@model()
def insideboard(m):
    """Sideboard with a mirror back and a shelf of odds and ends."""
    R = random.Random(8)
    B(m, 'wood', 0, .15, 0, 1.5, .7, .45, .01); sqlegs(m, 'walnut', .68, .17, .16, .025); B(m, 'walnut', 0, .85, 0, 1.56, .04, .5, .01)
    for i in range(4):
        x = -.555 + i * .37; framed(m, 'walnut', (x, .42, .222), .35, .45, rail=.05, inner='wood'); drawer(m, 'walnut', (x, .74, .222), .35, .15, kind='knob'); knob(m, (x + (.13 if i % 2 == 0 else -.13), .5, .242))
    B(m, 'walnut', 0, .89, -.21, 1.5, .75, .03, .005); B(m, 'chrome', 0, 1.0, -.193, .7, .5, .005, 0); B(m, 'walnut', 0, 1.62, -.13, 1.54, .04, .2, .008)
    # radio, vase, flask, framed photo, clock
    B(m, 'leather', -.5, .89, .02, .34, .2, .12, .015); m.decal('grille', (-.56, .99, .08), .18, .14, mat='canvas'); m.decal('panel1', (-.4, .99, .08), .1, .14, sub=(0, 0, .6, 1)); m.cyl('steel', (-.4, 1.09, 0), (-.25, 1.4, -.05), .004, n=4)
    L(m, 'porcelain', [(0, 0), (.06, 0), (.1, .12), (.08, .22), (.04, .28), (.05, .32), (0, .31)], .52, .89, 0, n=16); [revolve(m, 'decal', [(.1015, .1), (.1015, .13), (.09, .19)], (.52, .89, 0), 6, arc=TAU / 3, a0=i * TAU / 3, tile='qinghua', smooth=70) for i in range(3)]
    for i in range(5): a = i * 1.3; m.limb('leaf', [(.52, 1.2, 0), (.52 + math.cos(a) * .06, 1.35, math.sin(a) * .06), (.52 + math.cos(a) * .12, 1.45 + i * .02, math.sin(a) * .1)], .006, n=4, sub=2); bloom(m, ['signal', 'fish', 'ivory'][i % 3], (.52 + math.cos(a) * .12, 1.44 + i * .02, math.sin(a) * .1), .04, a)
    L(m, 'red', [(0, 0), (.065, 0), (.065, .3), (.04, .34), (.03, .36), (0, .36)], -.15, .89, -.05); C(m, 'steel', -.15, 1.24, -.05, .035, .04, n=12); revolve(m, 'decal', [(.0665, .08), (.0665, .24)], (-.15, .89, -.05), 10, arc=2.4, a0=-1.2, tile='peony', smooth=70)
    with at(m, .15, .99, .05, rx=-10, ry=-10): m.box('brass2', (0, 0, 0), (.16, .2, .02), .004, seg=1); m.decal('inkscape', (0, 0, .01), .12, .16)
    for i in range(6): book(m, R, -.6 + i * .05, 1.66, -.13, .045, .2 + (i % 3) * .02, .15)


@model()
def incrttv(m):
    B(m, 'walnut', 0, 0, 0, 1.1, .55, .5, .01)
    for s in (-1, 1): framed(m, 'wood', (s * .27, .27, .248), .51, .44, rail=.05); knob(m, (s * .06, .3, .268))
    B(m, 'grey', 0, .55, .05, .68, .54, .3, .03); m.box('dark', (0, .82, -.15), (.6, .46, .3), .03, taper=(.9, .9)); B(m, 'glass', -.03, .61, .201, .54, .42, .01, .004)
    B(m, 'trim', .29, .62, .202, .05, .3, .005, 0); drape(m, 'linen', (0, 1.09, .05), .5, .3, (0, 0, .1, 0), fold=.004, rumple=.002, th=.004, res=.05, r=.02)


@model()
def infan(m):
    """Pedestal fan."""
    L(m, 'mint', [(0, 0), (.22, 0), (.2, .04), (.05, .08), (0, .08)], n=18); C(m, 'white', 0, .08, 0, .03, .5, n=10); C(m, 'chrome', 0, .58, 0, .016, .5, n=8)
    B(m, 'white', 0, .5, .03, .08, .16, .06, .01)
    for i in range(4): B(m, ['red', 'white', 'white', 'white'][i], -.03 + i * .02, .66, .04, .015, .015, .03, 0)
    m.ball('mint', (0, 1.15, -.06), (.08, .08, .12), 12)
    for r in (.08, .14, .2): m.ring('chrome', (0, 1.15, .1), r, .004, 'z', n=24, k=3)
    m.ring('chrome', (0, 1.15, .05), .2, .005, 'z', n=24, k=3)
    for i in range(12): a = i * TAU / 12; m.cyl('chrome', (0, 1.15, .14), (math.cos(a) * .2, 1.15 + math.sin(a) * .2, .08), .003, n=3)
    for i in range(3): a = i * 120; m.box('tarp', (math.cos(math.radians(a)) * .1, 1.15 + math.sin(math.radians(a)) * .1, .08), (.14, .09, .008), .003, rot=(25, 0, a))
    m.cyl('mint', (0, 1.15, .12), (0, 1.15, .15), .04, n=12)


@model(ao=.4)
def inradiator(m):
    """Cast-iron column radiator, 1 m wide; back toward -z."""
    for i in range(14):
        x = -.455 + i * .07
        for z in (-.035, .035): m.cyl('matte', (x, .16, z), (x, .68, z), .022, n=8)
        m.cyl('matte', (x, .17, -.05), (x, .17, .05), .03, n=8); m.cyl('matte', (x, .67, -.05), (x, .67, .05), .03, n=8)
    for y in (.17, .67): m.cyl('matte', (-.5, y, 0), (.5, y, 0), .02, n=8)
    for s in (-1, 1): B(m, 'matte', s * .42, 0, 0, .04, .16, .12, .005)
    m.tube('matte', [(.5, .67, 0), (.6, .67, 0), (.6, 0, 0)], .016, n=8); m.tube('matte', [(-.5, .17, 0), (-.6, .17, 0), (-.6, 0, 0)], .016, n=8)
    C(m, 'brass', .6, .7, 0, .012, .06, n=6); C(m, 'red', .6, .76, 0, .035, .015, n=10)


@model(ao=.4)
def inpothos(m):
    R = random.Random(3); revolve(m, 'porcelain', [(0, 0), (.07, 0), (.1, .14), (.105, .16), (.09, .16), (.085, .13), (0, .13)], n=20, recalc=True); C(m, 'soil', 0, .13, 0, .088, .015, n=14)
    for i in range(3): revolve(m, 'decal', [(.0755, .02), (.0995, .13)], n=7, arc=TAU / 3, a0=i * TAU / 3, tile='qinghua', smooth=70)
    F = Foliage()
    for i in range(30):
        a = i * 2.4; r = R.uniform(.02, .15); y = .28 - r * .9 + R.uniform(-.03, .04)
        p = np.array([math.cos(a) * r, y, math.sin(a) * r]); m.cyl('leaf', (0, .14, 0), p, .003, n=3)
        F.leaf(p, a, R.uniform(-.9, .2) if r > .08 else R.uniform(-.2, .6), R.uniform(.07, .1), .7, R.uniform(.8, 1.3))
    F.build(m, 'veg')


@model()
def inficus(m):
    R = random.Random(9); revolve(m, 'terracotta', [(0, 0), (.14, 0), (.2, .32), (.22, .33), (.22, .37), (.19, .37), (.18, .33), (0, .33)], n=24, recalc=True); C(m, 'soil', 0, .33, 0, .185, .015, n=16)
    F = Foliage()
    for k in range(3):
        a = k * 2.1; top = np.array([math.cos(a) * .15, 1.2 + k * .2, math.sin(a) * .15]); base = np.array([0, .33, 0])
        m.limb('bark', [base, base + (top - base) * [.3, .5, .3], top], [.025, .018, .008], n=8, sub=3)
        for i in range(12):
            t = .35 + i * .058; b = i * 2.4 + k; o = base + (top - base) * t; r = R.uniform(.18, .3) * (1.35 - t * .6)
            d = np.array([math.cos(b), 0, math.sin(b)]); p = o + d * r + [0, R.uniform(.05, .18), 0]
            m.cyl('bark', o, p, .006, .003, n=4)
            for j in range(7):
                q = o + (p - o) * (.3 + j * .115); c = b + (j % 2 * 2 - 1) * R.uniform(.4, 1.2) * (j < 6)
                F.leaf(q, c, R.uniform(-.7, .6), R.uniform(.15, .21), .55, R.uniform(.7, 1.2))
    F.build(m, 'leaf2')


@model(ao=.4)
def inveg(m):
    """Shopping basket of vegetables."""
    L(m, 'straw', [(0, 0), (.16, 0), (.22, .2), (.21, .21), (.15, .02), (0, .02)], n=16); m.ring('husk', (0, .2, 0), .22, .012, n=16, k=4)
    m.tube('husk', [(.21 * math.cos(a), .2 + .2 * math.sin(a), 0) for a in np.linspace(0, math.pi, 9)], .01, n=5)
    m.ball('leaf2', (-.06, .2, .04), (.1, .09, .1), 10); m.ball('mint', (-.06, .23, .04), (.07, .06, .07), 8)
    for i in range(3): m.ball('red', (.08 + (i % 2) * .05, .2 + (i == 2) * .04, .08 - i * .04), .045, 8)
    m.limb('chitin2', [(.0, .18, -.1), (.12, .24, -.1), (.2, .3, -.05)], [.02, .035, .03], n=8)
    for i in range(5): m.cyl('leaf2' if i % 2 else 'mint', (-.1 + i * .015, .15, -.08), (-.25 + i * .03, .45, -.15 + i * .02), .01, .006, n=5)


@model(ao=.4)
def intoys(m):
    """Building blocks and a ball left by the neighbours' children."""
    R = random.Random(1); cols = ['red', 'yellow', 'blue', 'green', 'orange']
    for i in range(4): B(m, cols[i], 0, i * .06, 0, .06, .06, .06, .005, rot=(0, i * 15, 0))
    m.cyl('red', (0, .24, 0), (0, .31, 0), .045, 0, 4, smooth=0)
    for i in range(9):
        x, z = R.uniform(-.3, .35), R.uniform(-.2, .25)
        if abs(x) < .08 and abs(z) < .08: continue
        if i % 3: B(m, R.choice(cols), x, 0, z, R.choice([.06, .12]), .06, .06, .005, rot=(0, R.uniform(0, 90), 0))
        else: C(m, R.choice(cols), x, 0, z, .03, .08, n=10)
    m.ball('red', (.45, .1, -.1), .1, 14); m.ring('white', (.45, .1, -.1), .099, .012, n=16, k=4)
    B(m, 'paper', -.4, 0, .15, .3, .004, .21, 0, rot=(0, 20, 0))
    for i in range(5): m.cyl(cols[i], (-.5 + i * .04, .01, .3), (-.47 + i * .04, .01, .38), .007, n=5)


@model()
def inkidstool(m):
    B(m, 'matte', 0, .24, 0, .28, .03, .22, .01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl('matte', (sx * .13, 0, sz * .1), (sx * .11, .24, sz * .08), .018, n=6)


@model(ao=.4)
def infruit(m):
    plate(m, .15, 0, 0, 0, .05)
    for i in range(6):
        a = i * 1.26; c = (math.cos(a) * .07, .065, math.sin(a) * .07) if i < 5 else (0, .12, 0)
        o = revolve(m, 'orange' if i % 2 else 'signal', [(0, -.03), (.02, -.036), (.036, -.02), (.041, 0), (.036, .022), (.02, .034), (0, .028)], c, 14, (i * 20, i * 50, 0), smooth=80, recalc=True)
        m.tint(o, (.8, .75, .6) if i % 2 else (1.1, 1.3, .8))


@model(ao=.4)
def inreading(m):
    """Open book, spectacles and a newspaper."""
    for s in (-1, 1):
        B(m, 'book2', s * .08, 0, 0, .16, .006, .22, 0)
        cloth(m, 'decal', lambda u, v, s=s: np.stack([s * u * .15, .012 + .02 * np.sin(np.minimum(u * 1.6, 1) * 1.6) - .008 * u, (.5 - v) * .21], -1), 8, 2, tile='manuscript')
        B(m, 'oldpaper', s * .085, .006, 0, .13, .014, .208, 0)
    for s in (-1, 1): m.ring('bakelite', (.25 + s * .035, .006, .05), .025, .003, n=14, k=3); m.cyl('bakelite', (.25 + s * .06, .006, .05), (.25 + s * .05, .006, -.07), .003, n=4)
    with at(m, -.05, 0, .25, ry=8): B(m, 'oldpaper', 0, 0, 0, .38, .012, .27, 0); m.decal('news', (0, .012, 0), .38, .27, '+y', lift=.001)


@model()
def incoatrack(m):
    for i in range(3): a = i * TAU / 3; m.cyl('walnut', (0, .25, 0), (math.cos(a) * .25, 0, math.sin(a) * .25), .015, n=6)
    C(m, 'walnut', 0, .2, 0, .02, 1.55, n=8); m.ball('walnut', (0, 1.77, 0), .035, 8)
    for i in range(5): a = i * TAU / 5; m.cyl('walnut', (0, 1.6, 0), (math.cos(a) * .14, 1.7, math.sin(a) * .14), .01, n=5)
    o = m.loft('cloth', [[(.13 + math.cos(a) * rx, y, math.sin(a) * rz) for a in np.linspace(0, TAU, 12, endpoint=False)] for y, rx, rz in ((.85, .12, .22), (1.2, .11, .2), (1.52, .1, .21), (1.6, .08, .16), (1.68, .03, .05))])
    m.rough(o, .015, .2)
    L(m, 'straw', [(0, 0), (.17, 0), (.09, .02), (.08, .1), (0, .11)], -.12, 1.66, .05, n=14, rot=(0, 0, 50))
    m.limb('velvet', [(-.05, 1.68, -.1), (-.1, 1.4, -.16), (-.08, 1.1, -.17)], .03, n=6, flat=.4)


@model(ao=.4)
def inslippers(m):
    for i, (c, x) in enumerate((('velvet', -.2), ('navy', .15))):
        for s in (-1, 1):
            k = mark(m); m.ball('bone', (0, .012, 0), (.05, .012, .13), 10); m.ball(c, (0, .03, .05), (.05, .035, .08), 10); moved(m, k, x + s * .065, 0, i * .05, ry=s * 6 + i * 20)


@model()
def inbirchbed(m):
    """Bed of lashed poles, lined with ura sedge."""
    R = random.Random(5)
    for sx in (-1, 1):
        for sz in (-1, 1):
            pole(m, 'bark', (sx * .48, 0, sz * .98), (sx * .48, .75 if sz < 0 else .5, sz * .98), .05, R)
            for k in range(3): m.ring('rope', (sx * .48, .36 + k * .016, sz * .98), .054, .008, n=10, k=4)
        pole(m, 'bark', (sx * .48, .32, -1.02), (sx * .48, .32, 1.02), .045, R)
    for sz in (-1, 1): pole(m, 'bark', (-.52, .32, sz * .98), (.52, .32, sz * .98), .04, R)
    for i in range(7): pole(m, 'birch', (-.36 + i * .12, .32, -.98), (-.36 + i * .12 + R.uniform(-.01, .01), .7 + R.uniform(-.04, .04), -.98), .025, R, 6)
    pole(m, 'bark', (-.55, .7, -.98), (.55, .7, -.98), .035, R)
    cushion(m, 'hay2', (0, .4, 0), (.92, .12, 1.92), r=.05, puff=.02, crease=.02, res=.1)
    with fine(m):
        for i in range(110):
            s = R.choice([-1, 1]); z = R.uniform(-.95, .95); m.cyl(R.choice(['hay', 'hay2', 'stalk']), (s * .4, .43, z), (s * R.uniform(.5, .6), R.uniform(.25, .4), z + R.uniform(-.1, .1)), .006, .001, n=3)
    drape(m, 'wool', (0, .47, .35), .92, 1.1, (.14, .14, .12, 0), rumple=.05, th=.03, res=.07, tile='plaid')
    cushion(m, 'canvas', (0, .52, -.72), (.55, .11, .32), r=.05, pinch=.8, puff=.03, under=1, rot=(0, 5, 0))


@model()
def instump(m):
    revolve(m, 'bark', [(.25, 0), (.215, .06), (.2, .15), (.195, .3), (.19, .42), (.185, .445)], n=28, wob=lambda a, t: 1 + .05 * np.sin(a * 7 + t * 2) + .03 * np.sin(a * 13) + .12 * (1 - t) ** 4 * np.sin(a * 5), smooth=70)
    m.decal('endgrain', (0, .445, 0), .37, .37, '+y', n=24, lift=0)


@model()
def infirewood(m):
    R = random.Random(2)
    for j in range(4):
        for i in range(6 - j):
            x = (i - (5 - j) / 2) * .13 + R.uniform(-.01, .01); y = .065 + j * .11; l = R.uniform(.4, .5); r = R.uniform(.055, .068)
            m.cyl(R.choice(['bark', 'birch', 'bark']), (x, y, -l / 2), (x, y, l / 2), r, n=10); m.decal('endgrain', (x, y, l / 2), r * 1.9, r * 1.9, n=10, rot=(0, 0, R.uniform(0, 360)))


# ---------------------------------------------------------------- café
@model()
def incafetable(m):
    """Heavy farmhouse table, 1.1 x 4.2 along z."""
    planks(m, ['walnut', 'wood', 'timber2'], (0, .745, 0), 1.1, 4.2, .05, 6, along='z', bev=.006, seed=3)
    for s in (-1, 1):
        B(m, 'walnut', s * .45, .62, 0, .04, .1, 3.9)
        for z in (-1.9, 0, 1.9):
            B(m, 'walnut', s * .45, .58, z, .1, .14, .1, .008); B(m, 'walnut', s * .45, .1, z, .1, .16, .1, .008)
            turned(m, 'walnut', (s * .45, .26, z), .32, .055, 'baluster', 12); turned(m, 'walnut', (s * .45, 0, z), .1, .05, 'bun', 12)
    for z in (-1.9, 0, 1.9): B(m, 'walnut', 0, .15, z, .9, .06, .05); B(m, 'walnut', 0, .62, z, .9, .1, .04)
    B(m, 'walnut', 0, .15, 0, .05, .06, 3.8)


@model()
def inbentwood(m):
    """Bentwood café chair."""
    revolve(m, 'walnut', [(0, .43), (.2, .43), (.212, .44), (.212, .46), (.2, .468), (0, .468)], n=28, recalc=True); C(m, 'wicker', 0, .468, 0, .17, .003, n=24)
    m.ring('walnut', (0, .25, 0), .17, .01, n=24, k=5)
    for s in (-1, 1): sweep(m, 'walnut', spline([(s * .19, 0, .17), (s * .16, .25, .13), (s * .14, .44, .12)], 4), circle(.016, 8), scale=np.linspace(.75, 1.1, 9), smooth=80)
    half = [(.19, 0, -.22), (.15, .44, -.15), (.17, .75, -.2), (.11, .89, -.23)]
    path = spline([(-x, y, z) for x, y, z in half] + [(0, .925, -.24)] + half[::-1], 4)
    sweep(m, 'walnut', path, circle(.016, 8), scale=[.8 + .3 * math.sin(i / (len(path) - 1) * math.pi) for i in range(len(path))], smooth=80)
    sweep(m, 'walnut', [(.11 * math.cos(a), .68 + .13 * math.sin(a), -.19 - .02 * math.sin(a)) for a in np.linspace(0, TAU, 24, endpoint=False)], circle(.011, 6), closed=True, smooth=80)


@model()
def inbistro(m):
    revolve(m, 'castiron', [(0, 0), (.24, 0), (.22, .02), (.08, .04), (.04, .08), (.04, .15), (.025, .2), (.025, .68), (.1, .72), (0, .72)], n=20, recalc=True)
    m.tint(revolve(m, 'marble', [(0, .72), (.355, .72), (.36, .73), (.36, .745), (.355, .75), (0, .75)], n=32, recalc=True), .7); m.ring('brass2', (0, .735, 0), .361, .01, n=32, k=4)


@model(ao=.4)
def incoffee(m):
    plate(m, .075, 0, 0, 0, .014); cup(m, c=(0, .008, 0), fill='tea', n=18); handle(m, 'porcelain', .037, .07, .038, .022, .005)
    m.cyl('stainless', (-.06, .018, .04), (.02, .018, .062), .0025, n=5); m.ball('stainless', (.03, .019, .065), (.012, .003, .008), 8)


@model(ao=.4)
def incafeset(m):
    """Centrepiece: candle, sugar bowl, a bud vase and a plate of biscuits."""
    plate(m, .055, 0, 0, 0, .012, 'brass2'); revolve(m, 'wax', [(0, .005), (.03, .005), (.03, .085), (.026, .09), (.02, .082), (0, .08)], n=16, recalc=True); m.ball('warmlamp', (0, .1, 0), (.008, .018, .008), 8)
    revolve(m, 'celadon', [(0, 0), (.03, 0), (.045, .05), (.04, .09), (.015, .14), (.02, .18), (.015, .18), (0, .16)], (.02, 0, .3), 18, recalc=True, smooth=70)
    F = Foliage()
    for i in range(3):
        a = i * 2; tip = np.array([.02 + math.cos(a) * .07, .36 + i * .03, .3 + math.sin(a) * .07])
        m.limb('leaf', [(.02, .16, .3), (.02 + math.cos(a) * .03, .28, .3 + math.sin(a) * .03), tip], .003, n=4, sub=2)
        bloom(m, 'ivory' if i else 'book1', tip, .03, a); F.leaf((.02 + math.cos(a) * .03, .28, .3 + math.sin(a) * .03), a + 1, .3, .06, .4)
    F.build(m, 'leaf')
    bowl(m, r=.05, fill='rice', c=(-.05, 0, -.25))
    plate(m, .11, .08, 0, -.45)
    for i in range(5): a = i * 1.26; revolve(m, 'clay', [(0, 0), (.026, 0), (.029, .006), (.025, .012), (0, .014)], (.08 + math.cos(a) * .05, .008, -.45 + math.sin(a) * .05), 12, recalc=True, smooth=70)


@model()
def incafebar(m):
    """Coffee bar, 3 m long; customers stand at +z."""
    B(m, 'walnut', 0, 0, 0, 3.0, 1.0, .6, .01); B(m, 'trim', 0, 0, .29, 3.0, .1, .03, 0); B(m, 'oak', 0, 1.0, .03, 3.1, .05, .72, .012)
    for i in range(6): framed(m, 'tileg', (-1.25 + i * .5, .55, .298), .48, .8, t=.025, rail=.07, inner='walnut', raise_=.012)
    m.cyl('brass', (-1.5, .2, .4), (1.5, .2, .4), .02, n=8)
    for x in (-1.3, 0, 1.3): m.cyl('brass', (x, .2, .3), (x, .2, .4), .012, n=6)
    y = 1.05
    # espresso machine
    B(m, 'chrome', -.6, y, -.05, .75, .42, .45, .03); B(m, 'red', -.6, y + .12, .176, .7, .26, .01, .004); B(m, 'steel', -.6, y + .42, -.05, .7, .02, .4, 0)
    for x in (-.78, -.42):
        m.cyl('chrome', (x, y + .26, .17), (x, y + .26, .26), .045, n=12); m.cyl('trim', (x, y + .24, .26), (x + .03, y + .22, .42), .014, n=8)
        s = mark(m); cup(m, r=.035, h=.06); moved(m, s, x, y + .03, .24)
    B(m, 'steel', -.6, y, .24, .7, .03, .14, 0)
    for i in range(8): s = mark(m); cup(m, r=.035, h=.06, fill=None, n=8); moved(m, s, -.78 + (i % 4) * .12, y + .44, -.15 + (i // 4) * .14)
    m.decal('gauge', (-.6, y + .33, .182), .07, .07, n=16)
    # grinder
    B(m, 'dark', .0, y, -.1, .18, .3, .25, .02); L(m, 'leather', [(0, 0), (.04, 0), (.09, .18), (0, .18)], 0, y + .3, -.1, n=12); C(m, 'trim', 0, y + .48, -.1, .095, .02, n=12)
    # cake stand and jars
    L(m, 'porcelain', [(0, 0), (.08, 0), (.02, .03), (.02, .12), (.17, .13), (.17, .14), (0, .14)], .6, y, .1, n=18); C(m, 'leather', .6, y + .14, .1, .12, .08, n=16); C(m, 'bone', .6, y + .22, .1, .12, .015, n=16)
    for i in range(6): a = i * 1.05; m.ball('red', (.6 + math.cos(a) * .08, y + .245, .1 + math.sin(a) * .08), .015, 6)
    for i in range(3): C(m, ['leather', 'olive', 'rust'][i], 1.0 + i * .15, y, -.15, .06, .18, n=12); C(m, 'oak', 1.0 + i * .15, y + .18, -.15, .062, .03, n=12); C(m, 'paper', 1.0 + i * .15, y + .06, -.15, .062, .06, n=12, cap=False)
    B(m, 'brass', 1.2, y, .15, .3, .12, .3, .02); B(m, 'brass', 1.2, y + .12, .08, .26, .1, .12, .02); B(m, 'bone', 1.2, y + .12, .22, .22, .02, .1, 0); m.decal('typekeys', (1.2, y + .14, .22), .2, .09, '+y')
    for i in range(4):
        for j in range(3 - i % 2): s = mark(m); cup(m, r=.04, h=.07, fill=None, n=8); moved(m, s, -1.35 + (i % 2) * .1, y + j * .06, -.15 + (i // 2) * .12)


@model()
def inbarstool(m):
    C(m, 'walnut', 0, .72, 0, .17, .04, n=16); m.ring('iron', (0, .28, 0), .17, .01, n=16, k=4)
    for i in range(4): a = i * TAU / 4 + .78; m.cyl('iron', (math.cos(a) * .21, 0, math.sin(a) * .21), (math.cos(a) * .12, .72, math.sin(a) * .12), .013, n=6)


@model()
def ingramophone(m):
    B(m, 'walnut', 0, 0, 0, .5, .7, .4, .01); B(m, 'varnish', 0, .7, 0, .36, .16, .36, .015); C(m, 'gloss', 0, .86, 0, .14, .01, n=18); C(m, 'red', 0, .87, 0, .04, .003, n=10)
    m.limb('brass', [(.12, .86, -.14), (.14, 1.0, -.18), (.08, 1.08, -.12)], .015, n=6)
    revolve(m, 'brass', [(.015, 0), (.022, .06), (.03, .12), (.05, .18), (.08, .24), (.13, .29), (.2, .32), (.22, .33)], (.08, 1.08, -.12), 40, (60, -20, 0), wob=lambda a, t: 1 + .08 * t ** 3 * np.cos(a * 8), two=True, smooth=70)
    framed(m, 'walnut', (0, .38, .198), .4, .5, rail=.06); knob(m, (.14, .45, .22))


@model()
def inglobe(m):
    for i in range(3): a = i * TAU / 3; m.cyl('walnut', (math.cos(a) * .25, 0, math.sin(a) * .25), (math.cos(a) * .2, .8, math.sin(a) * .2), .018, n=6)
    m.ring('walnut', (0, .8, 0), .26, .025, n=24, k=5); m.ball('bone2', (0, .85, 0), .22, 20)
    R = random.Random(3)
    for i in range(7):
        a, b = i * .9, R.uniform(-.5, .8); c = R.choice(['rust', 'olive', 'clay'])
        for j in range(6):
            aa, bb = a + R.gauss(0, .18), b + R.gauss(0, .15); k = mark(m); m.ball(c, (0, 0, .212), (.06, .05, .014), 8); moved(m, k, 0, .85, 0, rx=-math.degrees(bb), ry=math.degrees(aa))
    m.ring('brass', (0, .85, 0), .235, .008, 'z', n=24, k=4)


# ---------------------------------------------------------------- canteen
@model()
def incanable(m):
    """Canteen table with four stools fixed to its frame."""
    B(m, 'bone2', 0, .73, 0, 1.3, .035, .7, .01); B(m, 'steel', 0, .72, 0, 1.31, .015, .71, 0)
    for s in (-1, 1):
        m.tube('enamel', [(s * .4, .72, 0), (s * .4, .05, 0)], .025, n=8); m.cyl('enamel', (s * .4, .2, -.6), (s * .4, .2, .6), .022, n=8); m.cyl('enamel', (s * .4, .03, -.25), (s * .4, .03, .25), .025, n=8)
        for z in (-1, 1): C(m, 'enamel', s * .4, .2, z * .6, .02, .22, n=8); C(m, 'rust' if s * z > 0 else 'wood2', s * .4, .42, z * .6, .16, .03, n=14)
    m.cyl('enamel', (-.4, .3, 0), (.4, .3, 0), .02, n=8)


@model()
def inbrokentable(m):
    """A long, battered works table."""
    R = random.Random(4)
    for i in range(5):
        l = 3.6 - R.uniform(0, .25) * (i in (0, 4)); B(m, R.choice(['wood', 'wood2', 'husk']), R.uniform(-.05, .05), .74 + R.uniform(-.005, .005), -.4 + i * .2, l, .05, .19, .006, rot=(0, R.uniform(-.6, .6), 0))
    for x in (-1.5, 0, 1.5):
        B(m, 'rust', x, .68, 0, .06, .06, .95, 0)
        for s in (-1, 1): m.cyl('rust', (x, .7, s * .3), (x + .1 * s, 0, s * .45), .025, n=6); m.cyl('rust', (x, .7, s * .3), (x - .1 * s, 0, s * .45), .02, n=6)
    m.cyl('rust', (-1.5, .3, 0), (1.5, .3, 0), .02, n=6)


@model()
def infoldchair(m):
    for s in (-1, 1):
        m.cyl('steel', (s * .21, 0, .22), (s * .21, .85, -.2), .012, n=6); m.cyl('steel', (s * .2, 0, -.22), (s * .2, .45, .18), .012, n=6)
    B(m, 'matte', 0, .44, 0, .4, .03, .38, .01); B(m, 'matte', 0, .64, -.15, .4, .2, .025, .01, rot=(-26, 0, 0))
    m.cyl('steel', (-.21, .1, .17), (.21, .1, .17), .01, n=5)


@model()
def inchairstack(m):
    for i in range(6):
        s = mark(m); infoldchair(m); moved(m, s, (i % 2) * .02, i * .09, -i * .03, ry=(i * 37) % 9 - 4)


@model()
def inworklight(m):
    """Halogen work lamp on a tripod, shining toward +z."""
    for i in range(3): a = i * TAU / 3; m.cyl('yellow', (0, .8, 0), (math.sin(a) * .5, 0, math.cos(a) * .5), .015, n=6)
    C(m, 'dark', 0, .7, 0, .02, 1.5, n=8); m.cyl('dark', (-.3, 2.2, 0), (.3, 2.2, 0), .015, n=6)
    for s in (-1, 1):
        k = mark(m); B(m, 'yellow', 0, -.12, 0, .32, .24, .14, .02); B(m, 'lamp', 0, -.09, .071, .26, .18, .005, 0)
        for i in range(4): B(m, 'dark', -.1 + i * .066, -.1, .078, .006, .2, .006, 0)
        moved(m, k, s * .2, 2.36, 0, rx=15)


@model()
def insteamer(m):
    """Trolley of big aluminium stock pots and bamboo steamers."""
    B(m, 'steel', 0, .8, 0, 1.2, .03, .6); B(m, 'steel', 0, .25, 0, 1.2, .02, .6); legs(m, 'steel', .57, .27, .82, .015)
    L(m, 'alloy2', [(0, 0), (.24, 0), (.25, .4), (.26, .41), (.2, .45), (.03, .47), (0, .5)], -.3, .83, 0, n=18)
    for i in range(4): C(m, 'bamboo', .3, .83 + i * .1, 0, .24, .095, n=18); m.ring('husk', (.3, .83 + i * .1 + .01, 0), .242, .01, n=18, k=3)
    L(m, 'straw', [(.24, 0), (.15, .06), (0, .08)], .3, 1.23, 0, n=18)
    for i in range(6): s = mark(m); bowl(m, 'alloy2', .12, n=10); moved(m, s, -.3 + (i // 3) * .3, .27 + (i % 3) * .03, 0)


@model()
def inrubble(m):
    R = random.Random(7)
    for i in range(26):
        a = R.uniform(0, TAU); r = abs(R.gauss(0, .45)); s = R.uniform(.04, .16) * (1.2 - min(r, 1) * .6)
        if i % 3 == 0: B(m, R.choice(['rust', 'clay', 'concrete']), math.cos(a) * r, 0, math.sin(a) * r, .22, .06, .11, .005, rot=(R.uniform(-15, 15), R.uniform(0, 180), R.uniform(-15, 15)))
        else: m.rock(R.choice(['concrete', 'concrete', 'stone', 'bone2']), (math.cos(a) * r, s * .4 + max(0, .15 - r * .3), math.sin(a) * r), (s * 1.3, s * .6, s), i, 1)
    for i in range(3): B(m, 'wood', R.uniform(-.3, .3), .1 + i * .03, R.uniform(-.3, .3), 1.3, .03, .12, 0, rot=(0, R.uniform(0, 180), R.uniform(-8, 8)))


@model(ao=.3)
def incefan(m):
    """Ceiling fan hanging 0.8 m below its mount at y=0.8."""
    C(m, 'enamel', 0, .1, 0, .015, .7, n=6); L(m, 'enamel', [(0, 0), (.1, .02), (.12, .08), (.05, .14), (0, .14)], n=14); C(m, 'enamel', 0, .72, 0, .04, .08, .07, n=10)
    for i in range(3):
        s = mark(m); B(m, 'enamel', .45, .05, 0, .6, .012, .13, .004, rot=(10, 0, 0)); moved(m, s, ry=i * 120)


# ---------------------------------------------------------------- interrogation
@model()
def ininterrotable(m):
    slab(m, 'slate', (0, .75, 0), 1.5, .8, .04, r=.05, edge=.012); slab(m, 'sheet2', (0, .772, 0), 1.44, .74, .004, r=.04, edge=.001)
    for s in (-1, 1):
        B(m, 'slate', s * .7, 0, 0, .05, .73, .7, .01); B(m, 'dark', s * .7, 0, 0, .1, .03, .76, .005)
        bolts(m, 'steel', [(s * .7, .03, z) for z in (-.36, .36)], .01, (0, 1, 0))
    B(m, 'slate', 0, .3, 0, 1.36, .43, .03, .005)
    for f, z in (('+z', .015), ('-z', -.015)): m.decal('vent', (0, .5, z), .5, .2, f, mat='slate')


@model()
def insteelchair(m):
    """Fixed steel chair."""
    slab(m, 'stainless', (0, .445, 0), .46, .44, .03, r=.04, edge=.01); cushion(m, 'book2', (0, .47, 0), (.4, .03, .38), r=.012, puff=.006, crease=.002, res=.08)
    for sx in (-1, 1):
        for sz in (-1, 1):
            C(m, 'stainless', sx * .21, 0, sz * .2, .02, .45 if sz > 0 else .95, n=12); C(m, 'dark', sx * .21, 0, sz * .2, .05, .015, n=12)
            bolts(m, 'steel', [(sx * .21 + .035, .015, sz * .2), (sx * .21 - .035, .015, sz * .2)], .007, (0, 1, 0))
        pipe(m, 'stainless', [(sx * .23, .66, -.2), (sx * .23, .66, .19), (sx * .23, .45, .19)], .016, 10, bend=.05)
        m.ball('stainless', (sx * .21, .95, -.2), .02, 8)
    m.box('stainless', (0, .78, -.21), (.46, .32, .025), .01); cushion(m, 'book2', (0, .78, -.19), (.38, .03, .24), r=.012, puff=.008, crease=.002, res=.08, rot=(90, 0, 0))


@model(ao=.4)
def inrecorder(m):
    B(m, 'dark', 0, 0, 0, .16, .045, .24, .008); m.decal('cassette', (0, .045, -.03), .11, .07, '+y', lift=.001)
    for i in range(5): B(m, 'red' if i == 0 else 'grey', -.06 + i * .03, .03, .125, .024, .018, .02, .002)
    m.decal('grille', (0, .045, .07), .12, .07, '+y', mat='grey', lift=.001)
    B(m, 'lred', .06, .045, -.09, .012, .005, .012, 0)


@model(ao=.4)
def indesklamp(m):
    """Interrogator's angled lamp, aimed toward +z."""
    C(m, 'dark', 0, 0, 0, .08, .025, .07, n=14); m.tube('steel', [(0, .02, 0), (0, .3, -.08), (0, .42, .08)], .01, n=6)
    L(m, 'green', [(0, 0), (.03, 0), (.05, .05), (.09, .13), (.085, .13), (0, .03)], 0, .44, .06, n=16, rot=(125, 0, 0))
    m.ball('lamp', (0, .39, .13), .035, 10)


@model()
def inmixer(m):
    """Observation desk equipment: recorder deck, mixer and headphones."""
    m.box('dark', (0, .04, 0), (.5, .08, .35), .01, taper=(1, .9))
    for i in range(10):
        x = -.2 + i * .044; B(m, 'trim', x, .08, .06, .008, .004, .14, 0); B(m, 'white', x, .082, .02 + (i * 7 % 5) * .02, .02, .015, .015, 0)
        for j in range(3): C(m, ['red', 'grey', 'blue'][j], x, .08, -.12 + j * .04, .01, .015, n=6)
    B(m, 'trim', .55, 0, 0, .44, .1, .32, .01); m.decal('panel2', (.42, .05, .16), .16, .08, sub=(0, .4, 1, 1)); B(m, 'dimg', .55, .04, .161, .06, .03, .004, 0)
    for i in range(6): B(m, 'grey', .62 + (i % 3) * .04, .03 + (i // 3) * .03, .162, .025, .015, .005, 0)
    m.tube('trim', [(-.45 + .09 * math.cos(a), .02 + .0 * a, .09 * math.sin(a)) for a in np.linspace(0, 3.6, 10)], .012, n=6)
    for a in (0, 3.6): C(m, 'rubber', -.45 + .09 * math.cos(a), 0, .09 * math.sin(a), .045, .04, n=12)


# ---------------------------------------------------------------- sixties
@model(ao=.4)
def inwashstand(m):
    for i in range(3): a = i * TAU / 3; m.cyl('wood', (math.cos(a) * .22, 0, math.sin(a) * .22), (math.cos(a) * .17, .75 if i else 1.3, math.sin(a) * .17), .015, n=6)
    m.ring('wood', (0, .72, 0), .18, .012, n=16, k=4)
    L(m, 'white', [(0, 0), (.12, 0), (.19, .1), (.21, .11), (.18, .1), (.11, .01), (0, .01)], 0, .64, 0, n=18); m.ring('red', (0, .75, 0), .205, .006, n=18, k=3); C(m, 'red', 0, .652, 0, .06, .003, n=10)
    m.cyl('wood', (.17, 1.28, -.15), (.17, 1.28, .15), .012, n=6); B(m, 'linen', .17, .95, 0, .02, .33, .24, .005); B(m, 'red', .17, 1.0, 0, .024, .02, .24, 0)


@model(ao=.4)
def inquilt(m):
    """Army quilt folded into a block."""
    for i in range(3): m.tint(cushion(m, 'wool', (0, .04 + i * .068, 0), (.5, .075, .38), r=.035, puff=.008, crease=.006, seed=i, res=.06), (.75, .9, .6))
    cushion(m, 'canvas', (0, .225, 0), (.3, .02, .2), r=.008, puff=.004, crease=.003, res=.05, rot=(0, 6, 0))


@model()
def incoals(m):
    """Honeycomb briquettes and a coal scuttle."""
    for i in range(3):
        for j in range(2):
            for k in range(3 - (i + j) % 2): C(m, 'basalt', i * .13, k * .085, j * .13, .06, .08, n=10)
    L(m, 'iron', [(0, 0), (.13, 0), (.17, .3), (.16, .3), (0, .25)], -.3, 0, .05, n=12)
    R = random.Random(1)
    for i in range(8): m.rock('basalt', (-.3 + R.uniform(-.08, .08), .28, .05 + R.uniform(-.08, .08)), (.05, .04, .05), i, 1)


@model()
def insatchel(m):
    """Canvas satchel and padded coat on a peg; wall at z=0."""
    B(m, 'wood', 0, 1.6, .015, .7, .08, .03)
    for x in (-.25, 0, .25): m.cyl('wood', (x, 1.64, 0), (x, 1.67, .08), .012, n=6)
    o = m.loft('olive', [[(-.22 + math.cos(a) * rx, y, .1 + math.sin(a) * rz) for a in np.linspace(0, TAU, 12, endpoint=False)] for y, rx, rz in ((.85, .24, .09), (1.2, .22, .1), (1.5, .2, .08), (1.66, .05, .04))])
    m.rough(o, .015, .15, 1)
    B(m, 'canvas', .22, 1.05, .06, .32, .26, .09, .02); B(m, 'olive', .22, 1.17, .108, .32, .14, .01, .004); B(m, 'red', .22, 1.21, .114, .06, .05, .004, 0)
    m.tube('canvas', [(.08, 1.3, .06), (.25, 1.66, .06), (.36, 1.3, .06)], .012, n=4)


# ---------------------------------------------------------------- diner
@model()
def indinertable(m):
    """Folding diner table under a thin plastic cloth."""
    B(m, 'oak', 0, .73, 0, 1.1, .035, .75, .008)
    drape(m, 'linen', (0, .765, 0), 1.1, .75, (.16, .16, .16, .16), fold=.012, rumple=.0015, th=.003, res=.06, r=.01, tile='plaid', seed=2)
    for s in (-1, 1):
        for t in (-1, 1): m.cyl('steel', (s * .46, 0, t * .3), (s * .46, .73, t * .3), .014, n=8); m.cyl('steel', (s * .46, .3, t * .3), (s * .46, .73, -t * .3), .008, n=6)
        m.cyl('steel', (-.46, .25, s * .3), (.46, .25, s * .3), .01, n=6)


@model()
def inplasticstool(m):
    revolve(m, 'matte', [(0, .44), (.14, .44), (.155, .43), (.16, .4), (.165, .4), (.16, .44), (.145, .452), (0, .45)], n=24, recalc=True, smooth=60)
    for i in range(4):
        a = i * TAU / 4 + .78; c, s = math.cos(a), math.sin(a)
        sweep(m, 'matte', [(c * .19, 0, s * .19), (c * .165, .2, s * .165), (c * .14, .42, s * .14)], rect(.06, .025, .008), scale=[(.7, 1), (.9, 1), (1.3, 1)], up=(c, 0, s))
    m.ring('matte', (0, .15, 0), .172, .01, n=20, k=4)


@model(ao=.4)
def incondiments(m):
    C(m, 'bamboo', 0, 0, 0, .04, .12, n=10)
    for i in range(9): a = i * 2.4; m.cyl('wood2', (math.cos(a) * .02, .05, math.sin(a) * .02), (math.cos(a) * .035, .24, math.sin(a) * .035), .004, n=4)
    s = mark(m); bottle(m, 'chitin', 'yellow', 'red', .2, .03, 8); moved(m, s, .1, 0, 0)
    s = mark(m); bottle(m, 'leather', 'red', 'yellow', .18, .03, 8); moved(m, s, .1, 0, .08)
    C(m, 'red', -.02, .03, .1, .04, .06, n=10); C(m, 'steel', -.02, .09, .1, .042, .01, n=10)
    B(m, 'tarp', -.16, 0, .03, .12, .08, .2, .01); B(m, 'white', -.16, .08, .03, .03, .03, .1, 0)


@model()
def infridge(m):
    """Glass-fronted drinks cooler."""
    B(m, 'red', 0, 0, -.05, .7, 1.9, .55, .02); B(m, 'lamp', 0, 1.65, .226, .6, .18, .005, 0); B(m, 'cool', 0, .25, .2, .58, 1.35, .01, 0)
    B(m, 'white', 0, .22, .25, .64, .03, .1, 0); B(m, 'white', 0, 1.6, .25, .64, .03, .1, 0)
    for s in (-1, 1): B(m, 'white', s * .32, .22, .25, .04, 1.4, .1, 0)
    R = random.Random(3)
    for j in range(5):
        y = .26 + j * .27; B(m, 'steel', 0, y, .25, .6, .012, .1, 0); c = R.choice(['green', 'orange', 'red', 'chitin', 'yellow', 'blue'])
        for i in range(8): L(m, c, [(.028, 0), (.028, .13), (.012, .18), (.012, .21), (0, .21)], -.25 + i * .071, y + .012, .25, n=6)
    B(m, 'steel', .27, .8, .31, .02, .4, .02, 0)


@model()
def inwok(m):
    """Tiled cooking range with woks and a stock pot."""
    B(m, 'white', 0, 0, 0, 2.0, .8, .7, .01); B(m, 'steel', 0, .8, 0, 2.04, .03, .74, .005)
    for x in (-.55, .1):
        C(m, 'iron', x, .83, 0, .2, .08, n=14); L(m, 'iron', [(0, 0), (.12, .02), (.26, .14), (.25, .14), (0, .02)], x, .88, 0, n=18); m.cyl('wood', (x + .2, 1.0, .1), (x + .4, 1.08, .25), .015, n=6)
    L(m, 'alloy2', [(0, 0), (.25, 0), (.25, .45), (.24, .45), (0, .4)], .68, .83, 0, n=18); C(m, 'clay', .68, 1.23, 0, .24, .005, n=16)
    for x in (-.55, .1, .68): B(m, 'iron', x, .2, .351, .3, .3, .01, 0)


# ---------------------------------------------------------------- odds
@model(ao=.4)
def inbriefcase(m):
    cushion(m, 'leather', (0, .16, 0), (.44, .32, .11), r=.025, puff=.005, crease=.003, res=.08)
    m.limb('leather', [(-.06, .32, 0), (-.05, .36, 0), (.05, .36, 0), (.06, .32, 0)], .01, n=6, sub=3)
    B(m, 'leather', 0, .2, .057, .42, .11, .006, .002)
    for s in (-1, 1): B(m, 'brass2', s * .13, .19, .062, .03, .04, .008, .002); B(m, 'leather', s * .13, .04, .058, .03, .16, .005, 0)


@model()
def inshoerack(m):
    for y in (.05, .25, .45): B(m, 'wood2', 0, y, 0, .8, .02, .3, .004)
    sqlegs(m, 'wood2', .39, .14, .62, .015); B(m, 'wood2', 0, .62, 0, .82, .025, .32, .005)
    R = random.Random(2)
    for y in (.07, .27, .47):
        for i in range(3):
            if R.random() < .25: continue
            c = R.choice(['trim', 'leather', 'white', 'navy', 'canvas'])
            for s in (-1, 1): m.ball(c, (-.25 + i * .25 + s * .055, y + .04, 0), (.045, .04, .13), 8); B(m, c, -.25 + i * .25 + s * .055, y + .03, -.06, .08, .07, .1, .02)


@model(ao=.3)
def inspeaker(m):
    B(m, 'walnut', 0, 0, 0, .3, .9, .3, .01); B(m, 'trim', 0, .05, .151, .26, .8, .005, 0)
    for y, r in ((.35, .1), (.6, .07), (.76, .03)): m.cyl('rubber', (0, y, .15), (0, y, .165), r, r * .6, n=14)


@model()
def ineasel(m):
    """Display board on an easel; face at z≈.02 centred y=1.35, 0.9 x 1.2."""
    for s in (-1, 1): m.cyl('dark', (s * .4, 0, .1), (s * .15, 2.0, -.05), .015, n=6)
    m.cyl('dark', (0, 0, -.6), (0, 1.9, -.05), .015, n=6); B(m, 'dark', 0, .72, .03, 1.0, .03, .08); B(m, 'white', 0, .75, 0, .92, 1.22, .02, 0)


# ================================================================ second pack
G[0] = 'rooms2'


@model()
def instove(m):
    """Cast-iron coal stove with a kettle; the flue rises to 3 m."""
    L(m, 'iron', [(0, .15), (.2, .15), (.24, .24), (.26, .35), (.262, .47), (.25, .6), (.2, .72), (.22, .74), (.22, .77), (0, .77)], n=24)
    for i in range(3): a = i * TAU / 3; m.cyl('iron', (math.cos(a) * .22, 0, math.sin(a) * .22), (math.cos(a) * .15, .2, math.sin(a) * .15), .025, n=6)
    B(m, 'dark', 0, .32, .25, .2, .18, .04, .01); B(m, 'ember', 0, .37, .272, .12, .07, .005, 0); [B(m, 'castiron', -.045 + i * .03, .365, .276, .01, .08, .006, 0) for i in range(4)]; B(m, 'dark', 0, .2, .22, .14, .06, .04, .005)
    m.ring('iron', (0, .5, 0), .262, .012, n=18, k=4)
    C(m, 'dark', 0, .77, -.13, .055, 2.4, n=10)
    for y in (1.3, 2.1): C(m, 'iron', 0, y, -.13, .062, .04, n=10)
    L(m, 'alloy2', [(0, 0), (.1, 0), (.11, .06), (.08, .13), (.04, .15), (0, .16)], .03, .77, .07, n=14)
    m.cyl('alloy2', (.12, .82, .07), (.2, .9, .07), .02, .012, n=6); m.tube('iron', [(-.05, .9, .07), (.03, .99, .07), (.11, .9, .07)], .006, n=4)


@model()
def inbreakfast(m):
    """Luzhu, fried buns, cucumber and a bottle of erguotou for two."""
    R = random.Random(2)
    for z in (-.2, .2):
        s = mark(m); bowl(m, r=.1, fill='broth', n=20); C(m, 'blue', 0, .045, 0, .093, .012, .097, n=14, cap=False)
        for i in range(7): m.ball(R.choice(['meat', 'clay', 'veg', 'meat', 'oldpaper']), (R.uniform(-.05, .05), .06, R.uniform(-.05, .05)), (.02, .01, .015), 6)
        for o in (0, .015): m.cyl('wood', (.13 + o, .006, -.11), (.14 + o, .006, .12), .004, n=4)
        L(m, 'crystal', [(0, 0), (.018, 0), (.024, .05), (.022, .05), (0, .01)], -.16, 0, .02, n=14)
        moved(m, s, 0, 0, z, ry=180 if z < 0 else 0)
    L(m, 'porcelain', [(0, 0), (.08, 0), (.14, .02), (0, .01)], -.3, 0, 0, n=16)
    for i in range(6): a = i * 1.05; m.ball('clay' if i % 2 else 'bone', (-.3 + math.cos(a) * .07, .035, math.sin(a) * .07), (.04, .028, .04), 10)
    L(m, 'porcelain', [(0, 0), (.06, 0), (.11, .02), (0, .01)], .3, 0, .08, n=16)
    for i in range(10): B(m, R.choice(['leaf2', 'mint']), .3 + R.uniform(-.05, .05), .012 + (i // 5) * .015, .08 + R.uniform(-.05, .05), .05, .018, .02, .004, rot=(0, R.uniform(0, 180), 0))
    s = mark(m); bottle(m, 'green', 'red', 'red', .24, .035, 12); moved(m, s, .32, 0, -.12)


@model()
def inrecords(m):
    """Wind-up gramophone cabinet with records."""
    R = random.Random(4); B(m, 'walnut', 0, .12, 0, .9, .7, .42, .01); sqlegs(m, 'walnut', .4, .17, .13, .02)
    B(m, 'ebony', 0, .18, .2, .8, .4, .03, 0)
    for i in range(26): craft.book(m, (-.37 + i * .0295, .2, .2), .028, .31, .04, R.randrange(32))
    B(m, 'canvas', 0, .62, .212, .8, .16, .01, 0); m.decal('panel1', (.15, .7, .217), .4, .14)
    B(m, 'varnish', 0, .82, 0, .5, .1, .38, .01); C(m, 'gloss', -.04, .92, 0, .15, .012, n=20); C(m, 'manila', -.04, .932, 0, .05, .002, n=12); m.cyl('chrome', (.18, .95, -.12), (.08, .95, .08), .008, n=6)


@model()
def inlabbench(m):
    """Island bench with reagent shelf and glassware."""
    R = random.Random(5); B(m, 'white', 0, .1, 0, 2.4, .76, .8, .01); B(m, 'dark', 0, 0, 0, 2.3, .1, .7, 0); B(m, 'trim', 0, .86, 0, 2.5, .04, .9, .008)
    for s in (-1, 1):
        for i in range(6): B(m, 'alloy', -1.0 + i * .4, .15, s * .402, .37, .66, .01, .003); B(m, 'blue', -1.0 + i * .4, .7, s * .41, .14, .02, .015, 0)
    for x in (-1.1, 0, 1.1): B(m, 'alloy2', x, .9, 0, .04, .7, .04, 0)
    for y in (1.25, 1.55): B(m, 'white', 0, y, 0, 2.3, .025, .28, .004)
    for y in (1.275, 1.575):
        x = -1.05
        while x < 1.05:
            h = R.uniform(.1, .2); c = R.choice(['varnish', 'crystal', 'white', 'crystal', 'blue']); C(m, c, x, y, R.uniform(-.05, .05), .04, h, n=8); C(m, 'red' if R.random() < .3 else 'trim', x, y + h, 0, .02, .03, n=6); x += R.uniform(.1, .22)
    for i in range(8):
        x, z = R.uniform(-1.1, 1.1), R.choice([-1, 1]) * R.uniform(.22, .36)
        if i % 3 == 0: L(m, 'crystal', [(0, 0), (.06, 0), (.02, .12), (.02, .17), (0, .17)], x, .9, z, n=10)
        elif i % 3 == 1: C(m, 'crystal', x, .9, z, .045, .12, n=10); C(m, R.choice(['mint', 'tiley']), x, .9, z, .046, .05, n=10)
        else: B(m, 'beige', x, .9, z, .3, .2, .25, .015); m.decal(R.choice(['panel0', 'panel2', 'panel3']), (x, 1.0, z + (.125 if z > 0 else -.125)), .26, .15, '+z' if z > 0 else '-z')


@model()
def introlley(m):
    for y in (.2, .55, .9): B(m, 'steel', 0, y, 0, .8, .025, .5, .005)
    legs(m, 'steel', .38, .23, .95, .012)
    for sx in (-1, 1):
        for sz in (-1, 1): m.ball('rubber', (sx * .38, .04, sz * .23), .04, 8)
    B(m, 'white', -.15, .925, 0, .35, .18, .3, .02); m.decal('scope0', (-.15, 1.015, .15), .26, .13); B(m, 'blue', .22, .925, 0, .2, .1, .3, .01); B(m, 'yellow', 0, .225, 0, .5, .25, .35, .02)
    for i in range(4): C(m, 'crystal', -.25 + i * .15, .575, 0, .05, .2, n=10)


@model()
def inevidence(m):
    """Numbered evidence tents."""
    for i, (x, z) in enumerate(((0, 0), (.5, .3), (-.3, .6))):
        s = mark(m); m.extrude('yellow', [(-.06, 0), (.06, 0), (0, .13)], .1, plane='zy', bevel=0); B(m, 'trim', 0, .04, .035, .03, .04, .03, 0); moved(m, s, x, 0, z, ry=i * 70)


@model()
def intripod(m):
    """Forensic lamp on a stand."""
    for i in range(3): a = i * TAU / 3; m.cyl('dark', (0, .6, 0), (math.sin(a) * .4, 0, math.cos(a) * .4), .012, n=6)
    C(m, 'steel', 0, .5, 0, .014, 1.2, n=8); s = mark(m); B(m, 'trim', 0, -.15, 0, .4, .3, .12, .02); B(m, 'cool', 0, -.12, .061, .34, .24, .005, 0); moved(m, s, 0, 1.8, 0, rx=25)


@model()
def inshroud(m):
    """A still form under a white sheet."""
    U, V = np.meshgrid(np.linspace(-1, 1, 33), np.linspace(-1, 1, 57))
    # round off the corners of the sheet
    k = 1 - .18 * (np.abs(U) * np.abs(V)) ** 2
    X, Z = U * .55 * k * (1 - .15 * np.abs(V) ** 3), V * 1.1 * k
    g = lambda cx, cz, sx, sz, h: h * np.exp(-(((X - cx) / sx) ** 2 + ((Z - cz) / sz) ** 2))
    H = np.maximum.reduce([g(0, -.72, .13, .15, .2), g(0, -.4, .3, .25, .21), g(0, -.05, .24, .3, .18), g(.1, .4, .14, .35, .13), g(-.1, .4, .14, .35, .13), g(0, .4, .2, .35, .1), g(.1, .8, .08, .08, .16), g(-.1, .8, .08, .08, .16), g(0, .1, .3, .8, .06)])
    P0 = np.stack([X, H, Z], -1); n = nz(P0, 4, 3); n2 = nz(P0, 11, 5)
    edge = np.clip((1 - np.maximum(np.abs(U), np.abs(V))) * 4, 0, 1)
    Y = np.maximum(H * 1.15 * edge + (n * .03 + np.abs(n2) * .02 + .01) * edge, 0) + .004
    surf(m, 'linen', np.stack([X, Y, Z], -1)[:, ::-1], tint=(.72 - np.clip(-n, 0, 1) * .15)[:, ::-1], smooth=180)


@model()
def inmainframe(m):
    """Slate-grey deskside supercomputer."""
    B(m, 'navy', 0, .05, 0, .5, 1.0, .9, .02); B(m, 'dark', 0, 0, 0, .46, .05, .86, 0)
    m.decal('rackface', (0, .47, .45), .44, .66)
    B(m, 'alloy2', 0, .85, .452, .4, .12, .006, 0)
    for i in range(6): B(m, 'lgreen' if i != 4 else 'amber', -.15 + i * .05, .9, .457, .02, .015, .004, 0)


@model()
def inaltar(m):
    """Long narrow hall table with upturned ends, carrying vases and a scholar's rock."""
    B(m, 'walnut', 0, .82, 0, 1.8, .05, .42, .01)
    for s in (-1, 1):
        m.box('walnut', (s * .93, .88, 0), (.1, .04, .42), .01, rot=(0, 0, s * 35))
        for z in (-.16, .16): B(m, 'walnut', s * .75, 0, z, .06, .82, .06, .008)
        B(m, 'walnut', s * .75, .15, 0, .04, .05, .32, .005)
    B(m, 'walnut', 0, .7, .17, 1.5, .12, .03, .005)
    for s in (-1, 1):
        L(m, 'porcelain', [(0, 0), (.07, 0), (.13, .15), (.12, .28), (.05, .38), (.06, .45), (0, .44)], s * .6, .87, 0, n=18)
        for i in range(3): revolve(m, 'decal', [(.103, .075), (.132, .15), (.122, .28), (.087, .33)], (s * .6, .87, 0), 8, arc=TAU / 3, a0=i * TAU / 3, tile='qinghua', smooth=70)
    B(m, 'ebony', 0, .87, 0, .3, .05, .16, .01); m.rock('stone', (0, 1.08, 0), (.13, .2, .07), 3, 2, .4)


@model()
def inloungeset(m):
    """Square side table for a reception room."""
    B(m, 'walnut', 0, .6, 0, .55, .04, .55, .01); sqlegs(m, 'walnut', .24, .24, .6, .022); B(m, 'walnut', 0, .2, 0, .5, .02, .5, .005); m.tint(C(m, 'linen', 0, .64, 0, .2, .003, n=24), (.9, .88, .8))


@model()
def inwardrobe(m):
    B(m, 'wood', 0, .06, 0, 1.5, 2.0, .58, .01); B(m, 'walnut', 0, 0, 0, 1.44, .06, .54, 0); B(m, 'walnut', 0, 2.06, 0, 1.56, .06, .62, .01)
    for i in range(3):
        x = -.49 + i * .49; framed(m, 'wood2', (x, 1.2, .288), .48, 1.62, rail=.07, inner='oak'); drawer(m, 'wood2', (x, .24, .288), .48, .25)
        pull(m, (x + (.2 if i != 1 else -.2), 1.15, .308), .16, vert=True)
    B(m, 'chrome', 0, .55, .306, .3, 1.3, .005, 0); B(m, 'leather', -.3, 2.12, 0, .6, .22, .4, .03); B(m, 'card', .35, 2.12, 0, .5, .25, .4, .01)


@model()
def indresser(m):
    """Chest of five drawers."""
    B(m, 'wood', 0, .1, 0, 1.0, 1.05, .48, .01); sqlegs(m, 'walnut', .45, .2, .1, .025); B(m, 'walnut', 0, 1.15, 0, 1.04, .03, .52, .008)
    for j in range(4): drawer(m, 'wood2', (0, .23 + j * .2, .238), .95, .19, kind='two')
    for s in (-1, 1): drawer(m, 'wood2', (s * .24, 1.025, .238), .47, .18)


@model()
def inbedside(m):
    B(m, 'wood', 0, .08, 0, .48, .5, .4, .01); sqlegs(m, 'walnut', .2, .16, .08, .02)
    for j in range(2): drawer(m, 'wood2', (0, .215 + j * .22, .198), .43, .2, kind='knob')
    L(m, 'jade', [(0, 0), (.07, 0), (.09, .1), (.03, .22), (.01, .28), (0, .28)], -.08, .58, -.05, n=14); revolve(m, 'lit', [(.15, 0), (.1, .2)], (-.08, .82, -.05), 24, tile='shade', two=True)
    B(m, 'trim', .13, .58, .05, .14, .07, .07, .01); B(m, 'lred', .13, .6, .086, .09, .03, .004, 0)


@model()
def incabbage(m):
    """Winter cabbages stacked in a stairwell, with a bundle of scallions."""
    R = random.Random(8)
    for j, n in enumerate((4, 3, 2)):
        for i in range(n):
            s = mark(m); m.ball('rice', (0, 0, .05), (.1, .1, .2), 12); o = m.ball('veg', (0, .01, -.1), (.115, .11, .14), 12); m.rough(o, .012, .05); m.tint(o, (1.3, 1.4, .9)); moved(m, s, (i - (n - 1) / 2) * .21, .1 + j * .17, R.uniform(-.03, .03), ry=R.uniform(-8, 8))
    for i in range(8): m.cyl('white', (.55 + (i % 4) * .03, .02 + (i // 4) * .03, .25), (.55 + (i % 4) * .03, .03 + (i // 4) * .03, -.05), .014, n=5); m.cyl('leaf2', (.55 + (i % 4) * .03, .03 + (i // 4) * .03, -.05), (.5 + i * .02, .05, -.4), .014, .004, n=5)


@model(ao=.3)
def inmeters(m):
    """Bank of electricity meters and letter boxes; wall at z=0."""
    B(m, 'enamel', 0, 0, .08, .9, .6, .16, .01)
    for i in range(3):
        for j in range(2): B(m, 'trim', -.28 + i * .28, .08 + j * .26, .161, .2, .2, .005, 0); m.decal('meter', (-.28 + i * .28, .18 + j * .26, .164), .16, .14)
        C(m, 'white', -.28 + i * .28, .6, .05, .015, 1.2, n=6)


@model(ao=.3)
def inmailboxes(m):
    B(m, 'green', 0, 0, .1, .9, .6, .2, .01)
    for i in range(4):
        for j in range(3): B(m, 'enamel', -.33 + i * .22, .03 + j * .19, .201, .2, .17, .006, 0); B(m, 'trim', -.33 + i * .22, .14 + j * .19, .205, .14, .015, .004, 0); m.decal('label', (-.33 + i * .22, .085 + j * .19, .204), .07, .05, lift=.001)
    B(m, 'paper', .11, .32, .23, .12, .01, .08, 0, rot=(20, 0, 0))


@model()
def inoldcabinet(m):
    """Wooden office cupboard of the 1960s."""
    R = random.Random(3); B(m, 'wood2', 0, .08, 0, 1.0, 1.8, .42, .01); sqlegs(m, 'wood', .45, .17, .08, .03)
    for s in (-1, 1):
        framed(m, 'oak', (s * .24, .49, .208), .46, .72, rail=.07, inner='wood2'); B(m, 'wood', s * .24, .95, .2, .45, .85, .03, 0)
        for xx in (-.21, .21): B(m, 'oak', s * .24 + xx, .95, .225, .04, .85, .02, 0)
        for y in (.95, 1.37, 1.76): B(m, 'oak', s * .24, y, .225, .45, .04, .02, 0)
        m.ball('brass', (s * .05, .9, .23), .015, 8)
    for y in (.99, 1.41):
        x = -.44
        while x < .4:
            if R.random() < .3: B(m, 'manila', x + .1, y, .215, .2, R.uniform(.1, .25), .01, 0); x += .22
            else: B(m, R.choice(['book1', 'red', 'manila', 'canvas', 'book2']), x + .02, y, .215, .04, R.uniform(.24, .32), .012, 0); x += .045


@model(ao=.4)
def inthermosset(m):
    """Two bamboo-cased flasks and mugs on a tray."""
    B(m, 'red', 0, 0, 0, .5, .015, .3, .005)
    for x in (-.14, .02):
        C(m, 'bamboo', x, .015, -.04, .065, .3, n=14)
        for y in (.08, .16, .24): m.ring('husk', (x, y, -.04), .066, .006, n=14, k=3)
        L(m, 'alloy2', [(.065, 0), (.03, .05), (.03, .07), (0, .07)], x, .315, -.04, n=12); C(m, 'husk', x, .385, -.04, .022, .03, n=8)
    for i in range(3): s = mark(m); cup(m, 'white', .035, .08, 'leather', 10); moved(m, s, .16 + (i % 2) * .02 - (i == 2) * .2, .015, .08 - (i == 1) * .14)


@model()
def inbench(m):
    B(m, 'wood2', 0, .42, 0, 1.4, .04, .28, .008)
    for s in (-1, 1):
        for z in (-1, 1): m.box('wood', (s * .55, .21, z * .1), (.04, .44, .04), .004, rot=(z * -8, 0, s * 8))
    B(m, 'wood', 0, .36, 0, 1.1, .06, .03, 0)


@model()
def inscope(m):
    """Bench oscilloscope and instruments."""
    B(m, 'beige', 0, 0, 0, .4, .22, .35, .015); m.decal('scope0', (-.07, .115, .175), .18, .13)
    for i in range(6): m.cyl('trim', (.07 + (i % 2) * .07, .06 + (i // 2) * .055, .175), (.07 + (i % 2) * .07, .06 + (i // 2) * .055, .195), .015, n=8)
    B(m, 'navy', .45, 0, 0, .42, .14, .35, .01); m.decal('panel0', (.45, .07, .175), .38, .12)
    B(m, 'grey', .45, .14, 0, .42, .1, .33, .01); B(m, 'lgreen', .35, .18, .166, .1, .02, .004, 0)


@model()
def inenlarger(m):
    """Safelight, chemical bottles and print boxes for a darkroom shelf."""
    for i, c in enumerate(['varnish', 'varnish', 'white', 'chitin']): s = mark(m); bottle(m, c, 'paper', 'red', .26, .045, 10); moved(m, s, -.3 + i * .12, 0, 0)
    B(m, 'yellow', .3, 0, 0, .3, .05, .24, .004); B(m, 'trim', .3, .05, 0, .28, .05, .22, .004, rot=(0, 8, 0)); B(m, 'red', .31, .1, 0, .26, .04, .2, .004, rot=(0, -6, 0))


@model()
def intripodcam(m):
    for i in range(3): a = i * TAU / 3; m.cyl('dark', (0, 1.2, 0), (math.sin(a) * .4, 0, math.cos(a) * .4), .012, .008, n=6)
    C(m, 'steel', 0, 1.0, 0, .014, .35, n=8); B(m, 'trim', 0, 1.35, 0, .15, .1, .06, .01); B(m, 'chrome', 0, 1.43, 0, .15, .025, .06, .005); m.cyl('trim', (0, 1.4, .03), (0, 1.4, .13), .035, n=12); m.cyl('glass', (0, 1.4, .13), (0, 1.4, .133), .028, n=12)


@model()
def inbedroll(m):
    """A thin pallet and rumpled blanket on a straw mat."""
    B(m, 'wicker', 0, 0, 0, .85, .012, 1.5, 0)
    cushion(m, 'wool', (0, .04, 0), (.75, .05, 1.4), r=.02, puff=.01, crease=.01, res=.08)
    k = mark(m); drape(m, 'canvas', (.03, .07, .2), .72, .9, (.06, .08, .05, 0), rumple=.08, th=.03, res=.06, seed=4, rot=(0, 5, 0))
    for o, _ in m.parts[m.cur][k:]: m.tint(o, (.5, .5, .52))
    cushion(m, 'canvas', (0, .11, -.55), (.45, .09, .26), r=.04, pinch=.7, puff=.02, under=1, rot=(0, -8, 0))


@model(ao=.3)
def inpillow(m):
    cushion(m, 'upholstery', (0, .19, 0), (.4, .14, .4), r=.06, puff=.03, pinch=.85, crease=.012, res=.05, under=1, rot=(70, 0, 0), tile='plaid')


@model(ao=0)
def inpad(m):
    """One padded wall panel, 0.6 m square, standing out from z=0."""
    cushion(m, 'suede', (0, .3, .03), (.6, .06, .6), r=.025, puff=.018, crease=.0015, res=.12, rot=(90, 0, 0), flat_bottom=True, wear=.2)


@model()
def inlampstand(m):
    """Bedside cabinet with a shaded reading lamp."""
    B(m, 'walnut', 0, .1, 0, .44, .45, .42, .008); slab(m, 'walnut', (0, .56, 0), .48, .46, .025, r=.015)
    for s in (-1, 1):
        for t in (-1, 1): leg(m, 'walnut', s * .19, t * .18, .1, .02)
    drawer(m, 'wood', (0, .47, .21), .4, .12, kind='knob'); framed(m, 'wood', (0, .26, .21), .4, .28, rail=.05); knob(m, (.14, .3, .23))
    revolve(m, 'porcelain', [(0, 0), (.06, 0), (.09, .08), (.08, .15), (.03, .22), (.015, .25), (0, .25)], (0, .572, 0), 18, recalc=True, smooth=70)
    for i in range(3): revolve(m, 'decal', [(.0915, .07), (.0815, .15)], (0, .572, 0), 6, arc=TAU / 3, a0=i * TAU / 3, tile='qinghua', smooth=70)
    C(m, 'brass2', 0, .82, 0, .008, .1, n=6); revolve(m, 'lit', [(.17, .84), (.11, 1.04)], n=24, tile='shade', two=True)
