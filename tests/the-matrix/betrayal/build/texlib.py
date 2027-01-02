"""Helpers for the textures each area adds (`areas/<area>_tex.py`). Declare the material with `mats.surf`.

  from texlib import *
  scanned('home_wall', 'beige_wall_001', px=1024, grade=lambda a: neutral(a, 0.75, 1.4, 0.3), rough=(0.7, 0.08))
  write('home_paper', col, h=height, k=2.0, rough=0.7 + 0.1 * n)

Arrays are float 0..1, row 0 at the top. Colour is sRGB. Normals are OpenGL style.
"""
import io, json, math, os, sys, subprocess, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/the-matrix/assets/betrayal/tex'))
CACHE = os.environ.get('PH_CACHE', '/tmp/ph')
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
USED = {}   # output name -> set of (source, id, licence)
LUM = np.array([0.3, 0.59, 0.11], np.float32)
_cur = set()


def fetch(u, o):
    if not os.path.exists(o):
        os.makedirs(os.path.dirname(o), exist_ok=True)
        tmp = f'{o}.{os.getpid()}'
        subprocess.run(['curl', '-sfL', '--retry', '3', '-A', 'matrix-build/1.0', u, '-o', tmp], check=True); os.replace(tmp, o)
    return o


def credit(src, ident, lic='CC0 1.0', url=None):
    """Record a source for the next surface written. src: 'Poly Haven', 'ambientCG' or a free label with `url`."""
    url = url or {'Poly Haven': f'https://polyhaven.com/a/{ident}', 'ambientCG': f'https://ambientcg.com/view?id={ident}'}.get(src, '')
    _cur.add((src, ident, lic, url))


def files(t): return json.load(open(fetch(f'https://api.polyhaven.com/files/{t}', f'{CACHE}/{t}.json')))


def scan(t, m='diff', res='1k'):
    """One map of a Poly Haven texture as a PIL image. m: diff nor rough arm disp ao metal alpha."""
    d = files(t); credit('Poly Haven', t)
    names = {'diff': ['Diffuse', 'diff', 'col_1', 'Color'], 'nor': ['nor_gl'], 'rough': ['Rough', 'rough'], 'arm': ['arm'], 'disp': ['Displacement', 'disp'], 'ao': ['AO'], 'metal': ['Metal'], 'alpha': ['Alpha', 'opacity']}.get(m, [m])
    key = next((n for n in names if n in d), None)
    if key is None and m == 'diff': key = next((n for n in d if 'diff' in n.lower() or n.lower().startswith('col')), None)
    if key is None: raise KeyError(f'{t} has no {m}; it has {sorted(d)}')
    e = d[key][res]; e = e.get('jpg') or e.get('png')
    im = Image.open(fetch(e['url'], f'{CACHE}/{t}_{m}.jpg' if res == '1k' else f'{CACHE}/{t}_{m}_{res}.jpg'))
    return im if im.mode in ('I;16', 'I') else im.convert('RGB')


def has(t, m): return {'disp': 'Displacement', 'arm': 'arm', 'ao': 'AO', 'metal': 'Metal', 'rough': 'Rough'}.get(m, m) in files(t)


def acg(t, m='Color', res='1K-JPG'):
    """One map of an ambientCG material. m: Color NormalGL Roughness Displacement AmbientOcclusion Metalness Opacity."""
    import zipfile, glob
    d = f'{CACHE}/acg/{t}_{res}'
    if not os.path.isdir(d):
        z = fetch(f'https://ambientcg.com/get?file={t}_{res}.zip', f'{CACHE}/acg/{t}_{res}.zip'); zipfile.ZipFile(z).extractall(d)
    credit('ambientCG', t)
    f = glob.glob(f'{d}/*_{m}.*')
    if not f: raise KeyError(f'{t} has no {m}: {os.listdir(d)}')
    return Image.open(f[0]).convert('RGB')


def arr(im, n=512):
    """PIL image to float array, `n` pixels square or (w, h)."""
    size = n if isinstance(n, tuple) else (n, n)
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im).astype(np.float32) / 65535; return np.repeat(fit(a, size)[..., None], 3, -1)
    return np.asarray(im.resize(size, Image.LANCZOS)).astype(np.float32) / 255


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def save(a, name, q=75): (a if isinstance(a, Image.Image) else img(a)).save(f'{OUT}/{name}.webp', quality=q, method=6)
def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def lum(a): return a[..., :3] @ LUM
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 2 and (np.ndim(a) in (1, 3) or np.ndim(b) in (1, 3)): t = t[..., None]
    return a * (1 - t) + b * t
def z(a): return np.clip((a - a.mean()) / (a.std() + 1e-6), -2.5, 2.5)
def span(a, lo=1, hi=99): p0, p1 = np.percentile(a, [lo, hi]); return np.clip((a - p0) / max(p1 - p0, 1e-6), 0, 1).astype(np.float32)
def grid(n, m=None):
    """(y, x) in 0..1."""
    m = m or n; y, x = np.mgrid[0:n, 0:m].astype(np.float32); return (y + 0.5) / n, (x + 0.5) / m


def noise(n, f, seed=0, oct=4, fx=None):
    """Tileable fractal noise in 0..1. `fx` stretches it sideways."""
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    def ax(k):
        x = np.arange(n) * k / n; i = x.astype(int); t = x - i; return i, (i + 1) % k, t * t * (3 - 2 * t)
    for o in range(oct):
        k = max(1, int(f * 2 ** o)); kx = max(1, int((fx or f) * 2 ** o))
        if max(k, kx) > n: break
        g = r.random((k, kx)).astype(np.float32); i, j, t = ax(k); a_, b_, u = ax(kx)
        a = g[i][:, a_] * (1 - u)[None] + g[i][:, b_] * u[None]; b = g[j][:, a_] * (1 - u)[None] + g[j][:, b_] * u[None]
        out += amp * (a * (1 - t)[:, None] + b * t[:, None]); tot += amp; amp *= 0.5
    out /= tot; return (out - out.min()) / (out.max() - out.min() + 1e-6)


def cells(n, k, seed=0):
    """Tileable Voronoi: distance to the nearest point, to the second, and the cell id."""
    r = np.random.default_rng(seed); P = r.random((k, k, 2)).astype(np.float32); y, x = grid(n); y = y * k; x = x * k
    ci, cj = y.astype(int), x.astype(int); d1 = np.full((n, n), 9, np.float32); d2 = d1.copy(); idn = np.zeros((n, n), int)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = (ci + a) % k, (cj + b) % k; d = np.hypot(ci + a + P[i, j, 0] - y, cj + b + P[i, j, 1] - x)
            near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); idn = np.where(near, i * k + j, idn); d1 = np.minimum(d1, d)
    return d1, d2, idn


def fit(a, n):
    """Resize a float map to n pixels on its long side, or to (w, h)."""
    a = np.asarray(a, np.float32); h, w = a.shape[:2]
    size = tuple(n) if isinstance(n, (tuple, list)) else (n, max(1, round(h * n / w))) if w >= h else (max(1, round(w * n / h)), n)
    if size == (w, h): return a
    one = lambda c: np.asarray(Image.fromarray(np.ascontiguousarray(c, np.float32), 'F').resize(size, Image.BOX if size[0] < w else Image.BILINEAR))
    return one(a) if a.ndim == 2 else np.stack([one(a[..., i]) for i in range(a.shape[2])], -1)


def blur(a, s):
    """Tileable Gaussian blur of `s` pixels."""
    if s <= 0: return a
    if a.ndim == 3: return np.stack([blur(a[..., i], s) for i in range(a.shape[2])], -1)
    h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * s) ** 2 * (fx * fx + fy * fy)), s=(h, w)).astype(np.float32)


def normal(h, k=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    return unit(np.stack([-dx, dy], -1) / np.sqrt(dx * dx + dy * dy + 1)[..., None])


def unit(xy):
    l = np.linalg.norm(xy, axis=-1, keepdims=True); xy = xy * np.minimum(1, 0.95 / np.maximum(l, 1e-6))
    return np.concatenate([xy, np.sqrt(1 - (xy ** 2).sum(-1, keepdims=True))], -1) * 0.5 + 0.5


def cavity(h, k=1.0):
    n = max(h.shape); d = np.maximum(blur(h, n / 100) - h, 0) * 0.6 + np.maximum(blur(h, n / 25) - h, 0) * 0.4
    return np.clip(1 - d * k, 0.35, 1)


def neutral(a, mean=0.72, con=1.0, sat=0.0):
    l = lum(a); g = (l - l.mean()) * con + mean; c = a - a.mean((0, 1))
    return np.clip(g[..., None] * (1 - sat) + (c * con + mean) * sat, 0, 1)


def grade(a, gain=1.0, sat=1.0, con=1.0, tint=(1, 1, 1), mean=None):
    """Scale, saturate, contrast and tint a colour map. `mean` sets the average luma."""
    l = lum(a)[..., None]; m = l.mean(); a = (l + (a - l) * sat - m) * con + m
    if mean is not None: gain = gain * mean / max(m, 1e-3)
    return np.clip(a * gain * (C(tint) if isinstance(tint, str) else np.array(tint, np.float32)), 0, 1)


def font(px, kind='sans'):
    """A font for labels painted into textures."""
    import glob
    pats = {'sans': ['*DejaVuSans-Bold.ttf', '*LiberationSans-Bold.ttf', '*FreeSansBold.ttf'], 'plain': ['*DejaVuSans.ttf', '*LiberationSans-Regular.ttf'],
            'serif': ['*DejaVuSerif-Bold.ttf', '*LiberationSerif-Bold.ttf', '*FreeSerifBold.ttf'], 'book': ['*DejaVuSerif.ttf', '*LiberationSerif-Regular.ttf'],
            'mono': ['*DejaVuSansMono.ttf', '*LiberationMono-Regular.ttf'], 'italic': ['*Tinos-BoldItalic.ttf', '*FreeSerifBoldItalic.ttf', '*LiberationSerif-BoldItalic.ttf', '*DejaVuSerif-Bold.ttf'], 'narrow': ['*DejaVuSansCondensed-Bold.ttf', '*LiberationSansNarrow-Bold.ttf', '*DejaVuSans-Bold.ttf']}[kind]
    for p in pats:
        f = glob.glob('/usr/share/fonts/**/' + p, recursive=True)
        if f: return ImageFont.truetype(sorted(f)[0], px)
    return ImageFont.load_default(px)


def label(d, xy, text, px, fill, kind='sans', maxw=None, anchor='mm'):
    f = font(px, kind)
    while maxw and px > 6 and d.textlength(text, font=f) > maxw: px -= 1; f = font(px, kind)
    d.text(xy, text, font=f, fill=fill, anchor=anchor)


def rgb(h, k=1.0): return tuple(int(min(255, v * 255 * k)) for v in C(h))


def wrapped(n, fn):
    """Call fn(ox, oy) for the nine offsets that make drawing tileable."""
    for ox in (-n, 0, n):
        for oy in (-n, 0, n): fn(ox, oy)


def canvas(w, h, bg=(0, 0, 0), mode='RGB'):
    im = Image.new(mode, (w, h), bg); return im, ImageDraw.Draw(im)


def packed(name, n01, h, n=512, kb=130):
    """Normal map with height in blue, lossless over as many levels as fit `kb`."""
    a = fit(np.dstack([n01[..., :2], fit(h, (n01.shape[1], n01.shape[0]))]), n)
    for soft, ln, lh in ((0, 96, 63), (0.6, 64, 48), (0.8, 48, 40), (1.0, 40, 32), (1.3, 32, 24), (1.8, 24, 16)):
        xy = np.stack([blur(a[..., i], soft) for i in (0, 1)], -1) if soft else a[..., :2]
        hh = blur(a[..., 2], soft * 1.2)
        q = np.dstack([np.round((xy - 0.5) * ln) / ln + 0.5, np.round(hh * lh) / lh])
        b = io.BytesIO(); img(q).save(b, 'WEBP', lossless=True, quality=60, method=4)
        if b.tell() <= kb * 1024: break
    open(f'{OUT}/{name}_n.webp', 'wb').write(b.getvalue())


def bleed(col, alpha, n=8):
    """Spread colour under clear pixels so filtered edges keep their hue."""
    w = (alpha > 0.5).astype(np.float32); out = col.copy(); have = w.copy()
    for s in (2, 6, 16, 48):
        num = blur(col * w[..., None], s); den = blur(w, s)[..., None]
        fill = num / np.maximum(den, 1e-4); m = (den[..., 0] > 0.01) & (have < 0.5)
        out[m] = fill[m]; have[m] = 1
    return out


def write(name, col, h=None, k=2.0, nrm=None, rough=0.7, ao=None, metal=0.0, alpha=None, relief=False, npx=512, opx=256, q=75, kb=130):
    """Write `<name>`, `<name>_n` and `<name>_o`.
    col     HxWx3 colour (None for a surface that borrows its colour)
    h, k    height field and normal strength; or `nrm`, a ready normal map in 0..1
    relief  pack `h` into the normal map for parallax (declare `pom` in mats.surf)
    alpha   coverage for cut-out or blended surfaces
    """
    col = None if col is None else np.asarray(col, np.float32)
    ref = col if col is not None else h if h is not None else nrm
    H, W = ref.shape[:2]; f = lambda c: np.broadcast_to(np.asarray(c, np.float32), (H, W)) if np.ndim(c) < 2 else fit(c, (W, H))
    if h is not None: h = f(h)
    if nrm is None: nrm = normal(h, k) if h is not None else np.dstack([f(0.5), f(0.5), f(1.0)])
    if ao is None: ao = cavity(h, 1.5) if h is not None else 1.0
    if col is not None:
        if alpha is not None: a = f(alpha); save(np.dstack([bleed(col, a), a]), name, q)
        else: save(col, name, q)
    npx = min(npx, max(H, W)); opx = min(opx, max(H, W))
    if relief: packed(name, nrm, np.clip(h, 0, 1), npx, kb)
    else: save(fit(nrm, npx), name + '_n', q)
    save(fit(np.stack([f(ao), np.clip(f(rough), 0.05, 1), f(metal)], -1), opx), name + '_o', q)
    USED.setdefault(name, set()).update(_cur); _cur.clear()
    kb_ = sum(os.path.getsize(f'{OUT}/{name}{s}.webp') for s in ('', '_n', '_o') if os.path.exists(f'{OUT}/{name}{s}.webp')) // 1024
    print(f'{name}: {W}x{H}, {kb_} KiB')


def picture(name, col, alpha=None, q=80):
    """Colour only, for unlit surfaces."""
    save(col if alpha is None else np.dstack([bleed(col, alpha), alpha]), name, q)
    USED.setdefault(name, set()).update(_cur); _cur.clear(); print(f'{name}: {os.path.getsize(f"{OUT}/{name}.webp") // 1024} KiB')


def scanned(name, src, px=512, grade=None, rough=(0.7, 0.1), wear=0.5, lift=0.1, relief=None, metal=0.0, npx=512, opx=256, q=72, kb=130, seed=1, raw=False):
    """A Poly Haven scan, regraded. `grade(a)` adjusts colour. rough=(mean, spread) reshapes the scanned
    roughness with relief and broad wear; raw=True keeps the scan's own. relief=(swell, top) packs height for
    parallax: `swell` is the share of the tile over which broad undulation is removed, `top` the percentile at
    the surface (brick (0.05, 80), plaster (0.12, 70)). metal: share of bare metal, or 'scan'."""
    col = arr(scan(src, 'diff', '2k' if px > 1024 else '1k'), px)
    L = lum(fit(col, 512)); grain = z(L - blur(L, 12))
    D = arr(scan(src, 'disp'), 512)[..., 0] if has(src, 'disp') else None
    flat = D is None or D.std() < 0.01
    H = span(grain) if flat else span(D - blur(D, 40))
    n = min(npx, 1024); xy = arr(scan(src, 'nor'), n)[..., :2] * 2 - 1; xy = xy - xy.mean((0, 1))
    xy = xy * min(10.0, max(1.0, lift / max(xy.std(), 1e-4)))
    if has(src, 'arm'): A = arr(scan(src, 'arm'), 512)
    else: A = np.dstack([arr(scan(src, 'ao'), 512)[..., 0] if has(src, 'ao') else cavity(H), arr(scan(src, 'rough'), 512)[..., 0], arr(scan(src, 'metal'), 512)[..., 0] if has(src, 'metal') else np.zeros((512, 512), np.float32)])
    ao = A[..., 0]; ao = np.maximum(np.percentile(ao, 95) - ao, 0) if ao.std() > 0.015 else 1 - cavity(H, 1.5)
    ao = 1 - np.clip(ao * min(2.5, 0.07 / max(ao.mean(), 1e-3)), 0, 0.5)
    fine = z(0.5 * z(A[..., 1]) - 0.6 * z(H) - 0.5 * z(L) - 0.4 * grain); v = z(fine * (1 - wear) + z(noise(512, 3, 200 + seed, 4)) * wear)
    r = A[..., 1] if raw else rough[0] + rough[1] * v
    if metal == 'scan': m = A[..., 2]
    elif metal:
        c5 = fit(col, 512); s = z(0.8 * z(H) - 0.6 * z(c5[..., 0] - c5[..., 2]) + 0.5 * z(noise(512, 12, 300 + seed, 4)))
        t = np.quantile(s, 1 - metal); m = ss(t - 0.1, t + 0.1, s); r = r * (1 - m) + np.minimum(r, 0.4 + 0.06 * v) * m
    else: m = 0.0
    hh = None
    if relief:
        w, top = relief; d = (H if flat else D); d = d - blur(d, 512 * w) if w else d; hh = span(blur(d, 0.8), 1.5, top)
    write(name, grade(col) if grade else col, h=hh, nrm=unit(xy), rough=r, ao=ao, metal=m, relief=bool(relief), npx=n, opx=opx, q=q, kb=kb)


def tiles(nx, ny, cols, grout, gw=0.04, off=0.0, seed=1, var=0.08, dirt=0.3, pick=None, bevel=0.06, n=512):
    """Tileable grid of tiles or bricks. Returns colour, height, face mask and per-tile random values."""
    r = np.random.default_rng(seed); y, x = grid(n)
    row = np.floor(y * ny).astype(int); fx = x * nx + (row % 2) * off; col = np.floor(fx).astype(int) % nx
    u, v = fx % 1, (y * ny) % 1
    e = np.minimum(np.minimum(u, 1 - u) * max(1, ny / nx), np.minimum(v, 1 - v) * max(1, nx / ny))
    idx = pick(row, col) if pick else r.integers(0, len(cols), (ny, nx))[row, col]
    pal = np.array([C(c) for c in cols]); jit = (1 + (r.random((ny, nx)) - 0.5) * 2 * var)[row, col]
    g = ss(gw * 0.6, gw, e); h = ss(gw * 0.5, gw + bevel, e); d = noise(n, 4, seed); f = noise(n, 32, seed + 1, 2)
    base = pal[idx] * jit[..., None] * (1 - dirt * (d[..., None] - 0.3)) * (0.95 + 0.1 * f[..., None]) * (0.85 + 0.15 * ss(gw, gw * 4, e))[..., None]
    out = C(grout) * (0.8 + 0.4 * f[..., None]) * (1 - g[..., None]) + base * g[..., None]
    return out, h + f * 0.05, g, r.random((ny, nx, 4)).astype(np.float32)[row, col]


class Sheet:
    """Packs pictures (labels, posters, book spines, signs) into one texture. Cells are fixed up front in a
    JSON file beside the area's scripts, so the builder finds the same UVs: `mats.cell(name, key)`.

        S = Sheet('home_labels', 1024); S.add('jam', 128, 64, draw_fn); ...; S.write(rough=0.6)
    draw_fn(draw, w, h, im) paints a PIL image, or returns an array.
    """
    def __init__(s, name, px=1024, pad=4, bg=(128, 128, 128)): s.name, s.px, s.pad, s.items, s.bg = name, px, pad, [], bg

    def add(s, key, w, h, fn, rough=None, metal=0.0): s.items.append((key, w, h, fn, rough, metal)); return s

    def write(s, rough=0.7, alpha=False, k=1.0, q=78, opx=None, npx=None, hgt=None):
        P, pad = s.px, s.pad; x = y = pad; row = 0; at = {}
        for it in sorted(s.items, key=lambda i: (-i[2], i[0])):
            w, h = it[1], it[2]
            if x + w + pad > P: x = pad; y += row + pad; row = 0
            assert y + h + pad <= P, f'{s.name}: sheet full at {it[0]}'
            at[it[0]] = (x, y, w, h); x += w + pad; row = max(row, h)
        col = np.ones((P, P, 3), np.float32) * np.array(s.bg, np.float32) / 255; A = np.zeros((P, P), np.float32)
        R = np.full((P, P), rough, np.float32); Mt = np.zeros((P, P), np.float32); uv = {}
        for key, w, h, fn, ro, me in s.items:
            im = Image.new('RGBA', (w, h), (0, 0, 0, 0) if alpha else (*s.bg, 255)); r = fn(ImageDraw.Draw(im), w, h, im)
            if isinstance(r, Image.Image): im = r.convert('RGBA')
            a = np.asarray(im).astype(np.float32) / 255 if r is None or isinstance(r, Image.Image) else np.asarray(r, np.float32)
            if a.shape[2] == 3: a = np.dstack([a, np.ones(a.shape[:2], np.float32)])
            X, Y, _, _ = at[key]; e = pad // 2
            b = np.pad(a, ((e, e), (e, e), (0, 0)), mode='edge'); sl = np.s_[Y - e:Y + h + e, X - e:X + w + e]
            col[sl] = b[..., :3]; A[sl] = b[..., 3]; R[sl] = rough if ro is None else ro; Mt[sl] = me
            uv[key] = [round((X + 0.5) / P, 5), round(1 - (Y + h - 0.5) / P, 5), round((X + w - 0.5) / P, 5), round(1 - (Y + 0.5) / P, 5)]
        n = noise(P, 16, 5, 4); hh = (blur(lum(col), 1.0) * 0.5 + n * 0.3) if hgt is None else hgt
        write(s.name, col, h=hh, k=k, rough=R + 0.08 * (n - 0.5), ao=1.0, metal=Mt, alpha=A if alpha else None, npx=npx or min(P, 512), opx=opx or min(P, 256), q=q)
        os.makedirs(f'{HERE}/gen', exist_ok=True); json.dump(uv, open(f'{HERE}/gen/{s.name}.cells.json', 'w'), indent=0, sort_keys=True)


def done(tag):
    """Record which sources the surfaces written by this run came from."""
    os.makedirs(f'{HERE}/gen', exist_ok=True)
    json.dump({k: sorted(map(list, v)) for k, v in sorted(USED.items())}, open(f'{HERE}/gen/{tag}.src.json', 'w'), indent=0)
