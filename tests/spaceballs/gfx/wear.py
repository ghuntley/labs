# Generates the wear layers laid over every surface and the atlas of decals.
#   python3 tests/spaceballs/gfx/wear.py
# wear.webp   tileable: R smudges and grime, G scratches, B rain streaks
# grain.webp  tileable: RG micro normal, B roughness variation
# foliage_n.webp  normal and roughness for the leaf atlas
# weave.webp  tileable: R cloth, G leather, B corduroy, for the cast
# decals.webp 4x4 atlas of stains, cracks, scorch, puddles, litter and markings (see js/gfx/dressing.js)
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/spaceballs/assets/gfx/tex')
rng = np.random.default_rng(11)

def fbm(n, base=4, oct=5, gain=.5, aniso=(1, 1)):
    f = np.fft.fftfreq(n) * n; fy, fx = f[:, None] * aniso[0], f[None, :] * aniso[1]; r = np.hypot(fx, fy)
    spec = np.fft.fft2(rng.standard_normal((n, n)))
    amp = np.where(r < base * .5, 0, (np.maximum(r, base) / base) ** (-1 - (1 - gain) * 2)) * (r < base * 2 ** oct)
    a = np.fft.ifft2(spec * amp).real
    return (a - a.mean()) / (a.std() + 1e-9)

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)

def strokes(n, count, length, width, spread=math.pi, ang=0., bend=.2):
    S = 2; im = Image.new('L', (n * S, n * S), 0); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = rng.uniform(0, n * S, 2); a = ang + rng.uniform(-spread, spread); L = rng.uniform(*length) * S; v = int(rng.uniform(90, 255))
        pts = [(x, y)]; k = rng.uniform(-bend, bend)
        for i in range(8): a += k / 8; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        w = max(1, int(rng.uniform(*width) * S))
        for ox in (-n * S, 0, n * S):
            for oy in (-n * S, 0, n * S): d.line([(p[0] + ox, p[1] + oy) for p in pts], fill=v, width=w)
    return np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255

def wear():
    n = 512
    grime = ss(-2, 2.4, fbm(n, 3, 6) * .8 + fbm(n, 12, 4) * .5)
    smudge = ndimage.gaussian_filter(strokes(n, 40, (60, 200), (10, 30), bend=2), 6, mode='wrap')
    grime = np.clip(grime * .8 + smudge * .8, 0, 1)
    scr = np.maximum(strokes(n, 160, (15, 90), (.6, 1.4), .5, .4), strokes(n, 90, (8, 50), (.6, 1.2)))
    scr *= ss(-1, .8, fbm(n, 3, 3))
    streak = ss(-.2, 2.2, fbm(n, 6, 5, aniso=(8, .5))) * ss(-1.5, 1, fbm(n, 2, 2))
    # lossless, so the three unrelated layers do not bleed into one another
    Image.fromarray(u8(np.stack([grime, scr, streak], -1))).save(f'{OUT}/wear.webp', lossless=True, quality=60, method=4)
    h = fbm(n, 16, 4) * .6 + fbm(n, 48, 3) * .5
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    s = .35 / (gx.std() + 1e-9)
    rough = np.clip(.5 + fbm(n, 8, 5) * .2, 0, 1)
    # image rows run downward; v runs upward once flipped
    Image.fromarray(u8(np.stack([.5 - gx * s * .5, .5 + gy * s * .5, rough], -1))).save(f'{OUT}/grain.webp', quality=85, method=6)

# ------------------------------------------------------------------ decals
C = 256
yy, xx = (np.mgrid[0:C, 0:C] + .5) / C * 2 - 1
rr = np.hypot(xx, yy); th = np.arctan2(yy, xx)
EDGE = ss(1, .8, rr)

def canvas(): im = Image.new('L', (C * 2, C * 2), 0); return im, ImageDraw.Draw(im)
def done(im, blur=0):
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255

def crack(d, x, y, a, L, w, depth=0):
    pts = [(x, y)]; steps = int(L / 10)
    for i in range(steps):
        a += rng.uniform(-.6, .6); x += math.cos(a) * 10; y += math.sin(a) * 10; pts.append((x, y))
        if depth < 3 and rng.random() < .16: crack(d, x, y, a + rng.choice([-1, 1]) * rng.uniform(.5, 1.2), L * .5, w * .6, depth + 1)
    for i in range(len(pts) - 1): d.line([pts[i], pts[i + 1]], fill=255, width=max(1, int(w * (1 - i / len(pts)))))

def rgba(col, a):
    col = np.broadcast_to(np.asarray(col, np.float32), (C, C, 3)) if np.ndim(col) == 1 else col
    return np.dstack([col, np.clip(a, 0, 1)])

def tint(c, v): return np.asarray(c, np.float32)[None, None] * v[..., None]

def d_stain():
    n = fbm(C, 3, 5); m = ss(.95, .3, rr + n * .22)
    return rgba(tint((.16, .12, .08), 1 + fbm(C, 8, 3) * .2), m * .55 * (.6 + .4 * ss(-1, 1, fbm(C, 6, 4))) * EDGE)

def d_crack():
    im, d = canvas()
    for k in range(4): crack(d, C, C, k * 1.57 + rng.uniform(-.5, .5), 230, 7)
    a = done(im, .8); halo = ndimage.gaussian_filter(a, 5)
    return rgba((.05, .045, .04), np.maximum(a * .9, halo * .9) * EDGE)

def d_scorch():
    rays = np.interp((th + math.pi) / (2 * math.pi) * 40, np.arange(41), np.r_[(v := rng.random(40)), v[0]])
    m = ss(1, .2, rr * (1.25 - rays * .4) + fbm(C, 6, 4) * .15)
    return rgba(tint((.03, .028, .025), 1 + fbm(C, 10, 3) * .5), m * .85 * EDGE)

def d_puddle():
    m = ss(.8, .5, rr + fbm(C, 2, 2) * .14 + .1)
    return rgba((.05, .055, .06), m * .6 * EDGE)

def d_oil():
    m = ss(.85, .4, rr + fbm(C, 3, 4) * .2 + .1)
    for _ in range(14):
        cx, cy, r = *rng.uniform(-.8, .8, 2), rng.uniform(.02, .07); m = np.maximum(m, ss(r, r * .6, np.hypot(xx - cx, yy - cy)))
    return rgba((.02, .02, .025), m * .55 * EDGE)

def d_leaves():
    im = Image.new('RGBA', (C * 2, C * 2), (90, 60, 30, 0)); d = ImageDraw.Draw(im)
    for _ in range(70):
        a, r = rng.uniform(0, 6.28), abs(rng.normal(0, .38)); x, y = C + math.cos(a) * r * C, C + math.sin(a) * r * C
        if r > .8: continue
        L, b = rng.uniform(14, 30), rng.uniform(0, 6.28); c = [(120, 70, 30), (150, 100, 40), (90, 60, 35), (110, 95, 45)][rng.integers(4)]
        k = rng.uniform(.7, 1.2); pts = []
        for t in np.linspace(0, 2 * math.pi, 12):
            px, py = math.cos(t) * L, math.sin(t) * L * .45; pts.append((x + px * math.cos(b) - py * math.sin(b), y + px * math.sin(b) + py * math.cos(b)))
        d.polygon(pts, fill=tuple(int(v * k) for v in c) + (255,))
    return np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255

def d_drip():
    col = ss(-.3, 1.5, fbm(C, 8, 3, aniso=(10, .6)))
    length = np.interp(xx[0], np.linspace(-1, 1, 24), rng.uniform(.3, 1.8, 24))
    fall = ss(length, 0, yy + 1) * ss(1, .5, np.abs(xx)) * ss(-1, -.9, yy)
    return rgba((.12, .09, .06), (col * .8 + .25) * fall * .7)

def d_moss():
    m = ss(.1, 1.2, fbm(C, 4, 5) + (.6 - rr) * 2.2)
    return rgba(tint((.16, .2, .07), 1 + fbm(C, 20, 3) * .3), m * .75 * EDGE)

def d_prints():
    im, d = canvas()
    for i in range(5):
        x, y = C + (-38 if i % 2 else 38) + rng.uniform(-6, 6), 60 + i * 95
        d.ellipse([x - 20, y - 40, x + 20, y + 12], fill=255); d.ellipse([x - 15, y + 16, x + 15, y + 46], fill=255)
    a = done(im, 3) * (.5 + .5 * ss(-1.5, 1, fbm(C, 16, 3)))
    return rgba((.12, .09, .06), a * .5 * ss(1, .85, np.abs(yy)))

def d_grime():
    m = ss(-1, 1, yy) ** 1.5 * (.55 + .45 * ss(-1.5, 1.5, fbm(C, 5, 5))) * ss(1, .6, np.abs(xx))
    return rgba((.1, .085, .07), m * .7)

def d_hazard():
    band = ((xx * 3 + yy * 3) % 1 < .5).astype(np.float32); box = ((np.abs(xx) < .95) & (np.abs(yy) < .3)).astype(np.float32)
    worn = ss(-1.6, .2, fbm(C, 6, 5))
    return rgba((.75, .55, .08), band * box * worn * .8)

def d_scuff():
    im, d = canvas()
    for _ in range(40):
        x, y, a, L = rng.uniform(120, 390), rng.uniform(120, 390), rng.uniform(0, 6.28), rng.uniform(40, 160)
        d.arc([x - L, y - L, x + L, y + L], math.degrees(a), math.degrees(a) + rng.uniform(15, 50), fill=int(rng.uniform(80, 255)), width=int(rng.uniform(2, 7)))
    return rgba((.06, .06, .06), done(im, 1.5) * .6 * EDGE)

def d_wallcrack():
    im, d = canvas(); crack(d, C + 20, 30, 1.57, 440, 8); crack(d, C - 60, 200, 2.2, 200, 5, 1)
    a = done(im, .8)
    return rgba((.06, .05, .045), np.maximum(a * .9, ndimage.gaussian_filter(a, 6) * 1.2) * ss(1, .85, np.maximum(abs(xx), abs(yy))))

def d_dust():
    m = ss(.95, .2, rr + fbm(C, 4, 5) * .25)
    return rgba(tint((.62, .55, .45), 1 + fbm(C, 24, 3) * .12), m * .5 * EDGE)

def d_papers():
    im = Image.new('RGBA', (C * 2, C * 2), (200, 190, 170, 0)); d = ImageDraw.Draw(im)
    for _ in range(6):
        x, y, a = rng.uniform(150, 360), rng.uniform(150, 360), rng.uniform(0, 6.28); w, h = 42, 56; k = rng.uniform(.75, 1)
        R = lambda px, py: (x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a))
        d.polygon([R(-w, -h), R(w, -h), R(w, h), R(-w, h)], fill=(int(215 * k), int(205 * k), int(185 * k), 255), outline=(120, 110, 95, 255))
        for i in range(-40, 44, 10): d.line([R(-30, i), R(rng.uniform(0, 30), i)], fill=(110, 105, 100, 255), width=3)
    return np.asarray(im.resize((C, C), Image.LANCZOS), np.float32) / 255

def d_chips():
    im, d = canvas()
    for _ in range(90):
        a, r = rng.uniform(0, 6.28), abs(rng.normal(0, .4)) * C; x, y, s = C + math.cos(a) * r, C + math.sin(a) * r, rng.uniform(3, 14)
        d.polygon([(x + math.cos(t) * s * rng.uniform(.5, 1.2), y + math.sin(t) * s * rng.uniform(.5, 1.2)) for t in np.linspace(0, 6.28, 6)[:-1]], fill=int(rng.uniform(120, 255)))
    a = done(im, .6)
    return rgba(tint((.4, .37, .33), .4 + a * .8), (a > .05) * .9 * EDGE)

DECALS = [d_stain, d_crack, d_scorch, d_puddle, d_oil, d_leaves, d_drip, d_moss, d_prints, d_grime, d_hazard, d_scuff, d_wallcrack, d_dust, d_papers, d_chips]

def decals():
    A = np.zeros((C * 4, C * 4, 4), np.float32)
    for i, f in enumerate(DECALS): A[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = f()
    Image.fromarray(u8(A), 'RGBA').save(f'{OUT}/decals.webp', quality=85, method=6, exact=True)

def foliage():
    """Relief for the leaf atlas, read from its shading and outline."""
    im = Image.open(f'{OUT}/foliage.webp').convert('RGBA'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255; l = a[..., :3].mean(-1)
    h = ndimage.gaussian_filter(a[..., 3], 3) * .6 + ndimage.gaussian_filter(l, 1) * 1.5
    gy, gx = np.gradient(h)
    Image.fromarray(u8(np.stack([.5 - gx * 2.5, .5 + gy * 2.5, np.clip(1.1 - l, .6, 1)], -1))).save(f'{OUT}/foliage_n.webp', quality=80, method=6)

def weave():
    """Close-up relief for what people wear: R woven cloth, G leather, B corduroy."""
    n = 256; y, x = (np.mgrid[0:n, 0:n] + .5) / n
    def scan(name):
        a = np.asarray(Image.open(f'{OUT}/{name}.webp').convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
        a = a - ndimage.gaussian_filter(a, 12, mode='wrap'); return a / (a.std() + 1e-9)
    # twill: threads crossing on a diagonal
    k = 32; u, v = x * k, y * k; over = ((np.floor(u) + np.floor(v)) % 4) < 2
    twill = np.where(over, np.sin((v % 1) * math.pi), np.sin((u % 1) * math.pi) * .8)
    cloth = (twill - twill.mean()) * 1.6 + fbm(n, 8, 4) * .5 + scan('cloth') * .4
    leather = scan('leather') + fbm(n, 24, 3) * .4
    cord = np.sin(x * math.pi * 2 * 24) * 1.2 + fbm(n, 32, 3) * .35
    Image.fromarray(u8(np.stack([cloth, leather, cord], -1) * .2 + .5)).save(f'{OUT}/weave.webp', quality=88, method=6)

if __name__ == '__main__':
    import sys
    for f in sys.argv[1:] or ['wear', 'decals', 'foliage', 'weave']: globals()[f]()
