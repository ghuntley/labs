# Downloads public source imagery into a cache directory.
#   NASA GIBS (public domain), AWS Terrain Tiles (Mapzen)
import sys, os, math, io
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

CACHE = os.environ.get('XW_CACHE', '/tmp/xw/src')
os.makedirs(CACHE, exist_ok=True)

def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 100:
        for i in range(4):
            try:
                d = request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 xwing-art'}), timeout=120).read(); break
            except Exception as e:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p

def gibs(layer, bbox, w, h, time='2004-08-01', fmt='jpeg'):
    b = ','.join(str(v) for v in bbox)
    url = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS={layer}&SRS=EPSG:4326&BBOX={b}&WIDTH={w}&HEIGHT={h}&FORMAT=image/{fmt}&TIME={time}&STYLES='
    return np.asarray(Image.open(get(url, f'{layer}_{b}_{w}_{time}.{fmt}')).convert('RGB')).astype(np.float32) / 255

def tile_xy(lon, lat, z):
    n = 2 ** z; x = (lon + 180) / 360 * n; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y

def tiles(kind, lon, lat, z, k):
    """k x k block of web-mercator tiles centred on lon/lat."""
    cx, cy = tile_xy(lon, lat, z); x0, y0 = int(cx - k / 2 + 0.5), int(cy - k / 2 + 0.5)
    def one(ij):
        i, j = ij; x, y = x0 + i, y0 + j
        if kind == 'dem':
            a = np.asarray(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', f'dem_{z}_{x}_{y}.png')).convert('RGB')).astype(np.float32)
            return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        raise ValueError(kind)
    with ThreadPoolExecutor(12) as ex: res = list(ex.map(one, [(i, j) for j in range(k) for i in range(k)]))
    return np.concatenate([np.concatenate(res[j * k:(j + 1) * k], 1) for j in range(k)], 0)
