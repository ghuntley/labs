"""Downloads the freely licensed sources for the city build.
python fetch.py [SRC=/tmp/src]"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

# layer name -> Poly Haven id. Order is the layer order in js/city/surfdata.js.
SURFACES = [
    ('brick', 'red_brick_03'),
    ('brickDark', 'factory_brick'),
    ('brickBuff', 'yellow_brick'),
    ('brickPainted', 'painted_worn_brick'),
    ('ashlar', 'sandstone_blocks_08'),
    ('limestone', 'seaworn_sandstone_brick'),
    ('concrete', 'concrete_wall_006'),
    ('plaster', 'painted_plaster_wall'),
    ('roof', 'tarred_gravel'),
    ('slate', 'roof_slates_03'),
    ('corrugated', 'corrugated_iron_02'),
    ('metal', 'rusty_metal_sheet'),
    ('wood', 'weathered_planks'),
    ('granite', 'granite_tile'),
    ('rubble', 'broken_brick_wall'),
    ('brownstone', 'large_sandstone_blocks_01'),
]
GROUND = [('asphalt', 'asphalt_02'), ('cobble', 'cobblestone_floor_08'), ('paving', 'concrete_pavement')]
FONTS = {
    'limelight': 'limelight/Limelight-Regular.ttf',
    'bebas': 'bebasneue/BebasNeue-Regular.ttf',
    'alfa': 'alfaslabone/AlfaSlabOne-Regular.ttf',
    'oswald': 'oswald/Oswald%5Bwght%5D.ttf',
    'abril': 'abrilfatface/AbrilFatface-Regular.ttf',
}
UA = {'User-Agent': 'dark-city-asset-build/1.0'}


def get(url, path=None):
    if path and os.path.exists(path):
        return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
            break
        except Exception:
            if i == 3:
                raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(d)
    return d


def tex(src, a):
    d = f'{src}/ph/{a}'
    if os.path.exists(d + '/ok'):
        return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    info = json.loads(get(f'https://api.polyhaven.com/info/{a}'))
    os.makedirs(d, exist_ok=True)
    json.dump({'dimensions': info.get('dimensions'), 'authors': info.get('authors'), 'name': info.get('name')}, open(d + '/info.json', 'w'))
    for key, out in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp'), ('Rough', 'rough')):
        if key in f and '1k' in f[key]:
            e = f[key]['1k']
            get((e.get('jpg') or e.get('png'))['url'], f'{d}/{out}.jpg')
    open(d + '/ok', 'w').close()


def main(src):
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda s: tex(src, s[1]), SURFACES + GROUND))
    for k, p in FONTS.items():
        get('https://raw.githubusercontent.com/google/fonts/main/ofl/' + p, f'{src}/fonts/{k}.ttf')
        get('https://raw.githubusercontent.com/google/fonts/main/ofl/' + p.split('/')[0] + '/OFL.txt', f'{src}/fonts/{k}.OFL.txt')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/src')
