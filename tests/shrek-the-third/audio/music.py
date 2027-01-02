#!/usr/bin/env python3
"""Original score for Shrek the Third. python music.py [cue ...]
Needs FluidSynth and the FluidR3_GM soundfont (SF2=path). Writes assets/audio/music/*.mp3 and audio/score.js."""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import orchestra as O
from orchestra import Score, mel, chords, minor, length, SR

GAME = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/shrek-the-third'))

# ------------------------------------------------------------------ themes (all in D, eight bars of four)
# Home: a warm, loping tune with a hop up a sixth.
HOME = 'A4:.5 D5:1 E5:.5 F#5:1 A5:1 | G5:1.5 F#5:.5 E5:1 D5:1 | B4:.5 E5:1 F#5:.5 G5:1 B5:1 | A5:3 r:.5 A5:.5 | B5:1 A5:.5 G5:.5 F#5:1 D5:1 | E5:1.5 F#5:.5 G5:1 E5:1 | F#5:1 E5:.5 D5:.5 E5:1 C#5:1 | D5:3 r:1'
HOME_C = 'D G Em A G,D A7 D,A D'
# The quest: a rising call.
QUEST = 'D5:1.5 A5:.5 A5:2 | B5:1 A5:.5 G5:.5 A5:2 | F#5:1.5 E5:.5 D5:1 F#5:1 | E5:3 r:1 | D5:1.5 A5:.5 D6:2 | C#6:1 B5:.5 A5:.5 B5:2 | G5:1 F#5:.5 E5:.5 A5:1.5 G5:.5 | F#5:1 E5:1 D5:2'
QUEST_C = 'D G,D Bm A D A,G Em,A D'
QUEST2 = 'B5:2 A5:1 G5:1 | A5:3 F#5:1 | G5:1.5 F#5:.5 E5:1 G5:1 | F#5:4 | B5:2 C#6:1 D6:1 | A5:2 F#5:2 | G5:1 B5:1 A5:1 G5:1 | E5:2 A5:2'
QUEST2_C = 'G D Em Bm G F#m Em,A A'
# Artie: hesitant steps that find their footing.
ARTIE = 'F#5:1 E5:.5 F#5:.5 A5:2 | G5:1 F#5:.5 E5:.5 D5:2 | E5:1 F#5:.5 G5:.5 B5:1.5 A5:.5 | A5:3 r:1 | D6:1 C#6:.5 B5:.5 A5:2 | B5:1 A5:.5 G5:.5 F#5:2 | G5:1 F#5:1 E5:1 A5:1 | D5:4'
ARTIE_C = 'D G Em A Bm,D G,D Em,A D'
# Charming, in D minor: vain and strutting.
VAIN = 'D5:.75 D5:.25 F5:1 E5:.5 D5:.5 C#5:1 | D5:.5 F5:.5 A5:2 r:1 | Bb5:.75 A5:.25 G5:1 F5:.5 E5:.5 D5:1 | C#5:.5 E5:.5 A4:2 r:1 | D5:.75 D5:.25 F5:1 A5:1 D6:1 | C6:.5 Bb5:.5 A5:1 G5:2 | F5:.75 E5:.25 D5:1 E5:1 C#5:1 | D5:2 A4:1 r:1'
VAIN_C = 'Dm Dm Gm A Dm Bb,Gm Dm,A Dm'
VAIN2 = 'F5:2 E5:1 D5:1 | C5:3 A4:1 | Bb4:1 D5:1 G5:2 | E5:4 | F5:2 G5:1 A5:1 | Bb5:3 G5:1 | A5:1 G5:1 F5:1 E5:1 | E5:2 C#5:2'
VAIN2_C = 'Dm F Gm A F Gm Dm,Bb A'
# Mischief: tiptoeing and cheeky.
MIS = 'D5:.5 r:.5 F#5:.5 A5:.5 G#5:.5 A5:.5 r:1 | B5:.5 A5:.5 F#5:.5 D5:.5 E5:1 r:1 | E5:.5 r:.5 G5:.5 B5:.5 A#5:.5 B5:.5 r:1 | C#6:.5 B5:.5 A5:.5 G5:.5 E5:1 r:1 | D5:.5 r:.5 F#5:.5 A5:.5 D6:.5 C#6:.5 B5:.5 A5:.5 | G5:.5 B5:.5 D6:1 B5:1 G5:1 | F#5:.5 A5:.5 F#5:.5 D5:.5 E5:.5 G5:.5 E5:.5 C#5:.5 | D5:.5 A4:.5 D5:.5 r:2.5'
MIS_C = 'D Bm Em A7 D G D,A7 D'
# Sneaking, in D minor.
SNEAK = 'D4:.5 r:.5 F4:.5 r:.5 A4:.5 Ab4:.5 G4:.5 r:.5 | F4:.5 r:.5 D4:.5 r:2.5 | G4:.5 r:.5 Bb4:.5 r:.5 D5:.5 C#5:.5 C5:.5 r:.5 | A4:.5 r:.5 E4:.5 r:2.5 | D4:.5 F4:.5 A4:.5 r:.5 D5:.5 r:.5 C5:.5 A4:.5 | Bb4:.5 r:.5 G4:.5 r:.5 E4:1 r:1 | F4:.5 E4:.5 D4:.5 r:.5 E4:.5 G4:.5 C#5:.5 r:.5 | D5:.5 r:.5 A4:.5 r:.5 D4:.5 r:1.5'
SNEAK_C = 'Dm Dm Gm A7 Dm Gm,A7 Dm,A7 Dm'

def check(t, m=4):
    for bar in t.split('|'): assert abs(length(mel(bar)) - m) < 1e-6, bar
    return t
for t in (HOME, QUEST, QUEST2, ARTIE, VAIN, VAIN2, MIS, SNEAK): check(t)

CUES = {}
def cue(lufs=-18, wet=.14, room=.8):
    def wrap(f): CUES[f.__name__] = (f, lufs, wet, room); return f
    return wrap

T = lambda m, k=0: mel(m, k)
H = lambda c, k=0: chords(c, k)
WHOLE = ((0, 4, 0),)
HALF = ((0, 2, 0), (2, 2, 'f'))
OOM = ((0, .5, 0), (1, .5, 'f'), (2, .5, 0), (3, .5, 'f'))
DRIVE = tuple((i * .5, .5, 0) for i in range(8))
GALLOP = tuple(x for i in range(4) for x in ((i, .5, 0), (i + .5, .25, 0), (i + .75, .25, 0)))
OST = (0, 2, 1, 2, 0, 2, 1, 2)
K, SN, HH, OH, CR, RD, TB, CL, WB, TRI = 36, 38, 42, 46, 49, 51, 54, 39, 76, 81


def first(m, bars): return ' | '.join(m.split('|')[:bars])
def rest(m, bars): return ' | '.join(m.split('|')[bars:])
def timp_hits(s, prog, b0, vel=85, every=1, pat=(0,)):
    for b, w, c, i in s.each(prog, b0):
        if i % every == 0:
            for t in pat:
                if t < w: s.n('timp', b + t, 1, c.bass(41), vel)
def crash(s, bars, vel=90, kit='dr'):
    for b in bars: s.n(kit, b * s.m, 2, CR if kit == 'dr' else 57, vel)


# ------------------------------------------------------------------ story cues
@cue()
def title():
    s = Score(96, 16); a, b = H(QUEST_C), H(HOME_C)
    s.pad('slow', a, 0, 58); s.bass('cb', a, 0, HALF, 75); s.arp('harp', a, 0, vel=58)
    s.mel('fl', 0, T(first(QUEST, 4)), 88); s.mel('horn', 16, T(rest(QUEST, 4)), 95, -12); s.mel('cl', 16, T(rest(QUEST, 4)), 70)
    s.pad('str', b, 8, 62, 52); s.bass('cb', b, 8, HALF, 85); s.bass('tuba', b, 8, HALF, 70); s.arp('harp', b, 8, vel=62, lo=60)
    s.mel('str', 32, T(HOME), 92); s.mel('horn', 32, T(HOME), 88, -12); s.mel('glock', 32, T(HOME), 55, 12)
    s.arp('pizz', b, 8, (0, None, 2, None, 1, None, 2, None), vel=70, lo=50)
    timp_hits(s, b, 8, 85, 2, (0, 2)); s.roll('timp', 60, 4, 45, 40, 100); s.roll('timp', 30, 2, 45, 40, 95)
    s.n('odr', 32, 2, 57, 80); s.gliss('harp', 30.5, 1.5, 62, 86)
    return s


@cue(-20)
def fairytale():
    s = Score(84, 16); a, b = H(HOME_C, 3), H(ARTIE_C, 3)
    for p, o in ((a, 0), (b, 8)):
        s.arp('harp', p, o, vel=58); s.pad('slow', p, o, 45); s.bass('vc', p, o, WHOLE, 55, 40)
    s.mel('fl', 0, T(HOME, 3), 80); s.mel('cel', 0, T(HOME, 3), 50, 12)
    s.mel('ob', 32, T(ARTIE, 3), 75); s.arp('cel', b, 8, (4, None, 5, None, 3, None, None, None), vel=45)
    return s


@cue(-19)
def royal():
    # A courtly dance in three.
    s = Score(108, 24, 3); p = H('G Em C D G Bm C D Em C G D C D G D Em Am D G C Am D D')
    s.bass('vc', p, 0, ((0, 1, 0),), 80, 40); s.comp('pizz', p, 0, ((1, .5), (2, .5)), 70); s.comp('hpsi', p, 0, ((0, 1), (1.5, .5), (2, 1)), 55, 60)
    m1 = check('G5:1.5 A5:.5 B5:1 | G5:2 E5:1 | E5:1 G5:1 C6:1 | A5:3 | B5:1.5 C6:.5 D6:1 | D6:2 B5:1 | C6:1 B5:1 A5:1 | A5:2 F#5:1', 3)
    m2 = check('G5:1 F#5:1 E5:1 | G5:2 E5:1 | D5:1 G5:1 B5:1 | A5:3 | G5:1 E5:1 C5:1 | D5:1 F#5:1 A5:1 | B5:1.5 A5:.5 G5:1 | F#5:3', 3)
    m3 = check('B5:2 G5:1 | C6:2 A5:1 | A5:1 F#5:1 D5:1 | G5:3 | E5:1 G5:1 E5:1 | A5:1 C6:1 A5:1 | F#5:1 A5:1 D6:1 | C6:1 B5:1 A5:1', 3)
    s.mel('ob', 0, m1, 80, leg=.85); s.mel('fl', 24, m2, 85, leg=.85); s.mel('str', 48, m3, 82, leg=.85); s.mel('cl', 48, m3, 65, -12, .85)
    s.pad('slow', p[8:], 8, 42); s.bass('bsn', p[16:], 16, ((0, 1, 0), (2, 1, 'f')), 65, 43)
    for i in range(0, 24, 4): s.n('odr', i * 3, 1, TRI, 60)
    return s


@cue()
def pomp():
    s = Score(108, 16); p = H('Bb Bb Eb F Bb Gm Cm,F Bb Eb Bb Cm F Gm Eb F F')
    m1 = check('Bb4:.75 Bb4:.25 D5:.75 F5:.25 Bb5:2 | A5:.75 G5:.25 F5:.75 D5:.25 F5:2 | G5:.75 G5:.25 Bb5:.75 G5:.25 Eb5:1 G5:1 | F5:3 r:1 | Bb4:.75 Bb4:.25 D5:.75 F5:.25 Bb5:1.5 C6:.5 | D6:1.5 C6:.5 Bb5:1 G5:1 | C6:1 Bb5:.5 G5:.5 A5:1 C6:1 | Bb5:3 r:1', 4)
    m2 = check('G5:2 Bb5:1 G5:1 | F5:2 D5:2 | Eb5:1 G5:1 C6:1.5 Bb5:.5 | A5:4 | Bb5:2 A5:1 G5:1 | G5:2 Eb5:2 | F5:.75 F5:.25 A5:1 C6:1 A5:1 | F5:1 G5:1 A5:1 C6:1', 4)
    s.bass('tuba', p, 0, ((0, 1, 0), (1, 1, 'f'), (2, 1, 0), (3, 1, 'f')), 90, 34, .6); s.comp('tbn', p, 0, ((1, .4), (3, .4)), 70, 50)
    s.mel('tpt', 0, m1, 95, leg=.85); s.mel('picc', 0, m1, 60, 12, .8)
    s.mel('horn', 32, m2, 95, -12); s.mel('cl', 32, m2, 80); s.mel('str', 32, m2, 75); s.pad('str', p[:8], 0, 50)
    s.drums({36: 'x...x...', 38: 'x.oox.oo'}, 0, 16, 70, 'odr'); crash(s, (0, 8), 85, 'odr'); s.roll('odr', 62, 2, 38, 50, 100)
    timp_hits(s, p, 0, 80, 2)
    return s


@cue(-19)
def mischief():
    s = Score(120, 16); p = H(MIS_C)
    for o in (0, 8):
        s.bass('pizz', p, o, OOM, 95, 38, .6); s.comp('pizz', p, o, ((.5, .3), (1.5, .3), (2.5, .3), (3.5, .3)), 60, 57)
    s.mel('bsn', 0, T(MIS), 100, -12, .6); s.mel('cl', 16, T(rest(MIS, 4)), 80, 0, .6)
    s.mel('cl', 32, T(MIS), 92, 0, .6); s.mel('xyl', 32, T(MIS), 70, 12); s.mel('bsn', 48, T(rest(MIS, 4)), 85, -12, .6)
    s.drums({WB: '..x...x.', 77: 'x.......', TB: '.....o.o'}, 8, 8, 60)
    return s


@cue()
def chaos():
    s = Score(144, 24); k = 1; p = H(MIS_C, k) + H(HOME_C, k) + H(MIS_C, k)
    s.bass('tuba', p, 0, OOM, 95, 36, .6); s.comp('pizz', p, 0, ((.5, .3), (1.5, .3), (2.5, .3), (3.5, .3)), 80)
    s.arp('str', p, 0, OST, .5, 62, 55, .6)
    s.mel('xyl', 0, T(MIS, k), 95, 12); s.mel('cl', 0, T(MIS, k), 95, 0, .6)
    s.mel('tpt', 32, T(HOME, k), 92, 0, .7); s.mel('picc', 32, T(HOME, k), 70, 12, .6)
    s.mel('str', 64, T(MIS, k), 100, 12, .6); s.mel('bsn', 64, T(MIS, k), 100, -12, .6); s.mel('xyl', 64, T(MIS, k), 90, 12)
    s.drums({36: 'x...x...', 38: '..x...xo', TB: 'xoxoxoxo'}, 0, 24, 75, fill=8); crash(s, (0, 8, 16), 80)
    for b in (7, 15, 23): s.gliss('xyl', b * 4 + 2, 2, 75, 99, 80)
    return s


@cue()
def villain():
    s = Score(88, 16); a, b = H(VAIN_C), H(VAIN2_C)
    s.bass('cb', a + b, 0, ((0, 1.5, 0), (1.5, .5, 0), (2, 2, 0)), 90, 33); s.pad('trem', a + b, 0, 55, 50)
    s.mel('tbn', 0, T(VAIN), 95, -12); s.mel('bsn', 0, T(VAIN), 85, -12)
    s.mel('horn', 32, T(VAIN2), 95, -12); s.pad('ch', b, 8, 65, 57); s.mel('str', 48, T(rest(VAIN2, 4)), 80)
    timp_hits(s, a + b, 0, 90, 1, (0, 1.5)); s.roll('timp', 60, 4, 45, 40, 110); s.n('odr', 32, 2, 57, 85)
    return s


@cue(-19)
def villain_comic():
    s = Score(104, 16); a, b = H(VAIN_C), H(VAIN2_C)
    s.bass('tuba', a + b, 0, ((0, .5, 0), (2, .5, 'f')), 95, 34); s.comp('pizz', a + b, 0, ((1, .4), (3, .4)), 85)
    s.mel('bsn', 0, T(VAIN), 105, -12, .6); s.mel('cl', 16, T(rest(VAIN, 4)), 75, 0, .6)
    s.mel('mtpt', 32, T(VAIN2), 90, 0, .7); s.mel('bsn', 32, T(VAIN2), 80, -12, .5)
    s.comp('hpsi', b, 8, ((0, .5), (1.5, .5), (2.5, .5)), 55, 60)
    s.drums({WB: '..x...x.', 77: 'x.......'}, 0, 16, 55)
    return s


@cue(-19, .08, .5)
def tavern():
    # A jig in 6/8; one beat here is an eighth note.
    s = Score(336, 32, 6); p = H('Am Am G G Am Am Em Am C C G G Am G Em Am') * 2
    m1 = check('A5:2 E5:1 A5:1 B5:1 C6:1 | B5:1 A5:1 G5:1 E5:3 | G5:2 D5:1 G5:1 A5:1 B5:1 | A5:1 G5:1 E5:1 D5:3 | A5:2 E5:1 A5:1 B5:1 C6:1 | D6:1 C6:1 B5:1 C6:2 A5:1 | B5:1 G5:1 E5:1 G5:1 F#5:1 G5:1 | A5:3 A5:2 r:1', 6)
    m2 = check('E5:2 G5:1 C6:3 | B5:1 C6:1 D6:1 E6:3 | D6:2 B5:1 G5:3 | A5:1 B5:1 A5:1 G5:2 D5:1 | E5:2 A5:1 C6:2 A5:1 | B5:2 G5:1 D5:2 G5:1 | E5:1 G5:1 B5:1 A5:1 G5:1 E5:1 | A5:4 r:2', 6)
    s.bass('up', p, 0, ((0, 2, 0), (3, 2, 'f')), 90, 36); s.comp('gtr', p, 0, ((0, 1.5), (2, 1), (3, 1.5), (5, 1)), 70, 52, .04)
    s.mel('fid', 0, m1, 95, leg=.9); s.mel('rec', 48, m2, 90); s.mel('fid', 96, m1, 90); s.mel('rec', 96, m1, 80); s.mel('acc', 144, m2, 85, -12); s.mel('fid', 144, m2, 85)
    s.comp('acc', p[16:24], 16, ((0, 2), (3, 2)), 50, 55)
    s.drums({41: 'X..x..', 45: '..o..o', TB: 'x.ox.o'}, 0, 32, 70, step=1)
    return s


@cue(-21, .2, .9)
def sorrow():
    s = Score(66, 12); p = H('Bm G D A Bm Em F# Bm G D Em F#')
    m = check('F#5:2 D5:1 C#5:1 | B4:3 D5:1 | F#5:1.5 E5:.5 D5:1 A4:1 | C#5:4 | D5:2 F#5:1 B5:1 | G5:3 E5:1 | F#5:1.5 E5:.5 C#5:1 A#4:1 | B4:4 | B4:2 D5:2 | A4:3 F#4:1 | G4:2 B4:2 | A#4:4', 4)
    s.arp('pno', p, 0, (0, 2, 3, 4, 3, 2, 1, 2), vel=45, lo=47); s.pad('slow', p, 0, 48); s.bass('cb', p, 0, WHOLE, 55)
    s.mel('vc', 0, m, 85, -12); s.mel('ob', 16, ' '.join(m.split('|')[4:8]), 62)
    return s


@cue(-20, .2, .9)
def funeral():
    s = Score(60, 12); p = H('Cm Cm Ab G Cm Fm G Cm Ab Eb Fm G')
    m = check('C5:2 C5:1.5 C5:.5 | C5:2 Eb5:1.5 D5:.5 | C5:3 Ab4:1 | B4:4 | C5:2 Eb5:1 G5:1 | Ab5:3 F5:1 | G5:1.5 F5:.5 D5:1 B4:1 | C5:4 | Eb5:2 C5:2 | Bb4:3 G4:1 | Ab4:2 C5:2 | B4:4', 4)
    s.pad('slow', p, 0, 58, 50); s.bass('cb', p, 0, WHOLE, 75); s.pad('ooh', p, 0, 55, 55)
    s.mel('horn', 0, m, 82, -12); s.mel('eng', 32, rest(m, 8), 75)
    for i in range(12):
        s.n('timp', i * 4, 1, 43 if i % 4 == 3 else 48, 70); s.n('odr', i * 4 + 2, .5, 38, 40); s.n('odr', i * 4 + 2.75, .5, 38, 35); s.n('odr', i * 4 + 3, .5, 38, 45)
    s.n('bells', 0, 4, 60, 60); s.n('bells', 32, 4, 60, 55)
    return s


@cue(-21, .18)
def tender():
    s = Score(72, 16); a, b = H(HOME_C, -2), H(ARTIE_C, -2)
    for p, o in ((a, 0), (b, 8)):
        s.arp('pno', p, o, (0, 2, 3, 4, 5, 4, 3, 2), vel=45, lo=48); s.pad('slow', p, o, 42); s.bass('vc', p, o, WHOLE, 50, 40)
    s.mel('cl', 0, T(HOME, -2), 72); s.mel('fl', 32, T(ARTIE, -2), 72); s.mel('vln', 48, T(rest(ARTIE, 4), -2), 55, -12)
    return s


@cue(-19, .18)
def farewell():
    s = Score(76, 16); a, b = H(QUEST_C, -2), H(QUEST2_C, -2)
    s.pad('slow', a + b, 0, 55); s.bass('cb', a + b, 0, WHOLE, 70); s.arp('harp', a + b, 0, vel=50)
    s.mel('horn', 0, T(QUEST, -2), 85, -12); s.mel('str', 32, T(QUEST2, -2), 88); s.mel('vc', 32, T(QUEST2, -2), 75, -12)
    s.pad('ooh', b, 8, 50, 60); timp_hits(s, b, 8, 60, 4)
    return s


@cue()
def voyage():
    s = Score(112, 16); a, b = H(QUEST_C, 3), H(QUEST2_C, 3)
    s.bass('cb', a + b, 0, ((0, 1.5, 0), (1.5, .5, 0), (2, 1, 'f'), (3, 1, 0)), 85); s.arp('str', a + b, 0, (0, 1, 2, 3, 2, 1, 2, 1), vel=62, lo=55, ring=.9)
    s.arp('harp', a + b, 0, (0, 2, 4, 5, 6, 5, 4, 2), .5, 55, 60)
    s.mel('horn', 0, T(QUEST, 3), 100, -12); s.mel('fl', 0, T(QUEST, 3), 70)
    s.mel('vln', 32, T(QUEST2, 3), 95); s.mel('tpt', 48, T(rest(QUEST2, 4), 3), 80, -12); s.pad('slow', b, 8, 60)
    timp_hits(s, a + b, 0, 85, 1, (0, 2)); s.drums({38: 'x..ox.o.'}, 0, 16, 55, 'odr'); crash(s, (0, 8), 85, 'odr')
    return s


@cue(-19, .22, .9)
def nightmare():
    # The home tune, soured, on a music box over uneasy strings.
    s = Score(92, 16); m = minor(T(HOME), 'D'); p = H('Dm Gm Gm A Gm,Dm A7 Dm,A Dm')
    s.pad('trem', p * 2, 0, 55, 50); s.bass('cb', p * 2, 0, WHOLE, 80, 33)
    s.mel('box', 0, m, 95); s.mel('cel', 32, m, 85); s.mel('cl', 32, m, 70, -12)
    s.arp('pizz', p, 8, (0, None, 1, None, 2, None, 1, None), vel=75, lo=45); s.pad('ch', p, 8, 50, 60)
    for i in range(16): s.n('taiko', i * 4, 1, 40, 70); s.n('taiko', i * 4 + .75, 1, 40, 50)
    for i in (3, 7, 11, 15): s.mel('fl', i * 4 + 2, [(85, .25), (86, .25)] * 4, 55)
    return s


@cue(-19, .1)
def school():
    s = Score(116, 16); k = -2; p = H(MIS_C, k) + H(ARTIE_C, k)
    s.bass('up', p, 0, ((0, 1, 0), (1.5, .5, 0), (2, 1, 'f'), (3, 1, 'o')), 90, 36, .8); s.comp('mar', p, 0, ((.5, .4), (1.5, .4), (2.5, .4), (3.5, .4)), 70, 60)
    s.mel('pizz', 0, T(MIS, k), 110); s.mel('fl', 0, T(MIS, k), 70, 12, .5)
    s.mel('cl', 32, T(ARTIE, k), 88, 0, .8); s.mel('glock', 32, T(ARTIE, k), 50, 12); s.pad('slow', p[8:], 8, 40)
    s.drums({K: 'x...x...', 37: '..x...x.', 70: 'xoxoxoxo'}, 0, 16, 65)
    return s


@cue(-18, .06, .6)
def pep():
    s = Score(132, 16); k = -4; a, b = H(QUEST_C, k), H(HOME_C, k)
    s.bass('tuba', a + b, 0, ((0, 1, 0), (1.5, .5, 0), (2, 1, 'f'), (3, 1, 0)), 100, 34, .7); s.comp('brass', a + b, 0, ((0, .5), (1.5, .5), (3, .5)), 75, 55)
    s.mel('tpt', 0, T(QUEST, k), 105, 0, .85); s.mel('sax', 0, T(QUEST, k), 85, -12, .85)
    s.mel('tpt', 32, T(HOME, k), 105, 0, .85); s.mel('picc', 32, T(HOME, k), 80, 12, .8); s.mel('tbn', 32, T(HOME, k), 90, -12, .8)
    s.drums({K: 'x..xx...', SN: '..x.o.xo', CL: '..x...x.', HH: 'x.x.x.x.'}, 0, 16, 90, fill=4); crash(s, (0, 4, 8, 12))
    return s


@cue()
def joust():
    s = Score(132, 16); k = 1; a, b = H(QUEST_C, k), H(QUEST2_C, k)
    s.bass('vc', a + b, 0, GALLOP, 85, 40, .8); s.bass('cb', a + b, 0, ((0, 1, 0), (2, 1, 0)), 90)
    s.arp('str', a + b, 0, OST, .5, 65, 57, .7)
    s.mel('tpt', 0, T(QUEST, k), 100); s.mel('horn', 0, T(QUEST, k), 95, -12)
    s.mel('horn', 32, T(QUEST2, k), 100, -12); s.mel('vln', 32, T(QUEST2, k), 90); s.comp('brass', b, 8, ((0, .75), (1.5, .5), (2, 1)), 70, 52)
    s.drums({38: 'x.xxx.xx', 36: 'x...x...'}, 0, 16, 70, 'odr'); crash(s, (0, 8), 90, 'odr'); timp_hits(s, a + b, 0, 90, 2, (0, 2))
    return s


@cue(-20)
def princess():
    s = Score(132, 24, 3); p = H('F F Dm Dm Bb C F C Am Dm Gm C Bb Gm C C F A7 Dm Bb Gm C F C')
    m = check('A5:2 C6:1 | F6:3 | E6:1 D6:1 A5:1 | F5:3 | D6:2 Bb5:1 | G5:2 E5:1 | F5:1 A5:1 C6:1 | G5:3 | C6:2 E6:1 | D6:3 | Bb5:1 A5:1 G5:1 | E5:3 | F5:1 Bb5:1 D6:1 | D6:2 Bb5:1 | C6:1 Bb5:1 G5:1 | E5:2 r:1 | A5:2 C6:1 | C#6:2 E6:1 | F6:2 D6:1 | D6:3 | Bb5:1.5 A5:.5 G5:1 | E5:1 G5:1 Bb5:1 | A5:3 | G5:2 r:1', 3)
    s.bass('pizz', p, 0, ((0, 1, 0),), 95, 38); s.comp('pizz', p, 0, ((1, .5), (2, .5)), 70, 57); s.pad('slow', p, 0, 42)
    s.arp('harp', p, 0, (0, 1, 2, 3, 4, 5), .5, 50, 55)
    s.mel('fl', 0, m, 85); s.mel('glock', 0, first(m, 8), 50); s.mel('ob', 24, ' '.join(m.split('|')[8:16]), 60, -12); s.mel('vln', 48, rest(m, 16), 70)
    return s


@cue()
def invasion():
    s = Score(138, 16); a, b = H(VAIN_C, 2), H(VAIN2_C, 2)
    s.bass('vc', a + b, 0, DRIVE, 90, 38, .7); s.bass('cb', a + b, 0, ((0, 1.5, 0), (1.5, 1.5, 0), (3, 1, 0)), 95, 33)
    s.arp('str', a + b, 0, (0, 0, 2, 0, 1, 0, 2, 1), .5, 70, 55, .6)
    s.mel('tbn', 0, T(VAIN, 2), 105, -12); s.mel('horn', 0, T(VAIN, 2), 100, -12)
    s.mel('brass', 32, T(VAIN2, 2), 100, -12); s.pad('ch', b, 8, 75, 58)
    for i in range(16):
        for t, v in ((0, 110), (.75, 80), (1.5, 95), (2.5, 85), (3, 100), (3.5, 90)): s.n('taiko', i * 4 + t, .5, 41, v)
    s.drums({38: '..x...xx'}, 0, 16, 75, 'odr'); crash(s, (0, 8), 95, 'odr')
    return s


@cue(-21, .22, .9)
def memory():
    s = Score(80, 16); a = H(HOME_C, 5); b = H(ARTIE_C, 5)
    s.arp('harp', a + b, 0, (0, 1, 2, 4, 3, 2, 1, 2), vel=48, lo=55); s.pad('warm', a + b, 0, 50); s.pad('slow', b, 8, 42)
    s.mel('box', 0, T(HOME, 5), 85); s.mel('cel', 32, T(ARTIE, 5), 80); s.mel('fl', 32, T(ARTIE, 5), 55)
    return s


@cue(-20, .1)
def sneak():
    s = Score(100, 16); p = H(SNEAK_C) * 2
    s.bass('pizz', p, 0, ((0, .4, 0), (1, .4, 't'), (2, .4, 'f'), (3, .4, 't')), 100, 38)
    s.mel('bsn', 0, T(SNEAK), 100, 0, .5); s.mel('cl', 32, T(SNEAK), 85, 12, .5); s.mel('pizz', 32, T(SNEAK), 90, 12)
    s.pad('trem', p[8:], 8, 35, 60)
    s.drums({37: '..x...x.', WB: '.....o..', 42: 'o.o.o.o.'}, 0, 16, 55)
    for i in (1, 3, 9, 11): s.n('timp', i * 4 + 2, 1, 45, 60); s.n('timp', i * 4 + 3, 1, 45, 75)
    return s


@cue()
def storm():
    s = Score(132, 16); p = H('Cm Cm Ab G Cm Cm Fm G Ab Bb Eb G Fm G Cm G')
    m = check('C5:3 Eb5:1 | G5:4 | Ab5:2 G5:1 F5:1 | D5:4 | C5:3 Eb5:1 | G5:2 C6:2 | Ab5:2 F5:2 | G5:4 | C6:3 Bb5:1 | Bb5:2 F5:2 | G5:3 Bb5:1 | B5:4 | Ab5:2 F5:2 | G5:2 D5:2 | Eb5:2 C5:2 | D5:4', 4)
    s.arp('str', p, 0, (0, 1, 2, 3, 4, 3, 2, 1), .25, 65, 55, 1); s.bass('vc', p, 0, DRIVE, 90, 38, .8); s.bass('cb', p, 0, HALF, 95, 31)
    s.mel('horn', 0, m, 105, -12); s.mel('tbn', 0, m, 95, -12); s.pad('ch', p[8:], 8, 75, 58); s.mel('tpt', 32, rest(m, 8), 85, -12)
    for i in range(16):
        s.roll('timp', i * 4, 1, 43, 60, 100); s.n('taiko', i * 4 + 2, 1, 40, 105); s.n('taiko', i * 4 + 3, 1, 40, 90)
    crash(s, (0, 4, 8, 12), 90, 'odr')
    return s


@cue(-20, .16)
def woods():
    s = Score(96, 16); p = H('Em D C D Em G Am B Em D C G Am Em C B')
    m = check('E5:1.5 G5:.5 B5:2 | A5:1 F#5:1 D5:2 | E5:1 G5:1 C6:1.5 B5:.5 | A5:4 | B5:1.5 A5:.5 G5:1 E5:1 | D5:1 G5:1 B5:2 | C6:1.5 B5:.5 A5:1 E5:1 | F#5:4 | r:4 | r:4 | G5:2 E5:2 | D5:4 | C5:1 E5:1 A5:2 | G5:4 | E5:1 G5:1 E5:1 C5:1 | D#5:4', 4)
    s.arp('gtr', p, 0, (0, 2, 3, 4, 2, 3, 1, 2), vel=62, lo=48); s.pad('slow', p, 0, 42); s.bass('vc', p, 0, HALF, 55, 40)
    s.mel('fl', 0, m, 82); s.mel('ob', 48, rest(m, 12), 60, -12); s.arp('mar', p[8:], 8, (0, None, 2, 1, None, 2, None, 1), vel=50, lo=60)
    s.drums({64: 'x..o..x.', 63: '....x..o', 70: 'o.o.o.o.'}, 0, 16, 55)
    return s


@cue(-20, .25, .95)
def mystic():
    s = Score(72, 12); p = H('D C D C Bm G D C Bb C D D')
    m = check('A5:2 F#5:1 E5:1 | E5:3 G5:1 | F#5:1.5 A5:.5 D6:2 | C6:4 | B5:2 A5:1 F#5:1 | G5:4 | F#5:1 A5:1 E5:2 | E5:4 | D5:2 F5:2 | E5:2 G5:2 | F#5:4 | r:4', 4)
    s.pad('ooh', p, 0, 60); s.pad('halo', p, 0, 50, 50); s.bass('cb', p, 0, WHOLE, 60)
    s.arp('cel', p, 0, (0, 2, 4, 5, 7, 5, 4, 2), .5, 50, 62); s.mel('pan', 0, m, 80)
    for i in range(0, 12, 2): s.gliss('harp', i * 4 + 3, 1, 62, 86, 50, (0, 2, 4, 6, 7, 9, 11))
    return s


@cue(-21, .12)
def campfire():
    s = Score(80, 16); k = 5; a, b = H(ARTIE_C, k - 12), H(HOME_C, k - 12)
    s.arp('gtr', a + b, 0, (0, 2, 3, 4, 3, 2, 3, 2), vel=65, lo=48, ring=3); s.bass('up', a + b, 0, HALF, 60, 36)
    s.mel('cl', 0, T(ARTIE, k - 12), 72); s.mel('rec', 32, T(HOME, k - 12), 70, 12); s.pad('slow', b, 8, 38)
    return s


@cue()
def pirates():
    s = Score(138, 24); p = H('Dm Dm C C Dm Dm A A F C Dm A Bb C A Dm Dm C Bb A Dm Gm A Dm')
    m1 = check('D5:1 D5:.5 E5:.5 F5:1 D5:1 | A5:1.5 G5:.5 F5:1 E5:1 | E5:1 E5:.5 F5:.5 G5:1 E5:1 | C6:2 G5:2 | D5:1 D5:.5 E5:.5 F5:1 A5:1 | D6:1.5 C6:.5 A5:2 | C#6:1 A5:1 E5:1 G5:1 | A5:3 r:1', 4)
    m2 = check('A5:1.5 A5:.5 C6:1 A5:1 | G5:1.5 G5:.5 E5:2 | F5:1 E5:1 D5:1 F5:1 | E5:3 r:1 | D6:1.5 C6:.5 Bb5:1 D6:1 | C6:1.5 Bb5:.5 G5:2 | A5:1 C#6:1 E6:1 C#6:1 | D6:3 r:1', 4)
    m3 = check('F5:2 E5:1 D5:1 | E5:2 G5:2 | F5:2 D5:2 | C#5:2 E5:2 | F5:1 A5:1 D6:2 | Bb5:2 G5:2 | A5:1 G5:1 E5:1 C#5:1 | D5:2 r:2', 4)
    s.bass('vc', p, 0, ((0, .75, 0), (.75, .75, 0), (1.5, .5, 'f'), (2, .75, 0), (2.75, .75, 0), (3.5, .5, 'f')), 95, 38, .8)
    s.bass('cb', p, 0, ((0, 1.5, 0), (1.5, 1.5, 0), (3, 1, 0)), 95, 33)
    s.comp('acc', p, 0, ((0, .5), (1.5, .5), (3, .5)), 70, 55); s.arp('str', p, 0, OST, .5, 62, 57, .6)
    s.mel('fid', 0, m1, 100); s.mel('horn', 0, m1, 85, -12)
    s.mel('tpt', 32, m2, 95, -12); s.mel('fid', 32, m2, 90)
    s.mel('acc', 64, m3, 95); s.mel('tbn', 64, m3, 90, -12); s.mel('rec', 80, rest(m3, 4), 80, 12)
    s.drums({K: 'X..x..x.', SN: '..x...x.', 43: 'x..x..x.', TB: 'xoxoxoxo'}, 0, 24, 85, fill=8); crash(s, (0, 8, 16))
    return s


def groove(s, bars, b0=0, vel=90, busy=False):
    s.drums({K: 'X..x..x.' if not busy else 'X..xX.x.', SN: '..X...X.', CL: '..x...x.', HH: 'xoxoxoxo'}, b0, bars, vel, fill=4)


@cue(-18, .06, .5)
def brawl():
    s = Score(132, 24); k = 2; m = minor(T(HOME, k), 'E'); p = H('Em C,Em Am B C,Em B7 Em,B Em')
    riff = H('Em Em C D Em Em C B')
    s.bass('ebass', riff + p + riff, 0, ((0, .75, 0), (.75, .75, 0), (1.5, .5, 'o'), (2, .5, 0), (2.5, .5, 'v'), (3, .5, 'o'), (3.5, .5, 'f')), 100, 33, .8)
    s.comp('od', riff + p + riff, 0, ((0, .75), (.75, .75), (1.5, .5), (2.5, .5), (3, .75)), 80, 52)
    r = check('E5:.5 r:.5 E5:.5 G5:.5 A5:.75 Bb5:.25 B5:1 | D6:.5 B5:.5 A5:.5 G5:.5 E5:1 r:1 | E5:.5 r:.5 E5:.5 G5:.5 C6:1 G5:1 | F#5:.5 A5:.5 D6:1 A5:1 r:1 | E5:.5 r:.5 E5:.5 G5:.5 A5:.75 Bb5:.25 B5:1 | D6:.5 E6:.5 D6:.5 B5:.5 G5:1 E5:1 | G5:.75 G5:.75 E5:.5 G5:1 C6:1 | B5:1 A5:.5 F#5:.5 D#5:1 r:1', 4)
    s.mel('brass', 0, r, 100, leg=.8); s.mel('fid', 32, m, 100); s.mel('brass', 48, rest_l(m, 16), 85, -12)
    s.mel('brass', 64, r, 100, leg=.8); s.mel('sax', 64, r, 90, -12, .8)
    groove(s, 24); crash(s, (0, 8, 16))
    return s


def rest_l(m, beats):
    t, out = 0, []
    for p, d in m:
        if t >= beats - 1e-6: out.append((p, d))
        t += d
    return out


@cue(-17.5, .08, .6)
def brawl_big():
    s = Score(140, 24); k = 2
    q = minor(T(QUEST, k), 'E'); p = H('Em C,Em G D Em D,C Am,D Em'); v = H(VAIN_C, k); w = H(VAIN2_C, k)
    allp = p + v + w
    s.bass('ebass', allp, 0, DRIVE, 100, 33, .8); s.comp('dist', allp, 0, ((0, 1.5), (1.5, 1.5), (3, 1)), 85, 50)
    s.arp('str', allp, 0, (0, 2, 3, 2, 1, 2, 3, 4), .5, 72, 57, .7); s.pad('ch', w, 16, 75, 58)
    s.mel('brass', 0, q, 105, -12); s.mel('tpt', 0, q, 90)
    s.mel('str', 32, T(VAIN, k), 105); s.mel('horn', 32, T(VAIN, k), 100, -12)
    s.mel('brass', 64, T(VAIN2, k), 105, -12); s.mel('vln', 64, T(VAIN2, k), 95)
    groove(s, 24, 0, 95, True); crash(s, (0, 4, 8, 12, 16, 20))
    for i in range(24): s.n('taiko', i * 4, 1, 40, 100); s.n('taiko', i * 4 + 1.5, 1, 40, 85)
    return s


@cue(-17.5)
def boss():
    s = Score(140, 24); k = -2; a, b = H(VAIN_C, k), H(VAIN2_C, k); c = H('Cm Db Cm Db Ab Bb G G')
    allp = a + b + c
    s.bass('vc', allp, 0, tuple((i * .25, .25, 12 if i % 4 == 2 else 0) for i in range(16)), 85, 36, .8); s.bass('cb', allp, 0, ((0, 1.5, 0), (1.5, 1.5, 0), (3, 1, 0)), 100, 31)
    s.arp('str', allp, 0, (0, 1, 2, 1, 3, 2, 1, 2), .25, 62, 60, .8)
    s.mel('brass', 0, T(VAIN, k), 108, -12); s.mel('tpt', 0, T(VAIN, k), 90)
    s.mel('ch', 32, T(VAIN2, k), 105, -12); s.mel('horn', 32, T(VAIN2, k), 105, -12); s.mel('tpt', 48, T(rest(VAIN2, 4), k), 90)
    s.pad('ch', c, 16, 85, 55); s.comp('brass', c, 16, ((0, .5), (.75, .5), (1.5, 1), (3, .5)), 100, 48)
    for i in range(24):
        for t, v in ((0, 115), (.75, 90), (1.5, 105), (2, 100), (2.75, 90), (3.5, 100)): s.n('taiko', i * 4 + t, .5, 40, v)
    s.drums({38: '..X..o.X'}, 0, 24, 85, 'odr', fill=4); crash(s, (0, 8, 16, 20), 100, 'odr'); timp_hits(s, allp, 0, 100, 2)
    return s


@cue()
def heroic():
    s = Score(120, 16); a, b = H(QUEST_C), H(ARTIE_C)
    s.bass('vc', a + b, 0, DRIVE, 85, 38, .75); s.bass('cb', a + b, 0, HALF, 95, 33); s.arp('str', a + b, 0, (0, 2, 3, 2, 4, 3, 2, 1), .5, 65, 57, .8)
    s.mel('horn', 0, T(QUEST), 108, -12); s.mel('tpt', 16, T(rest(QUEST, 4)), 92)
    s.mel('vln', 32, T(ARTIE), 100); s.mel('tpt', 32, T(ARTIE), 88, -12); s.pad('brass', b, 8, 62, 50); s.pad('ch', b, 8, 60, 58)
    s.drums({38: 'x.oxx.oo', 36: 'x...x...'}, 0, 16, 75, 'odr', fill=8); crash(s, (0, 8), 95, 'odr'); timp_hits(s, a + b, 0, 95, 1, (0, 2.5))
    return s


@cue(-18.5, .08, .6)
def heist():
    s = Score(116, 16, swing=.14); k = 3; p = H(SNEAK_C, k) * 2
    s.walk('up', p, 0, 100, 33); s.comp('vib', p, 0, ((0, .5), (1.5, .5), (3, .4)), 60, 58)
    s.mel('bsax', 0, T(SNEAK, k), 100, 0, .7); s.mel('pizz', 0, T(SNEAK, k), 85, 12)
    s.mel('mtpt', 32, T(SNEAK, k), 95, 12, .7); s.mel('fl', 32, T(SNEAK, k), 75, 12, .6); s.comp('brass', p[8:], 8, ((3.5, .4),), 75, 55)
    s.drums({K: 'x..x..x.', 37: '..x...x.', RD: 'x.xxx.xx', 60: '...o.o..', 61: '......xo'}, 0, 16, 75, fill=8)
    return s


@cue(-19, .2, .9)
def betrayal():
    s = Score(76, 12); p = H('Dm Dm Gm A Dm Bb,Gm Dm,A Dm F Gm Dm,Bb A')
    s.pad('trem', p, 0, 62, 50); s.bass('cb', p, 0, WHOLE, 90, 31); s.pad('ch', p[4:], 4, 60, 55)
    s.mel('horn', 0, T(first(VAIN, 4)), 85, -12); s.mel('vc', 16, T(rest(VAIN, 4)), 90, -12)
    s.mel('tbn', 32, T(rest(VAIN2, 4)), 90, -12); s.mel('eng', 32, T(rest(VAIN2, 4)), 70)
    for i in range(12):
        s.n('timp', i * 4, 1, 38, 85); s.n('timp', i * 4 + .5, 1, 38, 60)
        if i % 4 == 3: s.roll('timp', i * 4 + 2, 2, 45, 40, 105)
    s.n('hit', 16, 1, 50, 90); s.n('hit', 32, 1, 46, 90)
    return s


@cue(-18, .1, .7)
def showtune():
    s = Score(120, 16, swing=.12); p = H('C A7 Dm7 G7 C A7 D7 G7 F Fm C A7 D7 G7 C G7')
    m = check('G5:.5 E5:.5 G5:1 C6:1.5 B5:.5 | A5:1 G5:.5 E5:.5 C#5:2 | D5:.5 F5:.5 A5:1 C6:1 A5:1 | B5:1.5 A5:.5 G5:1 r:1 | G5:.5 E5:.5 G5:1 E6:1.5 D6:.5 | C#6:1 A5:1 G5:1 E5:1 | F#5:.5 A5:.5 C6:1 A5:1 F#5:1 | G5:.5 A5:.5 B5:.5 D6:.5 r:2 | C6:1.5 A5:.5 F5:1 A5:1 | Ab5:3 F5:1 | G5:.5 E5:.5 G5:1 C6:2 | A5:3 r:1 | F#5:1 A5:1 C6:1 A5:1 | B5:1 D6:1 B5:1 G5:1 | C6:3 r:1 | G5:.5 r:.5 G5:.5 r:.5 A5:.5 r:.5 B5:1', 4)
    s.walk('up', p, 0, 95, 36); s.comp('pno', p, 0, ((0, .5), (1.5, .5), (2.5, .5), (3.5, .4)), 70, 57)
    s.mel('tpt', 0, m, 98, leg=.85); s.mel('sax', 32, rest(m, 8), 90, -12, .85); s.mel('xyl', 0, first(m, 8), 65, 12)
    s.comp('brass', p, 0, ((1.5, .4), (3.5, .4)), 72, 55); s.pad('str', p[8:], 8, 55, 60)
    s.drums({K: 'x...x...', SN: '..x...xo', RD: 'x.xxx.xx'}, 0, 16, 75, fill=4); crash(s, (0, 8))
    return s


@cue()
def showdown():
    s = Score(132, 16); a = H(VAIN_C); b = H('Dm Bb,Dm F C Dm C,Bb Gm,C Dm')
    q = minor(T(QUEST), 'D')
    s.bass('vc', a + b, 0, GALLOP, 88, 38, .8); s.bass('cb', a + b, 0, HALF, 95, 33); s.arp('str', a + b, 0, OST, .5, 68, 57, .7)
    s.mel('tbn', 0, T(VAIN), 105, -12); s.mel('tpt', 16, T(rest(VAIN, 4)), 92)
    s.mel('horn', 32, q, 110, -12); s.mel('vln', 32, q, 95); s.pad('ch', b, 8, 70, 57)
    for i in range(16):
        for t, v in ((0, 110), (1.5, 90), (2, 100), (3, 95), (3.5, 85)): s.n('taiko', i * 4 + t, .5, 41, v)
    s.drums({38: 'x.ox..x.'}, 0, 16, 75, 'odr', fill=4); crash(s, (0, 8), 95, 'odr')
    return s


@cue(-17.5, .16)
def triumph():
    s = Score(112, 16); a, b = H(ARTIE_C), H(HOME_C)
    s.bass('cb', a + b, 0, HALF, 95, 33); s.bass('tuba', a + b, 0, HALF, 80, 34); s.pad('str', a + b, 0, 70, 55); s.pad('ch', a + b, 0, 65, 60)
    s.arp('harp', a + b, 0, (0, 1, 2, 3, 4, 5, 6, 7), .5, 60, 55)
    s.mel('tpt', 0, T(ARTIE), 100); s.mel('horn', 0, T(ARTIE), 105, -12)
    s.mel('vln', 32, T(HOME), 100, 12); s.mel('brass', 32, T(HOME), 95); s.mel('glock', 32, T(HOME), 65, 12)
    s.comp('tbn', a + b, 0, ((0, 1.5), (1.5, .5), (2, 2)), 70, 48)
    timp_hits(s, a + b, 0, 95, 1, (0, 2)); s.roll('timp', 60, 4, 45, 50, 115); s.drums({38: 'x..ox.o.'}, 0, 16, 65, 'odr'); crash(s, (0, 4, 8, 12), 95, 'odr')
    return s


@cue(-22, .18)
def lullaby():
    s = Score(84, 16, 3); p = H('F Bb F C Dm Bb C F F Am Bb F Gm C F F')
    m = check('A5:2 C6:1 | D6:2 Bb5:1 | A5:1 G5:1 F5:1 | G5:3 | F5:2 A5:1 | Bb5:2 D6:1 | C6:1 Bb5:1 G5:1 | F5:3 | C6:2 A5:1 | C6:2 E5:1 | D5:1 F5:1 Bb5:1 | A5:3 | G5:2 Bb5:1 | A5:1.5 G5:.5 E5:1 | F5:3 | r:3', 3)
    s.arp('harp', p, 0, (0, 2, 3, 4, 3, 2), .5, 50, 50); s.pad('slow', p, 0, 38); s.mel('box', 0, m, 85); s.mel('fl', 24, rest(m, 8), 55, -12)
    return s


@cue(-18, .06, .5)
def party():
    s = Score(120, 16); k = 5; a, b = H(HOME_C, k), H(QUEST_C, k)
    s.bass('ebass', a + b, 0, ((0, .75, 0), (.75, .25, 0), (1.5, .5, 'o'), (2, .75, 0), (3, .5, 'f'), (3.5, .5, 'o')), 100, 33, .85)
    s.comp('clean', a + b, 0, ((.5, .3), (1.5, .3), (2.5, .3), (3.5, .3)), 80, 57); s.comp('steel', a + b, 0, ((0, 1), (1, .5), (1.5, 1), (2.5, .5), (3, 1)), 70, 52, .02)
    s.mel('brass', 0, T(HOME, k - 12), 100, 12, .8); s.mel('fid', 0, T(HOME, k), 80)
    s.mel('sax', 32, T(QUEST, k - 12), 100); s.mel('whis', 32, T(QUEST, k - 12), 70, 12); s.comp('brass', b, 8, ((0, .5), (1.5, .5)), 75, 57)
    s.drums({K: 'x...x.x.', SN: '..x...x.', CL: '..x...x.', HH: 'xoxoxoxo', TB: '..x...x.'}, 0, 16, 85, fill=8); crash(s, (0, 8))
    return s


# Tonic of each cue's (relative) major key, so that effects in the game can be tuned to it.
KEYS = dict(title='D', fairytale='F', royal='G', pomp='Bb', mischief='D', chaos='Eb', villain='F', villain_comic='F', tavern='C', sorrow='D', funeral='Eb', tender='C', farewell='C', voyage='F',
            nightmare='F', school='C', pep='Bb', joust='Eb', princess='F', invasion='G', memory='G', sneak='F', storm='Eb', woods='G', mystic='D', campfire='G', pirates='F', brawl='G', brawl_big='G',
            boss='Eb', heroic='D', heist='Ab', betrayal='F', showtune='C', showdown='F', triumph='D', lullaby='F', party='G')


def render(name):
    f, lufs, wet, room = CUES[name]; s = f()
    a = O.hall(s.render(name, loops=1, tail=4, room=room), 2.2, wet)
    n = int(round(s.sec * SR)); seg = a[:n].copy(); tail = a[n:n + n]; seg[:len(tail)] += tail
    pad = 2 * SR
    seg = O.master(np.concatenate([seg[-pad:], seg, seg[:pad]]), lufs)[pad:pad + n]
    h = SR // 2
    O.mp3(f'{GAME}/assets/audio/music/{name}.mp3', np.concatenate([seg[-h:], seg, seg[:h]]), 64)
    print(name, round(n / SR, 1), flush=True)
    return name, [round(n / SR, 4), s.bpm, (O.pc(KEYS[name]) - 2 + 6) % 12 - 6]


if __name__ == '__main__':
    names = sys.argv[1:] or list(CUES)
    idx = f'{GAME}/audio/score.js'; have = {}
    if os.path.exists(idx): have = json.loads(open(idx).read().split('=', 1)[1].strip().rstrip(';'))
    with ProcessPoolExecutor(3) as ex: have.update(dict(ex.map(render, names)))
    open(idx, 'w').write('// Generated by tests/shrek-the-third/audio/music.py. cue: [loop seconds, bpm, semitones from D]. Each file has 0.5 s of padding at both ends.\nexport const SCORE = ' + json.dumps(have, indent=0).replace('\n', ' ').replace('{ ', '{').replace(' }', '}') + ';\n')
