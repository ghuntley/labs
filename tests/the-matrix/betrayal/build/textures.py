"""Builds the shared texture pack in games/the-matrix/assets/betrayal/tex/.
CC0 scans from Poly Haven are fetched into a cache, resized and graded; the rest is procedural.
Every surface gets `<name>.webp` (base colour), `<name>_n.webp` (normal) and `<name>_o.webp`
(R occlusion, G roughness, B metalness). Surfaces used in a second finish class add `<name>_<class>_o.webp`.
Surfaces with relief keep height in the blue channel of the normal map for parallax occlusion mapping.
  PYTHONPATH=<numpy,pillow> python3 textures.py [cache_dir]
"""
import io, json, os, sys, math, subprocess, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/betrayal/tex'))
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ph'
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
rng = np.random.default_rng(7)


def fetch(u, o):
    if not os.path.exists(o): subprocess.run(['curl', '-sfL', '-A', 'matrix-build/1.0', u, '-o', o], check=True)
    return o


def scan(t, m):
    d = json.load(open(fetch(f'https://api.polyhaven.com/files/{t}', f'{CACHE}/{t}.json')))
    e = d[{'diff': 'Diffuse', 'nor': 'nor_gl', 'rough': 'Rough', 'arm': 'arm', 'disp': 'Displacement'}[m]]['1k']; e = e.get('jpg') or e.get('png')
    return Image.open(fetch(e['url'], f'{CACHE}/{t}_{m}.jpg')).convert('RGB')


def arr(im, n=512): return np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def save(a, name, q=75): (a if isinstance(a, Image.Image) else img(a)).save(f'{OUT}/{name}.webp', quality=q, method=6)
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def noise(n, f, seed=0, oct=4):
    """Tileable fractal noise in 0..1."""
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(oct):
        k = int(f * 2 ** o)
        if k > n: break
        g = r.random((k, k)).astype(np.float32)
        x = np.arange(n) * k / n; i = x.astype(int); t = x - i; t = t * t * (3 - 2 * t); j = (i + 1) % k
        a = g[i][:, i] * (1 - t)[None] + g[i][:, j] * t[None]; b = g[j][:, i] * (1 - t)[None] + g[j][:, j] * t[None]
        out += amp * (a * (1 - t)[:, None] + b * t[:, None]); tot += amp; amp *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min() + 1e-6)


def normal(h, k=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 0.5 + 0.5


def neutral(a, mean=0.72, con=1.0, sat=0.0):
    l = a @ np.array([0.3, 0.59, 0.11], np.float32); m = l.mean()
    g = (l - m) * con + mean; c = a - a.mean((0, 1))
    return np.clip(g[..., None] * (1 - sat) + (c * con + mean) * sat, 0, 1)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# name: (source, size, treatment, normal size)
SCANS = {
    'brick': ('red_brick_03', 1024, None, 512),
    'brick2': ('factory_brick', 1024, None, 512),
    'brickold': ('dark_brick_wall', 512, lambda a: a * 1.25, 512),
    'plaster': ('painted_plaster_wall', 512, lambda a: neutral(a, 0.8, 2.2), 512),
    'grime': ('worn_plaster_wall', 1024, lambda a: neutral(a, 0.72, 0.7, 0.35), 512),
    'peeling': ('damaged_plaster', 1024, lambda a: neutral(a, 0.7, 0.85, 0.6), 512),
    'concrete': ('concrete_wall_008', 1024, lambda a: neutral(a, 0.7, 2.0, 0.2), 512),
    'floorc': ('concrete_floor_worn_001', 512, lambda a: neutral(a, 0.62, 2.0, 0.2), 512),
    'pave': ('concrete_pavement', 512, lambda a: neutral(a, 0.65, 1.6, 0.3), 512),
    'asphalt': ('asphalt_02', 1024, lambda a: neutral(a, 0.42, 1.5, 0.4), 512),
    'boards': ('wood_floor', 512, lambda a: neutral(a, 0.62, 1.6, 0.5), 512),
    'oldboards': ('old_wood_floor', 1024, lambda a: a * 1.5, 512),
    'wood': ('oak_veneer_01', 512, lambda a: neutral(a, 0.7, 1.8, 0.4), 512),
    'planks': ('weathered_planks', 512, lambda a: neutral(a, 0.6, 1.3, 0.6), 512),
    'carpet': ('dirty_carpet', 512, lambda a: neutral(a, 0.6, 2.5, 0.3), 256),
    'rust': ('rusty_metal_02', 512, lambda a: a * [0.62, 0.5, 0.42], 256),
    'paintmetal': ('green_metal_rust', 512, lambda a: neutral(a, 0.7, 2.5, 0.2), 512),
    'shutter': ('painted_metal_shutter', 512, lambda a: neutral(a, 0.65, 1.8, 0.3), 512),
    'corrugated': ('corrugated_iron_02', 512, lambda a: neutral(a, 0.65, 1.6, 0.3), 512),
    'brocade': ('quatrefoil_jacquard_fabric', 512, lambda a: neutral(a, 0.7, 3.0), 512),
    'leather': ('brown_leather', 512, lambda a: neutral(a, 0.7, 2.5), 512),
}

# Finish of each scan: mean roughness, spread, and the share of that spread that comes from broad wear.
FINISH = {
    'brick': (0.82, 0.08, 0.4), 'brick2': (0.8, 0.1, 0.4), 'brickold': (0.72, 0.13, 0.6), 'plaster': (0.78, 0.08, 0.6),
    'grime': (0.8, 0.1, 0.5), 'peeling': (0.8, 0.1, 0.4), 'concrete': (0.82, 0.08, 0.5), 'floorc': (0.52, 0.12, 0.6),
    'pave': (0.8, 0.08, 0.5), 'asphalt': (0.58, 0.14, 0.6), 'boards': (0.5, 0.1, 0.5),
    'oldboards': (0.6, 0.12, 0.5), 'wood': (0.5, 0.06, 0.6), 'planks': (0.8, 0.09, 0.4), 'carpet': (0.92, 0.04, 0.5),
    'rust': (0.72, 0.1, 0.4), 'paintmetal': (0.5, 0.1, 0.5), 'shutter': (0.55, 0.12, 0.5), 'corrugated': (0.45, 0.1, 0.5),
    'brocade': (0.68, 0.12, 0.2), 'leather': (0.48, 0.1, 0.4),
}
# Other finish classes of the same surface: {class: (mean, spread)}. Keep in step with `FINISH2` in view/surface.js.
OTHER = {'plaster': {'g': (0.24, 0.07)}, 'floorc': {'p': (0.3, 0.1), 'g': (0.2, 0.12)}, 'leather': {'g': (0.26, 0.07)}, 'paintmetal': {'x': (0.36, 0.1)}}
# Share of each metal surface that is bare metal. The rest is paint, rust or dirt.
BARE = {'rust': 0.2, 'paintmetal': 0.08, 'shutter': 0.12, 'corrugated': 0.75, 'paintmetal_x': 0.94}
# Scans whose relief is packed into the normal map for parallax: width of the broad swell removed (share of the
# tile) and the percentile that sits at the top of the surface. Depths live in `RELIEF` in view/surface.js.
RELIEF = {'brick': (0.05, 80), 'brick2': (0.04, 75), 'brickold': (0.08, 80), 'peeling': (0.12, 70), 'pave': (0.05, 60), 'asphalt': (0.012, 0),
          'boards': (0.03, 60), 'oldboards': (0.02, 60), 'planks': (0.04, 60), 'concrete': (0.03, 60), 'floorc': (0.02, 60), 'shutter': (0, 96), 'corrugated': (0, 96)}
# Normal strength (spread of x, y) wanted where the scan is faint.
LIFT = {'wood': 0.06, 'concrete': 0.1, 'boards': 0.1, 'planks': 0.12, 'paintmetal': 0.08, 'leather': 0.14, 'brocade': 0.14, 'carpet': 0.16, 'plaster': 0.07, 'oldboards': 0.12, 'grime': 0.12, 'rust': 0.12, 'pave': 0.12}


def z(a): return np.clip((a - a.mean()) / (a.std() + 1e-6), -2.5, 2.5)
def span(a, lo=1, hi=99): p0, p1 = np.percentile(a, [lo, hi]); return np.clip((a - p0) / max(p1 - p0, 1e-6), 0, 1).astype(np.float32)
def fit(a, n):
    """Resize a float map (or a stack of them) to n pixels on its long side."""
    a = np.asarray(a, np.float32); h, w = a.shape[:2]
    if max(h, w) == n: return a
    size = (n, round(h * n / w)) if w >= h else (round(w * n / h), n)
    one = lambda c: np.asarray(Image.fromarray(c.astype(np.float32), 'F').resize(size, Image.BOX if n < max(h, w) else Image.BILINEAR))
    return one(a) if a.ndim == 2 else np.stack([one(a[..., i]) for i in range(a.shape[2])], -1)
def blur(a, s):
    """Tileable Gaussian blur of `s` pixels."""
    if s <= 0: return a
    h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * s) ** 2 * (fx * fx + fy * fy)), s=(h, w)).astype(np.float32)
def cavity(h, k=1.0):
    """Occlusion of the dips in a height field."""
    n = max(h.shape); d = np.maximum(blur(h, n / 100) - h, 0) * 0.6 + np.maximum(blur(h, n / 25) - h, 0) * 0.4
    return np.clip(1 - d * k, 0.35, 1)
def orm(name, ao, rough, metal=0.0, n=256, q=75):
    f = lambda c: np.broadcast_to(np.asarray(c, np.float32), np.shape(rough))
    save(fit(np.stack([f(ao), np.clip(f(rough), 0.05, 1), f(metal)], -1), n), name + '_o', q)
def nrm(name, h, k, n=256, q=75): save(fit(normal(h, k), n), name + '_n', q)
def unit(xy):
    l = np.linalg.norm(xy, axis=-1, keepdims=True); xy = xy * np.minimum(1, 0.95 / np.maximum(l, 1e-6))
    return np.concatenate([xy, np.sqrt(1 - (xy ** 2).sum(-1, keepdims=True))], -1) * 0.5 + 0.5


def packed(name, n01, h, n=512, kb=130):
    """Normal map with height in blue. Lossy WebP smears channels into each other, so this is lossless
    over a reduced number of levels, the finest that fits the budget."""
    a = fit(np.dstack([n01[..., :2], h]), n)
    for soft, ln, lh in ((0, 96, 63), (0.6, 64, 48), (0.8, 48, 40), (1.0, 40, 32), (1.3, 32, 24)):
        xy = np.stack([blur(a[..., i], soft) for i in (0, 1)], -1) if soft else a[..., :2]
        hh = blur(a[..., 2], soft * 1.2)
        q = np.dstack([np.round((xy - 0.5) * ln) / ln + 0.5, np.round(hh * lh) / lh])
        b = io.BytesIO(); img(q).save(b, 'WEBP', lossless=True, quality=60, method=4)
        if b.tell() <= kb * 1024: break
    open(f'{OUT}/{name}_n.webp', 'wb').write(b.getvalue())


def relief_of(name, D):
    n = D.shape[0]; w, top = RELIEF[name]
    d = D - blur(D, n * w) if w else D
    if name == 'asphalt':   # only the cracks read at this scale
        return 1 - 0.8 * ss(1.2, 4.0, -d / (d.std() + 1e-6)) - 0.2 * (1 - span(blur(d, 1.5)))
    if name in ('concrete', 'floorc'):   # joints, tie holes and pits
        d = blur(d, 1.0); return 1 - 0.85 * ss(1.0, 5.0, -d / (d.std() + 1e-6)) - 0.15 * (1 - span(d, 5, 80))
    return span(blur(d, 0.8), 1.5, top)


def scan_maps(name, src, nn, i):
    D = arr(scan(src, 'disp'), 512)[..., 0]; col = arr(scan(src, 'diff'), 512)
    L = col @ np.array([0.3, 0.59, 0.11], np.float32); grain = z(L - blur(L, 12))
    flat = D.std() < 0.01 or name == 'grime'
    H = span(grain) if flat else span(D - blur(D, 40))
    xy = arr(scan(src, 'nor'), nn)[..., :2] * 2 - 1; xy = xy - xy.mean((0, 1))
    if name == 'wood': xy = xy + (normal(blur(grain, 1.0), 1.0)[..., :2] * 2 - 1) * 0.12
    xy = xy * min(10.0, max(1.0, LIFT.get(name, 0.09) / max(xy.std(), 1e-4)))
    if name in RELIEF:
        R = relief_of(name, D)
        if name == 'floorc':   # saw-cut control joints, one each way per tile
            q = (np.arange(512) + 0.5) / 512; e1 = np.minimum(q, 1 - q) * 512; cut = ss(0.6, 2.6, np.minimum(e1[:, None], e1[None]))
            R = cut * (0.45 + 0.55 * R); xy = xy + (normal(cut, 3)[..., :2] * 2 - 1); H = H * cut
        packed(name, unit(xy), R, nn, 110 if name in ('concrete', 'floorc', 'asphalt', 'shutter', 'corrugated') else 150)
    else: save(unit(xy), name + '_n', 75)

    n = 512 if name in ('wood', 'floorc', 'asphalt', 'grime', 'peeling', 'brick', 'oldboards') else 256
    A = arr(scan(src, 'arm'), n); Hn, Ln, gn, cn = fit(H, n), fit(L, n), fit(grain, n), fit(col, n)
    # Scanned roughness is often nearly flat, so relief, albedo and broad wear add to it.
    ao = A[..., 0]
    ao = np.maximum(np.percentile(ao, 95) - ao, 0) if ao.std() > 0.015 else 1 - cavity(Hn, 1.5)
    ao = 1 - np.clip(ao * min(2.5, 0.07 / max(ao.mean(), 1e-3)), 0, 0.5)
    fine = z(0.5 * z(A[..., 1]) - 0.6 * z(Hn) - 0.5 * z(Ln) - 0.4 * gn)
    wear = z(noise(n, 3, 200 + i, 4))
    mean, spread, w = FINISH[name]
    v = z(fine * (1 - w) + wear * w)
    def one(key, mean, spread):
        r = mean + spread * v; m = 0.0
        if key in BARE:
            # Bare metal shows on raised, greyer spots; rust and grime gather in the hollows.
            s = z(0.8 * z(Hn) - 0.6 * z(cn[..., 0] - cn[..., 2]) + 0.5 * z(noise(n, 12, 300 + i, 4)))
            t = np.quantile(s, 1 - BARE[key]); m = ss(t - 0.1, t + 0.1, s)
            r = r * (1 - m) + np.minimum(r, 0.4 + 0.06 * v) * m if BARE[key] < 0.5 else np.maximum(r, 0.62) * (1 - m) + r * m
        orm(key, ao, r, m, n)
    one(name, mean, spread)
    for k, (mean2, spread2) in OTHER.get(name, {}).items(): one(f'{name}_{k}', mean2, spread2)


for i, (name, (src, n, fn, nn)) in enumerate(SCANS.items()):
    a = arr(scan(src, 'diff'), n); a = fn(a) if fn else a
    if name == 'floorc': q = (np.arange(n) + 0.5) / n; e1 = np.minimum(q, 1 - q) * n; a = a * (0.55 + 0.45 * ss(0.5, 2.0, np.minimum(e1[:, None], e1[None])))[..., None]
    save(a, name, 70 if n > 512 else 75)
    scan_maps(name, src, nn, i)

N = 512
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N


def tiles(nx, ny, cols, grout, gw=0.04, off=0.0, seed=1, var=0.08, dirt=0.3, pick=None, bevel=0.06, n=N):
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    row = np.floor(y * ny).astype(int); fx = x * nx + (row % 2) * off; col = np.floor(fx).astype(int) % nx
    u, v = fx % 1, (y * ny) % 1
    e = np.minimum(np.minimum(u, 1 - u) * max(1, ny / nx), np.minimum(v, 1 - v) * max(1, nx / ny))
    idx = pick(row, col) if pick else r.integers(0, len(cols), (ny, nx))[row, col]
    pal = np.array([C(c) for c in cols]); jit = (1 + (r.random((ny, nx)) - 0.5) * 2 * var)[row, col]
    base = pal[idx] * jit[..., None]
    g = ss(gw * 0.6, gw, e)
    h = ss(gw * 0.5, gw + bevel, e)
    d = noise(n, 4, seed) ; f = noise(n, 32, seed + 1, 2)
    base = base * (1 - dirt * (d[..., None] - 0.3)) * (0.95 + 0.1 * f[..., None])
    base = base * (0.85 + 0.15 * ss(gw, gw * 4, e))[..., None]
    out = C(grout) * (0.8 + 0.4 * f[..., None]) * (1 - g[..., None]) + base * g[..., None]
    return out, h + f * 0.05


# herringbone parquet, laid from strips of oak veneer so every joint is clean
def herring(n, L=5, reps=4):
    """Tileable 45-degree herringbone: position along and across each strip, its id and orientation."""
    y, x = (np.mgrid[0:n, 0:n].astype(np.float32) + 0.5) / n; P = 2 * L * reps
    a, b = x * P, y * P; u, v = (a + b) / 2, (b - a) / 2; iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    s = (iu - iv) % (2 * L); hor = s < L; t = 2 * L - 1 - s
    along = np.where(hor, s + (u - iu), t + (v - iv)); across = np.where(hor, v - iv, u - iu)
    ku = np.where(hor, iu - s, iu); kv = np.where(hor, iv, iv - t)
    return along, across, ((ku - kv) % P * P + (ku + kv) % P) * 2 + hor
M2, PL = 1024, 5
al, ac, pid = herring(M2, PL)
_, pid = np.unique(pid, return_inverse=True); pid = pid.reshape(M2, M2)
pr = np.random.default_rng(120).random((pid.max() + 1, 6)).astype(np.float32)[pid]
ven = arr(scan('oak_veneer_01', 'diff'), 1024) @ np.array([0.3, 0.59, 0.11], np.float32); ven = z(ven - blur(ven, 30))
gr = ven[((al * 70 + pr[..., 0] * 1024).astype(int)) % 1024, ((ac * 60 + pr[..., 1] * 1024).astype(int)) % 1024]
e = np.minimum(np.minimum(al, PL - al), np.minimum(ac, 1 - ac))
joint = ss(0.015, 0.06, e)
tone = (0.88 + 0.2 * pr[..., 2]) * (1 + 0.09 * gr)
ref = (arr(scan('herringbone_parquet', 'diff'), 256) * [0.85, 0.8, 0.75]).mean((0, 1)); ref = ref.mean() + (ref - ref.mean()) * 0.8
a = ref * tone[..., None] * (np.array([1.04, 1.0, 0.94]) + (pr[..., 3:4] - 0.5) * np.array([-0.08, 0, 0.12]))
a = a * (0.62 + 0.38 * joint[..., None]) * (0.94 + 0.12 * noise(M2, 4, 121, 4))[..., None]
save(a, 'parquet', 72)
al, ac, gr, joint, pr, e = fit(al, 512), fit(ac, 512), fit(gr, 512), fit(joint, 512), fit(pr, 512), fit(e, 512)
cup = (pr[..., 4] - 0.5) * 0.25 + (pr[..., 5] - 0.5) * 0.25 * (ac - 0.5)
hh = ss(0.0, 0.1, e) * np.clip(0.85 + cup + 0.03 * gr, 0, 1)
packed('parquet', normal(hh, 2.2), hh)
worn = ss(0.3, 0.85, noise(N, 3, 122, 5))
orm('parquet', 0.6 + 0.4 * joint, (0.32 + 0.16 * worn + 0.08 * pr[..., 2] + 0.03 * gr) * joint + 0.85 * (1 - joint), n=512)

# patterned hotel carpet: medallions on a trellis
c1, c2 = (xx * 3) % 1 - 0.5, (yy * 3) % 1 - 0.5; c3, c4 = (xx * 3 + 0.5) % 1 - 0.5, (yy * 3 + 0.5) % 1 - 0.5
r1, t1 = np.hypot(c1, c2), np.arctan2(c2, c1); r2, t2 = np.hypot(c3, c4), np.arctan2(c4, c3)
pet = r1 - 0.05 * np.cos(t1 * 8); dia = np.abs(c1) + np.abs(c2)
a = np.ones((N, N, 3), np.float32) * C('#5a2420'); lay = np.zeros((N, N), np.float32)
def paint(mask, col, lv):
    global a, lay
    k = blur(mask.astype(np.float32), 2.0)[..., None]; a = a * (1 - k) + C(col) * k; lay = lay * (1 - k[..., 0]) + lv * k[..., 0]
paint((np.hypot((xx * 16) % 1 - 0.5, (yy * 16) % 1 - 0.5) < 0.16), '#7a4a30', 0.3)
paint(np.abs(dia - 0.5) < 0.035, '#a07a48', 0.6); paint(np.abs(dia - 0.5) < 0.012, '#2a3038', 0.3)
paint(r2 - 0.03 * np.cos(t2 * 4) < 0.13, '#2e3a3c', 0.5); paint(r2 < 0.05, '#b08a50', 0.9)
paint(pet < 0.27, '#a88050', 0.7); paint(pet < 0.23, '#34403c', 0.4); paint(r1 - 0.04 * np.cos(t1 * 6 + 0.5) < 0.13, '#7a3424', 0.6); paint(r1 < 0.05, '#c0a070', 1.0)
paint((np.abs(np.sin(t1 * 8)) < 0.12) & (r1 > 0.3) & (r1 < 0.36), '#a07a48', 0.6)
pile = noise(N, 128, 130, 2); fade = ss(0.3, 0.9, noise(N, 3, 131, 5))
# Worn toward one faded red, so the black cat that crosses it keeps a clean outline.
l = a.mean(-1, keepdims=True); a = (l + (a - l) * 0.7) * 0.5 + C('#8a4a3a') * 0.5
a = a * (0.85 + 0.28 * pile[..., None]) * (0.9 + 0.2 * noise(N, 8, 132, 4))[..., None]; a = a * (1 - 0.3 * fade[..., None]) + C('#7a6450') * 0.3 * fade[..., None]
save(a * 1.35, 'carpet2')
nrm('carpet2', lay * 0.4 + pile * 0.5, 2.0, 512); orm('carpet2', 0.8 + 0.2 * pile * (0.5 + 0.5 * lay), 0.95 - 0.12 * fade + 0.05 * (pile - 0.5))

# leaf: midrib and side veins, u across and v along the blade
lx, ly = np.abs(xx - 0.5) * 2, yy
rib = ss(0.07, 0.0, lx)
vein2 = ss(0.1, 0.0, np.abs(((ly * 8 + lx * 1.5) % 1) - 0.5)) * (1 - rib)
ln = noise(N, 8, 140, 4)
save(img(np.repeat((0.72 + 0.15 * (ln - 0.5) + 0.2 * rib + 0.08 * vein2 - 0.1 * lx)[..., None], 3, 2)).resize((256, 256)), 'leaf')
nrm('leaf', rib * 1.5 - vein2 * 0.6 + ln + lx * 2, 3); orm('leaf', 1 - 0.15 * vein2, 0.42 + 0.15 * ln + 0.15 * rib)

# pleated lampshade cloth
pl = np.abs((xx * 24) % 1 - 0.5) * 2; wv = noise(N, 64, 141, 2)
save(img(np.repeat((0.82 + 0.1 * pl + 0.08 * (wv - 0.5))[..., None], 3, 2)).resize((256, 256)), 'shade')
nrm('shade', pl * 4 + wv * 0.3, 2); orm('shade', 0.85 + 0.15 * pl, 0.85 + 0.1 * (wv - 0.5))

# checkerboard marble
a, h = tiles(4, 4, ['#d8d4c4', '#1c1d1c'], '#55524a', 0.015, pick=lambda r, c: (r + c) % 2, var=0.06, dirt=0.5)
vein = ss(0.02, 0.0, np.abs(noise(N, 3, 11, 5) - 0.5)) * 0.12
save(a + vein[..., None] * (a < 0.3) - vein[..., None] * (a > 0.5), 'checker')
# Marble: each slab sits a hair off level, grout is rough and traffic has dulled patches.
slab = np.random.default_rng(12).random((4, 4, 3)).astype(np.float32)[(yy * 4).astype(int), (xx * 4).astype(int)]
tilt = ((slab[..., 0] - 0.5) * ((xx * 4) % 1) + (slab[..., 1] - 0.5) * ((yy * 4) % 1))
face = ss(0.0, 0.15, h - 0.05); worn = ss(0.35, 0.9, noise(N, 3, 13, 5))
hh = np.clip(h, 0, 1) * np.clip(0.9 + 0.2 * tilt, 0, 1)
packed('checker', normal(hh + noise(N, 8, 14, 3) * 0.1, 2.0), hh)
occ = 0.6 + 0.4 * face
orm('checker', occ, (0.18 + 0.18 * worn + 0.07 * slab[..., 2]) * face + 0.9 * (1 - face), n=512)
orm('checker_s', occ, (0.4 + 0.22 * worn + 0.08 * slab[..., 2]) * face + 0.9 * (1 - face))
# grimy wall tile with missing patches
a, h = tiles(6, 12, ['#cfc9a8', '#c4c0a0', '#d6d0b4', '#b8b49a'], '#5a5646', 0.05, off=0.5, seed=3, dirt=0.45)
miss = ss(0.80, 0.82, noise(N, 4, 21, 4)); under = arr(scan('worn_plaster_wall', 'diff')) * 0.7
streak = np.repeat(noise(N, 16, 5, 2)[:1], N, 0); a = a * (0.88 + 0.15 * streak[..., None])
save(a * (1 - miss[..., None]) + under * miss[..., None], 'tileold'); 
face = ss(0.0, 0.2, h - 0.05) * (1 - miss); dirt = noise(N, 4, 3)
hh = np.clip(h, 0, 1) * (1 - miss) * 0.8 + 0.2 * (1 - miss) + miss * (0.1 + 0.15 * noise(N, 32, 22, 3))
packed('tileold', normal(hh, 2.5), hh)
orm('tileold', 0.6 + 0.4 * np.maximum(face, miss * 0.4), (0.22 + 0.35 * ss(0.3, 0.8, dirt) + 0.1 * streak) * face + 0.9 * (1 - face), n=512)
# green kitchen tile
a, h = tiles(8, 8, ['#6f8a72', '#7d9478', '#66806c', '#86987e'], '#b8b8a0', 0.05, seed=4, dirt=0.25)
save(img(a).resize((256, 256)), 'tilegreen')
face = ss(0.0, 0.2, h - 0.05); hh = np.clip(h, 0, 1); packed('tilegreen', normal(hh, 2.5), hh, 256)
orm('tilegreen', 0.65 + 0.35 * face, (0.14 + 0.15 * noise(N, 4, 4)) * face + 0.85 * (1 - face))
# lobby mosaic
a, h = tiles(12, 12, ['#8e2a1e', '#a33a24', '#d8c8a0', '#c8b48a', '#b8742c', '#6e2018', '#d8c8a0', '#9a3020'], '#6a5c4c', 0.05, seed=8, dirt=0.4)
save(a, 'mosaic')
face = ss(0.0, 0.2, h - 0.05); hh = np.clip(h, 0, 1); packed('mosaic', normal(hh, 2.5), hh)
orm('mosaic', 0.6 + 0.4 * face, (0.3 + 0.3 * noise(N, 4, 8)) * face + 0.9 * (1 - face))
# painted cinder block
a, h = tiles(4, 8, ['#b4b8b0'], '#a0a49c', 0.025, off=0.5, seed=9, var=0.02, dirt=0.3, bevel=0.04)
pits = noise(N, 64, 3, 2); save(a * (0.9 + 0.15 * pits[..., None]), 'cinder'); 
hh = blur(np.clip(h, 0, 1), 1.2) * 0.9 + blur(pits, 1.5) * 0.1; packed('cinder', normal(hh + pits * 0.1, 2.2), hh)
orm('cinder', (0.8 + 0.2 * ss(0.0, 0.4, h)) * (0.92 + 0.08 * pits), 0.6 + 0.25 * noise(N, 4, 9) + 0.1 * (1 - pits))
# mottled red linoleum
m1, m2, m3 = noise(N, 16, 31, 4), noise(N, 48, 32, 2), noise(N, 3, 33, 3)
a = C('#5e3e32') * (0.85 + 0.3 * m1[..., None]) + C('#8a6048') * ss(0.55, 0.8, m2)[..., None] * 0.15
seam = ss(0.004, 0.0, np.minimum(np.minimum((xx * 2) % 1, 1 - (xx * 2) % 1), np.minimum((yy * 2) % 1, 1 - (yy * 2) % 1)))
save(a * (1 - 0.4 * seam[..., None]) * (0.85 + 0.3 * m3[..., None]), 'lino')
scuff = ss(0.4, 0.9, noise(N, 5, 34, 6) * 0.7 + m1 * 0.3)
nrm('lino', m2 * 0.12 + m3 * 0.6 - seam, 2.0); orm('lino', 1 - 0.4 * seam, 0.42 + 0.14 * scuff + 0.06 * m1 + 0.4 * seam)
# floral wallpaper
im = Image.new('RGB', (N, N), (150, 150, 96)); d = ImageDraw.Draw(im); R = random.Random(4)
for i in range(260):
    x, y, s = R.randrange(N), R.randrange(N), R.randrange(6, 13); c = R.choice([(176, 160, 100), (128, 136, 84), (166, 130, 90), (184, 180, 140)])
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            for k in range(5):
                an = k * 1.2566; px, py = x + ox + math.cos(an) * s * .6, y + oy + math.sin(an) * s * .6; d.ellipse([px - s * .45, py - s * .45, px + s * .45, py + s * .45], fill=c)
            d.ellipse([x + ox - 4, y + oy - 4, x + ox + 4, y + oy + 4], fill=(130, 110, 70))
save(img(arr(im.filter(ImageFilter.GaussianBlur(1))) * (0.85 + 0.2 * noise(N, 8, 2)[..., None])).resize((256, 256)), 'floral')
ink = blur(np.abs(arr(im) - np.array([150, 150, 96], np.float32) / 255).sum(-1), 1.5); paper = noise(N, 64, 6, 2)
nrm('floral', np.clip(ink * 4, 0, 1) * 0.5 + paper * 0.3, 2); orm('floral', 0.9 + 0.1 * paper, 0.75 - 0.2 * np.clip(ink * 4, 0, 1) + 0.1 * noise(N, 8, 2))
# fabric weave: a plain weave of 64 threads with slubs and soft creases
T = 64; ci, cj = (xx * T).astype(int), (yy * T).astype(int); fu, fv = (xx * T) % 1, (yy * T) % 1
over = ((ci + cj) % 2).astype(np.float32); rw = np.random.default_rng(15)
slub = np.where(over > 0, rw.random(T)[ci], rw.random(T)[cj]).astype(np.float32)
w = np.where(over > 0, np.sin(fu * math.pi) * (0.6 + 0.4 * np.sin(fv * math.pi)), np.sin(fv * math.pi) * (0.6 + 0.4 * np.sin(fu * math.pi))) * (0.85 + 0.15 * slub)
crease = noise(N, 3, 16, 3); nap = noise(N, 8, 5)
save(np.repeat((0.7 + 0.1 * w + 0.12 * (nap - 0.5) + 0.025 * (slub - 0.5))[..., None], 3, 2), 'fabric')
nrm('fabric', w * 0.4 + crease * 5, 1.4, 512); orm('fabric', 0.8 + 0.2 * w, 0.8 + 0.1 * (1 - w) + 0.16 * (nap - 0.5))
# pressed tin ceiling
u, v = (xx * 2) % 1 - 0.5, (yy * 2) % 1 - 0.5; rr = np.hypot(u, v); an = np.arctan2(v, u); sq = np.maximum(abs(u), abs(v))
h = ss(0.46, 0.44, sq) * 0.5 + ss(0.40, 0.38, sq) * -0.3 + ss(0.3, 0.28, rr) * 0.4 + (np.cos(an * 8) * 0.5 + 0.5) * ss(0.26, 0.1, rr) * 0.5 + ss(0.08, 0.05, rr) * 0.4
g = noise(N, 5, 40); save(img(C('#8a8c80') * (0.72 + 0.2 * h[..., None]) * (0.7 + 0.5 * g[..., None])).resize((256, 256)), 'tin')
hh = span(blur(h, 1.5), 0, 100); hh = np.clip(hh * 1.3, 0, 1) * 0.6 + hh * 0.4; packed('tin', normal(hh, 6), hh)
chip = ss(0.66, 0.69, noise(N, 24, 41, 4) * 0.75 + hh * 0.25)
orm('tin', cavity(hh, 1.5), (0.48 + 0.28 * g) * (1 - chip) + 0.38 * chip, chip)
# grate
gx, gy = (xx * 16) % 1, (yy * 4) % 1; bar = ((gx < 0.3) | (gy < 0.06)).astype(np.float32)
save(img(C('#5a5048') * bar[..., None] * (0.6 + 0.6 * noise(N, 8, 1)[..., None]) + 0.02).resize((256, 256)), 'grate')
gn = noise(N, 8, 1); hh = np.clip(blur(bar, 1.2), 0, 1); packed('grate', normal(hh, 3), hh, 256)
orm('grate', 0.4 + 0.6 * bar, 0.4 + 0.4 * gn, bar * ss(0.6, 0.55, gn))
# generic detail noise for vertex-coloured surfaces
save(img(np.repeat((0.78 + 0.3 * (noise(N, 6, 77, 6) - 0.5))[..., None], 3, 2)).resize((256, 256)), 'noise')
# Brush marks, orange peel and handling wear for painted surfaces.
peel = noise(N, 64, 78, 2); broad = noise(N, 6, 77, 6); hand = ss(0.45, 0.75, noise(N, 4, 79, 5))
brush = np.asarray(img(noise(N, 48, 80, 2)).resize((N // 16, N), Image.BILINEAR).resize((N, N), Image.BILINEAR)).astype(np.float32) / 255
nrm('noise', peel * 0.25 + brush * 0.2 + broad * 1.2, 1.6)
occ = 0.94 + 0.06 * ss(0.2, 0.6, broad)
orm('noise', occ, 0.82 + 0.16 * (broad - 0.5) + 0.06 * (peel - 0.5) - 0.08 * hand)
orm('noise_s', occ, 0.52 + 0.14 * (broad - 0.5) + 0.06 * (brush - 0.5) - 0.08 * hand)
# Smudges and fine scratches for untextured gloss and metal.
scr = Image.new('L', (N, N), 0); d = ImageDraw.Draw(scr); R = random.Random(8)
for i in range(160):
    x, y, an, l = R.randrange(N), R.randrange(N), R.uniform(0, math.pi), R.randrange(10, 90)
    for ox in (-N, 0, N):
        for oy in (-N, 0, N): d.line([x + ox, y + oy, x + ox + math.cos(an) * l, y + oy + math.sin(an) * l], fill=R.randrange(60, 200))
scr = np.asarray(scr.filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
smudge = ss(0.4, 0.8, noise(N, 5, 81, 5))
nrm('smudge', noise(N, 6, 82, 3) * 3 - scr * 0.2, 1.5)
orm('smudge', 1.0, 0.18 + 0.16 * smudge + 0.2 * scr)
orm('smudge_c', 1.0, 0.08 + 0.12 * smudge + 0.15 * scr)
orm('smudge_x', 1.0, 0.3 + 0.2 * smudge + 0.15 * scr)
orm('smudge_d', 1.0, 0.07 + 0.1 * smudge + 0.1 * scr)   # dark glazing

# back of a lath wall: timber strips with plaster keys squeezed through
r = np.random.default_rng(90); rows = 32; row = (yy * rows).astype(int); v = (yy * rows) % 1
smear = lambda n, f, s: np.asarray(img(noise(n, f, s, 3)).resize((max(8, n // 12), n), Image.BILINEAR).resize((n, n), Image.BILINEAR)).astype(np.float32) / 255
grain = smear(N, 64, 91); tone = (0.7 + 0.5 * r.random(rows))[row]
strip = ss(0.0, 0.1, v) * ss(0.8, 0.7, v)
wood = C('#5e4c3a') * (tone * (0.65 + 0.7 * grain))[..., None]
shift = r.integers(0, N, rows); kn = smear(N, 48, 92); kn = np.take_along_axis(kn, (np.arange(N)[None] + shift[row]) % N, 1)
lump = noise(N, 48, 95, 3)
gap = np.minimum(v, 1 - v + 0.2) ; near = np.exp(-((v - 0.88) / 0.16) ** 2) + np.exp(-((v + 0.12) / 0.16) ** 2)
keys = np.clip(ss(0.5, 0.62, kn) * near * 1.6 + ss(0.7, 0.78, noise(N, 6, 94, 5)) * 0.9, 0, 1)
pl = C('#7c7466') * (0.55 + 0.7 * lump[..., None])
a = (C('#16120e') * (1 - strip[..., None]) + wood * strip[..., None]) * (1 - keys[..., None]) + pl * keys[..., None]
a *= (0.55 + 0.7 * noise(N, 4, 96, 4))[..., None]
save(a, 'lath'); lh = strip * 0.5 + keys * (0.6 + lump * 0.5); packed('lath', normal(lh, 4), np.clip(blur(lh, 1.0) / 1.1, 0, 1))
orm('lath', 0.35 + 0.65 * np.maximum(strip, keys), 0.72 + 0.2 * keys + 0.15 * (grain - 0.5) - 0.2 * ss(0.6, 0.8, noise(N, 4, 96, 4)))

# ---------------------------------------------------------------- rug
W, H = 640, 512
im = Image.new('RGB', (W, H), (112, 44, 36)); d = ImageDraw.Draw(im)
for i, c in enumerate([(50, 30, 30), (170, 130, 80), (40, 52, 70), (170, 130, 80), (120, 50, 40)]):
    k = [0, 10, 18, 52, 60][i]; d.rectangle([k, k, W - k, H - k], fill=c)
for x in range(40, W - 30, 28):
    for y in (35, H - 35): d.polygon([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], fill=(170, 120, 70))
for y in range(63, H - 50, 28):
    for x in (35, W - 35): d.polygon([(x, y - 11), (x + 11, y), (x, y + 11), (x - 11, y)], fill=(170, 120, 70))
R = random.Random(2)
for i in range(900):
    x, y, s = R.randrange(70, W - 70), R.randrange(70, H - 70), R.randrange(2, 6)
    d.polygon([(x, y - s), (x + s, y), (x, y + s), (x - s, y)], fill=R.choice([(60, 40, 50), (160, 110, 70), (90, 90, 70), (150, 70, 50)]))
cx, cy = W // 2, H // 2
for s, c in [(150, (40, 52, 70)), (125, (170, 130, 80)), (105, (120, 50, 40)), (70, (50, 60, 70)), (40, (180, 150, 100)), (18, (110, 40, 30))]:
    d.polygon([(cx + math.cos(t) * s * (1.3 if k % 2 else 1.0) * 1.2, cy + math.sin(t) * s * (1.0 if k % 2 else 0.8)) for k, t in enumerate(np.linspace(0, math.tau, 17)[:-1])], fill=c)
a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
nz = np.asarray(img(noise(512, 6, 50, 5)).resize((W, H))).astype(np.float32) / 255
fade = np.asarray(img(noise(512, 2, 51, 3)).resize((W, H))).astype(np.float32) / 255
a = a * (0.75 + 0.4 * nz[..., None]); a = a * (1 - 0.35 * fade[..., None]) + C('#8a7058') * 0.35 * fade[..., None]
l = a.mean(-1, keepdims=True); a = (l + (a - l) * 0.6) * 0.85 + 0.04
save(a, 'rug')
ry, rx = np.mgrid[0:H, 0:W].astype(np.float32); pile = np.asarray(img(noise(512, 96, 52, 2)).resize((W, H))).astype(np.float32) / 255
pat = blur(a.mean(-1), 1.5); rim = ss(0, 6, np.minimum(np.minimum(rx, W - rx), np.minimum(ry, H - ry)))
nrm('rug', (pat * 2 + pile * 0.5) * rim + rim, 3, 320); orm('rug', 0.75 + 0.25 * pile, 0.95 - 0.15 * fade + 0.06 * (pile - 0.5), n=320)

# ---------------------------------------------------------------- hammered copper relief
W, H = 512, 256
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
nz = np.asarray(img(noise(512, 8, 60, 5)).resize((W, H))).astype(np.float32) / 255
fine = np.asarray(img(noise(512, 48, 61, 2)).resize((W, H))).astype(np.float32) / 255
px = (x % (W / 3)) / (W / 3) - 0.5; py = y / H - 0.5
h = np.zeros((H, W), np.float32)
for k in range(7):
    cxk, cyk, rk = math.sin(k * 2.4) * 0.3, math.cos(k * 1.7) * 0.3, 0.08 + 0.03 * (k % 3)
    dd = np.hypot(px - cxk, py - cyk); h += np.exp(-(dd / rk) ** 2) * 0.8 + 0.3 * np.exp(-((dd - rk * 1.3) / 0.02) ** 2)
edge = ss(0.5, 0.47, np.maximum(abs(px), abs(py)))
# Raised copper is rubbed bright; the hollows hold matte patina. The relief itself lives in the normal map.
form = span(h + nz * 0.7, 0, 99.5)
hh = np.clip((0.25 + 0.75 * form) * (0.2 + 0.8 * edge), 0, 1)
high = ss(0.3, 0.7, form + (form - blur(form, 8)) * 2.0)
a = C('#8a5234') * (1 - high[..., None]) + C('#e8a878') * high[..., None]
save(a * (0.9 + 0.2 * fine[..., None]) * (0.35 + 0.65 * edge[..., None]), 'relief')
packed('relief', normal(hh + blur(fine, 1) * 0.04 * edge, 14), hh)
orm('relief', cavity(hh, 2.0) * (0.5 + 0.5 * edge), 0.6 - 0.25 * high + 0.1 * (fine - 0.5), ss(0.45, 0.6, high) * ss(0.3, 0.6, edge))

# ---------------------------------------------------------------- facades for distant buildings
def facade(name, wall, win, nx, ny, fw, fh, seed, lit=0.15):
    r = np.random.default_rng(seed); a = np.ones((N, N, 3), np.float32) * C(wall) * (0.85 + 0.3 * noise(N, 6, seed)[..., None])
    u, v = (xx * nx) % 1, (yy * ny) % 1; ci, ri = (xx * nx).astype(int), (yy * ny).astype(int)
    m = (abs(u - 0.5) < fw / 2) & (abs(v - 0.5) < fh / 2)
    val = r.random((ny, nx)); tone = (0.6 + 0.8 * r.random((ny, nx)))[ri, ci]
    glass = C(win) * tone[..., None] * (1.1 - 0.2 * v[..., None])
    glass = np.where((val[ri, ci] < lit)[..., None], C('#c8b080') * 0.8 * tone[..., None], glass)
    blind = ((r.random((ny, nx))[ri, ci] < 0.3) & (v < 0.5))[..., None]; glass = np.where(blind, C('#8a8a80') * 0.7, glass)
    a = np.where(m[..., None], glass, a)
    mull = m & ((abs(u - 0.5) < 0.02) | (abs(v - 0.5) < 0.015)); a[mull] *= 0.5
    a[(abs(v - (0.5 + fh / 2 + 0.03)) < 0.025) & (abs(u - 0.5) < fw / 2 + 0.05)] *= 1.25
    a[(v > 0.5 + fh / 2 + 0.05) & (abs(u - 0.5) < fw / 2)] *= 0.85
    save(a, name)
    # Recessed glazing, raised sills and mullions. Glass is smoother than masonry but never mirror-like:
    # at this distance a sharp highlight on a bevelled reveal turns into scattered white sparks.
    sill = ((abs(v - (0.5 + fh / 2 + 0.03)) < 0.025) & (abs(u - 0.5) < fw / 2 + 0.05)).astype(np.float32)
    pane = (m & ~mull).astype(np.float32); walln = noise(N, 6, seed)
    hgt = blur(1 - m * 0.8 + mull * 0.3 + sill * 0.4, 2.0)
    nrm(name, hgt + walln * 0.3 * (1 - m), 1.5, 256)
    orm(name, 1 - 0.35 * (m & (v < 0.5 - fh / 2 + 0.08)) - 0.1 * m, (0.78 + 0.2 * (walln - 0.5)) * (1 - pane) + (0.3 + 0.1 * (tone - 0.6) + 0.3 * blind[..., 0]) * pane)
facade('fac1', '#7a5444', '#2a3436', 4, 4, 0.5, 0.6, 1)
facade('fac2', '#8c8a80', '#34403f', 6, 6, 0.7, 0.55, 2, 0.1)
facade('fac3', '#4a5558', '#3c5058', 8, 8, 0.92, 0.8, 3, 0.08)
facade('fac4', '#a09078', '#262c2c', 4, 4, 0.42, 0.62, 4)

tot = sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)); print(f'{len(os.listdir(OUT))} textures, {tot / 1024:.0f} KiB')
