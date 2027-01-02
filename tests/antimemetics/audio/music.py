# Original score for There Is No Antimemetics Division, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/antimemetics/audio/music.py <soundfont.sf2> <work dir> [names...]
# Rendering helpers adapted from tests/hyperion/audio/music.py.
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/antimemetics'))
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
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
C, D, E, F, G, A, Bb, B = 48, 50, 52, 53, 55, 57, 58, 59
# The memory motif in A minor: a rising sixth that forgets its way home.
MOTIF = [(64, 1), (72, 2), (71, 1), (69, 3), (67, 1), (65, 1), (69, 2), (67, 1), (64, 4),
         (64, 1), (72, 2), (74, 1), (76, 3), (74, 1), (72, 1.5), (71, .5), (69, 1), (68, 1), (69, 4)]
AM, FM, CM, EM, DM, GM, BM = (45, mn), (41, mj), (48, mj), (40, mn), (50, mn), (43, mj), (40, mj)
PROG = [AM, FM, DM, EM, AM, CM, DM, BM]
dim = lambda r: [r, r + 3, r + 6]


def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
    tones = c + up(c) + up(c, 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)


def band(s, *names):
    T = {'str': (STR, 100, 50), 'slow': (SLOW, 100, 78), 'trem': (TREM, 90, 40), 'cb': (CB, 105, 70), 'vc': (VC, 105, 80), 'vln': (VLN, 100, 45), 'ch': (CHOIR, 95, 64),
         'ooh': (OOH, 90, 64), 'horn': (HORN, 100, 55), 'tbn': (TBN, 100, 75), 'harp': (HARP, 100, 35), 'timp': (TIMP, 105, 64), 'pno': (PIANO, 100, 60), 'fl': (FLUTE, 90, 70),
         'cel': (CELESTA, 95, 80), 'pizz': (PIZZ, 100, 50), 'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'cl': (CLAR, 95, 60), 'bsn': (BSN, 95, 70), 'eh': (EH, 95, 60),
         'glock': (GLOCK, 80, 80), 'bass': (BASS, 90, 64), 'dr': (None, 100, 64), 'gtr': (NYLON, 100, 45), 'oboe': (OBOE, 90, 70), 'vib': (11, 95, 50), 'mar': (12, 95, 70)}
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


def theme():
    s = band(Score(66, 16, 1), 'pno', 'slow', 'vln', 'vc', 'cb', 'cel', 'ooh')
    for i in range(16):
        r, q = PROG[i % 8]; b, c = i * 4, q(r)
        arp(s, 'pno', b, up(c), 48, 1, (0, 2, 3, 4)); s.n('pno', b, 4, r - 12 + 12 * (r < 44), 55)
        s.n('slow', b, 4, up(c), 45 + (i >= 8) * 15)
        if i >= 8: s.n('cb', b, 4, low(r) if r > 45 else r, 60); s.n('ooh', b, 4, up(c, 24)[1:], 40)
        if i % 2: s.n('cel', b + 3, 1, c[2] + 36, 40)
    s.mel('pno', 0, MOTIF, 72); s.mel('vln', 32, MOTIF, 78); s.mel('vc', 32, MOTIF, 60, -12)
    loop_out('theme', s, hall(s.render('theme'), 3.2, .28), .11)


def calm():
    s = band(Score(72, 16, 2), 'pno', 'pad', 'vib', 'cl', 'cb')
    prog = [CM, AM, FM, GM, CM, EM, FM, GM]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        arp(s, 'pno', b, up(c), 42, 1, (0, 2, 4, 2)); s.n('pad', b, 4, up(c), 50); s.n('cb', b, 3, low(r), 50)
        if i % 2 == 0: s.n('vib', b + 2.5, 1.5, c[1] + 24, 45)
    s.mel('cl', 32, [(76, 2), (74, 1), (72, 1), (72, 3), (None, 1), (69, 2), (72, 2), (74, 4), (76, 2), (79, 2), (76, 3), (None, 1), (77, 2), (76, 1), (72, 1), (74, 4)], 55, -12)
    loop_out('calm', s, hall(s.render('calm'), 2.5, .22), .09)


def tense():
    s = band(Score(84, 16, 3), 'pizz', 'cb', 'trem', 'pno', 'vc', 'pad'); P = Perc(s)
    prog = [AM, AM, FM, FM, DM, DM, BM, BM]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        for k in range(8): s.n('pizz', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]] + 12, 70 if k in (0, 3, 6) else 50)
        s.n('cb', b, 4, low(r) if r > 45 else r, 65); s.n('trem', b, 4, up(c, 24)[1:], 34)
        P.hit('lo', b, .5); P.hit('lo', b + .6, .3)
        if i % 4 == 3: s.n('pno', b + 2, 2, [c[0] + 24, c[0] + 25], 50)
    s.mel('vc', 32, MOTIF, 62, -12)
    loop_out('tense', s, hall(add(s.render('tense'), P.buf, .35), 2.4, .2), .1)


def dread():
    s = band(Score(54, 12, 4), 'cb', 'trem', 'slow', 'ch', 'pno', 'sw', 'vc', 'tbn'); P = Perc(s)
    prog = [(45, mn), (46, mj), (45, mn), (41, mj), (45, mn), (44, dim), (46, mj), (45, mn), (41, mj), (46, mj), (44, dim), (40, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, r - 12 if r > 44 else r, 80); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 55)
        s.n('trem', b, 4, [c[1] + 24, c[2] + 24 + (i % 3 == 2)], 36)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 50); P.hit('lo', b, .6)
        if i >= 6: s.n('ch', b, 4, up(c), 45)
        if i % 3 == 1: s.n('pno', b + 1, 3, c[0] + 36, 45); s.n('pno', b + 2.5, 2, c[2] + 24, 40)
    s.mel('tbn', 8, [(45, 3), (None, 1), (46, 3), (None, 1), (41, 4), (40, 4)], 55)
    s.mel('vc', 32, [(64, 1), (72, 2), (71, 1), (70, 4), (68, 3), (None, 1), (64, 4)], 65, -12)
    loop_out('dread', s, hall(add(add(s.render('dread'), P.buf, .35), drone(s, 55, .04)), 3.5, .3), .1)


def chase():
    s = band(Score(132, 24, 5), 'str', 'cb', 'vc', 'trem', 'tbn', 'horn', 'timp', 'ch', 'dr'); P = Perc(s)
    prog = [AM, AM, FM, FM, DM, DM, BM, BM, AM, CM, FM, BM]
    for i in range(24):
        r, q = prog[i % 12]; b, c = i * 4, q(r)
        for k in range(16): s.n('str', b + k * .25, .2, c[[0, 0, 2, 0, 1, 0, 2, 0][k % 8]] + 12, 92 if k % 3 == 0 else 66)
        for k in range(8): s.n('vc', b + k * .5, .35, c[0], 90 if k % 3 == 0 else 70)
        s.n('cb', b, 4, low(r) if r > 45 else r, 90)
        for k, v in ((0, 110), (1.5, 90), (3, 100)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
        P.hit('lo', b, .9); P.hit('mid', b + 1.5, .6, -.3); P.hit('mid', b + 2.5, .6, .3); P.hit('hi', b + 3.5, .5)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c, 85)
        if i >= 12: s.n('ch', b, 4, up(c), 80); s.n('trem', b, 4, up(c, 24), 60)
        if i % 6 == 0: s.n('dr', b, 2, 49, 90)
    s.mel('horn', 48, MOTIF, 100, -12)
    loop_out('chase', s, hall(add(s.render('chase'), P.buf, .4), 2, .16), .12)


def mystery():
    s = band(Score(70, 16, 6), 'cel', 'pizz', 'pad', 'cb', 'cl', 'harp', 'slow')
    prog = [AM, (41, mj), (49, lambda r: [r, r + 4, r + 7]), DM, AM, (46, mj), FM, BM]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        arp(s, 'cel', b, up(c, 24), 45, .5, (0, 2, 1, 3, 2, 4, 3, 1)) if i % 2 == 0 else arp(s, 'harp', b, up(c), 45, 1, (0, 2, 4, 5))
        s.n('pad', b, 4, up(c), 50); s.n('pizz', b, .5, r, 70); s.n('pizz', b + 2.5, .5, c[2], 55)
        if i >= 8: s.n('slow', b, 4, up(c), 45)
    s.mel('cl', 16, [(64, 1), (72, 2), (71, 1), (69, 4), (None, 4), (68, 2), (64, 2)], 58)
    s.mel('cl', 40, [(65, 2), (69, 2), (70, 3), (69, 1), (65, 4), (64, 4)], 58)
    loop_out('mystery', s, hall(s.render('mystery'), 3, .28), .09)


def wonder():
    s = band(Score(60, 12, 7), 'slow', 'ooh', 'ch', 'harp', 'horn', 'cb', 'cel', 'str')
    prog = [(48, mj), (50, mj), (45, mn), (41, mj), (48, mj), (50, mj), (52, mn), (41, mj), (44, mj), (46, mj), (48, mj), (43, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('slow', b, 4, up(c) + [c[0] + 24], 62); s.n('ooh', b, 4, up(c, 24)[:2], 50); s.n('cb', b, 4, low(r), 60)
        arp(s, 'harp', b, up(c), 45, .5, (0, 2, 3, 4, 5, 6, 5, 4))
        if i >= 6: s.n('ch', b, 4, up(c), 55)
        if i % 2: s.n('cel', b + 2, 2, c[1] + 36, 40)
    s.mel('horn', 16, [(64, 1), (72, 2), (71, 1), (69, 4), (67, 2), (71, 2), (72, 4), (72, 2), (75, 2), (74, 4), (76, 4), (74, 4)], 68, -12)
    loop_out('wonder', s, hall(s.render('wonder'), 3.5, .3), .1)


def sad():
    s = band(Score(58, 12, 8), 'pno', 'vc', 'slow', 'vln')
    prog = [AM, FM, CM, GM, DM, AM, FM, BM, AM, FM, DM, AM]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, r, 50); arp(s, 'pno', b, up(c), 40, 1, (0, 2, 3, 2)); s.n('slow', b, 4, up(c), 40 + i * 2)
    s.mel('vc', 8, [(67, 3), (64, 1), (62, 4), (65, 2), (69, 2), (64, 4)], 68, -12)
    s.mel('vln', 24, [(72, 2), (69, 2), (68, 4), (64, 1), (72, 2), (71, 1), (69, 4), (65, 2), (64, 2), (69, 4)], 65)
    loop_out('sad', s, hall(s.render('sad'), 3.2, .3), .09)


def tender():
    s = band(Score(64, 16, 9), 'pno', 'vln', 'slow', 'vc', 'harp', 'fl')
    prog = [CM, GM, AM, FM, CM, EM, FM, GM]
    mel = [(67, 1), (76, 2), (74, 1), (74, 3), (71, 1), (72, 1), (76, 2), (74, 1), (72, 4), (67, 1), (76, 2), (79, 1), (79, 3), (76, 1), (77, 1.5), (76, .5), (74, 1), (72, 1), (74, 4)]
    for i in range(16):
        r, q = prog[i % 8]; b, c = i * 4, q(r)
        arp(s, 'pno', b, up(c), 42, .5, (0, 2, 3, 4, 3, 2, 3, 2)); s.n('pno', b, 4, low(r), 50)
        s.n('slow', b, 4, up(c), 42 + (i >= 8) * 14)
        if i >= 8: s.n('vc', b, 4, c[0] + 12 if c[0] < 45 else c[0], 55)
    s.mel('fl', 0, mel, 58); s.mel('vln', 32, mel, 72)
    loop_out('tender', s, hall(s.render('tender'), 2.8, .25), .1)


def whimsy():
    s = band(Score(108, 24, 10, 3), 'pizz', 'cl', 'bsn', 'glock', 'mar', 'oboe')
    prog = [(43, mj), (50, mj), (52, mn), (48, mj), (43, mj), (45, mn), (50, mj), (43, mj)]
    for i in range(24):
        r, q = prog[i % 8]; b, c = i * 3, q(r)
        s.n('pizz', b, .5, r, 80); s.n('pizz', b + 1, .4, up(c)[1:], 60); s.n('pizz', b + 2, .4, up(c)[1:], 60)
        if i >= 8: arp(s, 'mar', b, up(c), 50, .5, (0, 1, 2, 3, 2, 1), 3)
        if i % 4 == 3: s.n('glock', b + 2, 1, c[0] + 36, 50)
    m = [(74, 1), (71, .5), (74, .5), (79, 1), (78, 2), (74, 1), (76, 1), (79, .5), (76, .5), (71, 1), (72, 2), (None, 1), (71, .5), (72, .5), (74, 1), (79, 1), (81, 1), (79, 1), (76, 1), (78, 1.5), (76, .5), (74, 1), (79, 2), (None, 1)]
    s.mel('cl', 0, m, 70, 0, .7); s.mel('bsn', 24, m, 75, -12, .7); s.mel('oboe', 48, m, 68, 0, .8); s.mel('bsn', 48, m, 60, -24, .6)
    loop_out('whimsy', s, hall(s.render('whimsy'), 1.8, .18), .09)


def void():
    s = band(Score(48, 10, 11), 'cb', 'sw', 'pno', 'ooh', 'trem', 'vc')
    for i in range(10):
        b = i * 4; r = [45, 45, 46, 45, 41, 41, 45, 44, 45, 40][i]
        s.n('cb', b, 4, r - 12 if r > 44 else r, 60)
        if i % 2 == 0: s.n('sw', b, 8, [r + 12, r + 19], 45); s.n('ooh', b, 8, [r + 24, r + 27], 35)
        if i % 3 == 0: s.n('pno', b + 1, 3, 76, 40); s.n('pno', b + 2.5, 3, 84, 35)
        if i >= 5: s.n('trem', b, 4, [r + 36, r + 37], 28)
    s.mel('vc', 20, [(52, 4), (53, 4), (52, 6), (None, 6)], 50)
    loop_out('void', s, hall(add(add(s.render('void'), drone(s, 55, .05)), air(s, 200, 900, .012)), 4, .35), .08)


def ascent():
    s = band(Score(88, 20, 12), 'str', 'slow', 'ch', 'ooh', 'horn', 'vln', 'cb', 'vc', 'harp', 'timp', 'tbn', 'dr'); P = Perc(s)
    prog = [FM, GM, AM, CM, FM, GM, EM, AM, DM, BM]
    for i in range(20):
        r, q = prog[i % 10]; b, c = i * 4, q(r); v = 60 + min(i, 10) * 3
        s.n('slow', b, 4, up(c) + up(c, 24)[:2], v); s.n('cb', b, 4, low(r) if r > 45 else r, v + 10)
        arp(s, 'harp', b, up(c), 55, .25, (0, 1, 2, 3, 4, 5, 6, 5))
        s.n('ooh' if i < 10 else 'ch', b, 4, up(c, 12), v)
        if i >= 4:
            for k in range(8): s.n('vc', b + k * .5, .4, c[[0, 2, 1, 2][k % 4]], v + 5)
            s.n('timp', b, 1, r if r < 53 else r - 12, v + 15); P.hit('lo', b, .6)
        if i >= 10: s.n('tbn', b, 4, c, 75); P.hit('mid', b + 2.5, .5)
        if i == 10: s.n('dr', b, 2, 49, 100)
    mel = [(69, 1), (77, 2), (76, 1), (74, 3), (71, 1), (72, 1), (76, 2), (81, 1), (79, 4), (77, 1), (81, 2), (79, 1), (79, 3), (74, 1), (76, 2), (79, 2), (81, 4), (77, 2), (74, 2), (76, 4)]
    s.mel('horn', 0, mel, 80, -12); s.mel('horn', 40, mel, 105, -12); s.mel('str', 40, mel, 100); s.mel('vln', 40, mel, 90, 12)
    loop_out('ascent', s, hall(add(s.render('ascent'), P.buf, .35), 3, .25), .12)


def concerto():
    """An original concerto fragment: slow and haunted, then wild. 96 bpm, 20 bars = 50 s."""
    s = band(Score(96, 20, 13), 'vln', 'str', 'slow', 'vc', 'cb', 'timp', 'horn', 'tbn', 'trem')
    chart = []
    def solo(b, d, p, v=95, mark=True):
        s.n('vln', b, d * .95, p, v, .005)
        if mark: chart.append([round(b * 60 / 96, 3), int(min(3, max(0, (p - 64) // 6)))])
    slow = [(69, 2), (72, 1), (71, 1), (70, 3), (69, 1), (64, 2), (65, 1), (68, 1), (69, 4), (76, 2), (75, 1), (76, 1), (77, 3), (76, 1)]
    b = 4
    for i, r in enumerate([45, 45, 46, 40, 45, 45, 41]):
        c = mn(r) if r in (45,) else mj(r); s.n('slow', i * 4, 4, up(c), 55); s.n('cb', i * 4, 4, r - 12 if r > 44 else r, 65)
    for p, d in slow: solo(b, d, p, 85); b += d
    prog = [AM, AM, FM, BM, AM, DM, FM, BM, AM, FM, DM, BM, AM]
    for j, (r, q) in enumerate(prog):
        b, c = 28 + j * 4, q(r)
        for k in range(8): s.n('str', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]] + 12, 95 if k in (0, 3, 6) else 70); s.n('vc', b + k * .5, .3, c[0], 90)
        s.n('cb', b, 4, low(r) if r > 45 else r, 95)
        for k in (0, 1.5, 3): s.n('timp', b + k, .4, r if r < 53 else r - 12, 105)
        if j >= 4: s.n('tbn', b, .7, c, 95); s.n('tbn', b + 1.5, .5, c, 85); s.n('horn', b, 4, up(c)[1], 85)
        tones = up(c, 24) + up(c, 36)
        pat = [(0, 1, 2, 3, 2, 1, 2, 0), (3, 2, 1, 2, 3, 4, 3, 2), (0, 2, 1, 3, 2, 4, 3, 5)][j % 3]
        if j % 4 == 3:
            for k, (o, d, t) in enumerate(((0, 1.5, 4), (1.5, .5, 3), (2, 1, 2), (3, 1, 1))): solo(b + o, d, min(93, tones[t]), 110)
        else:
            for k in range(8): solo(b + k * .5, .5, min(93, tones[pat[k]]), 108 if k % 2 == 0 else 92, k % 2 == 0 or (j >= 6 and k == 5))
    a = hall(s.render('concerto', 1, 3), 2.2, .2)[:int(SR * 52)]
    a[-SR:] *= np.linspace(1, 0, SR)[:, None]
    wav(f'{WORK}/concerto_m.wav', master(a, .13)); os.makedirs(f'{GAME}/assets/music', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/concerto_m.wav', '-c:a', 'libmp3lame', '-b:a', '80k', f'{GAME}/assets/music/concerto.mp3'], check=True)
    open(f'{GAME}/js/chart.js', 'w').write('// Note onsets [seconds, lane] of the concerto, written by tests/antimemetics/audio/music.py.\nexport const CHART = ' + json.dumps(chart, separators=(',', ':')) + ';\n')
    print('concerto', len(chart))


def trailer():
    """Thirty seconds: 120 bpm, 15 bars."""
    s = band(Score(120, 15, 14), 'str', 'slow', 'trem', 'cb', 'vc', 'vln', 'ch', 'ooh', 'horn', 'tbn', 'timp', 'pno', 'dr', 'cel'); P = Perc(s, 1)
    prog = [AM, FM, AM, FM, AM, FM, DM, BM, AM, CM, FM, BM, FM, AM, AM]
    for i, (r, q) in enumerate(prog[:13]):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r) if r > 45 else r, 95); s.n('slow', b, 4, up(c), 60 + i * 3)
        if i < 4:
            arp(s, 'pno', b, up(c), 60, 1, (0, 2, 3, 4)); P.hit('lo', b, .7)
            if i >= 2: s.n('trem', b, 4, up(c, 24), 50)
        else:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105 if k % 3 == 0 else 85)
            for k, v in ((0, 120), (1.5, 100), (2.5, 100), (3, 110)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 95)
            s.n('trem', b, 4, up(c), 70)
        if i >= 8: s.n('ch', b, 4, up(c), 105)
        if i in (4, 8, 12): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('pno', 0, MOTIF[:8], 85); s.mel('cel', 8, MOTIF[5:8], 60, 12)
    s.mel('horn', 16, MOTIF, 110, -12); s.mel('str', 16, MOTIF, 100); s.mel('vln', 32, MOTIF[8:], 100, 12)
    s.mel('horn', 48, [(77, 2), (76, 2), (81, 7)], 118, -12); s.mel('str', 48, [(77, 2), (76, 2), (81, 7)], 115)
    c = mn(45)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('cb', 52, 7, 33, 120); s.n('pno', 52, 7, [33, 45, 57], 127)
    s.n('dr', 52, 4, 49, 127); P.hit('lo', 52, 1.5); P.hit('anvil', 52, .6)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'calm', 'tense', 'dread', 'chase', 'mystery', 'wonder', 'sad', 'tender', 'whimsy', 'void', 'ascent', 'concerto', 'trailer']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/antimemetics/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
