# Original score for The Integral Trees, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/integral-trees/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/integral-trees'))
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
         'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'halo': (HALO, 85, 64), 'box': (BOX, 90, 80), 'vib': (VIB, 90, 40), 'mar': (MAR, 100, 60), 'bells': (BELLS, 80, 70), 'eng': (ENG, 95, 60), 'cry': (CRYSTAL, 75, 90), 'pan': (75, 100, 70), 'shaku': (77, 95, 55), 'kal': (108, 100, 80), 'tpt': (TPT, 95, 70), 'tuba': (TUBA, 100, 64), 'brass': (BRASS, 95, 64), 'bass': (BASS, 90, 64), 'taiko': (TAIKO, 110, 64), 'bowed': (92, 85, 64), 'poly': (90, 70, 64), 'org': (ORGAN, 80, 64), 'koto': (107, 95, 40), 'saw': (SAW, 60, 64), 'steel': (114, 80, 80), 'rain': (96, 80, 64)}
    for n in names: s.inst(n, *K[n])
    return s


# The theme of the Smoke Ring, in D dorian: a climbing fifth, then a long drift down. Eight bars.
THEME = [(62, 1), (69, 2), (67, 1), (69, 1.5), (72, .5), (71, 2), (67, 1), (64, 1), (67, 1), (72, 1), (71, 3), (None, 1),
         (62, 1), (69, 2), (72, 1), (74, 2), (72, 1), (69, 1), (67, 1.5), (69, .5), (64, 1), (67, 1), (62, 3), (None, 1)]
A1, A2 = THEME[:12], THEME[12:]
CH = [(D, mn), (G - 12, mj), (C, mj), (G - 12, mj), (D, mn), (Bb - 12, mj), (C, mj), (D, mn)]
# The rising answer.
RISE = [(65, 1.5), (67, .5), (69, 2), (72, 2), (74, 2), (76, 1.5), (74, .5), (72, 1), (67, 1), (69, 4),
        (70, 1.5), (69, .5), (67, 2), (65, 1), (69, 1), (74, 2), (72, 1.5), (70, .5), (67, 1), (64, 1), (69, 4)]
CH2 = [(F - 12, mj), (Bb - 12, mj), (C, mj), (D, mn), (G - 12, mn), (D, mn), (C, mj), (A - 12, mj)]
assert sum(d for _, d in THEME) == 32 and sum(d for _, d in A1) == 16 and sum(d for _, d in RISE) == 32


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4, leg=1.8):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        if k is None: continue
        s.n(inst, beat + i * step, max(step * leg, .2), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def ost(s, inst, b, c, vel=80, pat=(0, 0, 2, 0, 1, 0, 2, 1), step=.5, tr=0):
    for k in range(int(4 / step)):
        s.n(inst, b + k * step, step * .7, c[pat[k % len(pat)]] + tr, vel + (12 if k % 4 == 0 else 0))


def theme():
    s = ens(Score(80, 16, 1), 'str', 'slow', 'cb', 'vc', 'ooh', 'ch', 'horn', 'harp', 'cel', 'pan', 'timp', 'pad', 'tbn')
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 72); s.n('slow', b, 4, up(c), 55 + (18 if i >= 8 else 0)); s.n('pad', b, 4, c, 50)
        arp(s, 'harp', b, up(c), 52, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 48 + i * 2)
        if i % 2 == 1: arp(s, 'cel', b + 2, up(c, 24), 42, .5, (4, 2, 3, 1), 2)
        if i >= 8:
            s.n('timp', b, 1, low(r) + 12, 70); s.n('timp', b + 2.5, 1, low(r) + 12, 50); ost(s, 'vc', b, c, 55)
            if i % 2 == 0: s.n('tbn', b, 4, c[:2], 55)
    s.mel('horn', 0, A1, 78, -12); s.mel('pan', 16, A2, 74, 12); s.mel('vc', 16, A2, 60, -12)
    s.mel('str', 32, RISE, 88); s.mel('horn', 32, RISE, 80, -12)
    loop_out('theme', s, hall(s.render('theme'), 3.2, .28))


def kendy():
    # Cold, patient machinery: a ticking pulse under a choir that never resolves.
    s = ens(Score(64, 12, 2), 'cb', 'slow', 'ch', 'halo', 'cry', 'tbn', 'bass', 'cel', 'sw', 'timp')
    prog = [(D, mn), (D, mn), (Eb, mj), (D, mn), (Bb - 12, mj), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn), (Eb, mj), (C, mn), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 75); s.n('halo', b, 4, up(c), 60); s.n('slow', b, 4, c, 55)
        arp(s, 'cry', b, up(c), 45, .5, (0, 2, 1, 2, 0, 2, 3, 2))
        for k in (0, 1.5, 3): s.n('bass', b + k, .4, low(r), 55)
        if i >= 4: s.n('ch', b, 4, up(c), 55)
        if i % 4 == 0: s.n('tbn', b, 3, [low(r), low(r) + 7], 65); s.n('timp', b, 1, low(r) + 12, 60)
    m = [(62, 3), (65, 1), (64, 4), (63, 3), (67, 1), (62, 4)]
    s.mel('tbn', 16, m, 70, -12); s.mel('cel', 32, m, 60, 12)
    loop_out('kendy', s, hall(s.render('kendy'), 3.6, .3), .1)


def tuft():
    # Open air and long climbs: hand drums, marimba and pan flute.
    s = ens(Score(96, 16, 3), 'mar', 'kal', 'pan', 'shaku', 'slow', 'cb', 'vc', 'pizz', 'str', 'horn', 'pad', 'dr'); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        arp(s, 'mar', b, up(c), 62, .5, (0, 2, 3, 2, 4, 2, 3, 1))
        arp(s, 'kal', b + .25, up(c, 12), 45, 1, (3, 4, 2, 5))
        s.n('slow', b, 4, up(c), 48); s.n('pad', b, 4, c, 45)
        for k in (0, 1.5, 3): s.n('pizz', b + k, .5, low(r) + 12, 80)
        P.hit('lo', b, .7); P.hit('mid', b + 1.5, .5, -.3); P.hit('mid', b + 2.5, .4, .3); P.hit('hi', b + 3.5, .4, .2)
        for k in range(8): s.n('dr', b + k * .5, .2, 70, 45 if k % 2 else 60)
        if i >= 8: s.n('cb', b, 4, low(r), 65)
    s.mel('pan', 0, THEME, 80, 12)
    s.mel('str', 32, RISE, 72); s.mel('horn', 32, RISE, 62, -12)
    loop_out('tuft', s, hall(add(s.render('tuft'), P.buf, .25), 2.6, .22), .11)


def calm():
    s = ens(Score(72, 16, 4, 3), 'gtr', 'cl', 'vc', 'slow', 'pan', 'kal', 'harp')
    prog = [(D, mn), (C, mj), (G - 12, mj), (D, mn), (F - 12, mj), (C, mj), (G - 12, mj), (A - 12, mn)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('gtr', b, 3, low(r), 58); arp(s, 'gtr', b, up(c), 52, .5, (0, 2, 3, 4, 3, 2), 3)
        s.n('slow', b, 3, up(c), 40 if i < 8 else 50)
        if i % 2: s.n('kal', b + 1.5, 1, c[2] + 24, 45)
    m = [(62, 1), (69, 2), (67, 2), (64, 1), (67, 2), (71, 1), (69, 3), (65, 1), (72, 2), (72, 2), (67, 1), (71, 1), (69, 1), (67, 1), (69, 3)]
    s.mel('cl', 0, m, 64); s.mel('pan', 24, m, 62, 12); s.mel('vc', 24, [(r[0] if r[0] > 45 else r[0] + 12, 3) for r in prog[:8]], 50, -12)
    loop_out('calm', s, hall(s.render('calm'), 2.6, .25), .09)


def battle():
    s = ens(Score(132, 24, 5), 'str', 'vc', 'cb', 'horn', 'tbn', 'tpt', 'ch', 'timp', 'trem', 'dr', 'mar', 'slow'); P = Perc(s)
    prog = CH + CH2 + [(D, mn), (D, mn), (Bb - 12, mj), (C, mj), (D, mn), (Eb, mj), (Bb - 12, mj), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        ost(s, 'vc', b, c, 85); ost(s, 'str', b, c, 70, (0, 2, 1, 2), .5, 12)
        s.n('cb', b, 2, low(r), 90); s.n('cb', b + 2, 2, low(r), 80)
        for k, g in ((0, 1), (.75, .5), (1.5, .8), (2.5, .6), (3, .8)): P.hit('lo', b + k, g)
        for k in (1, 2, 3.5, 3.75): P.hit('mid', b + k, .5, .3 if k > 2 else -.3)
        for k in (0, 1.5, 3): s.n('timp', b + k, .5, low(r) + 12, 90)
        if i % 8 == 0: s.n('dr', b, 2, 49, 95)
        if i >= 8: s.n('ch', b, 4, up(c), 75)
        if i >= 16:
            for k in (0, .75, 1.5): s.n('tbn', b + k, .5, c, 95)
            s.n('trem', b, 4, up(c, 24), 65); arp(s, 'mar', b, up(c), 70, .25, (0, 1, 2, 3, 2, 1))
        elif i % 2 == 1: s.n('tbn', b + 2.5, 1, c[:2], 80)
    s.mel('horn', 0, THEME, 105, -12); s.mel('horn', 32, RISE, 105, -12); s.mel('tpt', 32, RISE, 80)
    s.mel('horn', 64, [(62, 3), (69, 1), (69, 4), (70, 3), (65, 1), (67, 4), (69, 3), (74, 1), (75, 4), (74, 2), (70, 2), (73, 4)], 108, -12)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .35), 2.2, .2), .13)


def war():
    # The war for London Tree: full brass and driving drums.
    s = ens(Score(140, 24, 6), 'str', 'vc', 'cb', 'horn', 'tbn', 'tpt', 'brass', 'ch', 'timp', 'dr', 'tuba', 'bass', 'slow'); P = Perc(s)
    prog = [(D, mn), (Bb - 12, mj), (C, mj), (A - 12, mj)] * 2 + CH + CH2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        ost(s, 'vc', b, c, 90, (0, 0, 0, 2, 0, 0, 1, 2)); ost(s, 'bass', b, c, 70, (0, 0, 0, 0, 0, 0, 2, 0), .5, low(r) - r)
        for k in range(16): s.n('str', b + k * .25, .2, c[[0, 2, 1, 2][k % 4]] + 12 + (12 if i >= 16 else 0), 62 + (14 if k % 4 == 0 else 0))
        for k, g in ((0, 1.1), (1, .6), (1.5, .8), (2, 1), (3, .7), (3.5, .8)): P.hit('lo', b + k, g)
        for k in (1, 3): s.n('dr', b + k, .2, 38, 100)
        if i % 4 == 3:
            for k in range(4): s.n('dr', b + 3 + k * .25, .2, 38, 70 + k * 12); P.hit('mid', b + 3 + k * .25, .6)
        if i % 4 == 0: s.n('dr', b, 2, 49, 105)
        s.n('timp', b, .5, low(r) + 12, 100); s.n('timp', b + 2, .5, low(r) + 12, 90)
        s.n('tuba', b, 4, low(r), 85)
        if i < 8:
            for k in (0, .75, 1.5, 2.5): s.n('brass', b + k, .4, up(c), 95)
        else:
            s.n('ch', b, 4, up(c), 90); s.n('tbn', b, 4, c, 80)
    s.mel('horn', 16, [(62, 2), (69, 2), (70, 4), (67, 2), (72, 2), (73, 4)], 110, -12)
    s.mel('horn', 32, THEME, 112, -12); s.mel('tpt', 32, THEME, 95)
    s.mel('tpt', 64, RISE, 105); s.mel('horn', 64, RISE, 112, -12); s.mel('slow', 64, RISE, 100)
    loop_out('war', s, hall(add(s.render('war'), P.buf, .38), 2.2, .2), .135)


def tense():
    s = ens(Score(100, 16, 7), 'vc', 'cb', 'trem', 'pizz', 'slow', 'horn', 'timp', 'sw', 'kal', 'tbn'); P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (A - 12, mj)] * 2 + [(G - 12, mn), (D, mn), (Eb, mj), (A - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        ost(s, 'vc', b, c, 62, (0, 0, 0, 1, 0, 0, 2, 0)); s.n('cb', b, 4, low(r), 70)
        s.n('trem', b, 4, up(c, 24), 42 + (i % 8) * 3); s.n('sw', b, 4, c, 45)
        P.hit('lo', b, .7); P.hit('lo', b + .4, .4)
        if i % 2: s.n('kal', b + 2.5, .5, c[1] + 24, 50); s.n('kal', b + 3, .5, c[2] + 24, 45)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, low(r) + 12, 40 + k * 5)
    s.mel('horn', 16, [(62, 2), (69, 6), (70, 4), (69, 4)], 70, -12)
    s.mel('tbn', 40, [(67, 4), (65, 4), (63, 4), (64, 4), (62, 8)], 65, -12)
    loop_out('tense', s, hall(add(s.render('tense'), P.buf, .25), 2.8, .25), .1)


def wonder():
    s = ens(Score(92, 16, 8), 'str', 'slow', 'cb', 'vc', 'ch', 'ooh', 'horn', 'harp', 'glock', 'timp', 'fl', 'pad', 'dr')
    for i, (r, q) in enumerate(CH2 + CH):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, up(c), 65); s.n('ch', b, 4, up(c), 65); s.n('pad', b, 4, c + [c[0] + 14], 45)
        arp(s, 'harp', b, up(c), 60, .25, (0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1))
        ost(s, 'vc', b, c, 55, (0, 2, 1, 2))
        s.n('timp', b, 1, low(r) + 12, 70); s.n('timp', b + 1.5, 1, low(r) + 12, 55)
        if i % 8 == 0: s.n('dr', b, 2, 49, 70)
    s.mel('str', 0, RISE, 90); s.mel('horn', 0, RISE, 80, -12)
    s.mel('horn', 32, THEME, 88, -12); s.mel('fl', 32, THEME, 72, 12); s.mel('glock', 32, THEME, 45, 24)
    loop_out('wonder', s, hall(s.render('wonder'), 3.2, .28), .12)


def sorrow():
    s = ens(Score(60, 12, 9), 'vc', 'vln', 'slow', 'cb', 'ooh', 'pno', 'eng')
    prog = [(D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn), (F - 12, mj), (Bb - 12, mj), (A - 12, mj), (G - 12, mn), (D, mn), (Bb - 12, mj), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('slow', b, 4, c, 55); s.n('cb', b, 4, low(r), 55)
        arp(s, 'pno', b, up(c), 40, 1, (0, 2, 4, 3))
        if i >= 4: s.n('ooh', b, 4, up(c), 48)
    s.mel('vc', 0, [(62, 2), (69, 4), (67, 2), (65, 3), (64, 1), (61, 4)], 80, -12)
    s.mel('eng', 16, [(62, 2), (69, 3), (72, 3), (70, 3), (65, 1), (64, 4)], 68)
    s.mel('vln', 32, [(74, 3), (70, 1), (69, 4), (70, 2), (67, 2), (69, 4)], 65)
    loop_out('sorrow', s, hall(s.render('sorrow'), 3.4, .3), .09)


def jungle():
    s = ens(Score(104, 16, 10), 'mar', 'kal', 'shaku', 'koto', 'pad', 'cb', 'ooh', 'dr', 'steel', 'pizz'); P = Perc(s)
    prog = [(E, mn), (E, mn), (D, mj), (C, mj), (E, mn), (G - 12, mj), (A - 12, mj), (B - 12, mn)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        arp(s, 'mar', b, up(c), 60, .25, (0, None, 2, 3, None, 2, 4, None, 1, None, 3, 2, None, 4, 3, None))
        arp(s, 'kal', b, up(c, 12), 50, .75, (2, 4, 3, 5, 1, 3))
        s.n('pad', b, 4, c, 50); s.n('cb', b, 3, low(r), 60)
        for k in (.5, 2, 3.5): s.n('pizz', b + k, .4, low(r) + 12, 75)
        P.hit('lo', b, .6); P.hit('lo', b + 2.5, .5)
        for k, n in ((.5, 63), (1, 64), (1.75, 62), (2.25, 63), (3, 64), (3.5, 63)): s.n('dr', b + k, .2, n, 70)
        for k in range(8): s.n('dr', b + k * .5, .2, 82, 50)
        if i >= 8: s.n('ooh', b, 4, up(c), 45)
    m = [(64, 1.5), (71, 2.5), (69, 1), (71, 1), (74, 2), (73, 3), (69, 1), (67, 4), (64, 1.5), (71, 2.5), (74, 2), (71, 2), (73, 1.5), (76, .5), (73, 2), (71, 4)]
    s.mel('shaku', 0, m, 78); s.mel('koto', 32, m, 85); s.mel('steel', 32, m, 55, 12)
    loop_out('jungle', s, hall(add(s.render('jungle'), P.buf, .22), 2.4, .22), .1)


def london():
    # Stiff, stately and a little cruel.
    s = ens(Score(84, 16, 11), 'str', 'vc', 'cb', 'tbn', 'horn', 'timp', 'dr', 'bsn', 'org', 'slow', 'ob')
    prog = [(C, mn), (Ab - 12, mj), (F - 12, mn), (G - 12, mj), (C, mn), (Eb, mj), (Ab - 12, mj), (G - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 70); s.n('org', b, 4, c, 45); s.n('slow', b, 4, up(c), 50)
        for k in range(4): s.n('vc', b + k, .5, low(r) + 12, 70 if k % 2 == 0 else 55)
        for k, v in ((0, 60), (.75, 40), (1, 55), (2, 60), (2.75, 40), (3, 55), (3.5, 40)): s.n('dr', b + k, .2, 38, v)
        s.n('timp', b, 1, low(r) + 12, 70)
        if i >= 8: s.n('tbn', b, 3, c, 60)
    m = [(60, 1.5), (63, .5), (67, 2), (68, 3), (67, 1), (65, 1.5), (63, .5), (60, 2), (62, 4), (60, 1.5), (63, .5), (67, 2), (70, 3), (67, 1), (68, 2), (65, 2), (67, 4)]
    s.mel('bsn', 0, m, 80, -12); s.mel('ob', 16, m[9:], 55)
    s.mel('horn', 32, m, 85, -12); s.mel('str', 32, m, 72, 12)
    loop_out('london', s, hall(s.render('london'), 2.8, .25), .1)


def space():
    s = ens(Score(56, 10, 12), 'halo', 'bowed', 'sw', 'cel', 'slow', 'cb', 'ooh', 'cry', 'pno')
    prog = [[50, 57, 64, 65], [46, 53, 60, 62], [43, 50, 57, 58], [45, 52, 59, 61], [50, 57, 64, 69], [48, 55, 62, 64], [46, 53, 60, 65], [41, 48, 55, 57], [43, 50, 57, 62], [45, 52, 57, 62]]
    for i, c in enumerate(prog):
        b = i * 4
        s.n('halo', b, 4, up(c[1:]), 60); s.n('bowed', b, 4, c[1:], 55); s.n('cb', b, 4, low(c[0]), 50); s.n('slow', b, 4, c[1:], 42)
        if i >= 5: s.n('ooh', b, 4, up(c[2:]), 45)
        for k in range(3): s.n('cel', b + s.R.choice([0, .5, 1.5, 2, 3]), 1.5, s.R.choice(c[1:]) + 24, 45)
    s.mel('pno', 4, [(62, 2), (69, 6), (67, 2), (69, 6)], 55, 12); s.mel('pno', 24, [(62, 2), (69, 4), (72, 2), (74, 6)], 55, 12)
    loop_out('space', s, hall(s.render('space'), 4.5, .4), .09)


def home():
    # The same theme, arrived in D major.
    s = ens(Score(76, 16, 13), 'str', 'slow', 'cb', 'vc', 'ch', 'ooh', 'horn', 'harp', 'pan', 'gtr', 'cel', 'timp')
    prog = [(D, mj), (G - 12, mj), (B - 12, mn), (A - 12, mj), (D, mj), (G - 12, mj), (A - 12, mj), (D, mj)] * 2
    m = [(62, 1), (69, 2), (67, 1), (69, 1.5), (71, .5), (74, 2), (73, 1), (71, 1), (66, 1), (71, 1), (69, 3), (None, 1),
         (62, 1), (69, 2), (73, 1), (74, 2), (71, 1), (67, 1), (69, 1.5), (71, .5), (73, 1), (76, 1), (74, 3), (None, 1)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 65); s.n('slow', b, 4, up(c), 55 + (15 if i >= 8 else 0))
        arp(s, 'gtr', b, up(c), 55, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 50 if i < 8 else 65)
        if i >= 8: arp(s, 'harp', b, up(c, 12), 50, .5, (0, 2, 4, 5, 6, 5, 4, 2)); s.n('timp', b, 1, low(r) + 12, 55)
    s.mel('pan', 0, m, 78, 12); s.mel('str', 32, m, 88, 12); s.mel('horn', 32, m, 78, -12)
    loop_out('home', s, hall(s.render('home'), 3, .28), .11)


def trailer():
    """Thirty seconds at 120 bpm: awe, flight, war, a held breath, and the title."""
    s = ens(Score(120, 15, 14), 'str', 'slow', 'trem', 'cb', 'vc', 'ch', 'ooh', 'horn', 'tbn', 'tpt', 'brass', 'harp', 'timp', 'cel', 'dr', 'tuba'); P = Perc(s, 1)
    prog = CH[:2] + CH[:4] + [(D, mn), (Bb - 12, mj), (C, mj), (A - 12, mj)] + CH2[:3]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('slow', b, 4, up(c), 65 + i * 3); s.n('cb', b, 4, low(r), 90)
        if i < 2: arp(s, 'cel', b, up(c, 24), 60); s.n('ooh', b, 4, up(c), 75); arp(s, 'harp', b, up(c), 70)
        elif i < 6:
            ost(s, 'vc', b, c, 95, (0, 2, 1, 2)); arp(s, 'harp', b, up(c), 75, .25, (0, 1, 2, 3, 4, 5, 4, 3)); s.n('ch', b, 4, up(c), 90)
            for k in (0, 1.5, 3): s.n('timp', b + k, .5, low(r) + 12, 100); P.hit('lo', b + k, .8)
        elif i < 10:
            ost(s, 'vc', b, c, 110)
            for k in range(16): s.n('str', b + k * .25, .2, c[[0, 2, 1, 2][k % 4]] + 24, 80)
            for k in range(4): P.hit('lo', b + k, 1); s.n('dr', b + k + .5, .2, 38, 90); P.hit('mid', b + k + .75, .6)
            for k in (0, .75, 1.5, 3): s.n('brass', b + k, .5, up(c), 105); s.n('tbn', b + k, .6, c, 105); s.n('timp', b + k, .4, low(r) + 12, 115)
            s.n('ch', b, 4, up(c), 105)
        elif i < 12:
            ost(s, 'vc', b, c, 105, (0, 2, 1, 2)); s.n('ch', b, 4, up(c), 110); s.n('tbn', b, 4, c, 95)
            for k in range(4): s.n('timp', b + k, .5, low(r) + 12, 110); P.hit('lo', b + k, 1)
        else:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 45, 60 + k * 8)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.3)
    s.mel('cel', 0, A1[:6], 85, 12)
    s.mel('horn', 8, A1, 110, -12); s.mel('str', 8, A1, 105, 12)
    s.mel('horn', 24, [(62, 2), (69, 2), (70, 3), (65, 1), (67, 2), (72, 2), (73, 4)], 118, -12); s.mel('tpt', 24, [(62, 2), (69, 2), (70, 3), (65, 1), (67, 2), (72, 2), (73, 4)], 100)
    s.mel('str', 40, RISE[:9], 118, 12); s.mel('horn', 40, RISE[:9], 118, -12); s.mel('tpt', 40, RISE[:9], 105)
    c = mj(D)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('horn', 52, 7, c, 115); s.n('tbn', 52, 7, c, 115); s.n('cb', 52, 7, 26, 120); s.n('tuba', 52, 7, 38, 115)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.6)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 38, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'kendy', 'tuft', 'calm', 'battle', 'war', 'tense', 'wonder', 'sorrow', 'jungle', 'london', 'space', 'home']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/integral-trees/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
