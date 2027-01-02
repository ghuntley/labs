"""Who each person is: age, build, face, hair and the clothes they wear in each part of the story.
build.py turns this into assets and writes ../cast.json."""
import json, os, re
from geo import HERE

HEIGHT = json.loads(re.search(r'BASE_BODIES = (\{.*?\})', open(os.path.join(HERE, '../../../../games/the-dark-forest/js/manifest.js')).read()).group(1))
HEIGHT['mozi2'] = HEIGHT['mozi']
LEAD = 'luoji shi beihai luoji2 say dongfang yan ye breaker hines chang'.split()
SECOND = 'evans allen hines2 xiaoming wu keiko kent diaz commander emperor guo miao ringier xiong oldding'.split()
EXTRA = 'civ1 civ2 civ3 crew officer1 officer2 officer3 delegate eva'.split()

BLACK, DARK, BROWN, GREY, WHITE, SALT = '#15110f', '#221a15', '#4a3526', '#8c8884', '#c9c7c2', '#4c4946'
CAST = {}


def W(g, *m, **kw):
    """A garment and the material of each of its slots: 'fabric:#colour[:#second]'."""
    return dict(g=g, m=list(m), **kw)


def person(name, age, sex, form, look, hair=None, hc=BLACK, wear=(), **kw):
    """look: a sentence on appearance. hair: style. wear: the usual costume; costumes={name: [...]} for others."""
    CAST[name] = dict(name=name, age=age, fem=sex == 'f', form=form, look=look, hair=hair, hc=hc, height=HEIGHT[name],
                      tier=0 if name in LEAD else 1 if name in SECOND else 3 if name in EXTRA else 2, costumes={'': list(wear), **kw.pop('costumes', {})}, **kw)


# ------------------------------------------------------------------ outfits
def shoes(c='#1e1a18', g='shoes'): return W(g, f'leather:{c}', 'rubber:#141210')
def boots(c='#1c1a1a', g='boots'): return W(g, f'leather:{c}', 'rubber:#121212')
def legs(c, f='wool', g='trousers'): return W(g, f'{f}:{c}', 'leather:#1e1814', 'metal:#a09a90')
def suit(c, tie='#5a1e24', shirt='#d8d8d4', g='suit', f='suit', **kw):
    return [shoes(), legs(c, f), W('tie_in', f'shirt:{shirt}', 'plastic:#cccccc', f'silk:{tie}'), W(g, f'{f}:{c}', f'{f}:{c}', 'plastic:#18181a', f'shirt:{shirt}', **kw)]
def fleet(g='fleet'): return [boots('#1a1c20', 'f_boots' if g.startswith('f_') else 'boots'), W(g, 'tech:$dye:#1c2028', 'tech:#1e2229', 'tech:$trim', 'lamp:$lamp', 'metal:#c8ccd0')]
def force(g='spaceforce', c='#232c3e', b='#1a2030'): return [shoes('#121214'), legs(c, 'suit'), W(g, f'suit:{c}', f'wool:{b}', 'metal:#d0d4d8')]


# ------------------------------------------------------------------ the leads
person('luoji', 32, 'm', 'm_lean', 'Lean oval face, relaxed ironic eyes, the careless charm of a young lecturer.', 'loose', BLACK,
       [shoes('#2a1e18'), legs('#2c2e34'), W('shirt_in', 'shirt:#a9b3bd', 'plastic:#dddddd'), W('blazer', 'tweed:#5a4232', 'tweed:#5a4232', 'plastic:#1c1a18', 'shirt:#a9b3bd')],
       rest={'smileL': 0.12}, aged=0.15)
person('shi', 47, 'm', 'm_bulk', 'Burly Beijing detective: broad square face, heavy brows, watchful eyes behind an easy grin, a heavy smoker.', 'crew', '#1a1614',
       [boots('#2a201a'), legs('#34363c', 'canvas', 'slacks'), W('tee_in', 'jersey:#5c5a52'), W('leather', 'hide:#3a2a20', 'hide:#3a2a20', 'gunmetal:#6a6660')],
       build='burly', rest={'smile': 0.12, 'smileL': 0.1}, aged=0.3, stubble=0.35, carry=1, shape={'edit': {'jaw': 0.6, 'neck': 0.6}}, express=1.15)
person('beihai', 38, 'm', 'm_fit', 'Naval political officer: long composed face, high cheekbones, calm unreadable eyes.', 'officer', BLACK,
       force(), build='upright, athletic', rest={'press': 0.1}, express=0.75,
       costumes={'navy': [shoes('#121214'), legs('#1c2230', 'suit'), W('tie_in', 'shirt:#dcdcd8', 'plastic:#cccccc', 'silk:#15171c'), W('navy', 'suit:#1c2230', 'wool:#14161c', 'gold', 'shirt:#dcdcd8', 'wool:#8a2a2a')],
                 'fleet': fleet('fleet_hi')},
       when={'navy': 'before the Space Force is founded (chapter 3)', 'usual': 'Space Force, chapters 5-17', 'fleet': 'Asian Fleet, from chapter 20'})
person('chang', 58, 'm', 'm', 'Seasoned general: broad square face, strong jaw, deep-set steady eyes, weathered skin.', 'grey_crop', '#4e4b48',
       force('general', '#262e3c', '#5a2024'), rest={'browDown': 0.12}, express=0.9, shape={'edit': {'jaw': 0.5}},
       costumes={'army': force('general', '#3c4636', '#8a6a2a')}, when={'army': 'chapter 3, before Space Force uniforms are issued'})
