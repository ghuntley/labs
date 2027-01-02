"""The score: twenty original cues. A four-note figure (up a third, down a step, up a fourth)
runs through the title, the chase, the piano piece and the escape."""
import numpy as np
from band import *
import band

SONGS = {}
def cue(f): SONGS[f.__name__.rstrip('_')] = f; return f

# The figure, in D minor, and its major twin.
MOTIF = 'D5 F5 E5 A5 - - G5 - F5 - E5 C#5 D5 - - -'
MOTIF2 = 'D5 F5 E5 A5 - - C6 - Bb5 - A5 G5 A5 - - -'
HOPE = 'D5 F#5 E5 A5 - - G5 - F#5 - E5 C#5 D5 - - -'
HOPE2 = 'D5 F#5 E5 A5 - - B5 - A5 - G5 F#5 E5 - - -'


def sub(P, a, b=None):
    """The chords from bar a up to bar b, moved to the start."""
    return [(x - a * 4, L, c) for x, L, c in P if a * 4 <= x < (b if b is not None else 1e9) * 4]


def sweep(s, pts, q=0.9, mode='lp'):
    """Filter automation: [(bar, hz), ...]."""
    def f(x):
        b = np.arange(len(x)) / SR * s.bpm / 60 / s.sig
        return svf(x, np.exp(np.interp(b, [p[0] for p in pts], np.log([p[1] for p in pts]))), q, mode)
    return f


def swell(s, pts):
    def f(x):
        b = np.arange(len(x)) / SR * s.bpm / 60 / s.sig
        return x * np.interp(b, [p[0] for p in pts], [p[1] for p in pts]).astype(F32)[:, None]
    return f


def gtr(s, name, side, drive=9, gain=-5, **kw):
    return s.part(name, 27, gain, amp={'drive': drive, 'tone': kw.pop('tone', 4800)}, pan=side, hum=0.008, rev=kw.pop('rev', 0.08), **kw)


def crackle(s, g=1.0):
    r = rng(4); x = lp(pink(s.n, 3), 5000) * 0.02; c = np.zeros(s.n, F32); idx = r.integers(0, s.n - 100, int(s.len * 9)); c[idx] = r.uniform(-1, 1, len(idx))
    return stereo(x + hp(c, 1500) * 0.5) * g


def strum(p, bar, P, pat='x.xX.xx.', v=0.7, lo=52, step=0.5):
    for b, L, c in P:
        r = c.low(lo - 12) if c.low(lo - 12) >= 40 else c.low(lo - 12) + 12
        ps = [r, r + 7] + [q for q in c.voice(62, 4) if q > r + 7]
        for o, d, a in p._rhythm(pat, L, step, b):
            down = int(round((b + o) / step)) % 2 == 0
            for i, q in enumerate(ps if down else ps[::-1][:4]): p.n(bar * p.song.sig + b + o + i * 0.012 * p.song.bpm / 60, d * 0.95, q, v * a * (1 if down else 0.8))


# ------------------------------------------------------------------ title
@cue
def title():
    s = Song('title', 124, 24, 'Dm', verb=(1.6, 6500))
    A = prog('Dm Dm Bb C'); B = prog('Gm Bb F A'); C = prog('Dm Bb Gm A')
    form = [(0, A), (4, A), (8, B), (12, C), (16, A), (20, C)]
    d = s.part('drums', ('kit', 16), 0, comp=4, rev=0.1, drive=1.5)
    k = s.part('kick', kit909(dec=0.25), -5, kick=True, rev=0, hum=0)
    for bar in range(24):
        d.beat(bar, 1, {'k': 'x.....x.x.x.....', 's': '....X.......X..g', 'h': 'x.x.x.x.x.x.x.x.' if bar < 8 else 'xoxoxoxoxoxoxoxo'})
        k.beat(bar, 1, {'k': 'x...x...x...x...'}, 0.8)
        if bar % 4 == 3: d.fill(bar, 'ssssTTtt')
        if bar % 8 == 0: d.hit(bar * 4, 'x')
    b = s.part('bass', 34, -1, comp=4, drive=2, rev=0, duck=0.3)
    for bar, P in form: b.bass(bar, P, 'x.xxx.x8x.xxx.5.' if bar >= 8 else 'x.x.x.x8', step=0.25 if bar >= 8 else 0.5, lo=33)
    for side, nm in ((-0.7, 'gl'), (0.7, 'gr')):
        g = gtr(s, nm, side, 12, -7)
        for bar, P in form:
            if bar >= 8: g.chords(bar, P, 'X.xox.xo', voicing=lambda c: c.power(40), leg=0.8)
    st = s.part('stab', stab(cut=700, env=3500), -8, duck=0.5, dly=0.2, rev=0.25)
    for bar, P in form: st.chords(bar, P, 'x..x..x...x..x..', step=0.25, centre=64)
    ld = s.part('lead', 27, -3, amp={'drive': 7, 'tone': 4200}, rev=0.25, dly=0.25, eq=[(2500, -2)])
    ld.mel(0, MOTIF, tr=-12).mel(2, MOTIF2, tr=-12).mel(4, MOTIF, tr=-12).mel(6, 'Bb4 - A4 G4 F4 - E4 - C#4 - E4 - A4 - - -', tr=0)
    ld.mel(8, 'G4:3 Bb4 D5:4 C5:2 Bb4:2 A4:4 | A4:3 C5 F5:4 E5:6 .:2').mel(12, MOTIF).mel(14, 'G5 - F5 E5 D5 - Bb4 - A4 - C#5 - E5 - - -')
    ld.mel(16, MOTIF, tr=-12).mel(18, MOTIF2, tr=-12).mel(20, MOTIF, tr=-12).mel(22, 'D5 C5 Bb4 G4 A4 - - - .:8')
    o = s.part('organ', organ(), -11, cho=0.6, duck=0.4)
    for bar, P in form[2:]: o.chords(bar, P, centre=60)
    return s


# ------------------------------------------------------------------ chase
@cue
def chase():
    s = Song('chase', 156, 28, 'Em', verb=(1.1, 6000), level=-15)
    A = prog('E5 E5 G5 A5'); B = prog('C5 D5 E5 E5'); C = prog('A5 A5 C5 B5')
    form = [(0, A), (4, A), (8, B), (12, A), (16, C), (20, A), (24, B)]
    d = s.part('drums', ('kit', 16), 0, comp=5, drive=2.2, rev=0.12)
    for bar in range(28):
        br = 16 <= bar < 20
        d.beat(bar, 1, {'k': 'X..x..x.X..x..x.' if not br else 'X.x.X.x.X.x.X.x.', 's': '....X.......X...' if not br else '....X.......X.xX',
                        'l': 'x.x...x.x.x...x.' if bar < 8 or br else '................', 'h': 'x.x.x.x.x.x.x.x.' if bar < 8 else '', 'r': 'x.x.x.x.x.x.x.x.' if bar >= 8 and not br else ''})
        if bar % 4 == 3: d.fill(bar, 'ssTTttll' if bar % 8 == 7 else '....ssss')
        if bar % 4 == 0: d.hit(bar * 4, 'x')
    b = s.part('bass', 34, -1, comp=4, drive=3, rev=0)
    riff = {'E5': 'E2 E2 E2 G2 E2 E2 A2 G2', 'G5': 'G2 G2 G2 B2 G2 G2 D3 B2', 'A5': 'A2 A2 A2 C3 A2 A2 E2 G2', 'C5': 'C2 C2 C2 E2 C2 C2 G2 E2', 'D5': 'D2 D2 D2 F#2 D2 D2 A2 F#2', 'B5': 'B1 B1 B1 D#2 B1 B1 F#2 D#2'}
    for bar, P in form:
        for i, (_, _, c) in enumerate(P): b.mel(bar + i, riff[c.name], 0.9, leg=0.8)
    for side, nm in ((-0.75, 'gl'), (0.75, 'gr')):
        g = gtr(s, nm, side, 16, -5)
        for bar, P in form: g.chords(bar, P, 'X.xoX.xo' if bar < 16 or bar >= 20 else 'X--.....X--.x.x.', step=0.5 if bar < 16 or bar >= 20 else 0.25, voicing=lambda c: c.power(40), leg=0.85)
    pn = s.part('piano', 1, -8, hp=200, comp=3)
    for bar, P in form[2:]: pn.chords(bar, [(x, L, Ch(c.name[:-1] + ('m' if c.name == 'E5' else ''))) for x, L, c in P], 'xxxxxxxx', centre=67, n=3, leg=0.6)
    # extra drive
    ld = s.part('lead', 27, -6, amp={'drive': 12, 'tone': 4500}, layer=1, rev=0.2, dly=0.15, pan=0.2)
    for bar in (4, 12, 20): ld.mel(bar, 'E5 G5 F#5 B5 - - A5 - G5 - F#5 D5 E5 - - - | G5 - B5 - D6 - B5 - C#6 - A5 - E5 - - -', tr=-12)
    for bar in (8, 24): ld.mel(bar, 'E5:2 G5:2 C6:4 | A5:2 F#5:2 D5:4 | E5 G5 B5 E6 - - D6 B5 | G5:8', tr=-12)
    ld.mel(16, 'A5 - - - A5 - G5 - E5 - - - - - - - | G5 - - - G5 - E5 - F#5 - - - D#5 - - -', tr=-12)
    t = s.part('tambo', ('kit', 0), -12, layer=1, pan=0.4); t.beat(0, 28, {'j': 'x.x.X.x.x.x.X.x.', 'c': '....x.......x...'})
    return s


# ------------------------------------------------------------------ swagger
@cue
def swagger():
    s = Song('swagger', 104, 16, 'Em', swing=0.12, verb=(1.2, 6000))
    A = prog('Em9 Em9 A9 Em9'); B = prog('Cmaj7 B7#9 Em9 | A13 B7#9')
    form = [(0, A), (4, A), (8, B), (12, A)]
    d = s.part('drums', ('kit', 8), -1, comp=4, rev=0.08)
    for bar in range(16):
        d.beat(bar, 1, {'k': 'X..x..x...X..x..' if bar % 2 == 0 else 'X.....x..xX.....', 's': '....X..g.g..X..g', 'h': 'xoxoxoxoxoxoxo..', 'o': '..............x.'})
        if bar % 4 == 3: d.fill(bar, 's.ssTt')
    b = s.part('bass', 36, 0, comp=4, rev=0)
    for bar, P in form: b.bass(bar, P, 'X..8..x.7.8..x5.' if bar != 8 else 'X..x..8.x.5.7.8c', lo=33, step=0.25, leg=0.7)
    g = s.part('gtr', (8, 28), -7, pan=-0.5, hp=250, comp=3)
    for bar, P in form: g.chords(bar, P, '..x..x.x..x.x..x', step=0.25, centre=68, n=3, gate=0.15)
    c = s.part('clav', 7, -9, pan=0.5, hp=200)
    for bar, P in form: c.arp(bar, P, (0, None, 2, 1, None, 3, None, 2, 0, None, None, 4, 3, None, 1, None), centre=60, leg=0.5)
    h = s.part('horns', 61, -4, rev=0.18, comp=2.5)
    lick = 'E4:0.5 G4:0.5 A4 B4 . . D5:0.5 B4:0.5 . . | .:5 G4:0.5 A4:0.5 B4:2'
    for bar in (0, 4, 12):
        h.mel(bar, lick, leg=0.8).mel(bar + 2, 'C#5 - B4 A4 . G4 E4 . | .:4 . E4:0.5 G4:0.5 B4 D5', leg=0.8)
    h.mel(8, 'E5:3 D5 B4:4 | A4:3 B4 D#5:4 | E5 - D5 B4 - G4 A4 B4 | C#5:4 D#5:2 F#5:2', leg=0.85)
    sx = s.part('bari', 67, -8, rev=0.1)
    for bar, P in form: sx.bass(bar, P, 'x.....x.......x.', lo=40, step=0.25, leg=1.5)
    t = s.part('tpt', 56, -8, layer=1, rev=0.2, pan=-0.2)
    for bar, P in form: t.chords(bar, P, '......X.....X.x.', step=0.25, centre=74, n=3, gate=0.3)
    pc_ = s.part('conga', ('kit', 0), -9, layer=1, pan=0.3); pc_.beat(0, 16, {'g': '..x..x....x..x.x', 'G': '.......x.......x', 'j': 'x.o.x.o.'}, 0.8)
    return s


# ------------------------------------------------------------------ drift
@cue
def drift():
    s = Song('drift', 70, 12, 'F', verb=(4.5, 4500), level=-18)
    P = prog('Fmaj9 Am7 Dm9 Bbmaj7 Fmaj9 Cadd9 Gm9 Bbmaj9 Fmaj9 Am7 Ebmaj7 Csus4')
    s.part('pad', pad(cut=900, a=1.5, r=2.5, spread=0.2), -3, rev=0.5, cho=0.5, wow=2.0).chords(0, P, centre=60, n=4)
    s.part('glass', glass(a=1.5, r=3), -10, rev=0.6).chords(0, P, centre=76, n=2)
    s.part('sub', subbass(cut=200, env=100, a=0.3, r=0.8, wave='tri'), -6, rev=0).bass(0, P, 'x-------', lo=29, v=0.7)
    k = s.part('keys', keys(bright=0.7, dec=3, trem=3.5), -3, rev=0.5, dly=0.35, wow=1.5)
    k.arp(0, P, (0, None, 2, 1, None, 3, None, 4), 0.55, centre=62, step=0.5, leg=3)
    g = s.part('slide', (8, 26), -6, rev=0.6, dly=0.3, lp=3500, cho=0.5)
    g.mel(1, 'E5:6 D5:2 | C5:8 | .:4 A4:2 C5:2 | D5:8').mel(6, 'F5:4 E5:2 D5:2 | C5:8 | .:8 | A5:6 G5:2 | G5:4 F5:4 | F5:8', 0.6)
    s.part('air', None, -20, rev=0.3).add(0, crackle(s))
    d = s.part('pulse', kit808(), -13, lp=2500, rev=0.3); d.beat(4, 8, {'k': 'x.........x.....', 'm': '........x.......', 'p': '..o...o...o...o.'}, 0.7)
    return s


# ------------------------------------------------------------------ comic
@cue
def comic():
    s = Song('comic', 116, 16, 'F', swing=0.25, swing8=True, verb=(1.2, 6000))
    A = prog('F | D7 | Gm7 C7 | F C7'); B = prog('Bb | Bdim7 | F/C D7 | G7 C7')
    form = [(0, A), (4, A), (8, B), (12, A)]
    pz = s.part('pizz', 45, -3, rev=0.2, pan=-0.3)
    for bar, P in form: pz.chords(bar, P, '.x.x.x.x', centre=62, n=3, gate=0.3)
    tu = s.part('tuba', 58, -3, rev=0.1)
    for bar, P in form: tu.bass(bar, P, 'x...f...', lo=34, leg=1.6)
    d = s.part('drums', ('kit', 40), -6, rev=0.1); d.beat(0, 16, {'k': 'x...x...', 's': '..x...x.', 'f': '..x...x.'}, step=0.5)
    bn = s.part('bassoon', 70, -3, rev=0.18, pan=0.25)
    th = 'F3 . A3 C4 . A3 C4 . | D4 C4 A3 F#3 . . A3 . | G3 . Bb3 D4 C4 . E3 G3 | F3 . . C3 F3 . . .'
    bn.mel(0, th, leg=0.6).mel(12, th, leg=0.6)
    cl = s.part('clar', 71, -4, rev=0.2, pan=0.2)
    cl.mel(4, 'A5 . F5 . C5 D5 F5 . | F#5 - . D5 C5 . A4 . | Bb4 D5 . G5 E5 . C5 Bb4 | A4 . F4 . .:4', leg=0.7)
    cl.mel(8, 'D5:2 F5 D5 Bb4:2 . . | D5:2 F5 G#5 B5:2 . . | A5 G5 F5 C5 D5 . F#5 . | G5 F5 D5 B4 C5 . E5 G5', leg=0.75)
    bn.mel(8, 'Bb2:2 . . F3:2 . . | B2:2 . . F3:2 . . | C3:2 . . D3:2 . . | G2:2 . . C3:2 . .', leg=0.7)
    xy = s.part('xylo', 13, -9, layer=1, pan=-0.4, rev=0.2); xy.mel(0, th, tr=24).mel(12, th, tr=24).mel(4, th, tr=24)
    for bar, P in form[2:3]: xy.arp(bar, P, (0, 2, 4, 2), centre=76, step=0.5)
    mt = s.part('mute', 59, -8, layer=1, pan=0.4)
    for bar, P in form: mt.chords(bar, P, '...x...x', centre=67, n=2, gate=0.25)
    return s


# ------------------------------------------------------------------ tense
@cue
def tense():
    s = Song('tense', 100, 16, 'Cm', verb=(2.2, 5000), level=-17)
    P = prog('Cm Cm Ab G Cm Cm Db G Ab Ab Fm G Cm Bbm Ab G')
    s.part('pulse', subbass(cut=260, env=700, dec=0.1), -2, rev=0.05, hum=0).bass(0, P, 'xoxoxoxo', lo=31, leg=0.6)
    s.part('low', 44, -4, rev=0.3, lp=4000).chords(0, P, centre=50, n=3, v=0.6)
    tk = s.part('tick', {'m': rim(), 'h': hat(0.02, 9000), 'k': kick(45, 120, 0.35, 0.2)}, -6, rev=0.2, hum=0)
    tk.beat(0, 16, {'m': 'x..x..x...x..x..', 'h': 'gogogogogogogogo', 'k': 'x.......x.x.....'}, 0.8)
    pl = s.part('pluck', pluck(cut=400, env=2500, dec=0.12), -9, dly=0.4, rev=0.3, pan=0.3)
    pl.arp(4, sub(P, 4), (0, 2, None, 1, 3, None, 2, None), centre=67, n=4, step=0.25)
    hi = s.part('harm', glass(a=1, r=1.5), -12, rev=0.5); hi.mel(0, 'G5:16 | Ab5:8 G5:8', 0.6, rep=2)
    ce = s.part('cello', 42, -6, rev=0.3); ce.mel(8, 'C4:6 Eb4:2 | C4:8 | Ab3:6 C4:2 | B3:8 | G3:8 | F3:4 Db4:4 | C4:8 | B3:4 D4:4', 0.7)
    d = s.part('toms', ('kit', 16), -5, layer=1, comp=3, rev=0.2); d.beat(0, 16, {'l': 'x..x..x.x..x..x.', 't': '......x.......xx', 's': '............X...'})
    st = s.part('ost', 48, -8, layer=1, rev=0.25); st.arp(0, P, (0, 0, 1, 0, 2, 0, 1, 0), centre=60, n=3, step=0.25, leg=0.6)
    return s


# ------------------------------------------------------------------ club
@cue
def club():
    s = Song('club', 120, 24, 'Am', verb=(1.6, 7000), level=-15.5)
    A = prog('Am7 D9 Am7 D9'); B = prog('Fmaj7 G6 Em7 Am7'); C = prog('Dm9 G13 Cmaj7 E7#9')
    form = [(0, A), (4, A), (8, B), (12, A), (16, C), (20, B)]
    d = s.part('drums', kit909(), -1, kick=True, hum=0, rev=0.06, lv={'h': 0.5, 'o': 0.45, 'c': 0.8, 'x': 0.4})
    d.beat(0, 24, {'k': 'x...x...x...x...', 'c': '....x.......x...', 's': '....o.......o...', 'o': '..x...x...x...x.', 'h': 'og.gog.gog.gog.g'})
    for bar in range(0, 24, 8): d.hit(bar * 4, 'x')
    for bar in range(3, 24, 4): d.fill(bar, 's.ssTTtt' if bar % 8 == 7 else 'ssTs')
    b = s.part('bass', 33, -1, comp=4, rev=0, duck=0.25)
    for bar, P in form: b.bass(bar, P, 'x8x8x8x8' if bar % 8 == 0 else 'x.8x.8x85.8x.878', step=0.5 if bar % 8 == 0 else 0.25, lo=33, leg=0.7)
    g = s.part('gtr', 27, -9, pan=-0.55, hp=300, cho=0.4, comp=3)
    for bar, P in form: g.chords(bar, P, 'x.xo.xx.x.xo.xxx', step=0.25, centre=69, n=3, gate=0.14)
    st = s.part('strings', 48, -6, rev=0.3, cho=0.3, duck=0.3)
    for bar, P in form: st.chords(bar, P, 'X-.x..x-..x.x-..' if P is A else None, step=0.25, centre=69, n=4)
    st.mel(7, '.:12 A4:0.5 B4:0.5 C5:0.5 D5:0.5 E5:0.5 F5:0.5 G5:0.5 A5:0.5', step=0.25)
    k = s.part('keys', keys(bright=1.3), -7, pan=0.4, cho=0.4, duck=0.3)
    for bar, P in form: k.chords(bar, P, 'x..x..x...x..x..', step=0.25, centre=62)
    br = s.part('brass', stab(cut=1200, env=4000, dec=0.3), -6, rev=0.25, dly=0.2)
    hook = 'E5 . E5 G5 . E5 . C5 D5 - . . . . . . | . . F#5 . E5 D5 . A4 - - . . . . . .'
    for bar in (4, 12): br.mel(bar, hook, step=0.25, rep=2, every=2)
    for bar in (8, 20): br.mel(bar, 'A5:3 G5 E5:2 C5:2 | D5:3 E5 G5:4 | G5:3 E5 B4:2 D5:2 | C5:6 .:2')
    br.mel(16, 'F5 - E5 F5 . A5 . . G5 - F5 E5 . D5 . . | E5 - D5 E5 . G5 . . G#5 - - - B5 - . .')
    ar = s.part('arp', pluck(wave='sq', env=5000), -10, layer=1, dly=0.3, duck=0.4)
    for bar, P in form: ar.arp(bar, P, (0, 1, 2, 3, 4, 3, 2, 1), centre=72)
    pc_ = s.part('perc', ('kit', 0), -10, layer=1); pc_.beat(0, 24, {'j': 'xoxoxoxoxoxoxoxo', 'g': '..x..x.x..x..x..', 'c': '....x.......x..x'})
    return s


# ------------------------------------------------------------------ sneaky
@cue
def sneaky():
    s = Song('sneaky', 96, 16, 'Dm', swing=0.2, swing8=True, verb=(1.4, 5000), level=-17)
    A = prog('Dm Dm Gm A7'); B = prog('Bb A7 Dm Dm'); C = prog('Gm Dm E7 A7')
    form = [(0, A), (4, B), (8, A), (12, C)]
    b = s.part('upright', 32, -1, rev=0.08, comp=2)
    walk = 'D2 . F2 . A2 . Ab2 A2 | D2 . F2 . E2 . C#2 . | G2 . Bb2 . D3 . Bb2 . | A2 . C#3 . E2 . G2 .'
    b.mel(0, walk, leg=0.5).mel(8, walk, leg=0.5)
    for bar, P in (form[1], form[3]): b.bass(bar, P, 'x.3.5.c.', lo=36, leg=0.5)
    d = s.part('brush', ('kit', 40), -7, rev=0.1); d.beat(0, 16, {'s': '..x...x.', 'f': '..x...x.', 'k': 'o...o...', 'r': 'x.x.x.x.'}, 0.7, step=0.5)
    sn = s.part('snap', {'c': hp(clap(0.05), 1500)}, -14, rev=0.3, pan=0.3); sn.beat(0, 16, {'c': '..x...x.'}, step=0.5)
    pz = s.part('pizz', 45, -5, rev=0.25, pan=-0.35)
    for bar, P in form: pz.chords(bar, P, '...x..x.', centre=60, n=3, gate=0.25)
    cl = s.part('clar', 71, -5, rev=0.25, pan=0.2)
    th = '. . D4 F4 . E4 . C#4 | D4 . . . . . A3 . | . . G4 Bb4 . A4 . F#4 | G4 . E4 . C#4 . . .'
    cl.mel(0, th, 0.7, leg=0.6).mel(8, th, 0.7, tr=12, leg=0.6)
    cl.mel(4, 'F4 - . D4 . . F4 . | E4 - . C#4 . . E4 . | D4 E4 F4 G#4 A4 . . . | .:8', 0.7, leg=0.7).mel(12, 'Bb4 . A4 G4 . . D4 . | F4 . E4 D4 . . A3 . | G#3 B3 D4 E4 G#4 . E4 . | A4 . G4 . E4 . C#4 .', 0.7, leg=0.6)
    vb = s.part('vibes', 11, -10, rev=0.35, pan=0.4)
    for bar, P in form[1::2]: vb.chords(bar, P, 'x.....x.', centre=70, n=3)
    ma = s.part('marimba', 12, -8, layer=1, pan=-0.2)
    for bar, P in form: ma.arp(bar, P, (0, 2, 1, 3, 2, 4, 3, 1), centre=64, step=0.25, leg=0.5)
    tm = s.part('timp', ('kit', 0), -9, layer=1); tm.beat(0, 16, {'l': 'x..x....x..x....', 'W': '....x.......x.x.', 'q': 'x.x.x.x.x.x.x.x.'}, 0.7)
    return s


# ------------------------------------------------------------------ wistful (the overdose)
@cue
def wistful():
    s = Song('wistful', 66, 12, 'F', verb=(3.2, 5000), level=-18)
    P = prog('F C/E Dm7 Bbmaj7 F/A Gm7 Csus4 C Dm Bb F/C C')
    lh = s.part('left', 0, -5, rev=0.35, hum=0.015, lp=5000)
    for b, L, c in P:
        r = c.low(38); v = c.voice(57, 3)
        for i, (o, p) in enumerate(((0, r), (1, r + 7 if c.bass == c.root else r + 12), (1.5, v[0]), (2, v[1]), (3, v[2]), (3.5, v[1]))): lh.n(b + o, 4 - o + 0.3, p, 0.42 + (0.1 if i == 0 else 0))
    rh = s.part('right', 0, 0, rev=0.35, hum=0.018, lp=8000)
    rh.mel(0, 'F4:2 A4 G4 C5:4 | Bb4:3 A4 G4:4 | F4:2 A4 G4 D5:4 | C5:6 .:2 | A4:2 C5 Bb4 F5:4 | E5:3 D5 Bb4:4 | C5:8 | .:4 G4:2 E4:2 | '
              'F4:2 A4 G4 D5:3 E5 | F5:4 D5:4 | C5:3 A4 F4:2 G4:2 | G4:8', 0.6, leg=1.3)
    s.part('strings', 49, -9, rev=0.5, auto=swell(s, [(0, 0.2), (4, 0.6), (9, 1.0), (12, 0.3)])).chords(0, P, centre=60, n=4, v=0.55)
    s.part('cello', 42, -10, rev=0.4).mel(4, 'A2:8 | Bb2:8 | C3:8 | C3:8 | D3:8 | D3:4 F3:4 | C3:8 | C3:4 Bb2:4', 0.5)
    s.part('celesta', 8, -15, rev=0.6, dly=0.3).arp(8, sub(P, 8), (0, None, 2, None, 4, None, None, None), 0.5, centre=84, step=0.5)
    return s


# ------------------------------------------------------------------ spree
@cue
def spree():
    s = Song('spree', 112, 16, 'G', swing=0.1, verb=(1.3, 6500))
    A = prog('G Em C D'); B = prog('Em C G D'); C = prog('C D Bm Em'); E = prog('Am C D D7')
    form = [(0, A), (4, B), (8, C), (12, E)]
    d = s.part('drums', ('kit', 1), -1, comp=4, rev=0.08)
    d.beat(0, 16, {'k': 'X.....x.X.x.....', 's': '....X..g....X...', 'h': 'x.xox.xox.xox.xo', 'j': '....x.......x...'})
    for bar in range(3, 16, 4): d.fill(bar, 'ssss')
    for bar in (0, 8): d.hit(bar * 4, 'x')
    b = s.part('bass', 33, -1, comp=3, rev=0)
    for bar, P in form: b.bass(bar, P, 'x..x..5.8.5.5.8c', lo=31, step=0.25, leg=0.8)
    g = s.part('gtr', 27, -7, pan=-0.5, cho=0.3, hp=200)
    for bar, P in form: g.chords(bar, P, '.x.x.x.x', centre=66, n=3, gate=0.2, strum=0.006)
    o = s.part('organ', organ(perc=1.0), -9, pan=0.45, cho=0.7)
    for bar, P in form: o.chords(bar, P, 'x-.x-.x-..x.x-..', step=0.25, centre=64, n=3)
    w = s.part('whistle', (11, 78), -6, rev=0.25, dly=0.1)
    w.mel(0, 'D5 G5 . G5 A5 G5 E5 . | . E5 G5 . B5 - A5 G5 | E5 . G5 . C6 - B5 A5 | A5 - - . F#5 . D5 .')
    w.mel(4, 'B5 - A5 G5 . E5 . G5 | . . E5 G5 A5 . G5 . | B5 . D6 . B5 A5 G5 . | F#5 - - - .:4')
    w.mel(8, 'E5:3 G5 C6:2 B5:2 | A5:3 F#5 D5:4 | D5:3 F#5 B5:2 A5:2 | G5:6 .:2').mel(12, 'C6 . A5 . E5 . A5 . | G5 . E5 . C5 . E5 . | D5 E5 F#5 G5 A5 . D6 . | .:8')
    br = s.part('brass', 61, -7, layer=1, rev=0.2)
    for bar, P in form: br.chords(bar, P, 'X.....x.X.......', step=0.25, centre=67, n=3, gate=0.35)
    gl = s.part('glock', 9, -12, layer=1, pan=0.3)
    for bar, P in form: gl.arp(bar, P, (0, 1, 2, 4, 3, 2, 1, 2), centre=84, step=0.5)
    return s


# ------------------------------------------------------------------ grief
@cue
def grief():
    s = Song('grief', 60, 10, 'Am', verb=(4.0, 4000), level=-20)
    P = prog('Am Am/G Fmaj7 Fmaj7 Dm9 Am/C E E Am Am')
    s.part('strings', 49, -4, rev=0.5, lp=2500).chords(0, P, centre=57, n=3, v=0.45)
    s.part('drone', drone(cut=220, a=3, r=3), -10, rev=0.3).n(0, 38, 'A1', 0.7, 0)
    p = s.part('piano', 0, -3, rev=0.55, hum=0.03, lp=3500)
    p.mel(0, '.:4 E5:4 | C5:6 B4:2 | A4:8 | .:8 | F5:4 E5:2 D5:2 | C5:8 | B4:6 G#4:2 | .:8 | A4:8 | .:8', 0.45, leg=1.6)
    for b, L, c in P[::2]: p.n(b, 7, c.low(36), 0.4)
    s.part('voice', 53, -13, rev=0.7).mel(4, 'A4:8 | E4:8 | E4:8 | D4:8', 0.5)
    return s


# ------------------------------------------------------------------ dread
@cue
def dread():
    s = Song('dread', 72, 12, 'C#m', verb=(4.0, 3500), level=-18)
    s.part('drone', drone(cut=260, a=3, r=3), -2, rev=0.3).n(0, 46, ['C#2', 'G#2'], 0.8, 0)
    s.part('sub', subbass(cut=120, env=50, wave='sin', a=1, r=2), -6, rev=0).n(0, 46, 'C#1', 0.8, 0)
    hb = s.part('heart', {'k': lp(kick(42, 90, 0.3, 0.0), 200)}, -6, rev=0.1, hum=0); hb.beat(0, 12, {'k': 'X.o.............'}, 0.9)
    cl = s.part('cluster', 44, -5, rev=0.5, auto=swell(s, [(0, 0.3), (6, 1), (8, 0.5), (11, 1), (12, 0.3)]))
    cl.n(0, 16, ['C#4', 'D4', 'G#4'], 0.5).n(16, 16, ['E4', 'F4', 'B4'], 0.55).n(32, 16, ['G4', 'G#4', 'D5'], 0.6)
    bm = s.part('bowed', bell(dec=4, ratio=1.41, idx=3), -8, rev=0.7, lp=3000)
    for b, p in ((2, 'C#3'), (11, 'G3'), (19, 'D3'), (30, 'C3'), (38, 'G#3'), (43, 'D4')): bm.n(b, 2, p, 0.7)
    lo = s.part('lowbrass', 58, -9, rev=0.5, lp=900); lo.mel(4, 'C#2:12 D2:4 | C#2:16', 0.6, tr=12).mel(9, 'G2:8 G#2:16', 0.6)
    sc = s.part('scrape', None, -16, rev=0.6)
    for bar in (3, 7, 10): sc.add(bar, riser(60 / 72 * 4, 200, 2500, bar))
    return s


# ------------------------------------------------------------------ fever
@cue
def fever():
    s = Song('fever', 132, 24, 'F#m', verb=(2.0, 5000), level=-15.5)
    P = prog('F#m F#m G F#m F#m F#m D C#')
    form = [(0, P), (8, P), (16, P)]
    d = s.part('drums', kit909(f=48, dec=0.35, drive=4), 0, kick=True, hum=0, rev=0.1, drive=2, lv={'h': 0.5, 'o': 0.4, 'c': 0.8, 'x': 0.5})
    d.beat(0, 24, {'k': 'X..xX...X..xX.x.', 'c': '....X.......X...', 's': '....o..g.g..o.g.', 'h': 'xoxoxoxoxoxoxoxo'})
    for bar in range(7, 24, 8): d.fill(bar, 'ssssssssTTTT', step=0.25)
    for bar in (0, 8, 16): d.hit(bar * 4, 'x')
    b = s.part('acid', acid(cut=220, env=2200, res=0.85, drive=4), -3, duck=0.4, rev=0.05, hum=0, auto=sweep(s, [(0, 900), (8, 3000), (16, 6000), (23, 6000), (24, 900)]))
    for bar, Q in form: b.bass(bar, Q, 'Xx8x.x8Xxb8.x7x8', lo=30, step=0.25, leg=0.7)
    r = s.part('reese', reese(cut=500), -9, duck=0.6, rev=0)
    for bar, Q in form: r.bass(bar, Q, 'x-------', lo=30)
    st = s.part('stab', stab(cut=500, env=3000, dec=0.2, spread=0.35), -8, dly=0.35, rev=0.35, drive=3)
    for bar, Q in form: st.chords(bar, Q, 'x..x..x...x..x..', step=0.25, voicing=lambda c: [c.low(60), c.low(60) + 1, c.low(60) + 6, c.low(60) + 12] if c.name == 'G' else c.voice(63, 4))
    tr = s.part('trem', 44, -8, rev=0.4)
    for bar, Q in form[1:]: tr.chords(bar, Q, centre=76, n=3, v=0.8)
    ch = s.part('choir', 52, -10, rev=0.5); ch.mel(8, 'C#5:16 | D5:8 C#5:8', 0.7).mel(20, 'A4:16 | A4:8 G#4:8', 0.7)
    fx = s.part('fx', None, -10, rev=0.3)
    for bar in (6, 14, 22): fx.add(bar, riser(60 / 132 * 8, 300, 8000, bar))
    for bar in (0, 8, 16): fx.add(bar, band.boom())
    ind = s.part('clang', {'a': bell(dec=0.3, ratio=2.76, idx=5).one(310, 0.1), 'b': bell(dec=0.2, ratio=3.91, idx=4).one(467, 0.1)}, -11, layer=1, rev=0.3, dly=0.3)
    ind.beat(0, 24, {'a': '..x..x....x..x..', 'b': '.......x.x.....x'})
    ld = s.part('scream', lead(cut=1500, env=3000, vib=0.5, glide=0.08, res=0.5), -10, layer=1, dly=0.4, rev=0.4, drive=3)
    for bar in (0, 8, 16): ld.mel(bar, 'F#5:3 G5 F#5:8 | .:8 | A5:3 G5 F5:8', 0.8, step=1)
    return s


# ------------------------------------------------------------------ gameshow
@cue
def gameshow():
    s = Song('gameshow', 132, 24, 'Bb', swing=0.18, swing8=True, verb=(1.5, 7000))
    A = prog('Bb6 G7 Cm7 F7'); A2 = prog('Bb6 G7 | Cm7 F7 | Bb6 F7'); B = prog('Ebmaj7 Edim7 Bb/F G7'); B2 = prog('C7 C7 F7 F7')
    form = [(0, A), (4, A2), (8, B), (12, B2), (16, A), (20, A2)]
    d = s.part('drums', ('kit', 0), -2, comp=3, rev=0.1)
    d.beat(0, 24, {'k': 'x...x...', 's': '..x..x.x', 'r': 'x.xxx.xx', 'f': '..x...x.'}, 0.85, step=0.5)
    for bar in range(0, 24, 4): d.hit(bar * 4, 'x')
    for bar in range(3, 24, 4): d.fill(bar, 'sTsT', step=0.5)
    b = s.part('bass', 33, -2, comp=3, rev=0)
    for bar, P in form: b.bass(bar, P, 'x.3.5.6.', lo=34, leg=0.8)
    pn = s.part('piano', 1, -7, pan=-0.4, rev=0.15)
    for bar, P in form: pn.chords(bar, P, 'x..x..x.', centre=64, n=4, gate=0.4)
    br = s.part('brass', 61, -1, rev=0.2, comp=2)
    th = 'F4 Bb4 . D5 . F5 - D5 | G5 - F5 D5 B4 - . . | C5 Eb5 . G5 . Bb5 - G5 | A5 - - . F5 . Eb5 C5'
    th2 = 'F4 Bb4 . D5 . F5 - D5 | G5 - B5 - A5 G5 F5 D5 | Eb5 - C5 - A4 - C5 Eb5 | D5 - . Bb4 - - . .'
    for bar in (0, 16): br.mel(bar, th, 0.9, leg=0.85).mel(bar + 4, th2, 0.9, leg=0.85)
    br.mel(8, 'G5:6 F5:2 | E5:4 G5:4 | F5:6 D5:2 | B4:4 D5:4 | E5 . E5 . G5 . Bb5 . | A5 . G5 . E5 . C5 . | F5:8 | .:2 F5 Gb5 G5 Ab5 A5 .', 0.85)
    sx = s.part('saxes', 66, -6, pan=0.35, rev=0.2)
    for bar in (0, 16): sx.mel(bar, th, 0.8, tr=-12, leg=0.85).mel(bar + 4, th2, 0.8, tr=-12, leg=0.85)
    for bar, P in form[2:4]: sx.chords(bar, P, '..x...x.', centre=58, n=3, gate=0.4)
    tb = s.part('bones', 57, -8, pan=-0.3)
    for bar, P in form: tb.chords(bar, P, 'x.....x.', centre=53, n=3, gate=0.5)
    gl = s.part('glock', 9, -12, rev=0.3, pan=0.4)
    for bar in (0, 16): gl.mel(bar, th, tr=12).mel(bar + 4, th2, tr=12)
    gl.mel(15, 'F5 G5 A5 Bb5 C6 D6 Eb6 F6', step=0.5)
    return s


# ------------------------------------------------------------------ numb
@cue
def numb():
    s = Song('numb', 76, 12, 'Em', verb=(3.0, 3500), level=-19)
    P = prog('Em9 Em9 Cmaj7 Cmaj7 Am9 Am9 Em9 Em9 Cmaj7 Cmaj7 Bsus4 B')
    s.part('pad', pad(cut=600, a=1.2, r=2), -5, rev=0.4, wow=2.5, lp=2000).chords(0, P, centre=57, n=4)
    k = s.part('keys', keys(bright=0.5, dec=2.5), -4, rev=0.4, wow=3, lp=2500, dly=0.2)
    k.arp(0, P, (0, 2, 1, 2, 3, 2, 1, 2), 0.5, centre=64, step=0.5, leg=1.5, acc=[1, .7, .8, .7])
    s.part('sub', subbass(cut=180, env=80, wave='tri', a=0.05, r=0.5), -6, rev=0).bass(0, P, 'x-----x-', lo=28, v=0.7)
    d = s.part('drums', ('kit', 8), -9, lp=1800, crush=(10, 3), rev=0.15, wow=1.5); d.beat(0, 12, {'k': 'x......x..x.....', 'm': '....x.......x...', 'h': 'o.o.o.o.o.o.o.o.'}, 0.7)
    g = s.part('gtr', 27, -9, rev=0.5, dly=0.4, lp=2200, wow=2); g.mel(2, 'B4:6 G4:2 | E4:8').mel(6, 'F#4:4 G4:4 | B4:8').mel(10, 'E5:8 | D#5:8', 0.6)
    s.part('hiss', None, -20, rev=0).add(0, crackle(s))
    return s


# ------------------------------------------------------------------ boom
@cue
def boom():
    s = Song('boom', 128, 24, 'A', verb=(1.4, 7000), level=-15.5)
    V = prog('A E/G# F#m D'); C = prog('D E C#m F#m'); C2 = prog('D E A A'); T = prog('Bm D E E')
    form = [(0, V), (4, V), (8, C), (12, C2), (16, V), (20, T)]
    d = s.part('drums', ('kit', 8), -1, comp=4, drive=1.5, rev=0.12)
    for bar in range(24):
        ch = 8 <= bar < 16
        d.beat(bar, 1, {'k': 'X.....x.X.x.....' if not ch else 'X...x.x.X...x.x.', 's': '....X.......X..o', ('r' if ch else 'h'): 'x.x.x.x.x.x.x.xo'})
        if bar % 4 == 3: d.fill(bar, 'ssssTTll' if bar in (7, 15, 23) else 's.sT')
        if bar % 4 == 0: d.hit(bar * 4, 'x', 0.8)
    b = s.part('bass', 34, -2, comp=4, rev=0)
    for bar, P in form: b.bass(bar, P, 'x.xx.x5c' if bar < 8 or bar >= 16 else 'xxxxxxxx', lo=33, leg=0.85)
    ac = s.part('acoustic', 25, -6, pan=-0.5, hp=150, comp=3)
    for bar, P in form: strum(ac, bar, P, 'X.xXx.xx')
    for side, nm in ((0.65, 'gr'), (-0.65, 'gl')):
        g = gtr(s, nm, side, 7, -8 if side > 0 else -10)
        for bar, P in form:
            if side > 0 or 8 <= bar < 16 or bar >= 20: g.chords(bar, P, 'X.xxx.xx', voicing=lambda c: c.power(40) if c.bass == c.root else [c.low(40), c.low(40) + 12, *c.voice(60, 2)], leg=0.9)
    j = s.part('jangle', (8, 25), -9, pan=0.4, hp=300, cho=0.3)
    for bar, P in form: j.arp(bar, P, (0, 2, 1, 3, 2, 4, 3, 2), centre=69, step=0.5, leg=1.5)
    ld = s.part('lead', 27, -4, amp={'drive': 6, 'tone': 4200}, rev=0.25, dly=0.2)
    ld.mel(4, 'C#5 . E5 . E5 F#5 E5 . | B4 - - . G#4 . B4 . | A4 . C#5 . E5 . C#5 B4 | A4 - - - .:4')
    ld.mel(8, 'F#5:3 E5 F#5:2 A5:2 | G#5:3 F#5 E5:4 | E5:3 C#5 E5:2 G#5:2 | F#5:6 .:2 | F#5:3 E5 F#5:2 A5:2 | B5:3 A5 G#5:2 E5:2 | A5:8 | .:4 E5 F#5 A5 .')
    ld.mel(16, 'C#6 . A5 . E5 . A5 . | B5 - G#5 - E5 - . . | A5 . F#5 . C#5 . F#5 . | F#5 - E5 - D5 - . .', tr=-12).mel(20, 'D5:4 F#5:4 | E5:4 D5:4 | E5:8 | G#5:4 B5:4', tr=-12)
    pn = s.part('piano', 1, -8, layer=1, hp=200, pan=0.2)
    for bar, P in form: pn.chords(bar, P, 'x.x.x.x.', centre=72, n=4, leg=0.7)
    tm = s.part('tambo', ('kit', 0), -11, layer=1, pan=-0.3); tm.beat(0, 24, {'j': 'xoxoxoxoxoxoxoxo', 'c': '....x.......x...'})
    return s


# ------------------------------------------------------------------ rave
@cue
def rave():
    s = Song('rave', 136, 24, 'Fm', verb=(2.2, 7000), level=-15)
    P = prog('Fm Fm Db Eb Fm Fm Ab Eb')
    form = [(0, P), (8, P), (16, P)]
    d = s.part('drums', kit909(f=54, dec=0.26, drive=3, click=0.7), 0, kick=True, hum=0, rev=0.05, lv={'h': 0.5, 'o': 0.5, 'c': 0.9, 'r': 0.35, 'x': 0.5})
    d.beat(0, 24, {'k': 'X...X...X...X...', 'c': '....X.......X...', 'o': '..x...x...x...x.', 'h': 'gx.xgx.xgx.xgx.x'})
    d.beat(8, 16, {'r': 'x.x.x.x.x.x.x.x.'}, 0.7)
    for bar in range(0, 24, 8): d.hit(bar * 4, 'x')
    for bar in (7, 15, 23): d.fill(bar, 'ssssssssssssssss', 0.8)
    b = s.part('bass', subbass(cut=300, env=1500, dec=0.1, drive=2.5), -2, duck=0.6, rev=0, hum=0)
    for bar, Q in form: b.bass(bar, Q, '..xx..x8..xx..x5', lo=29, step=0.25, leg=0.8)
    pn = s.part('piano', 1, -3, rev=0.2, hp=180, comp=3, duck=0.3)
    for bar, Q in form: pn.chords(bar, Q, 'X..x..x...x..x.x' if bar else 'X.....x...x.....', step=0.25, voicing=lambda c: c.voice(70, 4) + [c.low(58)], gate=0.3, v=0.95)
    hv = s.part('hoover', band.rave(), -6, rev=0.3, duck=0.5, dly=0.15)
    for bar, Q in form[1:]: hv.chords(bar, Q, 'X-----x-----x---', step=0.25, centre=60, n=3)
    ac = s.part('acid', acid(cut=400, env=3000, res=0.75), -9, dly=0.25, duck=0.4, hum=0, pan=0.0, auto=sweep(s, [(0, 800), (12, 5000), (24, 800)]))
    for bar, Q in form: ac.arp(bar, Q, (0, 0, 3, 0, 2, 0, 3, 1, 0, 4, 0, 2, 3, 0, 1, 2), centre=50, n=3, acc=[1, .5, .8, .5])
    hit = s.part('hits', 55, -9, rev=0.3)
    for bar in range(0, 24, 2): hit.n(bar * 4, 0.5, 'F4', 0.9); hit.n(bar * 4 + 3.5, 0.5, 'F4', 0.7)
    ld = s.part('lead', stab(cut=2000, env=6000, dec=0.4, s=0.6, spread=0.3), -6, layer=1, dly=0.3, rev=0.3, duck=0.4)
    for bar in (0, 8, 16): ld.mel(bar, 'C6 . Ab5 . C6 . Eb6 - C6 . Ab5 . F5 - . . | C6 . Ab5 . C6 . F6 - Eb6 . C6 . Ab5 - . . | Db6 . Ab5 . Db6 . F6 - Eb6 . Db6 . Ab5 - . . | Eb6 . Bb5 . Eb6 . G6 - F6 . Eb6 . Bb5 - . .', step=0.25, rep=2, every=4)
    bk = s.part('break', ('kit', 16), -7, layer=1, crush=(12, 2), hp=150, comp=4); bk.beat(0, 24, {'s': '....X..g.g..X..g', 'k': 'x.x.......x.....', 'h': 'x.x.x.x.x.x.x.x.'})
    return s


# ------------------------------------------------------------------ elegy
@cue
def elegy():
    s = Song('elegy', 58, 12, 'Cm', verb=(3.5, 4500), level=-18)
    P = prog('Cm Ab Fm G Cm/Eb Ab Db G Fm Cm/G Ab G')
    s.part('strings', 49, -4, rev=0.45).chords(0, P, centre=60, n=4, v=0.6)
    s.part('basses', 43, -8, rev=0.35).bass(0, P, 'x-------', lo=31, v=0.6, leg=1.0)
    vc = s.part('cello', 42, -2, rev=0.4, hum=0.02)
    vc.mel(0, 'G3:4 C4:3 D4 | Eb4:6 C4:2 | Ab3:4 C4:2 F4:2 | D4:8 | Eb4:4 G4:3 F4 | Eb4:6 C4:2 | F4:4 Ab4:3 F4 | D4:4 B3:4', 0.7, leg=1.05)
    vn = s.part('violins', 48, -3, rev=0.5, hum=0.02)
    vn.mel(8, 'Ab5:4 G5:2 F5:2 | Eb5:6 G4:2 | C5:3 Eb5 Ab5:4 | G5:8', 0.65, leg=1.05)
    vc.mel(8, 'F3:8 | Eb3:8 | C3:8 | B2:8', 0.6)
    s.part('horn', 60, -10, rev=0.5).mel(4, 'G3:8 | Ab3:8 | Ab3:8 | G3:8 | F3:8 | G3:8 | Eb3:8 | D3:8', 0.5)
    s.part('harp', 46, -12, rev=0.5).arp(4, sub(P, 4), (0, 1, 2, 3, 4, None, None, None), 0.5, centre=60, step=0.5, leg=3)
    s.part('timp', 47, -14, rev=0.4).n(28, 2, 'G2', 0.5).n(32, 3, 'F2', 0.6).n(44, 3, 'G2', 0.4)
    return s


# ------------------------------------------------------------------ heist
@cue
def heist():
    s = Song('heist', 100, 16, 'Gm', swing=0.08, verb=(1.6, 5500))
    A = prog('Gm7 Gm7 Cm7 D7#9'); B = prog('Ebmaj7 D7 Gm7 Gm7'); C = prog('Cm7 Gm7 Am7b5 D7')
    form = [(0, A), (4, A), (8, B), (12, C)]
    brk = s.part('break', ('kit', 16), 0, comp=6, drive=3, crush=(12, 1), rev=0.08, eq=[(100, 3), (4000, 2)])
    for bar in range(16):
        brk.beat(bar, 1, {'k': 'X..x......X..x..' if bar % 2 == 0 else 'X..x...x..X.x...', 's': '....X.g..g..X.g.' if bar % 2 == 0 else '....X..g.g...gXX', 'h': 'x.xox.xox.xox.x.', 'o': '..............o.'})
    s.part('subk', kit808(), -8, kick=True, rev=0, hum=0).beat(0, 16, {'k': 'x..x......x.....'}, 0.8)
    b = s.part('bass', 33, -1, comp=4, drive=1.8, rev=0)
    for bar, P in form: b.bass(bar, P, 'X-.x..8.x-.7.5.c', lo=31, step=0.25, leg=0.85)
    k = s.part('rhodes', keys(bright=1.1, trem=5), -6, rev=0.25, cho=0.3, wow=0.8)
    for bar, P in form: k.chords(bar, P, 'x-.....x-.x-....', step=0.25, centre=62)
    st = s.part('strings', 48, -8, rev=0.3, hp=200)
    for bar, P in form: st.arp(bar, P, (0, 0, 2, 0, 1, 0, 2, 1), centre=67, n=3, step=0.25, leg=0.5)
    fl = s.part('flute', 73, -6, rev=0.35, dly=0.25, pan=0.25)
    fl.mel(4, 'D5 - F5 . G5 - - . | . . Bb5 A5 G5 F5 D5 . | Eb5 - - D5 C5 - . . | . . F#5 . A5 . C6 .')
    fl.mel(8, 'G5:6 F5:2 | F#5:4 A5:4 | Bb5 - A5 G5 - D5 - . | .:8').mel(12, 'C6 - Bb5 G5 - Eb5 - . | D5 - - - .:4 | Eb5 - G5 - C6 - . . | A5 - F#5 - D5 - . .')
    vb = s.part('vibes', 11, -10, rev=0.3, pan=-0.35)
    for bar, P in form[:1] + form[3:]: vb.arp(bar, P, (0, None, 2, 3, None, 1, None, 2), centre=72, step=0.5)
    br = s.part('brass', 61, -6, layer=1, rev=0.25)
    for bar, P in form: br.chords(bar, P, 'X-..........X.X.', step=0.25, centre=65, n=4, gate=0.4)
    pc_ = s.part('perc', ('kit', 0), -9, layer=1); pc_.beat(0, 16, {'n': 'x.ox.xo.x.ox.xo.', 'N': '...x.......x..x.', 'l': 'x..x..x...x..x..'})
    return s


# ------------------------------------------------------------------ escape
@cue
def escape():
    s = Song('escape', 138, 32, 'D', verb=(2.6, 7500), level=-15)
    A = prog('Bm G D A Bm G D A'); B = prog('G A F#m Bm G A D D'); C = prog('D A Bm G D A G A')
    form = [(0, A), (8, B), (16, C), (24, C)]
    d = s.part('drums', kit909(f=52, dec=0.27, drive=2.4, click=0.6), 0, kick=True, hum=0, rev=0.05, lv={'h': 0.45, 'o': 0.45, 'c': 0.85, 'r': 0.3, 'x': 0.5})
    d.beat(0, 15, {'k': 'X...X...X...X...'}); d.beat(16, 16, {'k': 'X...X...X...X...'})
    d.beat(0, 32, {'c': '....X.......X...', 'o': '..x...x...x...x.', 'h': 'gxgxgxgxgxgxgxgx'})
    d.beat(16, 16, {'r': 'x.x.x.x.x.x.x.x.'}, 0.7)
    d.fill(15, 'ssssssssssssssss', 0.9); d.fill(31, 'ssssssss', 0.8); d.fill(7, 's.s.ssss', 0.7)
    for bar in (0, 8, 16, 24): d.hit(bar * 4, 'x')
    b = s.part('bass', subbass(cut=350, env=1800, dec=0.12, drive=2), -2, duck=0.7, rev=0, hum=0)
    for bar, P in form: b.bass(bar, P, '.xxx.xxx.xxx.xx8', lo=33, step=0.25, leg=0.8)
    ar = s.part('arp', pluck(cut=600, env=5000, dec=0.14), -6, dly=0.35, rev=0.25, duck=0.4, hum=0, auto=sweep(s, [(0, 1500), (8, 5000), (16, 12000), (30, 12000), (32, 1500)]))
    for bar, P in form: ar.arp(bar, P, (0, 2, 4, 1, 3, 5, 2, 4, 0, 2, 4, 6, 5, 3, 4, 2), centre=66, n=4)
    pd = s.part('pad', pad(cut=2500, a=0.3, r=1.0, spread=0.22, voices=7), -6, duck=0.7, rev=0.4)
    for bar, P in form: pd.chords(bar, P, centre=64, n=4)
    st = s.part('chords', stab(cut=1500, env=6000, dec=0.35, s=0.5, spread=0.25), -5, duck=0.6, rev=0.3, dly=0.15)
    for bar, P in form[2:]: st.chords(bar, P, 'X-.x-.x-..x-.x-.', step=0.25, centre=69, n=4)
    pn = s.part('piano', 1, -7, rev=0.3, hp=200, duck=0.3)
    for bar, P in form[:2]: pn.chords(bar, P, 'x..x..x...x..x..', step=0.25, centre=72, n=3, gate=0.4)
    ld = s.part('lead', lead(cut=3000, env=4000, det=0.14, vib=0.1, r=0.3), -3, rev=0.35, dly=0.35, cho=0.4, duck=0.25)
    for bar in (16, 24):
        ld.mel(bar, HOPE).mel(bar + 2, HOPE2).mel(bar + 4, 'D5 F#5 E5 A5 - - D6 - C#6 - B5 A5 C#6 - - -').mel(bar + 6, 'B5 - A5 G5 B5 - D6 - C#6 - - - E6 - - -')
    ld.mel(8, 'B4:8 | C#5:8 | A4:8 | B4:4 D5:4 | D5:8 | E5:8 | F#5:8 | A5:8', 0.6)
    fx = s.part('fx', None, -11, rev=0.3); fx.add(12, riser(60 / 138 * 16)); fx.add(16, band.boom(1.2)); fx.add(30, riser(60 / 138 * 8, 500, 6000, 3))
    hi = s.part('high', stab(cut=3000, env=6000, dec=0.3, s=0.6, spread=0.3), -8, layer=1, rev=0.4, dly=0.3, duck=0.4)
    for bar in (16, 24): hi.mel(bar, HOPE, tr=12).mel(bar + 2, HOPE2, tr=12)
    for bar, P in form[:2]: hi.arp(bar, P, (0, 4, 2, 5, 4, 2, 6, 4), centre=78, step=0.25)
    sh = s.part('shaker', kit909(), -12, layer=1, hum=0); sh.beat(0, 32, {'p': 'xoxoxoxoxoxoxoxo', 'c': '.......x.......x', 'j': '..x...x...x...x.'})
    return s
