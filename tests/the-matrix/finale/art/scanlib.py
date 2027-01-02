"""Building surfaces and decals from scanned CC0 sources (Poly Haven and ambientCG).
Sources are named by id: 'concrete_wall_006' for Poly Haven, 'acg:PaintedPlaster011' for ambientCG.
Every source loaded through a `Src` is remembered, so the texture built from it credits all of them."""
import os, sys, json, math, random
from functools import lru_cache
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
import tex_world as TW
from tex_world import lum, grade, flatten, joints


class Maps(dict):
    __getattr__ = dict.get


def _fit(a, w, h):
    a = np.asarray(a, np.float32)
    if a.shape[0] == h and a.shape[1] == w: return a
    f = lambda c: np.asarray(Image.fromarray(np.ascontiguousarray(c, np.float32), 'F').resize((w, h), Image.LANCZOS if w < a.shape[1] else Image.BICUBIC))
    return f(a) if a.ndim == 2 else np.dstack([f(a[..., i]) for i in range(a.shape[2])])


fit = _fit


def _open(p, mode=None):
    im = Image.open(p)
    if im.mode in ('I;16', 'I', 'I;16B'): return np.asarray(im).astype(np.float32) / 65535
    return arr(im.convert(mode) if mode else im)


@lru_cache(maxsize=24)
def _load(sid, w, h, res):
    if sid.startswith('acg:'):
        f = acg(sid[4:], res or ('2K' if w > 1024 else '1K'))
        c = _open(f['c'], 'RGB') if 'c' in f else None
        ref = c if c is not None else _open(f.get('r') or f['n'])
        H = h or round(w * ref.shape[0] / ref.shape[1])
        one = lambda k, d: _fit(_open(f[k], 'L'), w, H) if k in f else np.full((H, w), d, np.float32)
        m = Maps(c=_fit(c, w, H) if c is not None else np.ones((H, w, 3), np.float32), n=_fit(_open(f['n'], 'RGB'), w, H) if 'n' in f else np.dstack([np.full((H, w), .5)] * 2 + [np.ones((H, w))]).astype(np.float32),
                 r=one('r', .7), ao=one('ao', 1), m=one('m', 0), a=one('a', 1) if 'a' in f else None)
        m['h'] = one('h', .5) if 'h' in f else level(height_from(m.n))
        return m
    f = TW.scan(sid)
    if 'c' not in f:
        info = json.load(open(f'{TW.CACHE}/{sid}.json')); k = next(k for k in info if k.startswith('col'))
        q = info[k]['1k']; q = q.get('jpg') or q.get('png'); f['c'] = TW.get(q['url'], f'{TW.CACHE}/{sid}_c.jpg')
    if res == '2k':
        info = json.load(open(f'{TW.CACHE}/{sid}.json'))
        for k, n in (('c', 'Diffuse'), ('n', 'nor_gl'), ('o', 'arm')):
            if n in info and '2k' in info[n]: f[k] = TW.get((info[n]['2k'].get('jpg') or info[n]['2k']['png'])['url'], f'{TW.CACHE}/{sid}_{k}2k.jpg')
    c = _open(f['c'], 'RGB'); H = h or round(w * c.shape[0] / c.shape[1])
    m = Maps(c=_fit(c, w, H), n=_fit(_open(f['n'], 'RGB'), w, H), a=None)
    if 'o' in f: o = _fit(_open(f['o'], 'RGB'), w, H); m.update(ao=o[..., 0], r=o[..., 1], m=o[..., 2])
    else: m.update(ao=np.ones((H, w), np.float32), r=_fit(_open(f['r'], 'L'), w, H) if 'r' in f else np.full((H, w), .7, np.float32), m=np.zeros((H, w), np.float32))
    m['h'] = _fit(_open(f['d']) if Image.open(f['d']).mode != 'RGB' else _open(f['d'], 'L'), w, H) if 'd' in f else level(height_from(m.n))
    return m


class Src:
    """Loads scans for one owner and remembers which were used since the last `write`."""
    def __init__(self, owner): self.owner = owner; self.used = []

    def __call__(self, sid, w=1024, h=None, res=None, rep=1):
        """Square unless h is given; h=0 keeps the source's own proportions."""
        if sid not in self.used: self.used.append(sid)
        h = w if h is None else (h or None)
        if rep > 1:
            m = _load(sid, w // rep, (h // rep) if h else None, res)
            return Maps({k: None if v is None else np.tile(v, (rep, rep, 1) if v.ndim == 3 else (rep, rep)) for k, v in m.items()})
        return Maps({k: None if v is None else v.copy() for k, v in _load(sid, w, h, res).items()})

    def take(self): u, self.used = self.used, []; return u

    def write(self, name, c, xy, h, rough, metal=0, ao=1, kind='concrete', depth=0.0, scale=2.0, q=72, nsize=768, budget=150, osize=512, mid=.8, **o):
        """Ship a tiling surface. xy: slopes (tilt/slope). depth > 0 packs height for parallax."""
        c = np.clip(c, 0, 1); save(name + '_c', c, q)
        if depth > 0: pack(name, normals(xy), np.clip(h, 0, 1), nsize, budget, mid=mid)
        else: save(name + '_n', normals(xy), 80, nsize)
        sh = c.shape[:2]; B = lambda v: np.broadcast_to(np.asarray(v, np.float32), sh)
        save(name + '_o', np.clip(np.dstack([B(ao), B(rough), B(metal)]), 0, 1), 80, osize)
        declare(self.owner, name, kind, depth, scale, self.take() or None, **o)

    def credit(self, name): credit(self.owner, name, self.take())


def z(v): return (v - v.mean()) / (v.std() + 1e-6)


def rerange(v, lo, hi, a=2, b=98):
    """Map the spread of a scanned channel onto lo..hi."""
    p, q = np.percentile(v, [a, b]); return lo + (hi - lo) * np.clip((v - p) / (q - p + 1e-6), 0, 1)


def roll(a, dx, dy): return np.roll(np.roll(a, int(dx), 1), int(dy), 0)


def tiled(a, w, h, ox=0, oy=0):
    """Fill w x h by repeating a tileable field."""
    H, W = a.shape[:2]; ys = (np.arange(h) + oy) % H; xs = (np.arange(w) + ox) % W
    return a[ys][:, xs]


def rgba(col, a):
    return np.dstack([np.broadcast_to(hexc(col) if isinstance(col, str) else col, a.shape + (3,)), np.clip(a, 0, 1)]).astype(np.float32)


def bleed(c, a, t=.03):
    """Carry colour outward under transparent texels so filtering leaves no fringe."""
    if not (a > t).any(): return c
    idx = ndimage.distance_transform_edt(a <= t, return_distances=False, return_indices=True)
    return c[idx[0], idx[1]]


def edgefade(w, h, k=.08, sides='lrtb'):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); big = np.full((h, w), 1e9, np.float32)
    d = np.minimum.reduce([v if s in sides else big for s, v in zip('lrtb', (x, w - 1 - x, y, h - 1 - y))])
    return np.clip(d / (min(w, h) * k), 0, 1)


def pieces(m, grow=12, least=400):
    """Split a scanned sheet of separate things (tags, card, damage) into its parts, in reading order."""
    lab, n = ndimage.label(ndimage.binary_dilation(m.a > .15, iterations=grow))
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        own = lab[sl] == i + 1
        if (m.a[sl] * own > .3).sum() < least: continue
        p = Maps({k: None if v is None else v[sl].copy() for k, v in m.items()}); p['a'] = p.a * own
        out.append((sl[0].start, sl[1].start, p))
    H = m.a.shape[0]; out.sort(key=lambda t: (round(t[0] / (H / 6)), t[1]))
    return [t[2] for t in out]


class Layer:
    """A transparent sheet that decals are laid onto."""
    def __init__(self, w, h, base=None):
        self.w, self.h = w, h
        self.c = np.zeros((h, w, 3), np.float32) if base is None else np.array(base, np.float32)
        self.a = np.zeros((h, w), np.float32) if base is None else np.ones((h, w), np.float32)

    def put(self, c, a, x, y, w=None, h=None, k=1.0, rot=0.0, flip=False, mode='over'):
        """Lay (c, a) centred at x, y, resized to w (or h)."""
        if isinstance(c, str): c = hexc(c) * np.ones(a.shape + (3,), np.float32)
        c = np.broadcast_to(c, a.shape + (3,))
        H0, W0 = a.shape
        if w or h:
            w = int(w or h * W0 / H0); h = int(h or w * H0 / W0); c = _fit(c, max(2, w), max(2, h)); a = _fit(a, max(2, w), max(2, h))
        if flip: c, a = c[:, ::-1], a[:, ::-1]
        if rot:
            c = ndimage.rotate(c, rot, axes=(1, 0), reshape=True, order=1, mode='nearest'); a = ndimage.rotate(a, rot, reshape=True, order=1)
        a = np.clip(a * k, 0, 1); H, W = a.shape; x0, y0 = int(x - W / 2), int(y - H / 2)
        X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(self.w, x0 + W), min(self.h, y0 + H)
        if X1 <= X0 or Y1 <= Y0: return self
        s = (slice(Y0 - y0, Y1 - y0), slice(X0 - x0, X1 - x0)); d = (slice(Y0, Y1), slice(X0, X1))
        cc, aa = c[s], a[s][..., None]; bc, ba = self.c[d], self.a[d][..., None]
        if mode == 'mul': self.c[d] = bc * (1 - aa + cc * aa); return self
        na = aa + ba * (1 - aa)
        self.c[d] = (cc * aa + bc * ba * (1 - aa)) / np.maximum(na, 1e-4); self.a[d] = na[..., 0]
        return self

    def done(self, fade=.03, k=1.0):
        a = np.clip(self.a * k, 0, 1) * (edgefade(self.w, self.h, fade) if fade else 1)
        return rgba(bleed(self.c, a), a)


def text(d, box, s, f='bold', fill=(255, 255, 255), maxpx=400, align='c', spacing=0):
    """Fit a line of text into a box. f is a font kind or a callable px -> font."""
    x0, y0, x1, y1 = box; px = min(maxpx, int((y1 - y0) * 1.4)); F = f if callable(f) else (lambda p: font(f, p))
    while True:
        ft = F(px); b = d.multiline_textbbox((0, 0), s, font=ft, spacing=spacing, align='center' if align == 'c' else 'left')
        if px <= 6 or (b[2] - b[0] <= x1 - x0 and b[3] - b[1] <= y1 - y0): break
        px = max(6, int(px * .93) - 1)
    x = (x0 + x1) / 2 - (b[0] + b[2]) / 2 if align == 'c' else x0 - b[0]
    d.multiline_text((x, (y0 + y1) / 2 - (b[1] + b[3]) / 2), s, font=ft, fill=fill, spacing=spacing, align='center' if align == 'c' else 'left')
    return ft


def textmask(s, f, px=120, pad=20):
    ft = f(px) if callable(f) else font(f, px); b = ft.getbbox(s)
    im = Image.new('L', (b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad)); ImageDraw.Draw(im).text((pad - b[0], pad - b[1]), s, font=ft, fill=255)
    return arr(im)


def spray(m, s=1.5, seed=0):
    """Soften a mask into aerosol: a soft core and a speckled halo."""
    g = rng(seed).random(m.shape).astype(np.float32)
    e = ndimage.gaussian_filter(m, s); halo = ndimage.gaussian_filter(m, s * 4)
    return np.clip(e * 1.1 + halo * (.25 + .5 * (g > .6)), 0, 1)


def drips(m, n, L, wd, seed=0):
    R = random.Random(seed); h, w = m.shape; im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
    ys, xs = np.nonzero((m[:-2] > .5) & (m[2:] < .5))
    if len(ys):
        for _ in range(n):
            i = R.randrange(len(ys)); x, y = xs[i], ys[i]; l = L * R.uniform(.25, 1); r = wd * R.uniform(.6, 1.3)
            d.line([x, y - r, x + R.uniform(-1, 1), y + l], fill=230, width=max(1, round(r))); d.ellipse([x - r * .7, y + l - r * .7, x + r * .7, y + l + r], fill=230)
    return arr(im)


def warp(a, amp, cells=4, seed=0):
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (fbm(h, cells, 3, seed, m=w) - .5) * 2 * amp; dy = (fbm(h, cells, 3, seed + 1, m=w) - .5) * 2 * amp
    f = lambda c: ndimage.map_coordinates(c, [y + dy, x + dx], order=1, mode='constant')
    return f(a) if a.ndim == 2 else np.dstack([f(a[..., i]) for i in range(a.shape[2])])


def photo(hid, yaw=0.0, w=512, h=256, fov=70, pitch=0.0, gain=1.0):
    """A view cut from a CC0 Poly Haven panorama (its tonemapped preview), for backdrops and pictures."""
    p = f'{TW.CACHE}/{hid}_tm.jpg'
    if not os.path.exists(p):
        info = json.load(open(TW.get(f'https://api.polyhaven.com/files/{hid}', f'{TW.CACHE}/{hid}.json')))
        TW.get(info['tonemapped']['url'], p)
    src = _pano(p); H, W = src.shape[:2]
    t = math.tan(math.radians(fov) / 2); y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = ((x + .5) / w * 2 - 1) * t; dy = (1 - (y + .5) / h * 2) * t * h / w; dz = np.ones_like(dx)
    cp, sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch)); dy, dz = dy * cp + dz * sp, dz * cp - dy * sp
    lon = np.arctan2(dx, dz) + math.radians(yaw); lat = np.arctan2(dy, np.hypot(dx, dz))
    u = ((lon / (2 * np.pi) + .5) % 1) * (W - 1); v = np.clip((.5 - lat / np.pi) * (H - 1), 0, H - 1)
    return np.clip(np.dstack([ndimage.map_coordinates(src[..., i], [v, u], order=1, mode='wrap') for i in range(3)]) * gain, 0, 1)


@lru_cache(maxsize=3)
def _pano(p):
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(p).convert('RGB'); im.thumbnail((4096, 2048), Image.LANCZOS); return arr(im)


def cells(m, nx, ny, pad=4):
    """Split a sheet laid out on a regular grid, trimming each cell to its content."""
    H, W = m.a.shape; out = []
    for j in range(ny):
        for i in range(nx):
            y0, x0 = j * H // ny, i * W // nx; a = m.a[y0:(j + 1) * H // ny, x0:(i + 1) * W // nx]
            ys, xs = np.nonzero(a > .1)
            if not len(ys): continue
            sl = (slice(max(0, y0 + ys.min() - pad), y0 + ys.max() + pad), slice(max(0, x0 + xs.min() - pad), x0 + xs.max() + pad))
            out.append(Maps({k: None if v is None else v[sl].copy() for k, v in m.items()}))
    return out


def ink(p, col, var=.25):
    """Recolour a scanned marking, keeping its own variation in density."""
    l = lum(p.c); w = p.a > .3; mu = l[w].mean() if w.any() else .5
    return np.clip(hexc(col) * (1 + (l - mu)[..., None] * var * 4), 0, 1)


def seamx(a, band=.12):
    """Make a field tile horizontally by cross-fading its ends (the result is narrower in content, same size)."""
    w = a.shape[1]; b = int(w * band); t = np.linspace(0, 1, b, dtype=np.float32)
    t = t[None, :, None] if a.ndim == 3 else t[None, :]
    out = a[:, :w - b].copy(); out[:, :b] = a[:, w - b:] * (1 - t) + a[:, :b] * t
    return _fit(out, w, a.shape[0])


def orm(ao, r, m=0.0):
    sh = np.shape(r) if np.ndim(r) else np.shape(ao); B = lambda v: np.broadcast_to(np.asarray(v, np.float32), sh)
    return np.clip(np.dstack([B(ao), B(r), B(m)]), 0, 1)


def blob(w, h, pts, rough=0.0, detail=None, seed=0, soft=1.5):
    """A filled outline (points in 0..1) whose edge is broken up by a scanned detail field."""
    im = Image.new('L', (w, h)); ImageDraw.Draw(im).polygon([(x * w, y * h) for x, y in pts], fill=255)
    m = arr(im)
    if rough:
        d = (ndimage.distance_transform_edt(m > .5) - ndimage.distance_transform_edt(m <= .5)).astype(np.float32)
        f = fbm(h, 6, 6, seed, gain=.6, m=w) - .5
        if detail is not None: f = f * .7 + (tiled(detail, w, h) - .5) * .9
        return sstep(-soft, soft, d + f * rough)
    return ndimage.gaussian_filter(m, soft)


def paint(c, col, con=1.0, mean=None):
    """Repaint a scan in one colour, keeping its light and dark."""
    l = lum(c); m = l.mean(); t = hexc(col)
    if mean: t = t * (mean / max(float(lum(t)), 1e-3))
    return np.clip(t * np.maximum(0, 1 + (l / max(m, 1e-3) - 1) * con)[..., None], 0, 1)


def runs(src, w, h, sid='acg:Leaking004', ox=0, k=1.0):
    """A band of scanned water runs, w x h, tapering toward its sides."""
    m = src(sid, 1024, 512); a = tiled(m.a, w, 512, ox)
    a = fit(a, w, h); x = np.linspace(-1, 1, w)[None]
    return np.clip(a * k, 0, 1) * sstep(1, .4, np.abs(x))
