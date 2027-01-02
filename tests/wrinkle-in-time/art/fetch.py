"""Downloads source assets into a cache directory (WIT_SRC): CC0 scans from Poly Haven and ambientCG,
NASA's Moon and Mars maps and the CC0 MakeHuman asset packs.
Also needed there: mpfb2 (git clone https://github.com/makehumancommunity/mpfb2) and
ual1.glb, ual2.glb from Quaternius' Universal Animation Library 1 and 2 (https://quaternius.itch.io)."""
import json, os, sys, time
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('WIT_SRC', '/tmp/wit/src')
CACHE = os.path.join(SRC, 'ph')

# name in game -> Poly Haven id
TEX = {
    'floor': 'wood_floor_worn',
    'planks': 'weathered_brown_planks',
    'wood': 'oak_veneer_01',
    'darkwood': 'wood_table_worn',
    'plaster': 'beige_wall_001',
    'oldplaster': 'worn_plaster_wall',
    'stone': 'rustic_stone_wall',
    'fieldstone': 'castle_wall_slates',
    'brick': 'red_brick_03',
    'siding': 'white_planks_clean',
    'oldsiding': 'distressed_painted_planks',
    'shingle': 'grey_roof_01',
    'needles': 'forest_ground_04',
    'leaves': 'forest_leaves_04',
    'grass': 'leafy_grass',
    'drygrass': 'withered_grass',
    'soil': 'farm_soil',
    'pinebark': 'pine_bark',
    'bark': 'bark_willow',
    'rock': 'rock_face_03',
    'aerial': 'aerial_grass_rock',
    'aerialrock': 'aerial_rocks_02',
    'marble': 'marble_01',
    'granite': 'granite_tile',
    'cragrock': 'rock_face',
    'concrete': 'concrete_wall_008',
    'smooth': 'smooth_concrete_floor',
    'asphalt': 'clean_asphalt',
    'paving': 'concrete_pavement',
    'facade': 'concrete_tile_facade',
    'blocks': 'white_sandstone_blocks_02',
    'checker': 'floor_tiles_06',
    'metal': 'blue_metal_plate',
    'linen': 'rough_linen',
    'velvet': 'velour_velvet',
    'leather': 'brown_leather',
    'carpet': 'dirty_carpet',
    'fur': 'polar_fleece',
    'knit': 'knitted_fleece',
}

HDRI = {
    'day': 'kloofendal_48d_partly_cloudy_puresky',
    'golden': 'belfast_sunset_puresky',
    'overcast': 'kloofendal_overcast_puresky',
    'night': 'qwantani_moonrise_puresky',
}

# Photographed surroundings that light interiors and painted skies without being seen.
PROBES = {
    'attic': 'pine_attic', 'hearth': 'fireplace', 'lounge': 'wooden_lounge', 'parlour': 'lythwood_room', 'school': 'reading_room',
    'cave': 'small_cave', 'cellar': 'drachenfels_cellar', 'works': 'vintage_measuring_lab', 'clinic': 'hospital_room',
    'neon': 'neon_photostudio', 'rotunda': 'sepulchral_chapel_rotunda', 'stars': 'qwantani_moonrise_puresky', 'dusk': 'belfast_sunset_puresky',
}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'wrinkle-in-time-asset-build'}), timeout=120).read()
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


# CC0 leaf and grass scans from ambientCG, grown into sprays by foliage.py
LEAVES = ['LeafSet010', 'LeafSet014', 'LeafSet016', 'LeafSet019', 'LeafSet022', 'LeafSet024', 'LeafSet027', 'LeafSet028', 'LeafSet030']

# CC0 wear, grime and street decals from ambientCG, packed by wear.py
WEAR = ['SurfaceImperfections003', 'SurfaceImperfections008', 'SurfaceImperfections013', 'Fingerprints002', 'Smear002', 'Scratches001', 'Scratches003', 'Scratches005',
        'Leaking001', 'Leaking003', 'Leaking006', 'Leaking008', 'Leaking012A', 'ManholeCover007', 'Grate002', 'AsphaltDamage001']


def leaves(asset):
    import io, zipfile
    d = f'{SRC}/acg/{asset}'
    if not os.path.isdir(d): zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip'))).extractall(d)
    return d


PACKS = ['glasses01', 'hats01', 'suits01', 'suits02', 'dress01', 'shirts01', 'pants01', 'skirts01', 'bodyparts01', 'hair01', 'shoes01']


def pack(name):
    import io, zipfile
    if os.path.isdir(f'{SRC}/{name}'): return
    B = 'https://files.makehumancommunity.org'
    url = f'{B}/functional/faceunits01.zip' if name == 'faceunits01' else f'{B}/asset_packs/makehuman_system_assets/{name}.zip' if name.startswith('makehuman') else f'{B}/asset_packs/{name}/{name}_cc0.zip'
    zipfile.ZipFile(io.BytesIO(get(url))).extractall(f'{SRC}/{name}')


def mars():
    get('https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_1k.jpg', f'{SRC}/nasa/moon.jpg')
    for y in range(2):
        for x in range(4): get(f'https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/1/{y}/{x}.jpg', f'{SRC}/nasa/m{y}{x}.jpg')


if __name__ == '__main__':
    def safe(fn):
        def w(n):
            try: fn(n)
            except Exception as e: print('FAIL', n, e)
        return w
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(safe(tex), TEX)); list(ex.map(safe(hdri), [*HDRI, *PROBES])); list(ex.map(safe(leaves), WEAR)); list(ex.map(safe(model), sys.argv[1:]))
        list(ex.map(safe(pack), ['faceunits01', 'makehuman_system_assets_cc0', *PACKS])); mars()
    print('fetched')
