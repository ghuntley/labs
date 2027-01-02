"""Real elevation from the USGS 3D Elevation Program (public domain, United States coverage).

  python -m nature.dem --lat 37.0 --lon -110.1 --size 6000 --res 1024 --out mesa.bin [--heading 90] [--preview mesa.jpg]

`heading` is the compass bearing that ends up along -z, so a vista can be turned to face the usual view direction.
"""
import argparse, io, math, os, time
from urllib import request, parse
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage
from .common import SRC, smooth

URL = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
CREDIT = dict(source='USGS 3D Elevation Program', id='3dep', author='U.S. Geological Survey', licence='Public domain',
              url='https://www.usgs.gov/3d-elevation-program')
NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'
NAIP_CREDIT = dict(source='USDA National Agriculture Imagery Program', id='naip', author='U.S. Department of Agriculture', licence='Public domain',
                   url='https://naip-usdaonline.hub.arcgis.com/')


def _merc(lat, lon):
    return lon * 20037508.34 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137


def read_tiff(path):
    """Float32 GeoTIFF. Empty tiles (open sea) are stored sparsely, which Pillow does not decode."""
    im = Image.open(path); t = im.tag_v2
    if t.get(259, 1) != 1 or 324 not in t: return np.asarray(im, np.float64)
    raw = open(path, 'rb').read(); dt = '<f4' if raw[:2] == b'II' else '>f4'
    W, H, tw, th = t[256], t[257], t[322], t[323]; nx = -(-W // tw)
    out = np.full((-(-H // th) * th, nx * tw), np.nan, np.float32)
    for i, (o, n) in enumerate(zip(t[324], t[325])):
        if n == tw * th * 4: out[i // nx * th:(i // nx + 1) * th, i % nx * tw:(i % nx + 1) * tw] = np.frombuffer(raw, dt, tw * th, o).reshape(th, tw)
    return out[:H, :W].astype(np.float64)


def _get(url, sub, lat, lon, size, res, east, north, **extra):
    path = os.path.join(SRC, sub, f'{lat:.5f}_{lon:.5f}_{size:.0f}_{res}_{east:.0f}_{north:.0f}.tif')
    if not os.path.exists(path):
        k = 1 / math.cos(math.radians(lat))
        x, y = _merc(lat, lon); x += east * k; y += north * k; h = size / 2 * k
        q = parse.urlencode(dict(bbox=f'{x - h},{y - h},{x + h},{y + h}', bboxSR=3857, imageSR=3857, size=f'{res},{res}', format='tiff',
                                 interpolation='RSP_BilinearInterpolation', f='image', **extra))
        for i in range(5):
            try:
                d = request.urlopen(request.Request(url + '?' + q, headers={'User-Agent': 'labs-book-kit-nature'}), timeout=240).read()
                if d[:2] not in (b'II', b'MM'): raise RuntimeError(d[:200])
                break
            except Exception:
                if i == 4: raise
                time.sleep(3 + 4 * i)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path + '.part', 'wb').write(d); os.replace(path + '.part', path)
    return path


def imagery(lat, lon, size, res=1024, east=0.0, north=0.0):
    """Aerial photograph of the same square: float [res, res, 4] of red, green, blue and near infrared."""
    path = _get(NAIP, 'naip', lat, lon, size, res, east, north, bandIds='0,1,2,3', renderingRule='{"rasterFunction":"None"}')
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    return a[..., [2, 1, 0, 3]].astype(np.float32) / 255


def fetch(lat, lon, size, res=1024, east=0.0, north=0.0):
    """Heights in metres, row 0 at the north edge. (east, north) shift the centre in metres."""
    path = _get(URL, 'dem', lat, lon, size, res, east, north, pixelType='F32', noDataInterpretation='esriNoDataMatchAny')
    a = read_tiff(path)
    bad = ~np.isfinite(a) | (a < -500) | (a > 9000)
    if bad.any():
        if bad.all(): raise RuntimeError('no elevation data here')
        a = a.copy(); a[bad] = np.nan
    return a


def fill(a, value=None):
    bad = np.isnan(a)
    if not bad.any(): return a
    if value is not None: return np.where(bad, value, a)
    i = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
    return a[tuple(i)]


class Site:
    """A place on the map, turned so that compass `heading` lies along -z. Local (x, z) in metres about (lat, lon)."""

    def __init__(self, lat, lon, heading=0.0, sea=False):
        self.lat, self.lon, self.a, self.sea = lat, lon, math.radians(heading), sea

    def to_en(self, x, z):
        c, s = math.cos(self.a), math.sin(self.a)
        # local -z points along the heading (east = sin, north = cos); local +x is 90 degrees clockwise of it
        return x * c - z * s, -x * s - z * c

    def _window(self, src, size, res, center, order=3):
        e, n = self.to_en(*center)
        turn = abs(math.cos(self.a)) + abs(math.sin(self.a))
        big = math.ceil(size * turn / 10) * 10 if turn > 1.001 else size
        r = min(2048, int(math.ceil(res * big / size / 64)) * 64) if turn > 1.001 else res
        a = src(self.lat, self.lon, big, r, round(e), round(n))
        if turn <= 1.001 and abs(math.sin(self.a / 2)) < 1e-3: return a
        c = (np.arange(res) / (res - 1) - 0.5) * size
        X, Z = np.meshgrid(c, c); E, N = self.to_en(X, Z)
        co = [(-N / big + 0.5) * (r - 1), (E / big + 0.5) * (r - 1)]
        if a.ndim == 3: return np.dstack([ndimage.map_coordinates(a[..., i], co, order=order, mode='nearest') for i in range(a.shape[2])])
        return ndimage.map_coordinates(a, co, order=order, mode='nearest')

    def heights(self, size, res=1024, center=(0.0, 0.0)):
        return self._window(lambda *q: fill(fetch(*q), 0.0 if self.sea else None), size, res, center)

    def imagery(self, size, res=1024, center=(0.0, 0.0)):
        return self._window(imagery, size, res, center, 1)


def offset(lat, lon, east, north):
    """Latitude and longitude of a point `east` and `north` metres away."""
    k = 1 / math.cos(math.radians(lat)); x, y = _merc(lat, lon); x += east * k; y += north * k
    return math.degrees(2 * math.atan(math.exp(y / 6378137))) - 90, x / 20037508.34 * 180


def sharpen(h, cell, amt=0.5, radius=3.0):
    """Restores crispness lost to resampling."""
    return h + (h - ndimage.gaussian_filter(h, radius, mode='nearest')) * amt


def sea_level(h):
    """Height at which the survey flattened the sea: the commonest low value."""
    low = h[(h > -5) & (h < 3)]
    if low.size < h.size * 0.02: return 0.0
    hist, e = np.histogram(low[low != 0] if (low != 0).mean() > 0.2 else low, bins=80, range=(-5, 3))
    return float(max(0.0, e[hist.argmax() + 1]))


def seabed(h, cell, slope=0.05, deep=40.0, level=None):
    """3DEP stops at the waterline. Grows a plausible bed offshore, steeper below cliffs than below beaches."""
    if level is None: level = sea_level(h) + 0.4
    sea = h <= level
    lab, n = ndimage.label(sea)
    if n:
        sizes = np.bincount(lab.ravel()); sizes[0] = 0; sea = sizes[lab] > max(50, h.size * 0.002)
    if not sea.any() or sea.all(): return h, sea
    d, (iy, ix) = ndimage.distance_transform_edt(sea, return_indices=True); d = d * cell
    land = ndimage.maximum_filter(np.where(sea, 0, h), size=max(3, int(60 / cell)))
    steep = smooth(6, 30, ndimage.gaussian_filter(land[iy, ix], max(1, 40 / cell)))
    s = slope * (1 + 3 * steep)
    bed = -deep * (1 - np.exp(-d * s / deep)) - steep * 2.5 * smooth(0, 12, d)
    return np.where(sea, bed, np.maximum(h - level, 0.02)), sea


def tidy(h, cell, radius=14.0, flat=(0.06, 0.16)):
    """Erases road cuts, embankments and survey speckle from gentle ground."""
    s = radius / cell
    broad = ndimage.gaussian_filter(h, s, mode='nearest')
    gz, gx = np.gradient(broad, cell); w = 1 - smooth(flat[0], flat[1], np.hypot(gx, gz))
    w = ndimage.gaussian_filter(w, s * 0.5)
    soft = ndimage.gaussian_filter(ndimage.median_filter(h, size=max(3, int(s * 0.8)) | 1), s * 0.5, mode='nearest')
    return h * (1 - w) + soft * w


def pair(site, far_size, near_size=1024, res=1024, near_center=(0, 0), far_center=(0, 0), shape='custom', datum=None, scale=1.0, edit=None, sea=False, clean=14.0, crisp=0.35):
    """Far and near Terrain objects in one frame whose origin is the site."""
    from . import terrain as T
    hf = site.heights(far_size, res, far_center); hn = site.heights(near_size, res, near_center)
    if clean: hn = tidy(hn, near_size / res, clean)
    if sea:
        lv = sea_level(hf) + 0.4; hf, _ = seabed(hf, far_size / res, level=lv); hn, _ = seabed(hn, near_size / res, level=lv); datum = 0.0
    else:
        hf = sharpen(hf, far_size / res, crisp); hn = sharpen(hn, near_size / res, crisp)
    X, Z = T.grid(res, near_size); X = X + near_center[0]; Z = Z + near_center[1]
    if datum is None:
        i = int(np.clip((-near_center[0] / near_size + 0.5) * (res - 1), 0, res - 1)); j = int(np.clip((-near_center[1] / near_size + 0.5) * (res - 1), 0, res - 1))
        datum = float(hn[j, i])
    hf = (hf - datum) * scale; hn = (hn - datum) * scale
    XF, ZF = T.grid(res, far_size); XF = XF + far_center[0]; ZF = ZF + far_center[1]
    if edit: hf = edit(XF, ZF, hf, False); hn = edit(X, Z, hn, True)
    co = [((Z - far_center[1]) / far_size + 0.5) * (res - 1), ((X - far_center[0]) / far_size + 0.5) * (res - 1)]
    base = ndimage.map_coordinates(hf, co, order=1, mode='nearest')
    w = smooth(0.85, 0.99, np.maximum(np.abs(X - near_center[0]), np.abs(Z - near_center[1])) / (near_size / 2))
    hn = hn * (1 - w) + base * w
    water = 0.0 if sea else None
    far = T.Terrain(hf, far_size, shape, water).analyse(); near = T.Terrain(hn, near_size, shape, water).analyse()
    # broad masks come from the far field so the two agree
    at = lambda a: ndimage.map_coordinates(a, co, order=1, mode='nearest')
    near.moisture = np.clip(at(far.moisture) * 0.7 + near.moisture * 0.3, 0, 1)
    near.ao = np.minimum(near.ao, 1) * np.clip(at(far.ao) / max(0.5, float(at(far.ao).max())), 0.5, 1)
    near.flow = np.maximum(near.flow * 0.8, at(far.flow) * smooth(0.5, 0.8, at(far.flow)))
    far.meta['center'] = [float(v) for v in far_center]; near.meta['center'] = [float(v) for v in near_center]
    for t in (far, near): t.meta['datumM'] = round(float(datum), 1)
    far.X, far.Z, near.X, near.Z = XF, ZF, X, Z
    return far, near


if __name__ == '__main__':
    from . import terrain as T
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--lat', type=float, required=True); ap.add_argument('--lon', type=float, required=True)
    ap.add_argument('--size', type=float, default=4000); ap.add_argument('--res', type=int, default=1024); ap.add_argument('--heading', type=float, default=0)
    ap.add_argument('--sea', action='store_true'); ap.add_argument('--out', required=True); ap.add_argument('--preview')
    a = ap.parse_args()
    h = Site(a.lat, a.lon, a.heading, a.sea).heights(a.size, a.res)
    if a.sea: h, _ = seabed(h, a.size / a.res)
    t = T.Terrain(h if a.sea else h - h[a.res // 2, a.res // 2], a.size, 'dem', 0.0 if a.sea else None).analyse()
    print(a.out, t.save(a.out) // 1024, 'KB')
    if a.preview: t.preview(a.preview)
