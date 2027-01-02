"""Props made by the play owner. Build: blender -b --python build_props.py -- play
Origin on the floor, front faces +Z. Prefix nothing; keep names unique across packs."""
from kit import *
from props import legs, PI

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
import math


def rc(m, x, y, z, w, h, d, r=.01): m.rbox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r)


@prop
def g_ball(m):
    """Centred on the origin."""
    m.m('leather', '#ece8e0'); m.ball(0, 0, 0, .11, 20)
    m.m('leather', '#161616'); g = (1 + 5 ** .5) / 2
    for a in (-1, 1):
        for b in (-g, g):
            for d in ((0, a, b), (a, b, 0), (b, 0, a)):
                n = nrm(V(*d))
                with m.at(*(n * .104), R=basis(n)): m.cyl(0, 0, 0, .036, .009, 5, .02)


@prop
def g_flatball(m):
    m.m('leather', '#b8a888'); m.ball(0, .08, 0, .12, 14, sy=.7)
    m.m('leather', '#4a3a2a')
    for i in range(5): a = i * 1.256; m.ball(.1 * math.cos(a), .09, .1 * math.sin(a), .03, 6)


def pball(c):
    def f(m): m.m('gloss', c); m.ball(0, 0, 0, .0254, 16)
    return f
for n, c in (('red', '#b01818'), ('yellow', '#e0b010'), ('black', '#0c0c0c'), ('white', '#f0ece0')): P['g_pool_' + n] = pball(c)


@prop
def g_pooltable(m):
    """Cloth 1.0 x 2.0 m, top at 0.8, long axis Z."""
    W, L, H = .5, 1.0, .8
    m.m('velvet', '#1f6a3a'); m.box(-W - .06, H - .05, -L - .06, W + .06, H, L + .06)
    m.m('wood', '#5a2e1a'); rc(m, 0, H - .24, 0, W * 2 + .2, .2, L * 2 + .2, .02)
    for sx in (-1, 1):
        rc(m, sx * (W + .1), H - .06, 0, .12, .1, L * 2 + .32, .015)
        for z0, z1 in ((-L + .07, -.07), (.07, L - .07)):
            with m.use('velvet', '#1a5a32'): m.box(sx * W - (.0 if sx > 0 else .045), H, z0, sx * W + (.045 if sx > 0 else 0), H + .035, z1)
    for sz in (-1, 1):
        rc(m, 0, H - .06, sz * (L + .1), W * 2 + .32, .1, .12, .015)
        with m.use('velvet', '#1a5a32'): m.box(-W + .07, H, min(sz * L, sz * (L + .045)), W - .07, H + .035, max(sz * L, sz * (L + .045)))
        for sx in (-1, 1): rc(m, sx * .45, 0, sz * .9, .14, H - .22, .14, .02)
    m.m('matte', '#080808')
    for x, z in ((-W, -L), (W, -L), (-W, L), (W, L), (-W - .02, 0), (W + .02, 0)): m.cyl(x, H - .001, z, .058, .004, 14)
    m.m('chrome', '#b0b0b0')
    for sx in (-1, 1):
        for sz in (-1, 1): rc(m, sx * (W + .1), H - .05, sz * (L + .1), .14, .1, .14, .03)
    m.m('matte', '#d8d8c8'); m.box(-W, H, .5, W, H + .001, .506)


@prop
def g_cue(m):
    """Along +Z, tip at origin."""
    m.m('oak', '#d8b888'); m.rod((0, 0, -.01), (0, 0, -.8), .005, 8, .009)
    m.m('wood', '#3a1e12'); m.rod((0, 0, -.8), (0, 0, -1.45), .009, 8, .015)
    m.m('matte', '#3050a0'); m.rod((0, 0, 0), (0, 0, -.01), .005, 8)


@prop
def g_aboard(m):
    for s in (-1, 1):
        with m.at(0, 0, s * .25, ry=0 if s > 0 else PI, rx=-.25):
            m.m('oak', '#a07850'); m.box(-.3, 0, -.015, .3, 1.0, .015)
            m.m('matte', '#1c2420'); m.box(-.25, .15, .015, .25, .93, .02)
            m.m('matte', '#e8e4d8')
            for i in range(6): m.box(-.18, .8 - i * .11, .02, .18 - (i % 3) * .08, .83 - i * .11, .022)


@prop
def g_crates(m):
    for i, (x, y, z) in enumerate(((-.3, 0, 0), (.3, 0, .05), (0, .3, 0), (.9, 0, -.05), (-.9, 0, .03))):
        with m.at(x, y, z, ry=(i % 3 - 1) * .08):
            m.m('gloss', ('#a82a20', '#2a5a9a', '#c89a20')[i % 3]); rc(m, 0, 0, 0, .55, .3, .4, .01)
            m.m('matte', '#201810'); m.box(-.2, .18, .2, .2, .24, .203); m.box(-.24, .3, -.16, .24, .302, .16)


@prop
def g_barrier(m):
    m.m('metal', '#9a9ea2')
    for y in (.25, 1.0): m.rod((-1.1, y, 0), (1.1, y, 0), .02)
    for x in (-1.1, 1.1): m.rod((x, 0, 0), (x, 1.0, 0), .02); m.rod((x, .02, -.3), (x, .02, .3), .02)
    for i in range(1, 14): x = -1.1 + i * 2.2 / 14; m.rod((x, .25, 0), (x, 1.0, 0), .008, 5)
    for i in range(6): m.m('gloss', '#c02020' if i % 2 else '#eeeeee'); m.box(-1.05 + i * .35, .7, .02, -.7 + i * .35, .9, .03); m.box(-1.05 + i * .35, .7, -.03, -.7 + i * .35, .9, -.02)


@prop
def g_trolley(m):
    m.m('chrome', '#b8bcc0')
    for sx in (-1, 1):
        for sz in (-1, 1): m.rod((sx * .22, .1, sz * .35), (sx * .25, .95, sz * .4), .012, 6)
        m.rod((sx * .25, .95, -.4), (sx * .25, .95, .4), .012, 6); m.rod((sx * .23, .45, -.37), (sx * .23, .45, .37), .01, 6)
    for i in range(9):
        z = -.4 + i * .1
        for sx in (-1, 1): m.rod((sx * .23, .45, z * .92), (sx * .25, .95, z), .005, 4)
        m.rod((-.23, .45, z * .92), (.23, .45, z * .92), .005, 4)
    for y in (.45, .6, .78, .95):
        for sz in (-1, 1): m.rod((-.24, y, sz * .39), (.24, y, sz * .39), .007, 4)
        for sx in (-1, 1): m.rod((sx * .24, y, -.39), (sx * .24, y, .39), .007, 4)
    m.m('gloss', '#c02828'); m.rod((-.26, 1.0, -.45), (.26, 1.0, -.45), .018)
    m.m('rubber', '#151515')
    for sx in (-1, 1):
        for sz in (-1, 1): m.ball(sx * .22, .06, sz * .35, .06, 8, sx=.5)


@prop
def g_bins(m):
    for i, x in enumerate((-.45, .4)):
        with m.at(x, 0, i * .1, ry=i * .5):
            m.m('metal', '#8a8c8c'); m.lathe([(0, 0), (.24, 0), (.28, .7), (.3, .72), (.3, .75), (.1, .82), (0, .83)], 16)
            for y in (.2, .4, .55): m.cyl(0, y, 0, .265 + y * .04, .02, 16, caps=False)
    m.m('gloss', '#141414'); m.ball(1.0, .25, .1, .3, 10, sy=.85); m.ball(-1.0, .22, -.1, .27, 10, sy=.85)


@prop
def g_bench(m):
    m.m('oak', '#8a6038')
    for i in range(4): m.box(-.9, .42, -.2 + i * .1, .9, .46, -.12 + i * .1)
    for i in range(3): m.box(-.9, .55 + i * .12, -.26, .9, .64 + i * .12, -.22)
    m.m('metal', '#1a1a1a')
    for x in (-.75, .75): m.box(x - .03, 0, -.25, x + .03, .9, -.2); m.box(x - .03, 0, .15, x + .03, .42, .2); m.box(x - .03, .38, -.25, x + .03, .42, .2)


@prop
def g_stall(m):
    m.m('planks', '#8a6a48'); m.box(-1, .75, -.4, 1, .8, .4)
    for sx in (-.95, .95):
        for sz in (-.35, .35): m.box(sx - .03, 0, sz - .03, sx + .03, 2.1, sz + .03)
    for i in range(8): m.m('cloth', '#b02a2a' if i % 2 else '#e8e0d0'); m.box(-1.1 + i * .275, 2.1, -.55, -.825 + i * .275, 2.14, .55); m.box(-1.1 + i * .275, 1.95, .53, -.825 + i * .275, 2.1, .55)
    for i in range(18): m.m('gloss', ('#c83a20', '#e0a020', '#5a8a2a')[i // 6]); m.ball(-.8 + (i // 6) * .65 + (i % 3) * .14, .87, -.15 + (i % 6 // 3) * .25, .07, 8)


def loot(kind):
    def f(m):
        if kind == 0: m.m('gloss', '#2a4a8a'); m.box(-.07, -.005, -.062, .07, .005, .062); m.m('gloss', '#e0c040'); m.box(-.05, .005, -.04, .05, .006, .04)
        if kind == 1: m.m('gloss', '#181818'); m.box(-.05, -.008, -.032, .05, .008, .032); m.m('matte', '#d84a30'); m.box(-.04, .008, -.02, .04, .009, .015)
        if kind == 2: m.m('gloss', '#c83a6a'); m.cyl(0, -.08, 0, .03, .16, 10); m.m('gloss', '#eeeeee'); m.cyl(0, .08, 0, .02, .03, 8)
        if kind == 3: m.m('cloth', '#7a1a2a'); m.box(-.04, -.005, -.25, .04, .005, .25)
        if kind == 4: m.m('matte', '#3a7a4a'); m.box(-.1, -.015, -.14, .1, .015, .14); m.m('matte', '#e8e0c8'); m.box(-.095, -.012, -.135, .102, .012, .135)
    return f
for i in range(5): P[f'g_loot{i}'] = loot(i)


@prop
def g_cash(m):
    m.m('matte', '#8a9a7a'); m.box(-.075, 0, -.04, .075, .03, .04); m.m('matte', '#c8b890'); m.box(-.015, -.001, -.041, .015, .031, .041)


@prop
def g_note(m):
    m.m('matte', '#7a9a8a'); m.box(-.075, -.002, -.04, .075, .002, .04); m.m('matte', '#b8c8a8'); m.box(-.03, -.003, -.025, .03, .003, .025)


@prop
def g_wallet(m): m.m('leather', '#4a2a18'); rc(m, 0, 0, 0, .11, .025, .09, .008)


@prop
def g_jewel(m):
    m.m('velvet', '#6a1020'); rc(m, 0, 0, 0, .2, .08, .14, .01); m.m('gold', '#d8b040'); m.box(-.101, .05, -.071, .101, .058, .071)


@prop
def g_stereo(m):
    m.m('metal', '#303236'); rc(m, 0, 0, 0, .18, .055, .15, .005); m.m('glow', '#40c080'); m.box(-.04, .02, .075, .04, .04, .077)
    m.m('chrome', '#aaaaaa')
    for x in (-.07, .07): m.ball(x, .028, .078, .012, 8)


@prop
def g_can(m):
    m.m('metal', '#c8a030'); m.lathe([(0, 0), (.028, 0), (.033, .01), (.033, .11), (.027, .122), (0, .12)], 14)
    m.m('gloss', '#a01c1c'); m.cyl(0, .04, 0, .0335, .04, 14, caps=False)


@prop
def g_bottle(m):
    m.m('gloss', '#3a5a20'); m.lathe([(0, 0), (.035, 0), (.036, .15), (.014, .21), (.013, .26), (0, .26)], 12)
    m.m('matte', '#e8dcc0'); m.cyl(0, .04, 0, .0365, .07, 12, caps=False)


@prop
def g_pint(m):
    m.m('gloss', '#b8701a'); m.lathe([(0, 0), (.03, 0), (.04, .1), (.043, .12), (.041, .135)], 14); m.m('matte', '#f2ecdc'); m.cyl(0, .135, 0, .041, .02, 14)


@prop
def g_stool(m):
    m.m('leather', '#6a1a1a'); m.lathe([(0, .68), (.17, .68), (.18, .72), (.16, .76), (0, .77)], 16)
    m.m('wood', '#4a2a18')
    for i in range(4): a = i * PI / 2 + .78; m.rod((.2 * math.cos(a), 0, .2 * math.sin(a)), (.12 * math.cos(a), .69, .12 * math.sin(a)), .02)
    m.tube([(.17 * math.cos(a), .25, .17 * math.sin(a)) for a in np.linspace(0, 2 * PI, 13)], .012, 6)


@prop
def g_chair(m):
    m.m('wood', '#6a4028'); rc(m, 0, .43, 0, .42, .04, .42)
    for sx in (-.18, .18):
        m.box(sx - .02, 0, .16, sx + .02, .43, .2); m.box(sx - .02, 0, -.2, sx + .02, .9, -.16)
    for y in (.62, .8): m.box(-.18, y, -.2, .18, y + .08, -.17)


@prop
def g_lamp(m):
    m.m('gloss', '#3a6a7a'); m.lathe([(0, 0), (.08, 0), (.1, .12), (.04, .25), (.01, .3)], 12)
    m.m('linen', '#e8d8b0'); m.lathe([(.17, .28), (.1, .5)], 14); m.lathe([(.1, .5), (.17, .28)], 14)


@prop
def g_vase(m): m.m('gloss', '#d8d0e0'); m.lathe([(0, 0), (.06, 0), (.1, .12), (.05, .26), (.07, .32), (.06, .32), (.04, .26)], 14)


@prop
def g_tv(m):
    m.m('wood', '#5a3a24'); rc(m, 0, 0, 0, .6, .48, .45, .03)
    m.m('gloss', '#1c2426'); rc(m, -.05, .06, .22, .42, .36, .03, .02)
    m.m('matte', '#222222'); m.box(.19, .06, .225, .27, .42, .23)
    m.m('chrome', '#aaaaaa'); m.rod((0, .48, 0), (.2, .8, -.05), .005, 4); m.rod((0, .48, 0), (-.2, .8, -.05), .005, 4)


@prop
def g_bag(m):
    m.m('cloth', '#1e2a4a'); rc(m, 0, 0, 0, .6, .3, .3, .1)
    m.m('cloth', '#c8c8c8'); m.box(-.3, .13, -.152, .3, .17, .152)
    m.m('leather', '#151515')
    for s in (-1, 1): m.tube([(-.12, .25, s * .14), (-.08, .42, s * .04), (.08, .42, s * .04), (.12, .25, s * .14)], .012, 6)


@prop
def g_pearl(m): m.m('glow', '#fff0d0'); m.ball(0, 0, 0, .12, 16)


@prop
def g_bubble(m): m.m('glow', '#3a6a80'); m.ball(0, 0, 0, .25, 12)


@prop
def g_target(m):
    """Tin on a post."""
    m.m('planks', '#6a5038'); m.box(-.04, 0, -.04, .04, 1.0, .04); m.box(-.15, 1.0, -.1, .15, 1.03, .1)


@prop
def g_phone(m):
    m.m('gloss', '#d8ccb0'); rc(m, 0, 0, 0, .2, .07, .22, .02); rc(m, -.06, .07, 0, .06, .05, .22, .02)
    m.m('matte', '#555555')
    for i in range(12): m.box(.0 + (i % 3) * .025, .07, -.04 + (i // 3) * .025, .018 + (i % 3) * .025, .078, -.022 + (i // 3) * .025)


@prop
def g_papers(m):
    for i in range(6):
        with m.at(0, i * .012, 0, ry=i * .13 - .3): m.m('matte', '#ece8dc' if i % 2 else '#d8c8a0'); m.box(-.105, 0, -.15, .105, .01, .15)


@prop
def g_shade(m):
    """A drifting knot of dread."""
    m.m('glow', '#ff3010'); m.ball(0, 0, 0, .16, 10)
    m.m('matte', '#0a0606')
    for i in range(9):
        a = i * 2.4; y = (i / 8 - .5) * 1.6; n = nrm(V(math.cos(a), y, math.sin(a))); m.rod(n * .12, n * .42, .06, 5, 0)


@prop
def g_hold(m):
    m.m('brick'); rc(m, 0, 0, 0, .24, .08, .1, .01)


@prop
def g_keg(m):
    m.m('metal', '#a8acb0'); m.lathe([(0, 0), (.19, 0), (.2, .05), (.2, .55), (.19, .6), (.15, .6), (.15, .56), (0, .56)], 16)
    for y in (.2, .4): m.cyl(0, y, 0, .212, .03, 16, caps=False)


HELD.update({'g_ball', 'g_cue', 'g_can', 'g_bottle', 'g_pint', 'g_note', 'g_pearl', 'g_shade', 'g_bubble'} | {f'g_loot{i}' for i in range(5)} | {'g_pool_' + n for n in ('red', 'yellow', 'black', 'white')})
