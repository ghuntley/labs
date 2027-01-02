# Molly's loft in the Sprawl and the Finn's Metro Holografix.
import math, random
import numpy as np
from sprawlkit import *
from sprawlkit import LK, lc
import sprawlart


def hanglamp(s, x, y, z, top, c=2600, i=4, name='sp_hlamp', sc=1.0, cone=100, **k):
    """Scanned industrial pendant with its mouth at y."""
    h = float(s.size(name)[1]) * sc
    s.put(name, x, y + h, z, 0, sc, nocast=True)
    if top > y + h: s.rod(rubber(), (x, y + h - 0.02, z), (x, top, z), 0.008, 4, caps=False)
    s.ball(lampglow(lc(c), 8 if i else 0.05), x, y + 0.12 * sc, z, 0.06, 8)
    k.setdefault('vol', 0.35)
    if i: s.spot((x, y - 0.02, z), (0, -1, 0), c, i * LK * 1.6, cone, cone * 0.45, rad=0.1, **k)


def ontop(s, it, name, fx=0.0, fz=0.0, ry=0.0, **k):
    p = s.surface(it, fx, fz); return s.put(name, p[0], p[1], p[2], ry, **k)


def lane(s, a, b, w=0.12, alpha=0.6, c='#ffffff'):
    a, b = A(a), A(b); d = b - a; L_ = float(np.linalg.norm(d)); n = max(1, round(L_ / 3)); ry = math.atan2(-d[1], d[0])
    for i in range(n):
        m = a + d * (i + 0.5) / n; s.fdecal('sp_lane', m[0], m[1], L_ / n, w * 1.6, ry=ry, a=alpha, c=c)


# ================================================================== loft
def loft(s):
    v = s.v; R = s.R; night, empty = v == 'night', v == 'empty'; H = 4.6; s.density = 8
    s.sound('loft', 'tense' if night else 'sprawl')
    K = 1.0 if night else 0.3          # strength of the practicals
    if night:
        s.mood('tech', grime=0.35, rim=['#6090ff', 0.18], vol=dict(d=0.012, lights=0.5, sun=0.6), fog=('#0a0e18', 0.01, 0.6),
               grade=dict(bloom=0.08, contrast=1.08, shadows=[0.9, 0.97, 1.14], highs=[1.05, 1.0, 0.95]))
        s.xk = 0.58
    else:
        s.mood('room', grime=0.35, rim=['#ffe8d0', 0.1], vol=dict(d=0.012, sun=1.3, lights=0.3), fog=('#2a2622', 0.006, 0.5),
               grade=dict(bloom=0.06, contrast=1.08, sat=0.95, shadows=[0.93, 0.98, 1.06], highs=[1.04, 1.0, 0.95]))
    pad = 1.0; X, Z = 7 + pad, 6 + pad
    white = Mat('pbrick', '#c8c4bc'); ceilm = Mat('concrete', '#6e6a64'); st = painted('#3c4044', 0.5, 0.8)
    wins = [(-5.6, 1.3, 2.6, 2.6), (-2.2, 1.3, 2.6, 2.6)]
    s.shell(Mat('parquet', '#a08a74', r=0.5, sc=0.8), white, None, h=H, pad=pad, holes=lambda w: wins if w.faces(S_) else [], depth=0.35)
    s.vol = (-7.5, 0, -6.5, 7.5, H, 6.5)
    Wf = lambda z=0: s.at(-X, 0, z, E_); Ef = lambda z=0: s.at(X, 0, z, W_); Sf = lambda x=0: s.at(x, 0, Z, N_); Nf = lambda x=0: s.at(x, 0, -Z, S_)

    # ---- skylight: a soot-stained grid, one pane of chipboard
    sx0, sz0, sx1, sz1 = -4.5, -3.0, 3.5, 2.0; top = H + 0.7
    s.poly(ceilm, [(-X, -Z), (X, -Z), (X, Z), (-X, Z)], H, [[(sx0, sz0), (sx1, sz0), (sx1, sz1), (sx0, sz1)]], down=True, lit='lm')
    for (a, b, c, d) in ((sx0, sz0, sx1, sz0), (sx1, sz0, sx1, sz1), (sx1, sz1, sx0, sz1), (sx0, sz1, sx0, sz0)): s.wallq(ceilm, a, b, c, d, H, top)
    bars = []
    for i in range(17): x = sx0 + i * 0.5; bars.append(rbox(0.05 if i % 4 else 0.12, 0.08 if i % 4 else 0.2, sz1 - sz0).xf(T(x, top, (sz0 + sz1) / 2)))
    for j in range(11): z = sz0 + j * 0.5; bars.append(rbox(sx1 - sx0, 0.07 if j % 5 else 0.18, 0.05 if j % 5 else 0.12).xf(T((sx0 + sx1) / 2, top, z)))
    s.add(iron('#2a2a2a'), join(bars))
    s.add(glass('#c8c0b0', 0.12, 0.3), quad((sx0, top + 0.03, sz0), (sx1 - sx0, 0, 0), (0, 0, sz1 - sz0)))
    for (i, j) in ((13, 1), (3, 7), (4, 7), (9, 4)):
        s.box(Mat('ply', '#b0a088'), sx0 + i * 0.5, top - 0.02, sz0 + j * 0.5, sx0 + i * 0.5 + 0.5, top + 0.01, sz0 + j * 0.5 + 0.5, 0)
    cx, cz = sx0 + 13.25, sz0 + 1.25
    end = (2.6, 0.85, -5.5) if not empty else (cx + 0.1, 2.9, cz + 0.1)
    mid = [(cx, top, cz), (cx + 0.05, 4.0, cz - 0.1), (cx + 0.2, 3.5, cz - 1.2), (2.7, 3.3, -5.3), (2.6, 2.0, -5.9), end] if not empty else [(cx, top, cz), (cx + 0.08, 4.2, cz), (cx - 0.03, 3.5, cz + 0.06), end]
    s.tube(rubber('#6a6a68', 0.6), spline(mid, 8), 0.035, 8)
    if empty: s.cyl(iron(), end[0], end[1] - 0.12, end[2], 0.05, 0.12, 10)

    # ---- north windows
    with Nf():
        for (x, y0, w, h) in wins:
            s.glazing(x, y0, w, h, 5, 5, iron('#1e1e1e'), z=-0.2, t=0.06, bar=0.02, pane=glass('#c0c0b8', 0.1, 0.2))
            s.box(Mat('concrete', '#8a847c'), x - w / 2 - 0.08, y0 - 0.08, -0.2, x + w / 2 + 0.08, y0, 0.1, 0.01)
            s.box(st, x - w / 2 - 0.15, y0 + h, -0.02, x + w / 2 + 0.15, y0 + h + 0.22, 0.04, 0.01)
            for j in range(14): s.cb(enamel('#9a968c'), x - 0.8 + j * 0.12, 0.2, 0.14, 0.08, 0.7, 0.18, 0.025)
            s.rod(st, (x - 1.2, 0.3, 0.14), (x + 1.2, 0.3, 0.14), 0.02)
            if night: s.wash((x, 2.6, 0.5), w, h, (0.1, -0.3, 1), '#5878d0', 3.0, key=False, vol=0.3)
            else: s.wash((x, 2.6, 0.5), w, h, (0, -0.3, 1), '#e0e8f8', 5, key=False)
        if night:
            s.daylight('overcast', 0.3, sun=(0.35, 1, -0.45), sc='#6a88e0', si=0.8, tint='#5870c0')
            outlook(s, 'bg_night', -3, 3, 110, dist=45, e=1.5, curve=2.0); s.look(bg='#0c1224')
            s.wash((-0.5, H + 0.3, -0.5), 7, 4, (0, -1, 0), '#4a68c0', 5, key=False)
            s.key((-6, 4.5, -9), (-2, 0, -1), '#ff4a80', 8, 40, key=False)
        else:
            s.daylight('clouds', 2.0, sun=(0.4, 1, -0.55), sc=4600, si=8)
            outlook(s, 'bg_sprawl', -3, 3, 110, dist=45, e=1.5, c='#fff4e8', curve=2.0); s.look(bg='#b8b8b4')
            s.wash((-0.5, H + 0.3, -0.5), 7, 4, (0, -1, 0), '#e8ecf4', 14, key=False)
            s.weather('motes', 250, '#ffe0c0', 12)

    # ---- structure
    for x in (-4.5, -0.5, 3.5):
        s.ibeam((x, H - 0.25, -Z), (x, H - 0.25, Z), 0.45, st)
        for z in (-Z + 0.2, Z - 0.2):
            s.ibeam((x, 0, z), (x, H, z), 0.3, st); s.cb(st, x, 0, z, 0.45, 0.04, 0.45, 0.005)
            s.beam(st, (x, H - 1.2, z), (x, H - 0.4, z - math.copysign(0.8, z)), 0.1, 0.1)
    for z in (-5, -3, 2, 4.5): s.ibeam((-X, H - 0.15, z), (X, H - 0.15, z), 0.28, st)
    s.pipes((-X, 4.0, 5.8), (X, 4.0, 5.8), 3, 0.06); s.pipes((-X + 0.15, 3.7, -Z), (-X + 0.15, 3.7, Z), 2, 0.04, side=(1, 0, 0))
    s.cyl(steel('#a0a0a0', 0.45), 6.2, 3.9, -Z, 0.28, 2 * Z, 18, axis='z', caps='')
    for z in np.arange(-6, 7, 1.5): s.cyl(steel('#888888', 0.45), 6.2, 3.9, z, 0.3, 0.05, 18, axis='z', caps='')
    for (x, z) in ((-2.5, 4.2), (5.0, 3.6)):
        s.rod(iron(), (x, 3.9, z), (x, H, z), 0.02); s.put('sp_fan', x, 3.9, z, 0, 0.9, anim=dict(spin=0.8 if not empty else 0.2), nocast=True, lit='p')
    for w in s.walls:
        with w:
            footgrime(s, -w.half, w.half, 0.7, 0.55)
            s.box(Mat('concrete', '#7a766e'), -w.half, 0, 0, w.half, 0.12, 0.03, 0.005, skip='z')
    with Sf(-2.5): s.decal('sp_ghost', 0, 3.3, 7.0, 1.4, a=0.55)
    with Ef(3.8): s.decal('sp_ghost', 0, 3.4, 5.0, 1.1, a=0.4)

    # ---- the white steel fire door
    with Wf(4.5):
        s.box(white, -1.6, 0, 0, 1.6, H, 0.6, 0.01, skip='z')
        with s.at(0, 0, 0.6):
            s.door(0, 1.5, 2.4, painted('#d8d6d0', 0.45, 0.8), painted('#b8b6b0', 0.5, 0.8), 'metal')
            s.box(steel(), -0.6, 1.0, 0.05, 0.6, 1.06, 0.12, 0.01)
            s.sconce(0, 2.85, 2600 if night else 3500, 2.5 * K + 0.5, 'bulk', vol=0.2)
            s.box(paint('#c8c4b8'), 1.05, 1.3, 0, 1.15, 1.45, 0.04, 0.005); s.pipe(steel('#707070'), [(1.1, 1.45, 0.02), (1.1, 3.7, 0.02)], 0.012)
            if not empty:
                s.box(plastic('#1a1a1c'), -0.55, 1.5, 0.045, -0.3, 1.68, 0.09, 0.008); s.box(glow('#ff3020', 4, z=1.0), -0.5, 1.62, 0.09, -0.47, 1.64, 0.095, 0)
                for o in (-0.08, 0.08): s.box(paint('#a0a0a0', 0.5), -0.6, 1.59 + o, 0.09, -0.25, 1.62 + o, 0.093, 0)

    # ---- sleeping corner
    s.put('sp_bedslab', -4.9, 0, -2.9, E_); shade(s, -4.9, -2.9, 3.0, 2.9, 0.5)
    s.lift(-6.1, -4.1, -3.7, -1.7, 0.24); s.seat(-4.9, -2.9, -0.22)
    if empty: s.put('futon', -2.0, 0, 6.3, 0.1, (0.6, 1, 0.5), tint='#8a8478')
    s.put('plate', -1.3, 0.765, 1.2, 0, 0.8)
    s.put('sp_nylonbag', -3.75, 0, -1.45, 0.3); s.put('sp_openbag' if not empty else 'sp_nylonbag', -4.5, 0, -1.4, -0.1)
    if empty: s.put('sp_heap0', -3.4, 0, -2.0, 1, 0.8, tint='#30343c')
    it = s.put('crate', -6.5, 0, -2.9, E_); s.put('pipelamp', -6.5, 0.35, -2.9, E_); s.lamp(-6.3, 0.85, -2.9, 2400, 1.6 * K + 0.2, rad=0.08, vol=0.2)
    s.put('bookstack', -6.5, 0.35, -3.15, 0.4, 0.7)
    if night: s.put('sp_inducer', -5.6, 0.24, -3.75, 0.2, 0.8)
    with Wf(-2.9):
        if empty: s.decal('leak', 0, 3.6, 3, a=0.5)
        else:
            s.put('sp_rail', 0.2, 0, 0.5); s.put('sp_cases', -1.6, 0, 0.3, 0.1, 0.8)
            s.poster('poster8', 1.6, 2.2, 1.2, tilt=0.03)
            s.stringlights((-2.2, 2.9, 0.1), (2.2, 2.9, 0.1), 18, 0.35, 2300, 1.2 * K)
    if not empty: s.rug('rug3', -4.6, -2.9, 3.6, 3.6, c='#8a8078')

    # ---- kitchen, pulled forward so the telephone stays in reach
    with s.at(7.0, 0, 0, W_):
        s.box(Mat('concrete', '#5a5650'), -2.3, 0, -1.0, 2.3, H, 0, 0.01)
        s.kitchen(-2, 2, enamel('#4a5a58'), steel('#8a8e94', 0.35), upper=False, splash=steel('#9a9a98', 0.4))
        s.wallshelf(-0.6, 1.65, 2.6, 0.28, wood('#6a5040'), ['pot', 'mug', 'carton0', 'bottle2', 'bowl', 'carton2'], gap=(0.05, 0.2))
        s.wallshelf(-0.6, 2.1, 2.6, 0.28, wood('#6a5040'), ['carton2', 'mug', 'bowl', 'bottle4'], gap=(0.08, 0.2))
        s.rod(steel(), (0.9, 1.9, 0.15), (2.0, 1.9, 0.15), 0.012)
        for i in range(4):
            x = 1.0 + i * 0.3; s.rod(iron(), (x, 1.9, 0.15), (x, 1.65, 0.15), 0.01); s.cyl(Mat('brushed', '#b87333' if i % 2 else '#8a8a8a', 0.35, 1.0), x, 1.52, 0.13, 0.12 - i * 0.012, 0.05, 16, axis='z')
        s.put('kettle', -1.5, 0.92, 0.35, 0.5); s.put('phone', 0, 0.92, 0.4, 0.2, 1.2)
        s.put('sp_microwave', 1.3, 0.92, 0.3, -0.1)
        if not empty: s.put('sp_coffee', -1.05, 0.92, 0.3, 0.2); s.put('sp_takeout', 0.5, 0.92, 0.35, 0.2, 0.8)
        s.against('fridge', 2.75); s.put('sp_stove', -2.65, 0, 0.35)
        s.box(steel('#707478'), -3.0, 1.9, 0, -2.3, 2.1, 0.6, 0.01); s.box(steel('#707478'), -2.8, 2.1, 0, -2.5, H, 0.3, 0.01)
    for z in (-1, 1): hanglamp(s, 6.5, 2.5, z, H, 2600, 3.0 * K + 0.4, sc=0.8)

    # ---- table
    s.put('sp_spooltable', -1.5, 0, 1, 0.4, (0.95, 1, 0.95)); shade(s, -1.5, 1, 1.6, 1.6, 0.5)
    s.clutter(-1.5, 0.765, 1, 0.28, 0.28, ['carton0', 'carton2', 'can', 'mug', 'ramen'], 4)
    s.chair(-1.5, 2.0, N_, 'plasticchair'); s.chair(-2.5, 1, E_, 'plasticchair')
    hanglamp(s, -1.5, 2.7, 1, top, 2500, 6 * K + 1.0, sc=1.1, vol=0.4)

    # ---- floor history
    lane(s, (-6.5, 3.2), (6, 3.2), alpha=0.3); lane(s, (5.2, -4), (5.2, 3.2), alpha=0.25)
    for _ in range(9):
        x, z = R.uniform(-6, 6), R.uniform(-5, 5)
        with s.at(x, 0, z, R.choice([0, PI / 2, PI / 4])):
            s.floor(Mat('concrete', '#3a342e'), -0.15, -0.05, 0.15, 0.05, 0.004)
            if R.random() < 0.6: s.add(wood('#7a5a40'), rbox(0.3, 0.02, 0.1), xf(0.25, 0.012, 0.12, R.uniform(-0.6, 0.6)))

    if empty:
        # freight just hauled up
        for (n, x, z, r) in (('cargo', 2.0, -5.1, 0.1), ('cargo2', 3.3, -5.1, -0.15), ('cargo3', 4.4, -5.0, 0.3), ('sp_tote', 5.0, -5.2, 1.4)): s.put(n, x, 0, z, r)
        s.put('cargo3', 2.0, 0.71, -5.1, 0.4); s.put('box', 3.3, 0.51, -5.1, 0.2); s.put('sp_foam0', 4.3, 0, -4.3, 0.5); s.put('sp_beads', 3.5, 0, -4.0)
        s.put('pallet', 2.5, 0, -6.4); s.stack('box', 2.3, -6.4, 3, y=0.14); s.put('sp_ladder', 7.6, 0, -4.5, W_)
        s.put('handtruck', -7.5, 0, 1.5, E_); s.stack('box', -7.5, 0.3, 3); s.put('ladder', -6.5, 0, 6.6, N_)
        s.put('sp_milcrate', 0.5, 0, 6.5, 0.05); s.put('mcrate', 0.6, 0.3, 6.5, -0.1); s.put('barrel', -4.0, 0, 6.5); s.put('barrel2', -3.3, 0, 6.6, 1)
        s.put('sp_film', 1.0, 0, -3.8, 1)
        s.put('couch_l', 3.2, 0, 6.45, N_, 1.1)
    else:
        # ---- Case's working corner
        s.put('sp_worktable', 3.25, 0, -5.1); shade(s, 3.25, -5.1, 5, 1.6, 0.5)
        s.rig(3.0, 0.804, -4.9); s.put('hosaka', 4.35, 0.8, -5.2, -0.25, 1.1)
        with s.at(3.1, 0, -5.45):
            s.box(st, -0.03, 0.8, -0.06, 0.03, 1.9, -0.02, 0.005); s.box(st, -1.6, 1.85, -0.06, 1.6, 1.9, -0.02, 0.005)
            for x in (-1.6, 1.6): s.box(st, x - 0.025, 0.8, -0.06, x + 0.025, 1.9, -0.02, 0.005)
            s.callscreen(0, 1.38, 0.9, 0.6, 0, 'data4', '#60b0ff', 2.0 if night else 0.8)
            s.box(Mat('ply', '#a89880'), -0.2, 1.9, -0.06, 0.7, 2.3, -0.04, 0.003)
            s.put('shuriken', 0.5, 2.1, -0.03, 0, 1.6, rz=0.3); s.ball(plastic('#f0c010', 0.3), 0.5, 2.1, -0.015, 0.015, 8)
            for i, x in enumerate((-1.15, 1.15)): s.monitor(['sp_libmap', 'data1'][i], x, 1.5, 0.6, 0.4, i=0.5 * K + 0.1, c=['#4080ff', '#40ff90'][i])
            s.led((-1.5, 1.83, 0.05), (1.5, 1.83, 0.05), '#ffd0a0', 3, 0.02, i=1.2 * K + 0.3, d=(0, -1, 0.4), key=False)
        s.put('sp_sony', 2.15, 0.8, -5.15, 0.35, light=2 * K + 0.3); s.put('sp_crtmap', 3.85, 0.8, -5.2, -0.3, light=2 * K + 0.3)
        s.put('sp_unit2', 1.4, 0.8, -5.3, 0.2); s.put('sp_unit1', 5.1, 0.8, -5.3, -0.2); s.put('gear3', 5.1, 1.07, -5.3, -0.1)
        s.put('sp_takeout', 4.85, 0.8, -4.85, 0.3); s.put('sp_bikebottle', 4.0, 0.8, -4.8); s.put('sp_disks', 3.65, 0.8, -4.75, -0.2)
        s.put('sp_pcb', 2.2, 0.8, -4.78, 0.3, 0.7, lod=1); s.put('mug', 2.5, 0.8, -4.72, 1); s.put('can', 4.5, 0.8, -4.75); s.put('papers', 1.3, 0.8, -4.85, 0.3, 0.7)
        s.put('desklamp', 1.75, 0.8, -5.0, 0.8, 0.8); s.lamp(1.9, 1.4, -4.8, 3000, 0.8 * K + 0.2, key=False, rad=0.05)
        s.put('sp_unit3', 2.3, 0, -5.2, 0.1, 0.75); s.put('gearstack2', 4.2, 0.27, -5.1, 0.1, 0.75); s.put('sp_unit0', 4.8, 0.27, -5.0, 0.3)
        for x in (2.2, 3.1, 4.0, 4.6): s.cables((x, 0.8, -5.55), (x + 0.4, 0.05, -5.8), 4, 0.05, 0.01, 0.1)
        s.floorcables((3, 0, -5.7), (7.2, 0, -4.5), 5, 0.015); s.floorcables((2, 0, -5.7), (-1, 0, -6.4), 3, 0.015); s.floorcables((4.5, 0, -4.7), (6.9, 0, -2.6), 2, 0.014)
        s.put('sp_coil', 5.9, 0, -4.3); s.put('sp_printout', 1.2, 0, -4.55, -1.2, tint='#a0a090')
        s.lamp(3.2, 1.7, -4.0, '#70a8ff', 2.4 * K + 0.3, rad=0.5, vol=0)
        s.put('officechair', 3.9, 0, -4.15, N_ + 0.5)
        s.seat(1.6, -4.2, 0.34)
        # behind the desk
        with Nf(3.2):
            picture(s, 'sp_pinboard', -0.9, 2.75, 2.2, 1.5, frame=wood('#5a4030'), light=0.5 * K + 0.3)
            s.poster('poster9', 1.3, 2.8, 1.3, tilt=0.02); s.poster('poster6', 2.4, 2.7, 1.1, tilt=-0.03)
            for i, x in enumerate((-2.6, -1.9, 1.6, 2.3)): s.put(['server2', 'sp_unit3', 'gearstack0', 'server'][i], x, 0, 0.5, 0.1 * (i - 1.5))
            s.box(st, -3, 3.8, 0.1, 3, 3.86, 0.5, 0.005)
            for x in (-2.6, 2.3): s.cables((x, 2.0, 0.4), (x, 3.8, 0.3), 4, 0.0, 0.015, 0.1)
        # packing left lying about
        s.put('sp_foam0', 0.4, 0, -5.6, 0.4); s.put('sp_foam1', 0.6, 0, -6.3, 1.2); s.put('sp_foam0', 0.45, 0.16, -5.6, 1.0); s.put('sp_beads', 0.9, 0, -4.0); s.put('sp_beads', 5.3, 0, -3.6, 2, lod=1)
        s.put('sp_film', 0.2, 0, -4.8, 0.5); s.put('box', -0.3, 0, -6.5, 0.3)
        # east: stores
        with Ef(-4.6):
            it = s.against('rack', -0.7); s.stock(it, ['gear0', 'gear2', 'box', 'cargo3', 'bookstack', 'sp_unit0'])
            it = s.against('sp_mrack', 0.6); s.stock(it, ['sp_pcrate', 'sp_unit1', 'toolbox', 'sp_gallon'], lod=1)
        # west: Molly's bench
        with Wf(1.2):
            s.desk(0, 0.45, 0, 2.2, 0.7, 0.9, wood('#8a6a50'), st, 'four')
            s.put('sp_vice', -0.8, 0.9, 0.6); s.put('toolbox', 0.5, 0.9, 0.4, 0.2); s.put('sp_drill', 0, 0.9, 0.5, 0.8); s.put('mcrate', 0, 0, 0.45, 0, 0.9)
            s.box(Mat('ply', '#8a7a68'), -1.1, 1.2, 0, 1.1, 2.3, 0.03, 0.005)
            for i in range(9):
                x = -0.9 + i * 0.22; L_ = R.uniform(0.15, 0.4); s.box(steel('#a0a0a0'), x - 0.015, 2.1 - L_, 0.03, x + 0.015, 2.1, 0.05, 0.003); s.box(plastic(R.choice(['#a02020', '#202020', '#c09020'])), x - 0.02, 2.1 - L_, 0.03, x + 0.02, 2.1 - L_ + 0.12, 0.065, 0.005)
            s.put('toolchest', 1.6, 0, 0.3); s.put('duffel', -1.7, 0, 0.35, 0.2)
            s.fluor(0, 2.5, 0.3, 1.4, '#e0f0ff', 1.5 * K + 0.4, key=False)
        # south: training corner and lounge
        s.put('sp_punchbag', -4.6, 3.6, 6.4, anim=dict(sway=0.02, f=0.8), nocast=True, lit='p'); s.rod(iron(), (-4.6, 3.6, 6.4), (-4.6, H, 6.4), 0.012)
        s.put('sp_target', -2.6, 0, 6.5, N_ + 0.2); s.put('sp_weights', -1.0, 0, 6.6, N_); s.put('sp_mat', -3.4, 0, 4.9, 0.05)
        hanglamp(s, -3.2, 3.0, 5.6, H, '#ffd8b0', 4 * K + 0.5, cone=80)
        s.rug('rug0', -1.5, 1.2, 3.4, 3.2, c='#807870')
        s.put('couch_l', 3.2, 0, 6.45, N_, 1.1); s.put('pillow1', 2.7, 0.6, 6.6, N_, 0.9, rx=-1.1, tint='#6a2a2a')
        s.put('sp_ictable', 1.3, 0, 6.5); s.put('tv', 1.3, 0.64, 6.5, N_ - 0.3)
        s.put('mcrate', 5.6, 0, 6.6); s.put('boombox', 5.6, 0.46, 6.6, N_ + 0.2)
        with Sf(3.2): picture(s, 'art5', 0, 2.2, 2.0, 1.4, light=0.3 * K + 0.2)
        s.put('floorlamp', 4.75, 0, 6.3, light=0.3 * K + 0.1)
        s.put('shopbag', -5.6, 0, -1.5, 0.5)
    # bricked-up loading bay on the east wall
    with Ef(4.9):
        s.box(Mat('concrete', '#6a665e'), -1.5, 0, 0, 1.5, 3.0, 0.05, 0.01, skip='z')
        s.box(Mat('shutter', '#6a7478'), -1.3, 0, 0.05, 1.3, 2.7, 0.08, 0.005, skip='z'); s.box(st, -1.5, 2.7, 0, 1.5, 3.05, 0.35, 0.01)
        for sx in (-1, 1): s.box(st, sx * 1.4 - 0.08, 0, 0, sx * 1.4 + 0.08, 2.7, 0.15, 0.01)
        s.decal('tag3', 0.2, 1.3, 2.0, z=0.085, a=0.6)
        s.put('barrel', -0.9, 0, 0.5); s.put('sp_tote', 0.6, 0, 0.5, 0.1)
        if not empty: s.put('sp_unit2', 0.6, 0.43, 0.5, -0.2); s.put('duffel', -0.2, 0, 0.6, 0.4)
    s.plant(-7.4, -6.4, 1.2, 'potpalm')

    # ---- keys on the talking marks
    kc = '#ffc890' if night else '#ffe8d0'; ki = 4
    talkkey(s, 'center', (1.8, 3.8, 1.2), kc, ki, 45, r=3.5); talkkey(s, 'a', (1.2, 3.8, 1.6), kc, ki * 0.8, 45, r=3.2)
    talkkey(s, 'desk', (-2.0, 3.4, 1.2), '#a8c8ff' if night else kc, ki * 0.8, 50, r=3.2); talkkey(s, 'onbed', (1.5, 3.4, 1.8), kc, ki, 50, y=0.8, r=3.2)
    talkkey(s, 'b', (0.5, 3.6, 2.2), kc, ki * 0.8, 50, r=3.2)
    if night:
        s.fill(0, 3.2, 1, '#5870c0', 1.0, 12); s.fill(-4, 3, -2, '#5870c0', 0.6, 8)
    else: s.fill(0, 3, 2, '#f0e8e0', 1.5, 12)
    s.grime(10, a=0.45, floor=('stain', 'dirt'), fn=10)
    s.probe(0, 1.6, 0, (-X, 0, -Z, X, H, Z))
    s.cams(((-4, 1.9, 5), (2.5, 1.2, -5)), ((1.8, 1.6, -2.8), (3.2, 1.1, -5.2)), ((4, 1.8, -3), (-5, 1.2, 2)))


# ================================================================== Metro Holografix
def finn(s):
    R = s.R; con = s.v == 'construct'; H = 3.4; s.h = H
    s.sound('hum', 'eerie' if con else 'sprawl')
    s.mood('grimy', fog=('#100c08', 0.018, 0.6), vol=dict(d=0.016, lights=0.6), rim=['#ffc080', 0.14],
           grade=dict(bloom=0.08, sat=0.6 if con else 0.95, contrast=1.08, vig=0.45, shadows=[0.94, 1.0, 1.06], highs=[1.05, 1.0, 0.93]))
    # ---- canyon of junk
    s.shell(Mat('cfloor', '#5e5850', r=0.55), Mat('grime', '#807870'), Mat('concrete', '#3a3632'), h=H, pad=0, areas=[(-3.0, 1.0, 3.0, 17.5)], skip=lambda w: w.faces(S_))
    k = 0
    for sx in (-1, 1):
        z = 16.6 - (0.6 if sx > 0 else 0)
        while z > 2.0:
            n = f'sp_scrap{k % 3}'; k += 1
            bulge = 0.12 * math.sin(z * 0.9 + sx)
            s.put(n, sx * (2.05 + bulge), 0, z, -sx * PI / 2 + R.uniform(-0.1, 0.1), (1.0, 1.0, 1.0), tint=R.choice([None, '#d8d0c8', '#c8d0d8', '#e0d0c0']))
            z -= 2.35
    # the older heaps close the far end
    s.put('junk0', -2.4, 0, 17.3, -2.2, 0.9); s.put('junk1', 2.4, 0, 17.3, 2.2, 0.9); s.put('junk2', 0, 2.75, 9.5, 0.3, (1.3, 0.5, 0.8), rx=PI / 2, far=True)
    # things that stand out of the mass
    for (n, x, y, z, r, sc) in (('sp_dish', 1.75, 1.5, 11.0, -1.9, 1.0), ('sp_tubebin', -1.75, 0, 10.4, 0.5, 1.0), ('sp_valvetv', 1.75, 0, 12.6, -1.8, 1.1),
                                ('sp_mags0', -1.9, 0, 13.2, 1.5, 1.0), ('sp_mags1', 1.75, 0, 6.6, -1.6, 1.0), ('sp_mags1', -1.7, 0, 4.2, 1.7, 0.9),
                                ('sp_compressor', -2.0, 0, 7.6, 0.1, 1.0), ('tv', 1.7, 0, 9.0, -1.9, 1.2), ('sp_valvetv', -1.8, 0.9, 5.6, 1.4, 0.9),
                                ('sp_tubebin', 1.8, 0, 3.4, 2, 0.9), ('sp_dish', -1.8, 1.7, 6.2, 1.9, 0.8), ('radio', 1.75, 0.7, 12.6, -1.5, 1.0),
                                ('sp_press', 1.9, 0, 14.6, -1.6, 1.2), ('generator', -1.85, 0, 15.0, 1.3, 1.0), ('sp_projector', -1.75, 1.16, 7.4, 1.8, 1.3),
                                ('tv2', -1.7, 1.3, 12.0, 1.9, 1.1), ('crt3', 1.7, 1.2, 8.0, -1.4, 1.1), ('crt1', -1.7, 1.5, 3.0, 1.3, 1.1),
                                ('boombox', -1.75, 0.8, 13.3, 1.2, 1.0), ('sp_tyre', 1.65, 0, 10.2, -1.3, 1.0),
                                ('sp_propane', 1.65, 0, 4.6, 0, 1.2), ('sp_crate', 1.85, 0, 7.9, 0.1, 1.0)):
        s.put(n, x, y, z, r, sc, light=0.5)
    # shelves of crumbling paperbacks glimpsed above
    for (sx, z) in ((-1, 8.8), (1, 13.8), (-1, 14.4), (1, 5.6)):
        with s.at(sx * 2.3, 0, z, -sx * PI / 2):
            s.box(wood('#3a2a1c'), -0.8, 2.2, -0.3, 0.8, 3.3, 0.25, 0.01); s.panel(art.M('sp_paperbacks'), 0, 2.75, 0.255, 1.5, 1.0, 0, (0, 0.2, 1, 0.87))
    # junk bridged overhead
    for z in (4.5, 8.3, 12.2, 15.5):
        s.beam(wood('#4a3828'), (-2.2, 2.95, z - 0.3), (2.2, 3.0, z + 0.3), 0.12, 0.1)
        for i in range(5):
            x = -1.4 + i * 0.7 + R.uniform(-0.1, 0.1)
            s.put(R.choice(['sp_unit1', 'sp_unit2', 'box', 'gearstack2']), x, 3.02, z + x * 0.13, R.uniform(0, 3), 0.8, lit='p', lod=1 if i % 2 else 0)
        for i in range(3): s.rod(R.choice([steel('#7a7068'), Mat('rust')]), (-2.3, 2.85 + i * 0.05, z + R.uniform(-0.8, 0.8)), (2.3, 2.9 + i * 0.04, z + R.uniform(-0.8, 0.8)), 0.025 + i * 0.01, 6, caps=False)
    for z in np.arange(2.5, 16.5, 1.3): s.cables((-2.0, 3.2, z), (2.0, 3.2, z + R.uniform(-1, 1)), 3, R.uniform(0.25, 0.5), 0.014)
    s.cables((-1.5, 3.1, 16), (-1.2, 3.1, 2), 4, 0.3, 0.02, 0.2); s.cables((1.5, 3.15, 16), (1.3, 3.1, 2), 4, 0.35, 0.02, 0.2)
    s.floorcables((-1.3, 0, 16), (-1.2, 0, 2), 3, 0.015); s.floorcables((1.3, 0, 14), (1.2, 0, 3), 3, 0.015)
    for i, z in enumerate((14.2, 10.2, 6.4, 3.0)):
        x = 0.3 * (1 if i % 2 else -1)
        s.put('sp_cagelamp', x, H, z, i, 0.8, nocast=True); s.ball(lampglow(lc(2500), 8), x, H - 0.5, z, 0.05, 8)
        s.lamp(x, H - 0.75, z, 2500, 3.0, rad=0.1, vol=0.6)
    s.lamp(1.3, 1.4, 8, '#40b0ff', 1.0, vol=0.2); s.lamp(-1.3, 1.3, 12, '#ff4070', 0.9, vol=0.2); s.lamp(-1.3, 1.7, 3.4, '#60ff90', 0.7, vol=0.2)
    with s.at(0, 0, 17.5, N_):
        s.box(Mat('rcorr'), -0.9, 0, 0, 0.9, 2.4, 0.05, 0.005); s.neon('METRO HOLOGRAFIX', '#ff4080', 0, 2.8, 0.35, i=1.2, maxw=3)
    s.litter(-1.3, 2, 1.3, 16, 25, kinds=('paper', 'can', 'chunk'))
    for i in range(26):
        with s.at(R.choice([-1, 1]) * R.uniform(0.5, 1.4), 0.01 + i * 0.001, R.uniform(2.5, 15), R.uniform(0, 6)):
            s.floor(art.M('sp_mags', '#a09888'), -0.11, -0.14, 0.11, 0.14, 0, uv=art.sub(i))
    for z in (5.5, 11.5): s.box(Mat('ply', '#6a5a48'), -0.6, 0, z - 1.2, 0.6, 0.015, z + 1.2, 0.004, skip='y')
    for z in (4, 9, 13): s.fdecal('oil', R.uniform(-0.8, 0.8), z, 1.5, ry=z, a=0.5)

    # ---- army blanket in the doorway
    for sx in (-1, 1): s.box(Mat('grime', '#807870'), sx * 1.2, 0, 0.95, sx * 3.1, H, 1.1, 0)
    s.box(Mat('concrete', '#504c48'), -1.3, 2.4, 0.9, 1.3, H, 1.1, 0.01)
    s.put('sp_blanket', -1.35, 2.4, 1.22)
    with s.at(1.15, 0, 1.18): s.curtain(cloth('#55543c', 'tweed'), 0, 0.4, 2.4, 0, 0, depth=0.07, two=True)

    # ---- white inner room
    h2 = 3.0; wp = Mat('seams', '#d4d4d0', r=0.4); wm = plastic('#dcdcd8', 0.4)
    s.shell(Mat(sprawlart.dots(), '#d0d0cc'), wp, Mat('seams', '#c8c8c4'), h=h2, pad=0.6, areas=[(-3.5, -7, 3.5, 0.35)], join_=[(-0.6, 0, 0.6, 3)], skirt='flat', trimc=wm)
    s.h = H
    for sx in (-1, 1): s.box(wm, sx * 1.2, 0, 0.9, sx * 1.3, 2.4, 1.0, 0.01)
    s.box(wm, -1.3, 2.4, 0.9, 1.3, 2.5, 1.0, 0.01)
    s.put('sp_slab', 2.3, 0, 0.72, PI + 0.05)
    s.put('sp_whitetable', 0, 0, -3.5); shade(s, 0, -3.5, 1.8, 1.8, 0.35)
    s.put('sp_lunch', 0.05, 0.76, -3.55, 0.4, 1.2); s.put('mug', 0.35, 0.76, -3.2, 2); s.put('papers', -0.3, 0.76, -3.2, 0.4, 0.7); s.put('meter', 0.38, 0.76, -3.85, -0.5, 0.8)
    s.seats('sp_foldchair'); s.put('sp_foldchair', 0.1, 0, -2.55, N_ + 0.3)
    # scanner
    s.put('sp_pylon', -3.3, 0, -1.2, E_); s.put('sp_pylon', -1.5, 0, -1.2, W_)
    s.tube(chrome(r=0.25), fillet([(-3.3, 2.2, -1.2), (-3.3, 2.6, -1.2), (-1.5, 2.6, -1.2), (-1.5, 2.2, -1.2)], 0.2, 4, False), 0.015, 6)
    s.lamp(-2.4, 2.3, -1.2, '#70c0ff', 0.8, vol=0.2)
    with s.at(-2.4, 0, -1.2, 0.78): s.box(paint('#151515'), -0.4, 0, -0.04, 0.4, 0.006, 0.04, 0); s.box(paint('#151515'), -0.04, 0, -0.4, 0.04, 0.007, 0.4, 0)
    # equipment kept in white bays along the walls
    X, Z = 4.1, -7.6
    with s.at(0, 0, Z):
        cabinet(s, -1.8, 1.8, 0.85, 0.6, wm, plastic('#c8c8c4', 0.35), 6, handle=steel())
        s.box(paint('#b8b8b4', 0.5), -1.8, 0.85, 0, 1.8, 2.5, 0.02, 0)
        s.monitor('data2', 0, 1.75, 1.3, 0.8, z=0.02, i=0.6, c='#80c0ff', body=wm)
        for sx in (-1, 1):
            s.wallpanel('sp_scope', sx * 1.25, 1.75, 0.7, 0.7, z=0.02, body=wm)
            s.put('sp_unit1', sx * 1.2, 0.85, 0.3, -sx * 0.2)
        s.put('desklamp', -0.6, 0.85, 0.3, 0.6); s.put('scope2', 0.55, 0.85, 0.3, -0.5); s.put('keyboard', 0, 0.85, 0.42); s.put('laptop', -1.25, 1.12, 0.3, 0.3, 0.7)
        s.lamp(-0.5, 1.5, 0.7, 3800, 0.8, key=False)
        for x in (-3.5, -2.8, 2.8, 3.5): s.put('server' if x < 0 else 'server2', x, 0, 0.5)
        for sx in (-1, 1): s.box(wm, sx * 2.2 - 0.2, 0, 0, sx * 2.2 + 0.2, h2, 0.6, 0.01, skip='z')
    with s.at(X, 0, -3.5, W_):
        s.shelving(-2.2, 2.2, 2.4, 0.5, 5, wm, ['sp_unit0', 'sp_unit1', 'gear0', 'gear1', 'gear2', 'instr', 'tv2', 'sp_books', 'cargo3'], gap=(0.04, 0.15), lod=0, back=paint('#a8a8a4'))
        s.put('pylon', -2.75, 0, 0.4, 0, 0.9)
    with s.at(-X, 0, -4.6, E_):
        s.shelving(-1.6, 1.6, 2.4, 0.45, 5, wm, flat='labgear')
        s.put('filecab', 2.1, 0, 0.35, tint='#e0e0e0'); s.put('gearstack1', -2.2, 0, 0.35)
        # hidden exhaust fan
        s.cyl(wm, 0, 2.7, 0, 0.24, 0.05, 24, axis='z'); s.panel(art.M('vent', '#b0b0b0'), 0, 2.7, 0.055, 0.34, 0.34)
    with s.at(-X, 0, -1.2, E_):
        s.wallpanel('sp_scope', 0, 1.6, 0.8, 0.8, body=wm); s.put('sp_unit3', 0.9, 0, 0.3)
    with s.at(3.4, 0, 0.95, N_): s.put('sp_unit3', 0.2, 0, 0.3); s.put('sp_wallclock', 0.1, 1.8, 0)
    # Finn's lunch corner
    s.put('steeltable', 3.75, 0, -6.4, W_, (0.7, 0.95, 0.7)); s.put('sp_lunch', 3.75, 0.855, -6.4, 1.2); s.put('kettle', 3.8, 0.855, -6.8, -1.5, 0.8)
    # ceiling grid
    s.coffers(wm, -X, Z, X, 0.95, h2, 1.6, 0.08, 0.06)
    s.plight(0, h2 - 0.06, -3.5, 1.4, 1.4, 5200, 3.2, e=3, vol=0.2); s.plight(0, h2 - 0.06, -0.6, 1.2, 0.4, 5500, 1.2, e=3, key=False); s.plight(0, h2 - 0.06, -6.4, 1.6, 0.4, 5500, 1.4, e=3, key=False)
    s.plight(-2.6, h2 - 0.06, -4.6, 0.4, 1.4, 5500, 0.8, e=2, key=False); s.plight(2.6, h2 - 0.06, -3.5, 0.4, 1.4, 5500, 0.8, e=2, key=False)
    talkkey(s, 'host', (1.8, 2.7, 1.6), 4800, 3.5, 50, y=1.1); talkkey(s, 'seat', (0.8, 2.7, -2.0), 4800, 3, 50, y=1.1)
    s.key((0, 2.6, -0.5), (0, 0.5, 4), '#e8f0ff', 5, 60, vol=0.6, key=False)
    s.fill(0, 2.2, -3.5, '#f0f4ff', 0.6, 7)
    s.probe(0, 1.5, -3, (-X, 0, Z, X, h2, 0.95)); s.probe(0, 1.5, 9, (-2, 0, 1, 2, H, 17.5))
    s.cams(((0.3, 1.6, 15), (0, 1.4, 0)), ((2.6, 1.8, -0.3), (-1, 1.0, -5)), ((-2.5, 1.7, -6), (2, 1.2, -2)))
