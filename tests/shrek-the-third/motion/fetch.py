"""Downloads the motion sources listed in used.json into $MOCAP (default /tmp/mocap).
   python3 tests/shrek-the-third/motion/fetch.py"""
import io, json, os, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib import request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('MOCAP', '/tmp/mocap')
RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets'


def get(url): return request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=180).read()


def save(urls, path):
    path = os.path.join(CACHE, path)
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for u in urls if isinstance(urls, list) else [urls]:
        try: data = get(u); break
        except Exception as e: err = e
    else: raise RuntimeError(f'{path}: {err}')
    open(path + '.part', 'wb').write(data); os.replace(path + '.part', path)


keys = sorted({k for v in json.load(open(f'{HERE}/used.json')).values() for k in v})
ids = json.load(open(f'{HERE}/style-ids.json'))
drive = lambda i: f'https://drive.usercontent.google.com/download?id={i}&export=download&confirm=t'
jobs = [(f'https://cdn.jsdelivr.net/npm/metaverse-avatar@0.1.2/anims/UAL{i}_Standard.glb', f'UAL{i}_Standard.glb') for i in (1, 2)]
jobs += [(f'{RB}/Avatars/Adults/{a}/Export/{a}_facial.fbx', f'rb/{a}.fbx') for a in ('Male_Adult_12', 'Female_Adult_07')]
jobs.append((drive(ids['Frame_Cuts']), 'style/Frame_Cuts.csv'))
for k in keys:
    kind, n = k.split(':')
    if kind == 'rb': jobs.append(([f'{RB}/Animations/all_animations_max_motextr_{d}/{n}.max.fbx' for d in ('static', 'xy', 'xyz')], f'anim/{n}.fbx'))
    elif kind == 'c': jobs.append((f'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/{int(n.split("_")[0]):03d}/{n}.bvh', f'cmu/{n}.bvh'))
    elif kind == 's': jobs.append((drive(ids[n]), f'style/{n}.bvh'))
    elif kind == 'a':
        subj = n.split('_')[0]; d = f'{CACHE}/accad/{subj}'
        if not os.path.isdir(d): zipfile.ZipFile(io.BytesIO(get(f'https://accad.osu.edu/sites/accad.osu.edu/files/{subj}_bvh.zip'))).extractall(d)
with ThreadPoolExecutor(8) as ex: list(ex.map(lambda j: save(*j), jobs))
print(len(jobs), 'files in', CACHE)
