"""Shrek's swamp: the stump house, outhouse, mud shower, pond and the log slide."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from craft import *
from house import house, PALE, BARK, ROOT, HEART, TURF, EARTH, ROCK
from homely import *

POST = lit('bark', (1.7, 1.6, 1.5), var=.06, uv=1.0, moss=.2)
grime = lambda v, u: .62 + .38 * smooth(v * 2.5)
GLASSY = tex('mirror', rough=.12, glow=.35, metal=.3)


def pane(s, pts):
    s.mesh(GLASSY, [(x, y, .01) for x, y in pts], [list(range(len(pts)))], [[(x + .5, y / 1.2 + .5) for x, y in pts]])


def crescent(r=.24):
    """Outline of a crescent moon opening to the right."""
    c2, r2 = r * .5, r * .86
    x = (r * r - r2 * r2 + c2 * c2) / (2 * c2); y = math.sqrt(r * r - x * x)
    a0, a1 = math.atan2(y, x), math.atan2(y, x - c2)
    return [(math.cos(a) * r, math.sin(a) * r) for a in [lerp(a0, TAU - a0, i / 18) for i in range(19)]] + \
           [(c2 + math.cos(a) * r2, math.sin(a) * r2) for a in [lerp(TAU - a1, a1, i / 14) for i in range(1, 14)]]


def outhouse(s, ground=lambda x, z: 0):
    """A tall, tapering privy of split boards between four lashed posts. Door faces +Z."""
    W, D, H = 2.7, 2.5, 3.5
    taper = .12
    o = s.w((0, 0, 0)); inv = s.stack[-1].inverted(); X = s.stack[-1].copy()
    def lean(p):
        q = inv @ p; k = 1 - taper * clamp(q.y / H); h = max(0, q.y)
        return X @ V((q.x * k + .03 * h + .02 * nz(q.y, 1), q.y + .06 * q.x * clamp(q.y / H), q.z * k))
    roof = lambda z: H + .25 * (z / D)  # higher at the front
    with s.bend(lean):
        # back and sides
        with s.at(0, 0, -D / 2, PI): hewnwall(s, PALE, -W / 2, W / 2, -.3, roof(-D / 2) + .3, w=.36, t=.1, seg=5, col=grime, rough=1.5)
        for sg in (-1, 1):
            with s.at(sg * W / 2, 0, 0, sg * PI / 2):
                hewnwall(s, PALE, -D / 2, D / 2, -.3, H, w=.36, t=.1, seg=5, col=grime, rough=1.5, top=lambda x, sg=sg: roof(-x * sg) + .3)
                spar(s, PALE.k(.8), (-D / 2 + .1, .5, .08), (D / 2 - .1, 2.6, .08), .16, .06)
        # front jambs and the valance of pointed boards
        dw, dh = 2.0, 2.95
        for sg in (-1, 1): hewn(s, PALE, sg * (dw / 2 + .17), -.3, D / 2, .36, roof(D / 2) + .3, .1, 1.5, seg=5, col=grime)
        n = 7
        for i in range(n):
            x = -W / 2 + (i + .5) * W / n; bw = W / n
            low = dh + .05 + .22 * math.cos(x / W * PI) - .1
            hewn(s, PALE, x, low, D / 2 + .1, bw - .015, roof(D / 2) - low + .05, .07, 1.2, seg=2, bot=lambda u: abs(u) * .14 + jit(.02), top=lambda u, x=x: roof(D / 2) - low + .08 + jit(.03))
        # corner posts, lashed
        for sx in (-1, 1):
            for sz in (-1, 1):
                b = V((sx * W / 2, -.4, sz * D / 2)); t = V((sx * W / 2, roof(sz * D / 2) + .25, sz * D / 2))
                gnarl(s, POST, [b, b.lerp(t, .5) + V((jit(.04), 0, jit(.04))), t], .17, .13, n=10, depth=.1, flutes=4, step=.5)
                for y in (.55, 1.9, 3.1): lash(s, (b.x, y + jit(.1), b.z), UP, .15, 4, .028)
        # a crooked brace over the door
        gnarl(s, POST, [(.2, roof(D / 2) + .1, D / 2 + .2), (.6, 3.35, D / 2 + .22), (.75, 3.05, D / 2 + .22), (1.2, 2.8, D / 2 + .2)], .08, .07, n=7, step=.2)
        gnarl(s, POST, [(-1.25, 3.0, D / 2 + .2), (-.95, 3.3, D / 2 + .22), (-.6, 3.4, D / 2 + .2)], .07, .05, n=7, step=.2)
        # shed roof of overlapping slabs
        for i in range(7):
            x = -W / 2 - .1 + i * (W + .2) / 6
            spar(s, DARKWOOD, (x, roof(-D / 2) + .1 + jit(.02), -D / 2 - .4), (x + jit(.03), roof(D / 2) + .12 + jit(.02), D / 2 + .3 + jit(.06)), .46, .1)
        s.blob(TURF, 0, H + .2, -.1, 1.5, (1.05, .16, 1.0), sub=2, rough=.2, rx=-.1)
        gnarl(s, POST, [(-W / 2 - .4, roof(D / 2) + .02, D / 2 + .05), (W / 2 + .4, roof(D / 2) + .05, D / 2 + .05)], .11, .1, n=8, step=.6)
        gnarl(s, POST, [(-W / 2 - .4, roof(-D / 2), -D / 2), (W / 2 + .4, roof(-D / 2), -D / 2)], .11, .1, n=8, step=.6)
        # inside
        s.box(DARKWOOD.k(.6), 0, -.1, -.85, W - .2, .75, .6); s.cyl(BLACK, 0, .65, -.85, .26, .01, n=12, b=0)
        s.box(DARKWOOD.k(.6), 0, -.1, 0, W, .12, D)
        s.box(BLACK, 0, 0, -D / 2 + .08, W - .1, H - .2, .02, b=0)
        for sg in (-1, 1): s.box(BLACK, sg * (W / 2 - .08), 0, 0, .02, H - .2, D - .1, b=0)
        # the crescent-moon door, hinged on the right
        with s.prop('outdoor', 0, .04, D / 2 + .02, size=(dw, dh, .15), pivot=(dw / 2, 0, 0), hinge=1.9):
            top = lambda x: dh + .2 * math.cos(x / W * PI) - .12
            ws = [.3, .36, .3, .34, .28, .32]; k = dw / sum(ws); x = -dw / 2
            for bw in ws:
                bw *= k; cx = x + bw / 2
                hewn(s, PALE, cx, 0, jit(.008), bw - .012, dh, .1, 1.3, top=lambda u, cx=cx, bw=bw: top(cx + u * bw / 2), bot=lambda u: rnd(0, .06), seg=6, col=grime, bow=.005)
                x += bw
            moon = crescent(.27)
            s.extrude(BLACK, moon, .04, x=.08, y=2.2, z=.06, b=0)
            # rope pull on the hinge side, as in the film, and a knob
            s.box(IRON, -.62, 1.55, .06, .08, .1, .05, b=.01)
            s.tube(ROPE, curve([(-.62, 1.6, .08), (-.72, 1.35, .14), (-.64, 1.1, .14), (-.54, 1.3, .13), (-.6, 1.58, .08)], 4), .022, 5)
            s.ball(OAK, .72, 1.95, .1, .06, n=8)
            for y in (.6, 2.5): spar(s, DARKWOOD, (-.85, y, -.09), (.85, y, -.09), .16, .06)
            spar(s, DARKWOOD, (-.8, .65, -.09), (.8, 2.45, -.09), .14, .05, up=(0, 0, 1))
        # moss over the eaves
        for i in range(9):
            x = lerp(-W / 2 - .2, W / 2 + .2, i / 8) + jit(.1)
            if abs(x) < .7 and i % 2: continue
            beard(s, (x, roof(D / 2) + .2, D / 2 + .3), rnd(.5, 1.3) * (1.5 if abs(x) > .9 else .7), rnd(.6, 1.0), (.8, .9, .65), yaw=jit(.5), n=1, lean=(0, 0, .15))
        for sg in (-1, 1):
            for i in range(4):
                z = lerp(-1, 1, i / 3); beard(s, (sg * (W / 2 + .35), roof(z) + .12, z), rnd(.8, 1.8), .9, (.8, .9, .65), yaw=PI / 2, n=1, lean=(sg * .2, 0, 0))
        for i in range(14):
            z = rnd(-1.3, 1.3); shag(s, (rnd(-1.2, 1.2), roof(z) + .3, z), UP, rnd(.6, .9), .4, (.8, .9, .7), droop=.6)
    # growth round the foot
    g = lambda x, z, dy=0: (x, ground(x, z) + dy, z)
    for i in range(30):
        a = rnd(.8, TAU - .8); tussock(s, g(math.sin(a) * 1.75, math.cos(a) * 1.7, -.05), rnd(.5, .9), 2)
    blades(s, g(-2.1, 1.0, -.1), 12, 1.7, .05, '#3a5420', '#a0b050', lean=.8, seg=5, spread=.4)
    blades(s, g(2.0, -.2, -.1), 8, 1.3, .045, '#3a5420', '#a0b050', lean=.7, seg=4)
    cattails(s, g(2.8, -1.0, -.1), 6, 1.9); cattails(s, g(-2.8, -.4, -.1), 5, 1.7)
    fern(s, g(2.0, -1.8), 1.3); fern(s, g(-1.7, -1.9), 1.4)
    with s.at(*g(-1.7, 1.9, -.05)): stump(s, .22, .35, roots=4)
    for i in range(5): flag(s, ROCK, *g(jit(.3) + i * .12, D / 2 + .6 + i * 1.0, .05), rnd(.38, .48), .25, sc=1.2)
    s.solid(0, -.5, -D / 2, W, H, .25)
    for sg in (-1, 1): s.solid(sg * W / 2, -.5, 0, .25, H, D)


def shower(s):
    """A gnarled bough holds a tipping bucket of mud over a wallow."""
    tint = mossy(amt=.6)
    gnarl(s, ROOT, [(-1.7, -.5, -1.0), (-1.75, 1.2, -1.0), (-1.5, 2.8, -.8), (-.9, 4.0, -.4), (0, 4.45, 0), (.9, 4.4, .3)], .42, .13, n=12, depth=.16, flare=.5, col=tint, step=.3)
    for i in range(5):
        d = ring(i * 1.3 + .4); b = V((-1.7, .5, -1.0))
        gnarl(s, ROOT, [b, b + d * .7 - UP * .3, b + d * 1.4 - UP * .8], .2, .05, n=7, step=.3)
    gnarl(s, ROOT, [(-1.5, 2.9, -.8), (-2.2, 3.8, -1.2), (-2.5, 4.8, -1.0)], .16, .05, n=7)
    gnarl(s, ROOT, [(-.9, 4.0, -.4), (-1.0, 4.9, .2), (-.6, 5.5, .6)], .13, .04, n=6)
    leafy(s, (-.6, 5.7, .6), 1.1, 16, .7); leafy(s, (-2.5, 5.0, -1.0), 1.0, 14, .65)
    for p in ((-.9, 4.0, -.4), (.7, 4.35, .25), (-2.2, 3.9, -1.2)): beard(s, p, rnd(.8, 1.4), .8, (.8, .9, .65))
    s.post(-1.7, 0, -1.0, .45, 3)
    # hanging gear
    lash(s, (0, 4.45, 0), (1, 0, .3), .17, 4, .03)
    s.rope(ROPE, (0, 4.4, 0), (0, 4.05, 0), 0, .025)
    with s.prop('bucket', 0, 3.0, 0, size=(.8, .7, .8), pivot=(0, .4, 0), tilt=1.9):
        stave_bucket(s, .4, .62, 14, OAK, MUD)
        s.torus(MUD, 0, .6, 0, .38, .05, n=14, k=5, wob=.2)
    # pull rope over the bough, with a wooden toggle
    s.tube(ROPE, curve([(.3, 3.6, 0), (.55, 4.3, .15), (.72, 4.42, .22), (.78, 4.2, .25)], 4), .02, 5)
    with s.prop('toggle', .78, 1.75, .25, size=(.3, .1, .1), lift=-.35):
        s.rod(ROPE, (0, 0, 0), (0, 2.5, 0), .02, n=5)
        s.rod(OAK, (-.15, 0, 0), (.15, 0, 0), .035, n=6)
    # the wallow
    s.lathe(MUD, [(2.3, -.15), (2.0, .1), (1.7, .12), (1.5, .05), (0, .04)], n=28, wob=.15, sharp=80)
    for i in range(9):
        d = ring(rnd(0, TAU)) * rnd(1.6, 2.6); s.blob(MUD, d.x, 0, d.z, rnd(.15, .35), (1.3, .3, 1), sub=1)
    # towel bough arching behind
    gnarl(s, ROOT, [(-1.7, 1.3, -1.0), (-.9, 1.9, -1.9), (.4, 2.05, -2.4), (1.6, 1.7, -2.5), (2.5, .6, -2.3), (2.9, -.4, -2.1)], .24, .16, n=10, depth=.14, col=tint, step=.3)
    gnarl(s, ROOT, [(1.5, 1.75, -2.5), (2.3, 2.5, -2.8), (2.6, 3.3, -2.7)], .12, .04, n=6)
    towel(s, (-.3, 2.02, -2.15), (.8, 1.98, -2.45), 1.1)
    s.post(2.6, 0, -2.25, .3, 1.5, nocam=True)
    for i in range(10):
        a = rnd(1.6, 4.8); tussock(s, ring(a) * rnd(2.4, 3.0), rnd(.7, 1.1), 2)
    fern(s, (-2.6, 0, .2), 1.4); fern(s, (2.8, 0, -1.2), 1.2); cattails(s, (-.5, 0, -3.0), 6)


def washstand(s, L, G):
    x, z = L['basin']
    with s.at(x, G(x, z), z):
        stump(s, .4, 1.25, hollow=.22, roots=6)
        s.cyl(gloss('#5a6a2a', rough=.12), 0, 1.14, 0, .3, .01, n=16, b=0)
        for i in range(6):
            c = pick(['#b84a3a', '#6a9a40', '#c8a040']); a = rnd(0, TAU); o = V((jit(.15), 1.17, jit(.15))); d = ring(a)
            s.tube(gloss(c, rough=.35), [o - d * .08, o + UP * .02, o + d * .08], [.02, .035, .02], 6)
        # a long-handled brush resting across
        stick(s, (-.55, 1.3, .1), (.5, 1.32, -.15), .018, OAK, .01)
        for i in range(10): tussock(s, ring(i * .63) * .6, rnd(.35, .55), 2)
        s.post(0, 0, 0, .45, 1.25, nocam=True)
    x, z, yaw = L['mirror']
    with s.at(x, G(x, z), z, yaw):
        # a hollow snag with an arched niche
        def shell(u, v):
            a = lerp(.75, TAU - .75, u) if v < .62 else lerp(.75 * (1 - smooth((v - .62) / .12)), TAU - .75 * (1 - smooth((v - .62) / .12)), u)
            y = lerp(-.4, 5.5, v) + (1.2 * nz(math.cos(a) * 2, math.sin(a) * 2, 3) * smooth((v - .8) / .2))
            r = .95 + .7 * (1 - v) ** 4 - .2 * v + .08 * nz(math.cos(a) * 2, y, math.sin(a) * 2)
            return V((math.sin(a) * r, y, math.cos(a) * r - .55))
        skin(s, BARK, shell, 28, 16, lambda p, n, u, v: mossy(amt=.8)(v, .3 + .5 * nz(p.x, p.y * .5, p.z), p))
        skin(s, BARK, lambda u, v: (lambda p: V((p.x * .85, p.y, (p.z + .55) * .85 - .55)))(shell(u, v)), 28, 16, lambda p, n, u, v: .5, flip=True)
        for i in range(6):
            hewn(s, DARKWOOD, -.6 + i * .24, .6, -.08, .235, 2.2 - abs(i - 2.5) * .12, .06, seg=3)
        s.box(DARKWOOD.k(.5), 0, -.3, -.14, 1.6, 1.0, .1)
        for sg in (-1, 1): gnarl(s, ROOT, [(sg * .75, -.3, .1), (sg * .72, 1.5, .15), (sg * .6, 2.8, .12), (0, 3.5, .2)], .16, .12, n=8, step=.3)
        for i in range(5):
            d = ring(1.2 + i * .95); gnarl(s, ROOT, [d * .8 + V((0, .8, -.55)), d * 1.5 + V((0, .2, -.55)), d * 2.3 + V((0, -.3, -.55))], .3, .08, n=8, step=.4)
        gnarl(s, ROOT, [(.5, 4.2, -.8), (1.6, 5.4, -1.0), (2.4, 6.6, -.6)], .3, .08, n=8)
        leafy(s, (2.4, 7.0, -.6), 1.8, 26, 1.0); leafy(s, (0, 6.6, -.8), 1.6, 20, 1.0)
        beard(s, (1.6, 5.4, -1.0), 1.8, 1.0, (.8, .9, .65)); beard(s, (.3, 3.4, .3), .7, .8, (.8, .9, .65), yaw=0, n=1)
        # the mirror, in shards so it can fall away
        outline = [(-.42, -.5), (.3, -.55), (.46, -.1), (.38, .45), (-.05, .58), (-.44, .35), (-.48, -.1)]
        with s.prop('mirror', 0, 1.95, .0, size=(.9, 1.1, .05)):
            pane(s, outline)
        with s.prop('shards', 0, 1.95, .0, size=(.9, 1.1, .05), visible=False):
            for i in (0, 2, 3, 5):
                a, b = outline[i], outline[(i + 1) % 7]
                pane(s, [a, b, (b[0] * .55 + .05, b[1] * .5), (a[0] * .7, a[1] * .6 - .05)])
        for i in range(7):
            a, b = outline[i], outline[(i + 1) % 7]
            if i % 2 == 0: s.box(IRON, a[0], 1.95 + a[1], .03, .05, .05, .05, b=0)
        s.post(0, 0, -.6, 1.0, 5)
        for i in range(8): tussock(s, ring(rnd(1, 5.3)) * 1.5 + V((0, 0, -.5)), .7, 2)


def easel(s):
    """Three lashed poles holding a blank board. The board's face is at z = .3, from y 1.05."""
    for sg in (-1, 1): stick(s, (sg * .75, -.2, .2), (sg * .08, 2.75, .12), .05, bend=.015, n=7)
    stick(s, (0, -.2, -1.0), (0, 2.6, .1), .05, bend=.015, n=7)
    lash(s, (0, 2.55, .12), UP, .1, 4, .022)
    stick(s, (-.85, .98, .22), (.85, 1.0, .22), .05, bend=.01)
    with s.at(0, 1.0, .25): signboard(s, None, 1.4, 1.3, PALE, 5)
    for sg in (-1, 1): lash(s, (sg * .5, 1.0, .2), (1, 0, 0), .06, 3, .018)


def yard(s, L, G):
    x, z, yaw = L['chair']
    with s.at(x, 0, z, yaw):
        twig_chair(s); s.mark('chair', 0, 0, .1); s.solid(0, 0, 0, 1.1, 1.0, 1.0, nocam=True)
    with s.at(x + 1.7, 0, z + 1.5):
        low_table(s, .6, .5); s.post(0, 0, 0, .55, .5, nocam=True)
        with s.at(.15, .5, .1): tankard(s, 1.2)
    with s.at(x - 1.9, 0, z + 1.3, .3):
        chest_box(s); s.solid(0, 0, 0, 1.2, .8, .7, nocam=True)
        with s.at(.1, .8, 0): jug(s, 1.3)
    # stakes and old stumps off to the left
    for i in range(16):
        px, pz = -12.5 + rnd(-3, 3), -5.5 + rnd(-1.5, 3.5)
        if i % 4 == 0:
            with s.at(px, G(px, pz), pz): stump(s, rnd(.25, .4), rnd(.4, .9), roots=3)
        else: stake(s, px, pz, rnd(.8, 1.7), rnd(.07, .12), G(px, pz))
    for i in range(6): stake(s, 7 + i * .7 + jit(.3), -7.5 + i * .5 + jit(.4), rnd(.4, .9), .08)
    with s.at(9.5, 0, -9.2, -.9): woodstack(s); s.solid(0, 0, 0, 2.0, 1.1, 1, nocam=True)
    with s.at(6.6, 0, -8.0): stave_bucket(s, .35, .55, fill=gloss('#3a4a2a', rough=.1))
    with s.part('not_camp-party__signs'):
        for (x, z, yaw, i) in L['signs']:
            with s.at(x, G(x, z), z, yaw): warning(s, i, rnd(.95, 1.15))
            s.post(x, G(x, z) - .5, z, .3, 2.5, nocam=True)
    # a few flat stones pressed into the yard
    for i in range(10):
        x, z = rnd(-7, 7), rnd(-6, 20)
        if abs(x) < 1.5 and z > -4: continue
        flag(s, ROCK, x, G(x, z) + .03, z, rnd(.18, .35), .1)


def pond(s, L, G):
    px, pz, pr = L['pond']; W = L['water']
    # cypress knees
    n = 0
    while n < 34:
        x, z = px + rnd(-14, 18), pz + rnd(-20, 16); y = G(x, z)
        if not (W - .7 < y < W + .3) or (x < px and abs(z - pz) < 5): continue
        h = rnd(.5, 1.3)
        s.lathe(ROOT, [(.32, -.3), (.2, .15), (.13, h * .6), (.08, h * .9), (0, h)], x, y, z, n=8, wob=.25, sharp=80, s=rnd(.7, 1.2)); n += 1
    # a fallen trunk reaching into the water from the north bank
    a, b = V((px - 6, G(px - 6, pz - 15) + .4, pz - 15)), V((px - 1.5, W - .3, pz - 5.5))
    gnarl(s, BARK, [a, a.lerp(b, .4) + UP * .3, a.lerp(b, .7) + UP * .1, b], .6, .4, n=12, col=mossy(amt=.9), jag=1.0, step=.6)
    for i in range(7):
        d = V((jit(1), rnd(.2, 1.2), jit(.6))); gnarl(s, ROOT, [a, a + d * 1.0 + V((-.4, 0, -.5)), a + d * 1.8 + V((-.6, 0, -.8))], .2, .04, n=6, step=.5)
    gnarl(s, ROOT, [a.lerp(b, .5), a.lerp(b, .6) + V((1.2, 1.3, 0)), a.lerp(b, .65) + V((1.8, 2.0, .4))], .18, .05, n=6)
    # stones along the near bank
    for i in range(16):
        an = PI + rnd(-1.3, 1.3)
        if abs(an - PI) < .3: continue
        for k in range(30):
            d = 8 + k * .3; x, z = px + math.cos(an) * d, pz + math.sin(an) * d
            if G(x, z) > W - .1: break
        stone(s, ROCK, x, G(x, z), z, rnd(.3, .7), moss=.8)
    # a mooring post and a little jetty stub south of the entry
    for i in range(5):
        x = 13.2 + i * .4
        s.box(DARKWOOD, x, -.05 + jit(.01), 11.5 + jit(.05), .36, .08, 1.6 + jit(.15), b=.015, yaw=jit(.04))
    for x in (13.4, 14.8):
        for z in (10.8, 12.2): stick(s, (x, -2, z), (x, .5 if x > 14 else .1, z), .09, n=7)


def slide(s, L, G):
    """A giant split trunk, hollowed into a muddy chute, winding down the hill."""
    P = [V(p) for p in L['slide']]
    C = resample(P, 1.6); N = len(C)
    R_IN, TH = 2.3, .45
    frames = []
    for i, c in enumerate(C):
        T = (C[min(i + 1, N - 1)] - C[max(i - 1, 0)]).normalized(); sd = T.cross(UP).normalized(); up = sd.cross(T)
        frames.append((c + up * (R_IN - .25), sd, up, T))
    def sect(i, a, r):
        c, sd, up, T = frames[i]
        return c + sd * math.sin(a) * r - up * math.cos(a) * r
    # how far round the shell reaches: an open trough, closing into tunnels here and there
    tunnels = ((0, .07), (.36, .43), (.66, .72))
    def reach(i):
        t = i / (N - 1); k = max(smooth((t - a) / .03 + (1 if a == 0 else 0)) * smooth((b - t) / .03) for a, b in tunnels)
        return lerp(1.25 + .2 * nz(t * 20, 1), PI, k) * (1 - .5 * smooth((t - .93) / .07))
    def outer(u, v):
        i = min(N - 1, round(v * (N - 1))); A = reach(i); a = lerp(-A, A, u)
        return sect(i, a, R_IN + TH + .15 * nz(a * 2, i * .3) + .08 * math.sin(a * 9 + i * .2))
    def inner(u, v):
        i = min(N - 1, round(v * (N - 1))); A = reach(i); a = lerp(-A, A, u)
        return sect(i, a, R_IN + .05 * nz(a * 3, i * .5))
    skin(s, BARK, outer, 16, N - 1, lambda p, n, u, v: mossy(amt=.9)(v, n.y, p), flip=True)
    skin(s, lit('wood_beam', (1.3, 1.15, 1.0), var=0, wet=.6), inner, 12, N - 1, lambda p, n, u, v: .55 + .45 * abs(u - .5) * 2)
    skin(s, MUD, lambda u, v: sect(min(N - 1, round(v * (N - 1))), lerp(-.75, .75, u) + .1 * nz(v * 30, 2), R_IN - .06), 4, N - 1)
    for sg in (-1, 1):
        skin(s, HEART, lambda u, v, sg=sg: (lambda i: sect(i, sg * reach(i), lerp(R_IN, R_IN + TH, u)))(min(N - 1, round(v * (N - 1)))), 1, N - 1, flip=sg > 0)
    # props, branch stubs and growth
    for i in range(2, N - 3, 4):
        c, sd, up, T = frames[i]; base = C[i]; g = G(base.x, base.z)
        if base.y - g > 1.2:
            feet = []
            for sg in (-1, 1):
                f = base + sd * sg * (2.0 + (base.y - g) * .25); f.y = G(f.x, f.z) - .5; feet.append(f)
                gnarl(s, ROOT, [f, f.lerp(base + sd * sg * 1.5, .5) + sd * sg * .3, base + sd * sg * 2.0 + UP * .6], .45, .28, n=7, step=1.5)
            if base.y - g > 3:
                for k in (0, 1): s.rod(STICK, feet[k].lerp(base + sd * (1 - 2 * k) * 1.8, .25), feet[1 - k].lerp(base - sd * (1 - 2 * k) * 1.8, .8), .14, n=6)
        sg = pick((-1, 1)); o = sect(i, sg * 1.1, R_IN + TH)
        if R.random() < .6:
            e = o + sd * sg * rnd(1.5, 3) + UP * rnd(1, 2.5)
            gnarl(s, ROOT, [o - sd * sg * .3, o.lerp(e, .5) + UP * .3, e], .35, .12, n=7, jag=1, step=.8)
        if base.y - g < 4 and i < N - 6: s.post(base.x, g - 1, base.z, 2.2, base.y - g + 2.5, nocam=True)
    for i in range(0, N - 1):
        A = reach(i)
        for sg in (-1, 1):
            if A < 2.5:
                o = sect(i, sg * A, R_IN + TH * .6); c, sd, up, T = frames[i]
                shag(s, o, (sd * sg + UP * .6).normalized(), rnd(.6, .9), .5, (.9, 1, .8), droop=.9, rise=.3, out=sd * sg, seg=2)
        if A > 2.8:
            for _ in range(3):
                a = rnd(2.2, 4.0); o = sect(i, a, R_IN + TH); shag(s, o, (o - frames[i][0]).normalized(), 1.4, .8, (.9, 1, .8), seg=2)
    for a, b in tunnels:
        for t in (a, b):
            if t == 0: continue
            i = int(t * (N - 1)) + (2 if t == a else -2)
            for k in (-.6, 0, .6): beard(s, sect(i, PI + k * 1.6 + (.9 if k == 0 else 0), R_IN), rnd(.6, 1.0), .8, (.8, .9, .65), n=1)
    # the mouth at the top is the root plate of the fallen giant
    c, sd, up, T = frames[0]
    for k in range(12):
        a = k / 12 * TAU; d = sd * math.sin(a) - up * math.cos(a)
        gnarl(s, ROOT, [c + d * 2.4, c + d * 3.6 - T * .8, c + d * rnd(4.5, 6) - T * rnd(.5, 2)], .5, .08, n=7, step=.8)
    # the way up: a ladder of pegs on a trunk by the pond
    m = G.marks['slide']['at']; x, z = m[0] + 2.2, m[1] - 3.0; y = G(x, z)
    gnarl(s, BARK, [(x, y - 1, z), (x + .3, y + 4, z - .3), (x + 1.5, y + 9, z - 2), (x + 2, y + 16, z - 4)], 1.3, .8, n=14, flare=.5, col=mossy(amt=.6), step=1.0)
    d = V((-2.2, 0, 3.0)).normalized(); sd2 = d.cross(UP)
    for k in range(12):
        o = V((x + k * .08, y + .6 + k * .6, z - k * .1)) + d * 1.25 + sd2 * (.35 if k % 2 else -.35)
        s.rod(OAK, o - d * .4, o + d * .35, .06, n=6)
    s.rope(ROPE, V((x, y + 8, z)) + d * 1.5 + sd2 * .8, V((x, y + .8, z)) + d * 1.9 + sd2 * .8, .1, .03)
    with s.at(x + d.x * 1.6 + sd2.x * 1.6, y, z + d.z * 1.6 + sd2.z * 1.6, math.atan2(d.x, d.z)): warning(s, 6, .7, .9)
    s.post(x, y - 1, z, 1.5, 10)
    leafy(s, (x + 2, y + 17, z - 4), 4, 40, 2.2); leafy(s, (x + 5, y + 15, z - 2), 3, 26, 1.8)
    gnarl(s, ROOT, [(x + 1.8, y + 12, z - 3), (x + 4, y + 14, z - 2.4), (x + 5, y + 15, z - 2)], .5, .15, n=8, step=1)


def build():
    G = Ground('swamp-home', -60, -60, 60, 70, 1); L = G.L
    s = Scene('home', reach=2.5)
    hx, hz = L['house']
    with s.at(hx, 0, hz): house(s)
    x, z, yaw = L['outhouse']
    with s.at(x, G(x, z) - .05, z, yaw): outhouse(s, lambda a, b: (lambda w: G(w.x, w.z) - w.y)(s.w((a, 0, b))))
    x, z, yaw = L['shower']
    with s.at(x, 0, z, yaw): shower(s)
    washstand(s, L, G)
    x, z, yaw = L['easel']
    with s.part('not_camp-party__easel'), s.at(x, 0, z, yaw + PI):
        easel(s); s.post(0, 0, 0, .5, 2, nocam=True)
        with s.at(1.3, 0, -.3): stave_bucket(s, .22, .35, 10, fill=gloss('#6a8a2a', rough=.3))
        with s.at(1.6, 0, .3): stave_bucket(s, .18, .3, 10, fill=gloss('#8a2a20', rough=.3))
    yard(s, L, G)
    pond(s, L, G)
    slide(s, L, G)
    s.export('assets/swamp/home.glb', rays=10)


if __name__ == '__main__':
    run({'home': build})
