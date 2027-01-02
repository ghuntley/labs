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
S('sofa_leather', 'sofa_02', 'sofa', 3000, 1024, 'period midcentury modern', tags='leather chesterfield', themes='library office', scale=1.12, gain=1.6, tint='#ffd8c0', name='Leather chesterfield sofa')
S('sofa_classic', 'sofa_03', 'sofa', 7000, 1024, 'period', tags='upholstered', themes='library', scale=0.85, sat=0.85, gain=1.7, rough=0.8, name='Upholstered parlour sofa')
S('ottoman_leather', 'Ottoman_01', 'bench', 3000, 512, 'period midcentury modern', tags='ottoman leather', themes='library', scale=0.8, gain=1.8, tint='#ffd0b0', rough=0.5, name='Leather ottoman')
S('plant_tall', 'potted_plant_01', 'plant', 10000, 1024, 'any', tags='plant', themes='office', foliage=True, drop='pebbles', name='Tall potted plant')
S('teapot_china', 'tea_set_01', 'vessel', 2500, 512, 'period midcentury', tags='teapot', mount='surface', only='teapot', name='China teapot')
S('photo_frame', 'standing_picture_frame_01', 'clutter', 800, 512, 'period midcentury modern', tags='photo ornament', mount='surface', yaw=-90, glass=False, name='Standing photo frame')
S('suitcase_vintage', 'vintage_suitcase', 'bag', 3000, 512, 'period midcentury', tags='bag suitcase', only='_01_', sat=0.7, name='Vintage suitcase')
S('bowl_wooden', 'wooden_bowl_01', 'vessel', 1200, 512, 'any', tags='bowl', themes='tavern market', mount='surface', name='Wooden bowl')
S('vase_porcelain', 'antique_ceramic_vase_01', 'vessel', 2000, 512, 'period classical', tags='vase ornament', themes='library throne', mount='surface', height=0.34, sat=0.7, name='Porcelain vase')
S('bust_marble', 'marble_bust_01', 'clutter', 4000, 512, 'classical period', tags='bust ornament statue', themes='library throne', mount='surface', height=0.4, name='Marble bust')
S('figurine_horse', 'horse_statue_01', 'clutter', 3000, 512, 'classical period midcentury', tags='ornament figurine', themes='library', mount='surface', name='Horse figurine')
S('vase_brass', 'brass_vase_01', 'vessel', 2000, 512, 'period classical ancient', tags='vase urn ornament', themes='library throne temple', mount='surface', height=0.36, name='Brass vase')
S('table_side_round', 'side_table_tall_01', 'side_table', 2500, 512, 'period midcentury', tags='wood round', themes='library', name='Round side table')
S('shelf_worn', 'wooden_bookshelf_worn', 'shelf', 4000, 1024, 'period midcentury', tags='wood', themes='library tavern', name='Worn bookshelf')
S('plant_potted', 'potted_plant_02', 'plant', 9000, 1024, 'any', tags='plant', themes='office', foliage=True, gain=0.85, name='Potted plant')
S('plant_small', 'potted_plant_04', 'plant', 2500, 512, 'any', tags='plant_small succulent', themes='office', mount='surface', name='Small succulent')
S('vase_ceramic', 'ceramic_vase_01', 'vessel', 1500, 512, 'any', tags='vase ornament', mount='surface', name='Ceramic vase')
S('clock_mantel', 'mantel_clock_01', 'clutter', 3000, 512, 'period midcentury', tags='clock ornament', themes='library', mount='surface', name='Mantel clock')
S('basket_wicker', 'wicker_basket_02', 'container', 3000, 512, 'any', tags='basket', themes='market tavern', drop='lid', name='Wicker basket')

WALNUT = lambda **k: M.wood('#5e3c26', 0.45, **{'tex': 'figured', 'con': 0.9, **k})
OAK = lambda **k: M.wood('#8a6440', 0.5, tex='oak', **k)


@prop('bookcase_walnut', role='shelf', era='period midcentury', tags='wood bookcase', themes='library', res=1024, name='Walnut bookcase')
def bookcase(g):
    """A library bookcase: moulded plinth, reeded pilasters, a dentilled cornice and nosed shelves."""
    w, h, d = 1.2, 2.2, 0.36; m = WALNUT(); t = 0.035; zf = d / 2
    # plinth
    g.box(m, -w / 2 - 0.015, 0, -d / 2, w / 2 + 0.015, 0.09, zf + 0.015, bev=0.004)
    K.moulding(g, m, w, d, 0.09, [(0.015, 0)] + [(0.015 - a, b) for a, b in K.ogee(0.015, 0.03, 4)[1:]], back=False)
    g.box(m, -w / 2, 0.09, -d / 2, w / 2, 0.12, zf, bev=0)
    top = h - 0.16
    for s in (-1, 1):
        x0, x1 = sorted((s * w / 2, s * (w / 2 - t)))
        g.box(m, x0, 0.12, -d / 2, x1, top, zf - 0.02, bev=0.003)
        # pilaster on the front edge
        px0, px1 = sorted((s * (w / 2 + 0.005), s * (w / 2 - 0.06)))
        g.box(m, px0, 0.12, zf - 0.025, px1, top, zf + 0.005, bev=0.003)
        g.box(m, px0 - 0.006, 0.12, zf - 0.025, px1 + 0.006, 0.24, zf + 0.014, bev=0.004)
        g.box(m, px0 - 0.006, top - 0.07, zf - 0.025, px1 + 0.006, top, zf + 0.014, bev=0.004)
        K.flutes(g, m, px0 + 0.008, px1 - 0.008, 0.28, top - 0.11, zf + 0.005, 3)
    for i in range(6):   # back boards
        x = -w / 2 + t + i * (w - 2 * t) / 6; g.box(m.shade(0.85), x + 0.001, 0.12, -d / 2, x + (w - 2 * t) / 6 - 0.001, top, -d / 2 + 0.012, bev=0.002)
    ys = [0.12, 0.54, 0.93, 1.31, 1.68, top]
    for a, b in zip(ys[:-1], ys[1:]):
        if a > 0.12:
            g.box(m, -w / 2 + t, a - 0.025, -d / 2 + 0.012, w / 2 - t, a, zf - 0.03, bev=0)
            g.add(m, geo.cyl(0.015, w - 2 * t, 10, caps=''), T(-w / 2 + t, a - 0.014, zf - 0.03) @ Rz(-PI / 2))
        g.top(-w / 2 + 0.065, -d / 2 + 0.03, w / 2 - 0.065, zf - 0.035, a, b - a - 0.03)
    # frieze, dentils and cornice
    g.box(m, -w / 2, top, -d / 2, w / 2, h - 0.03, zf + 0.01, bev=0.003)
    K.moulding(g, m, w, d + 0.01, top, [(0, 0), (0.012, 0.004), (0.014, 0.012), (0, 0.018)], z=0.005, back=False)
    K.dentils(g, m, -w / 2, w / 2, top + 0.05, zf + 0.01, 0.018, 0.012)
    K.moulding(g, m, w, d + 0.01, top + 0.075, [(0, 0), (0.018, 0), (0.02, 0.01)] + [(0.02 + a, 0.01 + b) for a, b in K.ogee(0.035, 0.045, 6)[1:]] + [(0.06, 0.06), (0.06, 0.085), (0, 0.085)], z=0.005, back=False)
    g.box(m, -w / 2 - 0.055, h - 0.02, -d / 2, w / 2 + 0.055, h, zf + 0.065, bev=0.003)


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


@prop('table_coffee_walnut', role='coffee_table', era='period classical', tags='wood', themes='library', name='Walnut coffee table')
def coffee_table_period(g):
    """Low table with a moulded top, two drawers, turned legs and a shaped undertier."""
    m = WALNUT(); b = M.brass(); w, d, h = 1.15, 0.62, 0.46
    K.moulded_top(g, m, w, d, 0.035, h - 0.035)
    lx, lz = w / 2 - 0.07, d / 2 - 0.07
    for sx in (-1, 1):
        for sz in (-1, 1): K.leg(g, m, sx * lx, sz * lz, h - 0.035, 0.03, 'turned', block=0.26)
    g.box(m, -lx, h - 0.14, -lz, lx, h - 0.035, lz - 0.01, bev=0.003)
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 0.015, sx * (lx - 0.04)))
        K.drawer(g, m, x0, h - 0.13, x1, h - 0.045, lz - 0.01, 0.015, b, 'knob')
    g.box(m, -lx + 0.01, 0.12, -lz + 0.01, lx - 0.01, 0.14, lz - 0.01, bev=0.006)
    g.top(-w / 2 + 0.04, -d / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.04, h)


@prop('desk_writing', role='desk', era='period midcentury', tags='wood', themes='library office', res=2048, name='Writing desk')
def desk(g):
    """Single-pedestal writing desk with a tooled leather top, bail handles and panelled sides."""
    m = WALNUT(); b = M.brass(); w, d, h = 1.4, 0.7, 0.76
    K.moulded_top(g, m, w, d, 0.035, h - 0.035)
    g.box(M.leather('#4a2a20', 0.62, con=0.5, wear=0.2), -0.58, h - 0.002, -0.25, 0.58, h + 0.001, 0.25, bev=0)
    g.decal('art:tooled', (0, h + 0.001, 0), (1.16, 0.5), normal=(0, 1, 0), up=(0, 0, -1), rough=0.4, metal=0.8, wear=0.5, depth=0.01)
    px0, px1 = w / 2 - 0.5, w / 2 - 0.04; zf = d / 2 - 0.05
    g.box(m, px0, 0.1, -d / 2 + 0.04, px1, h - 0.035, zf, bev=0.003)
    K.moulding(g, m, px1 - px0, d - 0.09, 0.1, [(0, 0), (0.012, 0), (0.012, 0.012), (0, 0.025)], x=(px0 + px1) / 2, z=-0.005)
    with g.at(px1, 0, -0.005, PI / 2): K.raised_panel(g, m, -0.26, 0.16, 0.26, h - 0.07, 0, 0.06, 0.012, 0.006)
    with g.at(px0, 0, -0.005, -PI / 2): K.raised_panel(g, m, -0.26, 0.16, 0.26, h - 0.07, 0, 0.06, 0.012, 0.006)
    for a, c in ((0.14, 0.37), (0.385, 0.56), (0.575, 0.71)):
        K.drawer(g, m, px0 + 0.02, a, px1 - 0.02, c, zf, 0.018, b)
    g.box(m, -w / 2 + 0.06, h - 0.15, -d / 2 + 0.05, px0, h - 0.035, zf - 0.01)
    K.drawer(g, m, -w / 2 + 0.13, h - 0.14, px0 - 0.03, h - 0.048, zf - 0.01, 0.015, b)
    for z in (-1, 1):
        K.leg(g, m, -w / 2 + 0.08, z * (d / 2 - 0.08), h - 0.035, 0.034, 'turned', block=0.17)
        for x in (px0 + 0.05, px1 - 0.05): K.leg(g, m, x, z * (d / 2 - 0.1), 0.1, 0.04, 'bun')
    with g.at(0, 0, -d / 2 + 0.07, PI): K.raised_panel(g, m, -px0, 0.28, w / 2 - 0.1, h - 0.15, 0, 0.07, 0.018, 0.008)
    g.box(m, -w / 2 + 0.1, 0.28, -d / 2 + 0.07, px0, h - 0.15, -d / 2 + 0.08, bev=0)
    g.top(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, h + 0.001)
    g.socket('use', -0.2, 0, d / 2 + 0.3, fwd=(0, 0, -1))


@prop('chair_dining', role='seat', era='period midcentury', tags='chair wood', themes='library tavern', name='Wooden side chair')
def chair(g):
    m = WALNUT(wear=0.4); sh = 0.45
    K.slabtop(g, m, 0.44, 0.42, 0.03, sh - 0.03, 0.01, 0.04)
    g.box(m, -0.19, sh - 0.08, -0.18, 0.19, sh - 0.03, 0.18, bev=0.004)
    g.add(M.velvet('#5a2a24', con=0.5), K.soft(0.4, 0.05, 0.38, 0.022, 0.35, wrinkle=0.003), T(0, sh + 0.018, 0.01))
    K.piping(g, M.cloth('#8a7048'), 0.4, 0.38, sh + 0.02, 0.03, 0.004)
    for s in (-1, 1):
        K.leg(g, m, s * 0.18, 0.17, sh - 0.03, 0.022, 'turned', block=0.14)
        g.tube(m, geo.spline([(s * 0.18, 0, -0.23), (s * 0.18, sh, -0.18), (s * 0.19, 0.95, -0.25)], 6), [0.014 + 0.006 * math.sin(i / 12 * PI) for i in range(13)], 10)
        g.rod(m, (s * 0.18, 0.16, -0.21), (s * 0.18, 0.16, 0.17), 0.01)
    g.rod(m, (-0.18, 0.2, 0.17), (0.18, 0.2, 0.17), 0.011)
    arc = [(x, 0, -0.245 - 0.03 * (1 - (x / 0.2) ** 2)) for x in np.linspace(-0.2, 0.2, 9)]
    g.sweep(m, geo.rrect(0.022, 0.08, 0.008, 2), [(x, 0.9, z) for x, _, z in arc], closed=True)
    g.sweep(m, geo.rrect(0.02, 0.03, 0.006, 2), [(x, 0.58, z + 0.04) for x, _, z in arc], closed=True)
    # vase-shaped splat
    with g.at(0, 0.59, -0.215, pitch=-0.13):
        half = geo.spline([(0.03, 0), (0.025, 0.06), (0.06, 0.14), (0.045, 0.22), (0.03, 0.28)], 4)
        out = np.r_[half, (half * [-1, 1])[::-1]]
        g.add(m, geo.extrude(out, 0.014, bev=0.004, z0=-0.007))
    g.socket('seat', 0, sh + 0.04, 0.03)


def _shade(g, y, r0, r1, h, col='#c8b898', e=0.9):
    """Fabric lampshade glowing from within, brightest level with the bulb."""
    n = 64; a = np.linspace(0, TAU, n + 1); pleat = 1 + 0.012 * np.cos(a * 32); ts = np.linspace(0, 1, 7)
    P = np.stack([np.c_[np.sin(a) * (r0 + (r1 - r0) * t) * pleat, np.full(n + 1, y + t * h), np.cos(a) * (r0 + (r1 - r0) * t) * pleat] for t in ts])
    sh = geo.grid(P); v = (sh.P[:, 1] - y) / h; rib = 0.9 + 0.1 * np.cos(np.arctan2(sh.P[:, 0], sh.P[:, 2]) * 32)
    k = (0.45 + 0.75 * np.exp(-((v - 0.42) / 0.32) ** 2)) * rib; sh.C = np.c_[k, k * (0.92 + 0.08 * k), k * (0.8 + 0.2 * k)]
    g.add(M.cloth(col, 0.9, glow='#ffa860', glow_e=e, two=True, dust=0, con=0.5), sh)
    for r, t in ((r0, 0), (r1, 1)): g.torus(M.cloth('#7a6a52'), 0, y + t * h, 0, r, 0.004, 48, 5)
    for x, z, _ in K.ring(3, r1): g.rod(M.brass(), (0, y + h * 0.6, 0), (x, y + h, z), 0.002, 4)


def _lamp_light(g, y, h, k, r):
    """A shaded lamp throws most light up and down; the rest seeps through the cloth."""
    g.light('spot', (0, y, 0), 2700, k * 1.6, dir=(0, -1, 0), angle=1.15, penumbra=0.7, radius=r * 0.4, near=r * 1.5)
    g.light('spot', (0, y, 0), 2700, k * 1.1, dir=(0, 1, 0), angle=1.0, penumbra=0.7, radius=r * 0.3, near=r * 1.5)
    g.light('point', (0, y, 0), 2500, k * 0.35, radius=r * 0.6, range=8, near=r * 1.6); g.socket('light', 0, y, 0)


@prop('lamp_table', role='lamp', era='period midcentury modern', tags='ceramic', themes='library', mount='surface', res=512, name='Ceramic table lamp')
def lamp_table(g):
    K.solid(g, M.ceramic('#4a5c58', 0.2), 0, 0.02, 0, [(0.045, 0), (0.08, 0.05), (0.085, 0.11), (0.06, 0.18), (0.028, 0.23), (0.022, 0.26)])
    b = M.brass(); g.cyl(b, 0, 0, 0, 0.055, 0.022, 24, bev=0.005); g.cyl(b, 0, 0.27, 0, 0.01, 0.1, 10)
    g.ball(M.glow('#ffd0a0', 6), 0, 0.38, 0, 0.028, 12)
    _shade(g, 0.3, 0.14, 0.095, 0.19)
    _lamp_light(g, 0.39, 0.19, 2.2, 0.14)


@prop('lamp_floor', role='lamp_floor', era='period midcentury modern', tags='brass', themes='library office', res=512, name='Brass floor lamp')
def lamp_floor(g):
    b = M.brass(rough=0.35)
    K.solid(g, b, 0, 0, 0, [(0.15, 0), (0.15, 0.015), (0.1, 0.03), (0.03, 0.06), (0.015, 0.1)], k=3)
    g.cyl(b, 0, 0.1, 0, 0.011, 1.3, 10)
    for y in (0.5, 1.0): g.ball(b, 0, y, 0, 0.018, 10)
    g.ball(M.glow('#ffd0a0', 6), 0, 1.42, 0, 0.035, 12)
    _shade(g, 1.3, 0.22, 0.16, 0.28)
    _lamp_light(g, 1.43, 0.28, 4.5, 0.22)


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
    if kind == 'gilt': m, t, d, pr = M.gold('#c8a468', rough=0.4), min(0.07, w * 0.1), 0.045, K.FRAME
    elif kind == 'wood': m, t, d, pr = WALNUT(), min(0.045, w * 0.09), 0.03, K.FRAME
    else: m, t, d, pr = M.painted_wood('#232323', 0.5, 0.15), 0.025, 0.03, K.FRAME_FLAT
    K.frame(g, m, 0, 0, w, h, t, d, profile=pr)
    g.box(M.paper('#6a5a48'), -w / 2, -h / 2, 0, w / 2, h / 2, 0.008, bev=0)
    mat_ = min(w, h) * 0.14 if kind == 'black' else 0
    if mat_: g.box(M.paper('#d8d2c4'), -w / 2, -h / 2, 0.008, w / 2, h / 2, 0.014, bev=0)
    g.panel(M.image('art:' + art, 0.5, dirt=0.05), 0, 0, 0.016 if mat_ else 0.012, w - 2 * mat_, h - 2 * mat_)


def _gallery(g, layout):
    for art, x, y, w, h, kind in layout:
        with g.at(x, y, 0): _frame(g, art, w, h, kind)


V('painting_landscape', _frame, 'painting0', 0.8, 0.62, 'gilt', role='art', era='period classical midcentury', themes='library throne', mount='wall', tags='painting', name='Landscape in a gilt frame')
V('painting_still_life', _frame, 'painting1', 0.5, 0.6, 'wood', role='art', era='period midcentury', themes='library tavern', mount='wall', tags='painting', name='Still life painting')
V('print_botanical', _frame, 'painting2', 0.45, 0.55, 'black', role='art', era='period midcentury modern', themes='office', mount='wall', tags='print', res=512, name='Botanical print')
V('painting_abstract', _frame, 'painting3', 0.9, 0.7, 'black', role='art', era='midcentury modern', themes='office', mount='wall', tags='painting', name='Abstract painting')


V('painting_seascape', _frame, 'painting4', 0.7, 0.55, 'gilt', role='art', era='period classical midcentury', themes='library tavern', mount='wall', tags='painting', name='Seascape in a gilt frame')
V('map_antique', _frame, 'painting5', 0.75, 0.6, 'wood', role='art', era='period midcentury', themes='library office', mount='wall', tags='map print', name='Framed antique map')
V('painting_meadow', _frame, 'painting6', 0.55, 0.45, 'wood', role='art', era='period midcentury modern', mount='wall', tags='painting', res=512, name='Meadow painting')
V('print_cathedral', _frame, 'painting7', 0.5, 0.6, 'black', role='art', era='period midcentury modern', themes='office library', mount='wall', tags='print', res=512, name='Architectural sketch')
V('art_gallery', _gallery, (('painting0', 0, 0.05, 0.8, 0.62, 'gilt'), ('painting7', -0.82, 0.12, 0.36, 0.44, 'black'), ('painting6', -0.8, -0.36, 0.34, 0.27, 'wood'),
                           ('painting1', 0.8, 0.14, 0.34, 0.42, 'wood'), ('painting2', 0.82, -0.36, 0.3, 0.3, 'black')),
  role='art', era='period midcentury', themes='library', mount='wall', tags='gallery painting', res=2048, hangY=1.8, weight=0.5, name='Gallery wall of five frames')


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
        n_ = max(1, round(d / 0.5)); seg = d / n_
        for s in (-1, 1):
            for i in range(n_):
                z0 = -s * d / 2 + s * i * seg
                g.add(f, geo.quad((s * w / 2, 0.006, z0), (0, 0, s * seg), (s * 0.06, -0.004, 0), uv=(0, 1, 1, 0)))


V('rug_persian', rug, 'rug', 2.8, 2.1, role='rug', era='period midcentury modern classical', themes='library throne', res=2048, solid=False, dust=0, name='Persian rug')


def _books(g, length, seed, old=False, hmax=0.27):
    K.book_row(g, length, random.Random(seed), hmax, 0.2, old, lean=False)


for i, L in enumerate((0.36, 0.48, 0.2, 0.11, 0.28)):
    V(f'books_row_{i + 1 if i < 3 else i + 3}', _books, L, 10 + i, role='book', era='period midcentury modern', tags='books', themes='library office', mount='surface', res=512, weight=3, name='Row of books')


def _stack(g, n, seed, old=False, y=0.0):
    R = random.Random(seed)
    for i in range(n):
        t = R.uniform(0.025, 0.05); h = R.uniform(0.2, 0.27) * (1 - i * 0.02); w = h * 0.68
        K.book_flat(g, w, h, t, R.randrange(32), None, old, R.uniform(-0.01, 0.01), y, R.uniform(-0.01, 0.01), R.uniform(-0.25, 0.25)); y += t


V('books_stack', _stack, 3, 4, role='book', era='period midcentury modern', tags='books', themes='library office', mount='surface', res=512, name='Stack of books')
V('books_pile', _stack, 9, 5, role='book', era='period midcentury modern', tags='bookstack', themes='library', mount='floor', res=512, name='Pile of books')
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


@prop('sideboard_walnut', role='cabinet', era='midcentury period', tags='sideboard wood', themes='library', res=1024, name='Walnut sideboard')
def sideboard(g):
    m = WALNUT(); w, h, d = 1.6, 0.8, 0.45; b = M.brass()
    K.legs4(g, m, w, d, 0.2, 0.025, 0.08, kind='taper')
    g.box(m, -w / 2, 0.2, -d / 2, w / 2, h - 0.03, d / 2 - 0.02, bev=0.005)
    K.slabtop(g, m, w + 0.02, d + 0.01, 0.03, h - 0.03, 0.008, 0.01)
    for i in range(4):
        x0 = -w / 2 + 0.01 + i * (w - 0.02) / 4; x1 = x0 + (w - 0.02) / 4 - 0.006
        g.box(m, x0, 0.215, d / 2 - 0.02, x1, h - 0.045, d / 2 - 0.004, bev=0.002)
        K.raised_panel(g, m, x0, 0.215, x1, h - 0.045, d / 2 - 0.004, 0.05, 0.014, 0.006)
        K.pull(g, b, x1 - 0.03 if i % 2 == 0 else x0 + 0.03, 0.55, d / 2 + 0.01, 0.14, 0.025, 0.005, vertical=True)
    g.top(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, h)


@prop('radiator_iron', role='fixture', era='period midcentury', tags='radiator', themes='office', place='wall', manual=True, res=1024, ao_in_albedo=0.1, bevel=0, ao=0.12, name='Cast iron radiator')
def radiator(g):
    """Two-column cast iron radiator: each section is a pair of rounded columns joined by headers."""
    m = M.paint('#c4bdae', 0.5, 0.0, dirt=0.15, con=0.3, tex='paint'); n = 14; sp = 0.065
    col = [(0.016, 0.14), (0.024, 0.18), (0.021, 0.26), (0.021, 0.58), (0.024, 0.66), (0.016, 0.7)]
    sec = geo.join([geo.lathe([(0, 0.13)] + col + [(0, 0.71)], 8, angle=70).xf(T(0, 0, z) @ geo.Sc(1, 1, 1.5)) for z in (-0.05, 0.05)] +
                   [geo.superellipsoid(0.05, 0.075, 0.19, 0.6, 0.6, 8, 6).move(0, y, 0) for y in (0.17, 0.67)])
    for i in range(n):
        x = (i - (n - 1) / 2) * sp; g.add(m, sec, T(x, 0, 0))
        if i in (0, n - 1):
            for z in (-0.06, 0.06): K.solid(g, m, x, 0, z, [(0.022, 0), (0.02, 0.02), (0.014, 0.07), (0.02, 0.15)], 10, 2)
    for y in (0.17, 0.67): g.cyl(m, -n * sp / 2 - 0.01, y, 0, 0.024, n * sp + 0.02, 10, axis='x', bev=0.005)
    e = n * sp / 2
    g.pipe(m.shade(0.9), [(e, 0.17, 0), (e + 0.07, 0.17, 0), (e + 0.07, 0, 0)], 0.013)
    g.cyl(M.brass(), e + 0.07, 0.15, 0, 0.02, 0.06, 10, bev=0.004); g.cyl(M.brass(), e + 0.07, 0.21, 0, 0.007, 0.05, 8)
    g.cyl(M.wood('#3a2a20'), e + 0.07, 0.26, 0, 0.03, 0.018, 14, bev=0.006)


@prop('lamp_desk', role='lamp', era='period midcentury', tags='banker brass', themes='library office', mount='surface', res=512, name="Banker's desk lamp")
def lamp_desk(g):
    b = M.brass()
    K.solid(g, b, 0, 0, 0, [(0.08, 0), (0.08, 0.012), (0.05, 0.025), (0.015, 0.04), (0.01, 0.06)], k=3)
    g.tube(b, geo.spline([(0, 0.05, 0), (0, 0.25, -0.02), (0, 0.33, -0.03), (0, 0.36, -0.01), (0, 0.36, 0.015)], 5), 0.008, 8)
    # half-round green glass shade along x
    a = np.linspace(-0.15, PI + 0.15, 14); xs = np.linspace(-0.13, 0.13, 9)
    def shade(r):
        return np.array([[(x, 0.33 + math.sin(t) * r * (1 - 0.25 * (abs(x) / 0.13) ** 6), 0.07 + math.cos(t) * r * (1 - 0.25 * (abs(x) / 0.13) ** 6)) for t in a] for x in xs])
    g.add(M.ceramic('#17301f', 0.22, glow='#50a060', glow_e=0.03), geo.grid(shade(0.065), flip=True))
    g.add(M.ceramic('#e0d8c0', glow='#ffc080', glow_e=1.2), geo.grid(shade(0.06)))
    for sx in (-1, 1):
        c = geo.cap([(0.07 + math.cos(t) * 0.049, 0.33 + math.sin(t) * 0.049) for t in a]); g.add(M.ceramic('#17301f', 0.22, two=True), c, T(sx * 0.13, 0, 0) @ Ry(-PI / 2))
    g.rod(M.glow('#ffd8a0', 6), (-0.08, 0.345, 0.07), (0.08, 0.345, 0.07), 0.015, 8)
    g.rod(b, (0.05, 0.33, 0.08), (0.05, 0.22, 0.08), 0.0015, 4); g.ball(b, 0.05, 0.22, 0.08, 0.006, 6)
    g.light('spot', (0, 0.33, 0.07), 2700, 1.5, dir=(0, -1, 0.1), angle=1.2, penumbra=0.6, radius=0.05, near=0.08); g.socket('light', 0, 0.34, 0.07)


@prop('table_side_walnut', role='side_table', era='period midcentury', tags='wood nightstand', themes='library', name='Walnut side table')
def side_table(g):
    m = WALNUT(); w, d, h = 0.5, 0.42, 0.62
    K.slabtop(g, m, w, d, 0.025, h - 0.025, 0.008, 0.01)
    K.legs4(g, m, w, d, h - 0.025, 0.02, 0.035, kind='taper')
    g.box(m, -w / 2 + 0.03, h - 0.15, -d / 2 + 0.03, w / 2 - 0.03, h - 0.025, d / 2 - 0.03)
    g.box(m, -w / 2 + 0.06, h - 0.135, d / 2 - 0.03, w / 2 - 0.06, h - 0.04, d / 2 - 0.018, bev=0.004); K.knob(g, M.brass(), 0, h - 0.088, d / 2 - 0.018, 0.012)
    g.box(m, -w / 2 + 0.035, 0.16, -d / 2 + 0.035, w / 2 - 0.035, 0.178, d / 2 - 0.035)
    g.top(-w / 2 + 0.02, -d / 2 + 0.02, w / 2 - 0.02, d / 2 - 0.02, h); g.top(-w / 2 + 0.06, -d / 2 + 0.06, w / 2 - 0.06, d / 2 - 0.06, 0.178, 0.28)


@prop('desk_set', role='clutter', era='period midcentury modern', tags='stationery', themes='office library', mount='surface', res=512, name='Pen pot, notebook and inkwell')
def desk_set(g):
    R = random.Random(2)
    K.vessel(g, M.leather('#3a2a20'), 0, 0, 0, [(0.035, 0), (0.037, 0.05), (0.038, 0.1)], 20, 0.004)
    for i in range(6):
        a = i * 1.1; c = R.choice(['#b08a2a', '#2a3a5a', '#7a2a24', '#2a2a2a'])
        g.rod(M.painted_wood(c, 0.4, 0.1), (math.cos(a) * 0.01, 0.01, math.sin(a) * 0.01), (math.cos(a) * 0.045, 0.17 + R.uniform(-0.02, 0.01), math.sin(a) * 0.045), 0.004, 6)
    K.book_flat(g, 0.14, 0.2, 0.018, 3, M.leather('#5a2a20'), False, 0.17, 0, 0.02, 0.3)
    K.solid(g, M.ceramic('#1c2430', 0.1), 0.05, 0, 0.13, [(0.03, 0), (0.032, 0.03), (0.015, 0.045)], 16); g.cyl(M.brass(), 0.05, 0.045, 0.13, 0.017, 0.015, 12, bev=0.003)


@prop('newspaper_folded', role='paper', era='period midcentury modern', themes='office tavern', mount='surface', res=512, name='Folded newspaper')
def newspaper(g):
    m = M.image('art:page_news', 0.9)
    for i in range(2):
        with g.at(i * 0.02, i * 0.012, 0, i * 0.5):
            g.cb(M.paper('#b8b2a4'), 0, 0, 0, 0.28, 0.01, 0.36, bev=0.003); K.sheet(g, m, 0.28, 0.36, 0, 0.0105, 0, 0, 0.003, seed=i)


@prop('tray_wood', role='clutter', era='any', tags='tray', themes='tavern', mount='surface', res=512, name='Wooden tray with cups')
def tray(g):
    m = OAK(); g.cb(m, 0, 0, 0, 0.42, 0.012, 0.28, bev=0.004)
    for s in (-1, 1): g.cb(m, s * 0.205, 0, 0, 0.012, 0.045, 0.28, bev=0.004); g.cb(m, 0, 0, s * 0.135, 0.42, 0.035, 0.012, bev=0.004)
    for x, z in ((-0.1, 0.03), (0.02, -0.05)):
        c = M.ceramic('#c8c0b0'); g.lathe(c, x, 0.012, z, [(0, 0), (0.06, 0.004), (0.07, 0.012), (0.05, 0.008), (0, 0.006)], 20)
        K.vessel(g, c, x, 0.018, z, [(0.022, 0), (0.035, 0.02), (0.04, 0.055)], 20, 0.003); g.add(M.flat('#2a160c', 0.1), geo.disc(0.036, 16), T(x, 0.062, z))
    K.vessel(g, M.ceramic('#6a4a3a'), 0.12, 0.012, 0.04, [(0.03, 0), (0.04, 0.04), (0.028, 0.09), (0.032, 0.11)], 20, 0.004)


def _cushion(g, col, tex, seed, pipe=None):
    """A stuffed scatter cushion: pinched seams, puffed middle, creases running in from the corners, slumped at the base."""
    n = 26; s, t = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1))
    R = np.random.default_rng(seed); W = 0.23
    x = s * W * (1 - 0.07 * (1 - t ** 2)); y = t * W * (1 - 0.07 * (1 - s ** 2))
    e = np.clip((1 - np.abs(s) ** 2.6) * (1 - np.abs(t) ** 2.6), 0, 1)
    b = 0.11 * e ** 0.5 * (1 + 0.15 * -t)
    cr = np.zeros_like(s)
    for cx in (-1, 1):
        for cy in (-1, 1):
            dx, dy = (s - cx) * -cx, (t - cy) * -cy; r = np.hypot(dx, dy); a = np.arctan2(dy, dx)
            cr += np.sin(a * R.uniform(12, 18) + R.uniform(0, 6)) * np.exp(-r * 2.6) * np.clip(r * 5, 0, 1)
    nz = geo.fbm(np.stack([s * 2.0, t * 2.0, s * 0 + seed], -1), 3, seed) - 0.5
    dent = np.exp(-((s - 0.15) ** 2 / 0.2 + (t - 0.25) ** 2 / 0.1)) * 0.018
    b = np.maximum(b + (cr * 0.016 + nz * 0.035) * e ** 0.5 - dent * 1.5 * e, 0)
    # the base spreads under its own weight and the top corners droop
    low = np.clip((-t - 0.4) / 0.6, 0, 1)
    y = y + 0.05 * low ** 1.5 - 0.015 * np.abs(s) ** 3 * np.clip(t, 0, 1); x = x * (1 + 0.05 * low)
    lean = -0.06 * np.clip(t, 0, 1) ** 2 * 0.5
    UV = np.stack([(s + 1) / 2, (t + 1) / 2], -1)
    front = geo.grid(np.stack([x, y, b + lean], -1), UV); back = geo.grid(np.stack([x, y, -b * 0.8 + lean], -1), UV, flip=True)
    m = geo.resmooth(geo.join([front, back]))
    mat = M.image('art:' + tex, 0.92, **{'as': 'cloth', 'dirt': 0.1}) if tex in ('chintz', 'knit') else M.cloth(col, tex=tex, con=0.5, scale=1.5)
    F = xf(0, 0.19, 0, 0, -0.28); g.add(mat, m, F)
    edge = np.r_[np.c_[x[0], y[0], lean[0]], np.c_[x[1:, -1], y[1:, -1], lean[1:, -1]], np.c_[x[-1, -2::-1], y[-1, -2::-1], lean[-1, -2::-1]], np.c_[x[-2:0:-1, 0], y[-2:0:-1, 0], lean[-2:0:-1, 0]]]
    g.add(M.cloth(pipe or col, tex='fabric'), geo.tube(edge[::2], 0.005, 5, loop=True), F)


V('cushion_velvet', _cushion, '#6a3a2c', 'velvet', 1, '#9a8460', role='clutter', era='any', tags='cushion pillow', mount='surface', manual=True, res=512, name='Velvet cushion')
V('cushion_wool', _cushion, '#8c8474', 'chintz', 2, '#7a6a50', role='clutter', era='any', tags='cushion pillow', mount='surface', manual=True, res=512, name='Floral cushion')
V('books_row_4', _books, 0.6, 31, False, 0.3, role='book', era='period midcentury modern', tags='books', themes='library office', mount='surface', res=1024, weight=3, name='Long row of books')
V('books_row_5', _books, 0.5, 37, False, 0.24, role='book', era='period midcentury modern', tags='books', themes='library office', mount='surface', res=512, weight=3, name='Row of books')


# A matched parlour suite.
S('sofa_settee', 'Sofa_01', 'sofa', 4200, 1024, 'period classical', tags='upholstered settee', themes='library throne', scale=1.15, name='Carved settee')
S('armchair_carved', 'GreenChair_01', 'seat', 4300, 1024, 'period classical', tags='armchair', themes='library throne', name='Carved armchair')
S('table_side_classic', 'ClassicNightstand_01', 'side_table', 2100, 1024, 'period classical', tags='wood nightstand', themes='library', gain=1.5, name='Carved side table')
S('table_console', 'ClassicConsole_01', 'table', 6000, 1024, 'period classical', tags='console wood', themes='library throne', place='wall', gain=1.5, scale=0.9, name='Carved console table')
S('table_pedestal', 'round_wooden_table_01', 'table', 6000, 1024, 'period', tags='wood round', themes='library tavern', height=0.76, name='Round pedestal table')
S('chandelier_shaded', 'Chandelier_01', 'lamp_ceiling', 9000, 1024, 'period classical midcentury', tags='chandelier', themes='library', mount='ceiling', emit=('lamps', '#ffc080', 8), glow=('#ffb070', 1.2, 0.55),
  lights=[dict(pos=[0, -0.5, 0], color=2700, intensity=10, radius=0.25, near=0.5, range=12)], name='Shaded chandelier')
S('tea_service', 'tea_set_01', 'vessel', 5000, 1024, 'period midcentury', tags='teapot cup tea', mount='surface', manual=True, name='China tea service',
  arrange=[('teapot', -0.08, 0, -0.02, 60), ('saucer_circular_03', 0.12, 0, 0.08, 0), ('cup_small_01', 0.12, 0.008, 0.08, 20), ('saucer_circular_04', 0.1, 0, -0.12, 0),
           ('cup_small_02', 0.1, 0.008, -0.12, 140), ('sugar', -0.1, 0, 0.14, 0)])
S('teacup_china', 'tea_set_01', 'vessel', 1200, 512, 'period midcentury', tags='cup', mount='surface', weight=0.6, name='China cup and saucer', arrange=[('saucer_circular_03', 0, 0, 0, 0), ('cup_small_01', 0, 0.008, 0, 0)])
S('painting_ornate', 'fancy_picture_frame_02', 'art', 6000, 1024, 'period classical', tags='painting', themes='library throne', mount='wall', scale=1.3, name='Painting in a carved gilt frame')
S('mirror_ornate', 'ornate_mirror_01', 'art', 5000, 512, 'period classical', tags='mirror', themes='throne', mount='wall', scale=1.3, name='Gilt wall mirror')
