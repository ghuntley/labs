"""Bakes skin textures into the repacked atlas.

  python skin.py [OUT_DIR]

skin_*.webp   colour, brought to one common tone; the game tints it per person
skin_n.webp   normal xy and roughness (skin_no for older faces)
skin_h.webp   where hair grows on the skin: r heavy brows, g fine brows, b scalp
skin_h2.webp  r beard shadow, g moustache and chin, b grime
"""
import os, sys, glob
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from kit import sstep, norm
from mh import SYS, SRC, DATA
from head import Head, ISLES, HEAD, AW, AH, isle_rect, remap, raster, hairline, sph, eyes, beard_field

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
BASE = np.array([0.80, 0.64, 0.56])  # sRGB tone of the average cheek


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
    img, hit = raster(remap(uv, inv, True) * [AW, AH], inv, np.concatenate([h.v[idx], h.n[idx]], 1), AW, AH)
    _, (iy, ix) = ndimage.distance_transform_edt(~hit, return_indices=True)
    return img[iy, ix], hit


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
        s.q = (s.p - [0, h.eye[1], h.eye[2]]) / h.u  # origin between the eyes
        s.x, s.y, s.z = np.abs(s.q[..., 0]), s.q[..., 1], s.q[..., 2]
        s.front = sstep(-0.06, -0.02, s.z) * s.hit
        s.ex = h.eye[0] / h.u; s.my = (h.mouth[1] - h.eye[1]) / h.u; s.cy = (h.chin - h.eye[1]) / h.u; s.ny = (h.nose[1] - h.eye[1]) / h.u
        s.mw = h.mouth_w / h.u
        # texels per metre-ish, for drawing in face space
        s.line = hairline(h, s.p)

    def blob(s, x, y, rx, ry): return np.exp(-(((s.x - x) / rx) ** 2 + ((s.y - y) / ry) ** 2)) * s.front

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
    return np.clip(gblur(s, 0.6) * (0.35 + 0.65 * np.clip(body * 1.6, 0, 1)) * 0.8 + body * fill, 0, 1)


def beard_mask(F):
    """Stubble over the jaw, chin and upper lip."""
    wob = (fbm(F.y.shape, 8, 3, 2) * 0.0015)[..., None] * [0, 1, 0]
    return beard_field(F.h, F.p + wob, 1.3) * F.hit


def hair_masks(Fm, Ff, lips):
    bm = brows(Fm, 0.0044, 0.003, 0.003, 1600, 1, fill=0.5)
    bf = brows(Ff, 0.0032, 0.005, 0.003, 1300, 2, lift=0.0005, fill=0.45)
    edge = Fm.line + 0.0008 * fbm(Fm.y.shape, 3, 7, 3)
    scalp = sstep(-0.004, 0.012, edge) * sstep(-0.13, -0.1, Fm.y) * (1 - sstep(0.1, 0.5, gblur(mask('ears'), 3)))
    dx, dy, w, h = isle_rect(HEAD); keep = np.zeros((AH, AW)); keep[dy:dy + h, dx:dx + w] = 1
    st = beard_mask(Fm)
    grain = np.clip(0.9 + 0.15 * noise((AH, AW), 0.6, 5), 0.5, 1.1)
    return np.stack([bm, bf, scalp * keep * gblur(Fm.hit * 1.0, 2), np.clip(st * grain, 0, 1)], -1)


def freckles(F, n, seed):
    r = np.random.default_rng(seed); out = np.zeros((AH, AW))
    w = (F.blob(0.03, -0.025, 0.03, 0.016) + F.blob(0, -0.018, 0.012, 0.014) + 0.25 * F.blob(0.03, 0.0, 0.05, 0.06)).ravel()
    i = r.choice(len(w), n, p=w / w.sum()); np.add.at(out.ravel(), i, r.uniform(0.4, 1, n))
    return np.clip(gblur(out, 1.3) * 9, 0, 1) * 0.7 + np.clip(gblur(out, 3) * 12, 0, 0.3)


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


def tone(a, F, lips, scalp, contrast=1.0, sat=1.0):
    cheek = (F.blob(0.035, -0.03, 0.02, 0.015) + F.blob(0.02, 0.04, 0.03, 0.012)) > 0.5
    ref = np.median(a[cheek], 0)
    lin = (a ** 2.2) / (ref ** 2.2)
    # keep broad variation in check so every face takes the same tint
    l = lin.mean(2, keepdims=True)
    lin = l + (lin - l) * sat
    lin = np.maximum(lin, 0) ** contrast
    # no painted hair on the scalp: the game adds its own
    sc = np.clip(gblur(scalp, 14) * 2.2, 0, 1)[..., None]
    # even out broad drift in tone, which differs between sources
    w = (F.hit & (scalp < 0.1))[..., None] * 1.0; low = gblur(lin * w, 40) / np.maximum(gblur(w, 40), 1e-3)
    lin = lin / np.maximum(low, 0.3) ** (0.6 * np.clip(gblur(w, 40) * 3, 0, 1))
    return lin * (1 - sc) + 0.97 * sc


def out_col(lin): return np.clip((np.maximum(lin, 0) * BASE ** 2.2) ** (1 / 2.2), 0, 1)


def main():
    os.makedirs(f'{OUT}/tex', exist_ok=True)
    Fm, Ff = Face('m'), Face('f')
    lips, lids, ears, nails, mouth = mask('lips'), mask('eyelids'), mask('ears'), mask('fingernails'), mask('inside-mouth')
    H = hair_masks(Fm, Ff, lips); save(H[..., :3], 'skin_h', 90)
    goat = H[..., 3] * sstep(Fm.mw + 0.012, Fm.mw, Fm.x) * sstep(-0.07, -0.04, Fm.z)
    grime = np.clip(fbm((AH, AW), 30, 51) * 0.3 + 0.25 + 0.5 * Fm.blob(0.04, -0.035, 0.03, 0.03) + 0.3 * Fm.blob(0.02, 0.04, 0.04, 0.015), 0, 1) * (0.8 + 0.2 * np.clip(noise((AH, AW), 3, 52), -1, 1))
    save(np.stack([H[..., 3], goat, grime], -1), 'skin_h2', 85)
    scalp = H[..., 2]
    L = lambda n, F=Fm, **k: tone(atlas(src(n)), F, lips, scalp, **k)
    mottle = fbm((AH, AW), 14, 21)[..., None]; fine = noise((AH, AW), 1.0, 22)[..., None]

    def finish(lin, F, blush=1.0, under=1.0, lip=1.0):
        lin = lin * (1 + 0.03 * mottle * np.array([0.6, 1, 1.1]) + 0.008 * fine)
        red = (F.blob(0.04, -0.028, 0.02, 0.016) * 0.8 + F.blob(0, F.ny + 0.004, 0.012, 0.012) * 0.7 + gblur(ears, 4) * 0.8 + F.blob(0, F.cy + 0.012, 0.015, 0.01) * 0.3) * blush
        lin = lin * (1 - red[..., None] * np.array([-0.02, 0.13, 0.12]))
        bag = F.blob(F.ex, -0.013, 0.014, 0.006) * under
        lin = lin * (1 - bag[..., None] * np.array([0.06, 0.09, 0.06]))
        # lift the shadow painted around the eyes; the lights supply their own
        sock = np.clip(F.blob(F.ex, 0.0, 0.022, 0.014) * 1.5, 0, 1)[..., None]
        lin = lin + (np.maximum(lin, 0.8 + 0.2 * lin) - lin) * sock * 0.8
        # lash line
        lin = lin * (1 - np.clip(gblur(lids, 1.0), 0, 1)[..., None] * np.array([0.2, 0.28, 0.28]))
        lp = gblur(lips, 1.5)[..., None]; g = lin.mean(2, keepdims=True)
        lin = lin * (1 - lp) + (g + (lin - g) * lip) * lp
        # the inner roll of the lips lies in shadow
        inner = gblur(lips, 1.5) * np.maximum(sstep(0.9, 0.4, F.n[..., 2]), 0.6 * sstep(0.006, 0.0, np.abs(F.y - F.my))) * sstep(0.012, 0.004, np.abs(F.y - F.my))
        lin = lin * (1 - inner[..., None] * np.array([0.5, 0.68, 0.68]))
        return lin * (1 - 0.9 * mouth[..., None])

    m1 = L('young_asian_male') * 0.6 + L('young_caucasian_male') * 0.4
    save(out_col(finish(m1, Fm, 0.7, 1.0, 0.8)), 'skin_m')
    m2 = L('middleage_asian_male') * 0.5 + L('young_caucasian_male') * 0.5
    save(out_col(finish(m2, Fm, 1.0, 1.3, 0.8)), 'skin_m2')
    o1 = L('middleage_caucasian_male', contrast=1.15) * 0.5 + L('onlytheghosts_old_eurasian_male', contrast=1.1) * 0.5
    save(out_col(finish(o1, Fm, 1.0, 1.5, 0.7)), 'skin_o')
    o2 = L('old_asian_male', contrast=1.1, sat=0.9)
    save(out_col(finish(o2, Fm, 0.8, 1.5, 0.7)), 'skin_o2')
    b = brand(Fm); k = finish(m1, Fm, 0.8, 1.6, 0.8)
    k = k * (1 - gblur(b, 5)[..., None] * np.array([0.04, 0.2, 0.2])) * (1 - gblur(b, 1.6)[..., None] * np.array([0.12, 0.28, 0.28]))
    save(out_col(k), 'skin_k')
    f1 = L('young_caucasian_female', Ff) * 0.5 + L('onlytheghosts_young_eurasian_female', Ff) * 0.5
    save(out_col(finish(f1, Ff, 1.0, 0.6, 1.0)), 'skin_f')
    f2 = L('cutoff3d_indian_female_skin', Ff, sat=0.8, contrast=0.8) * 0.5 + L('young_asian_female', Ff) * 0.5
    save(out_col(finish(f2, Ff, 0.8, 0.6, 1.0)), 'skin_f2')
    fr = freckles(Ff, 900, 3)[..., None]
    f3 = finish(L('young_caucasian_female', Ff), Ff, 1.3, 0.5, 0.9) * (1 - fr * np.array([0.12, 0.22, 0.27]))
    save(out_col(f3), 'skin_f3')
    f4 = L('onlytheghosts_middle_aged_eurasian_female', Ff, contrast=1.15)
    save(out_col(finish(f4, Ff, 0.9, 1.2, 0.9)), 'skin_of')
    c1 = L('young_caucasian_female', Ff, contrast=0.7) * 0.5 + L('young_asian_female', Ff, contrast=0.7) * 0.5
    save(out_col(finish(gblur(c1, 1.5), Ff, 1.2, 0.2, 0.8)), 'skin_c')

    # relief and roughness
    F = Fm
    oily = np.clip(F.blob(0, 0.035, 0.035, 0.015) + F.blob(0, -0.02, 0.01, 0.025) + F.blob(0.035, -0.02, 0.015, 0.01) * 0.6, 0, 1)
    rough = 0.58 - 0.12 * oily + 0.04 * fbm((AH, AW), 10, 31)
    rough = rough * (1 - lips) + 0.36 * lips; rough = rough * (1 - nails) + 0.3 * nails; rough = rough * (1 - lids) + 0.3 * lids
    for name, lin, k in (('skin_n', m1, 3.0), ('skin_no', o1 * 0.5 + o2 * 0.5, 3.6)):
        l = lin.mean(2); hgt = (l - gblur(l, 6)) * 1.0 + (l - gblur(l, 1.5)) * 0.5
        hgt = hgt * (1 - scalp) * (1 - 0.7 * lids)
        dx = ndimage.sobel(hgt, 1) * k / 4; dy = ndimage.sobel(hgt, 0) * k / 4
        n = norm(np.stack([-dx, dy, np.ones_like(dx)], -1))
        save(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, rough], -1), name, 80)


if __name__ == '__main__': main()
