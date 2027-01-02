"""Builds the shared sets.
  blender -b --python tests/spaceballs/sets/build.py -- [name ...]
"""
import sys, os, importlib, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)

ALL = {'bridge': 'bridge', 'bridgemaid': 'bridge', 'rv': 'rv', 'car': 'car', 'office': 'office', 'control': 'control', 'chapel': 'chapel',
       'grounds': 'grounds', 'desert': 'desert', 'throne': 'throne', 'study': 'throne', 'lair': 'booths', 'news': 'booths', 'royal': 'booths', 'comms': 'booths'}
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
bad = 0
for name, mod in ALL.items():
    if want and name not in want and mod not in want: continue
    try:
        M = importlib.import_module(mod)
        (getattr(M, 'build_' + name, None) or M.build)()
    except Exception:
        bad += 1; print('FAILED', name); traceback.print_exc()
sys.stdout.flush()
os._exit(1 if bad else 0)
