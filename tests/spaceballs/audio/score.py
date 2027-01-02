"""A small notation and rendering kit for the Spaceballs score. FluidSynth + a General MIDI soundfont."""
import os, re, random, struct, subprocess, wave, zlib
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR, TPB = 44100, 480
CHECK = True
GM = dict(piano=0, bright=1, honky=3, epiano=4, harpsi=6, clav=7, celesta=8, glock=9, musicbox=10, vibes=11, marimba=12, xylo=13, bells=14,
          organ=16, percorgan=17, rockorgan=18, church=19, reed=20, accordion=21, harmonica=22, bandoneon=23, nylon=24, steel=25, jazzgtr=26, cleangtr=27, mutegtr=28, drive=29,
          upright=32, finger=33, pick=34, slap=36, synbass=38, violin=40, viola=41, cello=42, bass=43, trem=44, pizz=45, harp=46, timp=47, strings=48, slow=49, synstr=50,
          choir=52, ooh=53, hit=55, trumpet=56, trombone=57, tuba=58, mute=59, horn=60, brass=61, synbrass=62, soprano=64, alto=65, tenor=66, bari=67,
          oboe=68, coranglais=69, bassoon=70, clarinet=71, piccolo=72, flute=73, recorder=74, panflute=75, whistle=78, ocarina=79, square=80, saw=81, calliope=82,
          warm=89, polysyn=90, choirpad=91, bowed=92, halo=94, sweep=95, sitar=104, banjo=105, koto=107, kalimba=108, fiddle=110, shanai=111, tinkle=112, steeldrum=114, woodblock=115, taiko=116, revcym=119)
DR = dict(k=36, K=35, rim=37, s=38, clap=39, S=40, ft=41, h=42, lt=45, ph=44, oh=46, mt=47, cr=49, ht=50, rd=51, ch=52, rb=53, tamb=54, spl=55, cow=56, cr2=57, bongo=60, bongo2=61, mc=62, oc=63, lc=64, timb=65, timb2=66, cab=69, mar=70, guiro=73, clave=75, wb=76, wb2=77, tri=81, mtri=80, shk=82)

NOTE = dict(c=0, d=2, e=4, f=5, g=7, a=9, b=11)
def pc(s):
    m = re.match(r'([a-gA-G])([#b]*)', s); return (NOTE[m.group(1).lower()] + m.group(2).count('#') - m.group(2).count('b')) % 12, m.end()
def midi(s):
    m = re.fullmatch(r'([a-gA-G])([#b]*)(-?\d)', s)
    if not m: raise ValueError(s)
    return 12 * (int(m.group(3)) + 1) + NOTE[m.group(1).lower()] + m.group(2).count('#') - m.group(2).count('b')

Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), 'maj7': (0, 4, 7, 11), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9),
     'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'aug': (0, 4, 8), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), '7sus': (0, 5, 7, 10), '9': (0, 4, 7, 10, 14), 'm9': (0, 3, 7, 10, 14), 'M9': (0, 4, 7, 11, 14),
     'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14), 'm7b5': (0, 3, 6, 10), '5': (0, 7), 'mmaj7': (0, 3, 7, 11), '13': (0, 4, 10, 14, 21), '7b9': (0, 4, 7, 10, 13), '69': (0, 4, 7, 9, 14), 'm11': (0, 3, 7, 10, 17)}
class Chord:
    def __init__(s, name, tr=0):
        main, _, sl = name.partition('/')
        r, i = pc(main); s.r = (r + tr) % 12; s.iv = Q[main[i:]]; s.b = (pc(sl)[0] + tr) % 12 if sl else s.r; s.name = name
        s.pcs = [(s.r + v) % 12 for v in s.iv]
    def root(s, lo=36): return lo + (s.b - lo) % 12
    def tone(s, k, lo=48):
        """k-th chord tone climbing from the root placed at or above lo."""
        base = lo + (s.r - lo) % 12; iv = [v for v in s.iv if v < 12]; n = len(iv)
        return base + iv[k % n] + 12 * (k // n)
    def near(s, p):
        return min((q for q in range(p - 6, p + 7) if q % 12 in s.pcs), key=lambda q: abs(q - p))
    def voice(s, center=60, n=4, prev=None):
        """A close voicing around center, moving as little as possible from prev."""
        pcs = list(dict.fromkeys(s.pcs))
        if len(pcs) > n: pcs = [pcs[0]] + pcs[1:2] + pcs[-(n - 2):] if n > 2 else pcs[:n]
        while len(pcs) < n: pcs.append(pcs[len(pcs) % len(s.pcs)])
        best, bs = None, 1e9
        for inv in range(len(pcs)):
            order = pcs[inv:] + pcs[:inv]
            for start in range(center - 14, center + 4):
                if start % 12 != order[0]: continue
                v = [start]
                for c in order[1:]:
                    x = v[-1] + 1
                    while x % 12 != c: x += 1
                    v.append(x)
                cost = abs(sum(v) / n - center) + (sum(abs(a - b) for a, b in zip(v, prev)) * 0.8 if prev and len(prev) == n else 0)
                if cost < bs: bs, best = cost, v
        return best


def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


def parse(mel):
    """'c5:1 d5 e5:.5 r:.5 f5+a5:2' g5:1>' -> [(beat, dur, [pitches], flags)]."""
    out, t, d = [], 0.0, 1.0
    for tok in mel.replace('|', ' ').split():
        flags = ''.join(ch for ch in tok if ch in "'>~_")
        tok = tok.translate({ord(c): None for c in "'>~_"})
        name, _, dur = tok.partition(':')
        if dur: d = (lambda q: float(q[0]) / float(q[1]) if len(q) > 1 else float(q[0]))(dur.split('/'))
        if name != 'r': out.append((t, d, [midi(x) for x in name.split('+')], flags))
        t += d
    return out, t


class Score:
    def __init__(s, bpm, bars, meter=4, swing=0.0, seed=1, tr=0):
        s.bpm, s.bars, s.m, s.swing, s.tr = bpm, bars, meter, swing, tr
        s.ev, s.cc, s.ch, s.R = [], [], {}, random.Random(seed); s.layer = 0; s.harm = []; s.role = {}; s.mix = {}; s._role = 'comp'
    @property
    def beats(s): return s.bars * s.m
    @property
    def sec(s): return s.beats * 60 / s.bpm
    def inst(s, name, prog=None, vol=100, pan=0, rev=60, cho=0):
        prog = prog if prog is not None else name
        p = None if prog == 'kit' else GM[prog] if isinstance(prog, str) else prog
        s.ch[name] = (p, vol, int(64 + pan * 60), rev, cho); return name
    def sw(s, b):
        if not s.swing: return b
        f = b % 1
        return b - f + (f / .5 * (.5 + s.swing) if f < .5 else .5 + s.swing + (f - .5) / .5 * (.5 - s.swing))
    def n(s, name, beat, dur, pitch, vel=80, hum=0.008):
        if name not in s.ch: s.inst(name)
        if isinstance(pitch, (list, tuple)):
            for p in pitch: s.n(name, beat, dur, p, vel, hum)
            return
        if pitch is None or not (0 <= pitch < 128): return
        b0, b1 = s.sw(beat), s.sw(beat + dur)
        j = s.R.uniform(-hum, hum) * s.bpm / 60
        role = 'kit' if s.ch[name][0] is None else 'perc' if s.ch[name][0] in (47, 116) else s._role
        s.ev.append((max(0, b0 + j), max(0.03, b1 - b0), f'{name}/{role}', int(pitch), int(max(1, min(127, vel + s.R.randint(-4, 4)))), s.layer))
        s.ch[f'{name}/{role}'] = s.ch[name]
    def expr(s, name, b0, b1, v0, v1, cc=11):
        if name not in s.ch: s.inst(name)
        n = max(2, int((b1 - b0) * 6))
        for i in range(n + 1): s.cc.append((b0 + (b1 - b0) * i / n, name, cc, int(v0 + (v1 - v0) * i / n)))
    def bend(s, name, b, semis):
        if name not in s.ch: s.inst(name)
        s.cc.append((b, name, -1, int(max(0, min(16383, 8192 + semis / 2 * 8191)))))
    def slide(s, name, b0, b1, a, z):
        n = max(2, int((b1 - b0) * 12))
        for i in range(n + 1): s.bend(name, b0 + (b1 - b0) * i / n, a + (z - a) * i / n)

    # ---- harmony
    def chords(s, text, bar=0):
        for i, cell in enumerate([c for c in text.split('|') if c.strip()]):
            cs = cell.split(); w = s.m / len(cs)
            for k, c in enumerate(cs): s.harm.append(((bar + i) * s.m + k * w, w, Chord(c, s.tr)))
        s.harm.sort(key=lambda h: h[0]); return s
    def H(s, a=0, b=None):
        b = s.bars if b is None else b
        return [h for h in s.harm if a * s.m - 1e-6 <= h[0] < b * s.m - 1e-6]
    def at(s, beat):
        c = s.harm[0][2]
        for t, d, ch in s.harm:
            if t <= beat + 1e-6: c = ch
        return c

    # ---- writing
    def mel(s, name, bar, mel, vel=84, tr=0, leg=0.95, k=1.0, harm=0, times=1):
        if isinstance(mel, str) and '|' in mel and CHECK:
            d = 1.0
            for cell in mel.split('|'):
                tot = 0
                for tok in cell.split():
                    q = tok.translate({ord(c): None for c in "'>~_"}).partition(':')[2]
                    if q: d = float(q.split('/')[0]) / float(q.split('/')[1]) if '/' in q else float(q)
                    tot += d
                if abs(tot * k - s.m) > 1e-3: print(f'  ! {name} bar {bar}: {tot} beats in "{cell.strip()}"')
        notes, L = parse(mel) if isinstance(mel, str) else mel
        for rep in range(times):
            for t, d, ps, f in notes:
                b = bar * s.m + (t + rep * L) * k; dd = d * k
                ln = dd * (0.4 if "'" in f else 1.05 if '~' in f else leg); v = vel + (16 if '>' in f else 0) - (10 if '_' in f else 0)
                if abs(b % s.m) < 1e-6: v += 5
                for p in ps:
                    p += tr + s.tr
                    if harm: p = s.at(b).near(p + harm)
                    s.n(name, b, ln, p, v)
        return L * k / s.m
    def pad(s, name, a=0, b=None, c=60, n=4, vel=60, leg=1.0, tie=True):
        prev = None; H = s.H(a, b); i = 0
        while i < len(H):
            t, d, ch = H[i]
            while tie and i + 1 < len(H) and H[i + 1][2].name == ch.name: i += 1; d += H[i][1]
            prev = ch.voice(c, n, prev); s.n(name, t, d * leg, prev, vel); i += 1
    def comp(s, name, pat, a=0, b=None, c=60, n=3, vel=70, step=.5, ln=0.8):
        """Rhythm string per bar: x hit, X accent, - hold, . rest, o soft."""
        s._pat(pat, a, b, step, lambda t, d, ch, v, st: s.n(name, t, d * ln, s._v(name, ch, c, n), vel + v))
    def _v(s, name, ch, c, n):
        key = ('_v', name, c, n); cache = s.__dict__.setdefault('_vc', {})
        v = ch.voice(c, n, cache.get(key)); cache[key] = v; return v
    def _pat(s, pat, a, b, step, fn):
        b = s.bars if b is None else b; pat = pat.replace(' ', '').replace('|', '')
        for i in range(int((b - a) * s.m / step)):
            ch = pat[i % len(pat)]
            if ch in '.-': continue
            L = 1
            while i + L < (b - a) * s.m / step and pat[(i + L) % len(pat)] == '-': L += 1
            t = a * s.m + i * step
            fn(t, L * step, s.at(t), 14 if ch in 'X' else -16 if ch == 'o' else 0, ch)
    def line(s, name, pat, a=0, b=None, lo=36, vel=84, step=.5, ln=0.85):
        """Bass or ostinato per step: 1 3 5 7 8 are chord degrees, 2 4 6 9 scale-ish, b flat 7, c chromatic below next, - hold, . rest."""
        deg = {'1': 0, '2': 2, '4': 5, '6': 9, 'b': 10, '9': 14, 'l': -5, 'f': -12}
        def fn(t, d, ch, v, st):
            r = ch.root(lo); third = ch.iv[1] if len(ch.iv) > 1 else 7; fifth = ch.iv[2] if len(ch.iv) > 2 else 7
            sev = ch.iv[3] if len(ch.iv) > 3 and ch.iv[3] < 12 else 10
            if st in 'xXo': p = r
            elif st == '3': p = r + third
            elif st == '5': p = r + fifth
            elif st == '7': p = r + sev
            elif st == '8': p = r + 12
            elif st == 'T': p = r + 12 + third
            elif st == 'F': p = r + 12 + fifth
            elif st == 'c': p = s.at((t + d) % s.beats).root(lo) - 1
            elif st == 'd': p = s.at((t + d) % s.beats).root(lo) + 1
            else: p = r + deg[st]
            s.n(name, t, d * ln, p, vel + v + (6 if abs(t % 1) < 1e-6 else 0))
        s._pat(pat, a, b, step, fn)
    def walk(s, name, a=0, b=None, lo=36, vel=84):
        b = s.bars if b is None else b; prev = lo + 5
        for i in range(int((b - a) * s.m)):
            t = a * s.m + i; ch = s.at(t); nx = s.at((t + 1) % s.beats)
            start = any(abs(h[0] - t) < 1e-6 for h in s.harm)
            if start: p = min((ch.root(lo), ch.root(lo) + 12), key=lambda q: abs(q - prev))
            elif nx is not ch: tgt = min((nx.root(lo), nx.root(lo) + 12), key=lambda q: abs(q - prev)); p = tgt + s.R.choice([-1, 1, 2])
            else: p = ch.near(prev + s.R.choice([3, 4, -3, 5]))
            p = max(lo - 3, min(lo + 19, p)); s.n(name, t, .9, p, vel); prev = p
    def arp(s, name, pat=(0, 1, 2, 3, 2, 1), a=0, b=None, lo=55, vel=64, step=.5, ln=1.5):
        b = s.bars if b is None else b
        for i in range(int((b - a) * s.m / step)):
            k = pat[i % len(pat)]
            if k is None: continue
            t = a * s.m + i * step; s.n(name, t, step * ln, s.at(t).tone(k, lo), vel + (8 if i % len(pat) == 0 else 0))
    def drums(s, kit, a=0, b=None, vel=90, step=.5, name='kit'):
        if name not in s.ch: s.inst(name, 'kit', 100, 0, 40)
        b = s.bars if b is None else b
        for k, pat in kit.items():
            pat = pat.replace(' ', '').replace('|', '')
            for i in range(int((b - a) * s.m / step)):
                ch = pat[i % len(pat)]
                if ch == '.': continue
                v = vel + {'X': 18, 'x': 0, 'o': -25, 'g': -45}.get(ch, 0)
                s.n(name, a * s.m + i * step, .2, DR[k], v, 0.004)
    def hit(s, k, beat, vel=100):
        if 'kit' not in s.ch: s.inst('kit', 'kit', 100, 0, 40)
        s.n('kit', beat, .5, DR[k], vel, 0)
    def roll(s, name, b, d, p, v0=40, v1=100, rate=8):
        n = int(d * rate)
        for i in range(n):
            if name == 'kit': s.hit(p, b + i / rate, int(v0 + (v1 - v0) * i / max(1, n - 1)))
            else: s.n(name, b + i / rate, 1 / rate, p, v0 + (v1 - v0) * i / max(1, n - 1), 0.003)
    def gliss(s, name, b, d, lo, hi, vel=70, scale=(0, 2, 4, 5, 7, 9, 11)):
        ps = [p for p in range(min(lo, hi), max(lo, hi) + 1) if (p - s.tr) % 12 in scale]
        if hi < lo: ps.reverse()
        for i, p in enumerate(ps): s.n(name, b + d * i / len(ps), .6, p, vel)
    def counter(s, name, a=0, b=None, c=60, vel=64, rhythm=(2, 2), leg=1.0):
        """A slow inner line that steps through chord tones."""
        b = s.bars if b is None else b; t = a * s.m; p = c; i = 0; dirn = 1
        while t < b * s.m - 1e-6:
            d = min(rhythm[i % len(rhythm)], b * s.m - t); ch = s.at(t)
            if p > c + 6: dirn = -1
            if p < c - 6: dirn = 1
            q = ch.near(p + dirn * s.R.choice([2, 3, 4]))
            if q == p: q = ch.near(p + dirn * 5)
            s.n(name, t, d * leg, q, vel); p = q; t += d; i += 1

    def stems(s, layer=0): return sorted({e[2] for e in s.ev if e[5] == layer})

    # ---- rendering
    def midi_file(s, names, loops, layer, tail):
        tempo = int(60e6 / s.bpm); out = bytearray(b'\x00\xff\x51\x03' + tempo.to_bytes(3, 'big')); chan = {}; free = [c for c in range(16) if c != 9]
        for nm in names:
            p, vol, pan, rev, cho = s.ch[nm]; c = 9 if p is None else free.pop(0); chan[nm] = c
            if p is not None: out += bytes([0, 0xC0 | c, p])
            for cc, v in ((7, vol), (10, pan), (91, rev), (93, cho), (11, 127)): out += bytes([0, 0xB0 | c, cc, v])
        msgs = []
        for l in range(loops):
            off = l * s.beats
            for b, d, nm, p, v, ly in s.ev:
                if nm not in chan or ly != layer: continue
                t0 = int(round((b + off) * TPB)); t1 = max(t0 + 1, int(round((b + off + d) * TPB)) - 1)
                msgs += [(t0, 2, bytes([0x90 | chan[nm], p, v])), (t1, 0, bytes([0x80 | chan[nm], p, 0]))]
            for b, nm0, cc, v in s.cc:
                t0 = int(round((b + off) * TPB))
                for nm in chan:
                    if nm.split('/')[0] == nm0: msgs.append((t0, 1, bytes([0xE0 | chan[nm], v & 127, v >> 7]) if cc < 0 else bytes([0xB0 | chan[nm], cc, max(0, min(127, v))])))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(int(tail * s.bpm / 60 * TPB)) + b'\xff\x2f\x00'
        return b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + bytes(out)
    def render(s, sf2, work, tag, loops=2, layer=0, tail=4, room=0.7, only=None):
        used = sorted({e[2] for e in s.ev if e[5] == layer and (only is None or e[2] in only)})
        kits = [u for u in used if s.ch[u][0] is None]; rest = [u for u in used if s.ch[u][0] is not None]
        groups = [rest[i:i + 15] for i in range(0, len(rest), 15)] or [[]]
        for i, k in enumerate(kits):
            if i < len(groups): groups[i] = groups[i] + [k]
            else: groups.append([k])
        mix = None
        for gi, g in enumerate(groups):
            if not g: continue
            mp, wp = f'{work}/{tag}_{layer}_{gi}.mid', f'{work}/{tag}_{layer}_{gi}.wav'
            open(mp, 'wb').write(s.midi_file(g, loops, layer, tail))
            subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.4', '-r', str(SR), '-o', f'synth.reverb.room-size={room}', '-o', 'synth.reverb.level=0.7', '-o', 'synth.reverb.damp=0.35', '-o', 'synth.reverb.width=0.9', '-o', 'synth.polyphony=512', '-F', wp, sf2, mp], check=True, capture_output=True)
            w = wave.open(wp); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32768.0; w.close(); os.remove(wp)
            if mix is None: mix = a.copy()
            else:
                n = max(len(mix), len(a)); o = np.zeros((n, 2)); o[:len(mix)] += mix; o[:len(a)] += a; mix = o
        return mix


def _as(role):
    def deco(f):
        def w(s, name, *a, **k):
            prev = s._role; r = role(s, name, a, k) if callable(role) else role; s._role = r
            try: return f(s, name, *a, **k)
            finally: s._role = prev
        return w
    return deco
def _lead(s, name, a, k):
    vel = a[2] if len(a) > 2 else k.get('vel', 84)
    return 'double' if k.get('harm') or vel < 78 or s.ch.get(name, (GM.get(name),))[0] in (9, 13, 72, 8) and vel < 80 else 'lead'
def _line(s, name, a, k): return 'bass' if k.get('lo', 36) < 42 else 'comp'
for _f, _r in (('mel', _lead), ('pad', 'pad'), ('comp', 'comp'), ('line', _line), ('walk', 'bass'), ('arp', 'arp'), ('counter', 'inner'), ('gliss', 'arp')):
    setattr(Score, _f, _as(_r)(getattr(Score, _f)))


def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=0)
def rms(x): return float(np.sqrt(np.mean(x ** 2)) + 1e-12)


def loud(x):
    """Rough loudness: K-weighting-ish RMS."""
    return rms(hp(x, 120) + 0.5 * hp(x, 1500))


def limit(x, ceil=0.89):
    """Look-ahead peak limiter."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    w = int(SR * 0.01); g = np.minimum(1, ceil / np.maximum(maximum_filter1d(pk, w * 2), 1e-9))
    g = -maximum_filter1d(-g, w * 2); g = uniform_filter1d(g, w)
    return x * (g[:, None] if x.ndim == 2 else g)


def compress(x, thr=0.2, ratio=2.5, att=0.02, rel=0.25):
    from scipy.signal import lfilter
    from scipy.ndimage import uniform_filter1d
    e = np.sqrt(uniform_filter1d((x.mean(axis=1) if x.ndim == 2 else x) ** 2, int(SR * 0.05)) + 1e-12)
    over = np.maximum(0, 20 * np.log10(e / thr)); gdb = -over * (1 - 1 / ratio)
    a = np.exp(-1 / (SR * rel)); g = lfilter([1 - a], [1, -a], gdb)
    g = 10 ** (np.minimum(g, uniform_filter1d(gdb, int(SR * att)) * 0.7) / 20)
    return x * (g[:, None] if x.ndim == 2 else g)


def encode(path, a, kbps=64, mono=False, sr=SR):
    if mono and a.ndim == 2: a = a.mean(axis=1)
    ch = 1 if a.ndim == 1 else 2
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-ar', '44100' if kbps >= 56 else '32000' if kbps >= 40 else '24000', path], input=a.astype(np.float32).tobytes(), check=True)
