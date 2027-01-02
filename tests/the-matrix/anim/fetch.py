"""Downloads the motion sources this pipeline uses into $MX_SRC (default /tmp/mx/src).

  python3 fetch.py
  blender -b --python dump_fbx.py -- $MX_SRC/rbd 14 $MX_SRC/rbref/*.fbx $MX_SRC/rb/*.fbx
  node build.mjs

Sources and licences are listed in games/the-matrix/assets/anim/CREDITS.md.
"""
import glob, io, json, os, shutil, zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib import parse, request

SRC = os.environ.get('MX_SRC', '/tmp/mx/src')
HERE = os.path.dirname(os.path.abspath(__file__))


def get(url, headers=None):
    return request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 labs-matrix/1.0', **(headers or {})}), timeout=180).read()


def save(url, path, headers=None):
    path = os.path.join(SRC, path)
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url, headers)
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)
    return path


def unzip(url, name):
    d = os.path.join(SRC, name)
    if not os.path.isdir(d):
        zipfile.ZipFile(io.BytesIO(get(url))).extractall(d)
    return d


def names(f):
    out = []
    for line in open(os.path.join(HERE, f)):
        out += line.split('#')[0].split()
    return out


def main():
    os.makedirs(SRC, exist_ok=True)
    for n in ('Male1', 'Male2', 'Female1'):
        unzip(f'https://accad.osu.edu/sites/accad.osu.edu/files/{n}_bvh.zip', f'accad/{n}')
    for n, z, g in (('ual1', 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'),
                    ('ual2', 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        d = unzip(f'https://opengameart.org/sites/default/files/{z}', n)
        shutil.copy(glob.glob(f'{glob.escape(d)}/**/{g}', recursive=True)[0], os.path.join(SRC, n + '.glb'))

    jobs = []
    want = set(names('sources/rocketbox.txt'))
    tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']
    base = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
    for e in tree:
        p = e['path']; n = p.split('/')[-1]
        if n.endswith('.max.fbx') and n[:-8] in want:
            jobs.append((base + parse.quote(p), 'rb/' + n))
        elif n in ('Male_Adult_20.fbx', 'Female_Adult_07.fbx'):
            jobs.append((base + parse.quote(p), 'rbref/' + n))
    for c in names('sources/cmu.txt'):
        s = int(c.split('_')[0])
        jobs.append((f'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/{s:03d}/{c}.bvh', f'cmu/{c}.bvh'))
    # Project Motion (retargeted by retarget_pm.py). Of the long 100STYLE takes only the first minute is used.
    pm = 'https://huggingface.co/datasets/jakewv/project-motion/resolve/main/'
    jobs.append((pm + 'catalog.csv', 'pm/catalog.csv'))
    for c in names('sources/pm.txt'):
        jobs.append((pm + 'bvh/' + c, 'pm/' + c, {'Range': 'bytes=0-1500000'} if c.startswith('100style') else None))
    with ThreadPoolExecutor(12) as ex:
        list(ex.map(lambda j: save(*j), jobs))
    print(len(jobs), 'files in', SRC)


if __name__ == '__main__':
    main()
