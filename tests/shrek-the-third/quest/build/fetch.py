"""Downloads the CC0 scans (Poly Haven, https://polyhaven.com/license) used by the hero props and hero surfaces.

  python3 fetch.py tex:bark_brown_01 model:cannon_01 ...      cached in $Q_CACHE (/tmp/qcache)
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('Q_CACHE', '/tmp/qcache')
API = 'https://api.polyhaven.com'


def get(url, out=None):
    cmd = ['curl', '-sSfL', '--retry', '4', '-A', 'labs-build/1.0', url]
    if out is None: return subprocess.run(cmd, capture_output=True, check=True).stdout
    os.makedirs(os.path.dirname(out), exist_ok=True)
    subprocess.run(cmd + ['-o', out + '.part'], check=True); os.replace(out + '.part', out)


def info(asset):
    p = f'{CACHE}/{asset}/info.json'
    if not os.path.exists(p): get(f'{API}/info/{asset}', p)
    return json.load(open(p))


def files(asset):
    p = f'{CACHE}/{asset}/files.json'
    if not os.path.exists(p): get(f'{API}/files/{asset}', p)
    return json.load(open(p))


MAPS = {'d': 'Diffuse', 'n': 'nor_gl', 'h': 'Displacement', 'r': 'Rough', 'ao': 'AO'}


def tex(asset, res='1k'):
    """-> {d, n, h, r, ao: path} for a tiling surface."""
    out = {k: f'{CACHE}/{asset}/{res}_{k}.jpg' for k in MAPS}
    if os.path.exists(f'{CACHE}/{asset}/{res}.ok'): return {k: p for k, p in out.items() if os.path.exists(p)}
    F = files(asset); info(asset)
    for k, key in MAPS.items():
        if key in F and not os.path.exists(out[k]):
            e = F[key].get(res) or F[key]['1k']; get((e.get('jpg') or e['png'])['url'], out[k])
    open(f'{CACHE}/{asset}/{res}.ok', 'w').close()
    return {k: p for k, p in out.items() if os.path.exists(p)}


def model(asset, res='1k'):
    """-> path of the glTF of a scanned model."""
    d = f'{CACHE}/{asset}/{res}'; p = f'{d}/{asset}.gltf'
    if os.path.exists(p + '.ok'): return p
    info(asset); g = files(asset)['gltf'][res]['gltf']
    for rel, e in g['include'].items():
        if not os.path.exists(f'{d}/{rel}'): get(e['url'], f'{d}/{rel}')
    get(g['url'], p); open(p + '.ok', 'w').close()
    return p


def one(spec):
    kind, a = spec.split(':'); a, _, res = a.partition('@')
    try: return (tex if kind == 'tex' else model)(a, res or '1k')
    except Exception as e: print('FAILED', spec, e); return None


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: list(ex.map(one, sys.argv[1:]))
