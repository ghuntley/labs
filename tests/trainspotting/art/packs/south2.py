"""Finer props for the southern acts, made in the visual pass. Build: blender -b --python build_props.py -- south2
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _south_pub import *

P = {}
CARS = {}
HELD = set()


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): P[fn.__name__] = fn; HELD.add(fn.__name__); return fn


# ------------------------------------------------------------ drink
@prop
def s_glasses(m):
    """A row of glasses to shoot through, spread along X."""
    for i, (x, z, f, k) in enumerate(((-.24, .02, 0, 'lager'), (-.14, -.06, .45, 'lager'), (-.05, .05, 0, 'heavy'), (.08, -.02, .7, 'bitter'), (.18, .04, 0, 'lager'), (.27, -.07, .3, 'heavy'))):
        glass_(m, x, 0, z, f, k, 20, True)


@held
def s_pint(m): glass_(m, 0, 0, 0, 1, 'lager', 20, True)
