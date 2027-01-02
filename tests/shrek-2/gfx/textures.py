"""Builds the shared PBR texture library.

    pip install numpy pillow scipy opencv-python-headless
    python3 tests/shrek-2/gfx/textures.py [name ...]

Writes assets/gfx/tex/<name>.webp (colour), <name>_n.webp (R,G normal x,y; B height) and
<name>_m.webp (R occlusion, G roughness, B mask), plus gfx/texdata.js.
"""
import sys, os, json, re
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import GAME, OUT, CACHE
from texlib import *
import proc

# name: (source, size, options)
#   t target mean colour, s saturation, k contrast, f flatten broad blotches, hp high-pass relief,
#   rot quarter turns, r roughness range, ao occlusion folded into colour, ns normal strength, q quality
SETS = {
    'stone_wall': (proc.stone_wall, 1024, {}),
    'stone_castle': (proc.stone_castle, 1024, {}),
    'stone_dark': (proc.stone_dark, 1024, {}),
    'cobble': ('cobblestone_square', 1024, dict(t='#a39584', s=1.1, k=1.15, hp=.5)),
    'flagstone': (proc.flagstone, 1024, {}),
    'brick': ('Bricks097', 768, dict(t='#9a5a40', s=.95, k=1.05)),
    'marble': ('Marble014', 768, dict(t='#e4d8c4', s=1.0, k=1.0)),
    'marble_dark': ('Marble006', 512, dict(t='#3a3434', s=1.0, k=1.2)),
    'marble_check': (proc.marble_check, 1024, {}),
    'rock': ('rock_face_03', 1024, dict(t='#8a8074', s=.6, k=1.2, hp=.6)),
    'rock_mossy': ('Rock063', 768, dict(t='#6e7448', s=.85, k=1.0, hp=.6)),
    'rock_volcanic': ('Rock058', 768, dict(t='#3c3434', s=.8, k=1.3, hp=.5)),
    'sandstone': ('sandstone_blocks_05', 768, dict(t='#c8a67c', s=1.05, k=1.15)),
    'plaster': ('Plaster001', 512, dict(t='#d8d0c4', s=.3, k=1.0)),
    'plaster_rough': ('Plaster007', 768, dict(t='#cfc2ac', s=.5, k=1.1)),
    'stucco': ('white_stucco_02', 512, dict(t='#d8d0c4', s=.3, k=1.2)),
    'wallpaper': (proc.wallpaper, 512, {}),
    'roof_tile': ('clay_roof_tiles_03', 768, dict(t='#a06044', s=.85, k=1.2)),
    'roof_slate': ('RoofingTiles001', 768, dict(t='#5a6270', s=.8, k=1.0)),
    'roof_shingle': (proc.shingles, 768, {}),
    'thatch': ('reed_roof_04', 768, dict(t='#a88a58', s=1.05, k=1.1, hp=.5)),
    'tile_floor': ('Tiles143', 768, dict(t='#c8a888', s=1.0, k=1.2)),
    'wood_floor': ('wood_floor', 1024, dict(t='#8a5c38', s=1.1, k=1.3)),
    'wood_parquet': ('herringbone_parquet', 768, dict(t='#9a6a40', s=1.1, k=1.2)),
    'wood_dark': ('Wood066', 768, dict(t='#5a3820', s=1.0, k=1.2)),
    'wood_light': ('Wood058', 768, dict(t='#b08a60', s=1.0, k=1.3)),
    'wood_worn': ('WoodFloor041', 768, dict(t='#7a5a3e', s=1.0, k=1.0)),
    'wood_rough': ('rough_wood', 768, dict(t='#7a6450', s=1.3, k=1.0)),
    'wood_painted': (proc.wood_painted, 512, {}),
    'bark': ('bark_willow_02', 1024, dict(t='#6a5440', s=1.2, k=1.15, hp=.5)),
    'bark_pale': ('tree_bark_03', 512, dict(t='#aaa496', s=.25, k=1.1)),
    'wicker': ('Wicker010A', 512, dict(t='#b08a58', s=1.0, k=1.2)),
    'grass': ('Grass004', 1024, dict(t='#5c7a2a', s=1.15, k=1.15, f=.5, hp=.7)),
    'grass_dry': (proc.grass_dry, 512, {}),
    'dirt': ('Ground103', 1024, dict(t='#8a6a4a', s=1.15, k=1.2, f=.4, hp=.6)),
    'mud': ('brown_mud_03', 1024, dict(t='#5a4430', s=1.3, k=1.1, hp=.5)),
    'forest_floor': ('Ground068', 1024, dict(t='#5a5a2c', s=.85, k=1.1, f=.4, hp=.6)),
    'moss': ('Moss002', 768, dict(t='#56701e', s=1.0, k=1.1, f=.4, hp=.6)),
    'sand': ('Ground080', 768, dict(t='#d0b488', s=1.0, k=1.5, hp=.5)),
    'snow': ('Snow010A', 512, dict(t='#e4e8ee', s=.6, k=1.5)),
    'ice': ('Ice003', 512, dict(t='#a8c4d0', s=.8, k=.8)),
    'gravel': ('Gravel042', 768, dict(t='#9a8c7a', s=.9, k=1.2)),
    'hay': (proc.hay, 512, {}),
    'scorched': ('burned_ground_01', 512, dict(t='#3a322c', s=.8, k=1.1)),
    'foliage': (proc.foliage, 768, {}),
    'metal': ('Metal046A', 512, dict(t='#a0a0a0', s=0, k=1.5)),
    'rust': ('Rust009', 512, dict(t='#7a4426', s=.85, k=1.1)),
    'fabric': ('Fabric036', 512, dict(t='#c8c8c8', s=0, k=1.4)),
    'linen': ('rough_linen', 512, dict(t='#cfc8b8', s=.3, k=1.6)),
    'velvet': ('velour_velvet', 512, dict(t='#b0b0b0', s=0, k=1.5)),
    'carpet': (proc.carpet, 512, {}),
    'rug': (proc.rug, 768, {}),
    'brocade': (proc.brocade, 512, {}),
    'leather': ('Leather037', 512, dict(t='#6a4028', s=.8, k=1.5)),
    'rope': ('Rope001', 512, dict(t='#a88c60', s=1.0, k=1.1)),
    'gingerbread': (proc.gingerbread, 768, {}),
    'icing': (proc.icing, 512, {}),
    'candy': (proc.candy, 512, {}),
    'soft': (proc.soft, 256, {}),
    'parchment': ('Paper006', 512, dict(t='#d8c098', s=1.0, k=2.0)),
    'glass_stained': (proc.stained, 768, {}),
    'lava': ('Lava005', 768, dict(t='#6a2a18', s=1.0, k=1.1)),
}


def save(a, path, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=q, method=6)


def build(name):
    src, size, o = SETS[name]
    if callable(src):
        S = src()
        used = S.get('src', [])
        c, h, r, ao, nrm, m = S['c'], S['h'], S['r'], S.get('ao'), S.get('n'), S.get('m')
        if c.shape[0] != size:
            c, h, r, nrm = (resize(v.astype(np.float32), size) for v in (c, h, r, nrm))
            ao = resize(ao.astype(np.float32), size) if ao is not None else None
            m = resize(m.astype(np.float32), size) if m is not None else None
        fold = .45
    else:
        S = scan(src, size); used = [src]
        c = grade(S['c'], o.get('t'), o.get('s', 1), o.get('k', 1), flat=o.get('f', 0))
        nrm, r, ao, h, m = S['n'], S['r'], S['ao'], S['h'], None
        if h is None or h.std() < 1e-3:
            h = lum(c)
        hp = o.get('hp', .3)
        h = norm(h - blur(h, size / 10) * hp, 1, 99.3)
        if 'emit' in S:
            m = norm(lum(S['emit']), 5, 99.5)
        fold = .5
    if nrm is None:
        nrm = normals(h, .02)
    cav = cavity(h, size / 100, 2.5)
    ao = cav if ao is None else np.minimum(ao, .5 + .5 * cav)
    c = c * (1 - fold + fold * ao)[..., None]
    # roughness is stored around its own mean; each material maps it onto its range
    rm, rs = float(r.mean()), float(r.std())
    span = max(rs * 3, .08)
    rn = np.clip((r - rm) / (2 * span) + .5, 0, 1)
    os.makedirs(f'{OUT}/tex', exist_ok=True)
    base = f'{OUT}/tex/{name}'
    save(c, base + '.webp', o.get('q', 74))
    ns = {1024: 768, 768: 512, 512: 384, 256: 256}[size]
    hs = resize(blur(h, .6).astype(np.float32), ns)
    nn = resize(nrm.astype(np.float32), ns) * o.get('ns', 1)
    save(np.dstack([nn * .5 + .5, hs]), base + '_n.webp', 80)
    ms = 256 if size < 1024 else 384
    mm = resize(m.astype(np.float32), ms) if m is not None else np.zeros((ms, ms), np.float32)
    save(np.dstack([resize(ao.astype(np.float32), ms), resize(rn.astype(np.float32), ms), mm]), base + '_m.webp', 72)
    lin = (np.clip(c, 0, 1) ** 2.2).reshape(-1, 3).mean(0)
    info = {'avg': [round(float(v), 4) for v in lin], 'r': round(rm, 3), 'rs': round(span, 3), 'px': ns, 'h': round(float(h.mean()), 3)}
    if m is not None:
        info['m'] = 1
    kb = sum(os.path.getsize(base + e) for e in ('.webp', '_n.webp', '_m.webp')) // 1024
    print(f'{name:16s} {kb:5d} kB', flush=True)
    return name, info, used


if __name__ == '__main__':
    names = sys.argv[1:] or list(SETS)
    path = f'{GAME}/gfx/texdata.js'
    data, used = {}, {}
    upath = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sources.json')
    if sys.argv[1:] and os.path.exists(path):
        data = json.loads(re.search(r'= (\{.*\});', open(path).read(), re.S).group(1))
        used = json.load(open(upath)) if os.path.exists(upath) else {}
    with Pool(4) as p:
        for n, i, u in p.imap(build, names):
            data[n] = i; used[n] = u
    data = {n: data[n] for n in SETS if n in data}
    body = ',\n'.join(f'  "{n}": {json.dumps(v)}' for n, v in data.items())
    open(path, 'w').write('// Generated by tests/shrek-2/gfx/textures.py. avg: mean linear colour; r, rs: roughness mean and span; px: relief map size; h: mean height.\nexport const TEX = {\n' + body + '\n};\n')
    json.dump(used, open(upath, 'w'), indent=0)
    tot = sum(os.path.getsize(f'{OUT}/tex/{f}') for f in os.listdir(f'{OUT}/tex'))
    print(f'total {tot / 2 ** 20:.2f} MB')
