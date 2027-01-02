# Who wears what. python3 tests/red-rising/art/roster.py <cache dir> [names...]
import sys, os
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, TORSO, ARMS, LEGS, wsum

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)

MB, MB2, MB3, SUIT, OVERALL = 'Male_Adult_02', 'Male_Adult_10', 'Male_Adult_20', 'Business_Male_01', 'Construction_Male_02'
FB, FB2, FSUIT = 'Female_Adult_04', 'Female_Adult_07', 'Business_Female_04'
GILT, RUST, GREY = '#d4a64a', '#8a3a22', '#8c8c8c'
BLOND, BLOND2, AUBURN, GINGER = '#b8924e', '#c8a45c', '#7a3420', '#94401e'


def person(body, head, hair=None, eyes=None, skin=None, **k):
    f = F(body, head)
    face = {a: k.pop(a) for a in ('grey', 'sat', 'weather', 'k') if a in k}
    f.face(skin, hair=hair, **face)
    if eyes: f.iris(eyes)
    if f.raw.female: k.setdefault('flat', .015)
    if k: f.build(**k)
    return f


def red(body, head, hair=AUBURN, **k):
    f = person(body, head, hair, '#b03018', **k); f.sigil('#a02818'); return f


def gold(body, head, hair=BLOND, **k):
    f = person(body, head, hair, '#e0a820', **k); f.sigil(GILT); return f


def miner(f, c=RUST, legs=None, dye=0, suit=False):
    f.dress(c, legs or c, '#2a201a', gloves='#3a2c22' if suit else None, dye=dye)
    if suit:
        f.glove = 'leather'; f.bmat = 'leather'
        g = f.swatch(c, 'leather', dye, big=True, pattern='quilt')
        f.jacket(g, .012)
        d = f.swatch('#3a302a', 'leather')
        f.pauldrons(d, .085, 1); f.bracers(d); f.greaves(d, .012)
        f.belt(d, 1.03, .06, .03); f.collar(d, .06, .075); f.pack_small(f.swatch('#6a6460', 'metal'))
    else:
        g = f.swatch(c, 'wool', dye, big=True)
        f.hieb(g, bot=.7, flare=.03, pad=.012, belt=f.swatch('#3a2a1e', 'leather'))
        f.boots(f.swatch('#2e241c', 'leather'))


def uniform(f, c='#1c1c22', trim=GILT, dye=0, coat=False, sash=None, cape=None, pads=True):
    """High-collared Aureate dress."""
    f.dress(c, c, '#141414', dye=dye, cuff=trim)
    g = f.swatch(c, 'wool', dye, big=True)
    t = f.swatch(trim, 'metal')
    if coat:
        sk = f.swatch(c, 'wool', dye, big=True, trim=trim, pattern='folds', edge=(trim, .01))
        f.hieb(g, bot=.42, flare=.08, pad=.016, sleeves=True, gap=.12, trim=sk, belt=f.swatch('#141414', 'leather'), split=True)
    else:
        f.jacket(g, .014, -.08); f.belt(f.swatch('#141414', 'leather'), 1.03, .045, .028)
    f.collar(f.swatch(c, 'wool', dye), .065, .074)
    if pads: f.pauldrons(t, .075, 1)
    if sash: f.sash(f.swatch(sash, 'brocade'))
    if cape: f.cape(f.swatch(cape, 'wool', big=not coat, pattern='folds'), .3, .4)
    f.boots(f.swatch('#161616', 'leather'))


def war(f, c='#2a2624', plate='#4a3c30', kind='leather', dye=0, trim=None, heavy=False, cape=None, fur=None, pelt=False, pattern=None):
    """Institute field kit."""
    f.dress(c, '#2e2a28' if not dye else '#3a3634', '#2a201a', dye=dye)
    g = f.swatch(plate, kind, dye if kind != 'metal' and not trim else 0, big=True, pattern=pattern or ('plate' if kind == 'metal' else 'quilt'))
    f.cuirass(g, .024 if heavy else .018)
    l = f.swatch(plate if kind == 'metal' else '#3e3026', kind)
    t = f.swatch(trim, 'metal') if trim else None
    f.pauldrons(l, .11 if heavy else .09, 3 if heavy else 2, t)
    f.bracers(l); f.greaves(l)
    f.tassets(f.swatch('#3a2c22' if kind != 'metal' else c, 'leather', dye), .7)
    f.belt(f.swatch('#2e221a', 'leather'), 1.03, .055, .04)
    if t: f.emblem(t)
    else: f.sash(f.swatch('#3a2c22', 'leather'), .04)
    if fur:
        r = f.swatch(fur, 'fur', big=True)
        if pelt: f.wolfhood(r, f.swatch('#151515', 'plain'))
        else: f.ruff(r, .06)
        f.mantle(r, .2); f.cape(r, .45, .36, 1.6)
    elif cape: f.cape(f.swatch(cape, 'wool', big=True, pattern='folds'), .35, .4)


def armor(f, plate='#b89048', c='#2a2420', cape='#8a1a1a', dye=0, pad=.03):
    f.dress(c, c, '#3a3028', gloves='#2a2420', dye=dye); f.glove = 'leather'
    g = f.swatch(plate, 'metal', big=True, pattern='plate'); l = f.swatch(plate, 'metal')
    f.cuirass(g, pad, .04, puff=.02)
    f.pauldrons(l, .125, 3)
    f.bracers(l, .016); f.greaves(l, .018)
    f.limb(l, 'uaL', 'faL', .45, .85, .012); f.limb(l, 'thL', 'shL', .5, .92, .014)
    f.tassets(f.swatch('#4a2a20', 'leather', dye), .72); f.emblem(f.swatch('#e0c070' if pad > .04 else cape or '#8a1a1a', 'metal'), .03 if pad > .04 else .04)
    f.belt(l, 1.03, .05, .045); f.collar(l, .06, .08)
    if cape: f.cape(f.swatch(cape, 'wool', dye, big=True, pattern='folds'), .25, .44)


GOLDK = dict(chest=1.06, limbs=1.06)


# ---------------------------------------------------------------- Lykos
@who
def darrowRed():
    f = red(OVERALL, 'Male_Adult_01', '#84381e', weather=.5); f.mark('soot')
    miner(f, '#7a2018', suit=True); f.headband(f.swatch('#8a2a20', 'wool'))
    return f, dict(scale=.95)

@who
def darrowHome():
    f = red(MB, 'Male_Adult_01', '#84381e', weather=.4)
    miner(f, '#7a4a34', '#4a3a30'); f.headband(f.swatch('#8a2a20', 'wool'))
    return f, dict(scale=.95)

@who
def eo():
    f = red(FB2, 'Female_Adult_15', '#9a4020')
    f.dress('#8a6a50', '#5a4030'); g = f.swatch('#8a3a26', 'wool', big=True)
    sk = f.swatch('#7a3424', 'wool', big=True, trim='#c8a070', pattern='folds')
    f.hieb(g, bot=.3, flare=.1, pad=.014, sleeves=True, gap=0, trim=sk, belt=f.swatch('#4a3020', 'leather')); f.hide_legs(.4)
    f.longhair(f.swatch('#8a3a1e', 'fur'), .22)
    return f, dict(scale=.97)

@who
def narol():
    f = red(MB3, 'Male_Adult_05', '#6a3a28', grey=.3, weather=1); f.mark('soot')
    miner(f, '#6a3a2a', '#3e342c'); return f, dict(scale=.96)

@who
def kieran():
    f = red(OVERALL, 'Male_Adult_02', '#7a3018'); miner(f, '#8a4a2a', suit=True); return f, dict(scale=.95)

@who
def loran():
    f = red(MB, 'Male_Adult_06', '#a04a20'); miner(f, '#9a5a30', '#4a3a2c'); return f, dict(scale=.94)

@who
def dago():
    f = red(OVERALL, 'Sports_Male_01', '#5a2a1a', weather=.8); f.mark('soot'); miner(f, '#7a1814', suit=True); return f, dict(scale=.97)

@who
def mother():
    f = red(FB, 'Female_Adult_14', '#7a3a24', grey=.35, weather=.6)
    f.dress('#5a4a40', '#4a3c34'); g = f.swatch('#6a3a2c', 'wool', big=True, pattern='folds')
    f.hieb(g, bot=.2, flare=.1, sleeves=True, gap=0, belt=f.swatch('#3a2a1e', 'leather')); f.hide_legs(.35); f.mantle(f.swatch('#4a3a30', 'knit'), .22)
    return f, dict(scale=.96)

@who
def minerA():
    f = red(OVERALL, 'Male_Adult_08'); miner(f, GREY, dye=1, suit=True); return f, dict(scale=.94, shapes=False)

@who
def redA():
    f = red(MB, 'Male_Adult_20'); miner(f, GREY, '#4a3c32', dye=1); return f, dict(scale=.94, shapes=False)

@who
def redB():
    f = red(FB, 'Female_Adult_02', '#8a3a20')
    f.dress('#6a5a4a', '#4a3c32'); g = f.swatch(GREY, 'wool', 1, big=True, pattern='folds')
    f.hieb(g, bot=.45, flare=.08, sleeves=True, gap=0, belt=f.swatch('#3a2a1e', 'leather')); return f, dict(scale=.96)

# ---------------------------------------------------------------- Grays and others
def gray(f, c='#5c6066', helm=False):
    f.dress('#3a3c40', '#3a3c40', '#1c1c1e', gloves='#222224'); f.glove = 'leather'
    g = f.swatch(c, 'metal', big=True, pattern='plate'); l = f.swatch(c, 'metal')
    f.cuirass(g, .028); f.pauldrons(l, .1, 2); f.bracers(l); f.greaves(l); f.belt(f.swatch('#222224', 'leather'), 1.03, .06, .045)
    if helm: f.helm(l, f.swatch('#101418', 'metal'))

@who
def dan():
    f = person('Military_Male_05', 'Male_Adult_13', '#6a6460', '#8a8a90', weather=1, chest=1.05); gray(f); return f, dict(scale=1.0)

@who
def bridge():
    f = person('Military_Male_05', 'Male_Adult_03', '#8a8a8a', '#8a8a90', grey=.6); gray(f, '#6a6c70'); return f, dict(scale=.98)

@who
def tinpot():
    f = person('Military_Male_05', 'Male_Adult_08'); gray(f, helm=True); return f, dict(scale=1.0, shapes=False)

@who
def crow():
    f = person(MB2, 'Male_Adult_14', None, chest=1.2, depth=1.15, limbs=1.2)
    armor(f, '#2a2a2e', '#151517', cape=None); f.helm(f.swatch('#cfc8b8', 'plain'), f.swatch('#0a0a0a', 'plain'))
    return f, dict(scale=1.25, shapes=False)

@who
def podginus():
    f = person(SUIT, 'Male_Adult_14', '#a05a2a', '#c07030', belly=.06, waist=1.15, depth=1.15)
    uniform(f, '#8a4a24', '#d08850', coat=True, sash='#c8a060'); return f, dict(scale=.98)

@who
def clerk():
    f = person(SUIT, 'Business_Male_03', '#8a5a34', '#c07030'); uniform(f, '#6a4a34', '#c08050', pads=False); return f, dict(scale=1.0)

# ---------------------------------------------------------------- Sons of Ares
@who
def dancer():
    f = red(MB3, 'Male_Adult_07', '#6a2a18', grey=.15, weather=.6, chest=1.06)
    f.dress('#3a3430', '#2e2a28'); g = f.swatch('#4a2e26', 'leather', big=True)
    f.hieb(g, bot=.45, flare=.07, sleeves=True, gap=.2, split=True, belt=f.swatch('#2a201a', 'leather'), trim=f.swatch('#4a2e26', 'leather', big=True, pattern='folds'))
    f.collar(f.swatch('#3a2620', 'leather'), .06, .075); f.boots(f.swatch('#2a201a', 'leather'))
    return f, dict(scale=.98)

@who
def harmony():
    f = red(FB2, 'Female_Adult_08', '#7a2a18'); f.mark('burn')
    war(f, '#2e2a2a', '#5a2a22'); f.longhair(f.swatch('#6a2414', 'fur'), .2); return f, dict(scale=1.0)

@who
def ralph():
    f = red(MB, 'Male_Adult_11', '#8a4020', chest=.95, limbs=.92); miner(f, '#4a3a34', '#2e2a28'); return f, dict(scale=.95)

def masked(f, c):
    miner(f, '#3a2e2a', '#2a2624'); f.hood(f.swatch('#2e2624', 'wool')); f.facemask(f.swatch(c, 'metal'), f.swatch('#0a0a0a', 'plain'))
    return f, dict(scale=.98, shapes=False)

@who
def masked1(): return masked(F(FB2, 'Female_Adult_08'), '#b08a3a')
@who
def masked2(): return masked(F(MB, 'Male_Adult_11'), '#8a2a20')

@who
def mickey():
    f = person(SUIT, 'Male_Adult_04', '#5a2a8a', '#a060e0', limbs=.95)
    uniform(f, '#3a1e5a', '#c0a0e0', coat=True, sash='#8a4ac0', pads=False); return f, dict(scale=1.02)

@who
def evey():
    f = person(FB, 'Female_Adult_08', '#c898a0', '#d080a0')
    f.dress('#c8b0b8', '#c8b0b8', '#a08890'); g = f.swatch('#d8c4cc', 'wool', big=True, pattern='folds')
    f.hieb(g, bot=.15, flare=.1, sleeves=True, gap=0); f.hide_legs(.3); f.wings(f.swatch('#eeeae4', 'fur'))
    return f, dict(scale=.98)

@who
def matteo():
    f = person(SUIT, 'Business_Male_06', '#c08090', '#d080a0', limbs=.95, waist=.95)
    uniform(f, '#5a3a4a', '#e0b0c0', pads=False, sash='#c890a8'); f.paint(f.hands, '#e8e0e0'); f.glove = 'leather'
    return f, dict(scale=1.04)

@who
def bouncer():
    f = person(MB2, 'Male_Adult_14', None, '#c0c0c0', skin='#b8b0b0', k=.5, chest=1.2, depth=1.15, limbs=1.2)
    war(f, '#1e1e22', '#2e2e34', heavy=True); return f, dict(scale=1.2)

@who
def citizen():
    f = person(MB, 'Male_Adult_17', '#3a6a8a'); f.dress(GREY, '#3a3c44', dye=1); f.jacket(f.swatch(GREY, 'wool', 1, big=True)); return f, dict(scale=1.0, shapes=False)

@who
def citizen2():
    f = person(FB, 'Female_Adult_12', '#4a8a5a'); f.dress(GREY, '#3a3c44', dye=1); f.jacket(f.swatch(GREY, 'wool', 1, big=True)); return f, dict(scale=1.0, shapes=False)

# ---------------------------------------------------------------- Golds
D = 'Male_Adult_01'
@who
def darrowSuit():
    f = gold(SUIT, D, BLOND, **GOLDK); uniform(f, '#1a1a20', sash='#7a1a1a'); return f, dict(scale=1.08)

@who
def darrow():
    f = gold(MB, D, BLOND, **GOLDK); war(f, '#26242a', '#3a3230', trim='#a08040', cape='#6a1a16'); return f, dict(scale=1.08)

@who
def darrowFur():
    f = gold(MB, D, '#b88a40', weather=.8, **GOLDK); war(f, '#2a2624', '#3a3230', fur='#d8d4cc'); return f, dict(scale=1.08)

@who
def darrowArmor():
    f = gold(MB, D, BLOND, **GOLDK); armor(f); f.headband(f.swatch('#8a2a20', 'wool')); return f, dict(scale=1.08)

@who
def augustus():
    f = gold(SUIT, 'Male_Adult_03', '#b89a60', **GOLDK); f.mark('scar')
    uniform(f, '#e4e0d6', GILT, coat=True, sash='#8a1a1a'); f.emblem(f.swatch(GILT, 'metal'), .05); f.laurel(f.swatch(GILT, 'metal'))
    return f, dict(scale=1.1)

@who
def cassius():
    f = gold(MB, 'Male_Adult_16', BLOND2, **GOLDK); war(f, '#24304a', '#b8a070', 'metal', trim=GILT, cape='#2a3a6a'); return f, dict(scale=1.08)

@who
def julian():
    f = gold(MB, 'Male_Adult_06', BLOND2); uniform(f, '#24304a', '#c0c4cc', pads=False); return f, dict(scale=1.03)

@who
def sevro():
    f = gold(MB, 'Male_Adult_07', '#8a6a38', chest=.95, limbs=.95); war(f, '#2a2622', '#3a3028', fur='#5a5652'); return f, dict(scale=.94)

@who
def sevroEye():
    f = gold(MB, 'Male_Adult_07', '#8a6a38', chest=.95, limbs=.95, weather=.8); war(f, '#2a2622', '#3a3028', fur='#4a4644'); f.eyepatch(f.swatch('#151515', 'leather')); return f, dict(scale=.94)

@who
def roque():
    f = gold(MB, 'Business_Male_01', '#c8a060', limbs=.96); war(f, '#3a2a2a', '#5a4636', cape='#5a4a3a'); return f, dict(scale=1.04)

@who
def mustang():
    f = gold(FB2, 'Female_Adult_01', BLOND2); war(f, '#2e3a4a', '#8a7a60', 'metal', trim=GILT); f.braid(f.swatch('#c8a050', 'fur')); return f, dict(scale=1.06)

@who
def mustangFur():
    f = gold(FB2, 'Female_Adult_01', BLOND2, weather=.5); war(f, '#3a3040', '#6a5a50', fur='#8a7a70'); f.braid(f.swatch('#c8a050', 'fur')); return f, dict(scale=1.06)

@who
def fitchner():
    f = gold(MB2, 'Male_Adult_05', '#9a8048', belly=.03, waist=1.12, depth=1.1, weather=.8); f.mark('scar')
    armor(f, '#a8843e', '#2a2622', cape='#5a1a16', pad=.05); return f, dict(scale=1.02)

@who
def titus():
    f = gold(MB2, 'Male_Adult_08', '#a07a40', chest=1.18, depth=1.15, limbs=1.2, waist=1.08); war(f, '#2a2220', '#4a3a30', heavy=True); return f, dict(scale=1.2)

@who
def pax():
    f = gold(MB2, 'Male_Adult_14', '#a08050', chest=1.25, depth=1.2, limbs=1.25, waist=1.12); war(f, '#2e3a4a', '#8a8478', 'metal', trim=GILT, heavy=True); return f, dict(scale=1.28)

@who
def antonia():
    f = gold(FB, 'Female_Adult_07', '#b08a48'); war(f, '#3a1e2a', '#4a2a30', trim=GILT, cape='#4a1a2a'); f.longhair(f.swatch('#a07a40', 'fur'), .25); return f, dict(scale=1.07)

@who
def quinn():
    f = gold(FB2, 'Female_Adult_13', '#c8a050'); war(f, '#2a2a30', '#4a3a2e'); return f, dict(scale=1.03)

@who
def lea():
    f = gold(FB, 'Female_Adult_08', '#b89050'); war(f, '#34302c', '#5a4a3a'); f.longhair(f.swatch('#a88048', 'fur'), .2); return f, dict(scale=1.0)

@who
def vixus():
    f = gold(MB, 'Business_Male_06', '#b89050'); war(f, '#1e1e20', '#2e2a2a'); return f, dict(scale=1.06)

@who
def pollux():
    f = gold(MB2, 'Sports_Male_04', '#9a7a48', chest=1.12, limbs=1.12); war(f, '#2e2a26', '#4a4036', heavy=True); return f, dict(scale=1.12)

@who
def priam():
    f = gold(SUIT, 'Male_Adult_20', BLOND); uniform(f, '#e0dcd0', GILT, sash='#7a1a1a'); return f, dict(scale=1.08)

@who
def tactus():
    f = gold(MB, 'Male_Adult_17', '#a8703a', limbs=1.0); war(f, '#2e3a2a', '#4a4030'); return f, dict(scale=1.05)

@who
def tamara():
    f = gold(FB2, 'Female_Adult_04', '#a88848', limbs=.95); war(f, '#2e3a2a', '#4a3e2c', fur='#6a5a48'); return f, dict(scale=1.04)

@who
def jackal():
    f = gold(MB, 'Male_Adult_11', '#c8b080', chest=.94, limbs=.92); war(f, '#1c1c1e', '#2a2828', cape='#1a1a1c'); return f, dict(scale=1.0)

@who
def lilath():
    f = gold(FB, 'Female_Adult_02', '#2a2420', chest=.95, limbs=.92, weather=1); war(f, '#1e1c1c', '#3a3430', fur='#3a3430'); return f, dict(scale=1.02)

@who
def milia():
    f = gold(FB2, 'Female_Adult_14', '#9a7a48', weather=.8); war(f, '#3a342c', '#4a4034', fur='#7a6e60'); return f, dict(scale=1.1)

@who
def nyla():
    f = gold(FB, 'Female_Adult_17', '#d0b070'); war(f, '#5a4a2a', '#6a5a40', fur='#8a8078'); return f, dict(scale=1.0)

@who
def novas():
    f = gold(MB2, 'Male_Adult_10', '#a08040', chest=1.1, limbs=1.1); f.mark('scar'); war(f, '#4a2a5a', '#b09050', 'metal', trim=GILT, heavy=True, cape='#5a2a6a'); return f, dict(scale=1.12)

@who
def apollo():
    f = gold(MB, 'Sports_Male_04', BLOND2, **GOLDK); f.mark('scar'); armor(f, '#c8a050', cape='#6a2a8a'); f.laurel(f.swatch(GILT, 'metal')); return f, dict(scale=1.1)

@who
def mercury():
    f = gold(MB, 'Male_Adult_06', BLOND2); armor(f, '#c8b080', cape='#2a6a8a'); return f, dict(scale=1.0)

@who
def jupiter():
    f = gold(MB2, 'Male_Adult_05', '#c0a060', chest=1.25, depth=1.2, limbs=1.25, waist=1.1); armor(f, '#c8a048', cape='#e0dcd0'); f.laurel(f.swatch(GILT, 'metal')); return f, dict(scale=1.25)

@who
def ceres():
    f = gold(FB, 'Female_Party_01', '#c89040'); armor(f, '#c8a050', cape='#6a7a2a'); return f, dict(scale=1.08)

@who
def clintus():
    f = gold(FSUIT, 'Business_Female_04', '#b0a080', grey=.5); f.mark('scar'); uniform(f, '#2a2a34', GILT, coat=True); return f, dict(scale=1.0)

# ---------------------------------------------------------------- rank and file, dyed per House
@who
def soldier():
    f = gold(MB, 'Male_Adult_20', '#b08a48'); war(f, GREY, '#8a8a8a', dye=1); return f, dict(scale=1.05)

@who
def soldier2():
    f = gold(FB2, 'Female_Adult_12', '#c09a50'); war(f, GREY, '#8a8a8a', dye=1); return f, dict(scale=1.04)

@who
def knight():
    f = gold(MB2, 'Male_Adult_08'); war(f, GREY, '#9a9a9a', 'metal', dye=1, heavy=True, cape=GREY); f.helm(f.swatch('#9a9a9a', 'metal'), f.swatch('#101010', 'plain'), f.swatch(GREY, 'fur', 1))
    return f, dict(scale=1.08, shapes=False)

@who
def howler():
    f = gold(MB, 'Male_Adult_02', '#a08048'); war(f, '#2a2624', '#3a3028', fur='#5e5a56', pelt=True); return f, dict(scale=1.0, shapes=False)

@who
def howler2():
    f = gold(FB, 'Female_Adult_13', '#a08048'); war(f, '#2a2624', '#3a3028', fur='#6e6862', pelt=True); return f, dict(scale=1.02)

@who
def noble():
    f = gold(SUIT, 'Male_Adult_02', BLOND); uniform(f, GREY, GILT, dye=1); return f, dict(scale=1.05, shapes=False)

@who
def noble2():
    f = gold(FSUIT, 'Female_Adult_15', BLOND2); uniform(f, GREY, GILT, dye=1); return f, dict(scale=1.05, shapes=False)

@who
def lancer():
    f = gold(MB, 'Male_Adult_06', BLOND); armor(f, '#b0a080', GREY, cape=GREY, dye=1); return f, dict(scale=1.06, shapes=False)


HERO = {'darrowRed', 'darrowHome', 'darrowSuit', 'darrow', 'darrowFur', 'darrowArmor', 'eo', 'cassius', 'sevro', 'mustang', 'mustangFur', 'augustus', 'fitchner', 'dancer', 'roque', 'jackal'}


def build(n):
    try:
        f, o = R[n](); f.save(n, lo=n not in HERO, **o)
    except Exception:
        import traceback; print('FAILED', n); traceback.print_exc()


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(int(os.environ.get('J', 4))) as p: p.map(build, names)
