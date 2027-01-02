# Downloads the CC0 Poly Haven models listed in scans.json and packs their textures into shared atlases.
#   python3 tests/jumper/art/fetch_scans.py <cache dir>
import sys, os, json, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import GAME, HERE

CACHE = sys.argv[1]
SCANS = json.load(open(os.path.join(HERE, 'scans.json')))
A = 2048


def get(url, path):
    if not (os.path.exists(path) and os.path.getsize(path)):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        for i in range(4):
            try: data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'jumper-build/1.0'}), timeout=120).read(); break
            except Exception:
                if i == 3: raise
        open(path, 'wb').write(data)
    return path


def fetch(a):
    d = f'{CACHE}/mod/{a}'
    g = json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{d}/files.json')))['gltf']['1k']['gltf']
    for rel, f in g['include'].items(): get(f['url'], f'{d}/{rel}')
    return json.load(open(get(g['url'], f'{d}/{a}.gltf')))


def main():
    with ThreadPoolExecutor(8) as ex: docs = dict(zip(SCANS, ex.map(fetch, [v[0] for v in SCANS.values()])))
    cells = []
    for name, (a, _, size) in SCANS.items():
        g = docs[name]; d = f'{CACHE}/mod/{a}'
        img = lambda t: f"{d}/{urllib.parse.unquote(g['images'][g['textures'][t['index']]['source']]['uri'])}" if t else None
        mats = g.get('materials', [])
        for i, m in enumerate(mats):
            p = m.get('pbrMetallicRoughness', {})
            cells.append(dict(key=f'{a}/{m.get("name", i)}', size=size if len(mats) < 3 or i == 0 else 256, c=img(p.get('baseColorTexture')),
                              n=img(m.get('normalTexture')), r=img(p.get('metallicRoughnessTexture')), f=p.get('baseColorFactor', [1, 1, 1, 1])))
    cells.sort(key=lambda c: -c['size'])
    pages, layout = [], {}
    def page():
        pages.append({'c': Image.new('RGB', (A, A)), 'n': Image.new('RGB', (A // 2, A // 2), (128, 128, 200)), 'used': np.zeros((A // 256, A // 256), bool)})
    page()
    for c in cells:
        s = c['size']; k = s // 256
        while True:
            U = pages[-1]['used']; spot = next(((y, x) for y in range(len(U) - k + 1) for x in range(len(U) - k + 1) if not U[y:y + k, x:x + k].any()), None)
            if spot: break
            page()
        y, x = spot; U[y:y + k, x:x + k] = True; P = pages[-1]
        pad = 8
        def fit(im, n, p):
            a = np.asarray(im.convert('RGB').resize((n - 2 * p, n - 2 * p), Image.LANCZOS))
            return np.pad(a, ((p, p), (p, p), (0, 0)), mode='edge')
        col = Image.open(c['c']) if c['c'] else Image.new('RGB', (8, 8), tuple(int(255 * v ** (1 / 2.2)) for v in c['f'][:3]))
        P['c'].paste(Image.fromarray(fit(col, s, pad)), (x * 256, y * 256))
        h = s // 2
        n = fit(Image.open(c['n']), h, pad // 2) if c['n'] else np.full((h, h, 3), 128, np.uint8)
        r = fit(Image.open(c['r']), h, pad // 2)[..., 1] if c['r'] else np.full((h, h), 190, np.uint8)
        P['n'].paste(Image.fromarray(np.stack([n[..., 0], n[..., 1], r], -1)), (x * 128, y * 128))
        layout[c['key']] = [f'scan{len(pages) - 1}', (x * 256 + pad) / A, 1 - (y * 256 + s - pad) / A, (s - 2 * pad) / A]
    means = {}
    for i, P in enumerate(pages):
        P['c'].save(f'{GAME}/assets/tex/scan{i}.webp', quality=80, method=6); P['n'].save(f'{GAME}/assets/tex/scan{i}_n.webp', quality=75, method=6)
        means[f'scan{i}'] = [0.2, 0.2, 0.2]
    json.dump(layout, open(f'{CACHE}/mod/layout.json', 'w'))
    json.dump(means, open(os.path.join(HERE, 'atlases.json'), 'w'))
    print(len(cells), 'cells in', len(pages), 'atlases')


main()
