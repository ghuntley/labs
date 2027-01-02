"""The faces of the cast: skin tone, age and small touches applied over each fitted portrait.
age runs 0 (young adult) to 1 (very old) and sets how deep the donor's age lines go."""


def who(tone, age=0.1, fem=False, **k): return dict(tone=tone, age=age, fem=fem, **k)


HERO = dict(size=1536)

FACES = {
    'tantivy':   who('#cca48f', 0.0, clean=1, flush=0.35, browc='#7a5a3a', browd=0.35, **HERO),
    'bloat':     who('#c99a8a', 0.08, clean=1, flush=0.6, rough=-0.03, adj=dict(cheek=0.5, dblchin=0.5, neckw=0.5), **HERO),
    'osbie':     who('#c6a08e', 0.0, clean=1, tuck=0.1, browc='#7a4024', browd=0.4, **HERO),
    'jessica':   who('#cba596', 0.0, True, lip='#9a3a34', lipk=0.55, liner=0.35, flush=0.3, **HERO),
    'pointsman': who('#c4a08f', 0.4, clean=1, adj=dict(cheek=-0.5), **HERO),
    'eventyr':   who('#b8977f', 0.5, stubble=0.18, hairc='#2a2420', adj=dict(cheek=-0.6), **HERO),
    'dodson':    who('#c59f90', 0.75, greyhair=1, keep=0.0, clean=1, tuck=0.1),
    'saure':     who('#c29280', 0.9, greyhair=1, stubble=0.25, hairc='#b8b0a6', flush=0.4, tuck=0.1, grain=0.06),
    'schnorp':   who('#c2917e', 0.3, stubble=0.3, hairc='#3a2c22', flush=0.5, adj=dict(jaw=0.4, neckw=0.6)),
    'glimpf':    who('#c9a596', 0.85, bald=1, clean=1, tuck=0.15),
    'tchitch':   who('#c19a87', 0.25, stubble=0.2, hairc='#4a3a2c', adj=dict(jaw=0.4, cheek=-0.3)),
    'waxwing':   who('#c59a83', 0.15, clean=1),
    'squali':    who('#bb917b', 0.2, stubble=0.25, hairc='#1c1612'),
    'gustav':    who('#bda092', 0.3, adj=dict(length=0.6, cheek=-0.4)),
    'warden':    who('#bd8f80', 0.5, stubble=0.3, hairc='#4a423c', flush=0.4),
    'zhlubb':    who('#bd9280', 0.55, flush=0.4, rough=-0.04, adj=dict(dblchin=0.6, jowl=0.5, neckw=0.6)),
    'watcher':   who('#c3a394', 0.2, clean=1),
    'guard':     who('#b88c72', 0.0, stubble=0.15, hairc='#2a2018'),
    'agent':     who('#a87c62', 0.05, clean=1),
    'slothrop':  who('#c69c86', 0.03, stubble=0.15, hairc='#4a3424'),
    'pirate':    who('#c29d8e', 0.15, clean=1),
    'roger':     who('#c8a596', 0.08, stubble=0.2, hairc='#2a2018'),
    'major':     who('#c89486', 0.3, flush=0.7, adj=dict(jaw=0.5, neckw=0.8)),
}
