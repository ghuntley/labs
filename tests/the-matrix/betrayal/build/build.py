"""blender -b --python build.py -- <set|kit> [layout dir] [--fast]"""
import sys, os, json, time, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from geo import Geo
import bake, sets, kit, detail

args = sys.argv[sys.argv.index('--') + 1:]
fast = '--fast' in args; args = [a for a in args if a != '--fast']
name = args[0]; src = args[1] if len(args) > 1 else '/tmp/btr'
G = Geo(zlib.crc32(name.encode())); t = time.time()
if name == 'kit':
    G.micro = 0.006; kit.build(G); S = bake.flatten(G)
else:
    D = json.load(open(f'{src}/{name}.json')); fn, opt = sets.SETS[name]; opt = dict(opt)
    detail.prepare(G, name, D); fn(G, D['layout'], D); detail.finish(G, name, D); S = bake.flatten(G)
    print('geometry', round(time.time() - t, 1), 's')
    if not opt.pop('skip', False) and not fast: bake.bake(G, S, D['layout']['lights'], groups=('static', 'fine1', 'fine2'), occl=('static',), **opt)
    print('bake', round(time.time() - t, 1), 's')
bake.export(G, S, f'assets/betrayal/{name}.glb')
