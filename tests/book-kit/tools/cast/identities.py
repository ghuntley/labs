"""Builds portrait identities for the library from generated portraits of invented adults.

    python tools/cast/identities.py [py/cast/recipes/identities.json] [--refs DIR] [--fits DIR] [--only a,b]
Portraits live in $CAST_SRC/refs/<image>.jpg; tools/cast/fit_portrait.py reads their landmarks into $CAST_SRC/fits.
"""
import argparse, json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../../py'))
from cast.geo import SRC, KIT_HOME

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument('table', nargs='?', default=os.path.join(HERE, '../../py/cast/recipes/identities.json'))
ap.add_argument('--refs', default=f'{SRC}/refs'); ap.add_argument('--fits', default=f'{SRC}/fits'); ap.add_argument('--only'); ap.add_argument('--out')
a = ap.parse_args()
T = json.load(open(a.table))
if a.only: T = {k: v for k, v in T.items() if k in a.only.split(',')}
for k, v in T.items():
    if v.get('age', 0) < 18: sys.exit(f'{k}: portrait identities are for adults only')
img = lambda v: next(f'{a.refs}/{v["image"]}{e}' for e in ('.jpg', '.png', '.webp') if os.path.exists(f'{a.refs}/{v["image"]}{e}'))
need = [img(v) for v in T.values() if not os.path.exists(f'{a.fits}/{v["image"]}.npz')]
if need: subprocess.run([f'{KIT_HOME}/gnmenv/bin/python', f'{HERE}/fit_portrait.py', a.fits, *need], check=True)
from cast import portrait
for k, v in T.items(): portrait.make(k, img(v), f'{a.fits}/{v["image"]}.npz', v, a.out or portrait.DIR)
