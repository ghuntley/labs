"""Held items and pickups.

Held items are authored standing up (+Y along the handle, front toward +Z) and then laid onto +Z,
so in the game +Z runs along the handle and -Y is the carrier's forward for upright grips.
"""
from common import *
from nature import log, rdir
from furniture import chair, chest
from fixtures import shield, heater, pic_poly, lantern
from outdoor import bucket
from tabletop import rose, gift, cake, pie, drumstick, teacup, open_book, onion, crown, platter, heart

def held(name, **kw):
    def deco(fn):
        def run(M, v):
            M.aoR = .12
            with M.at(rx=PI / 2): fn(M)
        model('h_' + name, 'held', lod=False, held=1, **kw)(run); return fn
    return deco

def along(name, **kw):
    """Authored directly in socket space: +Z along the length, +Y up."""
    def deco(fn):
        def run(M, v): M.aoR = .12; fn(M)
        model('h_' + name, 'held', lod=False, held=1, **kw)(run); return fn
    return deco

# In the authoring frame of one-handed weapons the edge side (socket +Y) is -Z.
EDGE = Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))  # outline +X -> socket +Y
def side(M): return M.at(M=EDGE)

GRIP = 'leather:#3a2018'
SHAFT = 'wood_fine:#7a5030'

def blade(M, y, L, w, t=.012, m=STEEL, tip=.15, taper=.8, curve=0., single=False):
    """Diamond-section blade rising along Y, edges on X."""
    n = 8; v, f = [], []
    for i in range(n + 1):
        u = i / n; k = 1 if u < 1 - tip else max(.02, (1 - u) / tip); ww = w / 2 * lerp(1, taper, u) * k; tt = t / 2 * max(.3, k); c = curve * u * u
        if single: v += [(c - ww * .6, y + u * L, tt), (c + ww * 1.2, y + u * L, 0), (c - ww * .6, y + u * L, -tt), (c - ww * .6 - .001, y + u * L, 0)]
        else: v += [(c - ww, y + u * L, 0), (c, y + u * L, tt), (c + ww, y + u * L, 0), (c, y + u * L, -tt)]
    for i in range(n):
        for j in range(4): a, b = i * 4 + j, i * 4 + (j + 1) % 4; f.append((a, b, b + 4, a + 4))
    f.append((3, 2, 1, 0))
    # make sure faces point outward
    P = M.add(v, f, m, smooth=False)
    a, b, c = (V(v[i]) for i in f[0][:3]); nrm = (b - a).cross(c - a); mid = (a + b) / 2 - V((0, a.y, 0))
    if nrm.dot(mid) < 0: P.f = [tuple(reversed(q)) for q in f]
    return P

def grip(M, y0, y1, r=.018, m=GRIP, wrap=True):
    M.cyl(r, y1 - y0, 0, y0, 0, m, n=8, b=0)
    if wrap:
        n = int((y1 - y0) / .03)
        for i in range(n): M.ring(r, .004, 0, y0 + (i + .5) * (y1 - y0) / n, 0, m, n=8, k=3)

def shaft(M, y0, y1, r=.02, m=SHAFT, r2=None): M.cyl(r, y1 - y0, 0, y0, 0, m, r2=r2, n=8, b=0)

def guard(M, y, w, m=BRASS, curl=.03):
    M.tube([(-w / 2, y + curl, 0), (-w / 4, y, 0), (0, y, 0), (w / 4, y, 0), (w / 2, y + curl, 0)], [.012, .016, .022, .016, .012], m, n=6, res=8)
    for s in (-1, 1): M.ball(.018, s * w / 2, y + curl, 0, m, n=6)

# ------------------------------------------------------------------ arms
@held('sword')
def sword(M):
    with side(M):
        grip(M, -.1, .1); M.ball(.032, 0, -.125, 0, BRASS, sq=(1, .9, .8), n=10); guard(M, .115, .26); blade(M, .12, .82, .065)
        M.box(.014, .5, .014, 0, .16, 0, 'steel:#8a8e98', b=0)

@held('greatsword')
def greatsword(M):
    with side(M):
        grip(M, -.3, .1, .022); M.ball(.045, 0, -.33, 0, GOLD, n=10); M.ball(.02, 0, -.33, .04, 'gem:#d01030', n=6)
        guard(M, .12, .42, GOLD, .06); blade(M, .13, 1.25, .11, .018, taper=.85); M.box(.03, .8, .02, 0, .2, 0, GOLD, b=0)

@held('rapier')
def rapier(M):
    with side(M):
        grip(M, -.08, .08, .015); M.ball(.025, 0, -.1, 0, 'steel', n=8)
        M.lathe([(0, .07), (.05, .08), (.07, .12), (.065, .125), (0, .1)], m='steel', n=14)
        M.tube([(.06, .11, 0), (.07, .0, 0), (.02, -.09, 0)], .006, 'steel', n=4, res=6); M.rod((-.13, .1, 0), (.13, .1, 0), .007, 'steel', n=5)
        blade(M, .12, .95, .025, .01, taper=.5)

@held('cutlass')
def cutlass(M):
    with side(M):
        grip(M, -.09, .09, .018); M.ball(.026, 0, -.1, 0, BRASS, n=8)
        M.grid(lambda u, v: (.08 * math.sin(v * PI * .85 + .2) * math.cos((u - .5) * 2.4), lerp(-.1, .11, v), .055 * math.sin(v * PI * .8 + .3) * math.sin((u - .5) * 2.4)), 5, 6, BRASS, two=True)
        M.box(.14, .02, .05, .02, .1, 0, BRASS)
        blade(M, .11, .68, .075, .012, tip=.2, taper=1.25, curve=-.09, single=True)

@held('axe')
def axe(M):
    with side(M):
        shaft(M, -.15, .7, .022); grip(M, -.1, .12, .024)
        M.ext([(-.06, -.05), (.05, -.05), (.2, -.14), (.25, 0), (.2, .14), (.05, .06), (-.06, .05), (-.12, 0)], .03, 0, .6, 0, 'iron:#6a6c74', b=.008)
        M.ext([(.2, -.14), (.25, 0), (.2, .14), (.18, .12), (.22, 0), (.18, -.12)], .034, 0, .6, 0, STEEL, b=0)

@held('halberd')
def halberd(M):
    with side(M):
        shaft(M, -1.0, 1.0, .022); grip(M, -.1, .1, .024, 'leather:#6a1a1a')
        M.cyl(.028, .3, 0, .75, 0, STEEL, n=8); blade(M, 1.0, .4, .06, .02, tip=.6)
        M.ext([(0, -.1), (.12, -.07), (.26, -.2), (.3, 0), (.26, .2), (.12, .07), (0, .1)], .015, 0, .9, 0, STEEL, b=.004)
        M.ext([(0, -.04), (-.2, -.03), (0, .05)], .02, 0, .9, 0, STEEL, b=.004)
        M.cone(.04, .12, 0, .72, 0, f'velvet:{RED}:t', rx=PI, n=8)

@held('spear')
def spear(M):
    with side(M):
        shaft(M, -1.0, 1.0, .02); grip(M, -.1, .1, .022); M.cyl(.024, .1, 0, .95, 0, BRASS, n=8)
        M.lathe([(.015, 1.04), (.05, 1.14), (.035, 1.26), (0, 1.4)], m=STEEL, n=4, sc=(1, 1, .3), smooth=False)
        M.cone(.035, .1, 0, .95, 0, f'velvet:{RED}:t', rx=PI, n=8); M.cone(.022, .08, 0, -1.0, 0, IRON, rx=PI, n=6)

@held('lance')
def lance(M):
    M.cyl(.025, .5, 0, -.4, 0, SHAFT, n=8)
    n = 12; prof = [(.03, .1), (.16, .14)] + [(lerp(.07, .02, i / n), .3 + i * 2.2 / n) for i in range(n + 1)] + [(0, 2.6)]
    M.lathe(prof, m=f'wood_painted:{RED}:t', n=10, mats=[STEEL, STEEL] + [None if i % 2 else 'wood_painted:#f0e8d8' for i in range(n)] + [None], keep=True)

@along('shield', carry='shield')
def shield_(M):
    """Face toward +Z, top toward +Y."""
    M.rod((0, -.06, 0), (0, .06, 0), .015, GRIP)
    shield(M, 0, 0, .07, .75, 'crest1'); M.ext([(a * .9, b * .9) for a, b in heater(.6, .75)], .01, 0, 0, .046, 'wood_fine', b=0)

@held('club')
def club(M):
    M.lathe([(0, -.15), (.025, -.15), (.03, -.1), (.025, 0), (.04, .25), (.07, .5), (.085, .65), (.06, .75), (0, .78)], m='bark:#6a4a30', n=10, wob=lambda a, h, r: r * (1 + .12 * math.sin(a * 3 + h * 9)), crease=80)
    for i in range(7): a = i * 2.4; h = .45 + i * .04; M.ball(.025, math.cos(a) * .075, h, math.sin(a) * .075, 'wood_light:#8a6440', n=6)
    grip(M, -.08, .08, .03)

@along('crossbow', carry='aim')
def crossbow(M):
    M.box(.05, .06, .7, 0, .03, .15, OAK, b=.01); M.box(.045, .12, .05, 0, -.08, 0, OAK, rx=.2)
    M.box(.05, .1, .2, 0, -.01, -.25, OAK, b=.01)
    M.tube([(-.36, .07, .36), (-.2, .07, .46), (0, .07, .5), (.2, .07, .46), (.36, .07, .36)], [.012, .018, .022, .018, .012], IRON, n=6, res=10)
    M.tube([(-.36, .08, .36), (0, .1, .12), (.36, .08, .36)], .004, 'matte:#e0d8c0', n=3)
    M.rod((0, .1, .12), (0, .1, .55), .007, PINE, n=4); M.cone(.015, .05, 0, .1, .55, STEEL, rx=PI / 2, n=4)
    M.ring(.05, .008, 0, .06, .56, IRON, n=8, k=4)

@held('broom')
def broom(M):
    """Bristles at the lower end."""
    shaft(M, -.6, .75, .018, PINE)
    M.lathe([(0, -1.08), (.16, -1.08), (.14, -.9), (.08, -.72), (.03, -.6), (0, -.58)], m='hay', n=14, sc=(1, 1, .6), wob=lambda a, h, r: r * (1 + .08 * math.sin(a * 7)), crease=80)
    for y, r in ((-.66, .055), (-.78, .105)): M.ring(r, .01, 0, y, 0, 'rope:#8a2a20', n=12, k=4, sc=(1, 1, .62))

@held('mop')
def mop(M):
    shaft(M, -.85, .7, .018, PINE); M.cyl(.04, .08, 0, -.9, 0, IRON, n=8)
    for i in range(16):
        a = i * 2.4; r = .04 + (i % 4) * .03
        M.tube([(math.cos(a) * .03, -.88, math.sin(a) * .03), (math.cos(a) * r, -.98, math.sin(a) * r), (math.cos(a) * r * 1.6, -1.08, math.sin(a) * r * 1.6)], .016, 'linen:#d8d0c0', n=4)

@held('slipper')
def slipper(M):
    """Glass slipper held by the heel."""
    with M.at(0, .02, 0, rx=-PI / 2):
        g = 'gloss:#90c8f8:e0.3'
        M.ball(.045, 0, -.01, .13, g, sq=(1, .6, 1.6), n=12); M.box(.06, .015, .16, 0, -.03, .03, g, rx=.25, b=.005); M.ball(.04, 0, .01, -.04, g, sq=(.9, .8, 1), n=10)
        M.cone(.018, .09, 0, -.01, -.05, g, rx=PI, n=6); M.ball(.015, 0, .02, .15, 'gem:#ffffff:e1', n=6)

@held('torch')
def torch(M):
    shaft(M, -.2, .35, .02, ROUGH, .03); M.ring(.035, .008, 0, .28, 0, IRON, n=8, k=4)
    M.lathe([(.03, .3), (.05, .34), (.055, .44), (.035, .48), (0, .49)], m='canvas:#4a3828', n=8)
    M.mark('torch', 0, .47, 0, scale=.8, light=.6)

@held('wand')
def wand(M):
    shaft(M, -.08, .3, .01, 'wood_fine:#3a2418', .006); M.ball(.016, 0, -.08, 0, GOLD, n=6)
    with side(M): M.ext(star(.05), .015, 0, .33, 0, 'glow:#ffe070:e2', b=.003)
    M.mark('sparkles', 0, .33, 0, scale=.4, color='#ffe070')

@held('staff')
def staff(M):
    M.tube([(0, -1.0, 0), (.02, -.5, .01), (0, 0, 0), (-.02, .4, 0), (.03, .7, 0), (0, .85, .02)], [.022, .025, .026, .028, .035, .04], 'bark:#6a5040', n=8, res=12)
    for i in range(3):
        a = i * TAU / 3; d = V((math.cos(a), 0, math.sin(a)))
        M.tube([V((0, .82, .02)), d * .08 + V((0, .92, .02)), d * .06 + V((0, 1.04, .02)), d * .02 + V((0, 1.08, .02))], [.02, .016, .01, .004], 'bark:#6a5040', n=5, res=6)
    M.ball(.055, 0, .97, .02, 'gem:#60c0ff:e1.5:t', n=10)

@held('scepter')
def scepter(M):
    shaft(M, -.25, .4, .014, GOLD); M.ball(.025, 0, -.26, 0, GOLD, n=8)
    for y in (-.1, .1, .3): M.ball(.022, 0, y, 0, GOLD, n=8)
    M.lathe([(.015, .38), (.05, .44), (.06, .47), (0, .47)], m=GOLD, n=10)
    M.ball(.05, 0, .52, 0, 'gem:#d01040:e0.5', n=10)
    for i in range(4): a = i * PI / 2; M.tube([(math.cos(a) * .05, .46, math.sin(a) * .05), (math.cos(a) * .065, .53, math.sin(a) * .065), (0, .6, 0)], .007, GOLD, n=4, res=5)
    M.ball(.015, 0, .61, 0, GOLD, n=6)

@held('crown', carry='two')
def crown_(M): crown(M, 0, 0, 0, .11)

def links(M, pts, r=.025, m=IRON):
    for i in range(len(pts) - 1):
        a, b = V(pts[i]), V(pts[i + 1]); n = max(1, round((b - a).length / (r * 2.2)))
        for k in range(n):
            with M.at(M=Matrix.Translation(a.lerp(b, (k + .5) / n)) @ look(b - a) @ xform(ry=(k % 2) * PI / 2)): M.ring(r, r * .28, m=m, rx=PI / 2, n=8, k=4, sc=(.8, 1, 1.3))

@held('chain')
def chain(M):
    links(M, [(0, .03, 0), (0, -.5, 0)]); M.ring(.06, .015, 0, -.58, 0, IRON, rx=PI / 2, n=12, k=5)

# ------------------------------------------------------------------ drink and food
@held('mug')
def mug_(M): mug(M, -.075, -.07, 0, 1.1)

@held('tankard')
def tankard(M):
    with M.at(-.09, -.09, 0):
        m = 'steel:#a0a0a8'
        M.lathe([(0, 0), (.06, 0), (.06, .015), (.052, .03), (.05, .17), (.054, .18), (.046, .18), (.046, .15), (0, .15)], m=m, n=14)
        M.tube([(.05, .15, 0), (.095, .14, 0), (.095, .06, 0), (.052, .04, 0)], .011, m, n=6, res=8)
        M.ring(.052, .005, 0, .09, 0, BRASS, n=14, k=4); M.ball(.048, 0, .175, 0, 'matte:#fff6e0', sq=.5, n=10)

@held('goblet')
def goblet_(M):
    goblet(M, 0, -.07, 0, 1.25); M.cyl(.048, .003, 0, .12, 0, 'gloss:#6a0a1a', n=12, b=0)
    for i in range(4): a = i * PI / 2; M.ball(.008, math.cos(a) * .05, .1, math.sin(a) * .05, 'gem:#1060e0', n=5)

@held('bottle')
def bottle_(M): bottle(M, 0, -.1, 0, .32, '#2e6a3a')

@held('champagne')
def champagne(M):
    with M.at(0, -.12, 0):
        M.lathe([(0, 0), (.048, 0), (.048, .17), (.04, .22), (.018, .27), (.017, .33), (.02, .34), (0, .34)], m='gloss:#1e3a24', n=14, mats=[None, None, None, GOLD, GOLD, GOLD, GOLD], crease=70)
        M.lathe([(.0495, .05), (.0495, .13)], m='matte:#f0e4c0', n=14); M.cyl(.016, .03, 0, .335, 0, 'matte:#c8a070', n=8)

@held('cocktail')
def cocktail(M):
    with M.at(0, -.06, 0):
        M.lathe([(0, 0), (.04, 0), (.006, .012), (.005, .09), (.07, .16), (.066, .16), (0, .1)], m='clear', n=14)
        M.lathe([(0, .1), (.058, .15), (0, .15)], m='gloss:#ff5a8a:t:e0.2', n=14)
        M.rod((-.02, .12, 0), (.05, .2, 0), .003, PINE, n=3); M.ball(.014, .03, .178, 0, 'gloss:#d01020', n=6)
        M.rod((0, .13, 0), (-.04, .24, .01), .003, PINE, n=3); M.cone(.05, .025, -.04, .225, .01, 'satin:#f0c020', n=8)

@held('teacup')
def teacup_(M): teacup(M, -.08, -.05, 0, 1.3, saucer=False)

@held('tray', carry='two')
def tray(M):
    platter(M, 0, .01, 0, .28, 'steel', .8); goblet(M, -.1, .025, .02, 1.1); goblet(M, .08, .025, -.06, 1.1); bottle(M, .1, .025, .08, .28, '#4a1020')

@held('cake', carry='two')
def cake_(M): platter(M, 0, .01, 0, .22); cake(M, 0, .025, 0, .16, .14)

@held('pie', carry='two')
def pie_(M): pie(M, 0, .01, 0, .17)

@held('drumstick')
def drumstick_(M): drumstick(M, 0, -.03, 0, 1.3)

@held('skewer')
def skewer(M):
    shaft(M, -.1, .4, .006, PINE, .002)
    for i in range(6):
        y = .1 + i * .045; c = ('#7a3a1a', '#d02a1a', '#7a3a1a', '#5a9a2a', '#7a3a1a', '#f0e0c0')[i]
        M.box(.05, .038, .05, 0, y, 0, 'flesh:' + c, b=.012, ry=i * .7)

def apple(M, r=.05, c='#c8201a'):
    M.lathe([(0, -r * .8), (r * .5, -r * .95), (r * .9, -r * .5), (r, r * .1), (r * .85, r * .7), (r * .45, r * .95), (0, r * .7)], m=f'flesh:{c}:g:t', n=14, crease=120)
    M.rod((0, r * .7, 0), (r * .1, r * 1.3, 0), r * .07, 'matte:#4a3020', n=4)
    M.ball(r * .35, r * .4, r * 1.15, 0, 'satin:#4a8a2a', sq=(1, .15, .5), n=6, rz=.4)

@held('apple')
def apple_(M):
    with M.at(0, .04, 0): apple(M, .055)

@held('onion')
def onion_(M): onion(M, 0, -.02, 0, .06)

@held('tomato')
def tomato(M):
    M.ball(.055, 0, .04, 0, 'flesh:#d8281a:g', sq=.82, n=14, wob=lambda a, h, r: r * (1 + .04 * math.cos(a * 5)))
    M.slab(star(.035, .35, 6), .004, 0, .083, 0, 'satin:#3a7a2a', b=0)

@held('lollipop')
def lollipop(M):
    shaft(M, -.08, .15, .006, 'satin:#ffffff')
    M.cyl(.08, .025, 0, .21, -.0125, 'gloss:#f04a8a', rx=PI / 2, n=20, b=.008)
    pic_poly(M, circle(.072, 20), .144, .144, 0, .21, .0135, 'swirl:g')
    with M.at(ry=PI): pic_poly(M, circle(.072, 20), .144, .144, 0, .21, .0135, 'swirl:g')

@held('gourd')
def gourd(M):
    M.lathe([(0, -.14), (.05, -.13), (.08, -.08), (.075, -.03), (.04, .02), (.045, .06), (.035, .1), (.012, .13), (0, .13)], m='flesh:#c8a040', n=14, crease=120)
    M.cyl(.014, .03, 0, .125, 0, 'matte:#7a5a3a', n=6); M.ring(.042, .006, 0, .02, 0, 'rope', n=12, k=4)

# ------------------------------------------------------------------ paper and small things. Readable faces look along +Z in the authoring frame.
def sheet(M, w, h, cell, y=0., bend=.02, back='parchment'):
    f = lambda u, v, o=0: ((u - .5) * w, y + (v - .5) * h, bend * math.sin(u * PI) * -1 + o + bend * .5 * math.sin(v * 3))
    M.grid(lambda u, v: f(u, v, .002), 6, 4, 'pic:' + cell, noao=True); M.grid(lambda u, v: f(1 - u, v, -.002), 6, 4, back, noao=True)

@held('book', carry='read')
def book_(M):
    with M.at(0, 0, 0, rx=PI / 2): open_book(M, 0, 0, 0, .4, .27, '#6a1e20')

@held('scroll', carry='read')
def scroll_(M):
    sheet(M, .26, .34, 'letter', bend=.01)
    for s in (-1, 1):
        M.cyl(.022, .3, -.15, s * .18, 0, 'parchment', rz=-PI / 2, n=10, b=0)
        for e in (-1, 1): M.ball(.02, e * .17, s * .18, 0, DARK, n=6)

@held('newspaper', carry='read')
def newspaper(M):
    for s in (-1, 1):
        with M.at(s * .14, 0, .03, ry=-s * .25):
            M.card(.28, .38, 0, 0, .002, 'pic:news'); M.card(.28, .38, 0, 0, -.002, 'pic:news', ry=PI)

@held('poster', carry='read')
def poster(M):
    sheet(M, .34, .46, 'poster1')
    with M.at(0, 0, -.012, ry=PI): sheet(M, .34, .46, 'poster1')

@held('letter', carry='read')
def letter(M):
    sheet(M, .18, .24, 'letter', bend=.01); M.cyl(.02, .006, .05, -.08, .004, 'gloss:#a01a20', rx=PI / 2, n=10, b=0)

@held('script', carry='read')
def script(M):
    M.box(.22, .29, .015, 0, 0, -.01, 'matte:#f0ece0', c=True, b=0); M.box(.225, .295, .004, 0, 0, -.02, 'matte:#3a5a8a', c=True, b=0)
    M.card(.22, .29, 0, 0, -.001, 'pic:script')
    for y in (-.1, .1): M.ball(.007, -.095, y, 0, BRASS, n=5)

@held('ticket')
def ticket(M):
    M.box(.14, .07, .003, 0, .06, 0, 'matte:#e8c060', c=True, b=0); M.card(.14, .07, 0, .06, .002, 'pic:ticket'); M.card(.14, .07, 0, .06, -.002, 'pic:ticket', ry=PI)

@held('quill')
def quill(M):
    M.tube([(0, -.06, 0), (0, .1, 0), (.02, .25, 0)], [.003, .004, .002], 'satin:#f0e8d8', n=4, res=5)
    M.ext([(0, .05), (.035, .12), (.04, .2), (.02, .27), (-.015, .2), (-.02, .12)], .003, m='satin:#f8f4ec:t', b=0)
    M.cone(.004, .015, 0, -.06, 0, 'matte:#101018', rx=PI, n=4)

@held('coinpurse')
def coinpurse(M):
    M.lathe([(0, -.2), (.05, -.19), (.08, -.14), (.07, -.08), (.03, -.04), (.025, -.03), (.045, 0), (0, -.01)], m='leather:#7a4a28', n=12, wob=lambda a, h, r: r * (1 + .06 * math.sin(a * 6)), crease=100)
    M.ring(.03, .007, 0, -.035, 0, GOLD, n=10, k=4); M.tube([(-.02, -.03, 0), (0, .04, 0), (.02, -.03, 0)], .005, 'rope', n=4, res=5)
    M.cyl(.02, .005, 0, -.12, .078, GOLD, rx=PI / 2, n=10, b=0)

@held('key')
def key(M):
    M.ring(.035, .009, 0, 0, 0, GOLD, rx=PI / 2, n=12, k=5); shaft(M, .035, .2, .009, GOLD)
    M.box(.04, .015, .012, .025, .17, 0, GOLD, b=0); M.box(.03, .015, .012, .02, .14, 0, GOLD, b=0); M.ball(.014, 0, .06, 0, GOLD, n=6)

@held('gift')
def gift_(M): gift(M, .18, .16, .18, 0, -.03, .06, '#d8302a', '#f0c040')

@held('flowers')
def flowers_(M):
    for i in range(7):
        a = i * 2.4; d = .02 + i * .012; top = (math.cos(a) * d, .3 - d * .6, math.sin(a) * d)
        M.tube([(math.cos(a) * .015, -.12, math.sin(a) * .015), (0, 0, 0), top], .005, 'satin:#3e6a24', n=3)
        rose(M, *top, .04, ('#d01830', '#f06a90', '#f8f0f0')[i % 3], (top[0] * 4, 1, top[2] * 4))
    M.lathe([(.02, -.02), (.1, .2), (.095, .2), (.015, -.02)], m='satin:#f0e4d0', n=10); M.ring(.03, .01, 0, .03, 0, f'satin:{RED}', n=8, k=4)

# ------------------------------------------------------------------ instruments and noise
@along('megaphone', carry='blow')
def megaphone(M):
    M.cyl(.015, .1, 0, -.05, 0, DARK, n=6)
    M.lathe([(.025, -.15), (.03, -.1), (.14, .25), (.135, .25), (.025, -.1)], 0, .08, 0, f'gloss:{RED}:t', rx=PI / 2, n=16)
    M.ring(.14, .01, 0, .08, .25, GOLD, rx=PI / 2, n=16, k=4); M.ring(.06, .008, 0, .08, 0, GOLD, rx=PI / 2, n=12, k=4)

@along('horn', carry='blow')
def horn(M):
    M.lathe([(.015, -.12), (.01, -.1), (.012, .3), (.02, .4), (.07, .5), (.065, .5), (.01, .38)], 0, .05, 0, BRASS, rx=PI / 2, n=14, crease=70)
    M.tube([(0, .05, .25), (0, -.03, .28), (0, -.05, .15), (0, -.03, .02), (0, .05, 0)], .01, BRASS, n=6, res=10)
    M.box(.005, .16, .2, 0, -.2, .15, f'velvet:{RED}:t', b=0); M.box(.008, .02, .2, 0, -.2, .15, GOLD, b=0)

@along('flute', carry='blow')
def flute(M):
    M.cyl(.013, .5, 0, 0, -.1, 'wood_fine:#c8a070', rx=PI / 2, n=8, b=0)
    for i in range(6): M.ball(.005, 0, .012, .1 + i * .04, 'matte:#201810', n=4)
    for z in (-.1, .38): M.cyl(.016, .02, 0, 0, z, BRASS, rx=PI / 2, n=8, b=0)

@held('drum', carry='two')
def drum(M):
    with M.at(0, -.2, .05):
        M.cyl(.22, .22, m=f'gloss:{RED}:t', n=20, b=0); M.cyl(.215, .005, 0, .22, 0, 'satin:#f0e8d0', n=20, b=0)
        for y in (0, .22): M.ring(.222, .014, 0, y, 0, GOLD, n=20, k=4)
        M.tube([(math.sin(i / 16 * TAU) * .225, .02 if i % 2 else .2, math.cos(i / 16 * TAU) * .225) for i in range(17)], .005, 'matte:#f0f0f0', n=3)
        for s in (-1, 1): M.rod((s * .15, .3, -.2), (s * .05, .24, .05), .008, PINE, n=5); M.ball(.014, s * .05, .24, .05, PINE, n=5)

@held('tuba', carry='two')
def tuba(M):
    with M.at(0, -.25, .05):
        M.tube([(-.1, .5, 0), (-.14, .15, 0), (0, 0, 0), (.14, .12, 0), (.12, .5, 0)], [.03, .05, .07, .08, .1], BRASS, n=10, res=14)
        M.lathe([(.1, .48), (.13, .62), (.24, .74), (.23, .745), (.1, .6)], .12, 0, 0, BRASS, n=16, crease=80)
        M.ring(.1, .025, -.02, .25, .06, BRASS, rx=PI / 2, n=14, k=6)
        for i in range(3): M.cyl(.015, .14, -.06 + i * .04, .3, .08, BRASS, n=6); M.cyl(.018, .01, -.06 + i * .04, .45, .08, 'satin:#ffffff', n=6)
        M.tube([(-.1, .5, 0), (-.1, .6, -.1), (-.05, .62, -.2)], .012, BRASS, n=5, res=5)

@held('baton')
def baton(M): M.ball(.018, 0, -.03, 0, 'matte:#c8a070', sq=(1, 1.8, 1), n=8); shaft(M, 0, .35, .006, 'satin:#ffffff', .002)

@held('pompom')
def pompom(M):
    M.ball(.08, 0, .1, 0, f'satin:{RED}:t', n=8)
    for i in range(70):
        d = rdir(M); c = V((0, .1, 0)); t = d.orthogonal().normalized() * .018
        M.add([c + d * .05 - t, c + d * .05 + t, c + d * .17 + t, c + d * .17 - t], [(0, 1, 2, 3)], f'satin:{RED}:t' if i % 3 else 'satin:#f0c030', two=True, noao=True)

@held('sign')
def sign(M):
    shaft(M, -.3, .6, .02, PINE); M.box(.7, .45, .03, 0, .5, .03, 'wood_light:#c8a070', b=.008)
    M.card(.64, .4, 0, .725, .047, 'pic:notice'); M.card(.64, .4, 0, .725, .013, 'pic:poster2', ry=PI)

@held('microphone')
def microphone(M):
    shaft(M, -.1, .08, .016, 'gloss:#202024', .022)
    M.ball(.035, 0, .11, 0, 'chrome:#c0c0c8', n=12); M.ring(.034, .005, 0, .1, 0, 'chrome:#e0e0e8', n=12, k=4)

@held('duck_call')
def duck_call(M):
    M.lathe([(0, -.06), (.015, -.06), (.025, -.02), (.028, .06), (.02, .1), (.012, .14), (0, .14)], m='wood_fine:#8a4a20', n=10, crease=70); M.ring(.028, .005, 0, .03, 0, BRASS, n=10, k=4)

# ------------------------------------------------------------------ tools
@held('lantern')
def lantern_(M):
    lantern(M, 0, -.42, 0, .85); M.mark('light', 0, -.25, 0, intensity=4, range=8, color='#ffb060')

@held('bucket')
def bucket_(M):
    bucket(M, 0, -.46, 0, 1.); M.cyl(.14, .01, 0, -.24, 0, 'gloss:#3a6a8a', n=12, b=0)

@held('hammer')
def hammer(M):
    with side(M):
        shaft(M, -.1, .32, .018, PINE); grip(M, -.09, .06, .02)
        M.box(.16, .06, .06, .01, .28, 0, 'iron:#5a5c64', b=.01); M.cyl(.035, .03, .09, .31, 0, STEEL, rz=-PI / 2, n=10)

@held('paintbrush')
def paintbrush(M):
    shaft(M, -.08, .14, .012, 'wood_painted:#c03a2a', .014); M.box(.07, .05, .025, 0, .13, 0, STEEL, b=.003)
    M.box(.07, .07, .022, 0, .18, 0, 'matte:#d8c090', taper=(1, .4), b=.004); M.box(.072, .03, .016, 0, .225, 0, 'gloss:#3a7ad0:t', taper=(1, .5), b=.003)

@held('net')
def net(M):
    M.ring(.03, .008, 0, -.02, 0, 'rope', rx=PI / 2, n=8, k=4)
    n = 8
    R = lambda t: .03 + .2 * math.sin(min(1, t * 1.1) * PI * .85)
    for i in range(n):
        for s in (-1, 1): M.tube([(math.cos(i / n * TAU + s * t * 1.5) * R(t), -.04 - t * .55, math.sin(i / n * TAU + s * t * 1.5) * R(t)) for t in [k / 8 for k in range(9)]], .006, 'rope', n=3, caps=False)
    for i in range(4): a = i * 1.6; M.ball(.025, math.cos(a) * .12, -.56, math.sin(a) * .12, IRON, n=6)

@held('rope')
def rope(M):
    for i in range(5): M.tube([(math.sin(a) * (.1 + i * .008), -.2 + math.cos(a) * .2, (i - 2) * .022) for a in [k / 14 * TAU for k in range(14)]], .014, 'rope', n=5, closed=True)
    M.tube([(.05, -.05, .05), (.12, -.3, .06), (.1, -.55, .05)], .014, 'rope', n=5, res=6)

@held('stick')
def stick(M):
    M.tube([(0, -.12, 0), (.01, .2, 0), (-.015, .5, .01), (.01, .75, 0)], [.02, .02, .017, .012], 'bark', n=6, res=8)
    M.tube([(0, .4, 0), (.08, .5, 0), (.12, .58, 0)], [.012, .008, .004], 'bark', n=4); M.ball(.03, .13, .6, 0, 'satin:#5a8a2a', sq=(1, .3, .6), n=6)

@held('paddle')
def paddle(M):
    """Blade at the lower end, like the broom."""
    shaft(M, -.5, .7, .02, PINE); M.box(.12, .035, .035, 0, .7, 0, PINE, b=.01)
    M.ext([(-.02, 0), (.02, 0), (.09, -.15), (.1, -.5), (0, -.6), (-.1, -.5), (-.09, -.15)], .02, 0, -.45, 0, PINE, b=.006)
    M.box(.2, .05, .024, 0, -.85, 0, f'wood_painted:{RED}:t', b=0)

@held('telescope')
def telescope(M):
    for r, y, L, m in ((.022, -.1, .15, BRASS), (.028, .03, .15, 'leather:#5a2a1a'), (.035, .16, .18, BRASS)): M.cyl(r, L, 0, y, 0, m, n=12)
    M.cyl(.03, .005, 0, .34, 0, 'gem:#80b0ff', n=12, b=0)

@held('mirror')
def mirror(M):
    shaft(M, -.1, .08, .014, GOLD, .018); M.ball(.02, 0, -.1, 0, GOLD, n=6)
    o = [(math.cos(a) * .09, math.sin(a) * .11) for a in [i / 20 * TAU for i in range(20)]]
    M.ext(o, .015, 0, .18, 0, GOLD, b=.005); M.ext([(a * .82, b * .85) for a, b in o], .004, 0, .18, .008, 'mirror', b=0); M.ext([(a * .82, b * .85) for a, b in o], .004, 0, .18, -.008, 'mirror', b=0)

@held('coconuts')
def coconuts(M):
    for s in (-1, 1): M.lathe([(0, -.05), (.035, -.04), (.055, -.01), (.058, .01), (.05, .01), (.03, -.03), (0, -.04)], s * .06, .03, 0, 'bark:#6a4a30:u0.3', n=12, mats=[None, None, None, 'satin:#f0e8d8', 'satin:#f0e8d8', 'satin:#f0e8d8'], rz=s * .5)

# ------------------------------------------------------------------ nursery and play
@held('hobbyhorse')
def hobbyhorse(M):
    shaft(M, -.7, .55, .018, PINE); M.cyl(.06, .03, -.015, -.7, 0, f'wood_painted:{RED}', rz=-PI / 2, n=10)
    with M.at(0, .6, .02, rx=.3):
        c = 'linen:#f0ece4'
        M.ball(.09, 0, 0, 0, c, sq=(.8, 1.3, 1), n=12); M.ball(.07, 0, .03, .13, c, sq=(.8, .85, 1.7), n=12, rx=.4)
        M.ball(.05, 0, -.02, .23, 'satin:#c8a0a0', sq=(.9, .9, .8), n=8)
        for s in (-1, 1): M.cone(.025, .08, s * .04, .1, -.02, c, n=6); M.ball(.014, s * .062, .06, .07, 'gloss:#101010', n=6)
        for i in range(6): M.ball(.04, 0, .12 - i * .045, -.06 - i * .008, 'linen:#8a4a20:t', sq=(.6, 1, 1.2), n=6)
        M.ring(.062, .008, 0, .0, .17, f'leather:{RED}', rx=PI / 2 + .4, n=10, k=4)

@held('rattle')
def rattle(M):
    shaft(M, -.07, .08, .012, 'gloss:#f0e0c0'); M.ring(.025, .008, 0, -.09, 0, 'gloss:#f0a0c0', rx=PI / 2, n=10, k=4)
    M.ball(.05, 0, .12, 0, 'gloss:#80c0f0:t', n=12); M.ring(.05, .008, 0, .12, 0, 'gloss:#f8e060', n=12, k=4)

@held('diaper')
def diaper(M):
    M.cushion(.2, .16, .07, 0, -.02, 0, 'linen:#f8f8f4', .8, 5); M.box(.06, .008, .008, .05, .1, .037, 'chrome:#c0c0c8', b=0); M.ball(.01, .08, .104, .037, 'gloss:#80c0f0', n=5)

@held('pacifier')
def pacifier(M):
    with M.at(0, 0, 0, sc=1.5):
        M.ring(.018, .005, m='gloss:#f0a0c0', rx=PI / 2, n=10, k=4); M.ball(.03, 0, .03, 0, 'gloss:#80c0f0:t', sq=(1.2, .3, .8), n=10); M.ball(.014, 0, .05, 0, 'rubber:#f0c080', sq=(1, 1.4, 1), n=8)

@held('baby_bundle', carry='two')
def baby_bundle(M):
    with M.at(0, .02, 0, rz=PI / 2 - .25):
        M.lathe([(0, -.25), (.08, -.22), (.12, -.1), (.13, .05), (.12, .15), (.08, .2), (0, .21)], m='linen:#f0d8e0:t', n=14, crease=120)
        M.ball(.085, 0, .14, .06, 'flesh:#8ab04a', n=12)
        for s in (-1, 1): M.ball(.01, s * .03, .15, .14, 'gloss:#201810', n=5); M.cone(.02, .05, s * .07, .18, .05, 'flesh:#8ab04a', rz=-s * 1.1, n=6)
        M.ring(.1, .03, 0, .15, .02, 'linen:#f0d8e0:t', rx=1.0, n=14, k=6)

# ------------------------------------------------------------------ carried loads, centred between the hands
@held('crate', carry='two')
def crate_(M): crate(M, .5, .45, .42, 0, -.22, .05)

@held('barrel', carry='two')
def barrel_(M): barrel(M, 0, -.32, .08, .24, .64, cheap=True)

@held('chest', carry='two')
def chest_(M):
    with M.at(0, -.18, .05, sc=.55): chest(M, m='wood_fine:#6a3a20', band=GOLD)

@held('chair', carry='two')
def chair_(M):
    with M.at(0, -.45, .05, ry=PI, sc=.9): chair(M)

@held('log', carry='two')
def log_(M): log(M, 1.3, .14, 0, 0, .05)

# ------------------------------------------------------------------ pickups, centred on the origin
def pickup(name, **kw): return model(name, 'held', lod=False, pickup=1, held=1, **kw)

@pickup('coin')
def coin(M, v):
    M.aoR = .05; g = 'gilt:#f8b020:e0.3'
    with M.at(rx=PI / 2):
        M.lathe([(0, -.018), (.17, -.018), (.18, -.03), (.22, -.03), (.23, -.02), (.23, .02), (.22, .03), (.18, .03), (.17, .018), (0, .018)], m=g, n=28, crease=40)
    for s in (0, PI):
        with M.at(ry=s): M.ext([(-.11, -.07), (.11, -.07), (.13, .06), (.06, .0), (0, .1), (-.06, .0), (-.13, .06)], .02, 0, 0, .025, 'gilt:#ffe070:e0.5', b=.005)

@pickup('secret')
def secret(M, v):
    M.aoR = .1
    with M.at(0, -.3, 0, sc=5):
        M.lathe([(0, 0), (.02, .003), (.042, .018), (.052, .04), (.044, .065), (.022, .085), (.009, .105), (0, .115)], m='gilt:#f8b020:e0.3', n=24, crease=120, wob=lambda a, h, r: r * (1 + .04 * math.cos(a * 8)))
        for i in range(3): a = i * 2.1; M.tube([(0, .1, 0), (math.cos(a) * .015, .13, math.sin(a) * .015), (math.cos(a) * .04, .155 - i * .01, math.sin(a) * .04)], [.008, .007, .001], 'gilt:#e8d040:e0.4', n=6, res=5)
        for i in range(5): a = i * 1.26; M.tube([(0, .004, 0), (math.cos(a) * .012, -.008, math.sin(a) * .012)], [.003, .001], 'gilt:#f8b020:e0.3', n=4)
    M.mark('glow', 0, 0, 0, scale=1., color='#ffd860')

@pickup('heart')
def heart_(M, v):
    M.aoR = .05; heart(M, .5, .24, 'gloss:#e8203a:e0.5:t'); M.mark('glow', 0, 0, 0, scale=.6, color='#ff6080')
