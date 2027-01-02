"""blender -b --python tests/dark-city/city/build_models.py -- [vehicles|props|vistas] [only,names]"""
import sys, os, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bl

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
which = args[0] if args else 'all'
only = args[1].split(',') if len(args) > 1 else None


def run(modname, out):
    mod = importlib.import_module(modname)
    lib = bl.Library()
    for name, (fn, opt) in mod.MODELS.items():
        if only and name not in only: continue
        opt = dict(opt); lo = opt.pop('lo', False)
        bl.DETAIL = 1.0; bl.reset()
        lib.add(fn(), **opt)
        if lo:
            bl.DETAIL = 0.45; bl.reset()
            m = fn(); m.name = name + '_lo'; m.meta = {k: v for k, v in m.meta.items() if k in ('size', 'heads', 'tails', 'light', 'glow', 'face', 'span', 'storey', 'depth', 'radius', 'top')}
            lib.add(m, **{**opt, 'rays': 8})
    bl.DETAIL = 1.0
    lib.save(out)


if which in ('all', 'vehicles'): run('vehicles', 'vehicles')
if which in ('all', 'props'): run('streetprops', 'streetprops')
if which in ('all', 'vistas'): run('vistas', 'vistas')
