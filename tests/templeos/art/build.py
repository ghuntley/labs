"""blender -b --python build.py -- KIT OUTDIR [preview.png] [only,names]"""
import sys, os, time, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from kit import pack, preview
a = sys.argv[sys.argv.index('--') + 1:]
kit, out = a[0], a[1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
mod = importlib.import_module(kit)
only = a[3].split(',') if len(a) > 3 else None
built = []
for f in mod.ALL if hasattr(mod, 'ALL') else [mod.all_]:
    if only and f.__name__ not in only: continue
    t = time.time(); r = f()
    for m in (r if isinstance(r, list) else [r]):
        m.build(); built.append(m); print(f'  {m.name}: {len(m.I)} tris {time.time() - t:.1f}s', flush=True)
if not only: pack(built, os.path.join(out, kit + '.bin'))
if len(a) > 2 and a[2] != '-': preview(built, a[2])
