# Original score for Project Hail Mary, rendered with FluidSynth and a General MIDI soundfont.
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
Q = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'M7': [0, 4, 7, 11], 's': [0, 5, 7], 's2': [0, 2, 7], 'a9': [0, 4, 7, 14], 'm9': [0, 3, 7, 10, 14], 'd': [0, 3, 6], 'M9': [0, 4, 7, 11, 14], '5': [0, 7, 12], 'm11': [0, 3, 7, 10, 17], 'L': [0, 4, 7, 18]}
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

HALO, BOW, NEWAGE, POLY, SYNSTR, BOTTLE, STEEL, OCAR, MBOX, WOOD = 94, 92, 88, 90, 50, 76, 25, 79, 10, 115
# The mission theme, in C. A rising fifth and a reach for the ninth. Eight bars.
THEME = M('G4:1 C5:1 D5:1.5 E5:.5 | E5:3 D5:1 | B4:1 D5:1 G5:1.5 F#5:.5 | E5:4 | A4:1 C5:1 G5:1.5 F5:.5 | E5:2 C5:2 | D5:1 E5:1 F5:1 A5:1 | G5:4')
TCH = prog('Ca9 Am7 Em7 Em7 FM7 C Dm7 Gs')
# Rocky's theme: built from the six tones of the Eridian scale (A C D E G B).
ROCKY = M('A4:1 E5:1 D5:1 G5:1 | E5:3 B4:1 | C5:1 G5:1 E5:1 D5:1 | A4:4 | E5:1 G5:1 B5:1.5 A5:.5 | G5:2 E5:2 | D5:1 C5:1 D5:1 E5:1 | A4:4')
Q['6'] = [0, 4, 7, 9]; Q['m6'] = [0, 3, 7, 9]
RCH = prog('Am9 CM7 Em7 Am9 CM7 G6 Ds Am9')

def done(name, s, P=None, g=.35, wet=.24, kbps=64):
    a = s.render(name)
    if P: a = add(a, P.buf, g)
    return loop_out('m_' + name, s, hall(a, 2.8, wet), kbps)

def tp(c):
    r = lo(c)
    return r + 12 if r < 40 else r

def theme():
    s = Score(80, 16, 31)
    s.inst('str', SLOW, 100, 50, 100); s.inst('cb', CB, 100, 70, 80); s.inst('vc', VC, 110, 72, 90); s.inst('pno', PIANO, 100, 40, 100)
    s.inst('horn', HORN, 110, 56, 100); s.inst('ch', CHOIR, 90, 64, 110); s.inst('cel', CEL, 85, 90, 110); s.inst('timp', TIMP, 110, 60, 90); s.inst('hi', STR, 95, 40, 100); s.inst('fl', FLUTE, 100, 60, 100); s.inst('org', ORGAN, 70, 64, 110)
    for i in range(16):
        c = TCH[i % 8]; b = i * 4; big = i >= 8
        s.n('str', b, 4, up(c[:3]), 84 if big else 58); s.n('cb', b, 4, lo(c), 95 if big else 68)
        arp(s, 'pno', b, c, [0, 2, 3, 4, 5, 4, 3, 2], .5, 55, 1.5)
        if big: s.n('ch', b, 4, up(c[:3]), 82); s.n('org', b, 4, c[:3], 60); s.n('timp', b, 1, tp(c), 90 if i % 2 == 0 else 65)
        elif i % 2: arp(s, 'cel', b + 2, c, [2, 1, 0, 1], .5, 52, 1, 24)
    s.mel('vc', 0, cut(THEME, 0, 16), 100, -12); s.mel('fl', 16, cut(THEME, 16, 32), 88, 12)
    s.mel('horn', 32, THEME, 105, -12); s.mel('hi', 48, cut(THEME, 16, 32), 95, 12)
    for k in range(8): s.n('timp', 30 + k * .25, .25, 43, 40 + k * 7)
    return done('theme', s)

def mystery():
    s = Score(64, 12, 32)
    s.inst('pad', HALO, 85, 64, 115); s.inst('vib', VIB, 100, 40, 115); s.inst('cb', CB, 95, 64, 90); s.inst('cl', CLAR, 95, 70, 110); s.inst('trem', TREM, 70, 50, 110); s.inst('pno', PIANO, 95, 84, 110); s.inst('bow', BOW, 70, 30, 120)
    P = prog('Em9 CM7 Em9 Am9 Em9 CM7 Am9 Bs CM7 Am9 FM7 Bs')
    for i, c in enumerate(P):
        b = i * 4
        s.n('pad', b, 4, up(c[:3]), 62); s.n('cb', b, 4, lo(c), 72)
        if i % 2 == 0: s.n('bow', b, 8, c[0] + 24, 50)
        arp(s, 'vib', b + .5, c, [3, None, 4, 6, None, 5, 2], .5, 52, 2)
        for t in (0, 1.5): s.n('pno', b + t, 1.5, c[0], 55)
        if i >= 8: s.n('trem', b, 4, up(c, 24)[:2], 42)
    s.mel('cl', 16, M('B4:3 D5:1 | E5:2 B4:2 | C5:3 A4:1 | B4:4 | G4:2 E5:2 | C5:3 A4:1 | A4:2 C5:1 E5:1 | B4:4'), 70)
    s.mel('pno', 0, M('-:2 B5:1 G5:1 | E6:4 | -:2 B5:1 A5:1 | A5:4'), 52)
    return done('mystery', s, wet=.32)

def earth():
    s = Score(84, 16, 33)
    s.inst('gtr', NYLON, 110, 44, 70); s.inst('pno', PIANO, 100, 76, 80); s.inst('bass', BASS, 95, 64, 60); s.inst('str', SLOW, 75, 70, 100); s.inst('cl', CLAR, 100, 56, 90); s.inst('dr', None, 70, 64, 50)
    P = prog('G D Em C G D C D Em C G D C G Am7 D')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'gtr', b, c, [0, 2, 3, 4, 1, 2, 3, 4], .5, 62, 1.2, 0)
        s.n('bass', b, 1.5, lo(c), 75); s.n('bass', b + 2.5, 1, lo(c) + 7, 60)
        s.n('str', b, 4, up(c), 45 if i < 8 else 58)
        if i >= 4:
            for k in range(8): s.n('dr', b + k * .5, .1, 70, 45 if k % 2 else 30)
            s.n('dr', b + 1, .1, 37, 45); s.n('dr', b + 3, .1, 37, 45)
    s.mel('pno', 0, M('B4:1.5 D5:.5 G5:2 | F#5:1.5 E5:.5 D5:2 | E5:1 G5:1 B5:1.5 A5:.5 | G5:3 -:1 | D5:1 G5:1 A5:1 B5:1 | A5:3 F#5:1 | E5:1.5 G5:.5 E5:1 C5:1 | D5:4'), 70)
    s.mel('cl', 32, M('G4:1.5 B4:.5 E5:2 | E5:1 D5:1 C5:2 | B4:1 D5:1 G5:1.5 D5:.5 | F#5:3 -:1 | E5:1.5 D5:.5 C5:1 E5:1 | D5:2 B4:2 | C5:1 E5:1 A4:1 C5:1 | A4:4'), 80)
    return done('earth', s, wet=.16)

def wonder():
    s = Score(60, 12, 34)
    s.inst('pad', PAD, 95, 64, 120); s.inst('sw', SWEEP, 70, 40, 120); s.inst('cr', CRYS, 90, 90, 120); s.inst('str', SLOW, 95, 56, 115); s.inst('cb', CB, 90, 64, 90); s.inst('horn', HORN, 100, 70, 120); s.inst('harp', HARP, 90, 30, 120); s.inst('ch', CHOIR, 85, 64, 120); s.inst('hi', SLOW, 85, 80, 120)
    P = prog('CM9 D CM9 D Am9 FM7 C G Am7 FM7 Ab Bb')
    for i, c in enumerate(P):
        b = i * 4
        s.n('pad', b, 4, up(c[:3]), 70); s.n('cb', b, 4, lo(c), 78); s.n('str', b, 4, up(c[:3]), 58 + i * 2)
        if i % 2 == 0: s.n('sw', b, 8, c[0] + 12, 58)
        arp(s, 'cr', b, c, [0, None, 2, 4, None, 3, None, 5] if i % 2 else [5, None, 3, None, 4, 2, None, 1], .5, 48, 2)
        arp(s, 'harp', b, c, [0, 1, 2, 3, 4, 5], .25, 45, 2)
        if i >= 6: s.n('ch', b, 4, up(c[:3]), 72); s.n('hi', b, 4, c[2] + 24, 60)
    s.mel('horn', 16, cut(THEME, 0, 16), 82, -12)
    s.mel('horn', 32, M('C4:1 E4:1 A4:2 | G4:1 F4:1 E4:2 | Eb4:2 Ab4:2 | F4:2 Bb4:2'), 90)
    return done('wonder', s, wet=.36)

def sorrow():
    s = Score(60, 12, 35)
    s.inst('pno', PIANO, 105, 56, 100); s.inst('str', SLOW, 95, 70, 110); s.inst('vc', VC, 110, 76, 100); s.inst('cb', CB, 85, 64, 90); s.inst('vn', 40, 92, 44, 110); s.inst('ch', OOH, 75, 64, 120)
    P = prog('Am F C Em Am F Dm E F C Dm E')
    for i, c in enumerate(P):
        b = i * 4
        s.n('str', b, 4, up(c), 52 + i * 2); s.n('cb', b, 4, lo(c), 64)
        arp(s, 'pno', b, c, [0, 2, 3, 4], 1, 46, 2, 0)
        if i >= 8: s.n('ch', b, 4, up(c), 58)
    s.mel('pno', 0, M('E5:1 A5:1 B5:1.5 C6:.5 | C6:3 A5:1 | G5:1 C6:1 E6:2 | B5:4'), 62)
    s.mel('vc', 16, M('E3:1 A3:1 B3:1.5 C4:.5 | C4:3 A3:1 | F3:1 A3:1 D4:1.5 C4:.5 | B3:4'), 95)
    s.mel('vn', 32, M('A5:1.5 C6:.5 C6:2 | G5:3 E5:1 | F5:1.5 A5:.5 D6:1 C6:1 | B5:4'), 76)
    return done('sorrow', s, wet=.3)

def think():
    """A patient pulse that leaves room to think."""
    s = Score(92, 16, 36)
    s.inst('mar', MAR, 105, 40, 80); s.inst('pz', PIZZ, 100, 88, 80); s.inst('pad', WARM, 80, 64, 100); s.inst('vc', VC, 100, 70, 90); s.inst('cb', CB, 90, 64, 80); s.inst('cl', CLAR, 95, 50, 100); s.inst('kal', KALIMBA, 90, 100, 100); s.inst('dr', None, 70, 64, 60)
    P = prog('Am9 Am9 FM7 G Am9 Am9 C G FM7 C Am7 G FM7 G Em7 Am9')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'mar', b, c, [0, 2, 3, 2, 4, 2, 3, 1], .5, 58, .5)
        for t, k in ((0, 0), (1.5, 2), (3, 1)): s.n('pz', b + t, .4, c[k], 76)
        s.n('pad', b, 4, up(c[:3]), 52); s.n('cb', b, 3.5, lo(c), 66)
        if i % 2: arp(s, 'kal', b + 1, c, [4, None, 5, 6], .5, 50, .8)
        for k in range(4): s.n('dr', b + k + .5, .1, 42, 32)
    s.mel('vc', 16, M('A3:3 B3:1 | C4:2 E4:2 | E4:3 C4:1 | D4:4'), 80)
    s.mel('cl', 32, M('A4:1.5 C5:.5 E5:2 | D5:1 C5:1 G4:2 | A4:1 C5:1 E5:1.5 G5:.5 | D5:4'), 70)
    s.mel('vc', 48, M('F3:2 A3:2 | G3:2 B3:2 | G3:2 E3:2 | A3:4'), 80)
    return done('think', s)

def tense():
    s = Score(100, 16, 37); P_ = Perc(s)
    s.inst('lo', STR, 105, 80, 70); s.inst('trem', TREM, 80, 44, 100); s.inst('cb', CB, 105, 70, 70); s.inst('sb', SBASS, 85, 64, 40); s.inst('horn', HORN, 105, 52, 100); s.inst('timp', TIMP, 105, 60, 80); s.inst('pno', PIANO, 95, 40, 90); s.inst('dr', None, 80, 64, 60)
    P = prog('Am Am F Am Am Am Dm E Am Am F Am Dm Dm F E')
    for i, c in enumerate(P):
        b = i * 4
        for k in range(8): s.n('lo', b + k * .5, .28, c[[0, 0, 2, 0, 1, 0, 2, 0][k]], 92 if k in (0, 3, 6) else 70)
        for k in range(16): s.n('sb', b + k * .25, .18, lo(c), 70 if k % 4 == 0 else 50)
        s.n('cb', b, 4, lo(c), 90); s.n('trem', b, 4, up(c), 55 + (i // 8) * 12)
        P_.hit('lo', b, .8); P_.hit('lo', b + 2.5, .5)
        for k in range(8): s.n('dr', b + k * .5, .1, 42, 45 if k % 2 else 60)
        s.n('pno', b, .5, c[0] + 24, 70); s.n('pno', b + .75, .5, c[2] + 24, 60); s.n('pno', b + 1.5, .5, c[1] + 24, 65)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 45, 50 + k * 6)
    s.mel('horn', 16, M('A3:3 C4:1 | B3:4 | A3:3 F3:1 | G#3:4'), 92)
    s.mel('horn', 40, M('A3:1 C4:1 F4:2 | E4:4 | D4:1.5 F4:.5 A4:2 | F4:2 D4:2 | C4:2 F4:2 | E4:4'), 100)
    return done('tense', s, P_, .35, .2)

def school():
    s = Score(112, 16, 38)
    s.inst('pz', PIZZ, 110, 44, 70); s.inst('gl', GLOCK, 85, 90, 90); s.inst('bsn', BSN, 105, 76, 70); s.inst('cl', CLAR, 105, 56, 80); s.inst('fl', FLUTE, 100, 40, 90); s.inst('mar', MAR, 95, 84, 70); s.inst('dr', None, 80, 64, 50); s.inst('str', SLOW, 70, 64, 90)
    P = prog('F C Dm Bb F Am Bb C Dm Am Bb F Gm C F C')
    for i, c in enumerate(P):
        b = i * 4
        s.n('bsn', b, .5, lo(c) + 12, 85); s.n('bsn', b + 2, .5, lo(c) + 19, 75); s.n('bsn', b + 3.5, .4, lo(c) + 12, 65)
        for t in (1, 1.5, 3): s.n('pz', b + t, .3, up(c), 75)
        arp(s, 'mar', b, c, [0, None, 2, 3, None, 4, 2, None], .5, 55, .4)
        s.n('str', b, 4, up(c), 42)
        s.n('dr', b, .1, 36, 70); s.n('dr', b + 2, .1, 36, 60)
        for t in (1, 3): s.n('dr', b + t, .1, 37, 65)
        for k in range(8): s.n('dr', b + k * .5, .1, 70, 50 if k % 2 else 35)
    m = M('C5:.5 F5:.5 A5:.5 F5:.5 G5:1 -:1 | E5:.5 G5:.5 C6:.5 G5:.5 E5:1 -:1 | D5:.5 F5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F5:1 | D5:1 F5:1 Bb5:1 -:1 | A5:.5 G5:.5 F5:.5 C5:.5 F5:1 A5:1 | C6:1.5 A5:.5 E5:2 | D5:.5 F5:.5 Bb5:1 A5:.5 G5:.5 F5:1 | G5:2 E5:1 -:1')
    s.mel('cl', 0, m, 88, 0, .7); s.mel('gl', 16, cut(m, 16, 32), 55, 12)
    m2 = M('A5:1 F5:.5 A5:.5 D6:1.5 -:.5 | C6:1 A5:.5 C6:.5 E6:2 | D6:.5 C6:.5 Bb5:.5 A5:.5 G5:1 Bb5:1 | A5:3 -:1 | G5:.5 A5:.5 Bb5:1 D6:1 Bb5:1 | C6:.5 Bb5:.5 G5:1 E5:2 | F5:1 A5:1 C6:1 A5:1 | G5:2 -:2')
    s.mel('fl', 32, m2, 88, 0, .75); s.mel('gl', 32, cut(m2, 0, 16), 50)
    return done('school', s, wet=.14)

def stratt():
    s = Score(96, 16, 39)
    s.inst('pno', PIANO, 105, 50, 80); s.inst('lo', STR, 100, 80, 80); s.inst('str', SLOW, 90, 44, 100); s.inst('cb', CB, 100, 70, 80); s.inst('horn', HORN, 100, 56, 100); s.inst('vc', VC, 105, 76, 90); s.inst('timp', TIMP, 100, 60, 80); s.inst('dr', None, 80, 64, 60)
    P = prog('Cm Cm Ab G Cm Cm Fm G Ab Eb Fm G Cm Ab Fm G')
    for i, c in enumerate(P):
        b = i * 4
        for t in (0, .75, 1.5, 2.5, 3): s.n('pno', b + t, .4, up(c), 68 if t == 0 else 56)
        for k in range(4): s.n('lo', b + k, .4, c[0], 85 if k == 0 else 70)
        s.n('cb', b, 4, lo(c), 85); s.n('str', b, 4, up(c), 55 if i < 8 else 68)
        for k in range(4): s.n('dr', b + k + .5, .1, 37, 40)
        if i % 2 == 0: s.n('timp', b, 1, tp(c), 85)
    m = M('C4:2 G3:1 C4:1 | Eb4:3 D4:1 | C4:2 Ab3:2 | B3:4 | C4:2 G4:2 | G4:1.5 F4:.5 Eb4:2 | F4:2 Ab4:2 | G4:4')
    s.mel('vc', 0, m, 95, -12)
    s.mel('horn', 32, M('Eb4:3 C4:1 | Bb3:4 | C4:2 F4:2 | D4:4'), 92); s.mel('horn', 48, cut(m, 16, 32), 98)
    return done('stratt', s)

def hope():
    s = Score(76, 12, 40)
    s.inst('pno', PIANO, 105, 50, 100); s.inst('str', SLOW, 100, 70, 110); s.inst('cb', CB, 90, 64, 90); s.inst('horn', HORN, 105, 56, 110); s.inst('hi', STR, 90, 40, 110); s.inst('ch', OOH, 85, 64, 120); s.inst('cel', CEL, 80, 96, 110)
    P = prog('Ca9 Am7 Em7 Em7 FM7 C Dm7 G Ab Bb C G')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'pno', b, c, [0, 2, 3, 4, 5, 4, 3, 2], .5, 52 + i, 1.5)
        s.n('str', b, 4, up(c[:3]), 55 + i * 3); s.n('cb', b, 4, lo(c), 65 + i * 2)
        if i >= 4: s.n('ch', b, 4, up(c[:3]), 65)
        if i % 2 == 0: arp(s, 'cel', b, c, [3, 4, 5], .5, 45, 1.5, 24)
    s.mel('pno', 0, cut(THEME, 0, 16), 70, 12)
    s.mel('horn', 16, cut(THEME, 16, 32), 95, -12)
    m = M('C5:1 Eb5:1 Ab5:2 | G5:1 F5:1 D5:2 | E5:1 G5:1 C6:2 | B5:4')
    s.mel('hi', 32, m, 90); s.mel('horn', 32, m, 95, -12)
    return done('hope', s, wet=.3)

def voyage():
    s = Score(104, 16, 41); P_ = Perc(s)
    s.inst('lo', STR, 105, 80, 80); s.inst('str', STR, 95, 44, 100); s.inst('cb', CB, 100, 70, 80); s.inst('horn', HORN, 112, 56, 100); s.inst('tpt', TRPT, 90, 74, 90); s.inst('timp', TIMP, 110, 60, 90); s.inst('hi', STR, 95, 36, 100); s.inst('poly', POLY, 70, 96, 90); s.inst('dr', None, 85, 64, 70); s.inst('ch', CHOIR, 80, 64, 110)
    for i in range(16):
        c = TCH[i % 8]; b = i * 4; big = i >= 8
        for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 2, 0, 2, 1, 2, 0, 2][k]], 95 if k % 3 == 0 else 75)
        arp(s, 'poly', b, c, [0, 2, 3, 5, 4, 3, 2, 3], .5, 50, .4)
        s.n('cb', b, 4, lo(c), 92); s.n('str', b, 4, up(c[:3]), 78 if big else 62)
        s.n('timp', b, 1, tp(c), 95); s.n('timp', b + 2.5, .5, tp(c), 70)
        P_.hit('lo', b, .7); P_.hit('mid', b + 1.5, .4, -.3); P_.hit('mid', b + 3, .45, .3)
        for t in (1, 3, 3.5): s.n('dr', b + t, .1, 38, 55)
        if big: s.n('ch', b, 4, up(c[:3]), 78)
    s.mel('horn', 0, THEME, 100, -12)
    s.mel('hi', 32, THEME, 98, 12); s.mel('horn', 32, THEME, 105); s.mel('tpt', 48, cut(THEME, 16, 32), 85)
    s.n('dr', 32, 2, 49, 85)
    return done('voyage', s, P_, .32)

def calm():
    s = Score(68, 12, 42)
    s.inst('ep', EP, 100, 50, 100); s.inst('pad', WARM, 85, 70, 110); s.inst('fl', FLUTE, 95, 44, 110); s.inst('cb', CB, 80, 64, 90); s.inst('vib', VIB, 85, 90, 110); s.inst('str', SLOW, 75, 60, 110)
    P = prog('FM7 CM7 Am9 Em7 FM7 CM7 Dm7 Gs FM7 G Em7 Am9')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'ep', b, c, [0, 2, 3, 4, None, 3, 2, None], .5, 50, 2)
        s.n('pad', b, 4, up(c[:3]), 55); s.n('cb', b, 4, lo(c), 58); s.n('str', b, 4, c[:3], 45)
        if i % 2: arp(s, 'vib', b + 2, c, [4, 5, 6], .5, 42, 2)
    s.mel('fl', 16, M('E5:2 C5:1 A4:1 | B4:3 G4:1 | A4:1 C5:1 F5:1.5 E5:.5 | D5:4 | C5:1 E5:1 A5:2 | G5:3 D5:1 | E5:1.5 G5:.5 B4:2 | C5:4'), 70)
    return done('calm', s, wet=.3)

def contact():
    """Chords in the Eridian scale, sung by voices and breath."""
    s = Score(72, 12, 43)
    s.inst('ch', OOH, 100, 50, 120); s.inst('ch2', CHOIR, 85, 80, 120); s.inst('bot', BOTTLE, 100, 40, 120); s.inst('pad', HALO, 85, 64, 120); s.inst('cb', CB, 90, 64, 100); s.inst('vib', VIB, 95, 90, 120); s.inst('org', 20, 80, 70, 120); s.inst('str', SLOW, 85, 60, 120)
    P = prog('Am9 CM7 Em7 Am9 CM7 G6 Ds Am9 CM7 Em7 Ds Am9')
    for i, c in enumerate(P):
        b = i * 4
        s.n('pad', b, 4, up(c[:3]), 62); s.n('cb', b, 4, lo(c), 72); s.n('str', b, 4, c[:3], 52)
        for t, ks in ((0, (0, 2)), (1.5, (1, 3)), (2.5, (0, 1, 3))):
            s.n('ch', b + t, 1, [c[k % len(c)] + 12 for k in ks], 75)
        arp(s, 'vib', b + .5, c, [3, None, 5, None, 4, 6], .5, 48, 2)
        if i >= 8: s.n('ch2', b, 4, up(c[:3]), 70)
    s.mel('bot', 8, cut(ROCKY, 0, 24), 85)
    s.mel('org', 32, M('E5:1 G5:1 B5:2 | G5:2 E5:2 | D5:1 E5:1 G5:2 | A5:4'), 75, -12)
    return done('contact', s, wet=.36)

def danger():
    s = Score(132, 20, 44); P_ = Perc(s)
    s.inst('lo', STR, 110, 80, 70); s.inst('trem', TREM, 85, 44, 90); s.inst('cb', CB, 105, 70, 70); s.inst('tbn', TBN, 105, 84, 80); s.inst('horn', HORN, 112, 52, 90)
    s.inst('timp', TIMP, 115, 60, 80); s.inst('ch', CHOIR, 90, 64, 100); s.inst('dr', None, 95, 64, 70); s.inst('hi', STR, 98, 36, 90); s.inst('sb', SBASS, 85, 64, 40)
    P = prog('Am Am F E Am Am Dm E F G Am Am F G Dm E Am F Dm E')
    for i, c in enumerate(P):
        b = i * 4
        for k in range(8): s.n('lo', b + k * .5, .28, c[[0, 0, 1, 0, 2, 0, 1, 2][k]], 105 if k in (0, 3, 6) else 82)
        for k in range(8): s.n('sb', b + k * .5, .3, lo(c), 80)
        s.n('cb', b, 4, lo(c), 95); s.n('trem', b, 4, up(c), 65)
        P_.hit('lo', b, 1); P_.hit('lo', b + 1.5, .7); P_.hit('mid', b + 2.5, .7, -.3); P_.hit('hi', b + 3, .6, .3); P_.hit('hi', b + 3.5, .5, -.2)
        for k in range(8): s.n('dr', b + k * .5, .2, 42 if k % 2 else 38, 45 if k % 2 else 62)
        if i % 2 == 0: s.n('tbn', b, .8, c, 100); s.n('tbn', b + 1.5, .5, c, 90)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 45, 60 + k * 7)
        if i >= 8: s.n('ch', b, 4, up(c), 82)
        if i in (0, 8, 16): s.n('dr', b, 2, 49, 95)
    m = M('E4:1 A4:1 B4:1.5 C5:.5 | C5:3 B4:1 | A4:1 D5:1 F5:1.5 E5:.5 | E5:4')
    s.mel('horn', 16, m, 105)
    m2 = M('A4:1 C5:1 F5:2 | D5:3 B4:1 | C5:1 E5:1 A5:2 | E5:4 | F5:1.5 E5:.5 C5:2 | D5:1.5 B4:.5 G4:2 | F4:1 A4:1 D5:2 | B4:4')
    s.mel('horn', 32, m2, 110); s.mel('hi', 32, m2, 100, 12)
    s.mel('horn', 64, m, 110); s.mel('hi', 64, m, 100, 12)
    return done('danger', s, P_, .4, .18)

def party():
    s = Score(116, 16, 45)
    s.inst('bass', SBASS, 100, 64, 40); s.inst('ep', EP, 100, 44, 70); s.inst('org', 16, 85, 84, 80); s.inst('vib', VIB, 105, 70, 90); s.inst('dr', None, 105, 64, 40); s.inst('kal', KALIMBA, 95, 96, 80); s.inst('ch', OOH, 95, 56, 100); s.inst('br', BRASS, 85, 36, 80)
    for i in range(16):
        c = RCH[i % 8]; b = i * 4; r = lo(c)
        for t, o, d in ((0, 0, .7), (.75, 0, .2), (1.5, 12, .4), (2.5, 7, .4), (3, 12, .4), (3.5, 7, .4)): s.n('bass', b + t, d, r + o, 92)
        for t in (.5, 1.5, 2.5, 3.5): s.n('ep', b + t, .35, up(c[1:4]), 68)
        for t in (0, 1, 2, 3): s.n('dr', b + t, .2, 36, 100)
        for t in (1, 3): s.n('dr', b + t, .2, 39, 85)
        for k in range(8): s.n('dr', b + k * .5, .1, 46 if k % 2 else 42, 55 if k % 2 else 45)
        arp(s, 'kal', b, c, [None, 2, 4, None, 3, 5, None, 4], .5, 62, .5)
        s.n('ch', b, .8, up(c[:3]), 80); s.n('ch', b + 1.5, .6, up(c[1:4]), 75)
        if i >= 8: s.n('br', b + 2.5, .4, up(c[:3]), 80); s.n('br', b + 3.5, .3, up(c[:3]), 75)
    s.mel('vib', 0, ROCKY, 88); s.mel('org', 32, ROCKY, 85); s.mel('vib', 32, ROCKY, 70, 12)
    return done('party', s, wet=.12)

def home():
    s = Score(72, 12, 46)
    s.inst('pno', PIANO, 105, 52, 100); s.inst('str', SLOW, 90, 70, 110); s.inst('vc', VC, 105, 76, 100); s.inst('cb', CB, 80, 64, 90); s.inst('ch', OOH, 80, 60, 120); s.inst('ob', OBOE, 98, 44, 100); s.inst('harp', HARP, 85, 30, 110)
    P = prog('Am9 CM7 Em7 Am9 CM7 G6 Ds Am9 FM7 C G Am')
    for i, c in enumerate(P):
        b = i * 4
        arp(s, 'pno', b, c, [0, 2, 3, 4, 5, 4, 3, 2], .5, 48, 1.5, 0)
        s.n('str', b, 4, up(c[:3]), 55); s.n('cb', b, 4, lo(c), 62)
        if i >= 4: s.n('ch', b, 4, up(c[:3]), 55)
        if i % 4 == 0: arp(s, 'harp', b, c, [0, 1, 2, 3, 4], .25, 45, 2, 24)
    s.mel('vc', 0, cut(ROCKY, 0, 16), 95, -12); s.mel('ob', 16, cut(ROCKY, 16, 32), 82)
    s.mel('pno', 32, M('A5:1 C6:1 G6:1.5 F6:.5 | E6:2 C6:2 | D6:1 E6:1 G6:2 | E6:4'), 65)
    return done('home', s, wet=.3)

def triumph():
    s = Score(84, 12, 47); P_ = Perc(s)
    s.inst('str', STR, 105, 44, 100); s.inst('hi', STR, 100, 36, 100); s.inst('cb', CB, 105, 70, 80); s.inst('horn', HORN, 115, 56, 100); s.inst('tpt', TRPT, 95, 74, 90); s.inst('tbn', TBN, 100, 84, 90)
    s.inst('ch', CHOIR, 100, 64, 110); s.inst('timp', TIMP, 115, 60, 90); s.inst('harp', HARP, 100, 30, 100); s.inst('org', ORGAN, 80, 64, 110); s.inst('dr', None, 90, 64, 80)
    P = prog('Ca9 Am7 Em7 Em7 FM7 C Dm7 G Ab Bb F G')
    for i, c in enumerate(P):
        b = i * 4
        s.n('str', b, 4, up(c[:3]), 90); s.n('cb', b, 4, lo(c), 100); s.n('ch', b, 4, up(c[:3]), 92); s.n('org', b, 4, c[:3], 70); s.n('tbn', b, 3.5, c[:3], 80)
        arp(s, 'harp', b, c, [0, 1, 2, 3, 4, 5, 6, 7], .5, 60, 1.5)
        s.n('timp', b, 1, tp(c), 105); s.n('timp', b + 2, 1, tp(c), 80); P_.hit('lo', b, .8)
        if i % 4 == 0: s.n('dr', b, 2, 49, 90)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 43, 60 + k * 6)
    m = THEME + M('Ab4:1 C5:1 Eb5:2 | D5:1 F5:1 Bb5:2 | A5:2 F5:1 C5:1 | D5:2 G5:2')
    s.mel('horn', 0, m, 112); s.mel('hi', 0, m, 105, 12); s.mel('tpt', 16, cut(m, 16, 48), 95)
    return done('triumph', s, P_, .35, .28)

def stingers():
    def one(name, bpm, bars, fn):
        s = Score(bpm, bars, 2)
        s.inst('str', STR, 105, 44, 100); s.inst('horn', HORN, 115, 56, 100); s.inst('ch', CHOIR, 95, 64, 110); s.inst('harp', HARP, 105, 30, 100); s.inst('timp', TIMP, 115, 60, 90); s.inst('cb', CB, 100, 70, 80); s.inst('cel', CEL, 100, 90, 110); s.inst('pno', PIANO, 105, 60, 100); s.inst('vc', VC, 110, 72, 100)
        fn(s); a = hp(hall(s.render(name, 1, 3), 2.4, .22), 40); a = a / (np.abs(a).max() + 1e-9) * .75
        a[-SR:] *= np.linspace(1, 0, SR)[:, None]
        sf.write(f'{WORK}/{name}.wav', a, SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}.wav', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/m_{name}.mp3'], check=True)
    def victory(s):
        m = M('G4:.5 C5:.5 D5:.5 E5:.5 G5:1 A5:1 G5:4')
        s.mel('horn', 0, m, 110); s.mel('str', 0, m, 95, 12)
        for t, c, d in ((0, 'C', 2), (2, 'F', 1), (3, 'G', 1), (4, 'C', 4)):
            c = ch(c); s.n('str', t, d, up(c), 100); s.n('ch', t, d, up(c), 95); s.n('cb', t, d, lo(c), 100); s.n('timp', t, 1, 48, 105)
        arp(s, 'harp', 4, ch('C'), [0, 1, 2, 3, 4, 5, 6, 7], .125, 80, 2)
    def defeat(s):
        s.mel('vc', 0, M('E4:1 D4:.5 C4:.5 B3:1 A3:3'), 100)
        for t, c, d in ((0, 'F', 2), (2, 'E', 1), (3, 'Am', 3)):
            c = ch(c); s.n('str', t, d, c, 80); s.n('cb', t, d, lo(c), 85)
    def clear(s):
        arp(s, 'harp', 0, ch('C'), [0, 1, 2, 3, 4, 5], .25, 85, 2); s.mel('cel', .5, M('G5:.5 C6:.5 E6:2'), 80)
        s.n('str', 0, 3, up(ch('C')), 70); s.n('horn', 1, 2.5, up(ch('C'))[:2], 70)
    for n, f in (('victory', victory), ('defeat', defeat), ('clear', clear)): one(n, 100, 2, f)

def trailer():
    """Thirty seconds: alone, contact, danger, and the answer."""
    s = Score(120, 15, 48); P_ = Perc(s, 1)
    s.inst('str', STR, 105, 44, 90); s.inst('lo', STR, 110, 80, 80); s.inst('hi', STR, 98, 36, 100); s.inst('trem', TREM, 90, 70, 100); s.inst('cb', CB, 110, 76, 70)
    s.inst('horn', HORN, 120, 52, 100); s.inst('tpt', TRPT, 100, 74, 90); s.inst('tbn', TBN, 110, 84, 90); s.inst('tuba', TUBA, 105, 70, 80); s.inst('timp', TIMP, 120, 60, 90)
    s.inst('ch', CHOIR, 105, 64, 110); s.inst('harp', HARP, 105, 30, 100); s.inst('pno', PIANO, 110, 60, 110); s.inst('dr', None, 100, 64, 80); s.inst('pad', HALO, 95, 64, 120)
    P = prog('Am F Am C Am F Am E C Am F G G C C')
    for i, c in enumerate(P[:13]):
        b = i * 4
        s.n('cb', b, 4, lo(c), 90 + i * 2); s.n('pad', b, 4, up(c), 80)
        if i < 2: arp(s, 'pno', b, c, [0, 2, 3, 5, 4, 3, 2, 1], .5, 75, 1.5)
        elif i < 5:
            s.n('str', b, 4, up(c), 75)
            for t in (0, 1, 1.5, 2.5, 3): s.n('ch', b + t, .7, up(c), 95)
            arp(s, 'pno', b, c, [0, 2, 3, 4, 5, 4, 3, 2], .5, 80, 1)
            P_.hit('lo', b, .7)
        else:
            s.n('str', b, 4, up(c), 95)
            for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 108 if k % 3 == 0 else 88)
            P_.hit('lo', b, 1); P_.hit('lo', b + 1.5, .7); P_.hit('mid', b + 2.5, .7, -.3); P_.hit('mid', b + 3, .7, .3); P_.hit('hi', b + 3.5, .6)
            for k in range(16):
                if k % 2 == 0 or i >= 11: s.n('dr', b + k / 4, .2, 38, 75 if k % 4 == 0 else 48)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100)
        if i >= 8: s.n('ch', b, 4, up(c), 108)
        if i in (5, 8, 11): s.n('dr', b, 2, 49, 110)
    s.mel('pno', 0, M('E5:1 A5:1 B5:1.5 C6:.5 C6:4'), 85)
    s.mel('horn', 8, M('A3:1 E4:1 D4:1 G4:1 E4:4 C4:1 G4:1 E4:2'), 100)
    s.mel('tbn', 20, M('F3:1.5 C4:.5 C4:2 A3:1.5 E4:.5 E4:2 G#3:2 B3:2'), 115); s.mel('horn', 20, M('F3:1.5 C4:.5 C4:2 A3:1.5 E4:.5 E4:2 G#3:2 B3:2'), 112, 12)
    m = M('G4:1 C5:1 D5:1.5 E5:.5 E5:3 D5:1 C5:1 F5:1 A5:2 G5:2 F5:1 D5:1 G5:4 C6:6')
    s.mel('tpt', 32, m, 110); s.mel('horn', 32, m, 118, -12); s.mel('hi', 32, m, 110, 12)
    c = ch('C')
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('tuba', 52, 7, 36, 120); s.n('cb', 52, 7, 36, 120)
    s.n('dr', 52, 4, 49, 127); P_.hit('lo', 52, 1.5)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 48, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P_.buf, .4), 2.4, .2)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

CUES = ['theme', 'mystery', 'earth', 'wonder', 'sorrow', 'think', 'tense', 'school', 'stratt', 'hope', 'voyage', 'calm', 'contact', 'danger', 'party', 'home', 'triumph']
if __name__ == '__main__':
    names = sys.argv[4:] or CUES + ['stingers']
    for n in names:
        r = globals()[n]()
        if r: open(f'{WORK}/{n}.len', 'w').write(str(r))
