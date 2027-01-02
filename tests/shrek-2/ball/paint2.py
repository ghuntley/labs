"""Richer painted textures for act 3: the stage backdrop and a second foliage atlas.
Run through paint.py, or directly: python3 tests/shrek-2/ball/paint2.py [name...]"""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from paint import C, arr, noise, img, save, blur, strokes, SHARED, TAU


def fbm(w, h, cx, cy, seed=0, octaves=5):
    """Anisotropic value noise."""
    rng = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        nx, ny = max(2, int(cx * 2 ** o)), max(2, int(cy * 2 ** o))
        g = rng.random((ny + 1, nx + 1)).astype(np.float32)
        out += amp * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC), np.float32); tot += amp; amp *= 0.5
    return out / tot


def ramp(t, stops):
    xs = [s[0] for s in stops]; cs = np.array([arr(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1).astype(np.float32)


def mixc(a, b, t, k=1.0):
    a, b = C(a), C(b); t = max(0, min(1, t))
    return tuple(int(max(0, min(255, (a[i] + (b[i] - a[i]) * t) * k))) for i in range(3)) + (255,)


# ------------------------------------------------------------------ backdrop
def backdrop():
    """A romantic dusk landscape painted on the stage cloth. The cloth spans the arch, so the top corners are hidden."""
    W, H = 2048, 1024; rng = random.Random(11)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); y /= H; x /= W
    HZ = 0.6; SX = 0.44
    col = ramp(y / HZ, [(0, '#2e2a5e'), (0.3, '#5c4284'), (0.55, '#a05a8c'), (0.78, '#e0847c'), (0.93, '#f8b07a'), (1.0, '#ffd49a')])
    d2 = ((x - SX) * 2.0) ** 2 + (y - HZ + 0.02) ** 2
    col += np.exp(-d2 * 6)[..., None] * arr('#ffb878') * 0.45 + np.exp(-d2 * 60)[..., None] * arr('#fff0c0') * 0.6
    # layered clouds, lit from below
    for seed, (cx, cy, lo, hi, k) in enumerate(((3, 9, 0.05, 0.55, 0.9), (5, 16, 0.2, 0.6, 0.7), (2, 6, 0.0, 0.35, 0.6))):
        n = fbm(W, H, cx, cy, 30 + seed, 6); warp = fbm(W, H, 4, 4, 50 + seed, 3)
        band = np.clip((y - lo) * 8, 0, 1) * np.clip((hi - y) * 8, 0, 1)
        m = np.clip((n + (warp - 0.5) * 0.4 - 0.5) * 5, 0, 1) * band * k
        under = np.clip((n - np.roll(n, -int(H * 0.03), 0)) * 9 + 0.35, 0, 1)
        body = ramp(y / HZ, [(0, '#3c3268'), (0.5, '#7c4c80'), (1, '#b86a78')])
        lit = ramp(y / HZ, [(0, '#c07aa0'), (0.5, '#f0908c'), (1, '#ffc890')])
        cc = body * (1 - under[..., None]) + lit * under[..., None]
        col = col * (1 - m[..., None]) + cc * m[..., None]
    haze = ramp(y / HZ, [(0.8, '#e0908a'), (1, '#f4b48c')])

    def ridge(base, amp, f, seed, c0, c1, mist=0.5, rough=0.5):
        nonlocal col
        r = np.random.default_rng(seed); xs = np.linspace(0, 1, W); h = np.zeros(W)
        for o in range(6):
            n = int(f * 2 ** o) + 2; h += np.interp(xs, np.linspace(0, 1, n), r.random(n) - 0.5) * (rough ** o)
        top = base + amp * h
        m = np.clip((y - top[None]) * H / 1.5, 0, 1)[..., None]
        depth = np.clip((y - top[None]) / 0.12, 0, 1)[..., None]
        tex = fbm(W, H, 40, 20, seed, 4)[..., None]
        cc = (arr(c0) * (1 - depth) + arr(c1) * depth) * (0.85 + 0.3 * tex)
        cc = cc * (1 - mist * depth) + haze * mist * depth
        col = col * (1 - m) + cc * m
        return top
    ridge(0.52, 0.16, 4, 1, '#9a6c94', '#c88a90', 0.7, 0.55)
    ridge(0.56, 0.1, 6, 2, '#7a5c84', '#a87a90', 0.6)
    ridge(0.6, 0.07, 5, 3, '#5a5274', '#7c6884', 0.5)
    # lake mirroring the sky
    LY = 0.635
    sky = col[::-1]; sh = int((1 - 2 * LY) * H); refl = np.roll(sky, -sh, 0)
    rip = fbm(W, H, 12, 160, 7, 3)
    idx = np.clip((np.arange(W)[None] + (rip - 0.5) * 60).astype(int), 0, W - 1)
    lake = np.take_along_axis(refl, idx[..., None].repeat(3, 2), 1) * (0.72 + 0.25 * rip[..., None])
    lake = lake * 0.8 + arr('#4a3c64') * 0.2
    glit = np.exp(-((x - SX) / (0.03 + (y - LY).clip(0) * 0.5)) ** 2) * np.clip((rip - 0.5) * 5, 0, 1)
    lake += glit[..., None] * arr('#ffd8a0') * 0.8
    m = np.clip((y - LY) * H / 2, 0, 1)[..., None]; col = col * (1 - m) + lake * m

    im = img(col).convert('RGBA'); d = ImageDraw.Draw(im, 'RGBA')

    def dabs(cx, cy, rx, ry, n, q, dark, light, lx=0.6, ly=-0.7, k=1.0):
        """A clump of foliage built from many small dabs, shaded by where each sits in the clump."""
        P = []
        for _ in range(n):
            a = rng.uniform(0, TAU); r = rng.random() ** 0.55
            u, v = math.cos(a) * r, math.sin(a) * r
            P.append((u * lx + v * ly + rng.uniform(-0.5, 0.5), u, v))
        P.sort()
        for l, u, v in P:
            px, py = cx + u * rx, cy + v * ry; s = q * rng.uniform(0.6, 1.4)
            c = mixc(dark, light, 0.45 + l * 0.7, k * rng.uniform(0.9, 1.1))
            d.ellipse([px - s * 1.3, py - s * 0.8, px + s * 1.3, py + s * 0.8], fill=c)

    def tree(x0, y0, h, dark, light, bark='#3a2c30', lx=0.7, spread=1.0):
        w = h * 0.035; lean = rng.uniform(-0.05, 0.05) * h
        pts = [(x0 + lean * (i / 6) ** 2 + math.sin(i * 1.3 + x0) * w * 0.4, y0 - h * 0.6 * i / 6) for i in range(7)]
        for i in range(6):
            d.line([pts[i], pts[i + 1]], fill=C(bark), width=max(2, int(w * (2.2 - i * 0.25))))
            d.line([(pts[i][0] + lx * w * 0.7, pts[i][1]), (pts[i + 1][0] + lx * w * 0.7, pts[i + 1][1])], fill=mixc(bark, light, 0.35), width=max(1, int(w * 0.5)))
        cl = []
        for i in range(9):
            a = -math.pi / 2 + (i - 4) * 0.36 + rng.uniform(-0.15, 0.15); L = h * rng.uniform(0.22, 0.36) * spread
            sx, sy = pts[4 + i % 3]; ex, ey = sx + math.cos(a) * L * 1.2, sy + math.sin(a) * L - h * 0.05
            mx, my = (sx + ex) / 2 + rng.uniform(-1, 1) * w * 2, (sy + ey) / 2
            d.line([(sx, sy), (mx, my), (ex, ey)], fill=C(bark), width=max(1, int(w * 0.7)), joint='curve')
            cl.append((ex, ey, h * rng.uniform(0.1, 0.16)))
            cl.append(((mx + ex) / 2, (my + ey) / 2 - h * 0.04, h * rng.uniform(0.08, 0.12)))
        cl.sort(key=lambda c: -c[1])
        for cx, cy, r in cl:
            k = 0.8 + 0.35 * max(0, min(1, (y0 - cy) / h))
            dabs(cx, cy, r * 1.25, r * 0.9, int(60 + r * 3), max(2, h * 0.012), dark, light, lx, -0.7, k)

    def cypress(x0, y0, h, dark, light, lx=0.7):
        for i in range(int(h * 1.5)):
            t = rng.random(); w = h * 0.09 * math.sin(min(1, t * 1.1 + 0.08) * math.pi) ** 0.8
            u = rng.uniform(-1, 1); px, py = x0 + u * w, y0 - t * h; s = max(1.5, h * 0.018)
            d.ellipse([px - s, py - s * 1.6, px + s, py + s * 1.6], fill=mixc(dark, light, 0.4 + u * lx * 0.6 + rng.uniform(-0.2, 0.2)))

    def meadow(pts, c0, c1, n=3000, q=6):
        d.polygon(pts + [(pts[-1][0], H), (pts[0][0], H)], fill=C(c0))
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        for _ in range(n):
            px = rng.uniform(xs[0], xs[-1]); top = float(np.interp(px, xs, ys)); t = rng.random() ** 1.8; py = top + t * (H - top)
            s = q * (0.5 + t * 1.5) * rng.uniform(0.7, 1.3)
            d.ellipse([px - s * 2, py - s * 0.5, px + s * 2, py + s * 0.5], fill=mixc(c1, c0, t * 1.3 + rng.uniform(-0.25, 0.25)))

    # far shore treeline
    for i in range(90):
        px = rng.uniform(0, W)
        if abs(px / W - SX) < 0.08 and rng.random() < 0.8: continue
        r = rng.uniform(8, 22); dabs(px, H * LY - r * 0.5, r * 1.4, r, 30, 3, '#4c4468', '#8a6c88')
    # a far castle on the ridge
    cx, cy = W * 0.3, H * 0.6
    for dx, w, h in ((-40, 16, 50), (-18, 22, 80), (6, 26, 120), (30, 18, 70), (48, 14, 46), (0, 110, 34)):
        d.rectangle([cx + dx - w / 2, cy - h, cx + dx + w / 2, cy + 30], fill=C('#7c6488'))
        d.rectangle([cx + dx + w * 0.15, cy - h, cx + dx + w / 2, cy + 30], fill=C('#b08494'))
        if w < 60: d.polygon([(cx + dx - w * 0.7, cy - h), (cx + dx + w * 0.7, cy - h), (cx + dx, cy - h - w * 2.2)], fill=C('#6a5884'))
    for _ in range(8):
        px, py = cx + rng.uniform(-45, 50), cy - rng.uniform(5, 90); d.rectangle([px, py, px + 3, py + 6], fill=C('#ffd890'))
    for i in range(30):
        r = rng.uniform(10, 20); dabs(cx + rng.uniform(-90, 90), cy + 20 + rng.uniform(0, 20), r * 1.5, r, 30, 3.5, '#4c4468', '#8a6c88')

    # headland with a round temple
    head = [(W * (0.4 + i / 60 * 0.6), H * (1.05 - 0.47 * (1 - (1 - min(1, i / 30)) ** 2.2) + 0.004 * math.sin(i))) for i in range(61)]
    tx, ty = W * 0.69, float(np.interp(W * 0.69, [p[0] for p in head], [p[1] for p in head])) + 14
    for dx, h in ((-150, 150), (-125, 110), (140, 170), (165, 120), (200, 190), (260, 140)):
        px = tx + dx; cypress(px, float(np.interp(px, [p[0] for p in head], [p[1] for p in head])) + 12, h, '#2e3444', '#7a7068', -0.8)
    meadow(head, '#3a4a48', '#8a8068', 6000, 5)
    s = 170; lit, mid, shd = '#ffd8b0', '#c89898', '#6e5470'
    for i in range(3):
        w = s * (0.72 - i * 0.06); yy = ty - i * 11
        d.rectangle([tx - w, yy - 11, tx + w, yy], fill=C(mid)); d.rectangle([tx - w, yy - 11, tx - w * 0.2, yy], fill=C(lit)); d.rectangle([tx + w * 0.5, yy - 11, tx + w, yy], fill=C(shd))
    base = ty - 33; ch = s * 0.85
    def column(a, back):
        px = tx + math.cos(a) * s * 0.52; w = 9
        if back: d.rectangle([px - w, base - ch, px + w, base], fill=mixc(shd, mid, 0.3)); return
        for j in range(6):
            t = j / 5; d.rectangle([px - w + t * w * 1.7, base - ch, px - w + t * w * 1.7 + 4, base], fill=mixc(lit, shd, t * 0.8 + (math.cos(a) + 1) * 0.2))
        d.rectangle([px - w - 4, base - ch, px + w + 4, base - ch + 8], fill=C(lit)); d.rectangle([px - w - 3, base - 7, px + w + 3, base], fill=C(mid))
    for i in range(5): column(math.pi * (1.1 + i * 0.2), True)
    for i in range(6): column(math.pi * (0.08 + i * 0.168), False)
    top = base - ch
    for j in range(20):
        t = j / 19; x0 = tx - s * 0.62 + t * s * 1.24
        d.rectangle([x0, top - 26, x0 + s * 0.07, top], fill=mixc(lit, shd, t))
    d.rectangle([tx - s * 0.66, top - 32, tx + s * 0.66, top - 25], fill=C(lit)); d.rectangle([tx - s * 0.62, top - 12, tx + s * 0.62, top - 9], fill=C(shd))
    for j in range(60):
        t = j / 59; u = t * 2 - 1; hh = s * 0.5 * math.sqrt(max(0, 1 - u * u)); x0 = tx + u * s * 0.56
        d.rectangle([x0 - 2, top - 30 - hh, x0 + 2, top - 30], fill=mixc(lit, shd, 0.5 + 0.6 * u))
    d.rectangle([tx - 8, top - 30 - s * 0.5 - 22, tx + 8, top - 30 - s * 0.5 + 4], fill=C(mid)); d.ellipse([tx - 7, top - 30 - s * 0.5 - 34, tx + 7, top - 30 - s * 0.5 - 20], fill=C('#ffd070'))

    # near banks
    left = [(W * i / 40 * 0.62, H * (0.74 + 0.3 * (i / 40) ** 1.6 + 0.01 * math.sin(i * 0.7))) for i in range(41)]
    right = [(W * (0.4 + i / 40 * 0.6), H * (1.05 - 0.25 * (i / 40) ** 0.8 + 0.01 * math.sin(i))) for i in range(41)]
    for fx, h in ((0.3, 150), (0.34, 110), (0.25, 200)):
        tree(W * fx, float(np.interp(W * fx, [p[0] for p in left], [p[1] for p in left])) + 20, h, '#2c3a40', '#8a8468')
    meadow(left, '#2a3c34', '#7a7a58', 5000, 7); meadow(right, '#283a32', '#74765a', 5000, 7)
    for fx, h, lx in ((0.17, 520, 0.8), (0.07, 760, 0.8), (0.85, 560, -0.8), (0.95, 800, -0.8)):
        tree(W * fx, H * 1.0, h, '#1e2c2c', '#7c7a58', '#2a2028', lx, 1.1)
    for i in range(40):
        px = rng.choice([rng.uniform(0, 0.35), rng.uniform(0.62, 1)]) * W; r = rng.uniform(30, 70)
        dabs(px, H * rng.uniform(0.93, 1.0), r * 1.4, r, 160, 7, '#1c2a28', '#6a7050', 0.7 if px < W / 2 else -0.7)
        for _ in range(14):
            qx, qy = px + rng.gauss(0, r * 0.6), H * 0.95 + rng.gauss(0, r * 0.4); q = rng.uniform(3, 6)
            d.ellipse([qx - q, qy - q, qx + q, qy + q], fill=C(rng.choice(['#e88aa0', '#f0d8c0', '#c85a78', '#f0c080'])))
    # birds
    for _ in range(9):
        bx, by, q = W * rng.uniform(0.36, 0.6), H * rng.uniform(0.25, 0.42), rng.uniform(6, 12)
        d.line([(bx - q, by - q * 0.4), (bx, by), (bx + q, by - q * 0.4)], fill=C('#3a2c50', 200), width=3)
    im = strokes(im.filter(ImageFilter.GaussianBlur(0.8)), 14000, 3, 16, 4, 0.22)
    a = np.asarray(im, np.float32) / 255
    # canvas weave and the soft falloff of stage light
    weave = 1 + 0.025 * np.sin(x * W * 1.3)[..., None] * np.sin(y * H * 1.3)[..., None]
    vig = 1 - 0.35 * np.clip(((x - 0.5) * 1.6) ** 2 + ((y - 0.6) * 1.2) ** 2, 0, 1)[..., None]
    save('backdrop', img(a * weave * vig).resize((1536, 768), Image.LANCZOS))


# ------------------------------------------------------------------ second foliage atlas
def blade(d, x, y, L, W, an, c, shade=None, vein=None, lobes=0):
    ca, sa = math.cos(an), math.sin(an)
    def side(s):
        out = []
        for i in range(13):
            t = i / 12; w = math.sin(t * math.pi) ** 0.75 * W
            if lobes: w *= 0.72 + 0.28 * abs(math.sin(t * math.pi * lobes))
            out.append((x + ca * L * t - sa * w * s, y + sa * L * t + ca * w * s))
        return out
    A, B = side(1), side(-1)
    d.polygon(A + B[::-1], fill=c)
    if shade: d.polygon(B, fill=shade)
    if vein: d.line([x, y, x + ca * L * 0.85, y + sa * L * 0.85], fill=vein, width=2)


def gcol(v, hue=0.0):
    return (int(255 * min(1, v * (0.86 + hue))), int(255 * min(1, v)), int(255 * min(1, v * 0.7)), 255)


def bloom(d, x, y, q, rng, c=(255, 255, 255)):
    """A rose seen from above, in near white so vertex colour tints it."""
    for ring, (k, n, v) in enumerate(((1.0, 6, 0.95), (0.75, 5, 0.85), (0.52, 5, 0.75), (0.3, 4, 0.62))):
        ph = rng.uniform(0, TAU)
        for i in range(n):
            a = ph + TAU * i / n; r = q * k * 0.45; px, py = x + math.cos(a) * q * k * 0.55, y + math.sin(a) * q * k * 0.55
            cc = tuple(int(u * v * rng.uniform(0.92, 1.05)) if u * v < 240 else int(u * v) for u in c)
            d.ellipse([px - r, py - r, px + r, py + r], fill=cc + (255,), outline=tuple(int(u * v * 0.7) for u in c) + (255,), width=2)


def sprays():
    """4x2 atlas. Row 0: oak spray, dense cluster, small-leaf cluster, ivy spray.
    Row 1: hanging ivy, white blooms (tinted per vertex), fern, grass tuft. Directional cells grow upward from the bottom centre."""
    S = 512; N = S * 2; A = Image.new('RGBA', (S * 4, S * 2), (150, 160, 130, 0))
    for k in range(8):
        rng = random.Random(70 + k); im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = S
        twig = (96, 80, 62, 255); tips = []

        def grow(x, y, an, L, w, depth):
            steps = 6
            for st in range(steps):
                an += rng.uniform(-0.18, 0.18); nx, ny = x + math.cos(an) * L / steps, y + math.sin(an) * L / steps
                if math.hypot(nx - c, ny - c) > S * 0.82 and k in (1, 2, 5): break
                if not (S * 0.2 < nx < N - S * 0.2 and ny > S * 0.2): break
                d.line([x, y, nx, ny], fill=twig, width=max(2, int(w * (1 - st / 8)))); x, y = nx, ny; tips.append((x, y, an))
                if depth and st in (1, 2, 3, 4):
                    grow(x, y, an + (1 if st % 2 else -1) * rng.uniform(0.5, 0.9), L * 0.5, w * 0.6, depth - 1)
        if k in (0, 3):
            grow(c, N - 20, -math.pi / 2, N * 0.75, 14, 2); grow(c, N * 0.85, -math.pi / 2 - 0.7, N * 0.5, 10, 1); grow(c, N * 0.85, -math.pi / 2 + 0.7, N * 0.5, 10, 1)
            n = 420 if k == 0 else 380
            for i in range(n):
                tx, ty, an = rng.choice(tips); v = 0.45 + 0.55 * (i / n) * rng.uniform(0.8, 1.15); hue = rng.uniform(-0.06, 0.12)
                L = (88 if k == 0 else 80) * rng.uniform(0.75, 1.2)
                blade(d, tx + rng.gauss(0, 26), ty + rng.gauss(0, 26), L, L * (0.3 if k == 0 else 0.42), an + rng.uniform(-1.1, 1.1), gcol(v, hue), gcol(v * 0.78, hue), gcol(v * 1.1, hue), 3 if k == 0 else 2)
        elif k in (1, 2, 5):
            for b in range(12): grow(c, c, b / 12 * TAU + rng.uniform(-.2, .2), S * rng.uniform(0.6, 0.85), 10, 1)
            n = {1: 800, 2: 1300, 5: 0}[k]
            for i in range(n):
                tx, ty, an = rng.choice(tips); x, y = tx + rng.gauss(0, 60), ty + rng.gauss(0, 60)
                if math.hypot(x - c, y - c) > S * 0.84: continue
                v = 0.42 + 0.58 * (i / n) * rng.uniform(0.8, 1.15); hue = rng.uniform(-0.06, 0.12); L = (74 if k == 1 else 48) * rng.uniform(0.7, 1.25)
                blade(d, x, y, L, L * 0.32, an + rng.uniform(-1.3, 1.3), gcol(v, hue), gcol(v * 0.78, hue), gcol(v * 1.08, hue) if k == 1 else None)
            if k == 5:
                im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
                for i in range(26):
                    a = i * 2.4; r = S * 0.68 * math.sqrt((26 - i) / 26); q = rng.uniform(70, 105)
                    v = int(200 + 55 * i / 26); bloom(d, c + math.cos(a) * r, c + math.sin(a) * r, q, rng, (v, v, v))
        elif k == 4:
            for s in range(7):
                x, y = N * (0.2 + s * 0.1) + rng.uniform(-20, 20), 10; L = N * rng.uniform(0.5, 0.92); ph = rng.uniform(0, 6)
                for i in range(40):
                    t = i / 40; nx = x + math.sin(t * 7 + ph) * 6; ny = y + L / 40
                    d.line([x, y, nx, ny], fill=twig, width=5); x, y = nx, ny
                    for _ in range(2 if t < 0.8 else 1):
                        v = rng.uniform(0.5, 1.0); l = rng.uniform(50, 80) * (1 - t * 0.5)
                        blade(d, x, y, l, l * 0.42, math.pi / 2 + rng.choice((-1, 1)) * rng.uniform(0.4, 1.3), gcol(v), gcol(v * 0.78), None, 2)
        elif k == 6:
            for f in range(7):
                a0 = -math.pi / 2 + (f - 3) * 0.36; L = N * (0.85 - abs(f - 3) * 0.15); x, y = c, N - 10; an = a0
                for i in range(30):
                    t = i / 30; an += (f - 3) * 0.012; nx, ny = x + math.cos(an) * L / 30, y + math.sin(an) * L / 30
                    d.line([x, y, nx, ny], fill=gcol(0.6), width=6); x, y = nx, ny
                    if t > 0.12:
                        l = 130 * math.sin(t * math.pi) ** 0.7 + 15; v = 0.55 + 0.45 * t
                        for s in (-1, 1): blade(d, x, y, l, 13, an + s * 1.1, gcol(v * rng.uniform(0.85, 1.05)), gcol(v * 0.8))
        else:
            for i in range(110):
                x0 = c + rng.gauss(0, 90); L = N * rng.uniform(0.35, 0.92); bend = (x0 - c) / 200 + rng.uniform(-0.4, 0.4); v = rng.uniform(0.5, 1.0)
                pts = [(x0 + bend * L * 0.45 * (t / 8) ** 2, N - 5 - L * t / 8) for t in range(9)]
                for j in range(8):
                    w = 14 * (1 - j / 8) + 2; d.line([pts[j], pts[j + 1]], fill=gcol(v * (0.55 + 0.5 * j / 8), rng.uniform(0, 0.15)), width=int(w))
        im = im.resize((S, S), Image.LANCZOS)
        a = np.asarray(im, np.float32) / 255; al = a[..., 3:]; mean = (a[..., :3] * al).sum((0, 1)) / max(al.sum(), 1)
        a[..., :3] = np.where(al > 0.05, a[..., :3], mean); a[:3, :, 3] = a[-3:, :, 3] = a[:, :3, 3] = a[:, -3:, 3] = 0
        A.paste(img(a), ((k % 4) * S, (k // 4) * S))
    A.save(os.path.join(SHARED, 'sprays.webp'), quality=85)


JOBS = dict(backdrop=backdrop, sprays=sprays)
if __name__ == '__main__':
    for j in sys.argv[1:] or JOBS:
        JOBS[j](); print('painted', j)
