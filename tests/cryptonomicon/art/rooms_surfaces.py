# Interior surfaces in the layout of assets/mat: colour, normal + roughness, height + occlusion.
# Scans from Poly Haven and ambientCG (CC0), and repeating patterns cut from photographed
# textiles and tiles of the Art Institute of Chicago (CC0).
#   python rooms_surfaces.py <work dir> <assets/ext/rooms/mat dir> <js/gfx/rooms/surfs.js>
import sys, os, io, json, zipfile, subprocess
import numpy as np
from PIL import Image
from scipy import ndimage
from concurrent.futures import ThreadPoolExecutor

work, out, man = sys.argv[1:4]
os.makedirs(work, exist_ok=True); os.makedirs(out, exist_ok=True)
N = 1024

def get(url): return subprocess.run(['curl', '-sSfL', '--retry', '4', '-A', 'labs-cryptonomicon/1.0', url], check=True, capture_output=True).stdout
def fetch(src):
    d = f'{work}/{src}'
    if os.path.isdir(d): return d
    os.makedirs(d + '.t', exist_ok=True)
    if src[0].isupper():
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={src}_1K-JPG.zip')))
        for n in z.namelist():
            for k, s in (('_Color.', 'c'), ('_NormalGL.', 'n'), ('_Roughness.', 'r'), ('_AmbientOcclusion.', 'o'), ('_Displacement.', 'h')):
                if k in n: open(f'{d}.t/{s}.jpg', 'wb').write(z.read(n))
    else:
        f = json.loads(get(f'https://api.polyhaven.com/files/{src}'))
        for k, s in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('AO', 'o'), ('Displacement', 'h')):
            if k not in f and k == 'Diffuse': k = next((q for q in sorted(f) if q.lower().startswith(('diff', 'col'))), k)
            if k in f and '1k' in f[k]:
                e = f[k]['1k']; e = e.get('jpg') or e.get('png'); Image.open(io.BytesIO(get(e['url']))).convert('RGB').save(f'{d}.t/{s}.jpg', quality=95)
    os.rename(d + '.t', d); return d

blur = lambda x, s: ndimage.gaussian_filter(x, (s, s, 0) if x.ndim == 3 else s, mode='wrap')
def norm(a, lo=1.5, hi=97):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)
def integrate(n, cut=0.0):
    gx = -n[..., 0] / np.maximum(n[..., 2], .3); gy = n[..., 1] / np.maximum(n[..., 2], .3)
    h, w = gx.shape; fy = np.fft.fftfreq(h)[:, None] * 2 * np.pi; fx = np.fft.fftfreq(w)[None] * 2 * np.pi
    d = fx ** 2 + fy ** 2 + (cut * 2 * np.pi / w) ** 2; d[0, 0] = d[0, 0] or 1
    z = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d; z[0, 0] = 0
    return np.real(np.fft.ifft2(z)).astype(np.float32)
def normals(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.stack([-gx, gy, np.ones_like(h)], 2); v /= np.linalg.norm(v, axis=2, keepdims=True); return v[..., :2]

USED = set()
def load(src, laid=0):
    """laid: blocks across a tile, for surfaces with flat faces and recessed joints."""
    USED.add(src); d = fetch(src)
    g = lambda s, m='L': np.asarray(Image.open(f'{d}/{s}.jpg').convert(m).resize((N, N), Image.LANCZOS)).astype(np.float32) / 255 if os.path.exists(f'{d}/{s}.jpg') else None
    c, n, r, o, a = g('c', 'RGB'), g('n', 'RGB'), g('r'), g('o'), g('h')
    n = n * 2 - 1 if n is not None else np.dstack([np.zeros((N, N, 2), np.float32), np.ones((N, N), np.float32)])
    if r is None: r = np.full((N, N), .7, np.float32)
    if o is None: o = np.ones((N, N), np.float32)
    agree = 0
    if a is not None and a.std() > 1e-3:
        cs = [np.corrcoef(ndimage.sobel(a, ax, mode='wrap')[::4, ::4].ravel(), q[::4, ::4].ravel())[0, 1] for ax, q in ((1, -n[..., 0]), (0, n[..., 1]))]
        agree = np.nanmax(cs) if not np.all(np.isnan(cs)) else 0
    if laid:
        b = norm(integrate(n, laid * .8))
        if agree >= .45: b = .65 * norm(a - blur(a, N / laid * .7)) + .35 * b
        if o.std() > .01: b = b + .5 * norm(o - blur(o, N / laid), 1, 90)
        h = norm(b, 2, 80) ** .8
    else:
        if agree < .45: a = integrate(n, 2)
        h = norm(a - .85 * blur(a, N / 12))
    return dict(c=c, n=n[..., :2].copy(), r=r, o=o, h=h.astype(np.float32))

lum = lambda c: c @ np.array([.3, .59, .11], np.float32)
def grain(t, k=1.0):
    l = lum(t['c']); l = l - blur(l, 40); return 1 + l / max(l.std(), 1e-3) * .04 * k
def col(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N

# ---- adjustments of a scan
def scan(src, laid=0, grey=None, calm=None, rough=None, sat=None, tint=None, rot=False, nk=1.0, flat=None, con=None):
    def f():
        t = load(src, laid); c = t['c']
        if calm is not None: c = c - (blur(c, 80) - c.mean((0, 1))) * (1 - calm)
        if grey is not None: l = lum(c); c = np.repeat((.6 + (l - l.mean()) * grey)[..., None], 3, 2)
        if sat is not None: l = lum(c)[..., None]; c = l + (c - l) * sat
        if con is not None: c = c.mean((0, 1)) + (c - c.mean((0, 1))) * con
        if tint is not None: c = c * col(tint)
        t['c'] = np.clip(c, 0, 1)
        if rough: t['r'] = rough[0] + (rough[1] - rough[0]) * norm(t['r'], 1, 99)
        t['n'] = t['n'] * nk
        if flat is not None: t['h'] = 1 - (1 - t['h']) * flat
        if rot: t = turn(t)
        return t
    f.src = [src]; return f
def turn(t):
    o = {k: np.rot90(v).copy() for k, v in t.items()}; n = o['n']; o['n'] = np.dstack([-n[..., 1], n[..., 0]]); return o

# ---- repeating patterns from museum photographs
MUSEUM = {
    'damask': (1895, 'f17aa6ce-bda2-53b2-1be7-07fed381715a'), 'floral': (766, '7959476b-f516-cab2-2324-c481104ab489'),
    'silk': (68853, '6440f386-30a9-2fe7-15d7-bfb11a2d7aba'), 'scroll': (150623, '36fd6419-2caf-20ee-1221-b521d4e38b8e'),
    'iznik': (72850, '1c9220b6-de61-1e98-3ea7-cf2efae93340'),
}
ASP = {}
def photo(k):
    i, img = MUSEUM[k]; p = f'{work}/{i}.jpg'
    if not os.path.exists(p): open(p, 'wb').write(get(f'https://www.artic.edu/iiif/2/{img}/full/843,/0/default.jpg'))
    return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
def period(l, axis, lo, hi):
    a = l if axis == 1 else l.T; a = a - a.mean(); best, bs = lo, -9; sc = {}
    for s in range(lo, min(hi, a.shape[1] - 60)):
        u, v = a[:, :-s], a[:, s:]; sc[s] = (u * v).sum() / np.sqrt((u * u).sum() * (v * v).sum() + 1e-9)
    return max(sc, key=sc.get), sc
def repeat(k, box, rx, ry, reps=(1, 1), blend=.12):
    """Cut one period of the pattern inside box (fractions) and close its seams."""
    a = photo(k); H, W = a.shape[:2]; a = a[int(box[1] * H):int(box[3] * H), int(box[0] * W):int(box[2] * W)]
    l = ndimage.gaussian_filter(lum(a), 2); small = l[::2, ::2]
    def find(ax, r):
        if isinstance(r, int): return r
        p, _ = period(small, ax, r[0] // 2, r[1] // 2); return period(l, ax, p * 2 - 3, p * 2 + 4)[0]
    px, py = find(1, rx), find(0, ry); print(k, 'period', px, py, 'of', a.shape[:2])
    bx, by = min(int(px * blend), a.shape[1] - px), min(int(py * blend), a.shape[0] - py)
    t = a[:py + by, :px + bx].copy()
    w = (np.arange(bx) / bx)[None, :, None]; t[:, :bx] = t[:, :bx] * w + t[:, px:px + bx] * (1 - w); t = t[:, :px]
    w = (np.arange(by) / by)[:, None, None]; t[:by] = t[:by] * w + t[py:py + by] * (1 - w); t = t[:py]
    t = np.tile(t, (reps[1], reps[0], 1)); ASP[k] = round(px / py, 3); return resize(t), px / py
def resize(t): return np.asarray(u8(t).resize((N, N), Image.LANCZOS)).astype(np.float32) / 255
def u8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def mirror(k, box, reps=1):
    a = photo(k); H, W = a.shape[:2]; a = a[int(box[1] * H):int(box[3] * H), int(box[0] * W):int(box[2] * W)]
    a = np.concatenate([a, a[:, ::-1]], 1); a = np.concatenate([a, a[::-1]], 0); return resize(np.tile(a, (reps, reps, 1)))

def over(base, c, m, rough=(.8, .65), k=.5, emb=.3, nk=1.5, bn=.6):
    t = load(base); c = c * grain(t, k)[..., None]
    return dict(c=c, n=np.clip(t['n'] * bn + normals(blur(m, 1.5), nk), -1, 1), r=np.clip(rough[0] + (rough[1] - rough[0]) * m + (t['r'] - t['r'].mean()) * .4, 0, 1), o=t['o'], h=np.clip(.7 + (blur(m, 2) - .5) * emb + (t['h'] - .5) * .3, 0, 1))
def dep(f, *s): f.src = list(s); return f

def damask():
    c, _ = repeat('damask', (.08, .07, .92, .93), (300, 420), (420, 560))
    m = norm(lum(c), 15, 90); g = np.repeat((.54 + .12 * m)[..., None], 3, 2)
    return over('Wallpaper001A', g, m, (.75, .45), emb=.3, nk=1.2)
def floral():
    c, _ = repeat('floral', (.08, .06, .92, .94), (250, 520), (300, 900))
    l = lum(c)[..., None]; c = l + (c - l) * .8; c = c - (blur(c, 120) - c.mean((0, 1)))
    return over('Wallpaper001A', c * 1.15, norm(np.abs(lum(c) - lum(c).mean())), (.85, .8), emb=.1, nk=.5)
def silk():
    c, _ = repeat('silk', (.12, .05, .88, .95), (250, 520), (350, 1000))
    l = lum(c)[..., None]; c = l + (c - l) * .75
    return over('Wallpaper001A', c, norm(lum(c)), (.7, .5), emb=.2, nk=.8)
def scroll():
    c, _ = repeat('scroll', (.06, .05, .94, .95), (300, 560), (300, 800))
    m = norm(lum(c), 10, 90); c = col(0x5c1c1e) * (1 - m[..., None]) + col(0x86683e) * m[..., None]
    return over('Carpet016', c, m, (.95, .95), k=1.5, emb=.4, nk=2, bn=1)
def iznik():
    c = mirror('iznik', (.14, .17, .86, .83))
    f = (X * 4) % 1; g = (Y * 4) % 1; j = np.clip(1 - np.minimum(np.minimum(f, 1 - f), np.minimum(g, 1 - g)) / .012, 0, 1)
    t = load('GlazedTerracotta003'); h = 1 - blur(j, 1.5)
    return dict(c=c * (1 - j[..., None] * .45), n=np.clip(t['n'] * .5 + normals(h, 2), -1, 1), r=.22 + j * .6, o=1 - j * .4, h=h)
def stripe():
    t = load('Wallpaper001A'); f = (X * 6) % 1
    m = blur((((f > .08) & (f < .42)) * .5 + ((f > .6) & (f < .63)) + ((f > .8) & (f < .83)) * 1.).astype(np.float32), 1)
    return over('Wallpaper001A', np.repeat((.64 - .1 * m)[..., None], 3, 2), m, (.8, .7), emb=.1, nk=.5)

def joints(n, w):
    f, g = (X * n) % 1, (Y * n) % 1; return np.clip(1 - np.minimum(np.minimum(f, 1 - f), np.minimum(g, 1 - g)) / n / w, 0, 1)
def slabs(src, n=2, other=None, w=.003, rough=.2, vary=.04, soft=1.0, lift=0.):
    def f():
        t = load(src); t['c'] = t['c'].mean((0, 1)) + (t['c'] - t['c'].mean((0, 1))) * soft; o = load(other)['c'] * (1 - lift) + lift if other else t['c']; s = N // n; c = t['c'].copy()
        for i in range(n):
            for k in range(n):
                q = o if (i + k) % 2 else t['c']; q = np.roll(q, ((k * 411 + i * 97) % N, (i * 337 + k * 151) % N), (0, 1))[:s, :s]
                c[k * s:(k + 1) * s, i * s:(i + 1) * s] = q * (1 + vary * np.sin(i * 12.9 + k * 78.2))
        j = joints(n, w); h = 1 - blur(j, 1.2)
        return dict(c=c * (1 - j[..., None] * .45), n=normals(h, 1.5), r=np.clip(rough + (t['r'] - t['r'].mean()) * .5 + j * .5, 0, 1), o=1 - j * .4, h=h)
    return dep(f, src, *([other] if other else []))
def raised():  # raised access floor with a vented tile
    t = load('Metal032'); j = joints(2, .006); u, v = (X * 2) % 1, (Y * 2) % 1
    vent = ((X > .5) & (Y > .5) & (u > .12) & (u < .88) & (v > .12) & (v < .88) & (np.hypot((u * 16) % 1 - .5, (v * 16) % 1 - .5) < .28)).astype(np.float32)
    l = .62 + (lum(t['c']) - lum(t['c']).mean()) * .6; c = np.repeat(l[..., None], 3, 2) * (1 - .6 * j - .85 * vent)[..., None]
    h = 1 - blur(np.maximum(j, vent), 1.2)
    return dict(c=c, n=normals(h, 1.5), r=np.full((N, N), .45, np.float32) + (t['r'] - t['r'].mean()) * .5, o=1 - .6 * (1 - h), h=h)
def lining():
    t = load('Wallpaper001A'); c = np.ones((N, N, 3), np.float32) * col(0xd8d4cc) * grain(t, .25)[..., None]
    return dict(c=c, n=t['n'] * .4, r=np.full((N, N), .5, np.float32), o=np.ones((N, N), np.float32), h=t['h'] * .3 + .7)
def shoji():
    t = load('Wallpaper002C'); f, g = (X * 4) % 1, (Y * 5) % 1; bar = ((f < .045) | (g < .05)).astype(np.float32)
    c = (col(0xe8dcc0) * grain(t, .6)[..., None]) * (1 - bar[..., None]) + col(0x4a3424) * bar[..., None]; h = .4 + .6 * blur(bar, 1.5)
    return dict(c=c, n=normals(h, 3), r=np.full((N, N), .85, np.float32), o=np.ones((N, N), np.float32), h=h)
def coffer():
    t = load('beige_wall_001'); e = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y))
    h = 1 - .3 * np.clip((e - .07) / .01, 0, 1) - .25 * np.clip((e - .12) / .03, 0, 1) - .2 * np.clip((e - .18) / .01, 0, 1)
    r = np.hypot(X - .5, Y - .5); a = np.arctan2(Y - .5, X - .5)
    h = blur((h + np.clip(1 - r / (.15 + .035 * np.cos(a * 12)), 0, 1) * .5).astype(np.float32), 2.5)
    o = np.clip(.6 + h * .5, 0, 1); c = np.repeat((.62 * grain(t, .5) * (.82 + .18 * o))[..., None], 3, 2)
    return dict(c=c, n=np.clip(normals(h, 14) + t['n'] * .3, -1, 1), r=np.full((N, N), .8, np.float32), o=o, h=h)
def tin():
    u, v = (X * 2) % 1 - .5, (Y * 2) % 1 - .5; e = .5 - np.maximum(abs(u), abs(v)); r = np.hypot(u, v); a = np.arctan2(v, u)
    h = np.where(e < .1, .6 + .3 * np.sin(e * 90), .2) + np.clip(1 - r / (.24 + .07 * np.cos(a * 8)), 0, 1) * .7
    h = blur(h.astype(np.float32), 3); c = np.repeat((.5 + .2 * h)[..., None], 3, 2)
    return dict(c=c, n=normals(h, 10), r=np.full((N, N), .45, np.float32), o=np.clip(.65 + h * .4, 0, 1), h=h)
def slats():  # linear metal ceiling
    t = load('Metal032'); f = (X * 12) % 1; j = np.clip(1 - np.minimum(f, 1 - f) / .12, 0, 1); h = 1 - blur(j, 1.5)
    c = np.repeat((.65 * grain(t, .3) * (.35 + .65 * h))[..., None], 3, 2)
    return dict(c=c, n=normals(h, 3), r=np.full((N, N), .5, np.float32), o=.5 + .5 * h, h=h)

# name: (source, engine kind, metres per repeat, relief as a fraction of a repeat, options)
def riveted():  # staggered hull plates with rows of rivets, over scanned painted steel
    t = load('blue_metal_plate'); w = load('rusty_metal_sheet')
    row = np.floor(Y * 2); u = (X + row * .5) % 1; v = (Y * 2) % 1
    du = np.minimum(u, 1 - u); dv = np.minimum(v, 1 - v) / 2; d = np.minimum(du, dv)
    seam = np.clip(1 - d / .004, 0, 1)
    a = np.hypot(du - .016, ((Y * 32) % 1 - .5) / 32); b = np.hypot(dv - .016, ((X * 32) % 1 - .5) / 32)
    riv = np.sqrt(np.clip(1 - (np.minimum(a, b) / .0055) ** 2, 0, 1))
    l = lum(t['c']); wl = lum(w['c']); grime = np.clip(1 - d / .05, 0, 1) * (.5 + norm(wl))
    c = .6 + (l - l.mean()) * 1.4 + (wl - wl.mean()) * .5 - .08 * grime - .2 * seam + .03 * riv
    h = np.clip(.45 + .55 * riv - .45 * blur(seam, 1.2) + (t['h'] - .5) * .08, 0, 1)
    return dict(c=np.repeat(c[..., None], 3, 2), n=normals(h, 3) + t['n'] * .5, r=np.clip(.5 + (w['r'] - w['r'].mean()) + grime * .2 - riv * .1, .3, .9), o=1 - .4 * blur(seam, 3), h=h)
def castgold():  # hammered, handled gold
    t = load('Metal032'); g = load('rust_coarse_01')
    l = lum(g['c']); l = l - blur(l, 60)
    c = .62 + l * 1.2 + (lum(t['c']) - lum(t['c']).mean()) * .5
    return dict(c=np.repeat(c[..., None], 3, 2), n=g['n'] * .35 + t['n'] * .6, r=.22 + .2 * norm(g['r'], 1, 99), o=np.ones((N, N), np.float32), h=.7 + .3 * g['h'])

SPEC = {
    'paint': (scan('plastered_wall_04', grey=2.5, calm=.3, rough=(.8, .92), nk=.5, flat=.15), 'plaster', 2.5, .001, {'matte': .5}),
    'oldpaint': (scan('painted_plaster_wall', grey=1.0, calm=.5, rough=(.7, .9)), 'plaster', 3.0, .0015, {}),
    'worn': (scan('worn_plaster_wall', sat=.6), 'plaster', 3.0, .003, {}),
    'damask': (dep(damask, 'Wallpaper001A'), 'plaster', .75, .001, {'matte': .3}),
    'floral': (dep(floral, 'Wallpaper001A'), 'plaster', .9, .001, {}),
    'silk': (dep(silk, 'Wallpaper001A'), 'plaster', .9, .001, {'matte': .3}),
    'stripe': (dep(stripe, 'Wallpaper001A'), 'plaster', 1.0, .001, {}),
    'panels': (scan('wooden_panels', 3, sat=.55, rough=(.35, .6)), 'panel', 2.0, .01, {}),
    'veneer': (scan('dark_wood', sat=.5, con=.8, rough=(.3, .5), flat=.5), 'wood', 1.5, .001, {}),
    'oak': (scan('oak_veneer_01', rough=(.4, .6), flat=.5), 'wood', 1.5, .001, {}),
    'boards': (scan('white_planks_clean', 12, grey=1.2, rough=(.55, .8)), 'planks', 2.0, .004, {}),
    'logs': (scan('wood_trunk_wall', 8, sat=.8), 'planks', 2.0, .02, {}),
    'cedar': (scan('japanese_cedar_planks', 10, sat=.45, rough=(.45, .7)), 'floor', 1.5, .003, {}),
    'parquet': (scan('rectangular_parquet', 8, sat=.7, rough=(.25, .45)), 'parquet', 2.4, .002, {}),
    'oakfloor': (scan('wooden_floor_01', 10, sat=.7, con=1.1, rough=(.35, .55)), 'floor', 2.2, .002, {}),
    'oldfloor': (scan('old_wood_floor', 10, sat=.8, rough=(.55, .8)), 'floor', 2.5, .004, {}),
    'marble': (scan('Marble014', rough=(.12, .25), flat=.2), 'marble', 2.0, .001, {}),
    'slab': (slabs('Marble014', 2), 'marble', 2.0, .002, {}),
    'checker': (slabs('Marble014', 4, 'Marble011', lift=.05), 'marble', 2.4, .002, {}),
    'darkmarble': (scan('Marble016', rough=(.12, .25), flat=.2), 'marble', 2.0, .001, {}),
    'limestone': (scan('Tiles143', 4, sat=.75, rough=(.3, .55)), 'tiles', 3.0, .004, {}),
    'terrazzo': (slabs('Terrazzo005', 2, rough=.25, soft=.3), 'tiles', 2.4, .0015, {}),
    'whitetile': (scan('Tiles107', 6, grey=1.0, rough=(.12, .7)), 'tiles', 1.5, .004, {}),
    'subway': (scan('Tiles136A', 10, grey=1.0, rough=(.12, .7)), 'tiles', 1.6, .005, {}),
    'iznik': (dep(iznik, 'GlazedTerracotta003'), 'tiles', 1.2, .003, {}),
    'lino': (scan('Tiles040', 4, sat=.6, calm=.2, rough=(.3, .6)), 'tiles', 2.4, .0015, {}),
    'oldlino': (scan('old_linoleum_flooring_01', 8, sat=.6, con=.55, rough=(.4, .65)), 'tiles', 2.4, .0015, {}),
    'terracotta': (scan('terracotta_floor_tiles', 6, sat=.8, rough=(.45, .75)), 'tiles', 2.0, .004, {}),
    'carpet': (scan('Carpet016', grey=1.5), 'carpet', 1.5, .003, {}),
    'offcarpet': (scan('Carpet012', sat=.7), 'carpet', 2.0, .003, {}),
    'hotelcarpet': (scan('Carpet008', grey=.6), 'carpet', 2.0, .003, {}),
    'scroll': (dep(scroll, 'Carpet016'), 'carpet', 1.6, .003, {}),
    'aircarpet': (scan('Carpet012', sat=.8, con=1.3), 'carpet', 1.2, .003, {}),
    'ceiling': (scan('OfficeCeiling001', 4), 'plaster', 2.4, .005, {}),
    'slats': (dep(slats, 'Metal032'), 'plaster', 2.4, .006, {}),
    'coffer': (dep(coffer, 'beige_wall_001'), 'plaster', 2.0, .03, {}),
    'tin': (dep(tin), 'plaster', 1.2, .012, {'matte': .2}),
    'block': (scan('PaintedBricks004', 8, grey=1.6, rough=(.5, .8)), 'concrete', 2.0, .006, {}),
    'screed': (scan('concrete_floor_worn_001', grey=1.0, calm=.6, rough=(.5, .8)), 'concrete', 4.0, .002, {}),
    'formed': (scan('concrete_wall_007', grey=1.0, calm=.6), 'concrete', 3.0, .005, {}),
    'deckplate': (scan('DiamondPlate009', sat=.5, rough=(.35, .6)), 'iron', 1.5, .006, {'metal': .7}),
    'hull': (scan('blue_metal_plate', grey=1.2, calm=.6, rough=(.45, .7), flat=.4), 'paint', 2.5, .002, {'metal': .2}),
    'brushed': (scan('Metal032', grey=.6, rough=(.3, .45), flat=.3), 'paint', 1.5, .001, {'metal': .8}),
    'raised': (dep(raised, 'Metal032'), 'tiles', 1.2, .004, {}),
    'lining': (dep(lining, 'Wallpaper001A'), 'plaster', 2.0, .001, {'matte': .3}),
    'tatami': (scan('Tatami004', 4, sat=.6), 'tatami', 3.6, .003, {}),
    'shoji': (dep(shoji, 'Wallpaper002C'), 'plaster', 1.8, .005, {}),
    'velvet': (scan('velour_velvet', grey=1.2), 'cloth', .8, .002, {}),
    'linen': (scan('rough_linen', grey=1.3), 'cloth', .8, .002, {}),
    'quilted': (scan('Fabric048', 6, grey=1.2), 'cloth', 1.0, .01, {}),
    'plaid': (scan('Fabric054', sat=.7), 'cloth', .8, .002, {}),
    'hide': (scan('Leather037', grey=1.5, rough=(.35, .6)), 'leather', .8, .002, {}),
    'rattan': (scan('Wicker010A', 12, sat=.8), 'bamboo', .6, .01, {}),
    'brick': (scan('whitewashed_brick', 12, grey=1.0), 'brick', 2.4, .01, {}),
    'riveted': (dep(riveted, 'blue_metal_plate', 'rusty_metal_sheet'), 'paint', 2.4, .003, {'metal': .25}),
    'plating': (scan('metal_plate_02', sat=.6, con=1.3, rough=(.35, .7)), 'iron', 2.0, .004, {'metal': .6}),
    'chipped': (scan('rusty_metal_sheet', sat=.8, con=1.2, rough=(.45, .85)), 'paint', 2.0, .002, {'metal': .3}),
    'timber': (scan('rough_wood', sat=.7, rough=(.7, .95)), 'wood', 1.5, .004, {}),
    'cratewood': (scan('raw_plank_wall', 10, sat=.7, rough=(.7, .9)), 'planks', 1.6, .005, {}),
    'shuttered': (scan('wood_textured_concrete', grey=1.8, calm=.6, rot=True), 'concrete', 4.0, .008, {}),
    'bunker': (scan('concrete_layers', grey=1.4, calm=.7), 'concrete', 4.0, .008, {}),
    'slabfloor': (scan('concrete_floor_damaged_01', grey=1.6, calm=.6, rough=(.5, .85)), 'concrete', 4.0, .004, {}),
    'cavern': (scan('rock_face_04', sat=.6, con=1.2, rough=(.45, .9)), 'cliff', 6.0, .03, {}),
    'ashlar': (scan('sandstone_blocks_05', 10, sat=.6), 'stone', 3.0, .015, {}),
    'flags': (scan('stone_floor', 16, sat=.6, rough=(.5, .85)), 'church', 3.0, .008, {}),
    'gold': (dep(castgold, 'Metal032', 'rust_coarse_01'), 'paint', 1.0, .001, {'metal': 1.0}),
}
def safe(s):
    try: fetch(s)
    except Exception as e: print('FAILED', s, e)
with ThreadPoolExecutor(8) as ex: list(ex.map(safe, sorted({s for v in SPEC.values() for s in v[0].src})))

BIG = {'panels', 'parquet', 'slab', 'checker', 'oakfloor', 'oldfloor', 'logs', 'damask', 'floral', 'scroll', 'limestone', 'iznik', 'hull', 'block', 'terrazzo', 'silk', 'riveted', 'bunker', 'cavern', 'ashlar', 'shuttered'}
meta = {}
for k, (src, kind, scale, depth, o) in SPEC.items():
    t = src()
    c = np.clip(t['c'], 0, 1); S = 768 if k in BIG else 512; D = 384 if k in BIG or depth >= .005 else 256
    u8(c).resize((S, S), Image.LANCZOS).save(f'{out}/{k}.webp', quality=72, method=5)
    u8(np.dstack([t['n'] * .5 + .5, t['r']])).resize((D, D), Image.LANCZOS).save(f'{out}/{k}_n.webp', quality=70, method=5)
    h = blur(np.clip(t['h'], 0, 1), 2); q = min(1, .25 + depth * 150); cav = np.clip(1 - (np.maximum(blur(h, 12) - h, 0) * 1.6 + (1 - h) * .2) * q, .3, 1)
    u8(np.dstack([h, np.minimum(1 - (1 - t['o']) * q, cav), np.full_like(h, .5)])).resize((256 if depth >= .004 else 128, ) * 2, Image.LANCZOS).save(f'{out}/{k}_h.webp', quality=65, method=5)
    avg = (c[::8, ::8].reshape(-1, 3) ** 2.2).mean(0)
    meta[k] = dict(kind=kind, scale=scale, depth=depth, avg=[round(float(v), 3) for v in avg], **({'asp': ASP[k]} if k in ASP else {}), **o)
with open(man, 'w') as f:
    f.write('// Generated by tests/cryptonomicon/art/rooms_surfaces.py\nexport const SURFS = {\n' + ',\n'.join(f'  {k}: {json.dumps(v, separators=(",", ":"))}' for k, v in meta.items()) + '\n};\n')
json.dump(sorted(USED), open(f'{work}/used.json', 'w'))
