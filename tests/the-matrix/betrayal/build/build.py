"""blender -b --python build.py -- <set|kit-area> [layout dir] [--fast]"""
import sys, os, json, time, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
if os.environ.get('PYTHONPATH'): sys.path += [p for p in os.environ['PYTHONPATH'].split(':') if p and p not in sys.path]
sys.dont_write_bytecode = True
from geo import Geo
import bake, sets, detail, scans

args = sys.argv[sys.argv.index('--') + 1:]
fast = '--fast' in args; args = [a for a in args if a != '--fast']
name = args[0]; src = args[1] if len(args) > 1 else '/tmp/btr'
sets.load(sets.area_of(name))
G = Geo(zlib.crc32(name.encode())); t = time.time()
if name.startswith('kit-'):
    G.micro = 0.006; sets.KIT[name[4:]](G); S = bake.flatten(G)
    for f in G.done: f(S)
else:
    D = json.load(open(f'{src}/{name}.json')); fn, opt = sets.SETS[name]; opt = dict(opt)
    detail.prepare(G, name, D); fn(G, D['layout'], D); detail.finish(G, name, D, sets.DRESS.get(name)); S = bake.flatten(G)
    for f in G.done: f(S)
    print('geometry', round(time.time() - t, 1), 's')
    if not opt.pop('skip', False) and not fast:
        more = tuple(opt.pop('groups', ()))
        base = ('static', 'fine1', 'fine2') + more
        groups = [g for g in S if g.partition('@')[0] in base]
        occl = [g for g in ('static', 'static@lo') + more if g in S]
        bake.bake(G, S, D['layout']['lights'], groups=groups, occl=occl, **opt)
    print('bake', round(time.time() - t, 1), 's')
bake.export(G, S, f'assets/betrayal/{name}.glb')
rec = f'{HERE}/gen/{name}.src.json'
if scans.USED:
    os.makedirs(os.path.dirname(rec), exist_ok=True)
    json.dump({k: sorted(map(list, v)) for k, v in sorted(scans.USED.items())}, open(rec, 'w'), indent=0)
elif os.path.exists(rec): os.remove(rec)
