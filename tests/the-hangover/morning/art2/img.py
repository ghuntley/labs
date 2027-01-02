"""Image helpers for textures, artwork and atlases. Arrays are float32 in 0..1, row 0 at the top."""
import os, sys, json, math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
ASSETS = os.path.join(REPO, 'games', 'the-hangover', 'assets')
WORK = os.environ.get('HG_WORK', '/tmp/hgwork'); os.makedirs(WORK, exist_ok=True)
USED = set()


def rgb(h):
    if not isinstance(h, str): return np.array(h, np.float32)
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def c8(h, a=None):
    t = tuple(int(v * 255 + .5) for v in np.clip(rgb(h), 0, 1)); return t if a is None else (*t, int(a * 255))


def load(p, size=None, mode='RGB'):
    im = Image.open(p).convert(mode)
    if size: im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def pil(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def arr(im): return np.asarray(im, np.float32) / 255


def save(a, path, q=82, size=None, lossless=False):
    im = a if isinstance(a, Image.Image) else pil(a)
    if size: im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    if not os.path.isabs(path): path = os.path.join(ASSETS, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith('.webp'): im.save(path, quality=q, method=6, lossless=lossless, alpha_quality=90)
    elif path.endswith('.jpg'): im.convert('RGB').save(path, quality=q)
    else: im.save(path)
    if path.startswith(ASSETS): print(f'  {os.path.relpath(path, ASSETS)} {im.width}x{im.height} {os.path.getsize(path) // 1024} KB')
    return path


def scan(a, kind='diff', size=1024, res='1k'):
    USED.add(a); d = fetch.tex(a, res); p = f'{d}/{kind}.jpg'
    if os.path.exists(p): return load(p, size, 'RGB' if kind in ('diff', 'nor', 'arm') else 'L')
    if kind in ('rough', 'ao', 'metal') and os.path.exists(d + '/arm.jpg'): return load(d + '/arm.jpg', size)[..., {'ao': 0, 'rough': 1, 'metal': 2}[kind]]
    if kind == 'disp': return lum(load(d + '/diff.jpg', size))
    if kind == 'nor': return normal(lum(load(d + '/diff.jpg', size)), 2)
    return np.full((size, size) if isinstance(size, int) else size[::-1], {'ao': 1, 'rough': .6, 'metal': 0, 'alpha': 1}.get(kind, .5), np.float32)


def gen(name):
    """A generated source picture kept in gen/ (prompts in gen/PROMPTS.md)."""
    for e in ('webp', 'jpg', 'png'):
        p = f'{HERE}/gen/{name}.{e}'
        if os.path.exists(p): return p
    return None


def lum(a): return a[..., 0] * .2126 + a[..., 1] * .7152 + a[..., 2] * .0722 if a.ndim == 3 else a
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    if np.ndim(t) == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a + (b - a) * t
def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)


def ramp(t, stops):
    xs = [s[0] for s in stops]; cs = np.array([rgb(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1).astype(np.float32)


def recolor(a, col, var=1.0):
    l = lum(a); return np.clip(rgb(col) * (1 + (l / max(l.mean(), 1e-3) - 1) * var)[..., None], 0, 1)


def noise(n, f=4, seed=0, oct=4, gain=.5, m=None, fy=None):
    """Tileable fractal value noise, n wide and m tall."""
    m = m or n; r = np.random.default_rng(seed); out = np.zeros((m, n), np.float32); amp = 1; tot = 0; fy = fy or f
    for o in range(oct):
        fx_, fy_ = max(1, int(f * 2 ** o)), max(1, int(fy * 2 ** o))
        g = r.random((fy_, fx_)).astype(np.float32); g = np.pad(g, 2, mode='wrap')
        big = cv2.resize(g, (int(n * (fx_ + 4) / fx_), int(m * (fy_ + 4) / fy_)), interpolation=cv2.INTER_CUBIC)
        x0, y0 = int(round(2 * n / fx_)), int(round(2 * m / fy_))
        out += cv2.resize(big[y0:y0 + n, x0:x0 + m], (n, m)) * amp; tot += amp; amp *= gain
    return out / tot


def blur(a, s, wrap=True):
    if s <= 0: return a
    if not wrap: return cv2.GaussianBlur(a, (0, 0), s)
    p = min(int(s * 3) + 1, min(a.shape[:2]) - 1)
    b = np.pad(a, ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2), mode='wrap')
    return cv2.GaussianBlur(b, (0, 0), s)[p:-p, p:-p]


def normal(h, k=2.0, wrap=True):
    """OpenGL tangent-space normal map from a height field."""
    if wrap: dx = np.roll(h, -1, 1) - np.roll(h, 1, 1); dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    else: dy, dx = np.gradient(h); dx = dx * 2; dy = dy * 2
    n = np.dstack([-dx * k, dy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * .5 + .5


def grid(w, h=None):
    h = h or w; y, x = np.mgrid[0:h, 0:w].astype(np.float32); return x / w, y / h


def tile(a, nx, ny=None):
    ny = ny or nx; return np.tile(a, (ny, nx) + (1,) * (a.ndim - 2))


def resize(a, w, h=None): return cv2.resize(a, (w, h or w), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC)


def surface(path, col, h=None, rough=.6, ao=None, nor=None, k=3.0, size=1024, nsize=512, q=80, metal=None):
    """A tiling surface for arch/surf.js: <path>.webp colour, <path>_n.webp normal, <path>_h.webp (height, occlusion, roughness)."""
    save(col, path + '.webp', q, size)
    if h is None: h = lum(col)
    if nor is None: nor = normal(h, k)
    if ao is None: ao = np.clip(1 - (blur(h, 6) - h) * 3, .4, 1)
    r = np.full_like(h, rough) if np.isscalar(rough) else rough
    save(nor, path + '_n.webp', q - 5, nsize); save(np.dstack([h, ao, r]), path + '_h.webp', q - 10, nsize)


_f = {}
def font(name, px, wght=None):
    key = (name, int(px), wght)
    if key not in _f:
        sysf = {'sans': '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', 'bold': '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
                'serif': '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf', 'serifb': '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
                'serifi': '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf', 'mono': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'}
        f = ImageFont.truetype(sysf.get(name) or fetch.font(name), max(4, int(px)))
        if wght:
            try: f.set_variation_by_axes([wght])
            except Exception: pass
        _f[key] = f
    return _f[key]


def text(d, xy, s, name='bold', px=32, fill='#ffffff', anchor='mm', fit=None, wght=None, stroke=0, sfill=None, track=0):
    f = font(name, px, wght)
    if fit:
        w = d.textlength(s, font=f) + track * len(s)
        if w > fit: f = font(name, px * fit / w, wght)
    col = c8(fill) if isinstance(fill, str) else fill
    kw = dict(font=f, fill=col, stroke_width=stroke, stroke_fill=(c8(sfill) if isinstance(sfill, str) else sfill))
    if not track: d.text(xy, s, anchor=anchor, **kw); return
    w = sum(d.textlength(ch, font=f) for ch in s) + track * (len(s) - 1); x = xy[0] - (w / 2 if anchor[0] == 'm' else w if anchor[0] == 'r' else 0)
    for ch in s: d.text((x, xy[1]), ch, anchor='l' + anchor[1], **kw); x += d.textlength(ch, font=f) + track


def canvas(w, h, bg='#000000', mode='RGB'):
    im = Image.new(mode, (w, h), (c8(bg) if mode == 'RGB' else (*c8(bg), 0)) if isinstance(bg, str) else bg); return im, ImageDraw.Draw(im)


def bleed(a):
    """Spread colour into transparent texels of an RGBA array."""
    m = a[..., 3] > .5
    if m.all() or not m.any(): return a
    _, lab = cv2.distanceTransformWithLabels((~m).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
    idx = np.zeros(lab.max() + 1, np.int64); idx[lab[m]] = np.flatnonzero(m)
    out = a.copy(); out[..., :3] = a[..., :3].reshape(-1, 3)[idx[lab]]; return out


class Sheet:
    """Packs pictures into one atlas and records their rectangles for the game."""
    def __init__(s, w=2048, h=2048, pad=6, mode='RGB'):
        s.im = Image.new(mode, (w, h), (0, 0, 0, 0) if mode == 'RGBA' else (40, 40, 40)); s.w, s.h, s.pad = w, h, pad; s.items = []; s.cells = {}
    def add(s, name, im, w=None, h=None):
        if not isinstance(im, Image.Image): im = pil(im)
        if w: im = im.resize((w, h or int(w * im.height / im.width)), Image.LANCZOS)
        s.items.append((name, im.convert(s.im.mode))); return s
    def pack(s):
        x = y = row = 0; p = s.pad
        for name, im in sorted(s.items, key=lambda t: -t[1].height):
            w, h = im.size
            if x + w + 2 * p > s.w: x = 0; y += row; row = 0
            if y + h + 2 * p > s.h: raise SystemExit(f'atlas full at {name}')
            a = np.pad(np.asarray(im), ((p, p), (p, p), (0, 0)), mode='edge'); s.im.paste(Image.fromarray(a), (x, y))
            s.cells[name] = [round((x + p) / s.w, 5), round(1 - (y + p + h) / s.h, 5), round((x + p + w) / s.w, 5), round(1 - (y + p) / s.h, 5)]
            x += w + 2 * p; row = max(row, h + 2 * p)
        used = y + row; H = 64
        while H < used: H *= 2
        if H < s.h:  # trim unused rows
            k = s.h / H; s.cells = {n: [c[0], round(1 - (1 - c[1]) * k, 5), c[2], round(1 - (1 - c[3]) * k, 5)] for n, c in s.cells.items()}
            s.im = s.im.crop((0, 0, s.w, H)); s.h = H
        s.cells['_'] = [s.w, s.h, 0, 0]
        return s
    def save(s, path, q=82):
        s.pack(); save(bleed(arr(s.im)) if s.im.mode == 'RGBA' else s.im, path, q); return s.cells


def write_js(path, name, data, note=''):
    p = os.path.join(REPO, 'games/the-hangover/js/story', path)
    with open(p, 'w') as f: f.write(f'// {note} Written by tests/the-hangover/morning/art2.\nexport const {name} = {json.dumps(data, separators=(",", ":"))};\n')


def record(tag):
    json.dump(sorted(USED), open(f'{WORK}/{tag}.used.json', 'w'))


def quad(a, i, n=2, inset=0.01):
    """Cell i (row-major) of an n x n grid picture."""
    H, W = a.shape[:2]; r, c = divmod(i, n); ch, cw = H / n, W / n; e = inset * ch
    return a[int(r * ch + e):int((r + 1) * ch - e), int(c * cw + e):int((c + 1) * cw - e)]


def key(a, lo=0.06, hi=0.5, warm=None):
    """Cut out subjects shot on a flat magenta or blue backdrop. Returns RGBA."""
    bg = np.median(np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3)]), 0)
    mag = bg[0] > 0.5
    spill = lambda c: (np.minimum(c[..., 0], c[..., 2]) - c[..., 1]) if mag else (c[..., 2] - np.maximum(c[..., 0], c[..., 1]))
    full = float(spill(bg)); s = spill(a)
    al = 1 - ss(lo * full, hi * full, s)
    k = np.clip(1 - s / full, 0.2, 1)[..., None]
    col = np.clip((a - bg * (1 - k)) / k, 0, 1)
    r, g, b = col[..., 0], col[..., 1], col[..., 2]
    if mag:
        sp = np.maximum(0, np.minimum(r, b) - g + 0.01); col = np.dstack([r - sp, g, b - sp])
        col[..., 2] = np.minimum(col[..., 2], np.maximum(col[..., 1], col[..., 0] * 0.92))
    else:
        sp = np.maximum(0, b - np.maximum(r, g)); col = np.dstack([r, g, b - sp])
    # edge pixels take their colour from solid neighbours
    solid = cv2.erode((al > 0.97).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
    num = cv2.GaussianBlur(col * solid[..., None], (0, 0), 4); den = cv2.GaussianBlur(solid, (0, 0), 4)[..., None]
    near = num / np.maximum(den, 1e-3)
    w = np.clip(den * 4, 0, 1) * (1 - solid[..., None]) * 0.85
    col = col * (1 - w) + near * w
    if warm: col[..., 0] = np.minimum(col[..., 0], col[..., 1] * warm + 0.02); col[..., 2] = np.minimum(col[..., 2], col[..., 1] * 0.95)
    return np.dstack([col, al]).astype(np.float32)


def crop(a, pad=4):
    ys, xs = np.where(a[..., 3] > 0.5)
    if not len(ys): return a
    return a[max(0, ys.min() - pad):ys.max() + pad + 1, max(0, xs.min() - pad):xs.max() + pad + 1]


def cutouts(name, names, n, **kw):
    """{name: RGBA} for each cell of a keyed grid picture."""
    a = key(load(gen(name)), **kw); out = {}
    for i, nm in enumerate(names):
        c = quad(a, i, n, 0.0).copy()
        # drop slivers of neighbours
        cnt, lab, st, _ = cv2.connectedComponentsWithStats((c[..., 3] > 0.5).astype(np.uint8))
        if cnt > 2:
            big = st[1:, 4].max(); keep = np.zeros(cnt, bool); keep[1:] = st[1:, 4] > big * 0.02
            m = cv2.dilate(keep[lab].astype(np.uint8), np.ones((9, 9), np.uint8)); c[..., 3] *= m
        out[nm] = crop(c)
    return out
