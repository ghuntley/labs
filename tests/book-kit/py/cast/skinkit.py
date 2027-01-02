"""Prepared source maps for skin and eyes, in the head's UV layout.

Built once from CharMorph Vitruvian (CC0) by tools/cast/skinkit.py and shipped in the library as `skinkit`.
Without them the builder falls back to plain synthetic maps.
"""
import functools, json, os, subprocess
import numpy as np, cv2
from .geo import *

DIR = os.environ.get('CAST_SKINKIT', os.path.join(KIT_HOME, 'lib', 'cast', 'skinkit'))
HR = 0.12   # height range stored in 16 bits


def available():
    if not os.path.exists(f'{DIR}/kit.json') and not os.environ.get('CAST_NOFETCH'):
        subprocess.run(['sh', os.path.join(HERE, '../../tools/cast/fetch.sh'), 'skinkit'], check=False, capture_output=True)
    return os.path.exists(f'{DIR}/kit.json')


def _srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def _lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _w16(p, a): cv2.imwrite(p, np.round(np.clip(a / HR * 0.5 + 0.5, 0, 1) * 65535).astype(np.uint16))
def _r16(p): return (cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535 - 0.5) * 2 * HR


def _resize(a, n): return a if a.shape[0] == n else cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA if n < a.shape[0] else cv2.INTER_CUBIC)


@functools.lru_cache(None)
def info(): return json.load(open(f'{DIR}/kit.json')) if available() else {}


@functools.lru_cache(24)
def get(name, n=1024):
    """light, dark: linear albedo (dark scaled up by info()['darkGain']). height, age: signed relief. rough, conf: 0..1."""
    if not available(): return _fallback(name, n)
    if name in ('height', 'age', 'pores', 'limbs_h'): return _resize(_r16(f'{DIR}/{name}.png'), n) * (2 if name == 'age' else 1)
    if name == 'limbs': return _resize(load_img(f'{DIR}/limbs.webp'), n) * 2
    if name in ('light', 'dark'): return _lin(_resize(load_img(f'{DIR}/{name}.webp'), n)).astype(np.float32)
    return _resize(load_img(f'{DIR}/{name}.png', 'L'), n)


@functools.lru_cache(None)
def image(name): return load_img(f'{DIR}/{name}.webp') if available() else None


def has(name): return available() and any(os.path.exists(f'{DIR}/{name}.{x}') for x in ('png', 'webp'))


def _fallback(name, n):
    from . import texfields as tf
    if name == 'light': return np.ones((n, n, 3), np.float32) * np.float32([0.54, 0.29, 0.2])
    if name == 'dark': return np.ones((n, n, 3), np.float32) * np.float32([0.32, 0.11, 0.06])
    if name == 'height': return (tf.grain(n, 5, 1.0) * 0.003).astype(np.float32)
    if name == 'pores': return (tf.grain(n, 6, 2.0) * 0.005).astype(np.float32)
    if name == 'rough': return np.full((n, n), 0.4, np.float32)
    return np.zeros((n, n), np.float32)


def dark_gain(): return info().get('darkGain', 6.0)


# ------------------------------------------------------------------ building
def _tileable(p):
    """Make a patch wrap by cross-fading it with a half-shifted copy, keeping variance."""
    n = len(p); t = np.abs(np.linspace(-1, 1, n)); w = np.clip((1 - np.maximum(t[:, None], t[None])) * 3, 0, 1)
    q = np.roll(p, (n // 2, n // 2), (0, 1)); return (p * w + q * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)


def build(out=DIR, n=2048):
    from . import vitruvian as v
    os.makedirs(out, exist_ok=True)
    uv, conf = v.transfer(n)
    hp = lambda a, s: a - cv2.GaussianBlur(a, (0, 0), s)
    light = v.pull(v.tex('Light_Skin_Color.1001', 4096), n); dark = v.pull(v.tex('Dark_Skin_Color.1001', 4096), n)
    save_img(_srgb(light), f'{out}/light.webp', 95); save_img(_srgb(dark * 6), f'{out}/dark.webp', 95)
    H4 = v.tex('Skin_Height.1001', 4096)
    _w16(f'{out}/height.png', v.pull(hp(H4, 40), n))
    _w16(f'{out}/age.png', _resize(v.pull(hp(v.tex('Skin_Age_Height.1001', 4096) - 0.5, 120), n), 1024) * 0.5)
    save_img(_resize(v.pull(v.tex('Skin_Roughness.1001', 2048), n), 1024), f'{out}/rough.png')
    save_img(_resize(conf, 1024), f'{out}/conf.png')
    p = hp(H4[1900:2412, 1300:1812].copy(), 14); p /= np.sqrt(cv2.GaussianBlur(p * p, (0, 0), 60)) + 1e-5
    _w16(f'{out}/pores.png', _tileable(p) * 0.006)
    save_img(_srgb(v.tex('Iris_Color.1007', 1024) * 4), f'{out}/iris.webp', 95)
    save_img(_srgb(v.tex('Sclera_Color.1005', 1024)), f'{out}/sclera.webp', 95)
    build_limbs(out)
    json.dump(dict(v=2, n=n, darkGain=6.0, source='CharMorph Vitruvian (CC0)'), open(f'{out}/kit.json', 'w'))


def build_limbs(out=DIR, n=2048):
    """Colour (relative, stored halved) and relief of the limbs in the body layout."""
    from . import vitbody
    c, h, k = vitbody.transfer(n)
    ref = np.median(c[k > 0.9], 0)
    rel = np.clip(c / ref, 0.4, 1.6); rel = 1 + (rel - 1) * k[..., None]
    save_img(rel / 2, f'{out}/limbs.webp', 94); _w16(f'{out}/limbs_h.png', _resize((h * k).astype(np.float32), n))
    save_img(_resize(k.astype(np.float32), 1024), f'{out}/limbs_c.png')
