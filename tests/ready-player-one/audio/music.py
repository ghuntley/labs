# Original score for Ready Player One: eighties synths over an orchestra, rendered with FluidSynth.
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

PIANO, EP, CELESTA, GLOCK, ORGAN, NYLON, BASS, SBASS, PAD, POLY, SAW, SQ, SBRASS, CLAR, ENG, VIOLIN, MARIMBA, WARM, HALO, SWEEP, GTR, PIZZB = 0, 4, 8, 9, 19, 24, 33, 38, 89, 90, 81, 80, 62, 71, 69, 40, 12, 89, 94, 95, 29, 32
def up(c, k=12): return [x + k for x in c]
MINOR, MAJOR, DORIAN, PHRYG = [0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10]

class Key:
    def __init__(s, root, scale): s.r, s.sc = root, scale
    def __call__(s, d): return s.r + 12 * (d // 7) + s.sc[d % 7]
    def ch(s, d, n=3): return [s(d + 2 * i) for i in range(n)]
    def low(s, d):
        p = s(d)
        while p > 45: p -= 12
        while p < 34: p += 12
        return p
    def mel(s, m, tr=0): return [(None if d is None else s(d) + tr, l) for d, l in m]

# The hunt motif, in scale degrees: a leap up, a hopeful climb, a fall home. Eight bars.
HUNT = [(0, 1), (4, 1.5), (5, .5), (4, 1), (2, 2), (3, 1), (4, 1), (5, 1.5), (7, .5), (6, 1), (5, 1), (4, 3), (None, 1),
        (0, 1), (4, 1.5), (5, .5), (7, 1), (9, 2), (8, 1), (7, 1), (5, 1), (6, 1), (7, 1), (4, 1), (7, 3), (None, 1)]
HUNT_CH = [0, 2, 5, 4, 0, 2, 3, 0]
WISH = [(4, 2), (2, 1), (4, 1), (5, 3), (4, 1), (3, 2), (1, 1), (3, 1), (4, 4), (4, 2), (7, 1.5), (6, .5), (5, 3), (2, 1), (3, 1.5), (2, .5), (1, 1), (-1, 1), (0, 4)]
WISH_CH = [0, 5, 3, 4, 0, 5, 4, 0]
MENACE = [(0, 1.5), (1, .5), (0, 2), (None, 1), (0, .5), (0, .5), (4, 2), (3, 1.5), (1, .5), (0, 2), (-1, 3), (None, 1)]

def kit(s, *names):
    K = {'str': (STR, 100, 44, 90), 'slow': (SLOW, 100, 64, 100), 'lo': (STR, 105, 80, 80), 'hi': (STR, 92, 36, 100), 'trem': (TREM, 90, 70, 100), 'cb': (CB, 105, 76, 70), 'vc': (VC, 105, 80, 90),
         'horn': (HORN, 115, 52, 100), 'tpt': (TRPT, 98, 74, 90), 'tbn': (TBN, 108, 84, 90), 'br': (BRASS, 100, 64, 90), 'timp': (TIMP, 115, 60, 90), 'ch': (CHOIR, 95, 64, 110), 'ooh': (OOH, 95, 70, 110),
         'harp': (HARP, 100, 30, 100), 'fl': (FLUTE, 95, 50, 100), 'ob': (OBOE, 90, 80, 100), 'clar': (CLAR, 95, 44, 100), 'eng': (ENG, 95, 70, 100), 'vn': (VIOLIN, 100, 50, 100), 'pizz': (PIZZ, 105, 50, 80),
         'pno': (PIANO, 100, 60, 90), 'ep': (EP, 100, 50, 80), 'cel': (CELESTA, 100, 80, 110), 'glock': (GLOCK, 80, 90, 100), 'org': (ORGAN, 80, 64, 110), 'gtr': (NYLON, 105, 40, 80), 'bass': (BASS, 105, 64, 30),
         'sb': (SBASS, 100, 64, 30), 'pad': (PAD, 90, 64, 100), 'poly': (POLY, 85, 40, 90), 'saw': (SAW, 78, 70, 90), 'sq': (SQ, 72, 50, 80), 'sbr': (SBRASS, 95, 64, 90), 'halo': (HALO, 95, 64, 110),
         'sweep': (SWEEP, 85, 64, 110), 'mar': (MARIMBA, 100, 90, 70), 'shaku': (SHAKU, 100, 60, 110), 'taiko': (TAIKO, 110, 64, 80), 'pb': (PIZZB, 105, 64, 40), 'dr': (None, 100, 64, 50)}
    for n in names: s.inst(n, *K[n])
    return s
def arp(s, inst, b, c, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=.5, vel=64, tr=12, dur=1):
    t = [x + tr for x in c] + [x + tr + 12 for x in c] + [c[0] + tr + 24]
    for k in range(int(4 / step)): s.n(inst, b + k * step, dur, t[pat[k % len(pat)]], vel + (8 if k % 4 == 0 else 0))
def drums(s, b, style, v=1):
    def d(t, p, vel): s.n('dr', b + t, .2, p, vel * v)
    if style == 'synth':
        for t in (0, 2, 2.5): d(t, 36, 100)
        for t in (1, 3): d(t, 38, 95); d(t, 39, 60)
        for k in range(8): d(k * .5, 42, 60 if k % 2 else 75)
    elif style == 'four':
        for t in range(4): d(t, 36, 110)
        for t in (1, 3): d(t, 39, 100)
        for t in range(4): d(t + .5, 46, 70)
        for k in range(16): d(k * .25, 42, 45)
    elif style == 'soft':
        d(0, 36, 80); d(2.5, 36, 65); d(1, 37, 70); d(3, 37, 70)
        for k in range(8): d(k * .5, 42, 40)
    elif style == 'drive':
        for t in (0, .75, 1.5, 2, 2.75): d(t, 36, 105)
        for t in (1, 3): d(t, 38, 110)
        for k in range(8): d(k * .5, 42, 70)
def done(name, s, extra=None, g=.35, wet=.2):
    a = s.render(name)
    if extra is not None: a = add(a, extra.buf, g)
    return loop_out(name, s, hall(a, 2.2, wet))

def theme():
    K = Key(50, MINOR); s = kit(Score(96, 16, 1), 'str', 'slow', 'lo', 'cb', 'horn', 'tpt', 'tbn', 'timp', 'ch', 'harp', 'sb', 'poly', 'saw', 'hi', 'dr')
    for i in range(16):
        d = (WISH_CH if i < 8 else HUNT_CH)[i % 8]; c = K.ch(d); b = i * 4; big = i >= 8
        s.n('slow' if not big else 'str', b, 4, up(c), 70 if not big else 90); s.n('cb', b, 4, K.low(d), 85)
        arp(s, 'poly' if big else 'harp', b, c, (0, 2, 3, 4, 3, 2, 3, 4), .25 if big else .5, 55 if big else 62, 12, .3 if big else 1)
        if big:
            for k in range(8): s.n('sb', b + k * .5, .4, K.low(d), 90 if k % 2 == 0 else 72)
            s.n('ch', b, 4, up(c), 85); s.n('tbn', b, 3.5, c[:2], 85); drums(s, b, 'synth', .85); s.n('timp', b, 1, K.low(d) + 12, 100)
    s.mel('horn', 0, K.mel(WISH, 12), 95)
    s.mel('saw', 32, K.mel(HUNT, 12), 95); s.mel('tpt', 32, K.mel(HUNT, 12), 85); s.mel('horn', 32, K.mel(HUNT), 105); s.mel('hi', 32, K.mel(HUNT, 24), 80)
    s.n('dr', 32, 2, 49, 90)
    for k in range(12): s.n('timp', 29 + k * .25, .25, 45, 50 + k * 5)
    return done('theme', s)

def calm(name, K, prog, mel, mel2, lead, lead2, pad, ar, bpm, extra=None, seed=2, tr=12, tr2=12, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=.5, bass='cb', kitx=()):
    s = kit(Score(bpm, 16, seed), *dict.fromkeys([lead, lead2, pad, ar, bass, *kitx]))
    for i in range(16):
        d = prog[i % 8]; c = K.ch(d); b = i * 4
        s.n(pad, b, 4, up(c), 62 if i < 8 else 72); s.n(bass, b, 3.8, K.low(d), 78)
        arp(s, ar, b, c, pat, step, 58)
        if extra: extra(s, K, i, b, c, d)
    s.mel(lead, 0, K.mel(mel, tr), 88); s.mel(lead2, 32, K.mel(mel2, tr2), 88)
    return done(name, s, wet=.25)

def stacks(): return calm('stacks', Key(45, MINOR), WISH_CH, WISH, HUNT, 'eng', 'gtr', 'slow', 'pno', 72, tr=24, tr2=24, pat=(0, 2, 3, 2, 4, 2, 3, 2))
def home(): return calm('home', Key(53, MAJOR), [0, 5, 3, 4, 0, 2, 3, 4], HUNT, WISH, 'ep', 'clar', 'pad', 'mar', 92, extra=lambda s, K, i, b, c, d: drums(s, b, 'soft', .7) if i >= 4 else None, kitx=('dr',), bass='bass', pat=(0, 2, 4, 2, 3, 2, 4, 5))
def ludus(): return calm('ludus', Key(50, MAJOR), HUNT_CH, HUNT, WISH, 'fl', 'horn', 'str', 'harp', 84, tr=24, tr2=12, extra=lambda s, K, i, b, c, d: s.n('ooh', b, 4, up(c), 55) if i >= 8 else None, kitx=('ooh',))
def wonder(): return calm('wonder', Key(51, MAJOR), [0, 4, 5, 2, 3, 0, 3, 4], HUNT, WISH, 'cel', 'vn', 'halo', 'harp', 80, tr=24, tr2=12, extra=lambda s, K, i, b, c, d: s.n('ch', b, 4, up(c), 55), kitx=('ch',), pat=(0, 2, 4, 5, 6, 5, 4, 2))
def sorrow(): return calm('sorrow', Key(48, MINOR), WISH_CH, WISH, WISH, 'vc', 'vn', 'slow', 'pno', 64, tr=12, tr2=24, pat=(0, 2, 4, 2), step=1)
def ending(): return calm('ending', Key(50, MAJOR), HUNT_CH, HUNT, HUNT, 'pno', 'horn', 'str', 'harp', 76, tr=24, tr2=12, extra=lambda s, K, i, b, c, d: (s.n('ch', b, 4, up(c), 70), s.n('timp', b, 1, K.low(d) + 12, 70)) if i >= 8 else None, kitx=('ch', 'timp'))
def east(): return calm('east', Key(50, [0, 2, 3, 7, 7, 9, 10]), [0, 0, 5, 4, 0, 2, 5, 0], HUNT, WISH, 'shaku', 'vc', 'slow', 'harp', 76, tr=24, extra=lambda s, K, i, b, c, d: (s.n('taiko', b, 1, 45, 80), s.n('taiko', b + 2.5, 1, 50, 60)), kitx=('taiko',), pat=(0, 2, 3, 5, 3, 2, 1, 2))
def stealth():
    def ex(s, K, i, b, c, d):
        for k, t in enumerate((0, 1, 1.5, 2.5, 3)): s.n('pb', b + t, .4, K.low(d) + (0, 7, 12, 10, 7)[k], 90)
        drums(s, b, 'soft', .8)
    return calm('stealth', Key(50, DORIAN), [0, 0, 3, 3, 0, 0, 5, 4], HUNT, MENACE + MENACE, 'pizz', 'clar', 'pad', 'pizz', 104, extra=ex, kitx=('pb', 'dr'), pat=(0, 2, 1, 3), step=1)

def dread(name, K, prog, bpm, lead, extra, seed=5, kitx=()):
    s = kit(Score(bpm, 16, seed), *dict.fromkeys(['trem', 'cb', 'lo', 'ch', 'timp', lead, *kitx]))
    for i in range(16):
        d = prog[i % 8]; c = K.ch(d); b = i * 4
        s.n('trem', b, 4, up(c)[:2] + [c[2]], 55); s.n('cb', b, 4, K.low(d), 90)
        if i % 2 == 0: s.n('timp', b, 1, K.low(d) + 12, 80); s.n('timp', b + 1.5, 1, K.low(d) + 12, 60)
        if i >= 8: s.n('ch', b, 4, c, 60)
        extra(s, K, i, b, c, d)
    for k in (1, 2, 3): s.mel(lead, k * 16, K.mel(MENACE, 12 if k != 2 else 0), 80 + k * 5)
    return done(name, s, wet=.3)
def tomb(): return dread('tomb', Key(49, PHRYG), [0, 0, 1, 0, 5, 5, 1, 0], 70, 'tbn', lambda s, K, i, b, c, d: (s.n('org', b, 4, c, 50), s.n('cel', b + 2, 1, c[1] + 24, 50), s.n('cel', b + 3, 1, c[0] + 25, 45)), kitx=('org', 'cel'))
def menace(): return dread('menace', Key(48, MINOR), [0, 0, 5, 5, 3, 3, 4, 4], 96, 'horn', lambda s, K, i, b, c, d: [s.n('sb', b + k * .5, .35, K.low(d), 95 if k % 3 == 0 else 70) for k in range(8)] + [s.n('sbr', b + t, .4, up(c), 80) for t in ((0, 1.5) if i % 2 else (2.5,))], kitx=('sb', 'sbr'))
def city():
    def ex(s, K, i, b, c, d):
        for k in range(8): s.n('sb', b + k * .5, .4, K.low(d) + (12 if k % 2 else 0), 80)
        arp(s, 'poly', b, c, (0, 1, 2, 4), .25, 45, 12, .2)
        if i >= 4: drums(s, b, 'synth', .7)
    return calm('city', Key(45, MINOR), [0, 5, 2, 6, 0, 5, 3, 4], WISH, HUNT, 'sbr', 'saw', 'pad', 'ep', 100, extra=ex, kitx=('sb', 'poly', 'dr'), tr=24, tr2=24, bass='sb', pat=(0, 2, 3, 4), step=1)
def club():
    K = Key(45, MINOR); s = kit(Score(124, 16, 7), 'sb', 'poly', 'saw', 'sq', 'pad', 'sbr', 'dr')
    for i in range(16):
        d = [0, 0, 5, 5, 3, 3, 6, 4][i % 8]; c = K.ch(d); b = i * 4
        drums(s, b, 'four', .9)
        for t in range(4): s.n('sb', b + t + .5, .4, K.low(d) + 12, 100)
        arp(s, 'poly', b, c, (0, 2, 4, 3, 1, 3, 5, 4), .25, 62, 12, .2); s.n('pad', b, 4, up(c), 70)
        if i % 2: [s.n('sbr', b + t, .3, up(c), 85) for t in (0, .75, 1.5)]
    s.mel('saw', 32, K.mel(HUNT, 24), 90); s.mel('sq', 0, K.mel(WISH, 24), 70)
    return done('club', s, wet=.12)

def fight(name, K, prog, bpm, boss=False):
    s = kit(Score(bpm, 16, 11), 'str', 'lo', 'hi', 'trem', 'cb', 'horn', 'tpt', 'tbn', 'br', 'timp', 'ch', 'sb', 'saw', 'poly', 'dr'); P = Perc(s)
    for i in range(16):
        d = prog[i % 8]; c = K.ch(d); b = i * 4
        for k in range(8):
            s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 78); s.n('sb', b + k * .5, .4, K.low(d), 85)
        arp(s, 'poly', b, c, (0, 1, 2, 3), .25, 50, 12, .2)
        for k, v in ((0, 112), (1.5, 90), (2.5, 92), (3, 100)): s.n('timp', b + k, .4, K.low(d) + 12, v)
        drums(s, b, 'drive', .8)
        P.hit('lo', b, .9); P.hit('mid', b + 1.5, .5, -.3); P.hit('mid', b + 3, .6, .3)
        if i % 4 == 0: s.n('dr', b, 2, 49, 85)
        for t in (0, 1.5, 3): s.n('tbn', b + t, .6, c[:2], 95)
        if boss or i >= 8: s.n('ch', b, 4, up(c), 95 if boss else 75)
    m1 = MENACE + MENACE if boss else HUNT
    s.mel('horn', 0, K.mel(m1, 12), 110); s.mel('tbn' if boss else 'hi', 0, K.mel(m1, 0 if boss else 24), 100)
    s.mel('tpt', 32, K.mel(HUNT, 12), 105); s.mel('saw', 32, K.mel(HUNT, 12), 90); s.mel('horn', 32, K.mel(HUNT), 110); s.mel('hi', 32, K.mel(HUNT, 24), 100)
    return done(name, s, P, .3, .15)
def battle(): return fight('battle', Key(50, MINOR), HUNT_CH, 138)
def boss(): return fight('boss', Key(48, MINOR), [0, 0, 5, 5, 3, 3, 4, 4], 150, True)

def trailer():
    """Thirty seconds at 120 bpm: hush, build, drop, and a final hit at 26 s."""
    K = Key(50, MINOR); s = kit(Score(120, 15, 9), 'str', 'lo', 'hi', 'trem', 'cb', 'horn', 'tpt', 'tbn', 'br', 'timp', 'ch', 'sb', 'saw', 'poly', 'dr'); P = Perc(s, 1)
    prog = [0, 5, 0, 2, 5, 4, 0, 2, 3, 5, 3, 4, 6]
    for i, d in enumerate(prog):
        c = K.ch(d); b = i * 4
        s.n('cb', b, 4, K.low(d), 105); s.n('trem', b, 4, up(c), 70 + i * 3)
        arp(s, 'poly', b, c, (0, 2, 3, 4), .25, 55 + i * 2, 12, .2)
        if i >= 2:
            for k in range(8): s.n('lo', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 82); s.n('sb', b + k * .5, .4, K.low(d), 95)
            drums(s, b, 'drive', .9); P.hit('lo', b, 1); P.hit('mid', b + 1.5, .6, -.3); P.hit('mid', b + 3, .7, .3)
            for t in (0, 1.5, 3): s.n('tbn', b + t, .6, c, 102)
            s.n('timp', b, .5, K.low(d) + 12, 115)
        if i >= 6: s.n('ch', b, 4, up(c), 105)
        if i in (2, 6, 10): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('horn', 0, K.mel(HUNT[:7]), 100)
    for k in range(8): s.n('timp', 6 + k * .25, .25, 45, 60 + k * 8)
    s.mel('tpt', 8, K.mel(HUNT, 12), 110); s.mel('horn', 8, K.mel(HUNT), 112); s.mel('saw', 8, K.mel(HUNT, 12), 95)
    fin = K.mel([(7, 1.5), (8, .5), (9, 2), (8, 1), (9, 1), (10, 2), (9, 1), (10, 1), (11, 1), (11, 1), (14, 7)], 12)
    s.mel('tpt', 40, fin, 116); s.mel('horn', 40, fin, 116, -12); s.mel('saw', 40, fin, 100)
    c = [50, 54, 57]
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('br', 52, 7, up(c), 118); s.n('tbn', 52, 7, c, 118); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 127); P.hit('lo', 52, 1.5)
    for k in range(20): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 4)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

ALL = ['theme', 'stacks', 'home', 'ludus', 'wonder', 'sorrow', 'ending', 'east', 'stealth', 'tomb', 'menace', 'city', 'club', 'battle', 'boss']
if __name__ == '__main__':
    import json
    L = {n: globals()[n]() for n in (sys.argv[4:] or ALL)}
    print(json.dumps(L))
