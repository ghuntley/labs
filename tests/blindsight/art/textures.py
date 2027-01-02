"""Packs surface scans, skies, planet maps and generated patterns for the game."""
import os, sys, json
import numpy as np
from PIL import Image
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor
from fetch import TEX, HDRI, PROBES, tex, hdri, SRC
from pack import OUT, HERE, WORK, save_img
from noise import spectral, worley, norm01, warp

os.makedirs(f'{OUT}/tex', exist_ok=True)
BIG = {'floor', 'grass', 'rock', 'cragrock', 'concrete', 'paving', 'facade', 'tread', 'rust', 'brick'}
# surfaces the game tints: neutralise hue and level brightness
NEUTRAL = {'wood', 'plaster', 'marble', 'concrete', 'smooth', 'linen', 'velvet', 'carpet', 'knit', 'metal', 'facade', 'cragrock', 'leather', 'tread', 'terrazzo', 'rubber', 'rock'}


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
    if name in ('cragrock', 'rock', 'tread'): a = np.clip((a - 0.72) * 1.5 + 0.7, 0, 1)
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
    col = np.asarray(Image.open(f'{E}/color.webp').convert('RGB').resize((1024, 512), Image.LANCZOS), np.float32) / 255
    cl = np.asarray(Image.open(f'{E}/clouds.webp').convert('L').resize((1024, 512), Image.LANCZOS), np.float32) / 255
    save_img(col, 'tex/earth.webp', 80); save_img(np.stack([cl] * 3, -1), 'tex/earthclouds.webp', 70, (512, 256))
    # Big Ben: a failed star, banded in dim magenta and rust, torn by storms
    n = 1024; y, x = np.mgrid[0:n, 0:n] / n
    t1 = spectral(n, 3.2, 101, lo=2, hi=20, aniso=(4, 1)); t2 = spectral(n, 2.8, 102, lo=6, hi=80, aniso=(3, 1)); t3 = spectral(n, 2.4, 103, lo=16, aniso=(2, 1))
    r = np.random.default_rng(5); prof = ndimage.gaussian_filter1d(r.normal(size=n), 14, mode='wrap'); prof = (prof - prof.mean()) / prof.std()
    prof2 = ndimage.gaussian_filter1d(r.normal(size=n), 4, mode='wrap'); prof2 /= prof2.std()
    yy = y + t1 * 0.02 + t2 * 0.008 + t3 * 0.002
    # storms
    storm = np.zeros((n, n))
    for _ in range(22):
        cx, cy, s = r.random(), r.uniform(0.15, 0.85), r.uniform(0.015, 0.05)
        dx = (x - cx + .5) % 1 - .5; dy = (y - cy) * 2.2; d = np.hypot(dx, dy) / s
        k = np.exp(-d * d); yy = yy + k * s * 0.8 * np.sin(np.arctan2(dy, dx) + d * 2); storm += k * r.uniform(-1, 1)
    idx = ((yy % 1) * n).astype(int) % n
    b = prof[idx] * 0.6 + prof2[idx] * 0.25 + warp(t2, t1 * 40, t3 * 10) * 0.35 + storm * 0.6
    v = norm01(b)
    stops = np.array([0, .3, .55, .8, 1.]); pal = np.array([C(h) for h in ('#14081a', '#341230', '#682440', '#a04a48', '#d89878')])
    img = np.dstack([np.interp(v, stops, pal[:, i]) for i in range(3)])
    pole = ss(0.3, 0.5, np.abs(y - .5))[..., None]
    img = img * (1 - pole * 0.6) + pole * C('#2a1830') * 0.6
    save_img(img, 'tex/ben.webp', 84, (2048, 1024))


def C(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def patterns():
    n = 512
    c = spectral(n, 3.0, 11, lo=2); c = warp(c, spectral(n, 3, 12, lo=2) * 30, spectral(n, 3, 13, lo=2) * 30)
    w1 = sum((1 - worley(n, k, 20 + k)[0]) / (i + 1) for i, k in enumerate((6, 12, 24)))
    save_img(np.stack([norm01(c), norm01(w1 + 0.3 * c), norm01(spectral(n, 2.2, 14, lo=4, aniso=(4, 1)))], -1), 'tex/cloud.webp', 88)


def baked():
    """Mean linear albedo of every surface, for js/gfx/baked.js."""
    from relief import SURFACES
    path = os.path.join(HERE, '../../../games/blindsight/js/gfx/baked.js'); out = {}
    for name in sorted([*TEX, *SURFACES]):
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
    F = f'{SRC}/fonts2'
    for src, dst, loc in (('chakra.ttf', 'display', None), ('plex.ttf', 'text', {'wght': (400, 700), 'wdth': 100}), ('plex-i.ttf', 'text-i', {'wght': 400, 'wdth': 100}), ('mono.ttf', 'mono', None)):
        f = TTFont(f'{F}/{src}')
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'lnum', 'tnum']
        s = subset.Subsetter(o); s.populate(unicodes=list(range(32, 127)) + list(range(160, 256)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x221e])
        s.subset(f)
        if loc: f = instancer.instantiateVariableFont(f, loc)
        # the licence reserves the name "Plex" for unmodified fonts
        f['name'].removeNames(nameID=7)
        for n in f['name'].names:
            if n.nameID not in (0, 13, 14): n.string = n.toUnicode().replace('IBM Plex', 'ConSensus').replace('IBMPlex', 'ConSensus').replace('Plex', 'ConSensus')
        f.flavor = 'woff2'; f.save(f'{OUT}/fonts/{dst}.woff2')
    with open(f'{OUT}/fonts/OFL.txt', 'w') as o:
        o.write(open(f'{F}/chakra-OFL.txt').read() + '\n\ntext.woff2, text-i.woff2 and mono.woff2 are subsets of IBM Plex Sans and IBM Plex Mono,\nrenamed "ConSensus Sans" and "ConSensus Mono" as the license requires of modified versions.\n\n' + open(f'{F}/plex-OFL.txt').read().rstrip() + '\n')


if __name__ == '__main__':
    todo = sys.argv[1:] or ['scans', 'probes', 'planets', 'patterns', 'fonts']
    for t in todo:
        if t == 'scans':
            with ProcessPoolExecutor(4) as ex: list(ex.map(one, TEX))
            baked()
        elif t in TEX: one(t)
        else: globals()[t]()
        print('done', t)
    if any(t in TEX for t in todo): baked()
