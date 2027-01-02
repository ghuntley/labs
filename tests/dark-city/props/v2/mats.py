"""Finishes for baked props. Each lays a photographed scan over the surface and says how that stuff ages.
Colours are linear inside the compositor; recipes give them in sRGB hex."""
import os, glob, json, functools, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.ndimage import map_coordinates
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch

SRC = fetch.SRC
CACHE = f'{SRC}/v2/tex'; os.makedirs(CACHE, exist_ok=True)


def lin(c):
    c = np.asarray(c, np.float32); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)
def srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055).astype(np.float32)
def hx(c):
    if isinstance(c, str): c = c.lstrip('#'); return lin(np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255)
    return np.asarray(c, np.float32)
def lum(c): return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if t.ndim == 1 and (np.ndim(a) == 2 or np.ndim(b) == 2 or np.shape(a) == (3,) or np.shape(b) == (3,)): t = t[:, None]
    return a + (b - a) * t
def sat(c, k): L = lum(c)[..., None]; return L + (c - L) * k


def _load(d, k, S):
    f = glob.glob(f'{d}/{k}.*')
    if not f: return None
    im = Image.open(f[0])
    if im.mode in ('I;16', 'I'): a = np.asarray(im, np.float32) / 65535; im = Image.fromarray((a * 255).astype(np.uint8))
    im = im.convert('RGB' if k in ('c', 'n', 'arm') else 'L').resize((S, S), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


@functools.lru_cache(maxsize=48)
def scan(key, rot=0, S=1024):
    """A tileable scan as one stack: rgb (linear), nx, ny, rough, metal, height, ao. Mip chain included."""
    f = f'{CACHE}/{key.replace(":", "_")}_{rot}_{S}.npy'
    if os.path.exists(f): A = np.load(f).astype(np.float32)
    else:
        d = fetch.tex(key, '2k' if S > 1024 else '1k')
        c, n, r, m, h, ao, o, arm = (_load(d, k, S) for k in ('c', 'n', 'r', 'm', 'h', 'ao', 'o', 'arm'))
        if arm is not None:
            ao = arm[..., 0] if ao is None else ao; r = arm[..., 1] if r is None else r; m = arm[..., 2] if m is None else m
        if c is None: c = np.repeat((o if o is not None else r if r is not None else np.full((S, S), .5, np.float32))[..., None], 3, -1)
        c = lin(c)
        if n is None: n = np.zeros((S, S, 2), np.float32)
        else: n = n[..., :2] * 2 - 1
        if r is None: r = np.full((S, S), .6, np.float32)
        if o is not None: m = o  # masks ride in the metal channel
        if m is None: m = np.zeros((S, S), np.float32)
        if h is None: h = lum(c)
        if ao is None: ao = np.ones((S, S), np.float32)
        A = np.dstack([c, n, r, m, h, ao]).astype(np.float32)
        if rot:
            A = np.rot90(A, rot).copy()
            for _ in range(rot % 4): A[..., 3], A[..., 4] = -A[..., 4].copy(), A[..., 3].copy()
        np.save(f + f'.{os.getpid()}.npy', A.astype(np.float16)); os.replace(f + f'.{os.getpid()}.npy', f)
    mips = [A]
    while mips[-1].shape[0] > 16:
        a = mips[-1]; k = a.shape[0] // 2; mips.append(a.reshape(k, 2, k, 2, -1).mean((1, 3)))
    flat = A.reshape(-1, A.shape[-1])
    return dict(mips=mips, mean=flat.mean(0), std=flat.std(0) + 1e-4)


def sample(T, uv, size, texel, wrap=True):
    """Samples a scan at uv (metres) where one repeat spans `size` metres and a target texel `texel` metres."""
    S = T['mips'][0].shape[0]
    lod = int(np.clip(np.floor(np.log2(max(texel * S / size, 1e-6)) + .3), 0, len(T['mips']) - 1))
    A = T['mips'][lod]; n = A.shape[0]
    x = uv[:, 0] / size * n - .5; y = -uv[:, 1] / size * n - .5
    return bilinear(A, x, y, wrap)


def bilinear(A, x, y, wrap=True):
    H, W = A.shape[:2]
    x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64); fx = (x - x0).astype(np.float32); fy = (y - y0).astype(np.float32)
    if wrap: x1, y1 = (x0 + 1) % W, (y0 + 1) % H; x0 %= W; y0 %= H
    else: x1, y1 = np.clip(x0 + 1, 0, W - 1), np.clip(y0 + 1, 0, H - 1); x0, y0 = np.clip(x0, 0, W - 1), np.clip(y0, 0, H - 1)
    if A.ndim == 3: fx = fx[:, None]; fy = fy[:, None]
    return (A[y0, x0] * (1 - fx) + A[y0, x1] * fx) * (1 - fy) + (A[y1, x0] * (1 - fx) + A[y1, x1] * fx) * fy


# ------------------------------------------------------------------ recipes
# cls: how the runtime lights it (see CLASSES). src: scan. size: metres per repeat. c: default colour (None keeps the scan's own).
# con: contrast of the scan's pattern. chroma: how much of its hue variation survives recolouring.
# rough, rv: mean roughness and swing. bump: normal strength. wear: what edges turn into. age: susceptibility.
def R(src, cls, size=.5, c=None, con=1., chroma=.6, rough=.5, rv=.1, metal=0., bump=1., rot=0, wear=None, wk=1., grime=1., dust=1., scr=0., **k):
    return dict(src=src, cls=cls, size=size, c=c, con=con, chroma=chroma, rough=rough, rv=rv, metal=metal, bump=bump, rot=rot, wear=wear or cls, wk=wk, grime=grime, dust=dust, scr=scr, **k)


# Runtime classes: the shared detail layer laid over the bake up close, and how light behaves.
# name: (detail layer, detail tile m, detail strength, sheen, sss, coat, emit, glow)
CLASSES = {
    'plain': (None, 1, 0, 0, 0, 0, 0, 0),
    'wood': ('walnut', .45, .3, 0, 0, .2, 0, 0),
    'polish': ('walnut', .45, .2, 0, 0, .7, 0, 0),
    'raw': ('worn', .5, .5, 0, 0, 0, 0, 0),
    'leather': ('leather', .22, .5, 0, 0, 0, 0, 0),
    'cloth': ('linen', .16, .6, .5, .25, 0, 0, 0),
    'velvet': ('velvet', .25, .5, 1, 0, 0, 0, 0),
    'wool': ('tweed', .16, .7, .5, 0, 0, 0, 0),
    'fur': ('fur', .14, .8, .9, .3, 0, 0, 0),
    'satin': ('linen', .2, .15, 1, 0, 0, 0, 0),
    'paint': ('scuff', .4, .25, 0, 0, .15, 0, 0),
    'gloss': ('scuff', .3, .1, 0, 0, .6, 0, 0),
    'glaze': ('scuff', .4, .05, 0, .3, .5, 0, 0),
    'metal': ('brushed', .25, .3, 0, 0, 0, 0, 0),
    'iron': ('hammered', .3, .5, 0, 0, 0, 0, 0),
    'paper': ('tooth', .2, .3, 0, .35, 0, 0, 0),
    'matte': ('tooth', .3, .4, 0, 0, 0, 0, 0),
    'stone': ('stone', .6, .6, 0, 0, 0, 0, 0),
    'wax': (None, 1, 0, 0, 1, 0, 0, 0),
    'leaf': (None, 1, 0, 0, .8, 0, 0, 0),
    'glow': (None, 1, 0, 0, 0, 0, 4, 1),
    'shade': ('linen', .16, .4, 0, 1, 0, .9, 1),
    'opal': (None, 1, 0, 0, 1, 0, 1.6, 1),
    'lit': (None, 1, 0, 0, 0, 0, 1.6, 1),
    'litsoft': (None, 1, 0, 0, 0, 0, .7, 1),
    'fluid': (None, 1, 0, 0, .6, 0, 1.1, 1),
    'ember': (None, 1, 0, 0, 0, 0, 3, 1),
    'lume': (None, 1, 0, 0, 0, 0, 1.3, 0),
    'cut': (None, 1, 0, 0, .5, 0, 0, 0),
}

MATS = {
    # timber. Grain runs along U.
    'wood': R('acg:Wood051', 'wood', .8, '#6a4428', con=1.1, chroma=.5, rough=.4, rv=.1, bump=.6, scr=.4),
    'polish': R('ph:lacquered_cherry_wood', 'polish', .8, '#4a2416', con=1.2, rough=.26, rv=.07, bump=.3, scr=.3, wk=.6),
    'mahogany': R('ph:wood_table_001', 'polish', .8, '#5a2a18', con=1.1, rough=.3, rv=.08, bump=.35, scr=.3, wk=.7, rot=1),
    'oak': R('acg:Wood049', 'wood', .8, '#8a6440', con=1.3, rough=.46, rv=.12, bump=.8, scr=.4),
    'pine': R('ph:coated_pine', 'wood', .8, '#a07a50', con=1.1, rough=.55, rv=.1, bump=.7, scr=.4),
    'worn': R('acg:Wood066', 'raw', .8, '#6e5440', con=1.1, chroma=.5, rough=.6, rv=.15, bump=1., wk=1.2, grime=1.2, scr=.6),
    'planks': R('ph:worn_planks', 'raw', 1.2, '#7a6650', con=1., rough=.8, rv=.12, bump=1.3, grime=1.3, rot=1),
    'ply': R('ph:plywood', 'raw', .6, '#a08058', rough=.7, bump=.6),
    'paintwood': R('acg:PaintedWood008A', 'paint', .8, '#b8b0a0', con=.6, chroma=0, rough=.5, rv=.1, bump=.7, wear='paintwood', wk=1.1, scr=.3),
    'peel': R('acg:PaintedWood008B', 'raw', .8, '#8a8a80', con=.9, chroma=.3, rough=.7, rv=.15, bump=1., wear='paintwood', wk=1.5, grime=1.3),
    'carved': R('acg:Wood051', 'wood', .6, '#5a3a22', con=1.1, rough=.42, bump=.5, grime=1.5, wk=1.2, carve=1),
    'gilt': R('acg:Metal042B', 'metal', .4, '#c8a050', con=.8, rough=.35, rv=.12, metal=1, bump=.6, wear='gilt', grime=1.4, carve=1),
    # hides and cloth
    'leather': R('acg:Leather014', 'leather', .4, '#5a3020', con=1.1, chroma=.5, rough=.46, rv=.15, bump=1.1, scr=.4),
    'hide': R('acg:Leather033A', 'leather', .5, '#5a2a1a', con=1.1, chroma=.5, rough=.45, rv=.15, bump=1., scr=.4),
    'calf': R('acg:Leather030', 'leather', .35, '#3a2418', con=1.3, chroma=.4, rough=.42, rv=.12, bump=.9, scr=.4),
    'patent': R('ph:fabric_leather_02', 'leather', .4, '#1a1614', con=.8, chroma=.3, rough=.3, rv=.1, bump=.7, scr=.3),
    'bookcloth': R('ph:book_pattern', 'cloth', .25, '#5a1e1a', con=1.2, chroma=.2, rough=.7, rv=.1, bump=.8, wear='leather'),
    'velvet': R('ph:velour_velvet', 'velvet', .4, '#6a1c24', con=2.2, chroma=0, rough=.9, rv=.06, bump=.9),
    'linen': R('ph:rough_linen', 'cloth', .27, '#cfc6b0', con=2., chroma=0, rough=.9, rv=.05, bump=.9),
    'cloth': R('acg:Fabric040', 'cloth', .3, '#8a8070', con=1.5, chroma=0, rough=.88, rv=.06, bump=.9),
    'cotton': R('ph:stretch_poplin', 'cloth', .25, '#c8c0b0', con=2.5, chroma=0, rough=.85, rv=.05, bump=.8),
    'wool': R('acg:Fabric043', 'wool', .4, '#5a5048', con=.8, chroma=0, rough=.92, rv=.05, bump=1.),
    'tweed': R('ph:poly_wool_herringbone', 'wool', .27, '#6a6458', con=1.6, chroma=0, rough=.92, rv=.05, bump=1.1),
    'canvas': R('ph:hessian_230', 'wool', .2, '#a89878', con=1.2, chroma=.3, rough=.85, rv=.08, bump=.9),
    'terry': R('ph:terry_cloth', 'cloth', .3, '#d8d0c0', con=2., chroma=0, rough=.95, rv=.04, bump=1.3),
    'knit': R('ph:knitted_fleece', 'wool', .3, '#7a6a58', con=1.6, chroma=0, rough=.95, rv=.04, bump=1.2),
    'cord': R('ph:ribbed_corduroy', 'velvet', .27, '#6a4a30', con=1.8, chroma=0, rough=.9, rv=.06, bump=1.2),
    'fur': R('ph:curly_teddy_natural', 'fur', .3, '#9a7048', con=1.8, chroma=.3, rough=.95, rv=.04, bump=1.4),
    'damask': R('ph:quatrefoil_jacquard_fabric', 'velvet', .4, '#7a5a30', con=1.6, chroma=.2, rough=.7, rv=.2, bump=1.),
    'brocade': R('ph:floral_jacquard', 'velvet', .35, '#6a5a48', con=1.3, chroma=.5, rough=.8, rv=.15, bump=1.),
    'satin': R('ph:crepe_satin', 'satin', .3, '#a08870', con=1.2, chroma=.2, rough=.4, rv=.1, bump=.5),
    'carpet': R('ph:dirty_carpet', 'wool', .5, '#6a3a30', con=1.2, chroma=0, rough=.95, rv=.04, bump=1.2, grime=1.3),
    'tartan': R('acg:Fabric080', 'wool', .4, None, rough=.92, rv=.05, bump=1.),
    'ticking': R('acg:Fabric076', 'cloth', .4, None, rough=.9, rv=.05, bump=.9),
    'quilt': R('acg:Fabric062', 'cloth', .3, '#d8d0c0', con=1.5, chroma=0, rough=.9, rv=.05, bump=.8, quilt=1),
    'tuft': R('acg:Leather033A', 'leather', .5, '#5a2018', con=1., chroma=.5, rough=.45, rv=.15, bump=.9, tuft=1),
    'tuftv': R('ph:velour_velvet', 'velvet', .4, '#6a1c24', con=2., chroma=0, rough=.9, rv=.06, bump=.8, tuft=1),
    'felt': R('acg:Carpet012', 'wool', .3, '#3a3430', con=1., chroma=0, rough=.95, rv=.03, bump=.6),
    'rope': R('acg:Rope001', 'wool', .1, '#9a8458', con=1.2, chroma=.3, rough=.9, bump=1.2),
    'wicker': R('acg:Wicker010A', 'raw', .3, '#9a7a50', con=1.1, chroma=.5, rough=.6, rv=.15, bump=1.5),
    'caning': R('acg:Wicker001', 'raw', .2, '#a08050', con=1., chroma=.5, rough=.55, rv=.15, bump=1.5),
    'timber': R('ph:wood_cabinet_worn_long', 'raw', .9, '#6e5440', con=1., chroma=.6, rough=.6, rv=.15, bump=1., wk=1.2, grime=1.2, rot=1),
    'beech': R('ph:fine_grained_wood', 'wood', .6, '#6a4a30', con=1.2, rough=.4, rv=.1, bump=.5, scr=.4, rot=1),
    'ebony': R('acg:Wood051', 'polish', .5, '#1e1612', con=1., rough=.25, rv=.07, bump=.3, scr=.3, wk=.5),
    'suede': R('acg:Leather028', 'leather', .4, '#5a3a28', con=1.2, chroma=.4, rough=.5, rv=.15, bump=1., scr=.5),
    'moquette': R('acg:Fabric028', 'wool', .35, '#6a4a40', con=.8, chroma=0, rough=.92, rv=.05, bump=1.),
    'boucle': R('acg:Fabric011', 'wool', .3, '#6a6458', con=1.2, chroma=0, rough=.92, rv=.05, bump=1.1),
    'chintz': R('acg:Fabric081B', 'cloth', .4, '#8a7a68', con=1.2, chroma=.3, rough=.85, rv=.06, bump=.8),
    'gingham': R('ph:gingham_check', 'cloth', .28, None, rough=.88, rv=.05, bump=.8),
    'check': R('ph:fabric_pattern_05', 'cloth', .4, '#8a8478', con=1., chroma=.2, rough=.9, rv=.05, bump=.8),
    'plaid': R('acg:Fabric054', 'wool', .4, None, rough=.92, rv=.05, bump=1.),
    'sponge': R('acg:Sponge002', 'matte', .2, '#b89a60', con=1., chroma=.3, rough=.9, bump=1.3, wear='none'),
    'onyx': R('acg:Onyx007', 'glaze', .5, None, rough=.15, rv=.05, bump=.1, wear='stone', wk=.3),
    'cast': R('acg:Metal013', 'iron', .5, '#4a4844', con=1., chroma=.5, rough=.5, rv=.18, metal=.85, bump=.8, wear='iron', grime=1.3, rust=.2),
    'gunmetal': R('acg:Metal005', 'metal', .5, '#5a5c5e', con=1., chroma=.4, rough=.4, rv=.15, metal=1, bump=.5, wear='blued', grime=1.3, scr=.5),
    'oldpaint': R('ph:green_metal_rust', 'paint', .8, '#4e5a4a', con=1., chroma=.3, rough=.5, rv=.15, bump=.7, wear='chip', wk=1.3, scr=.5, rust=.15),
    'plates': R('acg:MetalPlates013', 'iron', 1., '#4a5054', con=1., chroma=.4, rough=.45, rv=.18, metal=.9, bump=1., wear='alien', grime=1.3),
    'straw': R('acg:Wicker013', 'raw', .3, '#a88a50', con=1.2, chroma=.4, rough=.7, bump=1.3, wear='none'),
    'food': R('acg:Sponge002', 'wax', .15, '#c8a070', con=.6, chroma=.3, rough=.5, rv=.15, bump=.8, wear='none', grime=.2, dust=0),
    'cream': R('acg:Clay005', 'wax', .15, '#e8dcc0', con=.4, chroma=0, rough=.45, rv=.1, bump=.6, wear='none', grime=0, dust=0),
    # coatings
    'paint': R('acg:Metal029', 'paint', .6, '#5a6458', con=.6, chroma=0, rough=.42, rv=.12, bump=.4, wear='chip', scr=.4),
    'enamel': R('acg:Metal032', 'gloss', .6, '#d8d2c0', con=.25, chroma=0, rough=.2, rv=.06, bump=.15, wear='enamel', scr=.3),
    'crackle': R('acg:Rubber004', 'paint', .15, '#2e3230', con=.8, chroma=0, rough=.6, rv=.12, bump=1.2, wear='chip', scr=.3),
    'bakelite': R('acg:Marble006', 'gloss', .25, '#1c1816', con=.35, chroma=.3, rough=.22, rv=.06, bump=.05, wear='bakelite', scr=.6, grime=.6),
    'porcelain': R('acg:Marble014', 'glaze', .5, '#e4e0d4', con=.15, chroma=0, rough=.12, rv=.04, bump=.05, wear='glaze', wk=.5, scr=.1),
    'ivory': R('acg:Ivory001B', 'glaze', .2, '#d8ccb0', con=1., chroma=.5, rough=.3, rv=.08, bump=.3, wear='bakelite', scr=.3),
    'matte': R('acg:Plaster001', 'matte', .5, '#808080', con=.6, chroma=0, rough=.85, rv=.08, bump=.5),
    'paper': R('acg:Paper003', 'paper', .3, '#d8d0b8', con=1.5, chroma=.3, rough=.85, rv=.06, bump=.4, wear='none'),
    'pages': R('acg:Paper005', 'paper', .2, '#cfc4a4', con=1., chroma=.3, rough=.85, rv=.06, bump=.5, wear='none', pages=1),
    'card': R('acg:Cardboard004', 'paper', .5, '#9a7a54', con=1., chroma=.4, rough=.9, rv=.06, bump=.8, wear='card', grime=1.2),
    'rubber': R('acg:Rubber004', 'matte', .3, '#1e1c1a', con=.8, chroma=0, rough=.75, rv=.1, bump=.5, wear='none'),
    'wax': R('acg:Ivory001B', 'wax', .2, '#e0d4b8', con=.6, rough=.4, rv=.08, bump=.3, wear='none'),
    'leaf': R('acg:Plastic006', 'leaf', .3, '#3a5a2a', con=.8, rough=.45, rv=.1, bump=.4, wear='none', grime=.3),
    'pearl': R('acg:Marble014', 'gloss', .15, '#d8d0c0', con=2., chroma=1., rough=.2, rv=.08, metal=.25, bump=.1, wear='none', pearl=1),
    'dark': R('acg:Metal032', 'gloss', .4, '#0c0c0e', con=.2, chroma=0, rough=.1, rv=.04, bump=.05, wear='none', scr=.3),
    'cork': R('acg:Cork001', 'matte', .3, '#a07a58', rough=.9, bump=1.),
    'lino': R('ph:linoleum_brown', 'leather', .6, '#3a4a38', con=1.2, chroma=.2, rough=.5, rv=.12, bump=.5, scr=.8),
    # metals
    'iron': R('acg:Metal046B', 'iron', .5, '#3a3836', con=1.2, chroma=.5, rough=.55, rv=.18, metal=.85, bump=1., wear='iron', grime=1.3, rust=.3),
    'steel': R('acg:Metal009', 'metal', .4, '#9a9c9e', con=1.5, chroma=0, rough=.36, rv=.12, metal=1, bump=.4, scr=.6),
    'blued': R('acg:Metal027', 'metal', .25, '#3a3c42', con=1.2, chroma=.3, rough=.32, rv=.1, metal=1, bump=.3, wear='blued', scr=.5),
    'zinc': R('acg:Metal052C', 'metal', .5, '#8e9294', con=1.3, chroma=.3, rough=.48, rv=.15, metal=.9, bump=.5, rust=.15, grime=1.2),
    'brass': R('acg:Metal048B', 'metal', .35, '#c09a50', con=1.2, chroma=.5, rough=.3, rv=.12, metal=1, bump=.35, wear='brass', scr=.5, grime=1.2),
    'copper': R('acg:Metal047A', 'metal', .35, '#b06a48', con=1., chroma=.5, rough=.35, rv=.12, metal=1, bump=.4, wear='brass'),
    'chrome': R('acg:Metal011', 'metal', .4, '#d0d4d8', con=.6, chroma=0, rough=.12, rv=.06, metal=1, bump=.1, wear='chrome', scr=.4, grime=.7),
    'nickel': R('acg:Metal055A', 'metal', .4, '#b8b4a8', con=1., chroma=.3, rough=.25, rv=.1, metal=1, bump=.3, wear='chrome', scr=.5),
    'rust': R('acg:Rust004', 'iron', .8, None, rough=.85, rv=.1, metal=.15, bump=1.2, wear='iron', grime=1.2),
    'alien': R('acg:Metal038', 'iron', .6, '#4a5458', con=1.4, chroma=.3, rough=.4, rv=.18, metal=.9, bump=.8, wear='alien', grime=1.4, alien=1),
    'alienplain': R('acg:Metal038', 'iron', .6, '#4a5256', con=1.4, chroma=.3, rough=.38, rv=.16, metal=.9, bump=.6, wear='alien', grime=1.4, scr=.6),
    'alienstone': R('ph:dark_rock', 'stone', 1.5, '#3e4648', con=1.2, chroma=.3, rough=.65, rv=.15, bump=1.2, grime=1.4),
    # mineral
    'marble': R('acg:Marble012', 'glaze', .8, '#d8d4c8', con=1.2, chroma=.3, rough=.2, rv=.08, bump=.2, wear='stone', wk=.4),
    'stone': R('ph:rock_surface', 'stone', 1.2, '#8a8478', rough=.8, rv=.1, bump=1., grime=1.3),
    'plaster': R('acg:Plaster001', 'matte', 1., '#b0a890', con=1., chroma=.2, rough=.85, rv=.08, bump=.7, wear='stone', grime=1.2),
    'brick': R('ph:red_brick_03', 'stone', 1., None, rough=.88, bump=1.2, wear='stone'),
    'soot': R('ph:rock_surface', 'matte', .8, '#1a1614', rough=.95, bump=1., wear='none'),
    'terracotta': R('acg:Clay005', 'matte', .4, '#9a5a3a', con=1.3, chroma=.3, rough=.8, rv=.1, bump=.8, wear='stone', grime=1.3),
    'gravel': R('acg:Gravel022', 'stone', .2, None, rough=.7, bump=1.3, wear='none'),
    # light
    'glow': R(None, 'glow', c='#ffc880', rough=.3, wear='none', grime=0, dust=0),
    'shade': R('ph:rough_linen', 'shade', .27, '#e0c090', con=1.6, chroma=0, rough=.85, rv=.05, bump=.7, wear='none', grime=.3, dust=.3),
    'opal': R(None, 'opal', c='#ffe0b0', rough=.2, wear='none', grime=.3, dust=.3),
    'lume': R(None, 'lume', c='#40d0e0', rough=.3, wear='none', grime=0, dust=0),
    'fluid': R(None, 'fluid', c='#60d8e8', rough=.15, wear='none', grime=0, dust=0),
    'ember': R('ph:rock_surface', 'ember', .4, '#ff6020', rough=.9, wear='none', grime=0, dust=0),
}

# masks
MASK = dict(grime='acg:SurfaceImperfections001', stain='acg:SurfaceImperfections003', rings='acg:SurfaceImperfections004', smudge='acg:SurfaceImperfections008',
            chips='acg:SurfaceImperfections009', drip='acg:SurfaceImperfections003', dust='acg:SurfaceImperfections014', scr='acg:Scratches001', scr2='acg:Scratches003',
            prints='acg:Fingerprints002', flake='acg:PaintedMetal013', rust='acg:Rust007', bare='acg:Metal009')
