"""Packs scanned surfaces and skies for the browser.
<name>.webp albedo; <name>_n.webp = normal x, normal y, roughness (AO folded into albedo)."""
import os, sys, json, re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from concurrent.futures import ProcessPoolExecutor
from sources import TEX, SKIES, INDOOR, tex, sky, SRC
from pack import OUT, HERE

os.makedirs(OUT + '/tex', exist_ok=True); os.makedirs(OUT + '/sky', exist_ok=True)
load = lambda p, s: np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
img = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))

# desaturate / lift so tints in the engine behave
ADJ = {'velvet': (0.0, 0.55), 'linen': (0.2, 0.6), 'snow': (0.5, 0.46), 'scree': (0.35, 0.36), 'meadow': (0.85, 0.33), 'mosaic': (0.6, 0.55), 'rust': (0.6, 0.42), 'plaster': (0.3, 0.62), 'wallc': (0.3, 0.5),
       'marble': (0.6, 0.7), 'xeno': (0.35, 0.6), 'wood': (0.8, 0.3), 'tread': (0.4, 0.4), 'plate': (0.7, 0.36), 'corr': (0.6, 0.36), 'onyx': (0.6, 0.2), 'basalt': (0.6, 0.24), 'mud': (0.8, 0.3)}


def one(name):
    a, _, s = TEX[name]
    d = load(tex(a, 'd'), s); arm = load(tex(a, 'arm'), s)
    d = d * (0.35 + 0.65 * arm[..., :1])
    if name in ADJ:
        sat, lift = ADJ[name]; l = d.mean(2, keepdims=True)
        d = l + (d - l) * sat; d = d * (lift / max(d.mean(), 0.02))
    img(d).save(f'{OUT}/tex/{name}.webp', quality=78, method=5)
    ns = min(s, 512)
    n = load(tex(a, 'n'), ns); r = load(tex(a, 'arm'), ns)[..., 1]
    img(np.dstack([n[..., 0], n[..., 1], r])).save(f'{OUT}/tex/{name}_n.webp', quality=80, method=5)
    return name, [round(float(x), 3) for x in d.reshape(-1, 3).mean(0)]


def hdr(path):
    b = open(path, 'rb').read()
    m = re.search(rb'-Y (\d+) \+X (\d+)\n', b); h, w = int(m[1]), int(m[2]); p = m.end()
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = out[y, :, c]
            while x < w:
                n = b[p]; p += 1
                if n > 128: n -= 128; row[x:x + n] = b[p]; p += 1
                else: row[x:x + n] = np.frombuffer(b, np.uint8, n, p); p += n
                x += n
    e = out[..., 3].astype(np.float32)
    return out[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]


def resize(a, w, h):
    return np.dstack([np.asarray(Image.fromarray(a[..., c]).resize((w, h), Image.BILINEAR if w > a.shape[1] else Image.BOX)) for c in range(3)])


def onesky(name):
    indoor = name in INDOOR
    a = hdr(sky(SKIES[name], '1k' if indoor else '2k'))
    h, w, _ = a.shape
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    top = lum[:h // 2]
    # sun direction from the brightest region
    y, x = np.unravel_index(np.argmax(top), top.shape)
    med = float(np.median(top))
    a = a / med * 0.5  # normalise so every sky sits at the same exposure
    a = np.minimum(a, 24.0)
    if not indoor:
        # replace the mirrored lower half with a soft ground
        hor = a[h // 2 - 8:h // 2 - 2].mean((0, 1))
        g = np.linspace(0, 1, h - h // 2)[:, None, None]
        a[h // 2:] = hor * (1 - g * 0.8) * np.array([1, 0.97, 0.94])
    # encoding: v = sqrt(c / R)
    R = 8.0
    enc = lambda c: img(np.sqrt(np.clip(c / R, 0, 1)))
    if indoor: enc(resize(a, 512, 256)).save(f'{OUT}/sky/{name}.webp', quality=85)
    else: enc(resize(a[:h // 2 + h // 16], 2048, 1152)).save(f'{OUT}/sky/{name}.webp', quality=90, method=5)
    hor = a[h // 2 - h // 20:h // 2].mean((0, 1)); zen = a[:h // 6].mean((0, 1))
    return name, {'sun': [round(x / w, 4), round(y / h, 4)], 'hor': [round(float(v), 3) for v in hor], 'zen': [round(float(v), 3) for v in zen]}


def noise():
    rng = np.random.default_rng(7); N = 256
    def fbm(base, oct=5):
        o = np.zeros((N, N)); amp = 1
        for i in range(oct):
            f = base * 2 ** i; g = rng.random((f, f))
            t = np.tile(g, (3, 3)); im = np.asarray(Image.fromarray(t.astype(np.float32)).resize((N * 3, N * 3), Image.BICUBIC))[N:2 * N, N:2 * N]
            o += im * amp; amp *= 0.5
        return (o - o.min()) / (o.max() - o.min())
    # worley
    pts = rng.random((40, 2)); yy, xx = np.mgrid[0:N, 0:N] / N; d1 = np.full((N, N), 9.); d2 = d1.copy()
    for px, py in pts:
        dx = np.abs(xx - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(yy - py); dy = np.minimum(dy, 1 - dy); d = np.hypot(dx, dy)
        d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    cr = np.clip((d2 - d1) * 8, 0, 1)
    img(np.dstack([fbm(4), fbm(8), cr])).save(f'{OUT}/tex/noise.webp', quality=90)


def relief(name, h, rough, k=3.0):
    """Normal x, normal y (OpenGL convention), roughness and height of a hand-drawn sheet."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    img(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rough])).save(f'{OUT}/tex/{name}_n.webp', quality=85)
    g = (h - h.min()) / max(np.ptp(h), 1e-9)
    img(np.dstack([g, g, g])).save(f'{OUT}/tex/{name}_h.webp', quality=80)


def ripple(shape, sigma, seed):
    from scipy import ndimage
    v = ndimage.gaussian_filter(np.random.default_rng(seed).random(shape), sigma, mode='wrap')
    return (v - v.mean()) / (v.std() + 1e-9)


def decals():
    """Hand-drawn surface sheets: stained glass and book spines, each with its relief and roughness."""
    from scipy import ndimage
    rng = np.random.default_rng(3)
    # stained glass
    W, H = 256, 512; im = Image.new('RGB', (W, H), (10, 8, 6)); d = ImageDraw.Draw(im)
    pal = [(150, 30, 24), (190, 120, 30), (40, 70, 140), (170, 150, 110), (60, 100, 70), (120, 40, 60)]
    for j in range(16):
        for i in range(8):
            c = pal[(i + j * 3 + int(rng.integers(0, 3))) % 6] if (i in (0, 7) or j % 4 == 0) else pal[[2, 3, 1, 0][(j // 4 + (i > 3)) % 4]]
            k = rng.uniform(0.6, 1.2); c = tuple(int(min(255, v * k)) for v in c)
            d.rectangle((i * 32 + 2, j * 32 + 2, i * 32 + 30, j * 32 + 30), fill=c)
    d.ellipse((48, 60, 208, 220), fill=(210, 160, 60), outline=(10, 8, 6), width=6)
    d.polygon([(128, 90), (150, 140), (128, 190), (106, 140)], fill=(150, 30, 24), outline=(10, 8, 6))
    d.polygon([(128, 230), (170, 300), (180, 470), (76, 470), (86, 300)], fill=(120, 24, 20), outline=(10, 8, 6))
    d.ellipse((104, 240, 152, 290), fill=(200, 170, 130), outline=(10, 8, 6), width=4)
    # raised lead came between panes of uneven, glossy glass
    lead = ndimage.gaussian_filter((np.asarray(im).max(2) < 30).astype(float), 1.5)
    wav = ripple((H, W), 5, 21)
    relief('glass', lead + wav * 0.12 * (1 - lead), np.clip(0.16 + wav * 0.04, 0.08, 0.3) * (1 - lead) + 0.55 * lead, 2.5)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
    a *= (0.7 + 0.5 * rng.random((H // 8, W // 8, 1)).repeat(8, 0).repeat(8, 1))
    img(a).filter(ImageFilter.GaussianBlur(1.5)).save(f'{OUT}/tex/glass.webp', quality=85)
    # books
    im = Image.new('RGB', (512, 512), (14, 9, 6)); d = ImageDraw.Draw(im)
    hgt = np.zeros((512, 512)); rgh = np.full((512, 512), 0.95)
    for row in range(4):
        x = 0; y0 = row * 128
        while x < 512:
            w = int(rng.integers(12, 30)); h = int(rng.integers(80, 116))
            c = np.array([(90, 30, 22), (50, 60, 36), (70, 48, 28), (40, 40, 60), (110, 84, 50), (60, 24, 20)][rng.integers(0, 6)]) * rng.uniform(0.6, 1.2)
            for k in range(w):
                s = 0.55 + 0.6 * np.sin(np.pi * (k + 0.5) / w)
                d.line((x + k, y0 + 120 - h, x + k, y0 + 120), fill=tuple(int(min(255, v * s)) for v in c))
                if x + k < 512: hgt[y0 + 120 - h:y0 + 120, x + k] = 0.4 + 0.6 * np.sin(np.pi * (k + 0.5) / w); rgh[y0 + 120 - h:y0 + 120, x + k] = 0.5 + (h % 7) * 0.04
            for b in (12, 20, h - 18):
                d.line((x + 2, y0 + 120 - h + b, x + w - 3, y0 + 120 - h + b), fill=(150, 120, 60), width=2)
                hgt[y0 + 120 - h + b:y0 + 122 - h + b, x + 2:x + w - 2] += 0.15; rgh[y0 + 120 - h + b:y0 + 122 - h + b, x + 2:x + w - 2] = 0.35
            x += w + (int(rng.integers(0, 30)) if rng.random() < 0.06 else 1)
        d.rectangle((0, y0 + 120, 512, y0 + 128), fill=(50, 30, 18))
        hgt[y0 + 120:y0 + 128] = 1.1; rgh[y0 + 120:y0 + 128] = 0.6
    im.save(f'{OUT}/tex/books.webp', quality=82)
    relief('books', ndimage.gaussian_filter(hgt, 1.0, mode='wrap'), rgh + ripple((512, 512), 2, 22) * 0.04, 5.0)



def pane():
    """Daylight through leaded glass: bright above, a soft skyline below."""
    from scipy import ndimage
    rng = np.random.default_rng(5); W, H = 256, 512
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    sky = 1.0 - 0.35 * yy
    cl = ndimage.gaussian_filter(rng.random((H, W)), (10, 30), mode='wrap'); cl = (cl - cl.mean()) / cl.std()
    v = sky + cl * 0.06
    ridge = 0.68 + 0.05 * np.sin(xx[0] * 9) + ndimage.gaussian_filter1d(rng.random(W), 6) * 0.6 - 0.3
    for _ in range(5):
        c = rng.integers(0, W); w = rng.integers(6, 18); ridge[max(0, c - w):c + w] -= rng.uniform(0.05, 0.2)
    land = ndimage.gaussian_filter((yy > ridge[None, :]).astype(float), 4)
    v = v * (1 - land * 0.55)
    # diamond leading
    u1 = (xx * 6 + yy * 9) % 1; u2 = (xx * 6 - yy * 9) % 1
    lead = np.minimum(np.minimum(u1, 1 - u1), np.minimum(u2, 1 - u2))
    v = v * (0.55 + 0.45 * np.clip(lead * 14, 0, 1))
    cell = (np.floor(xx * 6 + yy * 9) * 7 + np.floor(xx * 6 - yy * 9) * 13) % 5 / 5
    v = v * (0.9 + 0.12 * cell)
    img(np.dstack([v, v, v])).save(f'{OUT}/tex/pane.webp', quality=85)
    came = 1 - np.clip(lead * 14, 0, 1); wav = ripple((H, W), 6, 23)
    relief('pane', came + wav * 0.1 * (1 - came) + cell * 0.1, (0.2 + wav * 0.04) * (1 - came) + 0.6 * came, 2.0)


def manifest(texs, skies):
    dst = os.path.join(HERE, '../../../games/eisenhorn/js/gfx/manifest.js')
    open(dst, 'w').write('// Generated by tests/eisenhorn/art/textures.py: metres per tile and mean colour; sun position and sky colours.\n'
                         f"export const TEX = {json.dumps(texs, separators=(',', ':'))};\nexport const SKY = {json.dumps(skies, separators=(',', ':'))};\n")


if __name__ == '__main__' and sys.argv[1:] == ['sheets']:
    decals(); pane()
elif __name__ == '__main__' and sys.argv[1:] == ['skies']:
    src = open(os.path.join(HERE, '../../../games/eisenhorn/js/gfx/manifest.js')).read()
    manifest(json.loads(re.search(r'TEX = (.*);', src)[1]), {k: onesky(k)[1] for k in SKIES})
elif __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex:
        skies = dict(ex.map(onesky, SKIES)); texs = dict(ex.map(one, TEX))
    noise(); decals(); pane()
    manifest({k: [TEX[k][1], *texs[k]] for k in TEX}, skies)
    print(json.dumps(skies))
