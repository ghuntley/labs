"""Height fields for parallax occlusion mapping, and the seamed architectural surfaces built on them.
  python relief.py [names...]
Writes tex/<name>_h.webp (R height, G occlusion of the hollows, B where grime settles) and the
RELIEF table in js/gfx/baked.js: depth of the full range as a share of one repeat, and mean height."""
import os, sys, json, math, subprocess
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, tex
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp

# name: depth of the full height range as a share of one texture repeat, texels, broad-swell removal (share of tile, 0 keeps it)
SCANNED = {
    'floor': (0.004, 512, 0.08), 'wood': (0.0015, 256, 0.05), 'darkwood': (0.004, 256, 0.08), 'plaster': (0.0025, 256, 0.06), 'brick': (0.014, 512, 0.15),
    'grass': (0.014, 384, 0.08), 'soil': (0.024, 512, 0.15), 'bark': (0.035, 512, 0.15), 'rock': (0.05, 512, 0.25), 'cragrock': (0.05, 512, 0.25),
    'marble': (0.003, 512, 0), 'concrete': (0.004, 256, 0.08), 'smooth': (0.002, 256, 0.08), 'asphalt': (0.004, 256, 0.06), 'paving': (0.012, 512, 0.15),
    'facade': (0.016, 512, 0.15), 'terrazzo': (0.003, 256, 0.1), 'rubber': (0.008, 256, 0.1), 'metal': (0.004, 256, 0.1), 'tread': (0.012, 512, 0.1), 'rust': (0.01, 256, 0.1),
    'linen': (0.006, 256, 0.06), 'velvet': (0.008, 256, 0.08), 'leather': (0.006, 256, 0.08), 'carpet': (0.008, 256, 0.06),
}


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s, mode='wrap'): return ndimage.gaussian_filter(a, s, mode=mode)
def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float64) / 255
def rs(a, n): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.LANCZOS if n < len(a) else Image.BICUBIC), np.float64)


def height16(p, n=1024):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-vf', f'scale={n}:{n}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.uint16).reshape(n, n) / 65535.


def grad(h):
    """Slope of h per unit of the tile, along +x and along image +y."""
    n = len(h); return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * n / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * n / 2


def slopes(nr):
    v = nr * 2 - 1; z = np.maximum(v[..., 2], 0.25); return -v[..., 0] / z, v[..., 1] / z


def integrate(gx, gy):
    """Frankot-Chellappa: the tileable height that best fits a field of slopes."""
    n = len(gx); fx = np.fft.fftfreq(n)[None] * 2 * np.pi; fy = np.fft.fftfreq(n)[:, None] * 2 * np.pi
    d = fx ** 2 + fy ** 2; d[0, 0] = 1
    F = (-1j * fx * np.fft.fft2(gx / n) - 1j * fy * np.fft.fft2(gy / n)) / d; F[0, 0] = 0
    return np.real(np.fft.ifft2(F))


def normals(h, depth):
    gx, gy = grad(h)
    v = np.dstack([-gx * depth, gy * depth, np.ones_like(h)]); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v * 0.5 + 0.5


def blend(a, b):
    """Lay the detail of normal map b over a."""
    a, b = a * 2 - 1, b * 2 - 1
    v = np.dstack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]]); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v * 0.5 + 0.5


def occlusion(h, depth, mode='wrap'):
    """Horizon-based occlusion of the height field."""
    n = len(h); H = h * depth * n; occ = np.zeros_like(h); D = 12
    for k in range(D):
        a = (k + 0.5) / D * 2 * np.pi; best = np.zeros_like(h)
        for r in (1, 2, 3, 5, 8, 12, 18, 26):
            r2 = max(1, round(r * n / 512)); dx, dy = round(np.cos(a) * r2), round(np.sin(a) * r2)
            if not dx and not dy: continue
            s = np.roll(H, (dy, dx), (0, 1)) if mode == 'wrap' else ndimage.shift(H, (dy, dx), order=0, mode='nearest')
            best = np.maximum(best, (s - H) / np.hypot(dx, dy))
        occ += best / np.sqrt(1 + best ** 2)
    return np.clip(1 - occ / D * 1.6, 0, 1)


def save(name, h, depth, mode='wrap'):
    h = np.clip(h, 0, 1); n = len(h)
    ao = occlusion(h, max(depth, 0.012), mode)
    hollow = blur(h, n / 40, mode) - h
    grime = np.clip(0.45 * (1 - blur(h, n / 128, mode)) + hollow * 3 + 0.1, 0, 1)
    save_img(np.dstack([h, blur(ao, 0.8, mode), blur(grime, 1.2, mode)]), f'tex/{name}_h.webp', 72)
    return name, [depth, round(float(h.mean()), 3)]


def scanned(name):
    depth, n, swell = SCANNED[name]; f = tex(name); N = 1024
    h = height16(f['h'], N); nr = rd(f['n'], N)
    if name == 'marble':
        gx, gy = slopes(nr); h = integrate(gx, gy)
    elif name == 'wood':
        gx, gy = slopes(nr); h = integrate(gx, gy)
    if swell: h = h - blur(h, swell * N) * 0.85
    h = norm01(h, 0.7, 99.3)
    if name in ('grass', 'drygrass'):  # clumps
        d1, _, _ = worley(N, 18, 9); h = norm01(0.6 * h + 0.4 * norm01(blur(1 - d1, 6) + 0.3 * spectral(N, 2.2, 10, lo=6)))
    h = rs(blur(h, (1.4 if name in ('grass', 'drygrass', 'leaves', 'needles', 'soil', 'paving') else 0.9) * 512 / n), n)
    return save(name, h, depth)


# ---------------------------------------------------------------- surfaces laid in panels
def src(name, N=1024):
    f = tex(name); ro = rd(f['arm'], N)[..., 1] if 'arm' in f else rd(f['r'], N, 'L')
    return rd(f['a'], N), rd(f['n'], N), ro, norm01(height16(f['h'], N))


def neutral(a, k=0.72, keep=0.15):
    L = a.mean(-1, keepdims=True); a = L + (a - L) * keep; return np.clip(a * (k / a.mean()), 0, 1)


def emit(name, a, nr, ro, h, depth, n=512, big=1024):
    ao = occlusion(rs(h, 512), max(depth, 0.012))
    save_img(rs3(a, big) * (0.6 + 0.4 * rs(ao, big))[..., None], f'tex/{name}.webp', 80)
    save_img(np.dstack([rs3(nr, n)[..., :2], rs(ro, n)]), f'tex/{name}_n.webp', 80)
    return save(name, rs(h, n), depth)


def rs3(a, n): return a if len(a) == n else np.dstack([rs(a[..., i], n) for i in range(3)])


def cells(N, layout):
    """layout: [(x0, y0, x1, y1)] in tile units -> distance to the nearest joint (tile units), cell id, local u, v."""
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N; d = np.zeros((N, N)); i_ = np.zeros((N, N), int); u = np.zeros((N, N)); v = np.zeros((N, N))
    for i, (x0, y0, x1, y1) in enumerate(layout):
        m = (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
        d[m] = np.minimum.reduce([x[m] - x0, x1 - x[m], y[m] - y0, y1 - y[m]]); i_[m] = i; u[m] = (x[m] - x0) / (x1 - x0); v[m] = (y[m] - y0) / (y1 - y0)
    return d, i_, u, v


def per(i_, k, lo, hi, seed): return np.random.default_rng(seed).uniform(lo, hi, k)[i_]


def shifted(a, i_, k, seed):
    r = np.random.default_rng(seed); out = a.copy()
    for i in range(k):
        m = i_ == i; out[m] = np.roll(a, tuple(r.integers(0, len(a), 2)), (0, 1))[m]
    return out


def dots(N, pts, r):
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N; d = np.full((N, N), 9.)
    for px, py in pts:
        R = int(r * N) + 2; cx, cy = int(px * N), int(py * N)
        ys, xs = np.arange(cy - R, cy + R + 1) % N, np.arange(cx - R, cx + R + 1) % N
        dx = np.abs(x[np.ix_(ys, xs)] - px); dy = np.abs(y[np.ix_(ys, xs)] - py); dx = np.minimum(dx, 1 - dx); dy = np.minimum(dy, 1 - dy)
        d[np.ix_(ys, xs)] = np.minimum(d[np.ix_(ys, xs)], np.hypot(dx, dy) / r)
    return d


def cladding():
    """Riveted steel wall plates of the machine hall."""
    N = 1024; a, nr, ro, h0 = src('metal'); a = neutral(a, 0.7, 0.03); a = 0.7 + (a - 0.7) * 0.6
    L = [(0, 0, .5, .34), (.5, 0, 1, .34), (0, .34, .25, .67), (.25, .34, .75, .67), (.75, .34, 1, .67), (0, .67, .5, 1), (.5, .67, 1, 1)]
    d, i, u, v = cells(N, L); k = len(L)
    a = shifted(a, i, k, 1); nr = shifted(nr, i, k, 1); ro = shifted(ro, i, k, 1)
    pts = []
    for x0, y0, x1, y1 in L:
        e = 0.016
        for t in np.linspace(x0 + e, x1 - e, max(2, round((x1 - x0) / 0.06))): pts += [(t, y0 + e), (t, y1 - e)]
        for t in np.linspace(y0 + e, y1 - e, max(2, round((y1 - y0) / 0.06)))[1:-1]: pts += [(x0 + e, t), (x1 - e, t)]
    riv = np.sqrt(np.clip(1 - dots(N, pts, 0.0055) ** 2, 0, 1))
    # pressed stiffening ribs on some plates
    rib = ((i == 1) | (i == 3) | (i == 6)) * ss(.12, .16, u) * ss(.88, .84, u) * sum(ss(.035, .015, np.abs(v - c)) for c in (.3, .5, .7))
    h = ss(0.002, 0.008, d) * (0.62 + per(i, k, -0.06, 0.06, 2)) + riv * 0.3 + rib * 0.25 + 0.03 * spectral(N, 2.5, 3, lo=3)
    h = np.clip(h, 0, 1)
    a = a * per(i, k, 0.88, 1.08, 4)[..., None] * (0.35 + 0.65 * ss(0.001, 0.006, d))[..., None]
    ro = np.clip(0.42 + (ro - ro.mean()) + per(i, k, -0.06, 0.08, 5) + (1 - ss(0, 0.01, d)) * 0.3, 0.2, 1)
    return emit('cladding', a, blend(normals(h, 0.012), nr), ro, h, 0.012)


def formwork():
    """Cast concrete panels with open joints and tie holes."""
    N = 1024; a, nr, ro, h0 = src('concrete'); a = neutral(a)
    L = [(c / 2, r / 4, c / 2 + .5, r / 4 + .25) for r in range(4) for c in range(2)]
    d, i, u, v = cells(N, L); k = len(L)
    a = shifted(a, i, k, 11); nr = shifted(nr, i, k, 11); h0 = shifted(h0, i, k, 11)
    pts = [(x0 + (x1 - x0) * s, y0 + (y1 - y0) * t) for x0, y0, x1, y1 in L for s in (.12, .5, .88) for t in (.25, .75)]
    hole = ss(1.0, 0.5, dots(N, pts, 0.007))
    h = np.clip(ss(0.002, 0.009, d) * (0.85 + per(i, k, -0.05, 0.05, 12)) - hole * 0.6 + (h0 - 0.5) * 0.08, 0, 1)
    a = a * per(i, k, 0.93, 1.05, 13)[..., None] * (0.45 + 0.55 * ss(0.001, 0.007, d))[..., None] * (1 - 0.5 * hole)[..., None]
    return emit('formwork', a, blend(normals(h, 0.01), nr), ro, h, 0.01)


def wallpanel():
    """Flush enamelled wall panels of the white corridor."""
    N = 1024; a, nr, ro, h0 = src('plaster'); a = neutral(a, 0.75)
    L = [(0, 0, .5, .6), (.5, 0, 1, .6), (0, .6, .5, 1), (.5, .6, 1, 1)]
    d, i, u, v = cells(N, L); k = len(L)
    pts = [(x0 + s if s > 0 else x1 + s, y0 + t if t > 0 else y1 + t) for x0, y0, x1, y1 in L for s in (.02, -.02) for t in (.02, -.02)]
    screw = ss(1.0, 0.6, dots(N, pts, 0.004))
    inset = ss(0.0, 0.004, np.abs(d - 0.05))
    h = np.clip(ss(0.0015, 0.006, d) * 0.9 - (1 - inset) * 0.25 - screw * 0.3 + (h0 - .5) * 0.03, 0, 1)
    a = a * per(i, k, 0.97, 1.02, 21)[..., None] * (0.4 + 0.6 * ss(0.001, 0.005, d))[..., None] * (0.85 + 0.15 * inset)[..., None] * (1 - 0.4 * screw)[..., None]
    return emit('wallpanel', a, blend(normals(h, 0.008), nr), np.clip(0.45 + (ro - ro.mean()) * 0.5 + (1 - ss(0, .01, d)) * .4, 0, 1), h, 0.008, big=512)


def slabs():
    """Large dressed stone slabs with recessed joints, for monumental walls."""
    N = 1024; a, nr, ro, h0 = src('smooth'); a = neutral(a, 0.7); a = 0.7 + (a - 0.7) * 0.6
    L = []
    for r in range(4):
        xs = [0, .5, 1] if r % 2 == 0 else [0, .25, .75, 1]
        L += [(x0, r / 4, x1, r / 4 + .25) for x0, x1 in zip(xs, xs[1:])]
    d, i, u, v = cells(N, L); k = len(L)
    y, x = (np.mgrid[0:N, 0:N] + .5) / N
    odd = (np.floor(y * 4) % 2 == 1); wrapd = np.minimum(np.abs(x - .25), np.abs(x - .75)); wrapd = np.minimum(wrapd, np.minimum((y * 4) % 1, 1 - (y * 4) % 1) / 4)
    d = np.where(odd, wrapd, d); i = np.where(odd & (x > .75), i - 2, i)
    a = shifted(a, i, k, 41); h0 = shifted(h0, i, k, 41); nr = shifted(nr, i, k, 41)
    h = np.clip(ss(0.002, 0.012, d) * (0.85 + per(i, k, -0.08, 0.08, 42)) + (h0 - .5) * 0.1, 0, 1)
    a = a * per(i, k, 0.9, 1.08, 43)[..., None] * (0.4 + 0.6 * ss(0.001, 0.008, d))[..., None]
    return emit('slabs', a, blend(normals(h, 0.01), nr), ro, h, 0.01, big=512)


# ---------------------------------------------------------------- the ship
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def grid(N): return (np.mgrid[0:N, 0:N] + 0.5) / N
def mix(a, b, m): m = m[..., None]; return a * (1 - m) + b * m


def split(r, n=14, lo=0.12, box=(0, 0, 1, 1)):
    """Cut the tile into an irregular set of rectangular plates."""
    L = [box]
    while len(L) < n:
        L.sort(key=lambda b: -(b[2] - b[0]) * (b[3] - b[1]) * r.uniform(0.7, 1.3)); x0, y0, x1, y1 = L.pop(0); w, h = x1 - x0, y1 - y0
        if max(w, h) < lo * 2: L.append((x0, y0, x1, y1)); break
        t = r.uniform(max(lo / max(w, h), 0.3), min(1 - lo / max(w, h), 0.7))
        if w > h: c = x0 + w * t; L += [(x0, y0, c, y1), (c, y0, x1, y1)]
        else: c = y0 + h * t; L += [(x0, y0, x1, c), (x0, c, x1, y1)]
    return L


def plates(seed, n, lo, N=1024, detail=1.0):
    """Composite plating: bevelled plates, each with its own fitting (hatch, louvres, ribs, fasteners)."""
    r = np.random.default_rng(seed); L = split(r, n, lo); k = len(L)
    d, i, u, v = cells(N, L); W = np.array([b[2] - b[0] for b in L])[i]; H = np.array([b[3] - b[1] for b in L])[i]
    kind = r.choice(5, k, p=[.34, .2, .16, .16, .14])[i]
    x, y = u * W, v * H
    h = ss(0.0015, 0.007, d) * (0.7 + per(i, k, -0.08, 0.1, seed))
    tone = per(i, k, 0.9, 1.06, seed + 1)
    # 1: access hatch with a recessed frame and a latch
    m = (kind == 1) * 1.
    fr = ss(0.004, 0.001, np.abs(d - 0.025)); h = h - m * fr * 0.35 + m * ss(0.026, 0.032, d) * 0.08
    latch = m * ss(0.02, 0.016, np.abs(x - W / 2)) * ss(0.008, 0.005, np.abs(y - (H - 0.05))); h -= latch * 0.3
    # 2: louvres
    m = (kind == 2) * ss(0.02, 0.026, d); sl = (y / 0.018) % 1
    h = h * (1 - m) + m * (0.15 + 0.4 * sl); dark = m * (1 - sl) * 0.8 + latch * 0.6
    # 3: stiffening ribs
    m = (kind == 3) * ss(0.02, 0.03, d); rb = ss(0.3, 0.15, np.abs(((x / 0.04) % 1) - .5)); h = h + m * (rb * 0.18 - 0.1)
    # 4: a raised sub-plate
    m = (kind == 4) * 1.; sub = ss(0.04, 0.046, d); h = h + m * sub * 0.15 - m * ss(0.012, 0.016, d) * (1 - sub) * 0.12
    pts = [(x0 + s if s > 0 else x1 + s, y0 + t if t > 0 else y1 + t) for x0, y0, x1, y1 in L for s in (.012, -.012) for t in (.012, -.012)]
    bolt = np.sqrt(np.clip(1 - dots(N, pts, 0.0045) ** 2, 0, 1))
    h = np.clip(h + bolt * 0.15, 0, 1)
    return d, i, k, h, tone, np.clip(dark, 0, 1), bolt


def hull():
    """Interior bulkhead plating of Theseus."""
    N = 1024; a, nr, ro, h0 = src('metal'); a = neutral(a, 0.72, 0.02); a = 0.72 + (a - 0.72) * 0.5
    d, i, k, h, tone, dark, bolt = plates(7, 12, 0.14)
    a = shifted(a, i, k, 3) * tone[..., None] * (0.3 + 0.7 * ss(0.001, 0.005, d))[..., None] * (1 - dark)[..., None]
    ro = np.clip(0.45 + (ro - ro.mean()) * 0.6 + per(i, k, -0.08, 0.1, 9) + (1 - ss(0, 0.01, d)) * 0.3, 0.2, 1)
    return emit('hull', a, blend(normals(blur(h, 0.7), 0.014), nr), ro, h, 0.014)


def shell():
    """Outer carapace: many overlapping ablative tiles."""
    N = 1024; a, nr, ro, h0 = src('metal'); a = neutral(a, 0.66, 0.02)
    d, i, k, h, tone, dark, bolt = plates(21, 34, 0.07)
    tone = per(i, k, 0.72, 1.15, 4)
    a = shifted(a, i, k, 5) * tone[..., None] * (0.3 + 0.7 * ss(0.001, 0.005, d))[..., None] * (1 - dark)[..., None]
    ro = np.clip(0.5 + (ro - ro.mean()) * 0.6 + per(i, k, -0.15, 0.2, 9), 0.2, 1)
    return emit('shell', a, blend(normals(blur(h, 0.7), 0.016), nr), ro, h, 0.016)


def deck():
    """Floor cassettes: framed tread plate alternating with open grating."""
    N = 1024; a, nr, ro, h0 = src('tread'); a = neutral(a, 0.62, 0.02)
    L = [(c / 2, r / 2, c / 2 + .5, r / 2 + .5) for r in range(2) for c in range(2)]
    d, i, u, v = cells(N, L)
    frame = ss(0.03, 0.024, d); inner = 1 - frame
    grate = ((i == 1) | (i == 2)) * 1.
    bx = ss(0.22, 0.12, np.abs(((u * 16) % 1) - .5)); by = ss(0.12, 0.06, np.abs(((v * 5) % 1) - .5)); bars = np.maximum(bx, by)
    hi = grate * bars * 0.8 + (1 - grate) * (0.7 + (h0 - .5) * 0.5)
    h = np.clip(frame * ss(0.002, 0.008, d) * 0.95 + inner * hi, 0, 1)
    col = np.ones((N, N, 3)) * 0.55
    col = mix(col, a, inner * (1 - grate)); col = mix(col, np.ones((N, N, 3)) * (0.08 + 0.5 * bars)[..., None], inner * grate)
    col *= (0.3 + 0.7 * ss(0.001, 0.005, d))[..., None]
    flat = np.dstack([np.full((N, N), .5), np.full((N, N), .5), np.ones((N, N))])
    ro = np.clip(0.5 + (ro - ro.mean()) * 0.5 * (1 - grate) + grate * (1 - bars) * 0.3, 0.2, 1)
    return emit('deck', col, blend(normals(blur(h, 0.8), 0.02), mix(flat, nr, inner * (1 - grate))), ro, h, 0.02)


def greeble():
    """Exposed machinery: pipe runs, junction boxes, cable bundles and fins."""
    N = 1024; r = np.random.default_rng(12); y, x = grid(N)
    h = np.full((N, N), 0.1); col = np.ones((N, N, 3)) * 0.12; ro = np.full((N, N), 0.6)
    def put(m, hh, c, rr=0.45):
        nonlocal h, col, ro
        sel = m & (hh > h); h = np.where(sel, hh, h); col[sel] = c; ro[sel] = rr
    pal = [C(c) for c in ('#8a8e94', '#6a6e74', '#a0a4a8', '#5a6068', '#7a6a58', '#6a4a44', '#56606a', '#9a968c')]
    for j in range(22):  # pipes
        horiz = j % 3 != 0; c0 = r.random(); w = r.uniform(0.008, 0.03); base = r.uniform(0.2, 0.5)
        q, s = (y, x) if horiz else (x, y); dd = ((q - c0 + .5) % 1 - .5) / w
        clamp_ = (np.abs(((s * r.integers(3, 8)) % 1) - .5) < 0.04) * 0.06
        put(np.abs(dd) < 1, base + np.sqrt(np.clip(1 - dd ** 2, 0, 1)) * w * 8 + clamp_, pal[r.integers(8)] * r.uniform(.7, 1.1))
    for j in range(70):
        w, hh = r.uniform(0.03, 0.13, 2); x0, y0 = r.random(2); top = r.uniform(0.5, 1.0)
        dx = (x - x0) % 1; dy = (y - y0) % 1; m = (dx < w) & (dy < hh)
        e = np.minimum.reduce([dx, w - dx, dy, hh - dy]); z = top - 0.1 * (1 - ss(0, 0.006, e))
        t = r.integers(3)
        if t == 0: z = z - 0.08 * (((dx / 0.012) % 1) < .5) * (e > 0.012)
        elif t == 1: z = z - 0.06 * (np.abs(e - 0.015) < 0.003)
        put(m, z, pal[r.integers(8)] * r.uniform(.7, 1.15), r.uniform(.3, .7))
    a, nr, r0, _ = src('metal'); a = neutral(a, 0.72, 0.02)
    col = col * (a / 0.72) * (0.55 + 0.45 * ss(0.1, 0.6, h))[..., None]
    return emit('greeble', col, blend(normals(blur(h, 1.0), 0.03), nr), ro, blur(h, 1.0), 0.03)


def padding():
    """Quilted insulation blankets lining the spine."""
    N = 1024; a, nr, ro, h0 = src('linen'); a = neutral(a, 0.74)
    y, x = grid(N); k = 4
    u, v = (x * k) % 1, (y * k) % 1; e = np.minimum.reduce([u, 1 - u, v, 1 - v])
    i = (y * k).astype(int) * k + (x * k).astype(int)
    wr = spectral(N, 2.6, 3, lo=6) * 0.05 + spectral(N, 2.2, 4, lo=12, aniso=(3, 1)) * 0.02
    tuft = np.exp(-((u - .5) ** 2 + (v - .5) ** 2) / 0.004)
    h = np.clip(np.sqrt(ss(0, 0.35, e)) * 0.8 + wr - tuft * 0.3 + 0.1, 0, 1)
    strap = ss(0.05, 0.045, np.abs(v - .5)) * (i % 2)
    h = np.where(strap > 0, np.maximum(h, 0.75) * strap + h * (1 - strap), h)
    col = a * per(i, k * k, 0.94, 1.04, 5)[..., None] * (0.5 + 0.5 * ss(0, 0.04, e))[..., None]
    col = mix(col, np.ones((N, N, 3)) * 0.42, strap)
    return emit('padding', col, blend(normals(h, 0.03), nr), np.full((N, N), 0.85), h, 0.03, big=512)


def bellows():
    """Corrugated wall of the extensible spine."""
    N = 1024; a, nr, ro, h0 = src('metal'); a = neutral(a, 0.66, 0.02)
    y, x = grid(N); f = (y * 12) % 1
    prof = ss(0.05, 0.35, f) * ss(0.95, 0.65, f)
    seam = ss(0.012, 0.006, np.abs(((x * 2) % 1) - .5))
    h = np.clip(prof * 0.9 + seam * 0.1 + (h0 - .5) * 0.03, 0, 1)
    col = a * (0.55 + 0.45 * prof)[..., None] * (1 - seam * 0.4)[..., None]
    return emit('bellows', col, blend(normals(h, 0.03), nr), np.clip(0.5 + (ro - ro.mean()) * 0.5 + (1 - prof) * 0.2, 0, 1), h, 0.03, big=512)


# ---------------------------------------------------------------- Rorschach
def strata(N, seed, n=22):
    y, x = grid(N); w1 = spectral(N, 3.4, seed, lo=1, hi=5); w2 = spectral(N, 3, seed + 1, lo=3, hi=14, aniso=(3, 1))
    return (y + w1 * 0.025 + w2 * 0.004) * n


def baklava():
    """The Devil's Baklava: a dense pastry of carbon leaves with gaps between."""
    N = 1024; r = np.random.default_rng(3); n = 16; s = strata(N, 40, n)
    idx = np.floor(s).astype(int) % n; f = s % 1
    thick = r.uniform(0.5, 0.95, n)[idx]; lift = r.uniform(0.5, 1.0, n)[idx]
    along = norm01(spectral(N, 3, 44, lo=1, hi=10, aniso=(3, 1)))
    along = np.stack([np.roll(along, (int(j * 137), int(j * 291)), (0, 1)) for j in range(4)])[idx % 4, *np.mgrid[0:N, 0:N]]
    edge = ss(0, 0.2, f) * ss(thick, thick - 0.25, f)
    fine = 0.5 + 0.5 * np.sin(s * 2 * np.pi * 4)
    fib = spectral(N, 2.0, 45, lo=20, aniso=(8, 1))
    h = blur(np.clip(edge * lift * (0.6 + 0.5 * along) + fine * 0.05 * edge + fib * 0.01, 0, 1), 1.5)
    a, nr, ro, h0 = src('rock'); a = 0.6 + (neutral(a, 0.6, 0.3) - 0.6) * 0.5
    tone = per(idx, n, 0.75, 1.2, 8)
    col = mix(np.ones((N, N, 3)) * C('#2e2a2c'), np.ones((N, N, 3)) * C('#9a8a80'), np.clip(h * tone, 0, 1)) * (a / 0.6) * (0.9 + 0.1 * fine)[..., None]
    ro = np.clip(0.8 - 0.45 * ss(0.3, 0.9, h) + per(idx, n, -0.1, 0.1, 9), 0.2, 1)
    return emit('baklava', col, normals(h, 0.05), ro, h, 0.05)


def comb():
    """Walls like the inside of fossilised intestine: honeycomb cells and soft ridges."""
    N = 1024
    wx, wy = spectral(N, 3.4, 51, lo=1, hi=6) * 22, spectral(N, 3.4, 52, lo=1, hi=6) * 22
    d1, d2, i1 = worley(N, 6, 53, 0.7); e1 = warp(d2 - d1, wx, wy); c1 = warp(d1, wx, wy)
    d3, d4, _ = worley(N, 16, 54); e2 = warp(d4 - d3, wx * .5, wy * .5)
    wall = ss(0.5, 0.0, e1) ** 1.3; sub = ss(0.35, 0.0, e2)
    ridge = 0.5 + 0.5 * np.sin(c1 * 26)
    h = blur(np.clip(wall * 0.8 + sub * 0.12 * (1 - wall) + ridge * 0.05 + spectral(N, 3, 55, lo=4, hi=30) * 0.03 + 0.08, 0, 1), 2)
    a, nr, ro, h0 = src('cragrock'); a = 0.6 + (neutral(a, 0.6, 0.2) - 0.6) * 0.4
    col = mix(np.ones((N, N, 3)) * C('#3e2626'), np.ones((N, N, 3)) * C('#b09a88'), ss(0.1, 0.8, h)) * (a / 0.6)
    ro = np.clip(0.28 + 0.4 * ss(0.2, 0.8, h), 0.15, 1)
    return emit('comb', col, normals(h, 0.06), ro, h, 0.06)


def thorn():
    """Ridged, grooved obsidian of the outer spines."""
    N = 1024; y, x = grid(N)
    w = spectral(N, 3.4, 61, lo=1, hi=5) * 0.03
    s = (x + w + 0.015 * np.sin(y * 2 * np.pi * 2)) * 10; f = s % 1
    ridge = (1 - np.abs(f - .5) * 2) ** 0.7
    d1, d2, i = worley(N, 8, 62); cr = ss(0.0, 0.1, d2 - d1)
    h = blur(np.clip(ridge * 0.85 * (0.75 + 0.25 * cr) + per(i, 64, 0, 0.12, 3) + spectral(N, 2.6, 63, lo=8, hi=60, aniso=(1, 4)) * 0.03, 0, 1), 1.5)
    a, nr, ro, h0 = src('rock'); a = 0.6 + (neutral(a, 0.6, 0.1) - 0.6) * 0.5
    col = np.ones((N, N, 3)) * C('#6a6268') * (a / 0.6) * (0.5 + 0.7 * h)[..., None]
    return emit('thorn', col, normals(h, 0.05), np.clip(0.6 - 0.35 * h, 0.2, 1), h, 0.05)


def lattice():
    """Silver mesh grown through the walls of the nexus."""
    N = 1024
    wx, wy = spectral(N, 3.4, 71, lo=1, hi=6) * 18, spectral(N, 3.4, 72, lo=1, hi=6) * 18
    d1, d2, _ = worley(N, 10, 73); d3, d4, _ = worley(N, 24, 74)
    m1 = ss(0.16, 0.04, warp(d2 - d1, wx, wy)); m2 = ss(0.14, 0.03, warp(d4 - d3, wx, wy))
    node = ss(0.75, 0.95, warp(d1, wx, wy))
    h = blur(np.clip(0.1 + m1 * 0.7 + m2 * 0.3 + node * 0.2, 0, 1), 1.2)
    m = np.clip(m1 + m2 * 0.7, 0, 1)
    col = mix(np.ones((N, N, 3)) * C('#2a2224'), np.ones((N, N, 3)) * C('#c8ccd4'), m)
    return emit('lattice', col, normals(h, 0.03), 0.8 - 0.5 * m, h, 0.03, big=512)


def ice():
    """Comet crust: dirty ice split by fissures."""
    N = 1024; a, nr, ro, h0 = src('cragrock'); a = neutral(a, 0.7, 0.1)
    d1, d2, i = worley(N, 6, 81); wx, wy = spectral(N, 3.2, 82, lo=2, hi=12) * 20, spectral(N, 3.2, 83, lo=2, hi=12) * 20
    cr = ss(0.0, 0.12, warp(d2 - d1, wx, wy))
    h = np.clip(cr * (0.5 + 0.5 * h0) * per(i, 36, 0.8, 1.0, 4), 0, 1)
    col = a * C('#d0dce8') * (0.45 + 0.55 * cr)[..., None]
    return emit('ice', col, blend(normals(blur(h, 1), 0.05), nr), np.clip(0.35 + 0.4 * (1 - h0), 0, 1), blur(h, 1), 0.05, big=512)


# ---------------------------------------------------------------- lit surfaces
def screen():
    """Instrument faces: four readouts and four banks of switches."""
    N = 1024; r = np.random.default_rng(8)
    im = Image.new('RGB', (N, N), (40, 43, 48)); em = Image.new('RGB', (N, N)); hm = Image.new('L', (N, N), 60)
    dr, de, dh = ImageDraw.Draw(im), ImageDraw.Draw(em), ImageDraw.Draw(hm)
    cols = [(90, 200, 255), (255, 170, 70), (110, 240, 170), (255, 90, 70)]
    for gy in range(2):
        for gx in range(2):
            X, Y = gx * 512, gy * 512; c = cols[gy * 2 + gx]; dim = tuple(v // 4 for v in c)
            dr.rectangle([X + 8, Y + 8, X + 503, Y + 503], fill=(92, 96, 102)); dh.rectangle([X + 8, Y + 8, X + 503, Y + 503], fill=170)
            S = [X + 36, Y + 36, X + 475, Y + 330]
            dr.rectangle([S[0] - 10, S[1] - 10, S[2] + 10, S[3] + 10], fill=(30, 32, 36)); dh.rectangle([S[0] - 10, S[1] - 10, S[2] + 10, S[3] + 10], fill=120)
            dr.rectangle(S, fill=(12, 16, 20)); dh.rectangle(S, fill=100); de.rectangle(S, fill=tuple(v // 14 for v in c))
            k = gy * 2 + gx
            for g in range(1, 8): de.line([S[0] + g * 55, S[1], S[0] + g * 55, S[3]], fill=tuple(v // 8 for v in c))
            if k == 0:
                for j in range(3):
                    ph = r.random(3) * 6; pts = [(S[0] + t, S[1] + 60 + j * 85 + 25 * math.sin(t * .03 + ph[0]) * math.sin(t * .011 + ph[1]) + r.normal(0, 3)) for t in range(10, 430, 6)]
                    de.line(pts, fill=c, width=3)
            elif k == 1:
                for j in range(16):
                    hh = r.integers(20, 240); de.rectangle([S[0] + 16 + j * 26, S[3] - 16 - hh, S[0] + 34 + j * 26, S[3] - 16], fill=c if hh < 200 else (255, 80, 60))
            elif k == 2:
                cx, cy = S[0] + 150, S[1] + 147
                for rr in (40, 80, 120): de.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=c, width=2)
                de.line([cx, cy, cx + 90, cy - 80], fill=c, width=3)
                for j in range(9): de.rectangle([S[0] + 300, S[1] + 30 + j * 27, S[0] + 300 + r.integers(30, 120), S[1] + 42 + j * 27], fill=c)
            else:
                for j in range(14):
                    xx = S[0] + 16 + r.integers(0, 3) * 20
                    while xx < S[2] - 80 and r.random() < .85:
                        w = int(r.integers(15, 70)); de.rectangle([xx, S[1] + 16 + j * 19, xx + w, S[1] + 25 + j * 19], fill=c if r.random() < .7 else dim); xx += w + 10
            for j in range(8):
                for q in range(2):
                    b = [X + 44 + j * 54, Y + 370 + q * 56, X + 84 + j * 54, Y + 410 + q * 56]
                    dr.rectangle(b, fill=(50, 52, 56)); dh.rectangle(b, fill=230)
                    if r.random() < .45: de.rectangle([b[0] + 8, b[1] + 8, b[2] - 8, b[1] + 16], fill=cols[r.integers(4)])
    A = np.asarray(im, float) / 255; h = blur(np.asarray(hm, float) / 255, 1.5)
    save_img(em, 'tex/screen_e.webp', 82, 512)
    return emit('screen', A, normals(h, 0.012), np.where(h < 0.42, 0.15, 0.5), h, 0.012, big=512)


def windows():
    """Curtain wall of a tower: 8 x 8 bays, some lit."""
    N = 1024; k = 128; r = np.random.default_rng(17); y, x = np.mgrid[0:N, 0:N]
    u, v = x % k, y % k; i = (y // k) * 8 + x // k
    glass = ((u > 8) & (u < 120) & (v > 10) & (v < 104)).astype(float)
    h = 0.9 - glass * 0.6 - ((np.abs(u - 64) < 2) * 0) ; mull = (np.abs(u - 64) < 3) * 1.; h = np.where(mull > 0, 0.8, h); glass *= 1 - mull
    g = per(i, 64, 0.7, 1.3, 3)
    col = mix(np.ones((N, N, 3)) * 0.5, np.ones((N, N, 3)) * C('#1c2634') * g[..., None], glass)
    lit = (r.random(64) < 0.3)[i] * glass; tone = np.array([C(c) for c in ('#ffc890', '#a8c8ff', '#ffe0b0', '#80e0ff')])[r.integers(0, 4, 64)][i]
    blind = (v > per(i, 64, 10, 70, 5)) * 1.
    em = tone * (lit * (0.25 + 0.75 * blind) * per(i, 64, 0.3, 1, 6))[..., None]
    save_img(em, 'tex/windows_e.webp', 80, 512)
    return emit('windows', col, normals(blur(h, 1), 0.012), 0.7 - 0.6 * glass, blur(h, 1), 0.012, big=512)


MADE = {'cladding': cladding, 'formwork': formwork, 'wallpanel': wallpanel, 'slabs': slabs, 'hull': hull, 'shell': shell, 'deck': deck, 'greeble': greeble,
        'padding': padding, 'bellows': bellows, 'baklava': baklava, 'comb': comb, 'thorn': thorn, 'lattice': lattice, 'ice': ice, 'screen': screen, 'windows': windows}
SURFACES = [k for k in MADE if k not in ('screen', 'windows')]


def one(name): return scanned(name) if name in SCANNED else MADE[name]()


if __name__ == '__main__':
    todo = sys.argv[1:] or [*SCANNED, *MADE]
    path = os.path.join(HERE, '../../../games/blindsight/js/gfx/baked.js'); lines = open(path).read().rstrip('\n').split('\n')
    old = next((json.loads(l.split('=', 1)[1].strip().rstrip(';')) for l in lines if l.startswith('export const RELIEF')), {})
    with ProcessPoolExecutor(4) as ex: old.update(dict(ex.map(one, todo)))
    old = {k: v for k, v in old.items() if k in SCANNED or k in MADE}
    lines = [l for l in lines if not l.startswith('export const RELIEF')] + [f'export const RELIEF = {json.dumps(dict(sorted(old.items())))};']
    open(path, 'w').write('\n'.join(lines) + '\n')
    print(len(todo), 'relief maps')
