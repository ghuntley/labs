"""Bakes skin textures into the repacked atlas.

  python skin.py [OUT_DIR]

skin_*.webp   colour, brought to one common tone; the game tints it per person
skin_n.webp   normal xy and roughness (skin_nf for women, skin_no and skin_nof for older faces)
skin_h.webp   where hair grows on the skin: r heavy brows, g fine brows, b scalp
skin_h2.webp  r beard shadow, g how thinly the flesh covers (ears, nose, lips), b grime
"""
import os, sys, glob
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from kit import sstep, norm
from mh import SYS, SRC, DATA
from head import Head, ISLES, HEAD, AW, AH, isle_rect, remap, raster, hairline, sph, eyes, beard_field, opening, lips_of
from body import smooth, NB

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
BASE = np.array([0.80, 0.625, 0.545])  # sRGB tone of the average cheek


def src(n): return [f for f in glob.glob(f'{SYS}/skins/{n}/*.png') + glob.glob(f'{SRC}/skins0*_cc0/skins/{n}/*.png') if 'NRM' not in f and 'SPEC' not in f][0]


def to_img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def save(a, name, q=90, **kw):
    to_img(a).save(f'{OUT}/tex/{name}.webp', quality=q, method=5, **kw); print(name, os.path.getsize(f'{OUT}/tex/{name}.webp') // 1024, 'KB')


def atlas(path, mode='RGB', fill=0.0):
    im = Image.open(path).convert(mode); W, H = im.size; ch = len(mode)
    out = np.full((AH, AW, ch), fill)
    for i, ((x0, y0, x1, y1), _, _) in enumerate(ISLES):
        dx, dy, w, h = isle_rect(i)
        c = im.resize((w, h), Image.LANCZOS, box=(x0 * W, y0 * H, x1 * W, y1 * H))
        out[dy:dy + h, dx:dx + w] = (np.asarray(c, float) / 255).reshape(h, w, ch)
    return out[..., 0] if ch == 1 else out


def mask(n): return atlas(f'{DATA}/textures/mpfb_{n}.jpg', 'L')


def surface(h):
    """Position and normal of the head under every texel of the head island."""
    t = h.T[h.face_t]; key, inv = np.unique(t.ravel() * 100000 + h.TUV[h.face_t].ravel(), return_inverse=True); idx = key // 100000; inv = inv.reshape(-1, 3)
    uv = h.B.b.vt[key % 100000].copy(); uv[:, 1] = 1 - uv[:, 1]
    img, hit = raster(remap(uv, inv, True) * [AW, AH], inv, np.concatenate([h.v[idx], h.n[idx], hollows(h)[idx]], 1), AW, AH)
    _, (iy, ix) = ndimage.distance_transform_edt(~hit, return_indices=True)
    return img[iy, ix], hit


def hollows(h):
    """How far each vertex of the head lies in a hollow, at a fine and a broad scale."""
    A = h.B.adj; out = []
    for it, s in ((4, 0.0006), (24, 0.004)):
        d = ((smooth(h.v, A, it) - h.v) * h.n).sum(1) / (s * h.u)
        out.append(np.clip(smooth(d, A, 1), -2, 2))
    return np.stack(out, 1)


def noise(shape, s, seed):
    r = np.random.default_rng(seed); n = ndimage.gaussian_filter(r.standard_normal(shape), s, mode='wrap'); return (n - n.mean()) / n.std()


def fbm(shape, s, seed, o=4):
    n = sum(noise(shape, max(s / 2 ** i, 0.6), seed + i) * 0.55 ** i for i in range(o)); return n / n.std()


def gblur(a, s): return ndimage.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s)


class Face:
    """Landmarks and per-texel coordinates for one head."""
    def __init__(s, key):
        s.h = h = Head(key); eyes(h); img, s.hit = surface(h)
        s.p, s.n = img[..., :3], norm(img[..., 3:])
        s.cav, s.deep = gblur(img[..., 6], 1.5) * s.hit, gblur(img[..., 7], 3) * s.hit
        s.q = (s.p - [0, h.eye[1], h.eye[2]]) / h.u  # origin between the eyes
        s.x, s.y, s.z = np.abs(s.q[..., 0]), s.q[..., 1], s.q[..., 2]
        s.front = sstep(-0.06, -0.02, s.z) * s.hit
        s.ex = h.eye[0] / h.u; s.my = (h.mouth[1] - h.eye[1]) / h.u; s.cy = (h.chin - h.eye[1]) / h.u; s.ny = (h.nose[1] - h.eye[1]) / h.u
        s.mw = h.mouth_w / h.u; s.lw, s.lt, s.lb = lips_of(h)
        xs, top, bot = opening(h); s.lid = (xs / h.u + s.ex, top / h.u, bot / h.u)
        # texels per metre-ish, for drawing in face space
        s.line = hairline(h, s.p)

    def blob(s, x, y, rx, ry): return np.exp(-(((s.x - x) / rx) ** 2 + ((s.y - y) / ry) ** 2)) * s.front

    def over_lid(s):
        """Height above the upper lid and below the lower one, and how far along the opening."""
        xs, top, bot = s.lid
        return s.y - np.interp(s.x, xs, top), np.interp(s.x, xs, bot) - s.y, (s.x - xs[0]) / (xs[-1] - xs[0])

    def to_px(s, pts):
        """Maps points in face space (x, y) on the front of the face to texels."""
        from scipy.spatial import cKDTree
        if not hasattr(s, '_t'):
            m = s.hit & (s.n[..., 2] > 0.2) & (s.z > -0.05) & (np.abs(s.y) < 0.13)
            s._ij = np.argwhere(m); s._t = cKDTree(s.q[m][:, :2])
        d, i = s._t.query(pts, 4); w = 1 / (d + 2e-4); w /= w.sum(1, keepdims=True)
        return (s._ij[i][..., ::-1] * w[..., None]).sum(1)


def strokes(F, paths, width=1.0, ss=3):
    """Draws polylines given in face space into the atlas."""
    allp = np.concatenate([p for p, _ in paths]); px = F.to_px(allp)
    x0, y0 = np.floor(px.min(0)).astype(int) - 8; x1, y1 = np.ceil(px.max(0)).astype(int) + 8
    im = Image.new('L', ((x1 - x0) * ss, (y1 - y0) * ss)); d = ImageDraw.Draw(im); o = 0
    for p, a in paths:
        c = (px[o:o + len(p)] - [x0, y0]) * ss; o += len(p)
        d.line([tuple(v) for v in c], fill=int(255 * a), width=max(1, int(width * ss)), joint='curve')
    out = np.zeros((AH, AW)); out[y0:y1, x0:x1] = np.asarray(im.resize((x1 - x0, y1 - y0), Image.BOX), float) / 255
    return out


def brows(F, thick, arch, tilt, n, seed, lift=0.0, length=1.0, fill=0.6):
    r = np.random.default_rng(seed); paths = []
    x0, x1 = F.ex - 0.018, F.ex + 0.012 + 0.015 * length
    def mid(t): return 0.0150 + lift + arch * np.sin(np.pi * np.clip(t, 0, 1) ** 1.5 * 0.85) + tilt * (t - 0.3) - 0.004 * sstep(0.7, 1, t)
    def half(t): return thick * (1 - 0.72 * np.clip(t, 0, 1) ** 1.3)
    for sg in (1, -1):
        for _ in range(n):
            t = r.random() ** 1.1
            o = np.clip(r.normal(0, 0.55), -1.15, 1.15)
            x = x0 + (x1 - x0) * t; y = mid(t) + o * half(t)
            ang = 1.0 - 0.85 * sstep(0.0, 0.3, t) - 0.4 * sstep(0.6, 1, t) - o * 0.4 * sstep(0.1, 0.4, t) + r.normal(0, 0.12)
            L = r.uniform(0.004, 0.008) * (1 - 0.3 * t)
            u = np.linspace(-0.4, 0.6, 5)[:, None]
            p = np.array([x, y]) + np.array([np.cos(ang), np.sin(ang)]) * L * u
            paths.append((p * [sg, 1], r.uniform(0.5, 1.0)))
    s = strokes(F, paths, 0.8)
    t = (F.x - x0) / (x1 - x0); o = (F.y - mid(t)) / half(t)
    body = np.exp(-o ** 2 * 1.3) * sstep(-0.05, 0.25, t) * sstep(1.08, 0.8, t) * F.front
    return np.clip(gblur(s, 0.6) * (0.35 + 0.65 * np.clip(body * 1.6, 0, 1)) * 1.0 + body * fill, 0, 1)


def beard_mask(F):
    """Stubble over the jaw, chin and upper lip."""
    wob = (fbm(F.y.shape, 8, 3, 2) * 0.0015)[..., None] * [0, 1, 0]
    return beard_field(F.h, F.p + wob, 1.3) * F.hit


def hair_masks(Fm, Ff, lips):
    bm = brows(Fm, 0.0046, 0.003, 0.003, 2200, 1, fill=0.42)
    bf = brows(Ff, 0.0034, 0.0045, 0.003, 1800, 2, lift=0.0005, fill=0.4)
    edge = Fm.line + 0.0015 * fbm(Fm.y.shape, 6, 7, 3) + 0.0012 * noise(Fm.y.shape, 0.8, 8)
    scalp = sstep(-0.006, 0.016, edge) ** 1.3 * sstep(-0.13, -0.1, Fm.y) * (1 - sstep(0.1, 0.5, gblur(mask('ears'), 3)))
    dx, dy, w, h = isle_rect(HEAD); keep = np.zeros((AH, AW)); keep[dy:dy + h, dx:dx + w] = 1
    st = beard_mask(Fm)
    grain = np.clip(0.85 + 0.22 * noise((AH, AW), 0.7, 5) + 0.1 * fbm((AH, AW), 8, 6, 2), 0.3, 1.15)
    return np.stack([bm, bf, scalp * keep * gblur(Fm.hit * 1.0, 2), np.clip(st * grain, 0, 1)], -1)


def freckles(F, n, seed):
    r = np.random.default_rng(seed); out = np.zeros((AH, AW))
    clump = np.clip(1 + 0.6 * fbm((AH, AW), 10, seed + 1, 2), 0.1, 3)
    w = ((F.blob(0.032, -0.024, 0.028, 0.016) + F.blob(0, -0.02, 0.012, 0.016) + 0.06 * F.blob(0.03, 0.0, 0.05, 0.06)) * clump).ravel()
    for size, k in ((0.9, 1.0), (1.5, 0.5), (2.4, 0.15)):
        m = int(n * k); o = np.zeros(AH * AW); i = r.choice(len(w), m, p=w / w.sum()); np.add.at(o, i, r.uniform(0.3, 1, m))
        out += gblur(o.reshape(AH, AW), size) * 6.3 * size * size
    return np.clip(out, 0, 1)


def curve(a, b, c, n=14):
    a, b, c = map(np.asarray, (a, b, c)); u = np.linspace(0, 1, n)[:, None]
    return (1 - u) ** 2 * a + 2 * u * (1 - u) * b + u ** 2 * c


def lines(F, paths, width, blur):
    """Creases drawn on both sides of the face, fading at their ends."""
    out = []
    for p, a in paths:
        n = len(p)
        for i in range(0, n - 1, 2):
            t = (i + 1) / (n - 1); w = a * np.sin(np.pi * min(t, 1)) ** 0.7
            for sg in (1, -1): out.append((p[i:i + 3] * [sg, 1], w))
    s = strokes(F, out, width); return gblur(s, blur)


def creases(F, seed=1):
    """Folds every adult face has, and the finer lines that come with age."""
    r = np.random.default_rng(seed); ex, ny, my, lw = F.ex, F.ny, F.my, F.lw
    xs, top, bot = F.lid; x0, x1 = xs[0], xs[-1]
    fold = lines(F, [(curve((0.017, ny + 0.006), (lw + 0.012, ny - 0.016), (lw + 0.009, my - 0.012)), 1.0)], 2.5, 3.0)
    fold_hi = lines(F, [(curve((0.022, ny + 0.006), (lw + 0.018, ny - 0.014), (lw + 0.015, my - 0.010)), 1.0)], 4, 4.5)
    up, dn, t = F.over_lid(); along = sstep(-0.05, 0.25, t) * sstep(1.15, 0.85, t) * F.front
    lidc = np.exp(-((up - 0.0055 - 0.001 * np.sin(np.clip(t, 0, 1) * 3)) / 0.0012) ** 2) * along
    trough = lines(F, [(curve((x0 + 0.001, -0.006), (ex - 0.004, -0.017), (x1 + 0.002, -0.012)), 0.8)], 2, 2.5)
    chin = lines(F, [(curve((0.0, my - 0.017), (0.008, my - 0.017), (0.014, my - 0.021)), 0.8)], 2, 2.5)
    base = fold * 1.0 - fold_hi * 0.5 + lidc * 0.8 + trough * 0.6 + chin * 0.5
    P = []
    for k in range(4):  # forehead
        y = 0.030 + k * 0.0085 + r.normal(0, 0.001); L = r.uniform(0.03, 0.045)
        P.append((curve((0.002, y), (L * 0.5, y + r.uniform(0.002, 0.006)), (L, y - r.uniform(0, 0.004)), 20), r.uniform(0.5, 1)))
    for k in range(5):  # crow's feet
        a = -0.9 + k * 0.4 + r.normal(0, 0.08); d = np.array([np.cos(a), np.sin(a)]); o = np.array([x1 + 0.004, -0.002]) + d * 0.002
        P.append((curve(o, o + d * 0.006 + [0, 0.001], o + d * r.uniform(0.009, 0.014)), r.uniform(0.5, 0.9)))
    P.append((curve((0.006, 0.008), (0.008, 0.016), (0.006, 0.024)), 0.8))                       # glabella
    P.append((curve((x0 + 0.004, -0.009), (ex, -0.0125), (x1, -0.008)), 0.7))                     # under the eye
    P.append((curve((lw + 0.003, my - 0.002), (lw + 0.008, my - 0.014), (lw + 0.006, my - 0.028)), 0.8))  # marionette
    for k in range(6):  # cheeks
        o = np.array([r.uniform(0.035, 0.05), r.uniform(-0.05, -0.025)]); P.append((curve(o, o + [0.004, -0.008], o + [0.004, -0.018]), 0.4))
    aged = lines(F, P, 1.2, 1.4) * 1.3
    return base, aged


def spots(F, n, seed, size=2.0):
    r = np.random.default_rng(seed); w = (F.front * (0.2 + F.blob(0.04, -0.02, 0.03, 0.03) + F.blob(0.03, 0.04, 0.03, 0.015))).ravel()
    o = np.zeros(AH * AW); i = r.choice(len(w), n, p=w / w.sum()); o[i] = r.uniform(0.4, 1, n)
    return np.clip(gblur(o.reshape(AH, AW), size) * 6.3 * size * size, 0, 1)


def brand(F):
    """Kaladin's slave brands: two glyphs cut into the forehead."""
    r = np.random.default_rng(4); paths = []
    for cx in (-0.011, 0.011):
        c = np.array([cx, 0.039])
        for k in range(5):
            a = r.uniform(-1, 1, 2) * [0.007, 0.008]; b = r.uniform(-1, 1, 2) * [0.007, 0.008]
            m = (a + b) / 2 + r.normal(0, 0.003, 2); u = np.linspace(0, 1, 8)[:, None]
            paths.append((c + (1 - u) ** 2 * a + 2 * u * (1 - u) * m + u ** 2 * b, 1.0))
        paths.append((c + np.stack([np.zeros(8), np.linspace(-0.009, 0.009, 8)], 1), 1.0))
    return strokes(F, paths, 2.4)


def tone(a, F, lips, scalp, contrast=1.0, sat=1.0, keep=0.7):
    cheek = (F.blob(0.035, -0.03, 0.02, 0.015) + F.blob(0.02, 0.04, 0.03, 0.012)) > 0.5
    ref = np.median(a[cheek], 0)
    lin = (a ** 2.2) / (ref ** 2.2)
    l = lin.mean(2, keepdims=True)
    lin = l + (lin - l) * sat
    lin = np.maximum(lin, 0) ** contrast
    # no painted hair on the scalp: the game adds its own
    sc = np.clip(gblur(scalp, 14) * 2.2, 0, 1)[..., None]
    # even out only the broadest drift in tone, which differs between sources
    w = (F.hit & (scalp < 0.1))[..., None] * 1.0; low = gblur(lin * w, 60) / np.maximum(gblur(w, 60), 1e-3)
    lin = lin / np.maximum(low, 0.3) ** ((1 - keep) * np.clip(gblur(w, 60) * 3, 0, 1))
    return lin * (1 - sc) + 0.97 * sc


def out_col(lin): return np.clip((np.maximum(lin, 0) * BASE ** 2.2) ** (1 / 2.2), 0, 1)


def tint(lin, m, c): return lin * (1 - m[..., None] * np.array(c))


def main():
    os.makedirs(f'{OUT}/tex', exist_ok=True)
    Fm, Ff = Face('m'), Face('f')
    lips, lids, ears, nails, mouth = mask('lips'), mask('eyelids'), mask('ears'), mask('fingernails'), mask('inside-mouth')
    H = hair_masks(Fm, Ff, lips); save(H[..., :3], 'skin_h', 90)
    grime = np.clip(fbm((AH, AW), 30, 51) * 0.3 + 0.25 + 0.5 * Fm.blob(0.04, -0.035, 0.03, 0.03) + 0.3 * Fm.blob(0.02, 0.04, 0.04, 0.015), 0, 1) * (0.8 + 0.2 * np.clip(noise((AH, AW), 3, 52), -1, 1))
    thin = np.clip(gblur(ears, 6) * 1.3 + Fm.blob(0, Fm.ny + 0.002, 0.016, 0.012) * 0.8 + gblur(lips, 3) * 0.5 + Fm.blob(0.04, -0.03, 0.02, 0.018) * 0.25 + gblur(lids, 4) * 0.6, 0, 1)
    dx, dy, w, h = isle_rect(2); thin[dy:dy + 530, dx:] = 0.35
    save(np.stack([H[..., 3], thin, grime], -1), 'skin_h2', 85)
    scalp = H[..., 2]
    L = lambda n, F=Fm, **k: tone(atlas(src(n)), F, lips, scalp, **k)
    C = {id(F): creases(F, s) for F, s in ((Fm, 1), (Ff, 2))}

    def finish(lin, F, seed, blush=1.0, under=1.0, lip=1.0, age=0.3, weather=0.5, male=None):
        male = F is Fm if male is None else male
        base, aged = C[id(F)]
        # blood and pigment lie unevenly under the skin, at several scales
        n1, n2, n3 = fbm((AH, AW), 22, seed), fbm((AH, AW), 7, seed + 1, 3), fbm((AH, AW), 2.2, seed + 2, 2)
        lin = lin * (1 + (0.025 + 0.015 * weather) * n1[..., None] * [0.6, 1, 1.05] + 0.015 * n2[..., None] * [0.5, 1, 1] + 0.01 * n3[..., None] * [0.7, 1, 1])
        # the three zones of a face: golden brow, flushed middle, cooler jaw
        lin = tint(lin, F.blob(0.0, 0.04, 0.06, 0.02) * 0.8, [0.0, 0.03, 0.10])
        red = (F.blob(0.04, -0.028, 0.022, 0.017) * 0.9 + F.blob(0, F.ny + 0.004, 0.014, 0.013) * 0.8 + gblur(ears, 4) * 0.9 + F.blob(0, F.cy + 0.014, 0.016, 0.01) * 0.4) * blush
        red = red * np.clip(1 + 0.35 * n2, 0.3, 1.8)
        lin = tint(lin, red, [-0.02, 0.13, 0.11])
        jaw = sstep(F.my + 0.03, F.my - 0.01, F.y) * sstep(F.cy - 0.04, F.cy - 0.01, F.y) * F.hit
        lin = tint(lin, jaw * (1.0 if male else 0.4), [0.08, 0.05, 0.02])
        # temples and the hollow under the cheekbone
        lin = tint(lin, F.blob(0.062, 0.012, 0.012, 0.018) + F.blob(0.048, -0.055, 0.014, 0.016) * (0.5 + age), [0.05, 0.06, 0.05])
        # eyes sit in their sockets
        up, dn, t = F.over_lid(); along = sstep(-0.3, 0.1, t) * sstep(1.3, 0.9, t) * F.front
        sock = np.clip(F.blob(F.ex, 0.0, 0.022, 0.014) * 1.5, 0, 1)[..., None]
        lin = lin + (np.maximum(lin, 0.75 + 0.25 * lin) - lin) * sock * 0.7
        lin = tint(lin, F.blob(F.ex - 0.004, -0.012, 0.014, 0.0065) * under, [0.07, 0.10, 0.07])
        lin = tint(lin, F.blob(F.ex - 0.014, -0.002, 0.006, 0.008) * under, [0.08, 0.11, 0.09])
        lin = tint(lin, np.exp(-((up - 0.004) / 0.004) ** 2) * along * 0.8, [0.06, 0.11, 0.10])
        lash = np.exp(-(np.maximum(up, 0) / (0.0011 if male else 0.0016)) ** 2) * (up > -0.002) * sstep(-0.1, 0.2, t) * sstep(1.12, 0.95, t) * F.front
        low = np.exp(-(np.maximum(dn, 0) / 0.0012) ** 2) * (dn > -0.002) * along
        lin = tint(lin, lash * (0.55 if male else 0.8), [0.75, 0.8, 0.8])
        lin = tint(lin, low, [0.15, 0.32, 0.3])
        # folds and hollows
        cav = np.clip(F.cav, 0, 1.5) * 0.5 + np.clip(F.deep, 0, 1.5) * 0.5
        lin = tint(lin, cav * (1 - lips) * (1 - lids) * (1 - sock[..., 0] * 0.7), [0.08, 0.11, 0.11])
        lin = tint(lin, np.clip(base, 0, 1.5) * (0.2 + 0.7 * age), [0.13, 0.17, 0.17])
        lin = tint(lin, aged * sstep(0.3, 1.0, age), [0.16, 0.21, 0.21])
        if weather > 0.3: lin = tint(lin, spots(F, int(30 * weather + 60 * age), seed + 5, 2.0 + 1.5 * age) * (0.25 + 0.4 * age), [0.12, 0.2, 0.24])
        lin = tint(lin, spots(F, 2, seed + 9, 1.1) * 0.5, [0.4, 0.5, 0.5])
        lp = gblur(lips, 1.5)[..., None]; g = lin.mean(2, keepdims=True)
        lin = lin * (1 - lp) + (g + (lin - g) * lip * 0.8) * lp
        lin = tint(lin, lp[..., 0], [0.0, 0.0, -0.02] if male else [0.0, 0.03, 0.0])
        # the inner roll of the lips lies in shadow
        inner = gblur(lips, 1.5) * np.maximum(sstep(0.9, 0.4, F.n[..., 2]), 0.6 * sstep(0.006, 0.0, np.abs(F.y - F.my))) * sstep(0.012, 0.004, np.abs(F.y - F.my))
        lin = tint(lin, inner, [0.5, 0.68, 0.68])
        return lin * (1 - mouth[..., None]) + mouth[..., None] * np.array([0.12, 0.035, 0.04])

    def detail(a, k=1.1):
        """Brings out the grain of the photograph."""
        return np.maximum(a + (a - gblur(a, 5)) * (k - 1) * 2, 0)

    m1 = detail(L('young_asian_male', contrast=1.05) * 0.75 + L('young_caucasian_male2') * 0.25)
    save(out_col(finish(m1, Fm, 100, 0.8, 1.0, 0.8, 0.3)), 'skin_m')
    m2 = detail(L('middleage_asian_male', contrast=1.1))
    save(out_col(finish(m2, Fm, 200, 1.0, 1.2, 0.8, 0.55, 0.8)), 'skin_m2')
    m3 = detail(L('middleage_caucasian_male', contrast=1.1))
    save(out_col(finish(m3, Fm, 250, 1.1, 1.0, 0.8, 0.45, 0.7)), 'skin_m3')
    o1 = detail(L('middleage_caucasian_male', contrast=1.15) * 0.4 + L('onlytheghosts_old_eurasian_male', contrast=1.1) * 0.6)
    save(out_col(finish(o1, Fm, 300, 1.0, 1.4, 0.7, 0.9, 1.0)), 'skin_o')
    o2 = L('old_asian_male', contrast=1.05, sat=0.9)
    save(out_col(finish(o2, Fm, 400, 0.8, 1.4, 0.7, 1.0, 0.8)), 'skin_o2')
    b = brand(Fm); k = finish(m1, Fm, 500, 0.8, 1.5, 0.8, 0.35, 0.8)
    k = k * (1 - gblur(b, 5)[..., None] * np.array([0.04, 0.2, 0.2])) * (1 - gblur(b, 1.6)[..., None] * np.array([0.14, 0.3, 0.3]))
    save(out_col(k), 'skin_k')
    f1 = detail(L('onlytheghosts_young_eurasian_female', Ff, contrast=1.1), 1.2)
    save(out_col(finish(f1, Ff, 600, 1.0, 0.7, 1.0, 0.25, 0.3)), 'skin_f')
    f2 = detail(L('young_asian_female', Ff, contrast=1.1) * 0.7 + L('cutoff3d_indian_female_skin', Ff, sat=0.8, contrast=0.8) * 0.3, 1.2)
    save(out_col(finish(f2, Ff, 700, 0.9, 0.7, 1.0, 0.3, 0.3)), 'skin_f2')
    f5 = detail(L('middleage_asian_female', Ff, contrast=1.1), 1.2)
    save(out_col(finish(f5, Ff, 750, 1.0, 0.9, 0.95, 0.5, 0.6)), 'skin_f4')
    fr = freckles(Ff, 650, 3)
    f3 = finish(detail(L('young_caucasian_female2', Ff, contrast=1.05, sat=1.0), 1.15), Ff, 800, 1.0, 0.6, 0.8, 0.15, 0.2)
    f3 = tint(f3, fr, [0.11, 0.21, 0.26]); f3 = tint(f3, gblur(fr, 8) * 1.2, [0.05, 0.12, 0.14])
    save(out_col(f3), 'skin_f3')
    f4 = detail(L('onlytheghosts_middle_aged_eurasian_female', Ff, contrast=1.15), 1.2)
    save(out_col(finish(f4, Ff, 900, 0.9, 1.2, 0.9, 0.8, 0.6)), 'skin_of')
    c1 = L('young_caucasian_female', Ff, contrast=0.75) * 0.5 + L('young_asian_female', Ff, contrast=0.75) * 0.5
    save(out_col(finish(gblur(c1, 1.2), Ff, 950, 1.2, 0.2, 0.8, 0.0, 0.0)), 'skin_c')

    # relief and roughness
    mf = f'{SRC}/skins02_cc0/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage'
    grain = atlas(mf + '_NRM.png')[..., :2] * 2 - 1; grain = grain - gblur(grain, 8)
    spec = atlas(mf + '_SPEC.png', 'L'); spec = np.clip((spec - gblur(spec, 20)) * 2, -0.3, 0.3)
    for name, F, lin, k, g, age in (('skin_n', Fm, m1, 2.0, 0.8, 0.35), ('skin_no', Fm, o1, 2.4, 1.0, 1.0), ('skin_nf', Ff, f1, 1.6, 0.5, 0.25), ('skin_nof', Ff, f4, 2.2, 0.7, 0.8)):
        base, aged = C[id(F)]
        oily = np.clip(F.blob(0, 0.035, 0.035, 0.015) + F.blob(0, -0.02, 0.01, 0.025) + F.blob(0.035, -0.02, 0.015, 0.01) * 0.7 + F.blob(0, F.cy + 0.012, 0.015, 0.01) * 0.5, 0, 1)
        rough = 0.58 - 0.13 * oily + 0.04 * fbm((AH, AW), 10, 31) - spec * 0.25 + 0.05 * age
        rough = rough * (1 - lips) + 0.4 * lips; rough = rough * (1 - nails) + 0.3 * nails; rough = rough * (1 - lids) + 0.25 * lids
        l = lin.mean(2); hgt = ((l - gblur(l, 6)) * 1.0 + (l - gblur(l, 1.5)) * 0.5) * k
        hgt = hgt - base * (0.2 + age) * 3 - aged * sstep(0.3, 1.0, age) * 1.2
        # fine upright lines across the lips
        hgt = hgt + lips * np.sin(F.q[..., 0] * 5000 + 3 * fbm((AH, AW), 6, 8, 2)) * 0.12
        hgt = hgt * (1 - scalp) * (1 - 0.7 * lids)
        dx = ndimage.sobel(hgt, 1) / 4; dy = ndimage.sobel(hgt, 0) / 4
        gm = (g * (1 - scalp) * (1 - 0.8 * lids) * (1 - 0.5 * lips))[..., None]
        nxy = np.stack([-dx, dy], -1) + grain * gm
        n = norm(np.concatenate([nxy, np.ones_like(dx)[..., None]], -1))
        save(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough], -1), name, 85)


if __name__ == '__main__': main()
