# Original score for Red Rising, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/red-rising/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/red-rising'))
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


STEEL, ACCORD, WHISTLE, HARPSI, SYNSTR, HIT = 25, 21, 78, 6, 50, 55
Dm, Bb_, F_, C_, Gm, A_, Am, Eb = (50, mn), (46, mj), (53, mj), (48, mj), (55, mn), (57, mj), (57, mn), (51, mj)

# The rising: a climbing fifth and a turn back down, in D minor.
RISE = [(62, 1), (69, 1.5), (67, .5), (69, 1), (70, 2), (69, 1), (65, 1), (67, 1.5), (69, .5), (72, 2), (69, 3), (None, 1),
        (62, 1), (69, 1.5), (70, .5), (72, 1), (74, 2), (72, 1), (70, 1), (69, 1), (67, 1), (65, 1), (64, 1), (62, 3), (None, 1)]
RISECH = [Dm, Bb_, F_, A_, Dm, Bb_, Gm, Dm]
# The answer climbs higher before it falls home.
HIGH = [(74, 2), (77, 1.5), (76, .5), (74, 2), (72, 2), (70, 1.5), (72, .5), (74, 2), (73, 3), (None, 1),
        (74, 1), (77, 1), (81, 2), (79, 1.5), (77, .5), (76, 2), (77, 1), (74, 1), (76, 1), (73, 1), (74, 3), (None, 1)]
HIGHCH = [Bb_, F_, Gm, A_, Dm, C_, A_, Dm]
# A miners' air, the kind sung at the end of a shift.
AIR = [(69, 1), (69, .5), (70, .5), (69, 1), (65, 1), (67, 1.5), (65, .5), (64, 2), (65, 1), (67, 1), (69, 1.5), (72, .5), (70, 3), (None, 1),
       (70, 1), (70, .5), (69, .5), (67, 1), (70, 1), (69, 1.5), (67, .5), (65, 2), (64, 1), (65, 1), (67, 1), (61, 1), (62, 3), (None, 1)]
AIRCH = [Dm, C_, F_, Bb_, Gm, Dm, A_, Dm]
for _m in (RISE, HIGH, AIR): assert sum(d for _, d in _m) == 32, sum(d for _, d in _m)


def bass(r):
    while r > 45: r -= 12
    return r


def ostinato(s, name, b, c, vel=80, pat=(0, 0, 2, 0, 1, 0, 2, 1), step=.5, tr=0):
    for k in range(int(4 / step)): s.n(name, b + k * step, step * .6, c[pat[k % len(pat)]] + tr, vel + (16 if k % 3 == 0 else 0))


def theme():
    s = band(Score(72, 16, 31), ('ch', CHOIR, 100, 64), ('timp', TIMP, 100, 64), ('tbn', TBN, 95, 75)); P = Perc(s)
    for i, (r, q) in enumerate(RISECH + HIGHCH):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 82); s.n('slow', b, 4, c, 62 + (14 if i >= 8 else 0))
        arp(s, 'harp', b, up(c), 48, .5, (0, 2, 3, 5, 4, 3, 2, 1))
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 54 + i * 2)
        P.hit('lo', b, .6 if i % 2 == 0 else .35)
        if i >= 8:
            ostinato(s, 'vc', b, c, 62); P.hit('mid', b + 1.5, .35, -.3); P.hit('mid', b + 3, .4, .3); s.n('tbn', b, 3.5, [c[0], c[2]], 62)
            s.n('timp', b, 1, bass(r), 80)
    s.mel('horn', 0, RISE, 84, -12); s.mel('vln', 16, RISE[12:], 60)
    s.mel('str', 32, HIGH, 92); s.mel('horn', 32, HIGH, 84, -12); s.mel('vln', 48, HIGH[10:], 66)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .35), 3, .25))


def mine():
    """Drills, anvils and a low pulse under the rock."""
    s = Score(88, 16, 32); P = Perc(s)
    for a in (('cb', CB, 105, 64), ('vc', VC, 105, 75), ('slow', SLOW, 95, 50), ('trem', TREM, 80, 40), ('tbn', TBN, 95, 70), ('horn', HORN, 95, 55), ('ooh', OOH, 90, 64), ('syn', BASS, 80, 64), ('dr', None, 90, 64)): s.inst(*a)
    prog = [Dm, Dm, Eb, Dm, Bb_, C_, Dm, A_] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 85); s.n('slow', b, 4, c, 58)
        ostinato(s, 'vc', b, c, 70, (0, 0, 0, 2, 0, 0, 1, 0))
        for k in range(8): s.n('syn', b + k * .5, .3, bass(r), 60 if k % 2 == 0 else 45)
        P.hit('lo', b, .8); P.hit('lo', b + 1.5, .5); P.hit('mid', b + 2.5, .5, -.3); P.hit('mid', b + 3.5, .4, .3)
        P.hit('anvil', b + 1, .25, -.5); P.hit('anvil', b + 3, .2, .5)
        if i % 4 == 3:
            for k in range(4): P.hit('hi', b + 3 + k * .25, .3 + k * .1)
        if i >= 8: s.n('trem', b, 4, up(c), 50); s.n('ooh', b, 4, up(c), 50)
    s.mel('tbn', 0, [(50, 3), (53, 1), (52, 4), (51, 3), (55, 1), (50, 4)], 75)
    s.mel('horn', 16, [(58, 2), (62, 2), (60, 2), (64, 2), (62, 3), (65, 1), (61, 4)], 75)
    s.mel('horn', 32, [(62, 2), (65, 1), (64, 1), (62, 3), (57, 1), (58, 2), (63, 2), (62, 4), (65, 2), (70, 2), (67, 2), (64, 2), (65, 1.5), (64, .5), (62, 2), (61, 4)], 85)
    loop_out('mine', s, hall(add(s.render('mine'), P.buf, .4), 2.6, .22))


def hearth():
    """Fiddle and guitar in the township."""
    s = Score(80, 16, 33)
    for a in (('gtr', STEEL, 100, 45), ('fid', FIDDLE, 95, 75), ('wh', WHISTLE, 85, 60), ('acc', ACCORD, 70, 85), ('vc', VC, 95, 64), ('slow', SLOW, 80, 64), ('dr', None, 80, 64)): s.inst(*a)
    prog = AIRCH + [F_, C_, Dm, Bb_, F_, C_, Gm, Dm]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('gtr', b, 2, bass(r) + (12 if bass(r) < 40 else 0), 68); s.n('gtr', b + 2, 2, bass(r) + 7 + (12 if bass(r) < 40 else 0), 55)
        arp(s, 'gtr', b, c, 52, .5, (2, 3, 4, 3, 2, 3, 5, 3))
        s.n('dr', b, .3, 64, 55); s.n('dr', b + 1.5, .3, 60, 35); s.n('dr', b + 2.5, .3, 64, 45); s.n('dr', b + 3, .3, 60, 35)
        if i >= 8: s.n('acc', b, 4, up(c), 38); s.n('slow', b, 4, c, 45)
        else: s.n('vc', b, 4, bass(r) + 12, 50)
    s.mel('wh', 0, AIR, 72, 12)
    jig = [(72, 1), (69, .5), (72, .5), (77, 2), (76, 1), (74, .5), (72, .5), (67, 2), (69, 1), (74, 1), (77, 1), (76, 1), (74, 3), (None, 1),
           (77, 1), (76, .5), (77, .5), (81, 2), (79, 1), (76, 1), (72, 2), (70, 1), (74, 1), (73, 1), (76, 1), (74, 3), (None, 1)]
    s.mel('fid', 32, jig, 76)
    loop_out('hearth', s, hall(s.render('hearth'), 2, .18), .1)


def lament():
    s = Score(56, 12, 34)
    for a in (('vc', VC, 110, 70), ('vln', VLN, 95, 50), ('slow', SLOW, 95, 64), ('cb', CB, 90, 64), ('ooh', OOH, 90, 64), ('pno', PIANO, 95, 55), ('eh', EH, 95, 60)): s.inst(*a)
    prog = AIRCH + [Bb_, Gm, A_, Dm]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 62); s.n('slow', b, 4, c, 55)
        for k, j in ((0, 0), (1, 2), (2, 4), (3, 3)): s.n('pno', b + k, 2, (c + up(c))[j] + 12, 42)
        if i >= 4: s.n('ooh', b, 4, up(c), 48)
    s.mel('vc', 0, AIR, 84, -12); s.mel('vln', 16, AIR[13:], 58, 12)
    s.mel('eh', 32, [(74, 3), (72, 1), (70, 2), (67, 2), (69, 3), (73, 1), (74, 4)], 66)
    loop_out('lament', s, hall(s.render('lament'), 3.2, .28), .1)


def intrigue():
    s = Score(92, 16, 35)
    for a in (('pz', PIZZ, 110, 45), ('cb', CB, 95, 64), ('slow', SLOW, 90, 75), ('bsn', BSN, 100, 70), ('cl', CLAR, 95, 50), ('vc', VC, 100, 60), ('trem', TREM, 80, 40), ('hpsi', HARPSI, 80, 85), ('dr', None, 80, 64)): s.inst(*a)
    prog = [Dm, Dm, Eb, Dm, Bb_, A_, Gm, A_] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k, j in ((0, 0), (.75, 2), (1.5, 3), (2.5, 2), (3, 4), (3.5, 1)): s.n('pz', b + k, .4, (c + up(c))[j], 78 if k == 0 else 60)
        s.n('cb', b, 4, bass(r), 65); s.n('slow', b, 4, [c[0] + 12, c[2] + 12], 45)
        blocks(s, b, '..c..c.c', 35)
        if i >= 8: arp(s, 'hpsi', b, up(c), 42, 1, (0, 2, 1, 3)); s.n('trem', b, 4, [c[2] + 24], 32)
    s.mel('bsn', 8, [(51, 1.5), (55, .5), (58, 2), (57, 3), (None, 1), (58, 1), (62, 1), (65, 1.5), (64, .5), (61, 3), (None, 1)], 74)
    s.mel('cl', 32, [(69, 1.5), (70, .5), (69, 2), (65, 1), (64, 1), (62, 2), (63, 1.5), (67, .5), (70, 2), (69, 4), (70, 2), (74, 2), (73, 2), (69, 2), (67, 1), (70, 1), (74, 2), (73, 3), (None, 1)], 68)
    loop_out('intrigue', s, hall(s.render('intrigue'), 2.2, .2), .1)


def dread():
    s = Score(60, 12, 36); P = Perc(s)
    for a in (('cb', CB, 110, 64), ('trem', TREM, 90, 40), ('slow', SLOW, 100, 80), ('ch', CHOIR, 85, 64), ('tbn', TBN, 95, 70), ('sw', SWEEP, 80, 64), ('vc', VC, 100, 80), ('bell', TUBULAR, 75, 40), ('pno', PIANO, 95, 50)): s.inst(*a)
    prog = [(50, fif), Dm, Eb, (50, fif), Bb_, (56, mj), Dm, A_, Dm, Eb, Gm, A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 88); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 60)
        s.n('trem', b, 4, [c[1] + 24, c[2] + 24 + (1 if i % 3 == 2 else 0)], 36)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 50); P.hit('lo', b, .7); P.hit('lo', b + .75, .4)
        if i % 4 == 0: s.n('bell', b, 4, 62, 50)
        if i >= 4: s.n('ch', b, 4, up(c), 48)
        for k, p in ((0, 0), (1.5, 2), (2.5, 1)): s.n('pno', b + k, 1.5, c[p] + 24, 45)
    s.mel('tbn', 16, [(46, 3), (None, 1), (44, 3), (None, 1), (50, 4), (45, 4)], 66)
    s.mel('vc', 32, [(62, 3), (63, 1), (63, 2), (62, 2), (58, 4), (57, 4)], 72)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .35), 3.5, .3), .11)


def wonder():
    """The first sight of open sky."""
    s = Score(72, 16, 37)
    for a in (('slow', SLOW, 100, 50), ('str', STR, 95, 80), ('cb', CB, 95, 64), ('ooh', OOH, 95, 64), ('harp', HARP, 100, 35), ('cel', CELESTA, 90, 90), ('fl', FLUTE, 95, 70), ('horn', HORN, 95, 55), ('pad', WARM, 80, 64)): s.inst(*a)
    prog = [(50, mj), (52, mj), (47, mn), (55, mj), (50, mj), (52, mj), (55, mj), (57, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 68); s.n('slow', b, 4, c + [c[0] + 14], 62); s.n('pad', b, 4, up(c), 48); s.n('ooh', b, 4, up(c), 54)
        arp(s, 'harp', b, up(c), 52, .5, (0, 2, 4, 3, 5, 4, 2, 1))
        if i % 2: arp(s, 'cel', b + 2, up(c, 24), 46, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    m1 = [(74, 1), (81, 1.5), (80, .5), (81, 1), (80, 3), (76, 1), (78, 2), (74, 1), (73, 1), (74, 4), (74, 1), (81, 1), (81, 2), (80, 1), (83, 1), (80, 2), (79, 2), (78, 1), (76, 1), (76, 4)]
    s.mel('fl', 0, m1, 70); s.mel('str', 32, m1, 80, -12); s.mel('horn', 32, m1, 70, -12)
    loop_out('wonder', s, hall(s.render('wonder'), 3.2, .28), .11)


def gold():
    """The Society: stately brass over a measured tread."""
    s = band(Score(84, 16, 38), ('tbn', TBN, 100, 75), ('tpt', TPT, 90, 60), ('timp', TIMP, 100, 64), ('ch', CHOIR, 95, 64), ('hpsi', HARPSI, 85, 85)); P = Perc(s)
    prog = [Dm, Gm, Bb_, A_, Dm, C_, Bb_, A_] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 82); s.n('slow', b, 4, c, 62)
        for k in (0, 1.5, 2, 3): s.n('tbn', b + k, .9 if k == 0 else .4, [c[0], c[2]], 72 if k == 0 else 58)
        s.n('timp', b, 1, bass(r), 82); s.n('timp', b + 3.5, .5, bass(r), 60)
        for k in (1, 3, 3.25): s.n('dr', b + k, .2, 38, 50 if k != 3.25 else 35)
        arp(s, 'hpsi', b, up(c), 45, .5, (0, 1, 2, 3, 2, 1, 2, 1))
        if i >= 8: s.n('ch', b, 4, up(c), 62); P.hit('lo', b, .5)
    fan = [(62, 1.5), (62, .5), (69, 2), (70, 1), (69, 1), (67, 2), (65, 1.5), (67, .5), (70, 2), (69, 4),
           (74, 1.5), (72, .5), (69, 2), (67, 1), (72, 1), (76, 2), (74, 1.5), (70, .5), (65, 2), (64, 4)]
    s.mel('horn', 0, fan, 88, -12); s.mel('tpt', 32, fan, 78); s.mel('str', 32, fan, 80); s.mel('horn', 32, fan, 75, -12)
    loop_out('gold', s, hall(add(s.render('gold'), P.buf, .3), 2.8, .24))


def journey():
    s = band(Score(104, 20, 39), ('pz', PIZZ, 100, 40), ('timp', TIMP, 95, 64), ('ob', OBOE, 95, 70)); P = Perc(s)
    prog = RISECH + HIGHCH + [Dm, Bb_, C_, A_]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        ostinato(s, 'vc' if i >= 4 else 'pz', b, c, 62, (0, 2, 1, 2, 0, 2, 1, 2))
        s.n('cb', b, 4, bass(r), 78); s.n('slow', b, 4, c, 55)
        P.hit('lo', b, .6); P.hit('mid', b + 1.5, .4, -.3); P.hit('mid', b + 2.5, .3, .3); P.hit('mid', b + 3, .45, .3)
        blocks(s, b, '.o..o.oo', 38)
        if i >= 8: s.n('ooh', b, 4, up(c), 58)
    s.mel('ob', 0, RISE, 78); s.mel('horn', 32, HIGH, 88, -12); s.mel('str', 32, HIGH, 72)
    s.mel('fl', 64, [(74, 1), (81, 1.5), (79, .5), (81, 1), (82, 2), (77, 2), (79, 2), (76, 2), (73, 4)], 72)
    loop_out('journey', s, hall(add(s.render('journey'), P.buf, .38), 2.4, .2))


def battle(s, P, prog, start=0, big=0):
    for i, (r, q) in enumerate(prog):
        b, c = (i + start) * 4, q(r)
        s.n('cb', b, 4, bass(r), 100)
        ostinato(s, 'vc', b, c, 84)
        ostinato(s, 'str', b, c, 66, (2, 1, 0, 1, 2, 1, 0, 2), .5, 12)
        for k, v in ((0, 110), (1.5, 90), (2.5, 90), (3, 100)): s.n('timp', b + k, .4, bass(r), v)
        P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2, .6, -.3); P.hit('mid', b + 2.75, .5, .3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .5); P.hit('hi', b + .75, .4, -.4)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 90)
        s.n('trem', b, 4, up(c), 66)
        if i >= big: s.n('ch', b, 4, up(c), 88)
        if i % 8 == 0: s.n('dr', b, 2, 49, 95)
        if i % 4 == 3:
            for k in range(4): P.hit('hi', b + 3 + k * .25, .4 + k * .12, (k - 1.5) * .3)


WAR = (('ch', CHOIR, 100, 64), ('timp', TIMP, 105, 64), ('tbn', TBN, 100, 75), ('brass', BRASS, 95, 60))


def war():
    s = band(Score(132, 24, 40), *WAR); P = Perc(s)
    battle(s, P, [Dm, Dm, Bb_, A_, Dm, Dm, Gm, A_] + RISECH + HIGHCH, 0, 8)
    call = [(62, 1.5), (62, .5), (65, 1), (64, 1), (62, 4), (62, 1.5), (62, .5), (65, 1), (70, 1), (69, 4)]
    s.mel('horn', 0, call, 100, -12); s.mel('brass', 16, [(62, 1.5), (62, .5), (65, 1), (69, 1), (74, 4), (70, 1.5), (70, .5), (74, 1), (70, 1), (69, 4)], 92, -12)
    s.mel('horn', 32, RISE, 108, -12); s.mel('vln', 32, RISE, 85, 12)
    s.mel('brass', 64, HIGH, 98, -12); s.mel('vln', 64, HIGH, 90)
    loop_out('war', s, hall(add(s.render('war'), P.buf, .4), 2.2, .18), .13)


def triumph():
    s = band(Score(92, 16, 41), *WAR); P = Perc(s)
    prog = [(50, mj), (55, mj), (47, mn), (57, mj), (50, mj), (55, mj), (52, mn), (57, mj), (47, mn), (55, mj), (50, mj), (57, mj), (55, mj), (57, mj), (47, mn), (57, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 90); s.n('slow', b, 4, c, 72); s.n('ch', b, 4, up(c), 70)
        ostinato(s, 'vc', b, c, 66, (0, 2, 1, 2, 0, 2, 1, 2))
        s.n('tbn', b, 3.5, [c[0], c[2]], 70); s.n('timp', b, 1, bass(r), 95); s.n('timp', b + 3, .5, bass(r), 75); s.n('timp', b + 3.5, .5, bass(r), 80)
        P.hit('lo', b, .7); P.hit('mid', b + 2, .4)
        if i % 8 == 0: s.n('dr', b, 2, 49, 85)
    m1 = [(62, 1), (69, 1.5), (67, .5), (69, 1), (71, 2), (74, 2), (73, 1.5), (71, .5), (66, 2), (69, 3), (None, 1), (62, 1), (69, 1.5), (71, .5), (73, 1), (74, 2), (76, 1), (78, 1), (76, 1.5), (74, .5), (71, 2), (73, 3), (None, 1)]
    m2 = [(78, 2), (74, 2), (79, 2), (78, 1), (76, 1), (78, 1.5), (76, .5), (74, 2), (76, 4), (79, 2), (83, 2), (81, 2), (76, 2), (78, 1.5), (76, .5), (74, 2), (76, 4)]
    s.mel('horn', 0, m1, 100, -12); s.mel('str', 0, m1, 85)
    s.mel('brass', 32, m2, 92, -12); s.mel('str', 32, m2, 95); s.mel('vln', 32, m2, 75)
    loop_out('triumph', s, hall(add(s.render('triumph'), P.buf, .35), 2.8, .22), .12)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars."""
    s = band(Score(120, 15, 42), *WAR); P = Perc(s, 1)
    for i, (r, q) in enumerate([Dm, Bb_, A_]):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, bass(r), 100); s.n('slow', b, 4, c, 75); s.n('ooh', b, 4, up(c), 75)
        P.hit('lo', b, .9); P.hit('lo', b + 2, .6); P.hit('anvil', b + 1, .3, -.4); P.hit('anvil', b + 3, .3, .4)
    s.mel('vc', 0, RISE[:11], 95, -12)
    for k in range(8): s.n('timp', 10 + k * .25, .25, 45, 60 + k * 8)
    battle(s, P, RISECH + [Bb_, A_], 3, 2)
    s.mel('horn', 12, RISE, 115, -12); s.mel('brass', 12, RISE, 100); s.mel('vln', 12, RISE, 95, 12)
    fin = [(74, 2), (77, 2), (76, 1.5), (73, .5), (76, 2), (74, 7)]
    s.mel('horn', 44, fin, 118, -12); s.mel('brass', 44, fin, 110, -12); s.mel('vln', 44, fin, 108, 12); s.mel('ch', 44, fin, 108, -12)
    c = [50, 57, 62, 65, 69]
    s.n('str', 52, 7, up(c), 118); s.n('ch', 52, 7, up(c[:3]), 115); s.n('tbn', 52, 7, c[:3], 115); s.n('cb', 52, 7, 38, 120)
    s.n('dr', 52, 4, 49, 120); P.hit('lo', 52, 1.5); P.hit('anvil', 52, .6)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 38, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'mine', 'hearth', 'lament', 'intrigue', 'dread', 'wonder', 'gold', 'journey', 'war', 'triumph']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/red-rising/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
