# Builds the cast into games/spaceballs/assets/cast.   CAST_CACHE=<cache> python3 tests/spaceballs/cast/build.py [names or prefixes*]
import sys, os, fnmatch, traceback, importlib
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roster_reg import R, HERO


def load():
    for m in ('leads', 'folk', 'beasts'):
        if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), m + '.py')): importlib.import_module(m)


def build(n):
    try:
        out = R[n](); f, o = out if isinstance(out, tuple) else (out, {})
        o = dict(o); hero = n in HERO
        o.setdefault('res', 1.0 if hero else .625); o.setdefault('q', 80 if hero else 74)
        f.save(n, **o); return None
    except Exception:
        return n + '\n' + traceback.format_exc()


load()
if __name__ == '__main__':
    pats = sys.argv[1:] or ['*']
    names = [n for n in R if any(fnmatch.fnmatch(n, p) for p in pats)]
    if len(names) == 1: errs = [build(names[0])]
    else:
        with Pool(int(os.environ.get('JOBS', 4))) as p: errs = p.map(build, names, 1)
    errs = [e for e in errs if e]
    for e in errs: print(e)
    sys.exit(1 if errs else 0)
