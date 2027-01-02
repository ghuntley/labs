"""Eyelid geometry on the GNM head: margin curves, the opening each face shows, and a clean closure."""
import functools
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
from geo import *
import headmodel as gnm

EYE_R = 0.0146  # eyeball radius in template metres; the runtime reads it from each head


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


def set_opening(V, J, up=0.0, down=0.0):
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
        prof = np.sin(np.pi * f) ** 1.1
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


def fit_opening(V, J, top, bottom, most=0.003):
    """Adjust the lids until the visible opening spans `bottom`..`top` eyeball radii."""
    for _ in range(3):
        o = (opening(V, J[2], 1) + opening(V, J[3], -1)) / 2
        a, b = np.clip((top - o[2]) * EYE_R, -most, most), np.clip((o[3] - bottom) * EYE_R, -most, most)
        if abs(a) < 0.00015 and abs(b) < 0.00015: break
        V = set_opening(V, J, a * 1.15, b * 1.15)
    return V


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
    # ease the pinch at the corners
    pinch = np.zeros(len(V))
    for sg in (1, -1):
        u, _ = margins(sg)
        for i in (u[0], u[-1]): pinch = np.maximum(pinch, np.exp(-(np.linalg.norm(H.V - H.V[i], axis=1) / 0.004) ** 2))
    pinch *= ext
    fixc = (W - V) * (1 - 0.6 * pinch[:, None])
    W = V + lerp(W - V, smooth(fixc, A, 8), pinch[:, None])
    return W - V
