# Who wears what. python3 tests/hyperion/art/roster.py <cache dir> [names...]
import sys, os, math
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, sstep, hexc, lum

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)


def robe(f, color, trim=None, hood=False, mantle=False, sleeves=True, bot=.06, flare=.13, dye=0):
    f.paint(f.all, color, contrast=.7, flat=.6, dye=dye, keep_skin=False); f.boots()
    reg = f.swatch(color, 'cloth', dye, trim)
    plain = f.swatch(color, 'cloth', dye)
    f.skirt(reg, bot=bot, flare=flare); f.hide_legs(.25)
    if sleeves: f.sleeves(plain)
    if mantle: f.mantle(plain)
    if hood: f.hood(plain)
    return plain


def coat(f, color, bot=.5, trim=None, dye=0, gap=.28):
    reg = f.swatch(color, 'cloth', dye, trim)
    f.skirt(reg, top=1.02, bot=bot, flare=.07, gap=gap, follow=.6, amp=.006)
    return reg


@who
def consul():
    f = F('Business_Male_01', 'Male_Adult_07')
    f.tint_head((.93, .86, .8), grey=.25); f.tint_skin((.93, .86, .8))
    red = ((f.bimg[..., 0] > f.bimg[..., 1] * 1.6) & (f.skinm < .5)).astype(np.float32)
    f.paint(red, '#2a2420', keep_skin=False)
    coat(f, '#17171b', .55, '#7a1418')
    f.pads(f.swatch('#a01c1c', 'cloth'), .06, lift=.06, flat=.35, on='clav', inset=-.03)
    f.hat('tricorne', f.swatch('#b8923e', 'cloth'), f.swatch('#e0c070', 'metal'))
    return f, 1.0


@who
def dure():
    f = F('Male_Adult_14'); f.tint_head(grey=.9)
    robe(f, '#1c1b1e', sleeves=False, flare=.1)
    f.tab(f.swatch('#e8e4dc', 'plain')); return f, 1.04


@who
def hoyt():
    f = F('Male_Adult_20'); f.tint_head((.95, .93, .93), sat=.7)
    robe(f, '#1a1a1d', sleeves=False, flare=.1)
    f.tab(f.swatch('#e8e4dc', 'plain')); return f, .99


@who
def kassad():
    f = F('Military_Male_04')
    f.paint(f.all, '#26272b', contrast=.6, flat=.85, keep_skin=False); f.paint(f.hands, '#1a1a1c', keep_skin=False); f.boots('#141414')
    f.brough = .6
    return f, 1.09


@who
def silenus():
    f = F('Business_Male_04'); f.tint_head((1.06, .93, .9), sat=1.15)
    f.paint(f.top, '#3e2450', contrast=.8); f.paint(f.legs, '#2a2230')
    f.widen(1.12, 1.2)
    f.cape(f.swatch('#4e2468'), .35)
    f.hat('beret', f.swatch('#8a1a1e'))
    f.ears(f.swatch('#%02x%02x%02x' % tuple((f.skin * 255).astype(int)), 'plain'))
    return f, .92


@who
def sol():
    f = F('Male_Adult_05'); f.tint_head(grey=.6, beard=True)
    f.paint(f.top, '#6b5a48', contrast=.7, k=.9); f.paint(f.legs, '#3a3632', contrast=.7); f.boots()
    coat(f, '#5e4f40', .62)
    return f, .98


@who
def brawne():
    f = F('Business_Female_01')
    f.paint(f.top, '#4a3a2c', contrast=.8); f.paint(f.legs, '#26262a')
    f.widen(1.1, 1.12)
    coat(f, '#4a3a2c', .5, gap=.35)
    f.brough = .6
    return f, .95


@who
def masteen():
    f = F('Male_Adult_10')
    robe(f, '#5a4630', '#8a7a50', hood=True, mantle=True); return f, 1.12


@who
def bikura():
    f = F('Military_Male_05'); f.tint_head((1.0, .97, .95), sat=.6)
    robe(f, '#8a8a8a', sleeves=True, flare=.1, dye=1); return f, 1.0


@who
def johnny():
    f = F('Male_Adult_02'); f.tint_head(hair='#6a3a1e')
    f.paint(f.top, '#2c3a34', contrast=.8, keep_skin=False); f.paint(f.legs, '#3a3028'); f.boots()
    coat(f, '#2c3a34', .55)
    f.collar(f.swatch('#d8d0c0'), .045, .066)
    return f, .95


@who
def gladstone():
    f = F('Business_Female_02'); f.tint_head(grey=.8, sat=.8)
    f.paint(f.all, '#1e1f26', contrast=.8)
    coat(f, '#1e1f26', .3, '#a08040', gap=.15)
    return f, 1.02


@who
def moneta():
    f = F('Female_Adult_07')
    f.paint(f.all, '#8c8f94', contrast=.6, flat=.5, dye=1); f.brough = .45; f.bmetal = .3
    return f, 1.03


@who
def rachel():
    f = F('Female_Adult_14')
    f.paint(f.top, '#8a8a8a', dye=1); f.paint(f.legs, '#4a443a'); f.boots()
    return f, 1.0


@who
def sarai():
    f = F('Female_Adult_09'); f.tint_head(grey=.45)
    f.paint(f.top, '#8a8a8a', dye=1); f.paint(f.legs, '#3c3a44'); f.boots()
    return f, .98


@who
def lady():
    f = F('Business_Female_04'); f.tint_head(grey=.85, sat=.8)
    robe(f, '#9a9a9a', '#b0a080', sleeves=True, mantle=True, dye=1); return f, 1.0


@who
def man():
    f = F('Male_Adult_07')
    f.paint(f.top, '#8a8a8a', contrast=.7, flat=.5, dye=1); f.paint(f.legs, '#33302c', contrast=.7); f.boots()
    return f, 1.0


@who
def man2():
    f = F('Male_Adult_12')
    f.paint(f.top, '#8a8a8a', contrast=.7, flat=.5, dye=1); f.paint(f.legs, '#33302c', contrast=.7); f.boots()
    return f, 1.0


@who
def gent():
    f = F('Business_Male_02')
    f.paint(f.all, '#8a8a8a', contrast=.6, dye=1)
    return f, 1.0


@who
def elder():
    f = F('Male_Adult_03')
    f.paint(f.all, '#8a8a8a', contrast=.7, flat=.5, dye=1); f.boots()
    coat(f, '#8a8a8a', .45, dye=1)
    return f, 1.0


@who
def billy():
    f = F('Male_Adult_03'); f.tint_head(grey=.6)
    f.widen(1.15, 1.3)
    robe(f, '#5e1a20', '#c8a048', sleeves=True)
    f.mantle(f.swatch('#cfc8b8', 'fur'), .22)
    f.hat('crown', f.swatch('#d0a848', 'metal'))
    return f, .97


@who
def bishop():
    f = F('Business_Male_05')
    f.widen(1.15, 1.3)
    robe(f, '#6a0c10', '#141414', mantle=True, flare=.18)
    f.hood(f.swatch('#4a080c'))
    return f, 1.05


@who
def cultist():
    f = F('Male_Adult_20')
    robe(f, '#8a8a8a', '#111111', hood=True, mantle=True, dye=1); return f, 1.0


@who
def trooper():
    f = F('Military_Male_01')
    f.paint(f.all + f.hands, '#8a8a8a', contrast=.5, flat=.85, dye=1, keep_skin=False); f.boots('#151515')
    f.gear('helmet', '#4a4c50', .4, .4); f.brough = .6
    return f, 1.02


@who
def ouster():
    f = F('Military_Female_01')
    f.paint(f.all + f.hands + f.feet, '#3a4048', contrast=.5, flat=.85, keep_skin=False); f.brough = .4; f.bmetal = .5
    m = f.swatch('#59626c', 'metal'); g = f.swatch('#101820', 'metal')
    f.hat('visor', m, g); f.pads(m, .1, .9, .35)
    for s in 'LR': f.limb(m, 'fa' + s, 'hand' + s, .2, .9); f.limb(m, 'sh' + s, 'ft' + s, .1, .8)
    return f, 1.18


@who
def knight():
    f = F('Military_Male_05')
    f.paint(f.all + f.hands + f.feet, '#6c6e72', contrast=.5, flat=.8, keep_skin=False); f.brough = .45; f.bmetal = .8
    st = f.swatch('#a8acb2', 'metal')
    f.hat('helm', st, f.swatch('#0a0a0a', 'plain')); f.pads(st, .1, 1, .35)
    hy = f.J[0, 1]; nk = f.J[4, 1]
    f.shell(st, nk - .06, hy + .12, .02, bulge=.02, rough=.35, metal=1)
    for s in 'LR':
        f.limb(st, 'ua' + s, 'fa' + s, .3, .9); f.limb(st, 'fa' + s, 'hand' + s, .1, .9)
        f.limb(st, 'th' + s, 'sh' + s, .3, .95); f.limb(st, 'sh' + s, 'ft' + s, .05, .9)
    f.skirt(f.swatch('#9a9a9a', 'cloth', 1, '#c0a040'), top=1.05, bot=.55, flare=.06, pad=.03, gap=.2)
    return f, 1.03


@who
def archer():
    f = F('Military_Male_02')
    f.paint(f.all, '#6a5a40', contrast=.5, flat=.85, keep_skin=False); f.paint(f.legs, '#4a4034', contrast=.5, flat=.85, keep_skin=False)
    f.paint(f.hands, '#4a3424', keep_skin=False); f.boots()
    q = f.swatch('#8a8070', 'quilt', 1)
    hy = f.J[0, 1]; nk = f.J[4, 1]
    f.shell(q, nk - .06, hy + .08, .015, bulge=.01)
    f.skirt(q, top=1.05, bot=.68, flare=.05, pad=.03, gap=.15)
    f.mantle(f.swatch('#5a4a36'), .2)
    return f, 1.03


HERO = {'consul', 'dure', 'hoyt', 'kassad', 'silenus', 'sol', 'brawne', 'johnny', 'masteen'}


def build(n):
    f, s = R[n](); f.save(n, s, lo=n not in HERO)


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(4) as p: p.map(build, names)
