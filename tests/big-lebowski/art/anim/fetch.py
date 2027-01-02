"""Downloads the motion sources for the animation library into SRC (default /tmp/bl/src/anim).

  python3 fetch.py [SRC] [rb] [ual] [cmu] [accad]

Licences are recorded in games/big-lebowski/assets/credits/anim.md.
"""
import glob, io, json, os, re, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib import parse, request

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
SRC = args.pop(0) if args and '/' in args[0] else os.environ.get('ANIM_SRC', '/tmp/bl/src/anim')
UA = {'User-Agent': 'Mozilla/5.0 big-lebowski-asset-build/1.0'}


def get(url):
    for i in range(4):
        try: return request.urlopen(request.Request(url, headers=UA), timeout=180).read()
        except Exception:
            if i == 3: raise


def save(url, path):
    path = os.path.join(SRC, path)
    if os.path.exists(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    open(path + '.part', 'wb').write(data); os.replace(path + '.part', path)
    return path


# Rocketbox takes left out: props we never hold, suggestive or caricatured motion, and transitions.
SKIP = re.compile(r'umbrella|trolley|headphones|take_picture|sexy|extremefemale|funny|injured|try_door|listen_door|newspaper|documentfile|crouch_(in|out)|_to_|waiting_walk|sit_down|sit_stand|documents_(in|out|take)|social|nail')


def rocketbox():
    tree = json.load(open(save('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', 'rb.json')))['tree']
    base = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
    jobs = [(base + 'LICENSE.md', 'LICENSE-rocketbox.md')]
    for e in tree:
        p = e['path']; n = p.split('/')[-1]
        if n.endswith('.max.fbx') and (not SKIP.search(n) or n.endswith('trolley_idle.max.fbx')):
            jobs.append((base + parse.quote(p), 'rb/' + n.replace(' ', '_')))
        elif n in ('Male_Adult_05.fbx', 'Female_Adult_12.fbx'):
            jobs.append((base + parse.quote(p), 'rbref/' + n))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: save(*j), jobs))
    print(len(jobs), 'rocketbox files')


def ual():
    for n, z, inner in ((1, 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'), (2, 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        out = f'{SRC}/ual{n}.glb'
        if os.path.exists(out): continue
        zf = zipfile.ZipFile(io.BytesIO(get('https://opengameart.org/sites/default/files/' + z)))
        open(out, 'wb').write(zf.read(next(i for i in zf.namelist() if i.endswith('/' + inner))))


def cmu():
    save('https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/cmu-mocap-index-text.txt', 'cmu-index.txt')
    f = os.path.join(HERE, 'cmu.txt')
    if not os.path.exists(f): return
    ids = [w for line in open(f) for w in line.split('#')[0].split()]
    jobs = [(f'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/{int(c.split("_")[0]):03d}/{c}.bvh', f'cmu/{c}.bvh') for c in ids]
    with ThreadPoolExecutor(8) as ex: list(ex.map(lambda j: save(*j), jobs))
    print(len(jobs), 'cmu files')


def accad():
    for n in ('Male1', 'Male2', 'Female1'):
        d = f'{SRC}/accad/{n}'
        if not os.path.isdir(d): zipfile.ZipFile(io.BytesIO(get(f'https://accad.osu.edu/sites/accad.osu.edu/files/{n}_bvh.zip'))).extractall(d)


if __name__ == '__main__':
    os.makedirs(SRC, exist_ok=True)
    for k in args or ['rb', 'ual', 'cmu']:
        {'rb': rocketbox, 'ual': ual, 'cmu': cmu, 'accad': accad}[k]()
