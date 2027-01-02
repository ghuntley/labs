"""Packs surface scans, skies, planet maps and generated patterns for the game."""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, HDRI, PROBES, tex, hdri, SRC
from pack import OUT, HERE, WORK, save_img
from noise import spectral, worley, norm01, warp

os.makedirs(f'{OUT}/tex', exist_ok=True)
BIG = {'floor', 'planks', 'stone', 'needles', 'leaves', 'grass', 'rock', 'siding', 'oldsiding', 'marble', 'concrete', 'aerial', 'aerialrock', 'pinebark', 'bark', 'drygrass', 'cragrock', 'fieldstone', 'blocks'}
# surfaces the game tints: neutralise hue and level brightness
NEUTRAL = {'wood', 'plaster', 'siding', 'marble', 'concrete', 'smooth', 'linen', 'velvet', 'carpet', 'fur', 'knit', 'metal', 'facade', 'blocks', 'granite', 'shingle', 'cragrock'}


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rd(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255


def one(name):
    f = tex(name); n = 1024 if name in BIG else 512
    a = rd(f['a'], n); m = 512 if name in BIG else 256
    nr = rd(f['n'], m)
    if 'arm' in f: arm = rd(f['arm'], m); ao, ro = arm[..., 0], arm[..., 1]
    else:
        ro = rd(f['r'], m, 'L') if 'r' in f else np.full((m, m), 0.8); ao = rd(f['o'], m, 'L') if 'o' in f else np.ones((m, m))
    ao_big = np.asarray(Image.fromarray(ao.astype(np.float32)).resize((n, n), Image.BILINEAR))
    a = a * (0.55 + 0.45 * ao_big[..., None])
    if name in NEUTRAL:
        L = a.mean(-1, keepdims=True); a = L + (a - L) * 0.15; a = np.clip(a * (0.72 / a.mean()), 0, 1)
    if name == 'cragrock': a = np.clip((a - 0.72) * 1.5 + 0.7, 0, 1)
    save_img(a, f'tex/{name}.webp', 78)
    save_img(np.stack([nr[..., 0], nr[..., 1], ro], -1), f'tex/{name}_n.webp', 80)
    return name


def read_hdr(path):
    d = open(path, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split(); h, w = int(h), int(w); p = j + 1
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = d[p]; p += 1
                if n > 128: n -= 128; row += bytes([d[p]]) * n; p += 1
                else: row += d[p:p + n]; p += n
                x += n
            img[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = img[..., 3].astype(np.float32); s = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)
    return img[..., :3] * s[..., None]


def skies():
    meta = {}
    for name in HDRI:
        img = read_hdr(hdri(name, '2k'))
        L = img.mean(-1); h, w = L.shape
        y, x = np.unravel_index(np.argmax(ndimage.uniform_filter(L, 9)), L.shape)
        # normalise exposure on the median of the upper hemisphere
        k = 0.35 / np.median(L[:h // 2]); img = img * k
        sun = img[max(0, y - 6):y + 6, max(0, x - 6):x + 6].reshape(-1, 3).mean(0)
        enc = np.sqrt(np.clip(img / 6.0, 0, 1))  # decoded as c*c*6
        save_img(enc, f'tex/sky_{name}.webp', 85)
        up = img[:h // 2].reshape(-1, 3); avg = np.minimum(up, 4).mean(0)
        meta[name] = dict(u=round(x / w, 4), v=round(y / h, 4), sun=[round(float(c), 3) for c in sun / sun.max()], avg=[round(float(c), 3) for c in avg])
        print(name, meta[name])
    json.dump(meta, open(f'{WORK}/skies.json', 'w'))


def probe(name):
    img = read_hdr(hdri(name, '1k')).astype(np.float64)
    img = img.reshape(128, 4, 256, 4, 3).mean((1, 3))
    w = np.cos((np.arange(128) + .5) / 128 * np.pi - np.pi / 2)[:, None]
    lum = lambda c: c @ np.array([.2126, .7152, .0722])
    avg = lambda c: (lum(c) * w).sum() / (w.sum() * 256)
    img = img / avg(img)
    for _ in range(4): img = np.minimum(img, 12); img = img / avg(img)  # tame bare bulbs, keep the mean at one
    L = lum(img)[..., None]; img = L + (img - L) * 0.35
    img = ndimage.gaussian_filter(img, (0.8, 0.8, 0), mode=('nearest', 'wrap', 'nearest'))
    save_img(np.sqrt(np.clip(img / 12, 0, 1)), f'tex/env_{name}.webp', 88)  # decoded as c*c*12
    return name


def probes():
    with ProcessPoolExecutor(4) as ex: list(ex.map(probe, PROBES))


def planets():
    E = os.path.join(HERE, '../../../games/earth/data')
    col = np.asarray(Image.open(f'{E}/color.webp').convert('RGB').resize((2048, 1024), Image.LANCZOS), np.float32) / 255
    cl = np.asarray(Image.open(f'{E}/clouds.webp').convert('L').resize((2048, 1024), Image.LANCZOS), np.float32) / 255
    save_img(col, 'tex/earth.webp', 82); save_img(np.stack([cl] * 3, -1), 'tex/earthclouds.webp', 75, (1024, 512))
    save_img(Image.open(f'{SRC}/nasa/moon.jpg').convert('RGB'), 'tex/moon.webp', 82, (1024, 512))
    m = np.concatenate([np.concatenate([np.asarray(Image.open(f'{SRC}/nasa/m{y}{x}.jpg').convert('RGB')) for x in range(4)], 1) for y in range(2)], 0) / 255.
    yy = np.abs(np.linspace(-1, 1, m.shape[0]))[:, None]; cap = ss(0.86, 0.92, yy + 0.02 * np.sin(np.arange(m.shape[1]) / 20))[..., None]
    save_img(m * (1 - cap) + cap * 0.95, 'tex/mars.webp', 80)


def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def patterns():
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; rng = np.random.default_rng(7)
    weave = 1 + 0.05 * spectral(n, 1.0, 3, lo=60) + 0.04 * np.sin(x * n * 1.5) * np.sin(y * n * 1.5)
    # clouds: billowy fbm
    c = spectral(n, 3.0, 11, lo=2); c = warp(c, spectral(n, 3, 12, lo=2) * 30, spectral(n, 3, 13, lo=2) * 30)
    w1 = sum((1 - worley(n, k, 20 + k)[0]) / (i + 1) for i, k in enumerate((6, 12, 24)))
    save_img(np.stack([norm01(c), norm01(w1 + 0.3 * c), norm01(spectral(n, 2.2, 14, lo=4, aniso=(4, 1)))], -1), 'tex/cloud.webp', 88)
    # patchwork quilt
    pal = [C(h) * 0.8 + 0.1 for h in ('#8c3b3b', '#c9a45c', '#4f6d7a', '#d8ccb0', '#6b7f4e', '#a8674a', '#5a4a6a', '#b98a8a')]
    q = np.zeros((n, n, 3)); k = 8; s = n // k
    for i in range(k):
        for j in range(k):
            a, b = pal[rng.integers(8)], pal[rng.integers(8)]; yy, xx = np.mgrid[0:s, 0:s] / s; t = rng.integers(5)
            m = [np.zeros_like(xx), (xx > yy) * 1., ((xx * 6).astype(int) % 2) * .6, ((((xx * 4).astype(int) + (yy * 4).astype(int)) % 2)) * .5, (np.hypot((xx * 5) % 1 - .5, (yy * 5) % 1 - .5) < .25) * 1.][t]
            e = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)); sh = (0.72 + 0.28 * ss(0, 0.15, e)) * (1 - 0.25 * ((np.abs(e - 0.07) < 0.012) & (((xx + yy) * 16) % 1 < 0.5)))
            q[i * s:(i + 1) * s, j * s:(j + 1) * s] = (a * (1 - m[..., None]) + b * m[..., None]) * sh[..., None]
    save_img(q * weave[..., None], 'tex/quilt.webp', 80)
    # kitchen curtains: red with a blue and green geometric pattern
    u, v = (x * 4) % 1 - .5, (y * 4) % 1 - .5; d = np.abs(u) + np.abs(v)
    cur = np.ones((n, n, 3)) * C('#96302c')
    cur[(d > .3) & (d < .38)] = C('#34507e'); cur[d < .14] = C('#4a7a52'); cur[(np.abs(u) > .47) | (np.abs(v) > .47)] = C('#c8a860')
    cur = ndimage.gaussian_filter(cur, (1, 1, 0), mode='wrap')
    save_img(cur * weave[..., None], 'tex/curtain.webp', 80)
    # braided rug (radial): muted wools, three strands to a braid
    N2 = 1024; Y2, X2 = np.mgrid[0:N2, 0:N2] / N2
    r = np.hypot(X2 - .5, Y2 - .5) * 2; a = np.arctan2(Y2 - .5, X2 - .5)
    K = 30; ring = (r * K).astype(int); f = (r * K) % 1
    rp = np.array([C(h) for h in ('#7a4a3a', '#a08a68', '#56606a', '#8a7a68', '#6a6a50', '#8a5a44', '#b0a088', '#5a4a40')])
    band = (ring // 3 * 5 + ring // 7 * 3) % 8
    cnt = np.maximum(12, (ring * 7)); ph = a / (2 * np.pi) * cnt
    lobe = (f > 0.5).astype(int); g = (ph + lobe * 0.5 + np.abs(f - 0.5) * 1.6) % 1
    strand = ((np.floor(ph + lobe * 0.5 + np.abs(f - 0.5) * 1.6)).astype(int) + lobe) % 3
    col = rp[(band + (strand == 2) * 1) % 8] * (0.9 + 0.1 * strand)[..., None]
    shade = (0.55 + 0.45 * np.sin(g * np.pi) ** 0.6) * (0.7 + 0.3 * np.sin(f * np.pi) ** 0.5)
    fuzz = 1 + 0.08 * spectral(N2, 1.2, 41, lo=40) + 0.06 * spectral(N2, 2.5, 42, lo=3)
    save_img(np.concatenate([np.clip(col * (shade * fuzz)[..., None], 0, 1), (r < 0.985)[..., None] * 1.], -1), 'tex/rug.webp', 80)
    # wallpaper: faded stripes and small sprigs of flowers
    im = Image.new('RGB', (1024, 1024), (214, 204, 180)); dr = ImageDraw.Draw(im)
    for i in range(8):
        X = i * 128; dr.rectangle([X, 0, X + 14, 1024], fill=(204, 194, 168)); dr.line([X + 20, 0, X + 20, 1024], fill=(196, 184, 156), width=2)
        for j in range(8):
            cx, cy = X + 72, j * 128 + 64 + (i % 2) * 64
            for oy in (0, -1024):
                yy = cy + oy
                dr.line([cx, yy + 34, cx, yy - 6], fill=(140, 150, 116), width=3)
                for sg in (-1, 1): dr.ellipse([cx + sg * 12 - 10, yy + 12, cx + sg * 12 + 10, yy + 22], fill=(150, 160, 124)); dr.ellipse([cx + sg * 16 - 6, yy - 2, cx + sg * 16 + 6, yy + 10], fill=(196, 150, 130))
                for k in range(5):
                    t = k * 1.2566; px, py = cx + 9 * np.cos(t), yy - 12 + 9 * np.sin(t); dr.ellipse([px - 7, py - 7, px + 7, py + 7], fill=(190, 140, 124))
                dr.ellipse([cx - 5, yy - 17, cx + 5, yy - 7], fill=(200, 170, 100))
    wp = np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)).resize((n, n), Image.LANCZOS), float) / 255
    save_img(wp * (1 + 0.035 * spectral(n, 2.5, 5, lo=2) + 0.015 * spectral(n, 1, 6, lo=80))[..., None], 'tex/wallpaper.webp', 82)
    # mainframe panels: lamps, dials, tape reels
    im = Image.new('RGB', (512, 512), (58, 62, 66)); em = Image.new('RGB', (512, 512)); dr = ImageDraw.Draw(im); de = ImageDraw.Draw(em)
    for gy in range(4):
        for gx in range(2):
            X, Y = gx * 256, gy * 128; dr.rectangle([X + 4, Y + 4, X + 251, Y + 123], fill=(150, 152, 150) if (gx + gy) % 2 else (96, 100, 104), outline=(30, 30, 30), width=2)
            kind = (gx * 3 + gy) % 4
            if kind == 0:
                for i in range(14):
                    for j in range(6):
                        c = [(255, 190, 90), (240, 240, 220), (255, 80, 60), (120, 220, 140)][rng.integers(4)]; b = [X + 20 + i * 16, Y + 18 + j * 16, X + 28 + i * 16, Y + 26 + j * 16]
                        dr.ellipse(b, fill=tuple(t // 3 for t in c))
                        if rng.random() < .45: de.ellipse(b, fill=c)
            elif kind == 1:
                for i in range(2):
                    cx = X + 70 + i * 116; dr.ellipse([cx - 48, Y + 16, cx + 48, Y + 112], fill=(40, 40, 44), outline=(200, 200, 200), width=3); dr.ellipse([cx - 30, Y + 34, cx + 30, Y + 94], fill=(70, 50, 40)); dr.ellipse([cx - 10, Y + 54, cx + 10, Y + 74], fill=(200, 200, 200))
            elif kind == 2:
                for i in range(5):
                    cx = X + 34 + i * 47; dr.ellipse([cx - 18, Y + 20, cx + 18, Y + 56], fill=(225, 220, 200), outline=(20, 20, 20), width=2); dr.line([cx, Y + 38, cx + 8, Y + 26], fill=(10, 10, 10), width=2)
                    dr.rectangle([cx - 6, Y + 76, cx + 6, Y + 104], fill=(30, 30, 30)); de.rectangle([cx - 3, Y + 80, cx + 3, Y + 86], fill=(255, 120, 60))
            else:
                for j in range(10): dr.rectangle([X + 20, Y + 16 + j * 10, X + 236, Y + 20 + j * 10], fill=(25, 25, 28))
                de.rectangle([X + 20, Y + 60, X + 120, Y + 63], fill=(140, 200, 255))
    save_img(im, 'tex/panel.webp', 82); save_img(em, 'tex/panel_e.webp', 82)
    # office windows: one identical bay repeated, 8 x 8 bays to the tile
    n2 = 1024; k = 128; win = np.ones((n2, n2, 3)) * 0.6 * (1 + 0.05 * spectral(n2, 2.2, 31, lo=4))[..., None]; em = np.zeros((n2, n2, 3))
    streak = np.clip(spectral(n2, 2.0, 32, lo=8, aniso=(1, 8)), 0, 3)
    for i in range(8):
        for j in range(8):
            X, Y = i * k, j * k
            win[Y:Y + 3, X:X + k] *= 0.7; win[Y:Y + k, X:X + 2] *= 0.8; win[Y + 100:Y + 128, X:X + k] *= 0.9
            win[Y + 22:Y + 96, X + 20:X + 108] = 0.3
            g = np.linspace(0.26, 0.1, 66)[:, None, None] * np.array([0.85, 0.95, 1.1]) * rng.uniform(0.8, 1.25)
            win[Y + 26:Y + 92, X + 24:X + 104] = g
            win[Y + 26:Y + 44, X + 24:X + 104] = (0.42, 0.42, 0.4)  # identical blinds
            win[Y + 26:Y + 92, X + 62:X + 66] = 0.3; win[Y + 26:Y + 34, X + 24:X + 104] *= 0.6
            win[Y + 96:Y + 102, X + 16:X + 112] = 0.72; win[Y + 102:Y + 106, X + 16:X + 112] = 0.35
            if (i * 5 + j * 3) % 7 == 0: em[Y + 44:Y + 92, X + 24:X + 104] = (0.6, 0.68, 0.75); em[Y + 44:Y + 92, X + 62:X + 66] = 0
    win *= (1 - 0.06 * streak)[..., None]
    save_img(win, 'tex/windows.webp', 82); save_img(em, 'tex/windows_e.webp', 80, 512)


def baked():
    """Mean linear albedo of every surface, for js/gfx/baked.js."""
    path = os.path.join(HERE, '../../../games/wrinkle-in-time/js/gfx/baked.js'); out = {}
    for name in sorted([*TEX, 'cladding', 'formwork', 'wallpanel', 'wainscot', 'slabs']):
        if not os.path.exists(f'{OUT}/tex/{name}.webp'): continue
        a = rd(f'{OUT}/tex/{name}.webp', 128); a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        out[name] = [round(float(v), 3) for v in a.reshape(-1, 3).mean(0)]
    lines = open(path).read().split('\n')
    lines = [f'export const ALBEDO = {json.dumps(out)};' if l.startswith('export const ALBEDO') else l for l in lines]
    open(path, 'w').write('\n'.join(lines))


def fonts():
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    os.makedirs(f'{OUT}/fonts', exist_ok=True)
    F = f'{SRC}/fonts'
    for src, dst, loc in (('CormorantGaramond%5Bwght%5D.ttf', 'display', {'wght': 600}), ('cg-i.ttf', 'display-i', {'wght': 500}),
                          ('lit.ttf', 'text', {'wght': 400, 'opsz': 14}), ('lit-i.ttf', 'text-i', {'wght': 400, 'opsz': 14}), ('karla.ttf', 'ui', {'wght': (400, 700)})):
        f = instancer.instantiateVariableFont(TTFont(f'{F}/{src}'), loc)
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'lnum', 'tnum']
        s = subset.Subsetter(o); s.populate(unicodes=list(range(32, 127)) + list(range(160, 256)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x221e, 0x3c0])
        s.subset(f); f.flavor = 'woff2'; f.save(f'{OUT}/fonts/{dst}.woff2')
    with open(f'{OUT}/fonts/OFL.txt', 'w') as o:
        for n in ('cg', 'lit', 'karla'): o.write(open(f'{F}/{n}-OFL.txt').read() + '\n\n')


if __name__ == '__main__':
    todo = sys.argv[1:] or ['scans', 'skies', 'probes', 'planets', 'patterns', 'fonts']
    for t in todo:
        if t == 'scans':
            with ProcessPoolExecutor(4) as ex: list(ex.map(one, TEX))
            baked()
        elif t in TEX: one(t)
        else: globals()[t]()
        print('done', t)
    if any(t in TEX for t in todo): baked()
