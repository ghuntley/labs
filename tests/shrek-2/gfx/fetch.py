"""Downloads CC0 scans and skies from Poly Haven and ambientCG into a cache outside the repo."""
import os, json, glob, zipfile, time, urllib.request, urllib.error

CACHE = os.environ.get('S2_CACHE', '/tmp/s2-src')
HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/shrek-2'))
OUT = os.path.join(GAME, 'assets/gfx')


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (s2-build)'})
    for i in range(5):
        try:
            data = urllib.request.urlopen(req, timeout=180).read()
            break
        except Exception as e:
            if i == 4 or getattr(e, 'code', 0) == 404:
                raise
            time.sleep(2 + i * 3)
    if not path:
        return data
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)
    return path


def api(url, name):
    return json.load(open(get(url, f'{CACHE}/api/{name}.json')))


PH = {'color': ['Diffuse', 'diff', 'col_1', 'Color'], 'normal': ['nor_gl'], 'rough': ['Rough', 'rough'], 'ao': ['AO'],
      'height': ['Displacement', 'disp', 'Bump'], 'arm': ['arm'], 'metal': ['Metal', 'metal'], 'emit': ['Emission']}
ACG = {'color': 'Color', 'normal': 'NormalGL', 'rough': 'Roughness', 'ao': 'AmbientOcclusion', 'height': 'Displacement',
       'metal': 'Metalness', 'emit': 'Emission', 'alpha': 'Opacity'}


def is_acg(src):
    return src[0].isupper()


def maps(src, want=('color', 'normal', 'rough', 'ao', 'height')):
    """-> {kind: path} for a Poly Haven id (lower case) or an ambientCG id (Capitalised)."""
    out = {}
    if is_acg(src):
        d = f'{CACHE}/acg/{src}'
        if not os.path.isdir(d):
            z = get(f'https://ambientcg.com/get?file={src}_1K-JPG.zip', d + '.zip')
            zipfile.ZipFile(z).extractall(d + '.tmp')
            os.replace(d + '.tmp', d)
        for k in want:
            hit = glob.glob(f'{d}/*_{ACG[k]}.*')
            if hit:
                out[k] = hit[0]
        return out
    f = api(f'https://api.polyhaven.com/files/{src}', 'f_' + src)
    low = {k.lower(): k for k in f}

    def pull(key):
        e = f[key].get('1k') or next(iter(f[key].values()))
        e = e.get('jpg') or e.get('png')
        return get(e['url'], f'{CACHE}/ph/{os.path.basename(e["url"])}') if e else None
    for k in want:
        for cand in PH.get(k, [k]):
            if cand.lower() in low:
                out[k] = pull(low[cand.lower()])
                break
        else:
            if k == 'color':
                c = [x for x in f if 'diff' in x.lower() or x.lower().startswith('col')]
                if c:
                    out[k] = pull(c[0])
    if ('rough' in want or 'ao' in want) and ('rough' not in out or 'ao' not in out) and 'arm' in f:
        out['arm'] = pull('arm')
    return out


def info(src):
    if is_acg(src):
        return {'name': src, 'authors': 'ambientCG (Lennart Demes)', 'url': f'https://ambientcg.com/view?id={src}', 'size': None}
    i = api(f'https://api.polyhaven.com/info/{src}', 'i_' + src)
    dim = i.get('dimensions')
    return {'name': i['name'], 'authors': ', '.join(i.get('authors', {})), 'url': f'https://polyhaven.com/a/{src}', 'size': dim[0] / 1000 if dim else None}


def hdri(src, res='1k'):
    f = api(f'https://api.polyhaven.com/files/{src}', 'f_' + src)
    u = f['hdri'][res]['hdr']['url']
    return get(u, f'{CACHE}/hdri/{os.path.basename(u)}')
