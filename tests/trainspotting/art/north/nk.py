"""Shared tools for the surfaces of the `leith` and `mates` acts.
Painted pictures made for this game are kept outside the repository in $NORTH_SRC; scans come from Poly Haven (CC0)."""
import os, sys, io, json, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage
import more
from paintkit import C, rgb, lum, z, blur, ss, mix, span, fill, im8, arr, rs, noise, grain, uv, cells, normal_from, addn, cavity, scan, warp, text, font, Tile, courses, SRC
from sources import FONTS

GEN = os.environ.get('NORTH_SRC', '/tmp/ts/north')
TEX = f'{more.GAME}/assets/tex'
MORE_FONTS = {
    'oswald': 'oswald/Oswald[wght].ttf', 'playfair': 'playfairdisplay/PlayfairDisplay[wght].ttf', 'lobster': 'lobster/Lobster-Regular.ttf',
    'courier': 'courierprime/CourierPrime-Bold.ttf', 'rocksalt': 'rocksalt/RockSalt-Regular.ttf', 'cinzel': 'cinzel/Cinzel[wght].ttf',
    'roboto': 'roboto/Roboto[wdth,wght].ttf', 'kaushan': 'kaushanscript/KaushanScript-Regular.ttf', 'caveat': 'caveat/Caveat[wght].ttf',
    'blackops': 'blackopsone/BlackOpsOne-Regular.ttf', 'monoton': 'monoton/Monoton-Regular.ttf', 'abril': 'abrilfatface/AbrilFatface-Regular.ttf',
}


def fonts():
    import urllib.parse
    for k, f in {**FONTS, **MORE_FONTS}.items():
        out = f'{SRC}/fonts/{k}.ttf'
        if os.path.exists(out): continue
        for lic in ('ofl', 'apache'):
            try: more.fetch(f'https://raw.githubusercontent.com/google/fonts/main/{lic}/{urllib.parse.quote(f)}', out); break
            except Exception: pass


def F(k, sz, wght=None):
    if not os.path.exists(f'{SRC}/fonts/{k}.ttf'): fonts()
    f = ImageFont.truetype(f'{SRC}/fonts/{k}.ttf', max(4, int(sz)))
    if wght:
        try:
            ax = f.get_variation_axes(); f.set_variation_by_axes([wght if a.get('name') in (b'Weight', 'Weight') else a['default'] for a in ax])
        except Exception: pass
    return f


def say(d, xy, t, k='anton', sz=60, fill='white', w=None, anchor='mm', wght=None, track=0, **kw):
    """Text fitted to width w, optionally letter-spaced."""
    f = F(k, sz, wght)
    width = lambda f: d.textlength(t, font=f) + track * f.size * (len(t) - 1)
    if w and width(f) > w: f = F(k, sz * w / width(f), wght)
    if not track:
        d.text(xy, t, font=f, fill=fill, anchor=anchor, **kw); return f
    x = xy[0] - width(f) / 2
    for ch in t:
        d.text((x, xy[1]), ch, font=f, fill=fill, anchor='l' + anchor[1], **kw); x += d.textlength(ch, font=f) + track * f.size
    return f


def gen(name, size=None):
    """A painted source picture."""
    for e in ('webp', 'jpg', 'png'):
        p = f'{GEN}/{name}.{e}'
        if os.path.exists(p):
            im = Image.open(p).convert('RGB')
            return im.resize(size, Image.LANCZOS) if size else im
    raise FileNotFoundError(f'{name}: set NORTH_SRC to the folder of painted sources')


_fetch = more.fetch


def _retry(url, path):
    import time
    for i in range(5):
        try: return _fetch(url, path)
        except Exception:
            if i == 4: raise
            time.sleep(1 + i * 2)


more.fetch = _retry


def ph(asset, S=1024, rep=1):
    """A Poly Haven scan in the layout paintkit.scan reads."""
    d = f'{SRC}/ph/{asset}'
    if not os.path.exists(d + '/ok'):
        f = json.load(open(more.fetch(f'https://api.polyhaven.com/files/{asset}', d + '/files.json')))
        get = lambda k, n: more.fetch(f[k]['1k']['jpg']['url'], f'{d}/{n}.jpg')
        get(next(k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f), 'diff'); get('nor_gl', 'nor')
        if 'arm' in f: get('arm', 'arm')
        else:
            r = arr(Image.open(get('Rough', 'rough')).convert('L')); a = arr(Image.open(get('AO', 'ao')).convert('L')) if 'AO' in f else np.ones_like(r)
            im8(np.dstack([a, r, r * 0])).save(d + '/arm.jpg', quality=95)
        if 'Displacement' in f: get('Displacement', 'disp')
        else: Image.open(d + '/diff.jpg').convert('L').save(d + '/disp.jpg')
        open(d + '/ok', 'w').close()
    return scan(asset, S, rep)


def _capped(a, name, q, kb=None):
    im = im8(a); p = f'{TEX}/{name}.webp'
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5)
        if not kb or b.tell() <= kb * 1000 or q <= 36: break
        q -= 8
    open(p, 'wb').write(b.getvalue())


def _size(a, n):
    h, w = a.shape[:2]; k = min(1, n / max(h, w))
    return a if k == 1 else arr(im8(a), (max(4, round(w * k)), max(4, round(h * k))))


def emit(name, col, tile=1.0, kind='paint', h=None, rough=.7, nor=None, k=2.0, ao=None, metal=None, size=1024, nsize=512, hsize=None, kb=None, q=78, **opts):
    """Writes a surface through more.py, holding its maps to a budget in kilobytes."""
    col = np.clip(np.asarray(col, np.float32), 0, 1); S = col.shape[:2]
    full = lambda a: np.broadcast_to(np.asarray(a, np.float32), S).astype(np.float32)
    if h is None: h = span(ndimage.gaussian_filter(lum(col[..., :3]), 1.5))
    h = np.clip(full(h), 0, 1); rough = np.clip(full(rough), .04, 1)
    if nor is None: nor = normal_from(h, k * max(S) / 512)
    occ = cavity(h) if ao is None else np.clip(full(ao), 0, 1)
    mt = np.clip(.5 + .22 * z(blur(h, max(S) / 120) - blur(h, max(S) / 20)), 0, 1) if metal is None else full(metal)
    if metal is not None: opts.setdefault('metalMap', 1)
    more.surface('north', name, col[:8, :8], tile, kind, **opts)
    c = _size(col, size)
    _capped(c, name, q, kb)
    _capped(np.concatenate([_size(nor, nsize)[..., :2], _size(rough, nsize)[..., None]], -1), name + '_n', 80, kb and kb * .4)
    hs = hsize or nsize
    _capped(np.stack([_size(h, hs), _size(occ, hs), _size(mt, hs)], -1), name + '_h', 78, kb and kb * .3)
    T = more.table('north'); T[name]['avg'] = [round(float(v), 3) for v in c[..., :3].reshape(-1, 3).mean(0) ** 2.2]; more._write('north', T)
    report(name)


def lit(name, col, emit_=1.0, size=2048, kb=None, q=78, **opts):
    """A self-lit picture."""
    more.surface('north', name, np.asarray(col)[:8, :8, :3], 0, lit=emit_)
    _capped(_size(np.asarray(col, np.float32), size), name, q, kb)
    if opts:
        T = more.table('north'); T[name].update(opts); more._write('north', T)
    report(name)


def alias(name, of, **opts):
    """Another surface sharing the maps of one already made."""
    T = more.table('north'); T[name] = {**T[of], **opts}; more._write('north', T)


def glow(name, of, emit_=.8):
    """The same pictures, lit from behind."""
    T = more.table('north'); T[name] = dict(tex=T[of]['tex'], tile=0, emit=emit_, lit=1); more._write('north', T)


def report(name):
    n = sum(os.path.getsize(f'{TEX}/{name}{s}.webp') for s in ('', '_n', '_h') if os.path.exists(f'{TEX}/{name}{s}.webp'))
    print(f'{name}: {n // 1000} K', flush=True)


def seamless(a, band=.12, axes=(0, 1)):
    """Cross-fades opposite edges so that a picture repeats."""
    a = a.copy()
    for ax in axes:
        a = np.moveaxis(a, ax, 0); n = a.shape[0]; b = int(n * band)
        t = ss(0, 1, np.linspace(0, 1, b)).reshape((b,) + (1,) * (a.ndim - 1))
        out = a[:n - b].copy(); out[:b] = a[n - b:] * (1 - t) + a[:b] * t
        a = np.moveaxis(out, 0, ax)
    return a


def per(I, n, seed, lo=0., hi=1.): return np.random.default_rng(seed).uniform(lo, hi, n).astype(np.float32)[I]
def tone(c, d, k=.1): return C(c) * (1 + np.clip(d, -3, 3)[..., None] * k)
def grade(a, gain=1., sat=1., tint=(1, 1, 1)):
    L = lum(a)[..., None]; return np.clip((L + (a - L) * sat) * gain * np.array(tint, np.float32), 0, 1)
def nz(shape, f, seed=0, o=4, fy=None):
    """Noise of any shape."""
    S = max(shape[:2]); return noise(S, f, seed, o, fy)[:shape[0], :shape[1]]


def key(a, lo=.12, hi=.3):
    """Cuts a figure out of a green screen. Returns colour without spill and alpha."""
    g = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    al = 1 - ss(lo, hi, g)
    c = a.copy(); c[..., 1] = np.minimum(a[..., 1], np.maximum(a[..., 0], a[..., 2]) * 1.02 + .01)
    return c, al


def bleed(c, al):
    """Spreads colour outward under the transparent parts so that edges stay clean when filtered."""
    idx = ndimage.distance_transform_edt(al < .5, return_distances=False, return_indices=True)
    return c[idx[0], idx[1]]


def run(table):
    for k in (sys.argv[1:] or table): table[k]()


def keep(name, d):
    json.dump(d, open(os.path.join(HERE, name + '.json'), 'w'), separators=(',', ':'))


class Sheet:
    """Paints the cells of an atlas.Atlas. Each cell carries colour, height, roughness and metalness."""
    def __init__(s, A, bg=.2):
        s.A = A; s.col = np.full((A.H, A.W, 3), bg, np.float32); s.h = np.full((A.H, A.W), .5, np.float32)
        s.rough = np.full((A.H, A.W), .6, np.float32); s.metal = np.zeros((A.H, A.W), np.float32); s.ao = np.ones((A.H, A.W), np.float32)

    def put(s, k, col, h=None, rough=None, metal=None, ao=None, pad=2):
        x, y, w, hh = s.A.box[k]
        fit = lambda a: arr(a.convert('RGB') if a.mode != 'L' else a, (w, hh)) if isinstance(a, Image.Image) else (a if np.ndim(a) == 0 or a.shape[:2] == (hh, w) else arr(im8(a), (w, hh)))
        def lay(dst, a):
            a = fit(a); a = np.broadcast_to(np.asarray(a, np.float32), (hh, w) + dst.shape[2:])
            x0, y0, x1, y1 = max(0, x - pad), max(0, y - pad), min(s.A.W, x + w + pad), min(s.A.H, y + hh + pad)
            P = ((y - y0, y1 - y - hh), (x - x0, x1 - x - w)) + (((0, 0),) if dst.ndim == 3 else ())
            dst[y0:y1, x0:x1] = np.pad(a, P, mode='edge')
        lay(s.col, col)
        for dst, a in ((s.h, h), (s.rough, rough), (s.metal, metal), (s.ao, ao)):
            if a is not None: lay(dst, a)

    def emit(s, kind='label', **kw):
        kw.setdefault('size', max(s.A.W, s.A.H)); kw.setdefault('nsize', 1024); kw.setdefault('hsize', 512)
        emit(s.A.name, s.col, 0, kind, s.h, s.rough, ao=s.ao, metal=s.metal, **kw)


def canvas(w, h, bg='#808080', k=2):
    im = Image.new('RGB', (w * k, h * k), bg); return im, ImageDraw.Draw(im)


def mask(w, h, fn, k=2):
    """A float mask drawn by fn(draw, W, H) in white."""
    im = Image.new('L', (w * k, h * k), 0); fn(ImageDraw.Draw(im), w * k, h * k); return arr(im, (w, h))


def age(a, seed=0, k=.5):
    """Weather and handling over a painted cell."""
    n = nz(a.shape, 6, seed, 4); f = nz(a.shape, 40, seed + 1, 2); st = nz(a.shape, 30, seed + 2, 2, 2)
    d = (ss(.45, 1, n) * .25 + ss(.6, 1, st) * .08) * k
    return np.clip(a * (1 - d[..., None]) * (1 + (f[..., None] - .5) * .08 * k) + d[..., None] * np.array([.03, .025, .02]), 0, 1)


def cutout(al, rows=56, tol=.012):
    """Turns a silhouette into strips [(y0, y1, [(l0, r0, l1, r1), ...])] in 0..1, so that a figure can stand as geometry."""
    H, W = al.shape; m = al > .5
    def runs(r):
        e = np.diff(np.r_[0, r.astype(np.int8), 0]); a, b = np.where(e == 1)[0], np.where(e == -1)[0]
        return [(i / W, j / W) for i, j in zip(a, b) if j - i > 1]
    ys = np.linspace(0, H - 1, rows + 1).astype(int); out = []
    for y0, y1 in zip(ys, ys[1:]):
        A, B = runs(m[y0]), runs(m[y1]); M = runs(m[(y0 + y1) // 2])
        if len(A) == len(B) == len(M): out.append([y0 / H, y1 / H, [[*a, *b] for a, b in zip(A, B)]])
        elif M: out.append([y0 / H, y1 / H, [[*a, *a] for a in M]])
    return [[round(a, 4), round(b, 4), [[round(float(v), 3) for v in q] for q in Q]] for a, b, Q in out if Q]


def preview(a, name):
    if os.environ.get('PREVIEW'): im8(a[..., :3] if a.ndim == 3 else a).convert('RGB').save(f"{os.environ['PREVIEW']}/{name}.jpg", quality=85)
