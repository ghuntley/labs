#!/usr/bin/env python3
"""Seamless loops: the held effects and the beds ambiences are built from.
   python3 loops.py [ids...] -> <work>/loops/<id>.wav"""
import sys, os
import numpy as np
from design import *
import sfx as X

LOOPS = {}


def loop(d, level=-24, kbps=48):
    def deco(f): LOOPS[f.__name__.rstrip('_')] = (f, d, level, kbps); return f
    return deco


def B(key, d, g=0, xf=1.5, **kw):
    """A recorded bed at a set loudness."""
    flt = kw.pop('f', None); x = bed(key, d, xf, **kw)
    if flt: x = circ(flt, x, .5)
    return lufs(x, -24 + g)


def S(x, g=0): return lufs(f32(x), -24 + g)


def tiled(x, n, xf=.5):
    """Repeat material with crossfades until it fills n samples plus a crossfade."""
    k = N(xf); out = x.copy(); w = np.linspace(0, 1, k, dtype=np.float32)
    while len(out) < n + k: out = np.concatenate([out[:-k], out[-k:] * np.sqrt(1 - w) + x[:k] * np.sqrt(w), x[k:]])
    return out


def L(x, d, xf=1.0): return xloop(tiled(x, N(d + xf)), d, xf)


def tame(x):
    """Holds down stray peaks in crackly material."""
    x = lufs(x, -24); return circ(lambda z: limit(comp(z, -22, 4, .002, .08), .3, .002, .04), x, .5)


def hits(n, items):
    o = np.zeros(n, np.float32)
    for x, t, g in items: put(o, x, t, g, wrap=True)
    return o


def strings_loop(notes, d, r, inst='vc', v=.5):
    return L(bowed(notes, d + 2, r, inst, v, att=.01)[N(.5):], d, 1.5)


# ------------------------------------------------------------------ held effects
@loop(8, -22, 40)
def tuneHum(r, d):
    """Harmonic pressure held steady: D and its partials slowly beating against each other."""
    n = N(d); o = np.zeros(n, np.float32)
    for h, a in ((1, 1), (2, .8), (3, .55), (4, .45), (5, .2), (6, .3), (8, .18)):
        f = D2 * h; o += (ltone(n, f) + .7 * ltone(n, f + (1 + h % 3) / d * 2, .3)) * a * (1 + .3 * lfo(n, 2 + h, h * .1))
    air = lnoise(n, r, 300, 2500, -3) * (.6 + .4 * wander(n, 10, r))
    buzz = circ(lambda z: bp(z, 200, 2400), f32(sat(o / 3, 4)))  # the electric edge
    return S(o) + S(buzz, -13) + S(air, -12) + S(strings_loop([50, 57], d, r, 'vc', .5), -8) + S(lnoise(n, r, 30, 90), -10)


@loop(8, -23, 40)
def tuneHigh(r, d):
    """The upper partials that open as the pressure rises."""
    n = N(d); o = np.zeros(n, np.float32)
    for h in (6, 8, 9, 10, 12, 15, 16, 18, 20, 24):
        f = D2 * h; o += (ltone(n, f, h * .1) + ltone(n, f + 3 / d * (1 + h % 4))) / (h / 6) ** .7 * (.55 + .45 * lfo(n, 8 + (h * 7) % 40, h * .37))
    sh = fold(shimmer(d + 1, r, (86, 93, 98, 100, 102, 105), 16), n)
    return S(o) + S(strings_loop([74, 81, 86], d, r, 'vlnT', .6), -5) + S(sh, -10) + S(lnoise(n, r, 2000, 7000) * (.6 + .4 * wander(n, 16, r)), -14)


@loop(8, -22, 40)
def machine(r, d):
    n = N(d)
    teeth = [lp(realclank(q, -9 - q, .4), 3000) for q in (1, 2, 4, 8)]
    g = hits(n, [(teeth[(i * 3) % 4 if i % 2 else 0], i * .25 + r.uniform(0, .01), 1 if i % 4 == 0 else .5) for i in range(32)]
             + [(lp(thump(80, 40, .4, .08), 300), i * 1.0, .8) for i in range(8)] + [(realclank(3, -12, 1.5), 2.5, .6), (realclank(6, -14, 1.5), 6.5, .6)])
    pist = lnoise(n, r, 1500, 6000) * np.maximum(0, lfo(n, 8, .3)) ** 8
    # a clock mechanism slowed until its teeth are the size of doors
    works = L(slow(rec('clockwork', 3, 4), -20), d); crank = L(slow(rec('crank', .5, 10), -14), d)
    return B('chug', d, 0, rate=.7, span=15) + S(g, -3) + S(works, -5) + S(crank, -9) + B('machine', d, -8, rate=.75, span=15) + S(pist, -15) + S(lnoise(n, r, 25, 120), -9)


@loop(4, -22, 40)
def engine(r, d):
    n = N(d); x = L(rec('engine2', .3, 5), d, .6)
    # an unhurried straight-six: 25 firing pulses a second
    ph = (np.arange(n) / n * 100) % 1; pulse = f32(np.exp(-ph * 5)) * (1 + .3 * lfo(n, 50))
    body = circ(lambda z: lp(z, 400), pulse - pulse.mean(), .2)
    return S(x) + S(body, -6) + S(ltone(n, 50) + .5 * ltone(n, 75), -12)


@loop(10, -21, 40)
def train(r, d):
    n = N(d); cl = [lp(clank(r, 160 + 30 * q, .3, .05), 2500) + fit(thump(110, 60, .3, .05), N(.3)) for q in range(3)]
    items = []
    for i in range(int(d)):
        t = i * 1.0
        for j, o in enumerate((0, .13, .55, .68)): items.append((cl[(i + j) % 3], t + o, .8 if j % 2 == 0 else .6))
    return B('train', d, 0, t=24) + S(hits(n, items), -7) + S(L(rec('trainLoop'), d), -8)


@loop(8, -24, 40)
def rain(r, d): return B('rain', d, 0, f=lambda x: hp(x, 150)) + B('rain2', d, -6)


@loop(8, -23, 40)
def fire(r, d):
    return S(tame(L(rec('fire3', 5, 9.2), d, 1))) + S(tame(L(rec('fire2', 20, 9.2), d, 1)), -4) + S(tame(L(rec('fire', 0, 9.2), d, 1)), -6)


@loop(4, -27, 32)
def clock(r, d):
    n = N(d); ev = events('clock', 4, .3, gap=.5)
    return loopverb(hits(n, [(lvl(ev[i % 2], -20), i * 1.0, 1) for i in range(4)] + [(lvl(synth.tick(i % 2, i), -30), i * 1.0, 1) for i in range(4)]), .6, .15)


@loop(4, -22, 40)
def clockBig(r, d):
    """The great clock under the city."""
    n = N(d); ev = events('clock', 4, .3, gap=.5); items = []
    for i in range(4):
        items += [(lvl(slow(ev[i % 2], -12), -18), i * 1.0, 1), (lvl(slow(ev[i % 2], -5), -22), i * 1.0, 1), (lp(realclank(2 + i % 2, -12, .5), 2500), i * 1.0, .12)]
    return loopverb(hits(n, items), 2.5, .45)


@loop(8, -25, 40)
def water(r, d): return B('lap', d, 0) + B('lap2', d, -5)


# extras
@loop(8, -20, 40)
def grind(r, d):
    n = N(d)
    a = L(slow(rec('grind', 2.2, 6.5), -5), d); b = L(slow(rec('rocks', .5, 5), -6), d)
    c = L(slow(rec('gravel', 10, 8), -5), d); e = L(peak(slow(loudest('rockslide', 7), -7), 600, -5, 1), d)
    judder = .65 + .35 * wander(n, 40, r)
    cr = fold(crumble(d, r, 140, 300, 4000), n) * (.6 + .4 * wander(n, 12, r))
    return S(e) + S(b, -2) + S(a * judder, -4) + S(c, -6) + S(cr, -11) + S(lnoise(n, r, 28, 140, -3) * (.8 + .3 * wander(n, 10, r)), -8)


@loop(8, -22, 40)
def strain(r, d):
    n = N(d)
    a = L(slow(rec('groan', 3.5, 4.5), -9), d, 1.5)
    b = L(slow(rec('groan4'), -12), d, .5)
    c = L(hp(slow(rec('timber', 13, 7), -10), 120), d, 1.5)
    fr = L(friction(d + 2, r, 48, 1.0), d, 1.5)
    return S(a) + S(b, -5) + S(c, -5) + S(fr, -9) + S(lnoise(n, r, 28, 120), -10)


@loop(8, -21, 24)
def rumble_(r, d):
    n = N(d); lo = lnoise(n, r, 25, 150, -3) * (.8 + .3 * wander(n, 12, r))
    grit = circ(lambda z: bp(sat(z * 3, 4), 120, 700), f32(lo))  # harmonics a phone can play
    return S(lo) + B('rumble', d, -3) + S(grit, -9) + S(lnoise(n, r, 150, 600, -4) * (.6 + .4 * wander(n, 30, r)), -10)


@loop(12, -21, 32)
def city(r, d):
    """The whole city at work, heard from everywhere at once."""
    n = N(d); items = []
    for i in range(7): items.append((lp(realclank(1 + i, -15 - (i % 3) * 2, 2.5), 1800), i * 1.7 + r.uniform(0, .5), r.uniform(.4, 1)))
    for i in range(3): items.append((lp(X.steel(4, r, ['groan', 'groan2', 'groan3'][i], [-10, -12, -6][i], 1), 2000), i * 4 + .5, 2))
    for i in range(4): items.append((lp(X.steel(3, r, 'groan4', -14 - i, 0), 2500), i * 3 + 1.2, 1.5))
    far = loopverb(hits(n, items), 3.5, .8, .6)
    g = L(lp(slow(rec('rocks', .5, 5), -9), 1800), d, 2); g2 = L(lp(slow(rec('gravel', 8, 10), -8), 1500), d, 2)
    works = L(lp(slow(rec('clockwork', 10, 5), -22), 1500), d)
    return S(far) + S(g, -3) + S(g2, -6) + S(works, -10) + S(lnoise(n, r, 25, 130, -3) * (.8 + .3 * wander(n, 10, r)), -4) + B('rumble', d, -8, t=20)


@loop(6, -21, 40)
def clash(r, d):
    n = N(d); o = np.zeros(n, np.float32)
    for f in (D2, A2, D3, D2 * 1.0595, A2 * 1.414, D3 * 1.0595, D3 * 2):
        for h in range(1, 7): o += ltone(n, f * h, r.random()) / h
    o = sat(o / 6, 2.5) * (.7 + .3 * lfo(n, 42)) * (.8 + .2 * wander(n, 20, r))
    z = fold(arcz(d, r, 40), n)
    st = strings_loop([50, 51, 56, 57], d, r, 'vcT', .9)
    return S(circ(lambda x: lp(x, 3000), f32(o)), -2) + S(st, -3) + S(z, -9) + S(lnoise(n, r, 30, 200), -6) + S(lnoise(n, r, 500, 4000) * (.5 + .5 * wander(n, 30, r)), -10)


@loop(10, -25, 32)
def wind(r, d):
    n = N(d); w = lnoise(n, r, 300, 1200, -3) * (.55 + .45 * wander(n, 6, r))
    return B('windbed', d, 0) + S(w, -12)


@loop(4, -26, 32)
def steam(r, d):
    n = N(d); return S(lnoise(n, r, 2500, 11000, 0) * (.85 + .15 * wander(n, 20, r))) + S(L(hp(rec('steam', .6, 1.6), 1500), d, .4), -3)


# ------------------------------------------------------------------ ambience beds
@loop(12, -26, 32)
def b_city(r, d): return B('city', d, 0, 2, f=lambda x: hp(lp(x, 3500), 70)) + B('city2', d, -4, 2, f=lambda x: hp(x, 70))
@loop(12, -28, 24)
def b_far(r, d):
    """Distant city through walls or from a height."""
    n = N(d); return B('city2', d, 0, 2, f=lambda x: lp(x, 500)) + S(lnoise(n, r, 40, 300, -4), -6)
@loop(10, -28, 32)
def b_alley(r, d): return B('alley', d, 0, 2, f=lambda x: hp(lp(x, 2500), 60)) + B('trickle', d, -14, 2, f=lambda x: lp(x, 3000))
@loop(10, -32, 24)
def b_room(r, d):
    n = N(d); return B('room', d, 0, 2, f=lambda x: lp(hp(x, 80), 2500)) + S(lnoise(n, r, 90, 700, -4), -5)
@loop(10, -28, 24)
def b_murmur(r, d):
    """Voices too far off to make out."""
    return B('bar2', d, 0, 2, f=lambda x: lp(hp(x, 150), 1400)) + S(loopverb(B('lobby', d, 0, 2, f=lambda x: lp(x, 1200)), 1.5, .5), -4)
@loop(12, -26, 40)
def b_bar(r, d): return B('bar', d, 0, 2, f=lambda x: lp(hp(x, 120), 4500)) + B('bar2', d, -8, 2, t=30, f=lambda x: lp(x, 2500))
@loop(10, -27, 40)
def b_bath(r, d):
    x = B('pool', d, 0, 2) + B('shower', d, -12, 2, f=lambda x: lp(x, 4000)) + B('lap', d, -6, 2)
    return loopverb(x, 2.8, .7, .25)
@loop(10, -28, 40)
def b_lab(r, d):
    n = N(d); hum = sum(ltone(n, 60 * h) / h ** 1.2 for h in (1, 2, 3, 5)) * (.85 + .15 * lfo(n, 3))
    bub = L(rec('bubbles', 3, 3.4), d, .5)
    glass = strings_loop([74, 81], d, r, 'glass', .4)
    return S(hum, -6) + S(bub, -2) + B('bubbles2', d, -6, 1.5, t=14) + S(glass, -16) + B('chug2', d, -14, 1.5, rate=.5, f=lambda x: lp(x, 800))
@loop(14, -25, 24)
def b_under(r, d):
    n = N(d); drone = sum(ltone(n, f) * a for f, a in ((D1, 1), (D1 * 1.5, .5), (D2, .8), (D2 * 1.5, .4), (D2 * 2, .3), (D2 * 3, .12)))
    drone = drone + sum(ltone(n, f + 2 / d) * .6 for f in (D2, D2 * 1.5, D2 * 2.5))
    drone = drone * (.75 + .25 * lfo(n, 2))
    pulse = hits(n, [(lp(thump(60, 32, 1.5, .4, .2), 200), i * 3.5, 1) for i in range(4)])
    return S(drone, -2) + B('boiler', d, -6, 2, f=lambda x: lp(x, 700)) + B('hall', d, -8, 2, t=14) + S(loopverb(pulse, 3, .5), -8) + S(lnoise(n, r, 200, 900, -3) * (.5 + .5 * wander(n, 8, r)), -14)
@loop(10, -27, 24)
def b_station(r, d):
    n = N(d); return loopverb(B('station2', d, 0, 2, f=lambda x: lp(x, 1800)) + S(lnoise(n, r, 30, 200, -3), -6), 2.5, .5) + B('neon', d, -22)

@loop(10, -28, 40)
def b_tank(r, d):
    n = N(d); pump = (ltone(n, 100) + .6 * ltone(n, 200) + .3 * ltone(n, 300)) * (.8 + .2 * lfo(n, 5))
    return S(L(rec('tank2', .3, 7.6), d, 1)) + S(pump, -14) + B('bubbles2', d, -8, 1.5, t=44, rate=1.2) + S(lnoise(n, r, 50, 400, -4), -10)
@loop(10, -27, 40)
def b_river(r, d): return B('lap2', d, 0, 2) + B('river', d, -9, 2, f=lambda x: lp(x, 2500)) + B('harbor', d, -8, 2, f=lambda x: lp(x, 1500))
@loop(10, -28, 40)
def b_canal(r, d):
    n = N(d); x = B('sewer', d, -3, 2, f=lambda x: lp(x, 3500)) + B('lap', d, 0, 2, rate=.85)
    return loopverb(x, 3, .8, .5) + S(lnoise(n, r, 30, 160), -10)
@loop(10, -26, 24)
def b_car(r, d):
    n = N(d); return B('car', d, 0, 1.5, f=lambda x: lp(x, 1800)) + S(L(slow(rec('engine2', .3, 5), -3), d, .6), -8) + S(lnoise(n, r, 100, 800, -4), -10)
@loop(8, -40, 24)
def b_frozen(r, d):
    """Near silence. One faint held tone, as if the air itself had stopped."""
    n = N(d)
    tone = .6 * ltone(n, D2) + ltone(n, D2 * 2) + .6 * ltone(n, D2 * 3 + 1 / d) + .3 * ltone(n, D2 * 4) + .15 * ltone(n, D3 * 4) * (.6 + .4 * lfo(n, 1))
    return S(tone) + S(ltone(n, 3520) * (.5 + .5 * lfo(n, 2)), -30) + S(lnoise(n, r, 80, 600, -4), -16)
@loop(12, -28, 24)
def b_space(r, d):
    n = N(d); o = np.zeros(n, np.float32)
    for i, m in enumerate((26, 38, 45, 50, 57, 64, 69, 76)):
        f = float(hz(m)); o += (ltone(n, f) + ltone(n, f + (i % 3 + 1) / d)) * (.6 + .4 * lfo(n, 1 + i % 3, i * .2)) / (1 + i * .5)
    return S(o) + S(lnoise(n, r, 100, 1500, -5) * (.6 + .4 * wander(n, 5, r)), -10) + S(strings_loop([81, 88], d, r, 'glass', .4), -16)
@loop(14, -25, 40)
def b_surf(r, d): return S(xloop(rec('beach', 4, d + 2.6), d, 2.5)) + B('sea', d, -8, 2)
@loop(14, -24, 40)
def b_sea(r, d): return S(xloop(rec('sea', 6, d + 2.6), d, 2.5)) + B('sea2', d, -6, 2)
@loop(12, -30, 40)
def b_memory(r, d):
    warm = strings_loop([62, 66, 69, 76], d, r, 'ooh', .4)
    return B('birds', d, 0, 2, f=lambda x: bp(x, 700, 6000)) + B('vinyl', d, -14, 1) + S(warm, -9) + S(xloop(bp(rec('beach', 8, d + 2), 300, 3000), d, 2), -10)


def render(name):
    f, d, level, kbps = LOOPS[name]
    x = f32(np.nan_to_num(f(rng(name), d)))
    assert len(x) == N(d), (name, len(x), N(d))
    x = circ(lambda z: hp(z, 25), x, 1)
    x = lufs(x, level)
    if pk(x) > .89: x = circ(lambda z: limit(z, .89), x, .5)
    return x


def job(name):
    try: save(f'{WORK}/loops/{name}.wav', render(name)); return name, ''
    except Exception:
        import traceback; return name, traceback.format_exc()


if __name__ == '__main__':
    from multiprocessing import Pool
    bad = 0
    with Pool(3) as p:
        for nm, err in p.imap_unordered(job, sys.argv[1:] or list(LOOPS)):
            if err: print('FAILED', nm, err, flush=True); bad += 1
    print('done'); sys.exit(1 if bad else 0)
