"""Fetches CC0 scans from Poly Haven and packs them for the game.
  python3 fetch.py tex|height|hdri|models
Each surface becomes t_<name>.webp (albedo), n_<name>.webp (normal xy, roughness) and h_<name>.webp (height for parallax mapping)."""
import io, json, os, sys, struct, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from pack import SRC, OUT

CACHE = f'{SRC}/ph'; os.makedirs(CACHE, exist_ok=True)

TEX = {
    'sand': 'dense_sand', 'desert': 'dry_ground_rocks', 'grass': 'leafy_grass', 'forest': 'forrest_ground_01', 'rock': 'rock_face_03',
    'snow': 'snow_01', 'ash': 'burned_ground_01', 'mud': 'brown_mud_02', 'dirt': 'park_dirt',
    'parquet': 'herringbone_parquet', 'planks': 'wooden_floor_02', 'walnut': 'dark_wood', 'panel': 'wooden_panels',
    'marble': 'floor_tiles_08', 'mosaic': 'old_mosaic_floor',
    'castle': 'castle_brick_01', 'blocks': 'medieval_blocks_03', 'flag': 'large_grey_tiles', 'cobble': 'cobblestone_floor_04',
    'sandstone': 'sandstone_blocks_08', 'plaster': 'white_plaster_02', 'grime': 'worn_plaster_wall', 'brick': 'dark_brick_wall',
    'concrete': 'concrete_floor_02', 'asphalt': 'asphalt_04', 'metal': 'metal_plate_02', 'rust': 'rusty_metal_02', 'corrugated': 'worn_corrugated_iron',
    'timber': 'weathered_planks', 'bark': 'bark_brown_02', 'slate': 'roof_slates_03', 'velvet': 'velour_velvet', 'chalk': 'cliff_side',
    'paving': 'mixed_stone_tiles', 'tiles': 'floor_tiles_06',
    'oak': 'oak_wood_planks', 'jacquard': 'quatrefoil_jacquard_fabric', 'slatefloor': 'slate_floor_02', 'clayroof': 'clay_roof_tiles_02', 'wild': 'rocky_terrain_02', 'whitewall': 'white_sandstone_blocks_02',
}
# mean colour (sRGB) and contrast wanted for scans that are graded on import
GRADE = {
    'grass': ((98, 110, 60), 0.9), 'wild': ((84, 98, 56), 1.0), 'forest': ((92, 88, 60), 1.0), 'sand': ((190, 160, 120), 1.3), 'snow': ((222, 227, 236), 0.35),
    'marble': ((206, 200, 190), 1.1), 'plaster': ((208, 202, 192), 0.4), 'sandstone': ((190, 172, 146), 1.1), 'metal': ((128, 132, 138), 0.7), 'paving': ((150, 146, 140), 0.9),
    'panel': ((112, 74, 52), 1.1), 'castle': ((124, 120, 116), 0.8), 'flag': ((124, 118, 110), 1.0), 'chalk': ((176, 160, 138), 0.9), 'concrete': ((136, 134, 130), 0.6),
    'walnut': ((84, 56, 40), 0.9), 'oak': ((176, 140, 100), 1.0), 'parquet': ((140, 100, 68), 0.9), 'planks': ((160, 122, 88), 0.8), 'jacquard': ((120, 22, 30), 1.2),
    'whitewall': ((200, 194, 184), 1.0), 'slatefloor': ((92, 84, 82), 1.0), 'ash': ((70, 68, 70), 1.0), 'velvet': ((150, 30, 40), 0.6), 'asphalt': ((78, 78, 80), 1.0),
    'mosaic': ((130, 118, 100), 1.0), 'mud': ((84, 74, 64), 1.0), 'dirt': ((130, 108, 80), 1.0), 'brick': ((120, 84, 70), 0.9), 'grime': ((150, 140, 126), 0.9),
}


def grade(alb, mean, contrast):
    m = alb.reshape(-1, 3).mean(0); mean = np.array(mean, float)
    lum = alb @ [0.3, 0.59, 0.11]; rel = (lum / max(lum.mean(), 1) - 1)[..., None]
    chroma = (alb / np.maximum(m, 1) - 1) - rel
    return mean * (1 + rel * contrast + chroma * 0.5)


HDRI = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'dusk': 'belfast_sunset_puresky', 'grey': 'kloofendal_overcast_puresky',
        'night': 'qwantani_moon_noon_puresky', 'hall': 'ballroom', 'room': 'cayley_interior', 'city': 'modern_buildings_night', 'studio': 'studio_small_09'}
MODELS = ['boulder_01', 'namaqualand_boulder_02', 'rock_moss_set_01', 'Sofa_01', 'ArmChair_01', 'GothicCabinet_01', 'WoodenTable_01', 'dining_chair_02',
          'round_wooden_table_01', 'Chandelier_01', 'marble_bust_01', 'cannon_01', 'brass_goblets', 'wine_barrel_01', 'wooden_crate_01', 'Barrel_01',
          'street_lamp_01', 'potted_plant_02', 'potted_plant_04', 'brass_vase_01', 'ornate_mirror_01', 'fancy_picture_frame_01', 'wooden_bookshelf_worn',
          'old_bed_frame', 'treasure_chest', 'kite_shield', 'antique_estoc', 'bolt_action_rifle_7_62', 'gothic_statue', 'horse_statue_01', 'ClassicConsole_01',
          'wooden_lantern_01', 'dead_tree_trunk', 'shrub_02', 'fern_02', 'trashbag', 'metal_trash_can', 'CoffeeTable_01', 'mid_century_lounge_chair',
          'sofa_03', 'chinese_screen_panels', 'large_castle_door', 'stone_fire_pit', 'wheelchair_01', 'vintage_day_bed', 'brass_candleholders', 'painted_wooden_bench',
          'tree_stump_01', 'Lantern_01', 'bar_chair_round_01', 'modern_coffee_table_01', 'ceramic_vase_01', 'wicker_basket_01', 'chess_set']


def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        for i in range(4):
            try:
                d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'pog-asset-build'}), timeout=120).read(); break
            except Exception:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p


def files(a): return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{a}.json')))


def one_tex(item):
    name, a = item; f = files(a)
    def img(k, size):
        e = f[k]['1k']; e = e.get('jpg') or e.get('png')
        return Image.open(get(e['url'], f'{a}_{k}.jpg')).convert('RGB').resize((size, size), Image.LANCZOS)
    dk = 'Diffuse' if 'Diffuse' in f else [k for k in f if k.lower().startswith(('diff', 'col'))][0]
    alb = np.asarray(img(dk, 640), float)
    nor = np.asarray(img('nor_gl', 384), float)
    nor = (nor - np.median(nor.reshape(-1, 3), 0) + 127.5).clip(0, 255)  # some scans carry a tilt
    if 'arm' in f:
        arm = np.asarray(img('arm', 640), float)
        alb = alb * (0.55 + 0.45 * arm[..., :1] / 255)
        rough = np.asarray(Image.fromarray(arm[..., 1].astype(np.uint8)).resize((384, 384)), float)
    else:
        rough = np.asarray(img('Rough', 384), float)[..., 0]
    if name in GRADE: alb = grade(alb, *GRADE[name])
    Image.fromarray(alb.clip(0, 255).astype(np.uint8)).save(f'{OUT}/t_{name}.webp', quality=78)
    Image.fromarray(np.dstack([nor[..., 0], nor[..., 1], rough]).astype(np.uint8)).save(f'{OUT}/n_{name}.webp', quality=80)
    return name


# How each scan's relief is prepared: 'laid' keeps joints and holds faces level, 'built' is masonry and roofing.
LAID = {'parquet', 'tiles', 'marble', 'flag', 'panel', 'metal', 'oak', 'planks', 'timber', 'mosaic', 'paving', 'slatefloor', 'grime', 'concrete', 'plaster', 'walnut', 'rust', 'asphalt'}
BUILT = {'brick', 'castle', 'blocks', 'sandstone', 'whitewall', 'cobble', 'slate', 'clayroof', 'corrugated'}
FROM_NORMALS = {'grime', 'tiles', 'parquet', 'flag', 'marble', 'sandstone', 'blocks'}


def relief_from_normals(n):
    """Frankot-Chellappa: the height field that best explains a tangent-space normal map."""
    n = n / 127.5 - 1
    z = np.maximum(n[..., 2], 0.25); gx, gy = -n[..., 0] / z, n[..., 1] / z
    wx, wy = np.meshgrid(np.fft.fftfreq(n.shape[1]) * 2 * np.pi, np.fft.fftfreq(n.shape[0]) * 2 * np.pi)
    den = wx ** 2 + wy ** 2 + 2e-4
    F = (-1j * wx * np.fft.fft2(gx) - 1j * wy * np.fft.fft2(gy)) / den; F[0, 0] = 0
    return np.real(np.fft.ifft2(F))


def one_height(item):
    """Scanned displacement, levelled and stretched to the full range."""
    from scipy import ndimage
    name, a = item; e = files(a)['Displacement']['1k']; ext = 'png' if 'png' in e else 'jpg'
    h = np.asarray(Image.open(get(e[ext]['url'], f'{a}_disp.{ext}')), float)
    if h.ndim == 3: h = h[..., 0]
    small = lambda x: np.asarray(Image.fromarray(x.astype(np.float32), 'F').resize((256, 256), Image.BOX), float)
    if np.ptp(h) == 0 or name in FROM_NORMALS:
        n = np.asarray(Image.open(get(files(a)['nor_gl']['1k']['jpg']['url'], f'{a}_nor_gl.jpg')).convert('RGB').resize((512, 512), Image.LANCZOS), float)
        h = relief_from_normals(n)
    h = small(h)
    # drop slow swells so the relief is even across repeats
    if name in LAID: h = h - ndimage.gaussian_filter(h, 14, mode='wrap')
    elif name in BUILT: h = h - 0.85 * ndimage.gaussian_filter(h, 28, mode='wrap')
    else: h = h - 0.7 * ndimage.gaussian_filter(h, 40, mode='wrap')
    h = ndimage.gaussian_filter(h, 0.6, mode='wrap')
    lo, hi = np.percentile(h, [1.0, 99.0] if name not in LAID else [0.7, 97.0])
    h = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    # faces of laid and built work sit near the top, so that what stands on them stays grounded
    want = 0.82 if name in LAID else 0.7 if name in BUILT else 0.55
    g = np.clip(np.log(want) / np.log(np.clip(np.median(h), 0.05, 0.95)), 0.35, 2.0)
    h = h ** g
    Image.fromarray((h * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/h_{name}.webp', quality=85)
    return name


def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); d = np.frombuffer(b, np.uint8, offset=j + 1)
    out = np.zeros((h, 4, w), np.uint8); k = 0
    for y in range(h):
        k += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[k]); k += 1
                if n > 128: n -= 128; out[y, c, x:x + n] = d[k]; k += 1
                else: out[y, c, x:x + n] = d[k:k + n]; k += n
                x += n
    e = out[:, 3].astype(float)
    return out[:, :3].transpose(0, 2, 1) * np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)[..., None]


def one_hdri(item):
    """Environment light as a small log-encoded equirect: v = (log2(c)+10)/16."""
    from scipy import ndimage
    name, a = item
    img = read_hdr(get(files(a)['hdri']['1k']['hdr']['url'], f'{a}.hdr'))
    img = np.minimum(img, 60)
    img = img.reshape(128, 4, 256, 4, 3).mean((1, 3))
    lum = (img @ [0.2126, 0.7152, 0.0722])
    img = img * (0.5 / lum[:80].mean())
    enc = np.clip((np.log2(np.maximum(img, 1e-4)) + 10) / 16, 0, 1)
    Image.fromarray((enc * 255).astype(np.uint8)).save(f'{OUT}/env_{name}.webp', quality=90)
    return name


def one_model(a):
    g = files(a)['gltf']['1k']['gltf']
    p = get(g['url'], f'm/{a}/{a}.gltf')
    for rel, e in g.get('include', {}).items(): get(e['url'], f'm/{a}/{rel}')
    return a


if __name__ == '__main__':
    what = sys.argv[1:] or ['tex', 'height', 'hdri', 'models']
    with ThreadPoolExecutor(8) as ex:
        if 'tex' in what: print(list(ex.map(one_tex, TEX.items())))
        if what[0] == 'one': print(list(ex.map(one_tex, [(k, TEX[k]) for k in what[1:]])))
        if 'height' in what: print(list(ex.map(one_height, TEX.items())))
        if 'hdri' in what: print(list(ex.map(one_hdri, HDRI.items())))
        if 'models' in what: print(list(ex.map(one_model, MODELS)))
