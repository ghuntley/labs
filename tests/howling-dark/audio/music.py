# Original score for Howling Dark (engine after tests/hyperion/audio/music.py), rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/howling-dark/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/howling-dark'))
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

def orch(s):
    for a in (('str', STR, 100, 50), ('slow', SLOW, 100, 78), ('trem', TREM, 90, 40), ('cb', CB, 105, 70), ('vc', VC, 105, 80), ('vln', VLN, 100, 45), ('ch', CHOIR, 95, 64), ('ooh', OOH, 90, 64),
              ('horn', HORN, 105, 55), ('tbn', TBN, 100, 75), ('harp', HARP, 100, 35), ('timp', TIMP, 105, 64), ('pno', PIANO, 100, 60), ('fl', FLUTE, 95, 70), ('dr', None, 100, 64)): s.inst(*a)
    return s


def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
    tones = c + up(c) + up(c, 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)

Ab, Eb, Db = 44, 51, 49
# Hadrian's theme in C minor: a rising sixth, then a long fall.
THEME = [(60, 1), (68, 2), (67, 1), (65, 1.5), (63, .5), (62, 2), (63, 1), (72, 2), (70, 1), (68, 3), (None, 1),
         (68, 1), (72, 2), (75, 1), (74, 1.5), (72, .5), (70, 2), (68, 1), (67, 1), (65, 1), (63, 1), (62, 3), (None, 1)]
CH = [(C, mn), (G - 12, mj), (Ab, mj), (F, mn), (Ab, mj), (Bb - 12, mj), (F, mn), (G - 12, mj)]
THEME2 = [(75, 2), (74, 1), (72, 1), (74, 3), (70, 1), (72, 2), (75, 1), (79, 1), (77, 4), (75, 1.5), (74, .5), (72, 2), (70, 2), (67, 2), (68, 2), (72, 1), (70, 1), (71, 4)]
CH2 = [(Ab, mj), (Bb - 12, mj), (C, mn), (F, mn), (Ab, mj), (Eb, mj), (F, mn), (G - 12, mj)]
tp = lambda r: r if r < 53 else r - 12


def theme():
    s = orch(Score(64, 16, 11)); P = Perc(s)
    for i, (r, q) in enumerate(CH + CH2):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 82); s.n('slow', b, 4, c, 60 + (16 if i >= 8 else 0)); arp(s, 'harp', b, up(c), 48, .5, (0, 2, 3, 5, 4, 3, 2, 1))
        s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 55 + i * 2)
        if i % 4 == 0: P.hit('lo', b, .55); s.n('timp', b, 1, tp(r), 72)
        if i >= 8: s.n('tbn', b, 4, c[0], 55)
    s.mel('vc', 0, THEME, 88, -12); s.mel('horn', 16, THEME[10:], 62, -12)
    s.mel('str', 32, THEME2, 90); s.mel('horn', 32, THEME2, 78, -12)
    loop_out('theme', s, hall(add(s.render('theme'), P.buf, .3), 3, .25))


def wonder():
    s = Score(70, 16, 12)
    for a in (('slow', SLOW, 100, 50), ('str', STR, 90, 80), ('cb', CB, 95, 64), ('ooh', OOH, 95, 64), ('harp', HARP, 100, 35), ('cel', CELESTA, 90, 90), ('fl', FLUTE, 95, 70), ('ob', OBOE, 90, 55), ('pad', WARM, 80, 64)): s.inst(*a)
    prog = [(F, mj), (G, mj), (A - 12, mn), (F, mj), (D, mn), (E, mn), (F, mj), (G, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 68); s.n('slow', b, 4, c + [c[0] + 14], 62); s.n('pad', b, 4, up(c), 48); s.n('ooh', b, 4, up(c), 52)
        arp(s, 'harp', b, up(c), 52, .5, (0, 1, 3, 2, 4, 3, 5, 4))
        if i % 2: arp(s, 'cel', b + 2, up(c, 24), 46, .25, (5, 4, 3, 2, 3, 4, 5, 3), 2)
    m1 = [(72, 1.5), (77, .5), (81, 2), (83, 2), (79, 1), (74, 1), (76, 3), (72, 1), (77, 4), (74, 1), (77, 1), (81, 2), (79, 3), (76, 1), (77, 2), (76, 1), (72, 1), (74, 4)]
    s.mel('fl', 0, m1, 70); s.mel('str', 32, m1, 78); s.mel('ob', 32, m1, 55, -12)
    loop_out('wonder', s, hall(s.render('wonder'), 3.2, .28), .11)


def elegy():
    s = Score(58, 12, 13)
    for a in (('pno', PIANO, 110, 60), ('vc', VC, 105, 75), ('slow', SLOW, 90, 50), ('eh', EH, 95, 45), ('cb', CB, 85, 64)): s.inst(*a)
    prog = [(C, mn), (Ab, mj), (Eb, mj), (Bb - 12, mj), (C, mn), (F, mn), (Ab, mj), (G - 12, mj), (Ab, mj), (Eb, mj), (F, mn), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 56); arp(s, 'pno', b, c, 42, .5, (0, 2, 4, 3, 5, 3, 4, 2))
        s.n('slow', b, 4, up(c), 44 if i < 4 else 56)
        if i >= 4: s.n('cb', b, 4, low(r), 55)
    s.mel('pno', 0, [(72, 1), (80, 2), (79, 1), (75, 3), (72, 1), (70, 2), (75, 1), (79, 1), (77, 4)], 64)
    s.mel('vc', 16, [(48, 1), (56, 2), (55, 1), (53, 1.5), (56, .5), (60, 2), (60, 2), (58, 1), (56, 1), (55, 4)], 80)
    s.mel('eh', 32, [(68, 2), (72, 2), (75, 3), (74, 1), (72, 2), (68, 1), (65, 1), (67, 4)], 64)
    loop_out('elegy', s, hall(s.render('elegy'), 2.8, .25), .1)


def dread():
    s = Score(54, 12, 14); P = Perc(s)
    for a in (('cb', CB, 110, 64), ('trem', TREM, 90, 40), ('slow', SLOW, 100, 80), ('ch', CHOIR, 95, 64), ('tbn', TBN, 90, 70), ('pno', PIANO, 100, 55), ('sw', SWEEP, 80, 64), ('org', ORGAN, 75, 64), ('vc', VC, 100, 80)): s.inst(*a)
    prog = [(C, mn), (Db, mj), (C, mn), (42, mj), (Ab, mj), (Db, mj), (F, mn), (G - 12, mj), (C, mn), (Ab, mj), (Db, mj), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 85); s.n('slow', b, 4, [c[0], c[2], c[0] + 12], 60)
        s.n('trem', b, 4, [c[1] + 24, c[2] + 24], 36)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 55); P.hit('lo', b, .6)
        if i >= 4: s.n('ch', b, 4, up(c), 55)
        if i >= 8: s.n('org', b, 4, c, 55)
        for k, p in ((0, 0), (2, 2), (3, 1)): s.n('pno', b + k, 1.5, c[p] + 24, 42)
    s.mel('tbn', 16, [(44, 3), (None, 1), (49, 3), (None, 1), (41, 4), (43, 4)], 62)
    s.mel('vc', 32, [(60, 1), (68, 3), (68, 2), (67, 2), (65, 4), (62, 4)], 70)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .35), 3.8, .32), .11)


def tension():
    s = orch(Score(100, 20, 15)); P = Perc(s)
    prog = [(C, mn), (C, mn), (Ab, mj), (Ab, mj), (F, mn), (F, mn), (G - 12, mj), (G - 12, mj)] + CH + [(C, mn), (Db, mj), (Ab, mj), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8): s.n('str', b + k * .5, .3, c[[0, 2, 0, 0, 1, 0, 2, 0][k]] + 12, 76 if k in (0, 3, 6) else 56)
        s.n('cb', b, 4, low(r), 80); s.n('trem', b, 4, up(c), 48)
        P.hit('lo', b, .7); P.hit('mid', b + 1.5, .45, -.3); P.hit('mid', b + 2.5, .5, .3)
        if i >= 8: P.hit('hi', b + 3.5, .4); s.n('ooh', b, 4, up(c), 55)
        if i % 4 == 0: s.n('tbn', b, 1.5, c[:2], 75)
    s.mel('horn', 32, THEME, 84, -12)
    loop_out('tension', s, hall(add(s.render('tension'), P.buf, .4), 2.2, .18), .12)


def drums(s, P, b, r, c, i, fill=False):
    s.n('cb', b, 4, low(r), 100); s.n('trem', b, 4, up(c), 70)
    for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 1, 0, 2, 0, 1, 2][k]], 100 if k % 3 == 0 else 80)
    for k in range(16):
        if k % 2 == 0 or fill: s.n('dr', b + k / 4, .2, 38, 70 if k % 4 == 0 else 45)
    for k, v in ((0, 110), (1.5, 90), (3, 100)): s.n('timp', b + k, .4, tp(r), v)
    P.hit('lo', b, 1); P.hit('lo', b + 1.5, .6); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .5)
    for k in (0, 1.5, 3): s.n('tbn', b + k, .5, c, 90)


def battle():
    s = orch(Score(136, 24, 16)); P = Perc(s)
    prog = CH + CH2 + [(C, mn), (C, mn), (Db, mj), (C, mn), (Ab, mj), (Bb - 12, mj), (G - 12, mj), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r); drums(s, P, b, r, c, i, i % 4 == 3)
        if i >= 8: s.n('ch', b, 4, up(c), 92)
        if i % 8 == 0: s.n('dr', b, 2, 49, 100)
        if i >= 16: P.hit('anvil', b + 1, .5, .4); P.hit('anvil', b + 3, .5, -.4)
    s.mel('horn', 0, THEME, 110, -12); s.mel('str', 0, THEME, 90)
    s.mel('str', 32, THEME2, 105); s.mel('horn', 32, THEME2, 105, -12); s.mel('vln', 32, THEME2, 95, 12)
    s.mel('horn', 64, [(48, 1), (48, .5), (48, .5), (56, 2), (55, 4), (49, 1), (49, .5), (49, .5), (53, 2), (51, 4), (56, 2), (55, 2), (53, 2), (58, 2), (59, 6), (None, 2)], 110)
    loop_out('battle', s, hall(add(s.render('battle'), P.buf, .4), 2.0, .16), .14)


def city():
    """Frontier markets: hand drums, plucked strings and a reedy line in E phrygian."""
    s = Score(92, 16, 17); P = Perc(s)
    for a in (('bass', UPRIGHT, 110, 64), ('ny', NYLON, 100, 40), ('koto', 107, 95, 85), ('eh', EH, 100, 60), ('slow', SLOW, 85, 64), ('fl', 77, 95, 75), ('pad', WARM, 80, 64)): s.inst(*a)
    prog = [(E, mn), (E, mn), (F, mj), (E, mn), (D, mn), (D, mn), (F, mj), (E, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('bass', b, 1.4, r - 12, 90); s.n('bass', b + 1.5, .9, r - 5, 75); s.n('bass', b + 3, .9, r - 12, 80)
        arp(s, 'ny', b, c, 60, .5, (0, 2, 3, 4, 3, 2, 3, 1)); s.n('slow', b, 4, up(c), 42); s.n('pad', b, 4, c, 45)
        P.hit('mid', b, .5); P.hit('hi', b + .75, .5, -.3); P.hit('hi', b + 1.5, .6, .3); P.hit('mid', b + 2.5, .4); P.hit('hi', b + 3.5, .4)
        if i % 2: s.mel('koto', b + 2, [(c[2] + 12, .5), (c[1] + 12, .5), (c[0] + 12, 1)], 60)
    s.mel('eh', 0, [(64, 2), (65, .5), (64, .5), (62, 1), (64, 3), (None, 1), (69, 2), (67, 1), (65, 1), (64, 4), (62, 1.5), (65, .5), (69, 2), (67, 1), (65, 1), (64, 1), (62, 1), (65, 2), (69, 2), (68, 4)], 70)
    s.mel('fl', 32, [(76, 3), (74, 1), (71, 4), (72, 2), (77, 2), (76, 4), (74, 2), (77, 1), (81, 1), (79, 2), (77, 2), (77, 3), (76, 1), (76, 4)], 68)
    loop_out('city', s, hall(add(s.render('city'), P.buf, .25), 2.0, .18), .11)


def empire():
    """The Sollan Empire: organ, low brass and a processional drum."""
    s = orch(Score(76, 16, 18)); P = Perc(s); s.inst('org', ORGAN, 80, 64)
    prog = [(C, mn), (Ab, mj), (F, mn), (G - 12, mj), (C, mn), (Eb, mj), (Db, mj), (G - 12, mj)] + CH
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 85); s.n('org', b, 4, c, 60); s.n('slow', b, 4, up(c), 55); s.n('tbn', b, 2.5, [c[0], c[2]], 70); s.n('tbn', b + 3, .8, [c[0], c[2]], 60)
        P.hit('lo', b, .7); P.hit('mid', b + 2, .4); P.hit('mid', b + 3.5, .35)
        s.n('timp', b, .5, tp(r), 85); s.n('timp', b + 3, .3, tp(r), 65); s.n('timp', b + 3.5, .3, tp(r), 70)
        if i >= 8: s.n('ch', b, 4, up(c), 75)
    s.mel('horn', 0, [(48, 2), (55, 2), (56, 3), (55, 1), (53, 2), (56, 2), (55, 4), (60, 2), (58, 1), (56, 1), (55, 4), (53, 2), (56, 2), (55, 4)], 85)
    s.mel('horn', 32, THEME, 92, -12); s.mel('str', 32, THEME, 80)
    loop_out('empire', s, hall(add(s.render('empire'), P.buf, .35), 3, .25), .12)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars. Quiet opening for narration, build, hit at 26 s."""
    s = orch(Score(120, 15, 19)); P = Perc(s, 1)
    prog = [(C, mn), (Ab, mj), (C, mn), (Ab, mj), (F, mn), (Ab, mj), (Bb - 12, mj), (C, mn), (F, mn), (Ab, mj), (Eb, mj), (F, mn), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        if i < 4:
            s.n('cb', b, 4, low(r), 95); s.n('slow', b, 4, c, 70 + i * 6); arp(s, 'pno', b, up(c), 62); s.n('ooh', b, 4, up(c), 65)
            if i % 2 == 0: P.hit('lo', b, .9)
            if i >= 2:
                for k in range(8): s.n('vc', b + k * .5, .3, c[0], 70 + (i - 2) * 15)
        else:
            drums(s, P, b, r, c, i, i >= 10); s.n('slow', b, 4, c, 95)
            if i >= 6: s.n('ch', b, 4, up(c), 105)
        if i in (4, 8, 11): s.n('dr', b, 2, 49, 110); P.hit('lo', b, 1.2)
    s.mel('horn', 4, [(60, 1), (68, 2), (67, 1), (65, 1.5), (63, .5), (62, 2)], 90, -12)
    for k in range(8): s.n('timp', 14 + k * .25, .25, 43, 60 + k * 8)
    mid = [(65, 1), (72, 2), (70, 1), (68, 1.5), (67, .5), (68, 2), (70, 1), (74, 2), (72, 1), (75, 3), (None, 1)]
    s.mel('horn', 16, mid, 115, -12); s.mel('str', 16, mid, 105); s.mel('vln', 16, mid, 95, 12)
    fin = [(77, 2), (80, 2), (80, 1.5), (79, .5), (75, 2), (79, 2), (82, 2), (80, 2), (77, 2), (79, 1), (79, 1), (83, 2), (84, 7)]
    s.mel('horn', 32, fin, 120, -12); s.mel('str', 32, fin, 118); s.mel('ch', 32, fin, 110, -12)
    c = mn(C)
    s.n('str', 52, 7, up(c) + up(c, 24), 120); s.n('ch', 52, 7, up(c), 120); s.n('tbn', 52, 7, c, 120); s.n('cb', 52, 7, 36, 120); s.n('pno', 52, 7, [24, 36, 48], 127)
    s.n('dr', 52, 4, 49, 127); s.n('dr', 52, 4, 57, 120); P.hit('lo', 52, 1.5); P.hit('anvil', 52, .8)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 48, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.4, .2)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


if __name__ == '__main__':
    names = sys.argv[3:] or ['theme', 'wonder', 'elegy', 'dread', 'tension', 'battle', 'city', 'empire']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/howling-dark/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
