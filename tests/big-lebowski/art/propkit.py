"""Registry for props/<owner>.py. Props stand on the origin and face +Z.
Name props `<owner>_<thing>` unless the contract fixes the name."""
import math, sys, random
import numpy as np
from kit import *
import vehicles as VH
import bridge
from bridge import scan

PI = math.pi




def prop(f=None, held=False, name=None, ao=True):
    """@prop or @prop(held=True, name='x'). `held` bakes without a floor beneath."""
    ns = sys._getframe(1).f_globals; P = ns.setdefault('PROPS', {})
    def deco(fn): P[name or fn.__name__] = (fn, dict(held=held, ao=ao)); return fn
    return deco(f) if f else deco


def car(name, body, wheels, r=.31, L=4.6, W=1.8, **extra):
    """Registers a vehicle: `body` is a Mesh without wheels, nose toward +Z; `wheels` are [(x, y, z)], front pair first.
    extra: wheel='propname' (a wheel of radius 1 on the X axis), seats=[[x, y, z], ...] (driver, passenger, rear left, rear right;
    offsets for person.mount(car, x, y, z, 0, 'drive' | 'sitCar')) and anything else the game should know."""
    ns = sys._getframe(1).f_globals
    ns.setdefault('CARS', {})[name] = (body, dict(w=[[round(float(c), 3) for c in p] for p in wheels], r=r, L=L, W=W, **extra))


def stock_car(name, **spec):
    """A vehicle from the parametric builder in vehicles.py."""
    ns = sys._getframe(1).f_globals; body, wp = VH.car(**spec, wheels=False)
    L, W = spec['L'], spec['W']; z = L / 2 - spec.get('hood', 1.25) - spec.get('rake', .6) - .45
    x = W * .2
    seats = [[round(a, 2), -.25, round(z - b, 2)] for a, b in ((x, 0), (-x, 0), (x, .9), (-x, .9))]
    ns.setdefault('CARS', {})[name] = (body, dict(w=[[round(c, 3) for c in p] for p in wp], r=spec.get('wr', .31), L=L, W=W, seats=seats))
