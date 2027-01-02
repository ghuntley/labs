# HDR skies. Equirectangular, u = atan2(z, x)/2pi + 0.5, v = acos(y)/pi (the same mapping three.js uses).
import os, math
import numpy as np, cv2
from common import *
import fetch

def dirs(w, h):
    u = (np.arange(w) + 0.5) / w; v = (np.arange(h) + 0.5) / h; ph, th = np.meshgrid((u - 0.5) * 2 * np.pi, v * np.pi)
    return np.dstack([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)]).astype(np.float32)
def solid(w, h):
    th = (np.arange(h) + 0.5) / h * np.pi; return (np.sin(th) * (np.pi / h) * (2 * np.pi / w))[:, None].astype(np.float32)
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)

def load_hdr(i, res='2k'):
    os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
    im = cv2.imread(fetch.ph_hdri(i, res), cv2.IMREAD_UNCHANGED)
    return im[..., ::-1].astype(np.float32).copy()

def irradiance_up(img):
    h, w = img.shape[:2]; d = dirs(w, h); return (img * (solid(w, h) * np.maximum(d[..., 1], 0))[..., None]).sum((0, 1))

def extract_sun(img, thresh=None):
    """Split the sun out of an HDRI. Returns (img without sun, dir, irradiance) or (img, None, None)."""
    h, w = img.shape[:2]; l = img @ LUM; d = dirs(w, h); sa = np.broadcast_to(solid(w, h), l.shape)
    up = d[..., 1] > 0
    med = np.median(l[up]); thresh = thresh or max(med * 40, 20 * med)
    if l.max() < thresh * 2: return img, None, None
    pk = np.unravel_index(l.argmax(), l.shape); c = d[pk]
    near = (d @ c) > math.cos(math.radians(6)); m = near & (l > thresh)
    if not m.any(): return img, None, None
    ring = ((d @ c) > math.cos(math.radians(10))) & ~near
    base = np.median(img[ring], 0) if ring.any() else np.full(3, thresh, np.float32)
    ex = np.maximum(img - base, 0) * near[..., None]
    E = (ex * sa[..., None]).sum((0, 1)); sd = (d * (ex @ LUM * sa)[..., None]).sum((0, 1)); sd /= np.linalg.norm(sd)
    out = img.copy(); out[near] = np.minimum(img[near], base * 1.5)
    return out, sd, E

def gradient(top, hor, bot, w=512, h=256, glow=None, gdir=(0, 0.1, -1), gsize=0.3):
    d = dirs(w, h); y = d[..., 1:2]; top, hor, bot = (np.asarray(c, np.float32) for c in (top, hor, bot))
    img = np.where(y > 0, hor + (top - hor) * np.clip(y, 0, 1) ** 0.5, hor + (bot - hor) * np.clip(-y * 6, 0, 1))
    if glow is not None:
        g = np.asarray(gdir, np.float32); g /= np.linalg.norm(g); k = np.clip(d @ g, 0, 1)[..., None]
        img = img + np.asarray(glow, np.float32) * k ** (1 / gsize)
    return img.astype(np.float32)

def build(spec):
    """-> dict(light=img for baking, show=img for display, sun=(dir, E) or None)"""
    if spec is None: return None
    i = spec.get('i', 1.0); tint = lin(spec.get('tint', '#ffffff')); sun = None; turn = 0.0; raw = None
    if spec.get('hdri'):
        img = load_hdr(spec['hdri'], spec.get('res', '2k'))
        if spec.get('share'): raw = img
        if spec.get('rot'): turn = int(spec['rot'] / 360 * img.shape[1]); img = np.roll(img, turn, 1)
        if spec.get('face') is not None:
            # turn the sky so that its sun lies toward the given azimuth direction
            _, sd, _ = extract_sun(cv2.resize(img, (1024, 512), interpolation=cv2.INTER_AREA))
            if sd is None:
                l = cv2.resize(img, (256, 128), interpolation=cv2.INTER_AREA) @ LUM; sd = dirs(256, 128)[np.unravel_index(l.argmax(), l.shape)]
            f = spec['face']; da = math.atan2(f[2], f[0]) - math.atan2(sd[2], sd[0]); turn = int(round(da / (2 * math.pi) * img.shape[1])); img = np.roll(img, turn, 1)
        small = cv2.resize(img, (1024, 512), interpolation=cv2.INTER_AREA)
        if spec.get('sun', True):
            nosun, sd, E = extract_sun(small)
            if sd is not None: sun = (sd, E)
        else: nosun = small
        # normalise so that i=1 gives an upward irradiance of about pi (a white card reads 1) for the sky alone
        ref = float(irradiance_up(nosun) @ LUM) if sun is None else float((irradiance_up(nosun) + sun[1] * max(sun[0][1], 0.2)) @ LUM)
        k = i * math.pi / max(ref, 1e-6) if spec.get('norm', True) else i
        if spec.get('sat') is not None:
            f = lambda a: (a @ LUM)[..., None] + (a - (a @ LUM)[..., None]) * spec['sat']
            nosun, img = f(nosun), f(img)
            if sun: sun = (sun[0], f(sun[1]))
        light = nosun * k * tint; show = img * k * tint
        if sun: sun = (sun[0], sun[1] * k * tint * spec.get('sunk', 1.0))
        if spec.get('ground') is not None:
            d = dirs(1024, 512); g = np.clip(-d[..., 1:2] * 8, 0, 1); gc = lin(spec['ground']) * (irradiance_up(light) / math.pi)
            light = light * (1 - g) + gc * g
            d2 = dirs(show.shape[1], show.shape[0]); g2 = np.clip(-d2[..., 1:2] * 8, 0, 1); show = show * (1 - g2) + gc * g2
    elif spec.get('img') is not None:
        light = show = np.asarray(spec['img'], np.float32) * i * tint
    else:
        c = lambda n, dflt: lin(spec.get(n, dflt)) * i
        light = show = gradient(c('top', '#4060a0'), c('hor', '#a0b0c0'), c('bot', '#202020'), glow=c('glow', '#000000') * spec.get('gk', 1) if spec.get('glow') else None, gdir=spec.get('gdir', (0, 0.1, -1)), gsize=spec.get('gsize', 0.3))
    show = show * spec.get('showk', 1.0)
    o = dict(light=cv2.resize(light, (512, 256), interpolation=cv2.INTER_AREA).astype(np.float32), show=show.astype(np.float32), sun=sun)
    if raw is not None:
        # one stored copy serves every set; the turn, tint and saturation are applied when drawn
        o.update(raw=(raw * k).astype(np.float32), turn=turn / raw.shape[1], tint=[float(v) for v in tint * spec.get('showk', 1.0)], sat=spec.get('sat', 1.0))
    return o

def encode(img, path, q=88):
    """HDR -> 8-bit webp. value = (e*e) * range... stored as sqrt(x/range) with a soft shoulder."""
    rng = float(max(np.percentile(img.max(-1), 99.7) * 1.5, 1e-3))
    e = np.sqrt(np.clip(img / rng, 0, 1)); save_img(e, path, q); return rng
