"""Lighting probes, surface imperfections and decals.
  hdri_<name>.webp  Poly Haven HDRIs, sun clamped, encoded as sqrt(c/8)
  grime.webp        r smudges, g scratches, b speckle
  decals.webp       4x4 atlas of stencils, stains, moss, scorch and cracks"""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from fetch import get, CACHE
from pack import OUT, HERE, save_img
from noise import spectral, worley, norm01, warp

HDRI = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'gold': 'qwantani_sunset_puresky', 'dusk': 'qwantani_dusk_2_puresky',
        'night': 'qwantani_moon_noon_puresky', 'storm': 'kloofendal_overcast_puresky', 'woods': 'mossy_forest', 'hangar': 'empty_warehouse_01'}


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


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



def probes():
    meta = {}
    for name, a in HDRI.items():
        f = json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{CACHE}/{a}/files.json')))
        img = read_hdr(get(f['hdri']['1k']['hdr']['url'], f'{CACHE}/{a}/1k.hdr')).astype(np.float32)
        h, w = img.shape[:2]
        img = img.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3)); h, w = img.shape[:2]
        L = img.mean(-1); y, x = np.unravel_index(np.argmax(ndimage.uniform_filter(L, 5)), L.shape)
        img = img * (0.4 / np.median(L[:h // 2]))
        if a.endswith('puresky'): img[h // 2:] = img[:h // 2][::-1] * 0.8  # the Smoke Ring has sky below as well
        img = np.minimum(img, 8)
        save_img(np.sqrt(img / 8), f'tex/hdri_{name}.webp', 88)
        meta[name] = round(x / w, 3)
    return meta


def grime():
    n = 512; r = np.random.default_rng(5)
    smudge = norm01(warp(spectral(n, 2.4, 31, lo=2), spectral(n, 3, 32, lo=2) * 20, spectral(n, 3, 33, lo=2) * 20))
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im)
    for _ in range(160):
        x, y = r.uniform(0, n, 2); a = r.normal(0.6, 0.5) if r.random() < .7 else r.uniform(0, 6.3); L = r.uniform(10, 90); bend = r.normal(0, 0.01)
        pts = [(x + math.cos(a + bend * t) * t, y + math.sin(a + bend * t) * t) for t in np.linspace(0, L, 8)]
        v = int(r.uniform(80, 255))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([(p[0] + ox, p[1] + oy) for p in pts], fill=v, width=1)
    scr = np.asarray(im.filter(ImageFilter.GaussianBlur(0.5)), np.float32) / 255 * 1.6
    d1, _, _ = worley(n, 40, 34)
    speck = np.clip(ss(0.3, 0.05, d1) * ss(-0.3, 1, spectral(n, 2, 35, lo=3)) + 0.4 * norm01(spectral(n, 1.2, 36, lo=40)), 0, 1)
    save_img(np.stack([smudge, np.clip(scr, 0, 1), speck], -1), 'tex/grime.webp', 85)


def decals():
    S = 256; r = np.random.default_rng(8); y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; rad = np.hypot(x, y)
    font = lambda k: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', k)
    tiles = []
    def nz(seed, beta=2.2, lo=2): return spectral(S, beta, seed, lo=lo)
    def worn(a, seed, k=0.6): return a * ss(-1.6, -0.4, nz(seed, 1.6, 6) + (1 - k) * 2)
    def put(col, a):
        col = np.broadcast_to(np.asarray(col, float), (S, S, 3)); edge = ss(1, 0.9, np.maximum(abs(x), abs(y)))
        tiles.append(np.dstack([col, np.clip(a * edge, 0, 1)]))
    def draw(fn):
        im = Image.new('L', (S, S)); fn(ImageDraw.Draw(im)); return np.asarray(im, float) / 255
    def text(t, k=90): return draw(lambda d: d.text((S / 2, S / 2), t, 255, font(k), anchor='mm'))
    put((.12, .12, .14), worn(text('C-6', 110), 1))                                   # 0 hull number
    put((.15, .15, .17), worn(text('DISCIPLINE', 36) + draw(lambda d: d.rectangle([20, 160, 236, 168], 255)), 2))  # 1
    stripe = ((x + y) * 4 % 1 < .5) & (abs(y) < .3) & (abs(x) < .95)
    put(np.where(stripe[..., None], [.95, .7, .1], [.08, .08, .08]), worn(((abs(y) < .3) & (abs(x) < .95)) * 1., 3, .4))  # 2 hazard
    tri = draw(lambda d: (d.polygon([(128, 30), (230, 210), (26, 210)], outline=255, width=16), d.text((128, 150), '!', 255, font(110), anchor='mm')))
    put((.95, .65, .1), worn(tri, 4, .4))                                             # 3 warning
    put((.8, .8, .75), worn(draw(lambda d: (d.polygon([(40, 128), (120, 60), (120, 105), (220, 105), (220, 150), (120, 150), (120, 196)], 255))), 5))  # 4 arrow
    put((.3, .42, .6), .75 * worn(draw(lambda d: (d.ellipse([30, 30, 226, 226], outline=255, width=14), d.text((128, 128), 'L', 255, font(120), anchor='mm'))), 6))  # 5 navy roundel
    put((.6, .25, .18), .75 * worn(draw(lambda d: [d.line([(128 + math.cos(a) * 20, 128 + math.sin(a) * 20), (128 + math.cos(a) * 100, 128 + math.sin(a) * 100)], 255, 22) for a in (1.57, 3.67, 5.76)]), 7))  # 6 triune mark
    put((.9, .9, .85), worn(draw(lambda d: [d.rectangle([40, 70 + i * 24, 40 + r.integers(60, 176), 82 + i * 24], 255) for i in range(5)]), 8, .3))  # 7 stencil block
    n1 = nz(9); put(np.dstack([n1 * 0 + .05, n1 * 0 + .04, n1 * 0 + .035]), ss(1, .2, rad + n1 * .18) * .9)  # 8 scorch
    n2 = nz(10, 2.6); g = norm01(nz(11, 1.4, 10)); m = ss(.95, .3, rad + n2 * .3)
    d1, _, _ = worley(S, 18, 17); tuft = ss(.7, .1, d1)
    put(np.dstack([.16 + .12 * g + .06 * tuft, .2 + .14 * g + .08 * tuft, .07 + .04 * g]), ss(.2, .6, m + (g - .5) * .8 + (tuft - .4) * .4) * .9)  # 9 moss
    n3 = nz(12, 2.4); d3, _, _ = worley(S, 14, 18)
    put(np.dstack([.42 + .1 * g, .45 + .1 * g, .36 + .06 * g]), ss(.1, .35, n3 * .5 + .55 - rad) * ss(.75, .4, d3 + (g - .5) * .5) * .7)  # 10 lichen
    st = spectral(S, 2, 13, lo=3, aniso=(1, 8)); put((.1, .08, .06), ss(.2, 1.5, st) * ss(1, -.6, y) * ss(1, .5, abs(x)) * .7)  # 11 drips
    def crack(d):
        def br(px, py, a, L, w):
            for _ in range(int(L)):
                a += r.normal(0, .35); qx, qy = px + math.cos(a) * 8, py + math.sin(a) * 8; d.line([px, py, qx, qy], 255, max(1, int(w))); px, py = qx, qy; w *= .93
                if r.random() < .12 and w > 2: br(px, py, a + r.choice([-1, 1]) * .8, L * .5, w * .7)
        for i in range(6): br(128, 128, i * 1.05, 16, 6)
    put((.04, .03, .02), draw(crack) * .9)                                            # 12 cracks
    n4 = nz(14, 2); put((.4, .2, .08), ss(.8, .3, rad + n4 * .3) * .7)                # 13 rust bloom
    put((.8, .75, .62), .8 * worn(draw(lambda d: [d.line([(70 + i * 28, 70), (64 + i * 28, 186)], 255, 9) for i in range(4)] + [d.line([(50, 170), (200, 90)], 255, 9)]), 15, .3))  # 14 tally
    n5 = nz(16, 2.6); put((.25, .12, .05), ss(.7, .4, rad + n5 * .3) * .6 * (0.5 + .5 * g))  # 15 sap stain
    A = np.zeros((S * 4, S * 4, 4))
    for i, t in enumerate(tiles): A[i // 4 * S:i // 4 * S + S, i % 4 * S:i % 4 * S + S] = t
    save_img(A, 'tex/decals.webp', 85)


if __name__ == '__main__':
    import sys
    grime(); decals()
    if 'flat' in sys.argv: sys.exit()
    meta = probes()
    open(os.path.join(HERE, '../../../games/integral-trees/js/gfx/probes.js'), 'w').write('// Where the sun sits across each HDRI, written by tests/integral-trees/art/detail.py.\nexport const PROBES = ' + json.dumps(meta) + ';\n')
    print(meta)
