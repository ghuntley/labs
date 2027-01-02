"""Build the HDRI library from CC0 panoramas on Poly Haven.

    pip install --target /tmp/py numpy scipy pillow
    PYTHONPATH=/tmp/py python3 tests/the-matrix/gfx/build_hdri.py

Writes games/the-matrix/assets/gfx/hdri/<id>.webp, gfx/hdrimanifest.js and credits_extra.md
(build_textures.py appends that file to assets/gfx/CREDITS.md).

Each panorama is equirectangular, normalised so its mean radiance is 1, and stored as
    e = log2(1 + x / C) / R          x = C * (2 ** (e * R) - 1)
Skies keep only the upper hemisphere. The manifest carries a coarse copy for lighting on the CPU.
"""
import base64, io, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import fetch, CACHE, OUT, REPO, HERE

GW, GH = 16, 8    # coarse grid


def read_hdr(path):
    b = open(path, 'rb').read()
    i = b.index(b'\n\n') + 2
    j = b.index(b'\n', i)
    _, H, _, W = b[i:j].split()
    H, W, i = int(H), int(W), j + 1
    out = np.zeros((H, 4, W), np.uint8)
    for y in range(H):
        i += 4
        line = bytearray()
        while len(line) < 4 * W:
            c = b[i]; i += 1
            if c > 128:
                line += bytes([b[i]]) * (c - 128); i += 1
            else:
                line += b[i:i + c]; i += c
        out[y] = np.frombuffer(line, np.uint8).reshape(4, W)
    o = out.transpose(0, 2, 1).astype(np.float32)
    return o[..., :3] * np.exp2(o[..., 3:4] - 136)


def source(sid, res):
    f = json.load(open(fetch(f'https://api.polyhaven.com/files/{sid}', f'hdri/{sid}.json')))
    return read_hdr(fetch(f['hdri'][res]['hdr']['url'], f'hdri/{sid}_{res}.hdr'))


def info(sid):
    return json.load(open(fetch(f'https://api.polyhaven.com/info/{sid}', f'hdri/{sid}.info.json')))


lum = lambda a: a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def weights(H, full=True):
    el = (0.5 - (np.arange(H) + 0.5) / H) * np.pi if full else (1 - (np.arange(H) + 0.5) / H) * np.pi / 2
    return np.cos(el)[:, None]


def mean(a, full=True):
    w = weights(a.shape[0], full)
    return (a * w[..., None]).sum((0, 1)) / (w.sum() * a.shape[1])


def resize(a, w, h):
    return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32), 'F').resize((w, h), Image.BOX if w < a.shape[1] else Image.BICUBIC)) for i in range(3)], -1).clip(0)


def soft_clip(a, knee, top):
    l = lum(a)[..., None]
    over = np.maximum(l - knee, 0)
    span = top - knee
    l2 = np.where(l > knee, knee + span * over / (over + span), l)
    return a * (l2 / np.maximum(l, 1e-6))


def sat(a, s):
    l = lum(a)[..., None]
    return np.maximum(l + (a - l) * s, 0)


def blur(a, s):
    return ndimage.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s, mode=('nearest', 'wrap', 'nearest') if a.ndim == 3 else ('nearest', 'wrap'))


# id: (source, options)
# sky: upper hemisphere only. crop: degrees above the horizon to drop (trees, ground).
# top: brightest value kept, relative to the mean. sat: saturation kept. city: companion for reflections.
# even: share of the broad variation around the horizon taken out, so that turning the camera moves exposure little.
LIB = {
    'overcast': ('overcast_soil_puresky', dict(sky=1, top=3, sat=0.5, city='city_day', contrast=0.9)),
    'haze': ('kloofendal_38d_partly_cloudy_puresky', dict(sky=1, top=6, sat=0.6, city='city_day', contrast=0.8, even=0.65)),
    'clear': ('kloofendal_48d_partly_cloudy_puresky', dict(sky=1, top=6, sat=0.75, city='city_day', contrast=0.85, even=0.6)),
    'night': ('kloppenheim_07_puresky', dict(sky=1, top=5, sat=0.5, city='city_night', contrast=1.1, even=0.65)),
    'rain': ('farm_road', dict(sky=1, crop=7, top=4, sat=0.4, city='city_wet', contrast=0.9, even=0.5)),
    'storm': ('quarry_cloudy', dict(sky=1, crop=11, top=5, sat=0.5, contrast=0.95)),
    'dusk': ('kloppenheim_06_puresky', dict(sky=1, top=8, sat=0.9, city='city_night', contrast=0.9, even=0.25)),
    'city_day': ('potsdamer_platz', dict(city_only=1, top=8, sat=0.5)),
    'city_night': ('shanghai_bund', dict(city_only=1, top=24, sat=0.6)),
    'city_wet': ('vignaioli_night', dict(city_only=1, top=24, sat=0.5)),
    'office': ('newman_cafeteria', dict(top=24, sat=0.35)),
    'lobby': ('entrance_hall', dict(top=24, sat=0.5)),
    'home': ('anniversary_lounge', dict(top=24, sat=0.6)),
    'warm': ('warm_restaurant_night', dict(top=24, sat=0.7)),
    'kitchen': ('blinds', dict(top=24, sat=0.6)),
    'subway': ('subway_entrance', dict(top=24, sat=0.4)),
    'industrial': ('boiler_room', dict(top=24, sat=0.5)),
    'club': ('neon_photostudio', dict(top=24, sat=0.8)),
    'dojo': ('school_hall', dict(top=24, sat=0.6)),
    'studio': ('white_studio_06', dict(top=8, sat=0.2)),
}


def build(key):
    sid, o = LIB[key]
    sky = bool(o.get('sky'))
    a = source(sid, '2k' if sky else '1k')
    H, W = a.shape[:2]
    sun = None
    if sky:
        a = a[:H // 2]
        crop = int(round(o.get('crop', 0) / 90 * a.shape[0]))
        if crop:
            a = a[:a.shape[0] - crop]
        # find the brightest region before it is tamed
        small = resize(np.minimum(a, np.percentile(lum(a), 99.99)), 256, 64)
        l = blur(lum(small), 3)
        y, x = np.unravel_index(np.argmax(l), l.shape)
        sun = [round((x + 0.5) / 256, 4), round(1 - (y + 0.5) / 64, 4)]
        a = np.minimum(a, np.percentile(lum(a), 99.9) * 1.5)
        a = resize(a, 2048, 512)
        a = a / lum(mean(a, False))
        a = soft_clip(a, o['top'] * 0.5, o['top'])
        k = o.get('contrast', 1)
        if k != 1:
            row = ndimage.gaussian_filter1d(lum(a).mean(1), 40, mode='nearest')[:, None, None]
            l = np.maximum(lum(a)[..., None], 1e-4)
            a = a * (l / row) ** (k - 1)
            a = soft_clip(a, o['top'] * 0.6, o['top'])
        k = o.get('even', 0)
        if k:
            lg = np.log(np.maximum(lum(resize(a, 256, 64)), 1e-3))
            broad = ndimage.gaussian_filter(lg, (8, 14), mode=('nearest', 'wrap'))
            g = np.exp(-(broad - broad.mean(1, keepdims=True)) * k).astype(np.float32)
            g = np.asarray(Image.fromarray(np.tile(g, (1, 3)), 'F').resize((2048 * 3, 512), Image.BILINEAR))[:, 2048:4096]
            a = soft_clip(a * g[..., None], o['top'] * 0.6, o['top'])
    else:
        a = np.minimum(a, np.percentile(lum(a), 99.95) * 2)
        a = resize(a, 512 if o.get('city_only') else 1024, 256 if o.get('city_only') else 512)
        a = a / lum(mean(a))
        a = soft_clip(a, o['top'] * 0.4, o['top'])
    a = sat(a, o.get('sat', 1))
    a = a / lum(mean(a, not sky))

    # The toe sits near the darkest values, so the 8 bits go where the picture is.
    c = round(float(np.clip(np.percentile(a, 0.5), 0.02, 0.5)), 3)
    R = float(np.ceil(np.log2(1 + a.max() / c) * 8) / 8)
    e = np.log2(1 + a / c) / R
    e8 = np.clip(e * 255 + 0.5, 0, 255).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(e8).save(buf, 'WEBP', quality=95 if sky else 90, method=6)
    os.makedirs(os.path.join(OUT, 'hdri'), exist_ok=True)
    open(os.path.join(OUT, 'hdri', key + '.webp'), 'wb').write(buf.getvalue())

    full = np.concatenate([a, a[::-1]], 0) if sky else a
    g = resize(full, GW, GH)
    g8 = np.clip(np.log2(1 + g / c) / R * 255 + 0.5, 0, 255).astype(np.uint8)
    m = dict(kind='sky' if sky else 'city' if o.get('city_only') else 'room', C=c, R=R, w=a.shape[1], h=a.shape[0])
    if sun:
        m['sun'] = sun
        # mean radiance in six elevation bands, band b centred where sqrt(y) = (b + 0.5) / 6
        y = np.sin((1 - (np.arange(a.shape[0]) + 0.5) / a.shape[0]) * np.pi / 2)
        rows = a.mean(1)
        idx = np.minimum((np.sqrt(y) * 6).astype(int), 5)
        w = np.cos(np.arcsin(y))
        m['bands'] = [round(float(v), 3) for b in range(6) for v in (rows[idx == b] * w[idx == b, None]).sum(0) / w[idx == b].sum()]
    if o.get('city'):
        m['city'] = o['city']
    m['avg'] = [round(float(v), 3) for v in mean(a, not sky)]
    m['grid'] = base64.b64encode(g8.tobytes()).decode()
    print(f'{key:12s} {sid:40s} {len(buf.getvalue()) / 1024:6.0f} KiB  R={R}', flush=True)
    return key, m


def main():
    with ThreadPoolExecutor(4) as ex:
        man = dict(ex.map(build, LIB))
    d = os.path.join(OUT, 'hdri')
    for f in os.listdir(d):
        if f.rsplit('.', 1)[0] not in LIB:
            os.remove(os.path.join(d, f))
    with open(os.path.join(REPO, 'games/the-matrix/gfx/hdrimanifest.js'), 'w') as f:
        f.write('// Generated by tests/the-matrix/gfx/build_hdri.py. Do not edit.\n')
        f.write('// Radiance x = C * (2 ** (e * R) - 1). grid: coarse equirectangular copy, top row first.\n')
        f.write('// sun: [u, v] of the brightest region, v = 1 at the zenith and 0 at the horizon.\n')
        f.write(f'export const HDRI_GRID = [{GW}, {GH}];\n')
        f.write('export const HDRIS = {\n' + ',\n'.join(f'  {k}: {json.dumps(v)}' for k, v in man.items()) + '\n};\n')
    lines = ['## HDRI environments', '', 'Panoramas from Poly Haven, released under CC0 1.0. They were cropped, normalised and re-encoded by',
             '`tests/the-matrix/gfx/build_hdri.py`.', '', '| Environment | Source | Author | Licence |', '| --- | --- | --- | --- |']
    for k, (sid, _) in LIB.items():
        i = info(sid)
        lines.append(f'| {k} | [{i["name"]}](https://polyhaven.com/a/{sid}) | {", ".join(i.get("authors", {}).keys())} | CC0 1.0 |')
    extra = '\n'.join(lines) + '\n'
    open(os.path.join(HERE, 'credits_extra.md'), 'w').write(extra)
    cp = os.path.join(OUT, 'CREDITS.md')
    t = open(cp).read().split('\n## HDRI environments')[0].rstrip()
    open(cp, 'w').write(t + '\n\n' + extra)
    print(f'total {sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) / 2 ** 20:.2f} MiB')


if __name__ == '__main__':
    main()
