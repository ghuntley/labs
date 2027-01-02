"""Nebuchadnezzar exterior. 14 x 12 x 40 m, nose +Z, origin at hull centre.
blender -b --python tests/the-matrix/finale/art/neb.py"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('neb', 2069)
U = 0.16
k.tex('hull', 'hull', U, box=True)
k.tex('hull2', 'hull', U, tint='#b9b2aa', box=True)
k.tex('dark', 'hull', U, tint='#77787c', box=True)
k.tex('warm', 'hull', U, tint='#c9a58c', box=True)
k.tex('pale', 'hull', 0.3, tint='#e8eef5', box=True)
k.col('pipe', '#5a5c60', 'metal'); k.col('black', '#1b1c1f', 'dull'); k.col('copper', '#7a4a30', 'metal'); k.col('steel', '#8a8e94', 'metal')
k.glow('pad', '#1ea8ff', 3.5); k.glow('padcore', '#7fd8ff', 3)
k.glow('cockpit', '#ff9a40', 1.1); k.glow('lamp', '#ff7a20', 4); k.glow('red', '#ff2010', 8); k.glow('white', '#d8ecff', 8)
k.glow('coil', '#7fb8ff', 4)
k.glass('canopy', '#6a7a80', 0.35)
k.surf_m = 2.5; k.bev = 0.04; k.bev_min = 0.12

# ---------------------------------------------------------------- hull profile
# z, half width, bottom, top
PROF = [(-20, 1.0, -0.8, 1.0), (-18, 2.0, -1.8, 1.8), (-14, 2.6, -2.4, 2.2), (-11, 3.4, -3.4, 2.8), (-6, 3.9, -4.0, 3.0),
        (0, 3.9, -4.0, 3.0), (4, 3.5, -3.4, 2.8), (6.5, 2.3, -2.0, 2.2), (9, 2.2, -1.9, 2.2), (11, 2.7, -2.6, 2.4), (14, 2.7, -2.5, 2.0), (17, 2.0, -1.9, 1.0), (19, 1.2, -1.4, 0.2), (20, 0.5, -1.0, -0.4)]
PZ = np.array(PROF)
SQ = 2.7


def sec(z): return [np.interp(z, PZ[:, 0], PZ[:, i]) for i in (1, 2, 3)]


def surf(z, a, off=0.0):
    """Point and normal on the hull at angle a (0 = +X, pi/2 = up)."""
    w, y0, y1 = sec(z); e = 2 / SQ; ca, sa = math.cos(a), math.sin(a)
    x = w * math.copysign(abs(ca) ** e, ca); y = (y0 + y1) / 2 + (y1 - y0) / 2 * math.copysign(abs(sa) ** e, sa)
    n = norm(np.array([math.copysign(abs(ca) ** (2 - e), ca) / w, math.copysign(abs(sa) ** (2 - e), sa) / ((y1 - y0) / 2), 0]))
    return np.array([x, y, z]) + n * off, n


def shell(mat, z0, z1, a0, a1, off, nz=6, na=6, thick=None):
    """Armour plate following the hull, with a chamfered rim."""
    c = 0.08 if thick else 0; da = c / 3.5
    zs = np.linspace(z0, z1, nz); As = np.linspace(a0, a1, na)
    zi = np.linspace(z0 + c, z1 - c, nz); Ai = np.linspace(a0 + da, a1 - da, na)
    P = np.array([[surf(z, a, off)[0] for a in Ai] for z in zi])
    # unrolled around the hull, so the plating runs on without a break
    arc_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[nz // 2], axis=0), axis=1))] + a0 * 3.5
    k.surf(mat, P, uv=np.stack(np.meshgrid(arc_, zi), -1), world_uv=False)
    if thick:
        rim = np.array([[surf(z, a, off - c)[0] for a in As] for z in zs])
        inner = np.array([[surf(z, a, off - thick)[0] for a in As] for z in zs])
        for o, r, i, fl in ((P[0], rim[0], inner[0], True), (P[-1], rim[-1], inner[-1], False), (P[:, 0], rim[:, 0], inner[:, 0], False), (P[:, -1], rim[:, -1], inner[:, -1], True)):
            k.surf(mat, np.array([i, r, o]), flip=fl, hard=30)


def wrapped(mat, secs, n, p, hard=None, caps=True):
    """Hull section whose plating is unrolled around it."""
    g = g_hull(secs, n, p, caps=False, hard=hard)
    k.add(mat, Geo(g.v, g.n, np.c_[g.uv[:, 1], -g.uv[:, 0]], g.f), world_uv=False)
    if caps:
        full = g_hull(secs, n, p, caps=True, hard=hard); m = len(g.f)
        k.add(mat, Geo(full.v, full.n, full.uv, full.f[m:]))


with k.part('body'):
    zs = np.linspace(-20, 20, 41)
    wrapped('dark', [(z, *sec(z)) for z in zs], n=28, p=SQ)
    # segmented armour bands
    bands = [(-18, -15.2), (-15, -11.6), (-11.3, -7.4), (-7.1, -3.2), (-2.9, 1.2), (1.5, 5.0), (10.2, 12.8)]
    for i, (z0, z1) in enumerate(bands):
        for j, (a0, a1) in enumerate([(-1.45, -0.75), (-0.7, -0.08), (-0.03, 0.62), (0.67, 1.3)]):
            for s in (1, -1):
                b0, b1 = (a0, a1) if s > 0 else (math.pi - a1, math.pi - a0)
                shell(k.rnd.choice(['hull', 'hull', 'hull2', 'warm', 'pale']), z0, z1, b0, b1, 0.12 + 0.05 * ((i + j) % 2), nz=4, na=5, thick=0.2)
    # ribs between bands
    for z0, z1 in bands:
        k.hull('black', [(z1, sec(z1)[0] + 0.06, sec(z1)[1] - 0.06, sec(z1)[2] + 0.06), (z1 + 0.3, sec(z1)[0] + 0.06, sec(z1)[1] - 0.06, sec(z1)[2] + 0.06)], n=20, p=SQ, caps=False)

    # exposed truss around the neck
    for i in range(8):
        a0, a1 = i * TAU / 8, (i + 1) * TAU / 8
        P = lambda z, a, r=3.0: (math.cos(a) * r, math.sin(a) * r * 0.85 + 0.1, z)
        k.beam('steel', P(5, a0), P(10.5, a0), 0.18); k.beam('black', P(5, a0), P(7.7, a1), 0.14); k.beam('black', P(7.7, a1), P(10.5, a0), 0.14); k.beam('steel', P(7.7, a0), P(7.7, a1), 0.16)
    for i in range(10):
        a = k.r(0, TAU); r = 2.6
        k.tube(k.rnd.choice(['pipe', 'copper', 'black']), sag((math.cos(a) * r, math.sin(a) * r * 0.8, 5), (math.cos(a + 0.5) * r, math.sin(a + 0.5) * r * 0.8, 10.5), 0.5, 8), 0.09, n=5)
    # ---------------------------------------------------------------- nose and cockpit
    # lower jaw / chin
    wrapped('hull2', [(11, 2.6, -3.4, -0.6), (14, 2.5, -3.0, -0.4), (17, 1.9, -2.3, -0.3), (19.2, 1.1, -1.6, -0.4), (20.2, 0.5, -1.2, -0.6)], n=16, p=4, hard=40)
    wrapped('dark', [(12, 1.2, -4.0, -2.5), (15.5, 1.0, -3.4, -2.0), (18, 0.5, -2.3, -1.4)], n=10, p=3)
    # cockpit pod
    wrapped('hull', [(9.8, 1.8, 1.2, 2.8), (11.5, 2.4, 0.8, 3.6), (13.2, 2.2, 0.6, 3.5), (14.6, 1.9, 0.6, 2.9)], n=16, p=3.5, hard=35)
    # windscreen: faceted band
    scr = [(-1.95, 13.6), (-1.5, 14.75), (-0.6, 15.25), (0.6, 15.25), (1.5, 14.75), (1.95, 13.6)]
    for (x0, z0), (x1, z1) in zip(scr, scr[1:]):
        lo0, lo1 = np.array([x0, 1.35, z0 + 0.35]), np.array([x1, 1.35, z1 + 0.35])
        lo0[1] = lo1[1] = 1.6; hi0, hi1 = np.array([x0 * 0.9, 2.6, z0 - 0.6]), np.array([x1 * 0.9, 2.6, z1 - 0.6])
        k.surf('cockpit', np.array([[lo0, lo1], [hi0, hi1]]))
        k.beam('black', lo0, hi0, 0.16); k.beam('black', lo1, hi1, 0.16)
        k.beam('hull2', lo0, lo1, 0.3, 0.3); k.beam('hull2', hi0, hi1, 0.3, 0.25)
        k.beam('black', (lo0 + hi0) / 2, (lo1 + hi1) / 2, 0.07)
    wrapped('hull', [(12.5, 2.0, 2.55, 3.4), (14.2, 1.85, 2.55, 3.15), (15.0, 0.8, 2.58, 2.85)], n=12, p=4, hard=35)
    wrapped('hull2', [(13, 2.4, 0.2, 1.7), (15.6, 1.9, 0.1, 1.65), (17.5, 1.3, 0.0, 1.0), (19.5, 0.6, -0.4, 0.1)], n=14, p=3.5, hard=35)
    # cheek pods
    for s in k.both():
        with k.at(2.9, -0.9, 0):
            wrapped('warm', [(9, 0.9, -1.2, 1.2), (11, 1.1, -1.3, 1.3), (14.5, 1.0, -1.1, 1.0), (16.2, 0.6, -0.7, 0.5), (16.6, 0.4, -0.5, 0.3)], n=12, p=3.5, hard=40)
            k.cyl('black', (0, -0.1, 16.4), (0, -0.1, 16.75), 0.42, n=12)
            k.cyl('white', (0, -0.1, 16.7), (0, -0.1, 16.8), 0.28, n=10)
            k.cyl('lamp', (0.55, 0.6, 15.6), (0.6, 0.62, 15.8), 0.12, n=8)
            k.cyl('lamp', (0.2, 0.75, 15.4), (0.22, 0.78, 15.6), 0.1, n=8)
        # sensor prongs
        k.cyl('steel', (0.9, -1.2, 18.5), (0.9, -1.3, 21.5), 0.12, 0.03, n=6)
        k.cyl('black', (0.9, -1.2, 18.8), (0.9, -1.22, 19.6), 0.22, n=8)
        k.cyl('lamp', (1.3, -1.9, 17.2), (1.35, -1.95, 17.4), 0.13, n=8)
        k.cyl('lamp', (0.5, -2.5, 15.8), (0.5, -2.6, 16.0), 0.11, n=8)
    k.mark('nose', (0, -0.5, 20)); k.mark('cockpit', (0, 2.1, 14.5)); k.mark('belly', (0, -3.8, 0))

    # ---------------------------------------------------------------- dorsal spine and EMP coils
    wrapped('hull', [(-16, 0.8, 1.5, 2.6), (-12, 1.3, 2.2, 3.6), (-4, 1.5, 2.6, 4.1), (4, 1.5, 2.4, 4.1), (6.5, 1.0, 2.0, 3.2), (10.5, 1.0, 2.0, 3.0)], n=12, p=4, hard=35)
    for z in np.arange(-12, 5, 1.6):
        k.box('dark', (0, sec(z)[2] + 0.95, z), (2.2, 0.35, 0.9), 0.08)
    # EMP mast
    k.lathe('hull2', [(0, 3.6), (1.7, 3.6), (1.6, 4.3), (1.1, 4.7), (0.7, 4.8), (0.6, 5.9), (0.3, 6.0), (0, 6.0)], (0, 0, -1), n=16)
    for i in range(5):
        y = 4.85 + i * 0.24; r = 1.25 - i * 0.14
        k.lathe('copper', [(0.5, y), (r, y), (r + 0.05, y + 0.07), (r, y + 0.14), (0.5, y + 0.14)], (0, 0, -1), n=20)
        k.lathe('coil', [(r + 0.02, y + 0.15), (r + 0.02, y + 0.21)], (0, 0, -1), n=20)
    k.mark('emp', (0, 5.4, -1))
    # side coil runs along the spine
    for s in k.both():
        k.tube('coil', [(1.55, sec(z)[2] + 0.45, z) for z in np.linspace(-13, 4.5, 12)], 0.07, n=5)
        for z in np.arange(-12.5, 4.5, 0.9):
            k.box('copper', (1.55, sec(z)[2] + 0.45, z), (0.3, 0.3, 0.18))
    # antennas
    for (x, z, h, lean) in [(0.6, -9, 2.6, -1.5), (-0.7, -6, 2.0, -0.8), (0.8, 3.5, 1.8, -0.6), (-0.5, 2.5, 1.5, -0.4), (0, -14, 2.4, -2.0), (1.2, 11.5, 1.6, 0.3)]:
        y = sec(z)[2] + 0.8
        k.cyl('black', (x, y - 0.3, z), (x, y + 0.3, z), 0.2, 0.12, n=8)
        k.cyl('steel', (x, y, z), (x * 1.3, min(6.0, y + h), z + lean), 0.06, 0.02, n=5)
        k.ball('red', (x * 1.3, min(6.0, y + h), z + lean), 0.07, n=6)
    # dorsal fins
    for s in k.both():
        with k.at(1.0, 2.6, -12, roll=-0.5):
            k.ext('hull2', [(-3, 0), (2.5, 0), (0.5, 1.6), (-3.6, 2.6)], 0.25, plane='zy', b=0.05)

    # ---------------------------------------------------------------- tail
    k.lathe('dark', [(0, 0), (1.3, 0), (1.4, 0.6), (1.1, 2.0), (1.25, 2.6), (1.0, 2.6), (0.8, 1.8), (0, 1.8)], (0, 0.1, -18.2), n=16, axis=(0, 0, -1))
    k.cyl('pad', (0, 0.1, -20.05), (0, 0.1, -20.1), 0.8, n=14)
    for s in k.both():
        with k.at(1.5, -0.6, -17, roll=0.6):
            k.ext('dark', [(-3.5, 0), (3, 0), (1, -1.0), (-4, -2.2)], 0.22, plane='zy', b=0.04)

    for s in k.both():
        for (x, y, z, r) in ((2.6, 1.0, -15.5, 1.0), (2.4, -1.4, -14.5, 0.8)):
            k.lathe('hull2', [(0, -3), (r * 0.6, -2.8), (r, -2), (r, 2), (r * 0.8, 3), (r * 0.95, 3.6), (r * 0.7, 3.6), (r * 0.6, 3), (0, 3)], (x, y, z), n=14, axis=(0, 0, -1))
            k.cyl('pad', (x, y, z - 3.05), (x, y, z - 3.1), r * 0.6, n=12)
            for o in (-1.2, 0, 1.2): k.cyl('black', (x, y, z + o), (x, y, z + o + 0.2), r * 1.07, n=14)
    # ---------------------------------------------------------------- flank machinery
    for s in k.both():
        # long conduits
        for a, r, m in [(0.25, 0.16, 'pipe'), (0.33, 0.1, 'copper'), (-0.45, 0.18, 'pipe'), (-1.1, 0.14, 'black'), (1.0, 0.12, 'pipe')]:
            pts = [surf(z, a + 0.03 * math.sin(z * 0.7), 0.3)[0] for z in np.linspace(-15, 11, 18)]
            k.tube(m, pts, r, n=6)
        # tanks
        for z in (-9.5, -4.5, 1):
            p, n = surf(z, -0.85, 0.55)
            k.lathe('hull2', [(0, -2.2), (0.5, -2.0), (0.75, -1.5), (0.75, 1.5), (0.5, 2.0), (0, 2.2)], p, n=12, axis=(0, 0, 1))
            for o in (-1, 1): k.cyl('black', p + (0, 0, o - 0.1), p + (0, 0, o + 0.1), 0.82, n=12)
        # greebles
        for _ in range(150):
            z = k.r(-17, 5); a = k.r(-1.5, 1.4)
            p, n = surf(z, a, 0.15)
            sx, sy, sz = k.r(0.3, 1.3), k.r(0.15, 0.6), k.r(0.4, 2.4)
            m = T(*p) @ align(n)
            kind = k.r()
            if kind < 0.7: k.add(k.rnd.choice(['hull', 'hull2', 'dark', 'warm', 'pale']), bevelled(sx, sy * 2, sz, 0.05 if sx > 0.8 else 0.03, 'y', sx > 0.8), m)
            elif kind < 0.9: k.add('pipe', g_lathe([(0, -sz / 2), (sy * 0.45, -sz / 2), (sy * 0.6, -sz / 2 + .08), (sy * 0.6, sz / 2 - .08), (sy * 0.45, sz / 2), (0, sz / 2)], 8), T(*(p + n * 0.2)) @ align((0, 0, 1)))
            else: k.add('lamp' if k.r() < 0.7 else 'red', g_box(0.18, 0.3, 0.18), m)
        # landing struts
        for z in (-9, 2):
            p, n = surf(z, -1.2, 0)
            q = np.array([2.6, -5.6, z + 0.6])
            k.beam('dark', p, q, 0.4, 0.5); k.beam('steel', p + (0, 0.3, -1.5), q, 0.2)
            k.box('hull2', q + (0, -0.2, 0), (1.1, 0.4, 2.2), 0.1)
    k.mark('top', (0, 4.2, 2.5))

# ---------------------------------------------------------------- hover pads
with k.proto('pad'):
    # pad faces +Y, origin at mount
    k.lathe('dark', [(0, -0.9), (0.6, -0.9), (0.9, -0.5), (1.7, -0.2), (2.05, 0.1), (2.1, 0.3), (1.95, 0.42), (1.75, 0.36), (1.6, 0.2), (0, 0.2)], n=28)
    k.lathe('pad', [(1.78, 0.3), (1.7, 0.44), (1.45, 0.47), (1.3, 0.38), (1.28, 0.2)], n=28)
    k.lathe('hull2', [(1.3, 0.2), (1.2, 0.36), (0.8, 0.42), (0.5, 0.6), (0, 0.66)], n=20)
    k.lathe('padcore', [(1.0, 0.39), (0.98, 0.44), (0.9, 0.45)], n=20)
    k.lathe('pad', [(2.12, 0.14), (2.12, 0.26)], n=28)
    for i in range(6):
        with k.at(yaw=i * TAU / 6): k.box('hull', (1.2, -0.5, 0), (1.2, 0.35, 0.14), roll=0.45); k.box('black', (0.75, 0.5, 0), (0.7, 0.12, 0.14), roll=-0.25)
    # clamps over the emitter ring and a bolted collar
    for i in range(12):
        with k.at(yaw=(i + .5) * TAU / 12): k.box('black', (1.55, 0.47, 0), (0.62, 0.07, 0.1), -1, skip='y')
    for i in range(6):
        with k.at(yaw=(i + .5) * TAU / 6): k.box('hull2', (2.1, 0.2, 0), (0.16, 0.3, 0.5), -1, skip='x')
    k.lathe('black', [(0.62, -0.95), (0.75, -0.85), (0.75, -0.7), (0.6, -0.7)], n=12)
    k.lathe('steel', [(0.3, 0.6), (0.22, 0.78), (0, 0.82)], n=10)

# ---------------------------------------------------------------- finer fittings, left out on the lowest tiers
def vent(w, l, n=5):
    k.box('black', (0, 0.02, 0), (w, 0.12, l), -1, skip='y')
    for i in range(n): k.box('hull2', (0, 0.1, -l / 2 + (i + .5) * l / n), (w * .9, 0.04, l / n * .7), -1, pitch=0.5, skip='y')


def hatch(w, l):
    k.box('dark', (0, 0.03, 0), (w, 0.1, l), -1, skip='y'); k.add('pale', bevelled(w * .8, 0.08, l * .8, .03, 'y'), T(0, 0.11, 0))
    k.box('steel', (0, 0.17, l * .25), (w * .3, 0.05, 0.06), -1, skip='y')


def on_hull(z, a, off=0.17):
    p, n = surf(z, a, off); return k.at(m=T(*p) @ align(n))


with k.part('fittings', detail=2), k.own(2070):
    for s in k.both():
        # clamps along the conduits
        for a, r in [(0.25, 0.16), (-0.45, 0.18), (1.0, 0.12), (-1.1, 0.14)]:
            for z in np.arange(-14, 10.5, 2.6):
                p, n = surf(z, a + 0.03 * math.sin(z * 0.7), 0.3)
                k.add('black', g_box(r * 2.6, r * 2.8, 0.14, skip='y'), T(*(p - n * .05)) @ align(n))
        # vents, hatches and junction boxes
        for i in range(16):
            z = k.r(-16, 4.5); a = k.r(-1.3, 1.25)
            with on_hull(z, a):
                t = k.r()
                if t < .4: vent(k.r(.6, 1.1), k.r(.8, 1.6))
                elif t < .7: hatch(k.r(.7, 1.2), k.r(.9, 1.6))
                else:
                    k.box('hull2', (0, .15, 0), (.5, .4, .7)); k.cyl('copper', (0, .3, .3), (0, .3, 1.2), .05, n=5, caps=False); k.cyl('steel', (.15, .2, -.3), (.15, .2, -1.0), .04, n=5, caps=False)
        # seams across the larger plates
        for z0, z1 in bands[1:6]:
            for a0, a1 in ((-0.7, -0.08), (-0.03, 0.62), (0.67, 1.3)):
                zm = (z0 + z1) / 2 + k.r(-.6, .6)
                k.tube('black', [surf(zm, a, 0.17)[0] for a in np.linspace(a0 + .04, a1 - .04, 5)], .035, n=3, caps=False)
        # straps and valves on the tanks
        for z in (-9.5, -4.5, 1):
            p, n = surf(z, -0.85, 0.55)
            k.cyl('steel', p + n * .7, p + n * 1.0, .12, n=6); k.tube('copper', spline([p + (0, 0, 2.1), p + (0, 0, 2.6) - n * .2, p + (0, 0, 2.9) - n * .6], 5), .08, n=5, caps=False)
        # pistons on the landing struts
        for z in (-9, 2):
            p, n = surf(z, -1.2, 0); q = np.array([2.6, -5.6, z + 0.6]); d = q - p
            k.cyl('black', p + d * .2 + (0, 0, .4), p + d * .55 + (0, 0, .4), .14, n=8); k.cyl('steel', p + d * .55 + (0, 0, .4), p + d * .95 + (0, 0, .4), .07, n=6)
            for o in (-.7, 0, .7): k.box('black', q + (0, -0.42, o), (1.2, 0.08, 0.2), -1)
        # exhaust petals and intakes on the engines
        for (x, y, z, r) in ((2.6, 1.0, -15.5, 1.0), (2.4, -1.4, -14.5, 0.8)):
            for i in range(10):
                a = i * TAU / 10
                with k.at(m=T(x, y, z - 3.3) @ R(roll=a)): k.box('dark', (r * .93, 0, 0), (.06, r * .4, .8), -1, yaw=.25)
            k.cyl('steel', (x, y, z + 2.9), (x, y, z + 3.6), r * .3, .02, n=8)
            k.box('hull', (x + r * .95, y, z), (.2, r * .5, 2.4))
        # cheek pod fittings
        with k.at(2.9, -0.9, 0):
            k.lathe('steel', [(.5, 0), (.5, .12), (.42, .2), (.3, .2)], (0, -0.1, 16.7), 12, axis=(0, 0, 1))
            with k.at(m=T(1.05, 0, 12.5) @ align((1, 0, 0))): vent(.9, 1.8, 6)
            for z in (11.2, 13.8): k.lathe('black', [(1.08, 0), (1.14, .05), (1.14, .2), (1.08, .25)], (0, 0, z), 12, axis=(0, 0, 1), sx=1.18)
            k.tube('pipe', spline([(.6, 1.1, 9.5), (.9, 1.0, 12), (.8, .8, 15)], 6), .08, n=5)
            k.ext('dark', [(0, 0), (2.2, 0), (1.2, .7), (-.4, .9)], .1, (.3, 1.1, 10), plane='zy')
        # nose: whiskers, intakes and plating
        for i, (x, y, z, L) in enumerate(((1.6, -0.4, 17.5, 2.2), (0.4, -2.6, 16.5, 2.6), (2.0, 0.6, 15.5, 1.6))):
            k.cyl('steel', (x, y, z), (x * 1.1, y - .1, z + L), .05, .012, n=4); k.cyl('black', (x, y, z), (x * 1.02, y, z + .5), .1, n=6)
        with k.at(m=T(2.35, -1.9, 13.5) @ align((1, -.3, 0))): vent(.8, 2.0, 6)
        with k.at(m=T(.9, 1.45, 16.4) @ align((.2, 1, .3))): hatch(.7, 1.1)
        k.beam('dark', (1.0, 1.7, 13.5), (.5, .3, 19.2), .12, .1)
        for i in range(4): k.box('black', (1.75 - i * .12, -2.2 + i * .1, 15.6 + i * .5), (.3, .5, .12), -1)
        # brow over the windscreen and rails on the cockpit roof
        k.tube('steel', [(1.3, 3.5, 11), (1.3, 3.75, 11.3), (1.2, 3.7, 13), (1.2, 3.4, 13.3)], .04, n=4)
        k.box('dark', (1.9, 2.9, 12.4), (.5, .5, 1.4), roll=-.5)
        # fin ribs
        with k.at(1.0, 2.6, -12, roll=-0.5):
            for i in range(3): k.beam('dark', (0, .2, 1.5 - i * 1.6), (0, 1.5 + i * .3, .3 - i * 1.6), .34, .12, -1)
            k.cyl('steel', (0, 2.6, -3.6), (0, 2.9, -5.2), .05, .015, n=4)
        # belly keel strakes
        for z in (-12, -6, 0):
            p, n = surf(z, -1.45, 0); k.ext('dark', [(-2, 0), (2, 0), (1, -.7), (-2.3, -.9)], .16, p + (0, .1, 0), plane='zy')
    # spine: louvres, a sensor dome and more masts
    for z in np.arange(-11.2, 5, 3.2):
        with k.at(0, sec(z)[2] + 1.08, z): vent(1.4, .6, 3)
    k.lathe('hull2', [(.6, 0), (.6, .3), (.45, .6), (0, .75)], (0, 3.9, 3.2), 12); k.cyl('steel', (0, 4.6, 3.2), (0, 5.6, 3.2), .04, .015, n=4)
    for (x, z, h) in ((-.9, -3.5, 1.4), (.9, -11, 1.6), (-1.0, 12.6, 1.2), (.3, 8, 1.3)):
        y = sec(z)[2] + (.9 if z < 6 or z > 10 else .9)
        k.cyl('steel', (x, y, z), (x, y + h, z - .3), .035, .012, n=4)
        for j in range(2): k.box('black', (x, y + h * (.6 + j * .25), z - .2 - j * .06), (.6 - j * .2, .04, .04), -1)
    for i in range(8):
        a = i * TAU / 8; k.beam('steel', (math.cos(a) * 1.6, 4.2, -1 + math.sin(a) * 1.6), (math.cos(a) * .7, 4.9, -1 + math.sin(a) * .7), .1, bev=-1)
    # tail petals
    for i in range(12):
        with k.at(m=T(0, 0.1, -20.6) @ R(roll=i * TAU / 12)): k.box('hull2', (1.2, 0, 0), (.08, .45, .7), -1, yaw=.2)
    # nodes on the neck truss
    for i in range(8):
        a = i * TAU / 8
        for z in (5.2, 7.7, 10.3): k.box('dark', (math.cos(a) * 3.0, math.sin(a) * 2.55 + .1, z), (.36, .36, .4), -1, roll=a)

# (z, angle around hull, radial distance, scale, downward bias, forward bias)
PADS = [(-12.5, 0.35, 5.0, 0.95, -0.1, 0.1), (-11.0, -0.75, 5.0, 1.0, -0.5, 0.15),
        (-6.5, 0.6, 5.6, 1.15, 0.0, 0.3), (-5.0, -0.45, 6.0, 1.25, -0.45, 0.3),
        (-0.5, 0.55, 5.7, 1.2, 0.0, 0.35), (1.0, -0.5, 6.0, 1.25, -0.45, 0.35),
        (5.5, 0.3, 5.2, 1.0, -0.1, 0.45), (7.5, -0.7, 4.6, 0.95, -0.5, 0.45)]
pads = []
with k.part('body'):
    for z, a, rad, sc, dn, fw in PADS:
        for s in (1, -1):
            aa = a if s > 0 else math.pi - a
            p, n = surf(z, aa, 0)
            c = np.array([math.cos(aa) * rad, math.sin(aa) * rad * 0.85 - 0.2, z + 0.8])
            c[0] = np.clip(c[0], -6.0, 6.0); c[1] = np.clip(c[1], -4.6, 4.4)
            d = norm(np.array([math.cos(aa), math.sin(aa) + dn, fw]))
            k.inst('pad', m=T(*c) @ align(d) @ S(sc))
            pads.append([round(float(v), 2) for v in (*c, *d)])
            back = c - d * 0.8 * sc; elbow = (p + back) / 2 + np.array([0, 0.5, -1.2])
            k.beam('dark', p - n * 0.4, elbow, 0.6 * sc, 0.8 * sc, 0.08); k.beam('hull2', elbow, back, 0.5 * sc, 0.6 * sc, 0.06)
            k.ball('black', elbow, 0.5 * sc, n=8)
            k.beam('steel', p + (0, 0, 1.8), back, 0.16); k.beam('steel', p + (0, -0.6, -2.0), elbow, 0.16)
            k.cyl('hull2', p - n * 0.3, p + n * 0.5, 0.9 * sc, 0.6 * sc, n=10)
import json
bpy.context.scene['pads'] = json.dumps(pads)
k.export(ao=2.5, ao_floor=0.3)
