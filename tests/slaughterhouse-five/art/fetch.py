"""Fetches the CC0 Poly Haven sources and public elevation tiles used by the art build.
   S5_SRC=/tmp/s5/src python3 fetch.py"""
import os, sys, json, math
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('S5_SRC', '/tmp/s5/src')

# game name -> (poly haven id, metres per tile, size)
TEX = {
    'snow': ('snow_02', 3.0, 1024), 'snowroad': ('asphalt_snow', 4.0, 512), 'cobble': ('cobblestone_05', 2.4, 1024),
    'brickroad': ('brick_pavement_02', 2.0, 512), 'rubble': ('rubble', 3.0, 1024), 'debris': ('concrete_debris', 3.0, 512),
    'burnt': ('burned_ground_01', 3.0, 512), 'sandstone': ('sandstone_blocks_08', 3.0, 1024), 'plaster': ('beige_wall_001', 2.5, 512),
    'plasterworn': ('worn_plaster_wall', 2.5, 512), 'plasterdmg': ('rough_plaster_brick', 3.0, 768), 'brick': ('red_brick_03', 2.2, 1024),
    'block': ('concrete_block_wall_03', 2.4, 512), 'concrete': ('concrete_floor_02', 3.0, 768), 'concwall': ('concrete_wall_008', 3.0, 512),
    'planks': ('weathered_planks', 2.0, 1024), 'plankwall': ('brown_planks_09', 2.0, 512), 'darkplanks': ('black_painted_planks', 2.0, 512),
    'floor': ('wood_floor_worn', 2.0, 1024), 'oldfloor': ('plank_flooring', 2.4, 1024), 'parquet': ('herringbone_parquet', 2.5, 1024),
    'wood': ('oak_veneer_01', 1.2, 512), 'panels': ('wooden_panels', 2.0, 512), 'roof': ('clay_roof_tiles_02', 3.0, 512),
    'stone': ('rustic_stone_wall', 2.5, 1024), 'rock': ('rock_face_03', 4.0, 1024),
    'cliff': ('cliff_side', 8.0, 1024), 'grass': ('leafy_grass', 3.0, 1024), 'forest': ('forest_ground_04', 3.0, 512),
    'mud': ('brown_mud_02', 3.0, 1024), 'dirt': ('dirt', 3.0, 1024), 'gravel': ('gravel_floor_02', 2.0, 512),
    'asphalt': ('asphalt_02', 4.0, 768), 'pavement': ('concrete_pavement', 3.0, 512), 'carpet': ('dirty_carpet', 1.5, 512),
    'lino': ('linoleum_brown', 2.0, 512), 'tiles': ('long_white_tiles', 1.5, 512), 'floortiles': ('floor_tiles_08', 2.0, 512),
    'marble': ('marble_01', 2.0, 512), 'bark': ('pine_bark', 1.5, 512), 
    'metal': ('green_metal_rust', 1.5, 512), 'rust': ('rusty_metal_04', 1.5, 512), 
    'cloth': ('rough_linen', 0.6, 512), 'wool': ('poly_wool_herringbone', 0.5, 512), 'velvet': ('velour_velvet', 0.6, 512),
    'hessian': ('hessian_230', 0.6, 512), 'straw': ('reed_roof_04', 2.0, 512),
    'sand': ('red_laterite_soil_stones', 4.0, 1024), 'ceiling': ('ceiling_interior', 2.5, 512), 'siding': ('white_planks_clean', 2.0, 512),
    'moonrock': ('rocks_ground_05', 6.0, 512), 
    'yellowplaster': ('yellow_plaster', 3.0, 512), 'check': ('gingham_check', 0.5, 512),
    'jacquard': ('quatrefoil_jacquard_fabric', 0.9, 512), 'paneling': ('dark_paneled_wood', 2.0, 1024), 'checker': ('floor_tiles_06', 2.0, 512),
    'oldlino': ('old_linoleum_flooring_01', 2.0, 512), 'whitebrick': ('whitewashed_brick', 2.4, 512), 'boards': ('weathered_brown_planks', 2.0, 512),
    'plaid': ('fabric_pattern_05', 0.5, 512), 'redrock': ('red_mud_stones', 4.0, 512), 'drygrass': ('withered_grass', 3.0, 512),
    'tracks': ('muddy_tracks', 3.0, 512), 'cavewall': ('marble_cliff_03', 5.0, 1024), 'aerial': ('aerial_grass_rock', 30.0, 512),
}
HDRI = {
    'day': 'kloofendal_48d_partly_cloudy_puresky', 'overcast': 'kloofendal_overcast_puresky', 'winter': 'snow_field_puresky',
    'dusk': 'qwantani_dusk_2_puresky', 'golden': 'belfast_sunset_puresky', 'night': 'qwantani_moonrise_puresky',
    'clear': 'qwantani_afternoon_puresky', 'room': 'lythwood_room', 'hall': 'ballroom',
    'ward': 'hospital_room', 'shed': 'industrial_wooden_attic', 'fire': 'fireplace',
}
# What is seen through windows: (poly haven id, centre of the half turn kept).
VIEWS = {'garden': ('suburban_garden', 0.3), 'town': ('hamburg_canal', 0.5), 'meadow': ('meadow_2', 0.6), 'snowview': ('snowy_park_01', 0.4),
         'cityview': ('rooftop_night', 0.62), 'yard': ('overcast_industrial_courtyard', 0.45), 'lake': ('lakeside', 0.72)}
# game name -> (poly haven id, target triangles, texture size)
MODELS = {
    'armchair': ('ArmChair_01', 2500, 512), 'tv': ('Television_01', 1500, 512),
    'desk': ('metal_office_desk', 1500, 512),
    'lounge': ('mid_century_lounge_chair', 2000, 512), 'bookshelf': ('wooden_bookshelf_worn', 1200, 256), 'crate': ('wooden_military_crate', 600, 256), 'barrel': ('wine_barrel_01', 1000, 256),
    'stove': ('barrel_stove', 1500, 256), 'lamp': ('hanging_industrial_lamp', 800, 256), 'streetlamp': ('street_lamp_01', 1500, 256),
    'bucket': ('wooden_bucket_01', 600, 256), 'clock': ('vintage_grandfather_clock_01', 1500, 256),
    'chandelier': ('Chandelier_01', 3000, 256), 'teaset': ('tea_set_01', 2000, 256), 'suitcase': ('vintage_suitcase', 800, 256),
    'nightstand': ('ClassicNightstand_01', 800, 256), 'coffee': ('modern_coffee_table_01', 800, 256), 'cabinet': ('GothicCabinet_01', 1500, 256),
    'bust': ('marble_bust_01', 2500, 256), 'statue': ('gothic_statue', 3000, 256), 'horsestatue': ('horse_statue_01', 3000, 256),
    'boulder': ('boulder_01', 800, 512), 'rock1': ('rock_moss_set_01', 1500, 512), 'moon1': ('moon_rock_02', 600, 256), 'wheelchair': ('wheelchair_01', 2000, 256),
    'register': ('CashRegister_01', 1500, 256), 'bench': ('painted_wooden_bench', 800, 256), 'stool': ('wooden_stool_01', 500, 256),
    'barstool': ('bar_chair_round_01', 800, 256), 'pot': ('brass_pot_01', 800, 256), 'spade': ('rusted_spade_01', 500, 256),
    'pick': ('picke_dirty_01', 500, 256), 'box': ('cardboard_box_01', 300, 256), 'shelves': ('steel_frame_shelves_01', 1000, 256),
    'ladder': ('wooden_ladder', 600, 256), 'stump': ('tree_stump_01', 800, 256),
    'screen': ('chinese_screen_panels', 1200, 256), 'clanf': ('chinese_chandelier', 1200, 256), 'roundtable': ('round_wooden_table_01', 800, 256),
    'dchair': ('dining_chair_02', 1000, 256), 'console': ('ClassicConsole_01', 1000, 256), 'cans': ('russian_food_cans_01', 600, 256),
    'crutches': ('vintage_crutches_01', 600, 256), 'commode': ('GothicCommode_01', 1000, 256), 
    'sofa3': ('sofa_03', 2500, 512), 'greenchair': ('GreenChair_01', 1500, 256), 'rocker': ('Rockingchair_01', 1500, 256),
    'vase': ('antique_ceramic_vase_01', 500, 256), 'vase2': ('ceramic_vase_01', 400, 128), 'mantel': ('mantel_clock_01', 600, 256),
    'wallclock': ('wall_clock', 400, 256), 'books2': ('book_encyclopedia_set_01', 1200, 256), 'basket': ('wicker_basket_01', 500, 128),
    'bowl': ('wooden_bowl_01', 300, 128), 'jug': ('jug_01', 500, 128), 'enamel': ('pot_enamel_01', 600, 128), 'kettle': ('vintage_electric_kettle', 600, 128),
    'lantern': ('Lantern_01', 800, 256), 'trashcan': ('metal_trash_can', 800, 256), 'trashbag': ('trashbag', 400, 128), 'drum': ('barrel_03', 500, 256),
    'jerrycan': ('metal_jerrycan_green', 400, 128), 'crate3': ('wooden_crate_01', 500, 256), 'cupboard': ('painted_wooden_cabinet', 1200, 256),
    'drawers': ('drawer_cabinet', 800, 256), 'hutch': ('vintage_cabinet_01', 1500, 256), 'sideboard': ('modern_wooden_cabinet', 1000, 256),
    'log': ('dead_tree_trunk', 800, 256), 'rock2': ('rock_07', 400, 256), 'mesa': ('namaqualand_boulder_02', 1200, 512), 'hydrant': ('fire_hydrant', 800, 128),
    'planter': ('planter_box_01', 600, 256), 'tyre': ('old_tyre', 400, 128), 'alarm': ('alarm_clock_01', 400, 128),
    'sideboard2': ('CoffeeTable_01', 800, 256), 'ottoman': ('Ottoman_01', 500, 128), 'tallside': ('side_table_tall_01', 500, 128),
    'plantpot': ('planter_pot_clay', 300, 128), 'chalk': ('standing_chalkboard_01', 400, 256),
}
# CC0 paintings from the Cleveland Museum of Art Open Access collection.
ART = ['1983.155', '2014.12', '1967.19', '1941.14', '1940.534', '1927.388', '1967.5', '1973.2', '1990.7', '2004.35', '1915.723', '1917.1335']
DEM = {'canyon': (-112.06, 36.15, 12, 4), 'sugarbush': (-72.90, 44.13, 12, 3), 'rockies': (-105.65, 40.30, 11, 3), 'valley': (6.05, 50.05, 12, 3)}


def get(url, path):
    path = os.path.join(SRC, path)
    if os.path.exists(path) and os.path.getsize(path) > 0: return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 s5-art'}), timeout=180).read(); break
        except Exception:
            if i == 4: raise
    open(path + '.tmp', 'wb').write(d); os.replace(path + '.tmp', path)
    return path


def files(i): return json.load(open(get(f'https://api.polyhaven.com/files/{i}', f'meta/{i}.json')))


def tex(i):
    f = files(i)
    if 'Diffuse' not in f and 'col_01' in f: f['Diffuse'] = f['col_01']
    for k, n in (('Diffuse', 'c'), ('nor_gl', 'n'), ('arm', 'a')):
        if k in f: get(f[k]['1k']['jpg']['url'], f'tex/{i}_{n}.jpg')
        elif n == 'a' and 'Rough' in f: get(f['Rough']['1k']['jpg']['url'], f'tex/{i}_r.jpg')
    if 'Displacement' in f: get(f['Displacement']['1k']['jpg']['url'], f'tex/{i}_d.jpg')


BIG = {'day', 'overcast', 'winter', 'dusk', 'golden', 'clear'}


def hdri(i): get(files(i)['hdri']['1k']['hdr']['url'], f'hdri/{i}.hdr')


def hdri2(i): get(files(i)['hdri']['2k']['hdr']['url'], f'hdri/{i}_2k.hdr')


def model(i):
    g = files(i)['gltf']['1k']['gltf']
    get(g['url'], f'models/{i}/m.gltf')
    for rel, v in g['include'].items(): get(v['url'], f'models/{i}/{rel}')


def art(i): get(f'https://openaccess-cdn.clevelandart.org/{i}/{i}_web.jpg', f'art/c_{i}.jpg')


def dem(k):
    lon, lat, z, n = DEM[k]
    cx = (lon + 180) / 360 * 2 ** z; cy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z
    x0, y0 = int(cx - n / 2 + .5), int(cy - n / 2 + .5)
    for j in range(n):
        for i in range(n): get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x0+i}/{y0+j}.png', f'dem/{k}_{i}_{j}.png')


if __name__ == '__main__':
    jobs = [(tex, v[0]) for v in TEX.values()] + [(hdri, v) for v in HDRI.values()] + [(hdri2, HDRI[k]) for k in BIG] + [(hdri2, v[0]) for v in VIEWS.values()] + [(model, v[0]) for v in MODELS.values()] + [(dem, k) for k in DEM] + [(art, i) for i in ART]
    def run(j):
        try: j[0](j[1])
        except Exception as e: print('FAIL', j[1], e)
    with ThreadPoolExecutor(12) as ex: list(ex.map(run, jobs))
    print('done')
