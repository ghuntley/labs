"""Downloads the freely licensed sources used by the art build into SRC.
python fetch.py SRC"""
import json, os, sys, urllib.request, urllib.parse, zipfile, io
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
from sources import TEXTURES, WEAR, HDRIS, MODELS, AVATARS, ANIMALS, CLIPS, ART, LEAVES, PERIOD, FONTS

SRC = sys.argv[1]
UA = {'User-Agent': 'trainspotting-asset-build/1.0'}


def get(url, path=None):
    if path and os.path.exists(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read(); break
        except Exception:
            if i == 3: raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d)
    return d


def tex(a):
    d = f'{SRC}/ph/{a}'
    if os.path.exists(d + '/ok2'): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    if 'Displacement' in f: get(f['Displacement']['1k']['jpg']['url'], d + '/disp.jpg')
    diff = next(k for k in ('Diffuse', 'diff', 'col_1', 'Color') if k in f) if any(k in f for k in ('Diffuse', 'diff', 'col_1', 'Color')) else next(k for k in f if 'col' in k.lower() or 'diff' in k.lower())
    get(f[diff]['1k']['jpg']['url'], d + '/diff.jpg')
    get(f['nor_gl']['1k']['jpg']['url'], d + '/nor.jpg')
    if 'arm' in f: get(f['arm']['1k']['jpg']['url'], d + '/arm.jpg')
    elif 'Rough' in f: get(f['Rough']['1k']['jpg']['url'], d + '/rough.jpg')
    open(d + '/ok', 'w').close(); open(d + '/ok2', 'w').close()


def hdri(a):
    res = '4k' if a.endswith('_puresky') else '2k'
    d = f'{SRC}/ph/{a}{"_4k" if res == "4k" else ""}.hdr'
    if os.path.exists(d): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
    get(f['hdri'][res]['hdr']['url'], d)


def model(a):
    d = f'{SRC}/phm/{a}'
    if os.path.exists(d + '/ok'): return
    f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))['gltf']['1k']['gltf']
    get(f['url'], f'{d}/{a}.gltf')
    for k, v in f['include'].items(): get(v['url'], f'{d}/{k}')
    open(d + '/ok', 'w').close()


def leaves(a):
    d = f'{SRC}/acg/{a}'
    if os.path.exists(d + '/ok'): return
    zf = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip'))); os.makedirs(d, exist_ok=True)
    for i in zf.namelist():
        if i.endswith(('_Color.jpg', '_Opacity.jpg', '_NormalGL.jpg')): open(f'{d}/{os.path.basename(i)}', 'wb').write(zf.read(i))
    open(d + '/ok', 'w').close()


RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'


def rocketbox():
    tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', f'{SRC}/rb.json'))['tree']
    jobs = []
    for e in tree:
        p = e['path']; q = p.split('/')
        if e['type'] != 'blob' or q[0] != 'Assets': continue
        if q[1] == 'Avatars' and q[3] in AVATARS and (p.endswith('_facial.fbx') or (p.endswith('.tga') and not ('opacity' in p and 'color' not in p))):
            jobs.append((p, f'{SRC}/rb/{q[3]}/{q[-1]}'))
        if q[1] == 'Animals' and q[2] in ANIMALS and (p.endswith('.fbx') or p.endswith('.tga')):
            jobs.append((p, f'{SRC}/rb/{q[2]}/{q[-1]}'))
        if q[1] == 'Animations' and q[-1].replace('.max.fbx', '') in CLIPS:
            jobs.append((p, f'{SRC}/rb/anim/{q[-1]}'))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: get(RB + urllib.parse.quote(j[0]), j[1]), jobs))


def ual():
    for n, z, inner in ((1, 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'), (2, 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        out = f'{SRC}/ual{n}.glb'
        if os.path.exists(out): continue
        zf = zipfile.ZipFile(io.BytesIO(get('https://opengameart.org/sites/default/files/' + z)))
        open(out, 'wb').write(zf.read(next(i for i in zf.namelist() if i.endswith('/' + inner))))


def art(k):
    import subprocess
    out = f'{SRC}/art/{k}.jpg'
    if os.path.exists(out): return
    os.makedirs(f'{SRC}/art', exist_ok=True)
    subprocess.run(['curl', '-sSfL', '-A', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36', '-H', 'AIC-User-Agent: trainspotting-asset-build',
                    '-o', out, f'https://www.artic.edu/iiif/2/{ART[k][1]}/full/843,/0/default.jpg'], check=True)


def font(k):
    out = f'{SRC}/fonts/{k}.ttf'
    if os.path.exists(out): return
    for lic in ('ofl', 'apache'):
        try: get(f'https://raw.githubusercontent.com/google/fonts/main/{lic}/{FONTS[k]}', out); return
        except Exception: pass
    raise RuntimeError(f'no font {k}')


if __name__ == '__main__':
    what = sys.argv[2:] or ['rb', 'tex', 'hdri', 'model', 'art', 'leaves']
    if 'art' in what:
        for k in ART: art(k)
    if 'rb' in what: rocketbox(); ual()
    with ThreadPoolExecutor(10) as ex:
        if 'tex' in what: list(ex.map(tex, sorted(set(TEXTURES.values()) | set(WEAR.values()))))
        if 'tex' in what or 'period' in what:
            list(ex.map(tex, sorted(set(PERIOD.values())))); list(ex.map(font, FONTS))
        if 'hdri' in what: list(ex.map(hdri, sorted(set(HDRIS.values()))))
        if 'leaves' in what: list(ex.map(leaves, sorted(LEAVES.values())))
        if 'model' in what: list(ex.map(model, sorted(MODELS)))
