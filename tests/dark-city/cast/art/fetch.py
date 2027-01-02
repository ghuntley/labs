"""Downloads the sources for the cast build into $DC_SRC (default /tmp/src).
python fetch.py [mh] [rb] [ual] [tex]"""
import io, json, os, subprocess, sys, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import PACKS, CLIPS, RB_REF, RB_HEADS, FABRICS

SRC = os.environ.get('DC_SRC', '/tmp/src')
UA = {'User-Agent': 'Mozilla/5.0 dark-city-asset-build/1.0'}


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return open(path, 'rb').read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300).read(); break
        except Exception:
            if i == 3: raise
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path + '.part', 'wb').write(d); os.replace(path + '.part', path)
    return d


def mh(name):
    if os.path.isdir(f'{SRC}/{name}'): return
    zipfile.ZipFile(io.BytesIO(get('https://files1.makehumancommunity.org/' + PACKS[name]))).extractall(f'{SRC}/{name}')


RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'


def rocketbox():
    tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', f'{SRC}/rb.json'))['tree']
    jobs, seen = [], set()
    for e in tree:
        p = e['path']; q = p.split('/')
        if e['type'] != 'blob' or q[0] != 'Assets': continue
        if q[1] == 'Avatars' and len(q) > 4 and (q[3] in RB_HEADS or q[3] in RB_REF.values()):
            if (p.endswith('.fbx') and '_facial' not in p) or ('_head_' in p and p.endswith('.tga')):
                jobs.append((p, f'{SRC}/rb/{q[3]}/{q[-1]}'))
        if q[1] == 'Animations' and q[-1].replace('.max.fbx', '') in CLIPS:
            seen.add(q[-1].replace('.max.fbx', '')); jobs.append((p, f'{SRC}/rb/anim/{q[-1]}'))
    for c in set(CLIPS) - seen: print('missing clip', c)
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: get(RB + urllib.parse.quote(j[0]), j[1]), jobs))


def ual():
    for n, z, inner in ((1, 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'), (2, 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        out = f'{SRC}/ual{n}.glb'
        if os.path.exists(out): continue
        zf = zipfile.ZipFile(io.BytesIO(get('https://opengameart.org/sites/default/files/' + z)))
        open(out, 'wb').write(zf.read(next(i for i in zf.namelist() if i.endswith('/' + inner))))


def tex(a):
    d = f'{SRC}/ph/{a}'
    if os.path.exists(d + '/ok'): return
    try:
        f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
        diff = next(k for k in f if k in ('Diffuse', 'diff', 'col_1', 'Color'))
        get(f[diff]['1k']['jpg']['url'], d + '/diff.jpg'); get(f['nor_gl']['1k']['jpg']['url'], d + '/nor.jpg')
        if 'arm' in f: get(f['arm']['1k']['jpg']['url'], d + '/arm.jpg')
        if 'Displacement' in f: get(f['Displacement']['1k']['jpg']['url'], d + '/disp.jpg')
        open(d + '/ok', 'w').close()
    except Exception as e: print('FAIL', a, e)


def heads():
    """Google GNM (Apache-2.0) and the Vitruvian character (CC0). Needs `pip install -e $DC_SRC/gnm`."""
    for url, d in (('https://github.com/google/GNM', 'gnm'), ('https://github.com/Upliner/CharMorph-Vitruvian', 'vit')):
        if not os.path.isdir(f'{SRC}/{d}'): subprocess.run(['git', 'clone', '--depth', '1', url, f'{SRC}/{d}'], check=True)
    if os.path.exists(f'{SRC}/gnmdata/gnm_openxr_head.npz'): return
    sys.path.insert(0, f'{SRC}/gnm'); os.environ.setdefault('GNM_CACHE_DIR', f'{SRC}/gnmcache')
    from gnm.shape import gnm_numpy
    for v in (gnm_numpy.GNMVariant.HEAD, gnm_numpy.GNMVariant.OPENXR_HEAD): gnm_numpy.GNM.from_remote(version=gnm_numpy.GNMMajorVersion.V4, variant=v)
    import glob, shutil
    os.makedirs(f'{SRC}/gnmdata', exist_ok=True)
    for f in glob.glob(os.environ['GNM_CACHE_DIR'] + '/v4_0/*.npz'): shutil.copy(f, f'{SRC}/gnmdata/')


if __name__ == '__main__':
    os.makedirs(SRC, exist_ok=True)
    what = sys.argv[1:] or ['rb', 'ual', 'tex', 'mh', 'heads']
    if 'heads' in what: heads()
    if 'rb' in what: rocketbox()
    if 'ual' in what: ual()
    with ThreadPoolExecutor(6) as ex:
        if 'tex' in what: list(ex.map(tex, FABRICS.values()))
        if 'mh' in what:
            if not os.path.isdir(f'{SRC}/mpfb2'): subprocess.run(['git', 'clone', '--depth', '1', 'https://github.com/makehumancommunity/mpfb2', f'{SRC}/mpfb2'], check=True)
            list(ex.map(mh, PACKS))
    print('fetched')
