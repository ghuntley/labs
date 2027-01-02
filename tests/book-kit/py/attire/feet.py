"""Footwear modelled around the measured foot on an implicit last."""
import numpy as np
from scipy import ndimage
from .geo import *
from .rig import *
from .mesh import *
from .block import smin, smax, limb_radius, limb_offset
from .field import SDF
from .form import TAU
from .trim import sheet, gsm, cord, ribbon, path_on, button, place, studs, gnorm
from .garment import Surf, surf
from .tailor import settle_boundary


def foot_pts(F, s='L'):
    m = ((F.part['foot' + s] > 0.3) | (F.part['leg' + s] > 0.5)) & (F.V[:, 1] < 0.6 * F.s)
    return F.V[m], m


class Last:
    """Idealised foot shape for one side."""
    def __init__(self, F, s='L', ease=0.007, toe=0.014, width=1.0, toe_h=1.0, square=0.0, spring=0.008):
        self.F, self.s, k = F, s, F.s; self.k = k
        P, _ = foot_pts(F, s); self.ank = F.J['ft' + s]
        low = P[P[:, 1] < 0.06 * k]
        self.heel, self.tip = low[:, 2].min(), low[:, 2].max()
        n = 30; u = np.linspace(0.03, 0.97, n); zs = lerp(self.heel, self.tip, u)
        lo = np.array([low[np.abs(low[:, 2] - z) < 0.015][:, 0].min() for z in zs]); hi = np.array([low[np.abs(low[:, 2] - z) < 0.015][:, 0].max() for z in zs])
        c = (lo + hi) / 2; w = (hi - lo) / 2; wm = w.max()
        self.fit = np.polyfit(u[5:25], c[5:25], 1)
        ideal = wm * np.interp(u, [0, 0.15, 0.4, 0.68, 0.85, 1], [0.66, 0.70, 0.76, 1.0, 0.92, 0.75])
        self.u = u; self.wid = (np.maximum(ideal, ndimage.gaussian_filter1d(w, 2) * 0.95) * width + ease)
        self.z0, self.z1 = self.heel - ease - 0.004, self.tip + ease + toe * k
        self.square, self.toe_h, self.spring, self.ease = square, toe_h, spring * k, ease
        g = 1 if s == 'L' else -1; self.g = g

    def cx(self, q): return np.polyval(self.fit, q)
    def z(self, q): return lerp(self.z0, self.z1, q)

    def halfwidth(self, q):
        q = np.asarray(q, float); w = np.interp(q, self.u, self.wid)
        # round both ends
        a = np.clip(q / 0.16, 0, 1); b = np.clip((1 - q) / (0.30 - 0.12 * self.square), 0, 1)
        p = 2.0 + 2.5 * self.square
        return w * np.clip(1 - (1 - a) ** 2.2, 0, 1) ** 0.45 * np.clip(1 - (1 - b) ** p, 0, 1) ** (1 / p)

    def height(self, q):
        """Top of the upper above the sole plane."""
        return np.interp(q, [0, 0.2, 0.38, 0.5, 0.62, 0.75, 0.88, 1.0], [0.075, 0.095, 0.10, 0.078, 0.056, 0.042, 0.034, 0.024]) * self.k * lerp(1, self.toe_h, ss(0.4, 0.8, q))

    def lift(self, q): return self.spring * ss(0.7, 1.0, q) ** 2

    def outline(self, n=64, grow=0.0):
        a = np.linspace(0, TAU, n, endpoint=False); q = 0.5 - 0.5 * np.cos(a); sd = np.where(a < np.pi, 1.0, -1.0)
        qq = 0.004 + q * 0.992
        w = self.halfwidth(qq) + grow * np.minimum(1, np.minimum(q, 1 - q) * 12 + 0.3)
        return np.stack([self.cx(q) + sd * w, self.z(q) + (q - 0.5) * 2 * grow * ss(0.3, 0.5, np.abs(q - 0.5))], 1), q


def _sole(L, y0, thick, grow=0.004, heel=0.0, n=48, bevel=0.003, heel_len=0.28):
    """Sole slab following the outline. Returns G."""
    O, q = L.outline(n, grow); c = np.stack([L.cx(q), L.z(np.clip(q, 0.1, 0.9))], 1)
    d = norm(O - c)
    top = y0 + thick + L.lift(q) + heel * ss(0.55, 0.3, q)
    bot = y0 + L.lift(q) * 1.0 + (heel * 0.6 * ss(heel_len, heel_len + 0.05, q) * ss(0.6, 0.42, q) if heel else 0)
    rows = []
    prof = ((0.0, bevel), (0.12, 0.0), (0.62, 0.0), (0.70, 0.0015), (0.78, -0.0005), (0.92, -0.0005), (1.0, bevel)) if thick > 0.014 else ((0.0, bevel), (0.15, 0.0), (0.85, 0.0), (1.0, bevel))
    for f, ins in prof:
        xz = O - d * ins; rows.append(np.stack([xz[:, 0], lerp(bot, top, f), xz[:, 1]], 1))
    P = np.array(rows)
    side = sheet(P, True, np.stack([np.tile(c[:, 0], len(P)), P[..., 1].ravel(), np.tile(c[:, 1], len(P))], 1))
    # caps
    def cap(R, up):
        ctr = R.mean(0); inner = lerp(R, ctr, 0.5)
        Q = np.array([R, inner, np.repeat(ctr[None], len(R), 0)])
        g = grid(Q, True, uv=Q[..., [0, 2]] + [0, 1.0 if up else 2.0])
        if (g.N[:, 1].mean() > 0) != up: g.flip()
        return g
    g = merge([side, cap(P[0], False), cap(P[-1], True)]); g.weld(1e-6)
    return g


def shoe(F, s='L', shaft=0.0, ease=0.008, sole=0.018, heel=0.012, toe=0.014, width=1.0, toe_h=1.0, square=0.0, shaft_ease=0.012, shaft_r=None,
         edge=0.008, grow=0.004, spring=0.008, under=None, top_cut=None):
    """Returns (upper, sole, last). shaft: top of the boot in reference height above ground (0 = low shoe)."""
    L = Last(F, s, ease, toe, width, toe_h, square, spring); k = F.s
    ytop = float(F.y(shaft)) if shaft > 0 else 0.11 * k
    base = sole * 0.8
    h = 0.004
    lo = np.array([L.cx(0.5) - 0.11 * k, -0.03, L.z0 - 0.03]); hi = np.array([L.cx(0.5) + 0.11 * k, max(ytop, 0.14 * k) + 0.05, L.z1 + 0.03])
    n = np.ceil((hi - lo) / h).astype(int) + 1
    X, Y, Z = np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij', sparse=True)
    q = (Z - L.z0) / (L.z1 - L.z0); qc = np.clip(q, 0, 1)
    w = L.halfwidth(qc); H = L.height(qc); yb = base + L.lift(qc) + heel * ss(0.55, 0.3, qc)
    # upper section: rounded box sitting on the sole
    dx = np.abs(X - L.cx(qc)) / np.maximum(w, 1e-3); dy = (Y - yb) / H
    pw = lerp(2.6, 2.1, ss(0.3, 0.8, qc))
    e = (np.abs(dx) ** pw + np.abs(np.maximum(dy, 0)) ** pw) ** (1 / pw)
    d = (e - 1) * np.minimum(np.maximum(w, 0.01), H)
    d = np.where((q < 0) | (q > 1), np.maximum(d, 0.002) + np.maximum(-q, q - 1) * (L.z1 - L.z0) + 0.0, d)
    d = np.maximum(d, (yb - 0.02) - Y)
    # shaft around the ankle and shin
    tb = F.limb('leg' + s); rm = limb_radius(F, 'leg' + s); off = limb_offset(F, 'leg' + s)
    if under: rm0 = rm; rm = lambda t: np.maximum(rm0(t), under.limb_r('leg' + s)(t))
    ank = L.ank
    t_top, _ = F.limb_t('leg' + s, np.array([[ank[0], ytop, ank[2]]])); t_top = float(t_top[0])
    ts = np.linspace(min(t_top, 1.9) - 0.1, 2.0, 8)
    vol = d
    sh = np.full(n, 1.0)
    r_ank = float(limb_radius(F, 'leg' + s)(1.9)) + shaft_ease * k + 0.006 * k
    for i in range(len(ts)):
        c = tb.centre(ts[i]) + off(ts[i]) * [1, 0, 1]
        r = (shaft_r(ts[i]) * k if shaft_r else max(float(rm(ts[i])) + shaft_ease * k, r_ank))
        if i == 0: prev = (c, r); continue
        (p0, r0) = prev; p1 = c if i < len(ts) - 1 else c + [0, -0.06 * k, -0.005]
        ax = p1 - p0; l2 = ax @ ax; uu = np.clip(((X - p0[0]) * ax[0] + (Y - p0[1]) * ax[1] + (Z - p0[2]) * ax[2]) / l2, 0, 1)
        ex, ey, ez = X - p0[0] - uu * ax[0], Y - p0[1] - uu * ax[1], (Z - p0[2] - uu * ax[2]) / 1.12
        sh = np.minimum(sh, np.sqrt(ex * ex + ey * ey + ez * ez) - lerp(r0, r, uu)); prev = (c, r)
    vol = smin(vol, sh, 0.035 * k)
    vol = np.maximum(vol, (yb - 0.02) - Y)
    S = SDF(ndimage.gaussian_filter(vol.astype(np.float32), 0.8), lo, h)
    V, T = S.mesh()

    def field(P):
        qq = np.clip((P[:, 2] - L.z0) / (L.z1 - L.z0), 0, 1)
        f = P[:, 1] - (base + L.lift(qq) + heel * ss(0.55, 0.3, qq) - 0.002)
        if shaft > 0: f = np.minimum(f, ytop - P[:, 1] + (top_cut(P) if top_cut else 0))
        else:
            # low shoe opening
            # topline: higher at the heel and over the instep, dipping under the ankle bones
            line = base + np.interp(qq, [0, 0.15, 0.3, 0.42, 0.55, 1], [0.068, 0.062, 0.052, 0.062, 0.11, 0.2]) * k
            f = np.minimum(f, line - P[:, 1])
        return f
    g = G(V, T); g = cut(g, field(g.V)); g = largest(g)
    V, T = remesh(g.V, g.T, edge * max(k, 0.8)); g = largest(G(V, T))
    g.V = S.project(g.V, 0, 2); g.V = settle_boundary(g, field, S)
    # uv panels: outer, inner, and a back seam split
    C = g.V[g.T].mean(1); qq = np.clip((C[:, 2] - L.z0) / (L.z1 - L.z0), 0, 1)
    unwrap(g, (C[:, 0] > L.cx(qq)).astype(int), [0, 1, 0])
    g.W = smooth(F.weights(g.V, ['leg' + s, 'foot' + s], k=10, sigma=0.02), g.A, 10)
    g.meta.update(kind='shoe', last=L)
    so = _sole(L, 0.0, sole, grow, heel)
    so.W = smooth(F.weights(so.V, ['foot' + s, 'leg' + s], k=10, sigma=0.03), so.A, 6)
    # soles bend only at the ball
    so.meta.update(kind='sole', last=L)
    L.ytop, L.base, L.heel_h, L.sdf = ytop, base, heel, S
    return g, so, L


def laces(F, L, g, q0=0.68, y1=None, n=7, width=0.022, r=0.0022, cross=True):
    """Criss-cross lacing up the front of a shoe, with eyelets."""
    S = surf(g); k = F.s; y1 = y1 or L.ytop - 0.015
    # centre line found by casting at the front of the boot, sweeping from the toe box up the shaft
    piv = np.array([L.cx(0.3), L.base + 0.01 * k, L.ank[2] - 0.01])
    a0 = np.array([L.cx(q0), L.base + L.height(q0), L.z(q0)])
    ang0 = np.arctan2(a0[1] - piv[1], a0[2] - piv[2])
    angs = np.linspace(ang0, np.arctan2(L.ank[1] - piv[1], 0.06 * k), 16)
    O = np.repeat(piv[None], 16, 0); D = np.stack([0 * angs, np.sin(angs), np.cos(angs)], 1)
    P, N, ok = S.cast(O, D, True, 0.3); P, N = P[ok], N[ok]
    if y1 > P[-1, 1] + 0.01:
        ys = np.linspace(P[-1, 1], y1, 16)[1:]; O = np.stack([0 * ys + piv[0], ys, 0 * ys + piv[2]], 1)
        P2, N2, ok = S.cast(O, np.tile([0, 0, 1.], (len(ys), 1)), True, 0.3); P, N = np.concatenate([P, P2[ok]]), np.concatenate([N, N2[ok]])
    else:
        keep = P[:, 1] < y1; P, N = P[keep], N[keep]
    P = ndimage.gaussian_filter1d(resample(P, 40, False), 2, axis=0, mode='nearest'); P, N = S.near(P)
    N = norm(ndimage.gaussian_filter1d(N, 3, axis=0, mode='nearest'))
    t = norm(np.gradient(P, axis=0)); sd = norm(np.cross(N, t))
    idx = np.linspace(3, 37, n).astype(int)
    Lp, Ln = S.near(P[idx] + sd[idx] * width * k); Rp, Rn = S.near(P[idx] - sd[idx] * width * k)
    segs = []
    for i in range(n - 1):
        for j, (A, B_, na, nb_) in enumerate(((Lp[i], Rp[i + 1], Ln[i], Rn[i + 1]), (Rp[i], Lp[i + 1], Rn[i], Ln[i + 1])) if cross else ((Lp[i], Rp[i], Ln[i], Rn[i]),)):
            t_ = np.linspace(0, 1, 5); q, qn = S.near(A + (B_ - A) * t_[:, None])
            lift = 0.0012 + (0.0025 + 0.0015 * j) * np.sin(t_ * np.pi) ** 0.7
            segs.append(tube(q + qn * lift[:, None], r, 4, cap=False, flat=0.7))
    for i, sgm in enumerate(segs): sgm.UV = sgm.UV + [0, i * 0.03]
    lace = merge(segs); lace.W = S.weights(lace.V)
    eye = studs(np.concatenate([Lp, Rp]) + np.concatenate([Ln, Rn]) * 0.0015, np.concatenate([Ln, Rn]), 0.0034, 'rivet', 5); eye.W = S.weights(eye.V)
    # tongue conforms to the upper
    Q = []
    for o in np.linspace(-1, 1, 5):
        q, qn = S.near(P + sd * o * width * 1.35 * k); Q.append(q + qn * (0.0012 + 0.001 * (1 - o * o)))
    Q = np.stack(Q, 1)
    tongue = sheet(Q, False, ('n', np.repeat(N[:, None], 5, 1))); tongue.W = S.weights(tongue.V); tongue.meta['kind'] = 'ribbon'
    return lace, eye, tongue


def sandal(F, s='L', sole=0.012, straps=((0.74, 0.026, 0.0), (0.56, 0.03, 0.02))):
    """Open sandal: a thin sole and straps laid over the hull of the foot. Returns (sole, [straps], last)."""
    from scipy.spatial import ConvexHull
    from .field import sample_surface
    from .trim import limb_ring
    k = F.s; L = Last(F, s, ease=0.003, toe=0.006, spring=0.004)
    m = ((F.part['foot' + s] + F.part['leg' + s]) > 0.5) & (F.V[:, 1] < 0.3 * k)
    body = G(F.V, F.tris(m), W=F.W)
    P, _, _ = sample_surface(body.V, body.T, spacing=0.003)
    y0 = float(np.percentile(P[:, 1], 0.5))
    so = _sole(L, y0 - sole + 0.003, sole, 0.003, 0.0, bevel=0.002)
    so.W = smooth(F.weights(so.V, ['foot' + s], k=10, sigma=0.03), so.A, 6); so.meta.update(kind='sole')
    out = []
    for q, w, tilt in straps:
        rows = []
        for o in np.linspace(-0.5, 0.5, 5):
            z = L.z(q) + o * w * k
            S_ = P[(np.abs(P[:, 2] - z - tilt * (P[:, 0] - L.cx(q)) / 0.05) < 0.006) & (P[:, 1] < 0.12 * k)]
            if len(S_) < 10: continue
            Q = S_[:, :2]; Q = np.concatenate([Q, [[Q[:, 0].min(), y0], [Q[:, 0].max(), y0]]])
            H = Q[ConvexHull(Q).vertices]
            c = np.array([Q[:, 0].mean(), y0])
            a = np.linspace(0.0, np.pi, 20); D = np.stack([np.cos(a), np.sin(a)], 1)
            e = np.roll(H, -1, 0) - H; A0 = H - c
            den = D[:, None, 0] * e[None, :, 1] - D[:, None, 1] * e[None, :, 0]; den = np.where(np.abs(den) < 1e-12, 1e-12, den)
            t = (A0[None, :, 0] * e[None, :, 1] - A0[None, :, 1] * e[None, :, 0]) / den
            u = (A0[None, :, 0] * D[:, None, 1] - A0[None, :, 1] * D[:, None, 0]) / den
            r = np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0), t, 0).max(1)
            r[0] = r[1]; r[-1] = r[-2]
            xy = c + D * (r + 0.004)[:, None]
            rows.append(np.stack([xy[:, 0], xy[:, 1], z + tilt * (xy[:, 0] - L.cx(q)) / 0.05], 1))
        if len(rows) < 3: continue
        R = gsm(np.array(rows), 0.8)
        g = sheet(R, False, np.array([L.cx(q), y0 - 0.02, L.z(q)]))
        g.W = smooth(F.weights(g.V, ['foot' + s], k=8, sigma=0.02), g.A, 4); g.meta['kind'] = 'band'
        out.append(g)
    ring = limb_ring(Surf(body), F, 'leg' + s, 1.94, 1.985, 0.004, 28, 3, stiff=True)
    ring.W = smooth(F.weights(ring.V, ['foot' + s, 'leg' + s], k=8, sigma=0.02), ring.A, 4); ring.meta['kind'] = 'band'
    out.append(ring)
    # heel strap from the ankle ring down to the sole
    R_, C_, _c = ring.meta['shape']; top = ring.V.reshape(R_, C_, 3)
    top = top[np.argmin(top[..., 1].mean(1))]
    back = top[top[:, 2] < L.ank[2] - 0.02 * k]
    ang = np.arctan2(back[:, 0] - L.ank[0], -(back[:, 2] - L.ank[2])); back = back[np.argsort(ang)]
    O, qq = L.outline(64, 0.0); O = O[qq < 0.12]
    oa = np.arctan2(O[:, 0] - L.ank[0], -(O[:, 1] - L.ank[2])); O = O[np.argsort(oa)]
    A_ = resample(back, 14, False); B_ = resample(np.stack([O[:, 0], 0 * O[:, 0] + y0, O[:, 1]], 1), 14, False)
    R = np.array([lerp(A_, B_, t) for t in np.linspace(0, 1, 6)])
    S = Surf(body); q2, n2 = S.near(R); d = ((R - q2) * n2).sum(-1, keepdims=True)
    R = R + n2 * np.maximum(0.004 - d, 0); R = gsm(R, 0.7)
    g = sheet(R, False, np.array([L.ank[0], y0 + 0.04, L.ank[2] + 0.03]))
    g.W = smooth(F.weights(g.V, ['foot' + s, 'leg' + s], k=8, sigma=0.02), g.A, 4); g.meta['kind'] = 'band'
    out.append(g)
    return so, out, L
