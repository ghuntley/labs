# Who wears what, after the descriptions in the novel. python3 tests/hyperion/art/roster.py <cache dir> [names...]
import sys, os
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, wsum, sstep, lum

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)
GREY = '#8a8a8a'   # neutral cloth that the game dyes


def hang(f, color, kind='cloth', dye=0, trim=None, edge=None, wear=.3, pattern='folds', **k):
    """Cloth for whatever hangs from the waist or shoulders."""
    return f.swatch(color, kind, dye, trim, big=True, pattern=pattern, edge=edge, wear=wear, **k)


def robe(f, color, trim=None, dye=0, belt=None, kind='cloth', wide=True, **k):
    f.cover(color, dye=dye); f.dress(color, color, dye=dye, ldye=dye, flat=.85, contrast=.5, kind=kind)
    plain = f.swatch(color, kind, dye)
    f.robe(hang(f, color, kind, dye, trim), sleeves=plain if wide else None, **k)
    if belt: f.belt(f.swatch(belt, 'leather'), 1.04, .04, .008, sag=.012)
    return plain


def cassock(f):
    c = '#1e1d22'
    f.cover(c); f.dress(c, c, '#141414', flat=.7)
    f.stripe(.01, '#24232a', f.hy, f.nk - .02, relief=.5)
    f.robe(hang(f, c, wear=.25, buttons=('#34333a', 9)), flare=.09)
    f.belt(f.swatch('#18171b'), 1.04, .06, .008)
    f.tab(f.swatch('#e4e0d8', 'plain'), f.swatch('#1a191d'))


def suit(f, color, shirt=None, tie=None, dye=0):
    """Recolour a business suit, keeping or replacing shirt and tie."""
    im = f.bimg; L = lum(im); cloth = (f.skinm < .5) & (f.torso > .5)
    tieM = cloth & ((im.max(-1) - im.min(-1)) > .06) & (f.ax < .06) & (f.z > f.cz)
    white = (L > .42) & cloth & ~tieM
    f.paint(f.all * ~white * ~tieM, color, contrast=.8, flat=.2, dye=dye)
    if shirt: f.paint(white * 1., shirt, contrast=.6)
    if tie: f.paint(tieM * 1., tie, contrast=.6)
    f.boots('#161412', .1)


def jacket(f, color, shirt, legs, boots='#2a201a', **k):
    """Recolour an open jacket (Male_Adult_07 or Male_Adult_05) and the shirt under it."""
    im = f.bimg; mid = (f.torso > .5) & (f.z > f.cz) & (f.skinm < .5)
    inner = mid & (((im[..., 1] > im[..., 0] * .95) & (f.ax < .14)) if f.raw.name == 'Male_Adult_05' else (((im[..., 0] - im[..., 2]) > .08) & (f.ax < .12)))
    f.dress(color, legs, boots, **k)
    f.paint(inner * 1., shirt, contrast=.7, flat=.4)


def bald(f): f.hairm = f.hairm * 0; return f


# ------------------------------------------------------------------ the pilgrims
@who
def consul():
    f = F('Business_Male_01', 'Male_Adult_07')
    f.face('#b98a6a', .6, grey=.6, age=.9, pale=.25, tired=.4)
    c = '#1d1d23'
    suit(f, c, '#e4ded2', '#e4ded2'); f.boots('#121214', .36)
    f.coat(hang(f, c, trim='#7a1618', trimw=.02, wear=.15, buttons=('#b08a40', 5)), .5, .07, .25, .35)
    f.clasp(f.swatch('#d08a20', 'glass'))
    f.epaulettes('#a01c1c')
    f.hat('tricorne', f.swatch('#8a6a34', 'cloth'), f.swatch('#c8a860', 'metal'), tilt=.06)
    return f, dict(scale=1.0)


@who
def dure():
    f = F('Male_Adult_14'); f.face(grey=1, age=.6, sat=.85, tired=.4)
    f.build(chest=.95, waist=.93, limbs=.93)
    cassock(f)
    f.pendant(f.swatch('#b8a070', 'metal'), .2, cross=True, chain=f.swatch('#3a2a20', 'leather'))
    return f, dict(scale=1.04)


@who
def hoyt():
    f = F('Male_Adult_14', 'Male_Adult_20'); f.face('#d8b8a8', .5, sat=.75, tired=1.0, age=.3)
    cassock(f)
    return f, dict(scale=.99)


@who
def kassad():
    f = F('Military_Male_04'); f.face(age=.5, grey=.15)
    f.dress('#232428', '#232428', '#141414', gloves='#1a1a1c', flat=.85, contrast=.6, boot_h=.3)
    f.coat(hang(f, '#222328'), .4, .07, .2, .3)
    f.belt(f.swatch('#121214', 'leather'), 1.0, .045, .01, buckle=f.swatch('#55565a', 'metal'))
    return f, dict(scale=1.09)


def poet(f):
    f.face(hair='#9a9896', ruddy=1.0, age=.6, sat=1.1, brows='#8a8684', throat='#6070a0')
    f.build(chest=1.08, waist=1.2, hips=1.08, depth=1.15, belly=.05)
    f.point_ears(1.2)


@who
def silenus():
    f = F('Male_Adult_14', 'Gardener_Male_01'); poet(f)
    c = '#3e2a4a'
    f.cover(c); f.dress(c, '#2e2830', '#2a1c18', flat=.8, boot_h=.35, cuff='#8a6c3a')
    f.vee(.12, '#b8ac98', .35)
    f.skirt(hang(f, c, trim='#8a6c3a', trimw=.02, wear=.2), 1.03, .74, .04, .01, gap=.05, open_=.1)
    f.belt(f.swatch('#2a1c18', 'leather'), 1.03, .045, .008, buckle=f.swatch('#a88440', 'metal'))
    f.cape(hang(f, '#55306e', trim='#8a6c3a', trimw=.02, wear=.1), .3, .12, clasp=f.swatch('#c8a048', 'metal'))
    f.hat('beret', f.swatch('#8e1c20', 'cloth'), f.swatch('#5a1014'))
    return f, dict(scale=.93, legs=.92)


@who
def satyr():
    f = F('Male_Adult_14', 'Gardener_Male_01'); poet(f)
    f.cover('#5a3e70'); f.dress('#5a3e70', '#4a3626', '#1a1410', flat=.8, boot_h=.12, kind='silk', lkind='fur')
    f.paint(sstep(f.hy + .08, f.hy + .04, f.y) * f.torso, '#4a3626', flat=.8)
    f.strap(.08, '#7e1c20', kind='silk'); f.belt(f.swatch('#a88440', 'metal'), .98, .035, .008)
    fur = f.swatch('#4e3a28', 'fur')
    f.limb(fur, 'thL', 'shL', .12, 1.0, .015, jit=.12, taper=(1.05, 1))
    f.limb(fur, 'shL', 'ftL', 0, .85, .012, jit=.12, taper=(1, .85))
    return f, dict(scale=.93, legs=.92)


@who
def sol():
    f = F('Male_Adult_05'); f.face(grey=.7, age=.6, tired=.3)
    jacket(f, '#6a5846', '#b8ae98', '#3e3a35', '#3a2a20', flat=.5)
    f.coat(hang(f, '#6a5846', wear=.4), .62, .05, .3, .2, top=.98)
    f.glasses(f.swatch('#8a7a60', 'metal'), .021, .019, .0016, 1.0)
    return f, dict(scale=.98)


@who
def brawne():
    f = F('Female_Adult_07', 'Female_Adult_05'); f.face(hair='#1c1614', brows='#1a1412')
    f.build(chest=1.14, waist=1.18, hips=1.04, depth=1.12, limbs=1.22)
    c = '#6a5642'
    f.dress(c, '#4a3a2c', '#2a1e16', flat=.5, boot_h=.35, lkind='cord')
    f.undershirt('#3c3634', -.015, .03)
    f.coat(hang(f, c, wear=.35), .45, .07, .2, .3, top=.98)
    f.belt(f.swatch('#3a2a1e', 'leather'), .99, .045, .01, buckle=f.swatch('#8a8070', 'metal'))
    return f, dict(scale=.95, legs=.93)


@who
def masteen():
    f = F('Male_Adult_14', 'Male_Adult_10')
    p = robe(f, '#5a4630', '#7a8a50', belt='#3a2c1c')
    f.hood(p, .85, .04)
    return f, dict(scale=1.12)


# ------------------------------------------------------------------ the tales
@who
def bikura():
    f = bald(F('Male_Adult_14', 'Business_Male_04'))
    f.face('#c8a878', .8, sat=.8)
    robe(f, GREY, dye=1, flare=.1, wide=False)
    return f, dict(scale=1.0)


@who
def johnny():
    f = F('Business_Male_03', 'Male_Adult_06'); f.face(hair='#7a4024')
    c = '#3a3c42'
    suit(f, c, '#d8d2c6', '#55565c'); f.paint(f.legs, '#26262a'); f.boots('#141414', .3)
    f.coat(hang(f, c, wear=.1, buttons=('#8a8a90', 5)), .48, .06, .3, .5, tails=.06)
    return f, dict(scale=.95)


@who
def gladstone():
    f = F('Business_Female_04', 'Female_Adult_09'); f.face(grey=.85, sat=.8, age=1.0)
    c = '#22232c'
    f.dress(c, c, '#141414', flat=.4)
    f.undershirt('#6a5a52', -.01, .03)
    f.pendant(f.swatch('#b09050', 'metal'), .14, size=.016)
    f.coat(hang(f, c, trim='#a08040', edge=('#a08040', .012), wear=0), .3, .08, .1, .15)
    return f, dict(scale=1.04)


@who
def moneta():
    f = F('Female_Adult_07', 'Female_Adult_13'); f.face(hair='#3a2618')
    f.dress('#8a8a90', '#7c7c84', '#3a3a40', flat=.8, boot_h=.4, kind='silk')
    f.undershirt('#8a8a90', -.02, .02, 'silk')
    f.band(1.0, .035, '#b0b0b8', kind='metal')
    return f, dict(scale=1.04)


@who
def rachel():
    f = F('Female_Adult_15'); f.face(ruddy=.5)
    f.dress('#8a7a5c', '#5a5040', '#3a2c20', flat=.5, boot_h=.3)
    f.band(1.0, .04, '#4a3626', kind='leather')
    f.strap(.035, '#4a3626', kind='leather')
    return f, dict(scale=1.0)


@who
def sarai():
    f = F('Female_Adult_09', 'Female_Adult_02'); f.face(grey=.35, age=.5)
    f.cover('#c8b8a0'); f.dress('#7a3e34', '#3c3a44', '#2a201a', flat=.5)
    f.paint((f.orig > .5) * f.torso * (f.ax < .1), '#c8b8a0', contrast=.5)
    f.paint(f.piece(lambda P: (P[:, 1] > f.nk - .25) & (np.abs(P[:, 0]) < .09)), '#c8b8a0', contrast=.5)   # collar and blouse
    f.robe(hang(f, '#5a3430', wear=0), .35, .08)
    return f, dict(scale=.98)


def crew(f, color, legs, trim):
    f.cover(color); f.dress(color, legs, '#1a1a1c', flat=.8, boot_h=.3)
    f.layer(lambda x, y, z, fr: sstep(.003, -.003, np.abs(np.abs(x) - (f.J[B['faL'], 0] - .1)) - .015), trim, arms=True, relief=.5)
    f.band(1.02, .05, '#1e1e22', kind='leather')
    y = 1.02 * f.hy / .9; f.buttons('#a0a4aa', y, y, 1, r=.02)


@who
def merin():
    f = F('Male_Adult_14', 'Male_Adult_08'); f.face('#c09070', .4)
    crew(f, '#34465e', '#2c3a4e', '#a8b0bc')
    return f, dict(scale=1.0)


@who
def mike():
    f = F('Male_Adult_14', 'Male_Adult_09')
    f.build(chest=1.15, waist=1.25, hips=1.12, depth=1.2, belly=.05, limbs=1.15)
    crew(f, '#8a7030', '#4a4434', '#3a3428')
    return f, dict(scale=.95, legs=.92)


@who
def tyrena():
    f = F('Business_Female_01', 'Business_Female_03'); f.face(hair='#1a1a22', age=.4)
    f.dress('#1e4a3a', '#1c1c22', '#101010', flat=.3, kind='silk')
    tip = np.abs(f.bP[:, 0]).max(); f.paint(f.hands * sstep(tip - .016, tip - .012, f.ax), '#2a7a48', keep_skin=False)
    f.coat(hang(f, '#1e4a3a', 'silk', wear=0), .55, .05, .15, .2)
    return f, dict(scale=1.02)


@who
def bb():
    f = F('Male_Adult_07', 'Male_Adult_11'); f.build(chest=.92, waist=.9, limbs=.9)
    jacket(f, '#6a4a30', '#3e4450', '#2e3036', '#5a3a22', flat=.5, boot_h=.3, kind='leather')
    f.hat('stetson', f.swatch('#b8a888'), f.swatch('#3a2618', 'leather'))
    return f, dict(scale=1.06, legs=1.08)


@who
def theo():
    f = F('Business_Male_03', 'Male_Adult_01'); f.face(hair='#a04a22')
    suit(f, '#2c3444', None, '#6a5a30')
    f.glasses(f.swatch('#2a1a12', 'leather', rough=.3), .025, .019, .003, .55)
    return f, dict(scale=1.0)


@who
def melio():
    f = F('Male_Adult_07', 'Medical_Male_01')
    jacket(f, '#6e6448', '#a89c84', '#4e4636', '#3a2c20', flat=.5, boot_h=.3)
    f.strap(.04, '#4a3626', kind='leather')
    return f, dict(scale=1.0)


@who
def tuk():
    f = F('Male_Adult_14', 'Male_Adult_17'); f.face(age=.4)
    f.cover('#5a6a3a'); f.dress('#5a6a3a', '#4a4030', '#1c1c1c', flat=.6, boot_h=.4)
    f.vest('#4e4030', .2, .03, kind='leather')
    f.strap(.045, '#2e2016', kind='leather'); f.band(1.0, .05, '#2e2016', kind='leather')
    return f, dict(scale=.95)


@who
def bettik():
    f = bald(F('Male_Adult_14', 'Business_Male_04'))
    f.face('#5a78c8', 1.0, eyes='#4a70e0')
    p = robe(f, '#26304e', '#3a4a7a', belt='#1a2038')
    f.cowl(p)
    return f, dict(scale=1.0)


@who
def singh():
    f = F('Medical_Female_02', 'Medical_Female_01'); f.face('#b08060', .6, age=.4)
    return f, dict(scale=1.06)


@who
def doctor():
    f = F('Medical_Male_03'); f.gear('stetoskop', kind='plain')
    return f, dict(scale=1.0)


@who
def stan():
    f = F('Male_Adult_14', 'Male_Adult_13'); f.face(hair='#1e1814', age=.5, ruddy=.5)
    f.build(chest=1.2, waist=1.25, hips=1.1, depth=1.2, belly=.06, limbs=1.3)
    f.cover('#8a7c68'); f.dress('#8a7c68', '#3a342c', '#2a201a', flat=.6)
    f.vest('#4a3424', .25, .02, kind='leather')
    f.buttons('#a08a60', f.hy + .05, f.nk - .28, 4, .03)
    return f, dict(scale=1.06)


@who
def queue():
    f = bald(F('Male_Adult_14', 'Business_Male_04'))
    f.build(chest=1.18, waist=1.12, depth=1.15, limbs=1.3)
    f.cover('#1e1e22'); f.dress('#1e1e22', '#1e1e22', '#121212', flat=.8, boot_h=.3, kind='leather')
    f.band(1.0, .05, '#5a1a1a', kind='leather')
    f.queue(f.swatch('#141010', 'fur'), f.swatch('#8a1a1a', 'silk'))
    return f, dict(scale=.98, legs=.93)


@who
def andil():
    f = F('Female_Adult_07', 'Female_Adult_17'); f.face('#d8d0d8', .6, hair='#c8c8d0')
    f.build(chest=.92, waist=.9, hips=.92, limbs=.88)
    f.dress('#3a4a5a', '#3a4a5a', '#2a3038', flat=.85, kind='silk', lkind='silk')
    f.undershirt('#3a4a5a', -.02, .02, 'silk')
    f.band(1.02, .03, '#8a9aaa', kind='metal')
    return f, dict(scale=1.1, legs=1.1)


@who
def billy():
    f = F('Business_Male_07'); f.face(grey=.5, ruddy=.4, tired=.5)
    f.build(chest=1.15, waist=1.3, hips=1.15, depth=1.25, belly=.08, limbs=1.1)
    c = '#6a1c24'
    f.dress(c, '#2a1a1c', '#1a1410', flat=.9, contrast=.4, kind='silk', cuff='#c8a048')
    f.stripe(.018, '#b08c40', f.hy, f.nk, kind='silk')
    f.strap(.06, '#24243a', kind='silk')
    f.robe(hang(f, c, 'silk', trim='#c8a048', wear=.1, pattern='brocade'), flare=.12)
    f.belt(f.swatch('#3a2418', 'leather'), 1.04, .045, .008, buckle=f.swatch('#c8a048', 'metal'))
    f.pendant(f.swatch('#c8a048', 'metal'), .2, size=.022)
    f.hat('circlet', f.swatch('#d0a848', 'metal'), f.swatch('#a01c1c', 'glass'))
    return f, dict(scale=.97)


@who
def bishop():
    f = F('Male_Adult_14', 'Male_Adult_13'); f.face(grey=.6, age=.5, sat=.8)
    f.build(chest=1.12, waist=1.2, depth=1.15, belly=.04)
    robe(f, '#7a0e12', '#141414', belt='#141414', kind='silk', flare=.18)
    f.stripe(.04, '#18181a', f.hy, f.nk, kind='silk')
    f.hood(f.swatch('#6a0c10'), .85, .05, peak=.06)
    return f, dict(scale=1.08)


@who
def cultist():
    f = F('Male_Adult_14', 'Business_Male_06')
    p = robe(f, GREY, '#111111', dye=1, belt='#141414')
    f.hood(p, .8, .05)
    return f, dict(scale=1.0)


# ------------------------------------------------------------------ supporting players, dyed by the game
@who
def lady():
    f = F('Business_Female_04'); f.face(grey=.6, sat=.85, age=.6)
    robe(f, GREY, '#b0a080', dye=1, kind='silk', flare=.14, belt='#8a7a60')
    return f, dict(scale=1.0)


@who
def woman():
    f = F('Female_Adult_14')
    f.cover(GREY, dye=1); f.dress(GREY, '#34343a', '#1e1a18', dye=1, flat=.6)
    return f, dict(scale=1.0)


@who
def man():
    f = F('Male_Adult_07', 'Male_Adult_16'); f.face(hair='#4a3424')
    f.dress(GREY, '#33302c', dye=1, flat=.6)
    return f, dict(scale=1.0)


@who
def man2():
    f = F('Male_Adult_14', 'Male_Adult_12')
    f.cover(GREY, dye=1); f.dress(GREY, '#33302c', dye=1, flat=.6)
    f.band(1.0, .04, '#3a2c22', kind='leather')
    return f, dict(scale=1.0)


@who
def gent():
    f = F('Business_Male_02')
    f.dress(GREY, GREY, '#161412', dye=1, ldye=1, flat=.3, contrast=.6, boot_h=.1)
    return f, dict(scale=1.0)


@who
def elder():
    f = F('Male_Adult_03'); f.face(age=.5)
    f.dress(GREY, GREY, dye=1, ldye=1, flat=.6)
    f.coat(hang(f, GREY, dye=1), .45, .06, .2, .2)
    return f, dict(scale=1.0)


# ------------------------------------------------------------------ fighters
@who
def trooper():
    f = F('Military_Male_01')
    f.dress(GREY, GREY, '#151515', gloves='#202020', dye=1, ldye=1, flat=.85, contrast=.5, boot_h=.3)
    f.gear('helmet', '#4a4c50', 'plain', .45)
    return f, dict(scale=1.02)


@who
def goonda():
    f = F('Military_Male_04')
    f.build(chest=1.1, limbs=1.12)
    f.dress('#2a2a30', '#26262a', '#121212', gloves='#151515', flat=.85, contrast=.5, boot_h=.3, kind='leather')
    f.helmet('visor', f.swatch('#2a2c30', 'metal', rough=.22), f.swatch('#0a0c10', 'glass'), f.swatch('#3a6ad0', 'glass'))
    return f, dict(scale=1.02)


@who
def ouster():
    f = F('Military_Female_01'); f.build(chest=.95, waist=.9, limbs=.92)
    f.dress('#26292e', '#26292e', '#1a1c20', gloves='#1a1c20', flat=.85, contrast=.5, kind='leather', lkind='leather')
    m = f.swatch('#4a5058', 'metal', rough=.4); pl = f.swatch('#3e444c', 'metal', big=True, pattern='plates', rough=.4)
    f.grow(pl, lambda P, W: (wsum(W, ('chest', 'chest2')) > .6) & (np.abs(P[:, 0]) < .16), .014)
    f.helmet('visor', m, f.swatch('#0c1016', 'glass'), f.swatch('#c03a20', 'glass'))
    f.pads(m, .09, .015, .7, 2)
    f.limb(m, 'faL', 'handL', .2, .9, .01); f.limb(m, 'shL', 'ftL', .1, .85, .012); f.limb(m, 'thL', 'shL', .25, .75, .01)
    return f, dict(scale=1.15, legs=1.1)


@who
def knight():
    f = F('Male_Adult_14')
    f.cover('#5c5e62'); f.dress('#5c5e62', '#5c5e62', '#3a3a3c', gloves='#4a4a4c', flat=.8, contrast=.5, kind='metal', lkind='metal')
    st = f.swatch('#a8acb2', 'metal'); big = f.swatch('#a8acb2', 'metal', big=True)
    f.grow(big, lambda P, W: (wsum(W, ('spine', 'chest', 'chest2')) > .6) & (np.abs(P[:, 0]) < .17), .02, smooth=30,
           puff=lambda V: .02 * np.exp(-((V[:, 1] - f.J[3, 1]) / .12) ** 2) * (V[:, 2] > f.cz))
    f.pads(st, .1, .02, .7, 3)
    f.limb(st, 'uaL', 'faL', .4, .9); f.limb(st, 'faL', 'handL', .12, .92, taper=(1, 1.1))
    f.limb(st, 'thL', 'shL', .35, .92); f.limb(st, 'shL', 'ftL', .08, .92)
    for s in 'LR':
        f.ball(st, f.J[B['sh' + s]] + [0, 0, .06], (.06, .06, .04), 'sh' + s)
        f.ball(st, f.J[B['fa' + s]] + [0, 0, -.05], (.05, .05, .04), 'fa' + s)
    f.helmet('knight', st, f.swatch('#0a0a0a', 'plain'), f.swatch('#c0a040', 'metal'))
    f.skirt(hang(f, '#9a9a9a', dye=1, trim='#c0a040', wear=.5), 1.05, .55, .05, .03, gap=.15, open_=.15)
    f.belt(f.swatch('#3a2a1e', 'leather'), 1.04, .045, buckle=f.swatch('#c0a040', 'metal'))
    return f, dict(scale=1.03)


def gambeson(f, dye):
    c = GREY if dye else '#7a6a50'
    f.cover(c, dye=dye); f.dress(c, '#4a4034', '#3a2a1e', gloves='#4a3424', flat=.85, contrast=.5, boot_h=.35, dye=dye)
    f.build(chest=1.06, waist=1.08, depth=1.08, limbs=1.08)
    q = lambda x, y, z, fr: sstep(.2, 0, np.abs(((x / .045) % 1) - .5)) * (y > f.hy) * (y < f.nk - .05)
    f.layer(q, '#3a342c', k=.45, relief=-1, dye=dye)
    f.skirt(hang(f, c, dye=dye, pattern='quilt', wear=.6), 1.03, .66, .04, .012, gap=.1, open_=.1, amp=.006)
    f.belt(f.swatch('#3a2a1e', 'leather'), 1.03, .045, .01, buckle=f.swatch('#7a7060', 'metal'))
    f.limb(f.swatch('#4a3424', 'leather'), 'faL', 'handL', .45, .92, .008)


@who
def archer():
    f = F('Male_Adult_14', 'Military_Male_04'); gambeson(f, 0)
    f.strap(.04, '#3a2a1e', kind='leather')
    return f, dict(scale=1.03)


@who
def bowman():
    f = F('Male_Adult_14', 'Male_Adult_03'); f.face(grey=.6); gambeson(f, 1)
    f.hood(f.swatch('#6a6a6c', 'metal', pattern='mail', rough=.5), .8, snug=True)
    f.helmet('kettle', f.swatch('#8a8c90', 'metal', rough=.45))
    return f, dict(scale=1.0)


HERO = {'consul', 'dure', 'hoyt', 'kassad', 'silenus', 'sol', 'brawne', 'johnny', 'masteen', 'merin', 'rachel', 'billy'}


def build(n):
    f, o = R[n](); f.save(n, res=1.0 if n in HERO else .625, **o)


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    if len(names) == 1: build(names[0])
    else:
        with Pool(4) as p: p.map(build, names, 1)
