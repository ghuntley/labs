"""Downloads the freely licensed sources the opening is built from into $ACT6_SRC (/tmp/act6).
   python3 fetch.py"""
import os, sys, json, zipfile
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SRC, get

# Poly Haven (CC0): id -> resolution
TEXTURES = {'yellow_plaster': '1k', 'clay_plaster': '1k', 'brick_wall_005': '1k'}
# Google Fonts (OFL)
FONTS = {'bodoni': 'bodonimoda/BodoniModa%5Bopsz,wght%5D.ttf', 'pinyon': 'pinyonscript/PinyonScript-Regular.ttf',
         'oswald': 'oswald/Oswald%5Bwght%5D.ttf'}
# Blender Studio human base meshes (CC0)
HBM = 'demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip'
MIRRORS = ['https://download.blender.org/', 'https://ftp.halifax.rwth-aachen.de/blender/', 'https://mirrors.ocf.berkeley.edu/blender/']


def texture(a):
    d = f'{SRC}/ph/{a}'
    if os.path.exists(d + '/ok'): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}', d + '/files.json'))
    get(f'https://api.polyhaven.com/info/{a}', d + '/info.json')
    for key, out in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')):
        e = f[key][TEXTURES[a]]; get((e.get('jpg') or e.get('png'))['url'], f'{d}/{out}.jpg')
    open(d + '/ok', 'w').close()


def meshes():
    if os.path.exists(f'{SRC}/hbm/human_base_meshes_bundle.blend'): return
    for m in MIRRORS:
        try: get(m + HBM, f'{SRC}/hbm.zip'); break
        except OSError as e: print(m, e)
    else: sys.exit('could not fetch the base meshes')
    with zipfile.ZipFile(f'{SRC}/hbm.zip') as z:
        n = next(n for n in z.namelist() if n.endswith('human_base_meshes_bundle.blend'))
        os.makedirs(f'{SRC}/hbm', exist_ok=True)
        open(f'{SRC}/hbm/human_base_meshes_bundle.blend', 'wb').write(z.read(n))


if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex: list(ex.map(texture, TEXTURES))
    for k, p in FONTS.items(): get('https://raw.githubusercontent.com/google/fonts/main/ofl/' + p, f'{SRC}/fonts/{k}.ttf')
    meshes()
