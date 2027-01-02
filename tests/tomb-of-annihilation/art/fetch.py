"""Downloads source assets into a cache directory (TOA_SRC): CC0 scans from Poly Haven
and the CC0 MakeHuman asset packs.
Also needed there: mpfb2 (git clone https://github.com/makehumancommunity/mpfb2) and
ual1.glb, ual2.glb from Quaternius' Universal Animation Library 1 and 2 (https://quaternius.itch.io)."""
import json, os, sys, time
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('TOA_SRC', '/tmp/toa/src')
CACHE = os.path.join(SRC, 'ph')

# name in game -> Poly Haven id
TEX = {
    'floor': 'wood_floor_worn', 'planks': 'weathered_brown_planks', 'wood': 'oak_veneer_01', 'darkwood': 'medieval_wood',
    'plaster': 'white_stucco', 'oldplaster': 'worn_mossy_plasterwall', 'clay': 'clay_plaster', 'bamboo': 'bamboo_wall',
    'roof': 'clay_roof_tiles_02', 'thatch': 'reed_roof_04', 'cobble': 'cobblestone_floor_04', 'mossy': 'mossy_stone_wall',
    'stone': 'rustic_stone_wall', 'blocks': 'large_sandstone_blocks', 'temple': 'medieval_blocks_03', 'tiles': 'monastery_stone_floor',
    'slabs': 'seaworn_stone_tiles', 'marble': 'marble_01', 'terra': 'patterned_terracotta_tiling',
    'leaves': 'forest_leaves_02', 'grass': 'leafy_grass', 'mud': 'brown_mud_leaves_01', 'soil': 'forest_floor', 'sand': 'coast_sand_01',
    'ash': 'burned_ground_01', 'bark': 'bark_brown_02', 'palmbark': 'palm_tree_bark', 'rock': 'mossy_rock', 'cragrock': 'rock_face',
    'cliff': 'rock_wall_08', 'aerial': 'aerial_grass_rock', 'coral': 'coral_ground_02', 'rust': 'rusty_metal_02', 'metal': 'blue_metal_plate',
    'linen': 'rough_linen', 'velvet': 'velour_velvet', 'leather': 'brown_leather', 'knit': 'knitted_fleece',
}

HDRI = {
    'day': 'kloofendal_48d_partly_cloudy_puresky',
    'golden': 'belfast_sunset_puresky',
    'overcast': 'kloofendal_overcast_puresky',
    'night': 'qwantani_moonrise_puresky',
}
# Photographed light used only to light and reflect, never shown as a sky.
ENV = {'jungle': 'rainforest_trail', 'tomb': 'sepulchral_chapel_basement', 'cave': 'small_cave', 'fire': 'fireplace', 'hall': 'chapel_day'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'tomb-of-annihilation-asset-build'}), timeout=120).read()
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
    for key, k in (('a', diff), ('n', 'nor_gl'), ('arm', 'arm'), ('h', 'Displacement')):
        if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    if 'arm' not in out:
        for key, k in (('r', 'Rough'), ('o', 'AO')):
            if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    return out


def hdri(name, res='1k'):
    a = {**HDRI, **ENV}[name]; f = files(a)
    return get(f['hdri'][res]['hdr']['url'], f'{CACHE}/{a}/{res}.hdr')


def model(asset):
    g = files(asset)['gltf']['1k']['gltf']
    root = f'{CACHE}/{asset}'
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{root}/{rel}')
    return get(g['url'], f'{root}/{asset}.gltf')


PACKS = ['bodyparts05', 'hair01', 'shoes01', 'suits02', 'dress01', 'shirts01', 'hats02', 'pants01']


def pack(name):
    import io, zipfile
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
        list(ex.map(safe(tex), TEX)); list(ex.map(safe(model), sys.argv[1:]))
        list(ex.map(safe(pack), ['faceunits01', 'makehuman_system_assets_cc0', *PACKS]))
    print('fetched')
