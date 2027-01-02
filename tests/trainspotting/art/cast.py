"""Who wears what. Sources are Microsoft Rocketbox avatars; clothes are described in wardrobe.py, hair and kit in groom.py."""
LONG = dict(top=1.02, bot=.12, flare=.1, follow=.45)
MIDI = dict(top=1.0, bot=.36, flare=.09, follow=.5)
GREY = '#a8a49c'
M = lambda n: f'Male_Adult_{n:02d}'
F = lambda n: f'Female_Adult_{n:02d}'
BM = lambda n: f'Business_Male_{n:02d}'
BF = lambda n: f'Business_Female_{n:02d}'


def G(c, fab='jersey', **k): return dict(c=c, fab=fab, **k)
def jeans(c='#3c4c66', **k): return G(c, 'denim', **{'fade': .3, 'k': .55, 'flat': .3, **k})
def tee(c, **k): return G(c, 'jersey', **{'flat': .7, 'k': .8, **k})
def suit(c, **k): return G(c, 'suit', **{'k': .9, **k})


CAST = {}


def add(cid, **o): CAST[cid] = o; return o


def also(cid, base, **o):
    """Another costume for someone already cast."""
    b = CAST[base]; keep = {k: b[k] for k in ('head', 'build', 'tall', 'skin', 'idle', 'gait', 'stoop') if k in b}
    keep.setdefault('head', b['body'])
    CAST[cid] = {'hero': 2 if b.get('hero') else 0, 'same': base, **keep, **o}


# ------------------------------------------------------------------ the five
add('renton', hero=1, head=M(11), body=M(7), hair='#5a3c2a', tone=1, fullscalp=-.004, skin=[.97, .95, .95], tired=.5, pallor=.15, face=dict(narrow=.05, gaunt=.8),
    build=dict(all=-.07, waist=-.05, leg=-.08),
    w=dict(top=G('#4a3524', 'wool', k=1.0, wear=.15), inner=tee('#b88a30', pat=('hoops', '#3e5e78', .09, .22), flat=.6), low=jeans('#4a4c52', fade=.3), shoe='#1e1a18'))

add('spud', hero=1, head=M(6), body=M(12), hair='#96744c', root='#4a3422', tone=1, hc=1.1, tired=.4, freckles=1, face=dict(narrow=.04, chin=.004), tall=1.02,
    swell=dict(puff=.022, spikes=.016, drop=.03, wide=.05),
    build=dict(all=-.08, leg=-.06, sleeve=.1),
    w=dict(top=G('#5c7290', 'denim', k=.6, flat=.3, fade=.2), inner=tee('#2f7a4a', flat=.5), low=jeans('#4a5e7a'), shoe=G('#b8b4a8', sole='#d8d4c8')))

add('sickboy', hero=1, head=M(8), body=M(6), hair='#d6c89e', root='#7e6e50', tone=1, hc=.9, brows=('#6a5438', .5), face=dict(narrow=.06, jaw=-.05),
    swell=dict(puff=.008, lift=.014, spikes=.012, edge=-.1),
    build=dict(all=-.06, leg=-.08),
    w=dict(top=G('#b4521e', 'jersey', flat=.9, close=1, pat=('swirl', '#6a2c16', .11, '#d88a2a'), trim='#1e1a1c', tw=.012),
           arms=[(G('#b4521e', 'jersey', pat=('swirl', '#6a2c16', .11, '#d88a2a')), 0, .97)], low=G('#22242c', 'suit', k=1.0), shoe='#161414'))

add('begbie', hero=1, head=M(7), body=M(12), hair='#2e241e', tone=1, tache=('#33281f', .8), flush=.5, face=dict(jaw=.08), tall=.96,
    build=dict(chest=.1, waist=.08, arm=.14, all=.03),
    w=dict(top=G('#2a4a70', 'denim', k=.6, flat=.3, fade=.2), inner=tee('#dcd8cc', flat=.4), low=G('#3a3a3e', 'suit', k=.9), shoe='#1a1816'))

add('tommy', hero=1, head='Sports_Male_02', body=M(16), hair='#7a5838', tone=1, flush=.3, face=dict(jaw=.04), tall=1.01,
    build=dict(chest=.08, arm=.14, waist=-.02),
    w=dict(top=tee('#b02a2c', flat=1), low=jeans('#34445e'), shoe=G('#c8c4bc', sole='#e0dcd0')))

ANIMALS = {}
