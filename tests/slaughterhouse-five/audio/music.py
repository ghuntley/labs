# Original score for Slaughterhouse-Five, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/slaughterhouse-five/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/slaughterhouse-five'))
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
m7 = lambda r: [r, r + 3, r + 7, r + 10]
M7 = lambda r: [r, r + 4, r + 7, r + 11]
d7 = lambda r: [r, r + 4, r + 7, r + 10]
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
C, D, Eb, E, F, G, Ab, A, Bb, B = 48, 50, 51, 52, 53, 55, 56, 57, 58, 59
EPNO, HARPSI, VIBES, MBOX, REED, ACCORD, VIOLA, OCARINA, CRYSTAL, HALO, GLASS = 4, 6, 11, 10, 20, 21, 41, 79, 98, 94, 92


def band(s, *a):
    for x in a: s.inst(*x)
    return s


def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4, hold=1.8):
    tones = c + up(c) + up(c, 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * hold, tones[pat[k % len(pat)]], vel + (6 if k == 0 else 0))


def line(s, name, b, prog, seed, vel=62, lo=67, hi=84, dens=.6, beats=4, rest=3):
    """A sparse melody that walks chord tones, phrased in four bars."""
    r = random.Random(seed); cur = (lo + hi) // 2
    for i, (root, q) in enumerate(prog):
        if i % 4 == rest: continue
        tones = [p for p in range(lo, hi) if (p - root) % 12 in [(x - root) % 12 for x in q(root)]]
        t = 0.0
        while t < beats:
            d = min(beats - t, r.choice([1, 1, 1.5, 2, 2, 3, .5, 1]))
            if r.random() < dens:
                near = sorted(tones, key=lambda p: abs(p - cur) + (3 if p == cur else 0))[:3]; cur = r.choice(near)
                s.n(name, b + i * beats + t, d * .95, cur, vel + r.randint(-6, 6), .03)
            t += d


# Billy's theme in C minor: three falling notes, a reach upward, and the same fall again.
THEME = [(75, 1), (74, 1), (72, 2), (79, 3), (80, 1), (79, 1), (77, 1), (75, 2), (74, 4),
         (75, 1), (74, 1), (72, 2), (84, 3), (82, 1), (80, 1), (77, 1), (74, 1), (71, 1), (72, 4)]
CH = [(C, mn), (Ab - 12, mj), (Eb, mj), (G - 12, mj), (C, mn), (Ab - 12, mj), (F, mn), (C, mn)]


def title():
    s = band(Score(60, 16, 1), ('pno', PIANO, 110, 60), ('slow', SLOW, 95, 50), ('vc', VC, 100, 80), ('cb', CB, 90, 64), ('cel', CELESTA, 80, 90), ('ooh', OOH, 80, 64), ('vln', VLN, 90, 40))
    for i, (r, q) in enumerate(CH * 2):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 60); arp(s, 'pno', b, c, 44, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        s.n('slow', b, 4, c, 48 + (14 if i >= 8 else 0)); s.n('cb', b, 4, low(r), 55)
        if i >= 8: s.n('ooh', b, 4, up(c), 50)
        if i % 4 == 3: arp(s, 'cel', b + 2, up(c, 24), 45, .5, (5, 4, 3, 2), 2)
    s.mel('pno', 0, THEME, 72); s.mel('vc', 32, THEME, 78, -12); s.mel('vln', 32, THEME, 55)
    loop_out('title', s, hall(s.render('title'), 3, .25), .11)


def author():
    s = band(Score(72, 16, 2), ('pno', PIANO, 110, 55), ('cl', CLAR, 90, 75), ('bass', UPRIGHT, 100, 64), ('pizz', PIZZ, 90, 40))
    prog = [(F, M7), (D, m7), (G - 12, m7), (C, d7), (A - 12, m7), (D, d7), (G - 12, m7), (C, d7)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('bass', b, 1.5, low(r), 70); s.n('bass', b + 2.5, 1, low(r) + 7, 58)
        s.n('pno', b, 1.5, up(c[1:]), 42); s.n('pno', b + 1.5, .5, up(c[1:]), 36); s.n('pno', b + 3, .8, up(c[1:]), 38)
        if i >= 8: arp(s, 'pizz', b, up(c[:3]), 50, 1, (0, 2, 1, 3), 4, .5)
    line(s, 'cl', 0, prog[:8], 5, 58, 65, 81, .55); line(s, 'pno', 32, prog[8:], 6, 60, 69, 86, .7)
    loop_out('author', s, hall(s.render('author'), 1.8, .15), .1)


def ilium():
    s = band(Score(92, 20, 3), ('ep', EPNO, 100, 50), ('vib', VIBES, 95, 80), ('bass', UPRIGHT, 105, 64), ('fl', FLUTE, 85, 70), ('slow', SLOW, 70, 64), ('dr', None, 70, 64))
    prog = [(G - 12, M7), (E, m7), (A - 12, m7), (D, d7), (B - 12, m7), (E, d7), (A - 12, m7), (D, d7), (C, M7), (D, d7)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k, p in ((0, 0), (1.5, 7), (2, 7), (3.5, 0)): s.n('bass', b + k, .9, low(r) + p, 72)
        for k in (0, 1.5, 3): s.n('ep', b + k, .8, up(c[1:]), 48)
        for k in range(8): s.n('dr', b + k * .5, .2, 42, 28 if k % 2 else 38)
        for k in (0, 1.5, 3): s.n('dr', b + k, .2, 37, 40)
        s.n('slow', b, 4, up(c[:3]), 34)
    line(s, 'vib', 0, prog[:10], 11, 62, 67, 86, .6); line(s, 'fl', 40, prog[10:], 12, 58, 71, 88, .55)
    loop_out('ilium', s, hall(s.render('ilium'), 1.6, .14), .1)


def war():
    s = band(Score(66, 12, 4), ('cb', CB, 100, 64), ('slow', SLOW, 95, 50), ('vc', VC, 100, 80), ('horn', HORN, 90, 50), ('pno', PIANO, 95, 60), ('dr', None, 70, 64), ('timp', TIMP, 80, 64))
    prog = [(D, mn), (D, mn), (Bb - 12, mj), (A - 12, mj), (G - 12, mn), (D, mn), (Eb, mj), (A - 12, mj), (D, mn), (F, mj), (G - 12, mn), (A - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 70); s.n('slow', b, 4, c, 50)
        for k in range(4): s.n('vc', b + k, .6, c[0] if k % 2 == 0 else c[2], 45)
        s.n('dr', b, .2, 38, 40); s.n('dr', b + .75, .2, 38, 25); s.n('dr', b + 1, .2, 38, 35); s.n('dr', b + 2.5, .2, 38, 28)
        if i % 4 == 0: s.n('timp', b, 1, low(r) + 12, 55)
        s.n('pno', b + 2, 2, c[1] + 24, 38)
    s.mel('horn', 8, [(57, 2), (58, 1), (57, 1), (57, 3), (None, 1), (55, 2), (58, 2), (57, 4), (None, 8), (62, 2), (60, 1), (58, 1), (57, 3), (None, 1), (55, 2), (53, 1), (52, 1), (52, 4)], 58)
    loop_out('war', s, hall(s.render('war'), 2.8, .25), .1)


def dread():
    s = band(Score(84, 16, 5), ('cb', CB, 105, 64), ('trem', TREM, 90, 40), ('vc', VC, 100, 80), ('tbn', TBN, 85, 70), ('timp', TIMP, 95, 64), ('ch', CHOIR, 80, 64), ('pno', PIANO, 95, 55)); P = Perc(s)
    prog = [C, C, 49, C, Ab - 12, Ab - 12, G - 12, G - 12] * 2
    for i, r in enumerate(prog):
        b = i * 4; c = mn(r) if r == C else mj(r)
        s.n('cb', b, 4, low(r), 80); s.n('trem', b, 4, [c[0] + 12, c[2] + 12, c[1] + 24], 45)
        for k in range(8): s.n('vc', b + k * .5, .35, c[0], 70 if k in (0, 3, 6) else 48)
        P.hit('lo', b, .6); P.hit('lo', b + 1.5, .35)
        if i >= 8: s.n('ch', b, 4, up(c), 50); s.n('timp', b + 3, .5, low(r) + 12, 60)
        if i % 4 == 0: s.n('tbn', b, 3, c[:2], 55)
        if i % 2: s.n('pno', b + 2, 1, [c[0] + 24, c[0] + 25], 40)
    loop_out('dread', s, hall(add(s.render('dread'), P.buf, .3), 2.6, .22), .11)


def lament():
    s = band(Score(54, 12, 6), ('vc', VC, 105, 70), ('slow', SLOW, 95, 50), ('va', VIOLA, 95, 40), ('cb', CB, 90, 64), ('ooh', OOH, 80, 64), ('pno', PIANO, 95, 60))
    prog = CH + [(Ab - 12, mj), (F, mn), (G - 12, mj), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('slow', b, 4, c, 55); s.n('cb', b, 4, low(r), 60); s.n('pno', b, 3, c[2] + 12, 35)
        if i >= 4: s.n('ooh', b, 4, up(c), 42)
    s.mel('vc', 0, THEME, 70, -12); s.mel('va', 32, [(68, 3), (67, 1), (65, 4), (67, 2), (65, 1), (63, 1), (62, 4)], 62)
    loop_out('lament', s, hall(s.render('lament'), 3.4, .3), .1)


def dresden():
    """A Baroque invention for the Florence on the Elbe."""
    s = band(Score(76, 16, 7), ('hc', HARPSI, 85, 45), ('str', STR, 90, 70), ('vc', VC, 95, 80), ('ob', OBOE, 90, 55), ('cb', CB, 85, 64), ('org', ORGAN, 55, 64))
    prog = [(D, mj), (A - 12, mj), (B - 12, mn), (54, mn), (G - 12, mj), (D, mj), (G - 12, mj), (A - 12, d7)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)[:3]
        arp(s, 'hc', b, up(c), 55, .25, (0, 1, 2, 1, 3, 2, 1, 2, 0, 2, 3, 4, 5, 4, 3, 2), 4, 1.2)
        for k in range(4): s.n('vc', b + k, .8, [c[0], c[2] - 12 + (12 if c[2] < 50 else 0), c[0] + 12, c[1]][k], 60)
        s.n('str', b, 4, up(c), 45 + (12 if i >= 8 else 0)); s.n('cb', b, 4, low(r), 55)
        if i >= 8: s.n('org', b, 4, c, 45)
    mel = [(78, 1.5), (76, .5), (74, 1), (78, 1), (76, 2), (73, 2), (74, 1), (73, .5), (74, .5), (78, 2), (73, 3), (None, 1), (71, 1), (74, 1), (79, 2), (78, 2), (74, 2), (76, 1), (74, 1), (71, 1), (74, 1), (73, 3), (None, 1)]
    s.mel('ob', 0, mel, 62); s.mel('str', 32, mel, 72); s.mel('ob', 32, [(p - 12 if p else p, d) for p, d in mel], 50)
    loop_out('dresden', s, hall(s.render('dresden'), 2.8, .25), .1)


def space():
    s = band(Score(70, 16, 8), ('pad', HALO, 100, 64), ('gl', GLASS, 90, 40), ('cr', CRYSTAL, 85, 90), ('oc', OCARINA, 85, 60), ('vib', VIBES, 90, 75), ('org', 16, 60, 50), ('ooh', OOH, 85, 64), ('cb', CB, 80, 64))
    lyd = lambda r: [r, r + 7, r + 14, r + 18]
    prog = [(E, lyd), (54, lyd), (E, lyd), (C, lyd), (E, lyd), (54, lyd), (D, lyd), (C, lyd)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pad', b, 4, c, 65); s.n('cb', b, 4, low(r), 50); s.n('org', b, 4, c[1:3], 40)
        if i % 2 == 0: s.n('gl', b, 8, up(c[1:3]), 55)
        arp(s, 'vib', b, [c[0] + 12, c[1] + 12, c[2] + 12], 42, .75, (0, 2, 4, 1, 3, 5), 4)
        if i % 4 == 2: arp(s, 'cr', b + 1, up(c[:3], 12), 50, 1 / 3, (0, 1, 2, 3, 4, 5), 2)
        if i >= 8: s.n('ooh', b, 4, up(c[:2]), 45)
    s.mel('oc', 8, [(83, 3), (82, 1), (80, 4), (None, 8), (85, 2), (83, 2), (81, 4), (79, 4), (None, 4), (76, 2), (80, 2), (82, 4), (83, 4)], 55)
    loop_out('space', s, hall(s.render('space'), 4, .35), .1)


def eerie():
    s = band(Score(56, 12, 9), ('trem', TREM, 85, 40), ('slow', SLOW, 95, 80), ('cel', CELESTA, 90, 70), ('cb', CB, 95, 64), ('sw', SWEEP, 80, 64), ('harp', HARP, 90, 50), ('cl', CLAR, 85, 60))
    prog = [(E, mn), (C, mj), (E, mn), (Bb - 12, mj), (A - 12, mn), (C, mj), (54, lambda r: [r, r + 3, r + 6]), (B - 12, mj), (E, mn), (F, mj), (A - 12, mn), (B - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 60); s.n('slow', b, 4, c, 45); s.n('trem', b, 4, [c[2] + 24, c[0] + 25 if i % 3 == 1 else c[0] + 24], 32)
        if i % 2 == 0: s.n('sw', b, 8, up(c), 50)
        for k, j in ((.5, 0), (1.5, 2), (2, 1), (3.5, 2)):
            if (i + j) % 3: s.n('cel', b + k, 1, c[j] + 24, 45)
        if i % 4 == 0: arp(s, 'harp', b, c, 50, .25, (5, 4, 3, 2, 1, 0), 1.5)
    s.mel('cl', 16, [(64, 3), (65, 1), (64, 4), (66, 2), (63, 2), (63, 4)], 50)
    loop_out('eerie', s, hall(s.render('eerie'), 3.6, .32), .09)


def dream():
    s = band(Score(60, 12, 10), ('harp', HARP, 100, 40), ('slow', SLOW, 95, 80), ('fl', FLUTE, 90, 65), ('cel', CELESTA, 85, 85), ('ooh', OOH, 85, 64), ('warm', WARM, 80, 64))
    prog = [(F, M7), (G - 12, mj), (E, m7), (A - 12, m7), (D, m7), (G - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)[:3]
        arp(s, 'harp', b, c, 52, 1 / 3, (0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1)); s.n('slow', b, 4, up(c), 50); s.n('warm', b, 4, c, 50); s.n('ooh', b, 4, up(c), 42)
    line(s, 'fl', 0, prog, 21, 58, 72, 88, .6); line(s, 'cel', 24, prog[6:], 22, 45, 79, 93, .4)
    loop_out('dream', s, hall(s.render('dream'), 3.5, .3), .1)


def hope():
    s = band(Score(80, 16, 11), ('pno', PIANO, 105, 55), ('str', SLOW, 95, 75), ('cl', CLAR, 90, 45), ('vc', VC, 95, 80), ('horn', HORN, 85, 60), ('gtr', NYLON, 90, 35))
    prog = [(Eb, mj), (Bb - 12, mj), (C, mn), (Ab - 12, mj), (Eb, mj), (G - 12, mn), (Ab - 12, mj), (Bb - 12, mj)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        arp(s, 'gtr', b, c, 55, .5, (0, 2, 3, 4, 2, 3, 4, 3)); s.n('vc', b, 4, low(r) + (12 if low(r) < 40 else 0), 55); s.n('str', b, 4, up(c), 45 + (10 if i >= 8 else 0))
    mel = [(79, 1), (77, 1), (75, 2), (82, 3), (80, 1), (79, 1), (77, 1), (75, 2), (72, 4), (75, 1), (77, 1), (79, 2), (82, 3), (79, 1), (80, 2), (77, 2), (74, 4)]
    s.mel('cl', 0, mel, 60, -12); s.mel('pno', 32, mel, 65); s.mel('horn', 32, mel, 50, -12)
    loop_out('hope', s, hall(s.render('hope'), 2.4, .2), .1)


def waltz():
    s = band(Score(150, 32, 12, 3), ('str', STR, 100, 50), ('vln', VLN, 95, 70), ('pizz', PIZZ, 100, 64), ('fl', FLUTE, 90, 80), ('harp', HARP, 95, 35), ('gl', GLOCK, 70, 90), ('horn', HORN, 85, 60))
    prog = [(G - 12, mj)] * 2 + [(D, d7)] * 2 + [(D, d7)] * 2 + [(G - 12, mj)] * 2 + [(E, mn)] * 2 + [(C, mj)] * 2 + [(A - 12, m7)] * 2 + [(D, d7)] * 2
    for i, (r, q) in enumerate(prog * 2):
        b, c = i * 3, q(r)
        s.n('pizz', b, 1, low(r) + (7 if i % 2 else 0), 85); s.n('str', b + 1, .6, up(c[1:]), 55); s.n('str', b + 2, .6, up(c[1:]), 50)
        if i % 2 == 0: s.n('horn', b, 6, c[1], 45)
        arp(s, 'harp', b, up(c[:3]), 45, 1, (0, 2, 4), 3)
    mel = [(74, 1), (79, 2), (83, 3), (81, 1), (78, 2), (74, 3), (72, 1), (76, 2), (81, 3), (79, 1), (78, 1), (79, 1), (83, 3), (83, 1), (79, 2), (76, 3), (79, 1), (76, 2), (72, 3), (76, 1), (81, 2), (79, 3), (78, 3), (74, 2), (None, 1)]
    s.mel('vln', 0, mel, 80); s.mel('str', 48, mel, 85); s.mel('fl', 48, mel, 65, 12); s.mel('gl', 48, mel, 45, 12)
    loop_out('waltz', s, hall(s.render('waltz'), 2.4, .22), .11)


def spring():
    s = band(Score(66, 12, 13), ('pno', PIANO, 105, 60), ('fl', FLUTE, 85, 75), ('slow', SLOW, 85, 50), ('harp', HARP, 90, 40), ('ob', OBOE, 80, 55))
    prog = [(C, mj), (G - 12, mj), (A - 12, mn), (F, mj), (C, mj), (E, mn), (F, mj), (G - 12, mj), (A - 12, mn), (F, mj), (C, mj), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 50); arp(s, 'pno', b, c, 40, 1, (0, 2, 4, 3), 4, 3); s.n('slow', b, 4, up(c), 38)
        if i % 3 == 1: s.mel('fl', b + 1, [(c[2] + 24, .25), (c[0] + 36, .25), (c[1] + 36, .75)], 50)
    s.mel('pno', 0, [(76, 1), (74, 1), (72, 2), (79, 3), (81, 1), (79, 1), (76, 1), (72, 2), (77, 4)], 58)
    s.mel('ob', 16, [(76, 2), (79, 2), (79, 3), (76, 1), (77, 2), (81, 2), (79, 4), (76, 1), (74, 1), (72, 2), (72, 4), (76, 4), (74, 4)], 50)
    loop_out('spring', s, hall(s.render('spring'), 2.6, .22), .1)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars. Sparse opening, a build, a hush, and a last chord."""
    s = band(Score(120, 15, 14), ('pno', PIANO, 115, 60), ('str', STR, 100, 50), ('slow', SLOW, 100, 78), ('vc', VC, 105, 80), ('cb', CB, 105, 64), ('ch', CHOIR, 100, 64), ('horn', HORN, 105, 55),
             ('tbn', TBN, 95, 75), ('timp', TIMP, 105, 64), ('cel', CELESTA, 90, 90), ('vln', VLN, 100, 45), ('trem', TREM, 90, 40), ('dr', None, 100, 64)); P = Perc(s, 1)
    prog = [CH[0], CH[1], CH[2], CH[3], CH[0], CH[1], (F, mn), (G - 12, mj), (Ab - 12, mj), (Bb - 12, mj), (C, mn), (G - 12, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        arp(s, 'pno', b, up(c), 62, .5, (0, 2, 3, 4, 5, 4, 3, 2)); s.n('cb', b, 4, low(r), 70 + i * 3); s.n('slow', b, 4, c, 60 + i * 3)
        if i % 2 == 0: P.hit('lo', b, .7)
        if i >= 3:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 95 if k % 3 == 0 else 75)
            s.n('trem', b, 4, up(c), 60); P.hit('lo', b + 1.5, .5); P.hit('mid', b + 3, .5, .3)
        if i >= 6:
            s.n('ch', b, 4, up(c), 90)
            for k, v in ((0, 110), (1.5, 90), (3, 100)): s.n('timp', b + k, .4, r if r < 53 else r - 12, v); s.n('tbn', b + k, .5, c, 85)
            for k in range(8): s.n('dr', b + k * .5, .2, 38, 65 if k % 2 == 0 else 45)
        if i in (3, 6, 9): s.n('dr', b, 2, 49, 100); P.hit('lo', b, 1.1)
    s.mel('pno', 0, THEME[:10], 90); s.mel('horn', 16, THEME[10:], 105, -12); s.mel('str', 16, THEME[10:], 95); s.mel('vln', 16, THEME[10:], 85, 12)
    fin = [(80, 2), (84, 2), (82, 2), (86, 2), (87, 3), (86, 1), (83, 2), (86, 2)]
    s.mel('horn', 32, fin, 115, -12); s.mel('str', 32, fin, 110); s.mel('ch', 32, fin, 100, -12)
    s.mel('pno', 50, [(75, 1), (74, 1), (72, 4)], 80); s.n('slow', 52, 8, up(mj(C)), 70); s.n('pno', 52, 8, [36, 48, 55, 64], 80); s.n('cel', 53, 4, [84, 88, 91], 60); P.hit('lo', 52, .8)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .35), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .15))


if __name__ == '__main__':
    names = sys.argv[3:] or ['title', 'author', 'ilium', 'war', 'dread', 'lament', 'dresden', 'space', 'eerie', 'dream', 'hope', 'waltz', 'spring']
    for n in names: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/slaughterhouse-five/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
