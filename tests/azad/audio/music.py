# Original score for Azad, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/azad/audio/music.py <soundfont.sf2> <work dir> [names...]
# Rendering helpers follow tests/wrinkle-in-time/audio/music.py.
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/azad'))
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

EXTRA = {'koto': (107, 100, 40), 'kal': (108, 100, 85), 'dulc': (15, 90, 80), 'sitar': (104, 80, 50), 'shan': (111, 75, 70), 'pan': (75, 95, 70), 'shak': (77, 95, 60),
         'bowed': (92, 85, 64), 'newage': (88, 80, 64), 'brass': (61, 100, 64), 'tpt': (56, 95, 60), 'tuba': (58, 100, 64), 'organ': (19, 80, 64), 'synth': (50, 85, 64), 'bass': (38, 90, 64), 'steel': (114, 80, 80), 'wood': (115, 80, 80)}
_ens = ens
def ens(s, *names):
    for n in names:
        if n in EXTRA: s.inst(n, *EXTRA[n])
        else: _ens(s, n)
    return s


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4, hold=1.8):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        if k is None: continue
        s.n(inst, beat + i * step, max(step * hold, .2), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def out(name, s, P=None, g=.35, level=.12, wet=.2):
    a = s.render(name)
    if P: a = add(a, P.buf, g)
    loop_out(name, s, hall(a, 2.8, wet), level, 64)


# The theme of Azad, in D with a raised fourth and a flat second: stately, a little foreign.
THEME = [(62, 2), (69, 1.5), (68, .5), (69, 2), (72, 1), (70, 1), (69, 3), (65, 1), (64, 4),
         (62, 2), (69, 1.5), (70, .5), (74, 2), (73, 1), (70, 1), (69, 2), (67, 1), (65, 1), (63, 2), (62, 2)]
THEME_B = [(74, 2), (77, 1.5), (76, .5), (74, 2), (70, 2), (72, 2), (76, 1), (79, 1), (77, 3), (76, 1),
           (74, 2), (75, 1.5), (74, .5), (72, 2), (70, 2), (69, 2), (73, 2), (74, 4)]
CH = [(50, mn), (50, mn), (46, mj), (45, mj), (50, mn), (43, mn), (41, mj), (39, mj)]
CH2 = [(46, mj), (43, mn), (48, mj), (41, mj), (39, mj), (48, mn), (45, mj), (50, mn)]
MOTIF = [(62, 1.5), (69, 1), (68, .5), (69, 3)]
bass = lambda r: r - 12 if r >= 45 else r


def theme():
    s = ens(Score(72, 16, 1), 'str', 'slow', 'cb', 'horn', 'ch', 'harp', 'koto', 'timp', 'eng', 'vc', 'dr', 'tbn'); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 80); s.n('slow', b, 4, up(c), 62 if i < 8 else 80)
        arp(s, 'harp', b, up(c), 52, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        if i % 2 == 0: s.n('timp', b, 1, bass(r) + 12, 80); P.hit('lo', b, .6)
        if i >= 8:
            s.n('ch', b, 4, up(c), 72); s.n('tbn', b, 4, c[:2], 60); s.n('vc', b, 2, c[0], 80); s.n('vc', b + 2, 2, c[2], 75)
            for k in (0, 1.5, 2.5, 3): P.hit('mid' if k else 'lo', b + k, .45)
        else: arp(s, 'koto', b + 2, up(c, 12), 50, .5, (0, None, 2, 1), 2)
    s.mel('eng', 0, THEME[:11], 85); s.mel('horn', 16, THEME[11:], 90, -12); s.mel('eng', 16, THEME[11:], 70)
    s.mel('str', 32, THEME_B, 95); s.mel('horn', 32, THEME_B, 95, -12)
    s.n('dr', 32, 2, 49, 80); P.hit('lo', 32, 1)
    out('theme', s)


def voyage():  # aboard the Limiting Factor
    s = ens(Score(64, 16, 2), 'pad', 'halo', 'kal', 'vib', 'slow', 'fl', 'cb', 'cry', 'newage')
    prog = [(50, [0, 7, 14, 16]), (46, [0, 7, 11, 14]), (48, [0, 7, 14, 16]), (45, [0, 7, 10, 14])]
    for i in range(8):
        r, iv = prog[i % 4]; c = [r + k for k in iv]; b = i * 8
        s.n('pad', b, 8, up(c), 70); s.n('cb', b, 8, bass(r), 60); s.n('halo', b, 8, up(c[1:3], 12), 50)
        arp(s, 'kal', b, up(c), 50, .75, (0, 2, 1, 3, None, 4, 2, None, 3, 5), 7.5)
        if i >= 4: s.n('slow', b, 8, up(c), 55); arp(s, 'vib', b + 1, up(c, 12), 40, 1.5, (3, 1, 4, 2), 6)
        s.n('cry', b + 6, 2, c[3] + 24, 40)
    s.mel('fl', 32, MOTIF, 65, 12); s.mel('fl', 40, [(70, 2), (69, 1), (65, 1), (67, 3)], 62, 12)
    s.mel('fl', 48, [(72, 2), (74, 1), (76, 1), (79, 3)], 62); s.mel('fl', 56, [(76, 2), (74, 1), (72, 1), (69, 3)], 60)
    out('voyage', s, level=.10, wet=.3)


def court():  # the Great Palace
    s = ens(Score(96, 16, 3, 3), 'pizz', 'harp', 'str', 'ob', 'cl', 'vc', 'horn', 'glock', 'dr', 'koto')
    prog = [(45, mn), (41, mj), (43, mj), (40, mj), (45, mn), (38, mn), (40, mj), (40, mj)]
    for i in range(16):
        r, q = prog[i % 8]; c = q(r + 12); b = i * 3
        s.n('vc', b, 1, r, 80); s.n('pizz', b + 1, .5, c, 70); s.n('pizz', b + 2, .5, c, 62)
        arp(s, 'harp', b, c, 50, .5, (0, 1, 2, 3, 2, 1), 3)
        s.n('dr', b, .5, 60, 50); s.n('dr', b + 1.5, .5, 61, 40); s.n('dr', b + 2, .5, 54, 40)
        if i >= 8: s.n('str', b, 3, up(c), 60); s.n('horn', b, 2, c[0], 60)
    m = [(76, 2), (77, 1), (81, 2), (77, 1), (79, 1.5), (77, .5), (74, 1), (76, 3), (81, 2), (84, 1), (86, 1.5), (84, .5), (81, 1), (80, 2), (83, 1), (80, 3)]
    s.mel('ob', 0, m, 80, -12); s.mel('cl', 24, m, 78, -12); s.mel('glock', 24, [(88, 3), (89, 3), (91, 3), (88, 3)], 45)
    out('court', s, level=.11)


def lesser():  # the small games
    s = ens(Score(100, 20, 4, 5), 'mar', 'pizz', 'cl', 'bsn', 'koto', 'slow', 'dr', 'vib', 'cb')
    prog = [(40, mn), (40, mn), (41, mj), (40, mn), (45, mn), (43, mj), (41, mj), (40, mj), (45, mn), (47, mj)]
    for i in range(20):
        r, q = prog[i % 10]; c = q(r + 12); b = i * 5
        arp(s, 'mar', b, c, 70, .5, (0, 2, 3, 1, 2, 4, 3, 2, 1, 2), 5, .8)
        s.n('bsn', b, 1, r + 12, 75); s.n('bsn', b + 3, .8, r + 19, 65)
        for k, d in ((0, 64), (1.5, 62), (3, 63), (4, 62), (4.5, 62)): s.n('dr', b + k, .3, d, 60)
        if i >= 10: s.n('slow', b, 5, up(c), 50); s.n('pizz', b + 2, .5, up(c), 60)
    m = [(76, 1.5), (79, 1.5), (78, 2), (76, 3), (71, 2), (72, 1.5), (77, 1.5), (76, 2), (71, 5), (72, 1.5), (76, 1.5), (81, 2), (79, 3), (74, 2), (77, 1.5), (76, 1.5), (72, 2), (76, 5)]
    s.mel('cl', 10, m, 75, -12); s.mel('vib', 55, m, 70); s.mel('koto', 60, m[:6], 60, -12)
    out('lesser', s, level=.10)


def board(name, bpm, root, prog, seed, lead, pluck, mel, scale_pat):
    """A thinking layer and a matching layer of pressure, played together."""
    bars = 16
    s = ens(Score(bpm, bars, seed), 'slow', 'cb', pluck, lead, 'pad', 'vc', 'pizz', 'ooh')
    t = ens(Score(bpm, bars, seed + 50), 'str', 'trem', 'tbn', 'horn', 'timp', 'ch', 'dr'); P = Perc(t)
    for i in range(bars):
        off, q = prog[(i // 2) % len(prog)]; r = root + off; c = q(r + 12); b = i * 4
        if i % 2 == 0: s.n('slow', b, 8, c, 55); s.n('cb', b, 8, bass(r), 65); s.n('pad', b, 8, up(c), 45)
        arp(s, pluck, b, c, 55, .5, scale_pat[i % 2], 4, 1.2)
        if i % 4 == 3: s.n('vc', b, 2, r + 12, 60); s.n('vc', b + 2, 2, r + 19, 55)
        if i >= 8 and i % 2 == 0: s.n('ooh', b, 8, up(c[:2]), 45)
        for k in range(8): t.n('str', b + k * .5, .3, (r + 12) + (0, 0, 12, 0, 7, 0, 12, 7)[k], 85 if k % 2 == 0 else 70)
        if i % 2 == 0: t.n('tbn', b, 6, [r, r + 7], 70); t.n('ch', b, 8, up(c), 65)
        t.n('timp', b, .5, bass(r) + 12, 90); t.n('timp', b + 2.5, .5, bass(r) + 12, 75)
        for k, g in ((0, .9), (1.5, .5), (2, .7), (3.5, .5)): P.hit('lo' if g > .6 else 'mid', b + k, g)
        for k in (1, 3, 3.25): P.hit('hi', b + k, .3, .3)
        if i % 4 == 0: t.n('horn', b, 3, up(c), 75)
    s.mel(lead, 8, mel, 70); s.mel(lead, 40, mel, 72)
    out(name, s, level=.10, wet=.28)
    out(name + '2', t, P, .45, .10)


def origin():
    board('origin', 80, 38, [(0, mn), (-4, mj), (-2, mj), (-5, mj)], 5, 'eng', 'koto',
          [(74, 3), (76, 1), (77, 4), (76, 2), (72, 2), (74, 4), (73, 3), (69, 1)], [(0, 2, 3, 2, 4, 2, 3, 2), (0, 2, 3, 5, 4, None, 2, None)])


def form():
    board('form', 72, 43, [(0, mn), (1, mj), (0, mn), (-2, mj)], 6, 'vc', 'mar',
          [(55, 3), (56, 1), (58, 4), (60, 2), (58, 2), (56, 4), (55, 4)], [(0, 1, 2, 1, 0, 1, 2, 3), (0, 2, 1, 3, 0, 2, 4, 2)])


def becoming():
    board('becoming', 84, 45, [(0, mn), (3, mj), (-2, mj), (5, mn)], 7, 'fl', 'harp',
          [(81, 2), (84, 2), (83, 3), (79, 1), (79, 2), (83, 2), (86, 4), (84, 2), (81, 2)], [(0, 2, 4, 5, 6, 4, 3, 1), (1, 3, 5, 6, 5, 3, 4, 2)])


def intrigue():
    s = ens(Score(70, 12, 8), 'pizz', 'slow', 'cb', 'bsn', 'cl', 'vib', 'trem', 'dr')
    prog = [(47, mn), (48, mj), (47, mn), (42, mj), (43, mj), (42, mj)]
    for i in range(12):
        r, q = prog[i // 2]; c = q(r); b = i * 4
        if i % 2 == 0: s.n('slow', b, 8, up(c), 50); s.n('cb', b, 8, bass(r), 70); s.n('trem', b + 4, 4, c[2] + 24, 40)
        for k, p in ((0, 0), (1.5, 2), (2, 1), (3.5, 2)): s.n('pizz', b + k, .4, c[p] + 12, 70)
        s.n('dr', b, .3, 77, 45); s.n('dr', b + 2.5, .3, 76, 40)
    s.mel('bsn', 8, [(59, 1.5), (60, .5), (59, 2), (62, 3), (61, 1), (59, 4)], 75, -12)
    s.mel('cl', 24, [(66, 2), (67, 1), (66, 1), (70, 4), (71, 2), (74, 2), (73, 4), (70, 4)], 65)
    s.mel('vib', 40, [(78, 2), (82, 2), (85, 4)], 50)
    out('intrigue', s, level=.10)


def emperor():
    s = ens(Score(76, 16, 9), 'str', 'slow', 'cb', 'horn', 'ch', 'tbn', 'timp', 'organ', 'vc', 'dr', 'tuba'); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 95); s.n('tuba', b, 3, bass(r), 75); s.n('slow', b, 4, up(c), 80); s.n('organ', b, 4, c, 55)
        for k in range(8): s.n('vc', b + k * .5, .35, r + (0, 0, 7, 0, 12, 0, 7, 0)[k], 80)
        s.n('ch', b, 4, up(c), 70 if i < 8 else 90)
        for k, g in ((0, 1), (1.5, .5), (2, .8), (3, .6), (3.5, .6)): P.hit('lo' if g > .7 else 'mid', b + k, g)
        s.n('timp', b, 1, bass(r) + 12, 100)
        if i % 4 == 0: s.n('dr', b, 2, 49, 85)
    s.mel('horn', 0, THEME, 100, -12); s.mel('tbn', 16, THEME[11:], 90, -12)
    s.mel('str', 32, THEME_B, 105); s.mel('horn', 32, THEME_B, 105, -12)
    out('emperor', s, P, .4, .12)


def fire():
    s = ens(Score(132, 24, 10), 'str', 'trem', 'cb', 'brass', 'tbn', 'ch', 'timp', 'dr', 'horn', 'vc'); P = Perc(s)
    prog = [(38, mn), (39, mj), (38, mn), (36, mn), (34, mj), (33, mj)]
    for i in range(24):
        r, q = prog[(i // 2) % 6]; c = q(r + 12); b = i * 4
        for k in range(8): s.n('vc', b + k * .5, .3, r + 12 + (0, 1, 0, 7, 0, 1, 0, 6)[k], 100); s.n('str', b + k * .5, .3, c[k % 3] + 12, 90)
        if i % 2 == 0: s.n('ch', b, 8, up(c), 100); s.n('cb', b, 8, r, 110); s.n('trem', b, 8, up(c, 24), 80)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100); P.hit('lo', b + k, 1)
        for k in (.5, 1, 2, 2.5, 3.5, 3.75): P.hit('mid', b + k, .6, (k % 1) - .3)
        s.n('timp', b, .5, r + 12, 115); s.n('timp', b + 2, .5, r + 12, 100)
        if i % 4 == 0: s.n('dr', b, 2, 49, 110)
    s.mel('horn', 16, THEME, 115, -12); s.mel('brass', 64, THEME, 110, -12); s.mel('horn', 64, THEME, 115)
    out('fire', s, P, .45, .13)


def ashes():
    s = ens(Score(58, 12, 11), 'slow', 'cb', 'vc', 'pno', 'ooh', 'vln')
    prog = [(50, mn), (46, mj), (43, mn), (45, mj), (41, mj), (45, mn)]
    for i in range(6):
        r, q = prog[i]; c = q(r); b = i * 8
        s.n('slow', b, 8, up(c), 60); s.n('cb', b, 8, bass(r), 60); s.n('ooh', b, 8, up(c), 45)
        arp(s, 'pno', b, up(c), 45, 1, (0, 2, 3, 4, 3, 2, 1, 2), 8, 2)
    s.mel('vc', 8, [(57, 3), (58, 1), (62, 4), (60, 3), (58, 1), (57, 4)], 75, -12)
    s.mel('vln', 24, [(76, 3), (77, 1), (76, 4), (72, 4), (69, 4), (72, 4), (71, 4)], 65)
    out('ashes', s, level=.10, wet=.3)


def sting(name, chords, mel, bpm=90, win=True):
    s = ens(Score(bpm, 3, 12), 'str', 'horn', 'ch', 'timp', 'harp', 'cb', 'dr', 'tbn')
    for i, (r, q) in enumerate(chords):
        c = q(r); b = i * 2; d = 2 if i < len(chords) - 1 else 6
        s.n('str', b, d, up(c), 95 if win else 70); s.n('cb', b, d, bass(r), 90); s.n('ch', b, d, up(c), 80 if win else 50)
        if win: s.n('tbn', b, d, c, 85); s.n('timp', b, 1, bass(r) + 12, 105)
        arp(s, 'harp', b, up(c), 60, .25, (0, 1, 2, 3, 4, 5), 1.5)
    s.mel('horn', 0, mel, 105 if win else 75)
    if win: s.n('dr', 4, 3, 49, 100)
    a = hall(s.render(name, 1, 4), 2.5, .25)[:int(SR * 7.5)]
    a[-SR * 2:] *= np.linspace(1, 0, SR * 2)[:, None]
    wav(f'{WORK}/{name}_m.wav', master(a, .12))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', '64k', f'{GAME}/assets/audio/{name}.mp3'], check=True)


def victory(): sting('victory', [(46, mj), (48, mj), (50, mj)], [(62, 1), (65, 1), (67, 1.5), (69, .5), (74, 5)])
def defeat(): sting('defeat', [(50, mn), (46, mj), (45, mn)], [(69, 2), (65, 2), (64, 5)], 70, False)


def trailer():
    s = ens(Score(120, 16, 13), 'str', 'slow', 'cb', 'horn', 'ch', 'tbn', 'timp', 'brass', 'dr', 'koto', 'harp', 'vc', 'trem'); P = Perc(s, 1)
    for i in range(13):
        r, q = (CH + CH2[3:])[i]; c = q(r); b = i * 4
        s.n('cb', b, 4, bass(r), 100); s.n('slow', b, 4, up(c), 70 + i * 3)
        arp(s, 'koto', b, up(c), 70, .5, (0, 2, 3, 2, 4, 2, 3, 2))
        if i >= 2:
            for k in range(8): s.n('vc', b + k * .5, .3, r + (0, 0, 7, 0, 12, 0, 7, 0)[k], 95)
            for k, g in ((0, 1), (1.5, .6), (2, .8), (3, .6), (3.5, .7)): P.hit('lo' if g > .7 else 'mid', b + k, g)
            s.n('timp', b, .5, bass(r) + 12, 105)
        if i >= 6: s.n('ch', b, 4, up(c), 100); s.n('tbn', b, 4, c, 90); s.n('trem', b, 4, up(c, 24), 80)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.4)
    s.mel('horn', 8, THEME[:11], 105, -12); s.mel('horn', 24, THEME[11:], 115, -12); s.mel('str', 24, THEME[11:], 110, 12)
    s.mel('brass', 40, THEME_B[:10], 115, -12); s.mel('str', 40, THEME_B[:10], 115)
    c = mj(50)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('brass', 52, 7, up(c), 115); s.n('tbn', 52, 7, c, 115); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.5)
    for k in range(12): s.n('timp', 52 + k * .25, .25, 38, 120 - k * 6)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'voyage', 'court', 'lesser', 'origin', 'form', 'becoming', 'intrigue', 'emperor', 'fire', 'ashes', 'victory', 'defeat']
if __name__ == '__main__':
    os.makedirs(f'{GAME}/assets/audio', exist_ok=True)
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/azad/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
