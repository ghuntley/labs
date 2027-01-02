"""Close-up surface detail for props, cut from CC0 Poly Haven scans, and a sheet of imperfections.
detail.webp: one 256px row per surface class (the order of CLASSES in bkit.py).
  left tile  = normal x, normal y, height
  right tile = tone, roughness variation, cavity
wear.webp: scratches, smudges, chipping. All channels are centred on mid grey where they vary a value."""
import io, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from textures import get, blur, OUT

N = 256
# class: (scan, share of the scan used, normal strength)
LAYERS = [
    ('plain', 'painted_plaster_wall', 0.5, 1.0),
    ('wood', 'rough_wood', 1.0, 1.0),
    ('stone', 'rock_boulder_dry', 0.5, 1.0),
    ('metal', 'green_metal_rust', 0.35, 0.8),
    ('cloth', 'hessian_230', 1.0, 1.0),
    ('leather', 'brown_leather', 1.0, 1.0),
    ('rust', 'rusty_metal_05', 0.5, 1.0),
    ('bark', 'bark_brown_02', 0.5, 1.0),
]


def tile(x):
    """Makes a crop repeat by cross-fading it with itself shifted half a tile."""
    n = x.shape[0]; r = 1 - np.abs(np.linspace(-1, 1, n)); w = np.clip(np.minimum(r[:, None], r[None, :]) * 3, 0, 1)
    if x.ndim == 3: w = w[..., None]
    y = np.roll(x, (n // 2, n // 2), (0, 1)); m = x.mean((0, 1))
    return m + ((x - m) * w + (y - m) * (1 - w)) / np.sqrt(w ** 2 + (1 - w) ** 2)


def norm(x, spread=0.18):
    x = x - blur(x, 0.12)
    return np.clip(0.5 + x / (x.std() + 1e-6) * spread, 0, 1)


def layer(asset, share, k):
    files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    def img(key):
        im = Image.open(io.BytesIO(get(files[key]['1k']['jpg']['url']))).convert('RGB')
        c = int(im.width * share); return np.asarray(im.crop((0, 0, c, c)).resize((N, N), Image.LANCZOS), np.float64) / 255
    dk = 'Diffuse' if 'Diffuse' in files else [q for q in files if q.lower().startswith(('diff', 'col'))][0]
    a = img(dk).mean(2); n = img('nor_gl') * 2 - 1
    arm = img('arm') if 'arm' in files else np.dstack([np.ones((N, N)), img('Rough')[..., 0], np.zeros((N, N))])
    h = img('Displacement')[..., 0] if 'Displacement' in files else arm[..., 0]
    s = n[..., :2] / np.maximum(n[..., 2:], 0.3)
    wrap = tile if share < 1 else (lambda x: x)
    s = wrap(s); s = s - s.mean((0, 1)); s = s / (s.std() + 1e-6) * 0.28 * k
    nn = np.dstack([s, np.ones((N, N))]); nn /= np.linalg.norm(nn, axis=2, keepdims=True)
    h = wrap(h); h = h - blur(h, 0.15); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)
    cav = np.clip(1 + np.minimum(0, h - blur(h, 0.03)) * 2.5, 0, 1)
    return np.hstack([np.dstack([nn[..., 0] * .5 + .5, nn[..., 1] * .5 + .5, h]), np.dstack([norm(wrap(a)), norm(wrap(arm[..., 1]), 0.2), cav])])


def fbm(seed, n, scales):
    r = np.random.default_rng(seed); out = np.zeros((n, n))
    for s, w in scales:
        x = blur(r.standard_normal((n, n)), s); out += x / x.std() * w
    return out / out.std()


def wear(n=512):
    R = random.Random(5)
    im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    def line(x, y, a, L, w, v, bend):
        pts = []
        for i in range(9):
            t = i / 8; b = a + bend * t; pts.append((x, y)); x += math.cos(b) * L / 8; y += math.sin(b) * L / 8
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=w)
    for _ in range(90): line(R.uniform(0, n), R.uniform(0, n), R.uniform(0, 6.3), R.uniform(15, 110), 1, R.randint(90, 255), R.uniform(-0.8, 0.8))
    for _ in range(14):  # scuffed clusters
        x, y, a = R.uniform(0, n), R.uniform(0, n), R.uniform(0, 6.3)
        for _ in range(8): line(x + R.gauss(0, 10), y + R.gauss(0, 10), a + R.gauss(0, 0.12), R.uniform(10, 45), 1, R.randint(60, 180), 0.1)
    scr = np.asarray(im.filter(ImageFilter.GaussianBlur(0.5)), np.float64) / 255
    smudge = np.clip(0.5 + fbm(1, n, [(0.04, 1), (0.015, 0.6), (0.004, 0.25)]) * 0.2, 0, 1)
    chip = np.clip(0.5 + fbm(2, n, [(0.012, 1), (0.005, 0.7), (0.002, 0.4)]) * 0.2, 0, 1)
    return np.dstack([np.clip(scr * 1.6, 0, 1), smudge, chip])


save = lambda x, f, q: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{f}', quality=q, method=6)
if __name__ == '__main__':
    save(np.vstack([layer(*l[1:]) for l in LAYERS]), 'detail.webp', 80)
    save(wear(), 'wear.webp', 85)
    print('detail:', ' '.join(l[0] for l in LAYERS))
