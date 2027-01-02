"""The wet wall, bathroom 608 and the basement."""
import math, random
from contextlib import contextmanager
import numpy as np
import mats, arch, detail, craft, scans
from mats import M, E, decal
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, balustrade, curtain, CROWN
from props import P, item, pi, books, jar, mug, glassware, legs, crt, TOYS, bottle, stack
from props2 import car, toilet, bin_, wheel
from sets import setdef, dress, kitdef, common, R_, onwall, tag, sign, skyline, facade_windows, fire_escape, P_mirror
from detail import mark, floor_mark, ceil_mark, walls_of, room_marks, along, scatter, seeded, paper, wad, can, cup, lying_bottle, chips, slat, brickbit, cardboard, flatcard, bucket, paintcans, leaning, sack, coil, bookpile, shoes, basket, toy, doormat, newspapers, bagsmall, bottles, milkcrate, valve, toolbox, tyre, outlet, vent, conduit, cable, cornice, roofplant, awning, on


from cavity_props import *
import cavity_props as CP
import decay

# The shared builders dress this set in its own surfaces.
M('lath', 'cavity_lath', 1.6, '#c8c0b0'); M('timber', 'cavity_timber', 1.2, '#e0d8c8'); M('rust', 'cavity_iron', 1.0, '#d0c8c0', 'r')
M('iron', 'cavity_iron', 1.0, '#8a8a88', 'r'); M('rubble', 'hotel_rubble', 0.8, '#e0dcd0'); M('lathback', 'cavity_lath', 1.6, '#c8c0b0')
arch.WINDOWS['bath608'] = window608
_dress = arch.dress
arch.dress = lambda G, R, S, trim: None if R.get('style') == 'bath608' else _dress(G, R, S, trim)


# ================================================================ walls
def crust(G, x, y, z, rz, ry, depth=0.03, col=0.5):
    """Cluster of plaster keys squeezed between laths, bulging toward -X."""
    for i in range(int(ry / 0.05) + 1):
        yy = y + (i * 0.05) - ry / 2; k = 1 - abs((yy - y) / (ry / 2 + 0.05))
        L = rz * (0.4 + 0.8 * k) * G.r(.6, 1.2); zz = z + G.r(-.3, .3) * rz; d = depth * G.r(.5, 1.2) * (0.5 + k)
        n = 5; ph = G.r(0, 6)
        f = lambda u, v: (x + 0.004 - d * math.sin(pi * u) ** 0.7 * math.sin(pi * v) * (0.75 + 0.25 * math.sin(u * 11 + ph)), yy + (v - 0.5) * 0.055 * (0.5 + math.sin(pi * u) * 0.6), zz + (u - 0.5) * 2 * L)
        G.sheet('rubble', f, n, 2, col * G.r(.85, 1.1), uv=(L * 2, 0.06))


def lath(G, x, y0, y1, z0, z1, back=True, keep=None, pitch=0.45, pipes=True):
    """Back of a lath-and-plaster wall in the plane x, studs toward -X. `keep(y, z)` limits clutter."""
    if back: G.quad('lath', (x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0), sub=1.0)
    ok = keep or (lambda y, z: True)
    zs = np.arange(z0 + 0.2, z1, pitch) if not keep else [z for z in (-1.75, -1.2, -0.62, 0.62, 1.2, 1.75)]
    for z in zs: G.ext('timber', x, y0, z - 0.025, x - 0.09, y1, z + 0.025, G.pick([0.6, 0.75, 0.9]), skip='tbe')
    for y in np.arange(y0 + 0.7, y1 - 0.2, 1.3):
        for z, z2 in zip(zs, zs[1:]):
            if G.r() < 0.6 and ok(y, (z + z2) / 2): yy = y + G.r(-.2, .2); G.ext('timber', x, yy, z, x - 0.08, yy + 0.05, z2, 0.7, skip='nse')
    cavity(G, x, y0, y1, z0, z1, ok, pipes)


def cavity(G, x, y0, y1, z0, z1, ok, pipes=True):
    """Encrusted plaster, loose laths, conduit and wiring on the shaft side of a wall."""
    H = y1 - y0; Wd = z1 - z0
    for i in range(int(H * Wd * 0.6)):
        y, z = G.r(y0 + .2, y1 - .2), G.r(z0 + .2, z1 - .2)
        if ok(y, z): crust(G, x, y, z, G.r(.1, .22), G.r(.1, .3), G.r(.02, .04), G.pick([0.35, 0.45, 0.55]))
    for i in range(int(H * Wd * 0.6)):
        y, z = G.r(y0, y1), G.r(z0 + .3, z1 - .3)
        if ok(y, z):
            with G.at(x - 0.1, y, z, rx=G.r(-.5, .5), ry=G.r(-.15, .15)): G.cbox('timber', 0, 0, 0, 0.012, 0.035, G.r(.4, 1.0), 0.7)
    if not pipes: return
    for z in np.arange(z0 + 0.45, z1 - 0.2, 1.05):
        if not ok((y0 + y1) / 2, z): continue
        G.cyl(G.pick(['iron', 'rust', 'rust', 'galv']), x - 0.13, y0, z + G.r(-.05, .05), G.r(.015, .03), H, n=6, cap=False)
    for k in range(int(Wd)):
        z = G.r(z0 + .2, z1 - .2)
        if not ok((y0 + y1) / 2, z): continue
        pts = [(x - 0.12 - 0.03 * math.sin(t * 3 + k), t, z + 0.12 * math.sin(t * 1.3 + k * 2)) for t in np.arange(y0, y1 + 0.01, 0.4)]
        G.tube('rubber', pts, 0.008, n=3, cap=False)
    for y in np.arange(y0 + 1, y1, 2.7):
        z = G.r(z0 + .4, z1 - .4)
        if ok(y, z): G.box('iron', x - 0.12, y, z, 0.08, 0.14, 0.14)


def shaft_end(G, z, s):
    """Framing, lath and pipework closing one end of the shaft; s points into the shaft."""
    with G.at(0, 0, z, ry=s * pi / 2):   # local -X now points into the shaft
        lath(G, 0, 4.5, 27, -1.0, 1.0)
        for zz, r, m in ((0.1, 0.055, 'rust'), (0.5, 0.035, 'iron'), (-0.45, 0.045, 'rust')):
            G.cyl(m, -0.12, 4.5, zz, r, 22.5, n=10, cap=False)
            for y in np.arange(6 + zz, 27, 2.5): G.cyl('iron', -0.12, y, zz, r * 1.3, 0.08, n=10)
        for y in np.arange(5 + (0.5 if s > 0 else 0), 27, 1.8):
            G.ext('timber', -0.14, y, -0.8, -0.06, y + 0.1, 0.8, 0.6)


def closeup(G, w, h, seed, studs=(), pipes=()):
    """A stretch of lath wall built for close inspection, facing +X: separate strips, studs and squeezed plaster."""
    g = np.random.default_rng(seed)
    G.quad('lath', (-0.012, -h / 2, w / 2), (-0.012, -h / 2, -w / 2), (-0.012, h / 2, -w / 2), (-0.012, h / 2, w / 2), 0.7, sub=0.5)
    if G.hi:
        for y in np.arange(-h / 2, h / 2, 0.05):
            if g.random() < 0.45: continue
            a = g.uniform(-w / 2, 0); b = min(w / 2, a + g.uniform(0.4, w)); t = g.uniform(0.03, 0.04)
            with G.sharp(): G.ext('timber', -0.012, y, a, g.uniform(-0.004, 0.002), y + t, b, g.uniform(0.45, 0.8), skip='w')
    with G.at(ry=pi):
        for i in range(G.q(int(w * h * 6), int(w * h * 3))):
            keys(G, 0.0, g.uniform(-h / 2 + 0.1, h / 2 - 0.1), g.uniform(-w / 2 + 0.1, w / 2 - 0.1), g.uniform(.08, .2), g.uniform(.06, .2), g.uniform(.02, .045), g.uniform(0.55, 0.9), seed * 100 + i)
    for z in studs:
        with craft.warp(G, craft.dent(0.004, 0.3, seed)):
            G.ext('cstud', -0.01, -h / 2 - 1, z - 0.028, 0.09, h / 2 + 1, z + 0.028, g.uniform(0.75, 1.0), skip='tbw', sub=0.25 if G.hi else 0)
    for z, r, x in pipes:
        G.cyl('rust', x, -h / 2 - 1, z, r, h + 2, 0.9, n=G.q(16, 8), cap=False)
        flange(G, x, g.uniform(-0.5, 0.5), z, r)


@setdef('walls', dist=1.6, gain=0.08, amb=(0.45, 0.46, 0.42), grime=0.18, rays=10)
def walls(G, L, D):
    stock(G)
    G.near = lambda p, size: p[1] > 11 and p[1] < 24 and p[2] > -4.2
    common(G, L)
    B = 14
    G.quad('brickold', (-0.7, 4.5, 2.3), (-0.7, 4.5, -2.3), (-0.7, 27, -2.3), (-0.7, 27, 2.3), 0.7, sub=1.0)
    shaft_end(G, 2.0, -1)
    for y in np.arange(5.5, 27, 2.2):  # brackets and branch pipes on the service wall
        G.ext('iron', -0.7, y, -2, -0.42, y + 0.05, 2)
        z = G.r(-1.6, 1.0); G.tube('rust', [(-0.5, y + 0.6, z), (-0.42, y + 0.6, z + 0.1), (-0.42, y + 0.6, z + 0.7), (-0.5, y + 0.6, z + 0.8)], 0.035, n=6)
    G.flat('concrete_d', -1, -2.3, 1, 2.3, 27, down=True); G.box('frost', 0, 26.9, 0, 0.5, 0.1, 1.0)
    lath(G, 0.78, 4.5, B, -2, 2); lath(G, 0.78, B + 3.6, 27, -2, 2)
    # Framing over the breakable stretch; the lath itself is drawn by the plaster prop.
    with G.node('lathmid', noshadow=1):
        lath(G, 0.78, B, B + 3.6, -2, 2, back=False, keep=lambda y, z: abs(z) > 1.0 or y < B + 0.7 or y > B + 2.5)
    for y in np.arange(6, 27, 3.6):
        if abs(y - B) > 1 and not (B < y < B + 3.6): G.ext('timber', 0.55, y, -2, 0.78, y + 0.25, 2)
    with G.node('cutaway'):
        shaft_end(G, -2.0, 1)
    with G.node('section', noshadow=1):
        # The building in cross-section around an open slot into the shaft. It sits in front of the bathroom.
        Z = -4.3
        back = lambda x0, y0, x1, y1: G.quad('void', (x1, y0, Z), (x0, y0, Z), (x0, y1, Z), (x1, y1, Z))
        back(-30, -10, -0.7, 40); back(0.7, -10, 30, 40); back(-0.7, -10, 0.7, 4.5); back(-0.7, 27, 0.7, 40)
        # Both sides of the cut are lath walls seen edge on, their strips and plaster standing out in profile.
        for s in (-1, 1):
            G.ext('timber', s * 0.7, 4.5, Z - 0.06, s * 0.8, 27, -2.0, 0.5)
            G.ext('rubble', s * 0.8, 4.5, Z - 0.05, s * 0.84, 27, -2.0, 0.7)
            face = lambda m, a, b, y, y2, c: G.quad(m, (max(a, b), y, Z - 0.075), (min(a, b), y, Z - 0.075), (min(a, b), y2, Z - 0.075), (max(a, b), y2, Z - 0.075), c)
            for y in np.arange(12, 26.5, 0.05):
                face('timber', s * 0.78, s * 0.8, y, y + 0.036, G.r(0.6, 1.0))
                if G.r() < 0.5: face('rubble', s * 0.79, s * G.r(0.73, 0.775), y + 0.03, y + 0.052, G.r(0.6, 1.0))
            for y in np.arange(6, 27, 1.2): face('timber', s * 0.69, s * 0.8, y, y + 0.05, 0.9)
        with G.sharp():
            with G.at(ry=pi): lath(G, 0.69, 4.5, 27, 2.0, -Z, pipes=False)
            lath(G, 0.69, 4.5, 27, Z, -2.0)
        for zz, r, m in ((-2.3, 0.07, 'rust'), (-2.7, 0.04, 'iron'), (-3.1, 0.09, 'rust'), (-3.5, 0.05, 'iron'), (-3.9, 0.06, 'rust')):
            G.cyl(m, -0.5, 4.5, zz, r, 22.5, n=8, cap=False)
            for y in np.arange(6 + zz % 1, 27, 2.4): G.cyl('iron', -0.5, y, zz, r * 1.3, 0.07, n=8)
        G.ext('concrete_d', -1.1, 27, Z - 0.06, 0.9, 27.3, -2.0); G.ext('concrete_d', -1.1, 4.2, Z - 0.06, 0.9, 4.5, -2.0)
        for y in np.arange(6.8, 27, 3.6):
            G.ext('timber', -9, y, Z - 0.06, -0.84, y + 0.28, Z, '#5a5048'); G.ext('timber', 0.84, y, Z - 0.06, 9, y + 0.28, Z, '#5a5048')
            for x0, x1 in ((-9, -0.84), (0.84, 9)):
                G.quad('plaster_dirty', (x1, y + 0.28, Z - 0.01), (x0, y + 0.28, Z - 0.01), (x0, y + 3.6, Z - 0.01), (x1, y + 3.6, Z - 0.01), '#2a2824')
                for x in np.arange(x0 + 0.3, x1 - 0.1, 0.6): G.ext('timber', x, y + 0.28, Z - 0.04, x + 0.05, y + 3.6, Z - 0.01, '#3a342c')
    k = 0
    for s in L['slabs']:
        if s['k'] == 'brickpier':
            x0, y0, z0, x1, y1, z1 = s['b']
            if y0 > 1:
                k += 1; lods(G, lambda hi: pier(G, x0, y0, z0, x1, y1, z1, bare={2: 'e'}.get(k), seed=k))
                continue
            G.ext('brick_dark', x0, y0, z0, x1, y1, z1, sub=0.8, skip='tb')
            G.ext('concrete_d', x0 - .08, 0, z0 - .08, x1 + .08, 0.4, z1 + .08, bev=0.03); G.ext('concrete_d', x0 - .1, 3.9, z0 - .1, x1 + .1, 4.5, z1 + .1)
    bathroom(G, L, B)
    # ragged edge of the breach, shown once the wall is down
    with G.node('breach'):
        # Torn plaster: a thin jagged edge on each face of the wall, snapped laths between them.
        def edge(n, length, ph, base, amp):
            out = []
            for i in range(n + 1):
                t = i / n * length
                out.append((t, base + amp * (0.5 + 0.5 * math.sin(t * 2.7 + ph)) * (0.7 + 0.3 * math.sin(t * 7.1 + ph * 2)) + G.r(0, 0.07)))
            return out
        def strip(x, m, col, inner, outer):
            # one continuous skin between the torn edge and the frame of the opening, with a broken lip
            I, O = np.array(inner), np.array(outer); n = len(I)
            P3 = lambda A, dx=0: np.column_stack([np.full(n, x + dx), A[:, 1], A[:, 0]])
            G.loft(m, [P3(O), P3(I)], col, closed=False, double=True)
            G.loft('rubble', [P3(I), P3(I, -0.03)], 0.6, closed=False, double=True)
        for x, m, col, ph, amp in ((0.775, 'lathback', 0.6, 1.0, 0.2), (0.86, 'cavity_tile', 0.85, 2.5, 0.3)):
            for s in (-1, 1):
                pts = [(s * (2.0 - d - 0.35 * max(0, (t - 2.9) / 0.7) ** 2 - 0.2 * max(0, 1 - t / 0.4)), B + t) for t, d in edge(60, 3.6, ph + s, 0.04, amp)]
                strip(x, m, col, pts, [(s * 2.04, y) for _, y in pts])
            pts = [(t - 2.0, B + 3.6 - d - 0.3 * max(0, abs(t - 2.0) - 1.3) / 0.7) for t, d in edge(60, 4.0, ph * 3, 0.05, amp)]
            strip(x, m, col, pts, [(z, B + 3.64) for z, _ in pts])
        for s in (-1, 1):
            for y in np.arange(B + 0.1, B + 3.5, 0.05):
                if G.r() < 0.45: continue
                d = G.r(0.15, 0.55)
                with G.at(0.81, y, s * 2.0, rx=G.r(-.12, .12), ry=G.r(-.25, .25)): G.cbox('timber', 0, 0, -s * d / 2, 0.01, 0.034, d, G.r(.5, .8))
            # snapped studs
            for z, h0, h1 in ((1.75, 3.6, 0.5), (1.2, 0.7, 0.45), (0.62, 0.25, 0.3)):
                G.ext('timber', 0.69, B, s * z - 0.025, 0.78, B + h0, s * z + 0.025, 0.7, skip='b')
                if h0 < 3: G.ext('timber', 0.69, B + 3.6 - h1, s * z - 0.025, 0.78, B + 3.6, s * z + 0.025, 0.7, skip='t')
        for i in range(90):
            x, z, r = 1.0 + 1.8 * G.r() ** 1.6, G.r(-2, 2), G.r(.03, .11)
            G.prism('rubble' if i % 3 else 'cshard', [(x + math.cos(a) * r * G.r(.6, 1.3), z + math.sin(a) * r * G.r(.6, 1.3)) for a in np.arange(5) * 1.2566], B, B + G.r(.012, .03), G.r(.6, .9))
        for i in range(18):
            with G.at(G.r(1.1, 2.6), B + 0.01, G.r(-1.9, 1.9), ry=G.r(0, 3)): G.box('timber', 0, 0, 0, 0.035, 0.012, G.r(.2, .6), 0.7)
    # Loose dressing the view slides in beside the lens for close-ups, narrowing the cavity as in the film.
    # Each piece is centred on the origin; its inner face looks toward +X.
    with G.node('fg_pipes', noshadow=1):
        def fgp(hi):
            for z, x, r, m, c in ((0.0, 0.0, 0.07, 'rust', 0.9), (0.2, -0.05, 0.045, 'iron', 1.0), (0.36, 0.0, 0.06, 'rust', 0.75)):
                G.cyl(m, x, -3, z, r, 6, c, n=G.q(20, 10), cap=False)
                for y in (-0.9 + z, 0.3 - z * 0.8): flange(G, x, y, z, r, m)
            G.ext('iron', -0.2, -0.45, -0.15, 0.1, -0.41, 0.6)
            with G.at(0.07, -0.15, 0.0, ry=pi / 2 + 0.6): handwheel(G, 0.07)
            for k in range(3): decay.cord(G, [(0.02 + k * 0.02, 2, 0.1 + k * 0.02), (0.08, 0.5, 0.12 + k * 0.03), (0.05, -0.4, 0.08 + k * 0.04), (0.03, -2, 0.14)], 0.007, '#1e1c1a', wob=0.01, seed=k)
        lods(G, fgp)
    with G.node('fg_wall', noshadow=1):
        with G.at(-0.06, 0, 0.3): lods(G, lambda hi: closeup(G, 1.8, 2.4, 3, studs=(-0.6, -0.15, 0.3, 0.75)))
        G.quad('lath', (-0.08, -3, 1.2), (-0.08, -3, -0.6), (-0.08, 3, -0.6), (-0.08, 3, 1.2), 0.6)
    with G.node('fg_back', noshadow=1):
        lods(G, lambda hi: closeup(G, 2.2, 2.4, 8, studs=(-0.85, -0.42, 0.05, 0.5, 0.92), pipes=((-0.62, 0.035, 0.13), (0.72, 0.05, 0.14))))
        G.quad('lath', (-0.02, -3, 1.6), (-0.02, -3, -1.6), (-0.02, 3, -1.6), (-0.02, 3, 1.6), 0.6)
        G.ext('timber', 0, 0.62, -1.1, 0.08, 0.68, 1.1, 0.7); G.ext('timber', 0, -0.75, -1.1, 0.08, -0.69, 1.1, 0.7)
    with G.node('fg_riser', noshadow=1):
        G.cyl('rust', 0, -11.25, 0, 0.028, 22.5, 0.8, n=10, cap=False)
        for y in np.arange(-10.5, 11, 1.6): G.cyl('dull', 0, y, 0, 0.038, 0.07, n=10)
    # basement vaults and services
    for x in (-4, 4, 8):
        G.ext('brick_dark', x - .3, 4.0, -8, x + .3, 4.5, 8, skip='t')
    for z in (-3, 3):
        for xa, xb in ((-9, -4), (4, 11)):
            G.sheet('brick_dark', lambda u, v, xa=xa, xb=xb, z=z: (xa + (xb - xa) * u, 3.7 + 0.75 * math.sin(pi * u), z - 0.3 + 0.6 * v), 10, 1, uv=(6, .6), double=True)
    for k, z in enumerate((-6.5, -5.9, 2.6, 6.8)):
        G.tube('rust' if k % 2 else 'iron', [(-9, 3.9 - k * .05, z), (11, 3.9 - k * .05, z)], 0.08 + 0.03 * (k % 3), n=8, cap=False)
    G.tube('dull', [(-8.7, 2.5, -8), (-8.7, 2.5, 8)], 0.15, '#5a6a60'); G.tube('dull', [(-8.7, 3.0, -8), (-8.7, 3.0, 8)], 0.08, '#7a4a3a')
    for (x, z) in ((6, 0), (-5, 5), (0, 0)):
        if x or z: G.rod('iron', (x, 4.5, z), (x, 3.9, z), 0.01); G.lathe('dull', x, 3.75, z, [(.25, 0), (.05, .18)], '#3a4a40', cap=False); G.ball('lamp', x, 3.8, z, 0.07, n=8)
    for z in (-4, 4.5):
        # Steps climbing to a half-lit landing at the end of each tunnel.
        for i in range(6): G.ext('concrete_d', 14.4 + i * 0.27, 0, z - 1.1, 16, 0.18 * (i + 1), z + 1.1, skip='be')
        G.box('dimwin', 15.97, 1.1, z, 0.03, 1.7, 1.3)
        for s in (-1, 1): G.box('iron', 15.93, 1.08, z + s * 0.68, 0.08, 1.72, 0.08)
        G.box('iron', 15.93, 2.0, z, 0.05, 0.05, 1.3); G.box('iron', 15.93, 1.08, z, 0.05, 1.72, 0.04)
        G.tube('rust', [(11.2, 2.55, z - 0.95), (16, 2.55, z - 0.95)], 0.06, n=6, cap=False)
    G.ext('void', -7.2, 0, 4.8, -5.8, 0.012, 6.2, skip='b')
    for s in (-1, 1): G.box('iron', -6.5 + s * .76, 0, 5.5, 0.1, 0.04, 1.62); G.box('iron', -6.5, 0, 5.5 + s * .76, 1.62, 0.04, 0.1)
    G.ext('concrete_d', -1.0, 4.3, -2.3, 1.0, 4.5, -2.0); G.ext('concrete_d', -1.0, 4.3, 2.0, 1.0, 4.5, 2.3)


def bathroom(G, L, B):
    """Bathroom 608: an old hotel washroom, shot up and half stripped."""
    Bt = R_(L, 'bath')
    for S in sides(Bt):
        with S.frame(G):
            for a, b in S.spans(0, 0.2): run(G, 'cwood', [(0.025, 0), (0.025, 0.18), (0, 0.21)], a, b)
            for a, b in S.spans(3.3, 3.6): run(G, 'hotel_wall', [(o * 1.3, u * 1.3) for o, u in CROWN], a, b, S.h)
    def build(hi):
        W = lambda side, a, y=0, z=0: onwall(G, Bt, side, a, y, z)
        # South-west alcove: a water closet under its high cistern.
        with G.at(2.2, B, 3.45, ry=pi): closet(G)
        with W('s', 2.2, 2.5): put('lamp', h=0.3)
        put('plunger', 2.75, B, 3.6); put('bucket', 1.2, B, 3.5, ry=0.6)
        with W('s', 1.4, 1.5): decay.torn(G, 0.8, 1.1, back='cavity_lath', lip='cshard', col=0.7, seed=1, depth=0.02)
        with W('s', 2.7, 1.25): G.box('cavity_china', 0, 0, 0.04, 0.16, 0.06, 0.08, 0.8)
        with W('s', 2.2, 2.9): grille(G, 0.45, 0.25)
        # Between the piers, around the basin.
        with W('s', 4.35, 1.3): towelrail(G, 0.5)
        with W('s', 5.65, 1.55): shelf(G, 0.5); put('jug', 0.05, 0.03, 0.1, sc=0.8)
        with W('s', 5.0, 2.6): bulkhead(G)
        with W('s', 5.6, 2.5): scar(G, 0, 0, 0.9, 2, 1)
        # Pier faces.
        with G.at(6.5, B + 1.9, 3.2, ry=pi): put('round', h=0.5, rz=0.12)
        with G.at(6.5, B + 2.9, 3.2, ry=pi): grille(G, 0.4, 0.22)
        with G.at(6.5, B + 1.0, 3.2, ry=pi): scar(G, 0.05, 0, 0.8, 2, 0); scar(G, -0.1, 1.45, 0.7, 2, 2, rot=1)
        with G.at(3.5, B + 2.8, 3.2, ry=pi): scar(G, 0, 0, 0.8, 2, 1)
        with G.at(3.5, B + 1.4, 3.2, ry=pi): scar(G, 0, 0, 1.0, 2, 0, z=0.006)
        with G.at(2.5, B + 1.4, -3.2): scar(G, 0, 0, 1.0, 2, 1, z=0.006)
        with G.at(3.0, B + 1.4, 3.5, ry=-pi / 2): scar(G, 0, 0, 0.55, 2, 2, rot=2)
        with G.at(6.0, B + 1.6, 3.5, ry=-pi / 2): scar(G, 0, 0.2, 0.55, 2, 1)
        with G.at(2.5, B + 2.8, -3.2): scar(G, 0, 0, 0.8, 2, 0)
        with G.at(2.0, B + 1.5, -3.5, ry=-pi / 2): scar(G, 0, 0, 0.55, 2, 2)
        # North wall.
        with W('n', 1.4, 1.75): put('mirror', h=0.85, rz=-0.05)
        with W('n', 3.4, 1.4): towelrail(G, 0.5, False)
        with W('n', 3.4, 2.5): scar(G, 0, 0, 0.7, 2, 2, rot=0.5)
        with W('n', 4.6, 0.75): stripped(G, 1.3, 0.9, 3)
        # Behind Smith, where he is pinned: tiles knocked out in a rough check.
        with W('n', 6.05, 1.6):
            g = np.random.default_rng(5)
            for i in range(7):
                for j in range(9):
                    if (i + j) % 2 and g.random() < 0.55 or g.random() < 0.12:
                        x, y = (i - 3) * 0.15, (j - 4) * 0.15
                        G.panel('hotel_rubble', x, y, 0.004, 0.146, 0.146, g.uniform(0.35, 0.6), (x, y, x + 0.15, y + 0.15))
        with W('n', 6.2, 1.2): scar(G, 0, 0, 0.7, 2, 2, z=0.01, rot=0.7)
        with W('n', 7.5, 1.7): decay.torn(G, 1.0, 1.2, back='cavity_lath', lip='cshard', col=0.7, seed=4, depth=0.02)
        with W('n', 7.4, 2.9): put('lamp', h=0.35)
        pipe(G, [(6.75, B + 0.6, -3.72), (6.75, B + 2.2, -3.72), (6.95, B + 2.3, -3.5)], 0.015, 'cchrome', every=0.8)
        with G.at(6.95, B + 2.3, -3.5, rz=0.5): G.lathe('cchrome', 0, -0.06, 0, [(0.08, 0), (0.07, 0.02), (0.02, 0.06)], n=G.q(16, 8))
        # East wall, either side of the door.
        with W('e', -2.0, 0): 
            with G.at(0, 0, 0.35): closet(G, 0.0)
        with W('e', -1.45, 1.2): G.box('cavity_china', 0, 0, 0.04, 0.16, 0.06, 0.08, 0.8)
        with W('e', 1.6, 1.5): stripped(G, 0.9, 1.5, 5)
        with W('e', 1.5, 2.8): grille(G)
        with W('e', -1.3, 2.9): scar(G, 0, 0, 0.8, 2, 1)
        with W('e', -2.9, 1.9): scar(G, 0, 0, 0.9, 2, 2, rot=2.2)
        pipe(G, [(8.3, B, 1.15), (8.3, B + 3.4, 1.15), (8.2, B + 3.4, 1.3)], 0.04)
        with G.at(8.22, B + 1.3, 1.15, ry=-pi / 2): put('valve', sc=1.2)
        # West wall, either side of the breach.
        with W('w', 2.9, 1.6): decay.torn(G, 1.0, 1.4, back='cavity_lath', lip='cshard', col=0.7, seed=6, depth=0.02, strips=10)
        with W('w', -2.9, 1.8): scar(G, 0, 0, 1.0, 2, 0); scar(G, 0.2, -0.9, 0.8, 2, 2, rot=1.3)
        with W('w', 2.9, 2.9): scar(G, 0, 0, 0.8, 2, 2)
        # Scatters of old rounds across every wall.
        for side, a, y in (('s', 1.9, 2.4), ('s', 4.4, 2.3), ('s', 5.6, 0.7), ('s', 2.6, 0.9), ('n', 1.4, 2.7), ('n', 3.4, 0.6), ('n', 7.6, 1.0), ('e', -3.3, 1.3), ('e', 0, 3.2), ('w', -2.6, 2.8)):
            with W(side, a, y): scar(G, 0, 0, G.r(0.6, 0.9), 2, 2, rot=G.r(0, 6))
        # Services under the ceiling.
        pipe(G, [(1, B + 3.3, 3.05), (8.2, B + 3.3, 3.05), (8.2, B + 3.3, -3.7)], 0.05, every=1.8)
        pipe(G, [(1, B + 3.15, 3.1), (8.1, B + 3.15, 3.1)], 0.025, 'iron', every=1.4)
        for x in (1.6, 5.0, 7.6): G.rod('iron', (x, B + 3.3, 3.05), (x, B + 3.6, 3.05), 0.01, n=4)
        # A hole in the ceiling with lath hanging out, and what fell from it.
        with G.at(3.0, B + 3.6, 1.6, rx=pi / 2): decay.torn(G, 1.4, 1.1, back='void', lip='hotel_wall', seed=7, depth=0.04, studs=False, strips=10)
        with G.at(6.3, B + 3.6, -1.4, rx=pi / 2): decay.torn(G, 1.0, 0.9, back='cavity_lath', lip='hotel_wall', seed=8, depth=0.03, strips=6)
        for i in range(3): decay.cord(G, [(2.8 + i * 0.1, B + 3.6, 1.5), (2.9 + i * 0.1, B + 3.1 - i * 0.1, 1.6), (3.3, B + 3.55, 1.8 + i * 0.05)], 0.008, '#1e1c1a', seed=i)
        # Heaps along the walls.
        for i, (x, z, w, h, d) in enumerate(((1.3, -2.6, 0.8, 0.18, 1.0), (4.6, -3.5, 1.4, 0.16, 0.5), (8.0, 1.6, 0.7, 0.2, 1.0), (6.5, 2.95, 1.0, 0.12, 0.4), (3.5, 2.95, 0.9, 0.08, 0.4))):
            with G.at(x, B, z): decay.heap(G, w, h, d, n=18, bricks=0.15, laths=2, seed=20 + i); shards(G, w * 1.5, d * 1.5, 24, 20 + i)
        with G.at(7.9, B + 0.17, 1.2, rz=pi / 2 - 0.1, ry=0.4): put('stool', 0, -0.25, 0)
        # Standing water from the burst pipes.
        for i, (x, z, r) in enumerate(((5.6, -2.9, 0.9), (4.9, 2.7, 0.8), (4.4, -0.6, 1.1), (2.6, 0.8, 0.7))):
            with G.at(x, B + 0.004, z): puddle(G, r, i)
    lods(G, build)


def puddle(G, r, seed):
    n = 24; g = np.random.default_rng(seed); p = g.random(3) * 6; a = np.arange(n) / n * math.tau
    k = r * (1 + 0.25 * np.sin(2 * a + p[0]) + 0.15 * np.sin(3 * a + p[1]) + 0.08 * np.sin(7 * a + p[2]))
    V = np.concatenate([[[0, 0, 0]], np.stack([np.cos(a) * k * 1.3, a * 0, np.sin(a) * k], 1)]); i = np.arange(n)
    UV = np.concatenate([[[0.5, 0.5]], np.stack([0.5 + 0.5 * np.cos(a), 0.5 + 0.5 * np.sin(a)], 1)])
    G.add('puddle', V, np.tile([0, 1.0, 0], (n + 1, 1)), UV, np.stack([i * 0, (i + 1) % n + 1, i + 1], 1))


@dress('walls')
def dress_walls(C):
    G = C.G; B = 14; bath, base = R_(C.L, 'bath'), R_(C.L, 'basement')
    room_marks(C, bath, ['leak', 'rust', 'leak', 'damp', 'stain'], ['stain', 'dust', 'dust'], ['stain', 'moss', 'crack2'], 1.8, z=0.02)
    room_marks(C, base, ['leak', 'rust', 'damp', 'soot', 'moss', 'crack2'], ['oil', 'stain', 'dust', 'crack'], [], 3.5)
    room_marks(C, R_(C.L, 'bathhall'), ['peel', 'leak'], ['dust'], [], 2.5, z=0.008, band=(1.1, 3))
    # The burst pipe beside the window.
    pipe(G, [(6.6, B + 3.6, -3.72), (6.6, B + 2.6, -3.72), (5.72, B + 2.6, -3.72), (5.62, B + 2.5, -3.7)], 0.03)
    G.cyl('rust', 5.66, B, -3.72, 0.03, 1.25, n=10)
    with G.at(5.66, B + 1.25, -3.72): G.lathe('rust', 0, -0.04, 0, [(0.03, 0), (0.045, 0.05), (0.05, 0.07)], n=10, cap=False)
    G.cyl('rust', 5.0, B, 3.7, 0.025, 0.6, n=8); G.rod('rust', (5.0, B + 0.6, 3.8), (5.0, B + 0.6, 3.6), 0.025, n=8)
    with on(C, bath, 'n', 5.9): mark(C, 'leak', 0, 1.6, 1.0, 2.2, 0.025); mark(C, 'rust', -0.3, 1.2, 0.6, 1.4, 0.028)
    # Basement services: flanges, hangers, valves, gauges and a cable tray.
    for k, z in enumerate((-6.5, -5.9, 2.6, 6.8)):
        y, r = 3.9 - k * .05, 0.08 + 0.03 * (k % 3)
        for x in np.arange(-7.5 + k * .4, 11, 3.2):
            with G.at(x, y, z, rz=pi / 2): G.cyl('iron', 0, -0.03, 0, r * 1.35, 0.06, n=10)
            G.rod('iron', (x + 1.2, y, z), (x + 1.2, 4.5, z), 0.012, n=4)
    for x in (-8.9,):
        G.box('galv', x + 0.3, 3.5, 0, 0.4, 0.04, 15.5)
        for i in range(4): G.tube('rubber', [(x + 0.18 + i * 0.08, 3.56, -7.8), (x + 0.18 + i * 0.08, 3.56, 7.8)], 0.02, n=4, cap=False)
    for side, a in (('n', -6), ('n', 5), ('n', 8.5), ('s', -1), ('s', 3), ('w', -5), ('w', 6.5)):
        with on(C, base, side, a, 0, 0.2): valve(C)
    for side, a in (('n', -1.5), ('s', 0.8), ('w', -3)):
        with on(C, base, side, a):
            G.box('dull', 0, 1.1, 0.12, 0.8, 1.0, 0.24, '#5a6a60', bev=0.02); G.box('iron', 0.3, 1.5, 0.25, 0.03, 0.15, 0.03)
            for i in (-1, 0, 1): G.cyl('galv', i * 0.2, 2.1, 0.08, 0.02, 2.4, n=6, cap=False)
            mark(C, 'rust', 0, 0.6, 0.8, 1.0, 0.01)
    along(C, base, [sack, bucket, cardboard, coil, toolbox, brickbit, leaning, paintcans], every=3.0, depth=0.35, r=0.4, clear=1.3)
    scatter(C, -8.5, -7.5, 10.5, 7.5, 40, [chips, brickbit, slat, paper], clear=0.8)
    for x, z in ((-6.8, 0), (1.5, -6.4), (6.5, 6.5)): floor_mark(C, 'soot', x, 0.004, z, 5)
    # Boiler rivet bands and extra gauges.
    for it in C.L['items']:
        if it['k'] != 'boiler': continue
        r, h = it['s'][0] / 2, it['s'][1]
        with G.at(*it['p'], ry=it['r']):
            for a in np.linspace(0, math.tau, 9)[:-1]: G.box('iron', math.cos(a + .4) * r, 0.3, math.sin(a + .4) * r, 0.05, h * .75 - 0.4, 0.05, skip='tb')
            G.tube('copper', [(r * .7, 1.0, r * .7), (r * .85, 1.0, r * .85), (r * .85, 2.6, r * .85), (r * .6, 2.9, r * .6)], 0.03, n=6)
            with G.at(-0.5, 1.6, r - 0.08, rx=pi / 2): G.cyl('brass', 0, 0, 0, 0.09, 0.08, n=12); G.cyl('porcelain', 0, 0.08, 0, 0.075, 0.005, n=12)
            with G.at(r * .85 + 0.05, 1.8, r * .85 + 0.05, ry=pi / 4), G.at(rx=pi / 2): G.torus('satin', 0, 0.05, 0, 0.12, 0.015, '#8a2a1a', n=12, k=4)


# ================================================================ movable props (kit.glb)
@kitdef('cavity')
def kit(G):
    N = G.node
    with N('k_pedsink'): P['pedsink'](G, 0.65, 0.95, 0.5, {})
    with N('k_bathmirror'): mirror(G)
    with N('k_tilepanel'):
        # A skin of tiles over a pier, which bursts away when a body is thrown against it.
        G.ext('cavity_tile', -0.47, 0.02, -0.012, 0.47, 1.58, 0.012, 0.95)
    with N('k_grate'):
        G.box('grate', 0, 0, 0, 1.4, 0.05, 1.4)
        for s in (-1, 1): G.box('rust', s * .7, 0, 0, 0.06, 0.06, 1.46); G.box('rust', 0, 0, s * .7, 1.46, 0.06, 0.06)
        for i in range(13): G.box('rust', -0.6 + i * 0.1, 0.05, 0, 0.025, 0.012, 1.4, skip='b')
        G.torus('brass', 0.4, 0.07, 0.4, 0.07, 0.012, n=12)
