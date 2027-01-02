# Fetches the scanned displacement of each CC0 material and packs it for parallax occlusion mapping.
#   python3 tests/time-enough-for-love/art/heights.py <cache dir> [names...]
# <name>_h.webp: r = height (1 is the top of the relief), g = cavity occlusion, b = blurred height.
# Scans without a usable displacement map get theirs by integrating their normals.
import sys, os, json, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
TEXDIR = os.path.join(HERE, '../../../games/time-enough-for-love/assets/tex')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/tefl-src'

SRC = {
    'snow': 'snow_02', 'drift': 'acg:Snow010A', 'trodden': 'snow_floor', 'rock': 'rock_face_04', 'cliff': 'cliff_side', 'cragface': 'aerial_rocks_02',
    'scree': 'rocks_ground_02', 'mud': 'brown_mud_rocks_01', 'grass': 'grass_ground', 'stubble': 'withered_grass', 'rubble': 'rustic_stone_wall',
    'pale': 'white_sandstone_blocks_02', 'ashlar': 'stone_block_wall', 'cobble': 'cobblestone_floor_04', 'flag': 'monastery_stone_floor',
    'paving': 'red_sandstone_pavement', 'slate': 'roof_slates_02', 'planks': 'medieval_wood', 'timber': 'rough_wood', 'boards': 'old_wood_floor',
    'panel': 'wooden_panels', 'wood': 'wood_table_worn', 'bark': 'pine_bark', 'wool': 'poly_wool_herringbone', 'leather': 'leather_white',
    'carpet': 'dirty_carpet', 'concrete': 'concrete_wall_008', 'metal': 'metal_plate', 'iron': 'corrugated_iron', 'plaster': 'white_plaster_02',
    'floor': 'concrete_floor_worn_001', 'raw': 'raw_plank_wall', 'forest': 'forest_ground_04', 'ribbed': 'ribbed_concrete_wall',
    'adobe': 'rough_plaster_03', 'brick': 'red_brick', 'blocks': 'seaworn_sandstone_brick', 'cloth': 'hessian_230', 'cracked': 'mud_cracked_dry_03',
    'deck': 'wood_floor_deck', 'dirt': 'forest_leaves_02', 'gravel': 'dry_ground_rocks', 'marble': 'marble_01', 'roof': 'clay_roof_tiles_02',
    'rust': 'rust_coarse_01', 'sand': 'coast_sand_01', 'tiles': 'large_floor_tiles_02', 'turf': 'leafy_grass', 'stone': 'rock_face_03', 'old': 'medieval_blocks_05',
}
LOOSE = {'scree', 'mud', 'grass', 'stubble', 'sand', 'turf', 'gravel', 'dirt', 'forest', 'stone', 'rock', 'cliff', 'cragface', 'adobe', 'snow', 'drift', 'trodden', 'rust', 'concrete', 'plaster', 'floor', 'wood', 'timber', 'leather', 'carpet'}
# Laid stone and boards: every piece should sit at about the same height.
LAID = {'cobble', 'brick', 'old', 'rubble', 'pale', 'ashlar', 'flag', 'paving', 'metal', 'slate', 'roof', 'cracked', 'bark', 'planks', 'wool', 'cloth'}
# Displacement that disagrees with the picture; build the relief from normals and shading instead.
DERIVED = {'tiles', 'planks', 'raw', 'timber', 'wood', 'boards', 'deck'}
BIG = {'cobble', 'brick', 'blocks', 'old', 'cracked', 'scree', 'stone', 'bark', 'roof', 'sand', 'turf', 'mud', 'snow', 'flag', 'paving', 'gravel', 'stubble', 'planks', 'rubble', 'tiles'}

def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return path
    req = urllib.request.Request(url, headers={'User-Agent': 'tefl-build/1.0'})
    for i in range(4):
        try: data = urllib.request.urlopen(req, timeout=120).read(); break
        except Exception:
            if i == 3: raise
    if not path: return json.loads(data)
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(data)
    return path


def gray(path, n):
    im = Image.open(path)
    a = np.asarray(im, np.float32)
    if a.ndim == 3: a = a[..., 0]
    return np.asarray(Image.fromarray(a).resize((n, n), Image.LANCZOS), np.float32)


def source(src, n):
    if not src: return None
    if src.startswith('acg:'):
        s = src[4:]; d = f'{CACHE}/{s}'
        if not os.path.isdir(d): zipfile.ZipFile(get(f'https://ambientcg.com/get?file={s}_1K-JPG.zip', d + '.zip')).extractall(d)
        p = f'{d}/{s}_1K-JPG_Displacement.jpg'
        return gray(p, n) if os.path.exists(p) else None
    f = get(f'https://api.polyhaven.com/files/{src}').get('Displacement', {}).get('1k', {})
    ext = 'jpg' if 'jpg' in f else 'png' if 'png' in f else None
    return gray(get(f[ext]['url'], f'{CACHE}/{src}_disp.{ext}'), n) if ext else None


def integrate(name, n):
    """Frankot-Chellappa integration of the normal map."""
    N = np.asarray(Image.open(f'{TEXDIR}/{name}_n.webp').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 127.5 - 1
    nx, ny = N[..., 0] - N[..., 0].mean(), N[..., 1] - N[..., 1].mean()
    nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, .1, 1))
    gx, gy = -nx / nz, ny / nz  # image rows run downward
    wx, wy = np.meshgrid(np.fft.fftfreq(n) * 2 * np.pi, np.fft.fftfreq(n) * 2 * np.pi)
    den = wx ** 2 + wy ** 2 + (2 * np.pi * 3 / n) ** 2
    return np.real(np.fft.ifft2((-1j * wx * np.fft.fft2(gx) - 1j * wy * np.fft.fft2(gy)) / den)).astype(np.float32)


def one(name):
    n = 384 if name in BIG else 256
    blur = lambda a, s: ndimage.gaussian_filter(a, s * n / 256, mode='wrap')
    unit = lambda a: (a - a.mean()) / max(a.std(), 1e-6)
    fine = unit(integrate(name, n))
    lum = np.asarray(Image.open(f'{TEXDIR}/{name}.webp').convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
    shade = unit(lum - blur(lum, 8))
    h = None if name in DERIVED else source(SRC[name], n); how = 'scan'
    if h is None or h.std() < 1e-3:
        how = 'normals'
        h = fine * .5 + shade * .7 if name in DERIVED else fine
        if name == 'tiles':  # grout lines are the dark seams of the picture
            h = np.clip(shade, -3, .5) + fine * .1
    elif name in LOOSE:  # open ground: keep stones and cracks, drop the broad swells
        h = unit(h - blur(h, 12)) * .7 + fine * .5
    elif name in LAID:
        h = unit(h - blur(h, 16)) + fine * .25
    else: h = h - blur(h, 40) * .7
    lo, hi = np.percentile(h, [1.5, 97]); h = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    # lift the middle so the tops of stones and boards lie near the surface of the mesh
    med = float(np.clip(np.median(h), .2, .95)); want = .62 if name in LOOSE else .8
    if med < want: h = h ** (np.log(want) / np.log(med))
    h = blur(h, .7)
    cav = np.clip(1 - np.maximum(0, blur(h, 4) - h) * 1.6 - (1 - h) * .18, .45, 1)
    out = np.stack([h, cav, blur(h, 3)], -1)
    Image.fromarray((out * 255 + .5).astype(np.uint8)).save(f'{TEXDIR}/{name}_h.webp', quality=75, method=6)
    return name, how


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex:
        for name, how in ex.map(one, sys.argv[2:] or list(SRC)): print(name, how, flush=True)
