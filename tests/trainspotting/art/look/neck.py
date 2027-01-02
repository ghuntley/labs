"""Joining a new head to the neck opening of a body."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import headmodel as gnm, lids, topo
from old import BONES, BI

NA = 48
ANG = (np.arange(NA) + 0.5) / NA * 2 * np.pi - np.pi


def weld(V, T):
    u, first, inv = np.unique(np.round(V * 5000).astype(int), axis=0, return_index=True, return_inverse=True)
    return V[first], inv.ravel()[T], first


def polar(P, c):
    q = P - c; return np.arctan2(q[:, 0], q[:, 2]), np.hypot(q[:, 0], q[:, 2])


def around(a, vals):
    """Values sampled at angles `a`, resampled evenly all the way round."""
    i = np.argsort(a); vals = np.asarray(vals, float).reshape(len(a), -1)
    out = np.stack([np.interp(ANG, a[i], vals[i, k], period=2 * np.pi) for k in range(vals.shape[1])], 1)
    return ndimage.gaussian_filter1d(out, 1.0, axis=0, mode='wrap')


def at(tab, a):
    tab = np.asarray(tab).reshape(NA, -1)
    return np.stack([np.interp(a, ANG, tab[:, k], period=2 * np.pi) for k in range(tab.shape[1])], 1)


def opening(part, c, top):
    """The open edge round the neck of a part: (radius, height, weights) by angle, or None."""
    W, T, first = weld(part['V'], part['T'])
    best = None
    for l in loops(T):
        q = W[l]
        if len(l) < 8 or abs(q[:, 0].mean()) > 0.04 or q[:, 1].mean() < top - 0.2 or np.abs(q[:, 0]).max() > 0.2: continue
        a, r = polar(q, c)
        if np.ptp(a) < 5: continue
        if best is None or len(l) > len(best): best = l
    if best is None: return None
    q = W[best]; a, r = polar(q, c)
    return around(a, np.c_[r, q[:, 1]]), around(a, part['W'][first[best]])


@functools.lru_cache(None)
def rim():
    H = gnm.head(); return loops(H.T[topo.skin_tris()])[0]


@functools.lru_cache(None)
def climb():
    """Where each vertex of the model lies on the neck: 0 at its foot, rising evenly over the skin to 1 under the jaw and skull."""
    from scipy import sparse
    from scipy.sparse.linalg import spsolve
    H = gnm.head(); V = H.V; A = lids.adj().tocsr(); R = rim()
    used = np.zeros(len(V), bool); used[H.T[topo.skin_tris()].ravel()] = True
    hw = H.W[:, 1:].sum(1)
    top = (hw > 0.92) | H.g('ears') | (V[:, 1] > 0.28) | H.g('mouth_sock')
    val = np.ones(len(V)); val[R] = 0
    free = used & ~top; free[R] = False
    fixed = ~free
    M = (sparse.diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    val[free] = spsolve(M[free][:, free].tocsc(), -(M[free][:, fixed] @ val[fixed]))
    return np.clip(val, 0, 1), used


NT = 16


def _grid(a, t, vals, sel):
    """Mean of `vals` over angle and climb, filled and smoothed."""
    ia = ((a + np.pi) / (2 * np.pi) * NA).astype(int) % NA; it = np.clip((t * NT).astype(int), 0, NT - 1)
    S = np.zeros((NA, NT)); C = np.zeros((NA, NT))
    np.add.at(S, (ia[sel], it[sel]), vals[sel]); np.add.at(C, (ia[sel], it[sel]), 1)
    f = lambda X, s: ndimage.gaussian_filter(X, s, mode=('wrap', 'nearest'))
    out = f(S, (1.5, 0.8)) / np.maximum(f(C, (1.5, 0.8)), 1e-6)
    wide = f(S, (4, 3)) / np.maximum(f(C, (4, 3)), 1e-6)
    k = np.clip(f(C, (1.5, 0.8)) * 2, 0, 1)
    return out * k + wide * (1 - k)


def _look(G, a, t):
    ia = (a + np.pi) / (2 * np.pi) * NA - 0.5; it = np.clip(t * NT - 0.5, 0, NT - 1)
    return ndimage.map_coordinates(G, [ia, it], order=1, mode='grid-wrap')


def fit(W, c, target, drop=0.02, inset=-0.002, reach=0.07, girth=1.0, clear=None):
    """Draws the foot of the neck of head W (in body space) to fill `target` (radius, height by angle).
    The change is worked out on a coarse grid over the neck, so that the skin bends and never crumples."""
    H = gnm.head(); R = rim(); t, used = climb(); a, r = polar(W, c)
    sel = used & (t < 0.999) & H.g('skin_exterior')
    tg = ndimage.gaussian_filter1d(target, 1.5, axis=0, mode='wrap')
    own = around(a[R], W[R, 1])[:, 0]
    own = ndimage.gaussian_filter1d(own, 2.0, mode='wrap')
    # only ever stretch downward, and gently
    dy = np.minimum(tg[:, 1] - drop - own, 0)
    dy = ndimage.gaussian_filter1d(ndimage.minimum_filter1d(dy, 7, mode='wrap'), 3, mode='wrap')
    fall = (1 - t) ** 2 * used
    y = W[:, 1] + at(dy, a)[:, 0] * fall
    Gr = _grid(a, t, r, sel); Gy = _grid(a, t, y, sel)
    back = ss(1.2, 2.2, np.abs(ANG))  # behind, a collar stands close and the neck stays inside it
    tr = (tg[:, 0] * girth - inset - 0.002 * back)[:, None]; ty = tg[:, 1][:, None]
    up = Gy - ty
    # the radius at which each column of the neck crosses the collar
    cross = np.array([np.interp(0.0, up[i], Gr[i]) for i in range(NA)])
    cross = ndimage.gaussian_filter1d(cross, 2.0, mode='wrap')[:, None]
    tt = ((np.arange(NT) + 0.5) / NT)[None, :]
    k = ss(reach, -0.005, up) * ss(1.0, 0.7, tt)
    D = (tr - cross) * k
    # below the collar the flare of the shoulders is drawn in
    want = Gr + D
    cap = tr + 0.002 + np.maximum(up, 0) * 0.8 - np.minimum(np.maximum(-up - 0.01, 0), 0.02) * 0.3
    soft = lambda x, m, e=0.003: m - e * np.logaddexp(0, (m - x) / e)
    held = soft(want, cap)
    want = lerp(want, held, ss(0.03, 0.0, up) * ss(1.0, 0.8, tt))
    if clear is not None:
        ys, G = clear
        G = np.minimum(G, 0.2)
        iy = np.clip((Gy - ys[0]) / 0.005, 0, len(ys) - 1)
        lim = ndimage.map_coordinates(G, [np.repeat(np.arange(NA)[:, None], NT, 1), iy], order=1, mode='nearest') - 0.001
        lim = np.where(Gy > ys[-1], 1.0, lim)
        lim = np.maximum(lim, want - 0.02)
        want = lerp(want, soft(want, lim, 0.003), ss(1.0, 0.8, tt))
    D = ndimage.gaussian_filter(want - Gr, (1.5, 0.8), mode=('wrap', 'nearest'))
    D = D * ss(1.0, 0.85, tt)
    d = _look(D, a, t) * used * (t < 0.999)
    dirn = np.stack([np.sin(a), np.zeros(len(a)), np.cos(a)], 1)
    out = W + dirn * d[:, None]; out[:, 1] = y
    # and relax what little unevenness is left
    m = ss(0.9, 0.3, t) * used
    out = taubin(out, lids.adj(), 6, mask=m)
    # whatever of the foot still flares below the collar is drawn in
    a2, r2 = polar(out, c); lim2 = at(tr[:, 0], a2)[:, 0]; u2 = out[:, 1] - at(ty[:, 0], a2)[:, 0]
    pull = np.maximum(r2 - lim2, 0) * ss(0.0, -0.015, u2) * used * (t < 0.6)
    pull = np.maximum(pull, smooth(pull, lids.adj(), 6) * used)
    out = out - np.stack([np.sin(a2), np.zeros(len(a2)), np.cos(a2)], 1) * pull[:, None]
    return out, _look(k * np.ones_like(D), a, t) * used


def weights(W, c, old, target=None, tw=None):
    """Bone weights for a head: the skull rides the head bone; the neck takes after the earlier head and the collar it meets."""
    H = gnm.head(); t, used = climb()
    d, i = cKDTree(old['V']).query(W, k=10); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    out = (old['W'][i] * w[..., None]).sum(1)
    own = ss(0.35, 1.0, t)
    own = np.where(used, own, 1.0)
    if target is not None:
        a, _ = polar(W, c); tc = at(target, a); k = ss(0.05, -0.005, W[:, 1] - tc[:, 1]) * ss(0.9, 0.5, t) * used
        out = lerp(out, at(tw, a), k[:, None])
    rigid = np.zeros_like(out); rigid[:, BI['head']] = 1
    out = lerp(out, rigid, own[:, None])
    cols = np.where(out.max(0) > 1e-3)[0]
    sm = out.copy(); sm[:, cols] = smooth(out[:, cols], lids.adj(), 25, 0.5, mask=used * (t < 0.999) * 1.0)
    return np.where(used[:, None], sm, rigid)


def clearance(part, c, y0):
    """The innermost radius of a body's clothing about the neck, by angle and height."""
    V, T = part['V'], part['T']
    T = T[(V[T][:, :, 1].max(1) > y0 - 0.06) & (np.abs(V[T][:, :, 0]).min(1) < 0.2)]
    rng = np.random.default_rng(0); k = 16
    b = rng.dirichlet([1, 1, 1], (len(T), k)); P = np.einsum('tkj,tjc->tkc', b, V[T]).reshape(-1, 3)
    a, r = polar(P, c); ys = y0 - 0.06 + np.arange(48) * 0.005
    G = np.full((NA, 48), 1.0)
    ia = ((a + np.pi) / (2 * np.pi) * NA).astype(int) % NA; iy = np.round((P[:, 1] - ys[0]) / 0.005).astype(int)
    ok = (iy >= 0) & (iy < 48) & (r > 0.03)
    np.minimum.at(G, (ia[ok], iy[ok]), r[ok])
    G = ndimage.minimum_filter(G, (3, 2), mode=('wrap', 'nearest'))
    return ys, G
