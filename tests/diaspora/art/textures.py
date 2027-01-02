# Fetches CC0 scanned materials and skies from Poly Haven and packs them for the game.
#   python3 tests/diaspora/art/textures.py <cache dir>
# Materials: <name>.webp colour (occlusion folded in), <name>_n.webp = normal x, normal y, roughness,
# <name>_h.webp = height for parallax occlusion mapping (white is high).
# Skies: <name>.webp holds sqrt(radiance / range) of the upper hemisphere; js/gfx/baked.js keeps sun and horizon data.
import sys, os, json, urllib.request, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/diaspora')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dsrc'

TEX = {
    'grass': ('leafy_grass', 1024), 'dry': ('withered_grass', 512), 'forest': ('forest_leaves_04', 1024), 'soil': ('forest_ground_04', 512),
    'meadow': ('aerial_grass_rock', 1024), 'cragface': ('aerial_rocks_02', 1024), 'ash': ('burned_ground_01', 512),
    'regolith': ('moon_01', 1024), 'dust': ('moon_dusted_01', 512), 'sand': ('red_sand', 1024), 'dune': ('aerial_sand', 1024),
    'cracked': ('mud_cracked_dry_03', 512), 'gravel': ('dry_ground_rocks', 512),
    'rock': ('rock_face_03', 1024), 'cliff': ('cliff_side', 1024), 'basalt': ('dark_rock', 512), 'moss': ('mossy_rock', 512), 'quartz': ('marble_rock_01', 512),
    'bark': ('jolcham_oak_bark_01', 512), 'palm': ('palm_bark', 512),
    'marble': ('marble_01', 512), 'tiles': ('large_floor_tiles_02', 512), 'pale': ('white_sandstone_blocks_02', 512), 'flag': ('monastery_stone_floor', 512),
    'plaster': ('white_plaster_02', 512), 'concrete': ('concrete_wall_008', 512), 'floor': ('smooth_concrete_floor', 512), 'debris': ('concrete_debris', 512),
    'metal': ('metal_plate', 512), 'plate': ('metal_plate_02', 512), 'rust': ('rust_coarse_01', 512),
    'wood': ('wood_table_worn', 512), 'planks': ('weathered_brown_planks', 512), 'boards': ('wood_floor', 512), 'timber': ('rough_wood', 512),
    'cloth': ('rough_linen', 512), 'roof': ('clay_roof_tiles_02', 512),
    # atlases of the scanned boulders imported by scans.py
    'scanA': ('mod:rock_moss_set_01', 1024), 'scanB': ('mod:boulder_01', 512), 'scanC': ('mod:namaqualand_boulder_04', 512), 'scanD': ('mod:moon_rock_01', 512),
}
GAIN = {'metal': 1.6, 'cloth': 1.2}
SAT = {'cloth': .15, 'cliff': .4, 'rock': .5, 'pale': .5, 'plaster': .2, 'concrete': .3, 'floor': .3, 'cragface': .15, 'meadow': .8, 'scanA': .8, 'scanB': .3, 'scanC': .5, 'scanD': .1,
       'wood': .8, 'metal': .3, 'plate': .3, 'regolith': .05, 'dust': .05, 'dune': .3, 'quartz': .2, 'tiles': .3, 'marble': .3, 'gravel': .6, 'cracked': .5, 'bark': .8}
# name: (source, exposure target for mean sky luminance)
SKY = {
    'day': ('kloofendal_48d_partly_cloudy_puresky', 0.55), 'golden': ('kloppenheim_06_puresky', 0.42), 'sunset': ('belfast_sunset_puresky', 0.32),
    'dawn': ('qwantani_dawn_puresky', 0.32), 'overcast': ('kloofendal_overcast_puresky', 0.5), 'storm': ('overcast_soil_puresky', 0.3),
    'night': ('kloppenheim_02_puresky', 0.05), 'mist': ('kloofendal_28d_misty_puresky', 0.55),
}
ROOM = {'hall': 'small_cathedral', 'hearth': 'warm_bar', 'works': 'industrial_workshop_foundry', 'studio': 'studio_small_09', 'neon': 'neon_photostudio'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'diaspora-build/1.0'})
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
    name, (src, size) = item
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
    ns = 512 if size >= 1024 else 256 if name in ('wood', 'plaster', 'cloth', 'concrete', 'marble', 'roof', 'palm') else 384
    N = np.asarray(n.resize((ns, ns), Image.LANCZOS), np.float32)
    R = np.asarray(arm.resize((ns, ns), Image.LANCZOS), np.float32)
    P = np.stack([N[..., 0], N[..., 1], R[..., 1]], -1).astype(np.uint8)
    Image.fromarray(P).save(out + '_n.webp', quality=78, method=6)
    mean = [round(float(v), 3) for v in D.reshape(-1, 3).mean(0) ** 2.2]
    return name, mean


def height(item):
    """Relief for parallax occlusion mapping, from the scan's displacement map where there is one."""
    from scipy import ndimage
    name, (src, size) = item
    S = 256 if size < 1024 else 384
    load = lambda p: np.asarray(Image.open(p).convert('L').resize((S, S), Image.LANCZOS), np.float32) / 255
    if src.startswith('mod:'):
        a = src[4:]; base = f'https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/{a}/{a}_'
        try: h = load(get(base + 'disp_1k.jpg', f'{CACHE}/mod/{a}/textures/{a}_disp_1k.jpg'))
        except Exception: h = load(f'{CACHE}/mod/{a}/textures/{a}_diff_1k.jpg')
        mode = 'nearest'
    else:
        f = files(src); k = 'Displacement' if 'Displacement' in f else 'Diffuse'
        h = load(get(f[k]['1k']['jpg']['url'], f'{CACHE}/tex/{src}_{k}.jpg')); mode = 'wrap'
    # keep the relief that reads at arm's length and drop the broad swell
    h = h - ndimage.gaussian_filter(h, S / 10, mode=mode) * .7
    h = ndimage.gaussian_filter(h, .8, mode=mode)
    lo, hi = np.percentile(h, [1, 99.5]); h = ((h - lo) / max(hi - lo, 1e-3)).clip(0, 1)
    Image.fromarray((h * 255).astype(np.uint8)).save(f'{GAME}/assets/tex/{name}_h.webp', quality=80, method=6)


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


def scan(a):
    g = files(a)['gltf']['1k']['gltf']
    for rel, inc in g.get('include', {}).items(): get(inc['url'], f'{CACHE}/mod/{a}/{rel}')
    get(g['url'], f'{CACHE}/mod/{a}/{a}.gltf')


def planets():
    """Public-domain NASA maps of Earth, already prepared for another game in this repository."""
    import shutil
    for n in ('earth', 'earthclouds'):
        shutil.copyfile(os.path.join(HERE, f'../../../games/wrinkle-in-time/assets/tex/{n}.webp'), f'{GAME}/assets/tex/{n}.webp')


def weave():
    """Detail for garments: r wool, g leather, b fur."""
    from scipy import ndimage
    def ch(src, crop):
        get(files(src)['Diffuse']['1k']['jpg']['url'], f'{CACHE}/tex/{src}_Diffuse.jpg')
        a = np.asarray(Image.open(f'{CACHE}/tex/{src}_Diffuse.jpg').convert('L'), np.float32) / 255
        a = a[:crop, :crop]; a = a - ndimage.gaussian_filter(a, 24, mode='wrap')
        return np.asarray(Image.fromarray(((a / (a.std() * 5) + .5).clip(0, 1) * 255).astype(np.uint8)).resize((256, 256), Image.LANCZOS))
    r = np.random.default_rng(4).standard_normal((256, 256))
    fur = ndimage.gaussian_filter(r, (7, .9), mode='wrap') + .04 * ndimage.gaussian_filter(r, 3, mode='wrap')
    fur = ((fur / (fur.std() * 4.5) + .5).clip(0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.stack([ch('poly_wool_herringbone', 384), ch('leather_white', 512), fur], -1)).save(f'{GAME}/assets/tex/weave.webp', quality=85)


if __name__ == '__main__':
    os.makedirs(f'{GAME}/assets/tex', exist_ok=True); os.makedirs(f'{GAME}/assets/sky', exist_ok=True)
    if sys.argv[2:] == ['--height']:
        with ThreadPoolExecutor(8) as ex: list(ex.map(height, TEX.items()))
        sys.exit()
    if len(sys.argv) > 2:  # refresh only the named materials
        src = open(f'{GAME}/js/gfx/baked.js').read().split('\n')
        means = json.loads(src[2][len('export const ALBEDO = '):-1])
        with ThreadPoolExecutor(6) as ex: means.update(ex.map(tex, [(n, TEX[n]) for n in sys.argv[2:]]))
        src[2] = 'export const ALBEDO = ' + json.dumps(means) + ';'
        open(f'{GAME}/js/gfx/baked.js', 'w').write('\n'.join(src)); sys.exit()
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(scan, [v[0][4:] for v in TEX.values() if v[0].startswith('mod:')]))
        means = dict(ex.map(tex, TEX.items())); list(ex.map(height, TEX.items()))
    weave(); planets()
    with ThreadPoolExecutor(4) as ex:
        skies = dict(ex.map(sky, SKY.items())); skies.update(ex.map(room, ROOM.items()))
    with open(f'{GAME}/js/gfx/baked.js', 'w') as o:
        o.write('// Generated by tests/diaspora/art/textures.py\n')
        o.write('export const SKIES = ' + json.dumps(skies) + ';\n')
        o.write('export const ALBEDO = ' + json.dumps(means) + ';\n')
    print(json.dumps(skies))
