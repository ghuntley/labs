"""Props made by the london owner. Build: blender -b --python build_props.py -- london
Origin on the floor, front faces +Z. Prefix nothing; keep names unique across packs."""
from kit import *
from props import legs, PI

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
