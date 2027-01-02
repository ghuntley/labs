# Original orchestral score for Children of Time, rendered with FluidSynth and a General MIDI soundfont.
# python music.py <soundfont.sf2> <work dir> <assets dir> [names...]
import sys, os, subprocess, random
import numpy as np, mido
from scipy.io import wavfile

class sf:
    @staticmethod
    def read(p):
        r, a = wavfile.read(p); return a.astype(np.float64) / 32768, r
    @staticmethod
    def write(p, a, r): wavfile.write(p, r, (np.clip(a, -1, 1) * 32767).astype(np.int16))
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

def loop_out(name, s, mix, kbps=64):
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
C, D, Eb, E, F, G, A, Bb, B = 48, 50, 51, 52, 53, 55, 57, 58, 59
MARIMBA, KALIMBA, CELESTA, PIANO, CLAR, PAD, GLASS, ENG, XYLO = 12, 108, 8, 0, 71, 89, 92, 69, 13
def up(c, k=12): return [x + k for x in c]
def low(r): return r - 12 if r >= 45 else r

# The Messenger motif in D minor: a climbing question left open.
MOTIF = [(62, 1.5), (69, .5), (72, 2), (70, 1), (69, 1), (65, 2), (67, 1.5), (69, .5), (74, 2), (73, 3), (None, 1),
         (74, 1.5), (72, .5), (70, 1), (69, 1), (67, 2), (70, 2), (69, 1), (65, 1), (64, 1), (61, 1), (62, 4)]
PROG = [(D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn)]
# The same shape turned toward hope, in D major.
HOPE = [(62, 1.5), (69, .5), (73, 2), (71, 1), (69, 1), (66, 2), (67, 1.5), (69, .5), (74, 2), (76, 3), (None, 1),
        (78, 1.5), (76, .5), (74, 1), (73, 1), (71, 2), (74, 2), (73, 1), (71, 1), (69, 1), (73, 1), (74, 4)]
HPROG = [(D, mj), (B - 12, mn), (G - 12, mj), (A - 12, mj), (D, mj), (G - 12, mj), (A - 12, mj), (D, mj)]

def orch(s):
    for a in [('str', SLOW, 100, 44), ('lo', STR, 105, 80), ('hi', STR, 95, 36), ('trem', TREM, 85, 70), ('cb', CB, 105, 76), ('horn', HORN, 110, 52),
              ('tbn', TBN, 105, 84), ('timp', TIMP, 115, 60), ('ch', CHOIR, 90, 64), ('harp', HARP, 100, 30), ('fl', FLUTE, 95, 50), ('mar', MARIMBA, 105, 90),
              ('kal', KALIMBA, 100, 40), ('cel', CELESTA, 90, 84), ('pno', PIANO, 100, 60)]:
        s.inst(*a, 100)
    s.inst('dr', None, 100, 64, 80)
    return s

def arp(s, inst, b, c, step=.5, pat=(0, 1, 2, 3, 2, 1, 2, 3), vel=70, n=None):
    tones = c + up(c) + up(c, 24)
    for k in range(n or int(4 / step)): s.n(inst, b + k * step, step * 1.5, tones[pat[k % len(pat)]], vel + (10 if k % 4 == 0 else 0))

def theme():
    s = orch(Score(72, 16, 1))
    for i in range(16):
        r, q = PROG[i % 8]; c = q(r); b = i * 4; full = i >= 8
        s.n('str', b, 4, up(c), 60 if not full else 85); s.n('cb', b, 4, low(r), 70 if not full else 95)
        arp(s, 'harp', b, up(c), vel=62)
        if full: s.n('ch', b, 4, up(c), 78); s.n('timp', b, 1, r if r < 53 else r - 12, 80); s.n('lo', b, 4, c, 70)
        else: s.n('cel', b + 2, 1, c[2] + 36, 55)
    s.mel('fl', 0, MOTIF, 85, 12); s.mel('horn', 32, MOTIF, 100, -12); s.mel('hi', 32, MOTIF, 95, 12)
    return loop_out('theme', s, hall(s.render('theme'), 3, .25))

def forest():
    s = orch(Score(96, 16, 2)); s.ch['pno'] = (s.ch['pno'][0], SHAKU, 90, 70, 100)
    prog = [(D, mn), (D, mn), (C, mj), (D, mn), (F, mj), (C, mj), (G, mj), (D, mn)]
    tune = [(74, 1), (76, .5), (77, .5), (81, 2), (79, 1), (77, 1), (76, 2), (72, 1.5), (74, .5), (76, 1), (79, 1), (77, 3), (None, 1),
            (81, 1), (84, 1), (81, 1), (79, 1), (76, 2), (79, 2), (83, 1.5), (81, .5), (79, 1), (74, 1), (74, 4)]
    for i in range(16):
        r, q = prog[i % 8]; c = q(r); b = i * 4
        arp(s, 'mar', b, up(c), .5, (0, 2, 3, 2, 4, 2, 3, 1), 72)
        arp(s, 'kal', b + .25, up(c, 12), 1, (4, 3, 5, 3), 60)
        s.n('str', b, 4, up(c), 48); s.n('lo', b, .4, low(r) + 12, 80); s.n('lo', b + 1.5, .4, low(r) + 19, 65); s.n('lo', b + 3, .4, low(r) + 12, 70)
        for k, d, v in ((0, 64, 70), (.75, 63, 50), (1.5, 62, 55), (2, 64, 65), (2.75, 63, 50), (3.5, 60, 55)): s.n('dr', b + k, .2, d, v)
        for k in range(8): s.n('dr', b + k * .5, .1, 70, 40 + (k % 2) * 15)
    s.mel('fl', 0, tune, 80); s.mel('pno', 32, tune, 85, -12); s.mel('hi', 48, tune[14:], 60)
    return loop_out('forest', s, hall(s.render('forest'), 2, .2))

def ship():
    s = orch(Score(60, 12, 3)); s.ch['mar'] = (s.ch['mar'][0], PAD, 100, 64, 110); s.ch['kal'] = (s.ch['kal'][0], GLASS, 80, 40, 110); s.ch['fl'] = (s.ch['fl'][0], VC, 100, 76, 100)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (Bb - 12, mj), (G - 12, mn), (G - 12, mn), (Eb, mj), (Eb, mj), (F, mj), (C, mj), (A - 12, mj), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        c = q(r); b = i * 4
        if i % 2 == 0 or i in (9,):
            L = 4 if i in (8, 9) else 8
            s.n('mar', b, L, up(c), 70); s.n('cb', b, L, low(r), 75); s.n('kal', b, L, [c[0] + 24, c[2] + 24], 50)
        for k, j in ((0, 0), (1.5, 2), (2.5, 1)): s.n('pno', b + k, 2, c[j] + 24, 52)
        if i % 2: s.n('cel', b + 3, 1, c[1] + 36, 45)
        s.n('lo', b, .3, low(r) + 12, 45); s.n('lo', b + .75, .3, low(r) + 12, 35)
    s.mel('fl', 16, MOTIF[:10], 80, -12)
    return loop_out('ship', s, hall(s.render('ship'), 3.5, .3))

def battle():
    s = orch(Score(132, 24, 4)); P = Perc(s)
    for i in range(24):
        r, q = PROG[i % 8]; c = q(r); b = i * 4; sec = i // 8
        for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 0][k]], 100 if k in (0, 3, 6) else 78)
        arp(s, 'mar', b, up(c), .25, (0, 2, 3, 5, 3, 2, 4, 2), 70)
        s.n('cb', b, 4, low(r), 95); s.n('trem', b, 4, up(c), 60 + sec * 10)
        P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .6, .3); P.hit('hi', b + 3.5, .5, .2); P.hit('hi', b + .75, .4, -.4)
        for k in range(8): s.n('dr', b + k * .5 + .25, .1, 63 if k % 2 else 60, 60)
        if sec >= 1:
            for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c, 95)
            s.n('timp', b, .5, r if r < 53 else r - 12, 110); s.n('timp', b + 3, .5, r if r < 53 else r - 12, 95)
        if sec == 2: s.n('ch', b, 4, up(c), 95)
        if i % 8 == 0: s.n('dr', b, 2, 49, 100)
    s.mel('horn', 32, MOTIF, 110, -12); s.mel('horn', 64, MOTIF, 115, -12); s.mel('hi', 64, MOTIF, 110, 12)
    return loop_out('battle', s, hall(add(s.render('battle'), P.buf, .35), 2, .18))

def voyage():
    s = orch(Score(84, 16, 5))
    for i in range(16):
        r, q = HPROG[i % 8]; c = q(r); b = i * 4; full = i >= 8
        s.n('str', b, 4, up(c), 65 if not full else 90); s.n('cb', b, 4, low(r), 70 if not full else 95)
        arp(s, 'harp', b, up(c), .5, (0, 2, 3, 4, 5, 4, 3, 2), 65); arp(s, 'kal', b, up(c), 1, (3, 5, 4, 5), 50)
        if full: s.n('ch', b, 4, up(c), 80); s.n('timp', b, 1, r if r < 53 else r - 12, 85); s.n('lo', b, 4, c, 70)
    s.mel('pno', 0, HOPE, 85, 12); s.mel('horn', 32, HOPE, 100, -12); s.mel('hi', 32, HOPE, 95, 12)
    return loop_out('voyage', s, hall(s.render('voyage'), 3, .25))

def trailer():
    # 30 seconds at 120 bpm: wonder, war, ascent.
    s = orch(Score(120, 15, 9)); P = Perc(s, 1)
    prog = PROG[:4] + PROG[:6] + [HPROG[2], HPROG[3], HPROG[0], HPROG[0], HPROG[0]]
    for i, (r, q) in enumerate(prog[:12]):
        c = q(r); b = i * 4
        s.n('cb', b, 4, low(r), 100); s.n('trem' if 4 <= i < 10 else 'str', b, 4, up(c), 75 + i * 3)
        arp(s, 'mar' if i < 10 else 'harp', b, up(c), .25 if 4 <= i < 10 else .5, (0, 2, 3, 5, 3, 2, 4, 2), 75)
        if i >= 4:
            for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105 if k % 3 == 0 else 85)
            for k, v in ((0, 120), (1.5, 100), (2.5, 100), (3, 110)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100)
        if i >= 6: s.n('ch', b, 4, up(c), 100)
        if i in (4, 8, 10): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('fl', 0, MOTIF[:11], 95, 12); s.mel('cel', 0, MOTIF[:11], 70, 24)
    for k in range(8): s.n('timp', 14 + k * .25, .25, 45, 60 + k * 8)
    s.mel('horn', 16, MOTIF[:17], 115, -12); s.mel('hi', 16, MOTIF[:17], 105, 12)
    fin = [(79, 1.5), (81, .5), (83, 2), (81, 1), (83, 1), (85, 2), (86, 8)]
    s.mel('horn', 40, fin, 118, -12); s.mel('hi', 40, fin, 112)
    c = mj(D)
    s.n('str', 48, 10, up(c) + up(c, 24), 115); s.n('ch', 48, 10, up(c), 115); s.n('tbn', 48, 10, c, 110); s.n('cb', 48, 10, 38, 115)
    s.n('dr', 48, 4, 49, 127); P.hit('lo', 48, 1.5); arp(s, 'harp', 48, up(c), .25, (0, 1, 2, 3, 4, 5, 6, 7, 8), 90, 9)
    for k in range(20): s.n('timp', 48 + k * .25, .25, 50, 115 - k * 4)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

if __name__ == '__main__':
    for n in sys.argv[4:] or ['theme', 'forest', 'ship', 'battle', 'voyage']: globals()[n]()
