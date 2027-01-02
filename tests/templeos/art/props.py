"""Camp life, buildings, hand props and game pieces."""
from kit import *

T = S('#ffffff', .5, t=1, d=1)
CLAY = S('#a8643c', .8, d=2, v=.12)
GLOW = S('#ffffff', .3, e=3, t=1)
DARKS = S('#26282a', .6, .5, d=1)

def tent():
    m = Model('tent', sharp=60); cloth = S('#ffffff', .95, t=1, d=4, v=.12); dark = S('#3a2c22', .95, d=4, v=.15)
    L, Wd, H = 5, 3.6, 2.6
    def roof(u, v):
        x = (u - .5) * L; z = (v - .5) * Wd; ridge = 1 - abs(v - .5) * 2
        sag = .25 * abs(math.sin(u * PI * 2)); return (x, .9 + (H - .9) * ridge ** 1.3 - sag * ridge, z)
    for i in range(6):
        bm = grid(4, 8, lambda u, v: roof((i + u) / 6, v)); m.add(solid(bm, .04), cloth if i % 2 == 0 else dark)
    for sz in (1, -1):
        bm = grid(10, 3, lambda u, v: ((u - .5) * L, .9 * (1 - v), sz * (Wd / 2 + .1 * v + .04 * math.sin(u * 30))))
        if sz > 0: bm = grid(4, 3, lambda u, v: (-L / 2 + u * 1.8, .9 * (1 - v), Wd / 2 + .1 * v))
        m.add(solid(bm, .03), dark)
    m.add(solid(grid(6, 4, lambda u, v: (-L / 2, (1 - v) * (.9 + (H - .9) * (1 - abs(u - .5) * 2) ** 1.3), (u - .5) * Wd)), .03), dark)
    for x in (-L / 2, 0, L / 2):
        m.add(rod((x, 0, 0), (x, H + .15, 0), .05, 6), WOOD)
        for sz in (1, -1): m.add(rod((x, 0, sz * Wd / 2), (x, .95, sz * Wd / 2), .04, 5), WOOD); m.add(rod((x, .9, sz * Wd / 2), (x * 1.1, 0, sz * (Wd / 2 + 1)), .012, 3), LINEN)
    m.add(box(2, .03, 1.4), S('#8a2a20', .95, d=4, v=.2), p=(.8, .02, .3))
    for x in (-L / 2, 0, L / 2):
        for sz in (1, -1): m.add(rod((x * 1.1, -.05, sz * (Wd / 2 + 1)), (x * 1.1, .18, sz * (Wd / 2 + 1.06)), .025, 4), WOOD)
    m.add(rod((-L / 2 - .2, H - .02, 0), (L / 2 + .2, H - .02, 0), .035, 5), WOOD)
    m.add(cyl(.09, 2.6, 8), cloth, p=(1.0, .95, Wd / 2 + .05), r=(0, 0, PI / 2))
    return m

def jar():
    m = Model('jar'); m.add(lathe([(.1, 0), (.2, .15), (.24, .35), (.18, .55), (.09, .65), (.11, .72), (.08, .72), (.07, .6)], 14), CLAY)
    m.add(lathe([(.243, .33), (.243, .38)], 14, cap=False), S('#4a2a1a', .8, d=2))
    for sx in (1, -1): m.add(torus(.07, .015, 8, 4, PI), CLAY, M((sx * .16, .55, 0), (PI / 2, 0, 0)) @ M(r=(0, 0 if sx > 0 else PI, 0)))
    return m

def campfire():
    m = Model('campfire')
    for i in range(9): a = i * .7; m.add(displace(ico(.16, 1, (1.2, .8, 1)), .03, 5, i), GREY, p=(math.sin(a) * .6, .08, math.cos(a) * .6))
    for i in range(5): a = i * 1.26; m.add(rod((math.sin(a) * .4, .05, math.cos(a) * .4), (0, .5, 0), .06, 6), S('#2a1c14', .9))
    m.add(cyl(.35, .05, 10), S('#ff5010', .8, e=3), p=(0, .04, 0)); m.meta['lights'] = [[0, .5, 0]]; return m

def staff():
    m = Model('staff', ground=False, ao=0)
    m.add(sweep([(0, 0, 0), (.02, .6, 0), (-.01, 1.2, .01), (0, 1.7, 0), (.05, 1.85, 0), (.15, 1.85, 0), (.18, 1.75, 0)], [.02, .022, .022, .024, .024, .022, .02], 6, 3), WOOD); return m

def sword():
    m = Model('sword', ground=False, ao=0)
    m.add(loft([[(.03 * w, y, 0), (0, y, .008), (-.03 * w, y, 0), (0, y, -.008)] for y, w in ((.1, 1), (.7, .85), (.85, .05))]), STEEL.but(r=.2), sharp=20)
    m.add(box(.2, .03, .04, .01), BRASS, p=(0, .1, 0)); m.add(cyl(.016, .16, 6), DARKWOOD, p=(0, .01, 0)); m.add(ball(.025, 6, 4), BRASS, p=(0, -.08, 0)); return m

def spear():
    m = Model('spear', ground=False, ao=0); m.add(cyl(.018, 2.2, 5), WOOD, p=(0, .6, 0)); m.add(cyl(.04, .25, 4, 0), BRONZE, p=(0, 1.82, 0)); return m

def shield():
    m = Model('shield', ground=False, ao=0)
    m.add(lathe([(.36, 0), (.3, .05), (.1, .1), (0, .11)], 18), T.but(r=.6), M(r=(PI / 2, 0, 0))); m.add(torus(.36, .025, 18, 5), BRONZE, r=(PI / 2, 0, 0)); m.add(ball(.08, 8, 6), BRONZE, p=(0, 0, .1)); return m

def rifle():
    m = Model('rifle', ground=False, ao=0); d = S('#222326', .4, .7)
    m.add(box(.05, .09, .5, .01), d, p=(0, .05, .1)); m.add(rod((0, .07, .3), (0, .07, .7), .014, 6), d); m.add(box(.045, .12, .3, .01, taper=(1, .8)), WOOD, p=(0, .02, -.28))
    m.add(box(.03, .16, .06), d, p=(0, -.06, .15), r=(.2, 0, 0)); m.add(box(.05, .06, .25), WOOD, p=(0, .05, .42)); return m

def bow():
    m = Model('bow', ground=False, ao=0)
    pts = [(0, (t - .5) * 1.5, .25 * math.sin(t * PI) - .1) for t in [i / 12 for i in range(13)]]
    m.add(tube(pts, [.012 + .012 * math.sin(i / 12 * PI) for i in range(13)], 6), S('#6a3a1a', .4, d=3)); m.add(rod(pts[0], pts[-1], .004, 3), LINEN); return m

def arrow():
    m = Model('arrow', ground=False, ao=0)
    m.add(rod((0, 0, -.45), (0, 0, .45), .008, 4), WOOD); m.add(rod((0, 0, .45), (0, 0, .53), .02, 4, 0), STEEL)
    for i in range(3): m.add(box(.003, .04, .14), S('#c02020', .8), M((0, 0, -.36), (0, 0, i * 2.09)) @ M((0, .02, 0)))
    return m

def target():
    m = Model('target')
    for i, c in enumerate(['#f0f0e8', '#202020', '#3070c0', '#d03030', '#f0c020']): m.add(cyl(.6 - i * .12, .12 + i * .01, 24), S(c, .8), p=(0, 1.3, 0), r=(PI / 2, 0, 0))
    for sx in (1, -1): m.add(rod((sx * .5, 0, .1), (sx * .1, 1.9, -.1), .03, 5), WOOD)
    m.add(rod((0, 0, -.9), (0, 1.8, -.1), .03, 5), WOOD); return m

def skis():
    m = Model('skis', ground=False, ao=0)
    for sx in (1, -1): m.add(sweep([(sx * .13, .02, -.8), (sx * .13, .02, .7), (sx * .13, .1, .9)], [.05, .05, .04], 4, 3, flat=.2, up=(0, 1, 0)), T.but(r=.3))
    return m

def cabin():
    m = Model('cabin'); lg = S('#6a4428', .85, d=3, v=.15); snow = S('#eef2fa', .7, v=.03, k='wax')
    for i in range(10):
        y = .15 + i * .28
        for s_ in (1, -1):
            m.add(rod((-2.8, y, s_ * 2), (2.8, y, s_ * 2), .16, 7), lg); m.add(rod((s_ * 2.5, y + .14, -2.3), (s_ * 2.5, y + .14, 2.3), .16, 7), lg)
    m.add(box(4.9, 2.8, 3.9), DARKWOOD, p=(0, 1.4, 0))
    m.add(extrude([(-2.1, 2.8), (2.1, 2.8), (0, 4.6)], 5.1, 'x'), lg)
    for s_ in (1, -1):
        m.add(box(6.2, .15, 3.4), DARKWOOD, p=(0, 3.75, s_ * 1.25), r=(s_ * .71, 0, 0)); m.add(displace(subdiv(box(6.2, .25, 3.4, .1), 3), .05, 1.5), snow, p=(0, 3.92, s_ * 1.35), r=(s_ * .71, 0, 0))
    m.add(box(1.1, 2.0, .1), S('#ffb050', .5, e=2.2), p=(0, 1.0, 2.14)); m.add(box(1.3, .15, .2), DARKWOOD, p=(0, 2.08, 2.15))
    for sx in (1, -1): m.add(box(.8, .7, .1), S('#ffb050', .5, e=2), p=(sx * 1.6, 1.6, 2.14)); m.add(box(.06, .7, .14), DARKWOOD, p=(sx * 1.6, 1.6, 2.15)); m.add(box(.8, .06, .14), DARKWOOD, p=(sx * 1.6, 1.6, 2.15))
    m.add(box(.7, 2.5, .7, .03), GREY.but(k='masonry'), p=(1.6, 4.2, -.8)); m.add(box(.9, .15, .9, .03), GREY, p=(1.6, 5.5, -.8))
    m.add(box(1.8, .15, .8, .03), DARKWOOD, p=(0, .07, 2.55)); m.add(box(5.4, .3, 4.4, .05), GREY.but(k='masonry'), p=(0, 0, 0))
    for sx in (1, -1):
        m.add(box(1.0, .08, .25), DARKWOOD, p=(sx * 1.6, 1.22, 2.2)); m.add(box(.1, 2.0, .16), DARKWOOD, p=(sx * .6, 1.0, 2.16))
        for i in range(7): m.add(cyl(.04, .35 + (i * 7 % 3) * .15, 4, 0), S('#cfe4f4', .15, k='wax'), p=(-2.7 + i * .9, 2.75, sx * 2.55), r=(PI, 0, 0))
    for i in range(6): m.add(cyl(.13, 1.0, 7), lg, p=(-3.05, .14 + (i // 3) * .25, -.6 + (i % 3) * .28 + (i // 3) * .1), r=(0, 0, PI / 2))
    m.meta['lights'] = [[0, 1.5, 3], [1.6, 5.6, -.8]]
    return m

def fence():
    m = Model('fence')
    for x in (-1.5, 1.5): m.add(box(.15, 1.4, .15, .02), WOOD, p=(x, .7, 0))
    for y in (.5, .9, 1.25): m.add(box(3.1, .12, .05, .01), WOOD.but(c='#8a6444'), p=(0, y, .09))
    for x in (-1.5, 1.5): m.add(cyl(.11, .1, 4, .02), WOOD, p=(x, 1.45, 0), r=(0, PI / 4, 0))
    return m

def bunker():
    m = Model('bunker', seam=1.5); c = S('#8a867c', .9, d=2, v=.12, k='panel')
    m.add(box(6, 2.4, 5, .3, 2, taper=(.85, .85)), c, p=(0, 1.2, 0)); m.add(box(3.5, .4, .3), S('#0a0a0a', .9), p=(0, 1.5, 2.3))
    m.add(box(6.4, .5, 5.4, .2), c.but(t=.6), p=(0, 2.5, 0))
    for i in range(10): m.add(ball(.4, 8, 5, (1.3, .5, .8)), S('#a89870', .95, d=4), p=(3.6 if i > 4 else -3.6, .2, -2 + (i % 5)), r=(0, PI / 2, 0))
    for i in range(6): m.add(ball(.4, 8, 5, (1.3, .5, .8)), S('#a89870', .95, d=4), p=(3.6 if i > 2 else -3.6, .55, -1 + (i % 3)), r=(0, PI / 2, 0))
    m.add(box(4.2, .2, .7, .05), c, p=(0, 1.85, 2.5)); m.add(cyl(.3, .6, 10), IRON, p=(1.5, 3.0, -1)); m.add(cyl(.45, .1, 10), IRON, p=(1.5, 3.35, -1))
    m.add(rod((-2, 2.7, -1.5), (-2, 5.5, -1.5), .03, 4), IRON); m.add(box(.8, .5, .8, .05), c, p=(-1, 3.0, .5))
    return m

def apartments():
    m = Model('apartments', seam=3, fine=False); w = S('#b8ab98', .85, d=2, v=.08, k='panel'); rng = random.Random(3)
    for (x, z, h, s) in ((0, 0, 14, 7), (7, 3, 9, 6), (-6, 4, 11, 6)):
        m.add(box(s, h, s, .1), w, p=(x, h / 2, z)); m.add(box(s + .4, .5, s + .4), GREY, p=(x, h, z))
        greebles(m, (x, h + .25, z), s * .6, s * .6, 4, 1.1, [GREY, S('#9a9a98', .7, d=1)], int(h))
        m.add(rod((x + s * .3, h, z - s * .3), (x + s * .3, h + 4, z - s * .3), .06, 4), IRON)
        for f in range(1, int(h // 3)): m.add(box(s + .16, .14, s + .16), w.but(c='#a09484'), p=(x, .5 + f * 3, z))
        for f in range(int(h // 3)):
            for k in range(3):
                o = (k - 1) * s / 3.3; lit = S('#ffcf80', .3, e=1.2) if rng.random() < .2 else GLASS
                for d in (1, -1): m.add(box(1.1, 1.4, .1), lit, p=(x + o, 2 + f * 3, z + d * s / 2)); m.add(box(.1, 1.4, 1.1), lit, p=(x + d * s / 2, 2 + f * 3, z + o))
    return m

def tower():
    m = Model('tower', seam=.8); st = S('#7c766c', .9, d=2, v=.12, k='masonry')
    m.add(cyl(3.4, 1.5, 16, 3.0), st, p=(0, .75, 0)); m.add(rod((0, 18.5, 0), (0, 21, 0), .06, 5), IRON); m.add(box(1.2, .7, .03), S('#8a2020', .9, d=4), p=(.6, 20.5, 0))
    for i in range(16): a = i * PI / 8; m.add(box(.4, .7, .5), st, p=(math.sin(a) * 2.95, 11.7, math.cos(a) * 2.95), r=(0, a, 0))
    m.add(cyl(2.95, .3, 16), st.but(c='#6a645c'), p=(0, 6, 0))
    m.add(cyl(3, 12, 16, 2.7), st, p=(0, 6, 0)); m.add(cyl(3.3, 1, 16), st, p=(0, 12.5, 0))
    for i in range(10): a = i * .628; m.add(box(1.1, 1.2, .6, .05), st, p=(math.sin(a) * 3, 13.6, math.cos(a) * 3), r=(0, a, 0))
    m.add(cyl(2.6, 6, 16, 0), S('#3a3440', .7, d=2), p=(0, 16, 0))
    for i in range(4): a = i * 1.57; m.add(box(.5, 1.4, .3), S('#ffb050', .5, e=2), p=(math.sin(a) * 2.8, 8, math.cos(a) * 2.8), r=(0, a, 0))
    return m

def torch():
    m = Model('torch', ground=False, ao=0)
    m.add(box(.1, .3, .05), IRON); m.add(rod((0, 0, 0), (0, .1, .25), .02, 5), IRON); m.add(rod((0, -.1, .22), (0, .3, .3), .03, 6, .05), WOOD)
    m.add(cyl(.06, .08, 8), S('#ff7020', .5, e=4), p=(0, .32, .3)); m.meta['lights'] = [[0, .5, .32]]; return m

def potted():
    m = Model('potted')
    m.add(lathe([(.15, 0), (.25, .1), (.3, .35), (.2, .55), (.25, .65), (.22, .66)], 14), S('#3a8a5a', .25, d=1))
    rng = random.Random(1)
    for i in range(12):
        a = i * 2.4; d = Vector((math.sin(a), 0, math.cos(a))); h = rng.uniform(.6, 1.2)
        m.add(sweep([(0, .6, 0), d * .2 + Vector((0, .6 + h * .7, 0)), d * .6 + Vector((0, .6 + h, 0))], [.02, .09, .01], 5, 3, flat=.2, up=(0, 1, 0)), S('#3f7a34', .6, d=5, v=.2))
    return m

def crate():
    m = Model('crate', seam=.25); m.add(box(1, 1, 1, .02), WOOD.but(c='#9a7448', k='plank'), p=(0, .5, 0))
    for a in (-.45, .45):
        for b in (-.45, .45): m.add(box(.12, 1.02, .12), DARKWOOD, p=(a, .5, b)); m.add(box(1.02, .12, .12), DARKWOOD, p=(0, .5 + a, b)); m.add(box(.12, .12, 1.02), DARKWOOD, p=(a, .5 + b, 0))
    return m

def barrel():
    m = Model('barrel', seam=.16); m.add(lathe([(.3, 0), (.36, .25), (.38, .5), (.36, .75), (.3, 1)], 14), WOOD.but(k='plank'))
    for y, r in ((.15, .345), (.5, .385), (.85, .345)): m.add(torus(r, .015, 14, 4), IRON, p=(0, y, 0))
    return m

def pyramid():
    m = Model('pyramid', seam=1.4, fine=False); n = 14
    for i in range(n):
        s = 60 * (1 - i / n); m.add(box(s, 40 / n + .1, s, taper=(1 - 1 / (n - i) * .8,) * 2), S('#c8a878', .9, d=2, v=.1, k='masonry'), p=(0, (i + .5) * 40 / n, 0))
    m.add(cyl(4, 4, 4, 0), GOLD, p=(0, 41, 0), r=(0, PI / 4, 0)); return m

def obelisk():
    m = Model('obelisk'); m.add(box(2, 12, 2, .05, taper=(.6, .6)), STONE, p=(0, 6, 0)); m.add(box(3, .8, 3, .06), STONE.but(c='#b09c78'), p=(0, .2, 0)); m.add(box(2.5, .4, 2.5, .05), STONE, p=(0, .8, 0))
    for i in range(4):
        for k in range(7): m.add(box(.5 if k % 2 else .3, .35 if k % 3 else .6, .06), S('#8a7454', .9, d=2), M(r=(0, i * PI / 2, 0)) @ M((0, 2.5 + k * 1.2, 1.0 - (2.5 + k * 1.2) / 12 * .4), (-.033, 0, 0)))
    m.add(cyl(.85, 1.5, 4, 0), GOLD, p=(0, 12.75, 0), r=(0, PI / 4, 0)); return m

def lamppost():
    m = Model('lamppost'); m.add(cyl(.08, 6, 8, .06), IRON, p=(0, 3, 0)); m.add(rod((0, 6, 0), (0, 6.2, 1.2), .05, 6), IRON); m.add(box(.3, .1, .6), S('#ffe0b0', .3, e=5), p=(0, 6.15, 1.3)); return m

def marker():
    m = Model('marker', fine=False); m.add(box(.12, 1, .12), S('#e0e0e0', .5), p=(0, .5, 0)); m.add(box(.13, .15, .13), S('#ff8020', .3, e=2), p=(0, .85, 0)); return m

def piece(name, king=False):
    m = Model(name); P = S('#ffffff', .25, .3, t=1, d=7)
    m.add(lathe([(.4, 0), (.42, .05), (.4, .12), (.3, .16), (.32, .2), (.25, .24), (0, .25)], 24), P)
    m.add(torus(.41, .02, 24, 5), GOLD, p=(0, .08, 0))
    if king:
        m.add(lathe([(.2, .24), (.12, .5), (.1, .8), (.18, .9), (.14, 1.0), (0, 1.05)], 16), P)
        for i in range(6): a = i * 1.047; m.add(cyl(.04, .15, 5, 0), GOLD, p=(math.sin(a) * .15, 1.05, math.cos(a) * .15))
        m.add(ball(.07, 8, 6), GOLD, p=(0, 1.1, 0))
    return m

def xpiece():
    m = Model('xpiece')
    for a in (.785, -.785): m.add(box(1.3, .25, .3, .08, 3), S('#ffffff', .25, .5, t=1, d=1), p=(0, .13, 0), r=(0, a, 0))
    return m
def opiece():
    m = Model('opiece'); m.add(torus(.45, .14, 32, 12), S('#ffffff', .25, .5, t=1, d=1), p=(0, .14, 0)); return m

def orb():
    m = Model('orb', ground=False, ao=0, sharp=90); m.add(ico(.5, 3), S('#ffffff', .15, .6, t=1, v=0)); return m
def gloworb():
    m = Model('gloworb', ground=False, ao=0, sharp=90); m.add(ico(.5, 2), GLOW); return m
def gem():
    m = Model('gem', ground=False, ao=0, sharp=10); m.add(lathe([(0, -.5), (.35, 0), (.2, .25), (0, .3)], 6), S('#ffffff', .1, .3, e=1.2, t=1)); return m
def basketball():
    m = Model('basketball', ground=False, ao=0, sharp=90); m.add(ico(.12, 3), S('#c85a1a', .6, d=7, v=.05))
    for r in ((0, 0, 0), (PI / 2, 0, 0), (0, 0, PI / 2)): m.add(torus(.12, .004, 20, 3), RUBBER, r=r)
    return m
def baseball():
    m = Model('baseball', ground=False, ao=0, sharp=90); m.add(ico(.5, 2), S('#f0ece4', .5)); m.add(torus(.49, .03, 20, 3), S('#c02020'), r=(.6, 0, .3)); return m
def cube():
    m = Model('cube', ao=0, finish='panel', seam=.5); m.add(box(1, 1, 1, .06, 2), S('#ffffff', .4, .2, t=1, d=1), p=(0, .5, 0)); return m
def beam():
    """unit strut along +y, for bridges and trusses"""
    m = Model('beam', ground=False, ao=0, fine=False, finish='clean'); m.add(cyl(.5, 1, 8), S('#ffffff', .45, .5, t=1, d=1), p=(0, .5, 0)); return m
def hexcell():
    m = Model('hex', ao=0, fine=False); m.add(lathe([(1, 0), (1, .9), (.93, 1)], 6, a0=0), S('#ffffff', .8, t=1, d=2, v=.05), sharp=20); return m
def coin():
    m = Model('coin', ground=False, ao=0); m.add(cyl(.3, .06, 20, b=.015), GOLD, r=(PI / 2, 0, 0)); m.add(torus(.22, .02, 16, 4), GOLD, p=(0, 0, .03), r=(PI / 2, 0, 0)); return m
def ringm():
    m = Model('ring', ground=False, ao=0); m.add(torus(1, .06, 40, 8), GLOW); return m
def disc():
    m = Model('disc', ao=0); m.add(cyl(1, .1, 32, b=.03), S('#ffffff', .35, .3, t=1, d=1), p=(0, .05, 0)); return m
def pylon():
    m = Model('pylon'); m.add(cyl(.5, 3, 4, .05), S('#ffffff', .3, .6, t=1, d=1), p=(0, 1.5, 0)); m.add(cyl(.52, .2, 4), GLOW, p=(0, .1, 0)); return m
def core():
    m = Model('core', finish='panel', seam=.4); m.add(box(1.6, .4, 1.6, .08), IRON, p=(0, .2, 0)); m.add(box(1, 1, 1, .1, 2), GLOW, p=(0, 1, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(box(.15, 1.4, .15), STEEL, p=(sx * .6, .9, sz * .6))
    return m
def thruster():
    m = Model('thruster', ground=False, ao=0); m.add(lathe([(.5, 0), (.25, .6), (.3, 1)], 12), STEEL); m.add(cyl(.4, .05, 10), S('#ff9030', .5, e=4), p=(0, -.01, 0)); return m
def nozzle():
    m = Model('nozzle', ground=False, ao=0); m.add(lathe([(.06, -.3), (.07, 0), (.04, .3), (.05, .35)], 10), BRASS, M(r=(PI / 2, 0, 0))); return m
def faucet():
    m = Model('faucet'); m.add(box(.3, 1.4, .3, .02), WOOD, p=(0, .7, 0)); m.add(sweep([(0, 1.1, .1), (0, 1.1, .35), (0, .95, .4)], [.04] * 3, 8), BRASS); m.add(torus(.08, .015, 10, 4), S('#b02020', .4), p=(0, 1.22, .25)); return m
def bug():
    m = Model('bug', ground=False, ao=0); m.add(ball(.06, 8, 6, (1, 1, 1.5)), S('#d0ff60', .3, e=5, t=1)); m.add(ball(.04, 6, 4), S('#201810'), p=(0, 0, .1))
    for sx in (1, -1): m.add(ball(.06, 6, 4, (1.4, .1, .7)), S('#c0c8d0', .2), p=(sx * .08, .05, 0))
    return m
def claw():
    """first-person eagle foot"""
    m = Model('claw', ground=False, sharp=70); y = S('#d8a020', .5, d=7, v=.15)
    m.add(limb([(0, -.6, -.3), (0, -.2, -.1), (0, 0, 0)], [.09, .06, .05]), S('#4a3020', .9, d=6, v=.2)); m.add(limb([(0, -.25, -.12), (0, 0, 0)], [.055, .05]), y)
    for a in (-.6, 0, .6, PI):
        d = Vector((math.sin(a), 0, math.cos(a))); L = .16 if a < 3 else .1
        m.add(sweep([Vector((0, 0, 0)), d * L * .6 + Vector((0, .02, 0)), d * L], [.03, .025, .02], 6, 3), y)
        m.add(sweep([d * L, d * (L + .05) + Vector((0, -.01, 0)), d * (L + .07) + Vector((0, -.07, 0))], [.02, .014, .002], 6, 3), S('#151515', .3))
    return m
def hanoi():
    m = Model('peg'); m.add(cyl(.04, 1.2, 10), WOOD, p=(0, .6, 0)); return m
def balloon():
    m = Model('balloon', ground=False, sharp=80); m.add(lathe([(0, -1.2), (.15, -1.1), (.2, -.9), (.7, -.3), (1, .3), (.9, .9), (.5, 1.3), (0, 1.4)], 16), S('#ffffff', .4, t=1, d=4))
    m.add(box(.4, .3, .4, .03), WOOD, p=(0, -1.8, 0))
    for sx in (1, -1):
        for sz in (1, -1): m.add(rod((sx * .18, -1.7, sz * .18), (sx * .12, -1.1, sz * .12), .01, 3), LINEN)
    return m
def apple():
    m = Model('apple', ground=False, ao=0, sharp=90); m.add(lathe([(0, -.08), (.06, -.09), (.1, 0), (.08, .07), (.02, .08), (0, .06)], 12), S('#b01a14', .3, k='wax')); m.add(rod((0, .06, 0), (.01, .13, 0), .008, 4), WOOD); return m
def flag():
    m = Model('flag'); m.add(cyl(.04, 3, 6), WOOD, p=(0, 1.5, 0)); j = m.joint((0, 2.6, 0), (0, 1, 0), .25)
    m.add(solid(grid(6, 3, lambda u, v: (u * 1.2, 2.2 + v * .75, .08 * math.sin(u * 7))), .02), CLOTH, j=j); return m
def asteroid():
    m = Model('asteroid', ground=False, sharp=60); bm = displace(ico(1, 4, (1.2, .9, 1)), .35, 1.2, 8, 4); m.add(decimate(bm, 700), S('#6e665e', .95, d=2, v=.2)); return m
def gantry():
    m = Model('gantry', fine=False)
    for sx in (1, -1):
        m.add(box(1.2, .6, 1.2, .05), GREY, p=(sx * 9, .3, 0))
        for i in range(6): m.add(rod((sx * 9 - .3, .6 + i, .32), (sx * 9 + .3, 1.6 + i, .32), .04, 4), DARKS)
    for sx in (1, -1): m.add(box(.6, 7, .6, .05), STEEL, p=(sx * 9, 3.5, 0))
    m.add(box(18.6, 1.4, .5, .05), S('#202226', .5, .5), p=(0, 7, 0))
    for i in range(18):
        for j in range(2): m.add(box(1, .6, .55), S('#f0f0f0' if (i + j) % 2 else '#101010', .5), p=(-8.5 + i, 6.7 + j * .6, 0))
    return m
def barrier():
    m = Model('barrier'); m.add(box(4, .8, .5, .05), T, p=(0, .4, 0)); return m
def stand():
    """stadium bleachers"""
    m = Model('stand', seam=3)
    rail(m, [(-15, 4.8, -8.95), (15, 4.8, -8.95)], 1.1, .06, STEEL, 3)
    for i in range(6): m.add(rod((-12.5 + i * 5, 4.8, -9.1), (-12.5 + i * 5, 9, -9.1), .07, 5), STEEL); m.add(box(1.6, .9, .04), S(('#a83232', '#2a5a8a', '#d8b030')[i % 3], .9, d=4), p=(-11.65 + i * 5, 8.5, -9.1))
    for i in range(10): m.add(box(.08, 2, .45), S('#16301f', .7), p=(-13.5 + i * 3, 1.5, 1.5))
    for i in range(8): m.add(box(30, .6 + i * .6, 1.2), S('#7a7c80', .8, d=2), p=(0, (.6 + i * .6) / 2, -i * 1.2)); m.add(box(30, .15, .5), S('#2a5a8a', .5), p=(0, .68 + i * .6, -i * 1.2))
    m.add(box(30, 3, .4), S('#2a5a3a', .7, d=1, k='panel'), p=(0, 1.5, 1.5)); m.add(box(30, .2, .5), S('#e0c020', .5), p=(0, 3.05, 1.5)); return m
def floodlight():
    m = Model('floodlight')
    for i in range(1, 5): m.add(box(.08, 2.7, .2), IRON, M((0, 25.9, .25), (.3, 0, 0)) @ M((-2.8 + i * 1.12, 0, .05)))
    m.add(box(5.7, .08, .2), IRON, M((0, 25.9, .25), (.3, 0, 0)) @ M((0, 0, .05)))
    m.add(cyl(.4, 25, 8, .25), STEEL, p=(0, 12.5, 0)); m.add(box(6, 3, .4), IRON, p=(0, 26, 0), r=(.3, 0, 0)); m.add(box(5.6, 2.6, .1), S('#fff4e0', .3, e=6), p=(0, 25.9, .25), r=(.3, 0, 0)); return m
def pkey():
    m = Model('pkey', ao=0); m.add(box(.9, .3, 4, .05), S('#f4f0e8', .25, t=1, k='wax'), p=(0, .15, 0)); return m
def gravestone():
    m = Model('grave'); poly = [(-.4, 0), (.4, 0), (.4, .8)] + [(.4 * math.cos(a), .8 + .3 * math.sin(a)) for a in [k * PI / 8 for k in range(1, 8)]] + [(-.4, .8)]
    m.add(displace(subdiv(extrude(poly, .18, 'z', .03)), .01, 6), GREY); m.add(box(1.0, .16, .4, .03), GREY.but(c='#77746e'), p=(0, .06, 0))
    for i in range(3): m.add(box(.44 - i * .08, .04, .02), S('#55534e', .9), p=(0, .75 - i * .13, .095))
    return m
def trough():
    m = Model('trough'); m.add(box(3, .6, 1, .03), WOOD, p=(0, .3, 0)); m.add(box(2.8, .05, .8), S('#2a5a6a', .05, .5), p=(0, .6, 0)); return m
def hay():
    m = Model('hay'); m.add(cyl(.7, 1.3, 14, b=.08), S('#c8a850', .95, d=6, v=.15), p=(0, .7, 0), r=(0, 0, PI / 2)); return m
def barn():
    m = Model('barn', seam=.4); r = S('#8a2a20', .8, d=3, v=.1, k='plank'); wt = S('#e8e0d0', .7, d=3)
    for sx in (1, -1):
        for sz in (1, -1): m.add(box(.25, 4, .25), wt, p=(sx * 4, 2, sz * 5))
        m.add(box(.15, 4.1, .14), wt, p=(0, 1.5, 5.06), r=(0, 0, sx * .8))
        for z in (-2.5, 2.5): m.add(box(.1, 1.2, 1.2), wt, p=(sx * 4.02, 2.4, z)); m.add(box(.12, .9, .9), S('#1a1a1a', .5), p=(sx * 4.03, 2.4, z))
    m.add(box(1.2, 1.2, .1), wt, p=(0, 5.2, 5.02)); m.add(box(1, 1, 1), r, p=(0, 7.5, 0)); m.add(cyl(.9, .8, 4, 0), IRON, p=(0, 8.4, 0), r=(0, PI / 4, 0))
    m.add(box(8, 4, 10), r, p=(0, 2, 0)); m.add(extrude([(-4, 4), (4, 4), (3, 6), (0, 7.2), (-3, 6)], 10, 'z'), r)
    for sx in (1, -1): m.add(box(2.5, .15, 10.6), IRON, p=(sx * 3.6, 5, 0), r=(0, 0, -sx * 1.1)); m.add(box(3.4, .15, 10.6), IRON, p=(sx * 1.5, 6.68, 0), r=(0, 0, -sx * .38))
    m.add(box(3.4, 3.2, .1), S('#e8e0d0', .7), p=(0, 1.6, 5.02)); m.add(box(3, 2.9, .12), r, p=(0, 1.5, 5.04)); return m
def windmill():
    m = Model('windmill'); 
    for i in range(4): a = i * PI / 2 + .78; m.add(rod((math.sin(a) * 1.5, 0, math.cos(a) * 1.5), (math.sin(a) * .3, 9, math.cos(a) * .3), .06, 4), STEEL)
    j = m.joint((0, 9.3, .5), (0, 0, 1), 2, 0, 1)
    for i in range(12): m.add(box(.35, 1.4, .03), STEEL, M((0, 9.3, .5), (0, 0, i * PI / 6)) @ M((0, 1.3, 0), (0, .5, 0)), j=j)
    m.add(box(.05, 1, 2), S('#a03020', d=1), p=(0, 9.3, -1.8)); m.add(rod((0, 9.3, .5), (0, 9.3, -1.5), .06, 5), STEEL); m.add(box(1.6, .1, 1.6), WOOD, p=(0, 7.5, 0))
    for y in (2.5, 5):
        q = 1.5 - 1.2 * y / 9; m.add(torus(q, .04, 4, 4), STEEL, p=(0, y, 0), r=(0, .78, 0))
    return m
def unit(name, kind):
    """tabletop pieces for ToTheFront"""
    m = Model(name); m.add(cyl(.7, .12, 16, b=.03), T.but(r=.4), p=(0, .06, 0)); P = T.but(r=.5, m=.3)
    if kind == 'inf':
        for x, z in ((-.25, -.15), (.25, -.15), (0, .25)):
            m.add(cyl(.13, .45, 8, .1), P, p=(x, .35, z)); m.add(ball(.11, 8, 6), P, p=(x, .68, z)); m.add(ball(.14, 8, 4, (1, .6, 1)), P, p=(x, .73, z)); m.add(rod((x + .1, .3, z), (x + .1, .8, z + .2), .02, 4), IRON)
    elif kind == 'art':
        m.add(box(.4, .25, .5, .03), P, p=(0, .35, 0)); m.add(rod((0, .4, 0), (0, .8, .8), .06, 8), P)
        for sx in (1, -1): m.add(cyl(.2, .1, 10), RUBBER, p=(sx * .28, .32, 0), r=(0, 0, PI / 2))
    else:
        k = 1 if kind == 'lt' else 1.25
        m.add(box(.7 * k, .3, 1.0 * k, .05), P, p=(0, .35, 0)); m.add(box(.4 * k, .22, .45 * k, .05), P, p=(0, .6, 0)); m.add(rod((0, .6, .1), (0, .62, .8 * k), .04 * k, 6), P)
        for sx in (1, -1): m.add(box(.18, .25, 1.05 * k, .05), IRON, p=(sx * .36 * k, .25, 0))
    return m
def minifig():
    """low-cost crowd figure with swinging legs"""
    m = Model('fig', ao=.3, sharp=70); C = S('#ffffff', .8, t=1, d=4); sk = S('#c89878', .6, k='skin'); dk = S('#3a3a40', .8)
    m.add(hull([(.9, .17, .11), (1.2, .16, .11), (1.42, .2, .12), (1.5, .08, .07)], 8, ax='y'), C); m.add(ball(.11, 8, 6, (.9, 1.1, 1)), sk, p=(0, 1.63, 0)); m.add(ball(.125, 8, 4, (1, .7, 1.05)), C, p=(0, 1.7, 0))
    for sx in (1, -1):
        j = m.joint((sx * .09, .92, 0), (1, 0, 0), .6, 0 if sx > 0 else PI); m.add(rod((sx * .09, .95, 0), (sx * .09, 0, 0), .08, 6, .06), dk, j=j)
        j2 = m.joint((sx * .23, 1.4, 0), (1, 0, 0), .5, PI if sx > 0 else 0); m.add(rod((sx * .23, 1.42, 0), (sx * .25, .85, .05), .055, 6, .045), C, j=j2)
    return m
def robed():
    m = Model('robed', ao=.3, sharp=70); C = S('#ffffff', .9, t=1, d=4)
    m.add(hull([(0, .3, .26), (.8, .2, .16), (1.1, .17, .13), (1.4, .21, .13), (1.5, .08, .08)], 10, ax='y'), C)
    m.add(ball(.11, 8, 6, (.9, 1.1, 1)), S('#b08060', .6, k='skin'), p=(0, 1.62, .02)); m.add(hull([(1.45, .17, .14, -.04), (1.65, .14, .14, -.03), (1.78, .05, .05, -.03)], 8, ax='y'), S('#d8ccb0', .9, d=4))
    for sx in (1, -1):
        j = m.joint((sx * .22, 1.4, 0), (1, 0, 0), .4, 0 if sx > 0 else PI); m.add(rod((sx * .22, 1.4, 0), (sx * .26, .9, .05), .07, 6, .06), C, j=j)
    return m

ALL = [tent, jar, campfire, staff, sword, spear, shield, rifle, bow, arrow, target, skis, cabin, fence, bunker, apartments, tower, torch, potted, crate, barrel, pyramid, obelisk, lamppost, marker,
       lambda: piece('piece'), lambda: piece('kingpiece', True), xpiece, opiece, orb, gloworb, gem, basketball, baseball, cube, beam, hexcell, coin, ringm, disc, pylon, core, thruster, nozzle, faucet, bug, claw, hanoi, balloon, apple, flag, asteroid, gantry, barrier, stand, floodlight, pkey, gravestone, trough, hay, barn, windmill,
       lambda: unit('u_inf', 'inf'), lambda: unit('u_art', 'art'), lambda: unit('u_lt', 'lt'), lambda: unit('u_md', 'md'), minifig, robed]
