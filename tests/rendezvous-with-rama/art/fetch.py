# Downloads public-domain and CC0 source imagery into a cache directory.
#   Poly Haven (CC0), NASA GIBS and NASA SVS (public domain)
import os, json
from urllib import request
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

CACHE = os.environ.get('RAMA_CACHE', '/tmp/rama/src')
os.makedirs(CACHE, exist_ok=True)

def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 100:
        for i in range(4):
            try:
                d = request.urlopen(request.Request(url, headers={'User-Agent': 'rama-art/1.0 (https://github.com/ghuntley/labs)'}), timeout=180).read(); break
            except Exception:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p

def gibs(layer, bbox, w, h, time='2004-08-01', fmt='jpeg'):
    b = ','.join(str(v) for v in bbox)
    url = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS={layer}&SRS=EPSG:4326&BBOX={b}&WIDTH={w}&HEIGHT={h}&FORMAT=image/{fmt}&TIME={time}&STYLES='
    return np.asarray(Image.open(get(url, f'{layer}_{b}_{w}_{time}.{fmt}')).convert('RGB')).astype(np.float32) / 255

def ph(name, res='1k'):
    """Poly Haven texture: dict of diff, nor, arm paths."""
    files = json.load(open(get(f'https://api.polyhaven.com/files/{name}', f'{name}.json')))
    out = {}
    for k, key in (('diff', 'Diffuse'), ('nor', 'nor_gl'), ('arm', 'arm'), ('disp', 'Displacement')):
        if key in files and res in files[key]:
            f = files[key][res]; e = 'jpg' if 'jpg' in f else 'png'
            out[k] = get(f[e]['url'], f'{name}_{k}_{res}.{e}')
    return out

def hdri(name, res='1k'):
    """Poly Haven HDR environment map in Radiance format."""
    files = json.load(open(get(f'https://api.polyhaven.com/files/{name}', f'{name}.json')))
    return get(files['hdri'][res]['hdr']['url'], f'{name}_{res}.hdr')
