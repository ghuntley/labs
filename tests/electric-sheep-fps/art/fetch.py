# Downloads the CC0 Poly Haven sources used by the art scripts.
# python3 fetch.py <cache dir>
import sys, os, json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

# key: (poly haven id, flags)  n neutral (tintable), b 1024 px
TEX = {
    'asphalt': ('asphalt_02', 'nb'), 'concrete': ('concrete_wall_008', 'nb'), 'grime': ('dirty_concrete', ''), 'cfloor': ('concrete_floor_worn_001', 'n'),
    'polish': ('hangar_concrete_floor', 'n'), 'brick': ('red_brick_03', 'b'), 'ybrick': ('yellow_brick', ''), 'plaster': ('painted_plaster_wall', 'n'),
    'peel': ('worn_plaster_wall', 'b'), 'paper': ('decrepit_wallpaper', 'b'), 'damage': ('damaged_plaster', ''), 'block': ('concrete_block_wall', 'n'),
    'wood': ('dark_wood', ''), 'walnut': ('walnut_veneer', ''), 'panels': ('dark_paneled_wood', ''), 'planks': ('weathered_planks', ''),
    'parquet': ('herringbone_parquet', ''), 'boards': ('old_wooden_floor_01', 'b'), 'lam': ('laminate_floor_02', ''), 'marble': ('marble_01', 'n'),
    'mtiles': ('marble_tiles', 'n'), 'terrazzo': ('terrazzo_tiles', ''), 'lino': ('linoleum_brown', 'n'), 'tiles': ('long_white_tiles', ''),
    'dtiles': ('dirty_tiles', ''), 'paving': ('large_grey_tiles', ''), 'metal': ('blue_metal_plate', 'n'), 'rust': ('rusty_metal_02', ''),
    'corr': ('corrugated_iron_02', 'n'), 'rcorr': ('rusty_corrugated_iron', ''), 'shutter': ('painted_metal_shutter', 'n'), 'grate': ('metal_plate_02', 'n'),
    'leather': ('brown_leather', 'n'), 'fabric': ('rough_linen', 'n'), 'carpet': ('dirty_carpet', 'n'), 'velvet': ('velour_velvet', 'n'),
    'jacquard': ('quatrefoil_jacquard_fabric', 'n'), 'dust': ('dry_ground_rocks', 'nb'), 'cracked': ('mud_cracked_dry_03', 'n'), 'rock': ('rock_boulder_dry', 'n'),
    'cliff': ('rock_boulder_cracked', 'n'), 'grass': ('leafy_grass', 'n'), 'gravel': ('gravel_floor', 'n'), 'rubble': ('concrete_debris', ''), 'straw': ('reed_roof_04', ''),
    'facade': ('concrete_panels', 'n'), 'cladding': ('concrete_tile_facade', 'n'), 'stone': ('white_sandstone_blocks_02', 'n'), 'ceil': ('ceiling_interior', 'n'),
    'osb': ('oriented_strand_board', ''), 'bark': ('bark_brown_02', ''), 'burnt': ('burned_ground_01', ''), 'roof': ('tarred_gravel', 'n'),
}
HDRI = {
    'night': 'shanghai_bund', 'bar': 'warm_bar', 'hotel': 'hotel_room', 'overcast': 'overcast_soil_puresky',
    'dusk': 'industrial_sunset_puresky', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'hall': 'empty_warehouse_01',
    'studio': 'neon_photostudio', 'dawn': 'qwantani_dawn_puresky',
}
# name: (poly haven id, triangle budget, atlas px)
MODELS = {
    'chair': ('dining_chair_02', 700, 192), 'wchair': ('painted_wooden_chair_01', 700, 192), 'armchair': ('ArmChair_01', 1300, 320),
    'sofa': ('sofa_02', 1200, 320), 'sofa2': ('sofa_03', 1400, 320), 'lounge': ('mid_century_lounge_chair', 1200, 256), 'marm': ('modern_arm_chair_01', 900, 256),
    'rtable': ('round_wooden_table_01', 700, 192), 'wtable': ('painted_wooden_table', 600, 256), 'ctable': ('modern_coffee_table_01', 500, 192),
    'stable': ('side_table_01', 500, 192), 'desk': ('metal_office_desk', 1400, 320), 'drawers': ('drawer_cabinet', 900, 256), 'shelf': ('wooden_bookshelf_worn', 900, 256),
    'rack': ('worn_metal_rack', 900, 256), 'chest': ('metal_tool_chest', 800, 192), 'nstand': ('painted_wooden_nightstand', 500, 192),
    'cab': ('modern_wooden_cabinet', 800, 256), 'cab2': ('painted_wooden_cabinet', 800, 256), 'bedframe': ('old_bed_frame', 1600, 256), 'stove': ('electric_stove', 900, 256),
    'tv': ('Television_01', 800, 256), 'tv2': ('television_02', 600, 192), 'lamp': ('desk_lamp_arm_01', 600, 128),
    'hlamp': ('hanging_industrial_lamp', 600, 128), 'slamp': ('street_lamp_01', 1000, 192), 'chand': ('Chandelier_01', 3000, 256),
    'ac': ('exterior_aircon_unit', 700, 192), 'util': ('utility_box_01', 400, 128), 'bin': ('metal_trash_can', 600, 192), 'bag': ('trashbag', 300, 128),
    'crate': ('wooden_crate_01', 400, 128), 'crate2': ('wooden_crate_02', 500, 192), 'mcrate': ('wooden_military_crate', 500, 192), 'barrel': ('Barrel_01', 500, 192),
    'barrel2': ('barrel_03', 500, 128), 'box': ('cardboard_box_01', 200, 128), 'bench': ('painted_wooden_bench', 700, 192), 'payphone': ('korean_public_payphone_01', 800, 192),
    'rock': ('boulder_01', 1000, 320), 'rock2': ('rock_07', 600, 192), 'rock3': ('namaqualand_boulder_04', 1400, 384), 'rock4': ('namaqualand_boulder_02', 1000, 256),
    'cliff': ('namaqualand_cliff_01', 3000, 512), 'trunk': ('dead_quiver_trunk', 800, 192), 'drift': ('dead_tree_trunk', 700, 192), 'stump': ('tree_stump_01', 700, 192),
    'case': ('vintage_suitcase', 400, 128), 'tyre': ('old_tyre', 400, 128), 'fan': ('ceiling_fan', 600, 128), 'plastic': ('plastic_monobloc_chair_01', 600, 128),
    'mstool': ('metal_stool_01', 500, 128), 'car': ('covered_car', 1600, 320), 'jerry': ('metal_jerrycan', 300, 128), 'barrier': ('concrete_road_barrier', 500, 256),
    'hydrant': ('fire_hydrant', 600, 128), 'gen': ('portable_generator', 1200, 256), 'tcart': ('tool_cart', 1000, 192), 'htruck': ('hand_truck', 600, 128),
    'sacks': ('compost_bags', 900, 256), 'propane': ('propane_tank', 400, 128), 'bucket': ('wooden_bucket_01', 400, 128),
    'wheelchair': ('wheelchair_01', 1200, 192), 'radio': ('vintage_radio_transceiver', 700, 192), 'books': ('book_encyclopedia_set_01', 1200, 256),
    'bust': ('marble_bust_01', 1600, 256), 'statue': ('horse_statue_01', 2400, 256), 'cconsole': ('ClassicConsole_01', 900, 256), 'gchair': ('GreenChair_01', 1000, 256),
    'rocking': ('Rockingchair_01', 1000, 192), 'vase': ('ceramic_vase_01', 400, 128), 'register': ('CashRegister_01', 900, 192), 'micro': ('industrial_microscope', 700, 128),
    'ext': ('korean_fire_extinguisher_01', 400, 128), 'pbox': ('power_box_01', 400, 128), 'medbox': ('medical_box', 300, 128), 'kettle': ('vintage_electric_kettle', 400, 128),
    'pot': ('pot_enamel_01', 400, 128), 'ladder': ('wooden_ladder', 500, 128), 'toolbox': ('metal_toolbox', 400, 128), 'cement': ('cement_bag', 300, 128),
    'display': ('wooden_display_shelves_01', 800, 256), 'plant': ('potted_plant_02', 1600, 256), 'fern': ('fern_02', 900, 192), 'cat': ('concrete_cat_statue', 900, 128),
}
CARDS = {'grass': 'grass_medium_01', 'bush': 'wild_rooibos_bush'}

def get(url):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-art'}), timeout=120).read()
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 3)
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    d = get(url); open(path + '.tmp', 'wb').write(d); os.rename(path + '.tmp', path)
def files(i): return json.loads(get(f'https://api.polyhaven.com/files/{i}'))
def url(f): return (f['1k'].get('jpg') or f['1k']['png'])['url']

def tex(root, k, i):
    f = files(i)
    for key, out in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Rough', 'r'), ('AO', 'o'), ('Displacement', 'h')):
        if key in ('Rough', 'AO') and 'arm' in f: continue
        if key in f: save(url(f[key]), f'{root}/tex/{k}_{out}.jpg')
        elif key == 'Diffuse':
            alt = [x for x in f if 'diff' in x.lower() or 'col' in x.lower()]
            print('alt', i, list(f)); save(url(f[alt[0]]), f'{root}/tex/{k}_{out}.jpg')
def hdri(root, k, i): save(files(i)['hdri']['1k']['hdr']['url'], f'{root}/hdri/{k}.hdr')
def model(root, k, i):
    f = files(i); g = f['gltf']['1k']['gltf']
    save(g['url'], f'{root}/models/{k}/{k}.gltf')
    for p, v in g['include'].items(): save(v['url'], f'{root}/models/{k}/{p}')
    for key in f:
        if 'alpha' in key.lower():
            u = url(f[key]); save(u, f'{root}/models/{k}/textures/' + u.rsplit('/', 1)[1])

if __name__ == '__main__':
    root = sys.argv[1]
    jobs = [(tex, k, i) for k, (i, _) in TEX.items()] + [(hdri, k, i) for k, i in HDRI.items()] + [(model, k, v[0]) for k, v in MODELS.items()] + [(model, k, i) for k, i in CARDS.items()]
    def run(j):
        try: j[0](root, j[1], j[2])
        except Exception as e: print('FAIL', j[1], j[2], e)
    with ThreadPoolExecutor(12) as ex: list(ex.map(run, jobs))
    print('fetched', len(jobs))
