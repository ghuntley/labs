"""Eyelid geometry on the GNM head: margin curves, the opening each face shows, and a clean closure."""
import functools
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
from .geo import *
from . import gnm
EYE_R = 0.0146  # eyeball radius in template metres


@functools.lru_cache(None)
def adj():
    H = gnm.head(); return adjacency(H.Q[H.faces(H.g('skin'), H.Q)], len(H.V))


@functools.lru_cache(None)
def skin_tris():
    H = gnm.head(); return H.T[H.faces(H.g('skin'))]


@functools.lru_cache(None)
def margins(sg):
    """(upper, lower) vertex ids along the edge where lid meets eyeball, inner to outer corner. Corners belong to both."""
    H = gnm.head(); V = H.V
    T = H.T[H.faces(H.g('skin_exterior'))]
    lp = next(l for l in loops(T) if np.linalg.norm(V[l].mean(0) - H.J[2 if sg > 0 else 3]) < 0.03)
    x = sg * V[lp, 0]; i0, i1 = int(np.argmin(x)), int(np.argmax(x))
    lp = np.roll(lp, -i0); k = (i1 - i0) % len(lp)
    a, b = lp[:k + 1], np.r_[lp[k:], lp[0]][::-1]
    return (a, b) if V[a, 1].mean() > V[b, 1].mean() else (b, a)


def curve(P, u):
    """Points at fractions u of the arc length of polyline P."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
    return np.stack([np.interp(u, s, P[:, i]) for i in range(3)], -1)


def height_at(P):
    o = np.argsort(P[:, 0]); return lambda x: np.interp(x, P[o, 0], P[o, 1])


def eye_of(sg): return 2 if sg > 0 else 3


@functools.lru_cache(None)
def edge_dist(sg):
    """Distance of every template vertex from the lid margin of one eye."""
    H = gnm.head(); u, l = margins(sg); t = np.linspace(0, 1, 120)
    return cKDTree(np.concatenate([curve(H.V[u], t), curve(H.V[l], t)])).query(H.V)[0]


def diffuse(target, w, hold, k=2.0):
    """Spread target values with weight w over the skin; `hold` pins vertices at zero. Vertices with w >= 10 take their target exactly."""
    A = adj(); L = (sparse.diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    fixed = w >= 10; free = ~fixed
    M = (sparse.diags(w + hold + 1e-4) + k * L).tocsr()
    rhs = (w[:, None] * target)[free] - M[free][:, fixed] @ target[fixed]
    out = np.array(target, float); out[free] = spsolve(M[free][:, free].tocsc(), rhs)
    return out


def opening(V, c, sg, n=160, ext=0.036):
    """The visible opening of one eye seen from the front, in eyeball radii: [x0, x1, top, bottom] at the centre."""
    T = skin_tris()
    near = (np.abs(V[T] - c) < ext).all(2).any(1); T = T[near]
    P = np.stack([((V[:, 0] - c[0]) / ext + 0.5) * n, (0.5 - (V[:, 1] - c[1]) / ext) * n, -(V[:, 2] - c[2])], 1)
    _, _, zb = raster(P, T, n, n)
    g = ((np.arange(n) + 0.5) / n - 0.5) * ext; x, y = np.meshgrid(g, -g)
    rr = np.hypot(x, y); z = np.sqrt(np.maximum(EYE_R ** 2 - rr ** 2, 0))
    vis = (rr < EYE_R) & (-zb < z)
    cols = np.where(vis.any(0))[0]
    mid = vis[:, n // 2 - 6:n // 2 + 6].any(1)
    xs = sg * x[0, cols]
    return np.array([xs.min(), xs.max(), y[mid, 0].max(), y[mid, 0].min()]) / EYE_R


def socket(V, J, k=1.0):
    """Thin the puffy skin of the lids so the eye sits in its socket."""
    H = gnm.head(); T = skin_tris(); N = vnormals(V, T); sink = np.zeros(len(V))
    ext = H.g('skin_exterior')
    for sg in (1, -1):
        c = J[eye_of(sg)]; u, l = margins(sg); rel = V - c
        near = (np.linalg.norm(rel, axis=1) < 0.035) & ext & (rel[:, 2] > 0)
        above = V[:, 1] - height_at(V[u])(V[:, 0]); below = height_at(V[l])(V[:, 0]) - V[:, 1]
        across = np.exp(-((sg * rel[:, 0] - 0.001) / 0.014) ** 2)
        want = (0.0030 * np.exp(-((above - 0.0075) / 0.0045) ** 2) + 0.0010 * np.exp(-((below - 0.007) / 0.004) ** 2)) * across * near * k
        room = np.linalg.norm(rel, axis=1) - EYE_R - 0.0018
        sink += np.clip(np.minimum(want, room), 0, None)
    return V - smooth(sink, adj(), 3)[:, None] * N


def set_opening(V, J, up=0.0, down=0.0, shape=1.1):
    """Move the middle of the upper lid up and of the lower lid down by the given metres, sliding over the eyeball."""
    H = gnm.head(); skin = H.g('skin'); D = np.zeros_like(V); t = np.linspace(0, 1, 100)
    for sg in (1, -1):
        c = J[eye_of(sg)]; u, l = margins(sg)
        U, L = curve(V[u], t), curve(V[l], t)
        du, iu = cKDTree(U).query(V); dl, il = cKDTree(L).query(V)
        near = skin & (np.minimum(du, dl) < 0.02)
        # which lid a vertex belongs to, by its place on the template
        hu, hl = height_at(U), height_at(L)
        x0, x1 = U[0, 0], U[-1, 0]
        f = np.clip((V[:, 0] - x0) / (x1 - x0), 0, 1)
        prof = np.sin(np.pi * f) ** shape
        mid = (hu(V[:, 0]) + hl(V[:, 0])) / 2
        upper = np.where(np.minimum(du, dl) < 0.004, du < dl, V[:, 1] > mid).astype(float)
        upper = smooth(upper, adj(), 2)
        wu = np.exp(-(du / 0.009) ** 2); wl = np.exp(-(dl / 0.008) ** 2)
        dy = (upper * wu * up - (1 - upper) * wl * down) * prof * near
        rel = V - c; r0 = np.linalg.norm(rel, axis=1)
        # rotate about the eye's x axis so the lid stays on the eyeball
        ang = dy / np.maximum(np.hypot(rel[:, 1], rel[:, 2]), 0.006)
        cs, sn = np.cos(ang), np.sin(ang)
        Q = rel.copy(); Q[:, 1] = rel[:, 1] * cs + rel[:, 2] * sn; Q[:, 2] = -rel[:, 1] * sn + rel[:, 2] * cs
        D += Q - rel
    return V + D


def fit_opening(V, J, top, bottom, most=0.003, shape=1.1):
    """Adjust the lids until the visible opening spans `bottom`..`top` eyeball radii."""
    for _ in range(3):
        o = (opening(V, J[2], 1) + opening(V, J[3], -1)) / 2
        a, b = np.clip((top - o[2]) * EYE_R, -most, most), np.clip((o[3] - bottom) * EYE_R, -most, most)
        if abs(a) < 0.00015 and abs(b) < 0.00015: break
        V = set_opening(V, J, a * 1.15, b * 1.15, shape)
    return V


@functools.lru_cache(None)
def rim(sg):
    """(upper, lower) polylines on the template along the edge of each lid as seen from the front."""
    H = gnm.head(); V = H.V; c = H.J[eye_of(sg)]; T = skin_tris(); n, ext = 320, 0.04
    T = T[(np.abs(V[T] - c) < ext).all(2).any(1)]
    P = np.stack([((V[:, 0] - c[0]) / ext + 0.5) * n, (0.5 - (V[:, 1] - c[1]) / ext) * n, -(V[:, 2] - c[2])], 1)
    _, _, zb = raster(P, T, n, n)
    g = ((np.arange(n) + 0.5) / n - 0.5) * ext; x, y = np.meshgrid(g, -g)
    rr = np.hypot(x, y); vis = (rr < EYE_R) & (-zb < np.sqrt(np.maximum(EYE_R ** 2 - rr ** 2, 0)))
    cols = np.where(vis.sum(0) > 2)[0]
    if sg < 0: cols = cols[::-1]
    up, lo = [], []
    for j in cols[::3]:
        i = np.where(vis[:, j])[0]; a, b = max(i[0] - 2, 0), min(i[-1] + 2, n - 1)
        up.append([g[j], -g[a], -zb[a, j]]); lo.append([g[j], -g[b], -zb[b, j]])
    f = lambda q: gaussian_filter1d(np.array(q), 2, axis=0, mode='nearest') + c
    return f(up), f(lo)


def contour(V, c, sg, k=9, n=160, ext=0.04):
    """Height of the upper and lower edge of the visible opening at k places across it, in eyeball radii."""
    T = skin_tris(); T = T[(np.abs(V[T] - c) < ext).all(2).any(1)]
    P = np.stack([((V[:, 0] - c[0]) / ext + 0.5) * n, (0.5 - (V[:, 1] - c[1]) / ext) * n, -(V[:, 2] - c[2])], 1)
    _, _, zb = raster(P, T, n, n)
    g = ((np.arange(n) + 0.5) / n - 0.5) * ext; x, y = np.meshgrid(g, -g)
    rr = np.hypot(x, y); vis = (rr < EYE_R) & (-zb < np.sqrt(np.maximum(EYE_R ** 2 - rr ** 2, 0)))
    cols = np.where(vis.any(0))[0]
    if sg < 0: cols = cols[::-1]
    top, bot = [], []
    for f in np.linspace(0, 1, k + 2)[1:-1]:
        j = cols[int(round(f * (len(cols) - 1)))]; i = np.where(vis[:, j])[0]
        top.append(-g[i[0]] / EYE_R); bot.append(-g[i[-1]] / EYE_R)
    return np.array(top), np.array(bot)


def widen(V, J, inner=0.0018, outer=0.0016, drop=0.0004):
    """Draw the corners of each eye apart. The statistical mean has a short fissure with no room for the caruncle."""
    H = gnm.head(); D = np.zeros_like(V); skin = H.g('skin')
    for sg in (1, -1):
        c = J[eye_of(sg)]; u, _ = margins(sg); a, b = V[u[0]], V[u[-1]]
        side = (sg * (V[:, 0]) > 0.004) & skin
        for p, d, rad in ((a, np.array([-sg * inner, -drop, 0]), (0.0075, 0.006, 0.012)), (b, np.array([sg * outer, 0.0002, 0]), (0.008, 0.0065, 0.012))):
            w = np.exp(-(((V - p) / rad) ** 2).sum(1)) * side
            q = w[:, None] * d
            rel = V - c; r0 = np.linalg.norm(rel, axis=1); r1 = np.linalg.norm(rel + q, axis=1)
            near = ss(0.021, 0.0155, r0)
            q = q - norm(rel + q) * ((r1 - r0) * near)[:, None]
            D += q
    return V + D


def shape(V, J, top, bot, k=0.7, most=0.002):
    """Bend each lid toward a target profile. top, bot: heights in eyeball radii at evenly spaced places across the opening."""
    H = gnm.head(); skin = H.g('skin'); D = np.zeros_like(V); t = np.linspace(0, 1, 100)
    m = len(top); fs = np.r_[0, np.linspace(0, 1, m + 2)[1:-1], 1]
    for sg in (1, -1):
        c = J[eye_of(sg)]; u, l = margins(sg)
        o = opening(V, c, sg); ct, cb = contour(V, c, sg, m)
        dt = np.r_[0, np.clip((np.asarray(top) - ct) * k * EYE_R, -most, most), 0]
        db = np.r_[0, np.clip((np.asarray(bot) - cb) * k * EYE_R, -most, most), 0]
        U, L = curve(V[u], t), curve(V[l], t)
        du, _ = cKDTree(U).query(V); dl, _ = cKDTree(L).query(V)
        near = skin & (np.minimum(du, dl) < 0.02)
        rel = V - c; f = (sg * rel[:, 0] / EYE_R - o[0]) / (o[1] - o[0])
        mid = (height_at(U)(V[:, 0]) + height_at(L)(V[:, 0])) / 2
        upper = smooth(np.where(np.minimum(du, dl) < 0.004, du < dl, V[:, 1] > mid).astype(float), adj(), 2)
        wu = np.exp(-(du / 0.008) ** 2); wl = np.exp(-(dl / 0.007) ** 2)
        dy = (upper * wu * np.interp(f, fs, dt) + (1 - upper) * wl * np.interp(f, fs, db)) * near * 1.15
        ang = dy / np.maximum(np.hypot(rel[:, 1], rel[:, 2]), 0.006); cs, sn = np.cos(ang), np.sin(ang)
        Q = rel.copy(); Q[:, 1] = rel[:, 1] * cs + rel[:, 2] * sn; Q[:, 2] = -rel[:, 1] * sn + rel[:, 2] * cs
        D += Q - rel
    return V + D


def profile(top, bot, m=9, peak=0.42, trough=0.55, full=0.7):
    """A natural fissure: the upper lid peaks inside the middle, the lower lid dips outside it."""
    f = np.linspace(0, 1, m + 2)[1:-1]
    arc = lambda p, e: np.sin(np.pi * np.where(f < p, 0.5 * f / p, 0.5 + 0.5 * (f - p) / (1 - p))) ** e
    a, b = lerp(bot, top, 0.2), lerp(bot, top, 0.4)       # inner and outer corner heights
    base = lerp(a, b, f)
    return base + (top - base) * arc(peak, full), base + (bot - base) * arc(trough, full * 0.9)


@functools.lru_cache(None)
def _shelf_w():
    H = gnm.head(); A = adj(); ext = H.g('skin_exterior'); t = np.linspace(0, 1, 100); w = np.zeros(len(H.V))
    for sg in (1, -1):
        u, l = margins(sg)
        du, _ = cKDTree(curve(H.V[u], t)).query(H.V); dl, il = cKDTree(curve(H.V[l], t)).query(H.V)
        low = smooth((dl < du).astype(float), A, 2)
        w += ss(0.0, 0.0010, dl) * np.exp(-(np.maximum(dl - 0.0018, 0) / 0.004) ** 2) * low * np.sin(np.pi * t[il]) ** 0.7 * ext
    return w


def shelf(V, k=1.0):
    """Give the lower lid its thickness, so that it meets the globe with a ledge instead of a knife edge."""
    V = V.copy(); V[:, 2] += 0.0011 * k * _shelf_w(); return V


def seat(V, J, shift):
    """Move both eyeballs by `shift` (x outward) and carry the lids with them, keeping their distance from the globe."""
    H = gnm.head(); V = V.copy(); J = J.copy()
    for sg in (1, -1):
        j = eye_of(sg); d = np.array(shift, float) * [sg, 1, 1]; c = J[j].copy()
        w = ss(0.014, 0.002, edge_dist(sg)) * H.g('skin')
        rel = V - c; r0 = np.linalg.norm(rel, axis=1)
        Q = V + d * w[:, None]
        rel1 = Q - (c + d); r1 = np.linalg.norm(rel1, axis=1)
        hold = ss(0.02, 0.016, r0) * H.g('skin')
        V = Q + norm(rel1) * ((r0 - r1) * hold)[:, None]
        J[j] = c + d; V[H.g('left_eye' if sg > 0 else 'right_eye')] += d
    return V, J


def close(V, J, D):
    """A closure for the face V, starting from the model's own closure D: the lids meet along one clean line,
    the lower lid rises to meet the upper, and the closed lid lies smoothly over the eyeball."""
    H = gnm.head(); A = adj(); ext = H.g('skin_exterior'); skin = H.g('skin')
    W = V + D
    fix = np.zeros_like(V); w = np.zeros(len(V)); hold = np.ones(len(V)); zone = np.zeros(len(V))
    for sg in (1, -1):
        c = J[eye_of(sg)]; u, l = margins(sg)
        t = np.linspace(0, 1, 200)
        U0, L0 = curve(V[u], t), curve(V[l], t)
        x0, x1 = V[u[0], 0], V[u[-1], 0]
        # where the lids meet: a gentle downward arc a little above the resting lower lid
        lo, hi = height_at(L0), height_at(U0)
        def seam(x):
            f = np.clip((x - x0) / (x1 - x0), 0, 1)
            return lo(x) + 0.22 * np.maximum(hi(x) - lo(x), 0) * np.sin(np.pi * f) ** 0.5
        for ids, sgn in ((l, -1), (u, 1)):
            P = W[ids]; R0 = V[ids]
            f = np.clip((R0[:, 0] - x0) / (x1 - x0), 0, 1)
            x = lerp(R0[:, 0], P[:, 0], 0.5)
            y = seam(x) - sgn * 0.0004 * np.sin(np.pi * f) ** 0.5  # a slight overlap leaves no slit
            # keep each margin point on the eyeball
            r = np.maximum(np.linalg.norm(R0 - c, axis=1), EYE_R + 0.0002)
            r = lerp(np.linalg.norm(R0 - c, axis=1), r, np.sin(np.pi * f))
            dx, dy = x - c[0], y - c[1]
            z = c[2] + np.sqrt(np.maximum(r ** 2 - dx ** 2 - dy ** 2, (0.3 * r) ** 2))
            z = lerp(R0[:, 2], z, ss(0.0, 0.25, np.minimum(f, 1 - f)))
            Q = np.stack([x, y, z], 1)
            fix[ids] = Q - P; w[ids] = 30
        dist = edge_dist(sg)
        hold = np.minimum(hold, np.where(skin, ss(0.008, 0.02, dist), 1.0))
        zone = np.maximum(zone, ss(0.016, 0.006, dist) * ext * ss(0.0005, 0.003, dist))
    W = W + diffuse(fix, w, hold * 2 + 0.01) * skin[:, None]
    # relax the stretched lid
    W = taubin(W, A, 12, mask=zone)
    W = smooth(W, A, 4, 0.5, mask=zone * 0.6)
    # and keep it outside the eyeball
    for sg in (1, -1):
        c = J[eye_of(sg)]; rel = W - c; r = np.linalg.norm(rel, axis=1)
        need = EYE_R + 0.0004 + 0.0014 * ss(0.0, 0.004, edge_dist(sg))
        need = np.minimum(need, np.maximum(np.linalg.norm(V - c, axis=1), EYE_R + 0.0004))
        push = np.where(ext & (r < 0.03) & (rel[:, 2] > 0), np.maximum(need - r, 0), 0)
        for _ in range(6): push = np.maximum(push, smooth(push, A, 1))
        W = W + norm(rel) * push[:, None]
    return W - V
