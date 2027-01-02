# Height maps for parallax occlusion mapping: <name>_h.webp, white at the surface and black at full depth.
#   python3 tests/howling-dark/art/relief.py <cache dir>
# Scanned relief comes from Poly Haven's displacement maps. Broad tilt is taken out so that
# no slab sinks as a whole, and fine grain is softened so that rays march cleanly.
import sys, os, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
import textures, synth, finish

# name: (size, share of the tile above which relief is flattened, 0 to keep all, -1 for joints only, blur in pixels, gamma)
SCAN = {
    'gravel': (256, 0, 1.0, 1), 'grass': (256, .25, 1.2, 1), 'dirt': (256, .3, 1.2, 1), 'rock': (384, 0, 1.2, 1), 'cliff': (384, 0, 1.2, 1),
    'bark': (256, .3, 1.0, 1), 'cobble': (384, .2, 1.0, .8), 'castle': (384, .3, 1.0, .8), 'flag': (384, .3, 1.0, .8),
    'marble': (384, -1, 1.0, 1), 'tiles': (384, -1, 1.0, 1), 'wood': (256, .2, 1.0, 1), 'panelwood': (384, 0, 1.0, 1),
    'concrete': (256, .15, 1.2, 1), 'metal': (256, .12, .8, 1), 'rust': (256, .15, 1.0, 1), 'iron': (256, 0, 1.0, 1),
    'velvet': (256, .2, 1.0, 1), 'leather': (256, .2, 1.5, 1), 'old': (384, .3, 1.0, .8),
    'asphalt': (256, .2, 1.2, 1), 'container': (256, 0, 1.0, 1), 'sand': (256, .3, 1.5, 1), 'granite': (384, -1, 1.0, 1), 'white': (384, -1, 1.0, 1),
}


def blur(a, s):
    p = min(a.shape[0], int(s * 3) + 1)
    return cv2.GaussianBlur(np.pad(a, p, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def save(name, H, size, tilt=0, soft=1.0, gamma=1.0):
    H = cv2.resize(H.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
    if tilt: H = H - blur(H, size * tilt / 2)
    H = blur(H, soft)
    lo, hi = np.percentile(H, (1, 97))
    H = np.clip((H - lo) / max(hi - lo, 1e-6), 0, 1) ** gamma
    path = f'{textures.GAME}/assets/tex/{name}_h.webp'
    Image.fromarray((H * 255 + .5).astype(np.uint8)).convert('RGB').save(path, quality=80, method=6)
    return os.path.getsize(path)


def joints(N):
    """Laid slabs: the joints are the long straight creases in the normal map."""
    out = np.zeros(N.shape[:2], np.float32)
    for c, k in ((0, (1, 41)), (1, (41, 1))):
        g = np.abs(N[..., c] - .5); g = np.clip((g - np.median(g)) / (np.percentile(g, 99.5) - np.median(g)), 0, 1)
        g = cv2.dilate(g, np.ones((5, 5), np.uint8))
        g = cv2.blur(np.pad(g, 32, mode='wrap'), k)[32:-32, 32:-32]
        out = np.maximum(out, np.clip((g - .35) * 3, 0, 1))
    return 1 - out


def scan(item):
    name, how = item; src = textures.TEX[name][0]
    if how[1] < 0:
        f = textures.files(src)['nor_gl']['1k']['jpg']['url']
        return save(name, joints(np.asarray(Image.open(textures.get(f, f'{textures.CACHE}/tex/{src}_nor_gl.jpg')).convert('RGB'), np.float32) / 255), how[0], 0, how[2])
    f = textures.files(src)['Displacement']['1k']['jpg']['url']
    return save(name, np.asarray(Image.open(textures.get(f, f'{textures.CACHE}/tex/{src}_disp.jpg')).convert('L'), np.float32), *how)


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: total = sum(ex.map(scan, SCAN.items()))
    with tempfile.TemporaryDirectory() as tmp:
        synth.build(tmp); finish.OUT = tmp; finish.flesh()
    total += save('hull', synth.HEIGHT['hull'], 384, 0, 1.0)
    total += save('deck', synth.HEIGHT['deck'], 384, 0, 1.0)
    total += save('facade', synth.HEIGHT['facade'], 256, 0, .8)
    total += save('flesh', finish.HEIGHT['flesh'], 256, .3, 1.2)
    # onyx is laid in slabs: only the joints between them have depth
    y, x = np.mgrid[0:512, 0:512]; d = np.minimum(np.minimum(x % 256, 256 - x % 256), np.minimum(y % 256, 256 - y % 256))
    total += save('onyx', np.clip(d / 4, 0, 1), 256, 0, .7)
    print(total // 1024, 'K')
