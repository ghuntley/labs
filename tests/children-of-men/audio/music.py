# Original score for The Children of Men, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/children-of-men/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/children-of-men'))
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
    x = hp(x, 38); x = x - 0.2 * lp(x, 120) - 0.25 * bp(x, 1200, 3500) + 0.3 * hp(x, 4000)  # leave room for voices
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
    os.makedirs(f'{GAME}/assets/music', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{WORK}/{name}_m.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', f'{GAME}/assets/music/{name}.mp3'], check=True)
    LENS[name] = round(n / SR, 4); print(name, LENS[name], flush=True)


mn = lambda r: [r, r + 3, r + 7]
mj = lambda r: [r, r + 4, r + 7]
up = lambda c, k=12: [p + k for p in c]
low = lambda r: r - 12 if r >= 45 else r
C, D, E, F, G, A, Bb, B = 48, 50, 52, 53, 55, 57, 58, 59
sus = lambda r: [r, r + 5, r + 7]
add9 = lambda r: [r, r + 4, r + 7, r + 14]
m9 = lambda r: [r, r + 3, r + 7, r + 14]

# The theme, in E minor: a falling sigh over a rising bass, answered upward.
THEME = [(71, 2), (72, 1), (71, 1), (67, 3), (66, 1), (64, 2), (67, 1), (71, 1), (74, 4),
         (76, 2), (74, 1), (72, 1), (71, 3), (67, 1), (69, 2), (66, 1), (63, 1), (64, 4)]
CH = [(E, mn), (C, mj), (A - 12, mn), (G - 12, mj), (C, mj), (G - 12, mj), (A - 12, mn), (E, mn)]
# The same shape in G major, for hope.
HOPE = [(74, 2), (76, 1), (74, 1), (71, 3), (69, 1), (67, 2), (71, 1), (74, 1), (79, 4),
        (78, 2), (76, 1), (74, 1), (76, 3), (72, 1), (71, 2), (69, 1), (72, 1), (71, 4)]
CHH = [(G - 12, mj), (E, mn), (C, mj), (G - 12, mj), (D, mj), (C, mj), (D, sus), (G - 12, mj)]


def ens(s, *names):
    K = {'pno': (PIANO, 105, 58), 'vc': (VC, 105, 78), 'vln': (VLN, 95, 45), 'vla': (41, 100, 60), 'cb': (CB, 100, 70), 'str': (STR, 95, 50), 'slow': (SLOW, 100, 76), 'trem': (TREM, 90, 40),
         'pizz': (PIZZ, 100, 50), 'harp': (HARP, 95, 35), 'ch': (CHOIR, 95, 64), 'ooh': (OOH, 95, 64), 'org': (ORGAN, 80, 64), 'cl': (CLAR, 95, 48), 'ob': (OBOE, 90, 70), 'eh': (EH, 95, 70),
         'fl': (FLUTE, 90, 72), 'bsn': (BSN, 95, 60), 'horn': (HORN, 100, 55), 'tbn': (TBN, 95, 75), 'timp': (TIMP, 105, 64), 'cel': (CELESTA, 85, 85), 'gtr': (NYLON, 100, 45), 'bell': (14, 70, 64), 'dr': (None, 100, 64)}
    for n in names: s.inst(n, *K[n])
    return s


def arp(s, name, b, c, vel=55, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4):
    tones = c[:3] + up(c[:3]) + up(c[:3], 24)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * 1.8, tones[pat[k % len(pat)]], vel)


def out(name, s, P=None, g=.35, sec=2.8, wet=.25, level=.1):
    a = s.render(name)
    if P: a = add(a, P.buf, g)
    loop_out(name, s, hall(a, sec, wet), level, 56)


def theme():
    s = ens(Score(60, 16, 1), 'pno', 'vc', 'vln', 'cb', 'slow', 'str', 'ooh', 'ch', 'horn', 'harp')
    for i, (r, q) in enumerate(CH + CH):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 55); arp(s, 'pno', b, c, 42, .5, (0, 2, 3, 4, 3, 2, 3, 2))
        s.n('slow', b, 4, c, 50 if i < 8 else 68); s.n('ooh' if i < 8 else 'ch', b, 4, up(c), 45 if i < 8 else 62)
        if i >= 8: s.n('cb', b, 4, low(r), 72); s.n('str', b, 4, up(c), 60)
    s.mel('vc', 0, THEME, 82, -12); s.mel('vln', 32, THEME, 78); s.mel('horn', 32, THEME, 62, -12); s.mel('str', 32, THEME, 70)
    out('theme', s, sec=3.2, wet=.3, level=.12)


def sorrow():
    s = ens(Score(54, 12, 2), 'pno', 'vc', 'slow', 'cl')
    prog = CH + [(C, mj), (A - 12, mn), (B - 12, mj), (E, mn)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('pno', b, 4, low(r), 50)
        for k, j in ((1, 2), (2, 0), (3, 1)): s.n('pno', b + k, 2, c[j] + (12 if k > 1 else 0), 38)
        if i >= 4: s.n('slow', b, 4, up(c), 42)
    s.mel('pno', 0, THEME[:10], 58); s.mel('vc', 16, THEME[10:], 72, -12)
    s.mel('cl', 32, [(67, 3), (64, 1), (64, 2), (60, 2), (63, 3), (66, 1), (64, 4)], 58)
    out('sorrow', s, level=.09)


def elegy():
    s = ens(Score(52, 12, 3), 'str', 'slow', 'vc', 'vla', 'vln', 'cb', 'ooh')
    prog = [(A - 12, mn), (E, mn), (F, mj), (C, mj), (D, mn), (A - 12, mn), (E, mj), (A - 12, mn), (F, mj), (D, mn), (E, sus), (E, mj)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 62); s.n('slow', b, 4.1, c, 62); s.n('vla', b, 4, c[1] + 12, 55); s.n('vc', b, 2, c[0], 62); s.n('vc', b + 2, 2, c[2] - 12 if c[2] > 55 else c[2], 58)
        if i >= 8: s.n('ooh', b, 4, up(c), 50)
    s.mel('vln', 0, [(76, 3), (74, 1), (71, 4), (72, 2), (74, 1), (72, 1), (67, 4), (69, 2), (74, 2), (72, 3), (71, 1), (68, 2), (71, 2), (69, 4), (77, 3), (76, 1), (74, 2), (77, 2), (76, 4), (76, 2), (71, 2)], 64)
    out('elegy', s, sec=3.4, wet=.3)


def calm():
    s = ens(Score(72, 16, 4), 'pno', 'cl', 'vc', 'slow', 'harp', 'fl')
    prog = [(F, mj), (D, mn), (Bb - 12, mj), (C, mj), (F, mj), (A - 12, mn), (G - 12, mn), (C, sus)] * 2
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('vc', b, 4, low(r), 48); arp(s, 'pno', b, c, 40, 1, (0, 2, 4, 3)); s.n('slow', b, 4, up(c), 36)
        if i % 4 == 3: arp(s, 'harp', b + 2, up(c), 40, .25, (0, 1, 2, 3, 4, 5, 6, 7), 2)
    s.mel('cl', 0, [(69, 2), (72, 2), (74, 3), (72, 1), (70, 2), (69, 1), (67, 1), (67, 4), (None, 4), (72, 2), (76, 2), (74, 2), (70, 2), (72, 4)], 58)
    s.mel('fl', 32, [(77, 3), (76, 1), (74, 4), (74, 2), (77, 2), (76, 4), (None, 4), (76, 2), (72, 2), (70, 2), (74, 2), (72, 4)], 52)
    out('calm', s, level=.085)


def memory():
    s = ens(Score(84, 24, 5, 3), 'harp', 'gtr', 'ob', 'fl', 'slow', 'vc', 'cel', 'cl')
    prog = [(D, mj), (B - 12, mn), (G - 12, mj), (A - 12, mj), (D, mj), (F + 1, mn), (G - 12, mj), (A - 12, sus)] * 3
    for i, (r, q) in enumerate(prog):
        b, c = i * 3, q(r)
        s.n('vc', b, 3, low(r), 50); arp(s, 'harp', b, c, 48, .5, (0, 2, 3, 4, 5, 4), 3); s.n('slow', b, 3, up(c), 38)
        if i >= 16: s.n('cel', b, 1, c[2] + 24, 40); s.n('cel', b + 1.5, 1, c[1] + 24, 34)
    m = [(78, 2), (76, 1), (74, 3), (74, 1), (76, 1), (78, 1), (76, 3), (81, 2), (78, 1), (76, 2), (73, 1), (74, 1.5), (71, .5), (74, 1), (76, 3)]
    s.mel('ob', 0, m, 60); s.mel('fl', 24, m, 58); s.mel('cl', 24, [(p, 3) for p in (66, 66, 67, 64, 66, 69, 67, 64)], 48)
    s.mel('ob', 48, m, 55); s.mel('fl', 48, m, 45, 12)
    out('memory', s, level=.09)


def hope():
    s = ens(Score(66, 16, 6), 'pno', 'str', 'slow', 'vc', 'cb', 'fl', 'horn', 'harp', 'ooh')
    for i, (r, q) in enumerate(CHH + CHH):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 55 if i < 8 else 70); arp(s, 'pno', b, c, 45); s.n('slow', b, 4, c, 50 if i < 8 else 65)
        if i >= 8: s.n('ooh', b, 4, up(c), 55); s.n('str', b, 4, up(c), 55)
    s.mel('fl', 0, HOPE, 62); s.mel('str', 32, HOPE, 75); s.mel('horn', 32, HOPE, 58, -12)
    out('hope', s, sec=3, wet=.28, level=.11)


def birth():
    s = ens(Score(58, 12, 7), 'ch', 'ooh', 'str', 'slow', 'cb', 'harp', 'horn', 'cel', 'vln', 'timp')
    prog = CHH + [(C, mj), (D, mj), (E, mn), (D, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 70); s.n('slow', b, 4, c, 65); s.n('ch', b, 4, up(c), 68); s.n('ooh', b, 4, up(c, 24)[:2], 45)
        arp(s, 'harp', b, up(c), 50, .5, (0, 2, 4, 5, 6, 5, 4, 2))
        if i % 4 == 0: s.n('timp', b, 2, low(r) + 12, 55)
    s.mel('vln', 0, HOPE, 72); s.mel('horn', 0, HOPE, 60, -12); s.mel('vln', 32, [(76, 4), (78, 4), (79, 4), (79, 2), (78, 2)], 72)
    out('birth', s, sec=3.6, wet=.32, level=.12)


def choir():
    """Four-part polyphony in the manner of an English anthem."""
    s = ens(Score(60, 12, 8), 'ch', 'ooh', 'org')
    S = [(67, 4), (69, 2), (71, 2), (72, 4), (71, 4), (69, 2), (67, 2), (66, 4), (67, 2), (71, 2), (74, 4), (72, 2), (71, 2), (69, 4), (67, 2), (66, 2), (67, 4)]
    Al = [(62, 4), (64, 2), (67, 2), (67, 4), (67, 4), (64, 4), (62, 4), (62, 2), (67, 2), (67, 4), (64, 2), (67, 2), (64, 4), (62, 4), (62, 4)]
    Tn = [(59, 4), (60, 2), (62, 2), (64, 4), (62, 4), (60, 2), (59, 2), (57, 4), (59, 2), (62, 2), (59, 4), (60, 2), (62, 2), (60, 4), (59, 2), (57, 2), (59, 4)]
    Bs = [(55, 4), (57, 2), (55, 2), (48, 4), (55, 4), (57, 2), (52, 2), (50, 4), (55, 4), (55, 4), (57, 2), (55, 2), (57, 4), (50, 4), (43, 4)]
    for v, vel in ((S, 70), (Al, 60), (Tn, 60), (Bs, 66)): s.mel('ch', 0, v, vel, leg=1.02); s.mel('ooh', 0, v, vel - 15, leg=1.02)
    for v in (Tn, Bs): s.mel('org', 0, v, 40)
    out('choir', s, sec=4.5, wet=.45, level=.1)


def mystery():
    s = ens(Score(64, 12, 9), 'pizz', 'slow', 'cb', 'cl', 'cel', 'vc', 'harp')
    prog = [(E, mn), (E, mn), (C, mj), (C, mj), (A - 12, mn), (F, mj), (E, mn), (B - 12, mj), (C, mj), (A - 12, mn), (F, mj), (B - 12, sus)]
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        s.n('cb', b, 4, low(r), 55); s.n('slow', b, 4, [c[0] + 12, c[2] + 12], 40)
        for k, j in ((0, 0), (1, 2), (1.5, 1), (3, 2)): s.n('pizz', b + k, .5, c[j] + 12, 58)
        if i % 2: s.n('cel', b + 2, 1, c[1] + 24, 42); s.n('cel', b + 2.5, 1, c[2] + 24, 38)
    s.mel('cl', 8, [(67, 3), (66, 1), (64, 4), (None, 4), (65, 2), (69, 2), (67, 4), (66, 4)], 55)
    s.mel('vc', 32, [(55, 3), (52, 1), (57, 4), (57, 2), (53, 2), (54, 4)], 60)
    out('mystery', s, level=.085)


def tense():
    s = ens(Score(80, 16, 10), 'cb', 'vc', 'trem', 'slow', 'pno', 'horn', 'timp'); P = Perc(s)
    prog = [E, E, F, E, E, E, C, B - 12, E, E, G - 12, F + 1, C, C, B - 12, B - 12]
    for i, r in enumerate(prog):
        b = i * 4; c = mj(r) if r in (F, C, B - 12, G - 12) else mn(r)
        for k in range(8): s.n('vc', b + k * .5, .3, low(r) + (12 if k in (3, 6) else 0), 70 if k in (0, 3, 6) else 50)
        s.n('cb', b, 4, low(r), 60); s.n('trem', b, 4, [c[2] + 12, c[0] + 24 + (1 if i % 4 == 3 else 0)], 36)
        if i % 2 == 0: P.hit('lo', b, .45); P.hit('lo', b + .5, .3)
        if i >= 8: s.n('slow', b, 4, c, 48); s.n('pno', b + 2, 2, c[1] + 24, 40)
    s.mel('horn', 32, [(52, 3), (53, 1), (52, 4), (55, 3), (54, 1), (54, 4)], 55)
    out('tense', s, P, .3, 2.4, .22, .1)


def danger():
    s = ens(Score(112, 20, 11), 'cb', 'vc', 'str', 'trem', 'horn', 'tbn', 'timp', 'ch', 'dr'); P = Perc(s)
    prog = CH + [(E, mn), (E, mn), (F, mj), (E, mn)] + CH
    for i, (r, q) in enumerate(prog):
        b, c = i * 4, q(r)
        for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 92 if k % 3 == 0 else 72)
        for k in range(16): s.n('str', b + k * .25, .15, c[[0, 1, 2, 1][k % 4]] + 12, 62 if k % 4 == 0 else 45)
        s.n('cb', b, 4, low(r), 85); s.n('timp', b, .5, low(r) + 12, 90); s.n('timp', b + 2.5, .5, low(r) + 12, 75)
        P.hit('lo', b, .8); P.hit('mid', b + 1.5, .5, -.3); P.hit('mid', b + 3, .55, .3); P.hit('hi', b + 3.5, .35)
        if i % 2 == 0: s.n('tbn', b, 1, c[:2], 80)
        if i >= 12: s.n('ch', b, 4, up(c), 70)
    s.mel('horn', 0, THEME, 88, -12); s.mel('horn', 48, THEME, 95, -12); s.mel('trem', 48, THEME, 80)
    out('danger', s, P, .4, 2.2, .18, .13)


def ritual():
    s = ens(Score(96, 16, 12), 'cb', 'vc', 'trem', 'ch', 'ooh', 'tbn', 'timp', 'dr'); P = Perc(s)
    for i in range(16):
        b = i * 4; r = [E, E, F, E, E, E, Bb - 12, B - 12][i % 8]
        for k, (n, g) in enumerate(((0, 'lo'), (.75, 'mid'), (1.5, 'lo'), (2, 'hi'), (2.5, 'mid'), (3, 'lo'), (3.25, 'hi'), (3.5, 'mid'))): P.hit(g, b + n, .9 if g == 'lo' else .6, (k % 3 - 1) * .4)
        s.n('cb', b, 4, low(r), 85); s.n('trem', b, 4, [r + 12, r + 13 + 6, r + 24], 50)
        for k in (0, 1.5, 3): s.n('vc', b + k, .4, low(r) + 12, 90); s.n('dr', b + k, .2, 39, 70)
        if i >= 4: s.n('ch', b, 1, [r + 12, r + 19], 85); s.n('ch', b + 1.5, .5, [r + 12, r + 19], 70); s.n('ch', b + 3, 1, [r + 13, r + 19], 80)
        if i >= 8 and i % 2 == 0: s.n('tbn', b, 3, [low(r), low(r) + 6], 75)
    out('ritual', s, P, .5, 2, .2, .13)


def duel():
    s = ens(Score(60, 8, 13), 'cb', 'vc', 'trem', 'vln', 'timp', 'pno', 'horn'); P = Perc(s)
    for i in range(8):
        b = i * 4
        s.n('cb', b, 4, 40, 80); s.n('trem', b, 4, [64 + (i // 2), 71 + (i // 4)], 45 + i * 4)
        for k in range(4): P.hit('lo', b + k, .5); P.hit('lo', b + k + .3, .3)
        s.n('pno', b, 4, [28, 40], 70)
    s.mel('vc', 0, THEME[:10], 80, -12); s.mel('vln', 16, THEME[10:], 70)
    out('duel', s, P, .4, 2.6, .22, .12)


def trailer():
    """Thirty seconds at 120 bpm: hushed, rising, a held breath, then release."""
    s = ens(Score(120, 15, 14), 'pno', 'vc', 'vln', 'cb', 'str', 'slow', 'trem', 'ch', 'ooh', 'horn', 'tbn', 'timp', 'harp', 'dr'); P = Perc(s, 1)
    prog = [(E, mn), (C, mj), (A - 12, mn), (G - 12, mj), (C, mj), (G - 12, mj), (A - 12, mn), (B - 12, mj), (E, mn), (C, mj), (A - 12, mn), (B - 12, mj), (G - 12, mj), (C, mj), (G - 12, mj)]
    for i, (r, q) in enumerate(prog[:14]):
        b, c = i * 4, q(r)
        if i == 11:
            s.n('trem', b, 4, [83, 84], 60); s.n('cb', b, 4, 35, 80)
            for k in range(8): s.n('timp', b + 2 + k * .25, .25, 47, 60 + k * 8)
            continue
        s.n('cb', b, 4, low(r), 70 + i * 3); s.n('slow', b, 4, c, 60 + i * 3)
        if i < 4: arp(s, 'pno', b, up(c), 62); s.n('ooh', b, 4, up(c), 60)
        if i == 0: P.hit('lo', b, .8)
        if 4 <= i < 11:
            for k in range(8): s.n('vc', b + k * .5, .3, c[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 80)
            s.n('trem', b, 4, up(c), 70)
            for k in (0, 1.5, 3): s.n('timp', b + k, .4, low(r) + 12, 105); P.hit('lo', b + k, .9)
            P.hit('mid', b + 2.5, .7, -.3); P.hit('hi', b + 3.5, .6, .3)
            if i >= 8:
                s.n('ch', b, 4, up(c), 100)
                for k in (0, 1.5, 3): s.n('tbn', b + k, .6, c, 95)
                for k in range(8): s.n('dr', b + k * .5, .2, 38, 60 + k * 4)
        if i >= 12: s.n('ch', b, 4, up(c) + [c[0] + 24], 105); s.n('str', b, 4, up(c), 100); arp(s, 'harp', b, up(c), 80, .25, (0, 1, 2, 3, 4, 5, 6, 7)); s.n('horn', b, 4, c, 90)
        if i in (4, 8, 12): s.n('dr', b, 2, 49, 100); P.hit('lo', b, 1.2)
    s.mel('vc', 0, THEME, 90, -12); s.mel('horn', 16, THEME[10:], 100, -12)
    s.mel('horn', 32, THEME[:9], 112, -12); s.mel('str', 32, THEME[:9], 105); s.mel('vln', 32, THEME[:9], 95, 12)
    fin = [(74, 2), (76, 1), (74, 1), (76, 2), (79, 2), (79, 6)]
    s.mel('vln', 48, fin, 105, 12); s.mel('str', 48, fin, 110); s.mel('horn', 48, fin, 105, -12)
    c = mj(G - 12)
    s.n('str', 56, 6, up(c) + up(c, 24), 110); s.n('ch', 56, 6, up(c), 110); s.n('cb', 56, 6, 31, 110); s.n('pno', 56, 6, [31, 43, 55, 67], 110); s.n('tbn', 56, 6, c, 90)
    P.hit('lo', 56, 1.3); s.n('timp', 56, 2, 43, 110)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'sorrow', 'elegy', 'calm', 'memory', 'hope', 'birth', 'choir', 'mystery', 'tense', 'danger', 'ritual', 'duel']
if __name__ == '__main__':
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';'))
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/children-of-men/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
