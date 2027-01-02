"""Scanned detail layers and noise used to texture baked props."""
import os, functools
import numpy as np, cv2, numba as nb
from .common import WORK, srgb2lin, load_img, rnd

LUM = np.float32([0.2126, 0.7152, 0.0722])

# name: (source, metres per tile, contrast, bump, grain axis in the image: 'v' when grain runs vertically)
LAYERS = {
    'wood': ('ph:oak_veneer_01', 0.8, 0.9, 0.6, 'v'),
    'oak': ('ph:oak_veneer_01', 1.0, 0.9, 0.6, 'v'),
    'walnut': ('acg:Wood051', 0.9, 1.0, 0.5, 'v'),
    'figured': ('ph:smoked_walnut_veneer', 1.0, 0.8, 0.4, 'u'),
    'mahogany': ('ph:sapele_veneer', 0.7, 0.7, 0.4, 'v'),
    'darkwood': ('ph:dark_wood', 1.0, 1.0, 0.7, 'v'),
    'oldwood': ('ph:wood_table_worn', 0.8, 1.0, 1.0, 'v'),
    'roughwood': ('ph:rough_wood', 0.8, 1.0, 1.0, 'v'),
    'planks': ('ph:wood_planks', 1.4, 1.0, 1.0, 'u'),
    'plywood': ('ph:plywood', 0.8, 0.8, 0.5, 'v'),
    'paint': ('acg:PaintedPlaster017', 0.8, 0.25, 0.25, ''),
    'paintmetal': ('acg:Metal027', 0.8, 0.3, 0.35, ''),
    'metal': ('acg:Metal032', 0.7, 0.5, 0.6, ''),
    'brushed': ('acg:Metal009', 0.6, 0.4, 0.5, ''),
    'forged': ('acg:Metal046B', 0.6, 0.8, 1.0, ''),
    'brass': ('acg:Metal048A', 0.5, 0.6, 0.6, ''),
    'bronze': ('acg:Metal007', 0.5, 0.8, 0.8, ''),
    'rust': ('ph:rust_coarse_01', 0.8, 1.0, 1.0, ''),
    'foil': ('acg:Foil002', 0.5, 0.5, 1.0, ''),
    'diamond': ('acg:DiamondPlate009', 0.5, 0.6, 1.0, ''),
    'plastic': ('acg:Plastic010', 0.4, 0.2, 0.3, ''),
    'rubber': ('acg:Rubber004', 0.4, 0.4, 0.6, ''),
    'ceramic': ('acg:Porcelain001', 0.4, 0.2, 0.25, ''),
    'clay': ('acg:Clay005', 0.5, 0.6, 0.7, ''),
    'paper': ('acg:Paper001', 0.3, 0.4, 0.5, ''),
    'cardboard': ('acg:Cardboard002', 0.5, 0.7, 0.6, ''),
    'stone': ('ph:rock_surface', 1.2, 0.8, 1.0, ''),
    'rock': ('acg:Rock030', 1.0, 0.9, 1.2, ''),
    'concrete': ('ph:concrete_wall_008', 1.5, 0.8, 0.8, ''),
    'plaster': ('ph:plastered_wall_04', 1.5, 0.5, 0.6, ''),
    'marble': ('acg:Marble012', 1.0, 1.0, 0.3, ''),
    'fabric': ('ph:rough_linen', 0.35, 0.8, 1.0, ''),
    'weave': ('acg:Fabric036', 0.3, 0.8, 1.0, ''),
    'velvet': ('ph:velour_velvet', 0.4, 0.8, 0.8, ''),
    'wool': ('ph:poly_wool_herringbone', 0.3, 0.9, 1.0, ''),
    'hessian': ('ph:hessian_230', 0.3, 0.9, 1.2, ''),
    'brocade': ('ph:floral_jacquard', 0.4, 1.0, 1.0, ''),
    'quilt': ('ph:denim_fabric', 0.3, 0.8, 1.0, ''),
    'boucle': ('ph:wool_boucle', 0.4, 0.9, 1.2, ''),
    'corduroy': ('ph:ribbed_corduroy', 0.3, 0.8, 1.2, ''),
    'carpet': ('acg:Carpet016', 0.6, 0.8, 1.0, ''),
    'leather': ('ph:leather_white', 0.4, 0.7, 1.0, ''),
    'oldleather': ('ph:brown_leather', 0.4, 0.9, 1.0, ''),
    'wicker': ('acg:Wicker010A', 0.4, 1.0, 1.0, ''),
    'wax': ('acg:Plastic010', 0.3, 0.15, 0.2, ''),
    'soil': ('ph:forest_ground_04', 0.6, 1.0, 1.0, ''),
}


def _flat(a, k=0.5):
    """Remove part of the broad blotching."""
    S = a.shape[0]; p = S // 4
    b = cv2.GaussianBlur(np.pad(a, p, mode='wrap'), (0, 0), S / 10)[p:-p, p:-p]
    return a - (b - a.mean()) * k


@functools.lru_cache(maxsize=48)
def layer(name, S=1024):
    """-> dict(d=(S,S,4) [lum ratio, rough dev, nx, ny], c=(S,S,3) chroma ratio, size, con, bump, grain, rgb=linear)."""
    src, size, con, bump, grain = LAYERS[name]
    f = f'{WORK}/layers/{name}_{S}.npz'
    if os.path.exists(f):
        z = np.load(f); d, c, rgb = z['d'].astype(np.float32), z['c'].astype(np.float32), z['rgb'].astype(np.float32)
    else:
        from . import sources
        t = sources.tex(src, '1k')
        rgb = srgb2lin(load_img(t['c'], 'RGB', S))
        l = rgb @ LUM; mean = max(float(l.mean()), 1e-3)
        ratio = _flat(l / mean, 0.4)
        c = np.clip(rgb / np.maximum(l, 1e-3)[..., None] / (rgb.reshape(-1, 3).mean(0) / mean), 0.5, 1.6)
        if 'n' in t: n = load_img(t['n'], 'RGB', S)[..., :2] * 2 - 1
        else: n = np.zeros((S, S, 2), np.float32)
        r = load_img(t['arm'], 'RGB', S)[..., 1] if 'arm' in t else load_img(t['r'], 'L', S) if 'r' in t else 0.5 - (ratio - 1) * 0.2
        r = (r - r.mean()) / max(float(r.std()), 0.02) * 0.08
        d = np.dstack([ratio, np.clip(r, -0.3, 0.3), n]).astype(np.float32)
        os.makedirs(os.path.dirname(f), exist_ok=True)
        tmp = f'{f}.{os.getpid()}.npz'; np.savez(tmp, d=d.astype(np.float16), c=c.astype(np.float16), rgb=rgb.astype(np.float16)); os.replace(tmp, f)
    d = d.copy(); l = d[..., 0]
    if grain:
        grain = 'v' if np.abs(np.diff(l, axis=1)).mean() > np.abs(np.diff(l, axis=0)).mean() else 'u'
    # bring every scan to a comparable strength; `con` and `bump` then scale it
    sd = float(l.std()); d[..., 0] = np.clip(1 + (l - 1) * min(4.0, 0.22 / max(sd, 0.01)), 0.2, 2.2)
    ns = float(np.abs(d[..., 2:]).mean()); d[..., 2:] = np.clip(d[..., 2:] * min(6.0, 0.08 / max(ns, 0.004)), -0.9, 0.9)
    return dict(d=d, c=c, rgb=rgb, size=size, con=con, bump=bump, grain=grain, src=src)


def pnoise(S, cells, seed=0, oct=5, gain=0.5):
    R = rnd(seed); out = np.zeros((S, S), np.float32); a, tot = 1.0, 0.0
    cx, cy = (cells, cells) if np.isscalar(cells) else cells
    for _ in range(oct):
        if cx > S or cy > S: break
        g = R.random((cy, cx)).astype(np.float32)
        up = cv2.resize(np.tile(g, (3, 3)), (S * 3, S * 3), interpolation=cv2.INTER_CUBIC)[S:2 * S, S:2 * S]
        out += a * up; tot += a; a *= gain; cx *= 2; cy *= 2
    return uniform(out / tot)


def uniform(a):
    """Equalise to a uniform 0..1 distribution."""
    o = np.argsort(a, axis=None); r = np.empty(a.size, np.float32); r[o] = np.linspace(0, 1, a.size); return r.reshape(a.shape)


@functools.lru_cache(maxsize=1)
def grunge(S=1024):
    """(S,S,4): broad noise, chipping noise, scratches, smudges. Uniform 0..1 except scratches."""
    f = f'{WORK}/layers/grunge3_{S}.npy'
    if os.path.exists(f): return np.load(f).astype(np.float32)
    from . import sources
    broad = pnoise(S, 4, 11, 5)
    chip = uniform(pnoise(S, 12, 5, 6, 0.65) * 0.7 + pnoise(S, 48, 9, 3) * 0.3)
    try:
        t = sources.acg('Scratches003'); sc = load_img(t.get('o') or t.get('r') or t.get('c'), 'L', S)
        sc = np.clip(sc / max(np.percentile(sc, 99.7), 1e-3), 0, 1)
    except Exception: sc = np.zeros((S, S), np.float32)
    try:
        t = sources.acg('Smear002'); sm = uniform(cv2.GaussianBlur(load_img(t.get('r') or t.get('o') or t.get('c'), 'L', S), (0, 0), 3) * 0.4 + pnoise(S, 6, 3) * 0.6)
    except Exception: sm = pnoise(S, 8, 3)
    g = np.dstack([broad, chip, sc, sm]).astype(np.float32)
    os.makedirs(os.path.dirname(f), exist_ok=True); np.save(f, g.astype(np.float16)); return g


@nb.njit(parallel=True, cache=True, fastmath=True)
def _sample(img, uv, out, wrap):
    H, W, C = img.shape
    for i in nb.prange(uv.shape[0]):
        x = uv[i, 0] * W - 0.5; y = uv[i, 1] * H - 0.5
        x0 = int(np.floor(x)); y0 = int(np.floor(y)); fx = x - x0; fy = y - y0
        if wrap:
            xa = x0 % W; xb = (x0 + 1) % W; ya = y0 % H; yb = (y0 + 1) % H
        else:
            xa = min(max(x0, 0), W - 1); xb = min(max(x0 + 1, 0), W - 1); ya = min(max(y0, 0), H - 1); yb = min(max(y0 + 1, 0), H - 1)
        for c in range(C):
            out[i, c] = (img[ya, xa, c] * (1 - fx) + img[ya, xb, c] * fx) * (1 - fy) + (img[yb, xa, c] * (1 - fx) + img[yb, xb, c] * fx) * fy


def sample(img, uv, wrap=True):
    """Bilinear lookup; uv with v down the rows."""
    img = np.asarray(img, np.float32)
    one = img.ndim == 2
    if one: img = img[..., None]
    out = np.empty((len(uv), img.shape[2]), np.float32)
    _sample(np.ascontiguousarray(img), np.ascontiguousarray(uv, np.float32), out, wrap)
    return out[:, 0] if one else out


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def h2n(h, k=1.0, wrap=True):
    """Height -> tangent-space normal (x right, y up the image)."""
    if wrap: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    else: dy, dx = np.gradient(h)
    n = np.dstack([-dx * k, dy * k, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)
