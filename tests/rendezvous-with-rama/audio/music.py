# Original score for Rendezvous with Rama, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/rendezvous-with-rama/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/rendezvous-with-rama'))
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
    os.makedirs(f'{GAME}/assets/audio', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{GAME}/assets/audio/{name}.mp3'], check=True)
    LENS[name] = round(n / SR, 4); print(name, LENS[name], flush=True)


mn = lambda r: [r, r + 3, r + 7]
mj = lambda r: [r, r + 4, r + 7]
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
C, D, E, F, G, A, Bb, B = 48, 50, 52, 53, 55, 57, 58, 59
# Everything here moves in threes. The Rama call is three notes climbing by fifths.
VIB, MAR, HALO, BOW, CRYS, TUB = 11, 12, 94, 92, 98, 14
sus = lambda r: [r, r + 7, r + 14]
m9 = lambda r: [r, r + 7, r + 14, r + 15]
M7 = lambda r: [r, r + 7, r + 11, r + 16]
add9 = lambda r: [r, r + 7, r + 14, r + 16]
CALL = [(64, 1), (71, 1), (78, 4)]
# The Endeavour theme, eight bars of three.
THEME = [(64, 1), (71, 1), (78, 1), (79, 2), (78, 1), (76, 1), (74, 1), (71, 1), (72, 3),
         (67, 1), (74, 1), (81, 1), (79, 2), (76, 1), (78, 1.5), (76, .5), (75, 1), (76, 3)]
PROG = [(52, mn), (48, mj), (55, mj), (57, mn), (55, mj), (48, mj), (59, mj), (52, mn)]
THEME2 = [(74, 2), (71, 1), (72, 2), (76, 1), (74, 1), (72, 1), (69, 1), (71, 3), (76, 2), (79, 1), (78, 2), (74, 1), (76, 1), (72, 1), (69, 1), (71, 3)]
PROG2 = [(55, mj), (48, mj), (50, mj), (52, mn), (48, mj), (50, mj), (57, mn), (59, mj)]
# The same shape in E major, for the dawn.
BRIGHT = [(64, 1), (71, 1), (78, 1), (80, 2), (78, 1), (76, 1), (75, 1), (73, 1), (73, 3),
          (69, 1), (76, 1), (83, 1), (81, 2), (78, 1), (80, 1.5), (78, .5), (75, 1), (76, 3)]
BPROG = [(52, mj), (49, mn), (57, mj), (57, mj), (54, mn), (57, mj), (59, mj), (52, mj)]


def band(s, *names):
    table = {'str': (STR, 100, 50), 'slow': (SLOW, 100, 78), 'trem': (TREM, 90, 40), 'cb': (CB, 105, 70), 'vc': (VC, 105, 80), 'vln': (VLN, 100, 45),
             'ch': (CHOIR, 95, 64), 'ooh': (OOH, 90, 64), 'horn': (HORN, 105, 55), 'tbn': (TBN, 100, 75), 'harp': (HARP, 100, 35), 'timp': (TIMP, 105, 64),
             'pno': (PIANO, 105, 60), 'fl': (FLUTE, 95, 70), 'cl': (CLAR, 95, 50), 'ob': (OBOE, 90, 75), 'cel': (CELESTA, 90, 90), 'vib': (VIB, 90, 40),
             'mar': (MAR, 90, 85), 'pizz': (PIZZ, 100, 55), 'warm': (WARM, 85, 64), 'halo': (HALO, 80, 64), 'bow': (BOW, 80, 70), 'sw': (SWEEP, 75, 64),
             'crys': (CRYS, 70, 90), 'tub': (TUB, 80, 64), 'org': (ORGAN, 70, 64), 'bsn': (BSN, 95, 70), 'dr': (None, 100, 64)}
    for n in names: s.inst(n, *table[n])
    return s


def trip(s, name, b, c, vel=55, step=.5, pat=(0, 2, 3, 4, 3, 2), beats=3):
    tones = c + up(c) + up(c, 24)
    for k in range(int(round(beats / step))): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)
def bass(r):
    while r > 45: r -= 12
    while r < 34: r += 12
    return r
def mid(c, lo=52):
    c = list(c)
    while c[0] >= lo + 12: c = up(c, -12)
    while c[0] < lo: c = up(c)
    return c


def drone(s, root, g=0.05, loops=2):
    """A slow breathing sub drone under the orchestra."""
    n = int(SR * (s.sec * loops + 6)); t = np.arange(n) / SR
    f = round(440 * 2 ** ((root - 69) / 12) * s.sec) / s.sec
    w = 0.6 + 0.4 * np.sin(2 * np.pi * t * 3 / s.sec)
    x = (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2 * t) + .2 * np.sin(2 * np.pi * f * 3 * t)) * w * g
    return np.stack([x, x], 1)


def theme():
    s = band(Score(72, 24, 1, 3), 'str', 'slow', 'cb', 'vc', 'vln', 'ch', 'ooh', 'horn', 'harp', 'timp', 'cel', 'pno'); P = Perc(s)
    intro = [(52, sus), (52, sus), (48, add9), (48, add9), (57, m9), (57, m9), (59, sus), (59, sus)]
    for i, (r, q) in enumerate(intro):
        b, c = i * 3, q(r)
        if i % 2 == 0: s.n('cb', b, 6, bass(r), 70); s.n('slow', b, 6, c, 55); s.n('ooh', b, 6, up(c[1:]), 50)
        trip(s, 'harp', b, up(c[:3]), 45)
    s.mel('cel', 0, CALL, 70, 12); s.mel('horn', 12, CALL, 70, -12); s.mel('cel', 18, CALL, 60, 12)
    for i, (r, q) in enumerate(PROG + PROG2):
        b, c = 24 + i * 3, mid(q(r)); big = i >= 8
        s.n('cb', b, 3, bass(r), 85 if big else 75); s.n('slow', b, 3, c, 75 if big else 62)
        trip(s, 'harp', b, up(c), 55); s.n('ch' if big else 'ooh', b, 3, up(c), 70 if big else 55)
        if i % 4 == 0: P.hit('lo', b, .5); s.n('timp', b, 1, bass(r) + 12, 75)
    s.mel('horn', 24, THEME, 85, -12); s.mel('vln', 36, THEME[10:], 60)
    s.mel('str', 48, THEME2, 88); s.mel('horn', 48, THEME2, 75, -12); s.mel('vc', 48, THEME2, 70, -24)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .3), 3.2, .25))


def voyage():
    s = band(Score(66, 20, 2, 3), 'slow', 'cb', 'ooh', 'harp', 'horn', 'warm', 'cel', 'vc', 'timp')
    prog = [(52, m9), (48, M7), (55, add9), (50, sus), (57, m9), (48, M7), (50, sus), (59, sus), (48, add9), (50, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 6, q(r)
        s.n('cb', b, 6, bass(r), 68); s.n('slow', b, 6, c, 55); s.n('warm', b, 6, up(c[1:]), 50)
        for k in range(12): s.n('harp', b + k * .5, 1, (c + up(c))[[0, 1, 2, 3, 4, 3][k % 6]] + 12, 48 if k % 3 == 0 else 36)
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 50)
        if i >= 4: s.n('ooh', b, 6, up(c[1:3]), 45)
    s.mel('horn', 12, CALL, 58, -12); s.mel('cel', 30, CALL, 50, 12)
    s.mel('vc', 36, [(55, 3), (57, 2), (59, 1), (62, 6), (59, 3), (57, 3), (55, 3), (57, 3)], 58)
    loop_out('voyage', s, hall(add(s.render('voyage'), drone(s, 28, .02)), 3.6, .3), .1)


def deep():
    s = band(Score(54, 16, 3, 3), 'cb', 'slow', 'trem', 'bow', 'pno', 'sw', 'ooh', 'vc', 'tub'); P = Perc(s)
    prog = [(52, [0, 7, 13]), (52, [0, 7, 14]), (53, [0, 7, 11]), (52, [0, 7, 10]), (48, [0, 7, 18]), (50, [0, 6, 14]), (52, [0, 7, 15]), (51, [0, 7, 14])]
    for i, (r, iv) in enumerate(prog):
        b = i * 6; c = [r + v for v in iv]
        s.n('cb', b, 6, bass(r), 75); s.n('slow', b, 6, c[:2], 52); s.n('bow', b, 6, up(c), 50)
        s.n('trem', b, 6, c[2] + 24, 30)
        if i % 2 == 0: P.hit('lo', b, .45); s.n('sw', b, 12, c[1:], 40)
        for k in range(3): s.n('pno', b + 1 + k * .75, 2, c[k] + 24, 42 - k * 4)
        if i >= 4: s.n('ooh', b, 6, up(c[1:]), 38)
    s.mel('vc', 24, [(52, 4), (53, 2), (52, 6)], 55); s.n('tub', 36, 6, 64, 35)
    loop_out('deep', s, hall(add(add(s.render('deep'), P.buf, .3), drone(s, 28, .03)), 4, .32), .09)


def council():
    s = band(Score(84, 24, 4, 3), 'pizz', 'cl', 'bsn', 'vib', 'slow', 'pno', 'fl', 'cb')
    prog = [(57, mn), (50, mn), (55, mj), (48, mj), (53, mj), (50, mn), (52, mj), (52, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, mid(q(r))
        s.n('pizz', b, .5, bass(r) + 12, 70); s.n('pizz', b + 1, .4, c[1] + 12, 50); s.n('pizz', b + 2, .4, c[2] + 12, 50)
        s.n('slow', b, 3, c, 40)
        if i >= 8: s.n('vib', b + .5, 1, c[0] + 24, 38); s.n('vib', b + 1.5, 1, c[2] + 12, 34)
    s.mel('cl', 0, [(69, 1), (72, .5), (76, .5), (74, 1), (77, 2), (74, 1), (71, 1), (74, 1), (79, 1), (76, 2), (None, 1), (77, 1), (76, .5), (74, .5), (72, 1), (74, 2), (69, 1), (71, 1), (68, 1), (71, 1), (76, 2), (None, 1)], 58)
    s.mel('bsn', 24, [(57, 1), (None, 1), (60, 1), (62, 2), (57, 1), (55, 1), (59, 1), (62, 1), (60, 3), (53, 1), (57, 1), (60, 1), (62, 2), (65, 1), (64, 1), (62, 1), (59, 1), (56, 3)], 60)
    s.mel('fl', 48, [(81, 2), (79, 1), (77, 2), (74, 1), (74, 1), (79, 1), (77, 1), (76, 3), (72, 1), (77, 1), (81, 1), (77, 3), (76, 2), (74, 1), (71, 3)], 50)
    loop_out('council', s, hall(s.render('council'), 2.2, .2), .085)


def wonder():
    s = band(Score(76, 24, 5, 3), 'slow', 'str', 'cb', 'ooh', 'harp', 'cel', 'fl', 'horn', 'halo', 'ob')
    prog = [(55, mj), (57, mj), (52, mn), (48, mj), (55, mj), (57, mj), (48, mj), (50, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, mid(q(r))
        s.n('cb', b, 3, bass(r), 62); s.n('slow', b, 3, c + [c[0] + 14], 55); s.n('halo', b, 3, up(c), 42)
        trip(s, 'harp', b, up(c), 46, .5, (0, 2, 4, 3, 5, 4))
        if i >= 8: s.n('ooh', b, 3, up(c), 45)
        if i % 4 == 3: trip(s, 'cel', b + 1, up(c, 24), 42, 1 / 3, (0, 1, 2, 3, 4, 5), 2)
    m = [(67, 1), (74, 1), (81, 1), (81, 2), (85, 1), (83, 2), (79, 1), (79, 3), (74, 1), (79, 1), (83, 1), (85, 2), (81, 1), (79, 1), (76, 1), (79, 1), (78, 3)]
    s.mel('fl', 0, m, 60); s.mel('ob', 24, [(p - 12, d) for p, d in m], 55); s.mel('horn', 48, m[:11], 58, -12); s.mel('str', 60, m[11:], 60)
    loop_out('wonder', s, hall(s.render('wonder'), 3.4, .28), .1)


def flight():
    s = band(Score(108, 32, 6, 3), 'str', 'slow', 'cb', 'vc', 'harp', 'fl', 'horn', 'ooh', 'timp', 'cel', 'pizz'); P = Perc(s)
    prog = [(55, mj), (50, mj), (52, mn), (48, mj), (55, mj), (57, mn), (48, mj), (50, mj)]
    for i, (r, q) in enumerate(prog * 4):
        b, c = i * 3, mid(q(r))
        s.n('cb', b, 2.5, bass(r), 78)
        for k, t in enumerate((0, 2, 3, 4, 3, 2)): s.n('str', b + k * .5, .4, (c + up(c))[t] + 12, 66 if k == 0 else 50)
        s.n('slow', b, 3, c, 55); trip(s, 'harp', b, up(c), 45, .5, (0, 1, 2, 3, 4, 5))
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 65)
        if i >= 16: s.n('ooh', b, 3, up(c), 55); P.hit('lo', b, .3); P.hit('mid', b + 2, .18, .3)
    m = [(67, 1), (74, 1), (81, 1), (78, 2), (74, 1), (76, 1), (79, 1), (83, 1), (79, 3), (79, 1), (83, 1), (86, 1), (84, 2), (81, 1), (79, 1), (76, 1), (79, 1), (78, 3)]
    s.mel('fl', 0, m, 72); s.mel('horn', 24, m, 75, -12); s.mel('fl', 48, m, 75); s.mel('vc', 48, m, 70, -24); s.mel('horn', 72, m, 82, -12); s.mel('cel', 72, m, 50, 12)
    loop_out('flight', s, hall(add(s.render('flight'), P.buf, .3), 2.6, .2), .11)


def peril():
    s = band(Score(112, 32, 7, 3), 'str', 'trem', 'cb', 'vc', 'horn', 'tbn', 'timp', 'ooh', 'ch', 'slow'); P = Perc(s)
    prog = [(52, mn), (52, mn), (48, mj), (48, mj), (57, mn), (57, mn), (59, mj), (59, mj)]
    for i, (r, q) in enumerate(prog * 4):
        b, c = i * 3, mid(q(r), 48)
        for k in range(6): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 2][k]], 85 if k in (0, 3) else 62)
        s.n('cb', b, 3, bass(r), 78); s.n('trem', b, 3, up(c), 48)
        P.hit('lo', b, .6); P.hit('mid', b + 1.5, .35, -.3); P.hit('mid', b + 2, .4, .3)
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 80)
        if i % 4 == 0: s.n('tbn', b, 1.5, c[:2], 70)
        if i >= 8: s.n('ooh', b, 3, up(c), 50)
        if i >= 16:
            for k in range(3): s.n('str', b + k, .4, c[k] + 24, 60)
            P.hit('hi', b + 2.5, .3)
    s.mel('horn', 24, THEME, 80, -12); s.mel('horn', 72, [(64, 1), (71, 1), (78, 1), (78, 3), (67, 1), (74, 1), (79, 1), (79, 3), (69, 1), (76, 1), (81, 1), (81, 3), (78, 3), (75, 3)], 85, -12)
    loop_out('peril', s, hall(add(s.render('peril'), P.buf, .35), 2.4, .18), .115)


def dawn():
    s = band(Score(72, 20, 8, 3), 'str', 'slow', 'cb', 'vc', 'vln', 'ch', 'horn', 'tbn', 'harp', 'timp', 'cel', 'org')
    pre = [(57, add9), (57, add9), (59, sus), (59, sus)]
    for i, (r, q) in enumerate(pre + BPROG + BPROG):
        b = i * 3; c = q(r) if i < 4 else mid(q(r))
        s.n('cb', b, 3, bass(r), 75); s.n('slow', b, 3, c, 65 + (10 if i >= 12 else 0)); s.n('ch', b, 3, up(c[:3]), 60 + (12 if i >= 12 else 0))
        trip(s, 'harp', b, up(c[:3]), 52, 1 / 3, (0, 1, 2, 3, 4, 5, 6, 5, 4))
        if i % 4 == 0: s.n('timp', b, 1, bass(r) + 12, 75)
        if i >= 12: s.n('tbn', b, 3, c[:2], 55); s.n('org', b, 3, c, 40)
    s.mel('cel', 0, CALL, 60, 12); s.mel('horn', 12, BRIGHT, 80, -12)
    s.mel('str', 36, BRIGHT, 85); s.mel('horn', 36, BRIGHT, 75, -12); s.mel('vln', 36, BRIGHT, 60, 12)
    loop_out('dawn', s, hall(s.render('dawn'), 3.4, .26), .11)


def farewell():
    s = band(Score(60, 16, 9, 3), 'pno', 'vc', 'slow', 'cb', 'ob', 'horn')
    for i, (r, q) in enumerate(PROG + PROG2):
        b, c = i * 3, mid(q(r), 50)
        s.n('pno', b, 3, bass(r), 55); trip(s, 'pno', b, c, 42, .5, (0, 2, 3, 4, 3, 2))
        s.n('slow', b, 3, up(c), 42 if i < 8 else 55)
        if i >= 8: s.n('cb', b, 3, bass(r), 55)
    s.mel('pno', 0, THEME, 64); s.mel('vc', 24, THEME2, 72, -12); s.mel('ob', 36, THEME2[8:], 50)
    loop_out('farewell', s, hall(s.render('farewell'), 3, .26), .1)


def trailer():
    """Thirty seconds: 120 bpm, twenty bars of three."""
    s = band(Score(120, 20, 10, 3), 'str', 'slow', 'trem', 'cb', 'vc', 'vln', 'ch', 'ooh', 'horn', 'tbn', 'harp', 'timp', 'cel', 'pno', 'dr'); P = Perc(s, 1)
    for i in range(4):
        b = i * 3; r = 52 if i < 2 else 48; c = m9(r) if r == 52 else M7(r)
        s.n('cb', b, 3, bass(r), 85); s.n('slow', b, 3, c, 65); s.n('ooh', b, 3, up(c[1:]), 65); trip(s, 'harp', b, up(c[:3]), 60)
    s.mel('cel', 0, CALL, 90, 12); s.mel('horn', 6, CALL, 95, -12); P.hit('lo', 0, .8); P.hit('lo', 6, .8)
    for k in range(12): s.n('timp', 9 + k * .25, .25, 47, 50 + k * 5)
    prog = PROG + [(48, mj), (50, mj), (52, mn), (55, mj), (57, mn), (59, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = 12 + i * 3, mid(q(r), 50)
        s.n('cb', b, 3, bass(r), 100); s.n('slow', b, 3, c, 80 + i * 2); s.n('trem', b, 3, up(c), 65 + i * 2)
        for k in range(6): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 2][k]], 105 if k % 3 == 0 else 85)
        for k, v in ((0, 115), (1.5, 95), (2, 105)): s.n('timp', b + k, .4, bass(r) + 12, v)
        P.hit('lo', b, 1); P.hit('mid', b + 1.5, .6, -.3); P.hit('mid', b + 2, .7, .3)
        if i >= 8:
            s.n('ch', b, 3, up(c), 105); P.hit('hi', b + 2.5, .5); P.hit('lo', b + 1.5, .6)
            for k in (0, 1.5, 2): s.n('tbn', b + k, .45, c, 100)
            for k in range(12):
                if k % 2 == 0 or i >= 12: s.n('dr', b + k / 4, .2, 38, 75 if k % 4 == 0 else 48)
        if i in (0, 8): s.n('dr', b, 2, 49, 110)
    s.mel('horn', 12, THEME, 112, -12); s.mel('str', 12, THEME, 100)
    fin = [(76, 1), (79, 1), (84, 1), (81, 2), (78, 1), (79, 1), (83, 1), (88, 1), (86, 2), (83, 1), (84, 1), (81, 1), (84, 1), (83, 3), (76, 6)]
    s.mel('horn', 36, fin, 120, -12); s.mel('str', 36, fin, 115); s.mel('vln', 36, fin, 100); s.mel('ch', 36, fin, 105, -12)
    c = mn(52)
    s.n('str', 54, 6, up(c) + up(c, 24), 118); s.n('ch', 54, 6, up(c), 118); s.n('tbn', 54, 6, c, 118); s.n('cb', 54, 6, 40, 120); s.n('pno', 54, 6, [28, 40, 52], 127)
    s.n('dr', 54, 4, 49, 125); P.hit('lo', 54, 1.5)
    for k in range(3): s.n('cel', 55 + k, 3, [76, 83, 90][k], 100)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'voyage', 'deep', 'council', 'wonder', 'flight', 'peril', 'dawn', 'farewell']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/rendezvous-with-rama/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
