"""Fetches the CC0 sources the offline tools read.  python -m attire.sources"""
import os, json, sys, subprocess, zipfile, io, urllib.request
from concurrent.futures import ThreadPoolExecutor

HOME = os.environ.get('KIT_HOME', '/tmp/kit')
SRC = os.environ.get('ATTIRE_SRC', f'{HOME}/src')

# Poly Haven scans (CC0) used for weave detail and wear.
SCANS = ['poly_wool_herringbone', 'ribbed_corduroy', 'hessian_380', 'book_pattern', 'hessian_230', 'leather_red_03', 'fabric_leather_02', 'curly_teddy_natural', 'polar_fleece', 'quatrefoil_jacquard_fabric']
ACG = ['Fabric019', 'Chainmail004']
HDRI = ['studio_small_09', 'kloofendal_48d_partly_cloudy_puresky', 'photo_studio_loft_hall']


def get(url):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'book-kit-attire'}), timeout=120).read()
        except Exception:
            if i == 3: raise


def save(url, path):
    if os.path.exists(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True); d = get(url)
    open(path + '.tmp', 'wb').write(d); os.replace(path + '.tmp', path); return path


def scan(name, res='2k'):
    d = f'{SRC}/ph/{name}'
    if os.path.exists(f'{d}/info.json'): return d
    files = json.loads(get(f'https://api.polyhaven.com/files/{name}')); info = json.loads(get(f'https://api.polyhaven.com/info/{name}'))
    for key, out in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('Displacement', 'disp'), ('AO', 'ao'), ('arm', 'arm')):
        f = files.get(key, {}).get(res, {})
        f = f.get('jpg') or f.get('png')
        if f: save(f['url'], f'{d}/{out}.{f["url"].rsplit(".", 1)[1]}')
    if not os.path.exists(f'{d}/diff.jpg'):
        for key in files:
            if key.startswith(('col', 'diff', 'Diffuse')) or 'col' in key.lower():
                f = files[key].get(res, {}).get('jpg')
                if f: save(f['url'], f'{d}/diff.jpg'); break
    json.dump(dict(name=info.get('name'), authors=list(info.get('authors', {})), size=info.get('dimensions'), url=f'https://polyhaven.com/a/{name}'), open(f'{d}/info.json', 'w'))
    return d


def acg(name, res='1K'):
    d = f'{SRC}/acg/{name}'
    if os.path.isdir(d): return d
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={name}_{res}-JPG.zip'))); os.makedirs(d, exist_ok=True)
    for n in z.namelist():
        for k, o in (('Color', 'diff'), ('NormalGL', 'nor'), ('Roughness', 'rough'), ('Displacement', 'disp'), ('AmbientOcclusion', 'ao'), ('Opacity', 'alpha'), ('Metalness', 'metal')):
            if n.endswith(f'_{k}.jpg'): open(f'{d}/{o}.jpg', 'wb').write(z.read(n))
    return d


def hdri(name, res='1k'):
    p = f'{SRC}/hdri/{name}.hdr'
    if not os.path.exists(p): save(json.loads(get(f'https://api.polyhaven.com/files/{name}'))['hdri'][res]['hdr']['url'], p)
    return p


def makehuman():
    os.makedirs(SRC, exist_ok=True)
    if not os.path.isdir(f'{SRC}/mpfb2'): subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/makehumancommunity/mpfb2', f'{SRC}/mpfb2'], check=True)
    d = f'{SRC}/makehuman_system_assets'
    if not os.path.isdir(d):
        z = save('https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip', d + '.zip')
        zipfile.ZipFile(z).extractall(d); os.remove(z)


def _try(f, a):
    try: f(a)
    except Exception as e: print('failed', a, e)


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda a: _try(scan, a), SCANS)); list(ex.map(lambda a: _try(acg, a), ACG)); list(ex.map(lambda a: _try(hdri, a), HDRI))
    if 'mh' in sys.argv: makehuman()
