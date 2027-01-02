#!/usr/bin/env python3
"""Original score for The Hangover, rendered with FluidSynth and the FluidR3_GM soundfont.

  python3 tests/the-hangover/sound/music.py [soundfont.sf2] [work dir] [cue ...]

Each cue loops seamlessly. Livelier cues come as two stems of equal length: <cue>.mp3 and <cue>-hi.mp3,
which the game fades in with intensity.
"""
import sys, os, subprocess, random, struct, wave, json, re
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/the-hangover'))
SF2 = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/sounds/sf2/FluidR3_GM.sf2'
WORK = sys.argv[2] if len(sys.argv) > 2 else '/tmp/hg-music'
OUT = f'{GAME}/assets/sound/music'
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
TEMPO = {k: int(v) for k, v in re.findall(r'(\w+): (\d+)', re.search(r'TEMPO = \{(.*?)\}', open(f'{GAME}/js/core/catalog.js').read()).group(1))}
SR, TPB = 44100, 480

I = dict(piano=0, ep=4, clav=7, celesta=8, glock=9, vibes=11, marimba=12, xylo=13, organ=16, organ2=17, nylon=24, steel=25, jazzg=26, cleang=27, muteg=28,
         drive=29, dist=30, upright=32, bass=33, pick=34, slap=36, synbass=38, violin=40, cello=42, cbass=43, trem=44, pizz=45, harp=46, timp=47, strings=48,
         slow=49, synstr=50, choir=52, oohs=53, hit=55, trumpet=56, bone=57, tuba=58, muted=59, horn=60, brass=61, synbrass=62, alto=65, tenor=66, bari=67,
         oboe=68, bassoon=70, clar=71, flute=73, whistle=78, square=80, saw=81, pad=89, warm=88, sweep=95, halo=94, sitar=104, banjo=105, steeldrum=114)
K, SN, RIM, CLAP, HH, PH, OH, CR, RIDE, BELL, TAMB, COW, SHK, T1, T2, T3, CONGA, CONGAL, BONGO, CLV, TRI, CAB = 36, 38, 37, 39, 42, 44, 46, 49, 51, 53, 54, 56, 70, 50, 47, 43, 63, 64, 60, 75, 81, 69


def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


Q = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'M7': [0, 4, 7, 11], '9': [0, 4, 10, 14], 'm9': [0, 3, 10, 14], '6': [0, 4, 7, 9],
     'm6': [0, 3, 7, 9], 'sus': [0, 5, 7], 'dim': [0, 3, 6, 9], '5': [0, 7, 12], 'add9': [0, 4, 7, 14], 'mM7': [0, 3, 7, 11], '13': [0, 4, 10, 14, 21]}
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def chord(s):
    m = re.match(r'([A-G])([b#]?)(.*)', s); r = NOTE[m.group(1)] + {'b': -1, '#': 1, '': 0}[m.group(2)]
    return r % 12, Q[m.group(3)]


def pitch(s):
    m = re.match(r'([A-G])([b#]?)(-?\d)', s); return 12 * (int(m.group(3)) + 1) + NOTE[m.group(1)] + {'b': -1, '#': 1, '': 0}[m.group(2)]


class Song:
    def __init__(s, name, prog, swing=0.0, seed=1, kit=0):
        s.name, s.bpm, s.swing, s.R, s.kit = name, TEMPO[name], swing, random.Random(seed), kit
        s.prog = [chord(c) for c in prog.split()]; s.bars = len(s.prog); s.ch = {}; s.ev = []; s.two = False
    @property
    def sec(s): return s.bars * 4 * 60 / s.bpm
    def inst(s, name, kind, vol=100, pan=64, rev=50, hi=False):
        c = len(s.ch); c += c >= 9
        s.ch[name] = (c, I[kind], vol, pan, rev, 1 if hi else 0); s.two |= hi; return name
    def drums(s, vol=100, hi=False, name='dr'):
        s.ch[name] = (9, s.kit, vol, 64, 30, 1 if hi else 0); s.two |= hi
    def sw(s, b):
        f = b % 1
        return b + s.swing * (f if f <= .5 else 1 - f) * 2 / 3 * .5 if s.swing else b
    def n(s, name, b, d, p, v=80, hum=.012):
        if isinstance(p, (list, tuple)):
            for q in p: s.n(name, b, d, q, v, hum)
            return
        b = max(0, s.sw(b) + s.R.uniform(-hum, hum))
        s.ev.append((b, max(.05, d), name, int(p), int(max(1, min(127, v + s.R.randint(-6, 6))))))
    # ---- parts
    def root(s, i, lo=36): r = s.prog[i % s.bars][0]; return lo + (r - lo) % 12
    def voicing(s, i, lo=55, n=4):
        r, iv = s.prog[i % s.bars]; return sorted(lo + (r + x - lo) % 12 for x in iv[:n]) if n <= 4 else [lo + (r + x - lo) % 12 for x in iv]
    def each(s, a=0, b=None): return range(a, s.bars if b is None else b)
    def beat(s, pats, v=90, a=0, b=None, name='dr', fill=True):
        """pats: {drum: 'x...o...'} sixteen steps; x hit, o soft, X accent"""
        for i in s.each(a, b):
            last = fill and i % 8 == 7
            for d, pat in pats.items():
                st = 4 / len(pat)
                for k, c in enumerate(pat):
                    if c == '.' or (last and k * st >= 3 and d != CR): continue
                    s.n(name, i * 4 + k * st, .2, d, v * {'x': 1, 'o': .55, 'X': 1.2}[c], .006)
            if last:
                for k, d in enumerate([SN, SN, T1, T2, T3, T3][:4] if i % 16 == 7 else [T1, T2, T3, T3]): s.n(name, i * 4 + 3 + k * .25, .2, d, v * (.8 + k * .1))
            if fill and i % 8 == 0: s.n(name, i * 4, 1, CR, v * .8)
    def bassline(s, name, pat, v=90, a=0, b=None, lo=33):
        """pat: list of (beat, dur, interval) or 'walk'"""
        for i in s.each(a, b):
            r = s.root(i, lo); third = s.prog[i][1][1]
            if pat == 'walk':
                nx = s.root(i + 1, lo); nx = nx + 12 if nx < r - 5 else nx - 12 if nx > r + 7 else nx
                for k, p in enumerate([r, r + third, r + 7, nx + (1 if nx < r + 7 else -1)]): s.n(name, i * 4 + k, .9, p, v - (k % 2) * 8)
                continue
            for bt, d, iv in pat: s.n(name, i * 4 + bt, d, r + (third if iv == 't' else iv), v)
    def comp(s, name, pat, v=70, a=0, b=None, lo=55, strum=0):
        for i in s.each(a, b):
            for bt, d, *acc in pat:
                for k, p in enumerate(s.voicing(i, lo)): s.n(name, i * 4 + bt + k * strum, d, p, v + (acc[0] if acc else 0))
    def arp(s, name, order, step=.5, v=65, a=0, b=None, lo=55, d=None):
        for i in s.each(a, b):
            r, iv = s.prog[i % s.bars]; base = lo + (r - lo) % 12; tones = [base + x for x in iv] + [base + x + 12 for x in iv] + [base + 24]
            for k in range(int(4 / step)):
                o = order[k % len(order)]
                if o is not None: s.n(name, i * 4 + k * step, d or step * 1.5, tones[o % len(tones)], v + (8 if k == 0 else 0))
    def power(s, name, pat, v=85, a=0, b=None, lo=40):
        for i in s.each(a, b):
            r = s.root(i, lo)
            for bt, d in pat: s.n(name, i * 4 + bt, d, [r, r + 7, r + 12], v, .005)
    def mel(s, name, text, at=0, v=85, tr=0, leg=.92):
        """'E5:1 G5:.5 r:.5 ...' bars separated by |"""
        b = at * 4
        for bar in text.split('|'):
            assert abs(sum(float(t.partition(':')[2] or 1) for t in bar.split()) - 4) < 1e-6, (s.name, bar)
        for tok in text.replace('|', ' ').split():
            p, _, d = tok.partition(':'); d = float(d or 1)
            if p != 'r': s.n(name, b, d * leg, pitch(p) + tr, v + (6 if b % 2 == 0 else 0))
            b += d
        return b
    # ---- output
    def midi(s, layer):
        tempo = int(60e6 / s.bpm); out = bytearray(b'\x00\xff\x51\x03' + tempo.to_bytes(3, 'big'))
        for c, prog, vol, pan, rev, l in s.ch.values():
            if l != layer: continue
            out += bytes([0, 0xC0 | c, prog])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, 10)): out += bytes([0, 0xB0 | c, cc, v])
        msgs, L = [], s.bars * 4
        for rep in range(2):
            for b, d, nm, p, v in s.ev:
                c, *_, l = s.ch[nm]
                if l != layer: continue
                t0 = int((b + rep * L) * TPB); t1 = max(t0 + 1, int((b + rep * L + d) * TPB))
                msgs += [(t0, 1, bytes([0x90 | c, p, v])), (t1, 0, bytes([0x80 | c, p, 0]))]
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(TPB * 4) + b'\xff\x2f\x00'
        return b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out
    def render(s):
        n = int(round(s.sec * SR)); stems = []
        for l in range(2 if s.two else 1):
            mp, wp = f'{WORK}/{s.name}{l}.mid', f'{WORK}/{s.name}{l}.wav'; open(mp, 'wb').write(s.midi(l))
            subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.4', '-r', str(SR), '-o', 'synth.polyphony=400', '-F', wp, SF2, mp], check=True)
            w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.0
            a = np.pad(a, ((0, max(0, 2 * n - len(a))), (0, 0)))[n:2 * n]
            a = sosfilt(butter(2, 35, 'high', fs=SR, output='sos'), np.concatenate([a[-SR:], a]), axis=0)[SR:]
            stems.append(a)
        full = sum(stems); g = LEVEL.get(s.name, .11) / (np.sqrt((full ** 2).mean()) + 1e-9)
        pad = SR // 2
        for l, a in enumerate(stems):
            a = np.tanh(a * g * 1.1) / 1.1
            a = np.concatenate([a[-pad:], a, a[:pad]]).astype('<f4')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k' if l == 0 else '48k',
                            f"{OUT}/{s.name}{'-hi' if l else ''}.mp3"], input=a.tobytes(), check=True)
        print(s.name, f'{s.sec:.1f}s', len(stems), flush=True)
        return s.name, [round(n / SR, 4), len(stems)]


LEVEL = {'morning': .08, 'desert': .08, 'sentimental': .09, 'lullaby': .08, 'chant': .07, 'ballad': .1, 'menace': .1, 'sneak': .09, 'mystery': .09}
SONGS = {}
def song(f): SONGS[f.__name__] = f; return f

ROCK = {K: 'x.....x.x.......', SN: '....x.......x...', HH: 'x.o.x.o.x.o.x.o.'}
DRIVE = {K: 'x...x...x...x...', SN: '....x.......x..o', HH: 'xoxoxoxoxoxoxoxo'}
FUNK = {K: 'x..x..x...x..x..', SN: '....x..o.o..x..o', HH: 'xoxoxoxoxoxoxoxo'}
FOUR = {K: 'x...x...x...x...', CLAP: '....x.......x...', OH: '..x...x...x...x.', HH: 'o.o.o.o.o.o.o.o.'}
SWING = {RIDE: 'x...x..xx...x..x', PH: '....x.......x...', K: 'o.......o.......'}
HALF = {K: 'x......x..x.....', SN: '........x.......', HH: 'x.x.x.x.x.x.x.x.'}
E8 = [(k * .5, .45, 0) for k in range(8)]
OCT = [(k * .5, .4, 12 if k % 2 else 0) for k in range(8)]
FUNKB = [(0, .6, 0), (.75, .2, 0), (1.5, .4, 12), (2.5, .4, 10), (3, .4, 7), (3.5, .4, 't')]
OFF = [(.5, .3), (1.5, .3), (2.5, .3), (3.5, .3)]
STAB = [(0, .4, 10), (1.5, .3), (2.75, .5, 5)]

# The main theme: a cocky rising hook that trips on the way down. In E dorian.
HOOK = 'E4:.5 G4:.5 A4:.5 B4:1 r:.5 D5:.5 C#5:.5 | B4:1 G4:.5 E4:1.5 r:1 | E4:.5 G4:.5 A4:.5 B4:1 D5:.5 E5:1 | D5:.5 B4:.5 A4:.5 G4:.5 A4:2'
HOOK2 = 'E5:1 D5:.5 B4:1 r:.5 A4:.5 B4:.5 | G4:1.5 E4:.5 G4:1 r:1 | A4:.5 B4:.5 C#5:.5 E5:1 D5:.5 C#5:.5 A4:.5 | B4:3 r:1'
HOOKCH = 'Em7 A7 Em7 A7 C Bm A7 B7'


@song
def title():
    s = Song('title', HOOKCH + ' ' + HOOKCH, .3, kit=0)
    s.inst('b', 'bass', 105); s.inst('ep', 'ep', 80, 44); s.inst('g', 'muteg', 80, 88); s.inst('br', 'brass', 92, 70, 60); s.inst('sx', 'tenor', 100, 56, 60); s.inst('st', 'strings', 60, 64, 80); s.drums(100)
    s.beat(FUNK, 88); s.bassline('b', FUNKB); s.comp('ep', STAB, 62); s.comp('g', [(k * .5 + .25, .15) for k in range(8)], 50, lo=60)
    s.mel('sx', HOOK, 0); s.mel('sx', HOOK2, 4); s.mel('br', HOOK, 8, 88); s.mel('sx', HOOK, 8, 70, -12); s.mel('br', HOOK2, 12, 90); s.comp('st', [(0, 4)], 55, 8)
    return s

@song
def roadtrip():
    s = Song('roadtrip', 'A D A E A D F#m E D A E A D F#m E E')
    s.inst('b', 'pick', 100); s.inst('g1', 'drive', 72, 36); s.inst('ac', 'steel', 85, 90); s.inst('ld', 'drive', 80, 64, 60, hi=True); s.inst('g2', 'dist', 60, 96, hi=True); s.drums(100)
    s.inst('tm', 'organ', 55, 64, hi=True)
    s.beat(ROCK, 92); s.bassline('b', E8, 88); s.power('g1', [(0, 1.4), (1.5, 1), (2.5, .5), (3, .5), (3.5, .5)], 78); s.comp('ac', [(k * .5, .5, 8 if k % 2 == 0 else -8) for k in range(8)], 62, strum=.02)
    s.power('g2', [(k * .5, .45) for k in range(8)], 70, lo=52); s.comp('tm', [(0, 4)], 60)
    m = 'C#5:1 E5:.5 F#5:1 E5:.5 C#5:1 | D5:1 F#5:.5 A5:1.5 r:1 | A5:.5 F#5:.5 E5:1 C#5:1 E5:1 | B4:3 r:1'
    s.mel('ld', m, 0); s.mel('ld', 'C#5:1 E5:.5 F#5:1 E5:.5 C#5:1 | D5:1 F#5:.5 A5:1.5 B5:1 | A5:1 F#5:1 E5:.5 C#5:1.5 | B4:2 G#4:1 r:1', 4)
    s.mel('ld', 'F#5:1.5 E5:.5 D5:1 F#5:1 | E5:1.5 C#5:.5 A4:2 | B4:.5 C#5:.5 E5:1 G#5:1 B5:1 | A5:3 r:1 | F#5:1.5 E5:.5 D5:1 F#5:1 | A5:1.5 F#5:.5 C#5:2 | E5:.5 F#5:.5 G#5:1 B5:2 | G#5:1 E5:1 B4:1 r:1', 8)
    return s

@song
def swagger():
    s = Song('swagger', 'Gm7 Gm7 C9 C9 Gm7 Gm7 Eb7 D7 Gm7 Gm7 C9 C9', .2)
    s.inst('b', 'slap', 100); s.inst('c', 'clav', 80, 40); s.inst('g', 'muteg', 85, 90); s.inst('br', 'brass', 88, 70, hi=True); s.inst('sx', 'bari', 90, 50, hi=True); s.drums(98)
    s.beat(FUNK, 90); s.bassline('b', [(0, .4, 0), (.75, .2, 12), (1.5, .3, 0), (2, .2, 3), (2.25, .4, 5), (3, .3, 7), (3.5, .2, 10), (3.75, .2, 12)])
    s.comp('c', [(.5, .2), (1.25, .2), (2, .2), (2.75, .2), (3.5, .3)], 65); s.comp('g', OFF, 55, lo=62)
    s.comp('br', [(0, .5, 10), (.75, .25), (3.5, .4, 5)], 80, 0, 4); s.comp('br', [(1.5, .3), (3, .75, 10)], 80, 4)
    s.mel('sx', 'G2:.5 r:.5 Bb2:.5 C3:.5 r:.5 D3:.5 F3:.5 D3:.5 | r:2 C3:.5 Bb2:.5 G2:1', 0); s.mel('sx', 'G2:.5 r:.5 Bb2:.5 C3:.5 r:.5 D3:.5 F3:.5 D3:.5 | Eb3:1 r:1 D3:.5 F#3:.5 A3:1', 4)
    s.mel('br', 'D5:.5 F5:.5 G5:1 r:2 | r:1 F5:.5 D5:.5 C5:1 r:1 | E5:.5 G5:.5 Bb5:1 r:2 | r:1 G5:.5 E5:.5 D5:1 r:1', 8, 85)
    return s

@song
def arrival():
    s = Song('arrival', 'Bb6 Gm7 Cm7 F7 Bb6 G7 Cm7 F9 EbM7 Ebm6 Dm7 G7 Cm7 F7 Bb6 F7', 1, kit=32)
    s.inst('b', 'upright', 110); s.inst('p', 'piano', 85, 44); s.inst('br', 'brass', 100, 70, 60); s.inst('sx', 'alto', 90, 50, 60); s.inst('bn', 'bone', 85, 84); s.drums(95)
    s.beat({**SWING, SN: '.......o.......o'}, 88); s.bassline('b', 'walk', 95); s.comp('p', [(0, .5), (1.5, .5), (3.5, .4)], 62)
    s.comp('bn', [(0, 1.5), (2.5, 1)], 60, lo=48)
    m = 'F5:1.5 D5:.5 F5:1 G5:1 | Bb5:3 r:1 | G5:.5 F5:.5 Eb5:1 G5:1 Bb5:1 | A5:3 r:1 | D6:1.5 C6:.5 Bb5:1 F5:1 | B5:1.5 A5:.5 G5:2 | Eb5:1 G5:1 C6:1 Bb5:1 | A5:2 G5:1 r:1'
    s.mel('br', m, 0, 92, -12); s.mel('sx', 'G5:2 Bb5:1 G5:1 | Gb5:2 C6:2 | F5:1.5 E5:.5 D5:2 | B4:1 D5:1 F5:1 Ab5:1 | G5:2 Eb5:1 C5:1 | A5:1.5 G5:.5 F5:2', 8, 90)
    s.mel('br', 'Bb4:.5 D5:.5 F5:.5 Bb5:2.5 | A5:.5 r:.5 A5:.5 r:.5 C6:1 r:1', 14, 100)
    return s

@song
def rooftop():
    s = Song('rooftop', 'DM7 Bm7 GM7 A DM7 F#m7 Em7 A')
    s.inst('pad', 'pad', 80, 64, 90); s.inst('ep', 'ep', 85, 50, 80); s.inst('b', 'synbass', 80); s.inst('gl', 'vibes', 80, 80, 90); s.inst('st', 'strings', 70, 64, 90, hi=True); s.drums(80, hi=True)
    s.comp('pad', [(0, 4)], 65, lo=50); s.arp('ep', [0, 2, 1, 3, 4, 3, 2, 1], .5, 58); s.bassline('b', [(0, 2.5, 0), (2.5, 1.5, 0)], 80)
    s.mel('gl', 'F#5:2 A5:1 E5:1 | D5:3 r:1 | B4:1 D5:1 F#5:2 | E5:3 r:1 | F#5:2 A5:1 C#6:1 | B5:2 A5:2 | G5:1.5 F#5:.5 E5:2 | C#5:3 r:1', 0, 75)
    s.comp('st', [(0, 4)], 60, lo=62); s.beat({K: 'x.......x.x.....', RIM: '....x.......x...', SHK: 'xoxoxoxoxoxoxoxo'}, 70, fill=False)
    return s

@song
def morning():
    s = Song('morning', 'Am9 FM7 Dm9 E7 Am9 C Dm9 E7')
    s.inst('v', 'vibes', 90, 50, 100); s.inst('p', 'pad', 70, 64, 100); s.inst('b', 'upright', 90); s.inst('cl', 'clar', 70, 80, 90); s.inst('c', 'celesta', 60, 90, 100)
    s.comp('p', [(0, 4)], 55, lo=50); s.comp('v', [(0, 2), (2.5, 1.5)], 55, strum=.08); s.bassline('b', [(0, 3, 0), (3, 1, 7)], 75)
    s.mel('cl', 'r:2 E5:1 C5:1 | A4:3 r:1 | r:1 F4:1 A4:1 C5:1 | B4:3 r:1 | r:1 E5:1.5 D5:.5 C5:1 | G4:3 r:1 | F4:1 E4:1 D4:2 | E4:3 r:1', 0, 62)
    s.arp('c', [None, 4, None, None, 6, None, None, 5], .5, 45, lo=60)
    return s

@song
def mystery():
    s = Song('mystery', 'Dm Dm Gm Dm Bb A7 Dm A7 Dm Dm Gm Gm Bb Gm A7 A7', .6, kit=40)
    s.inst('b', 'upright', 110); s.inst('pz', 'pizz', 100, 44); s.inst('v', 'vibes', 85, 84, 70); s.inst('cl', 'clar', 85, 60, 60); s.inst('bn', 'bassoon', 90, 70, hi=True); s.inst('p', 'piano', 75, 40, hi=True); s.drums(90)
    s.bassline('b', [(0, .8, 0), (1, .8, 7), (2, .8, 12), (3, .8, 7)], 90); s.comp('pz', [(1, .3), (3, .3)], 80)
    s.beat({RIDE: 'x...x..xx...x..x', RIM: '....x.......x...', K: 'o.......o.......'}, 70, fill=False)
    m = 'D5:.5 F5:.5 A5:1 Ab5:.5 A5:1 r:.5 | r:1 F5:.5 E5:.5 D5:1 r:1 | G4:.5 Bb4:.5 D5:1 C#5:.5 D5:1 r:.5 | r:1 A4:1 r:2'
    s.mel('v', m, 0, 85); s.mel('cl', 'D5:1.5 C5:.5 Bb4:2 | C#5:1.5 E5:.5 G5:2 | F5:.5 E5:.5 D5:1 A4:2 | C#5:2 r:2', 4, 75)
    s.mel('cl', m, 8, 78, -12); s.mel('v', 'F5:1 D5:1 F5:2 | G5:1 D5:1 Bb4:2 | A4:.5 C#5:.5 E5:.5 G5:.5 Bb5:2 | A5:1 G5:1 E5:1 C#5:1', 12, 85)
    s.bassline('bn', [(0, .4, 12), (.5, .4, 12), (2, .4, 19), (2.5, .4, 17)], 70, lo=36); s.comp('p', [(0, .4), (2.5, .4)], 60)
    return s

@song
def sneak():
    s = Song('sneak', 'Em Em Em B7 Em Em C B7 Am Am Em Em')
    s.inst('pz', 'pizz', 110, 54); s.inst('bn', 'bassoon', 95, 74); s.inst('cb', 'cbass', 60); s.inst('x', 'marimba', 80, 90, hi=True); s.inst('cl', 'clar', 80, 40, hi=True); s.drums(70)
    s.bassline('pz', [(0, .3, 12), (1, .3, 't'), (1.5, .3, 19), (2, .3, 24), (3, .3, 19)], 90, lo=28); s.bassline('bn', [(0, .4, 0), (2, .4, 7), (3.5, .3, 6)], 80, lo=40)
    s.beat({RIM: '....x.......x..o', SHK: '..x...x...x...x.', K: 'o.......o.......'}, 65, fill=False)
    s.arp('x', [0, None, 2, 1, None, 2, 3, None], .5, 60, lo=60)
    s.mel('cl', 'r:4 | B4:.5 r:.5 C5:.5 B4:.5 r:2 | r:4 | D#5:.5 r:.5 E5:.5 F#5:1 r:1.5 | r:4 | G5:.5 F#5:.5 E5:.5 r:2.5 | E5:1 D#5:.5 E5:.5 G5:1 r:1 | F#5:2 r:2 | A4:.5 C5:.5 E5:1 r:2 | r:2 D#5:.5 E5:.5 r:1 | B4:1 G4:1 E4:1 r:1 | r:4', 0, 70, leg=.5)
    return s

@song
def panic():
    s = Song('panic', 'Cm Cm Ab G Cm Cm Fm G Ab Ab Fm Fm Db Db G G')
    s.inst('st', 'strings', 95, 50); s.inst('b', 'pick', 95); s.inst('x', 'xylo', 80, 90); s.inst('br', 'brass', 90, 70, hi=True); s.inst('tr', 'trem', 70, 64, hi=True); s.drums(100)
    s.arp('st', [0, 1, 2, 1, 0, 2, 1, 2], .25, 75, d=.2); s.bassline('b', E8, 90); s.beat({K: 'x..x..x.x..x..x.', SN: '....x.......x.x.', HH: 'x.x.x.x.x.x.x.x.'}, 90)
    s.arp('x', [3, None, 4, 5, None, 4, None, 3], .5, 70, lo=60)
    s.comp('br', [(0, .75, 10), (.75, .5), (2.5, 1)], 85); s.comp('tr', [(0, 4)], 65, lo=64)
    return s

@song
def caper():
    s = Song('caper', 'F6 D7 Gm7 C7 F6 D7 Gm7 C7 Bb6 Bdim F6 D7 Gm7 C7 F6 C7', 1, kit=40)
    s.inst('b', 'upright', 110); s.inst('p', 'piano', 85, 44); s.inst('fl', 'flute', 95, 76, 60); s.inst('mt', 'muted', 90, 56, 60, hi=True); s.inst('v', 'vibes', 80, 90, hi=True); s.drums(95)
    s.bassline('b', 'walk'); s.comp('p', [(0, .4), (1.5, .4), (3, .4)], 65); s.beat({**SWING, BONGO: '..x..x....x..x..', CONGAL: '......x.......x.'}, 80)
    s.mel('fl', 'A5:.5 C6:.5 r:.5 A5:.5 F5:1 r:1 | F#5:.5 A5:.5 r:.5 C6:.5 A5:1 r:1 | Bb5:.5 A5:.5 G5:.5 F5:.5 D5:1 F5:1 | E5:1 G5:1 r:2 | C6:.5 A5:.5 r:.5 C6:.5 D6:1 r:1 | C6:.5 A5:.5 F#5:1 D5:1 r:1 | G5:1 Bb5:.5 A5:.5 G5:1 E5:1 | C5:2 r:2', 0, 85)
    s.mel('mt', 'D5:1.5 F5:.5 G5:2 | F5:1.5 D5:.5 B4:2 | C5:1 F5:1 A5:2 | F#5:3 r:1 | G5:.5 F5:.5 D5:1 Bb4:2 | E5:.5 G5:.5 Bb5:1 G5:2 | A5:2 F5:2 | r:2 G5:.5 E5:.5 C5:1', 8, 90)
    s.mel('fl', 'r:2 D6:.5 C6:.5 Bb5:1 | r:4 | r:2 C6:.5 D6:.5 F6:1 | r:4', 8, 75); s.comp('v', [(.5, .5), (2.5, 1)], 60)
    return s

@song
def chase():
    s = Song('chase', 'Em Em C D Em Em C B Em G C D Am C B B')
    s.inst('b', 'pick', 105); s.inst('g', 'dist', 70, 36); s.inst('g2', 'drive', 70, 92); s.inst('ld', 'saw', 60, 64, hi=True); s.inst('br', 'brass', 90, 64, hi=True); s.drums(105)
    s.beat(DRIVE, 95); s.bassline('b', E8, 95); s.power('g', [(k * .5, .4) for k in range(8)], 80); s.power('g2', [(0, 1.5), (1.5, 1.5), (3, 1)], 80, lo=47)
    r = 'E5:.5 E5:.5 G5:.5 E5:.5 A5:.5 G5:.5 E5:1 | B5:1 A5:.5 G5:.5 E5:2 | E5:.5 E5:.5 G5:.5 E5:.5 C6:1 B5:1 | A5:1 F#5:1 D5:2'
    s.mel('ld', r, 0, 80); s.mel('ld', r, 4, 80); s.mel('ld', 'B5:1.5 A5:.5 G5:2 | D6:1.5 B5:.5 G5:2 | C6:1 B5:1 G5:1 E5:1 | F#5:3 r:1 | A5:.5 C6:.5 E6:1 C6:2 | G5:.5 C6:.5 E6:1 G6:2 | F#6:2 D#6:2 | B5:1 A5:1 F#5:1 D#5:1', 8, 80)
    s.comp('br', [(0, .5, 10), (1.5, .5), (3, .75)], 85)
    return s

@song
def lounge():
    s = Song('lounge', 'CM7 Am7 Dm7 G7 Em7 A7 Dm7 G9 FM7 Fm6 Em7 A7', 0)
    s.inst('b', 'upright', 100); s.inst('g', 'nylon', 95, 44); s.inst('v', 'vibes', 90, 80, 70); s.inst('fl', 'flute', 75, 60, 70); s.inst('st', 'slow', 55); s.drums(75)
    s.bassline('b', [(0, 1.4, 0), (1.5, .5, 7), (2, 1.4, 7), (3.5, .5, 0)], 85); s.comp('g', [(0, .7), (1.5, .7), (3, .7)], 65, lo=52, strum=.03)
    s.beat({RIM: 'x..x..x...x..x..', SHK: 'xoxoxoxoxoxoxoxo', K: 'x..ox..ox..ox..o'}, 70, fill=False)
    s.mel('v', 'E5:1.5 G5:.5 B5:2 | A5:1 G5:1 E5:2 | F5:1.5 E5:.5 D5:1 C5:1 | B4:3 r:1 | G5:1.5 B5:.5 D6:2 | C#6:1.5 A5:.5 G5:2 | F5:1 A5:1 C6:1 A5:1 | B5:3 r:1', 0, 80)
    s.mel('fl', 'A5:2 G5:1 E5:1 | Ab5:2 G5:1 F5:1 | G5:3 E5:1 | C#5:2 E5:1 r:1', 8, 70); s.comp('st', [(0, 4)], 50, 4)
    return s

@song
def sentimental():
    s = Song('sentimental', 'G D Em C G Bm C D Em C G D')
    s.inst('p', 'piano', 100, 60, 80); s.inst('m', 'piano', 100, 68, 80); s.inst('st', 'slow', 70, 64, 90); s.inst('vc', 'cello', 70, 50, 80)
    s.arp('p', [0, 2, 3, 4, 5, 4, 3, 2], .5, 52, lo=43, d=1.5)
    s.mel('m', 'B4:2 D5:1 B4:1 | A4:3 r:1 | G4:1 B4:1 E5:2 | D5:1.5 C5:.5 G4:2 | B4:2 D5:1 G5:1 | F#5:3 D5:1 | E5:1.5 D5:.5 C5:1 E5:1 | D5:4 | G5:2 F#5:1 E5:1 | E5:2 C5:2 | D5:1.5 B4:.5 G4:2 | A4:4', 0, 72)
    s.comp('st', [(0, 4)], 52, 4, lo=55); s.bassline('vc', [(0, 4, 0)], 60, 4, lo=40)
    return s

@song
def menace():
    s = Song('menace', 'C#m C#m D C#m C#m C#m A G#')
    s.inst('cb', 'synbass', 95); s.inst('tr', 'trem', 75, 50, 80); s.inst('bn', 'bone', 85, 70, 80); s.inst('p', 'piano', 90, 60, 90); s.inst('br', 'brass', 85, hi=True); s.drums(100)
    s.bassline('cb', [(0, 1.5, 0), (1.75, .25, 0), (2, 1, 0), (3.5, .5, 1)], 90, lo=30); s.comp('tr', [(0, 4)], 60, lo=60)
    s.beat({K: 'X.....x...x.....', T3: '......x.....x.x.', T2: '..............xx', RIM: '....x.......x...'}, 85, fill=False)
    s.mel('bn', 'C#3:3 E3:1 | G#3:4 | A3:3 F#3:1 | G#3:4', 0, 75); s.mel('p', 'r:2 G#5:.5 G5:.5 r:1 | r:4 | r:2 A5:.5 G#5:.5 r:1 | r:4', 4, 70); s.mel('p', 'C#6:1 r:3 | r:4', 0, 60)
    s.comp('br', [(0, 1, 10), (2.5, 1.5)], 80, lo=48); s.mel('bn', 'E3:2 G#3:2 | C#4:4 | C#4:2 A3:2 | G#3:4', 4, 80)
    return s

@song
def heist():
    s = Song('heist', 'Am7 Am7 D9 D9 Am7 Am7 F7 E7 Dm7 G7 CM7 FM7 Bm7 E7 Am7 E7', .5)
    s.inst('b', 'upright', 115); s.inst('ep', 'ep', 85, 44); s.inst('g', 'jazzg', 85, 86); s.inst('fl', 'flute', 90, 70, 60); s.inst('br', 'brass', 88, 60, hi=True); s.inst('o', 'organ2', 60, 80, hi=True); s.drums(95)
    s.bassline('b', [(0, .7, 0), (1, .4, 0), (1.5, .4, 12), (2.5, .4, 10), (3, .4, 7), (3.5, .4, 't')], 95)
    s.beat({K: 'x.....x...x.....', SN: '....x.......x..o', RIDE: 'x.x.xxx.x.x.xxx.', CONGA: '...x..x....x.x..', BONGO: '.x.....x.x......'}, 82)
    s.comp('ep', [(0, .5), (1.5, .75), (3, .4)], 62); s.comp('g', OFF, 50, lo=60)
    s.mel('fl', 'E5:.5 G5:.5 A5:1 r:.5 C6:.5 A5:1 | r:2 G5:.5 E5:.5 D5:1 | F#5:.5 A5:.5 C6:1 r:.5 E6:.5 C6:1 | r:4', 0, 85); s.mel('fl', 'E5:.5 G5:.5 A5:1 r:.5 C6:.5 E6:1 | D6:.5 C6:.5 A5:1 r:2 | A5:1 C6:1 Eb6:2 | D6:1 B5:1 G#5:1 r:1', 4, 85)
    s.mel('br', 'F5:1.5 E5:.5 D5:2 | r:1 B4:.5 D5:.5 F5:1 G5:1 | E5:3 r:1 | r:1 A5:.5 G5:.5 E5:2 | D5:1.5 F5:.5 A5:2 | G#5:2 B5:2 | C6:3 r:1 | B5:.5 r:.5 G#5:.5 r:.5 E5:1 r:1', 8, 88)
    s.comp('br', [(3, .3), (3.5, .4, 10)], 80, 0, 8); s.comp('o', [(0, 4)], 55, lo=55)
    return s

@song
def triumph():
    s = Song('triumph', 'E B C#m A E B A B E G#m A B')
    s.inst('b', 'pick', 100); s.inst('g', 'drive', 70, 36); s.inst('br', 'brass', 100, 70, 70); s.inst('st', 'strings', 85, 60, 80); s.inst('gl', 'glock', 70, 90); s.drums(105)
    s.beat({K: 'x.....x.x.x.....', SN: '....X.......X...', HH: 'x.x.x.x.x.x.x.x.', TAMB: '....x.......x...'}, 95); s.bassline('b', E8); s.power('g', [(0, 1.5), (1.5, 1), (2.5, 1.5)], 78); s.comp('st', [(0, 4)], 70, lo=60)
    m = 'E4:.5 G#4:.5 A4:.5 B4:1 r:.5 E5:.5 D#5:.5 | B4:1 F#4:.5 B4:1.5 r:1 | E4:.5 G#4:.5 B4:.5 C#5:1 E5:.5 G#5:1 | F#5:.5 E5:.5 C#5:.5 B4:.5 C#5:2'
    s.mel('br', m, 0, 95); s.mel('br', 'G#5:1.5 F#5:.5 E5:2 | F#5:1.5 E5:.5 D#5:2 | E5:1 C#5:1 E5:1 A5:1 | G#5:1 F#5:3', 4, 95); s.mel('br', m, 8, 100); s.mel('gl', m, 8, 70, 12)
    return s

@song
def desert():
    s = Song('desert', 'Am Am F E Am G F E')
    s.inst('g', 'cleang', 100, 50, 110); s.inst('p', 'sweep', 70, 64, 100); s.inst('b', 'bass', 80); s.inst('w', 'whistle', 70, 80, 110); s.inst('n', 'nylon', 80, 84, 90); s.drums(70)
    s.comp('p', [(0, 4)], 55, lo=48); s.bassline('b', [(0, 3, 0), (3, 1, 0)], 70); s.arp('n', [0, 2, 3, 2, 4, 2, 3, 2], .5, 50, lo=45)
    s.beat({K: 'x.......x.......', T3: '......o.......o.', SHK: 'o.o.o.o.o.o.o.o.'}, 65, fill=False)
    s.mel('g', 'A3:1.5 C4:.5 E4:2 | D4:1 C4:1 A3:2 | F3:1.5 A3:.5 C4:2 | B3:4', 0, 85)
    s.mel('w', 'E5:3 A5:1 | G5:2 D5:2 | C5:1.5 D5:.5 F5:2 | E5:4', 4, 70)
    return s

@song
def race():
    s = Song('race', 'D D Bm G D A G A Bm G D A Bm G Em A')
    s.inst('b', 'synbass', 95); s.inst('g', 'dist', 68, 36); s.inst('a', 'square', 55, 90); s.inst('ld', 'saw', 65, 60, hi=True); s.inst('st', 'synstr', 75, 64, hi=True); s.drums(105)
    s.beat({K: 'x...x...x...x.x.', SN: '....X.......X...', OH: '..x...x...x...x.', HH: 'xoxoxoxoxoxoxoxo'}, 95); s.bassline('b', OCT, 90)
    s.power('g', [(0, .75), (.75, .75), (1.5, 1), (2.5, .5), (3, 1)], 78); s.arp('a', [0, 1, 2, 3, 2, 1, 2, 3], .25, 60, lo=62, d=.2)
    s.mel('ld', 'F#5:1 A5:1 D6:1.5 C#6:.5 | A5:3 r:1 | F#5:1 B5:1 D6:1.5 B5:.5 | G5:3 r:1 | A5:.5 A5:.5 D6:1 A5:.5 F#5:.5 A5:1 | E5:.5 A5:.5 C#6:1 E6:2 | D6:1 B5:1 G5:1 B5:1 | C#6:3 r:1', 0, 80)
    s.mel('ld', 'D6:2 C#6:1 B5:1 | B5:2 G5:2 | A5:2 F#5:1 A5:1 | E5:4 | D6:2 E6:1 F#6:1 | G6:2 D6:2 | E6:1.5 D6:.5 B5:2 | C#6:2 E6:2', 8, 80); s.comp('st', [(0, 4)], 70, lo=57)
    return s

@song
def wedding():
    s = Song('wedding', 'F C Dm Bb F Am Bb C Dm Bb F C')
    s.inst('v1', 'violin', 95, 50, 80); s.inst('st', 'strings', 80, 70, 80); s.inst('vc', 'cello', 90, 80, 80); s.inst('h', 'harp', 85, 40, 80)
    s.arp('h', [0, 1, 2, 3, 4, 3, 2, 1], .5, 60, lo=48); s.bassline('vc', [(0, 2, 0), (2, 2, 7)], 75, lo=41); s.comp('st', [(0, 2), (2, 2)], 58, lo=57)
    s.mel('v1', 'A5:2 G5:1 F5:1 | G5:2 E5:2 | F5:1.5 E5:.5 D5:1 F5:1 | D5:3 r:1 | C5:1 F5:1 A5:1.5 Bb5:.5 | C6:2 A5:2 | Bb5:1.5 A5:.5 G5:1 F5:1 | G5:4 | A5:2 F5:1 D5:1 | F5:1.5 G5:.5 F5:1 D5:1 | C5:1 F5:1 A5:2 | G5:3 r:1', 0, 78)
    return s

@song
def party():
    s = Song('party', 'Eb Ab Bb Ab Eb Cm Ab Bb Cm Ab Eb Bb Cm Ab Fm7 Bb')
    s.inst('b', 'bass', 105); s.inst('g', 'cleang', 85, 90); s.inst('st', 'strings', 85, 44, 60); s.inst('ep', 'ep', 75, 60); s.inst('br', 'brass', 92, 70, hi=True); s.inst('ld', 'synbrass', 70, 56, hi=True); s.drums(105)
    s.beat({**FOUR, TAMB: 'o.x.o.x.o.x.o.x.'}, 92); s.bassline('b', OCT, 95); s.comp('g', [(k * .5 + .25, .2) for k in range(8)], 60, lo=60); s.comp('ep', STAB, 60)
    s.comp('st', [(0, 2.5), (3, .25), (3.5, .5)], 70, lo=64)
    m = 'G5:.5 Bb5:.5 r:.5 G5:.5 Eb5:1 F5:1 | Eb5:1.5 C5:.5 r:2 | D5:.5 F5:.5 r:.5 Bb5:.5 Ab5:1 G5:1 | Ab5:2 r:2'
    s.mel('br', m, 0, 90); s.mel('br', m, 4, 90); s.mel('ld', 'C6:1.5 Bb5:.5 G5:2 | Ab5:1.5 G5:.5 Eb5:2 | G5:1 Bb5:1 Eb6:2 | D6:3 r:1 | Eb6:1.5 D6:.5 C6:2 | C6:1 Bb5:1 Ab5:2 | Ab5:1 G5:1 F5:1 Eb5:1 | F5:1 G5:1 Ab5:1 Bb5:1', 8, 85)
    return s

@song
def credits():
    s = Song('credits', HOOKCH + ' ' + HOOKCH + ' C G D Em C G Am B7', .2)
    s.inst('b', 'bass', 105); s.inst('g', 'drive', 62, 36); s.inst('ep', 'ep', 80, 88); s.inst('br', 'brass', 95, 70, 60); s.inst('sx', 'tenor', 100, 56, 60); s.inst('st', 'strings', 70); s.drums(105)
    s.beat({**FUNK, TAMB: '....x.......x...'}, 92); s.bassline('b', FUNKB); s.comp('ep', STAB, 62); s.power('g', [(0, .75), (1.5, .5), (2.5, 1)], 70)
    s.mel('sx', HOOK, 0, 92); s.mel('sx', HOOK2, 4, 92); s.mel('br', HOOK, 8, 95); s.mel('br', HOOK2, 12, 95); s.mel('sx', HOOK2, 12, 75, -12)
    s.mel('br', 'G5:2 E5:1 G5:1 | B5:3 G5:1 | A5:2 F#5:1 D5:1 | E5:4 | E5:1 G5:1 C6:2 | B5:1.5 A5:.5 G5:2 | A5:1 C6:1 E6:2 | D#6:2 B5:1 r:1', 16, 95); s.comp('st', [(0, 4)], 65, 8, lo=60)
    return s

@song
def ballad():
    # A brooding synth-rock ballad for the sing-along, with a drum fill every four bars.
    s = Song('ballad', 'Bm G D A Bm G Em F# Bm G D A')
    s.inst('pad', 'synstr', 85, 64, 100); s.inst('b', 'synbass', 90); s.inst('ep', 'ep', 85, 44, 90); s.inst('g', 'cleang', 75, 88, 100); s.inst('ch', 'oohs', 70, 64, 100); s.drums(112)
    s.comp('pad', [(0, 4)], 70, lo=52); s.bassline('b', [(k * .5, .45, 0) for k in range(8)], 70); s.comp('ep', [(0, 1.5), (1.5, 1.5), (3, 1)], 60); s.arp('g', [0, 2, 1, 2, 3, 2, 1, 2], .5, 55, lo=55)
    s.comp('ch', [(0, 4)], 60, 4, lo=60)
    for i in s.each():
        for k, c in enumerate('x.....x.x.......'):
            if c == 'x': s.n('dr', i * 4 + k * .25, .2, K, 100)
        s.n('dr', i * 4 + 1, .2, SN, 105)
        for k in range(8):
            if not (i % 4 == 3 and k >= 4): s.n('dr', i * 4 + k * .5, .2, HH, 60)
        if i % 4 == 3:
            for k, d in enumerate([T1, T1, T2, T2, T3, T3, SN, T3]): s.n('dr', i * 4 + 2 + k * .25, .2, d, 110 + k * 2)
        else: s.n('dr', i * 4 + 3, .2, SN, 105)
        if i % 4 == 0: s.n('dr', i * 4, 1, CR, 100)
    return s

@song
def lullaby():
    s = Song('lullaby', 'C Am F G C Em F G')
    s.inst('p', 'piano', 100, 64, 70); s.inst('l', 'piano', 95, 60, 70)
    s.arp('p', [0, 2, 4, 2, 3, 2, 4, 2], .5, 55, lo=48, d=1.2); s.bassline('l', [(0, 2, 0), (2, 2, 7)], 60, lo=36)
    s.mel('p', 'E5:2 r:2 | C5:2 r:2 | A4:2 r:2 | B4:2 D5:2 | E5:2 r:2 | G5:2 r:2 | F5:2 r:2 | D5:3 r:1', 0, 45)
    return s

@song
def chant():
    s = Song('chant', 'G C G D G C D G')
    s.inst('g', 'steel', 90, 50); s.inst('b', 'bass', 85); s.drums(90)
    s.beat({K: 'x.......x.......', CLAP: '....x.......x...', TAMB: '..x...x...x...x.'}, 85, fill=False)
    s.comp('g', [(0, 1), (1, .5), (1.5, .5), (2.5, .5), (3, .5), (3.5, .5)], 60, lo=52, strum=.025); s.bassline('b', [(0, 1.5, 0), (2, 1.5, 7)], 80)
    return s


if __name__ == '__main__':
    names = sys.argv[3:] or list(SONGS)
    assert set(SONGS) == set(TEMPO), set(TEMPO) ^ set(SONGS)
    idx = f'{GAME}/js/sound/score.js'; have = {}
    if os.path.exists(idx): have = json.loads(re.search(r'= (\{.*\});', open(idx).read(), re.S).group(1))
    with ThreadPoolExecutor(3) as ex:
        for k, v in ex.map(lambda n: SONGS[n]().render(), names): have[k] = v
    open(idx, 'w').write('// Written by tests/the-hangover/sound/music.py. cue: [loop seconds, stems]\nexport const SCORE = ' + json.dumps(dict(sorted(have.items()))) + ';\n')
