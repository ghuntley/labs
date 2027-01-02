# Original score for Tomb of Annihilation, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/tomb-of-annihilation/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/tomb-of-annihilation'))
SF2, WORK = sys.argv[1], sys.argv[2]
os.makedirs(WORK, exist_ok=True)
SR, TPB = 44100, 480
PIANO, CELESTA, GLOCK, ORGAN, NYLON, VLN, VC, CB, TREM, PIZZ, HARP, TIMP, STR, SLOW, CHOIR, OOH, TPT, TBN, TUBA, MTRPT, HORN, BRASS, OBOE, EH, BSN, CLAR, FLUTE, PAD, WARM, SWEEP, BASS, SAW, TAIKO, UPRIGHT = \
    0, 8, 9, 19, 24, 40, 42, 43, 44, 45, 46, 47, 48, 49, 52, 53, 56, 57, 58, 59, 60, 61, 68, 69, 70, 71, 73, 91, 89, 95, 38, 81, 116, 32


def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


class Score:
    def __init__(s, bpm, bars, seed=1, meter=4):
        s.bpm, s.bars, s.m, s.ev, s.ch, s.R = bpm, bars, meter, [], {}, random.Random(seed)
    def inst(s, name, prog, vol=100, pan=64, rev=80):
        c = 9 if prog is None else len([k for k in s.ch.values() if k[0] != 9])
        if prog is not None and c >= 9: c += 1
        s.ch[name] = (c, prog, vol, pan, rev); return name
    def n(s, name, beat, dur, pitch, vel=80, hum=0.015):
        if isinstance(pitch, (list, tuple)):
            for p in pitch: s.n(name, beat, dur, p, vel, hum)
            return
        b = max(0, beat + s.R.uniform(-hum, hum)); v = int(max(1, min(127, vel + s.R.randint(-5, 5))))
        s.ev.append((b, dur, s.ch[name][0], int(pitch), v))
    def mel(s, name, beat, notes, vel=80, tr=0, leg=0.97, k=1):
        for p, d in notes:
            if p is not None: s.n(name, beat, d * k * leg, p + tr, vel)
            beat += d * k
        return beat
    @property
    def sec(s): return s.bars * s.m * 60 / s.bpm
    def render(s, name, loops=2, tail=5):
        tempo = int(60e6 / s.bpm); out = bytearray(b'\x00\xff\x51\x03' + tempo.to_bytes(3, 'big'))
        for c, prog, vol, pan, rev in s.ch.values():
            if prog is not None: out += bytes([0, 0xC0 | c, prog])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 12)): out += bytes([0, 0xB0 | c, cc, v])
        msgs, L = [], s.bars * s.m
        for l in range(loops):
            for b, d, c, p, v in s.ev:
                t0 = int((b + l * L) * TPB); t1 = max(t0 + 1, int((b + l * L + d) * TPB))
                msgs.append((t0, 1, bytes([0x90 | c, p, v]))); msgs.append((t1, 0, bytes([0x80 | c, p, 0])))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(int(tail * s.bpm / 60 * TPB)) + b'\xff\x2f\x00'
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
        open(mp, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-o', 'synth.reverb.room-size=0.9', '-o', 'synth.reverb.level=0.8', '-o', 'synth.reverb.damp=0.4', '-o', 'synth.polyphony=512', '-F', wp, SF2, mp], check=True)
        w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.0
        return a


rng = np.random.default_rng(3)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)


def drum(f0=60, dec=0.7, slap=0.5, seed=0):
    r = np.random.default_rng(seed); n = int(SR * dec * 2.5); t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.8 * np.exp(-t * 30))) / SR
    body = np.sin(ph) * np.exp(-t / dec * 2.2) + 0.5 * np.sin(ph * 1.59) * np.exp(-t / dec * 4)
    nz = r.standard_normal(n)
    return np.tanh((body + bp(nz, 150, 1800) * np.exp(-t * 28) * slap * 2 + lp(nz, 400) * np.exp(-t * 9) * 1.5) * 1.4)


def hall(x, sec=2.6, wet=0.2):
    n = int(SR * sec); t = np.arange(n) / SR; out = x.copy()
    for c in range(2):
        ir = lp(rng.standard_normal(n), 5000) * np.exp(-t * 6.9 / sec); ir[:int(SR * 0.02)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += fftconvolve(x[:, c], ir)[:len(x)] * wet
    return out


class Perc:
    def __init__(s, score, loops=2):
        s.s, s.loops = score, loops; s.buf = np.zeros((int(SR * (score.sec * loops + 6)), 2))
        s.kit = {'lo': drum(50, 1.0, 0.5, 1), 'mid': drum(90, 0.5, 0.8, 2), 'hi': drum(150, 0.25, 1.0, 3)}
        t = np.arange(int(SR * 1.5)) / SR
        s.kit['anvil'] = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) * g for f, d, g in ((1250, 5, 1), (1873, 7, .7), (2790, 9, .6), (3640, 12, .4))) * 0.3
    def hit(s, k, beat, g=1.0, pan=0.0):
        smp = s.kit[k]
        for l in range(s.loops):
            i = int((beat + l * s.s.bars * s.s.m) * 60 / s.s.bpm * SR); m = min(len(smp), len(s.buf) - i)
            s.buf[i:i + m, 0] += smp[:m] * g * (1 - pan); s.buf[i:i + m, 1] += smp[:m] * g * (1 + pan)


def add(a, b, g=1.0):
    n = max(len(a), len(b)); o = np.zeros((n, 2)); o[:len(a)] += a; o[:len(b)] += b * g; return o


def master(x, level=0.13):
    x = hp(x, 38); x = x - 0.3 * lp(x, 140) + 0.2 * bp(x, 700, 3500) + 0.6 * hp(x, 3000)
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * level
    return np.tanh(x * 1.2) / 1.2 * 1.2


def wav(path, a):
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()


LENS = {}
def loop_out(name, s, mix, level=0.12, kbps=56):
    # The second pass carries the first pass's tail, so it loops cleanly. Half a second of padding each side.
    n = int(round(s.sec * SR)); seg = mix[n:2 * n]
    seg = master(np.concatenate([seg, seg, seg]), level)[n:2 * n]; pad = SR // 2
    wav(f'{WORK}/{name}_m.wav', np.concatenate([seg[-pad:], seg, seg[:pad]]))
    os.makedirs(f'{GAME}/assets/audio', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{GAME}/assets/audio/{name}.mp3'], check=True)
    LENS[name] = round(n / SR, 4); print(name, LENS[name], flush=True)


mn = lambda r: [r, r + 3, r + 7]
mj = lambda r: [r, r + 4, r + 7]
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
C, D, E, F, G, A, Bb, B = 48, 50, 52, 53, 55, 57, 58, 59

BOX, VIB, MAR, BELLS, CRYSTAL, HALO, ENG = 10, 11, 12, 14, 98, 94, 69
Eb, Ab, Fs = 51, 56, 54


def ens(s, *names):
    K = {'str': (STR, 100, 50), 'slow': (SLOW, 100, 78), 'trem': (TREM, 90, 40), 'cb': (CB, 105, 70), 'vc': (VC, 105, 80), 'vln': (VLN, 100, 45), 'ch': (CHOIR, 95, 64), 'ooh': (OOH, 90, 64),
         'horn': (HORN, 105, 55), 'tbn': (TBN, 100, 75), 'harp': (HARP, 100, 35), 'timp': (TIMP, 105, 64), 'pno': (PIANO, 105, 60), 'fl': (FLUTE, 95, 70), 'dr': (None, 100, 64),
         'cel': (CELESTA, 95, 85), 'glock': (GLOCK, 80, 90), 'cl': (CLAR, 95, 50), 'ob': (OBOE, 90, 70), 'bsn': (BSN, 95, 60), 'pizz': (PIZZ, 105, 45), 'gtr': (NYLON, 100, 40),
         'pad': (WARM, 85, 64), 'sw': (SWEEP, 80, 64), 'halo': (HALO, 85, 64), 'box': (BOX, 90, 80), 'vib': (VIB, 90, 40), 'mar': (MAR, 100, 60), 'bells': (BELLS, 80, 70), 'eng': (ENG, 95, 60), 'cry': (CRYSTAL, 75, 90), 'kal': (108, 105, 80), 'pan': (75, 95, 55), 'shak': (77, 90, 70), 'steel': (114, 80, 85), 'tpt': (TPT, 95, 70), 'brass': (BRASS, 95, 64), 'tuba': (TUBA, 100, 64), 'xylo': (13, 85, 40), 'org': (ORGAN, 80, 64), 'taiko': (TAIKO, 110, 64), 'bass': (UPRIGHT, 105, 64), 'dul': (15, 90, 40)}
    for n in names: s.inst(n, *K[n])
    return s


# The expedition theme in D minor: a rising fifth that climbs and falls back. Eight bars.
THEME = [(62, 1), (69, 2), (67, .5), (69, .5), (72, 3), (70, 1), (69, 1.5), (65, .5), (67, 1), (69, 1), (64, 4),
         (62, 1), (69, 2), (72, .5), (74, .5), (77, 3), (76, 1), (74, 1), (70, 1), (69, 1), (61, 1), (62, 3), (None, 1)]
CH = [(D, mn), (Bb - 12, mj), (F - 12, mj), (C, mj), (D, mn), (Bb - 12, mj), (A - 12, mj), (D, mn)]
THEME2 = [(77, 2), (79, 1), (81, 1), (79, 3), (76, 1), (74, 1.5), (76, .5), (77, 1), (74, 1), (72, 4),
          (74, 2), (77, 1), (82, 1), (81, 3), (77, 1), (79, 1), (76, 1), (73, 1), (76, 1), (76, 3), (None, 1)]
CH2 = [(F - 12, mj), (C, mj), (Bb - 12, mj), (F - 12, mj), (G - 12, mn), (D, mn), (A - 12, mj), (A - 12, mj)]
# the same climb in a major key, for the homecoming
MAJOR = [(65, 1), (72, 2), (70, .5), (72, .5), (74, 3), (72, 1), (77, 1.5), (76, .5), (74, 1), (72, 1), (67, 4),
         (65, 1), (72, 2), (74, .5), (76, .5), (77, 3), (79, 1), (77, 1), (74, 1), (70, 1), (76, 1), (77, 3), (None, 1)]
MCH = [(F - 12, mj), (Bb - 12, mj), (D, mn), (C, mj), (F - 12, mj), (D, mn), (C, mj), (F - 12, mj)]


def after(m, beat):
    t = 0
    for i, (_, d) in enumerate(m):
        if t >= beat: return m[i:]
        t += d


def before(m, beat): return m[:len(m) - len(after(m, beat))]


def arp(s, inst, beat, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), length=4, ring=1.8):
    for i in range(int(round(length / step))):
        k = pat[i % len(pat)]
        if k is None: continue
        s.n(inst, beat + i * step, max(step * ring, .2), c[k % len(c)] + 12 * (k // len(c)), vel + (8 if i == 0 else 0))


def groove(s, beat, pat, vel=70, step=.5):
    """pat: {drum: 'x..o..x.'}"""
    for d, p in pat.items():
        for i, ch in enumerate(p):
            if ch != '.': s.n('dr', beat + i * step, .25, d, vel + {'x': 15, 'o': -10, '-': -28}[ch])


HANDS = {64: 'x..x..x.', 62: '..o..o..', 63: '.o....ox', 70: 'o-o-o-o-'}


def theme():
    s = ens(Score(84, 16, 1), 'str', 'slow', 'cb', 'vc', 'ch', 'ooh', 'horn', 'tbn', 'harp', 'mar', 'pan', 'timp', 'dr')
    P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c, big = i * 4, q(r), i >= 8
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, up(c), 72 if big else 55)
        arp(s, 'mar', b, up(c), 62, .5, (0, 2, 3, 2, 4, 2, 3, 1))
        s.n('ch' if big else 'ooh', b, 4, up(c), 70 if big else 48)
        groove(s, b, HANDS if big else {64: 'x..o..o.', 70: '-.-.-.-.'}, 70 if big else 55)
        for k in ((0, 1.5, 3) if big else (0,)): P.hit('lo', b + k, .9 if big else .5)
        if i % 4 == 3:
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 45, 40 + k * 8)
        if big: s.n('tbn', b, 3.5, c[:2], 62); arp(s, 'harp', b, up(c, 12), 50, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    s.mel('pan', 0, THEME, 80, 12); s.mel('vc', 16, after(THEME, 16), 65, -12)
    s.mel('str', 32, THEME2, 92); s.mel('horn', 32, THEME2, 85, -12); s.n('dr', 32, 2, 49, 80)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .3), 3, .25))


def port():
    s = ens(Score(108, 24, 2), 'mar', 'kal', 'gtr', 'bass', 'fl', 'steel', 'pizz', 'dr', 'slow')
    prog = [(G - 12, mj), (E, mn), (C, mj), (D, mj), (G - 12, mj), (B - 12, mn), (C, mj), (D, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        arp(s, 'mar', b, up(c), 70, .5, (0, 2, 3, None, 2, 4, 3, None))
        arp(s, 'kal', b, up(c, 24), 55, .5, (None, 1, None, 2, 0, None, 1, 2))
        for k in (0, 1.5, 2.5): s.n('bass', b + k, .9, low(r) + (7 if k == 2.5 else 0), 80)
        for k in (.5, 1.5, 2.5, 3.5): s.n('gtr', b + k, .3, up(c), 50)
        groove(s, b, {64: 'x..o..x.', 63: '..o..o.o', 62: '.o..o...', 70: 'oooooooo', 75: 'x..x..x.' if i >= 8 else '........'}, 62)
        if i >= 16: s.n('slow', b, 4, up(c), 40)
    m = [(74, 1), (71, .5), (74, .5), (76, 1), (74, 1), (71, 1.5), (67, .5), (71, 2), (72, 1), (76, .5), (79, .5), (76, 1), (72, 1), (74, 3), (None, 1),
         (79, 1), (78, .5), (76, .5), (74, 1), (71, 1), (74, 1.5), (71, .5), (66, 2), (67, .5), (69, .5), (72, 1), (76, 1), (74, 1), (74, 3), (None, 1)]
    s.mel('fl', 0, m, 72); s.mel('steel', 32, m, 70); s.mel('fl', 64, m, 70); s.mel('pizz', 64, m, 70, -12)
    loop_out('port', s, hall(s.render('port'), 1.8, .15), .11)


def jungle():
    s = ens(Score(72, 16, 3), 'mar', 'kal', 'pan', 'slow', 'cb', 'vc', 'dr', 'harp', 'ooh')
    prog = [(E, mn), (E, mn), (A - 12, mj), (E, mn), (C, mj), (D, mj), (E, mn), (E, mn)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 60); s.n('slow', b, 4, c, 45)
        arp(s, 'mar', b, up(c), 55, .5, (0, None, 2, 3, None, 2, 4, None) if i % 2 else (0, 2, None, 3, 2, None, 1, None))
        if i >= 4: arp(s, 'kal', b, up(c, 24), 45, .75, (0, 2, 1, 3, 2), 3.75)
        groove(s, b, {64: 'x.....o.', 63: '...o...-', 70: '-o-o-o-o', 77: '......o.' if i % 2 else '...o....'}, 55)
        if i >= 8: s.n('ooh', b, 4, up(c), 40)
    m = [(None, 2), (71, 1), (74, 1), (76, 3), (74, 1), (73, 2), (69, 2), (71, 4), (72, 1.5), (74, .5), (76, 2), (78, 2), (74, 2), (76, 6), (None, 2)]
    s.mel('pan', 0, m, 68); s.mel('vc', 32, m, 60, -12); s.mel('pan', 48, after(m, 16), 60, 12)
    loop_out('jungle', s, hall(s.render('jungle'), 2.8, .28), .1)


def ruins():
    s = ens(Score(66, 12, 4), 'shak', 'slow', 'cb', 'harp', 'ch', 'timp', 'eng', 'dul')
    prog = [(A - 12, mn), (Bb - 12, mj), (A - 12, mn), (G - 12, mn), (F - 12, mj), (E - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, 33 if i % 2 == 0 else low(r) - 12 if low(r) > 40 else low(r), 70); s.n('slow', b, 4, up(c), 50)
        arp(s, 'dul', b, up(c), 50, .5, (0, None, 2, None, 3, 2, None, 1))
        if i % 3 == 0: s.n('timp', b, 1, 45, 60); s.n('timp', b + .75, 1, 45, 45)
        if i >= 6: s.n('ch', b, 4, up(c), 50)
    m = [(69, 2), (70, 1), (69, 1), (74, 3), (70, 1), (72, 2), (69, 2), (67, 3), (None, 1), (65, 1), (69, 1), (72, 2), (71, 2), (68, 2)]
    s.mel('shak', 0, m, 70); s.mel('eng', 24, m, 68, -12); s.mel('shak', 32, after(m, 8), 58)
    loop_out('ruins', s, hall(s.render('ruins'), 3.4, .3), .1)


def fight():
    s = ens(Score(132, 24, 5), 'str', 'slow', 'cb', 'horn', 'tbn', 'brass', 'ch', 'mar', 'timp', 'dr', 'tpt')
    P = Perc(s)
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (C, mj), (D, mn), (F - 12, mj), (G - 12, mn), (A - 12, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8): s.n('str', b + k * .5, .3, (r if k % 3 else r + 12) + (7 if k in (2, 5) else 0), 95 if k in (0, 3, 6) else 70)
        for k in (0, 1.5, 3): s.n('cb', b + k, .8, low(r), 95); P.hit('lo', b + k, 1.0)
        for k in (.5, 1, 2, 2.5, 3.5): P.hit('mid', b + k, .6, .3 if k % 1 else -.3)
        arp(s, 'mar', b, up(c), 70, .25, (0, 2, 3, 2))
        groove(s, b, {64: 'x.xo.xx.', 63: '.o..o..o', 70: 'oooooooo'}, 80)
        if i % 2 == 0: s.n('tbn', b, .6, c, 95); s.n('tbn', b + 1.5, .6, c, 90)
        if i >= 8: s.n('ch', b, 4, up(c), 75)
        if i % 8 == 0: s.n('dr', b, 2, 49, 90)
        if i % 8 == 7:
            for k in range(8): P.hit('hi' if k < 4 else 'mid', b + 2 + k * .25, .5 + k * .07)
    m = [(62, 1.5), (65, 1.5), (69, 1), (67, 3), (65, 1), (65, 1.5), (70, 1.5), (74, 1), (72, 3), (None, 1), (74, 1.5), (72, 1.5), (69, 1), (72, 3), (69, 1), (70, 1.5), (67, 1.5), (70, 1), (69, 4)]
    s.mel('horn', 0, m, 95, -12); s.mel('slow', 32, m, 100, 12); s.mel('horn', 32, m, 95); s.mel('tpt', 64, m, 90); s.mel('slow', 64, m, 100, 12); s.mel('brass', 64, m, 80, -12)
    loop_out('fight', s, hall(add(s.render('fight'), P.buf, .35), 2, .18), .13)


def boss():
    s = ens(Score(120, 24, 6), 'str', 'trem', 'cb', 'ch', 'ooh', 'horn', 'tbn', 'tuba', 'org', 'timp', 'dr', 'bells', 'brass')
    P = Perc(s)
    prog = [(C, mn), (C, mn), (Ab - 12, mj), (G - 12, mj), (C, mn), (Eb, mj), (F - 12, mn), (G - 12, mj)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(12): s.n('str', b + k / 3, .25, r + (0, 0, 12, 0, 7, 12)[k % 6], 95 if k % 3 == 0 else 68)
        s.n('cb', b, 4, low(r) - 12 if low(r) >= 45 else low(r), 100); s.n('ch', b, 4, up(c), 95); s.n('org', b, 4, c, 55)
        for k in (0, 1, 1.67, 2, 3, 3.33): P.hit('lo' if k in (0, 2) else 'mid', b + k, 1.0 if k in (0, 2) else .7)
        s.n('tbn', b, 1.5, c[:2], 95); s.n('tbn', b + 2.67, 1, c[:2], 85)
        if i % 4 == 0: s.n('bells', b, 4, 60, 80); s.n('dr', b, 2, 49, 95)
        if i % 4 == 3:
            for k in range(12): s.n('timp', b + k / 3, .3, 43, 50 + k * 6)
    m = [(60, 2), (67, 2), (68, 1), (67, 1), (63, 2), (63, 2), (68, 2), (67, 4), (72, 2), (70, 1), (67, 1), (70, 3), (67, 1), (68, 2), (65, 2), (62, 4)]
    s.mel('horn', 0, m, 105); s.mel('ooh', 32, m, 110, 12); s.mel('horn', 32, m, 105); s.mel('trem', 64, m, 110, 12); s.mel('brass', 64, m, 100); s.mel('tuba', 64, m, 90, -24)
    loop_out('boss', s, hall(add(s.render('boss'), P.buf, .4), 2.6, .22), .14)


def camp():
    s = ens(Score(78, 16, 7, 3), 'gtr', 'cl', 'vc', 'slow', 'kal', 'fl')
    prog = [(D, mj), (B - 12, mn), (G - 12, mj), (A - 12, mj), (D, mj), (Fs, mn), (G - 12, mj), (A - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('gtr', b, 3, low(r), 65); arp(s, 'gtr', b, up(c), 55, .5, (0, 2, 3, 4, 3, 2), 3)
        s.n('slow', b, 3, up(c), 38 if i < 8 else 48)
        if i >= 8: s.n('kal', b + 1.5, 1, c[2] + 24, 40)
    m = [(66, 2), (69, 1), (74, 3), (71, 1), (69, 1), (67, 1), (69, 3), (69, 2), (74, 1), (73, 2), (69, 1), (71, 2), (67, 1), (64, 3)]
    s.mel('cl', 0, m, 64); s.mel('fl', 24, m, 62, 12); s.mel('vc', 24, [(54, 3), (54, 3), (55, 3), (52, 3), (54, 3), (57, 3), (55, 3), (57, 3)], 55)
    loop_out('camp', s, hall(s.render('camp'), 2.2, .2), .1)


def love():
    s = ens(Score(68, 16, 8, 3), 'pno', 'harp', 'slow', 'vc', 'vln', 'ooh', 'cel')
    prog = [(Eb, mj), (C, mn), (Ab - 12, mj), (Bb - 12, mj), (G - 12, mn), (C, mn), (Ab - 12, mj), (Bb - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('pno', b, 3, low(r), 55); arp(s, 'harp', b, up(c), 50, .5, (0, 2, 3, 4, 5, 3), 3)
        s.n('slow', b, 3, up(c), 50 if i < 8 else 65)
        if i >= 8: s.n('ooh', b, 3, up(c), 45)
    m = [(70, 2), (75, 1), (75, 2), (74, 1), (72, 1), (75, 1), (80, 1), (77, 3), (74, 2), (70, 1), (72, 2), (75, 1), (77, 1), (75, 1), (72, 1), (74, 3)]
    s.mel('pno', 0, m, 68); s.mel('vln', 24, m, 72); s.mel('vc', 24, m, 60, -12)
    loop_out('love', s, hall(s.render('love'), 2.8, .25), .1)


def omu():
    s = ens(Score(80, 16, 9), 'slow', 'str', 'cb', 'ch', 'horn', 'tbn', 'mar', 'shak', 'timp', 'dr')
    P = Perc(s)
    prog = [(E, mn), (F - 12, mj), (E, mn), (D, mn), (C, mj), (D, mj), (F - 12, mj), (E, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, up(c), 58); s.n('ch', b, 4, c, 55)
        arp(s, 'mar', b, up(c), 58, .5, (0, 0, 2, 0, 3, 0, 2, 1))
        P.hit('lo', b, .8); P.hit('mid', b + 1.5, .5); P.hit('lo', b + 2.5, .6)
        groove(s, b, {64: 'x..o.x..', 70: 'o-o-o-o-', 62: '......o.'}, 60)
        if i >= 8: s.n('tbn', b, 4, low(r) + 12, 60)
    m = [(64, 2), (65, 1), (67, 1), (69, 3), (65, 1), (67, 2), (64, 2), (65, 3), (None, 1), (67, 2), (72, 2), (74, 2), (69, 2), (72, 2), (69, 2), (68, 4)]
    s.mel('shak', 0, m, 72, 12); s.mel('horn', 32, m, 85); s.mel('str', 32, m, 80, 12)
    loop_out('omu', s, hall(add(s.render('omu'), P.buf, .3), 3, .25), .11)


def tomb():
    s = ens(Score(56, 12, 10), 'cb', 'trem', 'slow', 'ch', 'pno', 'bells', 'bsn', 'sw', 'timp', 'cel')
    prog = [(C, mn), (C, mn), (49, mj), (C, mn), (Ab - 12, mj), (Fs, mn)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, 36, 75); s.n('sw', b, 4, c, 50); s.n('trem', b, 4, up(c, 24)[1:], 32)
        if i % 2 == 0: s.n('ch', b, 7, c, 50)
        if i % 3 == 0: s.n('bells', b, 4, 60, 55); s.n('timp', b, 1, 36, 60); s.n('timp', b + .6, 1, 36, 45)
        for k, o in ((1, 0), (2.5, 2), (3, 1)):
            if s.R.random() < .7: s.n('pno', b + k, 2, c[o] + 24, 45)
    m = [(60, 2), (63, 1), (61, 1), (60, 4), (None, 4), (60, 2), (66, 2), (68, 3), (67, 1), (66, 4)]
    s.mel('bsn', 0, m, 65, -12); s.mel('slow', 24, m, 62, 12); s.mel('cel', 24, m, 45, 24)
    loop_out('tomb', s, hall(s.render('tomb'), 4, .35), .09)


def fane():
    s = ens(Score(88, 16, 11), 'pizz', 'cb', 'slow', 'eng', 'dul', 'ooh', 'dr', 'cl', 'mar')
    prog = [(D, mn), (Eb, mj), (D, mn), (C, mn)] * 4
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 65); s.n('slow', b, 4, c, 45)
        arp(s, 'pizz', b, c, 75, .5, (0, None, 3, 2, None, 1, 0, None))
        arp(s, 'dul', b, up(c), 45, .5, (None, 2, None, None, 3, None, None, 4))
        groove(s, b, {64: 'x..x....', 63: '.....o.o', 70: '-o-o-o-o', 54: '....o...'}, 60)
        if i >= 8: s.n('ooh', b, 4, up(c), 45)
    m = [(69, 1.5), (70, .5), (69, 1), (66, 1), (67, 3), (63, 1), (62, 1), (66, 1), (69, 2), (67, 4), (74, 1.5), (75, .5), (74, 1), (70, 1), (70, 2), (67, 2), (69, 1), (66, 1), (62, 2), (63, 4)]
    s.mel('eng', 0, m, 70); s.mel('cl', 32, m, 70); s.mel('eng', 48, after(m, 16), 55, -12)
    loop_out('fane', s, hall(s.render('fane'), 2.6, .25), .1)


def race():
    s = ens(Score(144, 24, 12), 'mar', 'xylo', 'str', 'bass', 'horn', 'tpt', 'fl', 'dr', 'slow', 'pizz')
    P = Perc(s)
    prog = [(A - 12, mn), (F - 12, mj), (C, mj), (G - 12, mj)] * 6
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        arp(s, 'mar', b, up(c), 80, .25, (0, 2, 3, 4, 3, 2, 1, 2))
        for k in range(8): s.n('bass', b + k * .5, .4, low(r) + (12 if k % 2 else 0), 85)
        groove(s, b, {64: 'x.xx.xx.', 63: '.o..o..o', 62: '..o...o.', 70: 'oooooooo', 36: 'x...x...'}, 85)
        P.hit('lo', b, .8); P.hit('lo', b + 2.5, .6)
        s.n('slow', b, 4, up(c), 60)
        if i % 8 == 0: s.n('dr', b, 2, 49, 90)
    m = [(69, .5), (72, .5), (76, 1), (74, .5), (72, .5), (76, 1), (77, 1.5), (76, .5), (72, 2), (72, .5), (76, .5), (79, 1), (76, 1), (79, 1), (79, 1.5), (77, .5), (74, 2)]
    s.mel('fl', 0, m, 85); s.mel('xylo', 16, m, 80); s.mel('horn', 16, m, 90, -12); s.mel('str', 32, m, 95); s.mel('tpt', 48, m, 90); s.mel('str', 48, m, 95, 12)
    s.mel('fl', 64, m, 85, 12); s.mel('horn', 64, m, 95, -12); s.mel('tpt', 80, m, 95); s.mel('str', 80, m, 100, 12)
    loop_out('race', s, hall(add(s.render('race'), P.buf, .3), 1.6, .15), .13)


def finale():
    s = ens(Score(80, 16, 13), 'str', 'slow', 'cb', 'ch', 'horn', 'tpt', 'harp', 'mar', 'timp', 'fl', 'glock', 'dr')
    for i, (r, q) in enumerate(MCH * 2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 75); s.n('slow', b, 4, up(c), 60 + (15 if i >= 8 else 0)); arp(s, 'harp', b, up(c), 60)
        arp(s, 'mar', b, up(c), 55, .5, (0, 2, 3, 2, 4, 2, 3, 1))
        if i >= 8: s.n('ch', b, 4, up(c), 75); s.n('timp', b, 1, low(r) + 12 if low(r) < 40 else low(r), 75); groove(s, b, HANDS, 60)
    s.mel('fl', 0, MAJOR, 80, 12); s.mel('str', 32, MAJOR, 95, 12); s.mel('horn', 32, MAJOR, 90); s.mel('glock', 32, MAJOR, 50, 24); s.n('dr', 32, 2, 49, 80)
    loop_out('finale', s, hall(s.render('finale'), 3, .25))


def trailer():
    """Thirty seconds: mystery, the city, the charge, the tomb and a last chord."""
    s = ens(Score(120, 15, 14), 'str', 'slow', 'cb', 'ch', 'horn', 'tbn', 'tpt', 'mar', 'timp', 'dr', 'pan', 'harp', 'org')
    P = Perc(s, 1)
    prog = [(D, mn), (Bb - 12, mj), (F - 12, mj), (C, mj), (D, mn), (Bb - 12, mj), (G - 12, mn), (A - 12, mj), (D, mn), (Bb - 12, mj), (F - 12, mj), (C, mj), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 80 + i * 3); s.n('slow', b, 4, up(c), 60 + i * 4)
        arp(s, 'mar', b, up(c), 75, .5 if i < 4 else .25, (0, 2, 3, 2, 4, 2, 3, 1))
        if i >= 2: groove(s, b, HANDS, 75 + i * 2)
        if i >= 4:
            for k in range(8): s.n('str', b + k * .5, .3, r + (0, 0, 12, 0, 0, 12, 7, 12)[k % 8], 95)
            for k in (0, 1.5, 3): P.hit('lo', b + k, 1.1)
            for k in (.5, 1, 2, 2.5, 3.5): P.hit('mid', b + k, .7)
            s.n('tbn', b, 1.2, c, 100)
        if i >= 8: s.n('ch', b, 4, up(c), 105)
        if i in (4, 8): s.n('dr', b, 2, 49, 110)
        if i in (3, 7, 12):
            for k in range(16): P.hit('hi' if k < 8 else 'mid', b + k * .25, .3 + k * .06)
    s.mel('pan', 0, before(THEME, 16), 90, 12); s.mel('horn', 16, after(THEME, 16), 105)
    s.mel('tpt', 32, [(74, 1), (81, 2), (79, .5), (81, .5), (82, 3), (81, 1), (81, 1.5), (77, .5), (79, 1), (81, 1), (79, 4), (81, 4)], 105)
    s.mel('horn', 32, [(62, 1), (69, 2), (67, .5), (69, .5), (70, 3), (69, 1), (69, 1.5), (65, .5), (67, 1), (69, 1), (67, 4), (69, 4)], 110)
    c = mj(D)
    s.n('slow', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('horn', 52, 7, up(c), 115); s.n('tbn', 52, 7, c, 115); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 125); P.hit('lo', 52, 1.5)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 38, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'port', 'jungle', 'ruins', 'fight', 'boss', 'camp', 'love', 'omu', 'tomb', 'fane', 'race', 'finale']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/tomb-of-annihilation/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
