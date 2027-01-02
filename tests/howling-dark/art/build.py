# blender -b --python tests/howling-dark/art/build.py -- [module|model ...]
import sys, os, importlib, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from reg import REG, Model
bpy.ops.wm.read_factory_settings(use_empty=True)
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for mod in ('nature', 'props', 'arch', 'craft', 'clues', 'clutter'):
    if not os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), mod + '.py')): continue
    before = set(REG); importlib.import_module(mod)
    for n in [k for k in REG if k not in before]:
        if want and n not in want and mod not in want: continue
        f, ao, g = REG[n]
        try:
            m = Model(n, ao, g); f(m); m.export()
        except Exception:
            print('FAILED', n); traceback.print_exc()
