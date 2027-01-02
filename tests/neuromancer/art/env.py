# Downloads CC0 Poly Haven HDRIs and converts them into the small environment maps
# that light hand-held props. sqrt-encoded into 8 bits over a range of 24.
# python3 env.py <cache dir>
import sys, os, json, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../games/neuromancer/assets'))
HDRI = {
    'night': 'shanghai_bund', 'bar': 'warm_bar', 'hotel': 'hotel_room', 'overcast': 'overcast_soil_puresky',
    'dusk': 'industrial_sunset_puresky', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'hall': 'empty_warehouse_01',
    'studio': 'neon_photostudio', 'dawn': 'qwantani_dawn_puresky',
}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-neuromancer-art'}), timeout=120).read()
def fetch(root, k, i):
    path = f'{root}/hdri/{k}.hdr'
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        d = get(json.loads(get(f'https://api.polyhaven.com/files/{i}'))['hdri']['1k']['hdr']['url']); open(path, 'wb').write(d)
    return path

def read_hdr(f):
    b = open(f, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); p = j + 1
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        p += 4; row = bytearray()
        while len(row) < 4 * w:
            c = b[p]; p += 1
            if c > 128: row += bytes([b[p]]) * (c - 128); p += 1
            else: row += b[p:p + c]; p += c
        out[y] = np.frombuffer(row, np.uint8).reshape(4, w).T
    e = out[..., 3].astype(np.float32)
    return out[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]

os.makedirs(ROOT + '/env', exist_ok=True)
for k, i in HDRI.items():
    h = read_hdr(fetch(sys.argv[1], k, i))
    h = h.reshape(256, 2, 512, 2, 3).mean((1, 3))
    l = h @ np.array([.3, .59, .11], np.float32)
    h = np.sqrt(np.clip(h / np.median(l) * 0.5 / 24.0, 0, 1))  # normalise exposure
    Image.fromarray((h * 255 + .5).astype(np.uint8)).save(f'{ROOT}/env/{k}.webp', quality=90, method=5)
