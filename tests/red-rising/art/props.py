# Furniture and hand props. The same builders furnish the baked interiors.
from reg import *


def chair(m, x=0, y=0, rz=0, mat=WOOD, seat='#7a2a24', high=1.1):
    """Seat faces -Y; a sitter's root goes at the origin."""
    with m.at(x, y, 0, rz):
        m.box(mat, 0, 0, .42, .52, .5, .06, .015); m.box(M('brocade', seat), 0, -.01, .48, .46, .44, .06, .025)
        for sx in (-1, 1):
            m.box(mat, sx * .23, -.22, 0, .05, .05, .44); m.box(mat, sx * .23, .23, 0, .05, .05, high)
            m.box(mat, sx * .27, 0, .68, .05, .46, .04, .01); m.box(mat, sx * .25, -.2, .46, .04, .04, .24)
        m.box(mat, 0, .24, .6, .44, .04, high - .62, .01); m.box(M('brocade', seat), 0, .215, .68, .32, .03, high - .8)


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


def roast(m, x, y, z, rz=0):
    with m.at(x, y, z, rz):
        m.lathe(SILVER, [(0, 0), (.14, 0), (.2, .02), (.19, .025), (0, .01)], n=20, s=(1.4, 1, 1))
        m.ball(gloss('#6a3414'), 0, 0, .07, .1, (1.6, 1, .75), 3, jit=.1, seed=3)
        for i in range(8):
            a = i * .785; m.ball(plain('#a86a2a' if i % 2 else '#4a5a24'), math.cos(a) * .2, math.sin(a) * .13, .035, .028, sub=1)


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


def hearth(m, x, y, rz=0, w=2.4, h=1.6, H=4, mat=ASHLAR, fire=1.0, i=14):
    """Fireplace against a wall; opens toward -Y."""
    with m.at(x, y, 0, rz):
        d = .9
        for s in (-1, 1): m.box(mat, s * (w / 2 + .3), -d / 2, 0, .6, d, h, .03)
        m.box(mat, 0, -d / 2 - .05, h, w + 1.5, d + .2, .5, .04)
        m.box(mat, 0, -d / 2 - .1, h + .5, w + 1.8, d + .35, .15, .03)
        if H > h + .7: m.box(mat, 0, -d / 2 + .1, h + .65, w + 1.0, d - .2, H - h - .65, top=(.7, .8))
        m.box(M('rubble', '#3a302c', .6), 0, -.05, 0, w, .1, h)
        for s in (-1, 1): m.box(M('rubble', '#3a302c', .6), s * (w / 2 - .01), -d / 2, 0, .03, d * .95, h)
        m.box(mat, 0, -d - .3, 0, w + 1.6, .8, .12, .02)
        m.box(plain('#1a1412'), 0, -d / 2, 0, w, d, .05)
        r = random.Random(int(w * 10)); L = min(w * .28, .8)
        for s in (-1, 1):
            m.rod(IRONM, (s * L * .7, -d + .15, .05), (s * L * .7, -d + .15, .4), .025, n=6); m.ball(BRONZE, s * L * .7, -d + .15, .42, .045, sub=1)
            m.rod(IRONM, (s * L * .7, -d + .15, .13), (s * L * .7, -.15, .13), .02, n=5)
        char = M('bark', '#4a3a30') if fire else plain('#2a2624')
        for k, (oy, oz, tw) in enumerate(((-.12, .2, .05), (.12, .2, -.06), (0, .31, .12), (.02, .27, -.3))):
            m.rod(char, (-L, -d / 2 + oy - tw * .3, oz), (L, -d / 2 + oy + tw * .3, oz + .03), .07, .06, 8, jit=.15)
        m.ball(plain('#2a2422'), 0, -d / 2, .05, L * 1.1, (1, .45 / max(L, .5) * .8, .1), 2)
        for k in range(22 if fire else 5):
            m.ball(glow(r.choice(['#a02808', '#c84010', '#701808'])) if fire else glow('#401008'), r.uniform(-L, L), -d / 2 + r.uniform(-.22, .22), .1, r.uniform(.025, .05), (1.3, 1, .6), 1)
        if fire:
            m.fx('fire', 0, -d / 2, .2, fire * min(1.6, w / 1.8))
            if m.grid: m.light(0, -d - .5, .9, '#ff8a3a', i, .35, True, True)
        m.solid(0, -d / 2, w + 1.4, d + .4)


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


def bed(m, x, y, rz=0, c='#6a3030', w=1.2, furs=True):
    with m.at(x, y, 0, rz):
        m.box(WOOD, 0, 0, .2, w, 2.1, .2, .02); m.box(cloth('#c8c0b0'), 0, 0, .4, w - .08, 2.0, .16, .05, seg=2)
        m.box(WOOD, 0, 1.05, 0, w + .1, .08, 1.2, .02); m.box(WOOD, 0, -1.05, 0, w + .1, .08, .7, .02)
        m.box(cloth(c), 0, -.3, .5, w + .04, 1.5, .12, .05, seg=2)
        m.box(cloth('#d8d0c0'), 0, .75, .55, w * .7, .4, .14, .06, seg=2)
        if furs: pelt(m, 0, -.6, w + .1, .9, .62, '#7a6a58', .05, drop=.15)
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


def banner(m, x, y, z, w=1.2, h=3.5, c='#8a1a1a', c2='#c8a040', rz=0, tatter=0, seed=0):
    r = random.Random(seed); ph = r.uniform(0, 6)
    with m.at(x, y, z, rz):
        def f(u, v):
            cut = tatter * (noise.noise(V((u * 5, seed, 0))) + .5) * .8
            return ((u - .5) * w, .06 * math.sin(u * 9 + ph) * (.3 + v), -(h - cut) * v)
        m.sheet(M('banner', c), f, 8, 8, two=False, uvr=(0, 0, w, h))
        def patch(u0, u1, v0, v1, nu=1, nv=6, fn=None):
            def g(u, v):
                U_, V_ = fn(u, v) if fn else (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v)
                p = f(U_, V_); return (p[0], p[1] - .025, p[2])
            m.sheet(M('banner', c2), g, nu, nv, two=False)
        patch(.08, .14, .03, .9); patch(.86, .92, .03, .9); patch(.08, .92, .05, .08, 6, 1)
        # a ring over a lozenge
        asp = w / h
        patch(0, 0, 0, 0, 16, 1, lambda u, v: (.5 + math.cos(u * 6.283) * (.16 + .07 * v), .3 + math.sin(u * 6.283) * (.16 + .07 * v) * asp))
        patch(0, 0, 0, 0, 2, 4, lambda u, v: (.5 + (u - .5) * .36 * (1 - abs(v * 2 - 1)) + (u - .5) * .01, .3 + .3 * asp + v * .3))
        m.rod(WOOD, (-w / 2 - .1, 0, 0), (w / 2 + .1, 0, 0), .03, n=6)


def lamp(m, x, y, z, c='#ffb060', i=8, live=False, drop=1.0):
    m.rod(IRONM, (x, y, z + .2), (x, y, z + drop), .012, n=4)
    m.lathe(BRONZE, [(.05, .25), (.25, .08), (.27, .05)], x, y, z, 14)
    m.ball(glow(c), x, y, z + .05, .09, sub=1)
    if m.grid: m.light(x, y, z - .15, c, i, .15, live)


def chandelier(m, x, y, z, R=1.2, i=20, drop=4):
    m.torus(IRONM, x, y, z, R, .05, 24, 5)
    for k in range(8):
        a = k * .785; candle(m, x + math.cos(a) * R, y + math.sin(a) * R, z, False)
        if k % 2 == 0: m.rod(IRONM, (x + math.cos(a) * R, y + math.sin(a) * R, z), (x, y, z + 1.5), .015, n=4)
    m.rod(IRONM, (x, y, z + 1.5), (x, y, z + drop), .03, n=4)
    if m.grid: m.light(x, y, z - .2, '#ffa050', i, .6, True)


# ---- standalone
@model()
def standard(m):
    """House banner on a pole."""
    m.cyl(WOOD, 0, 0, 0, .05, 5.5, .04, 8); m.ball(GOLD, 0, 0, 5.55, .1, sub=1); m.cyl(ASHLAR, 0, 0, 0, .3, .3, .2, 8)
    banner(m, 0, -.08, 5.2, 1.1, 2.6, '#ffffff', '#e8c060')
@model()
def brazier(m):
    for i in range(3):
        a = i * 2.09; m.rod(IRONM, (math.cos(a) * .4, math.sin(a) * .4, 0), (math.cos(a) * .2, math.sin(a) * .2, .9), .03, n=5)
    m.lathe(IRONM, [(0, .8), (.25, .85), (.45, 1.1), (.42, 1.1), (0, .95)], n=14); m.cyl(EMBER, 0, 0, 1.0, .36, .05, n=12); m.fx('fire', 0, 0, 1.05, .8)
@model()
def barrels(m): barrel(m, 0, 0); barrel(m, .8, .2); barrel(m, .35, .1, .9, .9)
@model()
def crates(m): crate(m, 0, 0); crate(m, .95, .1, 0, .7, 15); crate(m, .1, 0, .8, .6, -10)
@model()
def sacks(m):
    for i, (x, y, z) in enumerate(((0, 0, 0), (.7, .1, 0), (.3, .6, 0), (.35, .25, .35))): sack(m, x, y, z, i * 40)
@model()
def stall(m):
    table(m, 0, 0, 3, 1.2, .9, mat=PLANK)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(TIMBER, sx * 1.5, sy * .7, 0, .1, .1, 2.6 if sy > 0 else 2.2)
    m.sheet(M('banner', '#8a4a2a'), lambda u, v: ((u - .5) * 3.4, (v - .5) * 2, 2.2 + v * .5 - .08 * math.sin(u * 3.14)), 6, 4, two=False)
    r = random.Random(2)
    for i in range(14): m.ball(plain(r.choice(['#a86a30', '#7a8a40', '#8a3a2a'])), r.uniform(-1.3, 1.3), r.uniform(-.4, .4), .97, .08, sub=1)
@model()
def woodpile(m):
    for j in range(4):
        for i in range(7 - j): m.rod(BARK, ((i - 3 + j / 2) * .26, -.5, .13 + j * .22), ((i - 3 + j / 2) * .26, .5, .13 + j * .22), .12, n=7)
@model()
def cart(m):
    m.box(PLANK, 0, 0, .7, 1.6, 2.6, .1)
    for s in (-1, 1):
        m.box(PLANK, s * .8, 0, .8, .06, 2.6, .4); m.torus(WOOD, s * .95, .2, .6, .58, .05, 18, 5, ry=90)
        for k in range(4): m.cbox(WOOD, s * .95, .2, .6, .04, .05, 1.15, rx=k * 45)
        m.rod(WOOD, (s * .5, -1.3, .75), (s * .4, -2.8, .3), .04)
    sack(m, 0, 0, .8); sack(m, .2, .7, .8, 30)
@model()
def well(m):
    m.lathe(RUBBLE, [(1.1, 0), (1.1, .9), (.8, .9), (.8, .2)], n=14)
    for s in (-1, 1): m.box(TIMBER, s, 0, 0, .15, .15, 2.4)
    m.gable(SLATE, 0, 0, 2.4, 1.8, 2.4, .8, .2, .1, rz=90); m.rod(WOOD, (-1, 0, 1.8), (1, 0, 1.8), .08)
@model()
def supplies(m):
    sack(m, 0, 0, 0, 0, '#8a7a60'); sack(m, .6, .2, 0, 50, '#7a6a58'); m.box(cloth('#a03a2a'), .2, -.5, 0, .5, .35, .3, .05)
@model()
def mapTable(m):
    crate(m, 0, 0, 0, .7); m.box(plain('#d8ccb0'), 0, 0, .7, .8, .6, .01, rz=10); m.box(plain('#6a7a90'), .05, 0, .712, .5, .02, .005, rz=30)
@model()
def marker(m):
    """Route flag."""
    m.rod(WOOD, (0, 0, -.3), (0, 0, 2.2), .02, n=5)
    m.sheet(M('banner', '#d83a20'), lambda u, v: (u * .6, .05 * math.sin(u * 5), 2.0 + (v - .5) * .35 * (1 - u * .8)), 5, 2, two=False)


# hand props, grip at origin, pointing +Z in Blender (= +Y in game) unless noted
@model(0, False)
def orb(m): m.ball(GOLD, 0, 0, 0, .09, sub=2)
@model(0, False)
def knife(m): m.rod(HIDE, (0, 0, -.08), (0, 0, .06), .018, n=6); m.box(IRONM, 0, 0, .06, .1, .03, .02); m.spike(STEEL, (0, 0, .07), (0, 0, .45), .03, 4, .25)
@model(0, False)
def cup(m): tankard(m, 0, 0, -.06)


# ---- arms. The grip is at the origin and the blade runs along +Z; its edge faces -Y.
def grip(m, L=.2, mat=HIDE, wrap=None):
    m.rod(mat, (0, 0, -L / 2), (0, 0, L / 2), .02, n=8)
    for i in range(5): m.torus(wrap or DARK, 0, 0, -L / 2 + .03 + i * (L - .06) / 4, .021, .005, 8, 3)


def sling(m, mat=STEEL, s=1):
    """The slingBlade: a straight shank that hooks forward like a question mark."""
    with m.at(s=s):
        grip(m, .34, M('leather', '#4a2a1a'), IRONM); m.ball(IRONM, 0, 0, -.19, .03, sub=1)
        pts = curve([(0, 0, .17), (0, .01, .45), (0, .05, .66), (0, .0, .84), (0, -.16, .95), (0, -.36, .94), (0, -.52, .82)], 5)
        n = len(pts)
        m.tube(mat, pts, [.022 + .03 * math.sin(min(1, i / n * 1.1) * 3.14) ** .7 * (1 if i < n - 4 else (n - i) / 4) + .002 for i in range(n)], 4, False, .18, up=(1, 0, 0))
        m.rod(IRONM, (0, 0, .15), (0, 0, .22), .03, n=8)


@model(0, False)
def slingBlade(m): sling(m)
@model(0, False)
def sword(m):
    grip(m, .22); m.ball(BRONZE, 0, 0, -.13, .03, sub=1); m.box(BRONZE, 0, 0, .11, .04, .24, .035, .01)
    m.tube(STEEL, [(0, 0, .14), (0, 0, .8), (0, 0, .98)], [.035, .028, .001], 4, False, .2, up=(1, 0, 0))
@model(0, False)
def ionBlade(m):
    grip(m, .22, DARK, STEEL); m.box(STEEL, 0, 0, .11, .05, .18, .04, .01)
    m.tube(STEEL, [(0, 0, .15), (0, 0, .85), (0, 0, 1.0)], [.03, .026, .001], 4, False, .25, up=(1, 0, 0))
    m.tube(glow('#60b0ff'), [(0, -.03, .16), (0, -.027, .85), (0, 0, 1.0)], [.008, .007, .001], 4)
@model(0, False)
def razor(m):
    """A razor held rigid: a long, slender, faintly iridescent blade."""
    grip(m, .24, M('leather', '#1a1a1a'), GOLD); m.ball(GOLD, 0, 0, -.14, .028, sub=1); m.cyl(GOLD, 0, 0, .12, .045, .03, .03, 10)
    m.tube(SILVER, [(0, 0, .15), (0, 0, 1.2), (0, 0, 1.4)], [.018, .014, .001], 4, False, .35, up=(1, 0, 0))
    m.tube(glow('#c8a0ff'), [(0, -.017, .2), (0, -.013, 1.2), (0, 0, 1.4)], [.005, .004, .001], 3)
@model(0, False)
def club(m):
    m.tube(BARK, [(0, 0, -.12), (0, 0, .3), (.01, 0, .6), (0, .01, .8)], [.025, .035, .06, .05], 7, jit=.15)
    for i in range(5): m.ball(BARK, math.cos(i * 2.4) * .05, math.sin(i * 2.4) * .05, .5 + i * .06, .025, sub=1)
@model(0, False)
def axe(m):
    m.rod(WOOD, (0, 0, -.3), (0, 0, 1.1), .028, n=8)
    for s in (-1, 1): m.side(STEEL, [(0, .85), (s * .15, .8), (s * .32, .68), (s * .36, .92), (s * .32, 1.16), (s * .15, 1.04), (0, 1.0)][::s], .03)
    m.spike(STEEL, (0, 0, 1.1), (0, 0, 1.3), .03)
@model(0, False)
def spear(m):
    m.rod(WOOD, (0, 0, -.9), (0, 0, 1.3), .022, n=6); m.spike(STEEL, (0, 0, 1.28), (0, 0, 1.65), .045, 4, .35)
    m.cyl(BRONZE, 0, 0, 1.22, .03, .08, n=8)
@model(0, False)
def pulseSpear(m):
    m.rod(GOLD, (0, 0, -.9), (0, 0, 1.3), .025, n=8); m.spike(glow('#ffd060'), (0, 0, 1.28), (0, 0, 1.8), .06, 4, .4)
    for z in (1.1, 1.2): m.torus(glow('#ffd060'), 0, 0, z, .05, .012, 10, 4)
@model(0, False)
def pike(m):
    """A Gray's stun pike."""
    m.rod(DARK, (0, 0, -.5), (0, 0, 1.0), .022, n=6); m.cyl(STEEL, 0, 0, .95, .035, .15, n=8)
    for s in (-1, 1): m.rod(STEEL, (0, s * .03, 1.1), (0, s * .03, 1.25), .008, n=4)
    m.ball(glow('#60c0ff'), 0, 0, 1.22, .03, sub=1)
@model(0, False)
def shield(m):
    m.cyl(BRONZE, 0, 0, -.03, .45, .06, .4, 20); m.torus(GOLD, 0, 0, 0, .45, .03, 20, 4); m.ball(GOLD, 0, 0, .04, .12, (1, 1, .6), 2)
@model(0, False)
def scanner(m):
    m.box(gloss('#c8a020'), 0, 0, -.05, .1, .16, .2, .02); m.box(glow('#60ff90'), 0, -.085, .05, .07, .01, .07)
@model(0, False)
def cube(m):
    cols = ['#ff4060', '#40c0ff', '#ffc040', '#60ff90', '#c060ff']
    for i in range(27):
        x, y, z = i % 3 - 1, i // 3 % 3 - 1, i // 9 - 1
        m.cbox(glow(cols[(i * 7) % 5]) if i % 4 == 0 else gloss(cols[i % 5]), x * .05, y * .05, z * .05, .045, .045, .045, b=.005)
