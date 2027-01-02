"""Packs PBR surface scans (albedo; normal xy, roughness in blue and height in alpha for parallax) and paints the jungle foliage atlas."""
import os, sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, ENV, tex, hdri
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp

os.makedirs(f'{OUT}/tex', exist_ok=True)
BIG = {'cobble', 'mossy', 'temple', 'tiles', 'leaves', 'grass', 'mud', 'sand', 'rock', 'blocks', 'plaster', 'bark', 'planks'}
NEUTRAL = {'wood', 'plaster', 'marble', 'linen', 'velvet', 'knit', 'metal', 'blocks', 'cragrock', 'leather'}


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255


def one(name):
    f = tex(name); n = 1024 if name in BIG else 512
    a = rd(f['a'], n); m = 512 if name in BIG else 256
    nr = rd(f['n'], m)
    if 'arm' in f: arm = rd(f['arm'], m); ao, ro = arm[..., 0], arm[..., 1]
    else:
        ro = rd(f['r'], m, 'L') if 'r' in f else np.full((m, m), 0.8); ao = rd(f['o'], m, 'L') if 'o' in f else np.ones((m, m))
    ao_big = np.asarray(Image.fromarray(ao.astype(np.float32)).resize((n, n), Image.BILINEAR))
    a = a * (0.55 + 0.45 * ao_big[..., None])
    if name in NEUTRAL:
        L = a.mean(-1, keepdims=True); a = L + (a - L) * 0.15; a = np.clip(a * (0.72 / a.mean()), 0, 1)
    if name == 'grass':  # lusher tropical turf
        a = np.clip(a * np.array([0.72, 1.0, 0.6]), 0, 1)
    save_img(a, f'tex/{name}.webp', 76)
    h = None
    if 'h' in f:
        h = np.asarray(Image.open(f['h']), np.float32)
        if h.ndim == 3: h = h[..., 0]
        h = np.asarray(Image.fromarray(h).resize((m, m), Image.BILINEAR))
        if np.ptp(h) < 40: h = None  # too little range to trust
    if h is None:  # recover relief from the normal map
        nx, ny = nr[..., 0] * 2 - 1, nr[..., 1] * 2 - 1
        fx, fy = np.meshgrid(np.fft.fftfreq(m), np.fft.fftfreq(m)); den = fx ** 2 + fy ** 2; den[0, 0] = 1
        F = (-1j * fx * np.fft.fft2(-nx) - 1j * fy * np.fft.fft2(ny)) / den; F[0, 0] = 0
        h = np.real(np.fft.ifft2(F)); h = h - ndimage.gaussian_filter(h, m / 8, mode='wrap')
    h = norm01(h, 1, 99.5)
    if name in ('blocks', 'marble', 'rust', 'bark', 'soil'):  # drop broad swells so the relief sits at the surface
        h = norm01(h - ndimage.gaussian_filter(h, m / 10, mode='wrap'), 1, 99)
    med = np.median(h)  # most of a surface lies near its top; crevices cut down from there
    if med < 0.7: h = h ** (np.log(0.7) / np.log(max(med, 0.05)))
    # height rides in the upper half of alpha, so even a decoder that premultiplies loses at most one bit
    save_img(np.stack([nr[..., 0], nr[..., 1], ro, 0.5 + 0.5 * h], -1), f'tex/{name}_n.webp', 82)


def baked():
    path = os.path.join(HERE, '../../../games/tomb-of-annihilation/js/gfx/baked.js'); out = {}
    for name in sorted([*TEX, 'carved', 'bronze', 'coins']):
        a = rd(f'{OUT}/tex/{name}.webp', 128); a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        out[name] = [round(float(v), 3) for v in a.reshape(-1, 3).mean(0)]
    lines = [f'export const ALBEDO = {json.dumps(out)};' if l.startswith('export const ALBEDO') else l for l in open(path).read().split('\n')]
    open(path, 'w').write('\n'.join(lines))


# ---------------------------------------------------------------- foliage atlas, 4 x 2 cells of 512
S = 512
rng = np.random.default_rng(11)
NZ = norm01(spectral(S, 2.2, 5, lo=3)); FINE = norm01(spectral(S, 1.2, 6, lo=40))


def leaf(L, W, col, kind='oval', veins=9):
    """One leaf pointing up, base at the bottom centre. Returns RGBA float array (L, W)."""
    y, x = np.mgrid[0:L, 0:W]; t = 1 - (y + .5) / L; u = ((x + .5) / W) * 2 - 1
    if kind == 'oval': w = np.sin(np.pi * np.clip(t, 0, 1) ** 0.8) ** 0.8
    elif kind == 'lance': w = np.sin(np.pi * np.clip(t, 0, 1) ** 0.6) ** 1.0
    elif kind == 'heart': w = np.where(t < 0.3, np.sqrt(np.clip(1 - ((0.3 - t) / 0.32) ** 2, 0, 1)), np.cos((t - 0.3) / 0.7 * np.pi / 2) ** 1.1)
    elif kind == 'banana': w = np.sin(np.pi * np.clip(t, 0, 1)) ** 0.45
    w = w * 0.96; au = np.abs(u) / np.maximum(w, 1e-3)
    a = ss(1.0, 0.96, au)
    if kind == 'heart': a *= ~((t < 0.12) & (np.abs(u) < (0.12 - t) * 2.5))
    ph = (t * veins - au * (1.6 if kind != 'banana' else 3)) % 1
    if kind == 'banana':
        cuts = (np.sin(np.floor(t * veins - au * 3) * 12.9898) * 43758.5) % 1
        a *= ~((cuts > 0.72) & (ph < 0.12) & (au > 0.25 + (cuts - 0.72) * 2))
    vein = ss(max(0.07, 2.5 * veins / L), 0.0, np.minimum(ph, 1 - ph)) * (1 - au * 0.6)
    rib = ss(0.05 * (1.1 - t) + 0.01, 0.0, np.abs(u))
    n = NZ[y % S, x % S]; f = FINE[y % S, x % S]
    shade = (0.72 + 0.3 * np.sin(np.pi * np.clip(au, 0, 1)) + 0.12 * (u > 0)) * (0.8 + 0.35 * n) * (0.94 + 0.12 * f)
    shade *= 0.9 + 0.1 * np.sin(ph * np.pi)
    c = np.asarray(col)[None, None] * shade[..., None]
    c = c + (vein * 0.10 + rib * 0.22)[..., None] * np.array([0.8, 0.9, 0.5])
    c = c * (1 - 0.25 * ss(0.8, 1, au))[..., None]
    return np.dstack([np.clip(c, 0, 1), a])


def toimg(a): return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA')


def put(canvas, lf, x, y, ang, k=1.0):
    """Paste a leaf with its base at x, y, rotated ang degrees anticlockwise from up."""
    im = toimg(lf); L, W = lf.shape[:2]
    if k != 1: arr = lf.copy(); arr[..., :3] *= k; im = toimg(arr)
    pad = Image.new('RGBA', (L * 2, L * 2)); pad.paste(im, (L - W // 2, 0))
    pad = pad.rotate(ang, resample=Image.BICUBIC)
    big = Image.new('RGBA', (S + 2 * L, S + 2 * L)); big.paste(pad, (int(x), int(y))); canvas.alpha_composite(big.crop((L, L, L + S, L + S)))


def g(v=1.0, h=0.0): return np.array([0.16 + h, 0.34, 0.08]) * v


def spray(seed, n=90, size=110, col=(0.17, 0.33, 0.09), flowers=None):
    r = np.random.default_rng(seed); c = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(c)
    spots = []
    for i in range(9):
        a = i / 9 * 6.283 + r.uniform(-.3, .3); L = r.uniform(90, 150)
        x1, y1 = 256 + math.cos(a) * L, 256 + math.sin(a) * L
        d.line([256, 300, x1, y1], fill=(70, 55, 35, 255), width=5); spots.append((x1, y1))
    cache = [leaf(size, int(size * 0.48), np.array(col) * k * np.array([h, 1, 1]), 'oval', 6) for k, h in ((.8, 1), (1, .9), (1.15, 1.2), (.95, 1.3), (1.05, 1))]
    for i in range(n):
        x1, y1 = spots[i % 9]; f = r.uniform(0.1, 1.0)
        x, y = 256 + (x1 - 256) * f + r.normal(0, 18), 270 + (y1 - 270) * f + r.normal(0, 18)
        ang = -math.degrees(math.atan2(x - 256, 256 - y)) + r.uniform(-55, 55)
        put(c, cache[r.integers(5)], x, y, ang, 0.6 + 0.5 * i / n)
    if flowers:
        d = ImageDraw.Draw(c)
        for i in range(22):
            x1, y1 = spots[i % 9]; x, y = x1 + r.uniform(-50, 50), y1 + r.uniform(-50, 50); R = r.uniform(13, 22)
            for k in range(5):
                t = k * 1.2566 + i; px, py = x + math.cos(t) * R * .6, y + math.sin(t) * R * .6
                d.ellipse([px - R * .55, py - R * .55, px + R * .55, py + R * .55], fill=tuple(int(v * r.uniform(.75, 1)) for v in flowers) + (255,))
            d.ellipse([x - R * .4, y - R * .4, x + R * .4, y + R * .4], fill=tuple(int(v * .6) for v in flowers) + (255,))
            d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(250, 220, 90, 255))
    return c


def frond(seed, n=30, col=(0.2, 0.36, 0.1), width=0.09, droop=62, fern=False):
    r = np.random.default_rng(seed); c = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(c)
    for i in range(n):
        t = i / n; y = 490 - t * 450; L = int((40 + 190 * math.sin(math.pi * min(1, t * 0.95 + 0.08)) ** 0.7) * (0.8 if fern else 1.15))
        for sg in (-1, 1):
            cc = np.array(col) * r.uniform(0.8, 1.2)
            lf = leaf(L, max(8, int(L * width)), cc, 'lance', 5 if fern else 2)
            if fern:
                yy, xx = np.mgrid[0:lf.shape[0], 0:lf.shape[1]]; lf[..., 3] *= ((yy // 5) % 2 == 0) | (np.abs(xx - lf.shape[1] / 2) < lf.shape[1] * 0.25)
            put(c, lf, 256, y, sg * (droop + r.uniform(-6, 6)) * (1 - t * 0.5))
    d.line([256, 510, 256, 40], fill=(110, 120, 50, 255), width=7)
    return c


def single(kind, col, W=400, veins=10):
    c = Image.new('RGBA', (S, S)); c.alpha_composite(toimg(leaf(500, W, col, kind, veins)), ((S - W) // 2, 6)); return c


def vine(seed):
    r = np.random.default_rng(seed); c = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(c)
    for s in range(4):
        x0 = 90 + s * 110; pts = [(x0 + 18 * math.sin(i * 0.5 + s), i * 20) for i in range(int(r.uniform(16, 25)))]
        d.line(pts, fill=(60, 70, 30, 255), width=5)
        for i, (x, y) in enumerate(pts[1:]):
            if i % 2: put(c, leaf(54, 40, g(r.uniform(.8, 1.3)), 'heart', 4), x, y, 180 + r.uniform(-70, 70))
    return c


def foliage():
    cells = [spray(1), spray(2, 150, 75, (0.13, 0.28, 0.08)), frond(3), frond(4, 22, (0.18, 0.36, 0.08), 0.2, 72, True),
             single('banana', (0.22, 0.38, 0.1), 200, 28), single('heart', (0.12, 0.3, 0.1), 440, 8), spray(5, 80, 95, (0.15, 0.3, 0.1), (235, 60, 90)), vine(6)]
    A = Image.new('RGBA', (S * 4, S * 2))
    for i, c in enumerate(cells): A.paste(c, ((i % 4) * S, (i // 4) * S))
    a = np.asarray(A, np.float32) / 255; m = a[..., 3] > 0.5
    _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
    a[..., :3] = a[iy, ix, :3]
    save_img(a, 'tex/foliage.webp', 82)


def extras():
    n = 512; y, x = np.mgrid[0:n, 0:n] / n
    # woven trade cloth in bold bands
    pal = np.array([[.75, .2, .12], [.95, .65, .15], [.1, .4, .45], [.92, .85, .7], [.2, .15, .3], [.2, .5, .25]])
    band = (y * 8).astype(int); f = (y * 8) % 1; u = (x * 8) % 1
    zig = np.abs(u - .5) * 2; dia = (np.abs(u - .5) + np.abs(f - .5)) < .3
    idx = np.where(band % 2 == 0, np.where(np.abs(f - zig) < .18, 1, (band // 2 * 2) % 6), np.where(dia, 3, (band + 1) % 6))
    idx = np.where((f < .08) | (f > .92), 4, idx)
    w = 1 + 0.06 * spectral(n, 1.0, 3, lo=60) + 0.05 * np.sin(x * n * 1.5) * np.sin(y * n * 1.5)
    save_img(ndimage.gaussian_filter(pal[idx], (0.8, 0.8, 0), mode='wrap') * w[..., None] * 0.85, 'tex/weave.webp', 80)
    # reptile scales: normal xy and a cavity term
    d1, d2, _ = worley(n, 16, 3, 0.6); h = ss(0.0, 0.25, d2 - d1) * (1 - d1 * 0.5)
    h = ndimage.gaussian_filter(h + 0.08 * spectral(n, 1.5, 9, lo=20), 1.0, mode='wrap')
    gx = ndimage.sobel(h, 1, mode='wrap'); gy = ndimage.sobel(h, 0, mode='wrap')
    save_img(np.dstack([np.clip(.5 - gx * .35, 0, 1), np.clip(.5 + gy * .35, 0, 1), norm01(h)]), 'tex/scales.webp', 85)


if __name__ == '__main__':
    todo = sys.argv[1:] or ['scans', 'foliage', 'extras']
    if 'scans' in todo:
        with ProcessPoolExecutor(2) as ex: list(ex.map(one, TEX))
        baked()
    for t in todo:
        if t in TEX: one(t)
    if 'foliage' in todo: foliage()
    if 'extras' in todo: extras()
    if 'baked' in todo: baked()
