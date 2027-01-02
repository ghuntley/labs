"""Builds the rescue texture set in games/the-matrix/assets/rescue/tex/.
Sources are CC0 scans from ambientCG and Poly Haven (downloaded to /tmp/art/dl) plus procedural maps.
    python3 tests/the-matrix/rescue/art/tex.py [name...]      (needs numpy, scipy, pillow)
Outputs <name>_c.webp (colour), _n.webp (normal, OpenGL), _o.webp (R occlusion, G roughness, B metal).
Surfaces with relief keep their height in the blue channel of the normal map: 1 at the polygon, 0 at full depth.
The depths live in games/the-matrix/acts/rescue/surfaces.js.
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
    p = f'{OUT}/{name}.webp'; im.save(p, quality=q, method=5)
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


def g1(a): return a[..., 0] if a.ndim == 3 else a
def grey(t): return np.stack([t, t, t], -1)
def fit(a, lo, hi, p=(2, 98)): return lo + (hi - lo) * norm01(a, *p)
def z(a): return (a - a.mean()) / (a.std() + 1e-9)
def grid(n): return np.mgrid[0:n, 0:n].astype(np.float32)


def cavity(h, s=6, k=2.0):
    """Occlusion from how far each texel lies below its surroundings."""
    return np.clip(1 - np.maximum(blur(h, s) - h, 0) * k - np.maximum(blur(h, s * 3) - h, 0) * k * 0.5, 0, 1)


def highpass(h, s): return h - blur(h, s)


def relief(h, depth, tile, k=1.0):
    """Normals of a 0..1 height field `depth` metres deep over a tile `tile` metres wide."""
    return normal(h, depth / (tile / h.shape[0]) * 0.5 * k)


def blend(a, b):
    """Add the slopes of two encoded normal maps."""
    u, v = a * 2 - 1, b * 2 - 1
    o = np.stack([u[..., 0] / np.maximum(u[..., 2], 0.2) + v[..., 0] / np.maximum(v[..., 2], 0.2), u[..., 1] / np.maximum(u[..., 2], 0.2) + v[..., 1] / np.maximum(v[..., 2], 0.2), np.ones_like(u[..., 0])], -1)
    o /= np.linalg.norm(o, axis=-1, keepdims=True); return o * 0.5 + 0.5


def soften(nm, k):
    v = nm * 2 - 1; v[..., :2] *= k; v /= np.linalg.norm(v, axis=-1, keepdims=True); return v * 0.5 + 0.5


def lines(n, count, seed, length=(20, 120), width=1, angle=None, spread=0.3):
    """Tileable mask of fine scratches."""
    R = random.Random(seed); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y, l = R.random() * n, R.random() * n, R.uniform(*length)
        a = R.uniform(0, math.pi) if angle is None else angle + R.gauss(0, spread); c = R.randint(90, 255)
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([x + ox, y + oy, x + ox + math.cos(a) * l, y + oy + math.sin(a) * l], c, width)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) / 255


def pits(n, count, seed, r=(1.5, 5)):
    """Tileable field of round air holes, 1 at their deepest."""
    R = np.random.default_rng(seed); out = np.zeros((n, n), np.float32)
    for _ in range(count):
        cx, cy, rad, dep = R.random() * n, R.random() * n, r[0] + (r[1] - r[0]) * R.random() ** 2, R.uniform(0.5, 1)
        m = int(rad) + 2; o = np.arange(-m, m + 1); ix, iy = int(cx), int(cy)
        dd = np.hypot(o[None, :] + ix - cx, o[:, None] + iy - cy) / rad
        v = np.sqrt(np.clip(1 - dd * dd, 0, 1)) * dep
        idx = np.ix_((o + iy) % n, (o + ix) % n); out[idx] = np.maximum(out[idx], v)
    return out


def cracks(n, count, seed, length=200, width=2):
    R = random.Random(seed); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    def run(x, y, a, l, w):
        while l > 0:
            nx, ny = x + math.cos(a) * 7, y + math.sin(a) * 7
            for ox in (-n, 0, n):
                for oy in (-n, 0, n): d.line([x + ox, y + oy, nx + ox, ny + oy], 255, max(1, int(round(w))))
            x, y, l = nx, ny, l - 7; a += R.uniform(-0.45, 0.45); w = max(1, w * 0.985)
            if R.random() < 0.05 and w > 1.2: run(x, y, a + R.choice([-1, 1]) * 0.9, l * 0.5, w * 0.7)
    for _ in range(count):
        x, y, a = R.random() * n, R.random() * n, R.uniform(0, 6.28)
        run(x, y, a, length * R.uniform(0.5, 1), width); run(x, y, a + math.pi, length * R.uniform(0.3, 0.8), width)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255


def surface(name, c, nm, ao, r, m=0.0, h=None, res=(1024, 512, 256), q=(82, 88, 80)):
    """Write one complete set. With `h` the height rides in the blue channel of the normal map."""
    n = r.shape[0] if np.ndim(r) else nm.shape[0]
    rc, rn, ro = [min(v, n) for v in res]
    if c is not None: save(name + '_c', small(c, rc), q[0])
    nm = small(nm, rn)
    if h is not None:
        nm = np.dstack([nm[..., 0], nm[..., 1], np.clip(small(h.astype(np.float32), rn), 0, 1)])
        save(name + '_n', nm, max(q[1], 92))
    else: save(name + '_n', nm, q[1])
    save(name + '_o', small(orm(np.clip(ao, 0, 1), np.clip(r, 0.03, 1), np.clip(m, 0, 1)), ro), q[2])


REG = {}
def tex(f): REG[f.__name__] = f; return f


# ---------------------------------------------------------------- lobby
@tex
def granite():
    n = 1024
    l = norm01(lum(acg('Granite002A', 'Color', n)))
    m = norm01(lum(acg('Granite004A', 'Color', n)))
    # polished dark granite: interlocked crystals, a scatter of pale feldspar, slow clouding across the slab
    y, x = grid(n)
    wx, wy = (noise(n, 16, 7, 3) - 0.5) * 14, (noise(n, 16, 8, 3) - 0.5) * 14
    R = np.random.default_rng(1); k = 7000; pts = R.random((k, 2)) * n
    d, i = cKDTree(pts, boxsize=n).query(np.stack([((x + wx) % n).ravel(), ((y + wy) % n).ravel()], 1), k=2)
    r1 = R.random(k).astype(np.float32)[i[:, 0]].reshape(n, n); edge = (d[:, 1] - d[:, 0]).reshape(n, n).astype(np.float32)
    cloud = noise(n, 3, 5, 4)
    fleck = ss(0.86, 0.97, r1) * ss(0.5, 3, edge)
    t = np.clip(0.12 + l * 0.42 + m * 0.22 + (r1 - 0.5) * 0.12 + fleck * 0.28 + (cloud - 0.5) * 0.22, 0, 1)
    c = ramp(t, '#1e2623', '#36403b', '#4c5852', '#6a776f', '#a3aea5')
    grain = ss(0, 3, edge)
    worn = ss(0.03, 0.01, r1) * grain
    h = 0.85 + (r1 - 0.5) * 0.08 - (1 - grain) * 0.06 - worn * 0.3 + (cloud - 0.5) * 0.12
    h = np.clip(blur(h, 1.5), 0, 1)
    scuff = noise(n, 6, 3, 4)
    r = 0.1 + 0.06 * (1 - t) + 0.1 * scuff + 0.2 * worn + 0.06 * lines(n, 60, 4, (40, 200))
    surface('granite', c, relief(h, 0.003, 1.1, 1.2), cavity(h, 5, 0.6), r, h=h, res=(1024, 512, 512), q=(80, 92, 80))


@tex
def marble():
    n = 1024
    l = norm01(lum(acg('Marble009', 'Color', n)), 2, 99.7)
    v = norm01(lum(acg('Marble006', 'Color', n)), 5, 99.7)
    f = norm01(lum(acg('Marble016', 'Color', n)), 5, 99.7)
    # dark green serpentine marble, clouded and crossed by pale veins
    t = np.clip(blur(l, 8) * 0.3 + l * 0.38 + v * 0.3 + f * 0.22 + (noise(n, 3, 21, 5) - 0.5) * 0.25 - 0.04, 0, 1)
    c = ramp(t, '#232d28', '#36443c', '#4b5a51', '#6c7b71', '#b4bdb2')
    wear = noise(n, 5, 4, 5); sc = lines(n, 120, 6, (30, 160))
    r = 0.07 + 0.08 * wear + 0.03 * t + 0.08 * sc
    # polished slabs are never quite flat
    h = noise(n, 3, 8, 2) * 5 + blur(g1(acg('Marble009', 'Displacement', n)), 4) * 0.2 - sc * 0.05
    surface('marble', c, normal(h, 4), np.ones_like(r), r, res=(1024, 512, 512), q=(85, 88, 82))


@tex
def rubble():
    """Freshly broken concrete: the fractured facets of a scanned rock face over rough cement with exposed aggregate."""
    n = 1024
    l1 = norm01(lum(ph('rock_face_03', 'Diffuse', n))); h1 = norm01(g1(ph('rock_face_03', 'Displacement', n)), 0.5, 99.5)
    l2 = norm01(lum(ph('rock_boulder_dry', 'Diffuse', n))); h2 = norm01(g1(ph('rock_boulder_dry', 'Displacement', n)), 0.5, 99.5)
    arm = ph('rock_face_03', 'arm', n)
    agg = np.tile(g1(acg('Concrete018', 'Displacement', 512)), (2, 2)); agg = norm01(agg)
    where = ss(0.4, 0.7, noise(n, 4, 37, 4))
    h = norm01(h1 * 0.75 + h2 * 0.25 + agg * 0.1 * where, 0.5, 99.5)
    ao = np.clip(cavity(h, 8, 2.2) * (0.55 + 0.5 * arm[..., 0]), 0.3, 1)
    t = np.clip(0.12 + l1 * 0.42 + l2 * 0.3 + (h - 0.5) * 0.4 - (1 - agg) * 0.18 * where, 0, 1)
    c = ramp(t, '#3a3c38', '#80837b', '#bcbdb3') * (0.6 + 0.4 * ao[..., None])
    r = fit(arm[..., 1], 0.84, 0.97)
    nm = blend(blend(ph('rock_face_03', 'nor_gl', n), soften(ph('rock_boulder_dry', 'nor_gl', n), 0.5)), soften(relief(agg * where, 0.004, 1.0), 0.6))
    surface('rubble', c, nm, ao, r, h=h, res=(1024, 768, 256), q=(78, 90, 78))


# ---------------------------------------------------------------- office
@tex
def panel():
    """Painted wall board: roller stipple, faint trowel marks and the odd pinhole."""
    n = 1024
    a = noise(n, 4, 11, 6); b = spec(n, 1.0, 12)
    stipple = z(blur(spec(n, 0.6, 13), 1.1))
    trowel = z(blur(spec(n, 2.6, 14, (3, 1)), 4))
    holes = pits(n, 50, 15, (1.2, 2.6))
    h = np.clip(0.7 + (a - 0.5) * 0.4 + stipple * 0.025 + trowel * 0.05 - holes * 0.4, 0, 1)
    t = 0.86 + (a - 0.5) * 0.06 + b * 0.006 - holes * 0.05
    r = 0.58 + (noise(n, 5, 16, 5) - 0.5) * 0.16 + stipple * 0.01 + holes * 0.15
    surface('panel', grey(t), relief(h, 0.003, 2.0, 2.2), cavity(h, 4, 1.0), r, h=h, res=(512, 512, 256), q=(82, 92, 80))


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
    c = ramp(0.5 + (t - 0.5) * 0.6 - j * 0.1, '#1c1f1d', '#3d423e', '#6a6f68')
    h = blur(t, 0.7) - j * 0.6
    worn = ss(0.4, 0.9, noise(n, 3, 8, 4))
    surface('carpet', c, normal(h, 1.2), cavity(h, 3, 0.6), 0.97 - worn * 0.06 - (t - 0.5) * 0.06, res=(512, 512, 256), q=(82, 80, 78))


@tex
def leather():
    n = 512
    d1, d2, _, r = cells(n, 5000, 14); w = noise(n, 5, 15, 5)
    crease = 1 - np.abs(spec(n, 3.2, 16)); pebble = ss(0, 3, d2 - d1); cr = ss(0.85, 1, crease) * ss(0.4, 0.7, noise(n, 3, 17, 3)) * 0.7
    h = pebble * 0.5 + w * 2 - cr * 0.8
    c = np.clip(0.62 + (w - 0.5) * 0.2 + pebble * 0.08 - cr * 0.1, 0, 1)
    # pebble tops are burnished, creases stay matte
    rough = 0.52 - pebble * 0.12 + (w - 0.5) * 0.12 + cr * 0.12
    surface('leather', grey(c), normal(blur(h, 0.8), 1.5), cavity(h, 3, 1.0), rough, res=(512, 512, 256), q=(82, 80, 80))


@tex
def wood():
    n = 1024
    c = acg('Wood051', 'Color', n); l = norm01(lum(c))
    d = norm01(g1(acg('Wood051', 'Displacement', n)))
    rr = norm01(g1(acg('Wood051', 'Roughness', n)))
    # lacquered veneer: pores show through the finish
    c = ramp(l, '#1a1512', '#332a22', '#52443a')
    r = 0.28 + (1 - d) * 0.18 + rr * 0.08 + (noise(n, 4, 9, 4) - 0.5) * 0.1
    surface('wood', c, normal(blur(d, 1.2), 1.6), cavity(d, 4, 0.8), r, res=(512, 512, 256), q=(82, 85, 80))


# ---------------------------------------------------------------- concrete and metal
@tex
def concrete():
    """Cast concrete: formwork seams, air holes, trowel swirl and hairline cracks. One tile is about 3 m."""
    n = 1024
    c = ph('concrete_floor_02', 'Diffuse', n); l = z(lum(c))
    scan = z(highpass(g1(ph('concrete_floor_02', 'Displacement', n)), 60))
    _, tid, d = joints(n, 2, 2, 2.0)
    seam = 1 - ss(1.0, 5.0, d + (noise(n, 40, 3, 2) - 0.5) * 3)
    lip = ss(4, 14, d)
    holes = pits(n, 700, 17, (1.3, 5.5)); cr = cracks(n, 3, 18, 260, 2.2)
    swirl = z(blur(spec(n, 2.2, 19), 1.5)); grain = z(blur(spec(n, 0.8, 20), 1.0))
    h = 0.72 + (tid - 0.5) * 0.12 + np.clip(scan, -3, 3) * 0.05 + swirl * 0.04 + grain * 0.015 - (1 - lip) * 0.1
    h = np.clip(h - seam * 0.6 - holes * 0.4 - cr * 0.35, 0, 1)
    t = np.clip(0.66 + l * 0.06 + (tid - 0.5) * 0.04 + grain * 0.008, 0, 1)
    t = t * (1 - 0.3 * seam) * (1 - 0.35 * holes) * (1 - 0.3 * cr)
    rr = norm01(g1(ph('concrete_floor_02', 'Rough', n)))
    r = 0.78 + rr * 0.14 + (noise(n, 4, 22, 4) - 0.5) * 0.12 + seam * 0.1
    surface('concrete', np.stack([t, t, t * 0.98], -1), relief(h, 0.012, 3.0, 1.5), cavity(h, 6, 1.8), r, h=h, res=(768, 768, 256), q=(80, 92, 78))


@tex
def shaft():
    """Board-formed hoistway concrete with tie holes and pour lines. One tile is 2 m."""
    n = 1024
    c = ph('concrete_wall_006', 'Diffuse', n); l = norm01(lum(c))
    st = spec(n, 2.2, 21, (1, 8))
    t = np.clip(l - np.clip(st, 0, 3) * 0.12, 0, 1)
    scan = z(g1(ph('concrete_wall_006', 'Displacement', n)))
    y, x = grid(n)
    # horizontal form boards
    boards = 8; row = np.floor(y / n * boards); fy = (y / n * boards) % 1
    off = (np.sin(row * 12.9898) * 43758.5453) % 1
    edge = np.minimum(fy, 1 - fy) * n / boards
    groove = 1 - ss(0.5, 4, edge + (noise(n, 30, 23, 2) - 0.5) * 4)
    wood = z(spec(n, 1.8, 24, (14, 1)))
    # tie holes on a 0.5 m grid
    tx = ((x + 128) % 256) - 128; ty = ((y + 128) % 256) - 128; td = np.hypot(tx, ty)
    tie = 1 - ss(5, 9, td)
    holes = pits(n, 500, 25, (1.3, 5))
    pour = 1 - ss(2, 8, np.minimum(y, n - y))
    h = 0.7 + (off - 0.5) * 0.14 + np.clip(scan, -3, 3) * 0.05 + wood * 0.025
    h = np.clip(h - groove * 0.25 - tie * 0.7 - holes * 0.3 - pour * 0.4, 0, 1)
    t = np.clip(t + (off - 0.5) * 0.08 + wood * 0.02 - groove * 0.12 - tie * 0.4 - holes * 0.2 - pour * 0.15, 0, 1)
    damp = ss(0.8, 2.2, st)
    r = 0.9 - damp * 0.3 + (noise(n, 5, 26, 4) - 0.5) * 0.12
    surface('shaft', ramp(t, '#23272a', '#565b5a', '#8d918c'), relief(h, 0.02, 2.0, 1.0), cavity(h, 6, 1.8), r, h=h, res=(768, 768, 256), q=(80, 92, 78))


@tex
def pavers():
    """Speckled square roof pavers, 4x4 per tile of about 3.5 m, with open joints and chipped arrises."""
    n = 1024
    j, r, d = joints(n, 4, 4, 2.2)
    y, x = grid(n); fx, fy = (x / n * 4) % 1 - 0.5, (y / n * 4) % 1 - 0.5
    base = z(lum(ph('concrete_floor_02', 'Diffuse', n)))
    scan = z(highpass(g1(ph('concrete_floor_02', 'Displacement', n)), 40))
    R = np.random.default_rng(8); g = R.random((n, n)).astype(np.float32)
    d1, d2, _, sp = cells(n, 30000, 9)
    stain = noise(n, 3, 10, 5)
    t = 0.55 + base * 0.06 + (r - 0.5) * 0.07 + (g - 0.5) * 0.1 + (sp > 0.92) * 0.1 - (sp < 0.1) * 0.1 - ss(0.55, 0.85, stain) * 0.08
    # each slab settles at its own height and tilt; some corners are chipped
    r2 = (r * 7.31) % 1; r3 = (r * 3.17) % 1
    chipn = noise(n, 16, 11, 5)
    corner = 1 - ss(0.0, 0.12, (0.5 - np.abs(fx)) + (0.5 - np.abs(fy)))
    chip = ss(0.7, 0.76, chipn + corner * 0.12 * (r3 > 0.4)) * (1 - ss(3, 16, d))
    dd = d - chip * 7
    edge = ss(1.5, 7, dd)
    cr = cracks(n, 2, 12, 180, 2.0) * (r2 > 0.55)
    agg = ss(0, 2.5, d2 - d1) * sp
    sand = z(blur(g, 1.0))
    top = 0.82 + (r - 0.5) * 0.12 + (fx * (r2 - 0.5) + fy * (r3 - 0.5)) * 0.16 + np.clip(scan, -3, 3) * 0.015 + (agg - 0.4) * 0.04 - cr * 0.3
    h = np.clip(0.08 + sand * 0.02 + edge * (top - 0.08), 0, 1)
    t = t * (0.9 + 0.1 * ss(0, 10, d)) + chip * edge * 0.04 - cr * 0.18
    jm = 1 - ss(1, 3.5, dd)
    t = t * (1 - jm) + (0.25 + sand * 0.03) * jm
    rough = 0.74 + (r - 0.5) * 0.14 + (stain - 0.5) * 0.12 + (agg - 0.4) * 0.08
    rough = rough * (1 - jm) + 0.97 * jm
    ao = np.clip(0.35 + 0.65 * ss(0, 6, dd) - cr * 0.4, 0, 1)
    surface('pavers', np.stack([t * 0.98, t, t * 0.98], -1), relief(blur(h, 0.6), 0.015, 3.5, 1.3), ao, rough, h=blur(h, 0.6), res=(1024, 1024, 512), q=(75, 92, 80))


@tex
def brushed():
    n = 512
    s = spec(n, 1.0, 31, (12, 1)); m = noise(n, 4, 32, 4)
    t = np.clip(0.8 + s * 0.04 + (m - 0.5) * 0.1, 0, 1)
    smudge = ss(0.55, 0.85, noise(n, 6, 33, 5)); sc = lines(n, 40, 34, (20, 90))
    r = np.clip(0.3 + s * 0.05 + (m - 0.5) * 0.2 + smudge * 0.1 + sc * 0.1, 0, 1)
    surface('brushed', grey(t), normal(blur(s, 0.6) * 0.08 + m * 2.0 - sc * 0.3, 1.5), np.ones_like(r), r, 1.0, res=(512, 512, 512), q=(82, 85, 78))


@tex
def tread():
    """Diamond tread plate. One tile is 1 m."""
    n = 1024; k = 20
    y, x = grid(n); u, v = x / n * k, y / n * k
    iu, iv = np.floor(u), np.floor(v); fu, fv = u % 1 - 0.5, v % 1 - 0.5
    flip = np.where((iu + iv) % 2 == 0, 1, -1)
    a = (fu + fv * flip) * 0.7071; b = (fu - fv * flip) * 0.7071
    # one long tapered lozenge per cell
    e = np.abs(a) / 0.62 + np.abs(b) / 0.17
    bar = 1 - ss(0.6, 1.0, e)
    arm = ph('metal_plate', 'arm', n); scan = norm01(lum(ph('metal_plate', 'Diffuse', n)))
    dirt = ss(0.5, 0.9, noise(n, 5, 35, 5)) * (1 - bar * 0.7)
    h = np.clip(0.15 + bar * 0.8 + (noise(n, 4, 36, 3) - 0.5) * 0.08, 0, 1)
    t = np.clip(0.32 + scan * 0.35 + bar * 0.2 - dirt * 0.2, 0, 1)
    r = 0.55 - bar * 0.13 + dirt * 0.22 + (norm01(arm[..., 1]) - 0.5) * 0.12
    m = 1 - dirt * 0.6
    surface('tread', ramp(t, '#30343a', '#70767a', '#a8acae'), relief(blur(h, 0.8), 0.004, 1.0, 1.0), cavity(h, 5, 1.2), r, m, h=blur(h, 0.8), res=(512, 768, 512), q=(80, 92, 78))


@tex
def grime():
    """Weathered painted metal / general wear, neutral for tinting."""
    n = 512
    a = noise(n, 4, 41, 6); s = spec(n, 2.0, 42, (1, 6)); f = spec(n, 0.8, 43)
    streak = np.clip(s - 0.8, 0, 3)
    t = np.clip(0.85 + (a - 0.5) * 0.25 - streak * 0.08 + f * 0.015, 0, 1)
    # orange-peel paint, shallow dents and small chips
    peel = z(blur(spec(n, 0.5, 44), 1.3)); sc = lines(n, 40, 46, (10, 50))
    flake = ss(0.8, 0.84, noise(n, 48, 45, 3) * 0.7 + noise(n, 6, 47, 3) * 0.4)
    h = blur(a, 3) * 1.5 + peel * 0.05 - flake * 0.25 - sc * 0.25
    t = t - flake * 0.08 + sc * 0.03
    r = np.clip(0.54 + (a - 0.5) * 0.4 + flake * 0.2 + streak * 0.05 - sc * 0.1, 0, 1)
    surface('grime', grey(t), normal(blur(h, 0.7), 1.4), cavity(h, 3, 0.6), r, res=(512, 512, 256), q=(82, 82, 78))


@tex
def galv():
    """Weathered galvanised sheet: zinc spangle, white bloom and streaks."""
    n = 512
    d1, d2, _, r1 = cells(n, 5000, 47); _, _, _, r2 = cells(n, 9000, 48)
    a = noise(n, 4, 49, 6); s = np.clip(spec(n, 2.0, 50, (1, 6)) - 0.8, 0, 3)
    bloom = ss(0.6, 0.85, noise(n, 6, 51, 5))
    t = np.clip(0.86 + (r1 - 0.5) * 0.04 + (r2 - 0.5) * 0.03 + (a - 0.5) * 0.07 - s * 0.03 + bloom * 0.02, 0, 1)
    h = blur(a, 3) * 0.4 + (r1 - 0.5) * 0.05 + bloom * 0.05
    r = np.clip(0.5 + (r1 - 0.5) * 0.08 + (a - 0.5) * 0.1 + bloom * 0.08 + s * 0.03, 0, 1)
    # Years outdoors leave a dull oxide skin, which shades as a dielectric.
    m = 0.0
    surface('galv', grey(t), normal(blur(h, 0.8), 1.5), np.ones_like(r), r, m, res=(512, 512, 256), q=(82, 82, 80))


@tex
def skin():
    """Riveted aircraft skin. One tile = 2 x 4 panels over 2.4 m."""
    n = 1024
    j, r, d = joints(n, 2, 4, 1.6, 0.5)
    y, x = grid(n)
    # rivet rows beside the joints
    px = (x % 16) - 8; py = (y % 16) - 8
    row = np.floor(y / 256); xx = (x / 512 + row * 0.5) % 1; fy = (y / 256) % 1
    dx = np.minimum(xx, 1 - xx) * 512; dy = np.minimum(fy, 1 - fy) * 256
    rv = np.minimum(np.hypot(dx - 9, py), np.hypot(dy - 9, px))
    riv = 1 - ss(1.3, 2.8, rv)
    a = noise(n, 4, 51, 5); s = spec(n, 2.0, 52, (8, 1))
    streak = np.clip(s - 1, 0, 3)
    chip = ss(0.72, 0.78, noise(n, 30, 53, 4)) * (1 - ss(2, 14, d))
    sc = lines(n, 50, 54, (20, 100), 1, 0, 0.25)
    t = 0.9 + (r - 0.5) * 0.06 + (a - 0.5) * 0.12 - streak * 0.04
    t = t * (1 - j * 0.55) + riv * 0.06 + chip * 0.08 + sc * 0.04
    # oil-canning between the frames
    can = np.sin(xx * math.pi) * np.sin(fy * math.pi)
    h = 0.72 + (r - 0.5) * 0.1 - can * 0.15 * (0.5 + r) + (a - 0.5) * 0.15 - j * 0.6 + riv * 0.25 - chip * 0.05
    h = np.clip(blur(h, 0.7), 0, 1)
    r_ = np.clip(0.3 + (a - 0.5) * 0.25 + j * 0.3 + (r - 0.5) * 0.08 + streak * 0.08 + sc * 0.1, 0, 1)
    # metallic paint; chips bare the aluminium
    surface('skin', grey(np.clip(t, 0, 1)), relief(h, 0.004, 2.4, 2.2), 1 - j * 0.5, r_, np.clip(0.2 + chip * 0.8, 0, 1), h=h, res=(1024, 1024, 512), q=(82, 92, 80))


@tex
def quilt():
    n = 512
    y, x = grid(n) / n * 4
    u = (x + y) % 1; v = (x - y) % 1
    p = np.sin(u * math.pi) * np.sin(v * math.pi)
    puff = np.sqrt(np.clip(p, 0, 1))
    # stitches along the seams and wrinkles pulled toward the corners
    seam = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    along = np.where(np.minimum(u, 1 - u) < np.minimum(v, 1 - v), v, u)
    stitch = (1 - ss(0.0, 0.015, seam)) * (np.sin(along * math.pi * 24) > 0)
    wr = z(blur(spec(n, 2.2, 4), 1.5)) * (1 - puff)
    weave = spec(n, 1, 3)
    h = np.clip(0.08 + puff * 0.85 + wr * 0.05 + stitch * 0.08 + weave * 0.008, 0, 1)
    c = 0.7 + 0.25 * puff + weave * 0.01 + stitch * 0.1
    surface('quilt', grey(c), relief(blur(h, 0.8), 0.012, 0.6, 0.8), 0.55 + 0.45 * ss(0, 0.5, puff), 0.92 - puff * 0.12 + weave * 0.02, h=h, res=(256, 512, 256), q=(82, 92, 78))


@tex
def louvre():
    """Angled louvre blades, 8 per tile."""
    n = 512
    y, x = grid(n)
    f = (y % 64) / 64; a = noise(n, 4, 61, 4)
    # each blade leans out toward its lower lip, then drops away into the gap
    blade = np.where(f < 0.86, 0.25 + 0.75 * f / 0.86, 1 - ss(0.86, 0.95, f) * 0.95)
    blade = np.where(f >= 0.95, 0.05 + 0.2 * (f - 0.95) / 0.05, blade)
    h = np.clip(blur(blade.astype(np.float32), 0.8), 0, 1)
    gap = ss(0.86, 0.9, f)
    t = (0.45 + 0.5 * np.minimum(f / 0.86, 1)) * (0.85 + 0.2 * a); t = t * (1 - gap) + 0.15 * gap
    ao = np.where(f < 0.86, 0.45 + 0.55 * ss(0, 0.5, f), 0.25)
    r = 0.42 + (a - 0.5) * 0.25 + (1 - np.minimum(f / 0.86, 1)) * 0.15
    surface('louvre', grey(t), relief(h, 0.03, 0.8, 0.6), ao, r + 0.05, 0.0, h=h, res=(256, 512, 256), q=(82, 92, 80))


@tex
def fabric():
    n = 512
    y, x = grid(n)
    w = np.sin(x * math.pi / 2) * np.sin(y * math.pi / 2)
    a = noise(n, 4, 71, 5); slub = z(spec(n, 1.5, 72, (8, 1)))
    c = np.clip(0.8 + w * 0.06 + (a - 0.5) * 0.2 + slub * 0.015, 0, 1)
    h = w * 0.2 + a * 2 + slub * 0.08
    surface('fabric', grey(c), normal(h, 1), cavity(h, 2, 1.0), 0.93 - w * 0.04 + (a - 0.5) * 0.1, res=(256, 256, 256), q=(82, 80, 75))


@tex
def water():
    n = 256
    h = spec(n, 3.0, 81) + 0.5 * spec(n, 2.5, 82, (1, 2))
    save('water_n', normal(blur(h, 1), 1.2), 85)


@tex
def clad():
    """Detail for the procedural facades: precast grain and pores. One tile is about 4 m.
    Colour is a neutral multiplier; the ORM map holds occlusion, roughness and, in blue, rain streaking."""
    n = 512
    scan = z(highpass(g1(ph('concrete_wall_006', 'Displacement', n)), 30)); l = z(lum(ph('concrete_wall_006', 'Diffuse', n)))
    holes = pits(n, 300, 85, (1.0, 3.0)); a = noise(n, 4, 86, 5)
    h = np.clip(scan, -3, 3) * 0.5 - holes * 1.5
    t = np.clip(0.8 + l * 0.05 + (a - 0.5) * 0.1 - holes * 0.2, 0, 1)
    streak = norm01(spec(n, 2.0, 87, (1, 10)) * 0.7 + spec(n, 1.6, 88, (1, 4)) * 0.5)
    r = np.clip(0.5 + (a - 0.5) * 0.5 + np.clip(scan, -2, 2) * 0.06 + holes * 0.3, 0, 1)
    surface('clad', grey(t), normal(blur(h, 0.6), 1.0), cavity(h, 4, 0.5), r, streak, res=(512, 512, 512), q=(80, 85, 85))


@tex
def rope():
    """Laid wire rope. Strands twist once around per tile."""
    n = 256; y, x = grid(n) / n
    u = (x * 6 + y * 6) % 1; strand = np.sqrt(np.clip(np.sin(u * math.pi), 0, 1))
    wire = np.sin((x * 6 + y * 6) * 5 * 2 * math.pi - y * 2 * math.pi * 60) * 0.5 + 0.5
    a = noise(n, 4, 89, 4)
    h = strand + wire * 0.12 * strand
    t = np.clip(0.35 + strand * 0.45 + wire * 0.1 + (a - 0.5) * 0.2, 0, 1)
    surface('rope', grey(t), normal(blur(h, 0.7), 4), 0.4 + 0.6 * strand, 0.6 - strand * 0.2 + (a - 0.5) * 0.2, 1.0, res=(256, 256, 128), q=(82, 85, 80))


# Shared breakup for the flat palette materials. Roughness and metalness are multipliers around 0.8.
@tex
def coat():
    """Paint, plastic and rubber: fine peel, smudges and scuffs."""
    n = 512
    a = noise(n, 4, 91, 5); peel = z(blur(spec(n, 0.6, 92), 1.2)); sc = lines(n, 70, 93, (10, 70))
    smudge = ss(0.5, 0.8, noise(n, 7, 94, 4))
    h = a * 2 + peel * 0.08 - sc * 0.5
    surface('coat', None, normal(h, 1.2), np.ones_like(a), 0.8 + (a - 0.5) * 0.3 + smudge * 0.12 - sc * 0.15, 1.0, res=(512, 512, 256), q=(80, 82, 80))


@tex
def steel():
    """Bare and machined metal: brushing, scratches and handling marks."""
    n = 512
    a = noise(n, 4, 95, 5); s = spec(n, 1.0, 96, (10, 1)); sc = lines(n, 90, 97, (15, 90))
    smudge = ss(0.5, 0.8, noise(n, 6, 98, 5))
    h = a * 2 + s * 0.06 - sc * 0.5
    surface('steel', None, normal(blur(h, 0.5), 1.2), np.ones_like(a), 0.8 + (a - 0.5) * 0.3 + smudge * 0.15 + s * 0.03 - sc * 0.2, 1 - smudge * 0.1, res=(512, 512, 256), q=(80, 82, 80))


# ---------------------------------------------------------------- decals
class Atlas:
    """4x4 sheet of decals with colour, normals and surface response."""
    def __init__(s, n):
        s.n = n; s.A = np.zeros((n * 4, n * 4, 4), np.float32); s.N = np.zeros((n * 4, n * 4, 3), np.float32); s.O = np.zeros((n * 4, n * 4, 3), np.float32)
        s.N[...] = (0.5, 0.5, 1); s.O[...] = (1, 0.9, 0)
        s.y, s.x = (np.mgrid[0:n, 0:n].astype(np.float32) - n / 2) / (n / 2); s.r = np.hypot(s.x, s.y)

    def put(s, i, rgb, a, h=None, rough=0.9, metal=0.0, ao=None, k=6.0):
        n = s.n; a = np.clip(a, 0, 1) * (1 - ss(0.9, 0.99, np.maximum(abs(s.x), abs(s.y))))
        sl = (slice((i // 4) * n, (i // 4 + 1) * n), slice((i % 4) * n, (i % 4 + 1) * n))
        s.A[sl] = np.concatenate([np.broadcast_to(rgb, (n, n, 3)), a[..., None]], -1)
        if h is not None:
            h = ndi.gaussian_filter(np.broadcast_to(h, (n, n)).astype(np.float32), 1.0)
            dy, dx = np.gradient(h); v = np.stack([-dx * k, dy * k, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
            s.N[sl] = v * 0.5 + 0.5
            if ao is None: ao = np.clip(1 + np.minimum(h - ndi.gaussian_filter(h, 6), 0) * 0.8, 0.3, 1)
        f = lambda v: np.broadcast_to(np.asarray(v, np.float32), (n, n))
        s.O[sl] = np.stack([f(1.0 if ao is None else ao), f(rough), f(metal)], -1)

    def save(s, name):
        save(name + '_c', s.A, 85); save(name + '_n', s.N, 85); save(name + '_o', small(s.O, s.n * 2), 80)


@tex
def decals():
    """4x4 atlas of damage and grime decals (straight alpha)."""
    n = 256; D = Atlas(n); put = D.put; y, x, r = D.y, D.x, D.r
    for i in range(4):   # 0-3 chipped stone craters
        nz = noise(n, 5, 100 + i, 6); f = noise(n, 24, 110 + i, 3)
        d1, d2, _, fr = cells(n, 90, 200 + i)
        shape = 0.45 + 0.05 * i + (nz - 0.5) * 0.6 + (fr - 0.5) * 0.12
        m = 1 - ss(shape - 0.02, shape + 0.01, r)
        core = 1 - ss(0.06, 0.13, r + (f - 0.5) * 0.12)
        shade = 0.5 + (f - 0.5) * 0.5 + (fr - 0.5) * 0.3 + y * 0.3 - (1 - ss(0.1, 0.4, r)) * 0.2 - (1 - ss(0, 2, d2 - d1)) * 0.15
        c = ramp(np.clip(shade, 0, 1), '#3a3c38', '#8d8f86', '#c9c9bd') * (1 - core[..., None] * 0.85)
        halo = (1 - ss(shape, shape + 0.3, r)) * 0.35 * f
        put(i, np.where(m[..., None] > 0.5, c, col('#9a9c94')), np.maximum(m, halo), h=-m * (0.4 + (1 - ss(0, shape, r)) * 0.8 + (fr - 0.5) * 0.3 + (f - 0.5) * 0.3) - core, rough=0.92)
    for i in range(2):   # 4-5 bullet holes in plaster
        nz = noise(n, 8, 120 + i, 4); rr = r + (nz - 0.5) * 0.4
        core = 1 - ss(0.14, 0.2, rr); ring = 1 - ss(0.26, 0.36, rr)
        c = ramp(np.clip(0.6 - core + (nz - 0.5) * 0.5, 0, 1), '#050505', '#3a3a36', '#8a8a82')
        put(4 + i, np.where(ring[..., None] > 0.5, c, col('#202020')), np.maximum(ring, (1 - ss(0.2, 0.8, rr)) * 0.3), h=-ring * 0.6 - core * 1.2 + (nz - 0.5) * ring, rough=0.95)
    # 6 scorch
    nz = noise(n, 5, 130, 6); put(6, col('#0a0a0a'), np.clip((1 - ss(0.2, 0.95, r + (nz - 0.5) * 0.6)) * 0.9, 0, 1))
    # 7 dust patch
    nz = noise(n, 5, 131, 6); put(7, col('#a8aaa2'), np.clip((1 - ss(0.1, 0.95, r + (nz - 0.5) * 0.7)) * 0.6, 0, 1))
    # 8 grime streaks
    s = spec(n, 2, 132, (1, 10)); a = np.clip(s * 0.5 + 0.2, 0, 1) * (1 - ss(-1, 1, y)) * (1 - ss(0.5, 1, abs(x)))
    put(8, col('#15140f'), a * 0.7)
    # 9 oil stain
    nz = noise(n, 4, 133, 5); put(9, col('#0c0c0c'), (1 - ss(0.4, 0.7, r + (nz - 0.5) * 0.8)) * 0.6, rough=0.35)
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
        put(10 + i, col('#e8f4f0') if i else col('#101010'), a, h=-a, rough=0.4 if i else 0.95)
    # 12 soft blob shadow
    put(12, col('#000000'), (1 - ss(0, 1, r)) ** 1.5 * 0.8)
    # 13 blood
    nz = noise(n, 6, 150, 5); bm = 1 - ss(0.35, 0.45, r + (nz - 0.5) * 0.9); put(13, col('#2a0604'), bm * 0.9, h=bm * 0.15, rough=0.25)
    # 14 cluster of small chips
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); R = random.Random(5)
    for k in range(40):
        a_, rr = R.random() * 6.3, abs(R.gauss(0, 45)); px, py, s_ = 128 + math.cos(a_) * rr, 128 + math.sin(a_) * rr, R.uniform(2, 9)
        d.polygon([(px + math.cos(t) * s_ * R.uniform(0.5, 1.3), py + math.sin(t) * s_ * R.uniform(0.5, 1.3)) for t in np.linspace(0, 6.28, 7)[:-1]], 255)
    a = np.asarray(im).astype(np.float32) / 255; inner = ndi.grey_erosion(a, 5)
    put(14, ramp(0.8 - inner * 0.6 + (noise(n, 30, 3) - 0.5) * 0.3, '#151515', '#77776f', '#c0c0b6'), a, h=-a * 0.8, rough=0.92)
    # 15 edge wear strip
    nz = noise(n, 8, 160, 5); put(15, col('#b0b0a8'), (1 - ss(0.1, 0.5, abs(x) + (nz - 0.5) * 0.8)) * 0.8, rough=0.6)
    D.save('decals')


@tex
def ruin():
    """4x4 atlas of gunfire damage in stone: spalls, bullet scars, fields of chips and dust."""
    n = 384; D = Atlas(n); put = D.put; y, x, r = D.y, D.x, D.r
    scan = norm01(lum(ph('rock_face_03', 'Diffuse', n))); sh_ = norm01(g1(ph('rock_face_03', 'Displacement', n)))
    def spall(seed, blobs, rad=0.5):
        nz = noise(n, 6, seed, 6); f = noise(n, 40, seed + 1, 3)
        d1, d2, _, fr = cells(n, 120, seed + 2)
        m = np.zeros_like(r); hgt = np.zeros_like(r); core = np.zeros_like(r); halo = np.zeros_like(r)
        for (cx, cy, s, sy) in blobs:
            q = np.hypot(x - cx, (y - cy) / sy) / (rad * s) + (nz - 0.5) * 0.7 + (fr - 0.5) * 0.4
            mm = 1 - ss(0.97, 1.03, q)
            m = np.maximum(m, mm); hgt = np.maximum(hgt, np.clip(1 - q, 0, 1) ** 0.7)
            core = np.maximum(core, 1 - ss(0.05, 0.32, q + (f - 0.5) * 0.35 + (fr - 0.5) * 0.2)); halo = np.maximum(halo, 1 - ss(0.9, 1.7, q))
        shade = 0.6 + (scan - 0.5) * 0.8 + (sh_ - 0.5) * 0.5 + (f - 0.5) * 0.2 - hgt * 0.4 + y * 0.15
        c = ramp(np.clip(shade, 0, 1), '#1e201e', '#6a6d66', '#a8aaa0') * (1 - core[..., None] * 0.7)
        dust = halo ** 2 * 0.18 * (0.3 + f)
        rgb = c * m[..., None] + col('#80827a') * (1 - m[..., None])
        return rgb, np.maximum(m, dust), -m * (0.5 + hgt * 1.6 + (sh_ - 0.5) * 1.2) - core * 0.8
    put(0, *spall(300, [(0, 0, 1, 1)], 0.5), rough=0.93)
    put(1, *spall(310, [(0, 0, 1, 1.3)], 0.45), rough=0.93)
    put(2, *spall(320, [(-0.2, 0.1, 0.8, 1), (0.25, -0.15, 0.65, 1.1)], 0.5), rough=0.93)
    put(3, *spall(330, [(-0.45, 0.3, 0.5, 1), (-0.1, 0.1, 0.6, 1), (0.2, -0.05, 0.5, 1.2), (0.5, -0.3, 0.45, 1)], 0.5), rough=0.93)
    R = random.Random(4)
    put(4, *spall(340, [(R.gauss(0, 0.3), R.gauss(0, 0.3), R.uniform(0.2, 0.45), 1) for _ in range(11)], 0.5), rough=0.93)
    put(5, *spall(350, [(R.gauss(0, 0.08), -0.6 + i * 0.24, R.uniform(0.5, 0.8), 1.2) for i in range(6)], 0.4), rough=0.93)

    # Fields of crushed stone cut from scans of angular gravel: where cover thins, only the tallest chips remain.
    def scan_of(aid, k, off):
        m = 1024; w = int(n * k)
        get_ = lambda kind: small(acg(aid, kind, m)[off:off + w, off // 2:off // 2 + w], n)
        c, hh, ao, nm = lum(get_('Color')), g1(get_('Displacement')), g1(get_('AmbientOcclusion')), get_('NormalGL')
        sl = (slice(0, n), slice(0, n))
        return norm01(c[sl]), norm01(hh[sl]), ao[sl], nm[sl]
    def chips(seed, aid, k, off, dens, dust=0.5, brass=0):
        l, hh, ao, nm = scan_of(aid, k, off)
        nz = noise(n, 5, seed, 6); f = noise(n, 30, seed + 7, 3)
        cover = dens + (nz - 0.5) * 0.4
        # each stone of the scan stays or goes whole, so the field frays out chip by chip
        rel = hh - ndi.gaussian_filter(hh, 6)
        peaks = (rel == ndi.maximum_filter(rel, 7)) & (rel > 0.03)
        lab, cnt = ndi.label(peaks)
        _, (iy, ix) = ndi.distance_transform_edt(lab == 0, return_indices=True); ws = lab[iy, ix]
        pick = np.random.default_rng(seed).random(cnt + 1).astype(np.float32)[ws]
        mean = cover[iy, ix]
        stone = ss(-0.06, 0.02, rel)
        keep = (pick < mean * 1.3 - 0.03).astype(np.float32)
        a = np.maximum(keep * stone, ss(0.75, 0.9, cover))
        a = ndi.gaussian_filter(a, 0.6)
        # most chips are grey cement; some are dark flakes of the cladding itself
        tone = np.random.default_rng(seed + 1).random(cnt + 1).astype(np.float32)[ws]
        c = ramp(np.clip(l * 0.7 + 0.15 + (tone - 0.5) * 0.5, 0, 1), '#26282a', '#7c7e78', '#b8b8b0') * (0.35 + 0.65 * ao[..., None])
        c = np.where((tone < 0.25)[..., None], c * np.array([0.45, 0.52, 0.5], np.float32), c)
        sh = np.clip(ndi.gaussian_filter(ndi.shift(a, (3, 2), order=0), 2) - a, 0, 1) * 0.8
        da = np.clip(cover * dust * (0.3 + nz) * (0.7 + 0.5 * f), 0, 0.55)
        under = np.maximum(da, sh)
        ucol = col('#7e807a') * (1 - np.clip(sh * 2, 0, 1))[..., None] + col('#101110') * np.clip(sh * 2, 0, 1)[..., None]
        out = a + under * (1 - a)
        rgb = (c * a[..., None] + ucol * (under * (1 - a))[..., None]) / np.maximum(out, 1e-3)[..., None]
        rgb = np.where(out[..., None] < 0.02, col('#7e807a'), rgb)
        N = nm * a[..., None] + np.array([0.5, 0.5, 1.0], np.float32) * (1 - a[..., None])
        M = np.zeros_like(a)
        if brass:
            R = random.Random(seed); S = 2
            im = Image.new('RGBA', (n * S, n * S)); d = ImageDraw.Draw(im); mt = Image.new('L', (n * S, n * S)); dm = ImageDraw.Draw(mt)
            for _ in range(brass):
                px, py = R.gauss(0, 0.33), R.gauss(0, 0.33)
                if math.hypot(px, py) > 0.85: continue
                cx, cy = (px + 1) / 2 * n * S, (py + 1) / 2 * n * S; an = R.random() * 6.3; ln = R.uniform(5, 8) * S
                e = (cx + math.cos(an) * ln, cy + math.sin(an) * ln); v = R.uniform(0.7, 1.1)
                d.line([(cx + 2, cy + 3), (e[0] + 2, e[1] + 3)], fill=(12, 10, 8, 140), width=5)
                d.line([(cx, cy), e], fill=(int(170 * v), int(128 * v), int(62 * v), 255), width=5)
                d.line([(cx, cy - 1), (e[0], e[1] - 1)], fill=(min(255, int(225 * v)), int(190 * v), int(120 * v), 255), width=2)
                dm.line([(cx, cy), e], fill=255, width=5)
            A = np.asarray(im.resize((n, n), Image.LANCZOS)).astype(np.float32) / 255; M = np.asarray(mt.resize((n, n), Image.BILINEAR)).astype(np.float32) / 255
            ba = A[..., 3]; o2 = ba + out * (1 - ba)
            rgb = (A[..., :3] * ba[..., None] + rgb * (out * (1 - ba))[..., None]) / np.maximum(o2, 1e-3)[..., None]; out = o2
            N = N * (1 - ba[..., None]) + np.array([0.5, 0.5, 1.0], np.float32) * ba[..., None]
        return rgb, out, N, 0.9 - M * 0.55, M, 0.6 + 0.4 * ao
    def lay(i, rgb, a, N, rough, metal, ao):
        put(i, rgb, a, rough=rough, metal=metal, ao=ao)
        D.N[(i // 4) * n:(i // 4 + 1) * n, (i % 4) * n:(i % 4 + 1) * n] = N
    blob = lambda s, k=1.0: np.clip(k * (1.1 - r / s), 0, 1)
    lay(6, *chips(400, 'Gravel043', 1.8, 0, blob(0.85, 1.5), 0.8))
    lay(7, *chips(401, 'Gravel043', 1.7, 300, blob(0.9, 1.2) * 0.8, 0.5, 30))
    lay(8, *chips(402, 'Gravel043', 1.5, 400, blob(0.95, 1.2) * 0.55, 0.3, 20))
    lay(9, *chips(403, 'Gravel043', 1.8, 300, np.clip((1.0 - (y + 1) / 1.5) * 1.5, 0, 1) * np.clip((0.95 - abs(x)) * 3, 0, 1) * np.clip((y + 0.95) * 5, 0, 1), 0.7))
    lay(10, *chips(404, 'Gravel043', 1.5, 400, blob(0.9, 1.0) * 0.5, 0.25, 150))
    # 11 fan of settled dust
    nz = noise(n, 5, 410, 7); f = noise(n, 60, 411, 2)
    put(11, col('#80827a'), np.clip((1 - ss(0.0, 0.95, r + (nz - 0.5) * 0.8)) * 0.55 * (0.7 + 0.5 * f), 0, 1))
    # 12 dust run down a wall below an impact
    s = spec(n, 2, 412, (1, 12)); a = np.clip(s * 0.4 + 0.5, 0, 1) * (1 - ss(-0.8, 0.95, y)) * ss(-0.95, -0.7, y) * (1 - ss(0.1, 0.8, abs(x) / (0.6 + 0.4 * (y + 1) / 2)))
    put(12, col('#8a8c84'), a * 0.4)
    # 13 radiating cracks
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); R = random.Random(413)
    def br(px, py, a, l, w):
        while l > 0:
            nx_, ny_ = px + math.cos(a) * 9, py + math.sin(a) * 9; d.line([px, py, nx_, ny_], 255, max(1, int(w))); px, py = nx_, ny_
            a += R.uniform(-0.4, 0.4); l -= 9; w *= 0.95
            if R.random() < 0.1 and w > 1.3: br(px, py, a + R.choice([-1, 1]) * 0.8, l * 0.5, w * 0.7)
    for k in range(8): br(n / 2, n / 2, k * 0.8 + R.random() * 0.5, 170, 3.5)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    put(13, col('#15171a'), a * 0.9, h=-a, rough=0.95)
    # 14 soot
    nz = noise(n, 5, 414, 6); put(14, col('#0b0b0a'), np.clip((1 - ss(0.2, 0.95, r + (nz - 0.5) * 0.6)) * 0.9, 0, 1))
    # 15 scorch dragged along the floor
    nz = noise(n, 5, 415, 6); s = spec(n, 2, 416, (1, 8))
    put(15, col('#0c0b0a'), np.clip((1 - ss(0.3, 0.95, np.hypot(x * 1.2, y * 0.9) + (nz - 0.5) * 0.6 + s * 0.1)) * 0.85, 0, 1))
    save('ruin_c', D.A, 75); save('ruin_n', small(D.N, 1024), 85); save('ruin_o', small(D.O, n * 2), 80)


def spec3(shape, beta, seed):
    R = np.random.default_rng(seed); w = R.standard_normal(shape).astype(np.float32)
    f = np.meshgrid(*[np.fft.fftfreq(k) for k in shape], indexing='ij')
    fr = np.sqrt(sum(a * a for a in f)).astype(np.float32); fr[0, 0, 0] = 1
    o = np.real(np.fft.ifftn(np.fft.fftn(w) / fr ** (beta / 2))).astype(np.float32)
    return (o - o.mean()) / o.std()


def puffs3(shape, k, seed):
    """Rounded lobes: 1 at the heart of each cell, 0 in the creases between them."""
    R = np.random.default_rng(seed); S = np.array(shape, np.float32)
    t = cKDTree(R.random((k, 3)) * S)
    P = np.stack(np.meshgrid(*[np.arange(s, dtype=np.float32) for s in shape], indexing='ij'), -1).reshape(-1, 3)
    d = t.query(P, workers=4)[0].reshape(shape) / (np.prod(S) / k) ** (1 / 3)
    return np.sqrt(np.clip(1 - (d / 0.95) ** 2, 0, 1)).astype(np.float32)


@tex
def billow():
    """A 2x2 sheet of billowing dust clouds, each marched through a small volume. R is the light each part catches
    from above left, G the density, B a slow noise used to stir it."""
    n, D, out = 192, 96, 384; A = np.zeros((out * 2, out * 2, 3), np.float32)
    shape = (n, n, D)
    y, x, zz = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), np.linspace(-0.5, 0.5, D), indexing='ij')
    y, x, zz = [a.astype(np.float32) for a in (y, x, zz)]
    for i in range(4):
        s = 700 + i * 20; R = np.random.default_rng(s)
        body = np.full(shape, -1, np.float32)
        for _ in range(22):
            c = R.normal(0, [0.26, 0.26, 0.1]); c[:2] = np.clip(c[:2], -0.45, 0.45); r = R.uniform(0.2, 0.34)
            body = np.maximum(body, 1 - np.sqrt((y - c[0]) ** 2 + (x - c[1]) ** 2 + (zz - c[2]) ** 2) / r)
        body = ndi.gaussian_filter(np.maximum(body, -0.6), 4)
        lobe = puffs3(shape, 120, s + 1) * 0.55 + puffs3(shape, 600, s + 2) * 0.3 + puffs3(shape, 2400, s + 8) * 0.15
        warp = [spec3(shape, 3.6, s + 3 + k) * 6 for k in range(3)]
        G = np.meshgrid(*[np.arange(k, dtype=np.float32) for k in shape], indexing='ij')
        lobe = ndi.map_coordinates(lobe, [g + w for g, w in zip(G, warp)], order=1, mode='nearest')
        fine = spec3(shape, 3.3, s + 7)
        f = body + (lobe - 0.62) * 1.3 + fine * 0.1
        edge = 1 - ss(0.72, 0.95, np.sqrt(x * x + y * y))
        dens = (ss(-0.05, 0.45, f) * edge * (1 - ss(0.35, 0.5, abs(zz)))).astype(np.float32)
        sig = dens * 0.16
        # light from above, left and a little in front
        tau = np.zeros(shape, np.float32); acc = np.zeros((n, D), np.float32)
        for row in range(n):
            acc = np.roll(np.roll(acc, 1, 0), 1 if row % 2 else 0, 1)
            acc[0] = 0; acc[:, 0] = 0
            acc = acc + sig[row]; tau[row] = acc
        amb = np.exp(-ndi.gaussian_filter(sig, 8) * 14)
        lit = 0.8 * np.exp(-tau * 1.1) + 0.2 * np.exp(-tau * 0.25) + 0.1 * amb
        T = np.exp(-np.cumsum(sig, 2) + sig)
        w = T * (1 - np.exp(-sig)); alpha = w.sum(2)
        L = (w * lit).sum(2) / np.maximum(alpha, 1e-3)
        L = np.where(alpha > 0.02, L, 0.9)
        L = np.clip(L / np.percentile(L[alpha > 0.5], 95), 0, 1)
        sl = (slice((i // 2) * out, (i // 2 + 1) * out), slice((i % 2) * out, (i % 2 + 1) * out))
        up = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((out, out), Image.BICUBIC))
        A[sl] = np.dstack([up(L), up(alpha), norm01(spec(out, 3.0, s + 9))])
    save('billow_c', A, 88)


def canvas(n, draw, mode='L', bg=0):
    im = Image.new(mode, (n, n), bg); draw(ImageDraw.Draw(im), im)
    return np.asarray(im).astype(np.float32) / 255


def rectm(x, y, w, h, e=0.01): return (1 - ss(w - e, w + e, abs(x))) * (1 - ss(h - e, h + e, abs(y)))


@tex
def marks():
    """4x4 atlas of weathering and fittings laid over the sets. Cell numbers are named in acts/rescue/surfaces.js."""
    n = 256; D = Atlas(n); put = D.put; y, x, r = D.y, D.x, D.r
    down = (y + 1) / 2   # 0 at the top of the cell
    # 0 rust runs
    s = z(ndi.gaussian_filter(spec(n, 1.6, 300, (1, 14)), (6, 2))); nz = noise(n, 6, 301, 5)
    a = np.clip(s * 0.6 + 0.8 - down * 1.6, 0, 1) * (1 - ss(0.4, 0.9, abs(x))) * ss(0.02, 0.1, down)
    put(0, ramp(nz, '#2e1a10', '#5e3a22', '#7a5234'), a * 0.75, h=a * 0.2, rough=0.85)
    # 1 leak stain
    nz = noise(n, 4, 302, 6); s = spec(n, 2, 303, (1, 8))
    f = r * 0.8 + (nz - 0.5) * 0.7 - s * 0.08
    a = (1 - ss(0.5, 0.65, f)); ring = ss(0.45, 0.58, f) * a
    put(1, ramp(nz, '#1e1c16', '#4a4436'), a * (0.15 + 0.25 * ring + 0.25 * nz), rough=0.7)
    # 2 round drain
    disc = 1 - ss(0.8, 0.82, r); rim = disc * ss(0.66, 0.69, r)
    bars = disc * (1 - rim) * (abs(((x + 1) * 9) % 1 - 0.5) < 0.22)
    nz = noise(n, 8, 304, 4)
    c = ramp(np.clip(0.1 + (rim + bars) * (0.45 + nz * 0.4), 0, 1), '#080808', '#3a3c3a', '#7a7c78')
    put(2, c, np.maximum(disc, (1 - ss(0.8, 0.95, r)) * 0.4), h=rim + bars * 0.8, rough=0.55 + nz * 0.3, metal=(rim + bars) * 0.8)
    # 3 access hatch with bolts
    outer = rectm(x, y, 0.82, 0.82); inner = rectm(x, y, 0.7, 0.7); nz = noise(n, 6, 305, 5)
    bolt = sum(1 - ss(0.035, 0.05, np.hypot(x - bx, y - by)) for bx in (-0.6, 0.6) for by in (-0.6, 0.6))
    slot = rectm(x, y - 0.4, 0.18, 0.04)
    h = outer * 0.6 + inner * 0.4 + bolt * 0.4 - slot
    dia = (abs(((x + y) * 8) % 1 - 0.5) < 0.12) * rectm(x, y + 0.1, 0.5, 0.4); h = h + dia * 0.2
    c = ramp(np.clip(0.45 + (nz - 0.5) * 0.4 - (outer - inner) * 0.3 - slot + dia * 0.15 + bolt * 0.2, 0, 1), '#15171a', '#5c6264', '#9aa0a0')
    put(3, c, outer, h=h, rough=0.45 + nz * 0.3, metal=0.7 * outer)
    # 4 vent grille
    outer = rectm(x, y, 0.85, 0.6); inner = rectm(x, y, 0.75, 0.5); f = ((y + 1) * 8) % 1
    nz = noise(n, 6, 306, 4)
    c = ramp(np.clip(np.where(inner > 0.5, 0.1 + f * 0.6, 0.7) + (nz - 0.5) * 0.2, 0, 1), '#0a0a0a', '#6a6e6c', '#b0b4b0')
    put(4, c, outer, h=outer * 0.8 - inner * (1 - f) * 0.8, rough=0.5, metal=0.5)
    # 5 scuffs
    R = random.Random(307)
    def scuff(d, im):
        for _ in range(14):
            cx, cy, l, an = R.gauss(128, 40), R.gauss(128, 25), R.uniform(15, 70), R.gauss(0, 0.25)
            for k in range(R.randint(2, 6)):
                o = R.gauss(0, 3); l2 = l * R.uniform(0.4, 1)
                d.line([cx, cy + o, cx + math.cos(an) * l2, cy + o + math.sin(an) * l2], R.randint(50, 200), R.randint(1, 3))
    a = ndi.gaussian_filter(canvas(n, scuff), 1.0) * (1 - ss(0.6, 0.95, r))
    put(5, col('#121212'), a * 0.7, rough=0.6)
    # 6 hazard stripes
    st = (((x + y) * 3) % 1 < 0.5).astype(np.float32); nz = noise(n, 10, 308, 5)
    c = np.where(st[..., None] > 0.5, col('#a08a3a'), col('#161616')) * (0.8 + 0.3 * nz[..., None])
    put(6, c, rectm(x, y, 0.95, 0.3) * ss(0.25, 0.4, nz), rough=0.6)
    # 7 warning label
    def label(d, im):
        d.rectangle([40, 60, 216, 196], fill=(176, 152, 70)); d.rectangle([46, 66, 210, 190], outline=(20, 20, 20), width=4)
        d.polygon([(128, 76), (90, 140), (166, 140)], fill=(20, 20, 20)); d.polygon([(128, 88), (101, 134), (155, 134)], fill=(176, 152, 70))
        d.rectangle([125, 102, 131, 120], fill=(20, 20, 20)); d.rectangle([125, 124, 131, 130], fill=(20, 20, 20))
        d.text((128, 166), 'DANGER', fill=(20, 20, 20), font=ImageFont.truetype(FONT, 26), anchor='mm')
    c = canvas(n, label, 'RGB'); nz = noise(n, 8, 309, 4)
    put(7, c * (0.75 + 0.3 * nz[..., None]), rectm(x, y, 0.68, 0.52) * ss(0.15, 0.3, nz), rough=0.5)
    # 8 moss along an edge (bottom of the cell)
    nz = noise(n, 8, 310, 6); f = noise(n, 40, 311, 2)
    a = ss(0.5, 0.75, nz * 0.6 + down * 0.6 - 0.1) * (1 - ss(0.3, 0.95, abs(x))) * (1 - ss(0.8, 0.95, down))
    put(8, ramp(f, '#1a1e14', '#343a26', '#4c5034'), a * 0.8, h=a * (0.3 + f * 0.5), rough=0.95, k=3)
    # 9 tar repair
    nz = noise(n, 5, 312, 6); f = noise(n, 50, 313, 2)
    a = 1 - ss(0.6, 0.64, np.maximum(abs(x) * 0.9, abs(y) * 1.2) + (nz - 0.5) * 0.3)
    put(9, ramp(f * 0.6 + nz * 0.4, '#141414', '#2c2c2a', '#4a4844'), a, h=a * 0.5 + f * a * 0.15, rough=0.55 + f * 0.3, k=4)
    # 10 gum spots and grit
    R = random.Random(314)
    def spots(d, im):
        for _ in range(60):
            cx, cy, q = R.gauss(128, 45), R.gauss(128, 45), R.uniform(1, 5); d.ellipse([cx - q, cy - q, cx + q, cy + q], R.randint(120, 255))
    a = canvas(n, spots); put(10, ramp(noise(n, 20, 315, 2), '#101010', '#6a6a64'), a * 0.8, h=a * 0.4, rough=0.7, k=2)
    # 11 long crack
    R = random.Random(316)
    def crack(d, im):
        def run(px, py, an, l, w):
            while l > 0:
                nx, ny = px + math.cos(an) * 6, py + math.sin(an) * 6; d.line([px, py, nx, ny], 255, max(1, int(w))); px, py = nx, ny
                an += R.uniform(-0.5, 0.5); an *= 0.9; l -= 6; w *= 0.97
                if R.random() < 0.08 and w > 1.5: run(px, py, an + R.choice([-1, 1]), l * 0.4, w * 0.6)
        run(14, 128, 0, 230, 4)
    a = ndi.gaussian_filter(canvas(n, crack), 0.7)
    put(11, col('#0e0e0e'), np.maximum(a, ndi.gaussian_filter(a, 5) * 1.2), h=-a * 1.5)
    # 12 skid marks
    s = spec(n, 1.2, 317, (16, 1)); nz = noise(n, 5, 318, 4)
    a = (rectm(x, y - 0.35, 2, 0.14, 0.05) + rectm(x, y + 0.35, 2, 0.14, 0.05)) * np.clip(0.5 + s * 0.4, 0, 1) * (1 - ss(0.3, 0.95, abs(x))) * nz
    put(12, col('#0c0c0c'), a, rough=0.8)
    # 13 sheet of paper
    def sheet(d, im):
        d.rectangle([58, 30, 198, 226], fill=(196, 198, 190)); R2 = random.Random(3)
        d.rectangle([72, 46, 150, 56], fill=(60, 60, 60))
        for i in range(18): d.line([72, 70 + i * 8, 72 + R2.randint(60, 112), 70 + i * 8], fill=(110, 110, 108), width=2)
    c = canvas(n, sheet, 'RGB'); m = rectm(x, y, 0.54, 0.76, 0.005)
    put(13, c, m, h=m * 0.3 + m * 0.3 * np.abs(y), rough=0.8, k=3)
    # 14 damp patch
    nz = noise(n, 4, 320, 5); a = 1 - ss(0.35, 0.7, r + (nz - 0.5) * 0.6)
    put(14, col('#101414'), a * 0.55, rough=0.12 + (1 - a) * 0.5)
    # 15 stencil
    def sten(d, im):
        F = ImageFont.truetype(MONO, 54); d.text((128, 100), 'NO', fill=255, font=F, anchor='mm'); d.text((128, 160), 'STEP', fill=255, font=F, anchor='mm')
    a = canvas(n, sten); nz = noise(n, 12, 321, 4)
    put(15, col('#b0b0a4'), a * (0.5 + 0.5 * ss(0.2, 0.5, nz)) * 0.85, rough=0.7)
    D.save('marks')


@tex
def livery():
    """2x2 sheet of painted markings for the helicopter."""
    n = 512; A = np.zeros((n * 2, n * 2, 4), np.float32)
    def cell(i, draw, rgb):
        # drawn on a wide canvas and squeezed into the square cell
        w, h = (1024, 256) if i != 2 else (512, 512)
        im = Image.new('RGBA', (w, h), rgb + (0,)); draw(ImageDraw.Draw(im), w, h)
        im = im.resize((n, n), Image.LANCZOS); a = np.asarray(im).astype(np.float32) / 255
        a[..., :3] = np.where(a[..., 3:] > 0.02, a[..., :3], np.array(rgb) / 255)
        wear = noise(n, 24, 400 + i, 4); a[..., 3] *= 0.75 + 0.25 * ss(0.2, 0.5, wear)
        A[(i // 2) * n:(i // 2 + 1) * n, (i % 2) * n:(i % 2 + 1) * n] = a
    pale, amber = (184, 196, 192), (190, 160, 70)
    F = lambda s: ImageFont.truetype(FONT, s)
    cell(0, lambda d, w, h: d.text((w / 2, h / 2), 'N-212F', fill=pale + (255,), font=F(210), anchor='mm'), pale)
    def fed(d, w, h):
        d.text((w / 2, h * 0.36), 'FEDERAL AIR UNIT', fill=pale + (255,), font=F(84), anchor='mm')
        d.rectangle([60, h * 0.66, w - 60, h * 0.72], fill=pale + (255,))
        d.text((w / 2, h * 0.86), 'GOVERNMENT PROPERTY  07', fill=pale + (255,), font=F(48), anchor='mm')
    cell(1, fed, pale)
    def crest(d, w, h):
        c = w / 2
        d.ellipse([30, 30, w - 30, h - 30], outline=pale + (255,), width=22); d.ellipse([80, 80, w - 80, h - 80], outline=pale + (255,), width=8)
        d.polygon([(c + (150 if k % 2 == 0 else 62) * math.sin(k * math.pi / 5), c - (150 if k % 2 == 0 else 62) * math.cos(k * math.pi / 5)) for k in range(10)], fill=pale + (255,))
    cell(2, crest, pale)
    def danger(d, w, h):
        d.rectangle([20, 14, w - 20, h - 14], outline=amber + (255,), width=12)
        d.text((w / 2, h * 0.38), 'DANGER', fill=amber + (255,), font=F(120), anchor='mm')
        d.text((w / 2, h * 0.76), 'KEEP AWAY FROM ROTOR', fill=amber + (255,), font=F(56), anchor='mm')
    cell(3, danger, amber)
    save('livery_c', A, 88)


if __name__ == '__main__':
    names = sys.argv[1:] or list(REG)
    for k in names: REG[k]()
