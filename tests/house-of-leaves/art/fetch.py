# Downloads CC0 source material from Poly Haven and MIT-licensed Rocketbox
# avatars into a cache directory. Nothing here runs at build or play time.
import os, json, sys
from urllib import request
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('HOL_CACHE', '/tmp/hol/src')
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/house-of-leaves/assets'))

# material name -> Poly Haven texture
TEX = {
    'ash': 'scuffed_cement',
    'ashfloor': 'concrete_floor_worn_001',
    'boards': 'wood_floor',
    'oldboards': 'old_wooden_floor_02',
    'plaster': 'beige_wall_001',
    'paper': 'decrepit_wallpaper',
    'carpet': 'dirty_carpet',
    'lino': 'floor_tiles_06',
    'siding': 'weathered_plank_siding',
    'roof': 'roof_slates_03',
    'timber': 'raw_plank_wall',
    'grass': 'leafy_grass',
    'weeds': 'withered_grass',
    'leaves': 'forest_leaves_02',
    'snow': 'snow_02',
    'asphalt': 'asphalt_02',
    'paving': 'concrete_pavement',
    'brick': 'red_brick',
    'stucco': 'white_stucco',
    'ruin': 'worn_plaster_wall',
    'tile': 'interior_tiles',
    'lab': 'terrazzo_tiles',
    'rust': 'rusty_metal_04',
    'steel': 'metal_plate_02',
    'marble': 'marble_01',
    'concrete': 'concrete_wall_006',
    'bark': 'pine_bark',
    'planks': 'weathered_brown_planks',
    'sand': 'coast_sand_01',
    'panel': 'dark_paneled_wood',
    'ceiling': 'ceiling_interior',
    'leather': 'brown_leather',
    'cloth': 'rough_linen',
    'wood': 'walnut_veneer_02',
    'corrugated': 'corrugated_iron',
    'dirt': 'forrest_ground_01',
    'cinder': 'burned_ground_01',
    'velvet': 'velour_velvet',
    'rock': 'rock_face_03',
}

HDRI = {
    'day': 'kloofendal_48d_partly_cloudy_puresky',
    'dusk': 'belfast_sunset_puresky',
    'night': 'qwantani_night_puresky',
    'overcast': 'kloofendal_overcast_puresky',
    'room': 'cayley_interior',
}

def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 50:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        for i in range(4):
            try:
                d = request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 hol-art'}), timeout=180).read(); break
            except Exception:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p

def files(a): return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'api/{a}.json')))

def tex(a, res='1k'):
    f = files(a); out = {}
    for k, keys in (('d', ['Diffuse', 'diff', 'col_1', 'Color']), ('n', ['nor_gl']), ('a', ['arm']), ('r', ['Rough', 'rough'])):
        for kk in keys:
            if kk in f:
                e = f[kk][res]; e = e.get('jpg') or e.get('png')
                out[k] = get(e['url'], f'tex/{a}_{k}' + os.path.splitext(e['url'])[1]); break
    return out

def height(a, res='1k'):
    e = files(a)['Displacement'][res]; e = e.get('jpg') or e['png']
    return get(e['url'], f'tex/{a}_h' + os.path.splitext(e['url'])[1])

def model(a, res='1k'):
    g = files(a)['gltf'][res]['gltf']
    for rel, e in g['include'].items(): get(e['url'], f'mod/{a}/{rel}')
    return get(g['url'], f'mod/{a}/{a}.gltf')

def hdri(a, res='2k'):
    return get(files(a)['hdri'][res]['hdr']['url'], f'hdri/{a}.hdr')

RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/0943055db6ec570bcef9f2c8b41c9e5467c808f9/'

if __name__ == '__main__':
    with ThreadPoolExecutor(12) as ex:
        list(ex.map(tex, TEX.values())); list(ex.map(height, TEX.values()))
        list(ex.map(hdri, HDRI.values()))
        list(ex.map(model, sys.argv[1:]))
