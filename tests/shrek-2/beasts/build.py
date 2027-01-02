"""Rebuilds the beasts assets.
  python3 tests/shrek-2/beasts/build.py                 everything
  python3 tests/shrek-2/beasts/build.py gingy pig      some characters
  python3 tests/shrek-2/beasts/build.py pig:horst     single looks
  python3 tests/shrek-2/beasts/build.py props         hand props
Needs: pip install numpy scipy pillow xatlas fast_simplification ; npm i --prefix /tmp/pw meshoptimizer ; g++."""
import os, sys, subprocess, glob
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)


def run(job):
    name, looks = job
    r = subprocess.run([sys.executable, os.path.join(HERE, 'chars', name + '.py'), *looks], env={**os.environ, 'CAST_NOMANIFEST': '1', 'PYTHONDONTWRITEBYTECODE': '1'}, capture_output=True, text=True)
    print(f'== {name}\n{r.stdout}{r.stderr if r.returncode else ""}', flush=True)
    return r.returncode


if __name__ == '__main__':
    from char import write_manifest
    jobs = {}
    for a in sys.argv[1:]:
        n, _, l = a.partition(':'); jobs.setdefault(n, []); l and jobs[n].append(l)
    if not jobs:
        subprocess.check_call([sys.executable, os.path.join(HERE, 'detail.py')])
        subprocess.check_call([sys.executable, os.path.join(HERE, 'props.py')])
        jobs = {os.path.basename(f)[:-3]: [] for f in sorted(glob.glob(os.path.join(HERE, 'chars', '*.py')))}
    if 'props' in jobs:
        jobs.pop('props'); subprocess.check_call([sys.executable, os.path.join(HERE, 'props.py')])
    with ThreadPoolExecutor(3) as ex: codes = list(ex.map(run, jobs.items()))
    write_manifest(); sys.exit(1 if any(codes) else 0)
