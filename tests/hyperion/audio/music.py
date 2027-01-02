# Original score for Hyperion, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/hyperion/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/hyperion'))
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

# The pilgrims' theme in D minor: a climbing fifth that falls back by step.
THEME = [(62, 1.5), (69, .5), (69, 2), (70, 1), (69, 1), (67, 1), (65, 1), (67, 1.5), (72, .5), (72, 2), (70, 1), (69, .5), (67, .5), (69, 2),
         (74, 1.5), (72, .5), (70, 2), (69, 1), (67, 1), (65, 2), (64, 1), (65, 1), (67, 1), (70, 1), (69, 3), (None, 1)]
CH = [(D, mn), (Bb - 12, mj), (C, mn), (F, mj), (Bb - 12, mj), (F, mj), (G - 12, mn), (A - 12, mj)]
CH2 = [(F, mj), (C, mj), (D, mn), (Bb - 12, mj), (G - 12, mn), (D, mn), (E, lambda r: [r, r + 3, r + 6]), (A - 12, mj)]
THEME2 = [(72, 2), (69, 1), (72, 1), (76, 3), (74, 1), (74, 2), (77, 1), (76, 1), (74, 4), (70, 2), (74, 1), (72, 1), (69, 3), (65, 1), (67, 2), (70, 2), (69, 2), (73, 2)]


def orch(s):
    for a in (('str', STR, 100, 50), ('slow', SLOW, 100, 78), ('trem', TREM, 90, 40), ('cb', CB, 105, 70), ('vc', VC, 105, 80), ('vln', VLN, 100, 45), ('ch', CHOIR, 95, 64), ('ooh', OOH, 90, 64),
              ('horn', HORN, 105, 55), ('tbn', TBN, 100, 75), ('harp', HARP, 100, 35), ('timp', TIMP, 105, 64), ('pno', PIANO, 100, 60), ('fl', FLUTE, 95, 70), ('dr', None, 100, 64)): s.inst(*a)
    return s


def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
    tones = c + up(c) + up(c, 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)


def theme():
    s = orch(Score(66, 16, 1)); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 80); s.n('slow', b, 4, c, 62 + (14 if i >= 8 else 0)); arp(s, 'harp', b, up(c), 52)
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 55 + i * 2)
        if i % 4 == 0: P.hit('lo', b, .5); s.n('timp', b, 1, low(r) + 12, 70)
    s.mel('horn', 0, THEME, 78, -12); s.mel('vln', 16, THEME[13:], 60)
    s.mel('str', 32, THEME2, 88); s.mel('horn', 32, THEME2, 70, -12); s.mel('vc', 32, [(p - 24, d) for p, d in THEME2], 70)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .3)))


def wonder():
    s = Score(72, 16, 2)
    for a in (('slow', SLOW, 100, 50), ('str', STR, 90, 80), ('cb', CB, 95, 64), ('ooh', OOH, 95, 64), ('harp', HARP, 100, 35), ('cel', CELESTA, 90, 90), ('fl', FLUTE, 95, 70), ('horn', HORN, 95, 55), ('pad', WARM, 80, 64)): s.inst(*a)
    prog = [(D, mj), (E, mj), (B - 12, mn), (G - 12, mj), (D, mj), (E, mj), (G - 12, mj), (A - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 70); s.n('slow', b, 4, c + [c[0] + 14], 65); s.n('pad', b, 4, up(c), 50); s.n('ooh', b, 4, up(c), 55)
        arp(s, 'harp', b, up(c), 55, .5, (0, 2, 4, 3, 5, 4, 2, 1))
        if i % 2: arp(s, 'cel', b + 2, up(c, 24), 50, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    m1 = [(74, 2), (78, 1), (81, 1), (80, 3), (76, 1), (78, 2), (74, 1), (71, 1), (74, 4), (74, 1.5), (81, .5), (81, 2), (80, 1), (83, 1), (80, 2), (79, 2), (78, 1), (76, 1), (76, 4)]
    s.mel('fl', 0, m1, 72); s.mel('str', 32, m1, 80); s.mel('horn', 32, m1, 68, -12)
    loop_out('wonder', s, hall(s.render('wonder'), 3.2, .28))


def elegy():
    s = Score(60, 12, 3)
    for a in (('pno', PIANO, 110, 60), ('vc', VC, 105, 75), ('slow', SLOW, 90, 50), ('cl', CLAR, 95, 45), ('cb', CB, 85, 64)): s.inst(*a)
    prog = [(A - 12, mn), (F, mj), (C, mj), (G - 12, mj), (A - 12, mn), (D, mn), (F, mj), (E, mj), (F, mj), (C, mj), (D, mn), (E, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 58); arp(s, 'pno', b, c, 44, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        s.n('slow', b, 4, up(c), 45 if i < 4 else 58)
        if i >= 4: s.n('cb', b, 4, low(r), 55)
    s.mel('pno', 0, [(76, 2), (72, 1), (74, 1), (72, 3), (69, 1), (67, 2), (72, 1), (76, 1), (74, 4)], 66)
    s.mel('vc', 16, [(57, 1.5), (64, .5), (64, 2), (65, 1), (64, 1), (62, 1), (60, 1), (60, 1.5), (65, .5), (65, 2), (64, 4)], 80)
    s.mel('cl', 32, [(69, 2), (72, 2), (76, 3), (74, 1), (74, 2), (72, 1), (69, 1), (68, 4)], 66)
    s.mel('vc', 32, [(53, 4), (55, 4), (53, 4), (52, 4)], 65)
    loop_out('elegy', s, hall(s.render('elegy'), 2.8, .25), .1)


def dread():
    s = Score(56, 12, 4); P = Perc(s)
    for a in (('cb', CB, 110, 64), ('trem', TREM, 90, 40), ('slow', SLOW, 100, 80), ('ch', CHOIR, 90, 64), ('tbn', TBN, 90, 70), ('pno', PIANO, 100, 55), ('sw', SWEEP, 80, 64), ('org', ORGAN, 70, 64), ('vc', VC, 100, 80)): s.inst(*a)
    prog = [D, D, 51, D, Bb - 12, Bb - 12, 44, A - 12, D, 51, G - 12, A - 12]
    for i, r in enumerate(prog):
        b = i * 4; c = mn(r) if r not in (51, Bb - 12, 44, A - 12) else mj(r)
        s.n('cb', b, 4, low(r) if r > 45 else r - 12 + 12 * (r < 40), 85); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 60)
        s.n('trem', b, 4, [c[1] + 24, c[2] + 24 + (1 if i % 3 == 2 else 0)], 38)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 55); P.hit('lo', b, .6)
        if i >= 4: s.n('ch', b, 4, up(c), 50)
        if i >= 8: s.n('org', b, 4, c, 50)
        for k, p in ((0, 0), (1.5, 2), (2.5, 1)): s.n('pno', b + k, 1.5, c[p] + 24, 45)
    s.mel('tbn', 16, [(46, 3), (None, 1), (49, 3), (None, 1), (44, 4), (45, 4)], 60)
    s.mel('vc', 32, [(62, 3), (63, 1), (63, 2), (62, 2), (58, 4), (57, 4)], 70)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .35), 3.5, .3), .11)


def tension():
    s = orch(Score(104, 20, 5)); P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (Bb - 12, mj), (G - 12, mn), (G - 12, mn), (A - 12, mj), (A - 12, mj), (D, mn), (F, mj), (C, mj), (G - 12, mn), (Bb - 12, mj), (G - 12, mn), (51, mj), (A - 12, mj), (D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8): s.n('str', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 0][k]] + 12, 78 if k in (0, 3, 6) else 58)
        s.n('cb', b, 4, low(r), 80); s.n('trem', b, 4, up(c), 50)
        P.hit('lo', b, .7); P.hit('mid', b + 1.5, .45, -.3); P.hit('mid', b + 3, .5, .3)
        if i >= 8: P.hit('hi', b + 2.5, .4); P.hit('hi', b + 3.5, .4); s.n('ooh', b, 4, up(c), 55)
        if i % 4 == 0: s.n('tbn', b, 1.5, c[:2], 75)
    s.mel('horn', 32, THEME, 85, -12)
    loop_out('tension', s, hall(add(s.render('tension'), P.buf, .4), 2.2, .18), .13)


def battle():
    s = orch(Score(132, 24, 6)); P = Perc(s)
    prog = CH + CH2 + [(D, mn), (D, mn), (51, mj), (D, mn), (Bb - 12, mj), (C, mj), (A - 12, mj), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 100); s.n('trem', b, 4, up(c), 70)
        for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 80)
        for k in range(16):
            if k % 2 == 0 or i % 4 == 3: s.n('dr', b + k / 4, .2, 38, 70 if k % 4 == 0 else 45)
        for k, v in ((0, 110), (1.5, 90), (3, 100)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
        P.hit('lo', b, 1); P.hit('lo', b + 1.5, .6); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .5)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c, 90)
        if i >= 8: s.n('ch', b, 4, up(c), 90)
        if i % 8 == 0: s.n('dr', b, 2, 49, 100)
        if i >= 16: P.hit('anvil', b + 1, .5, .4); P.hit('anvil', b + 3, .5, -.4)
    s.mel('horn', 0, THEME, 110, -12); s.mel('str', 0, THEME, 90)
    s.mel('str', 32, THEME2, 105); s.mel('horn', 32, THEME2, 105, -12); s.mel('vln', 32, THEME2, 95, 12)
    s.mel('horn', 64, [(50, 1), (50, .5), (50, .5), (53, 2), (52, 4), (51, 1), (51, .5), (51, .5), (55, 2), (53, 4), (58, 2), (57, 2), (55, 2), (60, 2), (61, 6), (None, 2)], 110)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .4), 2.0, .16), .15)


def noir():
    s = Score(84, 16, 7)
    for a in (('bass', UPRIGHT, 115, 64), ('pno', PIANO, 95, 45), ('tp', MTRPT, 100, 75), ('slow', SLOW, 80, 64), ('vib', 11, 85, 85), ('dr', None, 80, 64)): s.inst(*a)
    prog = [(48, [0, 3, 7, 10]), (48, [0, 3, 7, 10]), (53, [0, 3, 7, 10]), (53, [0, 3, 7, 10]), (56, [0, 4, 7, 11]), (55, [0, 4, 7, 10]), (48, [0, 3, 7, 10]), (55, [0, 4, 7, 10])] * 2
    for i, (r, iv) in enumerate(prog):
        b = i * 4; c = [r + v for v in iv]; nr = prog[(i + 1) % 16][0]
        for k, p in enumerate([r - 12, r - 12 + iv[1], r - 5, nr - 12 + (1 if i % 2 else -1)]): s.n('bass', b + k, .9, p, 90)
        s.n('pno', b + (1.66 if i % 2 else 0), 1.2, up(c[1:]), 50); s.n('slow', b, 4, up(c[:3]), 40)
        for k in range(4): s.n('dr', b + k, .3, 51, 50); s.n('dr', b + k + .66, .2, 51, 30 if k % 2 else 1)
        s.n('dr', b + 1, .2, 44, 45); s.n('dr', b + 3, .2, 44, 45)
        if i < 8 and i % 2: s.mel('vib', b + 2, [(c[2] + 12, .66), (c[3] + 12, .34), (c[0] + 24, 1)], 55)
    s.mel('tp', 32, [(67, 1.5), (72, .5), (72, 2), (70, .66), (67, .34), (66, 1), (65, 2), (None, 1), (68, 1), (72, 1), (75, 1), (74, 3), (None, 1), (75, 2), (72, 1), (68, 1), (71, 2), (74, 1), (77, 1), (75, 4), (None, 2), (67, 2)], 75)
    loop_out('noir', s, hall(s.render('noir'), 1.8, .15), .11)


def cyber():
    s = Score(112, 20, 8); P = Perc(s)
    for a in (('bass', BASS, 100, 64), ('arp', SAW, 60, 40), ('pad', PAD, 100, 64), ('warm', WARM, 90, 80), ('lead', 80, 60, 70), ('str', SLOW, 90, 64), ('dr', None, 100, 64)): s.inst(*a)
    prog = [(45, mn), (41, mj), (48, mj), (43, mj)] * 5
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8): s.n('bass', b + k * .5, .4, r - 12 + (12 if k % 4 == 3 else 0), 90)
        arp(s, 'arp', b, up(c, 24), 60, .25, (0, 2, 4, 3, 1, 3, 5, 4))
        s.n('pad', b, 4, up(c), 70); s.n('str', b, 4, up(c), 55)
        for k in range(4):
            s.n('dr', b + k, .2, 36, 90); s.n('dr', b + k + .5, .2, 42, 60)
            if k % 2: s.n('dr', b + k, .2, 39, 70)
    m = [(69, 1.5), (76, .5), (76, 2), (77, 1), (76, 1), (74, 1), (72, 1), (72, 1.5), (79, .5), (79, 2), (77, 1), (76, .5), (74, .5), (74, 2)]
    s.mel('lead', 16, m, 70); s.mel('lead', 48, m, 70); s.mel('str', 48, m, 90, 12)
    loop_out('cyber', s, hall(s.render('cyber'), 1.8, .15), .12)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars."""
    s = orch(Score(120, 15, 9)); P = Perc(s, 1)
    prog = [(D, mn), (Bb - 12, mj), (D, mn), (Bb - 12, mj), (C, mn), (F, mj), (Bb - 12, mj), (F, mj), (G - 12, mn), (A - 12, mj), (Bb - 12, mj), (C, mj), (A - 12, mj), (D, mn), (D, mn)]
    for i, (r, q) in enumerate(prog[:13]):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 100); s.n('slow', b, 4, c, 70 + i * 3)
        if i < 2: arp(s, 'pno', b, up(c), 70); s.n('ooh', b, 4, up(c), 70); P.hit('lo', b, .8)
        else:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105 if k % 3 == 0 else 85)
            for k in range(16):
                if k % 2 == 0 or i >= 9: s.n('dr', b + k / 4, .2, 38, 75 if k % 4 == 0 else 48)
            for k, v in ((0, 120), (1.5, 100), (2.5, 100), (3, 110)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100)
            s.n('trem', b, 4, up(c), 75)
        if i >= 6: s.n('ch', b, 4, up(c), 105)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('horn', 0, [(62, 1.5), (69, .5), (69, 2), (70, 1), (69, 1), (67, 1), (65, 1)], 95, -12)
    for k in range(8): s.n('timp', 6 + k * .25, .25, 45, 60 + k * 8)
    s.mel('horn', 8, THEME, 115, -12); s.mel('str', 8, THEME, 105); s.mel('vln', 8, THEME, 95, 12)
    fin = [(74, 2), (77, 2), (76, 2), (79, 2), (81, 1.5), (79, .5), (76, 1), (73, 1), (74, 7)]
    s.mel('horn', 40, fin, 120, -12); s.mel('str', 40, fin, 118); s.mel('vln', 40, fin, 110, 12); s.mel('ch', 40, fin, 110, -12)
    c = mn(D)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('cb', 52, 7, 38, 120); s.n('pno', 52, 7, [26, 38, 50], 127)
    s.n('dr', 52, 4, 49, 127); s.n('dr', 52, 4, 57, 120); P.hit('lo', 52, 1.5); P.hit('anvil', 52, .8)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'wonder', 'elegy', 'dread', 'tension', 'battle', 'noir', 'cyber']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/hyperion/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
