# Packs simplified props into one mesh pack and one texture atlas.
# python3 props_build.py <extracted dir> <cards dir>
import sys, os, json, re
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from pack import Pack, ROOT
from fetch import MODELS

SRC, CARDS = sys.argv[1:3]
SCALE = {'sshelf': .1, 'rock2': 5, 'fern': 1.6, 'laptop': .6, 'chess': .8}
RENAME = {}
BIG = {'armchair', 'sofa', 'sofa3', 'lounge', 'desk', 'gbed', 'rock', 'drock', 'shelf', 'cafe', 'gchair'}
SMALL = {'vase', 'bag', 'box', 'case', 'rock2', 'tv2', 'lamp', 'mstool', 'util', 'crate', 'ottoman', 'hlamp', 'binder', 'clip', 'tape', 'frame', 'cam', 'medbox', 'sconce', 'pbox', 'kettle', 'notes', 'mlamp', 'buoy', 'keg', 'side', 'barrier', 'barrel'}
W, H = 2048, 4096
A = np.zeros((H, W, 4), np.uint8); A[..., 3] = 255
B = np.zeros((H, W, 3), np.uint8); B[...] = (128, 128, 180)
occ = np.zeros((H // 64, W // 64), bool)
def alloc(s):
    n = s // 64
    for y in range(occ.shape[0] - n + 1):
        for x in range(occ.shape[1] - n + 1):
            if not occ[y:y + n, x:x + n].any(): occ[y:y + n, x:x + n] = True; return x * 64, y * 64
    raise SystemExit('atlas full')
def put(x, y, s, rgba, nrm):
    A[y:y + s, x:x + s] = rgba; B[y:y + s, x:x + s] = nrm
def bleed(a):
    m = a[..., 3] > 100
    if m.any() and not m.all():
        i = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); a[..., :3] = a[i[0], i[1], :3]
    return a
def img(f, s, mode='RGB'): return np.asarray(Image.open(f).convert(mode).resize((s, s), Image.LANCZOS)).copy()

tiles = {}
def tile(info, s):
    key = info['d'] or (tuple(info['col']), tuple(info['em']))
    if key in tiles: return tiles[key]
    cut = info['alpha'] in ('MASK', 'BLEND') and bool(info['d'])
    if not info['d']:
        s = 64; x, y = alloc(s)
        em = max(info['em']) > 0
        c = np.array(info['em'] if em else info['col'][:3]); c = (np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
        put(x, y, s, np.dstack([np.full((s, s), v, np.uint8) for v in (*c, 255)]), np.dstack([np.full((s, s), 128, np.uint8)] * 2 + [np.full((s, s), int(info['rough'] * 255), np.uint8)]))
        t = tiles[key] = (x + 16, y + 16, 32, False, 0.0, 3.0 if em else 0.0); return t
    x, y = alloc(s); pad = 4; n = s - 2 * pad
    d = img(info['d'], n, 'RGBA')
    if cut:
        # glTF alpha often ships in a separate map
        alt = re.sub(r'_diff_', '_alpha_', info['d'])
        for cand in (alt, alt.replace('.jpg', '.png')):
            if os.path.exists(cand): d[..., 3] = img(cand, n, 'L')
        d = bleed(d)
    else: d[..., 3] = 255
    nr = img(info['n'], n) if info['n'] else np.full((n, n, 3), 128, np.uint8)
    metal = 0.0
    if info['a']:
        a = img(info['a'], n); nr[..., 2] = a[..., 1]; metal = float(a[..., 2].mean() / 255)
        d[..., :3] = (d[..., :3] * (0.5 + 0.5 * a[..., :1] / 255)).astype(np.uint8)
    else: nr[..., 2] = int(info['rough'] * 255)
    P = lambda a: np.pad(a, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
    put(x, y, s, P(d), P(nr))
    t = tiles[key] = (x + pad, y + pad, n, cut, round(metal, 2) if metal > .3 else 0.0, 0.0); return t

meta = {'m': {}, 'cards': {}}
cards = json.load(open(f'{CARDS}/cards.json'))
AUTUMN = {'gold0': ('tree0', (1.0, .62, .16)), 'red0': ('tree20', (.85, .25, .1)), 'gold1': ('tree1', (.95, .45, .12))}
for k, (src, _) in AUTUMN.items(): cards[k] = cards[src]
for k, size in cards.items():
    s = 512; x, y = alloc(s); d = bleed(img(f'{CARDS}/{AUTUMN[k][0] if k in AUTUMN else k}.png', s, 'RGBA'))
    if k in AUTUMN:
        f = d[..., :3].astype(np.float32) / 255; leaf = np.clip((f[..., 1] - f[..., 0]) * 12 + .3, 0, 1)[..., None]
        l = f.mean(-1, keepdims=True) * 2.6
        d[..., :3] = (np.clip(f * (1 - leaf) + l * np.array(AUTUMN[k][1]) * leaf, 0, 1) * 255).astype(np.uint8)
    put(x, y, s, d, np.dstack([np.full((s, s), 128, np.uint8)] * 2 + [np.full((s, s), 200, np.uint8)]))
    meta['cards'][k] = [x / W, y / H, (x + s) / W, (y + s) / H, round(size, 3)]

pk = Pack()
order = sorted((k for k in MODELS if k != 'bust'), key=lambda k: (k not in BIG, k in SMALL))
for k in order:
    D = np.load(f'{SRC}/{k}.npz'); info = json.loads(str(D['info']))
    s = 384 if k in BIG else 128 if k in SMALL else 256
    groups = {False: [], True: []}
    for i, inf in enumerate(info):
        if 'glass' in inf['name'] and inf['alpha'] == 'BLEND' and k != 'slamp': continue
        if k in ('sconce', 'lamp', 'mlamp') and inf['name'].endswith(('bulb', 'light', 'globe')): inf = dict(inf, d='', em=[1, .8, .5])
        if inf['name'].endswith('_screen'): inf = dict(inf, d='', em=[.5, .7, 1])
        if k == 'chand' and 'lamps' in inf['name']: inf = dict(inf, d='', em=[1, .8, .5])
        if k == 'slamp' and ('bulb' in inf['name'] or 'glass' in inf['name']): inf = dict(inf, d='', em=[1, .8, .5])
        if k == 'hlamp' and 'glass' in inf['name']: inf = dict(inf, d='', em=[1, .85, .6])
        if 'fringe' in inf['name']: continue
        t = tile(inf, s if i == 0 else max(128, s // 2 // 64 * 64))
        P, N, U = D[f'P{i}'].reshape(-1, 3) * SCALE.get(k, 1), D[f'N{i}'].reshape(-1, 3), np.clip(D[f'U{i}'].reshape(-1, 2), 0, 1)
        uv = np.stack([(t[0] + U[:, 0] * t[2]) / W, (t[1] + (1 - U[:, 1]) * t[2]) / H], 1)
        groups[t[3]].append((P, N, uv, np.tile([t[5] * 20, t[4] * 255], (len(P), 1))))
    allP = np.concatenate([g[0] for v in groups.values() for g in v]); sc = float(np.abs(allP).max())
    parts = []
    for cut, g in groups.items():
        if not g: continue
        P, N, uv, E = (np.concatenate([q[j] for q in g]) for j in range(4))
        key = np.concatenate([np.round(P / sc * 32767), np.round(N * 127), np.round(uv * 65535), E], 1).astype(np.int32)
        u, inv = np.unique(key, axis=0, return_inverse=True)
        parts.append(dict(cut=cut, n=len(u), p=pk.add(np.diff(u[:, :3], axis=0, prepend=0).T.astype('<i2')), nr=pk.add(u[:, 3:6].T.astype('i1')),
                          t=pk.add(np.diff(u[:, 6:8], axis=0, prepend=0).T.astype('<u2')), e=pk.add(u[:, 8:10].T.astype('u1')), i=pk.add(np.diff(inv.ravel(), prepend=0).astype('<u2'))))
    meta['m'][RENAME.get(k, k)] = dict(sc=sc, parts=parts, size=[round(float(v), 3) for v in allP.max(0) - allP.min(0)])
used = (np.where(occ.any(1))[0].max() + 1) * 64
print('atlas rows used', used)
os.makedirs(ROOT + '/models', exist_ok=True)
Image.fromarray(A).save(ROOT + '/models/props.webp', quality=78, method=5)
Image.fromarray(B).resize((W // 2, H // 2), Image.LANCZOS).save(ROOT + '/models/props_n.webp', quality=75, method=5)
print(pk.save(ROOT + '/models/props.bin', meta) // 1024, 'KB')
