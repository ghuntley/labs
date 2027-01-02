# blender -b --python build.py -- [module[:model] ...]
import sys, os, importlib, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
mods = ['hero', 'cast', 'machines', 'setpieces']
want = args or mods
fail = 0
for w in want:
    mod, _, only = w.partition(':')
    if not os.path.exists(os.path.join(kit.HERE, mod + '.py')): continue
    M = importlib.import_module('setpieces' if mod == 'props' else mod)
    for name, fn in M.MODELS.items():
        if only and name not in only.split(','): continue
        t = time.time(); kit.reset()
        try:
            m = fn(); opts = getattr(m, 'opts', {})
            m.export(**opts)
        except Exception:
            traceback.print_exc(); fail += 1; print('FAILED', name, flush=True)
        print(f'  {name} {time.time() - t:.1f}s', flush=True)
sys.exit(1 if fail else 0)
