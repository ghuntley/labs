"""Shared vehicles and props (pack `look`). Replaces every stand-in under the same name, size and origin."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/lanes'))
from propkit import *
import bridge, coach, fleet

bridge.clear()
ONLY = [n for n in os.environ.get('ONLY', '').split(',') if n]
want = lambda n: not ONLY or n in ONLY

WHEELS = {'look_w_steel': ('steel', {}), 'look_w_burnt': ('steel', dict(burnt=True)), 'look_w_dog': ('dog', dict(cap='#6a6a70', w=.55)),
          'look_w_turbine': ('turbine', dict(w=.8, rim=.64)), 'look_w_wire': ('wire', {}), 'look_w_cap': ('cap', {}),
          'look_w_alloy': ('alloy', dict(w=.6)), 'look_w_cheap': ('cap', dict(seg=12))}
for n, (st, o) in WHEELS.items():
    prop(lambda m, st=st, o=o: coach.wheel(st, **o), held=True, name=n)

FLEET = {'torino': (fleet.torino,), 'torino_wreck': (fleet.torino, 'wreck'), 'torino_burnt': (fleet.torino, 'burnt'), 'beetle': (fleet.beetle,),
         'vette': (fleet.vette,), 'vette_wreck': (fleet.vette, 'wreck'), 'stretch': (fleet.stretch,), 'wvan': (fleet.wvan,), 'squad': (fleet.squad,),
         'taxi': (fleet.taxi,), 'roadster': (fleet.roadster,), 'roadster_wreck': (fleet.roadster, 'wreck'), 'sedan': (fleet.sedan,), 'sedan2': (fleet.sedan2,)}
for n, (f, *a) in FLEET.items():
    if not want(n): continue
    c = f(*a)
    car(n, c.m, c.wheels, r=c.wr, L=c.L, W=c.W, H=c.H, wheel=c.wname, seats=c.seats, **({'dash': c.dash} if hasattr(c, 'dash') else {}))
    print(n, sum(len(e[4]) for L in c.m.g.values() for e in L), flush=True)

import things
for n, (f, held, ao) in things.THINGS.items():
    if want(n) or want('things'): prop(f, held=held, name=n, ao=ao)
