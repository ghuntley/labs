"""Packs decimated props into two atlased kits: <kit>.webp albedo, <kit>_n.webp normal x, normal y,
roughness and <kit>_m.webp metalness (red) with height (green), all taken from each scan's PBR maps."""
import os, json
import numpy as np
from PIL import Image
from sources import PROPS, SRC
from pack import Pack, OUT
from relief import from_normals, level
from scipy import ndimage

# rocks are deep enough for their relief to be carved
RELIEF = {'rockA', 'rockB', 'rockC', 'rockD', 'cliff', 'crag'}

KITS = {'wild': ['rockA', 'rockB', 'rockC', 'rockD', 'cliff', 'crag', 'fern', 'firepit', 'drum', 'chestw', 'mcrate', 'barrel', 'gen', 'box', 'post'],
        'hall': ['door', 'chestw', 'bust', 'cabinet', 'commode', 'chair', 'sofa', 'chandelier', 'shelf', 'table', 'side', 'bed', 'chest', 'barrel', 'crate', 'mcrate', 'drum', 'rack', 'box', 'gen', 'lamp', 'sconce', 'desk']}
os.makedirs(OUT + '/props', exist_ok=True)
MUTE = {'rockA': .45, 'rockB': .45, 'rockC': .4, 'rockD': .4, 'crag': .4, 'cliff': .5}


def maps(a):
    j = json.load(open(f'{SRC}/mod/{a}/{a}.gltf'))
    m = next(m for m in j['materials'] if not any(w in m['name'] for w in ('glass', 'bulb', 'chandelier_01_lamp')))
    f = lambda t: f"{SRC}/mod/{a}/{j['images'][j['textures'][t['index']]['source']]['uri']}"
    pbr = m['pbrMetallicRoughness']
    return f(pbr['baseColorTexture']), f(m['normalTexture']) if 'normalTexture' in m else None, f(pbr['metallicRoughnessTexture']) if 'metallicRoughnessTexture' in pbr else None


def metalness(a, arm):
    """Metalness channel of a scan, or None when it has no metal."""
    if not arm: return None
    j = json.load(open(f'{SRC}/mod/{a}/{a}.gltf'))
    m = next(m for m in j['materials'] if not any(w in m['name'] for w in ('glass', 'bulb', 'chandelier_01_lamp')))
    k = m['pbrMetallicRoughness'].get('metallicFactor', 1.0)
    if not k or 'rough' in os.path.basename(arm): return None
    return np.asarray(Image.open(arm).convert('RGB'))[..., 2].astype(np.float32) * k


for kit, names in KITS.items():
    W = 2048; names = sorted(names, key=lambda n: -PROPS[n][2])
    occ = np.zeros((32, 16), bool); place = {}
    for n in names:
        c = PROPS[n][2] // 128
        for y in range(32):
            hit = next((x for x in range(16 - c + 1) if not occ[y:y + c, x:x + c].any()), None)
            if hit is not None: occ[y:y + c, hit:hit + c] = True; place[n] = (hit * 128, y * 128); break
    H = (int(np.where(occ.any(1))[0].max()) + 1) * 128
    A = Image.new('RGBA', (W, H), (90, 90, 90, 255)); Nm = Image.new('RGB', (W, H), (128, 128, 200)); Mm = Image.new('RGB', (W, H), (0, 0, 0))
    pk = Pack(m={})
    for n in names:
        a, _, s = PROPS[n]; d, nr, arm = maps(a); x, y = place[n]; pad = 4; inner = s - 2 * pad
        def put(dst, im):
            arr = np.asarray(im.resize((inner, inner), Image.LANCZOS)); arr = np.pad(arr, ((pad, pad), (pad, pad), (0, 0)), mode='edge'); dst.paste(Image.fromarray(arr), (x, y))
        col = Image.open(d).convert('RGBA')
        if n in MUTE:  # tame the desert ochre so one rock serves snow, ash and moor
            arr = np.asarray(col).astype(np.float32); l = arr[..., :3].mean(2, keepdims=True)
            arr[..., :3] = np.clip((l + (arr[..., :3] - l) * MUTE[n]) * (105 / max(l.mean(), 1)), 0, 255); col = Image.fromarray(arr.astype(np.uint8))
        if n == 'fern':
            from sources import files, get
            u = files(a)['Alpha']['1k']['png']['url']
            col.putalpha(Image.open(get(u, f'{SRC}/mod/{a}/alpha.png')).convert('L').resize(col.size))
        put(A, col)
        nn = np.asarray(Image.open(nr).convert('RGB')) if nr else np.full((8, 8, 3), 128, np.uint8)
        rr = np.asarray(Image.open(arm).convert('RGB').resize((nn.shape[1], nn.shape[0])))[..., 1] if arm else np.full(nn.shape[:2], 200, np.uint8)
        put(Nm, Image.fromarray(np.dstack([nn[..., 0], nn[..., 1], rr])))
        mm = metalness(a, arm); S2 = 512
        fit = lambda v: np.asarray(Image.fromarray(v.astype(np.uint8)).resize((S2, S2), Image.LANCZOS))
        hh = np.full((S2, S2), 255, np.uint8)
        if n in RELIEF:
            nf = np.asarray(Image.fromarray(nn).resize((S2, S2), Image.LANCZOS)).astype(float) / 255
            hh = (level(ndimage.gaussian_filter(from_normals(nf, 8.0), 1.2)) * 255).astype(np.uint8)
        put(Mm, Image.fromarray(np.dstack([fit(mm) if mm is not None else np.zeros((S2, S2), np.uint8), hh, np.zeros((S2, S2), np.uint8)])))
        z = np.load(f'{SRC}/props/{n}.npz'); P, N, T, I = z['P'] * (0.1 if n == 'rack' else 1), z['N'], np.clip(z['T'], 0, 1), z['I']
        lo, hi = P.min(0), P.max(0)
        P = P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
        lo, hi = P.min(0), P.max(0); ext = hi - lo
        T = np.stack([(x + pad + T[:, 0] * inner) / W, (y + pad + T[:, 1] * inner) / H], 1)
        e = {'n': len(P), 'lo': lo.round(4).tolist(), 'ext': ext.round(4).tolist(), 'p': pk.add(np.round((P - lo) / ext * 65535).astype('<u2').T),
             'nr': pk.add(np.round(N * 127).astype('i1').T), 't': pk.add(np.round(T * 65535).astype('<u2').T), 'i': pk.add(I.astype('<u2'))}
        if n == 'fern': e['cut'] = 1
        if n in RELIEF: e['relief'] = 1
        pk.meta['m'][n] = e
    print(kit, W, H, pk.save(f'props/{kit}.bin') // 1024, 'KB')
    (A if kit == 'wild' else A.convert('RGB')).save(f'{OUT}/props/{kit}.webp', quality=80, method=5)
    Nm.resize((W // 2, H // 2), Image.LANCZOS).save(f'{OUT}/props/{kit}_n.webp', quality=80)
    Mm.resize((W // 2, H // 2), Image.LANCZOS).save(f'{OUT}/props/{kit}_m.webp', quality=70)
