# Download CC0 assets from Poly Haven into a scratch cache.
# python3 fetch.py <cache> tex:name model:name hdri:name ...
import sys, os, json, urllib.request
from concurrent.futures import ThreadPoolExecutor
UA = {'User-Agent': 'labs-electric-sheep/1.0'}
def get(url, path=None):
    if path and os.path.exists(path): return path
    data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
    if not path: return data
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(data); return path

def fetch(cache, spec):
    kind, name, *rest = spec.split(':'); res = rest[0] if rest else '1k'
    d = f'{cache}/{kind}/{name}'
    if os.path.exists(f'{d}/.ok'): return name
    try:
        files = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
        if kind == 'tex':
            if 'Diffuse' not in files:
                alt = [k for k in files if k.lower().startswith(('col', 'diff'))]
                if alt: files['Diffuse'] = files[sorted(alt)[0]]
            for k, o in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('arm', 'arm'), ('Displacement', 'disp')):
                if k in files and res in files[k]:
                    e = files[k][res].get('jpg') or files[k][res].get('png')
                    get(e['url'], f'{d}/{o}.{e["url"].rsplit(".", 1)[1]}')
        elif kind == 'model':
            g = files['gltf'][res if res in files['gltf'] else list(files['gltf'])[0]]['gltf']
            get(g['url'], f'{d}/{name}.gltf')
            for rel, e in g['include'].items(): get(e['url'], f'{d}/{rel}')
        elif kind == 'hdri':
            get(files['hdri'][res]['hdr']['url'], f'{d}/{name}.hdr')
        open(f'{d}/.ok', 'w').close(); return name
    except Exception as e:
        print('FAILED', spec, e); return None

if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: r = list(ex.map(lambda s: fetch(sys.argv[1], s), sys.argv[2:]))
    print(sum(1 for x in r if x), 'of', len(r))
