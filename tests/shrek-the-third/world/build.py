"""Builds the world kit in Blender.
  blender -b --python tests/shrek-the-third/world/build.py -- [names or groups...]
  node tests/shrek-the-third/world/pack.mjs
`sh tests/shrek-the-third/world/build.sh` runs both, in parallel shards."""
import sys, os, importlib, time, traceback, zlib, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import mk

MODULES = ['nature', 'furniture', 'fixtures', 'outdoor', 'tabletop', 'buildings', 'held', 'clutter']
for m in MODULES:
    if os.path.exists(os.path.join(mk.HERE, m + '.py')): importlib.import_module(m)

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
shard, shards = 0, 1
if args and args[0].startswith('shard='): shard, shards = map(int, args.pop(0)[6:].split('/'))
bpy.ops.wm.read_factory_settings(use_empty=True)

fails = 0
for i, (name, R) in enumerate(sorted(mk.REG.items())):
    if i % shards != shard: continue
    if args and name not in args and R['group'] not in args: continue
    for vi, var in enumerate(R['variants']):
        full = name + ('.' + var if var else '')
        for lod in ((0, 1) if R['lod'] else (0,)):
            t = time.time()
            try:
                M = mk.Model(full, lod, **{**R['meta'], 'group': R['group'], 'vi': vi})
                if R['meta'].get('held'): M.ground = False; M.bev = .004
                R['fn'](M, var)
                if not M.pieces: raise ValueError('empty model')
                tris = mk.save(M)
                print(f'KIT {full}@{lod} {tris} tris {time.time() - t:.1f}s', flush=True)
            except Exception:
                fails += 1; print(f'FAIL {full}@{lod}\n' + traceback.format_exc(), flush=True)
print('KIT done', fails)
sys.exit(1 if fails else 0)
