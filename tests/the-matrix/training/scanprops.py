"""Scanned CC0 props from Poly Haven, merged into the training builds.

    PYTHONPATH=/tmp/py python3 tests/the-matrix/training/scanprops.py [set ...]

That fetches every model listed for a set and packs their maps into one atlas,
games/the-matrix/assets/training/props_<set>_{c,n,o}.webp, drawn by view/scans.js as material
`sp_<set>`. Builders then place them with `Props` from propkit.py. Downloads share the cache of scans.py.
"""
import json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/the-matrix'))
OUT = os.path.join(GAME, 'assets/training')
CACHE = os.environ.get('SCANS', '/tmp/tr-scans')
UA = {'User-Agent': 'the-matrix-training-build/1.0'}

# set: (atlas size, {name: (source, options)})
#   px     edge of this model's cell in the atlas      tris   decimate to about this many
#   only   keep nodes whose name contains one of these  drop   leave such nodes out
#   tint   multiply colour    sat, gain   adjust colour   glass  'keep' packs blended parts too
SETS = {
    'dojo': (1024, {
        'katana': ('antique_katana_01', dict(px=512, tris=1600)),
        'candlestick': ('wooden_candlestick', dict(px=128, tris=700)),
        'stand': ('katana_stand_01', dict(px=256, tris=1200)),
        'bucket': ('wooden_bucket_01', dict(px=256, tris=1600, gain=0.8)),
        'vase': ('ceramic_vase_01', dict(px=256, tris=900)),
        'vase2': ('antique_ceramic_vase_01', dict(px=256, tris=1600, gain=0.8)),
        'brass': ('brass_vase_03', dict(px=256, tris=900)),
    }),
}


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r: data = r.read()
        with open(path + '.part', 'wb') as f: f.write(data)
        os.replace(path + '.part', path)
    return path


def api(kind, name):
    with open(fetch(f'https://api.polyhaven.com/{kind}/{name}', f'{CACHE}/{name}/{kind}.json')) as f: return json.load(f)


def source(name, res='1k'):
    e = api('files', name)['gltf'][res]['gltf']; d = f'{CACHE}/m/{name}/{res}'
    p = fetch(e['url'], f'{d}/{name}.gltf')
    for r, i in e['include'].items(): fetch(i['url'], f'{d}/{r}')
    with open(p) as f: return json.load(f), d


def kept(J, o):
    """Materials of a model that go into the atlas."""
    return [i for i, m in enumerate(J.get('materials', [])) if o.get('glass') == 'keep' or m.get('alphaMode') != 'BLEND']


def layout(sid):
    """{(name, material index): (x, y, px)} in atlas pixels. Deterministic, so builders need no manifest."""
    N, L = SETS[sid]; cells = []
    for n, (src, o) in L.items():
        J, _ = source(src)
        for i in kept(J, o): cells.append((o.get('px', 256), n, i))
    cells.sort(key=lambda c: (-c[0], c[1], c[2]))
    # quadtree-free shelf packing on a 64 px grid
    g = 64; W = N // g; used = [[False] * W for _ in range(W)]; out = {}
    for px, n, i in cells:
        s = px // g
        for y in range(W - s + 1):
            x = next((x for x in range(W - s + 1) if not any(used[yy][xx] for yy in range(y, y + s) for xx in range(x, x + s))), None)
            if x is None: continue
            for yy in range(y, y + s):
                for xx in range(x, x + s): used[yy][xx] = True
            out[(n, i)] = (x * g, y * g, px); break
        else: sys.exit(f'props_{sid}: atlas full at {n}')
    return out


def read(name, o):
    """[(material index, positions, normals, uvs, indices)] of a model in its own frame (Y up)."""
    import numpy as np
    J, d = source(name); bufs = [open(f"{d}/{b['uri']}", 'rb').read() for b in J['buffers']]
    T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(T[a['componentType']]); c = C[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize * c)
        return np.ndarray((a['count'], c), t, bufs[v['buffer']], off, (st, t.itemsize)).astype(np.float64 if t.kind == 'f' else np.int64)

    def mat(n):
        if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
        x, y, z, w = n.get('rotation', (0, 0, 0, 1))
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4); M[:3, :3] = R * np.array(n.get('scale', (1, 1, 1))); M[:3, 3] = n.get('translation', (0, 0, 0)); return M
    out = []

    def walk(i, P):
        n = J['nodes'][i]; M = P @ mat(n); nm = n.get('name', '')
        ok = (not o.get('only') or any(s in nm for s in o['only'])) and not any(s in nm for s in o.get('drop', ()))
        if 'mesh' in n and ok:
            for p in J['meshes'][n['mesh']]['primitives']:
                A = p['attributes']; V = acc(A['POSITION']); Nn = acc(A['NORMAL'])
                U = acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(V), 2))
                V = V @ M[:3, :3].T + M[:3, 3]; Nn = Nn @ np.linalg.inv(M[:3, :3]); Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
                out.append((p.get('material', 0), V, Nn, U, acc(p['indices']).reshape(-1, 3)))
        for c in n.get('children', ()): walk(c, M)
    for i in J['scenes'][J.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    return out


def pack(sid):
    import numpy as np
    from PIL import Image
    N, L = SETS[sid]; lay = layout(sid)
    C = np.zeros((N, N, 3), np.float32); Nm = np.zeros((N, N, 3), np.float32) + [.5, .5, 1]; O = np.zeros((N, N, 3), np.float32) + [1, .6, 0]
    for n, (src, o) in L.items():
        J, d = source(src)
        for i in kept(J, o):
            x, y, px = lay[(n, i)]; m = J['materials'][i]; pb = m.get('pbrMetallicRoughness', {})

            def img(t, dflt):
                if not t: return np.zeros((px, px, 3), np.float32) + np.array(dflt, np.float32)
                uri = J['images'][J['textures'][t['index']]['source']]['uri']
                return np.asarray(Image.open(f'{d}/{uri}').convert('RGB').resize((px, px), Image.LANCZOS), np.float32) / 255
            c = img(pb.get('baseColorTexture'), [1, 1, 1]) * np.array(pb.get('baseColorFactor', [1, 1, 1, 1])[:3], np.float32) ** (1 / 2.2)
            l = c.mean(2, keepdims=True); c = (l + (c - l) * o.get('sat', 1)) * o.get('gain', 1)
            if 'tint' in o: c = c * np.array([int(o['tint'][j:j + 2], 16) / 255 for j in (1, 3, 5)], np.float32)
            r = img(pb.get('metallicRoughnessTexture'), [1, 1, 1])
            r = r * np.array([1, pb.get('roughnessFactor', 1), pb.get('metallicFactor', 1)], np.float32)
            if 'occlusionTexture' in m: r[..., 0] = img(m['occlusionTexture'], [1, 1, 1])[..., 0]
            elif 'arm' not in str(J['images'][J['textures'][pb['metallicRoughnessTexture']['index']]['source']]['uri'] if 'metallicRoughnessTexture' in pb else ''): r[..., 0] = 1
            if 'rough' in o: r[..., 1] = np.clip(r[..., 1] * o['rough'], 0, 1)
            C[y:y + px, x:x + px] = c; Nm[y:y + px, x:x + px] = img(m.get('normalTexture'), [.5, .5, 1]); O[y:y + px, x:x + px] = r
    tot = 0
    for a, s, q, size in ((C, 'c', 80, N), (Nm, 'n', 80, N), (O, 'o', 75, N // 2)):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
        if size != N: im = im.resize((size, size), Image.LANCZOS)
        f = f'{OUT}/props_{sid}_{s}.webp'; im.save(f, quality=q, method=6); tot += os.path.getsize(f)
    print(f'props_{sid}: {len(L)} models, {tot / 1e6:.2f} MB')


def credits():
    cred = os.path.join(OUT, 'CREDITS.md'); text = open(cred).read(); a, b = '<!-- props -->', '<!-- /props -->'
    rows = ''
    for sid, (_, L) in SETS.items():
        for src in dict.fromkeys(s for s, _ in L.values()):
            i = api('info', src); rows += f"- `props_{sid}`: [{i['name']}](https://polyhaven.com/a/{src}) by {', '.join(i['authors'])}, Poly Haven, CC0\n"
    block = f"{a}\n## Scanned props\n\n`props_*` atlases and the props drawn with them derive from these CC0 models, simplified and repacked by `tests/the-matrix/training/scanprops.py`.\n\n{rows}{b}"
    text = text[:text.index(a)] + block + text[text.index(b) + len(b):] if a in text else text.rstrip() + '\n\n' + block + '\n'
    open(cred, 'w').write(text)


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    todo = sys.argv[1:] or list(SETS)
    with ThreadPoolExecutor(8) as ex: list(ex.map(source, {s for t in todo for s, _ in SETS[t][1].values()}))
    for t in todo: pack(t)
    credits()
