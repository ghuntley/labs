"""CharMorph Vitruvian (CC0) as a donor of skin relief, roughness and body, eye and hand detail.
Its mesh is registered onto the GNM template so that its maps can be read in GNM UVs.
Adapted from tests/the-matrix/cast/build/vit.py."""
import functools, os, subprocess
import numpy as np, cv2
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from geo import *
import model as gnm

D = f'{SRC}/vit'
TILES = {'head': 0, 'torso': 1, 'arms': 2, 'legs': 3, 'sclera': 4, 'pupil': 5, 'iris': 6, 'mouth': 7, 'tear': 8}


def yup(V): return np.asarray(V, float)[:, [0, 2, 1]] * [1, 1, -1]


@functools.lru_cache(None)
def mesh():
    p = f'{D}/mesh.npz'
    if not os.path.exists(p):
        subprocess.run(['blender', '-b', f'{D}/char.blend', '--python', os.path.join(HERE, 'vit_export.py'), '--', p], check=True, capture_output=True)
    d = np.load(p); Q = d['L'].astype(np.int64); UV = d['UV'].astype(float)
    tile = np.floor(UV.mean(1)[:, 0]).astype(int); UV = UV - np.stack([tile, 0 * tile], 1)[:, None]
    T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); U = np.concatenate([UV[:, [0, 1, 2]], UV[:, [0, 2, 3]]])
    return dict(V=yup(d['V']), T=T, UV=U, tile=np.concatenate([tile, tile]))


@functools.lru_cache(None)
def tex(name, tile=1001):
    """A Vitruvian map in linear units, rows going down."""
    n = f'{name}.{tile}'; p = f'{D}/npy/{n}.npy'
    if not os.path.exists(p):
        import OpenEXR
        with OpenEXR.File(f'{D}/textures/4K/{n}.exr') as x:
            ch = x.channels(); a = ch[list(ch)[0]].pixels.astype(np.float32)
        if a.ndim == 3: a = a[..., :3]
        s = 1024 if 'Roughness' in n else 2048
        os.makedirs(f'{D}/npy', exist_ok=True)
        np.save(p, cv2.resize(a, (s, s), interpolation=cv2.INTER_AREA).astype(np.float16))
    a = np.load(p).astype(np.float32)
    return a[..., 0] if 'Age' in name and a.ndim == 3 else a


def part(*names):
    m = mesh(); s = np.isin(m['tile'], [TILES[n] for n in names])
    return m['T'][s], m['UV'][s], m['tile'][s]


def solve(A, target, w, k):
    """Smooth field over a mesh that meets `target` with weight `w`."""
    L = (sparse.diags(np.asarray(A.sum(1)).ravel()) - A).tocsr()
    M = (sparse.diags(w + 1e-5) + k * L).tocsc()
    return spsolve(M, w[:, None] * target)


def register(V, T, S, anchors=None, steps=((60, 0.05), (25, 0.03), (10, 0.02), (4, 0.012), (2, 0.008)), free=None, both=True):
    """Non-rigid ICP of mesh (V, T) onto surface S. anchors: (vertex ids, targets, weight)."""
    used = np.unique(T); loc = np.full(len(V), -1); loc[used] = np.arange(len(used))
    L = loc[T]; A = adjacency(L, len(used)); X0 = V[used]; X = X0.copy()
    fr = np.ones(len(used)) if free is None else free[used]
    sid = np.unique(S.T)[::2]; SP, SN = S.V[sid], S.N[sid]
    for k, reach in steps:
        for _ in range(3):
            N = vnormals(X, L)
            ti, bw, d = S.closest(X, N, 16)
            P = S.point(ti, bw); agree = (norm(S.interp(S.N, ti, bw)) * N).sum(1)
            w = ((d < reach) & (agree > 0.5)) * fr; tgt = P - X0
            if both:  # pull toward target points as well, so that extremities are reached
                d2, j = cKDTree(X).query(SP); ok = (d2 < reach) & ((SN * N[j]).sum(1) > 0.5)
                acc = np.zeros_like(X); cnt = np.zeros(len(X))
                np.add.at(acc, j[ok], (SP - X0[j])[ok]); np.add.at(cnt, j[ok], 1)
                h = cnt > 0; tgt[h] = (tgt[h] * w[h, None] + acc[h] / cnt[h, None] * fr[h, None]) / np.maximum(w[h] + fr[h], 1e-6)[:, None]
                w = w + h * fr
            if anchors is not None:
                ai, at, aw = anchors; ai = loc[ai]; tgt[ai] = at - X0[ai]; w[ai] = aw
            X = X0 + solve(A, tgt, w, k)
    out = V.copy(); out[used] = X
    return out


def similarity(A, B):
    ca, cb = A.mean(0), B.mean(0)
    U, s, Wt = np.linalg.svd((B - cb).T @ (A - ca)); R = U @ Wt; sc = s.sum() / ((A - ca) ** 2).sum()
    return lambda X: (X - ca) @ R.T * sc + cb, sc


def features(V, T, eye):
    """A few points found the same way on any head: nose tip, crown, back, ear tips."""
    u = np.unique(T); P = V[u]
    mid = np.abs(P[:, 0]) < 0.006
    nose = u[mid][P[mid, 2].argmax()]
    top = u[P[:, 1].argmax()]
    hi = P[:, 1] > eye[1] - 0.03
    back = u[hi & mid][P[hi & mid, 2].argmin()]
    band = (P[:, 1] > eye[1] - 0.07) & (P[:, 1] < eye[1] + 0.02)
    return [nose, top, back, u[band][P[band, 0].argmax()], u[band][P[band, 0].argmin()]]


@functools.lru_cache(None)
def head_fit():
    """Vitruvian vertices moved onto the GNM template head."""
    def make():
        H = gnm.head(); m = mesh(); V = m['V']
        T, U, tile = part('head', 'torso')
        T = T[(V[T][:, :, 1] > 1.38).all(1)]
        HT, _, _ = part('head')
        E, _, _ = part('sclera'); ev = V[np.unique(E)]
        eye = lambda s: (ev[ev[:, 0] * s > 0].min(0) + ev[ev[:, 0] * s > 0].max(0)) / 2
        GT = H.T[H.faces(H.g('skin_exterior'))]
        fa, fb = features(V, HT, eye(1)), features(H.V, GT, H.J[2])
        # mouth corners
        ml = loops(HT)[1]; ml = ml if np.ptp(V[ml, 0]) < 0.08 else loops(HT)[0]
        gl = [l for l in loops(GT) if abs(H.V[l, 0].mean()) < 0.005 and H.V[l, 1].mean() > 0.2][0]
        fa += [ml[V[ml, 0].argmax()], ml[V[ml, 0].argmin()]]; fb += [gl[H.V[gl, 0].argmax()], gl[H.V[gl, 0].argmin()]]
        A = np.concatenate([V[fa], [eye(1), eye(-1)]]); B = np.concatenate([H.V[fb], H.J[2:4]])
        f, _ = similarity(A, B); X = f(V)
        # the donor's eye sockets are closed behind the eyeball: leave them out of the fit
        free = np.ones(len(V))
        for s, j in ((1, 2), (-1, 3)):
            c = f(eye(s)[None])[0]; r = np.linalg.norm(X - c, axis=1)
            free[r < 0.0145] = 0
        anc_i = list(fa); anc_t = list(H.V[fb])
        # hold the rim of each eye opening over the GNM lids
        import lids
        for s, j in ((1, 2), (-1, 3)):
            c = f(eye(s)[None])[0]; u, l = lids.margins(s)
            ring = H.V[np.r_[u, l[::-1]]] - H.J[j]
            cand = np.unique(HT); rel = X[cand] - c
            near = cand[(np.linalg.norm(rel, axis=1) < 0.02) & (rel[:, 2] > 0.0)]
            rel = X[near] - c
            # rim: the donor vertices nearest the eyeball in front of it
            rr = np.linalg.norm(rel, axis=1); ang = np.arctan2(rel[:, 1], rel[:, 0])
            gang = np.arctan2(ring[:, 1], ring[:, 0])
            for a in np.linspace(-np.pi, np.pi, 24, endpoint=False):
                sel = np.where((np.abs(np.angle(np.exp(1j * (ang - a)))) < 0.14) & (rr > 0.0128))[0]
                if not len(sel): continue
                i = sel[np.argmin(np.hypot(rel[sel, 0], rel[sel, 1]))]
                g = ring[np.argmin(np.abs(np.angle(np.exp(1j * (gang - a)))))]
                anc_i.append(near[i]); anc_t.append(H.J[j] + g)
        anc = (np.array(anc_i), np.array(anc_t), 6.0)
        return register(X, T, Surface(H.V, GT), anc, free=free)
    return cached('vithead1', make)


def lookup(R, T, U, tile, P, N=None):
    """(uv, tile, distance) on the registered donor for points P."""
    S = Surface(R, T); ti, bw, d = S.closest(P, N, 16)
    return (U[ti] * bw[..., None]).sum(1), tile[ti], d


def fetch(name, uv, tile):
    """Read one kind of map across tiles."""
    out = None
    for t in np.unique(tile):
        img = tex(name, 1001 + int(t)); s = tile == t
        v = sample(img, uv[s])
        if out is None: out = np.zeros((len(uv),) + v.shape[1:], np.float32)
        out[s] = v
    return out


@functools.lru_cache(None)
def head_maps(n=2048):
    """Donor maps in GNM head UVs."""
    def make():
        import skin
        H = gnm.head(); m = skin.hmap(n); R = head_fit(); V = mesh()['V']
        T, U, tile = part('head', 'torso'); k = (V[T][:, :, 1] > 1.38).all(1); T, U, tile = T[k], U[k], tile[k]
        P = m.get(H.V, m.ST); N = norm(m.get(vnormals(H.V, m.ST), m.ST))
        uv, t, d = lookup(R, T, U, tile, P, N)
        out = {}
        for key, nm in (('light', 'Light_Skin_Color'), ('dark', 'Dark_Skin_Color'), ('h', 'Skin_Height'), ('age', 'Skin_Age_Height'), ('rough', 'Skin_Roughness')):
            out[key] = m.img(fetch(nm, uv, t)).astype(np.float32)
        out['d'] = m.img(d).astype(np.float32)
        return out
    return cached(f'vitmaps1_{n}', make)
