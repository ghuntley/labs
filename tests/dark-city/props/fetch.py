"""Downloads the sources listed in sources.py into a cache outside the repo.
python3 fetch.py [SRC]"""
import json, os, sys, subprocess, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import SCANS, ART, FONTS

SRC = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('PROPS_SRC', '/tmp/dcprops')
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36'


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'dark-city-props-build/1.0'}), timeout=120).read(); break
        except Exception:
            if i == 3: raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d)
    return d


def scan(a):
    d = f'{SRC}/ph/{a}'
    if os.path.exists(d + '/ok'): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f), None) or next(k for k in f if 'col' in k.lower() or 'diff' in k.lower())
    get(f[diff]['1k']['jpg']['url'], d + '/diff.jpg')
    get(f['nor_gl']['1k']['jpg']['url'], d + '/nor.jpg')
    if 'Displacement' in f: get(f['Displacement']['1k']['jpg']['url'], d + '/disp.jpg')
    if 'arm' in f: get(f['arm']['1k']['jpg']['url'], d + '/arm.jpg')
    elif 'Rough' in f: get(f['Rough']['1k']['jpg']['url'], d + '/rough.jpg')
    open(d + '/ok', 'w').close()


def art(k):
    out = f'{SRC}/art/{k}.jpg'
    if os.path.exists(out): return
    os.makedirs(f'{SRC}/art', exist_ok=True)
    s = ART[k][0].split(':')
    urls = [f'https://www.artic.edu/iiif/2/{s[2]}/full/{w},/0/default.jpg' for w in (843, 400)] if s[0] == 'aic' else [f'https://tile.loc.gov/storage-services/service/pnp/{s[1]}']
    for url in urls:
        if not subprocess.run(['curl', '-sSfL', '--retry', '2', '-A', UA, '-H', 'AIC-User-Agent: dark-city-props-build', '-o', out, url]).returncode: return
    raise RuntimeError(f'could not fetch {k}')


def font(k): get('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[k][0], f'{SRC}/fonts/{k}.ttf')


if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(scan, sorted(set(SCANS.values()))))
        list(ex.map(font, FONTS))
        list(ex.map(art, ART))
    print('sources ready in', SRC)
