"""Downloads CC0 (Poly Haven) and MIT (Microsoft Rocketbox) sources into a cache."""
import os, json, sys
from urllib import request
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('RPO_CACHE', '/tmp/rpo/src')
os.makedirs(CACHE, exist_ok=True)

def get(url, name):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 50:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        for i in range(4):
            try:
                d = request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 rpo-art'}), timeout=180).read(); break
            except Exception:
                if i == 3: raise
        open(p + '.part', 'wb').write(d); os.replace(p + '.part', p)
    return p

def files(asset): return json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'ph/{asset}.json')))

def texture(asset, res='1k'):
    f = files(asset); out = {}
    for k, alts in (('c', ['Diffuse', 'diff']), ('n', ['nor_gl']), ('a', ['arm', 'Rough'])):
        for a in alts:
            if a in f and res in f[a]:
                m = f[a][res]; e = 'jpg' if 'jpg' in m else 'png'
                out[k] = get(m[e]['url'], f'ph/{asset}_{k}.{e}'); out[k + 'k'] = a; break
    return out

def height(asset, res='1k'):
    f = files(asset); m = (f.get('Displacement') or f.get('Bump'))[res]; e = 'jpg' if 'jpg' in m else 'png'
    return get(m[e]['url'], f'ph/{asset}_h.{e}')

def hdri(asset, res='2k'):
    return get(files(asset)['hdri'][res]['hdr']['url'], f'ph/{asset}.hdr')

def model(asset, res='1k'):
    g = files(asset)['gltf'][res]['gltf']
    for rel, inc in g['include'].items(): get(inc['url'], f'ph/{asset}/{rel}')
    return get(g['url'], f'ph/{asset}/{asset}.gltf')

RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
def rocketbox(name):
    tree = json.load(open(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', 'rb.json')))['tree']
    ps = [e['path'] for e in tree if f'/{name}/' in e['path'] and e['path'].startswith('Assets/Avatars') and (e['path'].endswith(f'/{name}.fbx') or e['path'].endswith('.tga'))]
    with ThreadPoolExecutor(8) as ex: return list(ex.map(lambda p: get(RB + request.quote(p), f'rb/{name}/' + os.path.basename(p)), ps))

def many(fn, items, n=8):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(fn, items))

def facial(name):
    tree = json.load(open(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', 'rb.json')))['tree']
    p = [e['path'] for e in tree if e['path'].startswith('Assets/Avatars') and e['path'].endswith(f'/{name}_facial.fbx')][0]
    return get(RB + request.quote(p), f'rb/{name}/' + os.path.basename(p))
