"""Views through windows, cut from Poly Haven panoramas and from photographs on Wikimedia Commons (all CC0).
Radiance is normalised to a mean of 1 and stored as log2(1 + 4 v) / log2(1 + 4 * 12). The angles each
view covers are written to js/areas/rooms/viewdata.js. Needs ffmpeg to decode the panoramas.
  python views.py [name ...]"""
import os, sys, math, subprocess, json
import numpy as np
from scipy import ndimage
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commons import commons, SRC
from fetch import get, files, CACHE
from pack import OUT, HERE, save_img

RANGE, K, W = 12.0, 4.0, 1920
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
DATA = os.path.normpath(os.path.join(HERE, '../../../games/the-dark-forest/js/areas/rooms/viewdata.js'))

# panorama: source, centre (share of the turn), span, lowest and highest elevation in degrees, saturation, tint
PANOS = {
    'pines': ('misty_pines', 0.40, 120, -30, 45, 0.45, (0.8, 0.92, 1.1)),
    'blocks': ('urban_courtyard_02', 0.40, 120, -30, 45, 0.9, (1, 1, 1)),
    'roofs': ('sunset_jhbcentral', 0.50, 120, -30, 45, 1.25, (1.25, 0.92, 0.68)),
    'bund': ('shanghai_bund', 0.56, 100, -20, 40, 0.9, (1, 1, 1)),
}
# photograph: file, span in degrees, height of the horizon from the top, saturation, tint
PHOTOS = {
    'alps': ('Maroon Bells peaks and a lake (Unsplash).jpg', 80, 0.80, 1.0, (1, 1, 1)),
    'towers': ('Manhattan skyline seen from Met Museum Roof, Oct 2017.jpg', 90, 0.62, 1.0, (1, 1, 1)),
    'garden': ('Kenroku-en - Kenrokuen644.jpg', 80, 0.52, 1.0, (1.06, 1.0, 0.92)),
}


def read_hdr(path):
    head = open(path, 'rb').read(400); i = head.index(b'\n\n') + 2
    _, h, _, w = head[i:head.index(b'\n', i)].split(); h, w = int(h), int(w)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True, check=True).stdout
    g, b, r = np.frombuffer(raw, '<f4').reshape(3, h, w)
    return np.stack([r, g, b], -1)


def one(name):
    if name in PANOS:
        src, c, span, lo, hi, sat, tint = PANOS[name]
        img = read_hdr(get(files(src)['hdri']['8k']['hdr']['url'], f'{CACHE}/{src}/8k.hdr'))
        h, w, _ = img.shape
        r0, r1 = int((90 - hi) / 180 * h), int((90 - lo) / 180 * h)
        n = int(span / 360 * w); cols = (np.arange(n) + int(c * w) - n // 2) % w
        img = img[r0:r1][:, cols].astype(np.float32)
        credit = f'{src}, Poly Haven (CC0), https://polyhaven.com/a/{src}'
    else:
        src, span, hor, sat, tint = PHOTOS[name]
        path, credit = commons(src, W)
        a = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255
        img = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
        # give back some of the range the camera rolled off
        L = (img @ LUM)[..., None]; img = img * (1 / np.maximum(1 - 0.75 * np.minimum(L, 1), 0.2))
        tall = span * a.shape[0] / a.shape[1]; hi, lo = tall * hor, -tall * (1 - hor)
    L = img @ LUM; cap = np.percentile(L, 99)
    img = img / np.minimum(L, cap).mean(); L = img @ LUM
    k = np.where(L > 4, (4 + 7 * np.tanh((L - 4) / 7)) / np.maximum(L, 1e-6), 1); img = img * k[..., None]
    g = (img @ LUM)[..., None]; img = np.maximum(g + (img - g) * sat, 0) * np.array(tint, np.float32)
    img = np.minimum(img / np.minimum(img @ LUM, 6).mean(), RANGE)
    enc = np.log2(1 + img * K) / math.log2(1 + RANGE * K)
    H = round(W * (hi - lo) / span)
    im = Image.fromarray((np.clip(enc, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    os.makedirs(f'{OUT}/rooms', exist_ok=True)
    p = save_img(im, f'rooms/view_{name}.webp', 84)
    print(name, os.path.getsize(p) // 1000, 'kB', flush=True)
    return name, [round(math.radians(x), 4) for x in (span, lo, hi - lo)], credit


if __name__ == '__main__':
    names = sys.argv[1:] or [*PANOS, *PHOTOS]
    T = json.loads(open(DATA).read().split('=', 1)[1].strip().rstrip(';')) if os.path.exists(DATA) else {}
    with ThreadPoolExecutor(2) as ex: R = list(ex.map(one, names))
    for n, g, _ in R: T[n] = g
    open(DATA, 'w').write('// Written by tests/the-dark-forest/rooms/views.py: span, lowest elevation and height of each view in radians.\n'
                          f'export const VIEWDATA = {json.dumps(T, sort_keys=True)};\n')
    if not sys.argv[1:]:
        open(f'{SRC}/rooms-views.txt', 'w').write('\n'.join(c for _, _, c in R) + '\n')
        print(open(f'{SRC}/rooms-views.txt').read())
