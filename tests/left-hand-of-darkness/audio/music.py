# Original score for The Left Hand of Darkness, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/left-hand-of-darkness/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/left-hand-of-darkness'))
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
def loop_out(name, s, mix, level=0.12, kbps=64):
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

sus = lambda r: [r, r + 2, r + 7]
fif = lambda r: [r, r + 7, r + 12]
MARIMBA, XYLO, VIBES, REC, SHAK, OCAR, DULC, KOTO, TUBULAR, BOWED, GLASS, STRINGS2, FIDDLE = 12, 13, 11, 74, 77, 79, 15, 107, 14, 92, 98, 49, 110

# Tormer's Lay: a rising fourth and a falling second, in E dorian. Light and darkness answer each other.
LAY = [(64, 1.5), (69, .5), (71, 2), (73, 1), (71, 1), (69, 2), (67, 1.5), (66, .5), (64, 2), (66, 3), (None, 1),
       (64, 1.5), (69, .5), (71, 1), (74, 1), (76, 2), (74, 1), (73, 1), (71, 1.5), (69, .5), (67, 1), (66, 1), (64, 3), (None, 1)]
LAYCH = [(52, mn), (57, mj), (48, mj), (50, mj), (52, mn), (48, mj), (55, mj), (52, sus)]
ANSWER = [(71, 2), (76, 2), (78, 1.5), (76, .5), (74, 2), (76, 2), (73, 2), (71, 4), (74, 2), (76, 1), (79, 1), (78, 2), (76, 2), (74, 1), (73, 1), (71, 1), (69, 1), (71, 4)]
ANSCH = [(55, mj), (50, mj), (57, mj), (52, mn), (47, mn), (50, mj), (57, mj), (47, sus)]


def band(s, *extra):
    for a in (('str', STR, 100, 50), ('slow', SLOW, 100, 78), ('trem', TREM, 85, 40), ('cb', CB, 100, 70), ('vc', VC, 105, 80), ('vln', VLN, 100, 45), ('ooh', OOH, 90, 64),
              ('horn', HORN, 100, 55), ('harp', HARP, 100, 35), ('fl', FLUTE, 95, 70), ('dr', None, 100, 64)) + extra: s.inst(*a)
    return s


def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
    tones = c + up(c) + up(c, 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)


def blocks(s, b, pat, vel=60, step=.5):
    """Bone and wood blocks."""
    for k, ch in enumerate(pat):
        if ch != '.': s.n('dr', b + k * step, .2, {'x': 76, 'o': 77, 'c': 75, 't': 41, 'h': 64, 'l': 61}[ch], vel + (12 if k == 0 else 0))


def theme():
    s = band(Score(68, 16, 11), ('ch', CHOIR, 95, 64), ('timp', TIMP, 100, 64), ('tbn', TBN, 95, 75)); P = Perc(s)
    for i, (r, q) in enumerate(LAYCH + ANSCH):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r) - (12 if r >= 52 else 0), 78); s.n('slow', b, 4, c, 60 + (14 if i >= 8 else 0)); arp(s, 'harp', b, up(c), 50, .5, (0, 2, 3, 4, 3, 2, 4, 5))
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 52 + i * 2)
        if i % 4 == 0: P.hit('lo', b, .5); s.n('timp', b, 1, 40, 70)
        if i >= 8: P.hit('mid', b + 2.5, .3, .3); P.hit('lo', b, .35)
    s.mel('vc', 0, LAY, 82, -12); s.mel('fl', 16, LAY[12:], 58, 12)
    s.mel('str', 32, ANSWER, 88); s.mel('horn', 32, ANSWER, 72, -12); s.mel('vln', 48, ANSWER[8:], 60, 12)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .3), 3, .25))


def court():
    """The parade: gossiwors, blocks and flutes in a lopsided stride."""
    s = band(Score(96, 20, 12), ('tbn', TBN, 100, 75), ('tuba', TUBA, 95, 64), ('rec', REC, 95, 80), ('timp', TIMP, 100, 64), ('bell', TUBULAR, 80, 40)); P = Perc(s)
    prog = [(52, fif), (52, fif), (50, mj), (52, fif), (55, mj), (57, mj), (50, mj), (52, fif), (52, mn), (57, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        blocks(s, b, 'x.ox.xo.', 62); blocks(s, b + .25, '..c...c.', 40)
        P.hit('lo', b, .6); P.hit('mid', b + 1.5, .4, -.3); P.hit('mid', b + 3, .45, .3)
        s.n('tuba', b, 1.4, low(r) - 12 if r >= 52 else r - 12, 80); s.n('tuba', b + 1.5, 1, low(r) - 12 if r >= 52 else r - 12, 65); s.n('tuba', b + 3, .9, r - 5 - (12 if r >= 52 else 0), 70)
        s.n('slow', b, 4, c, 55)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .6 if k else 1.2, [c[0], c[2]], 68)
        if i % 4 == 0: s.n('bell', b, 3, 64, 55)
    fan = [(64, 1.5), (71, .5), (71, 1), (69, 1), (71, 3), (None, 1), (74, 1.5), (73, .5), (71, 1), (69, 1), (71, 4)]
    s.mel('horn', 0, fan, 88, -12)
    s.mel('rec', 16, [(76, .5), (78, .5), (79, 1), (78, .5), (76, .5), (74, 1), (73, 1), (76, 1), (81, 2), (78, .5), (76, .5), (74, 1), (78, 2), (76, 3), (None, 1)], 75)
    s.mel('horn', 32, LAY, 90, -12); s.mel('str', 32, LAY, 72); s.mel('fl', 48, LAY[12:], 65, 12)
    s.mel('horn', 64, fan, 92, -12); s.mel('rec', 64, fan, 60, 12)
    loop_out('court', s, hall(add(s.render('court'), P.buf, .35), 2.4, .2))


def hearth():
    s = Score(62, 12, 13)
    for a in (('gtr', NYLON, 110, 50), ('vc', VC, 100, 78), ('slow', SLOW, 85, 60), ('cl', CLAR, 95, 70), ('pno', PIANO, 95, 55)): s.inst(*a)
    prog = [(55, mj), (52, mn), (48, mj), (50, mj), (55, mj), (47, mn), (48, mj), (50, sus), (52, mn), (48, mj), (45, mn), (50, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('gtr', b, 4, r - 12 if r > 45 else r, 62); arp(s, 'gtr', b, c, 50, .5, (2, 3, 4, 5, 4, 3, 2, 3))
        s.n('slow', b, 4, up(c), 38 if i < 4 else 50)
    s.mel('cl', 0, [(71, 2), (74, 1), (72, 1), (71, 3), (67, 1), (67, 1.5), (69, .5), (72, 2), (69, 4)], 64)
    s.mel('vc', 16, [(55, 1.5), (59, .5), (62, 2), (62, 1), (61, 1), (59, 2), (60, 1.5), (64, .5), (67, 2), (66, 4)], 76)
    s.mel('pno', 32, [(71, 2), (76, 2), (76, 1.5), (74, .5), (72, 2), (72, 2), (71, 1), (69, 1), (69, 4)], 62)
    s.mel('vc', 32, [(52, 4), (52, 4), (52, 4), (54, 4)], 60)
    loop_out('hearth', s, hall(s.render('hearth'), 2.4, .22), .1)


def intrigue():
    s = Score(84, 16, 14)
    for a in (('pz', PIZZ, 110, 45), ('cb', CB, 95, 64), ('slow', SLOW, 90, 75), ('bsn', BSN, 100, 70), ('cl', CLAR, 95, 50), ('mar', MARIMBA, 90, 85), ('vc', VC, 95, 60), ('dr', None, 80, 64)): s.inst(*a)
    prog = [(52, mn), (52, mn), (53, mj), (52, mn), (48, mj), (47, mj), (52, mn), (47, sus)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k, j in ((0, 0), (1, 2), (1.5, 3), (2.5, 2), (3, 4), (3.5, 1)): s.n('pz', b + k, .4, (c + up(c))[j], 75 if k == 0 else 60)
        s.n('cb', b, 4, low(r) - (12 if r >= 52 else 0), 60); s.n('slow', b, 4, [c[0] + 12, c[2] + 12], 45)
        blocks(s, b, '..c...c.', 35)
        if i >= 8: arp(s, 'mar', b, up(c), 40, 1, (0, 2, 1, 3))
    s.mel('bsn', 8, [(53, 1.5), (57, .5), (60, 2), (59, 3), (None, 1), (55, 1), (60, 1), (64, 1.5), (62, .5), (63, 3), (None, 1)], 72)
    s.mel('cl', 32, [(71, 1.5), (72, .5), (71, 2), (67, 1), (66, 1), (64, 2), (65, 1.5), (69, .5), (72, 2), (71, 4), (72, 2), (76, 2), (75, 2), (71, 2), (67, 1), (71, 1), (76, 2), (75, 3), (None, 1)], 66)
    s.mel('vc', 48, [(48, 4), (47, 4), (52, 4), (47, 4)], 60)
    loop_out('intrigue', s, hall(s.render('intrigue'), 2.2, .2), .1)


def dread():
    s = Score(58, 12, 15); P = Perc(s)
    for a in (('cb', CB, 110, 64), ('trem', TREM, 90, 40), ('slow', SLOW, 100, 80), ('ch', CHOIR, 85, 64), ('tbn', TBN, 90, 70), ('sw', SWEEP, 80, 64), ('vc', VC, 100, 80), ('bell', TUBULAR, 75, 40), ('harp', HARP, 90, 50)): s.inst(*a)
    prog = [(52, fif), (52, mn), (53, mj), (52, fif), (48, mj), (46, mj), (52, mn), (47, mj), (52, mn), (53, mj), (45, mn), (47, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, r - 12, 85); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 60)
        s.n('trem', b, 4, [c[1] + 24, c[2] + 24 + (1 if i % 3 == 2 else 0)], 36)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 50); P.hit('lo', b, .6)
        if i % 4 == 0: s.n('bell', b, 4, 64, 50)
        if i >= 4: s.n('ch', b, 4, up(c), 46)
        for k, p in ((0, 0), (1.5, 2), (2.5, 1)): s.n('harp', b + k, 1.5, c[p] + 24, 48)
    s.mel('tbn', 16, [(48, 3), (None, 1), (46, 3), (None, 1), (52, 4), (47, 4)], 60)
    s.mel('vc', 32, [(64, 3), (65, 1), (65, 2), (64, 2), (60, 4), (59, 4)], 70)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .35), 3.5, .3), .11)


def tale():
    """A hearth-tale: fiddle, dulcimer and a hand drum in three."""
    s = Score(84, 24, 16, meter=3)
    for a in (('fid', FIDDLE, 95, 70), ('dul', DULC, 100, 45), ('harp', HARP, 95, 55), ('rec', REC, 95, 80), ('vc', VC, 95, 60), ('slow', SLOW, 80, 64), ('dr', None, 90, 64)): s.inst(*a)
    prog = [(50, mn), (50, mn), (48, mj), (50, mn), (53, mj), (48, mj), (55, mj), (50, mn)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('vc', b, 3, r - 12 if r > 45 else r, 55); arp(s, 'harp', b, c, 55, .5, (0, 2, 3, 4, 3, 2), 3)
        s.n('dr', b, .3, 64, 60); s.n('dr', b + 2, .3, 60, 40); s.n('dr', b + 2.5, .3, 77, 30)
        if i >= 8: s.n('slow', b, 3, up(c), 42)
        if i >= 16: arp(s, 'dul', b, up(c), 45, 1, (0, 2, 1), 3)
    m = [(74, 1.5), (76, .5), (77, 1), (76, 1), (74, 1), (69, 1), (72, 1.5), (74, .5), (76, 1), (74, 3), (77, 1.5), (79, .5), (81, 1), (79, 1), (76, 1), (72, 1), (74, 1), (71, 1), (67, 1), (69, 2), (None, 1)]
    m2 = [(81, 2), (79, 1), (77, 1), (76, 1), (74, 1), (76, 1.5), (77, .5), (79, 1), (77, 2), (74, 1), (72, 1), (77, 1), (81, 1), (79, 2), (76, 1), (74, 1), (79, 1), (83, 1), (81, 3)]
    s.mel('rec', 0, m, 72); s.mel('fid', 24, m2, 72); s.mel('fid', 48, m, 74); s.mel('rec', 48, m, 55, 12)
    loop_out('tale', s, hall(s.render('tale'), 2.2, .2), .1)


def ice():
    s = Score(54, 12, 17)
    for a in (('slow', SLOW, 100, 50), ('trem', TREM, 80, 80), ('cb', CB, 95, 64), ('ooh', OOH, 90, 64), ('cel', CELESTA, 90, 90), ('glass', GLASS, 80, 35), ('bow', BOWED, 85, 64), ('vln', VLN, 95, 60), ('fl', FLUTE, 90, 70), ('pno', PIANO, 95, 55)): s.inst(*a)
    prog = [(52, sus), (52, sus), (48, mj), (50, sus), (52, sus), (57, sus), (55, mj), (50, sus), (48, mj), (55, mj), (50, sus), (52, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, r - 12, 60); s.n('slow', b, 4, c, 55); s.n('bow', b, 4, up(c), 50)
        s.n('trem', b, 4, [c[0] + 24, c[2] + 24], 32)
        if i >= 4: s.n('ooh', b, 4, up(c), 45)
        for k, p in ((0, 0), (.75, 2), (1.5, 1), (3, 2)): s.n('cel', b + k, 1, c[p] + 24, 42)
        s.n('glass', b + 2, 2, c[2] + 24, 40)
    s.mel('fl', 0, [(76, 3), (78, 1), (83, 4), (84, 2), (83, 1), (79, 1), (81, 4)], 58)
    s.mel('vln', 16, [(76, 1.5), (81, .5), (83, 2), (85, 1), (83, 1), (81, 2), (79, 1.5), (78, .5), (76, 2), (78, 4)], 60)
    s.mel('pno', 32, [(79, 2), (76, 2), (74, 2), (79, 2), (81, 2), (76, 2), (78, 4)], 58)
    loop_out('ice', s, hall(s.render('ice'), 4, .35), .1)


def wonder():
    s = Score(70, 16, 18)
    for a in (('slow', SLOW, 100, 50), ('str', STR, 90, 80), ('cb', CB, 95, 64), ('ooh', OOH, 95, 64), ('harp', HARP, 100, 35), ('cel', CELESTA, 90, 90), ('fl', FLUTE, 95, 70), ('horn', HORN, 95, 55), ('pad', WARM, 80, 64)): s.inst(*a)
    prog = [(55, mj), (57, mj), (52, mn), (48, mj), (55, mj), (57, mj), (48, mj), (50, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, r - 12, 68); s.n('slow', b, 4, c + [c[0] + 14], 62); s.n('pad', b, 4, up(c), 48); s.n('ooh', b, 4, up(c), 52)
        arp(s, 'harp', b, up(c), 52, .5, (0, 2, 4, 3, 5, 4, 2, 1))
        if i % 2: arp(s, 'cel', b + 2, up(c, 24), 46, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    m1 = [(79, 1.5), (83, .5), (86, 2), (85, 3), (81, 1), (83, 2), (79, 1), (78, 1), (79, 4), (79, 1), (86, 1), (86, 2), (85, 1), (88, 1), (85, 2), (84, 2), (83, 1), (81, 1), (81, 4)]
    s.mel('fl', 0, m1, 70); s.mel('str', 32, m1, 78, -12); s.mel('horn', 32, m1, 66, -24)
    loop_out('wonder', s, hall(s.render('wonder'), 3.2, .28), .11)


def journey():
    s = band(Score(92, 20, 19), ('pz', PIZZ, 100, 40), ('timp', TIMP, 95, 64), ('ob', OBOE, 95, 70)); P = Perc(s)
    prog = LAYCH + ANSCH + [(52, mn), (48, mj), (50, mj), (52, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8): s.n('str' if i >= 8 else 'pz', b + k * .5, .3, c[[0, 2, 1, 2, 0, 2, 1, 2][k]] + 12, 70 if k in (0, 3, 6) else 52)
        s.n('cb', b, 4, r - 12, 75); s.n('slow', b, 4, c, 55)
        P.hit('lo', b, .55); P.hit('mid', b + 1.5, .35, -.3); P.hit('mid', b + 3, .4, .3)
        blocks(s, b, '.o..o.oo', 38)
        if i >= 8: s.n('ooh', b, 4, up(c), 55)
    s.mel('ob', 0, LAY, 75); s.mel('horn', 32, ANSWER, 85, -12); s.mel('vln', 32, ANSWER, 65)
    s.mel('fl', 64, [(76, 1.5), (81, .5), (83, 2), (84, 2), (79, 2), (81, 2), (78, 2), (76, 4)], 70)
    loop_out('journey', s, hall(add(s.render('journey'), P.buf, .35), 2.4, .2))


def orgoreyn():
    """Orderly, ticking, a little too even."""
    s = Score(100, 20, 20)
    for a in (('mar', MARIMBA, 100, 45), ('vib', VIBES, 90, 85), ('pz', PIZZ, 105, 60), ('slow', SLOW, 90, 64), ('cl', CLAR, 95, 55), ('bsn', BSN, 95, 75), ('tp', MTRPT, 90, 70), ('cb', CB, 90, 64), ('dr', None, 70, 64)): s.inst(*a)
    prog = [(48, [0, 3, 7, 10]), (48, [0, 3, 7, 10]), (53, [0, 4, 7, 10]), (53, [0, 4, 7, 10]), (56, [0, 4, 7, 11]), (55, [0, 4, 7, 10]), (48, [0, 3, 7, 10]), (55, [0, 5, 7, 10]), (51, [0, 4, 7, 11]), (50, [0, 3, 6, 10])] * 2
    for i, (r, iv) in enumerate(prog):
        b = i * 4; c = [r + v for v in iv]
        for k in range(8): s.n('mar', b + k * .5, .4, c[[0, 2, 1, 3, 0, 2, 1, 3][k]] + 12, 62 if k % 2 == 0 else 48)
        for k in range(4): s.n('pz', b + k, .5, r - 12 + (7 if k == 2 else 0), 75); s.n('dr', b + k + .5, .2, 42, 30)
        s.n('slow', b, 4, up(c[1:]), 42); s.n('vib', b + 1.5, 1.5, up(c[1:], 12), 40)
    s.mel('cl', 8, [(69, 1), (72, 1), (75, 2), (74, 1), (72, 1), (69, 2), (68, 1.5), (72, .5), (75, 2), (74, 2), (71, 2), (72, 4)], 68)
    s.mel('tp', 40, [(67, 1.5), (70, .5), (72, 2), (75, 1), (74, 1), (72, 2), (69, 1.5), (72, .5), (75, 2), (77, 3), (None, 1), (75, 2), (72, 2), (71, 2), (74, 2), (72, 4)], 70)
    s.mel('bsn', 68, [(51, 2), (55, 2), (53, 2), (56, 2), (55, 4)], 65)
    loop_out('orgoreyn', s, hall(s.render('orgoreyn'), 2, .18), .1)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars."""
    s = band(Score(120, 15, 21), ('ch', CHOIR, 100, 64), ('timp', TIMP, 105, 64), ('tbn', TBN, 100, 75), ('cel', CELESTA, 95, 90)); P = Perc(s, 1)
    prog = LAYCH[:4] + [(52, mn), (57, mj), (48, mj), (50, mj), (55, mj), (50, mj), (48, mj), (50, mj), (47, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, r - 12, 100); s.n('slow', b, 4, c, 70 + i * 3)
        if i < 3:
            arp(s, 'cel', b, up(c, 24), 60); s.n('ooh', b, 4, up(c), 70); P.hit('lo', b, .8); blocks(s, b, 'x..o..x.', 60)
        else:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 82)
            for k, v in ((0, 115), (1.5, 95), (2.5, 95), (3, 105)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            blocks(s, b, 'xoxo.xoo', 60)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 95)
            s.n('trem', b, 4, up(c), 72)
        if i >= 7: s.n('ch', b, 4, up(c), 100)
        if i in (3, 7, 11): s.n('dr', b, 2, 49, 105); P.hit('lo', b, 1.2)
    s.mel('fl', 0, LAY[:6], 80, 12); s.mel('horn', 8, LAY[6:11], 95, -12)
    for k in range(8): s.n('timp', 10 + k * .25, .25, 47, 60 + k * 8)
    s.mel('horn', 12, LAY, 112, -12); s.mel('str', 12, LAY, 102); s.mel('vln', 12, LAY, 92, 12)
    fin = [(78, 2), (81, 2), (78, 1.5), (75, .5), (78, 2), (76, 7)]
    s.mel('horn', 44, fin, 118, -12); s.mel('str', 44, fin, 115); s.mel('vln', 44, fin, 108, 12); s.mel('ch', 44, fin, 108, -12)
    c = [52, 59, 64, 67, 71]
    s.n('str', 52, 7, up(c), 118); s.n('ch', 52, 7, up(c[:3]), 115); s.n('tbn', 52, 7, c[:3], 115); s.n('cb', 52, 7, 40, 120)
    s.n('dr', 52, 4, 49, 120); P.hit('lo', 52, 1.5); P.hit('anvil', 52, .6)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 40, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'court', 'hearth', 'intrigue', 'dread', 'tale', 'ice', 'wonder', 'journey', 'orgoreyn']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/left-hand-of-darkness/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
