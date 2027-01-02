# python3 hdri.py <assets dir> <js out> : high dynamic range skies for image-based lighting (js/gfx/env.js).
# Each sky is turned so that its sun stands at u = .5, the sun disc is lifted out to become the
# directional light, and radiance is stored logarithmically, log2(1 + 16c) / log2(1 + 16 * 32), so that a plain image keeps the range.
# Ground skies keep the upper hemisphere and a margin below the horizon.
import sys, os, json, math
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import read_hdr, polyhaven_hdri
from noise import to8, ss

SKIES = {
    'gold': 'table_mountain_1_puresky',
    'day': 'kloofendal_48d_partly_cloudy_puresky',
    'cloud': 'scythian_tombs_puresky',
    'dusk': 'evening_road_01_puresky',
    'mist': 'kloofendal_28d_misty_puresky',
    'night': 'kloppenheim_02_puresky',
}
W = 1536
KEEP = 0.5625  # share of the full height kept


def rs(a, w, h):
    return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((w, h), Image.BOX if w < a.shape[1] else Image.BICUBIC)) for i in range(3)], -1)


def enc(c):
    e = np.log2(1 + 16 * np.clip(c, 0, 32)) / np.log2(1 + 16 * 32)
    return e + (np.random.default_rng(1).random(e.shape[:2])[..., None] - .5) / 255


def lum(a): return a @ np.array([.2126, .7152, .0722], np.float32)


def dirs(h, w):
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    az = ((u + .5) / w - .5) * 2 * np.pi; el = (.5 - (v + .5) / h) * np.pi
    return np.stack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)], -1), np.cos(el)


def sky(name, asset, out):
    a = read_hdr(polyhaven_hdri(asset))
    H0, W0 = a.shape[:2]
    L = lum(a); L[H0 // 2:] = 0
    j, i = np.unravel_index(ndimage.uniform_filter(np.minimum(L, 1e5), 5).argmax(), L.shape)
    a = np.roll(a, W0 // 2 - i, 1)
    # work at a modest size for the analysis
    D, wt = dirs(256, 512)
    el = (.5 - (j + .5) / H0) * math.pi
    s = np.array([math.cos(el), math.sin(el), 0], np.float32)
    small = rs(a, 512, 256); Ls = lum(small)
    med = float(np.sqrt(np.median(Ls[:128]) * np.minimum(Ls[:128], np.percentile(Ls[:128], 98)).mean()))
    a = a * (.5 / med); small = small * (.5 / med); Ls = Ls * (.5 / med)
    cosang = D @ s
    near = cosang > math.cos(math.radians(6))
    cap = max(6., float(np.percentile(Ls[:128][~near[:128]], 99.5)) * 1.5)
    cap = min(cap, 24.)
    solid = wt * (2 * np.pi / 512) * (np.pi / 256)
    excess = np.maximum(small - cap * small / np.maximum(Ls, 1e-6)[..., None], 0) * (Ls > cap)[..., None] * near[..., None]
    irr = (excess * solid[..., None]).sum((0, 1))
    ring = (cosang > math.cos(math.radians(10))) & (cosang < math.cos(math.radians(4)))
    col = (irr if lum(irr) > .5 else small[ring].mean(0)); col = col / col.max()
    # clamp the disc in the full image
    Lf = lum(a); a = a * np.minimum(1, cap / np.maximum(Lf, 1e-6))[..., None]
    # a gentle shoulder on the glare around the sun, which the directional light now carries
    Lf = lum(a); soft = np.where(Lf > 2, 2 + (Lf - 2) / (1 + (Lf - 2) / 6), Lf); a = a * (soft / np.maximum(Lf, 1e-6))[..., None]
    soft = np.where(Ls > 2, 2 + (np.minimum(Ls, cap) - 2) / (1 + (np.minimum(Ls, cap) - 2) / 6), Ls); small = small * (soft / np.maximum(Ls, 1e-6))[..., None]
    img = rs(a, W, W // 2)[:int(W // 2 * KEEP)]
    # below the horizon, hold the horizon's colour
    hz = W // 4
    row = img[hz - 6:hz - 2].mean(0)
    for k in range(hz - 2, img.shape[0]):
        t = min(1, (k - hz + 3) / 6); img[k] = img[k] * (1 - t) + row * t
    Image.fromarray(to8(enc(img))).save(f'{out}/env_{name}.webp', quality=90, method=6)
    up = (np.minimum(small, cap)[:128] * (solid[:128] * np.maximum(D[:128, :, 1], 0))[..., None]).sum((0, 1)) / np.pi
    hor = np.median(row, 0)
    print(name, asset, f'el {math.degrees(el):.1f}', 'sun', irr.round(2), 'sky', up.round(2), os.path.getsize(f'{out}/env_{name}.webp') // 1024, 'KB')
    r = lambda v: [round(float(x), 3) for x in v]
    return {'el': round(el, 4), 'sun': r(col), 'power': round(float(lum(irr)), 2), 'sky': r(up), 'hor': r(hor)}


def space(out):
    from fetch import stars
    s = stars()
    s = rs(s, 512, 256)
    s = s / np.percentile(lum(s), 99.5)
    s = np.stack([ndimage.gaussian_filter(s[..., i], 1.5, mode=('nearest', 'wrap')) for i in range(3)], -1)
    s = np.clip(s, 0, 8)
    Image.fromarray(to8(enc(s))).save(f'{out}/env_space.webp', quality=88, method=6)
    print('space', s.mean((0, 1)), os.path.getsize(f'{out}/env_space.webp') // 1024, 'KB')


if __name__ == '__main__':
    out = os.path.join(sys.argv[1], 'pbr'); os.makedirs(out, exist_ok=True)
    meta = {k: sky(k, v, out) for k, v in SKIES.items()}
    space(out)
    body = ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in meta.items())
    open(sys.argv[2], 'w').write(f'// Written by tests/foundation/art/hdri.py. Sun elevation (radians), sun colour and irradiance,\n// mean sky radiance and horizon radiance of each sky in assets/pbr/env_*.webp.\nexport const SKY_KEEP = {KEEP};\nexport const SKIES = {{\n{body}}};\n')
