"""Sharper versions of the shared surfaces that cover the most of the screen, rebuilt from their
Poly Haven scans (CC0). Colour is matched to the surface each one replaces, so existing tints hold.
  python hero.py [name ...]"""
import os, sys, io, subprocess, json
import numpy as np
from PIL import Image
from scipy import ndimage
from concurrent.futures import ProcessPoolExecutor

from fetch import tex, TEX
from pack import OUT, HERE, save_img
from noise import norm01
from textures import blur, cavity, rd, integrate

HERO = {
    'wood': 'oak_veneer_01', 'brick': 'red_brick_03', 'paving': 'concrete_pavement', 'plaster': 'beige_wall_001',
    'asphalt': 'clean_asphalt', 'carpet': 'dirty_carpet', 'facade': 'concrete_tile_facade', 'granite': 'granite_tile',
    'metal': 'blue_metal_plate', 'darkwood': 'wood_table_worn', 'oldplaster': 'worn_plaster_wall', 'soil': 'farm_soil',
    'tiles': 'long_white_tiles', 'terrazzo': 'terrazzo_tiles', 'greytiles': 'large_grey_tiles',
}
TEX.update(HERO)
BASE = '1a245128'
FINE = {'carpet', 'soil', 'terrazzo', 'paving', 'brick', 'asphalt'}  # busy grain that costs the most to store
RELIEF = {'brick', 'paving', 'asphalt', 'carpet', 'facade', 'granite', 'metal', 'oldplaster', 'soil', 'tiles', 'terrazzo', 'greytiles'}


def old(name):
    root = os.path.normpath(os.path.join(HERE, '../../..'))
    b = subprocess.run(['git', '-C', root, 'show', f'{BASE}:games/the-dark-forest/assets/tex/{name}.webp'], capture_output=True, check=True).stdout
    return np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), np.float32) / 255


def put(a, name, q):
    p = f'{OUT}/tex/{name}.webp'
    if os.path.exists(p): os.remove(p)
    save_img(a, p, q); return os.path.getsize(p)


def one(name):
    f = tex(name); n, m = 1024, 1024
    a = rd(f['a'], n); nr = rd(f['n'], m)
    arm = rd(f['arm'], m) if 'arm' in f else np.dstack([np.ones((m, m)), rd(f['r'], m, 'L') if 'r' in f else np.full((m, m), 0.8), np.zeros((m, m))])
    ao, ro = arm[..., 0], arm[..., 1]
    a = a * (0.6 + 0.4 * ao)[..., None]
    o, on = old(name), old(name + '_n')
    # keep the old colour and contrast
    sat = lambda x: (x.max(-1) - x.min(-1)).mean()
    if sat(o) < sat(a) * 0.5: L = a.mean(-1, keepdims=True); a = L + (a - L) * 0.15
    mu, sd, mu0, sd0 = a.mean((0, 1)), a.std((0, 1)), o.mean((0, 1)), o.std((0, 1))
    a = np.clip((a - mu) * np.clip(sd0 / np.maximum(sd, 1e-3), 0.6, 1.6) + mu0, 0, 1)
    ro = np.clip((ro - ro.mean()) * np.clip(on[..., 2].std() / max(ro.std(), 1e-3), 0.5, 2) + on[..., 2].mean(), 0, 1)
    k = np.clip(on[..., :2].std() / max(nr[..., :2].std(), 1e-3), 0.7, 1.8)
    nxy = np.clip((nr[..., :2] - 0.5) * k + 0.5, 0, 1)
    half = lambda x: x.reshape(512, 2, 512, 2, 3).mean((1, 3))
    N3 = np.dstack([nxy, ro])
    size = put(a, name, 76 if name in FINE else 82) + put(half(N3) if name in FINE else N3, name + '_n', 82)
    if name in RELIEF:
        h = rd(f['d'], m, 'L') if 'd' in f else np.zeros((m, m))
        if np.ptp(np.percentile(h, [1, 99])) < 0.02: h = integrate(nr)
        h = blur(norm01(norm01(h, 1, 99) - 0.6 * blur(norm01(h, 1, 99), m / 8), 1, 99.5), 1.0)
        H = np.stack([h, np.minimum(ao, 0.3 + 0.7 * cavity(h, 3)), np.zeros_like(h)], -1)
        size += put(H.reshape(512, 2, 512, 2, 3).mean((1, 3)), name + '_h', 86)
    print(name, size // 1000, 'kB', flush=True)
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    return name, [round(float(v), 3) for v in lin.reshape(-1, 3).mean(0)]


if __name__ == '__main__':
    path = os.path.join(HERE, '../../../games/the-dark-forest/js/gfx/baked.js'); lines = open(path).read().split('\n')
    i = next(i for i, l in enumerate(lines) if l.startswith('export const ALBEDO'))
    A = json.loads(lines[i].split('=', 1)[1].strip().rstrip(';'))
    with ProcessPoolExecutor(3) as ex: A.update(dict(ex.map(one, sys.argv[1:] or list(HERO))))
    lines[i] = f'export const ALBEDO = {json.dumps(A)};'; open(path, 'w').write('\n'.join(lines))
