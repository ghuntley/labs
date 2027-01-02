"""Fetches CC0 Poly Haven surfaces and packs them for the game.
<name>.webp is albedo; <name>_n.webp holds normal X/Y and roughness.
Also bakes tileable noise, waves, smoke, the carved basalt of U-9429 and a hexagonal carpet.
Adapted from tests/snow-crash/art/textures.py."""
import json, os, sys
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image

SRC = os.environ.get('AM_PH', '/tmp/am/ph')
OUT = os.environ.get('AM_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/three-body-problem/assets')) + '/mat'

# name: (poly haven id, size, desaturate, gain); gain < 1 sets the mean brightness for tinting
MATS = {
    'asphalt': ('asphalt_02', 1024, .4, 1.0),
    'concrete': ('concrete_wall_008', 1536, .8, .6),
    'precast': ('concrete_wall_006', 512, .8, .6),
    'floor': ('concrete_floor_worn_001', 1536, .7, .55),
    'epoxy': ('concrete_floor_painted', 512, .9, .6),
    'hangar': ('hangar_concrete_floor', 1024, .8, .5),
    'paving': ('concrete_pavement', 1024, .7, .6),
    'plaster': ('painted_plaster_wall', 1024, 1.0, .8),
    'oldplaster': ('plastered_wall_03', 1536, .6, .7),
    'wallpaper': ('decrepit_wallpaper', 512, .2, 1.6),
    'brick': ('red_brick_03', 1024, 0, 1.0),
    'block': ('concrete_block_wall', 1024, .8, .6),
    'corrugated': ('corrugated_iron_02', 512, .9, .65),
    'rust': ('rusty_metal_04', 512, 0, 1.0),
    'plate': ('metal_plate', 512, .8, .5),
    'steel': ('blue_metal_plate', 1024, 1.0, .65),
    'grass': ('leafy_grass', 1024, 0, 1.0),
    'drygrass': ('withered_grass', 1024, .1, 1.0),
    'dirt': ('dry_ground_rocks', 1024, .1, 1.0),
    'path': ('stony_dirt_path', 512, .1, 1.0),
    'sand': ('coast_sand_01', 1024, 0, 1.0),
    'rock': ('rock_face_03', 1024, .2, 1.0),
    'basalt': ('dark_rock', 1024, .6, 1.0),
    'cliff': ('cliff_side', 512, .2, 1.0),
    'forest': ('forest_leaves_02', 1024, 0, 1.0),
    'needles': ('forest_ground_04', 1024, 0, 1.0),
    'bark': ('pine_bark', 1024, 0, 1.0),
    'planks': ('weathered_planks', 1536, .1, 1.0),
    'wood': ('wood_floor', 1024, 0, 1.0),
    'parquet': ('herringbone_parquet', 1536, 0, 1.0),
    'walnut': ('american_walnut_veneer', 512, 0, 1.0),
    'panel': ('dark_paneled_wood', 1024, 0, 1.5),
    'siding': ('white_planks_clean', 512, .6, .8),
    'roof': ('roof_slates_03', 1024, .6, .5),
    'thatch': ('reed_roof_04', 512, 0, 1.0),
    'tile': ('long_white_tiles', 1024, .7, .75),
    'floortile': ('interior_tiles', 1024, .8, .7),
    'lino': ('linoleum_brown', 512, .6, .6),
    'terrazzo': ('terrazzo_tiles', 1024, .6, .7),
    'marble': ('marble_01', 1024, .3, 1.0),
    'carpet': ('poly_wool_herringbone', 512, 1.0, .6),
    'ceiling': ('ceiling_interior', 1024, .8, .8),
    'fabric': ('rough_linen', 256, 1.0, .75),
    'gravel': ('gravel_floor', 1024, .3, 1.0),
}


# The surfaces that fill most of the screen keep full-size normal maps.
HERO = {'oldplaster', 'concrete', 'floor', 'plaster', 'brick', 'block', 'paving', 'dirt', 'gravel', 'needles', 'bark', 'planks', 'parquet', 'terrazzo', 'rock', 'sand', 'drygrass', 'roof', 'steel', 'tile', 'floortile', 'marble', 'ceiling', 'wood'}
# How much broad blotching to take out of a scan, so that its repeat is hard to spot. Broad variation is added back in the shader.
EVEN = {'oldplaster': (.75, .7), 'plaster': (.6, .8), 'concrete': (.5, .85), 'floor': (.5, 1), 'steel': (.8, .6), 'ceiling': (.5, .8), 'dirt': (.5, .9), 'drygrass': (.5, .9), 'sand': (.5, 1), 'needles': (.4, 1), 'gravel': (.4, 1), 'terrazzo': (.5, 1), 'block': (.5, .9), 'paving': (.5, 1), 'planks': (.3, 1)}


def broad(a, s):
    p = int(s * 3) + 1; pad = ((p, p), (p, p)) + ((0, 0),) * (a.ndim - 2)
    return cv2.GaussianBlur(np.pad(a, pad, mode='wrap'), (0, 0), s)[p:-p, p:-p]


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=60).read()
    if path: open(path, 'wb').write(b)
    return b


def img(path, size):
    return np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32) / 255


def save(a, name, q=72):
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(a).save(f'{OUT}/{name}.webp', quality=q, method=5)


def mat(name):
    pid, size, desat, gain = MATS[name]
    files = json.loads(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json'))
    def fetch(keys):
        for k in keys:
            if k in files:
                res = '2k' if size > 1024 else '1k'
                f = files[k][res]; f = f.get('jpg') or f.get('png'); p = f'{SRC}/{pid}_{k}' + ('_2k' if res == '2k' else '') + os.path.splitext(f['url'])[1]
                get(f['url'], p); return p
    d, n, r = fetch(['Diffuse', 'diff']), fetch(['nor_gl']), fetch(['Rough', 'rough', 'arm'])
    c = img(d, size)
    l = c @ np.float32([.3, .59, .11])
    if gain < 1: gain = gain / l.mean()
    c = (c * (1 - desat) + l[..., None] * desat) * gain
    if name == 'basalt':
        c = c * .9; BASALT.append((img(d, 1024), img(n, 1024)))
    if name == 'asphalt':
        mean = c.mean((0, 1)); c = mean + (c - mean) * .6
    if name in ('grass', 'forest'): c = c * np.float32([.82, 1.08, .72])
    if name in ('epoxy', 'floor'): mean = c.mean((0, 1)); c = mean + (c - mean) * (.3 if name == 'epoxy' else .6)
    if name == 'carpet': mean = c.mean((0, 1)); c = mean + (c - mean) * .5
    if name == 'sand': c = c * np.float32([1.08, 1.0, .85])
    if name in EVEN:
        k, con = EVEN[name]; c = c.astype(np.float32); mean = c.mean((0, 1))
        c = c - (broad(c, size / 10) - mean) * k
        c = mean + (c - mean) * con
    if name == 'oldplaster':
        # aged limewash: warm, with the faint unevenness of many coats
        c = c * np.float32([1.04, 1.0, .92])
        c = c * (1 + fbm(size, 91, 2.4, 2)[..., None] * .025)
    save(c, name, 68 if size > 1024 else 72)
    s2 = 1024 if name in HERO and size >= 1024 else max(256, size // 2)
    if name in ('plaster', 'ceiling', 'steel', 'marble', 'terrazzo', 'concrete', 'floor'): s2 = 512
    nm = img(n, s2); ro = img(r, s2)[..., 1]
    if name == 'epoxy': nm = .5 + (nm - .5) * .3; ro = ro.mean() + (ro - ro.mean()) * .3
    save(np.dstack([nm[..., 0], nm[..., 1], ro]), name + '_n', 60 if s2 >= 1024 else 65)
    return name


BASALT = []


def nrm(h, k=1.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def fbm(S, seed, beta=1.8, lo=2):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); r[0, 0] = 1
    amp = 1 / r ** (beta / 2 + .4); amp[r < lo] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    z = (z - z.mean()) / z.std(); return z


def cells(S, n, seed):
    rng = np.random.default_rng(seed); p = rng.random((n, 2)) * S
    from scipy.spatial import cKDTree
    t = cKDTree(p, boxsize=S); y, x = np.mgrid[0:S, 0:S]
    d, _ = t.query(np.stack([x.ravel(), y.ravel()], 1), 2)
    return d[:, 0].reshape(S, S) / (S / np.sqrt(n)), (d[:, 1] - d[:, 0]).reshape(S, S) / (S / np.sqrt(n))


def generated():
    S = 512
    a = fbm(S, 1, 2.6); b = fbm(S, 2, 2.2, 8); c, e = cells(S, 90, 3)
    save(np.dstack([a * .18 + .5, b * .18 + .5, np.clip(c, 0, 1)]), 'noise', 80)
    # clouds: billowy fbm
    z = fbm(S, 11, 3.0, 3); w1, _ = cells(S, 60, 12); w2, _ = cells(S, 300, 13)
    cl = z * .16 + (1 - np.clip(w1, 0, 1)) * .25 + (1 - np.clip(w2, 0, 1)) * .12
    cl = (cl - cl.mean()) / cl.std()
    save(np.dstack([cl * .17 + .5, fbm(S, 14, 2.4, 4) * .17 + .5, fbm(S, 15, 3.4, 1) * .2 + .5]), 'clouds', 85)
    # waves: directional spectrum
    rng = np.random.default_rng(7)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx, fy); r[0, 0] = 1
    dirw = .25 + .75 * np.abs(fx * .8 + fy * .6) / r
    amp = dirw / r ** 1.9; amp[r < 5] = 0
    h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real; h /= h.std()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0))
    k = .35 / gx.std()
    n = np.dstack([-gx * k, -gy * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(h * .2 + .5, 0, 1)]), 'waves', 82)
    # smoke: 2x2 puffs, R density, G lighting
    P = 256; out = np.zeros((P * 2, P * 2, 3))
    y, x = (np.mgrid[0:P, 0:P] + .5) / P * 2 - 1
    for i in range(4):
        z = fbm(P, 20 + i, 1.6, 2); z2 = fbm(P, 40 + i, 1.4, 6)
        rad = np.hypot(x, y)
        d = np.clip((1 - rad * 1.25) * 1.8 + z * .35 + z2 * .12, 0, 1) * np.clip((1 - rad) * 5, 0, 1)
        d = d * d * (3 - 2 * d)
        gy, gx = np.gradient(cv2.GaussianBlur(d, (0, 0), 6))
        lit = np.clip(.6 + (gy * 40 + gx * 15) - y * .25, 0, 1)
        out[(i // 2) * P:(i // 2 + 1) * P, (i % 2) * P:(i % 2 + 1) * P] = np.dstack([d, lit, np.clip(z2 * .25 + .5, 0, 1)])
    save(out, 'smoke', 80)


def carved():
    """U-9429: rows of tiny upright recesses cut into weathered basalt."""
    S = 1024; c, n0 = BASALT[0]
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    cw, ch = 32, 64
    fx, fy = (x % cw) - cw / 2, (y % ch) - ch / 2
    d = np.maximum(np.abs(fx) - 7, np.abs(fy) - 20)
    wear = fbm(S, 31, 2.4, 2)
    h = np.clip(d / 3, 0, 1); h = 1 - (1 - h) * np.clip(.75 + wear * .5, .1, 1)
    h = cv2.GaussianBlur(h, (0, 0), 1.0)
    n = nrm(h, 3.0); n[..., :2] += (n0[..., :2] * 2 - 1) * .6; n /= np.linalg.norm(n, axis=-1, keepdims=True)
    l = c @ np.float32([.3, .59, .11]); l = .32 * (l / l.mean()) ** .8
    moss = np.clip((fbm(S, 32, 2.6, 2) - .9) * 1.5, 0, 1)[..., None]
    col = l[..., None] * np.float32([.95, .97, 1.05]) * (.35 + .65 * h[..., None])
    col = col * (1 - moss * .6) + moss * .6 * np.float32([.16, .2, .1]) * (.6 + l[..., None] * 2)
    save(col, 'carved', 75); save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, .55 + .3 * (1 - h) + wear * .05]), 'carved_n', 75)


def hexcarpet():
    S = 512; y, x = (np.mgrid[0:S, 0:S] + .5) / S
    # 6 x 7 offset cells, tileable
    nx, ny = 8, 8; best = np.full((S, S), 9.); second = best.copy(); idx = np.zeros((S, S), int)
    for j in range(ny):
        for i in range(nx):
            cx, cy = (i + .5 * (j % 2)) / nx, j / ny
            dx = np.abs(x - cx); dx = np.minimum(dx, 1 - dx); dy = np.abs(y - cy); dy = np.minimum(dy, 1 - dy)
            d = np.hypot(dx, dy * 1.0); closer = d < best
            second = np.where(closer, best, np.minimum(second, d)); idx = np.where(closer, j * nx + i, idx); best = np.minimum(best, d)
    r = np.random.default_rng(3).random(nx * ny)[idx]
    pal = np.where((r < .22)[..., None], [.55, .33, .18], np.where((r < .6)[..., None], [.36, .37, .39], [.44, .44, .46]))
    g = fbm(S, 5, .6, 30)[..., None] * .06
    edge = np.clip((second - best) * 300, .6, 1)[..., None]
    save(pal * (1 + g) * edge, 'hex', 75)
    pile = fbm(S, 8, .8, 40); h = np.clip((second - best) * 60, 0, 1) + pile * .08
    n = cv2.resize(nrm(h, 1.5), (256, 256), interpolation=cv2.INTER_AREA)
    save(np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, cv2.resize(.9 + pile * .04 - .08 * (r < .22), (256, 256))]), 'hex_n')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)
    names = sys.argv[1:] or list(MATS)
    with ThreadPoolExecutor(8) as ex:
        for n in ex.map(mat, names): pass
    if len(sys.argv) == 1: generated(); carved(); hexcarpet()
