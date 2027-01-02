"""Height fields for parallax occlusion mapping, and the seamed architectural surfaces built on them.
  python relief.py [names...]
Writes tex/<name>_h.webp (R height, G occlusion of the hollows, B where grime settles) and the
RELIEF table in js/gfx/baked.js: depth of the full range as a share of one repeat, and mean height."""
import os, sys, json, subprocess
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, tex
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp

# name: depth of the full height range as a share of one texture repeat, texels, broad-swell removal (share of tile, 0 keeps it)
SCANNED = {
    'floor': (0.004, 512, 0.08), 'planks': (0.012, 512, 0.12), 'wood': (0.0015, 256, 0.05), 'darkwood': (0.004, 256, 0.08),
    'plaster': (0.0025, 256, 0.06), 'oldplaster': (0.005, 512, 0),
    'stone': (0.04, 512, 0), 'fieldstone': (0.03, 512, 0.2), 'brick': (0.014, 512, 0.15),
    'siding': (0.008, 512, 0), 'oldsiding': (0.012, 512, 0.1), 'shingle': (0.016, 512, 0.08),
    'needles': (0.022, 512, 0.12), 'leaves': (0.028, 512, 0.15), 'grass': (0.014, 384, 0.08), 'drygrass': (0.016, 384, 0.08), 'soil': (0.024, 512, 0.15),
    'pinebark': (0.03, 512, 0.12), 'bark': (0.035, 512, 0.15), 'rock': (0.045, 512, 0.25), 'cragrock': (0.05, 512, 0.25),
    'marble': (0.003, 512, 0), 'granite': (0.005, 512, 0), 'concrete': (0.004, 256, 0.08), 'smooth': (0.002, 256, 0.08),
    'asphalt': (0.004, 256, 0.06), 'paving': (0.01, 512, 0.08), 'facade': (0.012, 512, 0.1), 'blocks': (0.016, 512, 0.2), 'checker': (0.005, 512, 0),
    'metal': (0.004, 256, 0.1), 'linen': (0.006, 256, 0.06), 'velvet': (0.008, 256, 0.08), 'leather': (0.006, 256, 0.08),
    'carpet': (0.008, 256, 0.06), 'fur': (0.03, 256, 0),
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


def peaks(m, gap, k=2.0):
    n = len(m); return [i for i in range(n) if m[i] >= max(m[(i + j) % n] for j in range(-gap, gap + 1)) and m[i] > m.mean() * k]


def laid(nr, N=1024, cuts=None):
    """Distance to the nearest joint of a laid floor, and an id per tile."""
    gx, gy = slopes(nr)
    rows = cuts[1] if cuts else peaks(blur(np.abs(gy).mean(1), 1.5), 60)
    y, x = np.mgrid[0:N, 0:N]; d = np.full((N, N), 1e3); ids = np.zeros((N, N), int); k = 0
    for r0, r1 in zip(rows, rows[1:] + [rows[0] + N]):
        ys = np.arange(r0, r1) % N
        cols = cuts[0] if cuts else peaks(blur(np.abs(gx[ys[12:-12]]).mean(0), 1.5), 60, 2.0)
        dy = np.minimum(np.arange(r1 - r0), r1 - r0 - np.arange(r1 - r0))[:, None]
        for c0, c1 in zip(cols, cols[1:] + [cols[0] + N]):
            xs = np.arange(c0, c1) % N; dx = np.minimum(np.arange(c1 - c0), c1 - c0 - np.arange(c1 - c0))[None]
            d[np.ix_(ys, xs)] = np.minimum(dx, dy); ids[np.ix_(ys, xs)] = k; k += 1
    return d, ids, k


def scanned(name):
    depth, n, swell = SCANNED[name]; f = tex(name); N = 1024
    h = height16(f['h'], N); nr = rd(f['n'], N)
    ao = rd(f['arm'], N)[..., 0] if 'arm' in f else rd(f['o'], N, 'L') if 'o' in f else np.ones((N, N))
    if name == 'siding':  # no displacement shipped: rebuild the boards from their joints
        gx, _ = slopes(nr); e = np.abs(gx).mean(0); e = blur(e, 2)
        cuts = [i for i in range(N) if e[i] == max(e[(i + k) % N] for k in range(-15, 16)) and e[i] > e.mean()]
        col = np.zeros(N); r = np.random.default_rng(4)
        for a, b in zip(cuts, cuts[1:] + [cuts[0] + N]):
            t = np.arange(b - a); d = np.minimum(t, b - a - t); col[(a + t) % N] = ss(0, 7, d) * r.uniform(0.8, 1.0)
        h = np.tile(col, (N, 1)) * 0.9 + 0.1 * norm01(spectral(N, 1.5, 3, lo=8, aniso=(1, 12)))
    elif name in ('marble', 'checker', 'granite'):
        d, i, k = laid(nr, N, ([4, 260, 515, 772], [185, 440, 696, 953]) if name == 'checker' else None)
        h = ss(1, 7, d) * per(i, k, 0.82, 1.0, 3) * 0.94 + 0.06 * norm01(h - blur(h, 20))
    elif name == 'oldplaster':  # flakes of plaster over a recessed ground, beside a pilaster
        g = integrate(*slopes(nr)); g = norm01(g - blur(g, 40))
        A = rd(f['a'], N); L = A.mean(-1); warm = blur(A[..., 0] - A[..., 2], 3)
        flake = ss(0.39, 0.44, blur(L, 4) - (warm - warm.mean()) * 0.8)
        pil = ss(0.4, 0.48, h)
        h = np.where(pil > 0.5, 0.85 + 0.15 * g, 0.3 + 0.25 * flake + 0.2 * g)
        h = blur(h, 1.2)
    elif name == 'wood':
        gx, gy = slopes(nr); h = integrate(gx, gy)
    if swell: h = h - blur(h, swell * N) * 0.85
    h = norm01(h, 0.7, 99.3)
    if name == 'fur':  # longer tufts over the fleece
        d1, d2, _ = worley(N, 14, 5); tuft = warp(1 - d1, spectral(N, 2.5, 6, lo=2) * 25, spectral(N, 2.5, 7, lo=2) * 25)
        strand = spectral(N, 1.6, 8, lo=10, aniso=(1, 5))
        h = norm01(0.55 * norm01(tuft) + 0.25 * norm01(strand) + 0.3 * h)
    if name in ('grass', 'drygrass'):  # clumps
        d1, _, _ = worley(N, 18, 9); h = norm01(0.6 * h + 0.4 * norm01(blur(1 - d1, 6) + 0.3 * spectral(N, 2.2, 10, lo=6)))
    if name == 'pinebark': h = h ** 0.8
    h = rs(blur(h, (1.4 if name in ('grass', 'drygrass', 'leaves', 'needles', 'soil', 'paving') else 0.9) * 512 / n), n)
    return save(name, h, depth)


# ---------------------------------------------------------------- surfaces laid in panels
def src(name, N=1024):
    f = tex(name); arm = rd(f['arm'], N)
    return rd(f['a'], N), rd(f['n'], N), arm[..., 1], norm01(height16(f['h'], N))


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


def wainscot():
    """Beadboard panelling."""
    N = 1024; a, nr, ro, h0 = src('wood'); a = neutral(a)
    k = 10; L = [(c / k, 0, (c + 1) / k, 1) for c in range(k)]
    _, i, u, v = cells(N, L)
    a = shifted(a, i, k, 31); nr = shifted(nr, i, k, 31)
    def prof(t):
        bead = np.sqrt(np.clip(1 - ((t - 0.08) / 0.05) ** 2, 0, 1))
        return np.where(t < 0.16, 0.45 + 0.5 * bead, 0.45 + 0.55 * ss(0.16, 0.21, t) * ss(1.0, 0.97, t))
    g = integrate(*slopes(nr)); grain = norm01(g - blur(g, 30))
    h = np.clip(prof(u) * per(i, k, 0.95, 1.0, 32) + (grain - .5) * 0.04, 0, 1)
    a = a * per(i, k, 0.96, 1.04, 33)[..., None] * (0.8 + 0.2 * ss(0.45, 0.8, h))[..., None]
    return emit('wainscot', a, blend(normals(h, 0.008), nr), ro, h, 0.008, big=512)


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


# ---------------------------------------------------------------- generated patterns
def pattern(name, h, depth, ro, n=512, mode='wrap'):
    h = np.clip(h, 0, 1); nr = normals(h, depth)
    ro = np.broadcast_to(ro, h.shape)
    save_img(np.dstack([rs3(nr, n)[..., :2], rs(np.asarray(ro, float), n)]), f'tex/{name}_n.webp', 80)
    return save(name, rs(h, n), depth, mode)


def quilt():
    N = 512; s = N // 8; yy, xx = (np.mgrid[0:N, 0:N] % s + .5) / s
    e = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    puff = np.sqrt(ss(0, 0.3, e)) * 0.8 + 0.2 * np.sin(np.pi * xx) * np.sin(np.pi * yy)
    stitch = (np.abs(e - 0.07) < 0.012) & (((xx + yy) * 16) % 1 < 0.5)
    h = puff * 0.85 - stitch * 0.15 + 0.05 * spectral(N, 1.2, 3, lo=50) + 0.06 * spectral(N, 2.4, 4, lo=4)
    return pattern('quilt', norm01(blur(h, 0.8), 0.1, 99.9), 0.014, 0.92)


def rug():
    N = 1024; Y2, X2 = np.mgrid[0:N, 0:N] / N
    r = np.hypot(X2 - .5, Y2 - .5) * 2; a = np.arctan2(Y2 - .5, X2 - .5)
    K = 30; ring = (r * K).astype(int); f = (r * K) % 1
    cnt = np.maximum(12, (ring * 7)); ph = a / (2 * np.pi) * cnt
    lobe = (f > 0.5).astype(int); g = (ph + lobe * 0.5 + np.abs(f - 0.5) * 1.6) % 1
    h = (np.sin(g * np.pi) ** 0.6) * 0.45 + (np.sin(f * np.pi) ** 0.5) * 0.45 + 0.06 * spectral(N, 1.2, 41, lo=40)
    h = np.clip(h, 0, 1) * ss(0.99, 0.95, r)
    return pattern('rug', blur(h, 1.0, 'nearest'), 0.007, 0.95, 512, 'nearest')


def cloth(name, src_name, depth, ro):
    f = tex(src_name); h = norm01(height16(f['h'], 512)); h = np.tile(rs(h, 256), (2, 2))
    return pattern(name, h, depth, ro, 256)


def wallpaper():
    a = rd(f'{OUT}/tex/wallpaper.webp', 512).mean(-1)
    h = norm01(0.5 * blur(0.8 - a, 1.0) * 4 + 0.5 * norm01(spectral(512, 1.4, 6, lo=30)))
    return pattern('wallpaper', h, 0.0015, 0.8, 256)


def panel():
    N = 512; im = Image.new('L', (N, N), 40); dr = ImageDraw.Draw(im); R = Image.new('L', (N, N), 150); rr = ImageDraw.Draw(R)
    for gy in range(4):
        for gx in range(2):
            X, Y = gx * 256, gy * 128; dr.rectangle([X + 5, Y + 5, X + 250, Y + 122], fill=150); rr.rectangle([X + 5, Y + 5, X + 250, Y + 122], fill=120)
            for cx, cy in ((X + 11, Y + 11), (X + 244, Y + 11), (X + 11, Y + 116), (X + 244, Y + 116)): dr.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=200)
            kind = (gx * 3 + gy) % 4
            if kind == 0:
                for i in range(14):
                    for j in range(6):
                        b = [X + 20 + i * 16, Y + 18 + j * 16, X + 28 + i * 16, Y + 26 + j * 16]
                        for k in range(4): dr.ellipse([b[0] - 1 + k, b[1] - 1 + k, b[2] + 1 - k, b[3] + 1 - k], fill=170 + k * 25)
                        rr.ellipse(b, fill=50)
            elif kind == 1:
                for i in range(2):
                    cx = X + 70 + i * 116; dr.ellipse([cx - 48, Y + 16, cx + 48, Y + 112], fill=90); dr.ellipse([cx - 44, Y + 20, cx + 44, Y + 108], fill=210)
                    dr.ellipse([cx - 30, Y + 34, cx + 30, Y + 94], fill=170); dr.ellipse([cx - 10, Y + 54, cx + 10, Y + 74], fill=250); rr.ellipse([cx - 44, Y + 20, cx + 44, Y + 108], fill=70)
            elif kind == 2:
                for i in range(5):
                    cx = X + 34 + i * 47; dr.ellipse([cx - 20, Y + 18, cx + 20, Y + 58], fill=240); dr.ellipse([cx - 16, Y + 22, cx + 16, Y + 54], fill=190); rr.ellipse([cx - 16, Y + 22, cx + 16, Y + 54], fill=30)
                    dr.rectangle([cx - 8, Y + 74, cx + 8, Y + 106], fill=110); dr.rectangle([cx - 5, Y + 78, cx + 5, Y + 92], fill=250)
            else:
                for j in range(10): dr.rectangle([X + 20, Y + 16 + j * 10, X + 236, Y + 20 + j * 10], fill=50); dr.line([X + 20, Y + 21 + j * 10, X + 236, Y + 21 + j * 10], fill=190, width=2)
    return pattern('panel', blur(np.asarray(im, float) / 255, 1.0), 0.014, np.asarray(R, float) / 255)


def windows():
    N = 1024; k = 128; y, x = np.mgrid[0:N, 0:N] % k
    h = np.full((N, N), 0.85); ro = np.full((N, N), 0.75)
    inside = lambda x0, y0, x1, y1: (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
    h[(y < 3) | (x < 2)] = 0.7
    h[inside(20, 22, 108, 96)] = 0.3; ro[inside(20, 22, 108, 96)] = 0.5
    g = inside(24, 26, 104, 92); h[g] = 0.12; ro[g] = 0.12
    h[inside(24, 26, 104, 44)] = 0.16; ro[inside(24, 26, 104, 44)] = 0.6
    h[inside(62, 26, 66, 92)] = 0.3; ro[inside(62, 26, 66, 92)] = 0.5
    h[inside(16, 96, 112, 102)] = 1.0
    h = h + 0.01 * spectral(N, 2, 31, lo=8)
    return pattern('windows', blur(h, 0.8), 0.012, ro)


MADE = {'cladding': cladding, 'formwork': formwork, 'wallpanel': wallpanel, 'wainscot': wainscot, 'slabs': slabs, 'quilt': quilt, 'rug': rug,
        'wallpaper': wallpaper, 'panel': panel, 'windows': windows}
MADE['curtain'] = lambda: cloth('curtain', 'linen', 0.006, 0.9)


def one(name): return scanned(name) if name in SCANNED else MADE[name]()


if __name__ == '__main__':
    todo = sys.argv[1:] or [*SCANNED, *MADE]
    path = os.path.join(HERE, '../../../games/wrinkle-in-time/js/gfx/baked.js'); lines = open(path).read().rstrip('\n').split('\n')
    old = next((json.loads(l.split('=', 1)[1].strip().rstrip(';')) for l in lines if l.startswith('export const RELIEF')), {})
    with ProcessPoolExecutor(4) as ex: old.update(dict(ex.map(one, todo)))
    old = {k: v for k, v in old.items() if k in SCANNED or k in MADE}
    lines = [l for l in lines if not l.startswith('export const RELIEF')] + [f'export const RELIEF = {json.dumps(dict(sorted(old.items())))};']
    open(path, 'w').write('\n'.join(lines) + '\n')
    print(len(todo), 'relief maps')
