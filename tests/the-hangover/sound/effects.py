#!/usr/bin/env python3
"""Sound effects, held sounds and ambience for The Hangover.

  python3 tests/the-hangover/sound/effects.py [work dir] [soundfont.sf2]

Recorded sources are the CC0 clips listed in sources.json (Freesound previews). Interface sounds, stingers and
several held sounds are synthesised here or played through FluidSynth. Writes assets/sound/fx.mp3,
assets/sound/amb/*.mp3, js/sound/bank.js and assets/sound/CREDITS.md.
"""
import sys, os, json, struct, subprocess, wave, urllib.request, time, re
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-hangover'))
WORK = sys.argv[1] if len(sys.argv) > 1 else '/tmp/hg-sfx'
SF2 = sys.argv[2] if len(sys.argv) > 2 else '/usr/share/sounds/sf2/FluidR3_GM.sf2'
OUT = f'{GAME}/assets/sound'
SRC = json.load(open(f'{HERE}/sources.json'))
SR = 32000
R = np.random.default_rng(11)
os.makedirs(WORK + '/src', exist_ok=True); os.makedirs(OUT + '/amb', exist_ok=True)


# ------------------------------------------------------------------ helpers
def fetch(s):
    p = f"{WORK}/src/{s['id']}.mp3"
    for i in range(5):
        if os.path.exists(p) and os.path.getsize(p) > 500: return p
        try:
            d = urllib.request.urlopen(urllib.request.Request(f"https://cdn.freesound.org/previews/{s['src']}-hq.mp3", headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
            open(p, 'wb').write(d)
        except Exception as e:
            if i == 4: raise
            time.sleep(2 + 3 * i)
    return p


def load(p, most=None):
    cmd = ['ffmpeg', '-v', 'error', '-i', p] + (['-t', str(most)] if most else []) + ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, '<f4').astype(np.float64)


def save(p, a, kbps=48):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', p],
                   input=np.asarray(a, '<f4').tobytes(), check=True)


def encode(a, kbps=56):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                           '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=np.asarray(a, '<f4').tobytes(), capture_output=True, check=True).stdout


def trim(a, rel=50):
    e = env(a); on = np.where(e > e.max() - rel)[0]
    return a[:min(len(a), (on[-1] + 1) * N(0.01) + N(0.03))]


N = lambda s: int(round(s * SR))
T = lambda s: np.arange(N(s)) / SR
def filt(a, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), a)
def noise(s): return R.standard_normal(N(s))
def env(a, w=0.01):
    n = N(w); m = max(1, len(a) // n); a = np.pad(a, (0, max(0, m * n - len(a))))
    return 10 * np.log10((a[:m * n].reshape(m, n) ** 2).mean(1) + 1e-12)


def level(a, db):
    """Scale so the loud part sits at `db`, then keep peaks under the ceiling."""
    e = env(a, 0.05 if len(a) > N(0.3) else 0.01); loud = e[e > e.max() - 12]
    cur = 10 * np.log10((10 ** (loud / 10)).mean()); a = a * 10 ** ((db - cur) / 20)
    pk = np.abs(a).max()
    if pk > 0.95:
        if pk > 2.5: a = a * 2.5 / pk
        m = np.abs(a); a = np.where(m > 0.6, np.sign(a) * (0.6 + 0.35 * np.tanh((m - 0.6) / 0.35)), a)
    return a


def fade(a, i=0.004, o=0.05):
    a = a.copy(); i, o = min(N(i), len(a) // 2), min(N(o), len(a) // 2)
    if i: a[:i] *= np.linspace(0, 1, i)
    if o: a[-o:] *= np.linspace(1, 0, o) ** 1.5
    return a


def rate(a, k):
    if k == 1: return a
    return resample_poly(a, 100, int(round(100 * k)))


def mix(*parts):
    """mix((at, clip, gain), ...)"""
    parts = [(p + (1,))[:3] if len(p) == 2 else p for p in parts]
    out = np.zeros(max(N(t) + len(c) for t, c, _ in parts))
    for t, c, g in parts: out[N(t):N(t) + len(c)] += c * g
    return out


def verb(a, s=0.8, wet=0.2):
    t = T(s); ir = filt(R.standard_normal(len(t)), 'band', [250, 5000]) * np.exp(-6.9 * t / s); ir /= np.sqrt((ir ** 2).sum())
    return np.pad(a, (0, len(t) - 1)) + wet * fftconvolve(a, ir)


def loopify(a, s, x=0.5):
    """A seamless loop of `s` seconds from a clip at least s + x long."""
    n, k = N(s), N(x); k = min(k, len(a) - n) if len(a) > n else N(0.3)
    if len(a) < n + k: n = len(a) - k
    o = a[:n].copy(); u = np.linspace(0, np.pi / 2, k)
    o[:k] = a[:k] * np.sin(u) + a[n:n + k] * np.cos(u)
    return o


def tone(f, s, d=8, h=((1, 1),), att=0.003):
    t = T(s); f = np.broadcast_to(f, t.shape) if np.ndim(f) else np.full(t.shape, float(f))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(g * np.sin(ph * m) * np.exp(-t * d * (1 + 0.3 * (m - 1))) for m, g in h) * np.minimum(1, t / att)


def sweep(f0, f1, s): return f0 * (f1 / f0) ** (T(s) / s)
def bell(f, s=1.0, d=5): return tone(f, s, d, ((1, 1), (2.0, .35), (3.01, .18), (4.2, .1), (5.43, .06)))
def wood(f, s=0.25, d=28): return tone(f, s, d, ((1, 1), (3.9, .25), (9.2, .06)), .001)
def pluck(f, s=0.6, d=7): return tone(f, s, d, ((1, 1), (2, .5), (3, .3), (4, .15), (5, .08)), .002)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def band(s, lo, hi): return filt(noise(s), 'band', [lo, hi])
def burst(s, lo, hi, d=30): return band(s, lo, hi) * np.exp(-T(s) * d)


def whoosh(s, lo, hi, peak=0.5):
    t = T(s); u = t / s; x = noise(s); out = np.zeros_like(x); seg = 16
    for i in range(seg):
        c = lo * (hi / lo) ** (i / (seg - 1)); w = np.exp(-((u - i / (seg - 1)) * seg / 1.6) ** 2)
        out += filt(x, 'band', [c * 0.7, min(c * 1.4, SR / 2 - 500)]) * w
    e = np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 1.5)
    return out * e


# ------------------------------------------------------------------ played stingers
def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


def played(name, parts, length):
    """parts: [(program, [(sec, dur, midi, vel)])]; program None is the drum kit. 120 bpm."""
    ev = [(0, b'\xff\x51\x03' + (500000).to_bytes(3, 'big'))]
    for i, (prog, notes) in enumerate(parts):
        c = 9 if prog is None else i + (i >= 9)
        if prog is not None: ev.append((0, bytes([0xC0 | c, prog])))
        ev += [(0, bytes([0xB0 | c, 7, 110])), (0, bytes([0xB0 | c, 91, 60]))]
        for t, d, p, v in notes:
            for q in (p if isinstance(p, (list, tuple)) else [p]):
                ev += [(int(t * 960) + 1, bytes([0x90 | c, q, v])), (int((t + d) * 960) + 1, bytes([0x80 | c, q, 0]))]
    ev.sort(key=lambda e: (e[0], (e[1][0] & 0xF0) == 0x90)); out, now = bytearray(), 0
    for t, m in ev: out += vlq(t - now) + m; now = t
    out += vlq(max(0, int(length * 960) - now)) + b'\xff\x2f\x00'
    mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
    open(mp, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(out)) + out)
    subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', '44100', '-F', wp, SF2, mp], check=True)
    return load(wp, length)


# ------------------------------------------------------------------ recorded
def cut(a, o):
    a = filt(a, 'high', 60)
    if 'rate' in o: a = rate(a, o['rate'])
    e = env(a); top = e.max(); n = N(0.01); most = N(o['max'])
    on = np.where(e > top - 30)[0]
    if not len(on): raise ValueError('silent')
    s, end = on[0], np.where(e > max(top - 46, np.percentile(e, 5) + 6 if len(e) > 300 else -200))[0][-1] + 1
    if o.get('peak') and (end - s) * n > most:
        w = max(1, most // n); c = np.convolve(10 ** (e / 10), np.ones(w), 'valid'); s = int(c.argmax())
        # back up to a quiet moment so the clip starts cleanly
        lo = max(0, s - 40); s = lo + int(e[lo:s + 1].argmin()) if s > lo else s
    a = a[max(0, s * n - N(0.008)):min(len(a), max(end * n + N(0.08), s * n + N(min(0.3, o['max']))))]
    if len(a) > most: return fade(a[:most], 0.004, min(0.5, o['max'] * 0.3))
    return fade(a, 0.003, 0.04)


def steadiest(a, s):
    """Start of the window whose loudness varies least, so beds carry no sudden events."""
    e = env(a, 0.25); w = int(s * 4)
    if len(e) <= w + 2: return 0
    med = np.median(e); best, at = 1e9, 0
    for i in range(0, len(e) - w, 4):
        x = e[i:i + w]; c = x.std() + 0.5 * max(0, x.max() - med - 4) + 0.3 * abs(x.mean() - med)
        if c < best: best, at = c, i
    return N(at * 0.25)


def main():
    srcs = {s['id']: s for g in SRC.values() for v in g.values() for s in v['from']}
    with ThreadPoolExecutor(6) as ex: list(ex.map(fetch, srcs.values()))
    S, L, RAW = {}, {}, {}
    for k, o in SRC['shots'].items():
        S[k] = [level(cut(load(fetch(s)), o), o['db']) for s in o['from']]
    for k, o in SRC['loops'].items():
        a = filt(load(fetch(o['from'][0]), 90), 'high', 40 if k == 'engine' else 70)
        x = 0.25 if o['max'] < 4 else 1.5; i = steadiest(a, o['max'] + x)
        RAW[k] = level(loopify(a[i:], o['max'], x), o['db'])

    def one(k, a, db, tail=0.08): S[k] = [level(fade(trim(a), 0.002, tail), db)]
    def many(k, l, db, tail=0.05): S[k] = [level(fade(a, 0.002, tail), db) for a in l]

    # derived recordings
    S['step_carpet'] = [level(filt(a, 'low', 700, 3), -30) for a in S['step_hard']]
    S['step_water'] = [level(fade(rate(a, 1.3)[:N(0.45)], .01, .2), -26) for a in S['splash']]
    S['card_flip'] = [level(fade(rate(a, 1.25)[:N(0.3)], .002, .1), -22) for a in S['cards_deal']]
    S['tiger_snore'] = [level(fade(mix((0, S['tiger_snore'][0][:N(3)]), (0, filt(S['tiger_growl'][0], 'low', 300), .35)), .3, .8), -22)]
    one('flashbulb', mix((0, S['camera_shutter'][0]), (0, burst(.12, 2000, 9000, 40), .5), (.03, tone(sweep(2500, 7000, .7), .7, 3) * np.sin(np.pi * T(.7) / .7), .06)), -20)
    one('photo', mix((0, S['camera_shutter'][0]), (.12, bell(hz(84), .9), .35), (.22, bell(hz(88), .9), .35), (.32, bell(hz(91), 1.2), .35)), -20)
    one('cheer', mix((0, S['cheer'][0]), (0, S['crowd_cheer'][1][:N(1.4)], .5)), -21, .3)

    # interface
    many('ui_move', [mix((0, wood(f, .08, 70)), (0, burst(.02, 2000, 6000, 200), .15)) for f in (1250, 1320)], -27, .02)
    one('ui_ok', mix((0, wood(hz(79), .2, 30)), (.055, wood(hz(86), .3, 22)), (0, burst(.02, 1500, 5000, 150), .2)), -23)
    one('ui_back', mix((0, wood(hz(83), .2, 30)), (.055, wood(hz(76), .25, 26))), -24)
    one('ui_no', mix((0, tone(150, .12, 14, ((1, 1), (2, .6), (3, .4)))), (.13, tone(140, .16, 12, ((1, 1), (2, .6), (3, .4))))), -23)
    many('tick', [mix((0, wood(f, .1, 60)), (0, burst(.015, 3000, 8000, 250), .3)) for f in (900, 950)], -23, .02)
    one('good', mix((0, pluck(hz(76), .4, 10)), (.06, pluck(hz(83), .5, 9))), -22)
    one('perfect', verb(mix(*[(i * .05, bell(hz(m), .8, 6)) for i, m in enumerate((79, 83, 86, 91))], (0, pluck(hz(67), .5), .7)), .6, .15), -20)
    one('miss', mix((0, tone(sweep(260, 170, .3), .3, 9, ((1, 1), (2, .5), (3, .3)))), (0, burst(.1, 200, 1200, 40), .6)), -22)
    one('goal', verb(mix((0, bell(hz(74), 1, 5)), (.14, bell(hz(81), 1.3, 4))), .8, .15), -23)
    one('swap', mix((0, whoosh(.28, 500, 3500), .8), (.12, wood(hz(84), .2, 25), .5)), -23)
    one('checkpoint', verb(mix((0, pluck(hz(72), .8, 5)), (.1, pluck(hz(79), 1, 5)), (.2, bell(hz(84), 1.2, 4), .6)), .8, .15), -24)
    one('knack', verb(mix((0, whoosh(.7, 300, 5000, .6), .5), *[(.15 + i * .07, bell(hz(m), 1.1, 4), .5) for i, m in enumerate((74, 81, 86, 88, 93))]), 1.2, .3), -21, .3)

    one('clue', played('clue', [(45, [(0, .3, 62, 100), (.12, .3, 69, 100), (.24, .5, 74, 110)]), (11, [(.24, 1.2, [74, 77, 81, 88], 90)]), (32, [(.24, .6, 38, 100)])], 1.8), -19, .4)
    one('found', played('found', [(45, [(0, .2, 69, 100), (.1, .4, 74, 110)]), (9, [(.1, .6, 86, 80)])], 1.0), -21, .3)
    one('win', played('win', [(61, [(0, .12, [64, 67, 71], 100), (.15, .12, [64, 67, 71], 100), (.3, .2, [66, 69, 74], 105), (.55, 1.1, [64, 68, 71, 76], 115)]),
                              (56, [(.55, 1.1, 80, 105)]), (33, [(0, .2, 40, 100), (.3, .2, 47, 100), (.55, 1, 40, 110)]), (None, [(.55, 1, 49, 100), (.55, .2, 36, 110), (.3, .1, 38, 90), (.42, .1, 38, 100)])], 2.4), -18, .6)
    one('fail', played('fail', [(57, [(0, .32, 55, 100), (.36, .32, 54, 100), (.72, .32, 53, 100), (1.08, 1.0, 52, 100)]), (58, [(1.08, 1.0, 40, 90)])], 2.5), -19, .4)
    one('piano_chord', played('pc', [(0, [(i * .02, 2.2, m, 85) for i, m in enumerate((36, 48, 55, 60, 64, 67, 72, 76))])], 3.0), -19, .8)
    one('sting_reveal', played('sr', [(55, [(0, .6, 60, 115)]), (48, [(0, 1.8, [48, 55, 63, 68], 100)]), (47, [(0, 1, 36, 120), (.08, 1, 36, 90)]), (46, [(i * .04, 1, m, 80) for i, m in enumerate((60, 63, 68, 72, 75, 80, 84))]), (None, [(0, 1, 49, 80)])], 2.6), -17, .7)
    one('sting_comic', played('sc', [(70, [(0, .14, 55, 105), (.2, .14, 52, 100), (.4, .5, 48, 110)]), (45, [(.4, .3, 60, 100)]), (13, [(.75, .2, 84, 80), (.85, .3, 79, 80)])], 1.6), -19, .3)
    one('sting_dread', played('sd', [(44, [(0, 2.4, [37, 44, 50], 110)]), (57, [(0, 2.2, [37, 44], 100)]), (47, [(i * .07, .3, 37, 70 + i * 3) for i in range(16)]), (0, [(0, 2, [25, 37, 38], 120)])], 3.2), -17, .9)
    one('slot_spin', mix(*[(.06 * i + .002 * i * i, wood(600 + 80 * (i % 5), .08, 50)) for i in range(16)], *[(1.5 + .22 * i, mix((0, wood(300, .2, 25)), (0, bell(hz(84 + 4 * i), .5), .5))) for i in range(3)]), -21, .2)

    # phones and electronics
    def ring():
        return mix(*[(i * .09, tone(1320 if i % 2 else 1660, .08, 12, ((1, 1), (2, .3)))) for i in range(8)])
    one('phone_ring', mix((0, ring()), (1.0, ring())), -22)
    dt = [(697, 1209), (770, 1336), (852, 1477), (697, 1477), (941, 1336), (770, 1209), (852, 1336)]
    one('dial', mix(*[(i * .16, fade(tone(a, .1, 0) + tone(b, .1, 0), .005, .01)) for i, (a, b) in enumerate(dt)]), -24, .02)
    one('hangup', mix((0, burst(.05, 500, 4000, 80), 2), *[(.15 + i * .4, fade(tone(480, .22, 0) + tone(620, .22, 0), .01, .02), .5) for i in range(3)]), -23)
    one('voicemail', fade(tone(1000, .45, 0), .01, .02), -24)
    one('beep', fade(tone(1400, .12, 2, ((1, 1), (2, .2))), .005, .02), -24, .02)
    one('buzzer', fade(filt(np.sign(np.sin(2 * np.pi * 140 * T(.7))) + np.sign(np.sin(2 * np.pi * 147 * T(.7))), 'low', 2500), .01, .05), -22)
    one('pa_click', mix((0, burst(.04, 800, 5000, 90)), (.02, fade(band(.25, 600, 3000), .01, .1), .12), (.25, burst(.04, 600, 4000, 90), .8)), -22)

    def siren(f):
        ph = 2 * np.pi * np.cumsum(f) / SR
        return filt(np.tanh(2.5 * (np.sin(ph) + .4 * np.sin(2 * ph))), 'band', [400, 4000])
    one('siren_whoop', fade(siren(sweep(500, 1500, .7)), .03, .15), -20, .15)
    S['siren'] = [level(fade(RAW['siren'][:N(3.5)], .3, .8), -20)]

    # cinematic
    def thump(f=55): return tone(sweep(f * 1.8, f, .25), .25, 16, ((1, 1), (2, .4)), .005)
    beat = mix((0, thump()), (.24, thump(50), .7))
    one('heartbeat', mix((0, beat), (.85, beat)), -17, .1)
    one('whoosh_cut', mix((0, whoosh(.8, 200, 4000, .55)), (0, tone(sweep(90, 50, .8), .8, 3) * np.sin(np.pi * T(.8) / .8), .5)), -20)
    t = T(2.4)
    one('riser', mix((0, whoosh(2.4, 200, 7000, .97)), *[(0, tone(sweep(f, f * 2, 2.4), 2.4, 0, ((1, 1), (2, .4), (3, .2))) * (t / 2.4) ** 2, .12) for f in (110, 110.7, 165)]), -19, .04)
    t = T(2.5)
    one('boom', verb(mix((0, tone(sweep(110, 32, 2.5), 2.5, 2.2, ((1, 1), (2, .5), (3, .2)))), (0, filt(noise(2.5), 'low', 400) * np.exp(-t * 4), 1.5), (0, burst(.3, 500, 5000, 15), .4)), 1.5, .3)[:N(3)], -15, .8)

    # held sounds
    for k, r in (('engine', 'engine'), ('siren', 'siren'), ('wind', 'wind'), ('crowd_murmur', 'murmur'), ('fountain', 'fountain'), ('sprinkler', 'sprinkler'), ('hum', 'hum')):
        L[k] = RAW[r] if len(RAW[r]) <= N(8) else loopify(RAW[r], 6.5, 1.0)
    L['engine'] = level(L['engine'], -20); L['siren'] = level(L['siren'], -22)
    L['wind'] = level(L['wind'], -22); L['crowd_murmur'] = level(L['crowd_murmur'], -22); L['hum'] = level(L['hum'], -24)
    L['tv_static'] = level(loopify(band(3, 400, 9000) * (1 + .2 * np.sin(2 * np.pi * 60 * T(3))), 2.5, .3), -26)
    hb = np.zeros(N(.8)); hb[:len(beat)] = beat[:N(.8)]; L['heartbeat'] = level(hb, -18)
    t = T(9.5); dr = sum(g * np.sin(2 * np.pi * f * t + p) for f, g, p in ((55, 1, 0), (55.4, .8, 1), (82.5, .5, 2), (110.3, .4, 0), (116.5, .25, 1), (233, .12, 2), (466.7, .06, 0)))
    dr = dr * (.7 + .3 * np.sin(2 * np.pi * t / 4)) + .5 * band(9.5, 200, 900) * (.6 + .4 * np.sin(2 * np.pi * t / 2.7))
    pulse = np.zeros_like(t)
    for i in range(18):
        b = thump(48); j = N(i * .5); pulse[j:j + len(b)] += b[:len(t) - j] * (1 if i % 2 == 0 else .6)
    L['tension'] = level(loopify(dr + pulse, 8, 1.0), -21)
    t = T(5); cr = sum(g * ((t * f) % 1 * 2 - 1) for f, g in ((98, 1), (147.3, .5), (196.5, .4)))
    cr = filt(cr, 'low', 900) * (1 + .15 * np.sin(2 * np.pi * 7 * t)) + .25 * tone(620 + 15 * np.sin(2 * np.pi * .7 * t), 5, 0, ((1, 1), (2, .3))) + .3 * band(5, 300, 2000)
    L['crane'] = level(loopify(cr, 4, .8), -23)
    t = T(2); al = np.where((t % 1) < .5, 880., 660.); ph = 2 * np.pi * np.cumsum(al) / SR
    L['alarm'] = level(filt(np.tanh(3 * np.sin(ph)), 'low', 3500) * np.minimum(1, np.minimum(t % .5, .5 - t % .5) / .01), -24)
    ch = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 57, 60], [43, 50, 55, 59]]; notes = []
    for rep in range(2):
        for i, c in enumerate(ch):
            for k, o in enumerate((0, 1, 2, 3, 2, 1, 2, 3)): notes.append(((rep * 4 + i) * 2.4 + k * .3, .6, c[o] + (12 if o else 0), 62 if k else 75))
    pv = played('pv', [(0, notes)], 19.5); L['piano_vamp'] = level(pv[N(9.6):N(19.2)], -22)

    # ambience beds: (layer, gain, lowpass)
    BEDS = {
        'suburb': [('suburb', 1)], 'interior': [('room', 1), ('suburb', .12, 500)], 'school': [('school', .8), ('room', .5)],
        'highway': [('highway', 1), ('wind', .5)], 'desert': [('wind', 1.3)], 'gas_station': [('wind', .8), ('traffic', .35, 900), ('hum', .5)],
        'lobby': [('lobby', 1)], 'villa': [('room', 1), ('hum', .25, 400)], 'corridor': [('room', 1), ('hum', .6), ('lobby', .1, 600)],
        'rooftop_night': [('citynight', 1), ('wind', .6)], 'rooftop_day': [('traffic', .8, 1500), ('wind', .9)], 'pool': [('pool', 1)],
        'strip_day': [('street', 1), ('traffic', .5)], 'strip_night': [('street', .8), ('party', .35, 2500), ('citynight', .6)], 'hospital': [('hospital', 1)],
        'chapel': [('room', 1), ('traffic', .15, 500)], 'apartment': [('room', 1), ('citynight', .15, 500)], 'station': [('office', 1.2), ('hum', .6)],
        'impound': [('traffic', .6, 1200), ('wind', .7)], 'casino': [('casino', 1), ('murmur', .3)], 'mansion': [('room', 1), ('night', .4, 3000)],
        'garden': [('birds', 1), ('murmur', .15, 2000)], 'reception': [('dinner', 1), ('party', .3), ('night', .3)], 'car': [('car', 1)], 'elevator': [('hum', 1.5, 600), ('room', 1)],
    }
    beds = {}
    for k, layers in BEDS.items():
        n = N(12); out = np.zeros(n)
        for name, g, *lp in layers:
            a = RAW[name]
            if lp: a = filt(np.concatenate([a, a]), 'low', lp[0])[len(a):]
            if len(a) == n: out += a * g
            else:
                reps = np.tile(a, n // len(a) + 2)[:n + N(1)]; out += loopify(reps, 12, 1) * g
        out = level(out, -38 if k in ('apartment', 'chapel', 'interior', 'mansion', 'villa') else -35 if k in ('corridor', 'elevator') else -30)
        save(f'{OUT}/amb/{k}.mp3', np.concatenate([out[-N(.5):], out, out[:N(.5)]]), 40); beds[k] = 12

    # Every clip is its own MP3 inside one pack, so the game decodes only what it plays.
    CORE = 'knack cheer ui_move ui_ok ui_back ui_no goal clue found photo swap checkpoint win fail tick good perfect miss cloth whoosh thud grab paper'.split()
    clips = [('s', k, np.concatenate([a, np.zeros(N(.03))]), len(a)) for k, v in S.items() for a in v]
    pad = N(.25)
    clips += [('l', k, np.concatenate([a[-pad:], a, a[:pad]]), len(a)) for k, a in L.items()]
    with ThreadPoolExecutor(4) as ex: data = list(ex.map(lambda c: encode(c[2], 48 if c[0] == 'l' else 56), clips))
    index = {'shots': {}, 'loops': {}}; at = 0
    for (kind, k, _, n), d in zip(clips, data):
        e = [at, len(d), round(n / SR, 4)]
        if kind == 's': index['shots'].setdefault(k, []).append(e)
        else: index['loops'][k] = e
        at += len(d)
    open(f'{OUT}/fx.mp3', 'wb').write(b''.join(data)); print(len(clips), 'clips', f'{sum(c[3] for c in clips) / SR:.0f}s', f'{at / 1e6:.1f} MB')
    cat = open(f'{GAME}/js/core/catalog.js').read()
    words = lambda n: re.search(n + r" = words\([`'](.*?)[`']\)", cat, re.S).group(1).split()
    miss = [w for w in words('SOUNDS') if w not in S and w not in ('step', 'step_run')] + [w for w in words('HUMS') if w not in L] + [w for w in words('AMBIENCE') if w not in beds and w != 'none']
    assert not miss, miss
    rows = lambda d: '{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in d.items()) + '\n}'
    open(f'{GAME}/js/sound/bank.js', 'w').write(
        '// Written by tests/the-hangover/sound/effects.py. Clips are [offset, bytes, seconds] in assets/sound/fx.mp3.\n'
        '// Loops carry `pad` seconds of wrapped audio on each side; beds carry 0.5.\n'
        f"export const BANK = {{ pad: 0.25, core: {json.dumps(CORE + [k for k in S if k.startswith('step_')])},\nbeds: {json.dumps(beds, separators=(',', ':'))},\nloops: {rows(index['loops'])},\nshots: {rows(index['shots'])} }};\n")
    credits(srcs)


def credits(srcs):
    lines = ['# Sound', '', 'Voices: Built with Fish Audio (Fish Audio Drama 3, Fish Audio Community License). Every voice is an original synthetic voice designed from a written description with Qwen3-TTS VoiceDesign (Apache 2.0).', '',
             'Music: original score, played with the FluidR3_GM soundfont by Frank Wen (MIT).', '',
             'Effects and ambience: synthesised for this game or adapted from these public domain (CC0) recordings on Freesound.', '']
    for s in sorted(srcs.values(), key=lambda s: int(s['id'])):
        title = re.sub(r'\.(wav|mp3|aiff?|flac|ogg|m4a)$', '', s['title'], flags=re.I).strip()
        lines.append(f"- {title} by {s['user']} (freesound.org/s/{s['id']})")
    open(f'{OUT}/CREDITS.md', 'w').write('\n'.join(lines) + '\n')


if __name__ == '__main__': main()
