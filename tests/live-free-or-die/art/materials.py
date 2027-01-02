# python3 materials.py <outdir> : packs scanned PBR sets (CC0, Poly Haven) for the game's props and ground.
# <name>_a.webp holds base colour; <name>_n.webp holds normal x, normal y and roughness;
# <name>_h.webp holds the height that parallax occlusion mapping marches through.
import sys, os
import json
import numpy as np
from scipy import ndimage
from PIL import Image
from fetch import CACHE, get

SETS = {'snow': 'snow_02', 'leaves': 'forest_leaves_04', 'aerial': 'aerial_grass_rock', 'crag': 'rock_face_03', 'bark': 'pine_bark', 'cliff': 'cliff_side', 'timber': 'rough_wood',
        'steel': 'metal_plate_02', 'wood': 'walnut_veneer', 'grass': 'leafy_grass', 'mud': 'aerial_ground_rock', 'plate': 'metal_plate'}


def load(src, k, n):
    return np.asarray(Image.open(f'{CACHE}/tex/{src}/{k}.jpg').convert('RGB').resize((n, n), Image.LANCZOS))


HDRI = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'dusk': 'belfast_sunset_puresky', 'night': 'qwantani_moonrise_puresky', 'overcast': 'kloofendal_overcast_puresky',
        'studio': 'studio_small_09', 'hangar': 'empty_warehouse_01', 'neon': 'neon_photostudio'}
RANGE = 32.0


def read_hdr(path):
    """Radiance RGBE reader."""
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, H, _, W = b[i:j].split(); H, W = int(H), int(W); i = j + 1
    img = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        i += 4; row = bytearray()
        while len(row) < W * 4:
            c = b[i]; i += 1
            if c > 128: row += bytes([b[i]]) * (c - 128); i += 1
            else: row += b[i:i + c]; i += c
        img[y] = np.frombuffer(bytes(row), np.uint8).reshape(4, W).T
    return img[..., :3] * np.ldexp(1.0, img[..., 3].astype(int) - 136)[..., None]


def hdri(name, src, out):
    """Stores an HDRI as RGBM, normalised so that its mean is 0.5. The multiplier sits in the lower half."""
    d = f'{CACHE}/hdri'; os.makedirs(d, exist_ok=True)
    f = json.load(open(get(f'https://api.polyhaven.com/files/{src}', f'{d}/{src}.json')))
    a = read_hdr(get(f['hdri']['1k']['hdr']['url'], f'{d}/{src}.hdr'))
    a = a.reshape(256, 2, 512, 2, 3).mean((1, 3))
    a = np.minimum(a, np.percentile(a, 99.9) * 4); a = np.clip(a * 0.5 / a.mean(), 0, RANGE)
    m = np.ceil(np.clip(a.max(-1) / RANGE, 1 / 255, 1) * 255) / 255
    rgb = a / (m[..., None] * RANGE)
    Image.fromarray((np.vstack([rgb, np.repeat(m[..., None], 3, 2)]) * 255 + .5).astype(np.uint8)).save(f'{out}/env_{name}.webp', lossless=True, method=6)
    print(name, os.path.getsize(f'{out}/env_{name}.webp') // 1024, 'KB')


def decals(out):
    """A 4x4 sheet of hull markings: r paint, g accent paint, b grime."""
    from PIL import ImageDraw, ImageFont
    import random, glob
    R = random.Random(4); C = 256; im = Image.new('RGB', (C * 4, C * 4)); g = ImageDraw.Draw(im)
    fonts = glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True)
    F = lambda s: ImageFont.truetype(fonts[0], s) if fonts else ImageFont.load_default(s)
    W, A = (255, 0, 0), (0, 255, 0)
    for k in range(16):
        x, y = k % 4 * C, k // 4 * C; kind = k % 8
        if kind == 0: g.text((x + 20, y + 70), f'{R.randint(1, 99):02d}', font=F(110), fill=W)
        elif kind == 1:
            for i in range(7): g.polygon([(x + 16 + i * 32, y + 150), (x + 40 + i * 32, y + 106), (x + 56 + i * 32, y + 106), (x + 32 + i * 32, y + 150)], fill=A)
        elif kind == 2:
            for i, t in enumerate(['NO STEP', 'VENT', 'LFD-04', 'CAUTION'][:3 if k < 8 else 4][k // 8:]): g.text((x + 24, y + 80 + i * 36), t, font=F(28), fill=W)
        elif kind == 3: g.polygon([(x + 128, y + 60), (x + 200, y + 190), (x + 56, y + 190)], outline=A, width=12); g.rectangle((x + 122, y + 105, x + 134, y + 155), fill=A); g.rectangle((x + 122, y + 163, x + 134, y + 175), fill=A)
        elif kind == 4:
            for i in range(3): g.line([(x + 50 + i * 55, y + 80), (x + 95 + i * 55, y + 128), (x + 50 + i * 55, y + 176)], fill=A, width=18)
        elif kind == 5: g.ellipse((x + 58, y + 58, x + 198, y + 198), outline=W, width=10); g.polygon([(x + 128, y + 80), (x + 165, y + 165), (x + 128, y + 145), (x + 91, y + 165)], fill=A)
        elif kind == 6:
            g.rectangle((x + 30, y + 60, x + 226, y + 196), outline=W, width=5)
            for i in range(5): g.rectangle((x + 45, y + 78 + i * 22, x + 45 + R.randint(50, 160), y + 88 + i * 22), fill=W)
        else: g.text((x + 16, y + 100), 'APOLLO' if k < 8 else 'TROY', font=F(52), fill=W)
    a = np.asarray(im).astype(np.float32) / 255
    from noise import spectral, norm01
    wear = norm01(spectral(1024, 1.6, 77, lo=16)); a[..., :2] *= np.clip((wear - 0.25) * 4, 0, 1)[..., None]
    st = norm01(spectral(1024, 2.2, 78, lo=6, aniso=(5, 0.6))); a[..., 2] = np.clip((st - 0.5) * 2.5, 0, 1)
    Image.fromarray((a * 255).astype(np.uint8)).save(f'{out}/decals.webp', quality=85, method=6)


def painted(out):
    """Sets painted here: the sawn end of a log, and forest canopy seen from the air."""
    from noise import spectral, worley, norm01, warp, normal_map, to8
    n = 512; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    wob = spectral(n, 3, 5, lo=2) * .03; r = np.sqrt((x - .06) ** 2 + (y + .04) ** 2) + wob; a = np.arctan2(y, x)
    ring = (np.sin(r * 95 + spectral(n, 3, 6, lo=2) * 2) * .5 + .5) ** 3
    saw = spectral(n, 1.5, 7, lo=20, aniso=(8, .5)) * .04
    crack = np.zeros_like(r)
    for t in (.4, 2.3, 4.1): crack = np.maximum(crack, np.clip(1 - np.abs(np.angle(np.exp(1j * (a - t + wob * 2)))) * r * 90, 0, 1) * (r < .75))
    heart = np.clip(1 - r * 1.6, 0, 1)[..., None]
    col = (np.array([.78, .62, .42]) * (1 - heart) + np.array([.62, .42, .25]) * heart) * (1 - .22 * ring - .7 * crack + saw)[..., None]
    col = np.where((r > .97)[..., None], np.array([.25, .18, .12]), col)
    def put(name, col, h, rough, s):
        nm = normal_map(h, s)
        Image.fromarray(to8(col)).save(f'{out}/{name}_a.webp', quality=82, method=6)
        Image.fromarray(to8(np.stack([nm[..., 0], nm[..., 1], rough], -1))).save(f'{out}/{name}_n.webp', quality=82, method=6)
        Image.fromarray(to8(norm01(h))).save(f'{out}/{name}_h.webp', quality=85, method=6)
    put('grain', col, -ring * .3 - crack + saw * 3, np.full_like(r, .75), 3)
    # canopy: r crown shade, g species of each crown, b height. Crowns of many sizes overlap.
    rng = np.random.default_rng(3); h = np.zeros((n, n)); sp = np.zeros((n, n)); grove = norm01(spectral(n, 3, 12, lo=2))
    for _ in range(2600):
        cx, cy = rng.integers(0, n, 2); r = rng.uniform(5, 13) * (.7 + .6 * grove[cy, cx]); R = int(r * 1.4) + 1
        o = np.arange(-R, R + 1); yy, xx = np.meshgrid(o, o, indexing='ij'); ang = np.arctan2(yy, xx); ph = rng.uniform(0, 6.3, 3)
        wob = 1 + .14 * np.sin(ang * 5 + ph[0]) + .1 * np.sin(ang * 8 + ph[1]) + .07 * np.sin(ang * 13 + ph[2])
        d = np.hypot(xx, yy) / (r * wob); top = rng.uniform(.6, 1.) * (.6 + r / 30)
        c = np.sqrt(np.clip(1 - d ** 2, 0, 1)) * top
        ix = np.ix_((cy + o) % n, (cx + o) % n); cur = h[ix]; win = c > cur
        h[ix] = np.where(win, c, cur); sp[ix] = np.where(win, np.clip(.55 * grove[cy, cx] + .45 * rng.random() + rng.normal(0, .05), 0, 1), sp[ix])
    leaf = spectral(n, 1.6, 11, lo=40); h = norm01(h + .06 * leaf * (h > 0))
    occ = np.clip(1 + (h - ndimage.gaussian_filter(h, 5, mode='wrap')) * 3, 0, 1.4)
    nm = normal_map(ndimage.gaussian_filter(h, 1, mode='wrap'), 7)
    Image.fromarray(to8(np.stack([nm[..., 0], nm[..., 1], h], -1))).save(f'{out}/canopy_n.webp', quality=85, method=6)
    Image.fromarray(to8(np.stack([np.clip((.35 + .5 * h) * occ, 0, 1), norm01(sp), h], -1))).save(f'{out}/canopy_a.webp', quality=85, method=6)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name, src in SETS.items():
        if sys.argv[2:] and name not in sys.argv[2:]: continue
        n = 512
        Image.fromarray(load(src, 'Diffuse', n)).save(f'{out}/{name}_a.webp', quality=80, method=6)
        nm = load(src, 'nor_gl', n); r = load(src, 'Rough', n)[..., 0]
        Image.fromarray(np.stack([nm[..., 0], nm[..., 1], r], -1)).save(f'{out}/{name}_n.webp', quality=80, method=6)
        f = json.load(open(f'{CACHE}/tex/{src}/files.json'))
        if 'Displacement' in f:
            get(f['Displacement']['1k']['jpg']['url'], f'{CACHE}/tex/{src}/disp.jpg'); h = load(src, 'disp', n)[..., 0] / 255.
        else: h = ndimage.gaussian_filter(load(src, 'Diffuse', n).mean(-1) / 255., 2, mode='wrap')
        lo, hi = np.percentile(h, [1, 99]); h = ndimage.gaussian_filter(np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1), 0.8, mode='wrap')
        Image.fromarray((h * 255).astype(np.uint8)).save(f'{out}/{name}_h.webp', quality=85, method=6)
        print(name, sum(os.path.getsize(f'{out}/{name}_{k}.webp') for k in 'anh') // 1024, 'KB')
    painted(out)
    if sys.argv[2:]: sys.exit()
    decals(out)
    for n, src in HDRI.items(): hdri(n, src, out)
