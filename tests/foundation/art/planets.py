# python3 planets.py <outdir> [world...] : equirectangular planet maps rebuilt from real relief and imagery.
# <world>_m holds clouds, water and lights. <world>_s holds the PBR surface that js/gfx/planet.js
# ray-marches: R height, G roughness, B metalness (Trantor) or cavity occlusion.
# FND_ONLY=_s writes only maps with that suffix.
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import gibs, earth_dem, mars, mars_dem, moon, moon_dem, jupiter, load
from noise import spectral, ss, to8, norm01, mix, ramp, warp

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
W, H = 2048, 1024
def save(a, name, q=84, size=None):
    if not name.endswith(os.environ.get('FND_ONLY', '')): return
    im = Image.fromarray(to8(a))
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(f'{out}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')
def rs(a, w=W, h=H):
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BICUBIC))
    return np.stack([rs(a[..., i], w, h) for i in range(a.shape[2])], -1)
def N(beta, seed, lo=1, hi=None, an=(1, 1)): return spectral(W, beta, seed, lo=lo, hi=hi, aniso=(an[0], an[1] * 2), m=H)
lat = np.repeat(np.linspace(1, -1, H, dtype=np.float32)[:, None], W, 1)

def equirect(d):
    n = d.shape[0]; la = np.clip(lat[:, 0] * 90, -85, 85) * np.pi / 180
    y = (1 - np.arcsinh(np.tan(la)) / np.pi) / 2 * n
    yy, xx = np.meshgrid(y, np.arange(W) * n / W, indexing='ij')
    return ndimage.map_coordinates(d, [yy, xx], order=1)

dem = equirect(earth_dem())
bm = gibs('BlueMarble_NextGeneration', (-180, -90, 180, 90), W, H)
def seam(a, k=160):
    # cross-fade the antimeridian
    b = np.roll(a, W // 2, 1); x = np.arange(W); t = ss(0, k, np.minimum(x, W - 1 - x)).astype(np.float32)
    t = t[None, :, None] if a.ndim == 3 else t[None, :]
    return a * t + b * (1 - t)

# A quilt of real land texture: patches from several continents, mirrored into a seamless field.
def quilt(seed, boxes):
    rng = np.random.default_rng(seed); acc = np.zeros((H, W, 3), np.float32); wsum = np.zeros((H, W, 1), np.float32)
    P = 384; g = np.hanning(P).astype(np.float32); win = (g[:, None] * g[None, :])[..., None] ** 1.5 + 1e-4
    for j in range(-1, H // 192 + 1):
        for i in range(0, W // 192 + 1):
            src = boxes[rng.integers(len(boxes))]
            y0 = rng.integers(0, src.shape[0] - P); x0 = rng.integers(0, src.shape[1] - P)
            p = src[y0:y0 + P, x0:x0 + P]
            p = np.rot90(p, rng.integers(4))
            if rng.random() < .5: p = p[:, ::-1]
            ys = np.clip(np.arange(P) + j * 192, 0, H - 1); xs = (np.arange(P) + i * 192) % W
            acc[np.ix_(ys, xs)] += p * win; wsum[np.ix_(ys, xs)] += win
    return acc / wsum

asia = gibs('BlueMarble_NextGeneration', (60, 25, 120, 60), 1400, 820)
africa = gibs('BlueMarble_NextGeneration', (-10, 5, 40, 32), 1200, 650)
aus = gibs('BlueMarble_NextGeneration', (118, -30, 145, -18), 900, 420)
amer = gibs('BlueMarble_NextGeneration', (-120, 32, -85, 58), 1000, 740)

# clouds from real imagery, minus the cloud-free ground
day = gibs('VIIRS_SNPP_CorrectedReflectance_TrueColor', (-180, -90, 180, 90), W, H, '2022-11-05')
day2 = gibs('VIIRS_SNPP_CorrectedReflectance_TrueColor', (-180, -90, 180, 90), W, H, '2022-05-05')
oceanmask = ndimage.gaussian_filter(ndimage.minimum_filter((dem < -50).astype(np.float32), 9), 6) * ss(0.72, 0.6, np.abs(lat))
def cloud_of(d):
    l = d.min(-1) * 0.7 + d.mean(-1) * 0.3
    return np.clip((l - 0.16) / 0.75, 0, 1)
# Gather cloud only from over open ocean, borrowing from other longitudes where land was.
acc = np.zeros((H, W), np.float32); wacc = np.zeros((H, W), np.float32) + 1e-3
for k, (d, sh, fl) in enumerate([(day, 0, 0), (day2, 500, 0), (day, 1100, 1), (day2, 1500, 1), (day, 800, 0), (day2, 200, 1)]):
    c, m = cloud_of(d), oceanmask
    if fl: c, m = c[::-1], m[::-1]
    c, m = np.roll(c, sh, 1), np.roll(m, sh, 1)
    w = m * np.clip(1 - wacc, 0, 1) ; acc += c * w; wacc += w
cl = acc / wacc
synth = norm01(N(2.4, 77, lo=6, an=(2, 1))) * 0.6
cl = cl * np.clip(wacc, 0, 1) + synth * (1 - np.clip(wacc, 0, 1))
cl = seam(np.clip(cl, 0, 1) ** 1.2)

# night lights texture
nl = gibs('VIIRS_Black_Marble', (60, 10, 125, 50), 1300, 800)
nl2 = gibs('VIIRS_Black_Marble', (-10, 36, 40, 60), 1000, 480)
lights = quilt(5, [nl, nl2]); lights = np.clip((lights[..., 0] - 0.12) * 1.8, 0, 1)

hp = dem - ndimage.gaussian_filter(dem, 40)

def surface(name, h, rough, third=None, size=(1024, 512), soft=0):
    h = np.clip(h, 0, 1)
    if name != 'trantor': h = ndimage.gaussian_filter(h, 2.2, mode=('nearest', 'wrap')); h = h / max(np.percentile(h, 99.9), 1e-3); h = np.clip(h, 0, 1)
    if soft: h, rough = ndimage.gaussian_filter(h, soft), ndimage.gaussian_filter(rough, soft * 2)
    if third is None:
        cav = ndimage.gaussian_filter(h, 6) - h
        third = np.clip(1 - np.maximum(cav, 0) * 6, 0.45, 1)
    # soften the poles, where the mapping pinches
    h = h * ss(1.0, 0.9, np.abs(lat))
    h = np.clip(h + (np.random.default_rng(0).random(h.shape) - .5) / 255 * (h > .004), 0, 1)
    save(np.stack([h, np.clip(rough, 0, 1), np.clip(third, 0, 1)], -1), name + '_s', 92, size)

def world(seed, sea, name, dry=0.0, ice=0.78):
    rng = np.random.default_rng(seed)
    a = np.roll(dem[::-1, ::-1], rng.integers(W), 1); b = np.roll(dem[:, ::-1], rng.integers(W), 1)
    big = N(3.0, seed, lo=1.5)
    dx, dy = N(2.8, seed + 1, lo=2) * 90, N(2.8, seed + 2, lo=2) * 60
    a = np.where(a < 0, a * 0.35, a); b = np.where(b < 0, b * 0.35, b)
    rel = warp(a * 0.6 + b * 0.6, dx, dy)
    rel = (rel - rel.mean()) / rel.std()
    f = big * 1.1 + ndimage.gaussian_filter(rel, 6) * 0.6 + (rel - ndimage.gaussian_filter(rel, 6)) * 0.9 + N(2.2, seed + 3, lo=10) * 0.10
    f = f - ss(0.6, 0.95, np.abs(lat)) * 0.8
    f = f - np.percentile(f, sea * 100)
    land = ss(0, 0.02, f)
    q = quilt(seed, [asia, amer, africa] if dry < 0.5 else [africa, aus, asia])
    L = q.mean(-1); det = np.clip(L / (ndimage.gaussian_filter(L, 25) + 0.03), 0.5, 1.7)
    moist = norm01(N(2.6, seed + 4, lo=2) - 0.8 * np.exp(-((np.abs(lat) - 0.28) / 0.1) ** 2) + 0.5 * np.exp(-(lat / 0.12) ** 2)) - dry
    alt = np.clip(f / 2.2, 0, 1)
    col = ramp(moist, [(0, (.62, .50, .36)), (.3, (.50, .42, .28)), (.5, (.30, .30, .18)), (.7, (.16, .22, .11)), (1, (.09, .15, .08))])
    col = mix(col, q * 1.05, np.full_like(L, 0.35))
    col = col * (det ** 1.2)[..., None]
    relief = warp(np.roll(hp, seed * 97 % W, 1), dx * .3, dy * .3)
    col = mix(col, np.array([.42, .39, .36]) * det[..., None], ss(0.45, 0.9, alt + relief / 3000))
    gy, gx = np.gradient(ndimage.gaussian_filter(relief + f * 800, 1))
    col *= np.clip(1 + (gx - gy) * 0.004, 0.7, 1.3)[..., None]
    snow = ss(ice, ice + 0.06, np.abs(lat) + N(2.4, seed + 5, lo=4) * 0.03 + alt * 0.05)
    col = mix(col, np.array([.88, .9, .93]) * (0.85 + 0.15 * det[..., None]), np.maximum(snow, ss(1.0, 1.3, alt + relief / 2500 + np.abs(lat) * 0.4) * 0.7))
    d = -f
    seac = ramp(d, [(0, (.10, .36, .40)), (.06, (.04, .17, .27)), (.3, (.02, .08, .17)), (1.5, (.015, .05, .12))])
    seac = mix(seac, np.array([.8, .85, .9]), ss(0.04, 0.1, np.abs(lat) - ice + N(2.4, seed + 6, lo=6) * 0.02) * 0.9)
    surf = mix(seac, col, land)
    save(surf, name, 84, (1536, 768))
    city = lights * land * (1 - snow) * ss(0.9, 0.2, alt) * (0.4 + 0.6 * ss(0.8, 0.0, f))
    c = np.roll(cl, seed * 331 % W, 1)
    if seed % 2: c = c[:, ::-1]
    save(np.stack([c, (1 - land) * (1 - snow), np.clip(city * 1.5, 0, 1)], -1), name + '_m', 72, (1536, 768))
    ridge = np.clip(relief / 2500, -0.3, 1.2)
    hgt = land * (0.08 + 0.6 * alt ** 0.8 + 0.45 * np.maximum(ridge, 0) * ss(0, 0.3, f))
    hgt = ndimage.gaussian_filter(hgt, 1.2) / max(np.percentile(hgt, 99.7), 1e-3)
    rough = np.where(land > 0.5, 0.78 + 0.15 * np.clip(moist, 0, 1) - 0.3 * snow, 0.22 + 0.08 * norm01(N(2.2, seed + 7, lo=4)))
    rough = np.where((land <= 0.5) & (snow > 0.5), 0.4, rough)
    surface(name, hgt, rough)

def trantor():
    # A metal-shelled world: plates, concentric precincts, transit arteries and endless lights.
    rng = np.random.default_rng(12067)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    base = norm01(rs(moon_dem()))
    plate = np.zeros((H, W), np.float32); glow = np.zeros((H, W), np.float32)
    def rects(n, lo, hi, amp, lit):
        for _ in range(n):
            w, h = rng.integers(lo, hi, 2); i, j = rng.integers(0, W - w), rng.integers(0, H - h)
            plate[j:j + h, i:i + w] = plate[j:j + h, i:i + w] * 0.5 + rng.random() * amp
            if rng.random() < lit: glow[j:j + h, i:i + w] += (rng.random((h, w)) ** 8) * rng.random() * 2
    rects(500, 40, 160, 0.5, 0.2); rects(4000, 10, 50, 0.5, 0.3); rects(20000, 3, 12, 0.4, 0.25)
    # radial precincts
    for _ in range(46):
        cx, cy, r = rng.integers(0, W), rng.integers(150, H - 150), rng.integers(20, 90)
        sl = (slice(cy - r, cy + r), slice(max(0, cx - r), min(W, cx + r)))
        d = np.hypot(x[sl] - cx, y[sl] - cy) / r; ang = np.arctan2(y[sl] - cy, x[sl] - cx)
        ring = (np.sin(d * 40) > 0.3) * (d < 1); spoke = (np.abs(np.sin(ang * 6)) < 0.08) * (d < 1)
        plate[sl] = np.where(d < 1, plate[sl] * 0.5 + ring * 0.25 + 0.2 * (1 - d), plate[sl])
        glow[sl] += (spoke * 0.8 + ring * 0.25 * (rng.random(d.shape) ** 3)) * (1.2 - d)
    # arteries
    for k in range(3):
        r1 = 1 - np.abs(N(2.6, 70 + k, lo=3 + k * 3)); art = ss(0.985 - k * 0.004, 1.0, r1)
        glow += art * (0.9 - k * 0.25); plate -= art * 0.2
    region = norm01(N(2.6, 80, lo=2))
    glow = glow * (0.25 + 1.2 * region) + np.clip(quilt(9, [nl, nl2])[..., 0] - 0.1, 0, 1) * 2.5
    # dark sunken seas of the old world and broad tonal provinces
    oldsea = ss(0.45, 0.40, norm01(ndimage.gaussian_filter(np.roll(dem[::-1], 600, 1), 3) + N(2.5, 83, lo=3) * 600))
    v = np.clip(plate * 0.75 + base * 0.25, 0, 1) * (1 - 0.55 * oldsea) * (0.7 + 0.5 * region)
    v = np.clip(v, 0, 1); glow *= (1 - 0.6 * oldsea)
    gy, gx = np.gradient(v)
    col = ramp(v, [(0, (.07, .08, .10)), (.4, (.26, .26, .27)), (.7, (.45, .43, .40)), (1, (.66, .63, .58))])
    col = mix(col, col * np.array([1.15, 1.0, 0.85]), norm01(N(2.5, 81, lo=3)))
    col *= np.clip(1 + (gx + gy) * 3, 0.6, 1.4)[..., None]
    save(seam(col), 'trantor', 84)
    g = seam(np.clip(glow * (0.3 + region), 0, 1.5) / 1.5)
    save(np.stack([cl * 0.6, np.zeros_like(g), g], -1), 'trantor_m', 82)
    # towers rise from the densest precincts
    r2 = np.random.default_rng(7); tw = np.zeros((H, W), np.float32)
    for _ in range(2600):
        i, j = r2.integers(0, W - 12), r2.integers(80, H - 90); w, d = r2.integers(4, 11, 2)
        if region[j, i] > 0.45 and oldsea[j, i] < 0.5: tw[j:j + d, i:i + w] = r2.uniform(0.5, 1.0)
    hgt = np.maximum(np.clip(plate * 0.55 + 0.1, 0, 0.6) * (1 - 0.8 * oldsea) * (0.5 + 0.7 * region), tw * (0.6 + 0.4 * region))
    hgt = seam(ndimage.gaussian_filter(hgt, 0.8))
    surface('trantor', hgt / np.percentile(hgt, 99.8), seam(0.62 - 0.3 * v + 0.1 * (region - 0.5)), seam(np.clip(0.35 + 0.6 * v, 0, 1) * (1 - 0.5 * oldsea)), (1536, 768))

def others():
    m = mars()
    m = m[::-1, ::-1].copy()
    # replace the polar caps with mirrored mid-latitude ground
    for k in range(140):
        t = float(ss(60, 140, k))
        m[k] = m[k] * t + m[300 - k] * (1 - t); m[H - 1 - k] = m[H - 1 - k] * t + m[H - 301 + k] * (1 - t)
    L = norm01(m.mean(-1))
    save(mix(m, ramp(L, [(0, (.25, .14, .10)), (.5, (.62, .40, .25)), (1, (.85, .70, .52))]), np.full_like(L, .5)), 'desert', 82, (1024, 512))
    mo = rs(moon()); md = norm01(rs(moon_dem()))
    # Mars relief from the MOLA elevation model, turned to match the mosaic
    try: mdem = norm01(rs(mars_dem()))[::-1, ::-1].copy()
    except Exception as e: print('no Mars DEM', e); mdem = np.roll(md, 700, 1)
    for k in range(140):
        t = float(ss(60, 140, k)); mdem[k] = mdem[k] * t + mdem[300 - k] * (1 - t); mdem[H - 1 - k] = mdem[H - 1 - k] * t + mdem[H - 301 + k] * (1 - t)
    surface('desert', norm01(mdem + 0.6 * (mdem - ndimage.gaussian_filter(mdem, 30)), 1, 99.8), 0.95 - 0.15 * L)
    t = norm01(mo.mean(-1)) * 0.6 + md * 0.4
    wx, wy = N(2.6, 93, lo=2) * 60, N(2.6, 94, lo=2) * 60
    cr = 1 - np.abs(warp(N(2.4, 90, lo=4), wx, wy)); crack = ss(0.95, 1, cr) + ss(0.96, 1, 1 - np.abs(warp(N(2.2, 91, lo=12), wx, wy))) * 0.6
    q = quilt(31, [asia, amer]); ql = q.mean(-1); qd = np.clip(ql / (ndimage.gaussian_filter(ql, 20) + .03), .6, 1.5)
    ti = norm01(warp(N(2.6, 95, lo=2), wx, wy) + 0.5 * t)
    ice = ramp(ti, [(0, (.36, .45, .55)), (.35, (.62, .70, .78)), (.7, (.84, .89, .93)), (1, (.96, .97, 1.0))]) * (qd ** 0.6)[..., None]
    ice = mix(ice, np.array([.30, .40, .50]), np.clip(crack, 0, 1) * 0.45)
    save(ice, 'ice', 82, (1024, 512))
    surface('ice', norm01(ti * 0.7 + md * 0.5 - np.clip(crack, 0, 1) * 0.25, 1, 99.7), 0.3 + 0.45 * ti, soft=2)
    em = ramp(norm01(t + 0.3 * N(2.4, 96, lo=3)), [(0, (.06, .05, .05)), (.6, (.20, .15, .13)), (1, (.40, .33, .30))]) * qd[..., None]
    lava = np.clip(crack * 1.2 + ss(0.25, 0.1, md) * norm01(N(2, 92, lo=8)) * 1.5, 0, 1)
    save(em, 'ember', 82, (1024, 512))
    surface('ember', norm01(md * 0.8 + t * 0.4 - lava * 0.5, 1, 99.7), 0.9 - 0.5 * lava, soft=1.5)
    save(np.stack([np.roll(cl, 900, 1) * 0.35, lights * 0.8, lava], -1), 'misc_m', 80, (1024, 512))
    j = rs(load(jupiter()), W, H)
    rows = np.nonzero(j.mean((1, 2)) > 0.08)[0]; r0, r1 = rows[0] + 90, rows[-1] - 90
    for r in range(r0): j[r] = j[r0 + (r0 - r)]
    for r in range(r1, H): j[r] = j[r1 - (r - r1)]
    t = norm01(j.mean(-1))
    save(ramp(t, [(0, (.22, .16, .20)), (.4, (.55, .38, .30)), (.7, (.80, .66, .50)), (1, (.95, .88, .76))]), 'giant', 84, (1024, 512))

if __name__ == '__main__':
    which = sys.argv[2:] or ['trantor', 'terra', 'ocean', 'others']
    if 'trantor' in which: trantor()
    if 'terra' in which: world(11, 0.64, 'terra', 0.0, 0.74)
    if 'ocean' in which: world(24, 0.84, 'ocean', -0.15, 0.8)
    if 'others' in which: others()
