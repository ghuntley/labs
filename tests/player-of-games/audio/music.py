# Original score for The Player of Games, rendered with FluidSynth and a General MIDI soundfont.
# python music.py <soundfont.sf2> <work dir> <assets dir> [names...]
# Rendering helpers follow tests/xwing/audio/music.py.
import sys, os, subprocess, random
import numpy as np, soundfile as sf, mido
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
        mid = mido.MidiFile(ticks_per_beat=TPB); tr = mido.MidiTrack(); mid.tracks.append(tr)
        tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(s.bpm)))
        for c, prog, vol, pan, rev in s.ch.values():
            if prog is not None: tr.append(mido.Message('program_change', channel=c, program=prog))
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 10)): tr.append(mido.Message('control_change', channel=c, control=cc, value=v))
        msgs = []
        L = s.bars * 4
        for l in range(loops):
            for b, d, c, p, v in s.ev:
                t0 = int((b + l * L) * TPB); t1 = int((b + l * L + d) * TPB)
                msgs.append((t0, 1, mido.Message('note_on', channel=c, note=p, velocity=v)))
                msgs.append((max(t0 + 1, t1), 0, mido.Message('note_off', channel=c, note=p)))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: m.time = t - now; now = t; tr.append(m)
        tr.append(mido.MetaMessage('end_of_track', time=int(tail * s.bpm / 60 * TPB)))
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
        mid.save(mp)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-o', 'synth.reverb.room-size=0.85', '-o', 'synth.reverb.level=0.8', '-o', 'synth.reverb.damp=0.4', '-o', 'synth.polyphony=512', '-F', wp, SF2, mp], check=True)
        a, _ = sf.read(wp); return a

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
    sf.write(f'{WORK}/{name}_m.wav', full, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{OUT}/{name}.mp3'], check=True)
    print(name, round(s.sec, 3), flush=True)
    return round(n / SR, 4)

def add(a, b, g=1.0):
    n = max(len(a), len(b)); o = np.zeros((n, 2)); o[:len(a)] += a; o[:len(b)] += b * g; return o

def mn(r): return [r, r + 3, r + 7]
def mj(r): return [r, r + 4, r + 7]

PIANO, EP, CEL, GLOCK, VIB, MAR, HPSI, ORGAN, NYLON, BASS, SBASS, CLAR, BSN, EH, PAD, WARM, SWEEP, CRYS, KOTO, KALIMBA, SITAR, DULC, PAN = 0, 4, 8, 9, 11, 12, 6, 19, 24, 32, 38, 71, 70, 69, 91, 89, 95, 98, 107, 108, 104, 15, 75
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def p(s):
    """'C#4' -> midi"""
    v = NOTE[s[0]]; i = 1
    while s[i] in '#b': v += 1 if s[i] == '#' else -1; i += 1
    return 12 * (int(s[i:]) + 1) + v
def M(txt):
    """'D4:1.5 E4:.5 -:1' """
    return [(None if a == '-' else p(a), float(d)) for a, d in (t.split(':') for t in txt.split() if t != '|')]
Q = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'M7': [0, 4, 7, 11], 's': [0, 5, 7], 's2': [0, 2, 7], 'a9': [0, 4, 7, 14], 'm9': [0, 3, 7, 10, 14], 'd': [0, 3, 6], 'M9': [0, 4, 7, 11, 14], '5': [0, 7, 12]}
def ch(name):
    k = 2 if len(name) > 1 and name[1] in '#b' else 1
    r = p(name[:k] + '3')
    if r > 55: r -= 12
    return [r + i for i in Q[name[k:]]]
def prog(txt): return [ch(c) for c in txt.split()]
def up(c, k=12): return [x + k for x in c]
def lo(c): return c[0] - 12 if c[0] >= 48 else c[0]
def arp(s, inst, b, c, pat, step=.5, vel=60, dur=1, tr=12):
    tones = [x + tr for x in c] + [x + tr + 12 for x in c] + [x + tr + 24 for x in c]
    for i, k in enumerate(pat):
        if k is not None: s.n(inst, b + i * step, dur, tones[k % len(tones)], vel + (8 if i == 0 else 0))
def slow(m, f=2): return [(a, d * f) for a, d in m]
def cut(m, a, b):
    o, t = [], 0
    for x, d in m:
        if a - 1e-6 <= t < b - 1e-6: o.append((x, d))
        t += d
    return o

# The player's theme, D dorian. Eight bars.
THEME = M('D4:1.5 A4:.5 A4:1 G4:1 | F4:1.5 E4:.5 C4:2 | D4:1 F4:1 A4:1 D5:1 | C5:3 -:1 | B4:1.5 A4:.5 G4:1 B4:1 | A4:1.5 G4:.5 E4:2 | F4:1 G4:1 A4:1.5 C5:.5 | D5:4')
TCH = prog('Dm C Bb F G Am Bb Dm')
# The Empire's theme, D phrygian.
EMP = M('D3:1 D3:.5 Eb3:.5 D3:1 A2:1 | Bb2:1.5 A2:.5 G2:2 | D3:1 D3:.5 F3:.5 Eb3:1 D3:1 | C#3:3 -:1 | D3:1 A3:1 G3:.5 F3:.5 Eb3:1 | F3:1.5 Eb3:.5 D3:2 | Eb3:1 G3:1 F3:1 Eb3:1 | D3:4')
ECH = prog('Dm Gm Dm A Dm Bb Eb Dm')

def done(name, s, P=None, g=.35, wet=.22, kbps=64):
    a = s.render(name)
    if P: a = add(a, P.buf, g)
    return loop_out('m_' + name, s, hall(a, 2.6, wet), kbps)

def theme():
    s = Score(72, 16, 11)
    s.inst('str', SLOW, 100, 50, 100); s.inst('cb', CB, 100, 70, 80); s.inst('vc', VC, 110, 72, 90); s.inst('harp', HARP, 100, 36, 100)
    s.inst('horn', HORN, 110, 56, 100); s.inst('ch', CHOIR, 85, 64, 110); s.inst('cel', CEL, 90, 90, 110); s.inst('timp', TIMP, 110, 60, 90); s.inst('hi', STR, 95, 40, 100); s.inst('ob', OBOE, 100, 60, 100)
    for i in range(16):
        c = TCH[i % 8]; b = i * 4; big = i >= 8
        s.n('str', b, 4, up(c), 84 if big else 60); s.n('cb', b, 4, lo(c), 95 if big else 70)
        arp(s, 'harp', b, c, [0, 2, 3, 4, 5, 4, 3, 2], .5, 58, 1.5)
        if big: s.n('ch', b, 4, up(c), 80); s.n('timp', b, 1, lo(c) + 12 if lo(c) < 40 else lo(c), 90 if i % 2 == 0 else 65)
        elif i % 2: arp(s, 'cel', b + 2, c, [2, 1, 0, 1], .5, 55, 1, 24)
    s.mel('vc', 0, cut(THEME, 0, 16), 100, -12); s.mel('ob', 16, cut(THEME, 16, 32), 90)
    s.mel('horn', 32, THEME, 105, -12); s.mel('hi', 48, cut(THEME, 16, 32), 95, 12)
    for k in range(8): s.n('timp', 30 + k * .25, .25, 45, 40 + k * 7)
    return done('theme', s)

def calm():
    s = Score(76, 16, 12)
    s.inst('pno', PIANO, 105, 56, 90); s.inst('str', SLOW, 80, 70, 100); s.inst('fl', FLUTE, 100, 44, 100); s.inst('cl', CLAR, 100, 80, 100); s.inst('harp', HARP, 90, 30, 100); s.inst('cb', CB, 80, 64, 80)
    P = prog('F C Dm Bb F Am Bb C Dm Bb F C Bb F Gm C')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'pno', b, c, [0, 2, 3, 4, 5, 4, 3, 2], .5, 50, 1.5, 0)
        s.n('str', b, 4, up(c), 52); s.n('cb', b, 4, lo(c), 60)
    s.mel('fl', 0, M('A5:2 G5:1 F5:1 | E5:2 G5:2 | F5:1.5 E5:.5 D5:1 F5:1 | D5:3 -:1 | C5:1 F5:1 A5:1.5 G5:.5 | E5:3 C5:1 | D5:1.5 E5:.5 F5:1 G5:1 | E5:3 -:1'), 78)
    s.mel('cl', 32, M('A4:1.5 D5:.5 D5:1 C5:1 | Bb4:1.5 A4:.5 F4:2 | A4:1 C5:1 F5:1 E5:1 | G5:3 -:1 | F5:1.5 D5:.5 Bb4:2 | C5:1.5 A4:.5 F4:2 | G4:1 Bb4:1 D5:1 F5:1 | E5:2 G4:2'), 82)
    for i in range(8, 16, 2): arp(s, 'harp', i * 4 + 2, P[i], [0, 1, 2, 3], .25, 50, 2, 24)
    return done('calm', s)

def mystery():
    s = Score(66, 12, 13)
    s.inst('pad', WARM, 85, 64, 110); s.inst('vib', VIB, 105, 40, 110); s.inst('pz', PIZZ, 100, 84, 90); s.inst('cb', CB, 95, 64, 80); s.inst('cl', CLAR, 95, 70, 110); s.inst('trem', TREM, 70, 50, 110); s.inst('cel', CEL, 80, 96, 110)
    P = prog('Dm Bb Dm Eb Dm Gm Dm A Bb Gm Eb A')
    for i, c in enumerate(P):
        b = i * 4
        s.n('pad', b, 4, up(c), 60); s.n('cb', b, 4, lo(c), 70)
        for k, t in ((0, 0), (2, 1.5), (1, 2.5), (2, 3.5)): s.n('pz', b + t, .4, c[k] + 12, 70)
        arp(s, 'vib', b + .5, c, [3, None, 4, 5, None, 4, 2], .5, 55, 2)
        if i >= 8: s.n('trem', b, 4, up(c, 24)[:2], 45)
    s.mel('cl', 16, M('D4:3 E4:1 | F4:2 D4:2 | A4:3 G4:1 | E4:4 | F4:2 D5:2 | Bb4:3 G4:1 | G4:2 Bb4:1 Eb5:1 | C#5:4'), 72)
    s.mel('cel', 0, M('-:2 A5:1 F5:1 | D6:4 | -:2 A5:1 G5:1 | G5:4'), 55)
    return done('mystery', s, wet=.3)

def court():
    s = Score(92, 16, 14)
    s.inst('hp', HPSI, 95, 40, 80); s.inst('pz', PIZZ, 100, 84, 80); s.inst('str', STR, 90, 64, 90); s.inst('ob', OBOE, 105, 56, 90); s.inst('bsn', BSN, 100, 76, 80); s.inst('fl', FLUTE, 95, 44, 90); s.inst('cb', CB, 90, 64, 70); s.inst('dr', None, 70, 64, 60)
    P = prog('Gm Eb Cm D Gm Cm D Gm Bb F Gm D Eb Cm D D')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'hp', b, c, [0, 2, 3, 2, 4, 2, 3, 2], .5, 55, .5)
        for t in (0, 1.5, 2.5): s.n('pz', b + t, .4, up(c), 70)
        s.n('cb', b, 1.5, lo(c), 80); s.n('cb', b + 2, 1, lo(c) + 7, 65)
        s.n('str', b, 4, up(c), 50 if i < 8 else 65)
        for t in (1, 3, 3.5): s.n('dr', b + t, .2, 54, 50)
    s.mel('ob', 0, M('G4:1 Bb4:.5 D5:.5 C5:1 Bb4:1 | G4:2 Eb5:2 | Eb5:1 D5:.5 C5:.5 G4:1 C5:1 | A4:3 F#4:1 | G4:1 Bb4:.5 D5:.5 G5:1 F5:1 | Eb5:1.5 D5:.5 C5:2 | A4:1 C5:1 Bb4:1 A4:1 | G4:3 -:1'), 85)
    m2 = M('D5:1.5 F5:.5 Bb4:2 | C5:1.5 F5:.5 A4:2 | Bb4:1 D5:1 G5:1.5 F5:.5 | F#5:3 D5:1 | Eb5:1 G5:1 Bb5:1 G5:1 | Eb5:1.5 D5:.5 C5:2 | D5:1 F#5:1 A5:1 F#5:1 | D5:2 A4:2')
    s.mel('fl', 32, m2, 85); s.mel('bsn', 32, m2, 70, -24)
    return done('court', s)

def voyage():
    s = Score(64, 12, 15)
    s.inst('pad', PAD, 95, 64, 120); s.inst('sw', SWEEP, 70, 40, 120); s.inst('cr', CRYS, 90, 90, 120); s.inst('str', SLOW, 90, 56, 110); s.inst('cb', CB, 90, 64, 90); s.inst('horn', HORN, 100, 70, 120); s.inst('harp', HARP, 90, 30, 120)
    P = prog('DM9 E DM9 E Bm7 G DM9 E G A F#m Bm7')
    for i, c in enumerate(P):
        b = i * 4
        s.n('pad', b, 4, up(c[:3]), 70); s.n('cb', b, 4, lo(c), 75); s.n('str', b, 4, up(c[:3]), 55 if i < 4 else 70)
        if i % 2 == 0: s.n('sw', b, 8, c[0] + 12, 60)
        arp(s, 'cr', b, c, [0, None, 2, 4, None, 3, None, 5] if i % 2 else [5, None, 3, None, 4, 2, None, 1], .5, 50, 2)
        arp(s, 'harp', b, c, [0, 1, 2, 3, 4, 5], .25, 45, 2)
    s.mel('horn', 16, M('A3:1.5 E4:.5 E4:1 D4:1 | C#4:1.5 B3:.5 G#3:2 | A3:1 C#4:1 E4:1 A4:1 | G#4:4 | B3:1.5 D4:.5 G4:2 | E4:3 C#4:1 | C#4:1 E4:1 A4:1.5 F#4:.5 | D4:4'), 82)
    return done('voyage', s, wet=.35)

def empire():
    s = Score(84, 16, 16); P_ = Perc(s)
    s.inst('lo', STR, 105, 80, 80); s.inst('str', STR, 95, 44, 90); s.inst('cb', CB, 105, 70, 70); s.inst('tbn', TBN, 110, 80, 90); s.inst('horn', HORN, 115, 52, 100)
    s.inst('tuba', TUBA, 100, 70, 80); s.inst('ch', CHOIR, 95, 64, 110); s.inst('timp', TIMP, 115, 60, 90); s.inst('ob', EH, 100, 40, 100); s.inst('dr', None, 90, 64, 80)
    for i in range(16):
        c = ECH[i % 8]; b = i * 4; big = i >= 8
        s.n('cb', b, 4, lo(c), 95); s.n('str', b, 4, up(c), 80 if big else 58)
        for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 0][k]], (95 if k % 3 == 0 else 72) - (0 if big else 15))
        s.n('timp', b, 1, 50 if c[0] == 50 else lo(c) + 12 if lo(c) < 40 else lo(c), 100); s.n('timp', b + 2.5, .5, 45, 75)
        P_.hit('lo', b, .9); P_.hit('mid', b + 1.5, .5, -.3); P_.hit('mid', b + 3, .55, .3)
        if big:
            s.n('ch', b, 4, up(c), 85); s.n('tuba', b, 2, lo(c), 95); P_.hit('hi', b + 3.5, .5); P_.hit('lo', b + 2.5, .6)
            for k in range(4): s.n('dr', b + k + .5, .2, 38, 55)
    s.mel('tbn', 0, cut(EMP, 0, 16), 95); s.mel('ob', 16, cut(EMP, 16, 32), 90, 12)
    s.mel('horn', 32, EMP, 108, 12); s.mel('tbn', 32, EMP, 100)
    s.n('dr', 32, 2, 49, 90)
    return done('empire', s, P_, .35)

def think():
    """At the board: a patient ostinato that leaves room to think."""
    s = Score(88, 16, 17)
    s.inst('mar', MAR, 105, 40, 80); s.inst('pz', PIZZ, 100, 88, 80); s.inst('str', SLOW, 85, 64, 100); s.inst('vc', VC, 105, 70, 90); s.inst('cb', CB, 90, 64, 80); s.inst('cl', CLAR, 95, 50, 100); s.inst('timp', TIMP, 90, 60, 90); s.inst('harp', HARP, 85, 30, 100)
    P = prog('Dm Dm Bb C Dm Dm G A F C Dm Bb G Dm Bb A')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'mar', b, c, [0, 2, 3, 2, 4, 2, 3, 1], .5, 62, .5)
        for t, k in ((0, 0), (1.5, 2), (3, 1)): s.n('pz', b + t, .4, c[k], 80)
        s.n('str', b, 4, up(c), 50); s.n('cb', b, 3.5, lo(c), 70)
        if i % 4 == 0: s.n('timp', b, 1, 50, 70)
        if i % 4 == 3: arp(s, 'harp', b + 3, c, [0, 1, 2, 3], .25, 50, 1, 24)
    s.mel('vc', 16, M('D3:3 E3:1 | F3:2 A3:2 | B3:3 G3:1 | A3:4'), 85)
    s.mel('cl', 32, M('A4:1.5 C5:.5 C5:1 A4:1 | G4:3 E4:1 | F4:1 A4:1 D5:1.5 C5:.5 | Bb4:4'), 75)
    s.mel('vc', 48, M('D3:2 G3:2 | F3:2 A3:2 | Bb3:2 F3:2 | E3:4'), 85)
    return done('think', s)

def tense():
    s = Score(112, 16, 18); P_ = Perc(s)
    s.inst('lo', STR, 110, 80, 70); s.inst('trem', TREM, 85, 44, 90); s.inst('cb', CB, 105, 70, 70); s.inst('tbn', TBN, 105, 84, 80); s.inst('horn', HORN, 110, 52, 90)
    s.inst('timp', TIMP, 115, 60, 80); s.inst('ch', CHOIR, 85, 64, 100); s.inst('dr', None, 90, 64, 70); s.inst('hi', STR, 95, 36, 90)
    P = prog('Dm Dm Eb Dm Dm Dm Bb A Dm Dm Eb Dm Gm Gm Bb A')
    for i, c in enumerate(P):
        b = i * 4
        for k in range(8): s.n('lo', b + k * .5, .28, c[[0, 0, 1, 0, 2, 0, 1, 2][k]], 105 if k in (0, 3, 6) else 80)
        s.n('cb', b, 4, lo(c), 95); s.n('trem', b, 4, up(c), 60 + (i // 8) * 15)
        P_.hit('lo', b, 1); P_.hit('lo', b + 1.5, .7); P_.hit('mid', b + 2.5, .7, -.3); P_.hit('hi', b + 3, .6, .3); P_.hit('hi', b + 3.5, .5, -.2)
        for k in range(8): s.n('dr', b + k * .5, .2, 42 if k % 2 else 38, 45 if k % 2 else 60)
        if i % 2 == 0: s.n('tbn', b, .8, c, 100); s.n('tbn', b + 1.5, .5, c, 90)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 45, 60 + k * 7)
        if i >= 8: s.n('ch', b, 4, up(c), 80)
        if i in (0, 8): s.n('dr', b, 2, 49, 95)
    s.mel('horn', 16, cut(EMP, 0, 12), 105, 12); s.mel('horn', 28, M('C#4:4'), 105)
    s.mel('horn', 32, cut(EMP, 0, 16), 112, 12); s.mel('hi', 32, cut(EMP, 0, 16), 100, 24)
    m = M('G4:1.5 Bb4:.5 D5:2 | C5:1 Bb4:1 A4:1 G4:1 | F4:1.5 Bb4:.5 D5:2 | C#5:4')
    s.mel('horn', 48, m, 112, -12); s.mel('hi', 48, m, 100, 12)
    return done('tense', s, P_, .4, .18)

def night():
    s = Score(104, 16, 19)
    s.inst('bass', SBASS, 100, 64, 40); s.inst('ep', EP, 100, 44, 80); s.inst('pad', WARM, 80, 80, 100); s.inst('vib', VIB, 105, 70, 100); s.inst('sax', 66, 90, 56, 90); s.inst('dr', None, 100, 64, 40); s.inst('kal', KALIMBA, 90, 96, 90)
    P = prog('Am9 Am9 FM7 E7 Am9 Am9 Dm7 E7 FM7 G Em7 Am9 Dm7 G CM7 E7')
    for i, c in enumerate(P):
        b = i * 4; r = lo(c)
        for t, o, d in ((0, 0, .7), (.75, 0, .2), (1.5, 12, .4), (2.5, 7, .4), (3, 10 if len(c) > 3 and c[3] - c[0] == 10 else 12, .4), (3.5, 7, .4)): s.n('bass', b + t, d, r + o, 90)
        for t in (.5, 2, 3.25): s.n('ep', b + t, .6, up(c[1:]), 65)
        s.n('pad', b, 4, up(c[:3]), 55)
        for t in (0, 1.75, 2.5): s.n('dr', b + t, .2, 36, 100)
        for t in (1, 3): s.n('dr', b + t, .2, 39, 80)
        for k in range(8): s.n('dr', b + k * .5, .1, 42, 60 if k % 2 else 40)
        arp(s, 'kal', b, c, [None, 2, None, 4, 3, None, 5, None], .5, 60, .5)
    s.mel('vib', 0, M('E5:1.5 G5:.5 A5:1 -:1 | C6:1 B5:.5 A5:.5 E5:2 | A5:1.5 G5:.5 E5:2 | G#5:3 -:1'), 80)
    s.mel('sax', 16, M('A3:1 C4:.5 E4:1.5 D4:1 | C4:3 -:1 | D4:.5 F4:.5 A4:1 G4:1 F4:1 | E4:3 -:1'), 85)
    s.mel('sax', 32, M('C5:1.5 A4:.5 G4:1 F4:1 | G4:1 B4:1 D5:2 | B4:1.5 G4:.5 E4:2 | A4:3 -:1'), 85)
    s.mel('vib', 48, M('F5:1 A5:1 C6:2 | B5:1.5 G5:.5 D5:2 | E5:1 G5:1 B5:2 | G#5:2 E5:2'), 80)
    return done('night', s, wet=.12)

def sorrow():
    s = Score(60, 12, 20)
    s.inst('pno', PIANO, 105, 56, 100); s.inst('str', SLOW, 95, 70, 110); s.inst('vc', VC, 110, 76, 100); s.inst('cb', CB, 85, 64, 90); s.inst('vn', 40, 95, 44, 110); s.inst('ch', OOH, 75, 64, 120)
    P = prog('Dm Bb Gm A Dm F Gm A Bb F Gm A')
    for i, c in enumerate(P):
        b = i * 4
        s.n('str', b, 4, up(c), 55 + i * 2); s.n('cb', b, 4, lo(c), 65)
        arp(s, 'pno', b, c, [0, 2, 3, 4], 1, 48, 2, 0)
        if i >= 8: s.n('ch', b, 4, up(c), 60)
    s.mel('pno', 0, M('A5:2 F5:1 E5:1 | D5:4 | Bb4:2 D5:1 G5:1 | E5:4'), 65)
    s.mel('vc', 16, M('D3:1.5 A3:.5 A3:1 G3:1 | F3:3 C3:1 | D3:1 G3:1 Bb3:1.5 A3:.5 | A3:4'), 95)
    s.mel('vn', 32, M('D5:1.5 F5:.5 F5:2 | C5:3 A4:1 | Bb4:1.5 D5:.5 G5:1 F5:1 | E5:4'), 80)
    return done('sorrow', s, wet=.3)

def stingers():
    def one(name, bpm, bars, fn):
        s = Score(bpm, bars, 2)
        s.inst('str', STR, 105, 44, 100); s.inst('horn', HORN, 115, 56, 100); s.inst('ch', CHOIR, 95, 64, 110); s.inst('harp', HARP, 105, 30, 100); s.inst('timp', TIMP, 115, 60, 90); s.inst('cb', CB, 100, 70, 80); s.inst('cel', CEL, 100, 90, 110); s.inst('tpt', TRPT, 95, 74, 90); s.inst('vc', VC, 110, 72, 100)
        fn(s); a = hp(hall(s.render(name, 1, 3), 2.4, .22), 40); a = a / (np.abs(a).max() + 1e-9) * .75
        a[-SR:] *= np.linspace(1, 0, SR)[:, None]
        sf.write(f'{WORK}/{name}.wav', a, SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}.wav', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/m_{name}.mp3'], check=True)
    def victory(s):
        m = M('D4:.5 A4:.5 A4:.5 G4:.5 A4:1 C5:1 D5:4')
        s.mel('horn', 0, m, 112); s.mel('tpt', 0, m, 95, 12)
        for t, c, d in ((0, 'Dm', 2), (2, 'Bb', 1), (3, 'C', 1), (4, 'D', 4)):
            c = ch(c); s.n('str', t, d, up(c) + [c[0] + 24], 105); s.n('ch', t, d, up(c), 100); s.n('cb', t, d, lo(c), 105); s.n('timp', t, 1, 50, 110)
        arp(s, 'harp', 4, ch('D'), [0, 1, 2, 3, 4, 5, 6, 7], .125, 80, 2)
    def defeat(s):
        s.mel('vc', 0, M('A3:1 G3:.5 F3:.5 E3:1 D3:3'), 100)
        for t, c, d in ((0, 'Bb', 2), (2, 'A', 1), (3, 'Dm', 3)):
            c = ch(c); s.n('str', t, d, c, 80); s.n('cb', t, d, lo(c), 85)
        s.n('timp', 3, 1, 50, 90)
    def clear(s):
        arp(s, 'harp', 0, ch('D'), [0, 1, 2, 3, 4, 5], .25, 85, 2); s.mel('cel', .5, M('A5:.5 D6:.5 F#6:2'), 80)
        s.n('str', 0, 3, up(ch('D')), 70); s.n('horn', 1, 2.5, up(ch('D'))[:2], 70)
    for n, f in (('victory', victory), ('defeat', defeat), ('clear', clear)): one(n, 100, 2, f)

def trailer():
    """Thirty seconds: hush, build, the Empire, the player's answer."""
    s = Score(120, 15, 21); P_ = Perc(s, 1)
    s.inst('str', STR, 105, 44, 90); s.inst('lo', STR, 110, 80, 80); s.inst('hi', STR, 95, 36, 100); s.inst('trem', TREM, 90, 70, 100); s.inst('cb', CB, 110, 76, 70)
    s.inst('horn', HORN, 120, 52, 100); s.inst('tpt', TRPT, 100, 74, 90); s.inst('tbn', TBN, 110, 84, 90); s.inst('tuba', TUBA, 105, 70, 80); s.inst('timp', TIMP, 120, 60, 90)
    s.inst('ch', CHOIR, 100, 64, 110); s.inst('harp', HARP, 105, 30, 100); s.inst('cel', CEL, 100, 90, 110); s.inst('dr', None, 100, 64, 80)
    P = prog('Dm Bb Dm Eb Dm A Dm C Bb F G A Bb D D')
    for i, c in enumerate(P[:13]):
        b = i * 4
        s.n('cb', b, 4, lo(c), 100); s.n('trem' if i < 6 else 'str', b, 4, up(c), 65 + i * 3)
        if i < 2: arp(s, 'cel', b, c, [0, 2, 3, 5, 4, 3, 2, 1], .5, 70, 1, 24)
        else:
            for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105 if k % 3 == 0 else 85)
            P_.hit('lo', b, 1); P_.hit('lo', b + 1.5, .7); P_.hit('mid', b + 2.5, .7, -.3); P_.hit('mid', b + 3, .7, .3); P_.hit('hi', b + 3.5, .6)
            for k in range(16):
                if k % 2 == 0 or i >= 10: s.n('dr', b + k / 4, .2, 38, 75 if k % 4 == 0 else 48)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100)
        if i >= 6: s.n('ch', b, 4, up(c), 105)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 110)
    s.mel('horn', 0, M('D4:1.5 A4:.5 A4:2 F4:1.5 E4:.5 D4:2'), 95, -12)
    s.mel('tbn', 8, cut(EMP, 0, 12) + M('C#3:4'), 115); s.mel('horn', 8, cut(EMP, 0, 12) + M('C#3:4'), 110, 12)
    m = cut(THEME, 0, 20) + M('A4:1.5 G4:.5 E4:1 A4:1 | Bb4:1 D5:1 F5:2 | F#5:6')
    s.mel('tpt', 24, m, 110, 12); s.mel('horn', 24, m, 118); s.mel('hi', 24, m, 110, 12)
    c = ch('D')
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('tuba', 52, 7, 38, 120); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 127); P_.hit('lo', 52, 1.5)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P_.buf, .4), 2.4, .2)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

if __name__ == '__main__':
    import json
    names = sys.argv[4:] or ['theme', 'calm', 'mystery', 'court', 'voyage', 'empire', 'think', 'tense', 'night', 'sorrow', 'stingers']
    for n in names:
        r = globals()[n]()
        if r: open(f'{WORK}/{n}.len', 'w').write(str(r))
