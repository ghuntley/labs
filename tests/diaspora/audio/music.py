# Original score for Diaspora, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/diaspora/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/diaspora'))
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


K2 = {'ep': (4, 95, 60), 'newage': (88, 90, 64), 'poly': (90, 80, 50), 'bowed': (92, 90, 70), 'metal': (93, 80, 64), 'sbass': (38, 95, 64), 'saw': (81, 70, 70), 'sq': (80, 70, 50),
      'kal': (108, 100, 45), 'pan': (75, 90, 70), 'atmo': (99, 85, 64), 'space': (91, 90, 64), 'sbrass': (62, 85, 60), 'sstr': (50, 90, 64), 'rain': (96, 80, 80), 'strack': (97, 85, 64), 'bright': (100, 80, 40), 'goblin': (101, 80, 64), 'echo': (102, 80, 64), 'scifi': (103, 80, 64)}
def band(s, names):
    for n in dict.fromkeys(x for x in names if x):
        if n in K2: s.inst(n, *K2[n])
        else: ens(s, n)
    return s

MODES = {'aeol': [0, 2, 3, 5, 7, 8, 10], 'dor': [0, 2, 3, 5, 7, 9, 10], 'ion': [0, 2, 4, 5, 7, 9, 11], 'lyd': [0, 2, 4, 6, 7, 9, 11], 'mix': [0, 2, 4, 5, 7, 9, 10], 'phr': [0, 1, 3, 5, 7, 8, 10], 'harm': [0, 2, 3, 5, 7, 8, 11]}
def deg(root, mode, d):
    m = MODES[mode]; return root + m[d % 7] + 12 * (d // 7)
def chord(root, mode, d, ext=False):
    c = [deg(root, mode, d + k) for k in (0, 2, 4)]
    if ext: c.append(deg(root, mode, d + 8))
    return c

# Yatima's theme: a rising fifth, a question left open. Scale degrees and beats.
THEME = [(0, 1), (4, 2), (5, 1), (4, 1.5), (2, .5), (1, 2), (0, 1), (4, 2), (7, 1), (6, 3), (4, 1), (5, 1.5), (4, .5), (2, 2), (3, 1), (2, 1), (1, 2), (2, 1), (4, 1), (8, 2), (7, 4)]
TPROG = [0, 5, 3, 4, 5, 3, 2, 0]

# name: bpm, root, mode, progression, pad, arp (inst, step), lead, bass, drums, colour, bars
CUES = {
 'theme':    (72, D, 'dor', TPROG, 'slow', ('harp', .5), 'horn', 'cb', 0, 'ooh', 16),
 'pursuit':  (84, D, 'dor', TPROG, 'sstr', ('ep', .5), 'fl', 'sbass', 1, 'space', 16),
 'genesis':  (64, E, 'lyd', [0, 1, 0, 1, 4, 5, 1, 0], 'newage', ('cel', .5), 'vib', 'pad', 0, 'halo', 12),
 'forum':    (92, G - 12, 'mix', [0, 6, 3, 0, 5, 3, 6, 4], 'slow', ('pizz', .5), 'cl', 'cb', 1, 'harp', 16),
 'cosmos':   (60, C, 'lyd', [0, 1, 5, 4, 0, 2], 'str', ('harp', .5), 'horn', 'cb', 0, 'ch', 12),
 'mines':    (76, A - 12, 'dor', [0, 3, 0, 6, 2, 3, 4, 0], 'bowed', ('cry', .5), 'vib', 'sbass', 0, 'metal', 12),
 'art':      (66, F - 12, 'harm', [0, 5, 3, 4, 0, 3, 5, 4], 'str', ('pno', .5), 'vln', 'cb', 0, 'ch', 12),
 'jungle':   (88, E, 'dor', [0, 3, 0, 6], 'pad', ('mar', .5), 'pan', 'vc', 1, 'kal', 16),
 'atlanta':  (96, G - 12, 'ion', [0, 4, 5, 3, 0, 2, 3, 4], 'slow', ('gtr', .5), 'fl', 'vc', 1, 'mar', 16),
 'night':    (60, Eb, 'ion', [0, 5, 3, 4, 0, 2, 3, 0], 'pad', ('pno', 1), 'cl', 'cb', 0, 'ooh', 12),
 'void':     (52, C, 'aeol', [0, 0, 5, 5, 3, 0], 'bowed', None, 'pno', 'cb', 0, 'echo', 8),
 'dread':    (60, C, 'phr', [0, 1, 0, 1, 5, 1, 0, 6], 'trem', ('pno', 1), 'vc', 'cb', 2, 'goblin', 12),
 'silence':  (50, A - 12, 'aeol', [0, 5, 3, 4], 'bowed', None, None, 'cb', 0, 'echo', 8),
 'storm':    (120, D, 'harm', [0, 5, 3, 4, 0, 1, 3, 4], 'trem', ('str', .5), 'tbn', 'cb', 3, 'ch', 16),
 'grief':    (58, A - 12, 'aeol', TPROG, 'slow', ('pno', 1), 'vc', 'cb', 0, 'ooh', 12),
 'forge':    (112, E - 12, 'dor', [0, 6, 3, 4, 0, 2, 6, 4], 'poly', ('sq', .25), 'sbrass', 'sbass', 3, 'metal', 16),
 'crystals': (70, Fs - 12, 'lyd', [0, 1, 4, 5, 0, 1, 2, 4], 'halo', ('glock', .5), 'cel', 'pad', 0, 'cry', 12),
 'voyage':   (80, F - 12, 'ion', TPROG, 'slow', ('harp', .5), 'horn', 'cb', 1, 'space', 16),
 'launch':   (108, D, 'ion', TPROG, 'str', ('harp', .25), 'horn', 'cb', 3, 'ch', 16),
 'orpheus':  (68, Bb - 12, 'lyd', [0, 1, 5, 4, 2, 1, 0, 4], 'atmo', ('vib', .5), 'fl', 'pad', 0, 'ooh', 12),
 'heart':    (72, C, 'aeol', [0, 5, 2, 6], 'strack', ('kal', .5), 'eng', 'sbass', 2, 'ooh', 12),
 'secret':   (74, E, 'dor', [0, 2, 3, 1, 0, 6, 3, 4], 'bowed', ('kal', .5), 'vib', 'sbass', 1, 'rain', 12),
 'mystery':  (70, G - 12, 'aeol', [0, 5, 0, 6, 3, 5, 1, 4], 'sw', ('pizz', .75), 'cl', 'cb', 0, 'cry', 12),
 'swift':    (104, E - 12, 'phr', [0, 1, 0, 6, 0, 1, 3, 1], 'sstr', ('saw', .5), 'ob', 'sbass', 3, 'bowed', 16),
 'exhibit':  (100, C, 'mix', [0, 3, 6, 3, 0, 4, 3, 0], 'slow', ('pizz', .5), 'bsn', 'cb', 1, 'glock', 16),
 'macro':    (88, C, 'harm', [0, 5, 1, 4, 0, 3, 5, 4], 'strack', ('poly', .5), 'horn', 'sbass', 2, 'ch', 16),
 'ascent':   (116, D, 'dor', TPROG, 'str', ('sq', .25), 'horn', 'sbass', 3, 'ch', 16),
 'finale':   (70, D, 'ion', TPROG, 'slow', ('pno', .5), 'str', 'cb', 0, 'ch', 16),
}


def melody(R, root, mode, prog, bars, start=0):
    """A wandering line that lands on chord tones."""
    out, d = [], prog[0] + 4
    for i in range(bars):
        c = prog[i % len(prog)]; b = 0
        if i % 4 == 3: out.append((deg(root, mode, c + R.choice([0, 2, 4])), 3)); out.append((None, 1)); continue
        while b < 4:
            dur = min(4 - b, R.choice([1, 1, 1.5, 2, .5, 2]))
            if b == 0: d = min((c + k + o for k in (0, 2, 4) for o in (0, 7)), key=lambda x: abs(x - d))
            else: d = max(0, min(11, d + R.choice([-2, -1, -1, 1, 1, 2])))
            out.append((deg(root, mode, d), dur)); b += dur
    return out


def cue(name):
    bpm, root, mode, prog, pad, ar, lead, bass, drums, colour, bars = CUES[name]
    seed = sum(map(ord, name)); s = band(Score(bpm, bars, seed), [pad, ar and ar[0], lead, bass, colour, 'timp' if drums == 3 else None])
    R = s.R; P = Perc(s) if drums else None
    pat = R.choice([(0, 1, 2, 3, 4, 3, 2, 1), (0, 2, 3, 4, 5, 4, 3, 2), (0, 2, 1, 3, 2, 4, 3, 5), (0, 3, 2, 4, 1, 3, 2, 5)])
    themed = prog is TPROG
    for i in range(bars):
        d = prog[i % len(prog)]; b = i * 4; c = chord(root, mode, d, not themed and drums < 3)
        while c[0] > root + 7: c = [p - 12 for p in c]
        late = i >= bars // 2; r0 = c[0] - 12 if c[0] >= 45 else c[0]
        s.n(pad, b, 4, up(c[:3]) if pad not in ('trem',) else c[:3], 55 + (12 if late else 0))
        if drums >= 2 and bass == 'sbass' or (drums == 3):
            for k in range(8): s.n(bass, b + k * .5, .4, r0 + (12 if k % 4 == 3 else 0), 78 if k % 2 == 0 else 60)
        else: s.n(bass, b, 4, r0, 68)
        if ar:
            inst, st = ar
            if drums == 3 and inst == 'str':
                for k in range(8): s.n(inst, b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]] + 12, 80 if k % 2 == 0 else 60)
            else:
                for k in range(int(4 / st)):
                    if st >= .75 and k * st >= 4: break
                    j = pat[k % len(pat)]; s.n(inst, b + k * st, max(st * 1.6, .5), c[j % 3] + 12 * (1 + j // 3), (48 if st < .5 else 56) + (8 if k == 0 else 0))
        if late or i % 2 == 0 or not ar: s.n(colour, b, 4, [c[1] + 12, c[2] + 12], 48 + (10 if late else 0))
        if drums == 1:
            P.hit('lo', b, .5); P.hit('mid', b + 2.5, .3, .3)
            if late: P.hit('hi', b + 1.5, .25, -.3); P.hit('hi', b + 3.5, .25, .3)
        elif drums == 2: P.hit('lo', b, .8); P.hit('lo', b + .4, .45); P.hit('lo', b + 2, .6); P.hit('lo', b + 2.4, .35)
        elif drums == 3:
            for k in (0, 1.5, 2, 3): P.hit('lo', b + k, .8)
            for k in (1, 3): P.hit('mid', b + k, .6)
            for k in range(8): P.hit('hi', b + k * .5 + .25, .2, .4 if k % 2 else -.4)
            if i % 2 == 0: s.n('timp', b, 1, r0 + 12, 80)
    if lead:
        lo = lead in ('vc', 'tbn', 'bsn', 'horn'); base = root + (0 if lo else 12) + (12 if root < 48 else 0)
        if themed:
            th = [(deg(base, mode, d), t) for d, t in THEME]
            s.mel(lead, 0 if bars <= 12 else 0, th[:10] if bars <= 12 else th, 72)
            if bars > 12: s.mel(lead, 32, th, 82, 12 if lead in ('str', 'horn') and name in ('launch', 'ascent') else 0)
        elif name == 'void':
            for i in range(0, bars, 2): s.n(lead, i * 4 + 1, 3, deg(base + 12, mode, R.choice([0, 2, 4, 6])), 50)
        else:
            s.mel(lead, 8, melody(R, base, mode, prog[2 % len(prog):] + prog[:2 % len(prog)], bars - 4), 66)
    mix = s.render(name)
    if P: mix = add(mix, P.buf, .3 if drums > 1 else .22)
    loop_out(name, s, hall(mix, 3.2, .28), .07 if name in ('silence', 'void') else .12 if drums == 3 else .105, 56)


def trailer():
    """Thirty seconds at 120 bpm: wonder, flight, dread, ascent."""
    s = band(Score(120, 15, 99), ['str', 'slow', 'trem', 'cb', 'ch', 'horn', 'tbn', 'harp', 'timp', 'cel', 'sq', 'sbass', 'dr']); P = Perc(s, 1)
    root = D
    for i in range(13):
        dark = 6 <= i < 9; mode = 'harm' if dark else 'dor' if i < 9 else 'ion'
        d = [0, 5, 0, 5, 3, 4, 0, 5, 4, 0, 5, 3, 4][i]; c = chord(root, mode, d); c = [p - 12 if c[0] > 57 else p for p in c]; b = i * 4; r0 = c[0] - 12
        s.n('slow', b, 4, up(c), 70 + i * 3); s.n('cb', b, 4, r0, 95)
        if i < 2:
            for k in range(8): s.n('cel', b + k * .5, 1, c[k % 3] + 24 + 12 * (k // 3 % 2), 70)
        else:
            for k in range(16): s.n('sq', b + k * .25, .3, c[k % 3] + 12 + 12 * (k // 3 % 2), 60)
            for k in range(8): s.n('sbass', b + k * .5, .4, r0, 95); s.n('str', b + k * .5, .3, c[k % 3] + 12, 95)
            s.n('ch', b, 4, up(c), 100)
            for k in (0, 1, 1.5, 2, 3, 3.5): P.hit('lo', b + k, .9)
            for k in (1, 3): P.hit('mid', b + k, .8); s.n('dr', b + k, .2, 38, 90)
            s.n('timp', b, 1, r0 + 12, 110)
            if dark or i >= 9: s.n('tbn', b, 3, c, 105)
            if dark: s.n('trem', b, 4, up(c, 24), 85)
        if i in (2, 6, 9): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.3)
    th = lambda base, mode: [(deg(base, mode, d), t) for d, t in THEME]
    s.mel('cel', 0, th(74, 'dor')[:6], 90)
    s.mel('horn', 8, th(62, 'dor')[:10], 112); s.mel('str', 8, th(74, 'dor')[:10], 105)
    s.mel('horn', 24, [(62, 2), (63, 2), (65, 3), (63, 1), (61, 4)], 115)
    s.mel('horn', 36, th(62, 'ion')[:10], 118); s.mel('str', 36, th(74, 'ion')[:10], 118); s.mel('ch', 36, th(62, 'ion')[:10], 105)
    c = mj(D)
    for inst, ps in (('str', up(c) + up(c, 24)), ('ch', up(c)), ('horn', c), ('tbn', c), ('cb', [38])): s.n(inst, 52, 7, ps, 118)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.5)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 38, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    for n in sys.argv[3:] or list(CUES):
        trailer() if n == 'trailer' else cue(n)
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/diaspora/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
