# Original orchestral score for Stormlight, rendered with FluidSynth and a General MIDI soundfont.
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

def loop_out(name, s, mix, kbps=72):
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

CEL, PIANO, ENG, CLAR = 8, 0, 69, 71
# The Radiant theme in D dorian, 8 bars: a leap of a sixth that climbs on.
THEME = [(62, 1), (71, 2), (69, .5), (67, .5),
         (69, 1.5), (65, .5), (64, 2),
         (62, 1), (72, 2), (71, .5), (69, .5),
         (71, 1), (74, 1), (76, 2),
         (77, 1.5), (76, .5), (74, 1), (72, 1),
         (74, 1.5), (72, .5), (69, 2),
         (70, 1), (69, 1), (67, 1), (65, .5), (67, .5),
         (69, 4)]
CH = [(D, mn), (F, mj), (A - 12, mn), (G, mj), (Bb - 12, mj), (F, mj), (G, mn), (A - 12, mj)]
# Answer in F major.
ANS = [(69, 1), (72, 1), (77, 2), (76, 1.5), (74, .5), (72, 2), (74, 1), (76, 1), (77, 1), (79, 1), (81, 4),
       (79, 1.5), (77, .5), (76, 1), (74, 1), (72, 1), (74, 1), (77, 2), (76, 1), (74, 1), (72, 1), (76, 1), (74, 4)]
CH2 = [(F, mj), (C, mj), (D, mn), (F, mj), (C, mj), (Bb - 12, mj), (A - 12, mj), (D, mn)]
# Odium: a grinding tritone figure.
DARK = [(50, 1.5), (51, .5), (50, 1), (56, 1), (55, 3), (None, 1), (50, 1.5), (51, .5), (53, 1), (56, 1), (57, 2), (56, 2)]

def arp(c): return [c[0], c[2], c[0] + 12, c[1] + 12, c[2] + 12, c[1] + 12, c[0] + 12, c[2]]

def title():
    s = orch(Score(76, 16, 11)); s.ch['tpt'] = (s.ch['tpt'][0], SLOW, 100, 64, 110)
    for i in range(16):
        r, q = (CH if i < 8 else CH2)[i % 8]; b = i * 4; c = q(r); v = 60 if i < 8 else 88
        s.n('str', b, 4, up(c), v); s.n('cb', b, 4, low(r), v + 15); s.n('lo', b, 4, r, v)
        for k, x in enumerate(arp(c)): s.n('harp', b + k * .5, 1, x + 12, 58)
        if i >= 4: s.n('ch', b, 4, up(c), 55 if i < 8 else 85)
        if i >= 8:
            s.n('tbn', b, 4, c[:2], 70); s.n('timp', b, 1, r if r < 55 else r - 12, 85); s.n('timp', b + 2.5, .5, r if r < 55 else r - 12, 65)
    s.mel('fl', 0, cut(THEME, 0, 16), 85); s.mel('horn', 16, cut(THEME, 16, 32), 95, -12); s.mel('fl', 16, cut(THEME, 16, 32), 70, 12)
    s.mel('horn', 32, ANS, 105, -12); s.mel('hi', 32, ANS, 95); s.n('dr', 32, 2, 49, 60)
    loop_out('title', s, hall(s.render('title'), 2.8, .25))

def wander():
    """Exploration: harp, flute and soft strings."""
    s = Score(68, 16, 5); s.inst('str', SLOW, 100, 50, 110); s.inst('harp', HARP, 110, 36, 100); s.inst('fl', FLUTE, 100, 70, 110); s.inst('vc', VC, 100, 80, 100)
    s.inst('ob', ENG, 95, 60, 110); s.inst('cel', CEL, 80, 90, 110); s.inst('cb', CB, 90, 64, 90)
    prog = [(D, mn), (G, mj), (D, mn), (C, mj), (F, mj), (G, mj), (A - 12, mn), (A - 12, mn)]
    for i in range(16):
        r, q = prog[i % 8]; b = i * 4; c = q(r)
        s.n('str', b, 4, up(c), 50); s.n('cb', b, 4, low(r), 60)
        for k, x in enumerate(arp(c)):
            if k % 2 == 0 or i >= 4: s.n('harp', b + k * .5, 1.5, x + 12, 55)
        if i % 2: s.n('cel', b + 3, 1, c[2] + 24, 45)
    m = [(74, 2), (76, 1), (77, 1), (79, 3), (None, 1), (81, 1.5), (79, .5), (77, 1), (76, 1), (76, 3), (None, 1), (77, 2), (81, 2), (79, 1), (77, 1), (74, 2), (76, 4), (None, 4)]
    s.mel('fl', 0, m, 72); s.mel('ob', 32, cut(THEME, 0, 16), 70, -12); s.mel('vc', 32, [(50, 4), (55, 4), (53, 4), (52, 4)], 60)
    s.mel('fl', 48, [(81, 2), (79, 1), (77, 1), (79, 2), (83, 2), (81, 4), (None, 4)], 66)
    loop_out('wander', s, hall(s.render('wander'), 3, .3))

def court():
    """Intrigue and study: pizzicato, clarinet and cello."""
    s = Score(88, 16, 6); s.inst('pz', PIZZ, 110, 44, 90); s.inst('cl', CLAR, 100, 70, 100); s.inst('vc', VC, 100, 80, 100); s.inst('str', SLOW, 90, 60, 110); s.inst('harp', HARP, 90, 30, 100); s.inst('ob', OBOE, 90, 56, 100)
    prog = [(A - 12, mn), (D, mn), (E, mj), (A - 12, mn), (F, mj), (D, mn), (E, mj), (E, mj)]
    for i in range(16):
        r, q = prog[i % 8]; b = i * 4; c = q(r)
        for k, j in enumerate([0, 2, 1, 2, 0, 2, 1, 2]): s.n('pz', b + k * .5, .4, c[j] + 12 + (12 if k in (3, 7) else 0), 70 if k % 2 == 0 else 55)
        s.n('vc', b, 3.5, r, 62); s.n('str', b, 4, up(c), 40)
    m = [(69, 1.5), (72, .5), (71, 1), (69, 1), (65, 2), (69, 2), (68, 1.5), (71, .5), (74, 2), (72, 3), (None, 1), (72, 1), (77, 1.5), (76, .5), (74, 1), (74, 2), (77, 2), (76, 1), (74, 1), (71, 1), (68, 1), (71, 3), (None, 1)]
    s.mel('cl', 0, m, 72); s.mel('ob', 32, cut(m, 0, 16), 66, 12); s.mel('cl', 48, cut(m, 16, 32), 70)
    loop_out('court', s, hall(s.render('court'), 2.4, .25))

def sorrow():
    """Quiet piano and strings for grief and resolve."""
    s = Score(60, 12, 8); s.inst('p', PIANO, 105, 60, 110); s.inst('str', SLOW, 100, 50, 115); s.inst('vc', VC, 100, 78, 110); s.inst('ooh', OOH, 80, 64, 120)
    prog = [(D, mn), (Bb - 12, mj), (F, mj), (C, mj), (D, mn), (Bb - 12, mj), (G, mn), (A - 12, mj), (Bb - 12, mj), (F, mj), (G, mn), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b = i * 4; c = q(r); s.n('str', b, 4, up(c), 48); s.n('vc', b, 4, low(r) + 12 if r < 48 else r, 58)
        for k, x in enumerate([c[0], c[2], c[0] + 12, c[1] + 12]): s.n('p', b + k, 2, x, 48)
        if i >= 8: s.n('ooh', b, 4, up(c), 50)
    s.mel('p', 0, [(74, 2), (77, 1), (76, 1), (74, 3), (72, 1), (72, 2), (69, 2), (67, 4), (69, 2), (74, 2), (77, 3), (76, 1), (74, 2), (70, 2), (73, 4), (74, 2), (77, 2), (81, 3), (79, 1), (79, 2), (77, 1), (74, 1), (76, 4)], 62)
    loop_out('sorrow', s, hall(s.render('sorrow'), 3.2, .3))

def mystic():
    """Shadesmar and visions."""
    s = Score(64, 12, 12); s.inst('ooh', OOH, 100, 64, 120); s.inst('cel', CEL, 100, 40, 120); s.inst('harp', HARP, 100, 84, 120); s.inst('str', SLOW, 95, 60, 120); s.inst('cb', CB, 90, 64, 100); s.inst('fl', FLUTE, 90, 70, 120)
    prog = [[50, 54, 57, 61], [52, 56, 59, 62], [50, 54, 57, 61], [48, 52, 55, 59], [46, 50, 53, 57], [48, 52, 55, 59]]
    for i in range(12):
        c = prog[i % 6]; b = i * 4; s.n('str', b, 4, up(c[:3]), 50); s.n('ooh', b, 4, up(c[1:]), 55); s.n('cb', b, 4, c[0] - 12, 60)
        for k in range(8): s.n('harp' if k % 2 else 'cel', b + k * .5, 1, c[(k * 3 + i) % 4] + 24, 50)
    s.mel('fl', 16, [(78, 3), (80, 1), (80, 2), (76, 2), (78, 4), (79, 2), (76, 2), (77, 4), (76, 4)], 60)
    loop_out('mystic', s, hall(s.render('mystic'), 3.5, .35))

def battle():
    s = orch(Score(132, 24, 21)); P = Perc(s)
    for i in range(24):
        r, q = CH[i % 8] if i < 16 else [(D, mn), (D, mn), (Eb, mj), (D, mn), (Bb - 12, mj), (C, mj), (G, mn), (A - 12, mj)][i - 16]; b = i * 4; c = q(r)
        for k in range(8): s.n('lo', b + k * .5, .3, [r, r, r + 12, r, r + 7, r, r + 12, r + 7][k], 105 if k in (0, 3, 6) else 82)
        for k in range(8): s.n('hi', b + k * .5, .3, up(c)[[0, 2, 1, 2][k % 4]] + 12, 70)
        s.n('cb', b, 4, low(r), 100); s.n('str', b, 4, up(c), 80)
        tp = r if r < 55 else r - 12
        for k in (0, 1.5, 3): s.n('timp', b + k, .5, tp, 100)
        P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .6, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .5); P.hit('hi', b + .75, .35, .4)
        if i % 4 == 3: [P.hit('hi', b + 3 + k * .25, .6, (k - 1.5) * .3) for k in range(4)]
        if i >= 8: s.n('ch', b, 4, up(c), 85)
        if i >= 16 or i < 8:
            for k in (0, .75, 1.5): s.n('tbn', b + k, .5, c[:2], 100)
        if i % 8 == 0: s.n('dr', b, 2, 49, 95)
    s.mel('horn', 0, THEME, 108, -12); s.mel('tpt', 32, THEME, 105); s.mel('horn', 32, THEME, 108, -12); s.mel('str', 32, THEME, 90, 12)
    s.mel('tbn', 64, DARK, 112); s.mel('br', 80, DARK, 105, 12); s.mel('tbn', 80, DARK, 110)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .35), 2.2, .2))

def stingers():
    def one(name, bpm, bars, fn):
        s = orch(Score(bpm, bars, 2)); fn(s); a = hall(s.render(name, 1, 3), 2.4, .25)
        a = hp(a, 40); a = a / (np.abs(a).max() + 1e-9) * .8; a[-SR:] *= np.linspace(1, 0, SR)[:, None]
        sf.write(f'{WORK}/{name}.wav', a, SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}.wav', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/{name}.mp3'], check=True)
    def done(s):
        m = [(62, .5), (69, .5), (71, 1), (74, 4)]
        s.mel('horn', 0, m, 100); s.mel('hi', 0, m, 85, 12)
        for t, c, d in ((0, mj(Bb - 12), 1), (1, mj(C), 1), (2, mj(D), 4)): s.n('str', t, d, up(c), 95); s.n('ch', t, d, up(c), 90); s.n('cb', t, d, low(c[0]), 95); s.n('tbn', t, d, c[:2], 80)
        s.n('timp', 2, 1, 50, 100)
    def oath(s):
        for k in range(16): s.n('timp', k * .125, .125, 50, 50 + k * 4)
        c = mj(D); s.n('str', 2, 6, up(c) + up(c, 24), 120); s.n('ch', 2, 6, up(c) + [74], 120); s.n('br', 2, 6, up(c), 115); s.n('tbn', 2, 6, c, 115); s.n('cb', 2, 6, 38, 120)
        s.mel('horn', 2, [(62, 1), (71, 2), (74, 3)], 120); s.n('dr', 2, 4, 49, 110)
        for k, x in enumerate([62, 66, 69, 74, 78, 81, 86, 90]): s.n('harp', 1 + k * .125, 2, x, 100)
    def fail(s):
        s.mel('horn', 0, [(57, 1), (56, 1), (53, 3)], 90); s.n('str', 0, 5, up(mn(D)), 80); s.n('cb', 0, 5, 38, 90); s.n('timp', 2, 1, 50, 90)
    one('done', 100, 2, done); one('oath', 100, 2, oath); one('fail', 90, 2, fail)

def trailer():
    """Thirty-second cue at 120 bpm: flight, battle, a held breath under the oath, release, and the title."""
    s = orch(Score(120, 15, 9)); P = Perc(s, 1)
    def drive(b, r, q, beats=4, v=100, choir=False):
        c = q(r); tp = r if r < 55 else r - 12
        s.n('cb', b, beats, low(r), v + 5); s.n('trem', b, beats, up(c), v - 15)
        for k in range(int(beats * 2)): s.n('lo', b + k * .5, .3, [r, r, r + 12, r, r + 7, r, r + 12, r + 7][k % 8], v + 8 if k % 8 in (0, 3, 6) else v - 12)
        for k in (0, 1.5, 3):
            if k < beats: s.n('timp', b + k, .4, tp, v + 10); s.n('tbn', b + k, .6, c, v + 5)
        for k, (d, g, pan) in {0: ('lo', 1, 0), .75: ('hi', .4, .4), 1.5: ('lo', .7, 0), 2.5: ('mid', .7, -.3), 3: ('mid', .7, .3), 3.5: ('hi', .6, 0)}.items():
            if k < beats: P.hit(d, b + k, g, pan)
        if choir: s.n('ch', b, beats, up(c), v + 5)
    def hit(b, g=1.0): s.n('dr', b, 2, 49, int(110 * min(g, 1.1))); P.hit('lo', b, 1.3 * g)
    def roll(b, beats, pitch=45, v0=55, v1=115):
        n = int(beats * 4)
        for k in range(n): s.n('timp', b + k * .25, .25, pitch, v0 + (v1 - v0) * k / n)
    # 0-4 s: over the Plains
    for i, (r, q) in enumerate([(D, mn), (Bb - 12, mj)]):
        b = i * 4; c = q(r); s.n('cb', b, 4, low(r), 95); s.n('trem', b, 4, up(c), 70 + i * 8); s.n('ch', b, 4, up(c), 80)
        for k, x in enumerate(arp(c)): s.n('harp', b + k * .5, 1, x + 12, 80)
    s.mel('horn', 0, [(62, 1), (71, 2), (69, .5), (67, .5), (70, 2), (74, 2)], 92, -12)
    roll(6, 2)
    # 4-17 s: the fight
    hit(8)
    for i, (r, q) in enumerate(CH[:6] + [(A - 12, mj)]): drive(8 + i * 4, r, q, 4 if i < 6 else 2, 96 + i * 2, i >= 4)
    hit(17, .8); hit(23, .9); hit(27, .9); hit(30)
    s.mel('horn', 8, cut(THEME, 0, 24), 108, -12); s.mel('hi', 8, cut(THEME, 0, 24), 95, 12); s.mel('tpt', 24, cut(THEME, 16, 24), 105)
    s.n('tpt', 32, 2, [69, 73, 76], 110)
    # 17-20 s: everything falls away under the Words
    for b, d, (r, q) in ((34, 3, (Bb - 12, mj)), (37, 3, (A - 12, mj))):
        c = q(r); s.n('str', b, d, up(c), 70); s.n('ch', b, d, up(c), 75); s.n('cb', b, d, low(r), 80)
    for k in range(12): s.n('trem', 34 + k * .5, .5, [74, 76, 77, 79, 81, 85][k // 2], 50 + k * 5)
    roll(38, 2, 45, 50, 120)
    for k, x in enumerate([57, 61, 64, 69, 73, 76, 81, 85]): s.n('harp', 39 + k * .125, 1.5, x, 100)
    # 20-26 s: release
    hit(40, 1.2)
    for i, (r, q) in enumerate([(Bb - 12, mj), (C, mj), (A - 12, mj)]): drive(40 + i * 4, r, q, 4, 112, True)
    hit(43, .8); hit(48, .8)
    fin = [(74, 1.5), (77, .5), (82, 2), (79, 1.5), (76, .5), (79, 1), (84, 1), (81, 1), (79, .5), (81, .5), (85, 2), (86, 7)]
    s.mel('tpt', 40, fin, 118); s.mel('horn', 40, fin, 118, -12); s.mel('hi', 40, fin, 110)
    for k in range(8): P.hit('mid', 50 + k * .25, .5 + k * .07, (k % 2 - .5))
    # 26 s: the title
    c = mj(D)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('br', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('tuba', 52, 7, 38, 120); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 127); s.n('dr', 52, 4, 57, 120); P.hit('lo', 52, 1.5)
    for k in range(20): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 4)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

if __name__ == '__main__':
    for n in sys.argv[4:] or ['title', 'wander', 'court', 'sorrow', 'mystic', 'battle', 'stingers']: globals()[n]()
