"""CC0 sources from Poly Haven and the downloader that caches them."""
import os, json, urllib.request, time
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('EH_SRC', '/tmp/eh/src')

# name: (poly haven id, metres per tile, albedo size)
TEX = {
    'ashlar': ('medieval_blocks_03', 3.2, 1024),
    'blocks': ('medieval_blocks_06', 3.0, 1024),
    'flag': ('monastery_stone_floor', 3.2, 1024),
    'tiles': ('rock_tile_floor', 3.0, 1024),
    'marble': ('marble_01', 3.0, 512),
    'onyx': ('rock_tile_floor_02', 3.0, 512),
    'panel': ('dark_paneled_wood', 2.6, 1024),
    'wood': ('dark_wood', 1.6, 512),
    'parquet': ('herringbone_parquet', 3.0, 1024),
    'velvet': ('quatrefoil_jacquard_fabric', 0.8, 512),
    'plate': ('metal_plate_02', 2.4, 1024),
    'tread': ('metal_plate', 1.6, 512),
    'rust': ('rusty_metal_02', 2.0, 512),
    'concrete': ('hangar_concrete_floor', 5.0, 512),
    'wallc': ('concrete_wall_008', 4.0, 512),
    'brick': ('factory_brick', 2.4, 1024),
    'cobble': ('cobblestone_floor_08', 3.0, 1024),
    'paving': ('square_cobblestone', 3.0, 1024),
    'snow': ('snow_01', 5.0, 1024),
    'basalt': ('dark_rock', 5.0, 1024),
    'rock': ('rock_face_03', 6.0, 1024),
    'ash': ('burned_ground_01', 5.0, 1024),
    'dirt': ('dry_ground_rocks', 5.0, 1024),
    'grass': ('forrest_ground_01', 4.0, 1024),
    'mud': ('brown_mud_leaves_01', 4.0, 1024),
    'sand': ('coast_sand_01', 6.0, 512),
    'xeno': ('marble_rock_01', 6.0, 1024),
    'bark': ('pine_bark', 1.6, 512),
    'rubble': ('rubble', 4.0, 512),
    'corr': ('rusty_corrugated_iron', 2.4, 512),
    'planks': ('weathered_planks', 2.4, 512),
    'slate': ('roof_slates_03', 3.0, 512),
    'plaster': ('plastered_wall_04', 3.0, 512),
    'linen': ('hessian_230', 0.6, 512),
    'meadow': ('leafy_grass', 3.0, 512),
    'scree': ('rock_06', 5.0, 512),
    'mosaic': ('marble_mosaic_tiles', 3.0, 512),
}

# detail layers for costumes (detail.py)
DETAIL = {'wool': 'poly_wool_herringbone', 'leather': 'brown_leather',
          'stone': 'sandstone_cracks', 'rock': 'rock_face_03', 'wood': 'wood_table_worn', 'bark': 'pine_bark', 'hull': 'metal_plate_02'}

# name: (poly haven id, triangle budget, atlas cell)
PROPS = {
    'bust': ('marble_bust_01', 1800, 256),
    'cabinet': ('GothicCabinet_01', 1800, 256),
    'commode': ('GothicCommode_01', 900, 256),
    'chair': ('GreenChair_01', 1400, 256),
    'sofa': ('Sofa_01', 1400, 256),
    'chandelier': ('lantern_chandelier_01', 1600, 256),
    'door': ('large_castle_door', 1600, 512),
    'shelf': ('wooden_bookshelf_worn', 700, 256),
    'table': ('WoodenTable_01', 500, 256),
    'side': ('round_wooden_table_02', 700, 256),
    'barrel': ('wine_barrel_01', 800, 256),
    'drum': ('barrel_03', 500, 256),
    'crate': ('wooden_crate_02', 600, 256),
    'mcrate': ('old_military_crate', 800, 256),
    'rack': ('steel_frame_shelves_01', 700, 256),
    'box': ('utility_box_02', 600, 256),
    'gen': ('portable_generator', 1800, 256),
    'lamp': ('hanging_industrial_lamp', 700, 256),
    'sconce': ('industrial_wall_lamp', 600, 256),
    'post': ('street_lamp_01', 1400, 256),
    'firepit': ('stone_fire_pit', 900, 256),
    'desk': ('metal_office_desk', 900, 256),
    'fern': ('fern_02', 1500, 256),
    'rockA': ('namaqualand_boulder_05', 1400, 512),
    'rockB': ('namaqualand_boulder_02', 1400, 512),
    'rockC': ('boulder_01', 1600, 512),
    'rockD': ('namaqualand_boulder_03', 1400, 512),
    'crag': ('namaqualand_cliff_02', 2600, 512),
    'chestw': ('wooden_military_crate', 700, 256),
    'cliff': ('rock_face_01', 2200, 512),
    'bed': ('GothicBed_01', 1800, 256),
    'chest': ('treasure_chest', 1200, 256),
}

SKIES = {
    'day': 'kloofendal_48d_partly_cloudy_puresky',
    'overcast': 'kloofendal_overcast_puresky',
    'dusk': 'belfast_sunset_puresky',
    'dawn': 'qwantani_dawn_puresky',
    'night': 'qwantani_moonrise_puresky',
    'storm': 'aristea_wreck_puresky',
    'hall': 'music_hall_01',
    'works': 'industrial_workshop_foundry',
    'crypt': 'sepulchral_chapel_basement',
    'cave': 'small_cave',
}

INDOOR = ('hall', 'works', 'crypt', 'cave')


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'eisenhorn-art/1.0'}), timeout=120).read()
            open(path + '.part', 'wb').write(d); os.replace(path + '.part', path); return path
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 2)


def files(a): return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{SRC}/idx/{a}.json')))


def tex(a, kind):
    f = files(a)
    key = {'d': ['Diffuse', 'diff', 'col_1'], 'n': ['nor_gl'], 'arm': ['arm'], 'r': ['Rough'], 'ao': ['AO'], 'h': ['Displacement']}[kind]
    for k in key:
        if k in f:
            e = f[k]['1k']; e = e.get('jpg') or e.get('png')
            return get(e['url'], f'{SRC}/tex/{a}_{kind}.' + e['url'].rsplit('.', 1)[1])
    return None


def model(a):
    e = files(a)['gltf']['1k']['gltf']; d = f'{SRC}/mod/{a}'
    for rel, inc in e['include'].items(): get(inc['url'], f'{d}/{rel}')
    return get(e['url'], f'{d}/{a}.gltf')


def sky(a, res='2k'):
    return get(files(a)['hdri'][res]['hdr']['url'], f'{SRC}/sky/{a}_{res}.hdr')


if __name__ == '__main__':
    jobs = [lambda a=a, k=k: tex(a, k) for a, _, _ in TEX.values() for k in ('d', 'n', 'arm', 'h')]
    jobs += [lambda a=a, k=k: tex(a, k) for a in DETAIL.values() for k in ('d', 'n', 'arm', 'h')]
    jobs += [lambda a=a: model(a) for a, _, _ in PROPS.values()]
    jobs += [lambda a=a, n=n: sky(a, '1k' if n in INDOOR else '2k') for n, a in SKIES.items()]
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: j(), jobs))
    print('fetched', len(jobs))
