"""Downloads source assets into a cache directory (BS_SRC): CC0 scans from Poly Haven and ambientCG,
and the CC0 MakeHuman asset packs.
Also needed there: mpfb2 (git clone https://github.com/makehumancommunity/mpfb2) and
ual1.glb, ual2.glb from Quaternius' Universal Animation Library 1 and 2 (https://quaternius.itch.io)."""
import json, os, sys, time
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('BS_SRC', '/tmp/wit/src')
CACHE = os.path.join(SRC, 'ph')

# name in game -> Poly Haven id
TEX = {
    'floor': 'laminate_floor_02',
    'wood': 'oak_veneer_01',
    'darkwood': 'wood_table_worn',
    'plaster': 'beige_wall_001',
    'brick': 'red_brick_03',
    'grass': 'leafy_grass',
    'soil': 'farm_soil',
    'bark': 'bark_willow',
    'rock': 'dark_rock_02',
    'cragrock': 'rock_boulder_cracked',
    'aerial': 'aerial_grass_rock',
    'marble': 'marble_01',
    'concrete': 'concrete_wall_008',
    'smooth': 'smooth_concrete_floor',
    'asphalt': 'clean_asphalt',
    'paving': 'large_grey_tiles',
    'facade': 'rectangular_facade_tiles',
    'terrazzo': 'terrazzo_tiles',
    'rubber': 'rubber_tiles',
    'metal': 'blue_metal_plate',
    'tread': 'metal_plate',
    'rust': 'rusty_metal_02',
    'linen': 'rough_linen',
    'velvet': 'velour_velvet',
    'leather': 'leather_white',
    'carpet': 'dirty_carpet',
    'knit': 'knitted_fleece',
}

HDRI = {
    'golden': 'belfast_sunset_puresky',
    'night': 'qwantani_moonrise_puresky',
}

# Photographed surroundings that light interiors and painted skies without being seen.
PROBES = {
    'ship': 'moon_lab', 'works': 'industrial_pipe_and_valve_01', 'hangar': 'aircraft_workshop_01', 'clinic': 'surgery', 'bar': 'warm_bar',
    'neon': 'neon_photostudio', 'home': 'hotel_room', 'studio': 'white_home_studio', 'cave': 'small_cave', 'tunnel': 'concrete_tunnel',
    'city': 'modern_buildings_night', 'stars': 'qwantani_moonrise_puresky', 'tent': 'floral_tent', 'vault': 'bank_vault',
}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'blindsight-asset-build'}), timeout=120).read()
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
    for key, k in (('a', diff), ('n', 'nor_gl'), ('arm', 'arm')):
        if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    if 'arm' not in out:
        for key, k in (('r', 'Rough'), ('o', 'AO')):
            if k in f: out[key] = get(f[k]['1k']['jpg']['url'], f'{CACHE}/{a}/{key}.jpg')
    if 'Displacement' in f: out['h'] = get(f['Displacement']['1k']['png']['url'], f'{CACHE}/{a}/h.png')  # 16-bit height for parallax
    return out


def hdri(name, res='1k'):
    a = HDRI.get(name) or PROBES[name]; f = files(a)
    return get(f['hdri'][res]['hdr']['url'], f'{CACHE}/{a}/{res}.hdr')


def model(asset):
    g = files(asset)['gltf']['1k']['gltf']
    root = f'{CACHE}/{asset}'
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{root}/{rel}')
    return get(g['url'], f'{root}/{asset}.gltf')


# CC0 wear, grime and street decals from ambientCG, packed by wear.py
WEAR = ['SurfaceImperfections003', 'SurfaceImperfections008', 'SurfaceImperfections013', 'Fingerprints002', 'Smear002', 'Scratches001', 'Scratches003', 'Scratches005',
        'Leaking001', 'Leaking003', 'Leaking006', 'Leaking008', 'Leaking012A', 'ManholeCover007', 'Grate002', 'AsphaltDamage001', 'LeafSet030']


def leaves(asset):
    import io, zipfile
    d = f'{SRC}/acg/{asset}'
    if not os.path.isdir(d): zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip'))).extractall(d)
    return d


PACKS = ['suits01', 'suits02', 'shirts01', 'pants01', 'hair01', 'shoes01']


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
        list(ex.map(safe(tex), TEX)); list(ex.map(safe(hdri), [*HDRI, *PROBES])); list(ex.map(safe(leaves), WEAR)); list(ex.map(safe(model), sys.argv[1:]))
        list(ex.map(safe(pack), ['faceunits01', 'makehuman_system_assets_cc0', *PACKS]))
    print('fetched')
