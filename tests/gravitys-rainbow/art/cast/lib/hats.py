"""Headwear of the forties, built in template head space. Badges are plain discs and ovals."""
import numpy as np
from scipy import ndimage
from outfits import *
from scalp import surface


def _ring(th, r, y): return np.stack([np.sin(th) * r, y + 0 * th, HC[2] + np.cos(th) * r], 1)
def _wrap(th): return np.abs((th + np.pi) % (2 * np.pi) - np.pi)


def _close(g, P, cols, slot=0):
    ci = len(g.V); ring = np.arange(cols) + len(g.V) - cols
    g.V = np.concatenate([g.V, P[-1].mean(0)[None]]); g.va = {k: np.concatenate([a, a[-1:]]) for k, a in g.va.items()}
    cap = np.stack([np.full(cols, ci), ring, np.roll(ring, -1)], 1)
    if fnormals(g.V, cap)[:, 1].mean() < 0: cap = cap[:, ::-1]
    g.T = np.concatenate([g.T, cap]); g.UV = np.concatenate([g.UV, np.zeros((cols, 3, 2)) + g.UV[-1, 0]]); g.slot = np.concatenate([g.slot, np.full(cols, slot)])
    return g


def _fit(th, y, gap):
    r = head_r(th, y); return np.maximum(ndimage.gaussian_filter1d(r, 2, mode='wrap') + gap, r + gap * 0.7)


def _up(g):
    if fnormals(g.V, g.T)[:, 1].mean() < 0: g.flip()
    return g


def _clear(P, gap=0.008):
    """Keep a hat's crown outside the skull."""
    from scalp import dome, to_sph, grid_lookup, from_sph, C0
    a, b, r = to_sph(P); need = grid_lookup(dome(), a, b) + gap
    return C0 + from_sph(a, b) * np.maximum(r, need)[..., None]


def brimmed(n, H=0.105, W=0.058, curl=0.014, droop=0.014, crease=0.022, pinch=0.2, taper=0.86, gap=0.013, rim=(0.348, 0.330, 0.318), bandh=0.032, cols=44, tilt=0.0, back_up=0.012):
    """A felt hat with a creased crown and a snapped brim. slots: 0 felt, 1 band."""
    rl = rimline(*rim); th = np.linspace(0, 2 * np.pi, cols, endpoint=False)
    y0 = rl(th); r0 = _fit(th, y0, gap)
    top_y = 0.407 + (H - 0.07); P = []
    for t in np.linspace(0, 1, 13):
        k = lerp(1.0, taper, ss(0, 0.8, t)) * (1 - ss(0.72, 1.0, t) * 0.97)
        fr = np.exp(-((_wrap(th) - 0.7) / 0.35) ** 2)
        r = r0 * k * (1 - pinch * fr * ss(0.2, 0.8, t))
        y = lerp(y0, top_y, np.minimum(1, t / 0.8) ** 0.9) + 0.01 * ss(0.75, 1, t)
        q = _ring(th, r, y); q[:, 1] -= crease * np.exp(-(q[:, 0] / 0.03) ** 2) * ss(0.55, 1.0, t)
        P.append(q)
    P = np.array(P); P[1:] = _clear(P[1:])
    crown = solidify(_close(orient(grid(P, True), HC), P, cols), 0.004)
    side = np.abs(np.sin(th)) ** 2; fr, bk = np.maximum(np.cos(th), 0), np.maximum(-np.cos(th), 0)
    B = [_ring(th, r0 + W * t, y0 + 0.004 + curl * side * t ** 2.2 - droop * fr * t ** 1.5 + back_up * bk * t ** 2) for t in np.linspace(0, 1, 7)]
    b = solidify(_up(grid(np.array(B), True)), 0.004)
    edge = tube(B[-1] - [0, 0.002, 0], 0.0025, 5, closed=True)
    rb = r0 * lerp(1, taper, ss(0, 0.8, bandh / (H * 1.3)))
    bd = solidify(orient(grid(np.array([_ring(th, r0 + 0.003, y0 + 0.004), _ring(th, rb + 0.003, y0 + 0.004 + bandh)]), True, slot=1), HC), 0.003)
    j = cols // 4; bow = rbox(_ring(th[j:j + 1], r0[j:j + 1] + 0.006, y0[j:j + 1] + 0.004 + bandh / 2)[0], [0.006, bandh * 0.9, 0.04], 0.002, 1, slot=1)
    g, mp = head_finish(n, [crown, b, edge, bd, bow])
    if tilt: g.V = (g.V - HC) @ rot([0, 0, 1], tilt).T + HC
    return g, mp


def fedora(n): return brimmed(n)
def homburg(n): return brimmed(n, 0.11, 0.05, 0.02, -0.012, 0.018, 0.03, 0.9, back_up=0.016, bandh=0.035)


def peaked_cap(n, wide=1.22, rise=0.012, bandh=0.040, peak=0.055, crush=0.0, gap=0.013, rim=(0.344, 0.332, 0.326)):
    """Officer's service cap. slots: 0 crown, 1 band, 2 peak and chinstrap, 3 badge."""
    rl = rimline(*rim); cols = 56; th = np.linspace(0, 2 * np.pi, cols, endpoint=False); r0 = _fit(th, rl(th), gap); fr = np.cos(th)
    sag = crush * np.abs(np.sin(th)) ** 2
    ring = lambda k, dy, tilt=0.0: _ring(th, r0 * (1 + (k - 1) * (1 - 0.5 * sag)), rl(th) + dy + tilt * fr - 0.02 * sag * (dy > bandh + 0.005))
    bandg = solidify(orient(grid(np.array([ring(1.0, 0), ring(1.0, bandh / 2), ring(1.01, bandh)]), True, slot=1), HC), 0.004)
    b = bandh
    P = np.array([ring(1.01, b), ring(1.05, b + 0.008, rise * 0.3), ring(lerp(1, wide, 0.6), b + 0.018, rise * 0.7), ring(wide, b + 0.026, rise), ring(wide * 0.99, b + 0.031, rise * 1.05),
                  ring(wide * 0.9, b + 0.036, rise), ring(0.85, b + 0.042, rise * 0.8), ring(0.5, b + 0.046, rise * 0.4), ring(0.1, b + 0.048)])
    # lift the whole crown until the skull fits beneath it
    from scalp import dome, to_sph, grid_lookup
    need = 0.0
    for _ in range(12):
        a, b_, r = to_sph(P[5:] + [0, need, 0])
        if (r - grid_lookup(dome(), a, b_)).min() > 0.006: break
        need += 0.003
    P[1:] += (np.array([0.3, 0.6, 1, 1, 1, 1, 1, 1])[:, None, None] * need) * [0, 1, 0]
    crown = _close(orient(grid(P, True), HC), P, cols)
    visor = brim(ring(1.0, 0.004), lambda t: peak * np.cos(np.clip(t / 1.25, -1, 1) * 1.57) ** 0.6 + 0.002, 0.028, 2, 0.004, 1.25, 6)
    k = _wrap(th) < 1.35; o = np.argsort(((th[k] + np.pi) % (2 * np.pi)) - np.pi)
    chin = tube(ring(1.03, 0.011)[k][o], 0.0025, 6, flat=2.2, up=[0, 1, 0.], slot=2)
    f = P[2][0]; d = norm(np.cross([1, 0, 0.], P[3][0] - P[1][0])); d = d if d[2] > 0 else -d
    badge = ellipsoid(f + d * 0.004, np.array([0.004, 0.015, 0.012]), 12, 6, frame(d, [0, 1, 0]), 3)
    studs = [ellipsoid(ring(1.04, 0.011)[i], np.full(3, 0.005), 8, 5, slot=3) for i in (11, cols - 11)]
    return head_finish(n, [crown, bandg, visor, chin, badge] + studs)


def side_cap(n):
    """Folding field service cap, worn tilted to the right. slots: 0 cloth, 1 buttons."""
    rl = rimline(0.350, 0.335, 0.325); cols = 48; th = np.linspace(0, 2 * np.pi, cols, endpoint=False); y0 = rl(th); r0 = _fit(th, y0, 0.012)
    P = []
    for t in np.linspace(0, 1, 12):
        q = _ring(th, r0, lerp(y0, 0.44, t))
        q[:, 0] *= 1 - 0.95 * t ** 2.0; q[:, 2] = HC[2] + (q[:, 2] - HC[2]) * (1 + 0.10 * t)
        q[:, 1] -= 0.025 * t * np.abs(np.cos(th)) ** 3
        P.append(q)
    P = np.array(P); P[1:] = _clear(P[1:], 0.006)
    crown = _close(orient(grid(P, True), HC), P, cols)
    flap = solidify(orient(grid(np.array([_ring(th, r0 + 0.005, y0 - 0.002), _ring(th, r0 + 0.004, y0 + 0.02), _ring(th, r0 * 0.98 + 0.004, y0 + 0.036 + 0.010 * np.cos(th))]), True), HC), 0.004)
    btn = [ellipsoid(_ring(np.array([0.12]), r0[:1] + 0.008, y0[:1] + dy)[0], np.full(3, 0.006), 8, 5, slot=1) for dy in (0.015, 0.035)]
    g, mp = head_finish(n, [crown, flap] + btn)
    g.V = (g.V - HC) @ rot([0, 0, 1], 0.12).T + HC
    return g, mp


def flat_cap(n):
    """Soft tweed cap pulled forward over a short peak."""
    rl = rimline(0.350, 0.332, 0.318); cols = 48; th = np.linspace(0, 2 * np.pi, cols, endpoint=False); y0 = rl(th); r0 = _fit(th, y0, 0.012); fr = np.cos(th)
    P = []
    for t in np.linspace(0, 1, 14):
        a = t * np.pi / 2
        bulge = 1 + 0.10 * np.sin(np.pi * min(1, t * 1.5))
        k = bulge * max(np.cos(a), 0.04) ** 0.8
        y = lerp(y0, 0.428, np.sin(a) ** 0.8)
        q = _ring(th, r0 * k, y)
        f = ss(0.0, 0.13, q[:, 2] - HC[2] + 0.02)
        q[:, 1] -= 0.045 * f * np.sin(a) * 0.9
        q[:, 2] += 0.035 * np.sin(np.pi * t) * np.maximum(fr, 0)
        P.append(q)
    P = np.array(P); P[1:] = _clear(P[1:], 0.008)
    P[1:-1] = ndimage.gaussian_filter(P, (0.8, 1.0, 0), mode=('nearest', 'wrap', 'nearest'))[1:-1]
    crown = _close(orient(grid(P, True), HC), P, cols)
    v = brim(_ring(th, r0, y0 + 0.004), lambda t: 0.05 * np.cos(np.clip(t / 1.2, -1, 1) * 1.57) ** 0.6 + 0.002, 0.018, 0, 0.006, 1.2)
    return head_finish(n, [crown, v])


def chin_strap(width=0.012, thick=0.0022, gap=0.002, slot=1, top_=0.318):
    S = surface()
    half = np.array([[0.076, top_, 0.044], [0.075, 0.290, 0.044], [0.072, 0.262, 0.045], [0.067, 0.236, 0.049], [0.059, 0.217, 0.057],
                     [0.048, 0.202, 0.070], [0.034, 0.190, 0.086], [0.017, 0.183, 0.099]])
    P = spline(np.vstack([half, [[0, 0.180, 0.104]], half[::-1] * [-1, 1, 1]]), 41)
    free = ss(0.285, 0.315, P[:, 1])[:, None]; top = P + np.sign(P) * [0.014, 0, 0]
    for _ in range(12):
        ti, bw, _ = S.closest(P); q = S.point(ti, bw); N = norm(S.interp(S.N, ti, bw))
        P = lerp(q + N * (gap + thick), top, free); P[1:-1] = 0.5 * P[1:-1] + 0.25 * (P[:-2] + P[2:])
    ti, bw, _ = S.closest(P); N = norm(ndimage.gaussian_filter1d(norm(S.interp(S.N, ti, bw)), 2.0, axis=0, mode='nearest'))
    t = norm(np.gradient(P, axis=0)); sd = norm(np.cross(t, N)); N = norm(np.cross(sd, t))
    w = (width * (1 + 0.4 * np.exp(-(P[:, 0] / 0.02) ** 2)))[:, None]
    g = grid(np.stack([P - sd * w / 2 - N * 0.0008, P, P + sd * w / 2 - N * 0.0008], 1), slot=slot)
    if (g.N * np.repeat(N, 3, 0)).sum() < 0: g.flip()
    return solidify(g, thick)


def _letter_w(P):
    x, y = P[:, 0], P[:, 1] - 0.385; pts = [(-0.022, 0.016), (-0.011, -0.016), (0, 0.008), (0.011, -0.016), (0.022, 0.016)]; d = np.full(len(P), 1.0)
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a), np.array(b); e = b - a; q = np.stack([x, y], 1) - a; t = np.clip(q @ e / (e @ e), 0, 1)
        d = np.minimum(d, np.linalg.norm(q - t[:, None] * e, axis=1))
    return ss(0.0045, 0.003, d) * (P[:, 2] > 0.05)


def tin_hat(n, letter=True):
    """Shallow steel helmet with a broad brim. The warden's carries a painted W."""
    cols = 56; th = np.linspace(0, 2 * np.pi, cols, endpoint=False); rl = rimline(0.352, 0.345, 0.338); y0 = rl(th); r0 = _fit(th, y0, 0.022)
    r0 = lerp(r0, r0.mean(), 0.5)
    prof = [(0.052, -0.012), (0.05, -0.010), (0.03, -0.004), (0.012, 0.002), (0.003, 0.008)] + [(0.0, 0.0)]
    P = [_ring(th, r0 + dr, y0 + dy) for dr, dy in prof[:-1]]
    for a in np.linspace(0.15, 1.5, 12): P.append(_ring(th, r0 * np.cos(a) ** 0.9, y0 + 0.012 + (0.435 - y0 - 0.012) * np.sin(a)))
    P = np.array(P); P[5:] = _clear(P[5:], 0.012)
    g = solidify(_close(orient(grid(P, True), HC), P, cols), 0.004)
    parts = [g, tube(P[0] - [0, 0.002, 0], 0.003, 5, closed=True), ellipsoid(P[-1].mean(0), np.array([0.008, 0.004, 0.008]), 8, 5), chin_strap(top_=0.35)]
    def p(Q, sl):
        nz = fbm3(Q, 80, 3, 7)
        return (nz - 0.5) * 0.0006, 0.9 + 0.2 * nz, (_letter_w(Q) * (sl == 0)) if letter else np.zeros(len(Q))
    return head_finish(n, parts, p, 512)


def steel_helmet(n):
    """Rounded steel helmet of a 1945 sentry."""
    rim = rimline(0.348, 0.305, 0.285)
    g = dome_shell(rim, 0.022, 0.016, 14, 48, flare=0.014, thick=0.005)
    return head_finish(n, [g, tube(g.rim, 0.004, 5, closed=True), chin_strap(top_=0.35)])


def horned(n):
    """Opera helmet with horns. slots: 0 metal, 1 trim, 2 horns."""
    rim = rimline(0.345, 0.322, 0.30)
    g = dome_shell(rim, 0.022, 0.014, 14, 48, thick=0.006)
    parts = [g, tube(g.rim, 0.009, 6, closed=True, slot=1)]
    a = np.linspace(-1.3, 1.3, 16)
    S = surf(g); Q = np.stack([0 * a, 0.30 + np.cos(a) * 0.2, 0.02 + np.sin(a) * 0.2], 1)
    ti, bw, _ = S.closest(Q); P = S.point(ti, bw); P = P + norm(P - HC) * 0.003
    parts.append(tube(P[1:-1], 0.008, 6, slot=1))
    for i in range(0, 48, 4): parts.append(ellipsoid(g.rim[i] + norm((g.rim[i] - HC) * [1, 0, 1]) * 0.009, np.full(3, 0.004), 6, 4, slot=1))
    for sg in (1, -1):
        t = np.linspace(0, 1, 16)
        path = spline([[sg * 0.09, 0.375, 0.02], [sg * 0.15, 0.385, 0.02], [sg * 0.19, 0.43, 0.03], [sg * 0.185, 0.50, 0.05], [sg * 0.16, 0.55, 0.06]], 16)
        parts.append(tube(path, (0.027 * (1 - t) ** 0.8 + 0.002) * (1 + 0.06 * np.sin(t * 40)), 12, slot=2))
        parts.append(tube(path[:3], 0.032, 12, slot=1))
    return head_finish(n, parts)


def spectacles(n, r=0.021, thick=0.0022, sq=2.4):
    """Round spectacles of the forties. slots: 0 frame, 1 lenses."""
    import gnm
    H = gnm.head(); L = gnm.landmarks(H.V); e = H.J[2]; parts = []
    z = max(e[2] + 0.026, L[28][2] - 0.004)
    a = np.linspace(0, 2 * np.pi, 32, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    ox = np.sign(ca) * np.abs(ca) ** (2 / sq) * r * 1.08; oy = np.sign(sa) * np.abs(sa) ** (2 / sq) * r * 0.95
    for sg in (1, -1):
        c = np.array([sg * (e[0] + 0.002), e[1] - 0.001, z])
        ring = c + np.stack([ox, oy, -0.006 * np.maximum(ox * sg, 0) / r], 1)
        parts.append(tube(ring, thick, 6, closed=True, flat=1.0))
        lens = G(np.vstack([c + [0, 0, 0.001], ring]), np.stack([np.zeros(32, int), np.arange(32) + 1, (np.arange(32) + 1) % 32 + 1], 1), slot=1)
        if fnormals(lens.V, lens.T)[:, 2].mean() < 0: lens.flip()
        parts.append(lens)
        o = ring[0] if sg > 0 else ring[16]
        side = head_r(np.array([1.3]), np.array([0.31]))[0]
        path = spline([o + [0, 0.004, 0], [sg * 0.068, e[1] + 0.006, z - 0.03], [sg * max(side + 0.006, 0.076), 0.304, 0.03], [sg * 0.074, 0.285, 0.0]], 12)
        parts.append(tube(path, thick * 0.8, 5))
    i0 = e[0] + 0.002 - r * 1.08
    parts.append(tube(spline([[-i0, e[1] + 0.004, z], [0, e[1] + 0.010, z + 0.004], [i0, e[1] + 0.004, z]], 8), thick * 0.9, 6))
    return head_finish(n, parts)


def pipe(n):
    """A briar pipe held in the corner of the mouth. slots: 0 bowl, 1 stem."""
    import gnm
    H = gnm.head(); L = gnm.landmarks(H.V); m = (L[62] + L[66]) / 2
    o = m + [-0.014, 0, -0.006]
    path = spline([o, o + [-0.012, -0.012, 0.035], o + [-0.022, -0.03, 0.065], o + [-0.028, -0.036, 0.088]], 12)
    stem = tube(path[:8], np.linspace(0.003, 0.005, 8), 8, slot=1)
    shank = tube(path[7:], np.linspace(0.006, 0.009, 5), 10)
    c = path[-1] + [-0.002, -0.012, 0.012]
    prof = [(0.004, 0.0), (0.012, 0.004), (0.017, 0.014), (0.018, 0.03), (0.0175, 0.045), (0.012, 0.045), (0.011, 0.036)]
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    P = np.array([c + np.stack([np.cos(a) * r, np.full(16, h), np.sin(a) * r], 1) for r, h in prof])
    bowl = grid(P, True)
    if (fnormals(bowl.V, bowl.T[:32]) * ((bowl.V[bowl.T[:32]].mean(1) - c) * [1, 0, 1])).sum() < 0: bowl.flip()
    bowl.slot[-64:] = 1
    return head_finish(n, [stem, shank, bowl])
