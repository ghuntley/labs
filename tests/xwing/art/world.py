# python3 world.py <outdir> : planet, cloud and terrain maps derived from public imagery.
import sys, os, zlib, json
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import gibs, tiles, get
from noise import spectral, worley, norm01, warp, to8, normal_map

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def save(a, name, q=85):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, a.shape, os.path.getsize(p) // 1024, 'KB')
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rs(a, n, m=None):
    m = m or n
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, m), Image.BICUBIC))
    return np.stack([rs(a[..., i], n, m) for i in range(a.shape[2])], -1)
def mix(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(t) == 2 else t)

def clouds(bbox, date, n):
    c = gibs('VIIRS_SNPP_CorrectedReflectance_TrueColor', bbox, n, n, date)
    # whiteness above the dark sea; remove broad sun glint
    l = c.min(-1) * 0.6 + c.mean(-1) * 0.4
    bg = ndimage.uniform_filter(ndimage.minimum_filter(l[::8, ::8], 24), 24)
    bg = rs(bg, n)
    return np.clip((l - np.maximum(bg, 0.06) - 0.02) / (0.92 - np.maximum(bg, 0.06)), 0, 1)

def planet():
    """An invented ocean world: real relief and land colour, flooded along a new coastline."""
    n = 2048
    col = gibs('BlueMarble_NextGeneration', (62, 28, 98, 64), n, n)
    dem = rs(tiles('dem', 80, 47, 5, 6), n)
    dem = np.rot90(dem, 1).copy(); col = np.rot90(col, 1).copy()
    y, x = np.mgrid[0:n, 0:n] / n - 0.5
    big = spectral(n, 3.2, 21, lo=1.5)
    midf = spectral(n, 2.4, 22, lo=6)
    h = (dem - np.percentile(dem, 40)) / 1500
    # continent on one side breaking into islands
    field = h * 0.55 + big * 0.55 + midf * 0.12 + (x * 0.9 - y * 0.5) * 1.3 - 0.12
    land = ss(-0.01, 0.015, field)
    depth = np.clip(-field, 0, 2)
    # regrade land: keep the real texture, pull deserts toward forest and add relief shading
    L = col.mean(-1)
    Ln = norm01(L, 2, 98)
    veg = norm01(spectral(n, 2.6, 23, lo=3) + 0.6 * (1 - Ln))
    dry = np.array([0.42, 0.34, 0.24]); wet = np.array([0.10, 0.17, 0.08]); high = np.array([0.36, 0.34, 0.31])
    base = mix(np.broadcast_to(dry, col.shape), wet, ss(0.25, 0.7, veg))
    alt = ss(0.8, 2.2, h)
    base = mix(base, high, alt * 0.7)
    detail = np.clip(L / (ndimage.gaussian_filter(L, 30) + 0.02), 0.4, 1.8)
    lc = base * (detail ** 1.3)[..., None] * (0.7 + 0.6 * Ln)[..., None]
    lc = mix(lc, col * 0.8, 0.25 * np.ones_like(L))
    gy, gx = np.gradient(ndimage.gaussian_filter(dem, 1.2))
    lc = lc * np.clip(1 + (gx + gy) * 0.002, 0.75, 1.25)[..., None]
    lc = mix(lc, np.array([0.8, 0.82, 0.85]), ss(2.3, 2.9, h + midf * 0.2) * 0.8)
    shore = ss(0.04, 0.0, field) * land
    lc = mix(lc, np.array([0.45, 0.42, 0.34]), shore * 0.3)
    deep, shallow, reef = np.array([0.015, 0.05, 0.11]), np.array([0.03, 0.16, 0.24]), np.array([0.10, 0.36, 0.38])
    dd = depth + midf * 0.03
    sea = mix(np.broadcast_to(shallow, col.shape), deep, ss(0.0, 0.5, dd))
    sea = mix(sea, reef, ss(0.07, 0.0, dd) * 0.8)
    surf = mix(sea, lc, land)
    save(surf, 'planet_a.webp', 82)
    cl = clouds((-170, -55, -130, -15), '2022-11-05', n)
    cl = np.rot90(cl, 2).copy()
    # thin the cover over the middle so the surface reads
    thin = 1 - ss(0.1, 0.5, np.hypot(x - 0.05, y) + big * 0.1)
    cl = np.clip((cl - 0.05 - 0.3 * thin) / (0.95 - 0.3 * thin), 0, 1) ** 1.15
    relief = norm01(ndimage.gaussian_filter(dem, 1.0) * land, 1, 99.5)
    save(np.stack([cl, 1 - land, relief], -1), 'planet_m.webp', 80)

def giant():
    im = Image.open(get('https://images-assets.nasa.gov/image/PIA07782/PIA07782~orig.jpg', 'PIA07782.jpg')).convert('RGB')
    a = np.asarray(im.resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255
    # fill the unimaged poles by smearing the nearest band
    rows = np.nonzero(a.mean((1, 2)) > 0.08)[0]; r0, r1 = rows[0] + 90, rows[-1] - 90
    for r in range(r0): a[r] = a[r0 + (r0 - r)] * (0.8 + 0.2 * r / r0)
    for r in range(r1, 1024): a[r] = a[r1 - (r - r1)] * (0.8 + 0.2 * (1024 - r) / (1024 - r1))
    a = np.roll(a, 700, 1)
    L = a.mean(-1)
    # regrade to a cold teal and bone giant
    t = norm01(L, 1, 99.5)
    warm = a[..., 0] - a[..., 2]
    c0, c1, c2, c3 = [np.array(c) for c in ([0.20, 0.25, 0.30], [0.38, 0.47, 0.52], [0.66, 0.68, 0.66], [0.86, 0.82, 0.74])]
    g = mix(np.broadcast_to(c0, a.shape), c1, ss(0.0, 0.4, t)); g = mix(g, c2, ss(0.35, 0.75, t)); g = mix(g, c3, ss(0.7, 1, t))
    g = mix(g, np.array([0.75, 0.45, 0.32]) * (0.5 + t[..., None]), ss(0.18, 0.4, warm) * 0.6)
    save(g, 'giant.webp', 88)
    # ring profile
    rng = np.random.default_rng(5); m = 1024; r = np.linspace(0, 1, m)
    prof = np.zeros(m)
    for f, amp in ((6, .5), (17, .3), (50, .25), (140, .2), (400, .15)):
        prof += amp * np.interp(r * f, np.arange(f + 2), rng.random(f + 2))
    prof = prof / prof.max()
    env = ss(0, .08, r) * ss(1, .93, r) * (0.35 + 0.65 * ss(.15, .3, r)) * (1 - 0.92 * ss(.60, .615, r) * ss(.68, .665, r)) * (1 - .7 * ss(.86, .865, r) * ss(.88, .875, r))
    dens = np.clip(prof * env * 1.3, 0, 1)
    tint = np.array([.62, .58, .54]) + (np.array([.85, .80, .72]) - np.array([.62, .58, .54])) * prof[:, None]
    Image.fromarray(to8(np.concatenate([np.repeat((tint * (0.5 + 0.5 * prof[:, None]))[None], 4, 0), np.repeat(np.repeat(dens[None, :, None], 3, 2), 4, 0)], 0))).save(os.path.join(out, 'ring.png'))

def moon():
    im = Image.open(get('https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_1k.jpg', 'moon.jpg')).convert('RGB')
    a = np.asarray(im).astype(np.float32) / 255
    save(a, 'moon.webp', 85)

if __name__ == '__main__':
    for f in (sys.argv[2:] or ['planet', 'giant', 'moon']): globals()[f]()
