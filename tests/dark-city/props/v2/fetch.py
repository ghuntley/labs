"""Downloads the freely licensed scans the baked props draw on, on demand, into a cache outside the repository.
  ph:<id>   Poly Haven (CC0)          https://polyhaven.com/license
  acg:<id>  ambientCG (CC0)           https://docs.ambientcg.com/license/
  ob:<uid>  Objaverse 1.0 (CC0 or CC BY 4.0, per model; see credits.py)"""
import io, json, os, re, sys, time, zipfile, urllib.request, glob, shutil
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('PROPS_SRC', '/tmp/dcprops')
UA = {'User-Agent': 'dark-city-props-build/2.0'}


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read(); break
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 3)
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = f'{path}.{os.getpid()}'; open(tmp, 'wb').write(d); os.replace(tmp, path)
    return d


def tex(key, res='1k'):
    """Directory holding c, n (OpenGL), r, m, ao, h, o (opacity) maps of a tileable scan, whichever exist."""
    src, a = key.split(':'); d = f'{SRC}/t/{a}'
    if os.path.exists(d + '/ok'): return d
    os.makedirs(d, exist_ok=True); info = {}
    if src == 'ph':
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        meta = json.loads(get(f'https://api.polyhaven.com/info/{a}'))
        info = dict(size=(meta.get('dimensions') or [1000])[0] / 1000, by=list(meta.get('authors', {})), name=meta.get('name', a))
        diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f), None) or next((k for k in f if 'col' in k.lower() or 'diff' in k.lower()), None)
        for k, o in ((diff, 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('rough', 'r'), ('Metal', 'm'), ('AO', 'ao'), ('Displacement', 'h'), ('arm', 'arm')):
            if k and k in f:
                e = f[k].get(res) or f[k]['1k']; e = e.get('jpg') or e.get('png')
                get(e['url'], f'{d}/{o}.' + e['url'].rsplit('.', 1)[1])
    else:
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_{res.upper()}-JPG.zip')))
        M = {'Color': 'c', 'NormalGL': 'n', 'Roughness': 'r', 'Metalness': 'm', 'AmbientOcclusion': 'ao', 'Displacement': 'h', 'Opacity': 'o'}
        for n in z.namelist():
            k = n.rsplit('_', 1)[-1].split('.')[0]
            if k in M: open(f'{d}/{M[k]}.{n.rsplit(".", 1)[1]}', 'wb').write(z.read(n))
    json.dump(info, open(d + '/ok', 'w'))
    return d


def _alpha(a, d):
    if '"alphaMode"' in open(f'{d}/{a}.gltf').read():
        F_ = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        for k in F_:
            if k.lower().endswith(('alpha', 'opacity', 'mask')):
                q = F_[k].get('1k') or next(iter(F_[k].values())); q = q.get('png') or q.get('jpg')
                if q: get(q['url'], f'{d}/alpha_{k}.' + q['url'].rsplit('.', 1)[1])
    open(d + '/alpha.ok', 'w').close()


def model(key, res='2k'):
    """Path of a glTF or GLB."""
    src, a = key.split(':'); d = f'{SRC}/m/{a}'
    if src == 'ph':
        p = f'{d}/{a}.gltf'
        if os.path.exists(d + '/ok'):
            if not os.path.exists(d + '/alpha.ok'): _alpha(a, d)
            return p
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf']
        e = (f.get(res) or f['1k'])['gltf']
        with ThreadPoolExecutor(6) as ex: list(ex.map(lambda kv: get(kv[1]['url'], f'{d}/{kv[0]}'), e['include'].items()))
        get(e['url'], p)
        _alpha(a, d)
        meta = json.loads(get(f'https://api.polyhaven.com/info/{a}'))
        json.dump(dict(by=list(meta.get('authors', {})), name=meta.get('name', a)), open(d + '/ok', 'w'))
        return p
    if src == 'ob':
        from credits import OBJA
        e = OBJA[a]; p = f'{d}/{a}.glb'
        get(f'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/{e["path"]}/{a}.glb', p)
        return p
    raise KeyError(key)


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: list(ex.map(lambda k: (model if k.startswith('m/') else tex)(k.removeprefix('m/')), sys.argv[1:]))
