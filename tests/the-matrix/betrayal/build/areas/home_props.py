"""Furniture, fittings and clutter of the Oracle's apartment."""
import math
import numpy as np
import mats, craft, scans, arch
from mats import surf, decal
from craft import lod_item, lods, rrect, circle, spline, fillet
from props import P, item, pi, legs, TOYS
from geo import hexc

surf('home_paper', 'plaster', 1.06, k='m', bump=0.6, finish={'wear': 0.15, 'weather': 0.3})
surf('home_damask', 'plaster', 1.0, k='m', bump=0.5, finish={'wear': 0.1, 'weather': 0.3})
surf('home_tile', 'tile', 0.64, k='g', pom=0.003, uncut=True, shadow=0.4)
surf('home_paint', 'painted', 1.2, bump=0.5, finish={'wear': 0.25, 'weather': 0.2, 'imperfect': 0.5})
surf('home_enamel', 'tile', 0.8, k='g', bump=0.5, finish={'wear': 0.3, 'weather': 0.2})
surf('home_lam', 'plastic', 0.8, bump=0.5)
surf('home_lino', 'plastic', 1.8)
surf('home_wood', 'wood', 1.0, bump=0.6)
surf('home_velvet', 'fabric', 0.5, k='m', sheen=0.6)
surf('home_check', 'fabric', 0.4, k='m', double=True, finish={'sss': 0.3})
surf('home_rug', 'fabric', 0, k='m')
surf('home_relief', 'metal', 0, k='x', metal=True, pom=0.02, uncut=True, finish={'weather': 0.2, 'wear': 0.2})
surf('home_view', 'glass', 0, unlit=1.5, emitc='#fff6e8')
surf('home_sheet', 'plastic', 0, bump=0.3, finish={'wear': 0.1, 'weather': 0.15}, cap=768)
surf('home_glow', 'glass', 0, tex='home_sheet', var='glow', emit=0.22, cap=768)
mats.M('hwood', 'home_wood', 1.0, '#6a4a36', 's'); mats.M('hwood2', 'home_wood', 1.0, '#a07858', 's'); mats.M('hwood3', 'home_wood', 1.0, '#d0b090', 's')
mats.M('htrim', 'home_paint', 1.2, '#c4c0a8', 's'); mats.M('htrim2', 'home_paint', 1.2, '#8a7a60', 's')
mats.M('hwall', 'plaster', 2.5, '#b4b8a0'); mats.M('hceil', 'plaster', 2.5, '#cfcab8')
mats.M('hbrass', None, tint='#a88a50', k='x'); mats.M('halu', None, tint='#b4b6b4', k='x'); mats.M('hcopper', None, tint='#a8643c', k='x')
mats.M('hglass', None, tint='#6a4a20', k='g'); mats.M('hbottle', None, tint='#2a3a1e', k='g')

CAB, TOP, ENAMEL = '#a8685a', '#7e9c78', '#d4d0c0'
SH = 'home_sheet'
def uv(k): return mats.cell(SH, k)
K = {}   # scanned props of the build in progress


def stock(G):
    A = scans.Atlas(G, 'oracle_props', px=2048, kind='wood')
    G.lodk = {'hi': 0.7, 'lo': 0.45}
    def g(n, ident, px=256, tris=1500, lo=None, **kw): K[n] = A.get(ident, px=px, tris=int(tris * 0.6), lo=int((lo or tris / 3) * 0.6), **kw)
    g('armchair', 'ArmChair_01', 512, 8000, 2500, grade=dict(sat=0.7, gain=0.85, tint=[1.0, 0.92, 0.82]))
    g('chair', 'GreenChair_01', 320, 3500, 1200)
    g('plant', 'potted_plant_01', 384, 12000, 3500)
    g('plant2', 'potted_plant_02', 384, 9000, 3000)
    g('succ', 'potted_plant_04', 192, 1500, 500)
    g('art', 'fancy_picture_frame_01', 320, 1000, 500, origin='back')
    g('clock', 'mantel_clock_01', 192, 1500, 500)
    g('basket', 'wicker_basket_01', 192, 1500, 500)
    g('basket2', 'wicker_basket_02', 192, 1500, 500, part='base')
    g('teapot', 'tea_set_01', 320, 1800, 600, part='teapot')
    g('cup', 'tea_set_01', 320, 500, 160, part='cup_small_01')
    g('saucer', 'tea_set_01', 320, 240, 100, part='saucer_circular_03')
    g('sugar', 'tea_set_01', 320, 600, 200, part='sugar')
    g('pot', 'brass_pot_01', 256, 1500, 500)
    g('pot2', 'brass_pot_02', 192, 1200, 400)
    g('pan', 'brass_pan_01', 192, 1200, 400)
    g('kettle', 'vintage_electric_kettle', 256, 2500, 800)
    g('jug', 'jug_01', 256, 1500, 500)
    g('bowl', 'wooden_bowl_02', 192, 800, 300)
    g('board', 'wooden_cutting_board', 256, 500, 150)
    g('wspoon', 'wooden_spoon', 128, 400, 120)
    g('crock', 'ceramic_pot', 256, 1200, 400)
    g('vase1', 'ceramic_vase_01', 160, 800, 300)
    g('vase2', 'ceramic_vase_02', 160, 800, 300)
    g('vase3', 'antique_ceramic_vase_01', 256, 1200, 400)
    g('milk', 'long_life_food', 320, 200, 120, part='milk')
    g('can1', 'long_life_food', 320, 400, 150, part='tomatoes')
    g('can2', 'long_life_food', 320, 400, 150, part='beans')
    g('apple', 'food_apple_01', 128, 400, 120)
    g('lemon', 'lemon', 128, 300, 100)
    g('onion', 'yellow_onion', 128, 300, 100)
    g('banana', 'bananas', 128, 1500, 500, part='bunch')
    g('stand', 'side_table_tall_01', 256, 2000, 700)
    g('candle', 'wooden_candlestick', 128, 500, 160)
    g('elephant', 'carved_wooden_elephant', 128, 800, 300)
    g('wclock', 'wall_clock', 192, 800, 300, origin='wall')
    return A


MANY = {'plant', 'plant2', 'succ'}
def put(n, x=0, y=0, z=0, **kw):
    # Props repeated about the rooms share one mesh on high tiers.
    if n in MANY and K[n].A.G.tier_ == 'hi': kw.setdefault('inst', True)
    return K[n].put(x, y, z, **kw)


# ---------------------------------------------------------------- small things
def book(G, x, y, z, t, h, d, i=None, lean=0.0):
    """Upright book, spine toward +Z."""
    i = G.rng.randrange(12) if i is None else i; c = SPINE[i]
    with G.at(x, y, z, rz=lean):
        G.box('satin', 0, 0, 0, t, h, d, c, skip='stb'); G.card(SH, uv(f'spine{i}'), 0, h / 2, d / 2, t, h)
        G.quad(SH, (-t / 2, h - 0.004, d / 2), (t / 2, h - 0.004, d / 2), (t / 2, h - 0.004, -d / 2), (-t / 2, h - 0.004, -d / 2), None, quad_uv('pages'))


SPINE = ['#6a2a22', '#2e4a3a', '#2a3a5a', '#8a6a30', '#5a3a50', '#b0a080', '#3a3a36', '#6a4a2a', '#7a5a3a', '#4a5a6a', '#a04a2a', '#c8b890']
def quad_uv(k): u0, v0, u1, v1 = uv(k); return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def shelf_books(G, x, y, z, w, hmax=0.26, d=0.17):
    a = x - w / 2
    while a < x + w / 2 - 0.06:
        t = G.r(0.022, 0.055); h = hmax * G.r(0.72, 1); r = G.r()
        if r < 0.07 and a < x + w / 2 - 0.3: pile(G, a + 0.13, y, z, 3); a += 0.27; continue
        if r > 0.95 and a < x + w / 2 - 0.2: book(G, a + 0.02, y, z, t, h, d, lean=-0.3); a += 0.12; continue
        book(G, a + t / 2, y, z + G.r(-0.01, 0.01), t * 0.97, h, d * G.r(0.85, 1)); a += t


def pile(G, x, y, z, n=3, s=1.0):
    for i in range(n):
        t = G.r(0.025, 0.045) * s; w, h = G.r(0.15, 0.19) * s, G.r(0.21, 0.26) * s
        with G.at(x, y + t / 2, z, ry=G.r(-.25, .25)):
            with G.at(-h / 2, 0, 0, rz=-pi / 2): book(G, 0, 0, 0, t, h, w)
        y += t
    return y


def carton(G, x, y, z, i, w=0.16, h=0.24, d=0.06, ry=0.0):
    with G.at(x, y, z, ry=ry): G.carton(SH, uv(f'box{i}'), 0, 0, 0, w, h, d, 'card', scol=['#a83a28', '#d8a830', '#e8e0cc', '#3a6a4a', '#e8e4d8', '#5a3a28', '#2e5a8a', '#c86a28'][i])


def tin(G, x, y, z, i, r=0.06, h=0.15):
    n = G.q(20, 10); G.wrap(SH, uv(f'tin{i}'), x, y, z, r, h, n=n, a0=-1.6, a1=math.tau - 1.6)
    G.lathe('halu', x, y + h, z, [(r * 1.03, -0.01), (r * 1.03, 0.012), (r * 0.9, 0.016), (0, 0.016)], n=n, cap=False)


def jar(G, x, y, z, r=0.05, h=0.14, col='#c8a868', lid='#8a2a20'):
    """Glass storage jar: the contents show through a glossy body."""
    n = G.q(16, 8)
    G.lathe('gloss', x, y, z, [(r * .9, 0), (r, h * .08), (r, h * .72), (r * .82, h * .84)], col, n=n)
    G.lathe('satin', x, y + h * .84, z, [(r * .86, 0), (r * .86, h * .14), (r * .8, h * .16), (0, h * .16)], lid, n=n, cap=False)
    if G.hi: G.wrap(SH, uv('note0'), x, y + h * .3, z, r * 1.01, h * .3, n=6, a0=-0.6, a1=0.6)


def bottle(G, x, y, z, h=0.28, col='#3a4a1e', lab=None):
    r = h * 0.14; n = G.q(14, 8)
    G.lathe('gloss', x, y, z, [(r * .9, 0), (r, h * .03), (r, h * .6), (r * .8, h * .7), (r * .38, h * .8), (r * .36, h * .95)], col, n=n)
    G.cyl('satin', x, y + h * .93, z, r * .42, h * .07, '#8a2a20', n=8)
    G.wrap(SH, uv(lab or f'tin{G.rng.randrange(4)}'), x, y + h * .2, z, r * 1.015, h * .3, n=n, a0=-1.6, a1=math.tau - 1.6)


def bowl(G, x, y, z, r=0.12, col='#d8d0c0', band=None):
    n = G.q(24, 12)
    G.lathe('porcelain', x, y, z, [(r * .45, 0), (r * .5, r * .06), (r * .8, r * .25), (r * .96, r * .5), (r, r * .62), (r * .94, r * .62), (r * .88, r * .48), (r * .7, r * .25), (0, r * .12)], col, n=n, sharp=70)
    if band: G.lathe('porcelain', x, y, z, [(r * .905, r * .4), (r * .975, r * .52)], band, n=n, cap=False)


def plate(G, x, y, z, r=0.12, col=None):
    G.lathe('porcelain', x, y, z, [(r * .55, 0), (r * .6, r * .05), (r, r * .14), (r, r * .17), (r * .6, r * .09), (0, r * .09)], col, n=24)


def mug(G, x, y, z, col='#c8c0b0', ry=0.0):
    n = G.q(16, 8)
    with G.at(x, y, z, ry=ry):
        G.lathe('porcelain', 0, 0, 0, [(0.034, 0), (0.04, 0.01), (0.041, 0.095), (0.037, 0.095), (0.035, 0.012), (0, 0.012)], col, n=n)
        G.tube('porcelain', spline([(0.038, 0.078, 0), (0.066, 0.07, 0), (0.066, 0.035, 0), (0.038, 0.022, 0)], G.q(3, 1)), 0.006, col, n=6, cap=False)


def saucepan(G, x, y, z, r=0.12, h=0.13, m='halu', col=None, lid=True, ry=0.0):
    n = G.q(28, 12)
    with G.at(x, y, z, ry=ry):
        G.lathe(m, 0, 0, 0, [(r * .92, 0), (r, 0.012), (r, h - 0.006), (r * 1.04, h), (r * 1.0, h + 0.004), (r * .96, h - 0.004), (r * .94, 0.01), (0, 0.01)], col, n=n)
        if lid:
            G.lathe(m, 0, h, 0, [(r * 1.02, 0), (r * .9, 0.012), (r * .5, 0.028), (0, 0.033)], col, n=n, cap=False, sharp=70)
            G.lathe('blackp', 0, h + 0.03, 0, [(0.01, 0), (0.008, 0.01), (0.02, 0.018), (0.018, 0.026), (0, 0.028)], n=10)
        for s in (-1, 1): G.tube('blackp', spline([(s * r, h - 0.03, -0.035), (s * (r + 0.04), h - 0.02, -0.03), (s * (r + 0.04), h - 0.02, 0.03), (s * r, h - 0.03, 0.035)], G.q(3, 1)), 0.008, n=6, cap=False)


def pull(G, x, y, z, L=0.11, vert=True):
    """Brass drop handle on two rosettes."""
    with G.at(x, y, z, rz=0 if vert else pi / 2):
        G.tube('hbrass', spline([(0, -L / 2, 0), (0, -L / 2 + 0.012, 0.022), (0, 0, 0.03), (0, L / 2 - 0.012, 0.022), (0, L / 2, 0)], G.q(3, 1)), 0.0055, n=6, cap=False)
        if G.hi:
            for s in (-1, 1):
                with G.at(0, s * L / 2, 0, rx=pi / 2): G.lathe('hbrass', 0, 0, 0, [(0.014, 0), (0.012, 0.005), (0.006, 0.008)], n=10, cap=False)


def knob(G, x, y, z, m='hbrass', r=0.014):
    with G.at(x, y, z, rx=pi / 2): G.lathe(m, 0, 0, 0, [(r * .5, 0), (r * .4, r), (r, r * 1.5), (r * .8, r * 2.1), (0, r * 2.3)], n=10, cap=False)


def door(G, x, y, z, w, h, col=CAB, m='home_paint', handle='r', hy=None, hinge=True):
    """Flat slab door with exposed hinges."""
    j = G.r(0.94, 1.03); c = np.array(hexc(col)) * j if col else None
    G.bx(m, x, y + 0.003, z + 0.01, w - 0.006, h - 0.006, 0.02, c, r=0.004, skip='n')
    if handle in ('r', 'l'):
        s = 1 if handle == 'r' else -1; pull(G, x + s * (w / 2 - 0.05), y + (hy if hy is not None else h - 0.12), z + 0.02)
        if hinge and G.hi:
            for t in (0.18, 0.82): G.box('hbrass', x - s * (w / 2 - 0.002), y + h * t - 0.025, z + 0.008, 0.007, 0.05, 0.02, 0.7)
    elif handle == 'c': pull(G, x, y + h / 2, z + 0.02, 0.1, False)
    elif handle == 'k': knob(G, x, y + h / 2, z + 0.02)


def towel(G, x, y, z, w=0.3, drop=0.4, col='#c8b890', m='home_check', seed=0):
    """Cloth folded over a rail running along X."""
    with G.at(x, y, z): G.drape(m, w, [(-0.02, -drop * 0.8), (-0.018, -0.02), (0, 0.012), (0.018, -0.02), (0.025, -drop)], col, folds=3, depth=0.008, nv=G.q(14, 8), nu=G.q(12, 6), seed=seed, spread=0.08)


def frame(G, w, h, art=0, m='hwood', mat=True):
    """Moulded picture frame standing on y=0 against the wall."""
    b = min(0.05, w * 0.1)
    with G.at(0, h / 2, 0):
        O = rrect(w, h, 0.004, 1); I = rrect(w - 2 * b, h - 2 * b, 0.002, 1)
        Z = lambda P, z: np.column_stack([P, np.full(len(P), z)])
        mid = O * 0.5 + I * 0.5
        G.loft(m, [Z(O, 0), Z(O, 0.03)], None); G.loft(m, [Z(O, 0.03), Z(mid, 0.036), Z(I, 0.018)]); G.loft(m, [Z(I, 0.018), Z(I, 0.008)])
        iw, ih = w - 2 * b, h - 2 * b
        if mat: G.panel('paper', 0, 0, 0.01, iw, ih, '#d8d0bc'); iw, ih = iw * 0.8, ih * 0.78
        G.card(SH, uv(f'art{art % 6}'), 0, 0, 0.012, iw, ih)


def disc(G, m, k, x, y, z, r, n=24):
    u0, v0, u1, v1 = uv(k); a = np.arange(n) / n * math.tau; c, s = np.cos(a), np.sin(a)
    V = np.concatenate([[[x, y, z]], np.stack([x + c * r, y + s * r, np.full(n, z)], 1)])
    UV = np.concatenate([[[(u0 + u1) / 2, (v0 + v1) / 2]], np.stack([(u0 + u1) / 2 + c * (u1 - u0) / 2, (v0 + v1) / 2 + s * (v1 - v0) / 2], 1)])
    i = np.arange(n); G.add(m, V, np.tile([0, 0, 1.0], (n + 1, 1)), UV, np.stack([np.zeros(n, int), i + 1, (i + 1) % n + 1], 1))


# ---------------------------------------------------------------- kitchen
def worktop(G, x0, x1, z0, z1, h, edge=True):
    G.bx('home_lam', (x0 + x1) / 2, h - 0.035, (z0 + z1) / 2, x1 - x0, 0.035, z1 - z0, TOP, r=0.006)
    if edge: G.ext('halu', x0, h - 0.03, z1 - 0.002, x1, h - 0.008, z1 + 0.003)


def carcass(G, w, h, d, drawers=True, x=0.0):
    G.box('paint', x, 0, -0.05, w, 0.1, d - 0.1, '#3a2c26', skip='tb')
    G.box('home_paint', x, 0.1, -0.02, w, h - 0.135, d - 0.04, np.array(hexc(CAB)) * 0.8, skip='tb')
    n = max(1, round(w / 0.48)); cw = w / n; top = h - 0.045
    for i in range(n):
        cx = x - w / 2 + cw * (i + .5)
        if drawers:
            door(G, cx, top - 0.16, d / 2 - 0.04, cw, 0.16, handle='c'); door(G, cx, 0.11, d / 2 - 0.04, cw, top - 0.27, handle='r' if i % 2 == 0 else 'l')
        else: door(G, cx, 0.11, d / 2 - 0.04, cw, top - 0.11, handle='r' if i % 2 == 0 else 'l')


@lod_item('counter')
def _(G, w, h, d, o):
    top = o.get('top'); z0, z1 = -d / 2, d / 2 + 0.02
    if top == 'corner': G.box('home_paint', 0, 0.1, 0, w, h - 0.135, d, CAB, skip='tb')
    else: carcass(G, w, h, d, drawers=top in ('crock', 'pots'))
    if top == 'sink':
        c, sw, sd = -0.1, 0.84, 0.42
        worktop(G, -w / 2, c - sw / 2, z0, z1, h); worktop(G, c + sw / 2, w / 2, z0, z1, h)
        worktop(G, c - sw / 2, c + sw / 2, z0, -sd / 2 + 0.02, h, False); worktop(G, c - sw / 2, c + sw / 2, sd / 2 + 0.02, z1, h)
        # pressed steel double bowl
        O = rrect(sw + 0.06, sd + 0.06, 0.04, 3); Y = lambda P, y, ox=0: np.column_stack([P[:, 0] + c + ox, np.full(len(P), y), -P[:, 1] + 0.02])
        G.loft('halu', [Y(O, h), Y(O * 0.99, h + 0.008), Y(rrect(sw - 0.02, sd - 0.02, 0.04, 3), h + 0.008)])
        for s in (-1, 1):
            B = rrect(sw / 2 - 0.03, sd - 0.04, 0.05, 3); ox = s * sw / 4
            G.loft('halu', [Y(rrect(sw / 2 - 0.01, sd - 0.02, 0.04, 3), h + 0.008, ox), Y(B, h + 0.004, ox), Y(B * 0.97, h - 0.12, ox), Y(B * 0.85, h - 0.17, ox)])
            G.flat('halu', c + ox - 0.18, -0.15, c + ox + 0.18, 0.19, h - 0.17); G.cyl('iron', c + ox, h - 0.17, 0.02, 0.035, 0.003, n=12)
        G.box('paint', c, h - 0.2, 0.02, sw, 0.01, sd, '#222222')
        # mixer tap
        tz = -sd / 2 - 0.01
        G.bx('chrome', c, h, tz, 0.24, 0.03, 0.05, r=0.012)
        G.tube('chrome', spline([(c, h, tz), (c, h + 0.2, tz), (c, h + 0.27, tz + 0.06), (c, h + 0.25, tz + 0.16), (c, h + 0.2, tz + 0.19)], G.q(5, 2)), 0.012, n=10)
        for s in (-1, 1):
            G.lathe('chrome', c + s * 0.09, h + 0.03, tz, [(0.018, 0), (0.012, 0.03), (0.01, 0.05)], n=10)
            for a in (0, pi / 2):
                with G.at(c + s * 0.09, h + 0.085, tz, ry=a + 0.4): G.bx('chrome', 0, -0.007, 0, 0.07, 0.014, 0.014, r=0.006)
        # wire dish rack with plates
        rx = c - sw / 2 - 0.3
        G.bx('satin', rx, h, 0.02, 0.46, 0.015, 0.38, '#c8c4b0', r=0.006)
        R = rrect(0.42, 0.34, 0.04, 3)
        for yy in (0.04, 0.13): G.tube('satin', [(rx + p[0], h + yy, p[1] + 0.02) for p in R], 0.004, '#d8d8d0', n=4, closed=True)
        for i in range(8):
            xx = rx - 0.18 + i * 0.051; G.tube('satin', [(xx, h + 0.13, -0.15), (xx, h + 0.04, -0.13), (xx, h + 0.04, 0.17), (xx, h + 0.13, 0.19)], 0.003, '#d8d8d0', n=3, cap=False)
        for i in range(5):
            with G.at(rx - 0.16 + i * 0.051, h + 0.16, 0.02, rz=pi / 2 - 0.12): plate(G, 0, 0, 0, 0.115, ['#e0dcc8', '#c8d0c0'][i % 2])
        with G.at(rx + 0.13, h + 0.14, -0.06, rz=pi): mug(G, 0, 0, 0, '#a85a40')
        with G.at(rx + 0.13, h + 0.14, 0.08, rz=pi, ry=1): mug(G, 0, 0, 0, '#5a7a8a')
        # washing-up things
        G.turn('gloss', c + 0.52, h, -0.2, [(0.03, 0), (0.036, 0.05), (0.028, 0.12), (0.034, 0.17), (0.014, 0.22)], '#7aa040', n=14, smooth=2)
        G.cyl('satin', c + 0.52, h + 0.22, -0.2, 0.014, 0.03, '#e0e0d8', n=8)
        G.bx('paint', c + 0.6, h, -0.1, 0.1, 0.03, 0.065, '#d8b840', r=0.006); G.box('paint', c + 0.6, h + 0.03, -0.1, 0.1, 0.008, 0.065, '#3a6a3a')
        put('board', c + 0.95, h, 0.05, ry=0.15); put('onion', c + 0.9, h + 0.04, 0.05); put('onion', c + 1.02, h + 0.04, 0.0, ry=2)
        put('jug', c + 1.2, h, -0.17, ry=0.6); tin(G, c + 0.75, h, -0.22, 0); tin(G, c + 0.9, h, -0.22, 3, 0.05, 0.12)
        towel(G, c + 0.75, h - 0.12, z1 + 0.01, 0.28, 0.36, '#b8c0a0', seed=2)
        return
    worktop(G, -w / 2, w / 2, z0, z1, h)
    G.box('home_lam', 0, h, z0 + 0.012, w, 0.05, 0.024, TOP, skip='nb')
    if top == 'crock':
        # utensil crock, flour and a mixing bowl
        G.lathe('porcelain', 0.0, h, -0.16, [(0.06, 0), (0.075, 0.08), (0.07, 0.17), (0.062, 0.17), (0.06, 0.03)], '#c8bca0', n=20)
        for i in range(6):
            a = i * 1.05; e = (math.cos(a) * 0.09, h + 0.36 + 0.04 * (i % 3), -0.16 + math.sin(a) * 0.07)
            m = 'hwood3' if i % 2 else 'halu'
            G.rod(m, (math.cos(a) * 0.02, h + 0.05, -0.16), e, 0.007, n=5)
            if i % 3 == 0: G.ball(m, e[0], e[1] + 0.03, e[2], 0.03, n=8, sy=1.3, sz=0.35)
            elif i % 3 == 1:
                with G.at(*e, ry=a): G.box(m, 0, 0, 0, 0.06, 0.08, 0.006)
            else:
                for k in range(G.q(4, 2)):
                    with G.at(*e, ry=k * 0.8): G.tube('halu', spline([(0, 0, 0), (0.03, 0.07, 0), (0, 0.12, 0), (-0.03, 0.07, 0), (0, 0, 0)], 2), 0.002, n=3, cap=False)
        carton(G, 0.2, h, -0.2, 2, 0.13, 0.22, 0.09, 0.2); carton(G, 0.36, h, -0.2, 4, 0.12, 0.17, 0.08, -0.1); put('milk', 0.5, h, -0.12, ry=-0.3)
        bowl(G, 0.3, h, 0.08, 0.14, '#b8c4b0', '#5a7a6a')
        with G.at(0.3, h + 0.05, 0.08, rz=-0.7): G.rod('hwood3', (0, 0, 0), (0, 0.28, 0), 0.008, n=6)
        with G.at(0.05, h + 0.03, 0.12, ry=0.4, rz=pi / 2): G.lathe('hwood3', 0, -0.2, 0, [(0.012, 0), (0.012, 0.07), (0.03, 0.08), (0.03, 0.32), (0.012, 0.33), (0.012, 0.4)], n=12)
    if top == 'canisters':
        for i in range(4): jar(G, -0.82 + i * 0.15, h, -0.2, 0.06, 0.26 - i * 0.035, ['#e0d8c0', '#c8a060', '#8a5a30', '#d8c8a0'][i], '#6a4a30')
        put('pot2', -0.72, h, 0.05, sc=0.8, ry=0.3)
        with G.at(-0.7, h + 0.1, 0.05, rz=0.5): saucepan(G, 0, 0, 0, 0.08, 0.07, lid=False)
        put('board', -0.35, h, 0.08, ry=-0.1); put('apple', -0.4, h + 0.04, 0.08, sc=0.85); put('lemon', -0.28, h + 0.04, 0.1)
        # bread bin and toaster
        with G.at(0.0, h, -0.14):
            G.bx('home_enamel', 0, 0, 0, 0.4, 0.2, 0.26, '#c8b890', r=0.04); G.bx('home_enamel', 0, 0.2, 0, 0.41, 0.03, 0.27, '#8a4a38', r=0.012); knob(G, 0, 0.12, 0.13, 'chrome')
            tin(G, -0.08, 0.23, -0.02, 1, 0.07, 0.12); jar(G, 0.1, 0.23, 0.0, 0.05, 0.16, '#a87a48')
        with G.at(0.42, h, -0.15, ry=-0.2):
            G.bx('chrome', 0, 0.02, 0, 0.27, 0.17, 0.16, r=0.04); G.bx('blackp', 0, 0, 0, 0.25, 0.03, 0.14, r=0.01)
            for s in (-1, 1): G.box('rubber', 0, 0.19, s * 0.035, 0.15, 0.003, 0.03)
            G.box('blackp', 0.145, 0.1, 0, 0.03, 0.02, 0.04)
        put('kettle', 0.75, h, -0.12, ry=-0.5)
        for i in range(3): bowl(G, 0.1, h + i * 0.028, 0.14, 0.1, '#d8d4c0', '#a04a38')
        bowl(G, 0.36, h, 0.12, 0.13, '#c8b070')
        put('apple', 0.33, h + 0.04, 0.1, sc=0.8); put('apple', 0.4, h + 0.045, 0.15, sc=0.8, ry=1); put('lemon', 0.37, h + 0.05, 0.07, ry=0.5)
        # cooling tray of cookies
        with G.at(0.7, h, 0.15, ry=0.08):
            G.bx('halu', 0, 0, 0, 0.36, 0.012, 0.24, r=0.004)
            for i in range(6): G.lathe('paint', -0.11 + (i % 3) * 0.11, 0.012, -0.055 + (i // 3) * 0.11, [(0.036, 0), (0.038, 0.006), (0.03, 0.014), (0, 0.016)], '#b08048', n=12)
    if top == 'pots':
        put('pot', 0.3, h, -0.1, ry=0.4); saucepan(G, -0.02, h, -0.14, 0.1, 0.1, 'home_enamel', '#8a4a34', ry=0.3)
        put('crock', -0.4, h, -0.14, h=0.24, ry=0.5)
        for i in range(5): plate(G, -0.05, h + i * 0.014, 0.14, 0.12, '#d8d4c4')
        mug(G, 0.25, h, 0.16, '#7a8a6a', 0.5); mug(G, 0.4, h, 0.12, '#c8b080', 2.0)
        put('can1', -0.42, h, 0.12); put('can2', -0.3, h, 0.16, ry=1); bottle(G, 0.52, h, -0.22); bottle(G, -0.2, h, -0.23, 0.24, '#6a4a18')
    if top == 'corner':
        jar(G, -0.1, h, -0.15, 0.07, 0.3, '#d8b870', '#5a6a4a'); bottle(G, 0.1, h, -0.2, 0.3); bottle(G, 0.18, h, -0.1, 0.26, '#4a2a14')
        put('basket', 0.0, h, 0.1, sc=0.9); put('onion', -0.06, h + 0.06, 0.1); put('onion', 0.05, h + 0.07, 0.12, ry=1); put('banana', 0.0, h + 0.1, 0.05, ry=0.7)


@lod_item('uppercab')
def _(G, w, h, d, o):
    G.box('home_paint', 0, 0, -0.01, w, h, d - 0.02, np.array(hexc(CAB)) * 0.8, skip='nt')
    n = max(1, round(w / 0.46)); cw = w / n
    for i in range(n):
        cx = -w / 2 + cw * (i + .5)
        if o.get('glass') and i == n - 1:
            # glazed door with cups on hooks
            G.box('home_paint', cx, 0.02, d / 2 - 0.02, cw - 0.04, h - 0.04, 0.005, '#4a4034')
            for s in (-1, 1): G.bx('home_paint', cx + s * (cw / 2 - 0.03), 0, d / 2 + 0.06, 0.055, h, 0.02, CAB, r=0.004); G.bx('home_paint', cx, (h - 0.055) if s > 0 else 0, d / 2 + 0.06, cw - 0.1, 0.055, 0.02, CAB, r=0.004)
            for s in (-1, 1): G.box('home_paint', cx + s * (cw / 2 - 0.01), 0, d / 2 + 0.02, 0.02, h, 0.08, CAB); G.box('home_paint', cx, (h - 0.02) if s > 0 else 0, d / 2 + 0.02, cw, 0.02, 0.08, CAB)
            G.box('home_paint', cx, h * 0.45, d / 2 + 0.02, cw - 0.04, 0.015, 0.07, CAB)
            for k in range(3):
                with G.at(cx - 0.12 + k * 0.12, h * 0.72, d / 2 + 0.02, rz=-2.2): mug(G, 0, -0.05, 0, ['#d8d0b8', '#a8b8a8', '#c8a888'][k], pi / 2)
                G.lathe('hglass', cx - 0.12 + k * 0.12, 0.06, d / 2 + 0.02, [(0.025, 0), (0.032, 0.12)], '#8a9a90', n=10)
                G.lathe('porcelain', cx - 0.12 + k * 0.12, h * 0.45 + 0.015, d / 2 + 0.02, [(0.02, 0), (0.035, 0.06)], '#c8c0a8', n=10)
            G.panel('glass', cx, h / 2, d / 2 + 0.068, cw - 0.1, h - 0.1); pull(G, cx - cw / 2 + 0.03, 0.12, d / 2 + 0.07)
        else: door(G, cx, 0, d / 2 - 0.02, cw, h, handle='r' if i % 2 == 0 else 'l', hy=0.11)


@item('backsplash')
def _(G, w, h, d, o): G.quad('home_tile', (-w / 2, 0, 0.012), (w / 2, 0, 0.012), (w / 2, h, 0.012), (-w / 2, h, 0.012), sub=0.5)


def bar(G, x, y, z, L, m='chrome'):
    G.bx(m, x, y - 0.012, z + 0.045, L, 0.024, 0.018, r=0.006)
    for s in (-1, 1): G.box(m, x + s * (L / 2 - 0.03), y - 0.01, z + 0.02, 0.025, 0.02, 0.04)


@lod_item('cooker')
def _(G, w, h, d, o):
    """Built-in wall oven beside a hob unit, both standing on cupboards."""
    carcass(G, w, 0.5, d, drawers=False); f = d / 2 - 0.03
    ow = 0.68; ox = -w / 2 + ow / 2; rw = w - ow; rx = w / 2 - rw / 2
    # oven, its window above the worktop
    G.bx('home_enamel', ox, 0.465, -0.015, ow - 0.01, 0.84, d - 0.03, ENAMEL, r=0.015)
    G.bx('home_enamel', ox, 0.49, f, ow - 0.05, 0.19, 0.035, ENAMEL, r=0.012); bar(G, ox, 0.63, f + 0.018, 0.3)
    G.bx('home_enamel', ox, 0.7, f, ow - 0.05, 0.49, 0.04, ENAMEL, r=0.015)
    G.bx('chrome', ox, 0.77, f + 0.018, 0.5, 0.3, 0.01, r=0.004); G.card('home_glow', uv('oven'), ox, 0.92, f + 0.025, 0.46, 0.26)
    bar(G, ox, 1.13, f + 0.02, 0.56)
    G.bx('halu', ox, 1.2, f, ow - 0.05, 0.09, 0.02, r=0.006); G.card(SH, uv('dials'), ox, 1.245, f + 0.012, 0.5, 0.075)
    for i in (-1, 1):
        with G.at(ox + i * 0.2, 1.245, f + 0.01, rx=pi / 2): G.lathe('home_enamel', 0, 0, 0, [(0.028, 0), (0.026, 0.02), (0.02, 0.028), (0, 0.03)], ENAMEL, n=14, cap=False)
    G.bx('halu', ox, 1.305, -0.02, ow, 0.02, d - 0.04, r=0.006)
    put('pan', ox - 0.05, 1.325, 0.0, ry=1.2, sc=1.0); put('bowl', ox + 0.22, 1.325, -0.15, sc=1.2)
    # hob unit
    G.bx('home_enamel', rx, 0.465, -0.015, rw - 0.01, 0.44, d - 0.03, ENAMEL, r=0.015)
    G.bx('home_enamel', rx, 0.49, f, rw - 0.05, 0.28, 0.035, ENAMEL, r=0.012); bar(G, rx, 0.72, f + 0.018, rw - 0.14)
    G.box('satin', rx, 0.785, f, rw - 0.05, 0.1, 0.012, '#4a4640'); G.card(SH, uv('dials'), rx, 0.835, f + 0.008, rw - 0.1, 0.09)
    for i in range(6):
        with G.at(rx - (rw - 0.1) / 2 + (i + .5) * (rw - 0.1) / 6, 0.835, f + 0.008, rx=pi / 2):
            G.lathe('home_enamel', 0, 0, 0, [(0.026, 0), (0.024, 0.022), (0.018, 0.03), (0, 0.03)], ENAMEL, n=14, cap=False); G.box('satin', 0, 0.028, 0.008, 0.005, 0.004, 0.016, '#8a2a20')
    G.bx('home_enamel', rx, 0.9, -d / 2 + 0.04, rw - 0.01, 0.24, 0.08, ENAMEL, r=0.02); G.bx('chrome', rx, 1.13, -d / 2 + 0.06, rw, 0.015, 0.12, r=0.005)
    disc(G, SH, 'clock', rx, 1.04, -d / 2 + 0.083, 0.045)
    for s in (-1, 1): jar(G, rx + s * 0.25, 1.145, -d / 2 + 0.06, 0.025, 0.09, '#d8d0c0', '#8a2a20')
    for sx in (-1, 1):
        for sz in (-1, 1):
            bx_, bz = rx + sx * 0.19, sz * 0.12 + 0.04
            G.lathe('iron', bx_, 0.905, bz, [(0.09, 0), (0.07, 0.008), (0.03, 0.004), (0.03, 0.018), (0, 0.02)], n=16, cap=False)
            for k in range(G.q(4, 2)):
                with G.at(bx_, 0.92, bz, ry=k * pi / G.q(4, 2)): G.box('iron', 0, 0, 0, 0.22, 0.015, 0.01)
    saucepan(G, rx + 0.19, 0.935, -0.08, 0.12, 0.12, ry=0.3); put('pot', rx - 0.19, 0.935, 0.16, sc=0.6, ry=0.8)
    saucepan(G, rx - 0.19, 0.935, -0.08, 0.09, 0.09, 'hcopper', lid=False, ry=1.2)


@lod_item('fridge')
def _(G, w, h, d, o):
    c = '#d4ccb4'; f = d / 2
    G.bx('home_enamel', 0, 0.08, -0.03, w, h - 0.08, d - 0.06, c, r=0.04)
    G.box('rubber', 0, 0, -0.05, w - 0.06, 0.1, d - 0.14, skip='tb')
    for i in range(G.q(10, 0)): G.box('iron', -w / 2 + 0.08 + i * (w - 0.16) / 9, 0.02, f - 0.11, 0.03, 0.06, 0.01)
    G.bx('home_enamel', 0, 0.12, f - 0.03, w, 1.06, 0.07, c, r=0.03); G.bx('home_enamel', 0, 1.2, f - 0.03, w, h - 1.2, 0.07, c, r=0.03)
    G.box('rubber', 0, 1.17, f - 0.04, w - 0.04, 0.04, 0.05)
    for y0, L in ((0.82, 0.28), (1.27, 0.2)):
        G.bx('chrome', -w / 2 + 0.07, y0, f + 0.04, 0.028, L, 0.025, r=0.01)
        for t in (0.03, L - 0.06): G.box('chrome', -w / 2 + 0.07, y0 + t, f + 0.02, 0.024, 0.03, 0.04)
    G.bx('chrome', 0.2, h - 0.12, f + 0.006, 0.16, 0.025, 0.008, r=0.003)
    zf = f + 0.007
    for k, (x, y, a, s) in enumerate([(-0.05, 0.95, 0.06, 'draw0'), (0.22, 0.78, -0.08, 'note0'), (0.05, 0.62, 0.1, 'draw1'), (-0.12, 1.45, -0.05, 'note1'), (0.18, 1.4, 0.07, 'draw2'), (0.25, 1.05, 0.12, 'note2')]):
        ww, hh = (0.17, 0.2) if s.startswith('draw') else (0.1, 0.125)
        with G.at(x, y, zf + k * 0.0004, rz=a): G.card(SH, uv(s), 0, 0, 0, ww, hh); G.ball('gloss', 0, hh / 2 - 0.015, 0.004, 0.012, ['#b83a2a', '#3a7a4a', '#d8a830'][k % 3], n=8, sz=0.6)
    for i in range(G.q(22, 12)):
        x, y = G.r(-0.25, 0.34), G.r(0.45, 1.6)
        if 1.15 < y < 1.23: y += 0.1
        with G.at(x, y, zf, rx=pi / 2): G.lathe('gloss', 0, 0, 0, [(0.014, 0), (0.013, 0.007), (0, 0.009)], ['#b83a2a', '#3a7a4a', '#d8a830', '#3a5a9a'][i % 4], n=8, cap=False)
    # a cloth over the side that faces the door, and stores on top
    with G.at(-w / 2 - 0.004, 0, 0, ry=-pi / 2): G.drape('home_paper2', d - 0.12, [(0.0, 1.5), (0.006, 1.2), (0.012, 0.75)], None, folds=4, depth=0.006, nv=6, nu=G.q(16, 8))
    y = h
    for i in range(3):
        with G.at(G.r(-.04, .04), y, 0.02, ry=G.r(-.15, .15)):
            G.box('card', 0, 0, 0, 0.5, 0.07, 0.36, ['#3a5a8a', '#7a8a5a', '#8a4a3a'][i], skip='s'); G.card(SH, uv(f'game{i}'), 0, 0.035, 0.18, 0.5, 0.07)
        y += 0.07
    put('basket', -0.05, y, 0, sc=1.0, ry=0.1)


surf('home_paper2', 'fabric', 0.5, '#c8d8c0', k='m', tex='home_paper', var='cloth', double=True, finish={'sss': 0.2})


@lod_item('vasestand')
def _(G, w, h, d, o): put('stand', fit=(w, h, d + 0.05), stretch=True)


@lod_item('plaque')
def _(G, w, h, d, o):
    with G.at(0, h / 2, -d / 2):
        P_ = [(-w / 2, -h * .3), (-w * .46, -h / 2), (-w * .2, -h * .46), (0, -h * .56), (w * .2, -h * .46), (w * .46, -h / 2), (w / 2, -h * .3), (w * .48, 0), (w / 2, h * .3), (w * .46, h / 2), (0, h * .54), (-w * .46, h / 2), (-w / 2, h * .3), (-w * .48, 0)]
        G.extrude('hwood2', P_, d, bev=0.01)
        G.panel(decal('plaque'), 0, 0, d + 0.002, w * 0.88, h * 0.8)


@lod_item('roundtable')
def _(G, w, h, d, o):
    r = w / 2; n = G.q(40, 20)
    G.lathe('home_lam', 0, h - 0.03, 0, [(r - .005, 0), (r - .005, .03)], '#b8b49a', n=n)
    G.lathe('chrome', 0, h - 0.034, 0, [(r - .01, 0), (r + .004, .004), (r + .006, .017), (r + .004, .03), (r - .008, .035)], n=n, cap=False)
    G.lathe('chrome', 0, 0, 0, [(.24, 0), (.24, .015), (.2, .03), (.06, .07), (.035, .12), (.035, h - .03)], n=20)
    # ashtray, cigarettes, tea
    ax, az = -0.17, -0.16
    G.lathe('gloss', ax, h, az, [(.05, 0), (.065, .025), (.055, .028), (.045, .01), (0, .01)], '#8a5a20', n=16)
    G.rod('paper', (ax + 0.03, h + 0.03, az), (ax + 0.09, h + 0.035, az + 0.02), 0.004, n=5)
    with G.at(-0.26, h, 0.02, ry=0.4): G.bx('satin', 0, 0, 0, 0.055, 0.022, 0.088, '#c8c0a8', r=0.003); G.box('satin', 0, 0.022, 0.02, 0.055, 0.001, 0.04, '#8a2a20'); G.box('chrome', 0.05, 0, 0, 0.035, 0.012, 0.055)
    put('saucer', -0.12, h, 0.2); put('cup', -0.12, h + 0.01, 0.2, ry=2.2); put('sugar', 0.1, h, 0.26, ry=1)
    with G.at(0.22, h + 0.002, 0.12, ry=0.5): G.quad(SH, (-.05, 0, .06), (.05, 0, .06), (.05, 0, -.06), (-.05, 0, -.06), None, quad_uv('note1'))


@lod_item('dinette')
def _(G, w, h, d, o):
    c = o.get('col', '#8a5a3a'); k = G.q(4, 2)
    for s in (-1, 1):
        G.tube('chrome', fillet([(s * .19, 0, .2), (s * .19, .41, .19), (s * .19, .41, -.19), (s * .17, h - 0.05, -.25)], 0.06, k), 0.012, n=8)
        G.tube('chrome', [(s * .19, 0, -.23), (s * .19, .41, -.16)], 0.012, n=8)
    G.rod('chrome', (-.19, .2, -.2), (.19, .2, -.2), 0.01, n=6)
    G.soft('hide', 0, 0.41, 0, 0.43, 0.065, 0.43, c, 0.028, n=3, puff=0.01)
    with G.at(0, 0.63, -0.225, rx=-0.12): G.soft('hide', 0, 0, 0, 0.42, 0.27, 0.055, c, 0.025, n=3, puff=0.01)


@lod_item('stool')
def _(G, w, h, d, o):
    for i in range(4):
        a = i * pi / 2 + .78; G.rod('chrome', (math.cos(a) * .2, 0, math.sin(a) * .2), (math.cos(a) * .13, h - .06, math.sin(a) * .13), 0.012, n=8)
    G.torus('chrome', 0, 0.2, 0, 0.172, 0.009, n=24); G.lathe('chrome', 0, h - 0.085, 0, [(.15, 0), (.185, .01), (.185, .03)], n=28)
    G.turn('hide', 0, h - 0.06, 0, [(.18, 0), (.195, .02), (.185, .05), (.12, .065), (0, .068)], '#8a5a3a', n=28, smooth=G.q(3, 1))


@lod_item('dresser')
def _(G, w, h, d, o):
    """Low sideboard under open shelves."""
    G.bx('hwood2', 0, 0.08, 0, w, h - 0.11, d - 0.02, r=0.008); G.bx('hwood2', 0, h - 0.03, 0.01, w + 0.04, 0.03, d + 0.02, r=0.01); legs(G, 'hwood', w, d, 0.08, 0.025, 0.06)
    for i in (-1, 1): door(G, i * w / 4, 0.12, d / 2 - 0.01, w / 2 - 0.03, h - 0.34, None, 'hwood2', 'l' if i > 0 else 'r'); door(G, i * w / 4, h - 0.21, d / 2 - 0.01, w / 2 - 0.03, 0.16, None, 'hwood2', 'k')
    put('teapot', -0.25, h, 0.02, ry=0.8, sc=1.2); put('saucer', 0.0, h, 0.08); put('cup', 0.0, h + 0.01, 0.08, ry=1)
    put('vase3', 0.32, h, -0.05, h=0.3); pile(G, 0.05, h, -0.1, 3)
    for j, y in enumerate((h + 0.5, h + 0.9)):
        G.bx('hwood2', 0, y, -d / 2 + 0.11, w, 0.028, 0.22, r=0.006)
        for s in (-1, 1): G.tube('hbrass', [(s * w * .35, y, -d / 2 + 0.18), (s * w * .35, y - 0.03, -d / 2 + 0.1), (s * w * .35, y - 0.14, -d / 2 + 0.005)], 0.007, n=5)
        y += 0.028; z = -d / 2 + 0.11
        if j == 0:
            for i in range(4): jar(G, -0.42 + i * 0.13, y, z, 0.05, G.r(0.12, 0.2), ['#a85a30', '#c8a050', '#6a7a40', '#d8d0b8'][i], '#5a4a3a')
            for i in range(3): bowl(G, 0.18, y + i * 0.03, z, 0.1, '#b8c0b0', '#4a6a7a')
            put('jug', 0.4, y, z, ry=-0.4, sc=0.9)
            for i in range(4):
                with G.at(-0.36 + i * 0.24, y - 0.1, z + 0.06, rz=-2.0): mug(G, 0, -0.05, 0, ['#c8a060', '#6a8a9a', '#b85a3a', '#d8d8c8'][i])
        else:
            for i in range(3):
                with G.at(-0.36 + i * 0.27, y + 0.12, z - 0.06, rx=pi / 2 - 0.2): plate(G, 0, 0, 0, 0.12, ['#d8d4c0', '#a8b8c0', '#d8c8a8'][i])
            tin(G, 0.42, y, z, 1, 0.07, 0.18)


# ---------------------------------------------------------------- waiting room
def upholstery(G, w, h, d, col, seats=3, m='brocade'):
    n = G.q(3, 2); arm = 0.2
    for sx in (-1, 1):
        for sz in (-1, 1): G.lathe('hwood', sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), [(.02, 0), (.035, .06), (.03, .1)], n=8)
    G.soft(m, 0, 0.1, 0, w - 0.02, 0.22, d - 0.02, col, 0.04, n=n)
    G.soft(m, 0, 0.25, -d / 2 + 0.11, w - 0.1, h - 0.25, 0.22, col, 0.09, n=n, puff=0.015)
    for s in (-1, 1):
        G.soft(m, s * (w / 2 - arm / 2), 0.1, 0, arm, 0.42, d, col, 0.05, n=n)
        with G.at(s * (w / 2 - arm / 2 + 0.01), 0.53, -d / 2 + 0.02, rx=pi / 2): G.turn(m, 0, 0, 0, [(0.09, 0), (0.115, 0.05), (0.115, d - 0.1), (0.1, d - 0.04), (0, d - 0.03)], col, n=16, smooth=G.q(2, 1))
    cw = (w - 2 * arm) / seats
    for i in range(seats):
        x = -w / 2 + arm + cw * (i + .5)
        with craft.warp(G, craft.dent(0.006, 0.25, i)):
            G.soft(m, x, 0.31, 0.1, cw - 0.008, 0.15, d - 0.2, col, 0.06, n=n, puff=0.02)
            with G.at(x, 0.43, -d / 2 + 0.3, rx=-0.22): G.soft(m, 0, 0, 0, cw - 0.012, h - 0.42, 0.17, col, 0.07, n=n, puff=0.03)
        if G.hi: G.tube(m, [(x + p[0], 0.43, 0.1 + p[1]) for p in rrect(cw - 0.02, d - 0.215, 0.06, 3)], 0.006, np.array(hexc(col)) * 0.8, n=4, closed=True)


def pillow(G, x, y, z, s, col, ry=0, lean=1.15, roll=0.0, seed=0):
    with G.at(x, y, z, ry=ry):
        with G.at(0, 0, 0, rx=lean, rz=0):
            with G.at(ry=roll): G.cushion('home_velvet', 0, -s * 0.17, 0, s, s * 0.34, s, col, n=10, seed=seed, wrinkle=0.012)


@lod_item('sofa')
def _(G, w, h, d, o):
    upholstery(G, w, h, d, '#e8a8a0')
    pillow(G, -0.86, 0.64, -0.02, 0.4, '#7a8a50', 0.5, roll=0.6, seed=1); pillow(G, 0.86, 0.64, -0.02, 0.4, '#7a8a50', -0.5, roll=-0.5, seed=2)
    pillow(G, 0.02, 0.62, -0.08, 0.36, '#8a3a4a', 0.1, roll=0.2, seed=3)
    # a throw over one arm
    with G.at(w / 2 - 0.1, 0.645, 0.12, ry=pi / 2): G.drape('home_check', 0.45, [(-0.2, -0.16), (-0.12, -0.02), (0, 0.015), (0.12, -0.03), (0.14, -0.3)], '#a89a78', folds=4, depth=0.012, nv=G.q(16, 8), nu=G.q(14, 6))


@lod_item('armchair')
def _(G, w, h, d, o): put('armchair', fit=(w + 0.05, 1.1, d + 0.05))


@lod_item('chair')
def _(G, w, h, d, o): put('chair', h=1.0)


@lod_item('relief')
def _(G, w, h, d, o):
    G.bx('hcopper', 0, 0, -0.01, w, h, 0.03, r=0.008)
    if G.hi:
        G.surf('home_relief', lambda u, v: ((u - .5) * w, v * h, 0.008 + 0.004 * np.sin(u * 40) * np.sin(v * 17)), 24, 10, uv=(1, 1))
    else: G.panel('home_relief', 0, h / 2, 0.008, w, h)


@lod_item('sconce')
def _(G, w, h, d, o):
    with G.at(0, 0.1, -0.04, rx=pi / 2, sc=(0.7, 1, 1.2)): G.turn('hbrass', 0, 0, 0, [(0.1, 0), (0.09, 0.012), (0.05, 0.02), (0.02, 0.035)], n=20, smooth=2)
    G.tube('hbrass', spline([(0, 0.1, 0), (0, 0.06, 0.08), (0, 0.1, 0.15), (0, 0.17, 0.16)], G.q(4, 2)), 0.009, n=6)
    G.lathe('hbrass', 0, 0.16, 0.16, [(0.012, 0), (0.025, 0.03), (0.02, 0.04)], n=10)
    G.lathe('hshade', 0, 0.19, 0.16, [(0.1, 0), (0.085, 0.05), (0.06, 0.15)], '#6a9a70', n=20, cap=False)
    G.torus('hbrass', 0, 0.19, 0.16, 0.1, 0.004, n=20, k=4)


surf('hshade', 'fabric', 0.4, k='m', tex='shade', var='home', double=True, emit=0.5, emitc='#b8d8a0', finish={'sss': 0.8, 'weather': 0.1, 'wear': 0})
surf('hshade2', 'fabric', 0.4, '#e0c8a0', k='m', tex='shade', var='home2', double=True, emit=0.8, emitc='#ffd8a8', finish={'sss': 0.8, 'weather': 0.1, 'wear': 0})


@item('rug')
def _(G, w, h, d, o):
    G.flat('home_rug', -w / 2, -d / 2, w / 2, d / 2, 0.012, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], sub=0.5)
    with G.tier('hi'):
        for s in (-1, 1):
            for z in np.arange(-d / 2 + 0.01, d / 2, 0.03): G.flat('cloth', min(s * w / 2, s * (w / 2 + 0.06)), z, max(s * w / 2, s * (w / 2 + 0.06)), z + 0.012, 0.006, '#b8a888')


@lod_item('plant')
def _(G, w, h, d, o): put('plant' if h > 1.2 else 'plant2', h=h, ry=G.r(0, 6))


@lod_item('frame')
def _(G, w, h, d, o):
    a = o.get('art', 0)
    if a in (3, 5): put('art', 0, 0, -0.01, fit=(w + 0.1, h + 0.1, 0))
    else:
        with G.at(0, 0, -0.02): frame(G, w, h, a, 'hbrass' if a % 2 else 'hwood', a % 2 == 0)


@lod_item('sidetable', 'lowtable')
def _(G, w, h, d, o):
    G.bx('hwood', 0, h - 0.035, 0, w, 0.035, d, r=0.012); G.box('hwood', 0, h - 0.16, 0, w - 0.08, 0.125, d - 0.08); legs(G, 'hwood', w, d, h - 0.035, 0.025, turned=True)
    G.box('hwood', 0, 0.15, 0, w - 0.1, 0.02, d - 0.1); knob(G, 0, h - 0.1, d / 2 - 0.04)
    if o.get('top') == 'bowl': put('bowl', -0.15, h, 0, sc=1.8); put('vase1', 0.22, h, 0, h=0.3)
    else: pile(G, -0.2, h, 0, 4); put('succ', 0.25, h, 0.0, sc=1.3); put('elephant', 0.05, h, 0.1, sc=1.3, ry=0.5)
    pile(G, 0.1, 0.17, 0, 3)


@lod_item('chesstable')
def _(G, w, h, d, o):
    G.bx('hwood2', 0, h - 0.04, 0, w, 0.04, d, r=0.012); G.box('hwood2', 0, h - 0.12, 0, w - 0.1, 0.08, d - 0.1); legs(G, 'hwood2', w, d, h - 0.04, 0.025, turned=True)
    G.flat('checker', -0.24, -0.24, 0.24, 0.24, h + 0.003, uv=[(0, 0), (1.6, 0), (1.6, 1.6), (0, 1.6)])
    for i in range(16):
        x, z = (G.rng.randrange(8) - 3.5) * 0.06, (G.rng.randrange(8) - 3.5) * 0.06
        if i % 2: G.rod('chrome', (x, h, z), (x + 0.01, h + 0.07, z), 0.004, n=4); G.ball('chrome', x + 0.01, h + 0.085, z, 0.013, n=8, sz=0.4, sy=1.3)
        else: G.lathe('blackp', x, h, z, [(.018, 0), (.018, .008), (.008, .02), (.007, .04), (.013, .045), (.01, .055), (0, .068)], n=10)


def goblet(G, x, y, z, s=1.0, col='#b87a28'):
    G.lathe('gloss', x, y, z, [(r * s, t * s) for r, t in [(.035, 0), (.034, .005), (.006, .015), (.006, .08), (.03, .1), (.04, .14), (.038, .18), (.034, .18), (.03, .13), (0, .11)]], col, n=14)


def glassware(G, x, y, z, w, n=6):
    for i in range(n):
        px = x - w / 2 + w * (i + .5) / n; c = G.pick(['#b87a28', '#c89838', '#8a5a20', '#a8b0a0', '#7a8a60']); k = G.rng.randrange(4); s = G.r(0.85, 1.2)
        if k == 0: goblet(G, px, y, z, s, c)
        elif k == 1: G.lathe('gloss', px, y, z, [(.04, 0), (.05, .06), (.045, .12), (.015, .16), (.015, .2), (.025, .22), (0, .25)], c, n=14)
        elif k == 2: bowl(G, px, y, z, 0.07, c)
        else: G.turn('porcelain', px, y, z, [(.03, 0), (.05, .08), (.02, .18), (.03, .22)], c, n=14, smooth=2)


def glazed(G, x, y, z, w, h, m='hwood', s=1):
    b = 0.05
    for t in (-1, 1): G.bx(m, x + t * (w / 2 - b / 2), y, z, b, h, 0.025, r=0.006); G.bx(m, x, y + (h - b if t > 0 else 0), z, w - 2 * b, b, 0.025, r=0.006)
    G.box(m, x, y + h / 2, z, w - 2 * b, 0.018, 0.015); G.box(m, x, y + b, z, 0.018, h - 2 * b, 0.015)
    G.panel('glass', x, y + h / 2, z, w - 2 * b, h - 2 * b); knob(G, x + s * (w / 2 - 0.025), y + h * 0.45, z + 0.012)


@lod_item('vitrine')
def _(G, w, h, d, o):
    m = 'hwood'
    G.box(m, 0, 0, -0.02, w - 0.04, 0.1, d - 0.04); G.bx(m, 0, 0.1, 0, w, 0.72, d, r=0.01); G.bx(m, 0, 0.82, 0.01, w + 0.05, 0.035, d + 0.04, r=0.012)
    for i in (-1, 1):
        door(G, i * w / 4, 0.14, d / 2, w / 2 - 0.04, 0.64, None, m, 'l' if i > 0 else 'r', hinge=False)
        G.bx(m, i * w / 4, 0.24, d / 2 + 0.02, w / 2 - 0.22, 0.44, 0.012, r=0.006)
    G.box(m, 0, 0.85, -d / 2 + 0.015, w, h - 0.97, 0.03)
    for s in (-1, 1):
        for t in (-1, 1): G.bx(m, s * (w / 2 - 0.025), 0.85, t * (d / 2 - 0.04), 0.05, h - 0.97, 0.05, r=0.008)
        with G.at(s * (w / 2 - 0.025), 0, 0, ry=s * pi / 2): G.panel('glass', 0, 0.85 + (h - 0.97) / 2, 0, d - 0.1, h - 0.97)
    G.bx(m, 0, h - 0.12, 0, w + 0.04, 0.07, d + 0.02, r=0.015); G.bx(m, 0, h - 0.05, 0.01, w + 0.1, 0.05, d + 0.06, r=0.015)
    for k in range(3):
        y = 0.855 + k * 0.41
        if k: G.box(m, 0, y - 0.022, -0.01, w - 0.08, 0.022, d - 0.08)
        glassware(G, 0, y, -0.02, w - 0.2, 6 if k != 1 else 4)
    for s in (-1, 1): glazed(G, s * (w / 4 - 0.01), 0.87, d / 2 - 0.02, w / 2 - 0.03, h - 1.0, m, -s)


@lod_item('fluted')
def _(G, w, h, d, o):
    """Tall pale cabinet with reeded doors behind the spoon boy."""
    c = '#a89c88'
    G.box('hwood3', 0, 0, 0.1, w, 0.12, 0.24, '#8a7a68')
    G.bx('home_paint', 0, 0.12, 0.12, w, h - 0.5, 0.28, c, r=0.01); G.bx('home_paint', 0, h - 0.38, 0.13, w + 0.04, 0.05, 0.32, c, r=0.012)
    n = int(w / 0.05)
    if G.hi:
        G.surf('home_paint', lambda u, v: ((u - .5) * (w - 0.04), 0.16 + v * (h - 0.58), 0.262 + 0.012 * np.abs(np.sin(u * n * math.pi))), n * 4, 1, c)
    else:
        for i in range(0, n, 2): G.box('home_paint', -w / 2 + (i + .5) * w / n, 0.16, 0.262, 0.035, h - 0.58, 0.012, c, skip='ntb')
    G.box('paint', 0, 0.14, 0.276, 0.008, h - 0.54, 0.004, '#3a2c20')
    for s in (-1, 1): knob(G, s * 0.04, 1.05, 0.27)


@lod_item('legcabinet')
def _(G, w, h, d, o):
    """Teak wall unit on four legs with a cooler beneath."""
    m = 'hwood2'
    for sx in (-1, 1):
        for sz in (-1, 1): G.bx(m, sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.03), 0.045, 1.25, 0.045, r=0.008)
    G.bx(m, 0, 0.82, 0, w, 0.45, d, r=0.01)
    for i in (-1, 1): door(G, i * w / 4, 0.85, d / 2, w / 2 - 0.04, 0.39, None, m, 'l' if i > 0 else 'r', hy=0.2, hinge=False)
    with G.at(0.08, 0, 0.02, ry=0.12):
        G.bx('satin', 0, 0, 0, 0.5, 0.32, 0.34, '#7a8a90', r=0.03); G.bx('satin', 0, 0.32, 0, 0.52, 0.07, 0.36, '#c8ccc8', r=0.025)
        for s in (-1, 1): G.bx('satin', s * 0.26, 0.22, 0, 0.03, 0.03, 0.14, '#c8ccc8', r=0.01)
    G.box(m, 0, 1.27, -d / 2 + 0.01, w, h - 1.27, 0.02)
    for s in (-1, 1): G.bx(m, s * (w / 2 - 0.015), 1.27, -0.08, 0.03, h - 1.27, d - 0.16, r=0.006)
    for k in range(2):
        y = 1.27 + k * 0.33; G.bx(m, 0, y + 0.31, -0.08, w, 0.025, d - 0.16, r=0.006)
        if k: glassware(G, -0.15, y, -0.08, 0.55, 4); put('vase2', 0.3, y, -0.08, h=0.24)
        else: shelf_books(G, -0.12, y, -0.08, 0.68, 0.27); put('candle', 0.34, y, -0.08)


@lod_item('console_tv')
def _(G, w, h, d, o):
    m = 'hwood2'; f = d / 2
    for sx in (-1, 1):
        for sz in (-1, 1): G.lathe('hwood', sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), [(.015, 0), (.03, .25)], n=8)
    G.bx(m, 0, 0.25, -0.01, w, h - 0.25, d - 0.02, r=0.02); G.bx(m, 0, h - 0.01, 0, w + 0.03, 0.03, d + 0.02, r=0.012)
    # bezel around the tube
    O, I = rrect(0.86, 0.68, 0.05, 4, 0, 0.69), rrect(0.72, 0.54, 0.06, 4, 0, 0.69); Z = lambda P, z: np.column_stack([P, np.full(len(P), z)])
    G.loft('satin', [Z(O, f - 0.02), Z(O, f + 0.03), Z(rrect(0.84, 0.66, 0.05, 4, 0, 0.69), f + 0.035)], '#3a342c'); G.loft('satin', [Z(rrect(0.84, 0.66, 0.05, 4, 0, 0.69), f + 0.035), Z(I, f + 0.005)], '#5a5246')
    G.panel('rubber', 0, 0.69, f - 0.012, 0.8, 0.62)
    for s in (-1, 1):
        G.box('cloth', s * 0.535, 0.36, f - 0.015, 0.17, 0.42 if s > 0 else 0.66, 0.01, '#6a5c48')
        for i in range(G.q(6, 3)): G.box(m, s * 0.535 - 0.075 + i * 0.15 / (G.q(6, 3) - 1), 0.36, f - 0.008, 0.01, 0.42 if s > 0 else 0.66, 0.01)
    G.box('halu', 0.535, 0.8, f - 0.015, 0.17, 0.22, 0.01)
    for k in range(2):
        with G.at(0.535, 0.96 - k * 0.1, f - 0.01, rx=pi / 2): G.lathe('blackp', 0, 0, 0, [(0.035, 0), (0.032, 0.025), (0.02, 0.03), (0, 0.03)], n=16, cap=False)
    with G.at(-0.3, h + 0.02, 0, ry=0.1):
        G.bx('blackp', 0, 0, 0, 0.42, 0.08, 0.28, r=0.008); G.box('halu', -0.05, 0.03, 0.14, 0.2, 0.025, 0.004); G.panel('lcd', 0.13, 0.045, 0.142, 0.08, 0.02)
    put('vase2', 0.38, h + 0.02, -0.05, h=0.22, col='#c8b8a0'); pile(G, 0.1, h + 0.02, 0.05, 2, 0.8)


@lod_item('ottoman')
def _(G, w, h, d, o):
    r = w / 2; n = G.q(32, 16)
    with craft.warp(G, craft.dent(0.008, 0.2, 4)):
        G.turn('home_velvet', 0, 0.03, 0, [(r * .9, 0), (r, .06), (r * 1.02, h * .5), (r * .98, h - .1), (r * .85, h - .04), (r * .4, h - .02), (0, h - .05)], '#a08c78', n=n, smooth=G.q(3, 1))
    G.torus('home_velvet', 0, h - 0.07, 0, r * 0.985, 0.01, '#7a6a58', n=n, k=5); G.cyl('hwood', 0, 0, 0, r * 0.85, 0.04, n=16)


def lampshade(G, x, y, z, r0, r1, h, m='hshade2'):
    n = G.q(28, 14); G.lathe(m, x, y, z, [(r0, 0), ((r0 + r1) / 2 * 0.97, h / 2), (r1, h)], n=n, cap=False)
    G.torus('hbrass', x, y, z, r0, 0.005, n=n, k=4); G.torus('hbrass', x, y + h, z, r1, 0.005, n=n, k=4)


@lod_item('floorlamp')
def _(G, w, h, d, o):
    G.turn('hbrass', 0, 0, 0, [(.16, 0), (.15, .025), (.06, .05), (.03, .1), (.014, .16)], n=20, smooth=2)
    G.cyl('hbrass', 0, 0.15, 0, 0.012, h - 0.4, n=8); G.ball('hbrass', 0, 0.8, 0, 0.025, n=8)
    lampshade(G, 0, h - 0.36, 0, 0.24, 0.15, 0.32)
    if G.hi: G.lathe('cloth', 0, h - 0.41, 0, [(0.245, 0), (0.24, 0.05)], '#a88a58', n=28, cap=False)


@lod_item('bookcase')
def _(G, w, h, d, o):
    m = 'hwood'
    for s in (-1, 1): G.bx(m, s * (w / 2 - 0.015), 0, 0, 0.03, h, d, r=0.006)
    G.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02, 0.6); G.bx(m, 0, h, 0.01, w + 0.04, 0.03, d + 0.02, r=0.01); G.box(m, 0, 0, 0, w, 0.08, d)
    n = max(2, round(h / 0.42))
    for j in range(n):
        y = 0.08 + j * (h - 0.08) / n
        if j: G.box(m, 0, y - 0.025, 0, w - 0.05, 0.025, d - 0.02)
        if j == 1: shelf_books(G, -w * 0.18, y, 0.03, w * 0.55, 0.3); put('clock', w * 0.28, y, 0.03, sc=0.8)
        else: shelf_books(G, 0, y, 0.03, w - 0.08, min(0.3, (h - 0.08) / n - 0.06))
    put('vase3', -0.3, h + 0.03, 0, h=0.26); put('candle', 0.3, h + 0.03, 0); put('candle', 0.4, h + 0.03, 0.05, sc=0.8)


@lod_item('knots')
def _(G, w, h, d, o):
    for i in range(7):
        b = G.r(0.6, 1.3); ph = G.r(0, 6)
        with G.at(G.r(-w / 2, w / 2), 0.012, G.r(-d / 2, d / 2), ry=G.r(0, 6.28)):
            t = np.linspace(0, 1, G.q(20, 8)); P_ = np.stack([0.05 * np.cos(t * 7 * b + ph) + t * 0.06, 0.012 + 0.012 * np.sin(t * 9 + ph), 0.05 * np.sin(t * 7 * b + ph)], 1)
            G.sweep('chrome', circle(0.007, 6, 0.0025), P_, scale=lambda u: 1.3 - 0.7 * u)
            e = P_[-1]; G.lathe('chrome', e[0], e[1] - 0.005, e[2], [(0, 0), (0.015, 0.004), (0.022, 0.012)], n=10, cap=False); G.lathe('chrome', e[0], e[1] - 0.005, e[2], [(0.022, 0.012), (0.015, 0.005), (0, 0.001)], n=10, cap=False)


@lod_item('toys')
def _(G, w, h, d, o):
    cols = ['#a8483a', '#4a6a98', '#c8a048', '#5a8a5a', '#c8b898']
    for i in range(12):
        with G.at(G.r(-w / 2, w / 2), 0.012, G.r(-d / 2, d / 2), ry=G.r(0, 3)): G.bx('satin', 0, 0, 0, 0.06, 0.06, 0.06, cols[i % 5], r=0.006)
    for i in range(5): G.torus('satin', 0.3, 0.03 + i * 0.03, -0.2, 0.07 - i * 0.01, 0.016, cols[i], n=16)
    G.cyl('hwood3', 0.3, 0.012, -0.2, 0.01, 0.2, n=6)
    G.ball('satin', -0.4, 0.1, 0.25, 0.09, '#a8483a', n=16)
    # an open picture book and crayons
    with G.at(0.1, 0.014, 0.25, ry=0.5):
        for s in (-1, 1):
            with G.at(rz=s * 0.08): G.quad(SH, (min(0, s * .2), 0.01, .14), (max(0, s * .2), 0.01, .14), (max(0, s * .2), 0.01, -.14), (min(0, s * .2), 0.01, -.14), None, quad_uv('draw1' if s > 0 else 'note0'))
    for i in range(6):
        with G.at(-0.15 + i * 0.03, 0.02, 0.1 + G.r(-.05, .05), ry=G.r(0, 3), rz=pi / 2): G.cyl('satin', 0, 0, 0, 0.006, 0.09, cols[i % 5], n=5)


@lod_item('bench')
def _(G, w, h, d, o):
    G.bx('hwood', 0, h - 0.06, 0, w, 0.04, d, r=0.01); legs(G, 'hwood', w, d, h - 0.06, 0.03, turned=True)
    G.soft('home_velvet', 0, h - 0.025, 0, w - 0.08, 0.06, d - 0.05, '#7a4a3a', r=0.025, puff=0.01); G.box('hwood', 0, 0.12, 0, w - 0.1, 0.03, 0.03)
    G.box('hwood', 0, h - 0.13, d / 2 - 0.05, w - 0.1, 0.07, 0.02)


@lod_item('sunclock')
def _(G, w, h, d, o):
    with G.at(0, h / 2, 0):
        with G.at(rx=pi / 2): G.lathe('hbrass', 0, 0, 0, [(0.15, 0), (0.15, 0.03), (0.13, 0.045), (0.12, 0.04)], n=28, cap=False)
        disc(G, SH, 'clock', 0, 0, 0.04, 0.122)
        for i in range(G.q(32, 16)):
            a = i / G.q(32, 16) * math.tau; L = w / 2 * (1 if i % 2 else 0.72); G.tube('hbrass', [(math.cos(a) * .14, math.sin(a) * .14, 0.01), (math.cos(a) * L, math.sin(a) * L, 0.01)], [0.008, 0.002], n=4, cap=False)
