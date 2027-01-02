"""From photographs of a person to the maps of their head: projection into the head's layout, de-lighting,
completion of what no camera saw, and the relief, roughness and cavity that go with it."""
import os, functools
import numpy as np, cv2
from scipy import ndimage
from scipy.interpolate import RBFInterpolator
from geo import *
import headmodel as gnm, lids, facerig, complexion
from headmaps import hmap, hb, fields, thin_skin, blur, mblur, lum, blob, grain, snoise, hairline, lip_mask, beard_fields, soft_clip, strand_noise

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)


def fit_path(cid): return f'{HERE}/portraits/{cid}/fit.npz'


def keep_fit(cid, src=None):
    """Stores a fit beside the portraits, each view as a rigid placement of the head and small offsets from it."""
    f = dict(np.load(src or f'{WORK}/{cid}/fit.npz')); V = gnm.head().shape(f['identity'].astype(float)); a = V.mean(0)
    M, D = [], []
    for C in f['cam'].astype(float):
        b = C.mean(0); U, _, Wt = np.linalg.svd((V - a).T @ (C - b)); R = Wt.T @ U.T; t = b - R @ a
        M.append(np.c_[R, t]); D.append(np.round((C - (V @ R.T + t)) * 20000))
    D = np.array(D, np.int16)
    np.savez_compressed(fit_path(cid), names=f['names'], identity=f['identity'].astype(np.float32), M=np.array(M), D=np.diff(D, axis=1, prepend=0).astype(np.int16),
                        **{k: f[k].astype(np.float32) for k in ('K', 'lm', 'lmfit', 'lmw')})


def load(cid):
    f = dict(np.load(fit_path(cid))); f['id'] = cid
    V = gnm.head().shape(f['identity'].astype(float)); D = np.cumsum(f.pop('D'), axis=1) / 20000
    f['cam'] = np.stack([V @ M[:, :3].T + M[:, 3] for M in f.pop('M')]) + D
    f['names'] = [str(n) for n in f['names']]
    f['img'] = [load_img(f'{HERE}/portraits/{cid}/{n}.jpg').astype(float) for n in f['names']]
    return f


def project(C, K): return np.stack([C[:, 0] / C[:, 2] * K[0, 0] + K[0, 2], C[:, 1] / C[:, 2] * K[1, 1] + K[1, 2]], 1)


def foreground(img):
    """Everything that is not the plain backdrop."""
    h, w = img.shape[:2]
    bg = np.median(np.concatenate([img[:40, :40].reshape(-1, 3), img[:40, -40:].reshape(-1, 3), img[h // 3:h // 3 + 40, :20].reshape(-1, 3), img[h // 3:h // 3 + 40, -20:].reshape(-1, 3)]), 0)
    # the backdrop may darken toward the corners
    yy, xx = np.mgrid[0:h, 0:w] / max(h, w)
    d = np.linalg.norm(img - bg, axis=-1)
    near = (d < 0.06) & (img.max(-1) - img.min(-1) < 0.04)
    A = np.stack([np.ones_like(xx), xx, yy, xx * xx, yy * yy, xx * yy], -1)
    sel = np.where(near.ravel())[0][::50]
    if len(sel) > 100:
        co = np.linalg.lstsq(A.reshape(-1, 6)[sel], img.reshape(-1, 3)[sel], rcond=None)[0]
        d = np.linalg.norm(img - A @ co, axis=-1)
    m = ndimage.binary_opening(d > 0.045, iterations=2); m = ndimage.binary_fill_holes(m)
    lab, n = ndimage.label(m)
    if n > 1: m = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    return m


def warp_field(src, dst, w, size, n=128):
    """A smooth displacement over the image taking projected points onto the landmarks seen there."""
    ok = (w > np.percentile(w, 20)) & np.isfinite(dst).all(1)
    s, d = src[ok][::2], (dst - src)[ok][::2]
    d = np.clip(d, -8, 8)
    g = np.linspace(0, size, 9); gx, gy = np.meshgrid(g, g); B = np.stack([gx.ravel(), gy.ravel()], 1)
    from scipy.spatial import cKDTree
    B = B[cKDTree(s).query(B)[0] > size * 0.08]
    r = RBFInterpolator(np.concatenate([s, B]), np.concatenate([d, np.zeros_like(B)]), kernel='thin_plate_spline', smoothing=2000.)
    q = (np.arange(n) + 0.5) / n * size; X, Y = np.meshgrid(q, q)
    F = r(np.stack([X.ravel(), Y.ravel()], 1)).reshape(n, n, 2).astype(np.float32)
    return cv2.resize(F, (size, size), interpolation=cv2.INTER_LINEAR)


def remap(img, x, y, border=cv2.BORDER_REPLICATE):
    """Samples img at flat arrays of pixel coordinates."""
    n = len(x); W = 2048; pad = (-n) % W
    X = np.pad(x.astype(np.float32), (0, pad)).reshape(-1, W); Y = np.pad(y.astype(np.float32), (0, pad)).reshape(-1, W)
    o = cv2.remap(img.astype(np.float32), X, Y, cv2.INTER_CUBIC, borderMode=border)
    return o.reshape((o.shape[0] * W,) + o.shape[2:])[:n].astype(float)


def bake_views(f, n=1024):
    """Each photograph laid into the head's layout, with how well it saw each texel."""
    H = gnm.head(); m = hmap(n)
    occ = H.T[H.faces(H.g('skin', 'eye_exteriors'))]
    ext = m.get(H.g('skin_exterior').astype(float), m.ST)
    out = []
    for i, img in enumerate(f['img']):
        S = img.shape[0]; C = f['cam'][i].astype(float); K = f['K'][i]
        P2 = project(C, K)
        _, _, zb = raster(np.c_[P2, C[:, 2]], occ, S, S)
        N = vnormals(C, m.ST)
        P = m.get(C, m.ST); Nt = norm(m.get(N, m.ST))
        q = project(P, K)
        z = ndimage.map_coordinates(np.where(np.isinf(zb), 1e3, zb), [q[:, 1] - 0.5, q[:, 0] - 0.5], order=0, mode='nearest')
        # the nearest depth round about, so that edges do not bleed
        zmin = ndimage.minimum_filter(np.where(np.isinf(zb), 1e3, zb), 5)
        zn = ndimage.map_coordinates(zmin, [q[:, 1] - 0.5, q[:, 0] - 0.5], order=0, mode='nearest')
        vis = ss(0.006, 0.002, P[:, 2] - z) * (0.3 + 0.7 * ss(0.02, 0.006, P[:, 2] - zn))
        face = (Nt * -norm(P)).sum(1)
        W = warp_field(f['lmfit'][i], f['lm'][i], f['lmw'][i], S)
        off = remap(W, q[:, 0], q[:, 1]); q2 = q + off
        fg = ndimage.distance_transform_edt(foreground(img))
        inside = ss(2, 10, remap(fg, q2[:, 0], q2[:, 1], cv2.BORDER_CONSTANT))
        col = np.clip(remap(img, q2[:, 0] - 0.5, q2[:, 1] - 0.5), 0, 1)
        w = ss(0.25, 0.7, face) * vis * inside * ext
        out.append(dict(col=m.img(col, dilate=False), w=m.img(w, dilate=False), face=m.img(face, dilate=False), name=f['names'][i]))
    return out


def views_of(f, n=1024):
    import pickle
    vp = f"{WORK}/{f['id']}/views{n}.pkl"
    if os.path.exists(vp) and os.path.getmtime(vp) > os.path.getmtime(f"{WORK}/{f['id']}/fit.npz"): return pickle.load(open(vp, 'rb'))
    views = bake_views(f, n); pickle.dump(views, open(vp, 'wb')); return views


def side_on(views, P):
    """Where the head turns away, the view from the front grazes it and drags hair and brows across the temple."""
    if len(views) < 2: return views
    th = np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)
    others = np.max([v['w'] for v in views[1:]], 0)
    views[0]['w'] = views[0]['w'] * (1 - ss(0.75, 1.05, th) * ss(0.2, 0.5, others))
    return views


def ref_skin(P, v0):
    zone = ((blob(P, [0.04, 0.272, 0.11], [0.014, 0.012, 0.05]) + blob(P, [0.0, 0.338, 0.12], [0.03, 0.01, 0.05])) > 0.5) & (v0['w'] > 0.5)
    return np.median(v0['col'][zone], 0)


def seen_hairline(f, n=1024):
    """How far the hairline in the photographs lies above the usual one, by angle round the head: (angles, offsets, trust)."""
    F = fields(n); views = side_on(views_of(f, n), F['P']); P = F['P'][::2, ::2].astype(float); ref = ref_skin(F['P'].astype(float), views[0])
    W = sum(v['w'][::2, ::2] for v in views); C = sum(v['col'][::2, ::2] * v['w'][::2, ::2, None] for v in views) / np.maximum(W, 1e-4)[..., None]
    hairy = np.maximum(ss(0.8, 0.55, lum(C) / lum(ref)), 1 - skinness(C, ref))
    hl = hairline(P); th = np.arctan2(np.abs(P[..., 0]), P[..., 2] - 0.02)
    ok = (W > 0.4) & (F['ears'][::2, ::2] < 0.2) & (F['brow'][::2, ::2] < 0.2) & (np.abs(hl) < 0.04) & (P[..., 1] > 0.275)
    A = np.linspace(0, 3.15, 64); off = np.zeros(64); tr = np.zeros(64); cand = np.linspace(-0.025, 0.02, 46)
    for i, a in enumerate(A):
        k = ok & (np.abs(th - a) < 0.06)
        if k.sum() < 60: continue
        h, q = hl[k], hairy[k]
        err = np.array([np.abs((h > c) - q).mean() for c in cand]) + np.abs(cand) * 2
        j = err.argmin(); off[i] = cand[j]; tr[i] = np.clip(1 - err[j] * 3, 0, 1)
    sm = lambda v: ndimage.gaussian_filter1d(v, 2.5, mode='nearest')
    # where the line runs steeply at the temples, carry it across from either side
    sure = tr > 0.4
    if sure.sum() > 4:
        last = A[sure].max(); gap = ~sure & (A < last)
        off[gap] = np.interp(A[gap], A[sure], off[sure]); tr[gap] = 0.6
    return A, sm(off * tr) / np.maximum(sm(tr), 0.2), np.clip(sm(tr) * 1.5, 0, 1)


def pullpush(img, w, levels=9):
    """Fills the gaps of an image from its surroundings."""
    pyr = [(img * w[..., None], w)]
    for _ in range(levels):
        a, b = pyr[-1]
        if a.shape[0] < 4: break
        s = (a.shape[1] // 2, a.shape[0] // 2)
        pyr.append((cv2.resize(a.astype(np.float32), s, interpolation=cv2.INTER_AREA).astype(float), cv2.resize(b.astype(np.float32), s, interpolation=cv2.INTER_AREA).astype(float)))
    a, b = pyr[-1]; cur = a / np.maximum(b, 1e-6)[..., None]
    mean = (img * w[..., None]).sum((0, 1)) / max(w.sum(), 1e-6); cur = np.where(b[..., None] > 1e-4, cur, mean)
    for a, b in pyr[-2::-1]:
        up = cv2.resize(cur.astype(np.float32), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR).astype(float)
        k = np.clip(b * 1.5, 0, 1)[..., None]
        cur = a / np.maximum(b, 1e-6)[..., None] * k + up * (1 - k)
    return cur


def sh9(N):
    x, y, z = N[..., 0], N[..., 1], N[..., 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def delight(col, w, N, ao, skin, k=0.8):
    """Takes out the broad light the photograph was made under: a low-order fit of brightness to the way the skin faces."""
    L = np.log(np.maximum(lum(col), 1e-3))
    sel = (skin > 0.5) & (w > 0.5)
    if sel.sum() < 500: return col, np.ones_like(L)
    A = np.concatenate([sh9(N), np.log(np.maximum(ao, 0.2))[..., None]], -1)
    X, y = A[sel][::7], L[sel][::7]
    keep = np.ones(len(y), bool)
    for _ in range(4):
        R = np.diag([0] + [0.02] * 8 + [0.01]) * keep.sum()
        co = np.linalg.solve(X[keep].T @ X[keep] + R, X[keep].T @ y[keep])
        r = y - X @ co; s = 1.5 * np.median(np.abs(r)) + 1e-3; keep = np.abs(r) < 2.5 * s
    shade = A @ co; shade = np.exp(np.clip(shade - np.median(shade[sel]), -0.7, 0.5))
    shade = blur(shade, col.shape[0] / 200)
    return col / (shade ** k)[..., None], shade


def quilt(patch, n, seed=0, tile=None):
    """Fills n x n with overlapping, randomly placed and turned pieces of a patch of fine detail."""
    rng = np.random.default_rng(seed); t = tile or min(patch.shape[:2])
    t = min(t, 128); step = t // 2
    win = np.outer(np.hanning(t + 2)[1:-1], np.hanning(t + 2)[1:-1])
    acc = np.zeros((n + t, n + t) + patch.shape[2:]); ws = np.zeros((n + t, n + t))
    for y in range(0, n, step):
        for x in range(0, n, step):
            oy = rng.integers(0, patch.shape[0] - t + 1); ox = rng.integers(0, patch.shape[1] - t + 1)
            p = patch[oy:oy + t, ox:ox + t]
            if rng.random() < 0.5: p = p[:, ::-1]
            if rng.random() < 0.5: p = p[::-1]
            ww = win if patch.ndim == 2 else win[..., None]
            acc[y:y + t, x:x + t] += p * ww; ws[y:y + t, x:x + t] += win ** 2
    ws = np.sqrt(np.maximum(ws, 1e-6))
    return (acc / (ws if patch.ndim == 2 else ws[..., None]))[t // 4:t // 4 + n, t // 4:t // 4 + n]


@functools.lru_cache(None)
def mirror_map(n=1024):
    """For each texel, where its counterpart on the other side of the head lies."""
    H = gnm.head(); m = hmap(n)
    from headmaps import vuv
    uv = vuv(); return m.img(m.get(uv[H.mirror], m.ST))


def mirrored(img, n=1024):
    uv = mirror_map(n)
    return cv2.remap(img.astype(np.float32), (uv[..., 0] * n - 0.5).astype(np.float32), ((1 - uv[..., 1]) * n - 0.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(float)


def texel_of(p, n=1024):
    """Row and column of the texel nearest a point of the template head."""
    H = gnm.head(); from headmaps import vuv
    ids = np.where(H.g('skin_exterior'))[0]; i = ids[np.argmin(np.linalg.norm(H.V[ids] - p, axis=1))]
    u, v = vuv()[i]; return int((1 - v) * n), int(u * n)


def skinness(col, ref):
    """How much each texel looks like this person's skin (sRGB in)."""
    c = col / (col.sum(-1, keepdims=True) + 1e-3); r = ref / ref.sum()
    d = np.linalg.norm(c - r, axis=-1)
    return ss(0.07, 0.035, d) * ss(0.35, 0.6, lum(col) / lum(ref))


def compose(f, o, n=1024, under=None):
    """o: options of the person. `under`: per vertex, how far it lies beneath grown hair. Returns the maps and a few measurements."""
    H = gnm.head(); F = {k: v.astype(float) for k, v in fields(n).items()}; m = hmap(n)
    P, N = F['P'], F['N']; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    ext = 1 - F['inside']; s = n / 1024
    views = views_of(f, n)
    side_on(views, P)
    lips = lip_mask(P, F) * ext
    dedge = np.minimum(F['dup'], F['dlo'])
    rng = np.random.default_rng(o.get('seed', 1))
    nz = lambda fr, sd, oc=3: m.img(snoise(m.get(H.V, m.ST), fr, sd + o.get('seed', 1) * 10, oc))

    # reference skin from the cheeks and forehead of the front view
    v0 = views[0]
    ref = ref_skin(P, v0)

    # clothing below the neck is not skin
    low = ss(0.2, 0.17, y)
    for v in views:
        sk = skinness(v['col'], ref)
        v['skin'] = sk
        cloth = (1 - ss(0.2, 0.5, blur(sk, 3 * s))) * low
        cloth = np.maximum(cloth, ss(0.135, 0.12, y))
        cloth = np.clip(blur(ndimage.binary_dilation(cloth > 0.4, iterations=int(6 * s)).astype(float), 3 * s) * 1.5, 0, 1)
        v['w'] = v['w'] * (1 - cloth)
        v['lin'] = lin(v['col'])
        v['lin'], v['shade'] = delight(v['lin'], v['w'], N, F['ao'], sk * F['face'], o.get('delight', 0.8))

    # match the side views to the front
    for v in views[1:]:
        both = (v['w'] > 0.5) & (v0['w'] > 0.5) & (v0['skin'] > 0.5)
        if both.sum() > 500:
            g = np.median(v0['lin'][both], 0) / np.maximum(np.median(v['lin'][both], 0), 1e-4)
            v['lin'] = v['lin'] * np.clip(g, 0.7, 1.4)
            # and region by region, gently
            r = np.log(np.maximum(v0['lin'], 1e-3) / np.maximum(v['lin'], 1e-3))
            r = mblur(np.clip(r, -0.5, 0.5), both.astype(float), 40 * s)
            v['lin'] = v['lin'] * np.exp(np.clip(r, -0.3, 0.3))

    # blend: broad tone softly, fine detail from whichever view saw it best
    W = []
    for i, v in enumerate(views):
        w = v['w'] * np.clip(v['face'], 0, 1) ** 2
        if i == 0: w = w * (1 + 2.0 * F['face'])
        W.append(w + 1e-6)
    W = np.stack(W); tot = W.sum(0)
    sig = 6 * s
    lo_acc = np.zeros((n, n, 3)); hi_acc = np.zeros((n, n, 3)); lo_w = np.zeros((n, n)); hi_w = np.zeros((n, n))
    sharp = W ** 4; sharp /= sharp.sum(0) + 1e-30
    for i, v in enumerate(views):
        lo = mblur(v['lin'], (v['w'] > 0.05) * 1.0 + 1e-3, sig)
        lo_acc += lo * W[i][..., None]; lo_w += W[i]
        hi_acc += (v['lin'] - lo) * sharp[i][..., None]
    seen = ss(0.03, 0.4, tot) * ext
    # below the jaw the views graze the neck: trust them less and fade out gently
    seen = seen * lerp(1.0, ss(0.1, 0.6, tot), ss(0.2, 0.17, y))
    seen = np.minimum(seen, blur(seen, 5 * s) * 1.3) * ext
    seen = lerp(seen, np.minimum(seen, blur(seen, 14 * s) * 1.2), ss(0.24, 0.2, y)) * ext
    col = lo_acc / lo_w[..., None] + hi_acc
    col = np.maximum(col, 1e-3)

    # what one side saw, the other may borrow
    mc, mw = mirrored(col, n), mirrored(seen, n) * ss(0.01, 0.03, x)
    borrow = (1 - seen) * mw * ext * (F['ears'] < 0.5)
    col = lerp(col, mc, borrow[..., None]); seen2 = np.maximum(seen, borrow * 0.9)

    cs = srgb(col); sk = skinness(cs, ref) * seen2
    base = np.median(col[(sk > 0.7) & (F['face'] > 0.5)], 0)

    # hair on the scalp: darker or off-colour skin above the hairline
    hl = hairline(P, o.get('recede', 0.0), o.get('low', 0.0))
    dark = ss(0.8, 0.5, lum(cs) / lum(ref))
    hairy = np.maximum(dark, 1 - skinness(cs, ref)) * seen2
    hairy = blur(hairy, 2 * s)
    scalp = ss(-0.005, 0.01, hl + nz(90, 3) * 0.0012) * (1 - np.clip(F['ears'] * 1.5, 0, 1)) * ext
    if under is not None: scalp = np.clip(hb(under, n), 0, 1) * ext
    # hair the photographs show outside the grown hair is taken off the skin
    th_ = np.arctan2(x, z - 0.02)
    near_s = mblur(lum(col), (sk > 0.6) * 1.0 + 1e-3, 30 * s)
    dim = np.maximum(ss(0.75, 0.5, lum(cs) / lum(ref)), ss(0.82, 0.62, blur(lum(col), 1.5 * s) / np.maximum(near_s, 1e-3))) * seen2
    burn = ss(0.8, 0.95, th_) * ss(1.6, 1.45, th_) * ss(0.27, 0.29, y)  # where sideburns fall
    zone_ = np.maximum(ss(-0.045, -0.03, hl) * ss(0.27, 0.29, y), burn) * (1 - F['ears']) * (1 - np.clip(blur(F['brow'], 3 * s) * 2.5, 0, 1) * ss(1.05, 0.95, th_))
    zone_ = zone_ * ss(0.008, 0.014, F['dout'])
    stray = np.clip(blur(ndimage.maximum_filter(dim * zone_, int(9 * s)), 6 * s) * 1.6, 0, 1) * ext * zone_
    if o.get('bald'): scalp = scalp * 0
    hs = (scalp > 0.8) & (seen > 0.8)
    hairc = np.median(col[hs], 0) if hs.sum() > 200 else lin(hexc(o.get('hairc', '#3a2a20')))
    if 'hairc' in o: hairc = lin(hexc(o['hairc']))

    # brows
    bz = np.clip(blur(F['brow'], 4 * s) * 1.6, 0, 1) * ss(0.006, 0.012, dedge)
    around = mblur(lum(col), (bz < 0.2) * (sk > 0.5) * 1.0 + 1e-4, 25 * s)
    brow = ss(0.85, 0.45, lum(col) / np.maximum(around, 1e-3)) * bz
    brow = np.clip(blur(brow, 1.0 * s) * 1.3 * o.get('browk', 1.0), 0, 1)
    bb = blur(brow, 3 * s); bm = mirrored(bb, n)
    brow = np.clip(np.maximum(brow, 0.5 * (bb + bm) * 1.1), 0, 1)
    bs = brow > 0.6
    browc = np.median(col[bs], 0) if bs.sum() > 50 else hairc

    # beard and moustache
    full, goat, mus = beard_fields(P, F, lips)
    fz = np.clip(blur(full, 6 * s) * 1.3, 0, 1)
    beard = ss(0.92, 0.55, blur(lum(col), 3 * s) / lum(base)) * fz * seen2 * (1 - lips)
    beard = beard * o.get('beard', 1.0)
    tache = np.zeros((n, n)); shaved = tache
    if o.get('tache'):
        tz = ss(0.042, 0.034, x) * ss(0.222, 0.228, y) * ss(0.255, 0.251, y + 0.004 * (x / 0.03) ** 2) * ss(0.09, 0.1, z) * ext * (1 - np.clip(F['nose'] * 2 - 0.6, 0, 1) * ss(0.248, 0.252, y))
        tache = ss(0.6, 0.3, blur(lum(col), 1.5 * s) / lum(base)) * tz
        tache = np.clip(blur(tache, 1.5 * s) * 1.4, 0, 1)
        # one even growth: close the gaps the light left in it
        tache = np.maximum(tache, ss(0.25, 0.6, blur(tache, 6 * s))) * tz
        grown = tache.copy()
        # trimmed: held to a tidy band above the lip that tapers to the corners
        trim = o.get('trim', 0.0)
        u_ = np.clip(x / 0.031, 0, 1.2)
        top_ = 0.2515 - 0.001 * np.exp(-(x / 0.004) ** 2) - 0.011 * u_ ** 1.8; bot_ = 0.2385 - 0.008 * u_ ** 2.2
        band = ss(-0.003, 0.005, top_ - y) * ss(-0.002, 0.002, y - bot_) * ss(0.035, 0.022, x)
        tache = lerp(tache, tache * band, trim)
        tache *= 1 - ss(0.4, 0.9, lips) * ss(0.03, 0.022, x)
        tache *= ss(0.226, 0.232, y + 0.012 * ss(0.02, 0.03, x))
        shaved = np.clip(blur(ndimage.maximum_filter(np.maximum(grown, ss(0.75, 0.5, lum(col) / lum(base)) * tz), int(7 * s)), 3 * s) * 1.5, 0, 1) * (trim > 0)

    # ---- fill what was not seen
    good = (sk > 0.5) * (1 - lips) * (1 - brow) * ss(0.004, 0.01, dedge) * (scalp < 0.2) * (tache < 0.2) * (stray < 0.2) * (shaved < 0.1)
    good = good * ss(0.3, 0.8, seen2)
    fillw = good * (1 - 0.8 * beard)
    lowf = pullpush(mblur(col, fillw + 1e-4, 4 * s), np.clip(fillw, 0, 1))
    lowf = lerp(lowf, np.broadcast_to(base, lowf.shape), (ss(0.5, 0.0, blur(fillw, 60 * s)) * 0.6)[..., None])
    lowf = lowf * (1 + 0.04 * nz(40, 5))[..., None]
    # ears are redder
    lowf = lowf * lerp(np.ones(3), np.array([1.06, 0.9, 0.88]), (F['ears'] * 0.8)[..., None])
    # fine grain borrowed from the forehead
    r0, c0 = texel_of([0.0, 0.338, 0.12], n); hp = int(40 * s)
    det = np.log(np.maximum(col, 1e-3)); det = det - blur(det, 5 * s)
    patch = np.clip(det[r0 - hp:r0 + hp, c0 - 2 * hp:c0 + 2 * hp], -0.25, 0.25)
    g = quilt(patch, n, o.get('seed', 1), int(64 * s)) * 0.8
    filled = lowf * np.exp(g)
    # stubble carries on under the jaw
    bsel = (full > 0.6) & (seen > 0.8)
    if bsel.sum() > 100 and o.get('beard', 1.0) > 0:
        bmean = np.percentile(beard[bsel], 60)
        shade_ = np.clip(np.median(col[bsel], 0) / base, 0.5, 1.0)
        st = np.maximum(strand_noise(n, 3, max(2, int(3 * s)), 0.5, 0.1), strand_noise(n, 4, max(2, int(3 * s)), 0.5, -0.3))
        low_b = blur(full, 8 * s) * ss(0.16, 0.2, y) * o.get('beard', 1.0)
        filled = filled * lerp(np.ones(3), shade_, (low_b * (0.8 + 0.5 * st))[..., None].clip(0, 1.2))
        beard = lerp(blur(full, 8 * s) * bmean * ss(0.16, 0.2, y), beard, ss(0.2, 0.9, seen2))
    # shadow pooled under the jaw in the photographs
    under_j = ss(0.25, 0.2, y) * ss(0.1, -0.4, N[..., 1]) + ss(0.21, 0.18, y) + ss(0.9, 1.2, th_) * ss(0.25, 0.22, y)
    under_j = np.clip(blur(under_j, 6 * s), 0, 1) * ext
    broad = mblur(col, seen2 + 1e-3, 6 * s)
    floor_ = np.maximum(lum(broad), lum(base) * 0.82)
    col = col * lerp(1.0, floor_ / np.maximum(lum(broad), 1e-3), under_j)[..., None]
    # low on the neck only the broad tone of the photographs is kept
    calmN = ss(0.205, 0.175, y) * (1 - F['face'])
    col = lerp(col, mblur(col, seen2 + 1e-3, 10 * s) * np.exp(g), calmN[..., None])
    k = (seen2 * (1 - stray) * (1 - 0.85 * ss(0.2, 0.165, y)))[..., None]
    # keep the photograph's own broad tone at the seam
    alb = lerp(filled, col, k)
    if o.get('trim'):  # skin where the photographed moustache spread too far
        alb = lerp(alb, lowf * np.exp(g * 1.3) * np.array([0.95, 0.93, 0.93]), (shaved * (1 - lips))[..., None])

    alb = complexion.ease_sockets(alb, base, F, dedge, brow, o.get('ease', 0.6))

    # ---- lids: the lash line and whatever of the eyeball strayed onto them
    lidz = ss(0.004, 0.0015, dedge) * ext
    lidc = pullpush(mblur(alb, ((dedge > 0.004) & (dedge < 0.012) & (seen > 0.5)) * 1.0, 3 * s), ((dedge > 0.004) & (dedge < 0.012) & (seen > 0.5)) * 1.0)
    upper = (F['dup'] < F['dlo']) * 1.0
    lashline = ss(0.0036, 0.002, F['dup']) * upper * ss(0.002, 0.008, F['dcorner'])
    water = ss(0.002, 0.001, F['dlo']) * (1 - upper)
    lowline = np.exp(-((F['dlo'] - 0.0028) / 0.0008) ** 2) * (1 - upper) * ss(0.006, 0.014, F['dcorner'])
    lidfill = lerp(lidc * 0.95, lidc * np.array([0.88, 0.72, 0.7]), water[..., None])
    lidfill = lerp(lidfill, browc * 0.6, (lowline * 0.15)[..., None])
    lidfill = lerp(lidfill, browc * 0.4, (lashline * 0.75)[..., None])
    alb = lerp(alb, lidfill, (lidz * 0.9)[..., None])
    caruncle = ss(0.003, 0.001, F['dcorner'])
    sock_c = lerp(np.broadcast_to(base * np.array([0.36, 0.22, 0.2]), alb.shape), browc * 0.3, (upper * 0.85)[..., None])
    alb = lerp(alb, sock_c, np.maximum(F['socket'], caruncle * 0.5)[..., None])

    # ---- lips: carry their colour round the inner edge
    # where the lips meet the photograph is dark; that shade is left to the occlusion, which lifts when they part
    seam = lips * ss(0.75, 0.4, F['ao'])
    lg = (lips > 0.7) * (seen > 0.6) * (seam < 0.2)
    lipf = pullpush(mblur(alb, lg * 1.0 + 1e-4, 2 * s), lg * 1.0)
    inner = np.maximum(lips * ss(0.7, 0.2, seen), seam * 0.8)
    alb = lerp(alb, lipf * 0.9, inner[..., None])
    if o.get('trim'):  # lips that were half hidden take a plainer colour
        alb = lerp(alb, lerp(alb, base * np.array([0.85, 0.62, 0.62]), 0.6), (blur(lips, 1.5 * s) * o['trim'])[..., None])
    alb = lerp(alb, np.array([0.16, 0.045, 0.04]) * np.ones(3), F['sock'][..., None])

    # ---- scalp under the hair
    st = np.maximum(strand_noise(n, 7, max(3, int(5 * s)), 0.7, 0.0), strand_noise(n, 8, max(3, int(4 * s)), 0.6, 0.4))
    cover = o.get('cover', 0.9)
    alb = lin(lerp(srgb(np.clip(alb, 0, 1)), srgb(hairc * (0.8 + 0.5 * st)[..., None]), (cover * scalp)[..., None]))

    # ---- ease the finest contrast, which the light of a scene doubles
    fine_k = o.get('grain', 0.75)
    lo_ = blur(alb, 2.0 * s); alb = np.maximum(lo_ + (alb - lo_) * lerp(fine_k, 1.0, np.maximum(brow, tache))[..., None], 0)

    # ---- grade the complexion
    if 'tone' in o:  # pull the mean toward a chosen albedo, keeping its character
        t, kk = o['tone']; g_ = (lin(hexc(t)) / base) ** kk; alb = alb * lerp(np.ones(3), g_, (1 - scalp * 0.7)[..., None]); base = base * g_
    if o.get('calm'):  # ease blotchy redness
        L_ = lum(alb)[..., None]; red = alb / np.maximum(L_, 1e-4); rb = base / lum(base)
        ex = np.clip(red - rb, 0, None) * [1, 0, 0]
        kk = (o['calm'] * (1 - lips) * (1 - scalp) * (1 - tache))[..., None]
        alb = alb - (ex * L_) * kk * [1, -0.3, -0.2]
        # and the pitting that goes with it
        sm = blur(alb, 5 * s); zone2 = np.clip(np.maximum(blur(ex[..., 0] * 6, 8 * s), F['cheek'] * 1.3), 0, 1)[..., None] * kk
        alb = np.maximum(lerp(alb, sm + (alb - sm) * 0.45, zone2), 0)
    bare = ext * (1 - lips) * (1 - scalp) * (1 - tache) * (1 - 0.7 * brow)
    bz_ = np.maximum(blur(full, 4 * s), beard) * ss(0.15, 0.19, y)
    alb = complexion.enliven(alb, base, F, o, bare, bz_)
    beard = np.maximum(beard, np.clip(bz_ * o.get('shadow', 0) * 0.8, 0, 1) * (1 - lips))
    if o.get('sat') is not None:
        L_ = lum(alb)[..., None]; alb = np.maximum(L_ + (alb - L_) * o['sat'], 0)

    # ---- relief
    L = np.log(np.maximum(lum(alb), 2e-3))
    fine = L - blur(L, 1.6 * s); mid = blur(L, 1.6 * s) - blur(L, 6 * s)
    hairm = np.clip(np.maximum.reduce([scalp, brow, tache, beard * 0.6]), 0, 1)
    calm = (1 - 0.6 * hairm) * ss(0.002, 0.006, dedge) * ext
    # dark specks of pigment are not pits: hold back what is only colour
    chroma = np.linalg.norm((alb / np.maximum(lum(alb), 1e-3)[..., None]) - blur(alb / np.maximum(lum(alb), 1e-3)[..., None], 4 * s), axis=-1)
    pig = 1 - 0.6 * ss(0.05, 0.2, chroma)
    h = (soft_clip(fine, 0.1) * 1.2 * pig + soft_clip(mid, 0.1) * 1.6 * pig) * calm * o.get('relief', 1.0)
    Z = complexion.zones(n)
    pz = np.clip(0.25 * F['face'] + Z['nose'] + Z['cheek'] * 0.9 + Z['fore'] * 0.5 + Z['chin'], 0, 1.2) * bare
    pit = complexion.pores(n) * pz * o.get('pores', 1.0)
    h = h - pit * 0.22
    alb = alb * (1 - 0.06 * np.clip(pit, 0, 1))[..., None]
    h += soft_clip(fine, 0.3) * 1.2 * hairm * ext
    crease = np.exp(-((F['dup'] - 0.0065) / 0.0012) ** 2) * upper * ss(0.004, 0.012, F['dcorner']) * ss(0.0, 0.006, F['dout']) * ext
    h = h - crease * 0.3
    h = h * ss(0.0, 0.03, F['dneck'])
    nrm = height_to_normal(h * s, 1.0)
    cav = np.clip(0.5 + soft_clip(fine, 0.12) * 2.0 * calm - np.clip(F['cav'] * 1500, -0.3, 0.3) * 0.5 - pit * 0.3, 0, 1)

    # ---- roughness, occlusion
    tz = np.clip(0.9 * blob(P, [0, 0.275, 0.135], [0.016, 0.022, 0.03]) + 0.6 * blob(P, [0, 0.338, 0.12], [0.035, 0.014, 0.04]) + 0.4 * blob(P, [0, 0.195, 0.125], [0.018, 0.012, 0.03])
                 + 0.3 * blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1)
    rough = o.get('rough', 0.52) - 0.12 * tz - 0.1 * lips + 0.04 * nz(70, 9) + 0.025 * nz(260, 10, 2) + 0.025 * soft_clip(mid * 8, 1.5) + 0.05 * (1 - F['face']) + 0.06 * np.clip(pit, 0, 1)
    rough = lerp(rough, 0.75, hairm * 0.8)
    rough = lerp(rough, 0.3, np.maximum(water, F['socket']))
    ao = np.clip(1 - (1 - F['wide']) * 1.5, 0.35, 1) * np.clip(F['ao'], 0, 1) ** 0.5
    ao = lerp(ao, 1 - (1 - ao) * 0.5, np.clip(np.maximum(ss(0.02, 0.006, dedge), F['orbit']), 0, 1) * ext)
    ao = np.maximum(ao, 0.35 * lips)
    ao = lerp(0.85, ao, ss(0.0, 0.04, F['dneck']))
    ao = lerp(ao, 0.2, F['sock'])
    thin = thin_skin(n)
    return dict(alb=np.clip(alb, 0, 1), nrm=nrm, rough=np.clip(rough, 0.1, 1), ao=ao, cav=cav, thin=thin, hair=hairm, scalp=scalp, brow=brow, beard=beard, tache=tache,
                lips=lips, seen=seen, base=base, hairc=hairc, browc=browc)


def iris_colour(f):
    """The colour of the irises in the front view."""
    H = gnm.head(); C = f['cam'][0].astype(float); q = project(C, f['K'][0]); img = f['img'][0]
    out = []
    for e in ('left_eye', 'right_eye'):
        ids = H.g(e) & H.g('irises'); c = q[ids].mean(0); r = np.ptp(q[ids][:, 0]) / 2
        yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]]; d = np.hypot(xx - c[0], yy - c[1]) / r
        sel = (d > 0.5) & (d < 0.85) & (yy > c[1] - r * 0.3)
        px = img[sel]; px = px[lum(px) < np.percentile(lum(px), 80)]
        out.append(np.median(px, 0))
    return np.mean(out, 0)
