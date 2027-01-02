"""Draws the marks of age and use.
  wear.webp    tileable masks: R smudges and grime, G scratches, B chips and pits
  streak.webp  tileable masks: R rain streaks, G lichen and moss, B fine speckle
  plate_n.webp, plate_h.webp  seamed, riveted metal plate (R,G normal, B roughness; height)
  props_n.webp, books_n.webp  the same packing for the prop and book atlases
  grime.webp   4x4 atlas of decals laid over floors and walls (see GRIME in core/dress.js)"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

OUT = os.environ.get('AN_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/anathem/assets'))
rng = np.random.default_rng(21)
N = 512


def save(a, name, q=85):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=6)


def fbm(n=N, base=4, octaves=5, gain=0.5, stretch=(1, 1)):
    out = np.zeros((n, n)); amp = 1.0
    for o in range(octaves):
        fy, fx = max(1, int(base * 2 ** o * stretch[0])), max(1, int(base * 2 ** o * stretch[1]))
        if max(fy, fx) > n: break
        g = rng.random((fy, fx))
        yy, xx = np.meshgrid(np.arange(n) * fy / n, np.arange(n) * fx / n, indexing='ij')
        out += nd.map_coordinates(g, [yy, xx], order=3, mode='grid-wrap') * amp; amp *= gain
    return (out - out.min()) / (out.max() - out.min())


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def cells(n, k):
    """Distance to the nearest of k scattered points, tileable, in cell units."""
    pts = rng.random((k, 2)) * n; y, x = np.mgrid[0:n, 0:n]
    d = np.full((n, n), 1e9)
    for px, py in pts:
        dx = np.abs(x - px); dy = np.abs(y - py); dx = np.minimum(dx, n - dx); dy = np.minimum(dy, n - dy)
        d = np.minimum(d, np.hypot(dx, dy))
    return d / (n / math.sqrt(k))


def canvas(n): im = Image.new('L', (n, n), 0); return im, ImageDraw.Draw(im)
def arr(im): return np.asarray(im, np.float64) / 255


def wrapped(d, n, pts, w, v):
    for ox in (-n, 0, n):
        for oy in (-n, 0, n): d.line([(x + ox, y + oy) for x, y in pts], fill=int(v), width=w)


# ------------------------------------------------------------------ masks
def wear():
    smudge = ss(0.35, 0.8, fbm(base=3, octaves=6, gain=0.6)) * (0.6 + 0.4 * fbm(base=16, octaves=3))
    im, d = canvas(N * 2)
    for _ in range(70):
        x, y = rng.random(2) * N * 2; a = rng.normal(0.5, 0.5) if rng.random() < 0.7 else rng.random() * 6.3
        L = rng.uniform(20, 160); bend = rng.normal(0, 0.0015); pts = [(x, y)]
        for i in range(12): a += bend * 10; x += math.cos(a) * L / 12; y += math.sin(a) * L / 12; pts.append((x, y))
        wrapped(d, N * 2, pts, int(rng.integers(1, 4)), rng.uniform(60, 255))
    scratch = arr(im.resize((N, N), Image.LANCZOS))
    chips = ss(0.55, 0.62, fbm(base=10, octaves=5, gain=0.65)) * 0.8 + ss(0.22, 0.12, cells(N, 160) + (fbm(base=32, octaves=2) - 0.5) * 0.2)
    save(np.stack([smudge, np.clip(scratch * 1.6, 0, 1), np.clip(chips, 0, 1)], -1), 'wear')
    streak = ss(0.4, 0.85, fbm(base=4, octaves=5, gain=0.6, stretch=(0.25, 4))) * (0.5 + 0.5 * fbm(base=2, octaves=3))
    moss = ss(0.5, 0.7, fbm(base=5, octaves=6, gain=0.65)) * (0.55 + 0.45 * fbm(base=64, octaves=2))
    speck = fbm(base=64, octaves=3, gain=0.7)
    save(np.stack([streak, moss, speck], -1), 'streak')


def normals(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n[..., :2] * 0.5 + 0.5


def plate():
    """Staggered plates with recessed seams, bevelled lips, rivets and the odd vent."""
    y, x = np.mgrid[0:N, 0:N].astype(float)
    rows = 4; rh = N / rows; r = (y // rh).astype(int)
    widths = [[256, 256], [128, 256, 128], [192, 320], [320, 192]]
    offs = [0, 64, 100, 30]
    dist = np.zeros((N, N)); tone = np.zeros((N, N)); h = np.zeros((N, N)); rivet = np.zeros((N, N)); vent = np.zeros((N, N))
    for i in range(rows):
        m = r == i; ly = y - i * rh; start = offs[i]
        for w in widths[i]:
            lx = (x - start) % N; sel = m & (lx < w); start += w
            e = np.minimum(np.minimum(lx, w - lx), np.minimum(ly, rh - ly))
            dist[sel] = e[sel]; tone[sel] = rng.uniform(-1, 1)
            for cx in (12, w - 12):
                for cy in (12, rh - 12):
                    rivet = np.maximum(rivet, np.where(sel, np.sqrt(np.clip(1 - ((lx - cx) ** 2 + (ly - cy) ** 2) / 16, 0, 1)), 0))
            if w >= 250 and rng.random() < 0.6:
                inside = sel & (lx > w * 0.3) & (lx < w * 0.7) & (ly > 34) & (ly < rh - 34)
                vent[inside & ((ly % 12) < 6)] = 1
            elif rng.random() < 0.5:  # an inset panel line
                inset = sel & (np.abs(e - 26) < 1.2); vent[inset] = 0.6
    lip = ss(0.5, 5, dist)
    brush = fbm(base=8, octaves=4, stretch=(8, 0.25))
    h = 0.15 + 0.7 * lip + 0.04 * tone * lip + 0.15 * rivet - 0.45 * nd.gaussian_filter(vent, 0.8, mode='wrap') + 0.02 * (brush - 0.5)
    h = np.clip(h, 0, 1)
    grime = ss(0.4, 0.8, fbm(base=4, octaves=5))
    rough = np.clip(0.42 + 0.08 * tone + 0.12 * (brush - 0.5) + 0.25 * grime + 0.35 * (1 - lip) + 0.3 * vent, 0, 1)
    save(np.dstack([normals(h, 3.0), rough]), 'plate_n')
    save(h, 'plate_h')


# ------------------------------------------------------------------ decals
C = 256
yy, xx = (np.mgrid[0:C, 0:C] + 0.5) / C * 2 - 1
R = np.hypot(xx, yy)
fade = ss(1.0, 0.7, R)


def rgba(col, a, var=0.15):
    col = np.array(col, float); v = 1 + (fbm(C, 8, 4) - 0.5) * 2 * var
    return np.dstack([np.clip(col * v[..., None], 0, 1), np.clip(a, 0, 1)])


def crack(branches=5, width=3):
    im, d = canvas(C * 2)
    def walk(x, y, a0, L, w, depth):
        a = a0
        for _ in range(int(L / 10)):
            a = a0 + 0.6 * (a - a0) + rng.normal(0, 0.3); nx, ny = x + math.cos(a) * 10, y + math.sin(a) * 10
            if math.hypot(nx - C, ny - C) > C * 0.92: return
            d.line([(x, y), (nx, ny)], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= 0.97
            if depth < 2 and rng.random() < 0.09: walk(x, y, a + rng.choice([-1, 1]) * rng.uniform(0.5, 1.1), L * 0.5, w * 0.7, depth + 1)
    a0 = rng.uniform(0, 3.14)
    walk(C, C, a0, 240, width * 2.6, 0); walk(C, C, a0 + 3.14 + rng.uniform(-.5, .5), 240, width * 2.6, 0)
    for i in range(branches - 2): walk(C, C, a0 + (1.4 if i % 2 else -1.5) + rng.uniform(-.4, .4), 170, width * 1.8, 1)
    c = arr(im.resize((C, C), Image.LANCZOS))
    return np.clip(c * 1.3 + nd.gaussian_filter(c, 4) * 1.2, 0, 1)


def blob(r=0.6, rough=0.5, soft=0.15):
    f = R + (fbm(C, 4, 5, 0.6) - 0.5) * rough
    return ss(r + soft, r - soft, f) * fade


def leaves(cols, n=60, size=9):
    im = Image.new('RGBA', (C * 2, C * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for _ in range(n):
        a = rng.random() * 6.3; r = abs(rng.normal(0, 0.33)) * C; x, y = C + math.cos(a) * r, C + math.sin(a) * r
        if r > C * 0.8: continue
        t = rng.random() * 6.3; s = size * 2 * rng.uniform(0.7, 1.3); c = np.array(cols[rng.integers(len(cols))]) * rng.uniform(0.7, 1.15)
        pts = [(x + math.cos(t) * s * math.cos(u) - math.sin(t) * s * 0.45 * math.sin(u), y + math.sin(t) * s * math.cos(u) + math.cos(t) * s * 0.45 * math.sin(u)) for u in np.linspace(0, 6.28, 10)]
        d.polygon(pts, fill=tuple(int(min(255, v * 255)) for v in c) + (255,))
    return np.asarray(im.resize((C, C), Image.LANCZOS), float) / 255


def grit(col, n=500, s=2.5):
    im, d = canvas(C * 2)
    for _ in range(n):
        a = rng.random() * 6.3; r = abs(rng.normal(0, 0.35)) * C
        if r > C * 0.85: continue
        x, y, k = C + math.cos(a) * r, C + math.sin(a) * r, s * rng.uniform(0.5, 2)
        d.ellipse([x - k, y - k, x + k, y + k], fill=int(rng.uniform(120, 255)))
    return rgba(col, arr(im.resize((C, C), Image.LANCZOS)), 0.4)


def leak():
    s = fbm(C, 4, 4, 0.6, (0.25, 5)); length = 0.3 + 1.5 * nd.gaussian_filter1d(rng.random(C), 6) * 2 - 0.6
    t = (yy + 1)
    a = ss(0.45, 0.75, s) * ss(length[None], length[None] * 0.2, t) * ss(1, 0.5, np.abs(xx)) * ss(0, 0.08, t)
    return np.clip(a * 1.3 + 0.35 * ss(0.5, 0, t) * ss(0.9, 0.3, np.abs(xx)) * ss(0, 0.05, t), 0, 1)


def grime():
    D = []
    D.append(rgba((0.05, 0.045, 0.04), crack(4, 3) * 0.95))                                  # 0 crack
    D.append(rgba((0.06, 0.05, 0.04), crack(2, 4) * 0.95))                                   # 1 split
    D.append(rgba((0.16, 0.12, 0.08), blob(0.6, 0.7, 0.3) * 0.7))                           # 2 dirt
    ring = blob(0.6, 0.5, 0.04); D.append(rgba((0.2, 0.14, 0.08), ring * 0.35 + np.clip(ring - nd.gaussian_filter(ring, 5), 0, 1) * 1.4))  # 3 water stain
    D.append(rgba((0.03, 0.03, 0.035), blob(0.55, 0.6, 0.2) * 0.8, 0.5))                   # 4 oil
    D.append(rgba((0.03, 0.025, 0.02), ss(0.95, 0.1, R + (fbm(C, 6, 4) - 0.5) * 0.5) * fade * 0.85))  # 5 scorch
    D.append(rgba((0.2, 0.27, 0.08), blob(0.6, 0.9, 0.1) * ss(0.25, 0.65, fbm(C, 32, 3)) * 0.85, 0.4))  # 6 moss
    D.append(rgba((0.1, 0.09, 0.07), leak() * 0.8))                                          # 7 leak
    D.append(rgba((0.4, 0.18, 0.06), leak() * 0.85))                                          # 8 rust leak
    D.append(leaves([(0.55, 0.3, 0.1), (0.45, 0.35, 0.12), (0.35, 0.22, 0.1), (0.6, 0.45, 0.15)], 110, 7))  # 9 leaves
    D.append(grit((0.35, 0.32, 0.28)))                                                       # 10 grit
    D.append(rgba((0.75, 0.62, 0.45), blob(0.65, 0.8, 0.35) * (0.5 + 0.5 * fbm(C, 32, 2)) * 0.8))  # 11 drifted sand
    D.append(rgba((0.92, 0.95, 1.0), blob(0.65, 0.7, 0.25) * 0.9, 0.05))                     # 12 drifted snow
    im, d = canvas(C)
    for _ in range(40):
        x, y = rng.normal(C / 2, 35, 2); a = rng.normal(0.3, 0.25); L = rng.uniform(10, 60)
        d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], fill=int(rng.uniform(80, 220)), width=int(rng.integers(1, 4)))
    D.append(rgba((0.08, 0.07, 0.06), nd.gaussian_filter(arr(im), 0.7) * fade * 0.85))        # 13 scuffs
    # hazard stripes, worn
    st = ((xx + yy) * 4 % 1 < 0.5) & (np.abs(yy) < 0.3) & (np.abs(xx) < 0.95)
    D.append(rgba((0.85, 0.62, 0.1), st * ss(0.3, 0.45, fbm(C, 8, 5)) * 0.85))               # 14 hazard
    # a chalked proof
    im, d = canvas(C * 2); c = C
    d.ellipse([c - 170, c - 170, c + 170, c + 170], outline=255, width=5)
    P = [(c + 170 * math.cos(a), c + 170 * math.sin(a)) for a in (-1.57, 0.52, 2.62, -1.57)]; d.line(P, fill=255, width=5)
    d.line([(c, c - 170), (c, c + 85)], fill=255, width=4); d.rectangle([c, c + 55, c + 30, c + 85], outline=255, width=4)
    D.append(rgba((0.92, 0.9, 0.85), arr(im.resize((C, C), Image.LANCZOS)) * (0.4 + 0.6 * fbm(C, 32, 3)) * 0.8))  # 15 chalk
    A = np.zeros((C * 4, C * 4, 4))
    for i, t in enumerate(D):
        t = t.copy(); t[:3, :, 3] = t[-3:, :, 3] = 0; t[:, :3, 3] = t[:, -3:, 3] = 0
        if t[..., 3].max() > 0 and i == 9:  # bleed colour outward so edges stay clean
            w = t[..., 3] > 0.1; idx = nd.distance_transform_edt(~w, return_distances=False, return_indices=True); t[..., :3] = t[..., :3][idx[0], idx[1]]
        A[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = t
    Image.fromarray((A * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/grime.webp', quality=85, method=6, exact=True)



def atlases():
    """Normal and roughness for the prop atlas, from the scans, and for the drawn books."""
    import json, sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from atlas import PROPS
    src = os.environ.get('AN_SRC', '/tmp/src'); A = np.zeros((2048, 2048, 3)); A[...] = (0.5, 0.5, 0.6)
    for i, n in enumerate(PROPS):
        j = json.load(open(f'{src}/models/{n}/{n}.gltf')); m = j['materials'][0]
        def get(t):
            uri = j['images'][j['textures'][t['index']]['source']]['uri']
            return np.asarray(Image.open(f'{src}/models/{n}/{uri}').convert('RGB').resize((512, 512), Image.LANCZOS), float) / 255
        cell = np.zeros((512, 512, 3)); cell[...] = (0.5, 0.5, 0.6)
        if 'normalTexture' in m: cell[..., :2] = get(m['normalTexture'])[..., :2]
        mr = m['pbrMetallicRoughness'].get('metallicRoughnessTexture')
        if mr: cell[..., 2] = get(mr)[..., 1]
        A[(i // 4) * 512:(i // 4 + 1) * 512, (i % 4) * 512:(i % 4 + 1) * 512] = cell
    save(A, 'props_n', 80)
    b = np.asarray(Image.open(f'{OUT}/books.webp').convert('L'), float) / 255
    h = nd.gaussian_filter(b, 1.5, mode='wrap')
    save(np.dstack([normals(h, 14.0), np.clip(0.85 - h * 0.8, 0.4, 0.95)]), 'books_n', 80)


if __name__ == '__main__':
    wear(); plate(); grime(); atlases()
