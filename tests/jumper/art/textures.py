# Fetches CC0 scanned materials and skies from Poly Haven and packs them for the game.
#   python3 tests/jumper/art/textures.py <cache dir>
# Materials: <name>.webp colour (occlusion folded in), <name>_n.webp = normal x, normal y, roughness.
# Skies: <name>.webp holds sqrt(radiance / range) of the upper hemisphere; js/gfx/baked.js keeps sun and horizon data.
import sys, os, json, urllib.request, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/jumper')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/jumper-src'

# name: (source, size, metres per repeat)
TEX = {
    'asphalt': ('asphalt_02', 1024, 3), 'paving': ('concrete_pavement', 512, 2.5), 'brick': ('red_brick_03', 1024, 2), 'brick2': ('factory_brick', 512, 2.5),
    'stone': ('white_sandstone_blocks_02', 512, 3), 'sandstone': ('sandstone_blocks_05', 512, 3.5), 'stucco': ('white_stucco', 512, 2.5),
    'plaster': ('painted_plaster_wall', 512, 2.5), 'paper': ('decrepit_wallpaper', 512, 2), 'peel': ('peeling_painted_wall', 512, 2.5),
    'siding': ('white_planks_clean', 512, 2), 'floor': ('wood_floor', 1024, 2.5), 'boards': ('wood_floor_worn', 512, 2.5), 'parquet': ('herringbone_parquet', 512, 3),
    'lino': ('linoleum_brown', 512, 2), 'tile': ('floor_tiles_06', 512, 2.5), 'walltile': ('long_white_tiles', 512, 1.5), 'terrazzo': ('terrazzo_tiles', 512, 3),
    'marble': ('marble_01', 512, 2.5), 'carpet': ('dirty_carpet', 512, 1.5), 'ceiling': ('ceiling_interior', 512, 2.4),
    'wood': ('walnut_veneer', 512, 1.2), 'oak': ('oak_veneer_01', 512, 1.2), 'panel': ('dark_paneled_wood', 512, 2.4), 'ply': ('plywood', 512, 1.5),
    'planks': ('weathered_planks', 512, 2), 'deck': ('wood_floor_deck', 512, 2), 'raw': ('raw_plank_wall', 512, 2),
    'cloth': ('rough_linen', 512, .6), 'wool': ('poly_wool_herringbone', 512, .6), 'velvet': ('velour_velvet', 512, .8), 'leather': ('leather_white', 512, .8),
    'rug': ('wool_boucle', 512, 1.2), 'roof': ('grey_roof_01', 512, 3), 'clay': ('clay_roof_tiles_02', 512, 2.5),
    'metal': ('metal_plate', 512, 2), 'iron': ('corrugated_iron', 512, 2.5), 'shutter': ('painted_metal_shutter', 512, 2.5),
    'concrete': ('concrete_wall_008', 512, 3.5), 'slab': ('concrete_floor_worn_001', 512, 4), 'tarmac': ('hangar_concrete_floor', 1024, 6), 'block': ('concrete_block_wall', 512, 2.5),
    'cliff': ('cliff_side', 1024, 10), 'rock': ('rock_face_03', 1024, 5), 'crag': ('aerial_ground_rock', 1024, 50), 'strata': ('sandstone_cracks', 1024, 6),
    'desert': ('dry_ground_rocks', 1024, 4), 'gravel': ('gravelly_sand', 512, 3.5), 'badland': ('dirt_aerial_02', 1024, 50),
    'sand': ('sand_01', 512, 4), 'grass': ('leafy_grass', 1024, 3), 'lawn': ('grass_path_3', 512, 3), 'stubble': ('withered_grass', 512, 3.5),
    'meadow': ('aerial_grass_rock', 512, 40), 'dirt': ('forest_ground_04', 512, 3), 'bark': ('bark_brown_02', 512, 2), 'palm': ('palm_tree_bark', 512, 1.5),
    'rubble': ('rustic_stone_wall', 512, 3), 'cobble': ('cobblestone_floor_08', 512, 2.5), 'snow': ('snow_02', 512, 4),
}
GAIN = {'wool': 1.5, 'carpet': 1.6, 'metal': 1.5, 'rug': 1.3, 'velvet': 1.6, 'cloth': 1.4}
SAT = {'wool': .1, 'cloth': .1, 'velvet': .1, 'leather': .2, 'carpet': .2, 'plaster': .2, 'stucco': .2, 'siding': .2, 'concrete': .4, 'metal': .4, 'stone': .6,
       'rug': .8, 'crag': .8, 'sand': .6, 'tile': .5, 'roof': .5, 'shutter': .3, 'ceiling': .3, 'marble': .5, 'terrazzo': .6, 'iron': .5}
# name: (source, exposure target for mean sky luminance)
SKY = {
    'day': ('kloofendal_48d_partly_cloudy_puresky', 0.55), 'clear': ('qwantani_afternoon_puresky', 0.5),
    'overcast': ('kloofendal_overcast_puresky', 0.5), 'storm': ('snow_field_puresky', 0.38), 'golden': ('kloppenheim_06_puresky', 0.42),
    'dawn': ('qwantani_dawn_puresky', 0.32), 'dusk': ('qwantani_dusk_2_puresky', 0.2), 'night': ('kloppenheim_02_puresky', 0.05),
}
ROOM = {'home': 'lebombo', 'hall': 'newman_lobby', 'works': 'hospital_room', 'city': 'modern_buildings_night'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'jumper-build/1.0'})
    for i in range(4):
        try:
            data = urllib.request.urlopen(req, timeout=120).read(); break
        except Exception:
            if i == 3: raise
    if not path: return json.loads(data)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(data)
    return path


def files(a): return get(f'https://api.polyhaven.com/files/{a}')


def acg(src):
    import zipfile, io
    d = f'{CACHE}/tex/{src}'
    if not os.path.isdir(d):
        z = get(f'https://ambientcg.com/get?file={src}_1K-JPG.zip', d + '.zip'); zipfile.ZipFile(z).extractall(d)
    keys = {'Diffuse': 'Color', 'nor_gl': 'NormalGL', 'Rough': 'Roughness', 'AO': 'AmbientOcclusion'}
    def m(k):
        p = f'{d}/{src}_1K-JPG_{keys.get(k, k)}.jpg'
        return Image.open(p).convert('RGB') if os.path.exists(p) else None
    return m


def tex(item):
    name, (src, size, _) = item
    f = {} if ':' in src else files(src)
    def m(k):
        if src.startswith('acg:'): return acg(src[4:])(k)
        if src.startswith('mod:'):
            a = src[4:]; key = {'Diffuse': 'diff', 'nor_gl': 'nor_gl', 'arm': 'arm'}[k]
            return Image.open(get(f'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/{a}/{a}_{key}_1k.jpg', f'{CACHE}/mod/{a}/textures/{a}_{key}_1k.jpg')).convert('RGB')
        if k not in f: return None
        return Image.open(get(f[k]['1k']['jpg']['url'], f'{CACHE}/tex/{src}_{k}.jpg')).convert('RGB')
    d, n, arm = m('Diffuse'), m('nor_gl'), m('arm')
    if arm is None:
        r = m('Rough') or Image.new('RGB', d.size, (200, 200, 200)); ao = m('AO') or Image.new('RGB', d.size, (255, 255, 255))
        arm = Image.merge('RGB', (ao.split()[0], r.split()[0], r.split()[0]))
    D = np.asarray(d.resize((size, size), Image.LANCZOS), np.float32) / 255
    A = np.asarray(arm.resize((size, size), Image.LANCZOS), np.float32) / 255
    D = D * (0.45 + 0.55 * A[..., :1])
    g = D.mean(-1, keepdims=True); D = (g + (D - g) * SAT.get(name, 1.0)) * GAIN.get(name, 1.0)
    out = f'{GAME}/assets/tex/{name}'
    Image.fromarray((D.clip(0, 1) * 255).astype(np.uint8)).save(out + '.webp', quality=78, method=6)
    ns = 512 if size >= 1024 else 256 if name in ('wood', 'oak', 'plaster', 'leather', 'wool', 'cloth', 'velvet', 'carpet', 'concrete', 'stucco', 'ceiling', 'rug', 'ply') else 384
    N = np.asarray(n.resize((ns, ns), Image.LANCZOS), np.float32)
    R = np.asarray(arm.resize((ns, ns), Image.LANCZOS), np.float32)
    P = np.stack([N[..., 0], N[..., 1], R[..., 1]], -1).astype(np.uint8)
    Image.fromarray(P).save(out + '_n.webp', quality=78, method=6)
    mean = [round(float(v), 3) for v in D.reshape(-1, 3).mean(0) ** 2.2]
    return name, mean


def read_hdr(path):
    b = open(path, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w)
    buf = memoryview(b); p = j + 1
    img = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = buf[p]; p += 1
                if n > 128: n -= 128; row += bytes([buf[p]]) * n; p += 1
                else: row += buf[p:p + n]; p += n
                x += n
            img[y, c] = np.frombuffer(row, np.uint8)
    e = img[:, 3].astype(np.float32)
    s = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(np.int32)), 0)
    return np.stack([img[:, c] * s for c in range(3)], -1).astype(np.float32)


def lum(a): return a[..., 0] * .2126 + a[..., 1] * .7152 + a[..., 2] * .0722


def encode(a, rng, path, q=80):
    e = np.sqrt(np.clip(a / rng, 0, 1))
    e = e * 255 + np.random.default_rng(1).uniform(-.5, .5, e.shape)
    Image.fromarray(e.clip(0, 255).astype(np.uint8)).save(path, quality=q, method=6)


def sky(item):
    name, (src, target) = item
    f = files(src)
    a = read_hdr(get(f['hdri']['2k']['hdr']['url'], f'{CACHE}/sky/{src}.hdr'))
    H, W, _ = a.shape
    up = a[:H // 2]
    L = lum(up)
    # brightest region
    small = L.reshape(H // 16, 8, W // 8, 8).mean((1, 3))
    y, x = np.unravel_index(np.argmax(small), small.shape)
    th = (y + .5) / (H // 8) * math.pi; ph = (x + .5) / (W // 8) * 2 * math.pi
    med = np.median(L)
    k = target / np.minimum(L, med * 20).mean()
    up = up * k
    rng = target * 10
    L2 = lum(up)
    yy, xx = np.mgrid[0:H // 2, 0:W]
    dx = np.minimum(abs(xx - x * 8), W - abs(xx - x * 8)); near = (dx ** 2 + (yy - y * 8) ** 2) < (W * .03) ** 2
    sun = up[near & (L2 > np.percentile(L2[near], 70))].mean(0)
    strength = float(lum(sun) / target)
    sun = [round(float(v), 3) for v in sun / sun.max()]
    cap = np.minimum(1, rng / np.maximum(L2, 1e-6))[..., None]
    up = up * cap
    # roll so the sun sits at u = 0.5
    up = np.roll(up, W // 2 - x * 8, axis=1)
    hor = up[int(H * .47):].reshape(-1, 3).mean(0); zen = up[:H // 8].reshape(-1, 3).mean(0)
    encode(up, rng, f'{GAME}/assets/sky/{name}.webp', 90)
    return name, {'range': rng, 'el': round(math.pi / 2 - th, 3), 'sun': sun, 'pow': round(strength, 1),
                  'hor': [round(float(v), 3) for v in hor], 'zen': [round(float(v), 3) for v in zen]}


def room(item):
    name, src = item
    f = files(src)
    a = read_hdr(get(f['hdri']['1k']['hdr']['url'], f'{CACHE}/sky/{src}.hdr'))
    a = a.reshape(128, 4, 256, 4, 3).mean((1, 3))
    L = lum(a); a = a * (0.3 / np.minimum(L, np.median(L) * 20).mean())
    encode(a, 6.0, f'{GAME}/assets/sky/{name}.webp', 75)
    return name, {'range': 6.0, 'room': 1}


def weave():
    """Detail for garments: r wool, g leather, b fur."""
    from scipy import ndimage
    def ch(src, crop):
        a = np.asarray(Image.open(f'{CACHE}/tex/{src}_Diffuse.jpg').convert('L'), np.float32) / 255
        a = a[:crop, :crop]; a = a - ndimage.gaussian_filter(a, 24, mode='wrap')
        return np.asarray(Image.fromarray(((a / (a.std() * 5) + .5).clip(0, 1) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS))
    r = np.random.default_rng(4).standard_normal((256, 256))
    fur = ndimage.gaussian_filter(r, (7, .9), mode='wrap') + .04 * ndimage.gaussian_filter(r, 3, mode='wrap')
    fur = ((fur / (fur.std() * 4.5) + .5).clip(0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.stack([ch('poly_wool_herringbone', 384), ch('leather_white', 512), fur], -1)).save(f'{GAME}/assets/tex/weave.webp', quality=85)


if __name__ == '__main__':
    os.makedirs(f'{GAME}/assets/tex', exist_ok=True); os.makedirs(f'{GAME}/assets/sky', exist_ok=True)
    if len(sys.argv) > 2:  # refresh only the named materials
        src = open(f'{GAME}/js/gfx/baked.js').read().split('\n')
        means = json.loads(src[2][len('export const ALBEDO = '):-1])
        with ThreadPoolExecutor(6) as ex: means.update(ex.map(tex, [(n, TEX[n]) for n in sys.argv[2:]]))
        src[2] = 'export const ALBEDO = ' + json.dumps(means) + ';'
        open(f'{GAME}/js/gfx/baked.js', 'w').write('\n'.join(src)); sys.exit()
    with ThreadPoolExecutor(8) as ex:
        means = dict(ex.map(tex, TEX.items()))
    if os.path.exists(os.path.join(HERE, 'atlases.json')): means.update(json.load(open(os.path.join(HERE, 'atlases.json'))))
    weave()
    with ThreadPoolExecutor(4) as ex:
        skies = dict(ex.map(sky, SKY.items())); skies.update(ex.map(room, ROOM.items()))
    with open(f'{GAME}/js/gfx/baked.js', 'w') as o:
        o.write('// Generated by tests/jumper/art/textures.py\n')
        o.write('export const SKIES = ' + json.dumps(skies) + ';\n')
        o.write('export const ALBEDO = ' + json.dumps(means) + ';\n')
        o.write('export const TILES = ' + json.dumps({k: v[2] for k, v in TEX.items()}) + ';\n')
    json.dump({k: v[2] for k, v in TEX.items()}, open(os.path.join(HERE, 'tiles.json'), 'w'))
    print(json.dumps(skies))
