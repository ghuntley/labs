"""Props made by the world owner. Build: blender -b --python build_props.py -- world
Origin on the floor, front faces +Z. Prefix nothing; keep names unique across packs."""
from kit import *
from props import legs, PI

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn


@prop
def football(m):
    m.m('leather', '#e8e4dc'); m.ball(0, .11, 0, .11, 16)
    m.m('matte', '#1a1a1a')
    for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
        m.ball(d[0] * .085, .11 + d[1] * .085, d[2] * .085, .035, 6)


@prop
def pint(m):
    m.m('gloss', '#c88a20'); m.cyl(0, 0, 0, .032, .13, 12, .042); m.m('matte', '#f0ead8'); m.cyl(0, .13, 0, .042, .02, 12)


HELD.add('pint')
