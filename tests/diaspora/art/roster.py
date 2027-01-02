# Who wears what. python3 tests/diaspora/art/roster.py <cache dir> [names...]
import sys, os, math
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import Fig, B, TORSO, ARMS, LEGS, wsum, sstep, noise, hexc, lum, norm

CACHE = sys.argv[1]
R = {}
def who(f): R[f.__name__] = f; return f
F = lambda b, h=None: Fig(CACHE, b, h)
GREY = '#8c8c8c'


def robe(f, c, trim=None, kind='silk', bot=.1, flare=.1, pattern='folds', belt=None, sleeves=True, pad=.02, gap=0., dye=0, under=None):
    f.dress(under or c, under or c, '#2a2422', dye=dye if not under else 0)
    g = f.swatch(c, kind, dye, big=True, pattern=pattern)
    sk = f.swatch(c, kind, dye, trim=trim, big=True, pattern=pattern, edge=(trim, .01) if trim and gap else None)
    wr = f.J[B['handL'], 0] if sleeves else f.J[B['uaL'], 0] + .06
    f.grow(g, lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < wr - .03) & (P[:, 1] > f.hy - .02), pad)
    if sleeves: f.limb(g, 'faL', 'handL', .35, .92, pad + .004, taper=(.95, 1.35))
    f.skirt(sk, 1.04, bot, flare, pad + .015, gap=gap, follow=.72, rows=12)
    if not gap: f.hide_legs(bot + .15)
    if belt: f.belt(f.swatch(belt, 'metal' if belt == trim else 'leather'), 1.03, .04, pad + .03)
    return g


def suit(f, top, legs, boots='#26262a', trim=None, bot=None, pattern=None, kind='silk', dye=0):
    f.dress(top, legs, boots, dye=dye if bot is None else 0); f.bmat = kind
    g = f.swatch(top, kind, dye, big=True, pattern=pattern)
    wr = f.J[B['handL'], 0]
    f.grow(g, lambda P, W: (wsum(W, TORSO + ARMS) > .5) & (np.abs(P[:, 0]) < wr - .03) & (P[:, 1] > f.hy - .03), .012)
    if bot is not None:
        f.skirt(f.swatch(top, kind, dye, trim=trim, big=True, pattern=pattern), 1.03, bot, .04, .025, gap=0, follow=.75)
    f.collar(f.swatch(trim or top, kind), .05, .07)
    if trim: f.limb(f.swatch(trim, kind), 'faL', 'handL', .8, .9, .018, rows=3)
    return g


@who
def yat():
    # tall and slender, deep black skin, a purple robe
    f = F('Business_Female_01'); f.face('#4a2e22', hair='#120e0c', k=.8)
    f.build(chest=.94, waist=1.04, hips=.92, flat=.035, limbs=.95); f.female = False
    robe(f, '#4a2470', '#b898e0', bot=.08, flare=.09, belt='#b898e0')
    f.collar(f.swatch('#4a2470', 'silk'), .05, .07)
    return f, dict(scale=1.1, legs=1.06)


@who
def orl():
    f = F('Male_Adult_17'); f.face('#9a5c3a', hair='#120e0c', k=.7); f.beard()
    f.build(chest=1.05, waist=1.06)
    robe(f, '#1e3a26', '#d8b050', bot=.12, flare=.1, pattern='threads', belt='#d8b050', under='#1e3a26')
    return f, dict(scale=1.0)


@who
def orl2():
    # ornately clad, of indeterminate age
    f = F('Male_Adult_17'); f.face('#9a5c3a', hair='#1a1412', k=.7, grey=.12); f.beard('#1c1614')
    f.build(chest=1.05, waist=1.06)
    robe(f, '#24402e', '#e0b858', kind='brocade', bot=.1, flare=.12, pattern='diamond', belt='#e0b858', under='#3a2c1c')
    f.cape(f.swatch('#5a3c18', 'brocade', pattern='diamond'), .3, .36, 1.5)
    f.chain(f.swatch('#e0b858', 'metal'), .16, .014)
    return f, dict(scale=1.0)


@who
def pao():
    f = F('Male_Adult_02'); f.face('#a8704c', hair='#1a1410', k=.65)
    suit(f, '#2c4a78', '#23262e', trim='#c8a860', bot=.72, pattern='circuit')
    return f, dict(scale=1.0)


@who
def lia():
    f = F('Female_Adult_07', 'Female_Adult_15'); f.face(None, hair='#5a3a22'); f.eyes('#3a8a4a')
    suit(f, '#b8643a', '#5a4a3c', '#4a3426', trim='#e8d8b8', bot=.55, kind='wool', pattern='folds')
    return f, dict(scale=1.0)


@who
def ele():
    f = F('Female_Adult_07', 'Female_Adult_03'); f.face('#b07c58', hair='#14100e', k=.5)
    suit(f, '#1c8a8a', '#1c3a44', '#18262c', trim='#e8f0f0', pattern='circuit')
    return f, dict(scale=1.0)


@who
def koz():
    f = F('Business_Female_03'); f.face(None, hair='#2a2220', grey=.25)
    suit(f, '#6a6e78', '#33353c', '#1c1c1e', trim='#d8d8d0', bot=.5, kind='wool')
    return f, dict(scale=.94, legs=.95)


@who
def fra():
    f = F('Female_Adult_11'); f.face('#a87454', hair='#1c1410', k=.5)
    robe(f, '#6a2a30', '#c8b8a0', kind='wool', bot=.3, flare=.06, belt='#2a1c1c', under='#3a3030')
    return f, dict(scale=1.0)


@who
def gua():
    f = F('Male_Adult_06'); f.face('#a8704c', hair='#1a1410', k=.6)
    suit(f, '#5a5a3a', '#3a3a30', '#2a2420', trim='#8a7a50', kind='leather', pattern='quilt')
    f.belt(f.swatch('#2a2018', 'leather'), 1.02, .06, .03)
    return f, dict(scale=1.03)


@who
def bri():
    f = F('Female_Adult_12'); f.face('#8a9a7a', hair='#3a6a5a', k=.45)
    robe(f, '#c89a3a', '#3a6a5a', kind='wool', bot=.35, flare=.08, under='#4a5a40')
    return f, dict(scale=1.02)


@who
def kar():
    # an ex-gleisner, flesher-shaped as ever
    f = F('Male_Adult_14'); f.face(None, hair='#6a6a70', grey=.3)
    suit(f, '#5a6068', '#3a3e44', '#222428', trim='#d08040', pattern='panel', kind='leather')
    return f, dict(scale=1.02)


@who
def folk():
    f = F('Male_Adult_07'); f.face('#9a6444', hair='#1a1410', k=.6)
    robe(f, GREY, None, kind='wool', bot=.4, flare=.06, dye=1, under='#4a443c')
    return f, dict(scale=1.0)


@who
def folk2():
    f = F('Female_Adult_07'); f.face('#a06c4c', hair='#241812', k=.6)
    robe(f, GREY, None, kind='wool', bot=.25, flare=.08, dye=1, under='#4a443c')
    return f, dict(scale=1.0)


@who
def child():
    f = F('Male_Child_01'); f.face('#a06c4c', hair='#1a1410', k=.6)
    f.dress('#d8a040', '#4a6a8a', '#6a4a30')
    return f, dict(scale=1.0)


def mannequin(body):
    """A smooth, unclothed form. js/gfx/actors.js gives it metal, fur, glass or shadow."""
    f = F(body); f.hair = None
    if f.raw.female: f.build(chest=.98, waist=1.12, hips=.94, flat=.04)
    f.smooth(8)
    L = lum(f.bimg); f.bimg = np.repeat((.7 + .1 * (L - L.mean()))[..., None], 3, 2); f.bn[..., :2] = .5
    L = lum(f.himg); f.himg = np.repeat(np.clip(.72 + (L - np.median(L)) * .5, .3, .9)[..., None], 3, 2)
    f.bmat = f.glove = f.hmat = 'plain'; f.female = False
    return f


@who
def icon(): return mannequin('Sports_Female_02'), dict(scale=1.05)
@who
def icon2(): return mannequin('Male_Adult_16'), dict(scale=1.0)


def limbs(f, shell, joint, k=1.0, skip=()):
    J = f.J
    for s in 'LR':
        if 'ua' + s not in skip:
            f.orb(joint, J[B['ua' + s]], (.055 * k,) * 3, 'ua' + s)
            f.shell(shell, 'ua' + s, 'fa' + s, .05 * k, .042 * k, .12, .9)
            f.orb(joint, J[B['fa' + s]], (.042 * k,) * 3, 'fa' + s)
            f.shell(shell, 'fa' + s, 'hand' + s, .046 * k, .034 * k, .1, .92, bulge=.2)
            f.shell(joint, 'hand' + s, 'fing' + s, .035, .04, 0, 1, flat=.5, up=(0, 1, 0), n=8)
            f.shell(joint, 'fing' + s, 'fing2' + s, .036, .028, 0, 1.9, flat=.45, up=(0, 1, 0), n=8)
        else:
            f.orb(joint, J[B['ua' + s]], (.06 * k,) * 3, 'ua' + s)
            f.shell(joint, 'ua' + s, 'fa' + s, .03, .025, 0, .3)
        f.orb(joint, J[B['th' + s]], (.075 * k,) * 3, 'th' + s)
        f.shell(shell, 'th' + s, 'sh' + s, .08 * k, .058 * k, .1, .9)
        f.orb(joint, J[B['sh' + s]], (.058 * k,) * 3, 'sh' + s)
        f.shell(shell, 'sh' + s, 'ft' + s, .062 * k, .042 * k, .1, .92, bulge=.2)
        a, t = J[B['ft' + s]], J[B['toe' + s]]
        f.tube(shell, [a + [0, -.04, -.09], a + [0, -.04, -.06], a + [0, -.04, 0], [t[0], .04, t[2]], [t[0], .035, t[2] + .06], [t[0], .03, t[2] + .08]], [.02, .05, .06, .06, .045, .01], 'ft' + s, 10, .65, (0, 1, 0))


def gleisner(body, dark, eye, skip=(), sleek=False):
    f = F('Male_Adult_16'); f.strip(); J = f.J
    sh = f.swatch(body, 'metal' if sleek else 'plain', big=True, pattern='panel')
    jt = f.swatch(dark, 'metal'); gl = f.swatch(eye, 'glow')
    hy, cy, nk = J[0, 1], J[3, 1], J[4, 1]
    f.trunk(jt, [(hy - .12, .04), (hy - .1, .1), (hy, .13), (hy + .08, .1), (cy - .1, .08), (cy, .1)], flat=.7)
    f.trunk(sh, [(hy - .1, .08), (hy - .06, .14), (hy + .03, .155), (hy + .07, .13)], 'hips', flat=.72)
    w = .17 if sleek else .19
    f.trunk(sh, [(hy + .14, .1), (hy + .18, .13), (cy - .05, w * .95), (cy + .05, w), (nk - .06, w * .95), (nk - .02, .1), (nk, .06)], 'chest2', flat=.68)
    f.trunk(jt, [(nk - .04, .045), (nk + .1, .04)], 'neck', flat=1)
    e = f.eye; c = np.array([0, e[1] + .005, e[2] - .08])
    f.orb(sh, c, (.085, .115, .105), 'head', 12, 20, shape=lambda th, ph: 1 - .18 * sstep(1.6, 2.8, th))
    f.dome(jt, c, (.088, .118, .11), 1.25, 1.85, -1.1, 1.1, rows=5, cols=14)
    f.dome(gl, c, (.091, .12, .113), 1.5, 1.6, -.8, .8, rows=2, cols=12)
    f.orb(gl, (0, cy + .02, w * .66), (.025, .025, .012), 'chest2')
    limbs(f, sh, jt, .95 if sleek else 1.08, skip)
    return f


@who
def robot(): return gleisner('#a8a498', '#3a3a38', '#c090ff'), dict(scale=1.0, shapes=False)
@who
def robot1(): return gleisner('#a8a498', '#3a3a38', '#c090ff', ('uaR',)), dict(scale=1.0, shapes=False)
@who
def robot2(): return gleisner('#8a949c', '#30343a', '#ffb050'), dict(scale=1.02, shapes=False)
@who
def karpal(): return gleisner('#c8ccd2', '#2a2e36', '#ff9040', sleek=True), dict(scale=1.03, shapes=False)


@who
def rad():
    """A fleshless skeleton of twigs and branches, the skull carved from a knotted stump."""
    f = F('Male_Adult_16'); f.strip(); J = f.J; r = np.random.default_rng(4)
    wd = f.swatch('#6a5440', 'plain', big=True, pattern='grain'); dk = f.swatch('#4a3a2c', 'plain', pattern='grain')
    eye = f.swatch('#ffd890', 'glow'); hole = f.swatch('#0c0806', 'plain')
    def twig(a, b, rad, bone, n=5, bend=.02, reg=wd):
        a, b = np.asarray(a, float), np.asarray(b, float); o = r.normal(0, bend, 3)
        t = np.linspace(0, 1, n)[:, None]
        f.tube(reg, a + (b - a) * t + np.sin(t * math.pi) * o, np.linspace(rad, rad * .7, n), bone, 6, jit=.15, up=(0, 0, 1))
    for s in 'LR':
        for a, b, k in (('ua', 'fa', .022), ('fa', 'hand', .016), ('th', 'sh', .03), ('sh', 'ft', .024)):
            A, Bp = J[B[a + s]], J[B[b + s]]
            twig(A, Bp, k, a + s); twig(A + [0, .01, .02], Bp + [0, -.01, .015], k * .6, a + s, bend=.03, reg=dk)
            f.orb(dk, A, (k * 1.5,) * 3, a + s, 5, 8)
        H, K = J[B['hand' + s]], J[B['fing' + s]]
        for i in range(4):
            o = np.array([0, 0, (i - 1.5) * .022]); twig(H, K + o, .009, 'hand' + s, 3, .005); twig(K + o, K + o + (K - H) * .9, .008, 'fing' + s, 3, .005)
        A, T = J[B['ft' + s]], J[B['toe' + s]]
        for i in range(4): twig(A, [T[0] + (i - 1.5) * .03, .015, T[2] + .07], .014, 'ft' + s, 4, .01)
        twig(J[B['clav' + s]], J[B['ua' + s]], .018, 'clav' + s)
    hy, cy, nk = J[0, 1], J[3, 1], J[4, 1]
    twig([0, hy - .05, -.04], [0, cy, -.07], .03, 'chest', 8); twig([0, cy, -.07], [0, nk + .1, -.02], .025, 'neck')
    for i in range(6):  # ribs
        y = cy - .16 + i * .05; w = .11 + .04 * math.sin(i / 5 * 2.6)
        for sg in (-1, 1):
            a = np.linspace(0, 2.8, 8); P = np.stack([sg * np.sin(a) * w, y - a * .02, -.07 + (1 - np.cos(a)) * .1], 1)
            f.tube(wd, P, np.linspace(.012, .007, 8), 'chest2' if i > 2 else 'chest', 5, jit=.2)
    for sg in (-1, 1):
        a = np.linspace(0, 2.6, 7); f.tube(wd, np.stack([sg * np.sin(a) * .13, hy + .06 - a * .04, -.05 + (1 - np.cos(a)) * .07], 1), .022, 'hips', 6, jit=.2)
    e = f.eye; c = np.array([0, e[1], e[2] - .08])
    f.orb(wd, c, (.085, .11, .1), 'head', 12, 18, shape=lambda th, ph: (1 - .25 * sstep(1.7, 2.8, th)) * (1 + .06 * np.sin(ph * 7 + th * 5)))
    for sg in (-1, 1):
        f.orb(hole, c + [sg * .035, 0, .085], (.022, .02, .015), 'head'); f.orb(eye, c + [sg * .035, 0, .098], (.008, .008, .006), 'head', 4, 8)
        for i in range(3):
            a = c + [sg * .04, .08, -.02 * i]; b = a + [sg * (.06 + .05 * i), .14 - .03 * i, -.04 * i]
            twig(a, b, .012, 'head', 4, .02, dk); twig((a + b) / 2, b + [sg * .06, .02, .03], .007, 'head', 3, .01, dk)
    f.orb(hole, c + [0, -.06, .075], (.03, .008, .015), 'head')
    return f, dict(scale=1.05, shapes=False)


HERO = {'yat', 'orl', 'orl2', 'pao', 'lia', 'ele'}


def build(n):
    f, o = R[n](); f.save(n, lo=n not in HERO, **o)


if __name__ == '__main__':
    names = sys.argv[2:] or list(R)
    with Pool(3) as p: p.map(build, names)
