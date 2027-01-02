"""Rebuilds the baked hero assets. The toolkit is adapted from the Shrek 2 cast (tests/shrek-2/cast).
  python3 tests/shrek-the-third/beasts/hero/build.py                 everything
  python3 tests/shrek-the-third/beasts/hero/build.py shrek puss      some characters
  python3 tests/shrek-the-third/beasts/hero/build.py shrek:royal     single looks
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
    from kit import OUT
    if not os.path.exists(os.path.join(OUT, 'detail.webp')): subprocess.check_call([sys.executable, os.path.join(HERE, 'detail.py')])
    for shared in ('strands', 'micro'):
        if not os.path.exists(os.path.join(OUT, shared + '.webp')): subprocess.check_call([sys.executable, os.path.join(HERE, shared + '.py')])
    if not jobs:
        # scripts still carrying Shrek 2 looks are skipped until they are adapted
        jobs = {os.path.basename(f)[:-3]: [] for f in sorted(glob.glob(os.path.join(HERE, 'chars', '*.py'))) if 'ADAPTED = True' in open(f).read()}
    with ThreadPoolExecutor(3) as ex: codes = list(ex.map(run, jobs.items()))
    write_manifest()
    if not os.environ.get('CAST_MANIFEST'): subprocess.check_call(['node', os.path.join(HERE, 'fit.mjs')])
    sys.exit(1 if any(codes) else 0)
