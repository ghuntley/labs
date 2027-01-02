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


def marks(k=1.0, seed=5):
    """Faint old acne marks on the cheeks."""
    def f(c, C, F, tone):
        import skinlib as S, gnmh
        m = S.hmap(c.shape[0]); pts = m.get(gnmh.head().V, m.ST)
        sp = m.img(S.snoise(pts, 260, seed, 1)).astype(float)
        z = np.clip(C['cheek'] * 1.6 + 0.5 * C['fore'], 0, 1) * (1 - C['lipz'])
        a = np.clip((sp - 1.3) * 1.5, 0, 1) * z * k
        return c * (1 + a[..., None] * np.array([0.0, -0.09, -0.08]))
    return f


def civil(fn, *a, tex=None, **k):
    def make(F, hd):
        import civil
        return getattr(civil, fn)(*a, **k)(F, hd) if fn == 'outfit' else getattr(civil, fn)(F, hd, *a, **k)
    return dict(make=make, **({'tex': tex} if tex else {}))


def region(test, col):
    def t(c, low):
        import civil; return getattr(civil, test)(c, low)
    return (t, col)


def specs(F, hd):
    import civil; return civil.glasses(F, hd)


LONG = {'arms/measure-lowerarm-length-incr': 1.0, 'arms/measure-upperarm-length-incr': 0.8, 'legs/lowerlegs-height-incr': 0.8, 'legs/upperlegs-height-incr': 0.5,
        'hands/*-hand-fingers-length-incr': 1.0, 'neck/measure-neck-height-incr': 0.5}
SAR = dict(style=2, loose=0.15, seed=8, neck=0.055, kit=0)

CAST = {
    'susan': dict(sex='f', age=38, height=1.68, photo='susan', body={**macro(0, weight=0.35, age=0.2), 'torso/measure-hips-circ-incr': 0.4},
                  adj=dict(cheek=1.6, cheekb=0.4, jaw=-0.2, length=0.1, dblchin=-0.6, nosew=-0.2, lips=0.4, corner=0.5), rest={'lip_corner_puller': 0.14, 'cheek_raiser': 0.1},
                  post=[sculpt(([0.042, 0.262, 0.10], [0.02, 0.018, 0.03], [0.002, 0.0005, 0.0025]))],
                  grade=dict(sat=1.1, gain=0.9, mul=(1.02, 0.99, 0.96)), tuck=0.7, flush=1.5, freckles=0.6, iris='#52646a', iris2='#76603c', scalp=('#6e5c44', 0.8),
                  hair=('bob', dict(end=0.175, part=0.028, n=90, loose=400), '#8f7c60'), hairx=dict(root='#62543f', tip='#a89474'),
                  wear={'susan': suit('#6c6870', '#3d3b41', '#9484a8', style=2, loose=0.35, seed=3), 'susanS': eva('#8a78a0')}),
    'bates': dict(sex='f', age=42, height=1.74, photo='bates',
                  body={**macro(0.15, weight=0.45, muscle=1.0, age=0.25), 'torso/measure-shoulder-dist-incr': 1.0, 'neck/measure-neck-circ-incr': 0.8, 'torso/torso-vshape-incr': 0.6},
                  adj=dict(jaw=0.5, chinw=0.5, cheekb=1.0, cheek=-1.0, neckw=1.0, length=0.6, dblchin=-0.8), bald=True, scalp=('#7a5444', 0.4), keepscalp=0.6, neckr=0.075,
                  iris='#6e6a48', iris2='#80602e', lashc='#4a2a1c', lash=0.9,
                  wear={'bates': suit('#48494b', '#2a2b2d', '#b8702e', style=1, loose=0.15, seed=4), 'batesS': eva('#b06a30', armour=1)}),
    'ike': dict(sex='m', age=45, height=1.86, photo='ike', eth={'me': 0.6, 'wh': 0.4},
                body={**macro(1, weight=-0.7, age=0.35, race=(0.8, 0.1, 0.1)), 'arms/measure-lowerarm-length-incr': 0.5, 'legs/lowerlegs-height-incr': 0.4},
                grade=dict(sat=1.15, gain=0.84, mul=(1.03, 0.98, 0.92)), adj=dict(noseout=1.4, nosel=1.2, nosew=0.6, hump=1.4, forehead=1.0, cheek=-1.0, width=-0.8, length=1.3, chin=0.6, dblchin=-1.0, browout=0.8, browh=0.6, ears=0.3, mouthw=0.5),
                rest={'lip_corner_puller_l': 0.18, 'outer_brow_raiser_r': 0.3, 'inner_brow_raiser': 0.1}, uneven=2.0, tuck=0.2, stubble=0.9, lines=0.8, relief=1.3, iris='#5a3c24', iris2='#7a5630', scalp=('#3a2e26', 0.9), recede=0.008,
                hair=('short', dict(seed=5, L=0.065, side=0.03, vol=0.017, svol=0.006, mess=0.35, sweep=0.4, recede=0.008, lift=0.006, curl=0.15), '#2e2621'), hairx=dict(root='#241e1a', tip='#3a302a'),
                wear={'ike': suit('#666c60', '#383b36', '#6c9462', style=0, loose=0.8, seed=5, glove='#3d4a52', glove_paint=glove, extra=[gear('glove_lights'), gear('implant', '#60ff90', 1)]),
                      'ikeS': eva('#5a8460')}),
    'sarasti': dict(sex='m', age=40, height=2.02, photo='sarasti', hscale=1.04, body={**macro(1, weight=-1.0, muscle=0.5), **LONG},
                    adj=dict(jaw=1.2, chinw=0.8, chinout=1.5, chin=0.8, cheek=-1.5, cheekb=1.0, browout=1.0, mouthw=0.8, lips=-0.8, lipout=0.8),
                    post=[sculpt(([0.0, 0.215, 0.12], [0.05, 0.035, 0.05], [0, -0.004, 0.008]), ([0.055, 0.225, 0.05], [0.02, 0.025, 0.03], [0.006, -0.004, 0]))],
                    fangs=1.0, grade=dict(sat=0.6, gain=0.95, mul=(1.0, 1.0, 1.03)), stubble=0.0, paint=[hollow(0.8)], eyes=(0.36, -0.38), eyefit=1.0, flush=0.0, mottle=0.5,
                    iris='#b8a080', iris2='#c06040', shine=1.0, lashc='#8a847c', lash=0.7, scalp=('#8c8a88', 0.9), feather=0.014,
                    hair=('crop', dict(seed=7, vol=0.003), '#b4b4b6'), hairx=dict(root='#b4b4b6', tip='#b4b4b6', vary=0.3), meta=dict(still=True),
                    wear={'sarasti': suit('#2c2c30', '#1a1a1d', '#7a1c1c', extra=[gear('visor')], **SAR), 'sarastiB': suit('#2c2c30', '#1a1a1d', '#7a1c1c', **SAR)}),
    'robert': dict(sex='m', age=46, height=1.82, photo='robert', body=macro(1, weight=-0.6, age=0.4), expr_k=0.1,
                   adj=dict(cheek=-1.6, jaw=1.2, chinw=1.2, chinout=0.8, lips=-0.8, width=-0.2, length=0.2, cheekb=1.2, dblchin=-1.0, nosew=-0.6, browh=-0.5, browout=0.6),
                   post=[sculpt(([0.056, 0.222, 0.05], [0.018, 0.02, 0.03], [0.004, -0.003, 0]), ([0.045, 0.25, 0.095], [0.015, 0.018, 0.03], [-0.0015, 0, -0.002]))],
                   grade=dict(sat=1.0, gain=0.92), iris='#5c666c', iris2='#706858', rough=0.46, relief=0.6, stubble=0.0, lines=0.1, uneven=0.4, scalp=('#3a3029', 0.9), meta=dict(wrinkles=0.2),
                   hair=('short', dict(seed=9, L=0.06, side=0.022, vol=0.011, svol=0.003, mess=0.04, part=0.032, back=0.6, quiff=0.004), '#3a2f28'), hairx=dict(root='#2c241f', tip='#46392f'),
                   wear={'robert': suit('#736b60', '#3d3934', '#b8944e', style=1, loose=0.3, seed=6, extra=[gear('cigarette'), gear('implant', '#ffb050', -1)]), 'robertS': eva('#b08e48')}),
    'chelsea': dict(sex='f', age=32, height=1.76, photo='chelsea', eth={'bl': 0.45, 'wh': 0.35, 'as': 0.2},
                    body={**macro(0, weight=-0.1, age=0.05, race=(0.35, 0.25, 0.4), ideal=0.5, cup=-0.6), 'legs/lowerlegs-height-incr': 0.5},
                    adj=dict(cheekb=0.6, cheek=0.6, length=-0.4, lips=0.6, corner=0.6, dblchin=-0.6, tilt=0.4), rest={'lip_corner_puller': 0.16, 'cheek_raiser': 0.08},
                    grade=dict(sat=1.05, gain=0.95, mul=(1.02, 1.0, 0.97)), flush=0.8, rough=0.5, lines=0.15, iris='#3e2616', iris2='#5a3a1e', lash=1.25, lashc='#120c0a',
                    scalp=('#1e1612', 0.9), low=0.004, mark='#20e080',
                    hair=('cloud', dict(seed=3, R=0.075, low=0.004), '#1e1816'), hairx=dict(root='#16110f', tip='#2a201c', vary=0.6),
                    wear={'chelsea': civil('wrap_top')}),
    'pag': dict(sex='m', age=38, height=1.76, tier='lead', photo='pag', body=macro(1, weight=0.75, muscle=-0.3, age=0.25),
                adj=dict(cheek=1.2, width=0.6, length=-0.4, jowl=0.6, nosew=0.5, dblchin=0.4, corner=0.3), rest={'lip_corner_puller_l': 0.12, 'lip_corner_puller_r': 0.06},
                uneven=1.6, calm=0.1, freckles=1.3, mottle=1.6, flush=1.3, stubble=0.8, relief=1.3, paint=[marks(1.0)], iris='#5a4030', iris2='#6e5034',
                scalp=('#3e2e24', 0.9), recede=0.006,
                hair=('short', dict(seed=12, L=0.05, side=0.024, vol=0.012, svol=0.005, mess=0.22, sweep=-0.4, recede=0.006, strands=2600), '#4a3628'), hairx=dict(root='#382a20', tip='#5a4432'),
                wear={'pag': civil('outfit', 'male_casualsuit05', '#5a5e40', 'shoes03', regions=[region('LEGS', '#55575a'), region('WARM', '#77746a')], shoe_col='#2e2a26', extra=[specs], contrast=0.6, folds=1.0)}),
    'jim': dict(sex='m', age=62, height=1.82, tier='lead', photo='jim', expr_k=0.6,
                body={**macro(1, weight=0.4, muscle=0.7, age=0.6), 'torso/measure-shoulder-dist-incr': 0.4},
                adj=dict(jaw=1.0, chinw=1.0, chinout=0.8, browh=-0.4, corner=-0.4), calm=0.0, lines=1.2, relief=1.2, stubble=0.15, mottle=1.3,
                iris='#62686a', iris2='#6e6a60', lashc='#5a5650', lash=0.75, scalp=('#6a6866', 0.95), recede=0.012,
                hair=('short', dict(seed=14, L=0.036, side=0.016, vol=0.007, svol=0.003, mess=0.05, sweep=0.2, back=1.0, recede=0.012, lift=0.002, strands=3600), '#767472'),
                hairx=dict(root='#6a6866', tip='#84827e', vary=0.7),
                wear={'jim': civil('outfit', 'toigo_male_suit_3', '#2c2e33', 'shoes04', regions=[region('LIGHT', '#b8bcc0'), region('WARM', '#1e2026')], contrast=0.7)}),
    'helen': dict(sex='f', age=40, height=1.68, tier='lead', photo='helen', body=macro(0, weight=0.0, age=0.2, ideal=0.4),
                  adj=dict(cheekb=1.2, cheek=-0.6, lips=-0.8, chinw=-0.6, jaw=-0.4, length=0.4, dblchin=-0.8, corner=-0.3),
                  post=[sculpt(([0.05, 0.278, 0.095], [0.016, 0.012, 0.03], [0.002, 0.0015, 0.002]))],
                  calm=0.6, uneven=0.4, tuck=0.8, lines=0.2, relief=0.6, mottle=0.5, rough=0.48, grade=dict(sat=1.0, gain=0.92), iris='#5a6450', iris2='#6e5a38', lashc='#2a1a12',
                  scalp=('#4a2e20', 0.85),
                  hair=('bob', dict(seed=6, end=0.20, part=-0.02, vol=0.016, n=80, curl=0.014, wave=0.003, neat=0.7, loose=300, fill=0.8), '#523628'), hairx=dict(root='#3c281e', tip='#604232', vary=0.8),
                  wear={'helen': civil('outfit', 'toigo_female_suit_2', '#6a747e', 'shoes04', regions=[region('LIGHT', '#d0d4d8'), region('WARM', '#8a96a4')], contrast=0.7, folds=0.3)}),
    'helenbed': dict(person='helen', sex='f', age=60, height=1.68, photo='helen', body=macro(0, weight=-0.8, muscle=-0.5, age=1.0),
                     adj=dict(cheekb=1.2, cheek=-2.0, lips=-1.2, chinw=-0.6, jaw=-0.6, length=0.5, dblchin=-1.0, corner=-0.6, neckw=-1.0),
                     post=[sculpt(([0.045, 0.25, 0.095], [0.018, 0.02, 0.03], [-0.003, 0, -0.004]))],
                     calm=0.0, lines=1.8, relief=1.6, mottle=1.8, flush=0.2, grade=dict(sat=0.6, gain=0.95, mul=(1.0, 1.0, 1.02)), paint=[hollow(1.0)], rough=0.6,
                     wear={'helenbed': civil('gown', tex=1024)}),
}
