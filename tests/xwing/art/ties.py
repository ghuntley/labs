# Imperial-style twin ion fighters. Nose toward -z.
import math
import numpy as np
from kit import *

def ball(m, r=1.0, c=(0, 0, 0), sz=1.0, seg=28):
    c = V(c)
    # hull sphere, slightly faceted bands
    prof = []
    N = 14
    for i in range(N + 1):
        a = math.radians(-90 + 180 * i / N)
        prof.append((math.sin(a) * r * sz, max(0, math.cos(a) * r)))
    # cut the front for the viewport
    k = 4
    front = prof[k]
    body = [(front[0] + 0.12 * r, 0.0), (front[0] + 0.12 * r, front[1] * 0.86), (front[0] - 0.02, front[1] * 0.9), (front[0] - 0.06 * r, front[1] * 1.04), (front[0] + 0.04, front[1] * 1.1)] + prof[k + 2:]
    mats = ['glass', 'impd', 'imp', 'imp', 'imp'] + ['imp'] * (len(body))
    m.lathe(body, 'imp', c=c, seg=seg, mats=mats[:len(body) - 1], smooth=50)
    # viewport frame
    fr, fz = front[1] * 0.9, c[2] + front[0] + 0.06 * r
    m.lathe([(fz - 0.03, fr * 0.36), (fz - 0.03, fr * 0.44), (fz + 0.05, fr * 0.44)], 'impd', c=(c[0], c[1], 0), seg=8)
    m.lod = 1
    for i in range(8):
        a = i / 8 * 2 * math.pi + math.pi / 8
        d = V(math.cos(a), math.sin(a), 0); o = V(c[0], c[1], fz)
        m.cyl(o + d * fr * 0.4, o + d * fr * 1.02 - V(0, 0, 0.07 * r), 0.028 * r, 'impd', seg=5, caps=False)
    m.lod = 0
    # equatorial ridge and hatch
    m.lathe([(-0.08 * r, r * 0.99), (-0.05 * r, r * 1.035), (0.05 * r, r * 1.035), (0.08 * r, r * 0.99)], 'impd', c=c, seg=seg)
    m.lathe([(r * 0.9, r * 0.42), (r * 1.0, r * 0.40), (r * 1.04, r * 0.33), (r * 1.04, 0)], 'imp', c=c, axis='y', seg=16)
    m.lathe([(r * 1.03, r * 0.2), (r * 1.07, r * 0.16), (r * 1.07, 0)], 'impd', c=c, axis='y', seg=10)
    # chin guns
    for s in (1, -1):
        o = c + V(s * 0.28 * r, -0.62 * r, -0.6 * r * sz)
        m.box(o, (0.16 * r, 0.16 * r, 0.5 * r), 'impd', bev=0.03)
        m.cyl(o, o + V(0, 0, -0.55 * r), 0.045 * r, 'steel', seg=8)
    # rear engines
    for s in (1, -1):
        o = (c[0] + s * 0.3 * r, c[1] - 0.05 * r, 0)
        zb = c[2] + r * sz
        m.lathe([(zb - 0.3 * r, 0.2 * r), (zb + 0.02, 0.17 * r), (zb + 0.06 * r, 0.14 * r), (zb + 0.06 * r, 0.11 * r), (zb + 0.0, 0.1 * r), (zb, 0)], 'impd', c=o, seg=12,
                mats=['impd', 'impd', 'steel', 'impd', 'glow'])
    m.box(c + V(0, -0.9 * r, 0.1), (0.5 * r, 0.2 * r, 0.8 * r), 'impd', bev=0.04)
    m.lod = 1
    for s in (1, -1):
        for i in range(3):
            m.box(c + V(s * 0.62 * r, 0.62 * r, (-0.25 + i * 0.25) * r), (0.2 * r, 0.12 * r, 0.16 * r), 'impd', bev=0.02, R=rot('z', -s * 45))
    m.lod = 0
    return [[c[0] + 0.3 * r, c[1] - 0.05 * r, c[2] + r * sz + 0.04, 0.11 * r]]


def pylon(m, x0, x1, r0=0.5, r1=0.3, y=0.0):
    L = x1 - x0
    def sec(x, h, w):
        P = chamfer([(-w, -h * 0.5), (-w * 0.6, -h), (w * 0.6, -h), (w, -h * 0.5), (w, h * 0.5), (w * 0.6, h), (-w * 0.6, h), (-w, h * 0.5)], 0.04)
        return np.array([(x, y + p[1], p[0]) for p in P])
    m.loft([sec(x0, r0, r0 * 1.1), sec(x0 + L * 0.2, r0 * 0.9, r0), sec(x0 + L * 0.3, r0 * 0.7, r0 * 0.85), sec(x0 + L * 0.75, r1, r1 * 1.3), sec(x0 + L * 0.8, r1 * 1.25, r1 * 1.6), sec(x1, r1 * 1.6, r1 * 2.1)], 'imp', smooth=30)
    m.cyl((x0 + L * 0.2, y + r0 * 0.8, 0), (x1 - 0.1, y + r1 * 1.05, 0), 0.07, 'steel', seg=8)
    m.lod = 1
    for s in (1, -1):
        m.cyl((x0 + L * 0.25, y - 0.1, s * r0 * 0.95), (x0 + L * 0.75, y - 0.05, s * r1 * 1.35), 0.06, 'impd', seg=6)
        m.box((x0 + L * 0.45, y + 0.05, s * (r0 + r1) * 0.56), (L * 0.25, 0.22, 0.12), 'impd', bev=0.02)
    m.lod = 0


def panel(m, poly, x, hub=(0, 0), th=0.07, frame=0.09, spokes=None, M=None, inner=0.55):
    """Solar wing in the (z, y) plane at x, with a raised frame and spokes."""
    M0 = m.M
    if M is not None: m.M = mul(M0, M)
    P = np.asarray(poly, float)
    if area2(P) < 0: P = P[::-1]
    m.fin(P, x - th / 2, x + th / 2, 'solar', bev=0, side='imp')
    n = len(P)
    def bar(a, b, w, t, mat='imp'):
        a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d); d /= L; nn = V(-d[1], d[0]) * w / 2
        q = [a - d * w * 0.3 + nn, b + d * w * 0.3 + nn, b + d * w * 0.3 - nn, a - d * w * 0.3 - nn]
        m.fin(q, x - t / 2, x + t / 2, mat, bev=min(0.025, w * 0.25))
    Q = inset(P, frame * 0.5)
    for i in range(n): bar(Q[i], Q[(i + 1) % n], frame * 1.3, th + 0.08)
    for s in (spokes if spokes is not None else range(n)):
        tgt = Q[s] if isinstance(s, (int, np.integer)) else V(s)
        bar(hub, tgt, frame * 1.1, th + 0.06)
    hz, hy = hub
    m.lathe([(x - 0.22, 0), (x - 0.22, inner * 0.7), (x - 0.1, inner), (x + 0.1, inner), (x + 0.2, inner * 0.75), (x + 0.26, inner * 0.4), (x + 0.26, 0)], 'imp', c=(0, hy, hz), axis='x', seg=6 if inner > 0.3 else 8, smooth=20,
            mats=['impd', 'imp', 'imp', 'imp', 'impd', 'imp'])
    m.M = M0


def both(m, fn):
    k = len(m.parts); fn(); m.mirror_x(k)


def fighter(detail=1.0):
    m = Model()
    ex = ball(m, 1.05)
    def side():
        pylon(m, 0.8, 3.1, 0.55, 0.24)
        R = 3.9
        hexa = [(math.cos(math.radians(90 + 60 * i)) * R * 0.82, math.sin(math.radians(90 + 60 * i)) * R) for i in range(6)]
        panel(m, hexa, 3.2)
    both(m, side)
    m.marks = {'exhaust': ex, 'muzzle': [[0.3, -0.65, -1.2]], 'radius': 4.2}
    return m


def interceptor(detail=1.0):
    m = Model()
    ex = ball(m, 1.0)
    m.box((0, 0.75, 0.55), (0.7, 0.4, 0.9), 'imp', bev=0.08, top=0.7)
    def side():
        pylon(m, 0.8, 2.5, 0.45, 0.3)
        panel(m, [(-0.9, -0.9), (1.5, -0.9), (1.5, 0.9), (-0.9, 0.9)], 2.6, spokes=[0, 1, 2, 3], inner=0.5)
        for s in (1, -1):
            # dagger bent inward
            piv = V(2.6, s * 0.9, 0)
            R = rot('z', s * 38)
            M = RT(R, piv - R @ piv)
            poly = [(-0.9, 0.9), (1.5, 0.9), (1.9, 2.6), (-4.6, 2.3), (-4.6, 2.05)]
            poly = [(a, s * b) for a, b in poly]
            panel(m, poly, 2.6, hub=(0.6, s * 1.5), spokes=[(1.8, s * 2.5), (-4.3, s * 2.2), (1.4, s * 1.0), (-0.7, s * 1.0)], M=M, inner=0.2, frame=0.08)
            tip = apply(M, V(2.6, s * 2.2, -4.5))
            m.cyl(tip + V(0, 0, 0.8), tip + V(0, 0, -0.7), 0.06, 'steel', seg=8)
            m.cyl(tip + V(0, 0, 1.2), tip + V(0, 0, 0.3), 0.11, 'impd', seg=8)
    both(m, side)
    m.marks = {'exhaust': ex, 'muzzle': [[1.8, 1.95, -5.2]], 'radius': 4.5}
    return m


def bomber(detail=1.0):
    m = Model()
    ex = ball(m, 0.95, c=(1.15, 0, -0.6), sz=1.1)
    def pod(x, z0, z1, r):
        m.lathe([(z0, 0), (z0 + 0.1, r * 0.5), (z0 + 0.5, r * 0.85), (z0 + 1.1, r), (z1 - 0.6, r), (z1 - 0.2, r * 0.8), (z1, r * 0.5), (z1, 0)], 'imp', c=(x, 0, 0), seg=20)
        for zz in np.linspace(z0 + 1.3, z1 - 0.8, 4):
            m.lathe([(zz - 0.07, r), (zz - 0.04, r * 1.05), (zz + 0.04, r * 1.05), (zz + 0.07, r)], 'impd', c=(x, 0, 0), seg=20)
    pod(1.15, 0.0, 3.0, 0.9)
    m.cyl((1.15, 0, 0.0), (1.15, 0, 0.6), 0.9, 'imp', seg=20)
    pod(-1.15, -2.0, 3.0, 0.95)
    m.box((-1.15, -0.9, 0.6), (0.9, 0.3, 2.6), 'impd', bev=0.06)
    m.box((-1.15, 0, -2.0), (0.5, 0.5, 0.3), 'impd', bev=0.08)
    for s in (1, -1): m.cyl((-1.15 + s * 0.3, -0.5, -1.6), (-1.15 + s * 0.3, -0.5, -2.5), 0.06, 'steel', seg=8)
    m.box((0, 0, 0.9), (1.4, 0.7, 2.6), 'imp', bev=0.1)
    m.greeble(T(0, 0.35, 0.9), 0.5, 2.2, 0.2, ['steel', 'impd'], n=10, seed=4)
    ex = []
    for x in (1.15, -1.15):
        m.lathe([(2.9, 0.4), (3.25, 0.34), (3.25, 0.26), (3.15, 0.24), (3.15, 0)], 'impd', c=(x, 0, 0), seg=14, mats=['impd', 'steel', 'impd', 'glow'])
        ex.append([x, 0, 3.2, 0.25])
    def side():
        pylon(m, 1.9, 3.3, 0.5, 0.36)
        panel(m, [(-2.2, -1.3), (3.2, -1.3), (3.2, 1.3), (-2.2, 1.3)], 3.4, hub=(0.3, 0), spokes=[0, 1, 2, 3, (0.3, 1.3), (0.3, -1.3)], inner=0.6, frame=0.11)
        for s in (1, -1):
            piv = V(3.4, s * 1.3, 0); R = rot('z', s * 40); M = RT(R, piv - R @ piv)
            poly = [(a, s * b) for a, b in [(-2.2, 1.3), (3.2, 1.3), (2.6, 3.3), (-1.2, 3.3)]]
            panel(m, poly, 3.4, hub=(0.5, s * 1.35), spokes=[(2.5, s * 3.2), (-1.1, s * 3.2), (0.6, s * 3.25)], M=M, inner=0.15, frame=0.11)
    both(m, side)
    m.marks = {'exhaust': ex[:1], 'muzzle': [[-1.15, -0.5, -2.5]], 'radius': 5.2}
    return m


def ace(detail=1.0):
    m = Model()
    ex = ball(m, 1.1)
    # armoured spine
    def sec(zz, w, h, y=0):
        P = chamfer([(-w, y - h * 0.6), (w, y - h * 0.6), (w, y + h * 0.3), (w * 0.5, y + h), (-w * 0.5, y + h), (-w, y + h * 0.3)], 0.06)
        return np.array([(p[0], p[1], zz) for p in P])
    m.loft([sec(0.2, 0.95, 0.9), sec(1.4, 1.0, 0.85), sec(2.6, 0.8, 0.6), sec(3.0, 0.6, 0.45)], 'imp', capmat='impd', smooth=30)
    m.box((0, 0.95, 1.3), (0.5, 0.25, 1.8), 'red', bev=0.06, top=0.8)
    for s in (1, -1):
        m.lathe([(2.8, 0.3), (3.2, 0.27), (3.2, 0.2), (3.1, 0.19), (3.1, 0)], 'impd', c=(s * 0.32, 0, 0), seg=14, mats=['impd', 'steel', 'impd', 'glow'])
    m.greeble(RT(rot('z', 180), (0, -0.5, 1.6)), 1.2, 1.6, 0.15, ['steel', 'impd'], n=12, seed=8)
    def side():
        pylon(m, 0.9, 3.0, 0.6, 0.4)
        m.box((1.9, 0, 0.9), (1.6, 0.4, 1.6), 'imp', bev=0.08)
        panel(m, [(-1.8, -1.1), (2.6, -1.1), (3.2, 0), (2.6, 1.1), (-1.8, 1.1), (-2.6, 0)], 3.1, hub=(0.2, 0), inner=0.65, frame=0.11)
        for s in (1, -1):
            piv = V(3.1, s * 1.1, 0); R = rot('z', s * 28); M = RT(R, piv - R @ piv)
            poly = [(a, s * b) for a, b in [(-1.8, 1.1), (2.6, 1.1), (2.4, 2.9), (-4.4, 3.3)]]
            panel(m, poly, 3.1, hub=(0.4, s * 1.15), spokes=[(2.3, s * 2.8), (-4.0, s * 3.2), (0.0, s * 3.0)], M=M, inner=0.15, frame=0.11)
        m.cyl((1.6, -0.45, -0.2), (1.6, -0.45, -2.2), 0.09, 'steel', seg=8)
        m.cyl((1.6, -0.45, 0.4), (1.6, -0.45, -1.0), 0.16, 'impd', seg=10, bev=0.03)
    both(m, side)
    m.marks = {'exhaust': [[0.32, 0, 3.15, 0.2]], 'muzzle': [[1.6, -0.45, -2.2]], 'radius': 5.0}
    return m


def markings(g, S):
    from tex import ss, h1, mix
    p, n = g.p, g.n
    sol = g.is_('solar')
    alb, rough, metal, H = S['alb'], S['rough'], S['metal'], S['H']
    # solar cells: fine ribs running along the panel
    u, v = p[:, 2], p[:, 1]
    ang = np.arctan2(v, u)
    # choose rib direction per sextant
    k = np.floor((ang + math.pi) / (math.pi / 3))
    a = k * (math.pi / 3) + math.pi / 6
    w = u * np.cos(a) + v * np.sin(a); t = -u * np.sin(a) + v * np.cos(a)
    pitch = max(0.07, g.texel * 5)
    rib = np.abs((t / pitch) % 1 - 0.5) * 2
    cross = (np.abs((w / 0.6) % 1 - 0.5) * 2 > 0.95)
    cell = h1(np.floor(t / pitch), np.floor(w / 0.6), 3)
    val = (0.6 + 0.8 * cell) * (0.5 + 0.5 * ss(1.0, 0.6, rib)) * np.where(cross, 2.2, 1)
    alb[sol] = alb[sol] * val[sol][:, None]
    rough[sol] = 0.28 + 0.2 * cell[sol]
    H = np.where(sol, (1 - rib) * 0.004 + cross * 0.004, H)
    S.update(alb=alb, rough=rough, metal=metal, H=H)
    return S

PAINT = dict(cell=(0.9, 0.6), grime=0.7, chips=0.6, vary=0.22, bare=(0.3, 0.3, 0.32), dirt=(0.5, 0.48, 0.46), scale=0.8)
BAKE = dict(ao=1.5, bevel=0.04, lod=0.3, views=[(-0.6, 0.4, -1), (0.7, 0.3, 1), (1, 0.1, 0), (0.1, 0.2, -1)])
