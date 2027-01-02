"""Building blocks for the designed sounds: weight, grinding, straining metal, gears and tuning."""
import numpy as np
from dsp import *
from foley import *
import synth, orchestra as O

D1, D2, A2, D3 = 36.71, 73.42, 110.0, 146.83


def sub(d, f0=70, f1=32, tau=.5, r=None):
    """Falling sub hit with enough harmonics to read on a phone."""
    y = thump(f0, f1, d, tau, tau * .5)
    return f32(sat(y * 1.2, 2.2) * .8 + lp(sat(y, 5), 400) * .25)


def rumble(d, r, lo=25, hi=160, move=3):
    n = N(d); y = lnoise(n, r, lo, hi, -3)
    y = y * (1 + .5 * wander(n, d * move, r))
    grit = lnoise(n, r, 120, 700, -4) * (.6 + .4 * wander(n, d * 9, r))
    return f32(y + grit * .35 + sat(y * 2, 3) * .15)


def crumble(d, r, dens=60, lo=300, hi=4000, shape=None):
    """Granular debris."""
    n = N(d); exc = np.zeros(n, np.float32); k = int(d * dens)
    pos = r.integers(0, n, k); exc[pos] = r.uniform(.1, 1, k) ** 2 * r.choice([-1, 1], k)
    out = np.zeros(n, np.float32)
    for i in range(5):
        f = lo * (hi / lo) ** (i / 4); e = np.roll(exc, i * 977)
        out += bp(e, f * .7, f * 1.4) * 3
    out = signal_smooth(out)
    return f32(out if shape is None else out * shape)


def signal_smooth(x):
    k = np.exp(-np.arange(N(.012)) / N(.003)); return f32(np.convolve(x, k / 3)[:len(x)])


def friction(d, r, f=90, rough=1.0, body=((110, .25), (173, .2), (262, .18), (391, .12), (587, .1), (911, .06)), bend=(1, 1), rate=None):
    """Stick-slip: an irregular pulse train ringing a resonant body. Groaning steel, creaking timber."""
    n = N(d); u = np.linspace(0, 1, n)
    fr = f * (bend[0] + (bend[1] - bend[0]) * u) * (1 + .25 * rough * wander(n, d * 4, r)) * (1 + .06 * rough * wander(n, d * 30, r))
    ph = np.cumsum(fr) / SR; idx = np.where(np.diff(np.floor(ph)) > 0)[0]
    exc = np.zeros(n, np.float32); exc[idx] = r.uniform(.4, 1, len(idx))
    exc += noise_n(n, r) * .02
    y = modal(exc, [(bf * r.uniform(.97, 1.03), dc, 1 / (1 + i * .4)) for i, (bf, dc) in enumerate(body)])
    return f32(y / (pk(y)))


def clank(r, f=180, d=1.2, tau=.3, hard=1.0):
    """Struck iron."""
    n = N(d); exc = np.zeros(n, np.float32); b = burst(.03, r, .004, 100, 3000 + 5000 * hard); exc[:len(b)] = b
    ratios = [1, 1.52, 2.31, 2.76, 3.42, 4.13, 5.4, 6.8]
    y = modal(exc, [(f * q * r.uniform(.97, 1.03), tau / (1 + i * .35), 1 / (1 + i * .5)) for i, q in enumerate(ratios)])
    return fade(f32(norm(y) + fit(thump(f, f * .5, .3, .06), n) * .5), .0005, d * .3)


def realclank(i, semis=-12, d=1.5):
    x = lib(f'vsco/Miscellania Raw/Misc 1/metal_hit{i}.wav'); return fade(norm(slow(x, semis))[:N(d)], .001, d * .4)


def gear(d, r, rate=6, f=140, heavy=1.0):
    """Teeth of a great wheel engaging, one clack each."""
    n = N(d); o = np.zeros(n + N(1), np.float32); k = int(round(d * rate))
    teeth = [clank(r, f * r.uniform(.9, 1.1), .5, .07) for _ in range(4)]
    for i in range(k): put(o, teeth[i % 4], i / rate + r.uniform(0, .004), r.uniform(.6, 1) * (1.3 if i % 4 == 0 else 1))
    return o


def chord(freqs, d, r, shape='saw', det=6, voices=3, glide=None, vib=0):
    n = N(d); o = np.zeros(n, np.float32); g = np.ones(n) if glide is None else glide
    for f in freqs:
        for v in range(voices):
            c = 2 ** ((v - (voices - 1) / 2) * det / 1200 + r.uniform(-2, 2) / 1200)
            fr = f * c * g
            if vib: fr = fr * (1 + vib * np.sin(2 * np.pi * r.uniform(4, 6) * np.arange(n) / SR + r.uniform(0, 6)))
            o += osc(fr, shape=shape, ph=r.random())
    return o / (len(freqs) * voices)


def bowed(notes, d, r, inst='vc', v=.6, **kw):
    I = O.inst(inst); return mix(*[mono(I.note(m, d, v, r, **kw)[0]) for m in notes])


def pluck(inst, m, r, v=.6, d=2.0):
    return mono(O.inst(inst).note(m, d, v, r, hold=True)[0])


def pressure(d, r, up=True, base=D2, amt=1.0):
    """The sound of tuning: a stack of harmonics that opens upward, beating slowly, with air drawn through it."""
    n = N(d); u = np.linspace(0, 1, n); k = u if up else 1 - u
    o = np.zeros(n)
    t = np.arange(n) / SR
    for h in range(1, 13):
        on = np.clip((k * 12 * amt + 2 - h) / 3, 0, 1)
        f = base * h * (1 + .012 * k * (h % 3 - 1) * .3)
        trem = 1 + .35 * np.sin(2 * np.pi * (1.5 + h * .7) * t + h)
        o += np.sin(2 * np.pi * np.cumsum(f * (1 + .004 * np.sin(2 * np.pi * .7 * t + h))) / SR) * on * trem / h ** .8
        o += np.sin(2 * np.pi * np.cumsum(f * 1.006) / SR) * on * .5 / h ** .8
    air = sweep(noise_n(n, r, 'pink'), 200 * 20 ** k, 'band', 2.5)
    return f32(o * .5 + air * (.3 + .7 * k) * .8)


def shimmer(d, r, notes=(86, 93, 98, 100, 105), dens=14):
    n = N(d); o = np.zeros(n + N(1.5), np.float32)
    for _ in range(int(d * dens)):
        f = float(hz(r.choice(notes))); m = N(r.uniform(.3, 1.2)); t = np.arange(m) / SR
        put(o, f32(np.sin(2 * np.pi * f * t) * np.sin(np.pi * t / t[-1]) ** 2), r.uniform(0, d), r.uniform(.2, 1))
    return o[:n] * .2


def warp(x, r, depth=.01, rate=6):
    """Liquid pitch wobble."""
    n = len(x); return fit(varispeed(x, 1 + depth * wander(n, max(2, n / SR * rate), r) + depth * .5 * np.sin(2 * np.pi * rate * .7 * np.arange(n) / SR)), n)


def whoosh(d, r, f0=300, f1=2500, f2=200, peak_=.4, q=1.2):
    n = N(d); fc = curve(n, [(0, f0), (peak_, f1), (1, f2)], True)
    return f32(sweep(noise_n(n, r, 'pink'), fc, 'band', q) * curve(n, [(0, 0), (peak_, 1), (1, 0)]) ** 1.5)


def suck(x, d):
    """Reversed swell of x ending where x would begin."""
    y = rev(verbm(x, max(1, d * 1.2), 1.0)[len(x) // 2:]) if len(x) > 10 else x
    y = y[-N(d):]; return fade(f32(y), d * .5, .01)


def arcz(d, r, dens=40):
    n = N(d); t = np.arange(n) / SR
    gate = (wander(n, d * dens * .5, r) > .1).astype(np.float32); gate = f32(np.convolve(gate, np.ones(200) / 200, 'same'))
    buzz = osc(100 * (1 + .02 * wander(n, 20, r)), shape='saw') * .5 + hp(noise_n(n, r), 2000) * 1.5
    crack = np.zeros(n, np.float32); crack[r.integers(0, n, int(d * dens * 3))] = r.uniform(-1, 1, int(d * dens * 3))
    return f32(hp(buzz, 300) * gate * .6 + hp(crack, 1500) * 2)
