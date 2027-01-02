"""The Sentinel. Head about 2.5 m across, faces +Z, origin at the head centre.
blender -b --python tests/the-matrix/machines/build_sentinel.py -- [--draft] [--preview /tmp/s] [--size 2048]"""
import sys, os, math, argparse, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import numpy as np
from kit import *
from parts import *
import surf

ap = argparse.ArgumentParser(); ap.add_argument('--draft', action='store_true'); ap.add_argument('--preview'); ap.add_argument('--size', type=int, default=2048)
ap.add_argument('--views', default='a,b,c,d'); ap.add_argument('--hi', action='store_true')
ARGS = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

MATS = dict(surf.MACHINE)
MATS['shell'] = surf.M('#3a3d42', 0.32, 1.0, 0.7, '#9a9ea4', oil=0.9, var=0.14, tint='#463c34')
MATS['shell2'] = surf.M('#303338', 0.38, 1.0, 0.6, '#8c9096', oil=0.8, var=0.16)
MATS['shell3'] = surf.M('#3e3a37', 0.38, 1.0, 0.7, '#9c9a98', oil=0.7, rust=0.06, var=0.14)
MATS['mask'] = surf.M('#34302d', 0.4, 1.0, 0.5, '#8a8078', oil=0.6, var=0.1, tint='#44362a')
MATS['cowl'] = surf.M('#2e3136', 0.28, 1.0, 0.6, '#90949a', oil=0.9, var=0.1)
MATS['steel'] = surf.M('#62666c', 0.32, 1.0, 0.5, '#b0b4b8', oil=0.5)
MATS['bronze'] = surf.M('#6a5038', 0.4, 1.0, 0.6, '#b08a60', oil=0.5)
MATS['seg'] = surf.M('#3e4247', 0.33, 1.0, 0.8, '#a4a8ae', oil=0.7, var=0.05)

k = Kit('sentinel', seed=1999, unit=0.012, res=0.007, sculpt=not ARGS.draft or ARGS.hi)
PI = math.pi

# ------------------------------------------------------------------ forms
def warp(P, a, z):
    # a keel along the back, squared shoulders and a tucked belly
    x, y = P[..., 0], P[..., 1]
    keel = 0.07 * np.exp(-(x / 0.3) ** 2) * ss(0.2, 0.6, y)
    tuck = 1 - 0.18 * ss(-0.1, -0.6, y)
    return np.stack([x * tuck, y + keel, P[..., 2]], -1)

HEAD = Hull([(-1.6, 0.40, -0.26, 0.34, 2.2), (-1.3, 0.70, -0.42, 0.56, 2.4), (-0.85, 0.98, -0.52, 0.74, 2.6), (-0.3, 1.14, -0.56, 0.84, 2.8),
             (0.25, 1.16, -0.54, 0.80, 2.8), (0.65, 1.06, -0.48, 0.68, 2.7), (0.92, 0.84, -0.40, 0.56, 2.5), (1.08, 0.55, -0.28, 0.42, 2.3), (1.15, 0.15, -0.08, 0.2, 2.0)], warp=warp)
CORE = Hull([(z * (0.97 if z < 0 else 0.9), w * 0.88, y0 * 0.92, y1 * 0.88, p) for z, w, y0, y1, p, _ in HEAD.K], warp=warp)

# thorax hangs below, leaning forward toward the emitter
THX = [((0, -0.3, -0.4), 0.66, 0.74), ((0, -0.62, -0.22), 0.76, 0.8), ((0, -0.92, -0.02), 0.68, 0.7), ((0, -1.16, 0.16), 0.48, 0.5), ((0, -1.34, 0.3), 0.24, 0.24)]


def thorax_surf(scale=1.0):
    C = spline([c for c, _, _ in THX], 40); q = np.linspace(0, 4, 40)
    W = interp([(i, w) for i, (_, w, _) in enumerate(THX)], q)[:, 0] * scale; D = interp([(i, d) for i, (_, _, d) in enumerate(THX)], q)[:, 0] * scale
    t = norm(np.gradient(C, axis=0)); X = np.tile([1.0, 0, 0], (40, 1)); Y = norm(np.cross(t, X))
    def f(u, v):
        i = np.clip(v, 0, 1) * 39; i0 = np.minimum(i.astype(int), 38); s = (i - i0)[..., None]
        g = lambda Q: Q[i0] * (1 - s) + Q[i0 + 1] * s
        w = W[i0] * (1 - s[..., 0]) + W[i0 + 1] * s[..., 0]; d = D[i0] * (1 - s[..., 0]) + D[i0 + 1] * s[..., 0]
        return g(C) + g(X) * (np.cos(u) * w)[..., None] + g(Y) * (np.sin(u) * d)[..., None]
    S_ = Surf(f, eps=3e-3)
    p, n = S_.at(0.3, 0.5)
    if n @ (p - C[20]) < 0: S_.flip = True
    return S_, C, Y


def armour(seed, nu=2, nv=2, extra=None, w=0.012):
    return fields(seams(nu, nv, w, 0.01, jitter=0.25, seed=seed), rivets(0.09, 0.013, 0.007, 0.035, 'tb' if seed % 2 else 'lr'),
                  dents(4, 0.12, 0.012, seed), hammer(0.0025, 0.12, seed), extra)


def swept(back=0.6, front=0.85, skew=0.0):
    """Outline of a swept scale: narrow and pointed behind, broad in front."""
    def f(t):
        w = back + (1 - back) * math.sin(min(1, t / 0.6) * PI / 2) if t < 0.6 else 1 - (1 - front) * ((t - 0.6) / 0.4) ** 2
        c = 0.5 + skew * (t - 0.5); return c - w / 2, c + w / 2
    return f


# ------------------------------------------------------------------ face
# A broad, shallow mask carries the eyes. Depth of its surface at (x, y).
def face_z(x, y):
    x = np.asarray(x, float); y = np.asarray(y, float)
    return 1.24 - 0.42 * (x / 1.05) ** 2 - 0.75 * (y + 0.04) ** 2


FACE = Surf(lambda u, v: np.stack(np.broadcast_arrays(u, v, face_z(u, v)), -1), eps=2e-3)


def socket_eye(name, r, rings=2, n=20, gain=1.0, wide=1.0, rim='steel'):
    """An eye sunk in the mask: concentric collars stepping down to a deep lens."""
    with k.proto(name):
        o = 1.0 + 0.55 * wide * (0.6 + 0.4 * rings)
        prof = [(r * o * 1.02, -r * 1.6), (r * o * 1.05, -r * 0.1), (r * o, r * 0.22), (r * (o - 0.12), r * 0.34)]
        if rings > 1:
            m_ = (o + 1.1) / 2 + 0.05
            prof += [(r * (m_ + 0.12), r * 0.34), (r * (m_ + 0.06), r * 0.16), (r * (m_ - 0.02), r * 0.16), (r * (m_ - 0.06), r * 0.3), (r * (m_ - 0.16), r * 0.3)]
        prof += [(r * 1.16, r * 0.22), (r * 1.06, r * 0.08), (r * 1.0, -r * 0.3)]
        k.lathe('iron', prof, axis=(0, 0, 1), n=n, rnd=r * 0.04, hard=50)
        k.lathe(rim, [(r * 1.2, r * 0.2), (r * 1.17, r * 0.27), (r * 1.1, r * 0.27), (r * 1.05, r * 0.12)], axis=(0, 0, 1), n=n, rnd=0, lod=1)
        if rings > 2:
            for i in range(12):
                a = i * TAU / 12
                k.box('core', (math.cos(a) * r * (o - 0.2), math.sin(a) * r * (o - 0.2), r * 0.34), (r * 0.16, r * 0.07, r * 0.06), b=0, roll=a, lod=1)
        k.lens((0, 0, -r * 0.22), (0, 0, 1), r * 1.04, 0, n=n, dome=0.3, gain=gain)


# ------------------------------------------------------------------ prototypes
ER = {'eyeL': 0.125, 'eyeM': 0.095, 'eyeS': 0.07, 'eyeT': 0.04}
socket_eye('eyeL', ER['eyeL'], 3, 28, 1.0, 0.7, 'bronze')
socket_eye('eyeM', ER['eyeM'], 2, 20, 1.0, 0.65)
socket_eye('eyeS', ER['eyeS'], 1, 16, 0.95, 0.8)
socket_eye('eyeT', ER['eyeT'], 1, 10, 0.9, 0.6)
with k.proto('socket'):
    k.lathe('iron', [(0.2, -0.3), (0.27, -0.22), (0.28, -0.06), (0.25, 0.0), (0.26, 0.06), (0.22, 0.12), (0.16, 0.1)], axis=(0, 0, 1), n=12)
    for i in range(3):
        with k.at(roll=i * TAU / 3 + 0.4): k.box('steel', (0.27, 0, -0.12), (0.06, 0.09, 0.18), b=0, lod=1)

eyes, roots = [], []


def put_eye(kind, x, y, s=1.0, push=0.0, gain=None):
    z = float(face_z(x, y)); e = 0.05
    n = norm([-(face_z(x + e, y) - face_z(x - e, y)) / (2 * e), -(face_z(x, y + e) - face_z(x, y - e)) / (2 * e), 1.0])
    n = norm(n * 0.8 + A([0, 0, 0.3]))
    r = ER[kind] * s; c = A([x, y, z]) + n * (0.035 + push)
    kw = {} if gain is None else {'gain': gain}
    k.inst(kind, frame(c, n) @ S(s), seed=k.r(), **kw)
    eyes.append([round(float(v), 3) for v in (*(c + n * r * 0.2), r, *n)])
    return c, n


with k.group('head'):
    # ---------------------------------------------------------- core
    k.solid('core', CORE, nu=28, nv=16, caps=True, dens=0.55, field=fields(ribs(30, 0.02, 'y', sharp=0.8), greeble(3, 0.22, 0.015, 5)))
    clutter(k, CORE, (-1.2, 1.4), (-1.3, 0.6), 40, 0.11)
    clutter(k, CORE, (PI - 1.4, PI + 1.2), (-1.3, 0.6), 40, 0.11)
    # exposed frame hoops in the trenches
    for z in (-1.05, -0.45, 0.15):
        k.tube('iron', [CORE.at(a, z, 0.03)[0] for a in np.linspace(-0.9, PI + 0.9, 22)], 0.03, n=6, dens=0.6)

    # ---------------------------------------------------------- carapace
    # Two great swept wing cases over the back, split by an open spine trench.
    for s in (1, -1):
        side = lambda a, s=s: a if s > 0 else PI - a
        dz = 0.0 if s > 0 else 0.07
        rows = [  # z0, z1, a_in, a_out, lift, mat
            (-1.62, -0.85, 1.42, 0.55, 0.16, 'shell2'),
            (-1.05, -0.15, 1.45, 0.42, 0.13, 'shell'),
            (-0.38, 0.5, 1.47, 0.5, 0.10, 'shell3' if s > 0 else 'shell'),
            (0.3, 0.95, 1.5, 0.62, 0.07, 'shell2' if s > 0 else 'shell'),
        ]
        for i, (z0, z1, ai, ao, lf, mat) in enumerate(rows):
            ex = [vent((0.25, 0.3, 0.75, 0.7), 7, 0.018), greeble(11 + s, 0.25, 0.012, 3), pad((0.2, 0.25, 0.8, 0.75), 0.014, 0.05, groove=0.008), ribs(6, 0.01, 'x', (0.2, 0.2, 0.8, 0.6))][(i + (s > 0)) % 4]
            k.plate(mat, HEAD, side(ai), side(ao + (0.06 if s < 0 else 0)), z0 + dz, z1 + dz * 0.5, off=0.03 + 0.012 * i, th=0.055, nu=10, nv=8,
                    shape=lambda t: (0.0 + 0.1 * (1 - t) ** 2, 0.55 + 0.45 * math.sin(min(1, t / 0.7) * PI / 2) - 0.2 * max(0, t - 0.75) / 0.25),
                    lift=lambda s_, t, lf=lf: lf * (1 - t) ** 2 * (0.6 + 0.6 * s_) + 0.03 * np.exp(-((s_ - 0.45) / 0.1) ** 2), bulge=0.02, field=armour(i * 2 + (s > 0), 2, 3, ex), back=True)
        # a second, smaller layer riding on the cases
        k.plate('shell3' if s < 0 else 'iron', HEAD, side(1.3), side(0.85), -0.75 + dz, -0.25 + dz, off=0.13, th=0.03, nu=6, nv=5, shape=swept(0.4, 0.7),
                lift=lambda s_, t: 0.08 * (1 - t) ** 2, field=armour(30 + s, 1, 2, vent((0.3, 0.35, 0.7, 0.8), 5, 0.012)))
        # flank scales below an open trench
        for j, (z0, z1, a0, a1) in enumerate([(-1.4, -0.8, -0.7, 0.2), (-0.95, -0.3, -0.85, 0.22), (-0.45, 0.2, -0.75, 0.25), (0.08, 0.6, -0.6, 0.2)]):
            if s < 0: z0 += 0.08; z1 += 0.05; a1 -= 0.06
            ex = ribs(8, 0.014, 'y', (0.2, 0.25, 0.8, 0.8)) if (j + (s > 0)) % 2 else greeble(10 + j + s, 0.2, 0.012, 3)
            k.plate(['shell2', 'shell', 'shell3' if s > 0 else 'shell2', 'shell'][j], HEAD, side(a0), side(a1), z0, z1, off=0.0, th=0.05, nu=8, nv=6, shape=swept(0.45, 0.8, 0.1),
                    lift=lambda s_, t: 0.1 * (1 - t) ** 1.5, bulge=0.025, field=armour(20 + j * 3 + s, 1, 2, ex), back=True)
        # cabling and rams in the trench between back and flank
        bundle(k, ['rubber', 'hose', 'copper', 'rubber'], [CORE.at(side(0.36), z, 0.05)[0] for z in (0.75, 0.3, -0.3, -0.9, -1.45)], 0.028, 4, seg=22, rib=0.25, twist=5)
        piston(k, CORE.at(side(0.3), 0.55, 0.1)[0], CORE.at(side(0.42), -0.2, 0.12)[0], 0.035)
    # spine: vertebrae and a conduit in the dorsal trench
    k.tube('hose', [CORE.at(PI / 2, z, 0.05)[0] for z in np.linspace(-1.55, 0.7, 12)], 0.06, n=8, rib=0.3, pitch=0.05)
    for i in range(12):
        z = -1.5 + i * 0.19; p, n = CORE.at(PI / 2, z, 0.06); w = 0.12 + 0.08 * math.sin(i / 11 * PI)
        with k.at(m=onto(p, n)):
            k.ext('iron', [(-0.1, -0.04), (0.09, -0.04), (0.07, 0.06), (0.0, 0.12), (-0.16, 0.17 + 0.05 * math.sin(i / 11 * PI)), (-0.1, 0.08)], w * 0.7, plane='zy', b=0.01)
            k.box('steel', (0, 0.0, 0), (w * 1.6, 0.05, 0.06), b=0.008, lod=1)

    # ---------------------------------------------------------- mask and eyes, laid out unevenly
    def mask_shape(t):
        # t runs bottom to top: a rounded chin, wide cheeks, a flatter brow
        w = 0.5 + 0.5 * math.sin(min(1, t / 0.4) * PI / 2) ** 0.8 - 0.3 * max(0, t - 0.72) / 0.28
        return 0.5 - w / 2, 0.5 + w / 2
    k.plate('mask', FACE, -0.98, 0.98, -0.64, 0.52, off=-0.06, th=0.09, nu=18, nv=12, shape=mask_shape, bev=0.03,
            field=fields(hammer(0.002, 0.15, 7), dents(6, 0.1, 0.008, 7), greeble(77, 0.3, 0.012, 4, 0.01, 0.6), border(0.05, 0.012, 0.01)))
    # the body behind the mask, closing the gap to the core
    k.solid('core', Blob((0, -0.05, 0.62), (1.02, 0.58, 0.5), 2.4), nu=20, nv=10, dens=0.5, field=ribs(24, 0.015, 'y'))
    for kind, x, y, s, p in [
            ('eyeL', 0.03, -0.06, 1.1, 0.02), ('eyeL', -0.95, 0.18, 1.0, 0.06), ('eyeL', 0.46, 0.16, 0.95, 0.01), ('eyeL', 0.95, -0.10, 0.9, 0.06),
            ('eyeM', -0.39, 0.02, 1.05, 0.0), ('eyeM', -0.31, -0.31, 1.0, 0.0), ('eyeM', 0.26, -0.42, 1.0, 0.0), ('eyeM', -0.62, -0.20, 0.92, 0.0),
            ('eyeM', 0.44, -0.19, 0.9, 0.0), ('eyeS', -0.33, 0.30, 1.05, 0.01), ('eyeS', 0.56, -0.39, 1.0, 0.0), ('eyeS', -0.06, -0.43, 0.95, 0.0),
            ('eyeT', -0.73, 0.01, 1.1, 0.0), ('eyeT', -0.61, 0.01, 1.1, 0.0), ('eyeT', 0.68, -0.22, 1.1, 0.0)]:
        put_eye(kind, x, y, s, p)
    # a heavy ring around the principal eye and a brow ridge over it
    c = A(eyes[0][:3]); n = A(eyes[0][4:])
    k.lathe('bronze', [(0.275, -0.14), (0.285, -0.04), (0.27, -0.01), (0.245, -0.01), (0.235, -0.05)], c, n, n=28)
    # cables threaded between the sockets
    for i, (a_, b_) in enumerate(((1, 9), (4, 9), (3, 10), (7, 5), (0, 2))):
        pa, pb = A(eyes[a_][:3]), A(eyes[b_][:3]); mid = (pa + pb) / 2 + A([0.03, -0.06, 0])
        mid[2] = float(face_z(mid[0], mid[1])) + 0.07
        k.tube(['rubber', 'hose', 'copper'][i % 3], [pa - A([0, 0, 0.05]), mid, pb - A([0, 0, 0.05])], 0.016, n=5, smooth=8, lod=1)
    # chin: a ribbed jaw under the mask
    for j in range(5):
        x = (j - 2) * 0.14; y = -0.6 - 0.03 * (1 - abs(j - 2) / 2)
        p0 = A([x, y, float(face_z(x, y)) - 0.02])
        k.tube('iron', [p0, p0 + A([0, -0.1, -0.08]), p0 + A([x * -0.2, -0.2, -0.3])], 0.035, n=6, smooth=6, rib=0.3)

    # ---------------------------------------------------------- brow and cowls
    for s in (1, -1):
        side = lambda a, s=s: a if s > 0 else PI - a
        k.plate('shell' if s > 0 else 'shell2', HEAD, side(1.57), side(0.8), 0.45, 1.12, off=0.06, th=0.07, nu=9, nv=7,
                shape=lambda t: (0.0, 1 - 0.3 * t ** 1.5),
                lift=lambda s_, t: 0.08 * t ** 1.5 * (1 - 0.4 * s_) + 0.025 * np.exp(-((s_ - 0.5) / 0.12) ** 2), back=True,
                field=armour(50 + s, 2, 2, vent((0.5, 0.2, 0.85, 0.55), 5, 0.015) if s > 0 else pad((0.3, 0.3, 0.7, 0.7), 0.012, groove=0.008)))
    k.ext('iron', [(-0.2, 0.56), (0.2, 0.56), (0.12, 0.38), (0.0, 0.3), (-0.12, 0.38)], 0.4, (0, 0, 0.98), b=0.03)
    for j in range(3): k.box('steel', (0, 0.4 + j * 0.045, 1.185), (0.16 + j * 0.04, 0.018, 0.02), b=0, lod=1)
    for s, sc, dy in ((1, 1.0, 0.0), (-1, 1.06, 0.05)):
        # A rounded cowl swells over each outer eye and runs back into the flank.
        C = path_surf([(s * 0.66, 0.36 + dy, 1.08), (s * 0.7, 0.47 + dy, 1.0), (s * 0.76, 0.55 + dy, 0.82), (s * 0.84, 0.55 + dy, 0.5), (s * 0.9, 0.48 + dy, 0.1), (s * 0.9, 0.4 + dy, -0.2)],
                      [w * sc for w in (0.03, 0.17, 0.23, 0.24, 0.18, 0.08)], [h * sc for h in (0.03, 0.16, 0.22, 0.22, 0.16, 0.07)], up=(1, 0.5 * s, 0), p=2.3)
        if C.n(0.3, 0.5) @ (C.p(0.3, 0.5) - C.C[20]) < 0: C.flip = True
        k.solid('cowl', C, v=(0, 1), nu=20, nv=14, field=fields(hammer(0.002, 0.12, s + 3), seams(1, 1, 0.012, 0.01, at_u=[0.2, 0.7], at_v=[0.3])))
        for j, (v0, v1) in enumerate(((0.42, 0.68), (0.64, 0.95))):
            k.plate('shell2' if j else 'shell', C, -0.6, 2.6 if s > 0 else 2.4, v0, v1, off=0.0, th=0.03, nu=12, nv=4, shape=swept(0.9, 0.6),
                    lift=lambda s_, t: 0.04 * t, field=armour(70 + j + s, 2, 1, ribs(5, 0.01, 'y', (0.3, 0.3, 0.7, 0.8)) if j else None))
        # cheek housing that carries the outer eye
        e = A(eyes[1 if s < 0 else 3][:3])
        n = A(eyes[1 if s < 0 else 3][4:])
        k.lathe('shell2' if s > 0 else 'shell3', [(0.12, -0.6), (0.22, -0.45), (0.26, -0.3), (0.26, -0.2), (0.24, -0.17), (0.25, -0.12), (0.22, -0.06), (0.15, -0.05)], e, n, n=20)
        for j in range(3): k.torus('iron', e - n * (0.24 + j * 0.07) , 0.262 - max(0, j - 1) * 0.02, 0.015, n, n=20, m=4, lod=1)

    # ---------------------------------------------------------- thorax
    TS, TC, TY = thorax_surf()
    TC0, _, _ = thorax_surf(0.9)
    k.solid('core', TC0, v=(0, 1), nu=20, nv=10, dens=0.6, field=fields(ribs(16, 0.02, 'y'), greeble(8, 0.2, 0.012, 4)))
    front = PI / 2 if TY[20][2] > 0 else -PI / 2
    for i in range(8):
        v0 = 0.1 + i * 0.105; v1 = min(v0 + 0.14, 0.995); span = 1.35 - i * 0.06
        for s in (1, -1):
            k.plate('shell2' if (i + (s > 0)) % 3 else 'iron', TS, front + s * 0.06, front + s * span, v0, v1, off=0.0, th=0.04, nu=7, nv=3,
                    shape=lambda t: (0.0, 1 - 0.3 * t), lift=lambda s_, t: 0.04 * t + 0.03 * (1 - s_),
                    field=fields(seams(3, 1, 0.01, 0.008), rivets(0.07, 0.011, 0.006, 0.025, 't'), hammer(0.002, 0.08, i)))
        k.plate('iron', TS, front + PI - 1.1, front + PI + 1.1, v0, v1, off=0.0, th=0.035, nu=8, nv=2, lift=lambda s_, t: 0.035 * t, dens=0.6)
    k.tube('hose', [TS.at(front, v, 0.0)[0] for v in np.linspace(0.1, 0.97, 10)], 0.045, n=8, rib=0.3, pitch=0.04)
    for s in (1, -1):
        a = 0 if s > 0 else PI
        bundle(k, ['rubber', 'hose', 'copper', 'rubber'], [TS.at(a, 0.05, -0.05)[0], TS.at(a, 0.35, 0.05)[0], TS.at(a, 0.65, 0.05)[0], TS.at(a, 0.93, 0.0)[0]], 0.03, 4, rib=0.25)
        piston(k, TS.at(a - 0.45 * s * np.sign(front), 0.2, 0.05)[0], TS.at(a - 0.4 * s * np.sign(front), 0.75, 0.06)[0], 0.04)
        # hanging loops of cable between head and thorax
        for j in range(3):
            p0 = CORE.at(-0.9 if s > 0 else PI + 0.9, 0.4 - j * 0.45, 0)[0]; p1 = TS.at(a + (0.5 - j * 0.5) * s * np.sign(front), 0.55 + j * 0.08, 0)[0]
            k.tube(k.pick(['rubber', 'hose']), sag(p0, p1, 0.18 + 0.08 * j, 10, (s * 0.5, -1, 0)), 0.022 + 0.006 * j, n=6, rib=0.25 if j == 1 else 0)
    tip = TC[-1]; ax = norm([0, -1, 0.25])
    k.lathe('iron', [(0.22, -0.1), (0.27, 0.0), (0.27, 0.05), (0.21, 0.08), (0.21, 0.12), (0.15, 0.16), (0.13, 0.24), (0.1, 0.27), (0.07, 0.27), (0.06, 0.2)], tip, ax, n=18)
    for j in range(3): k.torus('copper', tip + ax * (0.17 + j * 0.025), 0.15 - j * 0.008, 0.012, ax, n=16, m=4, lod=1)
    for j in range(4):
        with k.at(m=onto(tip, ax) @ R(j * PI / 2 + 0.78)): k.ext('steel', [(0.12, 0.1), (0.21, 0.14), (0.17, 0.36), (0.11, 0.3)], 0.025, b=0.006)
    k.lens(tip + ax * 0.22, ax, 0.065, ch=1, n=12)
    k.mark('laser', tip + ax * 0.28)

    # ---------------------------------------------------------- shoulders and odd fittings
    for s in (1, -1):
        sh = A([s * 0.95, -0.42, 0.15])
        k.lathe('iron', [(0.3, -0.25), (0.3, 0.0), (0.25, 0.07), (0.2, 0.1)], sh, (s, -0.3, 0.1), n=16)
        k.ball('iron', sh + A([s * 0.1, -0.03, 0]), 0.17, n=14)
        sh2 = A([s * 0.74, -0.62, -0.5])
        k.lathe('iron', [(0.24, -0.25), (0.24, 0.0), (0.18, 0.08)], sh2, (s, -0.6, 0), n=14)
        k.ball('iron', sh2 + A([s * 0.07, -0.04, 0]), 0.14, n=12)
    with k.at(m=HEAD.on(PI - 0.75, 0.05, 0.1)):  # sensor mast, left only
        k.lathe('iron', [(0.14, -0.05), (0.15, 0.06), (0.1, 0.12), (0.0, 0.14)], n=14)
        k.cyl('steel', (0, 0.1, 0), (0.05, 0.45, -0.7), 0.016, 0.004, n=5, lod=1)
        k.cyl('steel', (0.05, 0.1, 0), (0.15, 0.3, -0.45), 0.012, 0.004, n=5, lod=1)
    with k.at(m=HEAD.on(0.95, -1.15, 0.12)):  # heat sink, right only
        k.box('iron', (0, 0.02, 0), (0.3, 0.08, 0.4))
        for j in range(7): k.box('steel', (0, 0.1, -0.18 + j * 0.06), (0.28, 0.1, 0.015), b=0, skip='y', lod=1)

    # ---------------------------------------------------------- tail
    k.lathe('core', [(0.75, -0.3), (0.8, -0.1), (0.7, 0.05), (0.58, 0.12), (0.55, 0.3), (0.42, 0.42), (0.28, 0.58), (0.1, 0.7), (0, 0.72)], (0, 0.03, -1.2), (0, 0, -1), n=20, sz=0.85, dens=0.6)
    for j in range(4): k.torus('iron', (0, 0.03, -1.66 - j * 0.07), 0.4 - j * 0.07, 0.035, (0, 0, 1), n=16, m=5, lod=1)
    for ring, (cnt, rad, z, off, sc) in enumerate(((10, 0.74, -1.12, 0.31, 1.0), (6, 0.46, -1.55, 0.0, 0.85))):
        for i in range(cnt):
            a = off + i * TAU / cnt; ca, sa = math.cos(a), math.sin(a)
            p = A([ca * rad * 1.12, sa * rad * 0.8 + 0.03, z]); d = norm([ca * (0.75 if ring == 0 else 0.4), sa * (0.6 if ring == 0 else 0.35), -1])
            k.inst('socket', frame(p, d) @ S(sc))
            roots.append([round(float(v), 3) for v in (*(p + d * 0.08 * sc), *d, sc)])

    # feelers and short mandibles under the face
    for s in (1, -1):
        claw(k, 'iron', [(s * 0.5, -0.6, 0.85), (s * 0.56, -0.76, 1.02), (s * 0.46, -0.92, 1.12), (s * 0.32, -0.98, 1.12)], 0.06, 0.035)
        joint(k, (s * 0.5, -0.6, 0.85), (1, 0.3 * s, 0), 0.07, 0.12, n=10)
        feeler(k, [(s * 0.72, -0.5, 0.7), (s * 0.84, -0.72, 0.92), (s * 0.8, -1.0, 1.05), (s * 0.7, -1.18, 1.1)], 0.035)
        feeler(k, [(s * 0.85, -0.45, 0.55), (s * 1.02, -0.68, 0.7), (s * 1.06, -0.95, 0.75)], 0.03, joints=3, lod=1)

# ------------------------------------------------------------------ grabbers, each segment along +Z
with k.group('upper', iso='upper'):
    limb(k, 1.4, 0.15, 0.15, seed=1, plates=3)
    k.plate('shell3', Hull([(0.1, 0.2, -0.1, 0.2), (0.5, 0.22, -0.1, 0.24), (0.8, 0.16, -0.1, 0.16)]), 0.3, PI - 0.3, 0.12, 0.78, th=0.03, shape='shield', field=armour(60, 1, 2))
with k.group('fore', iso='fore'):
    joint(k, (0, 0, 0), (1, 0, 0), 0.15, 0.3)
    limb(k, 1.4, 0.13, 0.13, shell='shell2', seed=2, plates=3, taper_=0.85)
    for i in range(5):
        with k.at(0, 0.15, 0.3 + i * 0.2): k.ext('steel', [(-0.06, 0), (0.06, 0), (-0.1, 0.1)], 0.02, plane='zy', b=0.004, lod=1)
with k.group('wrist', iso='wrist'):
    k.lathe('iron', [(0.08, -0.05), (0.14, 0.0), (0.17, 0.1), (0.17, 0.2), (0.12, 0.26), (0, 0.27)], axis=(0, 0, 1), n=16)
    k.torus('bronze', (0, 0, 0.15), 0.175, 0.02, (0, 0, 1), n=16, m=5)
    k.lens((0, 0, 0.265), (0, 0, 1), 0.05, n=10, gain=0.7)
with k.group('finger0', iso='f0'):
    joint(k, (0, 0, 0), (1, 0, 0), 0.05, 0.1, n=10)
    k.tube('iron', spline([(0, 0, 0), (0, 0.04, 0.18), (0, 0.03, 0.36)], 6), np.c_[np.linspace(0.045, 0.035, 6), np.linspace(0.05, 0.04, 6)], prof=superellipse(8, 1, 1, 3), up=(0, 1, 0), caps=True)
    k.cyl('chrome', (0, -0.05, 0.03), (0, -0.03, 0.3), 0.012, n=6, lod=1)
with k.group('finger1', iso='f1'):
    joint(k, (0, 0, 0), (1, 0, 0), 0.04, 0.08, n=8)
    claw(k, 'steel', [(0, 0, 0), (0, 0.03, 0.15), (0, -0.02, 0.3), (0, -0.12, 0.4)], 0.045, 0.03)
with k.group('dish', iso='dish'):
    # Octagonal sensor array: eight sectors of louvred vanes between concentric frames, on a hub.
    Z = (0, 0, 1); dz = lambda r: 0.04 + 0.16 * r * r
    k.lathe('iron', [(0.08, -0.16), (0.14, -0.1), (0.2, -0.02), (0.24, 0.04), (0.22, 0.1), (0.15, 0.12), (0.13, 0.17), (0.09, 0.18), (0.07, 0.14)], axis=Z, n=16)
    k.lens((0, 0, 0.15), Z, 0.05, ch=3, n=12, gain=0.6)
    for i in range(6):
        with k.at(roll=i * TAU / 6): k.box('steel', (0.17, 0, 0.12), (0.05, 0.03, 0.03), b=0.005, lod=1)
    for r, w, h in ((0.3, 0.035, 0.05), (0.55, 0.03, 0.045), (0.8, 0.035, 0.05), (1.02, 0.05, 0.07)):
        z = dz(r)
        k.lathe('shell2' if r > 1 else 'iron', [(r - w, z - h), (r + w, z - h), (r + w, z + h * 0.6), (r + w * 0.6, z + h), (r - w * 0.6, z + h), (r - w, z + h * 0.6), (r - w, z - h)], axis=Z, n=8, hard=30, rnd=0.006)
    # lathe angle runs counter-clockwise seen from +Z
    for i in range(8):
        a0, a1 = i * PI / 4, (i + 1) * PI / 4
        P = lambda a, r, o=0.0: A([math.cos(a) * r, math.sin(a) * r, dz(r) + o])
        k.beam('steel', P(a0, 0.18, -0.01), P(a0, 1.04, -0.01), 0.05, 0.09, up=Z)
        k.box('iron', tuple(P(a0, 1.04)), (0.14, 0.1, 0.17), b=0.015, roll=a0)
        k.beam('iron', P(a0, 0.12, -0.14), P(a0, 0.8, -0.06), 0.03, 0.04, up=Z, lod=1)
        for (r0, r1, cnt) in ((0.33, 0.52, 5), (0.58, 0.77, 7), (0.83, 0.98, 9)):
            for j in range(cnt):
                f = (j + 0.5) / cnt; am = a0 + (a1 - a0) * f
                # points on the straight chords of the octagon
                c0 = P(a0, r0) * (1 - f) + P(a1, r0) * f; c1 = P(a0, r1) * (1 - f) + P(a1, r1) * f
                mid = (c0 + c1) / 2; L = np.linalg.norm(c1 - c0)
                with k.at(m=frame(mid, c1 - c0, Z) @ R(roll=0.55)):
                    k.box('iron' if (i + j) % 3 else 'shell', (0, 0, 0), (0.014, 0.085, L), b=0, lod=1 if j % 2 else 0)
        # a cross brace in the inner sector
        k.beam('iron', P(a0, 0.3), P(a1, 0.55), 0.02, 0.03, up=Z, lod=1)

# ------------------------------------------------------------------ tentacle tips, along +Z, for a 0.1 m radius
with k.group('tipclaw', iso='tipclaw'):
    k.lathe('iron', [(0.07, -0.05), (0.11, 0.0), (0.12, 0.1), (0.1, 0.18), (0.05, 0.22), (0, 0.22)], axis=(0, 0, 1), n=10)
    for i in range(3):
        with k.at(roll=i * TAU / 3): claw(k, 'steel', [(0.07, 0, 0.15), (0.16, 0, 0.3), (0.14, 0, 0.48), (0.04, 0, 0.62)], 0.045, 0.025, n=7)
with k.group('tipfeel', iso='tipfeel'):
    k.lathe('iron', [(0.07, -0.05), (0.1, 0.02), (0.08, 0.14), (0.04, 0.24), (0, 0.28)], axis=(0, 0, 1), n=8)
    for i in range(4):
        with k.at(roll=i * TAU / 4 + 0.3):
            L = 0.6 + (i % 2) * 0.3
            k.tube('steel', spline([(0.04, 0, 0.18), (0.1, 0.01, 0.38), (0.15 + i * 0.01, 0.04, L - 0.12), (0.12, 0.08, L)], 7), np.linspace(0.014, 0.003, 7), n=4)
with k.group('tipspike', iso='tipspike'):
    k.lathe('seg', [(0.07, -0.05), (0.11, 0.0), (0.1, 0.1), (0.07, 0.14), (0.08, 0.18), (0.045, 0.32), (0.0, 0.65)], axis=(0, 0, 1), n=8)

print({g: k.tris(g) for g in k.groups})

VIEWS = {'a': (0.6, 0.25, 1), 'b': (1, 0.3, -0.1), 'c': (0, 0.05, 1), 'd': (-0.7, 0.6, -0.8), 'e': (0.5, -0.6, 0.8), 'f': ((0.3, 0.2, 1), (3.2, 0, 0.5), 5)}
VIEWS = {v: VIEWS[v] for v in ARGS.views.split(',')}
PLACE = {'dish': [T(3.2, 0, 0.5)]}

if ARGS.draft:
    import bl
    bl.reset(); bl.show(k, MATS, groups=['head', 'dish'], place=PLACE, hi=ARGS.hi)
    bl.preview(ARGS.preview or '/tmp/s', VIEWS, (0, -0.2, 0), 6.5, samples=12)
    sys.exit(0)

import bake, bl, common
bl.reset()


def zones(G, o):
    head = G['group'] == 'head'
    # heat staining around the emitter, soot toward the tail
    P = G['P']; d = np.linalg.norm(P - np.array(k.marks['laser'], np.float32), axis=1)
    t = surf.ss(0.7, 0.15, d) * head * (0.6 + 0.6 * o['n']['mid'])
    o['col'] = o['col'] * surf.mixc(np.ones(3, np.float32), np.array([1.35, 1.0, 0.75], np.float32), surf.ss(0.1, 0.5, t))
    o['col'] = o['col'] * surf.mixc(np.ones(3, np.float32), np.array([0.8, 0.85, 1.4], np.float32), surf.ss(0.5, 0.9, t))
    # faint red spill is left to the shader; keep the face recesses darker
    f = surf.ss(0.6, 1.0, P[:, 2]) * head * (1 - G['ao'])
    o['col'] *= (1 - 0.4 * f)[:, None]


B = common.cached('sentinel', k, ARGS.size, lambda: bake.bake(k, MATS, ARGS.size, ao=(0.6, 0.07), shade=lambda G: surf.shade(G, 0.7, wear=0.8, streak=0.6, zones=zones, flow=(0, 0, 1))))
if ARGS.preview:
    bl.show(k, MATS, B, groups=['head']); bl.preview(ARGS.preview, VIEWS, (0, -0.2, 0), 6.5, samples=32)
    bl.reset(); bl.show(k, MATS, B, groups=['upper', 'fore', 'wrist', 'finger0', 'finger1', 'dish', 'tipclaw', 'tipfeel', 'tipspike'],
                        place={'upper': [T(0, 0, -1.4)], 'fore': [T(0, 0, 0)], 'wrist': [T(0, 0, 1.4)], 'finger0': [T(0, 0.12, 1.62)], 'finger1': [T(0, 0.15, 1.98)], 'dish': [T(1.2, 0, 0)],
                               'tipclaw': [T(-0.6, 0, 0)], 'tipfeel': [T(-0.6, 0, 1)], 'tipspike': [T(-0.6, 0, -1)]})
    bl.preview(ARGS.preview, {'parts': (1, 0.8, 0.3)}, (0.3, 0, 0.3), 5)

bake.save_maps(B, 'sentinel')
out = bake.Out({'marks': k.marks, 'eyes': eyes, 'roots': roots})
common.export(k, out, {'head': dict(mid=0.3, tris=9000)}, default=dict(mid=0.25, ratio=0.45))
# distant shell for the swarm, with the hero's surface baked on
common.far_lod(k, B, out, 'head', 'far', voxel=0.05, tris=800, size=512, tex='sentinel_far', reach=(0.2, 0.5), coarser=[('far2', 0.2)])
out.write(f'{bake.OUT}/sentinel.glb')
