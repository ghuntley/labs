"""Shared vegetation and rock kit, instanced by the outdoor stages."""
from flora import *


def build(B):
    M_ = lambda n, ao=0, **k: B.model(n, ao, **k)
    # Forest giants. Trunk radius 1 at the base so instances scale by their collision radius.
    conifer(M_('redwood0'), 1, H=44, R=1.1, start=.36, width=.17, step=1.6)
    conifer(M_('redwood1'), 2, H=40, R=1.1, start=.4, width=.18, step=1.6, ltint=(.9, 1, .9))
    conifer(M_('redwood_lo'), 3, H=42, R=1.1, start=.3, width=.19, step=1.6, lod=1)
    conifer(M_('fir0'), 4, H=16, R=.45, start=.12, width=.26, bark='bark', step=.9, btint=(.9, .8, .75))
    conifer(M_('fir1'), 5, H=12, R=.38, start=.1, width=.28, bark='bark', step=.85, btint=(.9, .8, .75), ltint=(1.05, 1.05, .9))
    conifer(M_('fir_lo'), 6, H=15, R=.45, start=.12, width=.27, bark='bark', step=1.0, lod=1)
    broadleaf(M_('oak0', 2), 11, H=13, R=.75, kind='oak', spread=1.15, leaf=1.6, per=9)
    broadleaf(M_('oak1', 2), 12, H=11, R=.7, kind='oak', spread=1.3, leaf=1.5, per=9, ltint=(1.08, 1.05, .9), limbs=5)
    broadleaf(M_('oak2', 2), 13, H=14, R=.7, kind='beech', spread=.95, leaf=1.6, per=9, ltint=(.95, 1, .95))
    broadleaf(M_('oak_lo'), 14, H=12, R=.7, kind='oak', spread=1.0, leaf=1.7, lod=1)
    broadleaf(M_('oak_lo2'), 15, H=12, R=.7, kind='beech', spread=.9, leaf=1.7, lod=1)
    willow(M_('willow', 2), 21)
    cypress(M_('cypress'), 22)
    lollipop(M_('standard'), 23)
    bush(M_('bush0'), 31, 1.1, 'small', 24); bush(M_('bush1'), 32, 1.0, 'beech', 22, .9, (1.05, 1.05, .9)); bush(M_('bush2'), 33, .9, 'bloom', 20)
    bush(M_('bush3'), 34, 1.2, 'oak', 22, .65, (.9, 1, .85))
    fern(M_('fern0'), 41, 1.1, 8); fern(M_('fern1'), 42, .8, 6, ltint=(1.1, 1.1, .85))
    tuft(M_('grass0'), 51, 'grass', 1.0, .6); tuft(M_('grass1'), 52, 'tuft', 1.5, .75, n=5, lo=.75, spread=.6)
    tuft(M_('broad'), 53, 'broad', 1.1, 1.0); tuft(M_('daisy'), 54, 'daisy', .9, .8); tuft(M_('lupin'), 55, 'lupin', 1.0, 1.1)
    tuft(M_('reeds'), 56, 'reeds', 1.3, 1.7); tuft(M_('straw'), 57, 'straw', 1.0, .6)
    boulder(M_('rock0', 1), 61, 1, (1.25, .85, 1)); boulder(M_('rock1', 1), 62, 1, (1, 1, .9)); boulder(M_('rock2', 1), 63, 1, (1.4, .6, 1.1))
    boulder(M_('rock3', 1), 64, 1, (1.1, .9, 1.1), sub=2); boulder(M_('pebble', .3), 65, .3, (1.3, .7, 1), sub=1)
    log(M_('log', .8), 71); stump(M_('stump', .8), 72)
    mushrooms(M_('shrooms', 0), 73); mushrooms(M_('shrooms2', 0), 74, 7, '#c89a60', 1.3)
