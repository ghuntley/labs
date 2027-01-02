"""Surfaces, planets, decals and light probes made for this game. The rest are shared with
earlier games in this repository (see borrow.py).
  python textures.py [scans] [planets] [decals] [probes] [baked]"""
import os, sys, json, math, gzip
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, ENV, tex, hdri, SRC
from pack import OUT, HERE, WORK, save_img
from noise import spectral, worley, norm01, warp

os.makedirs(f'{OUT}/tex', exist_ok=True)
BIG = {'sand', 'snow', 'cracked', 'regolith', 'greybrick', 'rooftile', 'parquet', 'plate'}
NEUTRAL = {'regolith', 'corrugated', 'tiles', 'terrazzo', 'greytiles', 'greybrick', 'rooftile', 'plate'}


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')
def cavity(h, k=2.5):
    n = h.shape[0] / 512
    return 1 - np.clip((blur(h, 4 * n) - h) * k + (blur(h, 16 * n) - h) * k * 0.5, 0, 0.75)
def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255


def integrate(nr):
    """Height from a tileable normal map, solved in the frequency domain."""
    x, y = nr[..., 0] * 2 - 1, nr[..., 1] * 2 - 1; z = np.maximum(nr[..., 2] * 2 - 1, 0.2)
    gx, gy = -x / z, y / z; n = nr.shape[0]
    fx, fy = np.fft.fftfreq(n)[None] * 2 * np.pi, np.fft.fftfreq(n)[:, None] * 2 * np.pi; d = fx ** 2 + fy ** 2; d[0, 0] = 1
    H = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d; H[0, 0] = 0
    return np.real(np.fft.ifft2(H))



def one(name):
    f = tex(name); n = 1024 if name in BIG else 512; m = 512
    a = rd(f['a'], n); nr = rd(f['n'], m)
    arm = rd(f['arm'], m) if 'arm' in f else np.dstack([np.ones((m, m)), rd(f['r'], m, 'L') if 'r' in f else np.full((m, m), 0.8), np.zeros((m, m))])
    ao, ro = arm[..., 0], arm[..., 1]
    a = a * (0.55 + 0.45 * np.asarray(Image.fromarray(ao.astype(np.float32)).resize((n, n), Image.BILINEAR))[..., None])
    if name in NEUTRAL:
        L = a.mean(-1, keepdims=True); a = L + (a - L) * 0.15; a = np.clip(a * (0.72 / a.mean()), 0, 1)
    if name == 'snow': a = np.clip(0.86 + (a - a.mean()) * 1.2, 0, 1) * np.array([0.97, 0.99, 1.02])
    save_img(a, f'tex/{name}.webp', 78)
    save_img(np.stack([nr[..., 0], nr[..., 1], ro], -1), f'tex/{name}_n.webp', 80, 512 if name in BIG else 256)
    h = rd(f['d'], m, 'L') if 'd' in f else np.zeros((m, m))
    if np.ptp(np.percentile(h, [1, 99])) < 0.02: h = integrate(nr)
    h = blur(norm01(norm01(h, 1, 99) - 0.6 * blur(norm01(h, 1, 99), m / 8), 1, 99.5), 0.7)
    save_img(np.stack([h, np.minimum(ao, 0.3 + 0.7 * cavity(h, 3)), arm[..., 2] if name in ('plate', 'rust', 'corrugated') else np.zeros_like(h)], -1), f'tex/{name}_h.webp', 86, 512 if name in BIG else 256)
    return name


def scans():
    with ProcessPoolExecutor(2) as ex: list(ex.map(one, TEX))


def read_hdr(path):
    d = open(path, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split(); h, w = int(h), int(w); p = j + 1
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = d[p]; p += 1
                if n > 128: n -= 128; row += bytes([d[p]]) * n; p += 1
                else: row += d[p:p + n]; p += n
                x += n
            img[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = img[..., 3].astype(np.float32); s = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)
    return img[..., :3] * s[..., None]


def planets():
    j = np.asarray(Image.open(f'{SRC}/nasa/jup.jpg').convert('RGB').resize((2048, 1024), Image.LANCZOS), np.float32) / 255
    # the Cassini map fades toward the poles; fill them from the nearest good rows
    rows = j.mean((1, 2)); good = np.where(rows > rows.max() * 0.45)[0]; a, b = good[0] + 12, good[-1] - 12
    for i in range(1024):
        if i < a or i > b:
            src = a if i < a else b; k = min(1, abs(i - src) / 60)
            j[i] = j[src] * (1 - k) + j[src].mean(0) * 0.8 * k
    save_img(j, 'tex/jupiter.webp', 84)
    n = 1024; y = np.linspace(-1, 1, n)[:, None] * np.ones((1, n))
    w = spectral(n, 2.6, 71, lo=2, aniso=(5, 1)); f = spectral(n, 2.0, 72, lo=6, aniso=(8, 1))
    band = 0.5 + 0.5 * np.sin(y * 11 + w * 0.8)
    col = np.array([0.16, 0.3, 0.72]) * (0.8 + 0.3 * band[..., None]) * (1 - 0.3 * ss(0.5, 1, np.abs(y)))[..., None]
    col = col + (np.array([0.75, 0.85, 1.0]) - col) * (ss(1.6, 2.6, f) * 0.6)[..., None]
    save_img(col, 'tex/neptune.webp', 80, (1024, 512))


# ------------------------------------------------------------------ decals: a 4 x 4 atlas
def F(size, name='BarlowCondensed-SemiBold'): return ImageFont.truetype(f'{SRC}/fonts/{name}.ttf', size)


def decals(c=256):
    r = np.random.default_rng(8); A = np.zeros((c * 4, c * 4, 4))
    y, x = (np.mgrid[0:c, 0:c] + 0.5) / c * 2 - 1; rad = np.hypot(x, y)
    nz = lambda s, b=2.2, lo=3, **k: norm01(spectral(c, b, s, lo=lo, **k))
    wear = nz(70, 1.6, 8)

    def canvas(): im = Image.new('RGBA', (c, c), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
    def put(i, a, chipped=0.0):
        a = np.asarray(a, float) / 255 if isinstance(a, Image.Image) else a.copy()
        if chipped: a[..., 3] *= 1 - chipped * ss(0.55, 0.7, wear)
        a[..., 3] *= ss(1.0, 0.94, np.maximum(abs(x), abs(y)))
        cov = a[..., 3] > 0.02
        if cov.any():
            _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True); a[..., :3] = a[..., :3][iy, ix]
        A[(i // 4) * c:(i // 4 + 1) * c, (i % 4) * c:(i % 4 + 1) * c] = a
    def flat(col, al): return np.dstack([np.ones((c, c, 3)) * np.array(col), np.clip(al, 0, 1)])
    def text(d, s, yy, size, col, name='BarlowCondensed-SemiBold'): d.text((c / 2, yy), s, font=F(size, name), fill=col, anchor='mm')
    W, Y, K, RD = (235, 235, 228, 255), (232, 170, 40, 255), (24, 24, 26, 255), (200, 50, 36, 255)

    im, d = canvas()  # 0 hazard stripes
    for i in range(-4, 12): d.polygon([(i * 48, 90), (i * 48 + 24, 90), (i * 48 + 60, 166), (i * 48 + 36, 166)], fill=Y)
    put(0, im, 0.9)
    im, d = canvas(); text(d, '07', 128, 170, W); d.rectangle([0, 122, c, 130], fill=(0, 0, 0, 0)); put(1, im, 0.8)  # 1 stencil number
    im, d = canvas()  # 2 chevrons
    for i in range(3): o = 40 + i * 62; d.polygon([(o, 60), (o + 36, 60), (o + 86, 128), (o + 36, 196), (o, 196), (o + 50, 128)], fill=W)
    put(2, im, 0.7)
    im, d = canvas()  # 3 warning triangle
    d.polygon([(128, 30), (232, 214), (24, 214)], fill=K); d.polygon([(128, 52), (214, 203), (42, 203)], fill=Y); text(d, '!', 150, 110, K); put(3, im, 0.5)
    im, d = canvas()  # 4 fleet roundel
    d.ellipse([20, 20, 236, 236], outline=W, width=10); d.ellipse([44, 44, 212, 212], outline=W, width=3)
    pts = [(128 + (62 if i % 2 == 0 else 22) * math.sin(i * math.pi / 4), 128 - (62 if i % 2 == 0 else 22) * math.cos(i * math.pi / 4)) for i in range(8)]
    d.polygon(pts, fill=W); d.arc([30, 96, 226, 160], 0, 180, fill=W, width=6); put(4, im, 0.7)
    im, d = canvas(); text(d, 'BAY 4', 100, 58, W); text(d, 'ASIAN FLEET', 160, 30, W, 'Barlow-Medium'); d.rectangle([30, 134, 226, 138], fill=Y); put(5, im, 0.7)
    im, d = canvas(); d.rectangle([16, 80, 240, 176], fill=RD); text(d, 'CAUTION', 116, 44, W); text(d, 'AHEAD FOUR', 156, 24, W, 'Barlow-Medium'); put(6, im, 0.6)
    im, d = canvas()  # 7 vent grille
    d.rounded_rectangle([28, 48, 228, 208], 10, fill=(70, 74, 80, 255), outline=(30, 32, 36, 255), width=6)
    for i in range(8): d.rectangle([46, 66 + i * 16, 210, 75 + i * 16], fill=(12, 12, 14, 255)); d.line([46, 76 + i * 16, 210, 76 + i * 16], fill=(120, 124, 130, 255), width=2)
    put(7, im)
    n1, n2 = nz(71), nz(72, 1.6, 10)
    put(8, flat((0.08, 0.07, 0.06), ss(1.0, 0.2, rad + (n1 - .5) * .7) * (0.5 + 0.5 * n2) * 0.8))  # 8 grime blot
    st = nz(73, 2.0, 6, aniso=(1, 10)); put(9, flat((0.12, 0.09, 0.06), ss(0.45, 0.8, st) * ss(1, -0.6, y + (n1 - .5)) * ss(-1, -0.8, y) * ss(1, 0.4, abs(x)) * 0.85))  # 9 drips
    im, d = canvas()  # 10 cracks
    def crack(px, py, a, L, w):
        while L > 0 and w > 0.6:
            a += r.normal() * 0.45; s = r.uniform(6, 16); qx, qy = px + math.cos(a) * s, py + math.sin(a) * s
            d.line([px, py, qx, qy], fill=(20, 18, 16, 235), width=max(1, int(w))); px, py = qx, qy; L -= s; w *= 0.93
            if r.random() < 0.16: crack(px, py, a + r.choice([-1, 1]) * 0.8, L * 0.6, w * 0.7)
    for i in range(5): crack(128, 128, i * 1.26 + r.random(), 120, 5)
    put(10, im.filter(ImageFilter.GaussianBlur(0.6)))
    ang = np.arctan2(y, x); rays = 0.5 + 0.5 * np.sin(ang * 13 + n1 * 6)  # 11 scorch
    put(11, flat((0.03, 0.03, 0.03), ss(0.95, 0.15, rad + (n1 - .5) * .4 + (rays - .5) * .25) * 0.92))
    m = ss(0.95, 0.3, rad + (n1 - .5) * 0.9); moss = np.dstack([0.16 + 0.12 * n2, 0.24 + 0.16 * n2, 0.06 + 0.05 * n1, ss(0.3, 0.6, m + (n2 - .5) * .6) * 0.95]); put(12, moss)  # 12 moss
    im, d = canvas()  # 13 defense poster
    d.rectangle([48, 12, 208, 244], fill=(28, 44, 78, 255)); d.ellipse([78, 60, 178, 160], fill=(60, 110, 170, 255)); d.chord([78, 60, 178, 160], 200, 20, fill=(90, 150, 110, 255))
    d.polygon([(128, 40), (140, 120), (116, 120)], fill=W); d.polygon([(128, 90), (156, 130), (100, 130)], fill=RD)
    text(d, 'DEFEND', 32, 22, W); text(d, 'EARTH', 186, 44, Y); text(d, 'PLANETARY DEFENSE', 222, 15, W, 'Barlow-Medium'); put(13, im, 0.3)
    im, d = canvas()  # 14 boot prints
    for i in range(5):
        px, py = 100 + (i % 2) * 56, 220 - i * 46
        d.ellipse([px - 13, py - 24, px + 13, py + 6], fill=(50, 38, 28, 170)); d.ellipse([px - 10, py + 10, px + 10, py + 26], fill=(50, 38, 28, 170))
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.5)), float) / 255; a[..., 3] *= 0.4 + 0.8 * n2; put(14, np.clip(a, 0, 1))
    im, d = canvas()  # 15 scuffs
    for _ in range(40):
        px, py, L = r.uniform(40, 200), r.uniform(60, 200), r.uniform(15, 60); d.arc([px - L, py - L, px + L, py + L], 200, 200 + r.uniform(20, 60), fill=(20, 20, 22, int(r.uniform(60, 180))), width=int(r.integers(1, 5)))
    put(15, im.filter(ImageFilter.GaussianBlur(0.8)))
    save_img(A, 'tex/decals.webp', 88)


# ------------------------------------------------------------------ light probes
def probes(w=256):
    """Each probe is normalised to unit mean radiance and stored as RGBE bytes, gzipped."""
    import gzip
    
    os.makedirs(f'{OUT}/env', exist_ok=True); h = w // 2
    for name in ENV:
        img = read_hdr(hdri(name)).astype(np.float32)
        k = img.shape[1] // w; img = img.reshape(h, k, w, k, 3).mean((1, 3))
        L = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        wgt = np.cos((np.arange(h) + 0.5) / h * np.pi - np.pi / 2)[:, None] * np.ones((1, w))
        mean = (np.minimum(L, np.percentile(L, 99.5)) * wgt).sum() / wgt.sum()
        img = np.minimum(img / mean, 48)
        mx = img.max(-1); m, e = np.frexp(mx); s = np.where(mx > 1e-8, m * 256 / np.maximum(mx, 1e-8), 0)
        rgbe = np.dstack([np.clip(img * s[..., None], 0, 255), np.where(mx > 1e-8, e + 128, 0)]).astype(np.uint8)
        open(f'{OUT}/env/{name}.bin', 'wb').write(gzip.compress(rgbe.tobytes(), 9, mtime=0))
        print(name, os.path.getsize(f'{OUT}/env/{name}.bin') // 1000, 'kB')
        save_img(np.clip(img * 0.18, 0, 1) ** (1 / 2.2), f'{WORK}/env_{name}.png')


def baked():
    path = os.path.join(HERE, '../../../games/the-dark-forest/js/gfx/baked.js'); lines = open(path).read().split('\n')
    i = next(i for i, l in enumerate(lines) if l.startswith('export const ALBEDO'))
    A = json.loads(lines[i].split('=', 1)[1].strip().rstrip(';'))
    for name in TEX:
        a = rd(f'{OUT}/tex/{name}.webp', 128); a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        A[name] = [round(float(v), 3) for v in a.reshape(-1, 3).mean(0)]
    lines[i] = f'export const ALBEDO = {json.dumps(A)};'; open(path, 'w').write('\n'.join(lines))


if __name__ == '__main__':
    for t in sys.argv[1:] or ['scans', 'planets', 'decals', 'probes', 'baked']: globals()[t](); print('done', t, flush=True)
