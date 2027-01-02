"""Quick studio previews of the named roles' heads.
  python3 tests/shrek-2/folk/headshot.py out.jpg "face:0,face:35,face:90" doris jerome [--size 400 ...]"""
import sys, os, json, subprocess, glob
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'lib'))
from kit import OUT, GAME

out, views, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
k = next((i for i, a in enumerate(rest) if a.startswith('--')), len(rest)); names, extra = rest[:k], rest[k:]
clean = lambda: [os.remove(f) for f in glob.glob(os.path.join(OUT, 'zz*'))]
clean()
def one(n):
    r = subprocess.run([sys.executable, os.path.join(HERE, 'build.py'), '--one', n], env={**os.environ, 'FOLK_HEAD': '1', 'PYTHONDONTWRITEBYTECODE': '1', 'OMP_NUM_THREADS': '2'}, capture_output=True, text=True)
    print(r.stdout, r.stderr if r.returncode else '', flush=True); return r.returncode
try:
    with ThreadPoolExecutor(4) as ex: codes = list(ex.map(one, names))
    X = dict(bases={}, parts={}, recipes={}); ok = [n for n, c in zip(names, codes) if not c]
    for n in ok:
        d = json.load(open(os.path.join(OUT, f'zz{n}.json')))
        for key in X: X[key].update(d[key])
    json.dump(X, open(os.path.join(OUT, 'zz.json'), 'w'))
    if ok:
        if '--cols' not in extra: extra += ['--cols', str(len(views.split(',')))]
        subprocess.call(['node', os.path.join(HERE, 'shoot.mjs'), '+'.join(f'#zz{n}|zz{n}/head' for n in ok), out, '--each', '1', '--views', views, '--extra', '/' + os.path.relpath(os.path.join(OUT, 'zz.json'), os.path.dirname(os.path.dirname(GAME))), *extra])
finally:
    clean()
