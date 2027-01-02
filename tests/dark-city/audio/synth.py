"""Designed sounds used inside the score: the great bell, clock ticks, low booms, risers, drones."""
import functools
import numpy as np
from dsp import *
import orchestra as O


@functools.lru_cache(None)
def toll(m=50, v=.7, sec=7.0):
    """Cast bell: hum, prime, minor tierce, quint, nominal and upper partials, each a slowly beating pair."""
    r = rng(f'toll{m}'); n = N(sec); t = np.arange(n) / SR; f0 = float(hz(m)); out = np.zeros((n, 2))
    parts = [(.5, 1.0, 1.0), (1, .8, .7), (1.2, .7, .6), (1.5, .35, .4), (2, .8, .45), (2.5, .3, .3), (2.67, .3, .28), (3, .3, .22), (4, .25, .16), (5.33, .15, .1), (6.67, .1, .07)]
    for ratio, a, d in parts:
        f = f0 * ratio
        if f > 9000: continue
        beat = r.uniform(.3, 1.4); e = np.exp(-t / (sec * .32 * d + .15))
        for c, sgn in ((0, -1), (1, 1)):
            ph = r.uniform(0, 6.28)
            out[:, c] += a * e * (np.sin(2 * np.pi * f * t + ph) + .5 * np.sin(2 * np.pi * (f + beat * sgn) * t + ph))
    strike = bp(noise_n(n, r), 400, 3500) * np.exp(-t / .012) * 3
    out += strike[:, None]
    y, _ = O.inst('bells').note(m + 24 if m < 48 else m + 12, 4, v, r)
    out = out / pk(out); out[:len(y)] += y[:n] / pk(y) * .5
    return fade(f32(out * (.4 + .6 * v)), .002, 1.5)


@functools.lru_cache(None)
def tick(which=0, i=0):
    """Escapement of a large clock."""
    r = rng(100 + which * 7 + i % 4); n = N(.3); k = (1.0 if which == 0 else .84) * r.uniform(.98, 1.02)
    exc = np.zeros(n, np.float32); b = burst(.02, r, .0015, 800, 9000); exc[:len(b)] += b; put(exc, b, .018, .4)
    y = modal(exc, [(f * k, d, g) for f, d, g in ((620, .03, 1), (1340, .025, .8), (2210, .02, .7), (3170, .015, .5), (4730, .01, .3), (240, .04, .6))])
    return fade(norm(y + exc * .3, .8), .0005, .05)


@functools.lru_cache(None)
def boom(sec=3.5, f=62):
    r = rng('boom'); n = N(sec)
    y = thump(f * 1.8, f * .55, sec, .7, .12) + lp(noise_n(n, r, 'brown'), 300) * decay(n, .5) * 1.5
    d = mono(O.hit('bd', .9, r, -3, sec)); y = y + fit(d, n) / pk(d) * .8
    return fade(norm(sat(norm(y), 1.5), .9), .002, 1)


def riser(sec, m=50):
    """Reversed cymbal and a breath of strings-like air arriving at the downbeat."""
    r = rng(f'riser{m}'); n = N(sec)
    c = O.hit('crash', .7, r, -2, 6)[:n][::-1]; c = fit(c[::-1], n)[::-1]
    air = sweep(noise_n(n, r, 'pink'), curve(n, [(0, 300), (1, 5000)], True), 'band', 1.5)
    tone = sum(osc(float(hz(m + i)) * curve(n, [(0, .94), (1, 1)]), shape='saw') for i in (0, 7, 12)) * .1
    tone = sweep(tone, curve(n, [(0, 200), (1, 3000)], True))
    e = curve(n, [(0, 0), (.6, .25), (1, 1)])
    return fade(f32(c / pk(c) * .7 + stereo((air * .8 + tone) * e)), .05, .02)


def drone(sec, m, seed=1, bright=600, voices=5):
    """Dark bowed-metal-like bed under the low strings; loops if sec is respected by the caller's crossfade."""
    r = rng(seed); n = N(sec); f = float(hz(m)); out = np.zeros((n, 2), np.float32)
    for i in range(voices):
        fr = f * 2 ** (r.uniform(-9, 9) / 1200) * (1 + .002 * smooth_noise(n, .3, r))
        out += pan(osc(fr, shape='saw', ph=r.random()), r.uniform(-.7, .7))
    out = sweep(out, bright * (1 + .5 * smooth_noise(n, .25, r)), 'low', .8)
    return f32(out / voices)


def sub(sec, m, a=.5, r_=1.0):
    n = N(sec); f = float(hz(m))
    return f32((osc(f, n) + .25 * osc(f * 2, n)) * adsr(n, a, r_))


def shepard(sec, m=38, cycles=1, up=True, voices=6):
    """Endlessly rising (or falling) tone that loops exactly after `sec`."""
    n = N(sec); u = np.arange(n) / n; out = np.zeros(n)
    for v in range(voices):
        p = ((v + (u * cycles if up else -u * cycles)) / voices) % 1.0
        f = float(hz(m)) * 2 ** (p * voices); a = np.sin(np.pi * p) ** 2
        # integrate phase per voice; wraps are silent because a == 0 there
        out += np.sin(2 * np.pi * np.cumsum(f) / SR) * a
    return f32(out / voices)


def loopdrone(sec, m, seed=1, bright=600):
    return xloop(drone(sec + 2, m, seed, bright), sec, 2)
