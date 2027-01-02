"""Individual faces from generated portraits of invented adults (portraits/, see the README there).

The GNM head fitted to each portrait gives the shape. The picture is projected through that fit into the head's
UVs, freed of its lighting and completed where the camera could not see. Relief, cavity and roughness are derived.
    python portrait.py [name ...]
Writes skin/<name>.webp (albedo), skin/<name>_n.webp (normal x, y, cavity) and skin/<name>_s.webp (roughness, hair, occlusion)
at 1K, and the full-size albedo and normal that only desktop tiers load as skin/<name>.hi.webp and skin/<name>_n.hi.webp.
"""
import functools, os, sys, zlib
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import gnm, faces, lids, skin

DIR = os.path.join(HERE, 'portraits')
N = 2048

# tone: median skin colour the albedo is brought to. keep: share of the portrait's own hue kept.
# light: how much lighting is taken out. detail: contrast of creases and pores. relief: depth of the normal map.
# calm: how far the harsh fine contrast of a generated picture is eased.
# stubble: share of the beard shadow kept. rough: base roughness. hairline: metres the usable forehead is lowered.
LOOKS = {
    'dude':   dict(tone='#b48a72', keep=0.3, detail=1.15, relief=1.0, rough=0.49, stubble=1.0, chroma=1.05, groom=1, calm=0.3),
    'walter': dict(tone='#bd8e7c', keep=0.3, detail=1.25, relief=1.15, rough=0.48, stubble=1.0, chroma=1.15, groom=1, calm=0.2),
}
DEF = dict(tone='#bb927c', keep=0.5, light=0.75, flat=0.55, detail=1.0, relief=1.0, rough=0.48, stubble=1.0, chroma=1.0, hairline=0.0, brow=1.0, fem=False, bald=False, calm=0.5)


def look(name): return {**DEF, **LOOKS[name]}


@functools.lru_cache(None)
def fit(name):
    z = np.load(f'{DIR}/{name}.npz'); return {k: z[k].astype(float) if z[k].dtype.kind == 'f' else z[k] for k in z.files}


def stamp(name):
    return zlib.crc32(open(f'{DIR}/{name}.npz', 'rb').read())


def coef(name, gain=1.0, **adj):
    """Identity coefficients of the fitted head, with optional semantic adjustments as in shape.face_coef."""
    import shape
    c = fit(name)['ident'].copy(); c[:170] *= gain; c[170:] = 0  # eyes and teeth are not seen in the portrait
    if adj:
        names, Jm, sd = shape.face_jac(); rows = [names.index(k) for k in adj]
        A = Jm[rows] / sd[rows, None]; y = np.array(list(adj.values()), float) * shape.ADJ
        c[:shape.NF] += np.linalg.solve(A.T @ A + 0.15 * np.eye(shape.NF), A.T @ y)
    return c


def seat_teeth(V):
    """Carry the template's teeth and tongue along with the skin around the mouth."""
    from scipy.spatial import cKDTree
    H = gnm.head(); inner = H.g('upper_teeth_and_gums', 'lower_teeth_and_gums', 'tongue')
    near = np.where(H.g('skin_exterior') & (np.linalg.norm(H.V - [0, 0.232, 0.12], axis=1) < 0.04))[0]
    D = V - H.V; d, i = cKDTree(H.V[near]).query(H.V[inner], k=60); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    V = V.copy(); V[inner] = H.V[inner] + (D[near[i]] * w[..., None]).sum(1)
    return V


def expression(name):
    """The slight expression the portrait was fitted with, without tongue and pupils."""
    H = gnm.head(); e = fit(name)['expr'].copy()
    for i, n in enumerate(H.enames):
        if n.startswith(('tongue', 'pupil')): e[i] = 0
    return H.delta(e)


# ------------------------------------------------------------------ helpers
f32 = np.float32
def lin(c): c = np.asarray(c, f32); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(f32)
def srgb(c): c = np.clip(np.asarray(c, f32), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(f32)
def lum(c): return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722
def S(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return (t * t * (3 - 2 * t)).astype(f32)
def mix(a, b, t):
    t = np.asarray(t, f32)
    if t.ndim == 2 and (np.ndim(a) == 3 or np.ndim(b) == 3 or np.shape(a) == (3,) or np.shape(b) == (3,)): t = t[..., None]
    return (a + (b - a) * t).astype(f32)
def blur(a, s): return cv2.GaussianBlur(np.asarray(a, f32), (0, 0), float(s)) if s > 0 else a
def rs(a, n): return cv2.resize(np.asarray(a, f32), (n, n), interpolation=cv2.INTER_AREA if n < a.shape[0] else cv2.INTER_LINEAR)


def mblur(a, w, s):
    n = a.shape[0]
    if s > 16:
        f = 4 if s < 64 else 8
        return rs(mblur(rs(a, n // f), rs(w, n // f), s / f), n)
    den = np.maximum(blur(w, s), 1e-5)
    return blur(a * w[..., None], s) / den[..., None] if a.ndim == 3 else blur(a * w, s) / den


def fill(a, w, levels=8):
    """Push-pull completion of the texels with low weight."""
    pyr = []; A = a * (w[..., None] if a.ndim == 3 else w); W = w.astype(f32)
    for _ in range(levels):
        pyr.append((A, W)); n = A.shape[0] // 2
        A = cv2.resize(A, (n, n), interpolation=cv2.INTER_AREA); W = cv2.resize(W, (n, n), interpolation=cv2.INTER_AREA)
    ex = (lambda x: x[..., None]) if a.ndim == 3 else (lambda x: x)
    mean = A.sum((0, 1)) / max(W.sum(), 1e-6)
    cur = A / ex(np.maximum(W, 1e-6)); cur = mix(np.broadcast_to(mean, cur.shape).astype(f32), cur, np.clip(W * 20, 0, 1))
    for A, W in reversed(pyr):
        cur = cv2.resize(cur, A.shape[:2][::-1], interpolation=cv2.INTER_LINEAR)
        cur = mix(cur, A / ex(np.maximum(W, 1e-6)), np.clip(W * 2, 0, 1))
    return cur


@functools.lru_cache(None)
def base(n=N):
    """Template fields and zones at the working size."""
    F, C = skin.fields(), skin.common()
    B = {k: rs(F[k], n) for k in ('P', 'N', 'inside', 'sock', 'socket', 'dup', 'dlo', 'dcorner', 'dout', 'ears', 'nose', 'ao', 'wide', 'dneck', 'face', 'lips')}
    for k in ('lips', 'nostril', 'z_cheek', 'z_nose', 'z_chin', 'z_fore', 'z_lid', 'z_under', 'z_socket', 'z_inner', 'z_mouth', 'z_temple', 'z_ear', 'z_jaw', 'lipz', 'porez'):
        B['c_' + k] = rs(C[k], n)
    B['sn'] = [rs(s, n) for s in C['sn']]
    m = skin.hmap(n); H = gnm.head()
    B['P'] = m.bake(H.V, m.ST).astype(f32)
    ext = H.g('skin_exterior'); T = H.T[H.faces(ext)]
    mouth = loops(T)[1]
    B['dmouth'] = m.img(cKDTree(lids.curve(np.r_[H.V[mouth], H.V[mouth[:1]]], np.linspace(0, 1, 400))).query(m.get(H.V, m.ST))[0]).astype(f32)
    B['ext'] = 1 - B['inside']
    B['hairline'] = skin.hairline(B['P'].astype(float)).astype(f32)
    full, _, _ = skin.beard_fields(B['P'].astype(float), {'inside': B['inside'], 'ears': B['ears'], 'nose': B['nose']}, B['c_lips'])
    B['beard'] = full.astype(f32)
    return B


def grain(n, seed, s):
    g = blur(np.random.default_rng(seed).standard_normal((n, n)).astype(f32), s); return g / g.std()


@functools.lru_cache(None)
def micro(n=N):
    """Fine relief of skin: pores and a faint net of creases, about unit deviation."""
    def make():
        t = 512
        d1, d2, i1 = worley2(t, 90, 5); e1, e2, _ = worley2(t, 40, 6)
        var = np.random.default_rng(2).uniform(0.2, 1.0, i1.max() + 1)[i1]
        pores = -np.exp(-(d1 / 0.22) ** 2) * var
        net = -np.exp(-((e2 - e1) / 0.12) ** 2)
        tile = ndimage.gaussian_filter(pores + 0.35 * net, 0.8, mode='wrap').astype(f32)
        reps = n // t
        a = np.tile(tile, (reps, reps)); b = np.tile(np.rot90(tile), (reps, reps))
        return a, np.roll(b, 137, 0)
    a, b = cached(f'micro1_{n}', make)
    k = S(-0.5, 0.5, base(n)['sn'][2])
    o = a * (1 - k) + b * k
    return (o - o.mean()) / o.std()


def quilted(hi, donor, rng, p=64):
    """A field of detail laid from overlapping patches of the donor area, or None when there is too little of it."""
    n = hi.shape[0]
    ok = cv2.erode(donor.astype(np.uint8), np.ones((p, p), np.uint8)) > 0
    ys, xs = np.where(ok)
    if len(ys) < 50: return None
    # keep the calmer patches, without stray creases
    pick = rng.choice(len(ys), min(200, len(ys)), replace=False)
    pats = [hi[ys[i] - p // 2:ys[i] + p // 2, xs[i] - p // 2:xs[i] + p // 2] for i in pick]
    en = np.array([np.abs(q).mean() for q in pats]); pats = [q for q, e in zip(pats, en) if e <= np.percentile(en, 70)]
    win = np.outer(np.hanning(p + 2)[1:-1], np.hanning(p + 2)[1:-1]).astype(f32)[..., None]
    acc = np.zeros((n + p, n + p, 3), f32); w2 = np.zeros((n + p, n + p, 1), f32)
    for y in range(0, n + 1, p // 2):
        for x in range(0, n + 1, p // 2):
            q = np.rot90(pats[rng.integers(len(pats))], rng.integers(4))
            if rng.random() < 0.5: q = q[:, ::-1]
            acc[y:y + p, x:x + p] += (q - q.mean((0, 1))) * win; w2[y:y + p, x:x + p] += win ** 2
    return (acc / np.sqrt(np.maximum(w2, 1e-4)))[p // 2:p // 2 + n, p // 2:p // 2 + n]


def write(name, alb, nrm, cav, rough, hairm, occ):
    m = skin.hmap(alb.shape[0])
    A8 = m.dilate(srgb(alb)); N8 = m.dilate(np.stack([nrm[..., 0] * 0.5 + 0.5, nrm[..., 1] * 0.5 + 0.5, cav], -1))
    save_img(A8, f'skin/{name}.hi.webp', 90); save_img(A8, f'skin/{name}.webp', 90, size=1024)
    save_img(N8, f'skin/{name}_n.hi.webp', 88); save_img(N8, f'skin/{name}_n.webp', 88, size=1024)
    save_img(m.dilate(np.stack([np.clip(rough, 0.1, 1), hairm, occ], -1)), f'skin/{name}_s.webp', 88, size=1024)
    return A8


# ------------------------------------------------------------------ projection
def project(name, n=N):
    """The portrait seen through each texel (linear RGB) and how far it can be trusted."""
    z = fit(name); H = gnm.head(); m = skin.hmap(n)
    img = load_img(f'{DIR}/{name}.jpg'); h, w = img.shape[:2]
    calm = look(name)['calm']
    if calm:
        # generated pictures come over-sharpened; ease the finest grain and keep the creases
        soft_ = cv2.bilateralFilter(img.astype(f32), 7, 0.08, 2.0)
        img = img + (soft_ - img) * calm
    cam, K = z['cam'], z['K']
    px = cam[:, :2] / cam[:, 2:] * [K[0, 0], K[1, 1]] + [K[0, 2], K[1, 2]]
    # take up what the fit left between the mesh and the landmarks
    li = z['lmi'][:, 0]; res = z['lm'] - px[li]
    wt = np.zeros(len(cam)); D = np.zeros((len(cam), 3)); D[li, :2] = np.clip(res, -8, 8); wt[li] = 0.5 * z['lmw']
    D = lids.diffuse(D, wt, np.full(len(cam), 0.004), 3.0)
    px = px + D[:, :2]
    T = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
    _, _, zb = raster(np.c_[px, cam[:, 2]], T, w, h)
    Nc = vnormals(cam, m.ST)
    face = (Nc * -norm(cam)).sum(1)
    soft = (norm(smooth(Nc, faces.head_adj(), 12)) * -norm(cam)).sum(1)
    # foreground: anything unlike the backdrop
    bg = np.median(np.concatenate([img[:40, :40].reshape(-1, 3), img[:40, -40:].reshape(-1, 3)]), 0)
    fg = (np.abs(img - bg).max(-1) > 0.06).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    lab, k = ndimage.label(fg); fg = (lab == lab[h // 2, w // 2]).astype(np.uint8)
    fg = ndimage.binary_fill_holes(fg).astype(np.uint8)
    inner = cv2.distanceTransform(fg, cv2.DIST_L2, 5)
    # depth edges inside the silhouette, where a small misfit smears
    zf = np.where(np.isfinite(zb), zb, 9).astype(f32)
    jump = cv2.dilate(zf, np.ones((5, 5))) - cv2.erode(zf, np.ones((5, 5)))
    edge = cv2.distanceTransform((jump < 0.012).astype(np.uint8), cv2.DIST_L2, 5)

    q = m.get(np.c_[px, cam[:, 2]], m.ST); fc = m.get(face, m.ST)
    qi = np.clip(q[:, :2].astype(int), 0, [w - 1, h - 1])
    vis = (q[:, 2] - zb[qi[:, 1], qi[:, 0]]) < 0.0025
    mx, my = m.img(q[:, 0] - 0.5).astype(f32), m.img(q[:, 1] - 0.5).astype(f32)
    get = lambda a, it=cv2.INTER_LINEAR: cv2.remap(np.asarray(a, f32), mx, my, it, borderMode=cv2.BORDER_REPLICATE)
    col = get(lin(img), cv2.INTER_CUBIC)
    conf = m.img(vis * 1.0).astype(f32)
    conf = cv2.erode(conf, np.ones((5, 5)))
    # picture pixels per texel: where this is small the picture is smeared across the surface
    du = np.hypot(np.gradient(mx, axis=1), np.gradient(my, axis=1)); dv = np.hypot(np.gradient(mx, axis=0), np.gradient(my, axis=0))
    dens = np.minimum(du, dv).astype(f32)
    return dict(dens=dens, col=np.maximum(col, 1e-3), vis=conf, soft=m.bake(soft, m.ST).astype(f32), facing=m.img(fc).astype(f32), inner=get(inner), edge=get(edge), img=img, px=px, cam=cam)


def vertex_mean(img, n=N):
    """Average of a texture around each head vertex."""
    m = skin.hmap(n); H = gnm.head(); tri = m.ST[m.tid]; v = img[m.cov].reshape(len(tri), -1)
    acc = np.zeros((len(H.V), v.shape[1])); cnt = np.zeros(len(H.V))
    for i in range(3):
        cnt += np.bincount(tri[:, i], m.b[:, i], len(H.V))
        for c in range(v.shape[1]): acc[:, c] += np.bincount(tri[:, i], m.b[:, i] * v[:, c], len(H.V))
    out = acc / np.maximum(cnt, 1e-9)[:, None]
    return out[:, 0] if img.ndim == 2 else out


def own_ao(name):
    """Occlusion of this head's own shape, per vertex: near and broad."""
    def make():
        import people
        hd = people.head(name); V = hd['V']; H = gnm.head(); m = skin.hmap()
        T = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]]); Nn = vnormals(V, m.ST); idx = np.where(H.g('skin'))[0]
        ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, T, 64, 0.03, 768, 0.0008)
        wide = np.ones(len(V)); wide[idx] = skin.sky_light(V[idx], Nn[idx], V, T, 120)[0]
        A = faces.head_adj()
        return smooth(ao, A, 1), smooth(wide, A, 2)
    import people
    return cached(f'ownao_{name}_{people.head_key(name)}', make)


# ------------------------------------------------------------------ the maps
def build(name, n=N, debug=None, roots=True):
    o = look(name); B = base(n); H = gnm.head(); m = skin.hmap(n); k = n / 2048
    R = project(name, n); col = R['col']
    P = B['P']; x, y, zz = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    ext = B['ext']; lips = B['c_lips']; dedge = np.minimum(B['dup'], B['dlo'])
    rng = np.random.default_rng(zlib.crc32(name.encode()))

    # ---- where the picture serves
    th = np.arctan2(x, zz - 0.02)
    dens = R['dens'] / max(np.median(R['dens'][(B['c_z_cheek'] > 0.5) & (R['vis'] > 0.5)]), 1e-4)
    smear = blur(S(0.2, 0.45, dens), 4 * k)
    conf = R['vis'] * S(0.22, 0.55, R['soft']) * S(0.05, 0.3, R['facing']) * S(6, 22, R['inner']) * S(0.15, 0.19, y) * smear
    # around nose, eyes and mouth the fit is tight
    core = S(1.15, 0.85, np.hypot(x / 0.058, (y - 0.272) / 0.062)) * S(0.085, 0.10, zz)
    conf = np.maximum(conf * S(2, 12, R['edge']), R['vis'] * core * S(0.05, 0.35, R['facing']) * np.maximum(smear, S(0.012, 0.004, dedge)))
    conf *= ext * (1 - np.clip(B['ears'] * 3, 0, 1))
    L = lum(col)
    ref = ((B['c_z_cheek'] > 0.45) | (B['c_z_fore'] > 0.55)) & (conf > 0.8)
    med = np.median(col[ref], 0); ml = lum(med)
    # hair of the head in the picture
    chroma = (col[..., 0] - col[..., 2]) / np.maximum(L, 1e-3); mc = (med[0] - med[2]) / ml
    hairy = np.maximum(S(0.62, 0.42, blur(L, 8 * k) / ml), S(0.7, 0.45, blur(chroma, 8 * k) / mc))
    hl = B['hairline'] + o['hairline']
    near = S(-0.03, -0.012, hl) * S(0.2, 0.25, y)
    near = np.maximum(near, S(0.85, 1.05, th) * S(0.26, 0.29, y))
    if o['bald']: scalp = np.zeros_like(L)
    else:
        scalp = np.maximum(near * hairy, S(0.004, 0.016, hl))
        scalp = np.clip(blur(cv2.dilate(scalp, np.ones((int(15 * k) | 1,) * 2)), 10 * k) * 1.5, 0, 1)
    conf = conf * (1 - scalp)
    conf = blur(conf, 3 * k)
    # small gaps inside the face close with what surrounds them
    gap = (core > 0.5) & (conf < 0.6) & (ext > 0.5)
    col = mix(col, rs(fill(rs(col, n // 2), rs(S(0.5, 0.9, conf), n // 2), 6), n), (1 - S(0.3, 0.8, conf)) * core)
    conf = np.maximum(conf, core * ext * (1 - scalp))
    L = lum(col)

    # ---- take the light out
    browz = np.clip(1.8 * skin.blob(P, [0.034, 0.320, 0.11], [0.030, 0.011, 0.06]).astype(f32), 0, 1) * S(0.06, 0.08, zz)
    clean = conf * S(0.008, 0.016, dedge) * (1 - browz) * (1 - B['c_lipz']) * (1 - np.clip(blur(B['c_nostril'], 6 * k) * 4, 0, 1))
    if not o['fem']: clean_fit = clean * (1 - 0.9 * np.clip(B['c_z_jaw'] * 1.5, 0, 1))
    else: clean_fit = clean
    ao_v, wide_v = own_ao(name)
    import people
    V = people.head(name)['V']; Nv = vnormals(V, m.ST)
    vl, vw = vertex_mean(np.log(L + 0.01), n), vertex_mean(clean_fit, n)
    nx, ny, nz = Nv.T
    X = np.stack([np.ones_like(nx), nx, ny, nz, nx * ny, ny * nz, nx * nz, 3 * ny ** 2 - 1, nx ** 2 - nz ** 2, np.log(np.maximum(ao_v, 0.2)), np.log(np.maximum(wide_v, 0.2))], 1)
    sel = vw > 0.5; wts = vw * sel
    reg = np.diag([0, 5, 5, 5, 60, 60, 60, 60, 60, 10, 10.0])
    for _ in range(4):
        beta = np.linalg.solve((X * wts[:, None]).T @ X + reg, (X * wts[:, None]).T @ vl)
        r = vl - X @ beta; sd = 1.5 * np.median(np.abs(r[sel])) + 1e-3
        wts = vw * sel / (1 + (r / sd) ** 2)
    beta[9:] = np.maximum(beta[9:], 0)
    shade = X @ beta; shade -= np.average(shade[sel], weights=vw[sel])
    shade = smooth(np.clip(shade, -0.7, 0.35), faces.head_adj(), 4)
    shade = m.bake(shade, m.ST).astype(f32)
    col = col * np.exp(-o['light'] * shade)[..., None]

    # ---- relative to the median, in log space
    med = np.median(col[ref], 0)
    rel = np.log(np.maximum(col, 0.004) / med).astype(f32)
    l = lum(rel); c = rel - l[..., None]
    # what broad shading is left, and the glare on nose and brow
    wfill = np.maximum(clean, 1e-3) * (conf > 0.05)
    broad = mblur(l, clean, 70 * k)
    broad = mix(np.zeros_like(broad), broad, np.clip(blur(clean, 60 * k) * 4, 0, 1))
    glare = np.clip(mblur(l, clean, 10 * k) - broad - 0.05, 0, None) * clean
    l = l - o['flat'] * broad - 0.7 * glare
    # small hot spots of glare, as on the tip of the nose, lose their colour as well as gaining light
    spot = np.clip(blur(l, 3 * k) - mblur(l, clean, 24 * k) - 0.08, 0, None) * clean
    l = l - 0.8 * spot
    c = mix(c, mblur(c, clean * (spot < 0.02), 16 * k), S(0.02, 0.15, spot))
    # beard shadow
    if not o['fem'] and o['stubble'] < 1:
        jz = np.clip(B['c_z_jaw'] * 1.6 + B['c_z_mouth'], 0, 1) * (1 - B['c_lipz'])
        lb = mblur(l, clean, 20 * k); cb = mblur(c, clean, 20 * k)
        cut = (1 - o['stubble']) * jz
        l = l - cut * (np.minimum(lb, 0) + 0.6 * (l - lb)); c = c - cut[..., None] * cb
    # detail
    mid = mblur(l, np.maximum(conf, 0.02), 14 * k)
    keepd = (1 - browz) * S(0.004, 0.012, dedge) * (1 - B['c_lipz'])
    # light under the skin softens fine contrast; hold the harshest of it in
    dd = l - mid; sd0 = np.std(dd[ref]) + 1e-3
    held = (0.22 * np.tanh(dd * o['detail'] * min(1.0, 0.09 / sd0) / 0.22)).astype(f32)
    l = mid + mix(dd, held, keepd)
    # brows
    brow = S(0.25, 0.9, -l) * browz * conf
    brow = np.clip(blur(brow, 1.5 * k) * 1.3, 0, 1)
    if o['brow'] != 1: l = l + (1 - o['brow']) * np.minimum(l, 0) * -browz
    c = c * o['chroma']
    # colour varies more slowly than brightness over skin
    c = mix(c, blur(c, 2.5 * k), keepd)
    # hold extremes
    lim = 1.2 + 1.2 * np.maximum(browz, S(0.008, 0.002, dedge)) + 0.6 * B['c_lipz'] + 1.0 * np.clip(B['c_nostril'] * 3, 0, 1)
    l = np.where(l < 0, -lim * np.tanh(-l / lim), 0.45 * np.tanh(l / 0.45)).astype(f32)
    c = (0.7 * np.tanh(c / 0.7)).astype(f32)
    rel = l[..., None] + c

    # ---- complete what the camera missed
    # the broad colour travels over the mesh, so that seams of the layout do not show
    src = conf * (1 - browz) * (1 - B['c_lipz']) * S(0.006, 0.014, dedge) * (1 - np.clip(B['c_nostril'] * 3, 0, 1))
    vr = vertex_mean(rel * src[..., None], n); vw = vertex_mean(src, n)
    vr = vr / np.maximum(vw, 1e-3)[:, None]
    hv = H.V; hold = 0.006 + 0.1 * ss(0.02, -0.06, hv[:, 2])
    vr = lids.diffuse(np.clip(vr, -0.6, 0.3), vw ** 2 * 0.5, hold, 8.0)
    vr = smooth(vr, faces.head_adj(), 10)
    low = m.bake(vr, m.ST).astype(f32)
    # this skin's own grain, borrowed from clear patches of cheek and forehead
    hi = rel - mblur(rel, np.maximum(conf, 0.02), 12 * k)
    sd = np.sqrt(np.mean(hi[ref] ** 2, 0))
    g1, g2, g3 = grain(n, rng.integers(1e6), 2.2 * k), grain(n, rng.integers(1e6), 6 * k), grain(n, rng.integers(1e6), 16 * k)
    mi = micro(n)
    syn = (0.6 * g1 + 0.45 * g2 + 0.3 * g3 + 0.4 * mi); syn /= syn.std()
    synth = syn[..., None] * sd * 0.5
    donor = (conf > 0.9) & (clean > 0.9) & (smear > 0.9) & ((B['c_z_cheek'] > 0.3) | (B['c_z_fore'] > 0.4)) & (B['c_z_jaw'] < 0.3)
    quilt = quilted(hi, donor, rng, int(64 * k))
    if quilt is not None: synth = quilt * 0.8
    synth = synth + (B['sn'][1] * 0.015)[..., None] + (B['sn'][3])[..., None] * np.array([0.006, -0.01, -0.01], f32)
    RED = np.array([0.06, -0.12, -0.12], f32)
    fillc = low + synth + (B['c_z_ear'] * 0.5 + 0.3 * B['c_z_cheek'])[..., None] * RED
    if not o['fem']:
        # the beard shadow carries on round the jaw
        js = (B['beard'] > 0.7) & (conf > 0.8) & (B['c_lipz'] < 0.1)
        jc = np.minimum(np.median(rel[js], 0), 0) if js.sum() > 100 else np.array([-0.1, -0.07, -0.04], f32)
        jz = blur(B['beard'], 16 * k)
        dots = np.clip(grain(n, rng.integers(1e6), 1.3 * k) - 0.3, 0, None)
        fillc = mix(fillc, jc * 0.85 + synth - (dots * 0.35 * -lum(jc))[..., None], jz * 0.8)
    # blend wide for tone and narrow for detail
    wide = np.maximum(blur(conf, 30 * k), core * (1 - scalp)) * S(0.0, 0.5, conf)
    pl = mblur(rel, np.maximum(conf, 0.01), 12 * k)
    pl = mix(rs(fill(rs(pl, n // 4), rs(S(0.4, 0.9, conf), n // 4), 6), n), pl, S(0.1, 0.5, conf))
    fl = blur(fillc, 12 * k)
    out = mix(fl, pl, S(0.25, 0.95, wide)) + mix(fillc - fl, rel - pl, S(0.35, 0.85, conf))

    # ---- lips: the parts that roll inward take the colour of the lips in front
    lipm = np.maximum(lips, B['lips'] * (B['dmouth'] < 0.006))
    lsel = (lips > 0.8) & (conf > 0.8) & (B['dmouth'] > 0.002)
    lipc = np.median(rel[lsel], 0) if lsel.sum() > 50 else np.log([0.8, 0.5, 0.5]).astype(f32)
    st = rs(skin.lip_lines(), n)
    inner_l = lipc + (0.08 * st)[..., None] - (0.35 * S(0.003, 0.0, B['dmouth']))[..., None]
    out = mix(out, inner_l, np.clip(lipm * 1.2, 0, 1) * (1 - S(0.4, 0.9, conf) * S(0.0005, 0.0025, B['dmouth'])))

    # ---- lids
    isup = S(-0.001, 0.001, B['dlo'] - B['dup']); along = S(0.002, 0.009, B['dcorner'])
    lidz = S(0.007, 0.003, B['dup']) * isup
    lsel = (B['dup'] > 0.004) & (B['dup'] < 0.009) & (isup > 0.9) & (conf > 0.6) & (brow < 0.2)
    lidc = np.median(rel[lsel], 0) if lsel.sum() > 50 else np.array([-0.1, -0.15, -0.12], f32)
    lidc = np.maximum(lidc, -0.5)
    # the upper lid stretches when the eye closes, so it carries a calmer version of the picture
    calm = mix(lidc + 0.5 * synth, mblur(out, np.maximum(conf, 0.05), 10 * k), 0.5)
    calm = np.maximum(calm, lidc - 0.25)
    out = mix(out, calm, lidz * 0.6)
    tone = lin(hexc(o['tone']))
    own = med / lum(med) * lum(tone)
    tone = mix(tone, own, np.float32(o['keep']))
    alb = tone * np.exp(out)
    lash = S(0.0042, 0.0016, B['dup']) * ext * along * isup
    lash2 = np.exp(-((B['dlo'] - 0.0022) / 0.0011) ** 2) * ext * along * (1 - isup)
    alb = mix(alb, tone * np.array([0.10, 0.07, 0.065], f32), np.clip((0.8 if o['fem'] else 0.5) * lash + 0.15 * lash2, 0, 1))
    wet = mix(tone, lin([0.70, 0.42, 0.39]) * (0.5 + 1.2 * lum(tone)), np.float32(0.55))
    water = np.exp(-(B['dlo'] / 0.0013) ** 2) * (1 - isup)
    alb = mix(alb, wet, np.clip(water, 0, 1) * 0.5)
    alb = mix(alb, wet * 0.9, np.exp(-(B['dcorner'] / 0.0028) ** 2) * 0.45)
    alb = mix(alb, wet * 0.6, B['socket'] * 0.9)
    alb = mix(alb, lin([0.30, 0.10, 0.09]), B['sock'])
    alb = alb * (1 - 0.6 * B['c_nostril'])[..., None]
    alb = mix(tone + 0 * alb, alb, S(0.0, 0.035, B['dneck']))

    bare = alb
    np.save(f'{CACHE}/brow_{name}.npy', rs(brow, 1024))
    np.save(f'{CACHE}/browc_{name}.npy', srgb(np.median(bare[brow > 0.6], 0)) if (brow > 0.6).sum() > 20 else srgb(tone * 0.2))

    # ---- relief
    la = np.log(lum(alb) + 0.01).astype(f32)
    ca = np.log(alb + 0.01); ca = ca - la[..., None]
    b1 = blur(la, 2.5 * k); b2 = blur(la, 7 * k); b3 = blur(la, 20 * k)
    fine, meso = b1 - b2, b2 - b3
    # creases run in lines; spots of pigment are round and coloured
    gx, gy = cv2.Sobel(fine + meso, cv2.CV_32F, 1, 0), cv2.Sobel(fine + meso, cv2.CV_32F, 0, 1)
    jxx, jyy, jxy = blur(gx * gx, 8 * k), blur(gy * gy, 8 * k), blur(gx * gy, 8 * k)
    coh = np.sqrt((jxx - jyy) ** 2 + 4 * jxy ** 2) / (jxx + jyy + 1e-9)
    pig = np.linalg.norm(blur(ca, 2 * k) - blur(ca, 10 * k), axis=-1)
    gate = np.exp(-(pig / 0.05) ** 2)
    stub = np.zeros_like(la) if o['fem'] else np.clip(blur(B['beard'], 10 * k) * 1.3, 0, 1) * S(0.08, 0.4, -blur(lum(out), 24 * k)) * o['stubble']
    hairm = np.maximum(brow, 0.6 * stub)
    zone = ext * S(0.002, 0.006, dedge) * (1 - 0.8 * brow) * S(0.0, 0.03, B['dneck']) * (1 - np.clip(B['c_nostril'] * 2, 0, 1))
    seen = S(0.3, 0.8, conf) * smear
    line = S(0.2, 0.7, coh)
    hgt = (np.clip(fine, -0.12, 0.12) * 0.6 * (0.2 + 1.0 * line) * (0.5 + 0.5 * gate) + np.clip(meso, -0.2, 0.2) * 1.6 * line * (0.3 + 0.7 * gate)) * seen * (1 - 0.6 * gap)
    hgt = hgt * (1 - 0.6 * stub) + 0.25 * st * lips
    pz = B['c_porez']
    hgt = hgt * o['relief'] * 1.3 + mi * 0.012 * (0.4 + 0.8 * pz) * o['relief'] + g2 * 0.008 * (1 - seen)
    hgt = (hgt * zone).astype(f32)
    # slope per texel; heights are in units of about a tenth of a millimetre
    dx = cv2.Sobel(hgt, cv2.CV_32F, 1, 0, ksize=3) / 8; dy = cv2.Sobel(hgt, cv2.CV_32F, 0, 1, ksize=3) / 8
    s = 5.0 * k
    nrm = np.stack([-dx * s, dy * s, np.ones_like(dx)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    cav = np.clip(1 + 3.0 * np.minimum(hgt - blur(hgt, 6 * k), 0) + 0.5 * np.minimum(meso, 0) * line * seen * zone, 0.4, 1)

    # ---- roughness
    tz = np.clip(0.9 * B['c_z_nose'] + 0.5 * skin.blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * B['c_z_fore'] + 0.4 * B['c_z_chin'] + 0.35 * skin.blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1).astype(f32)
    rough = o['rough'] + 0.05 - 0.12 * tz - 0.12 * lips + 0.03 * B['c_z_under'] + 0.025 * B['sn'][3] + 0.02 * B['sn'][5] + 0.2 * (1 - cav) + 0.2 * hairm
    rough = mix(rough, np.float32(0.22), np.maximum(np.exp(-(B['dlo'] / 0.0012) ** 2) * 0.8, B['socket']))
    rough = mix(np.float32(0.56), rough, S(0.0, 0.03, B['dneck']))

    # ---- occlusion of this head
    ao = m.bake(ao_v, m.ST).astype(f32); wd = m.bake(wide_v, m.ST).astype(f32)
    occ = np.clip(1 - (1 - wd) * 2.2, 0.2, 1) * np.clip(ao, 0, 1) ** 0.7 * (1 - 0.08 * B['c_z_socket'])
    occ = mix(occ, np.float32(0.25), B['sock']); occ = mix(np.float32(0.85), occ, S(0.0, 0.04, B['dneck']))

    if o.get('groom'):
        np.savez(f'{CACHE}/bare_{name}.npz', alb=alb.astype(np.float16), nrm=nrm.astype(np.float16), cav=cav.astype(np.float16), rough=rough.astype(np.float16), hairm=hairm.astype(np.float16), occ=occ.astype(np.float16))
        if not roots: return srgb(tone)
        A8 = dress(name)
        if debug: save_img(np.concatenate([rs(srgb(R['col']), 768), rs(A8, 768)], 1), f'{debug}/{name}_a.jpg')
        return srgb(tone)

    A8 = write(name, alb, nrm, cav, rough, hairm, occ)
    if debug:
        save_img(np.concatenate([rs(srgb(R['col']), 768), rs(A8, 768)], 1), f'{debug}/{name}_a.jpg')
        save_img(np.concatenate([rs(np.repeat(conf[..., None], 3, 2), 512), rs(np.repeat((0.5 + shade)[..., None], 3, 2), 512), rs(np.stack([rough, hairm, occ], -1), 512)], 1), f'{debug}/{name}_m.jpg')
        save_img(np.concatenate([A8[500:1100, 700:1300], np.concatenate([nrm[500:1100, 700:1300] * 0.5 + 0.5], 0)], 1), f'{debug}/{name}_c.jpg')
    return srgb(tone)


def dress(name, n=N):
    """Lay the roots of this person's groom over the bare skin."""
    import pickle
    if not os.path.exists(f'{CACHE}/bare_{name}.npz'): build(name, roots=False)
    if not os.path.exists(f'{CACHE}/roots_{name}.pkl'):
        import grooms; grooms.main([name])
    z = np.load(f'{CACHE}/bare_{name}.npz'); alb, nrm, cav, rough, hairm, occ = (z[k].astype(f32) for k in ('alb', 'nrm', 'cav', 'rough', 'hairm', 'occ'))
    B = base(n); m = skin.hmap(n); ext = B['ext']
    R_ = pickle.load(open(f'{CACHE}/roots_{name}.pkl', 'rb'))
    if R_.get('shade') is not None: occ = occ * mix(np.float32(1), m.bake(R_['shade'], m.ST).astype(f32), S(0.0, 0.03, B['dneck']))
    for Ly in R_['layers']:
        cv, val, pk_ = (Ly[q].astype(f32) for q in ('cov', 'val', 'pick'))
        cv = cv * ext
        hcol = mix(lin(hexc(Ly['color'])), lin(hexc(Ly['color2'])), pk_) * (0.45 + 0.7 * val)[..., None]
        alb = mix(alb, hcol, cv)
        hairm = np.maximum(hairm, cv)
        rough = mix(rough, np.float32(0.75), cv)
        nrm = mix(nrm, np.array([0, 0, 1], f32), cv * 0.7)
        cav = mix(cav, np.float32(1), cv)
    A8 = write(name, alb, nrm, cav, rough, hairm, occ)
    return A8


def tone_of(name):
    """The tone build() settles on, read back from the albedo at the neck."""
    B = skin.fields(); a = load_img(f'{OUT}/skin/{name}.webp', size=1024)
    return a[(B['dneck'] < 0.004) & skin.hmap().cov].mean(0)


def main(names=None):
    for n in names or LOOKS: print(n, build(n, debug=os.environ.get('DEBUG')), flush=True)


if __name__ == '__main__': main(sys.argv[1:])
