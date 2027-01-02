"""Downloads motion sources into $CAST_SRC/anim. Licences: assets/cast/CREDITS.md.

  python fetch.py [spec ...]      # with no specs, everything clips.py needs
"""
import os, sys, io, re, glob, shutil, subprocess, zipfile, time, csv
from urllib import request, parse
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('ANIM_SRC', os.environ.get('CAST_SRC', '/tmp/src') + '/anim')
RB_REV = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'
RB = f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{RB_REV}/'
CMU = 'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/'
PM = 'https://huggingface.co/datasets/jakewv/project-motion/resolve/main/bvh/'
UAL = {1: ('universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'), 2: ('universal_animation_library_2standard.zip', 'UAL2_Standard.glb')}
RB_CAL = [f'{s}_{x}' for s in 'mf' for x in ('run_neutral', 'walk_neutral', 'gestic_talk_neutral_01', 'sit_chair_idle_neutral_01')]
RB_REF = {'Male_Adult_20': 'Adults', 'Female_Adult_07': 'Adults'}


def get(url):
    for i in range(5):
        try: return request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 labs-cast'}), timeout=300).read()
        except Exception as e:
            if i == 4 or getattr(e, 'code', 0) == 404: raise
            time.sleep(2 + 2 * i)


def save(url, path):
    path = os.path.join(SRC, path)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        d = get(url); open(path + '.part', 'wb').write(d); os.replace(path + '.part', path)
    return path


def unzip(url, name):
    d = os.path.join(SRC, name)
    if not os.path.isdir(d): zipfile.ZipFile(io.BytesIO(get(url))).extractall(d)
    return d


def rb_tree():
    f = os.path.join(SRC, 'rbtree.txt')
    if not os.path.exists(f):
        repo = os.path.join(SRC, 'rbrepo')
        if not os.path.isdir(repo): subprocess.run(['git', 'clone', '-q', '--filter=blob:none', '--no-checkout', '--depth', '1', 'https://github.com/microsoft/Microsoft-Rocketbox', repo], check=True)
        open(f, 'w').write(subprocess.run(['git', '-C', repo, 'ls-tree', '-r', '--name-only', 'HEAD'], check=True, capture_output=True, text=True).stdout)
    return open(f).read().split('\n')


def rocketbox(names, maxs=20):
    idx = {os.path.basename(p)[:-8]: p for p in rb_tree() if p.startswith('Assets/Animations/') and p.endswith('.max.fbx')}
    jobs = [(RB + parse.quote(idx[n]), f'rb/{n}.max.fbx') for n in sorted(set(names) | set(RB_CAL))]
    jobs += [(f'{RB}Assets/Avatars/{g}/{a}/Export/{a}.fbx', f'av/{a}/{a}.fbx') for a, g in RB_REF.items()]
    with ThreadPoolExecutor(10) as ex: files = list(ex.map(lambda j: save(*j), jobs))
    todo = [f for f in files if not os.path.exists(f'{SRC}/rbd/{os.path.basename(f).split(".")[0]}.npz')]
    chunks = [todo[i::4] for i in range(4)]
    ps = [subprocess.Popen(['blender', '-b', '--python', f'{HERE}/dump_fbx.py', '--', f'{SRC}/rbd', '--max', str(maxs), *c], stdout=subprocess.DEVNULL) for c in chunks if c]
    for p in ps: p.wait()


def avatar(a):
    for p in rb_tree():
        if p.startswith('Assets/Avatars/') and f'/{a}/' in p and (p.endswith(f'/{a}.fbx') or (p.endswith('.tga') and 'wrinkle' not in p)):
            save(RB + parse.quote(p), f'av/{a}/{os.path.basename(p)}')


def cmu(c): return save(f'{CMU}{int(c.split("_")[0]):03d}/{c}.bvh', f'cmu/{c}.bvh')
def accad(s='Male2'): return unzip(f'https://accad.osu.edu/sites/accad.osu.edu/files/{s}_bvh.zip', f'accad/{s}')
def pm(path): return save(PM + path, 'pm/' + os.path.basename(path))
def touche(): return unzip('https://researchdata.bath.ac.uk/754/2/animation_data.zip', 'touche/data')


def ual(i):
    out = f'{SRC}/ual{i}.glb'
    if not os.path.exists(out):
        d = unzip('https://opengameart.org/sites/default/files/' + UAL[i][0], f'ual{i}')
        shutil.copy(glob.glob(f'{glob.escape(d)}/**/{UAL[i][1]}', recursive=True)[0], out)
    return out


def fetch(specs):
    os.makedirs(SRC, exist_ok=True)
    by = {}
    for s in specs:
        k, _, a = s.partition(':'); by.setdefault(k, set()).add(a)
    if 'ual' in by: ual(1); ual(2)
    for a in by.get('accad', ()): accad(a.split('/')[0] if '/' in a else 'Male2')
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(cmu, by.get('cmu', ())))
        list(ex.map(lambda a: pm(f'100style/style-{a}.bvh'), by.get('style', ())))
    if 'touche' in by: touche()
    if 'rb' in by: rocketbox(by['rb'])


if __name__ == '__main__':
    specs = sys.argv[1:]
    if not specs:
        sys.path.insert(0, HERE); import clips; specs = clips.sources()
    fetch(specs); print('sources ready in', SRC)
