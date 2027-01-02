"""Model the clutter kit in Blender.

    blender -b --factory-startup --python-exit-code 1 -P tests/the-matrix/dress/build_kit.py -- [out.bin] [name ...]
    node tests/the-matrix/dress/pack.mjs /tmp/mx-dress-kit.bin

or simply `sh tests/the-matrix/dress/build.sh kit`.
"""
import sys, os, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import kitlib

bpy.ops.wm.read_factory_settings(use_empty=True)
for mod in ('props_street', 'props_indoor', 'props_tech'):
    if os.path.exists(os.path.join(kitlib.HERE, mod + '.py')):
        importlib.import_module(mod)

av = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out = av[0] if av else '/tmp/mx-dress-kit.bin'
only = set(av[1:])
models, total, t0 = [], 0, time.time()
for name in kitlib.ORDER:
    if only and name not in only:
        continue
    m = kitlib.build(name, 0); n = len(m['I']) // 3; total += n
    models.append(m)
    lo = None
    if n > 500 and m['meta'].get('lod', True):
        lo = kitlib.build(name, 1)
        if len(lo['I']) < len(m['I']) * 0.8:
            # keep the low model registered with the full one
            lo['name'] = name + '@lo'; models.append(lo); m['meta'] = dict(m['meta'], lo=1)
        else:
            lo = None
    print(f'[kit] {name:18s} {n:5d} tris' + (f'  lo {len(lo["I"]) // 3}' if lo else '') + f'  {m["hi"].x - m["lo"].x:.2f} x {m["hi"].y - m["lo"].y:.2f} x {m["hi"].z - m["lo"].z:.2f}')
kitlib.write(models, out)
print(f'[kit] {len(models)} models, {total} triangles at full detail, {time.time() - t0:.0f}s')
