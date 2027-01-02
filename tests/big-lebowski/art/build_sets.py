"""Blender: builds sets from sets/<owner>.py. Each set writes assets/sets/<name>.bin and js/sets/<name>.js.
blender -b --python build_sets.py -- [owner or set names...]
With no names, every set is built. NOBAKE=1 skips baking for a quick look."""
import os, sys, glob, importlib.util, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, 'sets'))
from scene import GAME
import shared


def load(path):
    spec = importlib.util.spec_from_file_location('sets_' + os.path.basename(path)[:-3], path)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m


def check(name, st):
    miss = [a for a in shared.ANCHORS.get(name, {}) if a not in st.anchors]
    if miss: raise ValueError(f'{name} lacks shared anchors: {miss}')
    if 'start' not in st.anchors: print(f'  warning: {name} has no start anchor')
    cams = [c for c in shared.CAMS.get(name, []) if c not in st.extra.get('cams', {})]
    if cams and not st.meta.get('standin'): print(f'  warning: {name} lacks shared cameras: {cams}')


only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
files = sorted(glob.glob(os.path.join(HERE, 'sets', '*.py')))
owners = {os.path.basename(f)[:-3] for f in files}
bad = 0
for f in files:
    owner = os.path.basename(f)[:-3]
    if (owner.startswith('_') and owner not in only) or (only and set(only) <= owners and owner not in only): continue
    try: mod = load(f)
    except Exception: traceback.print_exc(); print('FAILED', owner, flush=True); bad += 1; continue
    for name, fn in getattr(mod, 'SETS', {}).items():
        if only and name not in only and owner not in only: continue
        if owner.startswith('_') and os.path.exists(os.path.join(GAME, 'assets/sets', name + '.bin')) and not os.environ.get('FORCE'): continue
        t = time.time()
        try:
            st = fn(); check(name, st); st.save(); print(f'  {name} {time.time() - t:.1f}s', flush=True)
        except Exception: traceback.print_exc(); print('FAILED', name, flush=True); bad += 1
if bad: sys.exit(1)
