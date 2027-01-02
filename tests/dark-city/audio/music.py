#!/usr/bin/env python3
"""The score of Dark City. Original music, rendered with sampled orchestra.
   python3 music.py [cue ...]        renders lossless stems into <work>/stems; encode.py packs them."""
import sys, os, json
import numpy as np
from score import *
import synth

CUES = {}


def cue(lufs=-20, rest=.35, key='Dm', layer_db=0, kbps=56, lkbps=40, prio=1.0, check=()):
    def deco(f):
        CUES[f.__name__] = dict(f=f, lufs=lufs, rest=rest, key=key, layer_db=layer_db, kbps=kbps, lkbps=lkbps, prio=prio, check=check); return f
    return deco


# ------------------------------------------------------------------ themes
# Murdoch: climbs out of the dark, circles, and sinks home again. D minor.
SEEK_H = 'Dm | Bb | Gm | A7 | Dm/F | Gm | Em7b5 A7 | Dm'
SEEK = ('A4:1 D5:.5 E5:.5 F5:2 | G5:1.5 F5:.5 D5:2 | Bb4:1 D5:.5 F5:.5 G5:1.5 A5:.5 | A5:3 r:1 |'
        'A5:1 G5:.5 F5:.5 E5:1 F5:1 | D5:1.5 E5:.5 F5:1 G5:1 | Bb5:1.5 G5:.5 E5:1 C#5:1 | D5:4')
SEEK_B_H = 'Bb | F/A | Gm | Dm/F | Eb | Dm/A | Em7b5 | A7'
SEEK_B = ('D5:1.5 C5:.5 Bb4:1 F5:1 | F5:3 C5:1 | D5:1.5 C5:.5 Bb4:1 G5:1 | A5:3 r:1 |'
          'G5:1.5 F5:.5 Eb5:1 Bb5:1 | A5:2 F5:2 | G5:1.5 F5:.5 E5:1 D5:1 | C#5:3 r:1')
SEEK_HEAD = 'A4:1 D5:.5 E5:.5 F5:2 | G5:1.5 F5:.5 D5:2'

# Shell Beach: the same reach, in daylight. D major.
SHELL_H = 'D | G | D/F# | A | Bm | G | Em7 A7 | D'
SHELL = ('A4:1 D5:.5 E5:.5 F#5:2 | G5:1.5 F#5:.5 B5:2 | A5:1.5 F#5:.5 D5:1 F#5:1 | E5:3 r:1 |'
         'F#5:1 B5:.5 C#6:.5 D6:2 | B5:1.5 A5:.5 G5:2 | F#5:1 E5:.5 D5:.5 E5:1 C#5:1 | D5:4')
SHELL_B_H = 'G | A/G | F#m7 | Bm | Em7 | Gm6 | D/A | A7sus A7'
SHELL_B = ('B5:2 A5:1 G5:1 | A5:3 E5:1 | A5:2 F#5:1 E5:1 | F#5:3 r:1 |'
           'G5:1.5 A5:.5 B5:1 D6:1 | D6:2 Bb5:2 | A5:1.5 F#5:.5 D5:1 F#5:1 | E5:4')

# Emma. F major, leaning toward D minor.
EMMA_H = 'Fmaj7 | Dm7 | Bbmaj7 | C7sus C7 | Am7 | D7 | Gm7 C7 | F'
EMMA = ('r:.5 C5:.5 E5:.5 G5:.5 A5:2 | G5:.75 F5:.25 E5:1 F5:2 | r:.5 D5:.5 F5:.5 A5:.5 C6:1.5 Bb5:.5 | G5:3 r:1 |'
        'r:.5 E5:.5 G5:.5 B5:.5 C6:2 | A5:1.5 F#5:.5 D5:2 | F5:1 D5:1 E5:1.5 G5:.5 | F5:4')

# The Strangers: a cold wedge that opens outward from one note.
SPIRAL = 'D4:2 Eb4:1 C#4:1 | E4:2 C4:2 | F4:1.5 B3:.5 F#4:2 | Bb3:4'
WEDGE = [0, 1, 0, -1, 0, 2, 0, -2]


def half(text, a=0, b=4): return '|'.join(text.split('|')[a:b])


def toll(s, beats, note='D4', gain=-8, layer=0, v=.7):
    """A great bell: tubular bell dropped low with a cast-bronze body under it."""
    p = s.parts.get(f'toll{layer}') or s.part(f'toll{layer}', 'raw', gain=gain, send=.6, layer=layer)
    for i, b in enumerate(beats):
        n = note[i % len(note)] if isinstance(note, (list, tuple)) else note
        p.audio(b, synth.toll(midi(n), v))
    return p


def ticks(s, t0, t1, step=1, gain=-14, layer=0, v=.5, name='clock'):
    p = s.parts.get(f'{name}{layer}') or s.part(f'{name}{layer}', 'raw', gain=gain, send=.35, layer=layer, pan=.2)
    i = 0; t = t0
    while t < t1 - 1e-6:
        p.audio(t, synth.tick(i % 2, i), v); t += step; i += 1
    return p


def boom(s, beats, gain=-8, layer=0):
    p = s.parts.get(f'boom{layer}') or s.part(f'boom{layer}', 'raw', gain=gain, send=.3, layer=layer)
    for b in beats: p.audio(b, synth.boom())
    return p


def swell_to(s, b, beats=4, gain=-12, layer=0, note=50):
    p = s.parts.get(f'rise{layer}') or s.part(f'rise{layer}', 'raw', gain=gain, send=.5, layer=layer)
    p.audio(b - beats, synth.riser(beats * s.spb, midi(note)))
    return p


# ------------------------------------------------------------------ cues
@cue(lufs=-18, rest=.5, kbps=64, lkbps=48, prio=1.3, check=('lead', 'lead2', 'hi'))
def title():
    """Midnight. A bell, ticking strings, the search theme on solo horn, then the whole orchestra."""
    s = Score('title', 76, 16, hall=3.2)
    P = prog(SEEK_H + '|' + SEEK_B_H); s.P = P
    toll(s, [0, 16, 32, 48], ['D3', 'D3', 'Bb2', 'A2'], gain=-7)
    ticks(s, 0, 64, 1, gain=-17)
    bassline(s.part('cb', gain=-6), P, 28, .55)
    bassline(s.part('vc', gain=-7), P, 38, .5)
    strings(s, voicings(P, 3, 53, 69), .45, gain=-7, tag='p')
    arp(s.part('pizz', 'vlaP', gain=-10), P, [0, 2, 1, 2, 0, 2, 1, 3], .5, 55, .5)
    s.part('lead', 'horn1', gain=0, send=.45).m(0, SEEK, .62, tr=-12)
    s.part('lead2', 'vln', gain=-1, send=.4, pan=-.2).m(32, SEEK_B, .62)
    s.part('vc2', 'vc', gain=-6, pan=.3).m(32, SEEK_B, .55, tr=-12)
    s.part('harp', gain=-11).m(12, 'A4:.25 C#5 E5 G5 A5 C#6 E6:2.5', .5)
    # fuller: choir, brass, drums, violins above
    s.part('hi', 'vln', gain=-3, layer=1, send=.4).m(0, SEEK, .75)
    s.part('hi2', 'horn', gain=-3, layer=1).m(32, SEEK_B, .75, tr=-12)
    s.part('choir', gain=-5, layer=1, send=.5).pad(voicings(P, 4, 55, 76), .6)
    s.part('tbn', gain=-7, layer=1).pad(voicings(P, 3, 45, 60), .6)
    s.part('trem', 'vlnT', gain=-11, layer=1).pad([(a, d, [v[-1] + 12 if v[-1] < 76 else v[-1]]) for a, d, v in voicings(P, 3, 60, 74)], .5)
    tm = s.part('timp', gain=-6, layer=1); k = s.part('kit', gain=-7, layer=1)
    for i, (a, d, c) in enumerate(P):
        tm.n(a, 1, c.low(40), .75)
        if d == 4: tm.n(a + 2.5, .5, c.low(40), .5); tm.n(a + 3, .5, c.low(40), .6)
    for b in range(16):
        k.hit(b * 4, 'bd', .8); k.pat(b * 4, 'taiko', '..x..x.x' if b % 2 else '...x..x.', .5, .55)
    for b in (0, 8): k.hit(b * 4, 'crash', .6)
    for b in (8, 16): k.hit(b * 4, 'crashS', .6, rev=True, max=2.5)
    s.arc([(0, -2), (.3, 0), (.5, 0), (.75, 2.5), (.9, 1), (1, -2)])
    return s


def cyc(s, text, n=2, tr=0, layer=True):
    """A progression played n times; the intensity layer covers one pass."""
    A = prog(text, s.meter, tr); s.P = rep(A, n)
    assert abs(s.P[-1][0] + s.P[-1][1] - s.beats) < 1e-6, (s.name, s.P[-1][0] + s.P[-1][1], s.beats)
    if layer and n > 1: s.layer_bars[1] = s.bars // n
    return A, s.P


def M(s, t, text, bars):
    assert abs(length(text) - bars * s.meter) < 1e-6, (s.name, text, length(text)); return text


@cue(lufs=-21, rest=.25, kbps=48, lkbps=32)
def dread():
    """Something pale is near. Low strings breathe on a cluster, a far bell, the Strangers' wedge in the basses."""
    s = Score('dread', 60, 12, hall=4, damp=.6)
    A, P = cyc(s, 'Dm | Dm | Eb/D | Dm | Bbm/D | Dm')
    s.part('drone', 'raw', gain=-13, send=.3).audio(0, synth.loopdrone(48, 38, 3, 400))
    cb = s.part('cb', gain=-6, send=.3); cb.n(0, 24, 'D2', .5, att=2, shape=[(0, .5), (.5, 1), (1, .6)]); cb.n(24, 24, 'D2', .5, att=2, shape=[(0, .5), (.5, 1), (1, .6)])
    vc = s.part('vc', gain=-3, send=.4)
    vc.m(2, 'D3:3 Eb3:1.5 C#3:1.5 | E3:3 C3:3 | F3:2 B2:1 F#3:3 | r:6', .5)
    vc.m(26, 'A2:3 Bb2:1.5 Ab2:1.5 | B2:3 G2:3 | C3:2 F#2:1 C#3:3', .5)
    hiS = s.part('air', 'vlnT', gain=-11, send=.7)
    for t, ps in ((4, ['D6', 'Eb6']), (16, ['A5', 'Bb5']), (28, ['C#6', 'D6']), (38, ['G#5', 'A5'])):
        hiS.n(t, 7, ps, .4, att=3, rel=2.5)
    toll(s, [0, 24], ['D3', 'C#3'], gain=-9, v=.5)
    pn = s.part('pno', 'piano', gain=-8, send=.7)
    for t, p in ((6, 'D2'), (6.05, 'Eb2'), (19, 'A1'), (30, 'D2'), (30.05, 'Ab2'), (41, 'C#2'), (43, 'D2')): pn.n(t, 5, p, .6, hold=True)
    gl = s.part('glass', gain=-16, send=.8); gl.n(10, 6, 'A5', .5, att=2.5); gl.n(34, 6, 'Bb5', .5, att=2.5)
    k = s.part('kit', gain=-13, send=.6); k.hit(12, 'bowcym', .5); k.hit(36, 'scrape', .5); k.hit(22, 'gongP', .5)
    # closer: heartbeat drums, tremolo cluster, male voices
    k1 = s.part('kit1', gain=-5, inst='kit', layer=1, send=.3)
    for b in range(0, 24, 2): k1.hit(b, 'bdsoft', .8, semi=-2); k1.hit(b + .4, 'bdsoft', .55, semi=-2)
    s.part('cl', 'vcT', gain=-6, layer=1).n(0, 24, ['D3', 'Eb3', 'A3'], .55, att=1.5, shape=[(0, .6), (.5, 1), (1, .6)])
    s.part('cl2', 'vlaT', gain=-9, layer=1).m(0, 'D4+Eb4:8 | E4+F4:8 | F4+Gb4:8', .5, legato=False, att=1)
    s.part('men', gain=-6, layer=1, send=.6).m(0, 'D3+A3:8 | D3+Bb3:4 D3+A3:4 | Db3+Bb3:4 D3+A3:4', .55, legato=False, att=.8)
    s.part('tbn', gain=-8, layer=1, send=.5).m(8, 'D3:3 Eb3:1 Ab3:4', .6, att=.5)
    return s


@cue(lufs=-21, rest=.3, key='Dm', prio=1.15, check=('lead', 'lead2'))
def mystery():
    """Who am I? Harp and celesta circle over uneasy strings; a clarinet asks the question."""
    s = Score('mystery', 84, 16, hall=3)
    A, P = cyc(s, 'Dmadd9 | Dm/C | Bbmaj7#11 | A7sus A | Gm9 | Dm/F | Ebmaj7 | A7b9')
    pat = [0, 2, 4, 3, 5, 3, 4, 2]
    arp(s.part('harp', gain=-9, send=.45), P, pat, .5, 50, .5, accent=[1.1, .8, .9, .8, 1, .8, .9, .8])
    arp(s.part('pz', 'vcP', gain=-10, send=.4), P, [0, None, None, 2, None, None, 1, None], .5, 40, .55)
    arp(s.part('cel', 'celesta', gain=-15, send=.6), P, [None, None, 2, None, None, 4, None, 3], .5, 74, .45)
    s.part('air', 'vlnT', gain=-15, send=.7).pad([(a, d, [near(c.pcs[1], 79)]) for a, d, c in P], .4, att=1)
    s.part('cbT', gain=-11).pad([(a, d, [c.low(28)]) for a, d, c in P], .4)
    ticks(s, 0, 64, 1, gain=-16)
    bassline(s.part('cb', gain=-9), P, 28, .4)
    strings(s, voicings(P, 3, 50, 65), .35, gain=-10, att=.8, trem=True)
    s.arc([(0, -1.5), (.3, 1), (.5, -.5), (.8, 1.5), (1, -1.5)])
    L1 = 'r:1 A4:.5 D5:.5 E5:2 | F5:3 E5:.5 D5:.5 | C5:1 D5:3 | r:4 | r:1 Bb4:.5 D5:.5 A5:2 | G5:1 F5:1 E5:1 D5:1 | Eb5:2 D5:1 Bb4:1 | C#5:3 r:1'
    L2 = 'F5:2 E5:1 D5:1 | A4:3 r:1 | r:1 D5:.5 F5:.5 A5:2 | G5:2 E5:2 | D5:3 r:1 | r:2 A4:1 D5:1 | G5:2 F5:1 Eb5:1 | E5:3 r:1'
    s.part('lead', 'clar', gain=-1, send=.45).m(0, M(s, 0, L1, 8), .5, tr=-12)
    s.part('lead2', 'vla', gain=-2, send=.45, pan=.1).m(32, M(s, 0, L2, 8), .55, tr=-12)
    # unease: pulsing cellos, voices, a counterline
    ostinato(s.part('ost', 'vcS', gain=-6, layer=1), A, [0, None, 0, 12, None, 0, 7, None], .5, 38, .55, accent=[1.2, 1, .8, 1, 1, .8, 1, 1])
    s.part('ctr', 'vln', gain=-7, layer=1, send=.45).m(0, counter(A, 69, 81, 74, 4), .5)
    s.part('ooh', gain=-9, layer=1, send=.6).pad(voicings(A, 3, 57, 72), .45)
    k = s.part('kit1', 'kit', gain=-10, layer=1)
    for b in range(8): k.hit(b * 4, 'bdsoft', .7); k.pat(b * 4, 'tick', '..x...x.', .5, .5)
    return s


@cue(lufs=-20, rest=.35, key='Cm', check=('lead', 'lead2'), kbps=64)
def noir():
    """Wet streets after midnight. Muted trumpet over brushes, walking bass and vibraphone."""
    s = Score('noir', 88, 16, swing=.9, hall=2.2, wet=.9)
    A, P = cyc(s, 'Cm9 | Cm9 | Fm9 | Fm9 | Dm7b5 | G7b9 | Cm6 | Dm7b5 G7b9')
    walk(s.part('bass', gain=-3, send=.15), P, 31, .6, r=rng(5))
    V = voicings(P, 4, 52, 70, rootless=True)
    comp_(s.part('pno', 'piano', gain=-8, send=.3), V, [(0, 1.5, 1), (2.5, 1, .8)], .45, roll=.02)
    k = s.part('kit', gain=-13, send=.2, lp=7000)
    for b in range(16):
        for t, v in ((0, .5), (1, .6), (1.5, .35), (2, .5), (3, .6), (3.5, .35)): k.hit(b * 4 + t, 'ride', v, max=1.5)
        k.hit(b * 4 + 1, 'hat', .5); k.hit(b * 4 + 3, 'hat', .5); k.hit(b * 4, 'stir', .5, len=4); k.hit(b * 4 + 3, 'brush', .4)
    L1 = ('r:1 G4:.5 C5:.5 Eb5:1.5 D5:.5 | C5:3 r:1 | r:1 Ab4:.5 C5:.5 G5:1.5 F5:.5 | Eb5:3 r:1 |'
          'r:.5 F5:.5 Ab5:1 G5:.5 F5:.5 D5:1 | B4:2 D5:1 F5:1 | Eb5:1.5 D5:.5 C5:2 | r:4')
    L2 = ('G5:2 r:.5 F#5:.5 G5:.5 Eb5:.5 | C5:2 r:2 | Ab5:2 r:.5 G5:.5 Ab5:.5 F5:.5 | C5:2 r:1 C5:.5 D5:.5 |'
          'F5:1.5 Eb5:.5 D5:1 C5:1 | B4:1.5 C5:.5 D5:1 B4:1 | C5:4 | r:4')
    s.part('lead', 'mute2', gain=1, send=.5, lp=3200, eq=[(1800, -5, 1)]).m(0, M(s, 0, L1, 8), .55)
    s.part('lead2', 'tenor', gain=-1, send=.45).m(32, M(s, 0, L2, 8), .55, tr=-12)
    vb = s.part('vibes', gain=-10, send=.5)
    vb.m(12, 'r:1 C6:.5 Ab5:.5 G5:2', .5); vb.m(28, 'F5:.5 Ab5:.5 C6:1 B5:.5 Ab5:.5 G5:1', .5); vb.m(60, 'D6:1 C6:.5 Ab5:.5 G5:2', .5); vb.m(38, 'G5:.5 Bb5:.5 D6:1', .45)
    strings(s, voicings(P, 3, 55, 72), .3, gain=-13, att=.6)
    # the net tightens
    s.layer_bars[1] = 8
    strings(s, voicings(A, 4, 60, 79), .55, gain=-6, layer=1, tag='1')
    br = s.part('stab', 'tbnS', gain=-7, layer=1); tp = s.part('stab2', 'tptS', gain=-9, layer=1)
    for a, d, v in voicings(A, 3, 50, 64):
        br.n(a + 1.5, .5, v, .7); tp.n(a + 1.5, .5, [p + 12 for p in v[1:]], .6)
        if d == 4: br.n(a + 3.5, .5, v, .6)
    k1 = s.part('kit1', 'kit', gain=-8, layer=1, send=.2)
    for b in range(8): k1.pat(b * 4, 'kick', 'x..x....', .5, .7); k1.pat(b * 4, 'snare', '..x..o.x' if b % 2 else '..x...xo', .5, .45)
    s.part('bari', gain=-9, layer=1).m(0, ' | '.join(['C3:1.5 C3:.5 r:1 G2:1'] * 2 + ['F2:1.5 F2:.5 r:1 C3:1'] * 2 + ['D3:1.5 D3:.5 r:1 Ab2:1', 'G2:1.5 G2:.5 r:1 B2:1', 'C3:1.5 C3:.5 r:1 G2:1', 'D3:2 G2:2']), .6, legato=False)
    return s


@cue(lufs=-21, rest=.3, key='Dm', prio=1.15, check=('lead', 'lead2'))
def sorrow():
    """Grief in a borrowed life. Solo violin over a falling bass and a few piano notes."""
    s = Score('sorrow', 66, 12, hall=3.2)
    A, P = cyc(s, 'Dm | Am/C | Bbmaj7 | Gm6 | Dm/A | A7')
    L1 = 'r:1 A4:1 D5:1.5 E5:.5 | E5:2 C5:2 | D5:1.5 C5:.5 A4:2 | Bb4:1 D5:1 E5:2 | F5:2 E5:1 D5:1 | C#5:3 r:1'
    L2 = 'F5:2 E5:1 F5:1 | A5:3 G5:.5 E5:.5 | F5:2 D5:2 | r:1 G5:1 F5:.5 E5:.5 D5:1 | D5:1.5 E5:.5 F5:1 A4:1 | A4:3 r:1'
    s.part('lead', 'solo', gain=-1, send=.45).m(0, M(s, 0, L1, 6), .5)
    s.part('lead2', 'vc', gain=-1, send=.45, pan=0).m(24, M(s, 0, L2, 6), .6, tr=-12)
    pn = s.part('pno', 'piano', gain=-7, send=.5)
    for a, d, c in P:
        b = c.low(36); t = sorted(near(p, 55) for p in c.pcs)
        pn.n(a, 4, b, .45); pn.n(a + 1, 3, t[0], .35); pn.n(a + 1.5, 2.5, t[1], .35); pn.n(a + 2, 2, t[2], .38)
    strings(s, voicings(P, 3, 52, 67), .35, gain=-9, att=.7)
    bassline(s.part('cb', gain=-11), P, 28, .4)
    s.part('vlnA', 'vln', gain=-5, layer=1, send=.5).m(0, counter(A, 72, 86, 81, 8, ((0, 3), (3, 1))), .55)
    s.part('ooh', gain=-8, layer=1, send=.6).pad(voicings(A, 4, 55, 74), .5)
    s.part('horn', 'horn1', gain=-9, layer=1, send=.5).m(0, 'F3:4 | E3:4 | F3:4 | G3:4 | F3:4 | E3:4', .5)
    arp(s.part('harp', gain=-10, layer=1, send=.5), A, [0, 1, 2, 3, 4, 3, 2, 1], .5, 50, .45)
    s.arc([(0, -2), (.35, 0), (.5, -.5), (.7, 2), (1, -2)])
    return s


@cue(lufs=-21, rest=.3, key='Dm', kbps=56, prio=1.2)
def tension():
    """Followed. A ticking ostinato in the low strings that will not let go."""
    # the most heard cue in the game: three passes that thicken and thin again
    s = Score('tension', 100, 24, hall=2.6)
    A, P = cyc(s, 'Dm | Dm | Eb/D | Dm | Dm | Dm | Bb/D | A7/C#', 3)
    acc = [1.25, .7, 1, .7, 1.15, .9, .7, 1]
    o = s.part('ost', 'vcS', gain=-5, send=.3)
    for j, (a, d, c) in enumerate(P):
        b = 38 if c.bass == 2 else 37
        f = {'Dm': [0, 0, 12, 0, 3, 0, 12, 0], 'Eb/D': [0, 1, 13, 1, 0, 1, 8, 1], 'Bb/D': [0, 0, 12, 0, 8, 0, 12, 3], 'A7/C#': [0, 0, 12, 0, 3, 0, 8, 6]}[c.name]
        sparse = j < 6
        for i, iv in enumerate(f):
            if sparse and i in (1, 3, 5): continue
            o.n(a + i * .5, .4, b + iv, .6 * acc[i] * (.85 if sparse else 1))
    pz = s.part('pz', 'vlaP', gain=-11, send=.4)
    arp(pz, P[16:], [0, None, 2, None, None, 1, None, 3], .5, 57, .5)
    ticks(s, 0, 96, 1, gain=-18); ticks(s, 32.5, 64, 1, gain=-18)
    bassline(s.part('cb', gain=-8), P, 28, .5)
    s.part('hiT', 'vlnT', gain=-14, send=.5).pad([(a, d, v) for a, d, v in voicings(P, 2, 74, 86)], .4, att=.5)
    pn = s.part('pno', 'piano', gain=-10, send=.5)
    for i in range(0, 24, 2):
        pn.n(i * 4, 3, ['D2', 'D3'], .55)
        if i < 16: pn.n(i * 4 + 3.5, 1, 'A5', .35); pn.n(i * 4 + 5.5, 1, 'Bb5', .35)
        else: pn.n(i * 4 + 2.5, 1, 'D6', .3); pn.n(i * 4 + 6, 1, 'A5', .3)
    s.part('bcl', 'bclar', gain=-5, send=.4).m(8, 'D3:3 Eb3:1 | D3:4 | r:8 | F3:3 E3:1 | E3:4', .55)
    s.part('hn', 'hornM', gain=-6, send=.45).m(40, 'A3:3 Bb3:1 | A3:4 | r:4 | D4:3 Eb4:1 | D4:4 | C#4:4', .55)
    s.part('low', 'vc', gain=-6, send=.45).m(64, 'A3:6 F3:2 | G3:4 Eb3:4 | F3:6 r:2 | D3:3 E3:1 F3:2 E3:2', .5)
    k = s.part('kit', gain=-11); [k.hit(b * 4, 'bdsoft', .8) for b in range(24) if b >= 4 or b % 2 == 0]
    # closing in
    ost = s.part('ost2', 'vlaS', gain=-6, layer=1); arp(ost, A, [0, 1, 2, 1, 3, 1, 2, 1], .25, 57, .5, accent=[1.2, .7, .9, .7])
    s.part('tbn', gain=-6, layer=1).pad(voicings(A, 3, 46, 60), .65, shape=[(.0, .4), (.8, 1), (1, .8)])
    s.part('men', gain=-8, layer=1, send=.5).pad(voicings(A, 2, 50, 62), .6)
    k1 = s.part('kit1', 'kit', gain=-5, layer=1, send=.25)
    for b in range(8):
        k1.pat(b * 4, 'taiko', 'X..x..x.', .5, .7); k1.pat(b * 4, 'tomL', '....x..x' if b % 2 else '.......o', .5, .6)
        k1.pat(b * 4, 'anvil', '..x...x.', .5, .3, semi=-5)
    k1.pat(28, 'snare', 'o.o.ooxx', .5, .5)
    s.arc([(0, -2), (.3, 0), (.62, 2), (.68, -.5), (.95, 1), (1, -2)])
    return s


@cue(lufs=-18, rest=.6, key='Dm', kbps=64, lkbps=48, prio=1.2, check=('lead', 'lead2'))
def chase():
    """Run. Hammering strings in 3+3+2, horns throwing out the search theme."""
    s = Score('chase', 138, 24, hall=2.4, wet=1.0, human=1.3)
    A, P = cyc(s, 'Dm | Dm | Bb | A | Dm | Dm | Gm | A | Bb | C | Dm | A7', 2)
    acc = [1.3, .7, .8, 1.25, .7, .8, 1.2, .8]
    ostinato(s.part('o1', 'vcS', gain=-5, send=.25), P, [0, 0, 12, 0, 0, '5', 0, 12], .5, 38, .7, accent=acc)
    ostinato(s.part('o0', 'cbS', gain=-7, send=.2), P, [0, None, None, 0, None, None, 0, None], .5, 28, .75)
    arp(s.part('o2', 'vlaS', gain=-7, send=.25), P, [0, 1, 2, 0, 1, 2, 0, 2], .5, 57, .6, accent=acc)
    k = s.part('kit', gain=-6, send=.3)
    for b in range(24):
        k.pat(b * 4, 'taiko', 'X..x..x.', .5, .75); k.pat(b * 4, 'bd', 'x.......', .5, .8)
        k.pat(b * 4, 'tomH', '.......x' if b % 2 == 0 else '.....x.x', .5, .55)
        if b % 4 == 3: k.pat(b * 4 + 2, 'snareM', 'ooxxXXXX', .25, .6)
    st = s.part('stab', 'tbnS', gain=-8)
    for i, (a, d, v) in enumerate(voicings(P, 3, 48, 62)):
        for t in ((0, 1.5, 3), (0,), (0, 3), (1.5, 3, 3.5))[i % 4]: st.n(a + t, .4, v, .75)
    L1 = ('A4:1 D5:.5 E5:.5 F5:2 | G5:1.5 F5:.5 E5:1 D5:1 | F5:3 D5:1 | E5:4 | A4:1 D5:.5 E5:.5 F5:2 | A5:1.5 G5:.5 F5:1 E5:1 |'
          'D5:2 G5:2 | E5:3 r:1 | F5:1.5 F5:.5 D5:2 | E5:1.5 E5:.5 G5:2 | A5:3 F5:1 | E5:2 C#5:2')
    s.part('lead', 'horn', gain=1, send=.4).m(0, M(s, 0, L1, 12), .8, tr=-12)
    s.part('leadb', 'vc', gain=-6, send=.35).m(0, L1, .75, tr=-12)
    L2 = ('D5:.5 r:.5 D5:.5 r:.5 F5:1 E5:1 | D5:.5 r:.5 A4:3 | D5:.5 r:.5 D5:.5 r:.5 F5:1 G5:1 | E5:4 |'
          'F5:.5 r:.5 F5:.5 r:.5 A5:1 G5:1 | F5:.5 r:.5 D5:3 | Bb5:2 A5:1 G5:1 | A5:4 | Bb5:1.5 A5:.5 F5:2 | G5:1.5 F5:.5 E5:2 | F5:1 E5:1 D5:1 F5:1 | E5:4')
    s.part('lead2', 'vln', gain=0, send=.4).m(48, M(s, 0, L2, 12), .8)
    s.arc([(0, -1), (.4, 1), (.5, 0), (.9, 1.5), (1, -1)])
    s.part('lead2b', 'vla', gain=-7, send=.35).m(48, L2, .75, tr=-12)
    # full pursuit
    s.part('o3', 'vlnT', gain=-9, layer=1, send=.35).pad(voicings(A, 2, 72, 86), .6)
    s.part('choir', gain=-5, layer=1, send=.45).pad(voicings(A, 4, 57, 76), .8)
    tp = s.part('tpt', gain=-6, layer=1)
    for a, d, v in voicings(A, 2, 64, 76): tp.n(a + 2, .4, v, .8); tp.n(a + 3, .9, v, .85)
    s.part('tuba', gain=-8, layer=1).pad([(a, d, [c.low(33)]) for a, d, c in A], .7)
    k1 = s.part('kit1', 'kit', gain=-5, layer=1, send=.25)
    for b in range(12):
        k1.pat(b * 4, 'snareM', 'x..x..xo' if b % 2 else 'x.o.x.xo', .5, .45); k1.pat(b * 4, 'tomL', '..x..x.x', .5, .7)
        if b % 4 == 0: k1.hit(b * 4, 'crash', .7)
    tm = s.part('timp', gain=-7, layer=1)
    for a, d, c in A: [tm.n(a + t, .5, c.low(40), .8) for t in (0, 1.5, 3, 3.5)]
    return s


@cue(lufs=-20, rest=.35, key='D', check=('lead', 'lead2'))
def wonder():
    """The impossible, seen plainly. Lydian light through celesta, harp and high voices."""
    s = Score('wonder', 72, 12, hall=3.8, wet=1.1)
    A, P = cyc(s, 'Dmaj7 | E/D | Bm9 | Gmaj7 | Bbmaj7 | Asus A')
    arp(s.part('harp', gain=-6, send=.5), P, [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1], 1 / 3, 50, .45)
    arp(s.part('cel', 'celesta', gain=-11, send=.6), P, [4, None, 2, 3, None, 5, None, 1], .5, 72, .45)
    strings(s, voicings(P, 4, 57, 78), .4, gain=-7, att=1)
    bassline(s.part('cb', gain=-10), P, 28, .4); bassline(s.part('vc0', 'vc', gain=-10), P, 38, .4)
    s.part('ooh', gain=-9, send=.6).pad(voicings(P, 3, 60, 76), .4, att=1)
    L1 = 'r:1 F#5:1 A5:1 C#6:1 | B5:3 G#5:1 | A5:2 F#5:1 C#5:1 | D5:3 r:1 | r:1 D5:1 F5:1 A5:1 | A5:2 E5:2'
    L2 = 'A5:3 F#5:1 | G#5:2 B5:2 | C#6:2 B5:1 A5:1 | B5:3 r:1 | A5:2 F5:2 | E5:4'
    s.part('lead', 'flute', gain=-2, send=.55).m(0, M(s, 0, L1, 6), .5)
    s.part('lead2', 'solo', gain=-3, send=.55).m(24, M(s, 0, L2, 6), .5)
    s.part('glass', gain=-15, send=.8).pad([(a, d, [near(c.pcs[1], 76)]) for a, d, c in P], .4, att=1.5)
    k = s.part('kit', gain=-16, send=.6); k.hit(0, 'tree', .5); k.hit(24, 'chime', .5)
    s.part('choir', gain=-4, layer=1, send=.6).pad(voicings(A, 4, 55, 79), .65)
    s.part('horn', gain=-6, layer=1, send=.5).m(0, 'D4:2 F#4:2 | E4:4 | F#4:2 D4:2 | D4:4 | F4:4 | E4:4', .6)
    s.part('vhi', 'vln', gain=-8, layer=1, send=.5).pad([(a, d, [v[-1] + 12]) for a, d, v in voicings(A, 3, 62, 74)], .55)
    s.part('tr', 'timpR', gain=-12, layer=1).n(20, 4, 'A2', .5, shape=[(0, .1), (1, 1)])
    k1 = s.part('kit1', 'kit', gain=-12, layer=1); k1.hit(0, 'crashS', .6); k1.hit(24, 'crashS', .5, rev=True, max=3)
    s.arc([(0, -2), (.4, 1), (.55, -.5), (.8, 1.5), (1, -2)])
    return s


@cue(lufs=-19, rest=.4, key='Dm', kbps=56, lkbps=40, prio=1.1)
def tuning():
    """Midnight, and the city rebuilds itself. Gears of pizzicato and struck metal, an endless rise, the wedge in brass and choir."""
    s = Score('tuning', 92, 16, hall=3.4)
    A, P = cyc(s, 'Dm | Dm | Ebmaj7/D | Ebmaj7/D | Dm | Bdim7/D | Gm/D | A7b9')
    # interlocking clockwork: a five-note cell turning against the bar
    cell = [0, 1, 2, 4, 3]
    cw = s.part('cw', 'vlnP', gain=-8, send=.35); cw2 = s.part('cw2', 'marimba', gain=-11, send=.35, pan=.4)
    for i in range(128):
        c = at(P, i * .5); st = sorted(near(p, 62) for p in c.pcs); st = st + [x + 12 for x in st]
        cw.n(i * .5, .5, st[cell[i % 5]], .55 if i % 5 == 0 else .42)
        if i % 2: cw2.n(i * .5 + .25, .25, st[[4, 2, 3][i // 2 % 3]] - 12, .45)
    ticks(s, 0, 64, 1, gain=-13)
    k = s.part('kit', gain=-12, send=.5)
    for b in range(16):
        k.hit(b * 4, 'brake', .5, semi=-12); k.hit(b * 4 + 2.5, 'anvil', .35, semi=-7, pan=-.4)
        if b % 2: k.hit(b * 4 + 3, 'clank', .4, semi=-12, pan=.4)
    s.part('rise', 'raw', gain=-13, send=.5).audio(0, stereo(synth.shepard(s.beats * s.spb, 38, 2)))
    bassline(s.part('cb', gain=-7), P, 28, .6); bassline(s.part('cbT', gain=-12), P, 28, .5)
    s.arc([(0, -2.5), (.45, 1), (.5, -1), (.92, 2.5), (1, -2.5)])
    strings(s, voicings(P, 3, 52, 68), .5, gain=-8, trem=True)
    W1 = 'D3:3 E3:1 | F3:2 E3:1 D3:1 | Eb3:4 | G3:3 r:1 | A3:3 Ab3:1 | Ab3:2 F3:2 | G3:3 Bb3:1 | A3:2 G3:2'
    s.part('low', 'vc', gain=-1, send=.4).m(0, W1, .65); s.part('low2', 'bsn', gain=-9).m(0, W1, .6)
    s.part('oh', gain=-1, send=.55).m(32, W1, .65, tr=12)
    toll(s, [0, 32], 'D3', gain=-8)
    # the whole machine
    s.part('tbn', gain=-4, layer=1, send=.4).m(0, W1, .8, tr=0)
    s.part('horn', gain=-5, layer=1, send=.4).m(0, W1, .8, tr=12)
    s.part('choir', gain=-5, layer=1, send=.55).pad(voicings(A, 4, 58, 77), .75)
    s.part('tuba', gain=-9, layer=1).pad([(a, d, [c.low(33)]) for a, d, c in A], .7)
    bl = s.part('bells', gain=-10, layer=1, send=.5)
    for a, d, c in A[::2]: bl.n(a, 4, c.r(67), .7)
    k1 = s.part('kit1', 'kit', gain=-5, layer=1, send=.35)
    for b in range(8): k1.pat(b * 4, 'bd', 'X.....x.', .5, .8); k1.pat(b * 4, 'taiko', '..x..x.x', .5, .65); k1.pat(b * 4, 'brake2', 'x...x.x.', .5, .4, semi=-12)
    k1.hit(0, 'gong', .7)
    return s


@cue(lufs=-21, rest=.3, key='Dm', kbps=48, lkbps=40)
def underworld():
    """Beneath the city. Men's voices in open fifths, iron struck in the dark, a vast slow pulse."""
    s = Score('underworld', 60, 12, hall=5, wet=1.15, damp=.55)
    A, P = cyc(s, 'D5 | D5 | Eb5 | D5 | C5 | C#5')
    s.part('drone', 'raw', gain=-12, send=.4).audio(0, synth.loopdrone(48, 38, 11, 420))
    s.part('pedal', gain=-10, send=.5, lp=900).n(0, 48, 'D2', .5, att=1)
    men = s.part('men', gain=-2, send=.7)
    men.m(0, 'D3+A3:8 | Eb3+Bb3:4 D3+A3:4 | C3+G3:4 C#3+G#3:4', .55, legato=False, att=1.2, rel=1.5)
    men.m(24, 'A2+D3+A3:8 | Bb2+Eb3:4 A2+D3+F3:4 | G2+C3+G3:4 G#2+C#3:4', .6, legato=False, att=1.2, rel=1.5)
    s.part('chant', 'men', gain=-6, send=.7, pan=-.3).m(26, "A3:.5' A3:.5' Bb3:1 A3:2 r:4 G3:2 r:2 F3:3 E3:1 r:4", .5)
    bassline(s.part('cb', gain=-8, send=.4), P, 26, .5)
    s.arc([(0, -1.5), (.5, 0), (.8, 2), (1, -1.5)])
    k = s.part('kit', gain=-9, send=.8)
    for b in range(12):
        k.hit(b * 4, 'bd', .7, semi=-4)
        if b % 3 == 1: k.hit(b * 4 + 2, 'brake', .5, semi=-14, pan=-.5)
        if b % 3 == 2: k.hit(b * 4 + 1, 'clank', .5, semi=-17, pan=.5); k.hit(b * 4 + 1.75, 'clank', .35, semi=-17, pan=.5)
    k.hit(0, 'gong', .6, semi=-3); k.hit(24, 'gongP', .7); k.hit(14, 'bowcym', .5, semi=-5); k.hit(38, 'scrape', .5, semi=-5)
    ticks(s, 0, 48, 2, gain=-15)
    bw = s.part('bowed', gain=-14, send=.8); bw.n(8, 6, 'D5', .5); bw.n(9, 5, 'Ab5', .4); bw.n(32, 6, 'Eb5', .5); bw.n(33, 5, 'A5', .4)
    # the hive gathers
    s.part('choir', gain=-5, layer=1, send=.7).pad([(a, d, [c.r(57), c.r(57) + 7, c.r(57) + 12]) for a, d, c in A], .65, att=.8)
    s.part('tbn', gain=-6, layer=1, send=.5).m(0, SPIRAL.replace('F#4:2 | Bb3:4', 'F#4:2 | G3:4 | C4:4 | C#4:4'), .7, tr=-12, att=.3)
    s.part('trem', 'vcT', gain=-8, layer=1).pad([(a, d, [c.r(40), c.r(40) + 7]) for a, d, c in A], .6)
    k1 = s.part('kit1', 'kit', gain=-5, layer=1, send=.5)
    for b in range(6): k1.pat(b * 4, 'taiko', 'X..xX.x.', .5, .75, semi=-3); k1.pat(b * 4, 'anvil', '..x...x.', .5, .4, semi=-12)
    return s


@cue(lufs=-21, rest=.3, key='Am', check=('lead', 'lead2'))
def investigation():
    """Bumstead at work. Walking bass, dry pizzicato and a bassoon turning the facts over."""
    s = Score('investigation', 104, 16, swing=.5, hall=1.8, wet=.8)
    A, P = cyc(s, 'Am6 | Am6 | Dm6 | E7b9 | Am6 | F7 | Bm7b5 | E7')
    walk(s.part('bass', gain=-5, send=.15), P, 31, .6, r=rng(21))
    pz = s.part('pz', 'vlaP', gain=-8, send=.3); pz2 = s.part('pz2', 'vlnP', gain=-11, send=.3)
    for a, d, v in voicings(P, 3, 57, 72):
        pz.n(a + .5, .5, v[:2], .55); pz.n(a + 2, .5, v[1:], .5); pz.n(a + 3.5, .5, v[0], .45)
        pz2.n(a + 1.5, .5, v[2] + 12, .4)
    k = s.part('kit', gain=-14, send=.2, lp=6500)
    for b in range(16):
        for t, v in ((0, .45), (1, .55), (1.5, .3), (2, .45), (3, .55), (3.5, .3)): k.hit(b * 4 + t, 'ride', v, max=1.2)
        k.hit(b * 4 + 1, 'rim', .4); k.hit(b * 4 + 3, 'rim', .45); k.hit(b * 4, 'stir', .4, len=4)
    L1 = "E3:.5' A3:.5' r:.5 B3:.5 C4:1 B3:.5' A3:.5' | F#3:2 r:2 | F3:.5' A3:.5' r:.5 B3:.5 D4:1.5 B3:.5 | G#3:2 r:1 E3:.5' G#3:.5' | A3:1 r:.5 C4:.5 E4:1 D#4:.5 E4:.5 | Eb4:2 C4:1 A3:1 | B3:1.5 A3:.5 F3:1 D3:1 | E3:2 r:2"
    L2 = "r:1 C5:.5' B4:.5' A4:1 E4:1 | r:.5 F#4:.5 A4:.5 B4:.5 C5:2 | r:1 D5:.5' C#5:.5' D5:1 F5:1 | E5:1.5 D5:.5 B4:1 G#4:1 | A4:3 r:1 | r:1 A4:.5 C5:.5 Eb5:1 C5:1 | D5:1.5 B4:.5 A4:1 F4:1 | G#4:2 B4:1 r:1"
    s.part('lead', 'bsn', gain=1, send=.3, pan=0).m(0, M(s, 0, L1, 8), .6)
    s.part('lead2', 'clar', gain=0, send=.35).m(32, M(s, 0, L2, 8), .55)
    vb = s.part('vibes', gain=-11, send=.4); vb.m(6, 'E5:.5 A5:.5 B5:1', .45); vb.m(30, 'G#5:.5 E5:.5 D5:.5 B4:.5', .45); vb.m(51, 'C6:.5 B5:.5', .4)
    strings(s, voicings(P, 3, 55, 70), .3, gain=-15, att=.5)
    # a lead worth chasing
    arp(s.part('o1', 'vcS', gain=-6, layer=1), A, [0, 2, 1, 2, 0, 2, 3, 2], .5, 45, .55, accent=[1.2, .8, 1, .8])
    strings(s, voicings(A, 3, 64, 79), .5, gain=-8, layer=1, tag='1', trem=True)
    s.part('hn', 'horn', gain=-8, layer=1).m(0, 'E4:6 r:2 | F4:4 E4:2 D4:2 | C4:4 Eb4:4 | D4:4 B3:4', .55)
    k1 = s.part('kit1', 'kit', gain=-8, layer=1, send=.2)
    for b in range(8): k1.pat(b * 4, 'kick', 'x..x..x.', .5, .7); k1.pat(b * 4, 'brush', '..x...x.', .5, .8); k1.pat(b * 4, 'tomL', '......ox' if b % 2 else '........', .5, .5)
    return s


@cue(lufs=-21, rest=.3, key='F', check=('lead', 'lead2'))
def romance():
    """Emma's theme: oboe, then strings, over a slow piano."""
    s = Score('romance', 80, 16, hall=2.8)
    A, P = cyc(s, EMMA_H)
    pn = s.part('pno', 'piano', gain=-8, send=.4)
    for a, d, c in P:
        b = c.low(36); t = sorted(near(p, 53) for p in c.pcs)
        seq = [b, b + 7 if b + 7 <= 55 else b + 12, t[0], t[1], t[2], t[1], t[0], t[1]]
        for i in range(int(d * 2)): pn.n(a + i * .5, d - i * .5 + .3, seq[i], .42 if i == 0 else .32)
    s.part('lead', 'oboe', gain=0, send=.45).m(0, M(s, 0, EMMA, 8), .5)
    s.part('lead2', 'vln', gain=-2, send=.45, pan=-.15).m(32, EMMA, .55)
    s.part('lead2b', 'vc', gain=-8, send=.45).m(32, under(P, EMMA, 32, 10, 17), .5)
    strings(s, voicings(P, 3, 53, 67), .3, gain=-12, att=.6)
    bassline(s.part('cb', gain=-12), P, 28, .35)
    strings(s, voicings(A, 4, 60, 79), .5, gain=-6, layer=1, tag='1')
    s.part('horn', 'horn1', gain=-7, layer=1, send=.5).m(0, counter(A, 53, 65, 57, 3, ((0, 3), (3, 1))), .5)
    arp(s.part('harp', gain=-9, layer=1, send=.5), A, [0, 2, 4, 5, 7, 5, 4, 2], .5, 48, .45)
    s.part('ooh', gain=-11, layer=1, send=.6).pad(voicings(A, 3, 58, 72), .4)
    s.arc([(0, -1.5), (.3, .5), (.5, -.5), (.8, 2), (1, -1.5)])
    return s


def worn(x):
    """Old film: narrowed band, wow and a little dust."""
    r = rng('worn'); n = len(x); t = np.arange(n) / SR
    # integer cycles over the loop keep the seam clean
    L = n / SR; c1, c2 = max(1, round(L * .7)), max(1, round(L * 5.3))
    d = (.0016 * np.sin(2 * np.pi * c1 * t / L) + .00012 * np.sin(2 * np.pi * c2 * t / L) + .003) * SR
    idx = (np.arange(n) - d) % n; i0 = idx.astype(int); fr = (idx - i0)[:, None]
    y = x[i0] * (1 - fr) + x[(i0 + 1) % n] * fr
    y = circ(lambda z: lp(hp(z, 160), 5200), f32(y), .5)
    dust = np.zeros(n, np.float32); k = r.integers(0, n, int(L * 9)); dust[k] = r.uniform(-1, 1, len(k)) * r.uniform(.1, 1, len(k)) ** 3
    return f32(y + stereo(bp(dust, 1000, 6000)) * .5 * pk(y))


@cue(lufs=-22, rest=.3, key='D', check=('lead', 'lead2'))
def memory():
    """A childhood that may never have happened. The Shell Beach theme on music box and felt piano, worn like old film."""
    s = Score('memory', 84, 16, hall=3, wet=1.1)
    A, P = cyc(s, SHELL_H)
    s.part('lead', 'musicbox', gain=0, send=.5).m(0, M(s, 0, SHELL, 8), .55, tr=12, legato=False)
    s.part('lead2', 'upright', gain=-2, send=.5, lp=3500).m(32, SHELL, .5, legato=False)
    s.part('cel', 'celesta', gain=-12, send=.6).m(32, SHELL, .4, tr=12, legato=False)
    arp(s.part('harp', gain=-8, send=.5), P, [0, 2, 3, 4, 5, 4, 3, 2], .5, 50, .4)
    s.part('ooh', gain=-11, send=.7).pad(voicings(P, 3, 57, 71), .35, att=1)
    bassline(s.part('vc0', 'vc', gain=-11), P, 40, .35, att=.5)
    s.post[0] = worn
    strings(s, voicings(A, 4, 55, 76), .45, gain=-5, layer=1, tag='1', att=.5)
    s.part('fl', 'flute', gain=-6, layer=1, send=.5).m(0, under(A, SHELL, 0, 3, 9), .5)
    bassline(s.part('cb1', 'cb', gain=-10, layer=1), A, 28, .45)
    s.post[1] = worn
    return s


@cue(lufs=-19, rest=.45, key='Dm', kbps=56, lkbps=40, prio=1.1)
def revelation():
    """Beyond the wall there is only space. Vast slow chords, choir and organ, a single high line."""
    s = Score('revelation', 60, 12, hall=5, wet=1.2)
    A, P = cyc(s, 'Dm | Bbmaj7 | Gm9 | Dm/F | Ebmaj7 | Asus A')
    s.part('organ', gain=-9, send=.6).pad(voicings(P, 4, 50, 72), .5, att=1)
    s.part('oh', gain=-4, send=.7).pad(voicings(P, 4, 53, 74), .55, att=1.2, rel=1.5)
    bassline(s.part('cb', gain=-8, send=.4), P, 27, .6, att=.8); bassline(s.part('vc0', 'vc', gain=-9), P, 38, .55, att=.8)
    s.arc([(0, -2.5), (.4, 0), (.5, -.5), (.85, 2.5), (1, -2.5)])
    s.part('sub', 'raw', gain=-15, send=0).audio(0, synth.loopdrone(48, 38, 5, 300))
    strings(s, voicings(P, 3, 67, 84), .4, gain=-9, att=1.5)
    s.part('lead', 'solo', gain=-3, send=.8).m(4, 'A5:3 Bb5:1 | A5:2 G5:2 | F5:4 | G5:3 r:1', .5)
    s.part('lead2', 'horn1', gain=-2, send=.7).m(24, 'A3:1 D4:.5 E4:.5 F4:6 | G4:3 F4:1 | D4:4 | Eb4:4 | E4:4', .55)
    toll(s, [0, 24], ['D3', 'D3'], gain=-8)
    boom(s, [0, 24], gain=-10)
    pn = s.part('pno', 'piano', gain=-12, send=.9)
    for i, (a, d, c) in enumerate(P): pn.n(a + 2 if d == 4 else a + 1, 2, near(c.pcs[2], 84), .4)
    s.part('choir', gain=-3, layer=1, send=.7).pad(voicings(A, 4, 60, 79), .8, att=.6)
    s.part('tbn', gain=-6, layer=1, send=.5).pad(voicings(A, 3, 45, 60), .7, att=.5)
    s.part('horn', gain=-6, layer=1, send=.5).pad(voicings(A, 2, 57, 69), .7, att=.5)
    s.part('tr', 'timpR', gain=-9, layer=1).pad([(a, d, [c.low(40)]) for a, d, c in A], .5, shape=[(0, .3), (.7, 1), (1, .5)])
    k1 = s.part('kit1', 'kit', gain=-8, layer=1, send=.5); k1.hit(0, 'gong', .7); k1.hit(0, 'bd', .9); k1.hit(8, 'bd', .7); k1.hit(16, 'bd', .8); k1.hit(24, 'crash', .6, rev=True, max=3.5)
    return s


@cue(lufs=-17, rest=.65, key='Dm', kbps=64, lkbps=48, prio=1.25, check=('lead', 'lead2'))
def battle():
    """Two wills over the city. Full brass and choir; the search theme thrown against the Strangers' wedge."""
    s = Score('battle', 126, 24, hall=2.8, wet=1.0, human=1.3)
    A, P = cyc(s, 'Dm | Dm | Eb | Eb | Dm | Dm | Bb | A | Gm | Eb | Bb/F | A7')
    acc = [1.3, .7, 1, .7, 1.25, .7, 1.1, .8]
    ostinato(s.part('o1', 'vcS', gain=-4, send=.2), P, [0, 0, '5', 0, 12, 0, '5', '3'], .5, 38, .75, accent=acc)
    ostinato(s.part('o0', 'cbS', gain=-7, send=.2), P, [0, None, 0, None, 0, None, 0, 0], .5, 28, .8)
    arp(s.part('o2', 'vlaS', gain=-9, send=.3), P, [0, 1, 2, 1, 3, 2, 1, 2], .5, 55, .6, accent=acc)
    k = s.part('kit', gain=-5, send=.3)
    for b in range(24):
        k.pat(b * 4, 'bd', 'X...x...', .5, .85); k.pat(b * 4, 'taiko', 'x.xx..x.' if b % 2 == 0 else 'x..x.xx.', .5, .75)
        k.pat(b * 4, 'snare', '....X..o', .5, .6)
        if b % 4 == 3: k.pat(b * 4 + 3, 'tomL', 'xxXX', .25, .8)
        if b % 4 == 0: k.hit(b * 4, 'crash', .7)
    tm = s.part('timp', gain=-7)
    for a, d, c in P: tm.n(a, 1, c.low(40), .85); tm.n(a + 2, .5, c.low(40), .65); tm.n(a + 3.5, .5, c.low(40), .6)
    L1 = ('D4:3 Eb4:1 | D4:2 A3:2 | Eb4:3 F4:1 | G4:4 | F4:3 E4:1 | D4:2 A4:2 | Bb4:3 A4:.5 G4:.5 | A4:4 | G4:2 D4:2 | Eb4:2 G4:2 | F4:3 D4:1 | C#4:2 E4:2')
    s.part('lead', 'tbn', gain=-2, send=.35).m(0, M(s, 0, L1, 12), .85, tr=-12)
    s.part('leadb', 'horn', gain=-4, send=.35).m(0, L1, .85)
    L2 = ('A4:1 D5:.5 E5:.5 F5:2 | G5:1.5 F5:.5 E5:1 D5:1 | Eb5:1 G5:.5 Ab5:.5 Bb5:2 | Bb5:3 G5:1 | A5:1 G5:.5 F5:.5 E5:1 F5:1 | D5:3 r:1 |'
          'D5:1 F5:.5 G5:.5 Bb5:2 | A5:3 E5:1 | G5:2 Bb5:2 | Bb5:2 G5:2 | F5:2 D5:2 | E5:2 C#5:2')
    s.part('lead2', 'horn', gain=-1, send=.35).m(48, M(s, 0, L2, 12), .9, tr=-12)
    s.part('lead2b', 'vln', gain=-3, send=.35).m(48, L2, .85)
    s.part('men', gain=-6, send=.45).pad(voicings(P, 3, 48, 64), .75)
    st = s.part('stab', 'tbnS', gain=-8)
    for i, (a, d, v) in enumerate(voicings(P, 3, 46, 60)):
        for t in ((0, 1.5, 3), (0, 3), (0,), (0, 1.5, 3, 3.5))[i % 4]: st.n(a + t, .5, v, .85 if t == 0 else .72)
    s.arc([(0, -1), (.45, 1), (.5, 0), (.9, 1.5), (1, -1)])
    # everything
    ch = s.part('choir', gain=-3, layer=1, send=.45)
    ch.pad(voicings(A, 4, 60, 79), .85, att=.08)
    s.part('vhi', 'vlnT', gain=-7, layer=1).pad([(a, d, [v[-1], v[-2]]) for a, d, v in voicings(A, 3, 72, 88)], .7)
    s.part('tuba', gain=-7, layer=1).pad([(a, d, [c.low(31)]) for a, d, c in A], .85)
    bl = s.part('bells', gain=-9, layer=1, send=.4)
    for a, d, c in A: bl.n(a, 2, c.r(67), .8)
    k1 = s.part('kit1', 'kit', gain=-5, layer=1, send=.3)
    for b in range(12):
        k1.pat(b * 4, 'snareM', 'x.xoX.xo' if b % 4 != 3 else 'x.xoxoxx', .5, .5); k1.pat(b * 4, 'anvil', 'x.....x.', .5, .4, semi=-7)
        k1.pat(b * 4, 'taiko', '.x.x.x.x', .5, .6, semi=3)
    k1.hit(0, 'gongL', .8)
    boom(s, [0, 16, 32], gain=-7, layer=1)
    return s


@cue(lufs=-18, rest=.6, key='D', kbps=56, lkbps=40, prio=.9, check=('lead', 'lead2'))
def triumph():
    """The machines are his now. The search theme strides out in the major and opens into Shell Beach."""
    s = Score('triumph', 96, 16, hall=3, wet=1)
    H = 'D | Gmaj7/B | G | A | D/F# | G | Em7 A7 | D'
    A, P = cyc(s, H)
    L1 = 'A4:1 D5:.5 E5:.5 F#5:2 | B5:1.5 F#5:.5 D5:2 | B4:1 D5:.5 F#5:.5 G5:1.5 A5:.5 | A5:3 r:1 | A5:1 G5:.5 F#5:.5 E5:1 F#5:1 | D5:1.5 E5:.5 G5:1 B5:1 | B5:1.5 G5:.5 E5:1 C#5:1 | D5:4'
    s.part('lead', 'horn', gain=-1, send=.4).m(0, M(s, 0, L1, 8), .8, tr=-12)
    s.part('leadb', 'vc', gain=-5, send=.4).m(0, L1, .75, tr=-12)
    s.part('lead2', 'vln', gain=-1, send=.4).m(32, SHELL, .8)
    s.part('lead2b', 'tpt', gain=-5, send=.4).m(32, SHELL, .75, tr=-12)
    arp(s.part('o2', 'vlaS', gain=-10), P, [0, 1, 2, 3, 4, 3, 2, 1], .5, 57, .55, accent=[1.2, .8, 1, .8])
    arp(s.part('harp', gain=-9, send=.4), P, [0, 1, 2, 3, 4, 5, 6, 7], .5, 50, .55)
    ostinato(s.part('o1', 'vcS', gain=-10), P, [0, None, '5', 12], 1, 38, .6, accent=[1.2, .8, 1, .9])
    bassline(s.part('cb', gain=-8), P, 28, .7)
    strings(s, voicings(P, 4, 55, 76), .6, gain=-6)
    s.part('glk', 'glock', gain=-15, send=.4).m(32, SHELL, .5, tr=12, legato=False)
    tm = s.part('timp', gain=-9); k = s.part('kit', gain=-10)
    for i, (a, d, c) in enumerate(P):
        tm.n(a, 1, c.low(40), .75)
        if d == 4 and i % 2: tm.n(a + 3, .5, c.low(40), .5); tm.n(a + 3.5, .5, c.low(40), .6)
    for b in range(16):
        if b % 4 == 0: k.hit(b * 4, 'crash', .6); k.hit(b * 4, 'bd', .7)
        if b % 4 == 3: k.pat(b * 4 + 2, 'snareM', 'o.ooxxxx', .25, .45)
    s.arc([(0, -1.5), (.4, .5), (.5, .5), (.8, 2), (1, -1.5)])
    s.part('choir', gain=-4, layer=1, send=.5).pad(voicings(A, 4, 57, 79), .8)
    s.part('tbn', gain=-6, layer=1).pad(voicings(A, 3, 47, 62), .75)
    s.part('vhi', 'vln', gain=-8, layer=1, send=.45).m(0, counter(A, 78, 91, 86, 12), .7)
    k1 = s.part('kit1', 'kit', gain=-7, layer=1)
    for b in range(8): k1.pat(b * 4, 'snareM', 'x..ox.o.', .5, .4); k1.hit(b * 4, 'bd', .6); k1.hit(b * 4 + 2, 'taiko', .5)
    return s


@cue(lufs=-19, rest=.45, key='D', kbps=64, lkbps=48, prio=1.3, check=('lead', 'lead2'))
def dawn():
    """Sun on the water. The Shell Beach theme, first on flute and clarinet, then in warm strings."""
    s = Score('dawn', 76, 16, hall=3.2, wet=1.05)
    P = prog(SHELL_H + '|' + SHELL_B_H); s.P = P
    arp(s.part('harp', gain=-7, send=.45), P, [0, 1, 2, 3, 4, 5, 4, 2], .5, 50, .45, accent=[1.1, .8, .9, .8, 1, .8, .9, .8])
    arp(s.part('pno', 'piano', gain=-12, send=.5), P, [None, 2, None, 4, None, 3, None, 5], .5, 62, .35, dur=1.5)
    s.part('lead', 'flute', gain=-2, send=.45).m(0, half(SHELL, 0, 4), .55)
    s.part('leadc', 'clar', gain=-2, send=.45).m(16, half(SHELL, 4, 8), .55, tr=-12)
    s.part('lead2', 'vln', gain=-1, send=.45, pan=-.15).m(32, M(s, 0, SHELL_B, 8), .6)
    s.part('lead2b', 'vc', gain=-6, send=.45).m(32, under(P, SHELL_B, 32, 12, 19), .55)
    strings(s, voicings(P, 4, 52, 71), .4, gain=-7, att=.6)
    bassline(s.part('cb', gain=-9), P, 28, .45); bassline(s.part('vc0', 'vc', gain=-10), P, 38, .4)
    s.part('hi', 'vln', gain=-4, layer=1, send=.45, pan=.2).m(0, SHELL, .65)
    s.part('hn', 'horn', gain=-5, layer=1, send=.45).m(32, SHELL_B, .65, tr=-12)
    s.part('hn0', 'horn1', gain=-8, layer=1, send=.5).m(0, counter(P[:9], 52, 64, 57, 6), .5)
    s.part('choir', gain=-6, layer=1, send=.6).pad(voicings(P, 4, 57, 78), .6, att=.4)
    tm = s.part('tr', 'timpR', gain=-12, layer=1); tm.n(28, 4, 'D3', .5, shape=[(0, .1), (.9, 1), (1, .6)]); tm.n(60, 4, 'A2', .5, shape=[(0, .1), (.9, 1), (1, .6)])
    k1 = s.part('kit1', 'kit', gain=-13, layer=1); k1.hit(32, 'crashS', .6); k1.hit(0, 'crashS', .5)
    s.arc([(0, -2), (.35, 0), (.5, 0), (.78, 2.5), (1, -2)])
    return s


def vintage(x):
    """A 1940s bandstand: rolled-off extremes and a touch of valve warmth."""
    y = circ(lambda z: shelf(hp(z, 60), 7000, -2.5), x, .5)
    return f32(sat(y / (pk(y) + 1e-9) * .8, 1.3) * pk(y))


@cue(lufs=-19, rest=.5, key='Gm', kbps=64, lkbps=48, prio=1.15, check=('lead', 'lead2'))
def club():
    """A slow, sultry mambo for the floor at the club. Original tune on tenor saxophone."""
    s = Score('club', 112, 16, hall=1.6, wet=.75)
    # a descending minor line through iv and bVI, kept clear of any existing song's vamp
    A, P = cyc(s, 'Gm6 | Gm6/F | Ebmaj7 | D7b9 | Cm9 | F9 | Bbmaj7 Ebmaj7 | Am7b5 D7b9')
    b = s.part('bass', gain=-3, send=.15)
    for i, (a, d, c) in enumerate(P):  # tumbao: and-of-two and four
        r0 = c.low(31); f5 = r0 + 7 if r0 + 7 < 50 else r0 - 5; nx = P[(i + 1) % len(P)][2].low(31)
        if d == 4: b.n(a + 1.5, 1.4, f5, .7); b.n(a + 3, 1.6, nx if (i % 2) else r0, .75)
        else: b.n(a + (1.5 if a % 4 == 0 else 1), .9, r0, .72); b.n(a, .8, r0, .6) if a % 4 == 0 else None
    V = voicings(P, 3, 58, 74, rootless=True)
    pn = s.part('pno', 'piano', gain=-4.5, send=.25, pan=-.25)
    for a, d, v in V:  # montuno
        for t, ix in ((0, 0), (.5, 2), (1.5, 1), (2, 2), (2.5, 0), (3.5, 1)):
            tt = (a % 4)
            if tt <= t < tt + d: q = v[ix]; pn.n(a + t - tt, .45, [q, q + 12], .5 if t % 1 == 0 else .58)
    k = s.part('kit', gain=-2.5, send=.2)
    for i in range(16):
        t = i * 4
        k.pat(t, 'clave', '..x.x...' if i % 2 == 0 else 'x..x..x.', .5, .5, pan=.3)
        k.pat(t, 'bongoH', 'x.o.x.oo', .5, .4, pan=.45)
        k.pat(t, 'tumba', '......x.', .5, .7, pan=-.3); k.pat(t, 'conga', '.......x', .5, .7, pan=-.3)
        k.pat(t, 'slap', '..x.....', .5, .55, pan=-.3); k.pat(t, 'conga', 'oo.o.o..', .5, .5, pan=-.3)
        k.pat(t, 'guiro', 'x.xxx.xx', .5, .35, pan=.5); k.pat(t, 'kick', '...o...x', .5, .5)
    L1 = ('r:.5 D5:.5 G5:1 r:.5 F#5:.5 G5:.5 Bb5:.5 | A5:1.5 G5:2 r:.5 | r:.5 G5:.5 Bb5:1 r:.5 A5:.5 G5:.5 Eb5:.5 | F#5:3 r:1 |'
          'r:.5 Eb5:.5 G5:.75 F5:.25 Eb5:1 D5:1 | C5:1.5 Eb5:.5 G5:1.5 r:.5 | F5:1.5 D5:.5 Eb5:1 G5:1 | Eb5:1.5 C5:.5 D5:2')
    L2 = ('Bb5:1.5 A5:.5 G5:1 r:1 | r:.5 Bb5:.5 A5:.5 G5:.5 E5:1.5 r:.5 | G5:1.5 F5:.5 Eb5:1 Bb4:1 | A4:1 C5:1 D5:1 F#5:1 |'
          'G5:2 r:.5 F5:.5 Eb5:.5 D5:.5 | Eb5:1.5 C5:.5 A4:2 | Bb4:1 D5:1 G5:1.5 F5:.5 | Eb5:1 C5:1 A4:1 r:1')
    s.part('lead', 'tenor', gain=0, send=.35).m(0, M(s, 0, L1, 8), .62, tr=-12)
    s.part('lead2', 'alto', gain=1.5, send=.35).m(32, M(s, 0, L2, 8), .62)
    vb = s.part('vibes', gain=-11, send=.4); vb.m(14, 'A5:.5 F#5:.5 D5:1', .5); vb.m(35, 'D6:.5 Bb5:.5', .45)
    # the band leans in: brass riffs, bongos, marimba
    tp = s.part('riff', 'tptS', gain=-7, layer=1, pan=.3); tb = s.part('riff2', 'tbnS', gain=-8, layer=1, pan=-.2)
    for a, d, v in voicings(A, 3, 62, 76, rootless=True):
        o = a % 4
        for t in ((1.5, 3, 3.5) if int(a // 4) % 2 == 0 else (.5, 2.5)):
            if o <= t < o + d: tp.n(a + t - o, .4, v, .7); tb.n(a + t - o, .4, [p - 12 for p in v], .7)
    arp(s.part('mar', 'marimba', gain=-9, layer=1), A, [0, 2, 1, 3, 2, 4, 3, 1], .5, 60, .55)
    k1 = s.part('kit1', 'kit', gain=-8, layer=1, send=.2)
    for i in range(8):
        k1.pat(i * 4, 'bongoH', 'xoxoxoxo', .5, .55, pan=.4); k1.pat(i * 4, 'bongoL', '......x.', .5, .7, pan=.4); k1.pat(i * 4, 'cowbell', 'x.x.x.x.', .5, .3, pan=-.5)
    s.part('str', 'vln', gain=-10, layer=1, send=.4).pad([(a, d, v[-2:]) for a, d, v in voicings(A, 3, 67, 82)], .5)
    s.post[0] = vintage; s.post[1] = vintage
    return s


@cue(lufs=-20, rest=.35, key='Eb', kbps=64, lkbps=40, prio=1.1, check=('lead', 'lead2'))
def club2():
    """Last set, smoke in the light. An original slow ballad for breathy tenor, piano and brushes."""
    s = Score('club2', 63, 12, swing=1, hall=1.9, wet=.85)
    A, P = cyc(s, 'Ebmaj9 | Cm9 F9 | Fm9 Bb13 | Gm7 C7b9 | Fm9 Abm6 | Eb6 Bb7b9')
    walk(s.part('bass', gain=-4, send=.15), P, 29, .55, r=rng(8), two=True)
    V = voicings(P, 4, 51, 68, rootless=True)
    comp_(s.part('pno', 'piano', gain=-6, send=.3, pan=-.2), V, [(0, 1.8, 1), (1.5, .4, .6), (2, 1.8, .9), (3.5, .5, .6)], .42, roll=.04)
    k = s.part('kit', gain=-14, send=.2, lp=6500)
    for i in range(12):
        t = i * 4; k.hit(t, 'stir', .6, len=2.2, fo=.2); k.hit(t + 2, 'stir', .6, len=2.2, fo=.2)
        k.hit(t + 1, 'brush', .55); k.hit(t + 3, 'brush', .6); k.hit(t + 1, 'hat', .4); k.hit(t + 3, 'hat', .4)
        for q, v in ((0, .35), (1, .45), (1.5, .25), (2, .35), (3, .45)): k.hit(t + q, 'ride', v, max=1.5)
    L1 = 'r:.5 Bb4:.5 D5:.5 F5:.5 G5:2 | F5:.5 Eb5:.5 D5:1 C5:1.5 r:.5 | r:.5 Ab4:.5 C5:.5 Eb5:.5 D5:1.5 C5:.5 | Bb4:2 r:.5 G4:.5 Bb4:.5 Db5:.5 | C5:1.5 Ab4:.5 B4:2 | Bb4:3 r:1'
    L2 = 'G5:1.5 F5:.5 Eb5:.5 D5:.5 Bb4:1 | r:.5 C5:.5 Eb5:.5 G5:.5 A5:1.5 G5:.5 | Ab5:1.5 G5:.5 F5:1 D5:1 | F5:1 D5:1 E5:1.5 r:.5 | Eb5:1 C5:.5 Ab4:.5 B4:1 Eb5:1 | G4:2 F4:1 r:1'
    s.part('lead', 'tenor', gain=0, send=.4, lp=5000).m(0, M(s, 0, L1, 6), .45, tr=-12)
    s.part('lead2', 'tenor', gain=0, send=.4, lp=5000).m(24, M(s, 0, L2, 6), .5, tr=-12)
    s.part('vibes', gain=-13, send=.5).m(22, 'F5:.5 D5:.5 B4:1', .4)
    strings(s, voicings(A, 4, 58, 77), .4, gain=-6, layer=1, tag='1', att=.5)
    s.part('fl', 'clar', gain=-9, layer=1, send=.45, pan=.3).m(0, counter(A, 67, 79, 70, 9, ((0, 1.5), (1.5, 2.5))), .4)
    s.part('tb', 'horn1', gain=-11, layer=1, send=.4).pad([(a, d, [v[0]]) for a, d, v in voicings(A, 3, 53, 65, rootless=True)], .4, att=.3)
    s.post[0] = vintage; s.post[1] = vintage
    return s


@cue(lufs=-21, rest=.2, key='Am', kbps=56, lkbps=32, check=('lead',))
def accordion():
    """Bumstead alone with his mother's accordion. A slow mournful air in three, for one player."""
    s = Score('accordion', 76, 20, meter=3, hall=1.5, wet=.7, human=1.6)
    H = 'Am | Am | Dm/A | E7 | Am | F | Dm6 | E7 | Am | A7/G | Dm/F | Fmaj7 | Bdim7 | E7 | Am | Am | Dm | F | Bdim7 | E7'
    P = prog(H, 3); s.P = P
    T = ('E5:2 A5:1 | C6:2 B5:.5 A5:.5 | A5:1.5 G5:.5 F5:1 | E5:2.5 G#4:.5 | A4:1 C5:1 E5:1 | A5:2 G5:.5 F5:.5 | F5:1.5 E5:.5 D5:1 | E5:3 |'
         'r:.5 E5:.5 A5:1 B5:1 | A5:2 G5:1 | F5:1.5 E5:.5 D5:1 | E5:2 C5:1 | D5:1.5 F5:.5 Ab5:1 | G#5:2 E5:1 | A5:3 | r:2 E5:.5 A5:.5 |'
         'F5:2 D5:1 | C5:2 A4:1 | B4:2 D5:1 | D5:1 C5:.5 B4:.5 G#4:1')
    lead = s.part('lead', 'acc', gain=0, send=.3, pan=.1, eq=[(700, -3, 1), (2500, 2, 1)]); lead.m(0, M(s, 0, T, 20), .6, arc=.2)
    lh = s.part('lh', 'acc', gain=-8, send=.3, pan=-.15); bs = s.part('bs', 'acc', gain=-7, send=.3, pan=-.2, lp=1800)
    for i, ((a, d, c), (_, _, v)) in enumerate(zip(P, voicings(P, 3, 55, 67))):
        r0 = c.low(40)
        bs.n(a, 1.6 if i % 4 != 3 else 2.8, r0, .55)
        if i % 4 == 3 or i >= 16: lh.n(a, 2.8, v, .4)
        else: lh.n(a + 1, .8, v, .42); lh.n(a + 2, .8, v, .36)
    # bellows: each two-bar breath swells and eases
    pts = []
    for i in range(10): pts += [(i * 6, .72), (i * 6 + 2.5, 1.0), (i * 6 + 5.9, .7)]
    for p in (lead, lh, bs): p.dyn(pts)
    air = s.part('air', 'raw', gain=-30, send=.1); r = rng('bellows')
    for i in range(10):
        n = N(6 * s.spb); air.audio(i * 6, env(bp(noise_n(n, r, 'pink'), 500, 3000), [(0, 0), (.1, 1), (.5, .5), (1, 0)]))
    # pressed harder: the tune doubled below and fuller chords
    d1 = s.part('dbl', 'acc', gain=-3, layer=1, send=.3, pan=-.05); d1.m(0, under(P, T, 0, 3, 9), .6); d1.dyn(pts)
    d2 = s.part('oct', 'acc', gain=-6, layer=1, send=.3); d2.m(0, T, .55, tr=-12); d2.dyn(pts)
    return s


# ------------------------------------------------------------------ render
def render(name):
    C = CUES[name]; s = C['f']()
    for m in check(s, getattr(s, 'P', None) or prog('C5'), C['check']): print(f'  [{name}] {m}')
    st = s.render()
    d = f'{WORK}/stems'; os.makedirs(d, exist_ok=True)
    for L, x in st.items(): np.save(f'{d}/{name}.{L}.npy', x)
    meta = {k: v for k, v in C.items() if k not in ('f', 'check')}
    meta.update(bpm=s.bpm, beats=s.meter, bars=s.bars, layers=sorted(st), loop=s.loop, doc=(C['f'].__doc__ or '').strip())
    json.dump(meta, open(f'{d}/{name}.json', 'w'))
    print(f'{name}: {len(st[0]) / SR:.1f}s', {L: round(len(x) / SR, 1) for L, x in st.items()}, flush=True)


def dry(name):
    C = CUES[name]; s = C['f']()
    for m in check(s, getattr(s, 'P', None) or prog('C5'), C['check']): print(f'  [{name}] {m}')
    print(f'{name}: {s.beats * s.spb:.1f}s layers', {L: round(b * s.meter * s.spb, 1) for L, b in s.layer_bars.items()})


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == '-n':
        for n in args[1:] or CUES: dry(n)
    else:
        for n in args or CUES: render(n)
