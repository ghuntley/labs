"""Identities taken from portraits of invented adults: shape fitted to dense landmarks, skin projected into the head's UVs.

Only for adults. assemble() and look.make() never call this for a minor.
"""
import functools, json, os
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import *
from . import gnm, lids, head, skin
from . import texfields as tf
from .skin import lin, srgb, lum, rs, blur, mblur, fill, S, mix, V3, zones

DIR = os.environ.get('CAST_IDS', os.path.join(KIT_HOME, 'lib', 'cast', 'identities'))
NI, NE = 170, 350




# ------------------------------------------------------------------ shape
def fit(obs, prior, focal=3.0, reg=30.0, ereg=400.0, iters=10):
    """Rigid pose, identity and a little expression that explain the landmarks. Returns coef, expr, R, t, K, error."""
    H = gnm.head(); idx = obs['lmi']; lm = obs['lm'].astype(float); w = obs['lmw'].astype(float); W, Hh = obs['size']
    w = np.minimum(w / np.median(w[w > 0]), 4.0)
    P0 = H.V[idx]
    # landmarks on the neck and under hair say little about the face
    w = w * ss(0.15, 0.19, P0[:, 1]) * (1 - 0.7 * ss(0.0, 0.02, tf.hairline(P0))) * np.where(H.g('ears')[idx], 0.5, 1.0)
    w = w * H.g('skin')[idx]
    B = H.IB[:NI][:, idx].astype(float); E = H.EB[:NE][:, idx].astype(float); BE = np.concatenate([B, E])
    f = focal * max(W, Hh); K = np.array([[f, 0, W / 2], [0, f, Hh / 2], [0, 0, 1.]])
    mu = np.r_[prior[:NI], np.zeros(NE)]; c = mu.copy()
    R = np.diag([1., -1, -1]); t = np.array([0, 0.27, f * 0.00034 * 1024 / max(W, Hh)])
    for it in range(iters):
        X = P0 + np.tensordot(c, BE, 1)
        _, rv, tv = cv2.solvePnP(X[w > 0.3], lm[w > 0.3], K, None, cv2.Rodrigues(R)[0], t.reshape(3, 1).copy(), True, flags=cv2.SOLVEPNP_ITERATIVE)
        R = cv2.Rodrigues(rv)[0]; t = tv.ravel()
        C = X @ R.T + t; z = C[:, 2]; p = C[:, :2] / z[:, None] * f + K[:2, 2]
        Jp = np.zeros((len(X), 2, 3)); Jp[:, 0, 0] = f / z; Jp[:, 1, 1] = f / z; Jp[:, :, 2] = -C[:, :2] / z[:, None] ** 2 * f
        A = np.einsum('nij,knj->nik', Jp @ R, BE).reshape(-1, NI + NE)
        res = lm - p; err = np.linalg.norm(res, axis=1); mm = f / t[2] * 0.001
        rw = w / np.maximum(1, err / (3 * mm)) if it > 2 else w      # robust to stray landmarks
        r = res.ravel() + A @ c; ww = np.repeat(rw, 2)
        Aw = (A * ww[:, None]).T
        g = np.r_[np.full(NI, reg), np.full(NE, ereg)] * mm ** 2
        c = np.linalg.solve(Aw @ A + np.diag(g), Aw @ r + g * mu)
    coef = np.array(prior, float); coef[:NI] = c[:NI]; e = np.zeros(len(H.enames)); e[:NE] = c[NI:]
    return coef, e, R, t, K, float(np.average(err, weights=w))


def project(V, R, t, K):
    C = V @ R.T + t; return C[:, :2] / C[:, 2:] * K[0, 0] + K[:2, 2], C


def warp_to_landmarks(px, obs, k=0.8):
    """Carry the remaining landmark error over the projected mesh so texture lands where it belongs."""
    H = gnm.head(); idx = obs['lmi']; w = obs['lmw'].astype(float)
    d = obs['lm'] - px[idx]; w = np.minimum(w / np.median(w[w > 0]), 4.0) * H.g('skin')[idx] * ss(0.15, 0.19, H.V[idx, 1])
    tgt = np.zeros((len(px), 3)); ww = np.zeros(len(px)); tgt[idx, :2] = d; ww[idx] = w * 2
    return px + lids.diffuse(tgt, ww, np.full(len(px), 0.01), 6.0)[:, :2] * k


def neutral(coef, expr, keep=0.6):
    """The resting head: identity plus part of the fitted expression, which mostly holds individual shape."""
    H = gnm.head(); D = H.delta(expr) * keep; D[H.g('eyes')] = 0
    return H.shape(coef) + D, H.joints(coef)


# ------------------------------------------------------------------ projection
def foreground(img):
    """Soft mask of the subject against a plain backdrop."""
    a = img.astype(np.float32); h, w = a.shape[:2]
    border = np.concatenate([a[:8].reshape(-1, 3), a[:h // 2, :8].reshape(-1, 3), a[:h // 2, -8:].reshape(-1, 3)])
    bg = np.median(border, 0); spread = np.percentile(np.linalg.norm(border - bg, axis=1), 95)
    d = np.linalg.norm(cv2.GaussianBlur(a, (0, 0), 1.5) - bg, axis=-1)
    m = (d > max(0.05, spread * 1.5)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    lab, n = ndimage.label(m)
    if n: m = (lab == 1 + np.argmax(ndimage.sum(m, lab, range(1, n + 1))))
    m = ndimage.binary_fill_holes(m)
    return ndimage.distance_transform_edt(m)


def bake(img, V, px, C, n=2048):
    """Project the portrait into UV space. Returns linear colour and confidence per texel."""
    H = gnm.head(); m = tf.hmap(n); h, w = img.shape[:2]
    T = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
    S = 2
    _, _, zb = raster(np.c_[px * S, C[:, 2]], T, w * S, h * S)
    N = vnormals(C, m.ST); face = -(N * norm(C)).sum(1)
    q = m.get(px, m.ST); z = m.get(C[:, 2], m.ST); fc = m.get(face, m.ST)
    xi = np.clip((q[:, 0] * S).astype(int), 0, w * S - 1); yi = np.clip((q[:, 1] * S).astype(int), 0, h * S - 1)
    vis = ss(0.004, 0.0015, z - zb[yi, xi])
    fg = foreground(img)
    inside = ndimage.map_coordinates(fg, [q[:, 1], q[:, 0]], order=1, mode='constant')
    inside = ss(2, 10, inside * 1024 / w) * ((q[:, 1] < h - 6) & (q[:, 0] > 4) & (q[:, 0] < w - 4))
    ext = m.get(H.g('skin_exterior').astype(float), m.ST)
    conf = m.img(vis * inside * ext, dilate=False); fci = m.img(fc)
    mx, my = (m.img(q[:, i]).astype(np.float32) for i in (0, 1))
    col = cv2.remap(lin(img).astype(np.float32), mx - 0.5, my - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return np.maximum(col, 0), conf, fci


@functools.lru_cache(None)
def mirror(n=1024):
    """Pixel coordinates of the texel at the mirrored place on the head."""
    def make():
        H = gnm.head(); m = tf.hmap(n); k = H.faces(H.g('skin_exterior')); T = H.T[k]; U = gnm.head_uv()[H.g('skin_exterior')[m.ST].all(1)]
        S = Surface(H.V, T); P = m.get(H.V, m.ST) * [-1, 1, 1]
        ti, bw, _ = S.closest(P, k=12); uv = (U[ti] * bw[..., None]).sum(1)
        return m.img(np.c_[uv[:, 0] * n - 0.5, (1 - uv[:, 1]) * n - 0.5]).astype(np.float32)
    return cached(f'mirror1_{n}', make)


def flip(a):
    n = a.shape[0]; M = mirror(1024); s = n / 1024
    if n != 1024: M = (cv2.resize(M, (n, n), interpolation=cv2.INTER_LINEAR) + 0.5) * s - 0.5
    return cv2.remap(np.asarray(a, np.float32), M[..., 0], M[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


# ------------------------------------------------------------------ de-lighting and completion
def delight(col, w, N, k=0.6):
    """Remove part of the low-order shading that the surface normal and occlusion explain."""
    n = col.shape[0]; m = 512; Z = zones(m)
    c, ww, N = rs(col, m), rs(w, m), rs(N, m)
    L = np.log(np.maximum(lum(c), 1e-4))
    x, y, z = N[..., 0], N[..., 1], N[..., 2]
    A = np.stack([np.ones_like(x), x, y, z, y * z, np.log(np.maximum(Z['ao'], 0.3))], -1)
    good = (ww > 0.8) & (Z['browz'] < 0.2) & (Z['lipz'] < 0.1) & (Z['dedge'] > 0.012) & (Z['hair'] < -0.01) & (Z['nostril'] < 0.05) & (Z['beard'] < 0.3)
    a, b = A[good], L[good]; rw = np.ones(len(b))
    for _ in range(4):
        co = np.linalg.solve((a * rw[:, None]).T @ a + np.diag([0] + [len(b) * 0.01] * 5), (a * rw[:, None]).T @ b)
        r = b - a @ co; s = 1.5 * np.median(np.abs(r)) + 1e-3; rw = 1 / np.maximum(1, np.abs(r) / s)
    sh = A @ co; sh = sh - np.median(sh[Z['ref'] > 0.5]); sh = 0.5 * np.tanh(sh / 0.5)
    return (col / np.exp(rs(blur(sh, 4), n) * k)[..., None]).astype(np.float32)


def hair_mask(col, ref, w):
    """Where the projected colour is hair rather than skin. Returns brows and scalp separately."""
    n = col.shape[0]; Z = zones(n)
    c = blur(col, n / 700)
    ch = c / np.maximum(c.sum(-1, keepdims=True), 1e-5); rc = ref / ref.sum()
    dl = np.log(np.maximum(lum(c), 1e-4) / lum(ref))
    dc = np.linalg.norm((ch - rc)[..., :2], axis=-1)
    grey = S(0.012, 0.035, rc[0] - ch[..., 0])
    brow = np.maximum(S(-0.3, -0.8, dl), S(0.03, 0.06, dc)) * Z['browz'] * S(0.006, 0.011, Z['dedge'])
    wide = blur(col, n / 200); wl = np.log(np.maximum(lum(wide), 1e-4) / lum(ref)); wc = wide / np.maximum(wide.sum(-1, keepdims=True), 1e-5)
    sc = np.maximum(S(-0.3, -0.7, wl), S(0.010, 0.025, rc[0] - wc[..., 0])) * S(-0.05, -0.03, Z['hair'])
    sc = sc * (1 - S(0.3, 0.8, Z['browz']) * S(-0.015, -0.025, Z['hair']))
    return (brow * (w > 0.05)).astype(np.float32), (sc * (w > 0.05)).astype(np.float32)


def _patch(rel, good):
    """A tileable patch of this skin's own fine detail, cut from the cheek that shows best."""
    n = rel.shape[0]; Z = zones(n); k = n // 16
    score = blur(good * np.clip(Z['cheek'] * 1.5 + Z['fore'] * 0.8, 0, 1), k / 2)
    i, j = np.unravel_index(np.argmax(score), score.shape)
    p = rel[i - k // 2:i + k // 2, j - k // 2:j + k // 2]
    t = np.abs(np.linspace(-1, 1, k)); w = np.clip((1 - np.maximum(t[:, None], t[None])) * 3, 0, 1)[..., None]
    q = np.roll(p, (k // 2, k // 2), (0, 1)); p = (p * w + q * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)
    a = np.tile(p, (16, 16, 1)).astype(np.float32)
    # a second, turned copy breaks up the repetition
    b = np.roll(a.transpose(1, 0, 2), (k // 3, k // 5), (0, 1)); t = S(-0.6, 0.6, Z['n2'])[..., None]
    return ((a * t + b * (1 - t)) / np.sqrt(t ** 2 + (1 - t) ** 2)).astype(np.float32)


def calm(col, w, k=1.0):
    """Photographs carry pore shading and glints that read as grit once lit again. Ease the finest contrast,
    bright specks most of all."""
    n = col.shape[0]; u = n / 1024; Z = zones(n)
    L = np.log(np.maximum(lum(col), 1e-4)); ww = np.maximum(w, 0.02)
    lo = mblur(L, ww, 2.5 * u); d = L - lo
    keep = np.where(d > 0, 0.06 * np.tanh(d / 0.06) * 0.9, 0.14 * np.tanh(d / 0.14))
    keep = keep * (0.75 - 0.3 * Z['beard'] * (d > 0))
    amt = k * (1 - 0.6 * Z['browz']) * S(0.002, 0.006, Z['dedge'])
    g = np.exp((keep - d) * amt)
    out = col * g[..., None]
    # and the colour speckle with it
    ch = out / np.maximum(lum(out), 1e-4)[..., None]
    ch = mix(ch, mblur(ch, ww, 1.5 * u), 0.6 * amt)
    return (ch * lum(out)[..., None]).astype(np.float32)


def complete(col, conf, fc, N, opts=None):
    """From a raw projection to a full albedo. Returns albedo, brow mask, mean skin colour, scalp hair colour."""
    o = opts or {}; n = col.shape[0]; Z = zones(n); P = Z['P']; u = n / 1024
    ears = S(0.1, 0.5, blur(Z['ears'], 3 * u))
    w = conf * S(0.2, 0.5, fc) * (1 - ears) * S(0.13, 0.165, P[..., 1]) 
    w = np.minimum(w, blur(w, 4 * u))
    raw = col
    col = delight(col, w, N, o.get('delight', 0.6))
    # smooth young skin needs less of this than weathered skin
    col = calm(col, conf, o.get('calm', float(np.clip(0.75 + (o.get('age', 40) - 30) / 60 + 0.3 * (skin.tone_of(skin.ref_color(col)) - 0.3), 0.7, 1.0))))
    ref = skin.ref_color(col)
    brow, sc = hair_mask(col, ref, conf)
    hs = (sc > 0.7) & (conf > 0.5)
    hairc = np.median(raw[hs], 0) if hs.sum() > 200 else None
    # scalp hair in the photo is replaced by skin; the groom or the scalp tint covers it later
    sc = cv2.dilate(sc, np.ones((int(9 * u) | 1,) * 2, np.uint8))
    scalp = np.clip(np.maximum(S(-0.010, 0.002, Z['hair']), blur(sc, 4 * u) * 1.5), 0, 1)
    w = w * (1 - scalp)
    # backdrop showing through at the neck
    ch = col / np.maximum(col.sum(-1, keepdims=True), 1e-5)
    w = w * mix(np.ones_like(w), S(0.05, 0.025, ref[0] / ref.sum() - blur(ch[..., 0], 3 * u)), S(0.22, 0.19, P[..., 1]))
    # borrow from the other side where this side is hidden
    mc, mw = flip(col), flip(w)
    take = np.clip(mw - w, 0, 1) * S(0.004, 0.012, np.abs(P[..., 0]))
    col = mix(col, mc, take); w = np.maximum(w, w + take * 0.9)
    # the parametric skin supplies everything unseen, matched to this person's tone nearby
    tone = skin.tone_of(ref); B, _ = skin.base(tone, n, ref)
    lg = lambda c: np.log(np.maximum(c, 1e-4))
    rel = lg(col) - lg(B)
    good = w * (1 - brow) * (1 - Z['lipz']) * S(0.004, 0.012, Z['dedge']) * (1 - Z['nostril'])
    sig = 8 * u
    near = np.clip(blur(good, 50 * u) * 3, 0, 1)
    def carry(g):
        low = fill(mblur(rel, np.maximum(g, 1e-3), sig), (g > 0.6).astype(np.float32), np.zeros(3))
        return np.clip(blur(low, 16 * u), -0.6, 0.4) * near[..., None]
    # beard shadow carries on along the jaw only
    low = mix(carry(good * (1 - S(0.1, 0.5, Z['beard']))), carry(good), blur(Z['beard'], 10 * u))
    # fine detail of the same strength as the photo's
    lc = lg(col); fine = lc - mblur(lc, np.maximum(w, 1e-3), sig)
    det = _patch(np.clip(fine, -0.5, 0.5), good * (1 - Z['beard']))
    lb = lg(B); bfine = lb - blur(lb, sig)
    Bf = np.exp(lb - bfine + low + det * o.get('detail', 0.8) + bfine * 0.5)
    Bf = mix(Bf, B * np.exp(low), np.clip(Z['lipz'] + S(0.008, 0.003, Z['dedge']) + Z['nostril'], 0, 1))
    w2 = w * (1 - 0.7 * Z['nostril'])
    out = mix(Bf, col, S(0.1, 0.8, w2))
    return np.clip(out, 0, 0.95).astype(np.float32), (brow * w).astype(np.float32), ref, hairc


def iris_color(img, V, J, R, t, K):
    """Median colour of the irises in the portrait."""
    out = []
    for j in (2, 3):
        c, _ = project(np.array([J[j] + [0, 0, lids.EYE_R], J[j] + [0.0058, 0, lids.EYE_R]]), R, t, K); r = np.linalg.norm(c[1] - c[0]); c = c[0]
        x0, y0 = int(c[0] - r), int(c[1] - r); p = img[y0:int(c[1] + r), x0:int(c[0] + r)]
        yy, xx = np.mgrid[:p.shape[0], :p.shape[1]]; d = np.hypot(xx + x0 - c[0], yy + y0 - c[1]) / r
        q = lin(p[(d > 0.5) & (d < 0.85) & (yy + y0 > c[1] - 0.3 * r)])
        l = lum(q); out.append(np.median(q[(l > np.percentile(l, 30)) & (l < np.percentile(l, 85))], 0))
    return np.mean(out, 0)


# ------------------------------------------------------------------ identities
def make(name, image, obs, meta, out=DIR, n=2048):
    """Build one identity from a portrait of an invented adult and its landmarks."""
    assert meta['age'] >= 18, 'portrait identities are for adults only'
    o = dict(np.load(obs)) if isinstance(obs, str) else obs
    img = load_img(image); H = gnm.head()
    male = {'m': 1.0, 'f': 0.0}.get(meta['sex'], meta['sex']); eth, _ = head.ancestry(meta['ancestry'])
    prior = lerp(gnm.mean_identity(male, eth), o['identity'].astype(float), meta.get('guess', 0.7)); prior[NI:] = 0
    c, e, R, t, K, err = fit(o, prior, meta.get('focal', 3.0), meta.get('reg', 30.0))
    V = H.shape(c, e); J = H.joints(c)
    px, C = project(V, R, t, K); px = warp_to_landmarks(px, o)
    col, conf, fc = bake(img, V, px, C, n)
    m = tf.hmap(1024); N = m.bake(vnormals(V, m.ST), m.ST)
    alb, brow, ref, hairc = complete(col, conf, fc, N, meta)
    # bring exposure into the plausible range for this tone
    tone = meta.get('tone', skin.tone_of(ref)); want = skin.tone_color(tone)
    g = float(lum(want) / lum(ref)); alb = np.clip(alb * g, 0, 0.95); ref = ref * g
    iris = iris_color(img, V, J, R, t, K)
    os.makedirs(out, exist_ok=True)
    save_img(srgb(alb), f'{out}/{name}.webp', 93); save_img(rs(brow, 1024), f'{out}/{name}_brow.png')
    info = {k: v for k, v in meta.items() if k not in ('image', 'guess', 'reg', 'focal', 'delight', 'detail', 'calm', 'neck')}
    info.update(id=name, tone=round(float(tone), 3), skin=r4(ref), iris=r4(iris), hair=r4(hairc) if hairc is not None else None, err=round(err, 2),
                coef=r4(c[:NI], 3), expr={int(i): round(float(v), 3) for i, v in enumerate(e) if abs(v) > 0.02})
    json.dump(info, open(f'{out}/{name}.json', 'w'))
    print(f'{name}: fit error {err:.2f}px, tone {tone:.2f}', flush=True)
    return info


def _find(name):
    p = name if os.path.isabs(name) else f'{DIR}/{name}'
    if not os.path.exists(p + '.json'):
        import subprocess
        subprocess.run(['sh', os.path.join(HERE, '../../tools/cast/fetch.sh'), 'identities'], check=False, capture_output=True)
    if not os.path.exists(p + '.json'): raise KeyError(f'unknown identity {name}')
    return p


@functools.lru_cache(None)
def info(name): return json.load(open(_find(name) + '.json'))


def load(name, n=2048):
    p = _find(name)
    return dict(info=info(name), albedo=lin(rs(load_img(p + '.webp'), n)), brow=rs(load_img(p + '_brow.png', 'L'), n))


def names():
    import glob
    return sorted(os.path.basename(f)[:-5] for f in glob.glob(f'{DIR}/*.json'))


def coefs(name):
    H = gnm.head(); i = info(name); c = np.zeros(len(H.inames)); c[:NI] = i['coef']; e = np.zeros(len(H.enames))
    for k, v in i['expr'].items(): e[int(k)] = v
    return c, e
