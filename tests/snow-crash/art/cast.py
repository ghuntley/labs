"""The cast of Snow Crash. python cast.py [name ...]"""
import sys
from multiprocessing import Pool
import numpy as np
from figure import *

CAST = {}


def who(f): CAST[f.__name__] = f; return f


def panels(C, col2, f, m, rough=None): f.dye(m, col2, .7, rough=rough, flat=.7)


def seams(f, C, amt=1.0):
    x, y = C['x'], C['y']
    s = (np.abs(C['ax'] - .1) < .003) & C['body'] & (y > 1.0) & (y < 1.45)
    s |= (np.abs(y - .62) < .003) & C['legs']
    pass


def hiro_base(size=1024):
    f = Fig('Male_Adult_20', 'Sports_Male_03', size)
    # shorten the locks
    for p in (f.hair,):
        top = f.J['eyeL'][1] + .02
        low = p.V[:, 1] < top; p.V[low, 1] = top + (p.V[low, 1] - top) * .35
    return f


@who
def hiro():
    f = hiro_base()
    C = f.suit('#1d1f23', .7, gloves='#151619', shoes='#121214', contrast=.8)
    pads = (C['legs'] & (np.abs(C['y'] - .5) < .07) & C['front']) | (C['arms'] & (np.abs(C['arm'] - .5) < .07)) | (C['arms'] & (C['arm'] < .16))
    pads |= C['torso'] & (((C['ax'] / .14) ** 4 + ((C['y'] - 1.3) / .1) ** 4) < 1) & C['front']
    f.dye(pads, '#26292e', .6, rough=.55, flat=.8); f.bump(pads, .8)
    f.band(1.0, '#0c0c0d', .05)
    f.goggles('#3a4452', h=.042, thick=.012, span=1.35)
    return f


@who
def hirok():
    """Hiro's avatar: black leather kimono."""
    f = hiro_base()
    C = f.suit('#1a1b20', .55, shoes='#0c0c0d', contrast=.7)
    f.paint(C['torso'] & C['front'] & (np.abs(C['x'] - (C['y'] - 1.25) * .45) < .012) & (C['y'] > 1.05), '#3b3d44', rough=.4)
    f.paint(C['torso'] & C['front'] & (np.abs(C['x'] + (C['y'] - 1.25) * .45) < .012) & (C['y'] > 1.25), '#3b3d44', rough=.4)
    f.skirt('#1b1c21', .42, .06, rough=.55); f.band(1.03, '#3a1a1c', .08, grow=.016); f.sleeves(.04, '#1b1c21')
    return f


@who
def yt():
    """Y.T., fifteen: loose, fully covering padded Kourier coverall."""
    f = Fig('Female_Child_01', size=1024, female=True, scale=1.09)
    k = f.k
    # loose, boxy garment
    f.inflate(.024, lambda V, r: np.where((r == 0) | (r == 1) | (r == 3), 1.0, 0) * ss(.08, .2, V[:, 1] / k) * (1 - ss(1.45, 1.58, V[:, 1] / k) * .7))
    C = f.suit('#2a5cb8', .72, gloves='#e07a1e', shoes='#e8e8e8', contrast=.6, flat=.9)
    orange = (C['arms'] & (C['arm'] > .58)) | ((C['arms'] | C['torso']) & (C['y'] > 1.4 - C['ax'] * .25) & (C['y'] > 1.3)) | (C['legs'] & (C['ax'] > .15)) | (C['legs'] & (C['y'] < .3))
    f.dye(orange, '#e07a1e', .6, rough=.72, flat=.9)
    pads = (C['legs'] & (np.abs(C['y'] - .5) < .08) & C['front']) | (C['arms'] & (np.abs(C['arm'] - .5) < .06))
    f.dye(pads, '#23262e', .5, rough=.55, flat=.9); f.bump(pads, 1.2)
    # bar-code visas on the upper arm and thigh
    rng = np.random.default_rng(4)
    for i in range(4):
        cx, cy = .09 + (i % 2) * .05 - (0 if i < 2 else .2), .72 - (i % 2) * .06
        m = C['front'] & C['legs'] & (np.abs(C['x'] - cx) < .03) & (np.abs(C['y'] - cy) < .018)
        f.paint(m, '#e8e8e8')
        bars = rng.random(24) > .45
        bi = np.clip(((C['x'] - cx + .03) / .06 * 24).astype(int), 0, 23)
        f.paint(m & bars[bi] & (np.abs(C['y'] - cy) < .012), '#111111')
    f.label('RADIKS', '#f2f2f2', 0, 1.3, .24, .07)
    f.paint((C['ax'] < .006) & C['front'] & C['torso'], '#c8c8c8')
    f.collar('#e07a1e', .7)
    f.band(f.J['hips'][1] + .1 * k, '#23262e', .04)
    for s in 'LR':
        f.pad('th' + s, .45, 'sh' + s, (.07, .1, .03), '#23262e', out=(1 if s == 'L' else -1, 0, .2))
        f.pad('sh' + s, .05, 'ft' + s, (.1, .11, .05), '#23262e')
    f.goggles('#2a6f8f', dy=.065, h=.034, thick=.01, span=1.2)
    return f


@who
def raven():
    f = Fig('Male_Adult_20', 'Male_Adult_09', 1024, scale=1.14)
    f.bulk(1.22, 0, 1.5)
    C = f.suit('#1a1a1d', .55, gloves=None, shoes='#0d0d0e', contrast=.8)
    seams(f, C, .7)
    f.mustache('#0c0b0b', droop=.05, thick=.006)
    f.tattoo('POOR IMPULSE\nCONTROL', w=.1, h=.03, y=.047)
    f.hair = None
    f.mane('#151314', .6, .2, 30, thick=.035)
    f.goggles('#15161a', h=.045, thick=.016, slit='#6a1010', span=1.35)
    return f


@who
def juanita():
    f = Fig('Female_Adult_07', 'Female_Adult_03', 768, female=True)
    C = f.coords()
    f.dye(C['torso'] | C['arms'], '#23242c', .8, rough=.7, flat=.3)
    f.dye(C['legs'], '#17181c', .8, flat=.6); f.dye(C['feet'], '#111111', .6, flat=.6)
    f.haircol('#0f0d0e')
    return f


@who
def librarian():
    f = Fig('Male_Adult_02', 'Male_Adult_03', 768)
    C = f.coords()
    f.dye(C['torso'] | C['arms'], '#5b6b4a', .9, flat=.4)
    f.dye(C['arms'] & (C['arm'] > .93), '#c9d3dc', .8, flat=.5)
    v = C['torso'] & C['front'] & (C['ax'] < (C['y'] - 1.28) * .45)
    f.dye(v, '#c9d3dc', .6, flat=.5)
    f.paint(v & (C['ax'] < .018), '#6b4a2e')
    f.dye(C['legs'], '#4a4640', .8, flat=.5)
    f.beard('#b8b8b4', .9); f.mustache('#b0b0ac', thick=.009)
    return f


@who
def enzo():
    f = Fig('Business_Male_05', 'Male_Adult_03', 768, scale=1.04)
    C = f.coords(); cl = (C['torso'] | C['arms'] | C['legs']) & (f.skinmask() < .5)
    f.dye(cl & (lum(f.body.tex[..., :3]) < .45), '#1a1c22', 1.0, flat=.6)
    stripes = cl & ((C['x'] * 40 + C['z'] * 14) % 1 < .1)
    f.paint(stripes * .35, '#8a8f9a')
    f.haircol('#2a2a2c', .9)
    return f


@who
def fisheye():
    f = Fig('Business_Male_01', size=768)
    C = f.coords(); f.dye((C['torso'] | C['arms'] | C['legs']) & (lum(f.body.tex[..., :3]) < .5), '#101114', 1, flat=.7)
    f.haircol('#0a0a0a')
    return f


@who
def rife():
    f = Fig('Business_Male_03', 'Business_Male_07', 768, scale=1.05)
    f.bulk(1.2, .09, 1.3)
    C = f.coords(); f.dye((C['torso'] | C['arms'] | C['legs']) & (lum(f.body.tex[..., :3]) < .45), '#6b5a48', 1, flat=.5)
    f.mustache('#4a3524', curl=1, thick=.011, width=.04); f.haircol('#4a3524')
    return f


@who
def da5id():
    f = Fig('Male_Adult_06', 'Male_Adult_02', 768)
    C = f.coords(); f.dye(C['torso'] | C['arms'], '#3c4a5e', .8, flat=.5); f.dye(C['legs'], '#2b2b2e', .8, flat=.5)
    f.beard('#2a1d14', .5)
    return f


@who
def vitaly():
    f = Fig('Male_Adult_10', 'Male_Adult_16', 768)
    C = f.coords(); f.dye(C['torso'] | C['arms'], '#2a2a2a', .9, flat=.6); f.dye(C['feet'], '#151515', .8, flat=.6)
    f.haircol('#c8d040'); f.spikes('#c8d040', 34, .13, .02)
    return f


@who
def swordsman():
    f = Fig('Male_Adult_20', 'Business_Male_02', 768)
    C = f.suit('#1d2233', .7, shoes='#d8d4c8')
    f.paint(C['torso'] & C['front'] & (np.abs(np.abs(C['x']) - (C['y'] - 1.25) * .45) < .015) & (C['y'] > 1.25), '#c8c4b8')
    f.skirt('#2e3038', .72, .1, rough=.8); f.band(1.03, '#6a5a40', .08, grow=.016); f.sleeves(.06, '#222840')
    return f


@who
def cop():
    f = Fig('Police_Male_02', size=768, keep=('helmet', 'equipment'))
    C = f.coords(); f.dye(C['R'] >= 0, '#1c1e23', 1.0, rough=.5, flat=.6)
    for p in f.extra: f.dye(p.g()[2] >= 0, '#1c1e23', 1, rough=.4, flat=.6, part=p)
    return f


@who
def enforcer():
    f = Fig('Male_Adult_10', 'Male_Adult_12', 768, scale=1.05)
    f.bulk(1.12, 0, 1.3)
    C = f.coords(); f.dye((C['torso'] | C['arms']) & (C['y'] > .92), '#2c6e36', .8, rough=.65, flat=.6)
    f.dye(C['legs'], '#1a1a1c', .8, flat=.6); f.dye(C['feet'], '#111111', .8, flat=.6)
    f.label('ENFORCER', '#e8f0e0', 0, 1.33, .3, .06)
    return f


@who
def squeaky():
    f = Fig('Male_Adult_10', 'Male_Adult_12', 768, scale=.93)
    f.bulk(1.25, .02, 1.6)
    C = f.coords(); f.dye((C['torso'] | C['arms']) & (C['y'] > .92), '#2c6e36', .8, rough=.65, flat=.6)
    vest = C['torso'] & (C['y'] > 1.02) & (C['y'] < 1.42) & ((C['ax'] < .15) | (C['y'] < 1.3))
    f.dye(vest, '#1c1e20', .6, flat=.7); f.bump(vest, 1.5)
    f.dye(C['legs'], '#1a1a1c', .8, flat=.6); f.dye(C['feet'], '#111111', .8, flat=.6)
    f.label('ENFORCER', '#e8f0e0', 0, 1.33, .26, .05)
    return f


@who
def lagos():
    f = Fig('Business_Male_03', 'Male_Adult_05', 768)
    f.goggles('#30343a', h=.055, thick=.035)
    f.box((0, f.J['eyeL'][1] + .06, f.J['eyeL'][2] + .03), (.05, .03, .05), '#222222', 'head')
    f.box((0, f.J['eyeL'][1] + .06, f.J['eyeL'][2] + .056), (.015, .015, .005), '#ff2020', 'head', .002)
    f.box((0, 1.25, f.surf(0, 1.25, False) - .06), (.3, .38, .12), '#2a2c30', 'upper', .02)
    for x in (-.1, .1):
        f.box((x, 1.02, f.surf(x, 1.02) + .015), (.09, .1, .05), '#33363b', 'hips')
    f.box((0, 1.25, f.surf(0, 1.25) + .015), (.16, .12, .05), '#33363b', 'upper')
    return f


@who
def jason():
    f = Fig('Business_Male_03', 'Male_Adult_16', 768, scale=1.03)
    f.bulk(1.12, 0, 1.4)
    C = f.coords(); f.dye(C['arms'] | (C['body'] & (C['y'] > .8) & (lum(f.body.tex[..., :3]) < .5)), '#a8502e', 1, flat=.5)
    return f


@who
def mom():
    f = Fig('Female_Adult_09', 'Female_Adult_14', 768, female=True)
    C = f.coords(); f.dye(C['body'] | C['arms'], '#5c5f66', 1, flat=.5)
    return f


@who
def ng():
    f = Fig('Male_Adult_20', 'Business_Male_02', 768, scale=.93)
    C = f.coords(); f.dye(C['torso'] | C['arms'], '#9a8a62', .8, flat=.5); f.dye(C['legs'], '#8a7a56', .8, flat=.5)
    f.haircol('#151515')
    return f


@who
def lee():
    f = Fig('Business_Male_02', size=768, scale=.95); f.haircol('#555555', .7); return f


@who
def suit():
    return Fig('Business_Male_01', 'Business_Male_03', 512)


@who
def fed():
    f = Fig('Business_Male_07', 'Business_Male_03', 512)
    C = f.coords(); f.dye(C['body'] & (C['y'] < .97), '#2a2c30', .8, flat=.5); f.glasses(); return f


@who
def sushik():
    f = Fig('Male_Adult_10', size=768)
    C = f.coords(); f.dye(C['body'] | C['arms'], '#e8e8e8', .8, rough=.5, flat=.6)
    f.dye(C['torso'] & (C['ax'] < .04) & C['front'], '#d02020', .8, flat=.6); f.dye(C['feet'], '#d02020', .8, flat=.6)
    f.haircol('#ff7a1a'); f.spikes('#ff7a1a', 60, .07, afro=True)
    return f


@who
def clint():
    f = Fig('Male_Adult_20', 'Male_Adult_16', 512, scale=1.03); f.bulk(1.1, 0, 1.3)
    C = f.coords(); f.dye(C['arms'] | (C['body'] & (C['y'] > .9)), '#6a4a30', .9, flat=.5); f.dye(C['body'] & (C['y'] <= .9), '#2a3040', .8, flat=.5); return f


@who
def civ():
    return Fig('Male_Adult_05', size=512)


@who
def civ2():
    return Fig('Female_Adult_08', size=512, female=True)


@who
def civ3():
    return Fig('Male_Adult_04', size=512)


@who
def heavy():
    f = Fig('Male_Adult_05', 'Business_Male_07', 512); f.bulk(1.2, .1, 1.2); f.mustache('#3a2a1a', thick=.01); return f


@who
def priest():
    f = Fig('Medical_Male_01', 'Male_Adult_06', 512); f.grime(.5); return f


@who
def falabala():
    f = Fig('Female_Adult_14', size=512, female=True); f.hair = None; f.grime(.55)
    f.haircol(f.skin0 * .8, .8); return f


@who
def thorpe():
    f = Fig('Business_Male_01', 'Male_Adult_05', 512)
    C = f.coords(); f.dye(C['torso'] | C['arms'] | C['legs'], '#121214', .9, flat=.8)
    f.paint(C['front'] & (C['ax'] < .015) & (np.abs(C['y'] - 1.5) < .012), '#eeeeee')
    f.skirt('#1a1a1d', .8, .08, split=False, rough=.8); return f


@who
def nun():
    f = Fig('Female_Adult_09', size=512, female=True)
    C = f.suit('#dfe4e8', .8, shoes='#222222', flat=.9)
    f.hair = None
    e = f.J['eyeL']; c = np.array([0, e[1] + .015, f.J['head'][2] + .015])
    th = np.linspace(.01, 2.3, 12); ph = np.linspace(0, 2 * np.pi, 25)
    G = np.array([[[np.sin(t) * np.sin(p), np.cos(t), np.sin(t) * np.cos(p)] for p in ph] for t in th]) * [.1, .135, .125] + c
    V, T, UV = grid(G); T = outward(V, T, c)
    M = V[T].mean(1) - c
    keep = ~((M[:, 2] > .03) & (M[:, 1] < .045) & (np.abs(M[:, 0]) < .075))
    f.gear.add(V, T[keep], UV, '#1c2030', 'head', .8)
    f.gear.add(V, T[keep][:, ::-1], UV, '#1c2030', 'head', .8)
    return f


@who
def soldier():
    f = Fig('Military_Male_03', size=512, keep=('helmet', 'equipment'))
    for p in [f.body] + f.extra: f.dye(p.g()[2] >= 0, '#3d4a34', .7, flat=.6, part=p)
    return f


@who
def brawler():
    f = Fig('Delivery_Male_01', size=512, scale=1.04); f.bulk(1.2, .12, 1.3); return f


@who
def drifter():
    f = Fig('Male_Adult_05', size=512); C = f.coords()
    f.dye(C['R'] >= 0, '#7a6c50', .8, flat=.5); f.dye(C['hands'], f.skin0, .6); f.grime(.5); return f


@who
def worker():
    f = Fig('Construction_Male_05', size=512); f.grime(.3); return f


@who
def wirehead():
    f = Fig('Construction_Male_05', 'Male_Adult_10', 512); C = f.coords()
    f.dye(C['torso'] | C['arms'] | C['legs'], '#4a4d52', .9, flat=.5); f.dye(C['feet'], '#222222', .8, flat=.6); f.antenna(); return f


@who
def boarder():
    f = Fig('Male_Adult_20', 'Male_Adult_10', 512)
    f.suit('#161618', .4, gloves='#161618'); f.band(.98, '#3a2a1a', .05); return f


@who
def guard():
    f = Fig('Construction_Male_05', size=512); C = f.coords()
    f.dye(C['torso'] | C['arms'] | C['legs'], '#2a4fa0', .9, flat=.6); f.dye(C['feet'], '#222222', .8, flat=.6); return f


@who
def mafia():
    f = Fig('Male_Adult_10', 'Business_Male_05', 512); C = f.coords()
    f.dye(C['torso'] | C['arms'], '#1c1d21', .9, rough=.6, flat=.7)
    f.dye(C['legs'], '#222226', .8, flat=.6); f.dye(C['feet'], '#111111', .8, flat=.6)
    f.label('MAFIA', '#7dff6a', 0, 1.33, .26, .08); return f


@who
def kourier():
    f = Fig('Medical_Male_02', size=512); C = f.coords()
    c = f.body.tex[..., :3]; blue = (c[..., 2] > c[..., 0] * 1.4)
    f.dye(blue & (C['arms'] | (C['legs'] & (C['y'] < .45))), '#f07a12', .8, flat=.5)
    f.goggles('#2a6f8f', dy=.075, h=.036, thick=.012, span=1.2); return f


@who
def eliot():
    f = Fig('Male_Adult_20', 'Male_Adult_10', 512); C = f.coords(); f.dye(C['arms'] | (C['body'] & (C['y'] > .88)), '#c8b890', .8, flat=.5); return f


@who
def usher():
    f = Fig('Female_Adult_08', size=512, female=True); C = f.coords()
    f.dye(C['body'] | C['arms'], '#d8d4e6', .7, flat=.8); f.skirt('#d8d4e6', .7, .07, split=False, rough=.85); return f


def build(n):
    f = CAST[n](); f.save(n, 80 if f.size > 768 else 72, detail=f.size > 512)


if __name__ == '__main__':
    names = sys.argv[1:] or list(CAST)
    with Pool(4) as p: p.map(build, names, 1)
