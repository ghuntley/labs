"""What fills the slopes of the drum: a service gallery outside the walkway, footings for the furniture and flush detail on the deck."""
import math, random
import numpy as np
from model import *
from parts import *
from arch import *
import furnish  # noqa: F401

def fl(x): a = abs(x); return 0.0 if a < 1.6 else (a - 1.6) ** 2 * 0.075
def tilt(x): return -math.atan(0.15 * max(0, abs(x) - 1.6)) * (1 if x > 0 else -1)

EDGE, TOP = 5.45, 1.35          # inner face and height of the gallery's footing
GW = 1.8                        # width of one gallery unit
RUST, OCHRE, SAGE, NAVY = worn('#a35a38'), worn('#ad8a48'), worn('#62785f'), worn('#4a6080')
TREAD = Mat('tread', '#80827f', 0.45, 1.0, 0.2)
GRATE = Mat('grate', '#5c5e5e', 0.55, 0.6, 0.2)
HAZ = Mat('hazard', '#c79a2c', 0.5)


# Each unit stands with its front at z=0 facing +z and reaches back to z=-1.
def _back(g, h=2.3, m=WORKS):
    g.box(GRAPH, -GW / 2, 0, -1.3, GW / 2, h, -0.95, bev=0); g.panel(m, 0, h / 2, -0.94, GW - 0.05, h - 0.05, uv=None)


def _scrubber(g, acc, ch):
    """Air scrubbers: twin columns with a lit sight glass."""
    _back(g)
    for i, x in enumerate((-0.45, 0.4)):
        r = 0.36 if i == 0 else 0.3; h = 2.1 if i == 0 else 1.7
        g.lathe(BONE if i == 0 else acc, x, 0, -0.5, [(r * 0.8, 0), (r, 0.1), (r, h - 0.25), (r * 0.8, h - 0.08), (0.1, h), (0.1, h + 0.5)], 20)
        for y in (0.35, h - 0.45): g.cyl(GRAPH, x, y, -0.5, r + 0.02, 0.1, n=20, caps='')
        g.cyl(acc if i == 0 else BONE2, x, h * 0.62, -0.5, r + 0.005, 0.22, n=20, caps='')
    g.box(GRAPH, -0.53, 0.6, -0.2, -0.37, 1.25, -0.11); g.box(lamp(ch, 2.2, anim=2), -0.49, 0.65, -0.115, -0.41, 1.2, -0.105, bev=0)
    run(g, COPPER, [(-0.45, 1.75, -0.2), (-0.45, 1.75, -0.08), (0.4, 1.75, -0.08), (0.4, 1.5, -0.3)], 0.035)
    run(g, ALU, [(0.4, 0.5, -0.25), (0.4, 0.5, -0.1), (0.9, 0.5, -0.1)], 0.05)
    valve(g, (0.65, 0.5, -0.06)); g.cc(GRAPH, 0.4, 1.0, -0.2, 0.3, 0.24, 0.08); g.panel(scr('s_c', 1.3), 0.4, 1.0, -0.157, 0.25, 0.18)
    decal(g, 'p_o2', -0.45, 1.45, -0.13, 0.2)


def _bayp(g, tex, acc, ch, body=SLATE, depth=0.55, extra='', k=1.1, glow_=0.0, uv=(0, 0, 1, 1)):
    """A photographed equipment wall set into a real housing, with a few modelled parts standing proud of it."""
    z = -depth; sk = photo(tex, r=0.6, k=k)
    g.box(GRAPH, -GW / 2, 0, -1.3, GW / 2, 2.35, z - 0.01, bev=0)
    g.skin(sk, 0, 1.15, z, GW - 0.12, 2.2, uv, n=3)
    for s in (-1, 1): g.box(body, s * GW / 2 - (0.07 if s > 0 else 0), 0, z - 0.05, s * GW / 2 + (0.07 if s < 0 else 0), 2.35, -0.12, bev=0.012)
    g.box(body, -GW / 2, 2.22, z - 0.05, GW / 2, 2.36, -0.1, bev=0.015); g.box(acc, -GW / 2 + 0.02, 2.25, -0.1, GW / 2 - 0.02, 2.33, -0.09, bev=0)
    g.box(lamp(ch, 2.2), -0.7, 2.205, -0.24, 0.7, 2.22, -0.18, bev=0)
    g.box(GRAPH, -GW / 2, 0, z, GW / 2, 0.06, -0.12, bev=0.01)
    if extra == 'pipes':
        run(g, COPPER, [(-0.8, 0.3, -0.25), (-0.8, 1.9, -0.25), (-0.8, 1.9, z)], 0.03); run(g, ALU, [(0.78, 0.1, -0.3), (0.78, 2.2, -0.3)], 0.045, 0.8)
        valve(g, (-0.8, 1.1, -0.22), r=0.08)
    elif extra == 'cables':
        loom(g, [(-0.8, 2.2, -0.3), (-0.3, 1.8, -0.25), (0.3, 1.75, -0.28), (0.8, 2.2, -0.3)], 5, 0.014, 0.04, seed=3, ties=0.5)
        leds(g, -0.6, 2.29, -0.085, 6, 0.05)
    elif extra == 'straps':
        for x in (-0.45, 0.45): g.box(WEB2, x - 0.02, 0.06, z + 0.06, x + 0.02, 2.2, z + 0.066, bev=0); buckle(g, x, 1.1, z + 0.07, 1.3)
        g.put('bag1', -0.3, 0.06, -0.32, sc=0.9); g.put('case2', 0.45, 0.06, -0.3, ry=0.2)
    elif extra == 'bench':
        g.box(body.k(0.9), -0.83, 0, z, 0.83, 0.8, -0.15, bev=0.015); g.box(acc, -0.83, 0.7, -0.15, 0.83, 0.76, -0.14, bev=0)
        for i in range(2): g.skin(photo('p_cab', k=0.9), -0.41 + i * 0.82, 0.36, -0.147, 0.82, 0.64, (0, 0, 1, 0.7))
        g.put('tablet', 0.3, 0.8, -0.35, ry=0.3); g.put('case1', -0.4, 0.8, -0.38, sc=0.7)
    elif extra == 'glass':
        g.panel(glass('#a0c8c8', 0.08), 0, 1.15, -0.16, GW - 0.14, 2.15); g.box(ALU, -0.015, 0.06, -0.18, 0.015, 2.22, -0.14, bev=0)
    kind = {'p_avion': 'rack', 'p_bags': 'shelf', 'p_life': 'works', 'p_works': 'works', 'p_panel': 'panel'}.get(tex)
    if kind: relief(g, 0, 1.15, z, GW - 0.14, 2.1, len(tex) + int(k * 10), kind, 0.2)
    elif tex == 'p_lab':
        for y in (0.75, 1.45): g.box(ALU, -0.83, y, z, 0.83, y + 0.03, z + 0.18, bev=0.005)
        for i in range(6): g.cyl(gloss(('#3a8a80', '#b08040', '#5070a0')[i % 3], 0.2), -0.6 + i * 0.24, 1.48 if i % 2 else 0.78, z + 0.1, 0.05, 0.18 + 0.04 * (i % 3), n=10)
    elif tex == 'p_grow':
        for j in range(4): g.box(GRAPH, -0.83, 0.3 + j * 0.5, z, 0.83, 0.36 + j * 0.5, z + 0.15, bev=0.005); g.box(glow('#ffd0f0', 1.5, ch), -0.75, 0.7 + j * 0.5 - 0.4 * (j == 3), z + 0.12, 0.75, 0.715 + j * 0.5 - 0.4 * (j == 3), z + 0.14, bev=0)
    elif tex == 'p_food':
        for y in (1.3, 1.8): g.rod(ALU, (-0.83, y, z + 0.1), (0.83, y, z + 0.1), 0.012)
    if glow_: g.area((0, 1.3, -0.05), (0.7, 0, 0), (0, 0.6, 0), glow_, ch, d=(0, 0, 1), rng=5, key=False)


def _display(g, acc, ch, a='s_orbit', b='s_nav', c='s_wave'):
    """A wall of displays over a work surface."""
    _back(g, m=WORKS)
    g.box(acc, -0.88, 0, -0.9, 0.88, 0.75, -0.3, bev=0.02)
    for i in range(2): g.skin(photo('p_lock', acc.c, 0.5, k=2.0), -0.43 + i * 0.86, 0.38, -0.297, 0.86, 0.7, (0, 0, 1, 0.75))
    g.box(GRAPH, -0.9, 0.75, -0.9, 0.9, 0.8, -0.12, bev=0.01); g.box(lamp(ch, 2), -0.8, 0.73, -0.16, 0.8, 0.75, -0.14, bev=0)
    with g.at(-0.3, 0.803, -0.4, rx=-PI / 2): g.skin(photo('p_ctrl', k=1.5), 0, 0, 0, 0.8, 0.4, (0, 0, 1, 0.5))
    g.box(GRAPH, -0.88, 0.8, -0.95, 0.88, 2.2, -0.7, bev=0.02)
    screen(g, a, -0.3, 1.55, -0.7, 1.0, 0.68, 1.5, light=2.0); screen(g, b, 0.55, 1.72, -0.7, 0.52, 0.36, 1.4); screen(g, c, 0.55, 1.3, -0.7, 0.52, 0.36, 1.4)
    g.skin(photo('p_ctrl', k=1.5), -0.3, 1.0, -0.697, 1.0, 0.3, (0, 0.3, 1, 0.62))
    g.box(acc, -0.9, 2.2, -0.95, 0.9, 2.35, -0.4, bev=0.02); g.box(lamp(ch, 2.5), -0.8, 2.19, -0.55, 0.8, 2.2, -0.48, bev=0)


U = dict(prop=True, aor=0.35)
family('g_scrub', _scrubber, SAGE, 'aux', **U); family('g_scrub2', _scrubber, NAVY, 'holo', **U); family('g_scrub3', _scrubber, TEAL, 'bio', **U)
family('g_serv', _bayp, 'p_avion', NAVY, 'holo', SLATE, 0.4, 'cables', 1.4, **U); family('g_serv2', _bayp, 'p_avion', RUST, 'aux', SLATE, 0.4, 'cables', 1.4, 0, (1, 0, 0, 1), **U)
family('g_store', _bayp, 'p_bags', OCHRE, 'aux', GREY, 0.6, 'straps', 1.2, **U); family('g_store2', _bayp, 'p_food', RUST, 'warm', BONE2.k(0.8), 0.45, 'bench', 1.3, 0, (0, 0.3, 1, 1), **U)
family('g_grow', _bayp, 'p_grow', SAGE, 'aux', BONE2, 0.45, 'glass', 1.4, 1.5, **U)
family('g_disp', _display, NAVY, 'holo', **U); family('g_disp2', _display, OCHRE, 'aux', 's_sys', 's_tac', 's_list', **U); family('g_disp3', _display, TEAL, 'bio', 's_med', 's_spec', 's_c', **U)
family('g_pump', _bayp, 'p_life', RUST, 'aux', SLATE, 0.5, 'pipes', 1.3, **U); family('g_pump2', _bayp, 'p_works', TEAL, 'bio', SLATE, 0.5, 'pipes', 1.3, **U)
family('g_cab', _bayp, 'p_panel', OCHRE, 'aux', BONE2, 0.3, '', 1.0, **U); family('g_cab2', _bayp, 'p_works', NAVY, 'holo', SLATE, 0.5, 'cables', 1.3, **U)
family('g_samp', _bayp, 'p_lab', TEAL, 'bio', WHITE.k(0.8), 0.4, 'glass', 1.0, 1.2, **U)


@mod(aor=0.4)
def buttress(g):
    """A deep frame carrying the hull ribs down to the deck. Origin at the gallery's front edge, +z inward."""
    # outline in (z, y) above the deck; extruded along x
    o = [(0.0, -0.3), (0.0, 1.0), (-0.25, 2.9), (-0.9, 3.9), (-2.2, 4.6), (-2.6, 4.2), (-1.6, 2.6), (-1.3, -0.3)]
    g.ext(worn('#5c5e5e'), [(-z, y) for z, y in o], 0.22, x=-0.11, axis='x', bev=0.02)
    g.ext(ALU, [(-z, y) for z, y in [(0.02, -0.3), (0.02, 1.0), (-0.23, 2.92), (-0.88, 3.92), (-0.95, 3.86), (-0.3, 2.88), (-0.05, 1.0), (-0.05, -0.3)]], 0.26, x=-0.13, axis='x')
    g.beam(lamp('aux', 2.5), (0, 1.3, -0.02), (0, 2.5, -0.18), 0.05, 0.03, 0, up=(0, 0, 1))
    g.box(HAZ, -0.1, 0.1, 0.02, 0.1, 0.7, 0.03, bev=0)


@mod(aor=0.3)
def stack(g):
    """Stores strapped to a pallet."""
    g.cb(GRAPH, 0, -0.3, 0, 1.3, 0.4, 0.9, bev=0.02); g.box(HAZ, -0.6, 0.02, 0.45, 0.6, 0.08, 0.455, bev=0)
    g.put('crate2', -0.1, 0.1, 0); g.put('case1', -0.25, 0.9, 0.05, ry=0.2); g.put('bag4', 0.25, 0.9, -0.05, ry=-0.3)
    for x in (-0.45, 0.3): g.strap(WEB2, [(x, 0.1, 0.4), (x, 0.92, 0.37), (x, 0.93, -0.37), (x, 0.1, -0.4)], 0.04, up=(0, 1, 0.3))


@mod(aor=0.3)
def bottles(g):
    """Gas bottles in a rack."""
    g.cb(GRAPH, 0, -0.3, 0, 0.95, 0.36, 0.4, bev=0.01)
    for i, n in enumerate(('bottle0', 'bottle1', 'bottle0', 'bottle2')): g.put(n, -0.34 + i * 0.23, 0.06, 0)
    for x in (-0.47, 0.47): g.cb(SLATE, x, 0, 0, 0.04, 1.0, 0.36)
    for y in (0.4, 0.75): g.box(YELLOW.k(0.8), -0.47, y, 0.13, 0.47, y + 0.05, 0.15, bev=0)


@mod(aor=0.3)
def cart(g):
    """A low service cart."""
    for x in (-0.35, 0.35):
        for z in (-0.22, 0.22): g.cb(ALU, x, 0.08, z, 0.03, 0.8, 0.03); g.cyl(BLACK, x - 0.02, 0.05, z, 0.05, 0.04, n=10, axis='x')
    for y in (0.2, 0.55, 0.85): g.cb(paint('#9a4a2c', w=0.6), 0, y, 0, 0.76, 0.04, 0.5, bev=0.01)
    g.put('case0', 0, 0.24, 0); g.put('bag0', -0.05, 0.59, 0, sc=0.65); g.put('case2', 0.1, 0.89, 0, ry=0.3, sc=0.7)
    g.pipe(ALU, [(0.35, 0.85, -0.2), (0.48, 1.0, -0.2), (0.48, 1.0, 0.2), (0.35, 0.85, 0.2)], 0.014)


# ------------------------------------------------------------------ builders in world space
def drape(g, mat, x0, x1, z0, z1, y=0.006, n=None, lm=0.0):
    """A patch lying on the curved deck."""
    n = n or max(1, int(abs(x1 - x0) / 0.4) + 1); x0, x1 = min(x0, x1), max(x0, x1)
    xx = np.linspace(x0, x1, n + 1); zz = [z1, z0]
    P = np.array([[(x, fl(x) + y, z) for x in xx] for z in zz])
    g.grid(mat, P, UV=np.stack([P[..., 0], -P[..., 2]], -1), lm=lm)


def floor_run(g, pts, n=4, seed=0, r=0.011):
    """Cables lying along the deck through (x, z) points."""
    path = spline([(x, 0, z) for x, z in pts], 8); R = random.Random(seed)
    t = np.gradient(path, axis=0); t = norm(t); s = np.c_[-t[:, 2], t[:, 0] * 0, t[:, 0]]
    for i in range(n):
        o = (i - (n - 1) / 2) * r * 2.3 + 0.012 * np.sin(np.arange(len(path)) * 0.7 + i * 2)
        q = path + s * o[:, None]; rr = r * R.uniform(0.7, 1.3); q[:, 1] = [fl(x) + rr * 0.8 for x in q[:, 0]]
        g.tube(CABLES[(i + seed) % 4 if i else 4], q, rr, n=5, caps=False)


def footing(g, it, w, d, acc, ch, back=True, front=0.12):
    """A plinth under a piece of furniture, with a lit kick strip, a mat in front and services running back to the gallery."""
    s = 1 if it['x'] > 0 else -1
    with g.on(it):
        g.box(GRAPH, -w / 2 - 0.08, -0.9, -d / 2 - 0.08, w / 2 + 0.08, 0.06, d / 2 + front, bev=0.02)
        g.box(acc, -w / 2 - 0.085, 0.0, d / 2 + front - 0.02, w / 2 + 0.085, 0.04, d / 2 + front + 0.005, bev=0)
        g.box(lamp(ch, 1.8), -w / 2, -0.06, d / 2 + front, w / 2, -0.04, d / 2 + front + 0.006, bev=0)
        # side cheeks
        for k in (-1, 1): g.box(SLATE, k * (w / 2 + 0.02), -0.9, -d / 2 - 0.1, k * (w / 2 + 0.12), 0.35, d / 2 + 0.02, bev=0.02)
        reach = EDGE - abs(it['x']) + 0.1
        if back and reach > d / 2:
            g.box(SLATE, -w / 2 + 0.1, -0.9, -reach, w / 2 - 0.1, 0.25, -d / 2, bev=0.02)
            for i in range(3): run(g, (ALU, COPPER, acc)[i], [(-w / 4 + i * w / 4, 0.3, -d / 2), (-w / 4 + i * w / 4, 0.3 + 0.1 * i, -reach)], 0.04)
    x0 = it['x'] - s * (d / 2 + front); x1 = x0 - s * 0.75
    drape(g, GRATE, x0, x1, it['z'] - w / 2, it['z'] + w / 2, 0.008, lm=1.0)
    drape(g, acc, x1, x1 - s * 0.06, it['z'] - w / 2, it['z'] + w / 2, 0.01, 1)


def gallery(S, sec):
    frames = [-11.2, -7.2, -3.2, 0.8, 4.8, 8.8, 12.8]
    # (units per bay from forward to aft, accent, channel)
    plan = {
        1: [(('g_samp', 'g_disp3'), TEAL, 'bio'), (('g_samp', 'g_scrub3'), TEAL, 'bio'), (('g_disp', 'g_serv'), NAVY, 'holo'), (('g_pump', 'g_cab'), OCHRE, 'aux'),
            (('g_store', 'g_cab2'), OCHRE, 'aux'), (('g_grow', 'g_scrub'), SAGE, 'aux')],
        -1: [(('g_scrub', 'g_grow'), SAGE, 'aux'), (('g_disp2', 'g_serv2'), OCHRE, 'aux'), (('g_serv', 'g_scrub2'), NAVY, 'holo'), (('g_pump', 'g_store2'), RUST, 'warm'),
             (('g_store2', 'g_scrub'), RUST, 'warm'), (('g_grow', 'g_cab'), SAGE, 'aux')],
    }
    for s, bays in plan.items():
        ry = -s * PI / 2
        X = lambda d: s * (EDGE + d)
        # continuous footing and canopy
        S.box(ARMOR, X(0.05), 0.8, -13.9, X(2.4), TOP, 13.9, bev=0)
        S.box(TREAD, X(0.0), TOP, -13.9, X(2.4), TOP + 0.04, 13.9, bev=0.005)
        S.box(SLATE, X(0.1), 3.75, -13.9, X(2.2), 3.95, 13.9, bev=0.02)
        S.box(WORKS, X(0.6), 3.95, -13.9, X(2.4), 4.6, 13.9, bev=0)
        for d, y, r, m in ((0.75, 4.72, 0.11, ALU), (1.0, 4.7, 0.07, COPPER), (0.55, 4.68, 0.05, RUST)):
            run(S, m, [(X(d), y, -13.9), (X(d), y, 13.9)], r, 4.0)
        loom(S, [(X(0.3), 4.0 + 0.05 * (i % 2), -13.5 + i * 3.0) for i in range(10)], 5, 0.02, 0.05, seed=s + 40, k=3)
        # end closures
        for z0, z1 in ((-13.9, -11.2), (12.8, 13.9)):
            S.box(GRAPH, X(0.3), TOP, z0, X(2.2), 3.75, z1, bev=0.02)
            with S.at(X(0.3), TOP, (z0 + z1) / 2, ry): S.skin(WORKS, 0, 1.2, 0.005, z1 - z0 - 0.05, 2.35, (0, 0, (z1 - z0) / 2.2, 1))
        for z in frames: S.put('buttress', X(0.0), 1.05, z, ry)
        for b, (units, acc, ch) in enumerate(bays):
            z0 = frames[b]; zc = z0 + 2.0
            for i, u in enumerate(units):
                S.put(u, X(0.12), TOP + 0.04, z0 + 1.08 + i * 1.84, ry, sc=1.0)
            # fascia of the footing and the canopy
            with S.at(X(0.05), 0, zc, ry):
                S.box(acc, -1.85, 1.2, 0, 1.85, 1.32, 0.03, bev=0.005)
                for k in (0, 2): vent(S, -1.35 + k * 0.9, 1.08, 0, 0.7, 0.18, SLATE, 3)
                S.box(acc, -1.85, 3.78, -0.08, 1.85, 3.92, -0.04, bev=0.005)
            strip(S, (X(0.02), 3.74, z0 + 0.5), (X(0.02), 3.74, z0 + 3.5), ch, 8, 0.06, 3.0, d=(s * 0.15, -1, 0), rng=8, key=False, soft=0.5)
            S.bar((X(-0.6), 2.4, z0 + 0.6), (X(-0.6), 2.4, z0 + 3.4), 2.5, ch, rng=6, rad=0.3, key=False, shadow=False)
            # guard rail along the lip
            S.rod(YELLOW.k(0.85) if b % 2 else ALU, (X(0.02), TOP + 0.95, z0 + 0.2), (X(0.02), TOP + 0.95, z0 + 3.8), 0.02)
            for z in (z0 + 0.2, zc, z0 + 3.8): S.rod(GRAPH, (X(0.02), TOP, z), (X(0.02), TOP + 0.95, z), 0.02)
        for z, n, c in (((-9.2, 't_bio', '#d8f0f0'), (-1.2, 't_commons', '#e0e8f0')) if s > 0 else ((4.8 + 0.0, 't_galley', '#f0e0c8'), (-5.2, 't_commons', '#f0e8d8'))):
            with S.at(X(0.1) - s * 0.0, 0, z, ry): S.box(GRAPH, -1.0, 3.95, -0.1, 1.0, 4.3, 0.0, bev=0.01); decal(S, n, 0, 4.12, 0.0, 1.6, c, 0.95)


def deckwork(S):
    """Flush detail that breaks up the deck without blocking it."""
    # coloured zones
    zones = [(1.8, 5.5, -13.6, -6.2, '#c8f0ec', '#4a8080'), (1.8, 5.5, -6.1, -0.8, '#d8e2f4', '#56688a'), (-5.5, -1.8, -8.6, -0.8, '#d8e2f4', '#56688a'),
             (-5.5, -1.8, 2.4, 8.4, '#ffd8b8', '#a0603a'), (1.8, 5.5, 1.0, 7.4, '#fff0d0', '#a08848'), (1.8, 5.5, 7.6, 13.6, '#dcecd4', '#62805e'),
             (-5.5, -1.8, 8.6, 13.6, '#dcecd4', '#62805e'), (-5.5, -1.8, -13.6, -8.8, '#dcecd4', '#62805e')]
    for x0, x1, z0, z1, c, e in zones:
        drape(S, photo('p_deck', c, 0.5, 0.15, 1.2), x0, x1, z0, z1, 0.004, lm=1.0)
        em = worn(e, 0.6, 0.9); s = 1 if x0 > 0 else -1; xi = x0 if s > 0 else x1
        drape(S, em, xi, xi + s * 0.08, z0, z1, 0.009, 1)
        for z in (z0, z1 - 0.08): drape(S, em, x0, x1, z, z + 0.08, 0.009)
    # a darker runner down the middle with cross seams
    for z0, z1 in ((-1.0, 13.4), (-13.4, -7.0)): drape(S, photo('p_deck', '#e8e0d8', 0.4, 0.25, 0.75), -0.8, 0.8, z0, z1, 0.004, 1, lm=1.0)
    # service trenches under grating
    for s in (-1, 1):
        for z0, z1 in ((-1.0, 12.0), (-12.5, -7.0)):
            drape(S, GRATE, s * 1.05, s * 1.4, z0, z1, 0.008, 1)
            for x in (1.03, 1.4): drape(S, ALU, s * x, s * (x + 0.02), z0, z1, 0.011, 1)
    # access hatches and tie-down points
    R = random.Random(12)
    for x, z in ((2.8, 0.0), (-3.0, 0.6), (3.3, -1.6), (-2.9, -7.4), (3.0, 4.2), (-2.6, 2.0), (0.0, 3.6), (3.6, -4.6), (-3.3, -1.8), (2.4, 11.8)):
        with S.at(x, fl(x) + 0.012, z, rz=tilt(x)):
            S.box(GRAPH, -0.42, -0.01, -0.42, 0.42, 0.006, 0.42, bev=0); S.tskin(photo('p_deck', r=0.5, m=0.3, k=0.7) if R.random() < 0.6 else photo('p_lock', k=0.5), 0, 0.01, 0, 0.78, 0.78, (0, 0, 0.5, 0.5))
            S.box(YELLOW.k(0.8), -0.1, 0.01, 0.28, 0.1, 0.018, 0.32, bev=0)
    for z in np.arange(-12.2, 13, 2.0):
        for x in (-3.4, 3.4): S.cyl(STEEL, x, fl(x) - 0.03, z, 0.04, 0.04, n=8, caps='t')
    # a ring of guide light around the table
    for i in range(20):
        a = i / 20 * TAU; x, z = math.sin(a) * 2.75, -4 + math.cos(a) * 2.75
        with S.at(x, fl(x) + 0.012, z, rz=tilt(x)):
            with S.at(ry=a): S.box(lamp('guide', 1.6) if i % 2 else ALU, -0.25, -0.01, -0.03, 0.25, 0.008, 0.03, bev=0)
    # cables between stations
    floor_run(S, [(-1.0, -4.3), (-2.2, -4.6), (-3.0, -4.2), (-4.1, -4.3)], 4, 1)
    floor_run(S, [(0.9, -4.8), (2.0, -6.0), (3.0, -6.3), (4.0, -6.8)], 3, 2)
    floor_run(S, [(-2.1, 6.6), (-3.0, 6.2), (-3.3, 5.4), (-3.9, 5.2)], 2, 4)
    floor_run(S, [(1.4, 1.2), (2.6, 1.6), (3.4, 1.3), (4.4, 1.9)], 3, 5)
    floor_run(S, [(-1.4, -8.0), (-2.2, -9.0), (-2.8, -9.8)], 2, 6)
    floor_run(S, [(1.4, 7.4), (2.2, 7.8), (3.0, 8.4)], 2, 7)
    floor_run(S, [(-1.4, 9.0), (-2.0, 9.3), (-2.7, 9.9)], 2, 8)
