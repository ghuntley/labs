# Fetches CC0 scanned materials and skies from Poly Haven and packs them for the game.
#   python3 tests/spaceballs/gfx/textures.py <cache dir> [relief]
# Materials: <name>.webp colour (occlusion folded in), <name>_n.webp = normal x, normal y, roughness,
# <name>_h.webp = height for parallax occlusion mapping (white is the top of the surface).
# Skies: <name>.webp holds sqrt(radiance / range) of the upper hemisphere; js/gfx/baked.js keeps sun and horizon data.
import sys, os, json, urllib.request, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, '../../../games/spaceballs')
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/spaceballs-src'

TEX = {
    'sand': ('coast_sand_01', 1024), 'gravel': ('dry_ground_rocks', 512), 'grass': ('leafy_grass', 1024),
    'dirt': ('forest_leaves_02', 512), 'mud': ('brown_mud_02', 512), 'ash': ('burned_ground_01', 512),
    'rock': ('rock_face_03', 1024), 'cliff': ('cliff_side', 1024), 'snow': ('snow_02', 512),
    'bark': ('metasequoia_bark', 512), 'cobble': ('cobblestone_04', 512), 'blocks': ('seaworn_sandstone_brick', 1024),
    'castle': ('rock_wall_08', 512), 'flag': ('monastery_stone_floor', 512), 'marble': ('marble_01', 512),
    'tiles': ('large_floor_tiles_02', 512), 'brick': ('red_brick', 512), 'plaster': ('white_plaster_02', 512),
    'adobe': ('rough_plaster_03', 512), 'roof': ('clay_roof_tiles_02', 512), 'slate': ('roof_slates_03', 512),
    'thatch': ('reed_roof_04', 512), 'planks': ('weathered_planks', 512), 'deck': ('wood_floor_deck', 512),
    'wood': ('dark_wood', 512), 'concrete': ('concrete_panels', 512), 'floor': ('concrete_floor_worn_001', 512),
    'metal': ('metal_plate_02', 512), 'rust': ('rust_coarse_01', 512), 'iron': ('corrugated_iron', 512),
    'cloth': ('hessian_230', 512), 'cracked': ('mud_cracked_dry_03', 512), 'pale': ('sandstone_cracks', 512), 'leather': ('brown_leather', 512), 'old': ('medieval_blocks_05', 512),
}
GAIN = {'cloth': 1.5}
SAT = {'cloth': .25, 'cliff': .45, 'rock': .55, 'pale': .6, 'bark': .7, 'gravel': .6, 'deck': .7, 'wood': .8, 'adobe': .8}
# name: (source, exposure target for mean sky luminance, keep)
SKY = {
    'day': ('kloofendal_48d_partly_cloudy_puresky', 0.55), 'clouds': ('evening_road_01_puresky', 0.45),
    'golden': ('kloppenheim_06_puresky', 0.42),
    'sunset': ('belfast_sunset_puresky', 0.32),
    'dusk': ('qwantani_dusk_2_puresky', 0.22),
    'overcast': ('kloofendal_overcast_puresky', 0.5),
    'storm': ('overcast_soil_puresky', 0.3),
    'night': ('kloppenheim_02_puresky', 0.05),
    'clear': ('qwantani_sunset_puresky', 0.4),
}
ROOM = {'hall': 'small_cathedral', 'bar': 'warm_bar', 'lab': 'surgery', 'works': 'industrial_workshop_foundry'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'spaceballs-build/1.0'})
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


def tex(item):
    name, (src, size) = item
    f = files(src)
    def m(k):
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
    out = f'{GAME}/assets/gfx/tex/{name}'
    Image.fromarray((D.clip(0, 1) * 255).astype(np.uint8)).save(out + '.webp', quality=78, method=6)
    ns = 512 if size >= 1024 else 256 if name in ('wood', 'marble', 'snow', 'plaster', 'leather') else 384
    N = np.asarray(n.resize((ns, ns), Image.LANCZOS), np.float32)
    R = np.asarray(arm.resize((ns, ns), Image.LANCZOS), np.float32)
    P = np.stack([N[..., 0], N[..., 1], R[..., 1]], -1).astype(np.uint8)
    Image.fromarray(P).save(out + '_n.webp', quality=78, method=6)
    mean = [round(float(v), 3) for v in D.reshape(-1, 3).mean(0) ** 2.2]
    return name, mean


# Surfaces too smooth to carry relief.
FLAT = {'marble', 'wood', 'plaster', 'leather', 'floor', 'cloth'}
# Cycles per tile below which broad drift in a scan is removed, so only local relief is kept.
DRIFT = {'tiles': 10, 'concrete': 6, 'metal': 8, 'sand': 5, 'adobe': 6, 'pale': 6, 'rust': 8, 'snow': 5, 'ash': 6, 'mud': 6, 'thatch': 6, 'grass': 8, 'dirt': 8,
         'cobble': 8, 'gravel': 10, 'brick': 6, 'planks': 6, 'deck': 5, 'slate': 5, 'cracked': 5, 'bark': 4, 'cliff': 3, 'rock': 3, 'flag': 3, 'old': 3}
# Built surfaces: flatten the faces and keep the joints cut in.
BUILT = {'cobble', 'blocks', 'castle', 'flag', 'tiles', 'brick', 'planks', 'deck', 'concrete', 'metal', 'cracked', 'old', 'slate'}


def relief(item):
    name, (src, size) = item
    if name in FLAT: return
    f = files(src)['Displacement']['1k']
    h = Image.open(get(f['jpg']['url'], f'{CACHE}/tex/{src}_Displacement.jpg')).convert('L')
    ns = 512 if name in ('rock', 'cliff', 'blocks', 'cobble', 'castle', 'old', 'brick', 'bark', 'gravel') else 256
    a = np.asarray(h.resize((ns, ns), Image.LANCZOS), np.float32) / 255
    # filter in frequency space, which keeps the tile seamless
    k = np.fft.fftfreq(ns) * ns; r2 = k[:, None] ** 2 + k[None, :] ** 2
    soft = ns / (5 if name in BUILT else 7)
    band = np.exp(-r2 / (2 * soft ** 2))
    if name in DRIFT: band = band * (1 - np.exp(-r2 / (2 * (DRIFT[name] / 2) ** 2)))
    a = np.fft.ifft2(np.fft.fft2(a) * band).real
    # most of the surface sits at the top, so the traced relief hugs the mesh
    lo, hi = np.percentile(a, [2, 75 if name in BUILT else 90])
    a = np.clip((a - lo) / max(hi - lo, 1e-3), 0, 1)
    a = a ** (.8 if name in BUILT else .9)
    Image.fromarray((a * 255 + .5).astype(np.uint8), 'L').save(f'{GAME}/assets/gfx/tex/{name}_h.webp', quality=80, method=6)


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
    encode(up, rng, f'{GAME}/assets/gfx/sky/{name}.webp', 90)
    return name, {'range': rng, 'el': round(math.pi / 2 - th, 3), 'sun': sun, 'pow': round(strength, 1),
                  'hor': [round(float(v), 3) for v in hor], 'zen': [round(float(v), 3) for v in zen]}


def room(item):
    name, src = item
    f = files(src)
    a = read_hdr(get(f['hdri']['1k']['hdr']['url'], f'{CACHE}/sky/{src}.hdr'))
    a = a.reshape(128, 4, 256, 4, 3).mean((1, 3))
    L = lum(a); a = a * (0.3 / np.minimum(L, np.median(L) * 20).mean())
    encode(a, 6.0, f'{GAME}/assets/gfx/sky/{name}.webp', 75)
    return name, {'range': 6.0, 'room': 1}


if __name__ == '__main__':
    os.makedirs(f'{GAME}/assets/gfx/tex', exist_ok=True); os.makedirs(f'{GAME}/assets/gfx/sky', exist_ok=True)
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(relief, TEX.items()))
    if sys.argv[2:] == ['relief']: sys.exit()
    with ThreadPoolExecutor(8) as ex:
        means = dict(ex.map(tex, TEX.items()))
    with ThreadPoolExecutor(4) as ex:
        skies = dict(ex.map(sky, SKY.items())); skies.update(ex.map(room, ROOM.items()))
    with open(f'{GAME}/js/gfx/baked.js', 'w') as o:
        o.write('// Generated by tests/spaceballs/gfx/textures.py\n')
        o.write('export const SKIES = ' + json.dumps(skies) + ';\n')
        o.write('export const ALBEDO = ' + json.dumps(means) + ';\n')
    print(json.dumps(skies))
