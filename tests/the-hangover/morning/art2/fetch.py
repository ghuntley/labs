"""Downloads CC0 sources into a cache outside the repo ($HG_SRC, default /tmp/src).

Lower-case ids come from Poly Haven (polyhaven.com), capitalised ids from ambientCG (ambientcg.com).
Both publish everything under CC0 1.0.

    python3 fetch.py model:lion_head tex:Onyx001 ...
"""
import io, json, os, sys, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('HG_SRC', '/tmp/src')
UA = {'User-Agent': 'the-hangover-asset-build/1.0'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return open(path, 'rb').read()
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=240).read(); break
        except Exception:
            if i == 4: raise
            time.sleep(2 * (i + 1))
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path + '.part', 'wb') as f: f.write(d)
        os.replace(path + '.part', path)
    return d


def files(a): return json.loads(get(f'https://api.polyhaven.com/files/{a}', f'{SRC}/meta/{a}.json'))
def info(a): return json.loads(get(f'https://api.polyhaven.com/info/{a}', f'{SRC}/meta/{a}.info.json'))


ACG = {'Color': 'diff', 'NormalGL': 'nor', 'Roughness': 'rough', 'Displacement': 'disp', 'AmbientOcclusion': 'ao', 'Metalness': 'metal', 'Opacity': 'alpha', 'Emission': 'emit'}
PH = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'Displacement': 'disp', 'AO': 'ao', 'Metal': 'metal', 'Alpha': 'alpha', 'arm': 'arm'}


def tex(a, res='1k'):
    """Folder holding diff.jpg, nor.jpg, rough.jpg, disp.jpg, ao.jpg, arm.jpg, alpha.jpg as available."""
    d = f'{SRC}/tex/{a}_{res}'
    if os.path.exists(d + '/ok'): return d
    os.makedirs(d, exist_ok=True)
    if a[0].isupper():
        zf = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_{res.upper()}-JPG.zip')))
        for n in zf.namelist():
            k = n.rsplit('_', 1)[-1].split('.')[0]
            if k in ACG and n.lower().endswith(('.jpg', '.png')):
                with open(f'{d}/{ACG[k]}.jpg', 'wb') as f: f.write(zf.read(n))
    else:
        f = files(a); keys = dict(PH)
        if 'Diffuse' not in f:
            alt = next((k for k in f if 'col' in k.lower() or 'diff' in k.lower()), None)
            if alt: keys[alt] = 'diff'
        if 'arm' in f:
            for k in ('Rough', 'AO', 'Metal'): keys.pop(k)
        for k, v in keys.items():
            if k in f and res in f[k]:
                fm = f[k][res]; e = 'jpg' if 'jpg' in fm else 'png'
                get(fm[e]['url'], f'{d}/{v}.jpg')
    open(d + '/ok', 'w').close()
    return d


def model(a, res='1k'):
    """Path of the glTF of a Poly Haven model, with its textures beside it."""
    d = f'{SRC}/model/{a}'
    if not os.path.exists(d + '/ok'):
        F = files(a); f = F['gltf'][res]['gltf']
        get(f['url'], f'{d}/{a}.gltf')
        with ThreadPoolExecutor(6) as ex: list(ex.map(lambda kv: get(kv[1]['url'], f'{d}/{kv[0]}'), f['include'].items()))
        # cut-out masks travel separately from the glTF
        for k, v in F.items():
            if 'alpha' in k.lower() or 'opacity' in k.lower():
                fm = v.get(res, {}); e = 'png' if 'png' in fm else 'jpg'
                if e in fm: get(fm[e]['url'], f'{d}/alpha_{k}.{e}')
        open(d + '/ok', 'w').close()
    return f'{d}/{a}.gltf'


def hdri(a, res='2k'):
    p = f'{SRC}/hdri/{a}_{res}.hdr'
    if not os.path.exists(p): get(files(a)['hdri'][res]['hdr']['url'], p)
    return p


def many(fn, items, n=8):
    def safe(a):
        try: return fn(a)
        except Exception as e: print('FAILED', a, e, flush=True); raise
    with ThreadPoolExecutor(n) as ex: return list(ex.map(safe, items))


def credit(a):
    if a[0].isupper(): return f'{a} (ambientCG, CC0)'
    i = info(a); return f"{i.get('name', a)} by {', '.join(i.get('authors', {})) or 'Poly Haven'} (polyhaven.com/a/{a}, CC0)"


if __name__ == '__main__':
    jobs = [s.split(':', 1) for s in sys.argv[1:]]
    many(lambda j: {'model': model, 'tex': tex, 'hdri': hdri}[j[0]](j[1]), jobs)
    print('fetched', len(jobs))


# Open fonts (SIL OFL 1.1) from github.com/google/fonts, used only to draw lettering into textures.
FONTS = {'bebas': 'ofl/bebasneue/BebasNeue-Regular.ttf', 'anton': 'ofl/anton/Anton-Regular.ttf', 'cinzel': 'ofl/cinzel/Cinzel%5Bwght%5D.ttf',
         'vibes': 'ofl/greatvibes/GreatVibes-Regular.ttf', 'pacifico': 'ofl/pacifico/Pacifico-Regular.ttf', 'oswald': 'ofl/oswald/Oswald%5Bwght%5D.ttf',
         'playfair': 'ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf', 'marker': 'apache/permanentmarker/PermanentMarker-Regular.ttf',
         'abril': 'ofl/abrilfatface/AbrilFatface-Regular.ttf', 'righteous': 'ofl/righteous/Righteous-Regular.ttf', 'elite': 'apache/specialelite/SpecialElite-Regular.ttf',
         'archivo': 'ofl/archivoblack/ArchivoBlack-Regular.ttf', 'caveat': 'ofl/caveat/Caveat%5Bwght%5D.ttf', 'lobster': 'ofl/lobster/Lobster-Regular.ttf'}


def font(name):
    p = f'{SRC}/fonts/{name}.ttf'
    if not os.path.exists(p): get('https://raw.githubusercontent.com/google/fonts/main/' + FONTS[name], p)
    return p
