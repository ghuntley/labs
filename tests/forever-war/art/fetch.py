# Downloads the CC0 Poly Haven scans used by nature.py and foliage.py.
import os, sys
from concurrent.futures import ThreadPoolExecutor
from common import get, ph_files, CACHE

ROCKS = {'rock1': 'boulder_01', 'rock2': 'namaqualand_boulder_04', 'rock3': 'moon_rock_03', 'rock4': 'rock_07', 'rock5': 'namaqualand_boulder_02', 'cliff1': 'rock_face_01'}
PLANTS = ['island_tree_02', 'fir_sapling_medium', 'searsia_lucida', 'fern_02', 'grass_medium_01', 'tree_small_02']


def gltf(asset):
    g = ph_files(asset)['gltf']['1k']['gltf']
    d = f'ph/{asset}/'
    for rel, v in g['include'].items():
        get(v['url'], d + rel)
    return get(g['url'], d + os.path.basename(g['url']))


def tex(asset, key):
    f = ph_files(asset)
    if key not in f:
        return None
    e = f[key]['1k']; e = e.get('png') if 'lpha' in key and 'png' in e else (e.get('jpg') or e.get('png'))
    return get(e['url'], f'ph/{asset}/{os.path.basename(e["url"])}')


def one(a):
    gltf(a)
    for k in ph_files(a):
        if k.lower().endswith('alpha'):
            tex(a, k)
    return a


if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex:
        for a in ex.map(one, sys.argv[1:] or list(ROCKS.values()) + PLANTS):
            print('got', a, flush=True)
