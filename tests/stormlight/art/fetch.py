"""Downloads the CC0 sources used by the Stormlight art scripts into $SL_SRC."""
import json, os, sys, subprocess, concurrent.futures as cf
SRC = os.environ.get('SL_SRC', '/tmp/src')

TEX = {
    'ground': 'rock_face_03', 'cliff': 'cliff_side', 'dirt': 'dry_ground_rocks', 'moss': 'mossy_rock',
    'obsidian': 'dark_rock', 'sand': 'coast_sand_01', 'ash': 'burned_ground_01', 'mud': 'brown_mud_rocks_01',
    'grass': 'rocky_terrain_02', 'blocks': 'medieval_blocks_03', 'ashlar': 'sandstone_blocks_08',
    'flag': 'monastery_stone_floor', 'paving': 'red_sandstone_pavement', 'marble': 'marble_01',
    'plaster': 'clay_plaster', 'planks': 'weathered_planks', 'wood': 'dark_wooden_planks', 'bark': 'bark_brown_02',
    'cloth': 'rough_linen', 'burlap': 'hessian_230', 'leather': 'brown_leather', 'brocade': 'quatrefoil_jacquard_fabric',
    'coral': 'coral_ground_02', 'cracked': 'rock_pitted_mossy', 'roof': 'roof_slates_03',
    'wool': 'poly_wool_herringbone', 'satin': 'crepe_satin', 'metal': 'rusty_metal_02',
}
SKY = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'dawn': 'belfast_sunset_puresky', 'dusk': 'kloppenheim_06_puresky',
       'overcast': 'kloofendal_overcast_puresky', 'storm': 'overcast_soil_puresky', 'night': 'kloppenheim_02_puresky',
       'hall': 'small_cathedral_02', 'warm': 'fireplace'}
# Surfaces that fill the view in the places seen most, fetched at 2k for the sharper set.
HERO = ['ground', 'cliff', 'dirt', 'blocks', 'ashlar', 'flag', 'paving', 'marble', 'plaster', 'planks', 'wood', 'mud', 'cracked', 'ash']

def get(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 0: return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run(['curl', '-sfL', '--retry', '3', '-A', 'stormlight-art/1.0', url, '-o', dst], check=True)

def files(a): return json.loads(subprocess.check_output(['curl', '-sfL', '--retry', '3', '-A', 'stormlight-art/1.0', f'https://api.polyhaven.com/files/{a}']))

def tex(item):
    k, a = item; f = files(a)
    for m, n in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a'), ('Rough', 'r'), ('Displacement', 'h')):
        if m in f and (m != 'Rough' or 'arm' not in f): get(f[m]['1k']['jpg']['url'], f'{SRC}/tex/{k}_{n}.jpg')

def hero(k):
    f = files(TEX[k])
    for m, n in (('Diffuse', 'd'), ('nor_gl', 'n'), ('arm', 'a')): get(f[m]['2k']['jpg']['url'], f'{SRC}/tex2k/{k}_{n}.jpg')

def sky(item):
    k, a = item; f = files(a)
    get(f['hdri']['4k' if k in ('day', 'dusk', 'dawn') else '1k' if k in ('hall', 'warm') else '2k']['hdr']['url'], f'{SRC}/sky/{k}.hdr')

if __name__ == '__main__':
    with cf.ThreadPoolExecutor(8) as ex:
        list(ex.map(tex, TEX.items())); list(ex.map(sky, SKY.items())); list(ex.map(hero, HERO))
    print('fetched')
