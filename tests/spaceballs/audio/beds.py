"""Held sounds and the air of each place."""
import numpy as np
import dsp, sfx
from dsp import *

LOOPS, AMB = {}, {}
def loop(name, db=-20, d=3.0, xf=.4):
    def w(f): LOOPS[name] = (lambda: loopify(f(d + xf)[:N(d + xf)], xf), db); return f
    return w
def amb(name, db=-26, d=10.0, xf=1.5):
    def w(f): AMB[name] = (lambda: loopify(fit(f(d + xf), d + xf), xf), db); return f
    return w
def fit(x, d):
    n = N(d); return x[:n] if len(x) >= n else np.concatenate([x, np.zeros(n - len(x))])
def bed(i, a, d): return norm(sfx.REC(i)[int(a * SR):int(a * SR) + N(d)])
def room(d, f=200, g=1.): return norm(lp(noise(d), f, 2)) * g
def air(d, a=800, b=5000): return norm(bp(noise(d), a, b))
def drone(d, fs, wob=.3): return sum(sine(f, d) * (1 - wob + wob * (.5 + .5 * np.sin(2 * np.pi * T(d) * (k + 1) / d))) / (k + 1) ** .5 for k, f in enumerate(fs))
def scatter(d, n, fn, g=1.): return fit(mix(sil(d), *[(fn(), rnd(0, d - 1), g * rnd(.4, 1)) for _ in range(n)]), d)

# ------------------------------------------------------------------ loops
loop('engine')(lambda d: sfx.engine(d))
loop('hum', -21, 2)(lambda d: sfx.hum(d))
loop('saberLock', -19, 2)(lambda d: sfx.hum(d, 98) + sfx.hum(d, 104) + crackle(d, 250, (1000, 9000)) * 1.2 + drive(fm(190 + 20 * drift(d, 8), d, 2.71, 4), 2) * .25)
def cyc(name, one, gap, db=-22):
    LOOPS[name] = (lambda: fit(one, gap), db)
_d = .5
cyc('alarm', lp(sq(path(_d, [(0, 600), (.7, 950), (1, 900)]), duty=.4), 3000) * env(_d, .01, rel=.05), .65)
cyc('siren', lp(saw(650 + 450 * np.sin(np.pi * T(2.6) / 2.6) ** 2, n=10), 2500), 2.6)
cyc('klaxon', drive(lp(saw(path(.75, [(0, 180), (.25, 260), (1, 255)]), n=30) + sq(130, .75) * .5, 2500), 2.5) * env(.75, .03, rel=.1), 1.0, -21)
loop('vacuum')(lambda d: lp(sfx.vacc(d), 5000))
loop('blow')(lambda d: (lp(noise(d), 1500) + bp(noise(d), 400, 1200)) * (.8 + .2 * drift(d, 8)))
loop('warp')(lambda d: sum(saw(f, d, n=10) for f in (110, 110.8, 165.3, 220.4)) * .3 * (.7 + .3 * lfo(d, 8)) + sfx.windn(d, 800, 4000) * 2 + room(d, 150))
loop('sputter')(lambda d: fit(sfx.sputter(d), d) + sfx.engine(d, 40) * .3)
loop('tractor', -20, 4)(sfx.tractor)
loop('schwartz', -21, 4)(lambda d: drone(d, [196, 294, 392.5, 588, 785, 1176], .6) * (.8 + .2 * lfo(d, 5)) + fit(sfx.sparkle(d, 30, 84, 108, False), d) * .5 + air(d, 3000, 9000) * .08)
loop('strain', -21, 2)(lambda d: drive(lp(saw(65 + 6 * drift(d, 6), n=30) + saw(97.8, d, n=20), 900), 2) * (.7 + .3 * lfo(d, 11)) + bp(noise(d), 500, 2000) * .3)
loop('wind', -21, 5, 1)(lambda d: sfx.windn(d, 200, 1300) + room(d, 200, .3))
loop('fire', -21, 4)(lambda d: bed(363092, 6, d) + room(d, 250, .25))
loop('static', -24, 2)(lambda d: bp(noise(d), 500, 7000) * (.7 + .3 * drift(d, 20)) + crackle(d, 60))
loop('rumble', -17, 4)(lambda d: drive(room(d, 140) * (.75 + .25 * drift(d, 5)) + .4 * sine(41, d), 1.5))
cyc('heartbeat', sfx.FX['heartbeat']['fn'](0), .85, -18)
loop('gears', -22, 2)(lambda d: fit(sfx.ratchet(d, 16), d) + lp(saw(70, d, n=20), 500) * .5)
loop('rewind', -23, 2)(sfx.chatter)
loop('gallop', -21, 2.0, .15)(lambda d: bed(197212, .2, d))
loop('flamer')(sfx.roar)
loop('steam', -23)(lambda d: bp(noise(d), 1200, 9000) * (.85 + .15 * drift(d, 10)))

# ------------------------------------------------------------------ ambience
def blips(): return lp(cat(*[cat(sine(hz(int(rnd(80, 98))), .05) * env(.05, .005, .02), sil(.04)) for _ in range(int(rnd(2, 6)))]), 4000)
def far(x, f=1500, sec=1.5): return verb(lp(x, f), sec, .6, 3000)
def drip(): return verb(sine(glide(.06, rnd(700, 1200), rnd(1500, 2400))) * env(.06, .002, .02), 1.5, .7)
def clank(): return far(metal(rnd(150, 400), 1, .3), 1500, 2)

amb('space', -30)(lambda d: drone(d, [55, 82.5, 110.3, 164.6], .5) * .5 + room(d, 120, .6) + sfx.windn(d, 300, 900) * .5)
amb('bridge')(lambda d: room(d, 180) * .8 + drone(d, [60, 120, 180.5], .2) * .25 + air(d, 1000, 4000) * .05 + scatter(d, 9, blips, .12) + scatter(d, 2, lambda: sfx.FX['sweep']['fn'](0), .05))
amb('chapel', -28)(lambda d: far(bed(432331, 5, d), 1200, 2.5)[:N(d)] * .5 + room(d, 150, .5) + air(d, 500, 2000) * .05)
amb('palace', -27)(lambda d: bed(415027, 5, d) * .35 + hp(bed(184870, 0, d), 1500) * .5 + sfx.windn(d, 300, 800) * .5)
amb('rv')(lambda d: sfx.engine(d, 48, .7) * .7 + room(d, 250, .6) + scatter(d, 6, lambda: fit(sfx.ratchet(.25, 30, 2500), .3), .06) + scatter(d, 3, blips, .06))
amb('car')(lambda d: drone(d, [70, 140.5, 211], .3) * .5 + room(d, 300, .7) + air(d, 600, 2500) * (.1 + .05 * drift(d, 1)))
amb('office', -28)(lambda d: bed(108695, 10, d) * .6 + room(d, 200, .5) + air(d, 500, 3000) * .08)
amb('control')(lambda d: room(d, 220) * .8 + drone(d, [50, 100, 150.4, 400], .3) * .3 + scatter(d, 16, blips, .12) + far(bed(243373, 20, d), 900)[:N(d)] * .25)
amb('desert', -26)(lambda d: sfx.windn(d, 180, 1100) * 1.5 + sfx.windn(d, 600, 2500) * .5 + room(d, 150, .4))
amb('night', -28)(lambda d: bed(146033, .5, d) * .5 + bed(129678, 3, d) * .3 + sfx.windn(d, 150, 600) * .8 + bed(363092, 8, d) * .25)
amb('temple', -27)(lambda d: bed(177958, 10, d) * .5 + drone(d, [65.4, 98, 130.9, 196.3], .6) * .35 + room(d, 120, .5) + scatter(d, 5, drip, .15))
amb('city', -25)(lambda d: lp(bed(17924, 20, d), 3000) * .7 + room(d, 150, .6) + scatter(d, 2, lambda: far(sfx.FX['flyby']['fn'](1), 1200), .3) + scatter(d, 1, lambda: far(sfx.FX['siren']['fn'](0), 1500), .08))
amb('prison', -27)(lambda d: room(d, 160) * .8 + drone(d, [60, 120.2, 240], .2) * .2 + scatter(d, 5, drip, .2) + scatter(d, 2, clank, .25))
amb('alarm', -25, 8, .5)(lambda d: room(d, 200) * .7 + fit(far(np.tile(LOOPS['klaxon'][0](), 12), 1800, 1.2), d) * .35 + fit(np.tile(LOOPS['alarm'][0](), 20), d) * .08 + scatter(d, 3, lambda: sfx.FX['steam']['fn'](0), .15))
amb('canal', -26)(lambda d: room(d, 200) + sfx.windn(d, 200, 700) * 1.5 + scatter(d, 7, drip, .25) + scatter(d, 3, clank, .2) + drone(d, [73, 109.7], .5) * .3)
amb('diner', -26)(lambda d: bed(28204, 20, d) * .8 + hp(bed(239639, 2, d), 2000) * .08 + scatter(d, 3, lambda: sfx.rec(33986, 3.2, 3.8, fo=.2), .12))
amb('beach', -25, 12, 2)(lambda d: bed(531015, 10, d) + scatter(d, 2, lambda: far(sfx.rec(166703, 1, 3, .1, .6), 4000, 1), .15))
amb('crowd', -25)(lambda d: bed(432331, 20, d) * .8 + bed(243373, 5, d) * .5)
