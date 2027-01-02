"""Downloads CC0 source scans from Poly Haven and ambientCG into $NATURE_SRC and remembers credits."""
import io, os, json, time, glob, zipfile, re
from urllib import request
from concurrent.futures import ThreadPoolExecutor
from .common import SRC

UA = {'User-Agent': 'labs-book-kit-nature'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for i in range(5):
        try:
            d = request.urlopen(request.Request(url, headers=UA), timeout=180).read()
            break
        except Exception:
            if i == 4:
                raise
            time.sleep(2 + 3 * i)
    if not path:
        return d
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f'{path}.{os.getpid()}.part'
    with open(tmp, 'wb') as f:
        f.write(d)
    os.replace(tmp, path)
    return path


def is_acg(asset):
    return bool(re.match(r'^[A-Z][A-Za-z]+\d{3}', asset))


def ph_files(asset):
    return json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'{SRC}/ph/{asset}/files.json')))


def ph_info(asset):
    return json.load(open(get(f'https://api.polyhaven.com/info/{asset}', f'{SRC}/ph/{asset}/info.json')))


def credit(asset):
    if is_acg(asset):
        return dict(source='ambientCG', id=asset, author='ambientCG (Lennart Demes)', licence='CC0 1.0', url=f'https://ambientcg.com/view?id={asset}')
    i = ph_info(asset)
    return dict(source='Poly Haven', id=asset, author=', '.join(i.get('authors', {})), licence='CC0 1.0', url=f'https://polyhaven.com/a/{asset}')


def acg_dir(asset, res='1K'):
    d = f'{SRC}/acg/{asset}_{res}'
    if not os.path.isdir(d):
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={asset}_{res}-JPG.zip')))
        tmp = d + f'.{os.getpid()}.part'
        os.makedirs(tmp, exist_ok=True)
        for n in z.namelist():
            if n.endswith('.jpg') and 'NormalDX' not in n:
                z.extract(n, tmp)
        os.replace(tmp, d)
    return d


def _pick(files, key, res, fmts=('jpg', 'png')):
    e = files.get(key, {}).get(res) or files.get(key, {}).get('1k')
    if not e:
        return None
    for f in fmts:
        if f in e:
            return e[f]['url'], f
    return None


def maps(asset, res='1k', prefix=''):
    """Returns {color, normal, rough, ao, height, alpha, arm} paths (missing ones absent) and sizeM."""
    out = {}
    if is_acg(asset):
        d = acg_dir(asset, res.upper())
        for k, s in (('color', 'Color'), ('normal', 'NormalGL'), ('rough', 'Roughness'), ('ao', 'AmbientOcclusion'),
                     ('height', 'Displacement'), ('alpha', 'Opacity'), ('scatter', 'Scattering')):
            g = glob.glob(f'{d}/*_{s}.jpg')
            if g:
                out[k] = g[0]
        return out
    f = ph_files(asset)
    root = f'{SRC}/ph/{asset}/{res}'
    low = {k.lower(): k for k in f}
    names = {
        'color': ['diffuse', 'diff', 'col', 'col_1', 'col1', 'color', 'albedo'],
        'normal': ['nor_gl'], 'arm': ['arm'], 'rough': ['rough', 'roughness'], 'ao': ['ao'],
        'height': ['displacement', 'disp'], 'alpha': ['alpha', 'opacity', 'mask'],
    }
    jobs = []
    for k, cands in names.items():
        if k in ('rough', 'ao') and (prefix + 'arm') in low:
            continue
        key = next((low[prefix + c] for c in cands if prefix + c in low), None)
        if key is None and k == 'color':
            key = next((v for kk, v in low.items() if kk.startswith(prefix) and ('diff' in kk or 'col' in kk)), None)
        if key is None:
            continue
        p = _pick(f, key, res, ('png', 'jpg') if k in ('height', 'alpha') else ('jpg', 'png'))
        if p:
            out[k] = f'{root}/{prefix}{k}.{p[1]}'
            jobs.append((p[0], out[k]))
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda j: get(*j), jobs))
    return out


def size_m(asset, default=2.0):
    if is_acg(asset):
        return default
    d = ph_info(asset).get('dimensions')
    return d[0] / 1000 if d else default


def model(asset, res='1k'):
    """Downloads a Poly Haven glTF and returns its path."""
    g = ph_files(asset)['gltf'][res]['gltf']
    root = f'{SRC}/ph/{asset}/gltf_{res}'
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda kv: get(kv[1]['url'], f'{root}/{kv[0]}'), g.get('include', {}).items()))
    return get(g['url'], f'{root}/{asset}.gltf')


def hdri(asset, res='2k'):
    return get(ph_files(asset)['hdri'][res]['hdr']['url'], f'{SRC}/ph/{asset}/{res}.hdr')


def prefetch(assets, res='1k'):
    with ThreadPoolExecutor(6) as ex:
        return list(ex.map(lambda a: maps(a, res), assets))
