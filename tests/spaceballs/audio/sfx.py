"""Every sound effect: synthesized here, played by the orchestra, or cut from a CC0 recording."""
import numpy as np
import dsp
from dsp import *

FX = {}   # name -> dict(fn, n, db, gap, vary, cap, duck, pri)
def fx(name, n=1, db=-16, vary=.04, cap=4, gap=.04, duck=0, pri=1):
    def d(f): FX[name] = dict(fn=f, n=n, db=db, vary=vary, cap=cap, gap=gap, duck=duck, pri=pri); return f
    return d
def add(name, fn, **k): fx(name, **k)(fn)

REC = ORCH = None   # filled in by the builder
def rec(i, a=0, b=None, fi=.004, fo=.05, snap=True):
    x = REC(i); x = x[int(a * SR):int(b * SR) if b else None].copy()
    if snap:
        e = np.abs(x); idx = np.where(e > e.max() * .12)[0]
        if len(idx): x = x[max(0, idx[0] - N(.006)):]
    return fade(norm(x), fi, min(fo, len(x) / SR / 2))
def cuts(name, lst, post=None, **k):
    k.setdefault('vary', .03)
    def f(v):
        c = lst[v]; x = rec(*c) if isinstance(c, tuple) else rec(**c)
        return post(x, v) if post else x
    add(name, f, n=len(lst), **k)

# ------------------------------------------------------------------ interface
@fx('click', 3, -24, .05)
def _(v): f = 1800 + v * 250; return mix(click(f, .03), sine(f * .5, .03) * env(.03, .001, .006) * .5)
@fx('select', 1, -20, 0)
def _(v): return mix(pluck(hz(79), .2, .05), (pluck(hz(86), .3, .08), .06), click(4000) * .2)
@fx('back', 1, -21, 0)
def _(v): return mix(pluck(hz(84), .2, .05), (pluck(hz(77), .25, .07), .06))
@fx('tick', 2, -22, .03, 3)
def _(v): f = 1500 + v * 120; return mix(modes([f, f * 1.48, f * 2.3], .08, [.018, .012, .008]), click(5000, .01) * .3)
@fx('accept', 1, -18, 0)
def _(v): return verb(mix(*[(fm(hz(m), .4, 2, 1.2, .08) * env(.4, .003, .12), i * .07) for i, m in enumerate((76, 81, 88))]), .6, .2)
@fx('deny', 2, -19, .02, 2, .1)
def _(v):
    b = lambda: lp(sq(140 + v * 8, .13) + sq(147 + v * 8, .13), 1400) * env(.13, .005, rel=.02)
    return mix(b(), (b(), .16))
@fx('good', 1, -19, 0, 3)
def _(v): return verb(mix(*[(bell(hz(m), .5, .15), i * .06) for i, m in enumerate((84, 88))]), .5, .15)
@fx('perfect', 1, -17, 0, 3)
def _(v): return verb(mix(*[(bell(hz(m), .8, .25), i * .055) for i, m in enumerate((84, 88, 91, 96))], (crackle(.5, 60, (5000, 10000)) * env(.5, .05, .2), .1, .15)), .8, .25)
@fx('miss', 2, -20, .03, 2, .1)
def _(v): d = .28; return lp(sq(glide(d, 260 - v * 20, 150), duty=.3), 1200) * env(d, .005, .12)
@fx('pickup', 1, -18, 0, 3)
def _(v): return mix(*[(tri(hz(m), .25) * env(.25, .002, .07) + sine(hz(m + 12), .25) * env(.25, .002, .04) * .4, i * .05) for i, m in enumerate((79, 84, 91))])
@fx('coin', 1, -20, 0, 4)
def _(v): return mix(modes([hz(88), hz(88) * 2.4], .12, .04), (modes([hz(95), hz(95) * 2.4, hz(95) * 3.9], .45, [.14, .06, .03]), .06))
@fx('blip', 1, -20, 0, 3)
def _(v): return sine(glide(.09, 900, 1500), ) * env(.09, .003, .03)
@fx('lockOn', 1, -19, 0, 2)
def _(v): return mix(*[(sq(hz(m), .07) * env(.07, .002, rel=.02) * .5, i * .08) for i, m in enumerate((81, 81, 88))], (sine(hz(100), .3) * env(.3, .002, .1), .16, .4))

# ------------------------------------------------------------------ consoles
@fx('beep', 1, -20, 0, 3, .05)
def _(v): return (sine(1320, .1) + .2 * sine(2640, .1)) * env(.1, .004, rel=.03)
@fx('bleep', 3, -20, .02, 3)
def _(v):
    f = [880, 1175, 990][v]; return cat(*[fade(sine(f * k, .06) + .3 * sq(f * k, .06, 5), .003, .01) for k in (1, 1.5, 1.25)])
@fx('bleeps', 3, -21, .03, 2, .2)
def _(v): return cat(*[cat(fade(sine(hz(int(rnd(76, 100))), d) * .8 + .2 * sq(hz(int(rnd(70, 90))), d, 4), .003, .01), sil(rnd(.01, .05))) for d in [rnd(.04, .1) for _ in range(7)]])
@fx('sweep', 2, -21, .03, 2)
def _(v): d = .35; f = path(d, [(0, 400 + v * 100), (.6, 2200), (1, 1200)]); return (sine(f) + .3 * sine(f * 1.5)) * env(d, .02, rel=.08)
@fx('sweeps', 2, -21, .03, 2, .2)
def _(v): return verb(cat(*[sine(path(.3, [(0, 300 * rnd(1, 2)), (.7, 2400), (1, 900)])) * env(.3, .03, rel=.1) for _ in range(3)]), .5, .3)
def creep1(d=.4, f=110): return lp(saw(f * (1 + .08 * lfo(d, 13)) * glide(d, 1, .8)), 900) * (.6 + .4 * lfo(d, 9)) * env(d, .03, rel=.1)
@fx('creep', 2, -20, .03, 2)
def _(v): return mix(creep1(.4, 110 + v * 15), fm(220, .4, 1.41, 3) * env(.4, .05, .15) * .3)
@fx('creeps', 2, -21, .03, 2, .2)
def _(v): return verb(cat(creep1(.35, 98), creep1(.3, 131), creep1(.5, 87)), .6, .3)
@fx('button', 3, -20, .04)
def _(v): return mix(click(2500 + v * 300, .03), thump(300, 150, .06, .015) * .6, (click(3500, .02), .05, .4))
@fx('switch', 3, -20, .04)
def _(v): return mix(click(3000, .02), modes([1200 + v * 150, 2900], .05, .01) * .5, (click(2000, .03), .035, .8), (thump(400, 200, .05, .01), .035, .5))
@fx('lever', 2, -18, .04)
def _(v): return mix(*[(click(1500 + i * 200, .03), i * .045, .5) for i in range(5)], (thump(160, 70, .25, .06), .24), (metal(320 + v * 40, .4, .1), .24, .4), (click(1200, .05), .24, .8))
@fx('keypad', 1, -20, 0, 4, .03)
def _(v): return mix((sine(1000, .12) * .7 + sine(1500, .12) * .4) * env(.12, .004, rel=.03), click(3000) * .3)
@fx('dial', 1, -20, 0, 4, .03)
def _(v): return bp((sine(770, .16) + sine(1336, .16)) * env(.16, .005, rel=.02), 300, 3400)
@fx('phone', 1, -19, 0, 1, 1)
def _(v):
    d = .45; r = lambda: (np.sin(2 * np.pi * 1250 * T(d)) * .6 + np.sin(2 * np.pi * 1580 * T(d)) * .5 + np.sin(2 * np.pi * 3100 * T(d)) * .2) * (.5 + .5 * np.sign(lfo(d, 22))) * env(d, .005, rel=.05)
    return bp(mix(r(), (r(), .6)), 500, 5000)
@fx('static', 2, -22, .05, 2, .2)
def _(v): d = .9; return (bp(noise(d), 500, 7000) * (.6 + .4 * drift(d, 25)) + crackle(d, 80) * .8) * env(d, .01, rel=.3)
@fx('tvOn', 1, -19, .02, 1)
def _(v): d = .7; return mix(thump(90, 50, .4, .12), click(2000, .04), (bp(noise(d), 2000, 9000) * env(d, .01, .15), 0, .5), (sine(glide(d, 3000, 9000, 4)) * env(d, .02, .25), 0, .12), (sine(60, .5) * env(.5, .01, .2) + sine(120, .5) * env(.5, .01, .2), 0, .5))
@fx('tvOff', 1, -19, .02, 1)
def _(v): d = .4; return mix(sine(glide(d, 6000, 200, 3)) * env(d, .005, .12) * .4, click(1500, .04), thump(120, 40, .2, .05) * .7, bp(noise(.2), 1000, 6000) * env(.2, .002, .04) * .4)
@fx('intercom', 1, -20, 0, 1, .5)
def _(v): return bp(verb(mix(bell(hz(81), .7, .3), (bell(hz(77), 1., .4), .28)), .8, .3), 300, 4000)

# ------------------------------------------------------------------ weapons
def zapgun(f0, f1, d, k=5, idx=3):
    f = glide(d, f0, f1, k); return (fm(f, d, 1.5, idx, d / 2) * .7 + saw(f * .5, n=8) * .4) * env(d, .002, d / 2.2, rel=d / 4)
@fx('laser', 4, -18, .06, 5, .05)
def _(v):
    d = .3; x = zapgun(2400 + v * 250, 180 + v * 20, d, 3)
    disp = comb(np.concatenate([burst(.01, 1000, 9000, .003), sil(d)])[:N(d)], 700 + v * 80, .9)
    return mix(x, disp * .5, thump(200, 60, .12, .03) * .5)
@fx('laserBig', 3, -15, .05, 3, .1, .3)
def _(v):
    d = .9; return verb(drive(mix(zapgun(1400 + v * 150, 60, d, 4, 5), zapgun(900, 50, d, 4, 3) * .6, thump(140, 35, .6, .18) * 1.2, burst(.5, 300, 4000, .12) * .6), 2), 1.2, .3)
@fx('ricochet', 4, -21, .08, 3, .06)
def _(v):
    d = .45 + v * .05; f = path(d, [(0, 3200 + v * 300), (.15, 2600), (1, 700 + v * 100)]) * (1 + .03 * lfo(d, 30)); return mix(sine(f) * env(d, .005, .15), burst(.04, 2000, 8000, .01) * .6)
@fx('zap', 3, -17, .06, 3, .08)
def _(v):
    d = .6; buzz = drive(saw(70 + v * 12 + 30 * drift(d, 40), n=30) * (.5 + .5 * drift(d, 60)), 3)
    return mix(hp(buzz, 200) * env(d, .005, .25) * .6, crackle(d, 200, (1500, 9000)) * env(d, .002, .3) * 1.5, fm(glide(d, 1800, 300), d, 3.3, 4, .2) * env(d, .002, .15) * .4)
def hum(d, f=92):
    t = T(d); x = saw(f, d, n=20) * .6 + saw(f * 1.007, d, n=20) * .5 + sine(f * .5, d) * .6 + saw(f * 1.5, d, n=10) * .2
    return lp(x, 900) * (.85 + .15 * lfo(d, 7))
@fx('hum', 1, -22, .02, 2, .3)
def _(v): return hum(1.2) * env(1.2, .15, rel=.5)
@fx('saberOn', 2, -17, .04, 2, .2)
def _(v):
    d = .9; f = glide(d, 40, 92 + v * 6, 6); x = sweepf(saw(f, n=30) + saw(f * 1.01, n=30), 200, 2500, 'lp', 2, adsr(d, [(0, .2), (.2, 1), (1, .4)]))
    return mix(x * env(d, .01, rel=.5), burst(.3, 1500, 7000, .06) * .5, sine(glide(.3, 300, 1500)) * env(.3, .005, .1) * .2)
@fx('saberOff', 1, -18, .04, 2, .2)
def _(v):
    d = .6; f = glide(d, 95, 25); return sweepf(saw(f, n=30) + saw(f * 1.01, n=30), 150, 1800, 'lp', 2, adsr(d, [(0, 1), (1, 0)])) * env(d, .01, rel=.4)
@fx('saberSwing', 4, -19, .06, 3, .08)
def _(v):
    d = .38 + v * .03; c = adsr(d, [(0, 0), (.4, 1), (1, 0)]); f = (90 + v * 8) * (1 + .6 * c)
    return mix(sweepf(saw(f, n=30) + saw(f * 1.012, n=30), 300, 2200, 'lp', 1.5, c) * c, whoosh(d, 300, 1400, q=2, pk=.4) * .5)
@fx('clash', 4, -16, .06, 3, .06)
def _(v):
    d = .6; return verb(mix(burst(.3, 1500, 10000, .06), crackle(d, 300, (1000, 9000)) * env(d, .001, .15) * 1.5, drive(fm(180 + v * 30, d, 2.71, 6, .15), 3) * env(d, .001, .12) * .6, thump(180, 60, .2, .05) * .8, metal(900 + v * 120, .5, .12) * .25), .6, .2)
def boom(d, f=60, size=1.):
    n = noise(d); body = sweepf(n, 90, 4000, 'lp', .8, np.exp(-T(d) / (.25 * size))) * env(d, .004, .5 * size)
    sub = sine(glide(d, f * 2, f * .6, 5)) * env(d, .005, .4 * size)
    return drive(mix(norm(body), sub * 1.1, burst(.3, 800, 6000, .05) * .5, crackle(d, 50, (500, 4000), .01) * env(d, .05, .6 * size) * .5), 2.2)
@fx('explode', 4, -13, .08, 4, .08, .4, 2)
def _(v): return verb(boom(1.8, 50 + v * 6), 1.4, .3, 2500)
@fx('bigExplode', 2, -11, .04, 2, .3, .7, 3)
def _(v): return verb(mix(boom(4, 40, 2.2), (boom(2.5, 55, 1.3), .35, .6), (boom(2.5, 48, 1.4), .9 + v * .2, .5), (rec(703248, 0, 3, fo=1), .2, .35)), 2.5, .35, 2000)
@fx('rumble', 2, -15, .06, 2, .5)
def _(v): d = 2.6; return drive(norm(lp(noise(d), 160, 3)) * (.7 + .3 * drift(d, 6)) + .4 * sine(42 + v * 5 + 4 * drift(d, 3)), 1.5) * adsr(d, [(0, 0), (.15, 1), (.6, .8), (1, 0)])

# ------------------------------------------------------------------ movement and ships
@fx('whoosh', 4, -20, .08, 4, .05)
def _(v): return whoosh(.32 + v * .05, 250 + v * 50, 1600 + v * 300, q=1.4, pk=.45)
@fx('swish', 3, -21, .08, 4, .05)
def _(v): return whoosh(.18, 900, 4500, q=2, pk=.4)
def engine(d, f=55, bright=1.):
    x = saw(f, d, n=30) * .5 + saw(f * 1.5 + .7, d, n=20) * .3 + saw(f * 2.01, d, n=16) * .25 + sine(f, d) * .7
    return lp(x, 500 * bright) * (.85 + .15 * drift(d, 8)) + lp(noise(d), 400 * bright) * 1.2 + bp(noise(d), 1500, 5000) * .06 * bright
@fx('engine', 1, -18, .03, 2, .5)
def _(v): return engine(2.2) * adsr(2.2, [(0, 0), (.2, 1), (.7, 1), (1, 0)])
@fx('flyby', 3, -16, .07, 2, .3, .2)
def _(v):
    d = 2.4; c = adsr(d, [(0, 0), (.45, 1), (1, 0)]) ** 2; f = path(d, [(0, 130 + v * 15), (.4, 125 + v * 15), (.55, 80), (1, 70)])
    x = sweepf(saw(f, n=30) + saw(f * 1.503, n=20) * .6 + saw(f * 2.01, n=12) * .4 + noise(d) * .6, 300, 3500, 'lp', 1.4, c)
    return mix(x * c, whoosh(d, 300, 3000, q=1, pk=.47) * .5)
@fx('ignite', 1, -16, .04, 2, .3)
def _(v):
    d = 1.6; f = glide(d, 25, 70, 3); return mix(thump(100, 40, .6, .15), sweepf(noise(d), 150, 2500, 'lp', 1, adsr(d, [(0, 1), (.3, .5), (1, .3)])) * adsr(d, [(0, 0), (.05, 1), (.5, .6), (1, 0)]), lp(saw(f, n=30), 600) * adsr(d, [(0, 0), (.3, 1), (1, 0)]) * .8)
def sputter(d):
    o = sil(d); t = 0
    while t < d - .15:
        g = drive(mix(thump(rnd(90, 160), 50, .12, .03), burst(.1, 200, 2500, .025)), 2) * rnd(.4, 1); i = int(t * SR); o[i:i + len(g)] += g[:len(o) - i]; t += rnd(.05, .22)
    return o
@fx('sputter', 2, -18, .05, 2, .3)
def _(v): return sputter(1.3)
@fx('warp', 1, -14, .02, 1, .5, .5, 3)
def _(v):
    d = 2.2; up = 1.1; rise = sum(saw(glide(up, f, f * 8) , n=10) for f in (80, 80.7, 120.3)) * adsr(up, [(0, 0), (1, 1)]) ** 2
    return verb(mix(lp(rise, 3000) * .5, sweepf(noise(up), 200, 5000, 'bp', 2) * adsr(up, [(0, 0), (1, 1)]) ** 2, (boom(1.6, 45, .9), up), (zapgun(3000, 100, .8, 3), up, .5)), 1.5, .3)
@fx('ludicrous', 1, -13, 0, 1, 1, .7, 3)
def _(v):
    d = 3.2; f = glide(d, 60, 2400, -2); x = sum(saw(f * k, n=12) for k in (1, 1.01, 1.498, 2.02)) * (.7 + .3 * lfo(d, 18))
    return verb(mix(lp(x, 5000) * adsr(d, [(0, .1), (.7, 1), (.85, 1), (1, 0)]) * .4, sweepf(noise(d), 200, 6000, 'bp', 1.5) * adsr(d, [(0, .1), (.8, 1), (1, 0)]), (boom(2, 40, 1.2), 2.5), drive(lp(noise(d), 200), 2) * adsr(d, [(0, .5), (.8, 1), (1, 0)])), 1.5, .3)
@fx('boost', 2, -18, .05, 2, .2)
def _(v): d = .8; return mix(sweepf(noise(d), 300, 4000, 'bp', 1.2) * adsr(d, [(0, .2), (.2, 1), (1, 0)]), lp(saw(glide(d, 70, 160), n=20), 1200) * adsr(d, [(0, .3), (.2, 1), (1, 0)]) * .6)
@fx('brake', 1, -16, .03, 1, .5, .3)
def _(v):
    d = 2.2; f = path(d, [(0, 2600), (.7, 1900), (1, 900)]) * (1 + .02 * drift(d, 30)); sq_ = (sine(f) + .5 * sine(f * 1.51) + .3 * sine(f * 2.02)) * (.7 + .3 * drift(d, 40))
    return mix(sq_ * adsr(d, [(0, 0), (.05, 1), (.8, .7), (1, 0)]) * .35, rec(104026, 0, 1.8, fo=.4) * .7, lp(saw(glide(d, 110, 25), n=30), 700) * env(d, .02, rel=.5) * .8, (thump(90, 35, .6, .15), 1.9), (bp(noise(.8), 2000, 8000) * env(.8, .01, .25), 2.0, .3))
cuts('skid', [(104026, .05, 1.3, .01, .3)], db=-19, vary=.08, cap=2, gap=.2)
@fx('crash', 3, -14, .06, 2, .2, .4, 2)
def _(v):
    src = [rec(237375, 0, 2.6, fo=.8), rec(703248, 0, 2.2, fo=.8), mix(rec(244394, 0, 1.6, fo=.6), (rec(141563, 0, 1.5, fo=.5), .05, .5))][v]
    return mix(src, thump(110, 35, .7, .18) * .9, metal(210 + v * 50, 1, .25) * .2)

# ------------------------------------------------------------------ impacts and cartoon
@fx('thud', 4, -17, .07, 4, .05)
def _(v):
    base = mix(thump(130 + v * 12, 48, .35, .08), lp(noise(.2), 700) * env(.2, .002, .04) * 1.5)
    return mix(base, speed(rec(504626, .3, 1.2, fo=.2), .9 + v * .08) * .7) if v % 2 else base
@fx('thump', 3, -19, .06, 4, .05)
def _(v): return mix(thump(170 + v * 20, 70, .2, .045), burst(.08, 200, 1500, .015) * .6)
@fx('bonk', 4, -16, .06, 3, .06)
def _(v):
    f = [420, 500, 360, 580][v]; d = .35
    return mix(modes([f, f * 2.41, f * 3.9], d, [.07, .04, .02]), sine(glide(d, f * 1.6, f * .7, 5)) * env(d, .001, .09) * .8, click(2500, .03) * .6, thump(150, 70, .15, .04) * .6)
@fx('clang', 4, -18, .06, 3, .06)
def _(v):
    f = [310, 420, 260, 520][v]; x = mix(metal(f, 1.2, .35), burst(.1, 1500, 8000, .02) * .7, thump(160, 80, .2, .05) * .5)
    return mix(x, rec(209771) * .8) if v == 0 else verb(x, .7, .2)
@fx('boing', 3, -18, .06, 3, .08)
def _(v):
    if v == 0: return rec(540790, fo=.2)
    if v == 1: return rec(161122, 0, 1.2, fo=.3)
    d = .7; f = glide(d, 140, 320) * (1 + .25 * lfo(d, 14) * np.exp(-T(d) / .3)); return (sine(f) + .4 * sine(f * 2) + .2 * tri(f * 3)) * env(d, .003, .25)
@fx('squeak', 4, -21, .08, 3, .06)
def _(v):
    d = [.16, .22, .13, .26][v]; f = path(d, [(0, 1300 + v * 150), (.4, 2300 + v * 200), (1, 1700)]) * (1 + .02 * lfo(d, 45))
    return (sine(f) + .35 * sine(f * 2) + .15 * sine(f * 3) + bp(noise(d), 2000, 5000) * .1) * adsr(d, [(0, 0), (.15, 1), (.7, .8), (1, 0)])
@fx('pop', 3, -18, .08, 4)
def _(v): d = .08; return mix(sine(glide(d, 300 + v * 80, 1100 + v * 200)) * env(d, .001, .02), click(3000, .01) * .3)
@fx('splat', 3, -17, .07, 3, .06)
def _(v):
    d = .4; wet = sweepf(noise(d), 200, 2500, 'lp', 4, np.exp(-T(d) / .08) * (.6 + .4 * drift(d, 50))) * env(d, .002, .1)
    return mix(norm(wet), speed(rec(55234, fo=.2), .8 + v * .15) * .6, thump(140, 50, .2, .05) * .7, *[(sine(glide(.05, 400, 1200)) * env(.05, .002, .015), rnd(.08, .3), .25) for _ in range(4)])
@fx('glass', 2, -18, .06, 2, .1)
def _(v): return mix(speed(rec(141563, fo=.4), 1 + v * .12), *[(modes([rnd(3000, 7000), rnd(7000, 11000)], .2, .05), rnd(0, .6), .15) for _ in range(10)])
def slidew(a, b, d=.6):
    f = glide(d, a, b) * (1 + .012 * lfo(d, 7)); return (sine(f) + .08 * sine(f * 2) + bp(noise(d), 1000, 4000) * .04) * env(d, .03, rel=.08)
@fx('slideUp', 1, -19, .03, 2, .2)
def _(v): return slidew(500, 1900)
@fx('slideDown', 1, -20, .03, 2, .2)
def _(v): return slidew(1800, 380, .7)
@fx('slap', 3, -16, .06, 3, .06)
def _(v): return mix(rec(161042, *[(3.6, 4.4), (5.4, 6.2), (7.4, 8.2)][v], fo=.2), burst(.1, 1000, 6000, .015) * .4)
@fx('punch', 4, -16, .07, 4, .05)
def _(v): return drive(mix(speed(rec(104183, fo=.2), .85 + v * .1), thump(150 + v * 15, 50, .25, .06), burst(.1, 800, 5000, .015) * .5), 1.5)
@fx('stomp', 3, -17, .05, 3, .05)
def _(v): return verb(mix(thump(110 + v * 8, 45, .4, .1), burst(.15, 150, 2000, .03)), .8, .3)
@fx('clap', 3, -19, .05, 3, .04)
def _(v): return mix(*[(burst(.15 if i == 3 else .02, 900, 3500, .04 if i == 3 else .006), i * .011 + rnd(0, .003)) for i in range(4)])
@fx('tap', 3, -19, .03, 4, .03)
def _(v): return mix(modes([900 + v * 60, 2300, 3700], .1, [.02, .015, .01]), click(4000, .03), thump(200, 120, .06, .015) * .5)
@fx('tapHi', 3, -19, .03, 4, .03)
def _(v): return mix(modes([1700 + v * 90, 3100, 5200], .12, [.03, .02, .012]), click(6000, .03))

# ------------------------------------------------------------------ bodies
cuts('spit', [(52157, 1.0, 1.6)], post=lambda x, v: mix(x, burst(.25, 1500, 7000, .06) * .5), db=-19, vary=.06)
cuts('slurp', [(344593, .1, 1.5, .02, .3)], db=-20, vary=.06)
@fx('gulp', 2, -19, .06, 2, .1)
def _(v): return mix(rec(320139, 1.45, 2.2, fo=.1) if v == 0 else rec(56270, 1.75, 2.3, fo=.1), sine(path(.15, [(0, 300), (.5, 140), (1, 420)])) * env(.15, .01, .06) * .5)
@fx('crunch', 3, -19, .07, 3, .06)
def _(v): return mix(rec(548367, *[(.85, 1.4), (1.85, 2.5), (2.7, 3.1)][v], fo=.1), crackle(.25, 250, (800, 6000), .006) * env(.25, .005, .1) * .6)
cuts('munch', [(548367, 1.85, 3.7, .01, .2), (548367, 2.7, 4.4, .01, .2)], db=-20, vary=.06, cap=2, gap=.3)
cuts('sniff', [(67167, .2, 1.0, .01, .1), (67167, 2.5, 3.3, .01, .1), (118965, .2, 1.2, .02, .2)], db=-21, vary=.06)
cuts('kiss', [(536335, 0, .9, .003, .2)], db=-19, vary=.06)
cuts('snore', [(114609, 1.8, 4.8, .1, .5), (114609, 5.8, 9.2, .1, .5)], db=-21, vary=.05, cap=2, gap=1)
cuts('yawn', [(240139, .9, 3.2, .1, .4)], db=-20, vary=.05, cap=1, gap=1)
@fx('heartbeat', 1, -16, .02, 1, .3)
def _(v): b = lambda g: (thump(75, 40, .25, .06) + lp(noise(.25), 200) * env(.25, .005, .04)) * g; return drive(mix(b(1), (b(.7), .24)), 2)
def voice(d, f, fs, breath=.1, rough=0):
    src = saw(f * (1 + .01 * drift(d, 20)), n=40) + noise(d) * breath
    if rough: src = src * (1 + rough * lfo(d, 35))
    return formant(src, fs)
@fx('dink', 4, -19, .04, 4, .04)
def _(v):
    d = .16; f = path(d, [(0, 620 + v * 50), (.3, 760 + v * 50), (1, 700 + v * 40)])
    return mix(voice(.12, f[:N(.12)], (500, 2600, 3400), .05, 0) * env(.12, .01, rel=.04), voice(.06, f[:N(.06)] * .95, (350, 1800, 2800)) * env(.06, .005, rel=.03) * .5, (click(3500, .02), .13, .5), (modes([1400 + v * 100, 3300], .1, .03), 0, .25))
@fx('dinkLo', 3, -19, .04, 4, .04)
def _(v):
    d = .2; f = path(d, [(0, 420 + v * 30), (.3, 470 + v * 30), (1, 360)])
    return mix(voice(.15, f[:N(.15)], (650, 1100, 2600), .05) * env(.15, .01, rel=.05), (click(2500, .02), .16, .5), (modes([700 + v * 50, 1700], .12, .04), 0, .3))
@fx('whistle', 2, -22, .03, 1, .5)
def _(v):
    notes = [(1400, 1900, .18), (1900, 1500, .25), (1500, 2100, .3)] if v == 0 else [(1800, 1300, .2), (1300, 1800, .2), (1700, 1700, .35)]
    return cat(*[cat(slidew(a, b, d), sil(.03)) for a, b, d in notes])

# ------------------------------------------------------------------ animals
cuts('bark', [(386766, .55, .9, .003, .08), (386766, .9, 1.4, .003, .1), (163459, .25, 1.2, .003, .15)], post=lambda x, v: speed(x, .85), db=-18, vary=.06, cap=2, gap=.15)
cuts('howl', [(115357, 9.0, 11.0, .05, .5), (115357, 3.3, 5.0, .05, .4)], db=-19, vary=.04, cap=1, gap=1)
cuts('whimper', [(462660, .3, 1.4, .03, .2), (462660, 1.5, 3.2, .03, .3)], db=-21, vary=.05, cap=1, gap=.5)
cuts('growl', [(170454, 2.2, 4.2, .1, .5), (170454, 8.3, 9.9, .08, .4)], post=lambda x, v: speed(x, 1.15), db=-19, vary=.05, cap=1, gap=.5)
cuts('roar', [(69572, 11.4, 13.2, .08, .4), (69572, 14.0, 15.8, .08, .4)], post=lambda x, v: hp(x, 70), db=-16, vary=.04, cap=1, gap=1)
cuts('neigh', [(59569, 0, 2.1, .01, .4)], db=-18, vary=.05, cap=1, gap=1)
cuts('gallop', [(197212, .15, 2.0, .005, .3)], db=-19, vary=.04, cap=2, gap=.5)

# ------------------------------------------------------------------ the audience
def hall(x, v=0): return verb(hp(x, 110), 1.0, .12, 4000)
cuts('laugh', [(231258, 31.8, 35.3, .12, 1.2), (231258, 62.8, 65.8, .12, 1.0), (480770, 1.6, 5.2, .1, 1.2), (231258, 81.3, 84.8, .12, 1.2), (480770, 6.2, 9.6, .1, 1.2), (17121, 0, 3.0, .08, 1.0)], post=hall, db=-19, vary=.03, cap=1, gap=1.2, pri=2)
cuts('chuckle', [(346682, .1, 2.6, .08, 1.0), (581528, 12.6, 15.4, .15, 1.0), (231258, 16, 18.5, .15, 1.0)], post=hall, db=-22, vary=.03, cap=1, gap=1.2)
cuts('applause', [(135191, 1.0, 5.0, .25, 1.8), (135191, 6.5, 10.5, .25, 1.8)], post=hall, db=-20, vary=.02, cap=1, gap=1.5, pri=2)
cuts('cheer', [(333404, 0, 3.4, .03, 1.2), (221567, .3, 4.3, .15, 1.6)], post=hall, db=-19, vary=.03, cap=1, gap=1.5, pri=2)
cuts('aww', [(124996, 0, 2.0, .05, .5), (752706, 0, 2.0, .05, .4), (333385, .4, 2.8, .08, .6)], post=hall, db=-20, vary=.03, cap=1, gap=1.2, pri=2)
cuts('gasp', [(207779, 0, 1.45, .02, .3), (324898, .7, 2.6, .03, .8), (635110, 0, 1.2, .01, .3)], post=hall, db=-19, vary=.04, cap=1, gap=.8, pri=2)
cuts('boo', [(353925, 0, 3.2, .05, 1.0), (264378, 2, 5.2, .2, 1.2)], post=hall, db=-20, vary=.03, cap=1, gap=1.5, pri=2)
cuts('ooh', [(264499, 6.0, 7.8, .05, .6), (264499, 11.0, 13.2, .05, .7), (488472, 0, 2.2, .05, .7)], post=hall, db=-20, vary=.03, cap=1, gap=1.2, pri=2)
cuts('crickets', [(129678, 2, 4.5, .2, .8)], db=-26, vary=.02, cap=1, gap=2)

# ------------------------------------------------------------------ foley
cuts('pour', [(173930, 1.3, 3.3, .1, .5)], db=-21, vary=.05, cap=1, gap=.5)
cuts('spray', [(267709, 1.0, 2.0, .01, .15)], db=-22, vary=.06, cap=2, gap=.2)
cuts('can', [(61392, .1, 1.1, .003, .2)], post=lambda x, v: mix(x, (bp(noise(.6), 3000, 10000) * env(.6, .005, .2), .05, .4)), db=-20, vary=.05)
cuts('splash', [(9508, 0, 1.8, .003, .6)], db=-18, vary=.08, cap=2, gap=.15)
cuts('flush', [(274448, 0, 3.6, .01, 1.0)], db=-20, vary=.03, cap=1, gap=1)
cuts('rip', [(133440, .3, 1.3, .005, .2), (133440, 2.0, 3.0, .005, .2)], db=-19, vary=.06, cap=2, gap=.2)
cuts('zip', [(51176, .2, 1.6, .01, .1)], post=lambda x, v: speed(x, 1.8), db=-21, vary=.06)
cuts('keys', [(390324, .1, 1.2, .005, .3), (390324, 1.2, 2.3, .005, .3)], db=-22, vary=.05, cap=2, gap=.2)
cuts('coins', [(174629, 3.7, 4.6, .003, .3), (174629, 5.0, 5.9, .003, .3), (174629, 6.2, 7.3, .003, .3)], db=-20, vary=.05, cap=3, gap=.06)
@fx('kaching', 1, -17, .02, 2, .2)
def _(v): return mix(rec(184438, 0, 1.4, fo=.4) * .8, (bell(2093, 1.2, .4), .12, .5), (bell(2637, 1.2, .4), .2, .5), (rec(174629, 6.2, 7.2, fo=.3), .1, .4))
cuts('typewriter', [(138049, .5, 2.3, .005, .1)], post=lambda x, v: mix(x, (bell(2800, .6, .2), 1.8, .4)), db=-21, vary=.04, cap=1, gap=.5)
cuts('paper', [(181774, .6, 1.6, .03, .3), (181774, 2.5, 3.6, .03, .3)], db=-22, vary=.06, cap=2, gap=.2)
cuts('dishes', [(33986, .2, 1.9, .005, .5), (33986, 5.2, 7.4, .005, .5)], db=-19, vary=.05, cap=2, gap=.3)
cuts('creak', [(219492, 0, 1.3, .02, .3), (390323, 0, .7, .02, .2), (390323, 3.6, 4.4, .02, .2)], db=-21, vary=.08, cap=2, gap=.25)
cuts('clapper', [(91292, .2, .9, .001, .2), (91292, 1.4, 2.2, .001, .2)], db=-16, vary=.03, cap=1, gap=.3, pri=3)
cuts('camera', [(353044, .7, 2.4, .003, .5)], db=-20, vary=.04, cap=2, gap=.2)
cuts('cork', [(335357, 0, .8, .002, .3)], db=-18, vary=.06)
cuts('scratch', [(369673, .2, 1.0, .003, .1), (369673, 2.4, 3.4, .003, .15), (369673, 5.2, 6.0, .003, .1)], db=-18, vary=.03, cap=1, gap=.4, pri=2)
cuts('sizzle', [(239639, 2, 4, .1, .8)], db=-23, vary=.05, cap=1, gap=.5)
cuts('honk', [(182474, 1.6, 2.1, .01, .08), (182474, 1.6, 2.6, .01, .15)], db=-19, vary=.04, cap=2, gap=.2)
@fx('knock', 2, -18, .05, 2, .3)
def _(v):
    k = lambda: mix(modes([190 + v * 30, 410, 730, 1250], .15, [.04, .03, .02, .01]), burst(.03, 500, 3000, .006) * .6)
    return mix(*[(k(), i * .17 + rnd(0, .02), rnd(.8, 1)) for i in range(3)])
@fx('lock', 2, -19, .05, 2, .1)
def _(v): return mix(click(2500, .03), (metal(700 + v * 80, .2, .04), .07, .6), (thump(220, 100, .12, .03), .07), (click(1800, .04), .07))
@fx('unlock', 2, -19, .05, 2, .1)
def _(v): return mix(*[(click(3000 + i * 300, .02), i * .05, .6) for i in range(3)], (metal(900 + v * 100, .25, .05), .18, .6), (thump(260, 140, .1, .025), .18, .8), (rec(119918, .8, 1.3, fo=.1), 0, .5))
@fx('door', 2, -19, .05, 2, .2)
def _(v):
    d = .7; return mix(click(1500, .04) * .6, bp(noise(d), 1500, 7000) * adsr(d, [(0, 0), (.08, 1), (.6, .5), (1, 0)]) * .5, lp(saw(glide(d, 90, 140 + v * 20), n=20), 700) * adsr(d, [(0, 0), (.1, 1), (.8, .8), (1, 0)]) * .5, (thump(150, 80, .15, .04), .62, .6))
@fx('doorSlam', 3, -16, .06, 2, .15)
def _(v): return verb(mix(speed(rec(48980, fo=.3), .85 + v * .12), thump(110, 40, .5, .12)), .8, .25)
def steps_from(i, a, b, n, d=.22):
    x = REC(i)[int(a * SR):int(b * SR)]; e = np.convolve(np.abs(x), np.ones(320) / 320, 'same'); out = []
    for _ in range(n):
        j = int(e.argmax()); s = max(0, j - N(.02)); out.append(fade(norm(x[s:s + N(d)]), .003, .08)); e[max(0, j - N(.4)):j + N(.4)] = 0
    return out
_st = {}
@fx('step', 5, -25, .08, 3, .08, pri=0)
def _(v):
    if 'a' not in _st: _st['a'] = steps_from(50725, 3, 15, 5)
    return mix(hp(_st['a'][v], 120), thump(120, 70, .1, .02) * .3)
@fx('sandstep', 5, -26, .08, 3, .08, pri=0)
def _(v):
    d = .24; return (bp(noise(d), 400, 3500) * .6 + crackle(d, 400, (1500, 7000), .003)) * adsr(d, [(0, 0), (.2, 1), (.5, .6), (1, 0)]) * (.6 + .4 * drift(d, 30))

# ------------------------------------------------------------------ elements and machines
@fx('hiss', 2, -22, .06, 2, .2)
def _(v): d = .9; return bp(noise(d), 2500 + v * 800, 10000) * adsr(d, [(0, 0), (.04, 1), (.5, .6), (1, 0)])
@fx('steam', 2, -21, .06, 2, .3)
def _(v): d = 1.6; return (bp(noise(d), 1200, 9000) * (.8 + .2 * drift(d, 12)) + bp(noise(d), 300, 900) * .4) * adsr(d, [(0, 0), (.05, 1), (.6, .7), (1, 0)])
def windn(d, lo=200, hi=1200):
    c = .5 + .5 * drift(d, 1.2); return sweepf(noise(d), lo, hi, 'bp', 2.5, c) * (.4 + .6 * c)
@fx('wind', 2, -21, .06, 1, .8)
def _(v): d = 2.5; return windn(d, 250, 1400) * adsr(d, [(0, 0), (.35, 1), (.65, .8), (1, 0)])
@fx('blow', 2, -19, .06, 2, .3)
def _(v): d = 1.4; return (lp(noise(d), 1500) + bp(noise(d), 400, 1200)) * (.8 + .2 * drift(d, 10)) * adsr(d, [(0, 0), (.1, 1), (.7, .8), (1, 0)])
def vacc(d, f=180):
    f = np.full(N(d), float(f)) if np.isscalar(f) else f
    return (saw(f, n=20) * .3 + sine(f * 4) * .25 + sine(f * 6.02) * .1) * (.9 + .1 * lfo(d, 30)) + bp(noise(d), 500, 4000) * .9
@fx('vacuum', 1, -19, .04, 1, .5)
def _(v): d = 2.2; return lp(vacc(d, path(d, [(0, 60), (.3, 190), (.8, 190), (1, 90)])), 5000) * adsr(d, [(0, 0), (.1, 1), (.8, 1), (1, 0)])
@fx('fire', 1, -20, .05, 2, .5)
def _(v): return mix(rec(363092, 3, 5.2, .2, .8), lp(noise(2.2), 300) * adsr(2.2, [(0, 0), (.2, 1), (.7, .8), (1, 0)]) * .5)
def roar(d): return drive(norm(lp(noise(d), 900)) * (.75 + .25 * drift(d, 15)) + bp(noise(d), 1500, 5000) * .3, 2)
@fx('flamer', 2, -18, .05, 2, .3)
def _(v): d = 1.3; return mix(roar(d) * adsr(d, [(0, 0), (.06, 1), (.75, .9), (1, 0)]), thump(100, 50, .3, .08) * .6)
def ratchet(d, rate=18, f=1800):
    return mix(sil(d), *[(mix(click(f * rnd(.8, 1.2), .03), modes([f * .4, f * .93], .06, .015) * .5), i / rate + rnd(0, .005), rnd(.6, 1)) for i in range(int(d * rate))])
@fx('gears', 2, -20, .05, 2, .2)
def _(v): d = 1.0; return fade(mix(ratchet(d, 16 + v * 6), lp(saw(70 + 10 * drift(d, 5), n=20), 500) * env(d, .05, rel=.1) * .5), .01, .1)
@fx('servo', 3, -21, .06, 3, .1)
def _(v):
    d = .4 + v * .1; f = path(d, [(0, 300 + v * 60), (.3, 520 + v * 60), (1, 480)]); return mix(bp(sq(f, duty=.3) + saw(f * 2.01, n=8) * .5, 300, 3500) * env(d, .02, rel=.06) * (.8 + .2 * lfo(d, 40)), (click(2000, .03), d, .5))
@fx('transform', 1, -15, .02, 1, 1, .4, 3)
def _(v):
    parts = [(lp(saw(path(2.6, [(0, 50), (.5, 90), (1, 60)]), n=30), 600) * adsr(2.6, [(0, 0), (.1, 1), (.9, 1), (1, 0)]), 0, .7), (ratchet(2.4, 14, 1200), .1, .6)]
    for i, t in enumerate((.2, .7, 1.1, 1.6, 2.0)):
        d = .4; parts += [(bp(sq(glide(d, 200 + i * 60, 600 + i * 80), duty=.3), 200, 3000) * env(d, .03, rel=.1), t, .3), (mix(metal(200 + i * 70, .6, .15), thump(120, 45, .4, .1)), t + .35, .7)]
    parts += [(mix(metal(150, 1.5, .4), thump(90, 35, .8, .2), burst(.5, 2000, 8000, .2) * .4), 2.6, 1.2)]
    return verb(mix(*parts), 1.5, .3)
@fx('powerUp', 1, -19, .02, 2, .2)
def _(v): d = .9; f = glide(d, 150, 1200); return verb(mix(lp(saw(f, n=12) + saw(f * 1.5, n=8) * .5, 3000) * adsr(d, [(0, .2), (.8, 1), (1, 0)]) * (.7 + .3 * lfo(d, 16)), (bell(hz(91), .5, .2), .75, .4)), .6, .2)
@fx('powerDown', 1, -19, .02, 2, .2)
def _(v): d = 1.1; f = glide(d, 900, 50); return lp(saw(f, n=16) + sine(f * .5), 2500) * adsr(d, [(0, 1), (.7, .6), (1, 0)])
@fx('fizzle', 2, -21, .06, 2, .15)
def _(v): d = .8; return mix(crackle(d, 120, (1500, 8000)) * env(d, .005, .3), sine(glide(d, 900, 120)) * env(d, .005, .2) * .3 * (.5 + .5 * np.sign(lfo(d, 20))), bp(noise(d), 3000, 9000) * env(d, .01, .2) * .3)
@fx('vhs', 1, -19, .03, 1, .3)
def _(v): return mix(rec(216766, 2.6, 4.6, .005, .3), (bp(sq(glide(.5, 200, 300)), 200, 2000) * env(.5, .05, rel=.1), .9, .15))
def chatter(d):
    """Tape racing: gabble far too fast to follow."""
    f = 500 + 250 * drift(d, 30); return formant(saw(f, n=12), (1200, 2800, 4200), (3, 4, 5)) * np.clip(drift(d, 35) + .3, 0, 1) + sine(2400 + 300 * drift(d, 4)) * .05 + bp(noise(d), 2000, 8000) * .08
@fx('rewind', 1, -21, .03, 1, .4)
def _(v): d = 1.5; return mix(chatter(d) * env(d, .08, rel=.2), click(1500, .04) * .5, (thump(200, 100, .1, .03), d, .5))
@fx('alarm', 2, -20, 0, 1, .8)
def _(v):
    d = .5; one = lambda: lp(sq(path(d, [(0, 600), (.7, 950), (1, 900)]) if v == 0 else np.where(T(d) < .25, 880., 660.), duty=.4), 3000) * env(d, .01, rel=.05)
    return verb(cat(one(), sil(.08), one()), .6, .2)
@fx('siren', 1, -21, 0, 1, 1)
def _(v): d = 2.6; f = 650 + 450 * np.sin(np.pi * T(d) / 1.3) ** 2; return verb(lp(saw(f, n=10) + sq(f, n=6) * .5, 2500) * env(d, .2, rel=.5), 1, .3)
@fx('klaxon', 1, -18, 0, 1, 1)
def _(v):
    d = .75; one = lambda: drive(lp(saw(path(d, [(0, 180), (.25, 260), (1, 255)]), n=30) + sq(130, d) * .5, 2500), 2.5) * env(d, .03, rel=.1)
    return verb(cat(one(), sil(.15), one()), 1, .25)

# ------------------------------------------------------------------ magic and energy
def sparkle(d, n, lo=84, hi=108, up=True):
    sc = [0, 2, 4, 7, 9]; notes = [m for m in range(lo, hi) if m % 12 in sc]
    return mix(sil(d), *[(bell(hz(notes[min(len(notes) - 1, int((i / n if up else rnd()) * len(notes)))]), .6, .18), d * i / n + rnd(0, .03), rnd(.4, 1)) for i in range(n)])
@fx('magic', 2, -19, .03, 2, .2)
def _(v): return verb(mix(sparkle(.7, 14, 79 + v * 3, 108), whoosh(.9, 1000, 6000, q=2, pk=.6) * .3), 1.4, .4)
@fx('shimmer', 2, -22, .03, 2, .2)
def _(v): d = 1.2; return verb(mix(sparkle(.8, 10, 88, 110, False), sum(sine(hz(m) * (1 + .004 * lfo(d, 6 + i)), d) for i, m in enumerate((84, 88, 91, 96))) * adsr(d, [(0, 0), (.4, 1), (1, 0)]) * .25), 1.5, .45)
@fx('teleport', 1, -18, .03, 2, .3)
def _(v):
    d = 1.8; x = sum(sine(glide(d, f, f * 2.5) * (1 + .01 * lfo(d, 11 + i))) for i, f in enumerate((400, 600, 803, 1210)))
    return verb(mix(x * (.6 + .4 * lfo(d, 22)) * adsr(d, [(0, 0), (.3, 1), (.7, .8), (1, 0)]) * .4, sparkle(1.4, 24, 84, 112, False) * .6, whoosh(d, 800, 6000) * .3), 1.2, .35)
def tractor(d):
    return (sum(sine(f * (1 + .02 * lfo(d, .5 + i * .25)), d) for i, f in enumerate((110, 165, 220.5, 331))) * .3 + lp(saw(55, d, n=20), 400) * .5) * (.7 + .3 * lfo(d, 4))
@fx('tractor', 1, -19, .02, 1, .5)
def _(v): return tractor(2.2) * adsr(2.2, [(0, 0), (.2, 1), (.75, 1), (1, 0)])
@fx('chime', 1, -20, 0, 3, .1)
def _(v): return verb(mix(bell(hz(88), 1.4, .5), (bell(hz(95), 1.2, .4), .09, .6)), 1, .3)
@fx('bell', 1, -18, .02, 2, .3)
def _(v): return mix(rec(76405, 0, 3.5, .002, 1.5), modes([196, 392, 466, 588, 784, 1046], 3, [1.5, 1.2, 1, .8, .6, .4]) * .4)
@fx('elevator', 1, -19, 0, 1, .5)
def _(v): return verb(mix(bell(hz(84), 1.5, .6), (bell(hz(80), 1.8, .7), .4)), 1, .25)
@fx('gong', 1, -15, .02, 1, .5, .4, 2)
def _(v):
    d = 4; fs = [98 * r for r in (1, 1.52, 2.03, 2.41, 2.98, 3.6, 4.17, 5.3, 6.7, 8.1)]
    x = sum(np.sin(2 * np.pi * f * T(d) + i) * env(d, .005 + i * .03, 1.6 / (1 + i * .25)) / (1 + i * .3) for i, f in enumerate(fs))
    return verb(mix(x, burst(1.5, 500, 5000, .4, .05) * .5, thump(90, 60, .5, .15)), 2, .3)


# ------------------------------------------------------------------ played by the band
def orch(name, build, secs, **k):
    k.setdefault('vary', 0); k.setdefault('cap', 1); k.setdefault('gap', .3); k.setdefault('pri', 2)
    add(name, lambda v: ORCH(lambda s: build(s, v), secs), **k)
def _roll(s, v): s.roll('kit', 0, 3.2, 's', 35, 105, 12); s.hit('cr', 3.2, 120); s.hit('k', 3.2, 120)
orch('drumroll', _roll, 3.0, db=-18)
def _timp(s, v): s.roll('timp', 0, 1.5, 41, 40, 110, 10); s.n('timp', 1.5, 2, 41, 127); s.n('timp', 1.5, 2, 36, 110)
orch('timpani', _timp, 2.6, db=-16)
def _sting(s, v):
    ch = [[48, 55, 60, 63, 67], [47, 53, 59, 62, 68], [45, 52, 57, 60, 64]][v]
    for nm in ('brass', 'strings', 'trombone', 'hit'): s.inst(nm, None, 110, 0, 90)
    for t, d, vel in ((0, .3, 110), (.5, 2.5, 127)):
        s.n('brass', t, d, ch[1:], vel, 0); s.n('strings', t, d, [p + 12 for p in ch[1:]], vel, 0); s.n('trombone', t, d, ch[:2], vel, 0); s.n('timp', t, d, 41 if v else 43, vel, 0)
    s.n('hit', .5, 1, ch[2], 110, 0); s.hit('cr', .5, 110)
orch('sting', _sting, 2.6, n=3, db=-16, duck=.5, gap=1)
def _sad(s, v):
    s.inst('t', 'trombone', 120, 0, 50)
    for i, p in enumerate((58, 57, 56)): s.n('t', i * .9, .8, p, 100, 0); s.expr('t', i * .9, i * .9 + .3, 60, 127); s.expr('t', i * .9 + .3, i * .9 + .8, 127, 80)
    s.n('t', 2.7, 3, 55, 105, 0); s.expr('t', 2.7, 3, 70, 127)
    for i in range(60): s.bend('t', 3 + i * .045, .45 * np.sin(i * .9) - i * .012)
    s.expr('t', 4.5, 5.7, 127, 40)
orch('sadTrombone', _sad, 3.4, db=-18, duck=.5, gap=1)
def _wah(s, v):
    s.inst('t', 'mute', 120, 0, 40)
    for i, p in enumerate((67 - v * 2, 66 - v * 2)):
        s.n('t', i * .6, .55 if i == 0 else 1.1, p, 110, 0); s.bend('t', i * .6, 0); s.slide('t', i * .6 + .15, i * .6 + (.55 if i == 0 else 1.1), 0, -.6 if i == 0 else -1.8)
orch('wahwah', _wah, 1.3, n=2, db=-20, gap=.6)
def _rim(s, v): s.hit('s', 0, 100); s.hit('ht', .22, 105); s.hit('k', .6, 110); s.hit('cr', .6, 105); s.hit('spl', .6, 90)
orch('rimshot', _rim, 1.6, db=-18)
def _org(s, v):
    s.inst('o', 'church', 120, 0, 100); s.n('o', 0, .5, [46, 58, 62, 65, 70], 100, 0); s.n('o', .6, 3, [46, 53, 58, 62, 65, 70, 74], 110, 0)
orch('organ', _org, 3.2, db=-18)
def _orgstop(s, v): s.inst('o', 'church', 120, 0, 60); s.n('o', 0, 3, [46, 58, 62, 65, 70, 74], 110, 0)
@fx('organStop', 1, -18, 0, 1, .5, pri=2)
def _(v):
    x = ORCH(lambda s: _orgstop(s, 0), 1.6); d = .7; r = np.concatenate([np.ones(N(.08)), glide(d, 1, .25)]); y = varispeed(x, r)
    return verb(y * np.linspace(1, 0, len(y)) ** .7, 1.5, .35)
@fx('kazoo', 2, -21, .03, 2, .3)
def _(v):
    out = []
    for m, d in (((72, .15), (76, .15), (79, .4)) if v == 0 else ((79, .15), (78, .15), (77, .45))):
        f = hz(m) * (1 + .015 * lfo(d, 6)); out.append(formant(drive(saw(f, n=30), 3), (900, 1800, 3000), (2, 3, 4)) * env(d, .02, rel=.05))
    return cat(*out)
def _cym(s, v): s.hit('cr' if v == 0 else 'cr2', 0, 115)
orch('cymbal', _cym, 1.6, n=2, db=-20, cap=2, gap=.1, vary=.03, pri=1)
def _snare(s, v): s.hit('s' if v != 1 else 'S', 0, 105 + v * 8)
orch('snare', _snare, .4, n=3, db=-19, cap=4, gap=.03, vary=.04, pri=1)
