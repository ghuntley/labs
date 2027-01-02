"""Who is who: faces and what each person wears."""
from face import push

FACES, CAST = {}, {}


def D(*a):
    """D('Male_Adult_01', .6, 'Male_Adult_02', .4)"""
    if len(a) == 1: return [(a[0], 1.)]
    return [(a[i], a[i + 1]) for i in range(0, len(a), 2)]


def face(n, fr='m', donors=None, **kw): FACES[n] = dict(fr=fr, donors=donors or [], **kw)


def person(n, face_, wear, hair=None, **kw):
    """wear: 'garment:c0,c1,...' items separated by spaces; '-' keeps a default, colours by zone (6 and 7 are painted tints)."""
    fr = FACES[face_]['fr']; items = []
    for it in wear.split():
        g, _, cols = it.partition(':'); items.append([g if g[:2] in ('m_', 'f_', 'k_') else f'{fr}_{g}', cols.split(',') if cols else []])
    c = dict(face=face_, wear=items, **kw)
    if hair: st, col = hair.split(':'); c['hair'] = [f'{fr}_{st}', col]
    CAST[n] = c


HERO = dict(res=1024, nres=512, q=84)
BROWN, DARK, HAZEL, BLUE, GREY, GREEN = ({'iris': c} for c in ('#3e2818', '#2a1a10', '#463624', '#3e5468', '#565c5e', '#3c4234'))

# ------------------------------------------------------------------ principals
JOHN = 'chin-prominent=.3 chin-width=.1 cheek-bones=.4 cheek-volume=-.3 nose-hump=.2 nose-scale-vert=.15 eyebrows-trans-forward=.3 head-rectangular=.3 mouth-lowerlip-volume=.15 eye-bag=-.4'
face('john', donors=D('Male_Adult_08', .55, 'Male_Adult_01', .45), shape=JOHN, dk=.6,
     hairc='#1e1612', recede=.1, stubble=.25, bags=.2, ruddy=.15, sat=.9, brow='#2e221a', bi=9, bk=.85, bw=1.05, clear=.6, lash=.7, eye=HAZEL, **HERO)
EMMA = 'head-oval=.5 chin-width=-.4 chin-height=-.2 cheek-bones=.3 cheek-volume=.2 cheek-trans-up=.2 mouth-upperlip-volume=.3 mouth-lowerlip-volume=.3 mouth-cupidsbow=.4 nose-scale-horiz=-.3 nose-point=.2 nose-scale-vert=-.15 eye-scale=.3 ear-wing=-.5 eye-bag=-.5 eye-push1=.3 head-age=-.3'
face('emma', 'f', D('Female_Adult_05', .5, 'Female_Adult_17', .3, 'Business_Female_04', .2), shape=EMMA, dk=.5,
     hairc='#1e1510', lipstick='#7e1420', liner=.55, shadow='#5a4040', sk=.18, blush=.3, brow='#2e2018', bi=1, bw=.9, bk=.85, eye=GREEN, lash=1.1, ruddy=.1, clear=.8, **HERO)
face('bumstead', donors=D('Male_Adult_14', .5, 'Male_Adult_03', .5), macro=dict(old=.4), shape='head-rectangular=.5 chin-height=.3 chin-prominent=.3 nose-scale-vert=.4 nose-hump=.4 cheek-volume=-.3 eye-bag=.5 mouth-upperlip-volume=-.3',
     hairc='#7a756f', recede=.5, age=.6, bags=.45, stubble=.12, brow='#5e5852', bi=9, bk=.9, bw=1.15, clear=.5, eye=GREY, **HERO)
face('schreber', donors=D('Male_Adult_13', .5, 'Male_Adult_16', .5), macro=dict(old=.25, weight=-.5), shape='head-oval=.4 chin-width=-.3 chin-prominent=-.3 cheek-volume=-.5 nose-scale-vert=.3 nose-point-width=.3 eye-bag=.6 ear-wing=.3 forehead-scale-vert=.3',
     hairc='#8a7454', recede=.9, scalp=.85, age=.5, bags=.6, pallor=.2, stubble=.15, brow='#7a6648', bi=9, bk=.85, clear=.5, eye=BLUE, **HERO)

ALIEN = dict(alien=1, brow=False, liner=.5, lash=.5, dk=.5, eye=dict(iris='#6d7a80', pupil=.3, white='#a09c98', size=1.05), teeth=dict(col='#a8a294', gum='#4a3a40'))
GAUNT = 'head-fat=-1 cheek-volume=-1 cheek-inner=-.6 cheek-bones=1 forehead-temple=-.8 eye-push1=-.6 mouth-upperlip-volume=-.6 mouth-lowerlip-volume=-.6'
face('hand', donors=D('Business_Male_04', .7, 'Male_Adult_14', .3), shape=GAUNT.replace('cheek-bones=1', 'cheek-bones=.7') + ' head-invertedtriangular=.6 chin-height=.6 chin-width=-.5 chin-prominent=.6 chin-triangle=.6 nose-scale-vert=.6 nose-scale-horiz=-.5 nose-hump=.5 nose-point=-.4 eye-height2=-.2',
     sculpt=[push((.045, -.06, -.01), .022, -.006), push((.062, .015, -.03), .02, -.004)], age=.6, keep=.7, skull=.8, **{**HERO, **ALIEN})

MID = dict(res=768, nres=384, q=82)
LOW = dict(res=512, nres=256, q=78)


def like(n, base, **kw): FACES[n] = {**FACES[base], **kw}


def man(n, a, b, hair, seed, old=0., res=LOW, **kw):
    o = dict(donors=D(a, .6, b, .4), vary=seed, vk=.45, dk=.6, hairc='#' + hair, eye=[BROWN, HAZEL, BLUE, GREY, DARK][seed % 5], stubble=.15, lash=.7, **res)
    if old: o.update(macro=dict(old=old * .7), age=old, bags=.2 + old * .4)
    o.update(kw); face(n, 'm', **o)


def woman(n, a, b, hair, seed, old=0., res=LOW, **kw):
    o = dict(donors=D(a, .6, b, .4), vary=seed, vk=.3, dk=.5, hairc='#' + hair, eye=[BROWN, HAZEL, BLUE, GREEN, DARK][seed % 5], lipstick='#8a2a2c', lk=.7, liner=.45, blush=.25, lash=1.0, ruddy=.15, **res)
    if old: o.update(macro=dict(old=old * .7), age=old * .8, bags=.15 + old * .3)
    o.update(kw); face(n, 'f', **o)


def kid(n, girl, hair, seed, **kw):
    o = dict(donors=D('Female_Child_01' if girl else 'Male_Child_01'), vary=seed, vk=.25, dk=.6, hairc='#' + hair, eye=BROWN, ruddy=.2, blush=.2, pores=.4, liner=.1, lash=.8, **MID)
    if girl: o['macro'] = dict(sex=0)
    o.update(kw); face(n, 'k', **o)


def alien(n, a, b, shape, fr='m', res=MID, **kw):
    o = {**res, **ALIEN, 'shape': GAUNT + ' ' + shape, 'age': .5, 'sculpt': [push((.045, -.06, -.01), .022, -.005), push((.062, .015, -.03), .02, -.003)]}
    o.update(kw); face(n, fr, D(a, .6, b, .4), **o)


# ---- the principals in other years
face('johnny', 'k', D('Male_Child_01'), shape='chin-prominent=.2 cheek-bones=.2 nose-hump=.1 mouth-lowerlip-volume=.2', dk=.6, hairc='#241a14', eye=HAZEL, freckles=.4, ruddy=.25, pores=.4, **MID)
face('johnny2', donors=D('Male_Adult_16', .5, 'Male_Adult_08', .5), shape='chin-prominent=.1 cheek-bones=.2 cheek-volume=.2 nose-scale-vert=-.2 nose-hump=.1 head-age=-.8 mouth-lowerlip-volume=.2', dk=.5,
     hairc='#1e1612', eye=HAZEL, ruddy=.2, pores=.6, **MID)
like('emma2', 'emma', lipstick='#9a4a48', lk=.6, liner=.3, shadow=None, blush=.35, lash=.9, **MID)
like('emma3', 'emma', lipstick='#a04a44', lk=.7, liner=.4, sk=.12, blush=.4, hairc='#3a2418', lash=1.0, **MID)

# ---- Strangers
alien('book', 'Business_Male_07', 'Male_Adult_05', 'head-age=1 chin-jaw-drop=.6 nose-scale-vert=.7 nose-point=-.6 nose-hump=.6 eye-bag=1 ear-scale=.6 ear-lobe=.8 mouth-laugh-lines=.8 eyebrows-trans-forward=.6 forehead-scale-vert=.4',
      res=HERO, macro=dict(old=.8, weight=-.6), age=1.6, crease=1., veins=1., spots=0, chalk='#bdbcb2', sockets=1.15, skull=.5,
      sculpt=[push((.045, -.06, -.01), .024, -.007), push((.062, .015, -.03), .022, -.005), push((0, .09, -.12), .06, .008)])
alien('wall', 'Male_Adult_03', 'Business_Male_03', 'head-square=.8 head-fat=.6 chin-width=.8 chin-bones=.8 chin-prominent=.4 nose-scale-horiz=.4 nose-volume=.4 eyebrows-trans-forward=.8 cheek-volume=.5', age=.7)
alien('quick', 'Male_Adult_16', 'Male_Adult_20', 'head-oval=.6 chin-width=-.5 chin-triangle=.5 nose-scale-horiz=-.4 nose-point=.3 eye-scale=.3 ear-shape-pointed=.5', age=.2)
alien('sleep', 'Male_Child_01', 'Male_Child_01', 'head-fat=.5 cheek-volume=.6 eye-scale=.5 nose-scale-vert=-.4 nose-scale-depth=-.3 forehead-scale-vert=.5 chin-height=-.3', 'k', age=0, veins=.8, sockets=1.1, skull=.6,
      sculpt=[push((0, .08, -.1), .07, .01)], eye=dict(iris='#5a6468', pupil=.4, white='#a09c98', size=1.15))
alien('stranger', 'Male_Adult_14', 'Business_Male_06', 'head-rectangular=.5 nose-scale-vert=.3 chin-height=.3', res=LOW)
alien('stranger2', 'Medical_Male_03', 'Male_Adult_13', 'head-round=.5 head-fat=.7 cheek-volume=.7 nose-point-width=.5 chin-height=-.3', res=LOW, age=.8)
alien('stranger3', 'Male_Adult_02', 'Police_Male_06', 'head-diamond=.6 chin-height=.5 nose-hump=.5 head-scale-vert=.3', res=LOW, age=.4)

# ---- the people of the city
man('walenski', 'Police_Male_07', 'Male_Adult_13', '3a2c22', 11, .35, MID, shape='cheek-volume=-.5 nose-hump=.4 nose-volume=.3 eye-bag=.8 chin-width=.2', stubble=.9, beard=.35, bags=.8, ruddy=.5, bearded=1, eye=dict(iris='#3e5468', red=.6))
woman('kate', 'Female_Adult_15', 'Female_Adult_09', '4a3222', 12, .4, MID, lipstick='#8a4a44', lk=.4, liner=.2, bags=.5, shape='cheek-volume=-.2 nose-scale-vert=.2')
KARL = 'head-round=.7 head-fat=.8 cheek-volume=.6 nose-volume=.6 nose-point-width=.6 chin-width=.4 neck-double=.6 ear-scale=.3'
man('karl', 'Male_Adult_05', 'Business_Male_07', 'b8b4ac', 13, 1., MID, macro=dict(old=.85, weight=.7), shape=KARL + ' head-age=.6 eye-bag=.8', age=1.2, bags=.6, recede=1.2, baldtop=.6, scalp=.8,
    tash='walrus', beardc='#b0aca4', brow='#a8a49c', bi=12, bw=1.3, ruddy=.6, spots=.6, bearded=1, hairy=-1, eye=BLUE, stubble=.2)
man('karl2', 'Male_Adult_13', 'Business_Male_04', '6a4a30', 13, .3, MID, macro=dict(old=.2, weight=.5), shape=KARL, tash='brush', ruddy=.5, recede=.4, eye=BLUE)
woman('may', 'Female_Adult_13', 'Female_Adult_01', 'b89a60', 14, 0, MID, shape='head-round=.3 cheek-bones=.3 mouth-upperlip-volume=.3 mouth-lowerlip-volume=.4 nose-point=.3 chin-width=-.2',
      lipstick='#9a1c22', lk=.9, liner=.7, shadow='#4a3a48', sk=.35, brow='#6a5034', bi=2, eye=BLUE, blush=.35)
kid('girl', True, '8a6a40', 15, eye=BLUE, freckles=.5)
man('husselbeck', 'Male_Adult_11', 'Male_Adult_06', '5a3c26', 16, 0, MID, shape='head-round=.4 cheek-volume=.3 nose-point=.3 ear-wing=.4 chin-prominent=-.2', freckles=.5, ruddy=.4, stubble=0, eye=BLUE)
man('chief', 'Business_Male_07', 'Male_Adult_03', '6a665f', 17, .6, MID, macro=dict(old=.45, weight=.5), shape='head-square=.5 head-fat=.5 chin-width=.4 nose-volume=.4 eyebrows-trans-down=.4', tash='brush', recede=.7, ruddy=.5, eye=GREY)
man('clerk', 'Medical_Male_03', 'Male_Adult_14', '3a302a', 18, .45, MID, shape='head-oval=.3 nose-scale-vert=.4 nose-point-width=.3 cheek-volume=-.3 chin-prominent=-.3', tash='brush', recede=.8, baldtop=.3, bags=.5, eye=BROWN)
man('clerk2', 'Business_Male_01', 'Male_Adult_07', '1e1814', 19, .15, MID, shape='head-rectangular=.4 chin-height=.3 nose-scale-horiz=-.2', tash='pencil', stubble=0)
man('cop', 'Police_Male_06', 'Male_Adult_03', '4a3424', 20, .2, shape='head-square=.5 chin-width=.4 chin-cleft=.5')
man('cop2', 'Male_Adult_12', 'Male_Adult_12', '141010', 21, .15, macro=dict(race=(.1, 0, .9)), base='young_african_male', eye=DARK, ruddy=0, shape='chin-width=.3')
man('cabbie', 'Gardener_Male_01', 'Male_Adult_13', '4a4038', 22, .5, MID, macro=dict(old=.35, weight=.5), shape='head-fat=.6 nose-volume=.6 chin-width=.4', stubble=.5, ruddy=.7, bearded=1, tash='brush')
woman('waitress', 'Female_Adult_07', 'Female_Adult_02', '7a3a20', 23, 0, MID, shape='head-round=.3 nose-point=.4', freckles=.5, lipstick='#a02028')
man('jeremy', 'Business_Male_06', 'Male_Adult_20', '3e2c20', 24, .2, MID, shape='chin-prominent=-.2 nose-scale-vert=.2 cheek-volume=-.1', bags=.4, recede=.3)
woman('sylvia', 'Female_Adult_04', 'Medical_Female_02', '5a3a26', 25, .2, MID, shape='head-oval=.3 nose-scale-vert=.1', lipstick='#8a3a38', lk=.6)
kid('jane', True, '5a3a26', 26)
kid('matthew', False, '4a3020', 27, freckles=.6, shape='ear-wing=.5 nose-point=.4')
woman('mother', 'Female_Adult_02', 'Female_Adult_17', '3a261a', 28, .1, shape='head-oval=.4', eye=HAZEL)
man('father', 'Male_Adult_06', 'Male_Adult_08', '2a1e16', 29, .1, shape='chin-prominent=.3 cheek-bones=.3', eye=HAZEL, stubble=0)
woman('victim', 'Female_Adult_14', 'Female_Adult_08', '2a1c16', 30, pallor=.4, lipstick='#6a2024')
man('musician', 'Male_Adult_12', 'Male_Adult_12', '141010', 31, .3, macro=dict(race=(.15, 0, .85), old=.2), base='middleage_african_male', eye=DARK, ruddy=0, tash='thin', shape='head-oval=.4 cheek-bones=.4')
man('sweeper', 'Male_Adult_05', 'Gardener_Male_01', '8a8680', 32, .8, stubble=.6, bearded=1, hairy=-1, ruddy=.5, tash='walrus', shape='nose-volume=.5')
man('man', 'Business_Male_04', 'Male_Adult_01', '2e221a', 33, .25)
man('man2', 'Male_Adult_03', 'Police_Male_06', '4a3020', 34, .4, macro=dict(old=.3, weight=.4), shape='head-fat=.4', stubble=.4, tash='brush')
man('man3', 'Sports_Male_04', 'Business_Male_06', '1a1410', 35, .05, tash='pencil', stubble=0)
man('man4', 'Male_Adult_02', 'Medical_Male_01', '15110e', 36, .3, macro=dict(race=(.2, .8, 0), old=.2), base='middleage_asian_male', eye=DARK)
man('man5', 'Business_Male_07', 'Male_Adult_14', '9a968e', 37, .8, recede=.8, brow='#8a867e')
woman('woman', 'Female_Adult_08', 'Business_Female_04', '6a2e1a', 38)
woman('woman2', 'Female_Adult_09', 'Female_Adult_15', '3a2a20', 39, .5, lipstick='#7a3a3a', lk=.5)
woman('woman3', 'Female_Party_02', 'Female_Adult_05', '1a1210', 40, macro=dict(race=(.5, .5, 0)), eye=DARK)
woman('woman4', 'Medical_Female_03', 'Female_Adult_13', 'a88a58', 41, .1, brow='#6a5034', bi=3)
man('bather', 'Male_Adult_13', 'Business_Male_03', '5a4a3a', 42, .5, recede=1., baldtop=.5, macro=dict(old=.35, weight=.6), shape='head-fat=.6')
man('stray', 'Male_Adult_20', 'Male_Adult_07', '3a2a1e', 43, .1, stubble=.3, bags=.3)
woman('stray2', 'Female_Adult_01', 'Medical_Female_02', '4a2c1c', 44)


# ================================================================== who wears what
def shoes(c='15110f', sock='1e1c1c'): return f'shoes:{c},-,{sock}'
def pumps(c='1a1210', leg='8a6a58', kind='pumps'): return f'legs:{leg} {kind}:{c},1a1410,-,-,-,-,{leg}'
def tr(c, kind='trousers', belt='1a1410', t1='-', t2='-'): return f'{kind}:{c},-,{belt},6a6458,-,-,{t1},{t2}'


# ---- John
person('john', 'john', f'overcoat:3a332b,b4b0a4,4a2020,151210,2a2422,3e3e42,6a5a48 {tr("38383c")} {shoes()} hands', 'sidepart:241a15', hero=1)
person('john_wet', 'john', f'undershirt:b8b4a8 {tr("38383c")} feet', 'damp:1e1612', hero=1, wet=1)
person('john_shirt', 'john', f'shirt_rolled:b4b0a4 {tr("38383c")} {shoes()} forearms', 'rumpled:241a15', hero=1)
person('john_boy', 'johnny', f'shirt:c8c0a8,-,5a2a20,8a8070,-,-,4a6a8a {tr("4a4038", "shorts")} kneesocks:6a645a shoes:3a2618,-,6a645a arms', 'rumpled:2a1e16', hero=1)
person('john_teen', 'johnny2', f'jumper:4a2a28,c8c4b8,2a3040,-,-,-,6a5e48,8a8070 {tr("5a5448")} {shoes("3a2618")} hands', 'sidepart:241a15', hero=1, girth=-.4)

# ---- Emma
person('emma', 'emma', f'coat:5a1e22,c0b4a0,-,1a1210,2a1416 {pumps()} hands', 'fingerwave:2a1c16', hero=1)
person('emma_gown', 'emma', 'gown:6e0a14 pumps:3a0a10,1a0a0a,-,-,-,-,b08070 earrings:d8d0c0', 'fingerwave:2a1c16', hero=1)
person('emma_robe', 'emma2', 'robe:b8b0a4,8a8078,c8c0b4,-,-,-,a09890 barelegs flats:6a5a58,3a302e,-,-,-,-,b08a78 hands', 'fingerwave:2a1c16', hero=1)
person('emma_young', 'emma2', f'frock:3e5a6a,d8d0c0,2a1a14,-,-,-,d8c8a0,a04a40 {pumps("4a2a1c", "a07a64")} arms', 'fingerwave:2a1c16', hero=1)
person('anna', 'emma3', f'plaincoat:8a7a60,c8c0b0,-,3a2e24,5a5040 {pumps("4a3424", "a07a64")} hands fedora:6a5a48,3a2e24', 'fingerwave:3e281c', hero=1)

# ---- Bumstead
person('bumstead', 'bumstead', f'trench:9a8462,c8c4b8,2a3040,2a2018,4a4030,-,6a5a48 {tr("3e3a36")} {shoes("2a1c14")} hands fedora:4a4038,1e1a18 specs:a89878', 'thinning:8a8580', hero=1, girth=.2)
person('bumstead_home', 'bumstead', f'waistcoat_rolled:3e3a36,c8c4b8,2a3040,1a1612,-,-,4a4a50 {tr("3e3a36")} {shoes("2a1c14")} forearms specs:a89878', 'thinning:8a8580', hero=1, girth=.2)

# ---- Schreber
DOC = dict(gait='limp', girth=-.5); DH = 'thinning:8a7454'; GL = 'rounds:2e2018'
SUIT = f'suit_worn:5a5044,b0a898,4a2a20,201a14,4e4638,54493e,6a6040 {tr("54493e", "trousers_worn", "2a2018")} {shoes("2e2018", "333333")} hands {GL}'
person('schreber', 'schreber', SUIT, DH, hero=1, idle='stoop', **DOC)
person('schreber_swim', 'schreber', f'swimsuit:2a2c34,-,b0a898,-,-,-,8a8478 feet {GL}', DH, hero=1, wet=.8, **DOC)
person('schreber_cage', 'schreber', SUIT + ' cage:4a4c50,7a6a50,8aa0a0', DH, hero=1, **DOC)
person('schreber_vendor', 'schreber', f'soda:d8d4c8,e0dcd0,8a1c20,c0b8a0,-,-,8a1c20 {tr("c8c4b8")} {shoes("c8c4b8", "c8c4b8")} hands sodahat:e0dcd0,-,-,-,-,-,8a1c20 {GL}', DH, **DOC)
person('schreber_post', 'schreber', f'postman:4a5464,a8b0b8,1e2430,b09858,2a3038,5a3a22 {tr("444c5a")} {shoes()} hands cap:4a5464,1e2430,1a1410,b09858 {GL}', DH, **DOC)
person('schreber_teacher', 'schreber', f'tweed:6a5a44,c8c0b0,6a2a24,2a2018,4a4030,4a4438 {tr("4e4a44")} {shoes("3a2618")} hands {GL}', DH, **DOC)
person('schreber_fire', 'schreber', f'fireman:2e2a26,-,1a1410,b09858,-,-,7a6a48 {tr("2a2826", "breeches")} boots:141210 hands firehat:1a1816,7a1a14,-,b09858 {GL}', DH, **DOC)
person('schreber_waiter', 'schreber', f'whitejacket:d0ccc0,e0dcd4,141414,b09858,8a8880,1a1a1a {tr("1a1a1c")} {shoes()} hands {GL}', DH, **DOC)

# ---- Strangers
ST = dict(gait='glide', idle='still', alien=1)
def black(coat='carapace', hat='widehat', c='141416', c2='1c1c20'): return f'{coat}:{c},{c2},-,55585c {tr("121214", belt="111111")} {shoes("0c0c0e", "111111")} gloves:101012' + (f' {hat}:121214,0a0a0c' if hat else '')
person('hand', 'hand', black(), None, hero=1, girth=-.3, **ST)
person('hand_bare', 'hand', black(hat=None), None, hero=1, girth=-.3, **ST)
person('book', 'book', f'bookrobe:141416,1e1c20,1a1418,6a6a70,-,-,3a3034 {tr("121214", belt="111111")} {shoes("0c0c0e", "111111")} gloves:101012', None, hero=1, gait='glide', idle='elder', alien=1, poses={'talk': 'elder'})
person('wall', 'wall', black('carapace3'), None, girth=.6, **ST)
person('quick', 'quick', black('carapace2', 'widehat2'), None, girth=-.6, **ST)
person('sleep', 'sleep', black(), None, **ST)
person('stranger', 'stranger', black('carapace2'), None, **ST)
person('stranger2', 'stranger2', black('carapace2', None, '16161a'), None, girth=.4, **ST)
person('stranger3', 'stranger3', black('carapace2', 'widehat2', '121214', '202024'), None, girth=-.3, **ST)

# ---- supporting cast
person('walenski', 'walenski', f'shirt_wild:9a968c,-,3a3030,-,-,-,5a4a40 {tr("3e3a34", "trousers_worn")} {shoes("2a1c14")} forearms', 'wild:3a2c22', idle='nervous', mood='anxious', girth=.1)
person('kate', 'kate', f'cardigan:6a5a48,b8b0a0,-,2a2018,-,3e4048,5a5048,2a2a2e {pumps("3a2a20", kind="flats")} hands', 'loose:4a3222', mood='weary')
person('karl', 'karl', f'dressinggown:5a2a26,3a2a20,a8a8a0,-,-,-,3a3a2a,8a7a50 {tr("8a9098", "trousers_stripe", t1="5a6470")} {shoes("4a3020", "5a5a5a")} hands specs:a89878', 'bald:b8b4ac', girth=1.3)
person('karl_young', 'karl2', f'cardigan:6a5a3a,c8c0a8,3a4a3a,2a2018 {tr("5a5044")} {shoes("3a2618")} hands', 'sidepart:6a4a30', girth=1.)
person('may', 'may', f'dress:8a3a24,b8a890,1e1410,1e1410 {pumps()} forearms earrings:c8a860', 'set:b08c58')
person('may_robe', 'may', 'robe2:6a2a3a,b89a80,c8b0a0,-,-,-,d8c8b8 barelegs flats:6a2a3a,2a1418,-,-,-,-,b08a78 hands', 'set:b08c58')
person('girl', 'girl', 'nightgown:c8c0b8,d8d0c8,-,-,-,-,8a90a8 socks:c8c0b8 flats:8a7078,4a3a3e,-,-,-,-,c8c0b8 hands', 'bob:8a6a40', mood='fear')
person('husselbeck', 'husselbeck', f'raincoat:6e6656,c0bcb0,4a3a2a,2a2018,4a4438 {tr("4a4640")} {shoes("3a2618")} hands fedora2:5a5044,2a2420', 'neat:5a3c26', girth=.3)
person('chief', 'chief', f'chesterfield:2a2c30,d0ccc4,5a1a20,1a1a1a,3a3a40,121214 {tr("2a2c30", "trousers_pin", t1="6a6a70")} {shoes()} hands homburg:1e1e22,0e0e10', 'thinning:6a665f', girth=.9, mood='stern')
person('clerk', 'clerk', f'waistcoat:3a3a34,b8b4a4,4a2a24,1a1612,-,-,5a5a50,b09858 {tr("34342e")} {shoes()} hands', 'bald:3a302a', poses={'sleepSlump': 'sleepCounter'}, mood='weary')
person('clerk2', 'clerk2', f'suit3:2e3440,c8c8c0,6a5a2a,1a1a1a,2a2a30,2e3440 {tr("2e3440")} {shoes()} hands', 'slicked:1e1814', girth=-.3)
person('newsvendor', 'clerk', f'workjacket:5a5040,a8a090,-,2a2018 {tr("3e3a34", "trousers_worn")} {shoes("2a1c14")} hands flatcap:4a443c', 'bald:3a302a')
COP = f'police:1c2230,-,121214,b8a060 {tr("1c2230")} {shoes()} hands policecap:1c2230,0e0e10,-,b8a060'
person('cop', 'cop', COP, 'crop:4a3424', girth=.3)
person('cop2', 'cop2', COP, 'crop:141010')
person('cabbie', 'cabbie', f'leatherjacket:4a3020,8a8478,6a6a60,2a2018,-,6a5a48 {tr("3e3a36", "trousers_worn")} {shoes("2a1c14")} hands cap:3a3a3c,1a1a1a,1a1410,a0a0a0', 'crop:4a4038', girth=.8)
person('waitress', 'waitress', f'waitress:1c1c20,d8d4cc,-,d8d4cc {pumps("121012", "5a4a44")} arms maidcap:d8d4cc', 'chignon:7a3a20')
person('jeremy', 'jeremy', f'shirt_braces:a8a498,-,4a3a2e,8a8478,-,-,6a7080 {tr("4a443c", "trousers_worn")} {shoes("2e2018")} forearms', 'rumpled:3e2c20', mood='weary')
person('sylvia', 'sylvia', f'house:6a6a58,a8a090,-,-,a09888,-,4a5040,7a5a48 {pumps("3a2a20", kind="flats")} forearms', 'bun:5a3a26', mood='weary')
person('jeremy_rich', 'jeremy', f'tux:16161a,dcd8d0,101012,101012,2a2a30,0e0e10 {tr("16161a")} {shoes("0a0a0a")} hands', 'slicked:3e2c20')
person('sylvia_rich', 'sylvia', 'gown2:1e3a4a pumps:1a2a34,0e1418,-,-,-,-,b08070 earrings:e0d8c8', 'updo:5a3a26')
person('jane', 'jane', 'pinafore:6a5a4a,b8b0a0,3a2e24,-,-,-,4a4038,8a7a60 kneesocks:7a746a flats:2a1e18,1a1410,-,-,-,-,7a746a hands', 'tail:5a3a26')
person('matthew', 'matthew', f'jumper:5a5a48,a8a090,-,-,-,-,3e3e34 {tr("4a443c", "shorts")} kneesocks:5a564e shoes:3a2a20,-,5a564e hands', 'boyish:4a3020')
person('jane_rich', 'jane', 'party:5a1a3a,e0dcd4,c8a8b8,-,-,-,-,- socks:e0dcd4 flats:141014,0a0a0a,-,-,-,-,e0dcd4 arms bow:c8a8b8', 'bob:5a3a26')
person('matthew_rich', 'matthew', f'blazer:1e2a44,e0dcd4,7a1a20,c0a050,1e2a44 {tr("6a6a6e", "shorts")} kneesocks:1e2a44 shoes:0e0e10,-,1e2a44 hands', 'neat:4a3020')
person('mother', 'mother', f'blouse:d8d0c0,4a6a8a,7a2a24,-,-,-,d8d0c0 {pumps("7a2a24", "a88068")} arms', 'pageboy:3a261a', mood='warm')
person('father', 'father', f'jumper_plain:8a7a5a,d0c8b8 {tr("5a5044")} {shoes("4a3020")} hands', 'sidepart:2a1e16', mood='warm')
person('victim', 'victim', f'daydress:5a2a30,-,1e1410,1e1410 {pumps()} hands', 'pageboy:2a1c16')
person('musician', 'musician', f'tux:16161a,dcd8d0,101012,101012,2a2a30,0e0e10 {tr("16161a")} {shoes("0a0a0a")} hands', 'crop:141010')
person('sweeper', 'sweeper', f'overalls:6a5a4a,3a4450,-,8a8478,-,-,4a3a30,8a8070 {tr("3a4450", "trousers_work")} shoes:2a1e16,-,333333 forearms flatcap:4a4640', 'bald:8a8680', girth=.3, stoop=.08)
person('man', 'man', f'chesterfield:44464a,c0bcb4,5a2a2a,1a1a1a,3a3a40,26262a {tr("34363a")} {shoes()} hands fedora:3a3a3e,1a1a1c', 'neat:2e221a')
person('man2', 'man2', f'suit:5a4a38,b8b0a0,3a4a3a,2a2018,3a3028 {tr("4a4038")} {shoes("2e2018")} hands', 'crop:4a3020', girth=.6)
person('man3', 'man3', f'suit_db:2c3038,d0ccc4,6a1e24,141414,2a2a30,-,7a7a80 {tr("2c3038", "trousers_pin", t1="7a7a80")} {shoes("0e0e0e")} hands fedora2:2a2a2e,101012', 'slicked:1a1410')
person('woman', 'woman', f'suit:3a4a44,c8c0b0,-,1a1a1a,-,3a4a44 {pumps()} gloves:1a1a1a pillbox:2a3a34,8a2a2a', 'set:6a2e1a')
person('woman2', 'woman2', f'swingcoat:5a5048,b8b0a0,-,2a2018,4a4038,6a3a30,3e3a36,8a8070 {pumps("3a2a20", kind="flats")} hands cloche:4a3a34,2a201c', 'bun:3a2a20', girth=.5)
person('woman3', 'woman3', 'evening:2a1e3a,-,8a7a50,e0d8c8 pumps:1a1424,0e0a14,-,-,-,-,8a6a58 hands earrings:e0d8c8', 'chignon:1a1210')
person('bather', 'bather', f'bathrobe:b8b4a8,a8a498,5a6470 shins', 'bald:5a4a3a', girth=1.)
person('stray', 'stray', f'ulster:5a5e62,b8b4ac,-,2a2a2a,3a3e44,7a6a50 {tr("3a3c40")} {shoes()} hands fedora:44464a,1e1e20', 'rumpled:3a2a1e')
person('stray2', 'stray2', f'furcoat:4a4e5a,b8b4b0,-,2a2a30,3a3e48,8a8478 {pumps()} hands beret:3a3e48', 'flowing:4a2c1c')

# ---- extra passers-by for crowds
person('folk1', 'man4', f'raincoat:5a5a50,c0bcb4,2a3a4a,2a2018,4a4438 {tr("3a3a38")} {shoes()} hands', 'neat:15110e', h=1.74)
person('folk2', 'man5', f'ulster:4a4038,b0aca0,-,2a2018,3a342e,4a5a4a {tr("3a3632")} {shoes("2a1c14")} hands bowler:1e1c1a,101010', 'thinning:9a968e', h=1.72, girth=.5)
person('folk3', 'woman4', f'dots:2a3448,d8d4cc,7a1a20,-,-,-,d8d4cc {pumps("5a1a1c")} arms ladyhat:2a3448,d8d4cc,7a1a20', 'curls:a88a58', h=1.66)
person('folk4', 'man3', f'suit:4e4438,c8c0b0,2a4a3a,1a1410,3a342e {tr("4e4438")} {shoes("3a2618")} hands', 'slicked:1a1410', h=1.8)
person('folk5', 'woman', f'daydress:4a3a4a,-,1e1418,c0b090 {pumps()} hands', 'set:6a2e1a', h=1.65)
person('folk6', 'man2', f'mackinaw:6a2a24,6a6458,-,2a2018,3a2a24,8a7a68,1e1a18,a08a60 {tr("3a3a3a", "trousers_work")} shoes:2a1e16,-,333333 hands newsboy:4a443c', 'crop:4a3020', h=1.77, girth=.7)
person('folk7', 'musician', f'suit3:3e3a44,c8c4bc,8a6a2a,1a1a1a,2a2a30,3e3a44 {tr("3e3a44")} {shoes()} hands fedora:5a5048,2a2420', 'crop:141010', h=1.8)
person('folk8', 'mother', f'furcoat:3a2a24,a89888,-,1a1410,2a201c,6a5444 {pumps()} gloves:1a1410', 'updo:3a261a', h=1.67)

# the scalp beneath is painted to suit the hair worn over it
for _c in CAST.values():
    if _c.get('hair'): FACES[_c['face']].setdefault('style', _c['hair'][0][2:])
