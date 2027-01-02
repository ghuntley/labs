"""The excursion suit: a deep-sea diver's rig, thick with shielding."""
import numpy as np
from scipy import ndimage
from wear import *


def lathe(prof, c, n=32, sz=1.0, R=None):
    """prof: [(r, y)] bottom to top."""
    prof = np.asarray(prof, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    P = np.stack([np.sin(a)[None] * prof[:, :1], np.broadcast_to(prof[:, 1:], (len(prof), n)), np.cos(a)[None] * prof[:, :1] * sz], -1)
    g = orient(grid(P, True), np.stack([0 * P[..., 0].ravel(), P[..., 1].ravel(), 0 * P[..., 0].ravel()], 1))
    if R is not None: g.V = g.V @ R.T
    g.V = g.V + c; return g


def plate_paint(col, wear_=1.0):
    col = hexc(col)
    def f(c):
        n1 = fbm3(c.P, 12, 3, 7) - 0.5; n2 = fbm3(c.P, 140, 2, 8)
        chip = ss(0.72, 0.75, n2 + n1 * 0.3) * wear_
        c.shade *= 1 + n1 * 0.15
        c.fill(chip * 0.5, '#3a3a3c', rough=0.5, metal=0.6); c.h -= chip * 0.0006
        if 'gu' in c.g.va:
            u, v = c.get(c.g.va['gu']), c.get(c.g.va['gv']); e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
            c.line((e - 0.1) * 0.2, stitch=0)
            c.fill(ss(0.06, 0.0, e + n1 * 0.05) * 0.7, '#5a5a58', rough=0.35, metal=0.7)
            # rivets along the edges
            rv = np.hypot(((u * 8) % 1 - 0.5) / 8, np.minimum(v, 1 - v) - 0.06)
            c.fill(inside((0.012 - rv) * 0.2), '#3c3d40', rough=0.4, metal=0.8, lift=0.0015)
    return f


def pad_paint(accent):
    def f(c):
        C = c.C; arm = C['arm'] > 0.5; leg = (C['tl'] > 0.25) & ~arm
        along = np.where(arm, C['ta'] * 0.28, np.where(leg, C['tl'] * 0.43, c.y))
        around = np.where(arm, C['aa'] * 0.07, np.where(leg, C['al'] * 0.1, C['th'] * 0.2))
        joint = np.where(arm, np.exp(-((C['ta'] - 1) / 0.25) ** 2), np.where(leg, np.exp(-((C['tl'] - 1) / 0.18) ** 2), np.exp(-((c.ry - 1.05) / 0.06) ** 2)))
        rib = np.abs(np.sin(along * np.pi / 0.022))
        quilt = np.minimum(np.abs(np.sin((along + around) * np.pi / 0.07)), np.abs(np.sin((along - around) * np.pi / 0.07)))
        h = lerp(quilt ** 0.5 * 0.006, rib ** 0.7 * 0.006, ss(0.3, 0.7, joint))
        c.h += h; c.shade *= 0.7 + 0.3 * h / 0.006
        # faraday mesh showing between plates
        mesh = (np.sin((c.x + c.y) * 900) * np.sin((c.x - c.y + c.z) * 900)) > 0.3
        c.fill(mesh * ss(0.3, 0.7, joint) * 0.35, '#6d6a60', rough=0.5, metal=0.5)
        c.fill(inside(np.where(arm, 0.012 - np.abs((C['ta'] - 1.15) * 0.28), -1)), accent, rough=0.6)
        c.fill(inside(np.where(leg, 0.012 - np.abs((C['tl'] - 1.15) * 0.43), -1)), accent, rough=0.6)
        c.shade *= 1 + (fbm3(c.P, 10, 3, 2) - 0.5) * 0.3
    return f


def ring_paint(nc):
    def f(c):
        q = c.P - nc; a = np.arctan2(q[:, 0], q[:, 2])
        c.line(q[:, 1] + 0.005, stitch=0); c.line(q[:, 1] + 0.07, stitch=0)
        c.fill(inside(0.012 - np.abs(q[:, 1] + 0.037)), '#2a2b2e', rough=0.6, metal=0.2)
        bolt = np.hypot(((a * 16 / (2 * np.pi)) % 1 - 0.5) * 0.06, q[:, 1] + 0.08)
        c.fill(inside(0.006 - bolt), '#a09a88', lift=0.003)


def hose(c):
    r = 0.5 + 0.5 * np.sin(c.get(c.g.va['gv']) * 2 * np.pi * 50); c.h += r * 0.003; c.shade *= 0.7 + 0.4 * r


def shellpatch(S, src, field_pts, nu=12, nv=12, off=0.015, thick=0.015, dirn=(0, 0, -1.0), dome=0.01):
    return patch(S, field_pts, nu, nv, off, thick, dirn, src=src, lift=lambda U, V: dome * np.sin(np.pi * U) * np.sin(np.pi * V), back=False)


def rect(cx, cy, hw, hh, taper=0.0, rnd=0.0):
    def f(U, V):
        v = V * 2 - 1; u = U * 2 - 1
        w = hw * (1 + taper * v) * (1 - rnd * np.abs(v) ** 4)
        return cx + u * w, cy + v * hh
    return f


def limb_shell(F, src, b0, b1, t0, t1, a0, a1, off, thick=0.012, ref=(0, 0, 1.0), n=12, m=6):
    """A curved plate wrapped partway round a limb."""
    p0, p1 = F.J[b0], F.J[b1]; ax = norm(p1 - p0); f = norm(np.asarray(ref) - ax * (ax @ ref)); sd = np.cross(ax, f)
    Q = src.V - p0; L = np.linalg.norm(p1 - p0); t = Q @ ax / L; R = Q - np.outer(Q @ ax, ax)
    ang = np.arctan2(R @ sd, R @ f); r = np.linalg.norm(R, axis=1); ok = r < 0.2 * F.s
    A = np.linspace(a0, a1, n); T = np.linspace(t0, t1, m); G_ = np.zeros((m, n))
    for i, tt in enumerate(T):
        for j, aa in enumerate(A):
            k = ok & (np.abs(t - tt) < 0.08) & (np.abs((ang - aa + np.pi) % (2 * np.pi) - np.pi) < 0.3)
            G_[i, j] = r[k].max() if k.any() else 0.06
    G_ = ndimage.gaussian_filter(ndimage.maximum_filter(G_, 3), 1.2, mode='nearest')
    U, V = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m))
    rr = G_ + off + 0.006 * np.sin(np.pi * U) * np.sin(np.pi * V) - 0.008 * (np.abs(V * 2 - 1) ** 6)
    D = np.cos(A)[None, :, None] * f + np.sin(A)[None, :, None] * sd
    C = p0 + (T * L)[:, None, None] * ax
    P = C + D * rr[..., None]
    g = orient(grid(P), np.broadcast_to(C, P.shape).reshape(-1, 3))
    g = solidify(g, thick, back=False); g.W = src.W[cKDTree(src.V).query(g.V)[1]]
    return g


def helmet(F, hd, shellc, dark, accent, armour=0):
    k = max(hd.k, 0.97); c = hd.to(np.array([0, 0.285, 0.025]))
    R = np.array([0.165, 0.185, 0.19]) * k
    out = []
    # shell from the rim of the faceplate round to the back
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False); cx, cy = np.cos(th), np.sin(th)
    ox = np.sign(cx) * np.abs(cx) ** 0.75 * 0.70; oy = np.sign(cy) * np.abs(cy) ** 0.75 * 0.60 - 0.04
    D0 = np.stack([ox, oy, np.sqrt(1 - ox ** 2 - oy ** 2)], 1); back = np.array([0, 0, -1.0])
    ang = np.arccos(np.clip(D0 @ back, -1, 1))
    sl = lambda f: D0 * (np.sin((1 - f) * ang) / np.sin(ang))[:, None] + back * (np.sin(f * ang) / np.sin(ang))[:, None]
    P = np.array([sl(f) for f in np.linspace(0, 0.985, 14)])
    P[..., 1] = np.maximum(P[..., 1], -0.82)
    V = c + P * R
    sh = orient(grid(V, True), c)
    def hp(cv):
        plate_paint(shellc)(cv); q = (cv.P - c) / R
        cv.fill(inside(0.05 - np.abs(q[:, 0])), accent)
        cv.line((np.abs(q[:, 0]) - 0.55) * 0.17, stitch=0)
        cv.line((q[:, 2] + 0.3) * 0.17, stitch=0)
    out.append(Piece(attach(sh, bone='head'), shellc, 'hard', 0.42, 0.1, paint=hp, density=1.3))
    lin_ = G(c + (sh.V - c) * 0.96, sh.T[:, ::-1].copy(), sh.UV[:, ::-1].copy())
    out.append(Piece(attach(lin_, bone='head'), '#15161a', 'cloth', 0.9, density=0.15))
    rim = c + D0 * R
    out.append(Piece(attach(tube(rim, 0.016 * k, 8, closed=True, up=[0, 0, 1]), bone='head'), '#8a7f66', 'metal', 0.38, 1.0, density=0.6))
    out.append(Piece(attach(tube(c + sl(0.07) * R * 1.01, 0.008 * k, 6, closed=True, up=[0, 0, 1]), bone='head'), dark, 'metal', 0.4, 0.8, density=0.4))
    bolts = [ellipsoid(c + sl(0.035)[i] * R * 1.04, np.array([0.006] * 3) * k, 6, 4) for i in range(0, 40, 4)]
    out.append(Piece(attach(merge(bolts), bone='head'), '#a8a498', 'metal', 0.3, 1, density=0.3))
    # faceplate
    G2 = np.array([c + (D0 * [s_, s_, 1] + [0, -0.04 * (1 - s_), 0.28 * (1 - s_ ** 2)]) * R for s_ in np.linspace(1, 0.02, 7)])
    gl = orient(grid(G2, True), c)
    out.append(Piece(attach(gl, bone='head'), '#8090a0', 'glass', 0.10))
    # side fittings and the lamp
    for sg in (1, -1):
        e = c + np.array([sg * R[0] * 0.95, -0.02, -0.01])
        out.append(Piece(attach(tube([e, e + [sg * 0.03, 0, 0]], [0.05, 0.042], 20), bone='head'), dark, 'metal', 0.4, 0.8, density=0.5))
        out.append(Piece(attach(tube([e + [sg * 0.03, 0, 0], e + [sg * 0.04, 0, 0]], 0.025, 16), bone='head'), accent, 'hard', 0.4, density=0.4))
    lc = c + np.array([0.0, R[1] + 0.012, 0.05])
    out.append(Piece(attach(rbox(lc - [0, 0.018, 0], [0.03, 0.03, 0.05], 0.006, 1), bone='head'), dark, 'metal', 0.4, 0.8, density=0.3))
    out.append(Piece(attach(tube([lc - [0, 0, 0.04], lc + [0, 0, 0.04]], [0.02, 0.026], 16), bone='head'), '#55585c', 'metal', 0.35, 1, density=0.4))
    out.append(Piece(attach(ellipsoid(lc + [0, 0, 0.041], np.array([0.021, 0.021, 0.006]), 14, 6), bone='head'), '#fff2dc', 'glow', density=0.3))
    # breathing valve under the plate
    vc = c + np.array([0, -0.70, 0.70]) * R
    out.append(Piece(attach(tube([vc, vc + [0, -0.02, 0.035]], 0.03, 16), bone='head'), '#77746c', 'metal', 0.4, 1, density=0.4))
    return out, c, R, lc + [0, 0, 0.05]


def eva(F, hd, accent, armour=0, shellc='#8b8a84', dark='#34363a', pad='#4a4a48'):
    s = F.s; J = F.J; out = []
    field = lambda C: both(neckline(F, C, front=0.0, width=0.01), sleeves(C, 1.93), np.where(C['leg'] > 0.3, (1.75 - C['tl']) * 0.42, 1.0))
    ease = lambda C: (0.035 + 0.02 * (C['arm'] < 0.5) * ss(0.9, 1.2, C['y'] / s) - 0.012 * ss(1.2, 1.9, C['ta']) * C['arm'] + 0.005 * armour) * s
    g = shell(F, field, ease=ease, relax=24, drape=1.0, fall=0.1, loose=1.0, legs=0.8, leg_fall=0.15)
    g = subdivide(g); add_folds(g, F, 1.6, 11, 0.6); g = unwrap(g.decimate(6000), F)
    S_ = surf(g)
    out.append(Piece(hem(g, 0.006), pad, 'cloth', 0.85, paint=pad_paint(accent), folds=1.5, seed=11))
    PL = lambda gg, col=shellc, d=1.0: out.append(Piece(gg, col, 'hard', 0.45, 0.1, paint=plate_paint(col), density=d))
    MT = lambda gg, col='#8a877e', bone=None: out.append(Piece(attach(gg, g, bone=bone), col, 'metal', 0.38, 1.0, density=0.5))
    y = lambda v: float(F.y(v)); th = 0.016 + 0.008 * armour
    # corselet and breastplate
    PL(shellpatch(S_, g, rect(0, y(1.30), 0.17 * s, 0.12 * s, 0.15, 0.3), 12, 10, 0.03, th, dome=0.02))
    PL(shellpatch(S_, g, rect(0, y(1.30), 0.17 * s, 0.13 * s, 0.1, 0.3), 10, 8, 0.025, th, (0, 0, 1.0)))
    for i in range(3): PL(shellpatch(S_, g, rect(0, y(1.13 - i * 0.055), (0.12 - i * 0.01) * s, 0.024 * s), 10, 3, 0.022, 0.012, dome=0.006), dark if i % 2 else shellc)
    PL(shellpatch(S_, g, rect(0, y(0.90), 0.08 * s, 0.06 * s, 0.5, 0.2), 8, 6, 0.02, 0.012), dark)
    out.append(Piece(band(F, 0.985, 0.06 * s, 0.012, 0.012, 32, extra=g.V[np.abs(g.V[:, 0]) < 0.25 * s], zc=J['spine'][2]), '#2a2b2e', 'leather', 0.5, density=0.6))
    for a in (-1.3, -0.7, 0.7, 1.3):
        d = np.array([np.sin(a), 0, np.cos(a)]); p, n = on_surface(S_, np.array([[0, y(0.985), J['spine'][2]]]), 0.0, -d)
        q = g.V[(np.abs(g.V[:, 1] - y(0.985)) < 0.03) & (np.abs(g.V[:, 0]) < 0.3 * s)]; o = np.array([0, y(0.985), J['spine'][2]])
        rr = ((q - o) @ d).max()
        PL(attach(rbox(o + d * (rr + 0.03), [0.08 * s, 0.09 * s, 0.045], 0.01, 1, R=rot([0, 1, 0], a)), g), '#55575a', 0.6)
    # chest unit
    p, n = on_surface(S_, np.array([[0.0, y(1.27), 0.3]]), 0.06)
    out.append(Piece(attach(rbox(p[0], [0.15 * s, 0.09 * s, 0.05], 0.01, 1), bone='chest2'), '#3b3e43', 'hard', 0.4, 0.4, density=0.6))
    out.append(Piece(attach(rbox(p[0] + [-0.03, 0.012, 0.026], [0.06, 0.03, 0.006], 0.002, 1), bone='chest2'), hexc(accent) * 0.7, 'glow', density=0.3))
    for i in range(3): MT(tube([p[0] + [0.025 + i * 0.018, -0.02, 0.02], p[0] + [0.025 + i * 0.018, -0.02, 0.034]], 0.007, 8), bone='chest2')
    # limbs
    for sd, sg in (('L', 1), ('R', -1)):
        PL(limb_shell(F, g, 'ua' + sd, 'fa' + sd, -0.12, 0.42, -1.7, 1.7, 0.03 + 0.012 * armour, th, (0, 1, 0)))
        if armour: PL(limb_shell(F, g, 'ua' + sd, 'fa' + sd, 0.3, 0.62, -1.5, 1.5, 0.028, th, (0, 1, 0)), dark)
        PL(limb_shell(F, g, 'ua' + sd, 'fa' + sd, 0.5, 0.8, -1.2, 1.2, 0.015, 0.01, (0, 1, 0.3)), dark if not armour else shellc)
        PL(limb_shell(F, g, 'fa' + sd, 'hand' + sd, 0.25, 0.85, -2.6, 2.6, 0.016, 0.012, (0, 1, 0), 14))
        PL(limb_shell(F, g, 'th' + sd, 'sh' + sd, 0.3, 0.8, -1.4, 1.4, 0.02, th, (sg * 0.5, 0, 1)))
        PL(limb_shell(F, g, 'sh' + sd, 'ft' + sd, -0.12, 0.2, -1.1, 1.1, 0.03, th), dark)
        PL(limb_shell(F, g, 'sh' + sd, 'ft' + sd, 0.28, 0.6, -1.3, 1.3, 0.018, 0.012))
        w = lerp(J['fa' + sd], J['hand' + sd], 0.92); ax = np.array([sg, 0, 0.])
        a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
        MT(tube(w + np.stack([0 * a, np.cos(a), np.sin(a)], 1) * 0.058 * s, 0.012, 6, closed=True, up=ax))
    # gloves and boots
    gl = hands(F, '#2c2d30', True, lambda c: c.fill(inside(0.03 - np.abs((c.ax - J['handL'][0]) / s - 0.05)) * (c.N[:, 1] > 0), '#55575a', rough=0.4, lift=0.003))
    gl.g.V = gl.g.V + gl.g.N * 0.006 * s; out.append(gl)
    b = boots(F, '#3a3b3e', 0.36, 0.035)
    for sd in 'LR':
        f0 = J['ft' + sd]; q = b.g.V[(np.abs(b.g.V[:, 0] - f0[0]) < 0.1 * s) & (b.g.V[:, 1] < 0.06)]
        lo, hi = q.min(0), q.max(0)
        out.append(Piece(attach(rbox([(lo[0] + hi[0]) / 2, 0.02, (lo[2] + hi[2]) / 2], [hi[0] - lo[0] - 0.004, 0.035, hi[2] - lo[2] - 0.004], 0.016, 2), bone='ft' + sd), '#1c1c1e', 'rubber', 0.7, density=0.4))
    out.append(b)
    # life support
    q = g.V[(np.abs(g.V[:, 0]) < 0.1) & (np.abs(g.V[:, 1] - y(1.25)) < 0.1)]; bz = q[:, 2].min() - 0.11 * s; pc = np.array([0, y(1.24), bz])
    PL(attach(rbox(pc, [0.36 * s, 0.46 * s, 0.17 * s], 0.04, 2), bone='chest2'))
    for sg in (1, -1):
        t0 = pc + [sg * 0.1 * s, -0.2 * s, -0.1 * s]; t1 = pc + [sg * 0.1 * s, 0.2 * s, -0.1 * s]
        MT(tube([t0, t1], 0.05 * s, 16), '#9a9c9e', 'chest2')
        for t in (t0, t1): MT(ellipsoid(t, np.array([0.05, 0.03, 0.05]) * s, 12, 5), '#9a9c9e', 'chest2')
    out.append(Piece(attach(rbox(pc + [0, 0.12 * s, -0.09 * s], [0.03, 0.12 * s, 0.02], 0.005, 1), bone='chest2'), hexc(accent) * 0.7, 'glow', density=0.3))
    # helmet, collar ring, hoses
    hp, c, R, lamp = helmet(F, hd, shellc, dark, accent, armour); out += hp
    nc = np.array([0, c[1] - R[1] * 0.80, c[2] - 0.01])
    ring = lathe([(0.175, -0.10), (0.17, -0.06), (0.155, -0.045), (0.155, -0.03), (0.145, -0.02), (0.145, 0.02), (0.13, 0.03), (0.11, 0.03), (0.10, -0.05)], nc, 32, 1.05)
    ring.V = nc + (ring.V - nc) * s
    out.append(Piece(attach(ring, bone='chest2'), '#6e6c66', 'metal', 0.45, 0.9, paint=ring_paint(nc), density=0.8))
    for sg in (1, -1):
        path = spline([pc + [sg * 0.12 * s, 0.22 * s, 0.03], nc + [sg * 0.17 * s, 0.0, -0.12], nc + [sg * 0.2 * s, -0.05, 0.05], nc + [sg * 0.14 * s, -0.16 * s, 0.2 * s], p[0] + [sg * 0.07 * s, 0.02, 0]], 24)
        out.append(Piece(attach(tube(path, 0.017, 8), bone='chest2'), '#26272a', 'rubber', 0.6, paint=hose, density=0.6))
    return out, dict(suit=True, noHair=True, lamp=0.8, sockets={'lamp': dict(bone='head', pos=r4(lamp))})
