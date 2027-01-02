"""Fetches the models of models.py and packs their maps into atlases.
python3 north/scanpack.py fetch | [atlas ...]"""
from nk import *
from concurrent.futures import ThreadPoolExecutor
import models as MD


def fetch(a):
    d = f'{SRC}/phm/{a}'
    if os.path.exists(d + '/ok'): return
    f = json.load(open(more.fetch(f'https://api.polyhaven.com/files/{a}', d + '/files.json')))['gltf']['1k']['gltf']
    more.fetch(f['url'], f'{d}/{a}.gltf')
    for k, v in f['include'].items(): more.fetch(v['url'], f'{d}/{k}')
    open(d + '/ok', 'w').close()


def load(p, n, default):
    return arr(Image.open(p).convert('RGB'), (n, n)) if p else np.ones((n, n, 3), np.float32) * np.array(default, np.float32)


def cell(spec, D, n):
    mats = json.loads(str(D['mats'])); G = D['cells']
    col, nor, arm = np.zeros((n, n, 3), np.float32), np.ones((n, n, 3), np.float32) * [.5, .5, 1], np.ones((n, n, 3), np.float32) * [1, .7, 0]
    for i, m in enumerate(mats):
        c = round(G[i, 2] * n); q = c if len(mats) == 1 else round(c * .98); o = (c - q) // 2
        df = load(m['diff'], q, np.array(m['base']) ** (1 / 2.2))
        if m['diff']: df = df * np.array(m['base'], np.float32) ** (1 / 2.2)
        nn = load(m['nor'], q, (.5, .5, 1)); am = load(m['arm'], q, (1, m['rough'], m['metal'])).copy()
        if m['arm']:
            am[..., 1] *= m['rough']; am[..., 2] *= m['metal']
            am[..., 0] = load(m['ao'], q, (1, 1, 1))[..., 0] if m['ao'] else 1
        x, y = round(G[i, 0] * n), round((1 - G[i, 1] - G[i, 2]) * n)
        for dst, src in ((col, df), (nor, nn), (arm, am)): dst[y:y + c, x:x + c] = np.pad(src, ((o, c - q - o), (o, c - q - o), (0, 0)), mode='edge')
    col = grade(col, spec.get('gain', 1), spec.get('sat', 1))
    if spec.get('dye'):
        L = lum(col); mid = np.median(L[L > .02]) if (L > .02).any() else .5
        dyed = np.clip(C(spec['dye']) * (L / mid)[..., None] ** .9, 0, 1)
        keep = ss(spec['above'] * .7, spec['above'], L) if spec.get('above') else 1  # dark wood stays wood
        col = mix(col, dyed, np.full(L.shape, spec.get('dyek', .85), np.float32) * (1 - arm[..., 2]) * keep)
    return col, nor, arm


def pack(name):
    L, W, H = MD.layout(name)
    col, nor, arm = np.full((H, W, 3), .3, np.float32), np.ones((H, W, 3), np.float32) * [.5, .5, 1], np.ones((H, W, 3), np.float32) * [1, .7, 0]
    for k, (x, y, n) in L.items():
        c, nn, a = cell(MD.SETS[name][k], np.load(MD.cache(k)), n)
        for dst, src in ((col, c), (nor, nn), (arm, a)):
            e = min(2, W - x - n), min(2, H - y - n)
            dst[y:y + n + e[1], x:x + n + e[0]] = np.pad(src, ((0, e[1]), (0, e[0]), (0, 0)), mode='edge')
    preview(col, name)
    emit(name, col, 0, 'scan', h=np.full((H, W), .5), rough=arm[..., 1], nor=nor, ao=arm[..., 0], metal=arm[..., 2], size=W, nsize=W // 2, hsize=W // 2, kb=int(300 * H / 2048) + 20, atlas=1)


if __name__ == '__main__':
    if sys.argv[1:2] == ['fetch']:
        with ThreadPoolExecutor(8) as ex: list(ex.map(fetch, sorted({m['asset'] for _, _, m in MD.every()})))
    else:
        for a in sys.argv[1:] or MD.SETS: pack(a)
