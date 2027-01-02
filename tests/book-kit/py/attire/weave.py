"""Shared detail textures: one tileable layer per weave (nx, ny, tone) and a sheet of wear marks.
   python -m attire.weave"""
import os, json, glob
import numpy as np, cv2
from scipy import ndimage
from .geo import *
from . import sources
from .recipe import CAT

N = 512
# weave: (source, crop fraction of the scan, normal gain, tone gain)
SCAN = {
    'plain': ('ph/rough_linen', 0.25, 1.6, 1.0),
    'twill': ('ph/denim_fabric_05', 0.25, 2.2, 1.0),
    'denim': ('ph/denmin_fabric_02', 0.5, 1.6, 1.3),
    'wool': ('ph/caban', 0.35, 1.6, 1.0),
    'tweed': ('ph/poly_wool_herringbone', 0.4, 1.8, 1.3),
    'knit': ('acg/Fabric019', 0.5, 1.2, 1.0),
    'jersey': ('ph/knitted_fleece', 0.3, 1.6, 1.0),
    'rib': ('ph/ribbed_corduroy', 0.3, 1.3, 0.8),
    'linen': ('ph/hessian_380', 0.3, 1.4, 1.1),
    'canvas': ('ph/book_pattern', 0.3, 1.8, 1.0),
    'burlap': ('ph/hessian_230', 0.35, 1.2, 1.2),
    'silk': ('ph/crepe_satin', 0.5, 1.5, 0.6),
    'velvet': ('ph/velour_velvet', 0.5, 1.5, 1.0),
    'leather': ('ph/brown_leather', 0.4, 1.6, 1.0),
    'hide': ('ph/fabric_leather_02', 0.5, 1.4, 1.0),
    'suede': ('ph/scuba_suede', 0.5, 1.8, 0.9),
    'fleece': ('ph/curly_teddy_natural', 0.5, 1.2, 1.0),
    'nylon': ('ph/terlenka', 0.3, 2.0, 0.6),
    'felt': ('ph/polar_fleece', 0.4, 1.5, 0.8),
    'brocade': ('ph/quatrefoil_jacquard_fabric', 1.0, 1.5, 1.3),
    'mail': ('acg/Chainmail004', 1.0, 0.8, 1.6),
    'carbon': ('acg/Fabric004', 1.0, 1.0, 1.0),
}


def _load(d, k):
    f = glob.glob(f'{SRC}/{d}/{k}.*'); return load_img(f[0], 'RGB') if f else None


def tileable(a, band=0.18):
    """Cross-fade a crop with its half-offset copy so that it wraps."""
    n = a.shape[0]; b = np.roll(a, (n // 2, n // 2), (0, 1))
    x = np.abs(np.linspace(-1, 1, n)); w = 1 - ss(1 - band * 2, 1.0, x); w = np.minimum(w[:, None], w[None])
    if a.ndim == 3: w = w[..., None]
    m = a.mean((0, 1)); o = (a - m) * w + (b - m) * (1 - w)
    return m + o / np.sqrt(w ** 2 + (1 - w) ** 2)


def highpass(a, s):
    return a - ndimage.gaussian_filter(a, s, mode='wrap')


def unit(a, k=1.0):
    a = (a - a.mean()) / (a.std() + 1e-6); return np.clip(0.5 + a * 0.16 * k, 0, 1)


def best_period(g, c, axis):
    """Crop length near c at which the pattern repeats best along an axis."""
    g = g if axis == 1 else g.T
    ref = g[:512, :48]; best, bc = 1e9, c
    for k in range(int(c * 0.85), min(int(c * 1.15), g.shape[1] - 60)):
        e = np.abs(g[:512, k:k + 48] - ref).mean()
        if e < best: best, bc = e, k
    return bc


def wrap_cut(a, cx, cy, band=24):
    """Crop a[:cy, :cx] and hide the cut with a narrow blend from the continuation."""
    o = a[:cy, :cx].copy(); w = np.linspace(0, 1, band)
    sh = (1, band) + (1,) * (a.ndim - 2)
    o[:, :band] = a[:cy, cx:cx + band] * (1 - w.reshape(sh)) + o[:, :band] * w.reshape(sh)
    ext = a[cy:cy + band, :cx].copy(); ext[:, :band] = a[cy:cy + band, cx:cx + band] * (1 - w.reshape(sh)) + ext[:, :band] * w.reshape(sh)
    sh = (band, 1) + (1,) * (a.ndim - 2)
    o[:band] = ext * (1 - w.reshape(sh)) + o[:band] * w.reshape(sh)
    return o


PERIODIC = {'plain', 'twill', 'denim', 'tweed', 'knit', 'jersey', 'rib', 'linen', 'canvas', 'burlap', 'nylon'}


def from_scan(src, crop, ng, tg, key=''):
    d, n = _load(src, 'diff'), _load(src, 'nor'); h = _load(src, 'disp')
    S = min(d.shape[:2]); c = int(S * crop)
    lum = d[:S, :S].astype(float) @ [0.3, 0.59, 0.11]; nn = n[:S, :S, :2].astype(float) * 2 - 1
    z = lambda q: q / (q.std() + 1e-6)
    tone = z(highpass(lum, S / 24))
    if h is not None: tone = tone * 0.65 + z(highpass(cv2.resize(h, d.shape[1::-1])[:S, :S, 0].astype(float), S / 24)) * 0.35
    st = np.dstack([nn - nn.mean((0, 1)), tone])
    if crop < 1:
        if key in PERIODIC:
            cx, cy = best_period(tone, c, 1), best_period(tone, c, 0); st = wrap_cut(st, cx, cy)
        else:
            o = (S - c) // 2; st = st[o:o + c, o:o + c]
    st = cv2.resize(st.astype(np.float32), (N, N), interpolation=cv2.INTER_AREA if c > N else cv2.INTER_CUBIC).astype(float)
    if crop < 1 and key not in PERIODIC: st = tileable(st)
    nn, tone = st[..., :2], st[..., 2]
    # normalise slope so that every layer has comparable presence
    sd = nn.std() + 1e-6; nn = nn * min(ng * 0.11 / sd * 0.75, 6)
    return np.dstack([np.clip(nn * 0.5 + 0.5, 0, 1), unit(tone, tg)])


def from_height(h, k=4.0, tone=None, tg=1.0):
    n = height_to_normal(h, k, wrap=True)
    return np.dstack([n[..., :2], unit(h if tone is None else tone, tg)])


yy, xx = np.mgrid[0:N, 0:N] / N


def quilt():
    # diamond quilting, 4 across
    u, v = (xx + yy) * 4, (xx - yy) * 4
    fu, fv = np.abs(u % 1 - 0.5) * 2, np.abs(v % 1 - 0.5) * 2
    e = np.maximum(fu, fv); h = np.sqrt(np.clip(1 - e ** 2.5, 0, 1)) * 0.9
    h += (fbm2(N, 16, 4, 3) - 0.5) * 0.25 + 0.04 * np.sin(xx * 2 * np.pi * 128) * np.sin(yy * 2 * np.pi * 128)
    st = ((e > 0.95) & (((u + v) * 12) % 1 < 0.6)) * 0.1
    return from_height(ndimage.gaussian_filter(h + st, 1.0, mode='wrap'), 14, h)


def webbing():
    rows = 24; v = yy * rows; u = xx * 48
    r = np.floor(v); f = v % 1
    h = np.sin(f * np.pi) ** 0.7 * (0.75 + 0.25 * np.sin((u + r * 0.5) * 2 * np.pi))
    h += (fbm2(N, 32, 3, 5) - 0.5) * 0.3
    return from_height(ndimage.gaussian_filter(h, 0.8, mode='wrap'), 3)


def fur():
    rng = np.random.default_rng(4); img = np.zeros((N * 3, N * 3), np.float32)
    flow = fbm2(N, 3, 3, 8)
    for i in range(9000):
        x, y = rng.random(2) * N; a = np.pi / 2 + (flow[int(y), int(x)] - 0.5) * 2.0 + rng.normal(0, 0.15); L = rng.uniform(30, 80)
        t = np.linspace(0, 1, 8); bend = rng.normal(0, 0.4)
        px = x + np.cumsum(np.cos(a + bend * t)) * L / 8; py = y + np.cumsum(np.sin(a + bend * t)) * L / 8
        val = float(0.3 + 0.7 * i / 9000 * rng.uniform(0.6, 1.0))
        for ox in (0, N, 2 * N):
            for oy in (0, N, 2 * N):
                if abs(px[0] + ox - 1.5 * N) < N / 2 + 90 and abs(py[0] + oy - 1.5 * N) < N / 2 + 90:
                    cv2.polylines(img, [np.stack([px + ox, py + oy], 1).astype(np.int32)], False, val, 2, cv2.LINE_AA)
    h = img[N:2 * N, N:2 * N].astype(float)
    return from_height(ndimage.gaussian_filter(h, 1.2, mode='wrap'), 5, h, 1.3)


def scratches(n, count, seed, length=(0.03, 0.2), width=1):
    rng = np.random.default_rng(seed); img = np.zeros((n, n), np.float32)
    for _ in range(count):
        x, y = rng.random(2) * n; a = rng.uniform(0, np.pi) if rng.random() < 0.5 else rng.normal(0.6, 0.3); L = rng.uniform(*length) * n
        t = np.linspace(0, 1, 10); b = rng.normal(0, 0.3)
        px = x + np.cumsum(np.cos(a + b * t)) * L / 10; py = y + np.cumsum(np.sin(a + b * t)) * L / 10; v = float(rng.uniform(0.3, 1))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): cv2.polylines(img, [(np.stack([px + ox, py + oy], 1) * 4).astype(np.int32)], False, v, width, cv2.LINE_AA, 2)
    return img.astype(float)


def metal():
    d1, _, _ = worley2(N, 14, 2)   # hammer marks
    h = d1 * 0.6 + fbm2(N, 8, 5, 4) * 0.5
    sc = scratches(N, 160, 3)
    brushed = ndimage.gaussian_filter(np.random.default_rng(1).random((N, N)), (0.6, 12), mode='wrap')
    brushed = (brushed - brushed.mean()) / brushed.std()
    return from_height(ndimage.gaussian_filter(h, 3, mode='wrap') - sc * 0.15 + brushed * 0.006, 10, fbm2(N, 6, 5, 9) + sc * 0.5 + brushed * 0.03)


def paint():
    h = fbm2(N, 48, 3, 11) * 0.5 + fbm2(N, 6, 3, 12)
    sc = scratches(N, 60, 5, (0.02, 0.1))
    return from_height(h - sc * 0.3, 6, fbm2(N, 8, 5, 13) * 0.6 + sc, 0.8)


def rubber():
    h = fbm2(N, 64, 3, 21)
    return from_height(h, 3, fbm2(N, 16, 4, 22), 0.6)


def ripstop():
    g = ((xx * 8) % 1 < 0.04) | ((yy * 8) % 1 < 0.04)
    w = 0.5 + 0.25 * np.sin(xx * 2 * np.pi * 128) + 0.25 * np.sin(yy * 2 * np.pi * 128)
    h = ndimage.gaussian_filter(g.astype(float), 1.5, mode='wrap') + w * 0.15 + (fbm2(N, 6, 4, 2) - 0.5) * 1.5
    return from_height(h, 5, g * 0.5 + w * 0.3 + fbm2(N, 8, 3, 3) * 0.5, 0.8)


PROC = dict(quilt=quilt, webbing=webbing, fur=fur, metal=metal, paint=paint, rubber=rubber, ripstop=ripstop)


def marks(n=1024):
    """R broad grime, G scratches and scuffs, B chips and speckle."""
    a = fbm2(n, 4, 7, 31); b = fbm2(n, 12, 5, 32)
    grime = np.clip((a * 0.65 + b * 0.35 - 0.5) * 2.2 + 0.5, 0, 1)
    sc = np.maximum(scratches(n, 500, 7, (0.01, 0.12)), scratches(n, 80, 8, (0.1, 0.3)))
    scuff = ndimage.gaussian_filter(np.random.default_rng(3).random((n, n)), (1.0, 10), mode='wrap'); scuff = (scuff - scuff.mean()) / scuff.std()
    sc = np.clip(sc + np.clip(scuff - 1.2, 0, 2) * 0.3 * ss(0.5, 0.7, b), 0, 1)
    d1, d2, _ = worley2(n, 40, 5)
    chips = fbm2(n, 24, 5, 41) * 0.7 + (1 - np.clip(d1, 0, 1)) * 0.3
    chips = (chips - chips.min()) / np.ptp(chips)
    # equalise so thresholds behave linearly
    def eq(x): r = np.argsort(np.argsort(x.ravel())); return (r / x.size).reshape(x.shape)
    return np.dstack([eq(grime), sc, eq(chips)])


def build(out=None):
    out = out or f'{OUT}/shared'
    layers = []
    for k in CAT['weaves']:
        layers.append(PROC[k]() if k in PROC else from_scan(*SCAN[k], k))
        print(k, flush=True)
    # layers laid out in a grid of 6 columns
    cols = 6; rows = -(-len(layers) // cols)
    while len(layers) < rows * cols: layers.append(np.full((N, N, 3), 0.5))
    img = np.vstack([np.hstack(layers[r * cols:(r + 1) * cols]) for r in range(rows)])
    print('weave', save_img(img, f'{out}/weave.webp', 82))
    print('marks', save_img(marks(), f'{out}/marks.webp', 88))
    return img


if __name__ == '__main__':
    build()
