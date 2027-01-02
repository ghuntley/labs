# Animals sculpted from blended distance fields. Bodies face +z and stand on y=0.
# Each head is its own model around the neck pivot, recorded on the body as mark 'neck'.
import math
import numpy as np
from kit import Model, Mat
from sculpt import Sculpt, col, mix, ss, noise, fbm, v3

pi, sin, cos = math.pi, math.sin, math.cos
REG = {}
def model(f): REG[f.__name__] = f; return f

def grain(P, f=20, a=.25): return (1 - a / 2 + a * fbm(P, f, 3))[:, None]
def solid(c, f=20, a=.2): return lambda P, N: col(c) * grain(P, f, a)
def eye(m, x, y, z, r, c='#0c0a08', iris=None):
    for s in (-1, 1):
        m.mat(c, .08).ball(s * x, y, z, r, 12)
        if iris: m.mat(iris, .1).ball(s * (x + r * .35), y, z + r * .45, r * .7, 10); m.mat(c, .08).ball(s * (x + r * .5), y, z + r * .62, r * .45, 8)
def hoof(m, x, z, r, h, c='#2a2420'): m.mat(c, .5).lathe([(r, 0), (r * 1.02, h * .3), (r * .8, h), (r * .5, h * 1.05)], 12, (x, 0, z))

# ------------------------------------------------------------------ sheep
WOOL = '#d9d2c2'
def wool(P, N):
    n = fbm(P, 14, 3); dirt = ss(.55, .3, P[:, 1])
    c = mix(WOOL, '#a89878', np.clip(dirt * .6 + (n - .5) * .8, 0, 1))
    return c * (.6 + .6 * noise(P, 13))[:, None]
def fleece(amp=.03, f=13): return lambda P: (noise(P, f) - .5) * amp + (noise(P, f * 2.3, 3) - .5) * amp * .5

@model
def sheep():
    m = Model('sheep'); s = Sculpt(.01, 6000, .08)
    s.ell((0, .6, 0), (.27, .27, .48)).ell((0, .61, -.3), (.27, .27, .27)).ell((0, .6, .28), (.25, .26, .25)).ell((0, .53, 0), (.25, .2, .4))
    s.cone((0, .64, .35), (0, .78, .5), .2, .14)
    s.cone((0, .66, -.52), (0, .5, -.6), .06, .045, .04)
    for x in (.14,):
        for z in (.3, -.32): s.cone((x, .5, z), (x, .36, z), .1, .065, .05, both=True)
    s.disp = fleece()
    m.sculpt(s, wool, .95, 1)
    for x in (.14, -.14):
        for z in (.3, -.32):
            m.mat('#1e1a18', .8).tube([(x, .42, z), (x, .3, z), (x, .18, z + .005), (x, .06, z)], .03, 10, radii=[.05, .04, .03, .028])
            m.ball(x, .2, z + .005, .036, 10); hoof(m, x, z + .01, .04, .06)
    m.mark('neck', 0, .78, .5); m.mark('panel', .27, .62, 0)
    return m.finish(dist=.25)

@model
def sheep_h():
    m = Model('sheep_h'); s = Sculpt(.006, 2600, .03)
    s.cone((0, -.03, -.06), (0, .08, .08), .1, .085)
    s.ell((0, .12, .12), (.085, .09, .11))
    s.cone((0, .12, .14), (0, .03, .3), .075, .048, sq=(.85, 1, 1))
    s.ell((0, .0, .24), (.04, .035, .07))
    s.cone((.07, .15, .09), (.17, .11, .08), .03, .02, .015, both=True, sq=(1, .5, 1.2))
    s.ell((.018, .035, .345), (.01, .012, .02), .005, sub=True, both=True)
    m.sculpt(s, lambda P, N: mix('#221d1a', '#3a332e', ss(.2, .34, P[:, 2]) * .7) * grain(P, 40, .3), .75, .5)
    w = Sculpt(.008, 900, .03); w.ell((0, .17, .05), (.075, .05, .07)).ell((0, .0, -.04), (.145, .15, .13)); w.disp = fleece(.016, 22)
    m.sculpt(w, wool, .95, 1)
    eye(m, .068, .135, .18, .017, '#1a1208', '#8a6a30')
    return m.finish(dist=.1)

# ------------------------------------------------------------------ horse
def equine(name, S, coat, mane, legs=None, heavy=1.0, ears=1.0, belly=None, muzzle=None, feather=None):
    """A horse or donkey. S scales the whole animal."""
    m = Model(name); s = Sculpt(.018 * S, 7000, .1 * S)
    h = heavy
    E = lambda c, r, **k: s.ell(v3(c) * S, v3(r) * S, **k)
    C = lambda a, b, ra, rb, **k: s.cone(v3(a) * S, v3(b) * S, ra * S, rb * S, **k)
    E((0, 1.2, 0), (.28 * h, .31 * h, .7)); E((0, 1.16, .12), (.29 * h, .31 * h, .45))
    E((0, 1.25, -.52), (.29 * h, .31, .36)); E((0, 1.2, .5), (.26 * h, .34, .32))
    E((.14, 1.25, -.55), (.18 * h, .3, .3), both=True)
    E((.13, 1.22, .5), (.16 * h, .32, .22), both=True, rot=(-.4, 0, 0))
    E((0, 1.48, .35), (.12, .14, .3))
    C((0, 1.28, .6), (0, 1.5, .8), .27, .22, sq=(.68, 1, 1))
    # legs
    for z0, fr in ((.52, 1), (-.55, 0)):
        x = .15 * h
        if fr:
            s.chain([(x * S, 1.1 * S, z0 * S, .13 * S * h), (x * S, .85 * S, (z0 + .02) * S, .095 * S * h), (x * S, .52 * S, (z0 + .03) * S, .062 * S * h),
                     (x * S, .2 * S, (z0 + .02) * S, .045 * S * h), (x * S, .1 * S, (z0 + .05) * S, .05 * S * h)], k=.04 * S, both=True)
            E((x, .52, z0 + .04), (.065 * h, .07, .07), k=.03 * S, both=True)
        else:
            s.chain([(x * S, 1.15 * S, z0 * S, .17 * S * h), (x * S, .88 * S, (z0 + .06) * S, .12 * S * h), (x * S, .6 * S, (z0 - .14) * S, .065 * S * h),
                     (x * S, .2 * S, (z0 - .1) * S, .045 * S * h), (x * S, .1 * S, (z0 - .07) * S, .05 * S * h)], k=.05 * S, both=True)
            E((x, .62, z0 - .18), (.05 * h, .08, .07), k=.03 * S, both=True)
        for sx in (1, -1): hoof(m, sx * x * S, (z0 + (.06 if fr else -.06)) * S, .075 * S * h, .1 * S)
    def paint(P, N):
        q = P / S; c = col(coat) * grain(q, 9, .45) * grain(q, 30, .12)
        if legs: c = mix(c, col(legs) * grain(q, 20), ss(.75, .45, q[:, 1]))
        if belly: c = mix(c, col(belly) * grain(q, 10), ss(.0, -.7, N[:, 1]) * ss(.7, .9, q[:, 1]))
        return c
    m.sculpt(s, paint, .55, .35)
    # tail
    t = Sculpt(.014 * S, 900, .05 * S)
    t.chain([(0, 1.4 * S, -.75 * S, .06 * S), (0, 1.38 * S, -.9 * S, .08 * S), (0, 1.15 * S, -.97 * S, .11 * S), (0, .8 * S, -.96 * S, .1 * S), (0, .5 * S, -.94 * S, .05 * S)], sq=(.9, 1, .8))
    t.disp = lambda P: (noise(P / S * v3((40, 4, 40)), 1) - .5) * .03 * S
    m.sculpt(t, solid(mane, 30 / S, .4), .7, 1)
    if feather:
        f = Sculpt(.012 * S, 1200, .03 * S)
        for z in (.55, -.64): f.cone((.15 * h * S, .28 * S, (z - .03) * S), (.15 * h * S, .07 * S, (z - .01) * S), .045 * S * h, .078 * S * h, both=True)
        f.disp = lambda P: (noise(P / S * v3((50, 8, 50)), 1) - .5) * .025 * S
        m.sculpt(f, solid(feather, 30 / S, .3), .8, 1)
    m.mark('neck', 0, 1.45 * S, .76 * S)
    return m.finish(dist=.4 * S)

def equine_h(name, S, coat, mane, ears=1.0, muzzle=None, heavy=1.0, blaze=None, crest=1.0):
    m = Model(name); s = Sculpt(.01 * S, 4000, .06 * S)
    E = lambda c, r, **k: s.ell(v3(c) * S, v3(r) * S, **k)
    C = lambda a, b, ra, rb, **k: s.cone(v3(a) * S, v3(b) * S, ra * S, rb * S, **k)
    C((0, -.12, -.1), (0, .25, .2), .28 * heavy, .2, sq=(.66, 1, 1))
    C((0, .25, .2), (0, .45, .36), .2, .13, sq=(.64, 1, 1))
    C((0, .12, -.14), (0, .52, .28), .13 * crest, .08, sq=(.6, 1, 1))
    E((0, .45, .42), (.1, .12, .13))
    E((.05, .36, .42), (.06, .12, .12), both=True)
    C((0, .45, .48), (0, .14, .78), .1, .07, sq=(.8, 1, 1))
    E((0, .1, .8), (.075, .075, .09))
    C((0, .3, .45), (0, .08, .72), .07, .05, sq=(.8, 1, 1))
    E((0, .04, .77), (.045, .03, .06), k=.02 * S)
    E((.045, .13, .875), (.018, .028, .03), k=.01 * S, sub=True, both=True)
    E((0, .065, .86), (.06, .006, .06), k=.008 * S, sub=True)
    C((.06, .55, .36), (.09 + .06 * (ears - 1), .55 + .14 * ears, .36 - .03 * (ears - 1)), .04 * (1 + (ears - 1) * .7), .012, k=.02 * S, both=True, sq=(1, 1, .6))
    def paint(P, N):
        q = P / S; c = col(coat) * grain(q, 6, .25) * grain(q, 30, .12)
        d = np.linalg.norm(q - v3((0, .1, .82)), axis=1)
        c = mix(c, col(muzzle or '#2a2422') * grain(q, 30), ss(.2, .1, d))
        if blaze: c = mix(c, blaze, ss(.05, .03, np.abs(q[:, 0])) * ss(.5, .56, q[:, 2]) * ss(.2, .6, N[:, 1] + N[:, 2]))
        return c
    m.sculpt(s, paint, .55, .35)
    t = Sculpt(.01 * S, 1200, .06 * S)
    top = [(0, (.15 + .41 * u) * S, (-.22 + .52 * u) * S, .05 * S) for u in np.linspace(0, 1, 6)]
    if ears < 1.5:
        t.chain(top)
        for u in np.linspace(0, 1, 12):
            y, z = .15 + .41 * u, -.22 + .52 * u; w = (.14 - .06 * u) * heavy
            t.chain([(0, y * S, z * S, .05 * S), (w * .65 * S, (y - .06) * S, (z + .03) * S, .05 * S), (w * S, (y - .2 + .06 * u) * S, (z + .06) * S, .03 * S)])
        t.cone((0, .57 * S, .4 * S), (0, .45 * S, .55 * S), .04 * S, .02 * S)
    else: t.chain([(0, y + .04 * S, z - .03 * S, .035 * S) for _, y, z, _ in top], sq=(.6, 1, 1))
    t.disp = lambda P: (noise(P / S * v3((40, 8, 40)), 1) - .5) * .015 * S
    m.sculpt(t, solid(mane, 30 / S, .4), .7, 1)
    eye(m, .092 * S, .43 * S, .5 * S, .024 * S)
    return m.finish(dist=.2 * S)

@model
def horse(): return equine('horse', 1.08, '#4e4c50', '#1e1c1c', legs='#2e2c2c', heavy=1.15, feather='#3a3838')
@model
def horse_h(): return equine_h('horse_h', 1.08, '#4e4c50', '#1e1c1c', heavy=1.12, blaze='#a8a4a0', crest=1.2)
@model
def donkey(): return equine('donkey', .72, '#7a6e62', '#3a322c', heavy=.95, belly='#c8beb0', legs='#6a5e54')
@model
def donkey_h(): return equine_h('donkey_h', .72, '#7a6e62', '#3a322c', ears=2.1, muzzle='#d0c6b8', heavy=.95, crest=.8)

# ------------------------------------------------------------------ goat
GOAT = '#242120'
def goatc(P, N): return col(GOAT) * grain(P, 25, .6) * grain(P, 6, .3)
@model
def goat():
    m = Model('goat'); s = Sculpt(.01, 4500, .06)
    s.ell((0, .66, 0), (.17, .2, .42)).ell((0, .62, -.05), (.19, .2, .3)).ell((0, .7, -.3), (.16, .18, .2)).ell((0, .68, .3), (.15, .2, .18))
    s.cone((0, .72, .36), (0, .88, .48), .12, .085, sq=(.75, 1, 1))
    s.cone((0, .82, -.44), (0, .92, -.5), .03, .015, .02)
    s.chain([(.09, .62, .32, .07), (.09, .45, .32, .045), (.09, .27, .33, .03), (.09, .08, .32, .022), (.09, .04, .33, .025)], k=.03, both=True)
    s.chain([(.1, .66, -.32, .1), (.1, .48, -.28, .06), (.1, .32, -.4, .032), (.1, .08, -.38, .022), (.1, .04, -.37, .025)], k=.03, both=True)
    m.sculpt(s, goatc, .5, .5)
    for x in (.09, -.09): hoof(m, x, .34, .03, .05); hoof(m, x * 1.1, -.36, .03, .05)
    m.mark('neck', 0, .86, .47)
    return m.finish(dist=.2)
@model
def goat_h():
    m = Model('goat_h'); s = Sculpt(.005, 2800, .025)
    s.cone((0, -.05, -.04), (0, .14, .1), .095, .06, sq=(.72, 1, 1))
    s.ell((0, .17, .14), (.06, .065, .08))
    s.cone((0, .18, .17), (0, .08, .32), .055, .035, sq=(.85, 1, 1))
    s.ell((0, .16, .23), (.035, .04, .07), rot=(.6, 0, 0))
    s.cone((0, .12, .15), (0, .05, .29), .04, .025, sq=(.8, 1, 1))
    s.chain([(.05, .19, .11, .025), (.1, .15, .12, .04), (.12, .05, .13, .04), (.12, -.01, .14, .02)], k=.015, both=True, sq=(.35, 1, 1))
    s.ell((.015, .085, .355), (.008, .01, .015), .004, sub=True, both=True)
    m.sculpt(s, goatc, .5, .5)
    for sx in (-1, 1): m.mat('#4a443c', .5).tube([(sx * .025, .21, .14), (sx * .03, .26, .12), (sx * .04, .29, .08), (sx * .05, .3, .03)], .016, 8, .004)
    eye(m, .052, .18, .19, .013, '#100c08', '#b08a40')
    return m.finish(dist=.1)

# ------------------------------------------------------------------ ostrich
@model
def ostrich():
    m = Model('ostrich'); s = Sculpt(.014, 4000, .08)
    s.ell((0, 1.3, 0), (.36, .34, .55), rot=(-.1, 0, 0)).ell((0, 1.36, -.3), (.3, .3, .35))
    s.ell((.3, 1.3, -.05), (.12, .26, .45), both=True, rot=(-.15, 0, .1))
    s.disp = lambda P: (fbm(P * v3((1, 1.3, .7)), 14, 2) - .5) * .06
    def paint(P, N):
        c = col('#1a1818') * grain(P, 20, .8)
        return mix(c, col('#d8d4cc') * grain(P, 25, .4), ss(.3, .4, np.abs(P[:, 0])) * ss(-.1, -.35, P[:, 2]) + ss(1.15, 1.05, P[:, 1]) * ss(.25, .35, np.abs(P[:, 0])) * .8)
    m.sculpt(s, lambda P, N: np.clip(paint(P, N), 0, 1), .85, 1)
    t = Sculpt(.014, 900, .05)
    for i in range(9):
        a = (i - 4) * .16; u = (i % 3) * .06
        t.chain([(0, 1.4, -.48, .08), (sin(a) * .18, 1.52 + u, -.68, .08), (sin(a) * .3, 1.4 + u, -.85, .06), (sin(a) * .36, 1.2 + u, -.92, .03)])
    t.disp = fleece(.05, 16)
    m.sculpt(t, solid('#d4cec4', 20, .4), .9, 1)
    l = Sculpt(.01, 2400, .04)
    l.chain([(.16, 1.12, .0, .12), (.17, .85, .1, .085), (.16, .55, -.02, .045), (.15, .1, .05, .032)], k=.03, both=True)
    l.ell((.16, .55, -.02), (.05, .06, .06), .02, both=True)
    l.cone((.15, .05, .05), (.15, .03, .25), .04, .025, .02, both=True); l.cone((.16, .04, .08), (.23, .025, .18), .025, .018, .02, both=True)
    m.sculpt(l, lambda P, N: mix('#8e7c74', '#9a6a60', ss(.5, .2, P[:, 1])) * grain(P, 30, .25), .6, 0)
    m.mark('neck', 0, 1.4, .48)
    return m.finish(dist=.3)
@model
def ostrich_h():
    m = Model('ostrich_h'); s = Sculpt(.007, 2200, .03)
    s.chain([(0, -.05, -.08, .13), (0, .08, .08, .08), (0, .3, .14, .055), (0, .6, .12, .046), (0, .85, .16, .043), (0, .95, .22, .047)])
    s.ell((0, .98, .26), (.06, .05, .08))
    m.sculpt(s, lambda P, N: mix('#7c7a7c', '#a08a84', ss(.1, .5, P[:, 1])) * grain(P, 30, .2), .7, .4)
    m.mat('#b8a088', .5).loft([(.3, .045, .018, .965), (.38, .035, .012, .955), (.43, .012, .006, .95)], 10)
    eye(m, .048, .99, .28, .02)
    return m.finish(dist=.1)

# ------------------------------------------------------------------ raccoon
def coon(P, N): return mix('#6e6a64', '#4a4642', ss(.2, .9, N[:, 1]) * .7) * grain(P, 60, .5)
@model
def raccoon():
    m = Model('raccoon'); s = Sculpt(.006, 3000, .04)
    s.ell((0, .24, 0), (.13, .13, .24)).ell((0, .25, -.1), (.14, .14, .16)).ell((0, .22, .14), (.11, .11, .12))
    s.chain([(.07, .2, .15, .05), (.07, .1, .17, .032), (.07, .02, .19, .022)], k=.02, both=True)
    s.chain([(.08, .22, -.14, .07), (.08, .1, -.12, .035), (.08, .02, -.1, .024)], k=.02, both=True)
    s.ell((.07, .015, .21), (.025, .015, .04), .01, both=True); s.ell((.08, .015, -.07), (.028, .015, .05), .01, both=True)
    s.disp = fleece(.006, 50)
    m.sculpt(s, lambda P, N: mix(coon(P, N), '#2a2624', ss(.1, .04, P[:, 1])), .85, 1)
    t = Sculpt(.006, 800, .03); t.chain([(0, .25, -.24, .04), (0, .22, -.32, .055), (.03, .14, -.42, .055), (.06, .08, -.5, .035)]); t.disp = fleece(.008, 50)
    m.sculpt(t, lambda P, N: mix('#8a847a', '#1e1c1a', ss(-.2, .2, np.sin((P[:, 2] * .8 + P[:, 1] * .6) * 110))) * grain(P, 60, .4), .85, 1)
    m.mark('neck', 0, .25, .22)
    return m.finish(dist=.1)
@model
def raccoon_h():
    m = Model('raccoon_h'); s = Sculpt(.003, 2400, .02)
    s.ell((0, .02, .0), (.08, .08, .08)); s.ell((0, .04, .06), (.09, .075, .08)); s.ell((.06, .01, .06), (.05, .045, .05), both=True)
    s.cone((0, .03, .1), (0, .0, .19), .045, .018)
    s.cone((.05, .09, .04), (.07, .14, .03), .03, .012, .01, both=True, sq=(1, 1, .5))
    def paint(P, N):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        c = coon(P, N); front = ss(.05, .09, z)
        c = mix(c, '#cfcac2', front * .9)
        mask = ss(.03, .018, np.abs(y - (.05 - x * .35))) * front * ss(.005, .015, x)
        c = mix(c, '#161412', mask); c = mix(c, '#3a3632', ss(.012, .005, x) * front * ss(.03, .06, y))
        return mix(c, '#cfcac2', ss(.11, .14, y) * .6) * grain(P, 80, .3)
    m.sculpt(s, paint, .8, .8)
    eye(m, .036, .045, .128, .011); m.mat('#0a0a0a', .2).ball(0, .005, .208, .013, 10)
    return m.finish(dist=.05)

# ------------------------------------------------------------------ owl
def plumage(P, N):
    n = fbm(P, 45, 2); bars = ss(.3, .7, np.sin(P[:, 1] * 220 + n * 5) * .5 + .5)
    c = mix('#6e5a46', '#4a3a2c', ss(.35, .65, n))
    front = ss(.3, .8, N[:, 2])
    return mix(c, mix('#a89478', '#7a6450', bars * .6), front * .8) * grain(P, 100, .25)
@model
def owl():
    m = Model('owl'); s = Sculpt(.004, 3000, .03)
    s.ell((0, .17, 0), (.1, .14, .1), rot=(.2, 0, 0)); s.ell((0, .21, .02), (.095, .11, .09))
    s.ell((.085, .16, -.02), (.035, .14, .085), .015, both=True, rot=(.25, 0, 0))
    s.cone((0, .1, -.07), (0, .0, -.13), .045, .035, .02, sq=(1.2, .5, 1))
    s.ell((.04, .05, .02), (.03, .04, .03), both=True)
    s.disp = fleece(.004, 70)
    m.sculpt(s, plumage, .9, 1)
    for sx in (-1, 1):
        for i in (-1, 0, 1): m.mat('#3a3430', .4).tube([(sx * .04, .03, .03), (sx * .04 + i * .015, .015, .06), (sx * .04 + i * .018, -.005, .07)], .007, 6, .002)
    m.mark('neck', 0, .25, .02)
    return m.finish(dist=.08)
@model
def owl_h():
    m = Model('owl_h'); s = Sculpt(.0025, 2600, .015)
    s.ell((0, .05, 0), (.1, .085, .085)); s.ell((0, .0, 0), (.09, .06, .08), .03); s.ell((.038, .05, .08), (.04, .045, .02), .01, sub=True, both=True)
    s.cone((.055, .1, .0), (.085, .155, -.01), .028, .008, .012, both=True, sq=(1, 1, .6))
    s.cone((0, .06, .06), (0, .03, .075), .012, .01, .01)
    def paint(P, N):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; d = np.hypot(x - .038, y - .05)
        c = plumage(P, N * v3((1, 1, 0)))
        face = ss(.03, .05, z)
        c = mix(c, mix('#a08060', '#6a5040', ss(.0, .04, d)), face * ss(.05, .04, d))
        c = mix(c, '#1e1610', face * ss(.008, .003, np.abs(d - .047)))
        return mix(c, '#cfc4b0', face * ss(.012, .004, np.abs(x - (y - .03) * .8)) * ss(.05, .07, y) * ss(.1, .08, y) * .7)
    m.sculpt(s, paint, .9, .8)
    for sx in (-1, 1):
        m.mat('#d89020', .1, 0, .2).ball(sx * .036, .052, .058, .016, 14, (1, 1, .7)); m.mat('#050505', .05).ball(sx * .036, .052, .065, .0095, 12, (1, 1, .6))
    m.mat('#2a2622', .3).tube([(0, .045, .07), (0, .035, .088), (0, .015, .088)], .01, 8, .002)
    return m.finish(dist=.04)

# ------------------------------------------------------------------ small creatures
def bunny(m, c, c2='#e0dcd4'):
    s = Sculpt(.005, 1400, .025)
    s.ell((0, .1, -.03), (.085, .09, .12)); s.ell((0, .11, -.08), (.09, .1, .09)); s.ell((0, .1, .06), (.06, .07, .07))
    s.ell((0, .18, .1), (.05, .05, .065)); s.ell((0, .165, .15), (.032, .03, .035))
    s.cone((.022, .21, .08), (.04, .32, .03), .02, .014, .01, both=True, sq=(1, 1, .5))
    s.ell((.035, .015, .1), (.018, .015, .04), .01, both=True); s.ell((.07, .018, -.03), (.025, .018, .07), .01, both=True)
    s.ell((0, .1, -.18), .03, .01)
    m.sculpt(s, lambda P, N: mix(col(c) * grain(P, 50, .4), c2, np.maximum(ss(-.2, -.7, N[:, 1]), ss(-.16, -.18, P[:, 2]))) , .9, 1)
    eye(m, .042, .19, .125, .01); m.mat('#8a6a68', .4).ball(0, .17, .185, .007, 6)
@model
def rabbit():
    m = Model('rabbit'); bunny(m, '#7a6450'); return m.finish(dist=.06)
@model
def rabbits():
    m = Model('rabbits')
    for x, z, a, c in ((0, 0, .3, '#7a6450'), (.3, -.15, -1.2, '#d8d4cc'), (-.25, -.2, 2.0, '#3a3430'), (.1, .3, -.5, '#a89880')):
        m.push(x, 0, z, a); bunny(m, c); m.pop()
    return m.finish(dist=.08)

@model
def toad():
    m = Model('toad'); s = Sculpt(.0022, 3200, .012)
    s.ell((0, .045, 0), (.05, .035, .06), rot=(-.2, 0, 0)); s.ell((0, .06, .045), (.042, .026, .035))
    s.ell((.025, .08, .05), .013, .006, both=True); s.ell((.028, .072, .02), (.012, .01, .022), .008, both=True)
    s.chain([(.035, .035, -.03, .022), (.058, .028, .005, .016), (.05, .012, -.03, .01), (.062, .006, .02, .007)], k=.008, both=True)
    s.chain([(.03, .04, .03, .012), (.04, .02, .04, .009), (.04, .006, .055, .008)], k=.008, both=True)
    s.disp = lambda P: np.maximum(noise(P, 140) - .6, 0) * .008
    m.sculpt(s, lambda P, N: mix(mix(mix('#6e6448', '#4e4432', ss(.45, .6, fbm(P, 50, 2))), '#a89c80', ss(-.2, -.7, N[:, 1])), '#2a241a', ss(.003, .001, np.abs(P[:, 1] - .053)) * ss(.05, .06, P[:, 2])) * grain(P, 150, .3), .7, 0)
    eye(m, .029, .082, .055, .0085, '#100c08', '#a07a30')
    return m.finish(dist=.03)

@model
def spider():
    m = Model('spider')
    m.mat('#4a3a2c', .7).ball(0, .022, -.02, .02, 14, (1, .85, 1.25)); m.mat('#2e241c', .5).ball(0, .018, .012, .012, 12, (1, .7, 1.2))
    
    for sx in (-1, 1):
        for i in range(4):
            a = .9 - i * .6; c, d = cos(a), sin(a)
            m.mat('#3a2e24', .6).tube([(sx * .008, .018, .012 + d * .008), (sx * (.012 + c * .025), .04, .012 + d * .03), (sx * (.012 + c * .045), .025, .012 + d * .055), (sx * (.012 + c * .055), 0, .012 + d * .07)], .003, 5, .0012)
        m.mat('#050505', .1).ball(sx * .004, .022, .025, .0025, 6)
    return m.finish(ao=.3)
