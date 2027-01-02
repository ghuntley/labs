"""Marks of use and weather: a tileable sheet of imperfections, a fine grain for untextured
surfaces, and an atlas of decals.  python wear.py"""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from fetch import leaves
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp
from relief import ss, normals


def src(asset, kind, size=512):
    d = leaves(asset); im = Image.open(f'{d}/{asset}_1K-JPG_{kind}.jpg').convert('L' if kind in ('Opacity', 'Roughness', 'Displacement', 'AmbientOcclusion') else 'RGB')
    return np.asarray(im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS), float) / 255


def even(a):
    """Spread values evenly over 0..1 so that thresholds mean the same on every channel."""
    o = np.empty(a.size); o[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size); return o.reshape(a.shape)


def imperfections():
    N = 512
    smudge = even(0.6 * even(src('SurfaceImperfections008', 'Opacity', N)) + 0.25 * even(src('Fingerprints002', 'Opacity', N)) + 0.3 * even(src('Smear002', 'Roughness', N)))
    scratch = np.maximum.reduce([norm01(src(a, 'Opacity', N), 90, 99.8) for a in ('Scratches003', 'Scratches005')])
    scratch = np.maximum(scratch, 0.7 * norm01(src('SurfaceImperfections013', 'Opacity', N), 92, 99.8))
    streak = even(0.6 * even(src('SurfaceImperfections003', 'Opacity', N)) + 0.5 * even(1 - src('Leaking012A', 'Roughness', N)) + 0.3 * even(spectral(N, 2.2, 5, lo=3, aniso=(1, 6))))
    save_img(np.dstack([smudge, scratch, streak]), 'tex/wear.webp', 78)
    # fine grain: orange peel of paint, brushing and scratches of metal
    peel = spectral(N, 2.0, 11, lo=12, hi=90) * 0.5 + spectral(N, 2.6, 12, lo=3) * 0.5
    brush = spectral(N, 1.6, 13, lo=20, aniso=(10, 1))
    h = peel * 0.25 + brush * 0.12 - ndimage.gaussian_filter(scratch, 0.7, mode='wrap') * 1.2
    nr = normals(h, 0.0012)
    save_img(np.dstack([nr[..., :2], np.clip(0.8 + 0.2 * (smudge - 0.5) * 1.6 - scratch * 0.25, 0, 1)]), 'tex/grain_n.webp', 82)


# ------------------------------------------------------------------ decals
C = 384
Y, X = (np.mgrid[0:C, 0:C] + 0.5) / C
R = np.hypot(X - .5, Y - .5) * 2
EDGE = ss(0, 0.06, np.minimum.reduce([X, 1 - X, Y, 1 - Y]))


def nz(seed, beta=2.2, lo=2, **kw): return spectral(C, beta, seed, lo=lo, **kw)
def flat(col): return np.ones((C, C, 3)) * np.array(col)
def canvas():
    im = Image.new('L', (C * 2, C * 2)); return im, ImageDraw.Draw(im)
def done(im, b=0.6): return ndimage.gaussian_filter(np.asarray(im.resize((C, C), Image.LANCZOS), float) / 255, b)
def fit(a, w, h):
    """Centre an array of w x h cells' share inside the cell."""
    W, H = int(C * w), int(C * h); out = np.zeros((C, C) + a.shape[2:])
    r = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS), float) / 255
    out[(C - H) // 2:(C - H) // 2 + H, (C - W) // 2:(C - W) // 2 + W] = r; return out
def scan(asset, w=0.94, h=0.94, crop=None):
    def g(k):
        a = src(asset, k, (768, 768))
        if crop: x0, y0, x1, y1 = [int(v * 768) for v in crop]; a = a[y0:y1, x0:x1]
        return fit(a, w, h)
    n = g('NormalGL'); m = g('Opacity')
    n = np.where(m[..., None] > 0.01, n, [0.5, 0.5, 1])
    return g('Color'), m, n, g('Roughness')
def soft(col, a, h=None, ro=0.9, depth=0.01):
    n = normals(h, depth) if h is not None else flat([.5, .5, 1])
    return col, np.clip(a, 0, 1) * EDGE, n, np.broadcast_to(ro, (C, C))


def drip(asset, seed):
    c, a, n, ro = scan(asset, 0.96, 0.96, (0.1, 0, 0.7, 1))
    a = a * ss(0.02, 0.2, np.minimum(X, 1 - X) + 0.04 * nz(seed)) * ss(0.02, 0.08, Y)
    return c * 0.8, a * 0.85, n, ro


def damp():
    c, a, n, ro = scan('Leaking008', 0.96, 0.7, (0.2, 0, 0.6, 1))
    return c, a * ss(0.02, 0.25, np.minimum(X, 1 - X) + 0.05 * nz(3)), n, ro


def streak():
    c, a, n, ro = scan('Leaking006', 0.4, 0.96)
    return c * 0.7, a * 0.8, n, ro


def stain():
    r = R + 0.12 * nz(21, 3.2) + 0.02 * nz(22, 2.4, 6)
    a = ss(0.8, 0.7, r) * 0.22 + sum(np.exp(-((r - k) / 0.025) ** 2) * w for k, w in ((0.74, 0.5), (0.55, 0.3), (0.36, 0.2)))
    return soft(flat([0.42, 0.3, 0.16]) * (0.9 + 0.1 * nz(23))[..., None], a)


def crack(seed=5):
    r = np.random.default_rng(seed); im, d = canvas(); S = C * 2
    def run(x, y, a, L, w):
        for _ in range(int(L / 8)):
            a += r.normal(0, 0.28); nx, ny = x + math.cos(a) * 8, y + math.sin(a) * 8
            d.line([x, y, nx, ny], fill=255, width=max(1, int(w))); x, y = nx, ny; w *= 0.985
            if r.random() < 0.05 and w > 2.5: run(x, y, a + r.choice([-1, 1]) * r.uniform(0.5, 1.1), L * 0.4, w * 0.6)
    run(S * 0.5, S * 0.5, -1.3, S * 0.48, 7); run(S * 0.5, S * 0.5, 1.8, S * 0.48, 7); run(S * 0.5, S * 0.5, 0.3, S * 0.3, 4)
    m = done(im); halo = ndimage.gaussian_filter(m, 6)
    return soft(flat([0.08, 0.07, 0.06]), np.maximum(m * 0.95, halo * 0.8), -ndimage.gaussian_filter(m, 1.2), 0.95, 0.02)


def soot():
    r = np.hypot((X - .5) * 2.2, (Y - .72) * 1.5) + 0.1 * nz(31, 3.0, aniso=(1, 2))
    return soft(flat([0.04, 0.035, 0.03]), ss(0.95, 0.2, r) * 0.8 * ss(1.0, 0.8, Y), None, 1.0)


def scuff():
    s = src('Scratches001', 'Opacity', C); s = norm01(s, 50, 99.5); g = even(src('SurfaceImperfections008', 'Opacity', C))
    m = ss(0.95, 0.3, np.hypot((X - .5) * 2, (Y - .5) * 3) + 0.15 * nz(41))
    return soft(flat([0.12, 0.1, 0.09]), m * np.clip(s * 0.8 + ss(0.4, 1, g) * 0.35, 0, 0.8), -s * m * 0.5, 0.7, 0.01)


def manhole():
    c, a, n, ro = scan('ManholeCover007', 0.94, 0.47)
    return c * 0.75, a, n, ro


def grate():
    c, a, n, ro = scan('Grate002', 0.94, 0.94)
    return c, a, n, ro


def patch():
    c, a, n, ro = scan('AsphaltDamage001', 0.94, 0.94)
    return c * 0.55, a * 0.9, n, ro


def paintline():
    g = even(nz(51, 1.8, 6)); wear = ss(0.15, 0.5, g + 0.2)
    m = ss(0.04, 0.033, np.abs(X - .5) + 0.01 * nz(52, 1.5, 20)) * ss(0.47, 0.45, np.abs(Y - .5))
    return soft(flat([0.72, 0.7, 0.62]) * (0.85 + 0.15 * g)[..., None], m * wear * 0.85, m * 0.5, 0.7, 0.006)


def vent():
    box = np.maximum(np.abs(X - .5) / 0.44, np.abs(Y - .5) / 0.3)
    m = ss(1.0, 0.98, box); inner = ss(0.86, 0.84, box)
    sl = ((Y - 0.2) / 0.075) % 1
    h = (1 - inner) * 0.8 + inner * sl * 0.7
    col = flat([0.42, 0.44, 0.46]) * (1 - inner * (0.85 - 0.6 * sl))[..., None] * (0.9 + 0.1 * nz(61))[..., None]
    for sx in (-1, 1):
        for sy in (-1, 1):
            dd = np.hypot(X - .5 - sx * 0.405, Y - .5 - sy * 0.278); h = h + ss(0.012, 0.006, dd) * 0.3; col = col * (1 - 0.5 * ss(0.013, 0.01, dd))[..., None]
    return soft(col, m, ndimage.gaussian_filter(h, 0.8), 0.5, 0.02)


def hazard():
    m = ss(0.46, 0.455, np.abs(X - .5)) * ss(0.12, 0.115, np.abs(Y - .5))
    st = (((X + Y) * 9) % 1 < 0.5)[..., None]
    col = np.where(st, [0.75, 0.55, 0.08], [0.06, 0.06, 0.06]) * np.ones((C, C, 3))
    g = even(nz(71, 1.8, 6))
    return soft(col * (0.8 + 0.2 * g)[..., None], m * ss(0.05, 0.3, g) * 0.9, m * 0.4, 0.6, 0.005)


def moss():
    d1, _, _ = worley(C, 24, 81); f = nz(82, 3.0) * 0.2 + (0.5 - d1) * 0.2
    m = ss(0.7, 0.5, R + f + 0.04 * nz(83, 2.0, 10))
    v = even(nz(84, 1.6, 12))
    col = (np.array([0.13, 0.17, 0.05]) * (1 - v[..., None]) + np.array([0.3, 0.34, 0.12]) * v[..., None])
    return soft(col, m * 0.92, m * (0.5 + v * 0.5), 1.0, 0.012)


def litter(asset='LeafSet030', seed=9, k=34):
    r = np.random.default_rng(seed); col = src(asset, 'Color', 1024); al = src(asset, 'Opacity', 1024)
    lab, n = ndimage.label(al > 0.5); objs = [s for s in ndimage.find_objects(lab) if (s[0].stop - s[0].start) > 60]
    out = Image.new('RGBA', (C * 2, C * 2))
    for _ in range(k):
        s = objs[r.integers(len(objs))]; im = Image.fromarray((np.dstack([col[s], al[s]]) * 255).astype(np.uint8))
        z = int(r.uniform(80, 140)); im = im.resize((z, int(z * im.height / im.width))).rotate(r.uniform(0, 360), expand=True)
        a, d = r.uniform(0, 6.28), abs(r.normal(0, 0.17)) * C * 2
        x, y = int(C + math.cos(a) * d - im.width / 2), int(C + math.sin(a) * d - im.height / 2)
        if 10 < x < C * 2 - im.width - 10 and 10 < y < C * 2 - im.height - 10: out.alpha_composite(im, (x, y))
    o = np.asarray(out.resize((C, C), Image.LANCZOS), float) / 255
    return soft(o[..., :3], o[..., 3], ndimage.gaussian_filter(o[..., 3], 1.5), 0.8, 0.01)


def web():
    im, d = canvas(); S = C * 2; r = np.random.default_rng(4); o = (S * 0.04, S * 0.04)
    angs = np.linspace(0.05, 1.52, 9) + r.normal(0, 0.03, 9); L = S * r.uniform(0.7, 0.92, 9)
    P = lambda i, t: (o[0] + math.cos(angs[i]) * L[i] * t, o[1] + math.sin(angs[i]) * L[i] * t)
    for i in range(9): d.line([o, P(i, 1)], fill=255, width=3)
    for t in np.arange(0.15, 0.95, 0.09):
        for i in range(8):
            if r.random() < 0.15: continue
            a, b = np.array(P(i, t)), np.array(P(i + 1, t)); mid = (a + b) / 2; mid = mid + (np.array(o) - mid) * 0.08
            d.line([tuple(a), tuple(mid), tuple(b)], fill=220, width=2)
    m = done(im, 0.5)
    return soft(flat([0.85, 0.85, 0.82]), np.clip(m * 1.3, 0, 0.75), None, 0.6)


def spill():
    r = R + 0.16 * nz(91, 3.2) + 0.02 * nz(92, 2.4, 8)
    return soft(flat([0.05, 0.045, 0.04]), ss(0.7, 0.55, r) * 0.55 + ss(0.9, 0.5, r) * 0.15, None, 0.25)


def chips():
    """Plaster fallen away from the brick beneath."""
    b = np.asarray(Image.open(f'{OUT}/tex/brick.webp').convert('RGB').resize((C * 2, C * 2)), float)[:C, :C] / 255
    r = np.hypot((X - .5) * 2, (Y - .5) * 2.6) + 0.2 * nz(95, 2.8) + 0.05 * nz(96, 2.0, 8)
    m = ss(0.62, 0.6, r); rim = ss(0.72, 0.62, r)
    col = b * 1.1 * m[..., None] + np.array([0.35, 0.32, 0.28]) * (1 - m[..., None])
    return soft(col, np.maximum(m, rim * 0.6), -ndimage.gaussian_filter(m, 1.5) + b.mean(-1) * m * 0.5, 0.95, 0.02)


DECALS = {
    'drip': lambda: drip('Leaking001', 1), 'drip2': lambda: drip('Leaking003', 2), 'damp': damp, 'streak': streak,
    'stain': stain, 'crack': crack, 'soot': soot, 'scuff': scuff,
    'manhole': manhole, 'grate': grate, 'patch': patch, 'line': paintline,
    'vent': vent, 'hazard': hazard, 'moss': moss, 'litter': litter,
    'web': web, 'spill': spill, 'crack2': lambda: crack(17), 'chips': chips,
}
COLS = 5


def bleed(c, a):
    """Carry colour outward under clear texels so that mip levels keep clean edges."""
    m = a > 0.05
    if not m.any(): return c
    dist, i = ndimage.distance_transform_edt(~m, return_indices=True)
    return np.where((dist < 12)[..., None], c[i[0], i[1]], c[m].mean(0))


def decals():
    rows = math.ceil(len(DECALS) / COLS); A = np.zeros((rows * C, COLS * C, 4)); Nm = np.zeros((rows * C, COLS * C, 3))
    for i, (k, f) in enumerate(DECALS.items()):
        c, a, n, ro = f(); y, x = (i // COLS) * C, (i % COLS) * C
        a = np.clip(a, 0, 1) * ss(0, 0.012, np.minimum.reduce([X, 1 - X, Y, 1 - Y]))
        A[y:y + C, x:x + C] = np.dstack([bleed(np.clip(c, 0, 1), a), a]); Nm[y:y + C, x:x + C] = np.dstack([n[..., :2], ro])
    Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/tex/decals.webp', quality=75, alpha_quality=70, method=6, exact=True); save_img(Nm, 'tex/decals_n.webp', 80, (COLS * C // 2, rows * C // 2))
    path = os.path.join(HERE, '../../../games/wrinkle-in-time/js/gfx/baked.js'); lines = [l for l in open(path).read().rstrip('\n').split('\n') if not l.startswith('export const DECALS')]
    lines.append(f'export const DECALS = {json.dumps({"cols": COLS, "rows": rows, "names": list(DECALS)})};')
    open(path, 'w').write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    imperfections(); decals(); print('wear and decals')
