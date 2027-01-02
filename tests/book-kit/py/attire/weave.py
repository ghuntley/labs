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
    'tweed': ('ph/poly_wool_herringbone', 0.4, 1.6, 1.2),
    'knit': ('acg/Fabric019', 0.5, 1.2, 1.0),
    'rib': ('ph/ribbed_corduroy', 0.3, 1.3, 0.8),
    'linen': ('ph/hessian_380', 0.3, 1.3, 1.0),
    'canvas': ('ph/book_pattern', 0.3, 1.5, 0.9),
    'burlap': ('ph/hessian_230', 0.35, 1.2, 1.2),
    'leather': ('ph/leather_red_03', 0.5, 1.3, 0.8),
    'hide': ('ph/fabric_leather_02', 0.5, 1.3, 1.0),
    'fleece': ('ph/curly_teddy_natural', 0.5, 1.2, 1.0),
    'felt': ('ph/polar_fleece', 0.4, 1.4, 0.8),
    'brocade': ('ph/quatrefoil_jacquard_fabric', 1.0, 1.5, 1.3),
    'mail': ('acg/Chainmail004', 1.0, 0.8, 1.6),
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
    hp = max(c / 6, 24)
    tone = z(highpass(lum, hp))
    if h is not None: tone = tone * 0.65 + z(highpass(cv2.resize(h, d.shape[1::-1])[:S, :S, 0].astype(float), hp)) * 0.35
    nn = np.dstack([highpass(nn[..., i], hp) for i in range(2)])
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
    sd = nn.std() + 1e-6; nn = nn * min(ng * 0.11 / sd * 0.75, 5)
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


def grain(seed, sx=1.0, sy=1.0, n=N):
    """Zero-mean, unit-variance filtered noise; sx, sy are blur radii in pixels."""
    g = ndimage.gaussian_filter(np.random.default_rng(seed).standard_normal((n, n)), (sy, sx), mode='wrap')
    return g / (g.std() + 1e-9)


def scaled(h, k=0.12, tone=None, tg=1.0):
    """Layer from a height field with a chosen slope deviation."""
    dx = ndimage.sobel(h, 1, mode='wrap'); dy = ndimage.sobel(h, 0, mode='wrap'); sd = np.sqrt((dx.var() + dy.var()) / 2) + 1e-9
    nn = np.dstack([-dx, dy]) * (k / sd); nn = np.clip(nn, -0.95, 0.95)
    return np.dstack([nn * 0.5 + 0.5, unit(h if tone is None else tone, tg)])


def woven(n, pattern, seed, slub=0.3, fuzz=0.1, gap=0.15, warp_tone=0.0):
    """Interlaced threads. pattern(i, j) is True where the warp lies on top. Returns height and tone."""
    rng = np.random.default_rng(seed)
    wob = (fbm2(N, 4, 2, seed) - 0.5) * 0.6
    u, v = xx * n + wob, yy * n + wob.T
    i, j = np.floor(u).astype(int) % n, np.floor(v).astype(int) % n; fu, fv = u % 1, v % 1
    I, J = np.meshgrid(np.arange(n), np.arange(n))
    top = pattern(I, J).astype(float)
    # smooth the over/under transitions along each thread
    def along(t, a, b, f): return ndimage.map_coordinates(t, [b, a], order=1, mode='grid-wrap')
    tw = along(top, u - 0.5, v - 0.5, 0)
    prof = lambda f, w: np.sqrt(np.clip(1 - ((f - 0.5) * 2 / w) ** 2, 0, 1))
    sw = 1 - gap + slub * 0.25 * rng.standard_normal(n); sf = 1 - gap + slub * 0.25 * rng.standard_normal(n)
    warp = prof(fu, np.clip(sw[i], 0.6, 1.1)); weft = prof(fv, np.clip(sf[j], 0.6, 1.1))
    hw = warp * (0.35 + 0.65 * tw); hf = weft * (0.35 + 0.65 * (1 - tw))
    h = np.maximum(hw, hf)
    on = ss(-0.1, 0.1, hw - hf)
    fib = on * grain(seed + 1, 0.6, 6) + (1 - on) * grain(seed + 2, 6, 0.6)
    thick = on * grain(seed + 3, 1.5, 30) + (1 - on) * grain(seed + 4, 30, 1.5)
    tv = on * rng.standard_normal(n)[i] + (1 - on) * rng.standard_normal(n)[j]
    h = h + 0.08 * fib + 0.15 * slub * thick + fuzz * grain(seed + 5, 1.2, 1.2)
    tone = h * 0.8 + slub * 0.4 * (tv * 0.6 + thick * 0.6) + warp_tone * (on - 0.5)
    return ndimage.gaussian_filter(h, 0.7, mode='wrap'), tone


plain_p = lambda i, j: (i + j) % 2 == 0
twill_p = lambda i, j: (i + j) % 4 < 2
satin_p = lambda i, j: (i * 2 + j) % 4 != 0


def plain(): h, t = woven(64, plain_p, 1, 0.4); return scaled(h, 0.10, t, 0.8)
def twill(): h, t = woven(64, twill_p, 2, 0.3); return scaled(h, 0.11, t, 0.8)
def denim():
    # 3/1 warp-faced twill: indigo warp over pale weft, with slubs running down the warp
    h, t = woven(64, lambda i, j: (i + j) % 4 != 0, 26, 0.7, 0.1, 0.05, 1.2)
    slub = grain(27, 1.6, 40) * 0.7 + grain(28, 4, 60) * 0.5
    return scaled(h + 0.12 * slub, 0.11, t * 0.8 + slub * 0.45, 1.1)
def nylon(): h, t = woven(96, plain_p, 3, 0.1, 0.02, 0.05); return scaled(h, 0.07, t, 0.5)
def silk(): h, t = woven(96, satin_p, 4, 0.15, 0.0, 0.0); return scaled(h + 0.3 * grain(5, 20, 2), 0.06, t + grain(6, 30, 1.5) * 0.5, 0.5)
def carbon():
    h, t = woven(16, twill_p, 7, 0.0, 0.0, 0.02, 1.5); return scaled(h, 0.08, t, 1.3)


def wool():
    h, t = woven(48, twill_p, 8, 0.6, 0.3, 0.0)
    fz = grain(9, 1.0, 1.0) * 0.5 + grain(10, 2.5, 2.5) * 0.5 + grain(11, 6, 1.2) * 0.4
    h = ndimage.gaussian_filter(h, 1.5, mode='wrap') * 0.6 + fz * 0.35
    return scaled(h, 0.13, t * 0.5 + fz * 0.6, 0.9)


def jersey():
    """Stockinette: columns of V stitches."""
    n, m = 40, 56; u, v = xx * n, yy * m; fu = np.abs(u % 1 - 0.5) * 2
    ph = (v + fu * 0.9) % 1
    h = np.sin(ph * np.pi) ** 0.8 * np.sin(fu * np.pi) ** 0.6
    h = h + 0.1 * grain(12, 0.8, 0.8) + 0.15 * grain(13, 20, 2)
    return scaled(ndimage.gaussian_filter(h, 0.8, mode='wrap'), 0.10, h + 0.3 * grain(14, 25, 3), 0.8)


def velvet():
    h = grain(15, 0.8, 0.8) * 0.6 + grain(16, 3, 3) * 0.4
    return scaled(h, 0.08, h * 0.5 + (fbm2(N, 6, 4, 17) - 0.5) * 3, 0.7)


def suede():
    h = grain(18, 0.9, 1.6) * 0.6 + grain(19, 4, 4) * 0.5
    return scaled(h, 0.09, h * 0.4 + (fbm2(N, 8, 5, 20) - 0.5) * 4, 0.9)


def metal():
    d1, _, _ = worley2(N, 14, 2)   # hammer marks
    h = ndimage.gaussian_filter(d1, 4, mode='wrap') * 1.0 + fbm2(N, 8, 5, 4) * 0.4
    sc = scratches(N, 160, 3)
    brushed = grain(5, 12, 0.6)
    return scaled(h - sc * 0.12 + brushed * 0.004, 0.07, fbm2(N, 6, 5, 9) + sc * 0.5 + brushed * 0.03)


def paint():
    h = grain(21, 3, 3) * 0.5 + (fbm2(N, 6, 3, 12) - 0.5) * 3
    sc = scratches(N, 60, 5, (0.02, 0.1))
    return scaled(h - sc * 1.5, 0.04, fbm2(N, 8, 5, 13) * 0.6 + sc, 0.7)


def rubber():
    h = grain(22, 1.5, 1.5) + grain(23, 5, 5) * 0.5
    return scaled(h, 0.07, grain(24, 8, 8) + h * 0.5, 0.6)


def ripstop():
    h, t = woven(96, plain_p, 25, 0.1, 0.02, 0.05)
    g = ((np.abs((xx * 8) % 1 - 0.5) > 0.47) | (np.abs((yy * 8) % 1 - 0.5) > 0.47)).astype(float)
    g = ndimage.gaussian_filter(g, 1.5, mode='wrap')
    return scaled(h * 0.5 + g * 1.2, 0.09, g * 0.6 + t * 0.4, 0.8)


PROC = dict(quilt=quilt, webbing=webbing, fur=fur, metal=metal, paint=paint, rubber=rubber, ripstop=ripstop,
            plain=plain, twill=twill, denim=denim, nylon=nylon, silk=silk, carbon=carbon, wool=wool, jersey=jersey, velvet=velvet, suede=suede)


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


def layer(k):
    src = SCAN.get(k)
    return cached(f'weave3_{k}_{digest(src)}', lambda: (PROC[k]() if k in PROC else from_scan(*src, k)).astype(np.float32))


def sheet_of(ids, path, size=N, q=80):
    """Lays layers out in a grid of 6 columns."""
    layers = [layer(k) if size == N else cv2.resize(layer(k), (size, size), interpolation=cv2.INTER_AREA) for k in ids]
    cols = 6; rows = -(-len(layers) // cols)
    while len(layers) < rows * cols: layers.append(np.full((size, size, 3), 0.5))
    img = np.vstack([np.hstack(layers[r * cols:(r + 1) * cols]) for r in range(rows)])
    return save_img(img, path, q), img


def build(out=None):
    out = out or f'{OUT}/shared'
    n, img = sheet_of(list(CAT['weaves']), f'{out}/weave.webp'); print('weave', n)
    # single tiles, so that a game downloads only the weaves it uses
    os.makedirs(f'{out}/weave', exist_ok=True)
    for k in CAT['weaves']: save_img(layer(k), f'{out}/weave/{k}.webp', 80)
    print('marks', save_img(marks(), f'{out}/marks.webp', 85))
    return img


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else None)
