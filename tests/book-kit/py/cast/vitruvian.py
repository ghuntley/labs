"""CharMorph Vitruvian (CC0): its head mesh and 4K skin, eye and mouth maps, and their transfer onto GNM."""
import functools, glob, os
import numpy as np, cv2
from scipy import sparse
from scipy.sparse.linalg import factorized
from scipy.spatial import cKDTree
from .geo import *
from . import gnm, lids

D = f'{SRC}/vitruvian'; X = f'{SRC}/vit'
C3 = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])


@functools.lru_cache(None)
def mesh():
    d = np.load(f'{X}/mesh.npz')
    V = np.load(f'{D}/morphs/L1/Default.npy') @ C3.T
    t = np.floor(d['UV'].mean(1)).astype(int); tile = 1001 + t[:, 0] + 10 * t[:, 1]
    return dict(V=V, T=d['T'].astype(np.int64), UV=d['UV'] - t[:, None], tile=tile, M=d['M'])


def morph(name):
    p = glob.glob(f'{D}/morphs/*/{name}.np*')[0]; n = len(mesh()['V'])
    if p.endswith('.npy'):
        return np.load(p) @ C3.T
    z = np.load(p); a = np.zeros((n, 3)); a[z['idx'].astype(int)] = z['delta']; return a @ C3.T


def shape(**kw):
    V = mesh()['V'].copy()
    for k, w in kw.items(): V += morph(k) * w
    return V


@functools.lru_cache(8)
def tex(name, n=2048):
    a = np.load(f'{X}/{name}.npy', mmap_mode='r').astype(np.float32)
    if 'Color' not in name: a = a[..., 0]
    return cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA) if n != a.shape[0] else a


def part(tile):
    m = mesh(); k = m['tile'] == tile; return m['T'][k], m['UV'][k]


def eyes(V=None):
    V = mesh()['V'] if V is None else V; T, _ = part(1005); P = V[np.unique(T)]
    return np.array([(P[P[:, 0] * s > 0].min(0) + P[P[:, 0] * s > 0].max(0)) / 2 for s in (1, -1)])


# ------------------------------------------------------------------ registration onto the GNM head
@functools.lru_cache(None)
def head_mesh():
    """Vitruvian head skin without the pockets behind the eyes: V, T, UV."""
    V = mesh()['V']; T, U = part(1001); keep = np.ones(len(T), bool); C = V[T].mean(1)
    for e in eyes(V):
        keep &= ~((np.linalg.norm(C - e, axis=1) < 0.0128) | ((np.hypot(*(C - e)[:, :2].T) < 0.012) & (C[:, 2] < e[2])))
    return V, T[keep], U[keep]


def _front(V, T, c, ext, n):
    P = np.stack([((V[:, 0] - c[0]) / ext + 0.5) * n, (0.5 - (V[:, 1] - c[1]) / ext) * n, -(V[:, 2] - c[2])], 1)
    tid, b, zb = raster(P, T, n, n)
    g = ((np.arange(n) + 0.5) / n - 0.5) * ext; x, y = np.meshgrid(g, -g)
    return tid, b, np.dstack([x + c[0], y + c[1], c[2] - zb])


def _arcs(top, bot, n=9):
    """Resample two polylines (inner to outer) to n points each."""
    u = np.linspace(0, 1, n); return np.concatenate([lids.curve(top, u), lids.curve(bot, u)[1:-1]])


def _eye_arcs(V, T, e, sg, r=0.0125):
    """Visible outline of an eye, seen from the front."""
    near = (np.abs(V[T] - e) < 0.04).all(2).any(1)
    tid, b, P = _front(V, T[near], e, 0.036, 240)
    rr = np.hypot(P[..., 0] - e[0], P[..., 1] - e[1])
    vis = (rr < r) & (P[..., 2] < e[2] + np.sqrt(np.maximum(r * r - rr * rr, 0)))
    cols = np.where(vis.sum(0) > 1)[0]
    if sg < 0: cols = cols[::-1]
    def at(i, j):
        x, y = P[i, j, :2]; return [x, y, e[2] + np.sqrt(max(r * r - (x - e[0]) ** 2 - (y - e[1]) ** 2, 0))]
    return np.array([at(np.argmax(vis[:, j]), j) for j in cols]), np.array([at(len(vis) - 1 - np.argmax(vis[::-1, j]), j) for j in cols])


def _lip_arcs(V, T, c, val):
    """Outline of the lips seen from the front. val(tid, bary) -> 0..1."""
    near = (np.abs(V[T] - c) < 0.07).all(2).any(1); idx = np.where(near)[0]
    tid, b, P = _front(V, T[near], c, 0.08, 320); cov = tid >= 0
    m = np.zeros(tid.shape); m[cov] = val(idx[tid[cov]], b[cov]); m = cv2.GaussianBlur(m, (0, 0), 2) > 0.5
    from scipy import ndimage
    lab, n = ndimage.label(m); m = lab == (np.argmax(ndimage.sum(m, lab, range(1, n + 1))) + 1)
    cols = np.where(m.sum(0) > 1)[0]
    return np.array([P[np.argmax(m[:, j]), j] for j in cols]), np.array([P[len(m) - 1 - np.argmax(m[::-1, j]), j] for j in cols])


def _seam(V, lp):
    x = V[lp, 0]; i0, i1 = int(np.argmin(x)), int(np.argmax(x)); lp = np.roll(lp, -i0); k = (i1 - i0) % len(lp)
    a, b = lp[:k + 1], np.r_[lp[k:], lp[0]][::-1]
    return (V[a], V[b]) if V[a, 1].mean() > V[b, 1].mean() else (V[b], V[a])


def _anchors():
    from . import texfields as tf
    H = gnm.head(); G = H.V; GT = H.T[H.faces(H.g('skin_exterior'))]
    V, T, U = head_mesh(); A, B = [], []
    for sg, e in zip((1, -1), eyes(V)):
        A.append(_arcs(*_eye_arcs(G, GT, H.J[lids.eye_of(sg)], sg, lids.EYE_R))); B.append(_arcs(*_eye_arcs(V, T, e, sg)))
    gl = next(l for l in loops(GT) if abs(G[l, 0].mean()) < 0.005 and G[l, 2].mean() > 0.1)
    vl = next(l for l in loops(T) if abs(V[l, 0].mean()) < 0.005 and V[l, 2].mean() > 0.05)
    A.append(_arcs(*_seam(G, gl), 7)); B.append(_arcs(*_seam(V, vl), 7))
    c = tex('Light_Skin_Color.1001', 1024); red = c[..., 1] / np.maximum(c[..., 0], 1e-3)
    B.append(_arcs(*_lip_arcs(V, T, V[vl].mean(0), lambda t, b: (sample(red, (U[t] * b[..., None]).sum(1)) < 0.47) * 1.0), 9))
    A.append(_arcs(*_lip_arcs(G, GT, G[gl].mean(0), lambda t, b: tf.lip_mask((G[GT[t]] * b[..., None]).sum(1), {'lips': np.zeros(len(t))})), 9))
    gi, vi = np.unique(GT), np.unique(T)
    def ext(X, ids, d, sel=None):
        P = X[ids] if sel is None else X[ids][sel(X[ids])]; return P[np.argmax(P @ np.asarray(d, float))]
    ge, ve = H.J[2], eyes(V)[0]
    for d, f in (((0, 0, 1), lambda P, e: (np.abs(P[:, 0]) < 0.01) & (P[:, 1] < e[1])), ((0, 1, 0), lambda P, e: P[:, 1] > e[1]), ((0, 0, -1), lambda P, e: P[:, 1] > e[1] - 0.03),
                 ((1, 0, 0), lambda P, e: P[:, 1] > e[1] - 0.08), ((-1, 0, 0), lambda P, e: P[:, 1] > e[1] - 0.08),
                 ((0, -1, 0.6), lambda P, e: (np.abs(P[:, 0]) < 0.006) & (P[:, 2] > e[2] - 0.03) & (P[:, 1] > e[1] - 0.14))):
        A.append(ext(G, gi, d, lambda P: f(P, ge))[None]); B.append(ext(V, vi, d, lambda P: f(P, ve))[None])
    return np.concatenate(A), np.concatenate(B)


@functools.lru_cache(None)
def registered():
    """For each GNM head vertex, the matching point on the Vitruvian head."""
    def make():
        H = gnm.head(); G = H.V; GT = H.T[H.faces(H.g('skin_exterior'))]; ext = H.g('skin_exterior')
        V, T, U = head_mesh(); a, b = _anchors()
        ca, cb = a.mean(0), b.mean(0); s = np.sqrt(((b - cb) ** 2).sum() / ((a - ca) ** 2).sum())
        X0 = (G - ca) * s + cb; a0 = (a - ca) * s + cb
        ids = np.unique(GT); Ad = adjacency(GT, len(G))[ids][:, ids]
        L = (sparse.diags(np.asarray(Ad.sum(1)).ravel()) - Ad).tocsr()
        # anchors act on the nearest vertices
        _, nn = cKDTree(X0[ids]).query(a0, k=3); nn = nn.ravel(); off = np.repeat(b - a0, 3, 0)
        S = Surface(V, T); D = np.zeros((len(ids), 3))
        ear = H.g('ears')[ids]
        for st in (400, 150, 60, 25, 12, 8):
            P = X0[ids] + D; N = vnormals(P, np.searchsorted(ids, GT))
            ti, bw, d = S.closest(P, N, 24); tgt = S.point(ti, bw) - X0[ids]
            ok = ((S.FN[ti] * N).sum(1) > 0.5) & (d < 0.03)
            w = ok * (0.0 if st == 400 else 1.0) * np.where(ear, 0.5, 1.0)
            rhs = w[:, None] * tgt
            aw = 20.0
            np.add.at(w, nn, aw); np.add.at(rhs, nn, aw * off)
            sol = factorized((sparse.diags(w + 1e-3) + st * L).tocsc())
            D = np.stack([sol(rhs[:, i]) for i in range(3)], 1)
        X = X0.copy(); X[ids] += D
        other = np.where(~ext)[0]; dd, ii = cKDTree(X0[ids]).query(X0[other], k=12); ww = 1 / (dd + 0.004) ** 2; ww /= ww.sum(1, keepdims=True)
        X[other] += (D[ii] * ww[..., None]).sum(1)
        return X
    return cached('vitreg1', make)


@functools.lru_cache(None)
def transfer(n=2048):
    """Vitruvian UV of every GNM head texel, and how far to trust it."""
    def make():
        from . import texfields as tf
        H = gnm.head(); m = tf.hmap(n); V, T, U = head_mesh(); X = registered()
        S = Surface(V, T); P = m.get(X, m.ST); N = norm(m.get(vnormals(X, m.ST), m.ST))
        ti, bw, d = S.closest(P, N, 24)
        uv = (U[ti] * bw[..., None]).sum(1)
        ext = m.get(H.g('skin_exterior').astype(float), m.ST)
        return m.img(uv).astype(np.float32), m.img(ss(0.008, 0.003, d) * ext).astype(np.float32)
    return cached(f'vitmap1_{n}', make)


def pull(img, n=2048):
    uv, _ = transfer(n); h, w = img.shape[:2]
    return cv2.remap(np.asarray(img, np.float32), (uv[..., 0] * w - 0.5).astype(np.float32), ((1 - uv[..., 1]) * h - 0.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
