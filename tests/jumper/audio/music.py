# Original score for Jumper, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/jumper/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/jumper'))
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
         'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'halo': (HALO, 85, 64), 'box': (BOX, 90, 80), 'vib': (VIB, 90, 40), 'mar': (MAR, 100, 60), 'bells': (BELLS, 80, 70), 'eng': (ENG, 95, 60), 'cry': (CRYSTAL, 75, 90),
         'ep': (4, 95, 55), 'steel': (25, 95, 40), 'egtr': (27, 85, 85), 'bass': (33, 100, 64), 'syn': (38, 90, 64), 'saw': (81, 60, 70), 'sq': (80, 55, 50), 'sax': (66, 85, 70), 'org': (16, 70, 60), 'sitar': (104, 80, 80), 'koto': (107, 90, 40), 'brass': (61, 90, 64), 'mtpt': (59, 85, 75), 'poly': (90, 70, 64)}
    for n in names: s.inst(n, *K[n])
    return s


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        s.n(inst, beat + i * step, max(step * 1.8, .6), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


# Davy's motif: a sudden leap of an octave, then a careful walk back down. Written in D minor.
MOTIF = [(62, .5), (74, 1.5), (72, .5), (69, 1.5), (67, .5), (69, 1), (65, 2.5), (62, .5), (74, 1.5), (76, .5), (77, 1.5), (76, 1), (72, 1), (69, 2)]
MAJOR = [(62, .5), (74, 1.5), (73, .5), (69, 1.5), (67, .5), (71, 1), (66, 2.5), (62, .5), (74, 1.5), (76, .5), (78, 1.5), (76, 1), (73, 1), (74, 2)]
Dm, F_, C_, Bb_, Gm, A_, Am, Em, G_, D_, Bm, E_, Cm, Ab_, Eb_ = (50, mn), (53, mj), (48, mj), (46, mj), (43, mn), (45, mj), (45, mn), (52, mn), (43, mj), (50, mj), (47, mn), (52, mj), (48, mn), (44, mj), (51, mj)


def bed(s, prog, pad='slow', pv=50, bass='cb', bv=62, ar=None, av=48, step=.5, pat=(0, 1, 2, 3, 2, 1, 2, 4), oct=12):
    for i, (r, q) in enumerate(prog):
        b, c = i * s.m, q(r)
        if bass: s.n(bass, b, s.m, low(r), bv)
        if pad: s.n(pad, b, s.m, up(c, oct), pv)
        if ar: arp(s, ar, b, up(c, 12 if r < 50 else 0), av, step, pat, s.m)


def pulse(s, prog, inst='syn', v=70, step=.5, pat=(0, 0, 12, 0, 0, 12, 0, 7)):
    for i, (r, q) in enumerate(prog):
        for k in range(int(s.m / step)): s.n(inst, i * s.m + k * step, step * .8, low(r) + pat[k % len(pat)], v + (10 if k % 4 == 0 else 0))


def kit(s, bars, v=80, style='rock'):
    for i in range(bars):
        b = i * 4
        for k in range(8): s.n('dr', b + k * .5, .2, 42, v - 25 + (10 if k % 2 == 0 else 0))
        for k in ((0, 2, 2.5) if style == 'rock' else (0, 1, 2, 3)): s.n('dr', b + k, .3, 36, v)
        for k in (1, 3): s.n('dr', b + k, .3, 38, v - 5)


def out(name, s, P=None, lvl=.1, sec=2.4, wet=.22):
    a = s.render(name)
    if P: a = add(a, P.buf, .35)
    loop_out(name, s, hall(a, sec, wet), lvl)


def theme():
    s = ens(Score(84, 16, 1), 'slow', 'str', 'cb', 'pno', 'vc', 'horn', 'ooh', 'timp', 'cel')
    prog = [Dm, Bb_, F_, C_] * 2 + [Dm, Bb_, Gm, A_] * 2
    bed(s, prog, ar='pno', av=50)
    s.mel('pno', 0, MOTIF, 72); s.mel('vc', 16, MOTIF, 70, -12)
    s.mel('str', 32, MOTIF, 84); s.mel('horn', 32, MOTIF, 70, -12); s.mel('str', 48, MOTIF, 88); s.mel('cel', 48, MOTIF, 50, 12)
    for i in range(8, 16):
        r, q = prog[i]; s.n('ooh', i * 4, 4, up(q(r)), 55)
        if i % 2 == 0: s.n('timp', i * 4, 1, low(r) + 12, 70)
    out('theme', s, lvl=.12, sec=3)


def home():
    s = ens(Score(88, 16, 2), 'steel', 'pno', 'cl', 'slow', 'bass', 'fl')
    prog = [D_, A_, Bm, G_] * 4
    bed(s, prog, pv=36, bass='bass', bv=55, ar='steel', av=55, pat=(0, 2, 3, 4, 3, 2, 1, 2))
    s.mel('cl', 16, MAJOR, 62); s.mel('pno', 32, MAJOR, 58); s.mel('fl', 48, MAJOR, 55, 12)
    out('home', s, lvl=.09)


def hope():
    s = ens(Score(92, 16, 3), 'pno', 'slow', 'str', 'vc', 'cb', 'horn', 'glock')
    prog = [G_, D_, A_, Bm] * 2 + [D_, Bm, G_, A_] * 2
    bed(s, prog, pv=48, ar='pno', av=52, pat=(0, 2, 4, 3, 5, 4, 3, 2))
    s.mel('vc', 16, [(59, 2), (62, 2), (66, 3), (64, 1), (64, 2), (61, 2), (62, 4)], 66)
    s.mel('str', 32, MAJOR, 76); s.mel('horn', 48, MAJOR, 68, -12); s.mel('glock', 48, MAJOR, 40, 12)
    out('hope', s)


def sad():
    s = ens(Score(60, 12, 4), 'pno', 'slow', 'vc', 'cb', 'vln')
    prog = [Am, F_, C_, G_, Am, F_, Dm, E_, Am, F_, Dm, E_]
    bed(s, prog, pv=40, bv=50, ar='pno', av=42, step=1, pat=(0, 2, 3, 4))
    s.mel('vc', 16, [(57, 3), (60, 1), (60, 4), (62, 2), (60, 2), (59, 4)], 64)
    s.mel('vln', 32, [(76, 3), (74, 1), (72, 4), (74, 2), (77, 2), (76, 4)], 56)
    out('sad', s, lvl=.085, sec=3)


def think():
    s = ens(Score(76, 12, 5), 'pno', 'pad', 'vib', 'bass', 'cl')
    prog = [Em, C_, G_, D_] * 3
    bed(s, prog, pad='pad', pv=40, bass='bass', bv=48, ar='pno', av=44, step=1, pat=(0, 2, 4, 3))
    s.mel('vib', 16, [(71, 1.5), (74, .5), (76, 2), (76, 4), (74, 1.5), (71, .5), (67, 2), (69, 4)], 55)
    s.mel('cl', 32, [(67, 2), (71, 2), (72, 3), (71, 1), (71, 2), (67, 2), (66, 4)], 55)
    out('think', s, lvl=.085)


def mystery():
    s = ens(Score(72, 12, 6), 'cel', 'halo', 'pizz', 'cb', 'harp', 'cl', 'slow')
    prog = [Dm, (50, lambda r: [r, r + 4, r + 8]), Bb_, A_] * 3
    bed(s, prog, pad='halo', pv=42, bv=55, ar='cel', av=42, pat=(0, 2, 4, 5, 4, 2, 3, 1))
    for i, (r, q) in enumerate(prog):
        for k in (0, 1.5, 3): s.n('pizz', i * 4 + k, .4, r + 12, 55)
    s.mel('cl', 16, MOTIF, 56); s.mel('harp', 32, MOTIF, 60)
    out('mystery', s, lvl=.09, sec=3, wet=.3)


def wonder():
    s = ens(Score(80, 16, 7), 'slow', 'str', 'ooh', 'harp', 'cel', 'cb', 'horn', 'fl', 'timp')
    prog = [D_, E_, Bm, G_] * 2 + [D_, Bm, G_, A_] * 2
    bed(s, prog, pv=55, ar='harp', av=52, step=.25, pat=(0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 3, 4, 5))
    for i, (r, q) in enumerate(prog): s.n('ooh', i * 4, 4, up(q(r)), 50)
    s.mel('fl', 0, [(78, 2), (81, 2), (80, 3), (76, 1), (78, 2), (74, 2), (74, 4)], 62)
    s.mel('cel', 16, [(78, 2), (81, 2), (80, 3), (76, 1), (78, 2), (74, 2), (74, 4)], 55)
    s.mel('str', 32, MAJOR, 80); s.mel('horn', 48, MAJOR, 72, -12); s.n('timp', 32, 1, 50, 70)
    out('wonder', s, lvl=.11, sec=3.2, wet=.28)


def tense():
    s = ens(Score(100, 16, 8), 'pizz', 'cb', 'trem', 'syn', 'pno', 'slow', 'mar')
    prog = [Dm, Dm, Bb_, A_] * 4
    bed(s, prog, pad='trem', pv=38, bv=60); pulse(s, prog, 'pizz', 68, .5, (12, 12, 15, 12, 12, 19, 12, 15)); pulse(s, prog, 'syn', 50, 1, (0, 0, 0, 12))
    P = Perc(s)
    for i in range(16):
        P.hit('lo', i * 4, .6); P.hit('hi', i * 4 + 2.5, .3, .3)
        if i % 4 == 3: P.hit('mid', i * 4 + 3, .4); P.hit('mid', i * 4 + 3.5, .5)
    s.mel('pno', 16, MOTIF, 55, 12); s.mel('mar', 48, MOTIF, 60)
    out('tense', s, P, .1, 1.8, .15)


def dread():
    s = ens(Score(56, 12, 9), 'cb', 'trem', 'vc', 'pno', 'tbn', 'sw', 'timp')
    prog = [Cm, Cm, Ab_, (49, mj)] * 3
    bed(s, prog, pad='trem', pv=42, bv=70, oct=0)
    P = Perc(s)
    for i, (r, q) in enumerate(prog):
        P.hit('lo', i * 4, .7); P.hit('lo', i * 4 + .6, .45)
        if i % 2 == 0: s.n('pno', i * 4 + 2, 2, [r + 24, r + 25], 40)
        if i % 4 == 0: s.n('sw', i * 4, 8, up(q(r), 12), 45)
    s.mel('vc', 16, [(48, 1), (60, 3), (58, 2), (55, 2), (56, 4), (53, 4)], 66)
    s.mel('tbn', 32, [(36, 4), (39, 4), (44, 4), (37, 4)], 55)
    out('dread', s, P, .1, 3, .25)


def drive():
    s = ens(Score(128, 24, 10), 'str', 'syn', 'brass', 'horn', 'dr', 'saw', 'cb', 'timp', 'tbn')
    prog = [Dm, Bb_, F_, C_] * 4 + [Dm, Bb_, Gm, A_] * 2
    pulse(s, prog, 'syn', 72); kit(s, 24, 78, 'four')
    P = Perc(s)
    for i, (r, q) in enumerate(prog):
        c = q(r)
        for k in range(16): s.n('str', i * 4 + k * .25, .2, up(c)[[0, 1, 2, 1][k % 4]] + (12 if k % 8 > 5 else 0), 62 + (14 if k % 4 == 0 else 0), .005)
        if i % 2 == 0: s.n('brass', i * 4, .7, up(c), 82); P.hit('lo', i * 4, .9)
        if i % 4 == 0: s.n('dr', i * 4, 2, 49, 80)
        s.n('cb', i * 4, 4, low(r), 70)
    s.mel('horn', 16, MOTIF, 90, -12); s.mel('saw', 32, MOTIF, 70); s.mel('brass', 64, MOTIF, 88); s.mel('horn', 80, MOTIF, 92, -12); s.mel('brass', 80, MOTIF, 85)
    out('drive', s, P, .13, 1.6, .14)


def city():
    s = ens(Score(104, 16, 11), 'ep', 'bass', 'dr', 'vib', 'sax', 'mtpt', 'pad')
    prog = [Am, Dm, G_, C_] * 2 + [F_, Dm, E_, Am] * 2
    sev = lambda r, q: [p + 12 for p in q(r)] + [r + 12 + (11 if q is mj else 10)]
    for i, (r, q) in enumerate(prog):
        b = i * 4; c = sev(r, q)
        for k in (0, 1.5, 2.5): s.n('ep', b + k, .6, c, 55)
        for k, o in enumerate((0, 7, 12, 10)): s.n('bass', b + k, .8, low(r) + o, 68)
        for k in range(4): s.n('dr', b + k, .2, 51, 55); s.n('dr', b + k + .66, .2, 51, 38)
        s.n('dr', b, .3, 36, 60); s.n('dr', b + 2.5, .3, 36, 50); s.n('dr', b + 1, .3, 37, 60); s.n('dr', b + 3, .3, 37, 60)
    s.mel('vib', 0, [(69, .5), (81, 1.5), (79, .5), (76, 1.5), (77, 1), (74, 3), (74, .5), (79, 1.5), (77, .5), (74, 1.5), (76, 4)], 62)
    s.mel('sax', 16, [(64, 1.5), (67, .5), (69, 2), (69, 1), (65, 1), (62, 2), (67, 1.5), (71, .5), (74, 2), (72, 4)], 58)
    s.mel('mtpt', 32, [(72, 2), (69, 2), (74, 3), (72, 1), (71, 2), (68, 2), (69, 4)], 60)
    s.mel('vib', 48, [(77, 1), (76, 1), (72, 2), (74, 4), (76, 1), (74, 1), (71, 2), (69, 4)], 60)
    out('city', s, lvl=.1, sec=1.5, wet=.12)


def party():
    s = ens(Score(120, 16, 12), 'egtr', 'bass', 'dr', 'org', 'sax', 'pno')
    prog = [A_, D_, A_, E_] * 4
    kit(s, 16, 72); pulse(s, prog, 'bass', 75, .5, (0, 0, 7, 7, 9, 9, 7, 4))
    for i, (r, q) in enumerate(prog):
        c = up(q(r))
        for k in range(8): s.n('egtr', i * 4 + k * .5, .3, c, 55 if k % 2 else 65)
        s.n('org', i * 4, 4, c, 45)
        for k in (1, 3): s.n('pno', i * 4 + k, .4, up(c), 55)
    riff = [(69, .5), (73, .5), (76, 1), (78, .5), (76, 1.5), (78, 1), (74, 1), (69, 2), (73, .5), (76, .5), (81, 1), (78, 2), (76, 3), (None, 1)]
    s.mel('sax', 16, riff, 70); s.mel('sax', 48, riff, 72)
    out('party', s, lvl=.11, sec=1.2, wet=.1)


def desert():
    s = ens(Score(70, 12, 13), 'gtr', 'slow', 'cb', 'fl', 'eng', 'pad', 'vc')
    prog = [Em, F_, Em, Dm] * 3
    bed(s, prog, pv=42, bv=55, ar='gtr', av=52, pat=(0, 2, 3, 2, 4, 2, 3, 2))
    P = Perc(s)
    for i in range(12): P.hit('lo', i * 4, .5); P.hit('mid', i * 4 + 1.5, .3, -.3); P.hit('mid', i * 4 + 3, .25, .3)
    s.mel('eng', 8, [(64, 2), (65, 1), (67, 1), (69, 3), (67, 1), (67, 2), (65, 2), (64, 4)], 62)
    s.mel('fl', 28, [(76, 2), (77, 1), (79, 1), (77, 2), (74, 2), (76, 4), (77, 2), (81, 2)], 58)
    out('desert', s, P, .1, 3, .28)


def trailer():
    # Thirty seconds: a quiet opening, a build, the full motif and a final hit.
    s = ens(Score(128, 16, 14), 'pno', 'slow', 'str', 'syn', 'brass', 'horn', 'dr', 'cb', 'timp', 'ch', 'tbn', 'saw')
    P = Perc(s, 1)
    prog = [Dm, Bb_, F_, C_] * 3 + [Dm, Bb_, A_]
    s.mel('pno', 0, MOTIF[:7], 80); bed(s, prog[:4], pv=55, bv=70)
    for i in range(2, 15):
        r, q = prog[i]; b = i * 4; c = q(r)
        for k in range(8): s.n('syn', b + k * .5, .4, low(r) + (12 if k % 3 == 2 else 0), 60 + i * 2)
        for k in range(16): s.n('str', b + k * .25, .2, up(c)[[0, 1, 2, 1][k % 4]] + (12 if i >= 6 else 0), 55 + i * 3, .005)
        if i >= 4:
            s.n('cb', b, 4, low(r), 90); s.n('ch', b, 4, up(c), 60 + i * 3)
            for k in range(4): s.n('dr', b + k, .3, 36, 100)
            for k in (1, 3): s.n('dr', b + k, .3, 38, 100)
            for k in range(8): s.n('dr', b + k * .5, .2, 42, 70)
        if i % 2 == 0: P.hit('lo', b, 1.1); s.n('brass', b, 1, up(c), 95)
        if i in (4, 8, 12): s.n('dr', b, 2, 49, 105)
        if i in (5, 11):
            for k in range(8): P.hit('mid', b + 2 + k * .25, .4 + k * .08)
    s.mel('horn', 16, MOTIF, 100, -12); s.mel('brass', 32, MOTIF, 105); s.mel('saw', 32, MOTIF, 80, 12)
    s.mel('brass', 48, [(74, 1), (77, 1), (81, 2), (82, 2), (81, 2)], 110); s.mel('horn', 48, [(62, 1), (65, 1), (69, 2), (70, 2), (69, 2)], 105)
    for k in range(16): s.n('timp', 56 + k * .25, .25, 45, 60 + k * 4)
    c = mj(50); e = 58
    s.n('str', e, 5, up(c) + up(c, 24), 120); s.n('ch', e, 5, up(c), 115); s.n('brass', e, 5, up(c), 120); s.n('tbn', e, 5, c, 115); s.n('cb', e, 5, 38, 120); s.n('dr', e, 4, 49, 125); P.hit('lo', e, 1.6)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 30]
    f = SR; a[-f:] *= np.linspace(1, 0, f)[:, None]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'home', 'hope', 'sad', 'think', 'mystery', 'wonder', 'tense', 'dread', 'drive', 'city', 'party', 'desert']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/jumper/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
