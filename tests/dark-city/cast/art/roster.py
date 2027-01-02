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
JOHN = 'chin-prominent=.3 chin-width=.1 cheek-bones=.4 cheek-volume=-.3 nose-hump=.2 nose-scale-vert=.15 eyebrows-trans-forward=.3 head-rectangular=.3 mouth-lowerlip-volume=.15'
face('john', donors=D('Male_Adult_08', .55, 'Male_Adult_01', .45), shape=JOHN, dk=.6,
     hairc='#1a1410', recede=.2, stubble=.3, bags=.35, ruddy=.15, sat=.9, browk=.35, eye=HAZEL, **HERO)
EMMA = 'head-oval=.5 chin-width=-.4 chin-height=-.2 cheek-bones=.4 cheek-volume=-.1 mouth-upperlip-volume=.3 mouth-lowerlip-volume=.3 mouth-cupidsbow=.4 nose-scale-horiz=-.3 nose-point=.2 nose-scale-vert=-.15 eye-scale=.3 ear-wing=-.5'
face('emma', 'f', D('Female_Adult_05', .5, 'Female_Adult_17', .3, 'Business_Female_04', .2), shape=EMMA, dk=.5,
     hairc='#1e1510', lipstick='#7e1420', liner=.6, shadow='#5a4040', sk=.25, blush=.3, brow='#2a1c16', bi=1, bw=1.1, eye=GREEN, lash=1.3, ruddy=.1, **HERO)
face('bumstead', donors=D('Male_Adult_14', .5, 'Male_Adult_03', .5), macro=dict(old=.4), shape='head-rectangular=.5 chin-height=.3 chin-prominent=.3 nose-scale-vert=.4 nose-hump=.4 cheek-volume=-.3 eye-bag=.5 mouth-upperlip-volume=-.3',
     hairc='#7a756f', recede=.5, age=.6, bags=.45, stubble=.12, brow='#6a645e', bi=9, bk=.8, eye=GREY, **HERO)
face('schreber', donors=D('Male_Adult_13', .5, 'Male_Adult_16', .5), macro=dict(old=.25, weight=-.5), shape='head-oval=.4 chin-width=-.3 chin-prominent=-.3 cheek-volume=-.5 nose-scale-vert=.3 nose-point-width=.3 eye-bag=.6 ear-wing=.3 forehead-scale-vert=.3',
     hairc='#8a7454', recede=.9, scalp=.85, age=.5, bags=.6, pallor=.2, stubble=.15, brow='#8a7658', bi=9, bk=.7, eye=BLUE, **HERO)

ALIEN = dict(alien=1, brow=False, liner=.5, lash=.5, dk=.5, eye=dict(iris='#6d7a80', pupil=.3, white='#a09c98', size=1.05), teeth=dict(col='#a8a294', gum='#4a3a40'))
GAUNT = 'head-fat=-1 cheek-volume=-1 cheek-inner=-.6 cheek-bones=1 forehead-temple=-.8 eye-push1=-.6 mouth-upperlip-volume=-.6 mouth-lowerlip-volume=-.6'
face('hand', donors=D('Business_Male_04', .7, 'Male_Adult_14', .3), shape=GAUNT + ' head-invertedtriangular=.6 chin-height=.6 chin-width=-.5 chin-prominent=.6 chin-triangle=.6 nose-scale-vert=.6 nose-scale-horiz=-.5 nose-hump=.5 nose-point=-.4 eye-height2=-.2',
     sculpt=[push((.045, -.06, -.01), .022, -.006), push((.062, .015, -.03), .02, -.004)], age=.6, **{**HERO, **ALIEN})

person('john', 'john', 'overcoat:2e2a26,a8a49a,3a1c1c,151210,1e1a1a,3a3a3c,5a4a3a trousers:34343a,-,1a1410 shoes:15110f,-,1a1a1a hands', 'wavy:1c1512', hero=1)
person('emma', 'emma', 'coat:5a1e22,b8ab98,-,1a1210,2a1416,- legs:8a6a58 pumps:1a1210,-,-,-,-,-,8a6a58 hands', 'shoulder:241812', hero=1)
person('emma_gown', 'emma', 'gown:6e0a14 pumps:3a0a10,1a0a0a,-,-,-,-,b08070', 'shoulder:241812', hero=1)
person('bumstead', 'bumstead', 'trench:9a8462,c8c4b8,2a3040,2a2018,4a4030,-,6a5a48 trousers:3e3a36 shoes:2a1c14,-,222222 hands fedora:4a4038,1e1a18 specs:a89878', 'receding:8a8580', hero=1, girth=.2)
person('schreber', 'schreber', 'suit_worn:5a5044,b0a898,4a2a20,201a14,4e4638,-,6a6040 trousers_worn:54493e,-,2a2018 shoes:2e2018,-,333333 hands rounds:1a1410', 'thin:8a7454', hero=1, gait='limp', idle='stoop', girth=-.5)
person('hand', 'hand', 'carapace:141416,1c1c20,-,55585c trousers:121214,-,111111 shoes:0c0c0e,-,111111 gloves:101012 widehat:121214,0a0a0c', None, hero=1, gait='glide', idle='still', alien=1, girth=-.3)
person('john_wet', 'john', 'undershirt:b8b4a8 trousers:34343a,-,1a1410 shoes:15110f,-,1a1a1a', 'wet:1c1512', hero=1, wet=1)
person('hand_bare', 'hand', 'carapace:141416,1c1c20,-,55585c trousers:121214,-,111111 shoes:0c0c0e,-,111111 gloves:101012', None, hero=1, gait='glide', idle='still', alien=1, girth=-.3)
person('stranger', 'hand', 'carapace:141416,1c1c20,-,55585c trousers:121214,-,111111 shoes:0c0c0e,-,111111 gloves:101012 widehat:121214,0a0a0c', None, gait='glide', idle='still', alien=1)
person('man', 'bumstead', 'suit:3a3c42,b0aca0,4a2020 trousers:34363c shoes:15110f,-,1a1a1a hands fedora:3a3632,1e1a18', 'parted:3a2a20')
person('woman', 'emma', 'coat:3a4440,b8ab98,-,1a1210,2a1416 legs:8a6a58 pumps:1a1210,1a1210,-,-,-,-,8a6a58 hands', 'pageboy:5a3a20')
