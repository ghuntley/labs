"""Downloads CC0 source assets into IT_SRC: surface scans from Poly Haven, leaves from ambientCG
and the MakeHuman asset packs. Also needed there: mpfb2 (git clone https://github.com/makehumancommunity/mpfb2)."""
import io, json, os, sys, time, zipfile
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('IT_SRC', '/tmp/it/src')
CACHE = os.path.join(SRC, 'ph')

# name in game -> Poly Haven id
TEX = {
    'bark': 'pine_bark',
    'bark2': 'bark_brown_02',
    'roots': 'roots',
    'moss': 'moss_wood',
    'rock': 'rock_face_03',
    'lichen': 'mossy_rock',
    'planks': 'weathered_brown_planks',
    'wood': 'rough_wood',
    'thatch': 'thatch_roof_angled',
    'bamboo': 'bamboo_wall_02',
    'linen': 'rough_linen',
    'leather': 'leather_white',
    'metal': 'metal_plate',
    'rust': 'rusty_metal_02',
    'grass': 'leafy_grass',
    'soil': 'farm_soil',
    'coral': 'coral_ground_02',
    'knit': 'knitted_fleece',
}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'integral-trees-asset-build'}), timeout=120).read()
            break
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 2)
    if not path: return d
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(d)
    return path


def tex(name):
    a = TEX[name]; f = json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{CACHE}/{a}/files.json'))); out = {}
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'col1', 'Color') if k in f), None) or next(k for k in f if 'diff' in k.lower() or 'col' in k.lower())
    for key, k in (('a', diff), ('n', 'nor_gl'), ('arm', 'arm'), ('d', 'Displacement')):
        if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    if 'arm' not in out:
        for key, k in (('r', 'Rough'), ('o', 'AO')):
            if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    return out


LEAVES = ['LeafSet010', 'LeafSet014', 'LeafSet016', 'LeafSet019', 'LeafSet022', 'LeafSet024', 'LeafSet027', 'LeafSet028', 'LeafSet030']


def leaves(asset):
    d = f'{SRC}/acg/{asset}'
    if not os.path.isdir(d): zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip'))).extractall(d)
    return d


PACKS = ['hair01']


def pack(name):
    if os.path.isdir(f'{SRC}/{name}'): return
    B = 'https://files.makehumancommunity.org'
    url = f'{B}/functional/faceunits01.zip' if name == 'faceunits01' else f'{B}/asset_packs/makehuman_system_assets/{name}.zip' if name.startswith('makehuman') else f'{B}/asset_packs/{name}/{name}_cc0.zip'
    zipfile.ZipFile(io.BytesIO(get(url))).extractall(f'{SRC}/{name}')


if __name__ == '__main__':
    def safe(fn):
        def w(n):
            try: fn(n)
            except Exception as e: print('FAIL', n, e)
        return w
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(safe(tex), TEX)); list(ex.map(safe(leaves), LEAVES))
        list(ex.map(safe(pack), ['faceunits01', 'makehuman_system_assets_cc0', *PACKS]))
    print('fetched')
