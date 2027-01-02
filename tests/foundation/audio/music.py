# Original score for Foundation, rendered with FluidSynth and a General MIDI soundfont.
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
C, D, E, F, G, A, Bb = 48, 50, 52, 53, 55, 57, 58
PIANO, CEL, WARM, CLAR = 0, 8, 89, 71

def cut(m, a, b):
    o, t = [], 0
    for p, d in m:
        if a - 1e-6 <= t < b - 1e-6: o.append((p, d))
        t += d
    return o
def up(c, k=12): return [x + k for x in c]
def low(r): return r - 12 if r >= 45 else r

def orch(s):
    s.inst('str', SLOW, 105, 44, 110); s.inst('lo', STR, 105, 80, 90); s.inst('hi', STR, 95, 40, 110); s.inst('trem', TREM, 85, 70, 110)
    s.inst('cb', CB, 110, 70, 90); s.inst('vc', VC, 110, 76, 100); s.inst('horn', HORN, 115, 52, 115); s.inst('tbn', TBN, 100, 84, 100)
    s.inst('timp', TIMP, 115, 60, 100); s.inst('ch', CHOIR, 95, 64, 120); s.inst('harp', HARP, 100, 34, 110); s.inst('pno', PIANO, 105, 60, 110)
    s.inst('cel', CEL, 90, 90, 120); s.inst('pad', WARM, 90, 64, 120); s.inst('dr', None, 100, 64, 100)
    return s

# The Seldon theme in D minor: a patient climb of a fifth, then a long fall.
THEME = [(62, 1.5), (69, .5), (69, 2), (70, 1.5), (69, .5), (67, 1), (65, 1),
         (64, 1.5), (65, .5), (67, 2), (69, 4),
         (62, 1.5), (69, .5), (74, 2), (72, 1.5), (70, .5), (69, 1), (67, 1),
         (65, 1.5), (67, .5), (64, 2), (62, 4)]
CH = [(D, mn), (Bb - 12, mj), (C, mj), (A - 12, mj), (D, mn), (F, mj), (G - 12, mn), (D, mn)]
CH[6] = (A - 12, mj)
# Second subject: hope beyond the fall.
HOPE = [(69, 2), (72, 1), (77, 1), (76, 3), (72, 1), (74, 1.5), (72, .5), (70, 2), (69, 4),
        (70, 2), (74, 1), (77, 1), (76, 2), (72, 2), (74, 1), (73, 1), (76, 2), (74, 4)]
CH2 = [(F, mj), (C, mj), (Bb - 12, mj), (F, mj), (G - 12, mn), (C, mj), (A - 12, mj), (D, mn)]

def arp(s, inst, b, c, vel=55, step=.5, tr=12, pat=(0, 2, 3, 4, 5, 4, 3, 2)):
    tones = [c[0], c[1], c[2], c[0] + 12, c[1] + 12, c[2] + 12, c[0] + 24]
    for k in range(int(4 / step)): s.n(inst, b + k * step, step * 1.8, tones[pat[k % len(pat)]] + tr, vel + (8 if k == 0 else 0))

def theme():
    """Title: piano and harp over a slow swell, then horn and choir."""
    s = orch(Score(66, 16, 4))
    for i in range(16):
        r, q = (CH if i < 8 else CH2)[i % 8]; b = i * 4; c = q(r); big = i >= 8
        s.n('str', b, 4, up(c), 80 if big else 58); s.n('pad', b, 4, up(c), 60)
        s.n('cb', b, 4, low(r), 95 if big else 72); s.n('lo', b, 4, r, 85 if big else 62)
        arp(s, 'harp', b, c, 55)
        if big:
            s.n('ch', b, 4, up(c), 78); s.n('tbn', b, 3.8, c[:2], 70)
            s.n('timp', b, 1, r if r < 53 else r - 12, 85)
        elif i % 2 == 0: s.n('cel', b + 2, 2, [c[1] + 24, c[2] + 24], 50)
    s.mel('pno', 0, THEME, 85); s.mel('vc', 16, cut(THEME, 16, 32), 80, -12)
    s.mel('horn', 32, HOPE, 100, -12); s.mel('hi', 32, HOPE, 88)
    for k in range(12): s.n('timp', 29 + k * .25, .25, 45, 35 + k * 4)
    s.n('dr', 32, 2, 49, 60)
    return loop_out('theme', s, hall(s.render('theme'), 3.2, .3))

BPM, BARS = 72, 16
FORM = [(D, mn), (D, mn), (Bb - 12, mj), (Bb - 12, mj), (G - 12, mn), (G - 12, mn), (A - 12, mj), (A - 12, mj),
        (D, mn), (Bb - 12, mj), (F, mj), (C, mj), (G - 12, mn), (Bb - 12, mj), (A - 12, mj), (A - 12, mj)]

def galaxy():
    """The slow turning of centuries."""
    s = orch(Score(BPM, BARS, 5))
    for i, (r, q) in enumerate(FORM):
        b = i * 4; c = q(r)
        if i % 2 == 0 or i >= 8:
            d = 8 if i < 8 else 4
            s.n('pad', b, d, up(c) + [c[0] + 14], 70); s.n('str', b, d, up(c), 55); s.n('cb', b, d, low(r), 80)
        arp(s, 'pno', b, c, 46, .5, 12, (0, 2, 4, 2, 3, 2, 4, 5) if i % 2 else (0, 2, 3, 5, 4, 2, 3, 2))
        if i % 4 == 1: s.n('cel', b + 1, 2, c[2] + 24, 55); s.n('cel', b + 2.5, 1.5, c[1] + 24, 48)
    s.mel('vc', 8, [(53, 3), (50, 1), (53, 4)], 70); s.mel('vc', 24, [(52, 3), (49, 1), (52, 4)], 70)
    s.mel('horn', 32, THEME, 78, -12)
    return loop_out('galaxy', s, hall(s.render('galaxy'), 3.5, .35))

def crisis():
    """Tension layer over the galaxy bed."""
    s = orch(Score(BPM, BARS, 6)); P = Perc(s)
    for i, (r, q) in enumerate(FORM):
        b = i * 4; c = q(r); tp = r if r < 53 else r - 12
        for k in range(16): s.n('lo', b + k * .25, .18, c[[0, 0, 2, 0][k % 4]] + (12 if k % 8 == 6 else 0), 100 if k % 4 == 0 else 72)
        s.n('trem', b, 4, up(c, 12), 80); s.n('ch', b, 4, up(c), 85)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .7, [c[0], c[2]], 92)
        s.n('timp', b, .5, tp, 110); s.n('timp', b + 1.5, .5, tp, 90); s.n('timp', b + 3, .5, tp, 100); s.n('timp', b + 3.5, .5, tp, 90)
        P.hit('lo', b, .9); P.hit('mid', b + 1.5, .5, -.3); P.hit('mid', b + 2.5, .5, .3); P.hit('lo', b + 3, .6)
        if i % 4 == 0: s.n('dr', b, 2, 49, 80)
    s.mel('horn', 0, [(62, 3), (64, 1), (65, 4), (65, 3), (67, 1), (70, 4), (70, 3), (69, 1), (67, 4), (69, 3), (67, 1), (64, 4)], 100)
    return loop_out('crisis', s, hall(add(s.render('crisis'), P.buf, .3), 2.4, .2))

def chronicle():
    """Quiet intrigue for reading."""
    s = orch(Score(60, 12, 7)); s.inst('clar', CLAR, 95, 50, 110)
    prog = [(A - 12, mn), (F - 12, mj), (D, mn), (E - 12, mj), (A - 12, mn), (C, mj), (D, mn), (E - 12, mj), (F - 12, mj), (C, mj), (D, mn), (E - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b = i * 4; c = q(r)
        s.n('pad', b, 4, up(c), 65); s.n('str', b, 4, up(c), 48); s.n('cb', b, 4, r if r < 45 else r - 12, 70)
        for k, t in enumerate((0, 1.5, 2.5)): s.n('pno', b + t, 2, c[[0, 2, 1][k]] + 12, 48)
        if i % 2: s.n('harp', b + 3, 1, c[1] + 24, 45); s.n('harp', b + 3.5, 1, c[2] + 24, 40)
    s.mel('clar', 4, [(69, 2), (72, 1), (71, 1), (69, 3), (65, 1), (68, 4)], 62)
    s.mel('vc', 16, [(45, 2), (52, 2), (55, 3), (52, 1), (53, 2), (57, 2), (56, 4)], 70)
    s.mel('clar', 32, [(72, 2), (69, 2), (67, 3), (64, 1), (65, 2), (69, 2), (68, 4)], 60)
    return loop_out('chronicle', s, hall(s.render('chronicle'), 3.2, .35))

def stingers():
    def one(name, bpm, bars, fn):
        s = orch(Score(bpm, bars, 2)); fn(s); a = hall(s.render(name, 1, 3), 2.8, .3)
        a = hp(a, 40); a = a / (np.abs(a).max() + 1e-9) * .8
        a[-SR:] *= np.linspace(1, 0, SR)[:, None]
        sf.write(f'{WORK}/{name}.wav', a, SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}.wav', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}/{name}.mp3'], check=True)
    def victory(s):
        m = [(62, 1), (69, .5), (69, 1.5), (71, .5), (73, .5), (74, 6)]
        s.mel('horn', 0, m, 115); s.mel('hi', 0, m, 105, 12)
        for t, c, d in ((0, mn(D), 2), (2, mj(Bb - 12), 1), (3, mj(A - 12), 1), (4, mj(D), 6)):
            s.n('hi', t, d, up(c), 105); s.n('ch', t, d, up(c), 110); s.n('tbn', t, d, c, 105); s.n('cb', t, d, low(c[0]), 110); s.n('timp', t, 1, 50, 120)
        for k in range(16): s.n('timp', 5 + k * .25, .25, 50, 60 + k * 3)
        s.n('dr', 4, 3, 49, 105)
    def defeat(s):
        m = [(69, 1.5), (65, .5), (64, 2), (62, 4)]
        s.mel('horn', 0, m, 95, -12); s.mel('lo', 0, m, 80)
        for t, c, d in ((0, mn(D), 2), (2, mj(Bb - 12), 2), (4, mn(D), 4)): s.n('lo', t, d, c, 85); s.n('cb', t, d, low(c[0]), 90); s.n('tbn', t, d, c[:2], 75)
        s.n('timp', 4, 1, 50, 105)
    def clear(s):
        m = [(62, .5), (69, .5), (74, 3)]
        s.mel('horn', 0, m, 108); s.mel('hi', 0, m, 95, 12); s.n('ch', 1, 3, up(mj(D)), 95); s.n('lo', 1, 3, mj(D), 95); s.n('timp', 1, 1, 50, 115)
        for k, p in enumerate((62, 66, 69, 74, 78, 81)): s.n('harp', 1 + k * .12, 2, p + 12, 80)
    one('victory', 100, 3, victory); one('defeat', 84, 2, defeat); one('clear', 110, 1, clear)

def trailer():
    """Thirty-second trailer cue: 96 bpm, 12 bars of 2.5 s."""
    s = orch(Score(96, 12, 9)); P = Perc(s, 1)
    prog = [(D, mn), (Bb - 12, mj), (D, mn), (Bb - 12, mj), (C, mj), (A - 12, mj), (D, mn), (F, mj), (G - 12, mn), (A - 12, mj), (D, mj), (D, mj)]
    for i, (r, q) in enumerate(prog[:10]):
        b = i * 4; c = q(r); tp = r if r < 53 else r - 12
        s.n('cb', b, 4, low(r), 105); s.n('pad', b, 4, up(c), 80)
        arp(s, 'pno', b, c, 70, .5, 12)
        if i >= 2:
            s.n('trem', b, 4, up(c), 75 + i * 3)
            for k in range(16): s.n('lo', b + k * .25, .18, c[[0, 0, 2, 0][k % 4]] + (12 if k % 8 == 6 else 0), 108 if k % 4 == 0 else 80)
            for k, v in ((0, 120), (1.5, 100), (2.5, 100), (3, 110), (3.5, 95)): s.n('timp', b + k, .4, tp, v)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 100)
        if i >= 6: s.n('ch', b, 4, up(c), 108)
        if i in (2, 6): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.3)
    s.mel('horn', 0, [(62, 1.5), (69, .5), (69, 2), (70, 1.5), (69, .5), (65, 2)], 100, -12)
    for k in range(8): s.n('timp', 6 + k * .25, .25, 46, 60 + k * 8)
    s.mel('horn', 8, THEME, 115, -12); s.mel('hi', 24, cut(THEME, 16, 32), 112)
    s.mel('horn', 24, cut(THEME, 16, 32), 110)
    c = mj(D)
    s.n('hi', 40, 7, up(c) + up(c, 24), 120); s.n('ch', 40, 7, up(c), 120); s.n('horn', 40, 7, up(c), 120); s.n('tbn', 40, 7, c, 120); s.n('cb', 40, 7, 38, 120)
    s.n('dr', 40, 4, 49, 127); P.hit('lo', 40, 1.5)
    for k in range(20): s.n('timp', 40 + k * .25, .25, 50, 120 - k * 4)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.8, .25)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

if __name__ == '__main__':
    for n in sys.argv[4:] or ['theme', 'galaxy', 'crisis', 'chronicle', 'stingers']: globals()[n]()
