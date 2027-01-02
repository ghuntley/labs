# python3 tex.py <outdir> : grime, noise, planets, sky and weather. Surface materials come from relief.py.
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
from fetch import ph, gibs, get, CACHE
from noise import spectral, worley, norm01, to8, normal_map, warp

out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def save(a, name, q=85):
    p = os.path.join(out, name); Image.fromarray(to8(a)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB')
def load(p, n=1024): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(c): return c @ np.array([.3, .59, .11], np.float32)

which = sys.argv[2:] or ['mat', 'gen', 'planet']
if 'mat' in which:
    # shared grime/detail: R fine grime, G scratches/variation, B broad blotches
    f = ph('blue_metal_plate'); g1 = norm01(lum(load(f['diff'])), 1, 99)
    g2 = norm01(load(ph('metal_plate_02')['arm'])[..., 1], 1, 99)
    g3 = norm01(spectral(1024, 2.4, 11, lo=2))
    save(np.dstack([g1, g2, g3]), 'grime.webp', 85)

if 'gen' in which:
    n = 512
    save(np.dstack([norm01(spectral(n, 2.6, 1, lo=2)), norm01(spectral(n, 1.8, 2, lo=6)), norm01(1 - worley(n, 12, 3)[0] + 0.25 * spectral(n, 2, 4, lo=8))]), 'noise.webp', 90)
    # water normals
    n = 512
    h = spectral(n, 3.0, 21, lo=4, hi=120, aniso=(1, 1.6)) + 0.5 * spectral(n, 2.6, 22, lo=10, hi=160, aniso=(1.5, 1))
    h = h - 0.6 * np.abs(spectral(n, 2.8, 23, lo=6, hi=60))
    save(normal_map(h, 2.2), 'water_n.webp', 92)
    # clouds
    n = 1024
    a = spectral(n, 2.8, 31, lo=2); b = spectral(n, 2.4, 32, lo=4)
    c = warp(spectral(n, 2.7, 33, lo=3), a * 40, b * 40)
    puff = 1 - worley(n, 10, 34)[0]; puff2 = 1 - worley(n, 28, 35)[0]
    cl = norm01(c * 0.8 + puff * 1.2 + puff2 * 0.6)
    save(np.dstack([cl, norm01(spectral(n, 2.2, 36, lo=8)), norm01(warp(spectral(n, 2.5, 37, lo=3, aniso=(0.4, 1.5)), b * 30, a * 30))]), 'cloud.webp', 88)
    # soft sprite
    y, x = (np.mgrid[0:128, 0:128] - 63.5) / 64; r = np.hypot(x, y)
    puffn = norm01(spectral(128, 2.2, 61, lo=2))
    s1 = np.clip(1 - r, 0, 1) ** 2; s2 = np.clip((1 - r) * 1.6 - puffn * .7, 0, 1) * np.clip(1 - r, 0, 1)
    save(np.dstack([s1, s2, np.clip(1 - r, 0, 1) ** .5]), 'sprite.webp', 90)

if 'planet' in which:
    E = gibs('BlueMarble_NextGeneration', (-180, -90, 180, 90), 4096, 2048)
    save(E, 'earth.webp', 82)
    N = gibs('VIIRS_Black_Marble', (-180, -90, 180, 90), 2048, 1024, '2016-01-01')
    M = gibs('MODIS_Terra_CorrectedReflectance_TrueColor', (-180, -90, 180, 90), 4096, 2048, '2023-07-20')
    Es = np.asarray(Image.fromarray(to8(E)).resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255
    Ms = np.asarray(Image.fromarray(to8(M)).resize((2048, 1024), Image.LANCZOS)).astype(np.float32) / 255
    ocean = ((Es[..., 2] > Es[..., 0] * 1.3) & (lum(Es) < 0.25)).astype(np.float32)
    ocean = ndimage.gaussian_filter(ocean, 1)
    cl = np.clip((Ms.min(-1) - np.maximum(Es.min(-1), 0.1) - 0.12) / 0.55, 0, 1) ** 1.3
    valid = (Ms.max(-1) > 0.03).astype(np.float32)
    # fill swath gaps from neighbours
    fill = np.roll(cl, 90, 1); fill2 = np.roll(cl, -90, 1)
    v1 = np.roll(valid, 90, 1)
    cl = np.where(valid > 0, cl, np.where(v1 > 0, fill, fill2))
    lat = np.abs(np.linspace(90, -90, 1024))[:, None]
    cl = cl * ss(82, 68, lat)
    lights = np.clip((lum(N) - 0.18) * 1.8, 0, 1) * (N[..., 0] >= N[..., 2] * 0.9)
    save(np.dstack([cl, ocean, lights]), 'earthm.webp', 85)
    sp = os.path.join(CACHE, 'stars.npy')
    if not os.path.exists(sp):
        get('https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/starmap_2020_4k.exr', 'stars.exr')
        raise SystemExit('decode stars.exr to stars.npy with: blender -b --python stars.py')
    S = np.load(sp).astype(np.float32)
    S = np.clip((S - 0.004) * 2.2, 0, 1) ** (1 / 1.6)
    save(S, 'stars.webp', 72)

if 'cook' in which or not sys.argv[2:]:
    # Nathaniel Dance, Captain James Cook, 1776 (public domain)
    im = Image.open(get('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Captainjamescookportrait.jpg/960px-Captainjamescookportrait.jpg', 'cook.jpg')).convert('RGB')
    w, h = im.size; cw = int(h * .68 / .88)
    if cw <= w: im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else: im = im.crop((0, 0, w, int(w * .88 / .68)))
    im.resize((396, 512), Image.LANCZOS).save(os.path.join(out, 'cook.webp'), quality=82, method=6)

if 'deck' in which or not sys.argv[2:]:
    # The cloud deck inside Rama, from real weather over open ocean.
    # R scattered cloud, G overcast, B the broad masses of R.
    n = 1024; m = 1280
    def weather(bbox, day):
        a = gibs('VIIRS_SNPP_CorrectedReflectance_TrueColor', bbox, m, m, day)
        c = np.clip((a[..., 0] - 0.10) / 0.75, 0, 1)
        # close the tile: fold the overlap onto the far edge, keeping contrast
        k = m - n; t = ss(0, 1, np.linspace(0, 1, k))
        def fold(c):
            w = t[None, :]; mean = c.mean()
            mix = (c[:, :k] - mean) * w + (c[:, n:] - mean) * (1 - w)
            o = c[:, :n].copy(); o[:, :k] = mean + mix / np.sqrt(w ** 2 + (1 - w) ** 2); return o
        return np.clip(fold(fold(c).T).T, 0, 1)
    def even(c, s=0.5):
        # rank-equalise, so that a threshold gives a predictable cover
        r = np.empty(c.size); r[np.argsort(c, axis=None, kind='stable')] = np.linspace(0, 1, c.size)
        return c * (1 - s) + r.reshape(c.shape) * s
    A = even(weather((-140, -50, -120, -30), '2024-01-10'), 0.7)
    B = even(weather((-150, 35, -130, 55), '2023-09-01'), 0.7)
    A, B = [ndimage.gaussian_filter(c, 0.8, mode='wrap') for c in (A, B)]
    save(np.dstack([A, B, ndimage.gaussian_filter(A, 10, mode='wrap')]), 'weather.webp', 80)
