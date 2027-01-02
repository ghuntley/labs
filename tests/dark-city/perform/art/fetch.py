"""Downloads motion sources into $DC_SRC (default /tmp/src).
  python fetch.py [rb] [ual] [pm]
Then: blender -b --python extract.py -- /tmp/src"""
import io, json, os, re, sys, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('DC_SRC', '/tmp/src')
UA = {'User-Agent': 'Mozilla/5.0 dark-city-asset-build/1.0'}
RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
RB_REF = ('Male_Adult_08', 'Female_Adult_08')
# Rocketbox clips of no use here.
SKIP = re.compile(r'cheer|dancing|funny|sexy|claphands|textmessage|headphones|take_picture|trolley|umbrella|cough|finger|extreme|run_to|walk_to|newspaper|hold_bag|sit_down_table|sit_stand_up_table|to_walk|stretch|shake_arms|shake_leg|dust|moderate')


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


def rocketbox():
    tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', f'{SRC}/rb.json'))['tree']
    jobs = []
    for e in tree:
        p = e['path']; q = p.split('/')
        if e['type'] != 'blob' or q[0] != 'Assets' or not p.endswith('.fbx'): continue
        if q[1] == 'Avatars' and len(q) > 4 and q[3] in RB_REF and '_facial' not in p: jobs.append((p, f'{SRC}/rb/{q[3]}/{q[-1]}'))
        if q[1] == 'Animations' and not SKIP.search(q[-1]): jobs.append((p, f'{SRC}/rb/anim/{q[-1]}'))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: get(RB + urllib.parse.quote(j[0]), j[1]), jobs))
    print(len(jobs), 'rocketbox files')


def ual():
    for n, z, inner in ((1, 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'), (2, 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        out = f'{SRC}/ual{n}.glb'
        if os.path.exists(out): continue
        zf = zipfile.ZipFile(io.BytesIO(get('https://opengameart.org/sites/default/files/' + z)))
        open(out, 'wb').write(zf.read(next(i for i in zf.namelist() if i.endswith('/' + inner))))


def project_motion():
    """The Project Motion clips named in the build scripts."""
    import glob
    from mocap import pm_path
    here = os.path.dirname(os.path.abspath(__file__))
    names = sorted({n for f in glob.glob(f'{here}/*.py') for n in re.findall(r"'((?:cmu|accad|style|push|anim|work)-[a-z0-9_-]+)'", open(f).read())})
    with ThreadPoolExecutor(8) as ex: list(ex.map(pm_path, names))
    print(len(names), 'project motion files')


if __name__ == '__main__':
    os.makedirs(SRC, exist_ok=True)
    what = sys.argv[1:] or ['rb', 'ual', 'pm']
    for w in what: {'rb': rocketbox, 'ual': ual, 'pm': project_motion}[w]()
    print('fetched')
