"""Props made by the leith owner. Build: blender -b --python build_props.py -- leith
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _north import *
import vehicles as VH

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): HELD.add(fn.__name__); return prop(fn)


# ---- vehicles
_car = VH.car
_extra = {}


def _dressed(**k):
    key = k.pop('dress', None); body, wp = _car(**k)
    if key: _extra[key](body, k)
    return body, wp


VH.car = _dressed


def _taxi(m, k):
    H, L = k['H'], k['L']
    m.m('glow', '#a06a10'); rc(m, 0, H - .02, .35, .36, .13, .1, .02)
    m.m('matte', '#111111'); letters(m, 'TAXI', 0, H + .01, .07, .405)
    m.m('chrome', '#c8c8c8'); rc(m, 0, .5, L / 2 - .02, .5, .38, .08, .03)
    m.m('matte', '#111111')
    for i in range(7): m.cbox(-.18 + i * .06, .55, L / 2 + .02, .025, .28, .01, bev=-1)
    for sx in (-.62, .62): m.m('headlamp', '#fff0d0'); m.ball(sx, .82, L / 2 - .12, .1, 10, sz=.6)


_extra['taxi'] = _taxi
CARS.update(
    n_cab=dict(L=4.6, W=1.76, H=1.76, belt=1.02, clear=.22, hood=1.25, boot=.55, rake=.4, rear=.35, paint='#0e0e10', wr=.33, boxy=.8, chrome=True, dress='taxi'),
    n_hatch=dict(L=4.0, W=1.68, H=1.38, belt=.9, hood=1.1, boot=.35, rake=.6, rear=.45, paint='#b8b4a8', wr=.29, boxy=.8),
    n_hatch2=dict(L=3.8, W=1.62, H=1.36, belt=.88, hood=1.0, boot=.3, rake=.6, rear=.4, paint='#8a1c18', wr=.28, boxy=.7),
    n_saloon=dict(L=4.5, W=1.74, H=1.4, belt=.9, hood=1.25, boot=.95, rake=.65, rear=.6, paint='#2a3e5a', wr=.3, boxy=.7),
    n_estate=dict(L=4.6, W=1.74, H=1.45, belt=.92, hood=1.2, boot=.2, rake=.6, rear=.2, paint='#6a5a3a', wr=.3, boxy=.85),
)


@prop
def n_bus(m): bus(m)


# ---- Renton's supplies
def _souptin(m, x, y, z, c, c2, band):
    m.m('gloss', c); m.cyl(x, y + .006, z, .037, .1, 16, caps=False)
    m.m('gloss', c2); m.cyl(x, y + .006, z, .0374, .045, 16, caps=False)
    m.m('gold', band); m.cyl(x, y + .048, z, .0378, .006, 16, caps=False)
    disc(m, x, y + .05, z + .0385, .012, 10)
    m.m('metal', '#c0c0b8'); m.lathe([(.0385, .102), (.0385, .112), (.034, .112), (.033, .108), (0, .108)], 16, x, y, z, smooth=False); m.lathe([(0, 0), (.0385, 0), (.0385, .008)], 16, x, y, z, smooth=False)


def _stack(m, rows, c, c2, band):
    for j, n in enumerate(rows):
        for i in range(n): _souptin(m, (i - (n - 1) / 2) * .082, j * .112, (i % 2) * .01, c, c2, band)


@prop
def n_soup(m): _stack(m, (4, 3, 2, 1), '#c02018', '#f0ece0', '#c8a040')


@prop
def n_mush(m): _stack(m, (4, 3, 1), '#2a4a8a', '#e0d0a8', '#c8a040')


@prop
def n_tub(m):
    m.m('plastic', '#f0e8d0'); rc(m, 0, 0, 0, .2, .1, .13, .02, 2)
    m.m('plastic', '#2a5aa8'); rc(m, 0, .095, 0, .212, .022, .142, .008)
    m.m('matte', '#c8a040'); flat(m, -.07, .025, .07, .07, .0665); m.m('matte', '#6a3a1a'); letters(m, 'VANILLA', 0, .04, .016, .068)


@prop
def n_bottles(m):
    fizzy(m, -.12, 0, 0, '#a8c8d8', .32, .048, '#2a6ac0', '#2a6ac0')
    fizzy(m, .0, 0, -.03, '#e88a10', .3, .045, '#f0d020', '#f0f0f0')
    m.m('gloss', '#1e8a6a'); rc(m, .12, 0, .02, .08, .17, .05, .015, 2); m.cyl(.12, .17, .02, .02, .03, 10)
    m.m('plastic', '#f0f0f0'); m.cyl(.12, .2, .02, .024, .035, 10); m.m('matte', '#e8f0e8'); flat(m, .09, .04, .15, .12, .0465)


@prop
def n_mags(m):
    for i in range(7): mag(m, m.rng.uniform(-.01, .01), i * .008, m.rng.uniform(-.01, .01), m.rng.uniform(-.15, .15))


@prop
def n_tape(m):
    """A portable cassette player with one tape beside it."""
    m.m('plastic', '#3a3c40'); rc(m, 0, 0, 0, .3, .17, .09, .012)
    m.m('matte', '#151515'); disc(m, -.07, .08, .0465, .06, 18)
    m.m('metal', '#777777')
    for i in range(6): m.box(-.12, .04 + i * .016, .046, -.02, .044 + i * .016, .048, bev=-1)
    m.m('gloss', '#20242a'); flat(m, .02, .05, .13, .13, .0465); m.m('matte', '#e8e0c8'); flat(m, .04, .08, .11, .11, .048)
    for i in range(5): m.m('plastic', '#c03020' if i == 0 else '#b8b8b8'); m.cbox(-.08 + i * .04, .17, .01, .034, .012, .03, bev=-1)
    m.m('plastic', '#222222'); m.tube([(-.12, .17, -.02), (-.11, .21, -.02), (.11, .21, -.02), (.12, .17, -.02)], .008, 5)
    with m.at(.24, 0, .03, ry=.4):
        m.m('plastic', '#2a6aa8'); m.cbox(0, 0, 0, .11, .017, .07, bev=-1); m.m('matte', '#e8f0f8'); ground(m, -.04, -.02, .04, .02, .0175)


@prop
def n_mattress(m): mattress(m, 1.0, 1.95, .16, '#c8bca0', '#3a5a7a', '#d8d0c0', 5)


@prop
def n_bucket1(m): bucket(m, '#d8d4c8', '#6a8a9a')


@prop
def n_bucket2(m): bucket(m, '#d8b020')


@prop
def n_bucket3(m): bucket(m, '#2a5aa8')


@prop
def n_tv(m):
    """A cream portable on a stool."""
    m.m('wood', '#c8a060'); rc(m, 0, .42, 0, .42, .03, .34, .01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.rod((sx * .19, 0, sz * .15), (sx * .15, .42, sz * .12), .016, 6)
    with m.at(0, .45, 0): tv(m, .4, None, ('plastic', '#d8ccb0'), True)


@prop
def n_plank(m):
    """One board nailed across a door, centred on the origin in the XY plane."""
    m.m('planks', '#7a6448'); m.box(-.72, -.08, 0, .72, .08, .03)
    m.m('metal', '#555555')
    for x in (-.62, .62):
        for y in (-.04, .04): m.ball(x, y, .032, .008, 6, sz=.5)


@prop
def n_carrier(m): carrier(m, 0, 0, 0, '#e8e8e4')


@prop
def n_empties(m):
    r = m.rng
    for i in range(9):
        x, z = r.uniform(-.5, .5), r.uniform(-.3, .3)
        with m.at(x, .037, z, ry=r.uniform(0, 6), rz=PI / 2): tin(m, 0, 0, 0, '#c02018' if i % 2 else '#2a4a8a')
    for i in range(3): mag(m, r.uniform(-.5, .5), i * .007, r.uniform(-.3, .3), r.uniform(0, 6))


# ---- Mikey's cures and the toilet
@held
def n_twist(m):
    """A small paper twist, like a wrapped sweet."""
    m.m('wax', '#f0e8d8'); m.ball(0, 0, 0, .016, 10, sx=1.3)
    for s in (-1, 1): m.rod((s * .018, 0, 0), (s * .045, 0, 0), .004, 8, .014)


@held
def n_chain(m):
    """A snapped cistern chain hanging from the origin."""
    m.m('chrome', '#9a9488')
    for i in range(22):
        with m.at(0, -i * .025, 0, ry=(i % 2) * PI / 2, sc=(1, 1.5, 1)): hoop(m, 0, 0, 0, .009, .0025, 8, 4, 'z')
    m.m('ceramic', '#d8ccb0'); m.lathe([(0, -.66), (.012, -.65), (.018, -.6), (.008, -.56), (0, -.555)], 10)


# ---- the park
@prop
def n_case(m):
    """A battered hard case."""
    m.m('leather', '#4a3424'); rc(m, 0, 0, 0, .95, .1, .28, .02, 2)
    m.m('leather', '#2a1c14'); m.cbox(0, .045, 0, .956, .012, .286, bev=-1)
    m.m('gold', '#a08850')
    for x in (-.3, .3): m.cbox(x, .03, .145, .05, .04, .012, bev=-1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * .46, .0, sz * .125, .04, .102, .04, bev=-1)
    m.m('leather', '#2a1c14'); m.tube([(-.07, .05, .14), (-.06, .05, .18), (.06, .05, .18), (.07, .05, .14)], .012, 6)


@prop
def n_rifle(m):
    """An air rifle lying along +Z, scope on top."""
    m.m('wood', '#6a3a1c'); m.extrude_x([(-.55, -.1), (-.55, .02), (-.3, .03), (-.22, 0), (-.15, .03), (.2, .03), (.2, -.02), (-.15, -.03), (-.25, -.06)], -.02, .02)
    m.m('metal', '#222428'); m.rod((0, .04, -.15), (0, .04, .55), .011, 8); m.cbox(0, .02, -.05, .035, .04, .24)
    m.m('metal', '#18181a'); m.rod((0, .1, -.15), (0, .1, .12), .017, 10); m.rod((0, .1, .1), (0, .1, .17), .017, 10, .026); m.rod((0, .1, -.2), (0, .1, -.14), .022, 10, .017)
    for z in (-.08, .04): m.cbox(0, .06, z, .02, .03, .02, bev=-1)


@prop
def n_pigeon(m):
    m.m('matte', '#7a8088'); m.ball(0, .13, 0, .08, 10, sz=1.5, sy=.9); m.ball(0, .22, .1, .04, 8)
    m.m('gloss', '#3a6a5a'); m.ball(0, .18, .08, .045, 8)
    m.m('matte', '#4a4e54'); m.rod((0, .13, -.08), (0, .09, -.22), .04, 6, .02)
    m.m('matte', '#c8a060'); m.rod((0, .22, .13), (0, .21, .17), .01, 5, .002)
    m.m('matte', '#b85a50')
    for s in (-1, 1): m.rod((s * .03, 0, 0), (s * .03, .08, 0), .006, 4)


@prop
def n_rug(m):
    """A tartan picnic rug with a basket."""
    n = 12; w, d = 1.8, 1.4
    for i in range(n):
        for j in range(n):
            a, b = i % 4 < 2, j % 4 < 2
            m.m('cloth', '#8a1a1a' if a and b else '#1e3a2a' if not a and not b else '#4a2a24')
            ground(m, -w / 2 + i * w / n, -d / 2 + j * d / n, -w / 2 + (i + 1) * w / n, -d / 2 + (j + 1) * d / n, .02)
    m.m('wood', '#b08850'); rc(m, .6, .02, -.4, .4, .22, .28, .02); m.tube([(.6 + .15 * math.cos(a), .24 + .15 * math.sin(a), -.4) for a in np.linspace(0, PI, 9)], .01, 5)


# ---- the cafe and the interview
def _shake(m, c, top):
    m.m('ceramic', '#e8e8e0'); m.lathe([(0, 0), (.04, 0), (.04, .008), (.012, .02), (.012, .04), (.03, .06)], 14)
    m.m('wax', c); m.lathe([(.03, .06), (.045, .14), (.048, .2), (0, .2)], 16)
    m.m('wax', '#f8f4ec'); m.lathe([(.046, .2), (.04, .225), (.02, .24), (0, .255)], 12)
    m.m('gloss', top); m.ball(0, .258, 0, .012, 8)
    m.m('plastic', '#e03040'); m.rod((.015, .15, 0), (.05, .3, .01), .004, 6)


@prop
def n_shake(m): _shake(m, '#f0a0b8', '#c01020')


@prop
def n_shake2(m): _shake(m, '#8a5a3a', '#c01020')


@prop
def n_folder(m):
    m.m('matte', '#c8a868'); m.cbox(0, 0, 0, .25, .012, .33, bev=-1); paper(m, .01, .012, 0, .21, .3, .05, lines=12)
    m.m('plastic', '#1a2a6a'); m.rod((.08, .02, -.05), (.1, .02, .09), .005, 6)


@held
def n_receiver(m):
    """A black payphone handset lying along Z, cups down."""
    m.m('plastic', '#151515'); m.tube(spline([(0, .02, -.09), (0, .045, -.05), (0, .05, 0), (0, .045, .05), (0, .02, .09)], 3), .014, 8)
    for s in (1, -1): m.lathe([(0, 0), (.03, 0), (.03, .02), (.015, .04), (0, .04)], 12, 0, 0, s * .085)


@held
def n_guncase(m):
    """The same case stood on its edge, handle up, for carrying."""
    with m.at(0, .14, -.05, rx=-PI / 2): n_case(m)


@prop
def n_opencase(m):
    m.m('leather', '#4a3424'); rc(m, 0, 0, 0, .95, .06, .28, .015)
    m.m('velvet', '#6a1418'); ground(m, -.45, -.12, .45, .12, .062)
    with m.at(0, .06, -.14, rx=-1.9):
        m.m('leather', '#4a3424'); rc(m, 0, 0, .14, .95, .04, .28, .015); m.m('velvet', '#6a1418'); m.quad((-.45, -.002, .02), (.45, -.002, .02), (.45, -.002, .26), (-.45, -.002, .26))


@held
def n_bowler(m):
    m.m('cloth', '#161618'); m.lathe([(0, .15), (.06, .14), (.095, .1), (.105, .02), (.15, .012), (.155, .025)], 18)
    m.lathe([(.155, .025), (.15, .005), (.1, .01), (0, .01)], 18)
    m.m('gloss', '#0a0a0a'); m.cyl(0, .02, 0, .106, .025, 18, caps=False)


@held
def n_broadsheet(m):
    """An open salmon-pink broadsheet, held upright and facing +Z."""
    for s in (-1, 1):
        with m.at(ry=s * .25):
            x0, x1 = (0, .36) if s > 0 else (-.36, 0)
            m.m('matte', '#e8c0a8'); m.box(x0, -.25, -.003, x1, .25, .003, bev=-1)
            m.m('matte', '#2a2420')
            for z in (.004, -.004):
                with m.at(ry=0 if z > 0 else PI):
                    a, b = (x0, x1) if z > 0 else (-x1, -x0)
                    flat(m, a + .03, .17, b - .03, .22, .004)
                    for c in range(4):
                        for r in range(14): flat(m, a + .03 + c * .078, .14 - r * .025, a + .095 + c * .078, .15 - r * .025, .004)


@prop
def n_shades(m):
    m.m('gloss', '#0c0c0e')
    for s in (-1, 1):
        rc(m, s * .033, -.02, 0, .052, .04, .006, .008); m.rod((s * .06, .012, 0), (s * .075, .012, -.1), .003, 4)
    m.rod((-.01, .01, 0), (.01, .01, 0), .004, 4)
