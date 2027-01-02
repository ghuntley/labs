"""Builds every sound effect and ambience bed in js/core/cues.js.

  python fetch.py get /tmp/au        fetch the CC0 recordings pinned in sources.json
  python effects.py [name ...]       cut, layer and synthesise into assets/sfx/, then python manifest.py

An effect with several variants keeps them end to end in one file; tracks.json lists where each starts.
Ambience beds are seamless loops in assets/sfx/amb-<name>.mp3, padded by half a second each side.
"""
import json, os, sys
import numpy as np
from dsp import *
import band

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/trainspotting'))
OUT = f'{GAME}/assets/sfx'
WORK = os.environ.get('SFXWORK', '/tmp/au')
BOOK = f'{HERE}/tracks.json'

# ------------------------------------------------------------------ recorded effects
# name: (level dB, longest seconds, [cuts], options)
# A cut is an id, (id, start), (id, start, length) or (id, 'n', k) for the k-th separate hit in the recording.
# Options: mode 'one' (first event), 'whole' (all of it), 'peak' (around the loudest moment); hp, lp, fade, pitch, verb, add.
def hits(i, *ks): return [(i, 'n', k) for k in ks]


REC = {
    'step': (-27, 0.32, hits(459970, 0, 1, 2, 3, 4), dict(hp=70)),
    'stepsoft': (-29, 0.3, hits(234855, 0, 1, 2, 3), dict(hp=80)),
    'stephard': (-27, 0.3, hits(712084, 0, 1, 2, 3), dict(hp=80)),
    'stepout': (-27, 0.3, hits(459964, 0, 1, 2, 3, 4), dict(hp=80)),
    'stepgrass': (-28, 0.38, hits(331167, 0, 1, 2, 3), dict(hp=100)),
    'stepsneak': (-33, 0.3, hits(234855, 4, 5, 6), dict(hp=100, lp=2500)),
    'stepwet': (-26, 0.45, hits(531566, 0, 1, 2, 3), dict(hp=100)),
    'land': (-21, 0.6, [540272, 478049, 364690], {}),
    'skid': (-23, 0.6, [828864, 149302], dict(hp=150, lp=7000, mode='peak', att=0.02, fade=0.2)),
    'bump': (-20, 0.8, [413289, 413291, 344402], {}),
    'whoosh': (-23, 0.6, [59988, 683101, 423798], dict(mode='peak', hp=120)),
    'punch': (-17, 0.5, [439747, 210897, 348244], {}),
    'slap': (-18, 0.45, [567605, 368298, 522596], {}),
    'thud': (-18, 0.7, [342535, 653370, 434783], {}),
    'fall': (-18, 1.4, [417994, 346695, 504617], dict(mode='whole')),
    'grab': (-24, 0.5, [609569, 789038, 667271], dict(mode='peak', hp=120, att=0.02)),
    'whistle': (-22, 1.1, [538422, 218318], dict(mode='whole', hp=800)),
    'kick': (-19, 0.45, [261267, 446639, 418552], {}),
    'bounce': (-23, 0.35, hits(378355, 0, 1, 2), {}),
    'net': (-22, 1.0, [813410], dict(mode='whole', hp=150, lp=7000)),
    'post': (-19, 1.1, [57918, 336000], dict(mode='whole')),
    'cheer': (-20, 3.2, [400590, 32260, 353923], dict(mode='peak', fade=0.8, hp=120)),
    'groan': (-21, 2.0, [124996, 619007], dict(mode='peak', fade=0.5, hp=120)),
    'cue': (-21, 0.3, hits(886454, 0, 1, 2), dict(hp=100)),
    'clack': (-21, 0.25, [539854, *hits(443067, 0, 1)], dict(hp=200)),
    'pot': (-20, 0.9, [441857, *hits(365525, 0)], dict(mode='whole')),
    'rip': (-21, 0.9, [507756, 221680], dict(mode='whole', hp=150)),
    'glass': (-18, 1.6, [233605, 861043, 212698], dict(mode='whole', hp=150, fade=0.4)),
    'smash': (-16, 2.0, [221528, 448004, 118198], dict(mode='whole', hp=80, fade=0.5)),
    'clink': (-23, 0.8, [104815, 433721, 119133], dict(hp=300, lp=10000)),
    'pour': (-24, 2.2, [428334, 123003], dict(mode='peak', att=0.15, fade=0.5, hp=150)),
    'gulp': (-22, 0.8, [368711, 445970, 534336], dict(mode='whole')),
    'splash': (-20, 1.6, [524512, 532888, 390005], dict(mode='whole', fade=0.4)),
    'bubbles': (-24, 1.6, [(539823, 0.3), (539823, 2.2), (533147, 0.5)], dict(mode='whole', fade=0.4)),
    'flush': (-21, 5.0, [365540], dict(mode='whole', fade=1.5)),
    'chain': (-22, 1.0, [370877, 26764], dict(mode='peak', hp=200, lp=9000, fade=0.2)),
    'drip': (-25, 0.5, [51754, 466559, 643661], dict(hp=200)),
    'door': (-21, 1.6, [125958, 395655], dict(mode='whole', fade=0.2)),
    'slam': (-17, 1.4, [571797, 724123], dict(mode='whole', fade=0.4)),
    'knock': (-19, 1.4, [268500, 621234, 629987], dict(mode='whole')),
    'lock': (-22, 1.1, [187352, 494129], dict(mode='whole', hp=150)),
    'bolt': (-20, 1.4, [734641, 397314], dict(mode='whole')),
    'buzzer': (-22, 1.3, [150441], dict(mode='whole', fade=0.08, hp=150)),
    'creak': (-23, 1.1, [506665, 164523, 248258], dict(mode='whole', hp=100)),
    'zip': (-23, 1.1, [581281, 536238], dict(mode='whole', hp=200)),
    'keys': (-24, 1.0, [390324, 68139], dict(mode='whole', hp=500, lp=10000, fade=0.2)),
    'drawer': (-22, 1.1, [426769, 245782, 271659], dict(mode='whole')),
    'paper': (-25, 1.0, [353125, 566189, (181774, 0.5)], dict(mode='whole', hp=250)),
    'page': (-25, 0.8, [442857, 749880, 119128], dict(mode='whole', hp=250)),
    'switch': (-24, 0.3, [440499, 348224, 788643], dict(hp=150)),
    'phone': (-21, 2.4, [332073, 245445], dict(mode='whole', fade=0.3, hp=300)),
    'ring': (-23, 1.8, [828203], dict(mode='whole', fade=0.1, hp=300)),
    'dial': (-23, 2.2, [610190], dict(mode='peak', fade=0.2, hp=200)),
    'hangup': (-22, 0.7, hits(218083, 0), dict(mode='whole', hp=120)),
    'shutter': (-22, 0.5, [175516, 520684], dict(mode='whole', hp=200)),
    'breath': (-24, 1.8, [163383, 554907], dict(mode='peak', att=0.1, fade=0.4, hp=120)),
    'gasp': (-22, 0.8, [344407, 271245, 344415], dict(mode='whole', hp=120)),
    'snore': (-23, 2.6, [466792, 180148], dict(mode='peak', fade=0.5, hp=80)),
    'cough': (-21, 1.3, [743360, 272029, 537150], dict(mode='whole', hp=100)),
    'laugh': (-22, 2.6, [324894, 242244], dict(mode='peak', fade=0.7, hp=120)),
    'applause': (-21, 3.4, [462362, 455580], dict(mode='peak', fade=1.0, hp=150)),
    'murmur': (-25, 2.8, [(376456, 30.0), (267496, 20.0)], dict(mode='whole', fade=0.9, att=0.4, hp=120)),
    'horn': (-20, 1.0, [170243, 571348], dict(mode='whole', hp=150)),
    'brakes': (-20, 1.8, [104026], dict(mode='whole', fade=0.3, hp=300)),
    'engine': (-21, 2.8, [138099, 401558], dict(mode='whole', fade=0.6)),
    'siren': (-22, 4.0, [(521779, 1.0)], dict(mode='whole', att=0.8, fade=1.2, hp=250, lp=5000)),
    'alarm': (-22, 3.0, [(678345, 1.0)], dict(mode='whole', fade=0.4, hp=300)),
    'trainpass': (-19, 6.0, [530296], dict(mode='peak', att=1.5, fade=2.0)),
    'traindoor': (-20, 2.2, [439499], dict(mode='peak', att=0.05, fade=0.3)),
    'bus': (-21, 4.5, [264309], dict(mode='peak', att=1.2, fade=1.5)),
    'click': (-25, 0.2, [476017, 421582], dict(hp=200)),
    'pellet': (-19, 0.6, [540127, 466310], dict(hp=100)),
    'bark': (-20, 1.0, [277058, *hits(425904, 0)], dict(mode='whole', hp=150)),
    'meow': (-23, 1.0, [448084, 362953], dict(mode='whole', hp=300)),
    'weights': (-20, 1.2, [418551, 655899], dict(mode='whole', fade=0.3)),
    'vcr': (-22, 2.4, [698643], dict(mode='whole', fade=0.3, hp=100)),
    'static': (-25, 0.9, [(35291, 1.0), (35291, 3.0)], dict(mode='whole', fade=0.15, hp=200, lp=7000)),
    'chips': (-23, 1.4, [144173, 118808], dict(mode='peak', hp=300, att=0.03, fade=0.2)),
    'crunch': (-21, 0.5, [348112, 528962, 816237], dict(mode='whole', hp=100)),
    'squelch': (-22, 0.8, [589613, 560953], dict(mode='whole', hp=100)),
    'rattle': (-21, 1.1, [235473, 330829], dict(mode='peak', att=0.02, fade=0.15, hp=100)),
    'cards': (-25, 0.4, [19244, 559531, 571577], dict(mode='whole', hp=200)),
    'shuffle': (-24, 1.6, [19245, 423767], dict(mode='whole', hp=200)),
    'till': (-21, 2.0, [209578], dict(mode='whole', fade=0.4, hp=100)),
    'stamp': (-21, 0.5, [362624, 362622, 362623], {}),
    'coin': (-24, 0.8, [97373, 630018, 350875], dict(mode='whole', hp=400, fade=0.2)),
    'cash': (-24, 1.0, [(18623, 0.5), (18623, 3.0)], dict(mode='whole', hp=300, fade=0.15)),
    'pickup': (-24, 0.4, [563465], dict(mode='whole', hp=120)),
}

# ------------------------------------------------------------------ cutting
_cache = {}
USED = set()


def src(i, ch=1):
    USED.add(i)
    if (i, ch) not in _cache: _cache[(i, ch)] = load(f'{WORK}/src/{i}.mp3', ch, dur=120)
    return _cache[(i, ch)]


def env(x, hop=0.005):
    h = secs(hop); k = len(x) // h
    return np.sqrt((x[:k * h].reshape(k, h) ** 2).mean(1)) + 1e-9


def onsets(x, gap=0.25):
    """Starts of the separate hits in a recording, strongest first."""
    h = secs(0.005); e = env(x); g = int(gap * 200); order = np.argsort(-e); taken = []
    for i in order:
        if e[i] < e[order[0]] * 0.2 or len(taken) > 24: break
        if all(abs(i - t) > g for t in taken): taken.append(int(i))
    out = []
    for i in taken:
        j = i
        while j > 0 and i - j < 16 and e[j - 1] > e[i] * 0.08: j -= 1
        out.append(j * h)
    return out


def cut(c, longest, o):
    c = (c,) if isinstance(c, int) else c
    x = src(c[0]); mode = o.get('mode', 'one'); n = secs(longest); h = secs(0.005)
    x = hp(x, o.get('hp', 45))
    if o.get('lp'): x = lp(x, o['lp'])
    if len(c) == 3 and c[1] == 'n':
        on = onsets(x, max(0.3, longest)); a = max(0, on[c[2] % len(on)] - secs(0.004))
        nxt = min([q for q in on if q > a + h * 4] or [len(x)]); y = x[a:min(a + n, nxt - secs(0.01))]
    else:
        if len(c) > 1: x = x[secs(c[1]):]
        if len(c) > 2: n = secs(c[2])
        e = env(x); top = e.max(); w = max(1, n // h)
        if len(c) > 1 and mode == 'whole': y = x[:n]
        elif mode == 'peak':
            m = int(np.argmax(uniform_filter1d(e ** 2, w))); a = max(0, min(len(x) - n, (m - w // 2) * h)); y = x[a:a + n]
        else:
            j = int(np.argmax(e > top * (0.25 if mode == 'one' else 0.1)))
            if mode == 'whole' and len(x) - j * h > n and e[j:j + w].max() < top * 0.6:  # the main event comes later
                j = int(np.argmax(e > top * 0.5)); k = j
                while k > 0 and j - k < w // 3 and e[max(0, k - 20):k].max() > top * 0.08: k -= 1
                j = k
            i = j
            while i > 0 and j - i < 30 and e[i - 1] > top * 0.03: i -= 1
            a = max(0, i * h - secs(0.006)); y = x[a:a + n]
    e = env(y); live = np.where(e > e.max() * (0.012 if mode == 'one' else 0.004))[0]
    y = y[:min(len(y), (live[-1] + 6) * h)] if len(live) else y
    if o.get('pitch'): y = shift(y, o['pitch'])
    return fade(y, o.get('att', 0.002), min(o.get('fade', 0.08), len(y) / SR * 0.5))


def loud(x):
    """Loudness of the busiest tenth of a second."""
    e = env(x, 0.01); w = min(len(e), 10)
    return float(np.sqrt(uniform_filter1d(e ** 2, w).max()) + 1e-9)


def level(x, d):
    x = x * (db(d + 6) / loud(x))
    return limit(x, 0.95) if np.abs(x).max() > 0.95 else x.astype(F32)


def mix(*parts):
    """mix((audio, at seconds, gain), ...)"""
    n = max(secs(t) + len(a) for a, t, *_ in parts); out = np.zeros(n, F32)
    for a, t, *g in parts: place(out, mono(a), secs(t), g[0] if g else 1.0)
    return out


def tail(x, floor=0.003, most=None):
    e = env(x, 0.01); live = np.where(e > e.max() * floor)[0]
    n = min(len(x), (live[-1] + 3) * secs(0.01)) if len(live) else len(x)
    if most: n = min(n, secs(most))
    return fade(x[:n], 0, min(0.25, n / SR * 0.3))


def room(x, sec=1.0, wet=0.25, damp=5000):
    x = tail(x); w = mono(reverb(x, sec, damp)); y = np.zeros(len(w), F32); y[:len(x)] = x
    return tail(y + w * wet, 0.004)


def tone(f, d, dec=None, kind='sin', a=0.003):
    n = secs(d); return fade(osc(kind, f, n) * decay(n, dec or d / 4, a), 0.001, min(0.03, d / 3))


def glide(f0, f1, d, kind='sin'): return osc(kind, np.geomspace(f0, f1, secs(d)))


def inst(prog, notes, bpm=120, tail=1.5, bank=0):
    """notes: [(beat, len, pitch, vel)] on a sampled instrument."""
    L = max(b + d for b, d, *_ in notes) * 60 / bpm
    y = mono(band.fluid(notes, prog, bpm, L, bank, tail=tail)); e = env(y); live = np.where(e > e.max() * 0.004)[0]
    return fade(y[:(live[-1] + 4) * secs(0.005)], 0.001, 0.15)


def key(f, d=0.5, dec=0.8, bright=1.2): return tail(band.keys(bright=bright, dec=dec).one(float(f), d, 0.9))
def bell(f, dec=0.8, ratio=3.5, idx=1.5): return tail(band.bell(dec=dec, ratio=ratio, idx=idx).one(float(f), 0.2, 0.9), 0.005)
def plk(f, d=0.15, **k): return band.pluck(**{'cut': 800, 'env': 5000, 'dec': 0.15, 'r': 0.1, **k}).one(float(f), d, 0.9)
def M(m): return float(hz(m))


def nz(d, seed=0): return noise(secs(d), seed)


def swish(d, f0, f1, seed=0, q=1.5):
    n = secs(d); u = np.linspace(0, 1, n)
    return svf(noise(n, seed), f0 * (f1 / f0) ** u, q, 'bp') * np.sin(np.pi * u) ** 2


# ------------------------------------------------------------------ made effects
MADE = {}
def made(d):
    def wrap_(f): MADE[f.__name__.rstrip('_')] = (d, f); return f
    return wrap_


@made(-27)
def ui(): return mix((tone(880, 0.07, 0.018, 'tri'), 0), (tone(1320, 0.06, 0.015), 0.012, 0.5), (hp(nz(0.01), 3000) * decay(secs(0.01), 0.002), 0, 0.3))
@made(-27)
def back(): return mix((tone(660, 0.07, 0.02, 'tri'), 0), (tone(494, 0.09, 0.025, 'tri'), 0.045, 0.9))
@made(-29)
def next_(): return mix((bp(nz(0.06, 3), 1500, 5000) * decay(secs(0.06), 0.012), 0, 0.6), (tone(587, 0.08, 0.02, 'tri'), 0.005, 0.6))
@made(-24)
def deny():
    b = lp(osc('sq', 146, secs(0.09)) + osc('sq', 155, secs(0.09)), 900) * adsr(secs(0.09), 0.07, 0.004, 0.05, 0.8, 0.02)
    return mix((b, 0), (b, 0.12))
@made(-27)
def tick(): return mix((tone(1900, 0.04, 0.007), 0), (tone(3100, 0.03, 0.004), 0, 0.5), (bp(nz(0.02, 2), 2000, 6000) * decay(secs(0.02), 0.003), 0, 0.6))
@made(-30)
def count(): return tone(1250, 0.035, 0.008, 'tri')
@made(-23)
def good(): return room(mix((key(M(74), 0.12, 0.5), 0), (key(M(81), 0.25, 0.7), 0.07), (plk(M(86), 0.08), 0.07, 0.25)), 0.6, 0.15)
@made(-23)
def bad():
    def b(f, d): n = secs(d); return lp(osc('saw', np.geomspace(f, f * 0.94, n)) + osc('sq', f * 1.01, n) * 0.5, 1100) * adsr(n, d * 0.7, 0.005, 0.2, 0.6, 0.08)
    return mix((b(M(55), 0.16), 0), (b(M(51), 0.36), 0.14))
@made(-22)
def perfect(): return room(mix((key(M(74), 0.1), 0), (key(M(78), 0.1), 0.05), (key(M(81), 0.1), 0.1), (key(M(86), 0.3, 1.0), 0.15), (bell(M(93), 0.5), 0.15, 0.35)), 0.9, 0.2)
@made(-21)
def goal(): return room(mix(*[(key(M(m), 0.6, 1.6), i * 0.09, 0.8) for i, m in enumerate((62, 69, 74, 78))], (bell(M(86), 1.0), 0.3, 0.3), (mono(band.pad(cut=2000, a=0.15, r=0.8).one(M(62), 0.6, 0.8)), 0.1, 0.6)), 1.4, 0.25)
@made(-20)
def fail():
    y = inst(57, [(0, 0.45, 55, 0.8), (0.5, 0.45, 54, 0.8), (1.0, 0.45, 53, 0.8), (1.5, 1.6, 52, 0.85)], 150, 1.0)
    return room(mix((y, 0), (norm(inst(58, [(0, 1.6, 40, 0.7)], 150, 0.8)), 0.6, 0.25)), 1.2, 0.2)
@made(-20)
def done():
    ch = [50, 57, 62, 66, 69, 74]
    y = inst(0, [(i * 0.25, 4 - i * 0.25, m, 0.75) for i, m in enumerate(ch)] + [(1.5, 3, 78, 0.6)], 110, 2.0)
    s = inst(48, [(0.5, 3.5, m, 0.6) for m in (62, 66, 69)], 110, 1.5)
    return room(mix((norm(y), 0), (norm(s), 0, 0.35)), 1.8, 0.25)
@made(-20)
def fanfare():
    n = [(0, 0.3, 70, 0.9), (0.33, 0.3, 70, 0.85), (0.66, 0.3, 70, 0.85), (1, 1.0, 74, 1.0), (2, 0.5, 72, 0.9), (2.5, 0.5, 74, 0.9)] + [(3, 2.5, m, 1.0) for m in (58, 62, 65, 70, 77)]
    y = norm(inst(61, n, 160, 1.2)); t = mono(band.fluid([(3, 1, 49, 0.9), (3, 0.5, 36, 1.0)], 0, 160, 1.5, drums=True, tail=1.5))
    return room(mix((y, 0), (norm(t), 0, 0.4)), 1.2, 0.2)
@made(-21)
def buzzerwrong():
    n = secs(0.75); x = sum(osc('saw', f, n) for f in (110, 116.5, 221)) + osc('sq', 55, n)
    return fade(bp(sat(x, 3), 150, 3500) * adsr(n, 0.68, 0.005, 0.1, 1, 0.04))
@made(-22)
def ding(): return room(mix((bell(M(88), 1.2, 2.76, 1.2), 0), (tone(M(88), 1.2, 0.35), 0, 0.4), (bell(M(100), 0.5, 2.0, 0.8), 0, 0.2)), 0.8, 0.15)
@made(-18)
def heartbeat():
    def b(f, g): n = secs(0.25); return sat(osc('sin', f + 50 * np.exp(-np.arange(n) / SR / 0.02)) * decay(n, 0.06, 0.006), 2.0) * g
    return lp(mix((b(52, 1.0), 0), (b(46, 0.75), 0.24)), 400)
@made(-18)
def sting():
    y = norm(inst(48, [(0, 1.2, m, 1.0) for m in (38, 50, 51, 57, 62, 63)], 100, 1.5))
    br = norm(inst(61, [(0, 0.8, m, 1.0) for m in (38, 45, 51)], 100, 1.2))
    return room(mix((y, 0), (br, 0, 0.6), (band.boom(1.2), 0, 0.8)), 2.0, 0.3)
@made(-19)
def freeze():
    """A shutter, a thump and the world stopping."""
    sh = norm(cut(175516, 0.4, dict(mode='whole', hp=200)))
    n = secs(0.5); stop = lp(osc('saw', np.geomspace(420, 40, n)), 1500) * decay(n, 0.15, 0.005)
    return room(mix((sh, 0, 0.9), (band.kick(45, 140, 0.4, 0.4), 0.01, 0.9), (stop, 0.02, 0.35), (hp(nz(0.4, 5), 4000) * decay(secs(0.4), 0.08), 0, 0.25)), 1.0, 0.2)
@made(-24)
def jump():
    c = norm(cut(334219, 0.35, dict(mode='whole', hp=200)))
    return [mix((c, 0), (swish(0.25, 300, 1200, s), 0, 0.8), (norm(cut((459964, 'n', 4 + s), 0.15, {})), 0, 0.5)) for s in (1, 2)]
@made(-21)
def vault():
    c = norm(cut(163164, 0.5, dict(mode='whole', hp=150)))
    return [mix((norm(cut(496187, 0.3, {})), 0, 0.8), (c, 0.03, 0.7), (swish(0.4, 400, 1600, s), 0.05, 0.7), (norm(cut(540272, 0.3, {})), 0.42, 0.9)) for s in (3, 4)]
@made(-19)
def shove():
    c = norm(cut(163164, 0.4, dict(mode='whole', hp=120)))
    return [mix((norm(cut(i, 0.4, {})), 0), (c, 0, 0.5), (band.kick(60, 120, 0.15, 0.1), 0, 0.5)) for i in (496187, 841274)]


# Layers added under some recordings for weight.
def extra(name, y, i):
    y = norm(y)
    pk = max(0, int(np.argmax(env(y))) * secs(0.005) - secs(0.005)) / SR
    if name == 'punch': return mix((y, 0), (band.kick(58, 170, 0.14, 0.2), pk, 0.45))
    if name == 'thud': return mix((y, 0), (band.kick(50, 110, 0.2, 0.0), pk, 0.45))
    if name == 'kick': return mix((y, 0), (band.kick(80, 200, 0.1, 0.1), pk, 0.35))
    if name == 'pickup': return tail(mix((y, 0), (key(M(79), 0.08, 0.3), 0.02, 0.35), (key(M(86), 0.12, 0.4), 0.07, 0.3)), 0.01, 0.5)
    if name == 'post': return mix((y, 0), (norm(cut(261267, 0.3, {})), 0, 0.6), (bell(620, 0.5, 2.76, 2.5), 0, 0.25))
    if name == 'net': return mix((y, 0), (norm(cut(75544, 0.44, dict(mode='whole'))), 0.02, 0.6), (swish(0.5, 3000, 900, 7, 0.8), 0, 0.5))
    if name == 'bark' and len(y) < secs(0.4): return mix((y, 0), (shift(y, -0.7), 0.3, 0.85))
    if name == 'skid': return mix((y, 0), (swish(0.45, 1800, 700, 9 + i, 1.0), 0, 0.6))
    if name == 'smash': return room(mix((y, 0), (band.kick(60, 150, 0.15, 0.3), pk, 0.4)), 0.6, 0.15)
    if name == 'drip': return room(y, 0.5, 0.2)
    if name == 'stepsneak': return mix((y, 0), (norm(cut((19291, 0.3 + i * 0.5), 0.3, dict(mode='whole', hp=300))), 0.03, 0.25))
    return y


MOST = {'good': 0.7, 'perfect': 1.1, 'goal': 2.4, 'done': 3.6, 'fanfare': 3.4, 'ding': 1.6, 'sting': 3.0, 'freeze': 1.4}


def build(name):
    if name in MADE:
        d, f = MADE[name]; v = f(); v = v if isinstance(v, list) else [v]
        v = [tail(mono(np.asarray(x, F32)), 0.004, MOST.get(name)) for x in v]
    else:
        d, L, cuts, o = REC[name]; v = [extra(name, cut(c, L, o), i) for i, c in enumerate(cuts)]
    return [fade(level(mono(np.asarray(x, F32)), d), 0.001, 0.01) for x in v]


# ------------------------------------------------------------------ ambience
LEN = 24.0


def bed(i, at=5.0, L=LEN, xf=2.5, **o):
    """A steady stretch of a recording, looped."""
    x = src(i, 2); n, k = secs(L), secs(xf)
    while len(x) < n + k: x = np.concatenate([x[:-k], loopxf(np.concatenate([x[:k], x[-k:]]), k, k), x[k:]])
    a = min(secs(at), len(x) - n - k)
    if o.get('steady', True) and len(x) > n + k + secs(8):  # the calmest window near `at`
        e = env(mono(x), 0.1); w = int((L + xf) * 10)
        cands = range(min(a // secs(0.1), len(e) - w - 1), max(1, len(e) - w - 1), 20)
        best = min(cands, key=lambda c: np.std(20 * np.log10(e[c:c + w] + 1e-4)) + abs(c / 10 - at) * 0.02, default=None)
        if best is not None: a = best * secs(0.1)
    y = loopxf(x[a:a + n + k], n, k)
    return circ(lambda z: hp(z, o.get('hp', 50)), y, 0.5)


def at(x, d): return (x * (db(d) / (rms(x) + 1e-9))).astype(F32)
def F(fn, x): return circ(fn, x, 1.0)
def even(x, r=3): return F(lambda z: comp(z, 20 * np.log10(rms(x)) + 3, r, 0.05, 0.6), x)


def air(seed, f=400, L=LEN, move=0.3, kind='lp'):
    n, k = secs(L), secs(2); t = np.arange(n + k) / SR; out = []
    for c in range(2):
        m = 1 + move * np.sin(2 * np.pi * (2 / L) * t + c) + move * 0.5 * np.sin(2 * np.pi * (5 / L) * t + seed + c)
        out.append(svf(pink(n + k, seed * 10 + c), f * m, 0.8, kind))
    return loopxf(np.stack(out, 1), n, k)


def scatter(clips, times, g=1.0, L=LEN, seed=0, spread=0.7):
    r = rng(seed); out = np.zeros((secs(L), 2), F32)
    for i, t in enumerate(times): placew(out, stereo(norm(clips[i % len(clips)]), r.uniform(-spread, spread)), secs(t), g * r.uniform(0.6, 1.0))
    return out


def far(x, sec=1.5, wet=0.5, f=3000): return F(lambda z: lp(z, f), x) * (1 - wet * 0.5) + reverb(x, sec, f, loop=True) * wet
def hum(f=50, L=LEN, parts=(1, 0.6, 0.3, 0.15)):
    t = np.arange(secs(L)) / SR; return stereo(sum(a * np.sin(2 * np.pi * f * (i + 1) * t) for i, a in enumerate(parts)).astype(F32))


def ticks(L=LEN):
    a = tone(2400, 0.03, 0.004) + bp(nz(0.03, 1), 1500, 5000) * decay(secs(0.03), 0.004); b = tone(1900, 0.03, 0.005)
    out = np.zeros((secs(L), 2), F32)
    for i in range(int(L)): placew(out, stereo(a if i % 2 else b, 0.3), secs(i + 0.25))
    return out


def rec(i, L=1.0, **o): return cut(i, L, {'mode': 'whole', **o})


AMB = {}
def amb(d):
    def w(f): AMB[f.__name__.rstrip('_')] = (d, f); return f
    return w


@amb(-38)
def room_(): return at(even(bed(565536, 2)), -30) + at(air(1, 300), -36) + at(far(ticks(), 0.6, 0.3), -50)
@amb(-35)
def flat():
    street = F(lambda z: lp(z, 600, 4), bed(645851, 10))
    drips = scatter([rec(51754, 0.3), rec(466559, 0.4)], [3.1, 9.7, 15.2, 21.0], seed=2, spread=0.2)
    return at(even(bed(338115, 5)), -30) + at(street, -30) + at(far(drips, 0.7, 0.4, 4000), -44)
@amb(-29)
def pub():
    cl = scatter([rec(104815, 0.5), rec(119133, 0.5), rec((233715, 'n', 1), 0.5)], [1.3, 4.9, 6.2, 11.5, 14.1, 18.8, 22.3], seed=3)
    return at(even(bed(376456, 20, hp=90)), -28) + at(far(cl, 0.8, 0.4, 6000), -40)
@amb(-29)
def crowd(): return at(even(bed(634880, 2, hp=100)), -28) + at(even(bed(478248, 10, hp=100)), -32)
@amb(-29)
def club(): return at(even(bed(457605, 20, hp=150)), -28) + at(even(bed(267496, 10, hp=150)), -31) + at(F(lambda z: lp(z, 220, 4), bed(178016, 20)), -32)
@amb(-30)
def street():
    g = scatter([rec((434779, 'n', 0), 1.5), rec((434779, 'n', 2), 1.5)], [5.0, 16.5], seed=4)
    return at(even(bed(723607, 8)), -28) + at(even(bed(178529, 40)), -32) + at(far(bed(478248, 30, hp=150), 1.0, 0.4, 4000), -35) + at(far(g, 1.5, 0.5, 5000), -43)
@amb(-28)
def traffic(): return at(even(bed(252699, 10)), -28) + at(even(bed(536963, 5)), -31)
@amb(-34)
def night(): return at(even(F(lambda z: lp(z, 2500), bed(645851, 30))), -30) + at(air(5, 500, move=0.4), -38)
@amb(-31)
def park(): return at(even(bed(234315, 10, hp=120)), -29) + at(air(6, 600, move=0.4), -38)
@amb(-30)
def moor(): return at(even(bed(523967, 10, hp=80)), -29) + at(even(bed(425045, 20, hp=80)), -32) + at(far(bed(387426, 10, hp=1500), 1.2, 0.4, 8000), -40)
@amb(-29)
def wind(): return at(even(bed(459981, 5, hp=60)), -28) + at(even(bed(352721, 10, hp=60)), -32) + at(air(7, 500, move=0.5, kind='bp'), -36)
@amb(-29)
def rain(): return at(even(bed(217236, 15, hp=100)), -28) + at(even(bed(360783, 20, hp=100)), -33)
@amb(-29)
def train():
    out = np.zeros((secs(LEN), 2), F32); k = lp(band.kick(70, 140, 0.12, 0.5, 1.2), 900)
    clack = mix((k, 0), (bp(nz(0.08, 3), 400, 2500) * decay(secs(0.08), 0.02), 0, 0.6))
    for i in range(20):
        for o, g in ((0, 1), (0.14, 0.8), (0.62, 0.5), (0.76, 0.4)): placew(out, stereo(clack), secs(i * 1.2 + o), g)
    return at(even(bed(438795, 0)), -28) + at(even(bed(244382, 0)), -33) + at(far(out, 0.5, 0.3, 2000), -40)
@amb(-30)
def coach(): return at(even(bed(795866, 20)), -29) + at(even(bed(265356, 20)), -31) + at(hum(41.5, parts=(1, 0.8, 0.5, 0.3, 0.2)), -42)
@amb(-34)
def hospital():
    b = np.zeros((secs(LEN), 2), F32); beep = fade(osc('sin', 980, secs(0.12)) * 0.5, 0.01, 0.03)
    for i in range(24): placew(b, stereo(beep, -0.5), secs(i + 0.4))
    return at(even(bed(201637, 20, hp=80)), -30) + at(far(bed(240676, 20, hp=120), 1.2, 0.6, 2500), -35) + at(far(b, 1.0, 0.5, 3000), -43) + at(even(bed(383486, 5, hp=80)), -38)
@amb(-34)
def office(): return at(even(bed(534123, 0, hp=80)), -30) + at(far(bed(380135, 10, hp=300), 0.6, 0.3, 5000), -40)
@amb(-29)
def underwater():
    bb = scatter([rec((539823, 0.5), 1.5, fade=0.5), rec((533147, 0.5), 1.5, fade=0.5)], [2, 8.5, 13, 19.5], seed=5)
    return at(even(F(lambda z: lp(z, 1200), bed(197751, 10))), -29) + at(air(10, 250, move=0.4), -30) + at(F(lambda z: lp(z, 1800), bb), -38)
@amb(-30)
def drone():
    n = secs(LEN); t = np.arange(n) / SR; x = np.zeros((n, 2), F32)
    for j, (f, a) in enumerate(((55, 1), (55.25, 0.8), (82.5, 0.5), (110.5, 0.35), (116.5, 0.12), (164.75, 0.15))):
        for c in range(2):
            ph = 2 * np.pi * f * t + c * 1.3 + j
            x[:, c] += (a * (np.sin(ph) + 0.4 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)) * (0.7 + 0.3 * np.sin(2 * np.pi * (1 + j % 3) / LEN * t + j))).astype(F32)
    return at(x, -28) + at(air(11, 350, move=0.5, kind='bp'), -34)


def padded(x):
    p = secs(0.5); return np.concatenate([x[-p:], x, x[:p]])


def main(only):
    os.makedirs(OUT, exist_ok=True)
    book = json.load(open(BOOK)) if os.path.exists(BOOK) else {}
    S, A = book.setdefault('sfx', {}), book.setdefault('amb', {})
    old = json.load(open(f'{HERE}/sources.json')) if os.path.exists(f'{HERE}/sources.json') else {}
    U = {n: [c['id'] for c in L] for n, L in old.items()}
    for name in list(REC) + list(MADE):
        if only and name not in only: continue
        USED.clear(); v = build(name); gap = np.zeros(secs(0.12), F32); spans, pos = [], 0.06
        for x in v: spans.append([round(pos, 3), round(len(x) / SR, 3)]); pos += len(x) / SR + 0.12
        blob = np.concatenate([np.zeros(secs(0.06), F32)] + [np.concatenate([x, gap]) for x in v])
        mp3(f'{OUT}/{name}.mp3', blob, 64, 32000); S[name] = spans; U[name] = sorted(USED)
        print(f'{name:12s}', ' '.join(f'{s[1]:.2f}' for s in spans), flush=True)
    for name, (d, f) in AMB.items():
        if only and name not in only and 'amb-' + name not in only: continue
        USED.clear(); x = f(); x = limit(at(x, d + 6), 0.9)
        mp3(f'{OUT}/amb-{name}.mp3', padded(x), 56, 32000); A[name] = LEN; U['amb-' + name] = sorted(USED)
        print('amb', name, flush=True); _cache.clear()
    json.dump(book, open(BOOK, 'w'), indent=0)
    pin(U)


def pin(U):
    """Records every recording used, with its author, in sources.json."""
    path = f'{HERE}/sources.json'; known = {}
    for f in (f'{WORK}/cands.json', path):
        if os.path.exists(f): known.update({c['id']: c for L in json.load(open(f)).values() for c in L})
    S = {n: [{k: known[i][k] for k in ('id', 'by', 'title', 'src')} for i in ids] for n, ids in sorted(U.items()) if ids}
    open(path, 'w').write('{\n' + ',\n'.join(f'{json.dumps(n)}: {json.dumps(L, ensure_ascii=False)}' for n, L in S.items()) + '\n}\n')


if __name__ == '__main__': main(sys.argv[1:])
