# Dumps OpenVDB frames to dense raw volumes for vol.cpp.
#   python3 vdbdump.py [--only flames,temperature] in.vdb out.raw [in.vdb out.raw ...]
#   blender -b --python vdbdump.py -- in.vdb out.raw ...
# Needs the `openvdb` Python module, which ships with Blender.
# Raw layout: int32 nx ny nz ox oy oz, then float32 density, flames, temperature with x fastest.
import sys, struct
import numpy as np
try:
    import openvdb
except ImportError:
    import pyopenvdb as openvdb

NAMES = ['density', 'flames', 'temperature']

def dump(src, dst, only):
    gs = {g.name: g for g in openvdb.readAll(src)[0] if g.name in only and g.activeVoxelCount() > 0}
    if gs:
        bb = [g.evalActiveVoxelBoundingBox() for g in gs.values()]
        lo = np.min([b[0] for b in bb], 0) - 2; hi = np.max([b[1] for b in bb], 0) + 2
    else:
        lo, hi = np.zeros(3, int), np.ones(3, int) * 3
    sh = tuple(int(v) for v in hi - lo + 1)
    with open(dst, 'wb') as f:
        f.write(struct.pack('6i', *sh, *[int(v) for v in lo]))
        for n in NAMES:
            a = np.zeros(sh, np.float32)
            if n in gs: gs[n].copyToArray(a, ijk=tuple(int(v) for v in lo))
            f.write(np.ascontiguousarray(a.transpose(2, 1, 0)).tobytes())

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
only = NAMES
if args and args[0] == '--only': only = args[1].split(','); args = args[2:]
for i in range(0, len(args), 2): dump(args[i], args[i + 1], only)
