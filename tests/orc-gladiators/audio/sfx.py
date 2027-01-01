# Synthesises every sound effect into one MP3 sprite plus an index.
# python sfx.py <voice work dir> <music work dir> <work dir> <assets dir> <index.js>
import sys, os, glob, json, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, stft, istft

VD, MD, WORK, OUT, INDEX = sys.argv[1:6]
os.makedirs(WORK, exist_ok=True)
SR = 32000
R = np.random.default_rng(1)

def T(d): return np.arange(int(SR * d)) / SR
def N(d): return R.standard_normal(int(SR * d))
def flt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
lp = lambda x, f, o=2: flt(x, 'low', f, o)
hp = lambda x, f, o=2: flt(x, 'high', f, o)
bp = lambda x, a, b, o=2: flt(x, 'band', [a, min(b, SR / 2 - 100)], o)
def env(d, a=0.005, dec=8.0):
    t = T(d); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) * dec)
def swell(d, peak=0.4, p=2.0):
    t = T(d) / d; return np.where(t < peak, (t / peak) ** p, ((1 - t) / (1 - peak)) ** p)
def sine(f, d):
    t = T(d); f = np.broadcast_to(f, t.shape) if np.ndim(f) else np.full(t.shape, f); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def sweep(f0, f1, d, k=5): t = T(d); return f1 + (f0 - f1) * np.exp(-t * k / d * 1.0) if k else np.geomspace(f0, f1, len(t))
def saw(f, d):
    t = T(d); f = np.broadcast_to(f, t.shape) if np.ndim(f) else np.full(t.shape, float(f)); ph = np.cumsum(f) / SR
    return 2 * (ph % 1) - 1
def mix(*parts):
    """mix((offset, signal, gain), ...)"""
    parts = [(p[0], p[1], p[2] if len(p) > 2 else 1.0) for p in parts]
    n = max(int(o * SR) + len(s) for o, s, g in parts); out = np.zeros(n)
    for o, s, g in parts: i = int(o * SR); out[i:i + len(s)] += s * g
    return out
def sat(x, k=2): return np.tanh(x * k) / np.tanh(k)
def ir(sec, damp=4000, seed=0):
    r = np.random.default_rng(seed); t = T(sec); h = lp(r.standard_normal(len(t)), damp) * np.exp(-t * 6.9 / sec); h[:int(SR * .012)] = 0
    return h / np.sqrt((h ** 2).sum())
IRS = {'s': ir(.5, 5000, 1), 'm': ir(1.2, 4000, 2), 'l': ir(2.4, 3000, 3)}
def verb(x, k='s', wet=.2):
    w = fftconvolve(x, IRS[k]); o = np.zeros(len(w)); o[:len(x)] = x; return o + w * wet
def shaped(d, fn):
    """Noise whose spectrum follows fn(t01, freqs) -> gain."""
    x = N(d + .1); f, t, Z = stft(x, SR, nperseg=1024)
    G = np.array([fn(min(1, tt / d), f) for tt in t]).T
    return istft(Z * G, SR, nperseg=1024)[1][:int(SR * d)]
def band(fc, q=1.0): return lambda f: np.exp(-(np.log2((f + 1) / fc) * q) ** 2)
def whoosh(d, f0, f1, peak=.4, q=1.2):
    return shaped(d, lambda u, f: band(f0 * (f1 / f0) ** u, q)(f)) * swell(d, peak, 1.6) * 4
def thump(f0=120, f1=45, d=.4, dec=12): return sine(sweep(f0, f1, d, 6), d) * env(d, .002, dec)
def crack(d=.08, lo=1000, hi=8000, dec=60): return bp(N(d), lo, hi) * env(d, .0005, dec)
def modes(fs, d, dec=8, seed=0):
    t = T(d); return sum(np.sin(2 * np.pi * f * t + i) * np.exp(-t * dec * (1 + i * .35)) / (1 + i * .4) for i, f in enumerate(fs))
def metal(f=500, d=.8, dec=7):
    return modes([f * m * R.uniform(.98, 1.02) for m in (1, 1.47, 2.09, 2.56, 3.39, 4.18, 5.43)], d, dec)
def load(p, rate=1.0):
    a, sr = sf.read(p)
    if a.ndim > 1: a = a.mean(1)
    n = int(len(a) * SR / sr / rate); return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a)
def files(pat): return sorted(glob.glob(f'{VD}/{pat}*.wav'))
def formant(x, fs, g=(1, .7, .4)): return sum(bp(x, f * .85, f * 1.18) * gg for f, gg in zip(fs, g))
def growl(d, f0, f1, rough=30, fm=(500, 1100, 2400), noise=.5, jit=.08):
    t = T(d); u = t / d
    f = (f0 + (f1 - f0) * u) * (1 + .25 * np.sin(np.pi * u)) * (1 + jit * lp(N(d), 20) * 8)
    src = saw(f, d) + .6 * saw(f * .502, d) + noise * N(d) * 1.5
    am = 1 - .6 * (.5 + .5 * np.sin(2 * np.pi * rough * t + 3 * lp(N(d), 8) * 10))
    y = formant(src * am, fm) * 2 + lp(src * am, 300) * .5
    return sat(y / (np.abs(y).max() + 1e-9), 3) * swell(d, .2, .8)
def chime(notes, step=.07, d=1.2, dec=5):
    return mix(*[(i * step, modes([440 * 2 ** ((n - 69) / 12) * m for m in (1, 2, 3.01, 4.2)], d, dec)) for i, n in enumerate(notes)])
def crackle(d, dens=200, lo=1500, hi=9000):
    x = np.zeros(int(SR * d)); idx = R.integers(0, len(x), int(dens * d)); x[idx] = R.uniform(-1, 1, len(idx)) * R.uniform(.2, 1, len(idx)) ** 2
    return bp(fftconvolve(x, np.exp(-np.arange(60) / 8) * R.standard_normal(60))[:len(x)], lo, hi) * 3
def rumble(d, f=200, dec=3): return lp(N(d), f, 3) * env(d, .01, dec) * 6
def debris(d, n=14, lo=300, hi=2500):
    return mix(*[(R.uniform(0, d), crack(.05, lo * R.uniform(.8, 2), hi * R.uniform(1, 2), 80), R.uniform(.2, 1)) for _ in range(n)])
def pluck(f, d=.5):
    n = int(SR / f); buf = np.convolve(R.uniform(-1, 1, n), np.ones(6) / 6, 'same') * 2; out = np.zeros(int(SR * d))
    for i in range(len(out)): out[i] = buf[i % n]; buf[i % n] = .5 * (buf[i % n] + buf[(i + 1) % n]) * .996
    return out
def norm(x, peak=.9): return x / (np.abs(x).max() + 1e-9) * peak
def fade(x, a=.002, b=.03):
    x = x.copy(); i, j = max(1, int(a * SR)), max(1, int(b * SR)); x[:i] *= np.linspace(0, 1, i); x[-j:] *= np.linspace(1, 0, j); return x
def cut(x, d, f=.3): x = x[:int(d * SR)].copy(); j = int(f * SR); x[-j:] *= np.linspace(1, 0, j) ** 2; return x

S = {}
def sfx(n=1, g=1.0):
    def deco(fn): S[fn.__name__] = (fn, n, g); return fn
    return deco
v = lambda a=.1: R.uniform(1 - a, 1 + a)

# ---- weapons
@sfx(3, .8)
def swingHeavy(i): return mix((0, whoosh(.32, 250 * v(), 900 * v(), .35)), (0, whoosh(.3, 120, 300, .35), .8))
@sfx(3, .6)
def swingLight(i): return mix((0, whoosh(.16, 900 * v(), 3200 * v(), .4, 1.5)), (0, modes([3200 * v(), 4700 * v()], .15, 30), .05))
@sfx(2, .9)
def swingWide(i): return mix((0, whoosh(.5, 200, 1400 * v(), .3)), (0.02, whoosh(.45, 1500, 400, .3), .4), (0, thump(90, 40, .4), .5))
@sfx(1, .9)
def whirl(i):
    d = .8; t = T(d); return (whoosh(d, 300, 900, .3) + whoosh(d, 1200, 2000, .4) * .4) * (.55 + .45 * np.sin(2 * np.pi * 7 * t))
@sfx(3, .9)
def flesh(i): return sat(mix((0, thump(150 * v(), 55, .25, 18)), (0, lp(N(.15), 1800 * v()) * env(.15, .001, 35), .9), (0, crack(.04, 1500, 5000), .35), (.01, bp(N(.12), 400, 1200) * env(.12, .01, 30), .5)), 2)
@sfx(2, 1)
def crunch(i): return sat(mix((0, thump(130, 38, .5, 9)), (0, crack(.1, 600, 5000, 35), .8), (0, debris(.12, 10, 500, 3000), .7), (0, lp(N(.3), 900) * env(.3, .002, 14), .8)), 2.5)
@sfx(3, .7)
def clang(i): return verb(mix((0, metal(R.uniform(420, 700), .6, 9)), (0, crack(.05, 2000, 9000), 1.2), (0, thump(180, 80, .15, 25), .7), (0, metal(R.uniform(1100, 1500), .3, 16), .5)), 's', .15)
@sfx(2, .8)
def rockHit(i): return sat(mix((0, thump(140, 60, .25, 16)), (0, crack(.08, 400, 3500, 40), 1), (0, debris(.2, 8), .5)), 2)
@sfx(2, .7)
def squish(i): return mix((0, crack(.05, 1200, 5000, 70), .8), (0, shaped(.25, lambda u, f: band(500 + 900 * u + 200 * np.sin(u * 30), 2)(f)) * env(.25, .005, 14) * 5), (0, thump(200, 80, .15, 25), .6))
@sfx(3, .7)
def thunk(i): return mix((0, thump(220 * v(), 90, .15, 30)), (0, modes([310 * v(), 540 * v(), 870], .12, 45), .5), (0, crack(.03, 1500, 6000), .5))
@sfx(1, .9)
def stab(i): return mix((0, whoosh(.12, 1500, 4000, .5), .6), (.06, crunch(0), 1), (.06, metal(900, .4, 12), .25))
@sfx(3, .6)
def bow(i): return mix((0, pluck(140 * v(), .3) * env(.3, .001, 16)), (0, thump(200, 100, .1, 40), .6), (.01, whoosh(.25, 2500, 1200, .2, 2), .5))
@sfx(1, .9)
def bowHeavy(i): return verb(mix((0, pluck(98, .5) * env(.5, .001, 9)), (0, thump(140, 45, .4, 10), 1), (0, whoosh(.6, 3000, 500, .15, 1.5), .9), (0, crack(.05), .5)), 'm', .2)
@sfx(1, .8)
def volley(i): return mix(*[(j * .045 + R.uniform(0, .02), bow(j), .6) for j in range(5)])
@sfx(1, .5)
def draw(i):
    d = .9; t = T(d); creak = bp(saw(35 + 30 * t + 5 * np.sin(t * 40), d), 500, 2500) * (.5 + .5 * np.sin(t * 23)); return creak * swell(d, .7, 1) + whoosh(d, 400, 1500, .9) * .3
@sfx(1, .8)
def fan(i): return mix(*[(j * .03, swingLight(j), .6) for j in range(6)], (0, whoosh(.5, 600, 3000, .2), .8))
@sfx(2, .8)
def chain(i): return mix(*[(R.uniform(0, .3) * (j / 14) + j * .012, metal(R.uniform(1800, 3800), .12, 40), R.uniform(.3, 1)) for j in range(16)], (0, whoosh(.3, 800, 2500, .5), 1.5), (.25, metal(700, .4, 12), .8))

# ---- magic
def zapnoise(d, dec=8):
    t = T(d); buzz = np.sign(np.sin(2 * np.pi * (90 + 40 * lp(N(d), 30) * 10) * t)) * .5
    return (bp(N(d), 1200, 6000) * .35 + crackle(d, 700, 800, 6000) * .7 + bp(buzz, 200, 3000) * 1.0) * env(d, .003, dec)
@sfx(2, .7)
def zap(i): return verb(mix((0, zapnoise(.5, 9)), (0, sine(sweep(1800, 200, .3), .3) * env(.3, .002, 12), .3), (0, thump(160, 60, .2, 18), .5)), 's', .2)
@sfx(2, .6)
def zapHit(i): return mix((0, zapnoise(.25, 16)), (0, thump(200, 70, .15, 25), .6))
@sfx(1, 1)
def thunder(i): return cut(verb(sat(mix((0, crack(.3, 500, 10000, 14), 1), (0, zapnoise(.8, 5), .8), (.02, thump(100, 30, 1.2, 4), 1), (.05, rumble(2.2, 300, 2.2) * (1 + lp(N(2.2), 6) * 20).clip(.2, 3), 1)), 1.5), 'm', .3), 2.6, .8)
@sfx(1, .45)
def channel(i):
    d = 1.0; t = T(d); return (sum(sine(f * (1 + t * .5), d) for f in (220, 331, 442)) * .3 + crackle(d, 300) * .5 + whoosh(d, 500, 2500, .9) * .5) * swell(d, .9, 1.5)
@sfx(1, .7)
def heal(i): return cut(verb(mix((0, chime([74, 78, 81, 86], .06, 1, 5)), (0, whoosh(1, 400, 1200, .3, 2), .5), *[(R.uniform(0, .6), sine(sweep(400, 1200 * v(.3), .06, 3), .06) * env(.06, .005, 40), .25) for _ in range(10)]), 'm', .35), 1.6, .5)
@sfx(1, .8)
def totem(i): return mix((0, thump(160, 60, .3, 14)), (0, modes([180, 410, 720], .3, 20), .6), (.05, heal(0), .6))
@sfx(1, 1)
def ancestors(i):
    d = 2.2; t = T(d); ch = sum(formant(saw(f * (1 + .004 * np.sin(t * 5 + f)), d), (700, 1150, 2600)) for f in (146.8, 220, 293.7, 370, 440))
    return cut(verb(mix((0, ch * swell(d, .15, 1), 1.5), (0, thunder(0), .6), (0, chime([62, 69, 74, 78, 81, 86], .08, 1.5, 3), .4)), 'l', .4), 3, 1)
@sfx(1, .8)
def frost(i): return verb(mix((0, crackle(.6, 600, 3000, 12000) * env(.6, .002, 6)), *[(R.uniform(0, .25), modes([R.uniform(2000, 6000), R.uniform(6000, 9000)], .4, 14), .2) for _ in range(12)], (0, thump(150, 50, .3), .8), (0, hp(N(.6), 3000) * env(.6, .005, 8), .5)), 'm', .25)
@sfx(2, .7)
def shadow(i): return verb(mix((0, whoosh(.5, 2500, 200, .25), 1), (0, lp(N(.5), 400) * swell(.5, .2), 2), (0, sine(sweep(300, 80, .4), .4) * env(.4, .02, 8), .3)), 's', .3)
@sfx(1, .9)
def powerup(i):
    d = 1.2; t = T(d); return cut(verb(mix((0, sat(sum(saw(sweep(f / 2, f, d, 4), d) for f in (73.4, 110, 146.8)), 1) * swell(d, .2, 1)), (0, whoosh(d, 200, 3000, .3), 1), (0, thump(90, 35, .8, 5), 1.5)), 'm', .3), 1.8, .6)
@sfx(1, .8)
def holy(i):
    d = 1.2; ch = sum(sine(f, d) + .3 * sine(f * 2, d) for f in (392, 493.9, 587.3, 784)) * env(d, .01, 4)
    return cut(verb(mix((0, ch, .4), (0, thump(120, 40, .6, 7), 1), (0, chime([79, 83, 86, 91], .03, 1, 5), .5), (0, crack(.2, 800, 6000, 20), .5)), 'm', .3), 1.8, .5)
@sfx(1, .6)
def scroll(i): return mix((0, crackle(.3, 300, 1500, 7000) * swell(.3, .3, 1)), (0, whoosh(.3, 1500, 4000, .4), .5), (.1, chime([81, 88], .05, .5, 8), .3))
@sfx(1, .7)
def potion(i): return mix(*[(j * .11, sine(sweep(250, 600, .09, 3), .09) * swell(.09, .3, 1), 1) for j in range(3)], (0, modes([2100, 3300], .2, 25), .3), (.3, chime([72, 79, 84], .06, .7, 6), .5))

# ---- movement & impacts
@sfx(2, .6)
def roll(i): return mix((0, whoosh(.35, 300, 900, .4)), (.05, bp(N(.35), 300, 2500) * swell(.35, .4, 1) * (1 + .5 * np.sin(T(.35) * 90)), .5), (.25, thump(110, 60, .15, 25), .5))
@sfx(1, .9)
def charge(i): return mix((0, whoosh(.5, 150, 1200, .7)), (0, lp(N(.5), 200) * swell(.5, .6, 1) * 4, 1))
@sfx(4, .5)
def step(i): return mix((0, lp(N(.12), 500 * v(.2)) * env(.12, .004, 40), 2), (0, bp(N(.12), 1200, 5000) * env(.12, .01, 35) * (.6 + .4 * R.random(int(SR * .12))), .35))
@sfx(1, .6)
def land(i): return mix((0, thump(100, 50, .2, 20)), (0, step(0), 1.5), (.03, step(1), 1))
@sfx(2, 1)
def slam(i): return cut(verb(sat(mix((0, thump(110 * v(), 32, .9, 5), 1.2), (0, lp(N(.6), 1200) * env(.6, .002, 9), 1), (0, crack(.1, 500, 5000, 30), .6), (.05, debris(.7, 22), .35), (0, rumble(1.2, 160, 4), .8)), 2), 'm', .2), 1.6, .4)
@sfx(2, 1)
def explode(i): return cut(verb(sat(mix((0, thump(100 * v(), 30, 1, 4.5), 1.2), (0, shaped(1.4, lambda u, f: 1 / (1 + (f / (4000 * (1 - u) ** 3 + 150)) ** 2)) * env(1.4, .003, 4) * 5, 1), (0, crackle(1.2, 150, 800, 6000) * env(1.2, .05, 3), .4)), 2.5), 'm', .2), 1.8, .5)
@sfx(2, .8)
def splat(i): return mix((0, squish(0), 1), (0, lp(N(.4), 2500) * env(.4, .003, 10), .8), *[(R.uniform(.05, .6), sine(sweep(300 * v(.4), 900, .05, 3), .05) * env(.05, .003, 50), .3) for _ in range(10)], (0, hp(N(.8), 4000) * env(.8, .05, 5), .15))
@sfx(2, .5)
def spit(i): return mix((0, crack(.05, 800, 4000, 60)), (0, shaped(.2, lambda u, f: band(1500 - 900 * u, 2)(f)) * env(.2, .005, 18) * 5))

# ---- creatures
@sfx(3, .7)
def wolfAtk(i): return mix((0, growl(.4, 110 * v(), 150, 35, (600, 1300, 2500), .8)), (.25, crack(.04, 1000, 5000), .6), (.27, thump(300, 150, .06, 50), .5))
@sfx(2, .7)
def wolfDie(i):
    d = .55; t = T(d); f = 700 * v() * (1 + .5 * np.sin(np.pi * t / d * .8)) * (1 - .6 * t / d)
    return (formant(saw(f, d) + N(d) * .2, (1000, 1800, 3000)) * 2 + sine(f, d) * .3) * swell(d, .15, 1)
@sfx(1, .8)
def howl(i):
    d = 1.8; t = T(d); u = t / d; f = 330 + 260 * np.sin(np.pi * np.minimum(1, u * 1.3) * .62) ** 2 - 80 * u + 6 * np.sin(t * 33)
    return cut(verb((sine(f, d) + .4 * sine(2 * f, d) + .15 * sine(3 * f, d) + bp(N(d), 500, 1500) * .1) * swell(d, .3, .8), 'l', .4), 2.8, .8)
@sfx(3, .55)
def spiderAtk(i): return mix(*[(j * R.uniform(.02, .04), crack(.02, 2000, 7000, 150), R.uniform(.4, 1)) for j in range(8)], (0, bp(N(.3), 3000, 8000) * swell(.3, .3, 1), .5), (0, sine(2400 * v() * (1 + .1 * np.sin(T(.25) * 300)), .25) * swell(.25, .3, 1), .15))
@sfx(2, .6)
def spiderDie(i): d = .45; return mix((0, sat(sine(sweep(2200, 500, d, 3) * (1 + .08 * np.sin(T(d) * 400)), d), 3) * env(d, .01, 7), .3), (0, squish(0), 1), (0, hp(N(d), 3000) * env(d, .01, 9), .4))
def voice(pat, i, rate, drive=1.5):
    fs = files(pat); x = load(fs[i % len(fs)], rate); return sat(norm(x), drive)
@sfx(3, .5)
def humanAtk(i): return cut(voice('hatk', i, .95 * v(.05)), .5, .1)
@sfx(3, .6)
def humanDie(i): return verb(cut(voice('hdie', i, .92 * v(.05)), .9, .3), 's', .15)
@sfx(2, .9)
def ogreAtk(i): return mix((0, growl(.6, 70 * v(), 60, 22, (400, 900, 2000), .5)), (.1, whoosh(.4, 150, 600, .5), .6))
@sfx(1, .9)
def ogreDie(i): return verb(mix((0, growl(1.1, 95, 45, 20, (450, 900, 2000), .5)), (.6, thump(80, 30, .6, 7), 1)), 'm', .2)
@sfx(2, .9)
def golemAtk(i): return mix((0, growl(.7, 50 * v(), 40, 14, (300, 700, 1500), 1.2)), (0, whoosh(.6, 200, 1500, .4), .8), (0, crackle(.6, 200, 500, 4000), .5))
@sfx(1, .9)
def golemDie(i): return mix((0, explode(0), 1), (0, debris(1, 30, 200, 1500), .6))
@sfx(1, 1)
def bossRoar(i): return cut(verb(mix((0, growl(1.8, 75, 55, 26, (500, 1000, 2300), .9), 1), (0, growl(1.8, 112, 80, 31, (700, 1500, 3000), .7), .5), (0, lp(N(1.8), 150) * swell(1.8, .2, 1) * 5, .8)), 'l', .35), 3, 1)
@sfx(1, 1)
def bossDie(i): return cut(verb(mix((0, growl(2.2, 110, 35, 22, (550, 1100, 2300), .8)), (1.3, slam(0), 1.2), (1.3, thump(70, 25, 1.5, 3), 1)), 'l', .35), 3.6, 1)
@sfx(2, .8)
def orcRoar(i):
    x = voice('roar', i, .72, 3); x = x + lp(x, 250) * 1.5
    return cut(verb(mix((0, x), (0, growl(len(x) / SR, 90, 80, 30), .25)), 'm', .25), 1.6, .4)
@sfx(3, .6)
def grunt(i): return cut(voice('grunt', i, .75, 2), .45, .1)
@sfx(3, .7)
def hurt(i): return sat(mix((0, thump(120 * v(), 50, .25, 16)), (0, lp(N(.2), 1200) * env(.2, .001, 25), 1), (0, metal(300 * v(), .2, 25), .2)), 2)
@sfx(1, .9)
def death(i): return verb(mix((0, cut(voice('hdie', 2, .68, 2.5), 1.2, .4)), (.5, thump(90, 35, .5, 8), 1), (.5, chain(0), .3)), 'm', .25)

# ---- crowd
def crowdbed(d, n, pat, rates=(.85, 1.25), shape=None, seed=0):
    r = np.random.default_rng(seed); fs = files(pat); src = [load(f) for f in fs]; out = np.zeros(int(SR * (d + 3)))
    for _ in range(n):
        x = src[r.integers(len(src))]; k = r.uniform(*rates); y = np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
        y = y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * r.uniform(.3, 1)
        o = int(r.uniform(0, d) * SR) if shape is None else int(abs(r.normal(shape, d * .18)) * SR)
        m = min(len(y), len(out) - o); out[o:o + m] += fade(y[:m], .02, .1)
    return out
@sfx(1, .9)
def crowd(i):
    d = 3.6; x = crowdbed(2.6, 260, 'shout', shape=.5, seed=1)[:int(SR * d)]
    x = bp(x, 250, 4500) / 10 + bp(N(d), 400, 3000) * swell(d, .2, 1) * .25
    claps = crackle(d, 500, 800, 5000) * swell(d, .3, 1) * .25
    return cut(verb((x * np.minimum(1, swell(d, .25, .7) * 1.5)) + claps, 'l', .4), 4.2, 1.2)
@sfx(1, .7)
def cheer(i):
    d = 2.0; x = crowdbed(1.2, 110, 'shout', shape=.25, seed=2)[:int(SR * d)]
    return cut(verb(bp(x, 250, 4500) / 8 * np.minimum(1, swell(d, .2, .7) * 1.5), 'm', .4), 2.6, .8)

# ---- interface & stingers
@sfx(1, .4)
def click(i): return mix((0, modes([900, 1430, 2300], .08, 60)), (0, thump(200, 120, .06, 50), .6))
@sfx(1, .5)
def open_(i): return mix((0, whoosh(.2, 500, 1500, .4), .5), (.05, modes([220, 480, 760], .2, 25), .6), (.05, metal(1200, .2, 25), .15))
@sfx(1, .35)
def select(i): return mix((0, modes([660, 990], .12, 35)), (0, crack(.02, 2000, 6000), .3))
@sfx(1, .5)
def refuse(i): return mix((0, lp(saw(110, .09), 900) * env(.09, .003, 20)), (.1, lp(saw(104, .12), 900) * env(.12, .003, 20)))
@sfx(1, .4)
def tick(i): return modes([1320, 1980], .2, 25)
@sfx(1, .7)
def perfect(i): return verb(mix((0, chime([86, 93], .05, .8, 6)), (0, whoosh(.4, 3000, 600, .2), .6)), 'm', .3)[:SR]
@sfx(1, .8)
def interrupt(i): return cut(verb(mix((0, metal(620, .7, 7)), (0, thump(160, 50, .3, 12), 1), (0, crackle(.3, 500, 2500, 10000) * env(.3, .001, 12), .8), (0, sine(sweep(1200, 150, .25), .25) * env(.25, .002, 10), .4)), 's', .25), .9, .3)
@sfx(1, .6)
def warn(i): return mix((0, lp(saw(146.8, .5) + saw(155.6, .5), 1200) * env(.5, .02, 6)), (0, thump(90, 60, .4, 8), .8))
@sfx(1, .6)
def kickWarn(i): return verb(mix((0, modes([880, 1760, 2640], .4, 10)), (.12, modes([1175, 2350, 3520], .5, 9))), 's', .2)[:int(SR * .8)]
@sfx(1, .8)
def gong(i): return cut(verb(mix((0, modes([110, 164, 221, 287, 349, 433, 587], 2.5, 1.8)), (0, thump(90, 50, .5, 8), .6), (0, lp(N(.3), 2000) * env(.3, .01, 10), .3)), 'm', .3), 2.6, .8)
@sfx(1, .7)
def coin(i): return mix(*[(j * .06 + R.uniform(0, .03), modes([f := R.uniform(2500, 3600), f * 1.51, f * 2.27], .3, 18), R.uniform(.5, 1)) for j in range(6)])
@sfx(1, .7)
def anvil(i): return verb(mix(*[(j * .22, mix((0, metal(1250, .7, 8)), (0, crack(.03, 2000, 9000), .8), (0, thump(200, 100, .1, 30), .5)), 1 - j * .25) for j in range(2)]), 's', .25)[:int(SR * 1.2)]
@sfx(1, .6)
def boon(i): return cut(verb(mix((0, chime([69, 74, 78, 81], .05, .9, 5)), (0, thump(120, 60, .3, 10), .5)), 'm', .3), 1.4, .4)
@sfx(1, .7)
def revive(i): return cut(verb(mix((0, chime([62, 69, 74, 78, 81, 86, 90], .06, 1.2, 4)), (0, whoosh(1.2, 300, 4000, .5), .5)), 'm', .35), 2, .6)
@sfx(1, .8)
def heartbeat(i): return mix((0, thump(70, 40, .2, 18)), (.22, thump(65, 38, .25, 16), .8))
@sfx(1, .8)
def gate(i):
    d = 1.6; t = T(d); rat = mix(*[(j * .09, mix((0, metal(R.uniform(200, 320), .15, 30)), (0, crack(.03, 500, 3000), .5)), R.uniform(.6, 1)) for j in range(14)])
    grind = lp(N(d), 300) * 3 * swell(d, .3, 1) + bp(saw(40 + 5 * np.sin(t * 7), d), 200, 900) * swell(d, .5, 1) * .5
    return cut(verb(mix((0, rat, .6), (0, grind, 1), (0, chain(0), .4), (.6, chain(1), .4), (1.3, thump(90, 40, .5, 8), 1), (1.3, metal(180, .6, 8), .5)), 'm', .3), 2.4, .6)
def stinger(name, d, f=1.0):
    x = load(f'{MD}/st_{name}.wav'); i = np.argmax(np.abs(x) > .003); return cut(x[max(0, i - 50):], d, f)
@sfx(1, .9)
def horn(i): x = norm(stinger('horn', 3.4)); return cut(verb(sat(x + lp(x, 400), 1.8), 'l', .4), 3.8, 1.2)
@sfx(1, .8)
def clear(i): return stinger('clear', 3.4)
@sfx(1, .9)
def victory(i): return stinger('victory', 7.5, 2)
@sfx(1, .9)
def defeat(i): return stinger('defeat', 7, 2)
@sfx(1, .7)
def levelup(i): return stinger('levelup', 3)

def ambience():
    """Seamless murmur of the stands."""
    d, x = 12.0, 2.0
    bed = crowdbed(d + x, 420, 'chat', (.8, 1.2), seed=5)[int(SR * 1.5):int(SR * (d + x + 1.5))]
    if len(bed) < SR * (d + x): bed = np.pad(bed, (0, int(SR * (d + x)) - len(bed)))
    bed = bp(bed, 200, 2200); bed /= np.sqrt(np.mean(bed ** 2))
    air = bp(N(d + x), 150, 900); air /= np.sqrt(np.mean(air ** 2))
    y = verb(bed + air * .5, 'l', .6)[:len(bed)]
    n, m = int(SR * d), int(SR * x); w = np.linspace(0, 1, m)
    y[:m] = y[:m] * np.sqrt(w) + y[n:n + m] * np.sqrt(1 - w)
    return y[:n]

if __name__ == '__main__':
    gap = np.zeros(int(SR * .12)); out = [gap]; pos = len(gap); idx = {}
    for name, (fn, n, g) in S.items():
        key = name.rstrip('_'); idx[key] = {'g': g, 'c': []}
        for i in range(n):
            R = np.random.default_rng(sum(map(ord, key)) * 7 + i)
            x = np.asarray(fn(i), float); x = hp(x, 28)
            assert np.isfinite(x).all(), key
            # trim trailing near-silence
            a = np.abs(x); live = np.where(a > a.max() * .004)[0]; x = x[:live[-1] + 1]
            x = fade(norm(x, .89), .001, min(.05, len(x) / SR / 4))
            # even out loudness between dense and spiky sounds
            rms = np.sqrt(np.mean(x[:int(SR * .5)] ** 2)); idx[key]['g'] = round(float(g * min(1.6, max(.45, .16 / rms))), 3)
            idx[key]['c'].append([round(pos / SR, 4), round(len(x) / SR, 4)])
            out += [x, gap]; pos += len(x) + len(gap)
            sf.write(f'{WORK}/{key}{i}.wav', x, SR)
    amb = norm(ambience(), .7); sf.write(f'{WORK}/amb.wav', amb, SR)
    pad = int(SR * .25); a2 = np.concatenate([amb[-pad:], amb, amb[:pad]])
    idx['_amb'] = [round((pos + pad) / SR, 4), round(len(amb) / SR, 4)]
    out += [a2, gap]
    sf.write(f'{WORK}/all.wav', np.concatenate(out), SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/all.wav', '-c:a', 'libmp3lame', '-b:a', '56k', '-ac', '1', f'{OUT}/sfx.mp3'], check=True)
    loops = json.load(open(f'{MD}/loops.json'))
    with open(INDEX, 'w') as f:
        f.write('// Generated by tests/orc-gladiators/audio/sfx.py. Clips in assets/sfx.mp3: gain and [startSec, lengthSec] variants.\n')
        f.write('export const SFX = {\n' + ''.join(f'  {k}: {json.dumps(v_)},\n' for k, v_ in idx.items()) + '};\n')
        f.write('// Loop lengths of assets/<song>.mp3; each file carries 0.5 s of padding on both sides.\n')
        f.write(f'export const SONGS = {json.dumps(loops)};\n')
    print(len(idx), 'sounds', round(pos / SR, 1), 's')
