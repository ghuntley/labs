"""Fetches CC0 surface scans from Poly Haven and packs them for the world shader.
t_<name>_a.webp albedo, t_<name>_n.webp = normal x, normal y, roughness,
t_<name>_h.webp height for parallax occlusion mapping (white is the top of the relief).
`python textures.py --height [names]` rebuilds only the height maps."""
import io, json, os, sys, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/dungeon-crawler-carl/assets')
CACHE = os.environ.get('TEX_CACHE', '/tmp/dcc/ph')
# name: (asset, size, mean brightness or 0 to keep)
SETS = {
    'brick': ('castle_brick_02_red', 1024, 0.36), 'blocks': ('medieval_blocks_05', 1024, 0.40), 'cobble': ('cobblestone_floor_08', 1024, 0.38),
    'cinder': ('concrete_block_wall_03', 1024, 0.45), 'concrete': ('concrete_floor_02', 1024, 0.50), 'snow': ('snow_02', 512, 0.8),
    'asphalt': ('asphalt_snow', 512, 0.3), 'wood': ('medieval_wood', 512, 0.36), 'planks': ('dark_wooden_planks', 512, 0.36),
    'rust': ('rusty_metal_02', 512, 0.4), 'plate': ('metal_plate', 512, 0.4), 'tiles': ('floor_tiles_06', 512, 0),
    'walltile': ('long_white_tiles', 512, 0.7), 'plaster': ('painted_plaster_wall', 512, 0.7), 'rubber': ('rubber_tiles', 512, 0.25),
    'carpet': ('dirty_carpet', 512, 0.4),
    'marble': ('marble_01', 512, 0.6),
    'mud': ('brown_mud_02', 512, 0.3), 'cave': ('rock_face_03', 1024, 0.36), 'gravel': ('rocks_ground_02', 1024, 0.36), 'debris': ('concrete_debris', 512, 0.36),
    'ash': ('burned_ground_01', 512, 0.22), 'flags': ('monastery_stone_floor', 1024, 0.36), 'corrugated': ('container_side', 512, 0.4),
    'parquet': ('herringbone_parquet', 512, 0.4), 'lino': ('old_linoleum_flooring_01', 512, 0.5), 'panel': ('dark_paneled_wood', 512, 0.3),
    'barn': ('weathered_planks', 512, 0.36), 'bunker': ('concrete_wall_006', 512, 0.45), 'slab': ('concrete_pavement', 512, 0.45),
    'ceilgrid': ('ceiling_interior', 512, 0.6), 'citybrick': ('red_brick_03', 512, 0.36), 'grate': ('metal_grate_rusty', 512, 0.3),
}

# Surfaces whose relief is too faint to march through.
FLAT = {'marble', 'lino', 'parquet', 'plaster', 'ceilgrid'}
# Scans whose displacement is coarser than their normals: relief is rebuilt from the normal map.
FROM_NORMALS = {'plate': 0.04, 'planks': 0.02, 'wood': 0.06, 'debris': 0.08, 'gravel': 0.05, 'walltile': 0.012}
# Laid stone, brick and boards: (size of the stones in tiles, share of relief rebuilt from the normals, curve).
# Their tops are brought up to one plane, so that the relief lives in the joints and not in broad swells.
LAID = {'blocks': (0.1, 0.8, 0.8), 'brick': (0.08, 0.3, 0.8), 'cobble': (0.1, 0.3, 0.75), 'flags': (0.12, 0.6, 0.8), 'citybrick': (0.1, 0.3, 0.8),
        'cinder': (0, 0, 0.6), 'planks': (0, 0, 0.7), 'walltile': (0, 0, 0.7)}
# Surfaces whose scans carry broad swells that would swallow the fine relief: radius of the swell removed, in tiles.
SWELL = {'plate': 0.1, 'gravel': 0.2, 'ash': 0.2, 'concrete': 0.15, 'bunker': 0.15, 'wood': 0.15, 'rust': 0.15, 'slab': 0.15, 'debris': 0.2, 'asphalt': 0.1}


def get(url):
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, url.split('/')[-1] if 'api.' not in url else url.split('/')[-1] + '.json')
    if not os.path.exists(p):
        open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'dcc-asset-build'}), timeout=60).read())
    return open(p, 'rb').read()


def one(name):
    asset, size, mean = SETS[name]
    files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    def img(k, mode='RGB'):
        return np.asarray(Image.open(io.BytesIO(get(files[k]['1k']['jpg']['url']))).convert(mode).resize((size, size), Image.LANCZOS), np.float32) / 255
    dk = 'Diffuse' if 'Diffuse' in files else [k for k in files if k.lower().startswith(('diff', 'col'))][0]
    a = img(dk)
    if mean: a = np.clip(a * (mean / a.mean()), 0, 1)
    if name in ('corrugated', 'grate'):
        g = a.mean(2, keepdims=True); a = g + (a - g) * {'corrugated': 0.0, 'grate': 0.25}[name]
    if name == 'carpet': a = np.repeat(a.mean(2, keepdims=True), 3, 2) * 1.3
    if name in ('plate', 'rust'): g = a.mean(2, keepdims=True); a = g + (a - g) * (0.35 if name == 'plate' else 0.8)
    n = img('nor_dx')
    n[..., :2] += 0.5 - n[..., :2].mean((0, 1))
    if 'arm' in files:
        arm = img('arm'); r = arm[..., 1]; a = a * (0.4 + 0.6 * arm[..., :1])
    else: r = img('Rough', 'L')
    save = lambda x, s, q: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/t_{name}_{s}.webp', quality=q, method=5)
    save(a, 'a', 78); save(np.stack([n[..., 0], n[..., 1], r], -1), 'n', 80)
    return f'{name} <- {asset}'


def blur(h, r):
    """Gaussian blur that wraps around the tile."""
    n = h.shape[0]; f = np.fft.fftfreq(n); k = np.exp(-2 * (np.pi * r * n) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(h) * k))


def integrate(nr):
    """Height from an OpenGL normal map, by least squares in the frequency domain."""
    p = -nr[..., 0] / np.maximum(nr[..., 2], 0.2); q = nr[..., 1] / np.maximum(nr[..., 2], 0.2)
    w = np.fft.fftfreq(nr.shape[0]) * 2 * np.pi; wx, wy = w[None, :], w[:, None]; d = wx ** 2 + wy ** 2; d[0, 0] = 1
    z = (-1j * wx * np.fft.fft2(p) - 1j * wy * np.fft.fft2(q)) / d; z[0, 0] = 0
    return np.real(np.fft.ifft2(z))


def level(h, r, keep=0.25):
    """Depth below the envelope of the nearby tops."""
    from scipy.ndimage import maximum_filter
    top = blur(maximum_filter(h, size=int(r * h.shape[0]) | 1, mode='wrap'), r * 0.6)
    return h - top + keep * (top - top.mean())


def shoulder(h, curve):
    lo, hi = np.percentile(h, [1.5, 90]); x = np.clip((h - lo) / (hi - lo), 0, 1.3)
    return np.where(x > 0.8, 0.8 + 0.2 * np.tanh((x - 0.8) / 0.25), x) ** curve


def height(name):
    if name in FLAT: return f'{name}: flat'
    asset, size, _ = SETS[name]
    files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    im = Image.open(io.BytesIO(get(files['Displacement']['1k']['png']['url'])))
    h = np.asarray(im, np.float64); h = h / (65535 if im.mode.startswith('I') else 255)
    if h.ndim == 3: h = h[..., 0]
    if name == 'tiles':  # grout lines between four by four tiles
        t = (np.arange(1024) + 0.5) / 256; e = np.abs(t - np.round(t)) * 256
        h = np.clip((np.minimum(e[:, None], e[None, :]) - 1.5) / 5, 0, 1); h = h * h * (3 - 2 * h)
    elif name in FROM_NORMALS:
        nr = np.asarray(Image.open(io.BytesIO(get(files['nor_gl']['1k']['jpg']['url']))).convert('RGB'), np.float64) / 255 * 2 - 1
        g = integrate(nr); g = g - blur(g, FROM_NORMALS[name])
        if name == 'gravel':  # keep the broad shapes of the larger rocks
            b = h - blur(h, 0.1); g = g / g.std() + 0.8 * b / b.std()
        h = g
    elif name in LAID:
        r, mix, _ = LAID[name]
        if r: h = level(h, r)
        if mix:
            nr = np.asarray(Image.open(io.BytesIO(get(files['nor_gl']['1k']['jpg']['url']))).convert('RGB'), np.float64) / 255 * 2 - 1
            g = integrate(nr); g = g - blur(g, r * 0.4); h = h / h.std() + mix * g / g.std()
    elif name in SWELL: h = h - blur(h, SWELL[name])
    h = blur(h, 0.0012)  # a touch of smoothing keeps the march from stair-stepping
    if name in LAID: h = shoulder(h, LAID[name][2])
    else:
        lo, hi = np.percentile(h, [0.5, 98.5])
        h = np.clip((h - lo) / (hi - lo), 0, 1)
    n = 512 if size >= 1024 else 256
    if name in ('grate', 'corrugated', 'panel', 'citybrick', 'barn', 'plate', 'walltile', 'tiles', 'planks'): n = 512
    out = Image.fromarray((h * 255 + 0.5).astype(np.uint8)).resize((n, n), Image.LANCZOS)
    out.save(f'{OUT}/t_{name}_h.webp', quality=82, method=6)
    return f'{name} height {n}px, mean {h.mean():.2f}'


if __name__ == '__main__':
    only = '--height' in sys.argv; names = [a for a in sys.argv[1:] if a != '--height'] or SETS
    with cf.ThreadPoolExecutor(6) as ex:
        for r in ex.map(lambda n: height(n) if only else one(n) + '; ' + height(n), names): print(r)
