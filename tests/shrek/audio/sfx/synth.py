"""Sounds made rather than found: interface chimes, stings, magic, cartoon noises and a few beds.
Tonal sounds are written in C; the mixer moves them into the key of the score."""
import os, sys
import numpy as np
import dsp
from dsp import SR, N, T, filt, fade, mix, norm, reverb
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../music'))

hz = lambda m: 440 * 2 ** ((m - 69) / 12)
R = np.random.default_rng(5)
MADE = {}


def made(db=0, n=1, loop=False):
    def wrap(f): MADE[f.__name__] = (f, db, n, loop); return f
    return wrap


def noise(sec, seed=None): return (np.random.default_rng(seed) if seed is not None else R).standard_normal(N(sec)).astype(np.float32)
def dec(sec, k): return np.exp(-T(sec) * k).astype(np.float32)
def att(a, s=.005): return fade(a, s, .01)


def tone(f, sec, k=8, parts=((1, 1),), vib=0):
    """A struck or plucked tone. f may be an array of Hz."""
    t = T(sec); f = np.broadcast_to(f, t.shape) * (1 + vib * np.sin(2 * np.pi * 6 * t)); ph = 2 * np.pi * np.cumsum(f) / SR
    y = sum(a * np.sin(m * ph) * np.exp(-t * k * (1 + .4 * (m - 1))) for m, a in parts if np.max(f) * m < SR / 2.2)
    return att(np.asarray(y, np.float32), .003)


def sweep(f0, f1, sec, curve=1.0):
    u = np.linspace(0, 1, N(sec)) ** curve; return f0 * (f1 / f0) ** u


def glide(f, parts=((1, 1), (2, .2))):
    ph = 2 * np.pi * np.cumsum(f) / SR; return sum(a * np.sin(m * ph) for m, a in parts).astype(np.float32)


def bell(m, sec=1.2, k=4): return tone(hz(m), sec, k, ((1, 1), (2, .35), (3, .12), (4.2, .1), (5.4, .05)))
def pluck(m, sec=.5, k=10): return tone(hz(m), sec, k, ((1, 1), (2, .5), (3, .25), (4, .12)))
def wood(m, sec=.25): return tone(hz(m), sec, 22, ((1, 1), (4, .3), (9.2, .08)))


def band_sweep(sec, f0, f1, q=1.0, seed=None):
    """Noise through a moving band."""
    x = noise(sec, seed); n = len(x); out = np.zeros(n, np.float32); hop = 480; win = np.hanning(2 * hop)
    x = np.pad(x, (hop, 2 * hop)); o = np.zeros(len(x), np.float32)
    for i in range(0, n, hop):
        f = f0 * (f1 / f0) ** (i / n); seg = x[i:i + 2 * hop]
        o[i:i + 2 * hop] += filt(seg, 'band', [f / (1 + q), f * (1 + q)]) * win
    return o[hop:hop + n]


def shape(sec, peak=.4):
    u = np.linspace(0, 1, N(sec)); return np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 2).astype(np.float32)


def sparkle(sec, n=14, lo=84, hi=103, seed=1, rise=True):
    r = np.random.default_rng(seed); sc = [m for m in range(lo, hi) if m % 12 in (0, 2, 4, 7, 9)]; parts = []
    for i in range(n):
        u = i / n; m = sc[min(len(sc) - 1, int((u if rise else r.random()) * len(sc) * .8 + r.integers(0, 3)))]
        parts.append((bell(m, .6, 9), r.uniform(.4, 1), u * sec + r.uniform(0, .03)))
    return mix(*parts)


# ------------------------------------------------------------ played on the orchestra
def inst(name, notes, tail=1.0):
    """notes: [(start, len, midi, vel)]"""
    import band, soxr
    I = band.inst(name); parts = [(soxr.resample(I.note(m, v, d).mean(1), band.SR, SR).astype(np.float32), 1, s) for s, d, m, v in notes]
    a = mix(*parts); end = max(s + d for s, d, *_ in notes) + tail
    return fade(norm(a[:N(end)]), .002, min(.4, tail))


def hit(name, v=.8, tune=0, most=3):
    import band, soxr
    return fade(norm(soxr.resample(band.hit(name, v, tune).mean(1), band.SR, SR).astype(np.float32)[:N(most)]), .001, .3)


def seq(ms, step, d=.3, v=.8, t0=0): return [(t0 + i * step, d, m, v) for i, m in enumerate(ms)]


# ------------------------------------------------------------ interface
@made(-14)
def ui_move(i): return mix((wood(79, .12), 1, 0), (filt(noise(.01), 'band', [2000, 5000]) * dec(.01, 400), .15, 0))
@made(-10)
def ui_ok(i): return mix((wood(72), 1, 0), (wood(79, .3), 1, .06), (bell(91, .4, 12), .25, .06))
@made(-11)
def ui_back(i): return mix((wood(76), 1, 0), (wood(69, .25), 1, .06))
@made(-10)
def ui_no(i):
    b = lambda m: tone(hz(m), .16, 16, ((1, 1), (2, .6), (3, .5), (5, .2)))
    return filt(mix((b(50), 1, 0), (b(49), 1, .11)), 'low', 1800)
@made(-8)
def prompt(i): return reverb(mix((bell(84, .6, 8), 1, 0), (bell(91, .7, 8), .8, .07)), .6, .15)
@made(-8)
def prompt_hit(i): return reverb(mix((bell(84, .8, 6), 1, 0), (bell(88, .8, 6), .8, .04), (bell(96, .8, 6), .6, .08)), .7, .18)
@made(-9)
def prompt_miss(i): return filt(mix((tone(sweep(300, 180, .3), .3, 10, ((1, 1), (2, .5), (3, .3))), 1, 0), (wood(55), .8, 0)), 'low', 2500)
@made(-9)
def pickup(i): return reverb(mix((pluck(84, .3), 1, 0), (bell(91, .6, 8), .8, .06), (bell(96, .5, 10), .4, .1)), .5, .15)
@made(-9)
def chime(i): return reverb(bell(84, 1.4, 3.5), .8, .2)
@made(-6)
def goal(i): return reverb(mix((inst('harp', seq([72, 76, 79, 84], .07, .5), .8), 1, 0), (inst('glock', [(0.21, .4, 96, .7)], .8), .35, 0)), 1, .2)
@made(-7)
def checkpoint(i): return reverb(mix((inst('harp', seq([67, 72, 76, 79], .06, .5), .8), 1, 0), (bell(88, 1, 4), .25, .18)), 1, .2)
@made(-5)
def secret(i): return reverb(mix((inst('celesta', seq([79, 83, 86, 90, 91, 95], .08, .4), 1), 1, 0), (inst('harp', seq([67, 71, 74, 78], .08, .5), 1), .6, 0), (sparkle(.8, 10), .2, .3)), 1.4, .3)
@made(-4)
def win(i):
    n = seq([67, 72, 76], .11, .1) + [(.33, .9, 79, .9), (.33, .9, 76, .7), (.33, .9, 72, .7)]
    return reverb(mix((inst('tpt', n, .5), 1, 0), (inst('hn', [(.33, .9, 60, .8), (.33, .9, 64, .7)], .5), .6, 0), (inst('glock', seq([84, 88, 91, 96], .08, .3, .7, .33), .8), .3, 0), (hit('crash', .6, 0, 1.8), .25, .33)), 1.2, .2)
@made(-5)
def fail(i):
    n = [(0, .3, 55, .8), (.32, .3, 54, .8), (.64, .3, 53, .8), (.96, .9, 52, .8)]
    return reverb(mix((inst('tbn', n, .4), 1, 0), (inst('tuba', [(.96, .9, 40, .7)], .4), .5, 0)), 1, .2)


# ------------------------------------------------------------ stings
@made(-5)
def sting_comic(i):
    return reverb(mix((inst('bsn_s', [(0, .1, 48, .9), (.16, .1, 55, .9), (.32, .2, 60, 1)], .3), 1, 0), (inst('vln_p', [(0, .1, 60, .8), (.16, .1, 67, .8), (.32, .2, 72, .9)], .3), .7, 0), (boing(0)[:N(.5)], .25, .34)), .6, .15)
@made(-3)
def sting_shock(i):
    ch = [48, 54, 60, 63, 66, 72]
    return reverb(mix((inst('vln', [(0, 1.1, m + 12, .9) for m in ch[2:]], .6), .8, 0), (inst('tbn', [(0, .9, m, 1) for m in ch[:3]], .5), 1, 0), (inst('timp', [(0, .5, 42, 1)], 1), .8, 0), (hit('crash', .9, 0, 2), .4, 0)), 1.4, .25)
@made(-6)
def sting_sad(i):
    return reverb(mix((inst('ob', [(0, .5, 76, .7), (.5, .5, 74, .7), (1, 1.3, 72, .6)], .5), 1, 0), (inst('vc', [(0, 2.2, 45, .6), (0, 2.2, 52, .5)], .6), .7, 0), (inst('vla', [(0, 2.2, 57, .5), (0, 2.2, 60, .5)], .6), .5, 0)), 1.5, .3)
@made(-3)
def sting_win(i):
    n = [(0, .12, 67, .9), (.14, .12, 67, .9), (.28, .12, 67, .9), (.42, 1.2, 72, 1), (.42, 1.2, 76, .9)]
    return reverb(mix((inst('tpt', n, .6), 1, 0), (inst('hn', [(.42, 1.2, 60, .9), (.42, 1.2, 64, .8), (.42, 1.2, 67, .8)], .6), .8, 0), (inst('timp', [(.42, .5, 48, 1)], 1), .7, 0), (hit('crash', .9, 0, 2.2), .4, .42)), 1.4, .25)


# ------------------------------------------------------------ instruments
@made(-4, 2)
def bell_(i): return reverb(mix((inst('bells', [(0, 1, 67 + 5 * i, .9)], 3), 1, 0), (bell(55 + 5 * i, 3, 1.5), .3, 0)), 1.5, .2)
MADE['bell'] = MADE.pop('bell_')
@made(-3)
def gong(i): return hit('gong', 1, 0, 4.5)
@made(-4)
def trumpet(i): return reverb(inst('tpt', [(0, .1, 67, .9), (.12, .1, 67, .9), (.24, .1, 72, .9), (.36, .7, 76, 1)], .4), 1, .2)
@made(-5, 3)
def drum(i): return mix((hit(['taiko', 'frame', 'taiko2'][i], .9, 0, .7), 1, 0), (hit('frame2', .8, 0, .4), .4, 0))
@made(-5)
def cymbal(i): return hit('crash', .9, 0, 2.5)


# ------------------------------------------------------------ cartoon
@made(-5, 3)
def boing(i):
    t = T(.8); f0 = [140, 180, 220][i]; f = f0 * (1 + .5 * t) * (1 + .25 * np.sin(2 * np.pi * (14 + 3 * i) * t) * np.exp(-t * 3))
    return att(glide(f, ((1, 1), (2, .5), (3, .3), (4.1, .15))) * dec(.8, 5))
@made(-6, 3)
def pop(i):
    return mix((tone(sweep(300 + 80 * i, 1400 + 200 * i, .06), .06, 40), 1, 0), (filt(noise(.02, i), 'band', [800, 4000]) * dec(.02, 300), .5, 0))
@made(-6)
def nose_grow(i):
    t = T(1.1); f = sweep(220, 700, 1.1, 1.3) * (1 + .03 * np.sin(2 * np.pi * 9 * t))
    creak = filt(glide(f / 4, ((1, 1), (2, .8), (3, .6), (5, .4))) * (np.sin(2 * np.pi * 23 * t) > 0), 'band', [400, 2500])
    return att(mix((glide(f) * shape(1.1, .7), .7, 0), (creak * shape(1.1, .5), .5, 0), (pop(1), .6, 1.05)))
@made(-8, 2)
def jump(i): return att(mix((band_sweep(.28, 500, 2200, .8, i) * shape(.28, .35), 1, 0), (glide(sweep(180 + 30 * i, 420, .18)) * dec(.18, 14), .12, 0)))
@made(-2)
def bird_pop(i): return mix((explosion_core(.7), 1, 0), (pop(2), .8, 0), (filt(noise(1.2, 4), 'band', [2000, 7000]) * dec(1.2, 4) * (.6 + .4 * np.sin(2 * np.pi * 11 * T(1.2))), .08, .25))
@made(-4)
def heartbeat(i):
    b = lambda: tone(sweep(90, 45, .25), .25, 16, ((1, 1), (2, .3)))
    return mix((b(), 1, 0), (b(), .7, .24))
@made(-14, 4)
def step_tiny(i): return mix((tone(sweep(900 + 150 * i, 600, .04), .04, 90, ((1, 1), (2.3, .4))), 1, 0), (filt(noise(.02, i), 'band', [2000, 6000]) * dec(.02, 250), .4, 0))
@made(-1, 3)
def step_giant(i): return mix((sub(i), 1, 0), (filt(noise(.6, i), 'low', 400) * dec(.6, 9), .8, 0), (filt(noise(.5, i + 9), 'band', [800, 3000]) * dec(.5, 12), .08, .03))
@made(-9, 4)
def step_flesh(i): return filt(mix((tone(sweep(160 + 20 * i, 90, .12), .12, 30), 1, 0), (filt(noise(.1, i), 'band', [300, 1500]) * dec(.1, 40), .5, 0)), 'low', 2000)
MADE['step.flesh'] = MADE.pop('step_flesh')


# ------------------------------------------------------------ magic
@made(-6, 2)
def magic_chime(i): return reverb(mix((sparkle(.5, 9, 79, 100, 3 + i), 1, 0), (inst('harp', seq([72, 76, 79, 84, 88] if not i else [74, 79, 83, 86, 91], .05, .4), .8), .6, 0)), 1.4, .3)
@made(-9, 3)
def twinkle(i): return reverb(sparkle(.45, 6, 88, 105, 10 + i, False), 1, .3)
@made(-4)
def magic_swirl(i):
    t = T(2.4); air = band_sweep(2.4, 400, 5000, .5, 2) * shape(2.4, .6) * (.6 + .4 * np.sin(2 * np.pi * (3 + 4 * t) * t))
    pad = sum(glide(hz(m) * (1 + .004 * np.sin(2 * np.pi * 5 * t + m))) for m in (60, 67, 72, 76, 79)) * shape(2.4, .6)
    return reverb(mix((norm(air), .5, 0), (norm(pad), .4, 0), (sparkle(2, 30, 76, 103, 7), .7, .1)), 1.5, .3)
@made(-2)
def transform(i):
    t = T(3.2); rise = band_sweep(1.3, 200, 6000, .6, 5) * np.linspace(0, 1, N(1.3)) ** 2
    choir = inst('choir', [(1.2, 1.6, m, .8) for m in (60, 64, 67, 72)], .8)
    pre = inst('choir', [(0, 1.3, m, .6) for m in (55, 62, 67)], .3)
    harp = inst('harp', seq([60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88], .07, .4, .8, .35), 1)
    return reverb(mix((norm(rise), .35, 0), (pre, .35, 0), (choir, .8, 0), (harp, .6, 0), (sparkle(1.6, 28, 79, 105, 9), .5, 1.2), (sub(0), .6, 1.3), (bell(84, 2, 2), .4, 1.3)), 1.8, .3)


# ------------------------------------------------------------ layers and beds
def sub(i=0): return tone(sweep(85 - 6 * i, 32, .9, .5), .9, 5, ((1, 1), (2, .25)))
def rumble_s(i=0): return norm(filt(noise(2.6, 20 + i), 'low', 160, 3)) * shape(2.6, .2)
def explosion_core(sec=1.0): return mix((sub(0), 1, 0), (filt(noise(sec, 8), 'low', 2500) * dec(sec, 7), .8, 0))
def drone(sec=24):
    t = T(sec); return norm(filt(noise(sec, 31), 'low', 140, 3) * (.7 + .3 * np.sin(2 * np.pi * t / 8)) + .05 * np.sin(2 * np.pi * 55 * t))
def air(sec=24): return norm(filt(filt(noise(sec, 32), 'low', 500, 2), 'high', 80))
LAYERS = {'sub': sub, 'rumble_s': rumble_s, 'drone': drone, 'air': air}


def shimmer(sec, seed=0, dense=1.0):
    t = T(sec); r = np.random.default_rng(seed)
    pad = sum(glide(hz(m) * (1 + .003 * np.sin(2 * np.pi * (.1 + .03 * k) * t + k)), ((1, 1), (2, .3), (3, .1))) * (.6 + .4 * np.sin(2 * np.pi * (.07 + .02 * k) * t + 2 * k)) for k, m in enumerate((57, 64, 69, 71, 76, 81)))
    sp = [(bell(int(r.choice([81, 83, 85, 88, 90, 93, 95, 97])), 1.5, 3), r.uniform(.2, .6), r.uniform(0, sec - 1.5)) for _ in range(int(sec * 2.2 * dense))]
    return norm(mix((norm(pad), .5, 0), (norm(mix(*sp)), .35, 0), (norm(filt(noise(sec, seed), 'band', [3000, 8000])) * (.5 + .5 * np.sin(2 * np.pi * .2 * t)).astype(np.float32), .05, 0))[:N(sec)])


@made(-8, 1, True)
def loop_magic(i): return dsp.loop(shimmer(7, 3, 2), 6, 1)
@made(0, 1, True)
def amb_magic(i): return dsp.loop(reverb(shimmer(24, 4), 2, .4)[N(1):], 21, 1.5)
