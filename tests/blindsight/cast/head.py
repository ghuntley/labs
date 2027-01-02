"""One person's head: geometry fitted to a portrait (or modelled), and its skin maps."""
import functools, os, types
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from common import FACES
import gnmh as gnm, lids, faces, shape, teeth, lashes
from shape import gauss
import skinlib as S
from skinlib import blur, mblur, blob, lum, grain


def spread(D):
    """Carry a skin displacement field to the teeth, tongue, inner mouth and eyes."""
    from scipy.spatial import cKDTree
    H = gnm.head(); ext = np.where(H.g('skin_exterior'))[0]
    tree = cKDTree(H.V[ext]); out = D.copy()
    other = np.where(~H.g('skin_exterior'))[0]
    d, i = tree.query(H.V[other], k=24); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    out[other] = (D[ext[i]] * w[..., None]).sum(1)
    return out


def warp(D, V, J):
    """Apply a displacement field defined on the template skin."""
    from scipy.spatial import cKDTree
    H = gnm.head(); D = spread(D); ext = np.where(H.g('skin_exterior'))[0]; tree = cKDTree(H.V[ext])
    J = J.copy()
    for j, side_ in ((2, 'left_eye'), (3, 'right_eye')):
        d, i = tree.query(H.J[j], k=60); m = D[ext[i]].mean(0)
        D[H.g(side_)] = m; J[j] += m
    return V + D, J


def sculpt(*bumps):
    """Direct soft edits: (centre on the left side, radius, displacement), mirrored."""
    def f(V, J):
        T = gnm.head().V; D = np.zeros_like(T)
        for c, r, d in bumps:
            for sg in ((1, -1) if c[0] else (1,)):
                m = np.array([sg, 1, 1.0]); D += shape.gauss(T, np.array(c) * m, r)[:, None] * np.array(d) * m
        return warp(D, V, J)
    return f


def uneven(seed, k=1.0):
    """The small differences between the two sides of a real face."""
    def f(V, J):
        rng = np.random.default_rng(seed); T = gnm.head().V; D = np.zeros_like(T)
        spots = [((0.026, 0.232, 0.12), (0.012, 0.01, 0.02), (0, 0.0008, 0)), ((0.033, 0.322, 0.11), (0.02, 0.01, 0.03), (0, 0.0012, 0)),
                 ((0.045, 0.27, 0.10), (0.02, 0.02, 0.03), (0.0008, 0, 0.001)), ((0.055, 0.225, 0.06), (0.02, 0.02, 0.03), (0.0012, 0, 0))]
        for c, r, d in spots:
            a = rng.uniform(-1, 1) * k
            for sg in (1, -1): D += shape.gauss(T, np.array(c) * [sg, 1, 1], r)[:, None] * np.array(d) * [1, sg, sg] * a
        D += shape.gauss(T, [0, 0.265, 0.14], [0.015, 0.02, 0.02])[:, None] * [rng.uniform(-1, 1) * 0.0012 * k, 0, 0]
        D += shape.gauss(T, [0, 0.20, 0.12], [0.025, 0.02, 0.03])[:, None] * [rng.uniform(-1, 1) * 0.0012 * k, 0, 0]
        return warp(D, V, J)
    return f


def chainf(*fs):
    def f(V, J):
        for g in fs: V, J = g(V, J)
        return V, J
    return f


def open_eyes(V, J, k=1.0):
    """The statistical mean has narrow eyes; widen the opening a little."""
    H = gnm.head(); T = H.V; D = np.zeros_like(T)
    for sg, j in ((1, 2), (-1, 3)):
        c = H.J[j] + [0.001 * sg, -0.001, 0.012]; r = T - c
        w = np.exp(-((r / [0.02, 0.014, 0.03]) ** 2).sum(1)) * (sg * T[:, 0] > 0) * H.g('skin')
        d = r * [0.16 * k, 0.04 * k, 0] * w[:, None]
        # keep the lids on the eyeball
        P = V + d - J[j]; r0 = np.linalg.norm(V - J[j], axis=1); r1 = np.linalg.norm(P, axis=1)
        near = ss(0.022, 0.016, r0)
        d -= norm(P) * ((r1 - r0) * near)[:, None]
        D += d
    return V + D


@functools.lru_cache(None)
def calm_mask():
    """Under the eyes and down the sides of the nose, clear of the lids and the nostrils."""
    H = gnm.head(); T = H.V.copy(); T[:, 0] = np.abs(T[:, 0])
    m = np.maximum(shape.gauss(T, [0.032, 0.286, 0.112], [0.018, 0.010, 0.03]), shape.gauss(T, [0.016, 0.284, 0.12], [0.009, 0.018, 0.03]))
    m = m * ss(0.004, 0.010, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.262, 0.272, T[:, 1]) * H.g('skin_exterior')
    return np.clip(smooth(m, faces.head_adj(), 3) * 1.3, 0, 1)


def calm(V, k):
    """Ease the bags and creases some statistical faces carry around the eyes."""
    A = faces.head_adj(); m = calm_mask()
    S = smooth(V, A, 30, 0.6, mask=m)
    return V + (S - V) * k


def tuck(V, k):
    """Lay the ears a little closer to the head."""
    H = gnm.head(); A = faces.head_adj(); D = np.zeros_like(V)
    for sg in (1, -1):
        e = H.g('ears') & (H.V[:, 0] * sg > 0)
        root = np.array([sg * 0.070, 0.272, 0.030])
        w = smooth(e.astype(float), A, 4)
        r = V - root; out = np.maximum(r[:, 0] * sg, 0)
        D[:, 0] -= sg * out * 0.6 * k * w
        D[:, 1:] -= r[:, 1:] * (0.12 * k * w)[:, None]
    return V + D


@functools.lru_cache(None)
def even_mask():
    """Broad skin of forehead, cheeks and skull, clear of lids, lips, nostrils and ears."""
    from scipy.spatial import cKDTree
    H = gnm.head(); V = H.V; A = lids.adj(); ext = H.g('skin_exterior')
    far = lambda g: cKDTree(V[H.g(*g)]).query(V)[0]
    T = V.copy(); T[:, 0] = np.abs(T[:, 0])
    nose = np.clip(1.6 * shape.gauss(T, [0.0, 0.262, 0.135], [0.024, 0.014, 0.03]), 0, 1)
    m = ss(0.006, 0.016, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.002, 0.012, far(('upper_lip', 'lower_lip'))) * ss(0.0, 0.01, far(('ears',)))
    m = m * (1 - nose) * (1 - 0.5 * smooth(H.g('nose_region').astype(float), A, 6)) * ext
    return smooth(m, A, 4) * ext


def shading_normals(V, k=0.6):
    """Normals of the full head with the small lumps of the statistical shape evened out, which would break up highlights."""
    N = vnormals(V, lids.skin_tris())
    return norm(lerp(N, norm(smooth(N, lids.adj(), 16, 0.5, mask=even_mask())), k))


def seal_lips(V, gap=0.0008):
    """Bring parted lips together at rest."""
    X = gnm.xr(); L = gnm.landmarks(V); g = L[62, 1] - L[66, 1]
    D = X.xr({'lips_toward': 1.0}); L2 = gnm.landmarks(V + D); per = g - (L2[62, 1] - L2[66, 1])
    return V + D * np.clip((g - gap) / per, -0.1, 0.25)


def fangs(V, k=1.0):
    D = np.zeros_like(V)
    for i, o, out, tan, up in teeth.each_tooth():
        if up and 0.013 < abs(o[0]) < 0.0195 and o[2] > 0.105:
            P = gnm.head().V[i]; t = (P[:, 1].max() - P[:, 1]) / np.ptp(P[:, 1])
            c = V[i].mean(0); r = V[i] - c
            D[i] = -r * [0.5, 0, 0.5] * (t ** 2)[:, None] * k + np.outer(t ** 1.5, [0, -0.004 * k, 0.0006 * k])
    return V + D


def seat_teeth(V, show):
    """Set the upper teeth a little below the line of the lips, so that they show in speech."""
    H = gnm.head(); L = gnm.landmarks(V); mid = (L[62, 1] + L[66, 1]) / 2
    front = np.concatenate([i for i, o, _, _, up in teeth.each_tooth() if up and abs(o[0]) < 0.008])
    dy = np.clip(mid - show - V[front, 1].min(), -0.006, 0.004)
    k = H.g('upper_teeth_and_gums', 'lower_teeth_and_gums', 'tongue')
    V = V.copy(); V[k] += [0, dy, 0.0015]
    return V


def refit(fit, r, nc=120):
    """The fitter strays far from ordinary faces, most of all in depth, which one photograph cannot show.
    Solve again near the mean of the class, trusting the frontal layout more than the depth."""
    H = gnm.head(); mean = shape._mean(1.0 if r['sex'] == 'm' else 0.0, tuple(sorted(r.get('eth', {'wh': 1}).items())))
    tgt = H.shape(fit['ident'].astype(float))
    idx = np.where(H.g('hockey_mask') & H.g('skin_exterior'))[0][::2]
    base = H.shape(mean)
    # overall size is ambiguous in one photograph: take half of it out
    ct, cb = tgt[idx].mean(0), base[idx].mean(0)
    sc = np.sqrt(((tgt[idx] - ct)[:, :2] ** 2).sum() / ((base[idx] - cb)[:, :2] ** 2).sum())
    tgt = (tgt - ct) / sc ** 0.5 + cb
    w = np.array([1.0, 1.0, r.get('depth', 0.4)])
    A = (H.IB[:nc][:, idx] * w).reshape(nc, -1).T.astype(float); y = ((tgt[idx] - base[idx]) * w).ravel()
    lam = r.get('reg', 0.0025) * len(idx) / 1000
    c = mean.copy(); c[:nc] += np.linalg.solve(A.T @ A + lam * np.eye(nc), A.T @ y) * r.get('likeness', 1.0)
    return c


def geometry(r):
    """r: recipe. Returns namespace(V, J, fit)."""
    H = gnm.head(); fit = None
    if r.get('photo'):
        assert r['age'] >= 18 and not r.get('minor'), 'no portraits for minors'
        fit = dict(np.load(f"{WORK}/fit/{r['photo']}.npz"))
        c = refit(fit, r)
        if r.get('adj'):
            names, Jm, sd = shape.face_jac(); rows = [names.index(k) for k in r['adj']]
            A = Jm[rows] / sd[rows, None]; c[:shape.NF] += np.linalg.solve(A.T @ A + 0.15 * np.eye(shape.NF), A.T @ (np.array(list(r['adj'].values())) * shape.ADJ))
        V = H.shape(c, fit['expr'] * r.get('expr', 0.0))
    else:
        c = shape.face_coef(**r['face']); V = H.shape(c)
    J = H.joints(c)
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0; V = V + sh; J = J + sh
    for f in r.get('post', []): V, J = f(V, J)
    V, J = uneven(sum(map(ord, r.get('photo', 'x'))), r.get('uneven', 1.0))(V, J)
    if r.get('calm', 0.3): V = calm(V, r.get('calm', 0.3))
    V = tuck(V, r.get('tuck', 0.3))
    V = open_eyes(V, J, r.get('eyew', 0.4))
    V = lids.socket(V, J, r.get('socket', 0.25))
    if 'rest' in r: V = V + gnm.xr().xr(r['rest'])
    V = seal_lips(V, r.get('gap', 0.0012))
    top, bot = r.get('eyes', (0.27, -0.35) if r['sex'] == 'f' else (0.25, -0.34))
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    t2, b2 = lerp(own[2:], np.array([top, bot]), r.get('eyefit', 0.7))
    V = lids.fit_opening(V, J, t2, b2)
    V = V + teeth.tidy(0.4)
    V = seat_teeth(V, r.get('show', 0.0022))
    if r.get('fangs'): V = fangs(V, r['fangs'])
    return types.SimpleNamespace(V=V, J=J, fit=fit, r=r)


# ------------------------------------------------------------------ projection
def project(fit, img, n):
    """Portrait colour and confidence per head texel."""
    H = gnm.head(); m = S.hmap(n); h, w = img.shape[:2]
    px = fit['px'].astype(float).copy(); W3 = fit['V'].astype(float)
    # take up what the fit left between landmarks and mesh
    L, Lf = fit['L'][:663].astype(float), fit['Lf'][:663].astype(float)
    res = L - Lf; res *= np.minimum(1, 8 / (np.linalg.norm(res, axis=1) + 1e-6))[:, None]
    d, i = cKDTree(Lf).query(px, k=12); wt = 1 / (d + 6) ** 2
    corr = (res[i] * wt[..., None]).sum(1) / wt.sum(1)[:, None]
    px += corr * ss(120, 30, d[:, 0])[:, None]
    depth = np.linalg.norm(W3 - fit['cam'], axis=1)
    occ = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
    _, _, zb = raster(np.c_[px, depth], occ, w, h)
    N = vnormals(W3, m.ST); face = (N * norm(fit['cam'] - W3)).sum(1)
    q = m.get(px, m.ST); z = m.get(depth, m.ST); f = m.get(face, m.ST)
    xi = np.clip(q[:, 0].astype(int), 0, w - 1); yi = np.clip(q[:, 1].astype(int), 0, h - 1)
    zmax = ndimage.maximum_filter(np.where(np.isfinite(zb), zb, 9), 5)
    vis = ss(0.012, 0.004, z - zmax[yi, xi])
    # stay inside the silhouette of the mesh
    sil = ndimage.distance_transform_edt(np.isfinite(zb))
    edge = ss(3, 20, sil[yi, xi])
    col = sample(img, np.c_[q[:, 0] / w, 1 - q[:, 1] / h])
    return m.img(col), m.img(vis * edge * ss(0.12, 0.45, f)), m.img(vis * ss(0.05, 0.3, f))


@functools.lru_cache(None)
def zones(n):
    F = S.fields(n); P = F['P'].astype(float); m = S.hmap(n); pts = m.get(gnm.head().V, m.ST)
    ext = 1 - F['inside'].astype(float); front = ss(0.03, 0.09, P[..., 2]) * ext
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    C = dict(P=P, ext=ext, front=front, lips=S.lip_mask(P, F) * (1 - F['sock']))
    C['dedge'] = np.minimum(F['dup'], F['dlo']).astype(float)
    C['cheek'] = blob(P, [0.040, 0.270, 0.11], [0.026, 0.022, 0.05]) * front
    C['nose'] = np.clip(blob(P, [0, 0.266, 0.14], [0.016, 0.014, 0.03]) + 0.6 * blob(P, [0.014, 0.260, 0.128], [0.008, 0.008, 0.02]), 0, 1) * front
    C['chin'] = blob(P, [0, 0.200, 0.125], [0.02, 0.014, 0.03]) * front
    C['fore'] = blob(P, [0, 0.345, 0.11], [0.05, 0.022, 0.06]) * front
    C['brow'] = np.clip(1.6 * blob(P, [0.034, 0.320, 0.11], [0.030, 0.010, 0.06]), 0, 1) * front
    C['socket'] = blob(P, [0.031, 0.302, 0.11], [0.022, 0.015, 0.04]) * front
    C['ear'] = np.clip(blur(F['ears'], 6), 0, 1)
    C['nostril'] = np.clip((1 - F['ao']) * 2.2 - 0.5, 0, 1) * ss(0.016, 0.010, x) * ss(0.25, 0.256, y) * ss(0.272, 0.264, y) * ss(0.11, 0.12, z)
    C['th'] = np.arctan2(x, z - 0.02)
    C['jaw'] = blur(S.beard_fields(P, F, C['lips'])[0], 10)
    C['sn'] = [m.img(S.snoise(pts, f, 20 + i)).astype(np.float32) for i, f in enumerate((35, 90, 220))]
    C['grain'] = 0.5 * grain(n, 11, 1.0) + 0.35 * grain(n, 12, 2.5) + 0.3 * grain(n, 13, 6)
    C['lipz'] = np.clip(blur(np.maximum(C['lips'], F['lips']), 8) * 3, 0, 1)
    C['freck'] = ss(1.7, 2.6, m.img(S.snoise(pts, 600, 41, 1)))
    return C


def base_skin(tone, fem, n, src):
    """Plain skin for what no portrait covers."""
    C = zones(n); F = S.fields(n); deep = float(ss(0.62, 0.38, tone.mean())); k = 1 - 0.55 * deep
    col = np.ones((n, n, 3)) * tone
    def tint(mask, rgb, s=1.0):
        nonlocal col; col = col * (1 + (mask * s)[..., None] * np.array(rgb))
    RED = [0.04, -0.08, -0.08]
    tint(C['cheek'], RED, k * 0.7); tint(C['nose'], RED, k * 0.7); tint(C['chin'], RED, k * 0.4); tint(C['ear'], RED, k * 1.1)
    tint(C['sn'][1], RED, k * 0.08); tint(C['sn'][0], [1, 1, 1], 0.012); tint(C['sn'][2], [1, 1, 1], 0.01)
    tint(C['grain'], [1, 1, 1], 0.012); tint(C['socket'], [-0.04, -0.06, -0.05])
    if not fem: tint(C['jaw'] * (1 - C['lips']), [-0.05, -0.035, -0.02], 0.7)
    if src:
        pic = S.pull(load_img(S.mh_skin(src)), n).astype(float); conf = S.transfer(n)[1].astype(float)
        w = np.clip(conf * 1.5, 0, 1) * C['ext'] * ss(0.004, 0.018, -S.hairline(C['P'])) * (1 - C['brow']) * (1 - C['lipz']) * ss(0.006, 0.016, C['dedge']) * (1 - C['ear'])
        l = np.log(lum(pic) + 0.03); det = S.soft_clip(l - mblur(l, np.maximum(w, 0.02), 12), 0.1) * w
        col = col * np.exp(det * 0.6)[..., None]
    return col


def iris_colour(fit, img):
    H = gnm.head(); out = []
    for e in ('left_eye', 'right_eye'):
        px = fit['px'][H.g(e) & H.g('irises')]; c = px.mean(0); r = np.ptp(px[:, 0]) / 2
        yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]]; d = np.hypot(xx - c[0], yy - c[1]) / r
        k = (d > 0.45) & (d < 0.85) & (yy > c[1] - r * 0.2)
        out.append(np.median(img[k], 0))
    return np.mean(out, 0)


def cheek_detail(rel, conf, C, n, T=96):
    """A tileable field of the portrait's own fine skin detail, taken from the best-seen patch of cheek."""
    hi = rel - blur(rel, 4)
    score = blur((C['cheek'] > 0.3) * (conf > 0.9) * 1.0, T / 3)
    cy, cx = np.unravel_index(np.argmax(score), score.shape)
    cy, cx = np.clip(cy, T, n - T), np.clip(cx, T, n - T)
    p = np.clip(hi[cy - T // 2:cy + T // 2, cx - T // 2:cx + T // 2], -0.08, 0.08)
    rng = np.random.default_rng(3); acc = np.zeros((n + T, n + T, 3)); wsum_ = np.zeros((n + T, n + T))
    win = np.outer(np.hanning(T), np.hanning(T)) + 1e-3
    for y in range(0, n + 1, T // 2):
        for x in range(0, n + 1, T // 2):
            q = np.rot90(p, rng.integers(4)); q = q[::-1] if rng.random() < 0.5 else q
            acc[y:y + T, x:x + T] += q * win[..., None]; wsum_[y:y + T, x:x + T] += win ** 2
    return (acc / np.sqrt(wsum_ + 1e-6)[..., None])[T // 2:T // 2 + n, T // 2:T // 2 + n]


def skin(hd, n=1024):
    """-> albedo, (nx, ny, roughness), info."""
    r = hd.r; fem = r['sex'] == 'f'; F = S.fields(n); C = zones(n); P = C['P']; ext = C['ext']
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    recede, low = r.get('recede', 0.0), r.get('low', 0.0)
    hl = S.hairline(P, recede, low)
    info = {}; conf = np.zeros((n, n))
    if hd.fit is not None:
        img = load_img(f"{FACES}/{r['photo']}.jpg").astype(float)
        pic, conf, loose = project(hd.fit, img, n)
        ref = ((C['cheek'] > 0.4) | (C['fore'] > 0.5)) & (conf > 0.8)
        tone = np.median(pic[ref], 0)
        # hair and background in the portrait
        bg = np.median(img[:40, :40].reshape(-1, 3), 0)
        notbg = ss(0.03, 0.08, np.linalg.norm(pic - bg, axis=-1))
        if r.get('bald'): keep = 1 - ss(0.45, 0.75, C['th']) * ss(0.27, 0.24, y)
        else:
            keep = ss(0.0, r.get('feather', 0.012), -hl - 0.004) * (1 - ss(0.6, 0.9, C['th']) * ss(0.29, 0.31, y))
            # stray hair over the forehead and temples
            far = np.linalg.norm(pic / (lum(pic)[..., None] + 0.02) - tone / lum(tone), axis=-1)
            odd = np.maximum(ss(0.12, 0.25, far), ss(0.8, 0.6, lum(pic) / lum(tone))) * np.maximum(ss(-0.03, -0.012, hl), ss(0.55, 0.75, C['th']) * ss(0.30, 0.32, y) * (1 - C['brow']))
            keep = keep * (1 - np.clip(blur(odd, 8) * 1.5, 0, 1))
        # the core of the face is always seen; close pinholes elsewhere
        core = ss(0.045, 0.03, x) * ss(0.09, 0.105, z) * ss(0.205, 0.215, y) * ss(0.335, 0.325, y)
        conf = np.maximum(conf, core * ext)
        conf = np.maximum(conf, ndimage.grey_closing(conf, size=(15, 15)) * C['front'])
        keep = keep * notbg * ss(0.15, 0.19, y) * ext
        conf = blur(conf * keep, 6)
        # flatten what light the portrait still carries
        w = conf * (1 - C['brow']) * (1 - C['lipz']) * ss(0.004, 0.012, C['dedge']) * (1 - C['nostril'])
        l = np.log(lum(pic) + 0.03); broad = mblur(l, np.maximum(w, 0.01), 70)
        flat = np.exp(-(broad - np.log(lum(tone) + 0.03)) * r.get('delight', 0.6))
        pic = pic * np.clip(flat, 0.75, 1.5)[..., None]
        # toward the sides the portrait falls into shadow: lift it there
        side = np.maximum(ss(0.9, 0.3, conf), ss(0.4, 0.9, C['th'])) * (1 - core)
        l2 = np.log(lum(pic) + 0.03); loc = mblur(l2, np.maximum(conf, 0.02), 25)
        pic = pic * np.clip(np.exp((np.log(lum(tone) + 0.03) - loc) * 0.6 * side), 0.9, 1.4)[..., None]
        # the sides of the face are seen edge-on in the portrait: hand over to synthesised skin early and gradually
        conf = conf * (1 - ss(0.5, 0.9, C['th']) * (1 - core) * (1 - (ss(0.31, 0.34, y) if r.get('bald') else 0))) * (1 - C['ear'])
        conf = np.maximum(conf, core * ext * keep)
        info['iris'] = iris_colour(hd.fit, img)
        base = base_skin(tone, fem, n, None)
        rel = np.clip(np.log(np.maximum(pic, 0.02) / tone), -0.7, 0.5)
        w = conf * (1 - C['brow']) * (1 - C['lipz']) * ss(0.004, 0.012, C['dedge']) * (1 - C['nostril'])
        # broad tone of the portrait carried outward in several steps
        low_ = np.zeros_like(rel); have = np.zeros((n, n))
        for s_ in (14, 30, 60, 120):
            cov = np.clip(blur(w, s_) * 3, 0, 1) * (1 - have)
            low_ += mblur(rel, np.maximum(w, 0.001), s_) * cov[..., None]; have += cov
        low_ *= 0.85
        base = base * np.exp(low_)
        # fine detail borrowed from the cheeks
        det = cheek_detail(rel, conf, C, n)
        base = base * np.exp(det * 0.8 * ext[..., None])
        if not fem and r.get('stubble', 0.5) > 0:  # carry the beard round the jaw
            jb = (C['jaw'] > 0.6) & (conf > 0.7) & (C['lipz'] < 0.1)
            if jb.sum() > 500:
                bc = np.median(pic[jb], 0); st = S.strand_noise(n, 8, 2, 0.6, 0.2)
                base = lerp(base, bc * (0.92 + 0.16 * st)[..., None], (C['jaw'] * 1.2 * r.get('stubble', 0.5)).clip(0, 1)[..., None])
        # two-band blend: tone crosses over widely, detail narrowly
        wide = np.maximum(blur(conf, 14) * ss(0.0, 0.5, conf), core * ext * keep)
        lo_p = mblur(rel, np.maximum(conf, 0.01), 10); hi_p = rel - lo_p
        lb = np.log(np.maximum(base, 0.02) / tone); lo_b = blur(lb, 10); hi_b = lb - lo_b
        mixed = tone * np.exp(lerp(lo_b, lo_p, wide[..., None]) + lerp(hi_b, hi_p, ss(0.3, 0.8, conf)[..., None]))
        col = lerp(mixed, pic, (ss(0.85, 1.0, conf) * ss(0.85, 1.0, wide))[..., None])
    else:
        tone = hexc(r['tone']); col = base_skin(tone, fem, n, r.get('src'))
        lipc = tone * (np.array([0.90, 0.66, 0.68]) if fem else np.array([0.90, 0.72, 0.72]))
        col = lerp(col, lipc, (blur(C['lips'], 2) * 0.8)[..., None])
        b = front_brow(r.get('brow', {}), n)
        col = lerp(col, hexc(r.get('browc', '#3a2c22')), (b * 0.85)[..., None])
    # grade
    g = r.get('grade', {})
    gain = g.get('gain', 0.9)
    L_ = lum(col)[..., None]; col = (L_ + (col - L_) * g.get('sat', 1.05)) * np.array(g.get('mul', (1, 1, 1))) * gain
    tone = tone * gain
    # blood near the surface of cheeks, nose and ears
    flush = np.clip(C['cheek'] * 0.8 + C['nose'] * 0.7 + C['ear'] * 0.8 + C['chin'] * 0.3 + 0.12 * C['sn'][0], 0, 1) * r.get('flush', 1.0)
    col = col * (1 + flush[..., None] * np.array([0.02, -0.05, -0.035]))
    # uneven pigment and blood flow across the whole head
    mk = r.get('mottle', 1.0) * ext
    col = col * (1 + (C['sn'][1] * 0.5 + C['sn'][0] * 0.5)[..., None] * np.array([0.003, -0.012, -0.01]) * mk[..., None]) * (1 + C['sn'][2] * 0.008 * mk)[..., None]
    col = col * (1 - (C['freck'] * r.get('freckles', 0.0) * np.clip(C['cheek'] + C['nose'] + 0.2, 0, 1))[..., None] * np.array([0.1, 0.18, 0.22]))
    # resting lines of age
    age = r.get('lines', np.clip((r['age'] - 25) / 40, 0, 1))
    wr = np.stack(wrinkles(n), -1); wl = (wr * [0.5, 0.8, 0.7]).sum(-1) * age
    col = col * (1 - 0.08 * wl)[..., None]
    for f in r.get('paint', []): col = f(col, C, F, tone)
    # lash line, waterline, inner corner
    along = ss(0.002, 0.009, F['dcorner']); isup = ss(-0.001, 0.001, F['dlo'] - F['dup'])
    lash = ss(0.0045, 0.0016, F['dup']) * ext * along * isup
    col = lerp(col, tone * np.array([0.30, 0.23, 0.22]), (np.clip(lash, 0, 1) * (0.7 if fem else 0.5))[..., None])
    wet = lerp(tone, np.array([0.70, 0.42, 0.39]) * (0.6 + 0.45 * tone.mean()), 0.55)
    water = np.exp(-(F['dlo'] / 0.0014) ** 2) * (1 - isup)
    col = lerp(col, wet, (np.clip(water, 0, 1) * 0.5)[..., None])
    col = lerp(col, wet * 0.92, (np.exp(-(F['dcorner'] / 0.003) ** 2) * 0.5)[..., None])
    col = lerp(col, wet * 0.6, (F['socket'] * 0.9)[..., None])
    col = lerp(col, np.array([0.24, 0.08, 0.08]), F['sock'][..., None])
    col = col * (1 - 0.4 * C['nostril'][..., None])
    # scalp under the hair
    scalp = np.zeros((n, n))
    if r.get('scalp'):
        sc, amt = r['scalp']; st = np.maximum(S.strand_noise(n, 3, 4, 0.5, 0.1), S.strand_noise(n, 4, 3, 0.6, -0.3))
        e = hl + C['sn'][2] * 0.0012 + C['sn'][1] * 0.001
        scalp = ss(-0.01, r.get('feather', 0.016), e) * (1 - F['ears']) * ext
        # individual follicles show through where the hair thins out
        dots = ss(0.2, 0.7, st + (scalp - 0.5) * 1.2)
        a = lerp(dots, 1.0, ss(0.6, 1.0, scalp)) * ss(0.0, 0.5, scalp) * amt * (1 - conf * r.get('keepscalp', 0.0))
        col = lerp(col, hexc(sc) * (0.9 + 0.2 * st)[..., None], a[..., None])
    # relief from the portrait's own detail
    l = np.log(lum(col) + 0.05)
    fine = S.soft_clip(l - blur(l, 2.5), 0.12); mid = S.soft_clip(blur(l, 2.5) - blur(l, 10), 0.12)
    calmz = (1 - 0.8 * C['brow']) * ss(0.003, 0.010, C['dedge']) * (1 - 0.6 * np.clip(C['nose'], 0, 1)) * ext
    rk = r.get('relief', 1.0)
    h = (fine * 2.8 + mid * 1.4) * calmz * rk * (0.5 + 0.5 * C['front']) + C['grain'] * 0.05 * ext * rk - wl * 0.5
    nrm = height_to_normal(h * (1 - scalp), 1.0)
    tz = np.clip(0.9 * C['nose'] + 0.5 * blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * C['fore'] + 0.4 * C['chin'] + 0.3 * blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1)
    rough = r.get('rough', 0.55) - 0.12 * tz - 0.14 * C['lips'] + 0.03 * C['sn'][1] + 0.035 * C['grain'] - fine * 0.6
    rough = rough + 0.2 * C['brow'] * ss(0.9, 0.6, lum(col) / max(lum(tone), 0.05)) + (0.15 * C['jaw'] if not fem else 0) * r.get('stubble', 0.5)
    rough = lerp(rough, 0.2, np.maximum(np.exp(-(F['dlo'] / 0.0012) ** 2) * 0.8, F['socket']))
    rough = lerp(rough, 0.8, scalp)
    info['tone'] = np.clip(tone * np.array(g.get('mul', (1, 1, 1))), 0, 1)
    return np.clip(col, 0, 1), np.stack([nrm[..., 0], nrm[..., 1], np.clip(rough, 0.1, 1)], -1), info


@functools.lru_cache(None)
def wrinkles(n):
    return [cv2.resize(np.asarray(w, np.float32), (n, n)).astype(float) for w in cached('wrinkles1', S.wrinkle_canvas)]


def front_brow(o, n): return S.front_to_uv(S.brow_strip(**o), n, S.BROW_BOX)
