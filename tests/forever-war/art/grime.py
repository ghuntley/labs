# Procedural wear for built surfaces.
#   grime.webp   tileable. R smudges, G scratches, B rain streaks (running along v)
#   decals.webp  4x4 atlas of stains, cracks, scorch marks, stencils and litter (RGBA)
#   decals_n.webp  R,G normal, B roughness for the same atlas
# python grime.py
import numpy as np, cv2, math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from common import out
from meshio import webp

rng = np.random.default_rng(1997)


def noise(n, cells, octaves=4, aniso=(1, 1)):
    acc = np.zeros((n, n), np.float32); amp = 0.5
    for o in range(octaves):
        cy, cx = max(1, int(cells * aniso[0]) << o), max(1, int(cells * aniso[1]) << o)
        g = rng.random((cy, cx)).astype(np.float32)
        acc += amp * ndimage.zoom(np.tile(g, (3, 3)), (n / cy, n / cx), order=3, mode='grid-wrap')[n:2 * n, n:2 * n]
        amp *= 0.5
    acc -= acc.min(); return acc / acc.max()


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def grime(n=512):
    smudge = ss(0.2, 0.9, noise(n, 5, 6)) * 0.75 + noise(n, 24, 3) * 0.25
    # scratches, drawn wrapped
    im = Image.new('L', (n * 2, n * 2)); d = ImageDraw.Draw(im)
    for _ in range(90):
        x, y = rng.random(2) * n * 2; a = rng.normal(0.4, 0.7) if rng.random() < 0.7 else rng.random() * 6.3
        L = rng.uniform(20, 220); bend = rng.normal(0, 0.5); w = int(rng.integers(1, 3)); v = int(rng.integers(90, 255))
        pts = [(x + math.cos(a + bend * t) * L * t, y + math.sin(a + bend * t) * L * t) for t in np.linspace(0, 1, 8)]
        for ox in (-2 * n, 0, 2 * n):
            for oy in (-2 * n, 0, 2 * n):
                d.line([(px + ox, py + oy) for px, py in pts], fill=v, width=w)
    scr = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    scr = np.clip(scr * 1.6, 0, 1) * ss(0.3, 0.6, noise(n, 3, 2))
    streak = ss(0.45, 0.85, noise(n, 2, 4, (1, 12))) * (0.5 + 0.5 * noise(n, 4, 3))
    webp(np.stack([smudge, scr, streak], -1), out('grime.webp'), 85)


# ------------------------------------------------------------------ decals
C = 256
yy, xx = (np.mgrid[0:C, 0:C] + 0.5) / C * 2 - 1
R = np.hypot(xx, yy)
EDGE = ss(1.0, 0.85, np.maximum(abs(xx), abs(yy)))


def canvas():
    im = Image.new('L', (C * 2, C * 2)); return im, ImageDraw.Draw(im)


def arr(im, blur=0):
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im.resize((C, C), Image.LANCZOS)).astype(np.float32) / 255


def solid(c):
    return np.ones((C, C, 3), np.float32) * np.array(c, np.float32)


def crack(d, x, y, a, L, w, depth=0):
    # a fracture keeps its heading and jitters about it
    pts = [(x, y)]; head = a; n = max(2, int(L / 9))
    for i in range(n):
        head += rng.normal(0, 0.08); a = head + rng.normal(0, 0.4); x += math.cos(a) * 9; y += math.sin(a) * 9; pts.append((x, y))
        t = i / n; ww = w * (min(1, t * 5 + 0.3) if depth == 0 else 1) * (1 - t * 0.85) * rng.uniform(0.7, 1.2)
        d.line(pts[-2:], fill=255, width=max(1, int(round(ww))))
        if depth < 2 and rng.random() < 0.07: crack(d, x, y, head + rng.choice([-1, 1]) * rng.uniform(0.4, 1.0), L * 0.35, max(1.5, ww * 0.7), depth + 1)


def worn(a, k=0.5):
    # paint scuffed away in broad patches and fine chips
    n = noise(C, 5, 5) * 0.65 + noise(C, 40, 2) * 0.35
    return a * (0.25 + 0.75 * ss(k - 0.2, k + 0.05, n + 0.12))


def font(s):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default(s)


def cells():
    out_ = []
    def put(col, a, h=None, r=0.8):
        a = np.clip(a, 0, 1) * EDGE
        out_.append((col, a, np.zeros((C, C), np.float32) if h is None else h, np.full((C, C), r, np.float32) if np.isscalar(r) else r))
    N = lambda c=4, o=5: noise(C, c, o)
    # 0 grime stain
    n = N(); f = N(16, 3); put(solid((0.10, 0.085, 0.07)), ss(0.95, 0.1, R + (n - 0.5) * 1.0) * (0.25 + 0.5 * n + 0.25 * f), r=0.95)
    # 1 oil: a soaked patch with a darker tide line and spatter
    n = N(3); e = R + (n - 0.5) * 0.9 + (N(14, 2) - 0.5) * 0.15
    m = ss(0.75, 0.3, e) * (0.35 + 0.35 * N(6)) + np.exp(-((e - 0.55) / 0.05) ** 2) * 0.15
    im, d = canvas()
    for _ in range(26):
        t, rr, s = rng.random() * 6.3, rng.uniform(120, 220), rng.uniform(2, 9); cx, cy = 256 + math.cos(t) * rr, 256 + math.sin(t) * rr; d.ellipse([cx - s, cy - s, cx + s, cy + s], fill=200)
    put(solid((0.04, 0.035, 0.03)), np.maximum(m, arr(im, 1.5) * 0.6), r=0.45)
    # 2 crack
    im, d = canvas(); crack(d, 50, 230, 0.12, 440, 6); a = arr(im, 0.8); put(solid((0.05, 0.045, 0.04)), np.maximum(a, arr(im, 8) * 0.5), -a, 0.95)
    # 3 crack web
    im, d = canvas()
    for k in range(6): crack(d, 256, 256, k * 1.05 + rng.random() * 0.5, 220, 5, 1)
    a = arr(im, 0.8); put(solid((0.05, 0.045, 0.04)), np.maximum(a, arr(im, 10) * 0.4), -a, 0.95)
    # 4 scorch
    n = N(5); ang = np.arctan2(yy, xx); rays = 0.5 + 0.5 * np.sin(ang * 17 + n * 6)
    put(solid((0.025, 0.022, 0.02)), ss(1.0, 0.25, R + (n - 0.5) * 0.6 - rays * 0.15 * R) * 0.92, r=0.95)
    # 5 leak running down
    n = noise(C, 2, 4, (1, 8)); fall = ss(1.0, -0.9, yy + (n - 0.5) * 1.4) * ss(0.95, 0.3, abs(xx) + (N(3) - 0.5) * 0.5)
    put(solid((0.12, 0.10, 0.08)), fall * ss(0.3, 0.7, n + 0.15) * 0.7, r=0.6)
    # 6 rust run
    n2 = noise(C, 2, 4, (1, 10)); fall = ss(1.0, -0.9, yy + (n2 - 0.5) * 1.6) * ss(0.8, 0.1, abs(xx))
    put(solid((0.36, 0.15, 0.05)) * (0.7 + 0.6 * N(8)[..., None]), fall * ss(0.4, 0.7, n2) * 0.8, r=0.9)
    # 7 hazard stripes
    st = ((xx + yy) * 3 % 1) < 0.5; band = (abs(yy) < 0.32) & (abs(xx) < 0.9)
    col = np.where(st[..., None], solid((0.62, 0.46, 0.1)), solid((0.06, 0.06, 0.06))) * (0.75 + 0.35 * N(10)[..., None])
    a = worn(band.astype(np.float32), 0.45); put(col, a * 0.9, a * 0.3, 0.7)
    # 8 stencilled number
    im, d = canvas(); d.text((256, 256), '07', font=font(300), fill=255, anchor='mm')
    for x in (175, 335): d.rectangle([x - 6, 0, x + 6, 512], fill=0)
    a = worn(arr(im), 0.4); put(solid((0.72, 0.7, 0.66)), a * 0.85, a * 0.2, 0.7)
    # 9 chevrons
    im, d = canvas()
    for k in range(3):
        y = 110 + k * 120; d.line([(130, y + 110), (256, y), (382, y + 110)], fill=255, width=52)
    a = worn(arr(im), 0.42); put(solid((0.64, 0.48, 0.12)) * (0.75 + 0.35 * N(10)[..., None]), a * 0.85, a * 0.2, 0.7)
    # 10 warning triangle
    im, d = canvas(); d.polygon([(256, 70), (460, 420), (52, 420)], outline=255, width=34); d.rectangle([240, 180, 272, 310], fill=255); d.ellipse([238, 335, 274, 371], fill=255)
    a = worn(arr(im), 0.38); put(solid((0.7, 0.5, 0.1)), a * 0.9, a * 0.2, 0.65)
    # 11 drain grate
    sq = ((abs(xx) < 0.8) & (abs(yy) < 0.8)).astype(np.float32); inner = (abs(xx) < 0.68) & (abs(yy) < 0.68); slot = inner & (((xx * 7) % 1) < 0.55)
    col = np.where(slot[..., None], solid((0.01, 0.01, 0.01)), solid((0.22, 0.21, 0.2)) * (0.6 + 0.8 * N(6)[..., None]))
    put(col, sq, np.where(slot, -1.0, 0.3).astype(np.float32) * sq, 0.65)
    # 12 manhole
    disc = ss(0.86, 0.84, R); studs = (np.hypot((xx * 9) % 1 - 0.5, (yy * 9) % 1 - 0.5) < 0.28) & (R < 0.66)
    grid = studs | (abs(R - 0.7) < 0.025) | ((R > 0.77) & (R < 0.84)); gap = abs(R - 0.745) < 0.02
    col = solid((0.15, 0.135, 0.12)) * (0.6 + 0.8 * N(6)[..., None]) * np.where(gap, 0.25, np.where(grid, 1.35, 0.85))[..., None]
    put(col, disc, (grid * 0.5 - gap * 1.0).astype(np.float32), 0.7)
    # 13 scattered paper
    col = np.zeros((C, C, 3), np.float32); a = np.zeros((C, C), np.float32); h = np.zeros((C, C), np.float32)
    for _ in range(7):
        cx, cy = rng.uniform(-0.55, 0.55, 2); t = rng.random() * 3.14; w, l = rng.uniform(0.1, 0.2), rng.uniform(0.14, 0.26)
        u = (xx - cx) * math.cos(t) + (yy - cy) * math.sin(t); v = -(xx - cx) * math.sin(t) + (yy - cy) * math.cos(t)
        m = (abs(u) < w) & (abs(v) < l); tone = rng.uniform(0.36, 0.6)
        lines = ((v * 40) % 1 < 0.4) & (abs(u) < w * 0.75) & (abs(v) < l * 0.8)
        c = np.array([tone, tone * 0.97, tone * 0.88]) * (1 - 0.35 * lines[..., None])
        col[m] = c[m]; a[m] = 1; h[m] = 0.5 + u[m] * 2
    put(col * (0.75 + 0.35 * N(6)[..., None]), a, h, 0.85)
    # 14 tyre scuffs
    im, d = canvas()
    for o in (0, 150):
        for k in range(5): d.arc([20 + o + k * 11, 40 + k * 11, 760 + o - k * 11, 940 - k * 11], 185, 255, fill=int(rng.integers(120, 230)), width=7)
    a = arr(im, 2.5) * (0.3 + N(8)) * ss(1.0, 0.4, R); put(solid((0.03, 0.03, 0.03)), a * 0.6, r=0.8)
    # 15 moss and damp
    n = N(5); m = ss(0.9, 0.4, R + (n - 0.5) * 1.2) * ss(0.35, 0.6, N(12, 3) + 0.1)
    put(solid((0.12, 0.16, 0.05)) * (0.6 + 0.9 * N(16, 3)[..., None]), m * 0.85, m * 0.6, 0.95)
    return out_


def decals():
    A = np.zeros((C * 4, C * 4, 4), np.float32); Nm = np.zeros((C * 4, C * 4, 3), np.float32)
    for i, (col, a, h, r) in enumerate(cells()):
        y, x = i // 4 * C, i % 4 * C
        # bleed colour outward so filtering leaves no dark fringe
        m = a > 0.02
        if m.any() and not m.all():
            ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); col = col[tuple(ind)]
        A[y:y + C, x:x + C, :3] = col; A[y:y + C, x:x + C, 3] = a
        hb = cv2.GaussianBlur(h.astype(np.float32), (0, 0), 1.2)
        dx = cv2.Sobel(hb, cv2.CV_32F, 1, 0) / 8; dy = cv2.Sobel(hb, cv2.CV_32F, 0, 1) / 8
        Nm[y:y + C, x:x + C] = np.stack([0.5 - dx * 2, 0.5 + dy * 2, r], -1)
    webp(A, out('decals.webp'), 85)
    webp(cv2.resize(Nm, (512, 512), interpolation=cv2.INTER_AREA), out('decals_n.webp'), 80)


if __name__ == '__main__':
    grime(); decals()
