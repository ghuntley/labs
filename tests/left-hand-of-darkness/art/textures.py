# Fetches CC0 scanned materials and skies from Poly Haven and packs them for the game.
#   python3 tests/left-hand-of-darkness/art/textures.py <cache dir>
# Materials: <name>.webp colour (occlusion folded in), <name>_n.webp = normal x, normal y, roughness,
# <name>_h.webp = height for parallax occlusion mapping (`textures.py <cache> heights` refreshes only those).
# Skies: <name>.webp holds sqrt(radiance / range) of the upper hemisphere; js/gfx/baked.js keeps sun and horizon data.
import sys, os, json, urllib.request, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/left-hand-of-darkness')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/lhd-src'

TEX = {
    'snow': ('snow_02', 1024), 'drift': ('acg:Snow010A', 1024), 'trodden': ('snow_floor', 512), 'ice': ('acg:Ice003', 1024),
    'basalt': ('dark_rock', 1024), 'rock': ('rock_face_04', 1024), 'cliff': ('cliff_side', 1024), 'scree': ('rocks_ground_02', 512),
    'mud': ('brown_mud_rocks_01', 512), 'forest': ('forest_ground_04', 512), 'grass': ('grass_ground', 512), 'stubble': ('withered_grass', 512),
    'castle': ('rock_wall_08', 1024), 'red': ('castle_brick_02_red', 1024), 'rubble': ('rustic_stone_wall', 512), 'pale': ('white_sandstone_blocks_02', 1024),
    'ashlar': ('stone_block_wall', 512), 'cobble': ('cobblestone_floor_04', 1024), 'flag': ('monastery_stone_floor', 512), 'paving': ('red_sandstone_pavement', 512),
    'slate': ('roof_slates_02', 512), 'planks': ('medieval_wood', 512), 'timber': ('rough_wood', 512), 'boards': ('old_wood_floor', 512),
    'panel': ('wooden_panels', 512), 'wood': ('wood_table_worn', 512), 'bark': ('pine_bark', 512), 'chips': ('wood_chips', 512),
    'wool': ('poly_wool_herringbone', 512), 'fleece': ('knitted_fleece', 512), 'leather': ('leather_white', 512), 'brocade': ('quatrefoil_jacquard_fabric', 512),
    'carpet': ('dirty_carpet', 512), 'concrete': ('concrete_wall_008', 512), 'ribbed': ('ribbed_concrete_wall', 512), 'metal': ('metal_plate', 512),
    'iron': ('corrugated_iron', 512), 'plaster': ('white_plaster_02', 512), 'floor': ('concrete_floor_worn_001', 512), 'raw': ('raw_plank_wall', 512),
    'firn': ('snow_field_aerial', 1024), 'needles': ('forest_leaves_02', 1024), 'cragface': ('aerial_rocks_02', 1024), 'meadow': ('aerial_grass_rock', 1024),
    # atlases of the scanned boulders imported by scans.py
    'scanA': ('mod:rock_moss_set_01', 1024), 'scanB': ('mod:boulder_01', 512), 'scanC': ('mod:namaqualand_boulder_04', 512),
}
GAIN = {'wool': 1.6, 'fleece': 1.5, 'brocade': 1.3, 'carpet': 1.6, 'ashlar': 1.8, 'leather': 1.25, 'metal': 1.6}
SAT = {'cliff': .35, 'rock': .4, 'scree': .4, 'wool': .1, 'fleece': .1, 'brocade': .15, 'leather': .2, 'carpet': .3, 'pale': .6, 'ice': .5, 'rubble': .6, 'ashlar': .5, 'plaster': .3, 'concrete': .4, 'ribbed': .4, 'firn': .3, 'needles': .7, 'cragface': .15, 'meadow': .7, 'scanA': .3, 'scanB': .3, 'scanC': .15, 'wood': .7, 'panel': .55, 'metal': .35, 'cobble': .6, 'red': .8}
# name: (source, exposure target for mean sky luminance)
SKY = {
    'day': ('table_mountain_1_puresky', 0.55), 'clear': ('pizzo_pernice_puresky', 0.5), 'mist': ('kloofendal_28d_misty_puresky', 0.55),
    'overcast': ('kloofendal_overcast_puresky', 0.5), 'storm': ('snow_field_puresky', 0.38), 'golden': ('kloppenheim_06_puresky', 0.42),
    'dawn': ('qwantani_dawn_puresky', 0.32), 'dusk': ('qwantani_dusk_1_puresky', 0.2), 'night': ('kloppenheim_02_puresky', 0.05),
    'broken': ('kloppenheim_03_puresky', 0.5),
}
ROOM = {'hall': 'small_cathedral', 'hearth': 'warm_bar', 'works': 'industrial_workshop_foundry'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'lhd-build/1.0'})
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
    ns = 512 if size >= 1024 else 256 if name in ('wood', 'plaster', 'leather', 'wool', 'fleece', 'brocade', 'carpet', 'concrete') else 384
    N = np.asarray(n.resize((ns, ns), Image.LANCZOS), np.float32)
    R = np.asarray(arm.resize((ns, ns), Image.LANCZOS), np.float32)
    P = np.stack([N[..., 0], N[..., 1], R[..., 1]], -1).astype(np.uint8)
    Image.fromarray(P).save(out + '_n.webp', quality=78, method=6)
    mean = [round(float(v), 3) for v in D.reshape(-1, 3).mean(0) ** 2.2]
    return name, mean


LEVEL = {'cobble': 28, 'scree': 20, 'castle': 16, 'red': 20, 'pale': 16, 'slate': 20, 'wood': 16, 'raw': 16, 'boards': 16, 'metal': 20, 'timber': 8, 'cliff': 6, 'rock': 8, 'panel': 5, 'iron': 8, 'ribbed': 8}


# Cast and plated surfaces are divided into panels: columns, rows, stagger, tie holes or rivets.
SEAMS = {'concrete': (2, 4, .5, 'holes'), 'floor': (2, 2, 0, ''), 'metal': (2, 2, 0, 'rivets')}


def seams(name, a):
    cols, rows, stagger, kind = SEAMS[name]
    n = a.shape[0]; y, x = (np.mgrid[0:n, 0:n] + .5) / n
    row = np.floor(y * rows); u = (x * cols + (row % 2) * stagger) % 1; v = (y * rows) % 1
    col_ = np.floor(x * cols + (row % 2) * stagger) % cols
    du = np.minimum(u, 1 - u) / cols; dv = np.minimum(v, 1 - v) / rows; d = np.minimum(du, dv)
    w = .012 if name != 'floor' else .008
    groove = np.clip(d / w, 0, 1); groove = groove * groove * (3 - 2 * groove)
    lift = np.random.default_rng(7).uniform(.82, 1, (rows, cols))[row.astype(int), col_.astype(int)]
    h = groove * lift * (.86 + .14 * a)
    if kind == 'holes':
        for cu in (.2, .8):
            for cv in (.3, .7):
                r = np.hypot((u - cu) / cols, (v - cv) / rows); h = h * (.6 + .4 * np.clip((r - .003) / .004, 0, 1))
    if kind == 'rivets':
        k = 8; fu = (u * k) % 1 - .5; fv = (v * k) % 1 - .5
        edge = np.minimum(np.hypot(fu / k / cols, (dv - .03)), np.hypot((du - .03), fv / k / rows))
        h = h * .8 + .2 * np.sqrt(np.clip(1 - (edge / .008) ** 2, 0, 1))
    return h.clip(0, 1)


def height(item):
    """The scanned relief, levelled and stretched to the full range."""
    from scipy import ndimage
    name, (src, size) = item
    if src.startswith('mod:') or name in ('firn', 'meadow', 'cragface', 'plaster', 'wool', 'fleece', 'leather', 'brocade', 'carpet'): return
    if src.startswith('acg:'):
        acg(src[4:]); im = Image.open(f'{CACHE}/tex/{src[4:]}/{src[4:]}_1K-JPG_Displacement.jpg')
    else:
        f = files(src)
        if 'Displacement' not in f: print('no displacement for', name); return
        im = Image.open(get(f['Displacement']['1k']['jpg']['url'], f'{CACHE}/tex/{src}_Displacement.jpg'))
    hs = 512 if size >= 1024 or name in ('rubble', 'ashlar', 'bark', 'scree', 'mud', 'flag', 'planks', 'timber', 'slate', 'iron', 'ribbed', *SEAMS) else 256
    a = np.asarray(im.convert('L').resize((hs, hs), Image.LANCZOS), np.float32) / 255
    # broad swells waste the range; the finest grain only aliases under the march
    a = a - ndimage.gaussian_filter(a, hs / LEVEL.get(name, 10), mode='wrap')
    a = ndimage.gaussian_filter(a, hs / (160 if name in ('grass', 'stubble', 'forest', 'needles', 'chips', 'trodden') else 400), mode='wrap')
    lo, hi = np.percentile(a, [1.5, 98.5])
    a = ((a - lo) / max(hi - lo, 1e-3)).clip(0, 1)
    if name in SEAMS: a = seams(name, a)
    Image.fromarray((a * 255).astype(np.uint8)).save(f'{GAME}/assets/tex/{name}_h.webp', quality=72, method=6)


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
    if sys.argv[2:] == ['heights']:
        with ThreadPoolExecutor(6) as ex: list(ex.map(height, TEX.items()))
        sys.exit()
    if len(sys.argv) > 2:  # refresh only the named materials
        for n in sys.argv[2:]: height((n, TEX[n]))
        src = open(f'{GAME}/js/gfx/baked.js').read().split('\n')
        means = json.loads(src[2][len('export const ALBEDO = '):-1])
        with ThreadPoolExecutor(6) as ex: means.update(ex.map(tex, [(n, TEX[n]) for n in sys.argv[2:]]))
        src[2] = 'export const ALBEDO = ' + json.dumps(means) + ';'
        open(f'{GAME}/js/gfx/baked.js', 'w').write('\n'.join(src)); sys.exit()
    with ThreadPoolExecutor(8) as ex:
        means = dict(ex.map(tex, TEX.items()))
        list(ex.map(height, TEX.items()))
    weave()
    with ThreadPoolExecutor(4) as ex:
        skies = dict(ex.map(sky, SKY.items())); skies.update(ex.map(room, ROOM.items()))
    with open(f'{GAME}/js/gfx/baked.js', 'w') as o:
        o.write('// Generated by tests/left-hand-of-darkness/art/textures.py\n')
        o.write('export const SKIES = ' + json.dumps(skies) + ';\n')
        o.write('export const ALBEDO = ' + json.dumps(means) + ';\n')
    print(json.dumps(skies))
