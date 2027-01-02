"""Skin for fitted heads: portraits projected into the head's texture, freed of their lighting and completed
where no camera saw, with the relief, roughness and cavity that go with them."""
import functools
import numpy as np, cv2
from lib import *
import skull as G


def gb(a, s):
    a = np.asarray(a, np.float32)
    if s <= 0: return a
    if s > 12:   # broad blurs are cheaper small
        k = int(s // 6); h, w = a.shape[:2]
        return cv2.resize(cv2.GaussianBlur(cv2.resize(a, (w // k, h // k), interpolation=cv2.INTER_AREA), (0, 0), s / k), (w, h), interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(a, (0, 0), s)
def mb(a, m, s):
    m = np.asarray(m, np.float32); w = np.maximum(gb(m, s), 1e-5)
    return gb(a * m[..., None], s) / w[..., None] if a.ndim == 3 else gb(a * m, s) / w
def lin(c): c = np.asarray(c, np.float32); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055).astype(np.float32)
def Y(c): return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722
def look(img, xy, mode=cv2.INTER_LINEAR):
    """Samples an image at pixel coordinates (n, 2)."""
    n = len(xy); W = 2048; pad = -n % W; q = np.concatenate([xy, np.zeros((pad, 2))]).astype(np.float32).reshape(-1, W, 2)
    o = cv2.remap(np.asarray(img, np.float32), q[..., 0], q[..., 1], mode, borderMode=cv2.BORDER_REPLICATE)
    return o.reshape((-1,) + img.shape[2:])[:n]
def up(a, n): return cv2.resize(np.asarray(a, np.float32), (n, n), interpolation=cv2.INTER_LINEAR if n > a.shape[0] else cv2.INTER_AREA)


# ------------------------------------------------------------------ what every head shares
def blob(P, c, r):
    q = P.copy(); q[..., 0] = np.abs(q[..., 0]); return np.exp(-(((q - c) / r) ** 2).sum(-1))


@functools.lru_cache(None)
def regions():
    """Soft region weights per template vertex."""
    def make():
        H = G.head(); V = H.V; ext = H.g('skin_exterior'); T = G.skinT(); N = vnorm(V, T)
        f = lambda m, i=4: G.ease(m.astype(float), i)
        R = dict(ext=ext.astype(float), lips=f(H.g('upper_lip', 'lower_lip'), 1), sock=H.g('mouth_sock').astype(float),
                 socket=(H.g('eye_sockets') & ~ext).astype(float), ears=f(H.g('ears'), 2), face=f(H.g('hockey_mask'), 14),
                 nose=f(H.g('nose_region'), 8), fore=f(H.g('forehead_region'), 8), brow=f(H.both('brow_region'), 6),
                 orbit=f(H.both('orbital_region'), 6), under=f(H.both('infraorbital_region'), 10),
                 cheek=f(H.both('cheek_region') | H.both('zygomatic_region'), 12), chin=f(H.g('chin_region'), 8),
                 nostril=(H.g('skin') & ~ext & ~H.g('mouth_sock', 'eye_sockets')).astype(float))
        R['dup'] = np.minimum(G.lid_dist(1, 'up'), G.lid_dist(-1, 'up')); R['dlo'] = np.minimum(G.lid_dist(1, 'lo'), G.lid_dist(-1, 'lo'))
        u, l = G.mouth_loop(); R['dmouth'] = cKDTree(np.concatenate([G.curve(V[u], np.linspace(0, 1, 150)), G.curve(V[l], np.linspace(0, 1, 150))])).query(V)[0]
        R['dinner'] = cKDTree(V[[G.margins(1)[0][0], G.margins(-1)[0][0]]]).query(V)[0]
        occ = BVH(V, np.concatenate([T, H.T[H.faces('eye_exteriors')]])); i = np.where(H.g('skin'))[0]
        ao = np.ones(H.n); ao[i] = occ.ao(V[i], N[i], 48, .025, .0008); R['ao'] = G.ease(ao, 1)
        wide = np.ones(H.n); wide[i] = occ.ao(V[i], N[i], 64, .12, .0015); R['wide'] = G.ease(wide, 3)
        # thickness through the flesh
        t, hit, _ = occ.cast(V[i] - N[i] * .0008, -N[i], .06); th = np.full(H.n, .06); th[i] = np.where(hit >= 0, t, .06)
        th = G.ease(th, 3)
        ear = R['ears'] * np.maximum(ss(.03, .006, th), .7 * ss(.07, .082, np.abs(V[:, 0])))
        R['thin'] = np.clip(np.maximum.reduce([G.ease(ear, 2) * (.4 + .6 * ss(.012, .003, th)), blob(V, [.016, .261, .13], [.007, .007, .01]) * .3]), 0, 1) * ext
        # how tightly the skin curves, for how far light spreads through it
        A = G.adj().tocoo(); d = V[A.col] - V[A.row]; kk = ((N[A.col] - N[A.row]) * d).sum(1) / ((d * d).sum(1) + 1e-10)
        cv = np.bincount(A.row, np.clip(kk, -200, 200), H.n) / np.maximum(np.bincount(A.row, minlength=H.n), 1)
        R['curve'] = ss(4, 60, G.ease(cv, 10)) * ext
        return {k: v.astype(np.float32) for k, v in R.items()}
    return G.cached('regions3', make)


@functools.lru_cache(2)
def fields(n):
    R = regions(); tx = G.texels(n); F = {k: tx(v) for k, v in R.items()}
    F['P'] = tx(G.head().V); F['cov'] = tx.cov
    F['dlid'] = np.minimum(F['dup'], F['dlo'])
    return F


@functools.lru_cache(None)
def donor_uv(n=1024):
    """Where each texel lies on a MakeHuman skin, for filling in what the portraits do not show."""
    def make():
        import head as HD
        from human import layout
        b, T, i, w, P = HD.reference('male'); B = b.B; U = B.U[layout()['face']]
        inner = B.region('inside-mouth')[T].mean(1) > .3; T, U = T[~inner], U[~inner]
        H = G.head(); eye = (H.J[2] + H.J[3]) / 2 * [0, 1, 1]; L = G.landmarks(H.V)
        sx = H.J[2][0] / b.J['eyeL'][0]; sy = (eye[1] - L[62, 1]) / (b.eye[1] - b.mouth[1]); sc = np.array([sx, sy, (sx + sy) / 2])
        V = (b.v - b.eye * [0, 1, 1]) * sc + eye
        bv = BVH(V, T); Q = G.texels(n).at(H.V).astype(float)
        c = np.array([0, .27, .02]); d = norm(Q - c); t, h, bw = bv.cast(c + d * .4, -d, .4)
        tri = bv.t[np.maximum(h, 0)]; u, v = bw[:, :1], bw[:, 1:]
        cu = B.vt[U[np.maximum(h, 0)]]; uv = cu[:, 0] * (1 - u - v) + cu[:, 1] * u + cu[:, 2] * v
        tx = G.texels(n); ok = tx.img((h >= 0) * 1., False) > .5
        return fill(tx.img(uv, False), ok), ok
    return G.cached(f'donor1_{n}', make)


def donor(name, n):
    import head as HD
    im = load(HD.skin_file(name), 2048, 'RGB'); uv, ok = donor_uv(1024)
    out = sample(im, uv.reshape(-1, 2)).reshape(1024, 1024, 3)
    return up(out, n)


# ------------------------------------------------------------------ projection
class View:
    def __init__(s, img, V, M, K, lm, lmi, lmw, warp=1.):
        s.img = img; s.H, s.W = img.shape[:2]; s.M, s.K = M.astype(float), K.astype(float); s.V = V
        H = G.head(); T = np.concatenate([G.skinT(), H.T[H.faces('eye_exteriors')]])
        xy, C = s.proj(V); s.N = vnorm(V, G.skinT())
        s.z = Hits(xy, T, s.W, s.H, C[:, 2], 0.)
        cov = s.z.cov; s.zb = np.where(cov, s.z.z, 9.).astype(np.float32)
        s.edge = cv2.distanceTransform(cov.astype(np.uint8), cv2.DIST_L2, 5)
        # depth steps inside the outline, where a small misfit would smear the nose over the cheek
        zz = np.where(cov, s.z.z, s.z.z[cov].max() + .05).astype(np.float32)
        step = cv2.dilate(zz, np.ones((9, 9))) - cv2.erode(zz, np.ones((9, 9)))
        s.step = cv2.distanceTransform((step < .012).astype(np.uint8), cv2.DIST_L2, 5)
        # the background: whatever matches the border and connects to it
        bg = np.median(np.concatenate([img[:8, :40].reshape(-1, 3), img[:8, -40:].reshape(-1, 3)]), 0)
        near = (np.abs(img - bg).max(-1) < .06).astype(np.uint8)
        _, lab = cv2.connectedComponents(near); ids = np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1]])); ids = ids[ids > 0]
        s.fg = cv2.distanceTransform((~np.isin(lab, ids)).astype(np.uint8), cv2.DIST_L2, 5)
        # residual misfit, taken out by shifting where each vertex looks
        s.shift = np.zeros((len(V), 2))
        if warp:
            r = lm - xy[lmi]; ok = (lmw > .3 * np.median(lmw)) & H.g('skin')[lmi] & (np.linalg.norm(r, axis=1) < s.W * .012)
            t = np.zeros((len(V), 2)); w = np.zeros(len(V)); t[lmi[ok]] = r[ok]; w[lmi[ok]] = 1
            s.shift = G.spread(t, w, np.full(len(V), .002), 6.) * warp
        s.fwd = s.M[:3, 2]
    def proj(s, P):
        C = P @ s.M[:, :3].T + s.M[:, 3]; q = C @ s.K.T; return q[:, :2] / q[:, 2:], C
    def see(s, tx, img=None, lo=.25, hi=.7):
        """Colour and confidence at every texel."""
        xy, C = s.proj(s.V); p = tx.at(xy); z = tx.at(C[:, 2]); sh = tx.at(s.shift)
        to = norm(-(tx.at(C))); facing = (norm(tx.at(s.N @ s.M[:, :3].T)) * to).sum(1)
        zb = look(cv2.dilate(s.zb, np.ones((3, 3))), p)
        vis = ss(.006, .002, z - zb)
        q = p + sh
        w = vis * ss(lo, hi, facing) * ss(4, 28, look(s.edge, q)) * ss(3, 18, look(s.fg, q)) * (.15 + .85 * ss(0, 10, look(s.step, p)))
        return look(s.img if img is None else img, q, cv2.INTER_CUBIC).clip(0, 1), w.astype(np.float32), facing


def sh9(N):
    x, y, z = N[..., 0], N[..., 1], N[..., 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def delight(col, w, N, ao, skin, strength=.8):
    """Takes out the broad shading the portrait's light left, found by fitting low-order lighting to the skin."""
    L = Y(col); m = (w > .5) & (skin > .5)
    if m.sum() < 500: return col
    A = np.c_[sh9(N), ao]; med = np.median(L[m]); keep = m & (L > med * .45) & (L < med * 1.8)
    idx = np.where(keep)[0][::max(1, keep.sum() // 40000)]
    reg = np.diag([0] + [.02] * 3 + [.08] * 5 + [.02]) * len(idx)
    for _ in range(3):
        a = A[idx]; co = np.linalg.solve(a.T @ a + reg, a.T @ L[idx]); r = L[idx] - a @ co
        idx = idx[np.abs(r) < 2.2 * r.std()]
    S = A @ co; S = np.clip(S / np.median(S[m]), .55, 1.5)
    return col / (1 + strength * (S - 1))[:, None]


def bake(views, n, F, prefer=2.5, strength=.8):
    """Blends the views into one de-lit texture. Returns linear colour and confidence."""
    tx = G.texels(n); R = regions()
    skin = tx.at(R['ext'] * (1 - np.clip(R['lips'] * 2 + R['brow'] * 1.5 + R['orbit'], 0, 1)))
    ao = tx.at(R['wide']); ext = tx.at(R['ext'])
    C, Wt = [], []
    for i, v in enumerate(views):
        c, w, facing = v.see(tx)
        c = delight(lin(c), w, norm(tx.at(v.N)), ao, skin, strength)
        w = w * ext; C.append(c); Wt.append((w, facing))
    # side views take the frontal view's exposure and colour
    for i in range(1, len(C)):
        both = (Wt[0][0] > .5) & (Wt[i][0] > .5) & (skin > .5)
        if both.sum() > 200: C[i] = C[i] * np.clip(np.median(C[0][both], 0) / np.maximum(np.median(C[i][both], 0), 1e-4), .6, 1.6)
    imgs = [tx.img(c) for c in C]; ws = [gb(tx.img(w, False), n / 500) for w, _ in Wt]
    conf = np.max(ws, 0)
    # the frontal view rules wherever it sees well; elsewhere the view that faces the skin most squarely
    sharp = [w * np.clip(tx.img(f), 0, 1) ** 4 * (prefer if i == 0 else 1) for i, (w, (_, f)) in enumerate(zip(ws, Wt))]
    sharp = [gb(s, n / 300) + 1e-6 * (i == 0) + 1e-8 for i, s in enumerate(sharp)]
    tot = sum(sharp); out = sum(im * (s / tot)[..., None] for im, s in zip(imgs, sharp))
    if len(C) > 1:   # broad tones blend more widely than detail, which hides seams
        broad = [gb(s, n / 60) + 1e-8 for s in sharp]; bt = sum(broad); sg = n / 80
        lo = [gb(im, sg) for im in imgs]
        out = out - sum(l * (s / tot)[..., None] for l, s in zip(lo, sharp)) + sum(l * (b / bt)[..., None] for l, b in zip(lo, broad))
    return np.maximum(out, 0).astype(np.float32), conf.astype(np.float32)


def spread_fill(img, w, n):
    """Carries colour outward from where it is known, smoothly at every scale."""
    s = 256; a = up(img * w[..., None], s); m = up(w, s); acc = np.zeros_like(a); got = np.zeros((s, s), np.float32)
    mean = a.reshape(-1, 3).sum(0) / max(m.sum(), 1e-6)
    for sg in (2, 4, 8, 16, 32, 64):
        d = gb(m, sg); c = gb(a, sg) / np.maximum(d, 1e-6)[..., None]; k = np.clip(d * 4, 0, 1) * (1 - got)
        acc += c * k[..., None]; got += k
    return up(acc + mean * (1 - got)[..., None], n)


def grain_tile(src, mask, size=256):
    """A tileable patch of fine skin detail cut from the best-seen skin."""
    n = src.shape[0]; L = Y(src); hp = L / np.maximum(gb(L, n / 300), 1e-4) - 1
    k = size // 2; score = cv2.boxFilter(mask.astype(np.float32), -1, (k, k)); y, x = np.unravel_index(score.argmax(), score.shape)
    y, x = np.clip(y, k, n - k), np.clip(x, k, n - k); p = np.clip(hp[y - k // 2:y + k // 2, x - k // 2:x + k // 2], -.25, .25)
    # noise with the same spectrum tiles without seams or repeats
    amp = np.abs(np.fft.fft2(p - p.mean())); amp = cv2.resize(np.fft.fftshift(amp), (size, size)); amp = np.fft.ifftshift(amp)
    ph = np.exp(2j * np.pi * np.random.default_rng(3).random((size, size))); o = np.fft.ifft2(amp * ph).real
    return (o / (o.std() + 1e-9) * min(p.std(), .05)).astype(np.float32)


def tile(t, n): return np.tile(t, (n // t.shape[0] + 1, n // t.shape[1] + 1))[:n, :n]


# ------------------------------------------------------------------ maps every fitted head shares
def _stroke(img, pts, v, w):
    n = len(pts); px = (np.asarray(pts) * 16).astype(np.int32)
    for i in range(n - 1):
        e = np.sin(np.pi * (i + .5) / (n - 1)); cv2.line(img, tuple(px[i]), tuple(px[i + 1]), float(v * e ** .8), max(1, int(round(w * (.5 + .5 * e)))), cv2.LINE_AA, 4)


def _bez(a, b, c, n=24):
    t = np.linspace(0, 1, n)[:, None]; a, b, c = map(np.asarray, (a, b, c)); return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c


def wrinkles(n=1024):
    """Depth of the folds expressions raise: forehead lines; crow's feet and under the eyes; frown lines and the folds beside the mouth."""
    R = 2048; box = (-.1, .17, .1, .37); rng = np.random.default_rng(5)
    px = lambda p: np.stack([(p[..., 0] - box[0]) / .2 * R, (1 - (p[..., 1] - box[1]) / .2) * R], -1)
    def canvas(strokes, sg):
        c = np.zeros((R, R), np.float32)
        for p, v, w in strokes:
            l = np.zeros_like(c); _stroke(l, px(np.asarray(p)), v, w); c = np.maximum(c, l)
        c = gb(c, sg); return c / c.max()
    A = []
    for i in range(5):
        y0 = .333 + i * .0072 + rng.normal(0, .0008); x = -.046 + rng.uniform(0, .01) + i * .003
        while x < .03:
            L = rng.uniform(.02, .045); xs = np.linspace(x, min(x + L, .048 - i * .004), 20)
            A.append((np.stack([xs, y0 + .0025 * np.exp(-((np.abs(xs) - .028) / .014) ** 2) + .0006 * np.sin(xs * 220 + i * 2)], 1), rng.uniform(.6, 1) * (1 - .12 * i), 6)); x += L + rng.uniform(-.004, .008)
    B, C = [], []
    for sg in (1, -1):
        o = np.array([.046, .2995])
        for a in np.radians(np.linspace(-50, 30, 6) + rng.normal(0, 5, 6)):
            d = np.array([np.cos(a), np.sin(a)]); L = rng.uniform(.009, .016); B.append((_bez(o + d * .003, o + d * (.003 + L / 2) + [0, .001], o + d * (.003 + L)) * [sg, 1], rng.uniform(.5, .9), 5))
        for k, dy in enumerate((0, .0035, .007)): B.append((_bez([.021, .2935 - dy], [.032, .289 - dy], [.044, .2935 - dy]) * [sg, 1], .8 - .22 * k, 5))
        for pts, v, w in ((_bez([.0195, .264], [.031, .246], [.0325, .222]), 1., 11), (_bez([.0055, .311], [.0075, .318], [.007, .327]), .8, 6), (_bez([.0265, .229], [.03, .22], [.029, .21]), .45, 7),
                          (_bez([.004, .296], [.009, .294], [.012, .288]), .5, 5), (_bez([.004, .29], [.01, .288], [.013, .282]), .4, 5)):
            C.append((pts * [sg, 1], v, w))
    C.append((_bez([-.007, .306], [0, .3045], [.007, .306]), .5, 5))
    F = fields(n); q = px(F['P'])
    out = [cv2.remap(canvas(s, g), q[..., 0].astype(np.float32), q[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderValue=0) for s, g in ((A, 7), (B, 6), (C, 10))]
    m = ss(.04, .07, F['P'][..., 2]) * F['ext']
    return np.stack(out, -1) * m[..., None]


def pores(n=512):
    """Tileable micro skin: normal in red and green, height in blue. Pores of uneven size and spacing sit in
    a net of fine, broken creases."""
    rng = np.random.default_rng(3)
    g = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + .5) / n
    warp = np.stack([noise(n, 14, 21), noise(n, 14, 22)], -1).reshape(-1, 2) * .006
    def cells(c, seed, w=0.):
        r = np.random.default_rng(seed); pts = r.random((c * c, 2))
        d, i = cKDTree(pts, boxsize=1).query((g + warp * w) % 1, k=2); return (d[:, 0] * c).reshape(n, n), (d[:, 1] * c).reshape(n, n), (i[:, 0]).reshape(n, n)
    d1, _, i1 = cells(44, 3, .3); e1, e2, _ = cells(18, 4, 1.); f1, f2, _ = cells(34, 9, .7)
    m = i1.max() + 1; var = (rng.uniform(.15, 1, m) ** 1.5 * (rng.random(m) > .25))[i1]; size = rng.uniform(.1, .24, m)[i1]
    patch = np.clip(.6 + .4 * noise(n, 40, 8), 0, 1)
    crease = np.exp(-((e2 - e1) / .07) ** 2) * .28 * np.clip(.4 + .6 * noise(n, 24, 11), 0, 1) + np.exp(-((f2 - f1) / .1) ** 2) * .14 * np.clip(.5 + .5 * noise(n, 16, 12), 0, 1)
    h = -np.exp(-(d1 / size) ** 2) * var * patch - crease + noise(n, 2.5, 5) * .1 + noise(n, 9, 6) * .12
    h = ndimage.gaussian_filter(h, 1., mode='wrap')
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    return np.stack([.5 - gx * 1.8, .5 + gy * 1.8, np.clip(.6 + h * .6, 0, 1)], -1)


def save_common():
    import hashlib, inspect
    key = hashlib.sha1((inspect.getsource(pores) + inspect.getsource(wrinkles)).encode()).hexdigest(); stamp = f'{WORK}/common_{hashlib.sha1(OUT.encode()).hexdigest()[:8]}.key'
    if os.path.exists(f'{OUT}/skin/pores.webp') and os.path.exists(stamp) and open(stamp).read() == key: return 0
    n = save(wrinkles(), 'skin/wrinkle.webp', 88) + save(pores(), 'skin/pores.webp', 90); open(stamp, 'w').write(key); return n
