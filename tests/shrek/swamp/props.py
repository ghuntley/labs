"""Handmade props for the swamp sets, and the pack of movable models."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *

BK = M('bark', '#d0c8b8')
RW = M('wood_rough', '#d8d0c4', var=.12)


def bucket(s, k=1.0):
    with s.at(s=k):
        s.lathe(PLANK, [(0, 0), (.16, 0), (.22, .36), (.19, .36), (.15, .04), (0, .04)], n=12)
        for y, r in ((.07, .175), (.28, .21)): s.lathe(IRON, [(r, y), (r + .008, y + .035)], n=12)
        s.tube(IRON, [(math.cos(a) * .22, .34 + math.sin(a) * .2, 0) for a in [PI * i / 8 for i in range(9)]], .01, 4)


def easel(s):
    for sg in (-1, 1): log(s, RW, (sg * .6, 0, .2), (sg * .1, 2.4, 0), .05, 6)
    log(s, RW, (0, 0, -.8), (0, 2.3, 0), .05, 6)
    s.box(RW, 0, .95, .2, 1.3, .08, .16)
    with s.at(0, 1.02, .16, rx=-.1):
        for i in range(4): plank(s, RW, -.45 + i * .3, 0, 0, .29, 1.1, .05, 1.5)


def ogre_sign(s, text, w=1.5, h=1.0):
    log(s, BK, (0, -.3, -.08), (.05, 2.3, -.08), .09, 7)
    with s.at(0, 1.2, 0, rz=jit(.08)):
        for i in range(5): plank(s, RW, -.6 + i * .3, jit(.05), 0, .3, h + jit(.1), .06, 2)
        s.sign(text, 0, h / 2, .05, w * .9, h * .85, style='ogre')


def ogre_chair(s, cush=True):
    """Overstuffed armchair of logs and patchwork. Seat at 0.55."""
    for sx in (-1, 1):
        for sz in (-1, 1): log(s, BK, (sx * .6, 0, sz * .5), (sx * .6, 1.0 if sz > 0 else 1.9, sz * .5), .1, 7)
        log(s, BK, (sx * .62, .95, -.55), (sx * .62, .95, .65), .11, 7)
    log(s, BK, (-.7, 1.85, -.52), (.7, 1.9, -.52), .1, 7)
    s.box(RW, 0, .2, 0, 1.2, .2, 1.0)
    q = M('cloth', '#b8b088', var=.1)
    s.box(q, 0, .38, .05, 1.05, .2, .95, b=.08, seg=2)
    s.box(q, 0, .5, -.38, 1.05, 1.2, .22, b=.09, seg=2, rx=-.12)
    for i in range(6):
        s.box(M('cloth', pick(['#c89070', '#90a0b0', '#d0c090', '#a0b080'])), rnd(-.35, .35), rnd(.7, 1.4), -.25 - .02, .25, .22, .04, b=0, rx=-.12, rz=jit(.2))
    for sx in (-1, 1): s.blob(q, sx * .6, 1.05, .1, .2, (.8, .5, 2.2), sub=2, rough=.08)


def stump_seat(s, r=.4, h=.5):
    s.lathe(BK, [(r * 1.3, -.05), (r, h * .3), (r, h), (0, h)], n=12, wob=.08)
    s.cyl(M('wood_rough'), 0, h, 0, r * .9, .01, n=12, b=0)


def mug_big(s, x=0, y=0, z=0):
    with s.at(x, y, z): mug(s, WOOD, .1, .24)


def woodpile(s):
    for row in range(4):
        for i in range(7 - row):
            x = (i - (6 - row) / 2) * .32; log(s, BK, (x, .16 + row * .28, -.5), (x + jit(.03), .16 + row * .28, .5 + jit(.08)), .15, 7, M('wood_rough'))


def campfire(s, lit=True, k=1.0, light=True):
    with s.at(s=k):
        for i in range(10):
            a = i / 10 * TAU; s.rock(M('rock'), math.sin(a) * .7, .05, math.cos(a) * .7, .2, sub=1)
        s.cyl(M('scorched'), 0, 0, 0, .65, .04, n=12, b=0)
        for i in range(5):
            a = i / 5 * TAU; log(s, M('scorched') if not lit else BK, (math.sin(a) * .5, .05, math.cos(a) * .5), (math.sin(a) * .08, .6 if lit else .12, math.cos(a) * .08), .07, 6)
        if lit: s.blob(EMBER, 0, .08, 0, .35, (1, .3, 1), sub=1, rough=.3)
    if lit:
        s.fx('campfire', 0, .15 * k, 0, k)
        if light: s.light(0, 1.5, 0, '#ff9a48', 22, 18, flicker=1)


def tripod_pot(s):
    for i in range(3):
        a = i * TAU / 3; log(s, BK, (math.sin(a) * 1.0, 0, math.cos(a) * 1.0), (0, 2.2, 0), .05, 6)
    s.rod(IRON, (0, 2.1, 0), (0, 1.3, 0), .015, n=4)
    with s.at(0, .55, 0): cauldron(s, .4)
    campfire(s, True, .7, False)


def cart(s):
    s.box(PLANK, 0, .7, 0, 1.8, .1, 2.8)
    for sg in (-1, 1):
        with s.at(sg * .9, .8, 0, PI / 2): boards(s, PLANK, -1.4, 1.4, 0, .5)
        with s.at(sg * 1.05, .6, -.2, PI / 2): wheel(s, .6)
        s.beam(WOOD, (sg * .6, .75, 1.3), (sg * .5, .3, 3.0), .08)
    with s.at(0, .8, -1.4): boards(s, PLANK, -.9, .9, 0, .5)
    with s.at(.2, .8, -.4): sack(s)
    with s.at(-.3, .8, .5): crate(s, .6)


def bunting(s, a, b, sag, cols, n, cloth=False):
    P = sagline(a, b, sag, n * 2); s.tube(ROPE, P, .015, 4, cap=False)
    for i in range(n):
        p, q = P[i * 2], P[i * 2 + 2]; m = M('cloth', cols[i % len(cols)]) if cloth else paint(cols[i % len(cols)])
        d = (q - p); L = min(.5, d.length * .9) if not cloth else .7
        p2, q2 = p.lerp(q, .1), p.lerp(q, .9)
        if cloth: vs = [p2, q2, q2 - V((0, L, 0)), p2 - V((0, L * .9, 0))]
        else: vs = [p2, q2, p2.lerp(q2, .5) - V((0, L, 0))]
        f = list(range(len(vs))); uv = [(v.x + v.z, v.y) for v in vs]
        s.mesh(m, vs, [f, f[::-1]], [uv, uv[::-1]])


def blossom(s, p, r, c):
    m = paint(c, var=.1)
    with s.at(*p, yaw=rnd(0, 6), rx=rnd(0, 3)):
        for i in range(5):
            a = i / 5 * TAU; s.ball(m, math.cos(a) * r * .6, math.sin(a) * r * .6, 0, r * .5, (1, 1, .4), n=5, rings=3)
        s.ball(paint('#e8b020'), 0, 0, r * .1, r * .3, n=5, rings=3)


def cake(s, x, y, z):
    W = gloss('#f6f0e6', rough=.6)
    for i, (r, h) in enumerate(((.6, .32), (.44, .3), (.28, .28))):
        s.cyl(W, x, y, z, r, h, n=20, b=.03); s.torus(gloss('#f0a0b8'), x, y + .03, z, r, .04, n=20, k=5)
        for k in range(10):
            a = k / 10 * TAU; s.ball(gloss('#c02030'), x + math.sin(a) * r * .9, y + h + .02, z + math.cos(a) * r * .9, .035, n=5)
        y += h


def bandstand(s):
    """A giant open gramophone-like band shell."""
    s.cyl(M('wood_dark'), 0, 0, 0, 2.6, .5, n=20)
    s.solid(0, 0, 0, 4, .5, 4, nocam=True)
    with s.at(0, .5, -1.2, rx=-.25):
        s.lathe(M('velvet'), [(0, 0), (2.6, 0), (2.7, .15)], n=20, arc=PI, a0=PI / 2)
    prof = [(2.6 - 2.6 * (1 - math.cos(t * PI / 2)), 3.2 * math.sin(t * PI / 2)) for t in [i / 8 for i in range(9)]]
    s.lathe(M('wood_dark', '#e0a080'), prof, 0, .5, -.3, n=16, arc=PI, a0=PI / 2)
    s.lathe(paint('#8a2030'), prof[::-1], 0, .5, -.25, n=16, arc=PI, a0=PI / 2, s=.98)
    s.tube(GOLD, [(math.cos(a) * 2.6, .5 + math.sin(a) * 3.2, -.28) for a in [PI * i / 16 for i in range(17)]], .08, 6)
    for i in range(5):
        a = lerp(-.9, .9, i / 4)
        with s.at(math.sin(a) * 1.6, 1.2 + abs(a) * .3, -1.4 + abs(a) * .6, rx=1.2):
            s.lathe(BRASS, [(.04, 0), (.06, .6), (.3, 1.0), (.28, 1.0), (.04, .6)], n=10)
    # keyboard step
    for i in range(14): s.box(gloss('#f0e8d8'), -1.3 + i * .2, .5, 1.6, .18, .12, .7, b=.01)


def onion(s, k=1.0, c='#c89a50'):
    with s.at(s=k):
        s.lathe(gloss(c, rough=.4), [(0, 0), (.05, .01), (.1, .06), (.1, .11), (.06, .16), (.015, .2), (.01, .25), (0, .26)], n=12, sharp=90,
                rfn=lambda a, h, r: r * (1 + .04 * math.sin(a * 6)))
        s.cyl(M('straw'), 0, -.01, 0, .03, .02, n=6, b=0)


def onion_carriage(s):
    C = gloss('#efe6d2', rough=.35)
    prof = [(0, 0), (.9, .15), (1.6, .7), (1.85, 1.4), (1.7, 2.1), (1.2, 2.7), (.5, 3.2), (.15, 3.7), (0, 4.2)]
    rib = lambda a, h, r: r * (1 + .035 * math.cos(a * 12))
    with s.at(0, .7, 0):
        # body with window openings on both sides
        s.lathe(C, prof[:4], n=36, rfn=rib, sharp=90)
        s.lathe(C, prof[4:], n=36, rfn=rib, sharp=90)
        for a0 in (-.9, PI - .9):
            s.lathe(C, prof[3:5], n=10, arc=1.8, a0=a0, rfn=rib, sharp=90)
            s.lathe(paint('#b8a888'), prof[3:5][::-1], n=10, arc=1.8, a0=a0, s=.96)
        s.lathe(paint('#b8a888'), prof[:4][::-1], n=24, s=.96); s.lathe(paint('#b8a888'), prof[4:][::-1], n=24, s=.96)
        for a0 in (.9, PI - .9, PI + .9, -.9): s.rod(GOLD, (math.sin(a0) * 1.86, 1.4, math.cos(a0) * 1.86), (math.sin(a0) * 1.71, 2.1, math.cos(a0) * 1.71), .05)
        s.torus(GOLD, 0, 1.4, 0, 1.88, .05, n=36); s.torus(GOLD, 0, 2.1, 0, 1.73, .05, n=36)
        s.cyl(M('velvet'), 0, 1.0, 0, 1.6, .1, n=16)
        for i in range(3): s.limb(M('leaf', '#6a9a40', two=1), [(0, 3.9, 0), (.2 * i - .2, 4.5, 0), (.6 * (i - 1), 4.8, .2)], .08, .01, n=5)
        for i in range(16):
            a = i / 16 * TAU; blossom(s, (math.sin(a) * 1.25, 2.75, math.cos(a) * 1.25), .14, pick(['#ffffff', '#f4b0c8']))
    for sx in (-1, 1):
        for sz, r in ((-1, .85), (1, .65)):
            with s.at(sx * 1.5, r, sz * 1.3, PI / 2): wheel(s, r, M('wood_painted', '#f0e0c0'), 12)
    for sz in (-1.3, 1.3): s.rod(GOLD, (-1.5, .75, sz), (1.5, .75, sz), .06)
    for sx in (-.5, .5): s.rod(GOLD, (sx, 1.0, 1.5), (sx, 1.1, 4.5), .04)


def coffin(s):
    pts = [(-.35, -1.2), (.35, -1.2), (.55, -.5), (.35, 1.2), (-.35, 1.2), (-.55, -.5)]
    s.slab(M('wood_dark'), pts, .25, b=.03)
    s.slab(M('velvet'), [(x * .9, z * .95) for x, z in pts], .05, y=.25, b=0)
    for (a, b) in zip(pts, pts[1:] + pts[:1]):
        s.grid(glass('#c8e0f0'), lambda u, v: (lerp(a[0], b[0], u) * (1 - .1 * v), .25 + v * .6, lerp(a[1], b[1], u) * (1 - .05 * v)), 1, 1, two=True)
        s.rod(GOLD, (a[0], .25, a[1]), (a[0] * .9, .85, a[1] * .95), .02, n=4); s.rod(GOLD, (a[0] * .9, .85, a[1] * .95), (b[0] * .9, .85, b[1] * .95), .02, n=4)
    s.slab(glass('#c8e0f0'), [(x * .9, z * .95) for x, z in pts], .02, y=.85, b=0)


def branch(s, L=3.0):
    """Long dead branch along Z, centred."""
    pts = [(jit(.08), jit(.06), lerp(-L / 2, L / 2, i / 6)) for i in range(7)]
    s.limb(M('bark', '#d8d0c0'), pts, .1, .05, n=7, k=2, wob=.15)
    for i in (2, 4, 5):
        p = V(pts[i]); s.limb(M('bark', '#d8d0c0'), [p, p + V((.3 * (1 if i % 2 else -1), .15, .3)), p + V((.5 * (1 if i % 2 else -1), .3, .7))], .04, .01, n=5, k=2)


def stook(s, k=1.0):
    """Shock of dried corn stalks."""
    m = M('straw', '#e0c890', var=.12)
    with s.at(s=k):
        s.lathe(m, [(0, 0), (.8, 0), (.55, .8), (.25, 1.6), (.5, 2.5), (0, 2.3)], n=10, wob=.15, sharp=90)
        s.torus(ROPE, 0, 1.6, 0, .27, .04, n=10, k=4)
        for i in range(22):
            a = rnd(0, TAU); d = V((math.sin(a), 0, math.cos(a)))
            s.tube(m, [d * rnd(.7, .95), d * .27 + V((0, 1.6, 0)), d * rnd(.4, .8) + V((0, rnd(2.4, 3.0), 0))], [.03, .025, .01], 4, cap=False)


def fish(s):
    s.ball(gloss('#8a9a70', rough=.3), 0, .08, 0, .1, (.5, .8, 2.2), n=10)
    s.extrude(gloss('#6a7a50'), [(0, 0), (.14, .1), (.12, 0), (.14, -.1)], .02, y=.08, z=-.18, yaw=PI / 2, b=0)
    for sg in (-1, 1): s.ball(BLACK, sg * .04, .11, .13, .015, n=5)


def build_pack():
    P = Pack('swamp')
    with P.model('sw_onion'): onion(P, 1.6)
    with P.model('sw_carriage'): onion_carriage(P)
    with P.model('sw_coffin'): coffin(P)
    with P.model('sw_branch'): branch(P)
    with P.model('sw_fish'): fish(P)
    with P.model('sw_firewood'):
        for i in range(4): log(P, BK, (-.3, .07 + (i // 2) * .12, (i % 2) * .14 - .07), (.3, .07 + (i // 2) * .12, (i % 2) * .14 - .07 + jit(.05)), .07, 6, RW)
    with P.model('sw_bouquet'):
        P.cyl(M('leaf', '#5a8a30', two=1), 0, 0, 0, .04, .3, .08, n=6, b=0)
        for i in range(9): blossom(P, (jit(.14), .34 + rnd(0, .1), jit(.14)), .09, pick(['#f4a0c0', '#ffffff', '#e05070']))
    with P.model('sw_boulder'): P.rock(M('rock'), 0, .5, 0, 1.0, (1, .9, 1), sub=3)
    with P.model('sw_rock'): P.rock(M('rock'), 0, .15, 0, .3, sub=2)
    with P.model('sw_barkdoor'):
        P.grid(M('bark'), lambda u, v: ((u - .5) * 2.6, v * 3.2 - (abs(u - .5) ** 2) * 2 * v, .35 * math.cos((u - .5) * 2.4)), 10, 8, two=True)
    with P.model('sw_mudball'): P.blob(gloss('#4a3020', rough=.25), 0, 0, 0, .16, sub=2, rough=.2)
    with P.model('sw_bowl'):
        pot(P, .25, .16, WOOD, 3); P.cyl(gloss('#6a7a2a'), 0, .12, 0, .21, .01, n=12, b=0)
        for i in range(3): P.ball(gloss('#f0f0e0'), jit(.1), .14, jit(.1), .04, n=6)
    with P.model('sw_candle'):
        P.cyl(IRON, 0, 0, 0, .1, .03, n=10); candle(P, .3, .05, True, gloss('#d8b040', rough=.5))
    with P.model('sw_junk'):
        crate(P, .5); 
        with P.at(.1, .5, 0, .4): pot(P, .15, .25)
    with P.model('sw_rag'): P.blob(M('cloth', '#a08060'), 0, .05, 0, .35, (1.2, .25, 1), sub=2, rough=.35)
    with P.model('sw_poster'): P.quad(M('parchment'), 0, .01, 0, .5, .65, rx=-PI / 2, two=True)
    with P.model('sw_dust'): P.ball(glow('#ffe890', 5), 0, 0, 0, .15, n=8)
    with P.model('sw_log'): log(P, BK, (-1.6, .35, 0), (1.6, .35, 0), .38, 10, RW)
    with P.model('sw_cage'):
        for i in range(10):
            a = i / 10 * TAU; P.rod(IRON, (math.sin(a) * .3, 0, math.cos(a) * .3), (math.sin(a) * .3, .5, math.cos(a) * .3), .012, n=4)
        P.cyl(IRON, 0, 0, 0, .32, .03, n=12); P.lathe(IRON, [(.32, .5), (.2, .65), (0, .7)], n=12)
    with P.model('sw_boot'):
        P.box(M('leather', '#8a6040'), 0, 0, .05, .14, .1, .32, b=.03); P.cyl(M('leather', '#8a6040'), 0, .05, -.04, .07, .3, n=8)
    with P.model('sw_brush'):
        P.rod(WOOD, (0, 0, -.1), (0, 0, .3), .02, n=6); P.box(paint('#e8e0c8'), 0, -.04, .28, .12, .08, .12)
    with P.model('sw_stook'): stook(P, .8)
    with P.model('sw_sunflower'):
        P.rod(paint('#4a7a2a'), (0, 0, 0), (0, .6, 0), .015, n=5)
        with P.at(0, .62, 0, rx=-.3):
            P.cyl(paint('#5a3414'), 0, 0, 0, .1, .04, n=12, rx=PI / 2)
            for i in range(14):
                a = i / 14 * TAU; P.ball(paint('#f0b818'), math.cos(a) * .16, math.sin(a) * .16, .02, .07, (1, .4, .15), n=6, rings=3, rz=a)
    with P.model('sw_marsh'):
        P.rod(WOOD, (0, 0, -.3), (0, 0, 1.0), .015, n=5); P.cyl(paint('#f4ece0'), 0, 0, .95, .05, .1, n=8, rx=PI / 2)
    with P.model('sw_tallflower', noao=1): sunflower(P, 2.3, 1.4)
    P.save()


if __name__ == '__main__':
    run({'props': build_pack})
