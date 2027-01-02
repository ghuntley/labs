# blender -b --python build.py -- <module> <outdir> [preview names...]
# Builds every model in a module, bakes occlusion and packs them into <module>.bin. Run edges.py on the pack afterwards.
import sys, os, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, kit
args = sys.argv[sys.argv.index('--') + 1:]
mod = importlib.import_module(args[0]); out = args[1]; prev = args[2:]
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
res = []
for fn in mod.ALL:
    if prev and prev != ['all'] and fn.__name__ not in prev: continue
    t = time.time(); m = fn(); parts = kit.extract(m)
    if m.ao: kit.bake_ao(parts, m.ao, getattr(m, 'ground', None), 12 if prev else 20)
    print(f'{m.name}: {sum(len(p["V"]) for p in parts)} tris {time.time() - t:.1f}s', flush=True)
    res.append((m.name, parts, m.marks))
if not prev:
    for fn in getattr(mod, 'LOW', []):
        kit.DETAIL[0] = .4; m = fn(); m.name += '_lo'; parts = kit.extract(m); kit.DETAIL[0] = 1
        kit.bake_ao(parts, m.ao, getattr(m, 'ground', None), 10); res.append((m.name, parts, m.marks))
if prev:
    for name, parts, _ in res: kit.preview(parts, os.path.join(out, name), getattr(mod, 'VIEWS', ((1, .6, 1.2), (-1, .3, -.8))))
else:
    kit.pack(res, os.path.join(out, args[0] + '.bin'))
