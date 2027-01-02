# Original score for A Wrinkle in Time, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/wrinkle-in-time/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/wrinkle-in-time'))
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
         'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'halo': (HALO, 85, 64), 'box': (BOX, 90, 80), 'vib': (VIB, 90, 40), 'mar': (MAR, 100, 60), 'bells': (BELLS, 80, 70), 'eng': (ENG, 95, 60), 'cry': (CRYSTAL, 75, 90)}
    for n in names: s.inst(n, *K[n])
    return s


# Meg's theme in F: a leap of a sixth that reaches for home. Eight bars.
THEME = [(65, 1), (74, 2), (72, 1), (69, 3), (67, 1), (70, 1), (74, 1.5), (72, .5), (70, 1), (69, 4),
         (67, 1), (76, 2), (74, 1), (72, 2), (69, 1), (72, 1), (70, 1.5), (69, .5), (67, 1), (64, 1), (65, 3), (None, 1)]
CH = [(F - 12, mj), (D, mn), (Bb - 12, mj), (F - 12, mj), (C, mj), (A - 12, mn), (G - 12, mn), (F - 12, mj)]
CH[6] = (C, mj)
THEME2 = [(74, 1.5), (76, .5), (77, 2), (76, 2), (72, 2), (74, 1), (72, 1), (70, 1), (74, 1), (72, 4), (77, 1.5), (79, .5), (81, 2), (79, 2), (76, 2), (77, 1), (74, 1), (70, 1), (67, 1), (72, 4)]
CH2 = [(Bb - 12, mj), (C, mj), (G - 12, mn), (F - 12, mj), (D, mn), (C, mj), (Bb - 12, mj), (C, mj)]
tri = lambda c: c


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        s.n(inst, beat + i * step, max(step * 1.8, .6), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def theme():
    s = ens(Score(76, 16, 1), 'str', 'slow', 'cb', 'vc', 'ooh', 'ch', 'horn', 'harp', 'cel', 'fl', 'timp', 'pno')
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, tri(q(r))
        s.n('cb', b, 4, low(r), 70); s.n('slow', b, 4, up(c), 58 + (16 if i >= 8 else 0)); arp(s, 'harp', b, up(c), 55)
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 50 + i * 2)
        if i % 2 == 0: arp(s, 'cel', b, up(c, 24), 45, .5, (0, 2, 4, 5), 2)
        if i >= 8 and i % 2 == 0: s.n('timp', b, 1, low(r) + 12, 65)
    s.mel('fl', 0, THEME, 78, 12); s.mel('vc', 16, THEME[13:], 62, -12)
    s.mel('str', 32, THEME2, 85); s.mel('horn', 32, THEME2, 72, -12)
    loop_out('theme', s, hall(s.render('theme'), 3, .25))


def home():
    s = ens(Score(84, 16, 2, 3), 'pno', 'gtr', 'cl', 'vc', 'slow', 'fl')
    prog = [(F - 12, mj), (D, mn), (Bb - 12, mj), (C, mj), (F - 12, mj), (A - 12, mn), (G - 12, mn), (C, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('pno', b, 3, low(r), 55); arp(s, 'gtr', b, up(c), 55, .5, (0, 2, 3, 4, 3, 2), 3)
        s.n('slow', b, 3, up(c), 42 if i < 8 else 52)
    m = [(69, 2), (72, 1), (74, 3), (74, 1), (72, 1), (70, 1), (67, 3), (69, 2), (72, 1), (76, 2), (74, 1), (70, 2), (67, 1), (67, 3)]
    s.mel('cl', 0, m, 66); s.mel('fl', 24, m, 64, 12); s.mel('vc', 24, [(53, 3), (50, 3), (46, 3), (48, 3), (53, 3), (52, 3), (50, 3), (48, 3)], 58)
    loop_out('home', s, hall(s.render('home'), 2.2, .2), .1)


def storm():
    s = ens(Score(72, 12, 3), 'cb', 'trem', 'slow', 'pno', 'vc', 'ob', 'timp')
    prog = [(D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 75); s.n('trem', b, 4, up(c), 45); s.n('slow', b, 4, c, 50)
        for k in range(8): s.n('pno', b + k * .5, .8, up(c, 12)[[0, 2, 1, 2][k % 4]] + (12 if k > 3 else 0), 42)
        if i % 4 == 0:
            for k in range(8): s.n('timp', b + k * .25, .25, 45, 35 + k * 5)
    s.mel('ob', 16, [(69, 2), (74, 2), (74, 3), (72, 1), (70, 2), (67, 2), (69, 4), (65, 1), (74, 2), (72, 1), (70, 3), (69, 1), (67, 2), (70, 2), (69, 4)], 62)
    loop_out('storm', s, hall(s.render('storm'), 2.8, .25), .1)


def tense():
    s = ens(Score(92, 16, 4), 'pizz', 'cb', 'slow', 'bsn', 'cl', 'trem', 'mar')
    prog = [(E, mn), (E, mn), (C, mj), (B - 12, mj)] * 4
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8):
            if k in (0, 2, 3, 5, 6): s.n('pizz', b + k * .5, .4, c[[0, 0, 2, 1, 0, 2, 1, 0][k]] + 12, 70 if k == 0 else 55)
        s.n('cb', b, 2, low(r), 70); s.n('slow', b, 4, up(c), 45)
        if i >= 8: s.n('trem', b, 4, [c[2] + 24], 40); arp(s, 'mar', b, up(c), 45, .5, (0, 2, 3, 2))
    s.mel('bsn', 16, [(52, 1), (55, 1), (59, 2), (60, 1), (59, 1), (55, 2), (55, 2), (52, 2), (51, 4)], 65)
    s.mel('cl', 32, [(71, 3), (72, 1), (71, 2), (67, 2), (67, 2), (64, 2), (66, 4), (76, 3), (74, 1), (71, 4), (72, 2), (67, 2), (66, 4)], 58)
    loop_out('tense', s, hall(s.render('tense'), 2.2, .2), .1)


def woods():
    s = ens(Score(88, 16, 5), 'pizz', 'fl', 'cl', 'harp', 'slow', 'cb', 'ob', 'glock')
    prog = [(G - 12, mj), (E, mn), (C, mj), (D, mj)] * 4
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in (0, 1, 2, 3): s.n('pizz', b + k, .5, c[0] if k % 2 == 0 else c[2], 65)
        arp(s, 'harp', b, up(c), 48, .5, (0, 1, 2, 4, 3, 2, 1, 2)); s.n('slow', b, 4, up(c), 45)
        if i % 2: s.n('glock', b + 3, 1, c[1] + 36, 40)
    m = [(74, 1), (79, 1), (78, .5), (79, .5), (81, 1), (79, 2), (76, 2), (76, 1), (72, 1), (76, 1), (79, 1), (78, 3), (None, 1)]
    s.mel('fl', 0, m, 68); s.mel('ob', 16, [(71, 2), (74, 2), (76, 3), (74, 1), (72, 2), (76, 2), (74, 4)], 62)
    s.mel('fl', 32, m, 68); s.mel('cl', 32, [(67, 4), (67, 4), (67, 4), (66, 4)], 55); s.mel('cl', 48, [(71, 2), (74, 2), (71, 2), (67, 2), (64, 2), (67, 2), (66, 4)], 62)
    loop_out('woods', s, hall(s.render('woods'), 2.4, .22), .1)


def mystery():
    s = ens(Score(96, 16, 6, 3), 'cel', 'pizz', 'cl', 'bsn', 'slow', 'harp', 'vib', 'cb')
    prog = [(A - 12, mn), (B - 12, mj), (A - 12, mn), (F - 12, mj), (D, mn), (E, mj), (A - 12, mn), (E, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('pizz', b, 1, c[0], 70); s.n('pizz', b + 1, .5, up(c[1:]), 55); s.n('pizz', b + 2, .5, up(c[1:]), 55)
        arp(s, 'cel', b, up(c, 24), 55, .5, (0, 2, 4, 3, 5, 2), 3); s.n('slow', b, 3, up(c), 45)
    m = [(69, 1), (72, 1), (76, 1), (75, 2), (71, 1), (72, 1), (71, 1), (69, 1), (72, 3), (74, 1), (77, 1), (74, 1), (71, 2), (68, 1), (69, 3), (None, 3)]
    s.mel('cl', 0, m, 66); s.mel('vib', 24, m, 70, 12); s.mel('bsn', 24, m, 55, -12)
    loop_out('mystery', s, hall(s.render('mystery'), 2.6, .25), .1)


def night():
    s = ens(Score(64, 12, 7), 'pno', 'slow', 'ooh', 'harp', 'vc', 'cel', 'fl')
    prog = [(Eb, mj), (C, mn), (Ab - 12, mj), (Bb - 12, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 50); arp(s, 'pno', b, up(c), 40, 1, (0, 2, 4, 3)); s.n('slow', b, 4, up(c), 48); s.n('ooh', b, 4, up(c), 38)
        if i % 2: arp(s, 'cel', b + 2, up(c, 24), 40, .5, (5, 4, 2, 1), 2)
    s.mel('fl', 16, [(p - 2, d) for p, d in THEME[:13]], 60, 12)
    s.mel('vc', 32, [(51, 4), (48, 4), (44, 4), (46, 4)], 60); s.mel('pno', 32, [(79, 2), (77, 1), (75, 1), (75, 3), (74, 1), (72, 2), (75, 2), (74, 4)], 55)
    loop_out('night', s, hall(s.render('night'), 3.2, .3), .09)


def void():
    s = ens(Score(50, 8, 8), 'halo', 'sw', 'pad', 'cb', 'cry', 'ooh', 'vib')
    for i, r in enumerate([D, C, Bb - 12, C, D, E, C, A - 12]):
        b = i * 4; c = [r, r + 7, r + 14, r + 16]
        s.n('cb', b, 4, 38 if i < 4 else 36, 60); s.n('pad', b, 4, c, 60); s.n('halo', b, 4, up(c[1:]), 55)
        if i % 2 == 0: s.n('sw', b, 8, up(c[:2]), 50)
        for k in range(3): s.n('cry', b + s.R.choice([0, 1, 1.5, 2.5, 3]), 1.5, s.R.choice(c) + 24, 45)
    loop_out('void', s, hall(s.render('void'), 4, .4), .08)


def uriel():
    s = ens(Score(80, 16, 9), 'slow', 'str', 'cb', 'ch', 'ooh', 'harp', 'cel', 'fl', 'horn', 'glock')
    prog = [(D, mj), (E, mj), (B - 12, mn), (G - 12, mj), (D, mj), (E, mj), (G - 12, mj), (A - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 65); s.n('slow', b, 4, c + [c[0] + 14], 60); s.n('ch' if i >= 8 else 'ooh', b, 4, up(c), 62)
        arp(s, 'harp', b, up(c), 55, .5, (0, 2, 4, 3, 5, 4, 2, 1))
        if i % 2: arp(s, 'cel', b + 2, up(c, 24), 48, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    m = [(78, 2), (81, 1), (83, 1), (80, 3), (76, 1), (78, 1.5), (76, .5), (74, 2), (71, 4), (74, 1), (78, 1), (81, 2), (83, 2), (80, 2), (79, 1.5), (78, .5), (74, 2), (76, 4)]
    s.mel('fl', 0, m, 70); s.mel('str', 32, m, 78); s.mel('horn', 32, m, 64, -12); s.mel('ch', 32, m, 60, -12)
    loop_out('uriel', s, hall(s.render('uriel'), 3.2, .28), .11)


def flight():
    s = ens(Score(126, 24, 10), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'harp', 'timp', 'fl', 'glock', 'dr', 'tbn'); P = Perc(s)
    prog = CH + CH2 + CH
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, tri(q(r))
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, up(c), 70)
        for k in range(8): s.n('vc', b + k * .5, .35, c[[0, 2, 1, 2, 0, 2, 1, 2][k]], 85 if k % 3 == 0 else 68)
        arp(s, 'harp', b, up(c, 12), 60, .25, (0, 1, 2, 3, 4, 5, 4, 3))
        for k in (0, 1.5, 3): s.n('timp', b + k, .5, low(r) + 12, 80 if k == 0 else 60)
        P.hit('lo', b, .5); P.hit('mid', b + 2.5, .3)
        if i >= 8: s.n('ch', b, 4, up(c), 75)
        if i % 8 == 0: s.n('dr', b, 2, 49, 80)
        if i >= 16: s.n('tbn', b, 3, c, 70)
    s.mel('horn', 0, THEME, 95, -12); s.mel('fl', 0, THEME, 75, 12)
    s.mel('str', 32, THEME2, 98); s.mel('horn', 32, THEME2, 92, -12)
    s.mel('str', 64, THEME, 105, 12); s.mel('horn', 64, THEME, 100, -12); s.mel('glock', 64, THEME, 60, 12)
    loop_out('flight', s, hall(add(s.render('flight'), P.buf, .3), 2.4, .2), .13)


def dread():
    s = ens(Score(56, 12, 11), 'cb', 'trem', 'slow', 'ch', 'tbn', 'pno', 'sw', 'vc'); P = Perc(s)
    prog = [C, C, 49, C, Ab - 12, Ab - 12, Fs - 12, G - 12, C, 49, F - 12, G - 12]
    for i, r in enumerate(prog):
        b = i * 4; c = mj(r) if r in (49, Ab - 12, G - 12) else [r, r + 3, r + 6] if r == Fs - 12 else mn(r)
        s.n('cb', b, 4, r - 12 if r >= 45 else r, 85); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 58)
        s.n('trem', b, 4, [c[1] + 24, c[2] + 24], 36)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 50); P.hit('lo', b, .5)
        if i >= 4: s.n('ch', b, 4, up(c), 48)
        for k, p in ((0, 0), (1.5, 2), (2.5, 1)): s.n('pno', b + k, 1.5, c[p] + 24, 42)
    s.mel('tbn', 16, [(44, 3), (None, 1), (48, 3), (None, 1), (42, 4), (43, 4)], 58)
    s.mel('vc', 32, [(60, 3), (61, 1), (61, 2), (60, 2), (56, 4), (55, 4)], 68)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .3), 3.5, .3), .1)


def cosmos():
    s = ens(Score(60, 12, 12), 'ch', 'ooh', 'slow', 'cb', 'harp', 'cel', 'horn', 'halo', 'bells', 'timp')
    prog = [(E - 12 + 12, mj), (C, mj), (Ab - 12, mj), (E, mj), (49, mn), (A - 12, mj), (F - 12, mj), (B - 12, mj), (E, mj), (G - 12, mj), (C, mj), (B - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, up(c) + [c[0] + 24], 62); s.n('ch', b, 4, up(c), 62); s.n('halo', b, 4, up(c, 24), 45)
        arp(s, 'harp', b, up(c), 50, .5, (0, 2, 3, 5, 6, 5, 3, 2))
        if i % 4 == 0: s.n('bells', b, 4, c[0] + 24, 55); s.n('timp', b, 2, low(r) + 12, 60)
    s.mel('horn', 16, [(61, 2), (64, 2), (64, 3), (61, 1), (60, 2), (65, 2), (63, 4), (64, 1), (73, 2), (71, 1), (71, 3), (67, 1), (67, 2), (64, 2), (66, 4)], 72)
    loop_out('cosmos', s, hall(s.render('cosmos'), 3.6, .32), .11)


def camazotz():
    # Everything in lockstep: a music-box tune that never varies.
    s = ens(Score(96, 16, 13), 'box', 'mar', 'pizz', 'slow', 'cb', 'cl', 'dr', 'trem')
    prog = [(C, mj), (C, mj), (A - 12, mn), (G - 12, mj)] * 4
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(4):
            s.n('pizz', b + k, .4, c[0] if k % 2 == 0 else c[2], 70, 0); s.n('dr', b + k, .1, 76 if k % 2 == 0 else 77, 45, 0)
        for k in range(8): s.n('mar', b + k * .5, .3, up(c)[[0, 2, 1, 2][k % 4]], 55, 0)
        s.n('slow', b, 4, [c[0] + 12, c[2] + 12], 45)
        if i >= 8: s.n('trem', b, 4, [c[0] + 25 if i % 4 == 3 else c[2] + 24], 35); s.n('cb', b, 4, low(r), 60)
    m = [(76, 1), (76, 1), (79, 1), (76, 1), (72, 1), (72, 1), (76, 2), (72, 1), (72, 1), (76, 1), (72, 1), (74, 1), (71, 1), (67, 2)]
    for k in range(4): s.mel('box', k * 16, m, 70, 12, .9)
    s.mel('cl', 32, [(60, 4), (59, 4), (57, 4), (56, 4), (60, 4), (61, 4), (60, 4), (59, 4)], 55)
    loop_out('camazotz', s, hall(s.render('camazotz'), 2, .18), .1)


def it():
    s = ens(Score(72, 12, 14), 'cb', 'trem', 'slow', 'ch', 'tbn', 'pno', 'sw', 'str', 'timp'); P = Perc(s)
    prog = [C, C, 49, C, C, Fs - 12, G - 12, Ab - 12, C, 49, Fs - 12, G - 12]
    for i, r in enumerate(prog):
        b = i * 4; c = [r, r + 3, r + 6] if i % 2 else mn(r)
        for k in range(4): P.hit('lo', b + k, .8); P.hit('lo', b + k + .3, .4)
        s.n('cb', b, 4, 36, 95); s.n('slow', b, 4, c, 65); s.n('trem', b, 4, up(c, 24), 50)
        for k in range(8): s.n('str', b + k * .5, .3, c[[0, 0, 1, 0, 2, 0, 1, 0][k]] + 12, 70 if k % 2 == 0 else 52)
        if i >= 4: s.n('ch', b, 4, up(c), 65)
        if i % 2 == 0: s.n('tbn', b, 2, c[:2], 75); s.n('pno', b, 2, [24, 36], 90)
    loop_out('it', s, hall(add(s.render('it'), P.buf, .35), 3, .25), .12)


def ixchel():
    s = ens(Score(66, 12, 15), 'ooh', 'ch', 'slow', 'eng', 'vc', 'cb', 'vib', 'pad', 'harp')
    prog = [(D, mn), (G - 12, mj), (F - 12, mj), (C, mj), (D, mn), (Bb - 12, mj), (G - 12, mj), (A - 12, mn), (F - 12, mj), (C, mj), (G - 12, mj), (D, mn)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 60); s.n('pad', b, 4, c + [c[0] + 14], 55); s.n('ooh', b, 4, up(c), 60); s.n('slow', b, 4, c, 50)
        if i >= 4: s.n('ch', b, 4, [c[1] + 12, c[2] + 12], 50)
        s.n('vib', b + 1, 2, c[2] + 24, 45); s.n('vib', b + 2.5, 2, c[1] + 24, 40)
    m = [(69, 3), (71, 1), (71, 2), (67, 2), (69, 3), (72, 1), (72, 4), (74, 3), (72, 1), (70, 2), (74, 2), (71, 4), (72, 4)]
    s.mel('eng', 0, m, 62, -12); s.mel('ch', 32, [(72, 2), (69, 2), (67, 4), (71, 2), (74, 2), (69, 4)], 65)
    loop_out('ixchel', s, hall(s.render('ixchel'), 3.6, .32), .1)


def love():
    s = ens(Score(68, 16, 16), 'pno', 'slow', 'str', 'vc', 'vln', 'cb', 'harp', 'ooh', 'ch', 'horn')
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, tri(q(r))
        s.n('pno', b, 4, low(r), 55); arp(s, 'pno', b, c, 45, .5, (0, 2, 3, 4, 5, 4, 3, 2)); s.n('slow', b, 4, up(c), 45 + i * 2)
        if i >= 4: s.n('cb', b, 4, low(r), 65); s.n('ooh', b, 4, up(c), 50)
        if i >= 8: s.n('ch', b, 4, up(c), 65); arp(s, 'harp', b, up(c), 50)
    s.mel('pno', 0, THEME[:13], 68); s.mel('vc', 16, THEME[13:], 80, -12); s.mel('vln', 16, THEME[13:], 60)
    s.mel('str', 32, THEME2, 88); s.mel('horn', 32, THEME2, 70, -12); s.mel('vc', 32, THEME2, 70, -24)
    loop_out('love', s, hall(s.render('love'), 3, .28), .11)


def finale():
    s = ens(Score(96, 16, 17), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'harp', 'timp', 'fl', 'glock', 'tbn', 'dr')
    for i, (r, q) in enumerate(CH2 + CH):
        b, c = i * 4, tri(q(r))
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, up(c), 72); s.n('ch', b, 4, up(c), 75); arp(s, 'harp', b, up(c), 60)
        s.n('timp', b, 1, low(r) + 12, 80); s.n('timp', b + 2, 1, low(r) + 12, 60)
        if i % 8 == 0: s.n('dr', b, 2, 49, 80)
        if i >= 8: s.n('tbn', b, 4, c, 65)
    s.mel('str', 0, THEME2, 95); s.mel('horn', 0, THEME2, 88, -12); s.mel('fl', 0, THEME2, 70, 12)
    s.mel('str', 32, THEME, 100, 12); s.mel('horn', 32, THEME, 95, -12); s.mel('glock', 32, THEME, 55, 24)
    loop_out('finale', s, hall(s.render('finale'), 2.8, .25), .13)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars. Hush, wonder, flight, dread, love, home."""
    s = ens(Score(120, 15, 18), 'str', 'slow', 'trem', 'cb', 'vc', 'ch', 'ooh', 'horn', 'tbn', 'harp', 'timp', 'pno', 'cel', 'dr', 'fl'); P = Perc(s, 1)
    prog = CH[:2] + CH[:4] + [(D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj)] + CH[4:7]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, tri(q(r)); dark = 6 <= i < 10
        s.n('slow', b, 4, up(c), 65 + i * 3); s.n('cb', b, 4, low(r), 90)
        if i < 2: arp(s, 'pno', b, up(c), 70); arp(s, 'cel', b, up(c, 24), 60, .5); s.n('ooh', b, 4, up(c), 70)
        elif i < 6:
            for k in range(8): s.n('vc', b + k * .5, .35, c[[0, 2, 1, 2][k % 4]], 95)
            arp(s, 'harp', b, up(c), 75, .25, (0, 1, 2, 3, 4, 5, 4, 3)); s.n('ch', b, 4, up(c), 90)
            for k in (0, 1.5, 3): s.n('timp', b + k, .5, low(r) + 12, 100); P.hit('lo', b + k, .7)
        elif dark:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 110)
            for k in range(4): P.hit('lo', b + k, 1); s.n('dr', b + k + .5, .2, 38, 80)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 105); s.n('timp', b + k, .4, low(r) + 12, 115)
            s.n('trem', b, 4, up(c, 24), 80); s.n('ch', b, 4, up(c), 100)
        else:
            for k in range(8): s.n('vc', b + k * .5, .35, c[[0, 2, 1, 2][k % 4]], 105)
            s.n('ch', b, 4, up(c), 110); s.n('tbn', b, 4, c, 95); arp(s, 'harp', b, up(c), 80, .25, (0, 1, 2, 3, 4, 5, 4, 3))
            for k in (0, 1, 2, 3): s.n('timp', b + k, .5, low(r) + 12, 110); P.hit('lo', b + k, .9)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.3)
    s.mel('cel', 0, THEME[:5], 85, 12)
    s.mel('horn', 8, THEME[:13], 110, -12); s.mel('str', 8, THEME[:13], 105, 12); s.mel('fl', 8, THEME[:13], 90, 12)
    s.mel('horn', 24, [(50, 2), (53, 2), (58, 3), (57, 1), (55, 2), (58, 2), (57, 4)], 115)
    s.mel('str', 40, THEME[13:24], 118, 12); s.mel('horn', 40, THEME[13:24], 118, -12); s.mel('ch', 40, THEME[13:24], 105)
    c = mj(F - 12)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('horn', 52, 7, up(c), 115); s.n('tbn', 52, 7, c, 115); s.n('cb', 52, 7, 29, 120)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.5); arp(s, 'cel', 52, up(c, 24), 80, .25, (0, 1, 2, 3, 4, 5, 6, 7), 2)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 41, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'home', 'storm', 'tense', 'woods', 'mystery', 'night', 'void', 'uriel', 'flight', 'dread', 'cosmos', 'camazotz', 'it', 'ixchel', 'love', 'finale']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/wrinkle-in-time/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
