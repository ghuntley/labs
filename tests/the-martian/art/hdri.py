"""python3 hdri.py <outdir>: packs photographed light probes (Poly Haven, CC0) for image-based lighting.

Each probe is stored as two stacked images in one WebP: colour on top and a shared scale below, so that
ordinary 8-bit decoding keeps the high dynamic range. Outdoor probes are turned so the sun sits at u = 0.5
and the sun itself is removed, because the game draws its own shadow-casting sun."""
import sys, os, json, math
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import HDRI, VIEWS, get

RANGE = 32.0  # brightest value the encoding holds, relative to a mean of 1


def read_hdr(path):
    b = open(path, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, H, _, W = b[i:j].split(); H, W = int(H), int(W); p = j + 1
    out = np.zeros((H, 4, W), np.uint8)
    for y in range(H):
        assert b[p] == 2 and b[p + 1] == 2; p += 4
        for c in range(4):
            x = 0; row = out[y, c]
            while x < W:
                n = b[p]; p += 1
                if n > 128: n -= 128; row[x:x + n] = b[p]; p += 1
                else: row[x:x + n] = np.frombuffer(b, np.uint8, n, p); p += n
                x += n
    e = out[:, 3].astype(np.int32)
    f = np.where(e > 0, np.ldexp(1.0, e - 136), 0).astype(np.float32)
    return np.moveaxis(out[:, :3].astype(np.float32), 1, 2) * f[..., None]


def lum(a): return a @ np.array([.2126, .7152, .0722], np.float32)


def load(name):
    f = json.load(open(get(f'https://api.polyhaven.com/files/{name}', f'ph/{name}.json')))
    return read_hdr(get(f['hdri']['1k']['hdr']['url'], f'ph/{name}.hdr'))


def shrink(a, w):
    k = a.shape[1] // w; h = a.shape[0] // k
    return a.reshape(h, k, w, k, 3).mean((1, 3))


def weights(a):
    H = a.shape[0]; return np.cos((np.arange(H) + .5) / H * math.pi - math.pi / 2)[:, None]


def mean(a):
    w = weights(a); return (lum(a) * w).sum() / (w.sum() * a.shape[1])


def outdoor(a):
    H, W, _ = a.shape
    L = ndimage.gaussian_filter(lum(a), 2)
    y, x = np.unravel_index(np.argmax(L[:H // 2]), (H // 2, W))
    a = np.roll(a, W // 2 - x, 1)
    # cut the sun disc out and fill it from the sky around it
    cap = np.percentile(lum(a[:H // 2]), 97) * 1.5
    L = lum(a); a = a * np.minimum(1, cap / np.maximum(L, 1e-6))[..., None]
    return a, (0.5 - (y + .5) / H) * math.pi


def encode(a):
    m = np.maximum(a.max(-1), 1e-4)
    m = ndimage.maximum_filter(m, 5, mode='wrap')
    s = np.clip(np.ceil(np.sqrt(np.minimum(m, RANGE) / RANGE) * 255), 1, 255)
    k = (s / 255) ** 2 * RANGE
    c = np.clip(a / k[..., None], 0, 1) ** (1 / 2.2)
    return np.vstack([(c * 255 + .5).astype(np.uint8), np.repeat(s[..., None], 3, -1).astype(np.uint8)])


def view(name, u0, exposure, W=1280, H=640, fov=100):
    """A flat, tone-mapped window view cut from a panorama."""
    f = json.load(open(get(f'https://api.polyhaven.com/files/{name}', f'ph/{name}.json')))
    a = read_hdr(get(f['hdri']['4k']['hdr']['url'], f'ph/{name}_4k.hdr')); h, w, _ = a.shape
    t = math.tan(math.radians(fov / 2)); y, x = np.mgrid[0:H, 0:W]
    px, py = ((x + .5) / W * 2 - 1) * t, (1 - (y + .5) / H * 2) * t * H / W + .16
    lon = np.arctan2(px, 1) + u0 * 2 * math.pi; lat = np.arctan2(py, np.hypot(px, 1))
    co = [(.5 - lat / math.pi) * h - .5, (lon / (2 * math.pi) % 1) * w - .5]
    c = np.stack([ndimage.map_coordinates(a[..., k], co, order=1, mode='wrap') for k in range(3)], -1)
    c = c / np.exp(np.log(lum(c) + 1e-4).mean()) * .22 * exposure
    c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14)
    return (np.clip(c, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)


def build(out):
    for key, (name, u0, ex) in VIEWS.items():
        os.makedirs(f'{out}/e', exist_ok=True); p = f'{out}/e/view_{key}.webp'; Image.fromarray(view(name, u0, ex)).save(p, quality=80, method=5); print(key, os.path.getsize(p) // 1024, 'KB')
    os.makedirs(f'{out}/e', exist_ok=True)
    for key, (name, kind) in HDRI.items():
        a = load(name); el = 0
        if kind == 'sky': a, el = outdoor(a)
        a = shrink(a, 512)
        a = a / mean(a)
        if kind == 'room':
            # lamps far brighter than the encoding holds spread their light into a soft glow
            for _ in range(6):
                L = lum(a); keep = np.minimum(1, RANGE * .6 / np.maximum(L, 1e-6))[..., None]
                spill = a * (1 - keep); a = a * keep + ndimage.gaussian_filter(spill, (6, 6, 0), mode=('nearest', 'wrap', 'nearest'))
                a = a / mean(a)
        L = lum(a); a = a * np.minimum(1, RANGE * .7 / np.maximum(L, 1e-6))[..., None]
        a = np.minimum(a, RANGE)
        p = f'{out}/e/{key}.webp'; Image.fromarray(encode(a)).save(p, quality=90, method=6)
        print(key, name, os.path.getsize(p) // 1024, 'KB', round(math.degrees(el), 1))


if __name__ == '__main__':
    build(sys.argv[1])
