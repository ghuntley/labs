"""Sets of the `late` chapters. blender -b --python build_sets.py -- late"""
import os, sys, importlib
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/late'))
SETS = {}
for mod in ('rooms', 'rooms2', 'outdoors', 'dream'):
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/late', mod + '.py')):
        m = importlib.import_module(mod)
        for n in getattr(m, 'NAMES', [k for k in ('diner', 'doctor', 'theater', 'sellers', 'chief', 'mortuary', 'beachhouse') if k in vars(m)]): SETS[n] = getattr(m, n)
