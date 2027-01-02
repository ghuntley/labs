"""Rebuilds the supporting cast.
  python3 tests/shrek-2/folk/build.py              everything
  python3 tests/shrek-2/folk/build.py men guards   some families (modules in fam/)
Needs: pip install numpy scipy pillow xatlas fast_simplification ; npm i --prefix /tmp/pw meshoptimizer ; g++."""
import os, sys, subprocess, glob, runpy
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.path.join(HERE, 'lib'); sys.path.insert(0, LIB)


def run(name):
    env = {**os.environ, 'PYTHONDONTWRITEBYTECODE': '1', 'OMP_NUM_THREADS': '2', 'OPENBLAS_NUM_THREADS': '2'}
    r = subprocess.run([sys.executable, os.path.abspath(__file__), '--one', name], env=env, capture_output=True, text=True)
    print(f'== {name}\n{r.stdout}{r.stderr if r.returncode else ""}', flush=True)
    return r.returncode


if __name__ == '__main__':
    if sys.argv[1:2] == ['--one']:
        runpy.run_path(os.path.join(HERE, 'fam', sys.argv[2] + '.py'), run_name='__main__'); sys.exit()
    names = [a for a in sys.argv[1:] if a != '--manifest']
    if not sys.argv[1:]:
        subprocess.check_call([sys.executable, os.path.join(LIB, 'detail.py')])
        names = [os.path.basename(f)[:-3] for f in sorted(glob.glob(os.path.join(HERE, 'fam', '*.py'))) if not os.path.basename(f).startswith('_')]
    with ThreadPoolExecutor(int(os.environ.get('FOLK_JOBS', 3))) as ex: codes = list(ex.map(run, names))
    from folk import write_manifest
    write_manifest(); sys.exit(1 if any(codes) else 0)
