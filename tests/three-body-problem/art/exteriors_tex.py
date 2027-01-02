"""Surfaces for the outdoor sets (js/gfx/exteriors_land.js), from CC0 Poly Haven scans plus a few made here.

<name>.webp     albedo
<name>_n.webp   normal x, normal y (OpenGL), roughness
<name>_h.webp   height, occlusion, 1
The ground layers are also stacked into land_a.webp (albedo) and land_d.webp (normal x, y, height)."""
import json, os, sys
from urllib import request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image

SRC = os.environ.get('AM_PH', '/tmp/ph')
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('AM_OUT', os.path.join(HERE, '../../../games/three-body-problem/assets')) + '/ext'
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)

# name: (scan, target mean sRGB colour or None, how far to move toward it, contrast)
LAND = [
    ('meadow', 'forrest_ground_01', (.30, .36, .15), .8, 1.1),
    ('turf', 'grass_path_2', (.47, .43, .28), .6, 1.0),
    ('soil', 'brown_mud_dry', (.36, .28, .20), .5, 1.0),
    ('packed', 'forrest_ground_03', (.47, .40, .32), .6, 1.5),
    ('litter', 'forest_leaves_04', (.40, .30, .19), .6, 1.0),
    ('duff', 'forest_leaves_03', (.33, .26, .18), .6, .9),
    ('moss', 'brown_mud_leaves_01', (.27, .31, .14), .7, 1.0),
    ('loess', 'forrest_ground_03', (.70, .58, .42), .95, 1.5),
    ('loesswall', 'excavated_soil_wall', (.64, .51, .36), .9, 1.3),
    ('cracked', 'mud_cracked_dry_03', (.66, .56, .43), .8, .8),
    ('rock', 'rock_face_03', (.44, .42, .39), .85, 1.3),
    ('scree', 'rocky_trail', (.45, .42, .38), .7, 1.0),
    ('cinder', 'gravelly_sand', (.40, .27, .23), 1.0, 1.6),
    ('mud', 'brown_mud_02', (.27, .23, .19), .5, 1.0),
    ('furrow', 'farm_soil', (.36, .28, .20), .5, 1.0),
    ('aerial', 'rocky_terrain_02', (.30, .33, .20), .5, 1.2),
]
# name: (scan, size, target, amount, contrast)
SURF = {
    'larchbark': ('pine_bark', 512, (.40, .29, .22), .6, 1.2),
    'greybark': ('bark_willow_02', 512, (.42, .40, .36), .9, 1.2),
    'darkbark': ('bark_brown_02', 512, (.32, .29, .26), .8, 1.2),
    'palmbark': ('palm_tree_bark', 512, (.52, .48, .42), .7, 1.1),
    'greybrick': ('brick_4', 512, (.50, .50, .50), 1.0, 1.0),
    'ashlar': ('medieval_blocks_03', 512, (.60, .59, .57), .9, 1.0),
    'flagstone': ('large_grey_tiles', 512, (.56, .55, .53), .9, 1.0),
    'redwall': ('red_plaster_weathered', 512, (.60, .22, .17), .8, 1.3),
    'adobe': ('clay_plaster', 512, (.68, .56, .41), .9, 1.6),
    'crag': ('rock_boulder_dry', 512, (.47, .45, .42), .85, 1.2),
    'mossrock': ('mossy_rock', 512, (.40, .41, .34), .5, 1.0),
    'earthwall': ('excavated_soil_wall', 512, (.66, .53, .38), .9, 1.3),
    'brickfloor': ('brick_pavement_04', 512, (.50, .49, .48), 1.0, 1.1),
}


def get(url, path):
    if not os.path.exists(path):
        b = request.urlopen(request.Request(url, headers={'User-Agent': 'labs-three-body-problem/1.0'}), timeout=120).read()
        open(path, 'wb').write(b)
    return path


def load(pid, k, S):
    d = json.load(open(get(f'https://api.polyhaven.com/files/{pid}', f'{SRC}/{pid}.json')))
    if k not in d: return None
    e = d[k]['1k']; e = e.get('jpg') or e.get('png')
    im = Image.open(get(e['url'], f'{SRC}/{pid}_{k}' + os.path.splitext(e['url'])[1]))
    a = np.asarray(im).astype(np.float32); a /= 65535 if a.max() > 255 else 255
    if a.ndim == 3: a = a[..., :3]
    return cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)


g1 = lambda a: a if a.ndim == 2 else a[..., 0]


def blur(x, s):
    p = int(s * 3) + 1; return cv2.GaussianBlur(np.pad(x, ((p, p), (p, p)) + ((0, 0),) * (x.ndim - 2), mode='wrap'), (0, 0), s)[p:-p, p:-p]


def fbm(S, seed, beta=2.0, lo=2, ax=1.0, ay=1.0):
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(S) * S; fx, fy = np.meshgrid(f, f); r = np.hypot(fx * ax, fy * ay); r[0, 0] = 1
    amp = 1 / r ** (beta / 2 + .4); amp[r < lo] = 0
    z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * amp).real
    return ((z - z.mean()) / z.std()).astype(np.float32)


def nrm(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n[..., :2] * .5 + .5


def grade(c, target, amt, con, flat=.6):
    S = c.shape[0]
    c = c - (blur(c, S / 8) - c.mean((0, 1))) * flat  # even out broad drift so tiles repeat less visibly
    c = np.clip(c, 0, 1)
    l = c @ np.float32([.3, .59, .11]); lm = l.mean()
    t = np.float32(target) * ((l / lm)[..., None] ** con)
    o = c * (np.mean(target) / lm)
    o = o.mean((0, 1)) + (o - o.mean((0, 1))) * con
    return np.clip(o * (1 - amt) + t * amt, 0, 1)


def shape(h, flat=.7):
    S = h.shape[0]; h = h - blur(h, S / 10) * flat
    lo, hi = np.percentile(h, [1, 96]); return np.clip((h - lo) / max(hi - lo, 1e-5), 0, 1).astype(np.float32)


def cavity(h):
    return np.clip(1 - np.maximum(blur(h, h.shape[0] / 40) - h, 0) * 1.6 - (1 - h) * .25, 0, 1)


def scan(pid, S, target, amt, con):
    c = grade(load(pid, 'Diffuse', S), target, amt, con)
    n = load(pid, 'nor_gl', S)[..., :2]
    r = load(pid, 'Rough', S); r = g1(r) if r is not None else np.full((S, S), .85, np.float32)
    h = load(pid, 'Displacement', S); h = shape(g1(h)) if h is not None else shape(c.mean(-1))
    return c, n, r, h


def save(a, name, q=75):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=q, method=5)


def half(a): return cv2.resize(a, (a.shape[1] // 2, a.shape[0] // 2), interpolation=cv2.INTER_AREA)


def emit(name, c, n, r, h):
    save(c, name, 78)
    save(half(np.dstack([n, r])), name + '_n', 72)
    hh = half(h); save(np.dstack([hh, cavity(hh), np.ones_like(hh)]), name + '_h', 72)
    return name, c


def birch():
    """White birch bark: chalky paper, dark lenticels, black chevrons and peeling strips."""
    S = 512; rng = np.random.default_rng(5)
    base = fbm(S, 1, 2.2, 2); fine = fbm(S, 2, 1.5, 8, ax=6)
    dark = np.zeros((S * 3, S * 3), np.float32)
    def mark(f):
        for ox in (0, S, 2 * S):
            for oy in (0, S, 2 * S): f(ox, oy)
    for _ in range(260):
        x, y = rng.random(2) * S; L = rng.uniform(5, 30); w = int(rng.integers(1, 3)); v = float(rng.uniform(.3, .9))
        mark(lambda ox, oy: cv2.line(dark, (int(x + ox), int(y + oy)), (int(x + ox + L), int(y + oy + rng.integers(-1, 2))), v, w, cv2.LINE_AA))
    dark = dark[S:2 * S, S:2 * S]
    scar = fbm(S, 6, 2.6, 3, ax=2.2) + fbm(S, 3, 1.5, 12, ax=3) * .35
    dark = np.maximum(dark, np.clip((scar - 1.25) * 2.5, 0, .95))
    peel = np.clip((fbm(S, 4, 2.4, 3, ax=3) - 1.0) * 3, 0, 1)
    white = np.float32([.80, .78, .74]) * (1 + base[..., None] * .06 + fine[..., None] * .05)
    c = white * (1 - peel[..., None] * .6) + np.float32([.62, .50, .42]) * peel[..., None] * .6
    c = c * (1 - dark[..., None]) + np.float32([.10, .09, .08]) * dark[..., None]
    h = np.clip(.8 + fine * .05 + peel * .1 - dark * .5, 0, 1).astype(np.float32)
    return emit('birchbark', c, nrm(blur(h, 1), 4), .7 + dark * .2, h)


def endgrain():
    S = 256; y, x = (np.mgrid[0:S, 0:S] - S / 2) / (S / 2)
    w = fbm(S, 8, 2.5, 2); r = np.hypot(x - .08, y + .05) + w * .03
    rings = .5 + .5 * np.sin(r * 90 + w * 2)
    saw = fbm(S, 9, 1.2, 10, ax=8)
    c = np.float32([.72, .56, .38]) * (.85 + .15 * rings[..., None] + saw[..., None] * .04)
    c = c * (1 - np.clip((r - .55) * 2, 0, .5))[..., None] + np.float32([.85, .72, .52]) * np.clip((r - .55) * 2, 0, .5)[..., None]
    a = np.arctan2(y, x); crack = np.clip(1 - np.abs(np.sin(a * 2.5 + w)) * 40, 0, 1) * (r > .3)
    c *= (1 - crack[..., None] * .7)
    h = np.clip(.7 + rings * .1 + saw * .05 - crack * .6, 0, 1).astype(np.float32)
    return emit('endgrain', c, nrm(h, 3), np.full_like(h, .8), h)


def rooftile():
    """Chinese barrel tiles: round cover tiles over concave pans, running down the slope (v)."""
    S = 512; y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
    nc, nr = 8, 10
    u = (x * nc) % 1; col = np.floor(x * nc).astype(int)
    v = (y * nr + (col % 2) * .3) % 1; row = np.floor(y * nr + (col % 2) * .3).astype(int) % nr
    d = np.abs(u - .5) * 2  # 0 on the crown of a cover tile
    cover = d < .5
    h = np.where(cover, .45 + .55 * np.sqrt(np.clip(1 - (d / .5) ** 2, 0, 1)), .05 + .25 * np.clip((1 - d) / .5, 0, 1) ** 2)
    h = h * (.82 + .18 * v)
    rng = np.random.default_rng(3); tone = rng.uniform(.82, 1.12, (nr, nc, 2))[row, col, cover.astype(int)]
    grime = fbm(S, 12, 2.2, 3)
    lip = np.clip(v * 8, 0, 1) * .35 + .65
    c = (.62 * tone * lip * (1 + grime * .08) * (.6 + .4 * np.clip(h * 1.6, 0, 1)))[..., None] * np.ones(3)
    h = np.clip(h + grime * .01, 0, 1).astype(np.float32)
    return emit('rooftile', c, nrm(blur(h, 1.2), 9), np.clip(.45 + (1 - h) * .3 + grime * .05, 0, 1), h)


def land():
    S = 512
    with ThreadPoolExecutor(8) as ex: L = list(ex.map(lambda e: scan(e[1], S, *e[2:]), LAND))
    cols = 4; rows = (len(L) + cols - 1) // cols
    A = np.zeros((rows * S, cols * S, 3), np.float32); D = np.zeros((rows * S // 2, cols * S // 2, 3), np.float32)
    means = {}
    for i, ((name, *_), (c, n, r, h)) in enumerate(zip(LAND, L)):
        y, x = i // cols * S, i % cols * S
        A[y:y + S, x:x + S] = c
        d = half(np.dstack([n, h])); D[y // 2:(y + S) // 2, x // 2:(x + S) // 2] = d
        means[name] = [round(float(v), 3) for v in (c ** 2.2).mean((0, 1))]
    save(A, 'land_a', 80); save(D, 'land_d', 80)
    Image.fromarray((A * 255).astype(np.uint8)).resize((1024, 1024)).save('/tmp/land.jpg')
    return means


if __name__ == '__main__':
    means = land()
    with ThreadPoolExecutor(8) as ex: res = list(ex.map(lambda kv: emit(kv[0], *scan(*kv[1])), SURF.items()))
    res += [birch(), endgrain(), rooftile()]
    for n, c in res: means[n] = [round(float(v), 3) for v in (np.clip(c, 0, 1) ** 2.2).mean((0, 1))]
    sheet = np.zeros((4 * 200, 4 * 200, 3), np.float32)
    for i, (n, c) in enumerate(res): sheet[i // 4 * 200:i // 4 * 200 + 200, i % 4 * 200:i % 4 * 200 + 200] = cv2.resize(c, (200, 200))
    Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save('/tmp/surf.jpg')
    open(os.path.join(HERE, '../../../games/three-body-problem/js/gfx/exteriors_index.js'), 'w').write(
        '// Generated by tests/three-body-problem/art/exteriors_tex.py: ground layers and the mean linear colour of each outdoor surface.\n'
        f'export const LAND = {json.dumps([e[0] for e in LAND])};\nexport const MEAN = {json.dumps(means, separators=(",", ":"))};\n')
