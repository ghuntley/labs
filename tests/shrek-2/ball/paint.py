"""Painted textures for act 3. Run with system python (numpy, pillow): python3 tests/shrek-2/ball/paint.py [name...]
Writes PNGs to /tmp/bal-tex for the Blender builders, and shared WebP files to assets/ball/tex.
Fonts (OFL) are fetched from the google/fonts repository into /tmp/ttf."""
import os, sys, math, random, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = '/tmp/bal-tex'; os.makedirs(OUT, exist_ok=True)
GAME = os.path.abspath(os.path.join(HERE, '../../../games/shrek-2'))
SHARED = os.path.join(GAME, 'assets/ball/tex'); os.makedirs(SHARED, exist_ok=True)
FONTS = {'deco': 'ofl/cinzeldecorative/CinzelDecorative-Bold.ttf', 'fell': 'ofl/imfellenglishsc/IMFeENsc28P.ttf', 'hand': 'ofl/almendra/Almendra-Bold.ttf',
         'fat': 'ofl/caprasimo/Caprasimo-Regular.ttf', 'black': 'ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf'}
TAU = math.tau


def font(k, size):
    os.makedirs('/tmp/ttf', exist_ok=True); p = '/tmp/ttf/' + os.path.basename(FONTS[k])
    if not os.path.exists(p):
        urllib.request.urlretrieve('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[k], p)
    return ImageFont.truetype(p, int(size))


def C(h, a=255):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


def arr(h):
    return np.array(C(h)[:3], np.float32) / 255


def noise(w, h, cells=8, seed=0, octaves=4, tile=True):
    rng = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        n = cells * 2 ** o
        g = rng.random((n, n)).astype(np.float32)
        if tile:
            g = np.pad(g, ((0, 1), (0, 1)), mode='wrap')
            ys = np.linspace(0, n, h, endpoint=False); xs = np.linspace(0, n, w, endpoint=False)
        else:
            ys = np.linspace(0, n - 1.001, h); xs = np.linspace(0, n - 1.001, w)
        y0 = ys.astype(int); x0 = xs.astype(int); fy = (ys - y0)[:, None]; fx = (xs - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy); tot += amp; amp *= 0.5
    return out / tot


def lib(name, size):
    im = Image.open(os.path.join(GAME, 'assets/gfx/tex', name + '.webp')).convert('RGB')
    return np.asarray(im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS), np.float32) / 255


def tiled(name, w, h, reps):
    t = lib(name, max(8, w // reps)); return np.tile(t, (h // t.shape[0] + 1, w // t.shape[1] + 1, 1))[:h, :w]


def img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def save(name, im):
    (im if isinstance(im, Image.Image) else img(im)).save(f'{OUT}/{name}.png')


def text_c(d, xy, s, f, fill, **kw):
    d.text(xy, s, font=f, fill=fill, anchor='mm', **kw)


def fit(k, s, width, size):
    f = font(k, size)
    while f.getlength(s) > width and size > 8:
        size *= 0.95; f = font(k, size)
    return f


def mask_of(size, fn, ss=1):
    m = Image.new('L', (size[0] * ss, size[1] * ss), 0); fn(ImageDraw.Draw(m), ss)
    return np.asarray(m.resize(size, Image.LANCZOS) if ss > 1 else m, np.float32) / 255


def blur(a, r):
    return np.asarray(img(a).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


# ------------------------------------------------------------------ dance floor
def medallion():
    """Inlay masks for the crest in the middle of the dance floor, read by view/paving.js.
    R: the shield. G: the device on it (keep, towers, river). B: the sun's rays. Each is softened so the
    shader can find its edge. The square spans 8 m, its top toward the palace."""
    S = 1024; k = 2; N = S * k; c = N / 2; u = N / 8.0
    P = lambda x, y: (c + x * u, c - y * u)

    def layer(fn, soft=5):
        m = Image.new('L', (N, N), 0); fn(ImageDraw.Draw(m))
        return m.resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(soft))

    def shield(d, s=1.0, fill=255):
        w, top, mid, tip = 2.75 * s, 2.55 * s, 0.5 * s, -3.45 * s
        side = []
        for i in range(41):
            t = i / 40
            side.append((w * (1 - t ** 2.2) ** 0.85, mid + (tip - mid) * t))
        crown = [(w * (1 - 2 * i / 20), top + 0.12 * s * math.cos((i / 20 - 0.5) * math.pi)) for i in range(21)]
        d.polygon([P(x, y) for x, y in crown + [(-x, y) for x, y in side] + side[::-1]], fill=fill)

    def tower(d, x, w, y0, y1, merlons=3):
        d.rectangle([*P(x - w / 2, y1), *P(x + w / 2, y0)], fill=255)
        cw = w * 1.22; d.rectangle([*P(x - cw / 2, y1 + 0.16), *P(x + cw / 2, y1 - 0.04)], fill=255)
        mw = cw / (merlons * 2 - 1)
        for i in range(merlons):
            x0 = x - cw / 2 + i * 2 * mw; d.rectangle([*P(x0, y1 + 0.34), *P(x0 + mw, y1 + 0.1)], fill=255)

    def arch(d, x, w, y0, y1, fill=0):
        d.rectangle([*P(x - w / 2, y1 - w / 2), *P(x + w / 2, y0)], fill=fill)
        d.ellipse([*P(x - w / 2, y1), *P(x + w / 2, y1 - w)], fill=fill)

    def device(d):
        y0 = -1.25
        tower(d, 0, 2.3, y0, -0.45, 7)
        tower(d, 0, 0.78, y0, 0.85, 3)
        for q in (-1, 1):
            tower(d, q * 0.85, 0.5, y0, 0.2, 3); tower(d, q * 1.45, 0.42, y0, -0.6, 3)
            arch(d, q * 0.85, 0.13, -0.35, -0.05)
        arch(d, 0, 0.62, y0 - 0.1, -0.55); arch(d, 0, 0.16, 0.2, 0.58)
        for j, (yy, th) in enumerate(((-1.75, 0.17), (-2.3, 0.13))):
            xs = np.linspace(-3, 3, 80); wave = lambda x: yy + 0.1 * math.sin(x * 2.6 + j * 0.8)
            d.polygon([P(x, wave(x) + th) for x in xs] + [P(x, wave(x) - th) for x in xs[::-1]], fill=255)

    def rays(d):
        ox, oy = 0, -0.9
        # broad wedges fanning out behind the keep
        for i in range(6):
            a = math.radians(15 + i * 30); h = math.radians(7.5)
            d.polygon([P(ox, oy), P(ox + math.cos(a - h) * 6, oy + math.sin(a - h) * 6), P(ox + math.cos(a + h) * 6, oy + math.sin(a + h) * 6)], fill=255)

    inner = layer(lambda d: shield(d, 0.9), 0)
    R_ = layer(shield); G_ = ImageChops.multiply(layer(device, 0), inner).filter(ImageFilter.GaussianBlur(5))
    B_ = ImageChops.multiply(layer(rays, 0), inner).filter(ImageFilter.GaussianBlur(5))
    Image.merge('RGB', (R_, G_, B_)).save(os.path.join(SHARED, 'crest.webp'), quality=90)


# ------------------------------------------------------------------ clock
def clock():
    S = 1024; c = S / 2
    y, x = np.mgrid[0:S, 0:S].astype(np.float32); r = np.hypot(x - c, y - c) / c
    base = arr('#e8c48c')[None, None] * (1.05 - 0.35 * r[..., None] ** 2) * (0.94 + 0.12 * noise(S, S, 8, 2)[..., None])
    im = img(base).convert('RGBA'); d = ImageDraw.Draw(im); ink = C('#2a1c14'); g = C('#9a6a28')
    for rr, w, k in ((0.97, 14, ink), (0.90, 5, ink), (0.60, 6, g), (0.57, 2, g)):
        d.ellipse([c - rr * c, c - rr * c, c + rr * c, c + rr * c], outline=k, width=w)
    for i in range(60):
        an = i / 60 * TAU; r0 = 0.86 if i % 5 == 0 else 0.90; w = 12 if i % 5 == 0 else 4
        d.line([c + math.sin(an) * r0 * c, c - math.cos(an) * r0 * c, c + math.sin(an) * 0.96 * c, c - math.cos(an) * 0.96 * c], fill=ink, width=w)
    nums = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']; f = font('deco', 84)
    for i, n in enumerate(nums):
        t = Image.new('RGBA', (300, 140)); text_c(ImageDraw.Draw(t), (150, 70), n, f, ink)
        t = t.rotate(-i * 30, resample=Image.BICUBIC, expand=True); an = i / 12 * TAU
        px, py = c + math.sin(an) * 0.74 * c, c - math.cos(an) * 0.74 * c
        im.alpha_composite(t, (int(px - t.width / 2), int(py - t.height / 2)))
    for i in range(16):
        an = i / 16 * TAU; L = 0.5 if i % 2 == 0 else 0.34
        pts = [(c + math.sin(an - 0.2) * 0.1 * c, c - math.cos(an - 0.2) * 0.1 * c), (c + math.sin(an) * L * c, c - math.cos(an) * L * c), (c + math.sin(an + 0.2) * 0.1 * c, c - math.cos(an + 0.2) * 0.1 * c)]
        d.polygon(pts, fill=C('#c89a50', 255) if i % 2 == 0 else C('#d8b478'))
    d.ellipse([c - 50, c - 50, c + 50, c + 50], fill=g)
    save('clock', im.convert('RGB'))


# ------------------------------------------------------------------ banner
def banner():
    W, H = 2048, 256
    weave = tiled('velvet', W, H, 16).mean(2); weave = weave / weave.mean()
    base = arr('#7a1420')[None, None] * (weave[..., None] * 0.6 + 0.4) * (0.85 + 0.3 * noise(W, H, 16, 1)[..., None])
    im = img(base).convert('RGBA'); d = ImageDraw.Draw(im); g = C('#e8b850')
    d.rectangle([10, 14, W - 10, H - 14], outline=g, width=8); d.rectangle([28, 32, W - 28, H - 32], outline=g, width=3)
    s = 'Congratulations Newlyweds'; f = fit('deco', s, W - 360, 130)
    text_c(d, (W / 2 + 4, H / 2 + 6), s, f, C('#2a0608')); text_c(d, (W / 2, H / 2), s, f, g)
    for sx in (110, W - 110):
        heart(d, sx, H / 2, 46, g)
    save('banner', im.convert('RGB'))


def heart(d, x, y, s, fill):
    pts = []
    for i in range(60):
        t = i / 60 * TAU
        pts.append((x + s * 16 * math.sin(t) ** 3 / 16, y - s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16))
    d.polygon(pts, fill=fill)


# ------------------------------------------------------------------ painted backdrop
def strokes(im, n=4000, seed=1, L=18, w=5, amt=0.25):
    """Break a smooth image into painterly dabs."""
    rng = random.Random(seed); src = im.convert('RGB'); out = src.copy(); d = ImageDraw.Draw(out, 'RGBA')
    W, H = src.size; px = src.load()
    for _ in range(n):
        x, y = rng.randrange(W), rng.randrange(H); c = px[x, y]; k = rng.uniform(0.9, 1.1)
        c = tuple(min(255, int(v * k)) for v in c) + (int(255 * amt),)
        an = rng.uniform(-0.5, 0.5); l = L * rng.uniform(0.5, 1.5)
        d.line([x, y, x + math.cos(an) * l, y + math.sin(an) * l], fill=c, width=w)
    return out


def backdrop():
    W, H = 1536, 1024
    y = np.linspace(0, 1, H)[:, None, None]; x = np.linspace(0, 1, W)[None, :, None]
    stops = [(0, '#3a2c6a'), (0.3, '#7a4a8a'), (0.52, '#d0708a'), (0.66, '#f4a070'), (0.75, '#ffd090')]
    col = np.zeros((H, W, 3), np.float32)
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        t = np.clip((y - a) / (b - a), 0, 1); m = ((y >= a) & (y <= b + (1 if b == stops[-1][0] else 0)))
        col = np.where(m, arr(ca) * (1 - t) + arr(cb) * t, col)
    col = np.broadcast_to(col, (H, W, 3)).copy()
    sun = np.exp(-(((x - 0.42) * 1.5) ** 2 + (y - 0.68) ** 2) * 9)
    col += sun * arr('#ffb070') * 0.5
    cl = noise(W, H // 4, 5, 11, 5); cl = np.asarray(img(cl).resize((W, H), Image.BICUBIC), np.float32)[..., None] / 255
    cm = np.clip((cl - 0.5) * 4, 0, 1) * np.clip(1.2 - y * 1.6, 0, 1)
    col = col * (1 - cm * 0.7) + cm * 0.7 * (arr('#ff9a90') * (0.5 + y) + arr('#402050'))
    im = img(col).convert('RGBA'); d = ImageDraw.Draw(im, 'RGBA')
    rng = random.Random(5)

    def hills(base, amp, f, ph, c):
        pts = [(0, H)] + [(i, H * (base + amp * math.sin(i / W * f + ph) + amp * 0.4 * math.sin(i / W * f * 2.7 + ph * 2))) for i in range(0, W + 16, 16)] + [(W, H)]
        d.polygon(pts, fill=C(c))
    hills(0.66, 0.04, 7, 1, '#8a6a90'); hills(0.71, 0.05, 5, 3, '#5e6a78'); hills(0.78, 0.05, 4, 5, '#4a6a58')
    # lake
    d.polygon([(0, H * 0.80), (W, H * 0.79), (W, H * 0.9), (0, H * 0.92)], fill=C('#c88a90'))
    for _ in range(160):
        yy = rng.uniform(0.8, 0.9) * H; xx = rng.gauss(0.42, 0.12) * W; l = rng.uniform(10, 70)
        d.line([xx, yy, xx + l, yy], fill=C('#ffd8a0', 150), width=3)
    # hill with a temple
    d.ellipse([W * 0.52, H * 0.70, W * 1.1, H * 1.1], fill=C('#3e5a44'))
    tx, ty = W * 0.72, H * 0.715; s = 150; st = C('#e8c8b0'); sh = C('#a07a80')
    d.rectangle([tx - s * 0.62, ty - 14, tx + s * 0.62, ty + 10], fill=sh); d.rectangle([tx - s * 0.55, ty - 26, tx + s * 0.55, ty - 12], fill=st)
    for i in range(6):
        cx = tx - s * 0.45 + i * s * 0.18; d.rectangle([cx - 7, ty - s * 0.95, cx + 7, ty - 24], fill=st); d.rectangle([cx + 2, ty - s * 0.95, cx + 7, ty - 24], fill=sh)
    d.rectangle([tx - s * 0.56, ty - s * 1.08, tx + s * 0.56, ty - s * 0.93], fill=st)
    d.pieslice([tx - s * 0.52, ty - s * 1.5, tx + s * 0.52, ty - s * 0.62], 180, 360, fill=st)
    d.pieslice([tx - s * 0.1, ty - s * 1.42, tx + s * 0.52, ty - s * 0.7], 270, 360, fill=sh)
    d.ellipse([tx - 9, ty - s * 1.6, tx + 9, ty - s * 1.47], fill=C('#f0c060'))
    hills(0.9, 0.04, 6, 2, '#2e4a34')

    def tree(x0, y0, h, c1, c2):
        d.polygon([(x0 - h * 0.04, y0), (x0 + h * 0.04, y0), (x0 + h * 0.02, y0 - h * 0.6), (x0 - h * 0.02, y0 - h * 0.6)], fill=C('#3a2a28'))
        for _ in range(70):
            a = rng.uniform(0, TAU); rr = rng.random() ** 0.6 * h * 0.3; px, py = x0 + math.cos(a) * rr, y0 - h * 0.72 + math.sin(a) * rr * 0.9; q = h * rng.uniform(0.05, 0.1)
            d.ellipse([px - q, py - q, px + q, py + q], fill=C(c2 if (py < y0 - h * 0.8 and rng.random() < 0.6) else c1))
    for tx_, h in ((0.08, 620), (0.2, 380), (0.93, 640), (0.86, 300), (0.3, 160), (0.56, 130)):
        tree(W * tx_, H * (0.98 if h > 300 else 0.86), h, '#26382e', '#5a6a48')
    for _ in range(500):
        px, py = rng.uniform(0, W), rng.uniform(0.9, 1) * H; q = rng.uniform(2, 6)
        d.ellipse([px - q, py - q, px + q, py + q], fill=C(rng.choice(['#e88aa0', '#f0d080', '#f0e8e0', '#c06080'])))
    im = strokes(im.filter(ImageFilter.GaussianBlur(1.5)), 9000, 3, 22, 6, 0.35)
    save('backdrop', im)


# ------------------------------------------------------------------ foliage atlas
def leaf(d, x, y, L, W, an, c, vein=None):
    ca, sa = math.cos(an), math.sin(an); pts = []
    for i in range(9):
        t = i / 8; w = math.sin(t * math.pi) ** 0.8 * W; pts.append((x + ca * L * t - sa * w, y + sa * L * t + ca * w))
    for i in range(7, 0, -1):
        t = i / 8; w = -math.sin(t * math.pi) ** 0.8 * W; pts.append((x + ca * L * t - sa * w, y + sa * L * t + ca * w))
    d.polygon(pts, fill=c)
    if vein:
        d.line([x, y, x + ca * L * 0.9, y + sa * L * 0.9], fill=vein, width=2)


def foliage():
    """2x2 atlas: broadleaf cluster, small-leaf cluster, blossom cluster, needles. Near-neutral so vertex colour tints it."""
    S = 512; A = Image.new('RGBA', (S * 2, S * 2), (150, 160, 130, 0))
    for k in range(4):
        rng = random.Random(20 + k); im = Image.new('RGBA', (S * 2, S * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = S
        g = lambda v, hue=0: (int(255 * min(1, v * (0.86 + hue))), int(255 * min(1, v)), int(255 * min(1, v * 0.72)), 255)
        if k < 3:
            tips = []
            for b in range(11):
                an = b / 11 * TAU + rng.uniform(-0.3, 0.3); L = S * rng.uniform(0.5, 0.78)
                x, y = c, c
                for st in range(6):
                    an += rng.uniform(-0.25, 0.25); nx, ny = x + math.cos(an) * L / 6, y + math.sin(an) * L / 6
                    d.line([x, y, nx, ny], fill=(90, 75, 60, 255), width=max(2, 9 - st)); x, y = nx, ny; tips.append((x, y, an))
            n = [420, 800, 380][k]
            for i in range(n):
                tx, ty, an = rng.choice(tips); x, y = tx + rng.gauss(0, 70), ty + rng.gauss(0, 70)
                if math.hypot(x - c, y - c) > S * 0.86: continue
                v = 0.5 + 0.5 * (i / n) * rng.uniform(0.75, 1.15); L = [78, 50, 70][k] * rng.uniform(0.7, 1.25)
                leaf(d, x, y, L, L * 0.3, an + rng.uniform(-1.2, 1.2), g(v, rng.uniform(-0.08, 0.12)), g(v * 0.8))
            if k == 2:
                for i in range(70):
                    tx, ty, an = rng.choice(tips); x, y = tx + rng.gauss(0, 60), ty + rng.gauss(0, 60); q = rng.uniform(20, 34)
                    for p in range(5):
                        pa = p / 5 * TAU; d.ellipse([x + math.cos(pa) * q * 0.6 - q * 0.5, y + math.sin(pa) * q * 0.6 - q * 0.5, x + math.cos(pa) * q * 0.6 + q * 0.5, y + math.sin(pa) * q * 0.6 + q * 0.5], fill=(255, 170, 190, 255))
                    d.ellipse([x - q * 0.3, y - q * 0.3, x + q * 0.3, y + q * 0.3], fill=(250, 200, 90, 255))
        else:
            for b in range(9):
                an = -math.pi / 2 + (b - 4) * 0.26; x0, y0 = c, S * 1.95; L = S * (1.8 - abs(b - 4) * 0.22)
                d.line([x0, y0, x0 + math.cos(an) * L, y0 + math.sin(an) * L], fill=(80, 65, 50, 255), width=10)
                for i in range(160):
                    t = rng.random(); x, y = x0 + math.cos(an) * L * t, y0 + math.sin(an) * L * t; s = rng.choice([-1, 1]) * rng.uniform(0.4, 1.0); l = 120 * (1 - t * 0.6)
                    d.line([x, y, x + math.cos(an + s) * l, y + math.sin(an + s) * l], fill=g(rng.uniform(0.5, 1.0), -0.1), width=10)
        im = im.resize((S, S), Image.LANCZOS)
        a = np.asarray(im, np.float32) / 255; al = a[..., 3:]; mean = (a[..., :3] * al).sum((0, 1)) / max(al.sum(), 1)
        a[..., :3] = np.where(al > 0.05, a[..., :3], mean)
        A.paste(img(a), ((k % 2) * S, (k // 2) * S))
    A.save(os.path.join(SHARED, 'foliage.webp'), quality=85)


# ------------------------------------------------------------------ lit windows
def window():
    W, H = 256, 512
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); yy /= H; xx /= W
    glow = np.exp(-(((xx - 0.5) * 1.6) ** 2 + ((yy - 0.6) * 1.4) ** 2) * 2.2)
    col = arr('#c86a28') * (0.45 + glow[..., None]) + arr('#ffd890') * glow[..., None] ** 2 * 0.8
    # curtains at the sides
    cur = np.clip(1 - np.minimum(xx, 1 - xx) / (0.22 - 0.1 * np.sin(yy * 3)), 0, 1)
    folds = 0.75 + 0.25 * np.sin(xx * 70)
    col = col * (1 - cur[..., None] * 0.75) + cur[..., None] * arr('#802020') * folds[..., None] * 0.6
    # leading
    u = (xx * 5 + yy * 8); v = (xx * 5 - yy * 8)
    lead = np.minimum(np.abs(u - np.round(u)), np.abs(v - np.round(v)))
    pane = (np.sin(np.floor(u) * 12.9 + np.floor(v) * 78.2) * 437.5) % 1
    col *= (0.85 + 0.3 * pane[..., None]); col *= np.clip(lead * 14, 0.15, 1)[..., None]
    save('window', col)


# ------------------------------------------------------------------ signs and pictures
def sign(name, W, H, bg, fg, lines, k='deco', border=True, wood=True, emblem=None, foot=0):
    t = tiled('wood_dark' if wood else 'linen', W, H, max(1, W // 512)).mean(2); t = t / t.mean()
    base = arr(bg)[None, None] * (0.55 + 0.45 * t[..., None]) * (0.85 + 0.3 * noise(W, H, 6, len(name))[..., None])
    im = img(base).convert('RGBA'); d = ImageDraw.Draw(im)
    if border:
        m = int(min(W, H) * 0.06); d.rounded_rectangle([m, m, W - m, H - m], m, outline=C(fg), width=max(3, m // 3))
    top = 0
    if emblem:
        emblem(d, W, H); top = H * 0.42
    n = len(lines); avail = H - top - H * (0.2 + foot)
    for i, s in enumerate(lines):
        f = fit(k, s, W * 0.8, avail / n * 0.8); yy = top + H * 0.1 + avail * (i + 0.5) / n
        text_c(d, (W / 2 + 3, yy + 3), s, f, (0, 0, 0, 160)); text_c(d, (W / 2, yy), s, f, C(fg))
    save(name, im.convert('RGB'))


def muffin(d, W, H):
    x, y, s = W / 2, H * 0.3, H * 0.16
    d.polygon([(x - s * 0.8, y), (x + s * 0.8, y), (x + s * 0.55, y + s), (x - s * 0.55, y + s)], fill=C('#c89050'))
    for i in range(-2, 3):
        d.line([x + i * s * 0.3, y, x + i * s * 0.22, y + s], fill=C('#8a5a30'), width=4)
    d.pieslice([x - s, y - s * 0.9, x + s, y + s * 0.5], 180, 360, fill=C('#e0a860')); d.rectangle([x - s, y - s * 0.22, x + s, y + 4], fill=C('#e0a860'))
    for i in range(7):
        a = i * 2.4; d.ellipse([x + math.cos(a) * s * 0.5 - 6, y - s * 0.4 + math.sin(a) * s * 0.2 - 6, x + math.cos(a) * s * 0.5 + 6, y - s * 0.4 + math.sin(a) * s * 0.2 + 6], fill=C('#6a3020'))


def cup(d, W, H):
    x, y, s = W / 2, H * 0.32, H * 0.14
    d.ellipse([x + s * 0.5, y - s * 0.5, x + s * 1.4, y + s * 0.4], outline=C('#f4ecd8'), width=int(s * 0.2))
    d.pieslice([x - s, y - s * 1.8, x + s, y + s], 0, 180, fill=C('#f4ecd8')); d.rectangle([x - s, y - s * 0.6, x + s, y - s * 0.35], fill=C('#f4ecd8'))
    d.ellipse([x - s * 1.3, y + s * 0.95, x + s * 1.3, y + s * 1.25], fill=C('#f4ecd8'))
    for i in (-1, 0, 1):
        pts = [(x + i * s * 0.45 + math.sin(t / 3) * s * 0.12, y - s * 0.8 - t * s * 0.07) for t in range(12)]; d.line(pts, fill=C('#f4ecd8'), width=int(s * 0.1))


def aged(im, seed=1, vig=0.5):
    im = strokes(im.convert('RGB').filter(ImageFilter.GaussianBlur(1.6)), 6000, seed, 10, 4, 0.45)
    a = np.asarray(im, np.float32) / 255; H, W = a.shape[:2]
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); v = 1 - vig * (((x / W - 0.5) * 2) ** 2 + ((y / H - 0.5) * 2) ** 2) * 0.6
    return img(a * v[..., None] * np.array([1.04, 0.98, 0.86]) * (0.92 + 0.16 * noise(W, H, 8, seed)[..., None]))


def grad(W, H, c0, c1):
    y = np.linspace(0, 1, H)[:, None, None]
    return img(np.broadcast_to(arr(c0) * (1 - y) + arr(c1) * y, (H, W, 3)).copy()).convert('RGBA')


def cameo():
    """A flattering royal profile in the manner of a carved cameo."""
    W, H = 384, 512; im = grad(W, H, '#3a1420', '#1a0a10'); d = ImageDraw.Draw(im, 'RGBA'); cx, cy = W / 2, H / 2
    d.ellipse([40, 60, W - 40, H - 60], fill=C('#c8a050')); d.ellipse([54, 74, W - 54, H - 74], fill=C('#2c4a6a'))
    # heroic profile facing left
    prof = [(250, 400), (262, 330), (250, 290), (268, 240), (262, 180), (225, 140), (170, 138), (140, 165), (134, 200), (138, 212), (118, 245), (136, 252), (132, 262), (138, 268), (133, 276), (140, 284), (138, 302), (160, 312), (178, 312), (176, 345), (120, 380), (110, 420), (280, 420)]
    m = Image.new('L', (W, H), 0); md = ImageDraw.Draw(m); md.polygon(prof, fill=255)
    md.polygon([(140, 170), (128, 105), (160, 135), (172, 88), (195, 128), (222, 90), (228, 135), (268, 112), (256, 175)], fill=255)
    clip = Image.new('L', (W, H), 0); ImageDraw.Draw(clip).ellipse([54, 74, W - 54, H - 74], fill=255); m = ImageChops.multiply(m, clip).filter(ImageFilter.GaussianBlur(2))
    sh = m.filter(ImageFilter.GaussianBlur(8)); a = np.asarray(sh, np.float32) / 255; gy, gx = np.gradient(a)
    lit = np.clip(0.8 + (gx + gy) * 9, 0.4, 1.2)[..., None]
    base = np.asarray(im.convert('RGB'), np.float32) / 255; mm = np.asarray(m, np.float32)[..., None] / 255
    return aged(img(base * (1 - mm) + arr('#efe4cc') * lit * mm), 1)


def castle_scene(seed=2):
    W, H = 384, 512; rng = random.Random(seed); im = grad(W, H, '#4a6a9a', '#f0c890'); d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(14):
        x, y = rng.uniform(0, W), rng.uniform(40, 200); d.ellipse([x - 60, y - 14, x + 60, y + 14], fill=(255, 240, 220, 90))
    d.polygon([(0, 330), (90, 250), (170, 300), (260, 230), (384, 320), (384, 512), (0, 512)], fill=C('#7a80a0'))
    d.ellipse([-60, 300, 440, 600], fill=C('#5a7a40'))
    for x, w, h in ((130, 26, 90), (170, 34, 140), (215, 26, 110), (250, 20, 70), (100, 18, 60)):
        d.rectangle([x - w / 2, 330 - h, x + w / 2, 340], fill=C('#e8dcc8')); d.rectangle([x + w / 6, 330 - h, x + w / 2, 340], fill=C('#a89a98'))
        d.polygon([(x - w / 2 - 4, 330 - h), (x + w / 2 + 4, 330 - h), (x, 330 - h - w * 1.6)], fill=C('#3a4a8a'))
    d.rectangle([100, 290, 260, 345], fill=C('#d8ccb8'))
    d.polygon([(0, 400), (384, 380), (384, 512), (0, 512)], fill=C('#3e5a2c'))
    d.polygon([(180, 345), (200, 345), (260, 512), (150, 512)], fill=C('#c8b088'))
    for x in (30, 350, 320):
        for _ in range(30):
            px, py = x + rng.gauss(0, 22), 360 + rng.gauss(0, 40); d.ellipse([px - 16, py - 16, px + 16, py + 16], fill=C(rng.choice(['#2a4420', '#3e5a28', '#56702e'])))
    return aged(im, seed)


def still_life(seed=3):
    W, H = 384, 512; rng = random.Random(seed); im = grad(W, H, '#2a2018', '#120c08'); d = ImageDraw.Draw(im, 'RGBA')
    d.rectangle([0, 380, W, H], fill=C('#5a3a22')); d.rectangle([0, 380, W, 392], fill=C('#7a5434'))
    for _ in range(16):
        a = rng.uniform(-2.8, -0.3); d.line([192, 300, 192 + math.cos(a) * 120, 300 + math.sin(a) * 170], fill=C('#3a5a28'), width=5)
    for _ in range(26):
        a = rng.uniform(-2.9, -0.25); r = rng.uniform(60, 150); x, y = 192 + math.cos(a) * r * 0.8, 290 + math.sin(a) * r * 1.2; q = rng.uniform(16, 28)
        c = np.array(C(rng.choice(['#c03040', '#e8a0a0', '#f0e0c0', '#e0a040', '#a02050']))[:3])
        for k in range(5):
            f = 1 - k * 0.18; cc = tuple(int(min(255, v * (0.6 + k * 0.15))) for v in c) + (255,); d.ellipse([x - q * f - k * 2, y - q * f - k * 2, x + q * f - k * 2, y + q * f - k * 2], fill=cc)
    for k in range(8):
        f = 1 - k / 9; cc = (int(40 + k * 14), int(60 + k * 14), int(110 + k * 14), 255); d.ellipse([192 - 55 * f - k * 3, 330 - 60 * (0.6 + 0.4 * f), 192 + 55 * f - k * 3, 390], fill=cc)
    for x, c in ((90, (200, 60, 40)), (120, (220, 160, 50)), (290, (120, 150, 50))):
        for k in range(5):
            q = 22 - k * 4; d.ellipse([x - q - k * 2, 400 - q - k * 2, x + q - k * 2, 400 + q - k * 2], fill=tuple(int(min(255, v * (0.6 + k * 0.14))) for v in c) + (255,))
    return aged(im, seed)


def landscape(seed=3, W=384, H=512):
    y = np.linspace(0, 1, H)[:, None, None]
    col = np.broadcast_to(arr('#6a90b0') * (1 - y) + arr('#f0d8a8') * y, (H, W, 3)).copy()
    im = img(col).convert('RGBA'); d = ImageDraw.Draw(im, 'RGBA'); rng = random.Random(seed)
    for i, c in enumerate(['#8090a0', '#6a8050', '#4a6a30', '#2e4420']):
        b = H * (0.5 + i * 0.12); ph = rng.random() * 6
        d.polygon([(0, H)] + [(x, b + 30 * math.sin(x / 70 + ph)) for x in range(0, W + 10, 10)] + [(W, H)], fill=C(c))
    for _ in range(5):
        x = rng.uniform(20, W - 20); yy = rng.uniform(H * 0.6, H * 0.85); s = rng.uniform(30, 70)
        d.line([x, yy, x, yy - s], fill=C('#3a2a1a'), width=8)
        for _ in range(20):
            px, py = x + rng.gauss(0, s * 0.3), yy - s * 1.2 + rng.gauss(0, s * 0.3); d.ellipse([px - 18, py - 18, px + 18, py + 18], fill=C(rng.choice(['#3a5a28', '#5a7a30', '#2a4020'])))
    return aged(im, seed)


def gallery():
    """Atlas of four paintings, 2x2."""
    P = [cameo(), castle_scene(), still_life(), landscape()]
    A = Image.new('RGB', (768, 1024))
    for i, p in enumerate(P):
        A.paste(p, ((i % 2) * 384, (i // 2) * 512))
    save('gallery', A)


def tapestry():
    W, H = 512, 768
    im = landscape(8, W, H).convert('RGBA'); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W - 1, H - 1], outline=C('#6a1a20'), width=50); d.rectangle([50, 50, W - 50, H - 50], outline=C('#c8a050'), width=8); d.rectangle([14, 14, W - 14, H - 14], outline=C('#c8a050'), width=4)
    for i in range(0, W, 40):
        for yy in (32, H - 32):
            d.ellipse([i + 12, yy - 8, i + 28, yy + 8], fill=C('#c8a050'))
    a = np.asarray(im.convert('RGB'), np.float32) / 255
    y, x = np.mgrid[0:H, 0:W]; weave = 0.85 + 0.15 * ((x // 2 + y // 2) % 2)
    save('tapestry', a * weave[..., None] * np.array([0.85, 0.9, 0.95]))


def stripes(name, c1, c2, n=8):
    W = 512; x = np.arange(W)[None, :, None]; m = ((x * n // W) % 2).astype(np.float32)
    t = tiled('linen', W, W, 2).mean(2); t = (t / t.mean())[..., None]
    save(name, (arr(c1) * (1 - m) + arr(c2) * m) * (0.6 + 0.4 * t))


def crest():
    """Hanging royal banner."""
    W, H = 256, 768
    t = tiled('velvet', W, H, 2).mean(2); t = (t / t.mean())[..., None]
    im = img(arr('#2a3a7a')[None, None] * (0.6 + 0.4 * t)).convert('RGBA'); d = ImageDraw.Draw(im); g = C('#e0b048')
    d.rectangle([14, 0, 26, H], fill=g); d.rectangle([W - 26, 0, W - 14, H], fill=g)
    cx, cy = W / 2, 300
    d.polygon([(cx - 80, cy - 90), (cx + 80, cy - 90), (cx + 80, cy + 20), (cx, cy + 120), (cx - 80, cy + 20)], fill=g)
    d.polygon([(cx - 66, cy - 76), (cx + 66, cy - 76), (cx + 66, cy + 14), (cx, cy + 100), (cx - 66, cy + 14)], fill=C('#8a1a24'))
    d.polygon([(cx - 44, cy + 20), (cx - 50, cy - 36), (cx - 22, cy - 8), (cx, cy - 48), (cx + 22, cy - 8), (cx + 50, cy - 36), (cx + 44, cy + 20)], fill=g)
    d.rectangle([cx - 44, cy + 28, cx + 44, cy + 40], fill=g)
    for i in range(3):
        d.line([60, 480 + i * 40, cx, 520 + i * 40, W - 60, 480 + i * 40], fill=g, width=10)
    save('crest', im.convert('RGB'))


def keys():
    W, H = 1024, 128; im = Image.new('RGB', (W, H), (240, 236, 224)); d = ImageDraw.Draw(im); n = 52; w = W / n
    for i in range(n):
        d.line([i * w, 0, i * w, H], fill=(90, 86, 80), width=2)
    for i in range(n - 1):
        if i % 7 in (0, 1, 3, 4, 5):
            d.rectangle([(i + 1) * w - w * 0.3, 0, (i + 1) * w + w * 0.3, H * 0.62], fill=(18, 16, 16))
    save('keys', im)


def sack(name, label, c='#8a2a20'):
    W = H = 256; t = tiled('fabric', W, H, 1).mean(2); t = (t / t.mean())[..., None]
    im = img(arr('#c8b088')[None, None] * (0.4 + 0.6 * t)).convert('RGBA'); d = ImageDraw.Draw(im)
    d.ellipse([28, 48, 228, 208], outline=C(c), width=8); text_c(d, (128, 128), label, fit('fat', label, 160, 60), C(c))
    save(name, im.convert('RGB'))


def stores():
    """Atlas of store-room labels, 2x2."""
    A = Image.new('RGB', (1024, 512))
    for i, s in enumerate(['Flour', 'Butter', 'Spices', 'Sugar']):
        sign('_st', 512, 256, '#3e2a1c', '#f0d8a0', [s], 'hand'); A.paste(Image.open(f'{OUT}/_st.png'), ((i % 2) * 512, (i // 2) * 256))
    save('stores', A)


def all_signs():
    sign('sign_lane', 512, 512, '#4a4438', '#e0d6bc', ['Drury', 'Lane'], 'hand', border=False, foot=0.2)
    sign('sign_muffin', 768, 512, '#5a2e1c', '#f0d090', ['The Muffin Man'], 'hand', emblem=muffin)
    sign('sign_cafe', 512, 512, '#1e5a44', '#f4ecd8', ['Royal Roast'], 'fat', emblem=cup)
    sign('sign_stop', 1024, 192, '#e8e0c8', '#b01c1c', ['HALT  -  ROYAL KNIGHTS'], 'fat', border=False)
    sign('sign_jail', 768, 192, '#2a2a2e', '#c8c0b0', ['Royal Gaol'], 'black')
    sign('sign_tnt', 256, 256, '#8a6a40', '#a01810', ['BANG!'], 'fat', border=False)
    sign('sign_balloon', 1024, 256, '#f0ece0', '#1c2c6a', ['KNIGHTS PATROL'], 'fat', wood=False)
    sign('sign_wanted', 256, 320, '#d8c8a0', '#3a2a1a', ['WANTED', 'One Ogre', 'Reward'], 'fell', wood=False)
    sack('sack_flour', 'FLOUR', '#3a4a8a'); sack('sack_sugar', 'SUGAR', '#a02a40')
    stores()
    stripes('stripe_r', '#b02a2a', '#f0e6d0'); stripes('stripe_b', '#2a4a9a', '#f0e6d0'); stripes('stripe_g', '#2a7a4a', '#f0e6d0')


def proptex():
    # patrol balloon envelope: gores with a lettered band. u wraps once, v runs up the envelope.
    W, H = 2048, 1024; t = tiled('linen', W, H, 8).mean(2); t = (t / t.mean())[..., None]
    x = np.arange(W)[None, :, None]; y = np.arange(H)[:, None, None]
    gore = ((x * 16 // W) % 2).astype(np.float32); seam = np.clip(np.abs(((x * 16 / W) % 1) - 0.5) * 2, 0, 1) ** 30
    band = ((y > H * 0.22) & (y < H * 0.42)).astype(np.float32); cap = (y < H * 0.22).astype(np.float32)
    white, navy = arr('#e8e6e0'), arr('#26304a')
    col = white * (1 - gore) + navy * gore; col = col * (1 - np.maximum(band, cap)) + white * np.maximum(band, cap)
    im = img(col * (0.75 + 0.25 * t) * (1 - 0.3 * seam)).convert('RGBA'); d = ImageDraw.Draw(im)
    for k in range(3):
        cx = W * (k + 0.5) / 3; f = fit('fat', 'PATROL', W / 3 * 0.8, 150); text_c(d, (cx, H * 0.32), 'PATROL', f, C('#1c2440'))
    d.rectangle([0, H * 0.42, W, H * 0.44], fill=C('#c8a040')); d.rectangle([0, H * 0.21, W, H * 0.225], fill=C('#c8a040'))
    save('balloon', im.convert('RGB'))
    # round cafe sign
    S = 512; im = Image.new('RGBA', (S, S), C('#1e5a44')); d = ImageDraw.Draw(im)
    d.ellipse([8, 8, S - 8, S - 8], fill=C('#d8b060')); d.ellipse([30, 30, S - 30, S - 30], fill=C('#1e5a44')); d.ellipse([48, 48, S - 48, S - 48], outline=C('#f4ecd8'), width=6)
    cup(d, S, int(S * 1.05)); text_c(d, (S / 2, S * 0.62), 'Royal', fit('fat', 'Royal', 260, 84), C('#f4ecd8')); text_c(d, (S / 2, S * 0.75), 'Roast', fit('fat', 'Roast', 220, 76), C('#f4ecd8'))
    save('cafesign', im.convert('RGB'))
    # giant coffee cup: u wraps once
    W, H = 2048, 640; im = Image.new('RGBA', (W, H), C('#f2ece0')); d = ImageDraw.Draw(im)
    d.rectangle([0, 150, W, 500], fill=C('#1e5a44')); d.rectangle([0, 160, W, 172], fill=C('#d8b060')); d.rectangle([0, 478, W, 490], fill=C('#d8b060'))
    logo = Image.open(f'{OUT}/cafesign.png').convert('RGBA').resize((420, 420)); m = Image.new('L', (420, 420), 0); ImageDraw.Draw(m).ellipse([0, 0, 419, 419], fill=255)
    for k in range(1):
        cx = W // 2; d.ellipse([cx - 225, 100, cx + 225, 550], fill=C('#d8b060')); im.paste(logo, (cx - 210, 115), m)
    save('cupwrap', im.convert('RGB'))
    # the face in the magic mirror, as a height-lit mask
    W, H = 384, 512; y, x = np.mgrid[0:H, 0:W].astype(np.float32); x = (x / W - 0.5) * 2; y = (y / H - 0.5) * 2.6
    g2 = lambda cx, cy, sx, sy: np.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))
    wid = 0.52 - 0.16 * np.clip(y, 0, 1.2); face = np.clip(1 - (x / wid) ** 2 - (y / 0.95) ** 2, 0, 1)
    h = np.sqrt(face) * 0.8
    for s in (-1, 1):
        h = h - 0.35 * g2(s * 0.2, -0.12, 0.12, 0.08) + 0.18 * g2(s * 0.2, -0.12, 0.07, 0.035) + 0.15 * g2(s * 0.2, -0.27, 0.16, 0.05) + 0.1 * g2(s * 0.28, 0.12, 0.12, 0.12)
    h = h + 0.35 * g2(0, 0.02, 0.06, 0.22) + 0.15 * g2(0, 0.18, 0.09, 0.06) + 0.14 * g2(0, 0.42, 0.15, 0.04) + 0.12 * g2(0, 0.5, 0.12, 0.04) - 0.2 * g2(0, 0.46, 0.14, 0.015) + 0.1 * g2(0, 0.72, 0.15, 0.1)
    h = blur(np.clip(h / 1.3, 0, 1), 3); gy, gx = np.gradient(h)
    lit = np.clip(0.55 - gx * 40 - gy * 50, 0, 1.3) * np.clip(face * 4, 0, 1)
    mist = noise(W, H, 5, 9); bg = np.clip(1 - np.hypot(x, y / 1.3), 0, 1)
    col = arr('#101c2a') + arr('#2a5a6a') * (bg * mist * 1.6)[..., None] + arr('#b8e0d8') * lit[..., None]
    save('mirrorface', col)
    # gingham for the slingshot blanket
    S = 256; y, x = np.mgrid[0:S, 0:S]; a = ((x // 32) % 2) + ((y // 32) % 2); t = tiled('linen', S, S, 1).mean(2); t = (t / t.mean())[..., None]
    save('gingham', (arr('#f0e8d8') * (1 - a[..., None] / 2) + arr('#b02a2a') * (a[..., None] / 2)) * (0.6 + 0.4 * t))


JOBS = dict(medallion=medallion, clock=clock, banner=banner, backdrop=backdrop, foliage=foliage, window=window, gallery=gallery, tapestry=tapestry, crest=crest, keys=keys, signs=all_signs, proptex=proptex)
if __name__ == '__main__':
    for j in sys.argv[1:] or JOBS:
        JOBS[j](); print('painted', j)
