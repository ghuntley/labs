# Original score for The Dark Forest, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/the-dark-forest/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-dark-forest'))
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
VIB, MAR, HALO, BOW, CRYS, TUB = 11, 12, 94, 92, 98, 14
sus = lambda r: [r, r + 7, r + 14]
m9 = lambda r: [r, r + 7, r + 14, r + 15]
M7 = lambda r: [r, r + 7, r + 11, r + 16]
add9 = lambda r: [r, r + 7, r + 14, r + 16]
# The forest call: a rising fourth, a falling step, and silence. Everything is in D minor.
CALL = [(62, 1.5), (67, .5), (65, 2), (None, 1), (69, 1), (67, 2)]
THEME = [(62, 1.5), (67, .5), (65, 2), (69, 1), (72, 1), (74, 2), (74, 1.5), (72, .5), (70, 1), (69, 1), (67, 3), (None, 1),
         (65, 1.5), (69, .5), (70, 2), (72, 1), (74, 1), (77, 2), (76, 1.5), (74, .5), (73, 1), (76, 1), (74, 4)]
PROG = [(50, mn), (53, mj), (58, mj), (48, mj), (50, mn), (58, mj), (57, mj), (50, mn)]
THEME2 = [(69, 2), (70, 1), (72, 1), (74, 3), (72, 1), (70, 2), (69, 1), (67, 1), (69, 4), (77, 2), (76, 1), (74, 1), (72, 3), (70, 1), (69, 2), (67, 1), (64, 1), (69, 4)]
PROG2 = [(53, mj), (58, mj), (55, mn), (50, mn), (58, mj), (48, mj), (57, mn), (57, mj)]
BRIGHT = [(62, 1.5), (67, .5), (66, 2), (69, 1), (71, 1), (74, 2), (74, 1.5), (73, .5), (71, 1), (69, 1), (67, 3), (None, 1),
          (66, 1.5), (69, .5), (71, 2), (73, 1), (74, 1), (78, 2), (76, 1.5), (74, .5), (73, 1), (76, 1), (74, 4)]
BPROG = [(50, mj), (54, mn), (59, mn), (55, mj), (50, mj), (55, mj), (57, mj), (50, mj)]


def band(s, *names):
    table = {'str': (STR, 100, 50), 'slow': (SLOW, 100, 78), 'trem': (TREM, 90, 40), 'cb': (CB, 105, 70), 'vc': (VC, 105, 80), 'vln': (VLN, 100, 45),
             'ch': (CHOIR, 95, 64), 'ooh': (OOH, 90, 64), 'horn': (HORN, 105, 55), 'tbn': (TBN, 100, 75), 'harp': (HARP, 100, 35), 'timp': (TIMP, 105, 64),
             'pno': (PIANO, 105, 60), 'fl': (FLUTE, 95, 70), 'cl': (CLAR, 95, 50), 'ob': (OBOE, 90, 75), 'cel': (CELESTA, 90, 90), 'vib': (VIB, 90, 40),
             'mar': (MAR, 90, 85), 'pizz': (PIZZ, 100, 55), 'warm': (WARM, 85, 64), 'halo': (HALO, 80, 64), 'bow': (BOW, 80, 70), 'sw': (SWEEP, 75, 64),
             'crys': (CRYS, 70, 90), 'tub': (TUB, 80, 64), 'org': (ORGAN, 70, 64), 'bsn': (BSN, 95, 70), 'dr': (None, 100, 64), 'koto': (107, 95, 40), 'shaku': (77, 90, 75), 'eh': (EH, 95, 60), 'brass': (BRASS, 100, 64), 'tuba': (TUBA, 100, 64), 'tpt': (TPT, 95, 50), 'syn': (BASS, 80, 64), 'glock': (GLOCK, 70, 90)}
    for n in names: s.inst(n, *table[n])
    return s


def arp(s, name, b, c, vel=55, step=.5, pat=(0, 2, 3, 4, 3, 2, 1, 2), beats=4):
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
    s = band(Score(66, 20, 21), 'str', 'slow', 'cb', 'vc', 'vln', 'ch', 'ooh', 'horn', 'harp', 'timp', 'pno', 'koto', 'tbn'); P = Perc(s)
    for i, (r, q) in enumerate([(50, sus), (50, m9), (58, M7), (57, sus)]):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 70); s.n('slow', b, 4, c, 52); s.n('ooh', b, 4, up(c[1:]), 45); arp(s, 'harp', b, up(c[:3]), 42)
    s.mel('pno', 0, CALL, 66, 12); s.mel('horn', 8, CALL, 62, -12); P.hit('lo', 0, .5); P.hit('lo', 8, .5)
    for i, (r, q) in enumerate(PROG + PROG2):
        b, c = 16 + i * 4, mid(q(r), 50); big = i >= 8
        s.n('cb', b, 4, bass(r), 80 if big else 70); s.n('slow', b, 4, c, 68 if big else 58); s.n('ch' if big else 'ooh', b, 4, up(c), 62 if big else 50)
        arp(s, 'harp', b, up(c), 48)
        for k in range(8): s.n('vc', b + k * .5, .4, c[[0, 0, 2, 0, 1, 0, 2, 0][k]] - 12 if c[0] > 50 else c[[0, 0, 2, 0, 1, 0, 2, 0][k]], 60 if k % 4 == 0 else 44)
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 70); P.hit('lo', b, .45)
        if big: s.n('tbn', b, 4, c[:2], 50); P.hit('mid', b + 2.5, .25, .3); P.hit('mid', b + 3, .3, -.3)
    s.mel('horn', 16, THEME, 78, -12); s.mel('str', 16, THEME, 62)
    s.mel('str', 48, THEME2, 80); s.mel('vln', 48, THEME2, 62, 12); s.mel('horn', 48, THEME2, 72, -12)
    loop_out('theme', s, hall(add(add(s.render('theme'), P.buf, .3), drone(s, 26, .02)), 3.4, .26), .11)


def dusk():
    """Quiet wandering: the graveyard, the hutong, the village."""
    s = band(Score(60, 14, 22), 'slow', 'cb', 'vc', 'koto', 'shaku', 'pno', 'ooh', 'warm')
    prog = [(50, m9), (50, m9), (46, M7), (46, M7), (53, add9), (48, add9), (55, m9), (50, m9), (46, M7), (48, sus), (55, m9), (57, sus), (50, m9), (50, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, mid(q(r), 48)
        s.n('cb', b, 4, bass(r), 58); s.n('slow', b, 4, c[:3], 46); s.n('warm', b, 4, up(c[1:]), 40)
        for k, t in ((0, 0), (1, 2), (1.5, 3), (2.5, 4), (3, 2)): s.n('koto', b + k, 1.5, (c + up(c))[t] + 12, 48)
        if i >= 6: s.n('ooh', b, 4, up(c[1:3]), 38)
    s.mel('shaku', 4, [(74, 2), (72, 1), (69, 3), (None, 2), (65, 1), (67, 1), (69, 1), (72, 3), (None, 2)], 58)
    s.mel('vc', 24, [(55, 2), (57, 2), (62, 4), (58, 2), (57, 1), (55, 1), (60, 4)], 60)
    s.mel('shaku', 40, [(70, 2), (69, 1), (67, 1), (69, 4), (65, 2), (64, 1), (62, 5)], 55)
    loop_out('dusk', s, hall(add(s.render('dusk'), drone(s, 26, .02)), 3.6, .3), .095)


def deep():
    """Dread and secrecy."""
    s = band(Score(56, 14, 23), 'cb', 'slow', 'trem', 'bow', 'pno', 'sw', 'ooh', 'vc', 'tub', 'crys'); P = Perc(s)
    prog = [(50, [0, 7, 13]), (50, [0, 7, 14]), (51, [0, 7, 11]), (50, [0, 6, 13]), (46, [0, 7, 18]), (48, [0, 7, 15]), (49, [0, 7, 13])]
    for i, (r, iv) in enumerate(prog):
        b = i * 8; c = [r + v for v in iv]
        s.n('cb', b, 8, bass(r), 75); s.n('slow', b, 8, c[:2], 50); s.n('bow', b, 8, up(c), 48); s.n('trem', b, 8, c[2] + 24, 28)
        P.hit('lo', b, .45); P.hit('lo', b + .75, .25)
        if i % 2 == 0: s.n('sw', b, 12, c[1:], 40)
        s.n('pno', b + 2, 2, c[0] + 24, 44); s.n('pno', b + 3.5, 1, c[1] + 24, 38); s.n('pno', b + 4, 3, c[2] + 12, 40)
        if i >= 3: s.n('ooh', b, 8, up(c[1:]), 36)
    s.mel('vc', 24, [(50, 5), (51, 3), (50, 8)], 55); s.n('tub', 40, 6, 62, 35); s.n('crys', 12, 4, 86, 35)
    loop_out('deep', s, hall(add(add(s.render('deep'), P.buf, .3), drone(s, 26, .03)), 4, .32), .09)


def scheme():
    """Councils, deductions and hidden plans."""
    s = band(Score(92, 20, 24), 'pizz', 'cl', 'bsn', 'mar', 'slow', 'pno', 'cb', 'vc', 'eh', 'timp')
    prog = [(50, mn), (50, mn), (58, mj), (57, mj), (50, mn), (55, mn), (51, mj), (57, mj), (50, mn), (57, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, mid(q(r), 50)
        for k, (t, n) in enumerate(((0, 0), (.75, 2), (1.5, 1), (2, 0), (2.75, 2), (3.5, 3))): s.n('pizz', b + t, .4, (c + up(c))[n], 66 if k in (0, 3) else 50)
        s.n('slow', b, 4, c, 40); s.n('cb', b, 1, bass(r), 62); s.n('cb', b + 2.5, 1, bass(r), 52)
        if i >= 10:
            for k in range(8): s.n('mar', b + k * .5, .4, (c + up(c))[[0, 2, 3, 2, 4, 2, 3, 1][k]] + 12, 36)
        if i % 4 == 0: s.n('timp', b, 1, bass(r) + 12, 55)
    s.mel('cl', 0, [(62, 1.5), (67, .5), (65, 2), (None, 2), (69, 1), (67, 1), (65, 3), (62, 1), (64, 4), (None, 4), (67, 1.5), (70, .5), (74, 2), (75, 2), (70, 2), (73, 4)], 58)
    s.mel('bsn', 40, [(50, 1), (None, .5), (53, .5), (57, 2), (55, 1), (53, 1), (52, 2), (58, 3), (57, 1), (57, 4)], 60)
    s.mel('eh', 56, [(69, 2), (74, 2), (74, 1), (70, 1), (67, 2), (70, 3), (67, 1), (69, 4), (65, 4), (64, 4)], 55)
    loop_out('scheme', s, hall(s.render('scheme'), 2.4, .2), .09)


def eden():
    """The hidden valley and the people loved there."""
    s = band(Score(72, 16, 25), 'slow', 'str', 'cb', 'vc', 'harp', 'fl', 'ob', 'pno', 'cl', 'cel', 'vln')
    prog = [(53, mj), (48, mj), (50, mn), (46, mj), (53, mj), (57, mn), (46, mj), (48, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, mid(q(r), 50)
        s.n('cb', b, 4, bass(r), 55); s.n('slow', b, 4, c + [c[0] + 12], 48 if i < 8 else 58)
        arp(s, 'pno', b, c, 42, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        if i >= 8: arp(s, 'harp', b, up(c), 38, 1, (0, 2, 4, 3))
    m = [(69, 1.5), (74, .5), (72, 2), (72, 1), (76, 1), (79, 2), (77, 1.5), (76, .5), (74, 2), (74, 3), (None, 1), (72, 1.5), (77, .5), (77, 2), (76, 1), (72, 1), (69, 2), (70, 1), (74, 1), (77, 2), (76, 4)]
    s.mel('fl', 0, m, 60); s.mel('vc', 32, m[:10], 66, -12); s.mel('ob', 48, m[10:], 58); s.mel('str', 48, m[10:], 50)
    loop_out('eden', s, hall(s.render('eden'), 3, .26), .095)


def wonder():
    """The age of confidence and the worlds beyond."""
    s = band(Score(80, 16, 26), 'slow', 'str', 'cb', 'ooh', 'harp', 'cel', 'fl', 'horn', 'halo', 'warm', 'vib')
    prog = [(50, mj), (52, mj), (47, mn), (55, mj), (50, mj), (52, mj), (55, mj), (57, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, mid(q(r), 50)
        s.n('cb', b, 4, bass(r), 62); s.n('slow', b, 4, c + [c[0] + 14], 55); s.n('halo', b, 4, up(c), 42)
        arp(s, 'harp', b, up(c), 46, .5, (0, 2, 4, 3, 5, 4, 3, 1))
        if i >= 8: s.n('ooh', b, 4, up(c), 48); arp(s, 'vib', b, up(c, 24), 34, 1, (0, 1, 2, 1))
    m = [(74, 1.5), (81, .5), (80, 2), (80, 2), (83, 2), (83, 1.5), (81, .5), (78, 2), (79, 4), (78, 1), (81, 1), (86, 2), (85, 2), (83, 2), (83, 1), (81, 1), (79, 2), (81, 4)]
    s.mel('fl', 0, m, 60); s.mel('horn', 32, m, 66, -12); s.mel('str', 48, m[8:], 60)
    loop_out('wonder', s, hall(s.render('wonder'), 3.4, .28), .1)


def fleet():
    """Two thousand suns: the proud march of the combined fleet."""
    s = band(Score(100, 24, 27), 'str', 'slow', 'cb', 'vc', 'horn', 'tpt', 'tbn', 'timp', 'ch', 'tuba', 'dr', 'brass'); P = Perc(s)
    prog = [(50, mj), (48, mj), (46, mj), (48, mj), (50, mj), (55, mj), (46, mj), (57, mj)]
    for i, (r, q) in enumerate(prog * 3):
        b, c = i * 4, mid(q(r), 50)
        s.n('cb', b, 4, bass(r), 80); s.n('slow', b, 4, c, 62)
        for k in range(8): s.n('vc', b + k * .5, .35, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 78 if k % 4 == 0 else 58)
        for t, v in ((0, 80), (1.5, 55), (2, 70), (3, 55), (3.5, 50), (3.75, 55)): s.n('dr', b + t, .2, 38, v)
        P.hit('lo', b, .5); P.hit('mid', b + 2, .3, .3)
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 80)
        if i >= 8: s.n('tbn', b, 4, c[:2], 55)
        if i >= 16: s.n('ch', b, 4, up(c), 65); s.n('tuba', b, 4, bass(r), 65)
    m = [(62, 1.5), (69, .5), (69, 2), (67, 1), (72, 1), (76, 2), (74, 1.5), (72, .5), (70, 1), (74, 1), (72, 3), (None, 1), (74, 1.5), (78, .5), (81, 2), (79, 1), (78, 1), (74, 2), (77, 2), (74, 2), (76, 4)]
    s.mel('horn', 0, m, 82, -12); s.mel('tpt', 32, m, 72, -12); s.mel('str', 32, m, 70)
    s.mel('horn', 64, m, 88, -12); s.mel('tpt', 64, m, 78); s.mel('str', 64, m, 80)
    loop_out('fleet', s, hall(add(s.render('fleet'), P.buf, .3), 2.8, .22), .11)


def battle():
    """Doomsday."""
    s = band(Score(132, 32, 28), 'str', 'trem', 'cb', 'vc', 'horn', 'tbn', 'timp', 'ch', 'slow', 'tuba', 'dr', 'syn'); P = Perc(s)
    prog = [(50, mn), (50, mn), (46, mj), (46, mj), (55, mn), (55, mn), (57, mj), (57, mj), (50, mn), (50, mn), (51, mj), (51, mj), (46, mj), (48, mj), (57, mj), (57, mj)]
    for i, (r, q) in enumerate(prog * 2):
        b, c = i * 4, mid(q(r), 48)
        for k in range(16): s.n('vc', b + k * .25, .2, c[[0, 0, 2, 0, 0, 1, 0, 2][k % 8]], 92 if k % 3 == 0 else 66)
        s.n('cb', b, 4, bass(r), 82); s.n('trem', b, 4, up(c), 55); s.n('syn', b, 1.4, bass(r), 60); s.n('syn', b + 1.5, 1.4, bass(r), 55)
        for t, g in ((0, .8), (1.5, .6), (3, .6)): P.hit('lo', b + t, g)
        for t in (.75, 2, 2.5, 3.5, 3.75): P.hit('mid', b + t, .4, .3 if t > 2 else -.3)
        s.n('dr', b + 1, .2, 38, 80); s.n('dr', b + 3, .2, 38, 85)
        if i % 2 == 0:
            for t in (0, .75, 1.5): s.n('tbn', b + t, .5, c, 88)
            s.n('timp', b, 1, bass(r) + 12, 90)
        if i % 8 == 0: s.n('dr', b, 2, 49, 90)
        if i >= 8: s.n('ch', b, 4, up(c), 70); s.n('tuba', b, 4, bass(r), 70)
        if i >= 16:
            for k in range(8): s.n('str', b + k * .5, .3, c[[0, 2, 1, 2][k % 4]] + 24, 64)
            P.hit('hi', b + 2.25, .3); P.hit('anvil', b + 3.5, .3)
    s.mel('horn', 32, [(62, 3), (67, 1), (65, 4), (67, 3), (70, 1), (75, 4), (74, 4), (76, 4), (73, 8)], 92, -12)
    s.mel('horn', 64, [(74, 3), (79, 1), (77, 4), (77, 3), (74, 1), (70, 4), (70, 3), (74, 1), (79, 4), (76, 6), (73, 2)], 98, -12)
    s.mel('ch', 96, [(74, 8), (75, 8), (77, 4), (79, 4), (81, 8)], 90)
    s.mel('horn', 96, [(62, 3), (67, 1), (65, 4), (63, 3), (70, 1), (67, 4), (65, 4), (67, 4), (69, 8)], 98)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .35), 2.2, .16), .12)


def peril():
    """Flight and pursuit."""
    s = band(Score(112, 24, 29), 'str', 'trem', 'cb', 'vc', 'horn', 'tbn', 'timp', 'ooh', 'pizz', 'syn'); P = Perc(s)
    prog = [(55, mn), (55, mn), (51, mj), (51, mj), (48, mn), (48, mn), (50, mj), (50, mj)]
    for i, (r, q) in enumerate(prog * 3):
        b, c = i * 4, mid(q(r), 48)
        for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 0][k]], 85 if k in (0, 3, 6) else 60)
        s.n('cb', b, 4, bass(r), 78); s.n('trem', b, 4, up(c), 46)
        P.hit('lo', b, .6); P.hit('mid', b + 1.5, .35, -.3); P.hit('lo', b + 2.5, .4); P.hit('mid', b + 3, .4, .3)
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 80); s.n('tbn', b, 1.5, c[:2], 68)
        if i >= 8: s.n('ooh', b, 4, up(c), 50)
        if i >= 16:
            for k in range(8): s.n('str', b + k * .5, .3, c[k % 3] + 24, 58)
            P.hit('hi', b + 3.5, .3)
    s.mel('horn', 32, [(67, 3), (72, 1), (70, 4), (70, 3), (75, 1), (74, 4), (72, 3), (75, 1), (79, 4), (78, 8)], 82, -12)
    s.mel('horn', 64, [(74, 6), (72, 2), (70, 8), (72, 6), (75, 2), (74, 8)], 86, -12)
    loop_out('peril', s, hall(add(s.render('peril'), P.buf, .35), 2.4, .18), .115)


def dawn():
    s = band(Score(68, 16, 30), 'str', 'slow', 'cb', 'vc', 'vln', 'ch', 'horn', 'tbn', 'harp', 'timp', 'cel', 'org')
    for i, (r, q) in enumerate(BPROG * 2):
        b, c = i * 4, mid(q(r), 50); big = i >= 8
        s.n('cb', b, 4, bass(r), 75); s.n('slow', b, 4, c, 72 if big else 60); s.n('ch', b, 4, up(c), 70 if big else 55)
        arp(s, 'harp', b, up(c), 50, 1 / 3, (0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1))
        if i % 4 == 0: s.n('timp', b, 1, bass(r) + 12, 75)
        if big: s.n('tbn', b, 4, c[:2], 55); s.n('org', b, 4, c, 38)
    s.mel('horn', 0, BRIGHT, 78, -12); s.mel('str', 32, BRIGHT, 85); s.mel('horn', 32, BRIGHT, 75, -12); s.mel('vln', 32, BRIGHT, 60, 12)
    loop_out('dawn', s, hall(s.render('dawn'), 3.4, .26), .11)


def farewell():
    s = band(Score(60, 16, 31), 'pno', 'vc', 'slow', 'cb', 'ob', 'shaku')
    for i, (r, q) in enumerate(PROG + BPROG):
        b, c = i * 4, mid(q(r), 50)
        s.n('pno', b, 4, bass(r), 55); arp(s, 'pno', b, c, 40, .5, (0, 2, 3, 4, 3, 2, 3, 2))
        s.n('slow', b, 4, up(c), 42 if i < 8 else 55)
        if i >= 8: s.n('cb', b, 4, bass(r), 55)
    s.mel('pno', 0, THEME, 64); s.mel('vc', 32, BRIGHT, 72, -12); s.mel('ob', 48, BRIGHT[11:], 50)
    loop_out('farewell', s, hall(s.render('farewell'), 3, .26), .1)


def trailer():
    """Thirty seconds at 120 bpm: dread (0-6 s), the fleet (6-12), doomsday (12-24), a held breath, the last blow (26)."""
    s = band(Score(120, 15, 32), 'str', 'slow', 'trem', 'cb', 'vc', 'vln', 'ch', 'ooh', 'horn', 'tbn', 'timp', 'pno', 'dr', 'tuba', 'syn', 'tpt'); P = Perc(s, 1)
    for i, (r, q) in enumerate([(50, m9), (50, m9), (46, M7)]):
        b, c = i * 4, q(r); s.n('cb', b, 4, bass(r), 90); s.n('slow', b, 4, c, 70); s.n('ooh', b, 4, up(c[1:]), 70); P.hit('lo', b, .9); P.hit('lo', b + .75, .5)
    s.mel('pno', 0, CALL, 100, 12); s.mel('horn', 4, CALL, 100, -12)
    for k in range(16): s.n('timp', 8 + k * .25, .25, 45, 50 + k * 4)
    for i, (r, q) in enumerate([(50, mj), (46, mj), (48, mj)]):
        b, c = 12 + i * 4, mid(q(r), 50)
        s.n('cb', b, 4, bass(r), 100); s.n('slow', b, 4, c, 85); s.n('ch', b, 4, up(c), 95); s.n('tbn', b, 4, c[:2], 85)
        for k in range(8): s.n('vc', b + k * .5, .35, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100)
        for t in (0, 1.5, 2, 3): P.hit('lo', b + t, .8); s.n('timp', b + t, .4, bass(r) + 12, 105)
    s.n('dr', 12, 2, 49, 110)
    m = [(62, 3), (69, 1), (70, 2), (74, 2), (72, 2), (76, 2)]
    s.mel('horn', 12, m, 115); s.mel('str', 12, m, 105, 12); s.mel('tpt', 12, m, 95)
    for i, (r, q) in enumerate([(50, mn), (51, mj), (46, mj), (55, mn), (46, mj), (57, mj)]):
        b, c = 24 + i * 4, mid(q(r), 48)
        s.n('cb', b, 4, bass(r), 110); s.n('tuba', b, 4, bass(r), 100); s.n('trem', b, 4, up(c), 85); s.n('ch', b, 4, up(c), 110); s.n('syn', b, 3.5, bass(r), 80)
        for k in range(16): s.n('vc', b + k * .25, .2, c[[0, 0, 2, 0, 0, 1, 0, 2][k % 8]], 115 if k % 3 == 0 else 95)
        for t in (0, .75, 1.5, 2, 2.75, 3.5): s.n('tbn', b + t, .4, c, 108); P.hit('lo', b + t, .9); s.n('timp', b + t, .3, bass(r) + 12, 110)
        for k in range(16): s.n('dr', b + k / 4, .2, 38, 95 if k % 4 == 0 else 60)
        P.hit('mid', b + 1, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('anvil', b + 2, .5)
        if i % 2 == 0: s.n('dr', b, 2, 49, 115)
    fin = [(74, 3), (79, 1), (79, 2), (75, 2), (77, 3), (74, 1), (74, 2), (79, 2), (82, 4), (81, 4)]
    s.mel('horn', 24, fin, 122, -12); s.mel('str', 24, fin, 118); s.mel('vln', 24, fin, 105); s.mel('tpt', 24, fin, 105, -12)
    s.mel('pno', 48, [(74, 1.5), (79, .5), (77, 2)], 90)
    c = mn(50)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('tuba', 52, 7, 38, 120); s.n('cb', 52, 7, 38, 120); s.n('pno', 52, 7, [26, 38, 50], 127)
    s.n('dr', 52, 4, 49, 127); P.hit('lo', 52, 1.6); P.hit('lo', 24, 1.4)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'dusk', 'deep', 'scheme', 'eden', 'wonder', 'fleet', 'battle', 'peril', 'dawn', 'farewell']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/the-dark-forest/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
