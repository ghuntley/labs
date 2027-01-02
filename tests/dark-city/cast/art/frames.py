"""The body frames every garment is cut for."""
from body import Frame, macro

EYES = {'eyes/*-eye-height2-incr': .4, 'eyes/*-eye-scale-incr': .7, 'eyes/*-eye-push2-out': .6, 'eyes/*-eye-height3-incr': .2}
FRAMES = {
    'm': (1.80, 'm', {**macro(1, (0.85, 0.08, 0.07), 0.05, -0.2, ideal=0.4), 'torso/measure-shoulder-dist-decr': 0.5, **EYES}),
    'f': (1.67, 'f', {**macro(0, (0.85, 0.08, 0.07), 0.0, -0.15, ideal=0.8), 'breast/breast-point-decr': 0.6,
                      'eyes/*-eye-height2-incr': .3, 'eyes/*-eye-scale-incr': .6, 'eyes/*-eye-push2-out': .4, 'head/head-scale-horiz-decr': .25}),
    'k': (1.30, 'm', {**macro(0.6, (0.85, 0.08, 0.07), 0.0, 0.0, child=1.0, ideal=0), 'eyes/*-eye-height2-incr': .4, 'eyes/*-eye-scale-incr': .3}),
}
_c = {}


def frame(name):
    if name not in _c:
        h, sex, spec = FRAMES[name]; F = Frame(spec, h); F.name, F.sex, F.spec = name, sex, spec; _c[name] = F
    return _c[name]
