# The CharMorph Vitruvian head (CC0): its shape, and its skin maps carried over into the GNM layout.
import os, functools
import numpy as np, cv2
from hk import *
import gnmh as gnm, lids, fields

D = f'{SRC}/vit/'
cv = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


@functools.lru_cache(None)
def base(): return np.load(D + 'morphs/L1/Default.npy')


@functools.lru_cache(None)
def morph(n):
    for l in ('L2', 'L3'):
        p = f'{D}morphs/{l}/{n}'
        if os.path.exists(p + '.npy'): return np.load(p + '.npy')
        if os.path.exists(p + '.npz'):
            z = np.load(p + '.npz'); d = np.zeros_like(base()); d[z['idx']] = z['delta']; return d
    raise KeyError(n)


def shape(**mix):
    V = base().copy()
    for k, w in mix.items(): V += morph(k) * w
    return cv(V)


@functools.lru_cache(None)
def mesh():
    m = np.load(D + 'mesh.npz'); T = m['T'].astype(np.int64); UV = m['UV'].astype(float)
    tile = np.floor(UV.mean(1)[:, 0]).astype(int)
    k = tile == 0
    return dict(T=T[k], UV=UV[k], allT=T, allUV=UV, tile=tile)


@functools.lru_cache(None)
def tex(n):
    a = np.load(f'{D}npy/{n}.npy').astype(np.float32)
    return a[..., 0] if a.shape[2] == 1 else a


def srgb(a): return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - 0.055)


def portrait(V, path, size=1024):
    """A frontal render of the Vitruvian head, for the landmark detector. Returns the projection."""
    M = mesh(); src, uv, TT = split_uv(M['T'], M['UV'])
    c = np.array([0, V[:, 1].max() - 0.13, 0.0]); ext = 0.30
    col = srgb(tex('Light_Skin_Color.1001')).astype(float)
    C = np.full((len(V), 3), 0.8); C[np.unique(M['allT'][M['tile'] == 6])] = [0.3, 0.25, 0.2]; C[np.unique(M['allT'][M['tile'] == 5])] = 0.02
    E = M['allT'][np.isin(M['tile'], [4, 5, 6])]
    im = render([dict(V=V[src], T=TT, uv=uv, tex=col), dict(V=V, T=E, C=C)], center=c, extent=ext, W=size, H=size, bg=0.5)
    save_img(im, path, 95)
    return c, ext


def eyes(V):
    """Centres of the left and right eyeballs, placed as GNM places its eye joints."""
    M = mesh(); i = np.unique(M['allT'][M['tile'] == 4]); P = V[i]
    mid = lambda Q: (Q.min(0) + Q.max(0)) / 2 - [0, 0, 0.002]
    return np.array([mid(P[P[:, 0] > 0]), mid(P[P[:, 0] < 0])])


# ------------------------------------------------------------------ correspondence with the GNM head
def similarity(A, B):
    ma, mb = A.mean(0), B.mean(0); a, b = A - ma, B - mb
    U, s, Vt = np.linalg.svd(b.T @ a); R = U @ Vt
    if np.linalg.det(R) < 0: U[:, 2] *= -1; R = U @ Vt; s[2] *= -1
    k = s.sum() / (a ** 2).sum(); return k, R, mb - k * R @ ma


def pairs():
    """Landmarks of the detector on the default Vitruvian head: (GNM vertex, Vitruvian triangle, weights)."""
    import solve
    H = gnm.head(); V = shape(); M = mesh(); d = solve.load('vit0'); idx = d['idx'][:663]
    c = np.array([0, V[:, 1].max() - 0.13, 0.0]); ext = 0.30; S = 1024
    P = np.stack([(V[:, 0] - c[0]) / ext * S + S / 2, -(V[:, 1] - c[1]) / ext * S + S / 2, -V[:, 2]], 1)
    tid, b, _ = raster(P, M['T'], S, S)
    q = d['pts'][:663].astype(int).clip(0, S - 1); t = tid[q[:, 1], q[:, 0]]
    ok = (t >= 0) & (H.V[idx][:, 2] > 0.07) & (np.abs(H.V[idx][:, 0]) < 0.062) & (H.V[idx][:, 1] > 0.2) & (H.V[idx][:, 1] < 0.36)
    return idx[ok], t[ok], b[q[ok, 1], q[ok, 0]]


def wrap(W, G, idx, X, rounds=((0.02, 30), (0.012, 10), (0.008, 4), (0.006, 2)), stiff=4.0, keep=None):
    """Pull the GNM surface G onto the surface W, guided by landmarks. Returns the wrapped vertices."""
    H = gnm.head(); A = lids.adj(); ext = H.g('skin_exterior'); T = lids.skin_tris()
    S = Surface(W, mesh()['T'])
    skin = H.g('skin')
    free = ext.astype(float) if keep is None else ext * (1 - keep)
    cur = G.copy()
    for reach, it in rounds:
        N = vnormals(cur, T)
        ti, bw, dist = S.closest(cur, N, 24)
        Q = S.point(ti, bw); agree = (S.FN[ti] * N).sum(1)
        w = free * ss(reach, reach * 0.5, dist) * ss(0.5, 0.8, agree)
        tgt = Q - G
        tgt[idx] = X - G[idx]; w[idx] = 6
        D = lids.diffuse(tgt, w, np.where(skin, 0.002, 1.0), k=stiff * (1 + it / 4))
        cur = G + D * skin[:, None]
    return cur


@functools.lru_cache(None)
def frame0():
    """Transform from the default Vitruvian head into GNM space."""
    H = gnm.head(); V = shape(); M = mesh(); idx, t, b = pairs()
    X = (V[M['T'][t]] * b[..., None]).sum(1)
    E = eyes(V)
    return similarity(np.r_[X, np.repeat(E, 30, 0)], np.r_[H.V[idx], np.repeat(H.J[2:4], 30, 0)])


def into(V, fr=None):
    k, R, t = fr or frame0(); return (V * k) @ R.T + t


@functools.lru_cache(None)
def corr():
    """For every GNM vertex, the matching place on the Vitruvian mesh."""
    def make():
        H = gnm.head(); M = mesh(); idx, t, b = pairs()
        W = into(shape()); X = (W[M['T'][t]] * b[..., None]).sum(1)
        # drop landmarks that disagree with their neighbours
        D = X - H.V[idx]; _, nb = cKDTree(H.V[idx]).query(H.V[idx], 12)
        good = np.linalg.norm(D - np.median(D[nb], 1), axis=1) < 0.004
        G = wrap(W, H.V, idx[good], X[good])
        N = vnormals(G, lids.skin_tris())
        S = Surface(W, M['T']); ti, bw, dist = S.closest(G, N, 24)
        return dict(G=G, ti=ti, bw=bw, dist=dist, good=good)
    return cached('vitcorr2', make)


def on_gnm(V):
    """The Vitruvian shape V expressed on GNM vertices (in the default frame)."""
    C = corr(); T = mesh()['T']; W = into(V)
    return (W[T[C['ti']]] * C['bw'][..., None]).sum(1)


@functools.lru_cache(None)
def uvmap(n=2048):
    """Vitruvian UV for every texel of the GNM layout."""
    def make():
        C = corr(); M = mesh(); m = fields.hmap(n)
        W = into(shape()); S = Surface(W, M['T'])
        P = m.get(C['G'], m.ST); N = norm(m.get(vnormals(C['G'], m.ST), m.ST))
        uv = np.zeros((len(P), 2))
        for i in range(0, len(P), 200000):
            s = slice(i, i + 200000); ti, bw, _ = S.closest(P[s], N[s], 12)
            uv[s] = (M['UV'][ti] * bw[..., None]).sum(1)
        return m.img(uv).astype(np.float32)
    return cached(f'vituv2_{n}', make)


@functools.lru_cache(None)
def maps(n=2048):
    """Vitruvian skin maps in the GNM layout: linear colour, height, aged height, roughness."""
    uv = uvmap(n)
    def take(name):
        a = tex(name); h, w = a.shape[:2]
        return cv2.remap(a, (uv[..., 0] * w - 0.5).astype(np.float32), ((1 - uv[..., 1]) * h - 0.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(float)
    return dict(col=take('Light_Skin_Color.1001'), dark=take('Dark_Skin_Color.1001'), h=take('Skin_Height.1001'), age=take('Skin_Age_Height.1001'), rough=take('Skin_Roughness.1001'))


def fit(V, reg=3e-5, detail=1.0, male=None):
    """A Vitruvian shape as a GNM face: identity for the broad form, plus the finer difference laid over it.
    Returns (V, J, ident)."""
    H = gnm.head(); C = corr(); A = lids.adj()
    M = mesh(); idx, t, b = pairs()
    # bring this shape into GNM space on its own, so that stature does not count
    X = (V[M['T'][t]] * b[..., None]).sum(1); E = eyes(V)
    fr = similarity(np.r_[X, np.repeat(E, 30, 0)], np.r_[H.V[idx], np.repeat(H.J[2:4], 30, 0)])
    W = into(V, fr); Q = (W[M['T'][C['ti']]] * C['bw'][..., None]).sum(1); E = into(E, fr)
    ext = H.g('skin_exterior')
    trust = ext * ss(0.006, 0.002, C['dist']) * ss(0.17, 0.2, H.V[:, 1])
    ear = smooth(H.g('ears').astype(float), A, 6)
    use = np.where(trust * (1 - ear) > 0.5)[0][::4]
    NI = 170
    B = H.IB[:NI][:, use].reshape(NI, -1).astype(float); y = (Q[use] - H.V[use]).ravel()
    JB = H.JB[:NI][:, 2:4].reshape(NI, -1).astype(float) * 8; yj = (E - H.J[2:4]).ravel() * 8
    B = np.c_[B, JB]; y = np.r_[y, yj]
    p0 = np.zeros(NI) if male is None else gnm.mean_identity(male)[:NI]
    r = reg * len(use) / 1000
    ident = np.zeros(len(H.IB)); ident[:NI] = np.linalg.solve(B @ B.T + np.eye(NI) * r, B @ y + r * p0)
    G = H.shape(ident); J = H.joints(ident)
    # finer form, kept off lids, lips, ears and the inside of the nose
    lid = np.minimum(lids.edge_dist(1), lids.edge_dist(-1))
    lipd = cKDTree(H.V[H.g('upper_lip', 'lower_lip')]).query(H.V)[0]
    nose = smooth(H.g('nose_region').astype(float), A, 4)
    w = trust * (1 - np.clip(ear * 2, 0, 1)) * ss(0.006, 0.016, lid) * ss(0.002, 0.010, lipd) * (1 - 0.5 * nose)
    D = Q - G
    D = lids.diffuse(D, w * 2, np.where(H.g('skin'), 0.01, 1.0) + (1 - ss(0.15, 0.19, H.V[:, 1])), k=20)
    D = smooth(D, A, 10) * H.g('skin')[:, None]
    return G + D * detail, J, ident
