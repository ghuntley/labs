"""Develops the frames from shoot.mjs into prints, slides and remembered glimpses, and gathers the paintings.
python3 develop.py"""
import os, sys, json, glob, random
from kit import *
from kit import MORE_FONTS
import sources

RAW = f'{CACHE}/raw'
PAINTINGS = [
    (145805, '7f6504bc-5eee-3200-6c94-181e2995837c', 'John Frederick Kensett, Rocky Coast (c. 1860)'),
    (14598, '95be2572-b53d-8e7b-abc9-10eb48d4fa5d', 'Claude Monet, The Beach at Sainte-Adresse (1867)'),
    (152747, '3192ae4d-ffca-fe91-af12-2ca681f43e13', 'Martin Johnson Heade, York Harbor, Coast of Maine (1877)'),
    (39691, 'e420a236-8068-a82f-04b2-36fe3d2c7a3d', 'Emil Carlsen, Nantasket Beach (1876)'),
    (72180, '94245750-c169-eb03-673e-cd03f718f885', 'Henri Fantin-Latour, Still Life with Flowers (1881)'),
    (100829, '0729fbba-51e3-a2d7-6d4d-61c2be62af3f', 'Martin Johnson Heade, Magnolias on Light Blue Velvet Cloth (1885–95)'),
    (182381, '12f32e59-cba2-0a32-972e-cf4d7856560c', 'Severin Roesen, An Abundance of Fruit (c. 1860)'),
]

rng = np.random.default_rng(7)


def raw(n):
    p = f'{RAW}/{n}.jpg'
    return A(Image.open(p).convert('RGB')) if os.path.exists(p) else None


def grid(a):
    H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W].astype(np.float32); return (x / W - .5) * 2, (y / H - .5) * 2


def levels(a, lo=.5, hi=99.6, g=1.):
    l, h = np.percentile(lum(a), [lo, hi]); return np.clip((a - l) / max(h - l, .05), 0, 1) ** g


def vignette(a, k=.4):
    x, y = grid(a); return a * (1 - k * ss(.5, 1.5, np.hypot(x, y)))[..., None]


def grain(a, k=.03, s=.7):
    n = ndimage.gaussian_filter(rng.standard_normal(a.shape[:2]).astype(np.float32), s); n /= n.std()
    return a + (n * k)[..., None]


def soft(a, s): return np.stack([ndimage.gaussian_filter(a[..., i], s) for i in range(a.shape[2])], -1)


def glow(a, k=.3, s=12, t=.6): return a + k * soft(np.clip(a - t, 0, 1), s)


def dust(im, n=30, scratches=2):
    d = ImageDraw.Draw(im, 'RGBA'); W, H = im.size; R = random.Random(W + n)
    for _ in range(n):
        x, y, r = R.uniform(0, W), R.uniform(0, H), R.uniform(.5, 2); d.ellipse([x, y, x + r, y + r], fill=(240, 235, 220, R.randint(40, 120)) if R.random() < .6 else (30, 25, 20, 90))
    for _ in range(scratches):
        x = R.uniform(0, W); d.line([(x, 0), (x + R.uniform(-30, 30), H)], fill=(230, 225, 210, 28), width=1)
    return im


def tone(a, dark, mid, light):
    l = lum(a)[..., None]; d, m, w = C(dark), C(mid), C(light)
    return np.where(l < .5, mix(d, m, l * 2), mix(m, w, l * 2 - 1))


def border(im, k=.045, col=(232, 226, 210)):
    W, H = im.size; b = int(min(W, H) * k); o = Image.new('RGB', (W, H), col); o.paste(im.resize((W - 2 * b, H - 2 * b), Image.LANCZOS), (b, b)); return o


def silver(a, warm=True, edge=True):
    """A silver gelatin print."""
    a = levels(a, 1, 99.5, .9); a = glow(a, .25, 10); a = vignette(a, .45)
    l = lum(a); l = l * l * (3 - 2 * l) * .6 + l * .4
    c = tone(np.dstack([l] * 3), *(('#17120e', '#857a6a', '#efe8d8') if warm else ('#0e0e10', '#7c7c7c', '#f0f0ee')))
    im = dust(I(grain(c, .025)))
    return border(im) if edge else im


def slide(a):
    """A faded colour transparency."""
    a = levels(a, .5, 99.7, .95); l = lum(a)[..., None]
    a = mix(l, a, 1.15); a = a * np.array([1.06, 1.0, .86], np.float32) + np.array([.03, .02, .04], np.float32)
    a = glow(a, .35, 14, .55); a = vignette(np.clip(a, 0, 1), .5)
    return dust(I(grain(a, .022)), 40, 3)


def glimpse(a, tint=(1, 1, 1), k=.6, sat=.9):
    """A remembered instant: blooming, soft at the edges, sinking into dark."""
    a = levels(a, .5, 99.5, .95); l = lum(a)[..., None]; a = mix(l, a, sat) * np.array(tint, np.float32)
    a = glow(a, .6, 18, .45); x, y = grid(a); r = np.hypot(x, y)[..., None]
    a = mix(a, soft(a, 7), ss(.5, 1.2, r)); a = a * (1 - k * ss(.6, 1.45, r))
    return I(grain(np.clip(a, 0, 1), .02))


def each(n, fn, name=None, size=1100):
    a = raw(n)
    if a is None: print('missing', n); return
    out(fn(a), name or n, size)


each('emma', silver, size=800); each('couple', silver, size=800); each('couplew', silver, size=1000)
each('may', lambda a: silver(a, False), size=800)
for i in range(8): each(f'p{i}', lambda a, i=i: silver(a, i % 3 != 0), f'portrait{i}', 640)
for n in ['slideSign', 'slideBoy', 'slideBook', 'slideBoat', 'slideFamily', 'slideMother', 'slideScar']: each(n, slide)
each('beach', slide, 'slideBeach')
each('beach', lambda a: glimpse(a, (1.08, 1.0, .9)), 'beach'); each('beach2', lambda a: glimpse(a, (1.08, 1.0, .9)), 'beach2')
each('slideBoy', lambda a: glimpse(a, (1.08, 1.0, .9)), 'boy')
each('fire', lambda a: glimpse(a, (1.2, .85, .6), .75, 1.2))
each('ferry', lambda a: glimpse(a, (1.05, 1.0, .95), .6))
each('kiss', lambda a: glimpse(a, (1.1, .95, .85)), 'kiss'); each('meet', lambda a: glimpse(a, (1.1, .97, .88)), 'meet')
each('couplew', lambda a: glimpse(A(silver(a, True, False)), (1.05, 1, .92)), 'couplev')
each('knife', lambda a: glimpse(a, (1.25, .7, .65), .8))
for i in range(3): each(f'window{i}', lambda a: I(soft(levels(a, 1, 99.9, .85), 1.2)), size=768)

# the case board and the file spread on a table
def board(w, h, seed, name, desk=False):
    import kit, papers
    from papers import P
    kit.scale(3); R = random.Random(seed)
    t = Tile(w, h, bg='#3a2a1c' if desk else '#7a5c3c', seed=seed); t.grain(.2, 90)
    K = 3; W, H = w * K, h * K; base = t.im.convert('RGBA')
    def load(n):
        p = f'{OUTD}/{n}.webp'; return Image.open(p).convert('RGBA') if os.path.exists(p) else None
    def lay(im, cx, cy, ww, rot):
        if im is None: return
        im = im.resize((int(ww * K), int(ww * K * im.height / im.width)), Image.LANCZOS).rotate(rot, Image.BICUBIC, expand=True)
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.putalpha(im.getchannel('A').point(lambda v: v * .5)); sh = sh.filter(ImageFilter.GaussianBlur(5))
        x, y = int(cx * K - im.width / 2), int(cy * K - im.height / 2)
        base.alpha_composite(sh, (max(0, x + 6), max(0, y + 8))) if x + 6 >= 0 and y + 8 >= 0 else None
        base.paste(im, (x, y), im)
    pics = [f'portrait{i}' for i in (0, 1, 2, 4, 5, 7)] + ['may', 'portrait0']  # the victims are all women; docs = ['letter0', 'letter1', 'letter2', 'letter3', 'news0', 'news1', 'news2', 'print']
    if desk:
        lay(load('citymap'), w * .3, h * .5, w * .6, 4); lay(load('letter0'), w * .72, h * .45, w * .3, -6); lay(load('news1'), w * .15, h * .7, w * .25, 12)
        lay(load('print'), w * .5, h * .55, w * .24, 5)
        for i, (u, v) in enumerate([(.3, .25), (.88, .8), (.62, .2), (.38, .85)]): lay(load(pics[i * 2 % 8]), w * u, h * v, w * .14, R.uniform(-15, 15))
    else:
        lay(load('citymap'), w * .5, h * .5, w * .42, 0); pins = []
        spots = [(.1, .25), (.24, .2), (.1, .72), (.25, .75), (.76, .22), (.9, .28), (.77, .74), (.91, .75), (.42, .88), (.6, .12)]
        for i, (u, v) in enumerate(spots):
            n = pics[i % 8] if i % 3 != 2 else docs[i % 8]; lay(load(n), w * u, h * v, w * (.1 if n.startswith('por') else .12), R.uniform(-7, 7)); pins.append((w * u * K, (h * v - 22) * K))
        d = ImageDraw.Draw(base)
        for i, p in enumerate(pins): d.line([p, ((w * .5 + R.uniform(-60, 60)) * K, (h * .5 + R.uniform(-40, 40)) * K)], fill=(160, 24, 24, 255), width=4)
        for x, y in pins: d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=(200, 30, 30, 255))
    out(I(vignette(A(base.convert('RGB')), .3)), name, 1280)


if os.path.exists(f'{RAW}/p0.jpg'): board(480, 270, 3, 'board'); board(420, 280, 4, 'files', True)

for i in range(4):
    p = f'{RAW}/news{i}.jpg'
    if os.path.exists(p): Image.open(p).save(f'{CACHE}/news{i}.jpg')
if os.path.exists(f'{CACHE}/news0.jpg'):
    import papers
    for i in range(4): papers.build(f'news{i}')

for i, (aid, iid, _) in enumerate(PAINTINGS):
    im = Image.open(fetch_to(f'https://www.artic.edu/iiif/2/{iid}/full/843,/0/default.jpg', f'aic{aid}.jpg')).convert('RGB')
    w, h = im.size; out(im.crop((int(w * .01), int(h * .01), int(w * .99), int(h * .99))), f'painting{i}', 800)

L = ['# Pictures', '', 'Photographs of the characters and remembered scenes were staged and rendered in the game by `tests/dark-city/pictures/`. Documents, maps, drawings and the fingertips were drawn in code.', '',
     '## Paintings: Art Institute of Chicago (CC0)', ''] + [f'- {c}, https://www.artic.edu/artworks/{a}' for a, _, c in PAINTINGS]
L += ['', '## Photograph behind the postcard: Library of Congress (public domain)', '', f'- {sources.ART["beach"][1]}, https://tile.loc.gov/storage-services/service/pnp/{sources.ART["beach"][0][4:]}', '', '## Typefaces rasterised into the pictures', '']
L += [f'- {c}' for c in dict.fromkeys(c for _, c in sources.FONTS.values())]
open(f'{OUTD}/CREDITS.md', 'w').write('\n'.join(L) + '\n')
