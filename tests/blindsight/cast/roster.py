"""Who is built, and how. See tests/blindsight/cast-list.json."""
import numpy as np
from mh import macro


def suit(base, dark, accent, extra=(), **o):
    def make(F, hd):
        import wear
        out, meta = wear.jumpsuit(F, base, dark, accent, skin=hd.tone, neckP=hd.neckP, **o), {}
        for e in extra:
            r = e(F, hd)
            if isinstance(r, tuple): r, m = r; meta.update(m)
            out += r
        return out, meta
    return dict(make=make)


def eva(accent, **o):
    def make(F, hd):
        import eva
        return eva.eva(F, hd, accent, **o)
    return dict(make=make)


def gear(fn, *a):
    def f(F, hd):
        import gear
        return {'glove_lights': lambda: gear.glove_lights(F, *a), 'cigarette': lambda: gear.cigarette(F), 'visor': lambda: gear.visor(F, hd), 'implant': lambda: gear.implant(F, hd, *a)}[fn]()
    return f


def glove(c):
    import gear; gear.sensor_glove(c)


def sculpt(*b):
    def f(V, J):
        import head; return head.sculpt(*b)(V, J)
    return f


def hollow(k=1.0, col=(0.8, 0.72, 0.78)):
    """Shadowed sockets and cheeks."""
    def f(c, C, F, tone):
        import skinlib as S
        m = np.clip(C['socket'] * 1.2 + 0.7 * S.blob(C['P'], [0.045, 0.245, 0.10], [0.018, 0.02, 0.04]) + 0.5 * S.blob(C['P'], [0.066, 0.32, 0.07], [0.02, 0.02, 0.03]), 0, 1) * k
        return c * (1 + (np.array(col) - 1) * m[..., None])
    return f


LONG = {'arms/measure-lowerarm-length-incr': 1.0, 'arms/measure-upperarm-length-incr': 0.8, 'legs/lowerlegs-height-incr': 0.8, 'legs/upperlegs-height-incr': 0.5,
        'hands/*-hand-fingers-length-incr': 1.0, 'neck/measure-neck-height-incr': 0.5}
SAR = dict(style=2, loose=0.15, seed=8, neck=0.055, kit=0)

CAST = {
    'susan': dict(sex='f', age=38, height=1.68, photo='susan', body={**macro(0, weight=0.35, age=0.2), 'torso/measure-hips-circ-incr': 0.4},
                  adj=dict(width=-0.2, jaw=-0.3, cheek=0.7, length=0.3, dblchin=-0.6, nosew=-0.3), rest={'lip_corner_puller': 0.07}, iris='#4a5c5e', iris2='#6e5a38', scalp=('#5a4632', 0.9),
                  hair=('bob', dict(end=0.175, part=0.028, n=120), '#8a6c4e'), hairx=dict(root='#5e4834', tip='#a88a68'),
                  wear={'susan': suit('#6c6870', '#3d3b41', '#9484a8', style=2, loose=0.35, seed=3), 'susanS': eva('#8a78a0')}),
    'bates': dict(sex='f', age=42, height=1.74, photo='bates',
                  body={**macro(0.15, weight=0.45, muscle=1.0, age=0.25), 'torso/measure-shoulder-dist-incr': 1.0, 'neck/measure-neck-circ-incr': 0.8, 'torso/torso-vshape-incr': 0.6},
                  adj=dict(jaw=0.5, chinw=0.5, cheekb=1.0, cheek=-1.0, neckw=1.0, length=0.6, dblchin=-0.8), bald=True, scalp=('#7a5444', 0.4), keepscalp=0.6, neckr=0.075,
                  iris='#6e6a48', iris2='#80602e', lashc='#4a2a1c', lash=0.9,
                  wear={'bates': suit('#48494b', '#2a2b2d', '#b8702e', style=1, loose=0.15, seed=4), 'batesS': eva('#b06a30', armour=1)}),
    'ike': dict(sex='m', age=45, height=1.86, photo='ike', eth={'me': 0.6, 'wh': 0.4},
                body={**macro(1, weight=-0.7, age=0.35, race=(0.8, 0.1, 0.1)), 'arms/measure-lowerarm-length-incr': 0.5, 'legs/lowerlegs-height-incr': 0.4},
                grade=dict(sat=1.12, gain=0.86), adj=dict(noseout=0.8, nosel=0.6, hump=0.8, forehead=0.5, cheek=-1.2, width=-0.6, length=0.8, dblchin=-1.0, browout=0.5), iris='#4e3420', iris2='#6a4a28', scalp=('#2a221c', 0.95), recede=0.008,
                hair=('short', dict(seed=5, L=0.075, side=0.03, vol=0.016, svol=0.006, mess=0.3, sweep=0.4, recede=0.008, lift=0.008), '#302822'), hairx=dict(root='#241e1a', tip='#3e342c'),
                wear={'ike': suit('#666c60', '#383b36', '#6c9462', style=0, loose=0.8, seed=5, glove='#3d4a52', glove_paint=glove, extra=[gear('glove_lights'), gear('implant', '#60ff90', 1)]),
                      'ikeS': eva('#5a8460')}),
    'sarasti': dict(sex='m', age=40, height=2.02, photo='sarasti', hscale=1.04, body={**macro(1, weight=-1.0, muscle=0.5), **LONG},
                    adj=dict(jaw=1.2, chinw=0.8, chinout=1.5, chin=0.8, cheek=-1.5, cheekb=1.0, browout=1.0, mouthw=0.8, lips=-0.8, lipout=0.8),
                    post=[sculpt(([0.0, 0.215, 0.12], [0.05, 0.035, 0.05], [0, -0.004, 0.008]), ([0.055, 0.225, 0.05], [0.02, 0.025, 0.03], [0.006, -0.004, 0]))],
                    fangs=1.0, grade=dict(sat=0.6, gain=0.95, mul=(1.0, 1.0, 1.03)), stubble=0.0, paint=[hollow(0.8)], eyes=(0.26, -0.36), flush=0.0,
                    iris='#b8a080', iris2='#c06040', shine=1.0, lashc='#8a847c', lash=0.7, scalp=('#a09a92', 0.85),
                    hair=('short', dict(seed=7, L=0.04, side=0.02, vol=0.007, svol=0.003, mess=0.06, sweep=0.0, cap=1.0, n=200, wk=0.8), '#a8a49c'), hairx=dict(root='#98948c', tip='#b4b0a8', vary=0.3), meta=dict(still=True),
                    wear={'sarasti': suit('#2c2c30', '#1a1a1d', '#7a1c1c', extra=[gear('visor')], **SAR), 'sarastiB': suit('#2c2c30', '#1a1a1d', '#7a1c1c', **SAR)}),
    'robert': dict(sex='m', age=46, height=1.82, photo='robert', body=macro(1, weight=-0.6, age=0.4), expr_k=0.1,
                   adj=dict(cheek=-1.4, jaw=0.2, chinw=0.4, lips=-0.6, width=-0.6, length=0.6, cheekb=0.6, dblchin=-1.0), iris='#5a646a', iris2='#706858', rough=0.42, relief=0.6, stubble=0.0, lines=0.1, uneven=0.4, scalp=('#2c2520', 0.95), meta=dict(wrinkles=0.2),
                   hair=('short', dict(seed=9, L=0.06, side=0.018, vol=0.011, svol=0.003, mess=0.04, part=0.032, back=0.6, quiff=0.004), '#322a25'), hairx=dict(root='#26201c', tip='#3e342e'),
                   wear={'robert': suit('#736b60', '#3d3934', '#b8944e', style=1, loose=0.3, seed=6, extra=[gear('cigarette'), gear('implant', '#ffb050', -1)]), 'robertS': eva('#b08e48')}),
}
