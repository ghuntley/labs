# Furniture and hand props. The same builders furnish the baked interiors.
# The plain furniture comes from tests/left-hand-of-darkness/art/props.py.
from reg import *


def chair(m, x=0, y=0, rz=0, mat=WOOD, seat='#7a2a24', high=1.1):
    """Seat faces -Y; a sitter's root goes at the origin."""
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, .42, .52, .5, .06, .015); m.box(M('leather', seat), 0, -.01, .48, .46, .44, .06, .025)
        for sx in (-1, 1):
            m.box(mat, sx * .23, -.22, 0, .05, .05, .44); m.box(mat, sx * .23, .23, 0, .05, .05, high)
            m.box(mat, sx * .27, 0, .68, .05, .46, .04, .01); m.box(mat, sx * .25, -.2, .46, .04, .04, .24)
        m.box(mat, 0, .24, .6, .44, .04, high - .62, .01); m.box(M('leather', seat), 0, .215, .68, .32, .03, high - .8)


def armchair(m, x=0, y=0, rz=0, c='#6a4a5a'):
    with m.at(x, y, 0, rz):
        f = cloth(c)
        m.box(f, 0, 0, .12, .9, .85, .3, .06, seg=2); m.box(f, 0, -.05, .4, .62, .7, .14, .06, seg=2)
        m.box(f, 0, .36, .3, .9, .22, .8, .08, rx=-8, seg=2)
        for s in (-1, 1): m.box(f, s * .4, 0, .3, .18, .85, .4, .07, seg=2)
        for sx in (-1, 1):
            for sy in (-1, 1): m.cyl(WOOD, sx * .38, sy * .35, 0, .03, .14, .04, 6)


def stool(m, x=0, y=0, h=.46, mat=WOOD):
    m.cyl(mat, x, y, h - .06, .22, .07, n=14, b=.015)
    for i in range(3):
        a = i * 2.09; m.rod(mat, (x + math.cos(a) * .22, y + math.sin(a) * .22, 0), (x + math.cos(a) * .13, y + math.sin(a) * .13, h - .05), .025, n=6)


def table(m, x=0, y=0, w=2, d=1, h=.78, rz=0, mat=WOOD, cover=None):
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, h - .06, w, d, .06, .015)
        for sx in (-1, 1):
            for sy in (-1, 1): m.box(mat, sx * (w / 2 - .1), sy * (d / 2 - .1), 0, .08, .08, h - .06, .01)
        m.box(mat, 0, 0, .2, w - .2, .05, .06)
        if cover: m.box(cloth(cover), 0, 0, h - .25, w + .04, d + .04, .26, .01)


def tankard(m, x, y, z, mat=SILVER):
    m.lathe(mat, [(0, 0), (.042, 0), (.044, .01), (.038, .03), (.036, .11), (.04, .125), (.034, .125), (.032, .1), (0, .1)], x, y, z, 14)
    m.cyl(gloss('#3a1a08'), x, y, z + .1, .032, .004, n=12)
    m.tube(mat, curve([(x + .036, y, z + .105), (x + .075, y, z + .1), (x + .078, y, z + .05), (x + .038, y, z + .03)], 3), .007, 5)


def goblet(m, x, y, z, mat=GOLD):
    m.lathe(mat, [(0, 0), (.035, 0), (.03, .008), (.008, .03), (.007, .08), (.02, .1), (.04, .13), (.042, .17), (.038, .17), (.034, .15), (0, .15)], x, y, z, 14)
    m.cyl(gloss('#5a1010'), x, y, z + .15, .034, .004, n=12)


def loaf(m, x, y, z, s=1, rz=0, seed=0):
    with m.at(x, y, z, rz, s=s):
        m.ball(plain('#8a5426'), 0, 0, .03, .08, (1.5, 1, .75), 3, jit=.08, seed=seed, flat=-.03)
        for k in (-1, 0, 1): m.ball(plain('#c8a070'), k * .045, 0, .083 - abs(k) * .008, .03, (.35, 1.5, .3), 1, rz=25)


def fruit(m, x, y, z, n=7, seed=0):
    r = random.Random(seed)
    m.lathe(GOLD, [(0, 0), (.06, 0), (.02, .04), (.02, .08), (.16, .13), (.17, .15), (.15, .14), (0, .11)], x, y, z, 18)
    for i in range(n):
        a = i * 2.4; d = .09 if i < 6 else 0
        m.ball(gloss(r.choice(['#7a1a14', '#a8782a', '#5a6a24', '#6a2a4a'])), x + math.cos(a) * d, y + math.sin(a) * d, z + .17 + (.05 if not d else 0), .045, (1, 1, .92), 2)




def jug(m, x, y, z, mat=None, s=1):
    mat = mat or gloss('#6a4a30')
    with m.at(x, y, z, s=s):
        m.lathe(mat, [(0, 0), (.06, 0), (.09, .05), (.105, .11), (.09, .17), (.05, .22), (.04, .26), (.055, .3), (.045, .3), (0, .26)], n=16)
        m.tube(mat, curve([(.045, 0, .26), (.13, 0, .25), (.14, 0, .17), (.1, 0, .12)], 3), .012, 6)


def bowl(m, x, y, z, mat=None, fill='#8a6a40', s=.8):
    with m.at(x, y, z, s=s):
        m.lathe(mat or gloss('#c8c0b0'), [(0, 0), (.045, 0), (.05, .01), (.085, .035), (.105, .075), (.098, .078), (.08, .045), (0, .02)], n=16)
        if fill: m.ball(gloss(fill), 0, 0, .055, .088, (1, 1, .25), 2, jit=.1, seed=int(x * 9 + y * 5))


def plate(m, x, y, z):
    m.lathe(gloss('#d8d4cc'), [(0, 0), (.08, 0), (.13, .015), (.12, .02), (0, .01)], x, y, z, 14); m.ball(plain('#7a4a24'), x - .02, y, z + .028, .04, (1.3, 1, .5), 2, jit=.15, seed=int(y * 7)); m.ball(plain('#5a6a2a'), x + .05, y + .03, z + .025, .025, (1, 1, .6), 1); m.ball(plain('#a86a30'), x + .04, y - .04, z + .025, .022, (1, 1, .7), 1)


def candle(m, x, y, z, lit=True, i=1.2):
    m.cyl(BRONZE, x, y, z, .05, .02, .03, 10); m.cyl(plain('#e8e0c8'), x, y, z + .02, .018, .16, n=8)
    m.ball(glow('#ffb050'), x, y, z + .21, .015, (1, 1, 1.8), 1)
    if lit and m.grid: m.light(x, y, z + .3, '#ff9a48', i, .05)




def shelf(m, x, y, rz=0, w=1.8, h=2.2, seed=1, kind='books'):
    r = random.Random(seed)
    with m.at(x, y, 0, rz):
        for s in (-1, 1): m.box(WOOD, s * w / 2, 0, 0, .05, .4, h)
        m.box(WOOD, 0, .19, 0, w, .03, h)
        n = int(h / .45)
        for k in range(n + 1):
            z = .1 + k * (h - .15) / n; m.box(WOOD, 0, 0, z, w, .4, .04)
            if k == n: break
            u = -w / 2 + .08
            while u < w / 2 - .2:
                if kind == 'books':
                    t = r.uniform(.04, .09); hh = r.uniform(.22, .34)
                    m.box(M('leather', r.choice(['#6a2a20', '#3a4a30', '#4a3a28', '#2a3448', '#7a6040'])), u + t / 2, 0, z + .04, t * .95, .24, hh); u += t
                    if r.random() < .08: u += .15
                else:
                    (jug if r.random() < .6 else (lambda *a: bowl(*a)))(m, u + .12, 0, z + .04) if kind == 'pots' else m.box(PLANK, u + .15, 0, z + .04, .28, .3, .25)
                    u += .36
        m.solid(0, 0, w, .5)


def bed(m, x, y, rz=0, c='#6a3030', w=1.2):
    with m.at(x, y, 0, rz):
        m.box(WOOD, 0, 0, .2, w, 2.1, .2, .02); m.box(cloth('#c8c0b0'), 0, 0, .4, w - .08, 2.0, .16, .05, seg=2)
        m.box(WOOD, 0, 1.05, 0, w + .1, .08, 1.2, .02); m.box(WOOD, 0, -1.05, 0, w + .1, .08, .7, .02)
        m.box(cloth(c), 0, -.3, .5, w + .04, 1.5, .12, .05, seg=2)
        m.box(cloth('#d8d0c0'), 0, .75, .55, w * .7, .4, .14, .06, seg=2)
        m.solid(0, 0, w, 2.1)


def chest(m, x, y, rz=0, w=1.1):
    with m.at(x, y, 0, rz):
        m.box(WOOD, 0, 0, 0, w, .6, .55, .02); m.box(WOOD, 0, 0, .55, w + .04, .64, .1, .03)
        for s in (-.35, .35): m.box(IRONM, s * w, 0, 0, .06, .66, .66)
        m.box(BRONZE, 0, -.32, .4, .1, .03, .12); m.solid(0, 0, w, .6)


def rug(m, x, y, w, d, c='#8a3a30', rz=0):
    with m.at(x, y, 0, rz):
        m.box(M('carpet', '#c8a060'), 0, 0, 0, w, d, .015); m.box(M('carpet', c), 0, 0, .004, w - .3, d - .3, .015)


def barrel(m, x, y, z=0, s=1):
    with m.at(x, y, z, s=s):
        m.lathe(PLANK, [(0, 0), (.3, 0), (.37, .45), (.3, .9), (0, .9)], n=14)
        for h, r in ((.15, .335), (.75, .335)): m.torus(IRONM, 0, 0, h, r, .015, 14, 4)


def crate(m, x, y, z=0, s=.8, rz=0):
    with m.at(x, y, z, rz, s=s):
        m.box(PLANK, 0, 0, 0, 1, 1, 1, .02)
        for k in (-1, 1):
            for j in (-1, 1): m.box(TIMBER, k * .47, j * .47, 0, .1, .1, 1)
            m.box(TIMBER, 0, k * .5, .45, 1, .04, .12)


def sack(m, x, y, z=0, rz=0, c='#a89878', s=1):
    with m.at(x, y, z, rz, s=s):
        m.ball(cloth(c), 0, 0, .18, .4, (1, .7, .5), 2, jit=.12, seed=int(x * 7 + y * 3), flat=-.17)
        m.cyl(cloth(c), .36, 0, .2, .07, .12, .1, 8, ry=90); m.torus(HIDE, .4, 0, .2, .075, .012, 8, 4, ry=90)


def pelt(m, x, y, w, d, z=0, c='#8a7a68', t=.05, rz=0, seed=0, drop=0, mat=None):
    """A hide or blanket lying flat, with a ragged edge and soft folds."""
    with m.at(x, y, z, rz):
        def f(u, v):
            a, b = u * 2 - 1, v * 2 - 1
            e = max(abs(a), abs(b)); k = 1 + .08 * noise.noise(V((a * 2 + seed, b * 2, 1)))
            rr = (abs(a) ** 4 + abs(b) ** 4) ** .25
            s = (e / rr if rr > 1e-4 else 1) * k
            h = t * max(0, 1 - e ** 6) + .025 * noise.noise(V((a * 3, b * 3 + seed, 0))) * (1 - e)
            if drop: h -= drop * max(0, abs(a) - .8) * 5
            return (a * s * w / 2, b * s * d / 2, h)
        m.sheet(mat or fur(c), f, 12, 14, two=False, uvr=(0, 0, w, d))


def picture(m, x, y, z, rz=0, w=1.2, h=.9, seed=0):
    """A framed landscape: bands of sky, hills and water."""
    r = random.Random(seed)
    with m.at(x, y, z, rz):
        m.box(GOLD if seed % 2 else WOOD, 0, -.03, -.08, w + .16, .06, h + .16, .02)
        m.sheet(M('canvas', (r.random(), r.random(), .5)), lambda u, v: ((u - .5) * w, -.07, v * h), 4, 4, two=False)


def sideboard(m, x, y, rz=0, w=2, seed=0):
    with m.at(x, y, 0, rz):
        m.box(WOOD, 0, 0, .1, w, .5, .8, .02); m.box(WOOD, 0, 0, .9, w + .08, .56, .05, .015)
        n = max(2, int(w / .6))
        for i in range(n):
            u = -w / 2 + (i + .5) * w / n
            m.box(PANEL, u, -.26, .2, w / n - .1, .03, .6, .01); m.ball(BRONZE, u + w / n * .3, -.29, .55, .02, sub=1)
        for s in (-1, 1): m.box(WOOD, s * (w / 2 - .08), 0, 0, .08, .4, .1)
        jug(m, -w * .3, 0, .95, gloss('#3a5a6a'), 1.2); bowl(m, w * .1, 0, .95, BRONZE, '#7a2a1a', 1.4); candle(m, w * .35, 0, .95, i=1.5)
        m.solid(0, 0, w, .55)


def sconce(m, x, y, z, rz=0, i=4):
    with m.at(x, y, z, rz):
        m.box(BRONZE, 0, -.02, -.1, .1, .04, .25); m.rod(BRONZE, (0, 0, 0), (0, -.2, .05), .012, n=5)
        m.cyl(glow('#c88a50'), 0, -.2, .05, .1, .16, .06, 12)
        if m.grid: m.light(0, -.4, .1, '#ffb070', i, .15)








def lamp(m, x, y, z, c='#ffb060', i=8, live=False, drop=1.0):
    m.rod(IRONM, (x, y, z + .2), (x, y, z + drop), .012, n=4)
    m.lathe(BRONZE, [(.05, .25), (.25, .08), (.27, .05)], x, y, z, 14)
    m.ball(glow(c), x, y, z + .05, .09, sub=1)
    if m.grid: m.light(x, y, z - .15, c, i, .15, live)


def cover(m, mat, edge, wide=0):
    """Bedding over a sleeper whose hips are at the origin and feet toward -Y."""
    # (y, half width, height)
    prof = [(-1.12, .1, .08), (-1.05, .2, .2), (-.92, .24, .3), (-.75, .25, .27), (-.45, .29, .29), (-.1, .36, .32), (.15, .38, .34), (.35, .38, .33), (.46, .36, .3), (.5, .3, .24)]
    secs = []
    for (y0, w0, h0), (y1, w1, h1) in zip(prof, prof[1:]):
        for k in range(3):
            t = k / 3; y = y0 + (y1 - y0) * t; w = w0 + (w1 - w0) * t + wide; h = h0 + (h1 - h0) * t
            ring = []
            for i in range(20):
                a = i / 20 * 2 * math.pi; c, sn = math.cos(a), math.sin(a)
                n = 1 + .07 * noise.noise(V((c * 2, y * 4, sn * 2)))
                ring.append((math.copysign(abs(c) ** .8, c) * w * n, y, max(-.02, (sn * .5 + .5) ** .8 * h * n if sn > -.3 else -.02)))
            secs.append(ring)
    m.loft(mat, secs, 20)
    m.tube(edge, [(math.cos(a) * (.36 + wide), .46, .02 + math.sin(a) * .27) for a in [i / 12 * math.pi for i in range(13)]], .06, 8)




# ---------------------------------------------------------------- later furniture
def lounge(m, x=0, y=0, rz=0, c='#8a6a50'):
    """A moulded armchair of the forty-third century."""
    with m.at(x, y, 0, rz):
        f = M('leather', c)
        m.lathe(CHROME, [(0, 0), (.32, 0), (.3, .03), (.06, .08), (.05, .3), (.2, .36)], n=20)
        m.box(f, 0, -.03, .34, .72, .7, .16, .07, seg=2)
        m.box(f, 0, .3, .42, .72, .16, .72, .07, rx=-12, seg=2)
        for s in (-1, 1): m.box(f, s * .38, .02, .4, .13, .62, .28, .06, seg=2)


def roundtable(m, x, y, r=.5, h=.74, top=WOOD, foot=CHROME):
    m.cyl(top, x, y, h - .05, r, .05, n=28, b=.015)
    m.lathe(foot, [(0, 0), (r * .55, 0), (r * .5, .03), (.05, .1), (.04, h - .12), (.15, h - .05)], x, y, n=18)
    m.solid(x, y, r * 1.6, r * 1.6)


def cup(m, x, y, z, c='#e8e4dc'):
    m.lathe(gloss(c), [(0, 0), (.03, 0), (.04, .02), (.045, .09), (.04, .09), (.036, .075), (0, .075)], x, y, z, 12)
    m.cyl(gloss('#2a1408'), x, y, z + .075, .036, .003, n=12)
    m.torus(gloss(c), x + .05, y, z + .05, .022, .006, 8, 4, rx=90)


def bottle(m, x, y, z, c='#2a4a2a', s=1):
    m.lathe(gloss(c), [(0, 0), (.04, 0), (.04, .18), (.015, .24), (.015, .3), (0, .3)], x, y, z, 8, s=s)


def bottles(m, x, y, z, w, rz=0, seed=0, rows=3):
    r = random.Random(seed)
    with m.at(x, y, z, rz):
        m.box(WOOD, 0, .15, 0, w + .2, .05, rows * .42 + .1)
        for k in range(rows):
            m.box(WOOD, 0, 0, k * .42, w, .3, .04)
            u = -w / 2 + .08
            while u < w / 2 - .06:
                bottle(m, u, r.uniform(-.05, .05), k * .42 + .04, r.choice(['#2a4a2a', '#6a3a14', '#8a6a2a', '#3a4a5a', '#5a1a1a']), r.uniform(.8, 1.1)); u += r.uniform(.11, .2)


def monitor(m, x, y, z, rz=0, w=.8, h=.5, c='#60c0ff', tilt=0):
    with m.at(x, y, z, rz, rx=-tilt):
        m.box(DARK, 0, .03, -.04, w + .08, .06, h + .08, .015)
        m.sheet(screen(c), lambda u, v: ((u - .5) * w, -.005, v * h), 1, 1, two=False)


def desk(m, x, y, rz=0, w=2, d=.8, c='#50b0ff', body=None, seed=0):
    """A control console; the operator stands at -Y."""
    r = random.Random(seed); body = body or gloss('#3a4048')
    with m.at(x, y, 0, rz):
        m.box(body, 0, .1, 0, w - .2, d * .6, .8, .03)
        m.side(body, [(-d / 2, .78), (d / 2, .78), (d / 2, 1.15), (0, 1.0), (-d / 2, .86)], w, b=.02)
        with m.at(0, -d / 4, .94, rx=16):
            m.box(DARK, 0, 0, -.01, w - .2, d * .45, .02)
            for i in range(int(w * 8)):
                for j in range(3):
                    if r.random() < .6: m.box(glow(r.choice([c, '#ffb050', '#60e090', '#e05040'])), -w / 2 + .18 + i * (w - .36) / (w * 8), -.1 + j * .1, .01, .05, .05, .01)
        n = max(1, round(w / .9))
        for i in range(n): monitor(m, -w / 2 + (i + .5) * w / n, d * .3, 1.15, 0, w / n - .15, .5, c, 12)
        m.solid(0, 0, w, d)


def medbed(m, x, y, rz=0, c='#7a9aa8'):
    with m.at(x, y, 0, rz):
        m.box(WHITE, 0, 0, 0, .5, 1.2, .45, .05, seg=2)
        m.box(WHITE, 0, 0, .42, 1.05, 2.2, .14, .06, seg=2)
        m.box(cloth('#d8dcdc'), 0, 0, .55, .95, 2.1, .12, .05, seg=2)
        m.box(cloth(c), 0, -.35, .62, 1.0, 1.4, .1, .04, seg=2)
        m.box(cloth('#e8e8e8'), 0, .8, .66, .6, .36, .12, .05, seg=2)
        m.box(glow('#4080a0'), 0, 0, .44, 1.07, 2.22, .02)
        m.solid(0, 0, 1.05, 2.2)


def plant(m, x, y, s=1, seed=0, pot='#b8b0a0'):
    r = random.Random(seed)
    with m.at(x, y, 0, s=s):
        m.lathe(gloss(pot), [(0, 0), (.2, 0), (.28, .45), (.25, .45), (0, .4)], n=16)
        m.cyl(M('dirt'), 0, 0, .4, .25, .02, n=12)
        for i in range(9):
            a = i * 2.4; L = r.uniform(.5, 1.0); d = V((math.cos(a), math.sin(a), 0))
            right = V((-d.y, d.x, 0)); up = (d * .6 + V((0, 0, 1))).normalized()
            m.card(M('leaf'), V((0, 0, .42)) + up * L * .5, right * L * .4, up * L * .5, LEAF['fern' if i % 2 else 'broad'], V((0, 0, .4)))


def cabinet(m, x, y, rz=0, w=1, h=1.4, mat=None, n=4):
    mat = mat or gloss('#5a6048')
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, 0, w, .6, h, .015)
        for k in range(n):
            z = .08 + k * (h - .1) / n
            m.box(mat, 0, -.31, z, w - .1, .03, (h - .1) / n - .05, .01); m.box(BRONZE, 0, -.34, z + .12, .16, .03, .03)
        m.solid(0, 0, w, .6)


def papers(m, x, y, z, n=4, seed=0):
    r = random.Random(seed)
    for i in range(n): m.box(plain('#d8d0bc'), x + r.uniform(-.2, .2), y + r.uniform(-.1, .1), z + i * .004, .21, .28, .004, rz=r.uniform(-25, 25))


def books(m, x, y, z, n=3, seed=0):
    r = random.Random(seed)
    for i in range(n): m.box(M('leather', r.choice(['#6a2a20', '#3a4a30', '#4a3a28', '#2a3448'])), x, y, z + i * .05, .18, .25, .05, .008, rz=r.uniform(-20, 20))


def chessboard(m, x, y, z, s=.5):
    m.box(WOOD, x, y, z, s + .05, s + .05, .03, .008)
    q = s / 8; r = random.Random(4)
    for i in range(8):
        for j in range(8):
            px, py = x - s / 2 + (i + .5) * q, y - s / 2 + (j + .5) * q
            m.box(gloss('#d8c8a8' if (i + j) % 2 else '#3a2418'), px, py, z + .03, q, q, .004)
            if (j in (0, 1, 6, 7) and r.random() < .7) or (j in (3, 4) and r.random() < .2):
                h = .04 if j in (1, 3, 4, 6) else .065
                m.lathe(gloss('#e8dcc0' if j < 4 else '#1e140e'), [(0, 0), (.018, 0), (.01, h * .4), (.008, h * .7), (.013, h * .85), (0, h)], px, py, z + .034, 8)


def pooltable(m, x, y, rz=0, seed=0):
    r = random.Random(seed)
    with m.at(x, y, 0, rz):
        W, L = 1.5, 2.8
        m.box(WOOD, 0, 0, .55, W, L, .22, .03); m.box(cloth('#2e6a48'), 0, 0, .77, W - .2, L - .2, .02)
        for s in (-1, 1):
            m.box(WOOD, s * (W / 2 - .05), 0, .77, .12, L + .02, .07, .02); m.box(WOOD, 0, s * (L / 2 - .05), .77, W, .12, .07, .02)
            for e in (-1, 1): m.lathe(WOOD, [(.06, 0), (.09, .1), (.06, .25), (.1, .4), (.08, .56)], s * .6, e * 1.2, n=10)
            for e in (-1, 0, 1): m.cyl(BLACK, s * (W / 2 - .13), e * (L / 2 - .13), .785, .06, .01, n=8)
        for i in range(10): m.ball(gloss(r.choice(['#c8a020', '#2040a0', '#a02020', '#502060', '#c06020', '#206030', '#101010', '#e8e8e0'])), r.uniform(-.55, .55), r.uniform(-1.2, 1.2), .82, .03, sub=1)
        m.rod(RAW, (-.4, -.8, .84), (.3, .5, .84), .014, .007, 6)
        m.solid(0, 0, W, L)


def potbelly(m, x, y, H=3.5):
    m.lathe(IRONM, [(0, .15), (.25, .15), (.2, .25), (.34, .55), (.3, .8), (.2, .95), (.24, 1.0), (0, 1.05)], x, y, n=14)
    for k in range(3): a = k * 2.09; m.rod(IRONM, (x + math.cos(a) * .25, y + math.sin(a) * .25, 0), (x + math.cos(a) * .18, y + math.sin(a) * .18, .2), .03, n=5)
    m.cyl(IRONM, x, y, 1.0, .08, H - 1.0, n=8); m.box(glow('#c04a10'), x, y - .335, .45, .16, .02, .1)
    if m.grid: m.light(x, y - .7, .6, '#ff7030', 2.5, .2, False, True)
    m.solid(x, y, .7, .7)


# ---------------------------------------------------------------- standalone
@model(0, False)
def blanket(m):
    """A sheet draped over a patient whose hips are at the origin and feet toward -Y."""
    prof = [(-1.15, .02), (-1.02, .2), (-.93, .3), (-.8, .22), (-.5, .2), (-.15, .24), (.1, .27), (.3, .3), (.42, .29)]
    def H(y):
        for (a, ha), (b, hb) in zip(prof, prof[1:]):
            if y <= b: t = (y - a) / (b - a); t = t * t * (3 - 2 * t); return ha + (hb - ha) * t
        return prof[-1][1]
    def f(u, v):
        x = (u * 2 - 1) * .52; y = -1.15 + v * 1.57; w = .2 + .1 * min(1, max(0, (y + .3) / .5))
        k = math.exp(-(abs(x) / w) ** 3)
        return (x, y, .01 + H(y) * k + .012 * noise.noise(V((x * 6, y * 5, 0))) * k)
    m.sheet(cloth('#a8b4bc'), f, 18, 24, two=False, uvr=(0, 0, 1.5, 2))
    m.sheet(cloth('#e0e4e4'), lambda u, v: (lambda p: (p[0], p[1], p[2] + .012))(f(u, .9 + v * .1)), 18, 2, two=False)

@model()
def hammock(m):
    """Strung between two posts along Y; the sleeper's hips rest at the origin, feet toward -Y."""
    for s in (-1, 1): m.rod(BARK, (0, s * 2.1, -.3), (0, s * 2.15, 3.2), .2, .16, 10, jit=.1)
    def f(u, v):
        a, b = u * 2 - 1, v * 2 - 1
        w = .5 * (1 - .85 * abs(b) ** 3)
        return (a * w, b * 1.35, .62 + .55 * abs(b) ** 2 + .22 * a * a * (1 - abs(b)))
    m.sheet(sail('#c8b088'), f, 10, 16, two=False, uvr=(0, 0, 1, 3))
    for s in (-1, 1):
        for k in range(5): m.rod(plain('#b8a888'), ((k - 2) * .04, s * 1.35, 1.17), (0, s * 1.95, 1.5), .008, n=4)
        m.torus(plain('#b8a888'), 0, s * 2.12, 1.5, .2, .02, 12, 4)
    m.box(cloth('#8a3a2a'), 0, .85, .86, .4, .3, .1, .04, rx=35)

@model()
def gardenChair(m): chair(m, mat=M('planks', '#d8d0c0'), seat='#5a6a48')

@model()
def supper(m):
    roundtable(m, 0, 0, .55, .76, M('planks'), IRONM); m.cyl(cloth('#d8d0c0'), 0, 0, .76, .57, .01, n=24)
    plate(m, -.3, 0, .77); cup(m, -.2, .25, .77); jug(m, .15, -.1, .77, gloss('#5a6a7a'), .8); candle(m, .1, .15, .77); loaf(m, .2, -.3, .77, .8)

@model()
def cake(m):
    roundtable(m, 0, 0, .4, .8, M('planks'), IRONM)
    m.lathe(gloss('#e8d8c8'), [(0, 0), (.2, 0), (.2, .14), (.18, .16), (0, .16)], 0, 0, .8, 24)
    m.torus(gloss('#8a2030'), 0, 0, .95, .19, .02, 24, 5)
    for k in range(8): a = k * .785; m.ball(gloss('#a01828'), math.cos(a) * .13, math.sin(a) * .13, .98, .025, sub=1)
    m.cyl(plain('#e8e0c0'), 0, 0, .96, .012, .12, n=8); m.ball(glow('#ffb050'), 0, 0, 1.11, .014, (1, 1, 1.8), 1)

@model()
def bookcase(m):
    shelf(m, 0, 0, 0, 2.2, 2.2, 5); m.gable(SLATE, 0, -.1, 2.25, 1.0, 2.4, .35, .1, .06, rz=90)

@model()
def tomcat(m):
    """El Diablo, sitting on a low wall and owning it."""
    m.box(BLOCKS, 0, 0, 0, 1.6, .6, .6, .04)
    F = M('fur', '#c8742e'); D = M('fur', '#8a4a1c')
    with m.at(0, 0, .6, s=1.25):
        m.ball(F, 0, .05, .13, .12, (.95, 1.1, 1.15), 3)
        m.ball(F, 0, -.04, .22, .09, (.9, .9, 1.4), 3)
        m.ball(F, 0, -.08, .37, .085, (1.1, .95, .9), 3)
        m.ball(M('fur', '#e8d0b0'), 0, -.15, .35, .035, (1.2, .8, .7), 2)
        for s in (-1, 1):
            m.spike(F, (s * .05, -.07, .42), (s * .07, -.07, .5), .035, 4, .5)
            m.ball(glow('#90c040'), s * .035, -.155, .385, .012, sub=1)
            m.tube(F, [(s * .045, -.08, .2), (s * .045, -.11, .1), (s * .045, -.12, .02)], [.03, .025, .025], 8)
            m.ball(F, s * .09, .06, .07, .07, (.7, 1.3, 1), 2)
        m.tube(D, curve([(0, .17, .04), (.12, .2, .03), (.2, .05, .03), (.15, -.1, .03)], 4), .025, 6)
        for k in range(3): m.torus(D, 0, -.03, .17 + k * .05, .083 - k * .006, .008, 14, 4)

@model()
def brassBowl(m):
    rug(m, 0, 0, 2.2, 1.6, '#7a2a24')
    m.box(cloth('#6a4a7a'), 0, .3, 0, .7, .6, .18, .07, seg=2)
    m.lathe(GOLD, [(0, 0), (.1, 0), (.2, .06), (.24, .14), (.23, .14), (.19, .07), (0, .02)], 0, -.4, .02, 24)
    r = random.Random(2)
    for i in range(9): m.cyl(GOLD, r.uniform(-.1, .1), -.4 + r.uniform(-.1, .1), .05 + i * .004, .025, .006, n=8)

@model()
def holo(m):
    """A projector pad where Minerva's light gathers."""
    m.lathe(M('hull', '#4a525c'), [(0, 0), (.8, 0), (.75, .08), (.6, .1), (0, .1)], n=32); m.torus(glow('#50a0ff'), 0, 0, .1, .62, .02, 32, 5)

@model()
def workbench(m):
    table(m, 0, 0, 2.2, .9, .9, mat=PLANK); m.box(PLANK, 0, 0, .25, 2, .7, .05)
    m.box(IRONM, .8, -.35, .9, .15, .25, .15); m.box(BRONZE, -.5, 0, .9, .5, .3, .25, .02)
    for k in range(3): m.cyl(glow('#c8a060'), -.65 + k * .15, -.15, 1.03, .05, .01, n=12, rx=90)
    m.cyl(BRONZE, .1, .1, .9, .08, .3, .05, 12); m.torus(STEEL, .4, -.1, .92, .12, .02, 16, 5)
    for k in range(4): m.rod(STEEL, (.2 + k * .08, -.35, .91), (.25 + k * .08, -.15, .91), .012, n=5)
    m.box(PLANK, 0, .45, .9, 2.2, .05, .9)
    for k in range(7): m.box(IRONM if k % 2 else RAW, -.9 + k * .3, .41, 1.3, .04, .03, .3)

@model()
def stoveOut(m):
    with m.at(s=1.3): potbelly(m, 0, 0, 2.2)
    m.lathe(STEEL, [(0, 0), (.15, 0), (.17, .2), (0, .2)], .0, 0, 1.36, 12)

@model()
def griddle(m):
    m.box(M('metal', '#c0c0c0'), 0, 0, 0, 2.4, .9, .9, .03); m.box(IRONM, -.4, 0, .9, 1.4, .8, .04)
    r = random.Random(1)
    for i in range(8): m.cyl(plain(r.choice(['#c89050', '#7a4a24', '#e8e0c0'])), -.95 + (i % 4) * .35, -.18 + (i // 4) * .36, .94, .09, .02, n=10)
    for k in range(5): m.cyl(gloss('#e8e4dc'), .8, .1, .9 + k * .03, .14, .025, n=14)
    m.lathe(STEEL, [(0, 0), (.15, 0), (.16, .3), (0, .3)], .75, -.25, .9, 12)
    for s in (-1, 1): m.box(IRONM, s * 1.3, .5, 0, .06, .06, 2.5)
    m.sheet(sail('#b84a3a'), lambda u, v: ((u - .5) * 3, .6 - v * 1.8, 2.5 - v * .3 - .05 * math.sin(u * 3.14)), 8, 4, two=False, uvr=(0, 0, 3, 2))

@model()
def pump(m):
    m.box(PLANK, 0, 0, 0, 1.4, 1.4, .15)
    G = gloss('#2e4a3a')
    m.lathe(G, [(0, .15), (.14, .15), (.08, .3), (.07, 1.1), (.1, 1.2), (.08, 1.35), (0, 1.45)], n=12)
    m.tube(G, curve([(0, 0, 1.0), (0, -.25, 1.0), (0, -.4, .88)], 4), .04, 8)
    m.tube(G, curve([(0, .05, 1.3), (0, .3, 1.4), (0, .6, 1.1), (0, .7, .8)], 4), .025, 6)
    barrel(m, .9, -.6, 0, .9); barrel(m, -.95, -.4, 0, .9)

@model()
def trough(m):
    m.box(PLANK, 0, 0, .2, 2.6, .7, .08)
    for s in (-1, 1): m.box(PLANK, 0, s * .35, .2, 2.6, .06, .45); m.box(PLANK, s * 1.3, 0, .2, .06, .7, .45); m.box(TIMBER, s * 1, 0, 0, .12, .8, .2)
    m.box(M('pool'), 0, 0, .55, 2.5, .64, .02)

@model()
def hitch(m):
    for s in (-1, 1): m.rod(TIMBER, (s * 1.5, 0, -.2), (s * 1.5, 0, 1.2), .08, n=8)
    m.rod(TIMBER, (-1.7, 0, 1.05), (1.7, 0, 1.05), .06, n=8)

@model()
def keg(m):
    """A water cask left along the trail."""
    barrel(m, 0, 0, 0, .8); m.cyl(plain('#e8e0d0'), 0, 0, .3, .305, .12, n=14); m.box(cloth('#3a6aa0'), 0, 0, .72, .3, .3, .02, rz=30)

@model()
def spring(m):
    """A seep in the prairie, ringed with stones and green."""
    r = random.Random(3)
    m.cyl(M('pool'), 0, 0, .02, 3.2, .06, n=28)
    m.lathe(M('mud'), [(3.0, .1), (3.6, .25), (4.6, .0)], n=28, jit=.08)
    for i in range(14):
        a = i / 14 * 6.28; m.rock(STONE, math.cos(a) * 3.7, math.sin(a) * 3.7, .05, r.uniform(.25, .5), (1, 1, .6), i, 1)
    for i in range(26):
        a = r.uniform(0, 6.28); d = r.uniform(3.4, 4.6); c = V((math.cos(a) * d, math.sin(a) * d, .5)); b = r.uniform(0, 3)
        m.card(M('leaf', '#c0e090'), c, V((math.cos(b), math.sin(b), 0)) * .6, V((0, 0, .6)), LEAF['grass'])

@model()
def plow(m):
    """A walking plow; handles toward +Y."""
    m.beam(RAW, (0, .3, .55), (0, -1.6, .6), .1, .12)
    m.tube(IRONM, curve([(0, .1, .6), (0, .25, .3), (0, .1, .08), (0, -.3, .05)], 4), .05, 6)
    m.sheet(STEEL, lambda u, v: (.02 + u * .25 * v + .1 * v, -.3 + v * .6, .03 + u * .35 * (.3 + v)), 5, 6)
    for s in (-1, 1): m.tube(RAW, curve([(s * .05, 0, .4), (s * .2, .6, .75), (s * .3, 1.1, 1.0)], 4), .025, 6)
    m.rod(RAW, (-.22, .65, .78), (.22, .65, .78), .02, n=5)
    m.torus(IRONM, 0, -1.4, .15, .14, .02, 12, 4, ry=90); m.rod(IRONM, (0, -1.4, .15), (0, -1.4, .6), .02, n=4)

@model()
def furrows(m):
    m.sheet(M('sand', '#a08870'), lambda u, v: ((u - .5) * 12, (v - .5) * 24, .12 * abs(math.sin(u * 3.1416 * 16)) * min(1, min(u, 1 - u, v, 1 - v) * 12) - .02), 64, 12, two=False, uvr=(0, 0, 4, 8))

@model()
def buckStone(m):
    m.wall(M('adobe', '#f0d0a8', .5), [(-.5, -.2), (.5, -.2), (.5, .9), (.35, 1.15), (0, 1.25), (-.35, 1.15), (-.5, .9)], .22, b=.04)
    for k in range(3): m.box(plain('#4a3a2a'), 0, -.115, .85 - k * .16, .5 - k * .08 if k else .36, .01, .05)
    r = random.Random(5)
    for i in range(10):
        x = r.uniform(-.7, .7); y = r.uniform(-.6, -.25); m.rod(plain('#4a6a2a'), (x, y, 0), (x, y, .2), .008, n=3); m.ball(plain(r.choice(['#e8d040', '#e8e8f0', '#c060a0'])), x, y, .22, .04, (1, 1, .5), 1)

@model()
def adobeWall(m):
    r = random.Random(2)
    for j in range(6):
        n = 8 - j
        for i in range(n): m.box(ADOBE, -2 + i * .52 + (j % 2) * .25, 0, j * .26, .5, .3, .25, .02)
    for i in range(12): m.box(ADOBE, r.uniform(-2, 1), r.uniform(-2.2, -1), 0, .5, .3, .2, .02, rz=r.uniform(-10, 10))

@model()
def posts(m):
    for i in range(5):
        m.rod(TIMBER, (-3 + i * 1.5, 0, -.2), (-3 + i * 1.5, 0, 1.6 if i < 3 else 1.9), .08, n=7)
    for z in (.6, 1.2): m.rod(TIMBER, (-3, -.08, z), (0, -.08, z), .05, n=6)
    for i in range(4): m.rod(TIMBER, (1, -.8 - i * .18, .08), (3.5, -.9 - i * .18, .08), .07, n=6)

@model()
def treadmill(m):
    m.cyl(PLANK, 0, 0, .1, 3, .15, n=28)
    for k in range(24): a = k / 24 * 6.283; m.beam(TIMBER, (math.cos(a) * 1.6, math.sin(a) * 1.6, .27), (math.cos(a) * 3, math.sin(a) * 3, .27), .08, .05)
    m.cyl(TIMBER, 0, 0, 0, .2, 3, n=10); m.torus(IRONM, 0, 0, 2.6, 1.2, .08, 24, 5)
    for k in range(6): a = k * 1.047; m.rod(TIMBER, (0, 0, 2.6), (math.cos(a) * 1.2, math.sin(a) * 1.2, 2.6), .05, n=5)
    m.beam(TIMBER, (0, 0, 1.6), (2.6, 0, 1.3), .12)

@model()
def forge(m):
    m.box(BRICK, 0, .6, 0, 2, 1.4, .85, .03); m.box(EMBER, 0, .5, .85, 1.1, .8, .04)
    m.box(BRICK, 0, 1.2, .85, 2, .3, 2.2); m.box(IRONM, 0, .7, 2.0, 2.2, 1.5, 1.0, top=(.3, .3)); m.box(IRONM, 0, .7, 3, .6, .45, 3)
    m.fx('fire', 0, .5, .9, .8)
    # anvil
    m.cyl(BARK, 0, -1.0, 0, .3, .55, n=12)
    m.box(IRONM, 0, -1.0, .55, .4, .25, .08); m.box(IRONM, 0, -1.0, .63, .25, .14, .12); m.box(IRONM, 0, -1.0, .75, .55, .16, .12, .01)
    m.rod(IRONM, (.27, -1.0, .82), (.55, -1.0, .85), .06, .01, 8)
    barrel(m, 1.6, .4)
    # bellows
    with m.at(-1.6, .6, .8, 90): m.loft(HIDE, [(-.6, .04, .04, 0), (-.2, .3, .12, 0), (.4, .4, .2, 0), (.6, .2, .15, 0)], 12); m.box(TIMBER, 0, 0, -.8, .1, .1, .7)

@model()
def mailbox(m):
    G = gloss('#3a4a2e')
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(G, sx * .22, sy * .2, 0, .06, .06, .4)
    m.box(G, 0, 0, .4, .55, .5, .8, .02); m.cyl(G, -.275, 0, 1.2, .25, .55, n=16, ry=90)
    m.box(BLACK, 0, -.26, 1.15, .3, .02, .04); m.box(plain('#d8d0b8'), 0, -.255, .7, .25, .01, .2)

@model()
def recorder(m):
    m.cyl(WHITE, 0, 0, 0, .3, .1, .25, 16); m.cyl(CHROME, 0, 0, .1, .05, 1.0, n=10)
    m.ball(WHITE, 0, 0, 1.25, .2, sub=3); m.torus(glow('#ff5040'), 0, 0, 1.25, .2, .02, 20, 5)
    monitor(m, 0, -.12, .7, 0, .3, .2, '#ff8060', 20)

@model()
def ropeCoil(m):
    for k in range(5): m.torus(plain('#a08a60'), 0, 0, .04 + k * .06, .35 - k * .015, .035, 18, 6)

@model()
def signpost(m):
    m.box(TIMBER, 0, 0, -.3, .15, .15, 2.8)
    for k, a in enumerate((10, 160, 80)):
        with m.at(0, 0, 2.2 - k * .35, a): m.wall(plain('#d8d0b8'), [(0, -.12), (1.0, -.12), (1.15, 0), (1.0, .12), (0, .12)], .04, 0, -.1)

@model()
def flagpole(m):
    m.cyl(plain('#d8d8d0'), 0, 0, 0, .1, 12, .06, 10); m.ball(GOLD, 0, 0, 12.1, .15, sub=2); m.cyl(CONC, 0, 0, 0, .6, .4, .5, 12)
    f = lambda u, v: (.08 + u * 3, .18 * math.sin(u * 7) * u, 10.2 + v * 1.6)
    def shade(u, v):
        if u < .42 and v > .46: return (.15, .2, .5)
        return (.8, .15, .15) if int(v * 13) % 2 == 0 else (1, 1, 1)
    m.sheet(M('banner'), f, 20, 26, two=False, shade=shade, uvr=(0, 0, 3, 2))

@model()
def windsock(m):
    m.cyl(STEEL, 0, 0, 0, .06, 6, n=8)
    for k in range(5): m.cyl(plain('#e06020' if k % 2 == 0 else '#e8e8e0'), .1 + k * .5, 0, 5.8 - k * .08, .35 - k * .05, .5, .3 - k * .05, 12, ry=98, cap=False)

@model()
def pylon(m):
    """A striped racing pylon for the training circuit."""
    for k in range(10): m.cyl(plain('#c83a20' if k % 2 else '#e8e4d8'), 0, 0, k * 6, 4 - k * .33, 6, 4 - (k + 1) * .33, 4, smooth=False)
    m.ball(glow('#ffb040'), 0, 0, 61, 1.2, sub=2)

@model()
def wire(m):
    """Barbed wire on crossed stakes."""
    r = random.Random(1)
    for i in range(5):
        x = -3 + i * 1.5
        m.rod(TIMBER, (x, -.5, -.1), (x + .05, .4, 1.3), .04, n=5); m.rod(TIMBER, (x, .5, -.1), (x - .05, -.4, 1.3), .04, n=5)
    W = metal('#5a5048')
    for k in range(3):
        pts = [(-3.2 + t * .16, math.cos(t * .9 + k * 2) * (.45 - k * .08), .6 + math.sin(t * .9 + k * 2) * (.5 - k * .08) + k * .05) for t in range(41)]
        m.tube(W, pts, .012, 3, cap=False)
    for z in (.3, .9): m.tube(W, [(-3 + i * .75, .1 * (i % 2), z - .08 * (i % 2)) for i in range(9)], .01, 3, cap=False)

@model()
def hedgehog(m):
    for a in ((1, 1, 1), (-1, 1, 1), (1, -1, 1)):
        d = V(a).normalized() * 1.1; c = V((0, 0, .6)); m.beam(RUST, c - d, c + d, .12, .12)

@model()
def duckboard(m):
    for i in range(14): m.box(PLANK, 0, -2 + i * .3, .05, 1.0, .2, .04)
    for s in (-1, 1): m.box(TIMBER, s * .35, 0, 0, .08, 4.2, .06)

@model()
def haybale(m):
    H = M('stubble', '#e0c080', .5)
    for x, y, z, a in ((0, 0, 0, 0), (1.1, .1, 0, 8), (.5, 0, .5, -5), (.2, .7, 0, 80)):
        m.box(H, x, y, z, 1.0, .5, .5, .05, rz=a)

@model()
def pots(m):
    r = random.Random(8)
    for i in range(7):
        s = r.uniform(1.5, 3.5); c = r.choice(['#a0603a', '#8a4a2a', '#3a6a7a', '#b08050'])
        m.lathe(gloss(c) if i % 3 == 2 else plain(c), [(0, 0), (.07, 0), (.13, .1), (.12, .2), (.06, .27), (.08, .3), (0, .28)], r.uniform(-.8, .8), r.uniform(-.5, .5), 0, 14, s=s)

@model()
def awning(m):
    """Striped cloth slung across an alley."""
    m.sheet(sail(), lambda u, v: ((u - .5) * 12, (v - .5) * 5, 5.5 - 1.0 * math.sin(u * 3.1416) - .3 * math.sin(v * 3.1416)), 24, 4, two=False, uvr=(0, 0, 8, 4),
            shade=lambda u, v: (1, .45, .3) if int(u * 12) % 2 else (1, .95, .85))

@model()
def rubbleHeap(m):
    r = random.Random(4)
    for i in range(9): m.rock(STONE, r.uniform(-1.5, 1.5), r.uniform(-1, 1), .1, r.uniform(.4, .9), (1, 1, .8), i, 2)

@model()
def brush(m):
    """A tangle of cut brush."""
    r = random.Random(6)
    for i in range(16):
        a = r.uniform(0, 6.28); p = V((r.uniform(-1, 1), r.uniform(-.6, .6), .1)); d = V((math.cos(a), math.sin(a), r.uniform(.2, .8)))
        m.tube(BARK, [p, p + d * .8, p + d * 1.6 + rv(r, .3)], [.05, .03, .01], 5, cap=False)
    canopy(m, (0, 0, .6), 1.3, 14, 'small', r, .7, .5, '#b0a070')

# hand props: grip at the origin, pointing +Z in Blender (+Y in game)
@model(0, False)
def foil(m):
    m.rod(HIDE, (0, 0, -.1), (0, 0, .06), .016, n=6); m.ball(STEEL, 0, 0, -.11, .022, sub=1)
    m.lathe(STEEL, [(0, .04), (.06, .07), (.065, .08), (0, .07)], n=14)
    m.rod(SILVER, (0, 0, .07), (0, 0, 1.0), .008, .004, 4); m.ball(BLACK, 0, 0, 1.0, .012, sub=1)

@model(0, False)
def staff(m):
    m.tube(RAW, [(0, 0, -.7), (.01, 0, 0), (-.01, .01, .6), (0, 0, 1.1)], [.022, .025, .026, .03], 7)
    m.cyl(HIDE, 0, 0, -.1, .03, .2, n=7)

@model(0, False)
def accordion(m):
    for s in (-1, 1): m.cbox(gloss('#7a1a1a'), s * .2, 0, 0, .08, .2, .38, b=.015)
    for k in range(9): m.cbox(plain('#1a1a1a' if k % 2 else '#8a8070'), -.14 + k * .035, 0, 0, .03, .18 + (k % 2) * .02, .34 + (k % 2) * .02)
    m.cbox(plain('#e8e4d8'), .245, -.05, 0, .01, .06, .3)

@model(0, False)
def goose(m):
    """A goose on the wing; the body only. Wings are separate so they can beat."""
    B = plain('#5a5048')
    m.loft(B, [(-.5, .02, .02, .02), (-.25, .03, .03, 0), (-.1, .1, .09, 0), (.1, .11, .1, 0), (.35, .04, .02, 0)], 8)
    m.ball(plain('#1a1a1a'), 0, -.52, .03, .045, (1, 1.5, 1), 1)

@model(0, False)
def wing(m):
    m.sheet(M('sail', '#6a6058'), lambda u, v: (u * .8, -.12 + v * .3 * (1 - u * .7) + u * .15, .05 * math.sin(u * 3)), 5, 2, two=False)
