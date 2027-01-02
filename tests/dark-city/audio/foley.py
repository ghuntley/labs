"""Cutting and shaping helpers over the CC0 recordings pinned in recordings.json."""
import os, json, functools, glob
import numpy as np
from dsp import *
from scipy.ndimage import uniform_filter1d

REC = json.load(open(os.path.join(HERE, 'recordings.json')))


@functools.lru_cache(64)
def _rec(key):
    i = REC[key]['src'].split('/')[1].split('_')[0]
    x = load(f'{WORK}/rec/{i}.mp3', 1, 0, 60)
    return hp(x, 25)


def rec(key, t=0, d=0):
    x = _rec(key)
    return x[int(t * SR):int((t + d) * SR)] if d else x[int(t * SR):]


@functools.lru_cache(128)
def lib(pattern):
    """A mono sample from the instrument libraries."""
    fs = sorted(glob.glob(f'{WORK}/lib/{pattern}'))
    if not fs: raise FileNotFoundError(pattern)
    return trim(load(fs[0], 1, 0, 20), -50, -60)


def lvl(x, target=-20):
    """Scale so the loudest 200 ms sits at `target` dB."""
    return f32(x * db(target - short_loud(x)))


def cut(key, d=None, t=0, fo=None, fi=.002, thr=-40):
    x = trim(rec(key, t), thr, -55)
    if d: x = x[:N(d)]
    return fade(x, fi, fo if fo is not None else min(.3, len(x) / SR * .3))


@functools.lru_cache(256)
def events(key, n=4, d=.4, gap=.3, thr=-20, t=0, span=0, pre=.01, fo=None):
    """The n cleanest, most typical hits in a recording."""
    x = rec(key, t, span); e = follow(x, .01); hop = N(.005); E = todb(e[::hop] / (e.max() + 1e-9))
    cands = []; g = int(gap / .005); i = 1; W = int(d / .005)
    order = np.argsort(-E)
    taken = np.zeros(len(E), bool)
    for i in order:
        if E[i] < thr or len(cands) > 40: break
        if taken[i]: continue
        taken[max(0, i - g):i + g] = True
        a = i
        while a > 0 and i - a < 30 and E[a] > E[i] - 22: a -= 1
        before = E[max(0, a - 12):a].max() if a > 0 else -90
        s0 = max(0, a * hop - N(pre))
        if s0 + N(d) > len(x): continue
        cands.append((E[i] - .5 * max(0, before - (E[i] - 25)) - .3 * abs(E[i] + 4), s0))
    cands.sort(reverse=True)
    if not cands: cands = [(0, 0)]
    out = [fade(x[s:s + N(d)], .002, fo if fo is not None else d * .4) for _, s in cands[:n]]
    return [out[j % len(out)] for j in range(n)]


def loudest(key, d, t=0, span=0):
    """The window of length d holding the most energy."""
    x = rec(key, t, span)
    if len(x) <= N(d): return x
    e = uniform_filter1d(np.square(x.astype(np.float64))[::64], max(1, N(d) // 64))
    c = int(e.argmax()) * 64; s0 = int(np.clip(c - N(d) // 2, 0, len(x) - N(d)))
    return x[s0:s0 + N(d)]


def steady(key, d, t=0, span=0):
    """The most even stretch of a recording, for beds."""
    x = rec(key, t, span); need = N(d)
    if len(x) <= need: return x
    hop = N(.1); e = todb(np.sqrt(uniform_filter1d(np.square(x.astype(np.float64)), hop)[::hop] + 1e-10))
    w = int(d * 10); best, bi = 1e9, 0; med = np.median(e)
    for i in range(2, max(3, len(e) - w - 1), 3):
        seg = e[i:i + w]; c = seg.std() + .5 * (seg.max() - np.median(seg)) * .3 + abs(np.median(seg) - med) * .3
        if c < best: best, bi = c, i
    s0 = min(bi * hop, len(x) - need)
    return x[s0:s0 + need]


def bed(key, d, xf=1.5, t=0, span=0, rate=1.0):
    src = steady(key, (d + xf) * rate + .05, t, span)
    if rate != 1: src = varispeed(src, rate)
    if len(src) < N(d + xf):
        src = np.concatenate([src, src[::-1], src]) if len(src) < N(d + xf) / 2 else np.concatenate([src, src])
    return xloop(src, d, xf)


def peakat(key, d, before=.05, t=0, span=0, fo=None):
    """A window around the single loudest moment."""
    x = rec(key, t, span); e = follow(x, .02); c = int(e.argmax())
    a = c
    top = e[c]
    while a > 0 and c - a < N(before) and e[a] > top * .05: a -= 1
    a = max(0, a - N(.005))
    return fade(x[a:a + N(d)], .002, fo if fo is not None else d * .35)


def lufs(x, target):
    y = x if len(x) > SR else np.tile(x, int(SR * 2 / len(x)) + 1)
    return f32(x * db(target - loud(y)))


def slow(x, semis): return shift(x, semis)
def rev(x): return f32(x[::-1])
def seg(x, t, d): return x[int(t * SR):int((t + d) * SR)]


def verbm(x, sec=1.5, wet=.3, damp=.5, pre=.01):
    return mono(verb(x, sec, wet, damp, pre))


def loopverb(x, sec=2, wet=.3, damp=.5):
    return f32(x + fold(mono(conv(x, ir(sec, damp, .02, 3))), len(x)) * wet)


def lfo(n, cycles, ph=0.0):
    """Sine with a whole number of cycles over n samples, for loops."""
    return f32(np.sin(2 * np.pi * (cycles * np.arange(n) / n + ph)))


def wander(n, k, r):
    """Smooth random curve in -1..1 that loops over n samples."""
    S = np.zeros(n // 2 + 1, complex); k = max(1, int(k))
    S[1:k + 1] = (r.standard_normal(k) + 1j * r.standard_normal(k)) / np.arange(1, k + 1) ** .7
    y = np.fft.irfft(S, n); return f32(y / (np.abs(y).max() + 1e-9))


def lnoise(n, r, lo=20, hi=20000, tilt=0.0):
    """Perfectly looping coloured noise. tilt in dB per octave."""
    f = np.fft.rfftfreq(n, 1 / SR); S = (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f)))
    g = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4) * (np.maximum(f, 20) / 500) ** (tilt / 6.02)
    y = np.fft.irfft(S * g, n); return f32(y / (y.std() + 1e-9) * .25)


def ltone(n, f, ph=0.0):
    """Sine snapped to loop exactly."""
    c = max(1, round(f * n / SR)); return f32(np.sin(2 * np.pi * (c * np.arange(n) / n + ph)))


def grains(x, d, r, size=.08, dens=30, spread=(0, 1), pitch=(1, 1), jit=.5):
    n = N(d); o = np.zeros(n + N(size * 2), np.float32); g = N(size); w = f32(np.hanning(g))
    for _ in range(int(d * dens)):
        p = r.uniform(*pitch); m = int(g * p) + 4
        s0 = int(r.uniform(*spread) * max(1, len(x) - m)); s0 = min(s0, max(0, len(x) - m))
        c = fit(varispeed(x[s0:s0 + m], p), g) * w
        put(o, c, r.uniform(0, d), r.uniform(1 - jit, 1))
    return o[:n]


def scatter(n, r, count, make, t0=0, t1=None, shape=1.0, wrap=False):
    o = np.zeros(n, np.float32); t1 = n / SR if t1 is None else t1
    for _ in range(count):
        u = r.random() ** shape; put(o, make(r, u), t0 + u * (t1 - t0), 1, wrap)
    return o
