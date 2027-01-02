# Builds an extra pack of models for one area of the game, in the format of models.bin.
#   blender -b --python more.py -- <area> [names to rebuild...]
# Reads <area>_models.py, which defines register(model) like hats.py, and writes
# assets/ext/<area>/models.bin. List that path in `models` of js/gfx/ext/<area>.js.
# A model with the name of an existing one replaces it. Optional per-model settings in the
# module's META dict: {'name': {'seam': 1.5, 'age': 1, 'carried': True, 'cls': 9}}.
import sys, os, importlib
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from kit import *

args = sys.argv[sys.argv.index('--') + 1:]
area = args[0]; mod = importlib.import_module(f'{area}_models')
REG = {}
def model(ao=1.0, sharp=40, micro=True):
    def d(fn): REG[fn.__name__] = (fn, ao, sharp, micro); return fn
    return d
mod.register(model)
out = os.path.normpath(os.path.join(HERE, f'../../../games/cryptonomicon/assets/ext/{area}/models.bin'))
os.makedirs(os.path.dirname(out), exist_ok=True)
names = args[1:] or list(REG)
res = read(out) if args[1:] and os.path.exists(out) else {}
for n in names:
    reset(); fn, ao, sharp, micro = REG[n]
    m = Model(n, ao, sharp); m.micro = micro; fn(m); m.build(); res[n] = m.export()
    print('MODEL', n, len(res[n]['i']) // 3, flush=True)
write(res, out, getattr(mod, 'META', {}))
