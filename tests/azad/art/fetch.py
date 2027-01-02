"""Fetches CC0 sources and packs surfaces and light probes for the game.
  python3 fetch.py [tex] [hdri] [people]
Surfaces and probes: Poly Haven. Each surface becomes a full PBR set: t_<name>.webp (base colour),
n_<name>.webp (tangent-space normal xy, height for parallax occlusion) and m_<name>.webp (occlusion, roughness, metalness).
detail.webp holds five tileable micro-surfaces for the modelled pieces and props (normal xy, roughness),
followed by their height, cavity and mottle for parallax occlusion.
People: MakeHuman asset packs. Also expected in AZ_SRC: mpfb2 (github.com/makehumancommunity/mpfb2) and
ual1.glb, ual2.glb from Quaternius' Universal Animation Library 1 and 2."""
import io, json, os, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from pack import SRC, OUT

CACHE = f'{SRC}/ph'; os.makedirs(CACHE, exist_ok=True)

TEX = {
    'planks': 'wooden_floor_02', 'walnut': 'dark_wood', 'panel': 'wooden_panels',
    'marble': 'marble_01', 'tiles': 'marble_tiles', 'plaster': 'white_plaster_02',
    'castle': 'castle_brick_01', 'blocks': 'stone_block_wall', 'flag': 'monastery_stone_floor',
    'metal': 'metal_plate_02', 'concrete': 'concrete_wall_008', 'carpet': 'dirty_carpet',
    'linen': 'rough_linen', 'velvet': 'velour_velvet',
    'stone': 'marble_rock_01', 'ash': 'burned_ground_01', 'grass': 'leafy_grass',
}
# mean colour (sRGB) and contrast; most surfaces are neutral so the halls can tint them
GRADE = {
    'planks': ((150, 112, 78), 0.8), 'parquet': ((128, 88, 58), 0.9), 'walnut': ((84, 56, 40), 0.9), 'panel': ((104, 70, 50), 1.0),
    'marble': ((214, 208, 198), 1.2), 'tiles': ((190, 184, 176), 1.0), 'plaster': ((214, 210, 202), 0.4),
    'castle': ((122, 120, 118), 0.9), 'blocks': ((128, 124, 120), 1.0), 'flag': ((118, 114, 108), 1.0),
    'metal': ((120, 124, 130), 0.7), 'concrete': ((150, 148, 146), 0.6), 'carpet': ((150, 150, 150), 0.8),
    'linen': ((200, 196, 188), 0.7), 'velvet': ((170, 170, 170), 0.6), 'brocade': ((170, 160, 150), 1.1),
    'stone': ((200, 200, 200), 1.0), 'ash': ((64, 62, 62), 1.0), 'grass': ((92, 112, 56), 0.9), 'bark': ((120, 100, 80), 1.0),
}
NEUTRAL = {'carpet', 'velvet', 'stone', 'linen'}
# mean roughness each surface is finished to in the halls
ROUGH = {'planks': 0.55, 'walnut': 0.45, 'panel': 0.6, 'marble': 0.3, 'tiles': 0.32, 'plaster': 0.9, 'castle': 0.92, 'blocks': 0.9, 'flag': 0.7,
         'metal': 0.5, 'concrete': 0.8, 'carpet': 0.95, 'linen': 0.9, 'velvet': 0.8, 'stone': 0.4, 'ash': 0.95, 'grass': 0.9}


def grade(alb, mean, contrast):
    m = alb.reshape(-1, 3).mean(0); mean = np.array(mean, float)
    lum = alb @ [0.3, 0.59, 0.11]; rel = (lum / max(lum.mean(), 1) - 1)[..., None]
    chroma = (alb / np.maximum(m, 1) - 1) - rel
    return mean * (1 + rel * contrast + chroma * 0.5)


HDRI = {'hall': 'ballroom', 'studio': 'studio_small_09', 'church': 'afrikaans_church_interior', 'day': 'kloofendal_48d_partly_cloudy_puresky', 'dusk': 'belfast_sunset_puresky'}
PACKS = ['faceunits01', 'makehuman_system_assets_cc0', 'bodyparts05']


def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        for i in range(4):
            try:
                d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'azad-asset-build'}), timeout=120).read(); break
            except Exception:
                if i == 3: raise
        open(p, 'wb').write(d)
    return p


def files(a): return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{a}.json')))


def blur(a, sigma):
    F = np.fft.fftfreq(a.shape[0]); k = np.exp(-2 * (np.pi * sigma) ** 2 * (F[:, None] ** 2 + F[None, :] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * k).real


def relief(xy):
    """Height recovered from a tileable normal map (Frankot-Chellappa)."""
    z = np.sqrt(np.clip(1 - (xy ** 2).sum(-1), 0.1, 1))
    gx, gy = -xy[..., 0] / z, xy[..., 1] / z  # image rows run against +v
    F = np.fft.fftfreq(xy.shape[0]) * 2 * np.pi; wx, wy = F[None, :], F[:, None]
    d = wx ** 2 + wy ** 2; d[0, 0] = 1
    return np.fft.ifft2((-1j * wx * np.fft.fft2(gx) - 1j * wy * np.fft.fft2(gy)) / d).real


# scans whose displacement is missing or dominated by broad tilt: rebuild it from the normals
REBUILD = {'metal', 'tiles', 'plaster'}
# surfaces that carry the deepest relief get a finer height map
DEEP = {'castle', 'blocks', 'flag', 'stone', 'panel', 'ash', 'grass'}


def one_tex(item):
    name, a = item; f = files(a)
    def img(k, size):
        e = f[k]['1k']; e = e.get('jpg') or e.get('png')
        return Image.open(get(e['url'], f'{a}_{k}.jpg')).convert('RGB').resize((size, size), Image.LANCZOS)
    dk = 'Diffuse' if 'Diffuse' in f else [k for k in f if k.lower().startswith(('diff', 'col'))][0]
    alb = np.asarray(img(dk, 640), float)
    N = 512 if name in DEEP else 384
    nor = np.asarray(img('nor_gl', N), float)
    xy = (nor[..., :2] - np.median(nor[..., :2].reshape(-1, 2), 0)) / 127.5  # some scans carry a tilt
    fine = relief(xy); fine -= blur(fine, N / 12)
    unit = lambda a: (a - a.mean()) / (a.std() + 1e-6)
    cav = np.asarray(img('arm', N), float)[..., 0]; cav = unit(cav - blur(cav, N / 16))
    if name in REBUILD: disp = unit(fine) + cav * 0.6
    elif name in ('marble', 'concrete'): disp = cav + unit(fine) * 0.5
    else:
        disp = np.asarray(img('Displacement', N).convert('L'), float)
        if name in ('ash', 'grass'): disp = disp - blur(disp, N / 10) * 0.7
        if name == 'blocks':  # deepen the mortar joints
            disp = unit(disp - blur(disp, N / 10)) + np.minimum(cav, 0.5) * 1.2
    disp = blur(disp, 1.0 if name in ('grass', 'carpet', 'linen', 'velvet') else 0.7)  # keeps the ray march from stair-stepping
    lo, hi = np.percentile(disp, [1.5, 98.5]); hgt = np.clip((disp - lo) / max(hi - lo, 1e-6), 0, 1)
    arm = np.asarray(img('arm', 256), float) / 255
    lum = np.asarray(Image.fromarray((alb @ [0.3, 0.59, 0.11]).astype(np.uint8)).resize((256, 256)), float) / 255
    ao = 0.45 + 0.55 * arm[..., 0] / max(np.percentile(arm[..., 0], 98), 0.3)
    # scans with a flat roughness channel take their variation from the surface itself
    r = arm[..., 1] - arm[..., 1].mean(); grain = (lum - lum.mean()) / (lum.std() + 1e-3)
    rough = ROUGH[name] + r * 1.5 - grain * (0.06 if r.std() < 0.04 else 0.03)
    metal = np.clip(arm[..., 2], 0, 1) * 0.85 if name == 'metal' else np.zeros_like(rough)
    if name in NEUTRAL: alb = np.repeat((alb @ [0.3, 0.59, 0.11])[..., None], 3, 2)
    if name in GRADE: alb = grade(alb, *GRADE[name])
    Image.fromarray(alb.clip(0, 255).astype(np.uint8)).save(f'{OUT}/t_{name}.webp', quality=78)
    Image.fromarray((np.dstack([xy * 0.5 + 0.5, hgt]) * 255).clip(0, 255).astype(np.uint8)).save(f'{OUT}/n_{name}.webp', quality=90)
    Image.fromarray((np.dstack([ao, rough, metal]).clip(0.04 * np.array([1, 1, 0]), 1) * 255).astype(np.uint8)).save(f'{OUT}/m_{name}.webp', quality=80)
    return name


def detail():
    """Tileable micro-surfaces, top to bottom: hammered metal, coursed stone, wood grain, living hide, honed stone."""
    N = 256; rng = np.random.default_rng(5); y, x = np.mgrid[0:N, 0:N] / N
    def noise(f, fx=None):
        F = np.fft.fftfreq(N) * N; kx, ky = np.meshgrid(F, F); k = np.hypot(kx / (fx or f), ky / f)
        n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-k ** 2)).real
        return (n - n.mean()) / n.std()
    def cells(n):
        P = rng.random((n, 2)); d = np.full((N, N), 9.); d2 = d.copy()
        for px, py in P:
            dx = np.abs(x - px); dy = np.abs(y - py); e = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
            d2 = np.where(e < d, d, np.minimum(d2, e)); d = np.minimum(d, e)
        return d * np.sqrt(n), (d2 - d) * np.sqrt(n)
    out, deep = [], []
    def add(h, r, k, nxy=None):
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
        r = (r - r.mean()) / (r.std() + 1e-6)
        out.append(np.dstack([0.5 + gx * 0.5, 0.5 + gy * 0.5, 0.5 + r * 0.18] if nxy is None else [nxy, 0.5 + r * 0.18]).clip(0, 1))
        lo, hi = np.percentile(h, [1, 99]); u = ((h - lo) / (hi - lo)).clip(0, 1)
        deep.append(np.dstack([blur(u, 0.8), (0.75 + (u - blur(u, 8)) * 1.5).clip(0, 1), (0.5 + noise(5) * 0.2).clip(0, 1)]))
    d, _ = cells(70); add(d ** 2 + noise(40) * 0.03 + noise(90, 4) * 0.02, noise(5) + noise(60, 6) * 0.5 + d, 9)          # metal
    # dressed stone: coursed blocks with chipped arrises over the grain of the rock
    st = noise(6) * 0.5 + noise(24) * 0.3 + noise(70) * 0.2
    row = np.floor(y * 6); bx = x * 3 + (row % 2) * 0.5 + (row * 0.37 % 0.3); col = np.floor(bx) % 3
    ex = (0.5 - np.abs(bx % 1 - 0.5)) / 3; ey = (0.5 - np.abs((y * 6) % 1 - 0.5)) / 6
    joint = np.clip((np.minimum(ex, ey) + noise(30) * 0.004) / 0.018, 0, 1) ** 0.6
    lvl = rng.random((6, 3))[row.astype(int), col.astype(int)]
    add(joint * (0.75 + 0.25 * lvl) + st * 0.06, noise(8) + st - joint, 5)                                                # stone
    w = np.sin((x * 14 + noise(3) * 0.35) * 2 * np.pi) * 0.5 + noise(4, 80) * 0.5; add(w, w + noise(5), 1.6)              # wood
    d, e = cells(90); hide = np.minimum(e * 3, 1) + noise(10) * 0.25; add(hide, -hide + noise(6), 3.5)                    # hide
    add(st, noise(8) + st, 2.2)                                                                                           # honed stone
    Image.fromarray((np.vstack(out + deep) * 255).astype(np.uint8)).save(f'{OUT}/detail.webp', quality=88)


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
    name, a = item
    img = read_hdr(get(files(a)['hdri']['1k']['hdr']['url'], f'{a}.hdr'))
    img = np.minimum(img, 60)
    img = img.reshape(128, 4, 256, 4, 3).mean((1, 3))
    lum = (img @ [0.2126, 0.7152, 0.0722])
    img = img * (0.5 / lum[:80].mean())
    enc = np.clip((np.log2(np.maximum(img, 1e-4)) + 10) / 16, 0, 1)
    Image.fromarray((enc * 255).astype(np.uint8)).save(f'{OUT}/env_{name}.webp', quality=90)
    return name


def one_pack(name):
    if os.path.isdir(f'{SRC}/{name}'): return name
    B = 'https://files.makehumancommunity.org'
    url = f'{B}/functional/faceunits01.zip' if name == 'faceunits01' else f'{B}/asset_packs/makehuman_system_assets/{name}.zip' if name.startswith('makehuman') else f'{B}/asset_packs/{name}/{name}_cc0.zip'
    zipfile.ZipFile(get(url, name + '.zip')).extractall(f'{SRC}/{name}')
    return name


if __name__ == '__main__':
    what = sys.argv[1:] or ['tex', 'hdri', 'people']
    if 'tex' in what: detail()
    with ThreadPoolExecutor(6) as ex:
        if 'tex' in what: print(list(ex.map(one_tex, TEX.items())))
        if 'hdri' in what: print(list(ex.map(one_hdri, HDRI.items())))
        if 'people' in what: print(list(ex.map(one_pack, PACKS)))
