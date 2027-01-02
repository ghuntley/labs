# Fetches and prepares library pieces ahead of a build.  python prep.py [names or prefixes*]
import sys, os, fnmatch, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
import kit, fetch

def one(n):
    try:
        p = kit.get(n); return f'{n:16s} {len(p.g.I):6d} tris  {p.size[0]:.2f} x {p.size[1]:.2f} x {p.size[2]:.2f}  pts {len(p.sp)}'
    except Exception as e: return f'FAIL {n}: {e!r}\n' + traceback.format_exc(limit=3)

if __name__ == '__main__':
    R = kit.registry(); pats = sys.argv[1:] or ['*']
    names = [n for n in R if any(fnmatch.fnmatch(n, p) for p in pats)]
    def dl(n):
        k, f, m = R[n]
        if k == 'scan' and not m.get('path'):
            try: fetch.ph_model(f)
            except Exception as e: print('DLFAIL', n, e)
    with ThreadPoolExecutor(10) as ex: list(ex.map(dl, names))
    os.environ['OMP_NUM_THREADS'] = '1'
    with Pool(4) as p:
        for r in p.imap_unordered(one, names): print(r, flush=True)
