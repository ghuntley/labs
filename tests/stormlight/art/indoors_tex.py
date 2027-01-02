"""Surfaces and artwork for interiors, written to assets/indoors/.

  python indoors_tex.py SRC_DIR [OUT_DIR]

SRC_DIR holds the generated artwork sheets (paint_land, paint_port, tapestry, rugs, views, books,
medallion, misc, misc2, misc3, paint2, rugs2, banners .jpg). Timber, floors, plaster and blockwork come from Poly Haven (CC0); marble, inlay and strata are made here.
Each <name>.webp is colour, <name>_n.webp normal xy + roughness, <name>_h.webp height.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else '../../../games/stormlight/assets/indoors'
os.makedirs(OUT, exist_ok=True)


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def arr(im): return np.asarray(im.convert('RGB'), float) / 255
def save(a, n, q=82): img(a).save(f'{OUT}/{n}.webp', quality=q, method=5)
def src(n): return Image.open(f'{SRC}/{n}.jpg').convert('RGB')
def lum(a): return a @ np.array([0.3, 0.59, 0.11])
def norm01(a): return (a - a.min()) / (a.max() - a.min() + 1e-9)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fbm(n, base=4, octaves=5, seed=0, aniso=1):
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(octaves):
        f = base * 2 ** o; g = r.random((max(1, f // aniso), f))
        out += ndimage.zoom(g, (n / g.shape[0], n / g.shape[1]), order=3, mode='grid-wrap', grid_mode=True)[:n, :n] * amp; tot += amp; amp *= 0.5
    return norm01(out / tot)


def nrm(h, k=4.0, wrap=True):
    if wrap: dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    else: dy, dx = np.gradient(h); dx, dy = dx * 2 * k, dy * 2 * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * 0.5 + 0.5


def emit(name, d, h, rough, k=4.0, nsize=512, height=True, q=80):
    save(d, name, q); n = nrm(h, k)
    nr = np.stack([n[..., 0], n[..., 1], np.broadcast_to(rough, h.shape)], -1)
    img(nr).resize((nsize, nsize), Image.LANCZOS).save(f'{OUT}/{name}_n.webp', quality=82, method=5)
    if height: img(h).resize((512, 512), Image.LANCZOS).save(f'{OUT}/{name}_h.webp', quality=85, method=5)


def quads(n, xs=None, ys=None, pad=4):
    im = src(n); W, H = im.size
    xs = xs or [(pad, W // 2 - pad), (W // 2 + pad, W - pad)]; ys = ys or [(pad, H // 2 - pad), (H // 2 + pad, H - pad)]
    return [im.crop((x0, y0, x1, y1)) for y0, y1 in ys for x0, x1 in xs]


def atlas(name, cells, cols, cw, ch, look, nscale=0.5):
    """cells of images; look(i) -> (bump, rough, weave)."""
    rows = (len(cells) + cols - 1) // cols; A = np.zeros((rows * ch, cols * cw, 3)); N = np.zeros_like(A)
    yy, xx = np.mgrid[0:ch, 0:cw]
    for i, c in enumerate(cells):
        a = arr(c.resize((cw, ch), Image.LANCZOS)); k, r, weave = look(i)
        l = lum(a); h = l - ndimage.gaussian_filter(l, 6)
        if weave: h = h * 0.5 + weave * (np.sin(xx * 1.9) * np.sin(yy * 1.9)) * 0.5 + weave * 0.4 * np.sin(yy * 2.2)
        n = nrm(h, k, False); j, q = divmod(i, cols)
        A[j * ch:(j + 1) * ch, q * cw:(q + 1) * cw] = a
        N[j * ch:(j + 1) * ch, q * cw:(q + 1) * cw] = np.stack([n[..., 0], n[..., 1], np.clip(r + (0.5 - l) * 0.1, 0, 1)], -1)
    save(A, name, 78); img(N).resize((int(cols * cw * nscale), int(rows * ch * nscale)), Image.LANCZOS).save(f'{OUT}/{name}_n.webp', quality=80, method=5)


def lift(im, g=0.8, gain=1.0): return img(np.clip(arr(im) ** g * gain, 0, 1))


def artwork():
    land = quads('paint_land', ys=[(4, 420), (428, 860)]); port = [lift(p, 0.85) for p in quads('paint_port', ys=[(4, 568), (578, 1148)])]
    misc = quads('misc', ys=[(4, 498), (510, 1018)]); misc2 = quads('misc2')
    misc[2] = lift(misc[2], 0.7, 1.25)
    d = lum(arr(misc2[1])); misc2[1] = img(np.repeat((0.78 + (d - d.mean()) * 1.3)[..., None], 3, 2))
    looks = {8: (1.5, 0.85, 0), 9: (4, 0.85, 0), 10: (2, 0.2, 0), 11: (9, 0.7, 0), 12: (1.5, 0.85, 0), 13: (3, 0.6, 0.03), 14: (4, 0.95, 0.06), 15: (6, 0.6, 0)}
    atlas('art', land + port + misc + misc2, 4, 512, 512, lambda i: looks.get(i, (2.5, 0.42, 0)))
    rugs = quads('rugs', [(4, 425), (439, 862)], [(2, 576), (590, 1142)])
    tap = quads('tapestry', [(7, 419), (442, 858)], [(5, 576), (599, 1144)])
    atlas('weave', rugs + tap, 4, 512, 768, lambda i: (4, 0.95, 0.06))
    V = Image.new('RGB', (1152, 864))
    for i, c in enumerate(quads('views')): V.paste(c.resize((576, 432), Image.LANCZOS), ((i % 2) * 576, (i // 2) * 432))
    V.save(f'{OUT}/views.webp', quality=82, method=5)
    # four rows of spines, each exactly a quarter of the sheet, without the boards
    b = src('books'); rows = [(8, 222), (262, 476), (516, 732), (770, 986)]
    B = Image.new('RGB', (1024, 1024))
    for i, (y0, y1) in enumerate(rows): B.paste(b.crop((0, y0, 1024, y1)).resize((1024, 256), Image.LANCZOS), (0, i * 256))
    a = np.clip(arr(B) ** 0.8 * 1.25, 0, 1); l = lum(a)
    h = ndimage.gaussian_filter(l, (6, 1.5)); h = norm01(h - ndimage.gaussian_filter(h, 20)); h = ss(0.02, 0.12, ndimage.gaussian_filter(l, 2)) * (0.6 + 0.4 * h)
    emit('books', a, h, 0.55 + 0.3 * (1 - h), 3)
    m = arr(src('medallion')); l = lum(m); h = ndimage.gaussian_filter(l, 1.5)
    emit('medallion', m * 0.9, norm01(h), 0.3 + 0.2 * (1 - l), 1.5, height=False)


def artwork2():
    """A second sheet: eight square cells above, four rugs and four banners below."""
    top = quads('misc3', ys=[(4, 504), (514, 1012)], pad=6) + [lift(q, 0.85) for q in quads('paint2', pad=8)]
    top[2] = lift(top[2], 1.1, 0.8)
    rugs = quads('rugs2', [(4, 428), (438, 860)], [(4, 566), (576, 1148)])
    b = src('banners'); ban = [lift(b.crop((x0 + 4, 2, x1 - 4, 718)), 1.05, 0.8) for x0, x1 in ((0, 318), (326, 636), (646, 954), (962, 1276))]
    A = np.zeros((2048, 2048, 3)); N = np.zeros_like(A)
    def put(im, x, y, w, h, k, r, weave):
        a = arr(im.resize((w, h), Image.LANCZOS)); l = lum(a); hh = l - ndimage.gaussian_filter(l, 6); yy, xx = np.mgrid[0:h, 0:w]
        if weave: hh = hh * 0.5 + weave * np.sin(xx * 1.9) * np.sin(yy * 1.9) * 0.5
        n = nrm(hh, k, False); A[y:y + h, x:x + w] = a; N[y:y + h, x:x + w] = np.stack([n[..., 0], n[..., 1], np.full_like(l, r)], -1)
    for i, c in enumerate(top): put(c, (i % 4) * 512, (i // 4) * 512, 512, 512, 3, [0.8, 0.85, 0.4, 0.45][i] if i < 4 else 0.45, 0)
    for i, c in enumerate(rugs): put(c, i * 512, 1024, 512, 640, 4, 0.95, 0.06)
    # banners lie on their side to fit
    for i, c in enumerate(ban): put(c.transpose(Image.ROTATE_90).resize((1024, 192)), (i % 2) * 1024, 1664 + (i // 2) * 192, 1024, 192, 3, 0.8, 0.04)
    save(A, 'art2', 78); img(N).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/art2_n.webp', quality=80, method=5)


SCANS = {'timber': 'oak_veneer_01', 'parquet': 'herringbone_parquet', 'boards': 'wood_floor_worn', 'plaster': 'white_plaster_02',
         'flags': 'mixed_stone_tiles', 'blocks': 'sandstone_blocks_05'}


def scan(k, S=1024):
    import fetch
    fetch.tex(('in_' + k, SCANS[k])); p = f'{fetch.SRC}/tex/in_{k}_'
    ld = lambda m: arr(Image.open(p + m + '.jpg').resize((S, S), Image.LANCZOS))
    d, n = ld('d'), ld('n')
    arm = ld('a') if os.path.exists(p + 'a.jpg') else np.stack([np.ones((S, S)), ld('r')[..., 0], np.zeros((S, S))], -1)
    h = ld('h')[..., 0] if os.path.exists(p + 'h.jpg') else lum(d)
    lo, hi = np.percentile(h, [1, 99]); return d, n, arm, np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)


def tone(d, mean, sat=1.0, con=1.0):
    l = lum(d)[..., None]; d = l + (d - l) * sat; m = d.mean((0, 1)); d = m + (d - m) * con
    return np.clip(d * (mean / lum(d).mean()), 0, 1)


def scans():
    # name: mean brightness, saturation, contrast, roughness scale, roughness floor
    for k, (mean, sat, con, rs, r0) in {'timber': (0.55, 0.85, 1.2, 0.8, 0.12), 'parquet': (0.42, 0.85, 1.1, 0.9, 0.1), 'boards': (0.40, 0.8, 1.0, 0.9, 0.1),
                                        'plaster': (0.8, 0.6, 0.45, 1.0, 0.2), 'flags': (0.55, 0.7, 1.0, 0.9, 0.05),
                                        'blocks': (0.6, 0.75, 1.0, 1.0, 0.1)}.items():
        d, n, arm, h = scan(k); d = tone(d, mean, sat, con) * (0.5 + 0.5 * arm[..., :1])
        save(d, k, 80); nr = np.stack([n[..., 0], n[..., 1], np.clip(arm[..., 1] * rs + r0, 0, 1)], -1)
        img(nr).resize((512, 512), Image.LANCZOS).save(f'{OUT}/{k}_n.webp', quality=82, method=5)
        img(h).resize((512, 512), Image.LANCZOS).save(f'{OUT}/{k}_h.webp', quality=85, method=5)


def detail(k, S=1024):
    l = lum(scan(k, S)[0]); return (l - l.mean()) / (l.std() + 1e-6)


def veins(S, seed):
    y, x = np.mgrid[0:S, 0:S] / S; w = fbm(S, 2, 7, seed); w2 = fbm(S, 3, 7, seed + 4); w3 = fbm(S, 2, 4, seed + 9)
    a = np.abs(np.sin((x + y + w * 2.2) * np.pi)); b = np.abs(np.sin((x * 2 - y + w2 * 2.6) * np.pi))
    v = (1 - ss(0, 0.025, a)) * 0.7 + (1 - ss(0, 0.35, a)) * 0.25 + (1 - ss(0, 0.02, b)) * 0.45 * ss(0.35, 0.65, w3)
    return np.clip(v * (0.4 + 0.8 * w3), 0, 1), w2


def marble():
    S = 1024; v, w = veins(S, 11); g = detail('plaster'); c = 0.84 + 0.1 * (w - 0.5) - 0.26 * v + 0.012 * g
    emit('marble', np.stack([c, c * 0.975 - 0.01 * v, c * 0.94 - 0.01 * v], -1), norm01(ndimage.gaussian_filter(v + 0.05 * g, 1.5, mode='wrap')), 0.2 + 0.12 * w + 0.08 * v + 0.02 * g, 0.8, height=False)


def inlay():
    """Octagons of pale stone with dark squares between."""
    S = 1024; y, x = (np.mgrid[0:S, 0:S] + 0.5) / S * 4; i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = np.abs(x % 1 - 0.5), np.abs(y % 1 - 0.5); c = 0.16
    sq = (a + b) > 1 - c; dg = np.abs(a + b - (1 - c)) * 0.707
    e = np.where(sq, dg, np.minimum(0.5 - np.maximum(a, b), dg))
    seam = ss(0.0, 0.01, e); v, w = veins(S, 51); g = detail('plaster'); r = np.random.default_rng(4).uniform(0.95, 1.05, (4, 4))[j, i]
    alt = ((i + j) % 2)[..., None]
    pale, grey, dark = np.array([0.78, 0.73, 0.66]), np.array([0.64, 0.58, 0.52]), np.array([0.34, 0.27, 0.24])
    col = np.where(alt == 1, pale, grey) * ((1 - 0.2 * v) * (0.93 + 0.14 * w) * r * (1 + 0.025 * g))[..., None]
    col = np.where(sq[..., None], dark * (1 + 0.7 * v[..., None]), col) * (0.55 + 0.45 * seam[..., None])
    emit('inlay', col, seam * 0.9 + 0.08 * w + 0.01 * g, 0.26 + 0.14 * w + 0.03 * g + 0.5 * (1 - seam), 2)


def strata():
    """Finer, richer strata for the rooms of Urithiru."""
    S = 1024; y, x = np.mgrid[0:S, 0:S] / S; rr = np.random.default_rng(77)
    w, w2, w3 = fbm(S, 2, 3, 71), fbm(S, 6, 3, 72), fbm(S, 40, 3, 73)
    v = (y + (w - 0.5) * 0.14 + (w2 - 0.5) * 0.015 + 0.02 * np.sin(x * 2 * np.pi)) % 1
    pal = np.array([[.70, .52, .38], [.82, .72, .58], [.58, .36, .27], [.74, .60, .44], [.50, .47, .44], [.78, .56, .38], [.62, .55, .48], [.86, .80, .70], [.55, .42, .36], [.66, .44, .32], [.60, .56, .46]])
    pal = pal.mean(0) * 0.5 + pal * 0.5
    N = 90; th = rr.gamma(1.4, size=N) + 0.2; edges = np.concatenate([[0], np.cumsum(th) / th.sum()])
    pick = [0]
    for _ in range(N - 1): pick.append(rr.integers(len(pal)) if rr.random() < 0.45 else (pick[-1] + rr.integers(1, 3)) % len(pal))
    cols = pal[pick] * rr.uniform(0.94, 1.06, (N, 1)); hard = rr.random(N)
    i = np.clip(np.searchsorted(edges, v, side='right') - 1, 0, N - 1); t = (v - edges[i]) / (edges[i + 1] - edges[i]); nx = (i + 1) % N
    bl = ss(0.75, 1, t)
    col = cols[i] * (1 - bl[..., None]) + cols[nx] * bl[..., None]
    lam = np.sin(v * 2 * np.pi * 240 + w2 * 10)
    g = detail('plaster'); col = col * (1 + 0.035 * lam[..., None]) * (0.95 + 0.1 * w3[..., None]) * (1 + 0.03 * g[..., None])
    h = ndimage.gaussian_filter(hard[i] * (1 - bl) + hard[nx] * bl, 2, mode='wrap') * 0.8 + lam * 0.04 + w3 * 0.15
    emit('strata', col, norm01(h), 0.38 + 0.2 * (1 - norm01(h)), 1.5)


if __name__ == '__main__':
    for f in (artwork, artwork2, scans, marble, inlay, strata): f(); print(f.__name__)
