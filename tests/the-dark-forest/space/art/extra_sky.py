# python3 extra_sky.py : the Milky Way, a catalogue of its brighter stars, and planet maps.
# Sources (public domain, NASA): Deep Star Maps 2020 (SVS 4851), GIBS Blue Marble, Black Marble and VIIRS imagery,
# Cassini's map of Jupiter (PIA07782). Downloads are cached in $DF_SRC/nasa.
import os, sys, subprocess, time
from urllib import request
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.append(os.path.join(HERE, '../../art'))
from pack import Pack, OUT, save_img
from noise import spectral, norm01, warp
Image.MAX_IMAGE_PIXELS = None
C = os.path.join(os.environ.get('DF_SRC', '/tmp/df/src'), 'nasa'); os.makedirs(C, exist_ok=True)
SVS = 'https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/'


def get(url, name):
    p = f'{C}/{name}'
    if not os.path.exists(p):
        for i in range(4):
            try: d = request.urlopen(request.Request(url, headers={'User-Agent': 'the-dark-forest-asset-build'}), timeout=300).read(); break
            except Exception:
                if i == 3: raise
                time.sleep(3)
        open(p, 'wb').write(d)
    return p


def gibs(layer, w, h, t='2004-08-01'):
    u = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS={layer}&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH={w}&HEIGHT={h}&FORMAT=image/jpeg&TIME={t}&STYLES='
    return np.asarray(Image.open(get(u, f'{layer}_{w}.jpg')).convert('RGB')).astype(np.float32) / 255


def exr(name):
    p = f'{C}/{name}.npy'
    if not os.path.exists(p):
        src = get(SVS + name + '.exr', name + '.exr')
        code = f"import bpy,numpy as np;im=bpy.data.images.load('{src}');w,h=im.size;a=np.zeros(w*h*4,np.float32);im.pixels.foreach_get(a);np.save('{p}',a.reshape(h,w,4)[::-1,:,:3].astype(np.float16))"
        subprocess.run(['blender', '-b', '--python-expr', code], check=True, capture_output=True)
    return np.load(p).astype(np.float32)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(c): return c @ np.array([.3, .59, .11], np.float32)
def save(a, n, q=85, size=None): save_img(np.asarray(a, np.float32), f'space/{n}.webp', q, size); print(n, os.path.getsize(f'{OUT}/space/{n}.webp') // 1024, 'KB')
def resize(a, w, h): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255


def sky():
    M = exr('milkyway_2020_4k'); S = exr('hiptyc_2020_4k')
    # the glow of the galaxy, with the faintest stars folded in
    L = lum(S); k = np.percentile(lum(M), 99.5)
    bg = np.maximum(M - 0.008, 0) + np.minimum(S, k * 0.4) * 0.25
    bg = bg / (k * 1.4); bg = 1 - np.exp(-bg * 1.2)
    g = lum(bg)[..., None]; bg = g + (bg - g) * 0.8
    save(np.clip(bg, 0, 1) ** (1 / 2.2), 'galaxy', 78, (3072, 1536))
    # the brighter stars become points
    pk = (L == ndimage.maximum_filter(L, 5)) & (L > 0)
    ys, xs = np.nonzero(pk); flux = ndimage.uniform_filter(L, 5)[ys, xs] * 25
    o = np.argsort(-flux)[:24000]; ys, xs, flux = ys[o], xs[o], flux[o]
    H, W = L.shape
    lon = ((xs + .5) / W - .5) * 2 * np.pi; lat = (.5 - (ys + .5) / H) * np.pi
    d = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], 1)
    col = S[ys, xs]; col = col / np.maximum(col.max(1, keepdims=True), 1e-6)
    mag = np.clip(flux / np.percentile(flux, 99.9), 0, 4)
    pk = Pack(kind='stars', n=len(d)); pk.quant('d', d); pk.add('c', np.round(col * 255), 'u1'); pk.add('m', np.round(np.sqrt(mag / 4) * 255), 'u1'); pk.save('space/stars.bin')


def earth():
    E = gibs('BlueMarble_NextGeneration', 4096, 2048)
    save(E, 'earth', 80, (3072, 1536))
    Es = resize(E, 2048, 1024)
    N = gibs('VIIRS_Black_Marble', 2048, 1024, '2016-01-01')
    Ms = gibs('VIIRS_SNPP_CorrectedReflectance_TrueColor', 2048, 1024, '2023-09-20')
    ocean = ndimage.gaussian_filter(((Es[..., 2] > Es[..., 0] * 1.3) & (lum(Es) < 0.25)).astype(np.float32), 1)
    sat = Ms.max(-1) - Ms.min(-1)
    cl = np.clip((Ms.min(-1) - np.maximum(Es.min(-1), 0.12) - 0.12) / 0.5, 0, 1) ** 1.2 * ss(0.28, 0.1, sat)
    valid = Ms.max(-1) > 0.03
    for s in (60, -60, 120, -120):
        f = np.roll(cl, s, 1); fv = np.roll(valid, s, 1); cl = np.where(valid, cl, f); valid = valid | fv
    lat = np.abs(np.linspace(90, -90, 1024))[:, None]
    cl = cl * ss(84, 70, lat)
    lights = np.clip((lum(N) - 0.16) * 2.0, 0, 1) * (N[..., 0] >= N[..., 2] * 0.9)
    save(np.dstack([cl, ocean, lights]), 'earth_m', 80)


def jupiter():
    J = np.asarray(Image.open(get('https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.jpg', 'jup.jpg')).convert('RGB')).astype(np.float32) / 255
    J = resize(J, 3072, 1536)
    # a gentle lift of local contrast
    bl = ndimage.gaussian_filter(J, (6, 6, 0)); J = np.clip(J + (J - bl) * 0.6, 0, 1)
    save(J, 'jupiter', 82)


def neptune():
    n = 1024
    a = spectral(n, 2.6, 5, lo=2, aniso=(6, 1)); b = warp(spectral(n, 2.4, 6, lo=4, aniso=(8, 1)), a * 20, a * 6)
    lat = np.linspace(-1, 1, n)[:, None]
    bands = 0.5 + 0.5 * np.sin(lat * 9 + 1) * 0.6 + 0.2 * np.sin(lat * 23)
    t = np.clip(bands * 0.6 + 0.2 + a * 0.06, 0, 1)
    c = np.array([0.10, 0.22, 0.55]) + (np.array([0.30, 0.52, 0.85]) - np.array([0.10, 0.22, 0.55])) * t[..., None]
    y, x = np.mgrid[0:n, 0:n] / n
    spot = np.exp(-(((x - .4) / .05) ** 2 + ((y - .62) / .035) ** 2))
    c = c * (1 - 0.5 * spot[..., None])
    ci = ss(1.3, 2.6, b) * (0.4 + 0.6 * np.exp(-((np.abs(lat) - .45) / .2) ** 2))
    c = c + (1 - c) * ci[..., None] * 0.7
    save(c, 'neptune', 85, (1024, 512))


if __name__ == '__main__':
    for f in (sys.argv[1:] or ['sky', 'earth', 'jupiter', 'neptune']): globals()[f]()
