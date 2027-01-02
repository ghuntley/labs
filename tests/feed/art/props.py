# Furniture and hand props. The same builders furnish the baked interiors.
# Seats face -Y and a sitter's root goes at the origin.
from reg import *


def chair(m, x=0, y=0, rz=0, c='#e8e8ec', leg=CHROME, soft=None):
    with m.at(x, y, 0, rz):
        mat = cloth(soft) if soft else gloss(c)
        m.rbox(mat, 0, 0, .42, .48, .46, .07, .03)
        m.rbox(mat, 0, .24, .5, .46, .06, .42, .03, rx=-8)
        for sx in (-1, 1):
            for sy in (-1, 1): m.rod(leg, (sx * .22, sy * .22, 0), (sx * .18, sy * .18, .43), .015, n=5)
            m.rod(leg, (sx * .18, .2, .43), (sx * .18, .27, .7), .012, n=5)


def pod_chair(m, x=0, y=0, rz=0, c='#ff6020', shell=WHITE):
    """A moulded tulip chair."""
    with m.at(x, y, 0, rz):
        m.lathe(shell, [(0, 0), (.28, 0), (.26, .03), (.06, .1), (.05, .3), (.3, .42), (.34, .48)], n=18)
        m.cyl(cloth(c), 0, 0, .44, .29, .06, n=18, b=.02)
        m.sheet(shell, lambda u, v: (math.sin((u - .5) * 3.4) * (.33 + .06 * v), math.cos((u - .5) * 3.4) * (.33 + .1 * v), .46 + v * (.5 - abs(u - .5) * .6)), 12, 4)


def sofa(m, x=0, y=0, rz=0, w=2.2, c='#6a7a8a', mat=None):
    f = mat or cloth(c)
    with m.at(x, y, 0, rz):
        m.rbox(f, 0, .02, .1, w, .9, .26, .06)
        n = max(1, round((w - .3) / .75)); cw = (w - .36) / n
        for i in range(n):
            u = (i - (n - 1) / 2) * cw
            m.rbox(f, u, -.06, .34, cw - .02, .72, .15, .06); m.rbox(f, u, .3, .42, cw - .03, .2, .5, .08, rx=-10)
        m.rbox(f, 0, .4, .3, w, .16, .5, .06)
        for s in (-1, 1):
            m.rbox(f, s * (w / 2 - .1), .02, .1, .22, .92, .55, .08)
            for t in (-1, 1): m.cyl(WOOD, s * (w / 2 - .12), t * .35, 0, .025, .12, .035, 6)
        m.solid(0, .05, w, .9)


def armchair(m, x=0, y=0, rz=0, c='#8a5a4a'): sofa(m, x, y, rz, 1.0, c)


def stool(m, x=0, y=0, c='#e04040', h=.48):
    m.lathe(CHROME, [(0, 0), (.2, 0), (.2, .02), (.03, .05), (.03, h - .06)], x, y, 0, 12); m.cyl(hide(c), x, y, h - .08, .2, .1, n=16, b=.03)


def table(m, x=0, y=0, w=1.8, d=.9, h=.76, rz=0, mat=OAK, leg=None, solid=True):
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, h - .05, w, d, .05, .015)
        for sx in (-1, 1):
            for sy in (-1, 1): m.box(leg or mat, sx * (w / 2 - .08), sy * (d / 2 - .08), 0, .06, .06, h - .05)
        if solid: m.solid(0, 0, w, d)


def round_table(m, x=0, y=0, r=.5, h=.76, mat=WHITE, leg=CHROME):
    m.cyl(mat, x, y, h - .04, r, .04, n=24, b=.012); m.lathe(leg, [(0, 0), (r * .55, 0), (r * .5, .03), (.05, .08), (.04, h - .04)], x, y, 0, 16)
    m.solid(x, y, r * 1.5, r * 1.5)


def cup(m, x, y, z, c='#e03030', s=1):
    m.cyl(gloss(c), x, y, z, .035 * s, .13 * s, .048 * s, 10); m.cyl(WHITE, x, y, z + .13 * s, .05 * s, .012, n=10); m.rod(WHITE, (x, y, z + .13 * s), (x + .02, y, z + .2 * s), .005, n=4)
def can(m, x, y, z, c='#d01818'): m.cyl(paint(c), x, y, z, .033, .12, n=10); m.cyl(SILVER, x, y, z + .12, .028, .005, n=10)
def plate(m, x, y, z, food='#c88a40'):
    m.lathe(WHITE, [(0, 0), (.08, 0), (.13, .015), (.12, .02), (0, .01)], x, y, z, 14); m.ball(plain(food), x, y, z + .03, .06, (1.2, 1, .5), 2, jit=.2, seed=int(x * 9 + y * 7))
def bowl(m, x, y, z, c='#f0f0f0', fill='#e8b040', s=1.3):
    with m.at(x, y, z, s=s):
        m.lathe(gloss(c), [(0, 0), (.045, 0), (.05, .01), (.085, .035), (.105, .075), (.098, .078), (.08, .045), (0, .02)], n=14); m.ball(plain(fill), 0, 0, .06, .09, (1, 1, .3), 2, jit=.2, seed=int(x * 5))


def bed(m, x=0, y=0, rz=0, c='#3a5a9a', w=1.5, frame=OAK, z=0):
    """Head toward +Y."""
    with m.at(x, y, z, rz):
        m.box(frame, 0, 0, .12, w + .08, 2.15, .2, .02); m.rbox(cloth('#f0f0f0'), 0, 0, .3, w, 2.05, .22, .06)
        m.box(frame, 0, 1.08, 0, w + .12, .08, 1.05, .02)
        for sx in (-1, 1): m.box(frame, sx * (w / 2 - .02), -1.02, 0, .08, .08, .14)
        duvet(m, w, c, .52)
        for i in range(2 if w > 1.2 else 1): m.rbox(cloth('#f4f4f4'), (i - .5) * w / 2 if w > 1.2 else 0, .75, .5, min(.65, w * .45 if w > 1.2 else .65), .4, .14, .06)
        m.solid(0, 0, w, 2.1)


def duvet(m, w, c, z, y0=-1.05, y1=.45, seed=1):
    def f(u, v):
        a = (u - .5) * (w + .5); over = max(0, abs(a) - w / 2 + .02)
        return (math.copysign(min(abs(a), w / 2) + over * .15, a), y0 + (y1 - y0) * v, z + .03 - over + .02 * noise.noise(V((a * 3 + seed, v * 5, 0))))
    m.sheet(cloth(c), f, 14, 10, two=True, uvr=(0, 0, 2, 2))


def float_bed(m, x=0, y=0, rz=0, c='#b8d0e0', z=.62):
    with m.at(x, y, 0, rz):
        m.rbox(WHITE, 0, 0, z - .2, 1.05, 2.2, .14, .06); m.rbox(cloth('#f4f6f8'), 0, 0, z - .1, .95, 2.05, .12, .05)
        m.rbox(cloth('#ffffff'), 0, .75, 0 + z, .6, .36, .1, .04)
        m.box(glow('#60c8ff'), 0, 0, z - .22, .7, 1.7, .02); m.cyl(WHITE, 0, 0, 0, .4, .05, .35, 20)
        m.rbox(WHITE, 0, 1.1, z - .2, 1.05, .1, .6, .04)
        m.solid(0, 0, 1.05, 2.2)


def monitor(m, x, y, z=1.5, rz=0, c='#40ff90', stand=True):
    with m.at(x, y, 0, rz):
        if stand: m.cyl(STEEL, 0, .05, 0, .02, z, n=6); m.cyl(STEEL, 0, .05, 0, .22, .03, n=10)
        m.box(WHITE, 0, .03, z - .03, .56, .08, .42, .02); m.quad(M('monitor', c), 0, -.015, z, .5, .36)


def screen(m, x, y, z, w, h, rz=0, c='#4080ff', frame=EBONY):
    with m.at(x, y, z, rz):
        m.box(frame, 0, .04, -.05, w + .1, .08, h + .1, .01); m.quad(M('screen', c), 0, -.005, 0, w, h)


def picture(m, name, x, y, z, h=1.0, rz=0, frame=GOLD, rx=0):
    w = h * ASPECT[name]
    with m.at(x, y, z, rz, rx):
        if frame:
            t = .07 * max(.7, h)
            for s in (-1, 1): m.box(frame, s * (w / 2 + t / 2), -.03, -t, t, .07, h + 2 * t, .015); m.box(frame, 0, -.03, -t if s < 0 else h, w, .07, t, .015)
        m.quad(M('art'), 0, -.02, 0, w, h, uvr=ART[name])


def shelf(m, x, y, rz=0, w=1.8, h=2.2, kind='books', mat=WOOD, seed=0):
    with m.at(x, y, 0, rz):
        rows = max(1, round(h / .45)); hh = rows * .45
        for s in (-1, 1): m.box(mat, s * w / 2, 0, 0, .05, .36, hh + .1)
        m.box(mat, 0, 0, hh + .08, w + .05, .38, .05); m.box(mat, 0, 0, 0, w, .36, .1); m.box(mat, 0, .17, 0, w, .03, hh + .1)
        m.quad(M(kind), 0, -.08, .1, w - .05, hh, uvr=(seed * .37, 0, seed * .37 + w / 1.8, rows / 4))
        m.solid(0, 0, w, .45)


def books(m, x, y, z=0, n=6, seed=0):
    r = random.Random(seed); zz = z
    for i in range(n):
        t = r.uniform(.03, .07); m.box(hide(r.choice(['#7a2a20', '#2a4a6a', '#3a5a30', '#a08050', '#40302a', '#c8c0a8'])), x + r.uniform(-.02, .02), y + r.uniform(-.02, .02), zz, .24, .17, t, rz=r.uniform(-20, 20)); zz += t


def papers(m, x, y, z=0, n=8, spread=.5, seed=0):
    r = random.Random(seed)
    for i in range(n): m.box(plain(r.choice(['#f0ece0', '#e8e0c8', '#f4f4f0'])), x + r.uniform(-spread, spread), y + r.uniform(-spread, spread), z + i * .002, .21, .29, .004, rz=r.uniform(0, 180))
    m.box(plain('#ece6d4'), x, y, z, .22, .3, r.uniform(.05, .2), rz=r.uniform(0, 90))


def rug(m, x, y, w, d, c='#8a6a5a', edge='#d8c8a8', rz=0):
    with m.at(x, y, 0, rz): m.box(M('carpet', edge), 0, 0, 0, w, d, .012); m.box(M('carpet', c), 0, 0, .003, w - .3, d - .3, .012)


def cabinet(m, x, y, rz=0, w=1.2, h=.9, d=.5, mat=OAK, top=None):
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, .08, w, d, h - .08, .01); m.box(DARK, 0, .03, 0, w - .1, d - .1, .08)
        if top: m.box(top, 0, 0, h, w + .04, d + .04, .04, .01)
        n = max(1, round(w / .55))
        for i in range(n):
            u = (i - (n - 1) / 2) * w / n; m.box(mat, u, -d / 2 - .005, .14, w / n - .04, .02, h - .2, .005); m.box(CHROME, u + w / n * .3, -d / 2 - .025, h * .6, .02, .02, .14)
        m.solid(0, 0, w, d)


def lamp(m, x, y, z, c='#ffc080', i=6, live=False, drop=1.0, shade=None, r=.22):
    """Pendant lamp."""
    m.rod(BLACK, (x, y, z + .15), (x, y, z + drop), .008, n=4)
    m.lathe(shade or gloss('#e8e0d0'), [(r, -.02), (r * .9, .06), (r * .4, .18), (.02, .22)], x, y, z, 16)
    m.ball(glow(c), x, y, z + .03, .07, sub=1)
    if m.grid: m.light(x, y, z - .2, c, i, .2, live)


def floor_lamp(m, x, y, c='#ffc080', i=5, live=False):
    m.cyl(DARK, x, y, 0, .16, .03, n=14); m.cyl(BRONZE, x, y, 0, .015, 1.4, n=6); m.cyl(lit('#c89868'), x, y, 1.35, .22, .3, .15, 16, cap=False)
    m.ball(glow(c), x, y, 1.45, .05, sub=1)
    if m.grid: m.light(x, y, 1.75, c, i, .2, live)


def desk_lamp(m, x, y, z, c='#ffc080', i=2.5):
    m.cyl(gloss('#e0d8c8'), x, y, z, .08, .3, .05, 12); m.cyl(lit('#d0a070'), x, y, z + .28, .17, .22, .11, 14, cap=False)
    if m.grid: m.light(x, y, z + .6, c, i, .1)


def panel_light(m, x, y, H, w=1.2, d=.6, c='#f0f4ff', i=8, live=False):
    m.box(lit(c), x, y, H - .03, w, d, .03)
    if m.grid: m.light(x, y, H - .5, c, i, .5, live)


def plant(m, x, y, z=0, s=1, seed=0, pot='#e8e4dc'):
    r = random.Random(seed)
    with m.at(x, y, z, s=s):
        m.lathe(gloss(pot), [(0, 0), (.16, 0), (.22, .4), (.2, .4), (.2, .36), (0, .36)], n=14)
        m.cyl(BARK, 0, 0, .3, .025, .6, .015, 5)
        canopy(m, (0, 0, .95), .32, 14, 'oak', r, .3, 1.1)


def crate(m, x, y, z=0, s=.7, rz=0, mat=RAW):
    with m.at(x, y, z, rz, s=s):
        m.box(mat, 0, 0, 0, 1, 1, 1, .02)
        for k in (-1, 1): m.box(TIMBER, k * .46, 0, 0, .1, 1.03, 1.01)


def carton(m, x, y, z=0, s=.5, rz=0):
    with m.at(x, y, z, rz, s=s): m.box(plain('#b08c60'), 0, 0, 0, 1, .8, .7, .02); m.box(plain('#c8b088'), 0, 0, .7, 1.01, .15, .005)


def trunk(m, x, y, rz=0):
    with m.at(x, y, 0, rz):
        m.box(hide('#5a3a28'), 0, 0, 0, 1.1, .6, .55, .03); m.box(hide('#4a2e20'), 0, 0, .55, 1.12, .62, .12, .04)
        for s in (-.35, .35): m.box(BRONZE, s, 0, 0, .05, .64, .68)
        m.solid(0, 0, 1.1, .6)


def hearth(m, x, y, rz=0, w=1.6, h=1.1, H=3.2, mat=None, i=12):
    mat = mat or M('brick')
    with m.at(x, y, 0, rz):
        d = .6
        for s in (-1, 1): m.box(mat, s * (w / 2 + .25), -d / 2, 0, .5, d, h)
        m.box(mat, 0, -d / 2, h, w + 1, d, H - h); m.box(WOOD, 0, -d / 2 - .08, h + .25, w + 1.4, d + .2, .1, .02)
        m.box(M('brick', '#403830'), 0, -.05, 0, w, .1, h); m.box(M('stone', '#a0a0a0'), 0, -d - .25, 0, w + 1.2, .5, .1)
        m.box(BLACK, 0, -d / 2, 0, w, d, .04)
        for k, (oy, oz) in enumerate(((-.1, .15), (.1, .15), (0, .27))): m.rod(M('bark', '#504038'), (-.45, -d / 2 + oy, oz), (.45, -d / 2 + oy * .6, oz + .03), .07, .06, 8)
        r = random.Random(1)
        for k in range(14): m.ball(glow(r.choice(['#a02808', '#c84010'])), r.uniform(-.4, .4), -d / 2 + r.uniform(-.15, .15), .07, .04, (1.3, 1, .6), 1)
        m.fx('fire', 0, -d / 2 - .05, .15, .9)
        if m.grid: m.light(0, -d - .5, .8, '#ff8a3a', i, .3, True, True)
        m.solid(0, -d / 2, w + 1, d + .3)


def lawn_chair(m, x, y, rz=0):
    with m.at(x, y, 0, rz):
        for s in (-1, 1):
            m.tube(SILVER, [(s * .27, -.3, 0), (s * .27, -.25, .62), (s * .27, .25, .62), (s * .27, .3, 0)], .014, 5)
            m.tube(SILVER, [(s * .27, -.28, .4), (s * .27, .25, .4), (s * .27, .4, 1.0)], .014, 5)
        for i in range(6):
            c = cloth('#3a8a5a' if i % 2 else '#e8e8d8'); u = -.22 + i * .088
            m.box(c, u, -.02, .41, .08, .52, .015); m.box(c, u, .27, .42, .08, .015, .58, rx=-14)


def counter(m, x, y, rz=0, w=3, c='#f0f0f0', top=None, strip=None, h=1.05):
    with m.at(x, y, 0, rz):
        m.rbox(gloss(c), 0, 0, 0, w, .7, h - .05, .05); m.box(top or M('marble'), 0, 0, h - .05, w + .1, .8, .06, .015)
        if strip: m.box(glow(strip), 0, -.36, .12, w - .2, .02, .05); m.box(glow(strip), 0, -.36, h - .2, w - .2, .02, .04)
        m.solid(0, 0, w, .8)


def rack(m, x, y, rz=0, seed=0):
    r = random.Random(seed)
    with m.at(x, y, 0, rz):
        for s in (-1, 1): m.cyl(CHROME, s * .8, 0, 0, .02, 1.6, n=6); m.box(CHROME, s * .8, 0, 0, .04, .5, .03)
        m.rod(CHROME, (-.8, 0, 1.58), (.8, 0, 1.58), .015, n=5)
        for i in range(14): m.rbox(cloth(r.choice(NEON + ['#303038', '#e0e0e0'])), -.7 + i * .107, 0, .75 + r.uniform(0, .3), .06, .5, .55, .02, 8)
        m.solid(0, 0, 1.7, .6)


def kiosk(m, x, y, rz=0, seed=0, kind=0):
    """A mall display of something absurd."""
    r = random.Random(seed); c = NEON[seed % 6]
    with m.at(x, y, 0, rz):
        m.cyl(WHITE, 0, 0, 0, .8, .9, .7, 24, b=.03); m.torus(glow(c), 0, 0, .85, .72, .03, 24, 4)
        if kind == 0:  # searchlight
            m.cyl(DARK, 0, 0, .9, .08, .3, n=8); m.cyl(metal('#c0a040'), 0, .3, 1.45, .35, .6, .4, 18, rx=80); m.cyl(glow('#fff4d0'), 0, -.3, 1.55, .34, .02, n=18, rx=80)
        elif kind == 1:  # tesla coil
            m.cyl(BRONZE, 0, 0, .9, .15, .9, .1, 12); m.torus(CHROME, 0, 0, 1.85, .3, .12, 20, 8); m.ball(glow('#a080ff'), 0, 0, 1.9, .12, sub=2)
        elif kind == 2:  # giant bun in a wheelbarrow
            m.lathe(gloss('#d03030'), [(0, .95), (.3, .95), (.6, 1.25), (.56, 1.25), (0, 1.0)], n=16)
            for k in range(4): m.torus(gloss('#c8803a'), 0, 0, 1.3 + k * .07, .45 - k * .12, .1, 20, 8)
        elif kind == 3:  # action figures
            for i in range(5):
                a = i * 1.257; px, py = math.cos(a) * .4, math.sin(a) * .4; g = gloss(NEON[(i + seed) % 6])
                m.cyl(g, px, py, .9, .07, .25, .09, 8); m.ball(g, px, py, 1.22, .08, sub=1); m.spike(g, (px, py, 1.28), (px, py, 1.4), .03)
        elif kind == 4:  # stacked goods
            for i in range(9): m.box(gloss(r.choice(NEON)), (i % 3 - 1) * .3, (i // 3 % 2 - .5) * .3, .9 + (i // 6) * .3 + (i // 3 % 2) * 0, .25, .25, .28, .02)
        else:  # a sequinned gown on a stand
            g = chrome(c); m.lathe(g, [(.45, .95), (.3, 1.3), (.14, 1.75), (.18, 2.0), (.1, 2.15), (0, 2.17)], n=18); m.ball(WHITE, 0, 0, 2.3, .1, sub=2)
        m.solid(0, 0, 1.4, 1.4)


# ---- standalone
def cover(m, mat, edge, wide=0):
    """Bedding over someone whose hips are at the origin and feet toward -Y."""
    prof = [(-1.12, .1, .08), (-1.05, .2, .2), (-.92, .24, .3), (-.75, .25, .27), (-.45, .29, .29), (-.1, .36, .32), (.15, .38, .34), (.35, .38, .33), (.46, .36, .3), (.5, .3, .24)]
    secs = []
    for (y0, w0, h0), (y1, w1, h1) in zip(prof, prof[1:]):
        for k in range(3):
            t = k / 3; y = y0 + (y1 - y0) * t; w = w0 + (w1 - w0) * t + wide; h = h0 + (h1 - h0) * t
            ring = []
            for i in range(20):
                a = i / 20 * 2 * math.pi; c, sn = math.cos(a), math.sin(a)
                n = 1 + .06 * noise.noise(V((c * 2, y * 4, sn * 2)))
                ring.append((math.copysign(abs(c) ** .8, c) * w * n, y, max(-.02, (sn * .5 + .5) ** .8 * h * n if sn > -.3 else -.02)))
            secs.append(ring)
    m.loft(mat, secs, 20)
    m.tube(edge, [(math.cos(a) * (.36 + wide), .46, .02 + math.sin(a) * .27) for a in [i / 12 * math.pi for i in range(13)]], .06, 8)


@model(0, False)
def blanket(m): cover(m, cloth('#a8c4d8'), cloth('#f0f4f8'), .1)
@model()
def seatChair(m): pod_chair(m, c='#808890')
@model(.5, False)
def gift(m):
    m.box(gloss('#ff3c9a'), 0, 0, -.2, .4, .4, .4, .02); m.box(GOLD, 0, 0, -.205, .08, .41, .41); m.box(GOLD, 0, 0, -.205, .41, .08, .41)
    for s in (-1, 1): m.torus(GOLD, s * .08, 0, .26, .07, .02, 12, 5, rx=90)
@model(.5, False)
def chinos(m):
    c = cloth('#5a7090')
    m.rbox(c, 0, 0, .25, .36, .08, .2, .03)
    for s in (-1, 1): m.rbox(c, s * .1, 0, -.45, .16, .07, .75, .03)
    m.box(hide('#3a2a20'), 0, 0, .4, .37, .09, .04)
@model(.5, False)
def sodaCan(m):
    with m.at(0, 0, -.3, s=5): can(m, 0, 0, 0); m.cyl(WHITE, 0, 0, .05, .0335, .025, n=10)
@model(.5, False)
def sneaker(m):
    m.rbox(WHITE, 0, 0, -.1, .2, .55, .07, .03); m.body(gloss('#40ff90'), [(-.26, .06, .03, -.02), (-.15, .1, .07, 0), (.05, .1, .12, .04), (.24, .09, .13, .06)], 12, 3)
    m.tube(glow('#ff40c0'), [(.1, -.15, 0), (.105, 0, .05), (.1, .15, .1)], .012, 4)
@model(.5, False)
def doughnut(m): m.torus(plain('#c88848'), 0, 0, 0, .12, .07, 20, 10); m.torus(gloss('#ff80b0'), 0, 0, .03, .12, .055, 20, 8)
@model(.5, False)
def ball(m): m.ball(gloss('#ffcc20'), 0, 0, 0, .25, sub=3); m.torus(gloss('#ff3060'), 0, 0, 0, .245, .03, 24, 5); m.torus(gloss('#30a0ff'), 0, 0, 0, .245, .03, 24, 5, rx=90)
@model(.3, False)
def spinner(m):
    m.cyl(EBONY, 0, 0, 0, .4, .04, n=32); m.torus(glow('#ff40c0'), 0, 0, .04, .38, .015, 32, 4)
    m.prism(glow('#40e0ff'), [(0, -.36), (.08, 0), (0, .2), (-.08, 0)], .04, z=.05)
@model(0, False)
def baton(m): m.rod(CHROME, (0, 0, -.1), (0, 0, .4), .015, n=8); m.ball(glow('#60c0ff'), 0, 0, .42, .03, sub=2)
