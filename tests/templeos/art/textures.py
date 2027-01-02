"""Pack scanned textures and skies for the browser.
usage: python3 textures.py WORKDIR OUTDIR
Each material becomes <k>.webp (albedo) and <k>_n.webp (normal xy, roughness).
Each sky becomes sky_<k>.webp (upper 5/8 of the panorama, gamma-2.6 encoded) and
sky_<k>_e.png (small RGBM light probe). Sun direction and colour go to skies.json."""
import json, os, sys, math
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from fetch import TEX, SKY

W, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

SIZE = {'sand': 1024, 'grass': 1024, 'rock': 1024, 'ashlar': 1024, 'castle': 1024, 'marble': 768, 'cliff': 768, 'snow': 768, 'flag': 768}

def textures():
    for k in TEX:
        s = SIZE.get(k, 512)
        d = Image.open(f'{W}/tex/{k}_d.jpg').convert('RGB').resize((s, s), Image.LANCZOS)
        if k != 'linen': d.save(f'{OUT}/{k}.webp', quality=74, method=6)  # linen is only a weave normal
        ns = min(s, 512)
        n = np.asarray(Image.open(f'{W}/tex/{k}_n.jpg').convert('RGB').resize((ns, ns), Image.LANCZOS)).copy()
        a = np.asarray(Image.open(f'{W}/tex/{k}_a.jpg').convert('RGB').resize((ns, ns), Image.LANCZOS))
        n[..., 2] = a[..., 1]
        Image.fromarray(n).save(f'{OUT}/{k}_n.webp', quality=72, method=6)

def read_hdr(p):
    b = open(p, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w)
    o = j + 1; img = np.zeros((h, w, 4), np.uint8); mv = memoryview(b)
    for y in range(h):
        o += 4; row = bytearray()
        while len(row) < w * 4:
            c = b[o]; o += 1
            if c > 128: row += bytes([b[o]]) * (c - 128); o += 1
            else: row += mv[o:o + c]; o += c
        img[y] = np.frombuffer(bytes(row), np.uint8).reshape(4, w).T
    e = img[..., 3].astype(np.float32)
    return img[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]

# target mean luminance of the sky dome (without the sun)
LEVEL = {'day': 0.55, 'golden': 0.42, 'dusk': 0.36, 'night': 0.06, 'overcast': 0.6, 'snow': 0.75, 'warm': 0.5}

def skies():
    meta = {}
    for k in SKY:
        img = read_hdr(f'{W}/sky/{k}.hdr'); h, w, _ = img.shape
        lum = img @ np.array([.2126, .7152, .0722], np.float32)
        top = lum[:h // 2]
        med = np.median(top)
        cap = med * (6 if k in ('overcast',) else 12)
        sm = ndimage.gaussian_filter(np.minimum(top, cap * 50), 3)
        sy, sx = np.unravel_index(np.argmax(sm), sm.shape)
        yy, xx = np.mgrid[0:h, 0:w]
        dx = np.minimum(abs(xx - sx), w - abs(xx - sx)); dist = np.hypot(dx, yy - sy)
        near = dist < 60
        excess = np.clip(lum - cap, 0, None)
        sun = (img * (excess / np.maximum(lum, 1e-6))[..., None])[near].sum(0)
        scale = LEVEL[k] / med
        # clamp the disc so the directional light carries the sun
        # soft knee keeps the hue of bright clouds
        knee = cap * 0.6
        soft = np.where(lum > knee, knee + (lum - knee) / (1 + (lum - knee) / (cap * 1.2)), lum)
        cl = img * (soft / np.maximum(lum, 1e-6))[..., None] * scale
        if k == 'night':
            cl = ndimage.gaussian_filter(cl, (0.7, 0.7, 0)) * np.array([.7, .85, 1.25], np.float32)
        mx = LEVEL[k] * 16
        crop = cl[:h * 5 // 8]
        enc = np.power(np.clip(crop / mx, 0, 1), 1 / 2.6)
        Image.fromarray((enc * 255 + .5).astype(np.uint8)).save(f'{OUT}/sky_{k}.webp', quality=88, method=6)
        # light probe
        small = cl.reshape(128, h // 128, 256, w // 256, 3).mean((1, 3))
        small = ndimage.gaussian_filter(small, (1, 1, 0), mode='wrap')
        rng = LEVEL[k] * 16
        v = np.clip(small / rng, 0, 1); m = np.ceil(v.max(2) * 255) / 255; m = np.maximum(m, 1 / 255)
        rgbm = np.dstack([v / m[..., None], m])
        Image.fromarray((rgbm * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/sky_{k}_e.png', optimize=True)
        hor = cl[h // 2 - 40:h // 2 - 8].reshape(-1, 3).mean(0)
        zen = cl[:h // 6].reshape(-1, 3).mean(0)
        sc = sun / max(sun.max(), 1e-6)
        meta[k] = dict(u=round(float(sx) / w, 4), el=round(float(90 - sy / h * 180), 1), max=mx, rng=rng,
                       sun=[round(float(c), 3) for c in sc], hor=[round(float(c), 3) for c in hor], zen=[round(float(c), 3) for c in zen])
        print(k, meta[k], float(sun.max() / (med * h * w)))
    json.dump(meta, open(f'{W}/skies.json', 'w'))

if 'sky' not in sys.argv[3:]: textures()
if 'tex' not in sys.argv[3:]: skies()
