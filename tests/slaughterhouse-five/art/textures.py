"""Packs scanned surfaces (colour + normal/roughness), skies and elevation data."""
import os, json, math
import numpy as np
from PIL import Image
from multiprocessing import Pool
from fetch import TEX, HDRI, DEM, SRC, VIEWS, BIG

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/slaughterhouse-five')
A = f'{OUT}/assets'
NEUTRAL = {'cloth', 'velvet', 'wool', 'carpet', 'plaster', 'siding', 'concwall', 'metal', 'jacquard'}


def save(a, name, q=72):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{A}/{name}.webp', quality=q, method=5)


def load(p, n): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255


def surface(k):
    i, m, n = TEX[k]
    c = load(f'{SRC}/tex/{i}_c.jpg', n)
    if k in NEUTRAL:
        l = c @ [0.3, 0.59, 0.11]
        l = 0.72 + (l - l.mean()) * min(2.0, (0.1 if k == 'jacquard' else 0.06) / max(l.std(), 1e-3))
        c = np.repeat(l[..., None], 3, 2)
    if k == 'snow': c = np.clip(c * 1.18 + 0.04, 0, 1) * [0.98, 1.0, 1.03]
    if k == 'grass':
        l = (c @ [0.3, 0.59, 0.11])[..., None]; c = (l + (c - l) * 1.2) * [0.78, 1.0, 0.62]
    if k == 'straw': c = c * [1.25, 1.1, 0.8]
    if k == 'block': c = np.clip((c - c.mean()) * 1.3 + 0.5, 0, 1)
    if k == 'sand':  # sun-bleached canyon soil
        l = (c @ [0.3, 0.59, 0.11])[..., None]; c = np.clip((l / l.mean() * 0.8 + 0.2) * np.array([0.62, 0.42, 0.30]), 0, 1)
    if k == 'concrete':
        l = (c @ [0.3, 0.59, 0.11])[..., None]; c = (l + (c - l) * 0.5) * (0.42 / l.mean())
    if k == 'oldfloor': c = c * 0.85
    if k == 'cavewall':
        l = (c @ [0.3, 0.59, 0.11])[..., None]; c = (l + (c - l) * 0.6) * 0.8
    if k == 'dirt':
        l = (c @ [0.3, 0.59, 0.11])[..., None]; c = l.mean() + (c - l.mean()) * 1.5
    ap = f'{SRC}/tex/{i}_a.jpg'
    if os.path.exists(ap) and k not in NEUTRAL:  # fold a little of the scanned occlusion into the colour
        c = c * (0.55 + 0.45 * load(ap, n)[..., :1])
    save(c, f't_{k}', 70)
    s = 512 if n >= 768 else 256
    nr = load(f'{SRC}/tex/{i}_n.jpg', s)
    r = load(ap, s)[..., 1] if os.path.exists(ap) else load(f'{SRC}/tex/{i}_r.jpg', s)[..., 0]
    xy = nr[..., :2] - 0.5
    gain = float(np.clip(0.09 / max(xy.std(), 1e-3), 1, 2.5))  # keep faint relief above compression noise
    xy = np.clip(xy * gain, -0.5, 0.5) + 0.5
    save(np.dstack([xy[..., 0], xy[..., 1], r]), f'n_{k}', 76)
    return k, [m] + [round(float(x), 3) for x in c.reshape(-1, 3).mean(0)]


def read_hdr(p):
    d = open(p, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split(); h, w = int(h), int(w); i = j + 1
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        i += 4
        for ch in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = d[i]; i += 1
                if n > 128: n -= 128; row += bytes([d[i]]) * n; i += 1
                else: row += d[i:i + n]; i += n
                x += n
            img[y, :, ch] = np.frombuffer(bytes(row), np.uint8)
    e = img[..., 3].astype(np.float32)
    return img[..., :3] * np.where(e > 0, np.ldexp(1.0, e.astype(int) - 136), 0)[..., None]


def sky(k):
    i = HDRI[k]; a = read_hdr(f'{SRC}/hdri/{i}{"_2k" if k in BIG else ""}.hdr').astype(np.float32)
    h, w, _ = a.shape
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    top = lum[:h // 2]
    y, x = np.unravel_index(np.argmax(top), top.shape)
    # three.js equirect: u = atan2(z, x)/2pi + .5 ; row 0 is the zenith
    phi = ((x + .5) / w - .5) * 2 * math.pi; el = (.5 - (y + .5) / h) * math.pi
    sun = [math.cos(el) * math.cos(phi), math.sin(el), math.cos(el) * math.sin(phi)]
    med = float(np.median(top)); scale = 0.5 / med
    a = a * scale
    cl = np.minimum(a, 8.0)
    # Each sky gets the range it needs, so that eight bits hold its gradations.
    rng = float(np.clip(np.percentile(a[:h // 2].max(2), 99.7) * 1.15, 2.0, 8.0)) if k in BIG else 8.0
    enc = np.sqrt(np.clip(a / rng, 0, 1))
    if k in BIG:  # only the upper half is ever seen; the lower half lights the scene
        low = enc[h // 2 + 8:]
        small = np.asarray(Image.fromarray((low * 255).astype(np.uint8)).resize((64, 16), Image.BOX).resize((w, low.shape[0]), Image.BILINEAR)) / 255
        enc[h // 2 + 8:] = small
    save(enc, f's_{k}', 90 if k in BIG else 82)
    hor = cl[int(h * .44):int(h * .5)].reshape(-1, 3).mean(0); zen = cl[:h // 6].reshape(-1, 3).mean(0)
    return k, dict(sun=[round(v, 3) for v in sun], hor=[round(float(v), 3) for v in hor], zen=[round(float(v), 3) for v in zen],
                   peak=round(float(top.max() / med), 1), rng=round(rng, 3))


def view(k):
    """A band around the horizon, tone mapped, for looking out of windows."""
    i, c = VIEWS[k]
    a = read_hdr(f'{SRC}/hdri/{i}_2k.hdr').astype(np.float32); h, w, _ = a.shape
    band = np.roll(a[int(h * 0.25):int(h * 0.70)], int(w * 0.25 - c * w), 1)[:, :w // 2]
    lum = band @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    x = band * (0.42 / max(float(np.exp(np.log(lum + 1e-5).mean())), 1e-5))
    x = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1) ** (1 / 2.2)
    save(x, f'v_{k}', 78)
    return k


def dem(k):
    n = DEM[k][3]
    t = lambda i, j: (lambda a: a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768)(np.asarray(Image.open(f'{SRC}/dem/{k}_{i}_{j}.png').convert('RGB')).astype(np.float32))
    a = np.concatenate([np.concatenate([t(i, j) for i in range(n)], 1) for j in range(n)], 0)
    return a


if __name__ == '__main__':
    os.makedirs(A, exist_ok=True)
    with Pool(4) as p:
        tex = dict(p.map(surface, TEX)); skies = dict(p.map(sky, HDRI)); p.map(view, VIEWS)
    dems = {}
    blob = b''
    for k in DEM:
        a = dem(k); N = 128
        a = np.asarray(Image.fromarray(a).resize((N, N), Image.BILINEAR))
        lo, hi = float(a.min()), float(a.max())
        dems[k] = dict(o=len(blob), n=N, lo=round(lo), hi=round(hi))
        blob += ((a - lo) / (hi - lo) * 65535).astype('<u2').tobytes()
    open(f'{A}/dem.bin', 'wb').write(blob)
    with open(f'{OUT}/js/texmeta.js', 'w') as f:
        f.write('// Generated by tests/slaughterhouse-five/art/textures.py\n')
        f.write(f'export const TEX = {json.dumps(tex, separators=(",", ":"))};\n')
        f.write(f'export const SKIES = {json.dumps(skies, separators=(",", ":"))};\n')
        f.write(f'export const DEMS = {json.dumps(dems, separators=(",", ":"))};\n')
    print(json.dumps(skies, indent=0)); print(dems)
