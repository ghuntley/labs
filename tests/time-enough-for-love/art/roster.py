# Who wears what. python3 tests/time-enough-for-love/art/roster.py <cache dir> [names...]
import sys, os
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, TORSO, ARMS, LEGS, wsum, sstep

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)
GREY = '#8c8c8c'
HEAD = 'Male_Adult_13'
SANDY = '#7e4a2c'


def lazarus(body, grey=0., weather=.3):
    f = F(body, None if body == HEAD else HEAD)
    f.face(None, hair=None, weather=weather); f.dye_hair(SANDY, grey); f.nose()
    return f


def belt(f, c='#3a2a1e', y=1.0, pad=.02):
    if getattr(f, 'lastskirt', None) is not None: f.belt(f.swatch(c, 'leather'), y, .045, pad); return


def robe(f, color, trim=None, bot=.08, sleeves=True, dye=0, mantle=False):
    f.dress(color, color, dye=dye)
    reg = f.swatch(color, 'wool', dye, big=True); sk = f.swatch(color, 'wool', dye, trim, big=True, pattern='folds')
    f.hieb(reg, bot=bot, flare=.12, sleeves=sleeves, trim=sk, gap=0)
    f.hide_legs(.25)
    if mantle: f.mantle(reg)
    return reg


def doughboy(f, helmet=False, dye=0, c='#6e6446'):
    f.dress(c, c, '#4a3626', dye=dye, flat=.85)
    if dye: f.paint(f.legs, c, flat=.85, dye=dye)
    f.paint((f.y < .46) * f.legs, '#7a7050', flat=.8)  # puttees
    f.coat(c, .74, dye=dye, gap=.04, flare=.04)
    belt(f, '#8a7e5c', 1.0, .03)
    f.collar(f.swatch(c, 'wool', dye), .04, .07)
    if helmet: f.hat('brodie', f.swatch('#55543e', 'plain'))
    else: f.hat('campaign', f.swatch('#7a6c4a'), f.swatch('#4a3a28', 'leather'))
    return f


# ---------------------------------------------------------------- Lazarus
@who
def laz():
    f = lazarus('Male_Adult_08'); f.wear('#6a4a36', '#3a3a40'); belt(f)
    return f, {}

@who
def lazOld():
    f = lazarus('Male_Adult_03', .75, .8); f.wear('#6a645a', '#4a4640', flat=.6)
    return f, dict(scale=.98)

@who
def lazRobe():
    f = lazarus('Male_Adult_08'); robe(f, '#8a6a48', '#5a2a1a', mantle=True); belt(f, '#5a2a1a')
    return f, {}

@who
def lazTrader():
    f = lazarus('Male_Adult_07'); f.wear('#4c5044', '#3a3430')
    return f, {}

@who
def lazCaptain():
    f = lazarus('Pilot_Male_01'); f.wear('#343c4a', '#2a2e36', '#141414')
    return f, {}

@who
def lazWinter():
    f = lazarus('Male_Adult_08'); f.dress('#5a4a3c', '#3a3632', gloves='#3a2e26'); f.glove = 'leather'
    f.parka(f.swatch('#5a4a3c', 'wool', big=True, pattern='quilt'), f.swatch('#b8a890', 'fur'), hood=False)
    belt(f, pad=.07)
    return f, {}

@who
def lazKilt():
    f = lazarus('Business_Male_03'); f.wear('#3a3a34', '#6a6450', '#1a1410')
    f.skirt(f.swatch('#2c5a3a', 'wool', trim='#1c2444', big=True, pattern='tartan'), 1.04, .5, .08, .03, folds=18, amp=.008, follow=.55)
    f.hide_legs(.56 * f.hy / .9)
    belt(f, '#1e1612', 1.02)
    c, e = f.section(f.hy - .08)
    f.dome(f.swatch('#5a4030', 'fur'), np.array([0, f.hy - .1, c[2] + e[2] + .06]), (.08, .09, .035), 0, 3.14, bone='hips', rows=8, cols=14)
    return f, {}

@who
def lazPioneer():
    f = lazarus('Male_Adult_05'); f.wear('#6a5038', '#4a4038', flat=.6); f.boots('#3a2a1e', .36); belt(f)
    f.hat('stetson', f.swatch('#7a6044'), f.swatch('#3a2a1e', 'leather'))
    return f, {}

@who
def lazOveralls():
    f = lazarus('Male_Adult_14'); f.wear('#b8b0a0', '#46505e', '#4a3626')
    front = (f.z > 0) * (f.ax < .13) * (f.y < f.nk - .2) * f.torso
    straps = (np.abs(f.ax - .1) < .025) * f.torso
    low = (f.y < f.hy + .12) * f.torso
    f.paint(np.clip(front + straps + low, 0, 1), '#46505e', flat=.6)
    return f, {}

@who
def lazSuit():
    f = lazarus('Business_Male_02'); f.wear('#4a4640', '#4a4640', '#1a1410')
    f.hat('derby', f.swatch('#26221f'), f.swatch('#141210'))
    return f, {}

@who
def lazDoughboy(): return doughboy(lazarus('Military_Male_05')), {}

@who
def lazTrench():
    f = doughboy(lazarus('Military_Male_05'), True); f.pack(f.swatch('#6a6248'), f.swatch('#5a5440'))
    return f, {}

# ---------------------------------------------------------------- Secundus and Tertius
@who
def ira():
    f = F('Business_Male_01', 'Business_Male_03'); f.dye_hair('#2a2420', .4)
    f.wear('#3e2a2c', '#2a2628', '#1a1414'); f.coat('#3e2a2c', .4, '#a08850', gap=.3); f.chain(f.swatch('#d0a850', 'metal'), .16, .016)
    return f, dict(scale=1.03)

@who
def justin():
    f = F('Business_Male_02', 'Male_Adult_14'); f.face(None, hair=None)
    f.wear('#4a4e5e', '#3a3c48'); f.coat('#4a4e5e', .45, '#8a90a8', gap=.2); f.specs(f.swatch('#b09050', 'metal'))
    return f, dict(scale=.98)

@who
def ishtar():
    f = F('Medical_Female_01'); f.face(None, hair=None); f.wear('#5a8a94', '#d8dcdc', '#d0d0d0', k=.85)
    return f, {}

@who
def galahad():
    f = F('Medical_Male_01'); f.dye_hair('#7a5a30'); f.wear('#7a9ab0', '#e0e0e0', '#d0d0d0', k=.8)
    return f, dict(scale=1.02)

@who
def tech():
    f = F('Medical_Male_02'); f.dress('#c8d0d4', '#c8d0d4', '#a0a8ac', gloves='#a0b0b8', flat=.9); f.glove = 'plain'
    lo, hi = f.head_box(); c = np.array([0, f.eye[1] - .02, (lo[2] + hi[2]) / 2])
    f.dome(f.swatch('#d0d6da', 'plain'), c, (.15, .18, .17), 0, 2.6, rows=12, cols=24)
    f.dome(f.swatch('#1a2a34', 'metal'), c, (.155, .185, .176), .9, 1.9, -1.0, 1.0, rows=6, cols=14)
    f.hair = None
    return f, dict(shapes=False)

@who
def minerva():
    f = F('Business_Female_04'); f.dye_hair('#3a4a6a')
    robe(f, '#8aa8d8', '#d0e0ff', mantle=False)
    return f, {}

@who
def watcher():
    f = F('Business_Male_03', 'Male_Adult_20'); f.face(None, hair=None)
    f.wear(GREY, '#2a2c30', '#141414', dye=1); f.coat(GREY, .45, dye=1)
    return f, dict(shapes=False)

# ---------------------------------------------------------------- tales
@who
def dave():
    f = F('Pilot_Male_01', 'Male_Adult_16'); f.dye_hair('#5a3e24'); f.wear('#262c3a', '#262c3a', '#111111')
    return f, dict(scale=1.03)

@who
def officer():
    f = F('Pilot_Male_01', 'Business_Male_06'); f.face(None, hair=None); f.wear('#22262f', '#22262f', '#111111')
    f.hat('peaked', f.swatch('#e8e8e4'), f.swatch('#c8a040', 'metal'))
    return f, dict(scale=1.02)

@who
def fencer():
    f = F('Medical_Male_02', 'Male_Adult_02'); f.dress('#e4e2dc', '#e4e2dc', '#d8d8d0', gloves='#d8d8d0', flat=.9); f.glove = 'plain'
    lo, hi = f.head_box(); c = np.array([0, f.eye[1] - .03, (lo[2] + hi[2]) / 2 + .01])
    f.dome(f.swatch('#3a3a3c', 'metal'), c, (.115, .16, .15), 0, 2.4, rows=12, cols=20)
    f.hair = None
    return f, dict(shapes=False)

@who
def merchant():
    f = F('Business_Male_04'); f.face(None, hair=None); f.build(belly=.06, waist=1.12)
    robe(f, '#5a3448', '#b08a40', mantle=True); belt(f, '#c09030')
    f.cap(f.swatch('#c8a050'), 'round', f.swatch('#6a2a5a'))
    return f, {}

@who
def robed():
    f = F('Male_Adult_20', 'Male_Adult_04'); f.face(None, hair=None); robe(f, GREY, '#c8b890', dye=1); belt(f)
    return f, {}

@who
def robed2():
    f = F('Female_Adult_14'); f.face(None, hair=None); robe(f, GREY, '#c8b890', dye=1, mantle=True)
    return f, dict(shapes=False)

@who
def noisy():
    f = F('Male_Adult_05'); f.face(None, hair=None); f.wear('#5a5048', '#3e3a36'); f.specs(f.swatch('#222222', 'metal'), f.swatch('#0a0a0a', 'plain'))
    return f, {}

@who
def trader():
    f = F('Male_Adult_07', 'Gardener_Male_01'); f.face(None, hair=None); f.dress('#6a3a2a', '#3a3632', gloves='#3a2e26'); f.glove = 'leather'
    f.parka(f.swatch('#6a3a2a', 'wool', big=True, pattern='quilt'), f.swatch('#d8d0c0', 'fur'), hood=False); belt(f, pad=.07)
    f.cap(f.swatch('#8a7a68', 'fur'), 'fur')
    return f, {}

@who
def cook():
    f = F('Female_Adult_07'); f.face(None, hair=None); f.wear('#a85a40', '#4a4038')
    f.skirt(f.swatch('#e0dcd0'), 1.02, .5, .03, .03, a=(-1.1, 1.1), cols=16, follow=.6)
    return f, {}

@who
def clyde():
    f = F('Male_Adult_06', 'Male_Adult_11'); f.face(None, hair=None); f.wear('#7a6a50', '#4a4a50'); f.boots()
    f.hat('stetson', f.swatch('#a89878'), f.swatch('#4a3a28', 'leather'))
    return f, {}

@who
def duke():
    f = F('Business_Male_04'); f.face(None, hair=None); f.build(belly=.07, waist=1.12); f.wear('#5a4a3a', '#3a3430')
    return f, {}

@who
def zack():
    f = F('Pilot_Male_01', 'Male_Adult_07'); f.face(None, hair=None); f.wear('#4e4c40', '#3a3a34')
    return f, dict(scale=1.02)

@who
def outlaw():
    f = F('Male_Adult_07', 'Male_Adult_20'); f.face(None, hair=None); f.wear('#3a302a', '#2e2a28'); f.boots('#1e1814'); belt(f)
    f.coat('#4a3c30', .4, gap=.5); f.hat('stetson', f.swatch('#2a2420'), f.swatch('#6a5a48'))
    return f, dict(scale=1.04)

@who
def settler():
    f = F('Male_Adult_14', 'Male_Adult_02'); f.face(None, hair=None); f.wear(GREY, '#4a4038', dye=1); f.boots(); belt(f)
    f.hat('stetson', f.swatch('#6a5440'), f.swatch('#3a2a1e', 'leather'))
    return f, {}

@who
def settler2():
    f = F('Female_Adult_14'); f.face(None, hair=None); f.wear(GREY, '#5a4a3c', dye=1)
    f.skirt(f.swatch('#5e4c3c', big=True, pattern='folds'), 1.03, .12, .13, .03); f.hide_legs(.25)
    return f, dict(shapes=False)

@who
def colonist():
    f = F('Male_Adult_08', 'Male_Adult_04'); f.face(None, hair=None); f.wear(GREY, '#5a5048', dye=1)
    return f, dict(shapes=False)

# ---------------------------------------------------------------- 1916
@who
def gramp():
    f = F('Business_Male_03', 'Male_Adult_03'); f.face(None, hair=None, grey=.8, weather=.5); f.nose(.8)
    f.wear('#2e2c2c', '#2e2c2c', '#141210')
    return f, {}

@who
def grampUniform():
    f = F('Military_Male_05', 'Male_Adult_03'); f.face(None, hair=None, grey=.8, weather=.5); f.nose(.8)
    return doughboy(f, c='#3a3e48'), {}

@who
def constable():
    f = F('Business_Male_04', 'Medical_Male_03'); f.face(None, hair=None); f.build(belly=.06, waist=1.1); f.wear('#6a5a48', '#4a4038')
    f.hat('stetson', f.swatch('#8a7a60'), f.swatch('#3a2a1e', 'leather'))
    return f, {}

@who
def smith():
    f = F('Male_Adult_14', 'Business_Male_04'); f.face(None, hair=None); f.build(chest=1.12, limbs=1.15, depth=1.1); f.wear('#8a8070', '#3a3430')
    f.skirt(f.swatch('#4a3426', 'leather'), 1.05, .4, .03, .03, a=(-1.2, 1.2), cols=16, follow=.6, amp=.002)
    return f, dict(scale=1.04)

@who
def lawyer():
    f = F('Business_Male_01', 'Medical_Male_03'); f.face(None, hair=None, grey=.7); f.wear('#2a2c34', '#55565c', '#111111'); f.specs(f.swatch('#b09050', 'metal'))
    return f, {}

@who
def townsman():
    f = F('Business_Male_02', 'Male_Adult_08'); f.face(None, hair=None); f.wear(GREY, '#3a3836', '#141210', dye=1)
    f.hat('derby', f.swatch('#2a2624'), f.swatch('#141210'))
    return f, {}

@who
def townswoman():
    f = F('Business_Female_02'); f.face(None, hair=None); f.wear(GREY, '#3a3440', dye=1)
    f.skirt(f.swatch('#3e3a48', big=True, pattern='folds'), 1.03, .15, .1, .03); f.hide_legs(.25)
    f.hat('straw', f.swatch('#c8b080'), f.swatch('#5a2a3a'))
    return f, dict(shapes=False)

@who
def brian():
    f = doughboy(F('Military_Male_05', 'Medical_Male_03')); f.specs(f.swatch('#b09050', 'metal'))
    return f, {}

@who
def soldier():
    return doughboy(F('Military_Male_05', 'Male_Adult_06'), dye=1, c=GREY), {}

@who
def trench():
    f = doughboy(F('Military_Male_02', 'Male_Adult_11'), True, 1, GREY); f.pack(f.swatch('#6a6248'), f.swatch('#5a5440'))
    return f, {}

@who
def dinky():
    f = doughboy(F('Military_Male_05', 'Male_Adult_02'), True); f.build(chest=.94, waist=.92)
    return f, dict(scale=.95)

HERO = {'laz', 'lazOld', 'lazCaptain', 'lazKilt', 'lazPioneer', 'lazSuit', 'lazTrench', 'ira', 'justin', 'gramp'}


def build(n):
    try:
        f, o = R[n](); f.save(n, lo=n not in HERO, **o)
    except Exception:
        import traceback; print('FAILED', n); traceback.print_exc()


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(int(os.environ.get('JOBS', 3))) as p: p.map(build, names, chunksize=1)
