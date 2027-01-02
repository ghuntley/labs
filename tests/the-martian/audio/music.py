"""Original score for The Martian, rendered with FluidSynth and the FluidR3 GM soundfont.
python3 music.py <soundfont.sf2> <work> <outdir> [names...]"""
import sys, os, subprocess, random
import numpy as np, soundfile as sf, mido
from scipy.signal import butter, sosfilt

SF2, WORK, OUT = sys.argv[1:4]; os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
SR, TPB = 44100, 480
PIANO, CELESTA, MARIMBA, STR, SLOW, TREM, PIZZ, CELLO, BASS, CHOIR, OOH, HORN, TBN, BRASS, TIMP, HARP, FLUTE, CLAR, WARM, GLASS = 0, 8, 12, 48, 49, 44, 45, 42, 43, 52, 53, 60, 57, 61, 47, 46, 73, 71, 89, 92


class Score:
    def __init__(s, bpm, bars, seed=1): s.bpm, s.bars, s.ev, s.ch, s.R = bpm, bars, [], {}, random.Random(seed)
    def inst(s, name, prog, vol=100, pan=64, rev=80):
        c = len(s.ch); c += c >= 9; s.ch[name] = (c, prog, vol, pan, rev); return name
    def n(s, name, beat, dur, pitch, vel=80):
        for p in (pitch if isinstance(pitch, (list, tuple)) else [pitch]):
            b = max(0, beat + s.R.uniform(-.01, .01)); s.ev.append((b, dur, s.ch[name][0], int(p), int(max(1, min(127, vel + s.R.randint(-5, 5))))))
    def mel(s, name, beat, notes, vel=80, tr=0):
        for p, d in notes:
            if p: s.n(name, beat, d * .96, p + tr, vel)
            beat += d
    @property
    def sec(s): return s.bars * 4 * 60 / s.bpm
    def render(s, name, loops=2):
        mid = mido.MidiFile(ticks_per_beat=TPB); tr = mido.MidiTrack(); mid.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(s.bpm)))
        for c, prog, vol, pan, rev in s.ch.values():
            tr.append(mido.Message('program_change', channel=c, program=prog))
            for cc, v in ((7, vol), (10, pan), (91, rev)): tr.append(mido.Message('control_change', channel=c, control=cc, value=v))
        L = s.bars * 4; msgs = []
        for l in range(loops):
            for b, d, c, p, v in s.ev:
                t0 = int((b + l * L) * TPB); msgs += [(t0, 1, mido.Message('note_on', channel=c, note=p, velocity=v)), (max(t0 + 1, int((b + l * L + d) * TPB)), 0, mido.Message('note_off', channel=c, note=p))]
        msgs.sort(key=lambda m: m[:2]); now = 0
        for t, _, m in msgs: m.time = t - now; now = t; tr.append(m)
        tr.append(mido.MetaMessage('end_of_track', time=TPB * 8))
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'; mid.save(mp)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.6', '-r', str(SR), '-o', 'synth.reverb.room-size=0.9', '-o', 'synth.reverb.level=0.8', '-o', 'synth.polyphony=512', '-F', wp, SF2, mp], check=True)
        return sf.read(wp)[0]


def filt(x, f, kind): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), x, axis=0)


def drum(f0, dec, seed=0):
    r = np.random.default_rng(seed); n = int(SR * dec * 3); t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(f0 * (1 + .8 * np.exp(-t * 30))) / SR
    return np.tanh(1.5 * (np.sin(ph) * np.exp(-t / dec * 2.5) + filt(r.standard_normal(n), 900, 'low') * np.exp(-t * 18) * 1.2))


def perc(s, hits, loops=2):
    kit = {'lo': drum(50, .8), 'mid': drum(85, .4, 1), 'hi': drum(150, .2, 2)}
    r = np.random.default_rng(4); t = np.arange(int(SR * .08)) / SR; kit['tick'] = filt(r.standard_normal(len(t)), 5000, 'high') * np.exp(-t * 60)
    out = np.zeros((int(SR * (s.sec * loops + 6)), 2))
    for l in range(loops):
        for k, b, g in hits:
            i = int((b + l * s.bars * 4) * 60 / s.bpm * SR); x = kit[k][:len(out) - i]; out[i:i + len(x)] += (x * g)[:, None]
    return out


def mix(a, b, g=1.):
    o = np.zeros((max(len(a), len(b)), 2)); o[:len(a)] += a; o[:len(b)] += b * g; return o


def master(x, lvl=.13):
    x = filt(x, 35, 'high'); x = x + .5 * filt(x, 3000, 'high')
    return np.tanh(x / (np.sqrt((x ** 2).mean()) + 1e-9) * lvl * 1.2) / 1.2 * 1.3


def loop(name, s, x):
    n = int(round(s.sec * SR)); seg = x[n:2 * n]; seg = master(np.concatenate([seg, seg, seg]))[n:2 * n]
    sf.write(f'{WORK}/{name}_m.wav', seg, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', '72k', f'{OUT}/{name}.mp3'], check=True)
    print(name, round(s.sec, 1), flush=True)


mn = lambda r: [r, r + 3, r + 7]; mj = lambda r: [r, r + 4, r + 7]; sus = lambda r: [r, r + 2, r + 7]
C, D, E, F, G, A, Bb = 48, 50, 52, 53, 55, 57, 58
# D minor: i VI III VII
PROG = [(D, mn), (Bb - 12, mj), (F, mj), (C, mj), (D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj)]
# The survival theme: a hopeful climb that falls back and climbs again.
THEME = [(62, 1.5), (69, .5), (69, 2), (70, 1.5), (69, .5), (65, 2), (65, 1), (69, 1), (72, 2), (72, 1.5), (70, .5), (67, 2),
         (74, 1.5), (72, .5), (69, 2), (70, 1), (74, 1), (77, 2), (74, 1.5), (70, .5), (67, 2), (69, 1), (73, 1), (76, 2)]
ARP = [0, 2, 1, 2, 3, 2, 1, 2]


def arp(s, inst, bar, r, q, vel, step=.5, octv=12, pat=ARP):
    c = q(r); tones = [c[0], c[1], c[2], c[0] + 12, c[1] + 12]
    for i in range(int(4 / step)): s.n(inst, bar * 4 + i * step, step * 1.8, tones[pat[i % len(pat)]] + octv, vel + (8 if i % 4 == 0 else 0))


def theme():
    s = Score(76, 16); [s.inst(*a) for a in (('pno', PIANO, 100, 60), ('str', SLOW, 95, 50), ('vc', CELLO, 90, 80), ('hn', HORN, 90, 70), ('hi', STR, 80, 40), ('ch', OOH, 70, 64))]
    for i in range(16):
        r, q = PROG[i % 8]; b = i * 4
        arp(s, 'pno', i, r, q, 52 if i < 8 else 60)
        s.n('vc', b, 4, r - 12 if r > 45 else r, 70); s.n('str', b, 4, [p + 12 for p in q(r)], 50 if i < 8 else 72)
        if i >= 8: s.n('ch', b, 4, [p + 12 for p in q(r)], 60)
    s.mel('hn', 0, THEME[:12], 62, -12); s.mel('hn', 16, THEME[12:], 66, -12); s.mel('hi', 32, THEME, 88); s.mel('hn', 32, THEME, 80, -12)
    loop('theme', s, mix(s.render('theme'), perc(s, [('lo', i * 4, .5) for i in range(8, 16)]), .25))


def mars():
    s = Score(60, 12, 2); [s.inst(*a) for a in (('pad', WARM, 80), ('pno', PIANO, 90, 55), ('str', SLOW, 70, 70), ('fl', FLUTE, 60, 80), ('cel', CELESTA, 60, 40))]
    P = [(D, sus), (D, mn), (Bb - 12, mj), (F, sus), (G - 12, mn), (A - 12, sus)]
    for i in range(6):
        r, q = P[i]; b = i * 8
        s.n('pad', b, 8, [p + 12 for p in q(r)], 60); s.n('str', b, 8, r - 12 if r > 45 else r, 60)
        for k, off in enumerate((0, 1.5, 3, 5, 6.5)):
            if s.R.random() < .8: s.n('pno', b + off, 3, q(r)[(k * 2 + i) % 3] + 24, 48)
        if i % 2: s.n('cel', b + 4, 2, q(r)[2] + 36, 40)
    s.mel('fl', 16, [(74, 3), (72, 1), (69, 4)], 55); s.mel('fl', 32, [(70, 3), (69, 1), (67, 2), (69, 2), (73, 4)], 55)
    loop('mars', s, s.render('mars'))


def drive():
    s = Score(104, 16, 3); [s.inst(*a) for a in (('mar', MARIMBA, 90, 45), ('pz', PIZZ, 90, 80), ('str', SLOW, 85, 60), ('vc', CELLO, 95, 70), ('hn', HORN, 85, 70), ('cl', CLAR, 80, 50))]
    hits = []
    for i in range(16):
        r, q = PROG[i % 8]; b = i * 4
        arp(s, 'mar', i, r, q, 62, .5, 12, [0, 2, 3, 2, 1, 2, 3, 4]); arp(s, 'pz', i, r, q, 55, 1, 0, [0, 2, 1, 2])
        s.n('vc', b, 1.5, r - 12, 75); s.n('vc', b + 1.5, 1, r - 12, 65); s.n('vc', b + 3, 1, r - 5, 65); s.n('str', b, 4, [p + 12 for p in q(r)], 55)
        hits += [('lo', b, .6), ('mid', b + 1.5, .35), ('lo', b + 2.5, .4), ('mid', b + 3.5, .3)] + [('tick', b + k * .5 + .25, .15) for k in range(8)]
    s.mel('cl', 0, THEME[:12], 70); s.mel('hn', 32, THEME, 78, -12)
    loop('drive', s, mix(s.render('drive'), perc(s, hits), .3))


def earth():
    s = Score(112, 16, 4); [s.inst(*a) for a in (('pno', PIANO, 95, 55), ('pz', PIZZ, 85, 85), ('str', STR, 70, 45), ('cb', BASS, 90), ('cl', CLAR, 70, 75))]
    P = [(A - 12, mn), (F - 12, mj), (C, mj), (G - 12, mj)]
    for i in range(16):
        r, q = P[(i // 2) % 4]; b = i * 4
        arp(s, 'pno', i, r, q, 55, .5, 24, [0, 2, 4, 2, 3, 2, 1, 2])
        for k in (0, 1.5, 3): s.n('pz', b + k, .5, [p + 12 for p in q(r)], 60)
        s.n('cb', b, 2, r - 12 if r > 45 else r, 70); s.n('cb', b + 2.5, 1, r - 12 if r > 45 else r, 60)
        if i >= 8: s.n('str', b, 4, q(r)[1] + 24, 50)
    s.mel('cl', 32, [(76, 3), (74, 1), (72, 4), (72, 3), (69, 1), (72, 4), (76, 3), (79, 1), (76, 4), (74, 6), (71, 2)], 62)
    loop('earth', s, mix(s.render('earth'), perc(s, [('tick', i + .5, .2) for i in range(64)] + [('mid', i * 4, .3) for i in range(16)]), .25))


def space():
    s = Score(66, 12, 5); [s.inst(*a) for a in (('ch', CHOIR, 75), ('gl', GLASS, 70, 40), ('hp', HARP, 85, 85), ('str', SLOW, 85, 60), ('hn', HORN, 70, 70))]
    P = [(F - 12, mj), (C, sus), (D, mn), (Bb - 12, mj), (F - 12, mj), (C, mj)]
    for i in range(6):
        r, q = P[i]; b = i * 8
        s.n('ch', b, 8, [p + 12 for p in q(r)], 60); s.n('gl', b, 8, q(r)[0] + 24, 55); s.n('str', b, 8, r - 12 if r > 45 else r, 65)
        arp(s, 'hp', i * 2, r, q, 55, 1, 12, [0, 2, 3, 4]); arp(s, 'hp', i * 2 + 1, r, q, 50, 1, 12, [3, 2, 1, 2])
    s.mel('hn', 16, [(62, 3), (69, 1), (69, 4), (70, 3), (69, 1), (65, 4), (65, 2), (69, 2), (72, 4), (67, 8)], 62, -12)
    loop('space', s, s.render('space'))


def tense():
    s = Score(128, 16, 6); [s.inst(*a) for a in (('ost', STR, 100, 50), ('tr', TREM, 80, 80), ('tb', TBN, 90, 70), ('hn', HORN, 95, 60), ('tp', TIMP, 100), ('cb', BASS, 100))]
    P = [(D, mn), (D, mn), (Bb - 12, mj), (C, mj), (D, mn), (D, mn), (G - 12, mn), (A - 12, mj)]; hits = []
    for i in range(16):
        r, q = P[i % 8]; b = i * 4; c = q(r)
        for k in range(16): s.n('ost', b + k * .25, .22, [c[0], c[0], c[2], c[0], c[1], c[0], c[2], c[0] + 12][k % 8] + 12, 78 if k % 4 == 0 else 58)
        s.n('cb', b, 4, r - 12, 85); s.n('tr', b, 4, [p + 24 for p in c[1:]], 55); s.n('tp', b, 1, r - 12 if r > 45 else r, 95); s.n('tp', b + 2.5, .5, r - 12 if r > 45 else r, 75)
        if i % 2 == 0: s.n('tb', b, 1.5, [c[0], c[2]], 85); s.n('tb', b + 1.5, 2.5, [c[0], c[2]], 75)
        hits += [('lo', b, .9), ('lo', b + .75, .5), ('mid', b + 1.5, .6), ('lo', b + 2, .8), ('mid', b + 3, .6), ('hi', b + 3.5, .5), ('hi', b + 3.75, .5)]
    s.mel('hn', 32, THEME, 95, -12)
    loop('tense', s, mix(s.render('tense'), perc(s, hits), .35))


def trailer():
    """30 s at 120 bpm: 15 bars. Quiet open, build, drive, full theme, final hit."""
    s = Score(120, 15, 7); [s.inst(*a) for a in (('pno', PIANO, 105), ('str', STR, 105, 50), ('slow', SLOW, 100, 70), ('hn', HORN, 110, 70), ('br', BRASS, 100, 60), ('tb', TBN, 105, 75), ('ch', CHOIR, 95), ('cb', BASS, 110), ('tp', TIMP, 110), ('ost', STR, 105, 40))]
    P = [(D, mn), (Bb - 12, mj), (F, mj), (C, mj), (A - 12, mj)] + PROG + [(D, mj), (D, mj)]; hits = []
    for i, (r, q) in enumerate(P[:13]):
        b = i * 4; c = q(r); lo = r - 12
        if i < 5: arp(s, 'pno', i, r, q, 70, .5)
        s.n('slow', b, 4, [p + 12 for p in c], 60 + i * 4); s.n('cb', b, 4, lo, 70 + i * 3)
        if i >= 3:
            for k in range(16): s.n('ost', b + k * .25, .22, [c[0], c[0], c[2], c[0], c[1], c[0], c[2], c[0] + 12][k % 8] + 12, 85 if k % 4 == 0 else 62)
            hits += [('lo', b, .9), ('mid', b + 1.5, .6), ('lo', b + 2, .8), ('mid', b + 3, .6)]
        if i >= 7:
            s.n('ch', b, 4, [p + 12 for p in c], 90); s.n('tb', b, 1.5, [c[0], c[2]], 100); s.n('tb', b + 1.5, 2.5, [c[0], c[2]], 95); s.n('tp', b, 1, lo if lo > 40 else r, 110)
            hits += [('hi', b + k * .5 + .25, .5) for k in range(8)] + [('lo', b + .75, .6), ('lo', b + 2.75, .6)]
    hits += [('lo', 0, 1), ('lo', 8, 1)] + [('mid', 16 + k * .25, .3 + k * .04) for k in range(16)] + [('mid', 48 + k * .25, .4 + k * .04) for k in range(16)]
    s.mel('hn', 0, THEME[:6], 85, -12); s.mel('hn', 20, THEME, 105, -12); s.mel('str', 28, THEME[6:], 105); s.mel('br', 36, THEME[12:], 100, -12)
    fin = [38, 50, 57, 62, 66, 69, 74]
    for inst in ('str', 'br', 'ch', 'tb', 'hn'): s.n(inst, 52, 7, fin[1:6] if inst != 'ch' else fin[3:], 120)
    s.n('tp', 52, 4, 38, 127); s.n('cb', 52, 7, 38, 120); hits += [('lo', 52, 1.6), ('mid', 52, 1)]
    x = mix(s.render('trailer', 1), perc(s, hits, 1), .4)[:30 * SR]
    x = np.pad(x, ((0, 30 * SR - len(x)), (0, 0))); x = master(x, .16); x[-SR:] *= np.linspace(1, 0, SR)[:, None]
    sf.write(f'{WORK}/trailer_m.wav', x, SR); print('trailer')


for n in sys.argv[4:] or ['theme', 'mars', 'drive', 'earth', 'space', 'tense']: globals()[n]()
