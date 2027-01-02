"""Fitted collars, cuffs, belts and ties.
Adapted from tests/the-matrix/cast/build/office.py."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from outfits import *

WAIST = 1.025


class Neck:
    """The neck measured where a collar sits."""
    def __init__(self, F, h0=0.004, drop=0.012):
        self.F = F; s = self.s = F.s; nk = F.nk
        self.up = nk['up']; self.f = norm(np.array([0, 0, 1.]) - self.up * self.up[2]); self.c = nk['c']
        self.h0, self.drop = h0 * s, drop * s
        h, th, x, z = F.neck_coords(F._neckP); r = np.hypot(x, z)
        self.A = np.linspace(-np.pi, np.pi, 72, endpoint=False)
        self.H = np.linspace(-0.01, 0.05, 7) * s
        R = np.zeros((len(self.H), len(self.A)))
        for i, hh in enumerate(self.H):
            k = (np.abs(h - hh) < 0.008) & (r < 0.1 * s)
            for j, a in enumerate(self.A):
                m = np.abs((th[k] - a + np.pi) % (2 * np.pi) - np.pi) < 0.16
                R[i, j] = np.percentile(r[k][m], 92) if m.sum() > 2 else 0.065 * s
        # the trapezius flares out low at the sides; a collar stands clear of it
        R = np.minimum(R, R[4:5] + 0.008 * s)
        R = (R + np.roll(R[:, ::-1], 1, 1)) / 2
        self.R = ndimage.gaussian_filter(R, (1.0, 2.5), mode=('nearest', 'wrap'))

    def r(self, h, a):
        h, a = np.broadcast_arrays(h, a)
        fi = (h - self.H[0]) / (self.H[1] - self.H[0]); fj = ((a + np.pi) / (2 * np.pi) % 1) * len(self.A)
        return ndimage.map_coordinates(np.concatenate([self.R, self.R[:, :1]], 1), [np.clip(fi, 0, len(self.H) - 1), fj], order=1, mode='nearest')

    def base(self, a): return self.h0 - self.drop * np.maximum(np.cos(a), 0) ** 1.5
    def dir(self, a): a = np.asarray(a)[..., None]; return np.sin(a) * np.array([1, 0, 0.]) + np.cos(a) * self.f
    def at(self, h, a, off=0.0):
        h, a = np.broadcast_arrays(h, a)
        return self.c + self.up * h[..., None] + self.dir(a) * (self.r(h, a) + off)[..., None]


def collar_weights(W, share=0.4):
    W = W.copy(); w = W[:, BI['neck']] + W[:, BI['head']]
    W[:, BI['neck']] = w * share; W[:, BI['head']] = 0; W[:, BI['upperChest']] += w * (1 - share)
    return W


def shirt_collar(N, g, stand=0.030, leaf=0.040, point=0.030, gap=0.16, spread=0.36, off=0.006, slot=0, thick=0.0028, flare=0.010, n=48):
    """Stand and turned-down leaf with points that open around the knot of a tie."""
    F = N.F; s = F.s
    u = np.linspace(0, 1, n); u = u - 0.06 * np.sin(2 * np.pi * u)  # denser toward the points
    A = lerp(gap, 2 * np.pi - gap, u); A = (A + np.pi) % (2 * np.pi) - np.pi
    e = np.abs(A)
    b = N.base(A); top = b + (stand + 0.006 * ss(0.5, 2.5, e)) * s
    off = off * s
    rows = [N.at(lerp(b - 0.012 * s, top, t), A, off - 0.001 * t) for t in np.linspace(0, 1, 4)]
    # the roll over the top
    for t in (0.35, 0.7, 1.0):
        a = t * np.pi * 0.6
        rows.append(N.at(top + 0.003 * s * np.sin(a), A, off + 0.0035 * s * (1 - np.cos(a))))
    first = len(rows)
    pk = ss(gap + 1.0, gap, e) ** 1.6
    L = (leaf + point * pk) * s
    S = surf(g)
    for t in np.linspace(0, 1, 9)[1:]:
        a2 = A + np.sign(A) * spread * pk * t ** 1.2
        out = off + 0.006 * s + (flare + 0.012 * pk) * s * t ** 1.3
        q = N.at(top - 0.001 - L * t, a2, out)
        rows.append(q)
    P = np.array(rows)
    # lay the leaf over the shoulders
    Q = P[first:].reshape(-1, 3).copy(); t = np.repeat(np.linspace(0, 1, 9)[1:], n)
    for _ in range(4):
        Q = S.push_out(Q, 0.004 * s + 0.004 * s * t)
        G3 = Q.reshape(-1, n, 3); G3[1:] = ndimage.gaussian_filter(G3, (0.7, 1.0, 0), mode='nearest')[1:]; Q = G3.reshape(-1, 3)
    P[first:] = S.push_out(Q, 0.005 * s).reshape(-1, n, 3)
    c = grid(P, slot=slot)
    k = 3 * (n - 1); fc = c.V[c.T[:k]].mean(1) - N.c
    if (fnormals(c.V, c.T[:k]) * (fc - np.outer(fc @ N.up, N.up))).sum() < 0: c.flip()
    c.va['gv'] = np.repeat(np.r_[np.zeros(first), np.linspace(0, 1, 9)[1:]], n)
    c = solidify(c, thick * s)
    W = g.W[cKDTree(g.V).query(c.V)[1]]
    c.W = smooth(collar_weights(W), c.A, 4)
    return c


def cuff(F, g, side, t0=1.76, t1=1.985, slot=0, bslot=1):
    """A barrel cuff with its button."""
    a, b = F.J['foreArm' + side], F.J['hand' + side]; ax = norm(b - a); L = np.linalg.norm(b - a)
    f1 = norm(np.cross(ax, [0, 0, 1.])); f2 = np.cross(ax, f1)
    C = coords(g, F); mine = (g.V[:, 0] > 0) == (side == 'L')
    T = np.linspace(-np.pi, np.pi, 24, endpoint=False); D = np.cos(T)[:, None] * f1 + np.sin(T)[:, None] * f2
    def ring(P, t, w=0.06):
        cen = a + ax * (t - 1) * L; Q = P - cen; Q = Q - np.outer(Q @ ax, ax)
        qa = np.arctan2(Q @ f2, Q @ f1); qr = np.linalg.norm(Q, axis=1)
        r = np.array([qr[np.abs((qa - q + np.pi) % (2 * np.pi) - np.pi) < 0.4].max(initial=0) for q in T]); r[r == 0] = r.mean()
        return ndimage.gaussian_filter1d(r, 1.5, mode='wrap')
    k = mine & (C['arm'] > 0.5) & (np.abs(C['ta'] - t0) < 0.07)
    kb = ((F.mV[:, 0] > 0) == (side == 'L')) & (F.C['arm'] > 0.5) & (np.abs(F.C['ta'] - 1.9) < 0.06)
    r0 = ring(g.V[k], t0) + 0.003; r1 = np.maximum(ring(F.mV[kb], 1.9) + 0.009, r0 * 0.9)
    rows = []
    for v, m in ((0, 0.97), (0.06, 1.0), (0.5, 1.0), (0.95, 1.0), (1, 0.985)):
        rows.append(a + ax * (lerp(t0, t1, v) - 1) * L + D * (lerp(r0, r1, v) * m)[:, None])
    c = solidify(orient(grid(np.array(rows), True, slot=slot), a + ax * 0.9 * L), 0.004)
    W = F.weights(c.V, 8)
    c.W = smooth(W, c.A, 2)
    # button on the outer side
    out = np.array([1.0 if side == 'L' else -1.0, 0.3, -0.6]); out = norm(out - ax * (out @ ax))
    j = np.argmax(D @ out); p = rows[2][j]
    bt = ellipsoid(p, np.array([0.0018, 0.005, 0.005]), 10, 5, frame(D[j], ax), bslot)
    return c + attach(bt, c) if bslot is not None else c


def waist_belt(F, p, slot=2, bslot=3, lslot=1, y=WAIST, h=0.034):
    s = F.s; wy = F.y(y); h = h * s; zc0 = zc(F)
    ang, R = profile(F, np.array([wy + h / 2, wy, wy - h / 2]), 72, zc0, torso_pts(p, F))
    R = ndimage.gaussian_filter1d(R.max(0), 1.5, mode='wrap')
    def at(T, dy, off):
        r = np.interp((T + np.pi) % (2 * np.pi) - np.pi, ang, R, period=2 * np.pi) + off
        return np.stack([r * np.sin(T), wy + dy + 0 * T, zc0 + r * np.cos(T)], -1)
    def strip(T, dys, off, sl, thick, closed=False):
        P = np.array([at(T, d, off) for d in dys])
        o = orient(grid(P, closed, slot=sl), np.stack([0 * P[..., 0].ravel(), P[..., 1].ravel(), np.full(P.size // 3, zc0)], 1))
        return solidify(o, thick)
    T = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    b = strip(T, (h / 2, 0, -h / 2), 0.006, slot, 0.005, True)
    b.W = p.W[cKDTree(p.V).query(b.V)[1]]; b.W = smooth(b.W, b.A, 3)
    out = [b]
    for t in (0.55, 1.5, 2.4, np.pi, -2.4, -1.5, -0.55):  # belt loops
        out.append(bind(strip(np.array([t - 0.035, t, t + 0.035]), (h / 2 + 0.004, 0, -h / 2 - 0.006), 0.0095, lslot, 0.003), b))
    c = at(np.array([0.0]), 0, 0.008)[0]
    w2, h2 = 0.024 * s, h / 2 + 0.004
    fr = [c + [x, y, 0] for x, y in ((-w2, -h2), (w2, -h2), (w2, h2), (-w2, h2))]
    path = []
    for i in range(4):
        q0, q1, q2 = fr[i - 1], fr[i], fr[(i + 1) % 4]
        path += [lerp(q1, q0, 0.12), lerp(q1, (q0 + q2) / 2, 0.03), lerp(q1, q2, 0.12)]
    out.append(attach(tube(path, 0.0028, 6, closed=True, slot=bslot), b))
    out.append(attach(tube([c + [-w2, 0, 0.001], c + [0.004, 0, 0.003], c + [w2, 0, 0.001]], 0.0018, 5, slot=bslot), b))
    return merge(out)


def necktie(F, N, g, width=0.040, end=WAIST, slot=0):
    s = F.s; S = surf(g)
    b = float(N.base(0.0)); kh = 0.040 * s
    kc = N.at(np.array([b + 0.012 * s]), np.array([0.0]), 0.016 * s)[0]
    y0 = kc[1] - kh * 0.3; y1 = F.y(end) + 0.005
    n = 28; v = np.linspace(0, 1, n); ys = lerp(y0, y1, v)
    wid = np.interp(v, [0, 0.06, 0.3, 0.9, 1.0], [0.27, 0.30, 0.48, 1.0, 0.02]) * width * s
    zs = np.max([on_surface(S, np.stack([wid * k, ys + d], 1), 0.0)[0][:, 2] for k in (-1, 0, 1) for d in (-0.008, 0, 0.008)], 0)
    zs[0] = min(zs[0], zs[1])
    raw = zs + 0.006
    zs = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(zs, 5), 1.5, mode='nearest') + 0.009
    for i in range(1, n): zs[i] = max(zs[i], zs[i - 1] - 0.004)
    zs = np.maximum(lerp(kc[2] + 0.003, zs, ss(0.0, 0.12, v)), np.where(v > 0.03, raw, -1))
    u = np.linspace(-1, 1, 7)
    dimple = -0.0025 * np.exp(-(u / 0.3) ** 2)[None] * np.exp(-((v - 0.03) / 0.04) ** 2)[:, None]
    G3 = np.stack([u[None] * wid[:, None], np.repeat(ys[:, None], 7, 1), zs[:, None] + 0.003 * (1 - u[None] ** 2) + dimple], -1)
    t = grid(G3)
    if fnormals(t.V, t.T)[:, 2].mean() < 0: t.flip()
    t.va['cu'] = np.zeros(len(t.V)); t.va['cv'] = t.va['gv'].copy(); t.va['cw'] = ss(0.12, 0.45, t.va['gv'])
    t = solidify(t, 0.0035)
    # knot: a rounded wedge, leaning with the neck
    rows = []; ang = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    for q in np.linspace(0, 1, 11):
        e = np.sin(np.pi * np.clip(q * 0.92 + 0.06, 0, 1)) ** 0.35
        hw = lerp(0.0105, 0.0195, q ** 0.8) * s * (0.6 + 0.4 * e); hd = lerp(0.008, 0.011, q) * s * e
        ca, sa = np.cos(ang), np.sin(ang)
        xx = hw * np.sign(ca) * np.abs(ca) ** 0.8; zz = hd * np.sign(sa) * np.abs(sa) ** 0.9
        yy = (q - 0.5) * kh - 0.005 * s * (xx / hw) ** 2 * q
        rows.append(kc + xx[:, None] * [1, 0, 0] + yy[:, None] * N.up + zz[:, None] * N.f)
    knot = orient(grid(np.array(rows), True), kc)
    # the band running back under the collar
    A = np.linspace(-1.0, 1.0, 20); bb = N.base(A); taper = ss(1.0, 0.3, np.abs(A))
    band_ = grid(np.array([N.at(bb + (0.016 + d * (0.6 + 0.4 * taper)) * s, A, (0.0085 + 0.004 * taper) * s) for d in (-0.009, 0.0, 0.009)]))
    orient(band_, np.tile(N.c, (len(band_.V), 1)))
    out = merge([t, knot, band_])
    W = g.W[cKDTree(g.V).query(out.V)[1]]
    out.W = collar_weights(W)
    out.va = {}; return out.set(slot)


@functools.lru_cache(None)
def neck(name, h0=0.004, drop=0.012): return Neck(form(name), h0, drop)


def neck_field(N, rise=0.012, v=0.0, vw=0.05):
    """Keeps what lies below the collar line, less an optional V at the front."""
    F = N.F; s = F.s
    def f(C):
        P = np.stack([C['x'], C['y'], C['z']], 1); h, th, x, z = F.neck_coords(P)
        o = np.maximum(N.base(th) + rise * s - h, np.hypot(x, z) - 0.14 * s)
        if v:
            d = v * s; hh = h - N.base(0.0)
            vf = np.maximum(np.abs(x) - vw * s * np.clip((hh + d) / d, 0, 1.5), -(hh + d))
            o = np.minimum(o, np.where(z > 0, vf, 1.0))
        return np.where(C['arm'] > 0.5, 1.0, o)
    return f


def seat_neck(g, N, off=0.004, clear=0.008):
    """Draw a garment's neckline in under its collar and keep the cloth around it clear of the skin."""
    F = N.F; s = F.s; C = coords(g, F)
    h, th, x, z = F.neck_coords(g.V); r = np.hypot(x, z); lim = N.r(h, th) + off * s
    k = ss(-0.014 * s, 0.012 * s, h - N.base(th)) * (r < 0.14 * s) * (C['arm'] < 0.3)
    pull = smooth(np.maximum(r - lim, 0) * k, g.A, 2)
    g.V = g.V - N.dir(th) * pull[:, None]
    near = (h > -0.14 * s) & (C['arm'] < 0.3)
    g.V = coherent_out(g, F.S, np.where(near, lerp(clear, off, k) * s * (1 - 0.6 * ss(0.09 * s, 0.15 * s, np.abs(g.V[:, 0]))), 0.0))
    return g


def stand_collar(N, g, height=0.035, off=0.008, gap=0.0, flare=0.004, taper=0.0, round_=0.0, slot=0, thick=0.004, n=44, drop=0.0):
    """A standing collar. gap opens it at the front; taper lowers and round_ rounds its ends."""
    F = N.F; s = F.s; closed = gap <= 0
    A = np.linspace(0, 2 * np.pi, n, endpoint=False) if closed else lerp(gap, 2 * np.pi - gap, np.linspace(0, 1, n))
    A = (A + np.pi) % (2 * np.pi) - np.pi; e = np.abs(A)
    b = N.base(A) - drop * s * np.maximum(np.cos(A), 0)
    end = 0 * A if closed else ss(gap + 0.7, gap, e)
    top = b + height * s * (1 - taper * end)
    rows = []
    for t in np.linspace(0, 1, 6):
        a2 = A + (0 if closed else np.sign(A) * round_ * end * t ** 2)
        rows.append(N.at(lerp(b - 0.014 * s, top, t), a2, (off + flare * t ** 1.5 + 0.002 * (1 - t) ** 3) * s))
    c = grid(np.array(rows), closed, slot=slot)
    fc = c.V[c.T].mean(1) - N.c
    if (fnormals(c.V, c.T) * (fc - np.outer(fc @ N.up, N.up))).sum() < 0: c.flip()
    c = solidify(c, thick * s)
    c.W = smooth(collar_weights(g.W[cKDTree(g.V).query(c.V)[1]]), c.A, 4)
    return c
