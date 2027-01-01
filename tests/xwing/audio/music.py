# Original orchestral score for X-Wing Squadron, rendered with FluidSynth and a General MIDI soundfont.
# python music.py <soundfont.sf2> <work dir> <assets dir> [names...]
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
C, Db, D, Eb, E, F, G, Ab, A, Bb, B = 48, 49, 50, 51, 52, 53, 55, 56, 57, 58, 59
t3 = 1 / 3

# Squadron theme in C minor, 8 bars: a rising fifth and a falling answer.
THEME = [(60, .75), (60, .25), (67, 2), (65, t3), (67, t3), (68, t3),
         (70, 1.5), (68, .5), (67, 2),
         (63, .75), (63, .25), (72, 2), (70, t3), (68, t3), (67, t3),
         (65, 1), (67, .5), (68, .5), (74, 2),
         (75, 1.5), (74, .5), (72, 1), (70, 1),
         (68, 1.5), (70, .5), (72, 2),
         (74, 1), (72, t3), (70, t3), (68, t3), (67, 1), (71, 1),
         (72, 4)]
CH = [(C, mn), (Eb, mj), (Ab - 12, mj), (Bb - 12, mj), (C, mn), (F, mn), (G, mj), (C, mn)]
# Lyrical counter theme in E flat
THEME2 = [(70, 2), (75, 1.5), (74, .5), (72, 3), (70, 1), (68, 1.5), (70, .5), (72, 1), (75, 1), (74, 4),
          (70, 2), (79, 1.5), (77, .5), (75, 2), (74, 1), (72, 1), (70, 1.5), (68, .5), (67, 1), (65, 1), (67, 4)]
CH2 = [(Eb, mj), (Ab - 12, mj), (F, mn), (Bb - 12, mj), (G, mn), (C, mn), (Ab - 12, mj), (G, mj)]
# Menace: chromatic brass
DARK = [(48, 1), (48, .5), (48, .5), (51, 1.5), (49, .5), (48, 3), (None, 1), (48, 1), (48, .5), (48, .5), (54, 1.5), (53, .5), (51, 2), (49, 2)]

def cut(m, a, b):
    o, t = [], 0
    for p, d in m:
        if a - 1e-6 <= t < b - 1e-6: o.append((p, d))
        t += d
    return o

def orch(s):
    s.inst('str', STR, 105, 44, 90); s.inst('lo', STR, 110, 80, 80); s.inst('hi', STR, 95, 36, 100); s.inst('trem', TREM, 90, 70, 100)
    s.inst('cb', CB, 110, 76, 70); s.inst('horn', HORN, 120, 52, 100); s.inst('tpt', TRPT, 100, 74, 90); s.inst('tbn', TBN, 110, 84, 90)
    s.inst('tuba', TUBA, 105, 70, 80); s.inst('br', BRASS, 100, 64, 90); s.inst('timp', TIMP, 120, 60, 90); s.inst('ch', CHOIR, 95, 64, 110)
    s.inst('harp', HARP, 100, 30, 100); s.inst('fl', FLUTE, 95, 50, 100); s.inst('dr', None, 100, 64, 80)
    return s

def up(c, k=12): return [x + k for x in c]
def low(r): return r - 12 if r >= 45 else r

def theme():
    """Title: hushed strings, a horn call, then the full theme."""
    s = orch(Score(84, 16, 4))
    for i in range(16):
        r, q = (CH2 if i < 8 else CH)[i % 8]; b = i * 4; c = q(r)
        s.n('str', b, 4, up(c), 62 if i < 8 else 88); s.n('cb', b, 4, low(r), 80 if i < 8 else 100)
        s.n('lo', b, 4, r, 70 if i < 8 else 95)
        for k, x in enumerate([c[0], c[1], c[2], c[0] + 12, c[1] + 12, c[2] + 12, c[1] + 12, c[2]]):
            s.n('harp', b + k * .5, 1, x + 12, 60)
        if i >= 8:
            s.n('ch', b, 4, up(c), 80); s.n('tbn', b, 3.5, c[:2] if r < 52 else up(c[:2], -12), 85)
            s.n('timp', b, 1, low(r) + 12 if low(r) < 41 else low(r), 100); s.n('timp', b + 3, .5, low(r) + 12, 70); s.n('timp', b + 3.5, .5, low(r) + 12, 80)
    s.mel('horn', 0, THEME2, 92, -12); s.mel('fl', 16, cut(THEME2, 16, 32), 70)
    s.mel('tpt', 32, THEME, 100); s.mel('horn', 32, THEME, 108, -12); s.mel('hi', 32, THEME, 90, 12)
    s.n('dr', 32, 2, 49, 80); s.n('dr', 48, 2, 57, 70)
    for k in range(12): s.n('timp', 29 + k * .25, .25, 43, 50 + k * 5)
    return loop_out('theme', s, hall(s.render('theme'), 2.5, .2))

BPM, BARS = 132, 32
FORM = [CH, CH2, [(C, mn), (C, mn), (Db, mj), (Db, mj), (C, mn), (C, mn), (Ab - 12, mj), (G, mj)], CH]

def battle():
    """Driving ostinato bed."""
    s = orch(Score(BPM, BARS, 5)); P = Perc(s)
    ost = [0, 0, 2, 0, 1, 0, 2, 1]
    for i in range(BARS):
        r, q = FORM[i // 8][i % 8]; b = i * 4; c = q(r); sec = i // 8
        for k in range(8):
            s.n('lo', b + k * .5, .3, c[ost[k]] + (12 if k == 6 else 0), 100 if k % 3 == 0 else 78)
            s.n('str', b + k * .5 + .25, .2, c[(k * 2) % 3] + 12, 62)
        for k in (0, 1.5, 3): s.n('cb', b + k, .6, low(r), 105)
        s.n('trem', b, 4, up(c, 24)[:2] if sec != 2 else up(c), 60)
        tp = r if r < 53 else r - 12
        for k, v in ((0, 115), (1.5, 90), (2.5, 95), (3, 105), (3.5, 80), (3.75, 90)): s.n('timp', b + k, .4, tp, v)
        for k in range(16):
            if k % 4 == 0 or k in (3, 6, 10, 11, 14): s.n('dr', b + k / 4, .2, 38, 70 if k % 4 == 0 else 45)
        P.hit('lo', b, .9); P.hit('lo', b + 1.5, .6); P.hit('mid', b + 2.5, .5, -.3); P.hit('mid', b + 3, .6, .3)
        if i % 2: P.hit('hi', b + 3.5, .5, .2); P.hit('hi', b + 3.75, .5, -.2)
        if i % 4 == 0: s.n('dr', b, 2, 49, 85)
        if sec == 2:
            for k in (0, .75, 1.5): s.n('tbn', b + k, .4, c, 105); s.n('tuba', b + k, .5, low(r), 105)
    s.mel('tbn', 64, DARK, 110); s.mel('horn', 64, DARK, 100, 12); s.mel('tbn', 80, cut(DARK, 0, 8), 112, 0)
    s.mel('br', 88, [(56, 1), (60, 1), (63, 2), (59, 1), (62, 1), (67, 2)], 105)
    for k in range(16): s.n('dr', 92 + k * .25, .2, 38, 40 + k * 5)
    return loop_out('battle', s, hall(add(s.render('battle'), P.buf, .35), 1.8, .15))

def lead():
    """Heroic layer that rides on top of the battle bed."""
    s = orch(Score(BPM, BARS, 6))
    s.mel('tpt', 0, THEME, 108); s.mel('horn', 0, THEME, 112, -12)
    s.mel('hi', 32, THEME2, 110); s.mel('horn', 32, THEME2, 105, -12)
    s.mel('tpt', 64, [(72, 3), (None, 1), (72, 1), (75, 1), (74, 2), (73, 3), (None, 1), (73, 1), (77, 1), (75, 2), (72, 3), (None, 1), (75, 2), (79, 2), (80, 4), (79, 4)], 100)
    s.mel('tpt', 96, THEME, 115); s.mel('horn', 96, THEME, 115, -12); s.mel('hi', 96, THEME, 110, 12); s.mel('br', 96, THEME, 95, -12)
    for i in range(BARS):
        r, q = FORM[i // 8][i % 8]; c = q(r); b = i * 4
        s.n('ch', b, 4, up(c), 95 if i >= 8 else 70)
        if i // 8 != 2:
            for k in (0, 1.5, 3): s.n('tbn', b + k, .7, [c[0], c[2]], 95)
            s.n('tuba', b, 2, low(r), 100)
    return loop_out('lead', s, hall(s.render('lead'), 2.0, .2))

def stingers():
    out = {}
    def one(name, bpm, bars, fn):
        s = orch(Score(bpm, bars, 2)); fn(s); a = hall(s.render(name, 1, 3), 2.2, .2)
        a = hp(a, 40); a = a / (np.abs(a).max() + 1e-9) * .8
        n = len(a); a[-SR:] *= np.linspace(1, 0, SR)[:, None]
        sf.write(f'{WORK}/{name}.wav', a, SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}.wav', '-c:a', 'libmp3lame', '-b:a', '96k', f'{OUT}/{name}.mp3'], check=True)
    def victory(s):
        m = [(67, t3), (67, t3), (67, t3), (72, 2), (70, .5), (72, .5), (75, 1), (74, .5), (75, .5), (79, 5)]
        s.mel('tpt', 0, m, 118); s.mel('horn', 0, m, 115, -12); s.mel('hi', 0, m, 105, 12)
        for t, c, d in ((1, mj(C), 3), (4, mj(Ab - 12), 1), (5, mj(Bb - 12), 1), (6, mj(C), 5)):
            s.n('str', t, d, up(c) + [c[0] + 24], 110); s.n('ch', t, d, up(c), 110); s.n('tbn', t, d, c, 110); s.n('cb', t, d, low(c[0]), 110); s.n('timp', t, 1, 48, 120)
        for k in range(16): s.n('timp', 7 + k * .25, .25, 48, 60 + k * 3)
        s.n('dr', 1, 2, 49, 100); s.n('dr', 6, 3, 49, 110)
    def defeat(s):
        m = [(67, 1.5), (63, .5), (62, 2), (60, 4)]
        s.mel('horn', 0, m, 95, -12); s.mel('str', 0, m, 80)
        for t, c, d in ((0, mn(C), 2), (2, mj(G - 12), 2), (4, mn(C), 4)): s.n('lo', t, d, c, 85); s.n('cb', t, d, low(c[0]), 90); s.n('tbn', t, d, c[:2], 70)
        s.n('timp', 4, 1, 48, 100)
    def clear(s):
        m = [(60, .5), (67, .5), (72, 2.5)]
        s.mel('tpt', 0, m, 110); s.mel('horn', 0, m, 110, -12); s.n('br', 1, 2.5, mj(60), 100); s.n('str', 1, 2.5, up(mj(60)), 100); s.n('timp', 1, 1, 48, 120); s.n('dr', 1, 2, 49, 85)
    one('victory', 120, 3, victory); one('defeat', 90, 2, defeat); one('clear', 130, 1, clear)

def trailer():
    """Thirty-second cue for the trailer: 120 bpm, 15 bars."""
    s = orch(Score(120, 15, 9)); P = Perc(s, 1)
    prog = [(C, mn), (Ab - 12, mj), (C, mn), (Eb, mj), (Ab - 12, mj), (Bb - 12, mj), (C, mn), (F, mn), (G, mj), (Db, mj), (C, mn), (Ab - 12, mj), (Bb - 12, mj), (C, mj), (C, mj)]
    for i, (r, q) in enumerate(prog):
        b = i * 4; c = q(r)
        if i >= 13: break
        s.n('cb', b, 4, low(r), 105); s.n('trem', b, 4, up(c), 70 + i * 3)
        if i >= 2:
            for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 105 if k % 3 == 0 else 85)
            for k in range(16):
                if k % 2 == 0 or i >= 9: s.n('dr', b + k / 4, .2, 38, 75 if k % 4 == 0 else 48)
            for k, v in ((0, 120), (1.5, 100), (2.5, 100), (3, 110)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 105)
        if i >= 6: s.n('ch', b, 4, up(c), 105)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('horn', 0, THEME[:6], 100, -12); s.mel('horn', 4, THEME[6:9], 105, -12)
    for k in range(8): s.n('timp', 6 + k * .25, .25, 44, 60 + k * 8)
    s.mel('tpt', 8, cut(THEME, 0, 28), 112); s.mel('horn', 8, cut(THEME, 0, 28), 112, -12)
    s.mel('tbn', 36, [(49, 1), (49, .5), (49, .5), (53, 1), (56, 1)], 120); s.mel('br', 36, [(61, 1), (61, .5), (61, .5), (65, 1), (68, 1)], 115)
    fin = [(72, 1.5), (74, .5), (75, 2), (75, 1), (77, 1), (80, 2), (79, 1), (77, 1), (74, 1), (77, t3), (79, t3), (82, t3), (84, 7)]
    s.mel('tpt', 40, fin, 118); s.mel('horn', 40, fin, 118, -12); s.mel('hi', 40, fin, 110)
    c = mj(C)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('br', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('tuba', 52, 7, 36, 120); s.n('cb', 52, 7, 36, 120)
    s.n('dr', 52, 4, 49, 127); s.n('dr', 52, 4, 57, 120); P.hit('lo', 52, 1.5)
    for k in range(20): s.n('timp', 52 + k * .25, .25, 48, 120 - k * 4)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

if __name__ == '__main__':
    for n in sys.argv[4:] or ['theme', 'battle', 'lead', 'stingers']: globals()[n]()
