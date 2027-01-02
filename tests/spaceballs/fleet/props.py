"""Hand props and clutter: the giant comb, the princess's matched luggage, and collectible merchandise."""
from shape import *

TAP = Mat('tapestry', '#ffffff', .8, wear=0, grime=.25, tile=.45)
HIDE = Mat('leather', '#2a1c16', .5, wear=.25, grime=.2, tile=.4)
BRASS = gold('#d0a850', .3, tile=.3)
CHR = chrome('#d0d4d8', .2)
BLACK = rubber('#18181a')


def loop(m, mt, pts, r, n=5):
    P = np.asarray(pts, float); m.tube(mt, np.concatenate([P, P[:1]]), r, n, closed=True)


# ------------------------------------------------------------------ comb
def comb(m):
    """A pocket comb the size of a bus shelter. Troopers push from handles just outside each end."""
    m.minfeat = .05
    W, H, D = 5.0, 2.7, .26
    EB = gloss('#17130f', .3, wear=.25, grime=.35, tile=1.2)
    EB2 = gloss('#211a14', .35, wear=.2, grime=.4, tile=1.2)
    sp = 1.95  # underside of the spine
    hw = W / 2
    # spine with a gently arched back and rounded shoulders
    top = [(x, H - .16 * (x / hw) ** 2) for x in np.linspace(hw - .3, -hw + .3, 13 if m.hi else 5)]
    out = [(-hw, sp), (hw, sp), (hw, H - .42)] + top + [(-hw, H - .42)]
    out = roundpoly(out, [.03, .03, .3] + [0] * len(top) + [.3], 5 if m.hi else 2)
    m.ext(EB, out, D, plane='xy', mid=True, b=.05)
    # moulded ridge along the back
    if m.hi:
        for s in (-1, 1): m.tube(EB2, [(x, y - .1, s * D / 2) for x, y in top[1:-1]], .012, 5)
    # thick end guards
    for s in (-1, 1):
        g = [(s * hw, sp + .05), (s * (hw - .3), sp + .05), (s * (hw - .22), sp - .15), (s * (hw - .2), .12), (s * (hw - .1), 0), (s * (hw - .02), .1)]
        m.ext(EB, roundpoly(g, [0, 0, .1, .05, .06, .05], 2 if m.hi else 1), D * .92, plane='xy', mid=True, b=.03)
    # teeth: fine on one half, coarse on the other
    def tooth(x, w):
        n = 8 if m.hi else 4
        secs = [(sp + .05, w * .75, D * .42), (sp - .06, w / 2, D * .4), (sp - .5, w / 2 * .95, D * .34), (.25, w / 2 * .8, D * .2), (.04, w / 2 * .55, D * .12), (0, w / 2 * .2, D * .05)]
        if not m.hi: secs = [secs[1], secs[3], secs[5]]
        m.add(column([(y, a, b, 0, x, 3) for y, a, b in secs[::-1]], n), EB2)
    x0, x1 = -hw + .3, hw - .3
    nf, nc = (20, 13) if m.hi else (12, 9)
    for i in range(nf): tooth(lerp(x0 + .05, -.04, i / (nf - 1)), (-x0) / nf * .55)
    for i in range(nc): tooth(lerp(.1, x1 - .07, i / (nc - 1)), x1 / nc * .55)
    # lettering on both faces
    for s in (-1, 1): m.decal('brand', (0, sp + .3, s * (D / 2 + .002)), 4.0, .5, (0, 0, s))
    # push handles bolted to the ends
    for s, k in ((1, 'gripL'), (-1, 'gripR')):
        gx = s * (hw + .32)
        m.box(EB2, (s * (hw + .01), 1.0, 0), (.06, .5, .22), .02)
        for y in (.82, 1.18): m.beam(EB2, (s * hw, y, 0), (gx + s * .3, 1.0 + (y - 1) * .5, -.12), .06, .06, .015)
        m.beam(EB2, (gx + s * .3, .9, -.12), (gx + s * .3, 1.1, -.12), .07, .07, .015)
        m.cyl(EB, (gx - .32, 1.0, -.12), .04, .62, 10, axis='x')
        if m.hi:
            for i in range(9): m.torus(EB2, (gx - .26 + i * .065, 1.0, -.12), .042, .008, 10, 4, axis='x')
        m.mark(k, (gx, 1.0, -.12))


# ------------------------------------------------------------------ luggage
def badge(m, p, w=.11, normal=(0, 0, 1), up=(0, 1, 0)):
    with m.at(M=look(p, normal, up)):
        m.ext(BRASS, ngon(w * .56, 16 if m.hi else 8, 0, .62), .006, plane='xy')
        m.decal('pv', (0, 0, .007), w, w * .6)


def suitcase(m, w=.7, h=.46, d=.24, strap=True, tag=False):
    """A soft-sided tapestry case standing on the origin, long side along x."""
    r = min(.05, d * .3)
    if m.hi: m.add(g_cushion(w, h, d, r, 2, .012), TAP, T(0, h / 2, 0))
    else: m.box(TAP, (0, h / 2, 0), (w, h, d))
    # piping round both faces and a zip round the middle
    o = rrect(w - r * .5, h - r * .5, r * .9, 3 if m.hi else 1, 0, h / 2)
    for s in (-1, 1): loop(m, HIDE, [(x, y, s * (d / 2 - r * .22)) for x, y in o], .009)
    o2 = rrect(w + .004, h + .004, r, 3 if m.hi else 1, 0, h / 2)
    loop(m, HIDE, [(x, y, 0) for x, y in o2], .011)
    if m.hi:
        loop(m, BRASS, [(x, y, .0) for x, y in rrect(w + .022, h + .022, r, 3, 0, h / 2)], .003, 3)
        # front pocket
        m.add(g_cushion(w * .78, h * .55, .05, .022, 2, .008), TAP, T(0, h * .36, d / 2 + .012))
        loop(m, HIDE, [(x, y, d / 2 + .036) for x, y in rrect(w * .74, h * .5, .03, 2, 0, h * .36)], .006, 4)
    zf = d / 2 + (.045 if m.hi else .002)
    badge(m, (0, h * .42, zf), min(.12, w * .2))
    # leather tabs and handle
    for s in (-1, 1):
        x = s * w * .22
        m.box(HIDE, (x, h - .07, d / 2 + .008), (.04, .15, .012)); m.box(HIDE, (x, h - .07, -d / 2 - .008), (.04, .15, .012))
        m.box(BRASS, (x, h - .12, d / 2 + .016), (.05, .03, .01))
        m.box(HIDE, (x, h + .002, 0), (.05, .012, d * .8))
    hx = w * .2
    m.tube(HIDE, spline([(-hx, h, 0), (-hx * .8, h + .06, 0), (0, h + .075, 0), (hx * .8, h + .06, 0), (hx, h, 0)], 3 if m.hi else 1), .014, 6, flat=.6)
    if strap and m.hi:
        m.tube(HIDE, spline([(-w * .3, h - .02, d / 2), (-w * .25, h * .55, zf + .03), (0, h * .18, zf + .03), (w * .25, h * .55, zf + .03), (w * .3, h - .02, d / 2)], 4), .014, 4, flat=.35, up=(0, 0, 1))
    if tag and m.hi:
        with m.at((hx * .9, h + .03, .03), (20, 0, -15)):
            m.box(paint('#f0e6d0', .7, wear=0), (0, -.04, .02), (.05, .08, .004)); m.box(paint('#b02040', .7, wear=0), (0, -.015, .023), (.05, .02, .002))


def hatbox(m, r=.2, h=.26):
    n = 24 if m.hi else 10
    m.cyl(TAP, (0, 0, 0), r, h, n, b=.01)
    m.cyl(TAP, (0, h - .05, 0), r + .008, .07, n, b=.01)
    for y, rr in ((.01, r), (h - .05, r + .008), (h + .018, r + .004)): m.torus(HIDE, (0, y, 0), rr, .009, n, 5)
    m.box(BRASS, (0, h - .07, r + .012), (.04, .06, .012))
    m.tube(HIDE, spline([(-r * .5, h + .02, 0), (0, h + .08, 0), (r * .5, h + .02, 0)], 4 if m.hi else 1), .012, 5, flat=.5)
    badge(m, (0, h * .4, r + .002), .09)


def garment(m, w=.6, h=.62, d=.1):
    """A folded garment bag."""
    for s in (-1, 1):
        with m.at((0, h / 2, s * d / 2)):
            if m.hi: m.add(g_cushion(w, h, d, .04, 2, .01), TAP)
            else: m.box(TAP, (0, 0, 0), (w, h, d))
            loop(m, HIDE, [(x, y, s * d * .42) for x, y in rrect(w - .03, h - .03, .05, 2 if m.hi else 1)], .008)
    m.cyl(TAP, (-w / 2 + .02, h - .02, 0), d * .8, w - .04, 10, axis='x')
    for s in (-1, 1): m.tube(HIDE, spline([(s * .12, h - .1, d), (s * .08, h + .1, d * .5), (0, h + .13, 0)], 3), .012, 5)
    badge(m, (0, h * .7, d + .012))


def luggage(m):
    m.minfeat = .03
    with m.part('case', (0, 0, 0), solo=True): suitcase(m, tag=True)
    with m.part('hatbox', (0, 0, 0), solo=True): hatbox(m, .24, .36)
    with m.part('garment', (0, 0, 0), solo=True): garment(m, .62, .5, .08)
    m.mark('handle', (0, .53, 0)); m.mark('top', (0, .46, 0))


# ------------------------------------------------------------------ trunk
def trunk(m):
    """A flat-topped steamer trunk in the same tapestry, bound in dark leather and brass."""
    m.minfeat = .04
    W, H, D, L_ = 1.36, .66, .78, .22
    hw, hd, t = W / 2, D / 2, .04
    LIN = cloth('#7a2a48', .8, tile=.3)
    LIN2 = cloth('#c89aa8', .8, tile=.3)
    T2 = TAP(tile=.6)

    def shellbox(y0, y1, up):
        """Open box: walls and a floor (up) or a roof."""
        yc, hh = (y0 + y1) / 2, y1 - y0
        for s in (-1, 1):
            m.box(T2, (0, yc, s * (hd - t / 2)), (W, hh, t), .006, sub=3)
            m.box(T2, (s * (hw - t / 2), yc, 0), (t, hh, D - 2 * t), .006, sub=3)
            m.panel(LIN, (0, yc, s * (hd - t - .002)), W - 2 * t, hh, (0, 0, -s))
            m.panel(LIN, (s * (hw - t - .002), yc, 0), D - 2 * t, hh, (-s, 0, 0))
        yb = y0 + t / 2 if up else y1 - t / 2
        m.box(T2, (0, yb, 0), (W, t, D), .006, sub=3)
        m.panel(LIN if up else LIN2, (0, y0 + t + .002 if up else y1 - t - .002, 0), W - 2 * t, D - 2 * t, (0, 1 if up else -1, 0), (0, 0, -1))
        # leather binding on every edge
        e = .05
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box(HIDE, (sx * (hw - e / 2 + .008), yc, sz * (hd - e / 2 + .008)), (e + .016, hh, e + .016))
                if m.hi:
                    k = max(2, int(hh / .09))
                    rivets(m, BRASS, (sx * (hw - e / 2 + .008), y0 + .08, sz * (hd + .016)), (sx * (hw - e / 2 + .008), y1 - .08, sz * (hd + .016)), k, .008, (0, 0, sz))
                    rivets(m, BRASS, (sx * (hw + .016), y0 + .08, sz * (hd - e / 2 + .008)), (sx * (hw + .016), y1 - .08, sz * (hd - e / 2 + .008)), k, .008, (sx, 0, 0))
                # brass corner caps
                yc2 = y0 + .04 if up else y1 - .04
                m.box(BRASS, (sx * (hw - .035), yc2, sz * (hd - .035)), (.11, .1, .11), .02)
        ye = y0 + .02 if up else y1 - .02
        for s in (-1, 1):
            m.box(HIDE, (0, ye, s * (hd - .015)), (W + .02, .055, .055)); m.box(HIDE, (s * (hw - .015), ye, 0), (.055, .055, D + .02))
        # brass valance along the opening
        yv = y1 - .015 if up else y0 + .015
        for s in (-1, 1):
            m.box(BRASS, (0, yv, s * (hd + .004)), (W + .02, .03, .012)); m.box(BRASS, (s * (hw + .004), yv, 0), (.012, .03, D + .02))
        # slats
        for x in (-.36, .36):
            for s in (-1, 1): m.box(HIDE, (x, yc, s * (hd + .006)), (.06, hh - .04, .014))
            m.box(HIDE, (x, y0 - .004 if up else y1 + .004, 0), (.06, .014, D - .04))

    shellbox(.0, H, True)
    # contents: folded gowns and a tiara cushion
    m.box(cloth('#e8dce0', .8), (0, .2, 0), (W - .1, .3, D - .1))
    for i, (x, z, c) in enumerate(((-.38, -.1, '#e8a0b8'), (-.36, .17, '#a8c0e8'), (.38, .1, '#f0e8d8'), (.4, -.18, '#c0a0d8'), (0, 0, '#d8b0c0'))):
        cushion(m, cloth(c, .7, tile=.25), (x, .39, z), (.4, .1, .28 if i != 4 else .5), .04, (0, i * 7 - 10, 0))
    if m.hi:
        for i in range(3): m.ball(cloth('#ffffff', .6), (-.1 + i * .12, .45, .15 - i * .1), .07, (1.3, .5, 1), 10)
    # handles, locks, badge
    for s in (-1, 1):
        with m.at((s * hw, .46, 0), (0, 90 * s, 0)):
            for q in (-1, 1): m.box(BRASS, (q * .13, 0, .01), (.06, .07, .02), .005)
            m.tube(HIDE, spline([(-.13, 0, .02), (-.1, -.07, .06), (.1, -.07, .06), (.13, 0, .02)], 3 if m.hi else 1), .018, 6)
        m.mark('handleL' if s > 0 else 'handleR', (s * (hw + .06), .4, 0))
        m.box(BRASS, (s * .36, H - .06, hd + .018), (.08, .1, .02), .005)
    m.box(BRASS, (0, H - .08, hd + .01), (.14, .14, .02), .008); m.box(BLACK, (0, H - .09, hd + .021), (.015, .04, .004))
    badge(m, (0, .3, hd + .002), .2); badge(m, (0, .36, -hd - .002), .2, (0, 0, -1))
    m.decal('tag', (.55, .3, hd + .003), .16, .12); m.decal('fragile', (-.55, .42, hd + .003), .16, .1)
    with m.part('lid', (0, H, -hd), solo=True):
        shellbox(H, H + L_, False)
        for s in (-1, 1): m.box(BRASS, (s * .36, H + .04, hd + .018), (.06, .08, .02), .005)
        m.box(BRASS, (0, H + .04, hd + .01), (.1, .07, .02), .006)
        badge(m, (0, H + L_ + .002, .12), .2, (0, 1, 0), (0, 0, -1))
        # a vanity mirror inside the lid
        m.box(BRASS, (0, H + L_ - t - .006, 0), (.5, .01, .34)); m.box(chrome('#a8b0b8', .2), (0, H + L_ - t - .012, 0), (.44, .006, .28))
    m.mark('inside', (0, .45, 0)); m.mark('top', (0, H + L_, 0))


# ------------------------------------------------------------------ cart
def cart(m):
    """A folding luggage trolley piled with matching cases. It is towed toward +z."""
    m.minfeat = .04
    TY = Mat('tyre', '#1e1e20', .85, wear=0, grime=.4, tile=.5)
    with m.at((0, 0, -.18), (0, 180, 0)):
        # fat sand tyres
        with m.part('wheels', (0, .14, -.3), solo=True):
            m.cyl(CHR, (-.42, .14, -.3), .015, .84, 6, axis='x')
            for s in (-1, 1):
                with m.at((s * .4, .14, -.3)):
                    m.lathe(TY, [(.07, -.08), (.12, -.08), (.14, -.05), (.14, .05), (.12, .08), (.07, .08)], (0, 0, 0), 18, axis='x', sharp=60)
                    m.cyl(CHR, (-.06, 0, 0), .075, .12, 12, axis='x')
                    if m.hi:
                        for i in range(5):
                            a = i * TAU / 5; m.cyl(BLACK, (s * .06 - .005, math.cos(a) * .045, math.sin(a) * .045), .012, .01, 6, axis='x')
        # frame: a toe plate, an upright back and a telescoping handle
        with m.at((0, .16, -.32), (-14, 0, 0)):
            for s in (-1, 1):
                m.pipe(CHR, [(s * .26, 0, .62), (s * .26, 0, 0), (s * .26, 1.0, 0)], .016)
                m.rod(CHR, (s * .2, .9, 0), (s * .2, 1.42, 0), .011, n=6)
            m.pipe(CHR, [(-.2, 1.4, 0), (-.2, 1.48, 0), (.2, 1.48, 0), (.2, 1.4, 0)], .012)
            m.cyl(HIDE, (-.13, 1.48, 0), .022, .26, 8, axis='x', b=.005)
            m.mark('handle', (0, 1.48, 0))
            for y in (.3, .65, 1.0): m.rod(CHR, (-.26, y, 0), (.26, y, 0), .012, n=6)
            m.box(steel('#a0a4a8'), (0, 0, .32), (.56, .02, .64), .005)
            m.rod(CHR, (-.26, 0, .62), (.26, 0, .62), .016)
            # the pile, cases lying flat
            def flat(y, w, h, d, yaw=0, x=0):
                with m.at((x, y + d / 2, .04 + h), (0, yaw, 0)):
                    with m.at((0, 0, 0), (-90, 0, 0)): suitcase(m, w, h, d, strap=False)
                return y + d + .01
            y = flat(.02, .78, .56, .26)
            y = flat(y, .7, .5, .23, 5, .02)
            y = flat(y, .6, .44, .2, -6, -.02)
            with m.at((.05, y, .3)): hatbox(m, .19, .24)
            # bungee cords
            for x in (-.18, .18):
                m.tube(BLACK, [(x, .0, .6), (x, .05, .66), (x, .3, .65), (x, .55, .6), (x, y + .01, .5), (x, y + .02, .05), (x, y, 0)], .01, 4)
        # a little foot so it stands
        m.rod(CHR, (0, .3, .25), (0, 0, .3), .014, n=6); m.cyl(BLACK, (0, 0, .3), .04, .03, 8)


# ------------------------------------------------------------------ merch
def merch(m):
    """Collectibles. Each variant is its own part, centred on the origin; the view shows one."""
    m.minfeat = .02
    GOLD = gold('#f0c050', .25, emit=.25, tile=.3)
    RED = gloss('#c8202a', .3, emit=.12, wear=0, grime=0)
    BLU = gloss('#1e3a8a', .3, emit=.12, wear=0, grime=0)
    WHT = Mat('paint', '#f4f2ec', .6, emit=.1, wear=0, grime=0)
    BLK = gloss('#18181c', .3, wear=0, grime=0)
    YEL = gloss('#f0b020', .3, emit=.15, wear=0, grime=0)

    def both(k, w, h, d, y=0):
        for s in (-1, 1): m.decal(k, (0, y, s * (d / 2 + .003)), w, h, (0, 0, s))

    # the halo every variant shares
    with m.part('halo', (0, 0, 0), solo=True, noshadow=1):
        m.lamp((0, 0, 0), '#ffc040', .6, 1, k=.5, soft=1)
        for i in range(3):
            a = i * TAU / 3
            with m.at((math.cos(a) * .36, math.sin(a * 2) * .12, math.sin(a) * .36), (0, -math.degrees(a) + 90, 0)):
                pts = [((.05 if j % 2 == 0 else .014) * math.cos(j * math.pi / 4), (.05 if j % 2 == 0 else .014) * math.sin(j * math.pi / 4)) for j in range(8)]
                m.ext(glow('#ffe090', 2.5, chan=1), pts, .01, plane='xy', mid=True)

    with m.part('lunchbox', (0, 0, 0), solo=True):
        prof = [(-.1, -.17), (.1, -.17), (.1, .06)] + [(.1 * math.cos(a), .06 + .1 * math.sin(a)) for a in np.linspace(.3, math.pi - .3, 7 if m.hi else 3)] + [(-.1, .06)]
        m.ext(RED, prof, .42, plane='zy', mid=True, b=.012)
        for s in (-1, 1): m.ext(CHR, [(z * 1.06, y * 1.03) for z, y in prof], .02, (s * .2, 0, 0), plane='zy', mid=True)
        m.tube(BLK, spline([(-.09, .15, 0), (-.07, .22, 0), (.07, .22, 0), (.09, .15, 0)], 3), .014, 6)
        m.box(CHR, (0, .07, .105), (.05, .04, .015))
        both('logo', .36, .19, .2, -.055)

    with m.part('figure', (0, 0, 0), solo=True):
        m.box(BLU, (0, 0, 0), (.32, .48, .14), .01)
        m.box(BLK, (0, -.03, .07), (.22, .3, .01))
        # a tiny caped hero in the window
        m.box(RED, (0, -.04, .078), (.13, .2, .006)); m.box(gloss('#c8a070', emit=.1, wear=0), (0, -.02, .085), (.07, .1, .012))
        m.ball(Mat('paint', '#e0b090', .6, emit=.1, wear=0), (0, .065, .085), .035, (1, 1, .5), 10)
        for s in (-1, 1): m.box(BLK.k(3), (s * .02, -.12, .085), (.028, .1, .012))
        m.decal('logo', (0, .18, .073), .28, .1); m.decal('logo', (0, 0, -.073), .28, .15); m.decal('rare', (0, -.21, .073), .26, .04)

    with m.part('paper', (0, 0, 0), solo=True):
        m.lathe(WHT, [(.06, -.17), (.17, -.17), (.18, -.16), (.18, .16), (.17, .17), (.06, .17)], (0, 0, 0), 24)
        m.lathe(Mat('paint', '#a08060', .9, wear=0), [(.06, .17), (.06, -.17)], (0, 0, 0), 16)
        m.cyl(BLU, (0, -.08, 0), .184, .16, 24, caps=False)
        m.add(skin(patch(lambda u, v: (.182 + .03 * math.sin(v * 3), lerp(.17, -.17, u) - v * .12, v * .22), 2, 6), (1, 0, 0)).two(), WHT)
        both('logo', .2, .12, .37)

    with m.part('towel', (0, 0, 0), solo=True):
        PL_ = Mat('plaid', '#ffffff', .9, emit=.08, wear=0, grime=0, tile=.4, kind='soft')
        for i in range(3): cushion(m, PL_, (0, -.1 + i * .1, 0), (.44 - i * .02, .1, .3), .04, (0, i * 6 - 6, 0))
        m.box(GOLD, (0, 0, 0), (.08, .32, .32), .01); m.box(GOLD, (0, 0, 0), (.46, .32, .05), .01)
        m.decal('logo', (0, .165, 0), .3, .16, (0, 1, 0), (0, 0, -1))

    with m.part('tape', (0, 0, 0), solo=True):
        m.box(BLK, (0, 0, 0), (.46, .26, .08), .01)
        for s in (-1, 1):
            m.box(glass('#202830'), (s * .14, .05, .041), (.1, .08, .005)); m.cyl(WHT, (s * .14, .05, .04), .025, .008, 10, axis='z')
        m.decal('logo', (0, -.06, .043), .36, .1); m.decal('logo', (0, 0, -.043), .36, .14, (0, 0, -1))

    with m.part('can', (0, 0, 0), solo=True):
        m.lathe(CHR, [(0, -.24), (.1, -.24), (.11, -.22), (.11, .12), (.07, .18), (.03, .19)], (0, 0, 0), 20)
        m.cyl(gloss('#e05090', emit=.15, wear=0, grime=0), (0, -.18, 0), .113, .28, 20, caps=False)
        m.cyl(WHT, (0, .18, 0), .035, .06, 10); m.box(BLK, (0, .22, .035), (.015, .015, .01))
        both('logo', .15, .12, .23, -.04)

    with m.part('tree', (0, 0, 0), solo=True):
        GRN = Mat('paint', '#2a9a50', .8, emit=.15, wear=0, grime=0)
        pts = [(.04, -.24), (.04, -.16), (.2, -.16), (.1, -.06), (.16, -.06), (.07, .05), (.12, .05), (0, .22)]
        m.ext(GRN, pts + [(-x, y) for x, y in pts[-2::-1]], .02, plane='xy', mid=True)
        m.torus(WHT, (0, .27, 0), .05, .006, 12, 4, axis='z')
        both('logo', .16, .08, .02, -.11)

    with m.part('ring', (0, 0, 0), solo=True):
        m.torus(GOLD, (0, -.05, 0), .14, .04, 28, 10, axis='z')
        m.cyl(GOLD, (0, .08, 0), .07, .06, 12, r2=.1)
        m.lathe(glow('#60ff90', 2.5), [(0, .12), (.09, .16), (.06, .22), (0, .23)], (0, 0, 0), 8, sharp=10)
        m.lamp((0, .18, 0), '#60ff90', .2, 1, k=.6)

    with m.part('plate', (0, 0, 0), solo=True):
        m.lathe(WHT, [(0, -.02), (.15, -.02), (.24, .02), (.24, .03), (.15, 0), (0, 0)], (0, 0, 0), 28, axis='z')
        m.torus(GOLD, (0, 0, .03), .235, .012, 28, 5, axis='z')
        m.decal('crest', (0, 0, .004), .26, .26); m.decal('logo', (0, 0, -.024), .22, .12, (0, 0, -1))

    with m.part('jar', (0, 0, 0), solo=True):
        m.lathe(gloss('#8a0a24', .15, emit=.15, wear=0, grime=0), [(0, -.18), (.13, -.18), (.15, -.15), (.15, .08), (.12, .13)], (0, 0, 0), 20)
        m.cyl(GOLD, (0, .12, 0), .13, .07, 20, b=.01)
        m.cyl(WHT, (0, -.1, 0), .153, .14, 20, caps=False)
        both('logo', .18, .1, .31, -.03)

    with m.part('button', (0, 0, 0), solo=True):
        m.box(YEL, (0, -.1, 0), (.36, .16, .36), .02)
        m.cyl(BLK, (0, -.02, 0), .14, .04, 20)
        m.lathe(glow('#ff2010', 1.8, kind='pulse'), [(.11, .02), (.11, .08), (.08, .12), (0, .13)], (0, 0, 0), 20)
        both('logo', .28, .11, .36, -.1)

    with m.part('bone', (0, 0, 0), solo=True):
        with m.at((0, 0, 0), (0, 0, 20)):
            m.cyl(WHT, (-.16, 0, 0), .045, .32, 12, axis='x')
            for s in (-1, 1):
                for q in (-1, 1): m.ball(WHT, (s * .18, q * .045, 0), .065, n=12)
            m.cyl(RED, (-.07, 0, 0), .05, .14, 12, axis='x')

    with m.part('helmet', (0, 0, 0), solo=True):
        K = Mat('cloth', '#d8c8a0', .8, emit=.1, wear=0, grime=0, tile=.3)
        with m.at((0, -.1, 0), s=(1, 1, 1.2)):
            m.lathe(K, [(.16, .02), (.26, -.04), (.26, -.02), (.17, .05), (.17, .12), (.13, .22), (.05, .27), (0, .28)], (0, 0, 0), 24)
            m.cyl(HIDE, (0, .05, 0), .174, .05, 24, caps=False); m.ball(GOLD, (0, .29, 0), .03, n=8)
            m.ball(GOLD, (0, .14, .165), .04, (1, 1, .3), 10)

    with m.part('swab', (0, 0, 0), solo=True):
        with m.at((0, 0, 0), (0, 0, 35)):
            m.cyl(BLU, (0, -.2, 0), .018, .4, 8)
            for s in (-1, 1): m.ball(WHT, (0, s * .22, 0), .06, (1, 1.6, 1), 12)


def build_comb(): export(comb, 'comb', ground=True, reach=.5)
def build_luggage(): export(luggage, 'luggage', reach=.12)
def build_trunk(): export(trunk, 'trunk', ground=True, reach=.3)
def build_cart(): export(cart, 'cart', ground=True, reach=.3)
def build_merch(): export(merch, 'merch', reach=.08)
