# Downloads CC0 scans for the outdoors: leaf atlases from ambientCG and Poly Haven,
# and Poly Haven models and surfaces. usage: land_fetch.py <work dir> [leaves|models|tex]
import json, os, sys, subprocess, zipfile, io
from concurrent.futures import ThreadPoolExecutor

ACG_LEAVES = ['LeafSet011', 'LeafSet013', 'LeafSet017', 'LeafSet018', 'LeafSet019',
              'LeafSet022', 'LeafSet023', 'LeafSet024', 'LeafSet027', 'Foliage001', 'Foliage002', 'Foliage003', 'Foliage006']
PH_LEAVES = ['fern_02', 'calathea_orbifolia_01', 'pachira_aquatica_01', 'jacaranda_tree', 'island_tree_01', 'shrub_sorrel_01']
MODELS = {}
TEX = {}

def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path) > 0: return
    cmd = ['curl', '-sSfL', '--retry', '3', '-A', 'labs-cryptonomicon/1.0', url]
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True); subprocess.run(cmd + ['-o', path], check=True)
    else: return subprocess.run(cmd, check=True, capture_output=True).stdout

def files(a): return json.loads(get(f'https://api.polyhaven.com/files/{a}'))

def acg(work, a, res='1K'):
    d = f'{work}/acg/{a}'
    if os.path.isdir(d): return
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_{res}-JPG.zip')))
    os.makedirs(d)
    for n in z.namelist():
        if n.endswith('.jpg'):
            k = n.rsplit('_', 1)[1][:-4]
            open(f'{d}/{k}.jpg', 'wb').write(z.read(n))

def phleaf(work, a):
    for k, v in files(a).items():
        kl = k.lower()
        if '1k' not in v or not any(s in kl for s in ('diff', 'alpha', 'nor_gl', 'rough')): continue
        fm = 'png' if 'alpha' in kl and 'png' in v['1k'] else 'jpg' if 'jpg' in v['1k'] else 'png'
        get(v['1k'][fm]['url'], f'{work}/ph/{a}/{kl}.{fm}')

def model(work, k, a):
    g = files(a)['gltf']['1k']['gltf']; d = f'{work}/models/{k}'
    get(g['url'], f'{d}/{k}.gltf')
    for rel, inc in g['include'].items(): get(inc['url'], f'{d}/{rel}')

def tex(work, k, a):
    f = files(a)
    for m, n in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('AO', 'o'), ('Displacement', 'h')):
        if m in f: get(f[m]['1k']['jpg']['url'], f'{work}/tex/{k}_{n}.jpg')

if __name__ == '__main__':
    work, what = sys.argv[1], sys.argv[2:] or ['leaves', 'models', 'tex']
    jobs = []
    if 'leaves' in what: jobs += [(acg, a) for a in ACG_LEAVES] + [(phleaf, a) for a in PH_LEAVES]
    if 'models' in what: jobs += [(model, k, a) for k, a in MODELS.items()]
    if 'tex' in what: jobs += [((acg, a[4:]) if a.startswith('acg:') else (tex, k, a)) for k, a in TEX.items()]
    def run(j):
        try: j[0](work, *j[1:])
        except Exception as e: print('FAILED', j[1:], e)
    with ThreadPoolExecutor(10) as ex: list(ex.map(run, jobs))
