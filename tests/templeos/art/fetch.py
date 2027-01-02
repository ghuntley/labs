"""Download the CC0 Poly Haven scans and skies used by the game.
usage: python3 fetch.py WORKDIR"""
import json, os, sys, subprocess
from concurrent.futures import ThreadPoolExecutor

TEX = {
    'sand': 'dense_sand', 'sandrock': 'coast_sand_02', 'grass': 'leafy_grass', 'meadow': 'aerial_grass_rock',
    'dirt': 'brown_mud_dry', 'rock': 'rock_face_03', 'cliff': 'cliff_side', 'snow': 'snow_02',
    'ashlar': 'large_sandstone_blocks_01', 'castle': 'medieval_blocks_03', 'flag': 'monastery_stone_floor',
    'marble': 'marble_01', 'asphalt': 'asphalt_02', 'cedar': 'japanese_cedar_planks', 'wood': 'dark_wood',
    'planks': 'medieval_wood', 'linen': 'rough_linen', 'concrete': 'concrete_floor_02',
    'court': 'wood_floor', 'cobble': 'cobblestone_floor_04'
}
SKY = {
    'day': 'kloofendal_48d_partly_cloudy_puresky', 'golden': 'kloppenheim_06_puresky', 'dusk': 'belfast_sunset_puresky',
    'night': 'qwantani_moonrise_puresky', 'overcast': 'kloofendal_overcast_puresky',
    'warm': 'table_mountain_2_puresky',
}

# photographed interiors and a star field, used only as light probes
ROOM = {'temple': 'voortrekker_interior', 'warmroom': 'warm_restaurant_night', 'cold': 'drachenfels_cellar',
        'studio': 'studio_small_09', 'space': 'satara_night_no_lamps'}

def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['curl', '-sfL', '--retry', '3', '-m', '180', '-A', 'labs-asset-fetch', '-o', path, url], check=True)
    return path

def files(i, w): return json.load(open(get(f'https://api.polyhaven.com/files/{i}', f'{w}/meta/{i}.json')))

def tex(a):
    w, (k, i) = a; f = files(i, w)
    for m, n in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Displacement', 'h')):
        if m in f: get(f[m]['1k']['jpg']['url'], f'{w}/tex/{k}_{n}.jpg')
        else: print('missing', i, m, list(f))

def sky(a, res='2k'):
    w, (k, i) = a; f = files(i, w)
    get(f['hdri'][res]['hdr']['url'], f'{w}/sky/{k}.hdr')

if __name__ == '__main__':
    w = sys.argv[1]
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(tex, [(w, t) for t in TEX.items()]))
        list(ex.map(sky, [(w, t) for t in SKY.items()]))
        list(ex.map(lambda t: sky((w, t), '1k'), ROOM.items()))
