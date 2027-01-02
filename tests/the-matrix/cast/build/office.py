"""Office clothes seen up close: a dress shirt with a fitted collar and cuffs, tucked into belted trousers, and its tie."""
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


def shirt_collar(N, g, stand=0.030, leaf=0.040, point=0.030, gap=0.16, spread=0.36):
    """Stand and turned-down leaf with points that open around the knot of a tie."""
    F = N.F; s = F.s; n = 56
    u = np.linspace(0, 1, n); u = u - 0.06 * np.sin(2 * np.pi * u)  # denser toward the points
    A = lerp(gap, 2 * np.pi - gap, u); A = (A + np.pi) % (2 * np.pi) - np.pi
    e = np.abs(A)
    b = N.base(A); top = b + (stand + 0.006 * ss(0.5, 2.5, e)) * s
    off = 0.006 * s
    rows = [N.at(lerp(b - 0.012 * s, top, t), A, off - 0.001 * t) for t in np.linspace(0, 1, 4)]
    # the roll over the top
    for t in (0.35, 0.7, 1.0):
        a = t * np.pi * 0.6
        rows.append(N.at(top + 0.003 * s * np.sin(a), A, off + 0.0035 * s * (1 - np.cos(a))))
    first = len(rows)
    pk = ss(1.15, gap, e) ** 1.6
    L = (leaf + point * pk) * s
    S = surf(g)
    for t in np.linspace(0, 1, 9)[1:]:
        a2 = A + np.sign(A) * spread * pk * t ** 1.2
        out = off + 0.006 * s + (0.010 + 0.012 * pk) * s * t ** 1.3
        q = N.at(top - 0.001 - L * t, a2, out)
        rows.append(q)
    P = np.array(rows)
    # lay the leaf over the shoulders
    Q = P[first:].reshape(-1, 3).copy(); t = np.repeat(np.linspace(0, 1, 9)[1:], n)
    for _ in range(4):
        Q = S.push_out(Q, 0.004 * s + 0.004 * s * t)
        G3 = Q.reshape(-1, n, 3); G3[1:] = ndimage.gaussian_filter(G3, (0.7, 1.0, 0), mode='nearest')[1:]; Q = G3.reshape(-1, 3)
    P[first:] = S.push_out(Q, 0.005 * s).reshape(-1, n, 3)
    c = grid(P)
    k = 3 * (n - 1); fc = c.V[c.T[:k]].mean(1) - N.c
    if (fnormals(c.V, c.T[:k]) * (fc - np.outer(fc @ N.up, N.up))).sum() < 0: c.flip()
    c.va['gv'] = np.repeat(np.r_[np.zeros(first), np.linspace(0, 1, 9)[1:]], n)
    c = solidify(c, 0.0028 * s)
    W = g.W[cKDTree(g.V).query(c.V)[1]]
    c.W = smooth(collar_weights(W), c.A, 4)
    return c


def cuff(F, g, side, t0=1.76, t1=1.985, slot=0, bslot=4):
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
    return c + attach(bt, c)


def sleeve_frame(F, V, sd):
    """Along the upper arm (0 shoulder, 1 elbow), and offsets outward and forward from its axis."""
    sg = 1 if sd == 'L' else -1
    a, b = F.J['upperArm' + sd], F.J['foreArm' + sd]; L = np.linalg.norm(b - a); ax = (b - a) / L
    out = norm(np.array([sg * abs(ax[1]), abs(ax[0]), 0.0])); out = norm(out - ax * (out @ ax)); fw = np.cross(out, ax) * sg
    t = (V - a) @ ax / L; r = V - a - np.outer(t * L, ax)
    return t, r @ out, r @ fw, out, fw


def soft_shoulders(g, F, drop=0.016, slim=0.22, taper=0.9):
    """Let the shoulder line fall away from the neck and take the bulk off the deltoid, so that the sleeve runs
    from the shoulder to the elbow in one even taper. The skin beneath is hidden."""
    s = F.s; C = coords(g, F); V = g.V.copy(); D = np.zeros_like(V); cap = np.zeros(len(V))
    for sd, sg in (('L', 1), ('R', -1)):
        a = F.J['upperArm' + sd]
        mine = (V[:, 0] * sg > 0).astype(float)
        t, u, w, out, fw = sleeve_frame(F, V, sd)
        near = mine * ss(0.16, 0.12, np.hypot(u, w))
        # the sleeve's extent in each direction along the arm
        ts = np.linspace(-0.1, 1.0, 23); on = (near > 0.5) & (C['arm'] > 0.3)
        def extent(q, o):
            e = np.array([q[on & (np.abs(t - c) < 0.06) & (np.abs(o) < 0.035)].max(initial=-1.0) for c in ts])
            ok = e > 0; return ndimage.gaussian_filter1d(np.interp(ts, ts[ok], e[ok]), 1.5, mode='nearest')
        for q, o, d, k in ((u, w, out, 1.0), (-w, u, -fw, 0.6), (w, u, fw, 0.35)):
            e = extent(q, o)
            e0, e1 = np.interp(0.05, ts, e), np.interp(taper, ts, e)
            want = lerp(e0 * (1 - slim * k), e1, np.clip((ts - 0.05) / (taper - 0.05), 0, 1))
            sc = np.minimum(want / e, 1.12)
            sc = ndimage.gaussian_filter1d(sc, 2.0, mode='nearest')
            f = np.interp(t, ts, sc) - 1
            f = f * ss(-0.35, 0.05, t) * ss(taper + 0.15, taper - 0.1, t) * near * ss(0.05, 0.4, C['arm'] + 0.25 * ss(0.0, 0.04, q))
            D += d * (np.maximum(q, 0) * f)[:, None]
        # slope of the trapezius
        x = V[:, 0] * sg
        top = ss(a[1] - 0.08 * s, a[1] + 0.03 * s, V[:, 1])
        D[:, 1] -= drop * s * ss(0.09 * s, 0.22 * s, x) * ss(0.40 * s, 0.24 * s, x) * top * mine
        cap = np.maximum(cap, mine * ss(0.9, 0.4, t) * ss(-0.5, -0.1, t) * near)
    g.V = V + smooth(D, g.A, 12)
    # carry the top of the shoulder out in one straight fall, without a dip before the sleeve
    xs = np.linspace(0.10, 0.24, 15) * s; E = np.zeros(len(V))
    for sg in (1, -1):
        x = g.V[:, 0] * sg; y = g.V[:, 1]
        h = np.array([y[np.abs(x - c) < 0.008].max() for c in xs])
        q = (xs - xs[0]) / (xs[-1] - xs[0]); want = lerp(h[0], h[-1], q ** 1.25)
        lift = np.interp(x, xs, ndimage.gaussian_filter1d(np.clip(want - h, -0.006, 0.008), 1.0, mode='nearest'), 0, 0)
        E += lift * ss(0.07, 0.0, np.interp(x, xs, h) - y)
    g.V = g.V + np.outer(smooth(E, g.A, 6), [0, 1, 0])
    # even out the join and let it follow the arm more gradually
    g.V = taubin(g.V, g.A, 60, mask=cap)
    g.W = smooth(g.W, g.A, 30, 0.5, mask=cap)
    return g


@functools.lru_cache(None)
def parts(name):
    F = form(name); s = F.s; N = Neck(F); wy = F.y(WAIST)

    def field(C):
        P = np.stack([C['x'], C['y'], C['z']], 1); h, th, x, z = F.neck_coords(P)
        neck = np.maximum(N.base(th) + 0.012 * s - h, np.hypot(x, z) - 0.14 * s)
        return both(np.where(C['arm'] > 0.5, 1.0, neck), sleeves(C, 1.84), above(F, C, WAIST - 0.05))

    def ease(C):
        a = ss(0.3, 0.7, C['arm'])
        body_ = 0.008 + 0.012 * ss(wy + 0.25, wy + 0.06, C['y']) * ss(wy - 0.01, wy + 0.05, C['y'])
        arm = 0.004 + 0.011 * ss(0.3, 1.5, C['ta']) - 0.006 * ss(1.6, 1.8, C['ta'])
        body_ = body_ * (1 - 0.5 * ss(F.y(1.36), F.y(1.46), C['y']))
        h = F.neck_coords(np.stack([C['x'], C['y'], C['z']], 1))[0]
        return lerp(body_, arm, a) * (1 - 0.4 * ss(-0.03, 0.01, h) * (1 - a))
    g = shell(F, field, ease, relax=12, drape=0.85, loose=0.45, fall=0.12)
    g.W = smooth(g.W, g.A, 4)
    C = coords(g, F)
    calm = ss(0.3, 0.8, C['ta'])  # the cloth lies smooth over the shoulders
    add_folds(g, F, 0.55, 11, 0.5, np.where(C['arm'] > 0.5, ss(1.8, 1.6, C['ta']) * calm, ss(wy + 0.02, wy + 0.08, g.V[:, 1]) * (1 - 0.7 * ss(F.y(1.34), F.y(1.44), g.V[:, 1]))))
    tuck(g, F, WAIST + 0.005, 0.004, 0.07)
    # draw the neckline in under the collar stand
    h, th, x, z = F.neck_coords(g.V); r = np.hypot(x, z); lim = N.r(h, th) + 0.004 * s
    k = ss(-0.012 * s, 0.012 * s, h - N.base(th)) * (r < 0.14 * s) * (C['arm'] < 0.3)
    pull = smooth(np.maximum(r - lim, 0) * k, g.A, 2)
    g.V = g.V - N.dir(th) * pull[:, None]
    # the skin of the neck belongs to the head mesh and reaches out over the shoulders
    near = (h > -0.14) & (C['arm'] < 0.3)
    g.V = coherent_out(g, F.S, np.where(near, lerp(0.011, 0.004, k) * s * (1 - 0.6 * ss(0.09, 0.15, np.abs(g.V[:, 0]))), 0.0))
    soft_shoulders(g, F)

    def lease(C):
        return 0.009 + 0.008 * ss(wy, wy - 0.15, C['y'])
    p = shell(F, legs_field(F, WAIST + 0.018, 1.95), lease, relax=12, loose=0.45, legs=0.95, leg_fall=0.035)
    p.W = smooth(p.W, p.A, 4)
    add_folds(p, F, 0.5, 12, 0.5, ss(wy - 0.03, wy - 0.12, p.V[:, 1]))
    g = under(g, p, 0.005)
    return N, g.decimate(7000), p.decimate(4500)


def waist_belt(F, p, slot=2, bslot=3, lslot=1):
    s = F.s; wy = F.y(WAIST); h = 0.034 * s; zc0 = zc(F)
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


def office(F, name):
    """Slots: 0 shirt, 1 trousers, 2 belt, 3 buckle, 4 buttons."""
    s = F.s; N, g, p = parts(F.name); g, p = g.copy(), p.copy(); wy = F.y(WAIST)
    col = shirt_collar(N, g)
    cf = [cuff(F, g, sd) for sd in 'LR']
    p.set(1); p.meta.update(fold=0.8, nohem=False)
    g.meta.update(nohem=True)
    rng = np.random.default_rng(5); R = rng.uniform
    gathers = [(R(0, 0.94), wy + R(0.05, 0.09), np.pi / 2 + R(-0.35, 0.35), R(0.04, 0.09), R(0.008, 0.014), 0.003 * R(0.5, 1.2), R(-0.2, 0.2)) for _ in range(22)]
    sleeve = [(R(0, 0.31), R(1.55, 1.72) * 0.28, np.pi / 2 + R(-0.4, 0.4), R(0.02, 0.04), R(0.006, 0.01), 0.002 * R(0.5, 1.2), 0) for _ in range(12)]

    def paint(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0012, B.texel * 0.8)
        fr, bk, ar = frontm(B, F), backm(B, F), armm(B)
        # seams: down the sides, around each armhole and under the sleeve, kept faint over the shoulder
        tor = B.main & (C['arm'] < 0.4) & (y > F.y(0.85))
        B.h *= np.where(B.main, lerp(0.35, 1.0, np.where(C['arm'] > 0.5, ss(0.3, 0.8, C['ta']), ss(F.y(1.44), F.y(1.34), y))), 1.0)
        B.seam(np.where(tor, (np.abs(C['th']) - 1.62) * 0.15, 1.0), w, 0.001, 0.0)
        B.seam(np.where(B.main & (C['ra'] < 0.14), (C['ta'] - 0.04) * 0.28, 1.0), w, 0.0006, 0.0)
        B.seam(np.where(B.main & (C['arm'] > 0.6), (np.abs(C['aa']) - 2.3) * 0.05, 1.0), w, 0.001, 0.0)
        placket(B, F, 0.016 * s)
        B.h += torm(B) * creases(C['th'] * 0.15, y, 0.94, gathers) * ss(wy, wy + 0.03, y)
        B.h += ar * creases(C['aa'] * 0.05, C['ta'] * 0.28, 0.31, sleeve)
        B.seam(np.where(bk, y - (F.y(1.40) - 0.012 * ss(0.05, 0.16, C['ax'])), 1), w, 0.0012, 0.005, along=x)   # back yoke
        for o in (-0.018, 0.018): B.seam(np.where(bk & (y < F.y(1.40)), x - o * s, 1), w, 0.0008, 0.0, where=ss(F.y(1.2), F.y(1.36), y))
        # breast pocket with a pointed foot
        cx, cy, pw, ph = 0.095 * s, F.y(1.30), 0.055 * s, 0.062 * s
        dx = np.abs(x - cx); d = np.maximum(np.maximum(dx - pw, y - cy - ph), (cy - ph + 0.012 * dx / pw) - y)
        B.seam(np.where(fr, d, 1), w, 0.001, 0.004); B.h += fr * 0.001 * ss(0.002, -0.004, d)
        B.seam(np.where(fr & (dx < pw), y - (cy + ph - 0.02), 1), w, 0.0006, 0.0)
        # sleeve placket
        B.seam(np.where(ar & (C['ta'] > 1.35), (np.abs(C['aa']) - 2.6) * 0.045, 1), w, 0.001, 0.0)
        # topstitching on collar and cuffs
        k = B.pid == 1; B.seam(np.where(k & (B.gv > 0.3), (B.gv - 0.88) * 0.045, 1), w, 0.0005, 0.0)
        k = (B.pid == 2) | (B.pid == 3)
        for v in (0.12, 0.9): B.seam(np.where(k & (B.slot == 0), (B.gv - v) * 0.06, 1), w, 0.0005, 0.0)
        # trousers
        k = B.pid == 4; lg = k & (C['leg'] > 0.5)
        B.h += lg * 0.0022 * np.exp(-((np.minimum(np.abs(C['al']), np.pi - np.abs(C['al'])) * 0.07) / 0.006) ** 2)
        B.seam(np.where(lg, (np.abs(C['al']) - 1.57) * 0.07, 1), w, 0.001, 0.0)
        f2 = k & (z > zc(F)) & (y > F.y(0.86))
        B.seam(np.where(f2, x - 0.032 * s + np.maximum(F.y(0.9) - y, 0), 1), w, 0.001, 0.0)
        B.seam(np.where(k & (C['tl'] < 0.3), x, 1), w, 0.001, 0.0)
        B.seam(np.where(f2 & (y > wy - 0.2), C['ax'] - (0.12 * s + (wy - y) * 0.35), 1), w, 0.0012, 0.0)
        B.seam(np.where(k & (z < zc(F)) & (np.abs(C['ax'] - 0.09 * s) < 0.06), y - (wy - 0.09), 1), w, 0.0015, 0.0)
    return finish(F, name, [g, col, *cf, p, waist_belt(F, p)], paint, 11, 0.9, 1024, 0.004, 'none')


def under_shoulders(F, P):
    """Hidden skin around the shoulders, which the softened shirt passes inside."""
    return (np.abs(P[:, 0]) > 0.11 * F.s) & (P[:, 1] > F.y(1.0)) & (np.abs(P[:, 0]) < abs(F.J['foreArmL'][0]) + 0.05)


def covered(F):
    """Everything but the hands and the base of the neck."""
    import topo
    bt = topo.body_topo(); P = F.V[bt.vid]; C = F.coords(P, F.W[bt.vid])
    h, th, x, z = F.neck_coords(P)
    return ~((C['arm'] > 0.3) & (C['ta'] > 1.86)) & (P[:, 1] > F.y(0.16)) & ~((h > -0.07) & (np.hypot(x, z) < 0.12 * F.s) & (C['arm'] < 0.3))


def office_tie(F, name, width=0.040):
    s = F.s; N, g, p = parts(F.name); S = surf(g)
    b = float(N.base(0.0)); kh = 0.040 * s
    kc = N.at(np.array([b + 0.012 * s]), np.array([0.0]), 0.016 * s)[0]
    y0 = kc[1] - kh * 0.3; y1 = F.y(WAIST) + 0.005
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
    k = np.linspace(0, n - 1, 7).astype(int)
    CP = np.stack([np.zeros(7), ys[k], zs[k]], 1)[:, None]
    cloth = dict(P=CP, W=collar_weights(g.W[cKDTree(g.V).query(CP[:, 0])[1]])[:, None], free=np.array([0, 0.15, 0.4, 0.6, 0.8, 1, 1.0])[:, None], closed=False,
                 collide=['upperChest', 'spine', 'hips'], stiff=0.12, maxD=0.12, drag=4.0, pad=0.03)
    return out, None, cloth
