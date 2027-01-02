# Downloads CC0 sources from Poly Haven and ambientCG into the cache.
import os, io, json, zipfile, time, urllib.request, glob, shutil
from common import SRC

def get(url, tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 labs-gravitys-rainbow-art'}), timeout=180).read()
        except Exception as e:
            if i == tries - 1 or getattr(e, 'code', 0) == 404: raise
            time.sleep(2 * (i + 1))
def save(url, path):
    if os.path.exists(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    d = get(url); tmp = f'{path}.{os.getpid()}.tmp'; open(tmp, 'wb').write(d); os.replace(tmp, path); return path
def jget(url, path): return json.load(open(save(url, path)))

def ph_info(kind): return jget(f'https://api.polyhaven.com/assets?t={kind}', f'{SRC}/ph2/{kind}.json')
def ph_files(i): return jget(f'https://api.polyhaven.com/files/{i}', f'{SRC}/ph2/files/{i}.json')

def ph_tex(i, res='1k'):
    """-> dict of map paths: c, n (GL), arm or r/ao/m, h"""
    d = f'{SRC}/ph2/tex/{i}_{res}'; f = ph_files(i); out = {}
    def pick(*names):
        for n in names:
            if n in f: return n
    want = {'c': pick('Diffuse', 'diff', 'Color', 'col_1', 'coll1') or next((k for k in f if 'diff' in k.lower() or k.lower().startswith('col')), None),
            'n': pick('nor_gl'), 'arm': pick('arm'), 'h': pick('Displacement')}
    if not want['arm']: want.update(r=pick('Rough', 'rough'), ao=pick('AO'), m=pick('Metal', 'metal'))
    for k, n in want.items():
        if not n or res not in f[n]: continue
        e = f[n][res]; fmt = 'jpg' if 'jpg' in e else 'png'
        out[k] = save(e[fmt]['url'], f'{d}/{k}.{fmt}')
    return out

def ph_hdri(i, res='1k'): return save(ph_files(i)['hdri'][res]['hdr']['url'], f'{SRC}/ph2/hdri/{i}_{res}.hdr')

def ph_model(i, res='1k'):
    f = ph_files(i); g = f['gltf'][res]['gltf']; d = f'{SRC}/ph2/models/{i}'
    for p, v in g['include'].items(): save(v['url'], f'{d}/{p}')
    return save(g['url'], f'{d}/{i}.gltf')

ACG = {'Color': 'c', 'NormalGL': 'n', 'Roughness': 'r', 'Metalness': 'm', 'AmbientOcclusion': 'ao', 'Displacement': 'h', 'Opacity': 'o', 'Emission': 'e'}
def acg(i, res='1K'):
    d = f'{SRC}/acg/{i}_{res}'
    if not os.path.isdir(d):
        z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={i}_{res}-JPG.zip')))
        tmp = f'{d}.{os.getpid()}.tmp'; os.makedirs(tmp, exist_ok=True)
        for n in z.namelist():
            k = n.rsplit('_', 1)[-1].split('.')[0]
            if k in ACG and n.endswith('.jpg'): open(f'{tmp}/{ACG[k]}.jpg', 'wb').write(z.read(n))
        try: os.rename(tmp, d)
        except OSError: shutil.rmtree(tmp)
    return {os.path.basename(p)[:-4]: p for p in glob.glob(d + '/*.jpg')}

def ph_size(i):
    """Physical width of a Poly Haven texture in metres."""
    d = ph_info('textures').get(i, {}).get('dimensions') or [2000, 2000]
    return d[0] / 1000
