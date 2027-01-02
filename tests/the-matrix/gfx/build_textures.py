"""Build the shared PBR texture library.

    pip install --target /tmp/py numpy scipy pillow
    PYTHONPATH=/tmp/py python3 tests/the-matrix/gfx/build_textures.py [id ...]

Writes games/the-matrix/assets/gfx/tex/<set>_{c,n,o}.webp, assets/gfx/CREDITS.md and gfx/texmanifest.js.
  _c  albedo, sRGB (alpha = cut-out mask where present)
  _n  R,G = tangent normal x,y (OpenGL, +Y up) scaled by the manifest's `nk`; B = height
  _o  R = ambient occlusion, G = roughness, B = metalness
"""
import io, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *
import procedural as P

# Post-process hooks -------------------------------------------------------

def slabs(k=2, grout=1.5, depth=0.5, vary=0.06, col=None, seed=5, offset=False):
    """Cut a continuous surface into k x k slabs with grout lines and per-slab variation."""
    def f(m):
        N = m['c'].shape[0]
        x, y = grid(N)
        row = (y * k).astype(int)
        xx = (x + (row % 2) * 0.5 / k) % 1 if offset else x
        tx = (xx * k).astype(int) % k
        rng = np.random.default_rng(seed)
        var = rng.uniform(-1, 1, (k, k)).astype(np.float32)[row, tx]
        sh = rng.integers(0, N, (k, k, 2))
        # shift content per slab so neighbours differ
        yy, xg = np.mgrid[0:N, 0:N]
        sy, sx = (yy + sh[row, tx, 0]) % N, (xg + sh[row, tx, 1]) % N
        for key in ('c', 'n', 'r', 'h', 'ao'):
            if m.get(key) is not None:
                m[key] = m[key][sy, sx]
        gx = np.abs(((xx * k + 0.5) % 1) - 0.5) / k * N
        gy = np.abs(((y * k + 0.5) % 1) - 0.5) / k * N
        d = np.minimum(gx, gy)
        g = 1 - sstep(grout * 0.5, grout * 1.5, d)
        c = m['c'] * (1 + vary * var[..., None])
        gc = hexc(col) if col else c.mean((0, 1)) * 0.45
        m['c'] = np.clip(c * (1 - g[..., None]) + gc * g[..., None], 0, 1)
        gh = sstep(0, grout * 2.5, d)
        m['n'] = blend_normals(m['n'], normal_from_height(gh, 1.5 * depth * 2))
        m['h'] = np.clip(0.5 + (m['h'] - 0.5) * 0.5 + 0.3, 0, 1) * (1 - depth * (1 - gh))
        m['r'] = np.clip(m['r'] + var * 0.02 + g * 0.5, 0, 1)
        m['ao'] = m['ao'] * (1 - 0.5 * g)
        return m
    return f


def stains(amount=0.3, seed=3, col=(0.75, 0.68, 0.58), rough=0.1):
    def f(m):
        N = m['c'].shape[0]
        s = sstep(0.4, 0.95, fbm(N, seed, 3, 7, 0.65))
        s2 = sstep(0.6, 0.9, fbm(N, seed + 1, 10, 5, 0.6))
        t = np.clip(s + 0.5 * s2, 0, 1)[..., None] * amount
        m['c'] = m['c'] * (1 - t + t * np.array(col, np.float32) * 0.6)
        m['r'] = np.clip(m['r'] + t[..., 0] * rough, 0, 1)
        return m
    return f


def tatami_layout(m):
    """Two 0.9 x 1.8 m mats side by side with cloth borders."""
    N = m['c'].shape[0]
    x, y = grid(N)
    right = x >= 0.5
    m['c'] = np.where(right[..., None], np.roll(m['c'], N // 3, 0) * 0.96, m['c'])
    bx = np.minimum(np.abs(((x * 2 + 0.5) % 1) - 0.5) / 2, 1)
    border = 1 - sstep(0.016, 0.018, bx)
    by = np.abs(((y + 0.5) % 1) - 0.5)
    seam = 1 - sstep(0.001, 0.004, by)
    weave = 0.5 + 0.5 * np.sin(y * N * 1.3) * np.sin(x * N * 1.3)
    cloth = hexc('#1f2a24') * (0.8 + 0.4 * weave[..., None])
    m['c'] = (m['c'] * (1 - border[..., None]) + cloth * border[..., None]) * (1 - 0.5 * seam[..., None])
    edge = sstep(0.0, 0.03, bx) * sstep(0.0, 0.012, by)
    m['h'] = np.clip(edge * 0.7 + m['h'] * 0.3, 0, 1)
    m['n'] = blend_normals(m['n'], normal_from_height(blur(edge, 2), 6))
    m['ao'] = m['ao'] * (0.55 + 0.45 * edge)
    m['r'] = m['r'] * (1 - border) + 0.8 * border
    return m


def seams_tar(m):
    N = m['c'].shape[0]
    x, y = grid(N)
    w = (fbm(N, 8, 8, 4) - 0.5) * 0.01
    d = np.abs((((x + w) * 2 + 0.5) % 1) - 0.5) / 2
    lap = 1 - sstep(0.004, 0.012, d)
    m['c'] = m['c'] * (1 - 0.35 * lap[..., None])
    m['r'] = m['r'] - 0.3 * lap
    m['h'] = np.clip(m['h'] * 0.7 + lap * 0.3, 0, 1)
    m['n'] = blend_normals(m['n'], normal_from_height(blur(lap, 2), 4))
    return m


def folds(m):
    """Soft vertical drape in the curtain cloth."""
    N = m['c'].shape[0]
    x, y = grid(N)
    w = fbm(N, 9, 1, 2)
    f = 0.5 + 0.5 * np.sin(2 * np.pi * (x * 5 + (w - 0.5) * 0.25))
    f2 = 0.5 + 0.5 * np.sin(2 * np.pi * (x * 11 + 0.3 + (w - 0.5) * 0.4))
    h = 0.75 * f + 0.25 * f2
    m['n'] = blend_normals(m['n'], normal_from_height(h, 30))
    m['c'] = m['c'] * (0.82 + 0.25 * h[..., None])
    m['ao'] = 0.7 + 0.3 * h
    m['h'] = h
    return m


# Recipes -------------------------------------------------------------------
# src, size (metres per tile), res, col (target mean), sat, con (contrast), keep, flat,
# r (roughness range lo,hi or mean), m (metal multiplier/const), nk (normal strength), post, kb budget
def R(src, size, res=768, **kw):
    return dict(src=src, size=size, res=res, **kw)


RECIPES = {
    'concrete': R('ph:concrete_wall_008', 2.7, 1024, col='#8a8884', keep=0.5, con=1.25, r=(0.7, 0.95), nk=1.5),
    'concrete_dark': R('ph:hangar_concrete_floor', 2.5, 768, col='#4a4a48', keep=0.5, con=1.1, r=(0.55, 0.9)),
    'concrete_rough': R('ph:concrete_floor_02', 2.4, 768, col='#77746e', keep=0.6, r=(0.75, 1.0), flat=0.4, kb=260),
    'asphalt': R('ph:asphalt_02', 3.0, 1024, col='#404040', keep=0.4, con=0.85, r=(0.7, 0.95), kb=330),
    'pavement': R('ph:concrete_pavement_03', 3.6, 1024, col='#77756f', keep=0.5, r=(0.7, 0.95)),
    'brick': R('ph:red_brick', 1.6, 1024, sat=0.75, col='#7a5446', keep=1.0, r=(0.75, 0.95)),
    'brick_dark': R('ph:brick_wall_001', 3.0, 1024, col='#4e403a', keep=0.8, sat=0.8, r=(0.75, 0.95), kb=300),
    'brick_painted': R('ph:whitewashed_brick', 2.0, 768, col='#a9a79c', keep=0.3, r=(0.6, 0.9)),
    'plaster': R('ph:painted_plaster_wall', 2.0, 768, col='#b4b2aa', keep=0.2, r=(0.7, 0.9)),
    'plaster_peeling': R('ph:damaged_plaster', 2.2, 1024, col='#8f8a7c', keep=0.8, sat=0.8, r=(0.7, 0.95)),
    'plaster_dirty': R('ph:worn_plaster_wall', 2.4, 1024, col='#85806f', keep=0.8, r=(0.7, 0.95)),
    'wallpaper': R(P.wallpaper, 0.8, 768),
    'wallpaper_old': R(P.wallpaper_old, 1.6, 1024),
    'ceiling_tile': R('acg:OfficeCeiling001', 3.6, 1024, col='#b8b8b2', r=(0.8, 0.95), nometal=1),
    'carpet': R('acg:Carpet012', 1.2, 512, col='#5a5e60', keep=0.3, r=(0.9, 1.0)),
    'carpet_dirty': R('acg:Carpet016', 1.7, 768, col='#5e5446', keep=0.3, con=1.6, r=(0.9, 1.0), post=stains(0.55, 4)),
    'wood_floor': R('ph:wood_floor_worn', 2.0, 1024, col='#6e5038', keep=1.0, sat=0.85, r=(0.3, 0.6)),
    'wood_dark': R('ph:walnut_veneer', 1.2, 768, col='#3e2a1e', keep=1.0, con=1.3, r=(0.3, 0.45)),
    'wood_light': R('ph:oak_veneer_01', 1.2, 768, col='#a88a66', keep=1.0, sat=0.85, r=(0.4, 0.6)),
    'wood_worn': R('ph:weathered_planks', 2.0, 768, col='#5e5246', keep=1.0, r=(0.65, 0.95)),
    'tatami': R('acg:Tatami001', 1.8, 1024, col='#a39a72', keep=0.6, con=1.2, r=(0.6, 0.8), post=tatami_layout),
    'paper_screen': R(P.paper, 1.0, 512),
    'marble': R('acg:Marble012', 2.4, 1024, col='#b9b8b4', keep=0.5, con=0.7, r=(0.12, 0.22), post=slabs(2, 1.2, 0.4, 0.03)),
    'marble_dark': R('acg:Marble009', 2.4, 1024, col='#2c3532', keep=1.0, con=0.9, r=(0.1, 0.2), post=slabs(2, 1.2, 0.4, 0.08, '#151a18')),
    'granite': R('ph:granite_tile', 2.3, 1024, col='#5f6260', keep=0.5, r=(0.15, 0.35)),
    'stone_tile': R('ph:large_grey_tiles', 3.0, 1024, col='#77756e', keep=0.6, r=(0.45, 0.75)),
    'tile_white': R('acg:Tiles107', 1.2, 768, col='#c9cbc6', keep=0.3, r=(0.1, 0.7)),
    'tile_green': R('acg:Tiles032', 1.2, 768, col='#3f5a4c', keep=0.8, r=(0.12, 0.7), post=stains(0.35, 7, rough=0.3)),
    'tile_dirty': R('acg:Tiles141', 2.0, 1024, col='#9a9684', keep=0.6, r=(0.2, 0.55), post=stains(0.4, 8, rough=0.3)),
    'tile_check': R(P.checker, 1.2, 768),
    'terrazzo': R('acg:Terrazzo013', 1.5, 768, col='#8e8b84', keep=0.5, sat=0.6, r=(0.2, 0.35)),
    'linoleum': R(P.linoleum, 1.2, 768),
    'metal_brushed': R('acg:Metal009', 1.0, 512, col='#a4a6a8', r=(0.28, 0.45), metal=1.0),
    'metal_dark': R('ph:metal_plate_02', 2.0, 1024, col='#5c5f63', keep=0.6, r=(0.35, 0.7), metal=0.8),
    'metal_rust': R('ph:rusty_metal_04', 2.0, 768, col='#5a4234', keep=1.0, r=(0.55, 0.95)),
    'metal_painted': R('ph:green_metal_rust', 1.5, 768, col='#7c807c', keep=0.25, con=1.2, r=(0.4, 0.65), nometal=1),
    'metal_grate': R(P.grate, 0.5, 512),
    'metal_diamond': R('acg:DiamondPlate008C', 0.6, 512, col='#808386', keep=0.3, r=(0.35, 0.6)),
    'polished': R(P.smudge, 1.0, 512),
    'corrugated': R('ph:corrugated_iron', 1.12, 768, col='#80837f', keep=0.5, r=(0.4, 0.7), metal=0.7),
    'roof_tar': R('ph:tarred_gravel', 2.5, 768, col='#353534', keep=0.3, r=(0.6, 0.95), post=seams_tar),
    'roof_gravel': R('ph:gravel_floor_02', 2.0, 768, col='#6e6c68', keep=0.5, r=(0.8, 1.0), kb=220),
    'leather': R('ph:brown_leather', 0.5, 512, col='#808080', keep=0.0, con=1.0, r=(0.35, 0.6)),
    'fabric': R('ph:rough_linen', 0.4, 512, col='#8c8c8c', r=(0.85, 1.0)),
    'fabric_office': R('acg:Fabric030', 0.5, 512, col='#5d6466', con=1.3, r=(0.9, 1.0)),
    'curtain': R('ph:velour_velvet', 1.2, 512, col='#6a5a50', keep=0.2, r=(0.8, 0.95), nometal=1, post=folds),
    'plastic': R(P.plastic, 0.5, 256),
    'rubber': R(P.rubber, 0.5, 256),
    'cardboard': R('acg:Cardboard005', 0.5, 512, col='#8e7254', keep=0.5, r=(0.8, 0.95)),
    'glass_dirt': R(P.glass_dirt, 1.5, 512),
    'rock': R('ph:rock_face_03', 3.0, 1024, col='#5f5b56', keep=0.6, r=(0.7, 0.95), kb=300),
    'dirt': R('ph:dirt', 2.5, 768, col='#54493e', keep=0.8, r=(0.85, 1.0)),
    'scorched': R('ph:burned_ground_01', 2.5, 768, col='#2e2b29', keep=0.7, r=(0.8, 1.0)),
    'organic': R(P.organic, 2.0, 1024),
    'flesh_pod': R(P.flesh_pod, 1.5, 768),
    'foliage': R(P.foliage, 1.5, 768, kb=240),
    'screen': R(P.screen, 0.4, 512, only='c'),
    'water': R(P.water, 4.0, 512, only='n'),
}


def encode(a, budget, qmax=82, qmin=40):
    """Highest WebP quality that fits the byte budget."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    best = None
    for q in (qmax, 72, 62, 52, qmin):
        if q > qmax:
            continue
        b = io.BytesIO()
        im.save(b, 'WEBP', quality=q, method=4, alpha_quality=70)
        best = b.getvalue()
        if len(best) <= budget:
            break
    return best


def build(key):
    rc = RECIPES[key]
    src = rc['src']
    N = 1024
    m = load_source(src, N) if isinstance(src, str) else src(N if rc['res'] > 512 else 512)
    N = m['c'].shape[0]
    if m['h'] is None:
        m['h'] = norm01(blur(luma(m['c']), 2))
    m['h'] = norm01(m['h'], 0.5, 99.5) if isinstance(src, str) else np.clip(m['h'], 0, 1)
    if m['n'] is None:
        m['n'] = normal_from_height(m['h'], 4)
    if m['ao'] is None:
        m['ao'] = ao_from_height(m['h'], 6, 1.5)
    if m['r'] is None:
        m['r'] = np.full((N, N), 0.7, np.float32)
    if isinstance(src, str):
        c = m['c']
        if rc.get('flat'):
            c = flatten(c, rc['flat'])
        m['c'] = recolor(c, rc.get('col'), rc.get('sat', 1.0), rc.get('con', 1.0), rc.get('keep', 0.0))
        if 'r' in rc:
            lo, hi = rc['r']
            r = m['r']
            p0, p1 = np.percentile(r, [2, 98])
            m['r'] = lo + (hi - lo) * np.clip((r - p0) / max(p1 - p0, 0.02), 0, 1) if p1 - p0 > 0.02 else np.full_like(r, (lo + hi) / 2)
        if rc.get('nometal'):
            m['m'] = None
        elif 'metal' in rc:
            m['m'] = np.full((N, N), rc['metal'], np.float32) if m['m'] is None or m['m'].mean() < 0.2 else np.clip(m['m'] * rc['metal'] / max(m['m'].mean(), 1e-3), 0, 1)
        if m['m'] is not None and m['m'].mean() < 0.1:
            m['m'] = None
    if rc.get('post'):
        m = rc['post'](m)
    res = rc['res']
    kb = rc.get('kb', {1024: 230, 768: 140, 512: 70, 256: 20}[res]) * 1024
    only = rc.get('only', 'cno')
    out = os.path.join(OUT, 'tex', key)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    total = 0
    c = np.clip(resize(m['c'], res), 0, 1)
    lin = to_lin(c)
    if m.get('a') is not None:
        w = resize(m['a'], res)[..., None]
        avg = (lin * w).sum((0, 1)) / w.sum()
    else:
        avg = lin.mean((0, 1))
    info = dict(size=rc['size'], avg=[round(float(v), 4) for v in avg], rough=round(float(m['r'].mean()), 3),
                metal=round(float(m['m'].mean()), 3) if m['m'] is not None else 0, maps=only, res=res)

    def put(suffix, data):
        nonlocal total
        open(f'{out}_{suffix}.webp', 'wb').write(data)
        total += len(data)
    if 'c' in only:
        put('c', encode(np.dstack([c, np.clip(resize(m['a'], res), 0, 1)]) if m.get('a') is not None else c, kb * 0.5))
    if 'n' in only:
        nres = res if res <= 512 else (768 if res == 1024 else 512)
        if key in ('brick', 'brick_dark', 'asphalt', 'rock', 'organic', 'metal_dark'):
            nres = res
        n = resize(m['n'], nres)
        h = np.clip(resize(m['h'], nres), 0, 1)
        # stretch weak normals over the 8-bit range; the shader undoes it
        ext = float(np.percentile(np.abs(n[..., :2]), 99.5))
        gain = float(np.clip(0.8 / max(ext, 1e-3), 1.0, 8.0))
        info['nk'] = round(rc.get('nk', 1.0) / gain, 4)
        put('n', encode(np.dstack([n[..., 0] * gain * 0.5 + 0.5, n[..., 1] * gain * 0.5 + 0.5, h]), kb * 0.36, 80, 45))
    if 'o' in only:
        ores = 512 if res >= 768 else 256
        mm = m['m'] if m['m'] is not None else np.zeros_like(m['r'])
        o = np.dstack([resize(m['ao'], ores), resize(m['r'], ores), resize(mm, ores)])
        put('o', encode(o, kb * 0.16, 75, 40))
    print(f'{key:18s} {res:5d} {total / 1024:6.0f} KiB  avg={info["avg"]} r={info["rough"]} m={info["metal"]}', flush=True)
    return key, info, total


def noise_tex():
    """Shared tileable noise: R macro fbm, G mid fbm, B warped cellular blotches."""
    N = 512
    r = fbm(N, 201, 3, 7, 0.55)
    g = fbm(N, 202, 8, 6, 0.6)
    f1, f2, _ = worley(N, 8, 203)
    b = norm01(warp(f1, (r - 0.5) * 80, (g - 0.5) * 80) * 0.6 + fbm(N, 204, 5, 5) * 0.6)
    return save(np.dstack([r, g, b]), os.path.join(OUT, 'noise.webp'), 88)


def main(keys):
    man_path = os.path.join(REPO, 'games/the-matrix/gfx/texmanifest.js')
    man = {}
    if keys and os.path.exists(man_path):
        t = open(man_path).read()
        man = json.loads(t[t.index('{'):t.rindex('}') + 1])
    todo = keys or list(RECIPES)
    with ThreadPoolExecutor(4) as ex:
        for k, info, _ in ex.map(build, todo):
            man[k] = info
    man = {k: man[k] for k in RECIPES if k in man}
    if not keys:
        noise_tex()
        for f in os.listdir(os.path.join(OUT, 'tex')):
            if f.rsplit('_', 1)[0] not in RECIPES:
                os.remove(os.path.join(OUT, 'tex', f))
    with open(man_path, 'w') as f:
        f.write('// Generated by tests/the-matrix/gfx/build_textures.py. Do not edit.\n')
        f.write('// size: metres per tile; avg: mean linear albedo; nk: normal decode scale.\n')
        f.write('export const TEX = {\n' + ',\n'.join(f'  {k}: {json.dumps(v)}' for k, v in man.items()) + '\n};\n')
    lines = ['# Credits: gfx assets', '',
             'All scanned textures below are released under CC0 1.0 (public domain). They were resized, recoloured and repacked by',
             '`tests/the-matrix/gfx/build_textures.py`. Every other texture, the skies and the generated code glyphs are original procedural work.', '',
             '| Texture set | Source | Author | Licence |', '| --- | --- | --- | --- |']
    for k, rc in RECIPES.items():
        if isinstance(rc['src'], str):
            i = source_info(rc['src'])
            lines.append(f'| {k} | [{i["site"]}: {i["name"]}]({i["url"]}) | {i["authors"]} | CC0 1.0 |')
    extra = os.path.join(HERE, 'credits_extra.md')
    if os.path.exists(extra):
        lines += ['', open(extra).read().strip()]
    open(os.path.join(OUT, 'CREDITS.md'), 'w').write('\n'.join(lines) + '\n')
    tot = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
    print(f'total {tot / 2 ** 20:.2f} MiB')


if __name__ == '__main__':
    main(sys.argv[1:])
