"""Things worn on the head, in template head space: spectacles, hats, helmets, a pipe. And the pressure suit."""
import numpy as np
from scipy import ndimage
from cut import *
import model

EYE = np.array([0.031, 0.302, 0.099])


def face_z(x, y):
    import hair
    return on_surface(hair.scalp().S, np.stack([np.atleast_1d(x), np.atleast_1d(y)], 1), 0.0)[0][:, 2]


def lens_mesh(O, c, bulge=0.002, rings=3, slot=1):
    """A shallow dome filling outline O."""
    n = len(O); V = [c + [0, 0, bulge]]
    for r in range(1, rings + 1):
        t = r / rings; V += list(c + (O - c) * t + [0, 0, bulge * (1 - t * t)])
    V = np.array(V); i = np.arange(n); j = (i + 1) % n; T = [np.stack([0 * i, 1 + i, 1 + j], 1)]
    for r in range(rings - 1):
        a, b = 1 + r * n + i, 1 + r * n + j
        T += [np.stack([a, a + n, b + n], 1), np.stack([a, b + n, b], 1)]
    T = np.concatenate(T); g = G(V, T, V[T][..., :2], slot)
    return g.flip() if fnormals(g.V, g.T)[:, 2].mean() < 0 else g


def glasses(n, w=0.025, h=0.018, e=0.6, rim=0.0018, deep=1.4, wrap=0.12, taper=0.1, arm=None, dy=-0.002, brow=0.0):
    """slots: 0 frame, 1 lens."""
    parts = []; t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    cx = 0.0095 + w + 0.001; cy = EYE[1] + dy
    c, s_ = np.cos(t), np.sin(t)
    ox = np.sign(c) * np.abs(c) ** e; oy = np.sign(s_) * np.abs(s_) ** e
    ox = np.where(oy < 0, ox * (1 + taper * oy), ox)
    X, Y = ox * w, oy * h
    # sit clear of brow and cheek
    z0 = np.clip(np.percentile(face_z(cx + X, cy + Y), 80) + 0.004, 0.121, 0.128)
    zf = lambda x, y: z0 - wrap * 4 * np.maximum(np.abs(x) - 0.01, 0) ** 1.3 - 0.1 * (cy - y)
    for sg in (1, -1):
        x, y = sg * (cx + X), cy + Y; O = np.stack([x, y, zf(x, y)], 1)
        r = rim * (1 + brow * ss(0.2, 0.8, oy))
        parts.append(tube(O, r, 6, closed=True, flat=deep, up=[0, 0, 1.]))
        parts.append(lens_mesh(O, np.array([sg * cx, cy, zf(cx, cy)])))
        # temple arm back over the ear
        k = np.argmin(np.abs(t - 0.35)); a = O[k]
        P = spline([a, a + [sg * 0.006, 0.001, -0.006], [sg * 0.073, cy + 0.006, 0.07], [sg * 0.076, 0.304, 0.03], [sg * 0.076, 0.300, 0.008], [sg * 0.071, 0.282, -0.004]], 16)
        parts.append(tube(P, arm or rim * 0.9, 5, flat=1.0))
        parts.append(ellipsoid([sg * 0.0085, cy - 0.006, z0 - 0.006], np.array([0.0015, 0.004, 0.0025]), 6, 4))
    bx = np.linspace(-1, 1, 9) * (cx - w * 0.93)
    parts.append(tube(np.stack([bx, cy + h * 0.35 + 0.003 * (1 - (bx / bx.max()) ** 2), zf(bx, cy) + 0.001], 1), rim * 0.9, 6))
    return head_finish(n, parts)


def lathe(th, r0, y0, prof, slot=0, zc_=None):
    """prof: rows of (radius scale or offset fn, height). Returns a closed-around surface."""
    zc_ = HC[2] if zc_ is None else zc_
    P = np.array([np.stack([np.sin(th) * (r0 * k + o), y0 + dy + 0 * th, zc_ + np.cos(th) * (r0 * k + o)], 1) for k, o, dy in prof])
    return orient(grid(P, True, slot=slot), np.array([0, np.mean(y0), zc_]))


def bowler(n):
    """slots: 0 felt, 1 band."""
    th = np.linspace(0, 2 * np.pi, 48, endpoint=False); y0 = 0.330 + 0.012 * np.cos(th)
    r0 = 1 / np.sqrt((np.sin(th) / 0.087) ** 2 + (np.cos(th) / 0.107) ** 2)
    H = 0.108
    prof = [(1, 0, 0), (1.01, 0, 0.025)] + [(np.cos(a) ** 0.75 * 1.01 + 0.002, 0, 0.025 + (H - 0.025) * np.sin(a) ** 0.9) for a in np.linspace(0.12, 1.56, 12)]
    crown = solidify(lathe(th, r0, y0, prof), 0.004)
    bandg = lathe(th, r0, y0, [(1, 0.002, 0.006), (1.005, 0.0022, 0.016), (1.01, 0.002, 0.028)], 1)
    side = np.abs(np.sin(th))
    rows = []
    for t, up in ((0, 0), (0.4, -0.003), (0.75, -0.002), (0.95, 0.002), (1.0, 0.007)):
        r = r0 + (0.030 + 0.006 * (1 - side)) * t
        rows.append(np.stack([np.sin(th) * r, y0 + 0.004 + up * (0.4 + side) + 0.002 * side * t, HC[2] + np.cos(th) * r], 1))
    b = grid(np.array(rows), True)
    if fnormals(b.V, b.T[:90])[:, 1].mean() < 0: b.flip()
    return head_finish(n, [crown, bandg, solidify(b, 0.004)])


def peaked_cap(n, emblem='star'):
    """slots: 0 cloth, 1 band, 2 peak, 3 badge."""
    rim = rimline(0.348, 0.328, 0.315)
    th = np.linspace(0, 2 * np.pi, 48, endpoint=False); r0 = ndimage.gaussian_filter1d(head_r(th, rim(th)), 2, mode='wrap') + 0.010; fr = np.cos(th)
    def ring(k, dy, tilt=0.0): return np.stack([np.sin(th) * r0 * k, rim(th) + dy + tilt * fr, HC[2] + np.cos(th) * r0 * k], 1)
    bandg = orient(grid(np.array([ring(1.0, 0), ring(1.0, 0.02), ring(1.01, 0.04)]), True, slot=1), HC)
    crown = orient(grid(np.array([ring(1.01, 0.04), ring(1.08, 0.055, 0.008), ring(1.2, 0.07, 0.018), ring(1.19, 0.076, 0.02), ring(0.85, 0.082, 0.015), ring(0.4, 0.086, 0.006), ring(0.02, 0.087)]), True), HC)
    visor = brim(ring(1.0, 0.004), lambda t: 0.05 * np.cos(np.clip(t / 1.2, -1, 1) * 1.57) ** 0.6 + 0.002, 0.022, 2, 0.004, 1.2)
    f = ring(1.1, 0.058, 0.01)[0] + [0, 0, 0.006]; R = basis([0, -0.3, 1])
    badge = insignia(f, R, 0.02, 3) if emblem == 'star' else star(f, R, 0.016, 3, 5, 0.004, 0.5)
    cord = tube(ring(1.03, 0.012)[np.r_[38:48, 0:11]], 0.003, 5, slot=3)
    return head_finish(n, [crown, bandg, visor, badge, cord])


def mian(n):
    """The flat-topped crown of an emperor, with strings of beads before and behind. slots: 0 black, 1 red, 2 gold, 3 beads."""
    rim = rimline(0.352, 0.335, 0.325)
    cap = dome_shell(rim, 0.012, 0.03, 10, 40, square=0.5, thick=0.004)
    th = np.linspace(0, 2 * np.pi, 40, endpoint=False); r0 = head_r(th, rim(th)) + 0.014
    parts = [cap, lathe(th, r0, rim(th), [(1, 0, 0.0), (1, 0.001, 0.008), (1, 0, 0.016)], 2)]
    c = np.array([0, 0.458, HC[2] + 0.01]); R = rot([1, 0, 0], 0.08)
    parts.append(rbox(c, [0.17, 0.008, 0.30], 0.003, 1, R, 0)); parts.append(rbox(c - [0, 0.006, 0], [0.165, 0.004, 0.295], 0.002, 1, R, 1))
    parts.append(tube([[-0.105, 0.41, HC[2]], [0.105, 0.41, HC[2]]], 0.0035, 6, slot=2))
    for z in (-0.145, 0.145):
        for x in np.linspace(-0.075, 0.075, 9):
            top = c + R @ [x, -0.006, z]
            parts.append(tube([top, top - [0, 0.066, 0]], 0.0008, 3, slot=1))
            for i in range(5): parts.append(ellipsoid(top - [0, 0.012 + i * 0.013, 0], np.full(3, 0.0038), 6, 4, slot=3 if i % 2 else 2))
    return head_finish(n, parts)


def pipe(n):
    """slots: 0 bowl, 1 stem."""
    m = np.array([0.017, 0.231, 0.124])
    P = spline([m, m + [0.014, -0.006, 0.02], m + [0.03, -0.018, 0.04], m + [0.042, -0.024, 0.052]], 10)
    b = P[-1] + [0.008, -0.002, 0.008]
    prof = [(0.004, -0.012), (0.011, -0.008), (0.014, 0.004), (0.0145, 0.018), (0.014, 0.026), (0.010, 0.026), (0.009, 0.016)]
    bowl = tube([b + [0, y, 0] for _, y in prof], [r for r, _ in prof], 14)
    return head_finish(n, [bowl, tube(P, np.linspace(0.003, 0.005, 10), 6, slot=1), tube([P[-2], b], 0.007, 8)])


def earrings(n):
    return head_finish(n, [ellipsoid([sg * 0.077, 0.243, 0.02], np.full(3, 0.004), 8, 6) for sg in (1, -1)])


# ------------------------------------------------------------------ pressure suit
HMC = np.array([0.0, 0.290, 0.035]); HMR = np.array([0.118, 0.145, 0.150])


def helmet(n):
    """slots: 0 shell, 1 trim, 2 visor, 3 lamp, 4 lining, 5 fittings."""
    nu, nv = 48, 28
    A, Bq = np.meshgrid(np.linspace(0, 2 * np.pi, nu, endpoint=False), np.linspace(-0.95, 1.55, nv), indexing='ij')
    def at(a, b, k=1.0):
        d = np.stack([np.cos(b) * np.sin(a), np.sin(b), np.cos(b) * np.cos(a)], -1)
        return HMC + d * HMR * k
    W_, H_, C_ = 1.05, 0.64, -0.10
    e = lambda a, b: ((np.abs(((a + np.pi) % (2 * np.pi) - np.pi)) / W_) ** 3 + (np.abs(b - C_) / H_) ** 3) ** (1 / 3)
    # the seam runs down the back
    A2 = A + np.pi
    g = orient(grid(at(A2, Bq).transpose(1, 0, 2), True), HMC)
    f = e(A2, Bq).T.ravel() - 1
    sh = cut(g, f)
    parts = [solidify(sh, 0.008, 4)]
    t = np.linspace(0, 2 * np.pi, 64, endpoint=False); ca, sa = np.cos(t), np.sin(t)
    oa = np.sign(ca) * np.abs(ca) ** (2 / 3) * W_; ob = C_ + np.sign(sa) * np.abs(sa) ** (2 / 3) * H_
    parts.append(tube(at(oa, ob, 1.0), 0.008, 8, closed=True, slot=1))
    # visor
    rows = [at(oa * k, C_ + (ob - C_) * k, 1.0 + 0.03 * (1 - k * k)) for k in (1.0, 0.8, 0.6, 0.4, 0.2, 0.02)]
    parts.append(orient(grid(np.array(rows), True, slot=2), HMC))
    # neck ring
    parts.append(tube(at(np.linspace(0, 2 * np.pi, 40, endpoint=False), np.full(40, -0.93), 1.03), 0.012, 8, closed=True, slot=1))
    for sg in (1, -1):
        p = at(np.array(sg * 1.25), np.array(0.25)); d = norm(p - HMC)
        parts.append(rbox(p, [0.03, 0.022, 0.04], 0.006, 1, basis([0, 0, 1.]), 1)); parts.append(disc(p + [0, 0, 0.02], [0, 0, 1.], 0.009, 0.004, 3, 10))
        p = at(np.array(sg * 1.57), np.array(-0.15)); parts.append(disc(p, [sg, 0, 0.], 0.03, 0.010, 5, 16))
    q = np.linspace(0.62, 3.6, 14)
    parts.append(tube(np.stack([np.zeros(14), np.sin(q), np.cos(q)], 1) * HMR * 1.01 + HMC, 0.010, 6, flat=0.4, up=[1, 0, 0.], slot=1))
    g, mp = head_finish(n, parts)
    return g, mp


def hood(n):
    """The close cap worn under a helmet."""
    H = model.head(); V = H.V; x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]
    # everything but an oval over the face
    e = np.sqrt((x / 0.062) ** 2 + ((y - 0.268) / 0.084) ** 2)
    f = np.maximum((e - 1) * 0.07, 0.04 - z); f = np.minimum(f, y - 0.13)
    T = H.T[H.faces(H.g('skin_exterior'))]
    g = cut(G(V.copy(), T), smooth(f, __import__('lids').adj(), 6))
    import lids
    Vs = smooth(V, lids.adj(), 40, 0.7, smooth(H.g('ears').astype(float), lids.adj(), 8))
    S = Surface(Vs, T); g = g.decimate(2500); ti, bw, _ = S.closest(g.V); g.V = S.point(ti, bw)
    g.V = smooth_boundary(smooth(g.V, g.A, 6), g.T, 12); g.V = g.V + g.N * 0.007
    g.V = Surface(V, T).push_out(g.V, 0.003)
    g.UV = g.V[g.T][..., [0, 1]]
    return head_finish(n, [solidify(g, 0.003)])


def spacesuit(F, n, seed=90, bulk=1.0):
    """slots: 0 fabric, 1 hard shell, 2 trim, 3 joints and gloves, 4 lamps, 5 metal."""
    from wardrobe import onepiece
    s = F.s; k = bulk
    g, N = onepiece(F, 0.026 * k, 0.02 * k, 0.024 * k, seed, 0.8, 6500, 1.97, 1.85, 1.0, 0.9, 0.02, hang_=0.8)
    parts = [g]
    # hard upper torso
    tor = top(F, 1.17, -0.01, 0.045 * k + 0.006, 1.0, 1.0, 0, seed, 2500, fall=0.1, front=0.0, rise=0.0); tor.set(1); tor.meta.update(nohem=False, fold=0.0)
    parts.append(tor)
    A = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    RP = N.at(N.base(A) + 0.012 * s, A, 0.04 * s); RP[:, 1] = lerp(RP[:, 1], RP[:, 1].mean(), 0.5)
    ring = tube(RP, 0.016 * s, 8, closed=True, slot=5); parts.append(bind(ring, g))
    parts.append(stand_collar(N, g, 0.04, 0.03, 0, 0.012, slot=3, thick=0.012))
    # chest pack and life support
    p, _ = on_front(tor, 0, float(F.y(1.29)), 0.0)
    parts.append(attach(rbox(p + [0, 0, 0.015], np.array([0.17, 0.10, 0.05]) * s, 0.012, 2, slot=1), bone='upperChest'))
    parts.append(attach(rbox(p + [0, 0.01, 0.041 * s], np.array([0.10, 0.045, 0.006]) * s, 0.002, 1, slot=3), bone='upperChest'))
    for i in range(3): parts.append(attach(rbox(p + np.array([-0.03 + i * 0.03, 0.012, 0.045]) * s, np.array([0.018, 0.012, 0.004]) * s, 0.001, 1, slot=4 if i != 1 else 2), bone='upperChest'))
    pb, _ = on_front(tor, 0, float(F.y(1.28)), 0.0, True)
    parts.append(attach(rbox(pb - [0, 0.02, 0.06 * s], np.array([0.32, 0.44, 0.15]) * s, 0.035, 2, slot=1), bone='upperChest'))
    parts.append(attach(rbox(pb - [0, -0.08 * s, 0.135 * s], np.array([0.22, 0.03, 0.01]) * s, 0.004, 1, slot=2), bone='upperChest'))
    for sg in (1, -1): parts.append(attach(tube([pb + np.array([sg * 0.17, -0.18, -0.07]) * s, pb + np.array([sg * 0.17, -0.24, -0.07]) * s], [0.02 * s, 0.028 * s], 10, slot=5), bone='upperChest'))
    parts.append(belt(F, 1.06, 0.06 * s, 0.012, g, True, 3, 5))
    for sd, sg in (('L', 1), ('R', -1)):
        parts += [limb_over(F, g, sd, 'arm', 1.93, 0.03 * s, 0.008, 5, 0.01), limb_over(F, g, sd, 'arm', 0.45, 0.05 * s, 0.006, 2, 0.006),
                  limb_over(F, g, sd, 'arm', 1.0, 0.09 * s, 0.005, 3, 0.006), limb_over(F, g, sd, 'leg', 1.0, 0.11 * s, 0.006, 3, 0.008),
                  limb_over(F, g, sd, 'leg', 0.5, 0.04 * s, 0.006, 2, 0.006), limb_over(F, g, sd, 'leg', 1.72, 0.05 * s, 0.012, 5, 0.01)]
        # shoulder cap
        c = F.J['upperArm' + sd] + np.array([sg * 0.03, 0.02, 0]) * s
        cap = ellipsoid(c, np.array([0.075, 0.07, 0.08]) * s * (0.8 + 0.2 * k), 14, 8, slot=1)
        cap = cut(cap, (cap.V - c) @ norm([sg * 0.7, 0.7, 0]) + 0.0)
        parts.append(attach(solidify(cap, 0.008), g))
    gl, _ = gloves(F, n, 1.9, 0.006); gl.set(3); gl.meta['fold'] = 0; parts.append(gl)
    # boots
    import topo
    bt = topo.body_topo(); V = F.V[bt.vid]; T = bt.wtris(0)
    bo = cut(G(V.copy(), T.copy(), bt.uv[bt.L[0]], 3, F.Wh[bt.vid].copy()), F.y(0.24) - V[:, 1])
    bo.V = smooth(bo.V, bo.A, 12); bo.V = bo.V + norm(smooth(bo.N, bo.A, 4)) * 0.022 * s
    bo.V = F.S.push_out(bo.V, 0.012); bo.V[:, 1] = np.maximum(bo.V[:, 1], -0.005)
    C = coords(bo, F); bo.V += norm(bo.N) * (0.02 * ss(F.y(0.1), F.y(0.2), bo.V[:, 1]))[:, None]
    parts.append(bo.decimate(1600))
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.002, B.texel)
        a = armm(B); l = B.main & (C['leg'] > 0.5)
        for m, t, c0 in ((a, C['ta'], 1.0), (l, C['tl'], 1.0), (a, C['ta'], 0.2)):
            kk = m * np.exp(-((t - c0) / 0.25) ** 2); r = np.sin(t * 90)
            B.h += kk * r * 0.003; B.shade *= 1 - 0.12 * kk * (r * 0.5 + 0.5)
        B.h += (B.main & (C['arm'] < 0.3)) * np.exp(-((y - F.y(1.12)) / 0.05) ** 2) * np.sin(y * 250) * 0.003
        sh = B.slot == 1
        B.seam(np.where(sh & (B.pid == 1), y - F.y(1.40) + C['ax'] * 0.3, 1), w, 0.002, 0)
        B.seam(np.where(sh & (B.pid == 1), C['ax'] - 0.12 * s, 1), w, 0.002, 0)
    return finish(F, n, parts, p, seed, 1.0, 512, 0.008, 'suit')
