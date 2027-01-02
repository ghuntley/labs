"""Baked models for the casino. blender -b --python tests/the-hangover/homecoming/casino_models.py"""
import os, sys, math, random
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
import pack
from model import Model, S, arc, rrect, circle, bez, hgb, PI, TAU

pack.start()
R = random.Random(5)
M = pack.plain; T = pack.tiled
BODY = M('body', '#1c1b20', .28, .1, kind='plastic')
SIDE = M('side', '#4a4650', .3, .8, kind='metal')
CHROME = M('chrome', '#c8c8cc', .2, 1, kind='metal')
STEEL = M('steel', '#9a9a9c', .38, 1, kind='metal')
GOLD = M('gold', '#c8a050', .3, 1, kind='gilt')
DARK = M('dark', '#0c0c0e', .5)
WOOD = T('wood', 'american_walnut_veneer', .9, to='#4a2c1c', rough=.32, kind='wood', px=1024, contrast=1.3)
LEATHER = T('leather', 'leather_white', .4, to='#3a2a24', rough=.42, contrast=1.6, bump=1.5, kind='leather')
LEATHER2 = T('leather2', 'leather_white', .4, to='#5e2024', rough=.42, contrast=1.6, bump=1.5, kind='leather', px=256)
BRASS = M('brass', '#b08a48', .35, 1, kind='gilt')
STONE = T('stone', 'marble_01', 1.4, to='#2c2826', rough=.2, contrast=1.8, kind='polish')
CREAM = T('cream', 'marble_01', 1.6, to='#a89878', rough=.28, contrast=1.0, kind='polish')
RUBBER = M('rubber', '#141414', .45)
SCREEN = S('screen', 'scr'); TOP = S('screen', 'top'); BELLY = S('screen', 'belly'); DECK = S('screen', 'deck')
GLOW = S('emissive', 'glow', color='#ffc070', glowK=3); BULB = S('emissive', 'bulb', color='#ffd8a0', glowK=5)
FRINGE = S('emissive', 'fringe'); GLASS = S('glass', 'glass')
objs = []


def front(m, mat, x0, x1, y0, y1, z0, z1=None):
    z1 = z0 if z1 is None else z1
    m.quad(mat, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)])


def profile(m, mat, pts, w, b=.01, x=0):
    """Side profile in (z, y) extruded across x."""
    with m.push(x, 0, 0, ry=-PI / 2): m.slab(mat, pts, 0, w, b=b)


# ------------------------------------------------------------------ video slot, .74 wide
def slot(name, lo=False):
    m = Model(name); b = 0 if lo else .012; W = .72
    m.box(BODY, 0, 0, -.06, W - .04, .62, .5, b)
    if not lo:
        m.box(CHROME, 0, 0, .19, W - .06, .1, .02, .005)
        m.box(CHROME, 0, .5, .2, .4, .05, .06, .01); m.box(DARK, 0, .545, .21, .34, .01, .035, 0)
        for s in (-1, 1): m.box(SIDE, s * (W / 2 - .015), 0, -.05, .03, .66, .56, .008)
    front(m, BELLY, -.27, .27, .16, .46, .193)
    # cabinet
    prof = [(-.32, .62), (.24, .62), (.36, .8), (.36, .86), (.14, .93), (.1, 1.5), (.16, 1.56), (.16, 2.0), (-.3, 2.0)]
    profile(m, BODY, prof, W - .06, b)
    if not lo:
        for s in (-1, 1):
            profile(m, SIDE, [(-.33, .62), (.25, .62), (.375, .8), (.375, .87), (.155, .945), (.115, 1.5), (.175, 1.56), (.175, 2.01), (-.31, 2.01)], .03, .008, s * (W / 2 - .015))
            m.tube(GLOW, [(s * (W / 2 - .015), .8, .385), (s * (W / 2 - .015), .875, .385), (s * (W / 2 - .015), .95, .165), (s * (W / 2 - .015), 1.5, .125), (s * (W / 2 - .015), 1.56, .185), (s * (W / 2 - .015), 2.0, .185)], .011, seg=4, caps=False)
        # bezels
        m.box(CHROME, 0, .955, .112, .6, .52, .02, .006, rx=-.07); m.box(DARK, 0, .965, .118, .57, .5, .02, 0, rx=-.07)
        m.box(CHROME, 0, 1.575, .165, .64, .41, .02, .006)
        for s in (-1, 1):
            m.box(DARK, s * .2, 1.505, .13, .16, .04, .04, .005)
        m.box(CHROME, .22, .70, .30, .1, .07, .03, .005, rx=.6); m.box(GLOW, .22, .725, .318, .07, .012, .01, 0, rx=.6)
    else:
        for s in (-1, 1): m.quad(GLOW, [(s * .345 - .012, .95, .15), (s * .345 + .012, .95, .15), (s * .345 + .012, 2.0, .17), (s * .345 - .012, 2.0, .17)])
    z = .016 if not lo else .004
    front(m, SCREEN, -.27, .27, .98, 1.46, .137 + z - .0, .103 + z)
    front(m, TOP, -.3, .3, 1.6, 1.97, .16 + z + .006)
    front(m, DECK, -.28, .28, .868, .925, .35, .17)
    if not lo:
        for i in range(5): m.box(CHROME, -.24 + i * .075, .878, .27, .05, .02, .05, .006, rx=.31)
        m.box(GLOW, .2, .885, .27, .1, .025, .06, .008, rx=.31)
    # candle
    m.lathe(CHROME, [(.035, 0), (.035, .04)], 0, 2.0, -.08, seg=6 if lo else 10)
    m.lathe(GLOW, [(.03, .04), (.03, .16), (0, .18)], 0, 2.0, -.08, seg=6 if lo else 10)
    return m.build()


# ------------------------------------------------------------------ classic stepper with a round topper
def stepper(name, lo=False):
    m = Model(name); b = 0 if lo else .012; W = .7
    m.box(WOOD, 0, 0, -.05, W - .04, .7, .5, b)
    if not lo: m.box(BRASS, 0, 0, .2, W - .04, .12, .02, .005); m.box(BRASS, 0, .66, .2, W, .04, .04, .008)
    front(m, BELLY, -.26, .26, .22, .56, .203)
    profile(m, BODY, [(-.3, .7), (.26, .7), (.34, .82), (.34, .88), (.16, .95), (.14, 1.42), (.18, 1.46), (.18, 1.62), (-.3, 1.62)], W - .08, b)
    if not lo:
        for s in (-1, 1): profile(m, CHROME, [(-.31, .7), (.27, .7), (.35, .82), (.35, .89), (.17, .96), (.15, 1.42), (.19, 1.46), (.19, 1.63), (-.31, 1.63)], .035, .01, s * (W / 2 - .03))
        m.box(GOLD, 0, .97, .145, .56, .43, .02, .006, rx=-.04)
        m.cyl(CHROME, W / 2, .95, 0, .06, .05, seg=10, rz=-PI / 2)
        m.tube(CHROME, [(W / 2 + .04, .95, 0), (W / 2 + .06, 1.0, .02), (W / 2 + .06, 1.35, .06)], .012, seg=6); m.ball(LEATHER2, W / 2 + .06, 1.38, .065, .04, sub=1)
    z = .016 if not lo else .004
    front(m, SCREEN, -.25, .25, 1.0, 1.38, .158 + z, .143 + z)
    front(m, DECK, -.26, .26, .888, .945, .33, .19)
    # arched topper
    n = 8 if lo else 16; r = .31; cy = 1.86
    outline = [(-r, 1.62)] + [(math.cos(PI - PI * i / n) * r, cy + math.sin(PI - PI * i / n) * r) for i in range(n + 1)] + [(r, 1.62)]
    m.slab(BODY, outline[::-1], .0, .22, b=b)
    uv = lambda p: ((p[0] + r) / (2 * r), (p[1] - 1.62) / (cy + r - 1.62))
    pts = [(p[0] * .93, 1.64 + (p[1] - 1.62) * .93) for p in outline[::-1]]
    c = (0, cy - .05)
    for i in range(len(pts)):
        a, q = pts[i], pts[(i + 1) % len(pts)]
        m.quad(TOP, [(c[0], c[1], .114), (a[0], a[1], .114), (q[0], q[1], .114)], [uv(c), uv(a), uv(q)])
    if not lo:
        m.tube(GLOW, [(p[0] * 1.01, p[1] + .005, .115) for p in outline], .012, seg=4, caps=False)
    return m.build()


objs += [slot('vslot'), slot('vslot_lo', True), stepper('stepper'), stepper('stepper_lo', True)]


# ------------------------------------------------------------------ stools, seat at .6
def stool(name, lo=False, seat=LEATHER):
    m = Model(name); n = 8 if lo else 18
    m.lathe(CHROME, [(.23, 0), (.22, .025), (.06, .07), (.035, .14), (.035, .5)] if not lo else [(.22, 0), (.04, .1), (.035, .52)], seg=n)
    if not lo:
        m.sweep(CHROME, [(math.cos(TAU * i / 18) * .19, .26, math.sin(TAU * i / 18) * .19) for i in range(18)], circle(.013, 5), closed=True)
        for i in range(3): a = TAU * i / 3 + .5; m.tube(CHROME, [(0, .26, 0), (math.cos(a) * .19, .26, math.sin(a) * .19)], .011, seg=4, caps=False)
        m.lathe(WOOD, [(0, .47), (.2, .47), (.235, .5), (.235, .52)], seg=n)
    m.lathe(seat, [(.235, .52), (.245, .56), (.235, .6), (.2, .625), (.1, .632), (0, .63)] if not lo else [(.22, .5), (.24, .56), (.22, .62), (0, .63)], seg=n, angle=70)
    # wrap-around back
    k = 5 if lo else 12
    def back(u, v):
        a = PI + (u - .5) * 2.3; top = .98 - .2 * abs(u - .5) ** 1.5 * 2
        t = v * TAU; rr = .255 + .035 * math.cos(t) + .04 * (math.sin(t) * .5 + .5); y = .66 + (top - .66) * (math.sin(t) * .5 + .5)
        e = min(1, min(u, 1 - u) * 8); rr = .27 + (rr - .27) * (.4 + .6 * e)
        return (math.sin(a) * rr, y, math.cos(a) * rr)
    m.grid(seat, k, 4 if lo else 8, back)
    if not lo:
        for s in (-.5, .5): m.tube(CHROME, [(math.sin(PI + s) * .15, .49, math.cos(PI + s) * .15), (math.sin(PI + s) * .29, .6, math.cos(PI + s) * .29), (math.sin(PI + s) * .3, .75, math.cos(PI + s) * .3)], .013, seg=5)
    return m.build()


objs += [stool('chair'), stool('chair_lo', True), stool('chair2', False, LEATHER2)]


# ------------------------------------------------------------------ chandeliers hang from the origin
def chandelier(name, r, tiers, n=40, drop=.5, lo=False):
    m = Model(name)
    m.lathe(GOLD, [(0, -.25), (r * .3, -.2), (r * .45, -.08), (r * .5, 0)], seg=n // 2)
    y = -.3
    m.cyl(GOLD, 0, -.3 - drop * tiers, 0, .03, drop * tiers + .1, seg=6)
    for t in range(tiers):
        rr = r * (1 - t / (tiers + .8))
        m.lathe(GOLD, [(rr, y - .07), (rr + .03, y - .035), (rr, y)] if lo else [(rr - .03, y - .07), (rr + .02, y - .07), (rr + .03, y - .035), (rr + .02, y), (rr - .03, y)], seg=n)
        m.lathe(GOLD, [(0, y - .02), (rr, y - .02)], seg=n // 2)
        reps = max(2, round(TAU * rr / (drop * 2.2)))
        m.sheet(FRINGE, n, 1, lambda u, v, rr=rr, y=y: (math.sin(u * TAU) * rr, y - .06 - (1 - v) * drop * 1.25, math.cos(u * TAU) * rr), (0, 0, reps, 1))
        if not lo: m.sheet(FRINGE, n, 1, lambda u, v, rr=rr, y=y: (math.sin(u * TAU + .3) * rr * .8, y - .06 - (1 - v) * drop * 1.1, math.cos(u * TAU + .3) * rr * .8), (0, 0, reps, 1))
        nb = int(rr * (8 if lo else 18))
        for i in range(nb):
            a = TAU * i / nb; m.lathe(BULB, [(0, -.03), (.03, 0), (0, .03)], math.cos(a) * (rr + .04), y - .035, math.sin(a) * (rr + .04), seg=4, angle=180)
        for i in range(0 if lo else 6):
            a = TAU * i / 6; m.tube(GOLD, [(0, y + .2, 0), (math.cos(a) * rr, y - .03, math.sin(a) * rr)], .012, seg=4, caps=False)
        y -= drop
    m.lathe(BULB, [(0, -.35), (.07, -.12), (0, 0)], 0, y, 0, seg=6)
    return m.build()


objs += [chandelier('lustre', 2.0, 4, 40, .42), chandelier('lustre_s', .9, 3, 20, .3), chandelier('lustre_s_lo', .9, 3, 12, .3, True)]


# ------------------------------------------------------------------ table dressing
def shoe():
    """A clear dealing shoe."""
    m = Model('shoe')
    m.box(DARK, 0, 0, 0, .1, .012, .32, .004)
    m.box(M('cardstack', '#e4e0d6', .6), 0, .012, -.02, .066, .085, .2, 0, rx=.25)
    m.box(DARK, 0, .05, -.13, .07, .09, .04, .005, rx=.25)
    m.box(M('cardback', '#96202a', .5), 0, .07, .085, .064, .004, .09, 0, rx=1.2)
    profile(m, GLASS, [(-.16, .01), (.17, .01), (.17, .02), (.05, .13), (-.16, .14)], .1, 0)
    m.box(BRASS, 0, .0, .17, .1, .014, .014, .003)
    return m.build()


def discard():
    m = Model('discard')
    m.box(DARK, 0, 0, 0, .1, .012, .13, .003); m.box(M('cardstack', '#e8e4da'), 0, .012, 0, .066, .07, .092, 0)
    m.box(M('cardback', '#96202a'), 0, .082, 0, .066, .002, .092, 0)
    for s in (-1, 1): m.box(CHROME, s * .04, .012, -.05, .008, .12, .008, 0); m.box(CHROME, s * .04, .012, .05, .008, .12, .008, 0)
    return m.build()


def tumbler():
    m = Model('tumbler'); A = M('whisky', '#b06a18', .15, glow='#3a1c04')
    m.lathe(GLASS, [(0, 0), (.036, 0), (.042, .1), (.039, .1), (.034, .012), (0, .012)], seg=14)
    m.lathe(A, [(0, .013), (.033, .013), (.036, .05), (0, .05)], seg=12)
    m.box(M('ice', '#e0c8a0', .1), .008, .035, 0, .025, .025, .025, .004, ry=.5)
    return m.build()


def flute():
    m = Model('flute'); A = M('fizz', '#e8c870', .15, glow='#3a2c10')
    m.lathe(GLASS, [(0, 0), (.035, 0), (.004, .01), (.004, .09), (.02, .11), (.028, .2)], seg=10)
    m.lathe(A, [(0, .1), (.018, .115), (.024, .17), (0, .17)], seg=10)
    return m.build()


def limitsign():
    m = Model('limitsign')
    m.box(GOLD, 0, 0, 0, .14, .015, .06, .004); m.box(GOLD, 0, .015, 0, .13, .13, .012, .003)
    front(m, S('screen', 'limit'), -.058, .058, .022, .138, .0075)
    return m.build()


def rack():
    """A clear rack of chips."""
    m = Model('rack')
    m.box(DARK, 0, 0, 0, .26, .012, .3, .004)
    for i in range(6): m.box(GLASS, -.125 + i * .05, 0, 0, .006, .05, .3, 0)
    for s in (-1, 1): m.box(GLASS, 0, 0, s * .15, .26, .05, .006, 0)
    return m.build()


objs += [shoe(), discard(), tumbler(), flute(), limitsign(), rack()]


# ------------------------------------------------------------------ architecture pieces
def column():
    m = Model('pillar')
    m.lathe(STONE, [(0, 0), (.66, 0), (.66, .12), (.6, .16), (.6, .9), (.64, .94), (.64, 1.0), (.52, 1.06)], seg=8, angle=20)
    m.lathe(GOLD, [(.52, 1.06), (.55, 1.1), (.5, 1.16)], seg=24)
    m.lathe(CREAM, [(.48, 1.16), (.48, 3.9)], seg=64, flutes=16, depth=.07)
    for y in (2.2, 3.3): m.lathe(GOLD, [(.48, y), (.51, y + .02), (.51, y + .1), (.48, y + .12)], seg=32)
    m.lathe(GOLD, [(.48, 3.9), (.54, 3.95), (.52, 4.02), (.62, 4.3), (.8, 4.5), (.8, 4.62), (0, 4.62)], seg=32)
    for i in range(16):
        a = TAU * i / 16; m.lathe(BULB, [(0, -.035), (.035, 0), (0, .035)], math.cos(a) * .66, 4.3, math.sin(a) * .66, seg=4, angle=180)
    # sconces
    for i in range(4):
        with m.push(ry=i * PI / 2 + PI / 4):
            m.box(GOLD, 0, 2.45, .5, .12, .5, .06, .01); m.box(BULB, 0, 2.5, .54, .07, .4, .05, 0)
    return m.build()


def marquee():
    """Frame for a jackpot board over a double bank, 4.4 m wide, standing at y 0."""
    m = Model('marquee'); w = 4.4
    for s in (-1.4, 1.4): m.box(CHROME, s, 0, 0, .08, .5, .08, .01)
    m.box(BODY, 0, .45, 0, w, .62, .3, .03)
    for y in (.43, 1.05): m.box(GOLD, 0, y, 0, w + .08, .05, .36, .012)
    for s in (-1, 1): m.box(GOLD, s * w / 2, .45, 0, .06, .62, .36, .012)
    B = S('screen', 'board')
    front(m, B, -w / 2 + .08, w / 2 - .08, .56, .96, .153)
    with m.push(ry=PI): front(m, B, -w / 2 + .08, w / 2 - .08, .56, .96, .153)
    for i in range(22):
        for s in (-1, 1): m.lathe(BULB, [(0, -.025), (.025, 0), (0, .025)], -w / 2 + .1 + i * (w - .2) / 21, 1.13, s * .12, seg=4, angle=180)
    return m.build()


def bigwheel():
    m = Model('bigwheel')
    m.box(WOOD, 0, 0, 0, 1.6, .9, .6, .03); m.box(GOLD, 0, .9, 0, 1.66, .05, .66, .01); m.box(WOOD, 0, .9, -.15, .3, 1.2, .15, .02)
    with m.push(0, 2.0, 0, rx=PI / 2):
        m.lathe(GOLD, [(0, -.04), (1.0, -.04), (1.02, 0), (1.0, .04), (.94, .04)], seg=40)
        cols = [M('w' + c, c, .4, glow=e) for c, e in (('#c02020', '#400808'), ('#e0b020', '#40300a'), ('#2050b0', '#0a1840'), ('#208040', '#0a2a14'), ('#8030a0', '#2a0c34'), ('#e07020', '#40200a'))]
        for i in range(24):
            a0, a1 = TAU * i / 24, TAU * (i + 1) / 24
            m.lathe(cols[i % 6], [(.94, .03), (.2, .03)], seg=2, a0=a0, a1=a1)
            m.lathe(BULB, [(0, 0), (.025, .02), (0, .05)], math.sin(a0) * .98, .03, math.cos(a0) * .98, seg=4)
        m.lathe(GOLD, [(.22, .02), (.2, .08), (.08, .14), (0, .15)], seg=16)
    m.box(LEATHER2, 0, 2.95, .06, .06, .2, .03, .005)
    return m.build()


def planter():
    m = Model('urn2')
    m.lathe(STONE, [(0, 0), (.3, 0), (.32, .05), (.26, .12), (.22, .5), (.4, .8), (.46, 1.05), (.5, 1.08), (.5, 1.14), (.44, 1.14), (.42, 1.05), (0, 1.05)], seg=24)
    m.lathe(GOLD, [(.455, 1.0), (.475, 1.02), (.47, 1.05)], seg=24)
    return m.build()


def kiosk():
    m = Model('kiosk')
    profile(m, BODY, [(-.3, 0), (.25, 0), (.25, .9), (.32, 1.0), (.1, 1.5), (.15, 1.6), (.15, 1.95), (-.3, 1.95)], .7, .02)
    front(m, SCREEN, -.22, .22, 1.08, 1.42, .29, .14); front(m, TOP, -.3, .3, 1.63, 1.92, .155)
    m.box(CHROME, 0, .95, .3, .5, .03, .1, .005); m.box(GLOW, 0, .7, .255, .3, .02, .01, 0)
    return m.build()


objs += [column(), marquee(), bigwheel(), planter(), kiosk()]


# ------------------------------------------------------------------ blackjack table, same footprint as the old one
def half(rx, rz, z0, n=32, inset=0):
    return [(math.cos(PI * i / n) * (rx - inset), z0 + math.sin(PI * i / n) * (rz - inset)) for i in range(n + 1)]


def table(name, lo=False):
    m = Model(name); Z0 = -.7; H = .95; n = 16 if lo else 40
    m.prism(WOOD, half(1.3, 1.4, Z0, n, .1), .76, .16, b=0 if lo else .015)
    m.prism(WOOD, half(1.3, 1.4, Z0, n // 2, .45), .1, .68, b=0 if lo else .02)
    m.prism(DARK, half(1.3, 1.4, Z0, n // 2, .5), 0, .12)
    F = S('felt', 'bjfelt')
    pts = half(1.2, 1.3, Z0, n)
    for i in range(n): m.quad(F, [(0, H, Z0), (pts[i + 1][0], H, pts[i + 1][1]), (pts[i][0], H, pts[i][1])], [((0 + 1.2) / 2.4, 1), ((pts[i + 1][0] + 1.2) / 2.4, 1 - (pts[i + 1][1] - Z0) / 1.3), ((pts[i][0] + 1.2) / 2.4, 1 - (pts[i][1] - Z0) / 1.3)])
    k = 5 if lo else 10
    pad = [(.085 * math.cos(PI * i / k * 1.3 - .15 * PI), .055 * math.sin(PI * i / k * 1.3 - .15 * PI)) for i in range(k + 1)]
    m.sweep(LEATHER, [(x, H, z) for x, z in half(1.23, 1.33, Z0 + .02, n)], pad)
    m.box(WOOD, 0, H - .06, Z0 + .01, 2.62, .07, .06, 0 if lo else .012)
    # chip tray; the chips themselves are laid in the view
    m.box(DARK, 0, H - .01, Z0 + .2, .82, .022, .32, 0)
    if not lo:
        for i in range(15): m.box(STEEL, -.385 + i * .055, H, Z0 + .2, .006, .03, .3, 0)
        for s in (-1, 1): m.box(STEEL, 0, H, Z0 + .2 + s * .16, .82, .035, .012, .003)
        m.sweep(BRASS, [(x, .8, z) for x, z in half(1.3, 1.4, Z0, n, .1)], circle(.01, 5))
        m.sweep(BRASS, [(x, .22, z) for x, z in half(1.3, 1.4, Z0, 20, .22)], circle(.02, 6))
        for a in (.3, 1.57, 2.84): m.tube(BRASS, [(math.cos(a) * .85, .22, Z0 + math.sin(a) * .95), (math.cos(a) * 1.08, .22, Z0 + math.sin(a) * 1.18)], .015, seg=5)
        for a in (.5, 1.15, 2.0, 2.65): m.lathe(BRASS, [(.045, 0), (.045, .004), (.036, .004)], math.cos(a) * 1.23, H + .053, Z0 + .02 + math.sin(a) * 1.33, seg=12)
        m.box(STEEL, .5, H, Z0 + .12, .05, .004, .12, 0)
    return m.build()


objs += [table('table'), table('table_lo', True)]


# ------------------------------------------------------------------ escalator: foot at the origin, climbing toward -Z by 6 m over 10.4 m
def escalator():
    m = Model('escalator'); rise, run, W = 6.0, 10.4, 1.0
    y_at = lambda z: 0 if z > 0 else rise if z < -run else -z / run * rise
    # steps
    n = 26; dz = run / n; dy = rise / n
    for i in range(-3, n + 3):
        z = -i * dz; y = max(0, min(rise, (i + 1) * dy)) if i >= 0 else 0
        m.box(M('tread', '#6a6a6c', .5, 1), 0, y - .3, z - dz / 2, W, .3, dz - .01, 0)
        m.quad(M('yellow', '#c8a020', .5), [(-W / 2, y + .004, z - .01), (W / 2, y + .004, z - .01), (W / 2, y + .004, z - .05), (-W / 2, y + .004, z - .05)])
        for j in range(5): m.quad(DARK, [(-.4 + j * .2 - .03, y + .003, z - .07), (-.4 + j * .2 + .03, y + .003, z - .07), (-.4 + j * .2 + .03, y + .003, z - dz + .03), (-.4 + j * .2 - .03, y + .003, z - dz + .03)])
    path = [(0, 0, 1.6), (0, 0, .3), (0, .12, -.2), (0, rise - .12, -run + .2), (0, rise, -run - .3), (0, rise, -run - 1.6)]
    for s in (-1, 1):
        x = s * (W / 2 + .03)
        m.sweep(STEEL, [(x, y, z) for _, y, z in path], [(-.03, -.35), (-.03, .3), (.03, .3), (.03, -.35)])
        x2 = s * (W / 2 + .2)
        m.sweep(M('clad', '#4a4846', .45, 1), [(x2, y, z) for _, y, z in path], [(-.16, -.9), (-.16, .3), (.16, .34), (.16, -.9)])
        m.sweep(GLASS, [(x2, y, z) for _, y, z in [(0, 0, 1.3)] + path[1:-1] + [(0, rise, -run - 1.3)]], [(-.012, .3), (-.012, 1.15), (.012, 1.15), (.012, .3)])
        rail = [(x2, .75, 1.3), (x2, .85, 1.62), (x2, 1.05, 1.62), (x2, 1.18, 1.35)] + [(x2, y + 1.18, z) for _, y, z in path[1:-1]] + [(x2, rise + 1.18, -run - 1.35), (x2, rise + 1.05, -run - 1.62), (x2, rise + .85, -run - 1.62), (x2, rise + .75, -run - 1.3)]
        m.tube(RUBBER, rail, .04, seg=8)
        for z, y in ((1.3, 0), (-run - 1.3, rise)):
            with m.push(x2, y + .95, z, rz=PI / 2): m.cyl(GLASS, 0, -.012, 0, .3, .024, seg=14)
    m.box(STEEL, 0, -.05, 2.1, 1.7, .06, 1.0, .005)
    return m.build()


objs.append(escalator())

for o in objs:
    hang = o.name.startswith(('lustre', 'marquee'))
    pack.done(o, reach=.6 if o.name in ('escalator', 'pillar') else .08 if o.name in ('shoe', 'discard', 'tumbler', 'flute', 'limitsign', 'rack') else .25, floor=None if hang else 0.0, k=.7, rays=12)
pack.export('homecoming/casino.glb', 78)
