# Packs the light half of a working cache so that another machine can rebuild single sets
# without regenerating, or disturbing, the pieces and pictures already shipped.
#   python seed.py out.tar.gz        then unpack it into $NM_WORK on the other machine
import sys, os, glob, tarfile, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np

def main(out):
    small = {}
    with tarfile.open(out, 'w:gz', compresslevel=6) as t:
        def add(f): t.add(f, os.path.relpath(f, WORK))
        for pat in ('*.json', 'cams/*', 'bl/*', 'shipped/*', 'kit/*.shipped', 'kit/*.pkl', 'tex/*.json', 'img/*.json', 'img/*.v'):
            for f in sorted(glob.glob(f'{WORK}/{pat}')): add(f)
        for f in glob.glob(f'{WORK}/tex/*.npy') + glob.glob(f'{WORK}/img/*.npy'):
            small[os.path.relpath(f, WORK)] = np.load(f).astype(np.float16)
        b = io.BytesIO(); np.savez(b, **small); b.seek(0)
        ti = tarfile.TarInfo('small.npz'); ti.size = len(b.getbuffer()); t.addfile(ti, b)
def unpack():
    f = f'{WORK}/small.npz'
    if not os.path.exists(f): return
    for k, v in np.load(f).items(): np.save(f'{WORK}/{k}', v.astype(np.float32))
    os.remove(f)
if __name__ == '__main__':
    main(sys.argv[1]) if len(sys.argv) > 1 else unpack()
