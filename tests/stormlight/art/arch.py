"""Body archetypes shared by the character builder and the face shapes."""


def macro(sex, race, age='young', muscle=0.0, weight=0.0, old=0.0, child=0.0):
    s = {}; M_ = 'macrodetails/'
    mix = {age: 1 - old - child, 'old': old, 'child': child}
    for a, k in mix.items():
        if k <= 0: continue
        for r, w in zip(('caucasian', 'asian', 'african'), race):
            if w: s[f'{M_}{r}-{sex}-{a}'] = w * k
        mu = 'maxmuscle' if muscle > 0 else 'minmuscle'; wt = 'maxweight' if weight > 0 else 'minweight'
        if abs(muscle) > 0.01: s[f'{M_}universal-{sex}-{a}-{mu}-averageweight'] = abs(muscle) * k
        if abs(weight) > 0.01: s[f'{M_}universal-{sex}-{a}-averagemuscle-{wt}'] = abs(weight) * k
        if a != 'young': s[f'{M_}universal-{sex}-{a}-averagemuscle-averageweight'] = k * (1 - abs(muscle))
    return s


OPEN = {'eyes/*-eye-height2-incr': 0.3, 'eyes/*-eye-height1-incr': 0.2, 'eyes/*-eye-height3-incr': 0.2}
ARCH = {
    'm': (1.80, {**macro('male', (0.5, 0.5, 0), muscle=0.7), **OPEN, 'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 0.6,
                 'torso/torso-vshape-incr': 0.5, 'chin/chin-width-incr': 0.4, 'chin/chin-prominent-incr': 0.3, 'chin/chin-height-decr': 0.3,
                 'chin/chin-bones-incr': 0.5, 'cheek/*-cheek-bones-incr': 0.3, 'forehead/forehead-scale-vert-decr': 0.5, 'head/head-scale-horiz-incr': 0.25,
                 'eyes/*-eye-scale-incr': 0.3, 'stomach/stomach-tone-incr': 0.6}),
    'f': (1.68, {**macro('female', (0.6, 0.4, 0), muscle=0.3), 'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions': 0.7,
                 'breast/female-young-averagemuscle-averageweight-mincup-averagefirmness': 0.6, 'forehead/forehead-scale-vert-decr': 0.4,
                 'head/head-oval': 0.3, 'head/head-scale-horiz-incr': 0.2, 'chin/chin-height-decr': 0.3, 'cheek/*-cheek-volume-incr': 0.35, 'cheek/*-cheek-inner-incr': 0.3,
                 'nose/nose-scale-horiz-decr': 0.2, 'nose/nose-scale-vert-decr': 0.2, 'eyes/*-eye-scale-incr': 0.25, 'eyes/*-eye-bag-decr': 0.5,
                 'mouth/mouth-upperlip-volume-incr': 0.3, 'mouth/mouth-lowerlip-volume-incr': 0.3}),
    'c': (1.42, {**macro('female', (0.4, 0.3, 0.3), child=0.75), 'breast/female-young-averagemuscle-averageweight-mincup-averagefirmness': 1.0}),
}
