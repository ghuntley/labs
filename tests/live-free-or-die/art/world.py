# python3 world.py <outdir> : planet maps, skies and New England relief from public data.
import sys, os, zlib, math
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import get, tiles, tile_xy
from noise import spectral, norm01, warp, to8, normal_map

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
EARTH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/earth/data')
def save(a, name, q=85):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, a.shape, os.path.getsize(p) // 1024, 'KB')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def load(p, w, h, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
def rs(a, n, m=None): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, m or n), Image.BICUBIC))
def mix(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(t) == 2 else t)

def earth():
    w, h = 4096, 2048
    save(load(f'{EARTH}/color.webp', w, h), 'earth.webp', 80)
    cl = load(f'{EARTH}/clouds.webp', w, h, 'L'); water = load(f'{EARTH}/mask.webp', w, h)[..., 0]
    night = load(f'{EARTH}/night.webp', w, h, 'L')
    night = np.clip(np.maximum(night, ndimage.gaussian_filter(night, 1.2) * 1.5), 0, 1) ** 0.7
    save(np.stack([cl, water, night], -1), 'earth_m.webp', 80)

def moon():
    save(load(get('https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_2k.tif', 'moon2k.tif'), 2048, 1024), 'moon.webp', 82)

def giant():
    a = load(get('https://images-assets.nasa.gov/image/PIA07782/PIA07782~orig.jpg', 'PIA07782.jpg'), 2048, 1024)
    rows = np.nonzero(a.mean((1, 2)) > 0.08)[0]; r0, r1 = rows[0] + 90, rows[-1] - 90
    for r in range(r0): a[r] = a[r0 + (r0 - r)] * (0.8 + 0.2 * r / r0)
    for r in range(r1, 1024): a[r] = a[r1 - (r - r1)] * (0.8 + 0.2 * (1024 - r) / (1024 - r1))
    t = norm01(a.mean(-1), 1, 99.5); warm = a[..., 0] - a[..., 2]
    c = [np.array(x) for x in ([0.16, 0.20, 0.34], [0.30, 0.42, 0.55], [0.62, 0.66, 0.70], [0.88, 0.84, 0.80])]
    g = mix(np.broadcast_to(c[0], a.shape), c[1], ss(0.0, 0.4, t)); g = mix(g, c[2], ss(0.35, 0.75, t)); g = mix(g, c[3], ss(0.7, 1, t))
    g = mix(g, np.array([0.62, 0.36, 0.40]) * (0.5 + t[..., None]), ss(0.18, 0.4, warm) * 0.55)
    save(g, 'giant.webp', 86)

def sky():
    """A faint Milky Way as a six-face strip, stored as (c / max) ** (1 / 2.4)."""
    src = load(f'{EARTH}/sky.webp', 2048, 1024) ** 2.2
    src = ndimage.gaussian_filter(src, (1.5, 1.5, 0))
    n = 512; faces = []
    v, u = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1; o = np.ones_like(u)
    for d in ((o, -v, -u), (-o, -v, u), (u, o, v), (u, -o, -v), (u, -v, o), (-u, -v, -o)):
        d = np.stack(d, -1); d /= np.linalg.norm(d, axis=-1, keepdims=True)
        x = (np.arctan2(d[..., 0], d[..., 2]) / (2 * np.pi) + 0.5) * 2048; y = (0.5 - np.arcsin(d[..., 1]) / np.pi) * 1024
        faces.append(np.stack([ndimage.map_coordinates(src[..., k], [y, x], order=1, mode='nearest') for k in range(3)], -1))
    img = np.concatenate([np.concatenate(faces[:3], 1), np.concatenate(faces[3:], 1)], 0)
    img = img / np.percentile(img, 99.9)
    save(np.clip(img, 0, 1) ** (1 / 2.4), 'sky.webp', 88)

def relief(name, lon, lat, z, k, n=512, size=None):
    """Square heightfield around lon/lat: 16-bit heights and a shaded colour map."""
    d = tiles('dem', lon, lat, z, k)
    cx, cy = tile_xy(lon, lat, z); x0, y0 = int(cx - k / 2 + 0.5), int(cy - k / 2 + 0.5)
    px, py = (cx - x0) * 256, (cy - y0) * 256; r = int(min(px, py, d.shape[1] - px, d.shape[0] - py))
    d = d[int(py) - r:int(py) + r, int(px) - r:int(px) + r]
    m = 40075016 * math.cos(math.radians(lat)) / 2 ** z / 256 * 2 * r
    h = rs(d, n); sea = h <= 0.5
    lo, hi = float(max(h.min(), 0)), float(h.max()); q = np.clip((h - lo) / (hi - lo), 0, 1)
    b = np.round(q * 65535).astype('<u2').tobytes()
    c = zlib.compressobj(9, zlib.DEFLATED, -15); open(f'{out}/{name}.bin', 'wb').write(c.compress(b) + c.flush())
    N = 1024; H = rs(d, N); sea = H <= 0.5; t = np.clip((H - lo) / (hi - lo), 0, 1)
    gy, gx = np.gradient(ndimage.gaussian_filter(H, 0.8)); cell = m / N
    slope = np.hypot(gx, gy) / cell
    f1 = norm01(spectral(N, 2.4, 5, lo=4)); f2 = norm01(spectral(N, 1.8, 6, lo=24))
    fields = ss(0.62, 0.7, f1 + 0.25 * (0.3 - t) - slope * 2)
    # r forest cover, g autumn mix, b water
    save(np.stack([np.clip((1 - fields) * (0.75 + 0.25 * f2) * ss(1.0, 0.8, t + f2 * 0.1), 0, 1), f1 * 0.6 + f2 * 0.4, ndimage.gaussian_filter(sea.astype(float), 1)], -1), f'{name}_m.webp', 82)
    print(name, 'metres', round(m), 'range', lo, hi)

def maps():
    relief('hills', -71.45, 44.25, 11, 6)   # White Mountains
    relief('region', -72.6, 44.0, 8, 5)     # New England and the St Lawrence

if __name__ == '__main__':
    for f in (sys.argv[2:] or ['earth', 'moon', 'giant', 'sky', 'maps']): globals()[f]()
