"""Surface finish textures.
  python3 finish.py
relief.webp  16 layers of 256px: normal x, normal y, height. Layers 0-11 follow detail.webp; 12-15 finish plain surfaces.
wear.webp    tileable masks: smudges (r), scratches and chips (g), rain streaks (b).
decal_a.webp 4x4 atlas of decals with alpha; decal_n.webp their normals and roughness."""
import math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from pack import OUT
from fetch import TEX, CACHE, files, get

rng = np.random.default_rng(31)


def noise(n, f, aniso=(1, 1), m=None):
    m = m or n
    F = np.fft.fft2(rng.normal(size=(m, n)))
    ky = np.fft.fftfreq(m)[:, None] * m * aniso[0]; kx = np.fft.fftfreq(n)[None, :] * n * aniso[1]
    F *= np.exp(-(np.hypot(kx, ky) / f) ** 2)
    o = np.real(np.fft.ifft2(F)); return o / (o.std() + 1e-9)


def fbm(n, f=4, o=5, aniso=(1, 1)): return sum(noise(n, f * 2 ** i, aniso) * 0.55 ** i for i in range(o)) / 1.4
def norm01(a, k=0.16): a = (a - a.mean()) / (a.std() + 1e-9); return np.clip(0.5 + a * k, 0, 1)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def normals(h, k, wrap=True):
    """Tangent-space xy for a height field whose rows run downward in uv (v grows with row)."""
    mode = 'wrap' if wrap else 'nearest'
    gx = ndimage.sobel(h, 1, mode=mode) / 8 * k; gy = ndimage.sobel(h, 0, mode=mode) / 8 * k
    l = np.sqrt(gx ** 2 + gy ** 2 + 1)
    return np.dstack([-gx / l * 0.5 + 0.5, -gy / l * 0.5 + 0.5])


def cells(n, g, seed=0):
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(g), np.arange(g), indexing='ij'), -1) + r.random((g, g, 2))) / g
    yy, xx = np.mgrid[0:n, 0:n] / n; cy, cx = (yy * g).astype(int), (xx * g).astype(int)
    f1 = np.full((n, n), 9.); f2 = f1.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            iy, ix = (cy + dy) % g, (cx + dx) % g
            d = np.hypot((pts[iy, ix, 0] - yy + .5) % 1 - .5, (pts[iy, ix, 1] - xx + .5) % 1 - .5) * g
            f2 = np.where(d < f1, f1, np.minimum(f2, d)); f1 = np.minimum(f1, d)
    return f1, f2


def scanned(name, n=256):
    a = TEX[name]; f = files(a)
    nor = np.asarray(Image.open(get(f['nor_gl']['1k']['jpg']['url'], f'{a}_nor_gl.jpg')).convert('RGB').resize((n, n), Image.LANCZOS), float)
    h = np.asarray(Image.open(f'{OUT}/h_{name}.webp').convert('L').resize((n, n), Image.LANCZOS), float) / 255
    # scans are OpenGL (y up); these layers are read with v running down the rows
    return np.dstack([nor[..., 0] / 255, 1 - nor[..., 1] / 255, h])


def layer(h, k): return np.dstack([normals(h, k), h])


def relief():
    n = 256
    det = np.asarray(Image.open(f'{OUT}/detail.webp').convert('L'), float) / 255
    D = [det[i * n:(i + 1) * n] for i in range(len(det) // n)]
    stretch = lambda h, lo=2, hi=98: np.clip((h - np.percentile(h, lo)) / max(np.percentile(h, hi) - np.percentile(h, lo), 1e-6), 0, 1)
    soft = lambda h, s=0.8: ndimage.gaussian_filter(h, s, mode='wrap')
    yy, xx = np.mgrid[0:n, 0:n] / n
    L = [np.dstack([np.full((n, n), 0.5)] * 2 + [np.full((n, n), 1.0)])]
    L.append(layer(stretch(soft(D[1])), 5))            # 1 stone
    L.append(layer(stretch(soft(D[2])), 5))            # 2 wood
    L.append(layer(norm01(D[3], 0.2), 2.5))            # 3 metal
    L.append(scanned('bark'))                          # 4 bark
    L.append(layer(stretch(soft(D[5], 1.2)), 14))      # 5 leaf
    L.append(layer(norm01(D[6], 0.2), 4))              # 6 cloth
    L.append(layer(stretch(soft(D[7])), 6))            # 7 skin
    # 8 hull panels: grooves cut where the drawn seams run, with a bevel
    seam = (soft(D[8], 0.6) < 0.43).astype(float)
    groove = np.clip(ndimage.gaussian_filter(seam, 1.0, mode='wrap') * 2.2, 0, 1)
    L.append(layer(np.clip(0.9 + (soft(D[8], 3) - 0.5) * 1.5 - groove * 0.8, 0, 1), 5))
    L.append(scanned('rock'))                          # 9 rock
    L.append(scanned('castle'))                        # 10 brick
    L.append(layer(stretch(soft(D[11])), 8))           # 11 stripe
    # 12 painted plaster: orange peel and faint trowel marks
    L.append(layer(norm01(fbm(n, 24, 3) * 0.6 + fbm(n, 5, 3, (1, 0.5)) * 0.6, 0.18), 5))
    # 13 brushed and hammered metal
    f1, _ = cells(n, 10, 3)
    L.append(layer(norm01(noise(n, 70, (0.04, 1)) * 0.5 + (f1 - 0.5) * 1.6 + fbm(n, 6, 3) * 0.4, 0.16), 5))
    # 14 woven cloth
    w = np.sin(xx * 2 * np.pi * 64) * np.sin(yy * 2 * np.pi * 64)
    tw = ((np.floor(xx * 64) + np.floor(yy * 64)) % 2) * 2 - 1
    L.append(layer(norm01(soft(w * tw, 0.5) * 0.8 + fbm(n, 6, 3) * 0.5, 0.2), 5))
    # 15 polished: slow waviness only
    L.append(layer(norm01(fbm(n, 3, 3) + noise(n, 40) * 0.08, 0.2), 6))
    Image.fromarray(u8(np.concatenate(L))).save(f'{OUT}/relief.webp', quality=84)


def tiled_draw(n, fn, S=2):
    """Draw with wrap-around so strokes tile."""
    im = Image.new('L', (n * S, n * S)); d = ImageDraw.Draw(im)
    class W:
        def line(s, pts, fill, width):
            for ox in (-1, 0, 1):
                for oy in (-1, 0, 1): d.line([((x + ox) * n * S, (y + oy) * n * S) for x, y in pts], fill=fill, width=max(1, int(width * S)))
        def blob(s, x, y, r, fill):
            for ox in (-1, 0, 1):
                for oy in (-1, 0, 1): d.ellipse([(x + ox - r) * n * S, (y + oy - r) * n * S, (x + ox + r) * n * S, (y + oy + r) * n * S], fill=fill)
    fn(W())
    return np.asarray(im.resize((n, n), Image.LANCZOS), float) / 255


def wear():
    n = 512
    smudge = norm01(fbm(n, 3, 6) + 0.5 * fbm(n, 9, 3, (1, 0.4)), 0.22)

    def scratches(W):
        for _ in range(90):
            x, y = rng.random(2); a = rng.uniform(0, np.pi) if rng.random() < 0.5 else rng.normal(0.3, 0.25); L = rng.uniform(0.03, 0.22); bend = rng.normal(0, 0.6)
            pts = []
            for i in range(8):
                t = i / 7; b = a + bend * t; pts.append((x, y)); x += math.cos(b) * L / 7; y += math.sin(b) * L / 7
            W.line(pts, int(rng.uniform(90, 255)), rng.uniform(0.6, 1.6))
    scr = tiled_draw(n, scratches)
    f1, f2 = cells(n, 22, 8)
    chips = ss(0.55, 0.8, norm01(fbm(n, 14, 5), 0.2)) * 0.5
    g = np.clip(np.maximum(scr, chips * (0.5 + 0.5 * np.clip(f1, 0, 1))), 0, 1)
    # streaks run along v: long in y, narrow in x
    st = noise(n, 40, (14, 1)) * 0.7 + noise(n, 90, (10, 1)) * 0.4 + noise(n, 12, (6, 1)) * 0.6
    streak = np.clip(norm01(st, 0.24) * (0.55 + 0.9 * norm01(fbm(n, 3, 3), 0.25)), 0, 1)
    Image.fromarray(u8(np.dstack([smudge, g, streak]))).save(f'{OUT}/wear.webp', quality=86)


# ------------------------------------------------------------------ decals
N = 256
yy, xx = (np.mgrid[0:N, 0:N] + 0.5) / N * 2 - 1
rr = np.hypot(xx, yy)
EDGE = ss(1.0, 0.82, np.maximum(abs(xx), abs(yy)))


def canvas(fn, S=3):
    im = Image.new('L', (N * S, N * S)); fn(ImageDraw.Draw(im), N * S)
    return np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255


def crack_paths(d, S, x, y, a, L, w, depth=0):
    pts = [(x, y)]
    for i in range(int(L / 0.04)):
        a += rng.normal(0, 0.35); x += math.cos(a) * 0.04; y += math.sin(a) * 0.04
        if math.hypot(x, y) > 0.9: break
        d.line([((pts[-1][0] + 1) / 2 * S, (pts[-1][1] + 1) / 2 * S), ((x + 1) / 2 * S, (y + 1) / 2 * S)], fill=255, width=max(1, int(w * S * (1 - i * 0.04 / L * 0.7))))
        pts.append((x, y))
        if depth < 3 and rng.random() < 0.13: crack_paths(d, S, x, y, a + rng.choice([-1, 1]) * rng.uniform(0.5, 1.1), L * 0.5, w * 0.6, depth + 1)


def solid(c): return np.ones((N, N, 3)) * np.array(c, float) / 255
def blur(a, s): return ndimage.gaussian_filter(a, s)


def decals():
    out = []  # (rgb, alpha, height, rough, strength)
    add = lambda c, a, h, r=0.85, k=6: out.append((c, np.clip(a, 0, 1) * EDGE, h, np.broadcast_to(np.asarray(r, float), (N, N)), k))
    nz = lambda f=5, o=5: fbm(N, f, o)

    # 0 branching crack
    def c0(d, S):
        crack_paths(d, S, -0.85, 0.1, 0.0, 1.8, 0.012); crack_paths(d, S, -0.2, 0.05, 1.2, 0.8, 0.008, 1)
    m = canvas(c0); halo = blur(m, 5)
    add(solid((28, 24, 20)), np.maximum(m * 0.9, halo * 0.9), -blur(m, 1.0), 0.95, 10)
    # 1 star crack with chipped centre
    def c1(d, S):
        for i in range(7): crack_paths(d, S, 0, 0, i * 0.9 + rng.uniform(-0.3, 0.3), rng.uniform(0.5, 0.95), 0.011)
    m = canvas(c1); pit = ss(0.2, 0.12, rr + nz(8) * 0.06)
    add(solid((40, 35, 30)) * (1 + pit[..., None] * 1.5), np.maximum(m * 0.85, pit * 0.7), -blur(m, 1) - pit * 0.8, 0.95, 10)
    # 2 grime stain
    s = ss(0.95, 0.2, rr + nz(4) * 0.35) * (0.55 + 0.45 * norm01(nz(12), 0.3))
    add(solid((45, 38, 30)), s * 0.75, s * 0.1, 0.8, 2)
    # 3 scorch
    ang = np.arctan2(yy, xx); rays = 0.5 + 0.5 * np.sin(ang * 23 + nz(3) * 3)
    s = ss(1.0, 0.25, rr + nz(5) * 0.25 + (rays - 0.5) * 0.25 * rr)
    add(solid((14, 12, 11)) + (1 - s[..., None]) * 0.08, s * 0.92, -s * 0.2 + nz(20) * 0.03, 0.95, 3)
    # 4 moss
    f1, f2 = cells(N, 26, 5)
    s = ss(0.85, 0.45, rr + nz(4) * 0.45) * ss(0.9, 0.3, f1 + nz(10) * 0.3)
    c = solid((62, 78, 30)) * (0.6 + 0.8 * norm01(nz(30, 3), 0.3))[..., None] + np.dstack([f1 * 0.08, f1 * 0.05, f1 * 0])
    add(c, s * 0.95, s * (1 - f1) , 0.95, 8)
    # 5 fallen leaves
    im = Image.new('RGBA', (N * 3, N * 3)); d = ImageDraw.Draw(im); hm = Image.new('L', (N * 3, N * 3)); hd = ImageDraw.Draw(hm)
    for i in range(46):
        a, r = rng.uniform(0, 6.3), abs(rng.normal(0, 0.36)); r = min(r, 0.78)
        cx, cy = (math.cos(a) * r + 1) * 1.5 * N, (math.sin(a) * r + 1) * 1.5 * N; t = rng.uniform(0, 6.3); L = rng.uniform(22, 40)
        col = [(150, 90, 35), (170, 120, 40), (110, 60, 30), (120, 110, 45), (90, 70, 40)][rng.integers(5)]
        col = tuple(int(v * rng.uniform(0.75, 1.15)) for v in col)
        P = [(cx + math.cos(t) * u * L - math.sin(t) * v * L, cy + math.sin(t) * u * L + math.cos(t) * v * L) for u, v in [(-1, 0), (-0.5, 0.4), (0.2, 0.45), (1, 0), (0.2, -0.45), (-0.5, -0.4)]]
        d.polygon(P, fill=col + (255,)); d.line([P[0], P[3]], fill=tuple(int(v * 0.6) for v in col) + (255,), width=3); hd.polygon(P, fill=int(120 + i * 2.5))
    A = np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255; H = np.asarray(hm.resize((N, N)), float) / 255
    add(A[..., :3], A[..., 3], blur(H, 1.5), 0.7, 5)
    # 6 puddle
    s = rr + nz(3, 4) * 0.3
    wet = ss(0.95, 0.6, s); pool = ss(0.66, 0.58, s)
    add(solid((20, 20, 22)), np.maximum(wet * 0.35, pool * 0.72), -pool * 0.3, 0.5 - pool * 0.46, 2)
    # 7 scuffs
    def c7(d, S):
        for _ in range(40):
            x, y = rng.normal(0.5, 0.14, 2) * S; a = rng.normal(0.4, 0.5); L = rng.uniform(0.05, 0.25) * S
            d.arc([x - L, y - L, x + L, y + L], math.degrees(a), math.degrees(a) + rng.uniform(15, 50), fill=int(rng.uniform(80, 255)), width=int(rng.uniform(2, 9)))
    m = blur(canvas(c7), 0.8)
    add(solid((30, 28, 26)), m * 0.6, -m * 0.2, 0.6, 3)
    # 8 footprints
    def c8(d, S):
        for i in range(6):
            x = (0.5 + (0.07 if i % 2 else -0.07)) * S; y = (0.14 + i * 0.145) * S; w, h = 0.035 * S, 0.06 * S
            d.ellipse([x - w, y - h, x + w, y + h * 0.3], fill=255); d.ellipse([x - w * 0.8, y + h * 0.45, x + w * 0.8, y + h * 1.1], fill=255)
    m = blur(canvas(c8), 2.2) * (0.6 + 0.4 * norm01(nz(16), 0.3))
    add(solid((50, 40, 30)), m * 0.55, -m, 0.9, 5)
    # 9 drain cover
    disc = ss(0.86, 0.84, rr); ring = ss(0.74, 0.76, rr) * disc
    slots = ((np.abs((xx * 7) % 1 - 0.5) < 0.22) & (rr < 0.68) & (np.abs(yy) > 0.05)).astype(float); slots = blur(slots, 1)
    grime = norm01(nz(8), 0.3)[..., None]
    c = solid((70, 66, 62)) * (0.7 + 0.6 * grime) * (1 - slots[..., None] * 0.85) + ring[..., None] * 0.05
    add(c, disc, disc * 0.5 + ring * 0.3 - slots, 0.55 + slots * 0.4, 6)
    # 10 worn painted chevrons
    ch = ((np.abs(((yy + np.abs(xx) * 0.8) * 2.2) % 1 - 0.5) < 0.2) & (np.abs(xx) < 0.7) & (np.abs(yy) < 0.8)).astype(float)
    worn = ss(0.3, 0.5, norm01(nz(10), 0.25))
    add(solid((200, 160, 60)), blur(ch, 0.8) * worn * 0.8, ch * 0.15, 0.6, 3)
    # 11 soot and water streaks running down a wall (top of the cell is the source)
    st = norm01(noise(N, 30, (12, 1)) + noise(N, 60, (10, 1)) * 0.5, 0.3)
    fall = np.clip(1 - (yy + 0.85) / (1.2 + 0.8 * norm01(noise(N, 8, (20, 1)), 0.3)), 0, 1) * ss(-0.95, -0.8, yy)
    s = fall * ss(0.95, 0.3, np.abs(xx) + nz(4) * 0.2) * (0.35 + 0.9 * st)
    add(solid((30, 26, 22)), s * 0.8, s * 0.05, 0.7, 1)
    # 12 broken plaster showing brick
    s = ss(0.72, 0.66, rr * np.array(1.0) + nz(5) * 0.35 + np.abs(yy) * 0.2)
    row = np.floor((yy + 1) * 7); bx = ((xx + 1) * 3.5 + row * 0.5) % 1; by = ((yy + 1) * 7) % 1
    mortar = ((bx < 0.06) | (by < 0.12)).astype(float)
    tone = (np.sin(np.floor((xx + 1) * 3.5 + row * 0.5) * 12.9 + row * 78.2) * 43758.5) % 1
    c = solid((120, 72, 55)) * (0.75 + 0.4 * tone[..., None]) * (0.8 + 0.4 * norm01(nz(20), 0.3))[..., None]
    c = c * (1 - mortar[..., None]) + solid((110, 104, 96)) * mortar[..., None]
    lip = np.clip(blur(s, 3) - s, 0, 1)
    add(c * (0.6 + 0.4 * blur(s, 6))[..., None] * s[..., None] + solid((40, 36, 32)) * (1 - s[..., None]), np.maximum(s, lip * 1.2), -s * 0.8 - mortar * s * 0.3, 0.9, 8)
    # 13 torn bill with invented glyphs
    sheet = ((np.abs(xx) < 0.62) & (np.abs(yy) < 0.85)).astype(float) * ss(0.0, 0.05, 0.9 - (xx * 0.6 + yy * 0.8) + nz(8) * 0.25)
    def c13(d, S):
        d.ellipse([S * 0.36, S * 0.16, S * 0.64, S * 0.44], outline=255, width=14); d.polygon([(S * 0.5, S * 0.2), (S * 0.58, S * 0.38), (S * 0.42, S * 0.38)], fill=255)
        for j in range(6):
            x = 0.27
            while x < 0.7:
                w = rng.uniform(0.02, 0.07); y = 0.52 + j * 0.06
                d.rectangle([x * S, y * S, min(x + w, 0.73) * S, (y + 0.025) * S], fill=255); x += w + 0.02
    ink = canvas(c13)
    c = solid((196, 184, 156)) * (0.8 + 0.3 * norm01(nz(6), 0.3))[..., None]; c = c * (1 - ink[..., None]) + solid((120, 30, 26)) * ink[..., None]
    add(c, sheet * 0.95, sheet * 0.3 + nz(10) * 0.05, 0.8, 4)
    # 14 rust run
    st = norm01(noise(N, 24, (12, 1)), 0.3)
    s = np.clip(1 - (yy + 0.8) / 1.6, 0, 1) * ss(-0.9, -0.75, yy) * ss(0.6, 0.0, np.abs(xx) * (1 + (yy + 1)) + nz(5) * 0.15) * (0.4 + st)
    add(solid((120, 58, 24)) * (0.7 + 0.5 * st[..., None]), s * 0.85, s * 0.2, 0.9, 3)
    # 15 drift of dust and grit
    s = ss(0.95, 0.3, np.hypot(xx, yy * 1.5) + nz(4) * 0.35)
    grit = (rng.random((N, N)) > 0.985).astype(float); grit = np.clip(blur(grit, 1.0) * 5, 0, 1) * ss(0.1, 0.4, s)
    add(solid((150, 132, 108)) * (1 - grit[..., None] * 0.5), np.maximum(s * 0.5 * (0.6 + 0.6 * norm01(nz(10), 0.3)), grit * 0.9), s * 0.3 + grit * 0.5, 0.95, 4)

    A = np.zeros((N * 4, N * 4, 4)); M = np.zeros((N * 4, N * 4, 3))
    for i, (c, a, h, r, k) in enumerate(out):
        # bleed colour outward so filtering leaves no dark fringe
        wsum = blur(a, 6) + 1e-4; fillc = np.dstack([blur(c[..., j] * a, 6) / wsum for j in range(3)])
        mean = (c * a[..., None]).sum((0, 1)) / max(a.sum(), 1)
        fillc = np.where(wsum[..., None] > 0.01, fillc, mean)
        c = np.where(a[..., None] > 0.05, c, fillc)
        nm = normals(h, k, wrap=False)
        y, x = (i // 4) * N, (i % 4) * N
        A[y:y + N, x:x + N] = np.dstack([c, a])
        # decal uvs are read with v up the image, as three.js expects
        M[y:y + N, x:x + N] = np.dstack([nm[..., 0], 1 - nm[..., 1], r])
    Image.fromarray(u8(A), 'RGBA').save(f'{OUT}/decal_a.webp', quality=85, method=6)
    Image.fromarray(u8(M)).save(f'{OUT}/decal_n.webp', quality=85)


if __name__ == '__main__':
    relief(); wear(); decals()
