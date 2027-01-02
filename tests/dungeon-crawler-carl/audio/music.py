# Original score for Dungeon Crawler Carl, rendered with FluidSynth and a General MIDI soundfont.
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

GTR, OD, BASS, SBASS, EP, PIANO, VIBES, SAX, CLAR, BSN, CELESTA, MARIMBA, PAD, LEAD, ORGAN, ACC, GLOCK = 30, 29, 33, 38, 4, 0, 11, 65, 71, 70, 8, 12, 89, 81, 18, 21, 9
K, SN, HH, OH, CR, RD, T1, T2, T3, CLAP, RIM = 36, 38, 42, 46, 49, 51, 50, 47, 43, 39, 37

def mn(r): return [r, r + 3, r + 7]
def mj(r): return [r, r + 4, r + 7]
def m7(r): return [r, r + 3, r + 7, r + 10]
def M7(r): return [r, r + 4, r + 7, r + 11]
def d7(r): return [r, r + 4, r + 7, r + 10]
def pw(r): return [r, r + 7, r + 12]
def up(c, k=12): return [x + k for x in c]
def low(r): return r - 12 if r > 45 else r

# Carl's theme in A minor: stubborn, a little swaggering (8 bars)
THEME = [(69, .75), (69, .25), (72, 1), (76, 1.5), (74, .5), (72, 1), (71, .5), (69, .5), (67, 2), (65, .75), (65, .25), (69, 1), (72, 1.5), (74, .5), (71, 4),
         (76, .75), (76, .25), (79, 1), (81, 1.5), (79, .5), (77, 1), (76, .5), (74, .5), (76, 2), (74, 1), (72, .5), (71, .5), (68, 1), (71, 1), (69, 4)]
CH = [(45, mn), (48, mj), (53, mj), (52, mj), (45, mn), (50, mn), (52, mj), (45, mn)]
B_MEL = [(77, 1.5), (76, .5), (74, 1), (72, 1), (74, 2), (79, 2), (76, 1.5), (74, .5), (72, 1), (71, 1), (72, 4), (74, 1), (77, 1), (81, 1.5), (79, .5), (77, 2), (74, 2), (76, 1.5), (74, .5), (71, 1), (68, 1), (71, 4)]
B_CH = [(53, mj), (55, mj), (48, mj), (45, mn), (50, mn), (50, mn), (52, mj), (52, mj)]

def kit(s, b, pat, vel=100):
    """pat: {note: 'x...x...'} in sixteenths; X accent, o ghost."""
    for note, row in pat.items():
        for j, c in enumerate(row):
            if c != '.': s.n('dr', b + j * .25, .25, note, vel * {'X': 1.15, 'x': 1, 'o': .5}[c], .006)

def calm():
    """Safe rooms: a slightly off-kilter lounge tune."""
    s = Score(84, 16, 3)
    s.inst('ep', EP, 90, 50, 60); s.inst('bass', 32, 105, 64, 30); s.inst('vib', VIBES, 92, 80, 80); s.inst('cl', CLAR, 78, 44, 80); s.inst('str', SLOW, 60, 64, 100); s.inst('dr', None, 62, 64, 40)
    prog = [(45, m7), (50, m7), (43, d7), (48, M7), (53, M7), (47, lambda r: [r, r + 3, r + 6, r + 10]), (52, d7), (45, m7)] * 2
    for i, (r, q) in enumerate(prog):
        b = i * 4; ch = q(r); nx = prog[(i + 1) % 16][0]
        r0 = r if r < 50 else r - 12; n0 = nx if nx < 50 else nx - 12
        for j, p in enumerate([r0, r0 + 7, r0 + 12 if i % 2 else r0 + (ch[1] - r), n0 + (1 if n0 < r0 else -1)]): s.n('bass', b + j, .9, p - 12 if p > 47 else p, 88)
        c2 = [c + 12 if c < 57 else c for c in ch[1:]]
        s.n('ep', b, 1.3, c2, 62); s.n('ep', b + 1.66, .8, c2, 54); s.n('ep', b + 3, .8, c2, 50)
        s.n('str', b, 4, up(ch[:3]), 40)
        kit(s, b, {RD: 'x...x..xx...x..x', RIM: '....o.......o...', 44: '....x.......x...'}, 70)
    A = [(None, 1), (76, .66), (79, .34), (81, 2), (77, 1), (76, .66), (74, .34), (72, 2), (71, 1.5), (74, .5), (77, 1), (76, 1), (76, 3), (None, 1),
         (81, 1), (79, .66), (77, .34), (76, 1), (72, 1), (74, 2), (77, 2), (76, 1), (74, 1), (71, 1), (68, 1), (69, 3), (None, 1)]
    s.mel('vib', 0, A, 80); s.mel('cl', 32, A, 70, -12)
    for i in range(8, 16): s.n('vib', i * 4 + 2.66, 1, prog[i][1](prog[i][0])[2] + 24, 50)
    return loop_out('calm', s, s.render('calm'))

def explore():
    """Sneaking through the halls: pizzicato, bassoon and a ticking marimba."""
    s = Score(100, 16, 4); P = Perc(s)
    s.inst('pz', PIZZ, 110, 44, 70); s.inst('cb', CB, 95, 70, 70); s.inst('bsn', BSN, 100, 80, 70); s.inst('mar', MARIMBA, 80, 90, 60); s.inst('str', SLOW, 70, 60, 100)
    s.inst('cl', CLAR, 84, 40, 80); s.inst('cel', CELESTA, 80, 84, 100); s.inst('horn', HORN, 70, 50, 100)
    prog = [(45, mn), (45, mn), (53, mj), (52, mj), (45, mn), (50, mn), (52, mj), (45, mn)] + CH
    for i, (r, q) in enumerate(prog):
        b = i * 4; ch = q(r); r0 = r if r < 50 else r - 12
        for t, k in ((0, 0), (1, 7), (1.5, 12), (2.5, 7), (3, ch[1] - r), (3.5, 7)): s.n('pz', b + t, .4, r0 + 12 + k, 92 if t == 0 else 74)
        s.n('cb', b, 1.5, r0 - 12 if r0 > 43 else r0, 80); s.n('cb', b + 2.5, 1, r0 - 12 if r0 > 43 else r0, 66)
        for j in range(8):
            if (j + i) % 3: s.n('mar', b + j * .5, .3, ch[j % 3] + 24, 52)
        if i >= 4: s.n('str', b, 4, up(ch), 46)
        P.hit('lo', b, .5); P.hit('mid', b + 2.5, .25, .3)
        if i % 4 == 3: P.hit('rim', b + 3.5, .3, -.4)
        if i % 2 == 1: s.mel('cel', b + 2, [(ch[2] + 24, .5), (ch[1] + 24, .5), (ch[0] + 36, 1)], 60)
    s.mel('bsn', 0, [(57, .5), (None, .5), (60, .5), (64, .5), (63, .5), (64, 1.5), (None, 1), (60, .5), (59, .5), (57, 2), (53, .5), (None, .5), (57, .5), (60, .5), (65, 1), (64, 1), (59, 3), (None, 1)], 92, -12, .7)
    s.mel('bsn', 16, [(57, .5), (None, .5), (60, .5), (64, .5), (69, 1), (67, 1), (65, 1.5), (64, .5), (62, 2), (64, .5), (65, .5), (64, .5), (62, .5), (59, 1), (56, 1), (57, 3)], 92, -12, .7)
    s.mel('cl', 32, THEME, 76); s.mel('horn', 48, THEME[15:], 60, -12)
    return loop_out('explore', s, add(s.render('explore'), hall(P.buf, 2, .3), .12))

def tense():
    """Something is coming: low pulses, tremolo and a heartbeat drum."""
    s = Score(96, 16, 6); P = Perc(s)
    s.inst('lo', STR, 108, 70, 70); s.inst('tr', TREM, 84, 44, 100); s.inst('cb', CB, 100, 64); s.inst('sb', SBASS, 70, 64, 20); s.inst('horn', HORN, 96, 50, 100); s.inst('ch', OOH, 80, 80, 110); s.inst('tbn', TBN, 90, 76, 90)
    roots = [45, 45, 46, 45, 45, 45, 41, 40, 45, 45, 48, 47, 41, 41, 40, 40]
    for i, r in enumerate(roots):
        b = i * 4
        for j in range(8): s.n('lo', b + j * .5, .35, r + (12 if j in (3, 6) else 0), 100 if j in (0, 3, 6) else 66)
        for j in (0, 3, 6): s.n('sb', b + j * .5, .4, r - 12, 80)
        s.n('cb', b, 4, r - 12 if r > 42 else r, 80)
        if i % 2 == 0: s.n('tr', b, 8, [r + 24, r + 25 if i < 8 else r + 27], 60 + i * 2)
        P.hit('lo', b, .9); P.hit('lo', b + .6, .55); P.hit('lo', b + 2, .7); P.hit('lo', b + 2.6, .4)
        if i >= 8:
            for j in range(4): P.hit('rim', b + j + .5, .3, .4 if j % 2 else -.4)
            s.n('ch', b, 4, [r + 12, r + 19], 66)
        if i % 4 == 3:
            for j in range(6): P.hit('mid', b + 2.5 + j * .25, .3 + j * .08, (j - 3) / 6)
    s.mel('horn', 16, [(57, 3), (58, 1), (57, 4), (53, 3), (56, 1), (52, 4)], 80)
    s.mel('horn', 32, [(57, 3), (60, 1), (64, 4), (63, 3), (60, 1), (59, 4), (57, 4), (60, 4), (59, 4), (56, 4)], 92)
    s.mel('tbn', 48, [(41, 8), (40, 8)], 90)
    return loop_out('tense', s, add(s.render('tense'), hall(P.buf, 2.2, .35), .15))

def drive(P, b, i, g=1.0):
    for t, a in ((0, 1), (.75, .6), (1.5, .8), (2.5, .7), (3, .8)): P.hit('lo', b + t, a * g)
    for t, a, p in ((1, .7, -.3), (2, .5, .4), (3.5, .6, .3), (3.75, .4, -.2)): P.hit('mid', b + t, a * g, p)
    if i % 4 == 3:
        for j in range(8): P.hit('hi' if j < 4 else 'mid', b + 2 + j * .25, (.4 + j * .07) * g, (j - 4) / 8)

def battle():
    """Fights: orchestra over a rock kit."""
    s = Score(140, 24, 7); P = Perc(s)
    s.inst('lo', STR, 110, 76); s.inst('hi', STR, 100, 44); s.inst('horn', HORN, 118, 50, 90); s.inst('tbn', TBN, 108, 80, 80); s.inst('br', BRASS, 96, 60, 80)
    s.inst('gtr', GTR, 62, 30, 30); s.inst('gtr2', GTR, 62, 98, 30); s.inst('bass', BASS, 100, 64, 20); s.inst('dr', None, 100, 64, 40); s.inst('ch', CHOIR, 96, 64, 100); s.inst('timp', TIMP, 100, 60)
    riff = [(45, mn), (45, mn), (53, mj), (52, mj), (45, mn), (45, mn), (50, mn), (52, mj)]
    for i, (r, q) in enumerate(riff + CH + B_CH):
        b = i * 4; ch = q(r); sec = i // 8; r0 = r if r < 50 else r - 12
        for j in range(8):
            acc = j in (0, 3, 6)
            s.n('lo', b + j * .5, .4, ch[[0, 0, 2, 0, 1, 0, 2, 1][j]] + 12, 104 if acc else 80)
            s.n('bass', b + j * .5, .45, r0 - 12, 100)
            for g in ('gtr', 'gtr2'): s.n(g, b + j * .5, .4 if not acc else .7, pw(r0) if acc else r0, 100 if acc else 70)
        kit(s, b, {K: 'X..x..x.X.x.....', SN: '....X.......X..o', HH: 'x.x.x.x.x.x.x.x.'}, 96)
        if i % 4 == 0: s.n('dr', b, 2, CR, 105)
        s.n('timp', b, 1, low(r0 + 12), 100)
        if sec == 0:
            for t in (0, .75, 1.5): s.n('tbn', b + t, .5, [r0, r0 + 7], 110); s.n('br', b + t, .4, up(ch), 96)
            s.mel('horn', b + 2, [(ch[2] + 12, .5), (ch[1] + 12, .5), (ch[0] + 12, 1)] if i % 2 else [(ch[0] + 12, 2)], 104)
        else:
            s.n('tbn', b, 3.8, [r0, r0 + 7], 90); s.n('ch', b, 3.9, up(ch), 84)
        drive(P, b, i, .7)
    s.mel('horn', 32, THEME, 116, -12); s.mel('hi', 32, THEME, 104); s.mel('br', 32, THEME, 90)
    s.mel('hi', 64, B_MEL, 110); s.mel('horn', 64, B_MEL, 110, -12)
    return loop_out('battle', s, add(s.render('battle'), hall(P.buf, 1.6, .3), .13))

def boss():
    """Boss battle: choir, pounding brass and a galloping guitar."""
    s = Score(152, 24, 9); P = Perc(s)
    s.inst('lo', STR, 112, 76); s.inst('hi', STR, 100, 44); s.inst('horn', HORN, 120, 50, 90); s.inst('tbn', TBN, 118, 80, 80); s.inst('tuba', TUBA, 108, 70)
    s.inst('ch', CHOIR, 120, 64, 100); s.inst('timp', TIMP, 112, 60); s.inst('br', BRASS, 100, 60, 80); s.inst('gtr', GTR, 66, 28, 30); s.inst('gtr2', GTR, 66, 100, 30); s.inst('dr', None, 100, 64, 40); s.inst('tr', TREM, 86, 40, 90)
    A8 = [(45, mn), (46, mj), (45, mn), (43, mj), (45, mn), (46, mj), (41, mj), (40, mj)]
    for i, (r, q) in enumerate(A8 + CH + A8):
        b = i * 4; ch = q(r); sec = i // 8; r0 = r if r < 50 else r - 12
        for j in range(16):
            acc = j % 8 in (0, 3, 6)
            s.n('lo', b + j * .25, .22, r0 + 12 + (12 if j % 8 in (3, 6) else 0), 112 if acc else 74)
            if j % 4 != 1:
                for g in ('gtr', 'gtr2'): s.n(g, b + j * .25, .22, pw(r0) if acc else r0, 104 if acc else 76)
        kit(s, b, {K: 'X.xxX.xxX.xxX.xx', SN: '....X.......X...', RD: 'x...x...x...x...'}, 100)
        if i % 2 == 0: s.n('dr', b, 2, CR, 110)
        for t in (0, .75, 1.5, 2.5): s.n('timp', b + t, .5, low(r0 + 12), 110)
        if sec != 1:
            for t, d in ((0, .6), (.75, .6), (1.5, 1.2), (3, .8)): s.n('tbn', b + t, d, pw(r0), 118); s.n('tuba', b + t, d, r0 - 12, 112); s.n('br', b + t, d * .8, up(ch, 12 if r0 > 43 else 24), 100)
            s.n('ch', b, .8, up(ch, 12 if r0 > 43 else 24), 118); s.n('ch', b + 1.5, 1.2, up(ch, 12 if r0 > 43 else 24), 112)
            s.n('tr', b, 4, [r0 + 36, r0 + 37], 76)
        else:
            s.n('tbn', b, 3.9, [r0, r0 + 7], 100); s.n('tuba', b, 3.9, r0 - 12, 104)
        drive(P, b, i, .9)
    s.mel('horn', 32, THEME, 122, -12); s.mel('ch', 32, THEME, 120); s.mel('br', 32, THEME, 100); s.mel('hi', 32, THEME, 100, 12)
    s.mel('horn', 64, [(69, 4), (70, 4), (72, 2), (69, 2), (67, 4), (76, 4), (77, 4), (77, 2), (72, 2), (76, 4)], 120, -12)
    return loop_out('boss', s, add(s.render('boss'), hall(P.buf, 1.6, .3), .14))

def show():
    """Late-night talk show big band."""
    s = Score(128, 16, 12)
    s.inst('bass', 32, 108, 64, 30); s.inst('pno', PIANO, 84, 44, 50); s.inst('br', BRASS, 104, 70, 60); s.inst('trp', TRPT, 100, 56, 60); s.inst('sax', 66, 100, 84, 60); s.inst('tbn', TBN, 96, 36, 60); s.inst('dr', None, 96, 64, 30); s.inst('org', 17, 60, 90, 50)
    prog = [(48, d7), (53, d7), (48, d7), (48, d7), (53, d7), (53, d7), (48, d7), (45, d7), (50, m7), (43, d7), (48, d7), (45, d7), (50, m7), (43, d7), (48, d7), (43, d7)]
    sw = lambda t: t + (.16 if (t * 2) % 2 == 1 else 0)
    for i, (r, q) in enumerate(prog):
        b = i * 4; ch = q(r); r0 = r - 12 if r > 44 else r; nx = prog[(i + 1) % 16][0]; n0 = nx - 12 if nx > 44 else nx
        for j, p in enumerate([r0, r0 + ch[1] - r, r0 + 7, n0 - 1 if n0 > r0 else n0 + 1]): s.n('bass', b + j, .9, p, 100)
        c2 = [c + 12 if c < 58 else c for c in ch[1:]] + [r + 14 if r < 50 else r + 2]
        for t in ((0, 1.5), (.5, 2.5), (1.5, 3), (0, 2.5))[i % 4]: s.n('pno', b + sw(t), .5, c2, 80)
        s.n('org', b, 4, c2, 50)
        for t in (0, 1, 1.5, 2, 3, 3.5): s.n('dr', b + sw(t), .3, RD, 90 if t in (1, 3) else 70)
        s.n('dr', b + 1, .3, 44, 80); s.n('dr', b + 3, .3, 44, 80); s.n('dr', b, .3, K, 90); s.n('dr', b + sw(2.5), .3, K, 70)
        s.n('dr', b + 1, .3, SN, 60); s.n('dr', b + 3, .3, SN, 70); s.n('dr', b + sw(3.5), .3, SN, 50)
        if i % 8 == 7:
            for j in range(6): s.n('dr', b + 2 + j / 3, .3, (SN, SN, T1, T1, T2, T3)[j], 90 + j * 4)
        if i % 8 == 0: s.n('dr', b, 2, CR, 110)
        if i >= 8 or i % 2:
            for t in (1.5, 3): s.n('br', b + sw(t), .4 if t < 2 else .8, up(ch), 104); s.n('tbn', b + sw(t), .5, ch[:3], 100)
    def swing(name, b, notes, vel, tr=0):
        t = 0
        for p, d in notes:
            if p: s.n(name, b + sw(t), d * .85, p + tr, vel)
            t += d
    A = [(72, .5), (75, .5), (76, .5), (79, 1.5), (None, 1), (81, .5), (79, .5), (75, 1), (72, 1), (None, 1), (72, .5), (75, .5), (76, .5), (79, .5), (82, 1), (81, .5), (79, 3.5), (None, 1),
         (77, .5), (80, .5), (81, .5), (84, 1.5), (81, 1), (80, .5), (77, .5), (75, 1), (72, 2), (76, .5), (79, .5), (84, 1), (82, .5), (79, .5), (76, 1), (73, 1), (76, 1), (79, 2)]
    B = [(77, 1.5), (76, .5), (74, 1), (72, 1), (71, 1), (74, 1), (77, 1), (79, 1), (76, 1.5), (79, .5), (84, 2), (81, 1), (79, 1), (76, 1), (73, 1), (74, .5), (77, .5), (81, 1), (84, 2), (83, 1), (81, .5), (79, .5), (77, 1), (74, 1), (72, 1), (None, .5), (72, .5), (72, 2), (None, 2), (74, .5), (76, .5), (77, .5), (79, .5)]
    swing('sax', 0, A, 104, -12); swing('trp', 32, B, 100); swing('sax', 32, B, 90, -12)
    return loop_out('show', s, s.render('show'))

def ride():
    """Chopper run: driving boogie rock."""
    s = Score(150, 24, 13)
    s.inst('g1', OD, 84, 30, 30); s.inst('g2', GTR, 70, 98, 30); s.inst('lead', OD, 96, 70, 60); s.inst('bass', 34, 108, 64, 20); s.inst('dr', None, 110, 64, 30); s.inst('org', ORGAN, 70, 50, 50)
    blues = [40, 40, 40, 40, 45, 45, 40, 40, 47, 45, 40, 47]
    for i, r in enumerate(blues + blues):
        b = i * 4
        for j in range(8):
            k = [7, 7, 9, 9, 10, 10, 9, 9][j]
            s.n('g1', b + j * .5, .45, [r, r + k], 104 if j % 2 == 0 else 88); s.n('g2', b + j * .5, .4, pw(r), 90)
            s.n('bass', b + j * .5, .45, r - 12 + [0, 0, 7, 7, 9, 9, 10, 9][j] + (12 if r < 40 else 0), 104)
        kit(s, b, {K: 'X.....x.X.x.....', SN: '....X.......X...', HH: 'x.x.x.x.x.x.x.x.'}, 104)
        if i % 4 == 0: s.n('dr', b, 2, CR, 110)
        if i % 12 == 11: kit(s, b, {T1: '........xx......', T2: '..........xx....', T3: '............xxxx'}, 110)
        s.n('org', b, 4, d7(r + 24 if r < 44 else r + 12), 70)
    L1 = [(76, .5), (79, .5), (81, 1), (79, .5), (76, .5), (74, 1), (76, 3), (None, 1), (83, .5), (81, .5), (79, .5), (76, .5), (79, 1), (76, 1), (74, .5), (76, 2.5), (None, 1),
          (81, .5), (84, .5), (81, 1), (79, .5), (81, 1.5), (84, .5), (86, .5), (84, .5), (81, .5), (79, 2), (79, .5), (76, .5), (79, .5), (81, .5), (83, 2), (83, 2), (None, 2),
          (83, .5), (86, .5), (83, 1), (81, 1), (78, 1), (81, 1), (79, 1), (76, 2), (76, .5), (79, .5), (76, .5), (74, .5), (76, 2), (71, 1), (74, 1), (75, 2)]
    s.mel('lead', 16, L1[17:], 104, -12); s.mel('lead', 48, L1, 110, -12)
    return loop_out('ride', s, s.render('ride'))

def metal():
    """The kennel's death metal."""
    s = Score(176, 24, 14)
    s.inst('g1', GTR, 100, 20, 20); s.inst('g2', GTR, 100, 108, 20); s.inst('lead', OD, 92, 64, 60); s.inst('bass', 34, 110, 64, 10); s.inst('dr', None, 112, 64, 25); s.inst('ch', CHOIR, 70, 64, 90)
    riff = [0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 6, 5, 0, 0, 3, 1]
    riff2 = [0, None, 0, 0, 7, None, 6, 5, 0, None, 0, 0, 3, None, 1, None]
    for i in range(24):
        b = i * 4; sec = i // 8; root = 38 + ([0, 0, 0, 0, 3, 3, 1, 1][i % 8] if sec == 1 else 0)
        pat = riff2 if sec == 2 else riff
        for j, k in enumerate(pat):
            if k is None: continue
            if sec == 1 and j % 2: continue
            for g, o in (('g1', 0), ('g2', .01)): s.n(g, b + j * .25 + o, .45 if sec == 1 else .24, pw(root + k) if k or sec else root, 112 if k else 92, .004)
            s.n('bass', b + j * .25, .24, root + k - 12, 108)
        if sec == 1: kit(s, b, {K: 'xxxxxxxxxxxxxxxx', SN: '....X.......X...', RD: 'x...x...x...x...'}, 100); s.n('ch', b, 4, up(mn(root), 24), 80)
        else: kit(s, b, {K: 'X.x.X.x.X.x.X.x.' if sec == 0 else 'X..xX..xX..xX.x.', SN: '..x...x...x...x.' if sec == 0 else '....X.......X..x', 52: 'x...x...x...x...'}, 106)
        if i % 4 == 0: s.n('dr', b, 2, CR, 115)
    s.mel('lead', 32, [(74, 2), (77, 1), (81, 1), (80, 3), (77, 1), (74, 1), (75, 1), (77, 1), (80, 1), (81, 4), (82, 2), (81, 1), (77, 1), (79, 4), (77, 2), (75, 2), (73, 4)], 108)
    return loop_out('metal', s, s.render('metal'))

def stingers():
    """Short cues mixed into the effects sprite by sfx.py."""
    def one(name, bpm, bars, fn):
        s = Score(bpm, bars, 2)
        s.inst('horn', HORN, 120, 54, 90); s.inst('br', BRASS, 112, 70, 80); s.inst('str', STR, 108, 50, 90); s.inst('ch', CHOIR, 112, 64, 100); s.inst('timp', TIMP, 120, 64); s.inst('dr', None, 100); s.inst('harp', HARP, 110, 70, 90); s.inst('gl', GLOCK, 100, 64, 90); s.inst('tbn', TBN, 115, 70, 90); s.inst('trp', TRPT, 110, 60, 70); s.inst('hit', HIT, 100, 64, 70)
        fn(s); a = s.render(name, 1, 3); sf.write(f'{WORK}/st_{name}.wav', a.mean(1), SR)
    def clear(s):
        s.mel('trp', 0, [(69, .33), (73, .33), (76, .34), (81, 2.5)], 110); s.n('br', 1, 2.5, [61, 64, 69], 100); s.n('str', 1, 2.5, [57, 61, 64, 69], 96); s.n('timp', 1, 1, 45, 120); s.n('dr', 1, 2, 49, 90)
    def victory(s):
        m = [(69, .75), (69, .25), (73, 1), (76, 1), (78, 1), (81, 6)]
        s.mel('br', 0, m, 118); s.mel('horn', 0, m, 118, -12); s.mel('trp', 0, m, 100)
        for t, c in ((0, mj(53)), (2, mj(55)), (4, mj(45))):
            d = 6 if t == 4 else 2
            s.n('str', t, d, up(c) + up(c, 24), 110); s.n('ch', t, d, up(c), 115); s.n('tbn', t, d, c, 110); s.n('timp', t, 1, low(c[0]), 120)
        s.n('dr', 4, 4, 49, 120)
    def defeat(s):
        s.mel('tbn', 0, [(57, .8), (56, .8), (55, .8), (54, 3)], 100); s.n('str', 2.4, 3, [42, 45, 48], 70); s.n('timp', 2.4, 2, 42, 90)
    def levelup(s):
        for j, p in enumerate([69, 73, 76, 81, 85, 88]): s.n('gl', j * .14, 1.5, p + 12, 110); s.n('harp', j * .14, 1.5, p, 110)
        s.n('br', .8, 2, [69, 73, 76, 81], 104); s.n('ch', .8, 2.2, [69, 73, 76], 96); s.n('dr', .8, 2, 49, 80)
    def horn(s):
        s.n('horn', 0, 4, 45, 124); s.n('tbn', 0, 4, [33, 45], 120); s.n('horn', 0, 4, 52, 110); s.n('br', .1, 3.8, [45, 52], 90)
    def achieve(s):
        s.mel('trp', 0, [(72, .25), (76, .25), (79, .25), (84, 1.5)], 112); s.n('br', .75, 1.5, [64, 67, 72], 104); s.n('gl', .75, 1.5, [96, 100], 100); s.n('dr', .75, 1.5, 49, 90); s.n('timp', .75, 1, 48, 110)
    def bossin(s):
        for t in (0, .5, 1, 1.5): s.n('hit', t, .4, 57, 110); s.n('br', t, .4, [57, 58, 64], 110); s.n('timp', t, .4, 45, 120); s.n('dr', t, .4, 36, 120)
        s.n('hit', 2.25, 2, 57, 127); s.n('br', 2.25, 3, [45, 57, 60, 64, 69], 124); s.n('tbn', 2.25, 3, [33, 45], 124); s.n('ch', 2.25, 3, [69, 72, 76], 120); s.n('dr', 2.25, 3, 49, 127); s.n('timp', 2.25, 2, 45, 127)
    def loot(s):
        for j, p in enumerate([72, 74, 76, 79, 81, 84, 86, 88]): s.n('harp', j * .1, 1.5, p, 110); s.n('gl', j * .1, 1, p + 12, 90)
        s.n('str', .8, 2, [72, 76, 79, 84], 100); s.n('br', .8, 1.6, [60, 64, 67, 72], 100); s.n('ch', .8, 2, [72, 76, 79], 90)
    for n, bpm, bars, f in (('clear', 130, 1, clear), ('victory', 120, 3, victory), ('defeat', 110, 2, defeat), ('levelup', 130, 1, levelup), ('horn', 90, 1, horn), ('achieve', 140, 1, achieve), ('bossin', 140, 2, bossin), ('loot', 130, 1, loot)): one(n, bpm, bars, f)

if __name__ == '__main__':
    import json
    names = sys.argv[4:] or ['stingers', 'calm', 'explore', 'tense', 'battle', 'boss', 'show', 'ride', 'metal']
    meta = {}
    mf = f'{WORK}/loops.json'
    if os.path.exists(mf): meta = json.load(open(mf))
    for n in names:
        r = globals()[n]()
        if r: meta[n] = r
    json.dump(meta, open(mf, 'w'))
