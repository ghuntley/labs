"""Downloads the CC0 sources used by the gfx asset build into SRC (default /tmp/src).
python fetch.py [SRC] [extra ids...]"""
import json, os, sys, urllib.request, zipfile, io
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/src'
UA = {'User-Agent': 'dark-city-asset-build/1.0'}


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read(); break
        except Exception:
            if i == 3: raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d)
    return d


def ph(a):
    d = f'{SRC}/ph/{a}'
    if os.path.exists(d + '/ok'): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    pick = lambda k: f[k]['1k'].get('jpg', f[k]['1k'].get('png'))['url']
    if 'Displacement' in f: get(pick('Displacement'), d + '/disp.jpg')
    diff = next((k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f), None) or next(k for k in f if 'col' in k.lower() or 'diff' in k.lower())
    get(pick(diff), d + '/diff.jpg')
    get(pick('nor_gl'), d + '/nor.jpg')
    if 'arm' in f: get(pick('arm'), d + '/arm.jpg')
    elif 'Rough' in f: get(pick('Rough'), d + '/rough.jpg')
    open(d + '/ok', 'w').close()


def acg(a):
    d = f'{SRC}/acg/{a}'
    if os.path.exists(d + '/ok'): return
    zf = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip'))); os.makedirs(d, exist_ok=True)
    names = {'Color': 'diff', 'NormalGL': 'nor', 'Roughness': 'rough', 'Displacement': 'disp', 'Metalness': 'metal', 'AmbientOcclusion': 'ao', 'Opacity': 'alpha'}
    for i in zf.namelist():
        k = i.rsplit('_', 1)[-1].split('.')[0]
        if k in names: open(f'{d}/{names[k]}.jpg', 'wb').write(zf.read(i))
    open(d + '/ok', 'w').close()


def hdri(a):
    res = '2k' if a.endswith('_puresky') else '1k'
    d = f'{SRC}/ph/{a}.hdr'
    if os.path.exists(d): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    get(f['hdri'][res]['hdr']['url'], d)


def font(p):
    get('https://raw.githubusercontent.com/google/fonts/main/' + p, f'{SRC}/fonts/{os.path.basename(p)}')


def one(a):
    try: (acg if a[0].isupper() else ph)(a)
    except Exception as e: print('failed', a, e)


if __name__ == '__main__':
    with ThreadPoolExecutor(12) as ex:
        if sys.argv[2:]: list(ex.map(one, sys.argv[2:])); sys.exit()
        import sources
        list(ex.map(one, sorted(set(sources.SCANS.values()) | set(sources.EXTRA))))
        list(ex.map(hdri, sorted(set(sources.HDRIS.values()))))
        list(ex.map(font, sources.FONTS.values()))
