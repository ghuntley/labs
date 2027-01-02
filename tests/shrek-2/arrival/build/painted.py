"""Procedurally painted textures: wallpaper, tiles, rugs, gingerbread, foliage cards, decals, noise.
   python3 painted.py"""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../../games/shrek-2/assets/arrival/tex'))
os.makedirs(OUT, exist_ok=True)
rs = np.random.default_rng(5)


def fbm(n, base=4, oct=5, seed=0, aniso=1):
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); a = 1; tot = 0
    for o in range(oct):
        f = base * 2 ** o; fy = max(1, int(f * aniso))
        g = r.random((fy, f)).astype(np.float32)
        # periodic bicubic-ish upsample via FFT-free wrap padding
        big = np.tile(g, (3, 3)); im = Image.fromarray(big, 'F').resize((n * 3, n * 3), Image.BICUBIC)
        out += a * np.asarray(im)[n:2 * n, n:2 * n]; tot += a; a *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min() + 1e-6)


def save(a, name, q=82):
    a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8); Image.fromarray(a).save(f'{OUT}/{name}.webp', 'WEBP', quality=q, method=6)


def normal(h, k=4.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, h])


def family(name, c, h, rough, k=4.0, ao=None):
    save(c, name + '_c'); save(normal(h, k), name + '_n', 88)
    ao = 0.6 + 0.4 * h if ao is None else ao
    r = np.dstack([ao, np.broadcast_to(rough, h.shape), np.zeros_like(h)])
    Image.fromarray((np.clip(r, 0, 1) * 255).astype(np.uint8)).resize((256, 256)).save(f'{OUT}/{name}_r.webp', 'WEBP', quality=80)


def mask(n, draw, ss=2, blur=0):
    im = Image.new('L', (n * ss, n * ss), 0); d = ImageDraw.Draw(im)
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1): draw(d, n * ss, ox * n * ss, oy * n * ss)
    im = im.resize((n, n), Image.LANCZOS)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im).astype(np.float32) / 255


def damask():
    n = 512
    def motif(d, S, ox, oy):
        for cx, cy in ((0.25, 0.25), (0.75, 0.75), (0.75, -0.25), (-0.25, 0.75)):
            X, Y, u = ox + cx * S, oy + cy * S, S * 0.16
            for i in range(8):
                a = i * math.pi / 4; px, py = X + math.cos(a) * u * 0.55, Y + math.sin(a) * u * 0.7
                d.ellipse([px - u * 0.22, py - u * 0.3, px + u * 0.22, py + u * 0.3], fill=255)
            d.ellipse([X - u * 0.3, Y - u * 0.3, X + u * 0.3, Y + u * 0.3], fill=90)
            d.polygon([(X, Y - u * 1.7), (X + u * 0.18, Y - u * 1.2), (X, Y - u), (X - u * 0.18, Y - u * 1.2)], fill=255)
            d.polygon([(X, Y + u * 1.7), (X + u * 0.18, Y + u * 1.2), (X, Y + u), (X - u * 0.18, Y + u * 1.2)], fill=255)
    m = mask(n, motif); g = fbm(n, 8, 4, 1)
    c = (0.74 + 0.16 * m + 0.05 * (g - 0.5))[..., None] * np.ones(3)
    family('damask', c, m * 0.7 + g * 0.3, 0.75 - 0.2 * m, 1.5)


def check():
    n = 512; y, x = np.mgrid[0:n, 0:n] / n
    u, v = (x + y) * 2, (x - y) * 2
    cell = ((np.floor(u) + np.floor(v)) % 2); fu, fv = u % 1, v % 1
    e = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)); grout = np.clip(e / 0.02, 0, 1)
    g = fbm(n, 4, 5, 2); vein = np.abs(np.sin((x * 6 + g * 3) * math.pi)) ** 8
    c = (0.70 + 0.16 * cell) * (0.92 + 0.12 * g) - vein * 0.06; c *= 0.55 + 0.45 * grout
    family('check', c[..., None] * np.ones(3), np.clip(e / 0.04, 0, 1) * 0.9 + g * 0.1, 0.25 + 0.4 * (1 - grout) + 0.1 * g, 3)


def rug():
    n = 512; S = n * 2; im = Image.new('RGB', (S, S), (128, 52, 48)); d = ImageDraw.Draw(im); R = random.Random(8)
    gold, navy, cream, green, red = (176, 138, 88), (62, 62, 84), (196, 176, 146), (84, 100, 78), (140, 62, 52)
    for w, c in [(0, navy), (14, gold), (20, (104, 44, 42)), (84, gold), (90, navy), (104, red)]: d.rectangle([w, w, S - w, S - w], fill=c)
    def flower(px, py, r, c1, c2, k=6):
        for i in range(k):
            a = i * math.tau / k; qx, qy = px + math.cos(a) * r * 0.55, py + math.sin(a) * r * 0.55; d.ellipse([qx - r * 0.4, qy - r * 0.4, qx + r * 0.4, qy + r * 0.4], fill=c1)
        d.ellipse([px - r * 0.3, py - r * 0.3, px + r * 0.3, py + r * 0.3], fill=c2)
    for t in range(52, S - 30, 46):
        for (px, py) in ((t, 52), (t, S - 52), (52, t), (S - 52, t)): flower(px, py, 15, gold, navy)
    for i in range(9):
        for j in range(9):
            px, py = 150 + i * 90 + (45 if j % 2 else 0), 150 + j * 90
            if px < S - 130: flower(px, py, 20, (160, 90, 70) if (i + j) % 2 else green, gold, 5); d.arc([px - 45, py - 45, px + 45, py + 45], 0, 180, fill=(160, 100, 76), width=4)
    C = S // 2
    def medal(cx, cy, R0):
        for f, c in ((1, navy), (0.93, gold), (0.88, (150, 70, 56)), (0.62, navy), (0.56, cream), (0.5, green), (0.25, gold), (0.18, red)):
            r = R0 * f; d.polygon([(cx + math.cos(a) * r * (1 + 0.07 * math.cos(a * 12)), cy + math.sin(a) * r * (1 + 0.07 * math.cos(a * 12))) for a in np.linspace(0, math.tau, 145)[:-1]], fill=c)
        for i in range(16): a = i * math.tau / 16; flower(cx + math.cos(a) * R0 * 0.75, cy + math.sin(a) * R0 * 0.75, R0 * 0.08, cream, navy, 5)
    medal(C, C, 250)
    for sx in (104, S - 104):
        for sy in (104, S - 104):
            for r, c in ((150, navy), (138, gold), (128, green)): d.pieslice([sx - r, sy - r, sx + r, sy + r], 0, 360, fill=c)
    # restore border over the spandrels
    for w, c in [(0, navy), (14, gold), (20, (104, 44, 42)), (84, gold), (90, navy)]: d.rectangle([w, w, S - w, S - w], outline=c, width={0: 14, 14: 6, 20: 64, 84: 6, 90: 14}[w])
    for t in range(52, S - 30, 46):
        for (px, py) in ((t, 52), (t, S - 52), (52, t), (S - 52, t)): flower(px, py, 15, gold, navy)
    im = im.filter(ImageFilter.GaussianBlur(1.5))
    c = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
    g = fbm(n, 64, 2, 3); w = fbm(n, 3, 3, 4)
    c = c * (0.85 + 0.25 * g[..., None]) * (0.88 + 0.2 * w[..., None])
    family('rug', c, g, 0.95, 1.0, np.ones_like(g))


def cake():
    n = 512; g = fbm(n, 16, 4, 6); p = fbm(n, 48, 2, 7); pores = np.clip((p - 0.62) * 6, 0, 1)
    h = np.clip(g * 0.8 + 0.2 - pores * 0.5, 0, 1); c = (0.62 + 0.3 * g - 0.25 * pores)[..., None] * np.array([1, 0.93, 0.85])
    family('cake', c, h, 0.85, 5)


def paint():
    n = 256; g = fbm(n, 4, 5, 8); s = fbm(n, 32, 2, 9)
    c = (0.9 + 0.1 * (g - 0.5) + 0.04 * (s - 0.5))[..., None] * np.ones(3)
    family('paint', c, g * 0.7 + s * 0.3, 0.45 + 0.3 * g, 1.2, np.ones_like(g))


def fabric():
    n = 256; y, x = np.mgrid[0:n, 0:n]; w = (np.sin(x * math.pi / 2) * 0.5 + 0.5) * ((y // 4 + x // 4) % 2) + (np.sin(y * math.pi / 2) * 0.5 + 0.5) * (1 - (y // 4 + x // 4) % 2)
    g = fbm(n, 4, 4, 10); c = (0.78 + 0.12 * w + 0.12 * (g - 0.5))[..., None] * np.ones(3)
    family('fabric', c, w * 0.6 + g * 0.4, 0.9, 1.0)


def noise():
    n = 256; save(np.dstack([fbm(n, 4, 5, 11), fbm(n, 8, 4, 12), fbm(n, 16, 3, 13)]), 'noise', 90)


# ---------------------------------------------------------------- foliage atlas 4x2 cells of 256
def leafshape(d, x, y, L, W, a, fill):
    ca, sa = math.cos(a), math.sin(a); pts = []
    for i in range(9):
        t = i / 8; w = math.sin(t * math.pi) ** 0.8 * W; pts.append((t * L, w))
    pts += [(px, -py) for px, py in reversed(pts[1:-1])]
    d.polygon([(x + px * ca - py * sa, y + px * sa + py * ca) for px, py in pts], fill=fill)


def foliage():
    S = 512; R = random.Random(3); atlas = Image.new('RGBA', (S * 4, S * 2), (0, 0, 0, 0))
    def cell(i, im): atlas.paste(im, ((i % 4) * S, (i // 4) * S))
    def grey(v, warm=0): v = max(0, min(255, int(v))); return (min(255, int(v * (1 + warm))), v, int(v * (1 - warm)), 255)
    # 0 broadleaf cluster
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(150):
        a = R.random() * math.tau; r = math.sqrt(R.random()) * S * 0.36; x, y = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        v = 120 + 120 * (i / 150) + R.uniform(-20, 20); L = R.uniform(50, 80); ang = a + R.uniform(-0.8, 0.8)
        leafshape(d, x, y, L, L * 0.28, ang, grey(v, R.uniform(-0.05, 0.12))); d.line([x, y, x + math.cos(ang) * L * 0.9, y + math.sin(ang) * L * 0.9], fill=grey(v * 0.8), width=2)
    cell(0, im)
    # 1 pine bough (pointing right)
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    def bough(x, y, a, L, w):
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L; d.line([x, y, ex, ey], fill=(110, 90, 70, 255), width=5)
        for t in np.linspace(0.05, 1, int(L / 5)):
            px, py = x + (ex - x) * t, y + (ey - y) * t
            for s in (-1, 1):
                b = a + s * R.uniform(0.5, 1.0); l = w * (1 - t * 0.5) * R.uniform(0.7, 1.1); d.line([px, py, px + math.cos(b) * l, py + math.sin(b) * l], fill=grey(R.uniform(130, 240)), width=5)
    for t in np.linspace(0.1, 0.8, 7):
        for s in (-1, 1): bough(20 + t * 460, S / 2, s * 0.8, 200 * (1 - t * 0.7), 34)
    bough(10, S / 2, 0, 480, 40); cell(1, im)
    # 2 grass tuft
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(46):
        x = S / 2 + R.gauss(0, 70); h = R.uniform(220, 490); lean = R.uniform(-130, 130); w = R.uniform(7, 13); v = R.uniform(150, 250); warm = R.uniform(0, 0.15)
        L, Rr = [], []
        for k in range(7):
            t = k / 6; px = x + lean * t * t; py = S - h * t; ww = w * (1 - t)
            L.append((px - ww, py)); Rr.append((px + ww, py))
        for k in range(6): d.polygon([L[k], L[k + 1], Rr[k + 1], Rr[k]], fill=grey(v * (0.45 + 0.55 * k / 5), warm))
    cell(2, im)
    # 3 palm frond (pointing up)
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for t in np.linspace(0.05, 0.97, 34):
        y = S - t * S; L = 250 * math.sin(min(1, t * 1.1 + 0.08) * math.pi) ** 0.7 + 20
        for s in (-1, 1): leafshape(d, S / 2, y, L, 11, -math.pi / 2 + s * 1.05, grey(R.uniform(170, 245), 0.05))
    d.line([S / 2, S, S / 2, 10], fill=(200, 190, 140, 255), width=8); cell(3, im)
    # 4 hanging willow / moss strands
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(26):
        x = R.uniform(40, S - 40); L = R.uniform(250, 500); ph = R.random() * 6
        for t in np.linspace(0, 1, 40):
            px, py = x + math.sin(t * 5 + ph) * 10, t * L; leafshape(d, px, py, 34 * (1 - t * 0.5), 7, math.pi / 2 + R.uniform(-0.7, 0.7), grey(R.uniform(140, 240)))
    cell(4, im)
    # 5 flowers (white petals, yellow centres) on stems
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(14):
        x = R.uniform(70, S - 70); y = R.uniform(80, 330); d.line([x, y, S / 2 + (x - S / 2) * 0.6, S], fill=(70, 110, 40, 255), width=6)
        leafshape(d, x, y + 120, 70, 16, -0.6 if i % 2 else -2.5, (80, 125, 45, 255))
        for k in range(8): leafshape(d, x, y, 36, 11, k * math.tau / 8, (250, 250, 245, 255))
        d.ellipse([x - 11, y - 11, x + 11, y + 11], fill=(240, 180, 40, 255))
    cell(5, im)
    # 6 fern (pointing up)
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for t in np.linspace(0.08, 0.97, 22):
        y = S - t * S; L = 170 * math.sin(min(1, t + 0.15) * math.pi * 0.95) + 10
        for s in (-1, 1):
            for q in range(6):
                u = q / 6; leafshape(d, S / 2 + s * L * u, y - L * u * 0.3, 40 * (1 - u * 0.6), 10, (-0.3 if s > 0 else math.pi + 0.3) + (0.5 if q % 2 else -0.5), grey(R.uniform(150, 240)))
    d.line([S / 2, S, S / 2, 10], fill=grey(150), width=6); cell(6, im)
    # 7 small dense leaves / ivy
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(320):
        a = R.random() * math.tau; r = math.sqrt(R.random()) * S * 0.42; x, y = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        L = R.uniform(26, 44); leafshape(d, x, y, L, L * 0.4, R.random() * 6.3, grey(110 + 130 * i / 320 + R.uniform(-15, 15), R.uniform(0, 0.1)))
    cell(7, im)
    # bleed colour into transparent texels to avoid dark fringes
    a = np.asarray(atlas).astype(np.float32) / 255; rgb, al = a[..., :3], a[..., 3:]
    fill = np.zeros_like(rgb); acc = np.zeros_like(al)
    for rad in (4, 16, 48):
        pm = np.asarray(Image.fromarray((rgb * al * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32) / 255
        pa = np.asarray(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32)[..., None] / 255
        fill = np.where(acc < 0.02, pm / np.maximum(pa, 1e-3), fill); acc = np.maximum(acc, pa)
    out = np.dstack([np.where(al > 0.5, rgb, np.where(acc < 0.02, 0.6, np.clip(fill, 0, 1))), al])
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((2048, 1024), Image.LANCZOS).save(f'{OUT}/foliage.webp', 'WEBP', quality=88, method=6)


def decals():
    """4x2 atlas: 0 grime streak, 1 crack, 2 moss patch, 3 stain, 4 soft shadow, 5 leaves, 6 scorch, 7 glow."""
    S = 256; y, x = np.mgrid[0:S, 0:S] / S; r = np.hypot(x - 0.5, y - 0.5) * 2; cells = []
    g = fbm(S, 4, 5, 21); g2 = fbm(S, 8, 4, 22)
    def C(rgb, a): return np.dstack([np.broadcast_to(np.array(rgb, np.float32), (S, S, 3)), np.clip(a, 0, 1)])
    streak = fbm(S, 24, 3, 23, aniso=0.08)
    cells.append(C((0.12, 0.09, 0.06), np.clip((streak - 0.35) * 2.2, 0, 1) * (1 - y) ** 1.2 * np.clip(1 - np.abs(x - 0.5) * 2, 0, 1) ** 0.5 * 0.8))
    im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); R = random.Random(4)
    def crack(px, py, a, L, w):
        for _ in range(L):
            a += R.uniform(-0.5, 0.5); nx, ny = px + math.cos(a) * 8, py + math.sin(a) * 8; d.line([px, py, nx, ny], fill=255, width=max(1, int(w))); px, py = nx, ny; w *= 0.93
            if R.random() < 0.12 and w > 1.5: crack(px, py, a + R.choice((-0.8, 0.8)), L // 2, w * 0.7)
    crack(S / 2, 20, math.pi / 2, 26, 5); cells.append(C((0.08, 0.06, 0.05), np.asarray(im.filter(ImageFilter.GaussianBlur(0.7))) / 255 * 0.85))
    moss = np.clip((1 - r) * 1.6 + (g - 0.5) * 1.8 - 0.3, 0, 1); mc = np.dstack([0.22 + 0.15 * g2, 0.32 + 0.2 * g2, 0.08 + 0.05 * g2, moss * 0.95]); cells.append(mc)
    cells.append(C((0.15, 0.1, 0.06), np.clip((1 - r) * 1.5 + (g - 0.5), 0, 1) * 0.5))
    cells.append(C((0, 0, 0), np.clip(1 - r, 0, 1) ** 1.5 * 0.8))
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for _ in range(40):
        a = R.random() * 6.3; q = math.sqrt(R.random()) * 100; leafshape(d, S / 2 + math.cos(a) * q, S / 2 + math.sin(a) * q, 18, 7, R.random() * 6, (R.randint(120, 190), R.randint(70, 120), 30, 255))
    cells.append(np.asarray(im).astype(np.float32) / 255)
    cells.append(C((0.03, 0.03, 0.03), np.clip((1 - r) * 1.8 + (g2 - 0.5), 0, 1) * 0.85))
    cells.append(C((1, 1, 1), np.clip(1 - r, 0, 1) ** 2))
    A = np.zeros((S * 2, S * 4, 4), np.float32)
    for i, c in enumerate(cells): A[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = c
    save(A, 'decals', 85)




def art():
    """Atlas of 4x2 small paintings: landscapes and portraits."""
    S = 256; R = random.Random(21); A = Image.new('RGB', (S * 4, S * 2))
    skies = [((120, 150, 190), (230, 210, 170)), ((70, 80, 130), (230, 150, 100)), ((140, 170, 200), (220, 225, 210)), ((60, 70, 90), (150, 140, 120))]
    for i in range(8):
        W = S * 2; im = Image.new('RGB', (W, W)); d = ImageDraw.Draw(im)
        if i < 4:
            top, bot = skies[i]
            for y in range(W): t = min(1, y / (W * 0.6)); d.line([0, y, W, y], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bot)))
            for _ in range(8): x, y = R.uniform(0, W), R.uniform(40, 200); d.ellipse([x - 80, y - 18, x + 80, y + 18], fill=tuple(min(255, c + 25) for c in bot))
            d.ellipse([330, 120, 380, 170], fill=(255, 240, 200))
            for L, (base, c) in enumerate(((260, (120, 130, 160)), (310, (100, 120, 100)), (370, (80, 105, 60)), (430, (60, 80, 40)))):
                ph = R.random() * 6; pts = [(x, base + 30 * math.sin(x / (90 - L * 12) + ph) + 12 * math.sin(x / 23 + ph * 2)) for x in range(0, W + 8, 8)]
                d.polygon(pts + [(W, W), (0, W)], fill=tuple(int(v * (0.8 if i == 3 else 1)) for v in c))
                if L == 1:
                    cx = R.randint(120, 380)
                    for dx, h in ((-30, 60), (0, 90), (30, 70)): d.rectangle([cx + dx - 12, 300 - h, cx + dx + 12, 320], fill=(200, 190, 170)); d.polygon([(cx + dx - 16, 300 - h), (cx + dx + 16, 300 - h), (cx + dx, 260 - h)], fill=(150, 70, 60))
            for _ in range(7):
                x, y = R.uniform(0, W), R.uniform(380, 470); d.rectangle([x - 5, y - 60, x + 5, y], fill=(70, 50, 35))
                for _ in range(6): ox, oy = R.uniform(-30, 30), R.uniform(-110, -60); d.ellipse([x + ox - 28, y + oy - 24, x + ox + 28, y + oy + 24], fill=(R.randint(50, 90), R.randint(80, 120), 40))
        else:
            bg = [(70, 50, 40), (50, 60, 70), (80, 40, 45), (55, 65, 50)][i - 4]; robe = [(40, 70, 120), (150, 60, 80), (60, 100, 70), (110, 80, 140)][i - 4]; hair = [(200, 190, 170), (150, 60, 30), (90, 60, 40), (220, 180, 90)][i - 4]
            for r in range(360, 0, -10): t = 1 - r / 360; d.ellipse([W / 2 - r, W * 0.4 - r, W / 2 + r, W * 0.4 + r], fill=tuple(int(c * (0.7 + 0.8 * t)) for c in bg))
            d.rectangle([0, 0, 90, W], fill=tuple(int(c * 0.8) for c in robe))
            d.ellipse([110, 320, 400, 700], fill=robe); d.polygon([(200, 330), (310, 330), (256, 420)], fill=(225, 215, 195))
            d.rectangle([232, 270, 280, 345], fill=(205, 160, 130))
            if i % 2: d.ellipse([170, 110, 342, 360], fill=hair)
            d.ellipse([196, 140, 316, 300], fill=(225, 180, 150)); d.chord([190, 125, 322, 260], 180, 360, fill=hair)
            for ex in (232, 280): d.ellipse([ex - 8, 215, ex + 8, 225], fill=(60, 40, 35))
            d.arc([238, 250, 274, 270], 20, 160, fill=(150, 70, 60), width=5)
            d.polygon([(206, 150), (206, 105), (230, 130), (256, 95), (282, 130), (306, 105), (306, 150)], fill=(220, 180, 70))
        im = im.filter(ImageFilter.GaussianBlur(3)).resize((S, S), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255; y, x = np.mgrid[0:S, 0:S] / S; v = 1 - 0.5 * ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 2
        a = a * v[..., None] * (0.9 + 0.15 * fbm(S, 32, 2, i)[..., None]) * np.array([1.0, 0.95, 0.85])
        A.paste(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), ((i % 4) * S, (i // 4) * S))
    A.save(f'{OUT}/art_c.webp', 'WEBP', quality=85)


if __name__ == '__main__':
    import sys
    for f in (damask, check, rug, cake, paint, fabric, noise, foliage, decals, art):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
    print('painted')
