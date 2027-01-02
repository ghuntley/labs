# Original score for Gravity's Rainbow, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/gravitys-rainbow/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/gravitys-rainbow'))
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

K = {'pno': (0, 105, 60), 'honky': (3, 100, 60), 'cel': (8, 95, 84), 'glock': (9, 75, 90), 'box': (10, 90, 80), 'vib': (11, 90, 40), 'xyl': (13, 80, 80), 'bells': (14, 80, 70),
     'org': (19, 85, 64), 'reed': (20, 80, 64), 'acc': (21, 85, 50), 'harp_m': (22, 85, 70), 'gtr': (24, 105, 42), 'steel': (25, 95, 80), 'jazz': (26, 90, 40), 'bass': (32, 110, 64),
     'vln': (40, 95, 45), 'vla': (41, 95, 70), 'vc': (42, 105, 80), 'cb': (43, 105, 70), 'trem': (44, 90, 40), 'pizz': (45, 108, 45), 'harp': (46, 100, 35), 'timp': (47, 105, 64),
     'str': (48, 98, 52), 'slow': (49, 98, 78), 'ch': (52, 90, 64), 'ooh': (53, 88, 64), 'tpt': (56, 85, 70), 'tbn': (57, 95, 75), 'tuba': (58, 100, 64), 'mtpt': (59, 90, 78),
     'horn': (60, 100, 55), 'brass': (61, 88, 64), 'ob': (68, 88, 70), 'eng': (69, 92, 60), 'bsn': (70, 100, 58), 'cl': (71, 98, 50), 'fl': (73, 92, 72), 'calliope': (82, 60, 64),
     'pad': (89, 80, 64), 'bowed': (92, 80, 64), 'halo': (94, 80, 64), 'banjo': (105, 80, 80), 'dr': (None, 95, 64), 'sax': (66, 85, 70), 'kazoo': (85, 50, 64)}
def ens(bpm, bars, seed, names, meter=4):
    s = Score(bpm, bars, seed, meter)
    for n in names.split(): s.inst(n, *K[n])
    return s

Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), 'o': (0, 3, 6, 9), 'h': (0, 3, 6, 10), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), 's': (0, 5, 7), '+': (0, 4, 8), '9': (0, 4, 7, 10, 14)}
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def pc(n): return (PC[n[0]] + (1 if n[1:2] == '#' else -1 if n[1:2] == 'b' else 0)) % 12
def chord(name):
    k = 2 if name[1:2] in ('#', 'b') else 1; r = 48 + pc(name[:k]); r = r - 12 if r > 54 else r
    return r, [r + i for i in Q[name[k:]]]
def prog(txt): return [chord(c) for c in txt.split()]
def pitch(n):
    k = 2 if n[1:2] in ('#', 'b') else 1; return 12 * (int(n[k:]) + 1) + PC[n[0]] + (1 if n[1:2] == '#' else -1 if n[1:2] == 'b' else 0)
def tune(txt):
    """'D5:1.5 E5:.5 r:1' -> [(pitch, beats)]"""
    out = []
    for w in txt.split():
        if w == '|': continue
        n, _, d = w.partition(':'); out.append((None if n == 'r' else pitch(n), float(d or 1)))
    return out
def voice(c, lo=55):
    return sorted(lo + (p - lo) % 12 for p in c)
def out(name, s, P=None, g=.1, sec=2.6, wet=.2, level=.11):
    a = s.render(name)
    if P: a = add(a, P.buf, g)
    loop_out(name, s, hall(a, sec, wet), level)

def pad(s, P, inst='slow', v=55, lo=55, each=1):
    for i, (r, c) in enumerate(P): s.n(inst, i * s.m * each, s.m * each, voice(c, lo), v)
def bassline(s, P, inst='cb', v=75, each=1):
    for i, (r, c) in enumerate(P): s.n(inst, i * s.m * each, s.m * each, low(r) if r > 45 else r, v)
def arp(s, P, inst, pat, step=.5, v=60, lo=55, dur=None, bars=None):
    for i, (r, c) in enumerate(P):
        if bars and i not in bars: continue
        t = voice(c, lo); t = t + up(t)
        for k in range(int(s.m / step)):
            j = pat[k % len(pat)]
            if j is not None: s.n(inst, i * s.m + k * step, dur or step * 1.5, t[j % len(t)], v + (8 if k == 0 else 0))
def walk(s, P, inst='bass', v=85):
    for i, (r, c) in enumerate(P):
        r = low(r) if r > 40 else r; nx = P[(i + 1) % len(P)][0]; nx = low(nx) if nx > 40 else nx
        for k, p in enumerate([r, r + (c[1] - c[0]), r + 7, nx + (1 if nx < r + 7 else -1)][:s.m]): s.n(inst, i * s.m + k, .9, p, v)
def oom(s, P, lo_i='tuba', hi_i='pno', v=80, lo=57):
    for i, (r, c) in enumerate(P):
        for k in range(s.m):
            b = i * s.m + k
            if (k % 2 == 0 and s.m != 3) or (s.m == 3 and k == 0): s.n(lo_i, b, .8, (low(r) if r > 42 else r) + (7 if k == 2 else 0) - (12 if k == 2 and r > 50 else 0), v)
            else: s.n(hi_i, b, .4, voice(c, lo), v - 15)
def kit(s, bars, pat, v=80, start=0):
    """pat: {note: 'x..x'} in eighths"""
    for i in range(start, bars):
        for n, p in pat.items():
            for k, ch in enumerate(p):
                if ch != '.': s.n('dr', i * s.m + k * s.m / len(p), .2, n, v + (15 if ch == 'X' else -20 if ch == 'o' else 0), .008)

# The arc: a climb, a held apex, and the long fall.
ARC = tune('D4:1 F4:.5 A4:.5 E5:3 r:1 | D5:1.5 C5:.5 A4:1 G4:1 | F4:1 A4:.5 C5:.5 G5:3 r:1 | F5:1 E5:1 C#5:2')
ARC2 = tune('D5:1 F5:.5 A5:.5 E6:2 D6:1 | C6:1.5 Bb5:.5 A5:2 | G5:1 A5:.5 Bb5:.5 D6:2 C6:1 | A5:4')
MIN = 'Dm Bb Gm A7 Dm F Gm A7'


def title():
    s = ens(76, 16, 1, 'pno cl vc str slow cb horn cel harp timp')
    P = prog(MIN + ' Bb F Gm Dm Gm Dm E7 A7')
    pad(s, P, 'slow', 52); bassline(s, P, 'cb', 70); arp(s, P, 'harp', [0, 1, 2, 3, 4, 3, 2, 1], .5, 48)
    s.mel('cl', 0, ARC, 78); s.mel('cl', 16, ARC, 82); s.mel('vc', 16, tune('D3:4 C3:4 Bb2:4 A2:4'), 70)
    s.mel('str', 32, ARC2, 85, -12); s.mel('horn', 32, ARC2, 72, -12); s.mel('cel', 32, ARC2, 50)
    s.mel('pno', 48, tune('G5:2 Bb5:2 | A5:2 F5:2 | G#5:2 B5:2 | A5:3 r:1'), 72); s.mel('cl', 48, tune('D5:4 | D5:4 | D5:4 | C#5:4'), 60)
    for i in (7, 15):
        for k in range(8): s.n('timp', i * 4 + 2 + k * .25, .25, 45, 40 + k * 6)
    s.n('timp', 32, 2, 46, 85)
    out('title', s, sec=3.2, wet=.26)

def dawn():
    s = ens(66, 12, 2, 'cel cl slow vc harp fl')
    P = prog('F FM7 Dm7 Bb FM7 Am7 Bb C7 Dm Bb Gm7 C7')
    pad(s, P, 'slow', 45); arp(s, P, 'harp', [0, 2, 3, 4], 1, 50, dur=2)
    s.mel('fl', 8, tune('C5:1 F5:.5 A5:.5 E6:3 r:1 | D6:2 C6:2'), 62)
    s.mel('cl', 24, tune('F4:1 A4:.5 C5:.5 G5:3 r:1 | F5:1.5 E5:.5 C5:2 | D5:2 Bb4:2 | C5:3 r:1'), 66)
    for i in range(0, 12, 2): s.n('cel', i * 4 + 2.5, 1, voice(P[i][1], 79)[1], 50)
    out('dawn', s, sec=3, wet=.28, level=.09)

def rain():
    s = ens(72, 16, 3, 'pno vib bass mtpt slow dr')
    P = prog('Cm7 Fm7 AbM7 G7 Cm7 Fm7 Dh G7 AbM7 Gm7 Fm7 Cm7 Dh G7 Cm7 G7')
    pad(s, P, 'slow', 38); walk(s, P, 'bass', 70)
    for i, (r, c) in enumerate(P): s.n('pno', i * 4, 1.5, voice(c, 55), 50); s.n('pno', i * 4 + 2.66, 1, voice(c, 55), 42)
    kit(s, 16, {51: 'x.xxx.xx', 38: '..o...o.'}, 38)
    s.mel('mtpt', 8, tune('r:1 Eb5:.5 F5:.5 G5:2 | F5:3 r:1 | Eb5:1 G5:.5 Bb5:.5 D6:2 | C6:1.5 Ab5:.5 G5:2'), 62, -12)
    s.mel('vib', 32, tune('C6:1.5 Eb6:.5 G6:2 | F6:2 D6:2 | Eb6:1 C6:1 Ab5:2 | G5:4'), 58)
    s.mel('mtpt', 48, tune('F5:2 Ab5:2 | G5:2 B4:2 | C5:4'), 58)
    out('rain', s, sec=2.4, wet=.22, level=.1)

def mystery():
    s = ens(92, 16, 4, 'pizz bsn cl cel slow cb xyl')
    P = prog('Em Em C B7 Em Am F#h B7 C Am Em Em F#h B7 Em B7')
    arp(s, P, 'pizz', [0, None, 2, 1, None, 3, 2, None], .5, 72, 52, .3); pad(s, P, 'slow', 36); bassline(s, P, 'cb', 55)
    s.mel('bsn', 4, tune('E3:.5 G3:.5 B3:1 A#3:.5 B3:.5 r:1 | C4:1.5 B3:.5 G3:2 | F#3:3 r:1'), 78, leg=.6)
    s.mel('cl', 20, tune('A4:.5 C5:.5 E5:1 D#5:.5 E5:.5 r:1 | C5:1.5 A4:.5 F#4:2 | D#4:3 r:1'), 70, leg=.7)
    s.mel('cel', 32, tune('G5:1 C6:.5 E6:.5 B6:2 | A6:2 E6:2 | G6:1 F#6:1 E6:2 | B5:4'), 60)
    s.mel('bsn', 48, tune('C4:1 A3:1 F#3:2 | D#3:1 F#3:1 A3:2 | G3:4'), 72, leg=.6)
    for i in range(16): s.n('xyl', i * 4 + 3.5, .2, voice(P[i][1], 76)[i % 3], 40)
    out('mystery', s, sec=2.2, wet=.2, level=.1)

def dread():
    s = ens(60, 12, 5, 'cb trem slow bowed bells vc timp')
    P = Perc(s)
    for i in range(0, 12, 2):
        r = [38, 38, 39, 38, 37, 38][i // 2]
        s.n('cb', i * 4, 8, r, 80); s.n('bowed', i * 4, 8, [r + 12, r + 13 + 12, r + 19], 50); s.n('trem', i * 4 + 2, 6, [r + 36, r + 37], 38 + i * 2)
        P.hit('lo', i * 4, .7); s.n('bells', i * 4 + 5, 3, r + 30, 40)
    s.mel('vc', 8, tune('D3:2 F3:1 A3:1 E4:6 r:2'), 62); s.mel('vc', 28, tune('Eb4:3 D4:1 C#4:4 D4:4'), 66)
    for i in range(12): s.n('timp', i * 4, .5, 38, 50); s.n('timp', i * 4 + .6, .5, 38, 38)
    out('dread', s, P, .12, 3.6, .32, .1)

def riviera():
    s = ens(108, 16, 6, 'gtr acc cl bass vib dr pizz')
    P = prog('G6 Em7 Am7 D7 G6 Em7 Am7 D7 C6 Cm6 G6 E7 Am7 D7 G6 D7')
    walk(s, P, 'bass', 80)
    for i, (r, c) in enumerate(P):
        for o in (0, 1.66, 2.66, 3.5): s.n('gtr', i * 4 + o, .4, voice(c, 60), 68)
    kit(s, 16, {42: 'x.xox.xo', 37: '..x...x.', 70: 'oooooooo'}, 50)
    m = tune('B4:.66 D5:.34 G5:1 F#5:.66 E5:.34 D5:1 | E5:2 B4:2 | C5:.66 E5:.34 A5:1 G5:.66 E5:.34 C5:1 | D5:3 r:1')
    s.mel('cl', 0, m, 78); s.mel('acc', 16, m, 70)
    s.mel('vib', 32, tune('E5:1 G5:1 A5:2 | G5:1 Eb5:1 C5:2 | D5:1 G5:1 B5:2 | G#5:3 r:1'), 70)
    s.mel('cl', 48, tune('A5:1 G5:1 E5:1 C5:1 | F#5:2 A5:2 | G5:3 r:1'), 76)
    out('riviera', s, sec=1.6, wet=.14, level=.1)

def romp():
    s = ens(132, 24, 7, 'tuba honky bsn cl xyl tpt pizz dr glock')
    P = prog('F F C7 C7 C7 C7 F F F F7 Bb Bbo F D7 G7 C7 F F Bb Bb F D7 G7 C7')
    oom(s, P, 'tuba', 'honky', 82)
    kit(s, 24, {36: 'x...x...', 38: '..x...x.', 76: '......oo'}, 55)
    m = tune('F4:.5 A4:.5 C5:.5 A4:.5 D5:1 C5:1 | A4:.5 C5:.5 F5:1 E5:.5 D5:.5 C5:1 | Bb4:.5 C5:.5 E5:1 G5:1 E5:1 | C5:3 r:1')
    s.mel('cl', 0, m, 85, leg=.7); s.mel('bsn', 16, m, 90, -12, .6); s.mel('xyl', 16, m, 60, 12)
    m2 = tune('A5:1 G#5:.5 A5:.5 C6:2 | A5:1 F5:1 Eb5:2 | D5:1 F5:1 Bb5:2 | C#5:3 r:1 | C5:.5 F5:.5 A5:1 F5:1 C5:1 | F#5:2 A5:2 | G5:1 B5:1 D6:1 B5:1 | C6:2 r:2')
    s.mel('tpt', 32, m2, 75, -12, .8); s.mel('cl', 64, m, 85); s.mel('glock', 64, m, 50, 12)
    s.mel('bsn', 80, tune('D4:.5 C#4:.5 D4:.5 F4:.5 Bb4:2 | G4:2 F4:2 | A4:1 F4:1 C4:2 | F#4:4'), 85, leg=.6)
    out('romp', s, sec=1.4, wet=.12, level=.1)

def night():
    s = ens(80, 16, 8, 'pno vc slow cel cl bass vib')
    P = prog('Am Am F E7 Am Dm Bh E7 F C Dm Am Bh E7 Am E7')
    pad(s, P, 'slow', 40); arp(s, P, 'pno', [0, 2, 1, 3, 2, 4, 3, 1], .5, 46, 52)
    for i, (r, c) in enumerate(P): s.n('bass', i * 4, 2, low(r), 70); s.n('bass', i * 4 + 2.5, 1, low(r) + 7, 55)
    s.mel('vc', 8, tune('A3:2 C4:2 | B3:3 G#3:1 | A3:1 C4:.5 E4:.5 B4:2 | A4:4'), 72)
    s.mel('cl', 32, tune('C5:1.5 A4:.5 F5:2 | E5:3 G4:1 | F4:1 A4:1 D5:2 | C5:4'), 66)
    s.mel('vib', 48, tune('D5:2 F5:2 | E5:2 G#5:2 | A5:4'), 55)
    out('night', s, sec=3, wet=.26, level=.1)

def chase():
    s = ens(148, 24, 9, 'str pizz tbn horn bsn xyl timp cb dr brass')
    P = prog('Dm Dm Dm A7 Dm Dm Bb A7 Gm Gm Dm Dm Bb Gm E7 A7 Dm Dm Bb A7 Gm A7 Dm A7')
    D = Perc(s)
    arp(s, P, 'str', [0, 0, 2, 0, 1, 0, 2, 3], .5, 70, 55, .35)
    for i, (r, c) in enumerate(P):
        for k in range(4): s.n('cb', i * 4 + k, .6, low(r), 90)
        if i % 2 == 0: s.n('tbn', i * 4, .7, voice(c, 48), 90); s.n('tbn', i * 4 + 1.5, .5, voice(c, 48), 80); D.hit('lo', i * 4, .8)
        s.n('timp', i * 4 + 3, .5, low(r) + 12 if r < 45 else r, 70)
    kit(s, 24, {36: 'X..xX...', 38: '..x.o.xX', 42: 'xoxoxoxo'}, 70)
    s.mel('horn', 16, ARC, 95); s.mel('brass', 32, tune('G4:1 Bb4:.5 D5:.5 A5:2 | G5:3 r:1 | F5:1 E5:1 D5:1 A4:1 | D5:4'), 90)
    s.mel('xyl', 48, tune('D6:.5 C#6:.5 D6:.5 F6:.5 D6:1 Bb5:1 | G5:.5 Bb5:.5 D6:1 G6:2 | G#6:2 E6:2 | C#6:2 A5:2'), 70)
    s.mel('horn', 64, ARC2, 100, -12); s.mel('brass', 64, ARC2, 90, -12); s.mel('bsn', 80, tune('G3:.5 A3:.5 Bb3:.5 C4:.5 D4:2 | C#4:2 E4:2 | D4:4'), 95)
    out('chase', s, D, .12, 1.8, .16, .12)

def zone():
    s = ens(70, 12, 10, 'harp_m eng gtr slow vc cb acc')
    P = prog('Gm Eb Cm D7 Gm Bb Cm D7 Eb Bb Cm D7')
    pad(s, P, 'slow', 44); bassline(s, P, 'cb', 62); arp(s, P, 'gtr', [0, 1, 2, 3, 2, 1, 2, 1], .5, 52, 50)
    s.mel('eng', 4, tune('D5:2 Eb5:1 D5:1 | C5:3 r:1 | A4:1 C5:1 F#5:2 | G5:4'), 66, -12)
    s.mel('harp_m', 24, tune('Eb5:1 G5:.5 C6:.5 Bb5:2 | A5:3 r:1 | G5:1.5 F5:.5 Eb5:2 | D5:4'), 62)
    s.mel('vc', 40, tune('C4:2 Eb4:2 | D4:4'), 70)
    out('zone', s, sec=3, wet=.26, level=.1)

def berlin():
    s = ens(100, 24, 11, 'acc pno cl bass vln bsn dr', 3)
    P = prog('Am Am E7 E7 E7 E7 Am Am A7 A7 Dm Dm Am E7 Am E7 Dm Dm Am Am B7 B7 E7 E7')
    oom(s, P, 'bass', 'pno', 78)
    m = tune('A4:2 C5:1 | E5:2 D#5:1 | E5:2 B4:1 | G#4:3 | B4:2 D5:1 | F5:2 E5:1 | C5:3 | A4:2 r:1')
    s.mel('acc', 0, m, 78); s.mel('cl', 24, tune('C#5:2 E5:1 | G5:2 E5:1 | F5:2 D5:1 | A4:3 | C5:1 E5:1 A5:1 | G#5:2 E5:1 | A5:3 | r:3'), 76)
    s.mel('vln', 48, tune('F5:3 | E5:2 D5:1 | E5:3 | C5:3 | D#5:2 F#5:1 | A5:2 F#5:1 | G#5:3 | E5:3'), 72); s.mel('acc', 48, tune('D5:6 | C5:6 | B4:6 | B4:6'), 50)
    out('berlin', s, sec=1.8, wet=.18, level=.1)

def heath():
    s = ens(64, 12, 12, 'harp_m fl str slow vc harp horn ooh')
    P = prog('D A Bm G D F#m G A Bm G D A')
    pad(s, P, 'slow', 50); bassline(s, P, 'vc', 60); arp(s, P, 'harp', [0, 1, 2, 3, 4, 5, 4, 2], .5, 46)
    s.mel('fl', 4, tune('E5:1 F#5:.5 A5:.5 E6:2 | D6:3 B5:1 | B5:4'), 64)
    s.mel('harp_m', 20, tune('A5:2 C#6:2 | B5:1.5 A5:.5 G5:2 | A5:4'), 60)
    s.mel('str', 32, tune('D5:1 F#5:.5 B5:.5 C#6:2 | B5:4 | A5:2 F#5:2 | E5:4'), 70)
    for i in range(8, 12): s.n('ooh', i * 4, 4, voice(P[i][1], 60), 45)
    out('heath', s, sec=3.4, wet=.28, level=.1)

def coop():
    s = ens(118, 16, 13, 'bass pizz cl vib str mtpt dr bsn pno')
    P = prog('Em7 Em7 Am7 B7 Em7 C7 Am7 B7 C7 C7 Em7 Em7 F#h B7 Em7 B7')
    walk(s, P, 'bass', 90); arp(s, P, 'pizz', [0, 2, None, 1, 3, None, 2, 1], .5, 75, 55, .3); pad(s, P, 'str', 40)
    kit(s, 16, {36: 'x..x..x.', 37: '..x...x.', 42: 'xoxoxoxo'}, 62)
    m = tune('E5:.5 r:.5 G5:.5 B5:.5 r:.5 A#5:.5 B5:1 | r:1 G5:.5 E5:.5 D5:2 | C5:.5 E5:.5 A5:1 G5:.5 E5:.5 C5:1 | D#5:3 r:1')
    s.mel('cl', 0, m, 82, leg=.7); s.mel('mtpt', 16, m, 75, leg=.7); s.mel('vib', 32, tune('E5:1 G5:1 Bb5:2 | A5:1 G5:1 E5:2 | G5:1 B5:1 D6:2 | B5:4'), 72)
    s.mel('bsn', 48, tune('C4:1 A3:1 F#3:2 | D#3:1 F#3:1 B3:2 | E3:3 r:1'), 90, leg=.6)
    out('coop', s, sec=1.8, wet=.15, level=.11)


# ---- accompaniment for the songs. Tempi match games/gravitys-rainbow/js/core/clues.js.
def song_banana():
    s = ens(112, 8, 21, 'tuba honky banjo dr glock tbn')
    P = prog('C C G7 G7 G7 G7 C C'); oom(s, P, 'tuba', 'honky', 88)
    for i, (r, c) in enumerate(P):
        for k in (1, 3): s.n('banjo', i * 4 + k + .5, .3, voice(c, 62), 60)
        s.n('glock', i * 4, .5, voice(c, 84)[0], 50)
    kit(s, 8, {36: 'x...x...', 38: '..x...x.', 76: '.o.....o'}, 65)
    s.n('tbn', 30, 1, 55, 80); s.n('tbn', 31, 1, 59, 85)
    out('song_banana', s, sec=1.2, wet=.1, level=.12)

def song_riviera():
    s = ens(104, 8, 22, 'gtr bass dr vib steel')
    P = prog('F6 Dm7 Gm7 C7 F6 D7 Gm7 C7'); walk(s, P, 'bass', 85)
    for i, (r, c) in enumerate(P):
        for o in (0, 1, 1.66, 2.66, 3, 3.66):
            for j, p in enumerate(voice(c, 62)): s.n('gtr', i * 4 + o + j * .03, .4, p, 80 if o in (0, 3) else 62, .004)
        s.n('vib', i * 4 + 2.66, 1, voice(c, 72)[:2], 50)
    kit(s, 8, {36: 'x...x...', 70: 'xoxoxoxo', 37: '..x...x.'}, 55)
    out('song_riviera', s, sec=1.2, wet=.1, level=.12)

def song_rocketman():
    s = ens(116, 8, 23, 'tuba acc pno dr tbn cl')
    P = prog('Gm Gm D7 D7 D7 D7 Gm Gm'); oom(s, P, 'tuba', 'acc', 88)
    for i, (r, c) in enumerate(P):
        for k in (1, 3): s.n('pno', i * 4 + k, .4, voice(c, 60), 70)
        if i % 2: s.mel('cl', i * 4 + 2, [(voice(c, 74)[0], .5), (voice(c, 74)[1], .5), (voice(c, 74)[2], 1)], 60, leg=.6)
    kit(s, 8, {36: 'X...X...', 38: '..x.o.xx', 49: 'o.......'}, 68)
    out('song_rocketman', s, sec=1.2, wet=.1, level=.12)

def song_byron():
    s = ens(120, 8, 24, 'pno bass banjo dr brass tbn')
    P = prog('G C G D7 G C D7 G')
    for i, (r, c) in enumerate(P):
        b = i * 4; lo = low(r)
        for k, o in enumerate((0, 7, 12, 7)): s.n('bass', b + k, .8, (lo + o - (12 if o == 12 else 0)), 92)
        for o in (0, 1.5, 2, 3.5): s.n('pno', b + o, .4, voice(c, 58), 78)
        for k in range(8): s.n('banjo', b + k * .5, .3, voice(c, 64)[k % 3], 55)
        if i % 4 == 3: s.n('brass', b + 3, .8, voice(c, 60), 85)
    kit(s, 8, {36: 'X..xX...', 39: '..X...X.', 38: '..x...xo', 54: 'xoxoxoxo'}, 72)
    out('song_byron', s, sec=1.2, wet=.1, level=.12)

def song_hymn():
    s = ens(72, 8, 25, 'org reed ooh slow', 3)
    P = prog('Eb Ab Eb Bb Eb Cm Ab Bb')
    for i, (r, c) in enumerate(P):
        s.n('org', i * 3, 3, voice(c, 55), 62, .005); s.n('org', i * 3, 3, low(r), 66, .005); s.n('ooh', i * 3, 3, voice(c, 62), 45); s.n('slow', i * 3, 3, voice(c, 50), 45)
    out('song_hymn', s, sec=3, wet=.25, level=.11)


def trailer():
    # Thirty seconds: the arc alone, a gathering pulse, the full theme and one last chord cut short.
    s = ens(128, 16, 30, 'pno cel slow str cb horn brass tbn timp ch dr cl xyl')
    D = Perc(s, 1); P = prog('Dm Bb Gm A7 Dm Bb Gm A7 Dm F Gm A7 Bb Gm A7 Dm')
    s.mel('cel', 0, ARC[:5], 70, 12); s.mel('pno', 0, ARC[:5], 70); pad(s, P[:4], 'slow', 50); bassline(s, P[:4], 'cb', 70)
    for i in range(2, 15):
        r, c = P[i]; b = i * 4
        for k in range(8): s.n('str', b + k * .5, .35, voice(c, 55)[[0, 2, 1, 2][k % 4]] + (12 if i >= 8 else 0), 58 + i * 3, .005)
        for k in range(4): s.n('cb', b + k, .7, low(r), 85)
        if i >= 4:
            for k in range(4): s.n('dr', b + k, .3, 36, 95)
            for k in (1, 3): s.n('dr', b + k, .3, 38, 95)
            s.n('tbn', b, .8, voice(c, 48), 95); s.n('tbn', b + 1.5, .5, voice(c, 48), 85)
        if i >= 8: s.n('ch', b, 4, voice(c, 60), 75)
        if i % 2 == 0: D.hit('lo', b, 1.1)
        if i in (4, 8, 12): s.n('dr', b, 2, 49, 105)
    s.mel('horn', 16, ARC, 100); s.mel('cl', 16, ARC, 80, 12)
    s.mel('brass', 32, ARC2, 105, -12); s.mel('horn', 32, ARC2, 105, -12); s.mel('xyl', 32, ARC2, 70)
    s.mel('brass', 48, tune('D5:1 F5:1 Bb5:2 | Bb5:1 A5:1 G5:2 | A5:2 C#6:2'), 110); s.mel('horn', 48, tune('F4:4 | G4:4 | A4:4'), 105)
    for k in range(16): s.n('timp', 56 + k * .25, .25, 45, 60 + k * 4)
    c = mn(50); e = 60
    s.n('str', e, 4, up(c) + up(c, 24), 120); s.n('ch', e, 4, up(c), 115); s.n('brass', e, 4, up(c), 120); s.n('tbn', e, 4, c, 115); s.n('cb', e, 4, 38, 120); s.n('dr', e, 4, 49, 125); D.hit('lo', e, 1.6)
    a = hall(add(s.render('trailer', 1, 4), D.buf, .4), 2.4, .2)[:SR * 30]
    f = SR // 2; a[-f:] *= np.linspace(1, 0, f)[:, None]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['title', 'dawn', 'rain', 'mystery', 'dread', 'riviera', 'romp', 'night', 'chase', 'zone', 'berlin', 'heath', 'coop', 'song_banana', 'song_riviera', 'song_rocketman', 'song_byron', 'song_hymn']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/audio/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/gravitys-rainbow/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
