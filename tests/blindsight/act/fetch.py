"""Downloads the motion sources into $ACT_SRC (default /tmp/act/src).
  Rocketbox (MIT), CMU mocap (free for any use), Quaternius UAL 1 and 2 (CC0).
  python3 fetch.py
"""
import glob, io, os, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib import parse, request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clips

SRC = os.environ.get('ACT_SRC', '/tmp/act/src')
REV = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'
RB = 'https://github.com/microsoft/Microsoft-Rocketbox'


def get(url):
    for i in range(4):
        try: return request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 labs-blindsight'}), timeout=180).read()
        except Exception:
            if i == 3: raise


def save(url, path):
    path = os.path.join(SRC, path)
    if os.path.exists(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    d = get(url); open(path + '.part', 'wb').write(d); os.replace(path + '.part', path); return path


def tree():
    f = f'{SRC}/rb.txt'
    if not os.path.exists(f):
        r = f'{SRC}/rbrepo'
        if not os.path.isdir(r): subprocess.run(['git', 'clone', '-q', '--filter=blob:none', '--no-checkout', RB, r], check=True)
        open(f, 'w').write(subprocess.run(['git', '-C', r, 'ls-tree', '-r', '--name-only', REV], check=True, capture_output=True, text=True).stdout)
    return open(f).read().split('\n')


def main():
    os.makedirs(SRC, exist_ok=True)
    raw = f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REV}/'
    want = set(clips.rocketbox()); jobs = [(raw + 'LICENSE.md', 'rb-license.md')]
    for p in tree():
        n = p.split('/')[-1]
        if n.endswith('.max.fbx') and n[:-8] in want: jobs.append((raw + parse.quote(p), 'rb/' + n)); want.discard(n[:-8])
        elif n in ('Male_Adult_20.fbx', 'Female_Adult_07.fbx'): jobs.append((raw + parse.quote(p), 'rbref/' + n))
    if want: sys.exit(f'missing {sorted(want)}')
    for c in clips.cmu_takes():
        jobs.append((f'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/{int(c.split("_")[0]):03d}/{c}.bvh', f'cmu/{c}.bvh'))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: save(*j), jobs))
    for n, z, g in (('ual1', 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'),
                    ('ual2', 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        if os.path.exists(f'{SRC}/{n}.glb'): continue
        d = f'{SRC}/{n}'
        zipfile.ZipFile(io.BytesIO(get(f'https://opengameart.org/sites/default/files/{z}'))).extractall(d)
        shutil.copy(glob.glob(f'{glob.escape(d)}/**/{g}', recursive=True)[0], f'{SRC}/{n}.glb')
    print(len(jobs), 'sources in', SRC)


if __name__ == '__main__': main()
