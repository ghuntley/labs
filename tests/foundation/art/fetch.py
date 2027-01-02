# Public source data, cached outside the repo.
# NASA GIBS, NASA SVS, NASA/JPL images and Trek tiles (public domain); AWS Terrain Tiles; Poly Haven (CC0).
import os, json, io
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

CACHE = os.environ.get('FND_CACHE', '/tmp/src')
os.makedirs(CACHE, exist_ok=True)
SVS = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/'

def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 100:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        for i in range(4):
            try:
                d = request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 foundation-art'}), timeout=120).read(); break
            except Exception:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p

def load(p, mode='RGB'): return np.asarray(Image.open(p).convert(mode)).astype(np.float32) / 255

def gibs(layer, bbox, w, h, time='2004-08-01'):
    b = ','.join(str(v) for v in bbox)
    url = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS={layer}&SRS=EPSG:4326&BBOX={b}&WIDTH={w}&HEIGHT={h}&FORMAT=image/jpeg&TIME={time}&STYLES='
    return load(get(url, f'{layer}_{b}_{w}_{time}.jpg'))

def mosaic(fn, nx, ny):
    with ThreadPoolExecutor(12) as ex: res = list(ex.map(lambda ij: fn(*ij), [(i, j) for j in range(ny) for i in range(nx)]))
    return np.concatenate([np.concatenate(res[j * nx:(j + 1) * nx], 1) for j in range(ny)], 0)

def earth_dem(z=3):
    def one(x, y):
        a = np.asarray(Image.open(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', f'dem/{z}_{x}_{y}.png')).convert('RGB')).astype(np.float32)
        return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return mosaic(one, 2 ** z, 2 ** z)

def mars(z=2):
    return mosaic(lambda x, y: load(get(f'https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg', f'mars/{z}_{x}_{y}.jpg')), 2 ** (z + 1), 2 ** z)

def mars_dem():
    # MOLA topography, 4 pixels a degree, big-endian, starting at 0 E. Rolled to start at 180 W.
    a = np.fromfile(get('https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg004/megt90n000cb.img', 'mola.img'), '>i2').reshape(720, 1440).astype(np.float32)
    return np.roll(a, 720, 1)
def moon(): return load(get(SVS + 'a004700/a004720/lroc_color_2k.jpg', 'moon.jpg'))
def moon_dem(): return np.asarray(Image.open(get(SVS + 'a004700/a004720/ldem_4.tif', 'ldem.tif'))).astype(np.float32)
def jupiter(): return get('https://images-assets.nasa.gov/image/PIA07782/PIA07782~orig.jpg', 'jup.jpg')
def starmap(): return get(SVS + 'a004800/a004851/starmap_2020_4k.exr', 'starmap.exr')
def stars():
    # The star map as linear RGB, decoded once through Blender.
    out = f'{CACHE}/starmap.npy'
    if not os.path.exists(out):
        import subprocess
        code = f"import bpy, numpy as np; im = bpy.data.images.load({starmap()!r}); W, H = im.size; px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px); np.save({out!r}, px.reshape(H, W, 4)[::-1, ..., :3].astype(np.float16))"
        subprocess.run(['blender', '-b', '--python-expr', code], check=True)
    return np.load(out).astype(np.float32)

def polyhaven(asset, kind='Diffuse', res='1k'):
    info = json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'ph/{asset}.json')))
    return get(info[kind][res]['jpg']['url'], f'ph/{asset}_{kind}.jpg')
def polyhaven_hdri(asset, res='2k'):
    info = json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'ph/{asset}.json')))
    return get(info['hdri'][res]['hdr']['url'], f'ph/{asset}.hdr')

def read_hdr(path):
    """Radiance RGBE, run-length encoded."""
    d = open(path, 'rb').read()
    i = d.index(b'\n\n') + 2; j = d.index(b'\n', i)
    _, H, _, W = d[i:j].split(); H, W = int(H), int(W); i = j + 1
    out = np.zeros((H, 4, W), np.uint8)
    for y in range(H):
        i += 4; row = bytearray()
        while len(row) < 4 * W:
            c = d[i]; i += 1
            if c > 128: row += bytes([d[i]]) * (c - 128); i += 1
            else: row += d[i:i + c]; i += c
        out[y] = np.frombuffer(row, np.uint8).reshape(4, W)
    a = out.transpose(0, 2, 1).astype(np.float32)
    return a[..., :3] * np.exp2(a[..., 3:] - 136)

def polyhaven_model(asset, res='1k'):
    info = json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'ph/{asset}.json')))['gltf'][res]['gltf']
    for rel, f in info['include'].items(): get(f['url'], f'ph/m/{asset}/{rel}')
    return get(info['url'], f'ph/m/{asset}/{asset}.gltf')

TEXTURES = ['marble_01', 'marble_tiles', 'metal_plate', 'metal_plate_02', 'concrete_wall_008', 'concrete_panels', 'brushed_concrete', 'dark_wood', 'rosewood_veneer1',
            'velour_velvet', 'brown_leather', 'rusty_metal_02', 'rusty_corrugated_iron', 'factory_brick', 'large_sandstone_blocks', 'castle_brick_broken_06',
            'damaged_plaster', 'aerial_grass_rock', 'aerial_rocks_02', 'snow_02', 'granite_tile', 'dark_rock', 'concrete_floor_worn_001', 'blue_metal_plate', 'corrugated_iron', 'terrazzo_tiles', 'dirty_concrete', 'coast_sand_rocks_02']
HDRIS = ['kloofendal_48d_partly_cloudy_puresky', 'industrial_sunset_puresky', 'qwantani_dusk_2_puresky', 'belfast_sunset_puresky', 'kloppenheim_06_puresky', 'snow_field_puresky', 'wasteland_clouds_puresky']
MODELS = ['wheelchair_01', 'book_encyclopedia_set_01', 'marble_bust_01', 'Chandelier_01', 'ArmChair_01', 'mid_century_lounge_chair', 'desk_lamp_arm_01', 'potted_plant_02',
          'brass_goblets', 'ornate_medieval_mace', 'industrial_microscope', 'modular_industrial_pipes_01', 'overhead_crane', 'barrel_03', 'old_military_crate', 'wooden_bookshelf_worn',
          'mantel_clock_01', 'horse_statue_01', 'gothic_statue', 'namaqualand_boulder_02', 'dead_tree_trunk', 'vintage_spacecraft_instrument', 'dining_chair_02', 'WoodenTable_01', 'wine_bottles_01', 'brass_vase_01', 'shrub_02', 'fern_02', 'concrete_road_barrier', 'hanging_industrial_lamp', 'sofa_03']

def fetch_all():
    jobs = [(polyhaven, (t, k)) for t in TEXTURES for k in ('Diffuse', 'nor_gl', 'Rough')] + [(polyhaven_hdri, (h,)) for h in HDRIS] + [(polyhaven_model, (m,)) for m in MODELS]
    def run(j):
        try: j[0](*j[1])
        except Exception as e: print('FAILED', j[1], e)
    with ThreadPoolExecutor(10) as ex: list(ex.map(run, jobs))
if __name__ == '__main__': fetch_all()
