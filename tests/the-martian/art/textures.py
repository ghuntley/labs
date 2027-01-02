"""python3 textures.py <outdir> [step...]: noise maps, planet maps, the regional map and fonts."""
import sys, os, io, json, shutil, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
from fetch import CACHE, TEX, FONTS, get, many, gibs_url, TREK, MOLA

out = sys.argv[1] if len(sys.argv) > 1 else '.'


def rd(p, n=None, mode='RGB'):
    im = Image.open(p).convert(mode)
    if n: im = im.resize((n, n) if isinstance(n, int) else n, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def save(a, name, q=82, **kw):
    p = f'{out}/{name}'; os.makedirs(os.path.dirname(p), exist_ok=True)
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im.save(p, quality=q, method=5, **kw); print(name, os.path.getsize(p) // 1024, 'KB')


def spectral(n, beta, seed, lo=1):
    rng = np.random.default_rng(seed); f = np.fft.fftfreq(n) * n; r = np.hypot(*np.meshgrid(f, f)); r[0, 0] = 1
    amp = 1 / r ** (beta / 2); amp[r < lo] = 0
    a = np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random((n, n)))).real
    return ((a - a.mean()) / a.std()).astype(np.float32)


def n01(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)


def surfaces():
    T = lambda k, m, n: rd(f'{CACHE}/ph/{TEX[k]}/{m}.jpg', n)
    # macro variation: R scan luminance, G broad noise, B mid noise
    mac = n01(T('macro', 'diff', 1024).mean(-1))
    save(np.dstack([mac, n01(spectral(1024, 3.0, 1, 2)), n01(spectral(1024, 2.2, 2, 8))]), 't/macro.webp', 75)
    # tileable fx noise
    n = 256
    save(np.dstack([n01(spectral(n, 2.4, 5, 3)), n01(spectral(n, 1.8, 6, 6)), n01(spectral(n, 3.2, 7, 2))]), 't/noise.webp', 90)


def mola():
    a = np.fromfile(get(MOLA, 'mola/megt.img'), '>i2').reshape(2880, 5760).astype(np.float32)
    return np.roll(a, 2880, 1)  # now -180..180


def trek(z, lon0, lat0, lon1, lat1):
    """Mosaic of Viking colour tiles covering a lon/lat box (north-up)."""
    deg = 180 / 2 ** z
    c0, c1 = int((lon0 + 180) // deg), int((lon1 + 180 - 1e-6) // deg); r0, r1 = int((90 - lat1) // deg), int((90 - lat0 - 1e-6) // deg)
    jobs = [(TREK.format(z=z, r=r, c=c), f'trek/{z}_{r}_{c}.jpg') for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]
    fs = many(jobs); W, H = c1 - c0 + 1, r1 - r0 + 1
    im = Image.new('RGB', (W * 256, H * 256))
    for i, f in enumerate(fs): im.paste(Image.open(f).convert('RGB'), ((i % W) * 256, (i // W) * 256))
    px = 256 / deg; x0 = (lon0 + 180 - c0 * deg) * px; y0 = (90 - lat1 - r0 * deg) * px
    return im.crop((round(x0), round(y0), round(x0 + (lon1 - lon0) * px), round(y0 + (lat1 - lat0) * px)))


def hillshade(h, k=1.0):
    gy, gx = np.gradient(h); nx, ny = -gx * k, -gy * k; l = np.array([-.6, -.6, .53]); l /= np.linalg.norm(l)
    return (nx * l[0] + ny * l[1] + l[2]) / np.sqrt(nx ** 2 + ny ** 2 + 1)


# Regional map frame, shared with core/world.js
MAP = dict(lon0=-40.0, lon1=24.0, lat0=-10.0, lat1=38.0)  # 4:3
SITES = {'Ares 3': (-28.5, 31.2), 'Rover': (-29.6, 28.9), 'Pathfinder': (-33.2, 19.1), 'Mawrth Vallis': (-18.5, 22.5), 'Schiaparelli': (16.8, -2.7), 'Ares 4': (14.5, -4.0),
         'Opportunity': (-5.5, -1.9), 'Trouvelot': (-13.0, 16.2), 'Rutherford': (-10.6, 19.2), 'Marth': (3.4, 13.0), 'Arabia Terra': (5, 21), 'Acidalia Planitia': (-22, 33.5),
         'Meridiani': (-3, 3), 'Becquerel': (-8, 21.9)}


def region():
    W, H = 1600, 1200; b = MAP
    col = np.asarray(trek(5, b['lon0'], b['lat0'], b['lon1'], b['lat1']).resize((W, H), Image.LANCZOS), np.float32) / 255
    dem = mola(); x0, x1 = int((b['lon0'] + 180) * 16), int((b['lon1'] + 180) * 16); y0, y1 = int((90 - b['lat1']) * 16), int((90 - b['lat0']) * 16)
    h = np.asarray(Image.fromarray(dem[y0:y1, x0:x1]).resize((W, H), Image.BICUBIC))
    sh = hillshade(ndimage.gaussian_filter(h, .8), .012)
    e = n01(h, .5, 99.5)
    ramp = np.array([[.20, .11, .09], [.45, .24, .14], [.70, .45, .28], [.86, .68, .50]], np.float32)
    t = e * 3; i = np.minimum(t.astype(int), 2); f = (t - i)[..., None]; tint = ramp[i] * (1 - f) + ramp[i + 1] * f
    L = col.mean(-1, keepdims=True)
    img = (tint * .6 + col * .4) * (.45 + .9 * sh[..., None]) * (.75 + .5 * n01(L[..., 0])[..., None])
    save(img, 'map.webp', 80)
    print(json.dumps({k: [round((lo - b["lon0"]) / (b["lon1"] - b["lon0"]), 4), round((b["lat1"] - la) / (b["lat1"] - b["lat0"]), 4)] for k, (lo, la) in SITES.items()}))


def warm(g, span=(0, 1)):
    """Pull the Viking mosaic toward a natural ochre, keeping ice white."""
    L = g.mean(-1); t = span[0] + (span[1] - span[0]) * n01(L, 1, 99.5)
    ramp = np.array([[.16, .09, .06], [.42, .22, .12], [.68, .40, .23], [.86, .62, .42]], np.float32)
    q = np.clip(t, 0, .999) * 3; i = q.astype(int); f = (q - i)[..., None]; c = ramp[i] * (1 - f) + ramp[i + 1] * f
    ice = np.clip((g.min(-1) - .62) * 5, 0, 1)[..., None]
    return (c * .8 + g * .2) * (1 - ice) + g * ice


def planets():
    g = np.asarray(trek(3, -180, -90, 180, 90).resize((2048, 1024), Image.LANCZOS), np.float32) / 255
    dem = np.asarray(Image.fromarray(mola()).resize((2048, 1024), Image.BICUBIC))
    sh = hillshade(dem, .004)
    save(warm(g) * (.72 + .5 * sh[..., None]), 'mars.webp', 80)
    # a close orbital swath over Arabia Terra for the view from Hermes
    sw = np.asarray(trek(5, -10, -5, 30, 35).resize((2048, 2048), Image.LANCZOS), np.float32) / 255
    d = mola()[(90 - 35) * 16:(90 + 5) * 16, 170 * 16:210 * 16]
    d = np.asarray(Image.fromarray(d).resize((2048, 2048), Image.BICUBIC))
    save(warm(sw, (.18, .85)) * (.7 + .55 * hillshade(ndimage.gaussian_filter(d, 1.5), .01)[..., None]), 'mars_hi.webp', 78)
    e = rd(get(gibs_url('BlueMarble_NextGeneration', (-180, -90, 180, 90), 2048, 1024), 'earth.jpg'))
    save(e, 'earth.webp', 85)
    c = rd(get(gibs_url('VIIRS_SNPP_CorrectedReflectance_TrueColor', (-180, -90, 180, 90), 2048, 1024, '2023-06-01'), 'viirs.jpg'))
    cl = np.clip((c.min(-1) - np.maximum(e.min(-1), .08) - .05) / .6, 0, 1)
    lat = np.abs(np.linspace(90, -90, 1024))[:, None]; fill = n01(np.asarray(Image.fromarray(spectral(1024, 2.6, 3, 4)).resize((2048, 1024)))) 
    cl = np.where(c.max(-1) < .03, np.clip(fill - .45, 0, 1) * 1.5, cl)
    save(np.asarray(Image.fromarray((ndimage.gaussian_filter(cl, .7) * 255).astype(np.uint8)).resize((1024, 512), Image.LANCZOS)) / 255., 'clouds.webp', 75)
    s = rd(f'{CACHE}/nasa/stars.jpg', (2048, 1024)); save(np.clip(s * 1.6, 0, 1), 'stars.webp', 70)
    save(rd(f'{CACHE}/nasa/phobos.jpg', (512, 256)), 'phobos.webp', 80)


def fonts():
    from fontTools import subset
    os.makedirs(f'{out}/f', exist_ok=True)
    for k, f in FONTS.items():
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'tnum']
        ft = subset.load_font(f'{CACHE}/fonts/{f.split("/")[1]}.ttf', o); s = subset.Subsetter(o)
        s.populate(unicodes=list(range(32, 127)) + list(range(160, 256)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x2192, 0x2190, 0x2191, 0x2193, 0x2212, 0x2264, 0x2265, 0x2713, 0x25b2, 0x25bc])
        s.subset(ft); subset.save_font(ft, f'{out}/f/{k}.woff2', o)
    for n in ('OFL-barlow.txt', 'OFL-plex.txt'): shutil.copy(f'{CACHE}/fonts/{n}', f'{out}/f/{n}')


if __name__ == '__main__':
    for s in sys.argv[2:] or ['surfaces', 'region', 'planets', 'fonts']: globals()[s]()
