# Who wears what. sh fetch_cast.sh <cache dir>, then
# python3 tests/jumper/art/roster.py <cache dir> [names...]
import sys, os, math
from multiprocessing import Pool
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, TORSO, ARMS, HANDS, wsum, lum, arr, remap, sstep, REG

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)
GREY = '#8c8c8c'


def cloth(f, region):
    """The part of a region that is fabric rather than bare skin."""
    a = f.bimg; ch = a / (a.sum(-1, keepdims=True) + 1e-3); fc = f.skin / f.skin.sum()
    d = np.linalg.norm(ch - fc, axis=-1); rel = lum(a) / (lum(f.skin) + 1e-3)
    skin = (1 - sstep(.025, .05, d)) * sstep(.45, .65, rel) * (1 - sstep(1.25, 1.5, rel))
    return np.clip(region, 0, 1) * (1 - ndimage.gaussian_filter(skin, 2))


def wear(f, top=None, legs=None, dye=0, k=1.0, flat=.15):
    if top: f.paint(cloth(f, f.top), top, k=k, contrast=.9, flat=flat, dye=dye)
    if legs: f.paint(cloth(f, f.legs), legs, k=k, contrast=.9, flat=flat)


def gear(f, which='equipment'):
    P, N, UV, W = f.raw.extra(which)
    im = f.raw.image('extra', which=which, size=256)
    if im is None or not len(P): return
    reg = f'g{f.gsw}'; f.gsw += 1
    f.put(reg, arr(im)); f.add(P, N, remap(UV, reg), W, 'leather')


def glasses(f, color='#2a1c16', r=.026):
    """Round frames in front of the eyes."""
    reg = f.swatch(color, 'leather'); e = f.eye
    near = f.hP[(np.abs(f.hP[:, 1] - e[1]) < .012) & (np.abs(np.abs(f.hP[:, 0]) - abs(e[0])) < .015)]
    z = near[:, 2].max() + .012; ex = abs(e[0]) + .003
    for s in (1, -1):
        ring = [(s * ex + math.cos(a) * r * 1.1, e[1] - .002 + math.sin(a) * r * .92, z - .006 * (s * math.cos(a))) for a in np.linspace(0, 2 * math.pi, 21)]
        f.tube(reg, ring, .0032, 'head', 6, up=(0, 0, 1))
        f.tube(reg, [(s * (ex + r * 1.1), e[1] + .006, z - .006), (s * .074, e[1] + .008, e[2] - .03), (s * .076, e[1], e[2] - .1)], .0025, 'head', 5)
    f.tube(reg, [(-ex + r * 1.1, e[1] + .004, z + .005), (0, e[1] + .01, z + .01), (ex - r * 1.1, e[1] + .004, z + .005)], .0028, 'head', 5)


def bag(f, color):
    """A cloth hood over the whole head with a dark slit for the eyes."""
    reg = f.swatch(color, 'wool', dye=1, big=True, pattern='folds'); dark = f.swatch('#0a0a0a', 'plain')
    f.hood(reg, open_=.0001)
    e = f.eye; P = f.parts[-2]['P']
    z = P[(np.abs(P[:, 1] - e[1]) < .02) & (np.abs(P[:, 0]) < .03)][:, 2].max()
    ang = np.linspace(-.45, .45, 9); R_ = .13
    G = np.array([np.stack([np.sin(ang) * R_, np.full(9, y), z - R_ + .006 + np.cos(ang) * R_], 1) for y in (e[1] + .014, e[1] - .012)])
    f.grid(G, dark, 'head', flip=True, two=False)


def plainfolk(name, body, head=None, scale=1.0, **k):
    def make():
        f = F(body, head)
        if 'face' in k: f.face(**k['face'])
        if 'build' in k: f.build(**k['build'])
        wear(f, k.get('top'), k.get('legs'), k.get('dye', 0))
        if k.get('gear'): gear(f)
        if k.get('glasses'): glasses(f, k['glasses'])
        return f, dict(scale=scale)
    R[name] = make


@who
def davy():
    f = F('Male_Adult_06'); f.face(None, hair='#6a4a30'); f.build(chest=.95, waist=.95, limbs=.95)
    wear(f, '#3d5a78')
    return f, dict(scale=.97)


@who
def davySuit():
    f = F('Business_Male_03', 'Male_Adult_06'); f.face(None, hair='#6a4a30'); f.build(chest=.95, waist=.95, limbs=.95)
    return f, dict(scale=.97)


@who
def davyLinen():
    f = F('Business_Male_06', 'Male_Adult_06'); f.face(None, hair='#6a4a30'); f.build(chest=.95, waist=.95, limbs=.95)
    wear(f, '#d8ccb0', '#cbbd9e')
    return f, dict(scale=.97)


@who
def millie():
    f = F('Female_Adult_05'); f.face(None, hair='#1c1614'); wear(f, '#b8862e'); glasses(f)
    return f, dict(scale=1.0)


@who
def mom():
    f = F('Female_Adult_14'); f.face(None, hair='#d8d6d2'); f.build(waist=.95, limbs=.95); wear(f, '#5a6e8c')
    return f, dict(scale=1.0)


@who
def dad():
    f = F('Delivery_Male_01'); f.build(waist=1.12, belly=.05); wear(f, '#6a4a3a', k=.75)
    return f, dict(scale=1.0)


@who
def cox():
    f = F('Business_Male_01', 'Male_Adult_20'); f.build(chest=1.14, waist=1.1, depth=1.12, limbs=1.15); wear(f, '#2c3038')
    return f, dict(scale=1.07)


@who
def bob():
    f = F('Business_Male_05', 'Male_Adult_08'); wear(f, '#1c1424', '#141018')
    f.cape(f.swatch('#7a1424', 'brocade', big=True, pattern='folds'), bot=.3, width=.4)
    return f, dict(scale=1.03)


@who
def captor():
    f = F('Male_Adult_07'); f.paint(f.top, '#4a4a48', flat=.5); f.paint(f.legs, '#3a3a36', flat=.5); bag(f, '#8c8c8c')
    return f, dict(scale=1.0, shapes=False)


plainfolk('leo', 'Business_Male_04', scale=1.0)
plainfolk('prof', 'Male_Adult_13', glasses='#3a2a20')
plainfolk('matar', 'Business_Male_06', 'Wood_Male_01', top='#4a4a44', legs='#3a3a34')
plainfolk('wash', 'Male_Adult_07', 'Male_Adult_13', top='#5a4a3a', legs='#33343a', build=dict(waist=1.15, belly=.06, chest=1.08), scale=1.02)
plainfolk('walt', 'Male_Adult_03')
plainfolk('lionel', 'Male_Adult_02', top='#8a9a8a')
plainfolk('jp', 'Male_Adult_05')
plainfolk('rob', 'Male_Adult_16')
plainfolk('sue', 'Female_Adult_01')
plainfolk('teach', 'Business_Female_02')
plainfolk('thug', 'Male_Adult_18')
plainfolk('bully', 'Male_Adult_11', build=dict(chest=1.1, limbs=1.1), scale=1.03)
plainfolk('clerk', 'Male_Adult_14')
plainfolk('hustle', 'Male_Adult_10')
plainfolk('gent', 'Business_Male_05')
plainfolk('suit', 'Business_Male_03', top='#4a4038')
plainfolk('agent', 'Business_Male_01', 'Male_Adult_08', top='#23252b', legs='#23252b')
plainfolk('lady', 'Female_Adult_09')
plainfolk('clerkf', 'Business_Female_04')
plainfolk('boss', 'Business_Female_01', top='#4a6a5a')
plainfolk('girl', 'Female_Adult_15')
plainfolk('girl2', 'Female_Adult_14', top='#7a5a7a')
plainfolk('nurse', 'Medical_Female_01')
plainfolk('doc', 'Medical_Male_01')
plainfolk('cop', 'Police_Male_03', gear=True)
plainfolk('guard', 'Security_Male_01', gear=True)
plainfolk('pilot', 'Pilot_Male_01')
plainfolk('captain', 'Pilot_Male_03')
plainfolk('local', 'Wood_Male_01')
plainfolk('local2', 'Male_Adult_17', top='#8a7a66')
plainfolk('man', 'Male_Adult_08')
plainfolk('man2', 'Male_Adult_20')
plainfolk('jumper', 'Male_Adult_10', top=GREY, dye=1)
plainfolk('jumperF', 'Female_Adult_12', top=GREY, dye=1)

HERO = {'davy', 'davySuit', 'davyLinen', 'millie', 'mom', 'dad', 'cox', 'matar'}


def build(n):
    f, o = R[n](); f.save(n, lo=n not in HERO, **o)


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(3) as p: p.map(build, names, chunksize=1)
