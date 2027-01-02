"""Individual faces from portraits of invented people.

Each portrait (a frontal view under even light, optionally with side views) is fitted with GNM Head Prediction
(fitface.py). Here the views are projected into the head's UVs, freed of their lighting, blended and
completed from a donor skin, and turned into albedo, relief, roughness and cavity maps."""
import functools, os, sys, json, zlib
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, skin, lids, faces, vit

PORTRAITS = os.path.join(HERE, '..', 'portraits')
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
    return g


def bake(attr, n=N):
    m = skin.hmap(n); return f32(m.img(m.get(attr, m.ST)))


# ------------------------------------------------------------------ projection
@functools.lru_cache(None)
def fit(name):
    from scipy.spatial.transform import Rotation
    z = np.load(f'{PORTRAITS}/{name}.npz'); r = {k: z[k] for k in z.files}
    H = gnm.head(); J = H.joints(r['identity']); cam = []
    for i in range(len(r['files'])):
        V = H.shape(r['identity'], r['expression'][i]); G = []
        for j, L in enumerate(Rotation.from_rotvec(r['rotations'][i]).as_matrix()):
            M = np.eye(4); M[:3, :3] = L; M[:3, 3] = J[j] - L @ J[j]; G.append(M if H.parent[j] < 0 else G[H.parent[j]] @ M)
        G = np.array(G); cam.append(np.einsum('vj,jik,vk->vi', H.W, G[:, :3, :3], V) + H.W @ G[:, :3, 3] + r['shift'][i])
    r['cam'] = np.array(cam); return r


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


def project(r, i, img, n=N):
    """One view in UV space: colour (linear), confidence, and the view-space normal per texel."""
    H = gnm.head(); m = skin.hmap(n); g = G(n)
    V = r['cam'][i].astype(float); K = r['K'][i].astype(float); h, w = img.shape[:2]
    Q = V @ K.T; px = Q[:, :2] / Q[:, 2:]
    # take up what the fit left between the mesh and the landmarks
    li = r['lmi']; res = r['lm'][i] - r['lmfit'][i]; e = np.linalg.norm(res, axis=1)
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
    src = lin(img)
    col = cv2.remap(src, uvimg[..., 0] - 0.5, uvimg[..., 1] - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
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
sys.path.insert(0, os.path.join(HERE, '..'))
from looks import FACES as CAST


def coef(name):
    c = fit(name)['identity'].astype(float); H = gnm.head()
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
    ex = fit(name)['expression'][0].astype(float)
    ex[:200] *= o.get('lidrest', 0.8); ex[200:350] *= o.get('mouthrest', 0.4); ex[350:] = 0
    V = H.shape(c, ex); J = H.joints(c)
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    if o.get('post'): V, J = o['post'](V, J)
    if o.get('tuck', 0.3): V = people.tuck(V, o.get('tuck', 0.3))
    V = widen_eyes(V, J, o.get('wide', 1.0))
    V = lids.socket(V, J, o.get('socket', 0.25))
    if o.get('rest'): V = V + gnm.xr().xr(o['rest'])
    # keep this person's own opening, held inside what reads well
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    top, bot = o.get('eyes') or (np.clip(own[2], 0.10, 0.24), np.clip(own[3], -0.42, -0.33))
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
    return cv2.remap(f32(img), xx + fl[..., 0], yy + fl[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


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
    hard = [w * (np.clip(v['cos'], 0, 1) ** 4) * (1 + 3 * front if i == 0 else 1) for i, (w, v) in enumerate(zip(W, views))]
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


def build_maps(name, n=N):
    o = CAST[name]; g = G(n); k = n / 1024; Dn = donor(n); fem = o['fem']
    r = fit(name); V, J = head_shape(name)
    ao_v, wide_v = cached(f'pao1_{name}_{zlib.crc32(V[::50].round(5).tobytes())}', lambda: own_light(V))
    ao, wide = bake(ao_v, n), bake(wide_v, n)
    views = []
    for i, f in enumerate(r['files']):
        v = project(r, i, load_img(f'{PORTRAITS}/{f}'), n); v['d'] = delight(v, wide, n, o.get('delight', 0.8)); views.append(v)
    l, w = blend(views, n)
    P = g['P']; x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    ext = g['ext']; dedge = g['dedge']
    ref = (g['plain'] > 0.5) & (w > 0.7)
    l = l - np.median(l[ref], 0)

    tone = lin(hexc(o['tone'])); deep = float(ss(0.62, 0.38, hexc(o['tone']).mean()))
    don = lerp(Dn['light'], Dn['dark'], deep)

    # ---- where the photo may be trusted
    th = np.arctan2(x, z - 0.02)
    if o.get('bald'): scalp_ok = np.ones_like(w)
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
    trust = w * np.maximum(scalp_ok, keep) * f32(ss(0.0008, 0.0028, dedge))
    # the underside of the jaw and the neck are poorly seen and often shaded
    trust = trust * f32(ss(0.15, 0.185, y))
    trust = trust * (1 - 0.7 * np.clip(g['ears'], 0, 1) * o.get('earfix', 0.6))
    l, trust = mirror_fill(l, trust, n) if len(views) < 3 else (l, trust)

    # ---- tame what is left of the lighting
    lum = L(l)[..., None]; chroma = l - lum
    feat = f32(np.clip(g['browz'] + g['lipz'] + np.exp(-(dedge / 0.006) ** 2) + g['nostril'], 0, 1))
    if o.get('beard'): feat = np.maximum(feat, f32(np.clip(g['z_jaw'] * 1.3, 0, 1)))
    feat3 = feat[..., None]
    low = f32(ss(0.205, 0.18, y) * ss(0.135, 0.115, z) + 0 * y)[..., None]  # under the jaw
    low = np.maximum(low, f32(ss(0.2, 0.17, y))[..., None])
    base_w = f32(ss(0.3, 0.8, trust) * (1 - feat))
    broad = spread(lum[..., 0], base_w, n, 40)[..., None]
    flat = np.maximum(o.get('flat', 0.4), 0.85 * low)
    lum2 = lum - broad * flat * (1 - 0.6 * feat3)
    lum2 = np.where(lum2 < 0, lum2 * (0.85 + 0.45 * feat3) * (1 - 0.5 * low), lum2 * 0.7)
    lum2 = 2.2 * np.tanh(lum2 / 2.2)
    chroma = 0.4 * np.tanh(chroma * o.get('chroma', 1.0) / 0.4)
    # hold the finest grain to what real skin shows; generated portraits are often over-sharpened
    lw = np.maximum(base_w, 0.02)
    lmid = mblur(lum2[..., 0], lw, 2.5 * k); lfine = lum2[..., 0] - lmid
    sd = float(np.sqrt(np.mean(lfine[ref] ** 2)))
    gk = min(1.0, o.get('grain', 0.035 if fem else 0.05) / max(sd, 1e-4))
    print(f'  {name}: grain {sd:.3f} -> x{gk:.2f}', flush=True)
    lum2 = (lmid + lfine * lerp(gk, 1.0, feat))[..., None]
    cmid = mblur(chroma, lw, 3 * k); chroma = cmid + (chroma - cmid) * 0.5
    l = lum2 + chroma

    # ---- fill in from the donor
    dlo = mblur(don, Dn['ok'], 6 * k); dhi = don - dlo
    # the donor's stubble stays out where it does not belong
    dclean = (1 - 0.85 * np.clip(g['z_jaw'] * 1.4, 0, 1))[..., None] if fem or o.get('clean') else 1.0
    dlo = dlo * dclean * 0.6
    # the donor carries shade of its own under the jaw; keep only a hint of its broad tones
    lim = lerp(0.25, 0.08, f32(ss(0.24, 0.2, y)))[..., None] + 0.3 * np.clip(g['ears'], 0, 1)[..., None]
    dlo = lim * np.tanh(dlo / lim)
    dhi = np.clip(dhi, -0.2, 0.2)
    # and so does the seam between its tiles on the neck
    dseam = f32(ss(0.17, 0.215, y - 0.4 * np.minimum(z, 0.05) + 0.02))[..., None]
    dlo = dlo * dseam; dhi = dhi * (0.3 + 0.7 * dseam)
    resid = spread(l - dlo, base_w * (1 - 0.8 * low[..., 0]), n, 25, 0.01)
    resid = 0.3 * np.tanh(resid / 0.3)
    comp = dlo + dhi * 0.8 + resid
    t = blur(f32(ss(0.15, 0.75, trust)), 2.5 * k)[..., None]
    alb = comp * (1 - t) + l * t
    # restore some of the crispness resampling took
    alb = alb + (alb - blur(alb, 1.5 * k)) * 0.4 * t * feat3

    # ---- brows and any beard in the photo
    lum = L(alb)
    around = spread(lum, base_w, n, 60)
    brow = f32(ss(0.15, 0.75, around - lum) * np.clip(g['browz'] * 1.5, 0, 1) * ss(0.006, 0.011, dedge))
    brow = np.clip(brow * o.get('browk', 1.2), 0, 1)
    hairm = brow.copy()
    if o.get('beard'):
        hairm = np.maximum(hairm, f32(ss(0.2, 1.0, around - lum) * np.clip(g['z_jaw'] * 1.5 + g['z_mouth'], 0, 1) * (1 - g['lips'])))
    if keep: hairm = np.maximum(hairm, f32(ss(0.2, 0.9, -lum) * (1 - scalp_ok)))

    # ---- relief
    lum = L(alb)
    lips = g['lips']
    nost = np.clip(blur(np.maximum(g['nostril'], g['inside']), 5 * k) * 4, 0, 1)
    calm = f32((1 - 0.9 * np.clip(blur(hairm, 3 * k) * 2, 0, 1)) * ss(0.003, 0.010, dedge) * (1 - nost) * (1 - np.clip(g['lipz'] * 1.2, 0, 1)))
    cw = np.maximum(calm, 0.02)
    b1 = mblur(lum, cw, 0.8 * k); b2 = mblur(lum, cw, 3 * k); b3 = mblur(lum, cw, 10 * k)
    rel = o.get('relief', 1.0)
    h_photo = (np.tanh((b1 - b2) / 0.08) * 0.3 + np.tanh((b2 - b3) / 0.12) * 0.5) * calm * rel * t[..., 0]
    h_photo = h_photo * (1 - 0.5 * g['z_socket']) * (1 - 0.6 * g['z_nose']) * (1 - 0.8 * low[..., 0])
    pz = g['porez'] * (0.55 if fem else 1.0) * o.get('pores', 1.0)
    h_fine = Dn['fine'] * (0.35 + 0.65 * pz) * Dn['ok'] * f32(ss(0.003, 0.009, dedge)) * (1 - 0.6 * hairm) * (0.4 + 0.6 * dseam[..., 0])
    h_fine = h_fine * (1 - 0.7 * np.clip(g['lipz'], 0, 1)) * (1 - nost)
    age = o['age'] * 0.6
    h_age = Dn['age'] * age * f32(ss(0.004, 0.01, dedge)) * (1 - g['lipz']) * (1 - nost) * Dn['ok'] * f32(ss(0.16, 0.2, y))
    hgt = h_photo * 1.0 + h_fine * 0.16 + h_age * 1.0
    neck = f32(ss(0.0, 0.04, g['dneck']))
    hgt = hgt * neck * ext
    nrm = height_to_normal(hgt.astype(float), 0.9 * k)
    cav = np.clip(1 + np.minimum(hgt - blur(hgt, 3 * k), 0) * 0.55 + np.minimum(h_fine, 0) * 0.05, 0.35, 1)

    # ---- colour
    alb = alb + (h_fine * 0.008 * (0.4 + 0.6 * pz))[..., None] + (np.minimum(h_age, 0) * 0.06)[..., None]
    col = tone * np.exp(alb)
    col, hairm = touch(o, g, col, hairm, tone, n)
    # lash line, waterline, inner corner
    along = f32(ss(0.002, 0.009, g['dcorner'])); isup = f32(ss(-0.001, 0.001, g['dlo'] - g['dup']))
    lash = f32(ss(0.0042, 0.0015, g['dup'])) * ext * along * isup
    lash2 = np.exp(-((g['dlo'] - 0.0022) / 0.0011) ** 2) * ext * along * (1 - isup)
    dark = tone * np.array([0.10, 0.07, 0.065], np.float32)
    lk = np.clip((0.75 if fem else 0.55) * lash + 0.2 * lash2, 0, 1)[..., None]
    col = np.minimum(col, col * (1 - lk) + dark * lk)
    wet = lerp(tone, lin([0.70, 0.42, 0.39]) * (0.5 + 1.2 * L(tone)), 0.4)
    water = (np.exp(-(g['dlo'] / 0.0010) ** 2) * (1 - isup) * 0.4)[..., None]
    col = col * (1 - water) + wet * water
    car = (np.exp(-(g['dcorner'] / 0.0022) ** 2) * 0.3)[..., None]
    col = col * (1 - car) + wet * 0.85 * car
    col = lerp(col, wet * 0.5, (g['socket'] * 0.9)[..., None])
    col = lerp(col, lin([0.30, 0.10, 0.09]), g['sock'][..., None])
    col = col * (1 - 0.6 * g['nostril'][..., None])
    col = lerp(np.broadcast_to(tone, col.shape), col, f32(ss(0.0, 0.035, g['dneck']))[..., None])

    # ---- occlusion, roughness
    occ = np.clip(1 - (1 - wide) * 2.0, 0.25, 1) * np.clip(ao, 0, 1) ** 0.7
    occ = occ * (1 - 0.08 * g['z_socket'])
    occ = lerp(occ, 0.25, g['sock']); occ = lerp(0.85, occ, neck)
    tz = np.clip(0.9 * g['z_nose'] + 0.5 * skin.blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * g['z_fore'] + 0.4 * g['z_chin'] + 0.3 * skin.blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1)
    # uneven oil, taken from the photo's own mottling
    mott = np.tanh((b2 - b3) / 0.1)
    rough = 0.56 - 0.11 * tz - 0.13 * lips + 0.03 * g['z_under'] + Dn['rough'] * 0.35 * Dn['ok'] * (1 - lips) + 0.02 * mott * calm + 0.025 * h_fine + o.get('rough', 0)
    rough = rough + (1 - cav) * 0.3 + 0.2 * hairm
    if o.get('bald'): rough = rough - 0.02 * f32(ss(-0.005, 0.02, g['hairline']))
    rough = lerp(rough, 0.25, np.maximum(np.exp(-(g['dlo'] / 0.0012) ** 2) * 0.7, g['socket']))
    rough = lerp(0.56, rough, neck)
    return dict(alb=srgb(col), nrm=f32(nrm), cav=f32(cav), ao=f32(occ), rough=f32(np.clip(rough, 0.15, 1)), hair=f32(hairm), tone=o['tone'], V=V, J=J, trust=t[..., 0])


def touch(o, g, col, hairm, tone, n):
    """Small additions the portrait lacks: stubble, a flush, lipstick, liner, darker brows."""
    k = n / 1024; P = g['P']; ext = g['ext']
    if o.get('stubble'):
        F = skin.fields(1024); C = skin.common(1024)
        full = up(skin.beard_fields(F['P'].astype(float) + (C['nz'][4] * 0.008)[..., None] * [0, 1, 0], F, C['lips'])[0], n)
        st = np.maximum(skin.strand_noise(n, 3, int(2 * k), 0.5, 0.1), skin.strand_noise(n, 4, int(2 * k), 0.5, -0.4))
        m = f32(full * o['stubble'] * (0.45 + 0.75 * np.clip(st, 0, 1)))
        hc = lin(hexc(o.get('hairc', '#2a2018')))
        col = lerp(col, lerp(col * f32([0.72, 0.74, 0.78]), hc, 0.35), np.clip(m, 0, 1)[..., None])
        hairm = np.maximum(hairm, m * 0.4)
    if o.get('flush'):
        z = f32(np.clip(g['z_cheek'] + 0.8 * g['z_nose'] + 0.3 * g['z_chin'], 0, 1) * o['flush'])[..., None]
        col = col * lerp(f32([1, 1, 1]), f32([1.06, 0.84, 0.82]), z)
    if o.get('browc'):
        z = (hairm * o.get('browd', 0.4))[..., None]; col = lerp(col, lin(hexc(o['browc'])), z)
    if o.get('lip'):
        lm = blur(f32(g['lips']), 1.5 * k)[..., None] * o.get('lipk', 0.6)
        l = L(col); ref = np.median(l[g['lips'] > 0.6]) if (g['lips'] > 0.6).any() else 0.2
        col = lerp(col, lin(hexc(o['lip'])) * np.clip(l / ref, 0.6, 1.3)[..., None], lm)
    if o.get('liner'):
        along = f32(ss(0.001, 0.008, g['dcorner']))
        ln = np.clip(ss(0.0055, 0.0022, g['dup']) * (g['dup'] < g['dlo']) + 0.3 * np.exp(-((g['dlo'] - 0.0022) / 0.0014) ** 2) * ss(0.008, 0.02, g['dcorner']), 0, 1) * ext * along
        col = lerp(col, lin([0.10, 0.07, 0.06]), f32(ln * o['liner'])[..., None])
    return f32(col), f32(hairm)


def write(name, M=None):
    """<name>.webp albedo; <name>_n.webp normal xy and cavity; <name>_m.webp occlusion, roughness, hair."""
    o = CAST[name]; M = M or build_maps(name)
    big = o.get('size', 1024)
    a = save_img(M['alb'], f'face/{name}.webp', 86, big)
    b = save_img(np.stack([M['nrm'][..., 0], M['nrm'][..., 1], M['cav']], -1), f'face/{name}_n.webp', 72, o.get('nsize', min(big, 1024)))
    c = save_img(np.stack([M['ao'], M['rough'], M['hair']], -1), f'face/{name}_m.webp', 80, 512)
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
    names = [a for a in sys.argv[1:] if a in CAST] or [a for a in CAST if os.path.exists(f'{PORTRAITS}/{a}.npz')]
    for nm in names:
        M = write(nm)
        if os.environ.get('PREVIEW'): preview(M, f"{os.environ['PREVIEW']}/{nm}.jpg")
