# Original gothic score for Eisenhorn, rendered with FluidSynth and a General MIDI soundfont.
# python music.py <soundfont.sf2> <work dir> <assets dir> [names...]
import sys, os, subprocess, random
import struct, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SF2, WORK, OUT = sys.argv[1:4]
os.makedirs(WORK, exist_ok=True)
SR = 44100
TPB = 480
# GM programs
STR, SLOW, TREM, PIZZ, CB, VC, CHOIR, OOH, HORN, TBN, TUBA, BRASS, TRPT, TIMP, TAIKO, HARP, FLUTE, OBOE, SHAKU, HIT = 48, 49, 44, 45, 43, 42, 52, 53, 60, 57, 58, 61, 56, 47, 116, 46, 73, 68, 77, 55

class Score:
    def __init__(s, bpm, bars, seed=1):
        s.bpm, s.bars, s.ev, s.ch, s.R = bpm, bars, [], {}, random.Random(seed)
        s.loops = 2
    def inst(s, name, prog, vol=100, pan=64, rev=70):
        c = 9 if prog is None else len([k for k in s.ch.values() if k[0] != 9])
        if prog is not None and c >= 9: c += 1
        s.ch[name] = (c, prog, vol, pan, rev); return name
    def n(s, name, beat, dur, pitch, vel=90, hum=0.012):
        if isinstance(pitch, (list, tuple)):
            for p in pitch: s.n(name, beat, dur, p, vel, hum)
            return
        b = max(0, beat + s.R.uniform(-hum, hum)); v = int(max(1, min(127, vel + s.R.randint(-6, 6))))
        s.ev.append((b, dur, s.ch[name][0], int(pitch), v))
    def mel(s, name, beat, notes, vel=90, tr=0, legato=0.95):
        for p, d in notes:
            if p is not None: s.n(name, beat, d * legato, p + tr, vel)
            beat += d
        return beat
    @property
    def sec(s): return s.bars * 4 * 60 / s.bpm
    def render(s, name, loops=2, tail=4):
        def vlq(n):
            o = [n & 127]; n >>= 7
            while n: o.append((n & 127) | 128); n >>= 7
            return bytes(reversed(o))
        tr = bytearray(b'\x00\xff\x51\x03' + struct.pack('>I', int(60e6 / s.bpm))[1:])
        for c, prog, vol, pan, rev in s.ch.values():
            if prog is not None: tr += bytes([0, 0xC0 | c, prog])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 10)): tr += bytes([0, 0xB0 | c, cc, v])
        msgs = []; L = s.bars * 4
        for l in range(loops):
            for b, d, c, p, v in s.ev:
                t0 = int((b + l * L) * TPB); t1 = int((b + l * L + d) * TPB)
                msgs.append((t0, 1, bytes([0x90 | c, p, v]))); msgs.append((max(t0 + 1, t1), 0, bytes([0x80 | c, p, 0])))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: tr += vlq(t - now) + m; now = t
        tr += vlq(int(tail * s.bpm / 60 * TPB)) + b'\xff\x2f\x00'
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
        open(mp, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(tr)) + tr)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-o', 'synth.reverb.room-size=0.9', '-o', 'synth.reverb.level=0.9', '-o', 'synth.reverb.damp=0.4', '-o', 'synth.polyphony=512', '-F', wp, SF2, mp], check=True)
        w = wave.open(wp); return np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2) / 32768.

def save(path, x):
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()

rng = np.random.default_rng(3)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)

def drum(f0=70, dec=0.5, slap=0.5, seed=0):
    """A big skin drum."""
    r = np.random.default_rng(seed); n = int(SR * dec * 2.5); t = np.arange(n) / SR
    f = f0 * (1 + 0.9 * np.exp(-t * 30)); ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t / dec * 2.2) + 0.5 * np.sin(ph * 1.59) * np.exp(-t / dec * 4) + 0.3 * np.sin(ph * 2.14) * np.exp(-t / dec * 6)
    nz = r.standard_normal(n)
    skin = bp(nz, 150, 1800) * np.exp(-t * 28) * slap * 2 + lp(nz, 400) * np.exp(-t * 9) * 1.5
    return np.tanh((body + skin) * 1.4)

def hall(x, sec=2.2, wet=0.25):
    n = int(SR * sec); t = np.arange(n) / SR; out = x.copy()
    for c in range(2):
        ir = lp(rng.standard_normal(n), 5000) * np.exp(-t * 6.9 / sec); ir[:int(SR * 0.02)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += fftconvolve(x[:, c], ir)[:len(x)] * wet
    return out

class Perc:
    def __init__(s, score, loops=2):
        s.s = score; s.loops = loops; s.buf = np.zeros((int(SR * (score.sec * loops + 6)), 2))
        s.kit = {'lo': [drum(52, 0.9, 0.5, i) for i in range(3)], 'mid': [drum(88, 0.5, 0.8, i + 5) for i in range(3)], 'hi': [drum(140, 0.28, 1.0, i + 9) for i in range(3)]}
        r = np.random.default_rng(1); t = np.arange(int(SR * 0.25)) / SR
        s.kit['rim'] = [bp(r.standard_normal(len(t)), 900, 5000) * np.exp(-t * 30) + np.sin(2 * np.pi * 420 * t) * np.exp(-t * 40) * 0.5 for _ in range(3)]
        t = np.arange(int(SR * 1.2)) / SR
        s.kit['anvil'] = [sum(np.sin(2 * np.pi * f * (1 + i * 0.01) * t) * np.exp(-t * d) * g for f, d, g in ((1250, 6, 1), (1873, 8, .7), (2790, 10, .6), (3640, 14, .4), (5230, 20, .3))) * 0.35 for i in range(2)]
    def hit(s, k, beat, g=1.0, pan=0.0):
        smp = s.kit[k][s.s.R.randrange(len(s.kit[k]))]
        for l in range(s.loops):
            i = int(max(0, (beat + l * s.s.bars * 4) * 60 / s.s.bpm + s.s.R.uniform(-0.004, 0.004)) * SR)
            m = min(len(smp), len(s.buf) - i)
            s.buf[i:i + m, 0] += smp[:m] * g * (1 - pan) ; s.buf[i:i + m, 1] += smp[:m] * g * (1 + pan)

def master(x, drive=1.2):
    # tame the low end and lift presence so the tune reads on small speakers
    x = hp(x, 40)
    x = x - 0.4 * lp(x, 140) + 0.25 * bp(x, 700, 3500) + 0.9 * hp(x, 3000)
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * 0.16
    return np.tanh(x * drive) / drive * 1.25

def loop_out(name, s, mix, kbps=80):
    """Second pass carries the first pass's reverb tail, so it loops cleanly. A little padding each side."""
    n = int(round(s.sec * SR)); seg = mix[n:2 * n]
    seg = master(np.concatenate([seg, seg, seg]))[n:2 * n]
    pad = int(SR * 0.5)
    full = np.concatenate([seg[-pad:], seg, seg[:pad]])
    save(f'{WORK}/{name}_m.wav', full)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], check=True)
    print(name, round(s.sec, 3), flush=True)
    return round(n / SR, 4)

def add(a, b, g=1.0):
    n = max(len(a), len(b)); o = np.zeros((n, 2)); o[:len(a)] += a; o[:len(b)] += b * g; return o

def mn(r): return [r, r + 3, r + 7]
def mj(r): return [r, r + 4, r + 7]
C, Db, D, Eb, E, F, G, Ab, A, Bb, B = 48, 49, 50, 51, 52, 53, 55, 56, 57, 58, 59
t3 = 1 / 3

ORGAN, BELL, CELLO, VIOLA, CLAR, BSN, ENG, PAD, GLASS, PIANO = 19, 14, 42, 41, 71, 70, 69, 89, 92, 0

def orch(s):
    s.inst('str', STR, 105, 44, 100); s.inst('lo', STR, 110, 80, 90); s.inst('slow', SLOW, 100, 50, 110); s.inst('trem', TREM, 90, 70, 110)
    s.inst('cb', CB, 110, 76, 80); s.inst('vc', CELLO, 115, 70, 100); s.inst('horn', HORN, 115, 52, 110); s.inst('tbn', TBN, 110, 84, 100)
    s.inst('org', ORGAN, 90, 64, 120); s.inst('timp', TIMP, 120, 60, 100); s.inst('ch', CHOIR, 110, 60, 120); s.inst('ooh', OOH, 100, 70, 120)
    s.inst('bell', BELL, 90, 40, 120); s.inst('pizz', PIZZ, 105, 80, 90); s.inst('dr', None, 100, 64, 90)
    return s
def up(c, k=12): return [x + k for x in c]
def low(r): return r - 12 if r >= 45 else r

# The Inquisitor's theme, D minor, 8 bars: a solemn rising line that falls back by semitone.
THEME = [(62, 2), (69, 1.5), (70, .5), (69, 3), (65, 1), (67, 1.5), (69, .5), (70, 1), (74, 1), (73, 4),
         (74, 2), (72, 1), (70, 1), (69, 2), (65, 1), (67, 1), (70, 1.5), (69, .5), (67, 1), (64, 1), (62, 4)]
CH = [(D, mn), (D, mn), (G - 12, mn), (A - 12, mj), (Bb - 12, mj), (F, mn), (G - 12, mn), (D, mn)]
CH[5] = (F, mj)
# Lament for the fallen
LAMENT = [(74, 3), (72, 1), (70, 2), (69, 2), (67, 3), (69, 1), (65, 4), (70, 3), (72, 1), (74, 2), (77, 2), (76, 2), (73, 2), (74, 4)]
CH2 = [(Bb - 12, mj), (F, mj), (G - 12, mn), (D, mn), (G - 12, mn), (Bb - 12, mj), (A - 12, mj), (D, mn)]
# The daemon's motif: a tritone smile
DARK = [(50, 1), (51, 1), (50, .5), (56, 1.5), (55, 2), (53, 1), (51, 1), (50, 1), (51, 1), (50, .5), (58, 1.5), (57, 4)]

def cut(m, a, b):
    o, t = [], 0
    for p, d in m:
        if a - 1e-6 <= t < b - 1e-6: o.append((p, d))
        t += d
    return o

def theme():
    s = orch(Score(66, 16, 2)); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b = i * 4; c = q(r)
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, up(c), 62 + (10 if i >= 8 else 0)); s.n('org', b, 4, c, 48)
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 70 if i < 8 else 85)
        if i % 4 == 0: s.n('bell', b, 4, 62, 80); P.hit('lo', b, .7)
        if i >= 8: s.n('timp', b, 1, r if r < 53 else r - 12, 70); s.n('tbn', b, 4, c[:2], 55)
    s.mel('vc', 0, THEME, 100, -12); s.mel('horn', 16, cut(THEME, 16, 32), 80, -12)
    s.mel('str', 32, LAMENT, 92); s.mel('horn', 32, LAMENT, 70, -12)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .25), 3, .3))

def inquest():
    """Sparse, watchful: pizzicato pulse and a lone cello."""
    s = orch(Score(72, 16, 3)); s.ch['org'] = (s.ch['org'][0], ENG, 100, 50, 110); s.ch['bell'] = (s.ch['bell'][0], PIANO, 90, 44, 110)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (A - 12, mj), (D, mn), (G - 12, mn), (Eb, mj), (A - 12, mj)]
    for i in range(16):
        r, q = prog[i % 8]; b = i * 4; c = q(r)
        s.n('cb', b, 4, low(r), 70); s.n('slow', b, 4, [c[0] + 12, c[2] + 12], 50)
        for k, ix in enumerate([0, 2, 1, 2, 0, 2, 1, 2]):
            if k in (3, 7) and i % 2: continue
            s.n('pizz', b + k * .5, .4, c[ix] + 12, 72 if k % 4 == 0 else 52)
        if i % 2 == 0: s.n('bell', b + 1.5, 2, c[2] + 24, 50); s.n('bell', b + 2.5, 1.5, c[1] + 24, 42)
    s.mel('vc', 8, cut(THEME, 0, 8), 78, -12); s.mel('org', 24, [(69, 2), (70, 1), (69, 1), (65, 4)], 70)
    s.mel('vc', 40, cut(THEME, 16, 24), 80, -12); s.mel('org', 52, [(67, 2), (70, 2), (69, 3), (None, 1), (64, 4)], 68)
    loop_out('inquest', s, hall(s.render('inquest'), 2.5, .25), 64)

def dread():
    s = orch(Score(60, 12, 4)); s.ch['pizz'] = (s.ch['pizz'][0], GLASS, 90, 64, 120); P = Perc(s)
    for i in range(12):
        b = i * 4; r = [D, D, Eb, D, Ab - 12, G - 12][i % 6]
        s.n('cb', b, 4, low(r), 85); s.n('trem', b, 4, [r + 12, r + 18 if i % 2 else r + 13, r + 19], 55)
        s.n('pizz', b, 4, [r + 24, r + 25], 50)
        if i % 2 == 0: s.n('ooh', b, 8, [r + 12, r + 15, r + 18], 60); P.hit('lo', b, .6); P.hit('lo', b + .75, .35)
        if i % 4 == 3: s.n('bell', b + 2, 2, 68, 60)
    s.mel('tbn', 16, DARK, 70); s.mel('vc', 32, DARK[:6], 70, 12)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .3), 3.5, .35), 64)

BPROG = [(D, mn), (D, mn), (Bb - 12, mj), (A - 12, mj), (D, mn), (G - 12, mn), (Eb, mj), (A - 12, mj)]
def battle():
    s = orch(Score(132, 24, 5)); P = Perc(s)
    for i in range(24):
        r, q = BPROG[i % 8]; b = i * 4; c = q(r)
        s.n('cb', b, 4, low(r), 100)
        for k in range(8): s.n('lo', b + k * .5, .35, c[[0, 0, 1, 0, 2, 0, 1, 0][k]] + (12 if r < 45 else 0), 108 if k in (0, 3, 6) else 82)
        s.n('trem', b, 4, up(c), 70); s.n('ch', b, 4, up(c), 80 if i >= 8 else 60)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c[:2], 100 if k == 0 else 88)
        for k, v in ((0, 118), (1.5, 95), (3, 105)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
        P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 1, .6, -.3); P.hit('mid', b + 2.5, .7, .3); P.hit('mid', b + 3, .7); P.hit('hi', b + 3.5, .5, .2)
        for k in range(8): s.n('dr', b + k * .5, .2, 38, 70 if k % 2 == 0 else 45)
        if i % 4 == 2: P.hit('anvil', b + 2, .5, .3)
        if i % 8 == 0: s.n('dr', b, 2, 49, 100); s.n('bell', b, 3, 62, 90)
        if i % 8 == 7:
            for k in range(4): P.hit('hi', b + 3 + k * .25, .6 + k * .1)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .4), 2, .2))

def lead():
    s = orch(Score(132, 24, 6))
    s.mel('horn', 0, THEME, 112, -12); s.mel('str', 0, THEME, 100)
    s.mel('tbn', 32, DARK, 118); s.mel('horn', 32, DARK, 110, 12); s.mel('tbn', 48, DARK, 118); s.mel('ch', 48, DARK, 115, 12)
    s.mel('horn', 64, LAMENT, 115, -12); s.mel('str', 64, LAMENT, 110); s.mel('ch', 64, LAMENT, 105, -12)
    loop_out('lead', s, hall(s.render('lead'), 2.2, .25))

def sting(name, s, P=None, sec=6):
    a = s.render(name, 1, 5)
    if P: a = add(a, P.buf, .35)
    a = master(hall(a, 3, .3))[:int(SR * sec)]
    f = int(SR * 1.5); a[-f:] *= np.linspace(1, 0, f)[:, None]
    save(f'{WORK}/{name}_m.wav', a)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/{name}.mp3'], check=True)

def stingers():
    s = orch(Score(80, 2, 7)); P = Perc(s, 1)
    s.mel('horn', 0, [(57, .5), (62, .5), (69, 4)], 110); s.mel('str', 0, [(69, .5), (74, .5), (81, 4)], 95)
    for n, c in (('ch', up(mj(D))), ('org', mj(D)), ('tbn', mj(D))): s.n(n, 1, 4, c, 100)
    s.n('cb', 1, 4, 38, 100); s.n('bell', 1, 4, 74, 100); s.n('timp', 1, 1, 50, 120); P.hit('lo', 1, 1)
    sting('victory', s, P, 6)
    s = orch(Score(60, 2, 8)); P = Perc(s, 1)
    s.mel('vc', 0, [(53, 1), (52, 1), (50, 3)], 100); s.n('slow', 0, 5, mn(D), 90); s.n('ooh', 0, 5, up(mn(D)), 80); s.n('cb', 0, 5, 38, 100); s.n('bell', 0, 4, 62, 90); P.hit('lo', 0, 1)
    sting('defeat', s, P, 6)

def trailer():
    """Thirty seconds at 120 bpm: 4 s of dread, drive from 4 s, a held breath at 18 s, full force to the hit at 26 s."""
    s = orch(Score(120, 15, 9)); P = Perc(s, 1)
    s.n('cb', 0, 8, 38, 100); s.n('ooh', 0, 8, up(mn(D)), 90); s.n('bell', 0, 4, 62, 110); s.n('bell', 4, 4, 62, 100); P.hit('lo', 0, 1.2)
    s.mel('vc', 0, [(50, 2), (57, 1.5), (58, .5), (57, 3), (53, 1)], 110)
    for k in range(8): s.n('timp', 6 + k * .25, .25, 45, 60 + k * 8)
    prog = [(D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn), (Eb, mj), (A - 12, mj), (A - 12, mj), (D, mn), (Bb - 12, mj), (A - 12, mj)]
    for j, (r, q) in enumerate(prog):
        i = j + 2; b = i * 4; c = q(r)
        s.n('cb', b, 4, low(r), 110); s.n('trem', b, 4, up(c), 75 + j * 3)
        if i == 9:
            s.n('ooh', b, 4, up(c), 90)
            for k in range(16): s.n('timp', b + k * .25, .25, 45, 50 + k * 5)
            continue
        for k in range(8): s.n('lo', b + k * .5, .35, c[[0, 0, 1, 0, 2, 0, 1, 0][k]] + (12 if r < 45 else 0), 112 if k in (0, 3, 6) else 88)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 110); s.n('timp', b + k, .4, r if r < 53 else r - 12, 118)
        P.hit('lo', b, 1.1); P.hit('lo', b + 1.5, .8); P.hit('mid', b + 1, .6, -.3); P.hit('mid', b + 2.5, .8, .3); P.hit('mid', b + 3, .8); P.hit('hi', b + 3.5, .6)
        for k in range(8): s.n('dr', b + k * .5, .2, 38, 80 if k % 2 == 0 else 50)
        if i >= 4: s.n('ch', b, 4, up(c), 110)
        if i >= 10: s.n('org', b, 4, up(c), 100)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 115); P.hit('lo', b, 1.3); s.n('bell', b, 3, 62, 110)
    m1 = [(62, 2), (69, 1.5), (70, .5), (70, 3), (65, 1), (67, 1.5), (69, .5), (70, 1), (74, 1), (73, 4)]
    s.mel('horn', 8, m1, 115, -12); s.mel('str', 8, m1, 105)
    s.mel('horn', 24, [(62, 1), (63, 1), (62, .5), (68, 1.5), (67, 2), (65, 1), (63, 1), (64, 1), (67, 1), (69, 2)], 120, -12)
    s.mel('str', 24, [(62, 1), (63, 1), (62, .5), (68, 1.5), (67, 2), (65, 1), (63, 1), (64, 1), (67, 1), (69, 2)], 115, 12)
    fin = [(74, 1.5), (76, .5), (77, 2), (77, 1), (79, 1), (82, 2), (81, 2), (79, .5), (81, .5), (85, 1), (86, 7)]
    s.mel('str', 40, fin, 120); s.mel('horn', 40, fin, 122, -12); s.mel('ch', 40, fin, 115, -12)
    c = mn(D)
    s.n('str', 52, 7, up(c) + up(c, 24), 122); s.n('ch', 52, 7, up(c), 125); s.n('org', 52, 7, c + up(c), 120); s.n('tbn', 52, 7, c, 122); s.n('cb', 52, 7, 38, 122)
    s.n('dr', 52, 4, 49, 127); s.n('bell', 52, 6, 62, 127); P.hit('lo', 52, 1.6)
    for k in range(20): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 4)
    save(f'{WORK}/trailer_m.wav', master(hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]))

if __name__ == '__main__':
    for n in sys.argv[4:] or ['theme', 'inquest', 'dread', 'battle', 'lead', 'stingers']: globals()[n]()
