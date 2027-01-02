"""Halls, chapels and temples: altars, candelabra, pews, banners, thrones."""
import math, random
import numpy as np
from ..props import prop, scan, variant as V
from .. import geo, mat as M, kitbash as K, model, elements as E
from ..geo import PI, TAU, T, Rx, Ry, Rz, xf, Sc
from .domestic import _books, _stack, open_book, rug

OLD = 'medieval classical period'


def S(id, src, role, tris=5000, res=1024, era=OLD, theme='throne', **k):
    scan(id, 'polyhaven:' + src, theme=theme, role=role, era=era, tris=tris, res=res, **k)


S('candelabra_brass', 'brass_candleholders', 'lamp', 6000, 1024, tags='candle candelabra', themes='temple library', mount='surface', only='03', flames=('flame', 2.5), name='Brass candelabrum')
S('candlestick_triple', 'brass_candleholders', 'lamp', 4000, 512, tags='candle', themes='temple library domestic', mount='surface', only='02', flames=('flame', 1.5), name='Three-branch candlestick')
S('candlestick_brass', 'brass_candleholders', 'lamp', 1500, 512, tags='candle', themes='temple library domestic tavern', mount='surface', only='01', flames=('flame', 0.8), hold='generic', name='Brass candlestick')
S('goblet_brass', 'brass_goblets', 'vessel', 1500, 512, tags='chalice cup', themes='temple tavern', mount='surface', only='01', hold='cup', name='Brass goblet')
S('statue_knight', 'gothic_statue', 'statue', 12000, 1024, tags='knight stone ruin', themes='temple dungeon', manual=True, name='Weathered gothic statue')
S('barrel_wine', 'wine_barrel_01', 'container', 4000, 1024, tags='barrel', themes='tavern dungeon military', theme='tavern', name='Wine barrel')
S('crate_wood', 'wooden_crate_01', 'container', 3000, 1024, tags='crate', themes='tavern throne dungeon military market', theme='tavern', name='Wooden crate')
S('pot_brass', 'brass_pot_01', 'vessel', 2500, 512, tags='pot urn', themes='temple tavern', mount='surface', name='Lidded brass pot')
S('commode_gothic', 'GothicCommode_01', 'cabinet', 5000, 1024, tags='wood', themes='temple library', name='Gothic chest of drawers')
S('cabinet_gothic', 'GothicCabinet_01', 'cabinet', 8000, 1024, tags='wood carved', themes='temple library', name='Carved gothic cabinet')
S('chest_iron', 'treasure_chest', 'storage', 5000, 1024, tags='chest', themes='temple dungeon tavern', name='Iron-bound chest')
S('throne_gothic', 'WoodenChair_01', 'seat', 8000, 1024, tags='throne chair wood', themes='temple', height=1.9, name='High-backed gothic chair')
S('lantern_hanging', 'lantern_chandelier_01', 'lamp_ceiling', 5000, 1024, mount='ceiling', themes='temple library tavern', emit=('lamp', '#ffb060', 10), lights=[dict(pos=[0, -0.6, 0], color=2000, intensity=20, radius=0.1, flicker='candle')], name='Hanging lantern')

STONE = lambda **k: M.stone('#9a9284', 0.75, **{'con': 0.6, **k})
DARK = lambda **k: M.wood('#4a3020', 0.55, tex='oldwood', **k)
OAK = lambda **k: M.wood('#6e4a2c', 0.45, tex='oak', **{'con': 1.1, 'wear': 0.35, **k})
GILT = lambda **k: M.gold('#d2a85a', 0.36, **{'wear': 0.35, 'dirt': 0.6, **k}).but(metal=0.85)
BRASS = lambda **k: M.brass('#c8a060', 0.3, **k)


def blind_arcade(g, m, x0, x1, y0, h, n, z=0.0, d=0.03):
    w = (x1 - x0) / n
    for i in range(n):
        cx = x0 + (i + 0.5) * w; P = E.outline('pointed', w * 0.72, h, cx, y0, 6)
        E.surround(g, m, E.open_path(P, y0), w * 0.12, d, z, 'chamfer')
        g.add(m.shade(0.7), geo.cap(P, z + 0.002))


def _hang(g, m, w, h, x=0.0, y=0.0, z=0.0, ripple=0.006, n=40, rows=8, seed=0):
    """A cloth hung flat from its top edge at y, with soft vertical ripples growing toward the hem."""
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, rows + 1))
    ph = geo.noise2(u * 5, v * 0.5, seed, 2) * 8
    zz = z + ripple * (0.5 + 0.5 * np.sin(u * w * 22 + ph)) * (1 - v) ** 0.8
    g.add(m, geo.grid(np.stack([x + (u - 0.5) * w, y - (1 - v) * h, zz], -1), np.stack([u, v], -1)))


def _fringe(g, w, y, z, h=0.05, color='#c8a060', x=0.0):
    f = M.cutout('art:fringe', 0.8).but(color=color); n = max(1, round(w / 0.5))
    for i in range(n): g.add(f, geo.quad((x - w / 2 + i * w / n, y - h, z), (w / n, 0, 0), (0, h, 0), uv=(0, 0, 1, 1)))


def _altar_body(g, w, d, h, front=True):
    m = STONE(); bw, bd = w - 0.14, d - 0.14
    g.cb(m, 0, 0, 0, w + 0.04, 0.08, d + 0.04, bev=0.012)
    K.moulding(g, m, bw, bd, 0.08, [(0.07, 0), (0.07, 0.03), (0.05, 0.05), (0.055, 0.065), (0.04, 0.08), (0.015, 0.09), (0, 0.11)])
    g.cb(m, 0, 0.08, 0, bw, h - 0.2, bd, bev=0.01)
    K.moulding(g, m, bw, bd, h - 0.2, [(0, 0), (0.015, 0.01), (0.015, 0.03), *[(0.015 + a, 0.03 + b) for a, b in K.ogee(0.05, 0.06, 5)[1:]], (0.065, 0.1)])
    K.moulded_top(g, M.marble('#cfc8ba', 0.3), w + 0.06, d + 0.06, 0.1, h - 0.1, 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * bw / 2, sz * bd / 2
            g.cyl(m, x, 0.18, z, 0.04, h - 0.38, 12, caps='')
            g.lathe(m, x, h - 0.3, z, [(0.04, 0), (0.05, 0.01), (0.04, 0.02), (0.065, 0.08), (0.065, 0.1), (0, 0.1)], 12)
    back = m.shade(0.85)
    for i, (L, off) in enumerate(((bw, bd), (bd, bw), (bw, bd), (bd, bw))):
        if (i == 0 and not front) or i == 2: continue
        with g.at(0, 0, 0, i * PI / 2): E.arcade(g, m, -L / 2 + 0.08, L / 2 - 0.08, 0.2, h - 0.44, 0.36, 0.035, off / 2, back=back)


@prop('altar_stone', theme='temple', themes='throne', role='table', era='medieval classical ancient', tags='altar stone', res=2048, name='Stone altar')
def altar(g):
    w, d, h = 2.2, 0.9, 1.0
    _altar_body(g, w, d, h)
    g.top(-w / 2 + 0.05, -d / 2 + 0.08, w / 2 - 0.05, d / 2 - 0.08, h)


@prop('altar_vested', theme='temple', themes='throne', role='table', era='medieval period', tags='altar church', res=2048, place='free', manual=True,
      name='Altar vested in embroidered silk and linen')
def altar_vested(g):
    w, d, h = 2.4, 0.9, 1.0
    _altar_body(g, w, d, h, front=False)
    fw = w - 0.04; fh = 0.8; z = d / 2 + 0.03; top = h - 0.1
    g.box(M.cloth('#4a1a1a'), -fw / 2, top - fh, z - 0.12, fw / 2, top, z, bev=0)
    _hang(g, M.image('art:frontal', 0.8, dirt=0.1), fw, fh, 0, top, z + 0.004, 0.008)
    _fringe(g, fw, top - fh, z + 0.01, 0.05)
    # superfrontal: a short band of the same silk across the top
    sf = M.cloth('#5e1e1e', tex='velvet')
    _hang(g, sf, fw + 0.04, 0.17, 0, h - 0.01, d / 2 + 0.05, 0.004, seed=3)
    g.box(sf, -fw / 2 - 0.02, h - 0.012, d / 2 - 0.02, fw / 2 + 0.02, h + 0.003, d / 2 + 0.05, bev=0)
    g.box(GILT(), -fw / 2 - 0.02, h - 0.165, d / 2 + 0.05, fw / 2 + 0.02, h - 0.145, d / 2 + 0.057, bev=0)
    _fringe(g, fw + 0.04, h - 0.175, d / 2 + 0.056, 0.05)
    # fair linen over the top, falling at both ends
    linen = M.cloth('#d8d2c4', 0.9, con=0.5, two=True)
    hw = w / 2 + 0.035; drop = 0.5
    t = np.r_[np.linspace(-hw - drop, -hw, 12)[:-1], np.linspace(-hw, hw, 9), np.linspace(hw, hw + drop, 12)[1:]]; v = np.linspace(-1, 1, 37)
    T_, V_ = np.meshgrid(t, v); over = np.maximum(np.abs(T_) - hw, 0); k = np.clip(over / 0.15, 0, 1)
    fold = (0.008 + (0.006 + 0.01 * over) * (1 + np.sin(V_ * 11 + geo.noise2(V_ * 2, over, 5, 2) * 3))) * k
    X = np.sign(T_) * (np.minimum(np.abs(T_), hw) + fold); Y = h + 0.006 - over
    Z = V_ * (d / 2 + 0.02) * (1 - 0.06 * k)
    g.add(linen, geo.grid(np.stack([X, Y, Z], -1), flip=True))
    g.top(-w / 2 + 0.05, -d / 2 + 0.08, w / 2 - 0.05, d / 2 - 0.08, h + 0.008)


def _gable(g, m, cx, y, w, h, z, d=0.05, back=None, foil=4):
    """A crocketed gablet with a pierced foil, in xy facing +z."""
    P = [(cx - w / 2, y), (cx + w / 2, y), (cx, y + h)]
    r = w * 0.17; cy = y + h * 0.3
    g.add(m, geo.extrude(P, d, bev=0.006, holes=[E.foil(r, foil, cx, cy)], z0=z, caps='t'))
    if back is not None: g.add(back, geo.cap(P, z + d * 0.3))
    E.surround(g, m, E.foil(r, foil, cx, cy), w * 0.03, d * 0.4, z + d, 'chamfer', True)
    for s in (-1, 1):
        a, b = np.array((cx + s * w / 2, y)), np.array((cx, y + h))
        E._bar(g, m, [a, b], w * 0.06, d * 0.8, z + d)
        nrm = np.array((s * h, w / 2)); nrm /= np.linalg.norm(nrm)
        for i in range(4):
            q = a + (b - a) * (0.2 + i * 0.2) + nrm * w * 0.04
            g.add(m, geo.sphere(w * 0.035, 8), xf(q[0], q[1], z + d * 0.6, 0, 0, math.atan2(nrm[1], nrm[0])) @ Sc(1.5, 0.8, 0.8))
    K.solid(g, m, cx, y + h - 0.02, z + d * 0.6, [(w * 0.03, 0), (w * 0.05, h * 0.06), (w * 0.02, h * 0.12), (w * 0.06, h * 0.2), (w * 0.01, h * 0.32)], 8, 2)


@prop('altarpiece_triptych', theme='temple', themes='throne', role='art', era='medieval period', tags='altarpiece triptych painting gilt', mount='surface', res=2048, manual=True,
      name='Gilded triptych altarpiece')
def altarpiece(g):
    gold = GILT(); wood = DARK(); blue = M.paint('#2a3a66', 0.5, wear=0.3, under='#7a5a3c', under_metal=0.0)
    pic = M.image('art:altarpiece', 0.55, dirt=0.05)
    H = 1.15; W = H * 4 / 3; cuts = (0.0, 0.305, 0.695, 1.0); gap = 0.07; y0 = 0.3
    widths = [(b - a) * W for a, b in zip(cuts, cuts[1:])]; total = W + 4 * gap
    # predella
    g.cb(wood, 0, 0, 0, total + 0.1, 0.05, 0.26, bev=0.01)
    g.cb(gold, 0, 0.05, 0, total, 0.2, 0.2, bev=0.008)
    g.cb(gold, 0, 0.25, 0, total + 0.08, 0.05, 0.25, bev=0.012)
    for x in K.array(7, -total / 2, total / 2):
        f = E.foil(0.07, 4, x, 0.15); g.add(blue, geo.cap(f, 0.103)); E.surround(g, gold, f, 0.015, 0.012, 0.1, 'chamfer', True)
    x = -total / 2 + gap
    for i, pw in enumerate(widths):
        cx = x + pw / 2; x += pw + gap
        g.box(wood, cx - pw / 2, y0, -0.05, cx + pw / 2, y0 + H, 0, bev=0)
        g.add(pic, geo.quad((cx - pw / 2, y0, 0.004), (pw, 0, 0), (0, H, 0), uv=(cuts[i] + 0.004, 0.004, cuts[i + 1] - 0.004, 0.996)))
        K.frame(g, gold, cx, y0 + H / 2, pw, H, 0.035, 0.03, 0)
        # cusped spandrels over the head of each panel
        sp = y0 + H - pw * 0.5; hd = E.head('round', pw, 10) + [cx, sp]
        for s, half in ((1, hd[:11]), (-1, hd[10:])):
            corner = (cx + s * pw / 2, y0 + H); g.add(gold, geo.extrude([*map(tuple, half), corner], 0.018, z0=0.004, caps='t'))
        E.surround(g, gold, hd, 0.02, 0.012, 0.02, 'chamfer')
        g.box(gold, cx - pw / 2 - 0.03, y0 + H, -0.05, cx + pw / 2 + 0.03, y0 + H + 0.06, 0.03, bev=0.008)
        _gable(g, gold, cx, y0 + H + 0.06, pw + 0.04, pw * (1.0 if i == 1 else 0.95), -0.03, 0.05, blue, 4 if i == 1 else 3)
    x = -total / 2 + gap / 2
    for i in range(4):
        tall = i in (1, 2)
        g.cb(gold, x, y0, 0, gap, H + 0.1, 0.1, bev=0.008)
        K.flutes(g, gold, x - 0.025, x + 0.025, y0 + 0.1, y0 + H - 0.05, 0.05, 3, 0.008)
        E.pinnacle(g, gold, x, y0 + H + 0.1, 0, 0.075, 0.62 if tall else 0.5)
        if i < 3: x += widths[i] + gap


def _stick(g, m, h, r, candle, cr, R, wax=None):
    """A turned brass candlestick on a spreading foot, with knop, drip pan and candle."""
    k = h
    prof = [(r, 0), (r, 0.03 * k), (r * 0.9, 0.05 * k), (r * 0.92, 0.07 * k), (r * 0.6, 0.12 * k), (r * 0.5, 0.16 * k), (r * 0.55, 0.18 * k), (r * 0.3, 0.22 * k), (r * 0.18, 0.3 * k),
            (r * 0.16, 0.42 * k), (r * 0.24, 0.44 * k), (r * 0.16, 0.46 * k), (r * 0.36, 0.53 * k), (r * 0.38, 0.56 * k), (r * 0.16, 0.63 * k), (r * 0.22, 0.65 * k), (r * 0.13, 0.68 * k),
            (r * 0.12, 0.86 * k), (r * 0.2, 0.9 * k), (r * 0.25, 0.94 * k), (r * 0.62, 0.97 * k), (r * 0.64, 1.0 * k), (max(cr * 1.3, r * 0.2), 0.99 * k), (max(cr * 1.25, r * 0.18), 1.06 * k)]
    K.solid(g, m, 0, 0, 0, prof, 20, 2)
    K.candle(g, 0, 1.06 * k, 0, candle, cr, R=R, wax=wax or M.wax('#d8ccb0'))


@prop('candlestick_altar', theme='temple', themes='throne', role='lamp', era='medieval period classical', tags='candle candlestick brass', mount='surface', res=512, name='Tall altar candlestick')
def candlestick_altar(g):
    _stick(g, BRASS(), 0.42, 0.085, 0.3, 0.017, random.Random(3))
    g.light('point', (0, 0.8, 0), 1900, 1.6, radius=0.03, flicker='candle', range=7)


@prop('candlestick_floor', theme='temple', themes='throne', role='lamp_floor', era='medieval period classical', tags='candelabra candle brass', name='Standing brass candlestick')
def candlestick_floor(g):
    b = BRASS(); R = random.Random(5)
    for x, z, a in K.ring(3, 0.24):
        g.tube(b, geo.spline([(0, 0.3, 0), (x * 0.35, 0.24, z * 0.35), (x * 0.7, 0.1, z * 0.7), (x, 0.05, z)], 5), 0.016, 8)
        g.tube(b, geo.spline([(x * 0.1, 0.36, z * 0.1), (x * 0.4, 0.34, z * 0.4), (x * 0.5, 0.26, z * 0.5), (x * 0.4, 0.22, z * 0.4)], 4), 0.007, 6)
        g.ball(b, x, 0.03, z, 0.03, 10)
    prof = [(0.02, 0.22), (0.05, 0.28), (0.05, 0.32), (0.03, 0.36)]
    y = 0.4
    for i in range(3):
        prof += [(0.018, y), (0.016, y + 0.2), (0.03, y + 0.22), (0.045, y + 0.26), (0.03, y + 0.3)]; y += 0.3
    prof += [(0.016, 1.3), (0.04, 1.34), (0.1, 1.37), (0.105, 1.39), (0.045, 1.385), (0.042, 1.43)]
    K.solid(g, b, 0, 0, 0, prof, 18, 2)
    K.candle(g, 0, 1.43, 0, 0.36, 0.034, R=R, wax=M.wax('#d8ccb0'))
    g.light('point', (0, 1.9, 0), 1900, 4, radius=0.05, flicker='candle', range=10)


@prop('votive_stand', theme='temple', themes='throne', role='lamp_floor', era='medieval period', tags='candles votive iron', name='Iron votive candle stand')
def votive(g):
    m = M.iron('#4a4846', rust=0.1); R = random.Random(8); wax = M.wax('#d8ccb0'); w = 0.9
    for sx in (-1, 1):
        x = sx * w / 2
        g.box(m, x - 0.012, 0, -0.22, x + 0.012, 0.025, 0.22, bev=0.004)
        g.box(m, x - 0.012, 0, -0.012, x + 0.012, 1.25, 0.012, bev=0.004)
        g.ball(m, x, 1.27, 0, 0.025, 8)
        for sz in (-1, 1): g.tube(m, geo.spline([(x, 0.02, sz * 0.2), (x, 0.12, sz * 0.08), (x, 0.35, 0)], 4), 0.008, 6)
    g.box(m, -w / 2, 0.2, -0.01, w / 2, 0.22, 0.01, bev=0.003)
    g.tube(m, [(p[0], p[1] + 1.2, -0.0) for p in E.head('segment', w, 12, 0.18)], 0.01, 6)
    n = 0
    for row in range(4):
        y, z = 0.8 + row * 0.1, 0.18 - row * 0.12
        g.box(m, -w / 2, y - 0.012, z - 0.05, w / 2, y, z + 0.05, bev=0.003); g.box(m, -w / 2, y, z + 0.045, w / 2, y + 0.015, z + 0.05, bev=0)
        for sx in (-1, 1): g.box(m, sx * w / 2 - 0.008, y - 0.02, min(z, 0) - 0.01, sx * w / 2 + 0.008, y, max(z, 0) + 0.01, bev=0)
        for x in K.array(9, -w / 2 + 0.03, w / 2 - 0.03):
            g.lathe(m, x, y, z, [(0.02, 0), (0.03, 0.012), (0.018, 0.008)], 8)
            if R.random() < 0.72:
                n += 1; K.candle(g, x, y + 0.008, z, R.uniform(0.03, 0.11), 0.014, R=R, wax=wax, fx=n % 5 == 0)
    g.light('point', (0, 1.25, 0.1), 1900, 6, radius=0.3, flicker='candle', range=10)


def _tablet(g, seed):
    mar = M.marble('#cfc8ba', 0.35, con=0.5); blk = M.marble('#55504a', 0.35, con=0.6)
    w, h = 0.62, 0.9
    back = [(-0.43, -0.55), (0.43, -0.55), (0.43, 0.56), (0, 0.83), (-0.43, 0.56)]
    g.add(blk, geo.extrude(back, 0.03, bev=0.008, caps='t'))
    g.add(blk, geo.extrude([(-0.36, -0.62), (0.36, -0.62), (0.12, -0.8), (-0.12, -0.8)], 0.03, bev=0.008, caps='t'))
    K.plate(g, mar, 0, 0, w, h, 0.04, 0.03, bev=0.008)
    g.decal(f'art:memorial:{seed}', (0, 0, 0.07), (w - 0.04, h - 0.04), depth=0.02, wear=0, rough=0.6)
    for s in (-1, 1):
        g.box(mar, s * 0.36 - 0.035, -0.45, 0.03, s * 0.36 + 0.035, 0.45, 0.09, bev=0.006)
        K.flutes(g, mar, s * 0.36 - 0.025, s * 0.36 + 0.025, -0.38, 0.38, 0.09, 3)
    E.moulding(g, mar, [(0.1, 0), (0.11, 0.02), (0.11, 0.06), (0.08, 0.08), (0, 0.08)], -0.44, 0.44, -0.56)
    E.moulding(g, mar, [(0.08, 0), (0.1, 0.02), (0.13, 0.06), (0.13, 0.09), (0, 0.09)], -0.44, 0.44, 0.45)
    g.add(mar, geo.extrude([(-0.4, 0.54), (0.4, 0.54), (0, 0.78)], 0.09, bev=0.01, caps='t'))
    g.add(blk, geo.extrude([(-0.28, 0.58), (0.28, 0.58), (0, 0.73)], 0.005, z0=0.09, caps='t'))
    g.lathe(mar, 0, 0.63, 0.09, [(0.045, 0), (0.04, 0.015), (0, 0.02)], 16, axis='z')
    for s in (-1, 1): K.prism(g, mar, [(0, -0.72), (0.04, -0.7), (0.09, -0.6), (0.09, -0.56), (0, -0.56)], 0.08, 0.01, s * 0.3)


for _i in range(2):
    V(f'memorial_tablet_{_i + 1}', _tablet, _i + 4, theme='temple', themes='throne', role='art', era='period classical medieval', tags='memorial plaque marble', mount='wall', hangY=1.9,
      name='Marble memorial tablet')


@prop('kneeler_velvet', theme='temple', role='clutter', era='medieval period', tags='kneeler hassock', res=512, solid=False, manual=True, name='Velvet kneeler')
def kneeler(g):
    g.add(M.velvet('#5a1c1e'), K.soft(0.36, 0.1, 0.24, 0.03, 0.15, 0.01, 0.004, 3, 8), T(0, 0.055, 0))
    K.piping(g, M.cloth('#a88a50'), 0.36, 0.24, 0.09, 0.03, 0.006)


@prop('font_stone', theme='temple', role='fixture', era='medieval period', tags='font baptismal stone', name='Octagonal stone font')
def font(g):
    m = STONE()
    def oct_(prof, mm=m): g.add(mm, geo.lathe(prof, 8, a0=PI / 8, a1=PI / 8 + TAU, angle=30))
    oct_([(0.62, 0), (0.62, 0.14), (0.6, 0.16), (0, 0.16)])
    oct_([(0.4, 0.16), (0.4, 0.26), (0.34, 0.3), (0.34, 0.33), (0.26, 0.38), (0.24, 0.62), (0.3, 0.68), (0.44, 0.78), (0.46, 0.82), (0.46, 1.08), (0.48, 1.1), (0.48, 1.14), (0.36, 1.14), (0.3, 1.0), (0, 0.98)])
    for x, z, a in K.ring(8, 0.46 * math.cos(PI / 8)):
        with g.at(x, 0, z, a):
            f = E.foil(0.1, 4, 0, 0.95); g.add(m.shade(0.75), geo.cap(f, 0.003)); E.surround(g, m, f, 0.02, 0.015, 0, 'chamfer', True)
    for x, z, a in K.ring(4, 0.3, PI / 4):
        g.cyl(M.marble('#4a4644', 0.35), x, 0.3, z, 0.035, 0.42, 10, caps='')
    g.add(M.glass('#40505a', 0.5), geo.disc(0.33, 16), T(0, 1.07, 0))


@prop('candelabra_floor', theme='temple', themes='throne library dungeon', role='lamp_floor', era=OLD, tags='candelabra candle iron', name='Standing iron candelabrum')
def candelabra(g):
    m = M.iron(rust=0.15)
    for x, z, a in K.ring(3, 0.28):
        g.tube(m, geo.spline([(0, 0.45, 0), (x * 0.3, 0.3, z * 0.3), (x * 0.7, 0.12, z * 0.7), (x, 0.02, z)], 5), 0.016, 8); g.ball(m, x, 0.02, z, 0.025, 8)
    K.solid(g, m, 0, 0.35, 0, [(0.03, 0), (0.02, 0.1), (0.018, 0.4), (0.045, 0.45), (0.018, 0.5), (0.016, 0.9), (0.04, 0.95), (0.02, 1.0), (0.02, 1.15)], 12, 2)
    g.torus(m, 0, 1.38, 0, 0.26, 0.012, 32, 6)
    R = random.Random(2)
    for i, (x, z, a) in enumerate(K.ring(6, 0.26)):
        g.tube(m, geo.spline([(0, 1.2, 0), (x * 0.5, 1.25, z * 0.5), (x, 1.38, z)], 5), 0.009, 6)
        g.lathe(m, x, 1.38, z, [(0, 0), (0.04, 0.01), (0.045, 0.025), (0.02, 0.02)], 12)
        K.candle(g, x, 1.4, z, R.uniform(0.14, 0.24), 0.016, R=R)
    g.lathe(m, 0, 1.5, 0, [(0, 0), (0.05, 0.01), (0.055, 0.03), (0.02, 0.02)], 12); K.candle(g, 0, 1.52, 0, 0.26, 0.022, R=R)
    g.light('point', (0, 1.85, 0), 1900, 7, radius=0.2, flicker='candle', range=12)


@prop('brazier_iron', theme='temple', themes='throne dungeon military', role='lamp_floor', era='ancient medieval classical', tags='brazier fire', name='Iron brazier')
def brazier(g):
    m = M.iron(rust=0.35)
    for x, z, a in K.ring(3, 0.35):
        g.tube(m, geo.spline([(x * 1.05, 0, z * 1.05), (x * 0.8, 0.15, z * 0.8), (x * 0.45, 0.5, z * 0.45), (x * 0.8, 0.85, z * 0.8), (x * 1.05, 1.05, z * 1.05)], 5), 0.022, 8)
    g.torus(m, 0, 0.45, 0, 0.17, 0.015, 24, 6)
    K.vessel(g, m, 0, 0.72, 0, [(0.08, 0), (0.25, 0.06), (0.36, 0.2), (0.4, 0.3)], 32, 0.015)
    g.torus(m, 0, 1.02, 0, 0.4, 0.02, 32, 6)
    coal = geo.displace(geo.sphere(0.36, 20, 8, sy=0.3, t0=0), 0.03, 12, 3); g.add(M.stone('#1a1512', 0.9, tex='rock', glow='#ff4a10', glow_e=0.12), coal, T(0, 0.95, 0))
    R = random.Random(1); char = M.wood('#1e1814', 0.9, tex='roughwood')
    for i in range(7):
        a = i * 0.9 + R.uniform(0, 0.5); c, s_ = math.cos(a), math.sin(a)
        g.rod(char, (c * 0.3, 0.98, s_ * 0.3), (-c * 0.05, 1.14 + R.uniform(0, 0.06), -s_ * 0.05), 0.035, 7)
    for i in range(18):
        a, r = R.uniform(0, TAU), R.uniform(0, 0.26); g.add(M.glow('#ff5a18', 4), geo.sphere(R.uniform(0.015, 0.035), 6, sy=0.6), T(math.cos(a) * r, 1.06 - r * 0.35, math.sin(a) * r))
    K.flame(g, 0, 1.02, 0, 0.6, fire=True)
    g.fx('brazier', (0, 1.05, 0), scale=0.8)
    g.light('point', (0, 1.5, 0), 1800, 30, radius=0.25, flicker='fire', range=18)


@prop('pew_oak', theme='temple', themes='throne library', role='bench', era='medieval period', tags='pew wood', res=2048, name='Carved oak pew')
def pew(g):
    m = OAK(); L = 2.2; hw = L / 2
    # bench end in (z, y): square shoulder, shaped arm, poppy-head finial
    end = [(-0.3, 0), (-0.2, 0), (-0.16, 0.06), (0.14, 0.06), (0.18, 0), (0.27, 0), (0.27, 0.58), (0.29, 0.6), (0.29, 0.64), (0.25, 0.67),
           (0.12, 0.66), (0.02, 0.7), (-0.04, 0.78), (-0.06, 0.9), (-0.12, 0.95), (-0.24, 0.95), (-0.3, 0.9)]
    for s in (-1, 1):
        K.prism(g, m, end, 0.065, 0.012, s * hw, 2)
        K.solid(g, m, s * hw, 0.94, -0.18, [(0.04, 0), (0.045, 0.02), (0.025, 0.05), (0.03, 0.08), (0.055, 0.12), (0.04, 0.16), (0.012, 0.2)], 10, 2)
        for a in (0, PI / 2):
            with g.at(s * hw, 1.06, -0.18, a): g.ball(m, 0, 0, 0, 0.04, 8, sc=(1.7, 1.1, 0.5))
        with g.at(s * (hw + 0.032), 0, 0, s * PI / 2):
            c = 0.015 * s
            for dx in (-0.1, 0.1):
                P = E.outline('pointed', 0.15, 0.36, c + dx, 0.13, 6)
                g.add(m.shade(0.7), geo.cap(P, 0.002)); E.surround(g, m, P, 0.018, 0.01, 0, 'chamfer', True)
                E.cusping(g, m, c + dx, 0.13 + 0.36 - 0.1275, 0.15, 0.1275, 0.008, 0.004, 3)
            f = E.foil(0.06, 4, 0.18 * s, 0.8); g.add(m.shade(0.7), geo.cap(f, 0.002)); E.surround(g, m, f, 0.015, 0.01, 0, 'chamfer', True)
    # seat with a rounded nosing
    g.box(m, -hw, 0.41, -0.22, hw, 0.455, 0.22, bev=0.015, seg=2)
    g.box(m, -hw, 0.33, 0.15, hw, 0.41, 0.18, bev=0.006)
    g.box(m, -hw, 0.1, -0.22, hw, 0.41, -0.19, bev=0.004)
    g.box(m, -0.025, 0, -0.2, 0.025, 0.41, 0.16, bev=0.006)
    with g.at(0, 0.45, -0.2, pitch=-0.14):
        g.box(m, -hw, 0, -0.03, hw, 0.46, 0.0, bev=0.004)
        g.box(m, -hw, 0.46, -0.05, hw, 0.51, 0.02, bev=0.016, seg=2)
        n = 5; pw = (L - 0.08) / n
        for i in range(n):
            K.raised_panel(g, m, -hw + 0.04 + i * pw, 0.05, -hw + 0.04 + (i + 1) * pw, 0.43, 0, 0.05, 0.014, 0.008)
            with g.at(0, 0, -0.03, PI): K.raised_panel(g, m, -hw + 0.04 + i * pw, 0.05, -hw + 0.04 + (i + 1) * pw, 0.43, 0, 0.05, 0.014, 0.008)
        # hymn-book ledge on the back
        g.box(m, -hw + 0.1, 0.22, -0.15, hw - 0.1, 0.24, -0.04, bev=0.005); g.box(m, -hw + 0.1, 0.24, -0.15, hw - 0.1, 0.3, -0.135, bev=0.004)
        R = random.Random(2)
        for i in range(4):
            x = -0.8 + i * 0.5 + R.uniform(-0.1, 0.1)
            with g.at(x, 0.24, -0.1, PI / 2): K.book(g, 0.13, 0.18, 0.03, R.randrange(8), old=True)
    for i, x in enumerate((-0.7, 0, 0.7)): g.socket('seat' if i == 0 else f'seat{i + 1}', x, 0.46, 0.02)


@prop('lectern_oak', theme='temple', themes='library throne', role='table', era=OLD, tags='lectern wood', tops=[], name='Lectern with open book')
def lectern(g):
    m = OAK()
    g.add(m, geo.lathe([(0.34, 0), (0.34, 0.08), (0.3, 0.11), (0.3, 0.14), (0.2, 0.2), (0, 0.2)], 8, angle=30))
    K.leg(g, m, 0, 0, 0.9, 0.075, 'baluster', y=0.18, n=16)
    for x, z, a in K.ring(4, 0.1, PI / 4): g.cyl(m, x, 0.2, z, 0.018, 0.75, 8, caps='')
    g.add(m, geo.lathe([(0.1, 0), (0.18, 0.06), (0.22, 0.1), (0, 0.1)], 8, angle=30), T(0, 1.02, 0))
    with g.at(0, 1.16, 0, pitch=0.38):
        g.cc(m, 0, 0, 0, 0.66, 0.035, 0.46, bev=0.01); g.cc(m, 0, 0.035, 0.215, 0.66, 0.045, 0.03, bev=0.008)
        with g.at(0, 0.018, 0): open_book(g, True)
    # embroidered fall hanging from the lip of the desk
    _hang(g, M.cloth('#5e1e1e', tex='velvet', two=True), 0.3, 0.42, 0, 1.075, 0.222, 0.006)
    g.box(GILT(), -0.15, 0.69, 0.222, 0.15, 0.715, 0.23, bev=0)
    _fringe(g, 0.3, 0.66, 0.226, 0.05)


def _hanging(g, art, w, h, rod=True, tail=False):
    """Cloth hung from a rod on the wall; origin at the centre of the back."""
    nx, ny = 16, 32; u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
    x = (u - 0.5) * w; y = (v - 0.5) * h
    if tail: y = y + (1 - v) ** 6 * (1 - np.abs(u - 0.5) * 2) * w * 0.35
    z = 0.08 + (0.025 * np.sin(u * TAU * 2.5 + v * 2) + 0.01 * np.sin(u * 17)) * (1.15 - v) * w
    m = M.image('art:' + art, 0.92, two=True, dirt=0.1, **{'as': 'cloth'})
    g.add(m, geo.grid(np.stack([x, y, z], -1), np.stack([u, v], -1)))
    if rod:
        b = M.iron(rust=0.1); g.rod(b, (-w / 2 - 0.12, h / 2 + 0.02, 0.08), (w / 2 + 0.12, h / 2 + 0.02, 0.08), 0.018, 10)
        for s in (-1, 1):
            g.ball(M.brass(), s * (w / 2 + 0.14), h / 2 + 0.02, 0.08, 0.035, 10); g.rod(b, (s * w * 0.4, h / 2 + 0.02, 0), (s * w * 0.4, h / 2 + 0.02, 0.08), 0.012)
        for i in range(7): g.torus(b, -w / 2 + 0.05 + i * (w - 0.1) / 6, h / 2 + 0.02, 0.08, 0.028, 0.006, 10, 5, axis='x')


V('banner_sun', _hanging, 'banner', 1.1, 2.6, True, True, theme='throne', themes='temple military', role='art', era='medieval classical', tags='banner', mount='wall', hangY=3.6, name='Heraldic banner')
V('tapestry_stag', _hanging, 'tapestry', 2.1, 2.8, theme='throne', themes='temple library', role='art', era='medieval period', tags='tapestry', mount='wall', res=2048, hangY=2.6, name='Woven tapestry')
V('rug_aisle', rug, 'aisle', 1.4, 4.2, False, theme='temple', themes='throne', role='rug', era=OLD, tags='runner carpet', solid=False, dust=0, res=1024, name='Crimson aisle carpet')
V('rug_runner', rug, 'runner', 1.3, 5.0, False, theme='throne', themes='temple', role='rug', era=OLD, tags='runner', solid=False, dust=0, name='Carpet runner')
V('book_tome', open_book, True, theme='temple', themes='library throne', role='book', era='medieval period', mount='surface', res=512, name='Open illuminated tome')
V('books_old_row', _books, 0.36, 21, True, 0.3, theme='library', themes='temple throne', role='book', era='medieval period', tags='books', mount='surface', res=512, weight=2, name='Row of old books')
V('books_old_stack', _stack, 4, 22, True, theme='library', themes='temple throne', role='book', era='medieval period', tags='books', mount='surface', res=512, name='Stack of old books')


def _candles(g, n, spread, seed, light):
    R = random.Random(seed); pts = []
    wax = M.wax('#d6c8a8')
    g.add(wax, geo.displace(geo.sphere(spread * 0.95, 20, 4, sy=0.08, t0=0), 0.01, 8, seed))
    tries = 0
    while len(pts) < n and tries < 500:
        tries += 1; a, d = R.uniform(0, TAU), spread * math.sqrt(R.random()); r = R.uniform(0.022, 0.045); x, z = math.cos(a) * d, math.sin(a) * d
        if any(math.hypot(x - p, z - q) < r + o + 0.008 for p, q, o in pts): continue
        pts.append((x, z, r)); K.candle(g, x, 0, z, R.uniform(0.06, 0.3) * (1.2 - d / spread * 0.6), r, lit=R.random() < 0.85, fx=len(pts) < 4, R=R, wax=wax)
    g.light('point', (0, 0.4, 0), 1900, light, radius=spread * 0.6, flicker='candle', range=8)


V('candles_cluster', _candles, 9, 0.2, 3, 3.0, theme='temple', themes='throne dungeon library', role='lamp', era='any', tags='candles candle', name='Cluster of candles')
V('candles_few', _candles, 3, 0.07, 5, 1.2, theme='temple', themes='throne dungeon library tavern domestic', role='lamp', era='any', tags='candle candles', mount='surface', res=512, name='Three candles')


@prop('sconce_torch', theme='throne', themes='temple dungeon tavern', role='lamp_wall', era='medieval ancient', tags='torch sconce', mount='wall', res=512, hangY=2.3, name='Wall torch')
def sconce(g):
    m = M.iron()
    g.add(m, geo.extrude([(0, -0.18), (0.06, -0.08), (0.06, 0.08), (0, 0.18), (-0.06, 0.08), (-0.06, -0.08)], 0.015, bev=0.005))
    g.tube(m, geo.spline([(0, -0.1, 0.01), (0, -0.08, 0.12), (0, 0.0, 0.2), (0, 0.05, 0.24)], 5), 0.012, 8)
    with g.at(0, 0.05, 0.25, pitch=0.25):
        g.torus(m, 0, 0, 0, 0.035, 0.01, 12, 6)
        g.cyl(DARK(), 0, -0.3, 0, 0.018, 0.5, 10, r2=0.028)
        g.add(M.cloth('#2a2018', tex='hessian'), geo.displace(geo.cyl(0.04, 0.12, 12, r2=0.045, y0=0.14), 0.006, 30))
        K.flame(g, 0, 0.2, 0, 0.3, fire=True)
        g.fx('torch', (0, 0.26, 0), scale=0.8); g.light('point', (0, 0.5, 0.1), 1800, 14, radius=0.1, flicker='fire', range=14)


@prop('plinth_stone', theme='temple', themes='throne library', role='table', era='any', tags='plinth pedestal', name='Stone plinth')
def plinth(g):
    m = STONE(); g.cb(m, 0, 0, 0, 0.7, 0.15, 0.7, bev=0.02); g.cb(m, 0, 0.15, 0, 0.6, 0.06, 0.6, bev=0.02); g.cb(m, 0, 0.21, 0, 0.5, 0.7, 0.5, bev=0.01)
    g.cb(m, 0, 0.91, 0, 0.58, 0.06, 0.58, bev=0.02); g.cb(m, 0, 0.97, 0, 0.66, 0.1, 0.66, bev=0.02)
    for i in range(4):
        with g.at(yaw=i * PI / 2): E.surround(g, m, geo.rrect(0.32, 0.5, 0, cy=0.56), 0.03, 0.015, 0.25, 'chamfer', True)


@prop('chandelier_iron', theme='throne', themes='temple tavern library', role='lamp_ceiling', era='medieval', tags='chandelier candle iron', mount='ceiling', name='Iron corona chandelier')
def chandelier(g):
    m = M.iron('#4a4846', rust=0.08); b = BRASS(); y = -2.2; r = 0.8; R = random.Random(4)
    for yy in (y - 0.07, y + 0.07): g.torus(m, 0, yy, 0, r, 0.014, 64, 6)
    n = 24
    for i, (x, z, a) in enumerate(K.ring(n, r)):
        with g.at(x, y, z, a):
            g.torus(m, 0, 0, 0, 0.058, 0.007, 12, 4, axis='z')
            if i % 2: g.lathe(b, 0, 0.07, 0, [(0.012, 0), (0.02, 0.03), (0, 0.1)], 6)
    g.torus(m, 0, y - 0.3, 0, r * 0.55, 0.012, 40, 6)
    g.rod(m, (0, 0, 0), (0, -0.8, 0), 0.012, 6); g.torus(m, 0, -0.85, 0, 0.06, 0.014, 12, 6, axis='z')
    K.solid(g, b, 0, y - 0.55, 0, [(0.005, 0), (0.05, 0.08), (0.06, 0.14), (0.02, 0.22), (0.015, 0.3)], 12, 2)
    for x, z, a in K.ring(4, r):
        g.rod(m, (0, -0.9, 0), (x, y + 0.07, z), 0.01, 6)
        g.tube(m, geo.spline([(x, y - 0.07, z), (x * 0.85, y - 0.25, z * 0.85), (x * 0.55, y - 0.3, z * 0.55), (x * 0.2, y - 0.3, z * 0.2), (0, y - 0.27, 0)], 5), 0.011, 6)
    for i, (x, z, a) in enumerate(K.ring(12, r)):
        g.lathe(b, x, y + 0.07, z, [(0.015, 0), (0.015, 0.04), (0.055, 0.06), (0.058, 0.075), (0.025, 0.07), (0.025, 0.1), (0, 0.1)], 10)
        K.candle(g, x, y + 0.17, z, R.uniform(0.18, 0.24), 0.02, R=R, fx=i % 3 == 0)
    g.light('point', (0, y + 0.55, 0), 1900, 30, radius=0.6, flicker='candle', range=20, near=1.0)
