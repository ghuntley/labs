"""Shrek's swamp: the stump house, outhouse, mud shower and the dressing for each variant."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
from props import *

GREY = M('wood_rough', '#e8e8e8', var=.14)
OLD = M('wood_plank', '#cfc4b4', var=.14)
BARK = M('bark', '#e0dcd0', uv=.6)
MOSSBARK = M('bark_moss', uv=.7)
TURF = M('grass', var=0)
EARTH = M('dirt', '#c8b8a8')


def house(s):
    RX, RZ, H = 9.2, 7.4, 5.0
    FZ = 5.6  # facade plane

    def mound(a, v):
        # a around, v 0 ground .. 1 crown
        q = v * PI / 2
        rr = math.cos(q) ** .8
        wob = 1 + .10 * nz(math.cos(a) * 1.4, math.sin(a) * 1.4, 2.0) + .04 * nz(math.cos(a) * 5, v * 4, math.sin(a) * 5)
        x, z = math.sin(a) * RX * rr * wob, math.cos(a) * RZ * rr * wob
        y = H * math.sin(q) ** 1.1 - .4 * (1 - v)
        y += .7 * nz(x * .22, z * .22, 1) * math.sin(q) + .9 * math.exp(-((x + 5) ** 2 + (z - 1) ** 2) / 8) * math.sin(q) + .7 * math.exp(-((x - 5.5) ** 2 + z ** 2) / 7) * math.sin(q)
        return V((x, y, z))

    # front opening: the mound is lifted over the facade
    def lip(a):
        # height of the overhanging lip above the facade, 0 elsewhere
        w = 1 - smooth((abs(a) - .62) / .3)
        return w

    def surf(u, v):
        a = (u - .5) * TAU
        w = lip(a)
        p = mound(a, v)
        if w > 0:
            # remap so the surface starts at the lip
            v0 = .47 * w
            p = mound(a, lerp(v0, 1, v))
            p.z += .9 * w * (1 - v) ** 2
            p.y += .25 * w * (1 - v) ** 3
        return p

    s.grid(TURF, surf, 72, 16, cols=lambda u, v: (k := (.8 + .2 * v) * (.85 + .3 * nz(u * 20, v * 5)), k, k * .85))
    # underside of the lip back to the facade
    A = .95
    def under(u, v):
        a = lerp(-A, A, u); p = surf(a / TAU + .5, 0)
        back = V((p.x * .86, min(p.y, 3.6) - .1, min(p.z, FZ - .3)))
        q = p.lerp(back, v); q.y -= .25 * math.sin(PI * v); return q
    s.grid(EARTH, under, 30, 4, flip=True, two=True)
    # grass hanging over the lip and tufts on top
    edge = [surf(lerp(-A, A, i / 40) / TAU + .5, .02) for i in range(41)]
    out = lambda p: V((p.x, 0, p.z))
    fringe(s, edge, .75, hang=True, lean=.25, out=out)
    fringe(s, [e + V((0, .05, -.15)) for e in edge], .5, hang=True, lean=.45, out=out)
    fringe(s, [e - V((0, .1, .1)) for e in edge], .55, lean=.3, out=out)
    for k in range(420):
        u, v = rnd(), rnd(.03, .8)
        tuft(s, surf(u, v) - V((0, .1, 0)), rnd(.4, .8))
    for seg in range(10):
        a0 = 1.0 + seg * .43
        pts = [surf(((a0 + i * .06) / TAU + .5) % 1, .06) - V((0, .15, 0)) for i in range(8)]
        fringe(s, pts, .7, lean=.4, out=out)

    # facade: curved wall of earth and planks
    def fac(u, v):
        a = lerp(-1.05, 1.05, u)
        return V((math.sin(a) * 7.6, v * 3.9 - .2, FZ - (1 - math.cos(a)) * 6.5 - .25))
    s.grid(EARTH.k(.8), fac, 24, 6, cols=lambda u, v: 1 - .5 * v)
    # plank front around the door
    planks(s, GREY, -2.6, 2.6, -.1, 3.6, FZ - .05, w=.32, t=.08, rough=1.5, top=lambda x: 3.5 + .3 * math.cos(x * .5), holes=[(-1.15, 1.15, 0, 3.0)])
    for sx in (-1, 1):
        log(s, BARK, (sx * 1.3, -.2, FZ + .05), (sx * 1.25, 2.6, FZ + .08), .2, 10)
        log(s, BARK, (sx * 2.75, -.2, FZ - .05), (sx * 2.6, 3.5, FZ), .24, 10)
    s.limb(BARK, [(-1.3, 2.3, FZ + .08), (-.8, 2.95, FZ + .1), (0, 3.2, FZ + .1), (.8, 2.95, FZ + .1), (1.3, 2.3, FZ + .08)], .2, .2, n=10, k=4, wob=.1)
    s.extrude(BLACK, arch_pts(2.3, 2.0, 10), .05, z=FZ - .18, b=0)
    with s.prop('door', 0, 0, FZ - .02, size=(2.2, 3, .2), pivot=(-1.08, 0, 0), hinge=-1.7):
        door(s, 2.16, 3.05, OLD, t=.12, arch=.9)
    s.box(M('rock'), 0, -.1, FZ + .5, 3.0, .2, 1.0, b=.06)
    # arched window right of the door
    wa = .62
    with s.at(math.sin(wa) * 7.6, 0, FZ - (1 - math.cos(wa)) * 6.5 - .1, wa * .8):
        s.box(EARTH, 0, -.2, -.3, 2.6, 3.6, .6, b=.2, seg=2)
        s.extrude(gloss('#3a3020', var=0), arch_pts(1.3, 1.0, 10, .5), .1, y=1.0, z=.02, b=0)
        with s.part('only_night-camp__win'):
            s.extrude(glow('#ffa040', 2.2), arch_pts(1.3, 1.0, 10, .5), .1, y=1.0, z=.05, b=0)
            s.light(0, 1.8, 1.4, '#ff9a40', 10, 9, flicker=.5)
        pts = [(-.72, 1.0, .12)] + [(*_o(.65, 1.0, 1 - i / 10, .5, .08), .12) for i in range(11)] + [(.72, 1.0, .12)]
        s.tube(BARK, pts, .13, 8, up=(0, 0, 1), wob=.1)
        s.box(OLD, 0, 1.0, .1, .07, 1.9, .06); s.box(OLD, 0, 1.8, .1, 1.3, .07, .06)
        s.box(OLD, 0, .8, .25, 1.9, .2, .6, b=.04)
    # second small round window left
    wa = -.6
    with s.at(math.sin(wa) * 7.6, 1.9, FZ - (1 - math.cos(wa)) * 6.5 - .2, wa * .8):
        s.cyl(gloss('#3a3020', var=0), 0, 0, -.1, .45, .2, n=14, rx=PI / 2, b=0)
        with s.part('only_night-camp__win'): s.cyl(glow('#ffa040', 2.2), 0, 0, -.08, .45, .2, n=14, rx=PI / 2, b=0)
        s.torus(BARK, 0, 0, .1, .5, .12, n=16, k=6, rx=PI / 2)
        s.box(OLD, 0, -.45, .12, .06, .9, .05)

    # the great stump
    sx, sz = -.6, -1.2
    def stump(u, v):
        a = u * TAU
        y = lerp(2.5, 14.5, v)
        r = 2.3 + 3.4 * (1 - v) ** 3.2 - .5 * v
        r *= 1 + .16 * math.sin(a * 6 + v * 1.5) * (1 - v * .7) + .07 * nz(math.cos(a) * 3, v * 6, math.sin(a) * 3) + .03 * math.sin(a * 17)
        jag = (2.4 * math.sin(a + 2.2) + 1.2 * nz(math.cos(a) * 2.5, math.sin(a) * 2.5, 7) + .6 * math.sin(a * 11)) * smooth((v - .65) / .35)
        r *= 1 - .25 * smooth((v - .8) / .2)
        return V((sx + math.sin(a) * r + v * .8, y + jag, sz + math.cos(a) * r))
    s.grid(BARK, stump, 56, 22, uv=(0, 0, 12, 9), cols=lambda u, v: (.8 + .2 * v, .9 + .1 * v, .7 + .3 * v))
    def inner(u, v):
        p = stump(u, 1); c = V((sx + .8, p.y, sz)); q = c.lerp(p, lerp(.97, .7, min(1, v * 3))); q.y -= max(0, v - .3) * 6 + v * .3; return q
    s.grid(M('wood_rough', '#a89880'), inner, 56, 5, two=True, cols=lambda u, v: 1 - v * .8)
    with s.only('empty', no=True): s.fx('chimney', sx + .8, 13, sz, 1.2)
    # broken limb stubs
    for a, y, L in ((1.2, 9.5, 1.6), (-1.8, 11, 1.2), (2.8, 8, 1.8)):
        b = V((sx + .5 + math.sin(a) * 1.8, y, sz + math.cos(a) * 1.8)); d = V((math.sin(a), .6, math.cos(a)))
        s.limb(BARK, [b, b + d * L * .5, b + d * L + V((0, .4, 0))], .5, .25, n=8, wob=.15)
    # moss skirt where stump meets turf
    ring = [V((sx + .2 + math.sin(a) * 4.4, 4.7, sz + math.cos(a) * 4.4)) for a in [i / 24 * TAU for i in range(25)]]
    fringe(s, ring, .8, lean=.5, out=lambda p: p - V((sx, 0, sz)))

    # roots over the mound
    def root(pts, r0, r1=.12, m=BARK):
        s.limb(m, pts, r0 * 1.05, r1, n=12, k=5, wob=.2, pw=1.2, rfn=lambda a, t, r: r * (1 + .12 * math.sin(a * 5 + t * 6)))
    root([(1.2, 6.2, .6), (2.6, 5.2, 2.8), (3.0, 4.4, 5.4), (2.9, 3.0, 6.9), (3.3, 1.2, 7.4), (4.2, -.3, 8.0)], .75, .25)
    root([(3.0, 3.6, 6.5), (4.6, 3.4, 6.6), (6.2, 2.4, 6.2), (7.0, .8, 6.4), (7.8, -.3, 7.2)], .4, .15)
    root([(6.3, 2.2, 6.2), (6.0, 1.0, 7.3), (6.4, -.3, 8.0)], .22, .1)
    root([(-2.4, 6.0, .8), (-3.6, 5.0, 3.0), (-3.6, 4.2, 5.3), (-3.4, 2.6, 6.6), (-3.9, .8, 7.0), (-4.8, -.3, 7.6)], .65, .2)
    for a in (1.5, 2.1, 2.7, 3.3, 3.9, 4.5, 5.0):
        pts = []
        for i in range(6):
            v = lerp(.75, 0, i / 5); aa = a + .15 * math.sin(i * 1.3 + a)
            p = mound(aa, v); pts.append(p + V((0, .1 + (1.5 if i == 0 else 0), 0)))
        pts[0] = V((sx + math.sin(a) * 2.2, 6.5, sz + math.cos(a) * 2.2))
        pts.append(pts[-1] * 1.15 - V((0, .5, 0)))
        root(pts, .6, .12)
    # stepping stones up the left flank
    for i in range(9):
        t = i / 8; a = lerp(-1.25, -.75, t); v = lerp(.08, .55, t)
        p = mound(a, v)
        s.blob(M('rock'), p.x, p.y + .02, p.z, .5, (1.2, .3, .9), sub=1, rough=.15, yaw=a)
    for i in range(4):
        s.blob(M('rock'), jit(.3), 0, FZ + 1.6 + i * 1.1, .5, (1.3, .18, .9), sub=1, rough=.15)
    # hanging vines from the lip
    for i in range(14):
        e = pick(edge[4:-4])
        if abs(e.x) < 1.4: continue
        hang_moss(s, e, rnd(.6, 1.4), rnd(.5, .9), MOSS('#b8d890'))
    for i in range(10):
        a = pick([-1, 1]) * rnd(.45, 1.4); p = V((math.sin(a) * 8.2, 0, math.cos(a) * 7.2))
        mushroom(s, p.x, 0, p.z, rnd(.6, 1.3), pick(['#b8a080', '#a8683a', '#c8b090']), spots=False)

    s.post(0, 0, -.6, 6.0, 6)
    s.post(-4.2, 0, .5, 4.0, 4); s.post(4.2, 0, .5, 4.0, 4)
    s.solid(0, 0, FZ - .6, 5.5, 4, 1.4)
    s.post(3.3, 0, 7.3, .45, 3); s.post(-3.9, 0, 7.0, .4, 3)


def _o(r, h, t, pt, off):
    import arch
    x, y = arch._outer(r, h, t, pt, off); return (x, y + 1.0)


def outhouse(s):
    W, D, H = 2.3, 2.2, 3.1
    with s.crooked(.05, .6, lean=(.03, -.01), s=3):
        top = lambda x: H + .5 * (1 - abs(x) / (W / 2))
        with s.at(0, 0, -D / 2, PI): planks(s, GREY, -W / 2, W / 2, 0, H, w=.3, rough=1.6, top=top)
        for sg in (-1, 1):
            with s.at(sg * W / 2, 0, 0, sg * PI / 2): planks(s, GREY, -D / 2, D / 2, 0, H, w=.3, rough=1.6)
            s.box(GREY, sg * (W / 2 - .12), 0, D / 2, .26, H, .1)
        planks(s, GREY, -W / 2, W / 2, 2.75, .5, D / 2, w=.3, top=lambda x: top(x) - 2.75)
        for sx in (-1, 1):
            for sz in (-1, 1): log(s, BARK, (sx * W / 2, -.2, sz * D / 2), (sx * W / 2, H + .1, sz * D / 2), .11, 7)
        gable(s, M('shingle', '#b0a898'), W, D, .55, over=.25, t=.1, y=H, rows=5, trim=GREY, sag=.05)
        s.box(OLD, 0, 0, -.75, W - .2, .6, .6); s.cyl(BLACK, 0, .6, -.75, .25, .01, n=12, b=0)
        s.box(OLD, 0, -.05, 0, W, .1, D)
        # crescent-moon door
        with s.prop('outdoor', 0, .05, D / 2 + .02, size=(1.8, 2.7, .15), pivot=(-.9, 0, 0), hinge=-1.9):
            n = 6
            for i in range(n): plank(s, GREY, -.9 + (i + .5) * .3, 0, 0, .29, 2.68, .07, .4)
            for yy in (.5, 1.5): s.box(GREY.k(.85), 0, yy, .05, 1.7, .16, .05)
            s.beam(GREY.k(.85), (-.75, .6, .05), (.75, 1.5, .05), .14, .04, up=(0, 0, 1))
            moon = [(math.cos(a) * .24, math.sin(a) * .24) for a in [lerp(.9, TAU - .9, i / 14) for i in range(15)]]
            moon += [(.1 + math.cos(a) * .19, math.sin(a) * .2) for a in [lerp(TAU - 1.2, 1.2, i / 12) for i in range(13)]]
            s.extrude(BLACK, moon, .04, y=2.15, z=.04, b=0)
            s.box(IRON, .7, 1.1, .06, .05, .25, .06)
    for i in range(8):
        a = rnd(1, 5.2); grass_tuft(s, math.sin(a) * 1.5, 0, math.cos(a) * 1.5, rnd(.6, 1.1), 9)
    s.solid(0, 0, -D / 2, W, H, .2)
    for sg in (-1, 1): s.solid(sg * W / 2, 0, 0, .2, H, D)


def shower(s):
    # gnarled frame with a tipping bucket
    trunk(s, BARK, [(-1.3, -.3, -.6), (-1.4, 1.5, -.7), (-1.1, 3.2, -.5), (-.4, 4.1, -.2), (.3, 4.2, 0)], .28, .12, n=9, roots=4)
    s.post(-1.3, 0, -.6, .3, 3)
    s.rope(ROPE, (0, 4.15, 0), (0, 3.75, 0), 0, .025)
    s.rope(ROPE, (.2, 4.15, 0), (1.0, 1.3, .3), .05, .02); s.ball(WOOD, 1.0, 1.25, .3, .07, n=6)
    with s.prop('bucket', 0, 3.1, 0, size=(.7, .7, .7), pivot=(0, .35, 0), tilt=2.0):
        bucket(s, 1.8); s.cyl(gloss('#4a3020', rough=.2), 0, .55, 0, .36, .02, n=12, b=0)
    s.lathe(M('mud'), [(2.0, -.1), (1.7, .08), (1.4, .03), (0, .02)], n=20, wob=.12)
    # slatted screen
    for i in range(9):
        a = 2.0 + i * .26; x, z = math.sin(a) * 1.9, math.cos(a) * 1.9
        log(s, BARK, (x, -.2, z), (x + jit(.1), rnd(1.6, 2.3), z + jit(.1)), .1, 6)
    # towel branch
    s.limb(BARK, [(-1.3, 1.6, -.6), (-.6, 1.7, -1.6), (.6, 1.8, -2.2), (1.6, 2.3, -2.4)], .16, .07, n=8, wob=.1)
    with s.at(.5, 0, -2.15, .45):
        tw = M('cloth', '#c89a50')
        s.grid(tw, lambda u, v: ((u - .5) * .8, 1.95 - abs(v - .5) * 2.0, (v - .5) * .5 + .03 * math.sin(u * 14)), 10, 10, two=True, cols=lambda u, v: .7 if int(v * 10) % 3 == 0 else 1)


def build():
    G = Ground('swamp-home', -60, -50, 60, 70, 1); L = G.L
    s = Scene('home', reach=2.5)
    hx, hz = L['house']
    with s.at(hx, 0, hz): house(s)
    x, z, yaw = L['outhouse']
    with s.at(x, 0, z, yaw): outhouse(s)
    x, z, yaw = L['shower']
    with s.at(x, 0, z, yaw): shower(s)
    # washbasin stump and mirror
    x, z = L['basin']
    s.lathe(BARK, [(.6, -.1), (.42, .3), (.4, 1.1), (.42, 1.2), (.32, 1.2), (.28, 1.05), (0, 1.05)], x, 0, z, n=14, wob=.08)
    s.cyl(gloss('#5a6a30', rough=.15), x, 1.12, z, .3, .01, n=12, b=0)
    for i in range(5): s.ball(gloss(pick(['#c04040', '#60a040', '#d0b040'])), x + jit(.18), 1.15, z + jit(.18), .04, (2, .7, .7), n=6, yaw=i)
    s.post(x, 0, z, .45, 1.2, nocam=True)
    fringe(s, [(x + math.sin(a) * .55, 0, z + math.cos(a) * .55) for a in [i / 10 * TAU for i in range(11)]], .4, lean=.3, out=lambda p: p - V((x, 0, z)))
    x, z, yaw = L['mirror']
    with s.at(x, 0, z, yaw):
        trunk(s, BARK, [(0, -.3, -.4), (.1, 2, -.5), (-.2, 4.5, -.4), (.3, 7, -.6)], .5, .3, roots=4)
        crown(s, (.3, 8, -.6), 3.2)
        s.extrude(M('mirror_glass'), [(-.4, 0), (.35, -.05), (.45, .7), (.1, 1.1), (-.42, .9)], .04, y=1.4, z=.14, b=.01)
        s.tube(BARK, [(-.45, 1.35, .14), (.4, 1.3, .14), (.5, 2.1, .14), (.1, 2.56, .14), (-.47, 2.33, .14), (-.45, 1.35, .14)], .06, 6)
        s.post(0, 0, -.4, .55, 5)
    # easel and paint pots
    x, z, yaw = L['easel']
    with s.at(x, 0, z, yaw + PI):
        easel(s)
        s.post(0, 0, 0, .5, 2, nocam=True)
    with s.at(x + 1.3, 0, z + .4): bucket(s, .8)
    # yard furniture
    x, z, yaw = L['chair']
    with s.at(x, 0, z, yaw): ogre_chair(s); s.mark('chair', 0, 0, .1)
    with s.at(x - 1.4, 0, z + .3): stump_seat(s, .4, .6); mug_big(s, 0, .6, 0)
    # stakes and stumps left of the house
    for i in range(14):
        px, pz = -9 - rnd(0, 4) + i * .1, -9 + rnd(-2, 4)
        if i % 3 == 0: s.cyl(BARK, px, -.2, pz, rnd(.25, .45), rnd(.5, 1.0), n=9, wob=.1)
        else: s.cyl(GREY, px, -.2, pz, .09, rnd(1.0, 1.9), .02, n=6, rx=jit(.15), rz=jit(.15))
    with s.at(8.5, 0, -8.5, -.6): woodpile(s); s.solid(0, 0, 0, 2.4, 1.2, 1, nocam=True)
    with s.at(-7.5, 0, -7.6): barrel(s, .45, 1.1, OLD); s.post(0, 0, 0, .45, 1.1, nocam=True)
    # warning signs along the path
    for (x, z, yaw, t) in ((-3.2, 27, .3, 'KEEP\nOUT'), (3.6, 31, -.3, 'GO\nAWAY'), (7.5, 42, -.5, 'OGRE\nCOUNTRY'), (-1.5, 50, .2, 'TURN\nBACK')):
        with s.at(x, G(x, z), z, yaw): ogre_sign(s, t)
    # the nice boulder
    s.rock(M('rock'), 7.5, G(7.5, 37) + .3, 37, 1.5, (1.2, .9, 1)); s.post(7.5, G(7.5, 37) - 1, 37, 1.4, 3, 'stone')
    s.mark('boulder', 5, G(5, 38), 38, 1.9)
    # hero trees framing the yard
    for (x, z, h, r, lx, lz) in ((-22, -20, 16, 1.3, 2, 1), (16, -16, 17, 1.4, -2, 1), (-8, -30, 18, 1.5, 0, 2), (-22, 24, 14, 1.1, 2, -1), (17, 30, 15, 1.2, -3, -1), (-14, 34, 13, 1.0, 1, 0), (12, -30, 16, 1.2, 0, 0)):
        y = G(x, z); gnarled(s, x, y, z, h, r, MOSSBARK, 4, True, 3, lean=(lx, lz)); s.post(x, y - 1, z, r * 1.2, 8)
    # cypress knees in the shallows
    px, pz, pr = L['pond']
    for i in range(26):
        a = rnd(0, TAU); d = rnd(pr - 3, pr + 1); x, z = px + math.cos(a) * d, pz + math.sin(a) * d
        if abs(z - 6) < 4 and x < px: continue
        y = G(x, z); s.lathe(BARK, [(.3, -.3), (.16, .3), (.08, .8), (0, 1.0)], x, y, z, n=7, s=rnd(.6, 1.4), wob=.2)
    # fallen log into the pond
    log(s, MOSSBARK, (px - 4, G(px - 4, pz - 13) + .3, pz - 13), (px - 1, -.6, pz - 5), .45, 10)
    # hollow log slide
    (x0, y0, z0), (x1, y1, z1) = L['slide']
    hollow_log(s, (x0, y0 + 1.3, z0), (x1, y1 + 1.2, z1), 1.8, 1.7)
    for i in range(9):
        q = V((x0, y0, z0)).lerp(V((x1, y1, z1)), i / 8); s.blob(M('moss'), q.x + jit(.3), q.y + 2.95, q.z + jit(.3), .8, (1.2, .3, 1.2), sub=1)
    for i in range(5):
        q = V((x0, y0, z0)).lerp(V((x1, y1, z1)), i / 4)
        g = G(q.x, q.z)
        if q.y - g > .3: s.rock(M('rock'), q.x, g + (q.y - g) * .4, q.z, 1.6, (1, max(.6, (q.y - g) * .6), 1))
        s.post(q.x, g - 1, q.z, 1.6, q.y - g + 4)
    for i in range(8):
        q = V((x0, y0, z0)).lerp(V((x1, y1, z1)), i / 7); tuft(s, q + V((jit(.5), 3.0, jit(.5))), .6)
    # reeds and grass clumps framing the yard
    for i in range(200):
        a = rnd(0, TAU); d = rnd(14, 30); x, z = math.sin(a) * d, 8 + math.cos(a) * d * 1.1
        if math.hypot(x - hx, z - hz) < 10 or (abs(x) < 4 and z > 20) or math.hypot(x + 17, z) < 3 or math.hypot(x + 14, z - 17) < 5 or math.hypot(x - 11, z - 19) < 4 or (x > 10 and abs(z - 6) < 5) or G(x, z) < -.9: continue
        tuft(s, (x, G(x, z), z), rnd(.5, 1.1))
    # mushrooms and stones around the yard edge
    for i in range(30):
        a = rnd(0, TAU); d = rnd(15, 22); x, z = math.sin(a) * d * .9, 8 + math.cos(a) * d * 1.2
        if z < -6 or x > 13: continue
        s.rock(M('rock'), x, G(x, z), z, rnd(.2, .6), sub=1)

    variants(s, G, L)
    s.export('assets/swamp/home.glb')


def variants(s, G, L):
    with s.part('only_camp'):
        cols = [('#c8a878', '#8a4a30'), ('#b8a888', None), ('#a88868', '#c8b088'), ('#8a8a60', None), ('#c0a070', '#5a6a80')]
        for i, (x, z, yaw) in enumerate(L['tents']):
            c, c2 = cols[i % 5]
            with s.at(x, 0, z, yaw):
                if i % 3 == 1: pavilion(s, 2.2, 2.0, '#b89868', '#8a6a48', 10)
                else: tent(s, 3.6, 4, 3.0, c, c2)
        for (x, z) in L['fires']:
            with s.at(x, 0, z): campfire(s)
        for (x, z, yaw) in ((-8, 8, 0), (10.8, 4, 1.57), (-4, 22, .2), (9.8, 17, 1.4)):
            with s.at(x, 0, z, yaw): log(s, BARK, (-1.2, .28, 0), (1.2, .28, 0), .3)
        with s.at(-1.5, 0, 21): tripod_pot(s)
        with s.at(17, 0, 26, .6): cart(s); s.solid(0, 0, 0, 2, 1.5, 3)
        for (x, z) in ((-10, 12), (14, -2), (-6, 27), (5, 26)):
            with s.at(x, 0, z, rnd(0, 3)): crate(s, .8); s.solid(0, 0, 0, .8, .8, .8, nocam=True)
            with s.at(x + .9, 0, z + .3): sack(s)
        bunting(s, (-12, 3.2, 9), (-9, 3.4, 25), 1.0, ['#c8b8a0', '#8a6a5a', '#7a8a9a'], 7, cloth=True)
    with s.part('only_empty'):
        for i, (x, z, yaw) in enumerate(L['tents'][:5]):
            with s.at(x, 0, z, yaw):
                s.rod(WOOD, (-1, 0, 0), (.5, 1.6, .3), .05); s.rod(WOOD, (1, .05, -1), (-.5, .1, 1.5), .05)
                s.grid(M('cloth', '#a89878'), lambda u, v: ((u - .5) * 3, .05 + .5 * max(0, 1 - math.hypot(u - .6, v - .5) * 2.5) + .05 * nz(u * 6, v * 6, i), (v - .5) * 3), 8, 8, two=True)
        for (x, z) in L['fires']:
            with s.at(x, 0, z): campfire(s, lit=False)
        for i in range(16):
            x, z = rnd(-11, 11), rnd(0, 24)
            k = i % 4
            with s.at(x, 0, z, rnd(0, 6)):
                if k == 0:
                    with s.at(0, .35, 0, rz=PI / 2): barrel(s, .35, .9)
                elif k == 1: s.torus(M('hay'), 0, .1, 0, .5, .14, n=12, k=5)
                elif k == 2: crate(s, .6)
                else: s.box(WOOD, 0, 0, 0, 1.6, .06, .25)
    with s.part('only_wall'):
        P = curve([(x, 0, z) for x, z in L['wall']], 6)
        for i in range(0, len(P) - 1, 2):
            a, b = P[i], P[min(i + 2, len(P) - 1)]
            if abs(a.x + 1.5) < 1.6: continue
            log(s, M('bark', '#c8c0b0'), a + V((0, .14, 0)), b + V((jit(.1), .16, jit(.1))), rnd(.1, .16), 7)
            if i % 4 == 0: log(s, M('bark', '#c8c0b0'), a + V((.3, .36, 0)), b + V((.2, .34, .1)), .1, 6)
            s.rock(M('rock'), a.x, 0, a.z + .3, rnd(.18, .3), sub=1)
            if i % 4 == 2: log(s, WOOD, (a.x, -.1, a.z), (a.x + jit(.1), .9, a.z), .07, 6)
    with s.part('only_party'):
        ax, az = L['arch']
        with s.at(ax, 0, az - 1.5):
            pts = [(math.cos(a) * 2.6, 1.2 + math.sin(a) * 2.8 if 0 <= a <= PI else 0, 0) for a in [PI * i / 12 for i in range(13)]]
            pts = [(2.6, 0, 0)] + pts + [(-2.6, 0, 0)]
            s.tube(BARK, pts, .14, 8, wob=.15)
            s.tube(M('foliage'), [(p[0] + .15 * math.sin(i * 2), p[1], .15 * math.cos(i * 2)) for i, p in enumerate(curve(pts, 3))], .08, 5)
            for i, p in enumerate(curve(pts, 3)):
                if p[1] > .6: blossom(s, (p[0] + jit(.2), p[1] + jit(.2), p[2] + .15 + jit(.1)), .16, pick(['#f4a0c0', '#fff0f0', '#f0d060', '#d080c0']))
            for sg in (-1, 1): s.post(sg * 2.6, 0, 0, .25, 3)
        s.box(M('cloth', '#e8dcc8'), ax, 0, az + 5, 2.2, .03, 12, b=0)
        poles = [(-11, 4), (11, 8), (-12, 20), (10, 22), (0, 25), (-6, -6), (6, -6)]
        for (x, z) in ((0, 4), (-6, 13), (6, 13), (0, 20)): s.light(x, 5, z, '#ffc890', 40, 22)
        for x, z in poles:
            log(s, BARK, (x, 0, z), (x, 5.2, z), .1, 6); s.ball(glow('#ffd080', 3), x, 5.3, z, .2, n=8)
        C = ['#e86a8a', '#f0c040', '#80c050', '#60a0e0', '#f09040']
        for i, j in ((0, 1), (0, 3), (2, 1), (2, 3), (5, 0), (6, 1), (4, 0), (4, 1), (5, 6)):
            bunting(s, (poles[i][0], 5, poles[i][1]), (poles[j][0], 5, poles[j][1]), 1.0, C, 16)
        x, z, yaw = L['band']
        with s.at(x, 0, z, yaw): bandstand(s)
        for (x, z, yaw) in ((-11, 7, 1.57), (8, 16, -1.9)):
            with s.at(x, 0, z, yaw):
                table(s, 3.4, 1.2, 1.0, solid=True); s.box(LINEN, 0, 1.0, 0, 3.5, .02, 1.3, b=0)
                drape(s, LINEN, 3.5, .35, 0, .66, .65, 10, .02, nv=1)
                for i in range(6):
                    with s.at(-1.4 + i * .55, 1.02, jit(.25)):
                        if i % 2: pot(s, .18, .14, M('ceramic'), 3); [s.ball(gloss(pick(['#c03020', '#e0a020', '#70a030'])), jit(.08), .16, jit(.08), .07, n=6) for _ in range(3)]
                        else: mug(s, r=.08, h=.2)
        with s.at(4.5, 0, 5.5):
            s.cyl(PLANK, 0, 0, 0, .9, .9, n=16); s.cyl(LINEN, 0, .9, 0, 1.0, .03, n=16, b=0); cake(s, 0, .93, 0); s.post(0, 0, 0, .9, 1, nocam=True)
            s.mark('cake', 0, 1.83, 0); s.mark('cakeBy', -1.6, 0, 1.0, 2.1)
        for i in range(10):
            x, z = poles[i % 7]; 
            for k in range(2):
                e = V((x + jit(.8), 3.6 + rnd(0, 1), z + jit(.8)))
                s.ball(gloss(pick(C)), e.x, e.y, e.z, .3, (1, 1.2, 1), n=10); s.rod(LINEN, (x, 2.2, z), e - V((0, .35, 0)), .008, n=3, cap=False)


if __name__ == '__main__':
    run({'home': build})
