# Downloads the CC0 Poly Haven models listed in rooms_props.json.
#   python rooms_fetch.py <models dir>
import sys, os, json
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fetch import files, get
def model(a):
    g = files(a)['gltf']['1k']['gltf']; d = f'{sys.argv[1]}/{a}'
    get(g['url'], f'{d}/{a}.gltf')
    for rel, inc in g['include'].items(): get(inc['url'], f'{d}/{rel}')
    f = files(a)
    for k, v in f.items():  # cut-out masks for leaves
        if 'alpha' in k.lower() or 'opacity' in k.lower():
            e = v.get('1k', {}); e = e.get('png') or e.get('jpg')
            if e: get(e['url'], f'{d}/mask_{k}' + os.path.splitext(e['url'])[1])
spec = json.load(open(os.path.join(HERE, 'rooms_props.json')))
with ThreadPoolExecutor(8) as ex: list(ex.map(model, [v[0] for p in spec.values() for v in p.values()]))
