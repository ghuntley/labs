"""A small MIDI writer and arranger on top of FluidSynth."""
import os, random, re, struct, subprocess, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR, TPB = 44100, 480
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
WORK = os.environ.get('WORK', '/tmp/au/music')

# name: (GM program, volume, pan, reverb)
KIT = {
    'pno': (0, 100, 60, 60), 'honky': (3, 100, 60, 40), 'hpsi': (6, 85, 45, 60), 'cel': (8, 90, 85, 80), 'glock': (9, 72, 90, 80), 'box': (10, 90, 75, 80),
    'vib': (11, 85, 45, 70), 'mar': (12, 100, 50, 50), 'xyl': (13, 85, 80, 60), 'bells': (14, 75, 70, 90), 'organ': (19, 85, 64, 90), 'acc': (21, 85, 75, 45),
    'gtr': (24, 105, 40, 50), 'steel': (25, 100, 85, 45), 'jazz': (26, 95, 40, 50), 'clean': (27, 90, 35, 40), 'od': (29, 72, 90, 35), 'dist': (30, 62, 35, 30),
    'up': (32, 110, 64, 30), 'ebass': (33, 105, 64, 20), 'vln': (40, 100, 45, 80), 'vla': (41, 100, 70, 80), 'vc': (42, 108, 80, 80), 'cb': (43, 108, 70, 70),
    'trem': (44, 92, 45, 80), 'pizz': (45, 112, 50, 70), 'harp': (46, 105, 35, 85), 'timp': (47, 110, 64, 75), 'str': (48, 100, 55, 85), 'slow': (49, 100, 75, 90),
    'ch': (52, 95, 64, 95), 'ooh': (53, 92, 64, 95), 'hit': (55, 85, 64, 70), 'tpt': (56, 95, 72, 70), 'tbn': (57, 100, 82, 70), 'tuba': (58, 105, 70, 60),
    'mtpt': (59, 95, 70, 60), 'horn': (60, 112, 50, 85), 'brass': (61, 95, 70, 70), 'sax': (65, 95, 60, 50), 'bsax': (67, 100, 60, 40), 'ob': (68, 95, 70, 80),
    'eng': (69, 100, 65, 80), 'bsn': (70, 112, 60, 70), 'cl': (71, 100, 55, 75), 'picc': (72, 75, 75, 75), 'fl': (73, 105, 70, 80), 'rec': (74, 95, 70, 75),
    'pan': (75, 95, 60, 85), 'whis': (78, 80, 70, 70), 'oca': (79, 90, 60, 80), 'warm': (89, 80, 64, 90), 'halo': (94, 80, 64, 90), 'sitar': (104, 85, 50, 70),
    'banjo': (105, 85, 85, 40), 'kal': (108, 95, 80, 70), 'pipes': (109, 62, 60, 70), 'fid': (110, 100, 45, 60), 'taiko': (116, 115, 64, 60), 'dr': (None, 100, 64, 45),
    'odr': (48, 100, 64, 70), 'bdr': (40, 100, 64, 45),
}
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUAL = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), 'd': (0, 3, 6), 'd7': (0, 3, 6, 9), 's': (0, 5, 7), 's2': (0, 2, 7), '5': (0, 7), '+': (0, 4, 8), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), '9': (0, 4, 7, 14)}


def pc(n): return (NOTE[n[0]] + n.count('#') - n[1:].count('b')) % 12
def pitch(n):
    m = re.fullmatch(r'([A-G][#b]*)(-?\d)', n); return 12 * (int(m.group(2)) + 1) + NOTE[n[0]] + n.count('#') - n.count('b')


def mel(s, shift=0):
    """'D5:1.5 E5:.5 r:1 F#5' -> [(midi|None, beats)]. A missing length repeats the last one."""
    out, d = [], 1.0
    for tok in s.replace('|', ' ').split():
        n, _, l = tok.partition(':')
        if l: d = eval(l) if '/' in l else float(l)
        out.append((None if n == 'r' else pitch(n) + shift, d))
    return out


def length(m): return sum(d for _, d in m)


def minor(m, tonic):
    """Same tune in the parallel minor."""
    t = pc(tonic) if isinstance(tonic, str) else tonic
    return [(None if p is None else p - 1 if (p - t) % 12 in (4, 9, 11) else p, d) for p, d in m]


class Chord:
    def __init__(s, name, shift=0):
        m = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', name)
        s.root = (pc(m.group(1)) + shift) % 12; s.iv = QUAL[m.group(2)]
        s.bpc = (pc(m.group(3)) + shift) % 12 if m.group(3) else s.root
    def at(s, lo): return lo + (s.root - lo) % 12
    def bass(s, lo=36): return lo + (s.bpc - lo) % 12
    def tri(s, lo=55): r = s.at(lo); return [r + i for i in s.iv]
    def voice(s, lo=55, n=None):
        """Close voicing with every tone inside the octave above lo."""
        v = sorted(lo + (s.root + i - lo) % 12 for i in s.iv); return v[:n] if n else v
    def tone(s, k, lo=55):
        iv = [i for i in s.iv if i < 12]; r = s.at(lo); return r + iv[k % len(iv)] + 12 * (k // len(iv))


def chords(s, shift=0):
    """'D Bm G,A' -> one list of chords per bar."""
    return [[Chord(c, shift) for c in bar.split(',')] for bar in s.split()]


def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


class Score:
    def __init__(s, bpm, bars, meter=4, seed=1, swing=0.0):
        s.bpm, s.bars, s.m, s.ev, s.cc, s.ch, s.R, s.swing = bpm, bars, meter, [], [], {}, random.Random(seed), swing
    def inst(s, name, vol=None, pan=None, rev=None):
        if name in s.ch: return s.ch[name][0]
        prog, v, p, r = KIT[name]
        if name in ('dr', 'odr', 'bdr'): c = 9
        else:
            c = len([k for k in s.ch.values() if k[0] != 9]); c += c >= 9
            assert c < 16, 'too many instruments'
        s.ch[name] = (c, prog, vol or v, pan or p, r if rev is None else rev); return c
    def sw(s, b):
        if not s.swing: return b
        f = b % 1
        return b + s.swing if abs(f - .5) < .01 else b
    def n(s, name, beat, dur, p, vel=80, hum=0.012):
        if isinstance(p, (list, tuple)):
            for q in p: s.n(name, beat, dur, q, vel, hum)
            return
        c = s.inst(name)
        b = max(0, s.sw(beat) + s.R.uniform(-hum, hum))
        s.ev.append((b, max(.05, dur), c, int(max(0, min(127, p))), int(max(1, min(127, vel + s.R.randint(-5, 5))))))
    def mel(s, name, beat, notes, vel=85, tr=0, leg=0.95, k=1.0, shape=8):
        if isinstance(notes, str): notes = mel(notes)
        L, t = length(notes) or 1, 0
        for p, d in notes:
            if p is not None:
                acc = (6 if (beat % s.m) < .01 else 0) + shape * np.sin(np.pi * t / L) - shape / 2 + (4 if d >= 1.5 else 0)
                s.n(name, beat, d * k * leg, p + tr, vel + acc)
            beat += d * k; t += d
        return beat
    def expr(s, name, b0, b1, v0, v1, steps=12):
        c = s.inst(name)
        for i in range(steps + 1): s.cc.append((b0 + (b1 - b0) * i / steps, c, 11, int(v0 + (v1 - v0) * i / steps)))
    @property
    def sec(s): return s.bars * s.m * 60 / s.bpm

    # ---- accompaniment over a list of bars
    def each(s, prog, bar0=0):
        for i, bar in enumerate(prog):
            w = s.m / len(bar)
            for j, c in enumerate(bar): yield (bar0 + i) * s.m + j * w, w, c, i
    def pad(s, name, prog, bar0=0, vel=60, lo=55, n=None):
        for b, w, c, _ in s.each(prog, bar0): s.n(name, b, w, c.voice(lo, n), vel)
    def bass(s, name, prog, bar0=0, pat=((0, 4, 0),), vel=80, lo=36, leg=.95):
        """pat: (beat, dur, semitones above the bass note | 'f' fifth | 'o' octave | 't' third)"""
        for b, w, c, _ in s.each(prog, bar0):
            r = c.bass(lo)
            for t, d, iv in pat:
                if t >= w: continue
                iv = {'f': 7 if r < lo + 7 else -5, 'o': 12, 't': c.iv[1], 's': 9, 'v': 10}.get(iv, iv)
                s.n(name, b + t, min(d, w - t) * leg, r + iv, vel + (8 if t == 0 else 0))
    def arp(s, name, prog, bar0=0, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=.5, vel=60, lo=55, ring=1.8):
        for b, w, c, _ in s.each(prog, bar0):
            for k in range(int(round(w / step))):
                q = pat[k % len(pat)]
                if q is not None: s.n(name, b + k * step, step * ring, c.tone(q, lo), vel + (8 if k == 0 else 0))
    def comp(s, name, prog, bar0=0, pat=((1, .5), (3, .5)), vel=65, lo=55, strum=0.0):
        for b, w, c, _ in s.each(prog, bar0):
            for t, d in pat:
                if t < w:
                    for i, p in enumerate(c.voice(lo)): s.n(name, b + t + i * strum, d, p, vel)
    def walk(s, name, prog, bar0=0, vel=85, lo=36):
        flat = list(s.each(prog, bar0))
        for k, (b, w, c, _) in enumerate(flat):
            r = c.bass(lo); nxt = flat[(k + 1) % len(flat)][2].bass(lo)
            line = [r, r + c.iv[1], r + 7, nxt + (1 if nxt < r + 7 else -1)]
            for i in range(int(w)): s.n(name, b + i, .9, line[i % 4] if i < int(w) - 1 or w < 2 else line[3], vel)
    def drums(s, pat, bar0, bars, vel=90, kit='dr', step=.5, fill=0):
        """pat: {gm note: 'x..oX..'} x normal, X accent, o soft, . rest"""
        for i in range(bars):
            for note, row in pat.items():
                row = row.replace(' ', '')
                for k, ch in enumerate(row):
                    if ch == '.' or k * step >= s.m: continue
                    if fill and (i + 1) % fill == 0 and k * step >= s.m - 1: continue
                    s.n(kit, (bar0 + i) * s.m + k * step, .25, note, vel * {'x': 1, 'X': 1.2, 'o': .6}[ch], .006)
            if fill and (i + 1) % fill == 0:
                for k, t in enumerate((50, 48, 45, 43) if kit == 'dr' else (38, 38, 38, 38)): s.n(kit, (bar0 + i + 1) * s.m - 1 + k * .25, .25, t, vel * (.8 + k * .1))
    def roll(s, name, b, d, p, v0=40, v1=100, step=.125):
        n = int(d / step)
        for i in range(n): s.n(name, b + i * step, step, p, v0 + (v1 - v0) * i / max(1, n - 1), .004)
    def gliss(s, name, b, d, lo, hi, vel=60, scale=(0, 2, 4, 5, 7, 9, 11)):
        ps = [p for p in range(lo, hi + 1) if (p - lo) % 12 in scale]
        for i, p in enumerate(ps): s.n(name, b + d * i / len(ps), 1, p, vel)

    def render(s, name, loops=2, tail=4, room=.8, gain=.5):
        os.makedirs(WORK, exist_ok=True)
        out = bytearray(b'\x00\xff\x51\x03' + int(60e6 / s.bpm).to_bytes(3, 'big'))
        for c, prog, vol, pan, rev in s.ch.values():
            if prog is not None: out += bytes([0, 0xC0 | c, prog])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 10), (11, 127)): out += bytes([0, 0xB0 | c, cc, v])
        msgs, L = [], s.bars * s.m
        for l in range(loops):
            for b, d, c, p, v in s.ev:
                t0 = int((b + l * L) * TPB); t1 = max(t0 + 1, int((b + l * L + d) * TPB))
                msgs += [(t0, 2, bytes([0x90 | c, p, v])), (t1, 0, bytes([0x80 | c, p, 0]))]
            for b, c, cc, v in s.cc: msgs.append((int((b + l * L) * TPB), 1, bytes([0xB0 | c, cc, max(0, min(127, v))])))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(int(tail * s.bpm / 60 * TPB)) + b'\xff\x2f\x00'
        mp, wp = f'{WORK}/{name}.mid', f'{WORK}/{name}.wav'
        open(mp, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out)
        subprocess.run(['fluidsynth', '-ni', '-q', '-g', str(gain), '-r', str(SR), '-o', f'synth.reverb.room-size={room}', '-o', 'synth.reverb.level=0.7', '-o', 'synth.reverb.damp=0.35', '-o', 'synth.reverb.width=0.9', '-o', 'synth.polyphony=512', '-F', wp, SF2, mp], check=True)
        w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.0
        os.remove(wp); return a


def flt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x, axis=0)


def hall(x, sec=2.2, wet=.15, seed=3):
    r = np.random.default_rng(seed); n = int(SR * sec); t = np.arange(n) / SR; out = x.copy()
    for c in range(2):
        ir = flt(r.standard_normal(n), 'low', 5500) * np.exp(-t * 6.9 / sec); ir[:int(SR * .018)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] += fftconvolve(x[:, c], ir)[:len(x)] * wet
    return out


def master(x, lufs=-18):
    import pyloudnorm
    x = flt(x, 'high', 35); x = x - .25 * flt(x, 'low', 160) + .35 * flt(x, 'high', 4000)
    x = x * 10 ** ((lufs - pyloudnorm.Meter(SR).integrated_loudness(x)) / 20)
    return np.where(np.abs(x) > .7, np.sign(x) * (.7 + .28 * np.tanh((np.abs(x) - .7) / .28)), x)


def mp3(path, a, kbps=64, rate=32000):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ch = 1 if a.ndim == 1 else a.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-ar', str(rate), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', path], input=a.astype('<f4').tobytes(), check=True)
