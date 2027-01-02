"""Props made by the leith owner. Build: blender -b --python build_props.py -- leith
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _north import *
import vehicles as VH

P = {}      # name -> fn(mesh)
CARS = {}   # name -> arguments for vehicles.car
HELD = set()  # props carried in the hand (no ground shadow baked in)


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): HELD.add(fn.__name__); return prop(fn)


# ---- vehicles
_car = VH.car
_extra = {}


def _dressed(**k):
    key = k.pop('dress', None); body, wp = _car(**k)
    if key: _extra[key](body, k)
    return body, wp


VH.car = _dressed


def _taxi(m, k):
    H, L = k['H'], k['L']
    m.m('glow', '#a06a10'); rc(m, 0, H - .02, .35, .36, .13, .1, .02)
    m.m('matte', '#111111'); letters(m, 'TAXI', 0, H + .01, .07, .405)
    m.m('chrome', '#c8c8c8'); rc(m, 0, .5, L / 2 - .02, .5, .38, .08, .03)
    m.m('matte', '#111111')
    for i in range(7): m.cbox(-.18 + i * .06, .55, L / 2 + .02, .025, .28, .01, bev=-1)
    for sx in (-.62, .62): m.m('headlamp', '#fff0d0'); m.ball(sx, .82, L / 2 - .12, .1, 10, sz=.6)


_extra['taxi'] = _taxi
CARS.update(
    n_cab=dict(L=4.6, W=1.76, H=1.76, belt=1.02, clear=.22, hood=1.25, boot=.55, rake=.4, rear=.35, paint='#0e0e10', wr=.33, boxy=.8, chrome=True, dress='taxi'),
    n_hatch=dict(L=4.0, W=1.68, H=1.38, belt=.9, hood=1.1, boot=.35, rake=.6, rear=.45, paint='#b8b4a8', wr=.29, boxy=.8),
    n_hatch2=dict(L=3.8, W=1.62, H=1.36, belt=.88, hood=1.0, boot=.3, rake=.6, rear=.4, paint='#8a1c18', wr=.28, boxy=.7),
    n_saloon=dict(L=4.5, W=1.74, H=1.4, belt=.9, hood=1.25, boot=.95, rake=.65, rear=.6, paint='#2a3e5a', wr=.3, boxy=.7),
    n_estate=dict(L=4.6, W=1.74, H=1.45, belt=.92, hood=1.2, boot=.2, rake=.6, rear=.2, paint='#6a5a3a', wr=.3, boxy=.85),
)


@prop
def n_bus(m): bus(m)
