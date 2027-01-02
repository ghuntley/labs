"""Nebuchadnezzar exterior. 14 x 12 x 40 m, nose +Z, origin at the hull centre.
blender -b --python tests/the-matrix/machines/build_neb.py -- [--draft] [--preview /tmp/n] [--size 2048]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
from kit import *
from parts import *
import surf, common

ARGS = common.args(2048)
PI = math.pi
M = surf.M
# Painted, patched and scorched: a working ship kept flying for decades.
MATS = dict(surf.MACHINE)
MATS.update({
    'hull':   M('#565a5c', 0.52, 0.35, 1.0, '#a0a4a8', grime=1.4, oil=0.45, rust=0.22, var=0.2, kind='paint', streak=1.2, tint='#46443f'),
    'hull2':  M('#43474a', 0.55, 0.4, 1.0, '#989ca0', grime=1.4, oil=0.5, rust=0.25, var=0.2, kind='paint', streak=1.2),
    'hull3':  M('#5e564c', 0.58, 0.3, 1.1, '#a09c96', grime=1.4, oil=0.4, rust=0.38, var=0.18, kind='paint', streak=1.2),
    'pale':   M('#74777a', 0.55, 0.3, 1.0, '#b0b4b8', grime=1.6, oil=0.35, rust=0.2, var=0.12, kind='paint', streak=1.5),
    'primer': M('#5c3428', 0.62, 0.15, 1.1, '#94969a', grime=1.4, oil=0.3, rust=0.35, var=0.12, kind='paint', streak=1.2),
    'olive':  M('#4c5042', 0.6, 0.2, 1.1, '#9a9e9e', grime=1.4, oil=0.35, rust=0.28, var=0.12, kind='paint', streak=1.2),
    'hazard': M('#8e6c26', 0.58, 0.15, 1.3, '#90949a', grime=1.6, oil=0.3, rust=0.25, var=0.1, kind='paint', streak=1.2),
    'bare':   M('#6e7278', 0.38, 1.0, 0.6, '#b8bcc0', grime=1.3, oil=0.5, rust=0.2, var=0.14, streak=1.0),
    'frame':  M('#303336', 0.5, 1.0, 0.8, '#8c9096', grime=1.4, oil=0.7, rust=0.28, grain=1.5),
    'pipe':   M('#5a5e62', 0.42, 1.0, 0.6, '#a8acb0', grime=1.3, oil=0.6, rust=0.32),
    'burnt':  M('#282624', 0.72, 0.6, 0.5, '#6a6662', grime=1.2, oil=0.2, rust=0.45, grain=2.0),
    'ceramic': M('#7c766c', 0.45, 0.0, 0.4, '#a09a90', grime=1.5, oil=0.1, kind='paint'),
    'copper': M('#7a4a32', 0.4, 1.0, 0.5, '#c08060', grime=1.3, oil=0.4, var=0.15),
    'rubber': M('#1c1d1f', 0.55, 0.0, 0.3, '#3a3b3d', oil=0.6, kind='rubber'),
    'glass':  M('#10161a', 0.08, 0.0, 0.0, '#10161a', grime=0.3, oil=0, grain=0.1, kind='flat'),
})
PAINT = ['hull'] * 6 + ['hull2'] * 8 + ['hull3'] * 3 + ['pale', 'olive']
PLATED = {'hull', 'hull2', 'hull3', 'pale', 'primer', 'olive'}
# emitter channels
PAD, COIL, LAMP, WHITE, RED, CABIN = range(6)

k = Kit('neb', seed=2069, unit=0.05, res=0.05, sculpt=not ARGS.draft or ARGS.hi)
SC = 5.0  # detail scale against the Sentinel

# ------------------------------------------------------------------ envelope, shared with the first release
PROF = [(-20, 1.0, -0.8, 1.0), (-18, 2.0, -1.8, 1.8), (-14, 2.6, -2.4, 2.2), (-11, 3.4, -3.4, 2.8), (-6, 3.9, -4.0, 3.0),
        (0, 3.9, -4.0, 3.0), (4, 3.5, -3.4, 2.8), (6.5, 2.3, -2.0, 2.2), (9, 2.2, -1.9, 2.2), (11, 2.7, -2.6, 2.4), (14, 2.7, -2.5, 2.0), (17, 2.0, -1.9, 1.0), (19, 1.2, -1.4, 0.2), (20, 0.5, -1.0, -0.4)]
PZ = np.array(PROF)


def osec(z): return [np.interp(z, PZ[:, 0], PZ[:, i]) for i in (1, 2, 3)]


def osurf(z, a):
    w, y0, y1 = osec(z); e = 2 / 2.7; ca, sa = math.cos(a), math.sin(a)
    x = w * math.copysign(abs(ca) ** e, ca); y = (y0 + y1) / 2 + (y1 - y0) / 2 * math.copysign(abs(sa) ** e, sa)
    n = norm([math.copysign(abs(ca) ** (2 - e), ca) / w, math.copysign(abs(sa) ** (2 - e), sa) / ((y1 - y0) / 2), 0])
    return np.array([x, y, z]), n


def chine(P, a, z):
    # a harder shoulder line and a flatter belly
    x, y = P[..., 0], P[..., 1]
    s = np.sin(a); c = np.cos(a)
    bulge = 0.22 * np.exp(-((s - 0.15) / 0.18) ** 2) * ss(-19, -12, z) * ss(8, 3, z)
    return np.stack([x + np.sign(c) * bulge, y, P[..., 2]], -1)


HULL = Hull([p for p in PROF if p[0] <= 11] + [(12.5, 2.4, -2.2, 1.9)], p=3.0, warp=chine)
CORE = Hull([(z, w - 0.28, y0 + 0.28, y1 - 0.28) for z, w, y0, y1, *_ in HULL.K], p=3.0, warp=chine)


def side(a, s): return a if s > 0 else PI - a


def hp(z, a, off=0.0): return HULL.at(a, z, off)[0]


def on(z, a, off=0.0, fwd=(0, 0, 1)): return k.at(m=HULL.on(a, z, off, fwd))


def panelling(seed, big=1.0):
    """Relief coarse enough for the atlas; seams and rivets come from the tiling layer at runtime."""
    r = random.Random(seed); f = [greeble(seed, 1.3 * big, 0.05, 3, 0.07, 0.5), dents(3, 0.7, 0.06, seed), hammer(0.012, 0.9, seed)]
    q = r.random()
    if q < 0.2: f.append(vent((0.25, 0.3, 0.75, 0.7), 5, 0.08, r.choice('xy'), 0.06))
    elif q < 0.4: f.append(pad((0.2, 0.2, 0.8, 0.8), 0.05, 0.1, 0.07, 0.04))
    elif q < 0.5: f.append(ribs(6, 0.04, 'y', (0.15, 0.15, 0.85, 0.85)))
    return fields(*f)


def plate(mat, S_, a0, a1, z0, z1, th=0.16, off=0.0, seed=0, shape=None, lift=None, nu=4, nv=3, **kw):
    return k.plate(mat, S_, a0, a1, z0, z1, off=off, th=th, nu=nu, nv=nv, shape=shape, lift=lift, field=panelling(seed), bev=0.035, tag='plate', **kw)


def gills(S_, a0, a1, z0, z1, n, depth=0.3, mat='frame', off=0.0, w=0.09):
    """A bank of exposed ribs standing off the skin, as on a radiator or an open frame bay."""
    k.plate('void', S_, a0, a1, z0, z1, off=off - 0.04, th=0.05, nu=4, nv=3, bev=0.01, dens=0.3)
    for i in range(n):
        z = z0 + (z1 - z0) * (i + 0.5) / n
        P = [S_.at(a, z, off + depth * 0.5)[0] for a in np.linspace(a0, a1, 6)]
        k.tube(mat, P, np.tile([depth * 0.5, w], (6, 1)), prof=np.array([(1, 1), (-1, 1), (-1, -1), (1, -1)]), up=(0, 0, 1), hard=40, caps=True, dens=0.5, lod=1 if i % 2 else 0)
    for a in (a0, a1): k.tube('hull2', [S_.at(a, z, off + depth * 0.5)[0] for z in np.linspace(z0, z1, 5)], np.tile([0.08, depth * 0.6], (5, 1)), prof=np.array([(1, 1), (-1, 1), (-1, -1), (1, -1)]), up=S_.n(a, (z0 + z1) / 2), hard=40, caps=True, dens=0.6)


# ------------------------------------------------------------------ prototypes
with k.proto('pad'):
    # faces +Y, origin at the mount, 4.2 m across. A deep emitter channel around a dark, finned core.
    k.lathe('hull2', [(0, -0.95), (0.55, -0.95), (0.75, -0.7), (1.0, -0.55), (1.6, -0.3), (1.95, -0.05), (2.1, 0.12), (2.12, 0.34), (2.04, 0.46), (1.92, 0.46), (1.86, 0.22), (1.3, 0.2), (0, 0.2)], n=28)
    k.lathe('frame', [(0.6, -1.05), (0.8, -0.95), (0.8, -0.75), (0.7, -0.7)], n=12)
    # the channel: a hot filament sunk between two dimmer walls, and a seam of light round the rim
    k.glow(g_torus(1.62, 0.13, 32, 6).xf(S(1, 0.7, 1)), PAD, 1.5, m=T(0, 0.33, 0))
    glow_ring(k, (0, 0, 0), (0, 1, 0), 1.34, 1.88, 0.26, PAD, 0.7, 28, h1=0.23)
    k.glow(g_lathe([(2.135, 0.17), (2.135, 0.27)], 28, None), PAD, 1.0)
    # core: stepped, finned and dark
    k.lathe('frame', [(1.4, 0.18), (1.38, 0.42), (1.28, 0.5), (1.14, 0.5), (1.08, 0.4), (0.8, 0.42), (0.74, 0.56), (0.5, 0.66), (0.36, 0.66), (0.3, 0.58), (0, 0.58)], n=20)
    glow_ring(k, (0, 0, 0), (0, 1, 0), 0.16, 0.26, 0.6, PAD, 0.6, 12)
    glow_ring(k, (0, 0, 0), (0, 1, 0), 0.84, 1.04, 0.415, PAD, 0.18, 20, h1=0.43)
    for i in range(16):
        with k.at(yaw=i * TAU / 16): k.box('copper' if i % 4 == 0 else 'frame', (0.94, 0.47, 0), (0.3, 0.14, 0.08), b=0, skip='y', lod=1 if i % 2 else 0)
    for i in range(8):
        with k.at(yaw=i * TAU / 8 + 0.2): k.box('bare', (0.62, 0.62, 0), (0.16, 0.06, 0.1), b=0, skip='y', lod=1)
    for i in range(6):
        with k.at(yaw=i * TAU / 6 + 0.26):
            k.ext('frame', [(0.7, -0.75), (1.9, -0.12), (1.95, 0.05), (1.0, -0.5)], 0.14, b=0)  # gussets
            k.ext('frame', [(1.3, 0.4), (1.36, 0.56), (1.62, 0.6), (1.95, 0.56), (2.1, 0.4), (2.0, 0.4), (1.9, 0.5), (1.62, 0.53), (1.42, 0.5), (1.4, 0.4)], 0.08, b=0)  # cage over the channel
            k.box('hull3' if i == 3 else 'hull', (2.12, 0.0, 0), (0.16, 0.2, 0.8), b=0, skip='x')
            k.cyl('ceramic', (2.0, 0.44, 0.3), (2.0, 0.62, 0.3), 0.07, 0.05, n=6, lod=1)
            k.cyl('bare', (2.0, 0.6, 0.3), (2.0, 0.82, 0.3), 0.03, 0.01, n=4, caps=False, lod=1)

with k.proto('vent'):
    k.box('frame', (0, 0.03, 0), (0.9, 0.14, 1.3), skip='y', b=0.03)
    k.box('void', (0, 0.1, 0), (0.74, 0.02, 1.14), b=0, skip='xyxXzZ')
    for i in range(7): k.box('hull2', (0, 0.13, -0.5 + i / 6), (0.74, 0.03, 0.14), b=0, pitch=0.6, skip='y')
with k.proto('hatch'):
    k.box('frame', (0, 0.03, 0), (1.0, 0.12, 1.3), skip='y', b=0.03)
    k.box('hull3', (0, 0.11, 0), (0.84, 0.08, 1.14), skip='y', b=0.03)
    k.box('bare', (0.25, 0.18, 0), (0.06, 0.06, 0.4), b=0, skip='y')
    for z in (-0.35, 0.35): k.box('frame', (-0.45, 0.13, z), (0.12, 0.12, 0.2), b=0, skip='y')
    k.box('hazard', (0, 0.155, 0.45), (0.6, 0.01, 0.1), b=0, skip='xyxXzZ')
with k.proto('jbox'):
    k.box('hull2', (0, 0.18, 0), (0.6, 0.45, 0.8), skip='y', b=0.04)
    k.box('frame', (0, 0.43, 0), (0.45, 0.06, 0.6), skip='y', b=0)
    for i, x in enumerate((-0.18, 0, 0.18)): k.cyl(['pipe', 'copper', 'rubber'][i], (x, 0.15, 0.35), (x, 0.12, 1.3), 0.05, n=6, caps=False)
    k.cyl('pipe', (0.1, 0.2, -0.35), (0.1, 0.1, -1.0), 0.08, n=6, caps=False)
    glow_box(k, (0.31, 0.25, 0.2), (0.03, 0.06, 0.12), LAMP, 0.6)
with k.proto('lamp'):
    k.lathe('frame', [(0.2, -0.1), (0.2, 0.08), (0.15, 0.14), (0.12, 0.1)], n=10)
    k.lens((0, 0.1, 0), (0, 1, 0), 0.13, LAMP, n=10, gain=1.2)
with k.proto('slamp'):
    # a small running light in a housing
    k.box('frame', (0, 0.02, 0), (0.22, 0.12, 0.34), skip='y', b=0)
    k.glow(g_box(0.1, 0.04, 0.16, skip='y'), LAMP, 1.4, m=T(0, 0.09, 0))
with k.proto('rlamp'):
    k.lathe('frame', [(0.12, -0.1), (0.12, 0.06), (0.09, 0.1)], n=8)
    k.lens((0, 0.09, 0), (0, 1, 0), 0.09, RED, n=8, gain=1.5, dome=0.8)
with k.proto('tank'):
    k.lathe('hull3', [(0, -2.2), (0.4, -2.1), (0.68, -1.8), (0.75, -1.5), (0.75, 1.5), (0.68, 1.8), (0.4, 2.1), (0, 2.2)], axis=(0, 0, 1), n=16)
    for o in (-1.1, 1.1):
        k.lathe('frame', [(0.75, o - 0.12), (0.82, o - 0.1), (0.82, o + 0.1), (0.75, o + 0.12)], axis=(0, 0, 1), n=16)
        k.box('frame', (0, -0.7, o), (0.8, 0.5, 0.2), b=0)
    k.lathe('hazard', [(0.76, 0.3), (0.76, 0.5)], axis=(0, 0, 1), n=16)
    k.cyl('bare', (0, 0.7, -0.3), (0, 1.0, -0.3), 0.1, n=8); k.torus('primer', (0, 1.02, -0.3), 0.16, 0.03, n=10, m=4)
    k.tube('copper', [(0, 0, 2.1), (0, 0, 2.5), (0, -0.3, 2.8), (0, -0.9, 2.9)], 0.09, n=6, smooth=8)
with k.proto('rad'):
    k.box('frame', (0, 0.05, 0), (1.2, 0.2, 1.8), skip='y', b=0.03)
    for i in range(9): k.box('bare', (0, 0.3, -0.8 + i * 0.2), (1.1, 0.35, 0.04), b=0, skip='y')
    for x in (-0.4, 0.4): k.cyl('copper', (x, 0.3, -1.0), (x, 0.3, 1.0), 0.06, n=6)
with k.proto('clamp'):
    k.box('frame', (0, 0, 0), (0.5, 0.5, 0.14), b=0, skip='y')
with k.proto('port'):
    k.box('frame', (0, 0.02, 0), (0.5, 0.12, 0.9), skip='y', b=0.03)
    glow_box(k, (0, 0.085, 0), (0.26, 0.02, 0.66), CABIN, 0.3)
    k.box('frame', (0, 0.1, 0), (0.3, 0.03, 0.05), b=0, skip='y')
with k.proto('crate'):
    k.box('olive', (0, 0.3, 0), (0.9, 0.7, 1.4), skip='y', b=0.05)
    for z in (-0.45, 0.45): k.box('frame', (0, 0.32, z), (0.96, 0.72, 0.1), skip='y', b=0)
    k.box('hazard', (0.455, 0.35, 0), (0.01, 0.2, 0.5), b=0, skip='xyYzZ')
with k.proto('rcs'):
    k.box('hull2', (0, 0.15, 0), (0.6, 0.4, 0.6), skip='y', b=0.06)
    for d in ((1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1)):
        d = A(d); k.lathe('burnt', [(0.06, 0.25), (0.14, 0.5), (0.11, 0.5), (0.04, 0.35)], (0, 0.2, 0), d, n=8)

# ------------------------------------------------------------------ pads and their mounts
# The pads hang canted downward, so from ahead they show as crescents.
PADS = [(-12.5, 0.35, 5.0, 0.95, -0.45, 0.0), (-11.0, -0.75, 5.0, 1.0, -0.6, 0.05),
        (-6.5, 0.6, 5.6, 1.15, -0.5, 0.12), (-5.0, -0.45, 6.0, 1.25, -0.6, 0.15),
        (-0.5, 0.55, 5.7, 1.2, -0.5, 0.18), (1.0, -0.5, 6.0, 1.25, -0.6, 0.2),
        (5.5, 0.3, 5.2, 1.0, -0.4, 0.25), (7.5, -0.7, 4.6, 0.95, -0.6, 0.25)]
pads, mounts, scales = [], [], []
for z, a, rad, sc, dn, fw in PADS:
    for s in (1, -1):
        aa = a if s > 0 else PI - a
        p, n = osurf(z, aa)
        c = np.array([math.cos(aa) * rad, math.sin(aa) * rad * 0.85 - 0.2, z + 0.8])
        c[0] = np.clip(c[0], -6.0, 6.0); c[1] = np.clip(c[1], -4.6, 4.4)
        d = norm([math.cos(aa), math.sin(aa) + dn, fw])
        pads.append(common.r3((*c, *d), 2)); scales.append(sc); mounts.append((p, n, c, d, sc, z, aa))

# wounds: (z, angle, radius)
WOUNDS = [(-3.6, 1.0, 1.7), (-9.0, PI - 0.95, 1.5), (2.6, PI + 0.1, 1.2), (-14.5, -0.1, 1.1), (3.4, 1.05, 0.9)]


def wound(p):
    return min(np.linalg.norm(p - hp(z, a)) / r for z, a, r in WOUNDS)


def near_mount(p, r=1.2): return any(np.linalg.norm(p - m[0]) < r for m in mounts)


lamps = []  # halo sources: x y z size channel


def lamp(m, kind='lamp', size=1.6, seed=None):
    k.inst(kind, m, seed=k.r() if seed is None else seed)
    lamps.append(common.r3((*pt(m, (0, 0.25, 0)), size)) + [LAMP if kind == 'lamp' else RED])


with k.group('hull'):
    # ---------------------------------------------------------- inner hull
    k.solid('frame', CORE, v=(-19.5, 12.5), nu=28, nv=36, caps=True, dens=0.5, field=fields(ribs(60, 0.06, 'y', sharp=0.8), greeble(3, 1.4, 0.06, 5, 0.07)))
    # frames standing proud between plates
    for z in np.arange(-17.5, 5.5, 1.15):
        k.tube('frame', [CORE.at(a, z, 0.1)[0] for a in np.linspace(0, TAU, 25)], 0.07, n=4, dens=0.4, lod=1)

    # ---------------------------------------------------------- armour
    # Strakes run fore and aft, each broken into plates of its own lengths, so no two sides match.
    rng = random.Random(77); seed = 0
    strakes = [(-1.52, -1.07), (-1.06, -0.62), (-0.5, -0.1), (-0.09, 0.2), (0.32, 0.69), (0.70, 1.03), (1.04, 1.3)]
    for s in (1, -1):
        for j, (a0, a1) in enumerate(strakes):
            z = -18.2 + rng.uniform(0, 1.0)
            end = 5.6 if j < 5 else 5.2
            while z < end - 0.5:
                L = rng.choice([1.8, 2.4, 3.0, 3.6, 4.4, 5.2]); z1 = min(z + L, end); seed += 1
                c = hp((z + z1) / 2, side((a0 + a1) / 2, s)); w = wound(c)
                b0, b1 = sorted((side(a0, s), side(a1, s)))
                if w < 0.8:
                    # torn open: exposed machinery and curled shards
                    clutter(k, CORE, (b0, b1), (z, z1), 7, 0.4, ('frame', 'burnt', 'copper', 'pipe'), lod=0)
                    for q in range(3):
                        aa = rng.uniform(b0, b1)
                        k.tube(rng.choice(['rubber', 'copper', 'hose']), [CORE.at(aa, z - 0.3, 0.1)[0], CORE.at(aa + 0.05, (z + z1) / 2, 0.45)[0], CORE.at(aa - 0.04, z1 + 0.3, 0.1)[0]], 0.06, n=5, smooth=7)
                    for q in range(4):
                        aa = rng.uniform(b0, b1 - 0.12); zz = rng.choice([z, z1 - 0.6]); fl = zz == z
                        k.plate('burnt', HULL, aa, aa + 0.14, zz, zz + 0.6, th=0.06, nu=2, nv=2, shape=taper(1, 0.2) if fl else taper(0.2, 1),
                                lift=(lambda s_, t: 0.5 * t ** 2) if fl else (lambda s_, t: 0.5 * (1 - t) ** 2), back=True, dens=0.7)
                elif rng.random() < 0.1 and -15 < z < 4 and j in (2, 3, 4, 5) and not near_mount(c, 1.6):
                    gills(HULL, b0 + 0.02, b1 - 0.02, z, z1 - 0.05, int((z1 - z) / 0.32), 0.3, off=-0.2)
                elif rng.random() < 0.07 and -15 < z < 4:
                    # an open service bay
                    clutter(k, CORE, (b0, b1), (z, z1), 8, 0.35, ('pipe', 'frame', 'copper', 'hull2', 'ceramic'), lod=0)
                    for q in range(3):
                        aa = b0 + (b1 - b0) * (0.25 + q * 0.25)
                        k.tube(['pipe', 'copper', 'rubber'][q], [CORE.at(aa, zz, 0.16)[0] for zz in np.linspace(z - 0.2, z1 + 0.2, 5)], 0.07, n=6)
                else:
                    mat = rng.choice(PAINT) if rng.random() > 0.05 else 'primer'
                    if w < 1.5: mat = 'burnt' if rng.random() < 0.5 else 'hull2'
                    th = rng.choice([0.14, 0.16, 0.2, 0.24]); g = 0.025
                    shp = rng.choice([None, None, None, cut(0.2, 0, 0, 0.2), cut(0, 0.25, 0.25, 0)])
                    lap = rng.random() < 0.5
                    plate(mat, HULL, b0, b1, z + g - (0.25 if lap else 0), z1 - g, th=th, off=-0.12, seed=seed, shape=shp,
                          lift=(lambda s_, t: 0.14 * (1 - t)) if lap else None, nu=4 if a1 - a0 > 0.35 else 3, nv=max(2, int(L * 0.8)))
                    # doublers and patches welded over
                    if rng.random() < 0.45 and L > 1.8:
                        pa = rng.uniform(b0 + 0.03, b1 - 0.2); pz = rng.uniform(z + 0.2, z1 - 1.2)
                        plate(rng.choice(['hull2', 'primer', 'hull3', 'hull2', 'olive', 'frame']), HULL, pa, pa + rng.uniform(0.1, 0.17), pz, pz + rng.uniform(0.6, 1.1), th=0.05, off=th - 0.13 + (0.08 if lap else 0), seed=seed + 500, nu=2, nv=2, lod=1)
                    elif rng.random() < 0.5 and not near_mount(c) and L > 1.8 and j > 0:
                        kind = rng.choice(['vent', 'vent', 'hatch', 'jbox', 'jbox', 'rad', 'crate', 'port'])
                        k.inst(kind, HULL.on((b0 + b1) / 2, (z + z1) / 2, th - 0.14 + (0.07 if lap else 0)) @ S(rng.uniform(0.8, 1.15)), seed=k.r(), lod=1 if kind in ('hatch', 'vent') else 0)
                z = z1

    # ---------------------------------------------------------- conduits in the two trenches
    for s in (1, -1):
        for a, lines in ((0.26, [(0.0, 0.15, 'pipe'), (-0.045, 0.08, 'copper'), (0.045, 0.09, 'rubber')]), (-0.56, [(0.0, 0.17, 'pipe'), (0.045, 0.08, 'hose'), (-0.045, 0.08, 'bare')])):
            if s < 0 and a > 0: lines = [(0.0, 0.13, 'copper'), (-0.04, 0.1, 'pipe'), (0.045, 0.07, 'rubber')]
            for da, r, mat in lines:
                pts = [hp(z, side(a + da, s), 0.02 + (0.1 if da else 0)) for z in np.linspace(-16.5, 11.5, 30)]
                k.tube(mat, pts, r, n=8 if r > 0.1 else 6, rib=0.2 if mat in ('rubber', 'hose') else 0, pitch=0.15, dens=0.6)
            for z in np.arange(-15.5, 11, 2.3): k.inst('clamp', HULL.on(side(a, s), z, 0.0), lod=1)
    # external bypass lines, different on each side
    def line(pts, r, mat, off=0.3):
        P = [hp(z, a, off) for z, a in pts]; P[0] = hp(*pts[0], -0.1); P[-1] = hp(*pts[-1], -0.1)
        k.tube(mat, fillet(P, 0.5, 3, closed=False), r, n=8, rib=0.2 if mat == 'hose' else 0, pitch=0.14)
    line([(-12, 0.9), (-11, 0.85), (-6, 0.85), (-5, 0.5), (0, 0.5), (1, 0.55)], 0.13, 'pipe')
    line([(-12, 0.96), (-11, 0.92), (-6.2, 0.92), (-5.2, 0.57), (0, 0.57), (1, 0.62)], 0.07, 'copper')
    line([(-8, -0.3), (-7, -0.3), (-1, -0.3), (0, -0.8), (3, -0.8), (3.6, -0.8)], 0.16, 'hose', 0.35)
    line([(-13, PI - 0.5), (-12, PI - 0.5), (-7, PI - 0.5), (-6, PI - 1.1), (-1, PI - 1.1), (0, PI - 1.1)], 0.14, 'bare')
    line([(-4, PI + 0.25), (-3, PI + 0.25), (3, PI + 0.25), (4, PI + 0.3)], 0.2, 'pipe', 0.35)
    line([(-15, PI + 0.9), (-14, PI + 0.85), (-9, PI + 0.85), (-8, PI + 0.8)], 0.12, 'copper')

    # ---------------------------------------------------------- neck truss
    def NP(z, a, r=3.0): return A([math.cos(a) * r, math.sin(a) * r * 0.85 + 0.1, z])
    for i in range(10):
        a0, a1 = (i + 0.5) * TAU / 10, (i + 1.5) * TAU / 10
        k.cyl('bare', NP(4.8, a0), NP(10.8, a0), 0.1, n=8, caps=False)
        for z0, z1 in ((5.2, 7.0), (7.0, 8.8), (8.8, 10.6)):
            k.cyl('frame', NP(z0, a0), NP(z1, a1) if i % 2 else NP(z1, a0 - TAU / 10), 0.06, n=5, caps=False)
            k.cyl('frame', NP(z1, a0), NP(z1, a1), 0.07, n=5, caps=False)
            k.box('hull2', NP(z0, a0), (0.3, 0.3, 0.36), b=0, roll=a0, lod=1)
    for i in range(12):
        a = k.r(0, TAU); b = a + k.r(-0.6, 0.6)
        k.tube(k.pick(['rubber', 'hose', 'copper', 'pipe']), sag(NP(4.8, a, 2.6), NP(10.8, b, 2.5), k.r(0.2, 0.7), 10), k.r(0.06, 0.13), n=6, rib=0.2 if i % 3 == 0 else 0, pitch=0.12)
    for z in (6.2, 7.8, 9.4):
        k.plate('hull2', HULL, -PI, PI, z, z + 0.5, off=-0.1, th=0.25, nu=20, nv=2, field=ribs(40, 0.04, 'x'))

    # exposed frame bays over the shoulders, where the forebody meets the hull
    for s in (1, -1):
        SH = Hull([(1.5, 3.8, -3.5, 3.0), (4.5, 3.5, -3.2, 2.9), (7, 3.0, -2.5, 2.6), (10.2, 2.8, -2.5, 2.2)], p=3.0)
        b0, b1 = sorted((side(0.45, s), side(1.15, s)))
        gills(SH, b0, b1, 4.6 if s > 0 else 5.4, 10.0, 15 if s > 0 else 12, 0.35, off=-0.1)
        for a in (0.6, 0.8, 1.0): k.tube('pipe' if a != 0.8 else 'copper', [SH.at(side(a, s), z, 0.02)[0] for z in np.linspace(4, 10.4, 8)], 0.1, n=6)
        b0, b1 = sorted((side(-1.1, s), side(-0.5, s)))
        if s > 0: gills(SH, b0, b1, 6.0, 9.6, 10, 0.3, off=-0.1)
        else:
            for i in range(3): k.cyl('hull3', SH.at(side(-0.6 - i * 0.2, s), 5.5, 0.1)[0], SH.at(side(-0.6 - i * 0.2, s), 9.8, 0.1)[0], 0.22, n=10)

    # ---------------------------------------------------------- dorsal spine
    SPINE = Hull([(-16.5, 0.7, 1.4, 2.5), (-12, 1.3, 2.0, 3.6), (-4, 1.5, 2.4, 4.1), (4, 1.5, 2.3, 4.1), (6.5, 1.0, 1.9, 3.2), (10.8, 1.0, 1.9, 3.0)], p=4.5)
    k.solid('hull2', SPINE, nu=16, nv=24, caps=True, dens=0.7, field=greeble(21, 1.3, 0.05, 5, 0.07), tag='plate')
    z = -15.5; i = 0
    while z < 5.5:
        L = rng.choice([1.2, 1.6, 2.2]); z1 = min(z + L, 5.8); i += 1
        if not -3.0 < (z + z1) / 2 < 1.0:
            plate(rng.choice(PAINT), SPINE, 1.0, PI - 1.0, z, z1 - 0.08, th=0.12, off=-0.04, seed=900 + i, shape=rng.choice([None, cut(0.2, 0.2, 0, 0)]), nu=4, nv=2)
            if i % 3 == 0: k.inst('vent', SPINE.on(PI / 2, (z + z1) / 2, 0.06) @ R(yaw=PI / 2) @ S(0.8), lod=1)
            elif i % 4 == 1: k.inst('hatch', SPINE.on(PI / 2, (z + z1) / 2, 0.06) @ S(0.8), lod=1)
        for s in (1, -1):
            if rng.random() < 0.7:
                b0, b1 = sorted((side(0.35, s), side(0.95, s)))
                plate(rng.choice(PAINT), SPINE, b0, b1, z + 0.05, z1 - 0.1, th=0.1, off=-0.04, seed=950 + i * 2 + (s > 0), nu=2, nv=2)
        z = z1
    # EMP bus bars along the spine
    for s in (1, -1):
        P = [SPINE.at(side(0.1, s), z, 0.22)[0] for z in np.linspace(-13.5, 5, 20)]
        k.glow(g_sweep(P, 0.07, 6, caps=False), COIL, 1.0)
        for z in np.arange(-13, 5, 0.75):
            with k.at(m=SPINE.on(side(0.1, s), z, 0.0)):
                k.box('frame', (0, 0.08, 0), (0.3, 0.2, 0.16), b=0, skip='y', lod=1)
                k.cyl('copper' if int(z * 4) % 2 else 'ceramic', (0, 0.22, -0.12), (0, 0.22, 0.12), 0.15, n=8, lod=1 if int(z * 4) % 2 else 0)
    # EMP mast
    with k.at(0, 0, -1):
        k.lathe('hull2', [(1.9, 3.5), (1.9, 4.1), (1.7, 4.35), (1.2, 4.6), (0.7, 4.7), (0.5, 4.8), (0.4, 5.9), (0, 6.0)], n=20)
        for i in range(5):
            y = 4.82 + i * 0.22; r = 1.3 - i * 0.16
            k.lathe('copper', [(0.4, y), (r, y), (r + 0.05, y + 0.06), (r, y + 0.12), (0.4, y + 0.12)], n=24)
            k.glow(g_torus(r * 0.93, 0.045, 24, 4), COIL, 1.3, seed=i / 5, m=T(0, y + 0.17, 0))
        for i in range(8):
            with k.at(yaw=i * TAU / 8 + 0.2):
                k.ext('frame', [(1.85, 3.9), (1.95, 4.3), (1.5, 5.0), (1.35, 5.0), (1.5, 4.4)], 0.14, b=0.02)
                k.cyl('ceramic', (1.42, 5.0, 0), (1.42, 5.25, 0), 0.08, 0.06, n=6, lod=1)
        k.lathe('bare', [(0.3, 5.9), (0.2, 6.1), (0.05, 6.3), (0, 6.3)], n=10)
    k.mark('emp', (0, 5.4, -1)); k.mark('top', (0, 4.2, 2.5)); k.mark('belly', (0, -3.8, 0))

    # antennas and dishes
    def mast(x, y, z, h, lean=0.0, bars=0, light=True):
        k.lathe('frame', [(0.25, -0.3), (0.22, 0.2), (0.1, 0.4)], (x, y, z), n=8)
        top = A([x * 1.25, min(6.1, y + h), z + lean]); base = A([x, y + 0.3, z])
        k.cyl('bare', base, top, 0.06, 0.02, n=5, caps=False)
        for j in range(bars):
            q = base + (top - base) * (0.55 + 0.15 * j); k.box('frame', q, (0.9 - 0.25 * j, 0.04, 0.04), b=0, lod=1)
        if light: lamp(T(*top), 'rlamp', 1.4, seed=0.0)
    mast(0.6, 3.8, -9, 2.4, -1.5, 2); mast(-0.7, 4.0, -6, 2.0, -0.8); mast(0.8, 4.1, 3.6, 1.8, -0.6, 1); mast(0, 3.0, -14.5, 2.6, -2.2)
    mast(-0.9, 4.0, -4, 1.3, -0.2, 3, False); mast(1.0, 3.6, -11.5, 1.5, -0.3, 0, False)
    # a dish on the port side only
    with k.at(-0.8, 4.05, 2.2):
        k.cyl('frame', (0, -0.2, 0), (0, 0.6, 0), 0.15, n=8)
        with k.at(m=onto((0, 0.7, 0), (-0.5, 0.8, 0.4))):
            k.lathe('pale', [(0, -0.05), (0.5, 0.05), (0.9, 0.3), (0.88, 0.34), (0.5, 0.12), (0, 0.04)], n=16)
            for i in range(3): k.cyl('frame', (math.cos(i * 2.1) * 0.8, 0.3, math.sin(i * 2.1) * 0.8), (0, 0.8, 0), 0.02, n=4, caps=False)
    # sensor dome to starboard
    k.lathe('hull', [(0.6, 3.9), (0.6, 4.4), (0.45, 4.7), (0, 4.85)], (0.5, 0, 1.8), n=14)

    # ---------------------------------------------------------- tail, fins and engines
    for s in (1, -1):
        with k.at(s * 1.0, 2.5, -12, roll=-s * 0.5):
            out = [(-3, 0), (2.5, 0), (0.5, 1.6), (-3.6, 2.6)] if s > 0 else [(-3, 0), (2.5, 0), (0.5, 1.6), (-1.6, 2.1), (-1.9, 1.7), (-2.6, 1.9), (-3.3, 1.6)]
            k.ext('hull2' if s > 0 else 'primer', out, 0.24, plane='zy', b=0.05, tag='plate')
            for i in range(3): k.beam('frame', (0, 0.2, 1.5 - i * 1.5), (0, 1.3 + i * 0.1, 0.4 - i * 1.5), 0.32, 0.12, bev=0, lod=1)
            if s > 0: k.cyl('bare', (0, 2.55, -3.5), (0, 2.8, -5.4), 0.05, 0.015, n=4, caps=False)
        with k.at(s * 1.5, -0.6, -17, roll=s * 0.6):
            k.ext('hull2', [(-3.5, 0), (3, 0), (1, -1.0), (-4, -2.2)], 0.2, plane='zy', b=0.04, tag='plate')

    def engine(c, r, L, mat):
        c = A(c); ax = (0, 0, -1); h = L / 2
        k.lathe(mat, [(0, -h), (r * 0.5, -h * 0.95), (r * 0.9, -h * 0.75), (r, -h * 0.6), (r, h * 0.55), (r * 0.85, h * 0.75)], c, ax, n=18, tag='plate')
        k.lathe('burnt', [(r * 0.85, h * 0.75), (r * 0.8, h * 0.85), (r * 1.0, h * 1.15), (r * 0.92, h * 1.15), (r * 0.65, h * 0.9), (0, h * 0.9)], c, ax, n=18)
        glow_ring(k, c, ax, 0.0, r * 0.66, h * 0.93, PAD, 0.9, 16)
        k.glow(g_torus(r * 0.5, r * 0.06, 16, 4), PAD, 1.5, m=onto(c + A(ax) * h * 0.96, ax))
        for o in (-0.45, -0.1, 0.25): k.lathe('frame', [(r, h * o), (r * 1.07, h * o + 0.05), (r * 1.07, h * o + 0.25), (r, h * o + 0.3)], c, ax, n=18)
        for i in range(12):
            with k.at(m=T(*(c + A(ax) * h)) @ R(roll=i * TAU / 12)): k.box('frame', (r * 0.95, 0, 0), (0.06, r * 0.42, h * 0.3), b=0, yaw=-0.3, lod=1)
        lamps.append(common.r3((*(c + A(ax) * h * 1.2), r * 3)) + [PAD])
    engine((0, 0.1, -18.6), 1.35, 3.6, 'hull2')
    engine((2.6, 1.0, -15.5), 1.0, 6, 'hull'); engine((-2.6, 1.0, -15.5), 1.0, 6, 'hull3')
    engine((2.4, -1.4, -14.5), 0.8, 5.5, 'hull2'); engine((-2.5, -1.5, -14.0), 0.95, 6.5, 'bare')  # a salvaged replacement
    for s in (1, -1):
        k.beam('frame', (1.5 * s, 0.8, -15), (2.6 * s, 1.0, -15), 0.5, 2.5, up=(0, 0, 1))
        k.beam('frame', (1.5 * s, -1.0, -14), (2.4 * s, -1.4, -14), 0.5, 2.0, up=(0, 0, 1))

    # ---------------------------------------------------------- flanks and belly
    for z in (-9.5, -4.5, 1.0): k.inst('tank', onto(hp(z, -0.85, 0.6), HULL.n(-0.85, z)))
    for z in (-8.5, 0.5): k.inst('tank', onto(hp(z, PI + 0.85, 0.6), HULL.n(PI + 0.85, z)) @ S(1.1))
    # port: a slung cargo and capacitor block where starboard has a third tank
    with k.at(m=HULL.on(PI + 0.85, -4, 0.2)):
        k.box('hull3', (0, 0.5, 0), (2.0, 1.3, 4.6), b=0.12, tag='plate')
        for i in range(5): k.box('frame', (0, 0.5, -1.8 + i * 0.9), (2.15, 1.4, 0.14), b=0)
        k.box('hazard', (0, 1.16, 1.4), (1.4, 0.02, 0.3), b=0, skip='y')
        for i in range(3): k.cyl('copper', (-0.6 + i * 0.6, 0.6, 2.3), (-0.6 + i * 0.6, 0.6, 3.0), 0.2, n=10)
    # keel
    KEEL = Hull([(-13, 0.5, -3.4, -2.5), (-9, 1.1, -4.7, -3.4), (1, 1.1, -4.7, -3.4), (5, 0.6, -3.6, -2.8)], p=4)
    k.solid('hull2', KEEL, nu=12, nv=12, caps=True, dens=0.6, field=greeble(31, 1.1, 0.05, 4, 0.07), tag='plate')
    for z in np.arange(-8, 1, 2.2): k.inst('vent', KEEL.on(-PI / 2, z, 0), lod=1)
    for z in (-11, 3): lamp(KEEL.on(-PI / 2, z, 0))
    # landing gear
    for s in (1, -1):
        for z in (-9, 2):
            p = hp(z, side(-1.2, s)); q = A([2.6 * s, -5.6, z + 0.6])
            k.beam('frame', p + (0, 0.3, 0), q, 0.4, 0.5); k.beam('bare', p + (0, 0.4, -1.6), q, 0.18)
            piston(k, p + (0, 0.1, 0.5), q + (0, 0.2, 0.3), 0.14, 'frame', 'chrome', n=8)
            k.ext('hull2', [(-1.2, -0.4), (1.0, -0.4), (1.4, -0.1), (0.8, 0.1), (-1.0, 0.1)], 1.1, q, plane='zy', b=0.06)
            k.box('frame', p, (0.9, 0.6, 1.0), b=0.08)
    # running lights
    for i in range(18):
        s = 1 if i % 2 else -1; z = rng.uniform(-15, 4.5); a = side(rng.uniform(-1.3, 1.1), s)
        if near_mount(hp(z, a), 1.3) or wound(hp(z, a)) < 1.2: continue
        k.inst('slamp', HULL.on(a, z, 0.1), seed=k.r())
    for s in (1, -1):
        for z in (-15, -8.5, -2.5, 4.2): lamp(HULL.on(side(0.05 if s > 0 else -0.3, s), z + (0.7 if s < 0 else 0), 0.1))
        k.inst('rcs', HULL.on(side(0.85, s), -16.5, 0.05)); k.inst('rcs', HULL.on(side(-0.3, s), 4.6, 0.1))

    # ---------------------------------------------------------- pad arms
    for p, n, c, d, sc, z, aa in mounts:
        k.inst('pad', onto(c, d) @ S(sc), seed=k.r())
        back = c - d * 0.95 * sc; elbow = (p + back) / 2 + A([0, 0.5, -1.2])
        k.lathe('hull2', [(1.0 * sc, -0.5), (1.0 * sc, 0.2), (0.75 * sc, 0.5), (0.5 * sc, 0.6)], p, n, n=14)
        k.beam('frame', p, elbow, 0.55 * sc, 0.75 * sc, bev=0.06)
        k.beam('hull', elbow, back, 0.45 * sc, 0.6 * sc, bev=0.05)
        ax = norm(np.cross(elbow - p, back - elbow))
        joint(k, elbow, ax, 0.5 * sc, 0.8 * sc, 'frame', 'bare', n=12)
        piston(k, p + (0, 0, 1.7), back, 0.13, 'frame', 'chrome', n=8)
        k.cyl('bare', p + (0, -0.6, -2.0), elbow, 0.09, n=6, caps=False)
        for o in (-1, 1): k.tube('rubber' if o > 0 else 'copper', sag(p + ax * 0.4 * o, back + ax * 0.3 * o, 0.5, 8), 0.08, n=5, lod=1)

# ------------------------------------------------------------------ forward hull
def facet(pts, ch=CABIN, gain=0.6, seed=0.0):
    """One flat pane in a heavy frame. pts counter-clockwise seen from outside."""
    P = A(pts); n = norm(np.cross(P[1] - P[0], P[2] - P[0]))
    Q = P - n * 0.05
    k.glow(grid(np.array([[Q[0], Q[1]], [Q[3], Q[2]]]), uv=np.array([[[0, 0], [1, 0]], [[0, 1], [1, 1]]], float)), ch, gain, seed=seed)


def beam_ring(pts, w=0.14, d=0.16, mat='frame', closed=True, up=(0, 1, 0)):
    P = A(pts)
    for i in range(len(P) if closed else len(P) - 1):
        a, b = P[i], P[(i + 1) % len(P)]; e = norm(b - a) * w * 0.4
        k.beam(mat, a - e, b + e, w, d, bev=0.02, up=up)


with k.group('hull'):
    # A deep, blunt, armoured prow. The cab sits high on its back.
    def prow(P, a, z):
        x, y = P[..., 0], P[..., 1]
        # hard chine and a keel
        s_ = np.sin(a); w = 1 + 0.08 * np.exp(-((s_ - 0.1) / 0.25) ** 2) - 0.18 * ss(-0.3, -1, s_)
        return np.stack([x * w, y, P[..., 2]], -1)
    NOSE = Hull([(9.4, 2.4, -2.3, 1.8), (11.2, 3.1, -3.1, 1.9), (14, 3.0, -3.0, 1.75), (16.5, 2.45, -2.6, 1.3), (18.4, 1.75, -2.0, 0.7), (19.7, 1.1, -1.5, 0.2), (20.3, 0.7, -1.2, -0.1)], p=4.2, warp=prow)
    k.solid('hull2', NOSE, nu=24, nv=18, caps=True, dens=0.8, field=greeble(41, 1.2, 0.05, 5, 0.07), tag='plate')
    seed = 2000
    for s in (1, -1):
        for j, (a0, a1) in enumerate([(-1.5, -0.95), (-0.93, -0.45), (-0.43, 0.05), (0.07, 0.6), (0.62, 0.95)]):
            z = 9.8 + rng.uniform(0, 0.8)
            while z < 19.2:
                L = rng.choice([1.6, 2.2, 2.8, 3.4]); z1 = min(z + L, 19.8); seed += 1
                b0, b1 = sorted((side(a0, s), side(a1, s)))
                if j == 2 and 15.6 < z < 17.5 or (j == 1 and s < 0 and 12 < z < 14):
                    z1 = min(z1, z + 1.8); gills(NOSE, b0 + 0.05, b1 - 0.05, z, z1 - 0.1, int((z1 - z) / 0.22), 0.18)
                else:
                    plate(rng.choice(PAINT), NOSE, b0, b1, z - 0.15, z1, th=rng.choice([0.12, 0.16, 0.2]), off=-0.06, seed=seed, nu=4, nv=3,
                          shape=rng.choice([None, None, cut(0.25, 0, 0, 0.25), cut(0, 0.2, 0.2, 0)]), lift=lambda s_, t: 0.12 * (1 - t))
                z = z1
    # blunt ram cap and sensor slits
    k.ext('frame', [(-0.7, -1.25), (0.7, -1.25), (0.85, -0.65), (0.6, -0.05), (-0.6, -0.05), (-0.85, -0.65)], 0.4, (0, 0, 20.25), b=0.08)
    k.lathe('hull2', [(0.42, 0), (0.42, 0.15), (0.32, 0.25), (0.26, 0.15)], (0, -0.65, 20.42), (0, 0, 1), n=14)
    k.lens((0, -0.65, 20.58), (0, 0, 1), 0.26, LAMP, n=12, gain=0.5)
    for i in range(8):
        with k.at(m=T(0, -0.65, 20.45) @ R(roll=i * TAU / 8)): k.box('frame', (0.5, 0, 0), (0.16, 0.06, 0.2), b=0, lod=1)
    for s in (1, -1):
        lamp(onto((0.62 * s, -0.3, 20.45), (0, 0, 1)), 'rlamp', 1.2, seed=0.3)
    # chin: a keel of machinery slung under the prow
    CHIN = Hull([(11.0, 1.1, -3.9, -2.6), (14, 1.3, -4.0, -2.5), (16.8, 1.0, -3.3, -2.0), (18.8, 0.5, -2.3, -1.5)], p=4)
    k.solid('frame', CHIN, nu=12, nv=8, caps=True, dens=0.7, field=greeble(42, 0.9, 0.05, 4, 0.06))
    for s in (1, -1):
        b0, b1 = sorted((side(-0.6, s), side(0.5, s))); gills(CHIN, b0, b1, 12.0, 16.0, 12, 0.25)
        k.tube('pipe', [CHIN.at(side(-1.0, s), z, 0.12)[0] for z in np.linspace(11.2, 18, 8)], 0.12, n=8)
        lamp(CHIN.on(side(-0.9, s), 17.2, 0.05), 'lamp', 1.4)
    k.lathe('hull2', [(0.7, -0.3), (0.7, 0.1), (0.5, 0.4), (0, 0.5)], (0, -3.95, 13.5), (0, -1, 0), n=14)

    # ---- cab: a heavy armoured pod with one band of deep-set panes under an overhanging brow
    CAB = Hull([(9.4, 1.6, 1.2, 2.7), (10.8, 2.45, 1.0, 3.45), (12.6, 2.6, 1.0, 3.55), (13.6, 2.55, 1.0, 3.5)], p=3.6)
    k.solid('hull', CAB, nu=20, nv=8, caps=True, field=greeble(43, 1.0, 0.05, 4, 0.07), tag='plate')
    for s in (1, -1):
        for i, (z0, z1) in enumerate(((9.9, 11.7), (11.6, 13.5))):
            b0, b1 = sorted((side(1.0, s), side(1.55, s))); plate(rng.choice(PAINT), CAB, b0, b1, z0, z1, th=0.14, off=-0.04, seed=3000 + i + s * 5, nu=3, nv=3, lift=lambda s_, t: 0.1 * (1 - t))
            b0, b1 = sorted((side(0.25, s), side(0.95, s))); plate(rng.choice(PAINT), CAB, b0, b1, z0, z1 - 0.2, th=0.14, off=-0.04, seed=3100 + i + s * 5, nu=4, nv=3, lift=lambda s_, t: 0.1 * (1 - t))
    def arc(w, y, z0, z1, nose=0.1):
        xs = [(1.0, 0.0), (0.97, 0.38), (0.84, 0.72), (0.56, 0.95), (0.22, 1.0 + nose * 0.8)]
        half = [(w * a, y, z0 + (z1 - z0) * b) for a, b in xs]
        return [A(p) for p in half] + [A((-p[0], p[1], p[2])) for p in half[::-1]]
    R0 = arc(2.25, 2.0, 13.4, 16.1); R1 = arc(2.05, 2.72, 13.4, 15.55); R2 = arc(2.3, 2.85, 13.3, 16.0); R3 = arc(1.75, 3.4, 13.3, 15.2)
    def slab(q, mat='hull2'):
        P = A(q); k.add(mat, grid(np.array([[P[0], P[1]], [P[3], P[2]]])), tag='plate')
    for i in range(len(R0) - 1):
        q = [R0[i + 1], R0[i], R1[i], R1[i + 1]]
        if i in (0, 8): slab(q)
        else: facet(q, CABIN, 1.0, seed=i / 10)
        slab([R1[i + 1], R1[i], R2[i], R2[i + 1]], 'frame')   # underside of the brow
        slab([R2[i + 1], R2[i], R3[i], R3[i + 1]], 'hull' if i % 3 else 'hull2')
    for R_, w in ((R0, 0.24), (R1, 0.16), (R2, 0.22), (R3, 0.16)): beam_ring(R_, w, w * 1.2, closed=False)
    for i in range(len(R0)):
        up = (0, 0, 1) if i in (0, 9) else (1, 0, 0)
        k.beam('frame', R0[i], R1[i], 0.26 if i in (1, 3, 6, 8) else 0.16, 0.24, bev=0.03, up=up)
        k.beam('frame', R2[i], R3[i], 0.14, 0.14, bev=0.02, up=up, lod=1)
    # roof and sill
    roof = [(p[0], p[2]) for p in R3]
    k.ext('hull2', roof, 0.3, (0, 3.42, 0), plane='xz', b=0.08, tag='plate')
    k.ext('hull', [(x * 0.7, 13.2 + (z - 13.3) * 0.75) for x, z in roof], 0.22, (0, 3.62, 0), plane='xz', b=0.06, tag='plate')
    k.ext('hull', [(p[0] * 1.12, 12.9 + (p[2] - 13.4) * 1.12) for p in R0], 0.8, (0, 1.58, 0), plane='xz', b=0.12, tag='plate')
    k.ext('frame', [(p[0] * 1.05, 13.2 + (p[2] - 13.4) * 1.05) for p in R0], 0.12, (0, 1.98, 0), plane='xz', b=0.03)
    for s in (1, -1):
        # armoured cheeks guard the glass
        with k.at(m=T(2.45 * s, 2.3, 13.9) @ S(s, 1, 1)):
            k.ext('hull3' if s > 0 else 'hull', [(-1.2, -0.7), (1.3, -0.6), (1.6, -0.3), (0.6, 0.1), (0.3, 0.75), (-1.2, 0.9)], 0.4, plane='zy', b=0.08, tag='plate')
            k.ext('hull2', [(-0.9, -0.5), (0.9, -0.45), (1.0, -0.3), (0.2, 0.0), (-0.9, 0.2)], 0.14, (0.25, 0, 0), plane='zy', b=0.04)
            k.inst('slamp', onto((0.33, -0.25, 0.1), (1, 0, 0)), seed=0.2)
        lamp(onto((1.0 * s, 3.55, 14.2), (0, 1, 0.3)), 'rlamp', 1.2, seed=0.6)
        k.inst('port', CAB.on(side(0.6, s), 11.0, 0.1) @ S(1.2), seed=k.r())
        k.inst('vent', CAB.on(side(1.25, s), 12.4, 0.12) @ S(0.8), lod=1)

    # foredeck ahead of the glass: overlapping armour either side of a raised keel
    DECK = Hull([(14.5, 2.55, 0.5, 1.95), (16.8, 2.15, 0.3, 1.75), (18.5, 1.55, 0.0, 1.05), (20.0, 0.85, -0.5, 0.35)], p=4.0)
    k.solid('hull2', DECK, nu=16, nv=10, caps=True, field=greeble(45, 1.0, 0.05, 4, 0.07), tag='plate')
    for s in (1, -1):
        for i, (z0, z1) in enumerate(((16.6, 17.7), (17.6, 18.6), (18.5, 19.4), (19.3, 20.0))):
            b0, b1 = sorted((side(0.5, s), side(1.3, s)))
            plate(['hull', 'hull2', 'hull3', 'hull'][(i + (s > 0) * 2) % 4], DECK, b0, b1, z0, z1, th=0.13, off=-0.04, seed=3200 + i + s * 7, nu=4, nv=2, lift=lambda s_, t: 0.12 * (1 - t), shape=cut(0, 0.2, 0.2, 0) if i == 1 else None)
        k.tube('pipe' if s > 0 else 'copper', [DECK.at(side(1.33, s), z, 0.08)[0] for z in np.linspace(16.4, 19.8, 8)], 0.06, n=6)
        k.inst('slamp', DECK.on(side(0.75, s), 18.9, 0.14), seed=k.r())
        k.inst('slamp', NOSE.on(side(-0.2, s), 17.4, 0.16), seed=k.r()); k.inst('slamp', NOSE.on(side(-1.2, s), 15.0, 0.16), seed=k.r())
        k.inst('slamp', NOSE.on(side(0.3, s), 15.2, 0.16), seed=k.r())
    for i, (z0, z1) in enumerate(((16.5, 17.6), (17.5, 18.5), (18.4, 19.3), (19.2, 20.0))):
        plate('hull2' if i % 2 else 'frame', DECK, 1.38, PI - 1.38, z0, z1, th=0.22, off=0.0, seed=3250 + i, nu=3, nv=2, lift=lambda s_, t: 0.14 * (1 - t), shape=taper(1, 0.8))
    k.inst('hatch', DECK.on(0.95, 17.2, 0.12) @ S(0.7)); k.inst('jbox', DECK.on(PI - 0.95, 18.0, 0.12) @ S(0.7), seed=0.4)
    k.inst('vent', DECK.on(0.95, 18.1, 0.12) @ S(0.6), lod=1)

    # cheek pods with searchlights; the port one carries extra sensor gear
    for s in (1, -1):
        with k.at(m=T(3.15 * s, -1.0, 0) @ S(s, 1, 1)):
            CH = Hull([(8.8, 0.8, -1.1, 1.1), (10.8, 1.15, -1.4, 1.3), (14.5, 1.05, -1.2, 1.05), (16.0, 0.8, -0.85, 0.65), (16.6, 0.62, -0.65, 0.45)], p=4.0)
            k.solid('hull3' if s > 0 else 'hull', CH, nu=14, nv=10, caps=True, field=greeble(50 + s, 1.0, 0.05, 4, 0.07), tag='plate')
            for i, (z0, z1) in enumerate(((9.4, 11.4), (11.5, 13.4), (13.5, 15.6))):
                plate(rng.choice(PAINT), CH, 0.55, 1.3, z0 - 0.2, z1, th=0.14, off=-0.04, seed=3300 + i + s * 9, nu=4, nv=2, lift=lambda s_, t: 0.12 * (1 - t))
                plate(rng.choice(PAINT), CH, 1.35, 2.3, z0 + 0.3, z1 + 0.4, th=0.12, off=-0.04, seed=3350 + i + s * 9, nu=4, nv=2, lift=lambda s_, t: 0.1 * (1 - t))
                if i == 1: gills(CH, -0.7, 0.45, z0, z1, 9, 0.22)
                else:
                    plate(rng.choice(PAINT), CH, -0.5, 0.45, z0 + 0.1, z1 + 0.1, th=0.14, off=-0.04, seed=3400 + i + s * 9, nu=4, nv=2, lift=lambda s_, t: 0.12 * (1 - t), shape=cut(0.2, 0, 0, 0.2))
                    plate(rng.choice(PAINT), CH, -1.7, -0.55, z0 + 0.3, z1 + 0.2, th=0.12, off=-0.04, seed=3450 + i + s * 9, nu=4, nv=2, lift=lambda s_, t: 0.1 * (1 - t))
            k.inst('jbox', CH.on(0.9, 12.4, 0.12) @ S(0.8), seed=k.r()); k.inst('slamp', CH.on(-0.1, 14.6, 0.14), seed=k.r())
            k.lathe('frame', [(0.6, -0.2), (0.6, 0.25), (0.52, 0.38), (0.4, 0.38), (0.36, 0.15)], (0, -0.1, 16.5), (0, 0, 1), n=16)
            k.lens((0, -0.1, 16.7), (0, 0, 1), 0.36, WHITE, n=14, gain=0.8)
            for i in range(3): k.box('frame', (0, -0.3 + i * 0.2, 16.9), (0.85, 0.04, 0.04), b=0, lod=1)
            k.tube('pipe', [CH.at(0.5, z, 0.16)[0] for z in np.linspace(9.3, 15.5, 8)], 0.09, n=6)
            k.tube('copper', [CH.at(-0.8, z, 0.14)[0] for z in np.linspace(9.5, 15, 8)], 0.06, n=6)
            if s < 0:
                k.box('olive', (1.2, -0.5, 14.4), (0.5, 0.7, 1.8), b=0.06)
                for i in range(3): k.cyl('frame', (1.25, -0.7 + i * 0.22, 15.2), (1.25, -0.7 + i * 0.22, 15.8 + i * 0.3), 0.08, n=6)
            else:
                k.lathe('bare', [(0, 0), (0.3, 0.1), (0.35, 0.4), (0.35, 2.0), (0.2, 2.3), (0, 2.3)], (1.0, -0.9, 10.5), (0, 0, 1), n=10)
        lamps.append([3.15 * s, -1.1, 17.3, 2.0, WHITE])
        lamp(onto((3.75 * s, -0.3, 15.9), (0.6 * s, 0.3, 0.7)))
        lamp(NOSE.on(side(-0.6, s), 17.6, 0.12)); lamp(NOSE.on(side(0.3, s), 18.6, 0.12), 'rlamp', 1.2, seed=0.1)
        # prongs and whiskers
        k.cyl('frame', (1.15 * s, -1.3, 18.6), (1.15 * s, -1.32, 20.0), 0.22, 0.17, n=8)
        k.cyl('bare', (1.15 * s, -1.3, 19.9), (1.15 * s, -1.4, 21.3 if s > 0 else 20.8), 0.1, 0.04, n=6, caps=False)
        for x, y, z, L in ((1.9, -0.3, 17.6, 2.2), (0.5, -2.8, 17.2, 2.4 if s > 0 else 1.5), (2.1, 1.0, 16.6, 1.8)):
            k.cyl('frame', (x * s, y, z - 0.3), (x * s, y, z + 0.4), 0.1, n=6); k.cyl('bare', (x * s, y, z), (x * 1.1 * s, y - 0.1, z + L), 0.045, 0.012, n=4, caps=False)
        k.tube('bare', [(1.5 * s, 3.35, 10.8), (1.5 * s, 3.75, 11.1), (1.5 * s, 3.75, 12.8), (1.5 * s, 3.35, 13.1)], 0.04, n=4, lod=1)
    mast(1.0, 3.35, 11.4, 1.6, 0.3); mast(-0.9, 3.4, 12.2, 1.1, -0.3, 2, False)
    k.mark('nose', (0, -0.5, 20)); k.mark('cockpit', (0, 2.1, 14.5))

# plated surfaces take the tiling hull detail at runtime (aux.z); aux.y shifts it per plate
for p in k.parts:
    if p.kind == 'surf' and p.tag == 'plate': p.aux = (0, int(p.seed * 255), 127, 0)

VIEWS = {'a': (0.8, 0.35, 0.8), 'b': (-0.8, 0.4, -0.6), 'c': ((0.7, 0.3, 1), (0, 0.5, 14), 22), 'd': ((1, 0.5, 0.2), (2, 1, -3), 26), 'e': (0.5, -0.6, 0.6), 'f': (0.01, 1, 0), 'g': ((0.15, 0.1, 1), (0, 0, 10), 30), 'h': ((1, 0.1, 0.1), (0, 0, 13), 24)}
common.draft(ARGS, k, MATS, VIEWS, (0, 0, 0), 62, emit=(0.2, 0.6, 1, 4))

import bake, bl
bl.reset()


SEG7 = {'0': 'abcdef', '3': 'abcdg'}


def stencil(txt, u, v):
    """Blocky seven-segment hull numerals."""
    i = np.clip((u * len(txt)).astype(int), 0, len(txt) - 1); x = (u * len(txt) - i - 0.15) / 0.7; y = v
    w = 0.2; inx = (x > 0) & (x < 1)
    seg = {'a': y > 1 - w * 0.8, 'g': np.abs(y - 0.5) < w * 0.4, 'd': y < w * 0.8, 'f': (x < w) & (y > 0.5), 'b': (x > 1 - w) & (y > 0.5), 'e': (x < w) & (y < 0.5), 'c': (x > 1 - w) & (y < 0.5)}
    out = np.zeros(len(u), bool)
    for j, ch in enumerate(txt):
        for s in SEG7[ch]: out |= (i == j) & seg[s]
    return (out & inx).astype(np.float32)


def zones(G, o):
    P, N = G['P'], G['N']; hull = G['group'] == 'hull'; n = o['n']
    # scorching around the wounds
    for z, a, r in WOUNDS:
        t = surf.soot(G, o, hp(z, a), r * 2.0, 1.0)
    # exhaust soot
    t = surf.ss(-15, -20, P[:, 2]) * hull * (0.5 + 0.7 * n['mid'])
    o['col'] = surf.mixc(o['col'], surf.lin('#1a1918'), np.clip(t, 0, 0.8)); o['rough'] = surf.mix(o['rough'], 0.75, np.clip(t, 0, 1))
    # grime gathers low on the hull, and long rain streaks run down the flanks
    low = surf.ss(0, -4.5, P[:, 1]) * hull
    o['col'] = o['col'] * (1 - 0.35 * low * (0.6 + 0.8 * n['broad']))[:, None]
    st = surf.ss(0.2, 1.8, n['scan']['streak']) * (1 - np.abs(N[:, 1])) * hull
    o['col'] = surf.mixc(o['col'], o['col'] * np.array([0.62, 0.5, 0.42], np.float32), st * 0.7); o['rough'] = surf.mix(o['rough'], 0.7, st * 0.5)
    # broad stains of soot and damp break up the plating across its seams
    bl_ = surf.ss(0.5, 0.68, bake.fbm(P, (3.0, 2.0, 6.0), 4, 0.55, 93)) * hull
    o['col'] = o['col'] * (1 - 0.4 * bl_)[:, None]; o['rough'] = surf.mix(o['rough'], 0.3, bl_ * 0.5)
    # heat tint around each pad mount
    for p, *_ in mounts:
        d = np.linalg.norm(P - p.astype(np.float32), axis=1); t = surf.ss(2.2, 0.6, d) * hull * 0.5
        o['col'] = o['col'] * surf.mixc(np.ones(3, np.float32), np.array([0.8, 0.85, 1.1], np.float32), t)
    # faded hull number bars on the nose flanks
    for s in (1, -1):
        u = (P[:, 2] - 11.6) * -s + (0 if s < 0 else 2.4); v = (P[:, 1] - 0.55) / 0.8
        m = hull & (P[:, 0] * s > 2.2) & (P[:, 0] * s < 3.6) & (v > 0) & (v < 1) & (u > 0) & (u < 2.4) & (G['tag'] == 'plate')
        ink = stencil('03', u / 2.4, v) * m
        o['col'] = surf.mixc(o['col'], surf.lin('#a8a498'), ink * surf.ss(1.2, -0.2, n['scan']['chip']) * 0.75)


B = common.cached('neb', k, ARGS.size, lambda: bake.bake(k, MATS, ARGS.size, ao=(3.0, 0.35), rays=24, shade=lambda G: surf.shade(G, 3.0, wear=1.1, grime=1.2, streak=1.2, zones=zones, dust=0.2, dust_col='#55534e', ao_floor=0.12, scan=dict(base='green_metal_rust', chip='rusty_metal_04', rust='Metal064', streak='rusty_metal_03', tile=5.0))))
if ARGS.preview:
    bl.show(k, MATS, B, emit=(0.2, 0.6, 1, 4)); bl.preview(ARGS.preview, {v: VIEWS[v] for v in ARGS.views.split(',')}, (0, 0, 0), 62, samples=24)
    bl.reset()

bake.save_maps(B, 'neb', orm=1536, q=(82, 80, 82))
out = bake.Out({'marks': k.marks, 'pads': pads, 'scales': scales, 'lamps': lamps})
common.export(k, out, {'hull': dict(mid=1.6, tris=34000, error=0.03)})
# a coarse stand-in for shadows and the lowest tier
m, _ = common.far_lod(k, B, out, 'hull', 'far', voxel=0.3, tris=5000, size=512, tex='neb_far', reach=(0.8, 1.5), glow_fill=(0.05, 0.1, 0.2))
out.write(f'{bake.OUT}/neb.glb', posBits=14, uvBits=13)
