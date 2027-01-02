"""Ground textures, skies and generated effect textures.
python textures.py   (needs numpy, scipy, pillow, opencv-python-headless)"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from common import *
from noise import spectral, worley, norm01, warp

TEX = {
    'grass': 'forrest_ground_01', 'meadow': 'leafy_grass', 'forest': 'forest_ground_04', 'mud': 'brown_mud_02',
    'dirt': 'dirt_aerial_03', 'soil': 'farm_soil', 'rock': 'rock_face_03', 'crag': 'aerial_rocks_02', 'cliff': 'cliff_side',
    'sand': 'aerial_sand', 'dune': 'coast_sand_01', 'hardpan': 'dry_ground_rocks', 'redsand': 'red_laterite_soil_stones',
    'snow': 'snow_field_aerial', 'ash': 'burned_ground_01', 'road': 'asphalt_02', 'rubble': 'rubble', 'tarmac': 'hangar_concrete_floor',
}
GROUND = ['grass', 'meadow', 'forest', 'mud', 'dirt', 'soil', 'rock', 'crag', 'cliff', 'sand', 'dune', 'hardpan', 'redsand', 'snow', 'ash', 'road', 'rubble', 'tarmac']
SKY = {'day': 'kloofendal_38d_partly_cloudy_puresky', 'golden': 'evening_road_01_puresky', 'dawn': 'kloppenheim_06_puresky',
       'dusk': 'belfast_sunset_puresky', 'overcast': 'overcast_soil_puresky', 'storm': 'kloppenheim_03_puresky',
       'smoke': 'scythian_tombs_puresky', 'fog': 'kloofendal_misty_morning_puresky', 'night': 'kloppenheim_02_puresky', 'clear': 'wasteland_clouds_puresky'}


def one(name):
    f = ph_tex(TEX[name]); n = 1024 if name in GROUND else 512
    a = rd(f['a'], n); m = 512
    nr = rd(f['n'], m)
    arm = rd(f['arm'], n) if 'arm' in f else np.ones((n, n, 3), np.float32)
    a = a * (0.6 + 0.4 * arm[..., :1])
    h = rd(f['d'], m, 'L') if 'd' in f else rd(f['a'], m, 'L')
    h = norm01(h - ndimage.gaussian_filter(h, 60, mode='wrap') * .6)
    if name == 'concrete':
        L = a.mean(-1, keepdims=True); a = np.clip((L + (a - L) * .3) * (.62 / L.mean()), 0, 1); a = np.clip((a - .62) * 1.6 + .62, 0, 1)
    save(a, f'tex/{name}.webp', 74)
    save(np.stack([nr[..., 0], nr[..., 1], h], -1), f'tex/{name}_n.webp', 72)
    return name, [round(float(c), 3) for c in lin(a).reshape(-1, 3).mean(0)]


def sky(name):
    img = cv2.imread(ph_hdri(SKY[name]), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    img = cv2.resize(img, (2048, 1024), interpolation=cv2.INTER_AREA)
    L = img.mean(-1); h, w = L.shape
    y, x = np.unravel_index(np.argmax(ndimage.uniform_filter(L[:h // 2 + 8], 9)), L.shape)
    k = 0.35 / np.median(L[:h // 2]); img = img * k
    sun = img[max(0, y - 6):y + 6, max(0, x - 6):x + 6].reshape(-1, 3).mean(0)
    up = np.minimum(img[:h // 2 + 16], 6)
    hor = np.minimum(img[h // 2 - 40:h // 2 - 4], 3).reshape(-1, 3).mean(0)
    zen = np.minimum(img[:h // 4], 3).reshape(-1, 3).mean(0)
    save(np.sqrt(np.clip(up / 6.0, 0, 1)), f'tex/sky_{name}.webp', 86)
    r = lambda v: [round(float(c), 3) for c in v]
    return name, dict(u=round(x / w, 4), el=round(float((.5 - y / h) * np.pi), 3), sun=r(sun / sun.max()), hor=r(hor), zen=r(zen))


def noise():
    n = 512
    c = warp(spectral(n, 2.6, 11, lo=2), spectral(n, 3, 12, lo=2) * 25, spectral(n, 3, 13, lo=2) * 25)
    w1 = sum((1 - worley(n, k, 20 + k)[0]) / (i + 1) for i, k in enumerate((6, 12, 24)))
    save(np.stack([norm01(c), norm01(w1 + .3 * c), norm01(spectral(n, 1.6, 14, lo=8))], -1), 'tex/noise.webp', 90)
    # camouflage fields: three independent blobby masks
    cam = [norm01(warp(spectral(n, 3.2, 30 + i, lo=2, hi=24), spectral(n, 3, 40 + i, lo=3) * 18, spectral(n, 3, 50 + i, lo=3) * 18)) for i in range(3)]
    save(np.stack(cam, -1), 'tex/camo.webp', 90)
    # hull detail: r = grime, g = scratches/chips, b = fine panel noise
    g = norm01(.6 * spectral(n, 2.2, 61, lo=3) + .5 * spectral(n, 2.0, 62, lo=4, aniso=(1, 6)))
    chips = ss(1.5, 2.1, spectral(n, 1.4, 63, lo=10) + .6 * spectral(n, 2.5, 64, lo=3))
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); rng = np.random.default_rng(5)
    for _ in range(140):
        x, y = rng.random(2) * n; a = rng.normal(0, .5); l = rng.uniform(8, 60)
        d.line([x, y, x + np.cos(a) * l, y + np.sin(a) * l], fill=int(rng.uniform(80, 255)), width=1)
    chips = np.maximum(chips, np.asarray(im, np.float32) / 255)
    save(np.stack([g, chips, norm01(spectral(n, 1.2, 65, lo=16))], -1), 'tex/wear.webp', 88)


def puffs():
    """4x4 atlas of lit smoke puffs. r,g = normal xy, b = thickness; alpha = coverage."""
    n = 256; A = np.zeros((1024, 1024, 4), np.float32)
    y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    for i in range(16):
        rng = np.random.default_rng(100 + i)
        hgt = np.zeros((n, n))
        for _ in range(26 if i < 12 else 14):
            a = rng.uniform(0, 6.28); r = rng.uniform(0, .5) * (1 if i < 12 else 1.2); s = rng.uniform(.16, .36)
            cx, cy = np.cos(a) * r, np.sin(a) * r
            hgt = np.maximum(hgt, np.sqrt(np.clip(1 - ((x - cx) ** 2 + (y - cy) ** 2) / s ** 2, 0, 1)) * s * 2.2 + 0) + .02 * (hgt > 0)
        nz = warp(spectral(n, 2.4, 200 + i, lo=3), spectral(n, 3, 300 + i, lo=3) * 14, spectral(n, 3, 400 + i, lo=3) * 14)
        fine = spectral(n, 1.8, 500 + i, lo=10)
        rad = np.sqrt(x * x + y * y)
        base = ndimage.gaussian_filter(hgt, 5)
        dens = base + .16 * nz + .05 * fine - .1
        dens *= ss(1.0, .7, rad)
        alpha = ss(0.0, .38 if i < 12 else .6, dens)
        H = ndimage.gaussian_filter(np.clip(dens, 0, 2), 3) + (1 - rad) * .5
        gy, gx = np.gradient(H * 60)
        nx, ny, nzv = -gx, gy, np.ones_like(gx)
        l = np.sqrt(nx ** 2 + ny ** 2 + 1)
        t = np.stack([nx / l * .5 + .5, ny / l * .5 + .5, np.clip(dens, 0, 1), alpha], -1)
        A[(i // 4) * n:(i // 4 + 1) * n, (i % 4) * n:(i % 4 + 1) * n] = t
    save(A, 'tex/puffs.webp', 85, exact=True)


if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex:
        alb = dict(ex.map(one, TEX)); skies = dict(ex.map(sky, SKY))
    noise(); puffs()
    os.makedirs(f'{GAME}/js/gfx', exist_ok=True)
    open(f'{GAME}/js/gfx/baked.js', 'w').write('// Measured by tests/hammers-slammers/art/textures.py\n'
        f'export const ALBEDO = {json.dumps(alb)};\nexport const SKIES = {json.dumps(skies)};\n')
    print(skies)
