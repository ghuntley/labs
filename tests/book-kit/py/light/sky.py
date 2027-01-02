"""Skies for baking. Equirectangular: u = atan2(z, x)/2pi + 0.5, row 0 straight up."""
import math, os
os.environ.setdefault('OPENCV_IO_ENABLE_OPENEXR', '1')
import numpy as np
import cv2
from .util import LUM, SRC, color, fetch, fetch_json, unrgbe, unit, log
import kitpack

# zenith, horizon, ground (radiance), glow around the sun
PRESETS = {
    'clear': ((0.16, 0.30, 0.62), (0.55, 0.66, 0.80), (0.20, 0.18, 0.15), (0.5, 0.45, 0.38)),
    'hazy': ((0.36, 0.45, 0.60), (0.72, 0.74, 0.76), (0.22, 0.20, 0.18), (0.6, 0.55, 0.45)),
    'overcast': ((0.62, 0.65, 0.70), (0.42, 0.44, 0.47), (0.14, 0.14, 0.13), None),
    'storm': ((0.20, 0.22, 0.26), (0.26, 0.28, 0.31), (0.06, 0.06, 0.06), None),
    'golden': ((0.14, 0.22, 0.42), (0.75, 0.55, 0.40), (0.16, 0.12, 0.09), (1.6, 0.9, 0.4)),
    'dawn': ((0.16, 0.24, 0.45), (0.70, 0.55, 0.52), (0.12, 0.11, 0.11), (1.2, 0.75, 0.5)),
    'dusk': ((0.05, 0.08, 0.20), (0.40, 0.24, 0.20), (0.04, 0.035, 0.04), (0.9, 0.4, 0.18)),
    'night': ((0.010, 0.016, 0.035), (0.025, 0.035, 0.06), (0.006, 0.006, 0.008), None),
    'moonlit': ((0.03, 0.05, 0.11), (0.07, 0.10, 0.17), (0.015, 0.018, 0.025), (0.08, 0.1, 0.15)),
    'city_night': ((0.02, 0.022, 0.04), (0.12, 0.08, 0.06), (0.02, 0.018, 0.016), None),
    'studio': ((0.5, 0.5, 0.5), (0.35, 0.35, 0.35), (0.12, 0.12, 0.12), None),
}
PRESETS['day'] = PRESETS['partly_cloudy'] = PRESETS['clear']


def dirs(w, h):
    u, v = (np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h
    ph, th = np.meshgrid((u - 0.5) * 2 * np.pi, v * np.pi)
    return np.dstack([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)]).astype(np.float32)


def solid(w, h):
    th = (np.arange(h) + 0.5) / h * np.pi
    return (np.sin(th) * (np.pi / h) * (2 * np.pi / w))[:, None].astype(np.float32)


def resize(img, w):
    return img if img.shape[1] == w else cv2.resize(img, (w, w // 2), interpolation=cv2.INTER_AREA if img.shape[1] > w else cv2.INTER_LINEAR)


def irradiance(img, n=(0, 1, 0)):
    img = resize(img, 128)
    d = dirs(128, 64)
    return (img * (solid(128, 64) * np.maximum(d @ np.asarray(n, np.float32), 0))[..., None]).sum((0, 1))


def sh(img):
    """L1 irradiance SH in the core/lighting.js layout."""
    img = resize(img, 128)
    d = dirs(128, 64).reshape(-1, 3)
    e = (img * solid(128, 64)[..., None]).reshape(-1, 3)
    return np.concatenate([e.sum(0) * 0.25, (d.T @ e * 0.5).ravel()]).astype(np.float32)


def extract_sun(img):
    """-> (image without the sun, direction, irradiance) or (image, None, None)."""
    h, w = img.shape[:2]
    l, d = img @ LUM, dirs(w, h)
    sa = np.broadcast_to(solid(w, h), l.shape)
    med = float(np.median(l[d[..., 1] > 0]))
    thresh = max(med * 40, 1e-4)
    if l.max() < thresh * 2:
        return img, None, None
    c = d[np.unravel_index(l.argmax(), l.shape)]
    cs = d @ c
    near = cs > math.cos(math.radians(6))
    ring = (cs > math.cos(math.radians(10))) & ~near
    base = np.median(img[ring], 0)
    ex = np.maximum(img - base, 0) * near[..., None]
    E = (ex * sa[..., None]).sum((0, 1))
    sd = unit((d * ((ex @ LUM) * sa)[..., None]).sum((0, 1)))
    out = img.copy()
    out[near] = np.minimum(img[near], base * 1.5)
    return out, sd, E


def gradient(zenith, horizon, ground, w=256, glow=None, gdir=(0, 0.3, -1), gsize=0.25):
    d = dirs(w, w // 2)
    y = d[..., 1:2]
    z, hz, g = (np.asarray(c, np.float32) for c in (zenith, horizon, ground))
    img = np.where(y > 0, hz + (z - hz) * np.clip(y, 0, 1) ** 0.5, hz + (g - hz) * np.clip(-y * 6, 0, 1))
    if glow is not None:
        k = np.clip(d @ unit(gdir).astype(np.float32), 0, 1)[..., None]
        img = img + np.asarray(glow, np.float32) * k ** (1 / gsize)
    return img.astype(np.float32)


def polyhaven(i, res='2k'):
    url = fetch_json(f'https://api.polyhaven.com/files/{i}')['hdri'][res]['hdr']['url']
    return fetch(url, os.path.join(SRC, 'hdri', f'{i}_{res}.hdr'))


def read(path):
    """-> (image, sun or None). Reads .hdr, .exr, .npy and kit packs holding rgbe."""
    if path.endswith('.bin'):
        meta, arr = kitpack.load(path)
        w, h = meta['width'], meta['height']
        img = unrgbe(arr['rgbe'].reshape(h, w, 4)) * meta.get('scale', 1.0)
        sun = None
        if meta.get('sun'):
            s = meta['sun']
            sun = (unit(s['dir']), color(s.get('color')) * s.get('intensity', 1))
        elif meta.get('sunDir') is not None and meta.get('sunIntensity'):
            sun = (unit(meta['sunDir']), color(meta.get('sunColor')) * meta['sunIntensity'])
        return img, sun
    if path.endswith('.npy'):
        return np.load(path).astype(np.float32), None
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None:
        raise FileNotFoundError(path)
    return np.nan_to_num(im[..., 2::-1].astype(np.float32)), None


def roll(img, sun, ang):
    """Rotate about +y by `ang` radians (three.js rotation.y)."""
    if not ang:
        return img, sun
    img = np.roll(img, int(round(-ang / (2 * math.pi) * img.shape[1])), 1)
    if sun is not None:
        c, s = math.cos(ang), math.sin(ang)
        x, y, z = sun[0]
        sun = (np.array([c * x + s * z, y, -s * x + c * z]), sun[1])
    return img, sun


def build(spec, sun_dir=None, resolve=lambda p: p, arrays=None):
    """-> None or dict(light=512x256 image for baking, show=image for display, sun=(dir, E)|None, desc=...)."""
    if spec is None or spec is False or spec == 'none':
        return None
    if isinstance(spec, str):
        spec = {'preset': spec} if spec in PRESETS else {'hdri': spec}
    elif not isinstance(spec, dict):
        spec = {'color': spec}
    spec = dict(spec)
    k, tint, sun, photo = float(spec.get('intensity', 1.0)), color(spec.get('tint')), None, False
    extra = {}
    if spec.get('nature'):
        try:
            from nature import sky as nsky
            n = spec['nature']
            s = nsky.bake(**({'preset': n} if isinstance(n, str) else n))
            img = np.asarray(s['env'], np.float32)[..., :3]
            if s.get('sunIntensity'):
                sun = (unit(s['sunDir']), color(s.get('sunColor')) * s['sunIntensity'])
            extra['nature'] = n
        except Exception as e:  # noqa: BLE001
            log(f'nature sky unavailable ({e}); using a gradient')
            n = spec['nature']
            name = n if isinstance(n, str) else n.get('preset', 'clear')
            spec['preset'] = name if name in PRESETS else 'clear'
            spec.pop('nature')
    if spec.get('nature'):
        pass
    elif spec.get('hdri'):
        h = spec['hdri']
        path = polyhaven(h.split(':', 1)[1], spec.get('res', '2k')) if h.startswith('polyhaven:') else resolve(h)
        img, sun = read(path)
        photo = not path.endswith('.bin')
    elif spec.get('data') is not None:
        d = spec['data']
        if isinstance(d, dict):
            a = arrays[d['array']] if 'array' in d else np.asarray(d.get('rgb'))
            img = (unrgbe(a) if a.dtype == np.uint8 else a.astype(np.float32)).reshape(d['height'], d['width'], -1)[..., :3]
        else:
            img = np.asarray(d, np.float32)
    elif spec.get('color') is not None:
        img = np.broadcast_to(color(spec['color']), (32, 64, 3)).astype(np.float32)
    else:
        z, hz, g, glow = PRESETS.get(spec.get('preset', spec.get('type', 'clear')), PRESETS['clear'])
        z = color(spec.get('zenith', spec.get('top')), z)
        hz = color(spec.get('horizon'), hz)
        g = color(spec.get('ground', spec.get('bottom')), g)
        glow = color(spec['glow']) if spec.get('glow') is not None else glow
        img = gradient(z, hz, g, 256, glow if sun_dir is not None else None, sun_dir if sun_dir is not None else (0, 1, 0))
    big = None
    if photo:
        small = resize(img, 1024)
        big = img if img.shape[1] > 1024 else None
        gain0 = 1.0
        if spec.get('extractSun', True):
            small, sd, E = extract_sun(small)
            if sd is not None:
                sun = (sd, E)
        if spec.get('normalize', True):
            # total light on the ground near 4.5 with a sun, 1.6 without: render's daylight scale
            up = float(irradiance(small) @ LUM)
            tot = up + (float(sun[1] @ LUM) * max(sun[0][1], 0.15) if sun else 0)
            f = (4.5 if sun else 1.6) / max(tot, 1e-6)
            small = small * f
            gain0 = f
            if sun:
                sun = (sun[0], sun[1] * f)
        img = small
        if big is not None:
            big = np.minimum(big * gain0, max(float(np.percentile(small, 99.9)) * 3, 1.0))
    rot = spec.get('rotation', 0.0)
    if rot == 'auto' or (spec.get('alignSun') and sun_dir is not None):
        rot = 0.0
        if sun is not None and sun_dir is not None:
            rot = math.atan2(sun[0][2], sun[0][0]) - math.atan2(sun_dir[2], sun_dir[0])
    img, sun = roll(img, sun, float(rot or 0))
    if big is not None:
        big, _ = roll(big, None, float(rot or 0))
    sat = spec.get('saturation', 1.0)
    adj = lambda a: ((a @ LUM)[..., None] + (a - (a @ LUM)[..., None]) * sat) * k * tint
    img = np.maximum(adj(img), 0).astype(np.float32)
    if sun is not None:
        sun = (sun[0], np.maximum(adj(np.asarray(sun[1], np.float32)), 0) * spec.get('sunScale', 1.0))
    if photo and spec.get('ground') is not None:
        g = np.clip(-dirs(img.shape[1], img.shape[0])[..., 1:2] * 8, 0, 1)
        img = img * (1 - g) + color(spec['ground']) * (irradiance(img) / math.pi) * g
    light = resize(img, min(512, img.shape[1])).astype(np.float32)
    if big is not None and spec.get('ground') is None:
        img = np.maximum(adj(big), 0).astype(np.float32)
    return dict(light=light, show=img * spec.get('showScale', 1.0), sun=sun, visible=spec.get('visible', True), photo=photo, **extra)
