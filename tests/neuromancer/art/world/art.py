# Pictures, signs, decals and foliage cards. Everything is made on first use and cached.
#   art.M('poster3')            a material showing that picture
#   art.neon('CHATSUBO', '#f00') -> (name, aspect)
import os, math, json, hashlib, functools, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import surf, fetch, fonts
from geo import Mat
from gentex import h2n, pnoise, blur, sstep, mix, col

GENSRC = os.environ.get('NM_GEN', f'{SRC}/gen')
VER = '6'

def rs(a, w, h): return cv2.resize(a, (int(w), int(h)), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC).astype(np.float32)
def lum(c): return (c @ np.array([0.3, 0.59, 0.11], np.float32)).astype(np.float32)
def nrm(h, k=3.0): return h2n(h.astype(np.float32), k, wrap=False)[..., :2] * 2 - 1
def rgb8(c): return tuple(int(v * 255) for v in hexc(c))
def arr(im): return np.asarray(im, np.float32) / 255
def nz(w, h, cells=8, seed=0, oct=4):
    return rs(pnoise(256, cells, seed, oct), w, h)

@functools.lru_cache(8)
def src(name): return load_img(f'{GENSRC}/nm-{name}.jpg')

def cell(name, cols, rows, i, inset=0.012):
    a = src(name); H, W = a.shape[:2]; cw, ch = W / cols, H / rows; x, y = i % cols, i // cols
    return a[int(y * ch + ch * inset):int((y + 1) * ch - ch * inset), int(x * cw + cw * inset):int((x + 1) * cw - cw * inset)].copy()

# ------------------------------------------------------------------ catalogue of cut-up sheets
CAT = {}   # name -> (builder, aspect)
def sheet(prefix, sheets, cols, rows, size, kind, start=0, names=None):
    i = start
    for sh in sheets:
        for j in range(cols * rows):
            n = names[i - start] if names else f'{prefix}{i}'
            CAT[n] = (functools.partial(_cut, sh, cols, rows, j, size, kind), size[0] / size[1]); i += 1

def _cut(sh, cols, rows, j, size, kind):
    c = rs(cell(sh, cols, rows, j, 0.02 if kind in ('poster', 'art') else 0.012), *size); l = lum(c); w, h = size
    if kind == 'flat': return dict(c=c, r=0.3)
    if kind == 'poster': return dict(c=c, n=nrm(blur(nz(w, h, 6, j), 2, False), 6), r=0.55)
    if kind == 'art':
        hp = l - blur(l, 6, False); return dict(c=c, n=nrm(hp, 5), r=np.clip(0.38 + hp * 2, 0.2, 0.7))
    if kind == 'rug':
        y, x = np.mgrid[0:h, 0:w]; weave = (np.sin(x * 2.1) * np.sin(y * 2.1)) * 0.08
        return dict(c=c * 0.92, n=nrm(blur(l, 1, False) * 0.6 + weave, 3), r=0.92)
    if kind == 'relief':
        hp = blur(l, 1.2, False); hp = hp - blur(l, 20, False) * 0.6
        return dict(c=c, n=nrm(hp, 7), r=np.clip(0.6 - hp * 0.8, 0.25, 0.9))
    if kind == 'panel':
        hp = blur(l, 1.0, False); sat = c.max(-1) - c.min(-1)
        return dict(c=c, n=nrm(hp - blur(l, 12, False) * 0.5, 6), r=np.clip(0.5 - (hp - 0.3), 0.2, 0.8), m=(sstep(0.12, 0.04, sat) * sstep(0.25, 0.5, l) * 0.8).astype(np.float32))
    if kind == 'tile': return dict(c=c, n=nrm(blur(l, 1.5, False), 2), r=0.18)
    if kind == 'wall': return dict(c=c, n=nrm(blur(l, 1.5, False), 3), r=0.75)

sheet('poster', ['posters-a', 'posters-b'], 3, 2, (256, 320), 'poster')
sheet('star', ['posters-c'], 3, 2, (256, 384), 'poster')
def _tally():
    # a simstim poster: the star's face over a title band
    c = cell('posters-c', 3, 2, 0, 0.02); H, W = c.shape[:2]; w, h = 384, 576
    face = rs(c[:int(H * 0.62), int(W * 0.08):int(W * 0.92)], w, 400)
    y = np.linspace(0, 1, h)[:, None, None]; out = np.ones((h, w, 3), np.float32) * mix(col('#3a1a5a'), col('#120a24'), y)
    out[:400] = face; fade = sstep(300, 400, np.arange(h))[:, None, None]
    out = mix(out, mix(col('#3a1a5a'), col('#120a24'), y) * np.ones((h, w, 3), np.float32), fade)
    im = Image.fromarray(u8(np.clip(out, 0, 1))); dr = ImageDraw.Draw(im)
    dr.text((w / 2, 440), 'TALLY ISHAM', font=fonts.font('cond', 78), fill=(255, 236, 250), anchor='mm')
    dr.text((w / 2, 500), 'SENSE/NET SIMSTIM', font=fonts.font('tech', 17), fill=(255, 150, 220), anchor='mm')
    dr.rectangle([60, 530, w - 60, 532], fill=(255, 150, 220))
    return dict(c=arr(im), n=nrm(blur(nz(w, h, 6, 0), 2, False), 6), r=0.55)
CAT['star0'] = (_tally, 256 / 384)
sheet('art', ['paintings-a', 'paintings-b'], 3, 2, (384, 448), 'art')
sheet('rug', ['rugs'], 2, 2, (512, 512), 'rug')
sheet('game', ['arcade'], 3, 2, (256, 256), 'flat')
sheet('data', ['screens'], 3, 2, (256, 256), 'flat')
sheet('media', ['media'], 3, 2, (320, 384), 'flat')
sheet('', ['shelves-a', 'shelves-b', 'shelves-c'], 2, 2, (512, 512), 'relief', names=['oldbooks', 'bottles', 'labgear', 'cans', 'junkwall', 'spicejars', 'safes', 'mags', 'vendfront', 'cables', 'books', 'jewels'])
sheet('', ['panels-a'], 2, 2, (512, 512), 'panel', names=['cockpitp', 'servers', 'breakers', 'luxpanel'])
sheet('', ['patterns'], 2, 2, (512, 512), 'wall', names=['iznik', 'vaultpat', 'lion', 'gdamask'])
sheet('art', ['paintings-c'], 3, 2, (384, 448), 'art', start=12)
sheet('media', ['media-b'], 3, 2, (384, 448), 'flat', start=6)
sheet('', ['shelves-d'], 2, 2, (512, 512), 'relief', names=['brassware', 'softs', 'gothic', 'stained'])
def _softs(b=CAT['softs'][0]):
    # invented titles over the cartridges
    d = b(); c = d['c'].copy(); names = ['ICE 9', 'KUANG', 'WEDGE', 'GHOST', 'PROBE', 'MIMIC', 'SNAKE', 'DECOY', 'VIPER', 'LANCE', 'ORBIT', 'SHADE', 'EMBER', 'DRIFT']
    im = Image.fromarray(u8(c)); dr = ImageDraw.Draw(im); f = fonts.font('tech', 9)
    for j in range(14):
        x = int((j % 7) * 73.5) + 6; y = 188 if j < 7 else 360
        bg = tuple(int(v * 0.5) for v in c[y + 40, x + 30] * 255); dr.rectangle([x, y, x + 58, y + 28], fill=bg); dr.text((x + 29, y + 14), names[j], font=f, fill=(235, 230, 220), anchor='mm')
    d['c'] = arr(im); return d
CAT['softs'] = (_softs, 1.0)

def single(name, sh, size, kind='flat', crop=None):
    def b():
        a = src(sh)
        if crop: H, W = a.shape[:2]; a = a[int(crop[1] * H):int(crop[3] * H), int(crop[0] * W):int(crop[2] * W)]
        c = rs(a, *size)
        if kind == 'wall': return dict(c=c, n=nrm(blur(lum(c), 1.5, False), 3), r=0.8)
        return dict(c=c, r=0.8)
    CAT[name] = (b, size[0] / size[1])
single('bg_night', 'city-night', (1024, 576)); single('bg_istanbul', 'istanbul', (1024, 576)); single('bg_free', 'freeside', (1024, 576))
single('bg_sprawl', 'sprawl-day', (1024, 576)); single('bg_chiba', 'chiba-day', (1024, 576)); single('bg_dawn', 'industry-dawn', (1024, 576), crop=(0.08, 0.2, 0.92, 0.72))
single('jungle', 'jungle', (1024, 576), 'wall')
single('adfree', 'ad-freeside', (768, 576)); single('bg_dawn2', 'dawn2', (1024, 576)); single('bg_ruins', 'ruins', (1024, 576))

# rooms seen through windows, in atlas order
ROOMS = ['flat', 'office', 'tvroom', 'hotel', 'tatami', 'hacker', 'parlor', 'storage',
         'electro', 'ramen', 'clinic', 'konbini', 'pachinko', 'pharmacy', 'boutique', 'coffee',
         'spiceshop', 'sushi', 'bar', 'bookshop', 'sweets', 'deli', 'club', 'furs',
         'mahjong', 'pawn', 'flowers', 'lounge']
ROOM = {n: i + 1 for i, n in enumerate(ROOMS)}
def rooms_atlas(path, S=256):
    sheets = ['rooms-a', 'rooms-b', 'shops-a', 'shops-b', 'shops-c', 'shops-d', 'shops-e']
    A = np.zeros((S * 4, S * 8, 3), np.float32)
    for i in range(32):
        k = i % 28; c = rs(cell(sheets[k // 4], 2, 2, k % 4, 0.01), S, S)
        if i >= 28: c = c[:, ::-1]
        A[(i // 8) * S:(i // 8 + 1) * S, (i % 8) * S:(i % 8 + 1) * S] = c
    save_img(A, path, 85)

# ------------------------------------------------------------------ registry
def made(name, aspect=1.0):
    def w(f): CAT[name] = (f, aspect); return f
    return w

# pictures whose names are taken by tiling layers
ALIAS = {'paper': 'pic_paper', 'mosaic': 'pic_mosaic', 'turf': 'pic_turf'}

def img(name):
    n = surf.safe(name)
    if name in ALIAS: n = ALIAS[name]
    stamp = f'{surf.IMG}/{n}.v'
    if surf.has_image(n) and os.path.exists(stamp) and open(stamp).read() == VER: return n
    if name not in CAT: raise KeyError(f'unknown picture {name}')
    d = CAT[name][0](); c = d.pop('c'); surf.image(n, np.clip(c, 0, 1), **d); open(stamp, 'w').write(VER)
    return n
def aspect(name):
    if name in CAT: return CAT[name][1]
    i = surf.info(surf.safe(name)); return i['w'] / i['h']
def M(name, c='#ffffff', **k): return surf.pic(img(name) if name in CAT else name, c, **k)
def lit(name, e=1.5, c='#ffffff', mode='emit', **k): return M(name, c, e=e, mode=mode, **k)
def scr(name, e=1.6, **k): return M(name, e=e, mode='screen', **k)
def dec(name, a=1.0, c='#ffffff', **k): return M(name, c, mode='decal', x=a, **k)
def pick(prefix, i):
    n = sum(1 for k in CAT if k.startswith(prefix) and k[len(prefix):].isdigit()); return f'{prefix}{i % n}'

# ------------------------------------------------------------------ decals from scans
def acg(i, S=512):
    f = fetch.acg(i); g = lambda k, m='L': load_img(f[k], m, S) if k in f else None
    return dict(c=g('c', 'RGB'), n=g('n', 'RGB'), r=g('r'), m=g('m'), o=g('o'), h=g('h'), ao=g('ao'))
def pieces(o, n=8, grow=15, minfrac=0.004):
    """Bounding boxes of the separate blobs in an opacity atlas."""
    from scipy import ndimage
    m = ndimage.binary_dilation(o > 0.3, iterations=grow); lab, k = ndimage.label(m)
    out = []
    for sl in ndimage.find_objects(lab):
        if (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start) > minfrac * o.size: out.append(sl)
    out.sort(key=lambda s: (s[0].start // 128, s[1].start)); return out[:n]
def q64(v): return max(64, int(round(v / 64)) * 64)
def fit(w, h, mx=256):
    k = mx / max(w, h); return q64(w * k), q64(h * k)

def scan_decal(name, i, S=(512, 512), crop=None, tint=None, k=1.0, r=None, kind='d'):
    def b():
        A = acg(i, 1024)
        if crop:
            y0, y1, x0, x1 = [int(v * 1024) for v in crop]; A = {a: (None if v is None else v[y0:y1, x0:x1]) for a, v in A.items()}
        A = {a: (None if v is None else rs(v, *S)) for a, v in A.items()}
        c = A['c'] if tint is None else np.ones_like(A['c']) * col(tint) * (0.7 + 0.6 * lum(A['c'])[..., None])
        if A['ao'] is not None: c = c * (0.4 + 0.6 * A['ao'][..., None])
        o = np.clip(A['o'] * k, 0, 1)
        d = dict(c=c, o=o, r=r if r is not None else (A['r'] if A['r'] is not None else 0.7))
        if A['n'] is not None and kind != 'flat': d['n'] = A['n'][..., :2] * 2 - 1
        if A['m'] is not None: d['m'] = A['m']
        return d
    CAT[name] = (b, S[0] / S[1])

scan_decal('leak', 'Leaking001', (512, 256), tint='#2a241c', k=1.6, r=0.8, kind='flat')
scan_decal('leak2', 'Leaking003', (512, 256), tint='#3a2c20', k=1.6, r=0.8, kind='flat')
scan_decal('drip', 'Leaking006', (192, 512), tint='#4a3020', k=1.3, r=0.7, kind='flat')
scan_decal('soot', 'Leaking008', (512, 192), tint='#15120f', k=1.0, r=0.9, kind='flat')
scan_decal('manhole', 'ManholeCover001', (256, 256)); scan_decal('manhole2', 'ManholeCover006', (256, 256))
for j, s in enumerate(['Sign002', 'Sign009', 'Sign011', 'Sign021']): scan_decal(f'warn{j}', s, (128, 128))
for j, cr in enumerate([(0, 0.25, 0, 1), (0.25, 0.5, 0, 1), (0.5, 0.75, 0, 1), (0.75, 1, 0, 1)]): scan_decal(f'crack{j}', 'AsphaltDamageSet001', (512, 128), cr)
for j in range(4): scan_decal(f'patch{j}', 'AsphaltDamageSet002', (256, 256), ((j // 2) / 2, (j // 2 + 1) / 2, (j % 2) / 2, (j % 2 + 1) / 2))
for j in range(8): scan_decal(f'tag{j}', 'GraffitiSet001', (256, 128), ((j // 2) / 4, (j // 2 + 1) / 4, (j % 2) / 2, (j % 2 + 1) / 2), r=0.6, kind='flat')

def radial(S):
    y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1; return np.sqrt(x * x + y * y)
def stain(i, c, k=0.8, r=0.6):
    def b():
        S = 256; d = radial(S); n = pnoise(S, 5, 40 + i, 5); f = pnoise(S, 24, 60 + i, 3)
        o = sstep(0.0, 0.8, (1 - d) * 1.3 - n * 0.8) * (0.4 + 0.6 * f) * k
        edge = sstep(0.05, 0.2, o) * (1 - sstep(0.2, 0.4, o)); o = np.clip(o + edge * 0.08, 0, 1)
        return dict(c=np.ones((S, S, 3), np.float32) * col(c), o=o.astype(np.float32), r=r)
    return b
for i, (n, c, k, r) in enumerate([('stain', '#1c1610', 0.7, 0.5), ('oil', '#0a0a0c', 0.85, 0.12), ('dirt', '#3a3024', 0.6, 0.95), ('scorch', '#080706', 0.95, 0.9), ('ruststain', '#5a2c14', 0.7, 0.85), ('damp', '#101418', 0.6, 0.2)]):
    CAT[n] = (stain(i, c, k, r), 1.0)
@made('blob')
def _blob():
    d = radial(128); return dict(c=np.zeros((128, 128, 3), np.float32), o=(np.clip(1 - d, 0, 1) ** 1.5).astype(np.float32), r=1.0)
@made('halo')
def _halo():
    d = radial(128); v = np.clip(1 - d, 0, 1) ** 2.5; return dict(c=np.repeat(v[..., None], 3, 2).astype(np.float32))
@made('beam', 0.5)
def _beam():
    y, x = np.mgrid[0:256, 0:128].astype(np.float32); x = x / 127 * 2 - 1; y = y / 255
    v = np.exp(-(x / (0.25 + 0.5 * y)) ** 2 * 2) * (1 - y) ** 1.5 * sstep(0, 0.05, y) * (1 - sstep(0.8, 1, np.abs(x)))
    return dict(c=np.repeat(v[..., None], 3, 2).astype(np.float32))

# ------------------------------------------------------------------ foliage cards composed from scanned leaves
def sprites(i, S=1024):
    A = acg(i, S); out = []
    for sl in pieces(A['o'], 16, 3):
        out.append(np.dstack([A['c'][sl], A['o'][sl]]))
    return out
def paste(dst, spr, cx, cy, size, ang, shade=1.0, tint=(1, 1, 1)):
    """Composite a sprite with its base at cx, cy pointing along ang (0 = up)."""
    h, w = spr.shape[:2]; k = size / h
    M_ = cv2.getRotationMatrix2D((w / 2, h), -math.degrees(ang), k); M_[:, 2] += (cx - w / 2, cy - h)
    S = dst.shape[0]; r = int(size * 1.1) + 2; x0, y0, x1, y1 = max(0, int(cx - r)), max(0, int(cy - r)), min(dst.shape[1], int(cx + r)), min(S, int(cy + r))
    if x1 <= x0 or y1 <= y0: return
    M_[:, 2] -= (x0, y0)
    p = cv2.warpAffine(spr, M_, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR)
    a = p[..., 3:4]; d = dst[y0:y1, x0:x1]
    c = p[..., :3] * shade * np.array(tint, np.float32)
    d[..., :3] = d[..., :3] * (1 - a) + c * a; d[..., 3:4] = d[..., 3:4] * (1 - a) + a
def foliage(dst, r=0.55):
    a = dst[..., 3]; c = dst[..., :3]
    c = c / np.maximum(a[..., None], 0.2); l = lum(c); return dict(c=np.clip(c, 0, 1), o=np.clip(a * 1.3, 0, 1).astype(np.float32), n=nrm(blur(l, 1.5, False) * 0.5 + blur(a, 8, False), 5), r=r)

def cluster(leaf, n=160, size=0.16, seed=0, tint=(1, 1, 1), flowers=None, S=1024, spread=0.36, twig=True, fk=0.55, ft=(1.4, 0.95, 1.1)):
    n = int(n * 3.6); size = size * 0.55
    def b():
        R = random.Random(seed); sp = [rs(q, max(8, q.shape[1] * 96 // q.shape[0]), 96) for q in sprites(leaf)]; dst = np.zeros((S, S, 4), np.float32)
        fl = [rs(q, max(8, q.shape[1] * 96 // q.shape[0]), 96) for q in sprites(flowers)] if flowers else None
        if twig:
            im = np.zeros((S, S), np.uint8)
            for _ in range(7):
                a = R.uniform(-1.2, 1.2); cv2.line(im, (S // 2, int(S * 0.95)), (int(S / 2 + math.sin(a) * S * 0.35), int(S * 0.6 - math.cos(a) * S * 0.35)), 255, 5, cv2.LINE_AA)
            m = im / 255.0; dst[..., :3] = m[..., None] * col('#4a3a2a'); dst[..., 3] = m
        lobes = [(math.cos(k * 0.7 + R.random()) * spread * R.uniform(0.3, 0.85), math.sin(k * 0.7 + R.random()) * spread * R.uniform(0.3, 0.85), R.uniform(0.2, 0.38) * spread) for k in range(13)] + [(0, 0, spread * 0.5)] * 2
        for j in range(n):
            lx, ly, lr = R.choice(lobes); a = R.uniform(0, math.tau); d = lr * math.sqrt(R.random())
            cx, cy = S / 2 + (lx + math.cos(a) * d) * S, S / 2 + (ly + math.sin(a) * d) * S
            sh = 0.42 + 0.6 * j / n + R.uniform(-0.14, 0.14) - (cy / S - 0.5) * 0.3
            isf = fl and R.random() < fk and j > n * 0.3
            hv = R.uniform(-0.12, 0.12)
            s = R.choice(fl) if isf else R.choice(sp)
            ang = math.atan2(cx - S / 2, S / 2 - cy) + R.uniform(-1.0, 1.0); L = size * S * R.uniform(0.75, 1.25)
            paste(dst, s, cx - math.sin(ang) * L / 2, cy + math.cos(ang) * L / 2, L, ang, sh, ft if isf else (tint[0] * (1 + hv), tint[1], tint[2] * (1 - hv)))
        return foliage(dst)
    return b
CAT['leaves_a'] = (cluster('LeafSet024', 220, 0.13, 1, (0.85, 0.95, 0.75)), 1); CAT['leaves_b'] = (cluster('LeafSet014', 170, 0.16, 2, (0.8, 0.9, 0.75)), 1)
CAT['leaves_c'] = (cluster('LeafSet004', 200, 0.14, 3, (0.85, 0.95, 0.8)), 1); CAT['needles'] = (cluster('LeafSet019', 110, 0.24, 4), 1)
CAT['maple'] = (cluster('LeafSet010', 150, 0.15, 5, (1.5, 0.45, 0.3)), 1); CAT['ivy'] = (cluster('LeafSet017', 220, 0.14, 6, (0.7, 1.0, 0.6), spread=0.4, twig=False), 1)
CAT['blossom'] = (cluster('LeafSet024', 200, 0.13, 7, flowers='FlowerSet001'), 1); CAT['bougain'] = (cluster('LeafSet024', 220, 0.12, 8, (0.8, 0.95, 0.7), flowers='FlowerSet001', fk=0.4, ft=(1.3, 0.45, 0.85)), 1)
CAT['hedge'] = (cluster('LeafSet024', 400, 0.1, 9, (0.75, 0.9, 0.7), spread=0.42, twig=False), 1)

def tuft(seed, c0, c1, n=90, S=256, wmax=5, flowers=False, lean=0.5, wide=0.0):
    def b():
        R = random.Random(seed); K = 2; im = Image.new('RGBA', (S * K, S * K), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        A_, B_ = np.array(rgb8(c0)), np.array(rgb8(c1))
        for i in range(n):
            x = S * K * (0.5 + (R.uniform(-wide, wide) if wide else R.gauss(0, 0.13))); h = S * K * R.uniform(0.45, 0.95) * ((1 - 0.6 * (abs(x / S / K - 0.5) / wide) ** 3) if wide else 1); ln = R.uniform(-lean, lean) * h + (x - S * K / 2) * (0.1 if wide else 0.8); w = R.uniform(wmax * 0.6, wmax * 1.3) * K
            sh = 0.6 + 0.5 * i / n; prev = None; N = 8
            for j in range(N + 1):
                t = j / N; px = x + ln * t * t; py = S * K - h * t + abs(ln) * 0.25 * t * t; ww = w * (1 - t) + 0.5
                cur = ((px - ww, py), (px + ww, py))
                if prev: cc = tuple(int(min(255, v)) for v in (A_ + (B_ - A_) * t) * sh); d.polygon([prev[0], prev[1], cur[1], cur[0]], fill=cc + (255,))
                prev = cur
            if flowers and R.random() < (0.03 if wide else 0.15):
                fc = R.choice([(240, 240, 230), (240, 200, 60), (200, 90, 160), (150, 120, 220)]); d.ellipse([px - 9, py - 9, px + 9, py + 9], fill=fc + (255,))
        a = arr(im.resize((S, S), Image.LANCZOS)); return foliage(a.copy(), 0.7)
    return b
CAT['tuft'] = (tuft(1, '#2c4a18', '#7a9a40'), 1); CAT['tuft2'] = (tuft(2, '#34501c', '#9aa850', 70, flowers=True), 1)
CAT['turf'] = (tuft(5, '#2c4418', '#5a7432', 150, 256, 3.5, lean=0.5, wide=0.44), 1); CAT['turf2'] = (tuft(6, '#2e461a', '#667c36', 130, 256, 3.5, flowers=True, lean=0.5, wide=0.44), 1)
CAT['dune'] = (tuft(3, '#5a5a40', '#b0a888', 70, wmax=3, lean=0.7), 1); CAT['reeds'] = (tuft(4, '#2a4020', '#6a8a40', 40, wmax=7, lean=0.25), 1)

def frond(seed, c0, c1, n=26, S=512, width=0.3, droop=0.5):
    def b():
        R = random.Random(seed); K = 2; Z = S * K; im = Image.new('RGBA', (Z, Z), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        A_, B_ = np.array(rgb8(c0)), np.array(rgb8(c1))
        for i in range(n):
            t = 0.08 + 0.9 * i / n; y = Z * (1 - t); L = Z * width * math.sin(min(1, t * 1.1 + 0.1) * math.pi) ** 0.7 + 20
            for s in (-1, 1):
                cc = tuple(int(min(255, v)) for v in (A_ + (B_ - A_) * t) * R.uniform(0.8, 1.15)); w = Z / n * 0.6
                tip = (Z / 2 + s * L, y - L * droop); mid = (Z / 2 + s * L * 0.5, y - L * droop * 0.6)
                d.polygon([(Z / 2, y), (mid[0], mid[1] - w), tip, (mid[0], mid[1] + w * 0.6)], fill=cc + (255,))
                d.line([(Z / 2, y), mid, tip], fill=tuple(int(v * 0.75) for v in cc) + (255,), width=2)
        d.line([(Z / 2, Z), (Z / 2, Z * 0.03)], fill=tuple(int(v) for v in A_ * 1.2) + (255,), width=8)
        return foliage(arr(im.resize((S, S), Image.LANCZOS)).copy(), 0.5)
    return b
CAT['fern'] = (frond(1, '#2a4a1a', '#7aa848', 26, width=0.4, droop=0.35), 1); CAT['palm'] = (frond(2, '#3a5a20', '#98b858', 40, width=0.42, droop=0.9), 1)

def bigleaf(i, j, tint=(1, 1, 1)):
    def b():
        sp = sorted(sprites(i), key=lambda s: -s.shape[0] * s.shape[1])[j]
        a = rs(sp, 192, 256); a[..., :3] *= tint; return foliage(a, 0.4)
    return b
CAT['leaf1'] = (bigleaf('LeafSet014', 0), 0.75); CAT['leaf2'] = (bigleaf('LeafSet004', 0), 0.75); CAT['leaf3'] = (bigleaf('LeafSet024', 0), 0.75)

@made('bamboo_l')
def _bl():
    R = random.Random(5); S = 512; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for k in range(16):
        a = -1.4 + k * 0.18 + R.uniform(-0.1, 0.1); x, y = S / 2, S * 0.92
        for j in range(9):
            L = R.uniform(70, 120); aa = a + R.uniform(-0.7, 0.7); t = 0.3 + j * 0.09
            bx, by = x + math.sin(a) * S * 0.55 * t, y - math.cos(a) * S * 0.55 * t
            tx, ty = bx + math.sin(aa) * L, by - math.cos(aa) * L + 25; nx, ny = math.cos(aa) * 9, math.sin(aa) * 9
            mx, my = (bx + tx) / 2, (by + ty) / 2; g = R.randint(90, 150)
            d.polygon([(bx, by), (mx + nx, my + ny), (tx, ty), (mx - nx, my - ny)], fill=(int(g * 0.55), g, int(g * 0.3), 255))
        d.line([(x, y), (x + math.sin(a) * S * 0.5, y - math.cos(a) * S * 0.5)], fill=(70, 80, 40, 255), width=3)
    return foliage(arr(im).copy(), 0.5)

# ------------------------------------------------------------------ drawn surfaces
def canvas(w, h, bg=(0, 0, 0)):
    im = Image.new('RGB', (w, h), rgb8(bg) if isinstance(bg, str) else bg); return im, ImageDraw.Draw(im)

@made('infinity')
def _inf():
    S = 512; im, d = canvas(S, S, (6, 4, 6))
    for i in range(16):
        s = 0.86 ** i; a = 0.85 ** i; hw = S / 2 * s - 8
        if hw < 2: break
        d.rectangle([S / 2 - hw, S / 2 - hw + i * 3, S / 2 + hw, S / 2 + hw + i * 3], outline=(int(255 * a), int(40 * a), int(40 * a)), width=max(1, int(9 * s)))
    c = arr(im); return dict(c=np.clip(c + blur(c, 8, False) * 1.5, 0, 1))
@made('shoji', 0.5)
def _shoji():
    w, h = 256, 512; n = nz(w, h, 16, 3); c = np.ones((h, w, 3), np.float32) * col('#f0e6d0') * (0.9 + 0.12 * n[..., None]); m = np.zeros((h, w), np.float32)
    for x in range(0, w + 1, 64): m[:, max(0, x - 4):x + 4] = 1
    for y in range(0, h + 1, 85): m[max(0, y - 4):y + 4, :] = 1
    m[:10] = m[-10:] = 1; m[:, :10] = m[:, -10:] = 1
    c = mix(c, col('#5a3c24') * (0.8 + 0.4 * n[..., None]), m); return dict(c=c, n=nrm(blur(m, 1.5, False), 4), r=0.7)
@made('chipfloor')
def _chip():
    A = acg('Chip006', 1024); c = A['c']; l = lum(c); c = np.dstack([l * 0.75, l * 0.85, l]) * 0.8
    return dict(c=c, n=A['n'][..., :2] * 2 - 1, r=A['r'] * 0.6, m=A['m'])
@made('largeglass', 0.625)
def _lg():
    w, h = 320, 512; im, d = canvas(w, h, (150, 160, 165)); R = random.Random(3); k = (70, 55, 40)
    d.line([0, h // 2, w, h // 2], fill=(30, 30, 30), width=8)
    d.ellipse([60, 40, 280, 110], fill=(120, 110, 100), outline=k, width=3)
    for i in range(3): d.rectangle([110 + i * 50, 60, 140 + i * 50, 90], fill=(160, 170, 175))
    d.polygon([(70, 60), (120, 80), (100, 220), (60, 230)], fill=(130, 100, 70), outline=k)
    for i in range(9): d.polygon([(40 + i * 12, 290 + (i % 3) * 8), (52 + i * 12, 300 + (i % 3) * 8), (46 + i * 12, 350 + (i % 3) * 8)], fill=(120, 80, 60), outline=k)
    d.rectangle([50, 380, 150, 460], outline=k, width=4); d.ellipse([70, 400, 130, 440], outline=k, width=3)
    for i in range(3): d.ellipse([130 + i * 22, 400 - i * 10, 150 + i * 22, 450 - i * 10], fill=(110, 80, 60), outline=k)
    for i in range(3): d.ellipse([230, 330 + i * 40, 290, 350 + i * 40], outline=k, width=3)
    for o in ((40, 150), (250, 420)):
        for _ in range(9):
            x, y = o; a = R.uniform(0, 6.3)
            for _ in range(8): a += R.uniform(-0.4, 0.4); nx, ny = x + math.cos(a) * 22, y + math.sin(a) * 22; d.line([x, y, nx, ny], fill=(230, 235, 240), width=1); x, y = nx, ny
    return dict(c=arr(im), r=0.08, m=0.3)
@made('paper', 0.75)
def _paper():
    w, h = 192, 256; im, d = canvas(w, h, (225, 222, 210)); R = random.Random(1); d.rectangle([16, 16, 120, 28], fill=(50, 50, 55))
    for y in range(44, 240, 9):
        x = 16
        while x < 170:
            l = R.randint(6, 26); d.rectangle([x, y, min(176, x + l), y + 3], fill=(90, 90, 95)); x += l + 5
            if R.random() < 0.06: break
    return dict(c=arr(im), r=0.85)
@made('zeros', 0.75)
def _zeros():
    im, d = canvas(192, 256, (232, 230, 222)); f = fonts.font('mono', 16)
    for y in range(12, 250, 18): d.text((10, y), '0' * 20, font=f, fill=(40, 40, 45))
    return dict(c=arr(im), r=0.85)
@made('keys', 3.0)
def _keys():
    w, h = 384, 128; im, d = canvas(w, h, (20, 20, 22)); hm, hd = canvas(w, h)
    for j in range(5):
        x = 6
        while x < w - 20:
            kw = 120 if j == 4 and 90 < x < 130 else 22
            d.rounded_rectangle([x, 6 + j * 24, x + kw, 26 + j * 24], 3, fill=(70, 70, 74)); d.rectangle([x + 5, 10 + j * 24, x + 10, 14 + j * 24], fill=(190, 190, 190))
            hd.rounded_rectangle([x, 6 + j * 24, x + kw, 26 + j * 24], 3, fill=(255, 255, 255)); x += kw + 4
    return dict(c=arr(im), n=nrm(blur(arr(hm)[..., 0], 1.5, False), 3), r=0.45)
@made('vent')
def _vent():
    S = 256; y, x = np.mgrid[0:S, 0:S] / S; sl = (y * 12) % 1; fr = ((x < 0.07) | (x > 0.93) | (y < 0.07) | (y > 0.93)).astype(np.float32)
    h = np.maximum(fr, sl * 0.8).astype(np.float32); c = (0.25 + 0.5 * h)[..., None] * np.ones(3, np.float32) * (0.85 + 0.3 * pnoise(S, 6, 2)[..., None])
    return dict(c=c, n=nrm(blur(h, 1, False), 6), r=0.5, m=0.6)
@made('grille')
def _grille():
    S = 256; y, x = (np.mgrid[0:S, 0:S] + 0.5) / S * 2 - 1; r = np.sqrt(x * x + y * y); a = np.arctan2(y, x)
    ring = ((r * 9) % 1 < 0.3) | (np.abs(x) < 0.02) | (np.abs(y) < 0.02); blade = ((a * 3 / math.pi + r * 1.5) % 1) < 0.55
    inner = np.where(blade, 0.16, 0.05); v = np.where(r < 0.9, np.where(ring, 0.6, inner), 0.75).astype(np.float32); h = np.where(r < 0.9, ring * 0.8, 1.0).astype(np.float32)
    return dict(c=np.repeat(v[..., None], 3, 2), n=nrm(blur(h, 1, False), 4), r=0.5)
@made('speaker')
def _spk():
    S = 256; r = radial(S); h = np.where(r < 0.25, 0.6 - r, np.where(r < 0.8, r, 0.9 + 0.1 * np.sin((r - 0.8) * 30))).astype(np.float32)
    v = np.where(r < 0.92, 0.08 + 0.05 * np.sin(r * 80) * (r > 0.25), 0.12).astype(np.float32)
    return dict(c=np.repeat(v[..., None], 3, 2), n=nrm(blur(h, 2, False), 40), r=0.6)
@made('labels')
def _labels():
    S = 512; im, d = canvas(S, S); R = random.Random(8)
    words = ['SUNTORY', 'KIRIN', 'OLD NO.7', 'HAKUSHU', 'RESERVE', 'NIKKA', 'MALTA', 'ASAHI', 'ROYAL', 'YAMAZAKI', 'GOLD', 'XO', 'RYE', 'GIN', 'SAKE', 'UMESHU']
    for i in range(16):
        x, y = (i % 4) * 128, (i // 4) * 128; bg = R.choice([(230, 220, 190), (20, 20, 20), (140, 20, 20), (20, 50, 90), (240, 240, 235), (30, 70, 40)]); fg = (30, 25, 20) if sum(bg) > 400 else (225, 195, 120)
        d.rectangle([x, y, x + 127, y + 127], fill=bg); d.rectangle([x + 8, y + 8, x + 119, y + 119], outline=fg, width=2)
        d.ellipse([x + 48, y + 22, x + 80, y + 54], outline=fg, width=3); f = fonts.font('roman', 17); d.text((x + 64, y + 76), words[i], font=f, fill=fg, anchor='mm')
        for k in range(3): d.line([x + 30, y + 96 + k * 6, x + 98, y + 96 + k * 6], fill=fg, width=1)
    return dict(c=arr(im), r=0.6)
@made('spines', 4.0)
def _spines():
    w, h = 512, 128; im, d = canvas(w, h); R = random.Random(4)
    for i in range(16):
        x = i * 32; bg = R.choice([(90, 25, 20), (25, 50, 35), (30, 35, 70), (80, 55, 30), (40, 30, 28), (120, 100, 70), (60, 20, 40), (150, 140, 120), (30, 70, 80)])
        d.rectangle([x, 0, x + 31, h], fill=bg); g = (190, 160, 90) if sum(bg) < 300 else (40, 30, 30)
        for y in (10, 16, 108, 114): d.line([x + 3, y, x + 28, y], fill=g, width=2)
        if R.random() < 0.6: d.rectangle([x + 5, 28, x + 26, 60], fill=tuple(int(v * 0.5) for v in bg))
        for y in range(34, 56, 7): d.line([x + 9, y, x + 22, y], fill=g, width=2)
    c = arr(im); xx = (np.arange(w) % 32) / 31.0; sh = (0.55 + 0.45 * np.sin(xx * math.pi))[None, :, None]
    return dict(c=(c * sh).astype(np.float32), r=0.6)
@made('goods')
def _goods():
    S = 512; im, d = canvas(S, S); R = random.Random(11)
    for i in range(16):
        x, y = (i % 4) * 128, (i // 4) * 128; bg = tuple(R.randint(30, 230) for _ in range(3)); fg = tuple(255 - v // 2 for v in bg)
        d.rectangle([x, y, x + 127, y + 127], fill=bg); d.rectangle([x, y + 70, x + 127, y + 100], fill=fg); d.ellipse([x + 34, y + 14, x + 94, y + 64], fill=tuple(255 - v for v in bg))
        d.text((x + 64, y + 85), R.choice(['NEO', 'ZAP', 'KRILL', 'MOJO', 'SOMA', 'KAI', 'POP', 'MAX']), font=fonts.font('cond', 28), fill=bg, anchor='mm')
    return dict(c=arr(im), r=0.4)
@made('leds', 2.0)
def _leds():
    w, h = 256, 128; im, d = canvas(w, h, (4, 4, 5)); R = random.Random(2)
    for j in range(8):
        for i in range(24):
            if R.random() < 0.45: d.rectangle([6 + i * 10, 6 + j * 15, 11 + i * 10, 11 + j * 15], fill=R.choice([(60, 255, 90), (255, 160, 30), (255, 40, 30), (60, 160, 255), (60, 255, 90)]))
    return dict(c=arr(im))
@made('static')
def _static():
    v = rnd(3).random((128, 128)).astype(np.float32); v = cv2.resize(v, (256, 256), interpolation=cv2.INTER_NEAREST); return dict(c=np.repeat((v * 0.8)[..., None], 3, 2))
@made('menu', 1.5)
def _menu():
    w, h = 384, 256; im, d = canvas(w, h, (24, 26, 24)); R = random.Random(6)
    d.text((w / 2, 30), 'MENU', font=fonts.font('marker', 34), fill=(240, 220, 160), anchor='mm')
    for i, t in enumerate(['ESPRESSO', 'CAFE AU LAIT', 'MATCHA', 'CROISSANT', 'RAMEN', 'GYOZA', 'SAKE', 'HIGHBALL']):
        x, y = 24 + (i // 4) * 180, 70 + (i % 4) * 42; d.text((x, y), t, font=fonts.font('marker', 17), fill=(225, 225, 220)); d.text((x + 130, y + 18), f'{R.randint(2, 19)}00', font=fonts.font('marker', 14), fill=(230, 150, 120))
    return dict(c=arr(im), r=0.9)
@made('mosaic')
def _mosaic():
    S = 256; y, x = np.mgrid[0:S, 0:S] / S; u = x * 12; v = y * 6; r = np.abs((u % 1) - 0.5) + np.abs((v % 1) - 0.5)
    star = (np.minimum(r, np.maximum(np.abs((u % 1) - 0.5), np.abs((v % 1) - 0.5)) * 1.35) < 0.33)
    c = np.where(star[..., None], col('#ffd070'), col('#e04020')); c = np.where((r > 0.62)[..., None], col('#30a0ff'), c)
    grout = (np.abs(r - 0.62) < 0.03) | (np.abs(r - 0.4) < 0.03); c = np.where(grout[..., None], col('#201008'), c)
    return dict(c=c.astype(np.float32))
@made('rasta', 1.5)
def _rasta():
    w, h = 384, 256; c = np.zeros((h, w, 3), np.float32)
    for i, k in enumerate(['#b02020', '#e0b020', '#208040']): c[i * h // 3:(i + 1) * h // 3] = col(k)
    return dict(c=c * (0.8 + 0.3 * nz(w, h, 32, 1)[..., None]), r=0.9)
@made('crowd', 4.0)
def _crowd():
    w, h = 1024, 256; im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im); R = random.Random(9)
    for row in range(3):
        for i in range(16):
            if R.random() < 0.12: continue
            x = i * 64 + 32 + R.randint(-12, 12) + (row % 2) * 20; y = 70 + row * 70 + R.randint(-8, 8); k = 0.6 + row * 0.2
            sh = tuple(int(v * k) for v in R.choice([(60, 60, 70), (90, 50, 45), (50, 70, 80), (110, 100, 90), (40, 40, 45), (120, 60, 90), (70, 90, 60)]))
            sk = tuple(int(v * k) for v in R.choice([(200, 160, 130), (150, 105, 80), (100, 70, 55), (220, 180, 150)]))
            d.rounded_rectangle([x - 30, y + 22, x + 30, y + 130], 18, fill=sh + (255,)); d.ellipse([x - 15, y - 16, x + 15, y + 22], fill=sk + (255,)); d.chord([x - 16, y - 19, x + 16, y + 14], 180, 360, fill=(20, 16, 14, 255))
    a = arr(im.filter(ImageFilter.GaussianBlur(1.2))); return dict(c=a[..., :3], o=a[..., 3], r=0.9)
@made('clock')
def _clock():
    S = 256; im, d = canvas(S, S, (225, 215, 190)); d.ellipse([6, 6, 250, 250], outline=(60, 45, 20), width=8)
    for i in range(12):
        a = i / 12 * math.tau; d.line([128 + math.sin(a) * 95, 128 - math.cos(a) * 95, 128 + math.sin(a) * 110, 128 - math.cos(a) * 110], fill=(30, 25, 20), width=6)
    d.line([128, 128, 80, 90], fill=(20, 20, 20), width=8); d.line([128, 128, 190, 70], fill=(20, 20, 20), width=5)
    return dict(c=arr(im), r=0.3)
@made('net')
def _net():
    A = acg('Net002A', 256); return dict(c=A['c'], o=A['o'], r=0.8)

# ------------------------------------------------------------------ signage
def _key(*a): return hashlib.md5(repr(a).encode()).hexdigest()[:10]
def _cached(name, build):
    n = surf.safe(name); stamp = f'{surf.IMG}/{n}.v'
    if not (surf.has_image(n) and os.path.exists(stamp) and open(stamp).read() == VER):
        d = build(); c = d.pop('c'); surf.image(n, np.clip(c, 0, 1), **d); open(stamp, 'w').write(VER)
    i = surf.info(n); return n, i['w'] / i['h']

def _fontfor(text, f, dflt='cond'):
    if fonts.is_cjk(text): return f if f and (f.startswith('jp') or f == 'dot') else ('jpround' if dflt == 'tube' else 'jp')
    if any(ord(ch) > 255 for ch in text) and f in ('tech', 'orbit', 'monoton', 'wide', 'script', 'tube'): return 'sans'
    return f or dflt

def textmask(text, f, px=96, vert=False, track=0.0, pad=0.3, stroke=0):
    """Tight white-on-black mask of a line of text."""
    F = fonts.font(f, px)
    chars = list(text)
    if vert:
        adv = px * (1.08 + track); W, H = int(px * 1.6), int(adv * len(chars) + px)
        im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
        for i, ch in enumerate(chars):
            if ch in 'ー－-': d.text((W / 2, px / 2 + adv * (i + 0.5)), '｜', font=fonts.font('jp', px), fill=255, anchor='mm', stroke_width=stroke, stroke_fill=255)
            else: d.text((W / 2, px / 2 + adv * (i + 0.5)), ch, font=F, fill=255, anchor='mm', stroke_width=stroke, stroke_fill=255)
    else:
        ws = [F.getlength(ch) + px * track for ch in chars]; W, H = int(sum(ws) + px), int(px * 2)
        im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); x = px / 2
        if track == 0: d.text((x, H / 2), text, font=F, fill=255, anchor='lm', stroke_width=stroke, stroke_fill=255)
        else:
            for ch, w in zip(chars, ws): d.text((x, H / 2), ch, font=F, fill=255, anchor='lm', stroke_width=stroke, stroke_fill=255); x += w
    bb = im.getbbox() or (0, 0, W, H); p = int(px * pad)
    out = Image.new('L', (bb[2] - bb[0] + 2 * p, bb[3] - bb[1] + 2 * p)); out.paste(im.crop(bb), (p, p)); return arr(out)

def _dims(m, short=128, mx=1024):
    h, w = m.shape; k = short / min(w, h)
    if max(w, h) * k > mx: k = mx / max(w, h)
    return q64(w * k), q64(h * k)

def neon(text, c='#ff3060', f=None, vert=False, border=False, res=192, c2=None):
    """Neon tubing on black, for additive or emissive use. -> (image, aspect)"""
    f = _fontfor(text, f, 'tube')
    def b():
        m = textmask(text, f, 128, vert, 0.04, 0.55 if border else 0.35)
        if border:
            t = 40; m = np.pad(m, t); im = Image.fromarray(u8(m)); d = ImageDraw.Draw(im); d.rounded_rectangle([t, t, m.shape[1] - t, m.shape[0] - t], 40, outline=128, width=10); m = arr(im)
        tube = (m > 0.75).astype(np.float32); rim = ((m > 0.3) & (m <= 0.75)).astype(np.float32)
        if f in ('jp', 'jpbold', 'cond', 'jpround', 'sans', 'script', 'wide'):  # hollow out heavy faces into an outline tube
            e = cv2.erode(tube, np.ones((11, 11), np.uint8)); tube = tube - e * 0.85
        core = cv2.GaussianBlur(cv2.erode(tube, np.ones((5, 5), np.uint8)), (0, 0), 2)
        C, C2 = col(c), col(c2 or c)
        o = tube[..., None] * C * 1.0 + core[..., None] * 0.35 + rim[..., None] * C2
        o = o + cv2.GaussianBlur(tube, (0, 0), 6)[..., None] * C * 0.5 + cv2.GaussianBlur(tube, (0, 0), 22)[..., None] * C * 0.25
        if border: o = o + cv2.GaussianBlur(rim, (0, 0), 8)[..., None] * C2 * 0.6
        h, w = m.shape; yy, xx = np.mgrid[0:h, 0:w]; edge = np.minimum.reduce([yy, xx, h - 1 - yy, w - 1 - xx]); o = o * sstep(0, 30, edge)[..., None]
        return dict(c=rs(np.clip(o, 0, 1).astype(np.float32), *_dims(m, res)))
    return _cached('n_' + _key(text, c, f, vert, border, res, c2), b)

def sign(text, fg='#ffffff', bg='#202020', f=None, vert=False, sub=None, border=True, res=128, wear=0.3, track=0.03, ar=None):
    """A printed or backlit sign board. -> (image, aspect)"""
    f = _fontfor(text, f)
    def b():
        m = textmask(text, f, 128, vert, track, 0.4)
        if sub:
            s = textmask(sub, _fontfor(sub, None, 'sans'), 56, False, 0.15, 0.1); W = max(m.shape[1], s.shape[1] + 60)
            o = np.zeros((m.shape[0] + s.shape[0] + 30, W), np.float32); x = (W - m.shape[1]) // 2; o[:m.shape[0], x:x + m.shape[1]] = m
            x = (W - s.shape[1]) // 2; o[m.shape[0] - 20:m.shape[0] - 20 + s.shape[0], x:x + s.shape[1]] = np.maximum(o[m.shape[0] - 20:m.shape[0] - 20 + s.shape[0], x:x + s.shape[1]], s); m = o
        h, w = m.shape
        if ar:
            if w / h < ar: p = int((h * ar - w) / 2); m = np.pad(m, ((0, 0), (p, p)))
            else: p = int((w / ar - h) / 2); m = np.pad(m, ((p, p), (0, 0)))
            h, w = m.shape
        if border:
            t = int(min(h, w) * 0.06); k = max(3, int(min(h, w) * 0.025)); m = m.copy()
            m[t:t + k, t:w - t] = 1; m[h - t - k:h - t, t:w - t] = 1; m[t:h - t, t:t + k] = 1; m[t:h - t, w - t - k:w - t] = 1
        W, H = _dims(m, res); m = rs(m, W, H)
        c = mix(np.ones((H, W, 3), np.float32) * col(bg), col(fg), m)
        if wear:
            n = nz(W, H, 8, len(text)); c = c * (1 - wear * 0.5 * sstep(0.4, 0.9, n))[..., None]
        return dict(c=c, r=0.45)
    return _cached('g_' + _key(text, fg, bg, f, vert, sub, border, res, wear, track, ar), b)

def stencil(text, c='#e0e0d0', f='stencil', res=96, wear=0.5):
    """Painted lettering as a decal."""
    f = _fontfor(text, f)
    def b():
        m = textmask(text, f, 128, False, 0.05, 0.15); W, H = _dims(m, res); m = rs(m, W, H)
        n = nz(W, H, 16, len(text) + 3, 5); o = m * (1 - wear * sstep(0.45, 0.7, n))
        return dict(c=np.ones((H, W, 3), np.float32) * col(c), o=o.astype(np.float32), r=0.7)
    return _cached('t_' + _key(text, c, f, res, wear), b)

def term(lines, c='#40ff90', bg='#040a06', size=(384, 256), title=None):
    """A terminal screen with lines of text."""
    lines = tuple(lines)
    def b():
        W, H = size; im, d = canvas(W, H, bg); C = rgb8(c); f = fonts.font('mono', max(12, H // 13)); y = 12
        d.rectangle([3, 3, W - 4, H - 4], outline=tuple(v // 2 for v in C), width=2)
        if title: d.rectangle([3, 3, W - 4, 12 + H // 11], fill=C); d.text((12, 8), title, font=f, fill=rgb8(bg)); y = 22 + H // 11
        for l in lines: d.text((14, y), l, font=f, fill=C); y += H // 11
        a = arr(im); return dict(c=np.clip(a + blur(a, 4, False) * 0.6, 0, 1))
    return _cached('x_' + _key(lines, c, bg, size, title), b)

def sub(i, cols=4, rows=4, inset=0.01):
    """UV rect (v up) of cell i in a grid atlas."""
    x, y = i % cols, (i // cols) % rows
    return ((x + inset) / cols, 1 - (y + 1 - inset) / rows, (x + 1 - inset) / cols, 1 - (y + inset) / rows)
