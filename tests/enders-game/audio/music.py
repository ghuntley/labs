# Original score for Ender's Game, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/enders-game/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/enders-game'))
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


def more(s, *names):
    K = {'bass': (38, 100, 64), 'bass2': (39, 95, 64), 'sq': (80, 70, 50), 'saw': (81, 70, 78), 'poly': (90, 80, 64), 'ep': (4, 95, 55), 'bowed': (92, 85, 64), 'metal': (93, 80, 64),
         'rain': (96, 80, 40), 'track': (97, 85, 64), 'atmo': (99, 85, 70), 'echo': (102, 80, 84), 'scifi': (103, 75, 44), 'kal': (108, 95, 50), 'tpt': (TPT, 95, 70), 'brass': (BRASS, 95, 60),
         'tuba': (TUBA, 100, 64), 'orch': (55, 80, 64), 'shak': (77, 90, 60), 'pan': (75, 90, 60), 'sb': (61, 90, 64), 'syn': (50, 90, 64), 'sbr': (62, 85, 64), 'voice': (54, 90, 64),
         'mtpt': (MTRPT, 90, 70), 'dulc': (15, 90, 50), 'koto': (107, 90, 50), 'steel': (114, 80, 70), 'taiko': (TAIKO, 100, 64), 'up': (UPRIGHT, 100, 64), 'glass': (98, 70, 84), 'new': (88, 85, 64)}
    for n in names:
        if n in K: s.inst(n, *K[n])
        else: ens(s, n)
    return s


# Ender's theme in D minor: a rising fifth that falls back by steps, then reaches again. Eight bars.
THEME = [(62, 1), (69, 2), (67, 1), (65, 2), (64, 1), (65, 1), (67, 1.5), (69, .5), (72, 2), (69, 4),
         (62, 1), (69, 2), (74, 1), (72, 2), (70, 1), (69, 1), (67, 1.5), (65, .5), (64, 2), (62, 3), (None, 1)]
CH = [(D, mn), (Bb - 12, mj), (C, mj), (F - 12, mj), (D, mn), (F - 12, mj), (C, mj), (D, mn)]
# The answer, brighter, in F.
THEME2 = [(65, 1), (72, 2), (70, 1), (69, 2), (67, 1), (69, 1), (70, 1.5), (72, .5), (74, 2), (72, 4),
          (69, 1), (76, 2), (74, 1), (72, 2), (70, 1), (69, 1), (67, 1.5), (69, .5), (70, 1), (73, 1), (74, 4)]
CH2 = [(F - 12, mj), (D, mn), (Bb - 12, mj), (F - 12, mj), (A - 12, mn), (F - 12, mj), (A - 12, mj), (D, mn)]
# The Formic motif: whole tones and a tritone.
HIVE = [(62, 1.5), (64, .5), (68, 2), (66, 1), (64, 1), (60, 2), (62, 1.5), (68, .5), (70, 2), (69, 4)]


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4, hold=None):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        if k is None: continue
        s.n(inst, beat + i * step, hold or max(step * 1.8, .6), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def ost(s, inst, beat, c, vel=70, step=.5, pat=(0, 0, 2, 0, 1, 0, 2, 1), length=4, gate=.6):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        if k is None: continue
        s.n(inst, beat + i * step, step * gate, c[k % len(c)] + 12 * (k // len(c)), vel + (12 if i % 4 == 0 else 0))


def kit(s, b, kick=(0, 2), snare=(1, 3), hat=.5, vel=80, sn=38):
    for k in kick: s.n('dr', b + k, .2, 36, vel + 10)
    for k in snare: s.n('dr', b + k, .2, sn, vel)
    if hat:
        for i in range(int(4 / hat)): s.n('dr', b + i * hat, .1, 42, vel - 30 + (10 if i % 2 == 0 else 0))


def taiko(P, b, g=.6, pat=((0, 'lo'), (1.5, 'mid'), (2, 'lo'), (3, 'mid'), (3.5, 'hi'))):
    for i, (k, d) in enumerate(pat): P.hit(d, b + k, g * (1 if d == 'lo' else .6), (-.3, .3)[i % 2] if d != 'lo' else 0)


def bars(prog):
    for i, (r, q) in enumerate(prog): yield i, i * 4, r, q(r)


def out(name, s, P=None, g=.3, sec=3, wet=.25, level=.11):
    a = s.render(name)
    if P: a = add(a, P.buf, g)
    loop_out(name, s, hall(a, sec, wet), level)


def half(m, a, b):
    t, o = 0, []
    for p, d in m:
        if a <= t < b: o.append((p, d))
        t += d
    return o


def theme():
    s = more(Score(80, 16, 1), 'str', 'slow', 'cb', 'vc', 'ooh', 'ch', 'horn', 'harp', 'pno', 'timp', 'track', 'tbn'); P = Perc(s)
    for i, b, r, c in bars(CH + CH2):
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, up(c), 55 + i * 2)
        ost(s, 'vc', b, c, 55 + i * 2, .5, (0, 2, 3, 2, 1, 2, 3, 2))
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 50 + i * 2)
        if i % 4 == 0: s.n('track', b, 16, [low(r) + 12, low(r) + 19], 45)
        if i >= 8:
            s.n('timp', b, 1, low(r) + 12, 75); s.n('timp', b + 2.5, 1, low(r) + 12, 55); P.hit('lo', b, .45); arp(s, 'harp', b, up(c), 50)
        if i >= 12: s.n('tbn', b, 4, c[:2], 60)
    s.mel('pno', 0, half(THEME, 0, 16), 72, 12); s.mel('horn', 16, half(THEME, 16, 32), 78, -12)
    s.mel('str', 32, THEME2, 90); s.mel('horn', 32, THEME2, 82, -12)
    out('theme', s, P, .3, 3, .25, .12)


def tense():
    s = more(Score(92, 16, 2), 'cb', 'trem', 'slow', 'pizz', 'pno', 'horn', 'tbn', 'metal', 'str'); P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (A - 12, mj), (D, mn), (Eb, mj), (G - 12, mn), (A - 12, mj)] * 2
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, [c[0] + 12, c[2] + 12], 50)
        ost(s, 'str', b, c, 52, .5, (0, None, 0, 0, None, 0, 2, None))
        ost(s, 'pizz', b, up(c), 55, .5, (2, None, None, 1, None, None, 3, None))
        P.hit('lo', b, .4); P.hit('lo', b + .75, .2)
        if i % 4 == 0: s.n('metal', b, 16, up(c), 40)
        if i >= 8: s.n('trem', b, 4, [c[1] + 24], 38)
        if i % 2: s.n('pno', b + 3, 1, c[0] + 24, 50)
    s.mel('horn', 16, [(57, 3), (58, 1), (58, 4), (55, 3), (58, 1), (57, 4)], 62)
    s.mel('tbn', 48, [(45, 3), (46, 1), (46, 4), (43, 3), (46, 1), (45, 4)], 62)
    out('tense', s, P, .3, 2.6, .22, .1)


def mystery():
    s = more(Score(72, 12, 3), 'slow', 'cb', 'vib', 'harp', 'cl', 'bowed', 'pizz', 'vc')
    prog = [(E, mn), (C, mj), (A - 12, mn), (B - 12, mj), (E, mn), (F - 12, mj), (D, mn), (B - 12, mj), (C, mj), (A - 12, mn), (F - 12, mj), (B - 12, mj)]
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 62); s.n('slow', b, 4, [c[0] + 12, c[1] + 12, c[2] + 12, c[0] + 26], 48)
        arp(s, 'harp', b, up(c), 48, .5, (0, 2, 4, None, 3, None, 5, None))
        if i % 2 == 0: s.n('bowed', b, 8, up(c), 45)
        s.n('vib', b + 1.5, 2, c[1] + 24, 45); s.n('pizz', b, .5, c[0], 60); s.n('pizz', b + 2.5, .5, c[2], 50)
    s.mel('cl', 8, [(69, 2), (72, 1), (71, 1), (71, 3), (None, 1), (71, 2), (74, 1), (76, 1), (77, 3), (None, 1)], 60)
    s.mel('vc', 32, [(55, 3), (52, 1), (57, 4), (57, 2), (60, 2), (59, 4)], 65)
    out('mystery', s, None, 0, 3.2, .28, .1)


def home():
    s = more(Score(84, 16, 4, 3), 'pno', 'gtr', 'cl', 'vc', 'slow', 'fl')
    prog = [(G - 12, mj), (E, mn), (C, mj), (D, mj), (G - 12, mj), (B - 12, mn), (A - 12, mn), (D, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('pno', b, 3, low(r), 55); arp(s, 'gtr', b, up(c), 55, .5, (0, 2, 3, 4, 3, 2), 3)
        s.n('slow', b, 3, up(c), 40 if i < 8 else 50)
    m = [(67, 1), (74, 2), (74, 1), (71, 2), (72, 2), (76, 1), (74, 3), (71, 1), (74, 1), (79, 1), (78, 2), (74, 1), (72, 2), (69, 1), (69, 3)]
    s.mel('cl', 0, m, 64); s.mel('fl', 24, m, 60); s.mel('vc', 24, [(55, 3), (52, 3), (52, 3), (54, 3), (55, 3), (54, 3), (52, 3), (54, 3)], 55)
    out('home', s, None, 0, 2.2, .2, .1)


def dread():
    s = more(Score(56, 12, 5), 'cb', 'trem', 'slow', 'ch', 'tbn', 'pno', 'sw', 'vc'); P = Perc(s)
    prog = [D - 12, D - 12, Eb - 12, D - 12, Bb - 12, Bb - 12, Ab - 12, A - 12, D - 12, Eb - 12, G - 12, A - 12]
    for i, r in enumerate(prog):
        b = i * 4; c = mj(r) if r in (Eb - 12, Bb - 12, A - 12) else [r, r + 3, r + 6] if r == Ab - 12 else mn(r)
        s.n('cb', b, 4, r - 12 if r >= 45 else r, 85); s.n('slow', b, 4, [c[0] + 12, c[2] + 12, c[0] + 24], 55)
        s.n('trem', b, 4, [c[1] + 36, c[2] + 36], 34)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 50); P.hit('lo', b, .5)
        if i >= 4: s.n('ch', b, 4, up(c), 46)
        for k, p in ((0, 0), (1.5, 2), (2.5, 1)): s.n('pno', b + k, 1.5, c[p] + 36, 40)
    s.mel('tbn', 16, [(46, 3), (None, 1), (50, 3), (None, 1), (44, 4), (45, 4)], 58)
    s.mel('vc', 32, [(62, 3), (63, 1), (63, 2), (62, 2), (58, 4), (57, 4)], 66)
    out('dread', s, P, .3, 3.5, .3, .1)


def sad():
    s = more(Score(62, 12, 6), 'pno', 'slow', 'vc', 'cb', 'vln', 'ooh')
    prog = CH[:4] + [(G - 12, mn), (D, mn), (Bb - 12, mj), (A - 12, mj)] + CH[4:]
    for i, b, r, c in bars(prog):
        s.n('pno', b, 4, low(r), 52); arp(s, 'pno', b, up(c) if c[0] < 48 else c, 42, 1, (0, 2, 3, 4))
        if i >= 2: s.n('slow', b, 4, up(c), 42 + i * 2)
        if i >= 4: s.n('cb', b, 4, low(r), 58)
        if i >= 8: s.n('ooh', b, 4, up(c), 45)
    s.mel('pno', 0, half(THEME, 0, 16), 62, 12)
    s.mel('vc', 16, [(58, 3), (57, 1), (57, 2), (53, 2), (53, 2), (58, 2), (57, 4)], 72)
    s.mel('vln', 32, half(THEME, 16, 32), 66)
    out('sad', s, None, 0, 3.2, .28, .1)


def launch():
    s = more(Score(100, 20, 7), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tbn', 'timp', 'dr', 'track'); P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (C, mj)] + CH + CH2
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 80); s.n('slow', b, 4, up(c), 55 + i * 2)
        ost(s, 'vc', b, c, 60 + i * 2, .5 if i < 4 else .25, (0, 0, 3, 0, 2, 0, 3, 2))
        if i >= 4: taiko(P, b, .5); s.n('timp', b, 1, low(r) + 12, 75)
        else: P.hit('lo', b, .5); P.hit('lo', b + 2, .35)
        if i >= 8: s.n('ch', b, 4, up(c), 65)
        if i >= 12: s.n('tbn', b, 4, c, 68)
        if i in (4, 12): s.n('dr', b, 2, 49, 80)
        if i % 4 == 0: s.n('track', b, 16, [low(r) + 12, low(r) + 19], 45)
    s.mel('horn', 16, THEME, 90, -12); s.mel('str', 48, THEME2, 95); s.mel('horn', 48, THEME2, 88, -12)
    out('launch', s, P, .3, 2.6, .22, .12)


def station():
    s = more(Score(88, 16, 8), 'slow', 'cb', 'syn', 'ep', 'horn', 'pizz', 'atmo', 'dr', 'bass')
    prog = [(E, mn), (C, mj), (G - 12, mj), (D, mj), (E, mn), (C, mj), (A - 12, mn), (B - 12, mn)] * 2
    for i, b, r, c in bars(prog):
        s.n('syn', b, 4, up(c), 50); s.n('slow', b, 4, c, 45)
        ost(s, 'bass', b, [low(r)], 55, .5, (0, None, 0, 3, None, 0, None, 0))
        arp(s, 'ep', b, up(c), 45, .5, (0, 2, 4, 3, None, 2, 5, None))
        kit(s, b, (0, 2.5), (3,), 1, 45, 37)
        if i % 4 == 0: s.n('atmo', b, 16, up(c), 40)
    s.mel('horn', 16, [(59, 2), (64, 2), (64, 3), (62, 1), (60, 2), (64, 2), (62, 4)], 62)
    s.mel('horn', 48, [(59, 2), (64, 2), (67, 3), (64, 1), (64, 2), (60, 2), (62, 4)], 66)
    out('station', s, None, 0, 2.6, .22, .1)


def arcade():
    s = more(Score(128, 24, 9), 'bass2', 'sq', 'saw', 'poly', 'dr', 'glass')
    prog = [(A - 12, mn), (F - 12, mj), (C, mj), (G - 12, mj)] * 6
    for i, b, r, c in bars(prog):
        ost(s, 'bass2', b, [low(r)], 75, .5, (1, 0, 1, 0), 4, .8)
        ost(s, 'sq', b, up(c), 48, .25, (0, 1, 2, 3, 4, 3, 2, 1), 4, .7)
        s.n('poly', b, 4, up(c), 50); kit(s, b, (0, 1, 2, 3), (1, 3), .5, 70, 39)
        if i % 8 == 0: s.n('dr', b, 2, 49, 70)
    m = [(69, 1), (76, 1.5), (74, .5), (72, 1), (72, 1.5), (69, .5), (72, 2), (67, 1), (72, 1.5), (74, .5), (76, 1), (74, 3), (None, 1)]
    m2 = [(81, .5), (79, .5), (76, 1), (79, 1), (76, 1), (77, 1.5), (76, .5), (72, 2), (76, .5), (74, .5), (72, 1), (76, 1), (79, 1), (79, 2), (74, 2)]
    s.mel('saw', 16, m, 70); s.mel('saw', 32, m2, 70, -12); s.mel('glass', 48, m, 70, 12); s.mel('saw', 64, m, 72); s.mel('saw', 80, m2, 72, -12)
    out('arcade', s, None, 0, 1.6, .15, .11)


def battle():
    s = more(Score(132, 24, 10), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tbn', 'tpt', 'timp', 'dr', 'bass'); P = Perc(s)
    prog = CH + [(D, mn), (C, mj), (Bb - 12, mj), (A - 12, mj), (G - 12, mn), (D, mn), (Eb, mj), (A - 12, mj)] + CH2
    for i, b, r, c in bars(prog):
        ost(s, 'vc', b, c, 85, .25, (0, 0, 3, 0, 0, 0, 2, 0, 0, 0, 3, 0, 1, 0, 2, 0))
        ost(s, 'bass', b, [low(r)], 60, .5, (0, 0, None, 0, 0, None, 0, 0))
        s.n('slow', b, 4, up(c), 65); s.n('cb', b, 4, low(r), 80)
        taiko(P, b, .6, ((0, 'lo'), (.75, 'mid'), (1.5, 'lo'), (2.5, 'mid'), (3, 'lo'), (3.5, 'hi'), (3.75, 'hi')))
        for k in range(8): s.n('dr', b + k * .5, .1, 38, 55 if k % 2 else 35)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c, 78); s.n('timp', b + k, .5, low(r) + 12, 80)
        if i >= 8: s.n('ch', b, 4, up(c), 72)
        if i % 8 == 0: s.n('dr', b, 2, 49, 85)
    s.mel('horn', 0, THEME, 98, -12)
    mid = [(74, 2), (77, 2), (76, 3), (72, 1), (74, 2), (70, 2), (73, 4), (74, 2), (79, 2), (77, 3), (74, 1), (75, 2), (79, 2), (76, 4)]
    s.mel('str', 32, mid, 95); s.mel('tpt', 32, mid, 80, -12)
    s.mel('str', 64, THEME2, 100); s.mel('horn', 64, THEME2, 98, -12); s.mel('tpt', 64, THEME2, 82)
    out('battle', s, P, .32, 2.2, .2, .13)


def fairy():
    s = more(Score(96, 20, 11, 3), 'cel', 'harp', 'pizz', 'fl', 'ob', 'slow', 'ooh', 'glock', 'box')
    prog = [(C, mj), (D, mj), (A - 12, mn), (E, mn), (F - 12, mj), (C, mj), (D, mn), (G - 12, mj), (Ab - 12, mj), (G - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('pizz', b, .5, low(r) + 12, 70); s.n('pizz', b + 1, .5, up(c)[1:], 50); s.n('pizz', b + 2, .5, up(c)[1:], 50)
        arp(s, 'harp', b, up(c), 50, .5, (0, 2, 3, 4, 5, 4), 3); s.n('slow', b, 3, up(c), 45)
        if i >= 10: s.n('ooh', b, 3, up(c), 50)
    m = [(76, 1), (79, 1), (84, 1), (81, 2), (78, 1), (76, 1), (81, 1), (79, 1), (79, 3), (77, 1), (81, 1), (84, 1), (79, 2), (76, 1), (77, 1), (76, 1), (74, 1), (74, 3), (75, 2), (72, 1), (74, 3)]
    s.mel('cel', 0, m, 75); s.mel('fl', 30, m, 68); s.mel('ob', 30, m, 50, -12); s.mel('glock', 30, half(m, 0, 12), 45, 12)
    out('fairy', s, None, 0, 2.6, .25, .1)


def wonder():
    s = more(Score(72, 12, 12), 'ch', 'ooh', 'slow', 'cb', 'harp', 'cel', 'horn', 'halo', 'bells', 'timp', 'str')
    prog = [(D, mj), (Bb - 12, mj), (Fs - 12, mj), (D, mj), (B - 12, mn), (G - 12, mj), (Eb, mj), (A - 12, mj), (D, mj), (F - 12, mj), (Bb - 12, mj), (A - 12, mj)]
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 72); s.n('slow', b, 4, up(c) + [c[0] + 24], 60); s.n('ch', b, 4, up(c), 60); s.n('halo', b, 4, up(c, 24), 42)
        arp(s, 'harp', b, up(c), 50, .5, (0, 2, 3, 5, 6, 5, 3, 2))
        if i % 4 == 0: s.n('bells', b, 4, c[0] + 24, 52); s.n('timp', b, 2, low(r) + 12, 60)
    s.mel('horn', 16, [(59, 2), (62, 2), (62, 3), (59, 1), (58, 2), (63, 2), (61, 4), (62, 1), (69, 2), (66, 1), (69, 3), (65, 1), (65, 2), (62, 2), (64, 4)], 72)
    out('wonder', s, None, 0, 3.6, .3, .11)


def nets():
    s = more(Score(108, 20, 13), 'bass', 'ep', 'mar', 'syn', 'dr', 'echo', 'pizz', 'vc', 'cl')
    prog = [(G - 12, mn), (Eb, mj), (Bb - 12, mj), (F - 12, mj), (G - 12, mn), (C, mn), (Eb, mj), (D, mj), (C, mn), (D, mj)] * 2
    for i, b, r, c in bars(prog):
        ost(s, 'mar', b, up(c), 55, .25, (0, 2, 3, 2, 4, 2, 3, 2, 1, 2, 3, 5, 4, 3, 2, 1), 4, .8)
        ost(s, 'bass', b, [low(r)], 60, .5, (0, None, 0, 0, None, 0, 3, None))
        s.n('syn', b, 4, up(c), 45); kit(s, b, (0, 1.75, 2.5), (1, 3), .5, 52, 37)
        if i % 2: s.n('echo', b + 2, 1, c[2] + 24, 45)
    m = [(70, 1.5), (69, .5), (67, 2), (67, 1), (70, 1), (75, 2), (74, 3), (70, 1), (72, 4)]
    s.mel('cl', 16 - 16, m, 60); s.mel('ep', 40, m, 65); s.mel('vc', 56, [(55, 4), (55, 4), (58, 4), (57, 4), (55, 4), (54, 4)], 60)
    out('nets', s, None, 0, 2, .18, .1)


def dragon():
    s = more(Score(112, 20, 14), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tbn', 'tpt', 'timp', 'dr', 'tuba'); P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (C, mj)] + CH + CH2
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 80); s.n('slow', b, 4, up(c), 62)
        ost(s, 'vc', b, c, 78, .5, (0, 0, 2, 0, 3, 0, 2, 1))
        for k, v in ((0, 80), (.75, 50), (1, 70), (1.5, 45), (2, 80), (2.5, 50), (2.75, 55), (3, 75), (3.5, 60)): s.n('dr', b + k, .1, 38, v)
        P.hit('lo', b, .55); P.hit('mid', b + 2.5, .35); s.n('timp', b, 1, low(r) + 12, 80); s.n('timp', b + 3, .5, low(r) + 12, 65)
        s.n('tuba', b, 1, low(r), 75); s.n('tuba', b + 2, 1, low(r), 65)
        if i >= 4:
            for k in (0, 1.5, 3): s.n('tbn', b + k, .7, c, 72)
        if i >= 12: s.n('ch', b, 4, up(c), 72)
        if i in (4, 12): s.n('dr', b, 2, 49, 85)
    s.mel('tpt', 0, [(62, .75), (62, .25), (69, 3), (None, 4), (65, .75), (65, .25), (70, 3), (72, 4)], 75)
    s.mel('horn', 16, THEME, 98, -12); s.mel('tpt', 32, half(THEME, 16, 32), 80)
    s.mel('str', 48, THEME2, 100); s.mel('horn', 48, THEME2, 95, -12); s.mel('tpt', 48, THEME2, 85)
    out('dragon', s, P, .3, 2.4, .2, .125)


def fleet():
    s = more(Score(116, 24, 15), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tbn', 'timp', 'dr', 'bass', 'saw', 'track'); P = Perc(s)
    prog = [(E, mn), (C, mj), (G - 12, mj), (D, mj), (E, mn), (C, mj), (A - 12, mn), (B - 12, mj)] + [(r + 2, q) for r, q in CH] + [(r + 2, q) for r, q in CH2]
    for i, b, r, c in bars(prog):
        ost(s, 'saw', b, up(c), 40, .25, (0, 2, 3, 2, 4, 2, 3, 2), 4, .5)
        ost(s, 'bass', b, [low(r)], 65, .5, (0, 0, 0, 3, 0, 0, 0, 3))
        ost(s, 'vc', b, c, 72, .5, (0, None, 0, 0, None, 0, 2, 0))
        s.n('slow', b, 4, up(c), 62); s.n('cb', b, 4, low(r), 78)
        taiko(P, b, .55); kit(s, b, (0, 2.5), (1, 3), .5, 55)
        if i % 4 == 0: s.n('track', b, 16, [low(r) + 12, low(r) + 19], 45)
        if i >= 8: s.n('ch', b, 4, up(c), 68); s.n('tbn', b, 1.5, c, 72); s.n('tbn', b + 2.5, 1, c, 65)
        if i % 8 == 0: s.n('dr', b, 2, 49, 80)
    s.mel('horn', 0, [(52, 2), (59, 2), (60, 3), (59, 1), (59, 2), (55, 2), (57, 4), (52, 2), (59, 2), (64, 3), (60, 1), (60, 2), (57, 2), (59, 4)], 90)
    s.mel('horn', 32, THEME, 95, -10); s.mel('str', 32, THEME, 85, 2)
    s.mel('str', 64, THEME2, 98, 2); s.mel('horn', 64, THEME2, 95, -10)
    out('fleet', s, P, .3, 2.6, .22, .125)


def lake():
    s = more(Score(66, 12, 16), 'gtr', 'pno', 'slow', 'vc', 'fl', 'ob', 'cb', 'harp')
    prog = [(G - 12, mj), (D, mj), (E, mn), (C, mj), (G - 12, mj), (B - 12, mn), (C, mj), (D, mj), (E, mn), (C, mj), (A - 12, mn), (D, mj)]
    for i, b, r, c in bars(prog):
        arp(s, 'gtr', b, up(c), 52, .5, (0, 2, 3, 4, 5, 4, 3, 2)); s.n('slow', b, 4, up(c), 45); s.n('cb', b, 4, low(r), 52)
        s.n('pno', b + 2, 2, c[1] + 24, 40)
    s.mel('fl', 0, [(74, 3), (71, 1), (74, 2), (78, 2), (79, 3), (76, 1), (76, 4)], 60)
    s.mel('vc', 16, [(55, 1), (62, 2), (59, 1), (62, 3), (59, 1), (60, 2), (64, 2), (62, 4)], 68)
    s.mel('ob', 32, [(71, 2), (76, 2), (76, 3), (72, 1), (72, 2), (69, 2), (66, 4)], 58)
    out('lake', s, None, 0, 2.8, .25, .1)


def eros():
    s = more(Score(70, 12, 17), 'cb', 'slow', 'bowed', 'scifi', 'kal', 'voice', 'bass', 'shak', 'metal'); P = Perc(s)
    prog = [(D, lambda r: [r, r + 1, r + 7]), (D, mn), (Bb - 12, mj), (Ab - 12, mj), (D, mn), (Eb, mj), (C, mn), (A - 12, lambda r: [r, r + 5, r + 7]), (D, mn), (Bb - 12, mj), (Ab - 12, mj), (A - 12, mn)]
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, 38 if i % 4 < 2 else low(r), 70); s.n('bowed', b, 4, up(c), 50); s.n('slow', b, 4, c, 45)
        ost(s, 'kal', b, up(c), 45, .5, (0, None, 2, 3, None, 1, None, 4))
        P.hit('lo', b, .35); P.hit('mid', b + 2.75, .15, .3)
        if i % 4 == 2: s.n('scifi', b, 8, up(c), 35)
        if i >= 6: s.n('voice', b, 4, up(c), 45)
    s.mel('shak', 8, HIVE, 58); s.mel('shak', 32, HIVE, 55, -5)
    out('eros', s, P, .3, 3.6, .3, .1)


def final():
    s = more(Score(124, 24, 18), 'str', 'slow', 'trem', 'cb', 'vc', 'ch', 'horn', 'tbn', 'tuba', 'timp', 'dr', 'bass', 'tpt'); P = Perc(s)
    prog = [(D, mn), (D, mn), (Ab - 12, mj), (A - 12, mj), (D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj)] + CH + [(Bb - 12, mj), (C, mj), (D, mn), (D, mn), (G - 12, mn), (Eb, mj), (A - 12, mj), (A - 12, mj)]
    for i, b, r, c in bars(prog):
        ost(s, 'vc', b, c, 88, .25, (0, 0, 0, 3, 0, 0, 2, 0))
        ost(s, 'bass', b, [low(r)], 65, .5, (0, 0, 0, 0))
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, up(c), 70); s.n('ch', b, 4, up(c), 70 + (i % 8) * 3); s.n('trem', b, 4, up(c, 24), 50)
        taiko(P, b, .7, ((0, 'lo'), (.5, 'mid'), (1, 'lo'), (1.75, 'hi'), (2, 'lo'), (2.75, 'mid'), (3, 'lo'), (3.5, 'mid')))
        for k in (0, .75, 1.5, 3): s.n('tbn', b + k, .5, c, 82); s.n('timp', b + k, .4, low(r) + 12, 85)
        s.n('tuba', b, 2, low(r), 80)
        if i % 4 == 0: s.n('dr', b, 2, 49, 90)
    s.mel('horn', 0, HIVE, 95, -12); s.mel('horn', 16, [(50, 2), (57, 2), (58, 4), (58, 2), (55, 2), (57, 4)], 98)
    s.mel('str', 32, THEME, 102, 12); s.mel('horn', 32, THEME, 102, -12); s.mel('tpt', 32, THEME, 88)
    end = [(74, 3), (77, 1), (76, 3), (72, 1), (74, 8), (79, 3), (77, 1), (75, 4), (76, 4), (73, 4)]
    s.mel('str', 64, end, 105); s.mel('horn', 64, end, 102, -12); s.mel('ch', 64, end, 90, -12)
    out('final', s, P, .32, 2.6, .22, .135)


def colony():
    s = more(Score(84, 16, 19), 'str', 'slow', 'cb', 'vc', 'ooh', 'horn', 'harp', 'kal', 'fl', 'new', 'pan')
    prog = [(F - 12, mj), (G - 12, mj), (A - 12, mn), (C, mj), (F - 12, mj), (G - 12, mj), (E, mn), (A - 12, mn)] + CH2
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 62); s.n('slow', b, 4, up(c), 55); arp(s, 'harp', b, up(c), 50)
        ost(s, 'kal', b, up(c, 12), 45, .5, (0, None, 2, None, 3, 2, None, 4))
        if i % 4 == 0: s.n('new', b, 16, up(c), 40)
        if i >= 8: s.n('ooh', b, 4, up(c), 55)
    s.mel('pan', 0, [(69, 2), (72, 2), (71, 3), (74, 1), (72, 2), (76, 2), (76, 4), (77, 2), (76, 1), (72, 1), (74, 3), (71, 1), (71, 2), (67, 2), (69, 4)], 66)
    s.mel('str', 32, THEME2, 78); s.mel('horn', 32, THEME2, 66, -12); s.mel('fl', 48, half(THEME2, 16, 32), 55, 12)
    out('colony', s, None, 0, 3, .26, .11)


def queen():
    s = more(Score(60, 12, 20), 'ooh', 'ch', 'slow', 'vc', 'vln', 'cb', 'vib', 'halo', 'harp', 'voice', 'eng')
    prog = [(D, mn), (G - 12, mj), (Bb - 12, mj), (F - 12, mj), (D, mn), (E, mj), (G - 12, mn), (A - 12, mj), (Bb - 12, mj), (F - 12, mj), (C, mj), (D, mj)]
    for i, b, r, c in bars(prog):
        s.n('cb', b, 4, low(r), 60); s.n('halo', b, 4, up(c) + [c[0] + 26], 48); s.n('ooh', b, 4, up(c), 58); s.n('slow', b, 4, c, 50)
        if i >= 4: s.n('ch', b, 4, [c[1] + 12, c[2] + 12], 52)
        s.n('vib', b + 1, 2, c[2] + 24, 42); s.n('vib', b + 2.5, 2, c[1] + 24, 38)
        arp(s, 'harp', b, up(c), 40, 1, (0, 2, 4, 5))
    s.mel('eng', 0, [(69, 3), (71, 1), (71, 2), (67, 2), (70, 3), (74, 1), (72, 4)], 60)
    s.mel('vc', 16, [(50, 1), (57, 2), (62, 1), (59, 3), (56, 1), (58, 2), (62, 2), (61, 4)], 70)
    s.mel('vln', 32, [(74, 3), (77, 1), (77, 2), (72, 2), (76, 3), (74, 1), (78, 4)], 64); s.mel('voice', 32, [(62, 4), (60, 4), (64, 4), (66, 4)], 55)
    out('queen', s, None, 0, 3.8, .32, .1)


def trailer():
    """Thirty seconds at 120 bpm, 15 bars: hush, the Battle Room, the fleet, the last dive, the title."""
    s = more(Score(120, 15, 21), 'str', 'slow', 'trem', 'cb', 'vc', 'ch', 'ooh', 'horn', 'tbn', 'tpt', 'timp', 'pno', 'dr', 'bass', 'saw'); P = Perc(s, 1)
    prog = CH[:2] + CH[:4] + [(G - 12, mn), (Bb - 12, mj), (Eb, mj), (A - 12, mj)] + CH2[:3]
    for i, b, r, c in bars(prog):
        s.n('slow', b, 4, up(c), 70 + i * 3); s.n('cb', b, 4, low(r), 90)
        if i < 2:
            arp(s, 'pno', b, up(c), 70); s.n('ooh', b, 4, up(c), 75); P.hit('lo', b, .6)
            continue
        ost(s, 'vc', b, c, 105, .25, (0, 0, 3, 0, 0, 0, 2, 0)); ost(s, 'bass', b, [low(r)], 80, .5, (0, 0, 0, 3))
        s.n('ch', b, 4, up(c), 95 + i * 2)
        for k in (0, .75, 1.5, 2, 3): P.hit('lo', b + k, .9 if k in (0, 2) else .6); s.n('timp', b + k, .4, low(r) + 12, 105)
        for k in range(8): s.n('dr', b + k * .5, .2, 38, 85 if k % 2 else 60)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100)
        if i >= 6: ost(s, 'saw', b, up(c), 55, .25, (0, 2, 3, 4), 4, .5); s.n('trem', b, 4, up(c, 24), 75)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.3)
    s.mel('pno', 0, half(THEME, 0, 8), 90, 12)
    s.mel('horn', 8, half(THEME, 0, 16), 115, -12); s.mel('str', 8, half(THEME, 0, 16), 110, 12)
    s.mel('horn', 24, [(55, 2), (58, 2), (62, 3), (58, 1), (58, 2), (63, 2), (61, 4)], 118); s.mel('tpt', 24, [(67, 2), (70, 2), (74, 3), (70, 1), (70, 2), (75, 2), (73, 4)], 100)
    s.mel('str', 40, half(THEME2, 0, 12), 120, 12); s.mel('horn', 40, half(THEME2, 0, 12), 120, -12); s.mel('tpt', 40, half(THEME2, 0, 12), 110)
    c = mn(D - 12)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('horn', 52, 7, up(c), 118); s.n('tbn', 52, 7, c, 118); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.6)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 38, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'tense', 'mystery', 'home', 'dread', 'sad', 'launch', 'station', 'arcade', 'battle', 'fairy', 'wonder', 'nets', 'dragon', 'fleet', 'lake', 'eros', 'final', 'colony', 'queen']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/enders-game/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
