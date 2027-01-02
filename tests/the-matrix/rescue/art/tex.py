"""Builds the rescue texture set in games/the-matrix/assets/rescue/tex/.
Sources are CC0 scans from ambientCG and Poly Haven (downloaded to /tmp/art/dl) plus procedural maps.
    python3 tests/the-matrix/rescue/art/tex.py [name...]      (needs numpy, scipy, pillow)
Outputs <name>_c.webp (colour), _n.webp (normal, OpenGL), _o.webp (R occlusion, G roughness, B metal).
"""
import os, sys, io, json, zipfile, urllib.request, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/rescue/tex'))
DL = '/tmp/art/dl'
os.makedirs(OUT, exist_ok=True); os.makedirs(DL, exist_ok=True)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONT2 = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'


def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 texture-build'})
        open(path, 'wb').write(urllib.request.urlopen(req, timeout=120).read())
    return path


def acg(aid, kind='Color', n=1024):
    z = zipfile.ZipFile(get(f'https://ambientcg.com/get?file={aid}_1K-JPG.zip', f'{DL}/{aid}.zip'))
    for f in z.namelist():
        if f.endswith(f'_{kind}.jpg'): return load(io.BytesIO(z.read(f)), n)
    raise KeyError(kind + ' in ' + str(z.namelist()))


def ph(aid, kind='Diffuse', n=1024):
    j = json.load(open(get(f'https://api.polyhaven.com/files/{aid}', f'{DL}/{aid}.json')))
    return load(get(j[kind]['1k']['jpg']['url'], f'{DL}/{aid}_{kind}.jpg'), n)


def load(f, n):
    im = Image.open(f).convert('RGB')
    if im.size != (n, n): im = im.resize((n, n), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


def save(name, a, q=82):
    a = np.clip(a, 0, 1)
    if a.ndim == 2: a = np.stack([a] * 3, -1)
    im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    p = f'{OUT}/{name}.webp'; im.save(p, quality=q, method=6)
    print(f'{name:16s} {im.size} {os.path.getsize(p) // 1024} KiB')


def small(a, n):
    if a.shape[0] == n: return a
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BILINEAR))
    return np.stack([small(a[..., i], n) for i in range(a.shape[2])], -1)


def orm(ao, r, m=0.0):
    f = lambda v: np.broadcast_to(np.asarray(v, np.float32), np.shape(r if np.ndim(r) else ao))
    return np.stack([f(ao), f(r), f(m)], -1)


# ---- tileable noise
def noise(n, f, seed=0, oct=1, gain=0.5):
    """Tileable fractal value noise in 0..1. f = base cells."""
    R = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(oct):
        k = max(1, int(f * 2 ** o))
        if k > n: break
        g = R.random((k, k)).astype(np.float32)
        out += amp * ndi.zoom(g, n / k, order=3, mode='grid-wrap', grid_mode=True)[:n, :n]
        tot += amp; amp *= gain
    out /= tot
    return np.clip((out - out.min()) / (out.max() - out.min() + 1e-9), 0, 1)


def spec(n, beta=2.0, seed=0, aniso=(1, 1)):
    R = np.random.default_rng(seed); w = R.standard_normal((n, n))
    fy = np.fft.fftfreq(n)[:, None] * aniso[1]; fx = np.fft.fftfreq(n)[None, :] * aniso[0]
    fr = np.sqrt(fx ** 2 + fy ** 2); fr[0, 0] = 1
    o = np.real(np.fft.ifft2(np.fft.fft2(w) / fr ** (beta / 2)))
    o = (o - o.mean()) / o.std(); return o.astype(np.float32)


def cells(n, k, seed=0):
    R = np.random.default_rng(seed); pts = R.random((k, 2)) * n
    t = cKDTree(pts, boxsize=n); y, x = np.mgrid[0:n, 0:n]
    d, i = t.query(np.stack([x.ravel(), y.ravel()], 1) + 0.5, k=2)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), i[:, 0].reshape(n, n), R.random(k).astype(np.float32)[i[:, 0]].reshape(n, n)


def normal(h, s=1.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    v = np.stack([-dx, dy, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    return v * 0.5 + 0.5


def lum(a): return a @ np.array([0.3, 0.59, 0.11], np.float32)
def col(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def ramp(t, *stops):
    t = np.clip(t, 0, 1); xs = np.linspace(0, 1, len(stops)); cs = np.array([col(c) for c in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1).astype(np.float32)
def norm01(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l + 1e-9), 0, 1)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return ndi.gaussian_filter(a, s, mode='wrap')


def joints(n, nx, ny, w=2.0, stagger=0.0):
    """Distance-based joint mask (1 in the joint) and per-tile random."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    row = np.floor(y * ny); xx = (x * nx + row * stagger) % nx
    fx = xx % 1; fy = (y * ny) % 1
    d = np.minimum(np.minimum(fx, 1 - fx) * n / nx, np.minimum(fy, 1 - fy) * n / ny)
    tid = (np.floor(xx) * 7.13 + row * 3.71); rnd = np.sin(tid * 12.9898) * 43758.5453; rnd -= np.floor(rnd)
    return 1 - ss(w * 0.5, w * 1.5, d), rnd.astype(np.float32), d


REG = {}
def tex(f): REG[f.__name__] = f; return f


# ---------------------------------------------------------------- lobby
@tex
def granite():
    n = 1024
    c = acg('Granite002A', 'Color', n); l = norm01(lum(c))
    # coarse pale feldspar flecks over the scan, like the film's cladding
    d1, d2, _, r1 = cells(n, 2600, 1); _, _, _, r2 = cells(n, 9000, 2)
    fleck = ss(0.78, 0.9, r1) * ss(1, 4, d2 - d1)
    t = np.clip(l * 0.7 + (r2 - 0.5) * 0.3 + fleck * 0.45, 0, 1)
    c = ramp(t, '#1c2220', '#343c39', '#4c5550', '#6c756f', '#a2aaa2')
    save('granite_c', c, 78)
    h = blur(t, 1.0); save('granite_n', small(normal(h, 1.2), 512), 80)
    save('granite_o', small(orm(1.0, 0.22 + 0.12 * (1 - t) + 0.1 * noise(n, 6, 3, 4)), 512), 80)


@tex
def marble():
    n = 1024
    c = acg('Marble009', 'Color', n); l = norm01(lum(c), 2, 99.5)
    v = norm01(lum(acg('Marble016', 'Color', n)), 5, 99.7)
    # calm grey-green body with fine pale veins
    t = np.clip(blur(l, 6) * 0.35 + l * 0.2 + v * 0.45 + (noise(n, 3, 21, 5) - 0.5) * 0.3 + 0.1, 0, 1)
    c = ramp(t, '#3a4640', '#4a5850', '#5c6a61', '#74827a', '#a4aea6')
    save('marble_c', c, 85)
    r = 0.1 + 0.1 * noise(n, 5, 4, 5) + 0.05 * t
    save('marble_o', small(orm(1.0, r), 512), 80)


@tex
def rubble():
    n = 512
    c = ph('concrete_debris', 'Diffuse', n); l = norm01(lum(c))
    save('rubble_c', ramp(l, '#2a2c2a', '#6d706a', '#b5b6ac'))
    save('rubble_n', ph('concrete_debris', 'nor_gl', n), 80)


# ---------------------------------------------------------------- office
@tex
def panel():
    """Painted wall board: faint roller texture."""
    n = 512
    a = noise(n, 4, 11, 6); b = spec(n, 1.0, 12)
    t = 0.86 + (a - 0.5) * 0.06 + b * 0.008
    save('panel_c', np.stack([t, t, t], -1))
    save('panel_n', normal(blur(b, 1.2) * 0.15 + a, 1.5), 75)


@tex
def carpet():
    n = 512
    R = np.random.default_rng(5); g = R.random((n, n)).astype(np.float32)
    y, x = np.mgrid[0:n, 0:n]
    # quarter-turned tiles with a fine rib
    q = ((x // 256) + (y // 256)) % 2
    rib = np.where(q, np.sin(x * math.pi / 4), np.sin(y * math.pi / 4)) * 0.5 + 0.5
    st = np.where(q, spec(n, 1.2, 6, (1, 6)), spec(n, 1.2, 7, (6, 1)))
    t = np.clip(0.5 + st * 0.16 + (g - 0.5) * 0.35 + (rib - 0.5) * 0.15 + (q - 0.5) * 0.03, 0, 1)
    j, _, _ = joints(n, 2, 2, 1.5)
    save('carpet_c', ramp(0.5 + (t - 0.5) * 0.6 - j * 0.1, '#1c1f1d', '#3d423e', '#6a6f68'))
    save('carpet_n', normal(blur(t, 0.7), 1.2), 75)


@tex
def leather():
    n = 512
    d1, d2, _, r = cells(n, 5000, 14); w = noise(n, 5, 15, 5)
    crease = 1 - np.abs(spec(n, 3.2, 16)); h = ss(0, 3, d2 - d1) * 0.5 + w * 2 - ss(0.8, 1, crease) * 0.8
    save('leather_c', np.clip(0.62 + (w - 0.5) * 0.2 + ss(0, 3, d2 - d1) * 0.08 - ss(0.8, 1, crease) * 0.1, 0, 1))
    save('leather_n', normal(blur(h, 0.8), 1.5), 80)


@tex
def wood():
    n = 512
    c = acg('Wood051', 'Color', n); l = norm01(lum(c))
    save('wood_c', ramp(l, '#0e0c0a', '#2a221c', '#4a3c30'))


# ---------------------------------------------------------------- concrete and metal
@tex
def concrete():
    n = 512
    c = ph('concrete_floor_02', 'Diffuse', n); l = lum(c); l = (l - l.mean()) / l.std()
    t = np.clip(0.66 + l * 0.06, 0, 1)
    save('concrete_c', np.stack([t, t, t * 0.98], -1))
    save('concrete_n', ph('concrete_floor_02', 'nor_gl', 512), 80)


@tex
def shaft():
    n = 1024
    c = ph('concrete_wall_006', 'Diffuse', n); l = norm01(lum(c))
    st = spec(n, 2.2, 21, (1, 8))
    t = np.clip(l - np.clip(st, 0, 3) * 0.12, 0, 1)
    save('shaft_c', small(ramp(t, '#23272a', '#565b5a', '#8d918c'), 512))
    save('shaft_n', ph('concrete_wall_006', 'nor_gl', 512), 80)


@tex
def pavers():
    """Speckled square roof pavers, 4x4 per tile."""
    n = 1024
    j, r, d = joints(n, 4, 4, 2.2)
    base = lum(ph('concrete_floor_02', 'Diffuse', n)); base = (base - base.mean()) / base.std()
    R = np.random.default_rng(8); g = R.random((n, n)).astype(np.float32)
    _, _, _, sp = cells(n, 30000, 9)
    stain = noise(n, 3, 10, 5)
    t = 0.55 + base * 0.06 + (r - 0.5) * 0.07 + (g - 0.5) * 0.1 + (sp > 0.92) * 0.1 - (sp < 0.1) * 0.1 - ss(0.55, 0.85, stain) * 0.08
    edge = ss(0, 10, d)
    t = t * (0.88 + 0.12 * edge); t = t * (1 - j) + 0.27 * j
    save('pavers_c', np.stack([t * 0.98, t, t * 0.98], -1), 75)
    h = edge * 1.0 + g * 0.08 + (r - 0.5) * 0.15
    save('pavers_n', small(normal(blur(h, 0.8), 3), 512), 80)
    save('pavers_o', small(orm(0.5 + 0.5 * edge, 0.75 + (r - 0.5) * 0.15 + j * 0.2), 256), 80)


@tex
def brushed():
    n = 512
    s = spec(n, 1.0, 31, (12, 1)); m = noise(n, 4, 32, 4)
    t = np.clip(0.8 + s * 0.04 + (m - 0.5) * 0.1, 0, 1)
    save('brushed_c', t)
    save('brushed_o', orm(1.0, np.clip(0.32 + s * 0.04 + (m - 0.5) * 0.2, 0, 1), 1.0), 75)


@tex
def tread():
    n = 512
    save('tread_c', ramp(norm01(lum(ph('metal_plate', 'Diffuse', n))), '#30343a', '#70767a', '#a8acae'))
    save('tread_n', ph('metal_plate', 'nor_gl', n), 80)


@tex
def grime():
    """Weathered painted metal / general wear, neutral for tinting."""
    n = 512
    a = noise(n, 4, 41, 6); s = spec(n, 2.0, 42, (1, 6)); f = spec(n, 0.8, 43)
    t = np.clip(0.85 + (a - 0.5) * 0.25 - np.clip(s - 0.8, 0, 3) * 0.08 + f * 0.015, 0, 1)
    save('grime_c', t)
    save('grime_o', small(orm(1.0, np.clip(0.55 + (a - 0.5) * 0.5, 0, 1), 0.0), 256), 75)


@tex
def skin():
    """Riveted aircraft skin. One tile = 2 x 2 panels."""
    n = 1024
    j, r, d = joints(n, 2, 4, 1.6, 0.5)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    # rivet rows beside the joints
    px = (x % 16) - 8; py = (y % 16) - 8
    row = np.floor(y / 256); xx = (x / 512 + row * 0.5) % 1; fy = (y / 256) % 1
    dx = np.minimum(xx, 1 - xx) * 512; dy = np.minimum(fy, 1 - fy) * 256
    rv = np.minimum(np.hypot(dx - 9, py), np.hypot(dy - 9, px))
    riv = 1 - ss(1.3, 2.8, rv)
    a = noise(n, 4, 51, 5); s = spec(n, 2.0, 52, (8, 1))
    t = 0.9 + (r - 0.5) * 0.06 + (a - 0.5) * 0.12 - np.clip(s - 1, 0, 3) * 0.04
    t = t * (1 - j * 0.55) + riv * 0.06
    save('skin_c', np.clip(t, 0, 1), 82)
    h = -j * 1.0 + riv * 0.8 + (a - 0.5) * 3 + (r - 0.5) * 0.4
    save('skin_n', small(normal(blur(h, 0.8), 1.6), 512), 82)
    save('skin_o', small(orm(1 - j * 0.5, np.clip(0.3 + (a - 0.5) * 0.25 + j * 0.3 + (r - 0.5) * 0.08, 0, 1), 0.35), 512), 78)


@tex
def quilt():
    n = 256
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n * 4
    u = (x + y) % 1; v = (x - y) % 1
    h = np.sin(u * math.pi) * np.sin(v * math.pi)
    h = np.sqrt(h) + spec(n, 1, 3) * 0.02
    save('quilt_c', 0.7 + 0.25 * h); save('quilt_n', normal(h, 2.5), 80)


@tex
def louvre():
    n = 256
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    f = (y % 32) / 32; a = noise(n, 4, 61, 4)
    t = (0.35 + 0.6 * f) * (0.85 + 0.2 * a); t[f > 0.9] = 0.15
    save('louvre_c', t); save('louvre_n', normal(f * 6, 1.0), 80)


@tex
def fabric():
    n = 256
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    w = np.sin(x * math.pi / 2) * np.sin(y * math.pi / 2)
    a = noise(n, 4, 71, 5)
    save('fabric_c', np.clip(0.8 + w * 0.06 + (a - 0.5) * 0.2, 0, 1)); save('fabric_n', normal(w * 0.2 + a * 2, 1), 75)


@tex
def water():
    n = 256
    h = spec(n, 3.0, 81) + 0.5 * spec(n, 2.5, 82, (1, 2))
    save('water_n', normal(blur(h, 1), 1.2), 85)


# ---------------------------------------------------------------- decals
def atlas(n, k): return Image.new('RGBA', (n, n), (0, 0, 0, 0))


@tex
def decals():
    """4x4 atlas of damage and grime decals (straight alpha)."""
    n = 256; A = np.zeros((1024, 1024, 4), np.float32)
    y, x = (np.mgrid[0:n, 0:n].astype(np.float32) - n / 2) / (n / 2); r = np.hypot(x, y); ang = np.arctan2(y, x)
    def put(i, rgb, a):
        a = a * (1 - ss(0.85, 0.98, np.maximum(abs(x), abs(y))))
        A[(i // 4) * n:(i // 4 + 1) * n, (i % 4) * n:(i % 4 + 1) * n] = np.concatenate([np.broadcast_to(rgb, (n, n, 3)), a[..., None]], -1)
    for i in range(4):   # 0-3 chipped stone craters
        nz = noise(n, 5, 100 + i, 6); f = noise(n, 24, 110 + i, 3)
        d1, d2, _, fr = cells(n, 90, 200 + i)
        shape = 0.45 + 0.05 * i + (nz - 0.5) * 0.6 + (fr - 0.5) * 0.12
        m = 1 - ss(shape - 0.02, shape + 0.01, r)
        core = 1 - ss(0.06, 0.13, r + (f - 0.5) * 0.12)
        shade = 0.5 + (f - 0.5) * 0.5 + (fr - 0.5) * 0.3 + y * 0.3 - (1 - ss(0.1, 0.4, r)) * 0.2 - (1 - ss(0, 2, d2 - d1)) * 0.15
        c = ramp(np.clip(shade, 0, 1), '#3a3c38', '#8d8f86', '#c9c9bd') * (1 - core[..., None] * 0.85)
        halo = (1 - ss(shape, shape + 0.3, r)) * 0.35 * f
        put(i, np.where(m[..., None] > 0.5, c, col('#9a9c94')), np.maximum(m, halo))
    for i in range(2):   # 4-5 bullet holes in plaster
        nz = noise(n, 8, 120 + i, 4); rr = r + (nz - 0.5) * 0.4
        core = 1 - ss(0.14, 0.2, rr); ring = 1 - ss(0.26, 0.36, rr)
        c = ramp(np.clip(0.6 - core + (nz - 0.5) * 0.5, 0, 1), '#050505', '#3a3a36', '#8a8a82')
        put(4 + i, np.where(ring[..., None] > 0.5, c, col('#202020')), np.maximum(ring, (1 - ss(0.2, 0.8, rr)) * 0.3))
    # 6 scorch
    nz = noise(n, 5, 130, 6); put(6, col('#0a0a0a'), np.clip((1 - ss(0.2, 0.95, r + (nz - 0.5) * 0.6)) * 0.9, 0, 1))
    # 7 dust patch
    nz = noise(n, 5, 131, 6); put(7, col('#a8aaa2'), np.clip((1 - ss(0.1, 0.95, r + (nz - 0.5) * 0.7)) * 0.6, 0, 1))
    # 8 grime streaks
    s = spec(n, 2, 132, (1, 10)); a = np.clip(s * 0.5 + 0.2, 0, 1) * (1 - ss(-1, 1, y)) * (1 - ss(0.5, 1, abs(x)))
    put(8, col('#15140f'), a * 0.7)
    # 9 oil stain
    nz = noise(n, 4, 133, 5); put(9, col('#0c0c0c'), (1 - ss(0.4, 0.7, r + (nz - 0.5) * 0.8)) * 0.6)
    # 10, 11 cracks
    for i in range(2):
        im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); R = random.Random(140 + i)
        def br(px, py, a, l, w):
            while l > 0:
                nx_, ny_ = px + math.cos(a) * 8, py + math.sin(a) * 8; d.line([px, py, nx_, ny_], 255, max(1, int(w))); px, py = nx_, ny_
                a += R.uniform(-0.5, 0.5); l -= 8; w *= 0.93
                if R.random() < 0.12 and w > 1: br(px, py, a + R.choice([-1, 1]) * 0.8, l * 0.6, w * 0.7)
        for k in range(7 if i else 4): br(128, 128, k * 2.4 + i, 120, 3)
        a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) / 255
        put(10 + i, col('#e8f4f0') if i else col('#101010'), a)
    # 12 soft blob shadow
    put(12, col('#000000'), (1 - ss(0, 1, r)) ** 1.5 * 0.8)
    # 13 blood
    nz = noise(n, 6, 150, 5); put(13, col('#2a0604'), (1 - ss(0.35, 0.45, r + (nz - 0.5) * 0.9)) * 0.9)
    # 14 cluster of small chips
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); R = random.Random(5)
    for k in range(40):
        a_, rr = R.random() * 6.3, abs(R.gauss(0, 45)); px, py, s_ = 128 + math.cos(a_) * rr, 128 + math.sin(a_) * rr, R.uniform(2, 9)
        d.polygon([(px + math.cos(t) * s_ * R.uniform(0.5, 1.3), py + math.sin(t) * s_ * R.uniform(0.5, 1.3)) for t in np.linspace(0, 6.28, 7)[:-1]], 255)
    a = np.asarray(im).astype(np.float32) / 255; inner = ndi.grey_erosion(a, 5)
    put(14, ramp(0.8 - inner * 0.6 + (noise(n, 30, 3) - 0.5) * 0.3, '#151515', '#77776f', '#c0c0b6'), a)
    # 15 edge wear strip
    nz = noise(n, 8, 160, 5); put(15, col('#b0b0a8'), (1 - ss(0.1, 0.5, abs(x) + (nz - 0.5) * 0.8)) * 0.8)
    save('decals_c', A, 85)


if __name__ == '__main__':
    names = sys.argv[1:] or list(REG)
    for k in names: REG[k]()
