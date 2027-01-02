"""Builds the shared PBR library.
    python3 tests/shrek/gfx/materials.py [id ...]
Writes games/shrek/assets/gfx/tex/<id>.webp (base colour) and <id>_n.webp
(R, G = tangent normal X, Y in OpenGL convention; B = height, white on top),
and the table games/shrek/gfx/library.js."""
import sys, os, json, io
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage
import cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import scan, out, GAME
import gen

# id: source, tile (metres per repeat), relief (metres), kind, options
#   to: target mean colour (sRGB)   k: how strongly to pull toward it   sat, con: saturation, contrast
#   r: (low, high) roughness range   res: pixels   flat: share of broad swell removed   neutral: make tintable
#   cut: percentile that becomes the top of the relief
T = {
    'mud':          ('brown_mud_03', 2.0, .05, 'ground', dict(to='#5a4630', k=.8, r=(.28, .7), res=1024, wet=.5)),
    'dirt':         ('farm_soil', 2.2, .04, 'ground', dict(to='#7a5c40', k=.7, r=(.8, .97), res=1024)),
    'grass':        ('acg:Grass004', 2.0, .03, 'ground', dict(to='#56702a', k=.8, r=(.7, .92), res=1024)),
    'moss':         ('acg:Moss002', 1.4, .03, 'ground', dict(to='#56701f', k=.8, r=(.8, .95), res=512)),
    'forest_floor': ('forest_leaves_04', 2.0, .04, 'ground', dict(to='#6a5234', k=.6, sat=.85, r=(.75, .95), res=1024)),
    'sand':         ('sand_01', 2.0, .025, 'ground', dict(to='#c8b088', k=.7, r=(.8, .95), res=512)),
    'gravel':       ('rocky_gravel', 1.8, .04, 'ground', dict(to='#8a8072', k=.8, r=(.7, .92), res=512)),
    'path':         ('forrest_sand_01', 2.4, .035, 'ground', dict(to='#a48c6c', k=.8, con=.8, r=(.8, .97), res=1024)),
    'cobble':       ('cobblestone_floor_04', 2.0, .06, 'stone', dict(to='#8c8274', k=.7, r=(.55, .9), res=1024, flat=.2, cut=96)),
    'rock':         ('rock_boulder_dry', 2.6, .09, 'stone', dict(to='#8e877c', k=.8, r=(.7, .93), res=1024, flat=.4)),
    'cliff':        ('rock_face_03', 4.0, .16, 'stone', dict(to='#857c70', k=.8, r=(.72, .95), res=1024, flat=.3)),
    'basalt':       ('dark_rock', 3.0, .1, 'stone', dict(to='#3a3536', k=.8, con=1.3, r=(.6, .9), res=768, flat=.3)),
    'scorched':     ('burned_ground_01', 2.0, .04, 'ground', dict(to='#4a403a', k=.7, r=(.8, .97), res=512)),
    'stone_wall':   ('medieval_blocks_05', 2.4, .07, 'stone', dict(to='#9a8c78', k=.7, r=(.7, .95), res=1024, flat=.2, cut=95)),
    'stone_block':  ('medieval_blocks_03', 2.4, .05, 'stone', dict(to='#8f8576', k=.6, r=(.68, .93), res=1024, flat=.2, cut=90)),
    'stone_castle': ('castle_wall_varriation', 3.0, .08, 'stone', dict(to='#6e6a66', k=.8, r=(.7, .95), res=1024, flat=.2, cut=95)),
    'stone_white':  ('gen:ashlar', 2.4, .03, 'stone', dict(r=(.65, .9), res=1024, flat=0, cut=99)),
    'flagstone':    ('monastery_stone_floor', 2.4, .035, 'stone', dict(to='#857a6c', k=.6, r=(.5, .88), res=1024, flat=.2, cut=92)),
    'marble':       ('acg:Marble012', 2.0, .004, 'polish', dict(to='#d8d2c8', k=.5, r=(.12, .3), res=768, sss=.3)),
    'brick':        ('castle_brick_02_red', 1.8, .035, 'stone', dict(to='#8e5440', k=.5, r=(.7, .95), res=768, flat=.2, cut=93)),
    'plaster':      ('clay_plaster', 2.2, .015, 'plaster', dict(to='#b09a78', k=.9, con=1.6, r=(.8, .95), res=768)),
    'plaster_white': ('white_plaster_02', 2.0, .01, 'plaster', dict(to='#e6e0d2', k=.9, r=(.75, .92), res=512)),
    'roof_tile':    ('clay_roof_tiles_02', 2.5, .07, 'stone', dict(to='#9a5438', k=.7, sat=.85, r=(.6, .9), res=768, flat=.1)),
    'roof_slate':   ('roof_slates_03', 2.5, .04, 'stone', dict(to='#5a5e66', k=.7, r=(.45, .8), res=768, flat=.1)),
    'thatch':       ('reed_roof_04', 2.5, .07, 'fibre', dict(to='#a88c5c', k=.6, r=(.8, .97), res=1024, flat=.3)),
    'shingle':      ('roof_09', 3.0, .05, 'wood', dict(to='#6e5a48', k=.6, r=(.7, .93), res=768, flat=.1)),
    'bark':         ('bark_willow_02', 2.0, .07, 'bark', dict(to='#6e5e4c', k=.7, r=(.75, .97), res=1024, flat=.3)),
    'bark_moss':    ('bark_brown_02', 1.6, .06, 'bark', dict(to='#5e5a40', k=.5, r=(.78, .97), res=768, flat=.3)),
    'bark_red':     ('metasequoia_bark', 3.0, .1, 'bark', dict(to='#7a4a36', k=.6, r=(.78, .97), res=1024, flat=.3)),
    'bark_birch':   ('gen:birch_bark', 1.2, .015, 'bark', dict(r=(.55, .9), res=768, flat=0)),
    'bark_plane':   ('bark_platanus', 2.5, .02, 'bark', dict(to='#a8a294', k=.6, sat=.6, r=(.6, .85), res=768)),
    'wood_plank':   ('wood_planks', 1.8, .02, 'wood', dict(to='#86603c', k=.5, r=(.55, .85), res=1024, flat=.1, cut=90)),
    'wood_beam':    ('rough_wood', 1.2, .02, 'wood', dict(to='#6e5238', k=.8, r=(.65, .9), res=768)),
    'wood_rough':   ('old_planks_02', 2.0, .03, 'wood', dict(to='#7c6a54', k=.6, r=(.7, .95), res=1024, flat=.1, cut=92)),
    'wood_dark':    ('wood_table_worn', 1.0, .006, 'wood', dict(to='#4e3220', k=.7, r=(.35, .6), res=512)),
    'wood_painted': ('gen:wood_painted', 1.6, .02, 'paint', dict(r=(.45, .85), res=768, flat=0, cut=99)),
    'wicker':       ('gen:wicker', .5, .012, 'fibre', dict(r=(.55, .85), res=512, flat=0, cut=99)),
    'rope':         ('gen:rope', .12, .006, 'fibre', dict(r=(.85, .97), res=256, flat=0, cut=99)),
    'straw':        ('gen:straw', 1.0, .03, 'fibre', dict(r=(.7, .95), res=512, flat=0)),
    'hay':          ('gen:hay', 1.0, .03, 'fibre', dict(r=(.8, .97), res=512, flat=0)),
    'iron':         ('gen:iron', .6, .003, 'metal', dict(r=(.38, .62), res=512, metal=1, flat=0)),
    'iron_rust':    ('rust_coarse_01', 1.2, .008, 'metal', dict(r=(.6, .9), res=512, metal=.35)),
    'steel':        ('acg:Metal009', .6, .001, 'metal', dict(to='#b4b6ba', k=.6, r=(.22, .4), res=512, metal=1)),
    'gold':         ('gen:gold', .5, .002, 'metal', dict(r=(.18, .36), res=512, metal=1, flat=0)),
    'brass':        ('gen:brass', .5, .003, 'metal', dict(r=(.26, .46), res=512, metal=1, flat=0)),
    'copper':       ('gen:copper', .5, .003, 'metal', dict(r=(.24, .44), res=512, metal=1, flat=0)),
    'chainmail':    ('acg:Chainmail004', .25, .006, 'metal', dict(to='#8a8a8c', k=.5, r=(.3, .6), res=512, metal=1, flat=0)),
    'cloth':        ('cotton_jersey', .3, .002, 'cloth', dict(neutral=.8, r=(.85, .97), res=512)),
    'linen':        ('rough_linen', .35, .003, 'cloth', dict(neutral=.82, r=(.82, .96), res=512)),
    'burlap':       ('hessian_230', .35, .005, 'cloth', dict(to='#a08a64', k=.5, r=(.88, .98), res=512)),
    'velvet':       ('velour_velvet', .4, .002, 'velvet', dict(neutral=.7, r=(.8, .95), res=512)),
    'silk':         ('crepe_satin', .4, .001, 'silk', dict(neutral=.85, r=(.3, .45), res=256)),
    'leather':      ('brown_leather', .5, .003, 'leather', dict(to='#6a4228', k=.5, r=(.4, .65), res=512)),
    'parchment':    ('gen:parchment', .5, .001, 'paper', dict(r=(.65, .8), res=512, sss=.5, flat=0)),
    'wax':          ('gen:wax', .2, .002, 'wax', dict(r=(.3, .45), res=256, sss=1, flat=0)),
    'bone':         ('gen:bone', .4, .003, 'bone', dict(r=(.5, .75), res=512, sss=.3, flat=0)),
    'terracotta':   ('gen:terracotta', .5, .003, 'clay', dict(r=(.7, .9), res=512, flat=0)),
    'ceramic':      ('gen:ceramic', .5, .001, 'polish', dict(r=(.15, .3), res=512, flat=0)),
    'glass':        ('gen:glass', 1.0, 0, 'glass', dict(r=(.04, .12), res=256, flat=0)),
    'stained_glass': ('gen:stained_glass', 1.5, .01, 'stained', dict(r=(.12, .6), res=1024, flat=0, cut=99.5)),
    'foliage':      ('gen:foliage', 1.0, .04, 'leaf', dict(r=(.55, .85), res=768, sss=.8, flat=0)),
    'lava_crust':   ('gen:lava_crust', 4.0, .1, 'stone', dict(r=(.8, .95), res=512, flat=0)),
}


def fit(a, n):
    if a is None:
        return None
    a = a.astype(np.float32)
    return a if a.shape[:2] == (n, n) else cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA)


def blur(a, s):
    return ndimage.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s, mode='wrap')


def lum(c):
    return c @ np.array([.2126, .7152, .0722], np.float32)


def normals(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * strength
    n = np.dstack([-gx, gy, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def from_normals(n):
    x, y, z = n[..., 0] * 2 - 1, n[..., 1] * 2 - 1, np.maximum(n[..., 2] * 2 - 1, .25)
    f = np.fft.fftfreq(n.shape[0]) * 2 * np.pi
    fx, fy = f[None, :], f[:, None]
    f2 = fx ** 2 + fy ** 2; f2[0, 0] = 1
    H = (-1j * fx * np.fft.fft2(-x / z) - 1j * fy * np.fft.fft2(y / z)) / f2
    H[0, 0] = 0
    return np.real(np.fft.ifft2(H))


def save(a, path, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(out(path), 'WEBP', quality=q, method=5)


def build(id):
    src, tile, relief, kind, o = T[id]
    n = o.get('res', 512)
    made = src.startswith('gen:')
    m = getattr(gen, src[4:])(n) if made else scan(src)
    c = fit(np.clip(m['color'], 0, 1), n)
    h, r, ao = fit(m.get('height'), n), fit(m.get('rough'), n), fit(m.get('ao'), n)
    nm = fit(m.get('normal'), n)
    if h is None:
        h = from_normals(nm) if nm is not None else lum(c)
    h = h.astype(np.float32)
    flat = o.get('flat', .6)
    if flat:
        h = h - blur(h, n / 8) * flat
    lo, hi = np.percentile(h, [1, o.get('cut', 98.5)])
    h = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    if nm is None:
        nm = normals(h, min(max(relief, tile * .004) / tile, .02) * n)

    # colour: even out broad blotches so repeats hide, then grade toward the film's palette
    if not made:
        L = lum(c)
        broad = blur(L, n / 6)
        c = c * ((L.mean() / np.maximum(broad, .02)) ** .6)[..., None]
    L = lum(c)[..., None]
    if 'con' in o:
        c = c.mean((0, 1)) + (c - c.mean((0, 1))) * o['con']
    if 'sat' in o:
        c = L + (c - L) * o['sat']
    if 'neutral' in o:
        c = np.repeat(L / L.mean() * o['neutral'], 3, -1)
    if 'to' in o:
        gain = gen.col(o['to']) / np.maximum(c.mean((0, 1)), .02)
        c = c * (1 + (gain - 1) * o.get('k', 1))
    # cavity shading baked lightly into the albedo
    if ao is None:
        ao = np.clip(1 - np.maximum(blur(h, n / 64) - h, 0) * 2.5, 0, 1)
    if not made and kind not in ('polish', 'metal'):
        c = c * (.55 + .45 * ao[..., None])
    c = np.clip(c, 0, 1)

    # roughness as a fit over height and brightness
    r0, r1 = o.get('r', (.7, .9))
    L = lum(c)
    if r is None:
        r = -h
    if r.std() < .015:
        r = -h * .6 - (L - L.mean()) / (L.std() + 1e-6) * .1
    a, b = np.percentile(r, [3, 97])
    rr = r0 + (r1 - r0) * np.clip((r - a) / max(b - a, 1e-6), 0, 1)
    lin = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    Ll = lum(lin)
    A = np.stack([np.ones(h.size), h.ravel() - .5, Ll.ravel() - Ll.mean()], 1)[::13]
    co = np.linalg.lstsq(A, rr.ravel()[::13], rcond=None)[0]
    co[1] = np.clip(co[1], -(r1 - r0) * 1.5, (r1 - r0) * 1.5)
    co[2] = np.clip(co[2], -3, 3)

    save(c, f'assets/gfx/tex/{id}.webp', 72 if n >= 1024 else 78)
    nn = min(n, 512)
    hs = blur(fit(h, nn), .7 * nn / 512)
    data = np.dstack([fit(nm, nn)[..., :2], hs])
    save(data, f'assets/gfx/tex/{id}_n.webp', 78)
    mean = c.mean((0, 1))
    e = dict(tile=tile, relief=relief, kind=kind, avg='#%02x%02x%02x' % tuple(int(v * 255 + .5) for v in mean),
             rough=[round(float(co[0]), 3), round(float(co[1]), 3), round(float(co[2]), 3), round(float(Ll.mean()), 4)])
    for k in ('metal', 'sss', 'wet'):
        if k in o:
            e[k] = o[k]
    if 'neutral' in o:
        e['tintable'] = 1
    return id, e


if __name__ == '__main__':
    ids = sys.argv[1:] or list(T)
    path = os.path.join(GAME, 'gfx/library.js')
    table = {}
    if os.path.exists(path):
        s = open(path).read(); table = json.loads(s[s.index('{'):s.rindex('}') + 1])
    with ProcessPoolExecutor(4) as ex:
        for id, e in ex.map(build, ids):
            table[id] = e
    body = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(table[k])}' for k in T if k in table)
    open(path, 'w').write('// Generated by tests/shrek/gfx/materials.py. tile and relief in metres; rough = [base, per height, per brightness, mean brightness].\nexport const LIBRARY = {\n' + body + ',\n};\n'.replace(',\n};', '\n};'))
    d = os.path.join(GAME, 'assets/gfx/tex')
    print(len(table), 'materials', sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) // 1024, 'KiB')
