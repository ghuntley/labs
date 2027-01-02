"""Who each person is: age, build, face, hair and the clothes they wear in each part of the story.
build.py turns this into assets and writes ../cast.json."""
import json, os, re
from geo import HERE

HEIGHT = json.loads(re.search(r'BASE_BODIES = (\{.*?\})', open(os.path.join(HERE, '../../../../games/the-dark-forest/js/manifest.js')).read()).group(1))
HEIGHT['mozi2'] = 1.78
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


person('luoji', 32, 'm', 'm_lean', 'Lean oval face, relaxed ironic eyes, the careless charm of a young lecturer.', 'loose', BLACK,
       [W('shoes', 'leather:#2a1e18', 'rubber:#151210'), W('trousers', 'wool:#2c2e34'), W('shirt_in', 'shirt:#a9b3bd'), W('blazer', 'tweed:#5a4232', 'tweed:#5a4232', 'plastic:#1c1a18')],
       rest={'smileL': 0.12}, aged=0.15)
