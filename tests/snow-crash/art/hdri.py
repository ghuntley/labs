"""Fetches CC0 Poly Haven HDRIs and packs them for image-based lighting.
Each <name>.webp is a 512x256 panorama, normalized to a mean luminance of 1,
with the sun turned to the centre column and stored on a log curve:
  v = (exp2(e * 10) - 1) / 16
"""
import json, os
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image

SRC = os.environ.get('SC_PH', '/tmp/sc/ph')
OUT = os.environ.get('SC_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/snow-crash/assets')) + '/hdri'

# name: (poly haven id, saturation kept, highlight ceiling)
HDRI = {
    'city': ('shanghai_bund', .7, 40),
    'night': ('qwantani_night_puresky', .6, 20),
    'dusk': ('belfast_sunset_puresky', .8, 30),
    'day': ('kloofendal_48d_partly_cloudy_puresky', .8, 30),
    'golden': ('industrial_sunset_02_puresky', .8, 30),
    'dawn': ('kloppenheim_06_puresky', .7, 30),
    'overcast': ('kloofendal_overcast_puresky', .7, 20),
    'neon': ('neon_photostudio', 1.0, 40),
    'club': ('metro_noord', .9, 40),
    'warm': ('warm_bar', .7, 30),
    'cold': ('aircraft_workshop_01', .6, 30),
    'dim': ('boiler_room', .6, 30),
    'bright': ('unfinished_office', .5, 20),
}
W, H = 512, 256
LUM = np.float32([.2126, .7152, .0722])


def get(url, path):
    if not os.path.exists(path):
        b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-snow-crash/1.0'}), timeout=90).read()
        open(path, 'wb').write(b)
    return path


def pack(name):
    pid, sat, ceil = HDRI[name]
    files = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json')))
    a = cv2.imread(get(files['hdri']['1k']['hdr']['url'], f'{SRC}/{pid}.hdr'), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
    a = np.nan_to_num(np.maximum(a, 0))
    w = np.cos((np.arange(a.shape[0]) + .5) / a.shape[0] * np.pi - np.pi / 2)[:, None].astype(np.float32)
    mean = lambda x: (x * w[..., None]).sum((0, 1)) / (w.sum() * x.shape[1])
    a /= (mean(a) @ LUM)
    # the directional light carries the sun, so tame it here
    for _ in range(3):
        l = a @ LUM; a *= (np.minimum(l, ceil) / np.maximum(l, 1e-6))[..., None]; a /= (mean(a) @ LUM)
    a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
    w = np.cos((np.arange(H) + .5) / H * np.pi - np.pi / 2)[:, None].astype(np.float32)
    m = mean(a); a = a / m * (m @ LUM) * .5 + a * .5  # half white-balanced
    l = (a @ LUM)[..., None]; a = l + (a - l) * sat
    col = cv2.GaussianBlur(np.tile((a[:H // 2] @ LUM).sum(0), 3)[None], (0, 0), 12)[0, W:2 * W]
    a = np.roll(a, W // 2 - int(col.argmax()), 1)
    e = np.clip(np.log2(a * 16 + 1) / 10, 0, 1)
    Image.fromarray((e * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=90, method=5)
    return name


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)
    with ThreadPoolExecutor(6) as ex: print(list(ex.map(pack, HDRI)))
