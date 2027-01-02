# Original score for Live Free or Die, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/live-free-or-die/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/live-free-or-die'))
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
         'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'halo': (HALO, 85, 64), 'box': (BOX, 90, 80), 'vib': (VIB, 90, 40), 'mar': (MAR, 100, 60), 'bells': (BELLS, 80, 70), 'eng': (ENG, 95, 60), 'cry': (CRYSTAL, 75, 90), 'tpt': (TPT, 95, 70), 'tuba': (TUBA, 100, 64), 'brass': (BRASS, 95, 64), 'bass': (BASS, 95, 64), 'saw': (SAW, 70, 80), 'steel': (25, 105, 45), 'fid': (110, 90, 75), 'up': (UPRIGHT, 110, 60), 'mute': (MTRPT, 90, 75), 'ep': (4, 95, 50), 'banjo': (105, 85, 85), 'sq': (80, 70, 40), 'poly': (90, 80, 64), 'taiko': (TAIKO, 110, 64)}
    for n in names: s.inst(n, *K[n])
    return s




def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4, leg=1.8):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        s.n(inst, beat + i * step, step * leg, c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def ost(s, inst, beat, c, vel=80, pat=(0, 0, 2, 0, 1, 0, 2, 1), step=.5):
    for i, k in enumerate(pat): s.n(inst, beat + i * step, step * .7, c[k % len(c)] + 12 * (k // len(c)), vel + (12 if i % 3 == 0 else 0))


# The Troy theme in D minor: a rising fifth and a stubborn climb. Eight bars.
Dm, Bb_, F_, C_, Gm, A_, Eb_ = (D, mn), (Bb - 12, mj), (F - 12, mj), (C, mj), (G - 12, mj), (A - 12, mj), (Eb, mj)
Gm = (G - 12, mn)
CH = [Dm, Bb_, F_, C_, Dm, Bb_, Gm, A_]
THEME = [(62, 1.5), (69, .5), (69, 2), (70, 1.5), (69, .5), (65, 2), (65, 1), (69, 1), (72, 1.5), (70, .5), (67, 4),
         (62, 1.5), (69, .5), (74, 2), (74, 1.5), (72, .5), (70, 2), (70, 1), (69, 1), (67, 1), (70, 1), (69, 4)]
CH2 = [F_, C_, Dm, Bb_, F_, C_, Bb_, C_]
THEME2 = [(72, 2), (77, 1.5), (76, .5), (76, 2), (72, 2), (74, 1), (76, 1), (77, 1), (81, 1), (77, 4),
          (77, 1.5), (79, .5), (81, 2), (79, 2), (76, 2), (74, 1), (77, 1), (74, 1), (70, 1), (72, 4)]


def theme():
    s = ens(Score(84, 16, 1), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tbn', 'timp', 'bass', 'harp', 'tpt'); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 80); s.n('slow', b, 4, up(c), 60 + (15 if i >= 8 else 0)); ost(s, 'vc', b, c, 62)
        arp(s, 'harp', b, up(c), 50)
        if i >= 4: s.n('ch', b, 4, up(c), 55 + i * 2)
        for k in (0, 1.5, 3): P.hit('lo', b + k, .6 if i < 8 else .9)
        if i >= 8: s.n('tbn', b, 4, c, 65); s.n('timp', b, 1, low(r) + 12, 80)
    s.mel('horn', 0, THEME, 88, -12); s.mel('str', 16, THEME[11:], 75)
    s.mel('str', 32, THEME2, 92); s.mel('horn', 32, THEME2, 88, -12); s.mel('tpt', 48, THEME2[10:], 70)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .25), 3, .25))


def mystery():
    s = ens(Score(72, 12, 2), 'pad', 'cb', 'pno', 'cry', 'slow', 'sq', 'vib', 'cl')
    prog = [Dm, Dm, Eb_, Dm, Gm, Eb_, Dm, A_, Bb_, Gm, Eb_, A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 60); s.n('pad', b, 4, up(c) + [c[0] + 14], 55); s.n('slow', b, 4, c, 45)
        ost(s, 'sq', b, up(c), 32, (0, 2, 3, 2, 1, 2, 4, 2))
        for k, p in ((0.5, 2), (2, 4), (3.5, 1)): s.n('vib', b + k, 1.5, c[p % 3] + 24 + 12 * (p // 3) - (12 if p > 2 else 0), 45)
        if i % 4 == 0: s.n('cry', b, 3, c[0] + 24, 50)
    s.mel('cl', 16, [(70, 3), (69, 1), (67, 4), (65, 2), (69, 2), (64, 4), (62, 3), (65, 1), (67, 2), (70, 2), (70, 4), (69, 4)], 58)
    loop_out('mystery', s, hall(s.render('mystery'), 3.2, .3), .1)


def wonder():
    s = ens(Score(66, 12, 3), 'ch', 'ooh', 'slow', 'cb', 'harp', 'cel', 'horn', 'halo', 'timp', 'str')
    prog = [(D, mj), (E, mj), (D, mj), (C, mj), (B - 12, mn), (G - 12, mj), (E, mj), A_, (D, mj), Bb_, (G - 12, mj), A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 72); s.n('slow', b, 4, up(c) + [c[0] + 24], 60); s.n('ooh' if i < 4 else 'ch', b, 4, up(c), 60); s.n('halo', b, 4, up(c, 24), 42)
        arp(s, 'harp', b, up(c), 52, .5, (0, 2, 3, 5, 6, 5, 3, 2))
        if i % 2 == 0: arp(s, 'cel', b, up(c, 24), 42, .5, (0, 2, 4, 5), 2)
        if i % 4 == 0: s.n('timp', b, 2, low(r) + 12, 60)
    s.mel('horn', 16, [(59, 1.5), (66, .5), (66, 2), (67, 1.5), (66, .5), (62, 2), (64, 1), (68, 1), (71, 2), (69, 4)], 72)
    s.mel('str', 32, [(74, 1.5), (81, .5), (81, 2), (82, 1.5), (81, .5), (77, 2), (79, 2), (74, 2), (76, 4)], 75)
    loop_out('wonder', s, hall(s.render('wonder'), 3.6, .32), .11)


def dread():
    s = ens(Score(60, 12, 4), 'cb', 'trem', 'slow', 'ch', 'tbn', 'pno', 'sw', 'vc', 'tuba'); P = Perc(s)
    prog = [Dm, Dm, Eb_, Dm, (G - 12, mn), (49, mn), Dm, Eb_, Bb_, (Ab - 12, mn), Eb_, A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, c, 60); s.n('trem', b, 4, [c[2] + 24, c[2] + 25] if i % 3 == 2 else up(c, 24)[:2], 42)
        s.n('sw', b, 4, c[:2], 45)
        P.hit('lo', b, .8); P.hit('lo', b + .4, .4)
        if i % 2 == 0: s.n('pno', b, 3, [low(r) - 12, low(r)], 75); s.n('tuba', b, 3, low(r), 60)
        if i >= 4: s.n('ch', b, 4, up(c), 50)
    s.mel('tbn', 16, [(43, 3), (None, 1), (44, 3), (None, 1), (45, 4), (46, 4)], 60)
    s.mel('vc', 32, [(58, 3), (61, 1), (59, 2), (56, 2), (58, 4), (57, 4)], 68)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .3), 3.5, .3), .1)


def folk():
    s = ens(Score(92, 16, 5), 'steel', 'fid', 'up', 'banjo', 'slow', 'fl', 'dr')
    prog = [(G - 12, mj), (C, mj), (G - 12, mj), (D, mj), (E - 12, mn), (C, mj), (G - 12, mj), (D, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('up', b, 1.5, low(r), 75); s.n('up', b + 2, 1.5, low(r) + 7, 65)
        arp(s, 'steel', b, c + [c[0] + 12], 62, .5, (0, 2, 3, 4, 1, 2, 3, 5))
        if i >= 8: arp(s, 'banjo', b, up(c), 40, .5, (0, 2, 3, 1, 2, 3, 0, 3), leg=1); s.n('slow', b, 4, up(c), 40)
        for k in range(4): s.n('dr', b + k + .5, .1, 70, 35)
    m = [(71, 1), (74, 1), (74, 1.5), (76, .5), (76, 2), (72, 2), (71, 1), (74, 1), (79, 1.5), (78, .5), (78, 3), (None, 1),
         (79, 1.5), (78, .5), (76, 2), (76, 1), (74, 1), (72, 2), (71, 1.5), (72, .5), (74, 1), (71, 1), (69, 3), (None, 1)]
    s.mel('fl', 0, m, 62); s.mel('fid', 32, m, 66)
    loop_out('folk', s, hall(s.render('folk'), 1.8, .18), .1)


def trade():
    s = ens(Score(108, 16, 6), 'up', 'pizz', 'ep', 'mute', 'mar', 'dr', 'slow', 'cl', 'vib')
    prog = [(E - 12, mn), (A - 12, mj), (E - 12, mn), (B - 12, mj), (C, mj), (A - 12, mn), (Fs - 12, mn), (B - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k, o in enumerate((0, 7, 12, 10 if q is mn else 9)): s.n('up', b + k, .8, low(r) + o, 78)
        for k in (0.5, 2, 3.5): s.n('ep', b + k, .4, up(c) + [c[0] + 22], 50)
        arp(s, 'mar', b, up(c), 48, .5, (0, 2, 1, 3, 2, 4, 3, 1), leg=1)
        for k in range(8): s.n('dr', b + k * .5 + (.12 if k % 2 else 0), .1, 42, 40 if k % 2 else 55)
        s.n('dr', b, .1, 36, 60); s.n('dr', b + 2.5, .1, 36, 50); s.n('dr', b + 1, .1, 37, 55); s.n('dr', b + 3, .1, 37, 60)
        if i >= 8: s.n('slow', b, 4, up(c), 40)
    m = [(None, 1), (64, .5), (67, .5), (71, 1.5), (69, .5), (73, 1), (69, 1), (None, 2), (None, 1), (67, .5), (69, .5), (71, 1), (74, 1), (75, 2), (None, 2),
         (76, 1.5), (74, .5), (72, 1), (67, 1), (72, 2), (69, 2), (None, 1), (66, 1), (69, 1), (73, 1), (71, 3), (None, 1)]
    s.mel('cl', 0, m, 68); s.mel('mute', 32, m, 66)
    loop_out('trade', s, hall(s.render('trade'), 1.6, .15), .1)


def build():
    s = ens(Score(112, 16, 7), 'str', 'vc', 'cb', 'bass', 'sq', 'horn', 'mar', 'timp', 'slow', 'poly', 'dr'); P = Perc(s)
    prog = [Dm, C_, Bb_, C_, Dm, F_, C_, A_] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        ost(s, 'bass', b, [low(r)], 62, (0, 0, 1, 0, 0, 1, 0, 1)); ost(s, 'vc', b, c, 62, (0, 2, 3, 2, 0, 2, 3, 4))
        arp(s, 'sq', b, up(c), 36, .25, (0, 1, 2, 3, 2, 1, 4, 2), leg=1); s.n('slow', b, 4, up(c), 50)
        for k in (0, 1.5, 2.5): P.hit('mid', b + k, .5)
        P.hit('lo', b, .7)
        if i % 2: P.hit('anvil', b + 3, .25, .3)
        for k in range(8): s.n('dr', b + k * .5, .1, 42, 35)
    s.mel('horn', 32, [(62, 1.5), (69, .5), (69, 2), (72, 1.5), (70, .5), (69, 2), (67, 1), (72, 1), (76, 2), (73, 4), (74, 1.5), (72, .5), (69, 2), (72, 2), (77, 2), (76, 2), (72, 2), (69, 4)], 72, -12)
    s.mel('str', 48, [(74, 4), (72, 4), (72, 2), (76, 2), (73, 4)], 60)
    loop_out('build', s, hall(add(s.render('build'), P.buf, .25), 2.2, .2), .11)


def solemn():
    s = ens(Score(60, 12, 8), 'pno', 'slow', 'vc', 'cb', 'ooh', 'horn', 'vln')
    prog = [Dm, Bb_, F_, C_, Gm, Dm, Bb_, A_, Dm, Bb_, Gm, A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 55); arp(s, 'pno', b, c, 42, 1, (0, 2, 3, 4), leg=3); s.n('slow', b, 4, up(c), 48 + i * 2)
        if i >= 4: s.n('cb', b, 4, low(r), 62); s.n('ooh', b, 4, up(c), 48)
    s.mel('vc', 0, [(50, 3), (57, 1), (58, 3), (57, 1), (57, 2), (53, 2), (55, 4)], 72)
    s.mel('vln', 16, [(74, 3), (70, 1), (69, 4), (70, 2), (74, 2), (73, 4)], 62)
    s.mel('horn', 32, [(62, 1.5), (69, .5), (69, 2), (70, 1.5), (69, .5), (65, 2), (67, 2), (70, 2), (69, 4)], 68, -12)
    loop_out('solemn', s, hall(s.render('solemn'), 3.2, .3), .1)


def battle():
    s = ens(Score(138, 24, 9), 'str', 'vc', 'cb', 'tbn', 'horn', 'tpt', 'ch', 'timp', 'trem', 'dr', 'bass', 'tuba'); P = Perc(s)
    prog = CH + [Dm, Dm, Eb_, Eb_, Dm, Dm, Bb_, A_] + CH
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r); mid = 8 <= i < 16
        ost(s, 'vc', b, c, 85, (0, 0, 2, 0, 0, 2, 1, 2)); ost(s, 'bass', b, [low(r)], 60, (0, 0, 0, 1, 0, 0, 1, 0))
        for k in range(16): s.n('str', b + k * .25, .18, c[[0, 2, 1, 2][k % 4]] + 12, 70 if k % 4 == 0 else 52)
        for k in (0, 1.5, 3): P.hit('lo', b + k, 1); s.n('timp', b + k, .5, low(r) + 12, 90)
        for k in (.5, 2, 2.5, 3.5): P.hit('mid', b + k, .6, .3 if k > 2 else -.3)
        for k in (1, 3): s.n('dr', b + k, .2, 38, 80)
        if i % 8 == 0: s.n('dr', b, 2, 49, 95)
        if i % 8 == 7:
            for k in range(8): s.n('dr', b + 2 + k * .25, .2, 38, 60 + k * 7)
        s.n('ch', b, 4, up(c), 80)
        if mid:
            for k in (0, .75, 1.5): s.n('tbn', b + k, .5, c, 95); s.n('tuba', b + k, .5, low(r), 90)
            s.n('trem', b, 4, up(c, 24), 65)
        else: s.n('tbn', b, 4, c, 72)
    s.mel('horn', 0, THEME, 100, -12); s.mel('tpt', 16, THEME[11:], 85)
    s.mel('horn', 48, [(50, 2), (53, 2), (57, 4), (58, 2), (62, 2), (61, 4)], 95)
    s.mel('horn', 64, THEME, 105, -12); s.mel('tpt', 64, THEME, 92); s.mel('ch', 64, THEME, 90)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .35), 2.2, .2), .13)


def triumph():
    s = ens(Score(96, 16, 10), 'str', 'slow', 'cb', 'vc', 'ch', 'horn', 'tpt', 'tbn', 'timp', 'harp', 'glock', 'dr'); P = Perc(s)
    prog = CH2 + [(D, mj), (G - 12, mj), (B - 12, mn), A_, (D, mj), (G - 12, mj), (E, mn), A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, up(c), 72); s.n('ch', b, 4, up(c), 75); arp(s, 'harp', b, up(c), 58); ost(s, 'vc', b, c, 65)
        s.n('timp', b, 1, low(r) + 12, 80); s.n('timp', b + 2.5, 1, low(r) + 12, 65); P.hit('lo', b, .7)
        if i % 8 == 0: s.n('dr', b, 2, 49, 80)
        s.n('tbn', b, 4, c, 62)
    M = [(74, 1.5), (81, .5), (81, 2), (83, 1.5), (81, .5), (79, 2), (78, 1), (74, 1), (78, 1.5), (79, .5), (76, 4), (74, 1.5), (81, .5), (86, 2), (86, 1.5), (83, .5), (79, 2), (79, 1), (78, 1), (76, 1), (79, 1), (81, 4)]
    s.mel('str', 0, THEME2, 92); s.mel('horn', 0, THEME2, 88, -12)
    s.mel('str', 32, M, 98); s.mel('horn', 32, M, 95, -12); s.mel('tpt', 32, M, 80, -12); s.mel('glock', 32, M, 50, 12)
    loop_out('triumph', s, hall(add(s.render('triumph'), P.buf, .25), 2.8, .25), .12)


def flight():
    s = ens(Score(128, 16, 11), 'str', 'vc', 'cb', 'bass', 'saw', 'horn', 'ch', 'timp', 'dr', 'tbn', 'poly'); P = Perc(s)
    prog = [(E - 12, mn), (C, mj), (G - 12, mj), (D, mj), (E - 12, mn), (C, mj), (A - 12, mn), (B - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        ost(s, 'bass', b, [low(r)], 70, (0, 1, 0, 1, 0, 1, 0, 1)); arp(s, 'saw', b, up(c), 40, .25, (0, 2, 3, 4, 3, 2, 1, 2), leg=1)
        ost(s, 'vc', b, c, 72); s.n('poly', b, 4, up(c), 50)
        for k in range(4): s.n('dr', b + k, .2, 36, 85)
        for k in (1, 3): s.n('dr', b + k, .2, 38, 75)
        for k in range(8): s.n('dr', b + k * .5 + .25, .1, 42, 40)
        P.hit('lo', b, .8)
        if i >= 8: s.n('ch', b, 4, up(c), 70); s.n('tbn', b, 4, c, 60)
        if i % 8 == 0: s.n('dr', b, 2, 49, 85)
    M = [(64, 1.5), (71, .5), (71, 2), (72, 1.5), (71, .5), (67, 2), (67, 1), (71, 1), (74, 1.5), (72, .5), (69, 4), (64, 1.5), (71, .5), (76, 2), (76, 1.5), (74, .5), (72, 2), (72, 1), (71, 1), (69, 1), (72, 1), (71, 4)]
    s.mel('horn', 0, M, 85, -12); s.mel('str', 32, M, 95); s.mel('horn', 32, M, 95, -12)
    loop_out('flight', s, hall(add(s.render('flight'), P.buf, .3), 2, .2), .12)


def trailer():
    """Thirty seconds at 120 bpm: hush, trade and building, battle, Troy."""
    s = ens(Score(120, 15, 12), 'str', 'slow', 'trem', 'cb', 'vc', 'ch', 'ooh', 'horn', 'tbn', 'tpt', 'timp', 'pno', 'bass', 'dr', 'tuba'); P = Perc(s, 1)
    prog = [Dm, Bb_] + CH[2:6] + [Dm, Bb_, Gm, A_] + [(D, mj), (G - 12, mj), A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('slow', b, 4, up(c), 65 + i * 3); s.n('cb', b, 4, low(r), 90)
        if i < 2: arp(s, 'pno', b, up(c), 70); s.n('ooh', b, 4, up(c), 70)
        else:
            big = i >= 6
            ost(s, 'vc', b, c, 105 if big else 90); ost(s, 'bass', b, [low(r)], 70, (0, 0, 1, 0, 0, 1, 0, 1))
            for k in (0, 1.5, 3): s.n('timp', b + k, .5, low(r) + 12, 110); P.hit('lo', b + k, 1 if big else .7)
            s.n('ch', b, 4, up(c), 105 if big else 80)
            if big:
                for k in range(16): s.n('str', b + k * .25, .18, c[[0, 2, 1, 2][k % 4]] + 12, 80 if k % 4 == 0 else 60)
                for k in (1, 3): s.n('dr', b + k, .2, 38, 95); P.hit('mid', b + k + .5, .7)
                for k in (0, .75, 1.5): s.n('tbn', b + k, .5, c, 105)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.3)
        if i in (5, 9, 12):
            for k in range(8): s.n('dr', b + 2 + k * .25, .2, 38, 70 + k * 6)
    s.mel('horn', 0, THEME[:6], 85, -12); s.mel('horn', 8, THEME[6:17], 105, -12)
    s.mel('horn', 24, THEME[:11], 118, -12); s.mel('tpt', 24, THEME[:11], 105)
    M = [(74, 1.5), (81, .5), (81, 2), (83, 1.5), (81, .5), (79, 2), (81, 4)]
    s.mel('str', 40, M, 120); s.mel('horn', 40, M, 120, -12); s.mel('tpt', 40, M, 110, -12); s.mel('ch', 40, M, 105)
    c = mj(D)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('horn', 52, 7, c, 115); s.n('tbn', 52, 7, c, 115); s.n('cb', 52, 7, 38, 120); s.n('tuba', 52, 7, 38, 115)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.5)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'mystery', 'wonder', 'dread', 'folk', 'trade', 'build', 'solemn', 'battle', 'triumph', 'flight']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/live-free-or-die/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
