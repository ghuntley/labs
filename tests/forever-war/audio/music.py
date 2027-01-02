# Original score for The Forever War, rendered with FluidSynth and a General MIDI soundfont.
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
PIANO, PAD, WARM, GLASS, GTR, CLAR, ENG, VOX, BASS, EPIANO, NYLON = 0, 89, 89, 92, 25, 71, 69, 54, 33, 4, 24

def band(s):
    for n, p, v, pan in (('str', STR, 100, 54), ('lo', SLOW, 100, 74), ('trem', TREM, 90, 60), ('cb', CB, 105, 70), ('vc', VC, 110, 72), ('ch', CHOIR, 95, 64),
                         ('horn', HORN, 110, 50), ('tbn', TBN, 105, 80), ('pno', PIANO, 105, 60), ('pad', PAD, 80, 64), ('timp', TIMP, 110, 64), ('harp', HARP, 95, 40), ('fl', FLUTE, 95, 76), ('clar', CLAR, 100, 52)):
        s.inst(n, p, v, pan)
    s.inst('dr', None, 100); return s
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r

# The long way home: D minor. A rising sixth that keeps falling back.
THEME = [(62, 1), (65, 1), (69, 2), (70, 3), (69, 1), (67, 1.5), (65, .5), (64, 2), (65, 1), (64, 1), (62, 2),
         (62, 1), (65, 1), (74, 2), (72, 3), (70, 1), (69, 1.5), (67, .5), (65, 1), (64, 1), (62, 4)]
PROG = [(D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn), (F, mj), (C, mj), (D, mn)]
HOME = [(62, 1), (66, 1), (69, 2), (71, 3), (69, 1), (67, 1.5), (66, .5), (64, 2), (66, 1), (67, 1), (69, 2),
        (62, 1), (66, 1), (74, 2), (73, 3), (71, 1), (69, 1.5), (67, .5), (66, 1), (64, 1), (62, 4)]
HPROG = [(D, mj), (G - 12, mj), (E, mn), (A - 12, mj), (B - 12, mn), (F + 1, mn), (G - 12, mj), (D, mj)]

def arp(s, inst, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1)):
    tones = c + up(c) + up(c, 24)
    for k in range(int(4 / step)): s.n(inst, b + k * step, step * 2, tones[pat[k % len(pat)]], vel)

def theme():
    s = band(Score(72, 16, 1))
    for i in range(16):
        r, q = PROG[i % 8]; c = q(r); b = i * 4
        s.n('lo', b, 4, c, 60 + (i // 8) * 20); s.n('cb', b, 4, low(r), 70); arp(s, 'pno', b, up(c), 52)
        if i >= 8: s.n('ch', b, 4, up(c), 70); s.n('timp', b, 1, low(r) + 12 if low(r) < 40 else low(r), 70)
    s.mel('vc', 0, THEME, 95, -12); s.mel('horn', 32, THEME, 100, -12); s.mel('str', 32, THEME, 90, 12)
    loop_out('theme', s, hall(s.render('theme'), 3, .3), 64)

def calm():
    s = band(Score(66, 8, 2))
    for i, (r, q) in enumerate(PROG):
        c = q(r); b = i * 4; s.n('pad', b, 4, c, 60); arp(s, 'pno', b, c, 45, 1, (0, 2, 4, 3))
    s.mel('clar', 0, THEME[:11], 62); s.mel('pno', 16, THEME[11:], 60, 12)
    loop_out('calm', s, hall(s.render('calm'), 2.5, .3), 64)

def sad():
    s = band(Score(58, 8, 3))
    for i, (r, q) in enumerate(PROG):
        c = q(r); b = i * 4; s.n('lo', b, 4, up(c), 62); s.n('cb', b, 4, low(r), 60); s.n('pno', b, 3, c[0] + 24, 45); s.n('pno', b + 2, 2, c[2] + 12, 40)
    s.mel('vc', 0, THEME, 85, -12)
    loop_out('sad', s, hall(s.render('sad'), 3, .35), 64)

def cold():
    s = band(Score(60, 8, 4)); s.inst('gl', GLASS, 90, 64, 100)
    prog = [(D, mn), (D, mn), (Eb, mj), (D, mn), (Bb - 12, mj), (Bb - 12, mj), (G - 12, mn), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        c = q(r); b = i * 4; s.n('gl', b, 4, up(c), 70); s.n('cb', b, 4, 38, 60)
        for k in range(3): s.n('pno', b + s.R.choice([0, .5, 1.5, 2.5, 3]), 2, s.R.choice(c) + 24, 40)
        if i % 2 == 0: s.n('ch', b, 8, [c[0] + 12, c[2] + 12], 50)
    s.mel('fl', 8, [(81, 3), (82, 1), (81, 4)], 55); s.mel('fl', 24, [(79, 2), (77, 2), (76, 4)], 55)
    loop_out('cold', s, hall(s.render('cold'), 4, .4), 64)

def tense():
    s = band(Score(96, 16, 5)); P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (Bb - 12, mj), (G - 12, mn), (G - 12, mn), (Eb, mj), (A - 12, mj)]
    for i in range(16):
        r, q = prog[i % 8]; c = q(r); b = i * 4
        for k in range(8): s.n('str', b + k * .5, .25, c[0] + (12 if k in (3, 6) else 0), 80 if k % 4 == 0 else 58)
        s.n('cb', b, 4, low(r), 75); s.n('trem', b, 4, up(c, 12)[1:], 50)
        P.hit('lo', b, .6); P.hit('lo', b + .75, .35)
        if i >= 8: P.hit('rim', b + 2, .4, .3); P.hit('rim', b + 3.5, .3, -.3)
    s.mel('horn', 32, [(62, 3), (63, 1), (62, 4), (65, 3), (67, 1), (70, 4), (67, 6), (65, 2), (63, 4), (61, 4)], 75, -12)
    loop_out('tense', s, hall(add(s.render('tense'), P.buf, .3), 2.5, .25), 64)

def drive(s, P, i, r, c, full=True):
    b = i * 4
    for k in range(8): s.n('str', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 80)
    for k in range(16): s.n('trem', b + k / 4, .2, c[k % 3] + 12, 60)
    s.n('cb', b, 4, low(r), 100)
    for k, v in ((0, 1), (1.5, .7), (2.5, .8), (3, .8)): P.hit('lo' if k in (0, 2.5) else 'mid', b + k, v, (k - 1.5) * .2)
    P.hit('hi', b + 3.5, .5, .3); P.hit('hi', b + 3.75, .4, -.3)
    for k in range(8): s.n('dr', b + k * .5, .2, 38, 70 if k % 2 else 45)
    if full:
        for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c, 95)
        s.n('timp', b, .5, 50 if r == D else max(41, low(r) + (12 if low(r) < 41 else 0)), 105)

def battle():
    s = band(Score(132, 24, 6)); P = Perc(s)
    for i in range(24):
        r, q = PROG[i % 8]; c = q(r); drive(s, P, i, r, c, i >= 8)
        if i >= 16: s.n('ch', i * 4, 4, up(c), 95)
        if i % 8 == 0: s.n('dr', i * 4, 2, 49, 95)
    s.mel('horn', 32, THEME, 110, -12); s.mel('horn', 64, THEME, 115, -12); s.mel('lo', 64, THEME, 110, 12)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .4), 2, .2), 80)

def stasis():
    s = band(Score(112, 16, 7)); P = Perc(s)
    prog = [(D, mn), (D, mn), (C, mj), (D, mn), (Bb - 12, mj), (C, mj), (A - 12, mn), (D, mn)]
    for i in range(16):
        r, q = prog[i % 8]; c = q(r); b = i * 4
        for k, g, w in ((0, 1, 'lo'), (.75, .5, 'mid'), (1.5, .7, 'mid'), (2, .9, 'lo'), (3, .6, 'hi'), (3.5, .6, 'mid')): P.hit(w, b + k, g)
        if i % 2: P.hit('anvil', b + 3, .35, .4)
        s.n('cb', b, 4, low(r), 90); s.n('ch', b, 4, c, 80)
        for k in range(4): s.n('vc', b + k, .5, c[0], 85)
    s.mel('horn', 32, [(62, 2), (62, 1), (65, 1), (64, 4), (60, 2), (64, 2), (62, 4), (58, 2), (62, 2), (60, 2), (64, 2), (64, 4), (62, 4)], 95, -12)
    loop_out('stasis', s, hall(add(s.render('stasis'), P.buf, .45), 1.6, .15), 64)

def earth():
    s = band(Score(92, 16, 8)); s.ch['gtr'] = s.ch.pop('tbn'); s.ch['gtr'] = (s.ch['gtr'][0], GTR, 100, 44, 50)
    s.ch['ep'] = (s.ch.pop('trem')[0], EPIANO, 90, 84, 60); s.ch['bs'] = (s.ch.pop('timp')[0], BASS, 100, 64, 30)
    prog = [(A - 12, mn), (F, mj), (C, mj), (G - 12, mj)]
    for i in range(16):
        r, q = prog[i % 4]; r = r + 12 if r < 45 else r; c = q(r); b = i * 4
        arp(s, 'gtr', b, c, 70); s.n('ep', b, 1.5, up(c), 55); s.n('ep', b + 2.5, 1, up(c), 48)
        for k, d in ((0, 1.5), (1.5, .5), (2, 1.5), (3.5, .5)): s.n('bs', b + k, d, r - 12, 85)
        s.n('pad', b, 4, c, 45)
        if i >= 4:
            for k in range(8): s.n('dr', b + k * .5, .2, 42, 40)
            s.n('dr', b, .3, 36, 70); s.n('dr', b + 2.5, .3, 36, 60); s.n('dr', b + 1, .3, 37, 60); s.n('dr', b + 3, .3, 37, 60)
    m = [(76, 1.5), (74, .5), (72, 2), (72, 1), (69, 1), (72, 2), (67, 1.5), (72, .5), (76, 2), (74, 4), (76, 1.5), (79, .5), (81, 2), (77, 3), (76, 1), (76, 1), (74, 1), (72, 2), (71, 4)]
    s.mel('fl', 32, m, 70)
    loop_out('earth', s, hall(s.render('earth'), 1.8, .2), 64)

def home():
    s = band(Score(70, 8, 9))
    for i, (r, q) in enumerate(HPROG):
        c = q(r); b = i * 4; s.n('lo', b, 4, c, 70); s.n('cb', b, 4, low(r), 65); arp(s, 'harp', b, up(c), 60); s.n('ch', b, 4, up(c), 50)
    s.mel('str', 0, HOME, 85); s.mel('fl', 16, HOME[11:], 70, 12)
    loop_out('home', s, hall(s.render('home'), 3, .3), 64)

def trailer():
    """Thirty seconds at 120 bpm: hush, build, full battle, a breath, and home."""
    s = band(Score(120, 15, 10)); P = Perc(s, 1)
    s.n('pad', 0, 8, mn(D), 80); s.n('cb', 0, 8, 38, 90); arp(s, 'pno', 0, up(mn(D)), 70); arp(s, 'pno', 4, up(mj(Bb - 12)), 70)
    s.mel('vc', 0, THEME[:5], 110, -12); P.hit('lo', 0, 1.2)
    for k in range(8): s.n('timp', 6 + k * .25, .25, 45, 60 + k * 8)
    for i in range(2, 11):
        r, q = PROG[(i - 2) % 8]; c = q(r); drive(s, P, i, r, c, True)
        if i >= 6: s.n('ch', i * 4, 4, up(c), 110)
        if i in (2, 6, 10): s.n('dr', i * 4, 2, 49, 115); P.hit('lo', i * 4, 1.3)
    s.mel('horn', 8, THEME, 118, -12); s.mel('lo', 24, THEME[11:], 115, 12)
    s.n('tbn', 40, 3, mn(D), 120); s.n('ch', 40, 3, up(mn(D)), 120)
    for i, (r, q) in enumerate([(G - 12, mj), (A - 12, mj), (D, mj), (D, mj)]):
        b = 44 + i * 4; c = q(r); d = 4 if i < 3 else 3
        s.n('lo', b, d, up(c), 90); s.n('cb', b, d, low(r), 85); s.n('ch', b, d, up(c), 75)
        if i < 3: arp(s, 'harp', b, up(c), 70)
    s.mel('horn', 44, [(71, 3), (69, 1), (69, 2), (73, 2), (74, 7)], 100, -12); s.mel('str', 44, [(71, 3), (69, 1), (69, 2), (73, 2), (74, 7)], 95, 12)
    P.hit('lo', 52, 1.0); s.n('timp', 52, 1, 50, 100)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 30]
    sf.write(f'{WORK}/trailer_m.wav', master(a), SR)

if __name__ == '__main__':
    for n in sys.argv[4:] or ['theme', 'calm', 'sad', 'cold', 'tense', 'battle', 'stasis', 'earth', 'home']: globals()[n]()
