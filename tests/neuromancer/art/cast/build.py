# Builds the cast into games/neuromancer/assets/cast.
#   python3 build.py [names...]        (JOBS=n to build in parallel)
import os, sys, zlib, traceback
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fig import Fig, ASSETS
from roster import R

TIERS = {2: dict(size=1024, sub=True, q=82), 1: dict(size=768, sub=False, q=80), 0: dict(size=512, sub=False, q=76)}

def one(name):
    r = R[name]; t = TIERS[r['tier']]
    try:
        f = Fig(r['body'], r['head'], t['size'], t['sub'], zlib.crc32(name.encode()) % 1000)
        r['fn'](f)
        if r['tier'] == 0 and not r.get('face'): f.noshapes = True
        f.save(name, q=t['q'])
        return None
    except Exception:
        traceback.print_exc(); return name

if __name__ == '__main__':
    names = sys.argv[1:] or list(R)
    with Pool(int(os.environ.get('JOBS', 3))) as p: bad = [b for b in p.map(one, names, 1) if b]
    if not sys.argv[1:]:
        for fn in os.listdir(f'{ASSETS}/cast'):
            stem = fn.split('.')[0]; stem = stem[:-2] if stem.endswith(('_n', '_m')) else stem
            if stem not in R and stem != 'lips': os.remove(f'{ASSETS}/cast/{fn}')
    if bad: print('FAILED', ' '.join(bad)); sys.exit(1)
