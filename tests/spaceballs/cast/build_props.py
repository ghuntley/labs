# Builds every held prop into assets/cast/props.bin and props.webp.
#   python3 tests/spaceballs/cast/build_props.py
# Prop space: the grip is at the origin, +y leaves the fist on the thumb side, +z runs out through the knuckles,
# +x is the side the palm faces. Flat things are modelled facing +z and turned into place with `p.turn`.
import sys, os, math, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
import geo
from geo import V, rx, ry, rz, hexc, norm, spline, Canvas, mixc
from pack import Pack, GAME

# surface: roughness, metalness, glow
SURF = {'matte': (.7, 0, 0), 'satin': (.4, 0, 0), 'gloss': (.18, 0, 0), 'metal': (.35, 1, 0), 'chrome': (.15, 1, 0), 'cloth': (.9, 0, 0),
        'wood': (.55, 0, 0), 'glow': (.4, 0, 1), 'lit': (.4, 0, .4), 'food': (.45, 0, 0), 'paper': (.85, 0, 0)}
PROPS = {}
ATLAS = 1024; TILE = 128
tiles = []


def tile(cv):
    tiles.append(cv.im.convert('RGB').resize((TILE, TILE), Image.LANCZOS) if cv.im.size != (TILE, TILE) else cv.im.convert('RGB'))
    i = len(tiles); n = ATLAS // TILE
    return ((i % n) / n, 1 - (i // n + 1) / n, 1 / n)


class P:
    def __init__(s): s.parts = []; s.sock = {}; s.meta = {}; s.R = np.eye(3); s.o = np.zeros(3); s.k = 1.

    def add(s, m, col, surf='satin', sharp=45, uv=None, two=False):
        Vp, F, UV = m
        if not len(F): return s
        N = geo.sharp_normals(Vp, F, sharp); T = F.ravel()
        Q = Vp[T]; C = col(Q) if callable(col) else np.tile(hexc(col), (len(Q), 1))
        if uv is None: U = np.tile([.5 * TILE / ATLAS, 1 - .5 * TILE / ATLAS], (len(Q), 1))
        else:
            e = 2 / TILE; U = np.array(uv[:2]) + (e + np.clip(UV[T], 0, 1) * (1 - 2 * e)) * uv[2]
        r, mt, g = SURF[surf]
        M = np.tile([r, mt, g], (len(Q), 1))
        Q = (Q * s.k) @ s.R.T + s.o; N = N @ s.R.T
        s.parts.append((Q, N, C, U, M))
        if two:
            i = np.arange(len(Q)).reshape(-1, 3)[:, ::-1].ravel(); s.parts.append((Q[i], -N[i], C[i], U[i], M[i]))
        return s

    def turn(s, R=None, o=(0, 0, 0), k=1.): s.R = np.eye(3) if R is None else R; s.o = V(o); s.k = k; return s
    def at(s, name, *v): s.sock[name] = [round(float(x), 4) for x in (V(v) * s.k) @ s.R.T + s.o]; return s

    # shorthands
    def box(s, c, size, col, surf='satin', bev=.3, R=None): return s.add(geo.rbox(c, size, bev, 1, R), col, surf)
    def cyl(s, a, b, r, col, surf='satin', r2=None, seg=14, bev=0.): return s.add(geo.cyl(a, b, r, r2, seg, bev), col, surf)
    def zc(s, z0, z1, r, col, surf='metal', y=0., x=0., **k): return s.cyl((x, y, z0), (x, y, z1), r, col, surf, **k)
    def yc(s, y0, y1, r, col, surf='satin', x=0., z=0., **k): return s.cyl((x, y0, z), (x, y1, z), r, col, surf, **k)
    def ball(s, c, r, col, surf='satin', seg=12, R=None): return s.add(geo.ball(c, r, seg, max(4, seg * 2 // 3), R), col, surf, 80)
    def lathe(s, prof, col, surf='satin', at=(0, 0, 0), seg=20, R=None, **k):
        two = k.pop('two', False); return s.add(geo.lathe(prof, seg, at, R, **k), col, surf, two=two)
    def tube(s, pts, r, col, surf='satin', seg=8, n=None, **k): return s.add(geo.tube(pts, r, seg, n=n, **k), col, surf, 70)
    def ring(s, c, R, r, col, surf='metal', rot=None, seg=20, **k): return s.add(geo.torus(c, R, r, seg, 6, rot, **k), col, surf, 80)
    def slab(s, out, d, col, surf='satin', at=(0, 0, 0), R=None, bev=0.): return s.add(geo.slab(out, d, bev, at, R), col, surf)
    def side(s, out, d, col, surf='satin', x=0., bev=.003):
        """An outline drawn in (z, y), extruded across x."""
        return s.add(geo.slab(out, d, bev, (x, 0, 0), ry(-90)), col, surf)
    def card(s, c, w, h, t, R=None, surf='paper', back=False):
        q = np.array([[[-w / 2, h / 2, 0], [w / 2, h / 2, 0]], [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0]]])
        m = geo.outward(geo.grid(q), (0, 0, -1))
        return s.add(geo.xf(m, c, R), '#ffffff', surf, uv=t, two=back)
    def wrap(s, r, y0, y1, t, at=(0, 0, 0), surf='satin', a0=-math.pi / 2, a1=1.5 * math.pi, seg=20):
        return s.add(upright(geo.lathe([(r, y0), (r, y1)], seg, at, a0=a0, a1=a1)), '#ffffff', surf, uv=t)


def upright(m):
    """Lathe textures run upward; turn them the right way up."""
    Q, F, U = m; U = U.copy(); U[:, 1] = 1 - U[:, 1]; return Q, F, U


def prop(f): PROPS[f.__name__] = f; return f


GUN, STEEL, DARK, GOLD, CHROME, WHITE, RED = '#2c2e33', '#8a8e96', '#17181b', '#d8a840', '#c8ccd4', '#ece8e0', '#b8202a'
rng = np.random.default_rng(7)
# Turn a flat thing modelled facing +z so that its face looks out from the back of the hand, or out from the palm.
FACE_OUT = ry(-90)
FACE_IN = ry(90)


def label(bg, fg, txt, sub=None, kind='sans', band=None):
    c = Canvas(256, 256, bg)
    if band: c.rect(0, 70, 256, 186, band)
    for x in (0, 128):
        c.text(txt, x + 10, 84 if sub else 90, x + 118, 140 if sub else 166, fg, kind)
        if sub: c.text(sub, x + 16, 146, x + 112, 176, fg)
    return tile(c)


def lines(c, x0, y0, x1, y1, col='#555555', gap=14):
    for y in range(y0, y1, gap): c.rect(x0, y, x1 - int(rng.integers(0, 40)), y + 4, col)


# ------------------------------------------------------------------ weapons
def grip(p, col=DARK, rake=14):
    p.box((0, 0, 0), (.03, .11, .045), col, 'matte', .5, rx(rake))
    p.tube([(0, .05, .02), (0, .015, .075), (0, -.005, .07), (0, -.01, .02)], .005, GUN, 'metal', 6, n=8)
    p.box((0, .03, .04), (.008, .025, .008), STEEL, 'metal')


@prop
def blaster(p):
    grip(p)
    p.box((0, .075, .04), (.036, .05, .17), GUN, 'metal', .35)
    p.zc(.1, .22, .014, STEEL, y=.08); p.zc(.2, .24, .02, GUN, y=.08, r2=.024)
    for i in range(4): p.zc(.13 + i * .016, .138 + i * .016, .021, DARK, y=.08)
    p.zc(-.02, .1, .012, DARK, y=.118); p.box((0, .105, .04), (.012, .02, .03), GUN, 'metal')
    p.box((0, .078, .03), (.04, .012, .06), '#ff5030', 'glow')
    p.at('muzzle', 0, .08, .25); p.at('tip', 0, .08, .25)


@prop
def raygun(p):
    grip(p, '#c02030')
    p.ball((0, .09, .03), (.035, .04, .08), CHROME, 'chrome', 16)
    p.zc(.08, .24, .012, CHROME, 'chrome', y=.09, r2=.006)
    for i, r in enumerate((.04, .032, .024)): p.ring((0, .09, .13 + i * .035), r, .006, '#e0b020', 'gloss', rx(90))
    p.ball((0, .09, .25), .014, '#40ff80', 'glow')
    p.side([(-.04, .11), (.03, .12), (-.06, .17)], .008, '#c02030', 'gloss')
    p.at('muzzle', 0, .09, .26); p.at('tip', 0, .09, .26)


@prop
def rifle(p):
    grip(p)
    p.box((0, .085, .08), (.045, .07, .36), GUN, 'metal', .3)
    p.side([(-.08, .11), (-.08, .06), (-.3, .0), (-.32, .0), (-.32, .12)], .04, DARK, 'matte')
    p.zc(.25, .62, .016, STEEL, y=.09); p.zc(.24, .46, .028, DARK, 'matte', y=.085)
    for i in range(6): p.zc(.27 + i * .03, .282 + i * .03, .031, GUN, y=.085)
    p.zc(.58, .66, .024, GUN, y=.09, r2=.028)
    p.zc(-.02, .2, .018, DARK, y=.15); p.zc(.2, .205, .015, '#ff3020', 'glow', y=.15)
    for z in (.02, .15): p.box((0, .128, z), (.015, .03, .02), GUN, 'metal')
    p.box((0, .02, .14), (.03, .1, .05), STEEL, 'metal', .3, rx(-10))
    p.box((0, .09, .05), (.05, .012, .1), '#ff4020', 'glow')
    p.box((0, .04, .3), (.03, .06, .04), DARK, 'matte')
    p.at('muzzle', 0, .09, .67); p.at('tip', 0, .09, .67); p.at('grip2', 0, .03, .3)


@prop
def flamer(p):
    grip(p, '#d02020')
    p.box((0, .085, .1), (.06, .08, .34), '#e8b020', 'gloss', .5)
    p.zc(.0, .3, .035, '#d02020', 'gloss', y=.0, bev=.01)
    p.zc(.26, .6, .02, STEEL, y=.09); p.zc(.56, .68, .025, GUN, y=.09, r2=.045)
    p.zc(.3, .6, .008, '#c08040', y=.055); p.ball((0, .06, .64), .01, '#ff8020', 'glow')
    for i in range(3): p.zc(.06 + i * .07, .08 + i * .07, .037, DARK, 'matte', y=0)
    p.box((0, .14, .08), (.02, .03, .16), '#d02020', 'gloss')
    p.at('muzzle', 0, .09, .69); p.at('tip', 0, .09, .69); p.at('grip2', 0, .02, .32)


def hilt(p, col, gem):
    p.yc(-.14, .1, .018, col, 'chrome', bev=.004)
    for i in range(6): p.yc(-.12 + i * .022, -.108 + i * .022, .0205, DARK, 'matte')
    p.yc(.1, .14, .02, col, 'chrome', r2=.026); p.yc(.14, .15, .026, DARK, 'metal')
    p.yc(-.16, -.14, .022, GOLD if col != GOLD else STEEL, 'chrome', r2=.018)
    p.box((0, .05, .02), (.014, .04, .012), DARK, 'metal'); p.ball((0, .06, .027), .007, gem, 'glow')
    p.at('base', 0, .15, 0); p.at('grip2', 0, -.09, 0)


@prop
def saber(p): hilt(p, '#9aa0a8', '#40ff60'); p.meta['blade'] = 0x40ff60
@prop
def saberGold(p): hilt(p, GOLD, '#ffc040'); p.meta['blade'] = 0xffc040


@prop
def hairdryer(p):
    p.box((0, 0, 0), (.035, .13, .05), '#e86a90', 'gloss', .6, rx(10))
    p.ball((0, .11, .0), (.06, .065, .08), '#f08aa8', 'gloss', 18)
    p.zc(.03, .2, .055, '#f08aa8', 'gloss', y=.11, r2=.035, seg=18); p.zc(.2, .24, .036, CHROME, 'chrome', y=.11, r2=.03)
    p.zc(-.085, -.07, .04, CHROME, 'chrome', y=.11); p.box((0, .02, .03), (.015, .03, .01), WHITE)
    p.tube([(0, -.06, -.01), (0, -.15, -.03), (.03, -.25, 0), (0, -.32, .05)], .005, WHITE, n=10)
    p.at('muzzle', 0, .11, .25); p.at('tip', 0, .11, .25)


@prop
def scanner(p):
    grip(p, '#555a60', 8)
    p.box((0, .09, .05), (.07, .05, .16), '#c8c4b8', 'satin', .4)
    c = Canvas(128, 128, '#062010'); [c.oval(64 - r, 64 - r, 64 + r, 64 + r, None, '#30d060', 2) for r in (20, 40, 58)]
    c.line([(64, 64), (100, 30)], '#80ffa0', 4); c.oval(80, 70, 92, 82, '#ff4030')
    p.card((0, .1165, .03), .055, .08, tile(c), rx(-90), 'lit')
    p.zc(.13, .17, .008, STEEL, y=.09); p.add(geo.lathe([(0, 0), (.03, .008), (.05, .025)], 16, (0, .09, .16), rx(90)), CHROME, 'chrome', two=True)
    p.ball((0, .09, .2), .008, '#ff3020', 'glow')
    p.at('muzzle', 0, .09, .21); p.at('tip', 0, .09, .21)


# ------------------------------------------------------------------ cups and cans
CUP = (.03, 0, .02)   # centre of a cup sitting in the palm


@prop
def mug(p):
    c = (.0, 0, .075)
    p.lathe([(0, -.05), (.038, -.05), (.042, -.045), (.042, .055), (.037, .055), (.036, -.04), (0, -.04)], WHITE, 'gloss', c)
    p.yc(.03, .035, .0365, '#2a160a', 'gloss', z=.075)
    p.tube([(0, .035, .036), (0, .035, .0), (0, -.0, -.008), (0, -.03, .0), (0, -.03, .036)], .008, WHITE, 'gloss', n=10)
    p.yc(.0, .015, .0425, '#b02a2a', 'gloss', z=.075)
    p.at('tip', 0, .06, .075)


def can(p, t, r=.033, h=.125, top=CHROME):
    x, _, z = CUP; y0 = -h / 2
    p.lathe([(0, y0), (r * .8, y0), (r, y0 + .01), (r, y0 + h - .012), (r * .82, y0 + h), (0, y0 + h - .004)], top, 'chrome', (x, 0, z))
    p.wrap(r + .0008, y0 + .012, y0 + h - .014, t, (x, 0, z), 'gloss')
    p.at('tip', x, y0 + h, z)


@prop
def can_(p): can(p, label('#e8b020', '#5a2a08', 'LIQUID', 'SCHWARTZ', 'round', '#f6dc70'), .036, .14, GOLD)


@prop
def aircan(p):
    c = Canvas(256, 256, '#1f7a4a')
    for x in (0, 128): c.oval(x + 14, 50, x + 114, 206, '#f2ecd0'); c.text('Purriere', x + 20, 90, x + 108, 130, '#1f5a8a', 'italic'); c.text('AIR', x + 34, 136, x + 94, 176, '#1f7a4a')
    x, _, z = CUP
    p.lathe([(0, -.08), (.03, -.08), (.038, -.06), (.038, .02), (.03, .06), (.014, .09), (.014, .11), (0, .11)], '#2f8a50', 'gloss', (x, 0, z), n=16)
    p.wrap(.0395, -.05, .02, tile(c), (x, 0, z), 'gloss'); p.yc(.105, .125, .016, GOLD, 'metal', x=x, z=z)
    p.at('tip', x, .13, z)


@prop
def shaving(p):
    can(p, label('#2a6ac0', '#ffffff', 'FOAM', 'SHAVE', 'round'), .03, .16)
    x, _, z = CUP; p.yc(.08, .11, .02, WHITE, 'gloss', x=x, z=z, r2=.016); p.box((x, .1, z + .02), (.01, .01, .015), WHITE)
    p.at('muzzle', x, .1, z + .03); p.at('tip', x, .1, z + .03)


@prop
def jam(p):
    x, _, z = .035, 0, .02
    p.lathe([(0, -.06), (.04, -.06), (.046, -.05), (.046, .04), (.038, .055), (0, .055)], '#8a0a2a', 'gloss', (x, 0, z))
    p.wrap(.047, -.03, .025, label('#f4ecd8', '#8a0a2a', 'JAM', 'RASPBERRY', 'serif'), (x, 0, z))
    p.yc(.05, .075, .042, GOLD, 'metal', x=x, z=z, bev=.004); p.at('tip', x, .08, z)


@prop
def glass(p):
    p.lathe([(0, -.08), (.035, -.08), (.035, -.076), (.005, -.07), (.004, .0), (.03, .02), (.04, .06), (.034, .11), (.031, .11), (.036, .06), (0, .03)], '#c8d8e0', 'gloss')
    p.lathe([(0, .028), (.03, .035), (.0375, .065), (0, .065)], '#7a0a20', 'gloss'); p.at('tip', 0, .11, 0)


@prop
def icecream(p):
    p.lathe([(0, -.09), (.036, .06), (0, .06)], '#c89050', 'food', mod=lambda a, r, y, t: (r * (1 + .05 * np.sin(a * 10)), y))
    p.ball((0, .085, 0), .043, '#f4c0c8', 'food', 14); p.ball((0, .14, 0), .036, '#7a4a2a', 'food', 14); p.ball((0, .185, 0), .012, '#d01020', 'gloss')
    p.ball((.03, .06, .02), (.01, .018, .01), '#f4c0c8', 'food', 8); p.at('tip', 0, .19, 0)


@prop
def popcorn(p):
    x, z = .06, .02
    c = Canvas(128, 128, '#ffffff'); [c.rect(i * 16, 0, i * 16 + 8, 128, '#d02020') for i in range(8)]
    c.rect(20, 44, 108, 84, '#f0c020'); c.text('CORN', 24, 48, 104, 80, '#c01818', 'round')
    p.add(upright(geo.lathe([(.05, -.08), (.07, .08)], 4, (x, 0, z), ry(45))), '#ffffff', 'paper', 30, uv=tile(c), two=True); p.box((x, -.08, z), (.07, .005, .07), WHITE, 'paper')
    for i in range(22):
        a, r = rng.uniform(0, 6.3), rng.uniform(0, .045); p.ball((x + r * math.cos(a), .08 + (.05 - r) * .6 + rng.uniform(0, .01), z + r * math.sin(a)), .014, '#f8ecc0', 'food', 6)
    p.at('tip', x, .1, z)


# ------------------------------------------------------------------ things to speak into
@prop
def mic(p):
    p.yc(-.08, .07, .013, DARK, 'satin', r2=.019); p.yc(.06, .075, .022, CHROME, 'chrome')
    p.ball((0, .1, 0), .03, '#9a9ea6', 'metal', 14); p.ring((0, .1, 0), .03, .003, DARK)
    p.tube([(0, -.08, 0), (0, -.16, .01), (.02, -.24, -.02), (0, -.32, 0)], .004, DARK, 'matte', n=10); p.at('tip', 0, .13, 0)


@prop
def bullhorn(p):
    p.box((0, 0, 0), (.03, .11, .04), DARK, 'matte', .5)
    p.zc(-.08, .02, .035, '#d8d4c8', y=.1, bev=.005)
    p.add(geo.lathe([(.03, 0), (.04, .08), (.07, .18), (.11, .25)], 20, (0, .1, .02), rx(90)), '#e8e4d8', 'gloss', two=True)
    p.ring((0, .1, .27), .11, .008, RED, 'gloss', rx(90), 24); p.zc(.05, .2, .02, RED, 'gloss', y=.1, r2=.01)
    p.at('muzzle', 0, .1, .28); p.at('tip', 0, .1, .28)


@prop
def phone(p):
    # a chunky handset: earpiece up, mouthpiece down, both facing the palm side
    p.tube([(0, -.09, 0), (-.012, 0, 0), (0, .09, 0)], [.016, .014, .016], '#e8dcc0', 'gloss', 10, n=8, flat=1.3)
    for y in (.1, -.1): p.cyl((-.01, y, 0), (.035, y * 1.08, 0), .022, '#e8dcc0', 'gloss', .032, bev=.005)
    a = np.linspace(0, 50, 90); p.tube(np.stack([np.cos(a) * .006, -.13 - a * .0025, np.sin(a) * .006], 1), .002, '#e8dcc0', seg=4)
    p.at('tip', .03, -.1, 0)


@prop
def cigar(p):
    p.turn(None, (.0, .035, .04))
    p.zc(-.02, .12, .011, '#6a4024', 'matte', x=.0); p.zc(.01, .025, .0115, '#c02020', 'gloss'); p.zc(.12, .135, .0105, '#8a8a8a', 'matte')
    p.zc(.118, .124, .0115, '#ff6020', 'glow'); p.at('tip', 0, 0, .135)


# ------------------------------------------------------------------ flat things
def flat(p, w, h, d, col, t, surf='satin', lift=.3, back=None, tsurf='paper', read=False):
    """A slab held by its lower edge. Its face looks out from the back of the hand, or from the palm for reading."""
    p.turn(FACE_IN if read else FACE_OUT, (.012 if read else -.012, h * lift, w * .3))
    p.box((0, 0, 0), (w, h, d), col, surf, .3)
    p.card((0, 0, d / 2 + .001), w * .94, h * .94, t, surf=tsurf)
    if back: p.card((0, 0, -d / 2 - .001), w * .94, h * .94, back, ry(180), tsurf)
    p.at('tip', 0, h / 2, 0); p.at('mid', 0, 0, 0)


@prop
def clipboard(p):
    c = Canvas(256, 256, '#f4f2ea'); c.text('ORDERS', 50, 20, 206, 56, '#202020'); lines(c, 30, 76, 226, 240)
    for y in range(76, 240, 28): c.rect(14, y - 2, 24, y + 8, None, 0, '#303030', 2)
    flat(p, .23, .32, .008, '#8a6038', tile(c), 'wood', read=True); p.box((0, .15, .01), (.1, .035, .015), CHROME, 'chrome')


@prop
def book(p):
    c = Canvas(256, 256, '#f0e6cc'); c.rect(124, 0, 132, 256, '#b0a080'); lines(c, 16, 30, 116, 230, '#6a5a48', 12); lines(c, 142, 30, 242, 230, '#6a5a48', 12)
    flat(p, .3, .22, .03, '#6a1a1a', tile(c), 'satin', read=True); p.box((0, 0, -.017), (.31, .23, .008), '#6a1a1a')


@prop
def notepad(p):
    c = Canvas(128, 128, '#f8f4d8'); lines(c, 12, 24, 116, 120, '#3050a0', 12)
    flat(p, .09, .14, .012, '#f8f4d8', tile(c), 'paper', read=True)
    for i in range(6): p.ring((-.035 + i * .014, .07, 0), .008, .0015, STEEL, 'metal', rz(90), 8)


@prop
def photo(p):
    c = Canvas(256, 256, '#ffffff'); c.rect(16, 16, 240, 210, '#c8a0b0'); c.oval(70, 40, 186, 170, '#e8b898'); c.oval(60, 28, 196, 100, '#4a2c1c')
    c.oval(84, 70, 172, 170, '#e8b898'); c.oval(104, 100, 116, 112, '#201010'); c.oval(140, 100, 152, 112, '#201010')
    c.poly([(128, 90), (118, 150), (190, 150), (150, 120)], '#d89878'); c.line([(128, 90), (190, 150), (118, 150)], '#802020', 4)
    c.rect(70, 170, 186, 210, '#ffffff')
    flat(p, .16, .2, .004, WHITE, tile(c), 'gloss', tsurf='gloss')


@prop
def map_(p):
    c = Canvas(256, 256, '#e4d2a0')
    for i in range(7): x, y = rng.integers(20, 230, 2); c.oval(x - 30, y - 20, x + 30, y + 20, '#b8c890')
    c.line([(30, 220), (80, 160), (70, 110), (150, 120), (190, 60)], '#a02020', 4); c.line([(178, 48), (202, 72)], '#a02020', 6); c.line([(202, 48), (178, 72)], '#a02020', 6)
    for x in (85, 170): c.line([(x, 0), (x, 256)], '#b8a070', 2)
    p.turn(ry(180), (.2, .06, .02)); p.card((0, 0, 0), .42, .32, tile(c), back=True); p.at('tip', 0, .16, 0); p.at('grip2', -.2, -.06, 0)


@prop
def clapper(p):
    c = Canvas(256, 256, '#18181a'); c.text('SPACE OPERA', 20, 20, 236, 60, '#f0f0f0')
    for y in (80, 140, 200): c.line([(10, y), (246, y)], '#e0e0e0', 3)
    c.text('SCENE 12', 20, 92, 236, 128, '#e0e0e0', 'plain'); c.text('TAKE 87', 20, 152, 236, 188, '#e0e0e0', 'plain')
    flat(p, .28, .22, .012, '#18181a', tile(c), 'matte')
    s = Canvas(128, 128, '#f0f0f0'); [s.poly([(i * 32, 128), (i * 32 + 16, 128), (i * 32 + 48, 0), (i * 32 + 32, 0)], '#101010') for i in range(-2, 5)]
    t = tile(s)
    for y, a in ((.128, 0), (.17, 14)):
        R = rz(a); o = V(-.14, y, 0) + R @ V(.14, 0, 0); p.box(o, (.28, .035, .014), '#202020', R=R)
        p.card(o + [0, 0, .008], .28, .035, t, R); p.card(o - [0, 0, .008], .28, .035, t, R @ ry(180))


@prop
def keycard(p):
    c = Canvas(128, 128, '#e8e8f0'); c.rect(0, 20, 128, 44, '#202020'); c.rect(14, 64, 44, 90, '#d0a030'); c.text('PASS', 54, 66, 118, 90, '#2040a0')
    flat(p, .09, .058, .003, WHITE, tile(c), 'gloss', .1)


@prop
def remote(p):
    # pointed along +z like a pistol, buttons on top
    p.box((.01, .0, .04), (.05, .025, .18), '#30333a', 'satin', .4)
    for i in range(4):
        for j in range(2): p.box((-.001 + j * .022, .014, .03 + i * .022), (.014, .006, .014), ['#d0d0d0', '#d03030', '#30a050', '#e0c030'][(i + j) % 4], 'gloss')
    p.ball((.01, .0, .132), .008, '#ff2010', 'glow'); p.at('tip', .01, 0, .14); p.at('muzzle', .01, 0, .14)


@prop
def binoculars(p):
    # looking along +y; the other barrel lies toward the palm
    for x in (.03, .1):
        p.yc(-.06, .07, .024, DARK, 'matte', x=x, r2=.032, bev=.004); p.yc(-.08, -.06, .018, GUN, x=x); p.yc(.07, .073, .027, '#30507a', 'gloss', x=x)
    p.box((.065, 0, 0), (.05, .06, .02), GUN, 'metal'); p.at('tip', .065, .08, 0); p.at('grip2', .13, 0, 0)


# ------------------------------------------------------------------ carried by a handle
@prop
def suitcase(p):
    # handle along y; the case hangs toward +z
    p.tube([(0, -.07, .05), (0, -.06, 0), (0, .06, 0), (0, .07, .05)], .012, '#4a2a18', 'satin', n=10)
    c = Canvas(256, 256, '#d8c8a8')
    for i in range(40):
        x, y = rng.integers(0, 256, 2); col = ['#c05a70', '#d89a40', '#6a8a50', '#8a6aa0'][i % 4]
        for k in range(5): a = k * 1.256; c.oval(x + 9 * math.cos(a) - 7, y + 9 * math.sin(a) - 7, x + 9 * math.cos(a) + 7, y + 9 * math.sin(a) + 7, col)
        c.oval(x - 5, y - 5, x + 5, y + 5, '#f0e0a0')
    t = tile(c)
    p.box((0, 0, .25), (.18, .56, .4), '#c8b898', 'cloth', .25)
    for sg in (1, -1): p.card((sg * .0915, 0, .25), .5, .35, t, ry(90 * sg) @ rz(90 * sg), 'cloth')
    for y in (-.17, .17): p.box((0, y, .25), (.19, .03, .408), '#5a3420', 'satin', .2); p.box((0, y, .048), (.05, .04, .012), GOLD, 'metal')
    p.at('tip', 0, 0, .45)


@prop
def lantern(p):
    p.turn(rx(-90))   # modelled upright; hangs along +z
    p.tube([(-.05, -.08, 0), (-.04, -.01, 0), (0, 0, 0), (.04, -.01, 0), (.05, -.08, 0)], .004, GUN, 'metal', n=10)
    p.lathe([(0, -.3), (.07, -.3), (.07, -.27), (.05, -.26)], '#7a5a2a', 'metal'); p.lathe([(.065, -.12), (.04, -.09), (.015, -.07), (0, -.07)], '#7a5a2a', 'metal')
    p.lathe([(.04, -.26), (.055, -.19), (.04, -.12)], '#ffc060', 'glow')
    for i in range(4): a = i * math.pi / 2 + .78; p.cyl((.062 * math.cos(a), -.26, .062 * math.sin(a)), (.062 * math.cos(a), -.12, .062 * math.sin(a)), .004, GUN, 'metal', seg=6)
    p.at('mid', 0, -.19, 0); p.at('tip', 0, -.19, 0); p.meta['light'] = [0xffb050, 5, 7, 1]


@prop
def parasol(p):
    p.yc(-.12, .85, .009, '#e8dcc8', 'wood'); p.tube([(0, -.12, 0), (0, -.17, .01), (0, -.18, .04), (0, -.15, .06)], .011, '#e8dcc8', 'wood', n=8)
    mod = lambda a, r, y, t: (r * (1 - .04 * np.abs(np.sin(a * 5))), y - .02 * np.abs(np.sin(a * 5)) * (r / .5))
    p.add(geo.lathe([(.5, .62), (.42, .7), (.28, .78), (.1, .83), (0, .84)], 40, mod=mod, n=8), lambda Q: mixc('#f6e6ea', '#e8a0b4', (np.floor((np.arctan2(Q[:, 0], Q[:, 2]) + 3.1416) / (math.pi / 5)) % 2) * .6), 'cloth', 80, two=True)
    p.add(geo.lathe([(.51, .57), (.5, .62)], 60, mod=lambda a, r, y, t: (r * (1 + .02 * np.sin(a * 30)), y)), '#ffffff', 'cloth', 80, two=True)
    p.ball((0, .86, 0), .015, GOLD, 'metal'); p.at('tip', 0, .87, 0)


@prop
def torch(p):
    p.yc(-.2, .3, .018, '#6a4a2a', 'wood', r2=.024); p.yc(.26, .38, .036, '#3a2c20', 'cloth', r2=.04, bev=.01)
    p.ring((0, .27, 0), .038, .006, GUN); p.at('tip', 0, .4, 0); p.at('mid', 0, .48, 0)
    p.meta['flame'] = 1; p.meta['light'] = [0xff9040, 7, 9, 1]


def bloom(p, c, r, col, n=(0, 1, 0)):
    R = geo.aim(n)
    for k, (m, s) in enumerate(((6, 1.), (5, .65))):
        for i in range(m):
            a = i / m * 6.283 + k; o = R @ V(math.cos(a) * r * .5 * s, k * r * .25, math.sin(a) * r * .5 * s)
            p.add(geo.ball(V(c) + o, (r * .55 * s, r * .22, r * .4 * s), 6, 4, R @ ry(-math.degrees(a))), col, 'cloth', 80)
    p.ball(V(c) + R @ V(0, r * .3, 0), r * .25, '#e8b830', 'matte', 6)


@prop
def bouquet(p):
    p.yc(-.1, .08, .022, '#f4f0e8', 'cloth', r2=.03); p.lathe([(.03, .06), (.12, .14), (.13, .16)], '#f8f4f0', 'cloth', two=True)
    for i in range(11):
        a = i * 2.4; r = .1 * math.sqrt(i / 11); d = norm(V(math.cos(a) * r, .12, math.sin(a) * r))
        bloom(p, V(0, .1, 0) + d * .13, .04, ['#fff8f0', '#f4c8d0', '#f8e0b0'][i % 3], d)
    for s in (1, -1): p.tube([(0, -.02, .02), (s * .03, -.12, .04), (s * .02, -.25, .03)], .01, '#f4f0e8', 'cloth', 4, n=6, flat=.2)
    p.at('tip', 0, .25, 0)


@prop
def flowers(p):
    for i in range(6):
        a = i * 1.05; d = V(math.cos(a) * .07, .3 + (i % 2) * .05, math.sin(a) * .07)
        p.tube([(0, -.1, 0), (0, .05, 0), d], .004, '#3a7a30', 'matte', 5, n=6); bloom(p, d, .035, ['#e03040', '#f0c030', '#e070b0'][i % 3], d - [0, .15, 0])
    p.at('tip', 0, .33, 0)


# ------------------------------------------------------------------ small things
@prop
def bone(p):
    c = '#d8b080'
    p.box((0, .03, 0), (.018, .13, .035), c, 'food', .6)
    for y in (-.04, .1):
        for z in (-.018, .018): p.ball((0, y, z), (.012, .022, .022), c, 'food', 10)
    p.at('tip', 0, .12, 0)


@prop
def medallion(p):
    p.turn(FACE_OUT, (-.02, .06, .02), 1.4)
    p.zc(-.004, .004, .035, GOLD, 'metal', seg=24, bev=.002); p.ring((0, 0, .005), .026, .003, '#a87a28', 'metal', rx(90)); p.ring((0, 0, -.005), .026, .003, '#a87a28', 'metal', rx(90))
    st = [((.018 if i % 2 == 0 else .008) * math.sin(i * math.pi / 5), (.018 if i % 2 == 0 else .008) * math.cos(i * math.pi / 5)) for i in range(10)]
    p.slab(st, .004, '#f0d070', 'chrome', (0, 0, .006)); p.slab(st, .004, '#f0d070', 'chrome', (0, 0, -.006))
    p.tube([(-.01, .03, 0), (-.05, .1, -.01), (0, .16, -.02), (.05, .1, -.01), (.01, .03, 0)], .002, GOLD, 'metal', 4, n=16)
    p.at('tip', 0, 0, 0); p.at('mid', 0, 0, 0)


@prop
def ring(p):
    # worn on a finger: around the knuckle line, stone on the back of the hand
    p.ring((-.022, .005, .03), .014, .005, GOLD, 'metal', rx(90), 16)
    p.box((-.037, .005, .03), (.012, .026, .026), GOLD, 'metal'); p.ball((-.045, .005, .03), (.01, .013, .013), '#ffd060', 'glow', 10)
    p.at('tip', -.055, .005, .03); p.at('muzzle', -.055, .005, .03); p.at('mid', -.055, .005, .03); p.meta['gem'] = 1


@prop
def cookie(p):
    p.turn(None, (0, .04, .03), 1.4)
    G = []
    for u in np.linspace(-1, 1, 13):
        a = np.linspace(0, 2 * math.pi, 11); w = .03 * math.sqrt(max(1 - u * u * .9, 0))
        G.append(np.stack([np.cos(a) * w * .45, u * .045 * np.ones(11) * (1 - .3 * (np.sin(a) > 0)), np.sin(a) * w - (u * u) * .03 + .01], 1))
    p.add(geo.outward(geo.grid(np.array(G))), '#d8a050', 'food', 80, two=True)
    p.box((0, .0, .035), (.002, .012, .04), WHITE, 'paper'); p.at('tip', 0, 0, .05)


def combshape(p, L, H, n, col=DARK):
    p.box((0, 0, 0), (L, H * .3, H * .12), col, 'gloss', .4)
    for i in range(n):
        x = (i + .5) / n * L - L / 2; p.box((x, -H * .5, 0), (L / n * .5, H * .75, H * .09), col, 'gloss', .3)


@prop
def minicomb(p):
    # comb length along y, teeth toward +z
    p.turn(np.array([[0, 0, 1], [1, 0, 0], [0, -1, 0.]]), (0, .06, -.01)); combshape(p, .18, .05, 16); p.at('tip', 0, -.04, 0)


@prop
def comb(p):
    # a great afro pick on a pole
    p.yc(-.7, .5, .018, DARK, 'gloss'); p.ball((0, .55, 0), (.05, .07, .04), DARK, 'gloss')
    p.turn(ry(90) @ rz(180), (0, .68, 0)); combshape(p, .5, .5, 7); p.at('tip', 0, -.45, 0)
    p.turn(); p.at('grip2', 0, -.4, 0)


@prop
def glove(p):
    # a guard's gauntlet, borrowed for the palm reader
    c = '#1c1c20'
    p.yc(-.08, .02, .045, c, 'satin', r2=.038); p.ball((0, .07, 0), (.022, .06, .048), c, 'satin')
    for i, L in enumerate((.07, .085, .08, .065)): p.tube([(0, .11, -.033 + i * .022), (.005, .11 + L * .6, -.036 + i * .024), (.015, .11 + L, -.038 + i * .025)], [.011, .01, .008], c, n=5)
    p.tube([(0, .05, .04), (.01, .09, .07), (.02, .12, .075)], [.014, .012, .009], c, n=5); p.at('tip', 0, .2, 0)


@prop
def tissue(p):
    p.add(geo.ball((0, .03, .02), (.04, .05, .04), 12, 8, mod=lambda G, D: G * (1 + .3 * np.sin(D[..., 0] * 7 + D[..., 1] * 5) * np.cos(D[..., 2] * 6))[..., None]), '#fafafa', 'cloth', 60)
    p.at('tip', 0, .08, .02)


def figure(p, body, legs, skin, hair, dress=False, hat=None):
    p.turn(FACE_OUT, (-.01, 0, .01), 1.25)
    if dress: p.lathe([(.05, -.1), (.02, .0), (0, .0)], body, 'gloss')
    else:
        for s in (1, -1): p.yc(-.1, -.01, .012, legs, 'gloss', x=s * .013, seg=8)
    p.yc(-.015, .06, .02, body, 'gloss', r2=.026, seg=10)
    for s in (1, -1): p.cyl((s * .03, .055, 0), (s * .04, -.005, .01), .009, body, 'gloss', seg=8); p.ball((s * .04, -.01, .01), .01, skin, 'gloss', 6)
    p.ball((0, .09, 0), .026, skin, 'gloss', 12)
    for s in (1, -1): p.ball((s * .009, .093, .023), .004, '#101010', 'gloss', 6)
    if hat: p.ball((0, .1, -.004), (.04, .04, .04), hat, 'gloss', 12); p.lathe([(.05, .07), (.04, .1)], hat, 'gloss', two=True)
    else:
        p.ball((0, .1, -.008), (.03, .026, .028), hair, 'satin', 10)
        if dress: p.ball((0, .07, -.015), (.032, .04, .018), hair, 'satin', 10)
    p.at('tip', 0, .13, 0)


@prop
def doll(p): figure(p, '#f4f0e8', '#f4f0e8', '#e8b898', '#4a2c1c', dress=True)
@prop
def doll2(p): figure(p, '#6a4630', '#b5a585', '#d8a080', '#6e5034')


@prop
def mirror(p):
    p.yc(-.07, .08, .013, GOLD, 'metal', r2=.01)
    p.turn(FACE_OUT, (0, .18, 0), 1.3)
    p.add(geo.xf(geo.cyl((0, 0, -.008), (0, 0, .006), .07, seg=24, bev=.004), s=(.85, 1.15, 1)), GOLD, 'metal')
    for z in (.007, -.009): p.add(geo.xf(geo.cyl((0, 0, z - .001), (0, 0, z + .001), .06, seg=24), s=(.85, 1.15, 1)), '#dfe8f0', 'chrome')
    p.at('tip', 0, 0, .01); p.at('mid', 0, 0, .01)


# ------------------------------------------------------------------ odds and ends
@prop
def cane(p):
    # held by the crook, shaft running out along +z
    p.zc(0, .88, .017, '#3a2a20', 'gloss', r2=.014); p.zc(.84, .9, .017, CHROME, 'chrome')
    p.tube([(0, 0, .02), (0, 0, -.03), (0, .03, -.055), (0, .07, -.05), (0, .09, -.02)], .018, '#e8e0d0', 'gloss', n=10); p.at('tip', 0, 0, .9)


@prop
def spoon(p):
    p.yc(-.04, .1, .005, CHROME, 'chrome', seg=6); p.ball((0, .125, 0), (.006, .028, .018), CHROME, 'chrome', 10); p.at('tip', 0, .14, 0)


@prop
def mallet(p):
    p.yc(-.08, .28, .009, '#b08850', 'wood', seg=8); p.ball((0, .31, 0), .04, '#f0ece0', 'cloth'); p.at('tip', 0, .31, 0)


@prop
def hat(p):
    # held by the brim, crown toward the back of the hand
    p.turn(rz(90), (0, 0, .13))
    p.lathe([(.075, 0), (.16, .0), (.165, .008), (.08, .012)], '#c8a060', 'cloth', two=True, seg=24)
    p.lathe([(.085, .005), (.085, .09), (0, .09)], '#d8b070', 'cloth', seg=24); p.yc(.012, .04, .087, '#b02030', 'cloth', seg=24); p.at('tip', 0, .09, 0)


def traybase(p):
    # rests on the upturned palm, so up is +x
    p.turn(rz(-90), (.012, 0, .03))


@prop
def tray(p):
    traybase(p); p.lathe([(0, 0), (.19, 0), (.21, .02), (.205, .022), (.185, .005), (0, .005)], CHROME, 'chrome', seg=28)
    p.lathe([(0, .006), (.1, .006), (.12, .015), (0, .012)], WHITE, 'gloss', (.03, 0, .03))
    p.ball((.03, .03, .03), (.05, .02, .05), '#c88a40', 'food'); p.yc(.006, .1, .025, '#a8c8e0', 'gloss', x=-.1, z=-.06, r2=.03)
    p.at('tip', 0, .05, 0)


@prop
def pizza(p):
    traybase(p)
    c = Canvas(256, 256, '#e8b040')
    for i in range(30): x, y = rng.integers(20, 236, 2); c.oval(x - 14, y - 10, x + 14, y + 10, '#f0d070')
    for i in range(12): x, y = rng.integers(40, 216, 2); c.oval(x - 16, y - 16, x + 16, y + 16, '#a82018')
    for i in range(4): a = i * math.pi / 4; c.line([(128 - 128 * math.cos(a), 128 - 128 * math.sin(a)), (128 + 128 * math.cos(a), 128 + 128 * math.sin(a))], '#a86a20', 3)
    p.yc(0, .015, .18, '#c88838', 'food', seg=24); p.ring((0, .018, 0), .172, .016, '#c88838', 'food', seg=28)
    a = np.linspace(0, 2 * math.pi, 25); G = np.array([np.stack([np.cos(a) * r, np.full(25, .018), np.sin(a) * r], 1) for r in (0, .165)])
    uv = np.stack([G[..., 0] / .34 + .5, G[..., 2] / .34 + .5], -1)
    p.add(geo.outward(geo.grid(G, uv=uv), (0, -1, 0)), '#ffffff', 'food', uv=tile(c)); p.at('tip', 0, .03, 0)


@prop
def ladle(p):
    p.yc(-.08, .26, .007, CHROME, 'chrome', seg=8)
    p.add(geo.lathe([(0, -.045), (.03, -.035), (.045, 0)], 16, (0, .3, .03), rx(90)), CHROME, 'chrome', two=True); p.at('tip', 0, .3, .03)


@prop
def wrench(p):
    p.box((0, .06, 0), (.012, .24, .03), STEEL, 'metal', .4)
    p.ring((0, .21, 0), .03, .012, STEEL, 'metal', rz(90), 16, a0=.7, a1=5.6); p.ring((0, -.08, 0), .022, .009, STEEL, 'metal', rz(90), 12)
    p.at('tip', 0, .24, 0)


@prop
def boom(p):
    # the microphone hangs toward -z
    p.yc(-.8, 1.8, .014, '#3a3c40', 'metal', r2=.01, seg=8); p.yc(-.1, .1, .018, DARK, 'matte', seg=8); p.yc(-.55, -.35, .018, DARK, 'matte', seg=8)
    p.tube([(0, 1.8, 0), (0, 1.86, -.04)], .008, DARK, 'metal')
    p.add(geo.tube([(0, 1.9, .02), (0, 1.86, -.06), (0, 1.76, -.2), (0, 1.72, -.25)], [.03, .05, .05, .03], 10, n=8), '#8a8680', 'cloth', 80)
    p.at('tip', 0, 1.74, -.22); p.at('grip2', 0, -.45, 0)


# ------------------------------------------------------------------ output
def main():
    pk = Pack(); meta = {}; allp = {k: [] for k in 'pncum'}; I = []; nv = ni = 0
    for name, f in PROPS.items():
        p = P(); f(p); name = name.rstrip('_')
        Q, N, C, U, M = (np.concatenate([q[i] for q in p.parts]) for i in range(5))
        rec = np.concatenate([np.round(Q * 8000), np.round(N * 127), np.round(np.clip(C, 0, 1) * 255), np.round(U * 65535), np.round(M * 255)], 1).astype(np.int32)
        u, inv = np.unique(rec, axis=0, return_inverse=True); inv = inv.ravel()
        assert len(u) < 65536
        if 'tip' not in p.sock: p.sock['tip'] = [0, .1, 0]
        lo, hi = Q.min(0), Q.max(0)
        meta[name] = {'v': [nv, len(u)], 'i': [ni, len(inv)], 's': p.sock, 'lo': lo.round(3).tolist(), 'hi': hi.round(3).tolist(), **p.meta}
        for k, sl in zip('pncum', (slice(0, 3), slice(3, 6), slice(6, 9), slice(9, 11), slice(11, 14))): allp[k].append(u[:, sl])
        I.append(inv); nv += len(u); ni += len(inv)
    cat = lambda k, t: np.concatenate(allp[k]).astype(t)
    out = {'props': meta, 'p': pk.add(cat('p', '<i2')), 'n': pk.add(cat('n', 'i1')), 'c': pk.add(cat('c', 'u1')), 'u': pk.add(cat('u', '<u2')), 'm': pk.add(cat('m', 'u1')), 'i': pk.add(np.concatenate(I).astype('<u2'))}
    d = f'{GAME}/assets/cast'; pk.save(f'{d}/props.bin', out)
    A = Image.new('RGB', (ATLAS, ATLAS), (255, 255, 255)); n = ATLAS // TILE
    for i, t in enumerate(tiles): A.paste(t, ((i + 1) % n * TILE, (i + 1) // n * TILE))
    A.save(f'{d}/props.webp', quality=85)
    print(len(meta), 'props', nv, 'verts', ni // 3, 'tris', os.path.getsize(f'{d}/props.bin') // 1024, 'K')


main()
