"""Props made by the mates owner. Build: blender -b --python build_props.py -- mates
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _north import *

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): HELD.add(fn.__name__); return prop(fn)


# ---- Tommy's tapes and weights
def _cover(m, fn):
    """Draw on the top face of a box lying along Z (top of the picture toward -Z)."""
    with m.at(0, .0315, 0, rx=-PI / 2): fn()


@held
def n_goals(m):
    """The green box of a hundred great goals, lying flat, open end at +Z."""
    m.m('plastic', '#1c5a2c'); rc(m, 0, 0, 0, .125, .031, .205, .003)
    m.m('matte', '#0a0a0a'); flat(m, -.055, .004, .055, .027, .1032)
    def art_():
        m.m('matte', '#f0f0e8'); letters(m, '100', 0, .035, .045, 0, .008)
        letters(m, 'GREAT', 0, .008, .016, 0); letters(m, 'GOALS', 0, -.014, .016, 0)
        m.m('matte', '#e8c020'); flat(m, -.05, -.024, .05, -.02, 0)
        m.m('matte', '#f0f0e8'); disc(m, 0, -.06, 0, .026, 16)
        m.m('matte', '#111111'); disc(m, 0, -.06, .0005, .01, 5)
        for i in range(5): a = i * 1.2566; disc(m, .022 * math.cos(a), -.06 + .022 * math.sin(a), .0005, .006, 5)
    _cover(m, art_)


def _cassette(m, text, c='#e8e4d8', ink='#1a2a6a'):
    m.m('plastic', '#161618'); rc(m, 0, 0, 0, .103, .025, .187, .003)
    m.m('matte', '#2a2a2e'); ground(m, -.05, -.09, -.03, .09, .0253)
    for z in (-.05, .05):
        m.m('gloss', '#3a3a40'); m.cbox(-.005, .025, z, .04, .001, .045, bev=-1); m.m('matte', '#d8d8d0'); m.cyl(-.005, .0255, z, .012, .001, 10)
    m.m('matte', c); ground(m, .02, -.08, .046, .08, .0256)
    with m.at(.033, .026, 0, rx=-PI / 2):
        with m.at(0, 0, 0, rz=PI / 2): m.m('matte', ink); letters(m, text, 0, -.007, .014, 0, jit=.12, seed=3)


@held
def n_private(m): _cassette(m, 'PRIVATE', '#f0e8c8', '#a01818')


@held
def n_cassette(m): _cassette(m, 'GOALS 100')


@prop
def n_tapes(m):
    """Tapes flung across the floor."""
    r = random.Random(4)
    for i in range(14):
        a, d = r.uniform(0, 6.3), r.uniform(.1, .8)
        vhs(m, math.cos(a) * d, (i % 3) * .004 + (0 if i < 10 else .026), math.sin(a) * d * .7, r.uniform(0, 6), r.choice(['#1a1a1a', '#1a1a1a', '#8a1a1a', '#1a3a7a', '#c8a020']), r.choice(['#e8e4d8', '#e8c040', '#d04030']))


@held
def n_barbell(m):
    """A barbell with bright plastic plates. The bar runs along X through the origin."""
    m.m('chrome', '#c0c0c0'); m.rod((-.8, 0, 0), (.8, 0, 0), .015, 8)
    for s in (-1, 1):
        x = .56
        for r, c in ((.13, '#c8b898'), (.13, '#8a9aa8'), (.11, '#b8a888'), (.08, '#b03020')):
            m.m('plastic', c)
            with m.at(s * x, 0, 0, rz=PI / 2): m.lathe([(0, -.02), (r - .01, -.02), (r, -.012), (r, .012), (r - .01, .02), (0, .02)], 20, smooth=False)
            x += .042
        m.m('chrome', '#aaaaaa'); m.rod((s * .53, 0, 0), (s * .54, 0, 0), .03, 8)


@held
def n_empty(m):
    """An empty dimpled pint glass, centred on its middle so it tumbles about it."""
    with m.at(0, -.07, 0):
        m.m('clear'); m.lathe([(0, 0), (.042, 0), (.045, .01), (.044, .14)], 16)
        m.m('clear'); m.lathe([(.04, .14), (.039, .014), (0, .014)], 16)
        m.tube([(.043, .115, 0), (.075, .11, 0), (.08, .07, 0), (.07, .035, 0), (.043, .03, 0)], .007, 6)
        for j in range(3):
            for i in range(10):
                a = (i + j * .5) * PI / 5
                with m.at(.044 * math.cos(a), .035 + j * .032, .044 * math.sin(a), ry=PI / 2 - a): m.ball(0, 0, 0, .009, 6, sy=1.5, sz=.3)
        m.m('clear'); m.lathe([(0, 0), (.042, 0), (.043, .01), (0, .01)], 16)
        m.m('chrome', '#8a908c'); hoop(m, 0, .008, 0, .043, .002, 20, 4)
        hoop(m, 0, .14, 0, .043, .0018, 20, 4)
        m.m('shine', '#b87a20'); m.cyl(0, .012, 0, .039, .006, 12)
