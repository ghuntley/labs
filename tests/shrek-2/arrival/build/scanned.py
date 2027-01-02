"""Interior surfaces built from CC0 scans (Poly Haven), recoloured toward the film's palette, plus woven and
inlaid patterns that borrow their fibre and grain from those scans.   python3 scanned.py [name...]"""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
import fetch
from painted import OUT, fbm, save

GTEX = os.path.abspath(os.path.join(OUT, '../../gfx/tex'))


def load(path, n=1024, mode='RGB'):
    im = Image.open(path)
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im, np.float32); a = a / max(a.max(), 1); im = Image.fromarray(a, 'F').resize((n, n), Image.BICUBIC); a = np.asarray(im)
        return a if mode == 'L' else np.dstack([a] * 3)
    return np.asarray(im.convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255


def lum(a): return a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return ndimage.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s, mode='wrap')
def norm(a, lo=1, hi=99): l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)
def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def grid(n): y, x = np.mgrid[0:n, 0:n].astype(np.float32); return (x + .5) / n, (y + .5) / n


def scan(src, n=1024):
    m = fetch.maps(src); s = {'c': load(m['color'], n)}
    s['n'] = load(m['normal'], n)[..., :2] * 2 - 1
    if 'arm' in m: a = load(m['arm'], n); s['ao'], s['r'] = a[..., 0], a[..., 1]
    else: s['r'] = load(m['rough'], n, 'L'); s['ao'] = load(m['ao'], n, 'L') if 'ao' in m else np.ones((n, n), np.float32)
    s['h'] = norm(load(m['height'], n, 'L')) if 'height' in m else norm(blur(lum(s['c']), 2))
    return s


def lib(name, n=1024, rep=1):
    """Detail borrowed from the shared library: (relative luminance, normal xy, height)."""
    k = n // rep; c = lum(load(f'{GTEX}/{name}.webp', k)); t = load(f'{GTEX}/{name}_n.webp', k)
    tile = lambda a: np.tile(a, (rep, rep, 1) if a.ndim == 3 else (rep, rep))
    return tile(c / c.mean()), tile(t[..., :2] * 2 - 1), tile(t[..., 2])


def nrm_of(h, k=4.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return n[..., :2]


def out(name, c, nxy, h, rough, ao, nn=512, q=78):
    save(c, name + '_c', q)
    N = np.dstack([np.clip(nxy * .5 + .5, 0, 1), np.clip(h, 0, 1)])
    im = Image.fromarray((N * 255 + .5).astype(np.uint8))
    if nn and nn < im.size[0]: im = im.resize((nn, nn), Image.LANCZOS)
    im.save(f'{OUT}/{name}_n.webp', 'WEBP', quality=q - 4, method=6)
    r = np.dstack([ao, np.broadcast_to(rough, h.shape), np.zeros_like(h)])
    Image.fromarray((np.clip(r, 0, 1) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS).save(f'{OUT}/{name}_r.webp', 'WEBP', quality=75)


def recolour(c, mean=0.72, contrast=1.0, keep=0.4, flat=0.0):
    """Neutral-ish version of a scan around `mean`, so vertex colours set the hue."""
    l = lum(c); m = l.mean()
    if flat: l = l / (1 - flat + flat * blur(l, l.shape[0] / 8) / m)
    v = mean * (1 + (l / l.mean() - 1) * contrast)
    cb = blur(c, 2); ch = np.clip(cb / np.maximum(lum(cb)[..., None], 0.03), 0.6, 1.6); ch = ch / ch.reshape(-1, 3).mean(0)
    return np.clip(v[..., None] * (1 + (ch - 1) * keep), 0, 1)


def plain(name, src, n=1024, mean=0.72, contrast=1.0, keep=0.4, rough=None, rv=1.0, flat=0.0, bump=1.0, nn=768):
    s = scan(src, n)
    c = recolour(s['c'], mean, contrast, keep, flat)
    r = s['r'] if rough is None else np.clip(rough + (s['r'] - s['r'].mean()) * rv, 0.05, 1)
    out(name, c, np.clip(s['n'] * bump, -1, 1), s['h'], r, s['ao'], nn)


# ------------------------------------------------------------------ straight scans
def fieldstone(): plain('fieldstone', 'stone_wall', mean=0.66, contrast=0.9, keep=0.5, rough=0.85, flat=0.4)
def flags(): plain('flags', 'monastery_stone_floor', mean=0.66, contrast=0.85, keep=0.45, rough=0.7, flat=0.4)
def panels(): plain('panels', 'dark_paneled_wood', mean=0.62, contrast=1.1, keep=0.5, rough=0.45, rv=1.5, flat=0.5)

def walnut(): plain('walnut', 'wood_table_001', 512, mean=0.62, contrast=0.55, keep=0.3, rough=0.34, rv=0.8, flat=0.8, bump=0.5, nn=256)


# ------------------------------------------------------------------ patterns over scanned detail
def jacquard():
    """Flocked damask for the banquet hall: the quatrefoil weave under a larger ogee trellis."""
    n = 1024; s = scan('quatrefoil_jacquard_fabric', 512); tile = lambda a: np.tile(a, (2, 2, 1) if a.ndim == 3 else (2, 2))
    l = tile(lum(s['c'])); l = l / l.mean(); x, y = grid(n)
    S = n * 2; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im)
    def motif(cx, cy, r):
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                X, Y = cx + ox, cy + oy
                if not (-r * 2 < X < S + r * 2 and -r * 2 < Y < S + r * 2): continue
                P = lambda pts: [(X + a * r, Y + b * r) for a, b in pts]
                # ogee frame
                t = np.linspace(0, 1, 40); w = 0.5 * np.sin(t * math.pi) ** 0.8 * (1 + 0.12 * np.sin(t * 5 * math.pi))
                for sg in (-1, 1): d.line(P(zip(sg * w * 1.0, (t - .5) * 2)), fill=200, width=int(r * .035))
                # central palmette
                d.polygon(P([(0, -.62), (.13, -.3), (.1, .1), (0, .3), (-.1, .1), (-.13, -.3)]), fill=255)
                for sg in (-1, 1):
                    for i, (a, L) in enumerate(((.5, .42), (1.0, .46), (1.5, .4), (2.1, .3))):
                        tt = np.linspace(0, 1, 14); ang = a + tt * .9; cxp = sg * (.06 + np.cumsum(np.sin(ang)) * L / 14); cyp = .18 - np.cumsum(np.cos(ang)) * L / 14
                        wd = .07 * np.sin(tt * math.pi)
                        d.polygon(P(list(zip(cxp + wd, cyp)) + list(zip((cxp - wd)[::-1], cyp[::-1]))), fill=255)
                    d.ellipse([X + sg * .2 * r - r * .05, Y + .42 * r - r * .05, X + sg * .2 * r + r * .05, Y + .42 * r + r * .05], fill=255)
                d.polygon(P([(0, .3), (.12, .5), (0, .62), (-.12, .5)]), fill=255)
                d.line(P([(0, -.5), (0, .2)]), fill=90, width=int(r * .025))
    for i in range(2):
        for j in range(2): motif(i * S / 2 + S / 4, j * S / 2 + S / 4, S / 4); motif(i * S / 2, j * S / 2, S / 4)
    m = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255; m = blur(m, 1.0)
    v = (0.64 + 0.18 * m) * (1 + (l - 1) * 1.2) * (0.95 + 0.1 * fbm(n, 4, 3, 81))
    out('jacquard', np.dstack([v, v * .97, v * .95]), np.clip(nrm_of(m, 1.5) + tile(s['n']), -1, 1), m * .7 + tile(s['h']) * .3, 0.85 - 0.35 * m, 0.85 + 0.15 * m, 512)


def papered():
    """Fiona's wallpaper: small lozenge sprigs on a half drop."""
    n = 512; S = n * 4; im = Image.new('L', (S, S)); d = ImageDraw.Draw(im); r = S * 0.07
    for i in range(4):
        for j in range(4):
            cx, cy = (i + .5) * S / 4, (j + .5 + .5 * (i % 2)) * S / 4
            for oy in (-S, 0, S):
                Y = cy + oy
                d.polygon([(cx, Y - r), (cx + r * .62, Y), (cx, Y + r), (cx - r * .62, Y)], outline=255, width=int(r * .16))
                d.polygon([(cx, Y - r * .45), (cx + r * .26, Y), (cx, Y + r * .45), (cx - r * .26, Y)], fill=255)
                for sg in (-1, 1): d.ellipse([cx + sg * r * .95 - r * .12, Y - r * .12, cx + sg * r * .95 + r * .12, Y + r * .12], fill=200)
    m = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255
    l, nx, h = lib('plaster', n)
    v = (0.7 + 0.2 * m) * (1 + (l - 1) * .6)
    out('papered', np.dstack([v, v, v]), nrm_of(blur(m, .8), 1.0) + nx * .3, m, 0.8 - 0.25 * m, np.ones_like(m))


def inlay():
    """Octagonal marble tiles with dark inset squares, after Fiona's floor."""
    n = 1024; x, y = grid(n); N = 2; u, v = x * N, y * N; fu, fv = u % 1 - .5, v % 1 - .5
    cu, cv = np.round(u), np.round(v); du, dv = np.abs(u - cu), np.abs(v - cv)
    k = 0.17; dia = du + dv - k; inset = dia < 0
    e = np.minimum(np.minimum(.5 - np.abs(fu), .5 - np.abs(fv)), np.abs(dia) * .707)
    l, nx, h = lib('marble', n); l2, _, _ = lib('marble_dark', n); l = blur(l, 1.5)
    ids = (np.floor(u) * 7 + np.floor(v) * 13) % 5 / 5
    g = ss(0.002, 0.007, e); bev = ss(0.0, 0.014, e)
    a = hexc('#c8b4a0') * (0.94 + 0.1 * ids[..., None]) * (1 + (l[..., None] - 1) * .35)
    b = hexc('#9a7c70') * (1 + (l2[..., None] - 1) * .5)
    c = np.where(inset[..., None], b, a) * (0.7 + 0.3 * g[..., None])
    out('inlay', c, nrm_of(bev, 1.2) + nx * .2, bev, 0.3 + 0.5 * (1 - g) + 0.08 * ids, 0.6 + 0.4 * g, 512)


# cell: (Cleveland Museum of Art id, crop in fractions of the photograph)
RUGS = {'hall': (172571, (.045, .035, .965, .97)), 'rose': (108857, (.095, .085, .915, .845))}


def rug_img(name, W, H, seed, grade):
    """A photographed carpet, straightened, graded and given a wool pile."""
    i, (x0, y0, x1, y1) = RUGS[name]; im = Image.open(fetch.artwork(i)[0]).convert('RGB'); w, h = im.size
    a = np.asarray(im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h))).resize((W, H), Image.LANCZOS), np.float32) / 255
    a = grade(a)
    n = max(W, H); l, nx, hh = lib('carpet', n, max(1, n // 256)); l, nx, hh = l[:H, :W], nx[:H, :W], hh[:H, :W]
    wear = fbm(n, 4, 5, seed)[:H, :W]
    a = a * (1 + (l[..., None] - 1) * .5) * (0.9 + 0.18 * wear[..., None])
    return np.clip(a, 0, 1), np.clip(nx * .7 + nrm_of(blur(lum(a), 1), 1.5), -1, 1), hh * .5 + norm(blur(lum(a), 1)) * .5


def hall_grade(a):
    g = lum(a)[..., None]; return (g + (a - g) * .6) * np.array([.9, .86, .86])


def rose_grade(a):
    """Shift the warm dyes toward rose and the greens toward plum."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; warm = ss(.05, .3, r - g); green = ss(-.02, .06, g - r)
    o = a.copy(); o[..., 1] = g * (1 - .25 * warm) * (1 - .2 * green); o[..., 0] = r * (1 + .35 * green); o[..., 2] = b * (1 + .5 * warm + .6 * green)
    l = lum(o)[..., None]; return (l + (o - l) * .5) * np.array([.86, .84, .92])


def carpets():
    """Two carpets side by side: the banquet hall's runner (left half) and Fiona's rug (right half)."""
    W, H = 1024, 1024
    a, na, ha = rug_img('hall', 512, 1024, 5, hall_grade)
    b, nb, hb = rug_img('rose', 512, 512, 9, rose_grade)
    # braided rag rug below Fiona's
    x, y = grid(512); r = np.hypot(x - .5, y - .5) * 2; ang = np.arctan2(y - .5, x - .5)
    ring = np.floor(r * 22); fr = (r * 22) % 1; pal = np.array([hexc(c) for c in ('#6a5440', '#7c6a4c', '#5e4a3a', '#8a7a5a', '#6e4a38', '#5a5a44')])
    braid = .5 + .5 * np.sin(ang * np.maximum(8, np.round(r * 90)) + fr * 5 + ring)
    c = pal[(ring.astype(int) * 7 // 2) % 6] * (0.6 + 0.5 * braid[..., None]) * (0.6 + 0.4 * np.sin(fr * math.pi)[..., None])
    s = scan('hessian_230', 256); l = lum(s['c']); l = np.tile(l / l.mean(), (2, 2)); c = c * (1 + (l[..., None] - 1) * .7)
    hc = np.sin(fr * math.pi) * .6 + braid * .4
    C = np.concatenate([a, np.concatenate([b, c])], 1); N = np.concatenate([na, np.concatenate([nb, nrm_of(hc, 2)])], 1); Hh = np.concatenate([ha, np.concatenate([hb, hc])], 1)
    out('carpets', C, N, Hh, np.full(Hh.shape, .95), .7 + .3 * Hh, 512)


def patchwork():
    """Ogre-made patchwork of plaids and sacking."""
    n = 512; R = random.Random(4); C = np.zeros((n, n, 3), np.float32); H = np.zeros((n, n), np.float32); x, y = grid(n)
    s = scan('hessian_230', 256); l = lum(s['c']); l = np.tile(l / l.mean(), (2, 2)); nx = np.tile(s['n'], (2, 2, 1))
    pal = [hexc(c) for c in ('#7a4a34', '#5e6444', '#94804e', '#6a4a4c', '#80683a', '#4e5a5a', '#8a6a50')]
    k = 4; q = n // k
    for i in range(k):
        for j in range(k):
            a, b = R.choice(pal), R.choice(pal); yy, xx = np.mgrid[0:q, 0:q] / q; kind = R.randrange(3)
            if kind == 0: t = ((xx * 6) % 1 < .5) * .5 + ((yy * 6) % 1 < .5) * .5
            elif kind == 1: t = ((xx * 8) % 1 < .3) * 1.0
            else: t = np.zeros_like(xx) + .3
            C[i * q:(i + 1) * q, j * q:(j + 1) * q] = a + (b - a) * t[..., None] * .7
            e = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)); H[i * q:(i + 1) * q, j * q:(j + 1) * q] = np.sqrt(ss(0, .25, e))
            st = ((e > .04) & (e < .055) & (((xx + yy) * 24) % 1 < .6)); C[i * q:(i + 1) * q, j * q:(j + 1) * q][st] = hexc('#c8b898')
    C = C * (1 + (l[..., None] - 1) * .8) * (.6 + .4 * H[..., None])
    out('patchwork', C, np.clip(nrm_of(H, 4) + nx * .6, -1, 1), H, np.full_like(H, .95), .6 + .4 * H)


ALL = [walnut, fieldstone, flags, panels, jacquard, papered, inlay, carpets, patchwork]
SOURCES = ['wood_table_001', 'stone_wall', 'monastery_stone_floor', 'dark_paneled_wood', 'quatrefoil_jacquard_fabric', 'hessian_230']
if __name__ == '__main__':
    for fn in ALL:
        if len(sys.argv) < 2 or fn.__name__ in sys.argv[1:]: fn(); print(fn.__name__)
