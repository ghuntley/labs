"""Tools for painting the surfaces and picture sheets of the southern acts.
Sources are CC0 scans from Poly Haven and ambientCG, public-domain artworks, generated photographs and open-licence typefaces,
fetched into $TS_SRC on first use. Generated photographs are kept in $TS_GEN."""
import os, sys, json, math, random, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import more
from paintkit import C, rgb, lum, z, blur, ss, mix, span, fill, im8, arr, noise, grain, uv, cells, normal_from, addn, cavity, warp, courses, Tile
from sources import FONTS

SRC = os.environ.get('TS_SRC', '/tmp/ts/src')
USED = os.path.join(HERE, 'used.json')


def credit(kind, asset):
    U = json.load(open(USED)) if os.path.exists(USED) else {}
    L = U.setdefault(kind, [])
    if asset not in L: L.append(asset); L.sort(); json.dump(U, open(USED, 'w'), indent=1)


# ------------------------------------------------------------ scans
def ph_files(asset):
    d = f'{SRC}/more/{asset}'
    return d, json.load(open(more.fetch(f'https://api.polyhaven.com/files/{asset}', d + '/files.json')))


def acg_files(asset):
    """ambientCG (CC0) maps, unpacked."""
    import zipfile, glob
    d = f'{SRC}/acg/{asset}'
    if not os.path.isdir(d):
        z_ = more.fetch(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip', d + '.zip'); zipfile.ZipFile(z_).extractall(d); os.remove(d + '.zip')
    return {os.path.basename(f).rsplit('_', 1)[1].split('.')[0]: f for f in glob.glob(d + '/*.jpg')}


class Scan:
    def __init__(s, asset, S=1024, rep=1, rot=0):
        def load(p, mode='RGB'):
            if not p: return None
            a = arr(Image.open(p).convert(mode), S // rep)
            return np.tile(a, (rep, rep, 1) if a.ndim == 3 else (rep, rep)) if rep > 1 else a
        if asset[0].isupper() and '_' not in asset:
            credit('ambientcg', asset); f = acg_files(asset)
            s.col = load(f.get('Color')); s.nor = load(f.get('NormalGL')); h = load(f.get('Displacement'), 'L')
            one = np.ones((S, S), np.float32)
            g = lambda k, dflt: load(f[k], 'L') if k in f else one * dflt
            arm = np.dstack([g('AmbientOcclusion', 1), g('Roughness', .7), g('Metalness', 0)])
        else:
            credit('textures', asset)
            d, f = ph_files(asset)
            def get(k, mode='RGB'):
                if k not in f or 'jpg' not in f[k].get('1k', {}): return None
                return load(more.fetch(f[k]['1k']['jpg']['url'], f'{d}/{k}_1k.jpg'), mode)
            k = next((k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f), None) or next(k for k in f if 'col' in k.lower() or 'diff' in k.lower())
            s.col = get(k); s.nor = get('nor_gl'); arm = get('arm'); h = get('Displacement', 'L')
            if arm is None:
                r = get('Rough', 'L'); arm = np.dstack([np.ones((S, S), np.float32), r if r is not None else np.full((S, S), .7, np.float32), np.zeros((S, S), np.float32)])
        s.ao, s.rough, s.metal = arm[..., 0], arm[..., 1], arm[..., 2]
        s.h = span(h) if h is not None else span(lum(s.col))
        if rot:
            for n in ('col', 'nor', 'ao', 'rough', 'metal', 'h'): setattr(s, n, np.rot90(getattr(s, n), rot).copy())
            n = s.nor[..., :2] * 2 - 1
            for _ in range(rot % 4): n = np.stack([-n[..., 1], n[..., 0]], -1)
            s.nor[..., :2] = n * .5 + .5
        s.L = lum(s.col)

    def det(s, k=10): return z(s.L - blur(s.L, s.L.shape[0] / k))
    def hdet(s, k=10): return z(s.h - blur(s.h, s.h.shape[0] / k))
    def tint(s, c, k=1., keep=0.):
        """The scan recoloured to average c, keeping its grain."""
        g = s.L / max(float(s.L.mean()), 1e-3); g = 1 + (g - 1) * k
        o = C(c) * g[..., None]
        if keep: o = mix(o, s.col / np.maximum(s.col.reshape(-1, 3).mean(0), 1e-3) * C(c), keep)
        return np.clip(o, 0, 1)


_sc = {}
def scan(asset, S=1024, rep=1, rot=0):
    key = (asset, S, rep, rot)
    if key not in _sc: _sc[key] = Scan(asset, S, rep, rot)
    return _sc[key]


def surf(name, col, tile, kind, rough=.7, h=None, n=None, ao=None, metal=None, bump=2., **o):
    o.setdefault('q', 78)
    return more.surface('south', name, col, tile, kind, rough=rough, normal=n, height=h, ao=ao, metal=metal, bumpk=bump, **o)


def slim(name, q=60, flat=True):
    """Squeezes the relief maps of a surface whose fine grain costs more than it shows."""
    for k in ('_n', '_h'):
        p = f'{more.GAME}/assets/tex/{name}{k}.webp'; a = arr(Image.open(p).convert('RGB')).copy()
        if k == '_h' and flat: a[..., 2] = .5
        more._save(a, name + k, q)


def alias(name, of, **o):
    """Another surface wearing the maps of `of` with different settings."""
    T = more.table('south'); T[name] = {**T[of], **o}; more._write('south', T); return name


def backlit(name, col, emit=1.5, size=1024, q=80): return more.surface('south', name, col, 0, lit=emit, size=size, q=q)


def resize(a, w, h=None):
    h = h or w
    if a.shape[0] == h and a.shape[1] == w: return a
    return arr(im8(a), (w, h))


def nz(w, h, f, seed=0, o=4, fy=None):
    """Noise of any shape (does not wrap unless square)."""
    S = max(w, h); return noise(S, f, seed, o, fy)[:h, :w]


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); return (x + .5) / w, (y + .5) / h


# ------------------------------------------------------------ type
MORE_FONTS = {'sans': 'oswald/Oswald[wght].ttf', 'serif': 'oldstandardtt/OldStandard-Regular.ttf', 'serifb': 'oldstandardtt/OldStandard-Bold.ttf', 'type': 'courierprime/CourierPrime-Regular.ttf',
              'typeb': 'courierprime/CourierPrime-Bold.ttf', 'body': 'ptserif/PT_Serif-Web-Regular.ttf', 'bodyb': 'ptserif/PT_Serif-Web-Bold.ttf', 'bodyi': 'ptserif/PT_Serif-Web-Italic.ttf',
              'cond': 'barlowcondensed/BarlowCondensed-SemiBold.ttf', 'condb': 'barlowcondensed/BarlowCondensed-Bold.ttf', 'grot': 'barlow/Barlow-Medium.ttf', 'grotb': 'barlow/Barlow-Bold.ttf',
              'script': 'greatvibes/GreatVibes-Regular.ttf', 'pen': 'homemadeapple/HomemadeApple-Regular.ttf', 'chalk': 'cabinsketch/CabinSketch-Bold.ttf', 'black': 'unifrakturmaguntia/UnifrakturMaguntia-Book.ttf',
              'lcd': 'vt323/VT323-Regular.ttf', 'fat': 'ultra/Ultra-Regular.ttf', 'cinzel': 'cinzel/Cinzel[wght].ttf', 'lobster': 'lobster/Lobster-Regular.ttf', 'stencil': 'stardosstencil/StardosStencil-Bold.ttf',
              'caveat': 'caveat/Caveat[wght].ttf', 'slab': 'robotoslab/RobotoSlab[wght].ttf'}
_f = {}
def font(k, sz):
    key = (k, max(4, int(sz)))
    if key not in _f:
        p = f'{SRC}/fonts/{k}.ttf'
        if not os.path.exists(p):
            rel = (FONTS.get(k) or MORE_FONTS[k]).replace('[', '%5B').replace(']', '%5D')
            for lic in ('ofl', 'apache'):
                try: more.fetch(f'https://raw.githubusercontent.com/google/fonts/main/{lic}/{rel}', p); break
                except Exception: pass
            else: raise RuntimeError('no font ' + k)
        _f[key] = ImageFont.truetype(p, key[1])
    return _f[key]


class Pad:
    """A supersampled drawing surface addressed in its final pixels."""
    def __init__(s, w, h, bg='#ffffff', k=2, mode='RGB'):
        s.w, s.h, s.k = w, h, k; s.im = Image.new(mode, (w * k, h * k), bg); s.d = ImageDraw.Draw(s.im, 'RGBA' if mode == 'RGB' else None)
    def _b(s, b): return [v * s.k for v in b]
    def _p(s, P): return [(x * s.k, y * s.k) for x, y in P]
    def rect(s, x0, y0, x1, y1, c=None, o=None, w=1, r=0):
        b = s._b((x0, y0, x1, y1))
        if r: s.d.rounded_rectangle(b, r * s.k, fill=c, outline=o, width=max(1, int(w * s.k)))
        else: s.d.rectangle(b, fill=c, outline=o, width=max(1, int(w * s.k)))
    def ell(s, x, y, rx, ry=None, c=None, o=None, w=1):
        ry = rx if ry is None else ry; s.d.ellipse(s._b((x - rx, y - ry, x + rx, y + ry)), fill=c, outline=o, width=max(1, int(w * s.k)))
    def poly(s, P, c=None, o=None, w=1): s.d.polygon(s._p(P), fill=c, outline=o, width=max(1, int(w * s.k)))
    def line(s, P, c, w=1): s.d.line(s._p(P), fill=c, width=max(1, int(w * s.k)), joint='curve')
    def arc(s, x, y, r, a0, a1, c, w=1): s.d.arc(s._b((x - r, y - r, x + r, y + r)), a0, a1, fill=c, width=max(1, int(w * s.k)))
    def pie(s, x, y, r, a0, a1, c): s.d.pieslice(s._b((x - r, y - r, x + r, y + r)), a0, a1, fill=c)
    def text(s, x, y, t, f='grot', sz=20, c='#000000', w=None, a='mm', **kw):
        F = font(f, sz * s.k)
        if w:
            tw = s.d.textlength(t, font=F)
            if tw > w * s.k: F = font(f, sz * s.k * w * s.k / tw)
        if 'stroke_width' in kw: kw['stroke_width'] = int(kw['stroke_width'] * s.k)
        s.d.text((x * s.k, y * s.k), t, font=F, fill=c, anchor=a, **kw); return F
    def para(s, x, y, t, f='body', sz=12, c='#222222', w=200, lead=1.3, a='la'):
        F = font(f, sz * s.k); line = ''
        for word in t.split():
            if word == '|': s.d.text((x * s.k, y * s.k), line, font=F, fill=c, anchor=a); y += sz * lead; line = ''; continue
            tr = (line + ' ' + word).strip()
            if s.d.textlength(tr, font=F) > w * s.k and line: s.d.text((x * s.k, y * s.k), line, font=F, fill=c, anchor=a); y += sz * lead; line = word
            else: line = tr
        if line: s.d.text((x * s.k, y * s.k), line, font=F, fill=c, anchor=a); y += sz * lead
        return y
    def greek(s, x0, y0, x1, y1, c='#555555', lead=6, seed=0, th=None):
        """Lines of type too small to read."""
        r = random.Random(seed); y = y0; th = th or max(1, lead * .45)
        while y < y1 - th:
            x = x0; end = x1 if r.random() > .15 else x0 + (x1 - x0) * r.uniform(.3, .8)
            while x < end:
                l = r.uniform(lead * 1.2, lead * 5); s.rect(x, y, min(end, x + l), y + th, c); x += l + lead * .6
            y += lead
    def grad(s, x0, y0, x1, y1, c0, c1, horiz=False):
        n = int((x1 - x0 if horiz else y1 - y0) * s.k); a, b = C(c0), C(c1)
        for i in range(n):
            c = rgb(a + (b - a) * i / max(1, n - 1))
            if horiz: X = x0 * s.k + i; s.d.line([(X, y0 * s.k), (X, y1 * s.k)], fill=c)
            else: Y = y0 * s.k + i; s.d.line([(x0 * s.k, Y), (x1 * s.k, Y)], fill=c)
    def paste(s, im, x, y, w=None, h=None):
        im = im if isinstance(im, Image.Image) else im8(im)
        if w: im = im.resize((int(w * s.k), int(h * s.k)), Image.LANCZOS)
        s.im.paste(im, (int(x * s.k), int(y * s.k)), im if im.mode == 'RGBA' else None)
    def done(s): return s.im.resize((s.w, s.h), Image.LANCZOS)
    def arr(s): return arr(s.done())


def aged(a, k=.5, seed=0, fold=False, yellow=.3):
    """Wear on printed paper: mottling, yellowing, creases and rubbed edges."""
    h, w = a.shape[:2]; x, y = grid(w, h); n = nz(w, h, 4, seed); g = np.random.default_rng(seed).normal(0, 1, (h, w)).astype(np.float32)
    e = np.minimum(np.minimum(x, 1 - x) * w, np.minimum(y, 1 - y) * h) / max(w, h)
    d = (ss(.45, 1, n) * .25 + (1 - ss(0, .06, e + (n - .5) * .04)) * .35) * k
    o = a[..., :3] * (1 - d[..., None]) * (1 + g[..., None] * .025 * k)
    o = o * (1 - yellow * k * np.array([0, .06, .22], np.float32) * 2)
    if fold:
        for c, ax in ((x, 0), (y, 1)):
            f = np.exp(-((c - .5) / .006) ** 2); f2 = np.exp(-((c - .508) / .008) ** 2)
            o = o * (1 - f[..., None] * .18 * k) + f2[..., None] * .06 * k
    return np.clip(o, 0, 1)


# ------------------------------------------------------------ sheets of pictures
SHEETS = os.path.join(HERE, 'sheets.json')


class Sheet:
    """Packs pictures into one atlas and remembers where each went (sheets.json, read by _south_art)."""
    def __init__(s, name, S=2048, H=None, pad=6):
        s.name, s.W, s.H, s.pad = name, S, H or S, pad; s.items = {}
    def add(s, key, im, rough=.6, h=None, metal=0.):
        im = arr(im) if isinstance(im, Image.Image) else np.asarray(im, np.float32)
        s.items[key] = (im, rough, h, metal); return s
    def pack(s):
        """Skyline packing, tallest first."""
        order = sorted(s.items, key=lambda k: (-s.items[k][0].shape[0], -s.items[k][0].shape[1], k)); s.at = {}
        sky = np.zeros(s.W, int)
        for k in order:
            h, w = s.items[k][0].shape[:2]; w2, h2 = w + 2 * s.pad, h + 2 * s.pad
            best = None
            for x in sorted({0, *[v[0] + v[2] + s.pad for v in s.at.values()]}):
                if x + w2 > s.W: continue
                y = int(sky[x:x + w2].max())
                if best is None or y < best[1]: best = (x, y)
            if best is None or best[1] + h2 > s.H: raise RuntimeError(f'{s.name} is full at {k}')
            x, y = best; sky[x:x + w2] = y + h2; s.at[k] = (x + s.pad, y + s.pad, w, h)
        s.used = sky.max() / s.H
    def _lay(s, f, ch, bg=0.):
        o = np.full((s.H, s.W, ch) if ch else (s.H, s.W), bg, np.float32)
        for k, (x, y, w, h) in s.at.items():
            a = f(s.items[k], w, h); a = np.broadcast_to(np.asarray(a, np.float32), (h, w, ch) if ch else (h, w))
            p = s.pad; o[y - p:y + h + p, x - p:x + w + p] = np.pad(a, ((p, p), (p, p)) + (((0, 0),) if ch else ()), mode='edge')
        return o
    def save(s, kind='label', lit=None, nsize=512, q=80, **o):
        s.pack(); ch = next(iter(s.items.values()))[0].shape[2]
        col = s._lay(lambda it, w, h: it[0], ch)
        if lit: backlit(s.name, col[..., :3], lit, max(s.W, s.H), q)
        else:
            metal = any(np.max(it[3]) > 0 for it in s.items.values())
            hgt = s._lay(lambda it, w, h: .5 if it[2] is None else it[2], 0, .5)
            surf(s.name, col, 0, kind, rough=s._lay(lambda it, w, h: it[1], 0, .6), h=hgt, ao=np.ones((8, 8), np.float32),
                 metal=s._lay(lambda it, w, h: it[3], 0) if metal else 0. if kind != 'decal' else None, size=max(s.W, s.H), nsize=nsize, q=q, atlas=1, **o)
        A = json.load(open(SHEETS)) if os.path.exists(SHEETS) else {}
        for k in [k for k, v in A.items() if v[0] == s.name]: del A[k]
        for k, (x, y, w, h) in s.at.items():
            e = 1.5; A[k] = [s.name, round((x + e) / s.W, 5), round(1 - (y + h - e) / s.H, 5), round((x + w - e) / s.W, 5), round(1 - (y + e) / s.H, 5), round(w / h, 4)]
        json.dump(A, open(SHEETS, 'w'), indent=0, sort_keys=True)
        print(f'{s.name}: {len(s.at)} pictures, {s.used:.0%} full')
        return col


# ------------------------------------------------------------ public-domain pictures (Art Institute of Chicago, CC0)
ART = {
    'calton': (199768, '55695608-1e3a-6bfb-b950-acea921eb780', 'G. W. Wilson, Edinburgh, from the Calton Hill'),
    'castle': (198464, '6209c052-b78c-94a1-16fa-d1c74a299485', 'Archibald Burns, Edinburgh Castle (1867)'),
    'holyrood': (198463, '94fdd4ac-65c4-26e0-f403-313840f621cb', 'Archibald Burns, Door of Holyrood Abbey (1867)'),
    'arms': (59532, '2304d8a3-c670-8236-e9c8-98651b72270a', 'George Baxter, Prospectus with Royal Arms (1840)'),
    'nave': (198462, '2eabe22c-0dea-f413-320b-931351a4ff3f', 'Archibald Burns, Glasgow Cathedral (1867)'),
}


def aic(k, px=843):
    import subprocess
    i, img, title = ART[k]; p = f'{SRC}/aic/{k}.jpg'
    if not os.path.exists(p):
        os.makedirs(f'{SRC}/aic', exist_ok=True)
        subprocess.run(['curl', '-sSfL', '-A', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36', '-H', 'AIC-User-Agent: trainspotting-asset-build',
                        '-o', p, f'https://www.artic.edu/iiif/2/{img}/full/{px},/0/default.jpg'], check=True)
    credit('art', f'{title}, Art Institute of Chicago {i}')
    return Image.open(p).convert('RGB')


def crop(im, w, h, inset=.04, cx=.5, cy=.5):
    """Crops a picture to fill w x h."""
    W, H = im.size; a = w / h; iw, ih = W * (1 - 2 * inset), H * (1 - 2 * inset)
    cw, ch = (iw, iw / a) if iw / ih < a else (ih * a, ih)
    x0 = W * inset + (iw - cw) * cx; y0 = H * inset + (ih - ch) * cy
    return arr(im.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((w, h), Image.LANCZOS))


def mono(a, lo=.06, hi=.92, tint=(1, 1, 1)):
    return np.clip((lo + (hi - lo) * span(lum(a), 1, 99))[..., None] * np.array(tint, np.float32), 0, 1)


def stereo(k, w, h, box=(.1, .08, .48, .92), **kw):
    """One half of a stereograph card."""
    im = aic(k); W, H = im.size
    return crop(im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H))), w, h, 0, **kw)


def scanned(name, asset, tile, kind, c=None, k=1., keep=0., gain=1., sat=1., rough=None, S=1024, rep=1, rot=0, nsize=512, **o):
    """A surface straight from a scan, optionally recoloured to average c. rough: (mean, spread) remaps roughness."""
    sc = scan(asset, S, rep, rot)
    col = sc.tint(c, k, keep) if c else sc.col
    if sat != 1: L = lum(col)[..., None]; col = L + (col - L) * sat
    col = np.clip(col * gain, 0, 1)
    r = sc.rough if rough is None else np.clip(rough[0] + (sc.rough - sc.rough.mean()) * rough[1], .05, 1)
    o.setdefault('size', S)
    return surf(name, col, tile, kind, r, sc.h, sc.nor, sc.ao, sc.metal if sc.metal.mean() > .05 else None, nsize=nsize, **o)


# ------------------------------------------------------------ generated photographs, kept outside the repo
GEN = os.environ.get('TS_GEN', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/trainspotting/visual/sources/south')


def gen(k, w=None, h=None):
    credit('generated', k)
    return arr(Image.open(f'{GEN}/{k}.webp').convert('RGB'), (w, h or w) if w else None)


def flatten(a, k=4):
    """Takes broad shading out of a photograph."""
    S = max(a.shape[:2]); L = lum(a); b = ndimage.gaussian_filter(L, S / k, mode='reflect')
    return np.clip(a * (L.mean() / np.maximum(b, .02))[..., None], 0, 1)


def tileable(a, band=.2):
    """Makes a picture wrap by cross-fading it with a half-shifted copy."""
    h, w = a.shape[:2]; x, y = grid(w, h)
    m = ss(0, band, np.minimum(x, 1 - x)) * ss(0, band, np.minimum(y, 1 - y))
    b = np.roll(a, (h // 2, w // 2), (0, 1))
    if a.ndim == 3: m = m[..., None]
    return a * m + b * (1 - m)


def periodic(a, S=1024, lo=.4, band=.06):
    """Crops a patterned photograph to a whole number of repeats and hides the seam."""
    L = lum(a); L = L - ndimage.gaussian_filter(L, 20)
    def period(M):
        n = M.shape[1]; F = np.fft.rfft(M - M.mean(), n * 2, axis=1); c = np.fft.irfft(F * np.conj(F), axis=1)[:, :n].sum(0)
        c = c / np.maximum(n - np.arange(n), 1); i0, i1 = int(n * lo), int(n * .94)
        return i0 + int(np.argmax(c[i0:i1]))
    px, py = period(L), period(L.T)
    def fold(M, p):
        b = max(4, int(p * band)); b = min(b, M.shape[1] - p); o = M[:, :p].copy(); t = np.linspace(0, 1, b)[None, :, None]
        o[:, :b] = M[:, p:p + b] * (1 - t) + M[:, :b] * t; return o
    o = fold(a, px); o = fold(o.transpose(1, 0, 2), py).transpose(1, 0, 2)
    return resize(np.ascontiguousarray(o), S, S), px / py


# ------------------------------------------------------------ hand-drawn marks
_ST = {  # single-stroke capitals in a 0..1 box, y down
    'A': [[(0, 1), (.5, 0), (1, 1)], [(.2, .62), (.8, .62)]], 'B': [[(0, 1), (0, 0), (.7, 0), (.9, .25), (.6, .48), (0, .48)], [(.6, .48), (1, .72), (.75, 1), (0, 1)]],
    'C': [[(1, .15), (.6, 0), (.2, .1), (0, .5), (.2, .9), (.6, 1), (1, .85)]], 'D': [[(0, 0), (0, 1), (.5, 1), (.95, .7), (.95, .3), (.5, 0), (0, 0)]],
    'E': [[(.9, 0), (0, 0), (0, 1), (.9, 1)], [(0, .5), (.7, .5)]], 'F': [[(.9, 0), (0, 0), (0, 1)], [(0, .5), (.7, .5)]],
    'G': [[(1, .15), (.6, 0), (.2, .1), (0, .5), (.2, .9), (.6, 1), (1, .85), (1, .55), (.55, .55)]], 'H': [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, .5), (1, .5)]],
    'I': [[(.5, 0), (.5, 1)]], 'J': [[(.8, 0), (.8, .8), (.5, 1), (.1, .8)]], 'K': [[(0, 0), (0, 1)], [(.95, 0), (0, .55)], [(.3, .4), (1, 1)]],
    'L': [[(0, 0), (0, 1), (.85, 1)]], 'M': [[(0, 1), (.05, 0), (.5, .65), (.95, 0), (1, 1)]], 'N': [[(0, 1), (0, 0), (1, 1), (1, 0)]],
    'O': [[(.5, 0), (.1, .15), (0, .5), (.1, .85), (.5, 1), (.9, .85), (1, .5), (.9, .15), (.45, .02)]], 'P': [[(0, 1), (0, 0), (.7, 0), (.95, .25), (.7, .52), (0, .52)]],
    'Q': [[(.5, 0), (.1, .15), (0, .5), (.1, .85), (.5, 1), (.9, .85), (1, .5), (.9, .15), (.45, .02)], [(.6, .7), (1.05, 1.05)]],
    'R': [[(0, 1), (0, 0), (.7, 0), (.95, .25), (.7, .52), (0, .52)], [(.4, .52), (1, 1)]], 'S': [[(.95, .12), (.5, 0), (.1, .15), (.15, .4), (.85, .6), (.9, .85), (.5, 1), (0, .88)]],
    'T': [[(0, 0), (1, 0)], [(.5, 0), (.5, 1)]], 'U': [[(0, 0), (0, .75), (.25, 1), (.75, 1), (1, .75), (1, 0)]], 'V': [[(0, 0), (.5, 1), (1, 0)]],
    'W': [[(0, 0), (.25, 1), (.5, .3), (.75, 1), (1, 0)]], 'X': [[(0, 0), (1, 1)], [(1, 0), (0, 1)]], 'Y': [[(0, 0), (.5, .5), (1, 0)], [(.5, .5), (.5, 1)]],
    'Z': [[(0, 0), (1, 0), (0, 1), (1, 1)]], '0': [[(.5, 0), (.1, .2), (.1, .8), (.5, 1), (.9, .8), (.9, .2), (.5, 0)]], '1': [[(.25, .2), (.55, 0), (.55, 1)]],
    '2': [[(.05, .2), (.5, 0), (.9, .25), (0, 1), (1, 1)]], '3': [[(.05, .05), (.9, .05), (.4, .42), (.95, .7), (.5, 1), (0, .85)]], '4': [[(.75, 1), (.75, 0), (0, .7), (1, .7)]],
    '5': [[(.9, 0), (.15, 0), (.1, .45), (.6, .4), (.95, .7), (.5, 1), (0, .88)]], '6': [[(.8, 0), (.3, .3), (.05, .7), (.45, 1), (.9, .75), (.6, .45), (.1, .6)]],
    '7': [[(0, 0), (1, 0), (.35, 1)]], '8': [[(.5, .48), (.1, .25), (.5, 0), (.9, .25), (.5, .48), (.05, .75), (.5, 1), (.95, .75), (.5, .48)]],
    '9': [[(.9, .4), (.4, .55), (.1, .25), (.55, 0), (.95, .3), (.7, .7), (.2, 1)]], '.': [[(.4, .95), (.5, 1)]], '+': [[(.5, .25), (.5, .75)], [(.1, .5), (.9, .5)]],
    '&': [[(1, 1), (.2, .3), (.4, 0), (.65, .2), (.05, .75), (.4, 1), (.95, .55)]], '!': [[(.5, 0), (.5, .7)], [(.5, .95), (.5, 1)]], '-': [[(.1, .5), (.9, .5)]],
}


def scrawl(mask, x, y, text, h, w=6, seed=0, tilt=0., aspect=.55, wob=1., slant=0., gap=1.3, ink=255):
    """Writes shaky capitals into an 'L' image. Returns the strokes drawn."""
    r = random.Random(seed); d = ImageDraw.Draw(mask); ca, sa = math.cos(tilt), math.sin(tilt); cx = 0; out = []
    for ch in text.upper():
        if ch == ' ': cx += h * aspect * .8; continue
        hh = h * r.uniform(1 - .12 * wob, 1 + .12 * wob); ww = hh * aspect * r.uniform(.85, 1.15) * (1.3 if ch in 'MW' else .6 if ch in 'I1.!' else 1)
        oy = r.uniform(-.08, .08) * h * wob; lean = slant + r.uniform(-.08, .08) * wob
        for st in _ST.get(ch, []):
            P = []
            for (u, v) in st:
                u += r.uniform(-.07, .07) * wob; v += r.uniform(-.05, .05) * wob
                px, py = cx + u * ww + (1 - v) * hh * lean, oy + (v - 1) * hh
                P.append((x + px * ca - py * sa, y + px * sa + py * ca))
            out.append(stroke(d, P, w * r.uniform(.85, 1.15), r, wob, ink))
        cx += ww * gap + h * .08
    return out


def stroke(d, P, w, r, wob=1., ink=255):
    """One wavering stroke through points P."""
    P = np.asarray(P, float); Q_ = [P[0]]
    if len(P) > 3:  # round off gentle bends
        R_ = [P[0]]
        for a, b, c in zip(P, P[1:], P[2:]):
            u, v = b - a, c - b; cs = u @ v / max(np.linalg.norm(u) * np.linalg.norm(v), 1e-6)
            if cs > .1: m0, m1 = b - u * .3, b + v * .3; R_ += [(1 - t) ** 2 * m0 + 2 * t * (1 - t) * b + t * t * m1 for t in (0, .33, .66, 1)]
            else: R_.append(b)
        P = np.array(R_ + [P[-1]]); Q_ = [P[0]]
    for a, b in zip(P, P[1:]):
        L = np.linalg.norm(b - a); n = max(2, int(L / 8)); nrm_ = np.array([-(b - a)[1], (b - a)[0]]) / max(L, 1e-6); bow = r.uniform(-.04, .04) * L * wob
        for i in range(1, n + 1): t = i / n; Q_.append(a + (b - a) * t + nrm_ * bow * math.sin(t * math.pi))
    if len(Q_) > 2:  # overshoot the ends a little
        e0, e1 = Q_[0] - Q_[1], Q_[-1] - Q_[-2]; Q_[0] = Q_[0] + e0 * r.uniform(0, 1.2) * wob; Q_[-1] = Q_[-1] + e1 * r.uniform(0, 1.2) * wob
    ph = r.uniform(0, 6)
    for i, (a, b) in enumerate(zip(Q_, Q_[1:])):
        ww = max(1, w * (.85 + .25 * math.sin(i * .3 + ph)))
        d.line([tuple(a), tuple(b)], fill=ink, width=int(round(ww))); d.ellipse([b[0] - ww / 2, b[1] - ww / 2, b[0] + ww / 2, b[1] + ww / 2], fill=ink)
    return Q_


def sprayed(mask, seed=0, drips=.5, soft=2.5):
    """Turns a mask of strokes into aerosol: soft edges, speckle and runs. Returns alpha 0..1."""
    m = arr(mask); r = np.random.default_rng(seed); H, W = m.shape
    core = ndimage.gaussian_filter(m, soft * .5); halo_ = ndimage.gaussian_filter(m, soft * 3)
    a = np.maximum(ss(.25, .7, core), ss(.02, 1, halo_) * .4)
    if drips:
        ys, xs = np.nonzero((m[:-2] > .5) & (m[2:] < .5)); run = np.zeros_like(m)
        for i in r.choice(len(ys), min(len(ys), int(len(ys) / 60 * drips)), replace=False) if len(ys) else []:
            L = int(r.uniform(8, 70) * H / 1024); y0, x0 = ys[i], xs[i]; run[y0:y0 + L, x0:x0 + 2] = np.linspace(1, .5, len(run[y0:y0 + L]))[:, None]
            run[min(H - 1, y0 + L):y0 + L + 3, max(0, x0 - 1):x0 + 3] = .8
        a = np.maximum(a, ndimage.gaussian_filter(run, .7) * 1.2)
    return np.clip(a, 0, 1)


def marked(mask, seed=0):
    """Felt pen on a rough wall: broken, streaky coverage."""
    m = arr(mask); H, W = m.shape; S = max(H, W)
    g = noise(S, 40, seed, 2)[:H, :W]; f = noise(S, 6, seed + 1)[:H, :W]
    return np.clip(ndimage.gaussian_filter(m, .8) * (.7 + .4 * g) * (.75 + .4 * f), 0, 1)


def sky(name, asset, W=2048, contrast=1., tint=(1, 1, 1), sat=1., gain=.5, rng=4., q=84):
    """A photographed sky (Poly Haven, CC0) in the renderer's own encoding, for `sky()` in js/acts/fall/look.js."""
    import subprocess
    credit('hdri', asset); d, f = ph_files(asset)
    p = more.fetch(f['hdri']['2k']['hdr']['url'], f'{d}/2k.hdr')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, 1024, 2048); h = np.stack([r, g, b], -1)[:520].copy()
    L = lum(h); lat = (.5 - (np.arange(520) + .5) / 1024) * np.pi; wt = np.cos(lat)[:, None] * np.ones(2048); wt[512:] = 0
    h = np.minimum(h, np.percentile(L[:512], 99.5) * 1.2)
    avg = (h * wt[..., None]).sum((0, 1)) / wt.sum(); h = h * (.5 / lum(avg))
    L = lum(h)[..., None]; h = L + (h - L) * sat
    h = .5 * (np.maximum(h, 1e-4) / .5) ** contrast
    avg = (h * wt[..., None]).sum((0, 1)) / wt.sum(); h = h * (gain / lum(avg)) * np.array(tint, np.float32)
    h[512:] = h[511]
    im = np.sqrt(np.clip(h / rng, 0, 1))
    if W != 2048: im = resize(im, W, W * 520 // 2048)
    more._save(im, name, q)
    return im
