# Original score for Feed. Synthesizers and drum machines are computed here; piano, strings and other
# acoustic parts are rendered with FluidSynth and a General MIDI soundfont.
#   python3 tests/feed/audio/music.py <soundfont.sf2> <work dir> [names...]
# One bright four-note jingle runs through the whole score. It sells things at the start and is
# slowed, bent and finally left alone on a piano at the end.
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/feed'))
SF2, WORK = sys.argv[1], sys.argv[2]
os.makedirs(WORK, exist_ok=True)
SR, TPB = 44100, 480
PIANO, EP, EP2, CELESTA, GLOCK, MBOX, VIBES, MARIMBA, NYLON, STEEL, CLEAN, FBASS, VLN, VC, CB, TREM, PIZZ, HARP, STR, SLOW, CHOIR, OOH, FLUTE, WARM, BOWED, HALO, SWEEP, RAIN, CRYSTAL, ATMO, GOBLIN = \
    0, 4, 5, 8, 9, 10, 11, 12, 24, 25, 27, 33, 40, 42, 43, 44, 45, 46, 48, 49, 52, 53, 73, 89, 92, 94, 95, 96, 98, 99, 101


def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


rng = np.random.default_rng(3)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)
def tt(sec): return np.arange(int(SR * sec)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def rms(x): return np.sqrt(np.mean(x ** 2)) + 1e-9


def hall(x, sec=2.4, wet=.2, tone=5000):
    n = int(SR * sec); t = np.arange(n) / SR; out = x.copy()
    for c in range(2):
        ir = lp(rng.standard_normal(n), tone) * np.exp(-t * 6.9 / sec); ir[:int(SR * .02)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += fftconvolve(x[:, c], ir)[:len(x)] * wet
    return out


# ---------------------------------------------------------------- drum machine
def kick(f=50, dec=.35):
    t = tt(dec * 1.6); ph = 2 * np.pi * np.cumsum(f + 110 * np.exp(-t * 35)) / SR
    return np.tanh(np.sin(ph) * np.exp(-t / dec * 3) * 2 + hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 300) * .3)
def snare(dec=.18):
    t = tt(.4); return bp(rng.standard_normal(len(t)), 1200, 8000) * np.exp(-t / dec * 3) * .8 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .6
def clap():
    t = tt(.4); e = sum(np.where(t >= o, np.exp(-(t - o) * (90 if o < .03 else 18)), 0) for o in (0, .011, .022, .033))
    return bp(rng.standard_normal(len(t)), 900, 4000) * e * 1.4
def hat(dec=.05):
    t = tt(dec * 2 + .02); return hp(rng.standard_normal(len(t)), 7500, 4) * np.exp(-t / dec * 3) * .6
def rim():
    t = tt(.08); return (np.sin(2 * np.pi * 1700 * t) + np.sin(2 * np.pi * 480 * t)) * np.exp(-t * 90) * .5
def boom():
    t = tt(3); ph = 2 * np.pi * np.cumsum(38 + 50 * np.exp(-t * 8)) / SR
    return np.tanh(np.sin(ph) * np.exp(-t * 1.6) * 1.5 + lp(rng.standard_normal(len(t)), 500) * np.exp(-t * 4))
def tick():
    t = tt(.03); return bp(rng.standard_normal(len(t)), 2500, 6000) * np.exp(-t * 200)
KIT = {'k': kick(), 'K': kick(44, .8), 's': snare(), 'c': clap(), 'h': hat(), 'o': hat(.25), 'r': rim(), 'b': boom(), 't': tick()}


# ---------------------------------------------------------------- synthesizers
def saw(f, n, ph=0.):
    """Band-limited sawtooth."""
    dt = f / SR; p = (ph + dt * np.arange(n)) % 1; y = 2 * p - 1
    a = p < dt; u = p[a] / dt; y[a] -= u + u - u * u - 1
    b = p > 1 - dt; u = (p[b] - 1) / dt; y[b] -= u * u + u + u + 1
    return y


def adsr(n, a, r, hold):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, .002)) * np.where(t < hold, 1, np.exp(-(t - hold) / max(r, .005) * 4))


_cache = {}
def voice(kind, m, dur):
    key = (kind, m, round(dur, 3))
    if key in _cache: return _cache[key]
    f = hz(m); r = np.random.default_rng(int(m * 31 + dur * 100))
    def st(x, w=0.): return np.stack([x, x], 1)
    if kind in ('pad', 'super', 'dark'):
        rel = {'pad': 1.2, 'super': .25, 'dark': 2.0}[kind]; att = {'pad': .5, 'super': .01, 'dark': 1.2}[kind]
        n = int((dur + rel) * SR); out = np.zeros((n, 2))
        for i, d in enumerate((-.12, -.05, 0, .05, .12)):
            y = saw(f * 2 ** (d / 12), n, r.random()); out[:, 0] += y * (1 - (i - 2) * .3); out[:, 1] += y * (1 + (i - 2) * .3)
        out = lp(out, {'pad': 1400, 'super': 4500, 'dark': 500}[kind]) * adsr(n, att, rel, dur)[:, None] * .25
    elif kind == 'pluck':
        n = int(SR * .7); t = np.arange(n) / SR; y = saw(f, n) + .6 * saw(f * 1.006, n, .3)
        out = st((lp(y, 3500) * np.exp(-t * 18) + lp(y, 900) * np.exp(-t * 7)) * .5)
    elif kind == 'chip':
        n = int((dur + .05) * SR); t = np.arange(n) / SR; y = np.sign(np.sin(2 * np.pi * f * t) + .4)
        out = st(lp(y, 5000) * adsr(n, .003, .05, dur) * (.6 + .4 * np.exp(-t * 8)) * .3)
    elif kind == 'bass':
        n = int((dur + .06) * SR); t = np.arange(n) / SR; y = saw(f, n) + .5 * saw(f * 1.004, n)
        out = st((lp(y, 1600) * np.exp(-t * 14) * .6 + lp(y, 400) + np.sin(2 * np.pi * f * t) * .8) * adsr(n, .004, .06, dur) * .5)
    elif kind == 'sub':
        n = int((dur + .3) * SR); t = np.arange(n) / SR
        out = st(np.tanh(1.5 * np.sin(2 * np.pi * f * t)) * adsr(n, .02, .3, dur) * .6)
    elif kind == 'lead':
        n = int((dur + .3) * SR); t = np.arange(n) / SR; vib = 1 + .004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t * 3)
        ph = np.cumsum(f * vib) / SR; y = sum(2 * ((ph * (1 + d) + o) % 1) - 1 for d, o in ((-.004, 0), (0, .3), (.004, .6)))
        out = st(lp(y, 3200) * adsr(n, .015, .3, dur) * .3)
    elif kind == 'glass':
        n = int(SR * 2.5); t = np.arange(n) / SR
        y = np.sin(2 * np.pi * f * t + 2 * np.exp(-t * 5) * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t * 2.2)
        out = st(y * np.minimum(1, t * 400) * .5)
    elif kind == 'keys':
        n = int((dur + .6) * SR); t = np.arange(n) / SR
        y = np.sin(2 * np.pi * f * t + 1.2 * np.exp(-t * 4) * np.sin(2 * np.pi * f * t)) * np.exp(-t * 1.2)
        out = st(y * adsr(n, .005, .6, dur) * .5)
    elif kind == 'stab':
        n = int(SR * .4); t = np.arange(n) / SR; y = sum(saw(f * (1 + d), n, r.random()) for d in (-.007, 0, .007))
        out = st(lp(y, 3000) * np.exp(-t * 11) * .35)
    elif kind == 'drone':
        n = int((dur + 2) * SR); t = np.arange(n) / SR
        y = lp(saw(f, n) + saw(f * 1.007, n, .5), 300) + np.sin(2 * np.pi * f * t)
        out = st(y * adsr(n, 1.5, 2, dur) * .4)
    _cache[key] = out.astype(np.float32); return _cache[key]


class Song:
    def __init__(s, bpm, bars, seed=1, loops=2):
        s.bpm, s.bars, s.loops, s.R = bpm, bars, loops, random.Random(seed)
        s.ev, s.ch, s.bus = [], {}, {}; s.n = int(round(s.sec * SR)); s.len = s.n * loops + SR * 6; s.kicks = []
    @property
    def sec(s): return s.bars * 4 * 60 / s.bpm
    def at(s, beat): return int(round(beat * 60 / s.bpm * SR))
    def b(s, name):
        if name not in s.bus: s.bus[name] = np.zeros((s.len, 2), np.float32)
        return s.bus[name]
    def put(s, bus, x, beat, g=1., pan=0.):
        buf = s.b(bus); gl, gr = g * min(1, 1 - pan), g * min(1, 1 + pan)
        for l in range(s.loops):
            i = s.at(beat) + l * s.n; m = min(len(x), s.len - i)
            if m <= 0: continue
            if x.ndim == 1: buf[i:i + m, 0] += x[:m] * gl; buf[i:i + m, 1] += x[:m] * gr
            else: buf[i:i + m, 0] += x[:m, 0] * gl; buf[i:i + m, 1] += x[:m, 1] * gr
    # synth note
    def syn(s, kind, beat, dur, pitch, g=1., pan=0., bus='syn'):
        for p in (pitch if isinstance(pitch, (list, tuple)) else [pitch]): s.put(bus, voice(kind, p, dur * 60 / s.bpm), beat, g, pan)
    def tune(s, kind, beat, notes, g=1., tr=0, k=1, bus='lead', pan=0.):
        for p, d in notes:
            if p is not None: s.syn(kind, beat, d * k * .92, p + tr, g, pan, bus)
            beat += d * k
        return beat
    def arp(s, kind, beat, c, g=.5, step=.25, pat=(0, 1, 2, 3, 2, 1), beats=4, bus='arp'):
        tones = list(c) + [p + 12 for p in c] + [p + 24 for p in c]
        for k in range(int(beats / step)):
            j = pat[k % len(pat)]
            if j is not None: s.syn(kind, beat + k * step, step * .8, tones[j], g * (1 if k % 4 == 0 else .75), .4 if k % 2 else -.4, bus)
    def drum(s, pat, beat, g=1., step=.25, pan=0., bus='drum'):
        for k, ch in enumerate(pat):
            if ch in KIT:
                s.put(bus, KIT[ch], beat + k * step, g * (.85 + .15 * (k % 4 == 0)), pan)
                if ch in 'kK': s.kicks.append(beat + k * step)
    def riser(s, beat, beats, g=.3):
        t = tt(beats * 60 / s.bpm); u = t / t[-1]; x = rng.standard_normal(len(t))
        y = (bp(x, 400, 2000) * (1 - u) + hp(x, 3000) * u) * u ** 2.5
        s.put('fx', y, beat, g)
    # soundfont note
    def inst(s, name, prog, vol=100, pan=64, rev=70):
        c = len(s.ch); c += c >= 9; s.ch[name] = (c, prog, vol, pan, rev); return name
    def n_(s, name, beat, dur, pitch, vel=70, hum=.012):
        for p in (pitch if isinstance(pitch, (list, tuple)) else [pitch]):
            s.ev.append((max(0, beat + s.R.uniform(-hum, hum)), dur, s.ch[name][0], int(p), int(max(1, min(127, vel + s.R.randint(-5, 5))))))
    def mel(s, name, beat, notes, vel=70, tr=0, k=1, leg=.97):
        for p, d in notes:
            if p is not None: s.n_(name, beat, d * k * leg, p + tr, vel)
            beat += d * k
        return beat
    def pick(s, name, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
        tones = list(c) + [p + 12 for p in c] + [p + 24 for p in c]
        for k in range(int(beats / step)): s.n_(name, beat + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)
    def midi(s, name):
        out = bytearray(b'\x00\xff\x51\x03' + int(60e6 / s.bpm).to_bytes(3, 'big'))
        for c, prog, vol, pan, rev in s.ch.values():
            out += bytes([0, 0xC0 | c, prog])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 10)): out += bytes([0, 0xB0 | c, cc, v])
        msgs = []
        for l in range(s.loops):
            for b, d, c, p, v in s.ev:
                o = b + l * s.bars * 4; t0 = int(o * TPB); t1 = max(t0 + 1, int((o + d) * TPB))
                msgs += [(t0, 1, bytes([0x90 | c, p, v])), (t1, 0, bytes([0x80 | c, p, 0]))]
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(int(5 * s.bpm / 60 * TPB)) + b'\xff\x2f\x00'
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
        open(mp, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-o', 'synth.reverb.room-size=0.85', '-o', 'synth.reverb.level=0.7', '-o', 'synth.polyphony=384', '-F', wp, SF2, mp], check=True)
        w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.
        buf = s.b('midi'); m = min(len(a), s.len); buf[:m] += a[:m]
    def echo(s, bus, beats=.75, fb=.35, n=4):
        x = s.b(bus); y = x.copy(); d = s.at(beats)
        for i in range(1, n + 1):
            src = x[:s.len - d * i] * fb ** i
            y[d * i:] += src[:, ::-1] if i % 2 else src
        s.bus[bus] = y
    def pump(s, bus, depth=.6):
        env = np.ones(s.len, np.float32); t = tt(.3); shape = 1 - depth * np.exp(-t * 10)
        for b in s.kicks:
            for l in range(s.loops):
                i = s.at(b) + l * s.n; m = min(len(t), s.len - i); env[i:i + m] = np.minimum(env[i:i + m], shape[:m])
        s.bus[bus] = s.b(bus) * env[:, None]
    def mix(s, name, levels, verb=2.2, wet=.2):
        """levels: relative loudness of each bus."""
        if s.ev: s.midi(name)
        out = np.zeros((s.len, 2)); dry = np.zeros((s.len, 2))
        for k, g in levels.items():
            if k not in s.bus: continue
            x = s.bus[k].astype(float); x = x / rms(x) * g * .05
            if k in ('drum', 'bass'): dry += x
            else: out += x
        return hall(out, verb, wet) + dry


def master(x, level=.12):
    x = hp(x, 32); x = x + .25 * hp(x, 4000)
    x = x / rms(x) * level
    return np.tanh(x * 1.1) / 1.1


def wav(path, a):
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()


LENS = {}
def out(name, s, mix, level=.11, kbps=64):
    # The second pass carries the first pass's tail, so it loops cleanly. Half a second of padding each side.
    n = s.n; seg = mix[n:2 * n]
    seg = master(np.concatenate([seg, seg, seg]), level)[n:2 * n]; pad = SR // 2
    wav(f'{WORK}/{name}_m.wav', np.concatenate([seg[-pad:], seg, seg[:pad]]))
    os.makedirs(f'{GAME}/assets/audio', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{GAME}/assets/audio/{name}.mp3'], check=True)
    LENS[name] = round(n / SR, 4); print(name, LENS[name], flush=True)


Q = {'': (0, 4, 7), 'm': (0, 3, 7), 'M7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), '7': (0, 4, 7, 10), '9': (0, 4, 7, 11, 14), 'm9': (0, 3, 7, 10, 14), 'add9': (0, 4, 7, 14), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), '5': (0, 7, 12), 'dim': (0, 3, 6), 'm6': (0, 3, 7, 9), '69': (0, 4, 9, 14)}
NOTE = {'C': 0, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
def prog(txt):
    """'C F:m G7' -> [(root midi near C3, chord tones voiced around middle C)]"""
    res = []
    for w in txt.split():
        r = w[:2] if len(w) > 1 and w[1] in 'b#' else w[:1]; q = Q[w[len(r):]]; pc = NOTE[r]
        root = 36 + pc if pc < 8 else 24 + pc
        base = 48 + pc if pc < 6 else 36 + pc
        res.append((root, [base + 12 + i for i in q]))
    return res
up = lambda c, k=12: [p + k for p in c]

# The jingle: up a sixth, a skip, and home. In C major over C Am F G.
JINGLE = [(72, .5), (76, .5), (81, 1), (79, .5), (76, 1), (None, .5), (76, .5), (79, .5), (84, 1.5), (81, 1), (None, .5),
          (77, .5), (81, .5), (84, 1), (86, 1), (84, 1), (83, 1.5), (79, .5), (79, 1.5), (None, .5)]
JINGLE2 = [(72, .5), (76, .5), (81, 1), (79, .5), (76, 1), (None, .5), (76, .5), (79, .5), (84, 1), (86, .5), (88, 1.5),
           (86, .5), (84, .5), (81, 1), (77, 1), (81, 1), (79, 1), (83, 1), (84, 2)]
JCH = 'C Am F G'
# The same shape in A minor.
SAD = [(69, .5), (72, .5), (77, 1), (76, .5), (72, 1), (None, .5), (72, .5), (76, .5), (81, 1.5), (79, 1), (None, .5),
       (74, .5), (77, .5), (81, 1), (83, 1), (81, 1), (80, 1.5), (76, .5), (76, 1.5), (None, .5)]
SCH = 'Am F Dm E'
# Violet's tune, plainer and slower, in F.
VIOLET = [(69, 1.5), (72, .5), (74, 2), (72, 1), (69, 1), (67, 2), (65, 1.5), (67, .5), (69, 1), (72, 1), (70, 3), (None, 1),
          (69, 1.5), (72, .5), (77, 2), (76, 1), (74, 1), (72, 2), (70, 1), (69, 1), (67, 1), (69, 1), (65, 3), (None, 1)]
VCH = 'F Am Dm Bb F C Gm F'


def four(s, b, g=1., fill=False):
    s.drum('k...k...k...k...', b, g); s.drum('....c.......c...', b, g * .7)
    s.drum('..o...o...o...o.', b, g * .35, pan=.2); s.drum('h.h.h.h.h.h.h.hh', b, g * .25, pan=-.2)
    if fill: s.drum('........s.s.ssss', b, g * .5)


def theme():
    s = Song(100, 20, 1); s.inst('str', SLOW, 100); s.inst('pno', PIANO, 100, 55); s.inst('gl', GLOCK, 80, 85)
    P = prog(JCH + ' ' + JCH + ' ' + JCH + ' Dm Bb F C ' + 'Am F C G')
    for i, (r, c) in enumerate(P):
        b = i * 4; big = 8 <= i < 16
        s.syn('pad', b, 4, c, .8); s.arp('pluck', b, c, .5, .5 if i < 4 else .25, (0, 2, 3, 4, 3, 2, 1, 2))
        s.syn('sub' if i < 8 else 'bass', b, 3.5 if i < 8 else .4, r, .8, bus='bass')
        if i >= 8:
            for k in range(1, 8): s.syn('bass', b + k * .5, .4, r + (12 if k % 2 else 0), .7, bus='bass')
        if 4 <= i < 8: s.drum('k.......k.......', b, .8); s.drum('....r.......r...', b, .6); s.drum('..h...h...h...h.', b, .4)
        if big: four(s, b, 1, i == 15); s.syn('super', b, 4, c, .5, bus='syn')
        if i >= 12: s.n_('str', b, 4, up(c, -12), 70)
        if i >= 16: s.pick('pno', b, up(c, -12), 50)
    s.riser(28, 4, .5)
    s.tune('glass', 0, JINGLE, .8); s.mel('gl', 16, JINGLE2, 60); s.tune('pluck', 16, JINGLE2, .8)
    s.tune('lead', 32, JINGLE, 1); s.tune('lead', 48, [(74, 1), (77, 1), (81, 2), (82, 1.5), (81, .5), (77, 2), (77, 1), (81, 1), (84, 2), (84, 1.5), (83, .5), (79, 2)], 1)
    s.mel('pno', 64, SAD[:11], 62); s.mel('pno', 72, [(72, 1), (76, 1), (79, 2), (74, 4)], 58)
    s.echo('arp'); s.echo('lead', .75, .25); s.pump('syn', .5)
    out('theme', s, s.mix('theme', {'syn': .8, 'arp': .6, 'lead': .9, 'bass': .8, 'drum': .8, 'midi': .6, 'fx': .1}))


def gloss():
    """Advertising: bright, bouncy, relentlessly pleased."""
    s = Song(112, 16, 2); s.inst('mar', MARIMBA, 100, 40); s.inst('gl', GLOCK, 80, 90); s.inst('pz', PIZZ, 90, 70)
    for i, (r, c) in enumerate(prog('D Bm G A ' * 2 + 'G A F#m Bm Em A D A')):
        b = i * 4
        s.drum('k.....k.k.......', b); s.drum('....c.......c...', b, .8); s.drum('h.h.h.h.h.h.h.h.', b, .35, pan=.3)
        for k, o in ((0, 0), (.75, 0), (1.5, 12), (2.5, 0), (3, 7), (3.5, 12)): s.syn('bass', b + k, .3, r + o, .8, bus='bass')
        for k in (.5, 1.5, 2.5, 3.5): s.syn('stab', b + k, .3, c, .5)
        s.pick('mar', b, c, 60, .5, (0, 2, 1, 3, 2, 4, 3, 2)); s.syn('pad', b, 4, c, .4)
    s.tune('chip', 0, JINGLE, .6, 2); s.mel('gl', 16, JINGLE2, 70, 2); s.tune('pluck', 16, JINGLE2, .9, 2)
    m = [(79, .5), (78, .5), (79, .5), (83, 1), (81, .5), (79, 1), (81, 1.5), (76, .5), (76, 2), (78, .5), (81, .5), (85, 1), (83, 1), (81, 1), (78, 3), (None, 1),
         (79, .5), (78, .5), (76, 1), (79, 1), (83, 1), (81, 1), (85, 1), (88, 2), (86, 1.5), (81, .5), (78, 2), (76, 2), (None, 2)]
    s.tune('lead', 32, m, .7); s.mel('pz', 32, m, 80, -12)
    s.echo('lead', .75, .2); s.pump('syn', .4)
    out('gloss', s, s.mix('gloss', {'syn': .7, 'lead': .7, 'bass': .9, 'drum': .8, 'midi': .7}, 1.4, .15))


def dance_track(name, chords, hook, seed, kind='stab', lead='lead', swing=False):
    """120 bpm in C, so it lines up with the dance game."""
    s = Song(120, 24, seed); P = prog(chords)
    for i in range(24):
        r, c = P[i % len(P)]; b = i * 4; brk = 12 <= i < 16
        if not brk:
            four(s, b, 1, i % 8 == 7)
            for k in range(4): s.syn('bass', b + k + .5, .4, r, 1, bus='bass')
            if swing:
                for k in (1.75, 3.75): s.syn('bass', b + k, .2, r + 12, .7, bus='bass')
            for k in ((0, .75, 1.5, 2.5, 3.25) if not swing else (.5, 1.25, 2, 2.75, 3.5)): s.syn(kind, b + k, .3, c, .6)
        else:
            s.syn('pad', b, 4, c, 1); s.syn('sub', b, 4, r, .6, bus='bass')
            if i == 15: s.drum('s.s.s.s.ssssssss', b, .6); s.riser(b - 4, 8, .5)
        s.arp('pluck', b, up(c), .4, .25, (0, 1, 2, 3, 4, 2, 3, 1) if i % 2 else (0, 2, 1, 3, 2, 4, 3, 5))
        if i >= 16: s.syn('super', b, 4, c, .5)
    for at in (16, 64, 80): s.tune(lead, at, hook, .9)
    s.tune('glass', 48, hook, .8)
    s.echo('arp', .75, .3); s.echo('lead', .75, .25); s.pump('syn', .65); s.pump('arp', .4)
    out(name, s, s.mix(name, {'syn': .9, 'arp': .5, 'lead': .8, 'bass': 1, 'drum': 1.1, 'fx': .1}, 1.6, .15), .13, 80)


def club(): dance_track('club', 'Am F C G', [(81, .75), (81, .75), (79, .5), (76, 1), (None, 1), (77, .75), (77, .75), (76, .5), (72, 1), (None, 1), (76, .75), (76, .75), (79, .5), (84, 1), (83, 1), (79, 1.5), (74, .5), (74, 1), (None, 1)], 3)
def party(): dance_track('party', 'F G Em Am', [(84, .5), (81, .5), (None, .5), (84, .5), (86, 1), (84, 1), (83, .5), (79, .5), (None, .5), (83, .5), (86, 2), (88, .5), (86, .5), (83, 1), (79, 1), (83, 1), (81, 2), (None, 1), (76, .5), (79, .5)], 4, 'keys', 'chip', True)


def bounce():
    s = Song(124, 16, 5)
    for i, (r, c) in enumerate(prog('Em C G D ' * 4)):
        b = i * 4
        s.drum('k..k..k...k..k..', b); s.drum('....s.......s..s', b, .7); s.drum('hhhhhhhhhhhhhhhh', b, .25)
        for k, o in ((0, 0), (.75, 12), (1.5, 0), (2.5, 12), (3.25, 7)): s.syn('bass', b + k, .35, r + o, .9, bus='bass')
        s.arp('chip', b, up(c), .35, .25, (0, 1, 2, 3, 4, 5, 4, 3)); s.syn('pad', b, 4, c, .5)
    h = [(76, .5), (None, .5), (79, .5), (83, 1), (81, .5), (79, 1), (76, .5), (None, .5), (79, .5), (84, 1), (83, .5), (79, 1), (74, .5), (79, .5), (83, 1), (86, 1), (83, 1), (81, 2), (78, 1), (None, 1)]
    for at in (16, 32, 48): s.tune('lead' if at != 32 else 'pluck', at, h, .9)
    s.echo('arp', .75, .3); s.pump('syn', .5)
    out('bounce', s, s.mix('bounce', {'syn': .6, 'arp': .5, 'lead': .8, 'bass': 1, 'drum': 1}, 1.4, .15), .12)


def fly():
    s = Song(108, 20, 6); s.inst('str', STR, 90)
    for i, (r, c) in enumerate(prog('F G Em Am F G C C Dm G Em Am F G Am G F G Em Am')):
        b = i * 4
        s.drum('k...k...k...k...', b, .9); s.drum('....s.......s...', b, .8); s.drum('h.h.h.h.h.h.h.h.', b, .3)
        if i % 4 == 3: s.drum('............ssss', b, .5)
        for k in range(8): s.syn('bass', b + k * .5, .4, r + (12 if k in (3, 7) else 0), .8, bus='bass')
        s.syn('super', b, 4, c, .5); s.arp('pluck', b, up(c), .45, .25, (0, 2, 4, 2, 3, 5, 3, 2))
        if i >= 8: s.n_('str', b, 4, c, 65)
    m = [(81, 1.5), (84, .5), (84, 2), (83, 1.5), (79, .5), (74, 2), (76, 1), (79, 1), (83, 1), (86, 1), (84, 3), (None, 1),
         (81, 1.5), (84, .5), (89, 2), (88, 1.5), (86, .5), (83, 2), (84, 1), (83, 1), (79, 1), (76, 1), (79, 3), (None, 1)]
    s.tune('lead', 32, [(77, 1.5), (81, .5), (86, 2), (83, 1.5), (79, .5), (74, 2), (76, 1), (79, 1), (83, 1), (86, 1), (84, 3), (None, 1)] + m[13:], .9)
    s.tune('glass', 0, m[:13], .8); s.tune('lead', 64, m[:13], .9)
    s.echo('arp', .75, .3); s.echo('lead', .75, .3); s.pump('syn', .6)
    out('fly', s, s.mix('fly', {'syn': .8, 'arp': .6, 'lead': .8, 'bass': .9, 'drum': .9, 'midi': .5}, 2.2, .2), .12)


def mall():
    """Muzak."""
    s = Song(96, 16, 7); s.inst('ep', EP, 100, 50); s.inst('vib', VIBES, 100, 80); s.inst('bs', FBASS, 100); s.inst('fl', FLUTE, 85, 70); s.inst('str', SLOW, 70)
    for i, (r, c) in enumerate(prog('F9 Em7 Dm9 C9 F9 Em7 Dm9 G7 BbM7 Am7 Gm7 C7 F9 Em7 Dm9 G7')):
        b = i * 4; v = c[1:]
        for k, d in ((0, 1.2), (1.5, .8), (3, .8)): s.n_('ep', b + k, d, v, 58)
        for k, o, d in ((0, 0, 1.4), (1.5, 7, .5), (2, 7, 1.4), (3.5, 12, .5)): s.n_('bs', b + k, d, r + o, 80)
        s.drum('k.....k.k.....k.', b, .6); s.drum('...r..r....r..r.', b, .6); s.drum('hhhhhhhhhhhhhhhh', b, .15, pan=.3)
        s.n_('str', b, 4, v, 40)
    s.mel('vib', 0, [(81, 1.5), (79, .5), (76, 2), (79, 1), (76, 1), (74, 2), (77, 1.5), (76, .5), (72, 1), (74, 1), (76, 4)], 70)
    s.mel('fl', 16, [(84, 1), (81, 1), (79, 2), (83, 1.5), (79, .5), (76, 2), (77, 1), (81, 1), (84, 2), (83, 3), (None, 1)], 62)
    s.mel('vib', 32, [(86, 1.5), (84, .5), (81, 2), (84, 1), (79, 1), (76, 2), (77, 1), (82, 1), (81, 1), (77, 1), (76, 4)], 70)
    s.mel('fl', 48, [(77, .5), (81, .5), (86, 1), (84, .5), (81, 1.5), (79, 4), (77, 1), (76, 1), (74, 2), (74, 2), (None, 2)], 60)
    out('mall', s, s.mix('mall', {'midi': 1, 'drum': .35}, 1.6, .15), .1)


def suburb():
    s = Song(92, 16, 8); s.inst('gtr', CLEAN, 95, 40); s.inst('ep', EP2, 95, 80); s.inst('bs', FBASS, 100); s.inst('fl', FLUTE, 80, 70)
    for i, (r, c) in enumerate(prog('Gadd9 Em7 CM7 Dsus Gadd9 Em7 CM7 D Em7 CM7 G D Em7 CM7 Am7 Dsus')):
        b = i * 4
        s.pick('gtr', b, up(c, -12), 55, .5, (0, 2, 3, 4, 5, 4, 3, 2)); s.n_('ep', b, 3.5, c, 50)
        s.n_('bs', b, 1.5, r, 75); s.n_('bs', b + 2.5, 1, r, 65)
        s.drum('k......k..k.....', b, .6); s.drum('....r.......r...', b, .6); s.drum('h.h.h.h.h.h.h.h.', b, .2)
    s.tune('glass', 16, JINGLE[:11], .6, -5); s.tune('glass', 24, [(76, 1), (79, 1), (84, 2), (81, 4)], .6)
    s.mel('fl', 32, [(79, 2), (78, 1), (76, 1), (76, 3), (74, 1), (74, 1), (79, 1), (83, 2), (81, 4), (83, 2), (81, 1), (79, 1), (79, 2), (76, 2), (76, 1), (79, 1), (81, 2), (81, 4)], 60)
    s.echo('lead', .75, .3)
    out('suburb', s, s.mix('suburb', {'midi': 1, 'drum': .35, 'lead': .4}), .1)


def play():
    s = Song(116, 16, 9); s.inst('pz', PIZZ, 105, 45); s.inst('mar', MARIMBA, 100, 85); s.inst('bs', FBASS, 100)
    for i, (r, c) in enumerate(prog('Am F C G Am F Dm E ' * 2)):
        b = i * 4
        for k, j in ((0, 0), (.75, 2), (1.5, 3), (2.5, 1), (3, 2), (3.5, 4)): s.n_('pz', b + k, .3, (c + up(c))[j], 80)
        s.pick('mar', b, up(c), 45, .5, (0, 2, 1, 2))
        for k, o in ((0, 0), (1.5, 0), (2, 7), (3, 12)): s.n_('bs', b + k, .4, r + o, 85)
        s.drum('k.....k...k.....', b, .7); s.drum('....c.......c...', b, .7); s.drum('h.hhh.h.h.hhh.h.', b, .25)
    m = [(81, .5), (None, .5), (81, .5), (84, .5), (83, 1), (81, 1), (77, .5), (None, .5), (77, .5), (81, .5), (79, 2), (76, .5), (79, .5), (84, 1), (83, .5), (84, .5), (86, 1), (83, 2), (None, 2)]
    s.tune('pluck', 16, m[:10] + [(77, .5), (81, .5), (86, 1), (84, 1), (81, 1), (80, 2), (None, 2)], 1)
    s.tune('chip', 32, m, .6); s.tune('pluck', 48, SAD, 1)
    s.echo('lead', .75, .2)
    out('play', s, s.mix('play', {'midi': 1, 'drum': .5, 'lead': .5}, 1.4, .15), .1)


def quiet():
    """Life without the feed: one guitar, one piano, a lot of air."""
    s = Song(66, 12, 10); s.inst('gtr', NYLON, 105, 50); s.inst('pno', PIANO, 95, 75); s.inst('vc', VC, 85, 64)
    for i, (r, c) in enumerate(prog('Dadd9 Bm7 GM7 Asus Dadd9 F#m7 GM7 A Em7 GM7 Dadd9 Asus')):
        b = i * 4; s.n_('gtr', b, 4, r + 12 if r < 40 else r, 60); s.pick('gtr', b, up(c, -12), 48, .5, (1, 2, 3, 4, 3, 2, 3, 4))
        if i >= 4: s.n_('vc', b, 4, r + 12, 45)
    s.mel('pno', 16, [(78, 2), (76, 1), (74, 1), (73, 3), (None, 1), (71, 1), (74, 1), (78, 2), (76, 4), (79, 2), (78, 1), (76, 1), (74, 3), (71, 1), (74, 1), (76, 1), (78, 2), (76, 4)], 55)
    out('quiet', s, s.mix('quiet', {'midi': 1}, 2.6, .25), .09)


def tender():
    s = Song(70, 16, 11); s.inst('pno', PIANO, 100, 58); s.inst('str', SLOW, 90, 64); s.inst('vc', VC, 95, 80); s.inst('fl', FLUTE, 80, 45)
    for i, (r, c) in enumerate(prog(VCH + ' ' + VCH)):
        b = i * 4; s.n_('pno', b, 4, r + 12 if r < 36 else r, 55); s.pick('pno', b, up(c, -12), 42, 1, (1, 2, 3, 4))
        s.syn('pad', b, 4, c, .5)
        if i >= 8: s.n_('str', b, 4, c, 55)
    s.mel('pno', 0, VIOLET, 66, 12); s.mel('vc', 32, VIOLET, 72, -12); s.mel('fl', 48, VIOLET[12:], 50, 12)
    out('tender', s, s.mix('tender', {'midi': 1, 'syn': .25}, 2.8, .25), .1)


def sad():
    s = Song(60, 12, 12); s.inst('pno', PIANO, 100, 58); s.inst('str', SLOW, 95); s.inst('vc', VC, 100, 80); s.inst('cb', CB, 85)
    for i, (r, c) in enumerate(prog(SCH + ' Am C F E Dm Am F E')):
        b = i * 4; s.n_('pno', b, 4, r + 12 if r < 36 else r, 55); s.pick('pno', b, up(c, -12), 40, 1, (0, 2, 3, 2))
        s.n_('str', b, 4, up(c, -12), 50 if i < 4 else 62); s.n_('cb', b, 4, r if r >= 28 else r + 12, 55)
    s.mel('pno', 0, SAD, 62)
    s.mel('vc', 16, [(57, 2), (60, 1), (64, 1), (64, 3), (62, 1), (60, 2), (57, 2), (56, 4), (57, 2), (62, 2), (60, 3), (59, 1), (57, 2), (60, 2), (59, 4)], 72)
    s.mel('pno', 32, [(77, 4), (76, 4), (72, 4), (71, 4)], 45)
    out('sad', s, s.mix('sad', {'midi': 1}, 3, .28), .1)


def end():
    """The jingle, alone and unhurried, finding its way to Violet's tune."""
    s = Song(58, 12, 13); s.inst('pno', PIANO, 100, 60); s.inst('str', SLOW, 85); s.inst('vc', VC, 90, 78)
    for i, (r, c) in enumerate(prog('C Am F G F Am Dm Bb F C Gm C')):
        b = i * 4; s.n_('pno', b, 4, r + 12 if r < 36 else r, 50); s.pick('pno', b, up(c, -12), 38, 1, (1, 2, 3, 2))
        if i >= 4: s.n_('str', b, 4, up(c, -12), 50)
    s.mel('pno', 0, JINGLE, 58); s.mel('vc', 16, VIOLET, 68, -12); s.mel('pno', 32, VIOLET[12:], 55, 12)
    out('end', s, s.mix('end', {'midi': 1}, 3, .3), .1)


def wonder():
    s = Song(76, 16, 14); s.inst('harp', HARP, 100, 40); s.inst('str', SLOW, 95); s.inst('ooh', OOH, 85, 70); s.inst('fl', FLUTE, 85, 75)
    for i, (r, c) in enumerate(prog('Dadd9 E Bm7 G Dadd9 E GM7 Asus ' * 2)):
        b = i * 4; s.pick('harp', b, c, 50, .5, (0, 2, 3, 4, 5, 4, 3, 2)); s.n_('str', b, 4, up(c, -12), 58); s.n_('ooh', b, 4, c, 45)
        s.syn('pad', b, 4, c, .6); s.syn('sub', b, 4, r, .5, bus='bass')
        s.arp('glass', b, up(c), .3, 1, (0, 2, 4, 3))
    m = [(78, 1.5), (81, .5), (86, 2), (83, 2), (80, 2), (81, 1.5), (83, .5), (85, 1), (86, 1), (83, 4), (81, 1), (86, 1), (90, 2), (88, 2), (83, 2), (86, 1.5), (85, .5), (83, 2), (81, 4)]
    s.mel('fl', 0, m, 62); s.mel('str', 32, m, 70, -12); s.tune('glass', 32, m, .5)
    s.echo('arp', 1.5, .35)
    out('wonder', s, s.mix('wonder', {'midi': 1, 'syn': .4, 'arp': .3, 'lead': .2, 'bass': .3}, 3.2, .3), .1)


def dream():
    s = Song(72, 12, 15); s.inst('mb', MBOX, 90, 80); s.inst('cel', CELESTA, 90, 45); s.inst('ooh', OOH, 80)
    for i, (r, c) in enumerate(prog('CM7 AbM7 CM7 AbM7 FM7 DbM7 CM7 BbM7 AbM7 FM7 DbM7 G7')):
        b = i * 4; s.syn('pad', b, 4, c, .8); s.syn('sub', b, 4, r, .5, bus='bass'); s.n_('ooh', b, 4, c[:3], 45)
        s.pick('cel', b, up(c), 45, .5, (0, 2, 1, 3, 4, 3, 5, 2))
    s.mel('mb', 0, [(76, .5), (79, .5), (84, 1), (83, 2), (84, 1), (80, 1), (79, 2), (76, .5), (79, .5), (84, 1), (86, 2), (87, 2), (84, 2)], 70)
    s.tune('glass', 16, [(81, 2), (79, 2), (80, 2), (77, 2), (79, 4), (77, 2), (74, 2)], .7)
    s.mel('mb', 32, [(75, 1), (79, 1), (84, 2), (81, 4), (80, 1), (77, 1), (73, 2), (74, 4)], 65)
    s.echo('lead', 1, .4)
    out('dream', s, s.mix('dream', {'midi': .9, 'syn': .7, 'lead': .4, 'bass': .3}, 3.5, .35), .1)


def mal():
    """Everything smeared: detuned chords that drift and a beat that forgets itself."""
    s = Song(70, 12, 16)
    for i, (r, c) in enumerate(prog('Ebm9 B9 Ebm9 Ab9 GbM7 D9 Ebm9 B9 Ab9 E9 GbM7 F7')):
        b = i * 4; s.syn('pad', b, 4, c, .8); s.syn('keys', b + .5, 3, up(c[1:]), .6, bus='arp'); s.syn('sub', b, 3.5, r, .7, bus='bass')
        for k in range(6):
            if s.R.random() < .6: s.syn('glass', b + s.R.randrange(16) / 4, 1, s.R.choice(c) + 12, .5, s.R.uniform(-.8, .8), 'lead')
        s.drum('k......k..k.....' if i % 2 else 'k.........k..k..', b, .6); s.drum('....r.......r..r', b, .5); s.drum('..h...h.h...h...', b, .3)
    s.echo('lead', .75, .5, 6)
    x = s.mix('mal', {'syn': 1, 'arp': .7, 'lead': .6, 'bass': .6, 'drum': .4}, 3.5, .35)
    # tape wobble, periodic over the loop
    t = np.arange(len(x)); w = (np.sin(2 * np.pi * t / s.n * 24) * 60 + np.sin(2 * np.pi * t / s.n * 96) * 12)
    x = np.stack([np.interp(t + w * (1 if c else .8), t, x[:, c]) for c in range(2)], 1)
    out('mal', s, x, .1)


def tense():
    s = Song(100, 16, 17); s.inst('str', STR, 95, 50); s.inst('trem', TREM, 80, 80); s.inst('vc', VC, 95, 70)
    for i, (r, c) in enumerate(prog('Dm Dm Bb A Dm Dm Gm A Bb Gm Dm A Bb Gm Eb A')):
        b = i * 4
        for k in range(8): s.syn('bass', b + k * .5, .3, r, .8 if k % 3 == 0 else .55, bus='bass')
        s.syn('dark', b, 4, c, .7); s.arp('pluck', b, c, .4, .5, (0, None, 2, 1, None, 2, 0, 3))
        s.drum('k..k......k.....', b, .7); s.drum('t.t.t.t.t.t.t.t.', b, .5, pan=.3); s.drum('........r.......', b, .5)
        if i >= 8: s.n_('trem', b, 4, up(c), 45)
        for k in (0, 1.5, 3): s.n_('str', b + k, .3, up(c, -12), 60)
    s.mel('vc', 32, [(58, 4), (58, 2), (57, 2), (57, 4), (61, 4), (62, 4), (62, 2), (58, 2), (58, 4), (57, 4)], 65)
    s.echo('arp', .75, .35)
    out('tense', s, s.mix('tense', {'syn': .7, 'arp': .5, 'bass': .8, 'drum': .5, 'midi': .8}), .1)


def dread():
    s = Song(60, 12, 18); s.inst('trem', TREM, 85, 40); s.inst('cb', CB, 100); s.inst('ch', CHOIR, 80, 80); s.inst('vc', VC, 95, 70)
    for i, (r, c) in enumerate(prog('Cm Cm Db Cm Ab F#dim Cm B Cm Db Ab G')):
        b = i * 4; s.syn('drone', b, 4, 36 if i % 4 != 3 else r, .8, bus='bass'); s.syn('dark', b, 4, c, .7)
        s.n_('trem', b, 4, [c[0] + 12, c[1] + 12, c[2] + 12 + (1 if i % 3 == 2 else 0)], 40); s.n_('cb', b, 4, r if r >= 28 else r + 12, 70)
        if i >= 4: s.n_('ch', b, 4, c, 45)
        if i % 2 == 0: s.drum('b', b, .8)
        s.drum('k..k............', b, .5); s.drum('k..k', b + 2, .4)
        s.syn('glass', b + 1.5, 1, c[2] + 12, .5, .5, 'lead'); s.syn('glass', b + 3, 1, c[1] + 13, .3, -.5, 'lead')
    s.mel('vc', 16, [(56, 4), (57, 4), (55, 4), (54, 4), (55, 3), (56, 1), (56, 4), (60, 4), (59, 4)], 65)
    s.echo('lead', 1.5, .4)
    out('dread', s, s.mix('dread', {'syn': .7, 'bass': .7, 'drum': .5, 'midi': 1, 'lead': .25}, 3.5, .3), .1)


def cold():
    """Hospital corridors: a monitor's pulse and very little warmth."""
    s = Song(80, 16, 19); s.inst('pno', PIANO, 95, 60); s.inst('str', SLOW, 85)
    for i, (r, c) in enumerate(prog('Esus2 Cadd9 Asus2 Bsus Esus2 Cadd9 Am9 Bsus ' * 2)):
        b = i * 4; s.syn('pad', b, 4, c, .7); s.syn('sub', b, 4, r, .5, bus='bass')
        for k in range(4): s.syn('glass', b + k, .2, 88, .25 if k == 0 else .12, bus='arp')
        s.arp('pluck', b, up(c), .2, .5, (0, None, 2, None, 1, None, 3, None), bus='lead')
        if i >= 8: s.n_('str', b, 4, up(c, -12), 45)
    s.mel('pno', 8, [(71, 2), (74, 2), (73, 4), (71, 4), (None, 4), (76, 2), (74, 2), (72, 4)], 50)
    s.mel('pno', 32, [(71, .5), (74, .5), (79, 1), (78, 2), (76, 4), (72, 2), (71, 2), (71, 4), (76, 2), (79, 2), (78, 4), (75, 4), (76, 4)], 52)
    s.echo('lead', .75, .4)
    out('cold', s, s.mix('cold', {'syn': .8, 'arp': .2, 'lead': .4, 'bass': .4, 'midi': .8}, 3, .3), .09)


def trailer():
    """Thirty seconds at 120 bpm: a glossy sell, a rush, a blackout, and the jingle alone."""
    s = Song(120, 15, 20, loops=1); s.inst('pno', PIANO, 110); s.inst('str', STR, 100); s.inst('gl', GLOCK, 90)
    P = prog('C Am F G C Am F G Am F G')
    for i, (r, c) in enumerate(P):
        b = i * 4
        if i < 2:
            s.syn('pad', b, 4, c, .8); s.arp('pluck', b, c, .6, .25, (0, 2, 3, 4)); s.drum('k.......k.......', b, .7); s.drum('....c.......c...', b, .6)
            s.syn('sub', b, 3.5, r, .7, bus='bass')
        else:
            four(s, b, 1.1, i in (5, 10))
            for k in range(8): s.syn('bass', b + k * .5, .4, r + (12 if k % 2 else 0), .9, bus='bass')
            s.syn('super', b, 4, c, .7); s.arp('pluck', b, up(c), .5, .25, (0, 2, 3, 4, 5, 4, 3, 2))
            for k in (0, .75, 1.5, 2.5, 3.25): s.syn('stab', b + k, .3, c, .6)
            if i >= 6: s.n_('str', b, 4, c, 85)
        if i in (2, 6): s.drum('b', b, 1)
    s.riser(4, 4, .6); s.riser(20, 4, .5); s.riser(40, 4, .7)
    s.tune('glass', 0, JINGLE[:11], 1); s.mel('gl', 0, JINGLE[:11], 70)
    s.tune('lead', 8, JINGLE, 1); s.tune('lead', 24, JINGLE2, 1); s.tune('lead', 40, [(83, 1), (86, 1), (91, 2)], 1)
    s.echo('arp', .75, .3); s.echo('lead', .75, .25); s.pump('syn', .6)
    x = s.mix('trailer', {'syn': .9, 'arp': .5, 'lead': 1, 'bass': 1, 'drum': 1.1, 'midi': .5, 'fx': .15}, 2, .18)
    cut = s.at(44); f = int(.25 * SR); x[cut:cut + f] *= np.linspace(1, 0, f)[:, None]; x[cut + f:] = 0
    e = Song(120, 15, 21, loops=1); e.inst('pno', PIANO, 110); e.inst('str', SLOW, 90)
    e.drum('b', 44, 1); e.syn('drone', 44, 6, 33, .8, bus='bass')
    e.mel('pno', 46, [(69, .5), (72, .5), (77, 1), (76, .5), (72, 1.5)], 80); e.n_('pno', 46, 4, [45, 57, 60, 64], 65)
    e.mel('pno', 50, [(72, .5), (76, .5), (81, 1), (79, .5), (76, 6)], 85); e.n_('pno', 50, 8, [41, 53, 60, 64, 69], 70); e.n_('str', 50, 8, [53, 60, 64, 69], 70)
    e.syn('glass', 52.5, 2, 88, .6, bus='lead'); e.drum('b', 52, .8)
    y = e.mix('trailer2', {'midi': 1, 'drum': .5, 'bass': .4, 'lead': .3}, 3, .3)
    z = (x / rms(x[:cut]) * .14 + y / rms(y[cut:cut + 6 * SR]) * .09)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(z, .16))


ALL = ['theme', 'gloss', 'club', 'party', 'bounce', 'fly', 'mall', 'suburb', 'play', 'quiet', 'tender', 'sad', 'end', 'wonder', 'dream', 'mal', 'tense', 'dread', 'cold']
if __name__ == '__main__':
    names = sys.argv[3:] or ALL
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/feed/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
