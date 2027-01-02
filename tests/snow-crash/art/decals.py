"""Paints the decal atlas: stains, cracks, leaks, posters, tags and markings.
4x4 cells of 256 px; games/snow-crash/js/gfx/decals.js names them in the same order."""
import os, math
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from textures import fbm, OUT

S = 256
rng = np.random.default_rng(5)
y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1
R = np.hypot(x, y)


def noise(seed, beta=2.2, lo=2): return fbm(S, seed, beta, lo).astype(np.float32)
def sm(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def edge(a): return a * sm(1, .8, np.maximum(abs(x), abs(y)))
def layer(col, a):
    col = np.broadcast_to(np.float32(col), (S, S, 3)) if np.ndim(col) == 1 else col
    return np.dstack([col, np.clip(a, 0, 1)]).astype(np.float32)
def canvas(): im = Image.new('RGBA', (S * 2, S * 2), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def arr(im): return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
def font(n):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default(n)


def over(a, b):
    al = b[..., 3:] + a[..., 3:] * (1 - b[..., 3:])
    c = (b[..., :3] * b[..., 3:] + a[..., :3] * a[..., 3:] * (1 - b[..., 3:])) / np.maximum(al, 1e-4)
    return np.dstack([c, al])


def worn(a, seed, k=.5):
    n = noise(seed, 2.2, 4); a = a.copy(); a[..., 3] *= .25 + .75 * sm(-3 + k * 2, -2 + k * 2, n); a[..., :3] *= (.85 + .1 * noise(seed + 1))[..., None]; return a


def oil():
    n = noise(1, 4.5, 1); m = sm(.8, .45, R + n * .12)
    for _ in range(14):
        a, d, r = rng.uniform(0, 6.3), rng.uniform(.5, .85), rng.uniform(.02, .07)
        m = np.maximum(m, sm(r, r * .5, np.hypot(x - math.cos(a) * d, y - math.sin(a) * d)))
    return layer([.02, .02, .025], edge(m * (.6 + .1 * noise(2, 3.5, 3))))


def crack(seed=3, col=(.03, .03, .03)):
    im, d = canvas(); r = np.random.default_rng(seed)
    def walk(px, py, a, n, w):
        for i in range(n):
            a += r.normal(0, .3); L = r.uniform(8, 22); qx, qy = px + math.cos(a) * L, py + math.sin(a) * L
            d.line([px, py, qx, qy], fill=(255, 255, 255, 255), width=max(1, int(w * (1 - i / n)) + 1)); px, py = qx, qy
            if r.random() < .16 and n > 6: walk(px, py, a + r.choice([-1, 1]) * r.uniform(.5, 1.2), n // 2, w * .6)
    for k in range(4): walk(256, 256, k * 1.57 + r.uniform(-.5, .5), 13, 7)
    return layer(col, edge(arr(im.filter(ImageFilter.GaussianBlur(.8)))[..., 3]) * .85)


def stain():
    n = noise(4, 4.5, 1); m = sm(.8, .3, R + n * .15); ring = sm(.1, 0, abs(R + n * .15 - .6))
    return layer([.12, .09, .06], edge(m * .35 + ring * .25))


def scorch():
    a = np.arctan2(y, x); rays = .5 + .5 * np.sin(a * 13 + noise(6) * 2)
    return layer([.02, .018, .016], edge(sm(.95, .2, R + noise(7) * .15 - rays * .15) * .9))


def manhole():
    im, d = canvas(); c = 256
    d.ellipse([40, 40, 472, 472], fill=(34, 33, 32, 255)); d.ellipse([62, 62, 450, 450], fill=(52, 50, 48, 255))
    for i in range(90, 430, 34):
        for j in range(90, 430, 34):
            if math.hypot(i - c, j - c) < 170: d.rectangle([i - 9, j - 9, i + 9, j + 9], fill=(30, 29, 28, 255))
    d.ellipse([200, 200, 312, 312], fill=(48, 46, 44, 255), outline=(30, 30, 30, 255), width=8)
    a = arr(im); a[..., :3] *= (1 + .25 * noise(8, 1.5, 6))[..., None]; return a


def patch():
    m = sm(.8, .74, np.maximum(abs(x) * 1.0, abs(y) * 1.3) + noise(9, 1.5, 6) * .03)
    rim = sm(.06, 0, abs(np.maximum(abs(x), abs(y) * 1.3) - .77))
    return layer([.04, .04, .045], (m * .45 + rim * .4) * (.8 + .2 * noise(10, 1, 20)))


def skid():
    m = (sm(.16, .08, abs(x - .35 + .1 * y * y)) + sm(.16, .08, abs(x + .35 + .1 * y * y))) * sm(1, .3, abs(y))
    return layer([.02, .02, .02], m * (.45 + .15 * noise(11, 1.2, 10)))


def litter():
    im, d = canvas()
    for _ in range(14):
        cx, cy = rng.normal(256, 80, 2); r = rng.uniform(6, 18); a = rng.uniform(0, 6.3)
        c = [(150, 146, 136), (120, 98, 70), (120, 60, 50), (70, 85, 110), (100, 100, 96), (140, 120, 70)][rng.integers(6)]
        pts = [(cx + math.cos(a + k * 1.3) * r * rng.uniform(.6, 1.3), cy + math.sin(a + k * 1.3) * r * rng.uniform(.6, 1.3)) for k in range(5)]
        d.polygon(pts, fill=c + (255,))
    a = arr(im); a[..., :3] *= (.8 + .15 * noise(12, 1.2, 12))[..., None]; return a


def leaves():
    im, d = canvas()
    for _ in range(40):
        cx, cy = rng.normal(256, 85, 2); r = rng.uniform(7, 15); a = rng.uniform(0, 6.3)
        c = [(110, 70, 30), (130, 95, 40), (80, 60, 30), (90, 85, 40)][rng.integers(4)]
        pts = [(cx + math.cos(a) * r * math.cos(t) - math.sin(a) * r * .5 * math.sin(t), cy + math.sin(a) * r * math.cos(t) + math.cos(a) * r * .5 * math.sin(t)) for t in np.linspace(0, 6.28, 9)]
        d.polygon(pts, fill=c + (255,))
    return arr(im)


def leak(col=(.1, .08, .06), seed=13):
    r = np.random.default_rng(seed); m = np.zeros((S, S), np.float32); t = (y + 1) / 2
    for _ in range(22):
        cx, w, L = r.normal(0, .3), r.uniform(.02, .09), r.uniform(.3, 1)
        m = np.maximum(m, sm(w, 0, abs(x - cx + .02 * np.sin(t * 9 + cx * 20))) * sm(L, 0, t) * r.uniform(.4, 1))
    m = np.maximum(m, sm(.35, 0, t) * sm(.8, .2, abs(x)) * .8)
    return layer(col, edge(m * (.6 + .2 * noise(seed, 1.5, 8)) * sm(0, .05, t)))


def poster(bg, fg, ac, title, sub, seed):
    im, d = canvas(); d.rectangle([96, 16, 416, 496], fill=bg + (255,))
    d.rectangle([116, 36, 396, 300], fill=ac + (255,))
    if seed % 2: d.ellipse([176, 80, 336, 240], fill=fg + (255,))
    else: d.polygon([(256, 70), (350, 260), (160, 260)], fill=fg + (255,))
    d.text((256, 350), title, font=font(52 if len(title) < 7 else 38), fill=fg + (255,), anchor='mm')
    d.text((256, 410), sub, font=font(18), fill=fg + (255,), anchor='mm')
    for i in range(3): d.rectangle([150, 440 + i * 14, 360 - i * 40, 446 + i * 14], fill=fg + (200,))
    a = worn(arr(im), seed, .35); a[..., :3] *= .8; return a


def tag(col, seed):
    im, d = canvas(); r = np.random.default_rng(seed); px = 70
    for _ in range(5):
        pts = [(px + r.uniform(0, 70), r.uniform(150, 360)) for _ in range(5)]
        d.line(pts, fill=(20, 20, 20, 255), width=44, joint='curve'); px += 72
    r = np.random.default_rng(seed); px = 70
    for _ in range(5):
        pts = [(px + r.uniform(0, 70), r.uniform(150, 360)) for _ in range(5)]
        d.line(pts, fill=col + (255,), width=28, joint='curve')
        for q in pts[:2]: d.line([q, (q[0], q[1] + r.uniform(30, 90))], fill=col + (200,), width=5)
        px += 72
    a = arr(im.filter(ImageFilter.GaussianBlur(1.5))); a[..., 3] *= .85; return a


def hazard():
    im, d = canvas()
    for i in range(-200, 700, 90): d.polygon([(i, 200), (i + 45, 200), (i - 20, 312), (i - 65, 312)], fill=(210, 160, 20, 255))
    d.rectangle([0, 0, 40, 512], fill=(0, 0, 0, 0)); d.rectangle([472, 0, 512, 512], fill=(0, 0, 0, 0))
    return worn(arr(im), 21, .5)


def arrow():
    im, d = canvas(); d.polygon([(256, 40), (400, 220), (310, 220), (310, 470), (200, 470), (200, 220), (112, 220)], fill=(215, 212, 200, 255))
    return worn(arr(im), 22, .6)


CELLS = [oil, crack, stain, scorch, manhole, patch, skid, litter, leaves, leak, lambda: leak((.35, .14, .04), 14),
         lambda: poster((225, 215, 190), (25, 20, 20), (200, 50, 30), 'LIVE', 'VITALY CHERNOBYL', 31),
         lambda: poster((30, 40, 70), (240, 230, 200), (230, 170, 40), 'WANTED', 'KOURIERS APPLY', 32),
         lambda: tag((200, 40, 90), 41), hazard, arrow]

if __name__ == '__main__':
    A = np.zeros((S * 4, S * 4, 4), np.float32)
    for i, f in enumerate(CELLS):
        c = f(); m = c[..., 3] > .2
        if m.any(): c[c[..., 3] < .02, :3] = c[m, :3].mean(0)
        A[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = c
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/decals.webp', quality=85, method=5, exact=True)
