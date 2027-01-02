# Downloads the CC0 Poly Haven sources used by the art scripts.
# python3 fetch.py <cache dir>
import sys, os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor

TEX = {
    'asphalt': 'asphalt_02', 'concrete': 'concrete_wall_008', 'grime': 'dirty_concrete', 'cfloor': 'concrete_floor_worn_001',
    'polish': 'hangar_concrete_floor', 'brick': 'red_brick_03', 'mbrick': 'brick_moss_001', 'plaster': 'painted_plaster_wall',
    'peel': 'worn_plaster_wall', 'cinder': 'concrete_block_wall', 'stone': 'white_sandstone_blocks_02', 'rstone': 'rustic_stone_wall',
    'wood': 'dark_wood', 'panels': 'dark_paneled_wood', 'planks': 'weathered_planks', 'siding': 'weathered_plank_siding',
    'floorw': 'wood_floor', 'parquet': 'herringbone_parquet', 'oak': 'oak_veneer_01', 'walnut': 'american_walnut_veneer',
    'marble': 'marble_01', 'tiles': 'long_white_tiles', 'dtiles': 'floor_tiles_06', 'terrazzo': 'terrazzo_tiles', 'lino': 'old_linoleum_flooring_01',
    'paving': 'concrete_pavement', 'ceiling': 'ceiling_interior', 'roof': 'grey_roof_01', 'paper': 'decrepit_wallpaper',
    'metal': 'blue_metal_plate', 'rust': 'rusty_metal_02', 'corr': 'corrugated_iron_02', 'shutter': 'painted_metal_shutter',
    'grate': 'metal_plate_02', 'leather': 'brown_leather', 'fabric': 'rough_linen', 'carpet': 'dirty_carpet', 'velvet': 'velour_velvet',
    'sand': 'coast_sand_01', 'desert': 'dry_ground_rocks', 'rock': 'cliff_side', 'grass': 'leafy_grass', 'meadow': 'aerial_grass_rock',
    'gravel': 'gravel_floor', 'snow': 'snow_02', 'leaves': 'forest_leaves_04', 'forest': 'forest_ground_04', 'burnt': 'burned_ground_01',
    'clay': 'clay_plaster', 'facade': 'precast_concrete_wall', 'rubble': 'rubble', 'bark': 'bark_brown_02',
}
HDRI = {
    'night': 'shanghai_bund', 'bar': 'warm_bar', 'hotel': 'hotel_room', 'overcast': 'overcast_soil_puresky',
    'dusk': 'industrial_sunset_puresky', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'hall': 'empty_warehouse_01',
    'studio': 'studio_small_09', 'dawn': 'qwantani_dawn_puresky', 'home': 'lebombo',
}
# name: (poly haven id, triangle budget)
MODELS = {
    'stool': ('bar_chair_round_01', 600), 'chair': ('dining_chair_02', 700), 'armchair': ('ArmChair_01', 1200), 'gchair': ('GreenChair_01', 1000),
    'marm': ('modern_arm_chair_01', 900), 'sofa': ('sofa_02', 1200), 'sofa3': ('sofa_03', 1400), 'lounge': ('mid_century_lounge_chair', 1200),
    'ottoman': ('Ottoman_01', 400), 'rocker': ('Rockingchair_01', 1000), 'wchair': ('wheelchair_01', 1600),
    'rtable': ('round_wooden_table_01', 600), 'wtable': ('WoodenTable_01', 500), 'dtable': ('dining_table', 700), 'ctable': ('modern_coffee_table_01', 500),
    'ctable2': ('CoffeeTable_01', 600), 'side': ('side_table_01', 400), 'nstand': ('ClassicNightstand_01', 500),
    'desk': ('metal_office_desk', 1200), 'drawers': ('drawer_cabinet', 800), 'shelf': ('wooden_bookshelf_worn', 800), 'shelf2': ('Shelf_01', 600),
    'sshelf': ('steel_frame_shelves_01', 900), 'chest': ('metal_tool_chest', 700), 'cab': ('modern_wooden_cabinet', 600), 'stove': ('electric_stove', 700),
    'tv': ('Television_01', 700), 'tv2': ('television_02', 500), 'lamp': ('desk_lamp_arm_01', 600), 'laptop': ('classic_laptop', 400),
    'books': ('book_encyclopedia_set_01', 500), 'notes': ('office_notepads', 300), 'binder': ('binder_notebook', 200), 'clip': ('clipboard', 150),
    'chess': ('chess_set', 900), 'tape': ('portable_cassette_player', 200), 'board': ('standing_chalkboard_01', 500), 'frame': ('standing_picture_frame_01', 200),
    'clock': ('wall_clock', 300), 'cam': ('security_camera_01', 300), 'scope': ('industrial_microscope', 700),
    'tcart': ('tool_cart', 800), 'medbox': ('medical_box', 300), 'kettle': ('vintage_electric_kettle', 400),
    'hlamp': ('hanging_industrial_lamp', 500), 'mlamp': ('modern_ceiling_lamp_01', 400), 'slamp': ('street_lamp_01', 900), 'sconce': ('industrial_wall_sconce', 300),
    'chand': ('Chandelier_01', 2400), 'gbed': ('GothicBed_01', 1600), 'bed': ('old_bed_frame', 900), 'vase': ('ceramic_vase_01', 300),
    'plant': ('potted_plant_01', 1200), 'plant2': ('potted_plant_02', 1000), 'fern': ('fern_02', 800), 'shrub': ('shrub_02', 1000),
    'ac': ('exterior_aircon_unit', 500), 'util': ('utility_box_01', 300), 'bin': ('metal_trash_can', 500), 'bag': ('trashbag', 250),
    'hydrant': ('fire_hydrant', 600), 'barrier': ('concrete_road_barrier', 300), 'crate': ('wooden_crate_01', 300), 'barrel': ('Barrel_01', 400),
    'box': ('cardboard_box_01', 150), 'cafe': ('outdoor_table_chair_set_01', 1400), 'bench': ('painted_wooden_bench', 600),
    'rock': ('boulder_01', 900), 'rock2': ('rock_07', 500), 'drock': ('namaqualand_boulder_02', 900), 'drift': ('dead_tree_trunk', 700),
    'case': ('vintage_suitcase', 300), 'firepit': ('stone_fire_pit', 700), 'buoy': ('lifebuoy', 400), 'mstool': ('metal_stool_01', 400),
    'gen': ('portable_generator', 700), 'pbox': ('power_box_01', 300), 'console': ('ClassicConsole_01', 800), 'statue': ('gothic_statue', 1400),
    'bull': ('bull_head', 800), 'darts': ('dartboard', 300), 'keg': ('barrel_03', 300),
}
# rendered to cut-out cards
CARDS = {'tree': 'tree_small_02', 'tree2': 'island_tree_01', 'fir': 'fir_sapling_medium', 'grass': 'grass_medium_01'}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-recursion-art'}), timeout=120).read()
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    d = get(url); open(path + '.tmp', 'wb').write(d); os.rename(path + '.tmp', path)
def files(i): return json.loads(get(f'https://api.polyhaven.com/files/{i}'))

def tex(root, k, i):
    f = files(i)
    for key, out in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Rough', 'r'), ('Displacement', 'h')):
        if key == 'Rough' and 'arm' in f: continue
        if key in f: save(f[key]['1k']['jpg']['url'], f'{root}/tex/{k}_{out}.jpg')
        elif key == 'Diffuse':
            alt = [x for x in f if 'diff' in x.lower() or 'col' in x.lower()]
            print('alt', i, list(f)); save(f[alt[0]]['1k']['jpg']['url'], f'{root}/tex/{k}_{out}.jpg')
def hdri(root, k, i):
    save(files(i)['hdri']['1k']['hdr']['url'], f'{root}/hdri/{k}.hdr')
def model(root, k, i):
    f = files(i); g = f['gltf']['1k']['gltf']
    save(g['url'], f'{root}/models/{k}/{k}.gltf')
    for p, v in g['include'].items(): save(v['url'], f'{root}/models/{k}/{p}')
    for key in f:
        if key.lower().endswith('alpha'):
            pre = key[:-5].lower()
            save(f[key]['1k']['jpg']['url'], f'{root}/models/{k}/textures/{i}_{pre}alpha_1k.jpg')

if __name__ == '__main__':
    root = sys.argv[1]
    jobs = [(tex, k, i) for k, i in TEX.items()] + [(hdri, k, i) for k, i in HDRI.items()] + [(model, k, i) for k, (i, _) in MODELS.items()] + [(model, k, i) for k, i in CARDS.items()]
    def run(j):
        try: j[0](root, j[1], j[2])
        except Exception as e: print('FAIL', j[1], j[2], e)
    with ThreadPoolExecutor(12) as ex: list(ex.map(run, jobs))
