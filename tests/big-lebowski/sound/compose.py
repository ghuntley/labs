"""Cues composed note by note. `python compose.py [names...]` renders each into $SOUND_WORK/gen/<name>_c.wav
as one exact loop; `music.py build` then levels and encodes it."""
import json, os, sys
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import band as B
from band import Song, chords, voicing, note, hp, lp, bp, eq, comp, sat, amp, chorus, trem, phaser, wah, synth

CUES = {}
def cue(f): CUES[f.__name__] = f; return f

HP = lambda f: (lambda x: hp(x, f))
LP = lambda f: (lambda x: lp(x, f))
EQ = lambda f, g, q=1.0: (lambda x: eq(x, f, g, q))
CMP = lambda r=3, o=-3: (lambda x: comp(x, r, o))


def check(at, text, beats, meter=4):
    d, tot = 1.0, 0.0
    for cell in text.split('|'):
        for tok in cell.split():
            _, _, du = tok.rstrip('!.?').partition(':')
            if du: d = eval(du) if '/' in du else float(du)
            tot += d
        assert abs(tot / meter - round(tot / meter)) < 1e-6, f'{at}: bar line off at {tot}: {cell}'
    assert abs(tot - beats) < 1e-6, f'{at}: {tot} beats, wanted {beats}'
    return text


def play(P, at, text, beats, **kw): P.mel(at, check(f'{P.song.name}/{P.name}', text, beats, P.song.meter), **kw)


def pads(P, C, vel=70, lo=52, hi=76, n=4, leg=1.0, rootless=False, swell=None):
    v = None
    for c in C:
        v = voicing(c, v, lo, hi, n, rootless); P.n(c.at, c.dur * leg, v, vel)
        if swell: P.expr(c.at, c.dur * 0.6, swell[0], swell[1]).expr(c.at + c.dur * 0.6, c.dur * 0.4, swell[1], swell[0] + 10)


def comp_(P, C, rhythm, vel=75, lo=52, hi=74, n=4, rootless=False, strum=0, bar=4):
    """rhythm: [(beat in bar, length, accent)] repeated each bar."""
    v = None
    for c in C:
        v = voicing(c, v, lo, hi, n, rootless)
        b0 = np.floor(c.at / bar + 1e-9) * bar
        while b0 < c.at + c.dur - 1e-9:
            for r in rhythm:
                t, d, a = (r + (0,))[:3] if len(r) == 2 else r; t += b0
                if c.at - 1e-9 <= t < c.at + c.dur - 1e-9:
                    d = min(d, c.at + c.dur - t + 0.25)
                    if strum: P.strum(t, d, v, vel + a, strum, up=a < 0)
                    else: P.n(t, d, v, vel + a)
            b0 += bar


def arp(P, C, pat, step=0.5, vel=70, lo=48, hold=1.5, acc=4):
    for c in C:
        for i in range(int(round(c.dur / step))):
            k = pat[int(round(c.at / step + i)) % len(pat)]
            if k is None: continue
            P.n(c.at + i * step, step * hold, c.tone(k, lo), vel + (10 if i % acc == 0 else 0))


def bassline(P, C, pat, vel=90, lo=33, bar=4):
    """pat: [(beat, length, semitones above the root or 'n' for a step into the next root)]."""
    for j, c in enumerate(C):
        r = c.bass(lo); nx = C[(j + 1) % len(C)].bass(lo)
        b0 = np.floor(c.at / bar + 1e-9) * bar; hit = False
        while b0 < c.at + c.dur - 1e-9:
            for t, d, i in pat:
                t += b0
                if c.at - 1e-9 <= t < c.at + c.dur - 1e-9:
                    if i == 'n': p = nx + (1 if nx < r else -1) if nx != r else r + 7
                    elif i == '3': p = r + c.iv[1] if c.low == c.root else c.near(r + 4)
                    elif i == '7': p = r + (c.iv[3] if len(c.iv) > 3 and c.iv[3] < 12 else 12)
                    elif c.low != c.root and i: p = c.near(r + i) if i != 12 else r + 12
                    else: p = r + i
                    P.n(t, min(d, c.at + c.dur - t), p, vel + (8 if not hit else 0)); hit = True
            b0 += bar
        if not hit: P.n(c.at, c.dur * 0.9, r, vel)


def walk(P, C, vel=85, lo=33):
    r = C[0].bass(lo)
    for j, c in enumerate(C):
        nx = C[(j + 1) % len(C)]; tgt = min((nx.bass(lo) + o for o in (0, 12)), key=lambda q: abs(q - r))
        if tgt > lo + 16: tgt -= 12
        k = int(c.dur); tones = [r + i for i in c.iv[1:3]] + [r + 12, r - 5 if r - 5 >= lo - 3 else r + 7]
        line = [r] + [tones[(j + i) % len(tones)] for i in range(max(0, k - 2))]
        if k > 1: line.append(tgt + (1 if (j % 2 or tgt < line[-1]) else -1))
        for i, p in enumerate(line[:k]): P.n(c.at + i, 0.92, p, vel + (6 if i == 0 else 0))
        r = tgt


def groove(P, bars, pats, vel=90, step=0.25, bar=4, start=0):
    for i in range(bars):
        for k, s in pats.items():
            if isinstance(s, (list, tuple)): s = s[i % len(s)]
            P.pat((start + i) * bar + 0, k, s, vel, step)


def fill(P, at, beats=1, vel=95, keys='sTmf'):
    n = int(beats * 4)
    for i in range(n): P.n(at + i * 0.25, 0.2, keys[min(len(keys) - 1, i * len(keys) // n)], vel - 10 + 20 * i / n)


def shift(C, by): return [B.Chord(c.name, c.at + by, c.dur) for c in C]
def harm(text, C, at=0, below=2, scale=None):
    """A second voice a chord tone or two under the melody."""
    out, d, t = [], 1.0, at
    for tok in text.replace('|', ' ').split():
        fl = tok[-1] if tok[-1] in '!.?' else ''; nm, _, du = tok.rstrip('!.?').partition(':')
        if du: d = eval(du) if '/' in du else float(du)
        if nm == 'r': out.append(f'r:{d}')
        else:
            p = note(nm.split('+')[0]); c = next((c for c in C if c.at - 1e-6 <= t < c.at + c.dur - 1e-6), C[-1])
            sc = scale or c.pcs; q = p; k = 0
            while k < below:
                q -= 1
                if q % 12 in sc: k += 1
            if scale and (d >= 1 or any(x not in scale for x in c.pcs)):  # held notes and borrowed chords take a chord tone
                q = min((v for v in range(p - 9, p - 2) if v % 12 in c.pcs), key=lambda v: abs(v - q))
            out.append(f"{NAMES[q % 12]}{q // 12 - 1}:{d}{fl}")
        t += d
    return ' '.join(out)
NAMES = 'C C# D Eb E F F# G Ab A Bb B'.split()
def scale(root, minor=False, harm_=False):
    iv = (0, 2, 3, 5, 7, 8, 11 if harm_ else 10) if minor else (0, 2, 4, 5, 7, 9, 11); return [(B.pc(root) + i) % 12 for i in iv]


# ------------------------------------------------------------------ the cues
@cue
def manor():
    """A solemn lament in C minor for strings, organ and choir."""
    s = Song('manor', 60, 16, hall=3.4, key='C minor', tail=7, tone='orch')
    A = chords('Cm | Fm/C | G7/B | Cm | Ab | Fm | Db | G7')
    Bc = chords('Ab | Eb/G | Fm | Cm/Eb | Db | Ab/C | Dm7b5 G7 | Cm', at=32)
    C = A + Bc
    v1 = s.part('v1', 'vlns', gain=0, pan=-0.35, rev=0.5, hum=0.015); v2 = s.part('v2', 'vlas', gain=-6, pan=0.15, rev=0.5, hum=0.015)
    vc = s.part('vc', 'vcs', gain=-3, pan=0.35, rev=0.45, hum=0.015); cb = s.part('cb', 'cbs', gain=-5, pan=0.2, rev=0.4)
    org = s.part('org', 'church', gain=-11, rev=0.6, fx=[HP(70), LP(3500)]); ch = s.part('ch', 'choir', gain=-6, rev=0.7, fx=[HP(150)])
    hn = s.part('hn', 'horn', gain=-7, pan=-0.15, rev=0.6); tp = s.part('tp', 'timp', gain=-9, rev=0.5)
    M1 = 'G4:2 C5:1.5 D5:.5 | Eb5:2 C5:2 | D5:1.5 C5:.5 B4:1 D5:1 | C5:3 r:1 | C5:2 Eb5:1.5 F5:.5 | Ab5:2 F5:2 | F5:1.5 Eb5:.5 Db5:1 F5:1 | D5:3 B4:1'
    M2 = 'Eb5:2 Ab5:1.5 G5:.5 | G5:2 Eb5:2 | F5:1.5 G5:.5 Ab5:1 C6:1 | G5:3 r:1 | F5:2 Ab5:1.5 F5:.5 | Eb5:2 C5:2 | D5:1.5 F5:.5 D5:1 B4:1 | C5:4'
    play(vc, 0, M1, 32, vel=92, tr=-12, leg=1.02)
    play(v1, 32, M2, 32, vel=96, leg=1.02)
    play(vc, 32, harm(M2, Bc, 32, 2, scale('C', True)), 32, vel=80, tr=-12, leg=1.0)
    play(hn, 16, 'Ab3:4 | Ab3:4 | Ab3:4 | G3:4', 16, vel=70)
    play(hn, 32, 'C4:4 | Bb3:4 | C4:4 | C4:4 | Db4:4 | C4:4 | Ab3:2 G3:2 | G3:4', 32, vel=82)
    for i in range(16):
        v1.expr(i * 4, 2, 85, 120).expr(i * 4 + 2, 1.9, 120, 90); vc.expr(i * 4, 2, 85, 122).expr(i * 4 + 2, 1.9, 122, 90)
    pads(v2, C, 68, 55, 70, 2)
    pads(org, C, 60, 48, 67, 4)
    pads(ch, Bc, 78, 57, 76, 3, swell=(70, 115))
    pads(ch, A[4:], 55, 55, 70, 3, swell=(50, 85))
    bassline(cb, C, [(0, 4, 0)], 85, 28)
    for i, c in enumerate(C):
        if i in (0, 8, 15): tp.n(c.at, 2, c.bass(41), 80)
    for i in range(16): tp.n(28 + i * 0.25, 0.25, note('G2'), 35 + i * 4)
    for i in range(8): tp.n(58 + i * 0.25, 0.25, note('G2'), 40 + i * 5)
    return s


@cue
def pomp():
    """A stiff little baroque march in D for harpsichord, strings and bassoon."""
    s = Song('pomp', 96, 20, hall=1.9, key='D major', tone='orch')
    A = chords('D | A/C# | Bm | F#m/A | G | D/F# | Em7 A7 | D')
    Bc = chords('Bm | F#m | G | D | Em | Bm/D | E7 | A7', at=32)
    T = chords('D G | D/A A7 | Bm G | Em A7', at=64)
    C = A + Bc + T
    hc = s.part('hc', 'harpsi', gain=-5, pan=-0.3, rev=0.25, hum=0.005); v1 = s.part('v1', 'vlns', gain=-2, pan=0.3, rev=0.3, hum=0.006)
    v2 = s.part('v2', 'vlas', gain=-8, pan=0.1, rev=0.3); vc = s.part('vc', 'vcs', gain=-5, pan=0.4, rev=0.25)
    bn = s.part('bn', 'bassoon', gain=-3, pan=-0.1, rev=0.25, hum=0.006); ob = s.part('ob', 'oboe', gain=-5, pan=0.0, rev=0.3)
    M1 = ('D5:.75! E5:.25 F#5:.75 D5:.25 A5:1 F#5:1 | E5:.75 F#5:.25 G5:.75 E5:.25 C#5:1 A4:1 | B4:.75 C#5:.25 D5:.75 B4:.25 F#5:1 D5:1 | C#5:.75 D5:.25 E5:.75 C#5:.25 A4:2 |'
          'B4:.5. D5:. G5:. D5:. B5:1 G5:1 | A5:.5. F#5:. D5:. F#5:. A5:1 F#5:1 | G5:.75 F#5:.25 E5:.5 D5 C#5 E5 A5 G5 | F#5:.5 E5 D5:2 r:1')
    M2 = ('F#5:1.5 E5:.5 D5:1 B4:1 | C#5:1.5 E5:.5 F#5:2 | G5:1.5 F#5:.5 E5:1 D5:1 | F#5:.25 E5 F#5 G5 F#5:1 D5:2 |'
          'E5:.5 G5 B5 G5 E5 G5 B5:1 | D5:.5 F#5 B5 F#5 D5 F#5 B5:1 | G#5:.75 A5:.25 B5:.75 G#5:.25 E5:1 D5:1 | C#5:.5 E5 A5 G5 F#5 E5 D5 C#5')
    M3 = 'A5:1 F#5 B5 G5 | F#5:1 A5 G5 E5 | D5:.5 F#5 B5 A5 G5 F#5 E5 D5 | E5:.75 F#5:.25 G5:.75 B5:.25 A5:.5 G5 F#5 E5'
    play(v1, 0, M1, 32, vel=88, leg=0.8); play(ob, 32, M2, 32, vel=90, leg=0.85); play(v1, 48, ' '.join(M2.split('|')[4:]), 16, vel=80, leg=0.8)
    play(v1, 64, M3, 16, vel=95, leg=0.8); play(v2, 64, harm(M3, T, 64, 2, scale('D')), 16, vel=80, leg=0.8)
    arp(hc, C, (0, 2, 1, 2, 3, 2, 1, 2), 0.5, 72, 55, 1.2)
    comp_(v2, A + Bc, [(1, 0.4), (3, 0.4)], 70, 55, 69, 2)
    bassline(vc, C, [(0, 0.5, 0), (1, 0.5, 0), (2, 0.5, 7), (3, 0.5, 0)], 80, 38)
    # the bassoon fusses along underneath
    bassline(bn, A, [(0, 0.4, 0), (1.5, 0.3, 12), (2, 0.4, 7), (3, 0.3, '3'), (3.5, 0.3, 'n')], 88, 45)
    bassline(bn, Bc + T, [(0, 0.4, 0), (0.5, 0.3, 12), (1, 0.4, 7), (2, 0.4, 0), (2.5, 0.3, '3'), (3, 0.4, 7), (3.5, 0.3, 'n')], 88, 45)
    return s


@cue
def sneak():
    """Tiptoeing in E minor: pizzicato, bassoon and clarinet."""
    s = Song('sneak', 104, 20, hall=1.5, key='E minor', swing=0.12, tone='orch')
    A = chords('Em | Em | Am | B7 | Em | C | Am B7 | Em')
    Bc = chords('Am | D7 | G | C | F#m7b5 | B7 | Em C | Am B7', at=32)
    T = chords('Em | Em | C | B7', at=64); C = A + Bc + T
    pz = s.part('pz', 'vpizz', gain=-3, pan=-0.35, rev=0.25); cp = s.part('cp', 'cpizz', gain=-2, pan=0.3, rev=0.2); bp_ = s.part('bp', 'bpizz', gain=-4, pan=0.1, rev=0.2)
    bn = s.part('bn', 'bassoon', gain=0, pan=0.15, rev=0.22); cl = s.part('cl', 'clar', gain=-1, pan=-0.15, rev=0.25)
    xy = s.part('xy', 'xylo', gain=-9, pan=0.4, rev=0.25); dr = s.part('dr', 'kit', gain=-13, pan=0.2, rev=0.2)
    M1 = ('E3:.5. r G3. r B3. A#3. B3. r | E3:.5. r G3. r C4. B3. r:1 | A3:.5. r C4. r E4. D#4. E4. r | D#4:.5. r B3. r F#3. r B2:1 |'
          'E3:.5. r G3. r B3. A#3. B3. E4. | D#4:.5. E4. G4. r E4. C4. r:1 | C4:.5. B3. A3. r A3. G3. F#3. D#3. | E3:.5. r B2. r E3. r:1.5')
    M2 = ('A4:.5. C5. E5:1 D#5:.5. E5. r:1 | F#5:.5. E5. D5. C5. A4:1 r:1 | G4:.5. B4. D5:1 C#5:.5. D5. r:1 | E5:.5. D5. C5. B4. G4:1 r:1 |'
          'A4:.5. C5. E5. r F#5. E5. C5. r | B4:.5. D#5. F#5. r A5. F#5. D#5. r | G5:.5. F#5. E5. B4. C5. E5. G5. r | F#5:.5 E5 D#5 C5 B4 A4 G4 F#4')
    play(bn, 0, M1, 32, vel=100, leg=0.6)
    play(cl, 16, ' '.join(M1.split('|')[4:]), 16, vel=78, tr=24, leg=0.6)
    play(cl, 32, M2, 32, vel=92, leg=0.7); play(xy, 48, ' '.join(M2.split('|')[4:]), 16, vel=70, tr=12)
    play(bn, 32, 'A2:1. r:1 E3:1. r | D3:1. r A2. r | G2:1. r D3. r | C3:1. r G2. r | F#2:1. r C3. r | B2:1. r F#2. r | E2:1. r C3. r | A2:1. r B2. r', 32, vel=85)
    play(bn, 64, 'E3:.5. r:.5 r:1 F3:.5. E3. r:1 | E3:.5. r:.5 r:1 A#3:.5. B3. r:1 | C4:.5. B3. A#3. A3. G#3. G3. F#3. F3. | D#3:.5. r F#3. r A3. r B3. D#4.', 16, vel=95)
    play(xy, 64, 'r:3 E6:.5. r | r:3 B5:.5. r | r:4 | r:2 B5:.25 C6 C#6 D6 D#6:.5. r', 16, vel=75)
    bassline(cp, C, [(0, 0.4, 0), (1, 0.4, 7), (2, 0.4, 0), (3, 0.4, 7)], 88, 40)
    bassline(bp_, C, [(0, 0.5, 0), (2, 0.5, 7)], 85, 28)
    comp_(pz, C, [(0.5, 0.3), (1.5, 0.3), (2.5, 0.3), (3.5, 0.3, 6)], 72, 59, 76, 3)
    groove(dr, 20, {'wh': '..x...x...x...xo', 'wl': '....x.......x...', 'r': '....o.......o...'}, 80)
    return s


@cue
def chase():
    """A breathless comic chase in G minor for brass, strings and xylophone."""
    s = Song('chase', 160, 28, hall=1.6, key='G minor', tone='orch')
    A = chords('Gm | Gm | Cm | D7 | Gm | Eb | Am7b5 D7 | Gm D7')
    A2 = shift(A, 32)
    Bc = chords('Bb | F/A | Gm | Dm | Eb | Cm | D7 | D7', at=64)
    T = chords('Gm | Ab | A7 | D7', at=96); C = A + A2 + Bc + T
    tp = s.part('tp', 'trumpet', gain=-1, pan=0.2, rev=0.22, hum=0.006); br = s.part('br', 'brass', gain=-5, pan=-0.2, rev=0.25)
    tb = s.part('tb', 'trombone', gain=-5, pan=0.35, rev=0.2); sx = s.part('sx', 'alto', gain=-3, pan=-0.3, rev=0.2)
    bs = s.part('bs', 'bari', gain=-6, pan=-0.1, rev=0.15); st = s.part('st', 'vlns', gain=-6, pan=-0.45, rev=0.3, hum=0.005)
    xy = s.part('xy', 'xylo', gain=-7, pan=0.45, rev=0.2); tu = s.part('tu', 'tuba', gain=-4, rev=0.15)
    dr = s.part('dr', 'kit', gain=-3, rev=0.15, kit=32, hum=0.004); ti = s.part('ti', 'timp', gain=-10, rev=0.3)
    M1 = ('G4:.5! Bb4 D5 G5 F#5:.5. G5. r:1 | D5:.5 Eb5 D5 C#5 D5:1 Bb4:1 | C5:.5! Eb5 G5 C6 B5:.5. C6. r:1 | A5:.5 Bb5 A5 G5 F#5:1 D5:1 |'
          'G5:.5! r G5 F5 Eb5 D5 C5 Bb4 | G4:.5 Bb4 Eb5 G5 Bb5:1 G5:1 | A5:.5 G5 Eb5 C5 D5 F#5 A5 C6 | Bb5:.5. G5. D5. r D5:.5 E5 F#5 A5')
    M2 = ('F5:1.5! D5:.5 F5:1 Bb5:1 | A5:1.5 G5:.5 F5:2 | G5:1.5 D5:.5 G5:1 Bb5:1 | A5:3 F5:1 | G5:1.5 Bb5:.5 G5:1 Eb5:1 | Eb5:1.5 G5:.5 C6:2 |'
          'A5:.5! r A5 r Bb5 r A5 r | F#5:.5 G5 G#5 A5 Bb5 B5 C6 C#6')
    M3 = 'G5:.5! D5 Bb4 D5 G5 D5 Bb4 D5 | Ab5:.5! Eb5 C5 Eb5 Ab5 Eb5 C5 Eb5 | A5:.5! E5 C#5 E5 A5 G5 E5 C#5 | D5:.5! r:1 D5:.5! r:1 F#5:.5 A5'
    play(sx, 0, M1, 32, vel=100, leg=0.8); play(xy, 0, M1, 32, vel=90, tr=12)
    play(tp, 32, M1, 32, vel=105, leg=0.8); play(sx, 32, harm(M1, A2, 32, 1), 32, vel=92, leg=0.8); play(xy, 32, M1, 32, vel=90, tr=12)
    play(tp, 64, M2, 32, vel=108); play(br, 64, harm(M2, Bc, 64, 1), 32, vel=95, tr=-12)
    play(tp, 96, M3, 16, vel=108, leg=0.7); play(sx, 96, M3, 16, vel=100, tr=-12, leg=0.7); play(tb, 96, M3, 16, vel=100, tr=-24, leg=0.7)
    arp(st, C, (0, 1, 2, 1, 3, 2, 1, 2), 0.5, 85, 67, 0.7)
    arp(xy, Bc, (3, 2, 1, 0, 1, 2, 3, 4), 0.5, 75, 67, 0.8)
    comp_(br, A + A2, [(0, 0.4, 10), (1.5, 0.4), (3, 0.4, 5)], 88, 55, 72, 4)
    comp_(tb, A2 + Bc, [(1, 0.4), (3, 0.4)], 85, 48, 62, 2)
    bassline(tu, C, [(0, 0.7, 0), (1, 0.7, 7), (2, 0.7, 0), (3, 0.7, 'n')], 100, 31)
    bassline(bs, C, [(0, 0.4, 0), (0.5, 0.4, 12), (1.5, 0.4, 0), (2, 0.4, 7), (2.5, 0.4, 12), (3.5, 0.4, 7)], 95, 38)
    groove(dr, 28, {'k': ['x.....x.x.......', 'x.....x.x.....x.'], 's': ['....X..o.o..X...', '....X..o....X.oo'], 'R': 'x.x.x.x.x.x.x.x.', 'tb': '..x...x...x...x.'}, 95)
    for b in (0, 8, 16, 24): dr.n(b * 4, 1, 'x', 105)
    for b in (7, 15, 23, 27): fill(dr, b * 4 + 2, 2, 100)
    for b in (0, 8, 16, 24, 25, 26, 27): ti.n(b * 4, 1, [c for c in C if c.at == b * 4][0].bass(41), 100)
    return s


@cue
def recital():
    """Earnest minimalism in D minor for a modern dance: piano ostinato, cello, marimba, a gong."""
    s = Song('recital', 80, 16, hall=2.4, key='D minor', tone='orch')
    C = chords('Dm | Dm | Bb | Bb | Gm | Gm | A | A | Dm | F/C | Bb | Gm6 | Em7b5 | A7 | Dm | A')
    pn = s.part('pn', 'piano', gain=-2, pan=-0.2, rev=0.3, hum=0.006); lh = s.part('lh', 'piano', gain=-5, pan=-0.1, rev=0.3)
    vc = s.part('vc', 'cello', gain=0, pan=0.3, rev=0.35, hum=0.012); mr = s.part('mr', 'marimba', gain=-5, pan=0.4, rev=0.3, hum=0.005)
    dr = s.part('dr', 'kit', gain=-10, pan=-0.4, rev=0.3, hum=0.004); gg = s.part('gg', 'syn', gain=-12, rev=0.5)
    cl = s.part('cl', 'clar', gain=-6, pan=-0.35, rev=0.35)
    arp(pn, C, (0, 2, 3, 2, 1, 2, 3, 4), 0.5, 70, 57, 1.6)
    bassline(lh, C, [(0, 1.8, 0), (2, 1.8, 0)], 80, 36)
    bassline(lh, C, [(0, 1.8, 12), (2, 1.8, 7)], 65, 36)
    M1 = 'A3:3 D4:1 | F4:2 E4:1 D4:1 | D4:3 F4:1 | Bb3:4 | Bb3:2 D4:2 | G4:3 F4:1 | E4:2 C#4:2 | A3:4'
    M2 = 'D4:2 F4:1 A4:1 | A4:3 G4:1 | F4:2 D4:2 | E4:3 D4:1 | Bb3:2 D4:1 E4:1 | G4:2 E4:1 C#4:1 | D4:4 | C#4:2 r:2'
    play(vc, 0, M1, 32, vel=95, leg=1.0); play(vc, 32, M2, 32, vel=100, leg=1.0)
    for i in range(16): vc.expr(i * 4, 1.5, 80, 120).expr(i * 4 + 1.5, 2.4, 120, 85)
    play(cl, 32, 'r:2 A5:2 | C6:4 | r:2 D6:2 | Bb5:4 | r:2 G5:2 | G5:4 | F5:4 | E5:2 r:2', 32, vel=70)
    arp(mr, C[4:], (0, None, 2, 1, None, 2, 3, None), 0.5, 80, 62, 1)
    groove(dr, 16, {'wl': 'x.......x.......', 'wh': ['....x.......x...', '....x.......x.x.'], 'f': 'x.......x.......'}, 85)
    for b in (0, 8): gg.n(b * 4, 4, 'gong', 110)
    gg.n(0, 2, 'boom', 80); gg.n(32, 2, 'boom', 90)
    for i in range(4): dr.n(60 + 2 + i * 0.5, 0.3, 't', 70 + i * 10)
    return s


@cue
def avant():
    """An art gallery: isolated struck and bowed tones over a slow drone."""
    s = Song('avant', 70, 14, hall=4.0, key='E minor', tail=8, tone='soft')
    R = s.R
    dr = s.part('dr', synth('saw', 300, 200, 2, a=3, d=2, s=1, r=3, det=9), gain=-10, rev=0.5)
    bw = s.part('bw', B.bowl, gain=-8, pan=-0.3, rev=0.6); bl = s.part('bl', lambda p, d, v, q: B.bell(p, d, v, q, 2.76, 1.5, 3), gain=-9, pan=0.4, rev=0.6, dly=0.5)
    pn = s.part('pn', 'piano', gain=-3, pan=0.1, rev=0.6, hum=0.03); pl = s.part('pl', lambda p, d, v, q: B.pluck(p, d, v, q, 0.8, 1.2), gain=-7, pan=-0.5, rev=0.5, dly=0.4)
    mt = s.part('mt', 'syn', gain=-15, pan=0.5, rev=0.7); vc = s.part('vc', 'cello', gain=-9, pan=0.3, rev=0.6)
    pz = s.part('pz', 'pizz', gain=-8, pan=0.2, rev=0.5)
    s.delay = 0.75
    for i, p in enumerate(['E2', 'E2', 'F2', 'E2']): dr.n(i * 14, 13, p, 90); dr.n(i * 14, 13, note(p) + 7, 60)
    sc = [note(n) for n in 'E3 F3 B3 C4 E4 F4 G#4 B4 C5 D#5 E5'.split()]
    for i, (t, n) in enumerate([(0, 'E4'), (9, 'B4'), (17, 'F4'), (28, 'C5'), (37, 'B4'), (46, 'G#4')]): bw.n(t, 6, n, 90)
    for t, n in [(2, 'B5'), (2.75, 'C6'), (13, 'F5'), (22, 'E6'), (22.5, 'D#6'), (33, 'G#5'), (41, 'C6'), (50.5, 'B5'), (51, 'F5')]: bl.n(t, 2, n, 80)
    for t, ns in [(0, 'E2+F3'), (6.5, 'B3+C4'), (11, 'E4'), (15.5, 'F2+E3+B3'), (20, 'G#4+C5'), (26, 'D#4'), (28, 'F2+C3'), (31.5, 'B4+F5'), (36, 'C4+E4'), (42, 'E2+B2'), (44.5, 'F4+G#4'), (49, 'C5'), (53, 'B2+F3')]:
        pn.strum(t, 3, [note(n) for n in ns.split('+')], 70, 0.05)
    t = 4.0
    while t < 54:
        k = int(R.integers(2, 6)); base = int(R.integers(0, 6))
        for i in range(k): pl.n(t + i * float(R.choice([0.25, 0.33, 0.5])), 0.6, sc[min(10, base + i)], 60 + 8 * i)
        t += float(R.uniform(5, 9))
    for t in (7, 18.5, 19.25, 30, 39.5, 47, 47.75, 52): mt.n(t, 1, 'metal' if int(t) % 2 else 'metal2', 80)
    for t in (10, 10.5, 24, 35, 35.75, 45): pz.n(t, 0.5, sc[int(R.integers(0, 8))], 80)
    vc.n(16, 8, 'E2', 70).expr(16, 4, 20, 110).expr(20, 4, 110, 20); vc.n(38, 8, 'F2', 70).expr(38, 4, 20, 110).expr(42, 4, 110, 20)
    return s


@cue
def tension():
    """A ticking pulse in D minor under staccato low strings."""
    s = Song('tension', 108, 20, hall=2.0, key='D minor', tone='soft')
    C = chords('Dm | Dm | Dm | Eb/D | Dm | Dm | Bb | A | Dm | Dm | Gm/D | Dm | Bb | Gm | Eb | A7 | Dm | Dm | Bb | A')
    tk = s.part('tk', 'syn', gain=-13, pan=0.3, rev=0.2, hum=0.002); bm = s.part('bm', 'syn', gain=-6, rev=0.3)
    vc = s.part('vc', 'vcs', gain=-2, pan=0.3, rev=0.25, hum=0.005); cb = s.part('cb', 'cbs', gain=-5, rev=0.25)
    pl = s.part('pl', synth('saw', 180, 900, 0.08, d=0.15, s=0.3, r=0.05, sub=0.5), gain=-6, rev=0.05, hum=0.002)
    tr = s.part('tr', 'vtrem', gain=-11, pan=-0.4, rev=0.5); pn = s.part('pn', 'piano', gain=-6, pan=-0.25, rev=0.5, dly=0.3)
    pz = s.part('pz', 'apizz', gain=-7, pan=-0.3, rev=0.3); hn = s.part('hn', 'horn', gain=-9, rev=0.5)
    groove(tk, 20, {'tick': 'x...x...x...x...', 'tock': '..o...o...o...o.'}, 90)
    for i, c in enumerate(C):
        r = c.bass(38)
        for j, (t, a) in enumerate([(0, 12), (0.75, 0), (1.5, 4), (2, 10), (2.75, 0), (3.5, 4)]): vc.n(c.at + t, 0.22, r + 12 if r < 40 else r, 80 + a)
        for j in range(8): pl.n(c.at + j * 0.5, 0.3, c.bass(33), 100 if j % 2 == 0 else 70)
        if i % 4 == 0: bm.n(c.at, 2, 'boom', 100)
        if i % 2 == 0: cb.n(c.at, 7.8, c.bass(33), 70)
    pads(tr, C[8:], 60, 69, 84, 2, swell=(40, 100))
    play(pn, 0, 'r:2 A5:1 F5:1 | r:4 | r:2 A5:1 Bb5:1 | r:4 | r:2 D6:1 A5:1 | r:4 | r:1 F5:1 D5:2 | r:4', 32, vel=70)
    play(pn, 32, 'D5:1 r A5:1 r | Ab5:2 r:2 | D5:1 r Bb5:1 r | A5:2 r:2 | F5:1 r D6:1 r | C#6:2 Bb5:2 | G5:2 Bb5:2 | A5:4', 32, vel=75)
    play(pn, 64, 'r:2 A5:1 F5:1 | r:4 | r:2 F5:1 E5:1 | r:4', 16, vel=70)
    arp(pz, C[4:16], (0, None, 2, None, 1, 2, None, 3), 0.5, 75, 57, 0.8)
    play(hn, 48, 'D4:4 | D4:4 | Eb4:4 | C#4:4', 16, vel=75)
    hn.expr(48, 14, 60, 120)
    return s


def power(P, C, rhythm, vel=95, lo=40, bar=4, fifth=True):
    """Power chords on a guitar."""
    for c in C:
        r = c.bass(lo); ch = [r, r + 7, r + 12] if fifth else [r, r + 7]
        b0 = np.floor(c.at / bar + 1e-9) * bar
        while b0 < c.at + c.dur - 1e-9:
            for t, d, a in rhythm:
                if c.at - 1e-9 <= b0 + t < c.at + c.dur - 1e-9: P.strum(b0 + t, d, ch, vel + a, 0.006)
            b0 += bar


def guitars(s, gain=-5, drive=8, spread=0.7):
    return [s.part(f'g{i}', 'clean', gain=gain, pan=spread * (2 * i - 1), rev=0.08, hum=0.007, fx=[lambda x, i=i: amp(x, drive * (1 + 0.15 * i), 4200 - 500 * i)]) for i in range(2)]


def lead(s, drive=10, gain=-3, tone=3600, more=(), **kw):
    return s.part('ld', 'drive', gain=gain, fx=[lambda x: amp(x, drive / 4, tone + 600), *more], **kw)


E8 = [(i * 0.5, 0.45, 10 if i % 2 == 0 else -6) for i in range(8)]
ROCK = {'k': ['X.....x.x.x.....', 'X.....x.x.....x.'], 's': ['....X.......X...', '....X..o....X..o'], 'h': 'x.o.x.o.x.o.x.o.'}


def kit(dr, bars, pats=ROCK, vel=100, every=8, start=0):
    groove(dr, bars, pats, vel, start=start)
    for b in range(0, bars, every): dr.n((start + b) * 4, 1, 'x', vel + 5)
    for b in range(every - 1, bars, every): fill(dr, (start + b) * 4 + 3, 1, vel)


DRUMS = [lambda x: comp(x, 3, -2, 0.015, 0.12), lambda x: sat(x, 1.2), EQ(70, 3), EQ(400, -3), lambda x: B.shelf(x, 6000, -4)]


@cue
def psych():
    """Hypnotic psychedelic rock in E: fuzz riff, organ, sitar drone and a phased lead."""
    s = Song('psych', 112, 32, hall=2.2, key='E minor'); s.delay = 0.75
    A = chords('Em | Em | D/E | Em | Em | Em | C | D'); A2 = shift(A, 32)
    Bc = chords('C | D | Em | Em | C | D | Bm | B7', at=64); A3 = shift(A, 96); C = A + A2 + Bc + A3
    dr = s.part('dr', 'kit', gain=0, rev=0.12, kit=8, hum=0.004, fx=DRUMS)
    bs = s.part('bs', 'pick', gain=-3, rev=0.02, fx=[CMP(4), lambda x: sat(x, 2)])
    g = guitars(s, -5, 12); s.shape = [(0, -1.5), (7.9, -1.5), (8, 0), (16, -1), (24, 0.5), (32, 0.5)]
    ld = lead(s, 16, -3, 3400, [lambda x: phaser(x, 0.4)], pan=0.1, rev=0.3, dly=0.35)
    og = s.part('og', 'rorgan', gain=-7, pan=-0.3, rev=0.3, fx=[lambda x: chorus(x, 0.002, 6, 0.6, 0.004), lambda x: phaser(x, 0.2)])
    si = s.part('si', 'sitar', gain=-5, pan=0.4, rev=0.35, dly=0.3)
    riff = 'E2:.5! E2 G2 E2 A2:.5 A#2 B2:.5 D3:.5 | E3:.5! D3 B2 A2 G2:.5 E2 D2:.5 E2'
    for base in (0, 32, 96):
        for k in range(3):
            for P in g: play(P, base + k * 8, riff, 8, vel=100, tr=12)
            play(bs, base + k * 8, riff, 8, vel=100)
    for P in g: power(P, [c for c in C if c.name in ('C', 'D', 'Bm', 'B7') or 64 <= c.at < 96], [(0, 1.4, 12), (1.5, .9, 4), (2.5, .45, 0), (3, .9, 6)], 92)
    bassline(bs, [c for c in C if c.name in ('C', 'D', 'Bm', 'B7') or 64 <= c.at < 96], [(i * .5, .45, 0 if i % 4 != 3 else 12) for i in range(8)], 98, 33)
    pads(og, A[4:] + A2 + Bc + A3, 75, 55, 74, 3)
    arp(si, A[4:6], (0, 2, 3, 2, 4, 3, 2, 3), 0.5, 75, 52, 1.5)
    play(si, 0, 'E4:.5 G4 A4 B4:1.5 A4:.5 G4 | E4:2 r:2 | F#4:.5 A4 D5 A4 B4:1 A4:1 | G4:.5 F#4 E4:3 | r:8 | E5:.5 D5 C5 B4 C5:2 | D5:.5 C5 B4 A4 F#4:2', 32, vel=95)
    L1 = 'B4:1.5! D5:.5 E5:2 | G5:1 F#5:.5 E5 D5:1 B4:1 | A4:1.5 D5:.5 F#5:2 | E5:3 r:1 | E5:.5 G5 A5 A#5 B5:1.5 A5:.5 | G5:.5 E5 G5:1 E5:2 | G5:1.5 E5:.5 C5:1 E5:1 | F#5:1.5 A5:.5 F#5:1 D5:1'
    L2 = 'E5:3 G5:1 | F#5:2 D5:2 | E5:1 G5 B5:2 | A5:.5 G5 E5:3 | G5:2 E5:1 C5:1 | D5:2 F#5:1 A5:1 | B5:3 F#5:1 | D#5:1 F#5 A5 B5'
    play(ld, 32, L1, 32, vel=100, leg=1.0); play(ld, 64, L2, 32, vel=100, leg=1.0); play(ld, 96, L1, 32, vel=104, leg=1.0)
    play(si, 108, 'r:2 B4:.5 A4 G4 E4', 4, vel=85); arp(si, A3[4:], (0, None, 2, 3, None, 2, 3, None), 0.5, 72, 52, 1.5)
    arp(si, Bc, (0, None, 2, 3, None, 2, 4, 3), 0.5, 75, 52, 1.5)
    kit(dr, 32, {'k': ['X.....x.x.......', 'X..x..x.x.x.....'], 's': '....X.......X..o', 'h': 'x.o.x.o.x.o.x.o.', 'tb': '....x.......x...'})
    ld.feel(1.0, 0.25)
    si.feel(1.0, 0.2, 6, glide=True, into=0.12, every=0.6)
    return s


@cue
def credits():
    """Strutting rock and roll in A for the end credits: boogie piano, crunchy guitars, baritone sax."""
    s = Song('credits', 132, 32, hall=1.4, key='A major', swing=0.1)
    A = chords('A | A | D | A | F#m | D | E | E7'); A2 = shift(A, 32)
    Bc = chords('D | D | A | A | Bm | C#m | D | E7', at=64); A3 = shift(A, 96); C = A + A2 + Bc + A3
    dr = s.part('dr', 'kit', gain=0, rev=0.12, kit=16, hum=0.004, fx=DRUMS)
    bs = s.part('bs', 'pick', gain=-3, rev=0.02, fx=[CMP(4)])
    g = guitars(s, -5, 7); s.shape = [(0, -1.5), (7.9, -1.5), (8, 0), (15.9, 0), (16, -1), (24, 0.5), (32, 0.5)]
    pn = s.part('pn', 'bright', gain=-7, pan=-0.35, rev=0.15, fx=[HP(150)])
    ld = lead(s, 10, -3, 3800, pan=0.15, rev=0.22, dly=0.2)
    br = s.part('br', 'bari', gain=-6, pan=0.3, rev=0.15); hn = s.part('hn', 'brass', gain=-8, pan=0.25, rev=0.2); sx = s.part('sx', 'tenor', gain=-3, pan=-0.1, rev=0.22)
    # boogie rhythm on the left guitar, ringing chords on the right
    for c in C:
        r = c.bass(40); maj = c.iv[1] == 4
        for i, iv in enumerate([7, 7, 9, 9, 7, 7, 9, 9]): g[0].n(c.at + i * .5, .42, [r, r + (iv if maj else 7)], 100 if i % 2 == 0 else 88)
    power(g[1], A, [(0, 1.4, 12), (1.5, .9, 6), (2.5, 1.4, 8)], 95, 45)
    power(g[1], A2 + Bc + A3, [(0, .9, 12), (1, .45, 0), (1.5, .9, 8), (2.5, .45, 0), (3, .45, 6), (3.5, .45, 0)], 95, 45)
    bassline(bs, C, [(0, .45, 0), (.5, .45, 0), (1, .45, '3'), (1.5, .45, '3'), (2, .45, 7), (2.5, .45, 7), (3, .45, 9), (3.5, .45, 7)], 98, 33)
    comp_(pn, C, [(i * .5, .4, 10 if i % 2 else 0) for i in range(8)], 80, 57, 76, 3)
    bassline(br, A + A3, [(0, .4, 0), (1.5, .4, 0), (2.5, .4, 7), (3, .8, 12)], 100, 40)
    comp_(hn, A2 + Bc, [(0, .5, 10), (1.5, .4), (3.5, .4, 5)], 90, 60, 76, 3)
    L1 = 'E5:.5! C#5 E5 F#5:.5 A5:1.5 F#5:.5 | E5:.5 C#5 A4:1 r:1 C#5:.5 E5 | F#5:.5! A5 F#5 D5 F#5:1 A5:1 | E5:2.5 r:.5 C#5:.5 E5 | F#5:1! E5:.5 C#5 F#5:1 A5:1 | A5:.5 F#5 D5 F#5 A5:1.5 F#5:.5 | G#5:1! F#5:.5 E5 B4:1 E5:1 | G#5:.5 F#5 E5 D5 C#5 B4 r:1'
    L2 = 'A5:2! F#5:1 D5:1 | F#5:.5 G5 F#5 E5 D5:2 | C#5:1 E5 A5:2 | G5:.5 F#5 E5 C#5 E5:2 | D5:1 F#5 B5:2 | G#5:1 E5 C#5:2 | D5:.5 F#5 A5 F#5 D6:2 | B5:1 G#5 E5:.5 F#5 G#5 B5'
    play(sx, 0, L1, 32, vel=100, tr=-12); play(ld, 32, L1, 32, vel=104); play(ld, 64, L2, 32, vel=104, tr=-12); play(ld, 96, L1, 32, vel=108); play(sx, 96, L1, 32, vel=100, tr=-12)
    comp_(hn, A3, [(0, .5, 10), (1.5, .4), (3.5, .4, 5)], 90, 60, 76, 3)
    kit(dr, 32, {**ROCK, 'c': '....x.......x...', 'tb': '..x...x...x...x.'})
    ld.feel(1.0, 0.2); sx.feel(1.0, 0.15, every=0.6)
    return s


@cue
def road():
    """Swamp rock in E: a chugging riff, cowbell and boogie bass."""
    s = Song('road', 126, 24, hall=1.3, key='E major')
    A = chords('E | E | A | E | E | E | B7 A | E'); Bc = chords('A | A | E | E | C#m | A | B | B7', at=32); A2 = shift(A, 64); C = A + Bc + A2
    dr = s.part('dr', 'kit', gain=0, rev=0.1, kit=8, hum=0.004, fx=DRUMS)
    bs = s.part('bs', 'pick', gain=-3, rev=0.02, fx=[CMP(4)])
    g = guitars(s, -6, 9)
    ld = lead(s, 12, -3, 3600, pan=-0.1, rev=0.2, dly=0.15)
    og = s.part('og', 'organ', gain=-11, pan=0.3, rev=0.2, fx=[lambda x: chorus(x, 0.002, 6, 0.6, 0.004)])
    for c in C:
        r = c.bass(40)
        for i, (iv, a) in enumerate([(7, 12), (7, 0), (9, 6), (7, 0), (10, 8), (9, 0), (7, 6), (9, 0)][:int(c.dur * 2)]):
            for P in g: P.n(c.at + i * .5, .42, [r, r + (iv if c.iv[1] == 4 else 7)], 92 + a)
            bs.n(c.at + i * .5, .45, c.bass(33) + [0, 0, c.iv[1], c.iv[1], 7, 7, 9, 7][i], 98)
    pads(og, Bc + A2, 70, 55, 72, 3)
    L1 = 'B4:.5! D5 E5:1 E5:.5 D5 B4:1 | G4:.5 G#4 B4:1 r:2 | C#5:.5 E5 G5:1 E5:.5 C#5 A4:1 | B4:2 r:2 | E5:.5! E5 G5 E5 D5 B4 D5:1 | E5:1.5 B4:.5 G#4:2 | F#5:1 D#5:.5 B4 C#5:1 E5:1 | E5:2.5 r:1.5'
    L2 = 'A5:1.5 G5:.5 E5:1 C#5:1 | E5:.5 G5 A5:1 G5 E5 | G#5:1.5 E5:.5 B4:2 | r:1 B4:.5 D5 E5 G5 G#5:1 | G#5:1.5 E5:.5 C#5:2 | E5:1 C#5 A4:2 | B4:.5 D#5 F#5 A5 B5:2 | A5:.5 F#5 D#5 B4 A4 F#4 r:1'
    play(ld, 0, L1, 32, vel=98, tr=-12); play(ld, 32, L2, 32, vel=102, tr=-12); play(ld, 64, L1, 32, vel=104)
    kit(dr, 24, {**ROCK, 'cb': 'x...x...x...x.x.'})
    ld.feel(1.5, 0.25, every=0.7)
    return s


@cue
def brawl():
    """Garage rock in A for a scuffle."""
    s = Song('brawl', 144, 24, hall=1.2, key='A major')
    A = chords('A | A | C D | A | A | A | F G | E'); Bc = chords('D | D | A | A | F | G | E | E', at=32); A2 = shift(A, 64); C = A + Bc + A2
    dr = s.part('dr', 'kit', gain=0, rev=0.12, kit=16, hum=0.005, fx=DRUMS)
    bs = s.part('bs', 'pick', gain=-3, rev=0.02, fx=[CMP(4), lambda x: sat(x, 2.5)])
    g = guitars(s, -5, 16)
    ld = lead(s, 16, -3, 3800, rev=0.2)
    pn = s.part('pn', 'honky', gain=-8, pan=0.3, rev=0.15, fx=[HP(200)])
    for P in g: power(P, C, E8, 100)
    bassline(bs, C, [(i * .5, .45, 0) for i in range(8)], 100, 33)
    comp_(pn, C, [(i * .5, .35, 8 if i % 2 else 0) for i in range(8)], 90, 62, 81, 3)
    L1 = 'A4:.5! A4 C5 A4 D5:.5 C5 A4:1 | r:1 E5:.5 G5 E5 D5 C5:1 | C5:1 E5 D5 F#5 | E5:2 r:2 | A5:.5! G5 E5 G5 A5:1 E5:1 | G5:.5 E5 D5 C5 A4:2 | C5:1 A4 D5 B4 | E5:.5 G#5 B5 G#5 E5:2'
    L2 = 'F#5:1.5 E5:.5 D5:2 | A4:.5 D5 F#5 A5:2.5 | E5:1.5 C#5:.5 A4:2 | r:2 C#5:.5 E5 A5:1 | A5:2 F5:2 | G5:2 B5:2 | G#5:1 E5 B4 E5 | G#5:.5 G#5 G#5 G#5 B5:2'
    play(ld, 0, L1, 32, vel=104); play(ld, 32, L2, 32, vel=104, tr=-12); play(ld, 64, L1, 32, vel=108)
    kit(dr, 24, {'k': ['X.x...x.X.x...x.', 'X.....x.X.x.x...'], 's': '....X..o.o..X...', 'R': 'x.x.x.x.x.x.x.x.'}, 108, 4)
    ld.feel(1.0, 0.25)
    return s


@cue
def western():
    """A cowboy ballad in D: country guitar, fiddle, steel and humming voices."""
    s = Song('western', 76, 16, hall=2.0, key='D major', tone='soft')
    C = chords('D | G | D | A | Bm | G | Em A | D | G | D/F# | Em | D | Bm | G | Em7 A7 | D')
    gt = s.part('gt', 'steel', gain=-1, pan=-0.3, rev=0.25, hum=0.01); fd = s.part('fd', 'fiddle', gain=-4, pan=0.2, rev=0.35, hum=0.012)
    st = steel(s, -3, pan=0.3); up = s.part('up', 'upright', gain=-4, rev=0.1)
    hm = s.part('hm', 'oohs', gain=-8, rev=0.5, fx=[LP(2500), HP(100)]); dr = s.part('dr', 'kit', gain=-13, kit=40, rev=0.2)
    hc = s.part('hc', 'harmonica', gain=-7, pan=-0.4, rev=0.35); md = s.part('md', 'mandolin', gain=-9, pan=0.5, rev=0.25)
    boomchick(gt, C, 76); comp_(md, C[4:], [(1, .3), (3, .3, 5)], 75, 60, 76, 3, strum=0.008)
    bassline(up, C, [(0, 1.8, 0), (2, 1.4, 7), (3.5, .4, 'n')], 85, 33)
    M1 = 'F#4:1.5 A4:.5 D5:2 | D5:1 B4 G4:2 | A4:1.5 F#4:.5 A4:1 D5:1 | C#5:3 r:1 | D5:1.5 C#5:.5 B4:1 F#4:1 | G4:1 B4 D5:2 | E5:1.5 D5:.5 C#5:1 E5:1 | D5:3 r:1'
    M2 = 'B4:2 D5:1 E5:1 | F#5:3 D5:1 | E5:1.5 F#5:.5 G5:1 E5:1 | F#5:3 r:1 | F#5:1.5 E5:.5 D5:1 B4:1 | D5:2 B4:1 G4:1 | G4:1 B4 A4 C#5 | D5:4'
    play(fd, 0, M1, 32, vel=85, leg=1.0); play(st, 32, M2, 32, vel=95, leg=1.0); play(fd, 48, harm(' '.join(M2.split('|')[4:]), C, 48, 2, scale('D')), 16, vel=70, leg=1.0)
    play(st, 12, 'r:1 E4:1 A4:2', 4, vel=80); play(st, 28, 'r:1 A4:1 F#4:2', 4, vel=80)
    play(hc, 4, 'r:2 B4:1 D5:1', 4, vel=70); play(hc, 20, 'r:2 G4:1 B4:1', 4, vel=70); play(hc, 44, 'r:1 A4:1 F#4:2', 4, vel=70)
    st.feel(1.0, 0.15, 5, glide=True, into=0.18, every=0.8); fd.feel(0.7, 0.12, every=0.5)
    pads(hm, C, 70, 50, 67, 3, swell=(70, 110))
    groove(dr, 16, {'k': 'x.......x.......', 's': '....o.......o...', 's2': 'o.o.o.o.o.o.o.o.'}, 70)
    return s


@cue
def sorrow():
    """A slow country waltz in A minor."""
    s = Song('sorrow', 66, 20, meter=3, hall=2.6, key='A minor', tone='soft')
    C = chords('Am | Am | F | C | Dm | Am | E | E7 | Am | C | F | Dm | Am | E7 | Am | Am | F | G | E | E7', 3)
    gt = s.part('gt', 'steel', gain=-4, pan=-0.3, rev=0.3, hum=0.012); st = steel(s, -2, pan=0.2)
    fd = s.part('fd', 'fiddle', gain=-4, pan=0.35, rev=0.4, hum=0.015); up = s.part('up', 'upright', gain=-5, rev=0.15)
    vc = s.part('vc', 'vcs_s', gain=-13, rev=0.5)
    arp(gt, C[:8], (0, 2, 3, 4, 3, 2), 0.5, 68, 45, 3, 6); boomchick(gt, C[8:], 66)
    bassline(up, C, [(0, 2.7, 0)], 80, 33, 3)
    M1 = 'E5:2 C5:1 | A4:3 | A4:1 C5 F5 | E5:3 | F5:2 D5:1 | C5:2 A4:1 | B4:2 G#4:1 | E4:3'
    M2 = 'A4:1 C5 E5 | G5:2 E5:1 | A5:2 F5:1 | D5:3 | C5:1.5 B4:.5 A4:1 | G#4:2 B4:1 | A4:3 | r:3'
    M3 = 'C5:2 A4:1 | B4:2 D5:1 | B4:3 | G#4:2 r:1'
    play(st, 0, M1, 24, vel=90, leg=1.0); play(fd, 24, M2, 24, vel=85, leg=1.0); play(st, 48, M3, 12, vel=85, leg=1.0)
    play(fd, 12, 'A4:3 | A4:3 | G#4:3 | G#4:3', 12, vel=60); play(st, 45, 'r:1 C5:1 B4:1', 3, vel=75)
    pads(vc, C[8:], 60, 48, 64, 2)
    st.feel(1.0, 0.15, 5, glide=True, into=0.2, every=0.8); fd.feel(0.7, 0.12, every=0.5)
    return s


def steel(s, gain=-3, **kw):
    """A pedal steel: a Hawaiian guitar that glides between notes."""
    return s.part('st', 'hawai', gain=gain, rev=0.4, hum=0.012, fx=[CMP(4, -6), EQ(2500, -2), lambda x: trem(x, 4.5, 0.12)], **kw)


def boomchick(P, C, vel=75, lo=40):
    """Country guitar: a bass note on the beat and a strum after it."""
    v = None
    for c in C:
        v = voicing(c, v, 52, 69, 4); r = c.bass(lo); m = P.song.meter
        for i in range(int(c.dur)):
            t = c.at + i; k = int(round(t)) % m
            if k == 0: P.n(t, 0.95, r, vel + 12)
            elif k == 2 and m == 4: P.n(t, 0.95, r + 7 if r + 7 < 52 else r - 5, vel + 6)
            else:
                P.strum(t, 0.45 if m == 4 else 0.9, v, vel, 0.012)
                if m == 4: P.strum(t + 0.5, 0.4, v[1:], vel - 14, 0.01, up=True)


def swingkit(dr, bars, vel=75, start=0):
    groove(dr, bars, {'R': 'x...x..xx...x..x', 'p': '....x.......x...', 'k': 'g.......g.......', 's': ['................', '.......g......o.']}, vel, start=start)


@cue
def noir():
    """Late-night detective jazz in C minor."""
    s = Song('noir', 72, 16, hall=2.0, key='C minor', swing=0.33, tone='soft')
    C = chords('Cm9 | Cm6 | Fm9 | G7b9 | Cm9 | Ab7 | Dm7b5 G7b9 | Cm6 G7b9 | Fm9 | Bb13 | EbM9 | Ab7 | Dm7b5 | G7b9 | Cm9 Ab7 | Dm7b5 G7b9')
    up = s.part('up', 'upright', gain=-2, rev=0.1, fx=[CMP(3)]); dr = s.part('dr', 'kit', gain=-10, kit=40, pan=0.2, rev=0.2, fx=[lambda x: B.shelf(x, 4000, -6)])
    pn = s.part('pn', 'grand', gain=-7, pan=-0.35, rev=0.25); tp = s.part('tp', 'mtpt', gain=-1, pan=0.15, rev=0.35, lag=0.03)
    sx = s.part('sx', 'tenor', gain=-1, pan=-0.1, rev=0.3, lag=0.03, fx=[LP(5000)])
    walk(up, C, 88, 31); swingkit(dr, 16)
    comp_(pn, C, [(0, 1.2, 5), (1.5, 0.8, -8)], 65, 52, 72, 4, True)
    comp_(pn, [c for c in C if c.dur == 2], [(2, 1.2), (3.5, .4, -10)], 62, 52, 72, 4, True)
    M1 = 'r:1 G4:.5 C5 Eb5:2 | D5:.5 C5 A4:2 r:1 | r:.5 Ab4 C5 Eb5 G5:1.5 F5:.5 | D5:2 B4:1 r:1 | r:1 Eb5:.5 D5 C5 G4 C5:1 | F#4:2.5 r:1.5 | F4:1 Ab4 B4 D5 | C5:3 r:1'
    M2 = 'Ab4:1.5 G4:.5 F4:1 C5:1 | D5:2 C5:.5 Ab4 G4:1 | G4:1.5 Bb4:.5 D5:2 | C5:2.5 r:1.5 | r:.5 F4 Ab4 C5 F5:1 D5:1 | B4:1.5 Ab4:.5 G4:2 | Eb4:1 G4 F#4 Eb4 | D4:1 F4 B3:1 r:1'
    play(tp, 0, M1, 32, vel=88, tr=12, leg=0.97); play(sx, 32, M2, 32, vel=90, tr=-12, leg=0.97)
    tp.feel(0.6, 0.12, every=0.5); sx.feel(0.8, 0.12, every=0.6)
    return s


@cue
def mellow():
    """Warm soul jazz in C."""
    s = Song('mellow', 80, 20, hall=1.8, key='C major', swing=0.15, tone='soft')
    A = chords('CM9 | Am9 | Dm9 | G13 | Em7 A7 | Dm9 | FM9 | G7sus G13'); Bc = chords('FM9 | Em7 | Dm9 | CM9', at=32); A2 = shift(A, 48); C = A + Bc + A2
    rh = s.part('rh', 'rhodes', gain=-4, pan=-0.25, rev=0.25, fx=[lambda x: trem(x, 4, 0.3, True)])
    gt = s.part('gt', 'jazzgtr', gain=-1, pan=0.25, rev=0.25, lag=0.02); bs = s.part('bs', 'bass', gain=-3, rev=0.03, fx=[CMP(3), LP(1500)])
    dr = s.part('dr', 'kit', gain=-8, kit=40, rev=0.15, fx=[lambda x: B.shelf(x, 5000, -4)]); vb = s.part('vb', 'vibes', gain=-8, pan=0.4, rev=0.35)
    comp_(rh, C, [(0, 1.4, 5), (1.5, 1.0, -8), (2.5, 1.3, -4)], 68, 52, 74, 4, True, 0.015)
    bassline(bs, C, [(0, 1.4, 0), (1.5, .4, 0), (2.5, .9, 7), (3.5, .4, 'n')], 88, 33)
    groove(dr, 20, {'k': 'x......x..x.....', 'r': '....x.......x...', 'h': 'x.o.x.o.x.o.x.o.'}, 80)
    M1 = 'E5:1.5 D5:.5 B4:1 G4:1 | C5:2.5 r:.5 A4:.5 B4 | C5:1 E5 F5:.5 E5 C5:1 | B4:3 r:1 | G4:1 B4 C#5 E5 | F5:1.5 E5:.5 D5:1 A4:1 | C5:1 E5 A5:1.5 G5:.5 | F5:2 D5:1 r:1'
    M2 = 'A5:2 G5:1 E5:1 | G5:3 D5:1 | F5:1.5 E5:.5 C5:2 | E5:3 r:1'
    play(gt, 0, M1, 32, vel=90, tr=-12); play(vb, 32, M2, 16, vel=85); play(gt, 48, M1, 32, vel=92, tr=-12); play(vb, 64, ' '.join(M1.split('|')[4:]), 16, vel=65)
    gt.feel(0.5, 0.1, every=0.4)
    return s


@cue
def lounge():
    """Easy funk-pop in E dorian for the alley jukebox."""
    s = Song('lounge', 100, 24, hall=1.3, key='D major', swing=0.12, sw16=True)
    A = chords('Em9 | A13 | Em9 | A13 | CM9 | Bm7 | Am9 | B7sus B7'); Bc = chords('CM9 | D6 | Bm7 | Em9 | Am9 | D13 | GM9 | B7', at=32); A2 = shift(A, 64); C = A + Bc + A2
    dr = s.part('dr', 'kit', gain=1, rev=0.1, hum=0.004, fx=DRUMS); bs = s.part('bs', 'bass', gain=0, rev=0.02, hum=0.004, fx=[CMP(4)])
    gt = s.part('gt', 'funkgtr', gain=-5, pan=0.5, rev=0.1, fx=[HP(300)]); cv = s.part('cv', 'clav', gain=-6, pan=-0.5, rev=0.1, fx=[HP(250)])
    rh = s.part('rh', 'rhodes', gain=-8, pan=-0.2, rev=0.2, fx=[lambda x: chorus(x)]); hn = s.part('hn', 'brass', gain=-4, pan=0.15, rev=0.2)
    ld = s.part('ld', 'clean', gain=-3, pan=0.1, rev=0.25, dly=0.15, fx=[CMP(4, -8), lambda x: chorus(x)]); st = s.part('st', 'vlns', gain=-11, rev=0.35, fx=[HP(250)])
    groove(dr, 24, {'k': ['X.....x...x.....', 'X..x......x..x..'], 's': '....X..g.g..X..g', 'h': 'xoxoxoxoxoxoxoxo', 'tb': '....x.......x...'}, 92)
    for b in (7, 15, 23): fill(dr, b * 4 + 3, 1, 90)
    bassline(bs, C, [(0, .6, 0), (.75, .2, 12), (1.5, .4, 0), (2.5, .4, '7'), (3, .2, 12), (3.5, .4, 'n')], 98, 31)
    comp_(gt, C, [(i * .25, .15, 10 if i % 4 == 2 else -15) for i in range(16) if i % 4 != 1], 80, 62, 76, 3, True, 0.005)
    comp_(cv, C, [(.5, .2), (1.25, .2), (2, .3, 8), (2.75, .2), (3.5, .2)], 80, 55, 70, 3, True)
    comp_(rh, C, [(0, 2.3), (2.5, 1.3, -6)], 70, 55, 74, 4, True)
    H = 'r:.5 B4:.5. D5. E5:1 r:1.5 | r:2 F#5:.5. E5. C#5:1 | r:.5 B4:.5. D5. E5:.5 G5 F#5:1.5 | E5:1.5 r:2.5 | G5:1.5 E5:.5 D5:1 B4:1 | D5:1.5 B4:.5 A4:2 | C5:.5 E5 G5 B5 A5:1 G5:1 | F#5:2 D#5:1 r:1'
    H2 = 'E5:2 G5:1 B5:1 | A5:3 F#5:1 | D5:2 F#5:1 A5:1 | G5:3 r:1 | C5:1 E5 G5:2 | F#5:2 E5:1 C5:1 | B4:2 D5:1 F#5:1 | D#5:3 r:1'
    play(ld, 0, H, 32, vel=95, tr=-12); play(ld, 32, H2, 32, vel=95, tr=-12); play(hn, 64, H, 32, vel=92, tr=-12); play(ld, 64, H, 32, vel=85, tr=-12)
    comp_(hn, [A[0], A[3], A[7]], [(2.5, .3, 5), (3, .3), (3.5, .4, 8)], 85, 60, 76, 3, True)
    pads(st, Bc + A2, 65, 64, 81, 3, rootless=True, swell=(70, 110))
    ld.feel(1.0, 0.15)
    comp_(hn, Bc, [(0, .4, 10), (1.5, .3), (3.5, .4)], 82, 60, 76, 3, True)
    return s


@cue
def caper():
    """Clumsy heist funk in G minor."""
    s = Song('caper', 112, 24, hall=1.3, key='G minor', swing=0.1, sw16=True)
    A = chords('Gm7 | Gm7 | C9 | C9 | Gm7 | Gm7 | Eb7 | D7'); Bc = chords('Cm7 | F7 | BbM7 | EbM7 | Am7b5 | D7 | Gm7 | D7', at=32); A2 = shift(A, 64); C = A + Bc + A2
    dr = s.part('dr', 'kit', gain=-1, rev=0.1, hum=0.004, fx=DRUMS); pc_ = s.part('pc', 'kit', gain=-9, pan=0.5, rev=0.15)
    bs = s.part('bs', 'slap', gain=-1, rev=0.02, fx=[CMP(4)]); tu = s.part('tu', 'tuba', gain=-6, rev=0.1)
    gt = s.part('gt', 'clean', gain=-8, pan=-0.5, rev=0.1, fx=[lambda x: wah(x, 112 / 60 * 2), HP(250)])
    br = s.part('br', 'brass', gain=-3, pan=0.2, rev=0.2); sx = s.part('sx', 'tenor', gain=-2, pan=-0.15, rev=0.2)
    groove(dr, 24, {'k': ['X..x......x..x..', 'X..x...x..x.....'], 's': '....X..g.g..X...', 'h': 'x.xox.xox.xox.xo'}, 95)
    for b in (7, 15, 23): fill(dr, b * 4 + 3, 1, 95)
    groove(pc_, 24, {'bh': 'x.oxx.o.x.oxx.o.', 'bl': '...x..x....x..x.'}, 85)
    bassline(bs, C, [(0, .5, 0), (1, .25, 0), (1.5, .4, '3'), (2, .5, 7), (2.75, .2, 10), (3, .4, 12), (3.5, .4, 10)], 100, 31)
    bassline(tu, A + A2, [(0, .4, 0), (1.5, .4, 0), (2, .4, 7)], 90, 34)
    comp_(gt, C, [(i * .5 + .25, .2) for i in range(8)] + [(i, .2, 10) for i in range(4)], 80, 58, 72, 3, True)
    comp_(br, A + A2, [(0, .35, 12), (.75, .3), (2.5, .6, 5)], 95, 58, 76, 4, True)
    M = 'r:1 G3:.5 Bb3 C4 C#4 D4:1 | F4:.5. D4. r:3 | r:1 E4:.5 G4 Bb4:1 G4:1 | E4:.5. C4. r:3 | D4:.5. r F4. G4. r:.5 Bb4 A4 G4 | D4:1 r:3 | Eb4:.5 G4 Bb4 C#5:1 Bb4:.5 G4:1 | F#4:.5. A4. C5. r D5:1 r:1'
    M2 = 'Eb4:1.5 G4:.5 Bb4:2 | A4:1 G4:.5 F4 Eb4:2 | D4:1.5 F4:.5 A4:2 | G4:3 r:1 | C5:1 A4 Eb4:2 | F#4:1 A4 C5:2 | Bb4:.5 A4 G4 D4 G4:2 | F#4:.5. r A4. r C5. A4. F#4. r'
    play(sx, 0, M, 32, vel=100); play(sx, 32, M2, 32, vel=100); play(br, 32, harm(M2, Bc, 32, 1), 32, vel=80); play(sx, 64, M, 32, vel=104, tr=12)
    sx.feel(0.8, 0.12)
    return s


@cue
def heist():
    """Cool sixties spy jazz in E minor."""
    s = Song('heist', 116, 24, hall=1.8, key='E minor', swing=0.2)
    A = chords('Em | EmM7 | Em7 | Em6 | Em | EmM7 | C7 | B7'); Bc = chords('Am7 | D7 | GM7 | CM7 | F#m7b5 | B7 | Em6 | B7', at=32); A2 = shift(A, 64); C = A + Bc + A2
    up = s.part('up', 'upright', gain=-2, rev=0.08, fx=[CMP(3)]); dr = s.part('dr', 'kit', gain=-6, kit=32, rev=0.15, fx=[lambda x: B.shelf(x, 5000, -5)])
    pc_ = s.part('pc', 'kit', gain=-9, pan=-0.5, rev=0.15); gt = s.part('gt', 'clean', gain=-7, pan=0.4, rev=0.4, fx=[lambda x: trem(x, 6, 0.4)])
    fl = s.part('fl', 'flute', gain=-2, pan=-0.15, rev=0.3); vb = s.part('vb', 'vibes', gain=-5, pan=0.3, rev=0.3); br = s.part('br', 'brass', gain=-4, pan=0.1, rev=0.25)
    bassline(up, C, [(0, .9, 0), (1, .9, 7), (2, .9, 12), (3, .4, 7), (3.5, .4, 'n')], 92, 31)
    for c in A + A2:
        for t, d, iv in ((0, 1.4, 0), (1.5, .5, 7), (2, .9, c.iv[-1] if len(c.iv) > 3 else 12), (3, .9, 7)): gt.n(c.at + t, d, c.bass(40) + iv, 95 if t == 0 else 82)
    swingkit(dr, 24, 90); groove(dr, 24, {'k': 'x.......x.......', 'r': '.......x......x.'}, 80); groove(pc_, 24, {'bh': 'x..xx.x.x..xx.x.', 'bl': '......x.......xx'}, 85)
    comp_(vb, C, [(0, 1.5), (1.5, 2, -8)], 70, 59, 76, 4, True)
    M1 = 'B5:1.5! G5:.5 E5:2 | D#5:1 E5 G5:2 | D5:1.5 E5:.5 G5:1 B5:1 | C#6:3 r:1 | B5:.5 A#5 B5 G5 E5:2 | F#5:.5 G5 B5:1 D#6:2 | E6:1.5 C6:.5 Bb5:1 G5:1 | F#5:2 D#5:1 r:1'
    M2 = 'C6:2 A5:1 E5:1 | F#5:2 A5:2 | B5:2 F#5:1 D5:1 | E5:3 r:1 | A5:1.5 C6:.5 E6:2 | D#6:2 B5:1 A5:1 | G5:3 r:1 | r:2 F#5:.5 G5 A5 A#5'
    tp = s.part('tp', 'mtpt', gain=-2, pan=-0.15, rev=0.3)
    play(fl, 0, M1, 32, vel=95, tr=-12); play(fl, 32, M2, 32, vel=95); play(tp, 64, M1, 32, vel=95, tr=-12); tp.feel(0.6, 0.1)
    for b in (3, 7, 11, 15, 19, 23):
        c = C[b]; v = voicing(c, None, 58, 76, 4); br.n(b * 4 + 2.5, .3, v, 105).n(b * 4 + 3, .8, v, 112)
    comp_(br, Bc, [(0, .4, 10), (1.5, .4)], 85, 55, 70, 3, True)
    return s


@cue
def exotica():
    """Bachelor-pad exotica in F."""
    s = Song('exotica', 100, 20, hall=2.2, key='F major', swing=0.15, tone='soft')
    A = chords('FM9 | FM9 | Gm9 | C13 | FM9 | D7b9 | Gm9 C9 | FM9 C7'); Bc = chords('BbM9 | Bbm6 | Am7 D7 | Gm9 C9', at=32); A2 = shift(A, 48); C = A + Bc + A2
    vb = s.part('vb', 'vibes', gain=-1, pan=-0.2, rev=0.35, fx=[lambda x: trem(x, 5, 0.25)]); fl = s.part('fl', 'flute', gain=-2, pan=0.25, rev=0.35)
    up = s.part('up', 'upright', gain=-3, rev=0.08); pc_ = s.part('pc', 'kit', gain=-6, pan=0.4, rev=0.2); dr = s.part('dr', 'kit', gain=-11, kit=40, pan=-0.3, rev=0.2)
    st = s.part('st', 'vlns_s', gain=-11, rev=0.45); pn = s.part('pn', 'piano', gain=-9, pan=-0.4, rev=0.25); mr = s.part('mr', 'marimba', gain=-10, pan=0.5, rev=0.3)
    bassline(up, C, [(0, 1.4, 0), (1.5, .5, 7), (2, 1.4, 7), (3.5, .5, 'n')], 88, 33)
    groove(pc_, 20, {'bh': 'x.x..xx.x.x..x..', 'bl': '...x.......x..x.', 'ch': '......x.......xx', 'cl': '..............x.', 'sh': 'x.o.x.o.x.o.x.o.'}, 82)
    groove(dr, 20, {'k': 'x.....x.x.......', 'r': '...x..x....x.x..'}, 75)
    pads(st, C, 65, 64, 81, 3, rootless=True, swell=(70, 105))
    comp_(pn, C, [(0, .8), (1.5, .6, -8), (3, .6, -5)], 68, 53, 70, 4, True)
    arp(mr, C, (0, None, 2, 1, None, 3, 2, None), .5, 70, 60, 1)
    M1 = 'A5:1.5 G5:.5 E5:1 C5:1 | D5:.5 E5 G5:3 | Bb5:1.5 A5:.5 F5:1 D5:1 | E5:3 r:1 | C6:1.5 A5:.5 G5:1 E5:1 | F#5:1.5 Eb5:.5 C5:2 | D5:1 F5 E5 G5 | F5:3 r:1'
    M2 = 'D6:2 C6:1 A5:1 | Db6:3 Bb5:1 | C6:2 A5:1 F#5:1 | G5:2 E5:2'
    play(vb, 0, M1, 32, vel=92); play(fl, 32, M2, 16, vel=90); play(fl, 48, M1, 32, vel=92); play(vb, 48, harm(M1, A2, 48, 1), 32, vel=75)
    return s


@cue
def latin():
    """Latin rock in A minor."""
    s = Song('latin', 116, 24, hall=1.5, key='A minor')
    A = chords('Am7 | D9 | Am7 | D9 | Am7 | D9 | FM7 | E7'); Bc = chords('Dm7 | G7 | CM7 | FM7 | Bm7b5 | E7 | Am | E7', at=32); A2 = shift(A, 64); C = A + Bc + A2
    dr = s.part('dr', 'kit', gain=-3, rev=0.1, fx=DRUMS); pc_ = s.part('pc', 'kit', gain=-3, pan=-0.4, rev=0.15); tm = s.part('tm', 'kit', gain=-8, pan=0.45, rev=0.15)
    bs = s.part('bs', 'bass', gain=-3, rev=0.03, fx=[CMP(4)]); og = s.part('og', 'porgan', gain=-7, pan=0.35, rev=0.2, fx=[lambda x: chorus(x, 0.002, 6, 0.6, 0.004)])
    ld = lead(s, 14, -2, 3400, pan=-0.05, rev=0.3, dly=0.2)
    groove(dr, 24, {'k': 'x.....x.x.....x.', 'r': '...x..x...x.x...', 'h': 'x.x.x.x.x.x.x.x.'}, 90)
    groove(pc_, 24, {'cm': '....x.......x...', 'ch': 'x.o...xxx.o...x.', 'cl': '......x.......xx'}, 95)
    groove(tm, 24, {'cb': 'x...x...x...x...', 'th': ['..............xx', '..........x.x.xx']}, 85)
    for b in (7, 15, 23): fill(tm, b * 4 + 2, 2, 100, ('th', 'th', 'tl', 'tl'))
    bassline(bs, C, [(0, 1.2, 0), (1.5, .9, 7), (2.5, .4, 12), (3, .9, 7)], 98, 33)
    comp_(og, C, [(0, .4, 10), (.75, .3), (1.5, .4, 5), (2.5, .4), (3, .3), (3.5, .4, 5)], 82, 57, 74, 4, True)
    L1 = 'E5:1.5! G5:.5 A5:2 | F#5:1 E5:.5 C5 A4:2 | C5:.5 D5 E5 G5 E5:1.5 C5:.5 | D5:3 r:1 | A5:1.5 G5:.5 E5:1 G5:1 | F#5:1.5 E5:.5 D5:2 | C5:1 E5 A5:2 | G#5:2 E5:1 r:1'
    L2 = 'F5:2 E5:.5 D5 A4:1 | B4:1 D5 F5:2 | E5:2 D5:.5 C5 G4:1 | A4:3 r:1 | D5:1 F5 A5:2 | G#5:1.5 F5:.5 E5:1 D5:1 | C5:3 r:1 | r:1 B4:.5 C5 D5 E5 F#5 G#5'
    play(ld, 0, L1, 32, vel=100, leg=1.0); play(ld, 32, L2, 32, vel=100, leg=1.0); play(ld, 64, L1, 32, vel=104, leg=1.0)
    ld.feel(1.5, 0.3, every=0.7)
    return s


@cue
def dream():
    """Floating folk-pop in F."""
    s = Song('dream', 84, 20, hall=2.8, key='F major', tone='soft')
    A = chords('Fadd9 | C/E | Dm7 | BbM7 | F | Am7 | BbM7 | Csus C'); Bc = chords('Dm7 | Am7 | BbM7 | C', at=32); A2 = shift(A, 48); C = A + Bc + A2
    gt = s.part('gt', 'twelve', gain=-2, pan=-0.3, rev=0.35, fx=[lambda x: chorus(x)]); st = s.part('st', 'vlns_s', gain=-9, pan=0.2, rev=0.5)
    gl = s.part('gl', 'glock', gain=-16, pan=0.4, rev=0.5, dly=0.3); eg = s.part('eg', 'clean', gain=-4, pan=0.15, rev=0.5, dly=0.4, fx=[CMP(5, -10), lambda x: chorus(x)]); bs = s.part('bs', 'bass', gain=-5, rev=0.05, fx=[LP(1200)])
    dr = s.part('dr', 'kit', gain=-10, kit=8, rev=0.25); fl = s.part('fl', 'flute', gain=-3, pan=0.1, rev=0.45)
    arp(gt, C, (0, 2, 3, 4, 5, 4, 3, 2), .5, 72, 48, 3)
    pads(st, C, 65, 57, 76, 4, swell=(70, 110)); bassline(bs, C, [(0, 2.5, 0), (2.5, 1.4, 0)], 82, 33)
    groove(dr, 20, {'k': 'x.........x.....', 'r': '....x.......x...', 'h': 'o.o.o.o.o.o.o.o.'}, 75)
    M1 = 'C6:2 A5:1 G5:1 | G5:3 E5:1 | F5:2 A5:1 C6:1 | D6:3 r:1 | C6:2 A5:1 F5:1 | E5:2 G5:1 C6:1 | Bb5:2 A5:1 F5:1 | G5:4'
    M2 = 'A5:1.5 G5:.5 F5:2 | E5:1.5 G5:.5 C6:2 | D6:2 C6:1 A5:1 | G5:4'
    play(eg, 0, M1, 32, vel=85, tr=-12, leg=1.0); play(fl, 32, M2, 16, vel=88); play(fl, 48, M1, 32, vel=90, tr=-12); play(gl, 48, M1, 32, vel=70); play(eg, 48, harm(M1, A2, 48, 2, scale('F')), 32, vel=75, tr=-12)
    eg.feel(0.5, 0.1)
    return s


@cue
def easy():
    """Polite seventies soft rock in D."""
    s = Song('easy', 96, 20, hall=1.5, key='D major')
    A = chords('D | A/C# | Bm7 | G | D/F# | G | Em7 | A7sus A'); Bc = chords('G | A | F#m7 | Bm7', at=32); A2 = shift(A, 48); C = A + Bc + A2
    gt = s.part('gt', 'steel', gain=-5, pan=-0.4, rev=0.2); rh = s.part('rh', 'rhodes', gain=-7, pan=0.35, rev=0.2, fx=[lambda x: chorus(x)])
    ld = s.part('ld', 'clean', gain=-3, pan=0.1, rev=0.25, fx=[lambda x: chorus(x), CMP(3)]); l2 = s.part('l2', 'clean', gain=-8, pan=-0.2, rev=0.25)
    bs = s.part('bs', 'bass', gain=-4, rev=0.03, fx=[CMP(3)]); dr = s.part('dr', 'kit', gain=-6, rev=0.15)
    comp_(gt, C, [(0, .9, 10), (1, .45), (1.5, .9, -8), (2.5, .45, -8), (3, .45, 4), (3.5, .45, -8)], 78, 50, 71, 5, strum=0.012)
    pads(rh, C, 65, 57, 74, 4); bassline(bs, C, [(0, 1.4, 0), (1.5, .4, 0), (2, 1.4, 0), (3.5, .4, 7)], 88, 33)
    groove(dr, 20, {'k': 'x.......x.x.....', 's': '....x.......x...', 'h': 'x.o.x.o.x.o.x.o.', 'tb': '....o.......o...'}, 82)
    M1 = 'F#5:1.5 E5:.5 D5:1 A4:1 | E5:2 C#5:2 | D5:1.5 C#5:.5 B4:1 F#4:1 | G4:1 B4 D5:2 | A5:1.5 F#5:.5 D5:2 | B4:1 D5 G5:2 | F#5:1 E5 D5 B4 | D5:2 C#5:2'
    M2 = 'B4:1 D5 G5:2 | E5:1 C#5 A4:2 | C#5:1 E5 A5:2 | F#5:3 r:1'
    for at, m, n in ((0, M1, 32), (32, M2, 16), (48, M1, 32)):
        play(ld, at, m, n, vel=92, tr=-12); play(l2, at, harm(m, C, at, 2, scale('D')), n, vel=85, tr=-12)
    return s


@cue
def swagger():
    """A flamenco rumba strut in A minor."""
    s = Song('swagger', 104, 24, hall=1.4, key='A minor')
    A = chords('Am | G | F | E | Am | G | F | E7'); Bc = chords('Dm | Am | E7 | Am | Dm | Am | Bb | E7', at=32); A2 = shift(A, 64); C = A + Bc + A2
    g1 = s.part('g1', 'nylon', gain=-3, pan=-0.45, rev=0.2, hum=0.006); g2 = s.part('g2', 'nylon', gain=-6, pan=0.45, rev=0.2, hum=0.008)
    ld = s.part('ld', 'nylon', gain=0, pan=0.05, rev=0.25, hum=0.006); bs = s.part('bs', 'fretless', gain=-4, rev=0.05, fx=[CMP(3)])
    dr = s.part('dr', 'kit', gain=-5, rev=0.15, hum=0.005); cp = s.part('cp', 'syn', gain=-9, pan=0.3, rev=0.25, hum=0.008)
    rumba = [(0, .7, 14), (.75, .25, -10), (1, .45, 4), (1.5, .9, 12), (2.5, .45, -8), (3, .45, 8), (3.5, .25, -8), (3.75, .25, -12)]
    comp_(g1, C, rumba, 88, 52, 72, 5, strum=0.01); comp_(g2, C, [(t + 0.02, d, a) for t, d, a in rumba], 80, 57, 76, 4, strum=0.014)
    bassline(bs, C, [(0, 1.4, 0), (1.5, 1.4, 7), (3, .9, 'n')], 95, 33)
    groove(dr, 24, {'k': 'X.....x.x.......', 'r': '....X..x....X...', 's': '....o.......o..o', 'sh': 'xoxoxoxoxoxoxoxo'}, 92)
    groove(cp, 24, {'clap': ['...x..x...x.x...', '...x..x...x.x.x.']}, 95)
    M1 = 'E5:.75! F5:.25 E5:.5 C5 A4:1 C5:.5 E5 | D5:.75 E5:.25 D5:.5 B4 G4:2 | C5:.75 D5:.25 C5:.5 A4 F4:.5 A4 C5 F5 | E5:.25 F5 E5 D5 E5:1 G#4:2 | A4:.25 B4 C5 D5 E5:1 A5:1.5 G5:.5 | G5:.75 F5:.25 E5:.5 D5 B4:2 | A4:.5 C5 F5 E5 D5 C5 B4 A4 | G#4:.5 B4 D5 F5 E5:2'
    M2 = 'F5:1.5 E5:.5 D5:.5 E5 F5 A5 | A5:1.5 G#5:.5 A5:.5 E5 C5:1 | B4:.25 C5 D5 E5 F5:.5 E5 D5 B4 G#4:1 | A4:.5 C5 E5 A5:2.5 | D5:.25 E5 F5 G5 A5:1 F5 D5 | E5:.25 F5 E5 D5 C5:1 A4:2 | Bb4:.5 D5 F5:1 D5:.5 Bb4 F4:1 | E4:.25 F4 G#4 A4 B4 C5 D5 E5 F5:.5 E5 D5 B4'
    play(ld, 0, M1, 32, vel=105); play(ld, 32, M2, 32, vel=105); play(ld, 64, M1, 32, vel=108); play(g2, 64, harm(M1, A2, 64, 2, scale('A', True, True)), 32, vel=90, tr=-12)
    return s


def render(name):
    s = CUES[name](); y = s.render(); G = f'{W_GEN}'
    os.makedirs(G, exist_ok=True)
    sf.write(f'{G}/{name}_c.wav', y, B.SR, subtype='PCM_24')
    json.dump(dict(score=0, bpm=s.bpm, loop=True, key=s.key, meter=s.meter, steady=1, phase=0, down=[]), open(f'{G}/{name}_c.json', 'w'))
    print(f'{name}: {len(y) / B.SR:.1f}s at {s.bpm} bpm', flush=True)


W_GEN = f'{B.W}/gen'
if __name__ == '__main__':
    for n in sys.argv[1:] or CUES: render(n)
