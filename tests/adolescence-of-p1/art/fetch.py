# Downloads the CC0 Poly Haven sources used by the art scripts.
# python3 fetch.py <cache dir>
import sys, os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor

TEX = {
    'asphalt': 'asphalt_02', 'concrete': 'concrete_wall_008', 'cfloor': 'concrete_floor_worn_001', 'polish': 'hangar_concrete_floor',
    'block': 'concrete_block_wall', 'brick': 'red_brick_03', 'ybrick': 'yellow_brick', 'plaster': 'painted_plaster_wall', 'stucco': 'white_stucco',
    'wood': 'dark_wood', 'walnut': 'american_walnut_veneer', 'oak': 'oak_veneer_01', 'panels': 'wooden_panels', 'planks': 'wood_floor_worn',
    'plywood': 'plywood', 'terrazzo': 'terrazzo_tiles', 'lino': 'old_linoleum_flooring_01', 'tiles': 'long_white_tiles', 'dtiles': 'interior_tiles',
    'paving': 'concrete_pavement', 'ceiling': 'ceiling_interior', 'metal': 'blue_metal_plate', 'corr': 'corrugated_iron_02', 'grate': 'metal_plate_02',
    'leather': 'brown_leather', 'fabric': 'rough_linen', 'carpet': 'dirty_carpet', 'cord': 'ribbed_corduroy', 'wool': 'poly_wool_herringbone',
    'grass': 'leafy_grass', 'leaves': 'forest_leaves_02', 'dry': 'withered_grass', 'gravel': 'gravel_floor', 'snow': 'snow_02',
    'facade': 'precast_concrete_wall', 'ribbed': 'ribbed_concrete_wall', 'rubble': 'concrete_debris', 'bark': 'bark_brown_02', 'deck': 'wood_floor_deck',
}
HDRI = {
    'office': 'hotel_room', 'hall': 'empty_warehouse_01', 'lab': 'studio_small_09', 'overcast': 'overcast_soil_puresky',
    'dusk': 'industrial_sunset_puresky', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'night': 'moonless_golf', 'warm': 'warm_bar',
}
# name: (poly haven id, triangle budget)
MODELS = {
    'chair': ('dining_chair_02', 700), 'armchair': ('ArmChair_01', 1200), 'sofa': ('sofa_02', 1200), 'sofa2': ('Sofa_01', 1200),
    'lounge': ('mid_century_lounge_chair', 1200), 'gchair': ('GreenChair_01', 900), 'schair': ('SchoolChair_01', 600), 'sdesk': ('SchoolDesk_01', 600),
    'rtable': ('round_wooden_table_01', 600), 'wtable': ('WoodenTable_01', 600), 'ctable': ('CoffeeTable_01', 700), 'side': ('side_table_01', 500),
    'desk': ('metal_office_desk', 1400), 'drawers': ('drawer_cabinet', 900), 'shelf': ('wooden_bookshelf_worn', 900), 'shelf2': ('Shelf_01', 700),
    'sshelf': ('steel_frame_shelves_01', 1000), 'rack': ('worn_metal_rack', 800), 'chest': ('metal_tool_chest', 800), 'cabinet': ('modern_wooden_cabinet', 800),
    'tv': ('Television_01', 800), 'lamp': ('desk_lamp_arm_01', 600), 'hlamp': ('hanging_industrial_lamp', 500), 'slamp': ('street_lamp_01', 900),
    'books': ('book_encyclopedia_set_01', 500), 'clock': ('wall_clock', 300), 'picture': ('hanging_picture_frame_01', 200), 'board': ('standing_chalkboard_01', 500),
    'plant': ('potted_plant_02', 1200), 'plant2': ('potted_plant_04', 1000), 'stove': ('electric_stove', 800), 'micro': ('vintage_microwave', 400),
    'radio': ('vintage_radio_transceiver', 600), 'micro2': ('industrial_microscope', 600), 'multi': ('retro_multimeter', 300), 'tank': ('propane_tank', 400),
    'pbox': ('power_box_01', 400), 'cam': ('security_camera_01', 400), 'ext': ('korean_fire_extinguisher_01', 400), 'cart': ('industrial_storage_cart', 800),
    'ac': ('exterior_aircon_unit', 600), 'util': ('utility_box_01', 400), 'bin': ('metal_trash_can', 500), 'box': ('cardboard_box_01', 200),
    'fern': ('fern_02', 900), 'shrub': ('shrub_02', 1200), 'bench': ('painted_wooden_bench', 700), 'picnic': ('wooden_picnic_table', 700),
    'case': ('vintage_suitcase', 400), 'plastic': ('plastic_monobloc_chair_01', 600), 'mstool': ('metal_stool_01', 400), 'stool': ('bar_chair_round_01', 500),
    'hydrant': ('fire_hydrant', 500), 'mcrate': ('old_military_crate', 400), 'barrier': ('concrete_road_barrier', 400), 'clip': ('clipboard', 150),
    'register': ('CashRegister_01', 700),
}
# rendered to cut-out cards
CARDS = {'tree': 'tree_small_02', 'tree2': 'island_tree_01', 'fir': 'fir_sapling_medium', 'grass': 'grass_medium_01'}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-p1-art'}), timeout=120).read()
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
def height(root, k, i):
    f = files(i)
    if 'Displacement' in f: save(f['Displacement']['1k']['jpg']['url'], f'{root}/tex/{k}_h.jpg')
    else: print('no displacement', i)
def hdri(root, k, i):
    save(files(i)['hdri']['1k']['hdr']['url'], f'{root}/hdri/{k}.hdr')
def model(root, k, i):
    f = files(i); g = f['gltf']['1k']['gltf']
    save(g['url'], f'{root}/models/{k}/{k}.gltf')
    for p, v in g['include'].items(): save(v['url'], f'{root}/models/{k}/{p}')
    if 'Alpha' in f: save(f['Alpha']['1k']['jpg']['url'], f'{root}/models/{k}/textures/{i}_alpha_1k.jpg')

if __name__ == '__main__':
    root = sys.argv[1]
    jobs = [(height, k, i) for k, i in TEX.items()] if 'height' in sys.argv else [(tex, k, i) for k, i in TEX.items()] + [(height, k, i) for k, i in TEX.items()] + [(hdri, k, i) for k, i in HDRI.items()] + [(model, k, i) for k, (i, _) in MODELS.items()] + [(model, k, i) for k, i in CARDS.items()]
    def run(j):
        try: j[0](root, j[1], j[2])
        except Exception as e: print('FAIL', j[1], j[2], e)
    with ThreadPoolExecutor(12) as ex: list(ex.map(run, jobs))
