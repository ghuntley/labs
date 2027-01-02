"""Fiona's childhood bedroom: mauve paper, cream joinery, cusped arches, a canopy bed and the toys she left behind."""
from furnish import *
import castle

AO = dict(rays=14, dist=2.0, strength=0.68)
CREAM, MAUVE, WOOD, ROSE, GOLD, PLUM = '#e2d6c2', '#a08a9c', '#7a4632', '#8e4a5a', '#c8a450', '#6e5a70'
H = 5.0


def cusped(cx, y0, w, h, r=0.45, n=6):
    """Opening whose head steps in through two quarter rounds, as in Fiona's tower."""
    a = w / 2; r2 = r * .8; s = y0 + h - r - r2
    L = [(cx - a, y0), (cx - a, s)] + arc(cx - a + r, s, r, PI, PI / 2, n)[1:] + arc(cx - a + r + r2, s + r, r2, PI, PI / 2, n)[1:]
    return L + [(2 * cx - x, y) for x, y in reversed(L)]


def surround(k, o, w=.16, d=.08, z=0.0, closed=False):
    with k.use('paint', CREAM): mould(k, o, [(w, 0), (w * .92, d * .6), (w * .75, d), (w * .5, d * .55), (w * .25, d * .7), (w * .1, d * .3), (0, 0)], z, closed)


def quatrefoil(k, x, y, r, z=0.0, c='#5a6aa8'):
    o = [(x + math.cos(a) * r * (.8 + .2 * math.cos(a * 4)), y + math.sin(a) * r * (.8 + .2 * math.cos(a * 4))) for a in np.linspace(0, TAU, 33)[:-1]]
    with k.use('paint', CREAM):
        mould(k, circle(r * 1.35, 24, x, y), [(r * .3, 0), (r * .2, r * .25), (0, r * .15)], z, True)
    with k.use('gloss', c): k.shape(o, z + .01)
    with k.use('paint', CREAM): k.shape(circle(r * 1.36, 24, x, y), z + .004, [o])


def wainscot2(k, w, h=1.0, cuts=()):
    """Cream dado of little arched panels."""
    with k.use('paint', CREAM):
        for a, b in spans(w, cuts):
            L = b - a
            if L < .2: continue
            k.face((a, 0, .02), (L, 0, 0), (0, h, 0), 1.0)
            trim_x(k, a, b, h - .03, .02, .09, .07, 'crown'); trim_x(k, a, b, 0, .02, .16, .05, 'base')
            n = max(1, round(L / .5)); pw = L / n
            if pw < .3: continue
            with k.fine():
                for i in range(n): mould(k, opening(a + pw * (i + .5), .26, pw - .12, h - .4, 'round', 6), [(.03, 0), (.02, .025), (0, .025), (-.015, 0)], .02, True)


def pilaster2(k, x, w=.36, d=.1):
    with k.use('paint', CREAM):
        fbox(k, x, 0, 0, w + .1, 1.05, d + .06, skip='nb'); fbox(k, x, 1.05, 0, w, H - 1.6, d, skip='ntb')
        fbox(k, x, H - .62, 0, w + .12, .14, d + .07); fbox(k, x, 1.05, 0, w + .14, .06, d + .09)
        with k.fine(): panel(k, x, 2.7, w - .14, 2.8, d, .02, .03, 'flat')


def tall_window(k, x, y0=1.0, w=1.0, h=2.9, drape='#d8c8d8'):
    o = opening(x, y0, w, h, 'round', 12)
    surround(k, o, .16, .09)
    with k.use('paint', CREAM):
        reveal(k, o, 0, .4); k.box(x, y0 - .08, .06, w + .5, .08, .3, b=.02)
        glazing(k, x, y0, w, h, 'round', -.3, 2, 4, .045)
        with k.fine():
            for s in (-1, 1): bracket(k, x + s * w * .4, y0 - .08, 0, .25, .15, .08)
    for s in (-1, 1):
        a, b = (x - w / 2 - .3, x - w / 2 + .25) if s < 0 else (x + w / 2 - .25, x + w / 2 + .3)
        with k.use('satin', drape): hang(k, a, b, .05, y0 + h + .25, .16, 4, .05, (.38, s, .6), 10, 4)
        cord(k, [((a if s < 0 else b) - s * .02, 1.3, .2), ((a + .12 if s < 0 else b - .12), 1.25, .28), ((a + .22 if s < 0 else b - .22), 1.28, .2)], .012)
    with k.use('satin', drape): edge = swag(k, x - w / 2 - .35, x + w / 2 + .35, y0 + h + .35, .45, .24, 3, .04, 10)
    with k.use('satin', GOLD): k.tube(edge, .012, 4, cap=False)
    return o


def french(k, w, h, s):
    with k.use('paint', CREAM):
        o = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]; inner = [(-w / 2 + .1, .5), (w / 2 - .1, .5), (w / 2 - .1, h - .1), (-w / 2 + .1, h - .1)]
        k.prism(o, -.03, .03, [inner], b=.008)
        for i in range(1, 6): k.box(0, .5 + i * (h - .6) / 6, 0, w - .2, .03, .04, b=0)
        k.box(0, .5, 0, .03, h - .6, .04, b=0)
        for f in (0, PI):
            with k.at(yaw=f):
                panel(k, 0, .26, w - .2, .32, .03, .015, .03)
                knob(k, (w / 2 - .06) * (-s if f == 0 else s), 1.15, .03, .025)
    with k.use('glass', '#b8c8e0'): k.shape(inner, 0); k.shape(inner, 0, back=True)


def oak_leaf(k, w, h, s):
    with k.use('walnut', '#6e4430'):
        k.box(0, 0, 0, w, h, .08, b=.01)
        for f in (0, PI):
            with k.at(yaw=f):
                panelling(k, -w / 2, w / 2, 0, h, 1, z=.04, stile=.11, d=.025, weights=[1, 2.2, .8])
                knob(k, (w / 2 - .07) * (-s if f == 0 else s), 1.05, .065, .03)


def canopy_bed(k):
    """Head toward -Z. Mattress top 0.7, canopy underside 3.3."""
    w, l, top, ch = 2.5, 2.9, .7, 3.3
    with k.use('painted', CREAM):
        k.box(0, .22, 0, w, .2, l, b=.02)
        for sx in (-1, 1):
            for sz in (-1, 1):
                x, z = sx * w / 2, sz * l / 2
                k.box(x, 0, z, .14, .95, .14, b=.015)
                k.lathe([(.07, .95), (.075, 1.0), (.045, 1.05), (.075, 1.25), (.07, 1.4), (.04, 1.6), (.055, 1.65), (.04, 1.7), (.035, 3.1), (.06, 3.2), (.06, ch)], x, 0, z, 12, hard=70)
                with k.use('gold', GOLD): k.lathe([(.05, 0), (.03, .05), (.07, .14), (.03, .24), (0, .36)], x, ch + .32, z, 10, hard=70); k.torus(x, 1.65, z, .058, .012, 12, 4)
        # headboard and low footboard
        hb = [(-w / 2, .3), (w / 2, .3), (w / 2, 1.3)] + [(w / 2 - w * t, 1.3 + .45 * math.sin(PI * t) ** 1.5) for t in np.linspace(0, 1, 17)[1:-1]] + [(-w / 2, 1.3)]
        k.prism(hb, -l / 2 - .06, -l / 2 + .02, b=.02)
        fb = [(-w / 2, .3), (w / 2, .3), (w / 2, .78)] + [(w / 2 - w * t, .78 + .12 * math.sin(PI * t)) for t in np.linspace(0, 1, 13)[1:-1]] + [(-w / 2, .78)]
        k.prism(fb, l / 2 - .03, l / 2 + .04, b=.015)
        with k.use('gold', GOLD):
            k.tube([(x, y - .06, -l / 2 + .03) for x, y in hb[3:-1]], .015, 5, cap=False); k.tube([(x, y - .05, l / 2 + .05) for x, y in fb[3:-1]], .012, 5, cap=False)
            for s in (-1, 1): scroll(k, s * .22, 1.86, -l / 2, .4, s, .06)
            relief(k, heart(.22, 0, 1.88), -l / 2 - .03, .05, .01)
        for s in (-1, 1): k.box(0, ch, s * l / 2, w + .12, .3, .1, b=.02); k.box(s * w / 2, ch, 0, .1, .3, l + .12, b=.02)
        with k.use('gold', GOLD):
            for s in (-1, 1): k.box(0, ch + .26, s * l / 2, w + .16, .04, .14, b=0); k.box(s * w / 2, ch + .26, 0, .14, .04, l + .16, b=0)
    # tufted headboard
    with k.use('cloth', '#b07a98'):
        A, B = np.meshgrid(np.linspace(-1, 1, 33), np.linspace(0, 1, 13)); top_ = 1.22 + .42 * np.cos(A * PI / 2) ** 1.5
        X, Y = A * (w / 2 - .14), .75 + B * (top_ - .75); q = np.abs(np.sin((X + Y) * 11)) * np.abs(np.sin((X - Y) * 11))
        edge = np.minimum(1, np.minimum((1 - np.abs(A)) * 8, np.minimum(B, 1 - B) * 6))
        k.grid(np.dstack([X, Y, -l / 2 + .02 + (.02 + .05 * q ** .5) * edge]), C=np.repeat((.7 + .3 * q ** .5)[..., None], 3, -1))
    with k.use('fabric', '#efe8e0'): soft(k, 0, .4, 0, w - .08, .29, l - .1, .08, 2)
    with k.use('satin', '#a87a88'):
        sheet(k, -w / 2 + .06, w / 2 - .06, -.45, l / 2 - .1, top - .005, .3, (1, 1, 0, 0), .1, .025, .006, C=lambda U, W, G: np.repeat((.88 + .12 * np.abs(np.sin((U + W) * 9) * np.sin((U - W) * 9)))[..., None], 3, -1))
    with k.use('fabric', '#f2ece6'): soft(k, 0, top - .03, -.5, w - .04, .06, .28, .03, 1)
    with k.use('cloth', PLUM): sheet(k, -w / 2 + .05, w / 2 - .05, .75, 1.25, top + .012, .36, (1, 1, 0, 0), .1, .02, .004)
    for s in (-1, 1):
        with k.at(s * .58, top + .1, -l / 2 + .32, rx=.55), k.use('fabric', '#f4eee8'): pillow(k, 0, 0, 0, 1.0, .24, .55)
        with k.at(s * .5, top + .14, -l / 2 + .55, s * .15, rx=.9), k.use('cloth', '#c89ab0' if s < 0 else '#8a78b0'): pillow(k, 0, 0, 0, .5, .18, .45, 6)
    # canopy lining, valances and hangings
    with k.use('satin', '#c8b4b8'): k.face((-w / 2, ch + .02, -l / 2), (w, 0, 0), (0, 0, l))
    for px, pz, yaw, ww in ((0, l / 2 + .06, 0, w), (w / 2 + .06, 0, PI / 2, l), (-w / 2 - .06, 0, -PI / 2, l)):
        with k.at(px, 0, pz, yaw):
            for i in range(3):
                a = -ww / 2 + ww * i / 3
                with k.use('satin', '#c0a4b0'): e = swag(k, a, a + ww / 3, ch + .12, .3, .02, 2, .03, 8)
                with k.use('satin', GOLD), k.fine(): k.tube(e, .01, 4, cap=False)
                if i: tassel(k, a, ch + .05, .06, 1.3)
            if yaw:
                inner = -1 if yaw > 0 else 1  # hangings gathered at the head posts only, so sleepers stay in view
                x0 = -ww / 2 if inner < 0 else ww / 2 - .9
                with k.use('satin', '#c0a4b0'): hang(k, x0, x0 + .9, .05, ch, -.02, 5, .06, (.36, inner, .72), 12, 4, both=True)
                tassel(k, (x0 + .15) if inner < 0 else (x0 + .75), 1.2, .12, 1.6)
    with k.use('satin', '#a08898'): hang(k, -w / 2, w / 2, 1.2, ch, -l / 2 - .1, 10, .04, rows=3, per=4)


def shade_lamp(k, x, y, z, s=1.0, c='#e8c8b0'):
    with k.at(x, y, z, sc=s):
        with k.use('gloss', '#c0a4b0'): turn(k, [(0, 0), (.09, 0), (.09, .02), (.05, .05), (.11, .16), (.09, .25), (.03, .32), (.02, .42)], n=14, sub=2)
        with k.use('ember', k.tint(c, .5)):
            revolve(k, [(.2, .36), (.17, .46), (.12, .6)], n=32, lobes=16, amp=.03, C=lambda t, a, G: ramp((1.2, 1.1, 1), (.8, .7, .7), t))
            k.lathe([(.115, .6), (.195, .36)], n=16)
        with k.use('satin', GOLD): k.torus(0, .36, 0, .2, .008, 16, 3)
    glowpt(k, (x, y + .48 * s, z), .8 * s)


def mantel(k):
    """Carved stone chimneypiece. Front at z=+.4, shelf top 1.4."""
    o = [(-.75, 0)] + arc(-.4, .6, .35, PI, PI / 2, 6) + arc(.4, .6, .35, PI / 2, 0, 6) + [(.75, 0)]
    with k.at(0, 0, .3):
        with k.use('honed', '#d8ccb8'):
            skin(k, -1.35, 1.35, 0, 1.3, [o], .7)
            for s in (-1, 1):
                k.box(s * 1.35, 0, -.35, .02, 1.3, .7, b=0)
                k.box(s * 1.12, 0, .02, .4, .2, .16, b=.02); k.box(s * 1.12, .2, 0, .3, .8, .1, b=.015)
                with k.fine():
                    for i in (-1, 0, 1): fbox(k, s * 1.12 + i * .08, .28, .05, .03, .64, .015)
                bracket(k, s * 1.12, 1.3, .0, .32, .14, .3)
            mould(k, o, [(.14, 0), (.12, .04), (.06, .05), (0, .02)])
            with k.fine():  # carved frieze
                for i in range(11):
                    x = -.85 + i * .17; mould(k, opening(x, 1.12, .1, .13, 'round', 4), [(.015, 0), (.01, .02), (0, .02)])
            k.box(0, 1.3, -.27, 3.0, .1, .84, b=.025)
            k.box(0, 0, .2, 2.2, .03, .5, b=.01)
        with k.use('soot', '#4a3c36'): k.face((-.8, 0, -.68), (1.6, 0, 0), (0, 1, 0)); k.face((-.8, .035, .3), (1.6, 0, 0), (0, 0, -1))
        fire_bed(k, 0, .03, -.35, .8, .3, 3)
    with k.use('paint', CREAM):
        k.box(0, 1.4, -.2, 2.4, H - 1.4, .4, b=.02)
        up = cusped(0, 1.75, 1.5, 2.2, .25)
        surround(k, up, .12, .07, 0)
        with k.use('papered', '#8a6c98'): k.shape(up, .01)
        course(k, -1.2, 1.2, H - .5, .4, .25, 0, 'crown', .4)
    quatrefoil(k, 0, 4.25, .13, .0)
    framed(k, 'roses', 0, 2.75, .95, 1.27, .02, fw=.1)


def armoire(k, w=2.3, h=3.0, d=.8):
    with k.use('walnut', '#8a5440'):
        k.box(0, .15, 0, w, h - .5, d, b=.02); k.box(0, .08, .01, w + .08, .12, d + .06, b=.02)
        for sx in (-1, 1):
            for sz in (-1, 1): turned(k, sx * (w / 2 - .1), 0, sz * (d / 2 - .1), .1, .07, 'bun', 8)
            turned(k, sx * (w / 2 - .04), .2, d / 2, h - .6, .05, 'spindle', 10)
        z = d / 2
        for s in (-1, 1):
            cx = s * w / 4.3
            fbox(k, cx, .62, z, w / 2.3 - .06, h - 1.05, .03)
            o = opening(cx, .8, w / 2.3 - .3, h - 1.45, 'round', 10)
            mould(k, o, [(.05, 0), (.04, .03), (0, .03), (-.03, 0)], z + .03, True)
            with k.use('walnut', '#9a644c'): relief(k, offset2(o, -.05), z + .03, .015, .012)
            with k.use('gold', GOLD), k.fine(): mould(k, offset2(o, -.12), [(.012, 0), (0, .008)], z + .045, True); relief(k, heart(.16, cx, h - 1.0), z + .045, .015)
            knob(k, s * .09, 1.45, z + .03, .03)
            fbox(k, cx, .26, z, w / 2.3 - .06, .3, .03); panel(k, cx, .41, w / 2.3 - .14, .24, z + .03, .015, .03); knob(k, cx, .41, z + .05, .025)
        course(k, -w / 2, w / 2, h - .4, .25, .14, z, 'crown', d); k.box(0, h - .17, .07, w + .28, .04, d + .14, b=0)
        crest_ = [(-w * .4 + w * .8 * t, h - .14 + .38 * math.sin(PI * t) ** 2) for t in np.linspace(0, 1, 17)]
        k.prism(crest_, z - .1, z + .05, b=.015)
        with k.use('gold', GOLD):
            k.tube([(x, y, z + .06) for x, y in crest_], .02, 5, cap=False)
            for s in (-1, 1): scroll(k, s * .25, h - .02, z + .07, .3, s, .07); finial(k, s * (w / 2), h - .14, z, .3, 8)


def bookcase2(k, w=2.0, h=2.4, d=.42):
    with k.use('walnut', WOOD):
        for s in (-1, 1): k.box(s * (w / 2 - .03), 0, 0, .06, h, d, b=.01); fbox(k, s * (w / 2 - .04), 0, d / 2, .1, h, .03)
        k.box(0, 0, -d / 2 + .01, w, h, .02, b=0); k.box(0, 0, 0, w, .5, d, b=.01)
        for s in (-1, 1): panel(k, s * w / 4.4, .27, w / 2.4, .36, d / 2, .02, .03); knob(k, s * .08, .3, d / 2 + .02)
        course(k, -w / 2, w / 2, h - .05, .14, .08, d / 2, 'crown', d); k.box(0, h - .04, .03, w + .1, .14, d + .06, b=0)
        rows = [.5, .98, 1.44, 1.9]
        for y in rows[1:]: k.box(0, y - .03, 0, w - .1, .03, d - .03, b=0)
    bookshelf(k, w - .16, 0, .5, .02, .36, .24); bookshelf(k, 1.1, -.37, .98, .02, .34, .24)
    put(k, 'china', .55, .98, 0, h=.34)
    bookshelf(k, w - .16, 0, 1.44, .02, .34, .22, .15)
    bookshelf(k, .9, .45, 1.9, .02, .3, .2)
    teddy(k, -.5, 1.9, .02, .3, .8)
    with k.use('gold', GOLD), k.fine():  # hoops on top
        for i in range(4):
            with k.at(-.6 + i * .4, h + .22, -.05, rx=PI / 2 - .25): k.torus(0, 0, 0, .12, .012, 14, 4)


def teddy(k, x, y, z, yaw=0, s=1.0, c='#a87a50'):
    with k.at(x, y, z, yaw, sc=s):
        with k.use('plush', c):
            k.ball(0, .13, 0, .11, 1.15, .95, 10); k.ball(0, .3, .01, .09, .95, n=10)
            for sg in (-1, 1):
                k.ball(sg * .07, .37, 0, .035, 1, .6, 6); k.ball(sg * .07, .05, .09, .045, .9, 1.4, 8); k.ball(sg * .11, .16, .04, .038, 1.5, 1, 6)
        with k.use('plush', '#d8c0a0'): k.ball(0, .28, .085, .04, .8, .7, 8)
        with k.use('gloss', '#1a1410'):
            k.ball(0, .295, .112, .012, n=6)
            for sg in (-1, 1): k.ball(sg * .035, .325, .088, .01, n=6)


def toy_chest(k):
    """Flat-topped painted chest, top at 0.8."""
    w, d = 1.1, .56
    with k.use('painted', '#c8a8b8'):
        k.box(0, .08, 0, w, .64, d, b=.015); k.box(0, .72, 0, w + .04, .08, d + .04, b=.02)
        for sx in (-1, 1):
            for sz in (-1, 1): turned(k, sx * .48, 0, sz * .22, .09, .05, 'bun', 8)
    with k.use('painted', CREAM):
        for sx in (-1, 1): fbox(k, sx * .5, .1, d / 2, .08, .6, .015)
        mould(k, [(-.42, .18), (.42, .18), (.42, .64), (-.42, .64)], [(.03, 0), (.02, .02), (0, .02)], d / 2, True)
    printq(k, 'toychest', 0, .41, .84, .46, d / 2 + .005)
    with k.use('brass', GOLD): fbox(k, 0, .66, d / 2 + .02, .07, .1, .012)


def vanity(k):
    with k.use('painted', '#ece2d6'):
        slabtop(k, 0, .9, 0, 1.8, .7, .04, .12)
        for s in (-1, 1):
            k.box(s * .62, .5, 0, .46, .36, .6, b=.01); k.box(s * .62, .46, 0, .48, .05, .62, b=.01)
            for j in range(2): panel(k, s * .62, .59 + j * .17, .4, .14, .3, .012, .02); knob(k, s * .62, .59 + j * .17, .315, .015)
            for sz in (-1, 1): cabriole(k, s * .78, sz * .24, .52, .035, s, sz)
        k.box(0, .74, 0, .8, .12, .58, b=.01); knob(k, 0, .8, .29, .015)
        for s in (-1, 1): turned(k, s * .52, .9, -.25, .95, .025, 'spindle', 8)
    o = [(px, 1.72 + py * 1.3) for px, py in circle(.42, 32)]
    with k.use('gold', GOLD):
        mould(k, o, [(.09, 0), (.08, .04), (.05, .05), (.02, .03), (0, .02)], -.28, True)
        for s in (-1, 1): scroll(k, s * .14, 2.36, -.25, .26, s, .07)
        relief(k, heart(.12, 0, 2.4), -.28, .04)
        k.shape(o, -.29, back=True)
    with k.use('pewter', '#c8ccd4'): k.shape(o, -.265)
    for i, c in enumerate(('#d890a8', '#90b0d8', '#b8d0a8', '#d8c080')): flagon(k, -.75 + i * .11, .9, -.15 + (i % 2) * .1, c, .55, 1 + i % 2)
    with k.use('cloth', ROSE): soft(k, .62, .9, -.05, .26, .12, .18, .02, 1)
    with k.use('gold', GOLD): k.box(.62, .95, -.05, .265, .015, .185, b=0)
    with k.use('gloss', '#e8e0ec'): turn(k, [(0, 0), (.04, 0), (.06, .08), (.03, .16), (.04, .2)], .35, .9, -.22, 12, 2)
    with detail(.6): arrangement(k, .35, 1.08, -.22, .13, ('#e88aa8', '#f4e8ec', '#c87ab0'), 8)


def pouf(k):
    with k.use('painted', '#ece2d6'):
        for i in range(4): a = i * PI / 2 + .78; cabriole(k, math.cos(a) * .17, math.sin(a) * .17, .3, .025, math.cos(a) * 1.4, math.sin(a) * 1.4)
    with k.use('cloth', ROSE): revolve(k, smooth([(.2, .28), (.26, .33), (.26, .42), (.2, .48), (0, .5)], 2), n=32, lobes=8, amp=.04)


def dollhouse(k):
    """A toy castle with an open front."""
    wall, roof = '#ecd8b8', '#7a6aa8'
    with k.use('painted', wall):
        k.box(0, 0, 0, .9, .04, .5, b=.01); k.box(0, .04, -.23, .9, .6, .03, b=0)
        for s in (-1, 1): k.box(s * .44, .04, 0, .03, .6, .5, b=0)
        k.box(0, .33, 0, .9, .025, .48, b=0); k.box(.05, .04, 0, .025, .6, .46, b=0); k.box(0, .63, 0, .96, .04, .54, b=.01)
        for s in (-1, 1): k.cyl(s * .52, 0, -.05, .13, .85, n=14); k.cyl(s * .52, .8, -.05, .15, .08, n=14)
    with k.use('papered', '#c0a4b0'): k.face((-.42, .05, -.21), (.84, 0, 0), (0, .58, 0))
    with k.use('scales', roof, uv=.25):
        curved_roof(k, .9, .5, .3, 0, .67, 0, .04, .3, 4)
        for s in (-1, 1): cone_roof(k, s * .52, .88, -.05, .15, .42, 14, 1.15, 1.3, 5)
    with k.use('gold', GOLD):
        for s in (-1, 1): finial(k, s * .52, 1.28, -.05, .08)
    with k.use('ember', '#a87840'):
        for s in (-1, 1):
            for y in (.3, .58): k.shape(opening(s * .52, y, .06, .11, 'round', 4), .083)
    # tiny furniture
    with k.use('cloth', '#b05a78'): k.box(-.2, .355, -.08, .2, .07, .24, b=.01)
    with k.use('walnut', WOOD): k.box(-.2, .355, -.2, .22, .16, .02, b=0); k.cyl(.25, .04, 0, .02, .1, n=6); k.cyl(.25, .14, 0, .1, .015, n=10); k.box(.3, .355, -.15, .14, .2, .08, b=0)
    with k.use('cloth', '#6a7ab0'): k.box(-.2, .04, -.12, .26, .1, .12, b=.02); k.box(-.2, .04, -.18, .26, .18, .04, b=.01)


def pennant2(k, name, x, y, w=1.2, tilt=0.0):
    with k.at(x, y, .015, rz=tilt): printq(k, name, 0, 0, w, w * .36, 0, shape=[(0, 0), (1, .5), (0, 1)])


def build(k):
    k.wear = 0.04; k.alias = {**FOLD, 'iron': 'ash', 'leaf': 'petal', 'crust': 'wood', 'soot': 'ash', 'paper': 'fabric'}
    R = Room(k, -6, -5, 6, 5, H)
    k.m('inlay', '#d8c8bc'); R.floor(0.75)
    carpet(k, 'rose', 0, 0.2, 5.4, 4.2, .012, PI / 2, '#e0d4d0', fringe='#b8a890')
    bal = cusped(0, 0, 2.6, 3.9, .3); door = opening(R.u('w', 2), 0, 1.8, 2.8, 'flat')
    niche_u = R.u('s', 1.6); niche = opening(niche_u, 1.08, 1.1, 2.5, 'round', 12)
    holes = {'n': [bal, opening(4.2, 1.0, 1.0, 2.9, 'round', 12)], 'w': [door], 's': [niche], 'e': []}
    with k.use('papered', MAUVE):
        for sd in 'nsew':
            with R.side(sd) as w:
                if holes[sd]: skin(k, -w / 2, w / 2, 0, H, holes[sd], .4)
                else: k.face((-w / 2, 0, 0), (w, 0, 0), (0, H, 0), 1.0)
    du = R.u('w', 2); fu = R.u('s', -1)
    cuts = {'n': [(-2.1, 2.1), (-5.7, -3.3)], 'w': [(du - 1.05, du + 1.05)], 's': [(fu - 1.4, fu + 1.4)], 'e': []}
    for sd in 'nsew':
        with R.side(sd) as w: wainscot2(k, w, 1.0, cuts[sd])
    with k.use('paint', CREAM):
        room_trim(k, -6, -5, 6, 5, H - .5, .4, .3, 'crown', [('n', -2.15, 2.15)]); room_trim(k, -6, -5, 6, 5, H - .62, .05, .04, 'band')
    for sd, us in (('n', (3.05, 5.6)), ('s', (-5.6, -2.75, 2.75, 5.6)), ('e', (-4.6, 1.45, 4.6)), ('w', (-4.6, 1.9, 4.6))):
        with R.side(sd):
            for u in us: pilaster2(k, u)
    # ceiling: plaster with a moulded oval and a rose
    with k.use('plaster', '#a89890'): R.ceiling(1.5)
    with k.use('paint', '#b8aa9c'), k.at(0, H, 0, rx=PI / 2):
        mould(k, rrect(10.4, 8.4, .3, 3), [(.2, 0), (.15, .08), (.05, .08), (0, 0)], 0, True)
        mould(k, [(px * 1.3, py) for px, py in circle(2.6, 48)], [(.14, 0), (.1, .06), (0, 0)], 0, True)
    with k.use('paint', CREAM): revolve(k, [(0, -.12), (.2, -.1), (.35, -.04), (.6, -.05), (.7, 0)], 0, H, .3, 32, lobes=16, amp=.08)
    put(k, 'chandelier', 0, 4.75, .3, h=1.15, hang=True); glowpt(k, (0, 3.95, .3), 1.3)

    with R.side('n'):
        tall_window(k, 4.2)
        # a deep, stepped portal around the balcony doors
        outer = cusped(0, 0, 3.5, 4.3, .5)
        with k.use('paint', CREAM):
            reveal(k, bal, 0, .4)
            k.prism([(-2.15, 0)] + outer + [(2.15, 0), (2.15, H), (-2.15, H)], 0, .22, caps=(False, True))
            mould(k, outer, [(.16, 0), (.14, .06), (.06, .07), (0, .03)], .22)
            mould(k, bal, [(.5, .2), (.4, .2), (.38, .12), (.22, .12), (.2, .05), (.1, .05), (0, 0)], 0)
            for s in (-1, 1):
                fbox(k, s * 2.0, 0, .2, .36, .6, .12, b=.02)
                with k.fine(): panel(k, s * 2.0, 1.4, .16, 1.2, .22, .015, .025, 'flat'); panel(k, s * 2.0, 3.4, .16, 1.4, .22, .015, .025, 'flat')
            k.prism([(-1.3, 3.4)] + [(x, max(y, 3.41)) for x, y in bal[2:-2]] + [(1.3, 3.4)], -.2, -.05)
        quatrefoil(k, 0, 3.64, .12, -.05)
        quatrefoil(k, 0, 4.68, .13, .22)
        for s in (-1, 1):
            for p in wall_sconce(k, s * 2.0, 2.3, .22, 1.0, 1): k.extras.setdefault('glows', []).append([round(float(v), 2) for v in p] + [.5])
    double_door(k, 'balcony_doors', 2.6, 3.4, fn=french)
    with R.side('w'):
        with k.use('walnut', '#6a4030'):
            mould(k, door, [(.2, 0), (.18, .08), (.08, .1), (0, .06)], 0); reveal(k, door, 0, .4, False)
            course(k, du - 1.2, du + 1.2, 3.0, .22, .18, 0, 'crown', .0); k.box(du, 3.2, .1, 2.75, .04, .2, b=0)
    double_door(k, 'door', 1.8, 2.8, fn=oak_leaf)

    # niche in the south wall
    with R.side('s'):
        surround(k, niche, .16, .09)
        with k.use('paint', CREAM): reveal(k, niche, 0, .4); k.box(niche_u, 1.0, .04, 1.5, .08, .24, b=.02)
        with k.use('papered', '#6e5a90'): k.shape(niche, -.38)
        put(k, 'china', niche_u, 1.08, -.16, h=.75)
        with detail(.6): arrangement(k, niche_u, 1.8, -.14, .3, ('#d8607a', '#f0c0cc', '#f4ece4'), 14)

    # bed and bedside tables
    with k.at(4.3, 0, -1.5, -PI / 2): canopy_bed(k)
    for z in (-3.35, 0.35):
        with k.at(5.62, 0, z, -PI / 2): commode(k, .6, .7, .45, CREAM, 'painted', 2, 1, feet='cabriole'); shade_lamp(k, 0, .7, 0)

    with k.at(-1, 0, 4.6, PI): mantel(k)
    put(k, 'candlestick', .25, 1.4, 4.45, h=.42); glowpt(k, (.25, 1.82, 4.45), .4)

    with k.at(-4.5, 0, -4.55): armoire(k)
    with k.at(-5.76, 0, -0.6, PI / 2): bookcase2(k)
    with k.at(2, 0, -4.68): toy_chest(k)
    with k.obj('prop_diary', solo=True, aodist=0.2):
        k.m('leather', '#b85a7a'); k.box(0, 0, 0, 0.3, 0.012, 0.22, b=0.004); k.box(0, .048, 0, .3, .012, .22, b=.004); k.box(-.145, 0, 0, .015, .06, .22, b=.005)
        k.m('paper', '#f0e6d0'); k.box(0.005, 0.012, 0, 0.28, 0.036, 0.205, b=0)
        k.m('gold', GOLD); k.box(0.15, 0.015, 0, 0.02, 0.03, 0.05, b=0)
        with k.at(0, .06, 0, rx=-PI / 2): relief(k, heart(.1), 0, .004)
    with k.at(-4.6, 0, 4.6, PI):
        sidetable(k, 1.4, .7, .6, CREAM, 'painted', 'baluster', drawer=False)
        with k.at(0, 0.6, 0): dollhouse(k)
    with k.at(4, 0, 4.58, PI): vanity(k)
    with k.at(2.6, 0, 4.4, 2.6): pouf(k)

    # east wall south of the bed
    with k.at(5.36, 0, 2.3, -PI / 2):
        commode(k, 1.3, .95, .5, WOOD, 'walnut', 3, 1, ('honed', '#e0d8cc'))
        put(k, 'horse', .3, .95, 0, .4, h=.4)
        with k.use('gloss', '#e0d8e8'): turn(k, [(0, 0), (.07, 0), (.12, .12), (.1, .24), (.05, .32), (.08, .38)], -.3, .95, 0, 14, 2)
        with detail(.6): arrangement(k, -.3, 1.3, 0, .22, ('#d8607a', '#f0c0cc', '#f4ece4'), 12)
    with R.side('e'):
        framed(k, 'view0', R.u('e', 2.3), 2.3, 1.1, 1.1, .02)
        for p in wall_sconce(k, R.u('e', 3.6), 2.4, 0)[:1] + wall_sconce(k, R.u('e', -4.0), 2.4, 0)[:1]: k.extras['glows'].append([round(float(v), 2) for v in p] + [.5])
    with R.side('s'):
        printq(k, 'poster1', R.u('s', -3.3), 2.3, .7, 1.05, .012, curl=.01)
        pennant2(k, 'pennant1', R.u('s', -3.35), 3.3, 1.0, -.2)
        for p in wall_sconce(k, R.u('s', 2.75) , 2.5, .1)[:1]: k.extras['glows'].append([round(float(v), 2) for v in p] + [.5])
    with R.side('w'):
        with k.at(R.u('w', -3.0), 2.3, .012, rz=.03): printq(k, 'poster0', 0, 0, 1.15, 1.15, 0, curl=.015)
        pennant2(k, 'pennant0', R.u('w', -2.6), 3.35, 1.3, .25)
        framed(k, 'poster2', R.u('w', 4.0), 2.3, .6, .9, .01, 'gold', GOLD, .05)
        for p in wall_sconce(k, R.u('w', .75), 2.4, 0)[:1]: k.extras['glows'].append([round(float(v), 2) for v in p] + [.5])
    with R.side('n'):
        framed(k, 'poster3', -2.85, 3.4, .5, .75, .01, 'painted', CREAM, .04)
        with k.at(-2.85, 2.2, .012, rz=-.04): printq(k, 'poster2', 0, 0, .6, .9, 0, curl=.01)

    # corner plant and toys
    with k.at(5.5, 0, 4.5):
        with k.use('gloss', '#d8d0c0'): turn(k, [(0, 0), (.18, 0), (.26, .3), (.28, .45), (.25, .45)], n=16, sub=2)
        fern(k, 0, .42, 0, 1.1)
    with k.at(3.0, 0, -4.6):
        teddy(k, 0, 0, 0, -.4, 1.5)
        for i, (x, y, z, c) in enumerate(((.45, 0, .05, '#b85a5a'), (.62, 0, .12, '#5a7aa8'), (.53, .14, .08, '#c8a850'))):
            with k.use('painted', c): k.box(x, y, z, .14, .14, .14, b=.012, yaw=i * .5)
        with k.use('leather', '#c86a80'): revolve(k, [(.13 * math.sin(t * PI), .13 - .13 * math.cos(t * PI)) for t in np.linspace(0, 1, 9)], .3, 0, .4, 16, C=lambda t, a, G: np.where((np.floor(a / (TAU / 6)) % 2)[..., None] > 0, 1.0, np.array([1.6, 2.4, 2.0])) * .8)
    # a wooden sword and shield leaning by the wardrobe
    with k.at(-3.15, 0, -4.85, rx=-.15):
        with k.use('wood', '#a88458'): k.box(0, .2, 0, .06, .75, .02, b=.005); k.box(0, .18, 0, .24, .04, .04, b=.01); k.cyl(0, 0, 0, .02, .2, n=6)

    corridor(k); exterior(k)


def fern(k, x, y, z, s=1.0, c='#4e7a34', dead=False):
    with foliage(k) as C:
        for i in range(11):
            a = i * 2.4; e = (.9 - (i % 4) * .25) if not dead else (.2 - (i % 3) * .35); L = s * k.r.uniform(.6, .9)
            d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); side = nrm(np.cross(d, (0, 1, 0)))
            C.add(V(x, y, z) + d * L * .5, side * L * .4, d * L * .5, 'fern', k.vary(c, .15), n=nrm(d + (0, 1, 0)), lo=.6)


def corridor(k):
    C = Room(k, -18, 0.5, -6.4, 3.5, 4)
    k.m('inlay', '#b8a8a0'); C.floor(1.0); k.face((-6.4, 0, 3), (0.4, 0, 0), (0, 0, -2))
    with k.use('carpet', '#6e2a30'): k.face((-18, 0.012, 2.8), (11.6, 0, 0), (0, 0, -1.6), 1)
    with k.use('carpet', '#a8844a'):
        for z in (1.28, 2.72): k.face((-18, .014, z + .03), (11.6, 0, 0), (0, 0, -.06))
    k.m('jacquard', '#6a5a6e'); C.walls({'e': [opening(0, 0, 1.8, 2.8, 'flat')]}, 0.1, skip='e')
    k.m('plaster', '#8a7c78'); C.ceiling()
    with k.use('darkwood', '#5a3a2c'):
        C.beams(2.3, 'z', 0.3, 0.3); room_trim(k, -18, .5, -6.4, 3.5, 3.6, .3, .2)
    for sd in 'ns':
        with C.side(sd) as w:
            with k.use('darkwood', '#6a4634'): dado(k, w, 1.25, rows=(1,), colw=1.1)
            for i in range(5):
                u = -w / 2 + 1.2 + i * 2.3
                with k.use('darkwood', '#5a3a2c'): fbox(k, u, 0, 0, .3, 3.7, .14, skip='nb'); fbox(k, u, 0, 0, .4, .4, .2)
                if i < 4:
                    j = (i + (sd == 's') * 2) % 4
                    if j == 0: framed(k, 'flowers', u + 1.15, 2.4, .9, 1.2, .02)
                    elif j == 1: put(k, 'painting', u + 1.15, 2.4, .02, w=1.4, wall=True)
                    elif j == 2: framed(k, 'still', u + 1.15, 2.4, 1.3, .98, .02)
                    else: framed(k, 'roses', u + 1.15, 2.4, .9, 1.2, .02)
                if i % 2 == (sd == 's'):
                    p = wall_sconce(k, u, 2.3, .14, 1.1, 1)[0]; k.extras['glows'].append([round(float(v), 2) for v in p] + [.5])
    with C.side('e'), k.use('jacquard', '#6a5a6e'): k.shape([(-1.5, 0), (-0.9, 0), (-0.9, 2.8), (0.9, 2.8), (0.9, 0), (1.5, 0), (1.5, 4), (-1.5, 4)], 0.02)
    with C.side('w'):
        o = opening(0, 0.9, 1.4, 2.6, 'round', 12)
        with k.use('darkwood', '#5a3a2c'): mould(k, o, [(.15, 0), (.12, .1), (0, .1)]); glazing(k, 0, .9, 1.4, 2.6, 'round', .03, 2, 4, .05)
        with k.use('glow', '#3a4a78'): k.shape(o, .02)
        for s in (-1, 1):
            with k.use('cloth', '#6e2a34'): hang(k, s * .85 - .3, s * .85 + .3, .05, 3.6, .18, 4, .05, (.38, s, .6), 10, 4)


def exterior(k):
    with k.obj('outside', noao=True, noshadow=True):
        stone, pale = '#c8c4c0', '#d8d4d0'
        with k.use('masonry', stone, uv=.6): k.box(0, -0.45, -6.9, 6.9, 0.45, 3.0, b=0.04)
        with k.use('slabs', '#c8c0b8', uv=.5): k.face((-3.4, 0.005, -5.4), (6.8, 0, 0), (0, 0, -2.9)); k.face((-1.3, 0.004, -5), (2.6, 0, 0), (0, 0, -.45))
        with k.use('trim', pale):
            for a, b in (((-3.2, 0, -5.5), (-3.2, 0, -8.2)), ((-3.2, 0, -8.2), (3.2, 0, -8.2)), ((3.2, 0, -8.2), (3.2, 0, -5.5))): balustrade(k, a, b, 1.1, 0.3, .24, 3.2, 8)
            trim(k, [(3.45, -.5, -5.4), (3.45, -.5, -8.4), (-3.45, -.5, -8.4), (-3.45, -.5, -5.4)], .4, .15, 'crown')
            for x in (-2.6, -0.9, 0.9, 2.6):
                with k.at(x, -.45, -5.45, PI): bracket(k, 0, 0, 0, 2.4, 2.5, .4)
        for s in (-1, 1):
            with detail(.6): garden_urn(k, s * 3.2, 1.21, -8.2, .5, pale, 'trim', ('#d84a5a', '#e8b040', '#e87840'))
        bal = cusped(0, 0, 2.6, 3.9, .3); win = opening(-4.2, 1.0, 1.0, 2.9, 'round', 12)
        with k.at(0, 0, -5.45, PI):
            castle.Q.near = True
            near = [bal, win, castle.lancet(k, 4.2, 1.0, 1.0, 2.9, 'round', True, .3), castle.lancet(k, 2.4, 1.3, .7, 2.2, 'round', True, .3), castle.lancet(k, -2.4, 1.3, .7, 2.2, 'round', True, .3)]
            far = []
            for i in (-3, -2, 2, 3):
                for y in (1.0, 8.0, -6.5): far.append(castle.lancet(k, i * 5.5, y, 1.4, 3.2, 'gothic', abs(i) == 2 and y == 1.0, .4))
            for x in (-3.5, 0, 3.5): far += [castle.lancet(k, x, 8.0, 1.4, 3.2, 'gothic', x == 0, .4), castle.lancet(k, x, -7.5, 1.4, 3.2, 'round', False, .4)]
            with k.use('masonry', stone, uv=.7): skin(k, -20, 20, -32, 13, near + far, .45)
            with k.use('trim', pale):
                mould(k, bal, [(.4, 0), (.36, .15), (.2, .18), (.12, .1), (0, .08)]); mould(k, win, [(.2, 0), (.16, .12), (0, .1)])
                mould(k, cusped(0, 0, 6.4, 5.0, .9), [(.3, 0), (.25, .2), (0, .15)])
                for y in (-0.9, 6.2, -9, 12.4): course(k, -20, 20, y, .5, .35)
                for x in (-8.25, 8.25, -13.75, 13.75, -6.2, 6.2): fbox(k, x, -32, 0, .8, 45, .4, skip='nb')
            quatrefoil(k, 0, 4.45, .25, 0)
            castle.machicolation(k, -20, 20, 13.2, 0, .7, 1.4, False)
        with k.use('scales', '#8a5a48'): k.quad((20, 13.4, -6), (-20, 13.4, -6), (-20, 22, 4), (20, 22, 4))
        castle.Q.near = False
        for s in (-1, 1): castle.great_tower(k, s * 21, -32, -6, 4.5, 50, face=PI, wins=5)
        castle.bartizan2(k, 9.5, 2, -6.2, 1.5, 7, PI)
        with k.at(-26, -32, -22, PI / 2): castle.range_(k, 0, 0, 0, 34, 10, 44, 9, 6, 6, hidden=14)
        castle.great_tower(k, -22, -32, -40, 4, 52, face=PI / 2, skirt=True)
        castle.Q.near = True
