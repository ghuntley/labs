"""Packs Blender-built models and decimated scans for js/gfx/props.js.
   python3 models.py MODEL_DIR SCAN_DIR"""
import sys, os, re, glob, json, ast
import numpy as np
from PIL import Image
from pack import Pack, q16, ASSETS, GAME, HERE
from fetch import MODELS, SRC
from multiprocessing import Pool
import edges

MD, SD = sys.argv[1], sys.argv[2]
src = open(f'{HERE}/kit.py').read()
SURF = ast.literal_eval(re.search(r'SURF = (\{.*?\n\})', src, re.S).group(1))
tab = np.array(list(SURF.values()))


def r3(a): return [round(float(v), 3) for v in a]


def fixn(V, N, I):
    """Replace degenerate normals, which would turn into NaNs in the shader."""
    N = np.nan_to_num(N.astype(float)); bad = np.linalg.norm(N, axis=1) < 0.5
    if not bad.any(): return N
    T = V[I]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); acc = np.zeros_like(N)
    for c in range(3): np.add.at(acc, I[:, c], fn)
    l = np.linalg.norm(acc, axis=1, keepdims=True)
    acc = np.where(l > 1e-12, acc / np.maximum(l, 1e-12), [0, 1, 0])
    N[bad] = acc[bad]; return N


CLS = np.array([edges.CLASS[k] for k in SURF])
# Plating that is put together from panels: which surface classes of each model show their seams.
# name: (metres per panel, classes)
HULL = {'saucer': (2.4, (5,)), 'hull': (1.25, (2,)), 'hullfloor': (1.6, (2,)), 'airlock': (.8, (5, 2)), 'canister': (.6, (5,)), 'console_alien': (.5, (2,)), 'pedestal': (.6, (5,)),
        'airliner': (1.8, (5, 1)), 'bomber': (1.6, (5, 1)), 'fighter': (1.1, (5, 1)), 'wreck': (1.6, (5, 0, 1)), 'hangar': (3, (5,)), 'freighter': (4, (1, 5)), 'dragger': (1.2, (1, 5)),
        'tank': (1.2, (1, 5)), 'loco': (1.4, (5,)), 'coach': (1.5, (1,)), 'tram': (1.2, (1,)), 'vat': (.9, (21,)), 'furnace': (.6, (5,)), 'watertower': (1.5, (5,)),
        'terminal': (3, (11, 1)), 'tower60': (3, (11,)), 'skyscraper': (3, (11,)), 'pavilion': (3, (1,)), 'dumpster': (.9, (5,)),
        'bigboard': (1, (2,)), 'mixer': (.55, (1,)), 'tapereel': (.5, (1, 5)), 'truck': (1, (1,)), 'airstair': (1, (1, 5)), 'liftpylon': (1.5, (5,)), 'atgun': (.8, (1, 5))}
TURNED = {'saucer', 'hull', 'canister', 'console_alien', 'pedestal', 'vat', 'watertower', 'pavilion'}
# Far scenery and things too slight or too soft to need edges.
BARE = {'butte', 'block_far', 'shed_far', 'tralf_lo', 'fir_lo', 'fir_snow_lo', 'wires', 'garland', 'bunting', 'stands', 'g_glasses'}
NOCLIP = {'facade_a', 'facade_b', 'facade_c', 'facade_d', 'tenement', 'hofkirche', 'frauenkirche', 'palace', 'opera', 'spire', 'bridge', 'ruin_dome'}


def one(f):
    k = os.path.basename(f)[:-4]; d = np.load(f)
    V, N, C, K, G, A, I = [d[x] for x in 'VNCKGAI']
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    N = fixn(V, N, I); cls = CLS[K]
    bark = cls == edges.CLASS['bark']
    if bark.any():   # trunks are round, however few sides they were given
        _, w = np.unique(np.round(V * 500).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); acc = np.zeros((w.max() + 1, 3))
        np.add.at(acc, w[bark], N[bark]); sm = acc[w[bark]]; N = N.copy(); N[bark] = sm / np.maximum(np.linalg.norm(sm, axis=1, keepdims=True), 1e-6)
    if k in BARE or k[:2] in ('h_', 'g_', 'b_'):
        E = np.full((len(V), 4), edges.FAR * edges.UNIT); X = np.column_stack([cls, np.full(len(V), 255), np.zeros(len(V)), np.zeros(len(V))])
    else:
        size, seams = HULL.get(k, (0, ()))
        src, I, E, X = edges.analyse(V.astype(float), N, cls, I, G, clip=k not in NOCLIP, seams=seams)
        on = (X[:, 3] & edges.SEAMS) > 0; X[on, 2] = round(size * 50); X[on, 3] = X[on, 3] & ~edges.CURVE
        if k not in TURNED: X[on, 3] = X[on, 3] & ~edges.LATHE
        V, N, C, K, G, A = V[src], N[src], C[src], K[src], G[src], A[src]
    return k, V, N, C, K, G, A, I, E, X, json.loads(str(d['marks']))


def kit():
    pk = Pack(); meta = {}
    with Pool(4) as pool: built = pool.map(one, sorted(glob.glob(f'{MD}/*.npz')), chunksize=4)
    for k, V, N, C, K, G, A, I, E, X, mk in built:
        q, box = q16(V)
        col = np.column_stack([np.clip(C, 0, 1) * 255, A * 255]).round()
        s = tab[K]; mat = np.column_stack([s[:, 0] * 255, s[:, 1] * 255, s[:, 2], G]).round()
        pk.head[k] = dict(box=box, p=pk.add(q, 'uint16'), n=pk.add(np.round(N * 127), 'int8'), c=pk.add(col, 'uint8'), m=pk.add(mat, 'uint8'),
                          i=pk.add(I, 'uint16' if len(V) < 65536 else 'uint32'), x=pk.add(X, 'uint8'))
        if (E < edges.FAR * edges.UNIT).any(): pk.head[k]['e'] = pk.add(E, 'int16')
        meta[k] = dict(b=r3([*V.min(0), *V.max(0)]), t=len(I))
        if mk: meta[k]['k'] = mk
    pk.write('kit'); return meta


FIT = {'shelves': 2.0, 'roundtable': 0.78, 'horsestatue': 3.0, 'statue': 2.6, 'moon1': 1.2, 'lamp': 0.9, 'cans': 0.14, 'sofa3': 0.95, 'ottoman': 0.48, 'rock2': 0.5, 'plantpot': 0.42}


def scans():
    # shelf-pack every texture into 2048 atlases
    S = 2048; pages = []; place = {}
    groups = []
    data = {}
    for k, (i, _, size) in MODELS.items():
        d = dict(np.load(f'{SD}/{k}.npz')); d['info'] = json.loads(str(d['info'])); data[k] = d
        grp = []
        for mi in np.unique(d['M']):
            inf = d['info'][mi]; key = (i, inf['c'] or str(inf['f']))
            if key not in place: place[key] = None; grp.append((size, key, inf))
        groups.append(grp)
    groups.sort(key=lambda g: -g[0][0])
    x = y = rowh = 0; page = 0
    def newpage(): pages.append((np.zeros((S, S, 3), np.uint8), np.zeros((S // 2, S // 2, 3), np.uint8), np.full((S * 3 // 4, S * 3 // 4, 3), (128, 128, 255), np.uint8)))
    normals = {}
    def normal_of(i, inf):
        if i not in normals:
            g = json.load(open(f'{SRC}/models/{i}/m.gltf')); uri = lambda t: g['images'][g['textures'][t['index']]['source']]['uri'] if t else None
            normals[i] = {uri(mt.get('pbrMetallicRoughness', {}).get('baseColorTexture')): uri(mt.get('normalTexture')) for mt in g['materials']}
        return normals[i].get(inf['c']) if inf['c'] else None
    newpage()
    def room(size):
        xx, yy = (0, y + rowh) if x + size > S else (x, y)
        return 0 if yy + size > S else (S - xx) // size + (S - yy - max(size, rowh if xx else 0)) // size * (S // size)
    items = [(it, len(g) if n == 0 else 0) for g in groups for n, it in enumerate(g)]
    for (size, key, inf), need in items:
        if need and room(size) < need: newpage(); page += 1; x = y = rowh = 0  # every texture of one model shares a page
        if x + size > S: x = 0; y += rowh; rowh = 0
        place[key] = (page, x, y, size); rowh = max(rowh, size)
        pad = max(2, size // 64); inner = size - 2 * pad
        base = f'{SRC}/models/{key[0]}/'
        if inf['c']: c = np.asarray(Image.open(base + inf['c']).convert('RGB').resize((inner, inner), Image.LANCZOS)).astype(float) * (np.array(inf['f'][:3]) ** (1 / 2.2))
        else: c = np.ones((inner, inner, 3)) * (np.array(inf['f'][:3]) ** (1 / 2.2)) * 255
        pages[page][0][y:y + size, x:x + size] = np.pad(c, ((pad, pad), (pad, pad), (0, 0)), mode='edge').clip(0, 255)
        h = size // 2; hp = max(1, pad // 2); hi = h - 2 * hp
        if inf['a']:
            a = np.asarray(Image.open(base + inf['a']).convert('RGB').resize((hi, hi), Image.LANCZOS)).astype(float)
            if 'rough' in inf['a']: a[..., 0] = 255; a[..., 2] = 0
            a[..., 1] = np.maximum(a[..., 1] * inf['r'], 40); a[..., 2] *= inf['m']
        else: a = np.ones((hi, hi, 3)) * [255, inf['r'] * 255 * .7, inf['m'] * 255 * (0 if inf['c'] else 1)]
        pages[page][1][y // 2:y // 2 + h, x // 2:x // 2 + h] = np.pad(a, ((hp, hp), (hp, hp), (0, 0)), mode='edge').clip(0, 255)
        nm = normal_of(key[0], inf)
        if nm and os.path.exists(base + nm):
            q3 = lambda v: v * 3 // 4; ns = q3(size); npd = max(1, q3(pad)); ni = ns - 2 * npd
            t = np.asarray(Image.open(base + nm).convert('RGB').resize((ni, ni), Image.LANCZOS)).astype(float)
            pages[page][2][q3(y):q3(y) + ns, q3(x):q3(x) + ns] = np.pad(t, ((npd, npd), (npd, npd), (0, 0)), mode='edge').clip(0, 255)
        x += size
    for n, (c, a, nm) in enumerate(pages):
        Image.fromarray(nm).save(f'{ASSETS}/scann{n}.webp', quality=80, method=5)
        Image.fromarray(c).save(f'{ASSETS}/scan{n}.webp', quality=78, method=5); Image.fromarray(a).save(f'{ASSETS}/scana{n}.webp', quality=80, method=5)
    pk = Pack(); meta = {}
    for k, d in data.items():
        i = MODELS[k][0]; V, N, U, M = d['V'].copy(), d['N'], d['U'].copy(), np.repeat(d['M'], 3)
        lo, hi = V.min(0), V.max(0)
        if k in FIT: V *= FIT[k] / (hi[1] - lo[1]); lo, hi = V.min(0), V.max(0)
        V -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
        pg = None; keep = np.ones(len(V), bool)
        for mi in np.unique(M):
            inf = d['info'][mi]; p, x, y, size = place[(i, inf['c'] or str(inf['f']))]
            if pg is None: pg = p
            s = M == mi
            assert p == pg, k
            pad = max(2, size // 64); inner = size - 2 * pad
            u = U[s]; u = np.where((u < -0.01) | (u > 1.01), u % 1, u).clip(0, 1)
            U[s] = np.column_stack([(x + pad + u[:, 0] * inner) / S, 1 - (y + pad + (1 - u[:, 1]) * inner) / S])
        V, N, U = V[keep], N[keep], U[keep]
        N = fixn(V, N, np.arange(len(V)).reshape(-1, 3))
        key = np.column_stack([np.round(V * 3000), np.round(N * 20), np.round(U * 8192)]).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        I = inv.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
        q, box = q16(V[first])
        pk.head[k] = dict(box=box, pg=pg, p=pk.add(q, 'uint16'), n=pk.add(np.round(N[first] * 127), 'int8'), uv=pk.add(np.round(U[first] * 65535), 'uint16'), i=pk.add(I, 'uint16'))
        meta[k] = dict(b=r3([*V.min(0), *V.max(0)]), t=len(I), s=1)
    pk.write('scans'); return meta, len(pages)


if __name__ == '__main__':
    meta = kit(); sm, pages = scans(); meta.update(sm)
    with open(f'{GAME}/core/modelmeta.js', 'w') as f:
        f.write('// Generated by tests/slaughterhouse-five/art/models.py: bounds, triangle counts and anchor marks.\n')
        f.write(f'export const SCAN_PAGES = {pages};\nexport const MODELS = {{\n' + ''.join(f'{k}:{json.dumps(v, separators=(",", ":"))},\n' for k, v in meta.items()) + '};\n')
    print(sorted(((v['t'], k) for k, v in meta.items()), reverse=True)[:25], sum(v['t'] for v in meta.values()))
