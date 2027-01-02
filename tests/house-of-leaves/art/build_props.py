# blender -b --python build_props.py -- outdir [part/of | names...]
import bpy, sys, os, json, traceback
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bkit, props_home, props_world, props_more
args = sys.argv[sys.argv.index('--') + 1:]; out = args[0]; os.makedirs(out, exist_ok=True)
names = list(bkit.REG)
if len(args) > 1:
    if '/' in args[1]: i, n = map(int, args[1].split('/')); names = names[i::n]
    else: names = args[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
for n in names:
    fn, meta = bkit.REG[n]
    try:
        p = bkit.Prop(n); fn(p); d = p.build()
        np.savez(f'{out}/{n}.npz', meta=json.dumps(meta), **d); print('OK', n, len(d['I']) // 3 + len(d['IC']) // 3)
    except Exception:
        print('FAIL', n); traceback.print_exc()
