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
        if not m.grid:
            with m.detail(): m.torus(IRONM, 0, 0, .45, .375, .012, 14, 3); m.torus(TIMBER, 0, 0, .9, .29, .025, 14, 3)


def crate(m, x, y, z=0, s=.8, rz=0):
    with m.at(x, y, z, rz, s=s):
        m.box(PLANK, 0, 0, 0, 1, 1, 1, .02)
        for k in (-1, 1):
            for j in (-1, 1): m.box(TIMBER, k * .47, j * .47, 0, .1, .1, 1)
            m.box(TIMBER, 0, k * .5, .45, 1, .04, .12)
            if not m.grid:
                with m.detail():
                    m.beam(TIMBER, (k * .51, -.42, .08), (k * .51, .42, .92), .03, .1)
                    for j in (-1, 1): m.box(IRONM, k * .47, j * .47, .96, .12, .12, .06)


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


def radio(m, x, y, z, rz=0):
    """Carved wood inlaid with silver and bone."""
    with m.at(x, y, z, rz):
        m.box(WOOD, 0, 0, 0, .6, .3, .4, .03); m.wall(WOOD, [(-.3, 0), (.3, 0), (.2, .12), (0, .16), (-.2, .12)], .3, 0, 0, .4)
        m.wall(cloth('#b8a888'), [(-.2, 0), (.2, 0), (.2, .18), (0, .3), (-.2, .18)], .02, 0, -.155, .14)
        for k in range(5): m.box(SILVER, (k - 2) * .08, -.17, .14, .012, .01, .2)
        for s in (-1, 1): m.cyl(plain('#e8e0cc'), s * .15, -.15, .07, .03, .03, n=10, rx=90)
        m.box(glow('#c88a40'), 0, -.155, .06, .14, .01, .03)


def ansible(m, x, y, z, rz=0):
    with m.at(x, y, z, rz):
        m.box(M('leather', '#2a2420'), 0, 0, 0, .5, .36, .1, .015)
        m.box(DARK, 0, -.03, .1, .42, .24, .01)
        for i in range(8):
            for j in range(3): m.box(plain('#c8c4b8'), -.17 + i * .048, -.11 + j * .05, .11, .035, .035, .012)
        with m.at(0, .16, .1, rx=-15):
            m.box(M('leather', '#2a2420'), 0, 0, 0, .5, .04, .34, .01); m.box(glow('#3a8a80'), 0, -.025, .05, .4, .01, .24)
            for k in range(4): m.box(glow('#c0fff0'), -.04 * (k % 2), -.032, .23 - k * .045, .3 - .05 * (k % 3), .005, .015)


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
    """Domain banner on a pole."""
    m.cyl(WOOD, 0, 0, 0, .05, 5.5, .04, 8); m.ball(GOLD, 0, 0, 5.55, .1, sub=1); m.cyl(ASHLAR, 0, 0, 0, .3, .3, .2, 8)
    banner(m, 0, -.08, 5.2, 1.1, 2.6, '#ffffff', '#e8c060')
@model(0, False)
def pennant(m):
    m.cyl(WOOD, 0, 0, 0, .04, 6, .03, 6)
    m.sheet(M('banner', '#e8b020'), lambda u, v: (u * 1.8, .1 * math.sin(u * 6), 5.6 + (v - .5) * .8 * (1 - u)), 8, 2, two=False)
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
    with m.detail():
        # valance, baskets of goods and wares hung from the beam
        m.sheet(M('banner', '#a8843a'), lambda u, v: ((u - .5) * 3.4, -1.0, 2.2 - v * (.22 + .08 * abs(math.sin(u * 25)))), 32, 1, two=False)
        m.rod(TIMBER, (-1.5, -.7, 2.1), (1.5, -.7, 2.1), .04, n=6)
        for i in range(3):
            x = -1 + i; m.lathe(M('stubble', '#c8a870', .3), [(0, 0), (.2, 0), (.28, .18), (.26, .18), (0, .1)], x, .25, .9, 10)
            for k in range(5): m.ball(plain(['#a86a30', '#7a8a40', '#8a3a2a'][i]), x + math.cos(k * 1.3) * .12, .25 + math.sin(k * 1.3) * .12, 1.08, .08, sub=1)
        for i in range(5):
            x = -1.2 + i * .6; m.rod(plain('#8a7a60'), (x, -.7, 2.1), (x, -.7, 1.85), .008, n=3); m.ball(plain(['#8a5a30', '#6a6a30', '#a08050'][i % 3]), x, -.7, 1.75, .08, (1, 1, 1.6), 1)
        crate(m, -1.0, .1, 0, .55, 10); sack(m, .9, 0, 0, 20)
@model()
def woodpile(m):
    for j in range(4):
        for i in range(7 - j): m.rod(BARK, ((i - 3 + j / 2) * .26, -.5, .13 + j * .22), ((i - 3 + j / 2) * .26, .5, .13 + j * .22), .12, n=7)
@model()
def chopBlock(m):
    m.cyl(BARK, 0, 0, 0, .35, .55, .32, 12); m.cyl(RAW, 0, 0, .55, .3, .01, n=12)
    m.rod(RAW, (0, 0, .6), (.3, -.3, 1.2), .02, n=5); m.box(STEEL, 0, 0, .52, .04, .18, .14, rz=45)
@model()
def noticeBoard(m):
    for s in (-1, 1): m.box(TIMBER, s * .7, 0, 0, .12, .12, 2.4)
    m.box(PLANK, 0, 0, 1.0, 1.6, .08, 1.1); m.box(plain('#d8d0b8'), 0, -.05, 1.15, .6, .01, .8); m.cyl(plain('#8a1010'), .15, -.06, 1.3, .06, .01, n=10, rx=90)
    m.gable(SLATE, 0, 0, 2.3, .8, 1.9, .4, .1, .06, rz=90)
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
def hoard(m):
    chest(m, 0, 0); r = random.Random(1)
    m.ball(GOLD, 0, 0, .65, .4, (1.2, .6, .4), 2, jit=.3)
    for i in range(16): m.ball(gloss(r.choice(['#c01030', '#20a060', '#3060d0'])), r.uniform(-.4, .4), r.uniform(-.2, .2), .78, .04, sub=1)
@model()
def supplies(m):
    sack(m, 0, 0, 0, 0, '#8a7a60'); sack(m, .6, .2, 0, 50, '#7a6a58'); m.box(cloth('#a03a2a'), .2, -.5, 0, .5, .35, .3, .05)
@model()
def transmitter(m):
    table(m, 0, 0, 1.8, .8)
    m.box(PLATE, 0, .1, .78, 1.4, .5, .7, .03)
    for i in range(4): m.cyl(glow('#ffb050') if i % 2 else COLD, -.5 + i * .33, -.15, 1.25, .09, .02, n=14, rx=90); m.cyl(EBONY, -.5 + i * .33, -.15, .98, .05, .05, n=10, rx=90)
    m.rod(IRONM, (.6, .3, 1.4), (.6, .3, 4), .02)
@model()
def mapTable(m):
    crate(m, 0, 0, 0, .7); m.box(plain('#d8ccb0'), 0, 0, .7, .8, .6, .01, rz=10); m.box(plain('#6a7a90'), .05, 0, .712, .5, .02, .005, rz=30)
@model(.5, False)
def ansibleCase(m): table(m, 0, 0, .8, .6); ansible(m, 0, 0, .78)
@model()
def sleeper(m):
    # a figure of ice lying on its back, arms folded
    I = M('ice', '#d8e8f8')
    m.loft(I, [(-.95, .08, .06, .08), (-.8, .14, .09, .1), (-.4, .17, .1, .11), (0, .2, .12, .13), (.35, .23, .14, .15), (.55, .25, .12, .13), (.65, .1, .08, .12)], 12)
    m.ball(I, 0, .8, .15, .12, (.9, 1.15, 1), 2)
    for s in (-1, 1):
        m.tube(I, [(s * .25, .52, .13), (s * .3, .25, .12), (s * .05, .3, .28)], [.07, .06, .05], 8)
        m.ball(I, s * .08, -.98, .14, .07, (.8, .8, 1.5), 1)
    m.ball(SNOW, 0, -.1, -.05, .7, (.8, 1.8, .2), 2, jit=.2)
@model()
def marker(m):
    """Route flag."""
    m.rod(WOOD, (0, 0, -.3), (0, 0, 2.2), .02, n=5)
    m.sheet(M('banner', '#d83a20'), lambda u, v: (u * .6, .05 * math.sin(u * 5), 2.0 + (v - .5) * .35 * (1 - u * .8)), 5, 2, two=False)


# hand props, grip at origin, pointing +Z in Blender (= +Y in game) unless noted
@model(0, False)
def gossiwor(m):
    # a long curved horn of bound wood and brass, rising from the mouth
    pts = curve([(0, 0, 0), (0, -.3, -.1), (0, -.7, 0), (0, -1.0, .35), (0, -1.15, .75)], 5)
    m.tube(BRONZE, pts, taper(len(pts), .025, .09, 1.4), 10, cap=False)
    for i in (4, 9, 14, 18):
        a, b = V(pts[i]), V(pts[i + 1]); r = .025 + .065 * (i / 20) ** 1.4
        m.rod(BRONZE, a, a.lerp(b, .5), r + .008, r + .01, 10)
    d = (V(pts[-1]) - V(pts[-3])).normalized(); e = V(pts[-1])
    m.tube(GOLD, [e - d * .05, e + d * .1, e + d * .22, e + d * .3], [.09, .12, .19, .27], 14, cap=False)
    m.tube(DARK, [e + d * .3, e + d * .18, e], [.26, .15, .07], 14, cap=False)
    m.sheet(M('banner', '#a02020'), lambda u, v: (0, -.35 - u * .45, -.1 - v * .4 * (1 - abs(u - .5))), 4, 3, two=False)
@model(0, False)
def orb(m): m.ball(GOLD, 0, 0, 0, .09, sub=2)
@model(0, False)
def gun(m):
    # points along +Z in Blender (+Y in game) like the other hand props
    with m.at(rx=-90):
        m.box(WOOD, 0, .15, -.04, .05, .5, .1, .01); m.rod(IRONM, (0, -.05, .03), (0, -.9, .03), .022, n=8); m.rod(WOOD, (0, -.05, 0), (0, -.6, 0), .03, n=6)
@model(0, False)
def knife(m): m.rod(HIDE, (0, 0, -.08), (0, 0, .06), .018, n=6); m.box(IRONM, 0, 0, .06, .1, .03, .02); m.spike(STEEL, (0, 0, .07), (0, 0, .45), .03, 4, .25)
@model(0, False)
def cup(m): tankard(m, 0, 0, -.06)
@model(0, False)
def bundle(m): m.ball(fur('#8a7860'), 0, 0, 0, .22, (1.3, .8, .8), 2, jit=.15)
@model(0, False)
def burden(m):
    m.loft(cloth('#6a6864'), [(-.85, .05, .05, 0), (-.75, .16, .13, 0), (-.4, .2, .15, .02), (0, .24, .17, .05), (.4, .24, .17, .02), (.7, .17, .14, 0), (.85, .05, .05, 0)], 12)
    for y in (-.5, .1, .5): m.torus(HIDE, 0, y, .02, .21 if y < 0 else .24, .015, 12, 4, rx=90, s=(1, .75, 1))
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


@model(0, False)
def bedroll(m): cover(m, fur('#8a7660'), fur('#b0a088'))
@model(0, False)
def blanket(m): cover(m, cloth('#6e6258'), cloth('#b8b0a0'), .1)
@model(0, False)
def plankLoad(m):
    for i in range(3): m.box(RAW, 0, 0, i * .06, .3, 2.2, .05)
