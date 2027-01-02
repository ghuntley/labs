"""Generated surfaces for Battle School and the hive: hull plating, deck plating, padded walls, the
Battle Room's wall grid, display screens, chitin and the Formic homeworld.  python surfaces.py"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def normals(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def cavity(h, k=2.5):
    """Occlusion from how far a texel sits below its surroundings at two scales."""
    n = h.shape[0] / 512
    return 1 - np.clip((blur(h, 4 * n) - h) * k + (blur(h, 16 * n) - h) * k * 0.5, 0, 0.75)


def out(name, col, h, rough, strength=4.0, size=512, metal=None, fine=None):
    """col: albedo, h: height 0..1, rough: roughness, metal: bare-metal mask, fine: detail for normals only.
    _n packs normal x, y and roughness; _h packs height, cavity occlusion and the metal mask."""
    h = np.clip(blur(h, 0.8), 0, 1)
    n = normals(h + (0 if fine is None else fine), strength)
    ao = cavity(h)
    save_img(col * (0.6 + 0.4 * ao)[..., None], f'tex/{name}.webp', 80)
    save_img(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(rough, 0, 1)], -1), f'tex/{name}_n.webp', 82, size)
    m = np.zeros_like(h) if metal is None else metal
    save_img(np.stack([h, ao, np.clip(m, 0, 1)], -1), f'tex/{name}_h.webp', 88, min(size, 512))


def scratches(n, seed, count=160, length=60):
    r = np.random.default_rng(seed); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.uniform(0, n, 2); a = r.uniform(0, np.pi); L = r.uniform(0.2, 1) * length; v = int(r.uniform(90, 255))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([x + ox, y + oy, x + ox + np.cos(a) * L, y + oy + np.sin(a) * L * 0.6], fill=v, width=1)
    return np.asarray(im, float) / 255


def split(rng, x, y, w, h, depth, acc, minsz=96):
    if depth == 0 or (w < minsz * 2 and h < minsz * 2) or (depth < 3 and rng.random() < 0.2): acc.append((x, y, w, h)); return
    k = rng.choice([0.25, 0.5, 0.5, 0.75])
    if w >= minsz * 2 and (w >= h or h < minsz * 2):
        c = max(minsz, int(np.clip(w * k, minsz, w - minsz)) // 16 * 16); split(rng, x, y, c, h, depth - 1, acc, minsz); split(rng, x + c, y, w - c, h, depth - 1, acc, minsz)
    else:
        c = max(minsz, int(np.clip(h * k, minsz, h - minsz)) // 16 * 16); split(rng, x, y, w, c, depth - 1, acc, minsz); split(rng, x, y + c, w, h - c, depth - 1, acc, minsz)


def hull(name='hull', seed=3, n=1024, busy=1.0):
    """Painted plating: chamfered panels at several depths, hatches, louvres, bolts and chipped edges."""
    rng = np.random.default_rng(seed); acc = []
    for i in range(2):
        for j in range(2): split(rng, i * 512, j * 512, 512, 512, 4, acc, 128)
    H = np.zeros((n, n)); T = np.ones((n, n)); R = np.full((n, n), 0.5); E = np.zeros((n, n)); M = np.zeros((n, n))
    for x, y, w, h in acc:
        yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float)
        lvl = rng.uniform(0.62, 0.95); p = np.clip((e - 1.5) / 7, 0, 1) * lvl; t = np.full((h, w), rng.uniform(0.86, 1.08)); r = np.full((h, w), rng.uniform(0.36, 0.6))
        ed = ss(16, 5, e) * (e > 2); m = np.zeros((h, w))
        kind = rng.random()
        if kind < 0.24 * busy:  # inset hatch with a raised lip
            ins = ss(22, 28, e); p -= ins * 0.28; t *= 1 - ins * 0.1; ed = np.maximum(ed, ss(8, 0, np.abs(e - 22)))
            if w > 200 and h > 160:  # handle recess
                q = np.maximum(np.abs(xx - w / 2) - 30, np.abs(yy - h / 2) - 8); p -= ss(2, -3, q) * 0.25; t *= 1 - ss(2, -3, q) * 0.5
        elif kind < 0.38 * busy and w > 120 and h > 120:  # louvres
            q = (e > 26) & (yy > h * 0.22) & (yy < h * 0.78); sl = ((yy % 16) / 16.0)
            p = np.where(q, 0.15 + sl * 0.45, p); t = np.where(q, 0.3 + sl * 0.35, t); m = np.where(q, 0.8, m); r = np.where(q, 0.45, r)
        elif kind < 0.48 * busy:  # painted stripe
            q = (yy > h - 44) & (yy < h - 30) & (e > 14); t = np.where(q, 0.55, t)
        elif kind < 0.6 * busy:  # raised ribs
            q = (e > 20) & (((xx // 14) % 2) == 0) & (yy < 70) & (xx < w * 0.65); t = np.where(q, 0.6, t); p = np.where(q, p - 0.18, p)
        elif kind < 0.7 * busy:  # bolted access plate
            q = np.maximum(np.abs(xx - w / 2) - w * 0.28, np.abs(yy - h / 2) - h * 0.25); pl = ss(3, -3, q); p = p + pl * 0.08; t = t * (1 - pl * 0.12); ed = np.maximum(ed, ss(6, 0, np.abs(q)))
        for cx, cy in ((14, 14), (w - 15, 14), (14, h - 15), (w - 15, h - 15)):  # bolts
            d = np.hypot(xx - cx, yy - cy); b = ss(5, 3, d); p = p + b * 0.06 - ss(7, 5.5, d) * (1 - b) * 0.08; t = t * (1 - b * 0.2); m = np.maximum(m, b)
        H[y:y + h, x:x + w] = p; T[y:y + h, x:x + w] = t; R[y:y + h, x:x + w] = r; E[y:y + h, x:x + w] = ed; M[y:y + h, x:x + w] = m
    grime = norm01(spectral(n, 2.4, seed + 1, lo=3)); fine = spectral(n, 1.2, seed + 2, lo=60); streak = spectral(n, 2, seed + 3, lo=6, aniso=(1, 10))
    chip = ss(0.55, 0.7, E * (0.45 + 0.5 * norm01(spectral(n, 1.8, seed + 4, lo=12)) * 1.6))
    scr = scratches(n, seed + 5, 220, 70) * (H > 0.4)
    seam = 0.4 + 0.6 * ss(0, 0.5, H)
    dirt = ss(0.55, 0.9, grime) * 0.6 + np.clip((blur(H, 10) - H) * 2, 0, 0.5)
    L = 0.72 * T * seam * (0.92 + 0.12 * grime) * (1 + 0.02 * fine) * (1 - 0.05 * np.clip(streak, 0, 3)) * (1 - 0.25 * dirt)
    col = np.stack([L * 0.98, L, L * 1.03], -1) * (1 - dirt[..., None] * np.array([0, 0.04, 0.1]))
    bare = np.clip(np.maximum(chip, scr * 0.7), 0, 1)
    col = col * (1 - bare[..., None]) + np.array([0.86, 0.87, 0.88]) * bare[..., None]
    out(name, col, H - scr * 0.02, R + (grime - 0.5) * 0.25 + (1 - seam) * 0.4 + dirt * 0.2 - bare * 0.2, 5, 1024, np.maximum(M, bare), fine * 0.004)


def deck(n=1024):
    """Framed floor plates with raised diamond tread, worn bright on top."""
    y, x = np.mgrid[0:n, 0:n].astype(float); c = 512
    u, v = x % c, y % c; e = np.minimum(np.minimum(u, c - 1 - u), np.minimum(v, c - 1 - v))
    a, b = (x + y) / (n / 22), (x - y) / (n / 22); fa, fb = a % 1 - .5, b % 1 - .5; alt = ((np.floor(a) + np.floor(b)) % 2) == 0
    bump = np.where(alt, np.hypot(fa * 1.2, fb * 4), np.hypot(fa * 4, fb * 1.2)); bump = ss(0.62, 0.36, bump) * ss(30, 40, e)
    H = np.clip((e - 2) / 8, 0, 1) * 0.62 + bump * 0.3 - ss(26, 30, e) * 0.08
    for cx in (18, c - 19):
        for cy in (18, c - 19): d = np.hypot(u - cx, v - cy); H += ss(8, 5, d) * 0.15
    g = norm01(spectral(n, 2.3, 9, lo=3)); f = spectral(n, 1.2, 10, lo=50); scr = scratches(n, 11, 300, 90)
    worn = np.clip(bump * ss(0.3, 0.7, g) + scr * 0.5 + ss(14, 6, e) * (e > 3) * 0.6, 0, 1)
    L = (0.56 + 0.2 * worn) * (0.45 + 0.55 * ss(0, 8, e)) * (0.85 + 0.25 * g) * (1 + 0.03 * f)
    out('deck', np.stack([L, L, L * 1.02], -1), H, 0.6 - worn * 0.28 + (g - .5) * .25, 5, 512, 0.35 + worn * 0.65, f * 0.006)


def padded(n=1024):
    """Quilted wall padding with stitched seams."""
    y, x = np.mgrid[0:n, 0:n] / n; k = 4
    u, v = (x * k) % 1, (y * k) % 1; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    H = ss(0.0, 0.22, e) ** 0.6 * 0.95
    along = np.where(np.minimum(u, 1 - u) < np.minimum(v, 1 - v), v, u)
    stitch = (np.abs(e - 0.07) < 0.006) & ((along * 40) % 1 < 0.6)
    f = spectral(n, 1.0, 21, lo=80); g = norm01(spectral(n, 2.5, 22, lo=3)); wr = spectral(n, 2.2, 23, lo=10, hi=60)
    weave = np.sin(x * n * 1.57) * np.sin(y * n * 1.57)
    L = 0.74 * (0.65 + 0.35 * H) * (1 + 0.03 * f) * (0.95 + 0.08 * g) * (1 - 0.25 * stitch)
    out('padded', np.stack([L, L, L], -1), H + wr * 0.02 * H - stitch * 0.05, np.full((n, n), 0.85) + (g - .5) * .1, 8, 512, None, f * 0.008 + weave * 0.006)


def chitin(n=1024):
    """Overlapping plates of grown shell, ridged and pitted."""
    d1, d2, idm = worley(n, 9, 5); w = spectral(n, 2.6, 6, lo=2); w2 = spectral(n, 2.6, 7, lo=2)
    edge = warp(d2 - d1, w * 28, w2 * 28); core = warp(d1, w * 28, w2 * 28)
    f = spectral(n, 1.6, 8, lo=16); g = norm01(spectral(n, 2.4, 12, lo=3))
    rings = np.sin(core * 40 + f * 1.5) * 0.5 + 0.5
    p1, _, _ = worley(n, 48, 13); pits = ss(0.3, 0.1, p1) * ss(0.4, 0.7, g)
    H = ss(0.0, 0.55, edge) * 0.72 + g * 0.18 + rings * 0.06 * ss(0.1, 0.4, edge) - pits * 0.06 + 0.04
    base = np.array([0.62, 0.52, 0.42]); dark = np.array([0.28, 0.22, 0.18])
    col = dark + (base - dark) * ss(0.05, 0.7, H)[..., None]; col *= (0.85 + 0.3 * g)[..., None] * (0.94 + 0.1 * rings)[..., None]
    out('chitin', col, H, 0.32 + 0.45 * (1 - H) + (g - .5) * .2, 10, 512, None, f * 0.02)


def grid(n=1024):
    """The Battle Room wall: a lattice of deep square cells with handholds."""
    y, x = np.mgrid[0:n, 0:n].astype(float); c = 256
    u, v = x % c, y % c; e = np.minimum(np.minimum(u, c - 1 - u), np.minimum(v, c - 1 - v))
    frame = 1 - np.clip((e - 14) / 12, 0, 1)
    cell = ((x // c) * 3 + (y // c) * 5) % 4
    inner = 0.3 + 0.08 * (cell == 1) - 0.12 * (cell == 2)
    q = np.minimum(np.minimum(u - 60, c - 60 - u), np.minimum(v - 60, c - 60 - v))
    plate = np.clip(q / 8, 0, 1) * (cell != 3)
    slat = ((v % 20) / 20) * (q > 0) * (cell == 3)
    H = np.maximum(frame, inner + plate * 0.22 + slat * 0.25)
    H -= (1 - ss(0, 4, e)) * 0.25  # seam down the middle of each strut
    for cx in (40, c - 41):
        for cy in (40, c - 41): H += ss(7, 4, np.hypot(u - cx, v - cy)) * 0.2
    g = norm01(spectral(n, 2.3, 41, lo=3)); f = spectral(n, 1.2, 42, lo=60)
    chip = ss(0.6, 0.75, ss(8, 0, np.abs(e - 16)) * norm01(spectral(n, 1.8, 43, lo=10)) * 1.5)
    L = (0.42 + 0.36 * frame + 0.1 * plate) * (0.9 + 0.16 * g) * (1 + 0.02 * f) + chip * 0.15
    out('grid', np.stack([L * 0.97, L, L * 1.05], -1), H, 0.5 + (g - .5) * .25 - frame * 0.1, 5, 512, 0.3 + 0.4 * frame + chip, f * 0.005)


def screens():
    """Four display faces in one atlas: radar, telemetry, star chart, text."""
    rng = np.random.default_rng(4); N = 1024; im = Image.new('RGB', (N, N), (4, 10, 16)); d = ImageDraw.Draw(im)
    C, A, G = (80, 200, 255), (255, 170, 60), (110, 240, 150)
    dim = lambda c, k=0.35: tuple(int(v * k) for v in c)
    for q in range(4):
        X, Y = (q % 2) * 512, (q // 2) * 512; c = [C, A, C, G][q]
        d.rectangle([X + 8, Y + 8, X + 503, Y + 503], outline=dim(c, .6), width=3)
        d.rectangle([X + 20, Y + 20, X + 200, Y + 36], fill=dim(c, .8))
        for i in range(6): d.rectangle([X + 300 + i * 32, Y + 22, X + 322 + i * 32, Y + 34], fill=dim(c, .3 + .7 * rng.random()))
        for i in range(1, 12): d.line([X + i * 42, Y + 50, X + i * 42, Y + 495], fill=dim(c, .12)); d.line([X + 16, Y + 50 + i * 37, X + 495, Y + 50 + i * 37], fill=dim(c, .12))
        if q == 0:
            cx, cy = X + 256, Y + 275
            for r in (60, 120, 180, 205): d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=dim(c, .7), width=2)
            d.line([cx - 210, cy, cx + 210, cy], fill=dim(c, .5)); d.line([cx, cy - 210, cx, cy + 210], fill=dim(c, .5))
            d.pieslice([cx - 205, cy - 205, cx + 205, cy + 205], -60, -30, fill=dim(c, .3))
            for _ in range(22):
                a, r = rng.uniform(0, 6.28), rng.uniform(30, 195); px, py = cx + r * np.cos(a), cy + r * np.sin(a); d.rectangle([px - 4, py - 4, px + 4, py + 4], fill=A if rng.random() < .4 else G)
        elif q == 1:
            for k in range(3):
                v = 0; pts = []
                for i in range(60): v = v * 0.9 + rng.normal() * 8; pts.append((X + 30 + i * 7.6, Y + 110 + k * 90 + v))
                d.line(pts, fill=[A, C, G][k], width=3)
            for i in range(16): h = rng.uniform(20, 120); d.rectangle([X + 34 + i * 28, Y + 480 - h, X + 52 + i * 28, Y + 480], fill=dim(A, .8))
        elif q == 2:
            pts = [(X + rng.uniform(40, 470), Y + rng.uniform(70, 470)) for _ in range(26)]
            for i, p in enumerate(pts):
                for o in sorted(pts, key=lambda o: (o[0] - p[0]) ** 2 + (o[1] - p[1]) ** 2)[1:3]: d.line([p, o], fill=dim(c, .45), width=2)
                r = rng.uniform(3, 9); d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=A if i % 5 == 0 else c)
            for r in (40, 70, 100): d.ellipse([X + 256 - r * 1.6, Y + 270 - r, X + 256 + r * 1.6, Y + 270 + r], outline=dim(A, .6), width=2)
        else:
            for i in range(24):
                xx = X + 30 + (i % 7 == 0) * 0
                for _ in range(rng.integers(2, 7)):
                    w = rng.uniform(20, 90)
                    if xx + w > X + 480: break
                    d.rectangle([xx, Y + 60 + i * 17, xx + w, Y + 68 + i * 17], fill=dim(c, .5 + .5 * rng.random())); xx += w + 12
    glow = np.asarray(im.filter(ImageFilter.GaussianBlur(6)), float) / 255; a = np.asarray(im, float) / 255
    a = a + glow * 0.8; a[::4] *= 0.8
    save_img(a, 'tex/screen.webp', 85)


def homeworld():
    n = 1024; w = spectral(n, 2.8, 31, lo=2); w = warp(w, spectral(n, 3, 32, lo=2) * 40, spectral(n, 3, 33, lo=2) * 40)
    h = norm01(w); f = norm01(spectral(n, 1.8, 34, lo=8))
    sea, low, high, ice = np.array([.08, .2, .2]), np.array([.42, .38, .22]), np.array([.55, .42, .3]), np.array([.85, .85, .8])
    land = ss(0.48, 0.52, h)[..., None]
    col = sea * (0.7 + 0.6 * h[..., None]) * (1 - land) + (low + (high - low) * ss(0.55, 0.85, h)[..., None]) * (0.75 + 0.5 * f[..., None]) * land
    y = np.abs(np.linspace(-1, 1, n))[:, None] + (f - .5) * .2; col = col + (ice - col) * ss(0.8, 0.9, y)[..., None]
    cl = norm01(warp(spectral(n, 2.6, 35, lo=3, aniso=(2, 1)), w * 20, w * 10)); col = col + (0.9 - col) * (ss(0.6, 0.9, cl) * 0.6)[..., None]
    save_img(col, 'tex/homeworld.webp', 82, (1024, 512))


def baked():
    path = os.path.join(HERE, '../../../games/enders-game/js/gfx/baked.js'); lines = open(path).read().split('\n')
    i = next(i for i, l in enumerate(lines) if l.startswith('export const ALBEDO'))
    A = json.loads(lines[i].split('=', 1)[1].strip().rstrip(';'))
    for name in ('hull', 'deck', 'padded', 'chitin', 'grid'):
        a = np.asarray(Image.open(f'{OUT}/tex/{name}.webp').convert('RGB').resize((128, 128)), float) / 255; a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        A[name] = [round(float(v), 3) for v in a.reshape(-1, 3).mean(0)]
    lines[i] = f'export const ALBEDO = {json.dumps(A)};'; open(path, 'w').write('\n'.join(lines))


if __name__ == '__main__':
    hull(); deck(); padded(); chitin(); grid(); screens(); homeworld(); baked()
