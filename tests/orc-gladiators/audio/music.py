# Original score for Tusk & Chain, rendered with FluidSynth and a General MIDI soundfont.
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

# D minor. chord roots and triads
D, Eb, E, F, G, A, Bb, C = 50, 51, 52, 53, 55, 57, 58, 60
def mn(r): return [r, r + 3, r + 7]
def mj(r): return [r, r + 4, r + 7]

# The gladiators' theme, in D minor (8 bars)
THEME = [(62, 1.5), (62, .5), (65, 1), (69, 1), (67, 1.5), (65, .5), (64, 2), (62, 1.5), (62, .5), (65, 1), (70, 1), (69, 4),
         (74, 1.5), (72, .5), (70, 1), (69, 1), (67, 1.5), (69, .5), (70, 1), (67, 1), (65, 1.5), (64, .5), (62, 1), (61, 1), (62, 4)]
THEME_CH = [(D, mn), (C - 12, mj), (Bb - 12, mj), (A - 12, mj), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn)]
THEME_B = [(69, 2), (70, 1), (72, 1), (74, 3), (72, 1), (70, 2), (69, 1), (67, 1), (69, 4), (65, 2), (67, 1), (69, 1), (70, 3), (69, 1), (67, 1.5), (65, .5), (64, 1), (67, 1), (69, 4)]
THEME_BCH = [(F, mj), (Bb - 12, mj), (G - 12, mn), (D, mn), (D, mn), (G - 12, mn), (C - 12, mj), (A - 12, mj)]

def calm():
    s = Score(72, 16, 11); P = Perc(s)
    s.inst('str', SLOW, 90, 50, 100); s.inst('cb', CB, 90, 70, 80); s.inst('ch', OOH, 80, 64, 110); s.inst('horn', HORN, 92, 44, 110)
    s.inst('harp', HARP, 80, 84, 90); s.inst('vc', VC, 95, 76, 90); s.inst('fl', SHAKU, 70, 40, 120)
    prog = THEME_CH + THEME_BCH
    for i, (r, q) in enumerate(prog):
        b = i * 4; ch = q(r)
        s.n('cb', b, 4, r - 12 if r > 45 else r, 70); s.n('str', b, 4, [c + 12 for c in ch], 52)
        if i >= 4: s.n('ch', b, 4, [ch[0] + 12, ch[2] + 12], 50)
        for j, k in enumerate([0, 2, 1, 2, 0, 2, 1, 2]):
            s.n('harp', b + j * .5, 1, ch[k] + (12 if j in (2, 3, 6) else 0) + 12, 48 + (10 if j == 0 else 0))
        P.hit('lo', b, 0.55 if i % 2 == 0 else 0.35); P.hit('lo', b + 2.5, 0.22)
        if i % 4 == 3: P.hit('mid', b + 3, 0.25, -.3); P.hit('mid', b + 3.5, 0.3, .3)
    s.mel('horn', 0, THEME, 72, -12)
    s.mel('vc', 32, THEME_B, 84, -12); s.mel('fl', 48, THEME_B[10:], 60, 0)
    return loop_out('calm', s, add(s.render('calm'), hall(P.buf, 2.5, .4), 0.14))

def ostinato(s, name, b, r, q, vel=90, up=0):
    ch = q(r); pat = [0, 0, 2, 0, 1, 0, 2, 1]
    for j, k in enumerate(pat):
        s.n(name, b + j * .5, .4, ch[k] + up, vel + (18 if j in (0, 3, 6) else 0))

def groove(P, b, i, heavy=1.0, fill=False):
    for t, g in ((0, 1), (1.5, .7), (2, .85), (3.5, .5)): P.hit('lo', b + t, g * heavy)
    for t, g, p in ((.5, .4, -.4), (1, .7, -.3), (2.5, .45, .4), (3, .75, .3), (3.25, .35, .4)): P.hit('mid', b + t, g * heavy, p)
    for j in range(8): P.hit('rim', b + j * .5 + .25, .25 * heavy, .5 if j % 2 else -.5)
    if fill:
        for j in range(8): P.hit('hi' if j < 4 else 'mid', b + 2 + j * .25, (.4 + j * .07) * heavy, (j - 4) / 8)

def battle():
    s = Score(132, 32, 5); P = Perc(s)
    s.inst('lo', STR, 110, 76); s.inst('hi', STR, 96, 44); s.inst('cb', CB, 105, 70); s.inst('horn', HORN, 118, 50, 90); s.inst('tbn', TBN, 108, 80, 80)
    s.inst('tuba', TUBA, 100, 70); s.inst('ch', CHOIR, 100, 64, 100); s.inst('timp', TIMP, 105, 60); s.inst('trp', TRPT, 84, 56, 90); s.inst('trem', TREM, 80, 40, 90); s.inst('dr', None, 90)
    A8 = [(D, mn), (D, mn), (Bb - 12, mj), (C - 12, mj), (D, mn), (D, mn), (Bb - 12, mj), (A - 12, mj)]
    prog = A8 + THEME_CH + THEME_BCH + A8
    for i, (r, q) in enumerate(prog):
        b = i * 4; ch = q(r); sec = i // 8
        ostinato(s, 'lo', b, r, q, 84)
        s.n('cb', b, 1.5, r - 12, 100); s.n('cb', b + 1.5, .5, r - 12, 90); s.n('cb', b + 2, 2, r - 12, 96)
        if sec in (0, 3):
            for t in (0, .75, 1.5): s.n('tbn', b + t, .4, [r, r + 7], 108); s.n('tuba', b + t, .5, r - 12, 105)
            s.n('timp', b, 1, r - 12 if r > 47 else r, 110); s.n('timp', b + 1.5, 1, r - 12 if r > 47 else r, 95)
            if i % 2: s.mel('horn', b + 2, [(ch[2] + 12, .5), (ch[1] + 12, .5), (ch[0] + 12, 1)], 100)
            else: s.n('horn', b, 2, ch[0] + 12, 96)
            for j in range(16): s.n('hi', b + j * .25, .22, ch[[0, 1, 2, 1][j % 4]] + 24, 62 + (14 if j % 4 == 0 else 0))
        else:
            s.n('tbn', b, 3.8, [ch[0], ch[2]], 84); s.n('tuba', b, 3.8, r - 12, 90); s.n('ch', b, 3.9, [c + 12 for c in ch], 88 if sec == 2 else 72)
            s.n('timp', b, 1, r - 12 if r > 47 else r, 100)
            if sec == 2: s.n('trem', b, 4, [ch[1] + 24, ch[2] + 24], 70)
        if sec == 3: s.n('ch', b, 1, [c + 12 for c in ch], 100); s.n('ch', b + 1.5, 1, [c + 12 for c in ch], 96); P.hit('anvil', b + 1, .5, .3); P.hit('anvil', b + 3, .5, -.3)
        if i % 8 == 0: s.n('dr', b, 2, 49, 100)
        if i % 8 == 7:
            for j in range(8): s.n('timp', b + 2 + j * .25, .25, 45, 60 + j * 8)
        groove(P, b, i, 1.0 if sec != 2 else .85, i % 4 == 3)
    s.mel('horn', 32, THEME, 112, -12); s.mel('hi', 32, THEME, 96, 12)
    s.mel('hi', 64, THEME_B, 108, 12); s.mel('horn', 64, THEME_B, 108, -12); s.mel('trp', 64, THEME_B, 84, 0)
    return loop_out('battle', s, add(s.render('battle'), hall(P.buf, 1.8, .3), 0.16))

def boss():
    s = Score(144, 32, 9); P = Perc(s)
    s.inst('lo', STR, 112, 76); s.inst('hi', STR, 100, 44); s.inst('cb', CB, 108, 70); s.inst('horn', HORN, 118, 50, 90); s.inst('tbn', TBN, 116, 80, 80)
    s.inst('tuba', TUBA, 108, 70); s.inst('ch', CHOIR, 118, 64, 100); s.inst('timp', TIMP, 110, 60); s.inst('br', BRASS, 96, 60, 80); s.inst('trem', TREM, 90, 40, 90); s.inst('dr', None, 96); s.inst('ooh', CHOIR, 100, 30, 100)
    # Phrygian menace: Dm - Eb
    A8 = [(D, mn), (Eb, mj), (D, mn), (C - 12, mj), (D, mn), (Eb, mj), (Bb - 12, mj), (A - 12, mj)]
    B8 = [(G - 12, mn), (G - 12, mn), (D, mn), (D, mn), (Eb, mj), (C - 12, mn), (A - 12, mj), (A - 12, mj)]
    prog = A8 + B8 + THEME_CH + A8
    for i, (r, q) in enumerate(prog):
        b = i * 4; ch = q(r); sec = i // 8
        for j in range(16):
            acc = j % 8 in (0, 3, 6)
            s.n('lo', b + j * .25, .22, r + (12 if j % 8 in (3, 6) else 0) + (1 if j % 8 == 7 and sec != 2 else 0), 110 if acc else 72)
        s.n('cb', b, 4, r - 12, 105)
        for t in (0, .75, 1.5, 2.5): s.n('timp', b + t, .5, r - 12 if r > 47 else r, 112 if t == 0 else 92)
        if sec in (0, 3):
            for t, d in ((0, .6), (.75, .6), (1.5, 1.2)): s.n('tbn', b + t, d, [r, r + 7, r + 12], 118); s.n('tuba', b + t, d, r - 12, 115); s.n('br', b + t, d * .8, [c + 12 for c in ch], 100)
            s.n('ch', b, .7, [c + 12 for c in ch], 118); s.n('ch', b + 1.5, .7, [c + 12 for c in ch], 112); s.n('ch', b + 3, .9, [c + 12 for c in ch], 105)
            s.n('trem', b, 4, [r + 24, r + 25 if sec == 3 else r + 31], 80)
        else:
            s.n('tbn', b, 3.9, [ch[0], ch[2]], 100); s.n('tuba', b, 3.9, r - 12, 105); s.n('ooh', b, 3.9, [c + 12 for c in ch], 90)
            for j in range(8): s.n('hi', b + j * .5, .4, ch[[0, 2, 1, 2][j % 4]] + 24, 84)
        if i % 4 == 0: s.n('dr', b, 2, 49, 110); s.n('dr', b, 2, 57, 90)
        groove(P, b, i, 1.15, i % 2 == 1)
        for t in (.75, 2.75): P.hit('lo', b + t, .7)
        if sec != 1: P.hit('anvil', b + 2, .45, .2)
    LAMENT = [(74, 3), (75, 1), (74, 2), (70, 2), (69, 3), (70, 1), (69, 4), (67, 2), (70, 2), (75, 3), (74, 1), (73, 4), (76, 4)]
    s.mel('ch', 32, LAMENT, 120); s.mel('horn', 32, LAMENT, 118, -12)
    s.mel('horn', 64, THEME, 122, -12); s.mel('ch', 64, THEME, 118); s.mel('br', 64, THEME, 96)
    s.mel('horn', 96, [(62, 4), (63, 4), (65, 2), (62, 2), (64, 4), (69, 4), (70, 4), (70, 2), (74, 2), (73, 4)], 118, -12)
    return loop_out('boss', s, add(s.render('boss'), hall(P.buf, 1.8, .3), 0.17))

def stingers():
    """Short orchestral cues mixed into the effects sprite by sfx.py."""
    def one(name, bpm, bars, fn):
        s = Score(bpm, bars, 2)
        s.inst('horn', HORN, 120, 54, 100); s.inst('br', BRASS, 110, 70, 100); s.inst('str', STR, 110, 50, 100); s.inst('ch', CHOIR, 115, 64, 110); s.inst('timp', TIMP, 120, 64); s.inst('dr', None, 100); s.inst('harp', HARP, 110, 70, 100); s.inst('bell', 14, 90, 64, 110); s.inst('tbn', TBN, 115, 70, 100)
        fn(s); a = s.render(name, 1, 3); sf.write(f'{WORK}/st_{name}.wav', a.mean(1), SR)
    def clear(s):
        s.mel('br', 0, [(62, .5), (62, .25), (62, .25), (69, 3)], 110); s.n('br', 1, 3, [66, 62], 100); s.n('horn', 1, 3, [50, 57], 110); s.n('str', 1, 3, [62, 66, 69, 74], 100); s.n('timp', 1, 1, 50, 120); s.n('dr', 1, 2, 49, 90)
    def victory(s):
        s.mel('br', 0, [(62, 1), (62, .5), (62, .5), (65, 1), (69, 1), (74, 6)], 118); s.mel('horn', 0, [(62, 1), (62, .5), (62, .5), (65, 1), (69, 1), (74, 6)], 118, -12)
        for t, c in ((0, mj(46)), (2, mj(48)), (4, mj(50))):
            d = 6 if t == 4 else 2
            s.n('str', t, d, [x + 12 for x in c] + [c[0] + 24], 110); s.n('ch', t, d, [x + 12 for x in c], 115); s.n('tbn', t, d, c, 110); s.n('timp', t, 1, c[0] if c[0] < 52 else c[0] - 12, 120)
        for j in range(12): s.n('timp', 4.5 + j * .25, .25, 50, 70 + j * 4)
        s.n('dr', 4, 4, 49, 120); s.n('br', 4, 6, [66, 69], 110)
    def defeat(s):
        s.mel('horn', 0, [(62, 1.5), (61, 1.5), (58, 1.5), (57, 5)], 90, -12); s.n('str', 0, 4.5, [50, 53, 58], 80); s.n('str', 4.5, 5, [38, 50, 53, 57], 80); s.n('ch', 4.5, 5, [62, 65], 70); s.n('timp', 4.5, 2, 38, 100); s.n('tbn', 4.5, 5, [38, 45], 80)
    def levelup(s):
        for j, p in enumerate([62, 66, 69, 74, 78, 81, 86]): s.n('harp', j * .16, 2, p, 110)
        s.n('ch', .8, 2.5, [62, 66, 69, 74], 100); s.n('bell', 1, 3, 86, 90); s.n('str', .8, 2.5, [74, 78, 81], 80)
    def horn(s):
        s.n('horn', 0, .7, 50, 110); s.n('horn', .75, 3.5, 57, 124); s.n('tbn', .75, 3.5, 45, 110); s.n('tbn', 0, .7, 38, 100); s.n('horn', .75, 3.5, 45, 110)
    one('clear', 120, 1, clear); one('victory', 110, 3, victory); one('defeat', 100, 3, defeat); one('levelup', 120, 1, levelup); one('horn', 100, 2, horn)

if __name__ == '__main__':
    import json
    names = sys.argv[4:] or ['stingers', 'calm', 'battle', 'boss']
    meta = {}
    mf = f'{WORK}/loops.json'
    if os.path.exists(mf): meta = json.load(open(mf))
    for n in names:
        r = globals()[n]()
        if r: meta[n] = r
    json.dump(meta, open(mf, 'w'))
