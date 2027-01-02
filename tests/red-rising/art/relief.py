# Bakes real mountain relief (Mapzen/AWS Terrain Tiles) into heightfields for the far ranges of the Valles Marineris.
#   python3 tests/red-rising/art/relief.py <cache dir>
import sys, os, io, math, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, GAME

CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/rr-src'
# name: (lat, lon, zoom)
SRC = {'alps': (45.93, 7.75, 11), 'glen': (56.66, -5.0, 11), 'canyon': (36.1, -112.1, 11), 'dolomites': (46.55, 11.85, 11)}
N = 256


def tile(z, x, y):
    p = f'{CACHE}/dem/{z}_{x}_{y}.png'
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        d = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=60).read()
        open(p, 'wb').write(d)
    a = np.asarray(Image.open(p).convert('RGB'), np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


pk = Pack(); meta = {'n': N, 'maps': {}}
for name, (lat, lon, z) in SRC.items():
    n = 2 ** z; tx = int((lon + 180) / 360 * n); ty = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    with ThreadPoolExecutor(8) as ex: T = list(ex.map(lambda ij: tile(z, tx + ij[0] - 1, ty + ij[1] - 1), [(i, j) for j in range(2) for i in range(2)]))
    H = np.block([[T[0], T[1]], [T[2], T[3]]])
    H = np.maximum(H, 0)
    H = ndimage.zoom(ndimage.gaussian_filter(H, .8), N / H.shape[0], order=1)
    H = (H - H.min()) / (H.max() - H.min())
    # mirror-safe: store as 12-bit deltas
    q = np.round(H * 4095).astype(np.int32)
    meta['maps'][name] = pk.add(np.diff(q, axis=1, prepend=0).astype('<i2'))
    Image.fromarray((H * 255).astype(np.uint8)).save(f'{CACHE}/dem/{name}.png')
pk.save(f'{GAME}/assets/relief.bin', meta)
print(os.path.getsize(f'{GAME}/assets/relief.bin') // 1024, 'K')
