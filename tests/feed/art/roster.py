# Who wears what. python3 tests/feed/art/roster.py <cache dir> [names...]
import sys, os, math
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, TORSO, ARMS, LEGS, wsum, sstep

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
GREY = '#8c8c8c'


def F(b, h=None):
    f = Fig(CACHE, b, h)
    # the teenagers get a slight, straight build
    if f.raw.female and b in TEEN: f.build(chest=.97, waist=1.08, hips=.97, flat=.03, limbs=.97)
    elif b in TEEN: f.build(chest=.95, waist=.96, limbs=.95)
    return f


TEEN = {'Male_Adult_06', 'Male_Adult_20', 'Male_Adult_10', 'Female_Adult_14', 'Female_Adult_04', 'Female_Adult_07'}


def soft(d, w): return np.clip((w - np.abs(d)) / .004 + .5, 0, 1).astype(np.float32)
def band(f, y, w=.02): return soft(f.y - y * f.hy / .9, w) * f.top * (f.ax < f.J[B['uaL'], 0] + .02)
def cuff(f, t=.8, w=.03):
    a, b = f.J[B['uaL'], 0], f.J[B['handL'], 0]; return soft(f.ax - (a + (b - a) * t), w) * (f.ax > a + .03)
def side(f): return soft(f.z - f.J[B['thL'], 2], .015) * f.legs * (f.ax > .12)


def titus_():
    f = F('Male_Adult_06'); f.sore(.045, -.07, -.03, .01, .6); return f
def violet_():
    f = F('Female_Adult_14', 'Female_Adult_13')
    for i in range(7):
        a = -1.3 + i * .43; f.sore(math.sin(a) * .05, -.165 + .008 * math.sin(i * 2), -.075 + math.cos(a) * .05, .016, .55, i)
    return f
def link_():
    f = F('Male_Adult_20', 'Male_Adult_02'); f.build(chest=.93, waist=.9, limbs=.92); f.sore(-.05, -.085, -.04, .016, .8); return f
def marty_(): return F('Male_Adult_10', 'Male_Adult_04')
def calista_(): return F('Female_Adult_04', 'Female_Party_01')
def loga_(): return F('Female_Adult_07', 'Female_Party_02')
def quendy_():
    f = F('Female_Adult_04', 'Female_Adult_17'); f.sore(.04, .035, .0, .014, .85); return f

KIDS = {'titus': titus_, 'violet': violet_, 'link': link_, 'marty': marty_, 'calista': calista_, 'loga': loga_, 'quendy': quendy_}
SIZE = {'titus': dict(scale=.97), 'violet': dict(scale=.98), 'link': dict(scale=1.1, legs=1.08), 'marty': dict(scale=.95), 'calista': dict(scale=1.0), 'loga': dict(scale=.97), 'quendy': dict(scale=.96)}
HUE = {'titus': '#2f6fd0', 'violet': '#8a8c90', 'link': '#d8a020', 'marty': '#e0502a', 'calista': '#7fd0e8', 'loga': '#e0409a', 'quendy': '#a8c8f0'}


@who
def titus():
    f = titus_(); f.wear('#2c5fb8', '#2a2e3a', '#e8e8ec'); f.stripe(cuff(f, .55), '#f0f0f0'); f.stripe(band(f, 1.0, .015), '#f0f0f0')
    return f, SIZE['titus']


@who
def titusNeat():
    f = titus_(); f.wear('#dfe6ee', '#3a3c44', '#2a2420', flat=.5)
    return f, SIZE['titus']


@who
def violet():
    # a plain grey wool dress: the avatar's own knit above the waist, a long skirt below
    f = violet_()
    dark = ((f.bimg.mean(-1) < .2) & (f.y > f.hy + .3) & (f.ax < .08)).astype(np.float32)
    f.wear('#77787c', '#3a3a40', '#2a2624', cover=True, contrast=.6, flat=.3)
    f.paint(dark, '#5e5f64', contrast=.3, flat=.8)
    f.paint((f.y > f.hy) * (f.legs > 0) * 1., '#77787c', contrast=.6, flat=.3)
    f.untrim(); f.bmat = 'wool'
    sk = f.swatch('#77787c', 'wool', big=True, pattern='folds')
    f.skirt(sk, 1.065, .36, .06, .012, rows=14, fit=True)
    f.hide_legs(.5, f.hy + .1)
    return f, SIZE['violet']


@who
def violetBed():
    f = violet_(); f.shave(); f.face('#d8b4a4', hair=None, k=.5, sat=.8)
    f.wear('#c8d4dc', '#c8d4dc', '#c8d4dc', flat=.6, cover=True)
    f.sensors(f.swatch('#e8eef4', 'plain'))
    return f, SIZE['violet']


@who
def link():
    f = link_(); f.wear('#c8901c', '#e8e4d8', '#f4f4f4'); f.stripe(cuff(f, .3, .04), '#1c1c22'); f.stripe(side(f), '#c8901c'); f.bmat = 'vinyl'
    return f, SIZE['link']


@who
def marty():
    f = marty_(); f.wear('#e0502a', '#30343c', '#f0f040'); f.stripe(band(f, 1.25, .03), '#20c0b0')
    return f, SIZE['marty']


@who
def calista():
    f = calista_(); f.wear('#9fd8ec', '#f0f4f8', '#c0d0e0'); f.stripe(cuff(f, .85), '#ffffff'); f.bmat = 'vinyl'
    return f, SIZE['calista']


@who
def loga():
    f = loga_(); f.wear('#d83c90', '#3a2a5a', '#f0f0f0', cover=True); f.stripe(band(f, 1.2, .025), '#ffd040')
    return f, SIZE['loga']


def quendy0():
    f = quendy_(); f.wear('#b4c4ec', '#d8dce8', '#e0e0f0'); f.stripe(cuff(f, .85), '#e8a0c0'); return f


@who
def quendy(): return quendy0(), SIZE['quendy']


@who
def quendyLaced():
    # the purchased markings are shown as a neat pattern of small stitches
    f = quendy0()
    for i in range(9):
        a = -1.4 + i * .35; f.sore(math.sin(a) * .052, -.16 - (i % 2) * .025, -.075 + math.cos(a) * .05, .008, .9, i)
    for i, (x, y) in enumerate([(.045, -.04), (.055, -.055), (-.045, -.04), (-.055, -.055), (0, .045), (.02, .05)]): f.sore(x, y, None, .007, .8, i + 20)
    return f, SIZE['quendy']


def gown(n):
    f = KIDS[n](); f.wear('#9cc4cc', '#9cc4cc', '#e0e4e8', flat=.6, cover=True)
    g = f.swatch('#a4c8d0', 'plain', big=True)
    f.coat(g, .42, .05, .016, sleeve=.35)
    return f, SIZE[n]


def slam(n):
    f = KIDS[n](); c = HUE[n]; f.wear(c, c, '#202024', flat=.6, cover=True)
    g = f.swatch(c, 'vinyl', big=True, pattern='quilt')
    f.suit(g, .07, .03, 28)
    w = f.swatch('#f0f0f0', 'vinyl'); f.collar(w, .06, .09)
    lo, hi = f.head_box(); e = f.eye; cz = (lo[2] + hi[2]) / 2
    f.dome(w, np.array([0, e[1] + .01, cz - .01]), (.115, hi[1] - e[1] + .04, (hi[2] - lo[2]) / 2 + .03), 0, 1.45, two=True)
    f.hair = None
    return f, dict(SIZE[n], shapes=False)


def hazmat(n):
    f = KIDS[n](); c = '#e86a14'; f.wear(c, c, '#2a2a2a', flat=.6, cover=True); f.paint(f.hands, '#2a2a2a'); f.glove = 'vinyl'
    g = f.swatch(c, 'vinyl', big=True, pattern='folds'); f.suit(g, .025)
    f.hood(g, open_=.95); f.belt(f.swatch('#d8d8d0', 'metal'), 1.02, .04, .05)
    return f, SIZE[n]


for n in KIDS:
    if n != 'loga': R[n + 'Gown'] = lambda n=n: gown(n)
for n in ('titus', 'link', 'marty', 'loga'): R[n + 'Slam'] = lambda n=n: slam(n)
for n in ('titus', 'violet'): R[n + 'Suit'] = lambda n=n: hazmat(n)


@who
def dad(): return F('Business_Male_03'), dict(scale=1.02)
@who
def mom():
    f = F('Female_Adult_07'); f.wear('#c86a5a', '#e8e0d0', '#8a5a40', cover=True); return f, {}
@who
def bro():
    f = F('Male_Child_01'); f.wear('#40b060'); return f, dict(scale=.95)
@who
def durn():
    f = F('Male_Adult_03'); f.build(chest=.95, waist=.93, limbs=.93)
    f.wear('#6a5a48', '#4a4640', '#3a2c22')
    d = f.swatch('#3a3c40', 'plain'); f.headset(d, f.swatch('#50e0a0', 'glow'))
    f.pack(f.swatch('#8a8478', 'plain'), f.swatch('#2a2a2c', 'metal')); f.straps(f.swatch('#2a2a2c', 'leather'))
    return f, dict(scale=1.0)
@who
def hacker():
    f = F('Male_Adult_05', 'Male_Adult_14'); f.face(None, hair='#c8c0a0', grey=.5, weather=1)
    f.wear('#7a6448', '#5a5044', '#2a2018', flat=.7, contrast=.6); f.bmat = 'wool'
    f.mane(f.swatch('#cfc6a8', 'fur')); f.bowtie(f.swatch('#8a1c24', 'plain'))
    return f, dict(scale=.97)
@who
def cop():
    f = F('Police_Male_02'); f.extra('helmet', 'g0'); f.extra('equipment', 'g1'); return f, dict(scale=1.03, shapes=False)
@who
def cop2():
    f = F('Police_Male_03'); f.extra('equpiment', 'g0'); return f, {}
@who
def guard():
    f = F('Security_Male_01'); f.extra('equipment', 'g0'); return f, {}
@who
def doc(): return F('Medical_Male_01'), {}
@who
def nurse(): return F('Medical_Female_01'), {}
@who
def woman():
    f = F('Business_Female_02'); return f, {}
@who
def clerk(): return F('Male_Adult_17'), {}
@who
def clerkf():
    f = F('Female_Adult_14', 'Female_Adult_05'); f.wear('#20a0a0', '#2a2a30', cover=True); return f, {}
@who
def man(): return F('Male_Adult_05'), {}
@who
def teacher(): return F('Male_Adult_07'), dict(shapes=False)


# passers-by, whose tops take any colour
CROWD = {'kid1': ('Male_Adult_16', None), 'kid2': ('Male_Adult_12', None), 'kid3': ('Male_Adult_09', None), 'kid4': ('Female_Adult_01', None),
         'kid5': ('Female_Adult_07', 'Female_Adult_08'), 'kid6': ('Female_Adult_14', 'Female_Adult_03')}
def extra(b, h):
    f = Fig(CACHE, b, h); f.wear(GREY, dye=1, flat=.3, cover=b in ('Female_Adult_07', 'Female_Adult_14')); return f, dict(shapes=False, scale=.98)
for n, (b, h) in CROWD.items(): R[n] = lambda b=b, h=h: extra(b, h)

HERO = {'titus', 'violet', 'link', 'marty', 'calista', 'loga', 'quendy', 'durn'}


def build(n):
    try:
        f, o = R[n](); f.save(n, lo=False if n in HERO else 2 if n in CROWD or n.endswith('Slam') else True, **o)
    except Exception:
        import traceback; print('FAILED', n); traceback.print_exc()


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(3) as p: p.map(build, names)
