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


# ------------------------------------------------------------ the cab
@prop
def s_cabdoor(m):
    """The rear door on the right of the shared `cab`, swung open, with the dark of the cabin behind. Shares the cab's origin."""
    P = ('carpaint', '#0d0e11')
    prof = [(.86, .3), (.88, .45), (.905, .66), (.885, .69), (.845, .97), (.8, 1.02), (.745, 1.04), (.75, 1.3), (.63, 1.64)]
    back = lambda y: -.95 if y < .7 else -.95 - (y - .7) * .7 if y < 1 else -1.14
    # the opening, following the flank
    m.m('matte', '#060606')
    G = [[(-x, y, -.17), (-x, y, back(y))] for x, y in prof]
    m.sheet(G, (-1, 0, 0))
    m.m('vinyl', '#1c1a18'); m.sheet([[(-x - .004, y, -.8), (-x - .004, y, back(y) + .03)] for x, y in prof[1:7]], (-1, 0, 0))
    m.m('glow', (.5, .32, .14)); m.sheet([[(-.655, 1.56, -.5), (-.655, 1.56, -.75)], [(-.645, 1.6, -.5), (-.645, 1.6, -.75)]], (-1, 0, 0))
    # the door, hinged at its front edge
    with m.at(-.86, 0, -.15, ry=1.4):
        out = [(0, .3), (-.8, .3), (-.83, .7), (-1.0, 1.0), (0, 1.03)]
        m.m(*P); slabx(m, [(z, y) for z, y in out], -.05, .04, .02)
        m.m('vinyl', '#24221f'); slabx(m, [(-.06, .38), (-.74, .38), (-.77, .7), (-.9, .96), (-.06, .98)], .04, .055, .005)
        m.m('chrome', '#b0b0b0'); m.box(-.06, .8, -.9, -.05, .815, -.02); m.box(-.075, .89, -.86, -.05, .91, -.74)
        m.m(*P); m.tube([(0, 1.02, -.02), (.1, 1.62, -.04), (.1, 1.62, -.9), (0, 1.0, -.98)], .025, 6)
        m.m('clear'); q = [(0, 1.02, -.02), (.1, 1.62, -.04), (.1, 1.62, -.9), (0, 1.0, -.98)]; m.face(q, (-1, 0, 0)); m.face(q, (1, 0, 0))
