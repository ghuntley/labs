"""Converts OpenVDB frames (EmberGen, Houdini, Mantaflow) to the pipeline's volume files.
    python vdbconv.py [--down N] [--up z|y] [--only density,heat,flame] in.vdb out.fxv [in.vdb out.fxv ...]
Needs the `openvdb` module; Blender's bundled Python has it.
Channels written: density, heat (temperature), flame. Output is y-up.
"""
import sys, struct, argparse
import numpy as np
try:
    import openvdb
except ImportError:
    import pyopenvdb as openvdb

NAMES = [('density', 'smoke'), ('temperature', 'heat', 'temp'), ('flames', 'flame', 'fire')]


def down(a, n):
    if n <= 1:
        return a
    s = [d // n * n for d in a.shape]
    a = a[:s[0], :s[1], :s[2]]
    return a.reshape(s[0] // n, n, s[1] // n, n, s[2] // n, n).mean((1, 3, 5))


def conv(src, dst, o):
    want = o.only.split(',')
    grids = {g.name: g for g in openvdb.readAll(src)[0] if g.activeVoxelCount() > 0}
    pick = []
    for key, names in zip(('density', 'heat', 'flame'), NAMES):
        pick.append(next((grids[n] for n in names if n in grids), None) if key in want else None)
    live = [g for g in pick if g is not None]
    n = o.down
    if live:
        bb = [g.evalActiveVoxelBoundingBox() for g in live]
        lo = (np.min([b[0] for b in bb], 0) - 2 * n) // n * n
        hi = -((-(np.max([b[1] for b in bb], 0) + 2 * n + 1)) // n) * n
    else:
        lo, hi = np.zeros(3, int), np.ones(3, int) * 4 * n
    sh = tuple(int(v) for v in hi - lo)
    chans = []
    for g in pick:
        if g is None:
            chans.append(None); continue
        a = np.zeros(sh, np.float32); g.copyToArray(a, ijk=tuple(int(v) for v in lo))
        a = down(a, n)
        if o.up == 'z':
            a = a.transpose(0, 2, 1)[:, :, ::-1]  # (x, y, z) z-up -> (x, z, -y)
        chans.append(a)
    shape = next((c.shape for c in chans if c is not None), tuple(s // n for s in sh))
    org = lo.astype(float) if o.up == 'y' else np.array([lo[0], lo[2], -hi[1] + 1], float)
    nch = 3 if chans[2] is not None else 2 if chans[1] is not None else 1
    with open(dst, 'wb') as f:
        f.write(b'FXV1' + struct.pack('<4i4f', *shape, nch, *org, float(n)))
        for c in chans[:nch]:
            c = np.zeros(shape, np.float32) if c is None else c
            f.write(np.ascontiguousarray(c.transpose(2, 1, 0), np.float32).tobytes())


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument('--down', type=int, default=1); ap.add_argument('--up', default='z'); ap.add_argument('--only', default='density,heat,flame')
ap.add_argument('files', nargs='+')
o = ap.parse_args(args)
for i in range(0, len(o.files), 2):
    conv(o.files[i], o.files[i + 1], o)
