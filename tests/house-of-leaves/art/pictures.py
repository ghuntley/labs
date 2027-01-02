# Turns the frames from shoot.mjs into prints, paintings and camera feeds, and draws
# children's crayon pictures and sketches. Writes pictures.webp, which pack_props.py
# sets into the atlas.   python pictures.py /tmp/hol/shots
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from scipy.ndimage import uniform_filter, gaussian_filter
from kitlist import PICS, ATLAS
from pack import HERE

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/hol/shots'
rng = np.random.default_rng(7)


def load(k):
    _, _, w, h = PICS[k]
    return np.asarray(ImageOps.fit(Image.open(f'{SRC}/{k}.png').convert('RGB'), (w, h), Image.LANCZOS, centering=(0.5, 0.4)), np.float32) / 255


def grey(a): return a @ np.array([0.3, 0.59, 0.11], np.float32)
def levels(a): lo, hi = np.percentile(a, [1.5, 99]); return np.clip((a - lo) / max(hi - lo, 0.1), 0, 1)
def grain(a, k): n = rng.normal(0, k, a.shape[:2]).astype(np.float32); return a + (n[..., None] if a.ndim == 3 else n)


def vignette(a, k=0.35):
    h, w = a.shape[:2]; y, x = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]
    v = 1 - k * np.clip((x * x + y * y) * 0.6, 0, 1)
    return a * (v[..., None] if a.ndim == 3 else v)


def curve(a, k=0.5): return a + k * (a * a * (3 - 2 * a) - a)
def tone(g, lo, hi): return np.array(lo) + (np.array(hi) - np.array(lo)) * g[..., None]


def snapshot(k, i):
    a = load(k)
    if i % 3 == 2: return vignette(grain(tone(curve(levels(grey(a))), (0.1, 0.07, 0.05), (0.93, 0.85, 0.7)), 0.025))
    g = grey(a)[..., None]; a = curve(levels(g + (a - g) * 0.8), 0.6)
    return vignette(grain(a * [0.95, 0.9, 0.8] + [0.05, 0.04, 0.04], 0.02), 0.25)


def press(k): return vignette(grain(tone(curve(levels(grey(load(k))), 1.0), (0.05,) * 3, (0.9, 0.89, 0.86)), 0.045), 0.4)


def polaroid(k):
    a = load(k); g = grey(a)[..., None]; a = curve(levels(g + (a - g) * 0.6), 0.7)
    return vignette(grain(a * [0.85, 0.85, 0.75] + [0.08, 0.1, 0.12], 0.02), 0.45)


def feed(k):
    g = levels(grey(load(k))); g = gaussian_filter(g, (0.4, 1.2)) * 0.85 + 0.1
    g[::2] *= 0.82
    return vignette(grain(tone(g, (0.03, 0.05, 0.07), (0.75, 0.88, 1.0)), 0.05), 0.5)


def kuwahara(a, r=3):
    n = r + 1; g = grey(a); best = np.full(g.shape, 9.0); out = a.copy()
    m, v = uniform_filter(g, n), uniform_filter(g * g, n); var = v - m * m
    mean = np.stack([uniform_filter(a[..., c], n) for c in range(3)], -1)
    for dy in (-r // 2, r // 2):
        for dx in (-r // 2, r // 2):
            s = np.roll(var, (dy, dx), (0, 1)); sel = s < best
            best[sel] = s[sel]; out[sel] = np.roll(mean, (dy, dx), (0, 1))[sel]
    return out


def painting(k):
    a = kuwahara(kuwahara(load(k), 4), 3); g = grey(a)[..., None]
    a = curve(np.clip(levels(g + (a - g) * 1.1), 0, 1), 0.8) * [0.85, 0.72, 0.5] + [0.06, 0.04, 0.02]
    stroke = gaussian_filter(rng.normal(0, 1, g.shape[:2]), (0.8, 3.0)) * 0.12
    return vignette(a + stroke[..., None], 0.55)


def wobble(d, pts, col, w, R, j=2.5, n=2):
    for _ in range(n):
        q = []
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            for t in np.linspace(0, 1, 6): q.append((x0 + (x1 - x0) * t + R.uniform(-j, j), y0 + (y1 - y0) * t + R.uniform(-j, j)))
        d.line(q, fill=col, width=w, joint='curve')


def scribble(d, box, col, R, w=5, gap=7):
    x0, y0, x1, y1 = box; pts = []; y = y0; s = 0
    while y < y1: pts.append(((x1 if s else x0) + R.uniform(-4, 4), y)); y += gap / 2; s ^= 1
    d.line(pts, fill=col, width=w)


def crayon(i, W=384, H=320):
    R = random.Random(i * 31 + 5); im = Image.new('RGB', (W, H), (226, 220, 204)); d = ImageDraw.Draw(im)
    K, G, Y, B, Rd, Br = (28, 26, 30), (60, 140, 60), (235, 180, 40), (60, 100, 190), (190, 50, 40), (120, 75, 40)
    if i == 0:
        scribble(d, (0, 250, W, H), G, R); wobble(d, [(0, 250), (W, 245)], G, 6, R)
        wobble(d, [(90, 255), (90, 130), (290, 130), (290, 255)], Br, 6, R); wobble(d, [(70, 135), (190, 50), (310, 135), (70, 135)], Rd, 6, R)
        scribble(d, (150, 150, 230, 255), K, R, 8, 8); wobble(d, [(150, 255), (150, 150), (230, 150), (230, 255)], K, 6, R)
        d.ellipse((310, 20, 360, 70), fill=Y)
        for a in range(8): t = a * 0.785; wobble(d, [(335 + 32 * math.cos(t), 45 + 32 * math.sin(t)), (335 + 48 * math.cos(t), 45 + 48 * math.sin(t))], Y, 4, R, n=1)
    elif i == 3:  # a dragon
        wobble(d, [(60 + t * 9, 190 + 40 * math.sin(t * 0.3)) for t in range(28)], G, 34, R, 3, 1)
        d.ellipse((270, 110, 350, 180), fill=G); d.ellipse((315, 130, 330, 145), fill=K)
        wobble(d, [(345, 150), (380, 130), (365, 155), (382, 175), (345, 165)], Rd, 6, R)
        wobble(d, [(150, 170), (130, 60), (180, 100), (200, 50), (220, 170)], B, 6, R); scribble(d, (0, 280, W, H), Br, R)
    elif i == 1:  # a wolf
        d.ellipse((90, 110, 270, 210), fill=K); d.ellipse((230, 70, 320, 160), fill=K); d.polygon([(300, 100), (360, 125), (300, 145)], fill=K)
        d.polygon([(240, 90), (250, 40), (270, 80)], fill=K); d.polygon([(275, 80), (295, 38), (300, 85)], fill=K)
        for x in (110, 140, 220, 250): wobble(d, [(x, 190), (x + R.uniform(-10, 10), 270)], K, 12, R)
        wobble(d, [(100, 140), (40, 110)], K, 12, R); d.ellipse((285, 100, 298, 112), fill=Y); scribble(d, (0, 275, W, H), G, R)
    elif i == 2:  # a spiral
        wobble(d, [(192 + (8 + t * 5) * math.cos(t), 160 + (8 + t * 5) * math.sin(t)) for t in np.linspace(0, 26, 160)], K, 7, R, 1.5)
        for a in range(30): t = a * 0.8 + 6; r = 8 + t * 5; wobble(d, [(192 + r * math.cos(t), 160 + r * math.sin(t)), (192 + (r + 25) * math.cos(t), 160 + (r + 25) * math.sin(t))], K, 3, R, 1, 1)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
    tooth = gaussian_filter(rng.random((H, W)), 0.7); tooth = np.clip((tooth - 0.5) * 6 + 0.75, 0.3, 1)[..., None]
    return a * tooth + np.array([0.88, 0.86, 0.8]) * (1 - tooth)


def sketch(i, W=512, H=320):
    R = random.Random(i * 17 + 3); paper = (214, 206, 186) if i != 3 else (200, 196, 186); im = Image.new('RGB', (W, H), paper); d = ImageDraw.Draw(im); K = (50, 48, 52)
    if i == 0:  # floor plans over one another
        for c in (K, (120, 50, 40), (50, 70, 120)):
            x, y = R.randint(60, 140), R.randint(40, 90); w, h = R.randint(220, 320), R.randint(140, 200)
            wobble(d, [(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)], c, 3, R, 1.2, 1)
            for _ in range(3):
                u = x + R.randint(40, w - 40); v = y + R.randint(30, h - 30)
                wobble(d, [(u, y), (u, v)], c, 2, R, 1, 1); wobble(d, [(u, v), (x + w, v)], c, 2, R, 1, 1)
    elif i == 1:  # a corridor falling into a spiral
        for c in ((0, 0), (W, 0), (0, H), (W, H)): wobble(d, [c, (W / 2 + (c[0] - W / 2) * 0.3, H / 2 + (c[1] - H / 2) * 0.3)], K, 3, R, 1.5)
        for s in (0.3, 0.45, 0.65, 0.85):
            a, b = W / 2 * s, H / 2 * s; wobble(d, [(W / 2 - a, H / 2 - b), (W / 2 + a, H / 2 - b), (W / 2 + a, H / 2 + b), (W / 2 - a, H / 2 + b), (W / 2 - a, H / 2 - b)], K, 2, R, 1.5, 1)
        d.rectangle((W / 2 - 75, H / 2 - 47, W / 2 + 75, H / 2 + 47), fill=(35, 33, 36))
        d.line([(W / 2 + t * 2.2 * math.cos(t), H / 2 + t * 1.6 * math.sin(t)) for t in np.linspace(0, 28, 200)], fill=(150, 145, 135), width=2)
    elif i == 2:  # handwriting
        for y in range(30, H - 20, 22):
            x = 30 + R.randint(0, 30)
            while x < W - 60:
                n = R.randint(20, 70); d.line([(x + t + 3 * math.cos(t * 0.9), y - abs(math.sin(t * 0.45 + y)) * (11 if (t // 7 + y) % 4 == 0 else 6)) for t in range(0, n, 2)], fill=(40, 45, 90), width=2); x += n + 14
    else:  # a collage
        for _ in range(16):
            x, y, w, h = R.randint(-20, W - 60), R.randint(-20, H - 40), R.randint(60, 160), R.randint(40, 110)
            d.rectangle((x, y, x + w, y + h), fill=R.choice([(180, 160, 120), (150, 60, 50), (70, 90, 120), (220, 215, 200), (90, 110, 80), (200, 160, 60)]), outline=(60, 55, 50))
            for v in range(y + 10, y + h - 6, 9): d.line((x + 8, v, x + R.randint(20, w - 8), v), fill=(50, 48, 45), width=2)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
    return vignette(grain(a, 0.02), 0.2)


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


sheet = Image.new('RGB', (ATLAS, 704), (40, 36, 32))
for k, (x, y, w, h) in PICS.items():
    i = int(k[1:])
    a = {'p': lambda: snapshot(k, i), 'n': lambda: press(k), 'h': lambda: polaroid(k), 'c': lambda: feed(k), 'l': lambda: painting(k), 'd': lambda: crayon(i), 's': lambda: sketch(i)}[k[0]]()
    sheet.paste(img(a).resize((w, h), Image.LANCZOS), (x, y))
sheet.save(os.path.join(HERE, 'pictures.webp'), quality=80, method=6)
