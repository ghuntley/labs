# Downloads the CC0 Poly Haven sources used by the art scripts.
# python3 fetch.py <cache dir>
import sys, os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor

TEX = {
    'asphalt': 'asphalt_02', 'concrete': 'concrete_wall_008', 'grime': 'dirty_concrete', 'cfloor': 'concrete_floor_worn_001',
    'polish': 'hangar_concrete_floor', 'brick': 'red_brick_03', 'ybrick': 'yellow_brick', 'plaster': 'painted_plaster_wall',
    'peel': 'worn_plaster_wall', 'cobble': 'cobblestone_floor_04', 'stone': 'medieval_blocks_03', 'byz': 'byzantine_stone_wall',
    'wood': 'dark_wood', 'panels': 'dark_paneled_wood', 'planks': 'weathered_planks', 'parquet': 'herringbone_parquet',
    'pine': 'coated_pine', 'marble': 'marble_01', 'tiles': 'long_white_tiles', 'dtiles': 'interior_tiles', 'paving': 'large_grey_tiles',
    'metal': 'blue_metal_plate', 'rust': 'rusty_metal_02', 'corr': 'corrugated_iron_02', 'shutter': 'painted_metal_shutter',
    'grate': 'metal_plate_02', 'leather': 'brown_leather', 'fabric': 'rough_linen', 'carpet': 'dirty_carpet',
    'sand': 'damp_beach_sand', 'rock': 'rock_wall_08', 'grass': 'leafy_grass', 'gravel': 'gravel_floor', 'snow': 'snow_02',
    'osb': 'oriented_strand_board', 'tatami': 'tatami_mat_borderless', 'facade': 'precast_concrete_wall', 'rubble': 'rubble',
    'cladding': 'concrete_tile_facade', 'velvet': 'velour_velvet', 'bark': 'bark_brown_02', 'jacquard': 'quatrefoil_jacquard_fabric',
}
HDRI = {
    'night': 'shanghai_bund', 'bar': 'warm_bar', 'hotel': 'hotel_room', 'overcast': 'overcast_soil_puresky',
    'dusk': 'industrial_sunset_puresky', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'hall': 'empty_warehouse_01',
    'studio': 'neon_photostudio', 'dawn': 'qwantani_dawn_puresky',
}
# name: (poly haven id, triangle budget)
MODELS = {
    'stool': ('bar_chair_round_01', 700), 'chair': ('dining_chair_02', 800), 'armchair': ('ArmChair_01', 1400),
    'sofa': ('sofa_02', 1200), 'lounge': ('mid_century_lounge_chair', 1200), 'ottoman': ('Ottoman_01', 500),
    'rtable': ('round_wooden_table_01', 700), 'wtable': ('WoodenTable_01', 600), 'ctable': ('modern_coffee_table_01', 500),
    'desk': ('metal_office_desk', 1400), 'drawers': ('drawer_cabinet', 900), 'shelf': ('wooden_bookshelf_worn', 900),
    'sshelf': ('steel_frame_shelves_01', 1000), 'chest': ('metal_tool_chest', 800),
    'tv': ('Television_01', 800), 'tv2': ('television_02', 600), 'lamp': ('desk_lamp_arm_01', 700),
    'hlamp': ('hanging_industrial_lamp', 600), 'slamp': ('street_lamp_01', 1000),
    'chand': ('Chandelier_01', 3000), 'gbed': ('GothicBed_01', 1800),
    'gcab': ('GothicCabinet_01', 1400), 'vase': ('antique_ceramic_vase_01', 500),
    'bvase': ('brass_vase_01', 400), 'bust': ('marble_bust_01', 4000), 'statue': ('gothic_statue', 1800), 'horse': ('horse_statue_01', 2400),
    'ac': ('exterior_aircon_unit', 700), 'util': ('utility_box_01', 400), 'bin': ('metal_trash_can', 600), 'bag': ('trashbag', 300),
    'crate': ('wooden_crate_01', 400), 'barrel': ('Barrel_01', 500), 'box': ('cardboard_box_01', 200),
    'fern': ('fern_02', 1000), 'shrub': ('shrub_02', 1400),
    'cafe': ('outdoor_table_chair_set_01', 1600), 'bench': ('painted_wooden_bench', 700), 'payphone': ('korean_public_payphone_01', 900),
    'rock': ('boulder_01', 1000), 'rock2': ('rock_07', 600),
    'drift': ('dead_tree_trunk', 800), 'door': ('large_castle_door', 1200),
    'case': ('vintage_suitcase', 400), 'cart': ('CoffeeCart_01', 1800),
    'tyre': ('old_tyre', 400), 'fan': ('ceiling_fan', 600), 
    'plastic': ('plastic_monobloc_chair_01', 600), 'mstool': ('metal_stool_01', 500), 'screen': ('chinese_screen_panels', 800),
    'pot': ('brass_pot_01', 400), 'lantern': ('brass_diya_lantern', 500),
    'console': ('ClassicConsole_01', 1000),
    'car': ('covered_car', 1600), 'gclock': ('vintage_grandfather_clock_01', 1000),
    'daybed': ('vintage_day_bed', 1000), 'jerry': ('plastic_jerrycan', 300),
    'container': ('industrial_pastic_container', 400), 
}
# rendered to cut-out cards
CARDS = {'tree': 'tree_small_02', 'tree2': 'island_tree_01', 'grass': 'grass_medium_01'}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-neuromancer-art'}), timeout=120).read()
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    d = get(url); open(path + '.tmp', 'wb').write(d); os.rename(path + '.tmp', path)
def files(i): return json.loads(get(f'https://api.polyhaven.com/files/{i}'))

def tex(root, k, i):
    f = files(i)
    for key, out in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Rough', 'r')):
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
    if 'Alpha' in f: save(f['Alpha']['1k']['jpg']['url'], f'{root}/models/{k}/textures/{i}_alpha_1k.jpg')

if __name__ == '__main__':
    root = sys.argv[1]
    jobs = [(tex, k, i) for k, i in TEX.items()] + [(hdri, k, i) for k, i in HDRI.items()] + [(model, k, i) for k, (i, _) in MODELS.items()] + [(model, k, i) for k, i in CARDS.items()]
    def run(j):
        try: j[0](root, j[1], j[2])
        except Exception as e: print('FAIL', j[1], j[2], e)
    with ThreadPoolExecutor(12) as ex: list(ex.map(run, jobs))
