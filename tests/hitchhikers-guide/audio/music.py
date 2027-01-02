# Original score for The Hitchhiker's Guide to the Galaxy, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/hitchhikers-guide/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/hitchhikers-guide'))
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


# ---------------------------------------------------------------- instruments and harmony
I = {  # name: (program, volume, pan)
    'pno': (0, 100, 60), 'honky': (3, 100, 58), 'ep': (4, 100, 50), 'clav': (7, 85, 80), 'cel': (8, 90, 85), 'glock': (9, 75, 90), 'box': (10, 90, 80), 'vib': (11, 95, 40),
    'mar': (12, 100, 60), 'xyl': (13, 80, 80), 'bells': (14, 80, 70), 'org': (16, 80, 70), 'perc': (17, 85, 75), 'church': (19, 85, 64), 'acc': (21, 90, 45), 'harm': (22, 80, 70),
    'gtr': (24, 100, 40), 'steel': (25, 100, 35), 'jazz': (26, 95, 85), 'clean': (27, 90, 90), 'od': (29, 75, 40), 'dist': (30, 70, 88),
    'up': (32, 110, 64), 'bass': (33, 110, 64), 'pick': (34, 105, 64), 'slap': (36, 105, 64), 'fret': (35, 105, 64), 'sbass': (38, 100, 64), 'sbass2': (39, 100, 64),
    'vln': (40, 95, 45), 'vc': (42, 105, 80), 'cb': (43, 105, 70), 'trem': (44, 90, 40), 'pizz': (45, 105, 45), 'harp': (46, 100, 35), 'timp': (47, 105, 64),
    'str': (48, 100, 50), 'slow': (49, 100, 78), 'sstr': (50, 90, 64), 'ch': (52, 95, 64), 'ooh': (53, 90, 64), 'hit': (55, 80, 64),
    'tpt': (56, 95, 55), 'tbn': (57, 100, 75), 'tuba': (58, 105, 64), 'mute': (59, 90, 70), 'horn': (60, 105, 55), 'brass': (61, 95, 60), 'sbrass': (62, 90, 70),
    'asax': (65, 95, 55), 'tsax': (66, 100, 60), 'bsax': (67, 100, 70), 'ob': (68, 90, 70), 'eng': (69, 95, 60), 'bsn': (70, 100, 60), 'cl': (71, 95, 50), 'picc': (72, 75, 75), 'fl': (73, 95, 70),
    'rec': (74, 90, 70), 'pan': (75, 90, 60), 'whis': (78, 80, 70), 'sq': (80, 70, 70), 'saw': (81, 75, 60), 'calli': (82, 80, 50), 'chiff': (83, 80, 80), 'vox': (85, 85, 60),
    'fant': (88, 90, 64), 'pad': (89, 85, 64), 'poly': (90, 80, 64), 'space': (91, 85, 64), 'bowed': (92, 85, 64), 'metal': (93, 80, 64), 'halo': (94, 85, 64), 'sw': (95, 80, 64),
    'rain': (96, 80, 40), 'track': (97, 80, 64), 'cry': (98, 80, 90), 'atmo': (99, 85, 64), 'bright': (100, 80, 64), 'echo': (102, 80, 64), 'scifi': (103, 80, 64),
    'banjo': (105, 95, 85), 'kal': (108, 95, 40), 'fiddle': (110, 90, 75), 'tink': (112, 80, 90), 'drum': (114, 90, 80), 'taiko': (116, 100, 64), 'dr': (None, 100, 64),
}
def ens(bpm, bars, seed, *names, meter=4):
    s = Score(bpm, bars, seed, meter)
    for n in names: s.inst(n, *I[n])
    return s

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), 's4': (0, 5, 7), 's2': (0, 2, 7),
     '9': (0, 4, 7, 10, 14), 'M9': (0, 4, 7, 11, 14), 'm9': (0, 3, 7, 10, 14), 'add9': (0, 4, 7, 14), 'dim': (0, 3, 6, 9), 'aug': (0, 4, 8), '5': (0, 7, 12), 'mM7': (0, 3, 7, 11), 'L': (0, 4, 7, 11, 18), '7s4': (0, 5, 7, 10)}
def pc(n): return (NOTE[n[0]] + n[1:].count('#') - n[1:].count('b')) % 12
def pitch(n):
    i = 1
    while i < len(n) and n[i] in '#b': i += 1
    return 12 * (int(n[i:]) + 1) + NOTE[n[0]] + n[1:i].count('#') - n[1:i].count('b')
def chord(sym):
    i = 1
    while i < len(sym) and sym[i] in '#b': i += 1
    r = pc(sym[:i]); r = 40 + (r - 4) % 12  # E2..D#3
    return r, [r + 12 + k for k in Q[sym[i:]]]
def prog(t): return [chord(c) for c in t.split()]
def voice(c, lo=55):
    """Close voicing above `lo`."""
    return sorted({lo + (p - lo) % 12 for p in c[:4]})
def mel(t):
    """'E5:1 G5:.5 r:1' -> [(pitch, beats)]"""
    return [(None if p == 'r' else pitch(p), float(d)) for p, d in (x.split(':') for x in t.split() if x != '|')]
def up(c, k=12): return [p + k for p in c]
def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4, hold=1.8):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        if k is None: continue
        s.n(inst, beat + i * step, max(step * hold, .2), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))
def comp(s, inst, beat, c, hits, vel=60, dur=.4):
    for h in hits: s.n(inst, beat + h, dur, c, vel)
def bassline(s, inst, beat, r, pat, vel=85, dur=.45):
    for h, k in pat: s.n(inst, beat + h, dur, r + k if r + k >= 28 else r + k + 12, vel + (6 if h == 0 else 0))
KICK, SNARE, RIM, CLAP, HAT, PED, OHAT, CRASH, RIDE, TAMB, COW, SHAK, TRI, WBH, WBL, TL, TM, TH = 36, 38, 37, 39, 42, 44, 46, 49, 51, 54, 56, 70, 81, 76, 77, 45, 47, 50
def kit(s, beat, k=(), sn=(), h=(), vel=80, snare=SNARE, hat=HAT, swing=0.):
    sw = lambda x: x + (swing if (x * 2) % 2 == 1 else 0)
    for x in k: s.n('dr', beat + sw(x), .2, KICK, vel)
    for x in sn: s.n('dr', beat + sw(x), .2, snare, vel - 8)
    for x in h: s.n('dr', beat + sw(x), .1, hat, vel - 30 + (8 if x == int(x) else 0))
E8 = [i * .5 for i in range(8)]
def done(name, s, sec=2.2, wet=.2, level=.1, P=None, g=.3):
    a = s.render(name)
    if P is not None: a = add(a, P.buf, g)
    loop_out(name, s, hall(a, sec, wet), level)
def bars(P, s):
    for i, (r, c) in enumerate(P): yield i, i * s.m, r, c


# The hitchhiker's tune in G: a thumb stuck out at the stars. Eight bars.
THEME = mel('D5:.5 G5:1 A5:.5 B5:1 D6:1 | C#6:.75 A5:.75 E5:.5 F#5:2 | G5:.5 A5:.5 B5:1 E6:1 D6:1 | B5:3 r:1 | C6:.5 B5:.5 G5:1 E5:1 G5:1 | A5:.75 D6:.75 C6:.5 A5:2 | B5:.5 A5:.5 G5:.5 E5:.5 F#5:1 A5:1 | G5:3 r:1')
CH = prog('G A Em C C D Am7 D')
THEME2 = mel('E5:1 G5:1 C6:1.5 B5:.5 | A5:1 F#5:1 D5:2 | D5:1 F#5:1 B5:1.5 A5:.5 | G5:3 r:1 | E5:.5 G5:.5 C6:1 E6:1 D6:1 | C#6:1.5 A5:.5 E5:2 | Eb5:1 G5:1 Bb5:1.5 C6:.5 | D6:2 C6:1 A5:1')
CH2 = prog('C D Bm Em C A Eb D7')
ROLL = (0, 2, 3, 1, 4, 3, 2, 4)


def theme():
    s = ens(108, 16, 1, 'banjo', 'steel', 'pick', 'sstr', 'sbrass', 'saw', 'ep', 'dr', 'glock', 'fiddle', 'horn')
    for i, b, r, c in bars(CH + CH2, s):
        v = voice(c, 60)
        arp(s, 'banjo', b, v, 62, .25, (0, 1, 2, 3, 0, 1, 2, 1, 0, 2, 3, 1, 2, 3, 4, 3), hold=1.2)
        comp(s, 'steel', b, voice(c, 52), (0, 1, 1.5, 2.5, 3, 3.5), 55, .8)
        bassline(s, 'pick', b, r, [(0, 0), (1.5, 0), (2, 7), (3, 0), (3.5, 12)], 85)
        s.n('sstr', b, 4, v, 50 + (12 if i >= 8 else 0))
        kit(s, b, (0, 2, 2.5), (1, 3), E8, 72)
        if i % 8 == 0: s.n('dr', b, 2, CRASH, 70)
        if i >= 8: comp(s, 'sbrass', b, v, (0, 1.5), 55, .6)
    s.mel('saw', 0, THEME, 72, -12); s.mel('glock', 0, THEME, 40)
    s.mel('horn', 32, THEME2, 85, -12); s.mel('fiddle', 32, THEME2, 60)
    done('theme', s, 2, .18, .12)


def village():
    # A mild English morning in 6/8.
    s = ens(84, 16, 2, 'gtr', 'cl', 'fl', 'bsn', 'pizz', 'slow', 'ob', 'glock', meter=3)
    P = prog('F C7 F Bb F Dm Gm C F Am Bb F Dm G7 C C7')
    for i, b, r, c in bars(P, s):
        v = voice(c, 55)
        s.n('pizz', b, .8, r + 12 if r < 45 else r, 70); s.n('pizz', b + 1.5, .6, r + 7, 58)
        arp(s, 'gtr', b, v, 52, .5, (0, 1, 2, 3, 2, 1), 3)
        s.n('slow', b, 3, v, 38 if i < 8 else 48)
        if i % 4 == 3: s.n('glock', b + 2, 1, v[1] + 24, 38)
    m = mel('A4:1 C5:.5 F5:1 E5:.5 | E5:1 D5:.5 C5:1.5 | A4:1 C5:.5 F5:1 G5:.5 | F5:1 D5:.5 Bb4:1.5 | C5:1 F5:.5 A5:1 G5:.5 | F5:1 E5:.5 D5:1.5 | Bb4:.5 D5:.5 G5:.5 F5:1 D5:.5 | E5:2 r:1')
    s.mel('cl', 0, m, 68)
    s.mel('fl', 24, mel('F5:1 A5:.5 C6:1 A5:.5 | G5:1 E5:.5 C5:1.5 | D5:1 F5:.5 Bb5:1 A5:.5 | A5:2 r:1 | F5:1 E5:.5 D5:1 F5:.5 | G5:1 F5:.5 D5:1 B4:.5 | C5:.5 E5:.5 G5:.5 C6:1 Bb5:.5 | G5:1 E5:.5 C5:1 r:.5'), 64)
    s.mel('bsn', 24, mel('F3:3 E3:3 D3:3 C3:3 D3:3 G2:3 C3:3 E3:3'), 55)
    done('village', s, 2, .2)


def pub():
    s = ens(104, 16, 3, 'honky', 'up', 'acc', 'cl', 'dr', 'tuba', 'gtr')
    P = prog('C A7 Dm G7 C A7 D7 G7 F F#dim C A7 D7 G7 C G7')
    for i, b, r, c in bars(P, s):
        v = voice(c, 57)
        bassline(s, 'up', b, r, [(0, 0), (2, 7)], 85, .8); bassline(s, 'up', b, r, [(1, c[1] - c[0]), (3, 9 if i % 2 else 5)], 70, .6)
        comp(s, 'honky', b, v, (1, 3), 58, .35); s.n('honky', b, .5, r, 55); s.n('honky', b + 2, .5, r + 7, 50)
        s.n('acc', b, 3.8, v[:3], 36)
        kit(s, b, (0, 2), (1, 3), E8, 52, RIM, SHAK, .16)
        if i >= 8: s.n('tuba', b, .6, r, 60); s.n('tuba', b + 2, .6, r + 7, 55)
    m = mel('E5:.5 G5:.5 A5:1 G5:.5 E5:.5 C5:1 | C#5:1 E5:.5 G5:.5 A5:1.5 r:.5 | F5:.5 A5:.5 C6:1 A5:.5 F5:.5 D5:1 | B4:1 D5:1 F5:1.5 r:.5 | E5:.5 G5:.5 C6:1 B5:.5 A5:.5 G5:1 | A5:.5 G5:.5 E5:1 C#5:2 | D5:.5 F#5:.5 A5:1 C6:1 A5:1 | G5:2 r:2')
    s.mel('cl', 0, m, 66)
    s.mel('honky', 32, mel('A5:1 C6:.5 A5:.5 F5:2 | A5:1 C6:.5 A5:.5 F#5:2 | G5:.5 E5:.5 C5:1 E5:1 G5:1 | A5:3 r:1 | F#5:.5 A5:.5 C6:1 A5:1 F#5:1 | G5:.5 F5:.5 D5:1 B4:1 D5:1 | C5:1 E5:.5 G5:.5 C6:2 | B5:1 G5:1 F5:1 D5:1'), 72)
    s.mel('cl', 48, mel('A4:4 G4:4 G4:4 F4:4'), 48)
    done('pub', s, 1.2, .12)


def doom():
    s = ens(76, 12, 4, 'cb', 'trem', 'slow', 'ch', 'tbn', 'tuba', 'horn', 'timp', 'sw', 'vc', 'dr'); P_ = Perc(s)
    P = prog('Cm Cm Ab G Cm Db Ab G Fm Db Ab G')
    for i, b, r, c in bars(P, s):
        v = voice(c, 50)
        s.n('cb', b, 4, r - 12 if r > 45 else r, 85); s.n('slow', b, 4, v, 60); s.n('trem', b, 4, up(v[1:], 24), 38)
        for k in (0, 1.5, 2, 3): s.n('vc', b + k, .4, r + 12, 80 if k == 0 else 62)
        P_.hit('lo', b, .7); P_.hit('mid', b + 1.5, .35); P_.hit('lo', b + 2.5, .45)
        if i % 2 == 0: s.n('tbn', b, 1.5, v, 78); s.n('tuba', b, 2, r, 80)
        if i >= 4: s.n('ch', b, 4, up(v), 55)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 43, 50 + k * 7)
    s.mel('horn', 16, mel('G4:3 Ab4:1 | Ab4:2 F4:2 | Eb4:3 C4:1 | D4:4 | F4:2 Ab4:2 | Ab4:3 F4:1 | Eb4:2 C5:2 | B4:4'), 80)
    done('doom', s, 3, .25, .11, P_)


def zaphod():
    # Presidential funk.
    s = ens(112, 16, 5, 'slap', 'clav', 'brass', 'tsax', 'dr', 'ep', 'sstr', 'perc', 'tpt', 'clean')
    P = prog('E9 E9 A9 E9 E9 E9 A9 B9 C#m7 F#9 A9 B9 C#m7 F#9 A9 B7s4')
    for i, b, r, c in bars(P, s):
        v = voice(c[1:], 58)
        bassline(s, 'slap', b, r, [(0, 0), (.75, 12), (1.5, 0), (2, 10), (2.5, 12), (3, 7), (3.5, 0), (3.75, 12)], 88, .22)
        comp(s, 'clav', b, v, (.5, 1.25, 1.75, 2.5, 3.25), 58, .15)
        comp(s, 'clean', b, up(v[:2]), (1, 1.75, 3, 3.75), 45, .15)
        kit(s, b, (0, 1.75, 2.5), (1, 3), [x * .25 for x in range(16) if x % 4 != 2], 78)
        for x in (.5, 1.5, 2.5, 3.5): s.n('dr', b + x, .2, OHAT, 40)
        s.n('dr', b + 2.25, .1, SNARE, 35)
        if i % 2: comp(s, 'brass', b, v, (2.5, 3.25), 75, .3)
        if i >= 8: s.n('sstr', b, 4, up(v), 50)
        if i % 8 == 0: s.n('dr', b, 2, CRASH, 75)
    m = mel('B4:.5 D5:.5 E5:.75 r:.75 G5:.5 F#5:.5 E5:.5 | D5:.5 B4:1 r:2.5 | C#5:.5 E5:.5 G5:.75 r:.75 A5:.5 G5:.5 E5:.5 | G#5:1.5 r:2.5')
    s.mel('tsax', 0, m, 85, -12); s.mel('tsax', 16, m, 85, -12); s.mel('tpt', 16, m, 60)
    s.mel('tpt', 32, mel('G#5:1.5 E5:.5 C#5:2 | A#4:1 C#5:1 E5:2 | G5:1.5 E5:.5 C#5:2 | D#5:3 r:1 | E5:.5 G#5:.5 B5:1 G#5:1 E5:1 | F#5:1.5 E5:.5 C#5:2 | E5:.5 G5:.5 A5:1 C#6:1 A5:1 | B5:2 A5:1 F#5:1'), 75)
    done('zaphod', s, 1.2, .12, .11)


def vogon():
    # A bureaucratic trudge.
    s = ens(80, 12, 6, 'tuba', 'bsn', 'tbn', 'bsax', 'pizz', 'dr', 'slow', 'mute', 'xyl', 'cb')
    P = prog('Dm Dm Bb A7 Dm Gm Eb A7 Dm Bb Gm A7')
    for i, b, r, c in bars(P, s):
        v = voice(c, 50)
        for k, o in ((0, 0), (1, 7), (2, 0), (3, 7)): s.n('tuba', b + k, .6, r + o - (12 if r + o > 50 else 0), 82 if k % 2 == 0 else 68)
        comp(s, 'pizz', b, v, (.5, 1.5, 2.5, 3.5), 60, .3)
        for k in range(4): s.n('dr', b + k, .1, SNARE if k % 2 else KICK, 48); s.n('dr', b + k + .75, .1, SNARE, 25)
        s.n('slow', b, 4, v, 42)
        if i % 4 == 3: s.n('tbn', b + 2, 1.8, v, 65)
        if i >= 8: arp(s, 'xyl', b, up(v, 24), 40, 1, (0, 2, 1, 2))
    s.mel('bsn', 0, mel('D3:1 F3:1 A3:1.5 Ab3:.5 | A3:1 F3:1 D3:2 | D3:1 F3:1 Bb3:1.5 A3:.5 | G3:1 E3:1 C#3:2'), 85)
    s.mel('bsax', 16, mel('A3:.75 A3:.25 D4:1 C#4:1 A3:1 | Bb3:1.5 A3:.5 G3:2 | G3:.75 G3:.25 Bb3:1 Eb4:1 D4:1 | C#4:3 r:1'), 80)
    s.mel('mute', 32, mel('D5:1 F5:1 E5:1 D5:1 | F5:2 D5:2 | D5:1 Bb4:1 G4:2 | A4:1 C#5:1 E5:2'), 62); s.mel('bsn', 32, mel('F3:4 F3:4 D3:4 E3:4'), 65)
    done('vogon', s, 2, .2)


def cosmos():
    s = ens(60, 12, 7, 'ch', 'ooh', 'slow', 'cb', 'harp', 'cel', 'horn', 'halo', 'bells', 'timp', 'fant')
    P = prog('EM9 CM9 AbM9 E C#m9 AM9 FL Bs4 EM9 GM9 CL Bs4')
    for i, b, r, c in bars(P, s):
        v = voice(c, 55)
        s.n('cb', b, 4, r, 72); s.n('slow', b, 4, v + [c[0] + 24], 58); s.n('ch', b, 4, v, 58); s.n('fant', b, 4, up(v), 45)
        arp(s, 'harp', b, v, 48, .5, (0, 2, 3, 5, 6, 5, 3, 2))
        if i % 4 == 0: s.n('bells', b, 4, c[0] + 24, 52); s.n('timp', b, 2, r, 58)
    s.mel('horn', 16, mel('G#4:2 B4:2 | C#5:3 B4:1 | A4:2 C5:2 | B4:4 | G#4:1 E5:2 D#5:1 | D5:3 B4:1 | G4:2 E4:2 | F#4:4'), 72)
    done('cosmos', s, 3.6, .32, .11)


def improb():
    # Whole tones, wrong turns and a theremin.
    s = ens(100, 16, 8, 'mar', 'vib', 'vox', 'sbass2', 'pizz', 'dr', 'cl', 'cry', 'whis', 'kal', 'xyl')
    P = prog('Caug Daug Eaug F#aug Am F Dm E Caug Bb7 AbM7 G7 F#aug Eaug Daug G7')
    for i, b, r, c in bars(P, s):
        v = voice(c, 60)
        pat = [s.R.choice([0, 1, 2, 3, 4, None]) for _ in range(8)]
        arp(s, 'mar', b, v, 62, .5, pat, hold=.8)
        bassline(s, 'sbass2', b, r, [(0, 0), (1.5, 7), (2.5, 12), (3.5, 6 if i % 2 else 4)], 75, .3)
        comp(s, 'pizz', b, v, (.75, 2.25), 55)
        kit(s, b, (0, 2.5), (1, 3), E8, 55, WBH, SHAK)
        if i % 2: s.n('cry', b + 3, 1, v[s.R.randrange(3)] + 24, 50)
        if i % 4 == 3: arp(s, 'xyl', b + 3, up(v), 50, .125, (0, 1, 2, 3, 4, 5, 6, 7), 1)
    s.mel('vox', 0, mel('E5:2 F#5:1 G#5:1 | A#5:3 r:1 | G#5:1 E5:1 C5:2 | D5:4 | C5:1 E5:1 A5:2 | G5:1 F5:1 C5:2 | D5:1 F5:1 A5:1 G#5:1 | E5:4'), 70)
    s.mel('cl', 32, mel('G4:.5 C5:.5 E5:1 G#5:2 | F5:1 D5:1 Ab4:2 | G4:.5 Ab4:.5 C5:1 Eb5:2 | D5:3 r:1'), 65)
    s.mel('vib', 48, mel('A#5:1 F#5:1 D5:2 | C6:1 G#5:1 E5:2 | D6:1 A#5:1 F#5:2 | F5:1 D5:1 B4:2'), 75)
    done('improb', s, 2.2, .22)


def ship():
    # Gleaming, self-satisfied lounge.
    s = ens(96, 16, 9, 'ep', 'fret', 'vib', 'fl', 'dr', 'fant', 'gtr', 'sstr', 'drum')
    P = prog('FM9 Em7 Dm9 CM9 FM9 Em7 Am9 G9 Dm9 G9 CM9 Am9 FM9 Em7 Dm9 G7s4')
    for i, b, r, c in bars(P, s):
        v = voice(c[1:], 58)
        comp(s, 'ep', b, v, (0, 1.5, 3), 55, 1.0)
        bassline(s, 'fret', b, r, [(0, 0), (1.5, 7), (2, 7), (3.5, 0)], 80, .7)
        comp(s, 'gtr', b, v, (.5, 2, 2.5) if i % 2 else (1, 2.5, 3.5), 45, .3)
        kit(s, b, (0, 1.5, 2, 3.5), (.5, 2) if i % 2 else (0, 1.5, 3), E8, 55, RIM, SHAK)
        s.n('fant', b, 4, v, 40)
    m = mel('A5:1.5 G5:.5 E5:1 C5:1 | D5:3 r:1 | F5:1.5 E5:.5 C5:1 A4:1 | B4:3 r:1 | C5:.5 E5:.5 G5:1 A5:1.5 G5:.5 | G5:2 D5:2 | E5:1.5 D5:.5 B4:1 C5:1 | A4:3 r:1')
    s.mel('vib', 0, m, 72)
    s.mel('fl', 32, mel('E5:2 F5:1 A5:1 | B5:3 A5:1 | G5:2 E5:2 | C5:3 r:1 | A5:1.5 C6:.5 E6:2 | D6:2 B5:2 | A5:1 F5:1 E5:2 | D5:3 r:1'), 62)
    done('ship', s, 2, .2)


def night():
    s = ens(64, 12, 10, 'ep', 'pno', 'slow', 'halo', 'vc', 'cel', 'fl', 'fret', 'vib')
    P = prog('EbM9 Cm9 AbM9 Bbs4 EbM9 Gm7 AbM9 Bb AbM9 Fm9 Cm9 Bbs4')
    for i, b, r, c in bars(P, s):
        v = voice(c, 55)
        s.n('fret', b, 3.5, r, 60); arp(s, 'ep', b, v, 42, 1, (0, 2, 4, 3)); s.n('slow', b, 4, v, 45); s.n('halo', b, 4, up(v), 38)
        if i % 2: arp(s, 'cel', b + 2, up(v, 24), 38, .5, (5, 4, 2, 1), 2)
    s.mel('fl', 16, mel('Bb4:.5 Eb5:1 F5:.5 G5:1 Bb5:1 | A5:.75 F5:.75 D5:.5 F5:2 | Eb5:.5 F5:.5 G5:1 C6:1 Bb5:1 | F5:3 r:1'), 58)
    s.mel('vc', 32, mel('C4:4 Ab3:4 G3:4 F3:4'), 58); s.mel('vib', 32, mel('G5:2 F5:1 Eb5:1 | Eb5:3 C5:1 | D5:2 Eb5:2 | F5:4'), 55)
    done('night', s, 3.2, .3, .09)


def magrathea():
    # Cold, ancient and very expensive.
    s = ens(70, 12, 11, 'bowed', 'space', 'cb', 'eng', 'vib', 'slow', 'kal', 'ch', 'bells', 'pan')
    P = prog('Dm Dm Bb A Dm C Bb A Gm Dm Eb A')
    for i, b, r, c in bars(P, s):
        v = voice(c, 52)
        s.n('cb', b, 4, r, 62); s.n('bowed', b, 4, v, 55); s.n('slow', b, 4, [c[0], c[2]], 48)
        if i >= 4: s.n('ch' if i >= 8 else 'space', b, 4, up(v), 48)
        for k, h in ((0, 0), (2, .75), (3, 1.5), (1, 2.5)): s.n('kal', b + h, 1, (v + up(v))[k] + 12, 48)
        if i % 4 == 0: s.n('bells', b, 4, 62, 45)
    s.mel('eng', 8, mel('F4:3 E4:1 | C#4:4 | D4:2 F4:1 A4:1 | G4:3 E4:1 | F4:2 D4:2 | E4:4'), 66)
    s.mel('pan', 32, mel('D5:3 Bb4:1 | A4:4 | G4:2 Bb4:2 | A4:4'), 62)
    done('magrathea', s, 3.8, .34)


def deep():
    # Pomp for the second greatest computer.
    s = ens(72, 12, 12, 'church', 'ch', 'brass', 'tpt', 'horn', 'timp', 'str', 'cb', 'bells', 'dr', 'tbn')
    P = prog('D G Bm A D F#m G A Bb C D A')
    for i, b, r, c in bars(P, s):
        v = voice(c, 55)
        s.n('church', b, 4, v + [r], 55); s.n('cb', b, 4, r, 70); s.n('str', b, 4, up(v), 55)
        if i >= 4: s.n('ch', b, 4, v, 60)
        s.n('timp', b, 1, r if r < 50 else r - 12, 70); s.n('timp', b + 2.5, .5, r if r < 50 else r - 12, 50); s.n('timp', b + 3, .5, r if r < 50 else r - 12, 55)
        if i % 4 == 0: s.n('bells', b, 4, c[0] + 24, 55)
        if i >= 8: s.n('tbn', b, 3.5, v, 60)
    s.mel('horn', 0, mel('D4:1.5 A4:.5 A4:2 | B4:1.5 A4:.5 G4:2 | F#4:1 B4:1 D5:2 | C#5:4'), 78)
    s.mel('tpt', 16, mel('F#5:1.5 E5:.5 D5:1 A4:1 | C#5:1.5 F#5:.5 E5:2 | D5:1 G5:1 F#5:1 E5:1 | E5:4'), 68)
    s.mel('str', 32, mel('F5:2 D5:2 | G5:2 E5:2 | A5:3 F#5:1 | E5:4'), 80); s.mel('horn', 32, mel('D4:2 Bb3:2 | E4:2 C4:2 | F#4:3 D4:1 | C#4:4'), 75)
    done('deep', s, 3.2, .28, .11)


def wonder():
    s = ens(84, 16, 13, 'slow', 'str', 'cb', 'ch', 'ooh', 'harp', 'cel', 'fl', 'horn', 'glock', 'fant', 'cry')
    P = prog('D E Bm G D E G A') * 2
    for i, b, r, c in bars(P, s):
        v = voice(c, 55)
        s.n('cb', b, 4, r, 65); s.n('slow', b, 4, v + [c[0] + 14], 58); s.n('ch' if i >= 8 else 'ooh', b, 4, up(v), 58)
        arp(s, 'harp', b, v, 55, .5, (0, 2, 4, 3, 5, 4, 2, 1)); s.n('fant', b, 4, up(v), 40)
        if i % 2: arp(s, 'cel', b + 2, up(v, 24), 46, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    m = mel('F#5:2 A5:1 B5:1 | G#5:3 E5:1 | F#5:1.5 E5:.5 D5:2 | B4:4 | D5:1 F#5:1 A5:2 | B5:2 G#5:2 | G5:1.5 F#5:.5 D5:2 | E5:4')
    s.mel('fl', 0, m, 70); s.mel('str', 32, m, 78); s.mel('horn', 32, m, 64, -12)
    done('wonder', s, 3.2, .28, .11)


def chase():
    s = ens(140, 24, 14, 'sbass', 'str', 'brass', 'saw', 'sq', 'dr', 'od', 'timp', 'sstr', 'horn', 'hit'); P_ = Perc(s)
    P = prog('Em Em C D Em Em C B') * 3
    for i, b, r, c in bars(P, s):
        v = voice(c, 55)
        for k in range(8): s.n('sbass', b + k * .5, .4, r + (12 if k % 2 else 0), 85 if k % 2 == 0 else 70)
        for k in range(8): s.n('str', b + k * .5, .3, v[[0, 2, 1, 2, 0, 2, 1, 2][k]] + 12, 80 if k % 3 == 0 else 62)
        arp(s, 'sq', b, up(v), 42, .25, (0, 1, 2, 3, 2, 1, 3, 4), hold=.8)
        kit(s, b, (0, 1.5, 2, 2.5), (1, 3), E8, 85)
        if i % 8 == 0: s.n('dr', b, 2, CRASH, 85); s.n('hit', b, .5, v[0], 80); P_.hit('lo', b, .8)
        if i % 8 == 7:
            for k, t in enumerate((TH, TH, TM, TM, TL, TL)): s.n('dr', b + 2.5 + k * .25, .2, t, 80)
        if i >= 8: comp(s, 'brass', b, v, (0, .75, 1.5), 72, .4); s.n('sstr', b, 4, up(v), 50)
        if i >= 16: comp(s, 'od', b, [r + 12, r + 19], (0, 1.5, 3), 55, .7)
    m = mel('E5:1.5 G5:.5 B5:2 | A5:.5 G5:.5 F#5:1 E5:2 | E5:1.5 G5:.5 C6:2 | A5:3 r:1 | B5:1.5 A5:.5 G5:1 B5:1 | E6:2 D6:1 B5:1 | C6:1.5 B5:.5 G5:2 | F#5:4')
    s.mel('horn', 32, m, 90, -12); s.mel('saw', 64, m, 72, -12); s.mel('horn', 64, m, 88, -12)
    done('chase', s, 1.8, .16, .12, P_)


def gloom():
    s = ens(60, 12, 15, 'pno', 'vc', 'slow', 'cl', 'bsn', 'cb', 'vib', 'eng')
    P = prog('Am F Dm E Am C F E Dm Am Bb E')
    for i, b, r, c in bars(P, s):
        v = voice(c, 52)
        s.n('pno', b, 4, r, 50); arp(s, 'pno', b, v, 40, 1, (0, 1, 2, 1)); s.n('slow', b, 4, v, 42); s.n('cb', b, 4, r, 50)
    s.mel('vc', 0, mel('E4:3 D4:1 | C4:4 | D4:2 F4:2 | E4:4'), 70)
    s.mel('cl', 16, mel('A4:2 C5:2 | B4:1 G4:3 | A4:2 C5:1.5 B4:.5 | G#4:4'), 58)
    s.mel('bsn', 32, mel('F3:3 E3:1 | E3:4 | D3:2 F3:2 | E3:4'), 65)
    done('gloom', s, 3, .28, .09)


def finale():
    s = ens(100, 16, 16, 'banjo', 'steel', 'pick', 'str', 'brass', 'horn', 'dr', 'glock', 'ch', 'timp', 'ep', 'fl')
    for i, b, r, c in bars(CH2 + CH, s):
        v = voice(c, 57)
        arp(s, 'banjo', b, up(v), 58, .25, (0, 1, 2, 3, 0, 1, 2, 1, 0, 2, 3, 1, 2, 3, 4, 3), hold=1.2)
        comp(s, 'steel', b, v, (0, 1, 1.5, 2.5, 3, 3.5), 55, .8)
        bassline(s, 'pick', b, r, [(0, 0), (1.5, 0), (2, 7), (3, 0)], 88)
        s.n('str', b, 4, up(v), 65); s.n('ch', b, 4, v, 62); s.n('timp', b, 1, r, 70)
        kit(s, b, (0, 2, 2.5), (1, 3), E8, 72)
        if i % 8 == 0: s.n('dr', b, 2, CRASH, 80)
        if i >= 8: s.n('brass', b, 3.5, v, 58)
    s.mel('horn', 0, THEME2, 90, -12); s.mel('fl', 0, THEME2, 70)
    s.mel('str', 32, THEME, 100); s.mel('horn', 32, THEME, 92, -12); s.mel('glock', 32, THEME, 50, 12)
    done('finale', s, 2.6, .24, .12)


def trailer():
    """Thirty seconds at 120 bpm: wonder, the road, Vogon menace, the chase, and a last chord."""
    s = ens(120, 15, 18, 'banjo', 'str', 'brass', 'horn', 'sbass', 'dr', 'saw', 'ch', 'timp', 'tbn', 'cel', 'fant', 'od', 'hit', 'sq'); P_ = Perc(s, 1)
    P = prog('G A G A Em C Cm Ab Cm G Em C D')
    for i, b, r, c in bars(P, s):
        v = voice(c, 57)
        s.n('str', b, 4, up(v), 70 + i * 3); s.n('sbass', b, 3.5, r, 85)
        if i < 2:
            arp(s, 'cel', b, up(v, 12), 70, .5, (0, 2, 4, 3, 5, 4, 2, 1)); s.n('fant', b, 4, v, 80); arp(s, 'banjo', b, v, 60, .25, (0, 1, 2, 3, 0, 1, 2, 1), hold=1.2)
        elif 6 <= i < 10:
            for k in range(8): s.n('str', b + k * .5, .3, v[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105)
            for k in range(4): P_.hit('lo', b + k, 1); s.n('dr', b + k + .5, .2, SNARE, 80)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, v, 105); s.n('timp', b + k, .4, r, 110)
            s.n('ch', b, 4, v, 100)
        else:
            arp(s, 'banjo', b, up(v), 85, .25, (0, 1, 2, 3, 0, 1, 2, 1, 0, 2, 3, 1, 2, 3, 4, 3), hold=1.2)
            for k in range(8): s.n('sbass', b + k * .5, .4, r + (12 if k % 2 else 0), 100)
            kit(s, b, (0, 1.5, 2, 2.5), (1, 3), E8, 105); comp(s, 'brass', b, v, (0, 1.5, 3), 95, .5); s.n('ch', b, 4, v, 95)
            if i >= 10: comp(s, 'od', b, [r + 12, r + 19], (0, 1.5, 3), 80, .7); arp(s, 'sq', b, up(v, 12), 60, .25, (0, 1, 2, 3), hold=.8); P_.hit('lo', b, .8)
        if i in (2, 6, 10): s.n('dr', b, 2, CRASH, 115); P_.hit('lo', b, 1.3); s.n('hit', b, .5, v[0], 110)
    s.mel('cel', 0, THEME[:8], 90, 12)
    s.mel('saw', 8, THEME[:15], 100, -12); s.mel('horn', 8, THEME[:15], 110, -12)
    s.mel('horn', 24, mel('G4:2 Ab4:2 | Ab4:3 Eb4:1 | G4:2 C5:2 | B4:4'), 115)
    s.mel('str', 40, THEME[24:32], 118, 12); s.mel('horn', 40, THEME[24:32], 118, -12); s.mel('saw', 40, THEME[24:32], 100, -12)
    r, c = chord('G'); v = voice(c, 55)
    s.n('str', 52, 7, v + up(v) + up(v, 24), 120); s.n('ch', 52, 7, v, 120); s.n('brass', 52, 7, v, 115); s.n('tbn', 52, 7, c, 115); s.n('sbass', 52, 6, 31, 120); s.n('od', 52, 6, [43, 50, 55], 90)
    s.n('dr', 52, 4, CRASH, 125); s.n('hit', 52, 1, 55, 120); P_.hit('lo', 52, 1.5); arp(s, 'banjo', 52, up(v), 90, .125, (0, 1, 2, 3, 4, 5, 6, 7), 1)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 43, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P_.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'village', 'pub', 'doom', 'zaphod', 'vogon', 'cosmos', 'improb', 'ship', 'night', 'magrathea', 'deep', 'wonder', 'chase', 'gloom', 'finale']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = {k: v for k, v in json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';')).items() if k in ALL}
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/hitchhikers-guide/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
