"""Blender: builds sets from sets/<name>.py (each defines build() -> Set).
blender -b --python build_sets.py -- name [name...]   (no names builds them all)
Writes assets/sets/<name>.bin and assets/layouts/<name>.json. NOBAKE=1 gives a quick unlit preview."""
import os, sys, glob, importlib, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, 'sets'))

only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
names = only or sorted(os.path.basename(f)[:-3] for f in glob.glob(os.path.join(HERE, 'sets', '*.py')) if not os.path.basename(f).startswith('_'))
bad = 0
for name in names:
    t = time.time()
    try:
        s = importlib.import_module(name).build()
        assert s.name == name, f'{name}.py built a set called {s.name}'
        s.save(); print(f'  {name} {time.time() - t:.1f}s', flush=True)
    except Exception:
        traceback.print_exc(); print('FAILED', name, flush=True); bad += 1
sys.exit(1 if bad else 0)
