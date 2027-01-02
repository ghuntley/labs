"""Scanned ground and paving for outdoor places, from Poly Haven (CC0), written to assets/outdoors/.

  python outdoors_ground.py [OUT_DIR [name,name]]

Each <name>.webp is colour with occlusion folded in, <name>_n.webp normal xy + roughness, <name>_h.webp height.
avg.json holds the mean colour of each.
"""
import json, os, sys, subprocess, concurrent.futures as cf
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = os.environ.get('SL_SRC', '/tmp/src') + '/outdoors'
OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets/outdoors'
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None

# name: (asset, target mean colour or None, saturation, contrast kept at broad scale, colour size)
SCANS = {
    'setts': ('cobblestone_square', (0.50, 0.47, 0.43), 0.7, 0.5, 1024),
    'slabs': ('rock_tile_floor', (0.54, 0.51, 0.47), 0.6, 0.5, 1024),
    'fan': ('floor_pattern_01', (0.47, 0.45, 0.42), 0.7, 0.5, 1024),
    'turf': ('grass_ground', (0.34, 0.34, 0.21), 1.0, 0.4, 1024),
    'sward': ('forrest_ground_01', (0.37, 0.35, 0.23), 0.6, 0.5, 1024),
    'trail': ('park_dirt', (0.44, 0.37, 0.29), 0.9, 0.5, 1024),
    'arena': ('gravelly_sand', (0.62, 0.53, 0.42), 0.8, 0.5, 1024),
    'beach': ('sand_01', (0.62, 0.56, 0.47), 0.75, 0.2, 1024),
    'shingle': ('coast_sand_03', (0.47, 0.44, 0.40), 0.8, 0.5, 1024),
    'bedrock': ('rock_ground', (0.47, 0.42, 0.37), 0.9, 0.5, 1024),
    'snow': ('snow_02', (0.80, 0.82, 0.86), 0.8, 0.6, 512),
    'litter': ('forest_ground_04', (0.34, 0.29, 0.23), 0.9, 0.5, 1024),
    'basalt': ('dark_rock_02', (0.20, 0.20, 0.23), 0.4, 0.5, 1024),
    'cave': ('rock_face_04', (0.40, 0.38, 0.37), 0.5, 0.5, 1024),
    'hewn': ('rock_01', (0.55, 0.53, 0.50), 0.5, 0.4, 512),
    'flags': ('monastery_stone_floor', (0.45, 0.42, 0.39), 0.6, 0.5, 1024),
}

# how much of each scan's contrast is kept
CALM = {'setts': 0.7, 'slabs': 0.6, 'fan': 0.65, 'beach': 0.55, 'shingle': 0.8, 'bedrock': 0.6, 'flags': 0.7, 'cave': 0.85}


def curl(url, dst=None):
    a = ['curl', '-sfL', '--retry', '3', '-A', 'stormlight-art/1.0', url]
    return subprocess.check_output(a + (['-o', dst] if dst else []))


def fetch(item):
    k, (asset, *_r) = item
    if os.path.exists(f'{SRC}/{k}_h.jpg'): return
    f = json.loads(curl(f'https://api.polyhaven.com/files/{asset}'))
    for m, n in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Displacement', 'h')):
        curl(f[m]['1k']['jpg']['url'], f'{SRC}/{k}_{n}.jpg')


def load(p, S, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((S, S), Image.LANCZOS), float) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def lum(a): return a @ np.array([0.3, 0.59, 0.11])


def build(k):
    _, want, sat, keep, S = SCANS[k]
    d, n, a, h = load(f'{SRC}/{k}_d.jpg', S), load(f'{SRC}/{k}_n.jpg', S), load(f'{SRC}/{k}_a.jpg', S), load(f'{SRC}/{k}_h.jpg', 512, 'L')
    # take out the broad blotches that give away the repeat
    broad = ndimage.gaussian_filter(lum(d), S / 8, mode='wrap'); d = d * ((broad.mean() / np.maximum(broad, 0.05)) ** (1 - keep))[..., None]
    l = lum(d)[..., None]; d = l + (d - l) * sat
    d = d * (0.45 + 0.55 * a[..., :1])
    k2 = CALM.get(k, 1.0); m = d.reshape(-1, 3).mean(0); d = m + (d - m) * k2
    if want: d = d * (np.array(want) / d.reshape(-1, 3).mean(0))
    d = np.clip(d, 0, 1)
    img(d).save(f'{OUT}/{k}.webp', quality=80, method=5)
    N = min(S, 1024 if k in ('setts', 'slabs', 'fan', 'bedrock') else 512)
    img(np.stack([n[..., 0], n[..., 1], np.clip(a[..., 1], 0.3, 1)], -1)).resize((N, N), Image.LANCZOS).save(f'{OUT}/{k}_n.webp', quality=82, method=5)
    f = h - ndimage.gaussian_filter(h, 512 / 8, mode='wrap'); f = ndimage.gaussian_filter(f, 0.8, mode='wrap')
    lo, hi = np.percentile(f, [1.5, 98.5]); img(np.clip((f - lo) / (hi - lo + 1e-6), 0, 1) ** 0.8).save(f'{OUT}/{k}_h.webp', quality=82, method=5)
    return k, [round(float(x), 3) for x in d.reshape(-1, 3).mean(0)]


if __name__ == '__main__':
    os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    todo = {k: v for k, v in SCANS.items() if not ONLY or k in ONLY}
    with cf.ThreadPoolExecutor(8) as ex: list(ex.map(fetch, todo.items()))
    avg = json.load(open(f'{OUT}/avg.json')) if ONLY else {}
    with cf.ProcessPoolExecutor(4) as ex: avg.update(ex.map(build, todo))
    json.dump(avg, open(f'{OUT}/avg.json', 'w')); print(json.dumps(avg))
