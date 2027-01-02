# Original score for Time Enough for Love, rendered with FluidSynth and a General MIDI soundfont.
# python3 tests/time-enough-for-love/audio/music.py <soundfont.sf2> <work dir> [names...]
import sys, os, subprocess, random, struct, wave, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/time-enough-for-love'))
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
STEEL, BANJO, ACC, HARM, HONKY, PICC, EP, VIBES, MARIMBA, FIDDLE, PAD2, WHISTLE, BRASS2, TUBULAR = 25, 105, 21, 22, 3, 72, 4, 11, 12, 110, 88, 78, 61, 14

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def pitch(t):
    i = 1; v = NOTE[t[0]]
    while t[i] in '#b': v += 1 if t[i] == '#' else -1; i += 1
    return 12 * (int(t[i:]) + 1) + v
def M(text):
    """'D5:1.5 A4 r:1' -> [(74, 1.5), (69, 1), (None, 1)]"""
    out = []
    for t in text.replace('|', ' ').split():
        p, _, d = t.partition(':'); out.append((None if p == 'r' else pitch(p), float(d or 1)))
    return out
Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), 's': (0, 2, 7), '5': (0, 7, 12), '6': (0, 4, 7, 9), 'd': (0, 3, 6, 9)}
def chords(text):
    out = []
    for t in text.split():
        k = 2 if len(t) > 1 and t[1] in '#b' else 1
        r = 48 + (NOTE[t[0]] + (1 if t[1:k] == '#' else -1 if t[1:k] == 'b' else 0)) % 12
        out.append((r, [r + i for i in Q[t[k:]]]))
    return out
bass = lambda r: r - 12 if r >= 50 else r
def voice(c, lo=55):
    return sorted(lo + (p - lo) % 12 for p in c)


def band(s, *extra):
    for a in (('str', STR, 100, 50), ('slow', SLOW, 100, 78), ('cb', CB, 100, 70), ('vc', VC, 105, 80), ('vln', VLN, 100, 45), ('horn', HORN, 100, 55), ('harp', HARP, 100, 35), ('fl', FLUTE, 95, 70), ('dr', None, 100, 64)) + extra: s.inst(*a)
    return s
def kit(s, *a):
    for x in a: s.inst(*x)
    return s
def arp(s, name, b, c, vel=60, step=.5, pat=(0, 1, 2, 3, 4, 3, 2, 1), beats=4, ring=1.8):
    tones = c + up(c) + up(c, 24) + up(c, 36)
    for k in range(int(beats / step)): s.n(name, b + k * step, step * ring, tones[pat[k % len(pat)]], vel)
def pat(s, b, text, note, vel=60, step=.5):
    for k, ch in enumerate(text):
        if ch != '.': s.n('dr', b + k * step, .2, note, vel + (20 if ch == 'X' else 0))

# The wanderer's tune: a leap of a sixth, then a long look back. D major.
TUNE = M('A4 D5:1.5 E5:.5 F#5 | B5:2 A5 F#5 | G5:1.5 F#5:.5 E5 D5 | E5:3 r | A4 D5:1.5 E5:.5 F#5 | D6:2 B5 A5 | G5 E5 F#5:.5 E5:.5 C#5 | D5:3 r')
TUNECH = 'D Bm G A D Bm Em D'
TUNE2 = M('B4:1.5 D5:.5 G5:2 | F#5:1.5 E5:.5 D5:2 | E5 G5 B5 A5:.5 G5:.5 | F#5:3 r | G5:1.5 F#5:.5 E5 B4 | D5:1.5 E5:.5 F#5:2 | E5 D5 C#5 E5 | A4:3 r')
TUNE2CH = 'G D Em Bm G Bm A A7'
# the same tune in the minor, for darker hours
DARK = M('A4 D5:1.5 E5:.5 F5 | Bb5:2 A5 F5 | G5:1.5 F5:.5 E5 D5 | E5:3 r | A4 D5:1.5 E5:.5 F5 | D6:2 Bb5 A5 | G5 E5 F5:.5 E5:.5 C#5 | D5:3 r')
DARKCH = 'Dm Bb Gm A Dm Bb Gm Dm'


def theme():
    s = band(Score(76, 16, 31), ('gtr', STEEL, 100, 40), ('timp', TIMP, 95, 64), ('ch', OOH, 90, 64), ('ob', OBOE, 95, 75))
    for i, (r, c) in enumerate(chords(TUNECH + ' ' + TUNE2CH)):
        b = i * 4; big = i >= 8
        s.n('cb', b, 4, bass(r), 70 + big * 12); s.n('slow', b, 4, voice(c), 55 + big * 15)
        arp(s, 'gtr', b, voice(c, 50), 52, .5, (0, 2, 3, 4, 5, 4, 3, 2))
        if big: s.n('ch', b, 4, voice(c, 62), 55); arp(s, 'harp', b, voice(c, 62), 45, .5, (0, 2, 4, 3))
        if i % 4 == 0: s.n('timp', b, 1, bass(r) + 12 if r < 52 else bass(r), 65)
    s.mel('horn', 0, TUNE, 82, -12); s.mel('fl', 16, TUNE[13:], 55)
    s.mel('str', 32, TUNE2, 88, 12); s.mel('vc', 32, TUNE2, 78, -12); s.mel('ob', 32, TUNE2, 55)
    loop_out('theme', s, hall(s.render('theme'), 3, .25))


def frame():
    """The Archives: wry, unhurried, a little futuristic."""
    s = kit(Score(92, 16, 32), ('ep', EP, 100, 50), ('vib', VIBES, 95, 85), ('bs', UPRIGHT, 105, 64), ('pad', WARM, 80, 64), ('cl', CLAR, 95, 55), ('tp', MTRPT, 90, 72), ('dr', None, 75, 64))
    for i, (r, c) in enumerate(chords('Dm7 G7 CM7 Am7 FM7 E7 Am7 A7 Dm7 G7 Em7 A7 FM7 E7 Am7 A7')):
        b = i * 4; v = voice(c, 57)
        for k, d in ((0, 0), (1.5, 0), (2, 7), (3.5, 5)): s.n('bs', b + k, .8, bass(r) + d, 78 if k == 0 else 62)
        for k in (0, 1.5, 3): s.n('ep', b + k, 1.2, v, 52)
        s.n('pad', b, 4, v, 40); pat(s, b, 'x.xxx.xx', 42, 28); pat(s, b, '..x...x.', 37, 45); pat(s, b, 'x..x....', 36, 50)
        if i % 2: arp(s, 'vib', b + 2, voice(c, 69), 40, .5, (0, 2, 1, 3), 2)
    s.mel('cl', 0, M('A4 D5:1.5 E5:.5 F5 | F5:1.5 E5:.5 D5 B4 | C5:1.5 D5:.5 E5 G5 | E5:3 r | A4 C5 F5:1.5 E5:.5 | D5:2 B4 G#4 | A4 C5 E5:2 | C#5:3 r'), 70)
    s.mel('tp', 32, M('F5:1.5 E5:.5 D5 A4 | B4:2 D5:2 | G5:1.5 F#5:.5 E5 B4 | C#5:3 r | C5 F5 A5:1.5 G5:.5 | G#5:2 E5:2 | E5 C5 B4 A4 | A4:3 r'), 66)
    loop_out('frame', s, hall(s.render('frame'), 2.2, .2), .1)


def intrigue():
    s = kit(Score(100, 16, 33), ('pz', PIZZ, 110, 45), ('cb', CB, 95, 64), ('slow', SLOW, 90, 75), ('bsn', BSN, 105, 70), ('cl', CLAR, 95, 50), ('mar', MARIMBA, 90, 85), ('dr', None, 80, 64))
    for i, (r, c) in enumerate(chords('Dm Dm Bb A Dm Gm Eb A ' * 2)):
        b = i * 4; v = voice(c, 50)
        for k, j in ((0, 0), (1, 2), (1.5, 3), (2.5, 2), (3, 4), (3.5, 1)): s.n('pz', b + k, .4, (v + up(v))[j], 78 if k == 0 else 60)
        s.n('cb', b, 4, bass(r), 60); s.n('slow', b, 4, [v[0] + 12, v[2] + 12], 42)
        pat(s, b, '..x...x.', 76, 35); pat(s, b, 'x.......', 41, 45)
        if i >= 8: arp(s, 'mar', b, up(v), 40, 1, (0, 2, 1, 3))
    s.mel('bsn', 0, DARK, 76, -24, .7)
    s.mel('cl', 32, M('D5:.5 r:.5 F5:.5 r:.5 A5:1.5 G5:.5 | F5:.5 E5:.5 D5:.5 r:2.5 | D5 F5 Bb5:1.5 A5:.5 | A5:2 r:2 | A5:.5 G5:.5 F5:.5 E5:.5 D5:2 | Bb4 D5 G5:2 | G5 Eb5 Bb4:2 | C#5:3 r'), 66)
    loop_out('intrigue', s, hall(s.render('intrigue'), 2.2, .2), .1)


def tale():
    """A yarn by the fire: fiddle, banjo and a lazy shuffle."""
    s = kit(Score(96, 16, 34), ('fid', FIDDLE, 95, 72), ('bj', BANJO, 85, 42), ('gtr', STEEL, 100, 55), ('bs', UPRIGHT, 100, 64), ('acc', ACC, 80, 80), ('cl', CLAR, 95, 50), ('dr', None, 80, 64))
    for i, (r, c) in enumerate(chords('G G C G Em C D D G G C G Em C D G')):
        b = i * 4; v = voice(c, 55)
        for k in range(4):
            if k % 2 == 0: s.n('bs', b + k, .9, bass(r) + (7 if k else 0), 78)
            else: s.n('gtr', b + k, .5, v, 58)
        arp(s, 'bj', b, voice(c, 62), 42, .5, (0, 2, 3, 1, 2, 3, 0, 2))
        pat(s, b, '..x...x.', 38, 25); pat(s, b, 'x.x.x.x.', 70, 30)
        if i >= 8: s.n('acc', b, 4, v, 36)
    m = M('D5:.5 G5:.5 G5 B5 A5:.5 G5:.5 | D5:1.5 B4:.5 G4:2 | C5:.5 E5:.5 G5 E5 C5 | D5:3 r | E5:.5 G5:.5 B5 B5 A5:.5 G5:.5 | E5:1.5 G5:.5 C6:2 | A5 F#5 D5 E5:.5 F#5:.5 | A5:3 r')
    m2 = M('B5:1.5 A5:.5 G5 D5 | B4 D5 G5:2 | E5:1.5 D5:.5 C5 E5 | D5:3 r | G5:.5 A5:.5 B5 G5 E5 | C6:1.5 B5:.5 A5 G5 | F#5 A5 D5 F#5 | G5:3 r')
    s.mel('fid', 0, m, 74); s.mel('cl', 32, m2, 70, -12); s.mel('fid', 48, m2[13:], 55)
    loop_out('tale', s, hall(s.render('tale'), 1.8, .16), .1)


def hearth():
    s = kit(Score(66, 12, 35), ('gtr', NYLON, 110, 50), ('vc', VC, 100, 78), ('slow', SLOW, 85, 60), ('acc', ACC, 85, 70), ('pno', PIANO, 95, 55))
    for i, (r, c) in enumerate(chords('D Bm G A D Bm Em A G D Em A')):
        b = i * 4
        s.n('gtr', b, 4, bass(r), 62); arp(s, 'gtr', b, voice(c, 52), 50, .5, (2, 3, 4, 5, 4, 3, 2, 3))
        s.n('slow', b, 4, voice(c, 60), 38 if i < 4 else 50)
    s.mel('acc', 0, TUNE[:13], 56, -12)
    s.mel('vc', 16, TUNE[13:], 78, -12)
    s.mel('pno', 32, M('B5:2 A5 G5 | F#5:2 D5:2 | E5 G5 F#5 E5 | E5:4'), 60)
    loop_out('hearth', s, hall(s.render('hearth'), 2.4, .22), .1)


def space():
    s = band(Score(104, 20, 36), ('pad', PAD2, 85, 64), ('timp', TIMP, 100, 64), ('tpt', TPT, 90, 70), ('ch', CHOIR, 90, 64), ('tbn', TBN, 90, 75)); P = Perc(s)
    prog = chords('D E Bm G D E G A ' + TUNECH + ' G A Bm A')
    for i, (r, c) in enumerate(prog):
        b = i * 4; v = voice(c, 55)
        for k in range(8): s.n('str', b + k * .5, .3, (v + up(v))[[0, 2, 3, 2, 1, 2, 4, 2][k]], 70 if k in (0, 3, 6) else 52)
        s.n('cb', b, 4, bass(r), 78); s.n('pad', b, 4, voice(c, 62), 50); s.n('slow', b, 4, v, 55)
        P.hit('lo', b, .5); P.hit('mid', b + 1.5, .3, -.3); P.hit('mid', b + 3, .35, .3)
        if i >= 8: s.n('ch', b, 4, voice(c, 60), 58); s.n('tbn', b, 1.5, v[:2], 62)
    s.mel('horn', 0, M('D4 F#4 A4:2 | G#4:3 E4 | F#4:2 D4 B3 | D4:4 | D4 A4 A4:2 | G#4 B4 G#4:2 | G4:2 F#4 E4 | E4:4'), 85, 12)
    s.mel('tpt', 32, TUNE, 82, -12); s.mel('vln', 32, TUNE, 68); s.mel('horn', 32, TUNE, 70, -12)
    s.mel('fl', 64, M('B5:2 D6:2 | C#6:2 E6:2 | D6:2 B5:2 | A5:4'), 68)
    loop_out('space', s, hall(add(s.render('space'), P.buf, .35), 2.8, .25))


def wonder():
    s = kit(Score(66, 16, 37), ('slow', SLOW, 100, 50), ('str', STR, 90, 80), ('cb', CB, 95, 64), ('ooh', OOH, 95, 64), ('harp', HARP, 100, 35), ('cel', CELESTA, 90, 90), ('fl', FLUTE, 95, 70), ('horn', HORN, 95, 55), ('pad', WARM, 80, 64))
    for i, (r, c) in enumerate(chords('D E Bm G D E G A ' * 2)):
        b = i * 4; v = voice(c, 55)
        s.n('cb', b, 4, bass(r), 66); s.n('slow', b, 4, v + [r + 14], 60); s.n('pad', b, 4, up(v), 46); s.n('ooh', b, 4, up(v), 50)
        arp(s, 'harp', b, voice(c, 62), 50, .5, (0, 2, 4, 3, 5, 4, 2, 1))
        if i % 2: arp(s, 'cel', b + 2, voice(c, 74), 44, .25, (0, 1, 2, 3, 4, 5, 4, 3), 2)
    m = M('A5:1.5 D6:.5 F#6:2 | E6:3 B5 | D6:2 B5 A5 | B5:4 | A5 D6 D6:2 | C#6 E6 B5:2 | B5:2 A5 G5 | A5:4')
    s.mel('fl', 0, m, 68); s.mel('str', 32, m, 76, -12); s.mel('horn', 32, m, 64, -24)
    loop_out('wonder', s, hall(s.render('wonder'), 3.2, .28), .11)


def frontier():
    """Wagons west: a loping rhythm under wide horns."""
    s = band(Score(108, 24, 38), ('gtr', STEEL, 100, 40), ('harm', HARM, 85, 80), ('timp', TIMP, 95, 64), ('tpt', TPT, 85, 70), ('bs', UPRIGHT, 100, 64))
    for i, (r, c) in enumerate(chords('D D G D ' + TUNECH + ' ' + TUNE2CH + ' G D Em A')):
        b = i * 4; v = voice(c, 52)
        for k in (0, 2):
            s.n('bs', b + k, .8, bass(r) + (7 if k else 0), 80); s.n('gtr', b + k + 1, .3, v, 62); s.n('gtr', b + k + 1.5, .3, v, 52)
            s.n('dr', b + k, .2, 36, 55); s.n('dr', b + k + 1, .2, 77, 45); s.n('dr', b + k + 1.5, .2, 76, 38)
        s.n('slow', b, 4, voice(c, 57), 50 + (12 if i >= 12 else 0))
        if i >= 4:
            for k in range(4): s.n('vc', b + k, .4, bass(r) + 12, 60); s.n('vc', b + k + .75, .2, bass(r) + 12, 50)
        if i % 4 == 0: s.n('timp', b, 1, 50, 70)
    s.mel('harm', 0, M('A4:2 D5:2 | F#5:3 r | G5:2 E5:2 | D5:3 r'), 60)
    s.mel('horn', 16, TUNE, 88, -12); s.mel('str', 48, TUNE2, 85, 12); s.mel('tpt', 48, TUNE2, 62)
    s.mel('fl', 80, M('B5:2 D6:2 | A5:4 | G5:2 B5:2 | A5:3 r'), 65)
    loop_out('frontier', s, hall(s.render('frontier'), 2.4, .2), .11)


def peril():
    s = band(Score(132, 24, 39), ('trem', TREM, 90, 40), ('tbn', TBN, 100, 75), ('timp', TIMP, 105, 64), ('tpt', TPT, 90, 70)); P = Perc(s)
    for i, (r, c) in enumerate(chords('Dm Dm Bb A ' + DARKCH + ' ' + DARKCH + ' Bb C Dm A')):
        b = i * 4; v = voice(c, 50)
        for k in range(8): s.n('str', b + k * .5, .3, (v + up(v))[[0, 0, 2, 0, 3, 0, 2, 1][k]], 88 if k in (0, 3, 6) else 66)
        s.n('cb', b, 4, bass(r), 85)
        for k in (0, 1.5, 3): s.n('tbn', b + k, .5, v[:2], 80)
        P.hit('lo', b, .8); P.hit('lo', b + 1.5, .5); P.hit('mid', b + 2.5, .5, -.3); P.hit('mid', b + 3, .5, .3); P.hit('hi', b + 3.5, .4)
        pat(s, b, 'x.xxx.xx', 38, 40)
        if i >= 12: s.n('trem', b, 4, up(v, 12), 60)
    s.mel('horn', 16, DARK, 100, -12); s.mel('tpt', 48, DARK, 88, -12); s.mel('vln', 48, DARK, 80)
    s.mel('horn', 80, M('F4:2 Bb4:2 | G4:2 C5:2 | A4:4 | C#5:4'), 95)
    loop_out('peril', s, hall(add(s.render('peril'), P.buf, .4), 2.2, .18), .12)


def ragtime():
    """A parlour rag for two hands."""
    s = kit(Score(100, 24, 40), ('pno', HONKY, 105, 60, 40), ('bs', TUBA, 80, 64, 40), ('cl', CLAR, 85, 75, 50), ('dr', None, 70, 64))
    A_ = 'C C7 F C A7 D7 G7 G7'; B_ = 'F F C A7 D7 G7 C G7'
    for i, (r, c) in enumerate(chords(' '.join([A_, A_, B_]))):
        b = i * 4; v = voice(c, 55)
        for k in range(4):
            if k % 2 == 0: s.n('pno', b + k, .4, [bass(r) + (7 if k else 0) - (12 if k and r >= 52 else 0)], 78); s.n('bs', b + k, .5, bass(r) + (7 if k else 0), 50)
            else: s.n('pno', b + k, .3, v, 62)
        pat(s, b, '..x...x.', 76, 28)
    m = M('E5:.5 G5 C6:.5 A5:.5 G5 E5:.5 | E5:.5 G5 Bb5:.5 A5:.5 G5 E5:.5 | F5:.5 A5 C6:.5 D6:.5 C6 A5:.5 | G5:.5 E5:.5 C5:.5 E5 G5:.5 r | C#5:.5 E5 A5:.5 G5:.5 E5 C#5:.5 | D5:.5 F#5 A5:.5 C6:.5 A5 F#5:.5 | G5:.5 B5 D6:.5 B5:.5 G5 F5:.5 | D5:.5 F5:.5 G5:.5 B5:.5 D6 r')
    m2 = M('A5 C6:.5 A5 F5:.5 A5 | C6:.5 D6 C6:.5 A5:2 | G5 C6:.5 G5 E5:.5 G5 | A5:.5 G5 E5:.5 C#5:2 | D5:.5 F#5:.5 A5 C6 A5 | B5:.5 G5 F5:.5 D5:2 | C5:.5 E5:.5 G5:.5 C6 G5:.5 E5 | D5 F5 G5 B4')
    s.mel('pno', 0, m, 82, 0, .8); s.mel('pno', 32, m, 78, 0, .8); s.mel('cl', 32, m, 55, 0, .8); s.mel('pno', 64, m2, 80, 0, .85)
    loop_out('ragtime', s, hall(s.render('ragtime'), 1.4, .12), .1)


def war():
    """A field drum, a far bugle, and the tune gone gray."""
    s = kit(Score(80, 16, 41), ('slow', SLOW, 100, 50), ('cb', CB, 100, 64), ('tpt', TPT, 85, 75, 110), ('vc', VC, 100, 55), ('horn', HORN, 95, 60), ('timp', TIMP, 95, 64), ('dr', None, 85, 64))
    for i, (r, c) in enumerate(chords(DARKCH + ' ' + DARKCH)):
        b = i * 4
        s.n('cb', b, 4, bass(r), 70); s.n('slow', b, 4, voice(c, 52), 55)
        pat(s, b, 'X..xx.x.X.x.xxxx' if i % 2 else 'X..xX.x.X..xx.x.', 38, 38, .25)
        s.n('dr', b, .3, 35, 60); s.n('dr', b + 2, .3, 35, 45)
        if i % 4 == 0: s.n('timp', b, 1, 50, 70)
    s.mel('tpt', 0, DARK, 62, -12); s.mel('vc', 32, DARK, 82, -12); s.mel('horn', 48, DARK[13:], 66, -12)
    loop_out('war', s, hall(s.render('war'), 2.8, .25), .1)


def trailer():
    """Thirty seconds: 120 bpm, 15 bars."""
    s = band(Score(120, 15, 42), ('ch', CHOIR, 100, 64), ('timp', TIMP, 105, 64), ('tbn', TBN, 100, 75), ('tpt', TPT, 100, 70), ('gtr', STEEL, 100, 40)); P = Perc(s, 1)
    for i, (r, c) in enumerate(chords('D Bm G A D Bm G A Bm G D A A')):
        b = i * 4; v = voice(c, 52)
        s.n('cb', b, 4, bass(r), 100); s.n('slow', b, 4, v, 70 + i * 3)
        arp(s, 'gtr', b, v, 75)
        if i < 3:
            P.hit('lo', b, .8); pat(s, b, 'x..x..x.', 77, 60)
        else:
            for k in range(8): s.n('vc', b + k * .5, .3, (v + up(v))[[0, 0, 2, 0, 1, 0, 2, 1][k]], 100 if k % 3 == 0 else 82)
            for k, vv in ((0, 115), (1.5, 95), (2.5, 95), (3, 105)): s.n('timp', b + k, .4, bass(r) + 12 if r < 52 else bass(r), vv)
            P.hit('lo', b, 1); P.hit('lo', b + 1.5, .7); P.hit('mid', b + 2.5, .7, -.3); P.hit('mid', b + 3, .7, .3); P.hit('hi', b + 3.5, .6)
            pat(s, b, 'x.xxx.xx', 38, 55)
            for k in (0, 1.5, 3): s.n('tbn', b + k, .6, v, 92)
        if i >= 7: s.n('ch', b, 4, voice(c, 60), 100)
        if i in (3, 7, 11): s.n('dr', b, 2, 49, 105); P.hit('lo', b, 1.2)
    s.mel('fl', 0, TUNE[:11], 80)
    for k in range(8): s.n('timp', 10 + k * .25, .25, 45, 60 + k * 8)
    s.mel('horn', 12, M('E5:4'), 95, -12)
    lead = M('A4 D5:1.5 E5:.5 F#5 | B5:2 A5 F#5 | G5:1.5 F#5:.5 E5 D5 | E5:3 r | F#5 B5:1.5 C#6:.5 D6 | D6:2 B5 G5 | A5 F#5 D5 F#5 | E5:2 A5:2 | C#6:4')
    s.mel('horn', 16, lead, 112, -12); s.mel('str', 16, lead, 105); s.mel('tpt', 32, lead[13:], 100, -12)
    c = [50, 57, 62, 66, 69]
    s.n('str', 52, 7, up(c), 118); s.n('ch', 52, 7, up(c[:3]), 115); s.n('tbn', 52, 7, c[:3], 115); s.n('cb', 52, 7, 38, 120); s.n('tpt', 52, 7, 74, 110)
    s.n('dr', 52, 4, 49, 120); P.hit('lo', 52, 1.5)
    for k in range(16): s.n('timp', 52 + k * .25, .25, 50, 120 - k * 5)
    a = hall(add(s.render('trailer', 1, 4), P.buf, .4), 2.6, .22)[:SR * 31]
    wav(f'{WORK}/trailer_m.wav', master(a, .16))


ALL = ['theme', 'frame', 'intrigue', 'tale', 'hearth', 'space', 'wonder', 'frontier', 'peril', 'ragtime', 'war']
if __name__ == '__main__':
    for m in (TUNE, TUNE2, DARK): assert sum(d for _, d in m) == 32
    for n in sys.argv[3:] or ALL: globals()[n]()
    if LENS:
        path = f'{GAME}/js/tracks.js'; old = {}
        if os.path.exists(path): old = {k: v for k, v in json.loads(open(path).read().split('=', 1)[1].strip().rstrip(';')).items() if k in ALL}
        old.update(LENS)
        open(path, 'w').write('// Loop lengths in seconds, written by tests/time-enough-for-love/audio/music.py.\nexport const TRACKS = ' + json.dumps(old, sort_keys=True) + ';\n')
