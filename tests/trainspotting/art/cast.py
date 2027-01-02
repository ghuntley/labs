"""Who wears what. Sources are Microsoft Rocketbox avatars; clothes are described in wardrobe.py, hair in locks.py and groom.py,
hats and other things worn in wear.py."""
M = lambda n: f'Male_Adult_{n:02d}'
F = lambda n: f'Female_Adult_{n:02d}'
BM = lambda n: f'Business_Male_{n:02d}'
BF = lambda n: f'Business_Female_{n:02d}'
CM = lambda n: f'Construction_Male_{n:02d}'
KIT, VEST = 'Sports_Male_02', 'Sports_Male_04'


def shade(c, k): return '#' + ''.join(f'{max(0, min(255, int(int(c[i:i + 2], 16) * k))):02x}' for i in (1, 3, 5))
def G(c, fab='jersey', **k): return dict(c=c, fab=fab, **k)
def jeans(c='#3c4c66', **k): return G(c, 'denim', **{'fade': .3, 'k': .55, 'flat': .3, **k})
def tee(c, **k): return G(c, 'jersey', **{'flat': .7, 'k': .8, **k})
def suit(c, **k): return G(c, 'suit', **{'k': .9, **k})
def shirt(c='#dcdcd6', **k): return G(c, 'linen', **{'k': .8, 'det': .5, **k})
def knit(c, **k): return G(c, 'wool', **{'k': .9, 'pat': ('knit', shade(c, .75), .014), **k})
def nylon(c, **k): return G(c, 'nylon', **{'flat': .8, 'k': .9, **k})
def leather(c='#1e1a18', **k): return G(c, 'leather', **{'k': 1., **k})
def tie(c, c2=None, **k): return G(c, 'satin', **({'pat': ('diag', c2, .03, .3)} if c2 else {}), **{'flat': .6, **k})
def trainer(c='#c8c4bc', sole='#e0dcd0'): return G(c, 'leather', sole=sole, k=.5)
def shoe(c='#1a1716'): return G(c, 'leather')
def trackies(c, c2=None, **k): return G(c, 'nylon', **({'pat': ('side', c2, .006, .018)} if c2 else {}), **{'flat': .6, **k})
def suited(c, sh='#dcdcd6', t='#5a1e22', t2=None, **k): return dict(top=suit(c, **k), inner=shirt(sh), tie=tie(t, t2), low=suit(c, **k), shoe=shoe())
def mourning(c='#1c1c20', sh='#d8d8d4', **k): return suited(c, sh, '#141416', **k)
def cut(style, c, **k): return dict(style=style, c=c, **k)
def specs(c='#2a201a', kind='round', **k): return ('glasses', c, dict(kind=kind, **k))


CAST = {}
HEAD = ('head', 'hair', 'root', 'tone', 'hc', 'cut', 'swell', 'face', 'tache', 'beard', 'stubble', 'flush', 'tired', 'pallor', 'freckles', 'brows', 'age', 'young', 'lipstick', 'longhair', 'fullscalp', 'bald')


def add(cid, **o):
    o.setdefault('w', {}); CAST[cid] = o; return o


def also(cid, base, **o):
    """Another costume for someone already cast."""
    b = CAST[base]; keep = {k: b[k] for k in ('head', 'build', 'tall', 'skin', 'idle', 'gait', 'stoop') if k in b}
    keep.setdefault('head', b['body'])
    if 'more' in o: keep['build'] = {**keep.get('build', {}), **o.pop('more')}
    CAST[cid] = {'hero': 2 if b.get('hero') else 0, 'same': base, 'w': {}, **keep, **o}


def again(cid, base, **o):
    """The same person, changed in the face as well."""
    b = CAST[base]; keep = {k: b[k] for k in (*HEAD, 'build', 'tall', 'skin') if k in b}
    keep.setdefault('head', b['body'])
    CAST[cid] = {'hero': 2, 'w': {}, **keep, **o}


def plus(cid, base, *wear):
    """The same person in the same clothes, with something added."""
    also(cid, base, body=CAST[base]['body'], lend=base, wear=list(wear))


# ------------------------------------------------------------------ the five
add('renton', hero=1, head=M(11), body=M(7), cut=cut('buzz', '#5a3c2a', shape='line', line=-.004, thin=.12), skin=[.97, .95, .95], tired=.7, pallor=.2,
    face=dict(narrow=.07, gaunt=1.4, neck=-.1, jaw=-.05),
    build=dict(all=-.11, waist=-.1, chest=-.06, leg=-.12, arm=-.1, wide=-.014),
    w=dict(top=G('#4a3524', 'wool', k=1.0, wear=.15), inner=tee('#b88a30', pat=('hoops', '#3e5e78', .09, .22), flat=.6), low=jeans('#4a4c52', fade=.3), shoe=shoe('#1e1a18')))

add('spud', hero=1, head=M(6), body=M(12), hair='#96744c', root='#4a3422', tone=1, hc=1.1, tired=.4, freckles=1, face=dict(narrow=.04, chin=.004), tall=1.02,
    swell=dict(puff=.022, spikes=.016, drop=.03, wide=.05),
    build=dict(all=-.08, leg=-.08, sleeve=.12, wide=-.006),
    w=dict(top=G('#5c7290', 'denim', k=.6, flat=.3, fade=.2), inner=tee('#2f7a4a', flat=.5), low=jeans('#4a5e7a'), shoe=trainer('#b8b4a8', '#d8d4c8')))

SWIRL = ('swirl', '#6a2c16', .11, '#d88a2a')
add('sickboy', hero=1, head=M(8), body=M(6), brows=('#6a5438', .5), face=dict(narrow=.06, jaw=-.05),
    cut=cut('tousle', '#b8a47e', root='#6a5440', tip='#d4c8a6', roots=.45, under=.38, bleach=.72, clumps=.14, regrow=.3, rw=.022, sides=.12, sweep=.3, soft=.018, n=1.1, lift=.3),
    build=dict(all=-.05, leg=-.07, chest=.02),
    w=dict(top=G('#b4521e', 'jersey', flat=.9, close=1, pat=SWIRL, trim='#1e1a1c', tw=.012),
           arms=[(G('#b4521e', 'jersey', pat=SWIRL), 0, .97)], low=G('#22242c', 'suit', k=1.0), shoe=shoe('#161414')))

add('begbie', hero=1, head=M(7), body=M(12), tache=dict(c='#4e3a2c', full=.9), flush=.5, face=dict(jaw=.1, neck=.18, full=.05), tall=.95,
    cut=cut('back', '#3a2c24', root='#1e1714', tip='#62503f', sweep=.2, clumps=.15, vol=.011),
    build=dict(chest=.2, waist=.2, gut=.035, arm=.28, leg=.18, all=.06, wide=.028, trap=.016, hip=.1),
    w=dict(top=G('#2a4a70', 'denim', k=.6, flat=.3, fade=.2), inner=tee('#dcd8cc', flat=.4), low=G('#3a3a3e', 'suit', k=.9), shoe=shoe('#1a1816')))

add('tommy', hero=1, head=KIT, body=M(16), flush=.3, face=dict(jaw=.07, neck=.15), tall=1.02,
    cut=cut('crop', '#7a5a3c', root='#4a3626', tip='#9a7a5c', sweep=.5, clumps=.13, vol=.008, len=.048, n=1., mess=.3),
    build=dict(chest=.18, arm=.32, waist=.0, leg=.16, wide=.03, trap=.015),
    w=dict(top=tee('#a8282a', flat=1), low=jeans('#34445e'), shoe=trainer()))

# five-a-side: whatever was on the floor that morning
also('renton_kit', 'renton', body=M(6), w=dict(top=nylon('#2c4a8c', pat=[('above', '#d8d8d0', 1.37), ('band', '#d0a830', 1.33, .07)]),
     sleeve=nylon('#2c4a8c', pat=('band', '#d0a830', .32, .08)), low=trackies('#2c3a5c', '#d8d8d0'), shoe=trainer('#30343c')))
also('spud_kit', 'spud', body=M(1), wear=[('headband', '#c8ccd4', dict(stripe='#4a6aa0', w=.035))],
     w=dict(top=tee('#5a8cc0', flat=1, pat=('disc', '#d8a030', 1.3, .08)), inner=tee('#5a8cc0', flat=1), low=G('#b8a888', 'linen', flat=.6), shoe=trainer()))
also('sickboy_kit', 'sickboy', body=M(16), w=dict(top=tee('#8a88a8', flat=1), low=G('#5a5a3c', 'linen', pat=('camo', '#3a3a26', .12, '#7a7050'), flat=.6), shoe=trainer('#2a2a2e', '#c8c4bc')))
also('begbie_kit', 'begbie', body=KIT, w=dict(top=tee('#1f6a48', flat=1, trim='#e0e0d8', num='10'), sleeve=tee('#dcdcd4', flat=1, trim='#1f6a48'),
     low=nylon('#dcdcd4', pat=('side', '#1f6a48', .012)), sock=G('#dcdcd4', pat=('band', '#1f6a48', .38, .04), flat=1), shoe=shoe('#1a1a1a')))
also('tommy_kit', 'tommy', body=KIT, w=dict(top=tee('#d8b030', flat=1, trim='#1e2a4a', num='9', numc='#1e2a4a', pat=('hoops', '#2a3a6a', .12, .25)),
     low=nylon('#1e2a4a'), sock=G('#d8b030', pat=('band', '#1e2a4a', .38, .04), flat=1), shoe=shoe('#1a1a1a')))

# suits
also('renton_suit', 'renton', body=BM(2), w=suited('#5c5e62', '#dcdcd6', '#3a4048', '#7a7e84', k=.7))
also('renton_work', 'renton', body=BM(2), w=suited('#23262e', '#d8dce4', '#2a3a6a', '#c8a040'))
also('renton_funeral', 'renton', body=BM(1), w=mourning())
also('spud_suit', 'spud', body=BM(2), more=dict(all=.02, sleeve=.15, baggy=.1), w=suited('#34363c', '#d4d0c4', '#6a5a2a', '#3a5a4a', crumple=.5))
also('spud_funeral', 'spud', body=BM(3), more=dict(all=.06, sleeve=.2, baggy=.15), w=mourning('#242428', '#cfcfc8', crumple=.6))
also('sickboy_funeral', 'sickboy', body=BM(3), w=mourning('#18181c'))
also('begbie_funeral', 'begbie', body=BM(1), w=mourning('#1e1e22'))

# at home, in the park, in a fever
PJ = [('stripes', '#7a2e30', .06, .3), ('pin', '#4a5a78', .03, .8)]
also('renton_bed', 'renton', body=BM(6), more=dict(all=-.02, sleeve=.2, baggy=.15), w=dict(top=shirt('#d8d0c0', pat=PJ, buttons='#e8e4d8', crumple=.5), low=shirt('#d8d0c0', pat=PJ, crumple=.5, flat=.8), shoe=G('#5a4a40', 'fleece', k=.3)))
plus('renton_shades', 'renton', ('shades', '#15130f'))
plus('sickboy_shades', 'sickboy', ('shades', '#3a2416', dict(kind='round', lens='#1a120c')))
CON = dict(pat=('hoops', '#26262a', .1, .5), flat=.8)
also('spud_con', 'spud', body=CM(5), wear=[('shackles', '#44444a')], w=dict(top=G('#c8c4b8', 'linen', **CON), low=G('#c8c4b8', 'linen', **CON), shoe=shoe('#222222')))
also('spud_morning', 'spud', body=M(8), w=dict(top=G('#b8a08c', 'satin', pat=('swirl', '#8a6a5c', .07, '#d0bca8'), flat=.6, crumple=1., r=.5), low=G('#3a3a40', 'suit', crumple=.8), shoe=shoe('#2a2420')))
also('begbie_vest', 'begbie', body=VEST, w=dict(top=tee('#dcdad2', flat=.8, pat=('rib', '#c4c2ba', .01)), low=G('#3a4a6a', 'linen', pat=('check', '#26304a', .06), flat=.6), shoe=G('#6a6a6a', 'wool', k=.3, sole='#5a5a5a')))
again('tommy_ill', 'tommy', body=M(12), cut=cut('buzz', '#6a4e36'), tired=1.4, pallor=.5, flush=0, stubble=('#5a4430', .5),
      face=dict(narrow=.08, gaunt=1.8, neck=-.12, jaw=-.06), build=dict(all=-.1, waist=-.1, leg=-.12, sleeve=.1), stoop=.12, gait='walkSlow', fabric='knit',
      wear=[('beanie', '#4a4e44')], grime=.4,
      w=dict(top=G('#3a3c38', 'leather', k=1., flat=.5, wear=.3), inner=G('#8a3a2a', 'wool', pat=('splash', '#c89a30', .06, '#2a2a30'), flat=.6), low=jeans('#3a3e48', wear=.3), shoe=shoe('#2a2420')))

# ------------------------------------------------------------------ Swanney's and the Volley
add('swanney', hero=2, head=BM(4), body=BM(4), tache=dict(c='#5a4636', full=.6), stubble=('#4a3a2e', .35), tired=.6, pallor=.15, face=dict(gaunt=.6, nose=.004),
    build=dict(all=-.04, leg=-.05),
    w=dict(top=G('#2a2c30', 'leather', k=1.), sleeve=tee('#8a8474', flat=.7), inner=tee('#8a8474', flat=.7), low=G('#6a6458', 'linen', k=.8, flat=.4, wear=.2), shoe=shoe('#3a2c22')))
again('swanney_ill', 'swanney', body=M(5), tired=1.3, pallor=.45, stubble=('#5a4c40', .6), age=.6, face=dict(gaunt=1.5, narrow=.05, nose=.004), build=dict(all=-.1, leg=-.1),
      stoop=.15, gait='limp', grime=.6, dirt=.4,
      w=dict(top=G('#4a4636', 'wool', wear=.4, flat=.5), inner=knit('#5a3030'), low=G('#4a4a48', 'suit', wear=.4), shoe=shoe('#2a2420')))
add('allison', hero=2, head=F(8), body=F(17), longhair=1, hair='#3a2a20', tone=1, tired=.6, pallor=.15, build=dict(all=-.05),
    wear=[('beads', ['#6a3a2a', '#a88a50', '#3a5a5a'])],
    w=dict(top=tee('#7aa8b0', flat=.8), chest=(tee('#7aa8b0'), 1.4), low=G('#2e3036', 'jersey', k=.8, flat=.4), shoe=trainer('#8a8a88')))
add('mikey', hero=2, head=M(13), body=M(12), stubble=.4, tired=.5, face=dict(nose=.004, chin=.004), bald=1, build=dict(all=.02),
    w=dict(top=G('#a89878', 'linen', k=.9, flat=.6), inner=tee('#d8d8d4', flat=.6, pat=[('band', '#3a3e48', 1.27, .26), ('disc', '#b8b8b0', 1.3, .045)]), low=jeans('#3a4458'), shoe=trainer('#5a5a5a')))
add('gav', hero=2, head=M(1), body=M(7), hair='#3a2a20', tone=1, flush=.4, face=dict(full=.08, jaw=.06), swell=dict(puff=.008),
    build=dict(all=.1, waist=.12, gut=.03, wide=.012),
    w=dict(top=G('#5a3e2a', 'leather', k=1.), inner=shirt('#c8ccd0'), low=G('#3a3c44', 'suit'), shoe=shoe('#2a201a')))
also('gav_funeral', 'gav', body=BM(1), w=mourning('#202024'))
add('lizzy', hero=2, head=F(15), body=F(1), longhair=1, hair='#8a6a48', tone=1, lipstick='#9a4a48',
    w=dict(top=shirt('#a8b89a', flat=.6), low=jeans('#3a4a66'), shoe=shoe('#3a2a20')))
# a sleeveless pale blue shirt worn open at the collar, a short plum satin skirt and the strap of a bag across her
also('lizzy_club', 'lizzy', body=F(2), hem=(.6, .03), build=dict(sleeve=-.12), wear=[('beads', '#d8c080', dict(r=.005)), ('earrings', '#d8c080')],
     w=dict(top=G('#a8b4e8', 'satin', flat=.8, k=.6, r=.3, crumple=.6, pat=[('grad', '#c8d0f4', 1.0, 1.45), ('strap', '#1a1a1e', 1.2, .012)]), cutaway=.0, unbuttoned=.14,
            low=G('#4a1c34', 'satin', flat=.8, k=.8, r=.28, crumple=.5), shoe=shoe()))
also('lizzy_funeral', 'lizzy', body=BF(4), w=dict(top=suit('#1c1c20'), inner=shirt('#2a2a2e'), low=suit('#1c1c20'), shoe=shoe()))
add('gail', hero=2, head=F(5), body=F(14), hair='#2e221c', tone=1, lipstick='#8a3a3a', 
    w=dict(top=knit('#d8ccb8', flat=.5), low=G('#3a3a44', 'wool'), shoe=shoe('#3a2a20')))
DOTS = G('#1a1a1e', 'satin', pat=('dots', '#e0e0dc', .045), flat=.7)
also('gail_club', 'gail', body=F(11), w=dict(top=DOTS, sleeve=DOTS, sock=G('#26222a', 'jersey', flat=.8, r=.55), shoe=shoe()))

# ------------------------------------------------------------------ parents
add('mum', hero=2, head=BF(3), body=F(14), hair='#6a4a34', tone=1, longhair=2, age=.6, build=dict(all=.06, waist=.08), tall=.98,
    w=dict(top=knit('#8ab8a8', flat=.6), sleeve=knit('#d8d0bc', flat=.6), low=G('#4a4a58', 'wool'), shoe=shoe('#3a2c24')))
add('dad', hero=2, head=M(5), body=M(2), hair='#8a6a48', tone=1, tache=dict(c='#7a5a3c', full=1.1), age=.5, flush=.4, build=dict(all=.06, waist=.1, gut=.03),
    w=dict(top=knit('#6a88a8', flat=.6, vneck='#c8d0d8', vdepth=.1), low=G('#4a4a4e', 'suit'), shoe=shoe('#2a201a')))
add('mrsmurphy', hero=2, head=F(9), body=F(9), hair='#6a5040', tone=1, age=.8, tired=.8, swell=dict(puff=.02, wide=.1), build=dict(all=.05),
    w=dict(top=G('#7a90b0', 'wool'), inner=shirt('#c8c0b0', pat=('floral', '#7a6a90', .05)), low=G('#3a3c48', 'wool'), shoe=shoe()))
add('mrshouston', hero=2, head=BF(2), body=F(5), hair='#9a6a40', tone=1, age=.6, build=dict(all=.1, waist=.1),
    w=dict(top=G('#c87a98', 'satin', pat=('stripes', '#e0c0c8', .03, .3), flat=.6), inner=shirt('#e0d8d0'), low=G('#6a5a60', 'wool'), shoe=G('#a86a80', 'fleece', k=.3)))
add('mrhouston', hero=2, head=M(20), body=M(14), hair='#3a2c24', tone=1, age=.5, wear=[specs('#1e1a18', 'square', th=.003)], build=dict(all=.08, gut=.03),
    w=dict(top=G('#7a98b8', 'wool', pat=('check', '#4a6a90', .08), flat=.6), low=G('#5a5a60', 'suit'), shoe=G('#4a3a30', 'fleece', k=.3)))

# ------------------------------------------------------------------ officials
add('panel1', hero=2, head=M(3), body=BM(2), age=.4, build=dict(all=.06, gut=.02), w=suited('#2a2c32', '#dcdcd6', '#7a1e24', '#c8a040'))
add('panel2', hero=2, head=BM(1), body=BM(1), wear=[specs('#2a201a', 'square')], w=suited('#3a3e48', '#d8dce4', '#2a4a6a', '#8aa0b8'))
add('panel3', hero=2, head=BF(4), body=BF(1), w=dict(top=suit('#2e3038'), inner=shirt('#dcdcd6'), low=suit('#2e3038'), shoe=shoe()))
add('sheriff', hero=2, head=CM(2), body=BM(1), age=.6, nohair=1, build=dict(all=.06, sleeve=.25), fabric='wool',
    wear=[('peruke', '#cfc8b8'), ('collar', '#e8e6e0', dict(kind='bands')), ('skirt', '#1a1a1e', dict(top=1.0, bot=.2, flare=.1, follow=.5))],
    w=dict(top=suit('#1a1a1e'), inner=shirt('#dcdcd6'), tie=shirt('#dcdcd6'), low=suit('#1a1a1e'), shoe=shoe()))
add('doctor', hero=2, head='Medical_Male_01', body='Medical_Male_03', bextra=['_stetoskop'], age=.3, hair='#4a3828', tone=1,
    w=dict(top=G('#dcdcda', 'linen', det=.4), inner=shirt('#8aa0b8'), low=G('#3a3c44', 'suit'), shoe=shoe()))
add('host', hero=2, head=BM(6), body=BM(1), cut=cut('quiff', '#2a201a', tip='#4a3a30'), skin=[1.02, .95, .88], wear=[('bowtie', '#c8a030')],
    w=dict(top=G('#5a2a6a', 'satin', pat=('splash', '#c8a0d0', .09, '#2a1a3a'), flat=.5), inner=shirt('#e0e0e0'), tie=shirt('#e0e0e0'), low=suit('#2a2434'), shoe=shoe()))
SEQ = dict(c='#c81a70', fab='satin', pat=[('grad', '#7a1a9a', 1.1, .6), ('sequin', '#ffc0e8', .018, '#ffd860')], flat=1., k=.5, det=.2)
add('hostess', hero=2, head=F(13), body='Female_Party_02', lipstick='#c01a3a', hair='#e8cc80', root='#a07a40', tone=1, swell=dict(puff=.03, lift=.025, wide=.15),
    wear=[('earrings', '#f0c860'), ('beads', '#f0c860', dict(r=.008))], hem=(.58, .22),
    w=dict(top={**SEQ, 'pat': SEQ['pat'] + [('sash', '#e8b840', 1.2, .06)]}, sleeve=SEQ,
           low={**SEQ, 'trim': '#e8b840', 'tw': .02}, shoe=G('#c89838', 'satin', sole='#806020')))
add('nurse', hero=2, head=F(2), body='Medical_Female_01', hair='#4a3426', tone=1, wear=[('nursecap', '#ecebe6', dict(band='#3a5a8a'))],
    w=dict(top=G('#e0e0dc', 'linen', det=.4, waistband='#3a5a8a', wby=1.04), low=G('#e0e0dc', 'linen', det=.4), shoe=G('#e0e0dc', sole='#c8c8c8')))
add('porter', head='Police_Male_06', body='Medical_Male_04', w=dict(top=G('#7a9ab8', 'linen', det=.4, flat=.5), low=G('#7a9ab8', 'linen', det=.4, flat=.5), shoe=G('#d8d8d8', sole='#c0c0c0')))
add('vicar', hero=2, head=BM(7), body=BM(3), age=.5, wear=[('collar', '#e8e6e0')], build=dict(all=.05),
    w=dict(top=suit('#1a1a1e'), low=suit('#1a1a1e'), shoe=shoe()))

# ------------------------------------------------------------------ London
add('boss', hero=2, head=BM(3), body=BM(2), hair='#3a2c22', tone=1, age=.3, build=dict(all=.06, gut=.02), w=suited('#a89878', '#e0dcd0', '#6a4a2a', '#c8b080'))
add('andreas', hero=2, head=M(17), body=M(7), stubble=.5, w=dict(top=leather('#2a2624'), inner=tee('#3a3a3e'), low=jeans('#2a2e38'), shoe=shoe()))
add('buyer', hero=2, head='Police_Male_07', body=M(12), tache=dict(c='#2a201a', full=1.1), hair='#221a16', tone=1, tall=1.03, build=dict(chest=.08, wide=.012),
    w=dict(top=G('#22222a', 'suit', k=1., flat=.6), inner=G('#5a3a6a', 'satin', flat=.6), low=suit('#22222a'), shoe=shoe()))

# ------------------------------------------------------------------ passers-by
add('man', head=M(2), body=M(14), w=dict(top=shirt('#8a9ab0'), low=G('#4a4640', 'suit'), shoe=shoe('#3a2a20')))
add('man2', head=M(14), body=M(10), stubble=.4, age=.3, build=dict(all=.06, gut=.03),
    w=dict(top=G('#4a4a3a', 'leather', flat=.7, k=1.), low=jeans('#3a4454'), shoe=shoe('#2a201a')))
add('man3', head=M(10), body=M(17), w=dict(top=nylon('#2a6a6a', pat=('blocks', '#5a3a8a', 1.25, '#e0e0e0')), sleeve=nylon('#5a3a8a'), low=trackies('#2a2a3a', '#2a8a8a'), shoe=trainer()))
add('woman', head=F(14), body=F(7), w=dict(top=G('#7a3a3a', 'wool'), inner=tee('#d8d0c0'), low=jeans('#3a4a66')))
add('woman2', head=F(7), body=F(13), hair='#5a3a28', tone=1, w=dict(top=G('#4a6a5a', 'wool', flat=.8), low=G('#3a3a40', 'suit', flat=.5)))
add('woman3', head=F(12), body=F(8), w=dict(top=tee('#c89a3a', flat=1), low=jeans('#4a5e7a')))
add('oldman', head='Medical_Male_03', body=M(3), hair='#b0aca4', tone=1, age=.8, stoop=.1, gait='walkSlow',
    w=dict(top=G('#4a4640', 'wool', pat=('check', '#3a3630', .03), k=.8), inner=shirt('#8a8a80'), low=G('#4a4640', 'wool'), shoe=shoe()))
add('oldwoman', head=F(9), body=F(9), hair='#b8b4b0', root='#7a7672', tone=1, age=1.2, stoop=.12, gait='walkSlow', tall=.95, swell=dict(puff=.015), wear=[specs('#6a5a4a', 'round')],
    build=dict(all=.06), w=dict(top=G('#6a5a7a', 'wool'), inner=shirt('#d8d0c0', pat=('floral', '#8a6a9a', .04)), low=G('#4a4450', 'wool'), shoe=shoe('#3a2c24')))
add('londoner', head=BM(5), body=BM(5), w=suited('#3a3e46', '#c8d0dc', '#6a2a3a'))
add('londoner2', head=BF(1), body=BF(4), w=dict(top=suit('#6a2a30'), inner=shirt('#dcdcd6'), low=suit('#2a2a30'), shoe=shoe()))

# ------------------------------------------------------------------ particular strangers
add('guard', head=CM(5), body='Security_Male_01', cut=cut('buzz', '#3a2c24', shape='line'), build=dict(chest=.12, arm=.15, wide=.015), tall=1.03,
    w=dict(top=G('#3a4250', 'suit', flat=.5, badge='#c8b060'), low=G('#22262e', 'suit'), shoe=shoe()))
add('cop', head='Police_Male_06', body=M(2), cut=cut('buzz', '#3e2e24'), wear=[('policecap', '#1c1e26')], build=dict(chest=.08, wide=.01), tall=1.02,
    w=dict(top=G('#1e2230', 'wool', vneck='#d8dce0', vdepth=.1, badge='#c8c8c8'), low=G('#1c1e26', 'suit'), shoe=shoe()))
add('tourist', head=CM(6), body=M(4), cut=cut('side', '#8a6a48'), wear=[specs('#3a2a20', 'big')], build=dict(all=.12, sleeve=.25),
    w=dict(top=nylon('#c02a24', pat=('quilt', '#8a1a18', .1), zip='#2a2a2a'), inner=tee('#3a5a8a'), low=G('#a89a78', 'linen', flat=.5), shoe=trainer()))
add('hardman', head=CM(7), body=M(7), cut=cut('buzz', '#2e241e', shape='line', thin=.05), stubble=.6, face=dict(jaw=.12, neck=.2, brow=.004), tall=1.05,
    build=dict(chest=.16, arm=.25, waist=.06, leg=.12, wide=.025, trap=.012),
    w=dict(top=leather('#1c1a1a', k=1.2), inner=tee('#2a2a2a'), low=jeans('#22262e', fade=.1), shoe=shoe()))
add('punter', head=M(16), body=M(17), hair='#6a5038', tone=1, wear=[specs('#5a4a3a', 'round')], build=dict(leg=-.08, sleeve=.3, chest=.15, waist=.2),
    w=dict(top=nylon('#6a3a8a', pocket='#5a2e78', zip='#3a2a4a'), low=G('#6a6458', 'linen', flat=.5), shoe=trainer('#8a8478')))
add('skinhead', head=BM(4), body=VEST, build=dict(chest=.12, arm=.2, wide=.015, gut=.02), face=dict(jaw=.1, neck=.12),
    legs=(M(9), dict(w=dict(low=jeans('#8aa0b8', fade=.5, boots=('#3a1414', .24)), shoe=shoe('#3a1414')))),
    w=dict(top=tee('#dcdcd6', flat=.8, braces='#a01e1e'), ink='#2a3a5a'))
add('hiker', head=M(4), body=M(10), nohair=1, press=1, wear=[('rucksack', '#2a5a8a', dict(roll='#c8a030')), ('beanie', '#c86a20')],
    w=dict(top=nylon('#2a7a4a', pat=('above', '#1e3a5a', 1.36), zip='#1a1a1a'), sleeve=nylon('#2a7a4a'), low=G('#5a5a4a', 'nylon', flat=.6, boots=('#5a3a24', .2)), shoe=shoe('#5a3a24')))
add('hiker2', head=F(4), body=F(12), wear=[('rucksack', '#8a2a3a', dict(size=.85)), ('beanie', '#2a8a8a')], underhat=.04,
    w=dict(top=nylon('#d87a20', pat=('above', '#3a3a4a', 1.32), zip='#1a1a1a'), sleeve=nylon('#d87a20'), arms=[(nylon('#d87a20'), 0, .97)],
           low=G('#3a3e48', 'nylon', flat=.6), legs=[(G('#3a3e48', 'nylon'), .2, .7), (G('#5a3a24', 'leather'), 0, .2)], shoe=shoe('#5a3a24')))


def strip(n):
    return dict(top=tee('#c01e24', flat=1, trim='#ececec', num=n, badge='#ececec'), sleeve=tee('#ececec', flat=1, trim='#c01e24'),
                low=nylon('#ececec', pat=('side', '#c01e24', .01)), sock=G('#c01e24', pat=('band', '#ececec', .38, .04), flat=1), shoe=shoe('#141414'))


add('rival', head='Sports_Male_04', body=KIT, w=strip('4'))
add('rival2', head=M(12), body=KIT, w=strip('6'))
add('clubber', head=M(8), body=M(1), cut=cut('buzz', '#3a2a20'), wear=[('bucket', '#e0e0d8')],
    w=dict(top=tee('#e8e040', flat=1, pat=[('disc', '#f0a020', 1.28, .1), ('smiley', '#1a1a1a', 1.28)]), sleeve=tee('#e8e040', flat=1), inner=tee('#e8e040', flat=1), low=nylon('#40c060', pat=('side', '#f0f0f0', .01)), shoe=trainer('#e0e0e0', '#f0f0f0')))
add('clubber2', head=F(1), body='Female_Party_02', hair='#c83a7a', root='#6a1a40', tone=1,
    w=dict(top=G('#30c0c8', 'satin', pat=('hoops', '#f0f0f0', .05, .3), flat=.8), low=G('#c8c8d0', 'satin', flat=.8, r=.3), legs=[(G('#e8e8e8', 'wool'), 0, .3)], shoe=shoe('#e0e0e0')))
add('clubber3', head=M(9), body=M(9), hair='#c8a060', root='#4a3828', tone=1, swell=dict(spikes=.012, lift=.01), build=dict(baggy=.3, flare=.3, chest=.1),
    w=dict(top=tee('#e86a20', flat=1, pat=('tie', '#c02a8a', .15, '#f0d030')), low=G('#4a5a3a', 'linen', pat=('camo', '#2e3a26', .14, '#7a7a5a'), flat=.6), shoe=trainer('#e0e0e0')))
ZIG = G('#8a3ad0', 'nylon', pat=('zigzag', '#40e0a0', .06), flat=.8)
add('clubber4', head='Female_Party_02', body='Sports_Female_02',
    w=dict(top=ZIG, chest=(ZIG, 1.38), low=trackies('#1e1e2a', '#40e0a0'), shoe=trainer('#e0e0e0')))

ANIMALS = {'dog': dict(kind='dog'), 'kitten': dict(kind='kitten')}
