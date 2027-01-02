"""Downloads source assets into a cache directory (DF_SRC): CC0 scans from Poly Haven, NASA's map of
Jupiter, the CC0 MakeHuman asset packs and OFL fonts from Google Fonts.
Also needed there: mpfb2 (git clone https://github.com/makehumancommunity/mpfb2)."""
import json, os, sys, time
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('DF_SRC', '/tmp/df/src')
CACHE = os.path.join(SRC, 'ph')

# name in game -> Poly Haven id
TEX = {
    'sand': 'coast_sand_01',
    'snow': 'snow_02',
    'cracked': 'mud_cracked_dry_03',
    'regolith': 'moon_dusted_01',
    'rust': 'rusty_metal_02',
    'plate': 'metal_plate',
    'corrugated': 'worn_corrugated_iron',
    'tiles': 'long_white_tiles',
    'terrazzo': 'terrazzo_tiles',
    'greytiles': 'large_grey_tiles',
    'greybrick': 'castle_brick_07',
    'rooftile': 'roof_09',
    'parquet': 'herringbone_parquet',
    'mud': 'brown_mud_02',
}

HDRI = {}
ENV = {
    'gallery': 'old_hall',
    'hall': 'dancing_hall',
    'works': 'industrial_pipe_and_valve_01',
    'night': 'dikhololo_night',
}
FONTS = ['barlow/Barlow-Medium.ttf', 'barlowcondensed/BarlowCondensed-SemiBold.ttf']


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'the-dark-forest-asset-build'}), timeout=120).read()
            break
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 2)
    if not path: return d
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(d)
    return path


def files(asset):
    return json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'{CACHE}/{asset}/files.json')))


def tex(name):
    a = TEX[name]; f = files(a); out = {}
    diff = next(k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f) if any(k in f for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color')) else next(k for k in f if 'diff' in k.lower() or 'col' in k.lower())
    for key, k in (('a', diff), ('n', 'nor_gl'), ('arm', 'arm'), ('d', 'Displacement')):
        if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    if 'arm' not in out:
        for key, k in (('r', 'Rough'), ('o', 'AO')):
            if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    return out


def hdri(name, res='1k'):
    a = HDRI.get(name) or ENV[name]; f = files(a)
    return get(f['hdri'][res]['hdr']['url'], f'{CACHE}/{a}/{res}.hdr')


def font(name):
    B = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
    get(f'{B}{name.split("/")[0]}/OFL.txt', f'{SRC}/fonts/{name.split("/")[0]}-OFL.txt')
    return get(B + name, f'{SRC}/fonts/{os.path.basename(name)}')


def model(asset):
    g = files(asset)['gltf']['1k']['gltf']
    root = f'{CACHE}/{asset}'
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{root}/{rel}')
    return get(g['url'], f'{root}/{asset}.gltf')


PACKS = ['suits01', 'shirts01', 'pants01', 'hair01', 'shoes01']
LICENCE = {}


def pack(name):
    import io, zipfile
    if os.path.isdir(f'{SRC}/{name}'): return
    B = 'https://files.makehumancommunity.org'
    url = f'{B}/functional/{name}.zip' if name in ('faceunits01', 'visemes02') else f'{B}/asset_packs/makehuman_system_assets/{name}.zip' if name.startswith('makehuman') else f'{B}/asset_packs/{name}/{name}_{LICENCE.get(name, "cc0")}.zip'
    zipfile.ZipFile(io.BytesIO(get(url))).extractall(f'{SRC}/{name}')


def jupiter():
    get('https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.jpg', f'{SRC}/nasa/jup.jpg')


if __name__ == '__main__':
    def safe(fn):
        def w(n):
            try: fn(n)
            except Exception as e: print('FAIL', n, e)
        return w
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(safe(tex), TEX)); list(ex.map(safe(hdri), ENV)); list(ex.map(safe(font), FONTS))
        list(ex.map(safe(pack), ['faceunits01', 'visemes02', 'makehuman_system_assets_cc0', *PACKS])); jupiter()
    print('fetched')
