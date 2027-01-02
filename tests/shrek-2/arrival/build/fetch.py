"""Downloads CC0 scans from Poly Haven (polyhaven.com, CC0 1.0) into a cache outside the repo."""
import os, json, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('ARR_CACHE', '/tmp/arr-src')


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path): return path
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (arrival-build)'})
    for i in range(5):
        try: data = urllib.request.urlopen(req, timeout=180).read(); break
        except Exception as e:
            if i == 4 or getattr(e, 'code', 0) == 404: raise
            time.sleep(2 + i * 3)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'wb') as f: f.write(data)
    os.replace(path + '.part', path); return path


def api(kind, src): return json.load(open(get(f'https://api.polyhaven.com/{kind}/{src}', f'{CACHE}/api/{kind}_{src}.json')))


KEYS = {'color': ['Diffuse', 'diff', 'col_1', 'Color'], 'normal': ['nor_gl'], 'arm': ['arm'], 'rough': ['Rough', 'rough'], 'ao': ['AO'], 'height': ['Displacement', 'disp']}


def maps(src, res='1k'):
    """-> {kind: path} for a texture set."""
    f = api('files', src); low = {k.lower(): k for k in f}; out = {}
    def pull(key):
        e = f[key].get(res) or next(iter(f[key].values())); e = e.get('jpg') or e.get('png')
        return get(e['url'], f'{CACHE}/tex/{os.path.basename(e["url"])}')
    for k, cands in KEYS.items():
        if k in ('rough', 'ao') and 'arm' in out: continue
        for c in cands:
            if c.lower() in low: out[k] = pull(low[c.lower()]); break
        else:
            if k == 'color':
                c = [x for x in f if 'diff' in x.lower() or x.lower().startswith('col')]
                out[k] = pull(c[0])
    return out


def model(src, res='1k'):
    """-> path of the glTF of a model."""
    e = api('files', src)['gltf'][res]['gltf']; d = f'{CACHE}/models/{src}'
    jobs = [(e['url'], f'{d}/{src}.gltf')] + [(v['url'], f'{d}/{k}') for k, v in e['include'].items()]
    with ThreadPoolExecutor(6) as ex: return list(ex.map(lambda j: get(*j), jobs))[0]


def credit(src):
    i = api('info', src); return f"| [{i['name']}](https://polyhaven.com/a/{src}) | {', '.join(i.get('authors', {}))} |"


def artwork(i):
    """-> (path, record) of a CC0 work from the Cleveland Museum of Art's open access collection."""
    a = json.load(open(get(f'https://openaccess-api.clevelandart.org/api/artworks/{i}', f'{CACHE}/api/cma_{i}.json')))['data']
    assert a.get('share_license_status') == 'CC0', i
    return get(a['images']['web']['url'], f'{CACHE}/art/{i}.jpg'), a
