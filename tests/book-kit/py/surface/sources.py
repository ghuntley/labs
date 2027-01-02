"""Downloads CC0 source scans from Poly Haven and ambientCG into a local cache."""
import glob, io, json, os, shutil, time, urllib.request, zipfile

HOME = os.environ.get('KIT_HOME', '/tmp/kit')
SRC = os.path.join(HOME, 'src', 'surface')
UA = {'User-Agent': 'Mozilla/5.0 labs-book-kit'}


def get(url, tries=4):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read()
        except Exception as e:
            if i == tries - 1 or getattr(e, 'code', 0) == 404:
                raise
            time.sleep(2 * (i + 1))


def save(url, path):
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f'{path}.{os.getpid()}.{time.monotonic_ns()}.tmp'
    with open(tmp, 'wb') as f:
        f.write(get(url))
    os.replace(tmp, path)
    return path


def jget(url, path):
    with open(save(url, path)) as f:
        return json.load(f)


def ph_all():
    return jget('https://api.polyhaven.com/assets?t=textures', f'{SRC}/ph/textures.json')


def ph_files(i):
    return jget(f'https://api.polyhaven.com/files/{i}', f'{SRC}/ph/files/{i}.json')


def ph_tex(i, res='2k'):
    """-> {c, n, arm | r, ao, m, h, o, e: path}. Normals are OpenGL."""
    d, f = f'{SRC}/ph/{i}_{res}', ph_files(i)
    low = {k.lower(): k for k in f}

    def pick(*names):
        for n in names:
            if n in low:
                return low[n]

    want = {'c': pick('diffuse', 'diff', 'color', 'col_1', 'coll1') or next((k for k in f if 'diff' in k.lower() or k.lower().startswith('col')), None),
            'n': pick('nor_gl'), 'arm': pick('arm'), 'h': pick('displacement'), 'o': pick('opacity', 'alpha', 'mask'), 'e': pick('emission')}
    if not want['arm']:
        want.update(r=pick('rough', 'roughness'), ao=pick('ao'), m=pick('metal', 'metallic', 'metalness'))
    out = {}
    for k, n in want.items():
        if not n:
            continue
        r = res if res in f[n] else sorted(f[n])[0]
        e = f[n][r]
        fmt = 'png' if (k == 'h' and 'png' in e) else ('jpg' if 'jpg' in e else 'png')
        if fmt in e:
            out[k] = save(e[fmt]['url'], f'{d}/{k}.{fmt}')
    return out


ACG = {'Color': 'c', 'NormalGL': 'n', 'Roughness': 'r', 'Metalness': 'm', 'AmbientOcclusion': 'ao', 'Displacement': 'h', 'Opacity': 'o', 'Emission': 'e'}


def acg_tex(i, res='2k'):
    d = f'{SRC}/acg/{i}_{res}'
    if not os.path.isdir(d):
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={i}_{res.upper()}-JPG.zip')))
        tmp = f'{d}.{os.getpid()}.{time.monotonic_ns()}.tmp'
        os.makedirs(tmp, exist_ok=True)
        for n in z.namelist():
            k = n.rsplit('_', 1)[-1].split('.')[0]
            if k in ACG and n.endswith('.jpg'):
                with open(f'{tmp}/{ACG[k]}.jpg', 'wb') as f:
                    f.write(z.read(n))
        try:
            os.rename(tmp, d)
        except OSError:
            shutil.rmtree(tmp)
    return {os.path.basename(p)[:-4]: p for p in glob.glob(d + '/*.jpg')}


def acg_info(i):
    return jget(f'https://ambientcg.com/api/v2/full_json?id={i}&include=dimensionsData,tagData,displayData,mapData', f'{SRC}/acg/info/{i}.json')['foundAssets'][0]


def fetch(src, res='2k'):
    kind, i = src.split(':', 1)
    return ph_tex(i, res) if kind == 'ph' else acg_tex(i, res)


def credit(src):
    """-> {source, author, licence, url, sizeM}"""
    kind, i = src.split(':', 1)
    if kind == 'ph':
        a = ph_all()[i]
        dim = a.get('dimensions') or [2000, 2000]
        return dict(source=f'Poly Haven: {a["name"]}', author=', '.join(a.get('authors', {})) or 'Poly Haven', licence='CC0 1.0',
                    url=f'https://polyhaven.com/a/{i}', sizeM=[dim[0] / 1000, dim[1] / 1000])
    if kind == 'acg':
        a = acg_info(i)
        x, y = a.get('dimensionX') or 0, a.get('dimensionY') or 0
        return dict(source=f'ambientCG: {a["displayName"]}', author='Lennart Demes (ambientCG)', licence='CC0 1.0',
                    url=f'https://ambientcg.com/a/{i}', sizeM=[x / 100, (y or x) / 100] if x else None)
    if kind == 'art':
        return dict(source=f'Generated image ({i}), library/surface/art.tar', author='ghuntley/labs', licence='CC0 1.0', url='', sizeM=None)
    return dict(source='Authored for book-kit', author='ghuntley/labs', licence='CC0 1.0', url='', sizeM=None)
