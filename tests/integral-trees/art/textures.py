"""Packs surface scans and paints the surfaces no scan covers: hull plating, hide, chitin, fungus, cloud noise.
Each surface gets <name>.webp (albedo), <name>_n.webp (normal xy, roughness) and <name>_h.webp (height, for parallax occlusion)."""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, tex
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp

os.makedirs(f'{OUT}/tex', exist_ok=True)
BIG = {'bark', 'bark2', 'rock', 'roots', 'lichen', 'moss'}
NEUTRAL = {'wood', 'linen', 'leather', 'metal', 'knit', 'coral', 'grass'}
MADE = ['hull', 'hide', 'flesh', 'chitin', 'weave', 'trunk']
METALS = ['metal', 'rust']


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255


# Scans whose grain is too fine to survive downsampling: keep a quarter of the scan, made tileable, and lift its contrast.
CLOSE = {'linen': 2.5, 'leather': 3.0, 'knit': 1.3, 'rust': 1.0}


def closeup(a):
    a = a.reshape(a.shape[0], a.shape[1], -1)[:512, :512]
    n = 512; t = np.abs(np.linspace(-1, 1, n)); w = ss(1.0, 0.6, np.maximum(t[:, None], t[None]))[..., None]
    m = a.mean((0, 1)); o = np.roll(a, n // 2, (0, 1))
    return m + ((a - m) * w + (o - m) * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)


def scan(name, p, n, mode='RGB'):
    if name not in CLOSE: return rd(p, n, mode)
    a = closeup(np.asarray(Image.open(p).convert(mode), np.float32) / 255)
    a = np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((n, n), Image.LANCZOS)) for k in range(a.shape[-1])], -1)
    return np.clip(a[..., 0] if mode == 'L' else a, 0, 1)


def height(name, h, n=512):
    """Height for parallax occlusion mapping, stretched to the full range and softened a little so rays march cleanly."""
    h = np.asarray(Image.fromarray(np.asarray(h, np.float32)).resize((n, n), Image.BILINEAR))
    h = ndimage.gaussian_filter(h, 0.8, mode='wrap')
    lo, hi = np.percentile(h, [1, 99.5]); h = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    save_img(h, f'tex/{name}_h.webp', 85)


def relief(name):
    f = tex(name)
    if name in CLOSE: h = scan(name, f['d'], 512, 'L')
    elif 'd' in f: h = np.asarray(Image.open(f['d']).convert('F'), np.float32)
    else:  # no displacement scan: recover relief from occlusion and luminance
        h = rd(f['a'], 512, 'L') * 0.5 + (rd(f['arm'], 512)[..., 0] if 'arm' in f else 0)
    height(name, h, 512 if name in BIG else 256)
    return name


def one(name):
    f = tex(name); n = 1024 if name in BIG else 512
    a = scan(name, f['a'], n); m = 512 if name in BIG or name in CLOSE else 256
    nr = scan(name, f['n'], m)
    if name in CLOSE:
        a = np.clip(a.mean((0, 1)) + (a - a.mean((0, 1))) * CLOSE[name], 0, 1)
        h = scan(name, f['d'], m, 'L'); h = (h - h.mean()) / h.std()
        gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
        g = np.stack([-gx, gy], -1); g = g / max(g.std(), 1e-6) * 0.07 + (nr[..., :2] - nr[..., :2].mean((0, 1))) * 2
        nr = np.concatenate([0.5 + g, nr[..., 2:]], -1)
    if 'arm' in f:
        arm = scan(name, f['arm'], m)
        if name in CLOSE: arm[..., 1] = np.clip(arm[..., 1].mean() + (arm[..., 1] - arm[..., 1].mean()) * 2, 0, 1)
        ao, ro = arm[..., 0], arm[..., 1]
    else:
        ro = rd(f['r'], m, 'L') if 'r' in f else np.full((m, m), 0.8); ao = rd(f['o'], m, 'L') if 'o' in f else np.ones((m, m))
    ao_big = np.asarray(Image.fromarray(ao.astype(np.float32)).resize((n, n), Image.BILINEAR))
    a = a * (0.55 + 0.45 * ao_big[..., None])
    if name in NEUTRAL:
        L = a.mean(-1, keepdims=True); a = L + (a - L) * 0.15; a = np.clip(a * (0.72 / a.mean()), 0, 1)
    save_img(a, f'tex/{name}.webp', 78)
    save_img(np.stack([nr[..., 0], nr[..., 1], ro], -1), f'tex/{name}_n.webp', 80)
    if name in METALS: save_img(arm, f'tex/{name}_orm.webp', 82)  # occlusion, roughness, metalness
    return name


def made(name, alb, h, rough, k=4.0, big=False):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    if alb.ndim == 2: alb = np.stack([alb] * 3, -1)
    save_img(alb, f'tex/{name}.webp', 80); height(name, h, 1024 if big else 512 if name == 'hull' else 256)
    save_img(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(rough, 0, 1)], -1), f'tex/{name}_n.webp', 82, (1024, 1024) if big else (512, 512))


def hull():
    n = 1024; r = np.random.default_rng(4); y, x = np.mgrid[0:n, 0:n]
    H = np.zeros((n, n)); A = np.full((n, n), 0.72); R = np.full((n, n), 0.45)
    rects = [(0, 0, n, n)]
    for _ in range(4):
        nxt = []
        for (x0, y0, w, h) in rects:
            if r.random() < 0.15 and w < 600: nxt.append((x0, y0, w, h)); continue
            c = int(r.uniform(0.3, 0.7) * 16) / 16
            if w >= h: s = int(w * c); nxt += [(x0, y0, s, h), (x0 + s, y0, w - s, h)]
            else: s = int(h * c); nxt += [(x0, y0, w, s), (x0, y0 + s, w, h - s)]
        rects = nxt
    for (x0, y0, w, h) in rects:
        yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum.reduce([xx, yy, w - 1 - xx, h - 1 - yy]).astype(float)
        sl = np.s_[y0:y0 + h, x0:x0 + w]
        H[sl] = ss(0, 6, e) * r.uniform(0.88, 1.0); A[sl] = r.uniform(0.66, 0.78) * (0.55 + 0.45 * ss(0, 4, e)); R[sl] = r.uniform(0.35, 0.6)
        if r.random() < 0.6 and min(w, h) > 60:
            for i in range(12, w - 8, 24):
                for j in (10, h - 11):
                    d = np.hypot(xx[j - 4:j + 5, i - 4:i + 5] - i, yy[j - 4:j + 5, i - 4:i + 5] - j); H[sl][j - 4:j + 5, i - 4:i + 5] += ss(3.5, 1, d) * 0.3
        if r.random() < 0.12 and min(w, h) > 100:
            inner = e > 24; H[sl][inner & ((yy // 8) % 2 == 0)] -= 0.5; A[sl][inner & ((yy // 8) % 2 == 0)] *= 0.5
    g = spectral(n, 2.6, 5, lo=2); st = spectral(n, 2.0, 6, lo=4, aniso=(0.15, 1)); fine = spectral(n, 1.2, 7, lo=60)
    grime = ss(0.7, 2.4, g + st * 0.6)
    alb = A[..., None] * (1 - 0.3 * grime[..., None]) * (1 + 0.03 * fine[..., None]) * np.array([1, 0.98, 0.95])
    alb = alb * (1 - grime[..., None] * 0.3) + np.array([0.45, 0.33, 0.22]) * grime[..., None] * 0.3
    made('hull', alb, H + fine * 0.01, R + grime * 0.3 + fine * 0.03, 3)
    # paint worn through to bare metal along the seams
    wear = ss(0.9, 0.5, H) * ss(0.0, 0.4, H) * ss(-0.5, 1, fine + g)
    occ = 0.5 + 0.5 * ss(0.2, 0.9, ndimage.gaussian_filter(H, 3, mode='wrap'))
    save_img(np.stack([occ, np.clip(R + grime * 0.3 - wear * 0.2, 0, 1), np.clip(0.25 + wear * 0.75 - grime * 0.2, 0, 1)], -1), 'tex/hull_orm.webp', 82, (512, 512))


def cells(n, cx, cy, seed, wx, wy, jitter=0.9, st=0.45):
    """Tileable Worley cells stretched along V. Returns distance to the nearest border and a cell id."""
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(cx), np.arange(cy)), -1) + 0.5 + (r.random((cy, cx, 2)) - 0.5) * jitter)
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n; x = (x + wx) * cx; y = (y + wy) * cy
    i0, j0 = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full((n, n), 99.); d2 = d1.copy(); idm = np.zeros((n, n), int)
    for dj in range(-2, 3):
        for di in range(-2, 3):
            i, j = i0 + di, j0 + dj; p = pts[j % cy, i % cx]
            dx = p[..., 0] + (i - i % cx) - x; dy = (p[..., 1] + (j - j % cy) - y) * (cx / cy) * st
            d = np.hypot(dx, dy); c = d < d1
            d2 = np.where(c, d1, np.minimum(d2, d)); idm = np.where(c, (j % cy) * cx + i % cx, idm); d1 = np.where(c, d, d1)
    return d2 - d1, idm


def trunk():
    """Bark of an integral tree: metres thick, split by fissures deep enough to shelter a climber.
    Scanned pine bark is laid over broad plates so that the relief reads at that scale."""
    n = 1024; f = tex('bark'); r = np.random.default_rng(21)
    tile = lambda a: np.tile(a, (2, 2) + ((1,) if a.ndim == 3 else ()))
    A = tile(rd(f['a'], 512)); D = tile(rd(f['d'], 512, 'L')); ARM = tile(rd(f['arm'], 512))
    wx = spectral(n, 3.4, 41, lo=1) * 0.014 + spectral(n, 2.4, 42, lo=6) * 0.004; wy = spectral(n, 3.2, 43, lo=2) * 0.03
    e1, id1 = cells(n, 9, 2, 44, wx, wy, st=0.3)
    e2, id2 = cells(n, 26, 7, 45, wx * 1.5 + spectral(n, 2, 46, lo=10) * 0.004, wy, st=0.35)
    lift = r.uniform(0.7, 1.0, 18)[id1]; tone = r.uniform(0.86, 1.12, 18)[id1]
    width = 0.14 + 0.1 * spectral(n, 2.6, 47, lo=2)
    plate = ss(0.0, np.clip(width, 0.04, 0.35) + 0.3, e1) ** 0.7
    scale2 = ss(0.0, 0.35, e2) * r.uniform(0.4, 1.0, 182)[id2]
    fib = norm01(warp(spectral(n, 2.0, 48, lo=6, aniso=(1, 7)), wx * n, wy * n))
    Dn = norm01(D)
    H = plate * lift * 0.62 + plate * (scale2 * 0.16 + Dn * 0.12 + fib * 0.14) + (1 - plate) * (Dn * 0.05 + fib * 0.06)
    H = ndimage.gaussian_filter(H, 1.0, mode='wrap')
    cav = np.clip(1 - (ndimage.gaussian_filter(H, 10, mode='wrap') - H) * 3, 0.4, 1)
    L = A.mean(-1, keepdims=True); A = L + (A - L) * 0.55
    A = A * (0.46 / A.mean()) * np.array([1.04, 0.98, 0.92])
    alb = A * tone[..., None] * (0.35 + 0.65 * ss(0.05, 0.6, H))[..., None] * cav[..., None] * (0.8 + 0.2 * ARM[..., :1]) * (0.8 + 0.4 * fib)[..., None]
    # weathered grey on the crowns of the plates, warm inner bark down in the fissures
    crown = ss(0.6, 0.9, H)[..., None]; alb = alb + (alb.mean(-1, keepdims=True) * 1.15 - alb) * crown * 0.4
    alb = alb * (1 + (1 - plate)[..., None] * np.array([0.15, 0.0, -0.1]))
    made('trunk', np.clip(alb, 0, 1), H, 0.95 - 0.15 * crown[..., 0] + 0.05 * (1 - Dn), 22, True)


def organic():
    n = 512
    d1, d2, _ = worley(n, 24, 1); c = spectral(n, 2.5, 2, lo=2); f = spectral(n, 1.5, 3, lo=20)
    wx, wy = spectral(n, 3, 4, lo=2) * 12, spectral(n, 3, 5, lo=2) * 12
    cell = warp(ss(0, 0.25, d2 - d1), wx, wy)
    made('hide', 0.62 + 0.14 * cell + 0.06 * c + 0.02 * f, cell * 0.6 + c * 0.15 + f * 0.03, 0.55 - 0.2 * cell + 0.1 * c, 3)
    g = spectral(n, 2.2, 8, lo=3, aniso=(0.2, 1.5)); g = warp(g, wx, wy); p1, _, _ = worley(n, 40, 9)
    pore = ss(0.25, 0.1, p1)
    made('flesh', 0.72 + 0.07 * g - 0.15 * pore + 0.04 * c, g * 0.25 - pore * 0.4 + f * 0.03, 0.6 + 0.1 * g, 4)
    e1, e2, idm = worley(n, 10, 11); tone = np.random.default_rng(1).random(100)[idm]
    sc = ss(0, 0.5, e2 - e1)
    made('chitin', 0.45 + 0.3 * sc + 0.08 * tone + 0.03 * f, sc + f * 0.02, 0.5 - 0.25 * sc, 5)
    y, x = np.mgrid[0:n, 0:n] / n * 16
    i, j = x.astype(int), y.astype(int); u, v = x % 1, y % 1; over = (i + j) % 2 == 0
    h = np.where(over, np.sin(v * np.pi) * (0.6 + 0.4 * np.sin(u * np.pi)), np.sin(u * np.pi) * (0.6 + 0.4 * np.sin(v * np.pi)))
    fib = np.where(over, spectral(n, 1.5, 12, lo=20, aniso=(6, 0.5)), spectral(n, 1.5, 13, lo=20, aniso=(0.5, 6)))
    made('weave', 0.4 + 0.4 * h + 0.05 * fib + 0.04 * c, h + fib * 0.05, np.full((n, n), 0.85), 6)


def clouds():
    n = 512
    c = spectral(n, 3.0, 11, lo=2); c = warp(c, spectral(n, 3, 12, lo=2) * 30, spectral(n, 3, 13, lo=2) * 30)
    w1 = sum((1 - worley(n, k, 20 + k)[0]) / (i + 1) for i, k in enumerate((6, 12, 24)))
    save_img(np.stack([norm01(c), norm01(w1 + 0.3 * c), norm01(spectral(n, 2.2, 14, lo=4, aniso=(4, 1)))], -1), 'tex/cloud.webp', 88)


def panel():
    im = Image.new('RGB', (512, 512), (40, 44, 50)); em = Image.new('RGB', (512, 512)); d = ImageDraw.Draw(im); e = ImageDraw.Draw(em); r = np.random.default_rng(3)
    pal = [(60, 140, 255), (80, 230, 120), (255, 210, 60), (240, 240, 240), (255, 60, 50)]
    for gy in range(4):
        for gx in range(4):
            X, Y = gx * 128, gy * 128; d.rectangle([X + 3, Y + 3, X + 124, Y + 124], fill=(70, 76, 84), outline=(20, 20, 24), width=3)
            k = (gx + gy * 3) % 3; col = pal[(gx * 2 + gy) % 5]
            if k == 0:
                d.rectangle([X + 14, Y + 14, X + 114, Y + 80], fill=(10, 16, 20))
                for i in range(6):
                    w = int(r.integers(20, 80)); e.rectangle([X + 22, Y + 22 + i * 9, X + 22 + w, Y + 26 + i * 9], fill=col)
                for i in range(5): e.rectangle([X + 16 + i * 20, Y + 94, X + 30 + i * 20, Y + 108], fill=pal[i])
            elif k == 1:
                for i in range(5):
                    for j in range(5):
                        b = [X + 16 + i * 20, Y + 16 + j * 20, X + 28 + i * 20, Y + 28 + j * 20]; d.rectangle(b, fill=(30, 30, 34))
                        if r.random() < 0.4: e.rectangle(b, fill=pal[int(r.integers(5))])
            else:
                d.ellipse([X + 24, Y + 24, X + 104, Y + 104], fill=(12, 18, 22)); e.arc([X + 32, Y + 32, X + 96, Y + 96], 120, 120 + int(r.integers(90, 300)), fill=col, width=6)
                e.line([X + 64, Y + 64, X + 84, Y + 44], fill=(230, 230, 230), width=3)
    save_img(im, 'tex/panel.webp', 82); save_img(em, 'tex/panel_e.webp', 82)


def baked():
    out = {}
    for name in sorted([*TEX, *MADE]):
        a = rd(f'{OUT}/tex/{name}.webp', 128); a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        out[name] = [round(float(v), 3) for v in a.reshape(-1, 3).mean(0)]
    open(os.path.join(HERE, '../../../games/integral-trees/js/gfx/baked.js'), 'w').write(f'// Measured from the textures in assets/tex by tests/integral-trees/art/textures.py.\nexport const ALBEDO = {json.dumps(out)};\n')


if __name__ == '__main__' and 'relief' in sys.argv:
    with ProcessPoolExecutor(3) as ex: list(ex.map(relief, TEX))
    hull(); organic(); sys.exit()
if __name__ == '__main__' and 'only' in sys.argv:
    for k in sys.argv[2:]:
        if k in TEX: one(k); relief(k)
        else: globals()[k]()
    baked(); sys.exit()
if __name__ == '__main__' and 'orm' in sys.argv:
    for k in METALS: one(k)
    hull(); sys.exit()
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex: list(ex.map(one, TEX)); list(ex.map(relief, TEX))
    hull(); trunk(); organic(); clouds(); panel(); baked(); print('textures done')
