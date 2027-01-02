# blender -b --python tests/diaspora/art/build.py -- [module|model ...]
# Run textures.py first: scanned boulders are read from $DIA_SRC (default /tmp/dsrc).
import sys, os, importlib, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from reg import REG, Model
bpy.ops.wm.read_factory_settings(use_empty=True)
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
bad = 0
for mod in ('nature', 'earth', 'scifi', 'alien', 'clutter'):
    if not os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), mod + '.py')): continue
    before = set(REG); importlib.import_module(mod)
    for n in [k for k in REG if k not in before]:
        if want and n not in want and mod not in want: continue
        f, ao, g = REG[n]
        try:
            m = Model(n, ao, g); f(m); m.export()
        except Exception:
            bad += 1; print('FAILED', n); traceback.print_exc()
sys.exit(1 if bad else 0)
