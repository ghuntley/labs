"""Tileable procedural texture helpers (numpy + Pillow)."""
import os, io, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/finale/tex'))
os.makedirs(OUT, exist_ok=True)


def rng(seed): return np.random.default_rng(seed)


def noise(n, cells, seed=0, m=None):
    """Tileable value noise in 0..1. cells may be (cy, cx)."""
    m = m or n; cy, cx = (cells, cells) if np.isscalar(cells) else cells
    g = rng(seed).random((cy, cx)).astype(np.float32)
    y = np.arange(n) * cy / n; x = np.arange(m) * cx / m
    return ndimage.map_coordinates(g, np.meshgrid(y, x, indexing='ij'), order=3, mode='grid-wrap').astype(np.float32)


def fbm(n, cells=4, octaves=5, seed=0, gain=0.5, m=None):
    cy, cx = (cells, cells) if np.isscalar(cells) else cells
    acc = 0; amp = 1; tot = 0
    for o in range(octaves):
        if cy > n or cx > (m or n): break
        acc = acc + amp * noise(n, (cy, cx), seed + o * 101, m); tot += amp; amp *= gain; cy *= 2; cx *= 2
    a = acc / tot; return ((a - a.min()) / (a.max() - a.min() + 1e-9)).astype(np.float32)


def blur(a, s): return ndimage.gaussian_filter(a, s, mode='wrap')


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2: t = t[..., None]
    return a + (b - a) * t


def normal_map(h, k=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def img(a):
    a = np.clip(np.asarray(a) * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a)


def arr(im): return np.asarray(im).astype(np.float32) / 255


def save(name, a, q=80, size=None, aq=None):
    im = a if isinstance(a, Image.Image) else img(a)
    if size and im.size[0] != size: im = im.resize((size, round(im.size[1] * size / im.size[0])), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp'); im.save(p, 'WEBP', quality=q, method=6, **({} if aq is None else {'alpha_quality': aq}))
    print(f'{name}.webp {im.size} {os.path.getsize(p) // 1024} KiB')


def resize(a, n):
    """Resample a float field (or stack) to n x n, or (n, m) for non-square input."""
    a = np.asarray(a, np.float32)
    if a.shape[1] == n: return a
    size = (n, round(a.shape[0] * n / a.shape[1]))
    f = lambda c: np.asarray(Image.fromarray(np.ascontiguousarray(c, np.float32), 'F').resize(size, Image.LANCZOS if n < a.shape[1] else Image.BICUBIC))
    return f(a) if a.ndim == 2 else np.dstack([f(a[..., i]) for i in range(a.shape[2])])


def level(h, lo=1.0, hi=98.0, flat=0.0, soft=0.0, gamma=1.0):
    """Fit a height field to 0..1. flat removes undulation wider than that fraction of the tile."""
    h = np.asarray(h, np.float32)
    if flat: h = h - blur(h, h.shape[0] * flat)
    if soft: h = blur(h, soft)
    a, b = np.percentile(h, [lo, hi])
    return (np.clip((h - a) / (b - a + 1e-9), 0, 1) ** gamma).astype(np.float32)


def height_from(nm):
    """Integrate a tileable tangent-space normal map (0..1, OpenGL) into a height field."""
    n = nm * 2 - 1; z = np.maximum(n[..., 2], 0.2)
    gx = -n[..., 0] / z; gy = n[..., 1] / z
    H, W = gx.shape; fy = np.fft.fftfreq(H)[:, None] * 2 * np.pi; fx = np.fft.fftfreq(W)[None] * 2 * np.pi
    d = fx ** 2 + fy ** 2; d[0, 0] = 1
    F = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / d; F[0, 0] = 0
    return np.fft.ifft2(F).real.astype(np.float32)


def grooves(h, r, hi=97.0, soft=1.0):
    """Narrow recesses of a height field, 1 at the bottom of a joint. r is the widest joint in pixels."""
    r = max(3, int(r)); g = ndimage.grey_closing(h, size=(r, r), mode='wrap') - h
    g = blur(g, soft); return np.clip(g / (np.percentile(g, hi) + 1e-9), 0, 1).astype(np.float32)


def slope(h, k):
    """Normal xy (-1..1) of a height field, in the convention of normal_map."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    return np.dstack([-dx, dy])


def normals(xy):
    n = np.dstack([xy, np.ones(xy.shape[:2], np.float32)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def tilt(nm, gain=1.0):
    """Slope xy of a tileable normal map, ready to be summed with slope(). A tile has no overall lean,
    so the offset some scans carry is taken out."""
    n = nm * 2 - 1; s = n[..., :2] / np.maximum(n[..., 2:], 0.25)
    return (s - s.mean((0, 1))) * gain


def pack(name, nm, h, size=512, budget=110, soft=0.7, mid=0.8):
    """Normal map with height in blue, for parallax occlusion mapping. Lossy WebP smears height into the
    normals, so this is stored losslessly after quantising, coarser until it fits `budget` KiB."""
    xy = resize(nm[..., :2] * 2 - 1, size); h = np.clip(resize(h, size), 0, 1)
    # Most of a surface should lie near the polygon plane, or the whole of it slides under decals and trim.
    if mid:
        top = np.percentile(h, 97); h = np.clip(h / max(top, .3), 0, 1); m = float(np.median(h))
        if .05 < m < mid: h = h ** max(.4, np.log(mid) / np.log(m))
    for s, sn, sh in ((soft, 4, 3), (soft + .1, 6, 4), (soft + .3, 8, 5), (soft + .5, 10, 6), (soft + .8, 12, 8), (soft + 1.2, 16, 10)):
        X = np.dstack([blur(xy[..., i], s) for i in range(2)]); H = blur(h, s + .3)
        X = np.clip(np.round(X * 127 / sn) * sn + 128, 0, 255); H = np.clip(np.round(H * 255 / sh) * sh, 0, 255)
        im = Image.fromarray(np.dstack([X, H]).astype(np.uint8)); b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, quality=70, method=4)
        if b.tell() <= budget * 1024: break
    open(os.path.join(OUT, name + '_n.webp'), 'wb').write(b.getvalue())
    print(f'{name}_n.webp {im.size} {b.tell() // 1024} KiB packed')


def pbr(name, col, h, rough, metal, ao=None, k=2.0, q=78, nsize=None, osize=None, pom=None, mid=0.8):
    """Write <name>_c, <name>_n and <name>_o (R ao, G rough, B metal). pom: height 0..1 to pack with the normals."""
    save(name + '_c', col, q)
    if pom is None: save(name + '_n', normal_map(h, k), q, nsize)
    else: pack(name, normal_map(h, k), pom, nsize or h.shape[1], mid=mid)
    if ao is None: ao = np.ones_like(h)
    save(name + '_o', np.dstack([ao, np.broadcast_to(rough, h.shape), np.broadcast_to(metal, h.shape)]), max(q, 80), osize or nsize)


def manifest():
    """List the maps shipped per texture for the runtime loader. 'p' marks a normal map that carries height."""
    man = {}
    for f in sorted(os.listdir(OUT)):
        if not f.endswith('.webp'): continue
        b, s = f[:-5].rsplit('_', 1)
        if s == 'n' and open(os.path.join(OUT, f), 'rb').read(16)[12:16] == b'VP8L': s = 'np'
        man[b] = man.get(b, '') + s
    p = os.path.join(HERE, '../../../../games/the-matrix/acts/finale/view/tex.js')
    open(p, 'w').write("// Generated by tests/the-matrix/finale/art/texlib.py: maps shipped per texture. 'p' marks height packed into the normal map.\nexport const TEX = " + json.dumps(man, indent=0).replace(': ', ':') + ';\n')


FONTS = {
    'sans': '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    'bold': '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'serif': '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
    'serifb': '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
    'serifi': '/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf',
    'mono': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
    'heavy': '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    'slab': '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    'cjk': '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
}


def font(kind, px):
    p = FONTS.get(kind, kind)
    if not os.path.exists(p): p = FONTS['bold']
    return ImageFont.truetype(p, int(px))


# ------------------------------------------------------------ per-set declarations
def _extra(owner):
    return os.path.join(HERE, 'extra', owner + '.json')


def _load(owner):
    p = _extra(owner)
    return json.load(open(p)) if os.path.exists(p) else {'tex': {}, 'cells': {}, 'credits': {}}


def _store(owner, d):
    os.makedirs(os.path.dirname(_extra(owner)), exist_ok=True)
    json.dump(d, open(_extra(owner), 'w'), indent=0, sort_keys=True)
    out = {'surface': {}, 'dress': {}, 'atlas': [], 'cells': d['cells']}
    for n, t in d['tex'].items():
        s = {k: v for k, v in t.items() if k not in ('scale', 'dress', 'atlas')}
        if 'kind' in s: out['surface'][n] = {'depth': 0, **s}
        if t.get('dress'): out['dress'][n] = t['dress']
        if t.get('atlas'): out['atlas'].append(n)
    p = os.path.join(HERE, f'../../../../games/the-matrix/acts/finale/view/extra/{owner}.js')
    open(p, 'w').write(f'// Written by tests/the-matrix/finale/art/texlib.py (declare). Surfaces and atlas cells added for {owner}.\nexport default ' + json.dumps(out, sort_keys=True) + ';\n')


def declare(owner, name, kind=None, depth=0, scale=None, src=None, **o):
    """Register a texture for one set (subway street tenement hotel city sewer).
    kind, depth and o (sss wear weather imperfect shadow silhouette) go to view/surface.js; scale is metres per repeat for k.m();
    dress names it for the shared dressing; atlas=True keeps it sharp on lower tiers; src credits a Poly Haven id (or a list)."""
    d = _load(owner); t = dict(o)
    if kind: t.update(kind=kind, depth=depth)
    if scale: t['scale'] = scale
    d['tex'][name] = t
    if src: d['credits'][name] = [src] if isinstance(src, str) else list(src)
    _store(owner, d)


def credit(owner, name, src):
    d = _load(owner); d['credits'][name] = [src] if isinstance(src, str) else list(src); _store(owner, d)


class Atlas:
    """Pack images into one sheet whose cells k.dec(name, ..., mat=...) can place.
    A = Atlas('subway', 'subdec', 2048); A.add('sub_tag0', rgba); ...; c = A.done(); save('subdec_c', c)"""
    def __init__(self, owner, name, w=2048, h=None, pad=6, fill=(0, 0, 0, 0)):
        self.owner, self.name, self.w, self.h, self.pad, self.fill = owner, name, w, h or w, pad, fill; self.items = []

    def add(self, cell, im, **maps):
        """im: PIL image or float array. maps: further sheets packed alike, e.g. n=..., o=..."""
        f = lambda a: a if isinstance(a, Image.Image) else img(a)
        self.items.append((cell, f(im), {k: f(v) for k, v in maps.items()})); return self

    def done(self, shrink=True, **fills):
        """Pack everything. With `shrink`, cells are scaled down together until they fit."""
        keep = self.items
        for k in range(12 if shrink else 1):
            s = .96 ** k; f = lambda im: im if not k else im.resize((max(4, int(im.size[0] * s)), max(4, int(im.size[1] * s))), Image.LANCZOS)
            self.items = [(c, f(im), {q: f(v) for q, v in m.items()}) for c, im, m in keep]
            try:
                out = self._done(**fills)
                if k: print(f'atlas {self.name}: cells at {s:.2f}')
                return out
            except OverflowError as e: err = e
        raise SystemExit(str(err))

    def _done(self, **fills):
        x = y = 0; p = self.pad
        mode = 'RGBA' if any(t[1].mode == 'RGBA' for t in self.items) else 'RGB'
        sheet = Image.new(mode, (self.w, self.h), self.fill[:len(mode)]); more = {}
        for _, _, m in self.items:
            for k in m: more.setdefault(k, Image.new('RGB', (self.w, self.h), fills.get(k, (128, 128, 255) if k == 'n' else (255, 200, 0) if k == 'o' else (0, 0, 0))))
        d = _load(self.owner); d['cells'] = {c: v for c, v in d['cells'].items() if v[5:] != [self.name]}
        # skyline packing: each cell goes where it ends lowest
        self.items.sort(key=lambda t: (-max(t[1].size), -t[1].size[0] * t[1].size[1]))
        sky = np.zeros(self.w, int)
        for cell, im, m in self.items:
            w, h = im.size; W, H = w + 2 * p, h + 2 * p; best = None
            if W <= self.w:
                xs = np.unique(np.r_[0, np.nonzero(np.diff(sky))[0] + 1, self.w - W]); xs = xs[xs + W <= self.w]
                for cx in xs:
                    cy = int(sky[cx:cx + W].max())
                    if best is None or cy < best[1]: best = (int(cx), cy)
            if best is None or best[1] + H > self.h: raise OverflowError(f'atlas {self.name} is full at {cell}: ' + ' '.join(f'{c}:{i.size[0]}x{i.size[1]}' for c, i, _ in self.items))
            x, y = best; sky[x:x + W] = y + H
            for S_, a in [(sheet, im)] + [(more[k], v) for k, v in m.items()]:
                a = np.pad(np.asarray(a.convert(S_.mode)), ((p, p), (p, p), (0, 0)), mode='edge'); S_.paste(Image.fromarray(a), (x, y))
            d['cells'][cell] = [round((x + p) / self.w, 5), round((y + p) / self.h, 5), round((x + p + w) / self.w, 5), round((y + p + h) / self.h, 5), round(w / h, 4), self.name]
        d['tex'].setdefault(self.name, {})['atlas'] = True; _store(self.owner, d)
        return (sheet, more) if more else sheet


# Open fonts fetched on demand from the google/fonts repository: key -> (path, name, licence)
WEBFONTS = {
    'tag': ('ofl/sedgwickavedisplay/SedgwickAveDisplay-Regular.ttf', 'Sedgwick Ave Display', 'OFL'),
    'tag2': ('ofl/sedgwickave/SedgwickAve-Regular.ttf', 'Sedgwick Ave', 'OFL'),
    'marker': ('apache/permanentmarker/PermanentMarker-Regular.ttf', 'Permanent Marker', 'Apache'),
    'scrawl': ('apache/rocksalt/RockSalt-Regular.ttf', 'Rock Salt', 'Apache'),
    'hand': ('ofl/coveredbyyourgrace/CoveredByYourGrace.ttf', 'Covered By Your Grace', 'OFL'),
    'wet': ('ofl/rubikwetpaint/RubikWetPaint-Regular.ttf', 'Rubik Wet Paint', 'OFL'),
    'brush': ('ofl/knewave/Knewave-Regular.ttf', 'Knewave', 'OFL'),
    'script': ('ofl/mrdafoe/MrDafoe-Regular.ttf', 'Mr Dafoe', 'OFL'),
    'bubble': ('ofl/rubikbubbles/RubikBubbles-Regular.ttf', 'Rubik Bubbles', 'OFL'),
    'outline': ('ofl/londrinaoutline/LondrinaOutline-Regular.ttf', 'Londrina Outline', 'OFL'),
    'comic': ('ofl/bangers/Bangers-Regular.ttf', 'Bangers', 'OFL'),
    'cjk2': ('ofl/zcoolkuaile/ZCOOLKuaiLe-Regular.ttf', 'ZCOOL KuaiLe', 'OFL'),
}


def webfont(owner, kind, px):
    """A font from WEBFONTS, credited for `owner`. Falls back to a system font when it cannot be fetched."""
    import urllib.request
    path = WEBFONTS[kind][0]; d = os.path.join(os.environ.get('PH_CACHE', '/tmp/ph/dl'), 'fonts'); os.makedirs(d, exist_ok=True)
    p = os.path.join(d, os.path.basename(path))
    if not os.path.exists(p):
        try: open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request('https://raw.githubusercontent.com/google/fonts/main/' + path, headers={'User-Agent': 'labs-finale-build'}), timeout=60).read())
        except Exception as e: print('font', kind, e); return font('bold', px)
    x = _load(owner)
    if kind not in x.get('fonts', []): x['fonts'] = sorted(x.get('fonts', []) + [kind]); _store(owner, x)
    return ImageFont.truetype(p, int(px))


# ------------------------------------------------------------ scanned sources from ambientCG (CC0)
def acg(sid, res='1K'):
    """Fetch an ambientCG material. Returns {c, n, r, ao, m, h, a: path}. Credit it as 'acg:<id>'."""
    import urllib.request, zipfile, glob
    d = os.path.join(os.environ.get('PH_CACHE', '/tmp/ph/dl'), 'acg', f'{sid}_{res}')
    if not os.path.isdir(d) or not os.listdir(d):
        os.makedirs(d, exist_ok=True)
        req = urllib.request.Request(f'https://ambientcg.com/get?file={sid}_{res}-JPG.zip', headers={'User-Agent': 'labs-finale-build'})
        z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(req, timeout=180).read()))
        for n in z.namelist():
            if n.lower().endswith(('.jpg', '.png')): open(os.path.join(d, os.path.basename(n)), 'wb').write(z.read(n))
    out = {}
    for k, s in (('c', 'Color'), ('n', 'NormalGL'), ('r', 'Roughness'), ('ao', 'AmbientOcclusion'), ('m', 'Metalness'), ('h', 'Displacement'), ('a', 'Opacity')):
        f = glob.glob(os.path.join(d, f'*_{s}.*'))
        if f: out[k] = f[0]
    return out
