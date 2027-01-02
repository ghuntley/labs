"""Shared assembly helpers and the registry that the modules in `areas/` fill."""
import math, random
from contextlib import contextmanager
import numpy as np
from mats import decal
import arch, detail
from arch import Side, sides, wall, run, casing, doorleaf, dome, fluoro, balustrade, CROWN
from props import P, pi, books, jar, mug, glassware
import props2  # noqa: F401  (registers builders)
from props2 import car, toilet

SETS = {}
def setdef(name, **bake):
    def deco(f): SETS[name] = (f, bake); return f
    return deco


DRESS, KIT = {}, {}
def dress(name):
    """Finishing pass of a set, run after assembly with a detail.Ctx."""
    def deco(f): DRESS[name] = f; return f
    return deco
def kitdef(name):
    """Movable props of one area, exported to kit-<area>.glb."""
    def deco(f): KIT[name] = f; return f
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
        G.box('concrete_d', x, h - 0.8, z, w + 1.2, 1.0, w + 1.2)
        if i % 3 == 0: G.box('iron', x + w * .15, h, z, 0.6, 14, 0.6, skip='b')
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


def P_mirror(G): G.box('chrome', 0, 0, 0.02, 0.6, 0.8, 0.03); G.panel('mirror', 0, 0.4, 0.04, 0.54, 0.74)


def handset(G):
    G.tube('blackp', [(-.1, .03, 0), (-.06, .06, 0), (0, .065, 0), (.06, .06, 0), (.1, .03, 0)], 0.017, n=8)
    for s in (-1, 1): G.lathe('blackp', s * .1, 0, 0, [(.03, 0), (.032, .015), (.02, .04)], n=12)


def phone(G, rotary):
    G.side2d('blackp', [(-.11, 0), (.11, 0), (.11, .04), (.0, .1), (-.11, .1)], -0.1, 0.1)
    G.box('blackp', 0, 0, 0, 0.22, 0.025, 0.23, bev=0.01)
    with G.at(0, 0.07, 0.055, rx=0.5):
        if rotary:
            G.cyl('chrome', 0, -0.005, 0, 0.055, 0.012, n=20); G.cyl('porcelain', 0, 0.007, 0, 0.02, 0.003)
            for i in range(10): a = i * 0.52; G.cyl('blackp', math.cos(a) * .04, 0.007, math.sin(a) * .04, 0.008, 0.002, n=8)
        else:
            for i in range(3):
                for j in range(4): G.box('porcelain', (i - 1) * .025, -0.004, (j - 1.5) * .022, 0.018, 0.01, 0.016, '#b8b8b0')
    for s in (-1, 1): G.box('blackp', s * .06, 0.09, -0.05, 0.02, 0.04, 0.05)
    G.tube('blackp', [(-0.1 - 0.03 * k / 10 + 0.012 * math.cos(k), 0.03 + 0.012 * math.sin(k) - k * 0.0005, -0.05 + k * 0.004) for k in range(40)], 0.004, n=4)


AREAS = {'city': ('alley', 'drive', 'tenement', 'streets'), 'home': ('oracle',), 'hotel': ('stairs', 'eighth'), 'cavity': ('walls',), 'shop': ('tvshop',)}
def area_of(name): return name[4:] if name.startswith('kit-') else next(a for a, l in AREAS.items() if name in l)
def load(area):
    import importlib, os, sys
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'areas'))
    return importlib.import_module(area)
