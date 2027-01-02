# Who wears what. python3 tests/left-hand-of-darkness/art/roster.py <cache dir> [names...]
import sys, os
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, TORSO, ARMS, LEGS, wsum

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)

RED, DARK, GOLD, MID = '#8a5538', '#6e4430', '#a8784e', '#94603f'
GREY = '#8c8c8c'


def gethen(body, head, skin=MID, **k):
    """Compact build: deep chest, broad hips, an even line."""
    f = F(body, head)
    f.face(skin, **{a: k.pop(a) for a in ('hair', 'grey', 'sat', 'weather', 'k') if a in k})
    o = dict(chest=1.04, waist=1.1, hips=1.1, depth=1.12, limbs=1.08)
    if f.raw.female: o.update(chest=1.08, waist=1.16, hips=1.0, flat=.03)
    o.update(k); f.build(**o)
    return f


def outfit(f, hieb, shirt='#d8d2c4', legs='#4a4038', trim=None, kind='leather', belt='#3a2a1e', **k):
    f.dress(shirt, legs)
    g = f.swatch(hieb, kind, big=True, dye=k.pop('dye', 0), pattern=k.pop('pattern', None))
    sk = f.swatch(hieb, kind, big=True, trim=trim, pattern='folds', edge=(trim, .015) if trim else None, dye=k.pop('dye2', 0))
    f.hieb(g, trim=sk, belt=f.swatch(belt, 'leather') if belt else None, **k)
    f.collar(f.swatch(shirt, 'knit'), .04, .072)
    return g


def parka(f, coat, fur, legs='#3b342e', goggles=False, pack=None, dye=0, mask=None):
    f.dress(coat, legs, '#2b2420', gloves='#3a2e26'); f.glove = 'leather'
    f.limb(f.swatch(legs, 'wool'), 'thL', 'shL', .1, .95, .02)
    f.limb(f.swatch('#4a3d33', 'fur'), 'shL', 'ftL', .25, 1.0, .025, taper=(1.1, 1.0))
    c = f.swatch(coat, 'wool', dye, big=True, pattern='quilt'); r = f.swatch(fur, 'fur')
    f.parka(c, r)
    f.belt(f.swatch('#3a2a1e', 'leather'), 1.0, .05, .075)
    if goggles: f.goggles(f.swatch('#cfc4ae', 'plain'), f.swatch('#0c0c0c', 'plain'))
    if mask: f.mask(f.swatch(mask, 'knit'))
    if pack: f.pack(f.swatch(pack, 'wool'), f.swatch('#6a5a48', 'fur'))


G = dict(scale=.93, legs=.9)


@who
def genly():
    f = F('Male_Adult_12'); f.face(None, hair=None)
    outfit(f, '#34504f', '#e2ddd2', '#5c5c5e', trim='#9a8458')
    return f, dict(scale=1.0)


@who
def genlyRed():
    f = F('Male_Adult_12'); f.face(None, hair=None)
    outfit(f, '#9a2a24', '#c9b8a0', '#6a2420', kind='wool', bot=.62)
    f.limb(f.swatch('#6a2420', 'wool'), 'thL', 'shL', .15, 1.0, .025, taper=(1, 1.15))
    return f, dict(scale=1.0)


@who
def genlyGrey():
    f = F('Male_Adult_12'); f.face(None, hair=None, weather=1)
    f.build(waist=.94, chest=.97)
    f.dress('#6e6c68', '#5e5c58', '#4a4844')
    f.grow(f.swatch('#77746e', 'wool', big=True), lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < f.J[B['handL'], 0] - .03) & (P[:, 1] > f.hy - .05), .015)
    return f, dict(scale=1.0)


@who
def genlyIce():
    f = F('Male_Adult_12'); f.face(None, hair=None, weather=1)
    parka(f, '#6e3d2c', '#d9d2c6', '#3a3532')
    return f, dict(scale=1.0)


@who
def estraven():
    f = gethen('Male_Adult_10', 'Business_Female_01', DARK, chest=1.06, hips=1.12)
    outfit(f, '#34452f', '#e6e0d2', '#3e3a30', trim='#a88a4a')
    f.chain(f.swatch('#b8bcc4', 'metal'))
    return f, G


@who
def harth():
    f = gethen('Male_Adult_10', 'Business_Female_01', DARK, chest=1.06, hips=1.12)
    outfit(f, '#2c2a2e', '#8a847a', '#26252a', kind='wool', belt='#4a3a2c')
    return f, G


@who
def harthIce():
    f = gethen('Male_Adult_10', 'Business_Female_01', DARK, chest=1.06, hips=1.12, weather=1)
    parka(f, '#3c4a5a', '#8d8478', '#33302e')
    return f, G


@who
def argaven():
    f = gethen('Male_Adult_14', 'Male_Adult_14', RED, belly=.07, waist=1.18, depth=1.2)
    outfit(f, '#e4e0d6', '#efece4', '#c08a2e', kind='wool', belt='#c08a2e', bot=.6)
    f.cap(f.swatch('#d6a62a', 'wool'))
    return f, dict(scale=.9, legs=.9)


@who
def argavenDark():
    f = gethen('Male_Adult_14', 'Male_Adult_14', RED, belly=.07, waist=1.18, depth=1.2)
    outfit(f, '#1e1b1c', '#2a2626', '#1c1a1a', trim='#7a1c18', kind='brocade', belt='#5a1a16')
    return f, dict(scale=.9, legs=.9)


@who
def tibe():
    f = gethen('Male_Adult_20', 'Business_Male_02', '#b08a58', weather=.6)
    outfit(f, '#5a1e2a', '#cfc4b0', '#2e2426', trim='#a88a4a', kind='brocade', bot=.42)
    f.ruff(f.swatch('#d8d0c0', 'fur'), .035)
    return f, G


@who
def faxe():
    f = gethen('Female_Adult_07', 'Female_Adult_05', MID, limbs=1.0, waist=1.08)
    outfit(f, '#8a2a22', '#eeeae2', '#6a5a4a', kind='wool', bot=.4, belt='#6a4a30')
    f.chain(f.swatch('#d0a848', 'metal'), .16, .014)
    return f, dict(scale=.99, legs=.95)


@who
def ashe():
    f = gethen('Female_Adult_08', 'Female_Adult_12', GOLD, limbs=1.0)
    outfit(f, '#6b5a48', '#d8d0c0', '#4a4036', kind='wool', bot=.4)
    f.chain(f.swatch('#d0a848', 'metal'), .16, .014)
    return f, dict(scale=.92, legs=.92)


def orgota(f, hieb, shirt, legs, kind='wool', **k):
    outfit(f, hieb, shirt, legs, kind=kind, bot=.66, **k)
    f.limb(f.swatch(legs, 'wool'), 'thL', 'shL', .1, 1.0, .03, taper=(1, 1.2))
    f.limb(f.swatch(legs, 'wool'), 'shL', 'ftL', 0, .6, .025, taper=(1.2, .9))


@who
def obsle():
    f = gethen('Male_Adult_09', 'Male_Adult_09', GOLD, belly=.09, waist=1.3, chest=1.15, hips=1.2, depth=1.3, limbs=1.2)
    orgota(f, '#3c4f7a', '#b8a888', '#4a4a52', pad=.03, flare=.08)
    return f, dict(scale=.88, legs=.88)


@who
def yegey():
    f = gethen('Female_Adult_07', 'Business_Male_05', MID, limbs=.95, waist=1.05, depth=1.0)
    orgota(f, '#2a6a78', '#e0d8c8', '#2a3a48', kind='brocade', trim='#d8c8a0')
    return f, dict(scale=.97, legs=.95)


@who
def shusgis():
    f = gethen('Male_Adult_14', 'Business_Male_06', RED, belly=.06, waist=1.22, chest=1.14, depth=1.22, limbs=1.15)
    orgota(f, '#8a5a1e', '#d8ccb0', '#5a3a24', pad=.025)
    return f, dict(scale=.93, legs=.9)


@who
def slose():
    f = gethen('Female_Adult_12', 'Male_Adult_06', '#b08458', limbs=.95, waist=1.05)
    orgota(f, '#d8d4c8', '#f0ece4', '#8a8478', trim='#a88a4a')
    return f, dict(scale=.95, legs=.93)


@who
def gaum():
    f = gethen('Female_Adult_07', 'Female_Adult_07', RED)
    orgota(f, '#1f2a44', '#c8c0b4', '#1c2030', kind='leather', trim='#a0a8b8')
    return f, dict(scale=.97, legs=.95)


@who
def elder():
    f = gethen('Male_Adult_14', 'Business_Male_07', RED, grey=.9, hair='#555555')
    outfit(f, '#4a4038', '#a89c88', '#3a342e', kind='wool', bot=.3, sleeves=True, gap=0, split=False)
    f.ruff(f.swatch('#6e6256', 'fur'), .05)
    return f, dict(scale=.92, legs=.9)


@who
def host():
    f = gethen('Female_Adult_14', 'Female_Adult_14', GOLD, belly=.07, waist=1.3, hips=1.2, depth=1.25, limbs=1.15)
    outfit(f, '#7a5a2a', '#cfc0a0', '#4a3a2a', kind='wool', bot=.45, pad=.025)
    return f, dict(scale=.93, legs=.9)


@who
def folk():
    f = gethen('Male_Adult_20', 'Male_Adult_10', RED)
    outfit(f, GREY, '#cfc8ba', '#3e3832', kind='wool', dye=1, dye2=1)
    return f, G


@who
def folk2():
    f = gethen('Female_Adult_08', 'Medical_Female_01', GOLD)
    outfit(f, GREY, '#cfc8ba', '#3e3832', kind='wool', dye=1, dye2=1)
    return f, G


@who
def folk3():
    f = gethen('Male_Adult_10', 'Medical_Male_01', MID)
    outfit(f, GREY, '#b8b0a0', '#3e3832', kind='leather', dye=1, dye2=1, sleeves=True)
    return f, G


@who
def youth():
    f = gethen('Female_Adult_12', 'Female_Adult_02', RED, limbs=1.0)
    outfit(f, GREY, '#e0dace', '#3e3832', kind='wool', dye=1, dye2=1, bot=.58)
    return f, dict(scale=.92, legs=.93)


@who
def robed():
    f = gethen('Male_Adult_20', 'Male_Adult_20', RED)
    f.dress(GREY, GREY)
    g = f.swatch(GREY, 'wool', 1, big=True, pattern='folds')
    f.grow(g, lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < f.J[B['handL'], 0] - .03) & (P[:, 1] > f.hy - .02), .025)
    f.skirt(g, 1.02, .08, .14, .04, follow=.7); f.hide_legs(.25)
    f.hood(g, deep=.03); f.mantle(g, .3)
    return f, G


@who
def guard():
    f = gethen('Male_Adult_10', 'Male_Adult_09', MID, chest=1.1)
    outfit(f, GREY, '#5a5650', '#34343a', kind='wool', dye=1, dye2=1, sleeves=True, bot=.6, pattern='quilt')
    f.cap(f.swatch('#3a3a40', 'fur'))
    return f, G


@who
def trekker():
    f = gethen('Male_Adult_10', 'Female_Adult_08', MID)
    parka(f, GREY, '#cfc6b8', dye=1, goggles=True, pack='#5a4a3a', mask='#4a4440')
    return f, dict(G, shapes=False)


@who
def child():
    f = F('Male_Child_02'); f.face(RED)
    f.dress(GREY, '#4a4038', dye=1)
    f.skirt(f.swatch(GREY, 'wool', 1), 1.02, .6, .05, .02, gap=.1)
    return f, dict(scale=1.0)


@who
def heohhew():
    f = F('Female_Adult_03'); f.face(None, hair='#1a1410')
    outfit(f, '#c8ccd4', '#e8eaee', '#8a909a', kind='wool', sleeves=True, bot=.6, belt='#6a7078', trim='#5a7aa0')
    return f, dict(scale=1.04)


@who
def envoy():
    f = F('Male_Adult_20', 'Male_Adult_04'); f.face(None, hair=None)
    outfit(f, GREY, '#e8eaee', '#6a7078', kind='wool', sleeves=True, bot=.6, belt='#4a5058', dye=1, dye2=1)
    return f, dict(scale=1.02)


HERO = {'genly', 'genlyIce', 'estraven', 'harth', 'harthIce', 'argavenDark', 'faxe', 'tibe'}


def build(n):
    f, o = R[n](); f.save(n, lo=n not in HERO, **o)


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(4) as p: p.map(build, names)
