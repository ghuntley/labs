#!/usr/bin/env python3
"""Builds the PBR material library and the lighting probes.
    python3 tests/shrek-the-third/gfx/textures.py [ids...] [--skies] [--sheet out.jpg]
Per material: assets/gfx/tex/<id>.webp albedo (sRGB, occlusion folded in)
              assets/gfx/tex/<id>_n.webp  R,G normal x,y (OpenGL), B height (1 at the surface).
Roughness is fitted per material as a + b*height + c*luma and written to gfx/baked.js."""
import os, sys, json, math, re
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import GAME, SRC, maps, hdri, credit, is_acg
import proc as P

OUT = f'{GAME}/assets/gfx'
os.makedirs(OUT + '/tex', exist_ok=True); os.makedirs(OUT + '/sky', exist_ok=True)

# id: (source, metres per tile, size, target mean colour, keep (0 recolour .. 1 original hue), contrast, extra)
T = {
    'cobble':             ('cobblestone_floor_08', 2.6, 1024, '#a89880', .35, 1.0, {}),
    'flagstone':          ('monastery_stone_floor', 3.0, 1024, '#a39580', .5, .9, {}),
    'castle_stone':       ('sandstone_blocks_05', 1.8, 1024, '#b8a88e', .4, 1.0, {}),
    'castle_stone_mossy': ('mossy_stone_wall', 3.0, 1024, '#7d7a5c', 1.0, 1.0, {}),
    'stone_rough':        ('rustic_stone_wall', 2.6, 1024, '#8f8270', .6, 1.0, {}),
    'marble':             ('Marble014', 2.0, 512, '#e6dccb', .6, 1.6, {'r': (.12, .3)}),
    'marble_check':       ('Tiles074', 2.4, 1024, '#a89880', .5, .6, {'r': (.15, .35)}),
    'brick':              ('medieval_red_brick', 2.4, 1024, '#9a5440', .8, 1.0, {}),
    'plaster':            ('plastered_wall_04', 3.0, 512, '#e8dcc4', .2, .8, {}),
    'stucco':             ('clay_plaster', 2.5, 512, '#e2c9a0', .3, .8, {}),
    'plaster_cracked':    ('worn_cracked_plaster', 3.0, 1024, '#c4b294', .5, .9, {}),
    'timber':             ('rough_wood', 1.2, 512, '#6e4a2e', .4, 1.1, {'r': (.6, .85)}),
    'planks':             ('Planks037A', 2.0, 1024, '#8a5e3a', .6, 1.0, {'r': (.5, .8)}),
    'planks_worn':        ('weathered_brown_planks', 2.0, 1024, '#7a6450', .6, 1.0, {}),
    'deck':               ('wood_floor_worn', 2.4, 1024, '#8c6444', .6, 1.2, {'r': (.5, .8)}),
    'parquet':            ('diagonal_parquet', 2.6, 1024, '#a8703c', .8, 1.0, {'r': (.25, .45)}),
    'wood_carved':        ('proc:wood_carved:Wood066', 1.2, 512, '#6a4026', .7, 1.0, {}),
    'wood_painted':       ('white_planks_clean', 2.0, 512, '#d8d2c6', .1, 1.3, {'r': (.4, .7)}),
    'bark':               ('Bark014', 1.6, 512, '#6a5240', .6, 1.15, {'r': (.7, .95)}),
    'thatch':             ('ThatchedRoof001A', 2.0, 1024, '#b08a50', .5, 1.1, {'r': (.75, .95)}),
    'roof_tile':          ('clay_roof_tiles_02', 3.0, 1024, '#b0583a', .8, 1.0, {'rot': 1}),
    'roof_slate':         ('roof_slates_03', 3.0, 1024, '#5a6078', .3, 1.5, {'r': (.45, .75)}),
    'shingles':           ('roof_09', 3.0, 1024, '#7a5c44', .5, 1.1, {}),
    'grass':              ('Grass004', 2.5, 1024, '#62763a', .6, 1.05, {'r': (.72, .95)}),
    'meadow':             ('proc:meadow:Grass001', 3.0, 1024, '#70843e', .6, 1.0, {'r': (.72, .95)}),
    'dirt':               ('dirt_floor', 3.0, 1024, '#8a6a48', .6, 1.0, {}),
    'mud':                ('brown_mud_03', 2.5, 512, '#5a4028', .6, 1.0, {'r': (.18, .6)}),
    'forest_floor':       ('forest_leaves_04', 2.5, 1024, '#7a5a38', .9, 1.0, {}),
    'sand':               ('dense_sand', 3.0, 512, '#d2b088', .5, 1.0, {}),
    'sand_wet':           ('damp_beach_sand_02', 3.0, 512, '#9a7c5c', .5, 1.3, {'r': (.25, .45)}),
    'gravel':             ('gravel_floor', 2.5, 512, '#a09078', .6, 1.0, {'r': (.7, .95)}),
    'rock':               ('rock_face_03', 3.5, 1024, '#8c7c6c', .5, 1.0, {}),
    'cliff':              ('cliff_side', 6.0, 1024, '#a08068', .6, 1.0, {}),
    'moss':               ('Moss002', 1.5, 512, '#5e7434', .7, 1.0, {'r': (.75, .95)}),
    'leaves':             ('proc:leaves', 1.5, 512, None, 1, 1, {}),
    'hay':                ('proc:hay', 1.2, 512, None, 1, 1, {}),
    'iron':               ('Metal046A', 1.0, 512, '#5a5a5e', .3, 1.2, {'r': (.35, .6)}),
    'steel':              ('Metal009', 1.0, 256, '#b4b8bc', .2, 1.0, {'r': (.22, .38)}),
    'gold':               ('Metal048A', 1.0, 256, '#f2c46a', .6, 1.0, {'r': (.18, .32)}),
    'brass':              ('Metal048C', 1.0, 256, '#c8a050', .5, 1.0, {'r': (.28, .45)}),
    'copper':             ('Metal058A', 1.0, 256, '#c87850', .5, 1.0, {'r': (.28, .48)}),
    'chainmail':          ('Chainmail004', .3, 512, '#9a9ca0', .2, 1.0, {'r': (.3, .6)}),
    'linen':              ('rough_linen', .5, 512, '#d8ccb4', .1, 1.0, {'r': (.8, .98)}),
    'velvet':             ('velour_velvet', .6, 256, '#7c2430', .3, 1.0, {}),
    'brocade':            ('proc:brocade', .6, 512, None, 1, 1, {}),
    'carpet_royal':       ('proc:carpet_royal:Carpet016', 1.6, 512, None, 1, 1, {}),
    'tapestry':           ('proc:tapestry', 2.5, 512, None, 1, 1, {}),
    'canvas':             ('hessian_380', .6, 512, '#b8a080', .3, 1.0, {'r': (.8, .98)}),
    'sail':               ('proc:sail:rough_linen', 4.0, 512, '#e0d4b8', .1, 1.0, {}),
    'rope':               ('Rope001', .25, 256, '#b89a68', .5, 1.0, {}),
    'leather':            ('brown_leather', .6, 512, '#6a4028', .5, 1.0, {'r': (.4, .65)}),
    'wicker':             ('Wicker010A', .5, 512, '#b08450', .6, 1.0, {}),
    'parchment':          ('proc:parchment', 1.0, 256, None, 1, 1, {}),
    'wallpaper':          ('proc:wallpaper', 1.2, 512, None, 1, 1, {}),
    'gingerbread':        ('proc:gingerbread', .5, 512, None, 1, 1, {}),
    'icing':              ('proc:icing', .5, 256, None, 1, 1, {}),
    'wax':                ('proc:wax', .3, 256, None, 1, 1, {}),
    'ceramic':            ('proc:ceramic', .5, 256, None, 1, 1, {}),
    'glass':              ('proc:glass', 1.0, 256, None, 1, 1, {}),
    'stained_glass':      ('proc:stained_glass', 2.0, 512, None, 1, 1, {}),
    'mirror':             ('proc:mirror', 1.0, 128, None, 1, 1, {}),
    'water':              ('proc:water', 4.0, 256, None, 1, 1, {}),
    'emissive':           ('proc:emissive', 1.0, 128, None, 1, 1, {}),
    # additions
    'wood_fine':          ('Wood066', 1.2, 512, '#7a4a2c', .7, 1.0, {'r': (.3, .5)}),
    'wood_light':         ('Wood049', 1.2, 512, '#b88a5a', .6, 1.0, {'r': (.45, .7)}),
    'wood_panel':         ('wooden_panels', 2.4, 512, '#6a4430', .6, 1.0, {'r': (.35, .6)}),
    'bark_birch':         ('proc:birch', 1.2, 512, None, 1, 1, {}),
    'autumn_leaves':      ('dry_decay_leaves', 2.5, 512, '#9a5a2a', 1.0, 1.0, {}),
    'stone_trim':         ('white_sandstone_blocks_02', 2.0, 512, '#cfc2a8', .3, .9, {'r': (.6, .85)}),
    'terracotta':         ('terracotta_floor_tiles', 2.4, 512, '#a0583a', .7, 1.0, {'r': (.4, .7)}),
    'gingham':            ('Fabric055', .5, 256, None, 1, 1, {}),
    'books':              ('proc:books', 1.0, 512, None, 1, 1, {}),
    'window':             ('proc:window', 1.0, 256, None, 1, 1, {}),
    'ash':                ('burned_ground_01', 3.0, 512, '#4a403a', .6, 1.0, {'r': (.75, .95)}),
    'snow':               ('snow_02', 3.0, 512, '#e8ecf2', .5, 1.0, {}),
}

# strength of normals rebuilt from height for procedural surfaces
BUMP = {'wood_carved': 10, 'leaves': 5, 'hay': 4, 'stained_glass': 4, 'water': 14, 'books': 5, 'window': 3, 'bark_birch': 4, 'gingerbread': 5, 'sail': 4}


def load(p, n, mode='RGB'):
    im = Image.open(p)
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im, np.float32); a = a / max(a.max(), 1)
        return np.asarray(Image.fromarray(a).resize((n, n), Image.LANCZOS))[..., None].repeat(3, 2) if mode == 'RGB' else np.asarray(Image.fromarray(a).resize((n, n), Image.LANCZOS))
    return np.asarray(im.convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255


def luma(c): return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722


def scan(src, n):
    m = maps(src)
    c = load(m['diff'], n); nor = load(m['nor'], n)
    if 'arm' in m:
        arm = load(m['arm'], n); ao, r = arm[..., 0], arm[..., 1]
    else:
        ao = load(m['ao'], n, 'L') if 'ao' in m else np.ones((n, n), np.float32)
        r = load(m['rough'], n, 'L') if 'rough' in m else np.full((n, n), .8, np.float32)
    if 'disp' in m: h = load(m['disp'], n, 'L')
    else: h = P.blur(luma(c) * .5 + ao * .5, 1.5)
    if 'alpha' in m:
        al = load(m['alpha'], n, 'L'); c = c * al[..., None]; h = h * al
    return dict(c=c * (.5 + .5 * ao[..., None]), n=nor, r=r, h=h)


def grade(c, target, keep, contrast):
    if target is None: return c
    t = P.hexc(target); l = luma(c)[..., None]; ml = max(float(l.mean()), .02)
    mean = c.reshape(-1, 3).mean(0)
    recol = t * (l / ml)
    kept = c * (t / np.maximum(mean, .02))
    o = recol * (1 - keep) + kept * keep
    o = t + (o - t) * contrast
    return np.clip(o, 0, 1)


def normal_from(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-dx, dy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * .5 + .5


def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


def resize(a, n):
    if a.shape[0] == n: return a
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BOX if n < a.shape[0] else Image.BICUBIC))
    return np.dstack([resize(a[..., i], n) for i in range(a.shape[2])])


def source_of(i):
    s = T[i][0]
    if s.startswith('proc:'):
        p = s.split(':'); return p[2] if len(p) > 2 else None
    return s


def build(i):
    src, tile, n, target, keep, con, ex = T[i]
    if src.startswith('proc:'):
        p = src.split(':'); fn = p[1]
        if fn == 'wood_carved':
            s = scan(p[2], n); d = P.wood_carved(n, grade(s['c'], target, keep, con))
        elif fn == 'meadow':
            s = scan(p[2], n); c, f = P.flowers_on(grade(s['c'], target, keep, con), n, count=420)
            d = dict(c=c, n=s['n'], r=s['r'], h=s['h'] + f * .5, scan=1)
        elif fn == 'carpet_royal':
            s = scan(p[2], n); f = luma(s['c']); f = (f - f.min()) / np.ptp(f); d = P.carpet_royal(n, f)
        elif fn == 'sail':
            s = scan(p[2], n // 4); d = P.sail(n, np.tile(grade(s['c'], target, keep, con), (4, 4, 1)))
        else:
            d = getattr(P, fn)(n)
        h = d['h'].astype(np.float32)
        if not d.get('scan'):
            h = (h - h.min()) / max(np.ptp(h), 1e-6)
            d['n'] = normal_from(h, BUMP.get(i, 2.0) * n / 512)
            d['h'] = h
    else:
        d = scan(src, n); d['c'] = grade(d['c'], target, keep, con); d['scan'] = 1
        if ex.get('rot'):
            d.update({k: np.ascontiguousarray(np.rot90(d[k])) for k in ('c', 'n', 'r', 'h')})
            N = d['n']; d['n'] = np.dstack([1 - N[..., 1], N[..., 0], N[..., 2]])
    c, nor, r, h = d['c'], d['n'], d['r'].astype(np.float32), d['h'].astype(np.float32)
    if d.get('scan'):
        # drop the broad swell, keep relief that reads up close
        h = h - P.blur(h, n / 8) * .6
        h = P.blur(h, n / 700)
        lo, hi = np.percentile(h, [1.5, 99.3]); h = np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1)
    if 'r' in ex:
        lo, hi = np.percentile(r, [2, 98]); a, b = ex['r']
        r = a + (b - a) * np.clip((r - lo) / max(hi - lo, 1e-3), 0, 1) if hi - lo > .02 else a + (b - a) * (1 - h)
    c = np.clip(c, 0, 1)
    img(c).save(f'{OUT}/tex/{i}.webp', quality=80, method=5)
    ns = min(n, 512)
    N = resize(nor, ns); H = resize(h, ns)
    img(np.dstack([N[..., 0], N[..., 1], H])).save(f'{OUT}/tex/{i}_n.webp', quality=82, method=5)
    # fit roughness ~ a + b*h + c*luma (linear luma, as the shader sees it)
    lin = c ** 2.2; L = luma(lin)
    X = np.stack([np.ones(h.size), h.ravel(), L.ravel()], 1)[::7]; y = r.ravel()[::7]
    A = X.T @ X + np.diag([0, 1e-2, 1e-3]) * len(y) * .05
    co = np.linalg.solve(A, X.T @ y)
    co[1:] = np.clip(co[1:], -3, 3); co[0] = y.mean() - co[1] * X[:, 1].mean() - co[2] * X[:, 2].mean()
    mean = lin.reshape(-1, 3).mean(0)
    return i, [tile, *[round(float(v), 4) for v in mean], *[round(float(v), 3) for v in co], round(float(r.mean()), 3)]


# ------------------------------------------------------------------ shared noise and detail
def noise_tex():
    n = 256
    a = P.noise(n, 4, 1, 5); b = P.noise(n, 8, 2, 4)
    d1, d2, _ = P.voronoi(n, 10, 3)
    cr = np.clip((d2 - d1) * 3, 0, 1)
    img(np.dstack([a, b, cr])).save(f'{OUT}/tex/noise.webp', quality=90, method=6)


def detail_tex():
    """Imperfections: R smudges, G scratches, B fine grain."""
    n = 512; r = P.rng(17)
    sm = P.noise(n, 5, 20, 5)
    S = 2; im = Image.new('L', (n * S, n * S), 0); d = ImageDraw.Draw(im)
    for _ in range(140):
        x, y = r.uniform(0, n * S, 2); a = r.uniform(0, 6.28); L = r.uniform(20, 160); bend = r.uniform(-.01, .01)
        pts = []
        for k in range(12):
            pts.append((x, y)); a += bend * 8; x += math.cos(a) * L / 12; y += math.sin(a) * L / 12
        v = int(r.uniform(80, 255))
        for ox in (-n * S, 0, n * S):
            for oy in (-n * S, 0, n * S): d.line([(px + ox, py + oy) for px, py in pts], fill=v, width=2)
    sc = P.arr(im, n)
    g = P.noise(n, 64, 21, 3)
    img(np.dstack([sm, np.clip(sc * 1.6, 0, 1), g])).save(f'{OUT}/tex/wear.webp', quality=85, method=6)


def water_tex():
    n = 512; x, y = P.grid(n); r = P.rng(77); h = np.zeros((n, n), np.float32)
    for i in range(90):
        f = r.uniform(2, 40); a = r.normal(.6, .9)
        fx, fy = round(math.cos(a) * f), round(math.sin(a) * f)
        if fx == 0 and fy == 0: continue
        ph = 2 * np.pi * (fx * x + fy * y) + r.uniform(0, 6.28)
        h += (1 - np.abs(np.sin(ph))) ** 2 / f ** 1.5 if i % 2 else np.sin(ph) / f ** 1.4
    h = (h - h.min()) / np.ptp(h)
    N = normal_from(h, 22)
    d1, d2, _ = P.voronoi(n, 14, 5)
    foam = np.clip(1 - (d2 - d1) * 2.5, 0, 1) * .6 + P.noise(n, 16, 6, 4) * .6
    img(np.dstack([N[..., 0], N[..., 1], np.clip(foam, 0, 1)])).save(f'{OUT}/tex/waves.webp', quality=88, method=6)


def cloud_tex():
    import shutil
    n = 512
    c = P.warp(P.spectral(n, 3.0, 11, lo=2), P.spectral(n, 3, 12, lo=2) * 30, P.spectral(n, 3, 13, lo=2) * 30)
    w1 = sum((1 - P.voronoi(n, k, 20 + k)[0]) / (i + 1) for i, k in enumerate((6, 12, 24)))
    img(np.dstack([P.norm01(c), P.norm01(w1 + .3 * c), P.norm01(P.spectral(n, 2.2, 14, lo=4, aniso=(4, 1)))])).save(f'{OUT}/tex/cloud.webp', quality=88, method=6)
    # volumetric cumulus rendered in Blender for another game in this repository (tests/enders-game/art/clouds.py)
    src = os.path.join(GAME, '../enders-game/assets/tex/puffs.webp')
    if os.path.exists(src): shutil.copy(src, f'{OUT}/tex/puffs.webp')


# ------------------------------------------------------------------ HDRI probes
SKIES = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'golden': 'belfast_sunset_puresky', 'dawn': 'qwantani_dawn_puresky',
         'overcast': 'kloofendal_overcast_puresky', 'night': 'qwantani_night_puresky', 'storm': 'overcast_soil_puresky',
         'hall': 'ballroom', 'chapel': 'afrikaans_church_interior', 'hearth': 'cabin', 'tavern': 'warm_bar', 'crypt': 'castle_zavelstein_cellar',
         'theatre': 'theater_01', 'studio': 'studio_small_09'}
ROOMS = {'hall', 'chapel', 'hearth', 'tavern', 'crypt', 'theatre', 'studio'}


def read_hdr(path):
    b = open(path, 'rb').read()
    i = b.index(b'\n\n') + 2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w)
    p = j + 1; out = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = b[p]; p += 1
                if n > 128: n -= 128; row += bytes([b[p]]) * n; p += 1
                else: row += b[p:p + n]; p += n
                x += n
            out[y, c] = np.frombuffer(row, np.uint8)
    e = out[:, 3].astype(np.int32)
    s = np.where(e > 0, np.ldexp(1.0, e - 136), 0).astype(np.float32)
    return np.stack([out[:, c] * s for c in range(3)], -1)


def sky(name):
    """512x256 equirect probe, normalised to mean 0.5, encoded sqrt(c/8). Sun rolled to u = 0.5."""
    a = read_hdr(hdri(SKIES[name]))
    H, W, _ = a.shape
    a = a.reshape(256, H // 256, 512, W // 512, 3).mean((1, 3))
    L = luma(a); room = name in ROOMS
    ref = L if room else L[:128]
    med = float(np.median(ref))
    k = .5 / float(np.minimum(ref, med * 12).mean()); a = a * k; L = L * k
    info = {}
    if not room:
        sm = P.blur(L[:128], 3); y, x = np.unravel_index(np.argmax(sm), sm.shape)
        a = np.roll(a, 256 - x, axis=1); L = luma(a)
        info['el'] = round(math.pi / 2 - (y + .5) / 256 * math.pi, 3)
        hor = np.minimum(a[116:126], 4).mean((0, 1)); a[128:] = hor * np.linspace(1, .3, 128)[:, None, None]
    a = np.minimum(a, 8 if room else 5)
    info['mean'] = [round(float(v), 3) for v in (a if room else a[:128]).reshape(-1, 3).mean(0)]
    info['zen'] = [round(float(v), 3) for v in a[:40].reshape(-1, 3).mean(0)]
    info['hor'] = [round(float(v), 3) for v in a[110:128].reshape(-1, 3).mean(0)]
    if room: info['room'] = 1
    img(np.sqrt(a / 8)).save(f'{OUT}/sky/{name}.webp', quality=88, method=6)
    return name, info


def read_baked():
    p = f'{GAME}/gfx/baked.js'
    if not os.path.exists(p): return {}, {}
    s = open(p).read()
    return json.loads(re.search(r'TEX = (.*?);\n', s, re.S)[1]), json.loads(re.search(r'SKY = (.*?);\n', s, re.S)[1])


def write_baked(tex, skies):
    rows = ',\n'.join(f'  "{k}": {json.dumps(tex[k])}' for k in T if k in tex)
    srows = ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in skies.items())
    open(f'{GAME}/gfx/baked.js', 'w').write('// Generated by tests/shrek-the-third/gfx/textures.py.\n'
        '// TEX: [metres per tile, mean linear r, g, b, roughness a + b*height + c*luma, mean roughness]\n'
        f'export const TEX = {{\n{rows}\n}};\n// SKY: HDRI probes normalised to mean 0.5, stored as sqrt(c / 8).\nexport const SKY = {{\n{srows}\n}};\n')


def credits():
    lines = ['# Credits: gfx', '', 'Scanned surfaces and HDRI lighting probes come from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), both released under CC0 1.0.',
             'They were regraded and repacked by `tests/shrek-the-third/gfx/textures.py`. Every other texture here is original procedural work made by the same script.', '',
             'Parts of the shader and post-processing code adapt techniques from other games in this repository (Eisenhorn, Diaspora, Hammer\'s Slammers). `tex/puffs.webp` holds cumulus clouds rendered in Blender by `tests/enders-game/art/clouds.py` in this repository.', '', '## Surfaces', '']
    for k in T:
        s = source_of(k)
        if s: lines.append(f'- `{k}`: {"ambientCG" if is_acg(s) else "Poly Haven"} [{s}]({credit(s)}) (CC0)')
    lines += ['', '## Lighting probes', ''] + [f'- `{k}`: Poly Haven [{v}]({credit(v)}) (CC0)' for k, v in SKIES.items()]
    open(f'{OUT}/CREDITS.md', 'w').write('\n'.join(lines) + '\n')


def sheet(path):
    ids = list(T); C = 10; S = 160
    im = Image.new('RGB', (C * S, ((len(ids) + C - 1) // C) * S)); d = ImageDraw.Draw(im)
    for i, k in enumerate(ids):
        x, y = i % C * S, i // C * S
        im.paste(Image.open(f'{OUT}/tex/{k}.webp').convert('RGB').resize((S, S)), (x, y)); d.rectangle((x, y, x + 110, y + 11), fill='black'); d.text((x + 2, y), k, fill='yellow')
    im.save(path, quality=85)


if __name__ == '__main__':
    args = sys.argv[1:]
    if '--sheet' in args: sheet(args[args.index('--sheet') + 1]); sys.exit()
    tex, skies = read_baked()
    ids = [a for a in args if a in T] or ([] if '--skies' in args or '--extra' in args else list(T))
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(maps, {source_of(i) for i in ids if source_of(i)}))
        if not args or '--skies' in args: list(ex.map(hdri, SKIES.values()))
    with ProcessPoolExecutor(4) as ex:
        tex.update(dict(ex.map(build, ids)))
        if not args or '--skies' in args: skies = dict(ex.map(sky, SKIES))
    if not args or '--extra' in args: noise_tex(); detail_tex(); water_tex(); cloud_tex()
    write_baked(tex, skies); credits()
    tot = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    print(f'{len(ids)} materials, assets/gfx = {tot / 1e6:.2f} MB')
