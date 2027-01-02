"""Per-set assembly: slabs, extra dressing and bake settings."""
import math, random
from contextlib import contextmanager
import numpy as np
from mats import decal
import arch
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, balustrade, CROWN
from props import P, pi, books, jar, mug, glassware
import props2  # noqa: F401  (registers builders)
from props2 import car, toilet

SETS = {}
def setdef(name, **bake):
    def deco(f): SETS[name] = (f, bake); return f
    return deco


def common(G, L, skip=()):
    G.rooms = L['rooms']
    for R in L['rooms']: arch.room(G, R, arch.dress)
    for it in L['items']:
        if it['k'] in skip: continue
        f = P.get(it['k'])
        if not f: print('MISSING item', it['k']); continue
        with G.at(*it['p'], ry=it['r']): f(G, *it['s'], it)
    for s in L['stairs']: arch.stairs(G, s)


def R_(L, i): return next(r for r in L['rooms'] if r['id'] == i)


def onwall(G, R, side, a, y=0, z=0):
    """Context manager placing the origin on a wall at world coordinate `a`, facing into the room."""
    return _onwall(G, Side(R, side), a, y, z)


@contextmanager
def _onwall(G, S, a, y, z):
    with S.frame(G):
        with G.at(S.loc(a), y, z): yield


def tag(G, name, x, y, w, h, z=0.01): G.panel(decal(name), x, y, z, w, h)


def sign(G, name, x, y, z, w, h, back='iron', d=0.06):
    G.box(back, x, y - h / 2 - 0.03, z - d / 2, w + 0.06, h + 0.06, d, bev=0.01); G.panel(decal(name), x, y, z + 0.004, w, h)


def skyline(G, cx, cz, r0, r1, n, hmin, hmax, seed=3, arc=(0, math.tau)):
    r = random.Random(seed)
    for i in range(n):
        a = arc[0] + (arc[1] - arc[0]) * (i + r.random()) / n; d = r.uniform(r0, r1); w = r.uniform(14, 30); h = r.uniform(hmin, hmax)
        x, z = cx + math.cos(a) * d, cz + math.sin(a) * d; m = r.choice(['fac1', 'fac2', 'fac3', 'fac4'])
        G.box(m, x, -5, z, w, h + 5, w, skip='b'); G.box('concrete_d', x, h, z, w * .5, r.uniform(2, 6), w * .5, skip='b')
        if r.random() < 0.3: G.box(m, x, h, z, w * .6, h * .25, w * .6, skip='b')


def facade_windows(G, x0, x1, y0, y1, dx=3.2, dy=3.6, ww=1.3, wh=1.9, frame='concrete', dark=0.85, z=0.0):
    """Punched windows on a wall in the current frame (facing +Z)."""
    nx = int((x1 - x0) / dx); ny = int((y1 - y0) / dy)
    if nx < 1: return
    off = x0 + ((x1 - x0) - nx * dx) / 2
    for j in range(ny):
        y = y0 + j * dy
        G.ext(frame, x0, y - 0.5, z, x1, y - 0.38, z + 0.08, skip='n')
        for i in range(nx):
            x = off + (i + .5) * dx; r = G.r()
            G.panel('glassd' if r < dark else 'dimwin', x, y + wh / 2, z + 0.01, ww, wh)
            G.box(frame, x, y - 0.1, z + 0.06, ww + 0.2, 0.1, 0.14, skip='n'); G.box(frame, x, y + wh, z + 0.04, ww + 0.2, 0.18, 0.1, skip='n')
            G.box('iron', x, y, z + 0.02, 0.05, wh, 0.03, skip='ntb'); G.box('iron', x, y + wh / 2, z + 0.02, ww, 0.05, 0.03, skip='new')
            if r > 0.93: G.box('dull', x + 0.2, y, z + 0.25, 0.6, 0.4, 0.45, '#a8a8a0')


def fire_escape(G, x, y0, floors, dy=3.6, w=4):
    for j in range(floors):
        y = y0 + j * dy
        G.box('grate', x, y, 0.6, w, 0.05, 1.2)
        for s in (-1, 1): G.rod('iron', (x + s * w / 2, y, 1.2), (x + s * w / 2, y + 1, 1.2), 0.02, n=4); G.rod('iron', (x + s * w / 2, y + 1, 0), (x + s * w / 2, y + 1, 1.2), 0.02, n=4); G.rod('iron', (x + s * w / 2, y, 1.1), (x + s * w / 2, y - 0.8, 0), 0.025, n=4)
        G.rod('iron', (x - w / 2, y + 1, 1.2), (x + w / 2, y + 1, 1.2), 0.025, n=4)
        for i in range(1, 14): G.box('iron', x - w / 2 + i * w / 14, y, 1.2, 0.02, 1, 0.02, skip='tb')
        if j < floors - 1:
            for s in (0.3, 0.9): G.rod('iron', (x - 1.4, y, s), (x + 1.4, y + dy, s), 0.03, n=4)
            for k in range(12): t = (k + .5) / 12; G.box('iron', x - 1.4 + 2.8 * t, y + dy * t, 0.6, 0.22, 0.03, 0.6)


# ================================================================ alley
@setdef('alley', dist=3.0, rays=12, floor=0.4, grime=0.15)
def alley(G, L, D):
    common(G, L)
    G.flat('asphalt', -40, -4.5, 40, 4.5, 0, sub=1.0)
    G.ext('concrete', -24, 0, 4.0, 24, 0.12, 4.5, sub=2)
    # hotel wall with recessed courses and a doorway
    with G.at(0, 0, -4.5):
        wall(G, 'brick', -24, -1.6, 0, 26, sub=1.5); wall(G, 'brick', -0.4, 24, 0, 26, sub=1.5); wall(G, 'brick', -1.6, -0.4, 0, 1.1); wall(G, 'brick', -1.6, -0.4, 3.4, 26, sub=1.5)
        with G.at(-1, 1.1, 0):
            arch.reveal(G, 'concrete_d', 1.2, 2.3, 0, 1.2); G.panel('void', 0, 1.15, -1.2, 1.2, 2.3); G.flat('concrete_d', -.6, -1.2, .6, 0, 0)
            casing(G, 'satin', 1.2, 2.3, 0, 0.1, 0.05, '#2e4a3a')
            G.box('iron', 0, 2.55, 0.15, 0.3, 0.08, 0.3); G.box('lamp', 0, 2.5, 0.18, 0.2, 0.05, 0.18)
        for y in np.arange(0.6, 5, 0.6):
            for a, b in ((-24, -7.2), (-0.2, 24)): G.ext('brick', a, y, 0, b, y + 0.08, 0.04, 0.8, skip='n')
        # double delivery doors
        with G.at(-4.6, 1.1, 0):
            G.box('concrete_d', 0, 0, 0.02, 2.9, 2.9, 0.04)
            for s in (0, 1):
                with G.at(-1.3 + s * 1.3, 0, 0.08): doorleaf(G, 'satin', 1.3, 2.7, '#2e4a3a', 'iron', 0.08, (2, 3))
            casing(G, 'concrete', 2.7, 2.75, 0, 0.18, 0.12)
            sign(G, 'delivery', 0, 3.35, 0.08, 1.8, 0.5)
        with G.at(5.5, 0, 0):
            G.quad('shutter', (-1.8, 0, .03), (1.8, 0, .03), (1.8, 3.4, .03), (-1.8, 3.4, .03)); G.box('iron', 0, 3.4, 0.2, 3.9, 0.45, 0.4)
            for s in (-1, 1): G.box('iron', s * 1.85, 0, 0.06, 0.12, 3.4, 0.12)
            G.box('concrete', 0, 4.2, 0.9, 5, 0.2, 1.8, bev=0.03)
        with G.at(2.6, 2.2, 0):
            G.panel('glassd', 0, 0.6, 0.01, 0.5, 1.2)
            for i in range(5): G.rod('iron', (-.2 + i * .1, 0, .06), (-.2 + i * .1, 1.2, .06), 0.012, n=4)
            G.box('concrete', 0, -0.08, 0.06, 0.7, 0.08, 0.14)
        tag(G, 'playbill', -13.6, 1.7, 0.9, 1.3, 0.05)
        facade_windows(G, -24, 24, 6.5, 25, 3.0, 3.6)
        fire_escape(G, 12, 6.2, 5); fire_escape(G, -17, 6.2, 5)
        for x in (-9.5, 8.6, 18): G.cyl('rust', x, 0, 0.12, 0.07, 26, n=8, cap=False)
        G.tube('iron', [(-24, 4.9, 0.1), (24, 4.9, 0.1)], 0.04, n=6)
        for x in (16, -20): G.box('dull', x, 1.2, 0.12, 0.6, 0.8, 0.24, '#6a706c', bev=0.02); G.rod('iron', (x, 2, 0.1), (x, 4.9, 0.1), 0.03)
    with G.at(0, 0, 4.5, ry=pi):
        wall(G, 'brick2', -24, 24, 0, 9, sub=1.5); G.ext('concrete', -24, 9, -1, 24, 9.25, 0.1)
        for x in range(-22, 24, 6): G.box('brick2', x, 0, 0.15, 0.7, 9, 0.3, skip='nb')
        tag(G, 'tag1', -8, 1.8, 3.5, 1.8); tag(G, 'tag2', 8, 1.6, 3, 1.5); tag(G, 'noparking', 0, 2.6, 0.6, 0.8)
        facade_windows(G, -24, 24, 5.2, 8.5, 6, 3.6, 2.2, 1.4)
    for s in (-1, 1):
        with G.at(s * 24, 0, 0, ry=-s * pi / 2):
            wall(G, 'brick', -5, 5, 0, 14, sub=2); facade_windows(G, -5, 5, 4.5, 13, 3, 3.6)
            with G.at(0, 0, 0.05): P['gate'](G, 8, 3, 0.1, {'gap': 0.01})
    # dock
    G.ext('concrete', -7, 0.85, -4.5, 0.5, 1.1, -2.5, bev=0.02); G.ext('concrete_d', -6.9, 0, -4.5, 0.4, 0.85, -2.75, sub=1)
    for x in np.arange(-6.9, 0.6, 1.22): G.box('timber', x, 0, -2.62, 0.18, 0.86, 0.18, bev=0.01)
    G.ext('iron', -7, 1.0, -2.52, 0.5, 1.11, -2.48)
    G.box('paint', -4.6, 0.35, -2.5, 1.8, 0.4, 0.03, '#c8c4b4'); tag(G, 'keepclear', -4.6, 0.55, 1.7, 0.36, -2.48)
    for x in (-7, -5.1, -3.2, -1.3, 0.5): G.rod('iron', (x, 1.1, -2.55), (x, 2.05, -2.55), 0.024)
    for y in (2.05, 1.6): G.rod('iron', (-7, y, -2.55), (0.5, y, -2.55), 0.024); G.rod('iron', (-7, y, -2.55), (-7, y, -4.5), 0.024)
    G.rod('iron', (0.5, 2.05, -2.55), (0.5, 2.05, -2.75), 0.024)
    with G.node('far', noshadow=1): skyline(G, 0, 0, 45, 110, 26, 25, 90)


# ================================================================ drive
@setdef('drive', skip=True)
def drive(G, L, D):
    # Cabin, slightly enlarged so cameras fit. Front is +Z, driver on +X.
    hw = 0.98; W = '#1c1a1a'
    G.ext('carpet', -hw, -0.05, -1.7, hw, 0.05, 1.3, '#2a2a2a')
    for s in (-1, 1):
        G.ext('hide', s * hw, 0, -1.7, s * (hw + .08), 0.92, 1.3, W); G.ext('wood_dark', s * (hw - .01), 0.7, -1.6, s * (hw + .01), 0.82, 1.1)
        G.ext('chrome', s * (hw - .02), 0.91, -1.7, s * (hw + .06), 0.94, 1.3)
        G.box('hide', s * (hw - .05), 0.6, -0.7, 0.1, 0.06, 0.5, '#2a2626', bev=0.02); G.box('hide', s * (hw - .05), 0.6, 0.3, 0.1, 0.06, 0.5, '#2a2626', bev=0.02)
        for z0, z1 in ((-1.75, -1.25), (1.3, 0.75)): G.tube('hide', [(s * hw, 0.9, z0), (s * (hw - .12), 1.42, z1)], 0.05, '#3a3836')
        G.tube('chrome', [(s * hw, 0.92, -0.2), (s * (hw - .12), 1.42, -0.2)], 0.03, n=6)
        G.tube('chrome', [(s * (hw - .12), 1.41, -1.25), (s * (hw - .12), 1.41, 0.75)], 0.02, n=6)
    G.ext('cloth', -hw + .1, 1.42, -1.3, hw - .1, 1.47, 0.8, '#6a6862', sub=0.5)
    G.ext('hide', -hw, 0, -1.8, hw, 0.95, -1.6, W); G.ext('hide', -hw, 0.9, -1.75, hw, 0.95, -1.2, W)
    # seats
    for z in (-0.75, 0.25):
        G.soft('hide', 0, 0.1, z + 0.05, 1.8, 0.34, 0.6, '#2c2424', 0.08)
        for i in range(8): G.soft('hide', -0.77 + i * 0.22, 0.4, z + 0.05, 0.21, 0.06, 0.56, '#332a2a', 0.03, n=1)
        with G.at(0, 0.4, z - 0.3, rx=-0.18):
            G.soft('hide', 0, 0, 0, 1.8, 0.68, 0.16, '#2c2424', 0.07)
            for i in range(8): G.soft('hide', -0.77 + i * 0.22, 0.04, 0.08, 0.21, 0.6, 0.05, '#332a2a', 0.025, n=1)
            if z > 0:
                for s in (-1, 1): G.soft('hide', s * 0.42, 0.72, 0, 0.28, 0.16, 0.1, '#2c2424', 0.04)
    G.soft('hide', 0, 0.6, 1.15, 1.96, 0.38, 0.45, '#1e1c1c', 0.08); G.box('chrome', 0, 0.78, 0.92, 1.8, 0.03, 0.02)
    for i in range(3):
        with G.at(0.28 + i * 0.14, 0.86, 0.925, rx=-pi / 2): G.cyl('chrome', 0, 0, 0, 0.055, 0.01); G.cyl('lcd' if i == 1 else 'blackp', 0, 0.01, 0, 0.045, 0.003)
    with G.at(0.42, 0.9, 0.72, rx=-1.15): G.torus('blackp', 0, 0, 0, 0.19, 0.016, n=24); G.rod('chrome', (-.19, 0, 0), (.19, 0, 0), 0.012); G.rod('blackp', (0, 0, 0), (0, -0.35, 0), 0.03)
    G.box('blackp', 0, 1.28, 0.85, 0.24, 0.07, 0.03, bev=0.01); G.rod('blackp', (0, 1.34, 0.85), (0, 1.43, 0.8), 0.01)
    G.ext('gloss', -1.0, 0.3, 1.3, 1.0, 0.9, 3.0, '#0c0e10', bev=0.08); G.ext('gloss', -1.0, 0.3, -3.0, 1.0, 0.93, -1.75, '#0c0e10', bev=0.08)
    for s in (-1, 1): G.ext('gloss', s * 1.04, 0.3, -1.8, s * 1.1, 0.92, 1.35, '#0c0e10')

    # City chunks, 60 m long, scrolled by the view. Road along Z; kerbs at x = ±7, building line at ±11.
    def chunk(name, seed, special=None):
        G.rng = random.Random(seed)
        with G.node(name, noshadow=1):
            G.flat('asphalt', -7, 0, 7, 60, 0)
            for z in range(0, 60, 6): G.flat('paint', -0.08 + 3.5, z, 0.08 + 3.5, z + 3, 0.01, '#c8b060'); G.flat('paint', 3.7, z, 3.86, z + 3, 0.01, '#c8b060')
            for s in (-1, 1):
                G.ext('pave', s * 7, 0, 0, s * 12, 0.15, 60, skip='b'); G.ext('concrete', s * 7, 0, 0, s * 7.2, 0.16, 60, skip='b')
                with G.at(s * 11.5, 0, 30, ry=-s * pi / 2):
                    x = -30.0; i = 0; fixed = [22, 16, 22] if special and s < 0 else None
                    while x < 29:
                        w = fixed[i] if fixed else G.pick([10, 12, 15, 20]); w = min(w, 30 - x)
                        if 30 - x - w < 6: w = 30 - x
                        sp = special if (special and s < 0 and x <= 0 < x + w) else None
                        shopfront(G, x, x + w, sp, seed * 10 + i); x += w; i += 1
                for z in (8, 38):
                    X = s * 7.5; G.cyl('iron', X, 0, z, 0.09, 7, n=6, r2=0.06); G.tube('iron', [(X, 7, z), (X - s * .8, 7.6, z), (X - s * 2, 7.6, z)], 0.05, n=5); G.box('frost', X - s * 2, 7.45, z, 0.6, 0.1, 0.3)
                with G.at(s * 7.6, 0.15, 22): P['hydrant'](G, .4, .8, .4, {})
                with G.at(s * 7.8, 0.15, 50): G.cyl('dull', 0, 0, 0, 0.3, 0.9, '#2e4a3a', n=10)
                for z in (15, 27, 45):
                    if G.r() < 0.6 and not (special and s < 0):
                        with G.at(s * 5.9, 0, z, ry=0 if s < 0 else pi): car(G, 1.85, 1.45, 4.5, G.pick(['#5a1e1a', '#2a3a4a', '#8a8474', '#c8a020', '#303030']), 'car', simple=True)
    for i in range(3): chunk(f'chunk{i}', i + 1)
    for i, sp in enumerate(('noodles', 'club', 'office')): chunk('chunk_' + sp, 10 + i, sp)
    with G.node('far', noshadow=1):
        skyline(G, 0, 0, 90, 200, 40, 40, 160, 5)


def shopfront(G, x0, x1, sp, seed):
    w = x1 - x0; c = (x0 + x1) / 2; h = G.r(14, 40); m = G.pick(['brick', 'brick2', 'concrete', 'fac4'])
    if sp == 'office':
        G.ext('fac3', x0, 0, -20, x1, 120, 0, skip='b'); G.ext('concrete_d', x0, 0, -1, x1, 6, 0.3)
        G.panel('glassd', c, 2.6, 0.32, w - 2, 4.6)
        for i in range(int(w / 2) + 1): G.box('steel', x0 + 1 + i * (w - 2) / int(w / 2), 0.3, 0.36, 0.1, 4.6, 0.1)
        G.box('steel', c, 5, 1.5, 8, 0.3, 3); sign(G, 'office', c, 9, 0.4, 9, 1.6); return
    if sp == 'club':
        G.ext('brick_dark', x0, 0, -15, c - 2, h, 0, skip='b'); G.ext('brick_dark', c + 2, 0, -15, x1, h * .8, 0, skip='b'); G.ext('brick_dark', c - 2, 0, -15, c + 2, h, -10)
        G.flat('asphalt', c - 2, -10, c + 2, 0, 0.16); sign(G, 'club', c, 3.4, -9.9, 2.6, 0.9); G.box('iron', c, 0, -9.95, 1.4, 2.4, 0.1)
        G.box('neon', c - 1.95, 0.5, -5, 0.06, 0.06, 8); G.box('neon', c + 1.95, 2.8, -5, 0.06, 0.06, 8)
        facade_windows(G, x0, c - 2, 5, h - 1); facade_windows(G, c + 2, x1, 5, h * .8 - 1); return
    fm = G.pick(['fac1', 'fac2', 'fac4', 'fac1'])
    G.ext(fm, x0, 4.5, -15, x1, h, 0, skip='b'); G.ext('concrete', x0, 4.3, -0.2, x1, 4.7, 0.25); G.ext('concrete', x0, h, -15, x1, h + 0.6, 0.3)
    G.ext(m if m != 'fac4' else 'concrete', x0, 0, -15, x1, 4.5, -0.3, skip='b')
    for x in (x0 + 0.25, x1 - 0.25): G.box('concrete_d', x, 0, -0.1, 0.5, 4.5, 0.5)
    n = max(1, int(w / 6)); sw = (w - 1) / n
    for i in range(n):
        cx = x0 + 0.5 + sw * (i + .5)
        if sp == 'noodles':
            G.panel(decal('win0'), cx, 1.7, -0.28, sw - 0.4, 2.6); sign(G, 'noodles', cx, 3.7, 0.1, sw - 0.3, 1.1)
            for k in range(5): G.ball('red', cx - sw / 2 + 0.6 + k * (sw - 1.2) / 4, 2.9, 0.8, 0.2, n=8, sy=1.2)
            with G.at(cx, 3.1, 0.6, rx=0.3): G.box('cloth', 0, 0, 0, sw - 0.4, 0.05, 1.4, '#a82a1a')
            continue
        G.panel(G.pick([decal('win1'), decal('win2'), 'glassd', decal('win0'), decal('win3')]), cx, 1.7, -0.28, sw - 0.4, 2.4)
        G.box('iron', cx, 0, -0.2, sw - 0.3, 0.5, 0.2); G.box('iron', cx, 0.5, -0.24, 0.08, 2.4, 0.1)
        sign(G, f'shop{(seed + i) % 8}', cx, 3.65, 0.05, sw - 0.4, 0.8)
        if G.r() < 0.5:
            with G.at(cx, 3.0, 0.6, rx=0.35): G.box('cloth', 0, 0, 0, sw - 0.5, 0.05, 1.5, G.pick(['#2e5a4a', '#7a2a2a', '#2a3a5a', '#8a7a4a']))


# ================================================================ tenement
@setdef('tenement', dist=1.5, gain=0.16, amb=(0.42, 0.45, 0.42), grime=0.12)
def tenement(G, L, D):
    common(G, L)
    for R in L['rooms']:
        x0, z0, x1, z1 = R['b']; y = R['y'] + R['h']
        if R['style'] == 'lift':
            b = R['y']
            for S in sides(R):
                with S.frame(G):
                    for a, c in S.spans(0, 2):
                        n = int((c - a) / 0.07)
                        for i in range(n): G.box('slats', a + (i + .5) * (c - a) / n, 0.1, 0.015, (c - a) / n - 0.015, 2.3, 0.03, G.r(.8, 1.1), skip='ntb')
                        if S.side != 's':
                            G.rod('wood_mid', (a + .15, 0.92, 0.09), (c - .15, 0.92, 0.09), 0.025)
                            for t in (.3, c - .3): G.rod('brass', (t, 0.92, 0.03), (t, 0.92, 0.09), 0.012)
            G.box('steel', 0, y - 0.04, 0, 1.3, 0.04, 1.3); G.box('tube', 0, y - 0.05, 0, 1.1, 0.02, 1.1)
            with G.at(0.78, b, 0.97, ry=pi):
                G.box('steel', 0, 0.8, 0, 0.26, 1.1, 0.03, bev=0.005)
                for i in range(2):
                    for j in range(12):
                        with G.at((i - .5) * 0.1, 0.95 + j * 0.07, 0.015, rx=pi / 2): G.cyl('amber' if (i, j) == (1, 5) else 'porcelain', 0, 0, 0, 0.018, 0.012, n=8)
            G.box('frost', 0, b + 2.3, 0.99, 1.0, 0.14, 0.02)
            tag(G, 'tag3', 0.1, b + 1.6, 0.7, 0.5, -0.965)
    lob = R_(L, 'lobby')
    fluoro(G, 0, 3.0, 3.4, 1.4); fluoro(G, -7, 2.8, 3.4, 1.4); fluoro(G, -1.8, 3.0, 3.4); fluoro(G, 1.8, 3.0, 3.4)
    with onwall(G, lob, 's', 0.3):
        tag(G, 'tag1', 0.9, 1.9, 2.4, 1.3); tag(G, 'tag2', -1.6, 1.3, 1.8, 1.0)
        for i in range(7):
            with G.at(G.r(-2.8, 2.8), G.r(0.4, 2.6), 0.005, rz=pi / 4): G.cbox('gloss', 0, 0, 0, 0.13, 0.13, 0.03, '#8a2a1e', bev=0.01)
    with onwall(G, lob, 'n', 0.85, 1.2): G.box('steel', 0, -0.1, 0.01, 0.1, 0.2, 0.02); G.box('amber', 0, -0.02, 0.02, 0.04, 0.04, 0.01)
    with onwall(G, lob, 'n', 0, 2.45): G.box('steel', 0, -0.1, 0.01, 0.5, 0.2, 0.03); G.box('amber', 0.1, -0.03, 0.03, 0.05, 0.06, 0.01)
    with onwall(G, lob, 'n', -2.2, 1.5): tag(G, 'notice', 0, 0, 0.6, 0.8)
    ves = R_(L, 'vestibule')
    with onwall(G, ves, 's', -6, 1.5): tag(G, 'tag3', 0, 0, 1.6, 1.0)
    with onwall(G, ves, 's', -9, 1.6): tag(G, 'notice', 0, 0, 0.5, 0.7)
    U = 12
    for z in np.arange(4, 27, 4.5): dome(G, 0, U + 2.7, z, 0.17, 'tube')
    dome(G, -0.3, U + 2.7, 28.6, 0.2, 'tube'); dome(G, -0.5, U + 2.6, 31.5)
    hall, alc = R_(L, 'hall'), R_(L, 'alcove')
    with onwall(G, hall, 'e', 17.5, 1.5): tag(G, 'rabbit', 0, 0, 1.6, 1.2)
    with onwall(G, hall, 'w', 24, 1.4): tag(G, 'tag2', 0, 0, 2.2, 1.2)
    with onwall(G, hall, 'e', 25, 1.5): tag(G, 'tag1', 0, 0, 2.2, 1.2)
    with onwall(G, hall, 'w', 9.5, 1.5): tag(G, 'tag3', 0, 0, 1.2, 0.8)
    with onwall(G, alc, 's', 1.6, 1.5): tag(G, 'tag1', 0, 0, 2.4, 1.6)
    with onwall(G, alc, 's', -2.1, 1.4): tag(G, 'tag2', 0, 0, 1.6, 1.4)
    with onwall(G, alc, 'e', 28.6, 1.5): tag(G, 'tag3', 0, 0, 2, 1.3)
    with onwall(G, alc, 'w', 28.6, 1.5): tag(G, 'tag2', 0, 0, 2, 1.3)
    G.tube('dull', [(0.9, U + 2.6, 1.3), (0.9, U + 2.6, 27)], 0.03, '#8a3a2a', n=6)
    with onwall(G, R_(L, 'beyond'), 's', -0.5, 1.3): P['frame'](G, 0.5, 0.6, 0.04, {'art': 2})


# ================================================================ oracle
@setdef('oracle', dist=1.2, gain=0.07, amb=(0.62, 0.58, 0.52), grime=0.04)
def oracle(G, L, D):
    common(G, L)
    W, K, E = R_(L, 'waiting'), R_(L, 'kitchen'), R_(L, 'entry')
    arch.coffer(G, W, 1.0)
    dome(G, -5, 2.8, -4.4, 0.2); dome(G, 3.4, 2.75, -7, 0.22); dome(G, 2.8, 2.6, -3.9, 0.12)
    # floral paper on the kitchen's south and west walls
    for S in sides(K):
        if S.side in 'sw':
            with S.frame(G):
                for a, b in S.spans(0, 3): wall(G, 'floral', a, b, 1.0, 2.75, 0.004, sub=0.6); run(G, 'wood_light', arch.RAIL, a, b, 1.0)
    with onwall(G, K, 'w', -6.3, 1.3): P['frame'](G, 0.5, 0.6, 0.04, {'art': 3})
    with onwall(G, K, 's', 5.3, 1.5):
        G.box('wood_light', 0, 0, 0.1, 1.0, 0.03, 0.2)
        for i in range(6): props_jar(G, -0.4 + i * 0.16, 0.03, 0.1)
        for i in range(4):
            with G.at(-0.36 + i * 0.24, -0.12, 0.08): mug(G, 0, 0, 0, ['#c8a060', '#6a8a9a', '#b85a3a', '#e0e0d0'][i])
    with onwall(G, K, 'e', -5.6, 1.6):
        with G.at(rx=pi / 2): G.cyl('gloss', 0, 0, 0, 0.16, 0.04, '#b85a3a', n=20); G.cyl('porcelain', 0, 0.04, 0, 0.14, 0.005, n=20)
    # hanging utensils over the west counter
    with onwall(G, K, 'w', -8.3, 1.45):
        G.rod('chrome', (-.5, 0, .04), (.5, 0, .04), 0.008)
        for i in range(7): x = -0.42 + i * 0.14; G.rod('steel', (x, 0, .04), (x, -0.22, .04), 0.006, n=4); G.ball('steel' if i % 2 else 'wood_light', x, -0.25, 0.04, 0.03, n=8, sz=0.4)
    with G.at(5.75, 1.1, -8.2): G.lathe('satin', 0, 0, 0, [(.05, 0), (.06, .1)], '#b86a4a', n=10); G.ball('paint', 0, 0.15, 0, 0.08, '#4a7a34', n=8)
    # waiting room extras
    with onwall(G, W, 's', -0.6, 0):
        with G.at(0, 0, 0.2):
            G.box('wood_dark', 0, 0, 0, 1.1, 0.9, 0.36, bev=0.01)
    for j in range(2):
        with G.at(-0.6, 0.08 + j * 0.42, 2.8, ry=pi): G.box('paint', 0, 0, 0.181, 1.0, 0.36, 0.005, '#1a120c'); books(G, 0, 0, 0.2, 0.96, 0.3, 0.05)
    with G.at(-0.6, 0.9, 2.8): glassware(G, 0, 0, 0, 0.8, 4)
    with G.at(-3.6, 0, -2.65): P['plant'](G, .5, 1.4, .5, {})
    with G.at(1.75, 0, -2.6):
        G.cyl('wood_dark', 0, 0, 0, 0.03, 0.6); G.cyl('wood_dark', 0, 0.6, 0, 0.25, 0.03, n=18); G.cyl('wood_dark', 0, 0, 0, 0.18, 0.03)
        G.lathe('porcelain', 0, 0.63, 0, [(.06, 0), (.1, .12), (.03, .28)], '#4a6a8a', n=12); G.lathe('shade', 0, 0.88, 0, [(.17, 0), (.1, .22)], n=16)
    with onwall(G, W, 'e', 0, 1.3): P['frame'](G, 0.5, 0.7, 0.04, {'art': 6})
    # bead rod
    G.rod('wood_dark', (2.15, 2.12, -4.7), (3.45, 2.12, -4.7), 0.015)
    with G.at(-3.5, 0, -5.3): P['plant'](G, .5, 1.1, .5, {})
    with G.at(-5.5, 0, -4.4): P['rug'](G, 3.6, 0, 1.1, {})
    # wainscot and picture rail warm up the waiting room
    for S in sides(W):
        with S.frame(G):
            for a, b in S.spans(0, 1.0):
                wall(G, 'wood_mid', a, b, 0.13, 0.85, 0.006, '#c8a888', sub=0.6); run(G, 'wood_dark', arch.RAIL, a, b, 0.86)
                for x in np.arange(a + 0.3, b - 0.1, 0.6): G.box('wood_dark', x, 0.13, 0.01, 0.05, 0.72, 0.02, skip='ntb')
            for a, b in S.spans(2.5, 2.7): run(G, 'wood_dark', arch.RAIL, a, b, 2.6)
    with onwall(G, W, 'w', -1.4, 1.3): P['frame'](G, 0.6, 0.8, 0.04, {'art': 2})
    with onwall(G, W, 's', 3.0, 1.5): P['frame'](G, 0.4, 0.5, 0.04, {'art': 1})
    with G.at(3.55, 0, 0.1): P['plant'](G, .5, 1.5, .5, {})
    with G.at(-0.3, 0, 2.0, ry=0.4): G.soft('brocade', 0, 0.01, 0, 0.5, 0.12, 0.5, '#6a7a5a', 0.05, puff=0.03)
    for i in range(5):
        with G.at(G.r(-1.5, 0.5), 0.016 + i * .001, G.r(-1.2, 0.2), ry=G.r(0, 3)): G.flat('paper', -.14, -.1, .14, .1, 0, G.pick(['#ffffff', '#f0e0c0', '#e0e8f0']))


def props_jar(G, x, y, z): jar(G, x, y, z, 0.05, G.r(.1, .18), G.pick(['#d8c8a0', '#b86a4a', '#7a9a8a']))


# ================================================================ stairs
@setdef('stairs', dist=2.5, gain=0.05, amb=(0.5, 0.5, 0.45), grime=0.15, rays=10)
def stairs(G, L, D):
    common(G, L)
    for s in L['slabs']:
        x0, y0, z0, x1, y1, z1 = s['b']; near = -1 < y1 < 9
        G.flat('checker', x0, z0, x1, z1, y1, sub=0.6 if near else 2); G.flat('plaster_dirty', x0, z0, x1, z1, y0, down=True, sub=1.5)
        ez = z0 if z0 > 0 else z1
        G.ext('satin', -1.8, y0 - 0.05, ez - 0.05, 1.8, y1 + 0.08, ez + 0.05, '#cfc6b0')
        balustrade(G, (-1.88, y1 + 0.08, ez), (1.88, y1 + 0.08, ez), 0.9, not near)
    W = R_(L, 'well')
    for S in sides(W):
        with S.frame(G):
            for lvl in range(-12, 12, 4):
                base = lvl + 16 + (0 if S.side != 'n' else 2)
                if S.side in 'ns':
                    for a, b in S.spans(base, base + 1.2):
                        G.ext('panel_old', a, base, 0, b, base + 1.1, 0.03, skip='n'); run(G, 'wood_dark', arch.RAIL, a, b, base + 1.1)
                    run(G, 'plaster_dirty', [(o * 1.6, u * 1.6) for o, u in CROWN], 0, S.L, base + 3.7)
                    for c in (1.2, S.L - 1.2):
                        if any(abs(c - g['c']) < 1.6 and abs(g['sill'] - base) < 1 for g in S.gaps): continue
                        # blind arch
                        G.ext('plaster_dirty', c - .6, base + 1.3, 0, c + .6, base + 2.6, 0.01, skip='n')
                        G.tube('marble', [(c + .65 * math.cos(t), base + 2.6 + .65 * math.sin(t), 0.03) for t in np.linspace(0, pi, 10)], 0.05, n=5)
                        for s in (-1, 1): G.box('marble', c + s * .65, base + 1.3, 0.03, 0.1, 1.3, 0.06)
                else:
                    for c in np.arange(0.3, S.L, 2.65): G.box('plaster_dirty', c, base, 0.06, 0.4, 4, 0.12, skip='ntb')
                    run(G, 'plaster_dirty', [(o * 1.4, u * 1.4) for o, u in CROWN], 0, S.L, base + 3.9)
    # skylight
    G.flat('sky', -4, -5.6, 4, 5.6, 14.5, down=True)
    for i in range(9): G.box('iron', -4 + i, 13.9, 0, 0.08, 0.12, 11.2)
    for j in range(12): G.box('iron', 0, 13.9, -5.5 + j, 8, 0.12, 0.08)
    for (x, y, z) in ((-3, 2.2, 5.55), (3, 6.2, 5.55), (-2.6, 4.2, -5.55), (3, 4.2, -5.55)):
        with G.at(x, y, z, ry=pi if z > 0 else 0): P['sconce'](G, .2, .35, .15, {})
    with G.at(0, 6, -5.6):
        with G.at(-0.8, 0, 0.05): doorleaf(G, 'wood_dark', 1.6, 2.6)
        casing(G, 'marble', 1.6, 2.6, 0, 0.16, 0.06)
    with G.at(1.5, 4, 9, ry=pi):
        with G.at(-0.6, 0, 0.05): doorleaf(G, 'wood_dark', 1.2, 2.4)
    with G.at(1.8, 2, -8.5, ry=-1.2): P['sheeted'](G, 1, 1.2, 1, {})


# ================================================================ eighth
@setdef('eighth', dist=1.8, gain=0.2, amb=(0.26, 0.28, 0.25), grime=0.22, rays=10)
def eighth(G, L, D):
    common(G, L)
    for R in L['rooms']:
        x0, z0, x1, z1 = R['b']; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        if R['style'] == 'grand' and x1 - x0 > 5:
            G.lathe('plaster_dirty', cx, 3.6, cz, [(0, -.08), (.3, -.06), (.5, -.02), (.6, 0)], n=16, cap=False)
            G.rod('brass', (cx, 3.55, cz), (cx, 3.0, cz), 0.015); G.torus('brass', cx, 3.0, cz, 0.4, 0.02)
            for i in range(6): a = i * pi / 3; G.cyl('dimlamp' if i % 2 else 'porcelain', cx + .4 * math.cos(a), 3.0, cz + .4 * math.sin(a), 0.025, 0.12, n=6); G.rod('brass', (cx, 3.1, cz), (cx + .4 * math.cos(a), 3.0, cz + .4 * math.sin(a)), 0.01, n=4)
        if R['id'].startswith('corr'):
            for z in np.arange(z0 + 2, z1, 5): dome(G, 0, 3.6, z, 0.2, 'dimlamp')
    B = R_(L, 'bath')
    with G.at(-10.8, 0, -9.85, ry=pi): toilet(G, 0, 0)
    with onwall(G, B, 'w', -10.4, 1.3): P_mirror(G)
    with onwall(G, B, 's', -12.5, 1.2):
        with G.at(0, 0, 0.05, rx=pi / 2): G.torus('brass', 0, 0, 0, 0.1, 0.01)
    dome(G, -12, 3.2, -12, 0.15, 'tube')
    for rid, sd, a, k in (('roomA', 's', -6, 2), ('roomB', 's', -3.5, 4), ('roomC', 'n', -6, 5), ('roomD', 's', 5, 1), ('roomE', 'n', 6, 6), ('corr', 'e', 8, 3), ('corr', 'w', -9, 2)):
        with onwall(G, R_(L, rid), sd, a, 1.5, 0.05):
            with G.at(rz=G.r(-.08, .08)): P['frame'](G, 0.9, 1.1, 0.04, {'art': k})
    with G.at(-8.9, 0, -0.3, ry=pi / 2):
        G.box('wood_dark', 0, 0, 0, 0.5, 1.0, 0.4, bev=0.01); G.box('hide', 0, 1.0, 0, 0.4, 0.06, 0.3, '#5a1e1a'); G.box('paper', 0, 1.06, 0, 0.36, 0.01, 0.26)
    with onwall(G, R_(L, 'corr'), 's', 0):
        with G.at(-0.8, 0, 0.05): doorleaf(G, 'wood_dark', 1.6, 2.6)
    for (x, z) in ((-3, 2.8), (7.5, -2), (-8.5, -9), (3, 8), (-4.5, -10.5)):
        with G.at(x, 0, z): P['rubble'](G, 1.2, 0.25, 1.0, {})
    for (x, z, r) in ((8.6, -3, -1.57), (-9.3, -5.2, 1.57), (4, 0.3, 0)):
        with G.at(x, 0, z, ry=r): P['radiator'](G, 1.2, 0.8, 0.22, {})
    for (x, z) in ((-5.6, 8), (-5.6, -1.5), (-5.6, -11.5), (5.3, 4.5), (5.3, -6)):
        with G.at(x, 0.004, z, ry=G.r(-.1, .1), sc=(1.1, 1, 1.1)): P['rug'](G, 4, 0, 3.2, {})
    for i in range(26):  # fallen planks and plaster
        x, z = G.r(-9.3, 8.7), G.r(-15.5, 11.5)
        if abs(x) < 1.8 or (x > 0 and (z > 8.8 or z < -11.8)): continue
        with G.at(x, 0.02, z, ry=G.r(0, 3), rz=G.r(-.05, .05)): G.box('timber' if i % 2 else 'plaster_dirty', 0, 0, 0, G.r(.4, 1.4) if i % 2 else G.r(.2, .5), 0.03, 0.1 if i % 2 else G.r(.2, .4))
    for (x, z) in ((-7, 6), (-4, -4), (6, 6), (-7.5, -14)):  # holes in the ceiling with hanging lath
        G.flat('void', x - .6, z - .5, x + .6, z + .5, 3.59, down=True)
        for i in range(6): G.rod('timber', (x - .6 + i * .22, 3.58, z - .5), (x - .6 + i * .22 + G.r(-.1, .1), 3.58 - G.r(0, .5), z + G.r(-.1, .5)), 0.015, n=4)


def P_mirror(G): G.box('chrome', 0, 0, 0.02, 0.6, 0.8, 0.03); G.panel('mirror', 0, 0.4, 0.04, 0.54, 0.74)


# ================================================================ walls
def lath(G, x, y0, y1, z0, z1, face=-1):
    """Back of a lath-and-plaster wall in the plane x, studs toward `face`."""
    q = [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)]
    G.quad('lathback', *(q if face < 0 else q[::-1]), sub=1.0)
    for z in np.arange(z0 + 0.2, z1, 0.45): G.ext('timber', x, y0, z - 0.025, x + face * 0.09, y1, z + 0.025, skip='tb')
    for y in np.arange(y0, y1, 2.4): G.ext('timber', x, y, z0, x + face * 0.09, y + 0.05, z1)


@setdef('walls', dist=1.6, gain=0.08, amb=(0.45, 0.46, 0.42), grime=0.18, rays=10)
def walls(G, L, D):
    common(G, L)
    B = 14
    G.quad('brick_dark', (-0.7, 4.5, 2.3), (-0.7, 4.5, -2.3), (-0.7, 27, -2.3), (-0.7, 27, 2.3), sub=1.0)
    G.quad('timber', (1, 4.5, 2), (-1, 4.5, 2), (-1, 27, 2), (1, 27, 2), sub=1.5)
    for y in np.arange(5, 27, 1.2): G.ext('timber', -0.7, y, 1.9, 0.7, y + 0.1, 2.0)
    G.flat('concrete_d', -1, -2.3, 1, 2.3, 27, down=True); G.box('frost', 0, 26.9, 0, 0.5, 0.1, 1.0)
    lath(G, 0.78, 4.5, B, -2, 2); lath(G, 0.78, B + 3.6, 27, -2, 2)
    for y in np.arange(6, 27, 3.6):
        if abs(y - B) > 1 and not (B < y < B + 3.6): G.ext('timber', 0.55, y, -2, 0.78, y + 0.25, 2)
    with G.node('cutaway'):
        G.quad('timber', (-1, 4.5, -2), (1, 4.5, -2), (1, 27, -2), (-1, 27, -2), sub=1.5)
        for y in np.arange(5.5, 27, 1.2): G.ext('timber', -0.7, y, -2.0, 0.7, y + 0.1, -1.9)
    with G.node('section', noshadow=1):
        G.quad('void', (30, -10, -2.4), (-30, -10, -2.4), (-30, 40, -2.4), (30, 40, -2.4))
        G.ext('brick', -1.3, 4.5, -2.45, -0.7, 27, -2.4, '#6a5a50'); G.ext('plaster_dirty', 0.7, 4.5, -2.45, 0.9, 27, -2.4, '#807868')
        for y in np.arange(6.8, 27, 3.6):
            G.ext('timber', -6, y, -2.45, -1.3, y + 0.3, -2.4, '#504840'); G.ext('timber', 0.9, y, -2.45, 6, y + 0.3, -2.4, '#504840')
    for s in L['slabs']:
        if s['k'] == 'brickpier':
            x0, y0, z0, x1, y1, z1 = s['b']; G.ext('brick' if y0 > 1 else 'brick_dark', x0, y0, z0, x1, y1, z1, sub=0.8, skip='tb')
            if y0 < 1: G.ext('concrete_d', x0 - .08, 0, z0 - .08, x1 + .08, 0.4, z1 + .08, bev=0.03); G.ext('concrete_d', x0 - .1, 3.9, z0 - .1, x1 + .1, 4.5, z1 + .1)
    # bathroom extras
    Bt = R_(L, 'bath')
    with G.at(1.5, B, 3.45, ry=pi): toilet(G, 0, 0)
    with onwall(G, Bt, 'n', 6.6, 1.3): P_mirror(G)
    with onwall(G, Bt, 'e', 1.3, 1.2): G.box('porcelain', 0, 0, 0.01, 0.08, 0.12, 0.02)
    with onwall(G, Bt, 'e', 2.4, 0): G.tube('rust', [(0, 0, .08), (0, 3.6, .08)], 0.04)
    G.tube('rust', [(1, B + 3.4, 3.6), (8.3, B + 3.4, 3.6)], 0.05); fluoro(G, 5, B + 3.6, 1.0)
    # ragged edge of the breach
    for i in range(40):
        t = i / 40; z = -2 + 4 * t
        G.rock('rubble', 0.85, B + 3.6 - G.r(0.1, 0.5), z, G.r(.1, .25))
    for s in (-1, 1):
        for i in range(14): G.rock('rubble', 0.85, B + i * 0.26, s * (2 - G.r(0, .25)), G.r(.12, .25))
    for i in range(50): G.rock('rubble', G.r(0.9, 2.6), B, G.r(-2, 2), G.r(.04, .14))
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
    for z in (-4, 4.5): G.box('frost', 15.95, 0.2, z, 0.05, 2.4, 1.8)
    G.ext('void', -7.2, 0, 4.8, -5.8, 0.012, 6.2, skip='b')
    for s in (-1, 1): G.box('iron', -6.5 + s * .76, 0, 5.5, 0.1, 0.04, 1.62); G.box('iron', -6.5, 0, 5.5 + s * .76, 1.62, 0.04, 0.1)
    G.ext('concrete_d', -1.0, 4.3, -2.3, 1.0, 4.5, -2.0); G.ext('concrete_d', -1.0, 4.3, 2.0, 1.0, 4.5, 2.3)


# ================================================================ streets
@setdef('streets', dist=4, rays=8, floor=0.45, grime=0.15)
def streets(G, L, D):
    common(G, L)
    for s in L['slabs']:
        x0, y0, z0, x1, y1, z1 = s['b']; k = s['k']
        if k == 'asphalt':
            G.flat('asphalt', x0 - (60 if s.get('road') else 0), z0, x1 + (60 if s.get('road') else 0), z1, 0, sub=3 if not s.get('road') else 0)
            if s.get('road'):
                for x in range(-60, 90, 6): G.flat('paint', x, -0.08, x + 3, 0.08, 0.01, '#b8a050')
        elif k == 'sidewalk': G.ext('pave', x0 - 60, 0, z0, x1 + 60, 0.15, z1, skip='b')
        elif k == 'farblock': G.ext('fac2', x0, 0, z0, x1, y1, z1, skip='b')
        elif k == 'warehouse': warehouse(G, s)
    for (x0, x1) in ((-100, -40), (50, 110)):
        G.ext('fac1', x0, 0, -40, x1, 22, -7, skip='b'); G.ext('fac4', x0, 0, 7, x1, 26, 30, skip='b')
    # crash debris
    for i in range(30): G.rock('rust', G.r(-14, -3), 0, G.r(-4, -1.5), G.r(.05, .2), sy=0.4)
    with G.at(-1.5, 0, -5.5, ry=0.4): G.soft('cloth', 0, 0.15, 0, 1.8, 0.3, 0.7, '#2a2e30', 0.12, puff=0.05)
    with G.node('far', noshadow=1): skyline(G, 10, -20, 110, 200, 36, 30, 120, 8)


def warehouse(G, s):
    x0, y0, z0, x1, y1, z1 = s['b']; m = 'brick2' if s.get('brick') else 'concrete'
    if s.get('brick') and x0 >= 50: m = 'brick'
    G.ext(m, x0, 0, z0, x1, y1, z1, skip='bt', sub=4); G.ext('concrete_d', x0 - .1, y1, z0 - .1, x1 + .1, y1 + 0.5, z1 + .1, skip='b')
    F = {'s': ((x0 + x1) / 2, z1, 0, x1 - x0), 'n': ((x0 + x1) / 2, z0, pi, x1 - x0), 'e': (x1, (z0 + z1) / 2, pi / 2, z1 - z0), 'w': (x0, (z0 + z1) / 2, -pi / 2, z1 - z0)}
    for f in s.get('faces', ''):
        cx, cz, ry, w = F[f]
        with G.at(cx, 0, cz, ry=ry):
            loc = lambda a: (a - cx) if f == 's' else (cx - a) if f == 'n' else (cz - a) if f == 'e' else (a - cz)
            lo, hi = -w / 2, w / 2
            if f == 's' and z1 == -37: lo = max(lo, loc(17))
            G.ext('concrete_d', lo, 0, 0, hi, 0.6, 0.06, skip='nb')
            facade_windows(G, lo + 1, hi - 1, 5.5, y1 - 1, 4.5, 4, 2.6, 2.0, dark=0.9)
            for x in np.arange(lo + 0.3, hi, 9): G.box(m, x, 0, 0.12, 0.6, y1, 0.24, skip='nb')
            if 'bay' in s and f == 's':
                b = loc(s['bay'])
                G.panel('void', b, 2.2, 0.07, 6, 4.4); G.quad('shutter', (b - 3, 3.2, .1), (b + 3, 3.2, .1), (b + 3, 4.4, .1), (b - 3, 4.4, .1))
                for q in (-1, 1): G.box('concrete', b + q * 3.2, 0, 0.2, 0.4, 4.8, 0.4)
                G.box('concrete', b, 4.4, 0.2, 6.8, 0.5, 0.4); sign(G, 'freight', b + 9, 4.6, 0.3, 6, 1.0)
                for q in (14, 20, -14): G.quad('shutter', (b + q - 1.6, 0, .08), (b + q + 1.6, 0, .08), (b + q + 1.6, 3.4, .08), (b + q - 1.6, 3.4, .08))
            elif 'shop' in s and f == 's':
                b = loc(s['shop'])
                G.box('satin', b, 0, 0.1, 7, 3.6, 0.2, '#2e4a3e'); G.panel('glassd', b, 1.25, 0.21, 1.3, 2.5)
                for q in (-1, 1):
                    G.panel(decal('win3'), b + q * 2.1, 1.7, 0.21, 2.2, 2.0)
                    for i in range(9): G.box('iron', b + q * 2.1 - 1 + i * .25, 0.7, 0.25, 0.03, 2, 0.03)
                sign(G, 'tvrepair', b, 3.2, 0.3, 5.5, 0.8); G.box('red', b, 2.6, 0.25, 1.4, 0.08, 0.08)
            else:
                for x in np.arange(lo + 5, hi - 3, 13):
                    if G.r() < 0.5: G.quad('shutter', (x - 1.5, 0, .08), (x + 1.5, 0, .08), (x + 1.5, 3.2, .08), (x - 1.5, 3.2, .08)); G.box('iron', x, 3.2, 0.15, 3.3, 0.35, 0.3)
                    else: G.box('dull', x, 0, 0.05, 1.1, 2.2, 0.1, '#4a5a5a'); G.box('lamp', x, 2.6, 0.15, 0.25, 0.1, 0.2)
                    tag(G, G.pick(['tag1', 'tag2', 'tag3']), x + 4, 1.7, 3, 1.6, 0.02)
                if w > 20: fire_escape(G, (lo + hi) / 2 + 3, 5.2, 2, 4)
            G.cyl('rust', lo + 2, 0, 0.15, 0.08, y1, n=6, cap=False)


# ================================================================ tvshop
@setdef('tvshop', dist=1.5, gain=0.07, amb=(0.42, 0.47, 0.45), grime=0.15)
def tvshop(G, L, D):
    common(G, L)
    S = R_(L, 'shop')
    for z in (-4, 0, 4):
        G.rod('iron', (0, 3.8, z), (0, 3.2, z), 0.01); G.lathe('dull', 0, 3.0, z, [(.3, 0), (.06, .22)], '#2e4a3e', cap=False); G.lathe('porcelain', 0, 3.0, z, [(.06, .2), (.29, 0)], cap=False)
        G.ball('dimlamp' if z < 4 else 'lamp', 0, 3.05, z, 0.06, n=8)
    with onwall(G, S, 'e', 0.55, 2.9): sign(G, 'onsale', 0, 0, 0.08, 1.0, 0.4)
    with onwall(G, S, 'n', 1.15, 1.4): P['poster'](G, .45, .7, .02, {'art': 4})
    with onwall(G, S, 'w', -0.0, 3.25): sign(G, 'repairs', 0, 0, 0.08, 1.3, 0.4)
    for (x, z, r) in ((-2.3, -6.2, .3), (2.4, 6.3, 0), (-2.5, 6.6, 1)):
        with G.at(x, 0, z, ry=r): P['tvstack'](G, .8, 1.3, .6, {})
    with G.at(1.2, 0, 3.2): P['stool'](G, .38, .6, .38, {})
    for i in range(6):
        sx = 1 if i % 2 else -1; z = -5 + i * 1.8; G.tube('rubber', [(sx * 2.9, .015, z), (sx * 2.5, .015, z + .3), (sx * 2.3, .015, z + .9), (sx * 2.6, .015, z + 1.3)], 0.012, n=4)
    G.tube('rubber', [(-3.5, 3.3, -6.9), (-3.5, 3.1, 0), (-3.5, 3.3, 6.9)], 0.02, n=4)
