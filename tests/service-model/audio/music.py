# Original orchestral score for Service Model, rendered with FluidSynth and a General MIDI soundfont.
# python music.py <soundfont.sf2> <work dir> <out dir> <loops.js> [names...]
import sys, os, subprocess, random, json
import numpy as np, soundfile as sf, mido
from scipy.signal import butter, sosfilt, fftconvolve

SF2, WORK, OUT, INDEX = sys.argv[1:5]
os.makedirs(WORK, exist_ok=True)
SR = 44100
TPB = 480
# GM programs
STR, SLOW, TREM, PIZZ, CB, VC, CHOIR, OOH, HORN, TBN, TUBA, BRASS, TRPT, TIMP, HARP, FLUTE, OBOE = 48, 49, 44, 45, 43, 42, 52, 53, 60, 57, 58, 61, 56, 47, 46, 73, 68
PIANO, EP, CELESTA, GLOCK, MBOX, VIBES, MARIMBA, HARPSI, ORGAN, NYLON, BASS, CLAR, BSN, WARM, GLASS, HALO, SWEEP, ENG, MUTE, VIOLIN, KALIMBA, SAW = 0, 4, 8, 9, 10, 11, 12, 6, 19, 24, 32, 71, 70, 89, 92, 94, 95, 69, 59, 40, 108, 81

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

def hall(x, sec=2.4, wet=0.2):
    rng = np.random.default_rng(3); n = int(SR * sec); t = np.arange(n) / SR; out = x.copy()
    for c in range(2):
        ir = lp(rng.standard_normal(n), 4500) * np.exp(-t * 6.9 / sec); ir[:int(SR * 0.025)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += fftconvolve(x[:, c], ir)[:len(x)] * wet
    return out

def master(x, level):
    # leave room in the middle for speech
    x = hp(x, 45); x = x - 0.3 * bp(x, 1200, 3500) - 0.25 * lp(x, 120)
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * level
    return np.tanh(x * 1.3) / 1.3

LOOPS = {}
def out(name, s, level=0.11, wet=0.2):
    mix = hall(s.render(name), 2.6, wet)
    n = int(round(s.sec * SR)); seg = mix[n:2 * n]
    seg = master(np.concatenate([seg, seg, seg]), level)[n:2 * n]
    pad = SR // 2
    sf.write(f'{WORK}/{name}_m.wav', np.concatenate([seg[-pad:], seg, seg[:pad]]), SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', '64k', f'{OUT}/{name}.mp3'], check=True)
    LOOPS[name] = round(n / SR, 4); print(name, LOOPS[name], flush=True)

# ------------------------------------------------------------------ harmony
Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'M7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), 's': (0, 5, 7), 's2': (0, 2, 7), 'a9': (0, 4, 7, 14), 'm9': (0, 3, 7, 14), 'd': (0, 3, 6), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), '5': (0, 7, 12)}
PC = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'Ab': 8, 'G#': 8, 'A': 9, 'Bb': 10, 'B': 11}
def ch(sym):
    r = sym[:2] if sym[1:2] in ('#', 'b') else sym[:1]
    root = 36 + PC[r]
    if root > 43: root -= 12
    return root, [root + i for i in Q[sym[len(r):]]]
def prog(t): return [ch(c) for c in t.split()]
def voice(c, lo=55):
    o = []
    for p in c:
        while p < lo: p += 12
        while p >= lo + 12: p -= 12
        o.append(p)
    return sorted(o)
def arp(c, lo=55): v = voice(c, lo); return v + [p + 12 for p in v] + [p + 24 for p in v]

MAJ, MIN, DOR = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 9, 10]
def scale(key, mode): return [p for p in range(24, 108) if (p - PC[key]) % 12 in mode]

# The valet's motif, in scale steps: a courteous rise and a small bow.
MOTIF = [(0, 1), (2, .5), (4, .5), (5, 1.5), (4, .5), (2, 1), (3, 1), (1, 2)]
MOTIF2 = [(4, 1), (5, .5), (7, .5), (6, 1.5), (4, .5), (3, 1), (1, 1), (0, 2)]

def melody(s, inst, P, sc, start, vel=70, rhythms=None, motif=None, lo=64, hi=84, rest=0.0, legato=0.95, seed=0, tr=0, stretch=1.0, every=1):
    """Phrase-shaped melody over a progression: chord tones on strong beats, steps between."""
    r = random.Random(seed); rhythms = rhythms or [[1, .5, .5, 2], [1.5, .5, 1, 1], [2, 1, 1], [.5, .5, 1, 2], [3, 1]]
    cur = min(range(len(sc)), key=lambda i: abs(sc[i] - (lo + hi) / 2))
    cell = [r.choice(rhythms) for _ in range(4)]
    for i, (root, c) in enumerate(P):
        if (i // every) % 2 and every > 1: continue
        b = start + i * 4
        if r.random() < rest: continue
        pcs = {p % 12 for p in c}
        def near(k, d=0):
            k = max(0, min(len(sc) - 1, k + d))
            for o in (0, 1, -1, 2, -2):
                if sc[k + o] % 12 in pcs: return k + o
            return k
        if motif and i % 4 == 0:
            m = motif[(i // 4) % len(motif)]; base = near(cur); t = 0
            for st, d in m:
                d *= stretch; k = base + st
                if t + d > 8 * stretch: break
                s.n(inst, b + t, d * legato, sc[k] + tr, vel + (6 if t % 4 == 0 else 0)); t += d; cur = k
            skip = int(round(t / 4)) - 1; s._skip = skip; continue
        if getattr(s, '_skip', 0) > 0: s._skip -= 1; continue
        rh = [4] if i % 4 == 3 else cell[i % 4]
        t = 0
        for d in rh:
            drift = -1 if sc[cur] > hi else 1 if sc[cur] < lo else r.choice([-2, -1, -1, 1, 1, 2])
            cur = near(cur, drift) if t in (0, 2) or d >= 2 else cur + drift
            s.n(inst, b + t, d * legato, sc[cur] + tr, vel + (5 if t == 0 else -4)); t += d
    s._skip = 0

def pads(s, inst, P, vel=55, lo=52, start=0, dur=4):
    for i, (r, c) in enumerate(P): s.n(inst, start + i * 4, dur, voice(c, lo), vel)
def bass(s, inst, P, pat=((0, 4, 0),), vel=75, start=0, up=0):
    for i, (r, c) in enumerate(P):
        for t, d, o in pat: s.n(inst, start + i * 4 + t, d, r + o + up, vel)
def arps(s, inst, P, pat, step=.5, vel=55, lo=55, start=0, dur=None, acc=8):
    for i, (r, c) in enumerate(P):
        a = arp(c, lo)
        for k in range(int(4 / step)):
            j = pat[k % len(pat)]
            if j is not None: s.n(inst, start + i * 4 + k * step, dur or step * 1.5, a[j], vel + (acc if k == 0 else 0))
def stabs(s, inst, P, pat, vel=60, lo=55, start=0, d=.4):
    for i, (r, c) in enumerate(P):
        for t in pat: s.n(inst, start + i * 4 + t, d, voice(c, lo), vel)
def drums(s, bars, pat, start=0):
    for i in range(bars):
        for t, n, v in pat: s.n('dr', start + i * 4 + t, .2, n, v)

M = [MOTIF, MOTIF2]
# ------------------------------------------------------------------ cues
def title():
    P = prog('D A Bm G D F#m G A Bm G D A G D Em A'); s = Score(76, 16, 1); sc = scale('D', MAJ)
    s.inst('p', PIANO, 100, 60, 80); s.inst('st', SLOW, 90, 50, 100); s.inst('cl', CLAR, 95, 74, 90); s.inst('vc', VC, 95, 80, 90); s.inst('h', HARP, 80, 40, 100); s.inst('hn', HORN, 80, 64, 100)
    arps(s, 'p', P, [0, 2, 3, 4, 5, 4, 3, 2], vel=48, lo=50); bass(s, 'vc', P, vel=70, up=12); pads(s, 'st', P, 52)
    melody(s, 'cl', P[:8], sc, 0, 78, motif=M, lo=66, hi=81, seed=3); melody(s, 'st', P[8:], sc, 32, 80, motif=M, lo=71, hi=86, seed=4)
    melody(s, 'hn', P[8:], sc, 32, 60, rhythms=[[4], [2, 2]], lo=55, hi=67, seed=5); arps(s, 'h', P[8:], [None, 3, 4, 5, 6, None, None, None], vel=50, start=32)
    out('title', s, .12)

def manor():
    P = prog('D Bm Em A7 D G Em A7 G D Em Bm G A7 D A7'); s = Score(92, 16, 2); sc = scale('D', MAJ)
    s.inst('pz', PIZZ, 100, 50, 70); s.inst('cl', CLAR, 90, 70, 80); s.inst('bs', BSN, 95, 80, 70); s.inst('hc', HARPSI, 60, 40, 70); s.inst('fl', FLUTE, 80, 60, 90); s.inst('st', SLOW, 70, 64, 100)
    bass(s, 'bs', P, ((0, .8, 12), (2, .8, 19)), 70); stabs(s, 'pz', P, (1, 3), 62); arps(s, 'hc', P, [0, 1, 2, 3, 2, 1, 2, 1], vel=45, lo=60, dur=.4)
    melody(s, 'cl', P[:8], sc, 0, 72, motif=M, lo=64, hi=79, seed=7, legato=.8); melody(s, 'fl', P[8:], sc, 32, 70, motif=[MOTIF2, MOTIF], lo=72, hi=86, seed=8, legato=.8)
    pads(s, 'st', P[8:], 40, start=32)
    out('manor', s)

def road():
    P = prog('Bm G D A Bm G Em F# G D A Bm G D Em F#'); s = Score(88, 16, 3); sc = scale('B', MIN)
    s.inst('g', NYLON, 100, 48, 80); s.inst('ob', OBOE, 85, 72, 90); s.inst('st', SLOW, 85, 60, 100); s.inst('cb', CB, 90, 76, 80); s.inst('p', PIANO, 85, 60, 90)
    arps(s, 'g', P, [0, 2, 3, 4, 3, 2, 3, 4], vel=60, lo=47); bass(s, 'cb', P, ((0, 2.5, 0), (3, 1, 7)), 70); pads(s, 'st', P, 45)
    melody(s, 'ob', P[:8], sc, 0, 70, motif=M, lo=66, hi=81, seed=11, rest=.15); melody(s, 'p', P[8:], sc, 32, 72, motif=[MOTIF2, MOTIF], lo=66, hi=84, seed=12)
    out('road', s)

def bureau():
    P = prog('Dm Dm Bb A Dm Gm Bb A F C Dm Bb Gm Dm Eb A'); s = Score(104, 16, 4); sc = scale('D', MIN)
    s.inst('m', MARIMBA, 100, 44, 60); s.inst('pz', PIZZ, 95, 80, 60); s.inst('bs', BSN, 100, 70, 70); s.inst('gl', GLOCK, 60, 60, 80); s.inst('mt', MUTE, 75, 64, 80); s.inst('dr', None, 70, 64, 50); s.inst('cl', CLAR, 85, 56, 70)
    arps(s, 'm', P, [0, 2, 1, 2, 0, 2, 1, 3], vel=62, lo=55, dur=.3); bass(s, 'pz', P, ((0, .4, 12), (1.5, .4, 12), (2, .4, 19), (3, .4, 12)), 80)
    drums(s, 16, [(1, 37, 50), (3, 37, 50), (0.5, 42, 30), (2.5, 42, 30), (3.5, 76, 35)])
    rh = [[.5, .5, 1, .5, .5, 1], [1, 1, .5, .5, 1], [.5, .5, .5, .5, 2]]
    melody(s, 'bs', P[:8], sc, 0, 78, rhythms=rh, motif=M, lo=50, hi=64, seed=21, legato=.6); melody(s, 'cl', P[8:], sc, 32, 70, rhythms=rh, lo=64, hi=79, seed=22, legato=.6, rest=.2)
    arps(s, 'gl', P, [None, None, None, None, 4, None, None, None], vel=40, lo=72, dur=.5)
    out('bureau', s)

def farm():
    P = prog('DM7 Bm7 Em7 A7 DM7 F#m7 GM7 A7 GM7 F#m7 Em7 DM7 GM7 A7 DM7 A7'); s = Score(96, 16, 5); sc = scale('D', MAJ)
    s.inst('ep', EP, 100, 50, 70); s.inst('v', VIBES, 90, 76, 90); s.inst('b', BASS, 100, 64, 40); s.inst('fl', FLUTE, 80, 60, 90); s.inst('dr', None, 75, 64, 50); s.inst('st', SLOW, 70, 64, 100)
    stabs(s, 'ep', P, (0, 1.5, 3), 55, d=.9); bass(s, 'b', P, ((0, 1.4, 0), (1.5, .5, 7), (2, 1.4, 7), (3.5, .5, 0)), 80)
    drums(s, 16, [(0, 36, 50), (1.5, 36, 40), (2, 36, 45), (0, 37, 45), (1.5, 37, 45), (3, 37, 45)] + [(k * .5, 70, 35) for k in range(8)])
    melody(s, 'v', P[:8], sc, 0, 75, motif=M, lo=66, hi=84, seed=31); melody(s, 'fl', P[8:], sc, 32, 68, motif=[MOTIF2, MOTIF], lo=71, hi=86, seed=32, rest=.15); pads(s, 'st', P, 38)
    out('farm', s)

def library():
    P = prog('Dm Bb F C Dm Gm Bb A Dm C Bb A Gm Dm Bb A'); s = Score(66, 16, 6); sc = scale('D', MIN)
    s.inst('o', ORGAN, 70, 64, 120); s.inst('ch', CHOIR, 90, 60, 120); s.inst('h', HARP, 90, 40, 110); s.inst('cb', CB, 90, 76, 100); s.inst('e', ENG, 85, 70, 110); s.inst('st', SLOW, 85, 56, 120)
    pads(s, 'o', P, 45, 48); pads(s, 'ch', P, 55, 57); bass(s, 'cb', P, vel=75); arps(s, 'h', P, [0, 1, 2, 3, 4, 3, 2, 1], vel=50)
    melody(s, 'e', P[:8], sc, 0, 72, rhythms=[[2, 2], [3, 1], [2, 1, 1]], motif=M, lo=60, hi=74, seed=41); melody(s, 'st', P[8:], sc, 32, 75, rhythms=[[2, 2], [3, 1], [4]], motif=[MOTIF2, MOTIF], lo=69, hi=84, seed=42)
    out('library', s, wet=.3)

def waste():
    P = prog('D5 D5 Eb D5 Bb5 D5 C5 A5 D5 F5 Eb D5'); s = Score(60, 12, 7); sc = scale('D', [0, 1, 3, 5, 7, 8, 10])
    s.inst('w', WARM, 90, 64, 120); s.inst('vc', VC, 100, 70, 110); s.inst('cb', CB, 95, 64, 100); s.inst('b', 14, 60, 40, 127); s.inst('p', PIANO, 80, 80, 120); s.inst('sw', SWEEP, 60, 50, 120)
    for i, (r, c) in enumerate(P):
        s.n('cb', i * 4, 4, 38, 70); s.n('w', i * 4, 4, voice(c, 50), 55)
        if i % 3 == 0: s.n('b', i * 4 + 1, 3, 62 + (1 if i % 2 else 0), 45)
        if i % 2: s.n('p', i * 4 + 2.5, 2, [86, 87][i % 4 == 1], 40)
    pads(s, 'sw', P[4:], 40, 60, 16)
    melody(s, 'vc', P, sc, 0, 70, rhythms=[[3, 1], [4], [2, 2]], lo=50, hi=62, seed=51, rest=.35)
    out('waste', s, .1, .3)

def war():
    P = prog('Dm Dm Bb C Dm Dm Gm A Dm F C Dm Bb Gm A A'); s = Score(112, 16, 8); sc = scale('D', MIN)
    s.inst('lo', STR, 105, 76, 70); s.inst('hn', HORN, 110, 54, 90); s.inst('tb', TBN, 100, 80, 80); s.inst('tu', TUBA, 100, 64, 70); s.inst('ti', TIMP, 110, 60, 80); s.inst('dr', None, 95, 64, 60); s.inst('tp', TRPT, 90, 70, 90)
    arps(s, 'lo', P, [0, 0, 2, 0, 1, 0, 2, 0], vel=80, lo=45, dur=.3); bass(s, 'tu', P, ((0, 1, 0), (2, 1, 0)), 90)
    for i, (r, c) in enumerate(P):
        for t, v in ((0, 105), (2, 90), (3.5, 80)): s.n('ti', i * 4 + t, .4, r + 12 if r < 41 else r, v)
    drums(s, 16, [(0, 38, 80), (.75, 38, 50), (1, 38, 70), (2, 38, 80), (2.5, 38, 50), (2.75, 38, 55), (3, 38, 75), (3.5, 38, 60)])
    stabs(s, 'tb', P, (0, 1.5), 75, 48, d=.7)
    melody(s, 'hn', P, sc, 0, 92, rhythms=[[1.5, .5, 1, 1], [.75, .25, 1, 2], [2, 1, 1]], motif=M, lo=57, hi=70, seed=61)
    melody(s, 'tp', P[8:], sc, 32, 75, rhythms=[[4], [2, 2]], lo=69, hi=81, seed=62)
    out('war', s, .12, .15)

def city():
    P = prog('Bm9 GM7 Em9 F#7 Bm9 GM7 Em7 F#s D A/C# Bm G Em7 Bm GM7 F#7'.replace('A/C#', 'A')); s = Score(84, 16, 9); sc = scale('B', MIN)
    s.inst('w', WARM, 95, 64, 110); s.inst('ep', EP, 90, 46, 100); s.inst('b', 38, 80, 64, 40); s.inst('v', VIBES, 85, 80, 110); s.inst('dr', None, 70, 64, 70); s.inst('sx', 66, 70, 70, 110); s.inst('ar', 90, 55, 84, 100)
    pads(s, 'w', P, 55); arps(s, 'ar', P, [0, 2, 4, 2, 5, 2, 4, 2], vel=45, lo=59, dur=.3); bass(s, 'b', P, ((0, 1.5, 0), (1.5, .5, 0), (2.5, 1, 0)), 75)
    stabs(s, 'ep', P, (0, 2.5), 50, d=1.2); drums(s, 16, [(0, 36, 60), (2.5, 36, 50), (2, 39, 40)] + [(k + .5, 42, 30) for k in range(4)])
    melody(s, 'v', P[:8], sc, 0, 70, motif=M, lo=66, hi=83, seed=71, rest=.2); melody(s, 'sx', P[8:], sc, 32, 65, rhythms=[[2, 1, 1], [1.5, .5, 2], [3, 1]], lo=59, hi=74, seed=72, rest=.25)
    out('city', s)

def tension():
    P = prog('Dm Dm Eb Dm Dm Bbm Gm A Dm Dm Eb Eb Gm Gm A A'); s = Score(80, 16, 10)
    s.inst('tr', TREM, 85, 50, 100); s.inst('cb', CB, 100, 70, 80); s.inst('vc', VC, 95, 76, 80); s.inst('p', PIANO, 90, 56, 110); s.inst('ti', TIMP, 90, 64, 90); s.inst('hn', HORN, 80, 60, 110)
    pads(s, 'tr', P, 50, 62); bass(s, 'cb', P, vel=80); arps(s, 'vc', P, [0, 0, 0, 1, 0, 0, 0, 2], vel=60, lo=43, dur=.3)
    for i, (r, c) in enumerate(P):
        if i % 2 == 0: s.n('p', i * 4, 3, [r, r + 12], 70); s.n('ti', i * 4, 1, 38, 70); s.n('ti', i * 4 + .5, 1, 38, 50)
        if i % 4 == 3: s.n('p', i * 4 + 2, 2, [85, 86], 45)
        if i >= 8 and i % 2 == 0: s.n('hn', i * 4, 6, voice(c, 53)[0], 65)
    out('tension', s)

def mystery():
    P = prog('Bm Bm6 G F#7 Bm Em C#d F#7 Em Bm G F#7 Bm Em G F#7'); s = Score(84, 16, 11); sc = scale('B', [0, 2, 3, 5, 7, 8, 11])
    s.inst('pz', PIZZ, 100, 50, 80); s.inst('cl', CLAR, 90, 72, 90); s.inst('ce', CELESTA, 85, 40, 100); s.inst('b', BASS, 95, 64, 60); s.inst('st', SLOW, 75, 64, 110); s.inst('bs', BSN, 90, 80, 80)
    bass(s, 'b', P, ((0, .8, 0), (1, .8, 7), (2, .8, 12), (3, .8, 7)), 75); arps(s, 'pz', P, [None, 1, None, 2, None, 1, 3, None], vel=65, dur=.3); pads(s, 'st', P, 40)
    arps(s, 'ce', P, [4, None, 5, None, None, None, 6, None], vel=50, lo=66)
    melody(s, 'cl', P[:8], sc, 0, 70, rhythms=[[1, .5, .5, 2], [.5, .5, 3], [1.5, .5, 2]], motif=M, lo=59, hi=74, seed=81, rest=.2); melody(s, 'bs', P[8:], sc, 32, 75, motif=[MOTIF2, MOTIF], lo=50, hi=64, seed=82, legato=.7)
    out('mystery', s)

def sorrow():
    P = prog('Bm G D A Bm Em G F# Em Bm G D Em Bm F# Bm'); s = Score(64, 16, 12); sc = scale('B', MIN)
    s.inst('p', PIANO, 100, 58, 100); s.inst('vc', VC, 100, 74, 100); s.inst('st', SLOW, 85, 50, 110); s.inst('vn', VIOLIN, 80, 44, 110)
    arps(s, 'p', P, [0, 2, 3, 4], step=1, vel=50, lo=47, dur=2); pads(s, 'st', P[4:], 45, 55, 16)
    melody(s, 'p', P[:4], sc, 0, 62, rhythms=[[2, 2], [3, 1]], motif=M, lo=66, hi=81, seed=91)
    melody(s, 'vc', P[4:12], sc, 16, 78, rhythms=[[2, 1, 1], [3, 1], [2, 2]], motif=M, lo=54, hi=67, seed=92)
    melody(s, 'vn', P[12:], sc, 48, 65, rhythms=[[2, 2], [4]], motif=[MOTIF2], lo=71, hi=86, seed=93)
    out('sorrow', s, .1, .25)

def action():
    P = prog('Bm Bm G A Bm Bm Em F# G A Bm Bm G Em F# F#'); s = Score(132, 16, 13); sc = scale('B', MIN)
    s.inst('lo', STR, 105, 76, 60); s.inst('hi', STR, 90, 44, 70); s.inst('br', BRASS, 95, 64, 80); s.inst('hn', HORN, 110, 56, 90); s.inst('cb', CB, 105, 70, 60); s.inst('ti', TIMP, 110, 60, 70); s.inst('dr', None, 95, 64, 50); s.inst('pz', PIZZ, 90, 40, 60)
    arps(s, 'lo', P, [0, 0, 2, 0, 1, 0, 2, 1], vel=85, lo=45, dur=.3, acc=15); arps(s, 'hi', P, [0, 1, 2, 3, 2, 1, 2, 3], step=.25, vel=55, lo=64, dur=.2)
    bass(s, 'cb', P, ((0, .6, 0), (1.5, .6, 0), (3, .6, 0)), 95); stabs(s, 'br', P, (0, 1.5, 3), 70, 55)
    for i, (r, c) in enumerate(P):
        for t in (0, 1.5, 2.5, 3): s.n('ti', i * 4 + t, .4, r + 12 if r < 41 else r, 100)
    drums(s, 16, [(0, 36, 100), (1.5, 36, 80), (2.5, 36, 85), (1, 38, 70), (3, 38, 80), (3.5, 45, 70), (3.75, 43, 70)] + [(k * .5, 42, 45) for k in range(8)])
    melody(s, 'hn', P, sc, 0, 95, rhythms=[[1.5, 1.5, 1], [3, 1], [1, 1, 2]], motif=M, lo=59, hi=72, seed=101)
    out('action', s, .12, .12)

def god():
    P = prog('D5 Bb5 Gm D5 F5 C5 Eb D5 Dm Bb Gm A Dm F Eb A'); s = Score(60, 16, 14); sc = scale('D', MIN)
    s.inst('ch', CHOIR, 100, 64, 127); s.inst('oo', OOH, 85, 50, 127); s.inst('o', ORGAN, 70, 70, 120); s.inst('cb', CB, 100, 64, 110); s.inst('b', 14, 70, 40, 127); s.inst('h', HALO, 80, 80, 127); s.inst('g', GLASS, 60, 50, 127)
    pads(s, 'ch', P, 62, 50); pads(s, 'o', P, 42, 43); pads(s, 'h', P, 50, 62); bass(s, 'cb', P, vel=80)
    for i, (r, c) in enumerate(P):
        if i % 4 == 0: s.n('b', i * 4, 4, 62, 60)
        s.n('g', i * 4 + 2, 2, voice(c, 74)[i % 3], 45)
    melody(s, 'oo', P, sc, 0, 70, rhythms=[[4], [2, 2], [3, 1]], motif=M, lo=62, hi=76, seed=111, rest=.2)
    out('god', s, .11, .35)

def hope():
    P = prog('D A Bm F#m G D Em A G A F#m Bm G D Em A'); s = Score(84, 16, 15); sc = scale('D', MAJ)
    s.inst('p', PIANO, 95, 56, 90); s.inst('st', STR, 90, 50, 100); s.inst('fl', FLUTE, 90, 70, 100); s.inst('hn', HORN, 95, 64, 100); s.inst('cb', CB, 90, 76, 80); s.inst('gl', GLOCK, 60, 80, 100); s.inst('h', HARP, 85, 40, 100)
    arps(s, 'p', P, [0, 2, 3, 4, 5, 4, 3, 2], vel=52, lo=50); pads(s, 'st', P, 55); bass(s, 'cb', P, vel=75)
    arps(s, 'gl', P, [None, None, 3, None, None, None, 4, None], vel=40, lo=72)
    melody(s, 'fl', P[:8], sc, 0, 75, motif=M, lo=71, hi=86, seed=121); melody(s, 'hn', P[8:], sc, 32, 85, motif=M, lo=59, hi=72, seed=122)
    melody(s, 'st', P[8:], sc, 32, 70, rhythms=[[4], [2, 2]], lo=74, hi=86, seed=123)
    out('hope', s, .12)

def done():
    s = Score(90, 2, 16); s.inst('h', HARP, 100, 50, 100); s.inst('st', SLOW, 90, 64, 100); s.inst('hn', HORN, 90, 70, 100); s.inst('c', CELESTA, 90, 60, 100)
    for k, p in enumerate([62, 66, 69, 74, 78, 81]): s.n('h', k * .25, 3, p, 75)
    s.n('st', 0, 2, [55, 59, 62, 67], 70); s.n('st', 2, 5, [50, 57, 62, 66, 69], 75)
    s.mel('hn', 0, [(62, 1), (66, .5), (69, .5), (74, 4)], 80); s.mel('c', 2, [(81, .5), (86, .5), (90, 2)], 60)
    a = hall(s.render('done', 1, 3), 2.5, .25)[:SR * 7]; a = hp(a, 45); a = a / np.abs(a).max() * .6; a[-SR:] *= np.linspace(1, 0, SR)[:, None]
    sf.write(f'{WORK}/done_m.wav', a, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/done_m.wav', '-c:a', 'libmp3lame', '-b:a', '64k', f'{OUT}/done.mp3'], check=True)

def trailer():
    """Thirty seconds for the trailer, 120 bpm: a polite opening that opens into the full orchestra."""
    P = prog('D Bm G A D Bm G A Bm G D A G A D'); s = Score(120, 15, 17); sc = scale('D', MAJ)
    for n, pr, v, pan in (('pz', PIZZ, 100, 50), ('cl', CLAR, 100, 70), ('bs', BSN, 100, 80), ('lo', STR, 110, 76), ('hi', STR, 105, 44), ('hn', HORN, 120, 56), ('tp', TRPT, 100, 72), ('tb', TBN, 105, 80), ('cb', CB, 110, 70), ('ti', TIMP, 120, 60), ('ch', CHOIR, 100, 64), ('dr', None, 105, 64), ('h', HARP, 95, 40), ('br', BRASS, 100, 64)):
        s.inst(n, pr, v, pan, 90)
    bass(s, 'bs', P[:4], ((0, .8, 12), (2, .8, 19)), 80); stabs(s, 'pz', P[:4], (1, 3), 75); s.n('cb', 8, 8, 43, 70)
    melody(s, 'cl', P[:4], sc, 0, 85, motif=M, lo=66, hi=81, seed=3, legato=.8)
    for k in range(8): s.n('ti', 14 + k * .25, .25, 45, 50 + k * 8)
    Q2 = P[4:14]
    arps(s, 'lo', Q2, [0, 0, 2, 0, 1, 0, 2, 1], vel=95, lo=45, start=16, dur=.3); bass(s, 'cb', Q2, ((0, 1.5, 0), (1.5, 1.5, 0), (3, 1, 0)), 105, 16)
    pads(s, 'hi', Q2, 80, 67, 16); stabs(s, 'tb', P[8:14], (0, 1.5, 3), 95, 50, 32, .6); pads(s, 'ch', P[8:14], 95, 60, 32)
    for i, (r, c) in enumerate(Q2):
        for t in (0, 1.5, 2.5, 3): s.n('ti', 16 + i * 4 + t, .4, r + 12 if r < 41 else r, 110)
    drums(s, 10, [(0, 36, 110), (1.5, 36, 90), (2.5, 36, 95), (1, 38, 80), (3, 38, 90), (3.5, 45, 85), (3.75, 43, 85)], 16)
    for b in (16, 32, 48): s.n('dr', b, 2, 49, 105)
    melody(s, 'hn', Q2, sc, 16, 110, motif=M, lo=62, hi=74, seed=5); melody(s, 'tp', P[8:14], sc, 32, 100, motif=M, lo=62, hi=74, seed=5, tr=12)
    for k in range(8): s.n('dr', 54 + k * .25, .2, 38, 60 + k * 7)
    fin = [50, 57, 62, 66, 69, 74, 78]
    s.n('hi', 56, 4, fin[2:], 115); s.n('ch', 56, 4, fin[2:6], 115); s.n('br', 56, 4, fin[1:5], 115); s.n('cb', 56, 4, 38, 120); s.n('dr', 56, 4, 49, 120); s.n('dr', 56, 2, 36, 127)
    for k in range(12): s.n('ti', 56 + k * .25, .25, 50, 120 - k * 6)
    a = hall(s.render('trailer', 1, 4), 2.4, .2)[:SR * 32]
    sf.write(f'{WORK}/trailer_m.wav', master(a, .16), SR)

CUES = 'title manor road bureau farm library waste war city tension mystery sorrow action god hope'.split()
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[5:] or CUES + ['done']: globals()[n]()
    if LOOPS and INDEX != '-':
        open(INDEX, 'w').write('// Generated by tests/service-model/audio/music.py: loop lengths in seconds.\nexport const LOOPS = ' + json.dumps(LOOPS) + ';\n')
