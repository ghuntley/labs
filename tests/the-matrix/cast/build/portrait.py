"""Individual faces from portraits of invented people.

Each portrait set (front and two three-quarter views under even light) is fitted with GNM Head Prediction
(photo/fitface.py). Here the views are projected into the head's UVs, freed of their lighting, blended and
completed from a donor skin, and turned into albedo, relief, roughness and cavity maps."""
import functools, os, sys, json, zlib
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, skin, lids, faces, vit, zoom, features

PORTRAITS = os.environ.get('MX_PORTRAITS', f'{SRC}/gen')
FITS = os.environ.get('MX_FITS', f'{SRC}/fits')
N = 2048


def lin(c): c = np.asarray(c, np.float32); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def srgb(c): c = np.clip(np.asarray(c, np.float32), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)
def L(c): return (c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722).astype(np.float32)
def f32(a): return np.asarray(a, np.float32)


def blur(a, s):
    a = f32(a)
    if s <= 0: return a
    if s > 10:
        f = 4 if s < 40 else 8; h, w = a.shape[:2]
        sm = cv2.resize(a, (w // f, h // f), interpolation=cv2.INTER_AREA)
        return cv2.resize(cv2.GaussianBlur(sm, (0, 0), s / f), (w, h), interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(a, (0, 0), s)


def mblur(a, w, s):
    w = f32(w); den = np.maximum(blur(w, s), 1e-5)
    return blur(f32(a) * w[..., None], s) / den[..., None] if a.ndim == 3 else blur(f32(a) * w, s) / den


def fill(a, w, n=None):
    """Push-pull fill of the texels where w is 0."""
    a = f32(a); w = f32(w); one = a.ndim == 2
    if one: a = a[..., None]
    pyr = []; c = a * w[..., None]; ww = w
    while c.shape[0] > 4:
        pyr.append((c, ww))
        h = c.shape[0] // 2
        c = cv2.resize(c, (h, h), interpolation=cv2.INTER_AREA).reshape(h, h, -1); ww = cv2.resize(ww, (h, h), interpolation=cv2.INTER_AREA)
    mean = c.sum((0, 1)) / max(ww.sum(), 1e-6); cur = np.broadcast_to(mean, c.shape).astype(np.float32)
    for c, ww in [(c, ww)] + pyr[::-1]:
        h = c.shape[0]
        cur = cv2.resize(cur, (h, h), interpolation=cv2.INTER_LINEAR).reshape(h, h, -1)
        k = np.clip(ww * 4, 0, 1)[..., None]
        cur = cur * (1 - k) + c / np.maximum(ww, 1e-6)[..., None] * k
    return cur[..., 0] if one else cur


def up(a, n):
    a = f32(a)
    return a if a.shape[0] == n else cv2.resize(a, (n, n), interpolation=cv2.INTER_LINEAR if n > a.shape[0] else cv2.INTER_AREA)


# ------------------------------------------------------------------ shared fields
@functools.lru_cache(None)
def _base():
    def make():
        F = skin.fields(1024); C = skin.common(1024)
        g = {k: f32(v) for k, v in F.items()}
        for k in ('lips', 'face', 'nostril', 'z_cheek', 'z_nose', 'z_chin', 'z_fore', 'z_lid', 'z_under', 'z_socket', 'z_inner', 'z_mouth', 'z_temple', 'z_ear', 'z_jaw', 'lipz', 'porez'):
            g[k] = f32(C[k])
        g['thin'] = f32(skin.thin_skin(1024))
        return g
    return cached('pbase1', make)


@functools.lru_cache(None)
def G(n=N):
    """Template geometry and masks per texel."""
    m = skin.hmap(n); H = gnm.head()
    g = {k: up(v, n) for k, v in _base().items()}
    g['P'] = f32(m.img(m.get(H.V, m.ST))); g['N'] = f32(norm(m.img(m.get(vnormals(H.V, m.ST), m.ST))))
    g['cov'] = f32(m.cov); g['ext'] = 1 - g['inside']
    g['dedge'] = np.minimum(g['dup'], g['dlo'])
    g['hairline'] = f32(skin.hairline(g['P']))
    P = g['P']; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    g['browz'] = f32(np.clip(1.8 * skin.blob(P, [0.032, 0.320, 0.11], [0.028, 0.010, 0.06]), 0, 1) * ss(0.06, 0.08, z) * ss(0.062, 0.054, x) * ss(0.336, 0.330, y) * g['ext'])
    # plain skin, clear of features, for measuring tone and light
    g['plain'] = f32((g['face'] > 0.6) & (g['dedge'] > 0.012) & (g['browz'] < 0.1) & (g['lipz'] < 0.05) & (g['nostril'] < 0.05) & (g['hairline'] < -0.012) & m.cov)
    g['lips'] = g['lips'] * f32((np.abs(P[..., 0]) < 0.04) & (np.abs(P[..., 1] - 0.232) < 0.03))
    g['lipz'] = g['lipz'] * f32((np.abs(P[..., 0]) < 0.05) & (np.abs(P[..., 1] - 0.232) < 0.04))
    g.update(features.fields(n))
    return g


def bake(attr, n=N):
    m = skin.hmap(n); return f32(m.img(m.get(attr, m.ST)))


# ------------------------------------------------------------------ projection
def fit(name):
    r = np.load(f'{FITS}/{name}.npz'); return {k: r[k] for k in r.files}


def foreground(img):
    """1 on the person, 0 on the plain backdrop."""
    h, w = img.shape[:2]
    border = np.concatenate([img[:h // 2, :12].reshape(-1, 3), img[:h // 2, -12:].reshape(-1, 3), img[:12].reshape(-1, 3)])
    bg = np.median(border, 0)
    # the backdrop may carry a gradient: model it from the side columns
    side = np.concatenate([img[:, :8], img[:, -8:]], 1).mean(1)
    side[h // 2:] = side[h // 2 - 1]
    d = np.linalg.norm(img - side[:, None], axis=-1)
    sd = np.linalg.norm(border - bg, axis=-1).std()
    fg = (d > max(0.05, 4 * sd)).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    fg = ndimage.binary_fill_holes(fg)
    return f32(fg)


def project(r, i, img, n=N, fine=None):
    """One view in UV space: colour (linear), confidence, and the view-space normal per texel."""
    H = gnm.head(); m = skin.hmap(n); g = G(n)
    V = r['cam'][i].astype(float); K = r['K'][i].astype(float); h, w = img.shape[:2]
    Q = V @ K.T; px = Q[:, :2] / Q[:, 2:]
    # take up what the fit left between the mesh and the landmarks
    li = r['lmi'][:, 0]; res = r['lm'][i] - r['lmfit'][i]; e = np.linalg.norm(res, axis=1)
    ok = r['lmm'][i] & (e < 12)
    D = np.zeros((len(V), 3)); wt = np.zeros(len(V))
    D[li[ok], :2] = res[ok]; wt[li[ok]] = 1.0
    far = cKDTree(H.V[li[ok]]).query(H.V)[0]
    corr = lids.diffuse(D, wt * 0.5, ss(0.01, 0.04, far) * 0.5, 6.0)[:, :2]
    px = px + corr
    T = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
    _, _, zb = raster(np.c_[px, V[:, 2]], T, w, h)
    Nv = vnormals(V, m.ST)
    P = m.get(np.c_[px, V[:, 2]], m.ST); Nt = norm(m.get(Nv, m.ST)); Vt = norm(-m.get(V, m.ST))
    xi = np.clip(P[:, 0].astype(int), 0, w - 1); yi = np.clip(P[:, 1].astype(int), 0, h - 1)
    zf = np.where(np.isfinite(zb), zb, 9.0).astype(np.float32)
    zmax = ndimage.maximum_filter(zf, 3)
    vis = (P[:, 2] - zmax[yi, xi] < 0.002).astype(float)
    # keep clear of the outline and of places where something nearer overlaps
    zmin = ndimage.minimum_filter(zf, 9)
    over = ss(0.012, 0.005, P[:, 2] - zmin[yi, xi])
    sil = (zf > 8) | (foreground(img) < 0.5)
    clear = ss(3, 16, ndimage.distance_transform_edt(~sil)[yi, xi])
    cosv = (Nt * Vt).sum(1)
    inb = (P[:, 0] > 2) & (P[:, 0] < w - 2) & (P[:, 1] > 2) & (P[:, 1] < h - 2)
    conf = vis * clear * over * ss(0.12, 0.5, cosv) * inb
    # sample
    uvimg = f32(m.img(P[:, :2]))
    src = lin(img if fine is None else fine); s = src.shape[1] / w
    col = cv2.remap(src, uvimg[..., 0] * s - 0.5, uvimg[..., 1] * s - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    conf = f32(m.img(conf, dilate=False)) * g['ext']
    conf = blur(ndimage.grey_erosion(conf, size=3), 1.5 * n / 1024)
    return dict(col=np.maximum(col, 1e-4), conf=conf, cos=f32(m.img(cosv)), Nv=f32(norm(m.img(Nt))), px=px)


def sh9(n):
    x, y, z = n[..., 0], n[..., 1], n[..., 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def delight(v, ao, n=N, k=0.8):
    """Divide out the low-order lighting of one view, estimated over plain skin."""
    g = G(n); s = 256
    c, w, nv, a = up(v['col'], s), up(v['conf'] * g['plain'], s), f32(norm(up(v['Nv'], s))), up(ao, s)
    sel = w > 0.7
    X = np.c_[sh9(nv[sel]), np.log(np.maximum(a[sel], 0.2))]
    y = np.log(np.maximum(c[sel], 1e-3))
    reg = np.diag([0, 0.02, 0.02, 0.02, 0.1, 0.1, 0.1, 0.1, 0.1, 0.02]) * sel.sum()
    wt = np.ones(len(y))
    for _ in range(4):
        Xw = X * wt[:, None]; co = np.linalg.solve(Xw.T @ X + reg, Xw.T @ y)
        e = np.abs(y - X @ co).mean(1); wt = 1 / (1 + (e / 0.15) ** 2)
    co[9] = np.clip(co[9], 0, 0.6)
    Xa = np.concatenate([sh9(f32(norm(up(v['Nv'], 512)))), np.log(np.maximum(up(ao, 512), np.percentile(a[sel], 5)))[..., None]], -1)
    sh = Xa @ co; sh = sh - (X @ co).mean(0)
    # one shading term for all channels, with a little of its colour
    l = L(sh)[..., None]; sh = np.clip(l + 0.3 * (sh - l), -0.4, 0.4)
    return v['col'] / np.exp(up(sh, n) * k)


# ------------------------------------------------------------------ the people
# tone: mean albedo of plain skin (sRGB). age: 0..1 lines borrowed from the donor. bald: the portrait shows a bare scalp.
# keep: share of the scalp's own hair left in the albedo. ownhair: 'fringe' or 'crop' keeps the short hair of the portrait and carries it round the back. relief, pores: strength. gain: how far the shape stands from the mean.
def who(tone, age=0.1, fem=False, **k): return dict(tone=tone, age=age, fem=fem, **k)


CAST = {
    'neo':      who('#c4917a', 0.03, iris='#4a2c1a', hero=1, clean=1, tuck=0.4, calm=0.5, lift=0.6, relief=0.8, eyes=(0.22, -0.40), wide=1.25, socket=0.4, browlift=0.15, adj=dict(width=-0.3, jaw=-0.2, cheekb=0.4, length=0.2)),
    'morpheus': who('#724a36', 0.2, iris='#3e2416', bald=1, hero=1, pores=0.8, rough=0.03, tuck=0.6, eyes=(0.20, -0.42), wide=1.2, adj=dict(width=0.7, jaw=0.6, skullh=-0.8, depth=0.4, neckw=0.6)),
    'trinity':  who('#c99a86', 0.0, True, iris='#5c7080', hero=1, tuck=0.5, even=0.5, calm=0.3, relief=0.7, pores=0.85, eyes=(0.25, -0.40), wide=1.3, socket=0.4, lash=1.15, adj=dict(tilt=0.3, cheekb=0.3)),
    'smith':    who('#c0927c', 0.3, iris='#6c7a68', hero=1, tuck=0.4, margin=0.0, eyes=(0.20, -0.41), wide=1.2, adj=dict(skullh=-0.5)),
    'cypher':   who('#bc8a72', 0.35, iris='#4c3020', hero=1, ownhair='fringe', tuck=0.1, eyes=(0.22, -0.42), wide=1.2),
    'oracle':   who('#7a503c', 0.5, True, iris='#442a1c', hero=1, greyhair=1, mouthrest=0.7, eyes=(0.19, -0.41), wide=1.2, adj=dict(width=0.4, cheek=0.5, jowl=0.5, dblchin=0.5)),
    'tank':     who('#96684c', 0.05, iris='#42281a', hero=1, eyes=(0.21, -0.42), wide=1.2, adj=dict(corner=0.4)),
}


def ids():
    p = os.path.join(HERE, 'photo', 'ids.npz')
    return dict(np.load(p)) if os.path.exists(p) else {}


def save_ids():
    d = ids()
    for n in CAST:
        if os.path.exists(f'{FITS}/{n}.npz'):
            r = fit(n); d[n] = r['identity'].astype(np.float32); d[n + '.rest'] = r['expression'][0].astype(np.float32)
    np.savez_compressed(os.path.join(HERE, 'photo', 'ids.npz'), **d)


def ready(name):
    """Whether this head has been fitted and its maps baked."""
    return name in CAST and name in ids() and os.path.exists(f'{OUT}/face/{name}.webp')


def coef(name):
    c = ids()[name].astype(float); H = gnm.head()
    c[170:] = np.clip(c[170:], -2, 2)  # eyes and teeth are poorly seen
    o = CAST[name]; c = c * o.get('gain', 1.0)
    if o.get('adj'):  # small touches through the same measures the statistical heads use
        import shape
        names, Jm, sd = shape.face_jac(); rows = [names.index(k) for k in o['adj']]
        A = Jm[rows] / sd[rows, None]; y = np.array(list(o['adj'].values()), float) * shape.ADJ
        c[:shape.NF] += np.linalg.solve(A.T @ A + 0.15 * np.eye(shape.NF), A.T @ y)
    return c


def widen_eyes(V, J, k=1.0):
    """The model's opening stops short of the inner corner. Draw the corners apart along the eyeball."""
    H = gnm.head(); T = H.V; D = np.zeros_like(T); skinm = H.g('skin')
    for sg, j in ((1, 2), (-1, 3)):
        u, l = lids.margins(sg); a, b = T[u[0]], T[u[-1]]
        mid = (a[0] + b[0]) / 2; hw = abs(b[0] - a[0]) / 2
        f = np.clip(sg * (T[:, 0] - mid) / hw, -1.3, 1.3)
        r = (T - [mid, a[1], H.J[j][2] + 0.012]) / [0.022, 0.012, 0.03]
        w = np.exp(-(r ** 2).sum(1)) * (sg * T[:, 0] > 0) * skinm
        dx = sg * np.where(f < 0, f * 0.004, f * 0.002) * w * k
        d = np.zeros_like(T); d[:, 0] = dx
        P = V + d - J[j]; r0 = np.linalg.norm(V - J[j], axis=1); r1 = np.linalg.norm(P, axis=1)
        d -= norm(P) * ((r1 - r0) * ss(0.022, 0.016, r0))[:, None]
        D += d
    return V + D


def head_shape(name):
    """Neutral head of one person, centred on the template."""
    import people
    H = gnm.head(); o = CAST[name]; c = coef(name)
    # the set of the lids in the portrait belongs to the person; the neutral model holds them wider
    ex = ids().get(name + '.rest', np.zeros(len(H.enames))).astype(float)
    ex[:200] *= o.get('lidrest', 0.8); ex[200:350] *= o.get('mouthrest', 0.4); ex[350:] = 0
    V = H.shape(c, ex); J = H.joints(c)
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    if o.get('post'): V, J = o['post'](V, J)
    if o.get('calm'): V = people.calm(V, o['calm'])
    if o.get('tuck', 0.3): V = people.tuck(V, o.get('tuck', 0.3))
    V = widen_eyes(V, J, o.get('wide', 1.2))
    V = lids.socket(V, J, o.get('socket', 0.25))
    if o.get('rest'): V = V + gnm.xr().xr(o['rest'])
    # keep this person's own opening, held inside what reads well
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    top, bot = o.get('eyes') or (np.clip(own[2] + 0.07, 0.19, 0.27), np.clip(own[3] + 0.02, -0.43, -0.38))
    V = lids.fit_opening(V, J, top, bot)
    return V, J


# ------------------------------------------------------------------ blending
def own_light(V):
    """Occlusion of this head per vertex: close and broad."""
    H = gnm.head(); A = faces.head_adj(); ST = H.T[H.faces(H.g('skin'))]
    T = np.concatenate([ST, H.T[H.faces(H.g('eye_exteriors'))]])
    Nn = vnormals(V, ST); idx = np.where(H.g('skin'))[0]
    ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, T, 48, 0.03, 768, 0.0008)
    wide, _ = skin.sky_light(V[idx], Nn[idx], V, T, 96, 512)
    w = np.ones(len(V)); w[idx] = wide
    return smooth(ao, A, 1), smooth(w, A, 2)


def flow_align(ref, img, w, n):
    """Shift `img` a little so its detail meets `ref` where both are seen."""
    s = 1024
    def prep(a):
        l = np.log(L(up(a, s)) + 0.01); l = l - blur(l, 12)
        return (np.clip(l * 3 + 0.5, 0, 1) * 255).astype(np.uint8)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    fl = dis.calc(prep(ref), prep(img), None)
    ww = up(w, s)
    fl = np.clip(fl, -8, 8)
    fl = np.stack([mblur(fl[..., i], ww, 10) for i in range(2)], -1) * np.clip(blur(ww, 10) * 2, 0, 1)[..., None]
    fl = up(fl, n) * (n / s)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    return cv2.remap(f32(img), xx + fl[..., 0], yy + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def blend(views, n):
    g = G(n); k = n / 1024
    ref = views[0]
    logs = [np.log(np.maximum(v['d'], 2e-3)) for v in views]
    W = [v['conf'] for v in views]
    # the front view leads over the middle of the face
    front = f32(ss(0.06, 0.10, g['P'][..., 2]) * (1 - ss(0.035, 0.065, np.abs(g['P'][..., 0]))))
    for i in range(1, len(views)):
        both = np.minimum(W[0], W[i]) * g['plain']
        sel = both > 0.5
        if sel.sum() > 500:
            logs[i] = logs[i] + np.median(logs[0][sel] - logs[i][sel], 0)
            # and locally, so no seam shows where one view hands over to the other
            ov = np.minimum(W[0], W[i])
            d = mblur(logs[0] - logs[i], ov, 40 * k) * np.clip(blur(ov, 40 * k) * 3, 0, 1)[..., None]
            logs[i] = logs[i] + np.clip(d, -0.3, 0.3)
        logs[i] = flow_align(np.exp(logs[0]), np.exp(logs[i]), np.minimum(W[0], W[i]), n)
        logs[i] = np.log(np.maximum(logs[i], 2e-3))
    cover = np.max(W, 0)
    # broad colour mixes softly; detail comes from the single best view
    soft = [w * (1 + 1.5 * front if i == 0 else 1) for i, w in enumerate(W)]
    lead = (1 + 3 * front) * (1 + 2 * f32(ss(0.4, 0.7, ref['cos'])) if ref.get('z') else 1)
    hard = [w * (np.clip(v['cos'], 0, 1) ** 4) * (lead if i == 0 else 1) for i, (w, v) in enumerate(zip(W, views))]
    hard = [blur(h, 6 * k) ** 3 for h in hard]
    lo = np.zeros_like(logs[0]); hi = np.zeros_like(logs[0])
    ts = sum(soft) + 1e-6; th = sum(hard) + 1e-12
    for l, w, s_, h_ in zip(logs, W, soft, hard):
        b = mblur(l, w, 8 * k)
        lo += b * (s_ / ts)[..., None]; hi += (l - b) * (h_ / th)[..., None]
    return lo + hi, f32(cover)


# ------------------------------------------------------------------ completion and maps
@functools.lru_cache(None)
def donor(n=N):
    """Donor maps prepared for reuse: relative colour, fine relief, age lines, roughness."""
    def make():
        g = G(n); k = n / 1024; M = vit.head_maps(n)
        out = {}
        ok = f32(g['cov'] * g['ext'] * ss(0.012, 0.004, M['d']))
        ref = g['plain'] > 0.5
        for key in ('light', 'dark'):
            l = np.log(np.maximum(M[key], 1e-3)); out[key] = f32(np.clip(l - np.median(l[ref], 0), -1.2, 0.8))
        h = M['h']; fine = h - mblur(h, ok, 4 * k)
        sd = np.sqrt(mblur(fine * fine, ok, 24 * k)) + 1e-4
        med = np.median(sd[ref])
        out['fine'] = f32(np.tanh(fine / np.maximum(sd, med * 0.7) / 2.5) * 2.5 * np.clip(sd / med, 0.5, 1.3))
        a = M['age'] - 0.5; out['age'] = f32(np.clip((a - mblur(a, ok, 16 * k)) / 0.06, -2, 2))
        r = M['rough']; out['rough'] = f32(np.clip(r - np.median(r[ref]), -0.2, 0.2))
        out['ok'] = ok
        return out
    return cached(f'pdonor1_{n}', make)


@functools.lru_cache(None)
def _vmap(n):
    """Texels of each head vertex, for moving fields between UV and mesh."""
    from scipy import sparse
    m = skin.hmap(n); H = gnm.head(); tri = m.ST[m.tid]
    rows = np.repeat(np.arange(len(tri)), 3)
    S = sparse.coo_matrix((m.b.ravel(), (tri.ravel(), rows)), shape=(len(H.V), len(tri))).tocsr()
    return S


def to_v(a, w, n):
    m = skin.hmap(n); S = _vmap(n); a = f32(a)[m.cov].reshape(-1, a.shape[-1] if a.ndim == 3 else 1); w = f32(w)[m.cov]
    den = S @ w; return (S @ (a * w[:, None])) / np.maximum(den, 1e-6)[:, None], den


def spread(a, w, n, k=30.0, pull=0.002):
    """Carry a field smoothly over the whole head from where it is known, across UV seams."""
    v, den = to_v(a, w, n); _, full = to_v(w, np.ones_like(w), n)
    ww = np.clip(den / np.maximum(full, 1e-6), 0, 1)
    H = gnm.head(); ww = ww * H.g('skin_exterior')
    out = vit.solve(lids.adj(), v * (ww / (ww + pull))[:, None], ww + pull, k)
    return bake(out, n)


def mirror_fill(l, w, n):
    """Borrow from the other side of the head where one side was not seen."""
    ml, mw = l[:, ::-1], w[:, ::-1]
    k = np.clip((mw - w) * 1.5, 0, 1)
    return l * (1 - k[..., None]) + ml * k[..., None], np.maximum(w, mw * 0.9)


def own_hair(kind, l, trust, n):
    """Short hair kept from the portrait, and the band that carries it on round the back of the head."""
    g = G(n); k = n / 1024; P = g['P']; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02); ths = np.arctan2(P[..., 0], z - 0.02)
    clear = 1 - np.clip(blur(g['ears'], 2 * k) * 2, 0, 1)
    hz = f32(ss(-0.03, -0.012, g['hairline']) * ss(0.014, 0.022, g['dedge']) * (1 - np.clip(g['browz'] * 2.5, 0, 1)) * clear * g['ext'])
    if kind == 'fringe': hz = hz * f32(ss(0.6, 0.8, th))
    lb = mblur(L(l), trust, 2 * k)
    cand = (hz > 0.5) & (trust > 0.6) & (lb < -0.6)
    if cand.sum() < 200: cand = (hz > 0.5) & (lb < -0.3)
    deepc = np.percentile(lb[cand], 40)
    hseen = f32(ss(0.15 * -deepc + 0.05, 0.6 * -deepc, -lb) * hz)
    core = (hseen > 0.9) & (trust > 0.6)
    hcol = np.maximum(np.median(l[core & (lb < deepc + 0.2)], 0), -2.4).astype(np.float32)
    # strands drawn in a cylinder around the head, running down and back
    rng = np.random.default_rng(9); CW, CH = 4096, 1024
    nz = rng.standard_normal((CH, CW)).astype(np.float32)
    st = ndimage.gaussian_filter(nz, (7, 1.0), mode='wrap'); st /= st.std()
    st2 = ndimage.gaussian_filter(rng.standard_normal((CH, CW)).astype(np.float32), (5, 1.2), mode='wrap'); st2 /= st2.std()
    mo = ndimage.gaussian_filter(rng.standard_normal((CH // 8, CW // 8)).astype(np.float32), 3, mode='wrap'); mo /= mo.std()
    mo = cv2.resize(mo, (CW, CH), interpolation=cv2.INTER_CUBIC)
    u = f32((ths / (2 * np.pi) + 1.0) % 1.0 * CW); v = f32((0.42 - y) / 0.2 * CH)
    skew = f32(np.sin(ths) * 300 + v * 0.4)
    rd = lambda im, uu: cv2.remap(im, np.mod(uu, CW - 1).astype(np.float32), np.clip(v, 0, CH - 1), cv2.INTER_LINEAR)
    tex = (0.6 * rd(st, u) + 0.6 * rd(st2, u + skew), rd(mo, u))
    wob = tex[1] * 0.0012 + tex[0] * 0.0015
    # measure the band where it was last seen
    bins = np.linspace(0.8, 2.4, 17); last = None
    for b in bins:
        s = core & (np.abs(th - b) < 0.06)
        if s.sum() > 600 * k * k: last = (b, np.percentile(y[s], 4), np.percentile(y[s], 98))
    b0, lo0, hi0 = last or (1.4, 0.30, 0.36)
    back = f32(ss(b0, 2.6, th))
    bottom = lerp(lo0, np.minimum(lo0, 0.245), back ** 0.8)
    bottom = np.minimum(bottom, lerp(lo0, y - g['hairline'] + 0.008, f32(ss(b0, b0 + 0.5, th))))
    fillm = f32(ss(-0.006, 0.012, y - bottom + wob))
    if kind == 'fringe':
        # follow the top of the seen band, then carry its highest reach round the back
        tops = []
        for b in bins:
            s = (hseen > 0.5) & (trust > 0.5) & (np.abs(th - b) < 0.06)
            tops.append(np.percentile(y[s], 97) if s.sum() > 400 * k * k and b <= b0 else np.nan)
        tops = np.array(tops); okb = np.isfinite(tops)
        if okb.any():
            reach = np.nanmax(tops) - 0.006; tops = np.where(bins > b0, reach - 0.014 * ss(b0, 2.6, bins), np.interp(bins, bins[okb], tops[okb]))
            tops = ndimage.gaussian_filter1d(tops, 1.0, mode='nearest')
        else: tops = np.full(len(bins), hi0)
        top = np.interp(th, bins, tops)
        fillm = fillm * f32(ss(0.008, -0.012, y - top + wob * 1.5)) * f32(ss(b0 - 0.4, b0 - 0.1, th))
    return hz, f32(fillm * clear * g['ext']), hseen, hcol, tex, f32(ss(b0 - 0.25, b0, th))


def build_maps(name, n=N):
    o = CAST[name]; g = G(n); k = n / 1024; Dn = donor(n); fem = o['fem']
    r = fit(name); V, J = head_shape(name)
    ao_v, wide_v = cached(f'pao1_{name}_{zlib.crc32(V[::50].round(5).tobytes())}', lambda: own_light(V))
    ao, wide = bake(ao_v, n), bake(wide_v, n)
    def seen():
        views = []
        for i, f in enumerate(r['files']):
            img = load_img(f'{PORTRAITS}/{name}/{f}')
            zf = f'{PORTRAITS}/{name}/' + ('zoom.jpg' if i == 0 else f'zoom_{f}')
            fine = zoom.enlarge(img, load_img(zf), 2, o.get('zoom', 0.6)) if os.path.exists(zf) and n >= 2048 else None
            v = project(r, i, img, n, fine); v['d'] = delight(v, wide, n, o.get('delight', 0.8)); v['z'] = fine is not None; views.append(v)
        return blend(views, n)
    zs = [os.path.getsize(f'{PORTRAITS}/{name}/{f}') for f in sorted(os.listdir(f'{PORTRAITS}/{name}')) if f.startswith('zoom')]
    key = zlib.crc32(r['cam'][:, ::97].tobytes() + repr((o.get('delight', 0.8), o.get('zoom', 0.6), zs, [os.path.getsize(f'{PORTRAITS}/{name}/{f}') for f in r['files']])).encode())
    l, w = cached(f'pseen2_{name}_{n}_{key}', seen)
    nv = len(r['files'])
    P = g['P']; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    ext = g['ext']; dedge = g['dedge']
    ref = (g['plain'] > 0.5) & (w > 0.7)
    l = l - np.median(l[ref], 0)

    tone = lin(hexc(o['tone'])); deep = float(ss(0.62, 0.38, hexc(o['tone']).mean()))
    don = lerp(Dn['light'], Dn['dark'], deep)

    # ---- where the photo may be trusted
    th = np.arctan2(x, z - 0.02)
    ownh = o.get('ownhair')
    if o.get('bald') or ownh: scalp_ok = np.ones_like(w)
    else:
        margin = o.get('margin', 0.008)
        scalp_ok = f32(ss(margin, margin + 0.012, -g['hairline'] - 0.012 * ss(0.5, 0.9, th)))
        # hair straying below the usual line: darker or greyer than the skin
        lb = mblur(l, w, 3 * k); ll = L(lb); sat = lb[..., 0] - lb[..., 2]
        dark = np.maximum(ss(-0.3, -0.6, ll), ss(-0.12, -0.25, sat) * ss(-0.05, -0.2, ll))
        if o.get('greyhair'): dark = np.maximum(dark, ss(-0.1, -0.2, sat))
        near = np.clip(ss(-0.05, -0.03, g['hairline']) + ss(0.75, 0.95, th), 0, 1) * (1 - np.clip(g['browz'] * 2, 0, 1)) * ss(0.008, 0.015, dedge)
        if o.get('beard'): near = near * (1 - np.clip(g['z_jaw'] * 1.5, 0, 1))
        stray = up(ndimage.maximum_filter(up(dark * near, 512), 7), n)
        scalp_ok = scalp_ok * (1 - np.clip(blur(stray, 6 * k) * 1.5, 0, 1))
    keep = o.get('keep', 0.0)
    rimd, above, along = g['rimd'], g['above'], g['along']
    trust = w * np.maximum(scalp_ok, keep) * f32(ss(-0.0004, 0.0008, rimd))
    # the underside of the jaw and the neck are poorly seen and often shaded
    trust = trust * f32(ss(0.15, 0.185, y))
    trust = trust * (1 - 0.7 * np.clip(g['ears'], 0, 1) * o.get('earfix', 0.6))
    l, trust = mirror_fill(l, trust, n) if nv < 3 or ownh else (l, trust)
    hz = np.zeros_like(w)
    if ownh:
        hz, hfill, hseen, hcol, htex, hand = own_hair(ownh, l, trust, n)
        trust = trust * (1 - hand * np.clip(blur(np.maximum(hfill, hz), 4 * k), 0, 1))

    # ---- tame what is left of the lighting
    lum = L(l)[..., None]; chroma = l - lum
    # in the brow zone only the hair itself is spared
    bz = np.clip(g['browz'] * 1.5, 0, 1)
    bdark = f32(ss(0.1, 0.35, -mblur(lum[..., 0], w, 1.5 * k)))
    bdark = np.maximum(bdark, blur(bdark, 2 * k))
    eyez = f32(np.exp(-(np.maximum(rimd, 0) / 0.007) ** 2))
    feat = f32(np.clip(bz * bdark + g['lipz'] + eyez + g['nostril'], 0, 1))
    if o.get('beard'): feat = np.maximum(feat, f32(np.clip(g['z_jaw'] * 1.3, 0, 1)))
    if ownh: feat = np.maximum(feat, hseen)
    feat3 = feat[..., None]
    low = f32(ss(0.215, 0.19, y) * ss(0.135, 0.115, z))[..., None]  # under the jaw
    low = np.maximum(low, f32(ss(0.2, 0.175, y))[..., None])
    # how far inside the outer edge of what was seen: broad tones hand over gently there
    outer = f32(w * np.maximum(scalp_ok, keep) * ss(0.15, 0.185, y))
    outer = np.maximum(outer, f32(ss(0.02, 0.012, dedge)))
    outer = np.maximum(outer, f32(ss(0.012, 0.006, g['dmouth']) * (z > 0.1)))
    inside_d = spread(outer, np.ones_like(w), n, 60)
    edge = f32(ss(0.97, 0.6, inside_d))[..., None] * (1 - feat3)
    base_w = f32(ss(0.3, 0.8, trust) * (1 - feat))
    broad = spread(lum[..., 0], base_w, n, 40)[..., None]
    fore = f32(ss(0.325, 0.345, y))[..., None]
    flat = np.maximum(np.maximum(o.get('flat', 0.4), 0.9 * low), 0.75 * fore)
    lum2 = lum - broad * flat * (1 - 0.6 * feat3)
    # what is left of the shade under the jaw
    mid = spread(lum2[..., 0], base_w, n, 6)[..., None]
    lum2 = lum2 - np.minimum(mid, 0) * 0.8 * low
    # shade pooled in the sockets and under the eyes doubles up with the light of the scene
    sock = f32(np.clip(g['z_socket'] * 1.3 + g['z_under'] + g['z_inner'], 0, 1) * (1 - bz * bdark))
    sw_ = f32(ss(0.3, 0.8, trust) * (1 - bz * bdark))
    smid = spread(lum2[..., 0], sw_, n, 5)[..., None]
    lum2 = lum2 - np.minimum(smid, 0) * (o.get('lift', 0.45) * sock * f32(ss(0.001, 0.004, rimd)))[..., None]
    # shine left in the photo: brighter and greyer than its surroundings
    lw = np.maximum(base_w, 0.02)
    lref = mblur(lum2[..., 0], np.maximum(lw, feat * 0.5), 10 * k)
    sat = chroma[..., 0] - chroma[..., 2]
    sref = mblur(sat, lw, 10 * k)
    shine = f32(ss(0.03, 0.15, lum2[..., 0] - lref) * ss(0.0, 0.08, sref - sat)) * (1 - bz * bdark) * f32(ss(0.4, 0.8, trust))
    shine = blur(shine, 1.0 * k)
    lum2 = lum2 - (np.maximum(lum2[..., 0] - lref, 0) * 0.7 * shine)[..., None]
    chroma = chroma + ((mblur(chroma, lw, 10 * k) - chroma) * (0.7 * shine)[..., None])
    if o.get('bald'):  # stray dark marks on the temples and scalp
        tz_ = f32(ss(-0.03, -0.005, g['hairline']) * (1 - bz))
        lm_ = mblur(lum2[..., 0], lw, 6 * k); lw_ = mblur(lum2[..., 0], lw, 30 * k)
        lum2 = lum2 - (np.minimum(lm_ - lw_, 0) * 0.8 * tz_)[..., None]
    con = o.get('contrast', 1.0)
    lum2 = np.where(lum2 < 0, lum2 * (con + 0.3 * feat3) * (1 - 0.6 * low), lum2 * (0.85 * con - 0.3 * fore) * (1 - 0.3 * bz[..., None]))
    lum2 = 2.2 * np.tanh(lum2 / 2.2)
    if ownh: lum2 = lerp(lum2, np.maximum(lum, -2.4) * 0.95, hseen[..., None])
    chroma = 0.5 * np.tanh(chroma * o.get('chroma', 1.15) / 0.5)
    cbroad = spread(chroma, base_w, n, 40)
    chroma = chroma - cbroad * np.maximum(0.15, 0.7 * np.maximum(low, fore)) * (1 - 0.6 * feat3)
    if ownh: chroma = lerp(chroma, np.clip(l - lum, -0.6, 0.6), hseen[..., None])
    # hold the finest grain to what real skin shows; generated portraits are often over-sharpened
    lmid = mblur(lum2[..., 0], lw, 2.5 * k); lfine = lum2[..., 0] - lmid
    sd = float(np.sqrt(np.mean(lfine[ref] ** 2)))
    gk = float(np.clip(o.get('grain', 0.045 if fem else 0.062) / max(sd, 1e-4), 0.55, 1.0))
    print(f'  {name}: grain {sd:.3f} -> x{gk:.2f}', flush=True)
    # single dark flecks stand out on skin; hold them in
    cap = 0.16 if fem else 0.22
    lfine = lerp(cap * np.tanh(lfine * gk / cap), lfine, feat)
    lum2 = (lmid + lfine)[..., None]
    cmid = mblur(chroma, lw, 3 * k); chroma = cmid + (chroma - cmid) * 0.8
    l = lum2 + chroma

    # ---- fill in from the donor
    dlo = mblur(don, Dn['ok'], 6 * k); dhi = don - dlo
    # the donor's stubble stays out where it does not belong
    dclean = (1 - 0.85 * np.clip(g['z_jaw'] * 1.4, 0, 1))[..., None] if fem or o.get('clean') else 1.0
    dlo = dlo * dclean * 0.6
    # the donor carries shade of its own under the jaw; keep only a hint of its broad tones
    lim = lerp(0.2, 0.04, f32(ss(0.25, 0.215, y)))[..., None] + 0.3 * np.clip(g['ears'], 0, 1)[..., None]
    dlo = lim * np.tanh(dlo / lim)
    dhi = 0.14 * np.tanh(dhi / 0.14)
    # and so does the seam between its tiles on the neck
    dseam = f32(ss(0.17, 0.215, y - 0.4 * np.minimum(z, 0.05) + 0.02))[..., None]
    dlo = dlo * dseam; dhi = dhi * (0.5 + 0.5 * dseam)
    # carry the photo's broad tones out past its edge, letting them die away slowly
    resid = spread(l - dlo, base_w * (1 - 0.8 * low[..., 0]), n, 12, 0.0005)
    resid = resid * f32(ss(0.05, 0.6, spread(outer, np.ones_like(w), n, 400)))[..., None]
    resid = 0.3 * np.tanh(resid / 0.3)
    # near the features, unseen skin takes the colour of what lies beside it
    nearw = f32(ss(0.4, 0.8, trust))
    beside = fill(mblur(l, nearw, 3 * k), nearw)
    nearf = f32(np.maximum(ss(0.012, 0.004, rimd), ss(0.012, 0.005, g['dmouth']) * (z > 0.09)))[..., None]
    comp = dlo + dhi * 1.0 + resid
    comp = lerp(comp, beside + dhi * 0.3, nearf)
    if ownh:
        hairc = hcol[None, None] * 1.1 + (0.16 * htex[0] + 0.06 * htex[1])[..., None]
        comp = lerp(comp, hairc, np.clip(hfill * (1.0 + 0.1 * htex[0]), 0, 1)[..., None])
    t = blur(f32(ss(0.15, 0.75, trust)), 2.5 * k)[..., None]
    t = lerp(t, blur(f32(ss(0.1, 0.6, trust)), 0.8 * k)[..., None], nearf)
    # near the edge only the photo's detail is kept, so no step shows
    lw2 = np.maximum(t[..., 0], 0.02)
    llo = mblur(l, lw2, 10 * k); clo = mblur(comp, lw2, 10 * k)
    l = l - (llo - clo) * edge * (1 - (hz[..., None] if ownh else 0))
    t = t * lerp(1.0, f32(ss(0.45, 0.8, inside_d)), 0.7 * (1 - (hz if ownh else 0)))[..., None]
    alb = comp * (1 - t) + l * t
    # restore some of the crispness resampling took
    alb = alb + np.clip(alb - blur(alb, 1.5 * k), -0.2, 0.2) * (0.1 + 0.3 * feat3) * t

    # ---- the inner lips, hidden while the mouth is shut, take the colour of the lips beside them
    lips = g['lips']
    facing = g['N'][..., 2]
    lipc = (lips > 0.8) & (t[..., 0] > 0.7) & (facing > 0.75)
    if lipc.sum() > 100:
        lc = np.median(alb[lipc], 0).astype(np.float32)
        inner = f32(ss(0.75, 0.35, facing) * ss(0.012, 0.008, g['dmouth']) * (z > 0.1) * ss(0.024, 0.017, x))
        inner = blur(np.maximum(inner, f32(lips * (1 - t[..., 0]) * ss(0.022, 0.016, x))), 1.5 * k)
        loc = fill(mblur(alb, f32(lipc), 6 * k), f32(lipc))
        loc = lerp(np.broadcast_to(lc, loc.shape), loc, 0.6)
        wetl = loc * np.array([1.0, 1.1, 1.05], np.float32) - 0.1 - 0.3 * f32(ss(0.3, -0.3, facing))[..., None]
        alb = lerp(alb, wetl + (lip_creases(n) * 0.12)[..., None], inner[..., None])
    else: inner = np.zeros_like(lips)

    # ---- brows and any beard in the photo
    lum = L(alb)
    around = spread(lum, base_w, n, 60)
    brow = f32(ss(0.15 - 0.07 * deep, 0.75 - 0.3 * deep, around - lum) * np.clip(g['browz'] * 1.5, 0, 1) * ss(0.004, 0.009, rimd))
    brow = np.clip(brow * o.get('browk', 1.2), 0, 1)
    if o.get('browlift'): alb = alb + ((around - lum).clip(0) * o['browlift'] * np.clip(blur(brow, k) * 1.5, 0, 1))[..., None]
    hairm = brow.copy()
    if o.get('beard'):
        hairm = np.maximum(hairm, f32(ss(0.2, 1.0, around - lum) * np.clip(g['z_jaw'] * 1.5 + g['z_mouth'], 0, 1) * (1 - g['lips'])))
    if keep: hairm = np.maximum(hairm, f32(ss(0.2, 0.9, -lum) * (1 - scalp_ok)))
    if ownh: hairm = np.maximum(hairm, f32(ss(0.3, 0.6 * -float(L(hcol)) + 0.3, -blur(lum, k)) * hz))

    # ---- relief
    lum = L(alb)
    nost = np.clip(blur(np.maximum(g['nostril'], g['inside']), 5 * k) * 4, 0, 1)
    calm = f32((1 - 0.9 * np.clip(blur(hairm, 3 * k) * 2, 0, 1)) * ss(0.0015, 0.005, rimd) * (1 - nost) * (1 - np.clip(g['lipz'] * 1.2, 0, 1)))
    cw = np.maximum(calm, 0.02)
    b0 = lum; b1 = mblur(lum, cw, 0.7 * k); b2 = mblur(lum, cw, 2.5 * k); b3 = mblur(lum, cw, 9 * k)
    rel = o.get('relief', 1.0); age = o['age']
    # creases are thin dark lines; round blotches of pigment are not relief
    lines = coherence(b1 - b3, 4 * k)
    seen_k = t[..., 0] * (1 - 0.7 * edge[..., 0]) * (1 - 0.8 * low[..., 0])
    h_fine_p = np.tanh((b0 - b2) / 0.10) * 0.22
    h_mid_p = np.tanh((b1 - b3) / 0.14) * (0.12 + 0.4 * lines) * (0.6 + 0.8 * age)
    h_photo = (h_fine_p + h_mid_p) * calm * rel * seen_k * (1 - 0.4 * g['z_nose'])
    pz = g['porez'] * (0.6 if fem else 1.0) * o.get('pores', 1.0)
    h_fine = Dn['fine'] * (0.35 + 0.65 * pz) * Dn['ok'] * f32(ss(0.002, 0.007, rimd)) * (1 - 0.6 * hairm) * (0.5 + 0.5 * dseam[..., 0])
    h_fine = h_fine * (1 - np.clip(g['lipz'], 0, 1)) * (1 - nost)
    # the donor's lines are coarse; borrow a little of them where age shows first
    az_ = np.clip(skin.blob(P, [0.052, 0.298, 0.10], [0.012, 0.012, 0.05]) + 0.7 * skin.blob(P, [0.03, 0.25, 0.12], [0.010, 0.022, 0.05]) + 0.5 * skin.blob(P, [0.03, 0.287, 0.11], [0.015, 0.006, 0.05]), 0, 1)
    h_age = np.tanh(Dn['age'] / 1.5) * 1.5 * age * 0.45 * f32(az_) * f32(ss(0.003, 0.008, rimd)) * (1 - g['lipz']) * (1 - nost) * Dn['ok']
    # lips: their own creases from the photo, and drawn ones where it saw nothing
    lwm = f32(lips > 0.3)
    lrel = np.tanh((lum - mblur(lum, np.maximum(lwm, 0.02), 3 * k)) / 0.15) * 0.3 * (1 - inner)
    h_lip = (lrel + lip_creases(n) * (0.18 + 0.2 * inner)) * blur(lips, k)
    hgt = h_photo + h_fine * 0.15 + h_age + h_lip
    neck = f32(ss(0.0, 0.04, g['dneck']))
    hgt = hgt * neck * ext
    nrm = height_to_normal(hgt.astype(float), 1.0 * k)
    cav = np.clip(1 + np.minimum(hgt - blur(hgt, 3 * k), 0) * 0.6 + np.minimum(h_fine, 0) * 0.06, 0.35, 1)

    # ---- colour
    alb = alb + (h_fine * 0.012 * (0.4 + 0.6 * pz))[..., None] + (np.minimum(h_age, 0) * 0.05)[..., None]
    # the zones of colour every face has: blood in cheeks, nose and ears, a warmer forehead, a cooler jaw
    rich = o.get('rich', 1.0) * (1 - 0.5 * deep)
    red = np.clip(0.8 * g['z_cheek'] + 0.5 * g['z_nose'] + 0.8 * g['z_ear'] + 0.3 * g['z_chin'] + 0.3 * g['z_lid'], 0, 1) * (1 - hairm) * (1 - lips)
    alb = alb + (red * rich)[..., None] * np.array([0.025, -0.045, -0.04], np.float32)
    alb = alb + (g['z_fore'] * rich)[..., None] * np.array([0.01, 0.0, -0.05], np.float32)
    if not fem and not o.get('clean'):
        alb = alb + (g['z_jaw'] * rich * (1 - lips))[..., None] * np.array([-0.06, -0.04, -0.01], np.float32)
    col = tone * np.exp(alb)
    # lash line, waterline, inner corner, all measured from the edge of the opening one sees
    span = f32(ss(0.06, 0.22, along) * ss(1.0, 0.93, along))
    up_, lo_ = f32(ss(0.4, 0.6, above)), f32(ss(0.6, 0.4, above))
    lash = f32(ss(0.0016, 0.0003, rimd)) * up_ * span * ext
    lash2 = np.exp(-((rimd - 0.0011) / 0.0006) ** 2) * lo_ * f32(ss(0.25, 0.45, along) * ss(1.0, 0.9, along)) * ext
    dark = tone * np.array([0.10, 0.07, 0.065], np.float32)
    lk = np.clip((0.7 if fem else 0.5) * o.get('liner', 1.0) * lash + 0.15 * lash2, 0, 1)[..., None]
    col = np.minimum(col, col * (1 - lk) + dark * lk)
    wet = lerp(tone, lin([0.72, 0.40, 0.38]) * (0.45 + 1.3 * L(tone)), 0.55)
    water = (f32(ss(0.0007, -0.0001, rimd)) * lo_ * 0.5)[..., None]
    col = col * (1 - water) + wet * water
    car = (f32(ss(0.16, 0.04, along) * ss(0.0025, 0.0005, rimd)) * 0.6)[..., None]
    col = col * (1 - car) + wet * 0.8 * car
    col = lerp(col, wet * 0.45, (g['socket'] * 0.9)[..., None])
    col = lerp(col, lin([0.30, 0.10, 0.09]), g['sock'][..., None])
    # inside the nostrils
    nz_ = f32(ss(0.018, 0.013, x) * ss(0.0025, 0.005, x) * ss(0.25, 0.255, y) * ss(0.272, 0.266, y) * ss(0.115, 0.122, z))
    nasal = f32(np.maximum(g['inside'] * (1 - g['sock']) * (1 - g['socket']) * (z > 0.1), np.maximum(ss(0.0018, 0.0, g['dnost']) * 0.7, nz_ * ss(0.88, 0.6, ao))))
    nasal = np.clip(blur(nasal, 2 * k) * 1.1, 0, 1)
    col = lerp(col, tone * np.array([0.24, 0.12, 0.10], np.float32), (nasal * 0.85)[..., None])
    col = lerp(np.broadcast_to(tone, col.shape), col, f32(ss(0.0, 0.035, g['dneck']))[..., None])

    # ---- occlusion, roughness
    occ = np.clip(1 - (1 - wide) * 1.8, 0.25, 1) * np.clip(ao, 0, 1) ** 0.6
    # the sockets keep less of it: the photo has some, and eyes should read
    occ = lerp(occ, 1 - (1 - occ) * 0.7, f32(np.clip(g['z_socket'] + g['z_under'], 0, 1)) * o.get('open', 0.8))
    occ = lerp(occ, 0.3, nasal * 0.8)
    occ = lerp(occ, 0.25, g['sock']); occ = lerp(0.85, occ, neck)
    tz = np.clip(0.9 * g['z_nose'] + 0.6 * skin.blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * g['z_fore'] + 0.45 * g['z_chin'] + 0.4 * skin.blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]) + 0.3 * skin.blob(P, [0, 0.247, 0.13], [0.012, 0.005, 0.03]), 0, 1)
    # uneven oil, taken from the photo's own mottling and from where it shone
    mott = np.tanh((b2 - b3) / 0.1)
    shone = np.clip(blur(shine, 6 * k) * 4, 0, 1)
    rough = 0.54 - 0.13 * tz - 0.16 * lips - 0.1 * inner + 0.03 * g['z_under'] + Dn['rough'] * 0.3 * Dn['ok'] * (1 - lips) + 0.025 * mott * calm - 0.04 * shone * calm + 0.03 * h_fine + o.get('rough', 0)
    rough = rough + (1 - cav) * 0.3 + 0.2 * hairm
    if o.get('bald'): rough = rough - 0.03 * f32(ss(-0.005, 0.02, g['hairline']))
    rough = lerp(rough, 0.2, np.maximum(f32(ss(0.0012, 0.0003, rimd)) * lo_ * 0.9, g['socket']))
    rough = lerp(rough, 0.8, nasal)
    rough = lerp(0.56, rough, neck)
    return dict(alb=srgb(col), nrm=f32(nrm), cav=f32(cav), ao=f32(occ), rough=f32(np.clip(rough, 0.15, 1)), hair=f32(hairm), tone=o['tone'], V=V, J=J, trust=t[..., 0])


def coherence(a, s):
    """0..1: how far the detail in `a` runs in lines rather than blotches."""
    gx = cv2.Sobel(f32(a), cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(f32(a), cv2.CV_32F, 0, 1, ksize=3)
    xx, yy, xy = blur(gx * gx, s), blur(gy * gy, s), blur(gx * gy, s)
    c = np.sqrt((xx - yy) ** 2 + 4 * xy ** 2) / (xx + yy + 1e-8)
    return f32(ss(0.25, 0.7, c))


@functools.lru_cache(None)
def lip_creases(n):
    """Irregular fine creases across the lips, about -1..0."""
    def make():
        g = G(n); P = g['P']; rng = np.random.default_rng(8); out = np.zeros((n, n), np.float32)
        k = np.where((g['lips'] > 0.01) & (g['cov'] > 0)); px, py, pz_ = P[k][:, 0], P[k][:, 1], P[k][:, 2]
        upper = g['ulip'][k] > 0; v = np.zeros(len(px), np.float32)
        xs = np.cumsum(rng.uniform(0.0006, 0.0018, 90)) - 0.03
        for x0 in xs[xs < 0.03]:
            for up_ in (True, False):
                lean = rng.normal(0, 0.2); amp = rng.uniform(0.3, 1.0); c = 0.232 + (0.004 if up_ else -0.004) + rng.normal(0, 0.0015)
                d = px - (x0 + lean * (py - c) + 0.0002 * np.sin(py * 2500 + x0 * 900))
                v -= (upper == up_) * amp * np.exp(-(d / rng.uniform(0.00018, 0.00035)) ** 2) * (0.3 + 0.7 * np.exp(-((py - c) / 0.004) ** 2))
        out[k] = np.maximum(v, -1.2)
        return out
    return cached(f'lipcr1_{n}', make)


def write(name, M=None):
    o = CAST[name]; M = M or build_maps(name)
    hero = o.get('hero'); big = 2048 if hero else 1024
    a = save_img(M['alb'], f'face/{name}.webp', 95 if hero else 92, big)
    b = save_img(np.stack([M['nrm'][..., 0], M['nrm'][..., 1], M['cav']], -1), f'face/{name}_n.webp', 88 if hero else 82, big)
    c = save_img(np.stack([M['ao'], M['rough'], M['hair']], -1), f'face/{name}_m.webp', 90, 1024 if hero else 512)
    print(f'{name}: {(a + b + c) / 1e3:.0f} kB ({a / 1e3:.0f} {b / 1e3:.0f} {c / 1e3:.0f})', flush=True)
    return M


def preview(M, out, n=N):
    m = skin.hmap(n); H = gnm.head()
    TE = H.T[H.faces(H.g('eye_interiors'))]
    def r(tex, y, **kw):
        return render([dict(V=M['V'][m.src], T=m.T, uv=m.uv, tex=tex, **kw), dict(V=M['V'], T=TE, col=(0.8, 0.78, 0.75))], y, center=[0, 0.285, 0.05], extent=0.28, W=512, H=512)
    g3 = lambda a: np.repeat(a[..., None], 3, 2)
    lit = np.clip(0.6 + (M['nrm'][..., 0] - 0.5) * 3 + (M['nrm'][..., 1] - 0.5) * 3, 0, 1)
    rs = lambda a: cv2.resize(f32(a), (512, 512), interpolation=cv2.INTER_AREA)
    save_img(sheet([r(M['alb'], 0), r(M['alb'], 0.7), r(M['alb'], 1.5), r(M['alb'], 2.8), rs(M['alb']), rs(g3(lit)), rs(g3(M['rough'])), rs(g3(M['hair']))], 4), out)


if __name__ == '__main__':
    save_ids()
    names = [a for a in sys.argv[1:] if a in CAST] or [a for a in CAST if os.path.exists(f'{FITS}/{a}.npz')]
    def one(nm):
        M = write(nm)
        if os.environ.get('PREVIEW'): preview(M, f"{os.environ['PREVIEW']}/{nm}.jpg")
    jobs = int(os.environ.get('MX_JOBS', 1))
    if jobs > 1 and len(names) > 1:
        import multiprocessing
        G(N); donor(N); lip_creases(N)
        with multiprocessing.get_context('fork').Pool(jobs) as pool: pool.map(one, names, 1)
    else:
        for nm in names: one(nm)
