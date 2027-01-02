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
person('luoji2', 45, 'm', 'm_lean', 'The same man years on: gaunt, hollow-cheeked, bloodshot, with an unkempt beard and wild hair.', 'shag', '#1e1a17',
       [boots('#2a2420'), legs('#34322f', 'canvas', 'worn_pants'), W('rags', 'knit:#5a544a'), W('ragcoat', 'coat:#4a4640', 'canvas:#5c5246', 'plastic:#2a2622')],
       build='gaunt', beard='b_full', bc='#2e2722', skin={'beard': 1.0}, stubble=0.6, carry=1, grime=0.2, aged=0.7, rest={'browIn': 0.15, 'lid': 0.08},
       shape={'like': 'luoji', 'keep': 0.4, 'edit': {'gaunt': 1.0}}, skinp={'red': 0.5, 'rough': 0.05})


def fshoes(c='#1c1a1a', g='f_flats'): return W(g, f'leather:{c}', 'rubber:#141414')
def flegs(c, f='wool', g='f_trousers'): return W(g, f'{f}:{c}')
def ftop(c, g='f_blouse_in', f='shirt'): return W(g, f'{f}:{c}', 'plastic:#dddddd')
def fjack(c, g='f_suit', f='suit', cuff='#d8d4cc', b='plastic:#1a1a1a'): return W(g, f'{f}:{c}', f'{f}:{c}', b, f'shirt:{cuff}')


person('say', 57, 'f', 'f', 'UN Secretary-General: a small, poised Filipina stateswoman with warm brown skin and composed eyes.', 'bun', '#2a221e',
       [fshoes('#2a1c1c'), W('f_skirt', 'suit:#4a2c36'), ftop('#d6cfc2', 'f_knit_in', 'silk'), fjack('#5a3440', cuff='#d6cfc2', b='gold'), W('earrings', 'gloss:#e8e0d0')],
       build='small, upright', rest={'smile': 0.08}, express=0.85)
person('dongfang', 28, 'f', 'f_lean', 'Young starship captain: elegant oval face, fair skin, bright lively eyes, thick black hair.', 'bob', BLACK,
       fleet('f_fleet'), build='slim, athletic', rest={'smile': 0.1}, shape={'ears': 0.8})
YAN = [fshoes('#2a2624'), flegs('#d8d6d0', 'cotton'), ftop('#e0ded8'), fjack('#262a34', 'f_jacket', 'wool', '#e0ded8')]
person('yan', 28, 'f', 'f_lean', 'An art graduate in her late twenties: soft oval face, clear dark eyes, long black hair, gentle manner.', 'long', '#17120f',
       YAN, build='slender', rest={'smile': 0.14, 'browIn': 0.08}, shape={'ears': 0.8},
       costumes={'dream': [fshoes('#5a4a40', 'f_boots'), flegs('#8a8478'), ftop('#c8b89c', 'f_knit_in', 'knit'), W('f_coat', 'coat:#dcdad4', 'coat:#dcdad4', 'plastic:#b8b0a0'), W('f_scarf', 'knit:#a01c1c')],
                 'fireside': [fshoes('#5a4a40', 'f_boots'), flegs('#6a645c', 'wool'), W('f_turtle', 'knit:#c4b49a', 'rib:#b8a88e')],
                 'snow': [fshoes('#3a302a', 'f_boots'), flegs('#cfcbc2', 'wool'), ftop('#3a4050', 'f_knit_in', 'knit'), W('f_coat', 'coat:#8a7a68', 'coat:#8a7a68', 'plastic:#3a302a')],
                 'end': [fshoes('#cfc8b8'), W('f_dress', 'linen:#e2e0da', 'silk:#d8d4cc')]},
       when={'dream': 'the imagined woman in the snow', 'fireside': 'by the fire in 6.4', 'snow': 'at the snowline, 9.4', 'end': 'chapter 32, the meadow'})
person('ye', 76, 'f', 'f_old', 'Frail retired astrophysicist in her seventies: thin lined face, white hair, serene eyes with old sorrow in them.', 'crop_f', '#a09e9a',
       [fshoes('#1e1c1c'), flegs('#34343a'), W('f_oldcoat', 'coat:#4c4e58', 'coat:#4c4e58', 'plastic:#22222a')],
       build='frail', rest={'lid': 0.08}, express=0.85, aged=0.2, hairp={'shine': 0.6}, shape={'edit': {'sag': 0.6}})
person('breaker', 42, 'm', 'm_lean', 'The Wallbreaker: skinny, pale, with heavy glasses, a bowler hat and a crumpled suit that hangs off him.', 'under_hat', '#2a2420',
       suit('#4e483e', '#4a3a3a', '#c8c4b8', 'suit_worn', 'wool', wear=0.5) + [W('bowler', 'coat:#232326', 'satin:#101012'), W('glasses_thick', 'gloss:#141210', 'thicklens')],
       build='skinny', rest={'browIn': 0.2, 'smile': 0.1}, aged=0.4, shape={'edit': {'gaunt': 0.8}})
person('hines', 52, 'm', 'm', 'Refined English scientist and former statesman: long patrician face, high forehead, blue-grey eyes.', 'statesman', '#6e6254',
       suit('#3a3e48', '#2c3e5a', '#d8dadc', f='stripe'), rest={'smile': 0.06}, express=0.9)
