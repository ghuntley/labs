#!/usr/bin/env python3
"""Every one-shot effect. python3 sfx.py [ids...]  -> <work>/sfx/<id>.<n>.wav"""
import sys, os, json
import numpy as np
from design import *
from design import whoosh as gust

FX = {}


def fx(bank, level=-20, n=1):
    """level: loudness of the loudest 200 ms, in dB. Footsteps sit near -30, gunshots near -11."""
    def deco(f):
        FX[f.__name__.rstrip('_') if not f.__name__.startswith('_') else f.__name__] = (f, bank, level, n); return f
    return deco


def steps(key, i, d=.32, **kw):
    ev = events(key, 8, d, **kw); return ev[i % len(ev)]


# ------------------------------------------------------------------ footsteps
@fx('core', -29, 5)
def step(r, i): return mix(lvl(hp(steps('step', i, .3, t=2), 70), -20), (thump(120, 70, .12, .025), 0, .12))
@fx('core', -29, 5)
def stepWood(r, i): return mix(lvl(peak(steps('stepWood', i, .32), 180, 4), -20), (thump(150, 95, .15, .035), .005, .15))
@fx('core', -29, 5)
def stepTile(r, i): return mix(lvl(hp(steps('stepTile', i, .28), 120), -20), (burst(.05, r, .006, 1500, 6000), .008, .25))
@fx('core', -28, 5)
def stepMetal(r, i): return mix(lvl(steps('stepMetal', i, .45), -20), (clank(r, r.uniform(210, 260), .4, .09, .3), .01, .12))
@fx('core', -28, 3)
def stepWater(r, i): return lvl(steps('stepWater' if i < 3 else 'stepWater2', i, .45, gap=.4), -20)
@fx('core', -29, 4)
def stepGravel(r, i): return lvl(steps('stepGravel', i, .38), -20)
@fx('core', -33, 3)
def stepSoft(r, i): return lp(lvl(steps('stepSoft', i, .28), -20), 1800)
@fx('core', -24, 2)
def land(r, i): return mix(lvl(steps('step', i + 5, .3), -18), (lvl(steps('step', i + 2, .3), -20), .05), (thump(110, 50, .3, .07), 0, .5), (lvl(cut('cloth', .4, 1 + i), -28), 0))
@fx('core', -30, 2)
def cloth(r, i): return fade(loudest('cloth', .5, i * 1.2, 1.4), .05, .2)


# ------------------------------------------------------------------ doors and rooms
@fx('core', -22, 2)
def door(r, i):
    if i == 0: return mix(lvl(cut('latch', .25), -22), (lvl(cut('door', .7), -20), .03), (lvl(seg(rec('creak'), 1.75, .9), -30) * adsr(N(.9), .1, .4), .12))
    return mix(lvl(cut('door2', 1.5, .3, fo=.5), -20))
@fx('core', -21, 2)
def doorClose(r, i): return lvl(cut(['doorClose', 'doorClose2'][i], .9, thr=-30), -20)
@fx('core', -14, 2)
def doorSlam(r, i):
    x = slow(cut('doorSlam', 1.2), -1.5 * i)
    return mix(lvl(x, -16), (thump(100, 50, .3, .06), .01, .2))
@fx('core', -22, 2)
def doorLocked(r, i): return fade(seg(rec('locked'), [1.3, 3.0][i], 1.0), .01, .15)
@fx('core', -19, 2)
def knock(r, i):
    if i: return cut('knock2', .8)
    h = events('knock', 3, .2, gap=.15)
    return mix(*[(lvl(h[j % len(h)], -20), j * .21, 1 - j * .08) for j in range(3)])
@fx('core', -24, 3)
def creak(r, i):
    if i == 0: return fade(seg(rec('creak'), 0, 1.0), .01, .4)
    if i == 1: return fade(seg(rec('creak'), 1.7, 1.5), .08, .4)
    return fade(slow(cut('creakWood', .9), -3), .01, .3)
@fx('world', -21)
def elevator(r, i):
    bell = lvl(cut('deskbell', 1.6, fo=.8), -21)
    gate = lvl(fade(seg(rec('gate'), 2.75, 1.6), .03, .3), -21)
    return mix((bell, 0), (lvl(realclank(4, -8, .5), -25), .45), (gate, .5), (lvl(realclank(2, -10, .6), -23), 1.9))
@fx('world', -18)
def phoneRing(r, i): return cut('phone', 2.5, fo=.5)
@fx('world', -23)
def phonePick(r, i): return mix(lvl(cut('pick', .45), -20), (pluck('chimes', 93, r, .3)[:N(.4)] * decay(N(.4), .08), .02, .5))
@fx('world', -23)
def phoneHang(r, i): return mix(lvl(slow(cut('pick', .45), -3), -20), (pluck('chimes', 91, r, .3)[:N(.5)] * decay(N(.5), .1), .03, .6))
@fx('world', -25)
def phoneDial(r, i): return cut('dial', 2.2, fo=.3)


# ------------------------------------------------------------------ clocks and machines
def bigtick(r, i, f=1.0):
    return mix(lvl(synth.tick(i % 2, i), -22), (lvl(slow(synth.tick(i % 2, i), -12 * f), -20), 0), (lvl(cut('clock', .2, 1 + i), -26), 0))

@fx('core', -27, 2)
def clockTick(r, i): return mix(lvl(events('clock', 4, .15, gap=.3)[i], -20), (lvl(synth.tick(i, 1), -27), .005))
@fx('city', -15)
def clockChime(r, i):
    real = lvl(fade(slow(peakat('strike', 1.3, .02), -4), .002, .7), -19)
    return mix((lvl(cut('tollbell', 4.5, fo=2), -16), 0), (real, 0), (lvl(fade(cut('bell', 2.6, 1.5), .002, 1.2), -21), 0))
@fx('city', -16)
def clockStop(r, i):
    # one last heavy stroke, and the ringing of the world is arrested in mid-air
    ring = mix(lvl(cut('tollbell', 1.0), -20), (lvl(mono(synth.toll(50, .8, 3)), -21), 0))[:N(.7)]
    ring = varispeed(ring, curve(len(ring), [(0, 1), (.3, .97), (1, .6)])); ring = fade(ring, .001, .03)
    end = len(ring) / SR
    return mix((lvl(bigtick(r, 0), -17), 0), (lvl(fade(realclank(3, -12, .6), .001, .4), -19), 0), (ring, 0),
               (lvl(fade(realclank(6, -14, .3), .001, .25), -22), end - .03), (sub(.7, 80, 32, .16), end - .03, .6))
@fx('city', -18, 2)
def clockTickBig(r, i):
    # the escapement of the clock beneath the city
    ev = events('clock', 4, .3, gap=.5)[i]
    x = mix(lvl(slow(ev, -12), -18), (lvl(slow(ev, -5), -21), 0), (lvl(realclank(2 + i, -12, .6), -26), 0), (thump(90, 45, .3, .07), 0, .3))
    return fade(verbm(x, 2.2, .4)[:N(2.0)], .001, 1.0)
@fx('city', -18)
def clockStart(r, i):
    # a jolt, and the ticking takes up again
    out = [(bigtick(r, j), .5 + j * .6, .9 - j * .2) for j in range(3)]
    return mix((lvl(realclank(5, -10, .8), -18), 0), (sub(.6, 90, 40, .12), 0, .4), (lvl(slow(cut('windup', .5, .3), -7), -24), .05), *out)
@fx('city', -16)
def switchThrow(r, i):
    return mix((lvl(slow(cut('lever', 1.6), -4), -17)), (lvl(cut('lever2', .5), -22), .12), (lvl(realclank(3, -10, 1.5), -20), .14), (sub(1, 90, 35, .25), .14, .5),
               (env(arcz(.5, r), [(0, 1), (1, 0)]), .14, .12))


def turbine(d, r, k):
    """k: per-sample speed 0..1"""
    n = N(d); f = 28 + 50 * k
    body = sum(osc(f * h, shape='saw' if h < 3 else 'sine') / h for h in (1, 2, 3, 4.5, 6))
    whine = osc(f * 11) * .08 + osc(f * 16.5) * .04
    return f32(sweep(body * .4, 120 + 900 * k, 'low', 1.2) + whine * k + sweep(noise_n(n, r, 'pink'), 200 + 1500 * k, 'band', 1) * .5 * k)


@fx('city', -15)
def machineStart(r, i):
    d = 4.5; n = N(d); k = curve(n, [(0, 0), (.15, .1), (.8, 1), (1, 1)]) ** 1.3
    g = np.zeros(n + SR, np.float32); t = .3; j = 0
    teeth = [realclank(q, -10 - q, .5) for q in (1, 2, 4)]
    while t < d - .2: put(g, teeth[j % 3], t, .5 + .3 * r.random()); t += max(.11, .6 * (1 - k[int(t * SR)]) + .08); j += 1
    y = mix((lvl(realclank(5, -14, 2), -16), 0), (sub(1.5, 70, 30, .4), 0, .6), (turbine(d, r, k) * (.3 + k), .1, .4), (g[:n], 0, .25),
            (env(rumble(d, r), [(0, .2), (1, 1)]), 0, .4), (env(lvl(fit(varispeed(rec('chug', 5, 5), .3 + .5 * k), n), -19), [(0, 0), (.3, 1), (1, 1)]), 0), (env(lvl(slow(rec('turbine', 5, 3), -7), -24), [(0, 0), (1, 1)]), .3))
    return fade(y[:n], .002, .8)
@fx('city', -15)
def machineStop(r, i):
    d = 5; n = N(d); k = curve(n, [(0, 1), (1, 0)]) ** 1.5
    g = np.zeros(n + SR, np.float32); t = .1; j = 0
    teeth = [realclank(q, -10 - q, .5) for q in (1, 2, 4)]
    while t < d - 1.2: put(g, teeth[j % 3], t, .6); t += .12 + 1.0 * (1 - k[int(t * SR)]) ** 2; j += 1
    y = mix((turbine(d, r, k) * (.2 + k), 0, .4), (g[:n], 0, .25), (env(rumble(d, r), [(0, 1), (1, 0)]), 0, .4), (lvl(fit(varispeed(rec('chug', 12, 5), .25 + .55 * k), n), -19) * k, 0),
            (lvl(realclank(7, -15, 2), -17), d - 1.3), (sub(1.3, 60, 28, .35), d - 1.3, .6), (env(lvl(cut('air', 2), -28), [(0, 1), (1, 0)]), .2))
    return fade(y[:n], .05, .5)


def mass(d, r, shape, heavy=1.0):
    """Sub and low rumble under anything the size of a building."""
    n = N(d); e = curve(n, shape)
    real = fit(slow(rec('rumble', r.uniform(2, 15), d), -3), n)
    y = rumble(d, r) * 1.1 + lvl(lp(real, 500), -18) * 1.4 + osc(curve(n, [(0, 36), (1, 32)]), n) * .18 * heavy
    return f32((y + bp(sat(y * 2, 4), 140, 800) * .5) * e)


SPANS = {'grind': (2.2, 8.8), 'grind2': (5, 12.5), 'grind3': (.6, 13.5), 'rocks': (.4, 5.5), 'gravel': (7, 22.5), 'timber': (0, 22)}


def stone(d, r, key='grind', semis=-7, t=None):
    a, b = SPANS.get(key, (0, len(rec(key)) / SR)); need = d * 2 ** (semis / 12) + .1
    t = r.uniform(a, max(a, b - need)) if t is None else t
    y = slow(rec(key, t, need), semis)
    if len(y) < N(d): y = np.concatenate([y, y[::-1], y])
    return lvl(y[:N(d)], -20)


def steel(d, r, key='groan', semis=-9, t=0):
    y = slow(trim(rec(key, t), -35), semis)
    return lvl(fade(fit(y, N(d)), .15, d * .4), -20)


@fx('city', -15, 2)
def rumble_(r, i):
    d = 3.8
    return mix(mass(d, r, [(0, 0), (.15, 1), (.6, .8), (1, 0)]), (crumble(d, r, 50, 200, 2500) * curve(N(d), [(0, 0), (.3, 1), (1, 0)]), 0, .25),
               (env(lvl(slow(rec('debris', .5, 2), -8), -28), [(0, 0), (.3, 1), (1, 0)]), .5))
@fx('city', -16, 2)
def grind(r, i):
    d = 3.0; sh = [(0, 0), (.08, 1), (.7, .85), (1, 0)]
    return mix(env(stone(d, r, ['grind', 'grind2', 'grind3'][i], -6), sh), (env(stone(d, r, 'grind', -13), sh), 0, .8), (mass(d, r, sh), 0, .5),
               (env(stone(d, r, 'gravel', -5), sh), 0, .6), (env(crumble(d, r, 120, 300, 3000), sh), 0, .3))
@fx('city', -17, 2)
def groan(r, i):
    d = 3.0; sh = [(0, 0), (.2, 1), (.7, .8), (1, 0)]
    src = [('groan', -8, .5), ('groan2', -10, 0), ('groan3', -5, 2)][i]
    fr = friction(d, r, [55, 70, 42][i], 1.0, bend=[(1, 1.3), (1.2, .8), (.9, 1.15)][i])
    return mix(steel(d, r, *src), (env(lvl(fr, -24), sh), 0), (steel(d, r, 'groan4', -12 - 2 * i), .2, .7), (mass(d, r, sh, .6), 0, .35))
@fx('city', -14, 2)
def rise(r, i):
    d = 4.0; n = N(d); sh = [(0, 0), (.06, 1), (.75, 1), (.9, .5), (1, 0)]
    up = sweep(chord([D1 * 2, D1 * 3], d, r, glide=curve(n, [(0, .75), (1, 1.5)], True)), curve(n, [(0, 150), (1, 900)], True))
    g = gear(d, r, 5 + i, 120)[:n]
    lift = varispeed(stone(d * 1.3, r, 'grind2' if i else 'grind', -8), curve(n, [(.0, .8), (1, 1.25)]))
    return mix((sub(1.5, 80, 35, .4), 0, .7), (lvl(realclank(2 + i, -14, 1.5), -19), 0), (mass(d, r, sh), 0, .75), (env(fit(lift, n), sh), 0, 1), (env(stone(d, r, 'rocks', -6), sh), 0, .8), (env(g, sh), .2, .22),
               (env(up, sh), 0, .15), (steel(3, r, 'groan', -6 - 2 * i, 1 + i), .8, .5), (env(crumble(d, r, 90, 400, 4000), sh), 0, .25))
@fx('city', -14, 1)
def sink(r, i):
    d = 4.0; n = N(d); sh = [(0, 0), (.06, 1), (.7, .9), (1, 0)]
    dn = sweep(chord([D1 * 2, D1 * 3], d, r, glide=curve(n, [(0, 1.4), (1, .6)], True)), curve(n, [(0, 900), (1, 120)], True))
    fall = fit(varispeed(stone(d * 1.3, r, 'grind3' if i else 'grind', -8), curve(n, [(0, 1.2), (1, .7)])), n)
    return mix((lvl(cut('crash2', 1.5), -22), 0), (mass(d, r, sh), 0, .75), (env(fall, sh), 0), (env(stone(d, r, 'gravel', -6), sh), 0, .7), (env(gear(d, r, 4.5, 100)[:n], sh), .1, .2), (env(dn, sh), 0, .15),
               (steel(3, r, 'groan2', -9 - 2 * i), .5, .5), (sub(1.6, 60, 26, .45), d - 1.4, .8))
@fx('city', -13)
def fuse(r, i):
    d = 4; n = N(d)
    return mix((env(stone(1.6, r, 'grind', -8), [(0, .2), (1, 1)]), 0), (mass(1.6, r, [(0, .3), (1, 1)]), 0, .8),
               (lvl(slow(cut('crash', 2.5), -5), -14), 1.5), (sub(2.5, 75, 26, .7), 1.5, 1), (lvl(realclank(4, -16, 2.5), -18), 1.5),
               (steel(2.4, r, 'groan2', -12), 1.6, .6), (env(crumble(2.4, r, 80), [(0, 1), (1, 0)]), 1.6, .4), (lvl(mono(O.hit('gong', .8, r, -8, 2.5)), -24), 1.5))
@fx('city', -17, 2)
def settle(r, i):
    return mix((sub(1.4, 70, 30, .35), 0, .8), (lvl(slow(cut('crash2', 1.2), -7 - i * 2), -19), 0), (lvl(realclank(6 + i, -14, 1.2), -24), .02),
               (env(crumble(1.5, r, 60), [(0, 1), (1, 0)]), .1, .3))
@fx('city', -13, 2)
def crash(r, i):
    return mix(lvl(cut(['crash', 'crash2'][i], 2.6, fo=1), -15), (lvl(slow(cut('crash', 1.6), -6), -22), 0), (sub(1, 90, 35, .2), 0, .3))
@fx('city', -12, 2)
def collapse(r, i):
    d = 6.5; n = N(d)
    body = mix((lvl(slow(cut('rocks', 3), -5), -16), .3), (lvl(slow(cut('crash', 2.5), -9 - 3 * i), -18), .8 + .4 * i), (lvl(cut('crash', 4), -15), 0), (lvl(slow(cut('crash2', 3), -4 - 2 * i), -17), 1.4 + .5 * i), (lvl(cut('crash', 3, .2), -19), 2.6),
               (sub(3, 80, 25, .9), 0, 1), (sub(2.5, 70, 25, .7), 1.4, .8), (mass(d, r, [(0, .6), (.2, 1), (.6, .7), (1, 0)]), 0, 1.2),
               (steel(2, r, 'groan', -10), 0, .5), (env(crumble(5, r, 150, 200, 5000), [(0, 1), (.6, .6), (1, 0)]), .5, .5), (lvl(cut('rubble', 3), -22), 3.2))
    return fade(body[:n], .002, 1.5)
@fx('city', -22, 2)
def debris(r, i): ev = events('debris', 3, 1.0, gap=.8); return mix(lvl(ev[i % len(ev)], -20), (env(crumble(1, r, 50, 500, 5000), [(0, 1), (1, 0)]), 0, .3))


# ------------------------------------------------------------------ tuning
TUNE = [38, 45, 50, 57, 62]  # D A D A D


@fx('core', -19)
def tuneStart(r, i):
    d = 1.3; n = N(d)
    p = env(pressure(d, r, True), [(0, .5), (.15, 1), (1, 0)])
    g = env(bowed([74, 81], .8, r, 'glass', att=.05, rel=.5), [(0, 1), (1, .3)])
    return mix((thump(140, 73, .5, .12, .08), 0, .5), (lvl(p, -20), 0), (lvl(g, -28), 0), (gust(.6, r, 400, 3000, 800, .15), 0, .5), (env(shimmer(d, r), [(0, 1), (1, 0)]), 0, .5))
@fx('core', -17)
def tuneCharge(r, i):
    d = 1.15; n = N(d); k = curve(n, [(0, 0), (1, 1)])  # as long as an enemy's wind-up
    p = pressure(d, r, True) * (.25 + k)
    st = bowed([50, 57, 62, 69], d, r, 'vcT', .7, att=.1); st = fit(st, n) * (.2 + k)
    sh = fit(bowed([81, 86, 88], d, r, 'vlnT', .5, att=.2), n) * k ** 2
    trem = 1 + .3 * k * np.sin(2 * np.pi * np.cumsum(4 + 14 * k) / SR)
    return fade(f32(mix((lvl(p, -18), 0), (lvl(st, -21), 0), (lvl(sh, -27), 0), (f32(osc(36 + 20 * k)) * k, 0, .25), n=n) * trem), .01, .12)
@fx('core', -15)
def tuneRelease(r, i):
    d = 2.2; n = N(d)
    p = env(pressure(d, r, False), [(0, 1), (.3, .5), (1, 0)])
    ch = mix(*[(pluck('vibes', m, r, .7), j * .015) for j, m in enumerate([62, 69, 74, 76, 81])])
    return mix((sub(1.6, 110, 36, .4), 0, .8), (lvl(p, -19), 0), (lvl(fade(ch[:n], .002, 1), -22), 0), (gust(1.2, r, 3000, 1500, 200, .05), 0, .7), (env(shimmer(d, r), [(0, 1), (1, 0)]), 0, .6))
@fx('core', -14, 2)
def tunePush(r, i):
    d = 1.3; n = N(d)
    blast = env(sweep(noise_n(n, r, 'pink'), curve(n, [(0, 5000), (.1, 2500), (1, 150)], True), 'low', 1.5), [(0, 1), (.15, .6), (1, 0)])
    body = env(warp(chord([D2, A2, D3, D3 * 1.5], d, r, glide=curve(n, [(0, 1.5), (.2, 1), (1, .8)])), r, .02, 12), [(0, 1), (1, 0)])
    return mix((sub(1.2, 130 - 15 * i, 34, .3), 0, 1), (lvl(blast, -17), 0), (lvl(lp(body, 1800), -20), 0), (lvl(cut('whoosh2', .8), -22), 0))
@fx('core', -20)
def tuneFail(r, i):
    d = 1.1; n = N(d)
    c = chord([D3, D3 * 1.06, D3 * 1.5], d, r, glide=curve(n, [(0, 1), (1, .6)], True))
    c = sweep(c, curve(n, [(0, 2500), (1, 150)], True)) * (1 + .6 * np.sin(2 * np.pi * 13 * np.arange(n) / SR))
    return mix((env(lvl(c, -20), [(0, 1), (.5, .6), (1, 0)]), 0), (thump(120, 50, .4, .1), 0, .5), (lvl(fade(pluck('vcP', 39, r, .8)[:N(.8)], 0, .4), -22), 0), (lvl(fade(pluck('vcP', 38, r, .8)[:N(.8)], 0, .4), -22), .12))
@fx('core', -16)
def tuneDoor(r, i):
    d = 3; n = N(d); sh = [(0, .3), (.2, 1), (.7, .8), (1, 0)]
    bricks = scatter(n, r, 26, lambda r, u: lvl(slow(events('brick3', 4, .18, gap=.15)[int(r.integers(4))], r.uniform(-6, 0)), -26), .2, 2.2)
    return mix((env(lvl(pressure(d, r, True), -21), sh), 0), (env(stone(d, r, 'grind', -3), sh), 0, .8), (bricks, 0), (env(crumble(d, r, 100, 400, 4000), sh), 0, .3),
               (mass(d, r, sh, .5), 0, .5), (lvl(warp(bowed([62, 69, 76], 2, r, 'bowed', att=.3), r, .01), -27), .2), (thump(90, 40, .6, .15), 2.3, .5))
@fx('core', -18)
def tuneLift(r, i):
    d = 2; n = N(d); k = curve(n, [(0, 0), (1, 1)])
    g = chord([D3, D3 * 1.5, D3 * 2], d, r, 'tri', glide=.75 * 2 ** k, vib=.004)
    harp = mix(*[(pluck('harp', m, r, .5), j * .09) for j, m in enumerate([50, 57, 62, 64, 69, 74, 76, 81])])
    return fade(mix((env(lvl(g, -22), [(0, .3), (.5, 1), (1, 0)]), 0), (lvl(warp(fit(harp, n), r, .006), -22), 0), (gust(d, r, 200, 2500, 3000, .7), 0, .6),
                    (env(crumble(d, r, 40, 800, 5000), [(0, 1), (1, 0)]), 0, .15), (env(shimmer(d, r), [(0, 0), (1, 1)]), 0, .5), n=n), .005, .5)
@fx('core', -17)
def tuneShield(r, i):
    d = 1.8; n = N(d); t = np.arange(n) / SR
    dome = sum(np.sin(2 * np.pi * f * t + 2 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t * 3)) / (j + 1) for j, f in enumerate([D3, D3 * 1.5, D3 * 2, D3 * 3, D3 * 4.01]))
    dome = f32(dome * np.exp(-t / .6) * (1 + .3 * np.sin(2 * np.pi * 7 * t)))
    return mix((lvl(dome, -18), 0), (thump(160, 70, .5, .12), 0, .6), (lvl(bowed([74, 81, 86], .8, r, 'glass', att=.02, rel=.8), -25), 0), (gust(.5, r, 3000, 5000, 1000, .1), 0, .4))
@fx('core', -13, 2)
def clash(r, i):
    d = 2.2; n = N(d)
    a = chord([D2, A2, D3], d, r, det=15); b = chord([D2 * 1.06, A2 * 1.414, D3 * 1.06], d, r, det=15)
    roar = env(sat(sweep(a + b, curve(n, [(0, 4000), (1, 200)], True), 'low', 2) * 3, 3), [(0, 1), (.4, .5), (1, 0)])
    return mix((sub(1.8, 120, 30, .45), 0, 1), (lvl(roar, -17), 0), (env(arcz(d, r, 50), [(0, 1), (1, 0)]), 0, .35), (lvl(mono(O.hit('crash', .9, r, -5, 2.2)), -22), 0),
               (lvl(realclank(8 - i, -8, 1.5), -22), 0))
@fx('core', -21, 2)
def ripple(r, i):
    d = 1.8; n = N(d); t = np.arange(n) / SR
    f = (180 + 40 * i) * (1 + .5 * np.sin(2 * np.pi * (9 - 5 * t / d) * t) * np.exp(-t * 1.5))
    y = (osc(f) + .5 * osc(f * 1.5) + .3 * osc(f * 2.01)) * np.exp(-t / .5)
    w = sweep(noise_n(n, r, 'pink'), 600 + 500 * np.sin(2 * np.pi * 6 * t), 'band', 4) * np.exp(-t / .5)
    return fade(mix((lvl(f32(y), -21), 0), (lvl(f32(w), -25), 0), (lvl(warp(bowed([69 + 5 * i, 76 + 5 * i], .7, r, 'bowed', att=.05, rel=.8), r, .02, 8), -27), 0)), .01, .4)


# ------------------------------------------------------------------ breaking and water
@fx('world', -15, 2)
def glassBreak(r, i): return mix(lvl(cut(['glass', 'glass2', 'glass3'][i], 1.8, fo=.5), -16), (thump(160, 80, .15, .03), 0, .3))
@fx('world', -22)
def glassDust(r, i):
    d = 3; n = N(d)
    def tink(r, u):
        f = r.uniform(3000, 9000); m = N(.15); t = np.arange(m) / SR
        return f32((np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 1.47 * t)) * np.exp(-t / r.uniform(.01, .05)) * r.uniform(.1, 1) * (1 - u * .7))
    rain_ = scatter(n, r, 500, tink, 0, 2.8, 1.3)
    sand = hp(noise_n(n, r), 5000) * curve(n, [(0, 0), (.1, 1), (1, 0)]) * .15
    return fade(mix((rain_, 0, .5), (sand, 0), (lvl(slow(cut('glassFall', 2.5, .3), 3), -24), 0), (env(shimmer(d, r, (93, 98, 100, 105, 110), 20), [(0, 1), (1, 0)]), 0, .5), n=n), .01, .5)
@fx('world', -16, 3)
def woodBreak(r, i):
    crack = [cut('wood', .8, 1.0), cut('wood3', .9, 1.2), cut('wood', .5, .95)][i]
    return mix(lvl(crack, -17), (lvl(slow(cut('wood2', 1.0), -2 * i), -19), .02), (thump(130, 60, .2, .05), .02, .2))
@fx('world', -17, 3)
def brickHit(r, i):
    h = [cut('brick2', .6, .6), cut('brick3', .6, .3), cut('brick', .5, .9)][i]
    return mix(lvl(h, -17), (thump(140, 60, .2, .04), 0, .25), (lvl(cut('debris', .8, .5 + i), -26), .05), (env(crumble(.7, r, 80, 500, 4000), [(0, 1), (1, 0)]), .03, .3))
@fx('world', -16, 2)
def crowbar(r, i):
    c = cut(['crowbar', 'crowbar2'][i], .9, fo=.5)
    return mix(lvl(c, -21), (lvl(cut('brick2', .5, .6), -17), 0), (thump(150, 60, .2, .04), 0, .25), (env(crumble(.6, r, 80, 500, 4000), [(0, 1), (1, 0)]), .03, .3))
@fx('world', -19, 3)
def splash(r, i):
    x = [cut('splash', 1.2), slow(cut('splashBig', 1.4), 3), cut('splashBig2', 1.4)][i]
    return lvl(x, -20)
@fx('world', -16)
def splashBig(r, i): return mix(lvl(slow(cut('splashBig', 2), -3), -17), (lvl(cut('splashBig2', 2.2), -20), .03))
@fx('world', -22, 2)
def slosh(r, i): return fade(seg(rec('tub'), [2.0, 4.2][i], 1.6), .03, .5) if i == 0 else cut('tub2', 1.8, fo=.6)
@fx('world', -28, 3)
def drip(r, i):
    if i == 0: return cut('drip', .4)
    if i == 1: return cut('drip2', .4)
    ev = events('drip3', 4, .35, gap=.3); return ev[i % len(ev)]
@fx('world', -25)
def pour(r, i): return fade(seg(rec('pour'), .4, 2.6), .08, .5)
@fx('world', -14)
def waterRush(r, i):
    d = 4.5; n = N(d); sh = [(0, 0), (.25, 1), (.7, .9), (1, 0)]
    x = rec('rush', 5, d); y = sweep(x, curve(n, [(0, 300), (.35, 9000), (1, 3000)], True))
    return mix(env(lvl(y, -16), sh), (env(lvl(slow(rec('rush', 12, 4), -7)[:n], -19), sh), 0), (mass(d, r, sh), 0, .6), (lvl(slow(cut('splashBig', 2), -5), -20), .6))
@fx('world', -18, 2)
def wave(r, i): return fade(seg(rec('wave'), [.2, 19.3][i], 3.6), .4, 1.4)
@fx('world', -25, 2)
def oar(r, i): return mix(lvl(events('oar', 6, 1.1, gap=1.2, pre=.05)[i], -22), (lvl(slow(cut('creakWood2', .4), -5), -34), 0))


# ------------------------------------------------------------------ violence and bodies
@fx('world', -11, 3)
def gunshot(r, i):
    a, b, c = cut('gun3', 1.4), cut('gun4', 1.4), cut('gun', 1.2)
    x = [mix(lvl(a, -14), (lvl(b, -16), 0)), mix(lvl(b, -14), (lvl(c, -17), 0)), mix(lvl(slow(a, -2), -14), (lvl(c, -18), 0))][i]
    return fade(x[:N(1.5)], .0005, .5)
@fx('world', -16, 3)
def punch(r, i):
    x = [cut('punch2', .35), peakat('punch', .4, .03), events('punch3', 2, .3)[0]][i]
    return mix(lvl(x, -17), (thump(130, 60, .2, .04), 0, .3), (burst(.06, r, .012, 800, 4000), 0, .4))
@fx('world', -19, 2)
def stab(r, i):
    # restrained: a short swish and a dull, brief impact
    x = cut('stab2', .5) if i else peakat('stab', .4, .04)
    return mix((lvl(cut('whoosh', .25), -27), 0), (lvl(lp(x, 4000), -20), .05), (thump(140, 70, .12, .03), .05, .2))
@fx('world', -24)
def knife(r, i): return cut('knife', .7)
@fx('core', -22, 3)
def whoosh(r, i):
    if i == 0: return cut('whoosh', .5)
    return gust([0, .45, .7][i], r, 250, [0, 1800, 1200][i], 200, .4, 1.0)
@fx('core', -18, 3)
def thud(r, i): return mix(lvl(slow(cut('thud', .5), -2 * i), -19), (thump(100 - 10 * i, 45, .35, .07), 0, .4), (lp(burst(.2, r, .04, 80, 900), 900), 0, 1.5))
@fx('world', -17, 2)
def bodyFall(r, i): return mix(lvl(cut(['fall', 'fall2'][i], 1.3), -18), (thump(95, 45, .3, .07), .03, .3))
@fx('world', -21, 2)
def gasp(r, i): return cut(['gasp', 'gasp2'][i], 1.1, fi=.01)
@fx('world', -26)
def breath(r, i): return fade(loudest('breath', 2.5), .1, .5)
@fx('core', -26, 2)
def click(r, i): return cut(['click', 'click2'][i], .15)
@fx('world', -21, 2)
def hiss(r, i):
    if i == 0: return cut('air', 2.0, fo=.8, thr=-20)
    return fade(cut('steam', 2.0), .03, 1.0)


def chitter(d, r, rate=28, f=2500):
    """Bursts of dry, irregular clicks, like mandibles."""
    n = N(d); exc = np.zeros(n, np.float32); t = 0.0; k = 0
    while t < d - .02:
        exc[int(t * SR)] = r.uniform(.4, 1); k += 1
        t += (1 / rate) * r.uniform(.5, 1.6)
        if k > r.integers(4, 10): t += r.uniform(.05, .14); k = 0
    y = sum(modal(np.roll(exc, j * 31), [(f * m * r.uniform(.9, 1.1), .006, 1), (f * m * 1.7, .004, .6)]) for j, m in enumerate((.7, 1, 1.4)))
    return f32(norm(y) + hp(np.convolve(exc, np.hanning(40), 'same') * noise_n(n, r), 2000) * 2)


@fx('world', -16, 2)
def alienSqueal(r, i):
    d = 1.7; n = N(d); t = np.arange(n) / SR
    src = fit(slow(cut('scream', 2.4), 4) if i == 0 else slow(seg(rec('creature'), 2.6, 2.4), 5), n)
    scr = fit(slow(seg(rec('screech'), 3.6 - i, 1.6), -2 + 3 * i), n)
    ring = f32(src * np.sin(2 * np.pi * (310 + 60 * i) * t))  # an inhuman edge
    am = f32(.65 + .35 * np.sin(2 * np.pi * 27 * t))
    sh = [(0, .7), (.1, 1), (.7, .7), (1, 0)]
    return fade(mix((env(lvl(src, -18), sh) * am, 0), (env(lvl(ring, -23), sh), 0), (env(lvl(scr, -22), sh), 0), (env(chitter(d, r, 45, 3000), sh), 0, .12)), .005, .3)
@fx('world', -22, 3)
def alienClick(r, i):
    d = [.8, 1.0, .7][i]; sh = [(0, .7), (.3, 1), (1, .2)]
    wet = lvl(slow(cut('squelch2', .5), 4), -32)
    b = lvl(hp(slow(loudest('beetle', 1.0, i * 4, 4), 0), 500), -25)
    throat = chitter(d, r, [24, 19, 30][i], [900, 750, 1100][i])  # deep in the throat
    return fade(mix((env(chitter(d, r, [30, 22, 38][i], [2200, 1700, 2800][i]), sh), 0, .3), (env(throat, sh), 0, .6), (fit(b, N(d)), 0), (wet, .05)), .003, .15)
@fx('world', -23)
def inject(r, i):
    d = 1.6; n = N(d)
    tink = lvl(pluck('glock', 100, r, .4)[:N(.5)] * decay(N(.5), .08), -28)
    push = env(bp(noise_n(N(1.0), r), 1500, 5000) * (1 + .5 * wander(N(1.0), 30, r)), [(0, 0), (.1, 1), (.8, .8), (1, 0)])
    squ = lvl(hp(slow(cut('squelch', .6), 5), 600), -30)
    glow = env(bowed([81, 88], .8, r, 'glass', att=.4, rel=.5), [(0, 0), (.6, 1), (1, 0)])
    return mix((tink, 0), (lvl(events('syringe', 1, .15)[0], -24), .15), (lvl(push, -28), .3), (squ, .35), (lvl(glow, -32), .4))


# ------------------------------------------------------------------ small things
@fx('core', -26, 3)
def paper(r, i): return fade(events('paper', 3, .6, gap=.6, pre=.03)[i] if i < 2 else cut('paper2', .7), .02, .2)
@fx('core', -26, 2)
def page(r, i): return cut(['page', 'page2'][i], .8, fi=.01)
@fx('core', -24, 2)
def keys(r, i): return fade(seg(trim(rec('keys')), i * .7, .8), .01, .25)
@fx('core', -24, 2)
def coins(r, i): return fade(seg(rec('coins'), [.25, 1.1][i], .8), .005, .25)
@fx('core', -24, 2)
def latch(r, i): return cut('latch', .35) if i == 0 else peakat('latch2', .4, .08)
@fx('world', -23)
def unlock(r, i): return cut('unlock', 1.6, fo=.3)


# ------------------------------------------------------------------ street
@fx('world', -18)
def carStart(r, i): return fade(slow(cut('carStart', 3.2, 1.0, thr=-22), -2)[:N(3.4)], .01, 1.0)
@fx('world', -18, 2)
def carDoor(r, i): return mix(lvl(slow(cut(['carDoor', 'carDoor2'][i], .6), -1.5), -18), (thump(100, 50, .2, .05), 0, .2), (lvl(cut('latch', .2), -28), 0))
@fx('world', -18)
def brakes(r, i): return fade(slow(cut('brakes', 1.8), -2), .03, .5)
@fx('world', -18, 2)
def horn(r, i):
    # period horns: a real one dropped in pitch and roughened
    x = slow(cut(['horn2', 'horn'][i], 1.0, thr=-25), -3)
    return sat(norm(peak(x, 700, 4, 1.5), .8), 1.6)
@fx('world', -14)
def trainPass(r, i):
    d = 5.5; n = N(d); x = loudest('trainPass', d)
    sh = [(0, 0), (.35, 1), (.6, 1), (1, 0)]
    dop = fit(varispeed(np.tile(rec('trainLoop'), 2), curve(n, [(0, 1.06), (.4, 1.05), (.6, .94), (1, .93)])), n)
    return mix(env(lvl(x, -17), sh), (env(lvl(dop, -17), sh), 0), (mass(d, r, sh), 0, .25))
@fx('world', -16)
def trainStop(r, i):
    d = 5; n = N(d); k = curve(n, [(0, 1), (.8, 0), (1, 0)])
    roll = fit(varispeed(np.tile(rec('trainLoop'), 2), .6 + .5 * k), n) * k ** .7
    sq = sum(osc(f * (1 + .01 * wander(n, 12, r)) * (0.94 + .06 * k)) * a for f, a in ((2350, 1), (3170, .6), (4710, .3)))
    sq = f32(sq * (.6 + .4 * wander(n, 25, r)) * curve(n, [(0, 0), (.2, .8), (.7, 1), (.8, 0), (1, 0)]))
    return fade(mix((lvl(roll, -17), 0), (lvl(fit(rec('train', 30, d), n) * k, -21), 0), (lvl(sq, -32), 0), (lvl(cut('airbrake', 1.4), -22), 3.6), n=n), .3, .4)
@fx('world', -20)
def trainDoor(r, i): return mix((lvl(cut('air', .8, thr=-20), -28), 0), (lvl(cut('trainDoor', 2.0, fo=.4, thr=-25), -20), .05))
@fx('world', -16)
def trainHorn(r, i): return fade(cut('trainHorn', 2.4), .02, .5)
@fx('world', -24)
def projector(r, i):
    d = 2.0; n = N(d)
    fan = (lp(noise_n(n, r, 'pink'), 1200) + .1 * osc(120, n) + .05 * osc(240, n)) * curve(n, [(0, 0), (.2, 1), (.8, 1), (1, 0)])
    return mix(lvl(cut('projBtn', .5, thr=-20), -22), (lvl(f32(fan), -28), .1))
@fx('world', -22, 2)
def slide(r, i): return fade(hp(seg(rec('slide'), [.85, 3.95][i], 1.3), 150), .02, .2)
@fx('world', -23)
def radioOn(r, i):
    d = 2.2; x = bp(seg(rec('radio2'), 3, d), 300, 3500)
    return mix(lvl(cut('click', .15), -22), (env(lvl(x, -24), [(0, 0), (.15, 1), (.7, .8), (1, 0)]), .05), (env(osc(60, N(d)) + .5 * osc(120, N(d)), [(0, 0), (.3, 1), (1, 0)]), .05, .05))
@fx('world', -21)
def buzzer(r, i): return fade(seg(rec('buzzer'), .4, 1.15), .01, .12)
@fx('world', -14, 1)
def thunder(r, i): return cut('thunder', 5, fo=2.5) if i == 0 else cut('thunder2', 5, .3, fo=2.5)
@fx('world', -20, 1)
def wind(r, i):
    d = 3.5; x = loudest('wind', d) if i == 0 else loudest('windbed', d, 3)
    return env(x, [(0, 0), (.4, 1), (1, 0)])


# ------------------------------------------------------------------ interface and story
@fx('core', -30)
def uiMove(r, i): return mix((lvl(mono(O.hit('wood', .3, r, 5, .12)), -24), 0), (lvl(synth.tick(0, 2)[:N(.08)], -32), 0))
@fx('core', -25)
def uiOk(r, i): return mix((lvl(synth.tick(1, 1), -26), 0), (lvl(fade(pluck('vibes', 74, r, .5)[:N(.7)], .001, .5), -24), .0), (lvl(fade(pluck('vibes', 81, r, .4)[:N(.6)], .001, .5), -28), .06))
@fx('core', -27)
def uiBack(r, i): return mix((lvl(slow(synth.tick(1, 3), -4), -26), 0), (lvl(fade(pluck('vibes', 69, r, .4)[:N(.4)], .001, .3), -27), 0))
@fx('core', -21)
def clue(r, i):
    # a thought arriving: harp and soft piano inside a breath of strings
    a = mix((pluck('harp', 62, r, .6), 0), (pluck('harp', 69, r, .6), .09), (pluck('piano', 76, r, .45), .2, .8), (pluck('piano', 81, r, .4), .34, .7))
    s = env(bowed([62, 69, 76], 1.0, r, 'vla', .4, att=.25, rel=.8), [(0, 0), (.3, 1), (1, 0)])
    return fade(verbm(mix(lvl(fit(a, N(2)), -21), (lvl(s, -27), 0)), 1.8, .35)[:N(2.4)], .002, .8)
@fx('core', -19)
def found(r, i):
    a = mix(*[(pluck('celesta', m, r, .6), j * .11) for j, m in enumerate([69, 74, 76, 81, 86])], *[(pluck('harp', m - 12, r, .6), j * .11, .8) for j, m in enumerate([69, 74, 76, 81, 86])])
    s = env(bowed([50, 57, 62, 64], 1.6, r, 'vc', .5, att=.4, rel=1), [(0, 0), (.3, 1), (1, 0)])
    return fade(verbm(mix(lvl(fit(a, N(3)), -20), (lvl(s, -25), 0), (lvl(pluck('chimes', 86, r, .5), -28), .45)), 2.2, .35)[:N(3.6)], .002, 1)
@fx('core', -18)
def heartbeat(r, i):
    x = rec('heart'); e = follow(x, .03); c = int(np.argmax(e[N(2):N(6)])) + N(2)
    a = c
    while a > c - N(.2) and e[a] > e[c] * .1: a -= 1
    y = fade(x[a - N(.01):a + N(.75)], .01, .2)
    one = mix(lvl(y, -18), (lvl(sat(norm(y), 3), -26), 0))
    return mix(*[(one, j * .72, g) for j, g in enumerate((1, .85, .7, .5))])
@fx('core', -14, 2)
def sting(r, i):
    d = 3.5; n = N(d)
    if i == 0:  # the Strangers' wedge, stabbed by strings and brass
        s = mix(bowed([38, 39, 44], 1.2, r, 'tbn', .95, rel=1.5), bowed([74, 75, 80, 81], 1.5, r, 'vlnT', .9, rel=1.5), bowed([50, 51], 1.5, r, 'vcT', .9, rel=1.5))
        s = env(fit(s, n), [(0, 1), (.3, .6), (1, 0)])
        hitp = mix(pluck('piano', 26, r, 1), pluck('piano', 27, r, 1), pluck('piano', 38, r, 1))
        y = mix((lvl(s, -16), 0), (lvl(fit(hitp, n), -18), 0), (synth.boom(3), 0, .6), (lvl(mono(O.hit('crash', .8, r, -4, 3)), -24), 0))
    else:
        s = env(fit(bowed([62, 63, 68, 69], 2, r, 'vlaT', .9, rel=1.2, bend=[(0, 0), (1, 1.5)]), n), [(0, 1), (1, 0)])
        y = mix((lvl(s, -17), 0), (lvl(mono(synth.toll(49, .9, 3.5)), -19), 0), (synth.boom(3, 55), 0, .6), (lvl(mono(O.hit('scrape', .8, r, -3, 3)), -24), 0))
    return fade(verbm(fit(y, n), 2.5, .35)[:N(4.2)], .001, 1.2)
@fx('core', -19)
def whooshMemory(r, i):
    d = 2.4; n = N(d)
    ch = mix(*[(pluck('celesta', m, r, .6), j * .05) for j, m in enumerate([74, 76, 81, 86, 88, 93])], *[(pluck('harp', m, r, .6), j * .04) for j, m in enumerate([62, 64, 69, 74, 76, 81])])
    wash = verbm(fit(ch, N(1.5)), 2.5, 1.2)
    swell = fade(rev(wash[N(.3):N(1.5)]), .6, .02)
    after = env(wash[:N(1.4)], [(0, 1), (1, 0)])
    v = env(bowed([62, 69, 76], 1.2, r, 'ooh', .5, att=.5, rel=.8), [(0, 0), (.5, 1), (1, 0)])
    return fade(mix((lvl(swell, -21), 0), (lvl(after, -22), 1.2), (gust(2.2, r, 300, 4000, 500, .55, .8), 0, .5), (lvl(warp(v, r, .006, 3), -26), .5)), .05, .5)
@fx('world', -16)
def fireIgnite(r, i): return mix(lvl(cut('ignite', 2.5, fo=1.2), -17), (env(lvl(rec('fire', 3, 2.2), -24), [(0, 0), (.3, 1), (1, 0)]), .3))


# ------------------------------------------------------------------ extras for the chapters
@fx('world', -22)
def shopBell(r, i): return cut('shopBell', 2, fo=.8)
@fx('world', -16)
def cellDoor(r, i): return cut('cell', 2.0, .25, fo=.8)
@fx('world', -24)
def drawer(r, i): return fade(seg(rec('drawer'), 0, .65), .005, .15)
@fx('world', -24)
def suitcase(r, i): return mix(cut('suitcase', .6), (slow(cut('suitcase', .6), 1), .25, .8))
@fx('world', -26)
def cup(r, i): return cut('cup', .6)
@fx('world', -28)
def scribble(r, i): return fade(loudest('pencil', 1.6), .05, .3)
@fx('world', -27)
def squeak(r, i): return cut('mouse', .8)
@fx('world', -19)
def whistle(r, i): return cut('whistle', 1.4, fo=.2)
@fx('world', -26)
def match(r, i): return cut('match', 1.4, fo=.5)
@fx('world', -23)
def tear(r, i): return cut('tear', 1.1)
@fx('world', -25)
def beads(r, i): return fade(loudest('beads', 1.3), .03, .4)
@fx('world', -21)
def applause(r, i): return fade(cut('applause', 3.5), .3, 1.5)
@fx('world', -22)
def cameraFlash(r, i): return cut('flash', 1.0)
@fx('world', -18)
def bucket(r, i):
    # a tin pail knocked over
    h = slow(cut('clatter', .9), -7); c = slow(cut('bucket2', 1.2, .6), -3)
    return mix((lvl(h, -18), 0), (lvl(slow(cut('clatter', .6), -9), -23), .3), (lvl(c, -22), .12), (thump(160, 90, .2, .04), 0, .3))
@fx('world', -22)
def deskBell(r, i): return cut('deskbell', 1.8, fo=1)
@fx('world', -19)
def transform(r, i):
    # a room remaking itself: timbers stretch, plaster shifts, glassware trembles
    d = 3.5; n = N(d); sh = [(0, .2), (.2, 1), (.75, .9), (1, 0)]
    tink = scatter(n, r, 14, lambda r, u: lvl(slow(cut('clink2', .3), r.uniform(2, 9)), -32), .5, 3)
    return fade(mix((env(stone(d, r, 'timber', -6), sh), 0), (steel(2.5, r, 'creak', -7), .3, .6), (env(stone(d, r, 'grind', -4), sh), 0, .25),
                    (steel(2.5, r, 'groan4', -9), .8, .5), (env(lvl(pressure(d, r, True), -25), sh), 0), (tink, 0), (env(crumble(d, r, 60, 500, 4000), sh), 0, .2), (mass(d, r, sh, .4), 0, .12), n=n), .01, .4)


@fx('city', -15)
def bellToll(r, i): return mix(lvl(fade(slow(cut('bell', 2.8, 1.5), -4), .002, 1.5), -17), (lvl(slow(cut('tollbell', 3.5), -3)[:N(4)], -20), 0))
@fx('city', -13)
def impact(r, i): return mix((synth.boom(3.5), 0), (lvl(mono(O.hit('gongL', .9, r, -7, 3.5)), -22), 0), (lvl(slow(cut('crash', 2), -8), -22), 0))
@fx('city', -18)
def riser(r, i): return fade(mono(synth.riser(3.0, 50)), .5, .03)
@fx('core', -23)
def beat(r, i):
    # a note kept in time with the band
    return fade(mix((lvl(pluck('vibes', 74, r, .6)[:N(1.2)], -22), 0), (lvl(pluck('vibes', 62, r, .5)[:N(1.2)], -27), 0), (lvl(mono(O.hit('conga', .5, r, 0, .3)), -28), 0)), .001, .6)
@fx('core', -24)
def beatAcc(r, i):
    return fade(bowed([62, 69], .35, r, 'acc', .6, att=.02, rel=.25), .002, .2)
@fx('core', -24)
def tuneHover(r, i): return fade(mix((lvl(shimmer(.8, r, (86, 93, 98), 10), -26), 0), (lvl(bowed([86], .3, r, 'glass', att=.1, rel=.4), -30), 0)), .05, .3)


# ------------------------------------------------------------------ scattered by the ambiences (not in the public list)
@fx('amb', -24, 2)
def _gull(r, i): return fade(hp(seg(rec('gull4'), [5.3, 7.8][i], 1.6), 600), .08, .4)
@fx('amb', -26)
def _dog(r, i): return lp(fade(loudest('dog', 2.2), .05, .5), 2500)
@fx('amb', -26)
def _carPass(r, i): return env(lp(slow(loudest('carPass', 4), -2)[:N(4.4)], 2500), [(0, 0), (.5, 1), (1, 0)])
@fx('amb', -28)
def _horn(r, i): return verbm(lp(horn(r, 1), 1500), 1.5, .6)[:N(2)]
@fx('amb', -28)
def _siren(r, i):
    # a hand-wound siren, streets away
    d = 4.5; n = N(d); f = curve(n, [(0, 300), (.35, 720), (.5, 700), (1, 280)])
    y = sum(osc(f * h) / h ** 1.5 for h in (1, 2, 3, 4)); y = bp(f32(y), 300, 2000) * curve(n, [(0, 0), (.3, 1), (.6, .8), (1, 0)])
    return fade(verbm(f32(y), 2.5, .8)[:N(5.5)], .5, 1.5)
@fx('amb', -28, 2)
def _clink(r, i): return cut(['clink', 'clink2'][i], .7, fo=.3)
@fx('amb', -28)
def _typing(r, i): return fade(lp(seg(rec('typing'), 3.4, 2.5), 5000), .05, .3)
@fx('amb', -30)
def _phoneFar(r, i): return fade(verbm(lp(cut('phone', 1.6, fo=.3), 2500), 1.2, .5)[:N(2.6)], .01, .5)
@fx('amb', -26, 2)
def _clankFar(r, i): return fade(verbm(lp(realclank(i * 3 + 1, -14 - i * 2, 2), 2500), 3, .9, .6)[:N(3.5)], .002, 1.5)
@fx('amb', -27, 2)
def _groanFar(r, i): return fade(verbm(lp(steel(3, r, ['groan', 'groan3'][i], -12 + 6 * i, 1), 1500), 2.5, .7)[:N(4)], .3, 1.5)
@fx('amb', -28)
def _ferry(r, i): return fade(verbm(env(lp(rec('ferry', .5, 3), 1200), [(0, 0), (.1, 1), (.8, 1), (1, 0)]), 2.5, .6)[:N(4.5)], .1, 1.5)
@fx('amb', -30, 2)
def _creak(r, i): return fade(slow(cut(['creakWood', 'creakWood2'][i], 1), -4), .02, .3)
@fx('amb', -30)
def _radiator(r, i): return fade(loudest('radiator', 1.8), .02, .4)

@fx('amb', -28, 2)
def _lap(r, i): return fade(events('lap2', 4, 1.5, gap=2, pre=.2)[i], .2, .6)
@fx('amb', -30)
def _bottles(r, i): return slow(cut('bottles', 1), 4)
@fx('amb', -26)
def _thunderFar(r, i): return fade(lp(cut('thunder2', 4, .3), 500), .3, 2)
@fx('amb', -28)
def _steam(r, i): return fade(lp(cut('steam', 2.5), 5000), .3, 1.2)
@fx('amb', -28)
def _trainFar(r, i): return env(lp(np.tile(rec('trainLoop'), 1)[:N(5)], 1200), [(0, 0), (.5, 1), (1, 0)])
@fx('amb', -30, 1)
def _whisper(r, i): return env(rev(seg(rec('whisper'), 10 + 17 * i, 3.5)), [(0, 0), (.4, 1), (1, 0)])
@fx('amb', -30, 1)
def _tickFar(r, i): return fade(verbm(bigtick(r, i), 2.5, .8)[:N(2.2)], .001, 1)
@fx('amb', -30)
def _doorFar(r, i): return fade(verbm(lp(cut('doorClose', .8), 1200), 1.5, .6)[:N(2)], .002, .6)
@fx('amb', -30, 1)
def _shimmer(r, i): return env(shimmer(3, r, [(86, 90, 93, 97), (81, 85, 88, 93)][i], 6), [(0, 0), (.4, 1), (1, 0)])
@fx('amb', -32, 2)
def _bird(r, i): return fade(hp(events('birds', 4, 1.5, gap=3, pre=.05)[i], 1500), .1, .4)
@fx('amb', -28)
def _gust(r, i): return env(loudest('windbed', 3.5, 5), [(0, 0), (.5, 1), (1, 0)])
@fx('amb', -28)
def _rattle(r, i): return fade(loudest('chain', 1.2), .05, .3)
@fx('amb', -30)
def _bubble(r, i): return fade(slow(loudest('bubbles', 1.2), -3), .1, .4)


# split the banks so that no single download or decode is large
_STREET = set('carStart carDoor brakes horn trainPass trainStop trainDoor trainHorn thunder wind splash splashBig slosh drip pour waterRush wave oar fireIgnite hiss'.split())
_FIGHT = set('glassBreak glassDust woodBreak brickHit crowbar gunshot punch stab knife bodyFall gasp breath alienSqueal alienClick inject'.split())
_TUNE = set('transform tuneStart tuneCharge tuneRelease tunePush tuneFail tuneDoor tuneLift tuneShield clash ripple tuneHover sting whooshMemory found'.split())
for _k, (_f, _b, _l, _n) in list(FX.items()):
    for _s, _nb in ((_STREET, 'street'), (_FIGHT, 'fight'), (_TUNE, 'tune')):
        if _k in _s: FX[_k] = (_f, _nb, _l, _n)


def render(name):
    f, bank, level, n = FX[name]; out = []
    for i in range(n):
        r = rng(f'{name}{i}'); x = f32(np.nan_to_num(mono(f(r, i))))
        x = hp(x, 28 if bank == 'city' or level > -18 else 45)
        x = trim(x, -48, -58, .001)
        x = fade(x, .0008, min(.05, len(x) / SR / 4))
        x = lvl(x, level)
        if pk(x) > .89: x = limit(x, .89, .002, .05)
        out.append(x)
    return out


def job(name):
    try:
        for i, x in enumerate(render(name)): save(f'{WORK}/sfx/{name}.{i}.wav', x)
        return name, ''
    except Exception as e:
        import traceback; return name, traceback.format_exc()


if __name__ == '__main__':
    from multiprocessing import Pool
    os.makedirs(f'{WORK}/sfx', exist_ok=True)
    names = sys.argv[1:] or list(FX)
    for nm in names:
        for f in os.listdir(f'{WORK}/sfx'):
            if f.startswith(nm + '.'): os.remove(f'{WORK}/sfx/{f}')
    bad = 0
    with Pool(3) as p:
        for nm, err in p.imap_unordered(job, names):
            if err: print('FAILED', nm, err, flush=True); bad += 1
    print('done', len(names)); sys.exit(1 if bad else 0)
