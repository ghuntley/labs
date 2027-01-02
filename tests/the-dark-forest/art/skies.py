"""Photographed skies from Poly Haven (CC0). Only the upper hemisphere is kept, the sun's disc is taken out
so that the renderer can draw its own, and radiance is stored on a logarithmic curve.
  python skies.py [name ...]      writes assets/tex/sky_<name>.webp and the SKIES table in js/gfx/baked.js"""
import os, sys, json, math
import numpy as np
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import get, files, CACHE
from pack import OUT, HERE, WORK, save_img

# name: (Poly Haven id, mean radiance of the dome, saturation, width, strength of the drawn disc)
SKIES = {
    'day': ('kloofendal_48d_partly_cloudy_puresky', 0.42, 1.0, 4096, 12),
    'fair': ('sunflowers_puresky', 0.42, 1.0, 4096, 8),
    'clear': ('rustig_koppie_puresky', 0.40, 0.9, 2048, 12),
    'golden': ('kloppenheim_06_puresky', 0.40, 1.15, 4096, 6),
    'evening': ('table_mountain_2_puresky', 0.40, 1.1, 3072, 8),
    'dusk': ('qwantani_dusk_2_puresky', 0.36, 1.1, 3072, 0),
    'dawn': ('industrial_sunset_02_puresky', 0.40, 1.1, 3072, 6),
    'overcast': ('overcast_soil_puresky', 0.32, 0.8, 3072, 0),
    'hazy': ('kloofendal_28d_misty_puresky', 0.42, 0.9, 2048, 2),
    'night': ('qwantani_moonrise_puresky', 0.36, 0.9, 3072, 0),
}
RANGE, K = 8.0, 6.0
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def read_hdr(path):
    d = open(path, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split(); h, w = int(h), int(w); p = j + 1
    img = np.zeros((h // 2, w, 4), np.uint8)
    for y in range(h // 2):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = d[p]; p += 1
                if n > 128: n -= 128; row += bytes([d[p]]) * n; p += 1
                else: row += d[p:p + n]; p += n
                x += n
            img[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = img[..., 3].astype(np.int32); s = np.where(e > 0, np.ldexp(1.0, e - 136), 0).astype(np.float32)
    return img[..., :3] * s[..., None]


def one(name):
    src, want, sat, W, disc = SKIES[name]
    img = read_hdr(get(files(src)['hdri']['4k']['hdr']['url'], f'{CACHE}/{src}/4k.hdr'))
    h, w, _ = img.shape
    el = (1 - (np.arange(h) + 0.5) / h) * math.pi / 2
    wgt = np.cos(el)[:, None] * np.ones((1, w), np.float32)
    L = img @ LUM
    small = L.reshape(h // 8, 8, w // 8, 8).mean((1, 3))
    sy, sx = np.unravel_index(np.argmax(ndimage.gaussian_filter(np.minimum(small, np.percentile(small, 99.99) * 4), 1.5, mode=('nearest', 'wrap'))), small.shape)
    u, sel = (sx + 0.5) / small.shape[1], (1 - (sy + 0.5) / small.shape[0]) * math.pi / 2
    az = ((np.arange(w) + 0.5) / w - u) * 2 * math.pi
    cosd = np.sin(el)[:, None] * math.sin(sel) + np.cos(el)[:, None] * math.cos(sel) * np.cos(az)[None, :]
    core = img[cosd > math.cos(0.03)].mean(0); sun = core / core.max(); sun = sun * 0.6 + 0.4
    # normalise on the dome without the sun
    med = np.median(L[::4, ::4]); cap = med * 6
    mean = (np.minimum(L, cap) * wgt).sum() / wgt.sum()
    img = img * (want / mean); L = L * (want / mean)
    # take the disc out and rein in the broad glare around it, keeping the detail of the clouds
    low = ndimage.gaussian_filter(np.minimum(L[::8, ::8], want * 30), 6, mode=('nearest', 'wrap'))
    knee = want * 1.6; tamed = np.where(low > knee, knee * (low / knee) ** 0.45, low)
    gain = ndimage.zoom(tamed / np.maximum(low, 1e-6), 8, order=1)
    img = img * gain[..., None]; L = L * gain
    near = np.clip((cosd - math.cos(0.06)) / (math.cos(0.015) - math.cos(0.06)), 0, 1)
    top = want * 6 + (RANGE * 0.8 - want * 6) * (1 - near)
    over = np.maximum(L / top, 1e-6); soft = np.where(over > 0.6, 0.6 + 0.4 * np.tanh((over - 0.6) / 0.4), over)
    img = img * (soft / over)[..., None]
    img = img * (want / (((img @ LUM) * wgt).sum() / wgt.sum()))
    g = (img @ LUM)[..., None]; img = np.maximum(g + (img - g) * sat, 0)
    # the lowest rows of these skies are often smeared: carry the colour above them down
    r0 = int(h * (1 - 0.035 / (math.pi / 2)))
    band = ndimage.gaussian_filter1d(img[r0 - 6:r0].mean(0), w / 200, axis=0, mode='wrap')
    for i in range(r0, h):
        t = (i - r0 + 1) / (h - r0); img[i] = img[i] * (1 - t) + band * t
    if W != w:
        z = W / w; img = np.stack([ndimage.zoom(img[..., c], z, order=1) for c in range(3)], -1)
    H = img.shape[0]
    hor = img[int(H * 0.93):int(H * 0.99)].reshape(-1, 3); hor = np.median(hor, 0)
    zen = img[:int(H * 0.45)].reshape(-1, 3).mean(0)
    enc = np.log2(1 + np.clip(img, 0, RANGE) * K) / math.log2(1 + RANGE * K)
    enc = enc + (np.random.default_rng(1).random(enc.shape[:2], dtype=np.float32)[..., None] - 0.5) / 255
    path = save_img(enc, f'tex/sky_{name}.webp', 92)
    save_img(np.clip(img[::4, ::4] * 1.2, 0, None) ** 0.8 / (1 + np.clip(img[::4, ::4] * 1.2, 0, None) ** 0.8) * 1.6, f'{WORK}/sky_{name}.jpg')
    r = lambda v: [round(float(x), 3) for x in v]
    print(name, src, f'el {math.degrees(sel):.0f}', os.path.getsize(path) // 1000, 'kB', flush=True)
    return name, {'u': round(float(u), 4), 'el': round(float(sel), 3), 'sun': r(sun), 'hor': r(hor), 'zen': r(zen), 'range': RANGE, 'log': K, 'disc': disc}


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    path = os.path.join(HERE, '../../../games/the-dark-forest/js/gfx/baked.js'); lines = open(path).read().split('\n')
    i = next(i for i, l in enumerate(lines) if l.startswith('export const SKIES'))
    T = json.loads(lines[i].split('=', 1)[1].strip().rstrip(';'))
    with ProcessPoolExecutor(2) as ex: T.update(dict(ex.map(one, sys.argv[1:] or list(SKIES))))
    lines[i] = f'export const SKIES = {json.dumps(T)};'; open(path, 'w').write('\n'.join(lines))
