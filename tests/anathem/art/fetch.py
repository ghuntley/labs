"""Downloads the CC0 sources used to build the Anathem assets into $AN_SRC."""
import json, os, sys, urllib.request, concurrent.futures as cf

SRC = os.environ.get('AN_SRC', '/tmp/src')

TEX = {
    'ashlar': 'sandstone_blocks_08', 'block': 'sandstone_blocks_05', 'flag': 'large_floor_tiles_02',
    'cobble': 'cobblestone_floor_04', 'marble': 'marble_01', 'mosaic': 'marble_mosaic_tiles',
    'grass': 'leafy_grass', 'forest': 'forrest_ground_01', 'dirt': 'dry_ground_rocks', 'sand': 'sand_01',
    'snow': 'snow_02', 'rock': 'rock_face_03', 'basalt': 'dark_rock', 'rubble': 'rubble',
    'planks': 'old_wood_floor', 'wood': 'wood_table_worn', 'slate': 'roof_slates_03', 'tiles': 'clay_roof_tiles_02',
    'asphalt': 'asphalt_02', 'brick': 'factory_brick', 'rust': 'rust_coarse_01', 'concrete': 'concrete_floor_02',
    'plaster': 'white_plaster_rough_01', 'bark': 'bark_willow_02', 'cloth': 'caban', 'gravel': 'gravel_stones',
    'panel': 'concrete_panels', 'wall': 'old_stone_wall',
}
SKY = {
    'day': 'kloofendal_48d_partly_cloudy_puresky', 'gold': 'kloppenheim_06_puresky', 'dusk': 'belfast_sunset_puresky',
    'dawn': 'qwantani_dawn_puresky', 'night': 'qwantani_moon_noon_puresky', 'grey': 'kloofendal_overcast_puresky',
    'hall': 'historic_cloister_passage',
}
from atlas import PROPS
MODELS = PROPS + ['boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_05', 'rock_face_01', 'namaqualand_cliff_01', 'moon_rock_02', 'mountainside']


def get(url, path=None):
    if path and os.path.exists(path): return
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'anathem-asset-build'}), timeout=120).read()
            break
        except Exception:
            if i == 3: raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d)
    return d


files = lambda a: json.loads(get(f'https://api.polyhaven.com/files/{a}'))


def tex(a):
    f = files(a); d = f'{SRC}/tex/{a}'
    get(f['Diffuse']['1k']['jpg']['url'], f'{d}/diff.jpg')
    get(f['nor_gl']['1k']['jpg']['url'], f'{d}/nor.jpg')
    if 'arm' in f: get(f['arm']['1k']['jpg']['url'], f'{d}/arm.jpg')
    else: get(f['Rough']['1k']['jpg']['url'], f'{d}/rough.jpg')
    if 'Displacement' in f: get(f['Displacement']['1k']['jpg']['url'], f'{d}/disp.jpg')


def sky(a):
    f = files(a); res = '1k' if a == SKY['hall'] else '2k'
    get(f['hdri'][res]['hdr']['url'], f'{SRC}/sky/{a}.hdr')


def model(a):
    g = files(a)['gltf']['1k']['gltf']; d = f'{SRC}/models/{a}'
    get(g['url'], f'{d}/{a}.gltf')
    for k, v in g['include'].items(): get(v['url'], f'{d}/{k}')


if __name__ == '__main__':
    jobs = [(tex, a) for a in TEX.values()] + [(sky, a) for a in SKY.values()] + [(model, a) for a in MODELS]
    with cf.ThreadPoolExecutor(12) as ex:
        for r in ex.map(lambda j: j[0](j[1]), jobs): pass
    print('fetched', len(jobs))
