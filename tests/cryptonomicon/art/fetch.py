# Downloads CC0 sources from Poly Haven into a work directory.
# usage: fetch.py <work dir>
import json, os, sys, subprocess
from concurrent.futures import ThreadPoolExecutor

TEX = {
    'sand': 'coast_sand_01', 'grass': 'leafy_grass', 'forest': 'forest_ground_04', 'mud': 'brown_mud_02',
    'dirt': 'dirt_floor', 'rock': 'dark_rock_02', 'cliff': 'rock_face_03',
    'mossrock': 'mossy_rock', 'pebbles': 'river_small_rocks', 'snow': 'snow_02', 'cobble': 'cobblestone_floor_04',
    'asphalt': 'asphalt_02', 'concrete': 'concrete_wall_008', 'rubble': 'rubble',
    'brick': 'red_brick_03', 'stone': 'medieval_blocks_03', 'fort': 'coral_fort_wall_01', 'plaster': 'white_plaster_02',
    'stucco': 'yellow_plaster', 'roof': 'clay_roof_tiles_02', 'slate': 'roof_slates_02', 'thatch': 'reed_roof_04',
    'planks': 'weathered_brown_planks', 'floor': 'wood_floor', 'parquet': 'herringbone_parquet', 'panel': 'dark_paneled_wood',
    'wood': 'natural_walnut_veneer', 'pine': 'wood_planks', 'bark': 'bark_brown_02', 'palm': 'palm_tree_bark',
    'rust': 'rusty_metal_02', 'paint': 'green_metal_rust', 'iron': 'corrugated_iron',
    'marble': 'marble_01', 'tiles': 'floor_tiles_06', 'cloth': 'hessian_230', 'carpet': 'dirty_carpet',
    'bamboo': 'bamboo_wall', 'tatami': 'tatami_mat', 'leather': 'brown_leather', 'deck': 'wood_floor_deck',
    'gravel': 'gravel_road', 'burnt': 'burned_ground_01', 'coral': 'coral_ground_02', 'church': 'monastery_stone_floor',
}
HDRI = {
    'day': 'kloofendal_48d_partly_cloudy_puresky', 'golden': 'kloppenheim_06_puresky', 'overcast': 'kloofendal_overcast_puresky',
    'dusk': 'industrial_sunset_puresky', 'night': 'kloppenheim_02_puresky', 'storm': 'farm_field_puresky',
    'room': 'lythwood_room', 'hall': 'ballroom', 'works': 'empty_warehouse_01', }
MODELS = {
    'crate': 'wooden_crate_01', 'mcrate': 'old_military_crate', 'barrel': 'Barrel_01', 'wbarrel': 'wine_barrel_01',
    'desk': 'metal_office_desk', 'table': 'WoodenTable_03', 'chair': 'SchoolChair_01', 'armchair': 'ArmChair_01',
    'sofa': 'sofa_02', 'laptop': 'classic_laptop', 'case': 'vintage_suitcase',
    'shelf': 'wooden_bookshelf_worn', 'lamp': 'hanging_industrial_lamp', 'jerrycan': 'metal_jerrycan_green',
    'rock': 'boulder_01', 'fern': 'fern_02',
    'bed': 'vintage_day_bed', 'rtable': 'round_wooden_table_01', 'cabinet': 'drawer_cabinet',
    'bench': 'painted_wooden_bench', 'buoy': 'lifebuoy',
    'tv': 'Television_01', 'sack': 'cement_bag', 'rack': 'worn_metal_rack', 'stump': 'tree_stump_01', 'cannon': 'cannon_01',
    'bust': 'marble_bust_01', 'clock': 'vintage_grandfather_clock_01', 'monobloc': 'plastic_monobloc_chair_01',
    'generator': 'portable_generator', 'compressor': 'old_military_compressor',
}

def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0: return
    cmd = ['curl', '-sSfL', '--retry', '3', '-A', 'labs-cryptonomicon/1.0', url]
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        subprocess.run(cmd + ['-o', path], check=True)
    else:
        return json.loads(subprocess.run(cmd, check=True, capture_output=True).stdout)

def files(a): return get(f'https://api.polyhaven.com/files/{a}')

def tex(work, k, a):
    f = files(a)
    for m, n in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('AO', 'o'), ('Displacement', 'h')):
        if m in f: get(f[m]['1k']['jpg']['url'], f'{work}/tex/{k}_{n}.jpg')

def hdri(work, k, a):
    get(files(a)['hdri']['2k' if 'puresky' in a else '1k']['hdr']['url'], f'{work}/hdri/{k}.hdr')

def model(work, k, a):
    g = files(a)['gltf']['1k']['gltf']
    d = f'{work}/models/{k}'
    get(g['url'], f'{d}/{k}.gltf')
    for rel, inc in g['include'].items(): get(inc['url'], f'{d}/{rel}')

if __name__ == '__main__':
    work = sys.argv[1]
    jobs = [(tex, k, a) for k, a in TEX.items()] + [(hdri, k, a) for k, a in HDRI.items()] + [(model, k, a) for k, a in MODELS.items()]
    def run(j):
        try: j[0](work, j[1], j[2])
        except Exception as e: print('FAILED', j[1], j[2], e)
    with ThreadPoolExecutor(10) as ex: list(ex.map(run, jobs))
