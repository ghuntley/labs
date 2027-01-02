"""Shared helpers for building the authored assets of the afternoon and homecoming acts.

Sources (all CC0) are fetched into a cache outside the repo ($HG_SRC, default /tmp/src):
  lower-case ids  Poly Haven  https://polyhaven.com
  Capitalised ids ambientCG   https://ambientcg.com
Generated artwork lives beside the build scripts in gen/ and is listed in each area's CREDITS.md.

Needs Python 3 with numpy, scipy and Pillow.
"""
import io, json, os, sys, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
ASSETS = os.path.join(REPO, 'games', 'the-hangover', 'assets')
SRC = os.environ.get('HG_SRC', '/tmp/src')
UA = {'User-Agent': 'the-hangover-asset-build/1.0'}
USED = set()


# ------------------------------------------------------------------ fetching
def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read(); break
        except Exception:
            if i == 3: raise
            time.sleep(2 * (i + 1))
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path + '.part', 'wb') as f: f.write(d)
        os.replace(path + '.part', path)
    return d


ACG = {'Color': 'diff', 'NormalGL': 'nor', 'Roughness': 'rough', 'Displacement': 'disp', 'AmbientOcclusion': 'ao', 'Metalness': 'metal', 'Opacity': 'alpha'}
PH = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'Displacement': 'disp', 'AO': 'ao', 'Metal': 'metal', 'arm': 'arm', 'Alpha': 'alpha'}


def texture(a, res='1k'):
    """Folder holding diff/nor/rough/disp/ao/arm/alpha maps of one scan."""
    d = f'{SRC}/tex/{a}' + ('' if res == '1k' else '_' + res)
    if os.path.exists(d + '/ok'): return d
    os.makedirs(d, exist_ok=True)
    if a[0].isupper():
        zf = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_{res.upper()}-JPG.zip')))
        for n in zf.namelist():
            k = n.rsplit('_', 1)[-1].split('.')[0]
            if k in ACG and n.endswith('.jpg'):
                with open(f'{d}/{ACG[k]}.jpg', 'wb') as f: f.write(zf.read(n))
    else:
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        keys = dict(PH)
        if 'Diffuse' not in f:
            alt = next((k for k in f if 'col' in k.lower() or 'diff' in k.lower()), None)
            if alt: keys[alt] = 'diff'
        if 'arm' in f:
            for k in ('Rough', 'AO', 'Metal'): keys.pop(k)
        for k, v in keys.items():
            if k in f and res in f[k]:
                fm = f[k][res]; e = 'jpg' if 'jpg' in fm else 'png'
                get(fm[e]['url'], f'{d}/{v}.jpg')
    open(d + '/ok', 'w').close()
    return d


def model(a, res='1k'):
    """Path to the glTF of a Poly Haven model."""
    d = f'{SRC}/model/{a}'
    if not os.path.exists(d + '/ok'):
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf'][res]['gltf']
        get(f['url'], f'{d}/{a}.gltf')
        for k, v in f['include'].items(): get(v['url'], f'{d}/{k}')
        open(d + '/ok', 'w').close()
    return f'{d}/{a}.gltf'


def many(fn, items, n=8):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(fn, items))


# ------------------------------------------------------------------ images
def C(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def load(p, S=None, mode='RGB'):
    im = Image.open(p).convert(mode)
    if S:
        size = (S, S) if isinstance(S, int) else S
        if im.size != size: im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def arr(im): return np.asarray(im, np.float32) / 255
def lum(a): return a[..., :3] @ np.array([.3, .59, .11], np.float32)


def save(a, p, q=80, **kw):
    """Write a webp under assets/."""
    if not os.path.isabs(p): p = os.path.join(ASSETS, p)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im = a if isinstance(a, Image.Image) else img(a)
    im.save(p, 'WEBP', quality=q, method=5, **kw)
    print(f'  {os.path.relpath(p, ASSETS)} {im.size[0]}x{im.size[1]} {os.path.getsize(p) // 1024} KB')


def resize(a, W, H=None):
    H = H or W
    if a.shape[1] == W and a.shape[0] == H: return a
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((W, H), Image.BILINEAR), np.float32)
    return np.dstack([resize(a[..., i], W, H) for i in range(a.shape[2])])


def blur(a, s, mode='wrap'):
    if a.ndim == 3: s = (s, s, 0) if np.isscalar(s) else (*s, 0)
    return ndimage.gaussian_filter(a, s, mode=mode)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t):
    if np.ndim(t) == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a + (b - a) * t


def span(h, lo=1, hi=99):
    a, b = np.percentile(h, [lo, hi]); return np.clip((h - a) / max(float(b - a), 1e-5), 0, 1)


def grid(W, H=None):
    H = H or W; y, x = np.mgrid[0:H, 0:W].astype(np.float32); return (x + .5) / W, (y + .5) / H


def noise(S, f, seed=0, octaves=4, gain=.5, H=None):
    """Value noise that wraps, in 0..1."""
    H = H or S; r = np.random.default_rng(seed); out = np.zeros((H, S), np.float32); amp = 1; tot = 0
    for o in range(octaves):
        nx = max(1, min(S, int(f * 2 ** o))); ny = max(1, min(H, int(f * 2 ** o * H / S)))
        g = r.random((ny, nx)).astype(np.float32)
        cy = (np.arange(H) + .5) * ny / H; cx = (np.arange(S) + .5) * nx / S
        out += amp * ndimage.map_coordinates(g, np.meshgrid(cy, cx, indexing='ij'), order=3 if nx < S else 1, mode='grid-wrap')
        tot += amp; amp *= gain
    out /= tot
    return (out - out.min()) / max(float(out.max() - out.min()), 1e-6)


def normal_from(h, k=2.0, wrap=True):
    """OpenGL normal map from a height field."""
    if wrap: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * k
    else: dy, dx = np.gradient(h); dx = dx * k; dy = dy * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def grade(col, sat=1.0, gain=1.0, to=None, contrast=1.0):
    L = lum(col)[..., None]; col = L + (col - L) * sat
    m = col.reshape(-1, 3).mean(0); col = m + (col - m) * contrast
    if to is not None: col = col * (C(to) / np.maximum(m, .02))
    return np.clip(col * gain, 0, 1)


def tileable(a, band=0.18):
    """Hide the seams of a picture that should repeat, by cross-fading with a half-shifted copy."""
    H, W = a.shape[:2]; x, y = grid(W, H)
    e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    w = ss(0.0, band, e + (noise(W, 8, 3, 3, H=H) - .5) * band * .6 * ss(0, band * .5, e))
    b = np.roll(np.roll(a, H // 2, 0), W // 2, 1)
    return mix(b, a, w)


def scan(a, S=1024, res='1k'):
    USED.add(a)
    d = texture(a, res); has = lambda k: os.path.exists(f'{d}/{k}.jpg'); g = lambda k: load(f'{d}/{k}.jpg', S, 'L')
    o = {'col': load(f'{d}/diff.jpg', S)}
    o['nor'] = load(f'{d}/nor.jpg', S) if has('nor') else None
    if has('arm'):
        arm = load(f'{d}/arm.jpg', S); o['ao'], o['rough'], o['metal'] = arm[..., 0], arm[..., 1], arm[..., 2]
    else:
        o['rough'] = g('rough') if has('rough') else None; o['ao'] = g('ao') if has('ao') else None; o['metal'] = g('metal') if has('metal') else None
    o['h'] = g('disp') if has('disp') else span(blur(lum(o['col']), 2))
    o['alpha'] = g('alpha') if has('alpha') else None
    if o['rough'] is None: o['rough'] = np.full(o['h'].shape, .7, np.float32)
    if o['nor'] is None: o['nor'] = normal_from(o['h'], 4)
    if o['ao'] is None: o['ao'] = cavity(o['h'])
    return o


def cavity(h, k=1.0):
    S = h.shape[0]
    return np.clip(1 - (np.maximum(blur(h, S / 96) - h, 0) * 2.4 + np.maximum(blur(h, S / 24) - h, 0) * 1.3) * k, .3, 1)


def pbr(path, col, nor=None, rough=None, ao=None, h=None, metal=None, q=78, small=512):
    """A material set read by Kit.pbr(): <path>_c colour, _n normal, _m occlusion/roughness/metal, _h height."""
    save(col, path + '_c.webp', q)
    if nor is not None:
        k = min(1, small / max(nor.shape[:2])) if small else 1
        W, H = int(nor.shape[1] * k), int(nor.shape[0] * k)
        save(resize(nor, W, H), path + '_n.webp', q)
    ref = rough if rough is not None else h
    if ref is not None:
        k = min(1, small / max(ref.shape[:2])) if small else 1
        W, H = int(ref.shape[1] * k), int(ref.shape[0] * k)
        f = lambda v, d: resize(v, W, H) if v is not None else np.full((H, W), d, np.float32)
        if rough is not None: save(np.dstack([f(ao, 1), f(rough, .7), f(metal, 0)]), path + '_m.webp', q)
        if h is not None: save(f(h, .5), path + '_h.webp', q)


def bleed(col, alpha):
    """Spread colour into transparent texels so that cut-outs have no dark fringe."""
    m = alpha > .5
    if not m.any(): return col
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return col[idx[0], idx[1]]


def cutout(col, alpha): return np.dstack([bleed(col, alpha), alpha])


def sprites(a, least=400):
    """Separate cut-outs from an ambientCG atlas."""
    USED.add(a); d = texture(a); col = load(f'{d}/diff.jpg'); al = load(f'{d}/alpha.jpg', mode='L')
    lab, n = ndimage.label(ndimage.binary_dilation(al > .4, iterations=3)); out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        m = lab[sl] == i + 1
        if m.sum() >= least: out.append(np.dstack([col[sl], al[sl] * m]))
    return out


# ------------------------------------------------------------------ drawing
FONTS = {'sans': ['LiberationSans-Regular', 'Arimo-Regular', 'DejaVuSans'], 'bold': ['LiberationSans-Bold', 'Arimo-Bold', 'DejaVuSans-Bold'],
         'serif': ['LiberationSerif-Regular', 'Tinos-Regular', 'DejaVuSerif'], 'serifb': ['LiberationSerif-Bold', 'Tinos-Bold', 'DejaVuSerif-Bold'],
         'italic': ['LiberationSerif-BoldItalic', 'Tinos-BoldItalic', 'DejaVuSerif-Bold'], 'mono': ['LiberationMono-Bold', 'Cousine-Bold', 'DejaVuSansMono-Bold'],
         'heavy': ['LiberationSans-BoldItalic', 'Arimo-BoldItalic', 'DejaVuSans-Bold'], 'sym': ['DejaVuSans-Bold', 'DejaVuSans']}
_f = {}


def font(kind, size):
    import glob
    if kind not in _f:
        _f[kind] = None
        for n in FONTS[kind]:
            hits = glob.glob(f'/usr/share/fonts/**/{n}.*', recursive=True)
            if hits: _f[kind] = hits[0]; break
    return ImageFont.truetype(_f[kind], max(4, int(size))) if _f[kind] else ImageFont.load_default(int(size))


def text(d, xy, s, kind, size, fill, anchor='mm', fit=None, **kw):
    f = font(kind, size)
    if fit:
        w = d.textlength(s, font=f)
        if w > fit: f = font(kind, max(6, size * fit / w))
    d.text(xy, s, font=f, fill=fill, anchor=anchor, **kw)


def glow(im, r=8, k=1.0):
    a = arr(im.convert('RGB')); return img(a + blur(a, r, 'nearest') * k)


def gen(name, area='afternoon', S=None, mode='RGB'):
    return load(os.path.join(HERE, '..', area, 'gen', name + '.webp'), S, mode)


# ------------------------------------------------------------------ cut-outs from generated sheets
def key(a, lo=.08, hi=.28, bg=None, dry=False):
    """Alpha for a subject shot on a flat chroma background (blue, green or magenta). Returns (colour, alpha)."""
    c = a[..., :3].copy()
    if bg is None:
        edge = np.concatenate([c[:4].reshape(-1, 3), c[-4:].reshape(-1, 3), c[:, :4].reshape(-1, 3), c[:, -4:].reshape(-1, 3)]); bg = np.median(edge, 0)
    bg = np.asarray(bg, np.float32)
    on = bg > bg.mean(); off = ~on
    spill = lambda x: x[..., on].min(-1) - x[..., off].max(-1)
    s = spill(c); full = float(spill(bg[None, None])[0, 0])
    al = 1 - ss(lo * full / .5, hi * full / .5, s)
    # take the background's tint out of the edges
    lim = c[..., off].max(-1)
    for i in np.nonzero(on)[0]: c[..., i] = np.minimum(c[..., i], lim + .02)
    if dry and on[2]:  # nothing in dry country is bluer than it is red
        c[..., 2] = np.minimum(c[..., 2], np.minimum(c[..., 0], c[..., 1]) * .92); c[..., 1] = np.minimum(c[..., 1], c[..., 0] * 1.04)
    elif on[2] and not on[1] and not on[0]:  # leaves seen through blue turn teal: pull them back to green
        teal = ss(.0, .08, c[..., 2] - c[..., 0]) * (1 - ss(.45, .7, c[..., 1]))
        c[..., 2] = c[..., 2] + (np.minimum(c[..., 2], c[..., 0] * .9) - c[..., 2]) * teal
    return c, al


def trim(rgba, pad=4):
    ys, xs = np.nonzero(rgba[..., 3] > .3)
    if not len(ys): return rgba
    y0, y1, x0, x1 = max(0, ys.min() - pad), ys.max() + pad + 1, max(0, xs.min() - pad), xs.max() + pad + 1
    return rgba[y0:y1, x0:x1]


def cells(a, cols, rows, inset=0):
    H, W = a.shape[:2]; h, w = H // rows, W // cols
    return [a[j * h + inset:(j + 1) * h - inset, i * w + inset:(i + 1) * w - inset] for j in range(rows) for i in range(cols)]


def fit(rgba, W, H=None, anchor='c', pad=4):
    """Place a cut-out inside a W x H cell, keeping its proportions. anchor c|b (bottom)|t (top)."""
    H = H or W; h, w = rgba.shape[:2]; k = min((W - 2 * pad) / w, (H - 2 * pad) / h); nw, nh = max(1, int(w * k)), max(1, int(h * k))
    pm = rgba.copy(); pm[..., :3] *= pm[..., 3:]
    r = np.clip(resize(pm, nw, nh), 0, 1); r[..., :3] /= np.maximum(r[..., 3:], 1e-3)
    out = np.zeros((H, W, 4), np.float32); x = (W - nw) // 2; y = {'c': (H - nh) // 2, 'b': H - nh - pad, 't': pad}[anchor]
    out[y:y + nh, x:x + nw] = r
    return out


def sheet(items, cols, rows):
    h, w = items[0].shape[:2]; out = np.zeros((h * rows, w * cols, items[0].shape[2]), np.float32)
    for i, it in enumerate(items): out[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = it
    return out


def keyed(name, area, cols, rows, W=512, H=None, anchor='c', **kw):
    """A generated sheet of subjects on chroma, keyed, trimmed and refitted cell by cell."""
    c, al = key(gen(name, area), **kw); rgba = np.dstack([c, al])
    out = sheet([fit(trim(x), W, H, anchor) for x in cells(rgba, cols, rows)], cols, rows)
    return cutout(out[..., :3], out[..., 3])


def over(dst, src, x, y):
    """Composite an RGBA sprite onto an RGBA canvas at integer x, y (top left)."""
    H, W = dst.shape[:2]; h, w = src.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x1 <= x0 or y1 <= y0: return dst
    s = src[y0 - y:y1 - y, x0 - x:x1 - x]; d = dst[y0:y1, x0:x1]; a = s[..., 3:]
    d[..., :3] = s[..., :3] * a + d[..., :3] * (1 - a); d[..., 3:] = a + d[..., 3:] * (1 - a)
    return dst


def xform(rgba, scale=1.0, rot=0.0, flip=False, gain=1.0):
    im = img(rgba)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if scale != 1: im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
    if rot: im = im.rotate(rot, Image.BICUBIC, expand=True)
    o = arr(im).copy(); o[..., :3] *= gain; return o


def surface(path, a, S=1024, small=512, h=False, q=78, rough=None, **g):
    """Write one scan straight out as a material set."""
    o = scan(a, S); col = grade(o['col'], **g) if g else o['col']
    r = o['rough'] if rough is None else np.clip(o['rough'] - o['rough'].mean() + rough, .05, 1)
    pbr(path, col, o['nor'], r, o['ao'], span(o['h']) if h else None, o['metal'], q=q, small=small)
    return o


def flatten(col, k=.7, s=None):
    """Remove broad light and shade from a scan so that repeats are less obvious."""
    s = s or col.shape[0] / 8; L = lum(col); b = blur(L, s)
    return np.clip(col * ((L.mean() / np.maximum(b, .02)) ** k)[..., None], 0, 1)


def layer(path, a, S=1024, to=None, contrast=1.0, sat=1.0, flat=.7, bump=1.0, res='1k', q=80, edit=None):
    """One ground layer for land.js: <path>_c colour and <path>_n with normal xy and height in blue."""
    o = scan(a, S, res); col = flatten(o['col'], flat) if flat else o['col']
    col = grade(col, sat=sat, to=to, contrast=contrast)
    if edit: col = edit(col, o)
    xy = np.clip((o['nor'][..., :2] - .5) * bump + .5, 0, 1)
    save(col, path + '_c.webp', q)
    save(np.dstack([xy, span(o['h'])]), path + '_n.webp', q)
    return o


def horizon(name, area, crop=None, lo=.1, hi=.3, erode=1):
    """Key a panorama off its chroma sky and crop to the land. Returns RGBA with the base on the last row."""
    a = gen(name, area)
    if crop: a = a[crop[0]:crop[1]]
    edge = np.median(a[:8].reshape(-1, 3), 0)
    on = edge > edge.mean(); off = ~on
    spill = lambda x: x[..., on].min(-1) - x[..., off].max(-1)
    full = float(spill(edge[None, None])[0, 0]); s = spill(a) / full
    al = 1 - ss(lo, hi, s)
    if erode: al = np.minimum(al, ndimage.grey_erosion(al, size=erode * 2 + 1) * .5 + al * .5)
    rows = np.nonzero((al > .5).mean(1) > .002)[0]; y0 = max(0, rows[0] - 6)
    solid = np.nonzero((al > .5).mean(1) > .9)[0]; y1 = solid[-1] + 1 if len(solid) else rows[-1] + 1
    c = a[y0:y1].copy(); al = al[y0:y1].copy()
    # colour at the rim comes from just inside
    inner = ndimage.grey_erosion(al, size=7) > .95
    idx = ndimage.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    fill = c[idx[0], idx[1]]; rim = (1 - ndimage.gaussian_filter(inner.astype(np.float32), 1.5))[..., None]
    c = c * (1 - rim) + fill * rim
    return np.dstack([c, al])


def wrapx(a, band=.12):
    """Make a strip repeat sideways by folding its right end over its left."""
    H, W = a.shape[:2]; n = int(W * band); t = np.linspace(0, 1, n, dtype=np.float32)[None, :, None]
    t = t * t * (3 - 2 * t); out = a[:, :W - n].copy()
    if a.shape[2] == 4:
        p, q = a[:, :n].copy(), a[:, W - n:].copy(); p[..., :3] *= p[..., 3:]; q[..., :3] *= q[..., 3:]
        m = q * (1 - t) + p * t; m[..., :3] /= np.maximum(m[..., 3:], 1e-3); m[..., 3] = ss(.3, .7, m[..., 3]); out[:, :n] = m
    else: out[:, :n] = a[:, W - n:] * (1 - t) + a[:, :n] * t
    return out


def clean(rgba, keep=.04):
    """Drop stray islands that strayed in from a neighbouring cell."""
    lab, n = ndimage.label(ndimage.binary_dilation(rgba[..., 3] > .3, iterations=4))
    if n < 2: return rgba
    size = ndimage.sum(rgba[..., 3] > .3, lab, range(1, n + 1)); ok = np.concatenate([[False], size >= size.max() * keep])
    o = rgba.copy(); o[..., 3] *= ok[lab]; return o


def keyed2(name, area, cols, rows, W=512, H=None, anchor='c', keep=.04, **kw):
    """Like keyed(), without strays from neighbouring cells."""
    c, al = key(gen(name, area), **kw); rgba = np.dstack([c, al])
    out = sheet([fit(trim(clean(x, keep)), W, H, anchor) for x in cells(rgba, cols, rows)], cols, rows)
    return cutout(out[..., :3], out[..., 3])


def despill(rgba, k=.8):
    """For foliage keyed off magenta: no texel keeps more red and blue than green."""
    c = rgba[..., :3].copy(); m = np.minimum(c[..., 0], c[..., 2]) - c[..., 1] * k
    s = np.maximum(m, 0); c[..., 0] -= s; c[..., 2] -= s
    c[..., 2] = np.minimum(c[..., 2], c[..., 1] * .8)
    return np.dstack([c, rgba[..., 3]])


def derim(rgba, px=6, k=1.0):
    """Pull the rim of keyed foliage toward its interior hue."""
    c = rgba[..., :3].copy(); al = rgba[..., 3]
    inner = ndimage.grey_erosion(al, size=px * 2 + 1) > .9
    if not inner.any(): return rgba
    w = ndimage.gaussian_filter(inner.astype(np.float32), px * 2) + 1e-4
    avg = np.dstack([ndimage.gaussian_filter(c[..., i] * inner, px * 2) / w for i in range(3)])
    hue = avg / np.maximum(lum(avg)[..., None], .02)
    rim = (1 - ndimage.gaussian_filter(inner.astype(np.float32), px * .5))[..., None] * k
    return np.dstack([c * (1 - rim) + np.clip(lum(c)[..., None] * hue, 0, 1) * rim, al])
