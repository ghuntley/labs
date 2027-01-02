# Original score for Blindsight, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/blindsight/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/blindsight'))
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
    x = hp(x, 32); x = x - 0.15 * lp(x, 120) + 0.2 * bp(x, 700, 3500) + 0.6 * hp(x, 3000)
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * level
    return np.tanh(x * 1.2) / 1.2 * 1.2


def wav(path, a):
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()


LENS = {}
def loop_out(name, s, mix, level=0.12, kbps=56):
    # The second pass carries the first pass's tail, so it loops cleanly. Half a second of padding each side.
    n = int(round(s.sec * SR)); seg = mix[n:2 * n]
    seg = master(np.concatenate([seg, seg, seg]), level)[n:2 * n]; pad = SR // 2
    wav(f'{WORK}/{name}_m.wav', np.concatenate([seg[-pad:], seg, seg[:pad]]))
    os.makedirs(f'{GAME}/assets/audio', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{GAME}/assets/audio/{name}.mp3'], check=True)
    LENS[name] = round(n / SR, 4); print(name, LENS[name], flush=True)


mn = lambda r: [r, r + 3, r + 7]
mj = lambda r: [r, r + 4, r + 7]
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
C, D, E, F, G, A, Bb, B = 48, 50, 52, 53, 55, 57, 58, 59

BOX, VIB, MAR, BELLS, CRYSTAL, HALO, ENG = 10, 11, 12, 14, 98, 94, 69
Eb, Ab, Fs = 51, 56, 54


def ens(s, *names):
    K = {'str': (STR, 100, 50), 'slow': (SLOW, 100, 78), 'trem': (TREM, 90, 40), 'cb': (CB, 105, 70), 'vc': (VC, 105, 80), 'vln': (VLN, 100, 45), 'ch': (CHOIR, 95, 64), 'ooh': (OOH, 90, 64),
         'horn': (HORN, 105, 55), 'tbn': (TBN, 100, 75), 'harp': (HARP, 100, 35), 'timp': (TIMP, 105, 64), 'pno': (PIANO, 105, 60), 'fl': (FLUTE, 95, 70), 'dr': (None, 100, 64),
         'cel': (CELESTA, 95, 85), 'glock': (GLOCK, 80, 90), 'cl': (CLAR, 95, 50), 'ob': (OBOE, 90, 70), 'bsn': (BSN, 95, 60), 'pizz': (PIZZ, 105, 45), 'gtr': (NYLON, 100, 40),
         'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'halo': (HALO, 85, 64), 'box': (BOX, 90, 80), 'vib': (VIB, 90, 40), 'mar': (MAR, 100, 60), 'bells': (BELLS, 80, 70), 'eng': (ENG, 95, 60), 'cry': (CRYSTAL, 75, 90), 'bass': (BASS, 95, 64), 'saw': (SAW, 70, 64), 'ep': (4, 95, 55), 'bow': (92, 85, 64), 'rain': (96, 70, 40), 'sci': (103, 70, 80), 'atm': (99, 80, 64), 'syn': (50, 85, 70), 'brass': (BRASS, 95, 64), 'tuba': (TUBA, 100, 64)}
    for n in names: s.inst(n, *K[n])
    return s



hz = lambda m: 440 * 2 ** ((m - 69) / 12)


class Bed:
    """Synthesised layers that loop exactly with the score."""
    def __init__(s, score, loops=2):
        s.s, s.loops, s.n = score, loops, int(round(score.sec * SR)); s.t = np.arange(s.n) / SR; s.x = np.zeros((s.n, 2)); s.r = np.random.default_rng(score.R.randint(0, 9999))
    def q(s, f): return max(1, round(f * s.s.sec)) / s.s.sec  # a whole number of cycles per loop
    def lfo(s, cycles, ph=0): return np.sin(2 * np.pi * cycles * s.t / s.s.sec + ph)
    def drone(s, m, g=0.3, bright=600, cyc=2, det=0.004):
        for c in range(2):
            o = np.zeros(s.n)
            for k, d in enumerate((-det, 0, det * 1.3)):
                f = s.q(hz(m) * (1 + d + c * 0.0013)); ph = (s.t * f + k * 0.31) % 1; o += 2 * ph - 1
            o = lp(np.tile(o, 2), bright)[s.n:]
            s.x[:, c] += o * g * (0.65 + 0.35 * s.lfo(cyc, c * 1.3))
    def sub(s, m, g=0.3): s.x += (np.sin(2 * np.pi * s.q(hz(m)) * s.t) * g * (0.8 + 0.2 * s.lfo(3)))[:, None]
    def air(s, lo=300, hi=2000, g=0.1, cyc=3):
        for c in range(2):
            nz = s.r.standard_normal(s.n); o = bp(np.tile(nz, 2), lo, hi)[s.n:]; o /= o.std()
            s.x[:, c] += o * g * (0.55 + 0.45 * s.lfo(cyc, c * 2))
    def put(s, smp, beat, g=1, pan=0):
        i = int(beat * 60 / s.s.bpm * SR) % s.n; idx = (i + np.arange(len(smp))) % s.n
        np.add.at(s.x[:, 0], idx, smp * g * (1 - pan)); np.add.at(s.x[:, 1], idx, smp * g * (1 + pan))
    def pulse(s, m, beat, dur=0.2, g=0.3, cut=900, pan=0):
        t = np.arange(int(SR * dur * 2)) / SR; f = hz(m); o = (2 * ((t * f) % 1) - 1) + (2 * ((t * f * 1.006) % 1) - 1) * 0.7
        s.put(lp(o, cut) * np.exp(-t / dur * 2.5) * np.minimum(1, t * 300), beat, g, pan)
    def ping(s, m, beat, g=0.1, pan=0, dec=1.5):
        t = np.arange(int(SR * dec * 3)) / SR; f = hz(m)
        o = np.sin(2 * np.pi * f * t + 1.5 * np.sin(2 * np.pi * f * 3.51 * t) * np.exp(-t * 3)) * np.exp(-t / dec) * np.minimum(1, t * 200)
        s.put(o, beat, g, pan)
    def click(s, beat, g=0.2, pan=0, f=3000):
        t = np.arange(int(SR * 0.06)) / SR; s.put(bp(s.r.standard_normal(len(t)), f * 0.7, f * 1.4) * np.exp(-t * 90) * 3, beat, g, pan)
    def braam(s, m, beat, g=0.5, dur=3.0):
        t = np.arange(int(SR * dur)) / SR; f = hz(m); o = sum(2 * ((t * f * d + d) % 1) - 1 for d in (0.995, 1, 1.007, 2.003, 1.498))
        e = np.exp(-t * 1.3) * np.minimum(1, t * 20); o = np.tanh(o * 0.8)
        s.put((lp(o, 1800) * np.exp(-t * 3) + lp(o, 300)) * e, beat, g)
    def out(s): return np.tile(s.x, (s.loops, 1))


# Siri's motif in D minor: a rising fifth that falls back by a semitone and never resolves.
MOTIF = [(62, 1.5), (69, 2.5), (68, 2), (65, 2), (64, 1.5), (62, 2.5), (None, 4)]
MOTIF2 = [(62, 1.5), (69, 2.5), (70, 2), (69, 2), (65, 1.5), (67, 2.5), (64, 4)]
PROG = [(D, [0, 3, 7, 14]), (Bb - 12, [0, 4, 7, 11]), (G - 12, [0, 3, 7, 14]), (A - 12, [0, 5, 7, 10])]
chd = lambda i, P=PROG: [P[i % len(P)][0] + k for k in P[i % len(P)][1]]


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        s.n(inst, beat + i * step, max(step * 1.8, .6), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def done(name, s, bed=None, g=1.0, perc=None, pg=.3, sec=3.2, wet=.3, level=.1):
    a = s.render(name)
    if bed: a = add(a, bed.out(), g)
    if perc: a = add(a, perc.buf, pg)
    loop_out(name, s, hall(a, sec, wet), level)


def theme():
    s = ens(Score(72, 16, 1), 'slow', 'str', 'cb', 'vc', 'ch', 'horn', 'pno', 'tbn', 'timp', 'bow'); B_ = Bed(s); P = Perc(s)
    B_.drone(38, .12, 400); B_.sub(26, .12)
    for i in range(8):
        b, c = i * 8, chd(i); r = c[0]
        s.n('cb', b, 8, low(r), 75); s.n('slow', b, 8, up(c), 55 + i * 4); s.n('bow', b, 8, c, 50)
        for k in range(16): B_.pulse(c[[0, 2, 1, 3][k % 4]] + (12 if k % 8 > 5 else 0), b + k * .5, .25, .07 + i * .008, 700 + i * 120, (k % 2 - .5) * .6)
        if i >= 2: s.n('ch', b, 8, up(c[:3]), 50 + i * 4)
        if i >= 4: s.n('timp', b, 2, low(r) + 12, 75); P.hit('lo', b, .7); P.hit('lo', b + 3.5, .4); P.hit('lo', b + 6, .5)
    s.mel('pno', 0, MOTIF, 70, 12); s.mel('vc', 16, MOTIF2, 80, -12); s.mel('horn', 32, MOTIF, 85, -12); s.mel('str', 32, MOTIF, 75, 12)
    s.mel('horn', 48, MOTIF2, 92, -12); s.mel('str', 48, MOTIF2, 85, 12); s.n('tbn', 56, 8, chd(3)[:3], 70)
    done('theme', s, B_, 1, P, .3, 3.6, .3, .12)


def memory():
    s = ens(Score(66, 12, 2), 'pno', 'slow', 'vc', 'vib', 'pad'); B_ = Bed(s); B_.air(400, 1500, .012)
    P_ = [(A - 12, [0, 7, 10, 15]), (F - 12, [0, 7, 11, 16]), (C, [0, 7, 11, 14]), (G - 12, [0, 7, 9, 14])]
    for i in range(12):
        b, c = i * 4, chd(i, P_)
        s.n('pno', b, 4, c[0], 48); arp(s, 'pno', b, up(c), 40, 1, (0, 2, 1, 3)); s.n('slow', b, 4, up(c[1:]), 40); s.n('pad', b, 4, c, 40)
        if i % 4 == 3: s.n('vib', b + 2.5, 2, c[3] + 24, 38)
    s.mel('pno', 16, MOTIF, 58, 7); s.mel('vc', 32, [(57, 4), (57, 4), (55, 4), (55, 4)], 55); s.mel('pno', 32, [(76, 2), (74, 2), (72, 4), (74, 2), (71, 2), (71, 4)], 50)
    done('memory', s, B_, sec=3.4, wet=.32, level=.09)


def void():
    s = ens(Score(50, 8, 3), 'halo', 'bow', 'ooh', 'cry'); B_ = Bed(s)
    B_.drone(33, .2, 300, 2); B_.sub(21 + 12, .1); B_.air(200, 900, .03, 2); B_.air(3000, 6000, .006, 5)
    for i, r in enumerate([45, 46, 45, 43]):
        b = i * 8; c = [r + 12, r + 19, r + 26]
        s.n('bow', b, 8, c, 55); s.n('halo', b, 8, up(c[1:]), 45)
        if i % 2: s.n('ooh', b, 8, [r + 24, r + 31], 40)
    for k in range(9): B_.ping(s.R.choice([81, 84, 86, 88, 93]), s.R.uniform(0, 32), .05, s.R.uniform(-.7, .7), 2)
    done('void', s, B_, sec=4.5, wet=.45, level=.08)


def ship():
    s = ens(Score(80, 16, 4), 'pad', 'slow', 'cb', 'vib', 'vc', 'atm'); B_ = Bed(s)
    B_.drone(40, .1, 350, 4); B_.air(150, 500, .03, 4)
    P_ = [(E - 12, [0, 7, 10, 15]), (C, [0, 7, 11, 14]), (A - 12, [0, 7, 10, 14]), (B - 12, [0, 7, 10, 17])]
    for i in range(8):
        b, c = i * 8, chd(i, P_)
        s.n('pad', b, 8, up(c), 50); s.n('slow', b, 8, up(c[1:]), 42); s.n('cb', b, 8, c[0], 55)
        for k in range(16):
            if k % 3 != 2: B_.pulse(c[[0, 1, 3, 2, 1][k % 5]] + 12, b + k * .5, .18, .05, 1100, (k % 4 - 1.5) * .3)
        if i % 2: s.n('vib', b + 3, 3, c[3] + 24, 40); s.n('vib', b + 5.5, 3, c[2] + 24, 36)
    s.mel('vc', 32, MOTIF, 55, -10)
    done('ship', s, B_, sec=3.2, wet=.3, level=.085)


def cosmos():
    s = ens(Score(60, 12, 5), 'ch', 'ooh', 'slow', 'cb', 'horn', 'halo', 'cel', 'timp', 'str'); B_ = Bed(s); B_.sub(26, .1); B_.air(2000, 7000, .008, 3)
    P_ = [(D, [0, 7, 14, 16]), (C, [0, 7, 14, 16]), (Bb - 12, [0, 7, 14, 18]), (A - 12, [0, 7, 14, 17]), (G - 12, [0, 7, 11, 18]), (F - 12, [0, 7, 14, 16])]
    for i in range(12):
        b, c = i * 4, chd(i // 2, P_)
        if i % 2 == 0:
            s.n('cb', b, 8, low(c[0]), 75); s.n('slow', b, 8, up(c), 62); s.n('ch', b, 8, [c[1] + 12, c[3], c[0] + 24], 62); s.n('halo', b, 8, up(c[1:], 24), 45); s.n('timp', b, 2, low(c[0]) + 12, 55)
        arp(s, 'cel', b, up(c, 24), 38, .5, (0, 2, 1, 3, 2, 4, 3, 1))
    s.mel('horn', 16, MOTIF, 75, -12); s.mel('str', 32, MOTIF2, 75, 12); s.mel('horn', 32, MOTIF2, 70, -12)
    done('cosmos', s, B_, sec=4, wet=.35, level=.11)


def tense():
    s = ens(Score(100, 20, 6), 'cb', 'trem', 'slow', 'vc', 'pno', 'tbn'); B_ = Bed(s); P = Perc(s)
    B_.drone(38, .1, 500, 5)
    for i in range(20):
        b = i * 4; r = [38, 38, 39, 38, 38, 41, 39, 37, 38, 38][i // 2]
        for k in range(8):
            if k in (0, 1, 3, 4, 6): B_.pulse(r + (12 if k == 4 else 0), b + k * .5, .2, .16, 600 + (i % 10) * 60)
            B_.click(b + k * .5 + .25, .05 if k % 2 else .08, .4 if k % 2 else -.4, 5000)
        if i % 2 == 0: s.n('cb', b, 8, r, 75); s.n('slow', b, 8, [r + 12, r + 19, r + 24], 50); s.n('trem', b, 8, [r + 36, r + 37 if i % 4 else r + 39], 38)
        P.hit('lo', b, .5); P.hit('lo', b + .75, .3)
        if i % 4 == 0: s.n('pno', b, 3, [r - 12, r], 70)
        if i >= 10 and i % 2 == 0: s.n('tbn', b, 3, [r + 12, r + 13], 55)
    s.mel('vc', 40, [(62, 3), (63, 1), (62, 4), (65, 3), (63, 1), (61, 4), (62, 8)], 65)
    done('tense', s, B_, 1, P, .3, 2.6, .25, .1)


def hunt():
    s = ens(Score(132, 24, 7), 'str', 'trem', 'cb', 'vc', 'ch', 'horn', 'tbn', 'timp', 'dr', 'brass'); B_ = Bed(s); P = Perc(s)
    B_.drone(38, .1, 700, 6)
    roots = [38, 38, 34, 33, 38, 38, 39, 37]
    for i in range(24):
        b = i * 4; r = roots[(i // 3) % 8]; c = [r + 12, r + 15 if r in (38, 37) else r + 16, r + 19]
        for k in range(16):
            if k % 8 in (0, 3, 6) or k % 2 == 0: B_.pulse(r + (12 if k % 8 == 3 else 0), b + k * .25, .12, .14, 1200)
        for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 95 if k in (0, 3, 6) else 72)
        for k in (0, 1.5, 3): P.hit('lo', b + k, .8); s.n('timp', b + k, .4, r + 12, 90)
        P.hit('mid', b + 2.5, .5, .3); P.hit('hi', b + 3.5, .4, -.3); P.hit('hi', b + 3.75, .3, .3)
        if i % 3 == 0:
            s.n('cb', b, 12, r, 90); s.n('trem', b, 12, up(c, 24), 60); s.n('ch', b, 12, up(c), 70); s.n('dr', b, 2, 49, 80)
            B_.braam(r, b, .25); s.n('tbn', b, 1.5, c, 95); s.n('tbn', b + 1.5, .5, c, 85)
        if i % 6 == 5:
            for k in range(8): P.hit('mid', b + 2 + k * .25, .3 + k * .06)
    s.mel('horn', 24, [(p, d * 1.5) for p, d in MOTIF], 100, -12); s.mel('horn', 60, [(p, d * 1.5) for p, d in MOTIF2], 105, -12); s.mel('str', 60, [(p, d * 1.5) for p, d in MOTIF2], 95, 12)
    done('hunt', s, B_, 1, P, .35, 2.4, .22, .13)


def love():
    s = ens(Score(74, 16, 8), 'ep', 'pno', 'slow', 'vc', 'pad', 'vib'); B_ = Bed(s); B_.air(300, 1200, .01)
    P_ = [(F - 12, [0, 7, 11, 16]), (D, [0, 7, 10, 15]), (Bb - 12, [0, 7, 11, 18]), (C, [0, 7, 10, 14]), (A - 12, [0, 7, 10, 15]), (D, [0, 7, 10, 14]), (G - 12, [0, 7, 10, 17]), (C, [0, 7, 10, 17])]
    for i in range(16):
        b, c = i * 4, chd(i, P_)
        s.n('ep', b, 4, c[0] + (12 if c[0] < 45 else 0), 50); arp(s, 'ep', b, up(c), 45, .5, (0, 1, 2, 3, 2, 1, 3, 2)); s.n('slow', b, 4, up(c[1:]), 42 + i)
        if i >= 8: s.n('pad', b, 4, up(c), 40)
    m = [(72, 1.5), (76, 2.5), (77, 2), (76, 2), (74, 1.5), (76, 2.5), (72, 4)]
    s.mel('pno', 0, m, 60); s.mel('vib', 16, [(72, 2), (76, 2), (74, 4), (70, 2), (74, 2), (72, 4)], 55)
    s.mel('vc', 32, m, 72, -12); s.mel('pno', 48, [(76, 1.5), (79, 2.5), (77, 2), (74, 2), (74, 1.5), (77, 2.5), (76, 4)], 62)
    done('love', s, B_, sec=3, wet=.28, level=.095)


def dread():
    s = ens(Score(54, 12, 9), 'cb', 'trem', 'slow', 'ch', 'tbn', 'pno', 'vc', 'bow'); B_ = Bed(s); P = Perc(s)
    B_.drone(36, .18, 350, 3, .007); B_.drone(42, .05, 500, 2, .01); B_.air(800, 3000, .012, 4)
    for i, r in enumerate([36, 36, 37, 36, 42, 37]):
        b = i * 8
        s.n('cb', b, 8, r, 80); s.n('slow', b, 8, [r + 12, r + 13, r + 19], 50); s.n('trem', b, 8, [r + 43, r + 44], 34)
        P.hit('lo', b, .6); P.hit('lo', b + .4, .35)
        if i >= 2: s.n('ch', b, 8, [r + 24, r + 27, r + 30], 45)
        if i % 2: s.n('pno', b + 3, 3, [r + 48, r + 49], 40); s.n('pno', b + 5.5, 3, r + 54, 35)
    s.mel('tbn', 16, [(48, 4), (49, 4), (None, 8)], 55); s.mel('vc', 32, [(54, 4), (55, 4), (53, 6), (None, 2)], 65)
    done('dread', s, B_, 1, P, .3, 4, .35, .095)


def rorschach():
    """Inside the artefact: beating drones, clusters and the chatter of something counting."""
    s = ens(Score(60, 12, 10), 'cb', 'trem', 'ch', 'bow', 'sci', 'vc'); B_ = Bed(s); P = Perc(s)
    B_.drone(35, .2, 450, 6, .012); B_.drone(41, .06, 900, 4, .015); B_.sub(23 + 12, .08); B_.air(100, 600, .05, 6); B_.air(2500, 8000, .01, 8)
    for i in range(6):
        b = i * 8; r = [35, 36, 35, 41, 40, 36][i]
        s.n('cb', b, 8, r, 80); s.n('trem', b, 8, [r + 36, r + 37, r + 42], 36); s.n('bow', b, 8, [r + 24, r + 30, r + 31], 50)
        if i % 2: s.n('ch', b, 8, [r + 24, r + 25, r + 31], 45)
        B_.braam(r, b, .12, 4) if i % 3 == 0 else P.hit('lo', b, .5)
        for j in range(3):  # bursts of clicks
            st = b + s.R.uniform(0, 6.5); pan = s.R.uniform(-.8, .8); f = s.R.uniform(1500, 5000); n = s.R.randint(5, 14)
            for k in range(n): B_.click(st + k * .09 + (k % 3) * .02, .12 * (1 - k / n * .6), pan, f)
        for j in range(2): B_.ping(r + s.R.choice([48, 49, 54, 55, 59]), b + s.R.uniform(0, 8), .05, s.R.uniform(-.8, .8), 1.8)
    for k in range(0, 48, 2): P.hit("lo", k, .25); P.hit('lo', k + .35, .15)
    done('rorschach', s, B_, 1, P, .3, 4.5, .4, .1)


def grief():
    s = ens(Score(58, 12, 11), 'pno', 'slow', 'vc', 'vln', 'cb', 'ooh')
    P_ = [(D, [0, 7, 10, 15]), (G - 12, [0, 7, 10, 15]), (Bb - 12, [0, 7, 11, 16]), (A - 12, [0, 7, 12, 16])]
    for i in range(12):
        b, c = i * 4, chd(i, P_)
        s.n('pno', b, 4, low(c[0]), 50); arp(s, 'pno', b, up(c), 38, 1, (1, 2, 3, 2)); s.n('slow', b, 4, up(c[1:]), 40 + i * 2)
        if i >= 4: s.n('cb', b, 4, low(c[0]), 55)
        if i >= 8: s.n('ooh', b, 4, up(c[1:3]), 42)
    s.mel('pno', 0, MOTIF, 58, 12); s.mel('vc', 16, MOTIF2, 75, -12); s.mel('vln', 32, [(74, 3), (73, 1), (74, 2), (70, 2), (74, 3), (77, 1), (76, 4)], 60)
    done('grief', s, sec=3.6, wet=.32, level=.095)


def finale():
    s = ens(Score(76, 16, 12), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tbn', 'timp', 'pno', 'dr', 'ooh'); B_ = Bed(s); P = Perc(s)
    B_.drone(38, .1, 500, 4)
    P_ = [(Bb - 12, [0, 7, 11, 16]), (C, [0, 7, 14, 16]), (D, [0, 7, 10, 15]), (D, [0, 7, 10, 14]), (G - 12, [0, 7, 10, 15]), (Bb - 12, [0, 7, 14, 16]), (A - 12, [0, 7, 12, 17]), (A - 12, [0, 7, 12, 16])]
    for i in range(16):
        b, c = i * 4, chd(i, P_); r = c[0]
        s.n('cb', b, 4, low(r), 80); s.n('slow', b, 4, up(c), 65); s.n('ch' if i < 12 else 'ooh', b, 4, up(c[1:]), 68)
        for k in range(8): s.n('vc', b + k * .5, .4, c[[0, 1, 2, 1][k % 4]] + 12, 70 if k % 2 == 0 else 55)
        if i < 12: s.n('timp', b, 1, low(r) + 12, 80); P.hit('lo', b, .6); P.hit('lo', b + 2.5, .4)
        if i % 4 == 0 and i < 12: s.n('dr', b, 2, 49, 70); B_.braam(low(r), b, .15)
        if 4 <= i < 12: s.n('tbn', b, 4, [c[0] + 12, c[1] + 12], 60)
    s.mel('horn', 0, MOTIF2, 88, -12); s.mel('str', 16, MOTIF, 88, 12); s.mel('horn', 16, MOTIF, 85, -12)
    s.mel('str', 32, [(74, 2), (77, 2), (77, 3), (74, 1), (76, 4), (73, 4)], 92); s.mel('horn', 32, [(74, 2), (77, 2), (77, 3), (74, 1), (76, 4), (73, 4)], 88, -12)
    s.mel('pno', 48, MOTIF, 65, 12)
    done('finale', s, B_, 1, P, .3, 3.4, .3, .12)


def trailer():
    """Thirty seconds at 120 bpm: hush, descent, hunt, silence, last blow."""
    s = ens(Score(120, 15, 13), 'str', 'slow', 'trem', 'cb', 'vc', 'ch', 'horn', 'tbn', 'timp', 'pno', 'dr', 'brass'); B_ = Bed(s, 1); P = Perc(s, 1)
    B_.drone(38, .14, 600, 2)
    roots = [38, 38, 38, 34, 34, 31, 33, 38, 38, 34, 39, 37, 38, 38, 38]
    for i, r in enumerate(roots[:12]):
        b = i * 4; c = [r + 12, r + 15 if r in (38, 37, 31) else r + 16, r + 19]
        s.n('cb', b, 4, r, 95); s.n('slow', b, 4, up(c), 70 + i * 3)
        for k in range(8 if i < 7 else 16):
            st = .5 if i < 7 else .25; B_.pulse(r + (12 if k % 4 == 2 else 0), b + k * st, .15, .12 + i * .01, 700 + i * 120)
        if i >= 3:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100)
            s.n('ch', b, 4, up(c), 90); P.hit('lo', b, .9); P.hit('lo', b + 1.5, .7); P.hit('lo', b + 3, .7)
        if i >= 7:
            s.n('trem', b, 4, up(c, 24), 80)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 110); s.n('timp', b + k, .4, r + 12, 115)
            for k in range(4): P.hit('mid', b + k + .5, .6)
        if i in (0, 3, 7, 10): B_.braam(r, b, .4); P.hit('lo', b, 1.3); s.n('dr', b, 2, 49, 110)
    s.mel('pno', 0, [(74, 2), (81, 4), (80, 4)], 90); s.mel('horn', 12, [(50, 2), (57, 4), (58, 3), (57, 3), (53, 4)], 110)
    s.mel('horn', 28, [(62, 3), (69, 5), (70, 4), (69, 4), (73, 4)], 118, -12); s.mel('str', 28, [(62, 3), (69, 5), (70, 4), (69, 4), (73, 4)], 115, 12)
    for k in range(16): P.hit('mid', 44 + k * .25, .3 + k * .05)
    for inst, ps in (('str', [62, 65, 69, 74]), ('ch', [62, 65, 69]), ('horn', [50, 57, 62]), ('tbn', [38, 45, 50]), ('cb', [26])): s.n(inst, 50, 8, ps, 120)
    B_.braam(38, 50, .6, 4); P.hit('lo', 50, 1.6); s.n('dr', 50, 4, 49, 125); s.n('pno', 54, 4, 86, 80)
    a = hall(add(add(s.render('trailer', 1, 4), B_.out()), P.buf, .4), 2.4, .2)[:SR * 31]
    t = np.arange(len(a)) / SR; a *= np.where((t > 24.1) & (t < 25), .15, 1.)[:, None]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'memory', 'void', 'ship', 'cosmos', 'tense', 'hunt', 'love', 'dread', 'rorschach', 'grief', 'finale']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS); old = {k: v for k, v in old.items() if k in ALL}
        open(path, 'w').write('// Loop lengths in seconds, written by tests/blindsight/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
