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
                      tier=kw.pop('tier', None) if 'tier' in kw else 0 if name in LEAD else 1 if name in SECOND else 3 if name in EXTRA else 2, costumes={'': list(wear), **kw.pop('costumes', {})}, **kw)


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
       rest={'smileL': 0.12}, aged=0.15,
       costumes={'early': [shoes('#2a1e18'), legs('#3a3c44', 'cotton', 'slacks'), W('shirt', 'shirt:#7c8694', 'plastic:#dddddd')],
                 'ward': [W('slippers', 'cotton:#8a98a4'), legs('#9aaab6', 'cotton'), W('pyjama', 'cotton:#b8c6d0:#a4b4c2', 'plastic:#dddddd')],
                 'future': [boots('#2e3036'), W('future', 'tech:#4a4e58:#3a3e48', 'tech:#3a3e48', 'tech:#3a3e48')]},
       over={'future': {'aged': 0.05}, 'ward': {'aged': 0.0}},
       when={'early': 'before he is given the brown jacket (chapters 1-5)', 'ward': 'waking from hibernation, chapter 18', 'future': 'self-fitting clothes with the displays off, from chapter 19'})
person('shi', 47, 'm', 'm_bulk', 'Burly Beijing detective: broad square face, heavy brows, watchful eyes behind an easy grin, a heavy smoker.', 'crew', '#1a1614',
       [boots('#2a201a'), legs('#34363c', 'canvas', 'slacks'), W('tee_in', 'jersey:#5c5a52'), W('leather', 'hide:#3a2a20', 'hide:#3a2a20', 'gunmetal:#6a6660')],
       build='burly', rest={'smile': 0.12, 'smileL': 0.1}, aged=0.3, stubble=0.35, carry=1, shape={'edit': {'jaw': 0.6, 'neck': 0.6}}, express=1.15)
person('beihai', 38, 'm', 'm_fit', 'Naval political officer: long composed face, high cheekbones, calm unreadable eyes.', 'officer', BLACK,
       force(), build='upright, athletic', rest={'press': 0.1}, express=0.75,
       costumes={'navy': [shoes('#121214'), legs('#1c2230', 'suit'), W('tie_in', 'shirt:#dcdcd8', 'plastic:#cccccc', 'silk:#15171c'), W('navy', 'suit:#1c2230', 'wool:#14161c', 'gold', 'shirt:#dcdcd8', 'wool:#8a2a2a')],
                 'fleet': fleet('fleet_hi')},
       when={'navy': 'before the Space Force is founded (chapter 3)', 'usual': 'Space Force, chapters 5-17', 'fleet': 'Asian Fleet, from chapter 20'})
person('chang', 58, 'm', 'm', 'Seasoned general: broad square face, strong jaw, deep-set steady eyes, weathered skin.', 'grey_crop', '#45423f',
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
person('hines', 52, 'm', 'm', 'Refined English scientist and former statesman: long patrician face, high forehead, blue-grey eyes.', 'statesman', '#5e5246',
       suit('#3a3e48', '#2c3e5a', '#d8dadc', f='stripe'), rest={'smile': 0.06}, express=0.9)


# ------------------------------------------------------------------ the second rank
def specs(g='glasses', c='plastic:#1c1814', l='lens'): return W(g, c, l)
def knit(c, g='sweater', f='knit'): return W(g, f'{f}:{c}', f'rib:{c}')
def casual(c, g='bomber', f='cotton', trim=None): return W(g, f'{f}:{c}', f'rib:{trim or c}', 'gunmetal')
def coat(c, g='overcoat', f='coat', b='plastic:#1a1a1a'): return W(g, f'{f}:{c}', f'{f}:{c}', b, 'shirt:#cccccc')
def top_(c, g='shirt', f='shirt'): return W(g, f'{f}:{c}', 'plastic:#cccccc', 'silk:#333333')
def future(c, c2, g='future', lamp='#80c8ff'): return [boots('#3a3c44', 'f_boots' if g.startswith('f_') else 'boots'), W(g, f'tech:{c}:{c2}', f'tech:{c2}', f'lamp:{lamp}')]
def lit(c, c2, g='future', lamp='#80c8ff'): return [boots('#3a3c44', 'f_boots' if g.startswith('f_') else 'boots'), W(g, f'screen:{c}:{c2}', f'tech:{c2}', f'lamp:{lamp}')]
def navy(): return [shoes('#121214'), legs('#1c2230', 'suit'), W('tie_in', 'shirt:#dcdcd8', 'plastic:#cccccc', 'silk:#15171c'), W('navy', 'suit:#1c2230', 'wool:#14161c', 'gold', 'shirt:#dcdcd8', 'wool:#8a2a2a')]
def eva(g='eva', visor='visor'): return [W(g, 'nylon:#c4c8cc', 'shell:#d4d6d8', 'shell:$trim', 'rubber:#4a4e56', 'lamp:$lamp', 'metal:#8a8e94'), W('helmet', 'shell:#d4d6d8', 'rubber:#5a5e66', visor, 'lamp:$lamp', 'rubber:#2a2c30', 'shell:$trim')]


person('evans', 55, 'm', 'm_lean', 'Ascetic, fanatical heir: gaunt aristocratic face, intense pale eyes, sun-weathered skin.', 'thin', '#6a6058',
       [boots('#1c1a1a'), legs('#2a2c30'), W('knit_in', 'knit:#3a3c40'), coat('#2e3238')], rest={'browDown': 0.15}, stubble=0.25, carry=1, express=0.85)
person('allen', 45, 'm', 'm_lean', 'Careful research physicist with a narrow face, earnest hazel eyes and light freckles.', 'parted', '#4e3a2a',
       [shoes('#3a2a20'), legs('#4a4a50', 'cotton'), top_('#8aa0b8', 'shirt_in'), W('labcoat', 'cotton:#d8dadc', 'plastic:#2a4a8a', 'plastic:#cccccc')],
       costumes={'field': [boots('#4a3a2a'), legs('#5a5444', 'canvas', 'slacks'), top_('#a8b4bc'), casual('#6a6450', 'jacket_open', 'canvas')]}, when={'field': 'in the desert, 8.5'})
person('hines2', 64, 'm', 'm_old', 'Hines broken by the years: ashen, hollow-cheeked, haunted eyes, grey stubble.', 'unkempt', '#6c6a66',
       [shoes('#2a2420'), legs('#3a3632', 'wool'), top_('#9a968c', 'shirt_in'), W('suit_worn', 'wool:#4e4840', 'wool:#4e4840', 'plastic:#222222', 'shirt:#9a968c')],
       build='gaunt', aged=0.6, stubble=0.4, carry=1, bc='#6a6864', rest={'browIn': 0.2, 'frown': 0.1}, shape={'like': 'hines', 'keep': 0.4, 'edit': {'gaunt': 0.8}}, express=0.85)
person('xiaoming', 26, 'm', 'm', 'Slick young hustler with a roundish face and quick lively eyes.', 'quiff', BLACK,
       [W('sneakers', 'canvas:#b8b4ac', 'rubber:#dddddd'), legs('#34405a', 'denim', 'jeans'), W('knit_in', 'jersey:#c8c4bc'), casual('#7a5a30', 'jacket_open', 'suede')], rest={'smile': 0.2}, express=1.15)
person('wu', 38, 'm', 'm', 'Earnest naval captain troubled by doubt: open rounded face, worried eyes.', 'neat', BLACK, force(), rest={'browIn': 0.18},
       costumes={'navy': navy(), 'civil': [shoes(), legs('#3a3a40'), top_('#b8bcc0', 'shirt_in'), W('suit', 'wool:#4a4c52', 'wool:#4a4c52', 'plastic:#222222', 'shirt:#b8bcc0')]},
       when={'navy': 'chapter 3', 'civil': 'chapter 16, out of the service'})
person('keiko', 43, 'f', 'f_lean', 'Poised, reserved Japanese neuroscientist with a fine-boned oval face.', 'bun_hi', BLACK,
       [fshoes(), flegs('#44484e', 'suit'), ftop('#c8c8c4'), fjack('#4a5058', cuff='#c8c8c4')], express=0.8,
       costumes={'kimono': [fshoes('#2a2420'), W('f_robe', 'silk:#3a4058:#8a90a8', 'silk:#d8d4cc', 'satin:#8a6a48', 'silk:#e0dcd4')]}, when={'kimono': 'at home in the bamboo grove, 8.3'})
person('kent', 55, 'm', 'm_lean', 'Immaculate diplomatic liaison: lean angular face, thin lips, cool grey eyes.', 'slick', '#5a5048',
       suit('#26282e', '#6a6e78', '#e0e0e0', f='stripe'), express=0.7, rest={'press': 0.1})
person('diaz', 52, 'm', 'm_bulk', 'Stocky Venezuelan leader: dark brown skin, broad strong face, heavy jaw, stubborn eyes.', 'crop', '#1e1a18',
       [boots('#1e1a16'), legs('#4a4a36', 'canvas', 'cargo'), W('field', 'canvas:#55553a', 'canvas:#55553a', 'gunmetal')], build='short, stocky', stubble=0.4, carry=1,
       rest={'browDown': 0.2}, shape={'edit': {'jaw': 0.6, 'neck': 0.5}},
       costumes={'formal': suit('#2e3034', '#6a1e1e', '#d4d4d0')}, when={'formal': 'at the United Nations, 7.1'})
person('commander', 36, 'm', 'm_fit', 'Youthful but authoritative fleet commander with clean, assured features.', 'officer', BLACK, fleet('fleet_hi'), express=0.9)
person('emperor', 50, 'm', 'm_bulk', 'Stern ancient emperor: broad powerful face, heavy brow, imperious eyes, trimmed beard.', 'under_hat', BLACK,
       [W('slippers', 'satin:#141418'), W('imperial', 'satin:#1a1a20:#4a3c22', 'satin:#7a1c18', 'satin:#6a1a16', 'silk:#c8b898'), W('mian', 'satin:#121216', 'satin:#8a1c18', 'gold', 'gloss:#c8d8c8')],
       beard='b_sage', bc='#1a1614', skin={'beard': 0.8}, rest={'browDown': 0.25}, express=0.9)
person('guo', 28, 'm', 'm', 'Polite young police officer of the future with soft, earnest features.', 'neat', BLACK,
       [boots('#1a1c24'), W('police', 'tech:#2a4478:#1a2a4a', 'tech:#1a2a4a', 'metal', 'lamp:#60a0ff')], rest={'smile': 0.1, 'browIn': 0.08})
person('miao', 55, 'm', 'm_heavy', 'Heavyset coal-mine owner: fleshy ruddy face, double chin, small shrewd eyes.', 'thin', '#221c18',
       [shoes('#2a1a14'), legs('#2a2a2e', 'wool', 'slacks'), top_('#c8bca8'), W('jacket_open', 'hide:#5a2a20', 'hide:#5a2a20', 'gold')], build='heavy', rest={'smile': 0.15},
       shape={'edit': {'full': 1.0, 'neck': 1.0, 'jaw': 0.5}}, express=1.1)
person('ringier', 52, 'm', 'm', 'Enthusiastic astronomer: friendly roundish face, bushy brows, laugh lines.', 'messy', '#6e6256',
       [shoes('#4a3020'), legs('#5a5448', 'cotton', 'slacks'), top_('#a8b8c8'), W('cardigan', 'knit:#6a4636', 'rib:#5e3e30', 'plastic:#3a2a20'), specs('glasses_wire', 'metal:#8a8070')], rest={'smile': 0.2}, express=1.2)
person('xiong', 26, 'm', 'm', 'Friendly young fellow patient in the reawakening ward.', 'fringe', BLACK,
       [W('slippers', 'cotton:#8a98a4'), legs('#9aaab6', 'cotton'), W('pyjama', 'cotton:#b8c6d0:#9aabba', 'plastic:#dddddd')], rest={'smile': 0.18})
person('oldding', 83, 'm', 'm_old', 'Ding Yi at 83: deeply lined lean face, wispy white hair, the same wry eyes, an empty pipe.', 'wispy', '#a8a6a2',
       fleet() + [W('pipe', 'leather:#4a2a18', 'plastic:#151515')], beard='b_short', bc='#9a9894', rest={'smileL': 0.15}, shape={'like': 'ding', 'keep': 0.4, 'edit': {'sag': 0.7, 'gaunt': 0.5}}, hairp={'shine': 0.6})

# ------------------------------------------------------------------ the rest
person('ding', 42, 'm', 'm_lean', 'Witty, unconventional physicist with a lean angular face and amused eyes.', 'messy', BLACK,
       [shoes('#3a2c24'), legs('#4a4640', 'cotton', 'slacks'), top_('#6a7a8a', 'workshirt', 'cotton')], rest={'smileL': 0.2}, stubble=0.2, carry=1)
person('tyler', 58, 'm', 'm_lean', 'Tall, thin former defence secretary in square glasses.', 'statesman', '#8a8680', suit('#26304a', '#7a2a2a') + [specs('glasses_sq', 'gunmetal:#55585c')], build='tall, thin', express=0.8)
person('garanin', 67, 'm', 'm_heavy', 'Burly Russian diplomat with a full white beard and ruddy cheeks.', 'slick', '#a8a6a2', suit('#3a3430', '#5a2028', '#d8d8d4', 'double'), build='burly',
       beard='b_trim', bc='#9c9a96', skin={'beard': 1.0}, stubble=0.4, carry=1, shape={'edit': {'full': 0.8, 'neck': 0.8}})
person('xizi', 28, 'f', 'f_lean', 'Gentle, earnest science officer.', 'pony', BLACK, fleet('f_fleet'), rest={'smile': 0.08})
person('colonel', 43, 'm', 'm_fit', 'Practical European officer with a square jaw.', 'buzz', '#6a5038', fleet('fleet_hi'))
person('captain', 44, 'm', 'm_fit', 'Composed starship captain with a strong square face.', 'officer', DARK, fleet('fleet_hi'), express=0.85)
person('levine', 42, 'm', 'm_lean', 'Tense vice-captain with a narrow face and deep-set eyes.', 'parted', '#3a2c22', fleet(), rest={'browIn': 0.15})
person('lanxi', 42, 'm', 'm_lean', 'Thoughtful military psychologist with soft features.', 'neat', BLACK, fleet(), rest={'smile': 0.08})
person('zhang', 62, 'm', 'm', 'Retired Beijing factory worker with a plain, kind, weathered face.', 'grey_crop', '#6a6662',
       [shoes('#222222'), legs('#3a3c40', 'cotton'), casual('#4a5a6a', 'bomber', 'cotton', '#3a4654')], aged=0.3)
person('yang', 66, 'm', 'm_old', 'Retired schoolteacher, thin and pedantic.', 'thin', '#8a8884',
       [shoes(), legs('#4a4844'), top_('#c8c4b8', 'shirt_in'), knit('#7a7060', 'vsweater'), specs('glasses_wire', 'metal:#6a6050')])
person('father', 84, 'm', 'm_old', 'Frail old general on his deathbed, with lucid penetrating eyes.', 'wispy', '#a8a6a2',
       [W('slippers', 'cotton:#555a60'), legs('#8a96a4', 'cotton'), W('pyjama', 'cotton:#b4bec8:#8a98a8', 'plastic:#dddddd')], build='frail', shape={'edit': {'gaunt': 1.0, 'sag': 0.6}}, express=0.7, rest={'lid': 0.15})
person('date', 28, 'f', 'f_lean', 'Breezy, stylish young woman.', 'wavy', '#2e201a', [fshoes('#1a1a1a', 'f_boots'), flegs('#2a2a30', 'denim', 'f_slim'), knit('#7a3040', 'f_sweater')], rest={'smile': 0.15}, shape={'ears': 0.8})
person('assassin', 34, 'm', 'm_fit', 'Classically handsome man with an unsettling calm.', 'slick', '#2a2420',
       [shoes(), legs('#22242a', 'suit'), W('knit_in', 'knit:#1e1e22'), W('suit', 'suit:#2a2a2e', 'suit:#2a2a2e', 'plastic:#111111', 'knit:#1e1e22')], rest={'smile': 0.12}, express=0.7)
person('collector', 58, 'm', 'm', 'Hale, genial collector of meteorites.', 'crop', '#4a4644', [W('slippers', 'cotton:#1e1e20'), legs('#3a3a3a', 'cotton'), top_('#c8c0b0', 'shirt_in'), W('cardigan', 'knit:#3a4a5a', 'rib:#34424e', 'plastic:#222222')], rest={'smile': 0.2})
person('subject', 30, 'm', 'm_lean', 'Strained test subject with tired eyes and dishevelled hair.', 'unkempt', '#4a3a2c',
       [W('slippers', 'cotton:#777f88'), legs('#8a96a4', 'cotton'), W('pyjama', 'cotton:#a8b4c0:#a0acb8', 'plastic:#dddddd')], rest={'browIn': 0.25})
person('wen', 62, 'm', 'm_lean', 'Wandering ancient king, gaunt and filthy in tattered robes.', 'topknot', '#4a4642',
       [W('slippers', 'canvas:#3a322a'), W('robe_worn', 'canvas:#5a5048', 'canvas:#6a3a2a', 'canvas:#4a4036', 'linen:#8a8070')], beard='b_scrag', bc='#4a4642', skin={'beard': 0.8}, stubble=0.5, carry=1, grime=0.4, aged=0.9, rest={'browIn': 0.2})
person('newton', 48, 'm', 'm_heavy', 'Plump savant in an eighteenth-century wig and frock coat.', 'mane', '#8a8078',
       [shoes(), W('breeches', 'wool:#3a3430', 'cotton:#c8c4bc'), W('frock', 'velvet:#4a2a2a', 'satin:#8a7448', 'gold', 'linen:#dcd8d0')], shape={'ears': 0.8, 'edit': {'full': 0.8}})
person('mozi', 50, 'm', 'm_lean', 'Austere ancient philosopher in plain hemp.', 'topknot', '#2e2824',
       [W('slippers', 'canvas:#4a4034'), W('robe', 'linen:#6e604a', 'linen:#3e342a', 'canvas:#4a3e30', 'linen:#a89c84')], beard='b_goat', bc='#2e2824', skin={'beard': 0.8}, aged=0.3)
person('mozi2', 48, 'm', 'm', 'The Wallbreaker called Mozi: a calm, handsome psychiatrist.', 'slick', '#1e1a18', suit('#3c3a3a', '#3a4a44', '#d0ccc4'), rest={'smile': 0.1}, express=0.8)
person('aristotle', 60, 'm', 'm', 'Classical philosopher with curly grey hair and beard.', 'curly', '#84807c',
       [W('slippers', 'leather:#5a4030'), W('toga', 'linen:#c8bea8', 'linen:#a89c84', 'wool:#7a5a38')], beard='b_curl', bc='#8a8682', skin={'beard': 1.0}, stubble=0.6, carry=1)
person('nurse', 27, 'f', 'f', 'Kind, cheerful nurse of the reawakening centre.', 'bun_hi', BLACK,
       [fshoes('#c8ccd0', 'f_shoes'), flegs('#c4d0d4', 'tech', 'f_slim'), W('f_medic', 'screen:#d4dee2:#90c8c0', 'tech:#90c8c0', 'lamp:#90e0c0')], screen=[1, 0.35, 0.6], rest={'smile': 0.2})
person('jonathan', 42, 'm', 'm', 'Polished commissioner in a deliberately old-fashioned plain suit.', 'parted', '#7a6044', suit('#33363c', '#2a2e38'))
person('zyan', 45, 'm', 'm', 'Sun-tanned villager of a desert settlement.', 'crop', DARK, [boots('#4a3a2c'), legs('#4a4640', 'canvas', 'cargo'), top_('#7a6a54', 'workshirt', 'canvas')], aged=0.5, stubble=0.25, carry=1)
person('mayor', 52, 'm', 'm_lean', 'Exhausted, thin mayor of a hibernator district, still wearing glasses.', 'unkempt', '#5a5654',
       [shoes(), legs('#3a3836'), top_('#a8a49c', 'shirt_in'), W('suit_worn', 'wool:#4a4644', 'wool:#4a4644', 'plastic:#222222', 'shirt:#a8a49c'), specs()], aged=0.4, rest={'browIn': 0.2, 'lid': 0.1})
person('director', 52, 'f', 'f_full', 'Firm neighbourhood committee director.', 'shoulder', '#2e2a28',
       [fshoes('#2a2624', 'f_shoes'), flegs('#3a3a40'), ftop('#b8b0a4', 'f_knit_in', 'jersey'), W('f_cardigan', 'knit:#5a6a5a', 'rib:#526052', 'plastic:#333333')], rest={'browDown': 0.1}, shape={'ears': 0.8})
person('xia', 6, 'f', 'child', 'A small child with a bob and a fringe, plainly dressed.', 'kid', '#1a1512',
       [W('k_shoes', 'canvas:#8a4a44', 'rubber:#dddddd'), W('k_pants', 'cotton:#4a5470'), W('k_sweater', 'knit:#b8705e:#c8a890', 'rib:#a86454')], shape={'child': 1, 'ears': 0.6}, tone='#d8b49a', skinp={'pores': 0.15})

# ------------------------------------------------------------------ bystanders
person('officer1', 40, 'm', 'm_fit', 'Army officer.', 'crew', BLACK, force(), costumes={'army': [shoes(), legs('#3c4636', 'suit'), W('tie_in', 'shirt:#b8b49c', 'plastic:#cccccc', 'silk:#2a3024'), W('army', 'suit:#3c4636', 'wool:#6a5a2a', 'gold', 'shirt:#b8b49c', 'wool:#8a2a2a')], 'fleet': fleet()},
       when={'army': 'chapter 3', 'fleet': 'from chapter 18'})
person('officer2', 35, 'f', 'f', 'Air force officer.', 'bun', BLACK, [fshoes('#121214'), flegs('#232c3e', 'suit'), ftop('#c8ccd4'), W('f_uniform', 'suit:#232c3e', 'wool:#1a2030', 'metal:#d0d4d8', 'shirt:#c8ccd4', 'wool:#8a2a2a')],
       costumes={'air': [fshoes('#121214'), flegs('#3a4a64', 'suit'), ftop('#b8c4d4'), W('f_uniform', 'suit:#3a4a64', 'wool:#2a3448', 'gold', 'shirt:#b8c4d4', 'wool:#8a2a2a')], 'fleet': fleet('f_fleet')}, when={'air': 'chapter 3', 'fleet': 'from chapter 18'})
person('officer3', 32, 'm', 'm_fit', 'Fleet officer.', 'coils', BLACK, fleet())
person('crew', 30, 'm', 'm_fit', 'Young officer.', 'crop', BLACK, fleet(), costumes={'navy': navy(), 'force': force()}, when={'navy': 'chapter 3', 'force': 'chapters 5-17'})
person('delegate', 52, 'm', 'm', 'Sceptical diplomat.', 'coils', '#24201e', suit('#34303a', '#8a6a2a'))
person('civ1', 40, 'm', 'm', 'Passer-by.', 'crop', BLACK, [shoes('#2a2420'), legs('#3a3a3e', 'cotton', 'slacks'), casual('#5a5048', 'bomber')],
       costumes={'formal': suit('#2e3036', '#4a2a30'), 'future': lit('#3a4a6a', '#22283a'), 'village': [boots('#3a3028'), legs('#4a4640', 'canvas', 'cargo'), casual('#6a5e4c', 'padded', 'canvas')]},
       over={'future': {'screen': [2, 0.6]}}, when={'formal': 'assembly halls', 'future': 'the cities of the future', 'village': 'settlements after chapter 20'})
person('civ2', 36, 'f', 'f', 'Passer-by.', 'shoulder', BLACK, [fshoes('#2a2420', 'f_boots'), flegs('#3a3e48', 'denim', 'f_slim'), knit('#6a5a6a', 'f_sweater')],
       costumes={'formal': [fshoes(), W('f_skirt', 'suit:#2e3238'), ftop('#c8c8c8'), fjack('#2e3238')], 'future': lit('#5a3a5a', '#2a2030', 'f_future', '#ffa0c0'),
                 'village': [fshoes('#3a3028', 'f_boots'), flegs('#4a4640', 'canvas'), ftop('#8a8070', 'f_knit_in', 'knit'), W('f_cardigan', 'knit:#6a5a48', 'rib:#5e5040', 'plastic:#333333')]},
       over={'future': {'screen': [3, 0.6]}}, shape={'ears': 0.8}, when={'formal': 'assembly halls', 'future': 'the cities of the future', 'village': 'settlements after chapter 20'})
person('civ3', 50, 'm', 'm', 'Passer-by.', 'parted', '#5a4a3a', [W('sneakers', 'canvas:#444444'), legs('#34405a', 'denim', 'jeans'), W('knit_in', 'jersey:#888888'), casual('#4a5a50', 'jacket_open')],
       costumes={'formal': suit('#3a3c40', '#2a3a5a'), 'future': lit('#2a4a44', '#1a2a28', 'future2', '#80ffc0'), 'village': [boots('#3a3028'), legs('#44403a', 'canvas', 'slacks'), top_('#7a7060', 'workshirt', 'canvas')]},
       over={'future': {'screen': [4, 0.7]}}, when={'formal': 'assembly halls', 'future': 'the cities of the future', 'village': 'settlements after chapter 20'})

# ------------------------------------------------------------------ in pressure suits
for _n, _g in (('xizi', 'f_eva'), ('colonel', 'eva'), ('oldding', 'eva')):
    _p = CAST[_n]
    person(_n + '_s', _p['age'], 'f' if _p['fem'] else 'm', _p['form'], _p['look'] + ' In a light pressure suit.', None, _p['hc'], eva(_g) + [W('hood', 'jersey:#3a3e46')], same=_n, tier=1 if _n == 'oldding' else 2,
           **{k: _p[k] for k in ('rest',) if k in _p})
person('eva', 35, 'm', 'm', 'A figure in a sealed pressure suit.', None, BLACK, eva('eva', 'glass:#1a2030'), headless=1)

# Light eyes lose their colour in the portraits.
for _n, _c in dict(hines='#5a7088', hines2='#5a7088', evans='#6a88a8', tyler='#6a84a0', garanin='#5878a0', colonel='#5a7a9a', jonathan='#5a7a9a', kent='#6a7478',
                   breaker='#70787c', assassin='#6a7478', allen='#6a7048', ringier='#6a5a38', levine='#6a5a38').items():
    CAST[_n]['eyes'] = _c
