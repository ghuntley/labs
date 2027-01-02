"""Further pictures for baked props."""
from pics import tile, add, fit, ART1
from pics import *
import pics, paint


@tile(128, 128, bg='#d8d0b8', rough=.5)
def dialcard(t):
    t.ell(64, 64, 60, '#7a1c14', w=2)
    t.text(64, 44, 'EXCHANGE', 'serifb', 14, '#7a1c14'); t.text(64, 66, 'KL 5-0614', 'serifb', 19, '#1c1814'); t.text(64, 88, 'TELEPHONE', 'serif', 12, '#3a3430')
    t.age(.4, .2)


def _tag(txt):
    def f(t): t.rect(0, 0, 96, 48, '#cfc6ae'); t.text(48, 24, txt, 'type', 20, '#2a2420', fit=84); t.age(.4, .3)
    return f
for _i, _s in enumerate(['S – Z', 'M – R', 'G – L', 'A – F']): add(f'tag{_i}', 96, 48, _tag(_s), rough=.8, seed=_i)


@tile(256, 256, bg='#a8844c', alpha=0, rough=.5, height=.3)
def canework(t):
    """Hand-woven cane in the seven-step pattern."""
    p = 16
    for i in range(-256, 512, p):
        for o in (-3, 3):
            t.line([(i + o, 0), (i + o, 256)], T('#b08a50', t.R.uniform(.85, 1.1)), 3.2, a=1, h=.7)
            t.line([(0, i + o), (256, i + o)], T('#a07c46', t.R.uniform(.85, 1.1)), 3.2, a=1, h=.6)
    for i in range(-256, 512, p):
        t.line([(i + 8, 0), (i + 264, 256)], '#bc965a', 2.6, a=1, h=.9); t.line([(i + 8, 256), (i + 264, 0)], '#b48e54', 2.6, a=1, h=.85)
    t.grain(.15, 30); t.age(.5, .5)
