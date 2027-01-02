# Original score for The Three-Body Problem, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/three-body-problem/audio/music.py <soundfont.sf2> <work dir> [names...]
# Rendering helpers adapted from tests/hyperion/audio/music.py.
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/three-body-problem'))
SF2, WORK = sys.argv[1], sys.argv[2]
os.makedirs(WORK, exist_ok=True)
SR, TPB = 44100, 480
PIANO, CELESTA, GLOCK, ORGAN, NYLON, VLN, VC, CB, TREM, PIZZ, HARP, TIMP, STR, SLOW, CHOIR, OOH, TPT, TBN, TUBA, MTRPT, HORN, BRASS, OBOE, EH, BSN, CLAR, FLUTE, PAD, WARM, SWEEP, BASS, SAW, TAIKO, UPRIGHT = \
    0, 8, 9, 19, 24, 40, 42, 43, 44, 45, 46, 47, 48, 49, 52, 53, 56, 57, 58, 59, 60, 61, 68, 69, 70, 71, 73, 91, 89, 95, 38, 81, 116, 32


def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


class Score:
    def __init__(s, bpm, bars, seed=1, meter=4):
        s.bpm, s.bars, s.m, s.ev, s.ch, s.R = bpm, bars, meter, [], {}, random.Random(seed)
    def inst(s, name, prog, vol=100, pan=64, rev=80):
        c = 9 if prog is None else len([k for k in s.ch.values() if k[0] != 9])
        if prog is not None and c >= 9: c += 1
        s.ch[name] = (c, prog, vol, pan, rev); return name
    def n(s, name, beat, dur, pitch, vel=80, hum=0.015):
        if isinstance(pitch, (list, tuple)):
            for p in pitch: s.n(name, beat, dur, p, vel, hum)
            return
        b = max(0, beat + s.R.uniform(-hum, hum)); v = int(max(1, min(127, vel + s.R.randint(-5, 5))))
        s.ev.append((b, dur, s.ch[name][0], int(pitch), v))
    def mel(s, name, beat, notes, vel=80, tr=0, leg=0.97, k=1):
        for p, d in notes:
            if p is not None: s.n(name, beat, d * k * leg, p + tr, vel)
            beat += d * k
        return beat
    @property
    def sec(s): return s.bars * s.m * 60 / s.bpm
    def render(s, name, loops=2, tail=5):
        tempo = int(60e6 / s.bpm); out = bytearray(b'\x00\xff\x51\x03' + tempo.to_bytes(3, 'big'))
        for c, prog, vol, pan, rev in s.ch.values():
            if prog is not None: out += bytes([0, 0xC0 | c, prog])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 12)): out += bytes([0, 0xB0 | c, cc, v])
        msgs, L = [], s.bars * s.m
        for l in range(loops):
            for b, d, c, p, v in s.ev:
                t0 = int((b + l * L) * TPB); t1 = max(t0 + 1, int((b + l * L + d) * TPB))
                msgs.append((t0, 1, bytes([0x90 | c, p, v]))); msgs.append((t1, 0, bytes([0x80 | c, p, 0])))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(int(tail * s.bpm / 60 * TPB)) + b'\xff\x2f\x00'
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
        open(mp, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-o', 'synth.reverb.room-size=0.9', '-o', 'synth.reverb.level=0.8', '-o', 'synth.reverb.damp=0.4', '-o', 'synth.polyphony=512', '-F', wp, SF2, mp], check=True)
        w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.0
        return a


rng = np.random.default_rng(3)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)


def drum(f0=60, dec=0.7, slap=0.5, seed=0):
    r = np.random.default_rng(seed); n = int(SR * dec * 2.5); t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.8 * np.exp(-t * 30))) / SR
    body = np.sin(ph) * np.exp(-t / dec * 2.2) + 0.5 * np.sin(ph * 1.59) * np.exp(-t / dec * 4)
    nz = r.standard_normal(n)
    return np.tanh((body + bp(nz, 150, 1800) * np.exp(-t * 28) * slap * 2 + lp(nz, 400) * np.exp(-t * 9) * 1.5) * 1.4)


def hall(x, sec=2.6, wet=0.2):
    n = int(SR * sec); t = np.arange(n) / SR; out = x.copy()
    for c in range(2):
        ir = lp(rng.standard_normal(n), 5000) * np.exp(-t * 6.9 / sec); ir[:int(SR * 0.02)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += fftconvolve(x[:, c], ir)[:len(x)] * wet
    return out


class Perc:
    def __init__(s, score, loops=2):
        s.s, s.loops = score, loops; s.buf = np.zeros((int(SR * (score.sec * loops + 6)), 2))
        s.kit = {'lo': drum(50, 1.0, 0.5, 1), 'mid': drum(90, 0.5, 0.8, 2), 'hi': drum(150, 0.25, 1.0, 3)}
        t = np.arange(int(SR * 1.5)) / SR
        s.kit['anvil'] = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) * g for f, d, g in ((1250, 5, 1), (1873, 7, .7), (2790, 9, .6), (3640, 12, .4))) * 0.3
    def hit(s, k, beat, g=1.0, pan=0.0):
        smp = s.kit[k]
        for l in range(s.loops):
            i = int((beat + l * s.s.bars * s.s.m) * 60 / s.s.bpm * SR); m = min(len(smp), len(s.buf) - i)
            s.buf[i:i + m, 0] += smp[:m] * g * (1 - pan); s.buf[i:i + m, 1] += smp[:m] * g * (1 + pan)


def add(a, b, g=1.0):
    n = max(len(a), len(b)); o = np.zeros((n, 2)); o[:len(a)] += a; o[:len(b)] += b * g; return o


def master(x, level=0.13):
    x = hp(x, 38); x = x - 0.3 * lp(x, 140) + 0.2 * bp(x, 700, 3500) + 0.6 * hp(x, 3000)
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * level
    return np.tanh(x * 1.2) / 1.2 * 1.2


def wav(path, a):
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()


LENS = {}
def loop_out(name, s, mix, level=0.12, kbps=64):
    # The second pass carries the first pass's tail, so it loops cleanly. Half a second of padding each side.
    n = int(round(s.sec * SR)); seg = mix[n:2 * n]
    seg = master(np.concatenate([seg, seg, seg]), level)[n:2 * n]; pad = SR // 2
    wav(f'{WORK}/{name}_m.wav', np.concatenate([seg[-pad:], seg, seg[:pad]]))
    os.makedirs(f'{GAME}/assets/music', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{GAME}/assets/music/{name}.mp3'], check=True)
    LENS[name] = round(n / SR, 4); print(name, LENS[name], flush=True)



mn = lambda r: [r, r + 3, r + 7]
mj = lambda r: [r, r + 4, r + 7]
su = lambda r: [r, r + 2, r + 7]
s4 = lambda r: [r, r + 5, r + 7]
dim = lambda r: [r, r + 3, r + 6]
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
tp = lambda r: r if r < 53 else r - 12
# The three-body motif in D minor pentatonic: three rising calls, then a long fall. 32 beats.
MOTIF = [(62, 1), (69, 1), (72, 2), (74, 3), (72, 1), (69, 1.5), (67, .5), (65, 2), (62, 4),
         (65, 1), (72, 1), (74, 2), (77, 3), (74, 1), (72, 1.5), (69, .5), (67, 1), (69, 1), (62, 4)]
CALL = [(62, .5), (69, .5), (72, 3)]
Dm, Bb, Fm, Cm, Gm, Am, Amj = (50, mn), (46, mj), (53, mj), (48, mj), (43, mn), (45, mn), (45, mj)
PROG = [Dm, Bb, Fm, Cm, Dm, Gm, Bb, Am]
PENT = [0, 3, 5, 7, 10]
pent = lambda i, r=62: r + 12 * (i // 5) + PENT[i % 5]
def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
    tones = c + up(c) + up(c, 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)


def band(s, *names):
    T = {'str': (STR, 100, 50), 'slow': (SLOW, 100, 78), 'trem': (TREM, 90, 40), 'cb': (CB, 105, 70), 'vc': (VC, 105, 80), 'vln': (VLN, 100, 45), 'ch': (CHOIR, 95, 64),
         'ooh': (OOH, 90, 64), 'horn': (HORN, 100, 55), 'tbn': (TBN, 100, 75), 'harp': (HARP, 100, 35), 'timp': (TIMP, 105, 64), 'pno': (PIANO, 100, 60), 'fl': (FLUTE, 90, 70),
         'cel': (CELESTA, 95, 80), 'pizz': (PIZZ, 100, 50), 'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'cl': (CLAR, 95, 60), 'bsn': (BSN, 95, 70), 'eh': (EH, 95, 60),
         'glock': (GLOCK, 80, 80), 'bass': (BASS, 90, 64), 'dr': (None, 100, 64), 'gtr': (NYLON, 100, 45), 'oboe': (OBOE, 90, 70), 'vib': (11, 95, 50), 'mar': (12, 95, 70),
         'koto': (107, 105, 40), 'erhu': (110, 90, 75), 'shak': (77, 95, 80), 'bell': (14, 80, 60), 'halo': (94, 85, 64), 'bowed': (92, 85, 64), 'crys': (98, 80, 85), 'brass': (61, 95, 64), 'organ': (19, 80, 64), 'taiko': (116, 100, 64), 'tuba': (58, 95, 64), 'tpt': (56, 90, 60), 'new': (88, 80, 64)}
    for n in names: s.inst(n, *T[n])
    return s


def drone(s, f=55, g=.08, loops=2, seed=1):
    """Slow breathing sub drone, periodic over the loop."""
    L = s.sec; n = int(SR * L); t = np.arange(n) / SR; out = np.zeros((n, 2))
    for i, (m, a) in enumerate(((1, 1), (1.5, .5), (2, .4), (3, .15), (4.02, .08))):
        fr = round(f * m * L) / L; am = .6 + .4 * np.sin(2 * np.pi * (i + 1) * t / L + i + seed)
        for c in range(2): out[:, c] += np.sin(2 * np.pi * (fr + c / L) * t) * a * am
    return np.tile(out * g, (loops + 1, 1))


def air(s, lo=300, hi=1500, g=.05, loops=2, seed=2):
    L = s.sec; n = int(SR * L); r = np.random.default_rng(seed); x = bp(r.standard_normal((n * 2, 2)), lo, hi)[n:]
    t = np.arange(n) / SR; x *= (.5 + .5 * np.sin(2 * np.pi * 3 * t / L))[:, None]
    k = SR; x[:k] = x[:k] * np.linspace(0, 1, k)[:, None] + x[-k:] * np.linspace(1, 0, k)[:, None]
    return np.tile(x / (x.std() + 1e-9) * g, (loops + 1, 1))




def pulse(s, f=73.4, g=.05, every=1.0, loops=2, seed=0):
    """A soft radio pulse, three against the bar."""
    L = s.sec; n = int(SR * L); out = np.zeros((n, 2)); beat = 60 / s.bpm
    k = int(SR * .5); t = np.arange(k) / SR
    b = 0.; i = 0
    while b < s.bars * s.m - 1e-6:
        fr = f * (1, 1.5, 2)[i % 3]
        x = (np.sin(2 * np.pi * fr * t) + .3 * np.sin(2 * np.pi * fr * 2 * t)) * np.exp(-t * 9) * np.minimum(1, t * 200)
        j = (int(b * beat * SR) + np.arange(k)) % n; p = .3 * ((i % 3) - 1)
        out[j, 0] += x * (1 - p); out[j, 1] += x * (1 + p)
        b += every; i += 1
    return np.tile(out * g, (loops + 1, 1))


def gliss(s, name, b, i0, n=6, vel=60, step=.08, r=50):
    d = 1 if n > 0 else -1
    for k in range(abs(n)): s.n(name, b + k * step, 1.5, pent(i0 + k * d, r), vel - k * 2, .005)


def theme():
    s = band(Score(64, 16, 21), 'koto', 'slow', 'erhu', 'vc', 'cb', 'horn', 'ch', 'shak', 'timp', 'str'); P = Perc(s)
    for i in range(16):
        r, q = PROG[i % 8]; b, c = i * 4, q(r); big = i >= 8
        for k, o in enumerate((0, 4 / 3, 8 / 3)): s.n('koto', b + o, 1.5, up(c)[k], 58 - k * 5)
        s.n('slow', b, 4, up(c), 48 + big * 22); s.n('cb', b, 4, low(r), 55 + big * 20)
        if big:
            s.n('ch', b, 4, up(c), 62); s.n('timp', b, 1, tp(r), 75); P.hit('lo', b, .5)
            for k in range(8): s.n('str', b + k * .5, .4, c[[0, 2, 1, 2][k % 4]] + 12, 55)
    gliss(s, 'koto', 30.5, 3, 8, 55)
    s.mel('erhu', 0, MOTIF, 70); s.mel('horn', 32, MOTIF, 88, -12); s.mel('str', 32, MOTIF, 80); s.mel('vc', 32, MOTIF, 60, -12)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .3), 3.2, .28), .11)


def calm():
    s = band(Score(70, 16, 22), 'koto', 'pad', 'shak', 'cb', 'slow', 'pno')
    prog = [Fm, (48, su), Dm, Bb, Fm, Am, Bb, (48, s4)]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        arp(s, 'koto', b, up(c), 46, 1, (0, 2, 3, 4)); s.n('pad', b, 4, up(c), 48); s.n('cb', b, 3, low(r), 48)
        if i >= 8: s.n('slow', b, 4, up(c), 40)
        if i % 4 == 3: gliss(s, 'koto', b + 3, 5, 5, 40, .12)
    s.mel('shak', 8, [(72, 2), (74, 1), (77, 1), (77, 3), (None, 1), (74, 2), (72, 2), (69, 4), (None, 8)], 55)
    s.mel('pno', 32, [(69, 1), (72, 1), (77, 2), (76, 3), (72, 1), (74, 2), (77, 2), (72, 4), (69, 1), (72, 1), (77, 2), (79, 3), (76, 1), (74, 2), (70, 2), (72, 4)], 55)
    loop_out('calm', s, hall(s.render('calm'), 2.6, .24), .09)


def tense():
    s = band(Score(88, 16, 23), 'pizz', 'cb', 'trem', 'pno', 'vc', 'pad', 'mar'); P = Perc(s)
    prog = [Dm, Dm, Bb, Bb, Gm, Gm, Amj, Amj]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        for k in range(12): s.n('pizz', b + k / 3, .25, c[[0, 2, 1, 0, 2, 3][k % 6] % 3] + 12, 72 if k % 4 == 0 else 48)
        s.n('cb', b, 4, low(r), 65); s.n('trem', b, 4, up(c, 24)[1:], 34)
        P.hit('lo', b, .5); P.hit('lo', b + 1.5, .3); P.hit('hi', b + 3, .2, .4)
        if i % 4 == 3: s.mel('pno', b, CALL, 55)
    s.mel('vc', 32, MOTIF, 62, -12)
    loop_out('tense', s, hall(add(add(s.render('tense'), P.buf, .35), pulse(s, 293.7, .012, 4 / 3)), 2.4, .2), .1)


def dread():
    s = band(Score(52, 12, 24), 'cb', 'trem', 'slow', 'ch', 'bell', 'sw', 'vc', 'tbn', 'koto'); P = Perc(s)
    prog = [Dm, (51, mj), Dm, Bb, Dm, (49, dim), (51, mj), Dm, Gm, (51, mj), (49, dim), Amj]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 80); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 55)
        s.n('trem', b, 4, [c[1] + 12, c[2] + 12 + (i % 3 == 2)], 36)
        if i % 2 == 0: s.n('sw', b, 8, c, 50); P.hit('lo', b, .6)
        if i >= 6: s.n('ch', b, 4, up(c) if r < 50 else c, 45)
        if i % 3 == 1: s.n('bell', b + 1, 3, 62, 45)
        if i % 4 == 2: s.mel('koto', b + .5, CALL, 55)
    s.mel('tbn', 8, [(50, 3), (None, 1), (51, 3), (None, 1), (46, 4), (45, 4)], 55)
    s.mel('vc', 32, [(62, 1), (69, 1), (72, 2), (70, 4), (69, 3), (None, 1), (61, 4)], 65, -12)
    loop_out('dread', s, hall(add(add(s.render('dread'), P.buf, .35), drone(s, 73.4, .04)), 3.5, .3), .1)


def chase():
    s = band(Score(138, 24, 25), 'str', 'cb', 'vc', 'trem', 'tbn', 'horn', 'timp', 'ch', 'dr', 'koto'); P = Perc(s)
    prog = [Dm, Dm, Bb, Bb, Gm, Gm, Amj, Amj, Dm, Fm, Bb, Amj]
    for i in range(24):
        r, q = prog[i % 12]; b, c = i * 4, q(r)
        for k in range(16): s.n('str', b + k * .25, .2, c[[0, 2, 0, 1, 0, 2, 1, 2][k % 8]] + 12, 92 if k % 3 == 0 else 66)
        for k in range(8): s.n('vc', b + k * .5, .35, low(c[0]) + 12, 90 if k % 3 == 0 else 70)
        s.n('cb', b, 4, low(r), 90)
        for k, v in ((0, 110), (4 / 3, 90), (8 / 3, 100)): s.n('timp', b + k, .4, tp(r), v)
        P.hit('lo', b, .9); P.hit('mid', b + 4 / 3, .6, -.3); P.hit('mid', b + 8 / 3, .6, .3); P.hit('hi', b + 3.5, .5)
        for k in (0, 4 / 3, 8 / 3): s.n('tbn', b + k, .5, c, 85)
        if i >= 12: s.n('ch', b, 4, up(c), 80); s.n('trem', b, 4, up(c, 24) if r < 50 else up(c), 60)
        if i % 6 == 0: s.n('dr', b, 2, 49, 90)
    s.mel('horn', 48, MOTIF, 100, -12)
    loop_out('chase', s, hall(add(s.render('chase'), P.buf, .4), 2, .16), .12)


def mystery():
    s = band(Score(68, 16, 26), 'vib', 'pizz', 'pad', 'cb', 'cl', 'koto', 'slow', 'crys')
    prog = [Dm, (52, mj), Dm, Bb, Dm, (47, mn), Gm, Amj]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        arp(s, 'vib', b, up(c), 45, 2 / 3, (0, 2, 4, 1, 3, 5)) if i % 2 == 0 else arp(s, 'koto', b, up(c), 45, 1, (0, 2, 4, 5))
        s.n('pad', b, 4, c if r > 50 else up(c), 50); s.n('pizz', b, .5, low(r) + 12, 70); s.n('pizz', b + 2.5, .5, c[2], 55)
        if i >= 8: s.n('slow', b, 4, up(c), 45)
    s.mel('cl', 16, [(62, 1), (69, 1), (72, 2), (71, 4), (None, 4), (68, 2), (71, 2)], 58)
    s.mel('cl', 40, [(65, 2), (70, 2), (71, 3), (69, 1), (66, 4), (None, 4), (67, 2), (64, 2)], 58)
    loop_out('mystery', s, hall(add(s.render('mystery'), pulse(s, 587.3, .008, 2)), 3, .28), .09)


def wonder():
    s = band(Score(60, 12, 27), 'slow', 'ooh', 'ch', 'harp', 'horn', 'cb', 'crys', 'str')
    prog = [(50, mj), (52, mj), (47, mn), (43, mj), (50, mj), (52, mj), (54, mn), (43, mj), (46, mj), (48, mj), (50, mj), (45, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r); cc = c if r > 50 else up(c)
        s.n('slow', b, 4, cc + up(cc)[:2], 62); s.n('ooh', b, 4, up(cc)[:2], 50); s.n('cb', b, 4, low(r), 60)
        arp(s, 'harp', b, cc, 45, 1 / 3, (0, 2, 3, 1, 3, 4, 2, 4, 5, 3, 5, 6))
        if i >= 6: s.n('ch', b, 4, cc, 55)
        if i % 2: s.n('crys', b + 2, 2, cc[1] + 24, 40)
    s.mel('horn', 16, [(62, 1), (69, 1), (73, 2), (71, 4), (69, 2), (73, 2), (74, 4), (74, 2), (77, 2), (76, 4), (78, 4), (76, 4)], 68, -12)
    loop_out('wonder', s, hall(s.render('wonder'), 3.5, .3), .1)


def sad():
    s = band(Score(56, 12, 28), 'pno', 'erhu', 'slow', 'vc', 'koto')
    prog = [Dm, Bb, Fm, Cm, Gm, Dm, Bb, Amj, Dm, Gm, Bb, Dm]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 50); arp(s, 'pno', b, up(c) if r < 50 else c, 40, 1, (0, 2, 3, 2)); s.n('slow', b, 4, up(c), 40 + i * 2)
    s.mel('vc', 8, [(72, 3), (69, 1), (67, 4), (70, 2), (74, 2), (69, 4)], 68, -12)
    s.mel('erhu', 24, [(77, 2), (74, 2), (73, 4), (62, 1), (69, 1), (72, 2), (74, 3), (70, 1), (70, 2), (69, 2), (62, 4)], 62)
    loop_out('sad', s, hall(s.render('sad'), 3.2, .3), .09)


def tender():
    s = band(Score(62, 16, 29), 'pno', 'vln', 'slow', 'vc', 'koto', 'fl')
    prog = [Fm, Cm, Dm, Bb, Fm, Am, Bb, Cm]
    mel = [(65, 1), (72, 1), (74, 2), (72, 3), (67, 1), (69, 1), (74, 1), (77, 2), (74, 4), (65, 1), (72, 1), (77, 2), (76, 3), (72, 1), (74, 1.5), (72, .5), (70, 1), (69, 1), (67, 4)]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r); cc = c if r > 50 else up(c)
        arp(s, 'pno', b, cc, 42, .5, (0, 2, 3, 4, 3, 2, 3, 2)); s.n('pno', b, 4, low(r), 50)
        s.n('slow', b, 4, cc, 42 + (i >= 8) * 14)
        if i >= 8: s.n('vc', b, 4, low(r) + 12, 55)
        if i % 4 == 0: gliss(s, 'koto', b, 5, 5, 40, .1)
    s.mel('fl', 0, mel, 58); s.mel('vln', 32, mel, 72)
    loop_out('tender', s, hall(s.render('tender'), 2.8, .25), .1)


def whimsy():
    s = band(Score(112, 20, 30), 'pizz', 'cl', 'bsn', 'glock', 'mar', 'koto', 'oboe')
    prog = [(53, mj), (48, mj), (50, mn), (46, mj), (53, mj), (43, mn), (48, mj), (53, mj), (46, mj), (48, mj)]
    for i in range(20):
        r, q = prog[i % 10]; b, c = i * 4, q(r); cc = c if r > 50 else up(c)
        for k in (0, 2): s.n('pizz', b + k, .4, low(r) + 12 + (7 if k else 0), 80)
        for k in (1, 3): s.n('pizz', b + k, .3, cc[1:], 60)
        if i >= 10: arp(s, 'mar', b, cc, 48, .5, (0, 2, 1, 3, 2, 4, 3, 1))
        if i % 5 == 4: gliss(s, 'koto', b + 3, 6, 6, 50, .1)
    m = [(72, .5), (74, .5), (77, 1), (None, .5), (74, .5), (72, 1), (67, 1), (72, 1), (74, 2), (74, .5), (77, .5), (81, 1), (79, .5), (77, .5), (74, 1), (70, 3), (None, 1),
         (69, .5), (72, .5), (77, 1), (81, 1), (79, 1), (79, 1.5), (77, .5), (74, 2), (72, 1), (74, 1), (76, 1), (79, 1), (77, 3), (None, 1), (74, 2), (77, 2), (76, 2), (72, 2)]
    s.mel('cl', 0, m, 70, 0, .7); s.mel('oboe', 40, m, 68, 0, .8); s.mel('bsn', 40, m, 60, -12, .6)
    loop_out('whimsy', s, hall(s.render('whimsy'), 1.8, .18), .09)


def void():
    s = band(Score(48, 10, 31), 'cb', 'halo', 'pno', 'ooh', 'trem', 'vc', 'crys')
    for i in range(10):
        b = i * 4; r = [50, 50, 51, 50, 46, 46, 50, 49, 50, 45][i]
        s.n('cb', b, 4, low(r), 60)
        if i % 2 == 0: s.n('halo', b, 8, [r + 12, r + 19], 45); s.n('ooh', b, 8, [r + 12, r + 15], 35)
        if i % 3 == 0: s.mel('pno', b + .5, [(74, .5), (81, .5), (84, 3)], 38)
        if i >= 5: s.n('trem', b, 4, [r + 24, r + 25], 28)
    s.mel('vc', 20, [(50, 4), (51, 4), (50, 6), (None, 6)], 50)
    loop_out('void', s, hall(add(add(add(s.render('void'), drone(s, 73.4, .05)), air(s, 200, 900, .012)), pulse(s, 880, .006, 4 / 3)), 4, .35), .08)


def ancient():
    """The old world inside the game: zither, bamboo flute, bronze bells and war drums."""
    s = band(Score(72, 16, 32), 'koto', 'shak', 'erhu', 'bell', 'slow', 'cb', 'taiko', 'vc', 'ooh'); P = Perc(s)
    prog = [(50, su), (50, mn), (48, su), (50, mn), (53, su), (55, su), (48, mj), (50, mn)]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 60); s.n('slow', b, 4, [c[0] + 12, c[2] + 12] if r < 52 else [c[0], c[2]], 45)
        for k, o in enumerate((0, 1, 1.5, 2.5, 3)): s.n('koto', b + o, 1, pent([0, 3, 4, 5, 3][(k + i) % 5] + (i % 4 == 2) * -1, 50), 62 if k == 0 else 48)
        s.n('taiko', b, 1, 43, 80); P.hit('lo', b, .5)
        if i % 2: P.hit('mid', b + 2.5, .35, -.3); P.hit('mid', b + 3, .4, .3)
        if i % 4 == 0: s.n('bell', b, 4, 62, 55)
        if i >= 8: s.n('ooh', b, 4, [c[0] + 12, c[2] + 12], 40)
    gliss(s, 'koto', 14.8, 4, 10, 60, .1)
    s.mel('shak', 4, [(69, 3), (72, 1), (74, 2), (72, 1), (69, 1), (67, 4), (None, 4), (72, 2), (74, 1), (77, 1), (79, 3), (77, 1), (74, 4)], 65)
    s.mel('erhu', 32, MOTIF, 70)
    loop_out('ancient', s, hall(add(s.render('ancient'), P.buf, .35), 3.2, .3), .1)


def epic():
    s = band(Score(76, 16, 33), 'str', 'slow', 'ch', 'horn', 'tbn', 'tuba', 'cb', 'vc', 'timp', 'dr', 'tpt', 'vln'); P = Perc(s)
    prog = [Dm, Bb, Gm, Amj, Dm, Fm, Cm, Amj]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r); cc = c if r > 50 else up(c)
        s.n('slow', b, 4, cc + up(cc), 80); s.n('cb', b, 4, low(r), 95); s.n('tuba', b, 4, low(r), 75); s.n('ch', b, 4, cc, 80 + (i >= 8) * 15)
        for k in range(8): s.n('vc', b + k * .5, .4, low(r) + 12 + (7 if k % 3 == 2 else 0), 90 if k % 3 == 0 else 72)
        for k, v in ((0, 115), (4 / 3, 90), (8 / 3, 100)): s.n('timp', b + k, .5, tp(r), v); P.hit('lo' if k == 0 else 'mid', b + k, .8 if k == 0 else .5)
        for k in (0, 8 / 3): s.n('tbn', b + k, 1, c, 85)
        if i % 4 == 0: s.n('dr', b, 2, 49, 100)
    s.mel('horn', 0, MOTIF, 100, -12); s.mel('horn', 32, MOTIF, 110, -12); s.mel('tpt', 32, MOTIF, 90); s.mel('vln', 32, MOTIF, 90, 12)
    loop_out('epic', s, hall(add(s.render('epic'), P.buf, .38), 3, .25), .12)


def ascent():
    s = band(Score(86, 20, 34), 'str', 'slow', 'ch', 'ooh', 'horn', 'vln', 'cb', 'vc', 'harp', 'timp', 'tbn', 'dr'); P = Perc(s)
    prog = [Bb, Cm, Dm, Fm, Bb, Cm, Am, Dm, Gm, Amj]
    for i in range(20):
        r, q = prog[i % 10]; b, c = i * 4, q(r); v = 60 + min(i, 10) * 3; cc = c if r > 50 else up(c)
        s.n('slow', b, 4, cc + up(cc)[:2], v); s.n('cb', b, 4, low(r), v + 10)
        arp(s, 'harp', b, cc, 55, 1 / 3, (0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1))
        s.n('ooh' if i < 10 else 'ch', b, 4, cc, v)
        if i >= 4:
            for k in range(8): s.n('vc', b + k * .5, .4, c[[0, 2, 1, 2][k % 4]], v + 5)
            s.n('timp', b, 1, tp(r), v + 15); P.hit('lo', b, .6)
        if i >= 10: s.n('tbn', b, 4, c, 75); P.hit('mid', b + 2.5, .5)
        if i == 10: s.n('dr', b, 2, 49, 100)
    mel = [(62, 1), (70, 1), (74, 2), (72, 3), (67, 1), (69, 1), (74, 1), (77, 2), (77, 4), (74, 1), (77, 1), (82, 2), (79, 3), (76, 1), (76, 2), (72, 2), (74, 4), (74, 2), (70, 2), (73, 4)]
    s.mel('horn', 0, mel, 80, -12); s.mel('horn', 40, mel, 105, -12); s.mel('str', 40, mel, 100); s.mel('vln', 40, mel, 85)
    loop_out('ascent', s, hall(add(s.render('ascent'), P.buf, .35), 3, .25), .12)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars."""
    s = band(Score(120, 15, 35), 'str', 'slow', 'trem', 'cb', 'vc', 'vln', 'ch', 'ooh', 'horn', 'tbn', 'timp', 'koto', 'dr', 'bell'); P = Perc(s, 1)
    prog = [Dm, Bb, Dm, Bb, Dm, Bb, Fm, Cm, Dm, Gm, Bb, Am, Bb, Dm, Dm]
    for i, (r, q) in enumerate(prog[:13]):
        b, c = i * 4, q(r); cc = c if r > 50 else up(c)
        s.n('cb', b, 4, low(r), 95); s.n('slow', b, 4, cc, 60 + i * 3)
        if i < 4:
            arp(s, 'koto', b, cc, 65, 2 / 3, (0, 2, 3, 4, 3, 2)); P.hit('lo', b, .7)
            if i >= 2: s.n('trem', b, 4, up(cc), 50)
        else:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105 if k % 3 == 0 else 85)
            for k, v in ((0, 120), (4 / 3, 100), (8 / 3, 110)): s.n('timp', b + k, .4, tp(r), v)
            P.hit('lo', b, 1); P.hit('lo', b + 4 / 3, .7); P.hit('mid', b + 8 / 3, .7, -.3); P.hit('hi', b + 3.5, .6)
            for k in (0, 4 / 3, 8 / 3): s.n('tbn', b + k, .6, c, 95)
            s.n('trem', b, 4, cc, 70)
        if i >= 8: s.n('ch', b, 4, cc, 105)
        if i in (4, 8, 12): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('ooh', 0, MOTIF[:9], 80); s.n('bell', 0, 4, 62, 80)
    s.mel('horn', 16, MOTIF, 110, -12); s.mel('str', 16, MOTIF, 100); s.mel('vln', 32, MOTIF[9:], 100, 12)
    s.mel('horn', 48, [(82, 2), (81, 2), (86, 7)], 118, -12); s.mel('str', 48, [(82, 2), (81, 2), (86, 7)], 115)
    c = mn(50)
    s.n('str', 52, 7, c + up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('cb', 52, 7, 38, 120); s.n('bell', 52, 7, 62, 120)
    s.n('dr', 52, 4, 49, 127); P.hit('lo', 52, 1.5); P.hit('anvil', 52, .6)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'calm', 'tense', 'dread', 'chase', 'mystery', 'wonder', 'sad', 'tender', 'whimsy', 'void', 'ascent', 'ancient', 'epic', 'trailer']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/three-body-problem/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
