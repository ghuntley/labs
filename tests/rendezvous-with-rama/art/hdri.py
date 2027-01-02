# python3 hdri.py <outdir> [bakedir] : high dynamic range environment maps for image-based lighting.
# Panoramas rendered by bake.py in <bakedir> become hdri_<room>.webp.
# Each is an equirectangular panorama stored as log-encoded light:
#   c = (2 ** (v * STOPS) - 1) / GAIN      (decoded by js/gfx/hdri.js)
# Maps are normalised so that their mean luminance is 1; the game sets the exposure.
import sys, os, glob
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import hdri, CACHE

STOPS, GAIN, W, H = 12.0, 16.0, 512, 256

def read_hdr(path):
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); p = j + 1
    out = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        assert b[p] == 2 and b[p + 1] == 2; p += 4
        for c in range(4):
            x = 0; row = out[y, c]
            while x < w:
                n = b[p]; p += 1
                if n > 128: n -= 128; row[x:x + n] = b[p]; p += 1
                else: row[x:x + n] = np.frombuffer(b, np.uint8, n, p); p += n
                x += n
    a = out.transpose(0, 2, 1).astype(np.float32)
    return a[..., :3] * np.exp2(a[..., 3:] - 136)

def lum(c): return c @ np.array([.2126, .7152, .0722], np.float32)
def shrink(a):
    h, w = a.shape[:2]; return a.reshape(H, h // H, W, w // W, 3).mean((1, 3))
def mean(a):
    wt = np.cos((np.arange(H) + .5) / H * np.pi - np.pi / 2)[:, None]; return (lum(a) * wt).sum() / (wt.sum() * W)
def desat(a, k): l = lum(a)[..., None]; return l + (a - l) * k
def save(a, name, out, cap=60.):
    for _ in range(6):
        a = a / mean(a); l = lum(a)[..., None]; a = a * np.minimum(1, cap / np.maximum(l, 1e-6))
    a = a / mean(a)
    v = np.log2(1 + np.maximum(a, 0) * GAIN) / STOPS
    p = os.path.join(out, f'hdri_{name}.webp'); Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=92, method=6)
    print(name, os.path.getsize(p) // 1024, 'KB peak', round(float(lum(a).max()), 1))

def face(a):
    """Turn the map so that its brightest region lies at u = .5."""
    col = ndimage.uniform_filter1d(lum(a).sum(0), 15, mode='wrap'); return np.roll(a, W // 2 - int(col.argmax()), 1)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    get = lambda n: shrink(read_hdr(hdri(n)))
    # The sun itself is a separate light, so its disc is clipped away.
    save(face(desat(get('kloofendal_48d_partly_cloudy_puresky'), .6)), 'day', out, 8)
    save(face(desat(get('qwantani_dusk_2_puresky'), .8)), 'dusk', out, 12)
    save(face(desat(get('kloofendal_overcast_puresky'), .5)), 'cloud', out, 8)
    save(desat(get('moon_lab'), .7), 'moonlab', out, 40)
    save(desat(get('hangar_interior'), .5), 'hangar', out, 40)
    # Open space: the real sky in full range, with a few broad soft sources for shape.
    S = shrink(np.load(os.path.join(CACHE, 'stars.npy')).astype(np.float32))
    S = desat(S / mean(S), .8)
    st = desat(get('studio_small_09'), .2); st = st / mean(st)
    soft = np.maximum(st - 1.5, 0) * np.array([.85, .92, 1.1])
    save(np.minimum(S, 30) * .5 + soft * .5 + .05, 'space', out, 40)
    for f in sorted(glob.glob(os.path.join(sys.argv[2], '*.pano'))) if len(sys.argv) > 2 else []:
        save(np.load(f).astype(np.float32), os.path.basename(f)[:-5], out, 40)
