"""Homes: seating, tables, storage, lamps, books and tabletop clutter."""
import math, random
import numpy as np
from ..props import prop, scan, variant as V
from .. import geo, mat as M, kitbash as K, model
from ..geo import PI, TAU, T, Rx, Ry, Rz, xf


def S(id, src, role, tris=4000, res=1024, era='period midcentury modern', **k):
    scan(id, 'polyhaven:' + src, theme=k.pop('theme', 'domestic'), role=role, era=era, tris=tris, res=res, **k)


S('armchair_leather', 'mid_century_lounge_chair', 'seat', 6000, 1024, 'midcentury modern', tags='armchair leather', themes='library office', name='Leather lounge chair')
S('armchair_classic', 'ArmChair_01', 'seat', 5000, 1024, 'period', tags='armchair', themes='library throne', name='Upholstered armchair')
S('sofa_leather', 'sofa_02', 'sofa', 3000, 1024, 'period midcentury modern', tags='leather chesterfield', themes='library office', name='Leather chesterfield sofa')
S('table_side_round', 'side_table_tall_01', 'side_table', 2500, 512, 'period midcentury', tags='wood round', themes='library', name='Round side table')
S('shelf_worn', 'wooden_bookshelf_worn', 'shelf', 4000, 1024, 'period midcentury', tags='wood', themes='library tavern', name='Worn bookshelf')
S('plant_potted', 'potted_plant_02', 'plant', 9000, 1024, 'any', tags='plant', themes='office', foliage=True, name='Potted plant')
S('plant_small', 'potted_plant_04', 'plant', 2500, 512, 'any', tags='plant_small succulent', themes='office', mount='surface', name='Small succulent')
S('vase_ceramic', 'ceramic_vase_01', 'vessel', 1500, 512, 'any', tags='vase ornament', mount='surface', name='Ceramic vase')
S('clock_mantel', 'mantel_clock_01', 'clutter', 3000, 512, 'period midcentury', tags='clock ornament', themes='library', mount='surface', name='Mantel clock')
S('basket_wicker', 'wicker_basket_02', 'container', 3000, 512, 'any', tags='basket', themes='market tavern', drop='lid', name='Wicker basket')
S('pillows_throw', 'throw_pillows_01', 'clutter', 3000, 512, 'midcentury modern', tags='pillow', mount='surface', manual=True, sat=0.6, name='Throw pillows')

WALNUT = lambda **k: M.wood('#5e3d26', 0.42, tex='walnut', **k)
OAK = lambda **k: M.wood('#8a6440', 0.5, tex='oak', **k)


@prop('bookcase_walnut', role='shelf', era='period midcentury', tags='wood bookcase', themes='library', res=2048, name='Walnut bookcase')
def bookcase(g):
    w, h, d = 1.2, 2.2, 0.36; m = WALNUT()
    g.box(m, -w / 2, 0.08, -d / 2, w / 2, 0.1, d / 2)
    g.box(m, -w / 2 + 0.01, 0, -d / 2, w / 2 - 0.01, 0.08, d / 2 - 0.02, bev=0.004)
    for s in (-1, 1):
        g.box(m, s * w / 2 - (0.03 if s > 0 else 0), 0.08, -d / 2, s * w / 2 + (0.03 if s < 0 else 0), h - 0.1, d / 2, bev=0.004)
        for k in (-1, 0, 1): g.box(m, s * (w / 2 - 0.015) + k * 0.009 - 0.003, 0.2, d / 2, s * (w / 2 - 0.015) + k * 0.009 + 0.003, h - 0.2, d / 2 + 0.005, bev=0.002)
    for i in range(6):   # back boards
        x = -w / 2 + 0.03 + i * (w - 0.06) / 6; g.box(m.shade(0.8), x + 0.001, 0.1, -d / 2, x + (w - 0.06) / 6 - 0.001, h - 0.1, -d / 2 + 0.012, bev=0.002)
    ys = [0.1, 0.52, 0.92, 1.3, 1.68, h - 0.1]
    for a, b in zip(ys[:-1], ys[1:]):
        if a > 0.1: g.box(m, -w / 2 + 0.03, a - 0.025, -d / 2 + 0.012, w / 2 - 0.03, a, d / 2 - 0.005, bev=0.004)
        g.top(-w / 2 + 0.04, -d / 2 + 0.03, w / 2 - 0.04, d / 2 - 0.02, a, b - a - 0.03)
    g.box(m, -w / 2, h - 0.1, -d / 2, w / 2, h - 0.03, d / 2 + 0.01, bev=0.004)
    K.moulding(g, m, w, d + 0.01, h - 0.1, [(0, 0), (0.012, 0.005), (0.015, 0.02), (0.03, 0.04), (0.045, 0.06), (0.05, 0.065), (0.05, 0.09), (0, 0.1)], z=0.005)
    g.box(m, -w / 2 - 0.05, h - 0.02, -d / 2 - 0.05, w / 2 + 0.05, h, d / 2 + 0.06, bev=0.005)


@prop('table_coffee_oak', role='coffee_table', era='midcentury modern period', tags='wood', themes='office library', name='Oak coffee table')
def coffee_table(g):
    m = OAK(); w, d, h = 1.15, 0.6, 0.42
    K.slabtop(g, m, w, d, 0.035, h - 0.035, 0.012, 0.06)
    for sx in (-1, 1):
        for sz in (-1, 1):
            with g.at(sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.1)): K.leg(g, m, 0, 0, h - 0.035, 0.025, 'taper')
    g.box(m, -w / 2 + 0.12, h - 0.1, -d / 2 + 0.09, w / 2 - 0.12, h - 0.035, -d / 2 + 0.11); g.box(m, -w / 2 + 0.12, h - 0.1, d / 2 - 0.11, w / 2 - 0.12, h - 0.035, d / 2 - 0.09)
    for s in (-1, 1): g.box(m, s * (w / 2 - 0.12) - 0.01, h - 0.1, -d / 2 + 0.1, s * (w / 2 - 0.12) + 0.01, h - 0.035, d / 2 - 0.1)
    for i in range(7):
        z = -0.18 + i * 0.06; g.box(m, -w / 2 + 0.12, 0.12, z - 0.025, w / 2 - 0.12, 0.135, z + 0.025, bev=0.003)
    for s in (-1, 1): g.box(m, s * (w / 2 - 0.12) - 0.012, 0.1, -0.2, s * (w / 2 - 0.12) + 0.012, 0.12, 0.2)
    g.top(-w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.04, h)


@prop('desk_writing', role='desk', era='period midcentury', tags='wood', themes='library office', res=2048, name='Writing desk')
def desk(g):
    m = WALNUT(); b = M.brass(); w, d, h = 1.4, 0.7, 0.76
    K.slabtop(g, m, w, d, 0.035, h - 0.035, 0.012, 0.015)
    g.box(M.leather('#2c3a2e', 0.55), -0.5, h - 0.001, -0.24, 0.5, h + 0.001, 0.26, bev=0)
    # pedestal on the right, legs on the left
    px0, px1 = w / 2 - 0.48, w / 2 - 0.04
    g.box(m, px0, 0.1, -d / 2 + 0.04, px1, h - 0.035, d / 2 - 0.05)
    for i, (a, c) in enumerate(((0.12, 0.36), (0.37, 0.55), (0.56, 0.71))):
        g.box(m, px0 + 0.015, a, d / 2 - 0.05, px1 - 0.015, c, d / 2 - 0.03, bev=0.005); K.pull(g, b, (px0 + px1) / 2, (a + c) / 2, d / 2 - 0.03, 0.1, 0.022, 0.005)
    g.box(m, -w / 2 + 0.06, h - 0.15, -d / 2 + 0.05, px0, h - 0.035, d / 2 - 0.06)
    g.box(m, -w / 2 + 0.12, h - 0.14, d / 2 - 0.06, px0 - 0.04, h - 0.05, d / 2 - 0.045, bev=0.004)
    for x in (-0.4, 0.0): K.knob(g, b, x, h - 0.095, d / 2 - 0.045, 0.012)
    for z in (-1, 1):
        K.leg(g, m, -w / 2 + 0.08, z * (d / 2 - 0.08), h - 0.035, 0.032, 'turned', block=0.16)
        for x in (px0 + 0.05, px1 - 0.05): K.leg(g, m, x, z * (d / 2 - 0.1), 0.1, 0.04, 'bun')
    g.box(m, -w / 2 + 0.08, 0.3, -d / 2 + 0.06, px0, h - 0.15, -d / 2 + 0.08)
    g.top(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, h + 0.001)
    g.socket('use', -0.2, 0, d / 2 + 0.3, fwd=(0, 0, -1))


@prop('chair_dining', role='seat', era='period midcentury', tags='chair wood', themes='library tavern', name='Wooden side chair')
def chair(g):
    m = WALNUT(wear=0.4); sh = 0.45
    K.slabtop(g, m, 0.44, 0.42, 0.03, sh - 0.03, 0.01, 0.04)
    g.add(M.leather('#5a2e22', 0.5), K.soft(0.38, 0.04, 0.36, 0.018, 0.3), T(0, sh + 0.015, 0.01))
    for s in (-1, 1):
        K.leg(g, m, s * 0.18, 0.17, sh - 0.03, 0.02, 'turned')
        g.tube(m, geo.spline([(s * 0.18, 0, -0.22), (s * 0.18, sh, -0.18), (s * 0.19, 0.92, -0.24)], 6), 0.018, 8)
        g.rod(m, (s * 0.18, 0.16, -0.2), (s * 0.18, 0.16, 0.17), 0.01)
    g.rod(m, (-0.18, 0.2, 0.17), (0.18, 0.2, 0.17), 0.01)
    arc = [(x, 0, -0.235 - 0.03 * (1 - (x / 0.2) ** 2)) for x in np.linspace(-0.2, 0.2, 9)]
    g.sweep(m, geo.rrect(0.022, 0.09, 0.008, 2), [(x, 0.87, z) for x, _, z in arc], closed=True)
    g.sweep(m, geo.rrect(0.02, 0.03, 0.006, 2), [(x, 0.6, z + 0.03) for x, _, z in arc], closed=True)
    for x in (-0.1, -0.035, 0.035, 0.1):
        z = -0.235 - 0.03 * (1 - (x / 0.2) ** 2); g.rod(m, (x, 0.6, z + 0.03), (x, 0.84, z + 0.005), 0.008)
    g.socket('seat', 0, sh + 0.03, 0.03)


def _shade(g, y, r0, r1, h, col='#d8c8a8', e=1.6):
    """Fabric lampshade glowing from within."""
    n = 48; a = np.linspace(0, TAU, n + 1); pleat = 1 + 0.015 * np.cos(a * 24)
    P = np.stack([np.c_[np.sin(a) * r * pleat, np.full(n + 1, y + t * h), np.cos(a) * r * pleat] for r, t in ((r0, 0), ((r0 + r1) / 2, 0.5), (r1, 1))])
    sh = geo.grid(P); v = (sh.P[:, 1] - y) / h; sh.C = np.repeat((0.75 + 0.35 * np.sin(v * PI))[:, None], 3, 1)
    g.add(M.cloth(col, 0.9, glow='#ffb870', glow_e=e, two=True, dust=0), sh)
    for r, t in ((r0, 0), (r1, 1)): g.torus(M.cloth('#8a7a60'), 0, y + t * h, 0, r, 0.004, 48, 5)


@prop('lamp_table', role='lamp', era='period midcentury modern', tags='ceramic', themes='library', mount='surface', res=512, name='Ceramic table lamp')
def lamp_table(g):
    K.solid(g, M.ceramic('#3e5a5c', 0.2), 0, 0.02, 0, [(0.05, 0), (0.09, 0.05), (0.1, 0.12), (0.07, 0.2), (0.03, 0.26), (0.025, 0.3)])
    b = M.brass(); g.cyl(b, 0, 0, 0, 0.06, 0.025, 24, bev=0.005); g.cyl(b, 0, 0.31, 0, 0.012, 0.1, 10)
    g.ball(M.glow('#ffd0a0', 8), 0, 0.43, 0, 0.03, 12)
    _shade(g, 0.34, 0.17, 0.11, 0.22)
    g.light('point', (0, 0.45, 0), 2700, 3.0, radius=0.12, range=8); g.socket('light', 0, 0.45, 0)


@prop('lamp_floor', role='lamp_floor', era='period midcentury modern', tags='brass', themes='library office', name='Brass floor lamp')
def lamp_floor(g):
    b = M.brass(rough=0.35)
    K.solid(g, b, 0, 0, 0, [(0.15, 0), (0.15, 0.015), (0.1, 0.03), (0.03, 0.06), (0.015, 0.1)], k=3)
    g.cyl(b, 0, 0.1, 0, 0.011, 1.3, 10)
    for y in (0.5, 1.0): g.ball(b, 0, y, 0, 0.018, 10)
    g.ball(M.glow('#ffd0a0', 8), 0, 1.42, 0, 0.035, 12)
    _shade(g, 1.3, 0.24, 0.17, 0.3)
    g.light('point', (0, 1.45, 0), 2700, 6.0, radius=0.15, range=10); g.socket('light', 0, 1.45, 0)


@prop('lamp_pendant', role='lamp_ceiling', era='midcentury modern', mount='ceiling', themes='office tavern', res=512, name='Enamel pendant lamp')
def pendant(g):
    g.cyl(M.brass(), 0, -0.03, 0, 0.05, 0.03, 16); g.rod(M.rubber(), (0, -0.03, 0), (0, -0.5, 0), 0.004, 5)
    g.cyl(M.brass(), 0, -0.56, 0, 0.025, 0.07, 12)
    pr = geo.spline([(0.2, -0.72), (0.18, -0.66), (0.1, -0.6), (0.03, -0.56)], 4)
    g.lathe(M.paint('#2f4a44', 0.3, 0.2), 0, 0, 0, [tuple(p) for p in pr], 32, angle=70)
    g.lathe(M.ceramic('#e8e0d0', glow='#ffc890', glow_e=1.5), 0, 0, 0, [(p[0] - 0.004, p[1]) for p in pr], 32, inside=True, angle=70)
    g.ball(M.glow('#ffd8a8', 10), 0, -0.66, 0, 0.04, 12)
    g.light('spot', (0, -0.74, 0), 2800, 14, dir=(0, -1, 0), angle=1.1, penumbra=0.6, radius=0.06); g.light('point', (0, -0.8, 0), 2800, 2, radius=0.1, shadow=False)


def _frame(g, art, w, h, kind):
    if kind == 'gilt': m, t, d, pr = M.gold(rough=0.35), 0.07, 0.045, K.FRAME
    elif kind == 'wood': m, t, d, pr = WALNUT(), 0.045, 0.03, K.FRAME
    else: m, t, d, pr = M.painted_wood('#232323', 0.5, 0.15), 0.025, 0.03, K.FRAME_FLAT
    K.frame(g, m, 0, 0, w, h, t, d)
    g.box(M.paper('#6a5a48'), -w / 2, -h / 2, 0, w / 2, h / 2, 0.008, bev=0)
    mat_ = 0.07 if kind == 'black' else 0
    if mat_: g.box(M.paper('#d8d2c4'), -w / 2, -h / 2, 0.008, w / 2, h / 2, 0.014, bev=0)
    g.panel(M.image('art:' + art, 0.5, dirt=0.05), 0, 0, 0.016 if mat_ else 0.012, w - 2 * mat_, h - 2 * mat_)


V('painting_landscape', _frame, 'painting0', 0.8, 0.62, 'gilt', role='art', era='period classical midcentury', themes='library throne', mount='wall', tags='painting', name='Landscape in a gilt frame')
V('painting_still_life', _frame, 'painting1', 0.5, 0.6, 'wood', role='art', era='period midcentury', themes='library tavern', mount='wall', tags='painting', name='Still life painting')
V('print_botanical', _frame, 'painting2', 0.45, 0.55, 'black', role='art', era='period midcentury modern', themes='office', mount='wall', tags='print', res=512, name='Botanical print')
V('painting_abstract', _frame, 'painting3', 0.9, 0.7, 'black', role='art', era='midcentury modern', themes='office', mount='wall', tags='painting', name='Abstract painting')


def rug(g, art, w, d, fringe=True):
    n = 24; u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, int(n * d / w) + 1 if d < w else 49))
    x, z = (u - 0.5) * w, (0.5 - v) * d
    y = 0.012 + (geo.fbm(np.stack([x * 1.5, z * 1.5, x * 0], -1), 2, 4) - 0.5) * 0.008
    m = M.image('art:' + art, 0.93, dirt=0.1, **{'as': 'cloth'})
    g.add(m, geo.grid(np.stack([x, y, z], -1), np.stack([u, v], -1)))
    edge = M.cloth('#5a2a24', tex='carpet')
    g.box(edge, -w / 2, 0, -d / 2, w / 2, 0.008, d / 2, bev=0.003)
    if fringe:
        f = M.cutout('art:fringe', 0.95)
        for s in (-1, 1):
            q = geo.quad((s * w / 2, 0.006, -s * d / 2), (0, 0, s * d), (s * 0.07, -0.004, 0), uv=(0, 1, d / 0.5, 0)); g.add(f, q)


V('rug_persian', rug, 'rug', 2.8, 2.1, role='rug', era='period midcentury modern classical', themes='library throne', res=2048, solid=False, dust=0, name='Persian rug')


def _books(g, length, seed, old=False, hmax=0.27):
    K.book_row(g, length, random.Random(seed), hmax, 0.2, old)


for i, L in enumerate((0.32, 0.45, 0.24)):
    V(f'books_row_{i + 1}', _books, L, 10 + i, role='book', era='period midcentury modern', tags='books', themes='library office', mount='surface', res=512, weight=3, name='Row of books')


def _stack(g, n, seed, old=False, y=0.0):
    from ..art import BOOKC
    R = random.Random(seed)
    for i in range(n):
        t = R.uniform(0.025, 0.05); h = R.uniform(0.2, 0.27) * (1 - i * 0.02); w = h * 0.68
        c = M.leather(R.choice(BOOKC[:6]), 0.55) if old else M.cloth(R.choice(BOOKC), 0.7)
        K.book_flat(g, w, h, t, R.randrange(16), c, old, R.uniform(-0.01, 0.01), y, R.uniform(-0.01, 0.01), R.uniform(-0.25, 0.25)); y += t


V('books_stack', _stack, 3, 4, role='book', era='period midcentury modern', tags='books', themes='library office', mount='surface', res=512, name='Stack of books')
V('books_pile', _stack, 9, 5, role='book', era='period midcentury modern', tags='bookstack', themes='library', mount='floor', res=1024, name='Pile of books')
V('book_single', _stack, 1, 8, role='book', era='any', themes='library office', mount='surface', res=256, hold='book', sockets={'grip': [0, 0.02, 0]}, name='Hardback book')


def open_book(g, old=False):
    c = M.leather('#4a2418') if old else M.cloth('#2e3e4e'); pg = M.image('art:page_tome' if old else 'art:page_print', 0.85)
    W, D = (0.2, 0.28) if old else (0.15, 0.23)
    for s in (-1, 1):
        g.box(c, 0, 0, -D / 2 - 0.005, s * (W + 0.006), 0.005, D / 2 + 0.005, bev=0.001)
        u, v = np.meshgrid(np.linspace(0, 1, 10), np.linspace(0, 1, 3))
        y = 0.012 + 0.022 * np.sin(np.minimum(u * 1.6, 1) * PI / 2) ** 0.7 - 0.006 * u
        P = np.stack([s * u * W, y, (0.5 - v) * D], -1); UV = np.stack([u if s > 0 else 1 - u, v], -1)
        g.add(pg, geo.grid(P, UV, flip=s < 0))
        paper = M.paper('#cfc4a8')
        for zz in (-1, 1):
            Q = np.stack([np.c_[s * u[0] * W, np.full(10, 0.005), np.full(10, zz * D / 2)], np.c_[s * u[0] * W, y[0], np.full(10, zz * D / 2)]])
            g.add(paper, geo.grid(Q, flip=(s * zz) < 0))
        g.box(paper, s * (W - 0.002), 0.005, -D / 2, s * W, y[0, -1], D / 2, bev=0)


V('book_open', open_book, False, role='book', era='period midcentury modern', themes='library', mount='surface', res=512, name='Open book')


@prop('mug_ceramic', role='vessel', era='midcentury modern', tags='mug cup', themes='office lab', mount='surface', res=256, hold='cup', name='Ceramic mug')
def mug(g):
    m = M.ceramic('#b8b0a0', 0.25)
    K.vessel(g, m, 0, 0, 0, [(0.036, 0), (0.04, 0.01), (0.041, 0.095)], 24, 0.004)
    g.add(M.flat('#1e100a', 0.1), geo.disc(0.037, 20), T(0, 0.075, 0))
    g.tube(m, geo.spline([(0.038, 0.078, 0), (0.068, 0.075, 0), (0.07, 0.045, 0), (0.038, 0.025, 0)], 5), 0.006, 8)
    g.socket('grip', 0.068, 0.055, 0, fwd=(-1, 0, 0))


@prop('papers_loose', role='paper', era='period midcentury modern', themes='office library lab', mount='surface', res=512, name='Loose papers')
def papers(g):
    R = random.Random(3)
    for i, k in enumerate(('typed', 'notes', 'print')): K.sheet(g, M.image(f'art:page:{k}|{i}', 0.85), 0.21, 0.297, R.uniform(-0.04, 0.04), i * 0.002, R.uniform(-0.03, 0.03), R.uniform(-0.4, 0.4), 0.004, seed=i)
    with g.at(0.03, 0.014, 0.02, 0.7): g.cyl(M.plastic('#1c2a4a', 0.3), -0.07, 0, 0, 0.005, 0.14, 8, axis='x'); g.cyl(M.gold(), 0.07, 0, 0, 0.005, 0.015, 8, r2=0.001, axis='x')


@prop('sideboard_walnut', role='cabinet', era='midcentury period', tags='sideboard wood', themes='library', res=2048, name='Walnut sideboard')
def sideboard(g):
    m = WALNUT(); w, h, d = 1.6, 0.8, 0.45; b = M.brass()
    K.legs4(g, m, w, d, 0.2, 0.025, 0.08, kind='taper')
    g.box(m, -w / 2, 0.2, -d / 2, w / 2, h - 0.03, d / 2 - 0.02, bev=0.005)
    K.slabtop(g, m, w + 0.02, d + 0.01, 0.03, h - 0.03, 0.008, 0.01)
    for i in range(4):
        x0 = -w / 2 + 0.01 + i * (w - 0.02) / 4; x1 = x0 + (w - 0.02) / 4 - 0.006
        g.box(m, x0, 0.215, d / 2 - 0.02, x1, h - 0.045, d / 2, bev=0.004)
        for k in range(9): xx = x0 + 0.03 + k * (x1 - x0 - 0.06) / 8; g.detail(m, geo.cbox(0.012, h - 0.36, 0.006, 0.002).move(xx, (0.215 + h - 0.045) / 2, d / 2 + 0.001))
        K.pull(g, b, x1 - 0.04 if i % 2 == 0 else x0 + 0.04, 0.55, d / 2, 0.14, 0.025, 0.005, vertical=True)
    g.top(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, h)


@prop('radiator_iron', role='fixture', era='period midcentury', tags='radiator', themes='office', place='wall', manual=True, tris=5000, name='Cast iron radiator')
def radiator(g):
    m = M.paint('#b8b2a4', 0.5, 0.3); n = 14
    for i in range(n):
        x = (i - (n - 1) / 2) * 0.065
        for z in (-0.05, 0.05): g.add(m, geo.rbox(0.045, 0.56, 0.07, 0.02, 1), T(x, 0.42, z))
        for y in (0.16, 0.68): g.add(m, geo.rbox(0.05, 0.07, 0.17, 0.02, 1), T(x, y, 0))
        if i in (0, n - 1): g.box(m, x - 0.02, 0, -0.07, x + 0.02, 0.14, 0.07, bev=0.008)
    for y in (0.16, 0.68): g.cyl(m, -n * 0.0325, y, 0, 0.025, n * 0.065, 10, axis='x')
    g.pipe(M.brass(), [(n * 0.0325, 0.16, 0), (n * 0.0325 + 0.08, 0.16, 0), (n * 0.0325 + 0.08, 0, 0)], 0.014)
    g.cyl(M.iron(), n * 0.0325 + 0.08, 0.16, 0, 0.008, 0.08, 8); g.cyl(M.wood('#3a2a20'), n * 0.0325 + 0.08, 0.24, 0, 0.03, 0.02, 12, bev=0.005)
