"""Further props of the `leith` and `mates` acts. Build: blender -b --python build_props.py -- north2
Origin on the floor, front faces +Z."""
import os, sys
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'north')
sys.path.insert(0, os.path.join(HERE, '..', 'sets')); sys.path.insert(0, HERE)

P, CARS, HELD, RAW = {}, {}, set(), {}
# each module in north/ named props_*.py adds its own
for f in sorted(os.listdir(HERE)):
    if f.startswith('props_') and f.endswith('.py'):
        mod = __import__(f[:-3])
        P.update(getattr(mod, 'P', {})); CARS.update(getattr(mod, 'CARS', {})); HELD.update(getattr(mod, 'HELD', ())); RAW.update(getattr(mod, 'RAW', {}))
