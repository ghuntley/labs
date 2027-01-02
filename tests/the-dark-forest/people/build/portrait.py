"""Turns a fitted portrait into skin maps in the head's UV layout: projection, de-lighting, completion of
what the camera did not see, and relief, cavity and roughness derived from the photograph."""
import functools, os
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
import model, lids, skin
from skin import blur, mblur, lum, soft_clip, blob

N = skin.N


def load_fit(name): return dict(np.load(f'{WORK}/fit/{name}.npz'))
def photo(name): return load_img(f'{SRC}/faces/{name}.jpg', 'RGB', 1024).astype(np.float32)


def to_lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def to_srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def snap(f):
    """Pull the projected vertices onto the landmarks actually seen, so that lids and lips line up exactly."""
    H = model.head(); ci = f['ci']; k = H.g('skin')[ci]
    v2 = f['v2'].astype(float); r = (f['seen'] - f['fit2']).astype(float)[k]
    r = np.clip(r, -8, 8)
    src = f['fit2'][k].astype(float)
    tree = cKDTree(src)
    d, i = tree.query(v2, k=12)
    w = np.exp(-(d / 18.0) ** 2)
    off = (r[i] * w[..., None]).sum(1) / (w.sum(1, keepdims=True) + 0.5)
    return v2 + off


def project(f, img, n=N, extra=None):
    """Per texel: colour seen in the photograph, how squarely it was seen, and the camera-space normal."""
    H = model.head(); m = skin.hmap(n)
    Vc = f['Vc'].astype(float); v2 = snap(f)
    T = np.concatenate([m.ST, H.T[H.faces(H.g('eye_exteriors'))]])
    S = 2; W = img.shape[1] * S
    _, _, zb = raster(np.c_[v2 * S, Vc[:, 2]], T, W, W)
    zb = np.where(np.isfinite(zb), zb, 9.0)
    Nc = vnormals(Vc, m.ST)
    P = m.get(Vc, m.ST); Q = m.get(v2, m.ST); Nn = norm(m.get(Nc, m.ST))
    view = -norm(P); facing = (Nn * view).sum(1)
    z = zb[np.clip((Q[:, 1] * S).astype(int), 0, W - 1), np.clip((Q[:, 0] * S).astype(int), 0, W - 1)]
    # tolerance grows with slope
    vis = (P[:, 2] - z) < 0.0025 + 0.004 * (1 - np.clip(facing, 0, 1))
    # stay off the silhouette, where background bleeds in
    sil = ndimage.distance_transform_edt(zb < 8) / S
    edge = sil[np.clip((Q[:, 1] * S).astype(int), 0, W - 1), np.clip((Q[:, 0] * S).astype(int), 0, W - 1)]
    def grab(a):
        mx = np.zeros((n, n), np.float32); my = np.zeros((n, n), np.float32)
        mx[m.cov] = Q[:, 0] - 0.5; my[m.cov] = Q[:, 1] - 0.5
        o = cv2.remap(np.asarray(a, np.float32), mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        return m.dilate(o).astype(float)
    out = dict(col=np.clip(grab(img), 0, 1), facing=m.img(facing), vis=m.img(vis.astype(float)), edge=m.img(edge), Nc=norm(m.img(Nn)))
    if extra is not None: out['extra'] = grab(extra)
    return out


def sh9(n):
    x, y, z = n[..., 0], n[..., 1], n[..., 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def delight(lin, Nc, w, ao, k=0.8):
    """Remove the broad shading of the capture light, fitted as low-order spherical harmonics plus occlusion."""
    L = np.log(lum(lin) + 0.01)
    A = np.concatenate([sh9(Nc), np.log(np.clip(ao, 0.2, 1))[..., None]], -1)
    sel = (w > 0.6).ravel(); idx = np.where(sel)[0][::7]
    X = A.reshape(-1, A.shape[-1])[idx]; y = L.ravel()[idx]
    reg = np.diag([0] + [0.02] * 8 + [0.05]) * len(idx)
    wt = np.ones(len(idx))
    for _ in range(4):
        c = np.linalg.solve((X * wt[:, None]).T @ X + reg, (X * wt[:, None]).T @ y)
        r = y - X @ c; s = 1.5 * np.median(np.abs(r)) + 1e-3
        wt = 1 / (1 + (r / s) ** 2)
    shade = A @ c - c[0]
    shade = blur(np.clip(shade - np.median(shade.ravel()[idx]), -0.45, 0.35), 6)
    return lin / np.exp(shade * k)[..., None]


def fill(a, w):
    """Extend colours into the gaps with a push-pull pyramid."""
    levels = [(a * w[..., None], w)]
    while levels[-1][1].shape[0] > 4:
        c, q = levels[-1]; h = c.shape[0] // 2
        levels.append((cv2.resize(c.astype(np.float32), (h, h), interpolation=cv2.INTER_AREA).astype(float), cv2.resize(q.astype(np.float32), (h, h), interpolation=cv2.INTER_AREA).astype(float)))
    c, q = levels[-1]; cur = c / np.maximum(q, 1e-6)[..., None]
    mean = (a * w[..., None]).sum((0, 1)) / max(w.sum(), 1e-6); cur[q < 1e-4] = mean
    for c, q in levels[-2::-1]:
        h = q.shape[0]; up = cv2.resize(cur.astype(np.float32), (h, h), interpolation=cv2.INTER_LINEAR).astype(float)
        up = blur(up, 1.0)
        t = np.clip(q * 1.5, 0, 1)[..., None]
        cur = lerp(up, c / np.maximum(q, 1e-6)[..., None], t)
    return cur


@functools.lru_cache(None)
def zones(n=N):
    F = skin.fields(n); C = skin.common(n); P = F['P'].astype(float)
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    th = np.arctan2(x, z - 0.02)
    ext = 1 - F['inside'].astype(float)
    dedge = np.minimum(F['dup'], F['dlo']).astype(float)
    brow = np.clip(1.8 * blob(P, [0.034, 0.320, 0.11], [0.032, 0.012, 0.06]), 0, 1)
    return dict(P=P, x=x, y=y, z=z, th=th, ext=ext, dedge=dedge, brow=brow, F=F, C=C)


def measure(f, img):
    """Colours of the iris and of the hair above the forehead, read off the photograph (sRGB)."""
    H = model.head(); v2 = f['v2']; yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]]
    out = []
    for side in ('left_eye', 'right_eye'):
        ir = H.g('iris' + 'es') & H.g(side); pu = H.g('pupils') & H.g(side)
        c = v2[ir].mean(0); R = np.ptp(v2[ir][:, 0]) / 2
        r = np.hypot(xx - c[0], yy - c[1]) / R
        k = (r > 0.5) & (r < 0.85) & (np.abs(yy - c[1]) < R * 0.35)
        px = img[k]; l = lum(px)
        out.append(np.median(px[(l > np.percentile(l, 15)) & (l < np.percentile(l, 75))], 0))
    ext = H.g('skin_exterior'); V = H.V
    brow = np.where(ext & (np.abs(V[:, 0]) < 0.01) & (np.abs(V[:, 1] - 0.36) < 0.004) & (V[:, 2] > 0.08))[0]
    top = np.where(ext)[0][np.argmax(V[ext][:, 1])]
    c = v2[brow].mean(0); t = v2[top]
    hgt = c[1] - t[1]
    box = img[int(max(0, t[1] - hgt * 0.1)):int(t[1] + hgt * 0.45), int(c[0] - hgt * 0.5):int(c[0] + hgt * 0.5)].reshape(-1, 3)
    bg = img[20, 20]; box = box[np.abs(box - bg).sum(1) > 0.12]
    return dict(iris=np.mean(out, 0), hair=np.median(box, 0) if len(box) > 50 else None)


def bake(name, o=None, n=N):
    """-> dict(alb, nrm (nx, ny, cavity), tone, iris, hair). o: per-person adjustments."""
    o = o or {}
    Z = zones(n); F, C, P = Z['F'], Z['C'], Z['P']; x, y, z, th, ext, dedge = (Z[k] for k in ('x', 'y', 'z', 'th', 'ext', 'dedge'))
    f = load_fit(o.get('src', name)); img = photo(o.get('src', name))
    pr = project(f, img, n)
    lin = to_lin(pr['col'])
    fem = o.get('fem', False); age = o.get('age', 0.0); beard = o.get('beard', 0.0)

    # where the photograph is trusted
    side = o.get('side', 1.05)
    hl = skin.hairline(P)
    ears = np.clip(blur(F['ears'], 4) * 2.5, 0, 1)
    low = ss(0.165, 0.200, y + 0.12 * np.maximum(z - 0.06, 0)) * ss(-0.75, -0.35, F['N'][..., 1]) if not beard else ss(0.135, 0.175, y)
    # the temples turn away sooner than the cheeks
    lim = side - 0.3 * ss(0.27, 0.33, y)
    region = ss(lim + 0.15, lim - 0.25, th) * low * (1 - ears) * ext * ss(-0.01, 0.04, z)
    seen = pr['vis'] * ss(4, 18, pr['edge'])
    w = ss(0.15, 0.5, pr['facing']) * seen * region
    # small occluded pockets inside the face (nostrils, lip seam) are filled from around them
    core = blur(ss(0.8, 0.5, th) * ss(0.20, 0.225, y) * ss(0.36, 0.34, y), 6) * ext
    w = np.maximum(w, pr['vis'] * core * ss(0.0, 0.2, pr['facing']))
    # only what joins the face itself; stray patches on the neck are dropped
    lab, nl = ndimage.label(w > 0.3)
    if nl > 1:
        big = np.argmax(np.bincount(lab.ravel())[1:]) + 1
        w = w * blur(ndimage.binary_dilation(lab == big, iterations=12).astype(float), 4)
    w = blur(w, 1.5) * ext
    w *= ss(0.0006, 0.0022, dedge)  # keep the eyeball out of the lids

    ref = ((C['z_cheek'] > 0.35) | (C['z_fore'] > 0.5)) & (w > 0.8)
    if beard: ref = ((C['z_fore'] > 0.4) | ((C['z_cheek'] > 0.3) & (y > 0.275))) & (w > 0.8)
    if ref.sum() < 500: ref = (F['face'] > 0.8) & (w > 0.6)
    tone = np.median(lin[ref], 0)
    L = lum(lin)
    jawz = np.clip(C['z_jaw'] * 1.5, 0, 1) * (0 if fem else 1)
    skinlike = ss(0.45, 0.7, L / lum(tone)) * (1 - Z['brow']) * (1 - C['lipz']) * ss(0.008, 0.016, dedge) * (1 - jawz * 0.8)
    ao = np.clip(F['wide'], 0.2, 1).astype(float)
    lin = delight(lin, pr['Nc'], w * skinlike * (F['face'] > 0.3), ao, o.get('delight', 0.8))
    tone = np.median(lin[ref], 0)

    # exposure and grade of the albedo
    target = o.get('level', 0.30)
    gain = (target / lum(tone)) ** o.get('norm', 0.3)
    lin = lin * gain; tone = tone * gain
    if 'tint' in o: t = np.array(o['tint']); lin = lin * t; tone = tone * t
    sat = o.get('sat', 1.0)
    if sat != 1.0:
        l = lum(lin)[..., None]; lin = np.maximum(l + (lin - l) * sat, 0); tone = lum(tone) + (tone - lum(tone)) * sat

    # hair over the forehead and temples is left to the groom
    rel = lum(lin) / lum(tone)
    chroma = lin / (lin.sum(-1, keepdims=True) + 1e-4); tc = tone / tone.sum()
    odd = np.maximum(ss(0.82, 0.62, rel), ss(0.03, 0.06, np.abs(chroma - tc).sum(-1)))
    odd = np.maximum(odd, ss(1.5, 2.0, rel))
    brows = np.clip(2.0 * blob(P, [0.032, 0.320, 0.11], [0.026, 0.010, 0.08]), 0, 1) * ss(0.062, 0.054, x)
    nearhair = np.maximum(ss(-0.04, -0.015, hl + 0.02 * ss(0.4, 0.8, th)), ss(0.5, 0.75, th) * ss(0.27, 0.30, y)) * (1 - brows)
    hairy = np.clip(blur(odd * nearhair, 7) * 3.0, 0, 1)
    w = w * (1 - hairy) * ss(0.012, -0.004, hl + o.get('hl', 0.0))

    # nostrils and the hollow under the nose keep only part of their darkness
    nost = np.clip(blur(C['nostril'], 5) * 2.5 + 0.6 * blob(P, [0.008, 0.256, 0.13], [0.012, 0.006, 0.02]), 0, 1)
    rel = lum(lin) / lum(tone)
    lift = np.maximum(1, (0.42 / np.maximum(rel, 0.03)) ** 0.8)
    lift = np.where(rel < 0.42, lift, 1.0)
    lin = lin * lerp(1.0, lift, nost)[..., None]
    # even out broad shading left along the jaw and the sides of the face, keeping fine detail
    rim = np.maximum(ss(0.225, 0.195, y), ss(lim - 0.45, lim, th)) * (1 - beard * np.clip(C['z_jaw'] * 2, 0, 1)) * (1 - C['lipz'])
    broad = lum(mblur(lin, w, 16)) / lum(tone)
    want = 0.92 if fem else 0.84
    lin = lin * lerp(1.0, np.clip((want / np.maximum(broad, 0.2)) ** 0.7, 0.85, 1.6), rim)[..., None]

    # what the camera missed: colours carried outward, then a plain skin of the same tone
    rel = lum(lin) / lum(tone)
    clean = w * ss(0.4, 0.65, rel) * ss(1.6, 1.3, rel) * (1 - C['lipz']) * ss(0.006, 0.012, dedge) * (1 - Z['brow'])
    if beard: clean = clean * (1 - jawz * beard)
    base, _ = skin.albedo(name, to_srgb(tone), fem, age, n=n)
    base = to_lin(base)
    carried = blur(fill(lin, clean), 14)
    carried = np.clip(carried, tone * 0.6, tone * 1.25)
    near = np.clip(blur(clean, 60) * 3.0, 0, 1)[..., None]
    grain_ = np.exp(borrowed_grain(lin, w, n) * o.get('grain', 0.8))[..., None]
    under = lerp(base, carried * (base / np.maximum(blur(base, 8), 1e-3)), near * 0.85) * grain_
    if age > 0.3:  # lined skin keeps some of its creasing around the sides of the head
        cr = borrowed_grain(lin, w, n, 70, 9) * (age - 0.3) * 1.3
        under = under * np.exp(cr)[..., None]
    pocket = fill(lin, w)
    under = lerp(under, pocket, (core * ss(0.0, 0.003, dedge))[..., None])
    # two-band blend: broad tone crosses over gently, fine detail quickly
    ws = np.minimum(w, blur(w, 8) * 1.15)
    wl = np.minimum(blur(w, 22), 1.0)
    wl = np.maximum(wl, w * core)
    fine_w = np.maximum(ws, w * core)
    lo_p = mblur(lin, w, 14); lo_u = blur(under, 14)
    lo_p = lerp(lo_u, lo_p, np.clip(blur(w, 14) * 4, 0, 1)[..., None])
    hi = lerp(under / np.maximum(lo_u, 1e-4), lin / np.maximum(lo_p, 1e-4), fine_w[..., None])
    col = lerp(lo_u, lo_p, wl[..., None]) * hi
    col = lerp(col, lerp(under, lin, w[..., None]), core[..., None])

    col = finish_eyes(col, tone, fem, n, o)
    col = lerp(col, np.array([0.07, 0.012, 0.01]), F['sock'][..., None].astype(float))
    col = lerp(np.ones_like(col) * tone, col, ss(0.0, 0.03, F['dneck'])[..., None])

    # relief from the photograph
    l = np.log(lum(col) + 0.02)
    fine = l - blur(l, 2.0); mid = blur(l, 2.0) - blur(l, 7.0)
    hairm = hair_mask(col, tone, n, fem, beard)
    calm = (1 - 0.7 * hairm) * ss(0.002, 0.008, dedge) * ext * (1 - 0.7 * nost) * (1 - 0.5 * np.clip(C['z_nose'], 0, 1)) * (0.3 + 0.7 * w)
    rk = o.get('relief', 1.0) * (0.8 + 0.6 * age)
    h = (soft_clip(fine, 0.25) * 2.4 + soft_clip(mid, 0.2) * 3.5) * calm * rk
    h += skin.lip_lines(n) * C['lips'] * 0.25
    h = h * ss(0.0, 0.03, F['dneck'])
    nrm = height_to_normal(h, 1.0)
    cav = np.clip(1 + np.minimum(soft_clip(fine, 0.3), 0.05) * 2.0 * calm, 0.65, 1)
    cav = cav * (1 - 0.7 * hairm)   # below about 0.6 the shader reads hair: rougher, less scattering
    return dict(alb=to_srgb(col), nrm=np.stack([nrm[..., 0], nrm[..., 1], cav], -1), tone=to_srgb(tone), w=w, raw=pr['col'], **measure(f, img))


def borrowed_grain(lin, w, n, r=40, s=3):
    """A tile of real pore texture cut from the best-seen cheek, repeated over the map."""
    Z = zones(n); C = Z['C']
    score = blur((C['z_cheek'] + C['z_fore']) * w, 20)
    cy, cx = np.unravel_index(np.argmax(score), score.shape)
    cy, cx = np.clip(cy, r, n - r), np.clip(cx, r, n - r)
    l = np.log(lum(lin[cy - r:cy + r, cx - r:cx + r]) + 0.02)
    g = soft_clip(l - blur(l, s), 0.12 if s < 5 else 0.2)
    t = np.block([[g, g[:, ::-1]], [g[::-1], g[::-1, ::-1]]])
    reps = n // t.shape[0] + 1
    return np.tile(t, (reps, reps))[:n, :n]


def hair_mask(col, tone, n, fem, beard=0.0):
    """Brows, lashes and beard in the albedo."""
    Z = zones(n); C = Z['C']
    d = lum(col) / lum(tone)
    dark = ss(0.75, 0.4, d)
    jaw = 0 if fem else np.clip(C['z_jaw'] * 1.6, 0, 1)
    where = np.clip(Z['brow'] * 1.5 + ss(0.008, 0.003, Z['dedge']) + jaw, 0, 1)
    return np.maximum(dark * where * (0.5 + 0.5 * np.clip(Z['brow'] * 1.5 + ss(0.008, 0.003, Z['dedge']), 0, 1)), jaw * beard) * (1 - C['lips'])


def finish_eyes(col, tone, fem, n, o):
    Z = zones(n); F, ext = Z['F'], Z['ext']
    along = ss(0.002, 0.009, F['dcorner'])
    isup = ss(-0.001, 0.001, F['dlo'] - F['dup'])
    lash = ss(0.0042, 0.0016, F['dup']) * ext * along * isup
    lash2 = np.exp(-((F['dlo'] - 0.0024) / 0.0011) ** 2) * ext * along * (1 - isup)
    dark = tone * np.array([0.10, 0.07, 0.06])
    col = lerp(col, np.minimum(col, dark * 1.5), np.clip((0.8 if fem else 0.6) * lash + 0.2 * lash2, 0, 1)[..., None])
    wet = lerp(tone, to_lin(np.array([0.70, 0.42, 0.39])), 0.5)
    water = np.exp(-(F['dlo'] / 0.0013) ** 2) * (1 - isup)
    col = lerp(col, wet, (np.clip(water, 0, 1) * 0.6)[..., None])
    car = np.exp(-(F['dcorner'] / 0.0028) ** 2)
    col = lerp(col, wet * 0.85, (car * 0.5)[..., None])
    return lerp(col, wet * 0.5, (F['socket'] * 0.9)[..., None])


def preview(name, r, V=None):
    H = model.head(); m = skin.hmap()
    if V is None: V = H.shape(load_fit(name)['ident'])
    mesh = dict(V=V[m.src], T=m.T, uv=m.uv, tex=r['alb'], N=vnormals(V, m.ST)[m.src], spec=0.03)
    return [render(mesh, yaw=a, center=[0, 0.275, 0.04], extent=0.27) for a in (0, 0.6, 1.4)]


if __name__ == '__main__':
    import sys
    for nm in sys.argv[1:]:
        r = bake(nm)
        save_img(sheet(preview(nm, r) + [cv2.resize(r['alb'], (512, 512)), cv2.resize(r['nrm'], (512, 512))], 5), f'{WORK}/p_{nm}.jpg')
        save_img(r['alb'], f'{WORK}/a_{nm}.png'); save_img(r['nrm'], f'{WORK}/n_{nm}.png')
