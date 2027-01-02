# Downloads CC0 scans for the outdoors: leaf atlases from ambientCG and Poly Haven,
# and Poly Haven models and surfaces. usage: land_fetch.py <work dir> [leaves|models|tex]
import json, os, sys, subprocess, zipfile, io
from concurrent.futures import ThreadPoolExecutor

ACG_LEAVES = ['LeafSet011', 'LeafSet013', 'LeafSet017', 'LeafSet018', 'LeafSet019',
              'LeafSet022', 'LeafSet023', 'LeafSet024', 'LeafSet027', 'Foliage001', 'Foliage002', 'Foliage003', 'Foliage006']
PH_LEAVES = ['fern_02', 'calathea_orbifolia_01', 'pachira_aquatica_01', 'jacaranda_tree', 'island_tree_01', 'shrub_sorrel_01']
# scanned props shipped with the outdoors
MODELS = {
    'basket2': 'wicker_basket_02', 'bucket': 'wooden_bucket_01', 'tallcrate': 'wooden_crate_02', 'stool': 'chinese_stool',
    'pot': 'ceramic_pot', 'claypot': 'planter_pot_clay', 'ladder': 'wooden_ladder', 'broom': 'wooden_broom', 'handcart': 'hand_truck',
    'bin': 'metal_trash_can', 'trashbag': 'trashbag', 'aircon': 'exterior_aircon_unit', 'utility': 'utility_box_01', 'pcrate': 'plastic_crate_02',
    'carton': 'cardboard_box_01', 'hydrant': 'fire_hydrant', 'planter': 'planter_box_01', 'chalkboard': 'standing_chalkboard_01',
}
# furnishings seen only through windows
FURNISH = ['chinese_cabinet', 'chinese_armchair', 'chinese_tea_table', 'chinese_screen_panels', 'antique_ceramic_vase_01', 'ceramic_vase_01', 'ceramic_vase_03',
           'ArmChair_01', 'Sofa_01', 'fancy_picture_frame_01', 'fancy_picture_frame_02', 'television_02', 'boombox',
           'vintage_grandfather_clock_01', 'GothicCabinet_01', 'ClassicConsole_01', 'potted_plant_02', 'potted_plant_04',
           'bananas', 'food_apple_01', 'lemon', 'food_pears_asian_01', 'brass_pot_01', 'brass_vase_01',
           'CashRegister_01', 'mantel_clock_01', 'metal_office_desk', 'SchoolChair_01',
           'Chandelier_03', 'side_table_01', 'drawer_cabinet', 'Rockingchair_01', 'croissant', 'hamburger_buns']
# surfaces shipped with the outdoors
TEX = {
    'ashlar': 'seaworn_sandstone_brick', 'render': 'worn_plaster_wall', 'lime': 'plaster_stone_wall_01', 'stock': 'yellow_brick',
    'tilewall': 'rectangular_facade_tiles', 'greytile': 'grey_roof_tiles', 'setts': 'cobblestone_pavement', 'paving': 'concrete_pavement',
    'siding': 'weathered_plank_siding', 'louvre': 'worn_shutter', 'roller': 'painted_metal_shutter', 'boards': 'dark_wooden_planks',
    'peel': 'distressed_painted_planks', 'greywood': 'wood_planks_grey', 'weave': 'bamboo_wall_03', 'tread': 'metal_plate', 'corrugated': 'worn_corrugated_iron',
    'debris': 'concrete_debris', 'scarred': 'damaged_plaster', 'cracked': 'damaged_concrete_floor', 'smashbrick': 'broken_brick_wall',
}
# grain for the painted surfaces of hero models
BAKESRC = {'b_paint': 'green_metal_rust', 'b_rust': 'rust_coarse_01', 'b_wood': 'weathered_brown_planks', 'b_plank': 'wood_planks', 'b_fine': 'oak_veneer_01', 'b_cloth': 'rough_linen',
           'b_hess': 'hessian_380', 'b_leather': 'brown_leather', 'b_stone': 'concrete_wall_008', 'b_plate': 'metal_plate_02', 'b_hull': 'rusty_metal_04', 'b_deck': 'wood_floor_deck', 'b_tread': 'metal_plate',
           'b_teak': 'teak_veneer', 'b_blue': 'blue_metal_plate', 'b_sheet': 'rusty_metal_sheet', 'b_streak': 'rusty_painted_metal', 'b_canvas': 'denim_fabric', 'b_bamboo': 'bamboo_veneer', 'b_growth': 'coral_ground_02', 'b_weave': 'bamboo_wall_03', 'b_thatch': 'reed_roof_04', 'b_peel': 'distressed_painted_planks'}
# scanned only to furnish the rooms rendered behind windows
ROOMSRC = {'wallpaper': 'decrepit_wallpaper', 'oldfloor': 'old_wood_floor', 'ceiling': 'ceiling_interior', 'velvet': 'velour_velvet', 'linen': 'rough_linen',
           'satin': 'crepe_satin', 'walnut': 'lacquered_cherry_wood', 'panel': 'dark_paneled_wood', 'terrazzo': 'terrazzo_tiles', 'hessian': 'hessian_230',
           'whitewood': 'white_planks_clean', 'jacquard': 'floral_jacquard', 'ply': 'plywood', 'marble': 'marble_01'}

def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0: return
    cmd = ['curl', '-sSfL', '--retry', '3', '-A', 'labs-cryptonomicon/1.0', url]
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); subprocess.run(cmd + ['-o', path], check=True)
    else: return subprocess.run(cmd, check=True, capture_output=True).stdout

def files(a): return json.loads(get(f'https://api.polyhaven.com/files/{a}'))

def acg(work, a, res='1K'):
    d = f'{work}/acg/{a}'
    if os.path.isdir(d): return
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_{res}-JPG.zip')))
    os.makedirs(d)
    for n in z.namelist():
        if n.endswith('.jpg'):
            k = n.rsplit('_', 1)[1][:-4]
            open(f'{d}/{k}.jpg', 'wb').write(z.read(n))

def phleaf(work, a):
    for k, v in files(a).items():
        kl = k.lower()
        if '1k' not in v or not any(s in kl for s in ('diff', 'alpha', 'nor_gl', 'rough')): continue
        fm = 'png' if 'alpha' in kl and 'png' in v['1k'] else 'jpg' if 'jpg' in v['1k'] else 'png'
        get(v['1k'][fm]['url'], f'{work}/ph/{a}/{kl}.{fm}')

def model(work, k, a):
    g = files(a)['gltf']['1k']['gltf']; d = f'{work}/models/{k}'
    get(g['url'], f'{d}/{k}.gltf')
    for rel, inc in g['include'].items(): get(inc['url'], f'{d}/{rel}')

def tex(work, k, a):
    f = files(a)
    for m, n in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('AO', 'o'), ('Displacement', 'h')):
        if m in f: get(f[m]['1k']['jpg']['url'], f'{work}/tex/{k}_{n}.jpg')

if __name__ == '__main__':
    work, what = sys.argv[1], sys.argv[2:] or ['leaves', 'models', 'tex']
    jobs = []
    if 'leaves' in what: jobs += [(acg, a) for a in ACG_LEAVES] + [(phleaf, a) for a in PH_LEAVES]
    if 'models' in what: jobs += [(model, k, a) for k, a in MODELS.items()]
    if 'furnish' in what: jobs += [(model, 'f_' + a, a) for a in FURNISH]
    if 'tex' in what: jobs += [(tex, k, a) for k, a in {**TEX, **ROOMSRC, **BAKESRC}.items()]
    def run(j):
        try: j[0](work, *j[1:])
        except Exception as e: print('FAILED', j[1:], e)
    with ThreadPoolExecutor(10) as ex: list(ex.map(run, jobs))
