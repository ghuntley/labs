"""Build stage geometry.  blender -b --python tests/shrek-2/arrival/build/build.py -- <name> [<name>...]
Each module in stages/ defines build(k: Kit). Raw output goes to /tmp/arr-raw and is compressed by pack.mjs."""
import sys, os, importlib, subprocess, time, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'stages')]
import kit
OUT = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2/assets/arrival'))
RAW = '/tmp/arr-raw'; os.makedirs(RAW, exist_ok=True); os.makedirs(os.path.join(HERE, 'stages'), exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if args == ['all']: args = sorted(f[:-3] for f in os.listdir(os.path.join(HERE, 'stages')) if f.endswith('.py'))
for a in args:
    t = time.time(); mod = importlib.import_module(a.replace('-', '_')); k = kit.Kit(7); k.extras = {}
    mod.build(k)
    if getattr(mod, 'AO', None) is not None: k.bake_ao(**mod.AO)
    raw = f'{RAW}/{a}.glb'; k.save(raw)
    dst = f'{OUT}/{a}.glb'; subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), raw, dst], check=True)
    print(f'BUILT {a} {os.path.getsize(dst) / 1e3:.0f} KB in {time.time() - t:.1f}s')
