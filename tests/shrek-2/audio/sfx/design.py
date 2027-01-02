"""Sounds made here rather than recorded: interface, stings, magic and a few cartoon classics.
Musical ones are played on the score's instruments (../music/sampler.py). Tuned sounds are in C."""
import os, sys, zlib
import numpy as np, soxr
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'music'))
import dsp
from dsp import SR, N, T, mix, osc, glide, tone, chime, thump, whoosh, decay, adsr, swell, noise, pink, brown, lp, hp, bp, verb, echo, fade, norm, hz, drive, lfo, band_sweep, sweep_rate, semis

D = {}


def made(*names):
    if names and callable(names[0]): return made()(names[0])
    def wrap(fn):
        for i, n in enumerate(names or (fn.__name__,)): D[n] = (lambda i=i, n=n: (dsp.seed(zlib.crc32(n.encode())), fn(i) if names else fn())[1])
        return fn
    return wrap


R = lambda: dsp.rng


def mix(*parts):
    """Layers clips, each brought to the same loudness before its gain applies."""
    P = [(p if isinstance(p, tuple) else (p,)) for p in parts]
    return dsp.mix(*[(p[0] * dsp.db(-18 - dsp.loud(p[0])), *p[1:]) for p in P])

PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]


def play(inst, notes, sec=None):
    """notes: [(t, dur, midi, vel)] -> mono at SR."""
    import sampler
    I = sampler.inst(inst); L = sec or max(t + d for t, d, *_ in notes) + 1.5; n = int(L * sampler.SR)
    if isinstance(I, sampler.GM): x = I.render(notes, n)
    else:
        x = np.zeros((n, 2), np.float32)
        for t, d, p, v in notes:
            y = I.note(p, v, d); i = int(t * sampler.SR); m = min(len(y), n - i)
            if m > 0: x[i:i + m] += y[:m]
    return soxr.resample(x.mean(1), sampler.SR, SR).astype(np.float32)


def seq(inst, pitches, step, dur=None, v=90, at=0.0, last=None):
    return play(inst, [(at + i * step, (last if last and i == len(pitches) - 1 else dur or step), p, v) for i, p in enumerate(pitches) if p])


def chord(inst, pitches, at=0.0, dur=1.0, v=90): return play(inst, [(at, dur, p, v) for p in pitches])


def fin(x, sec=1.2, wet=0.22, most=None):
    y = verb(x, sec, wet) if wet else x
    y = dsp.trim(y, -50)
    if most: y = y[:N(most)]
    return fade(y, 0.002, min(0.5, len(y) / SR * 0.3))


def glitter(sec, n=14, lo=84, hi=108, rise=0.0, length=0.5):
    P = []
    for i in range(n):
        u = i / max(1, n - 1); t = u * sec + R().uniform(0, sec / n)
        base = lo + (hi - lo) * (0.5 + rise * (u - 0.5)) + R().uniform(-7, 7)
        m = 72 + 12 * int((base - 72) // 12) + PENTA[R().integers(5)]
        P.append((chime(hz(min(m, 108)), length, 0.5), t, R().uniform(-10, 0)))
    return dsp.mix(*P)


def mallet(m, sec=0.4):
    f = hz(m); return tone(f, sec, 6) + 0.35 * tone(f * 4, sec, 18) + 0.15 * tone(f * 2, sec, 9)


def wood(f=900, sec=0.08):
    return tone(f, sec, 7, a=0.001) + 0.5 * tone(f * 2.4, sec, 12, a=0.001) + 0.3 * bp(noise(sec), f, f * 3) * decay(sec, 25)


# ------------------------------------------------------------------ interface
@made
def ui_move(): return fade(wood(1100, 0.06), 0.001, 0.02)
@made
def ui_ok(): return fin(mix(mallet(79, 0.3), (mallet(84, 0.45), 0.06), (wood(700), 0, -12)), 0.6, 0.12, 0.6)
@made
def ui_back(): return fin(mix(mallet(79, 0.25), (mallet(72, 0.35), 0.06)), 0.5, 0.1, 0.5)
@made
def ui_error():
    b = lp(osc(147, 0.11, 'sq') + osc(155, 0.11, 'sq'), 900) * adsr(0.11, 0.005, 0.04)
    return dsp.mix(b, (b, 0.13))
@made
def tick(): return fade(wood(1800, 0.04), 0.001, 0.015)
@made
def coin(): return fin(mix(chime(hz(96), 0.5, 0.6), (chime(hz(103), 0.6, 0.6), 0.055), (hp(noise(0.03), 5000) * decay(0.03, 8), 0, -14)), 0.7, 0.12, 0.7)
@made
def pickup(): return fin(mix(mallet(84, 0.3), (mallet(88, 0.3), 0.05), (mallet(91, 0.4), 0.1), (chime(hz(96), 0.5, 0.4), 0.1, -8)), 0.7, 0.15, 0.7)
@made
def prompt_ready(): return fin(mix(chime(hz(84), 0.5, 0.7), (mallet(72, 0.3), 0, -4), (whoosh(0.15, 1500, 4000, 0.8), 0, -16)), 0.6, 0.15, 0.6)
@made
def prompt_hit(): return fin(mix(mallet(84, 0.35), (mallet(91, 0.35), 0, -3), (chime(hz(96), 0.6, 0.6), 0.02, -6), (thump(180, 90, 0.12), 0, -6)), 0.7, 0.15, 0.7)
@made
def prompt_miss(): return fin(mix(osc(glide(220, 130, 0.25), kind='tri') * decay(0.25, 5, 0.005), (lp(noise(0.1), 600) * decay(0.1, 8), 0, -8)), 0.4, 0.1)
@made
def objective(): return fin(mix(seq('harp', [72, 76, 79, 84], 0.07, 0.8), (seq('cel', [84, 88, 91, 96], 0.07, 0.6, 80), 0, -3)), 1.2, 0.2, 1.6)
@made
def checkpoint(): return fin(mix(seq('cel', [79, 84], 0.12, 1.0), (chord('harp', [60, 67, 72, 76], 0.12, 1.0), 0, -2), (chord('ooh', [60, 64, 67], 0.1, 0.6, 60), 0, -10)), 1.4, 0.25, 1.8)
@made
def secret():
    return fin(mix(seq('cel', [84, 91, 90, 87, 93, 92, 100], 0.09, 0.5, 85, last=1.2), (seq('harp', [60, 67, 72, 76, 79, 84, 88], 0.05, 1, 70, at=0.55), 0, -4), (glitter(0.8, 10), 0.6, -10)), 1.8, 0.3, 2.8)
@made
def success():
    m = [(0, .12, 67, 95), (.13, .12, 72, 95), (.26, .12, 76, 100), (.4, 1.1, 79, 110)]
    return fin(mix(play('tpt', m), (play('tpt', [(.4, 1.1, 72, 95), (.4, 1.1, 76, 95)]), 0, -5), (chord('hn', [60, 64, 67], .4, 1.1, 95), 0, -3),
                   (chord('vln', [72, 76, 79, 84], .4, 1.2, 90), 0, -5), (play('timp', [(0, .5, 43, 90), (.4, 1, 48, 110)]), 0, -3), (play('crash', [(.4, 1, 60, 80)]), 0, -6),
                   (seq('glock', [84, 88, 91, 96], .06, .5, 80, at=.4), 0, -6)), 1.8, 0.25, 3.2)
@made
def fail():
    a = play('tbn', [(0, .3, 55, 85), (.32, .3, 54, 85), (.64, .3, 53, 85)]); b = play('tbn', [(0, 1.0, 52, 85)], 1.4)
    b = sweep_rate(b, 1.0, 0.9); b = b * (1 + 0.25 * np.sin(2 * np.pi * 6 * np.arange(len(b)) / SR))
    return fin(mix(a, (b, .96), (play('timp', [(0, 1, 40, 80)]), .96, -6)), 1.4, 0.2, 3.0)


# ------------------------------------------------------------------ stings
@made
def sting():
    return fin(mix(chord('tpt_s', [74, 75, 80], 0, .3, 120), (chord('vln_s', [74, 80, 86], 0, .3, 120), 0, -2), (chord('tbn_s', [50, 56], 0, .3, 120), 0, -2),
                   (play('timp', [(0, 1, 44, 120)]), 0, 0), (play('crash', [(0, 1, 60, 90)]), 0, -8), (chord('vln_t', [80, 81], 0, .9, 90)[:N(1.2)] * decay(1.2, 4), .05, -8)), 1.6, 0.3, 2.0)
@made
def sting_comic():
    return fin(mix(seq('bsn_s', [50, 56], 0.16, .2, 110), (seq('xylo', [86, 80], 0.16, .2, 100), 0, -5), (play('tuba_s', [(.36, .4, 37, 110)]), 0, 0),
                   (play('vln_p', [(.36, .3, 73, 110), (.36, .3, 79, 110)]), 0, -3), (play('wood', [(.36, .2, 60, 100)]), 0, -6)), 1.0, 0.2, 1.6)
@made
def sting_drama():
    hits = [(0, .22), (.28, .22), (.56, 1.8)]
    def part(inst, ps, v=115): return play(inst, [(t, d, p - (1 if i == 1 else 2 if i == 2 else 0), v) for i, (t, d) in enumerate(hits) for p in ps])
    return fin(mix(part('tbn', [50, 57]), (part('hn', [62, 65]), 0, -2), (part('tpt', [69, 74], 105), 0, -5), (part('tuba', [38]), 0, -2), (part('vln', [74, 77, 81]), 0, -4),
                   (part('vc', [50]), 0, -3), (play('timp', [(t, 1, 45 - i, 120) for i, (t, _) in enumerate(hits)]), 0, -1), (play('crash', [(.56, 1, 60, 100)]), 0, -6),
                   (play('bd', [(.56, 1, 60, 110)]), 0, -3)), 2.2, 0.3, 3.8)
@made
def fanfare():
    m = [(0, .1, 70, 100), (.12, .1, 70, 100), (.24, .1, 70, 100), (.36, .4, 74, 110), (.8, .18, 70, 100), (1.0, .18, 74, 105), (1.2, 1.3, 77, 118)]
    return fin(mix(play('tpt', m), (play('tpt', [(.36, .4, 70, 100), (1.2, 1.3, 74, 110), (1.2, 1.3, 70, 105)]), 0, -4), (chord('hn', [58, 62, 65], 1.2, 1.3, 105), 0, -3),
                   (chord('tbn', [46, 53], 1.2, 1.3, 105), 0, -4), (play('timp', [(0, .3, 46, 100), (.36, .5, 46, 110), (1.0, .2, 41, 100), (1.2, 1, 46, 120)]), 0, -2),
                   (play('sn', [(i * .06, .05, 60, 60 + i * 2) for i in range(6)] + [(1.2, .2, 60, 110)]), 0, -6), (play('crash', [(1.2, 1, 60, 100)]), 0, -6)), 2.2, 0.3, 4.0)
@made
def fanfare_fail():
    a = play('tpt', [(0, .12, 70, 100), (.14, .12, 70, 100), (.28, .3, 75, 105)], 0.7)
    b = play('tpt', [(0, 1.1, 73, 100)], 1.3); b = sweep_rate(b, 1.0, 0.62, 0.8)
    b = b * (1 - 0.35 * (0.5 + 0.5 * lfo(len(b) / SR + 0.01, 9))[:len(b)])
    return fin(mix(a, (fade(b, .01, .3), .62), (play('tuba_s', [(0, .4, 35, 100)]), 1.7, -4)), 1.2, 0.2, 2.8)
@made
def music_box():
    m = [84, 89, 93, 91, 88, 84, 86, 89, 93, 91, 89]
    d = [.45, .15, .6, .45, .15, .6, .3, .3, .45, .15, 1.2]; t = np.concatenate([[0], np.cumsum(d)])
    return fin(mix(play('mbox', [(t[i], d[i] + .3, p, 90) for i, p in enumerate(m)]), (play('mbox', [(0, 1, 77, 60), (1.2, 1, 76, 60), (2.4, 1, 74, 60), (3.6, 1, 70, 60)]), 0, -6)), 1.6, 0.25, 5.5)
@made
def clock_chime(): return fin(mix(play('bells', [(0, 2, 67, 110)]), (chime(hz(55), 3.0, 1.2), 0, -8), (play('bells', [(0, 2, 79, 70)]), 0, -10)), 2.5, 0.3, 3.8)
@made
def horn():
    a = play('hn', [(0, .35, 50, 110), (.4, 1.6, 57, 120)], 2.6); b = play('tbn', [(.4, 1.6, 45, 110)], 2.6)
    return fin(mix(a, (b, 0, -4), (a, .02, -6)), 2.4, 0.35, 3.4)
@made
def boom_low():
    return fin(mix(thump(90, 28, 2.5, 4), (lp(brown(2.5), 200) * decay(2.5, 5, .01), 0, -6), (play('bd', [(0, 2, 55, 120)], 2.5), 0, -3), (drive(thump(140, 50, .6), 3), 0, -10)), 2.5, 0.3, 3.2)
@made
def riser():
    s = 2.4; e = swell(s, 0.97, 2.2)
    x = whoosh(s, 200, 6000, 0.97, 1.2) + 0.25 * sum(osc(glide(f, f * 4, s), kind='saw') for f in (110, 111.5, 165)) * e
    c = play('swell', [(0, 2, 60, 100)], 4); pk = int(np.argmax(np.abs(c))); c = c[max(0, pk - N(s)):pk + N(.1)]
    return fade(mix(lp(x, 7000), (c, max(0, s - len(c) / SR), -3)), .05, .08)
@made
def whoosh_cine():
    s = 1.6; f = lambda u: 150 * (12 ** np.sin(np.pi * min(1, u * 1.1)))
    x = band_sweep(noise(s), f, 0, 1.0) * swell(s, .45, 2.5)
    return fin(mix(x, (osc(glide(90, 40, s)) * swell(s, .5), 0, -8)), 1.5, 0.3, 2.6)
@made
def slow_in():
    s = 1.0; return fin(mix(whoosh(s, 3000, 120, .25), (osc(glide(300, 40, s)) * swell(s, .2, 1.5), 0, -4), (thump(80, 35, .8), .15, -3)), 1.2, 0.3, 1.8)
@made
def slow_out():
    s = 0.8; return fin(mix(whoosh(s, 120, 3500, .8), (osc(glide(40, 320, s)) * swell(s, .8, 1.5), 0, -5)), 0.8, 0.2, 1.3)
@made
def heartbeat():
    b = lambda g=1: (thump(75, 42, .28, 6) + .4 * lp(noise(.28), 160) * decay(.28, 10)) * g
    return dsp.mix(b(), (b(.7), .26), (b(), .95), (b(.7), 1.21))


# ------------------------------------------------------------------ cartoon and gadgets
@made('boing', 'boing2')
def boing(i):
    s = 0.9; t = T(s); f = (180 + 60 * i) * (1 + 0.5 * np.exp(-t * 3)) * (1 + 0.35 * np.exp(-t * 2.5) * np.sin(2 * np.pi * (11 + 3 * i) * t))
    return fade(bp(osc(f, kind='saw'), 200, 2500) * decay(s, 4.5, .005) + .5 * osc(f) * decay(s, 4), .002, .1)
@made('slide_whistle', 'slide_whistle2')
def slide_whistle(i):
    s = 0.9; f = glide(1900, 450, s) if i == 0 else glide(500, 1800, s)
    f = f * (1 + 0.012 * lfo(s, 7)); e = adsr(s, .04, .12)
    return (osc(f) + .12 * osc(f * 2)) * e + .05 * bp(noise(s), 1000, 4000) * e
@made
def dizzy():
    P = []
    for i in range(7):
        s = .13; f = 2600 + 500 * np.sin(i * 1.3); c = osc(glide(f, f * 1.35, s) * (1 + .05 * lfo(s, 40))) * swell(s, .3, 1)
        P.append((c, i * .19, -i * .8))
    w = osc(500 * (1 + .2 * lfo(1.4, 3.2))) * adsr(1.4, .1, .4)
    return mix(dsp.mix(*P), (w, 0, -12))
@made
def alarm():
    s = 2.4; t = T(s); f = np.where((t % .6) < .3, 880, 660)
    x = lp(osc(f, kind='sq'), 3000) * adsr(s, .01, .1)
    return fin(x, 1.0, .25, 3.0)
@made
def intercom():
    c = bp(noise(.05), 800, 4000) * decay(.05, 8); h = bp(noise(.5), 600, 3000) * adsr(.5, .01, .1)
    return mix(c, (tone(1046, .18, 3, 'sq') * .5, .04, -8), (tone(784, .25, 4, 'sq') * .5, .2, -8), (h, .03, -16))
@made
def rewind():
    s = 1.0; f = 900 + 500 * dsp.drift(s, 25) + 300 * lfo(s, 13)
    return bp(osc(f, kind='saw'), 700, 5000) * adsr(s, .05, .1) * .6 + .3 * bp(noise(s), 2000, 7000) * adsr(s, .05, .1)
@made
def record_scratch():
    s = .7; t = T(s); v = np.sin(2 * np.pi * 4.2 * t) * np.exp(-t * 2)
    f = 300 + 1800 * np.abs(v)
    return fade(drive(bp(osc(f, kind='saw'), 300, 4000) * .7 + bp(noise(s), 800, 5000) * np.abs(v), 2) * adsr(s, .005, .15), .002, .1)


# ------------------------------------------------------------------ magic
@made('sparkle', 'sparkle2', 'sparkle3')
def sparkle(i): return fin(mix(glitter(.45, 9, 88, 104, .6 - .5 * i, .45), (hp(noise(.6), 6000) * swell(.6, .3), 0, -18)), 1.2, .3, 1.5)
@made('shimmer', 'shimmer2')
def shimmer(i):
    s = 1.4; ch = [72, 76, 79, 83, 86] if i == 0 else [74, 78, 81, 85, 88]
    pad = sum(osc(hz(m + 12) * (1 + .003 * lfo(s, 5 + k))) * (0.6 + 0.4 * lfo(s, 7 + k * 1.7, 1, k)) for k, m in enumerate(ch)) * swell(s, .35, 1.5)
    return fin(mix(pad, (glitter(1.0, 16, 86, 106, .5), 0, -4)), 1.8, .35, 2.6)
@made('magic', 'magic2')
def magic(i):
    up = [60, 64, 67, 71, 74, 76, 79, 83, 86, 88] if i == 0 else [62, 66, 69, 73, 76, 78, 81, 85, 88]
    return fin(mix(seq('harp', up, .045, .8, 95), (seq('cel', [m + 12 for m in up[::2]], .09, .6, 90), 0, -3), (whoosh(.8, 400, 5000, .6), 0, -10),
                   (glitter(.6, 10), .35, -8), (chord('ooh', [60 + 2 * i, 67 + 2 * i, 76 + 2 * i], .3, .6, 80), 0, -10)), 1.8, .3, 2.6)
@made('wand', 'wand2', 'wand3')
def wand(i):
    m = [84, 88, 91][i]
    return fin(mix(whoosh(.3, 800, 5000, .7), (seq('cel', [m, m + 7, m + 12], .05, .4, 100), .12, 4), (chime(hz(m + 12), .6, .6), .2, -4)), 1.0, .25, 1.2)
@made('poof', 'poof2', 'poof3')
def poof(i):
    s = .7; x = lp(pink(s), 1800 - 300 * i) * decay(s, 6, .012)
    return fin(mix(x, (thump(160 + 30 * i, 60, .25), 0, -4), (glitter(.25, 5, 90, 104, 0, .35), .05, -12)), .8, .2, 1.2)
@made('zap', 'zap2', 'zap3')
def zap(i):
    s = .45; f = glide(2400 - 300 * i, 180, s) * (1 + .3 * osc(70 + 20 * i, s))
    return fin(mix(drive(osc(f, kind='saw'), 2) * decay(s, 4), (hp(noise(.2), 2000) * decay(.2, 8), 0, -6), (chime(hz(96 + i * 2), .4), 0, -10)), .8, .2, 1.0)
@made
def beam():
    s = 1.8; e = adsr(s, .08, .5)
    x = sum(osc(f * (1 + .01 * lfo(s, 6 + k)), kind='saw') for k, f in enumerate((110, 165, 220.7, 331)))
    x = lp(x, 2500) * (.7 + .3 * lfo(s, 18)) * e
    return fin(mix(x, (bp(noise(s), 1500, 6000) * e * (.6 + .4 * lfo(s, 23)), 0, -8), (glitter(1.3, 18), 0, -8), (thump(200, 50, .4), 0, 0)), 1.4, .3, 2.8)
@made
def transform():
    s = 2.6; up = [55, 59, 62, 67, 71, 74, 79, 83, 86, 91, 95]
    sw = chord('vln_t', [67, 71, 74, 79], 0, 1.8, 90); sw = sw * np.concatenate([swell(1.8, .95, 2), np.zeros(len(sw))])[:len(sw)]
    return fin(mix(seq('harp', up, .13, 1, 90), (sw, 0, -4), (whoosh(1.8, 200, 6000, .95), 0, -12), (glitter(1.8, 26, 80, 106, 1), 0, -10),
                   (chord('choir', [60, 67, 72, 76], 1.6, 1.0, 100), 0, -4), (chord('cel', [84, 88, 91, 96], 1.7, 1, 110), 0, -2), (play('chimes', [(1.6, 1, 60, 100)]), 0, -6),
                   (thump(120, 40, .8), 1.7, -8)), 2.2, .35, 4.2)
@made
def potion():
    P = [(osc(glide(f, f * 1.8, .07)) * decay(.07, 5, .005), R().uniform(0, .9), R().uniform(-8, 0)) for f in R().uniform(300, 900, 16)]
    return fin(mix(dsp.mix(*P), (glitter(.8, 10, 86, 104, .8), .2, -8), (seq('cel', [79, 83, 86, 91], .1, .5, 80), .5, -6)), 1.2, .25, 2.2)

@made('firework', 'firework2', 'firework3')
def firework(i):
    w = .5 + .1 * i
    up = osc(glide(700, 2200 + 300 * i, w)) * swell(w, .8, 1) + .5 * whoosh(w, 800, 3000, .8)
    boom = thump(110, 35, 1.2, 5) + lp(noise(1.2), 1500) * decay(1.2, 7, .002)
    cr = np.zeros(N(1.6), np.float32)
    for _ in range(70 + 30 * i):
        k = int(R().beta(1.5, 3) * (len(cr) - 400)); cr[k:k + 120] += noise(.005)[:120] * decay(.005, 6)[:120] * R().uniform(.2, 1)
    return fin(mix((up, 0, -12), (boom, w, 0), (hp(cr, 1500), w + .25, -6)), 1.8, .3, 3.2)
