"""The score. Every melody here was written for this game.

Three tunes run through it: the ogre's theme (a rising sixth and a shrug), the love theme,
and Farquaad's strutting little march. Each function builds one looping cue; parts with layer=1
come in as the energy of a scene rises.
"""
from score import Cue

CUES = {}
def cue(f): CUES[f.__name__.rstrip('_')] = f; return f

# The ogre's theme, in D. 8 bars of 4/4.
HERO = 'd4:.75 f#4:.25 a4:1 b4:1.5 a4:.5 | f#4:1 e4:.5 d4:.5 e4:2 | d4:.75 f#4:.25 a4:1 d5:1.5 c#5:.5 | b4:1 a4:.5 f#4:.5 a4:2 | b4:.75 a4:.25 g4:1 e4:1 g4:1 | a4:.75 g4:.25 f#4:1 d4:2 | e4:.5 f#4 g4 b4 a4:1 c#5:1 | d5:3 r:1'
HERO_CH = 'D | Bm A | D G | Em7 A | G | D/F# Bm | Em7 A7 | D'
# The love theme, in F. 8 bars of 4/4.
LOVE = 'c5:1.5 a4:.5 f4:1 g4:1 | a4:3 c5:1 | d5:1.5 c5:.5 a4:1 f4:1 | g4:4 | c5:1.5 a4:.5 f5:1 e5:1 | d5:2 bb4:1 d5:1 | c5:1.5 bb4:.5 a4:1 g4:1 | f4:4'
LOVE_CH = 'F | Dm7 | Bbmaj7 | C7sus4 C | F/A | Bb Gm7 | F/C C7 | F'
# Farquaad's march, in C minor. 4 bars.
LORD = 'c4:.75 c4:.25 eb4:.5 c4 g4:.75 f#4:.25 g4:1 | ab4:.75 g4:.25 f4:.5 eb4 d4:1 g3:1 | c4:.75 c4:.25 eb4:.5 g4 c5:.75 b4:.25 c5:1 | ab4:.5 f4 d4 b3 c4:1 r:1'
LORD_CH = 'Cm | Fm G | Cm Ab | Fm:1 G:1 Cm:2'
# The DuLoc welcome waltz, in C. 8 bars of 3/4 each.
DULOC_A = 'e5:2 g5:1 | c6:2 g5:1 | a5:2 f5:1 | g5:3 | f5:2 d5:1 | b4:2 d5:1 | e5:1 f5:1 e5:1 | c5:3'
DULOC_A_CH = 'C | C | F | C | G7 | G7 | C | C'
DULOC_B = 'g5:2 e5:1 | a5:2 e5:1 | f5:1 a5:1 d6:1 | b5:3 | c6:2 a5:1 | g5:2 e5:1 | d5:1 e5:1 f5:1 | e5:3'
DULOC_B_CH = 'C | Am | Dm | G | F | C/G | G7 | C'


def bars(m, a, b=None): return '|'.join(m.split('|')[a:b])


def strings(c, b0, b1, v=.5, layer=0, db=0, lo=55, hi=76):
    c.pad(c.part('vln', layer=layer, db=db - 3), b0, b1, lo + 7, hi, 2, v)
    c.pad(c.part('vla', layer=layer, db=db - 3), b0, b1, lo - 3, lo + 9, 2, v)
    c.bassline(c.part('vc', layer=layer, db=db - 2), b0, b1, 'R-------', 40, v, leg=1)
    c.bassline(c.part('cb', layer=layer, db=db - 3), b0, b1, 'R-------', 28, v, leg=1)


# ====================================================================== themes
@cue
def title():
    c = Cue('title', 96, 16, key='D'); c.set(HERO_CH + '|' + HERO_CH)
    c.mel(c.part('hn', db=2), 0, HERO, .7, tr=-12)
    c.mel(c.part('cl', db=-4), 4, bars(HERO, 4), .6)
    c.arp(c.part('harp'), 0, 16, '02464202', 50, .55)
    strings(c, 0, 16, .45)
    c.arp(c.part('vln_p', db=-6), 0, 8, '.2.3.2.4', 62, .6)
    c.mel(c.part('vln', db=1), 8, HERO, .8, tr=12); c.mel(c.part('fl', db=-3), 8, HERO, .7, tr=12); c.mel(c.part('tpt', db=-5), 8, HERO, .6)
    c.mel(c.part('glock'), 8, HERO, .5, tr=24)
    c.counter(c.part('hn', db=-3), 8, 16, 55, 67, .65, True)
    c.bassline(c.part('timp'), 8, 16, 'R..RR...', 41, .7)
    c.comp(c.part('tbn', db=-8), 8, 16, 'x-.xx-..', 50, 62, 3, .6)
    d = c.part('perc', db=-6, rev=.4); c.hits(d, 'crash', [8], .6); c.hits(d, 'swell', [8], .6, pre=.9); c.hits(d, 'tri', [9, 11, 13, 15], .5)
    c.drums(d, 8, 16, {'sn': 'x..gx.g.'}, .45, {'sn': 'x.g.xxxx'}, 8)
    return c


@cue
def fairytale():
    c = Cue('fairytale', 84, 16, 3, key='G', hall=2.6, level=-18)
    c.set('G | Em | C | D | G | Bm | Am7 | D7 | C | D/C | Bm | Em | Am7 | D7 | G | D7')
    A = 'd5:1 g5:1.5 a5:.5 | b5:2 g5:1 | e5:1 g5:1 c6:1 | a5:3 | d5:1 g5:1.5 b5:.5 | d6:2 b5:1 | c6:1 a5:1 e5:1 | f#5:2 r:1'
    B = 'e5:1.5 f#5:.5 g5:1 | a5:2 f#5:1 | d5:1.5 e5:.5 f#5:1 | g5:3 | c6:1 b5:1 a5:1 | f#5:1.5 g5:.5 a5:1 | g5:3 | r:1 a5:.5 b5 c6 a5'
    c.mel(c.part('celesta', db=3), 0, A, .8); c.mel(c.part('fl', db=-4), 0, A, .5)
    c.mel(c.part('ob', db=1), 8, B, .65, tr=-12); c.mel(c.part('celesta', db=-2), 8, B, .6)
    c.arp(c.part('harp'), 0, 16, '024642', 43, .55)
    c.bassline(c.part('vc_p'), 0, 16, 'R..', 40, .7)
    c.pad(c.part('vla', db=-7), 0, 16, 55, 67, 2, .4)
    c.pad(c.part('vln', db=-8), 8, 16, 67, 79, 2, .4)
    c.hits(c.part('perc', db=-10, rev=.5), 'tree', [0, 8], .5)
    return c


@cue
def tender():
    c = Cue('tender', 72, 12, key='F', hall=2.6, level=-19)
    c.set(LOVE_CH + '| Bbmaj7 | Am7 | Gm7 | C7sus4')
    c.mel(c.part('fl', db=1), 0, bars(LOVE, 0, 4), .6)
    c.mel(c.part('solo', db=1), 4, bars(LOVE, 4), .65)
    c.mel(c.part('ob', db=-1), 8, 'a4:2 d5:2 | c5:3 a4:1 | bb4:2 g4:1 d5:1 | c5:4', .6)
    c.arp(c.part('piano', db=-5), 0, 12, '0242', 41, .45)
    c.pad(c.part('vla', db=-8), 0, 12, 53, 65, 2, .4); c.bassline(c.part('vc', db=-6), 0, 12, 'R---', 40, .45, leg=1)
    c.pad(c.part('vln', db=-10), 4, 12, 67, 79, 2, .4)
    c.arp(c.part('harp', db=-8), 4, 12, '0.2.4.6.', 53, .5)
    return c


@cue
def longing():
    c = Cue('longing', 70, 12, key='D', mode='min', hall=2.8, level=-19)
    c.set('Dm | Bb | F | C | Dm | Gm | Bb | A | Bb | F/A | Gm | A7sus4 A')
    c.mel(c.part('vc', db=3), 0, 'a3:1.5 f3:.5 d4:2 | d4:1.5 c4:.5 bb3:2 | a3:1 c4:1 f4:1.5 e4:.5 | e4:4', .7)
    c.mel(c.part('cl', db=1), 4, 'f4:1.5 e4:.5 d4:1 a4:1 | bb4:3 a4:1 | g4:1 f4:1 d4:1 f4:1 | e4:4', .65)
    c.mel(c.part('solo', db=0), 8, 'd5:2 f5:2 | e5:1.5 d5:.5 c5:2 | bb4:2 d5:1 g5:1 | e5:4', .6)
    c.arp(c.part('piano', db=-6), 0, 12, '0.2.4.2.', 45, .4)
    c.pad(c.part('vla', db=-9), 0, 12, 53, 65, 3, .4); c.bassline(c.part('cb', db=-8), 0, 12, 'R---', 28, .45, leg=1)
    c.pad(c.part('ooh', db=-8), 8, 12, 57, 69, 3, .5)
    return c


@cue
def sorrow():
    c = Cue('sorrow', 60, 10, key='A', mode='min', hall=3.0, level=-20)
    c.set('Am | F | C/E | E | Am | Dm | F | E7 | F | E')
    # the love theme, turned minor and left unfinished
    c.mel(c.part('ob', db=0), 0, 'e5:1.5 c5:.5 a4:1 b4:1 | c5:3 r:1 | g4:1.5 e4:.5 c5:1 b4:1 | b4:3 r:1', .55)
    c.mel(c.part('vc', db=2), 4, 'e4:1.5 c4:.5 a3:1 b3:1 | d4:3 f4:1 | e4:1.5 d4:.5 c4:1 a3:1 | g#3:4 | a3:4 | b3:3 r:1', .6)
    c.comp(c.part('piano', db=-6), 0, 10, 'x---o---', 52, 67, 3, .35, leg=1, strum=.03)
    c.bassline(c.part('piano', db=-6), 0, 10, 'R---', 33, .4, leg=1)
    c.pad(c.part('vla', db=-11), 4, 10, 52, 64, 2, .35); c.bassline(c.part('cb', db=-10), 4, 10, 'R---', 28, .4, leg=1)
    return c


@cue
def resolve():
    c = Cue('resolve', 84, 12, key='D', hall=2.4)
    c.set('Bm | G | D | A | ' + HERO_CH)
    c.arp(c.part('vc_s'), 0, 12, '02020202', 43, .6); c.arp(c.part('vla_s', db=-4), 4, 12, '12121212', 55, .6)
    c.bassline(c.part('cb', db=-3), 0, 12, 'R---', 28, .6, leg=1)
    c.mel(c.part('hn', db=1), 0, 'f#3:2 b3:2 | d4:3 b3:1 | a3:2 d4:2 | e4:4', .6)
    c.mel(c.part('hn', db=2), 4, HERO, .8, tr=-12); c.mel(c.part('tbn', db=-5), 8, bars(HERO, 4), .7, tr=-12)
    c.pad(c.part('vln', db=-6), 4, 12, 66, 81, 2, .55, swell=.3)
    c.bassline(c.part('timp'), 0, 12, 'R.......|R.....RR', 41, .65)
    c.pad(c.part('choir', layer=1, db=-2), 0, 12, 57, 72, 3, .7)
    c.mel(c.part('tpt', layer=1, db=-3), 4, HERO, .75)
    d = c.part('perc', layer=1, db=-5, rev=.35); c.drums(d, 0, 12, {'taiko': 'x..x..x.', 'sn': 'g.g.x.gg'}, .7); c.hits(d, 'crash', [4], .6)
    return c


@cue
def triumph():
    c = Cue('triumph', 116, 16, key='Eb', hall=2.3)
    c.set('Eb | Cm Ab | Eb Ab | Fm7 Bb | Ab | Eb/G Cm | Fm7 Bb7 | Eb | Ab | Bb | Gm | Cm | Ab | Fm7 | Bb7sus4 | Bb7')
    c.mel(c.part('tpt', db=2), 0, HERO, .85, tr=1); c.mel(c.part('hn'), 0, HERO, .8, tr=-11); c.mel(c.part('vln', db=-2), 0, HERO, .8, tr=13)
    c.mel(c.part('glock'), 0, HERO, .6, tr=25); c.mel(c.part('fl', db=-4), 0, HERO, .7, tr=13)
    B = 'c5:1.5 eb5:.5 ab5:2 | g5:1 f5:1 d5:2 | d5:1.5 f5:.5 bb5:2 | g5:3 r:1 | ab5:1.5 g5:.5 f5:1 eb5:1 | f5:2 ab5:2 | g5:2 f5:2 | f5:1 d5:1 bb4:1 r:1'
    c.mel(c.part('vln', db=1), 8, B, .8); c.mel(c.part('hn', db=1), 8, B, .8, tr=-12); c.mel(c.part('tpt', db=-6), 12, bars(B, 4), .75, tr=-12)
    c.comp(c.part('tbn', db=-6), 0, 16, 'x..xx.x.', 50, 63, 3, .7)
    c.arp(c.part('vla_s', db=-5), 0, 16, '01210121', 55, .65)
    c.bassline(c.part('tuba', db=-3), 0, 16, 'R.5.R.5.', 31, .7); c.bassline(c.part('vc_s', db=-2), 0, 16, 'RR5RRR5R', 40, .7)
    c.bassline(c.part('timp'), 0, 16, 'R..RR.R.', 41, .75)
    d = c.part('perc', db=-6, rev=.35); c.drums(d, 0, 16, {'sn': 'x.gxx.gx'}, .55, {'sn': 'x.gxxxxx'}); c.hits(d, 'crash', [0, 4, 8, 12], .7)
    return c


@cue
def flight():
    c = Cue('flight', 120, 16, key='E', hall=2.5)
    c.set('E | C#m A | E A | F#m7 B | A | E/G# C#m | F#m7 B7 | E | C | D | Bm | E | C | D | A | B7')
    c.mel(c.part('hn', db=3), 0, HERO, .85, tr=-10); c.mel(c.part('vln', db=0), 0, HERO, .8, tr=14)
    B = 'e5:2 g5:2 | f#5:3 d5:1 | d5:2 f#5:2 | g#5:4 | g5:2 e5:1 g5:1 | a5:3 f#5:1 | e5:2 c#5:2 | d#5:2 f#5:2'
    c.mel(c.part('vln', db=2), 8, B, .85); c.mel(c.part('tpt', db=-3), 8, B, .75, tr=-12); c.mel(c.part('fl', db=-5), 8, B, .7, tr=12)
    c.arp(c.part('vla_s', db=-5), 0, 16, '0123210301232103', 55, .6); c.arp(c.part('harp', db=-5), 0, 16, '01234567', 52, .6)
    c.bassline(c.part('vc', db=-2), 0, 16, 'R-----R-', 40, .7); c.bassline(c.part('cb', db=-3), 0, 16, 'R---', 28, .7)
    c.pad(c.part('tbn', db=-8), 0, 16, 50, 62, 3, .6)
    c.bassline(c.part('timp'), 0, 16, 'R.....R.', 41, .7)
    d = c.part('perc', db=-8, rev=.4); c.hits(d, 'crash', [0, 8], .7); c.hits(d, 'sus', [4, 12], .6)
    c.pad(c.part('choir', layer=1), 0, 16, 57, 74, 3, .75)
    d2 = c.part('perc', layer=1, db=-5, rev=.3); c.drums(d2, 0, 16, {'taiko': 'x..x..x.', 'sn': '..x...x.'}, .7)
    c.comp(c.part('tpt_s', layer=1, db=-6), 0, 16, '..x..x.x', 64, 76, 3, .7)
    return c


# ====================================================================== songs without words
ROCK = {'k': 'x...x.x.|x...x..x', 's': '..x...x.', 'h': 'xoxoxoxo'}
FILL = {'k': 'x...x...', 's': '..x.x.xx', 'h': 'xoxo....', 't3': '......x.'}


@cue
def romp():
    c = Cue('romp', 124, 20, key='A', mode='mix', hall=1.2, wet=.8, level=-16, human=.6)
    c.set('A | G | D | A | A | G | D | E | F#m | D | A | E | F#m | D | G | E | A | G | D | E')
    c.drums(c.part('perc', db=1, rev=.1), 0, 20, ROCK, .85, FILL)
    c.hits(c.part('perc', db=-3, rev=.1), 'c', [0, 4, 8, 12, 16], .8)
    c.bassline(c.part('bass', db=2), 0, 20, 'R.RR.R8R|R.RR.R5W', 28, .85)
    for pan, pat in ((-.6, 'X-.x.xx.'), (.6, 'X-.x.x.x')): c.comp(c.part('dist', pan=pan, db=-2), 0, 20, pat, 45, 60, 3, .8, strum=.008)
    A = 'e5:.5 e5 f#5 e5 r a5:.5 g5:.5 e5 | d5:.5 d5 e5 d5 r:1 b4:.5 d5 | f#5:.5 f#5 a5 f#5 r d5 e5 f#5 | e5:2 r:1 c#5:.5 d5'
    A2 = bars(A, 0, 3) + '| g#5:1.5 f#5:.5 e5:1 r:1'
    B = 'c#6:1.5 a5:.5 f#5:2 | a5:1.5 f#5:.5 d5:2 | e5:1 a5:1 c#6:1.5 b5:.5 | b5:3 r:1 | c#6:1.5 b5:.5 a5:2 | f#5:1 a5:1 d6:2 | b5:1.5 a5:.5 g5:2 | g#5:2 b5:2'
    lead = c.part('sax', db=3); c.mel(lead, 0, A + '|' + A2, .85, tr=-12)
    c.mel(c.part('tpt', db=0), 8, B, .85, tr=-12); c.mel(lead, 8, B, .8, tr=-12)
    c.mel(c.part('dist', db=2, pan=0), 16, A2, .8, tr=-12); c.mel(lead, 16, A2, .8, tr=-12)
    c.comp(c.part('hammond', db=-2), 8, 20, 'x-------', 57, 72, 3, .7)
    c.comp(c.part('tpt_s', layer=1, db=-2), 0, 20, '..x..x.x|x..x....', 64, 78, 3, .85)
    c.comp(c.part('tbn_s', layer=1, db=-2), 0, 20, '..x..x.x|x..x....', 50, 62, 2, .85)
    c.drums(c.part('perc', layer=1, db=-4, rev=.1), 0, 20, {'tamb': 'xoxoxoxo', 'clap': '..x...x.'}, .8)
    return c


@cue
def travel():
    c = Cue('travel', 108, 16, key='G', hall=1.4, wet=.8, level=-16.5, human=.7)
    c.set('G | C | G | D | Em | C | G | D | C | D | Bm | Em | C | D | G | D')
    c.comp(c.part('gtr', db=1), 0, 16, 'X-.xu.xu', 50, 67, 4, .75, strum=.012)
    c.comp(c.part('uke', db=-2), 0, 16, '..x.u.xu', 62, 76, 3, .6, strum=.01)
    c.bassline(c.part('bass'), 0, 16, 'R-.5R-.W', 31, .75)
    c.drums(c.part('perc', db=-2, rev=.12), 0, 16, {'k': 'x..x..x.', 's': '..x...x.', 'shaker': 'xoxoxoxo'}, .7, {'k': 'x..x....', 's': '..x..oxx', 'shaker': 'xoxoxoxo'})
    A = 'b4:.5 d5 g5:1 f#5:.5 g5 e5:1 | e5:.5 d5 c5:1 r:1 e5:.5 g5 | d5:.5 b4 d5:1 g5:.5 a5 b5:1 | a5:2.5 r:.5 f#5 g5 | g5:1 e5:.5 g5 b5:1 a5:.5 g5 | e5:1.5 g5:.5 c6:1 b5:.5 a5 | b5:.5 a5 g5 d5 g5:1 b5:1 | a5:3 r:1'
    B = 'e5:1.5 e5:.5 g5:1 e5:1 | f#5:1.5 f#5:.5 a5:2 | d5:1 f#5:1 b5:1.5 a5:.5 | g5:3 r:1 | e5:.5 g5 c6:1 b5:.5 a5 g5:1 | f#5:.5 a5 d6:1 c6:.5 a5 f#5:1 | g5:2 d5:1 b4:1 | a4:1 d5:1 f#5:1 a5:1'
    c.mel(c.part('whistle', db=2), 0, A, .8, tr=12); c.mel(c.part('accord', db=1), 8, B, .75)
    c.mel(c.part('glock', db=-2), 8, B, .5, tr=12)
    c.drums(c.part('perc', layer=1, db=-4, rev=.12), 0, 16, {'clap': '..x...x.', 'tamb': 'x.x.x.x.'}, .8)
    c.comp(c.part('piano', layer=1, db=-3), 0, 16, 'x.xx.x.x', 60, 76, 3, .7)
    c.mel(c.part('vln', layer=1, db=-4), 0, A, .7); c.mel(c.part('vln', layer=1, db=-4), 8, B, .7, harm=-2)
    return c


@cue
def courtship():
    c = Cue('courtship', 104, 16, key='F', hall=1.5, wet=.9, level=-17, human=.7)
    c.set('F | C/E | Dm | Bb | F | Am | Bb | C | Dm | Am | Bb | F | Gm7 | Am | Bb | C7')
    c.arp(c.part('gtr', db=1), 0, 16, '02341342', 45, .7)
    c.comp(c.part('uke'), 0, 16, 'x.xu.uxu', 60, 74, 3, .6, strum=.01)
    c.bassline(c.part('bass', db=-1), 0, 16, 'R--.5-8.', 31, .7)
    c.drums(c.part('perc', db=-4, rev=.12), 0, 16, {'k': 'x....x..', 'rim': '..x...x.', 'shaker': 'xoxoxoxo'}, .7)
    A = 'a5:1 c6:.5 a5 g5:1 f5:1 | g5:1.5 e5:.5 c5:2 | f5:.5 g5 a5:1 d6:1 c6:.5 a5 | bb5:3 r:1 | a5:1 c6:.5 a5 f5:1 a5:1 | c6:1.5 a5:.5 e5:2 | d5:.5 f5 bb5:1 a5:.5 g5 f5:1 | g5:3 r:1'
    B = 'd6:1.5 c6:.5 a5:2 | c6:1.5 a5:.5 e5:2 | f5:1 bb5:1 d6:1.5 c6:.5 | c6:3 a5:1 | bb5:1 a5:.5 g5 d5:2 | c6:1 a5:.5 g5 e5:2 | f5:.5 g5 bb5 d6 c6:1 bb5:1 | g5:2 e5:1 r:1'
    c.mel(c.part('fl', db=2), 0, A, .75); c.mel(c.part('solo', db=1), 8, B, .7, tr=-12); c.mel(c.part('marimba', db=-3), 0, A, .6, tr=-12)
    c.mel(c.part('cl', db=-5), 8, B, .6, tr=-12, harm=-2)
    c.pad(c.part('vln', db=-10), 8, 16, 65, 79, 2, .5)
    c.drums(c.part('perc', layer=1, db=-5, rev=.12), 0, 16, {'clap': '..x...x.', 'tamb': 'xoxoxoxo'}, .75)
    c.mel(c.part('glock', layer=1), 0, A + '|' + B, .6, tr=12)
    c.comp(c.part('piano', layer=1, db=-4), 0, 16, 'x..x..x.', 60, 74, 3, .65)
    return c


@cue
def party():
    c = Cue('party', 120, 16, key='Bb', hall=1.2, wet=.8, level=-16, human=.6)
    c.set('Bb | Gm7 | Eb | F7 | Bb | Gm7 | Cm7 | F7 | Eb | F | Dm7 | G7 | Cm7 | F7 | Bb Eb | F7')
    c.drums(c.part('perc', db=1, rev=.1), 0, 16, {'k': 'x...x...x...x...', 's': '....x.......x..g', 'h': 'x.o.x.o.x.o.x.o.', 'o': '..x...x...x...x.'}, .8, {'k': 'x...x...x...x...', 's': '....x...x.x.xxxx'})
    c.bassline(c.part('bass', db=2), 0, 16, 'R.8.R.85R.8.R58W', 28, .85, leg=.7)
    c.comp(c.part('egtr', db=0), 0, 16, '..x...x...x..xx.', 58, 72, 3, .75, leg=.5)
    c.comp(c.part('piano', db=-3), 0, 16, 'x..x..x.x..x..x.', 60, 76, 3, .7, leg=.6)
    A = 'f5:.5 r f5 g5 bb5:1 g5:.5 f5 | d5:1 f5:.5 d5 r:2 | g5:.5 r g5 bb5 c6:1 bb5:.5 g5 | a5:1.5 f5:.5 r:1 f5:.5 g5 | bb5:.5 r bb5 c6 d6:1.5 bb5:.5 | d6:1 bb5:.5 g5 r:2 | eb5:.5 g5 bb5 c6 eb6:1 c6:1 | a5:2 r:2'
    B = 'g5:1.5 bb5:.5 eb6:2 | c6:1.5 a5:.5 f5:2 | f5:1.5 a5:.5 d6:2 | b5:2 g5:1 r:1 | eb6:1 d6:.5 c6 g5:2 | a5:1 c6:1 f6:2 | d6:1 bb5:1 g5:1 bb5:1 | c6:2 a5:.5 f5 eb5 c5'
    c.mel(c.part('tpt', db=2), 0, A + '|' + B, .85, tr=-12); c.mel(c.part('sax', db=2), 0, A + '|' + B, .85, tr=-12)
    c.mel(c.part('tbn', db=-3), 0, A, .8, tr=-24)
    c.comp(c.part('vln_s', db=-6), 8, 16, 'x.x.x.x.', 67, 82, 3, .7)
    c.pad(c.part('vln', layer=1, db=-5), 0, 16, 70, 86, 3, .7)
    c.comp(c.part('tbn_s', layer=1, db=-2), 0, 16, '...x..x....x..x.', 52, 64, 3, .85)
    c.drums(c.part('perc', layer=1, db=-3, rev=.1), 0, 16, {'clap': '..x...x.', 'tamb': 'xoxoxoxo', 'conga': 'x..x..x.'}, .8)
    c.hits(c.part('perc', db=-4, rev=.1), 'c', [0, 8], .8)
    return c


@cue
def brawl():
    c = Cue('brawl', 140, 20, key='E', mode='min', hall=1.3, wet=.8, level=-16, human=.5)
    c.set('E5 | E5 | G5 | A5 | E5 | E5 | C5 | B5 | Em | C | G | D | Em | C | Am | B | C5 | D5 | E5 | B5')
    c.drums(c.part('perc', db=2, rev=.1), 0, 20, {'k': 'x.xxx.x.|x.xxx.xx', 's': '..X...X.', 'h': 'xxxxxxxx'}, .9, {'k': 'x.x.x...', 's': '..x.xxxx', 't2': '....x...', 't4': '......xx'})
    c.hits(c.part('perc', db=-2, rev=.1), 'c', [0, 4, 8, 12, 16], .9)
    c.bassline(c.part('bass', db=2, drive=3), 0, 20, 'RRRRRRRR', 28, .9, leg=.8)
    for pan in (-.6, .6): c.comp(c.part('dist', pan=pan, db=-1), 0, 20, 'X.xxX.xx|X.xx.xX.', 40, 55, 3, .9, leg=.8)
    A = 'e4:.5 e4 g4 e4 b4:1 a4:.5 g4 | e4:.5 e4 g4 e4 d5:1 b4:1 | d5:.5 d5 b4 g4 d5:1.5 b4:.5 | c#5:1 a4:1 e4:1 r:1'
    A2 = bars(A, 0, 2) + '| c5:.5 c5 e5 c5 g5:1.5 e5:.5 | d#5:2 f#5:1 r:1'
    B = 'b4:1.5 e5:.5 g5:2 | g5:1 e5:1 c5:2 | d5:1.5 g5:.5 b5:2 | a5:3 f#5:1 | g5:1.5 f#5:.5 e5:2 | e5:1 g5:1 c6:2 | c6:1.5 b5:.5 a5:2 | b5:2 d#5:2'
    c.mel(c.part('tpt', db=2), 0, A + '|' + A2, .9); c.mel(c.part('tbn', db=1), 0, A + '|' + A2, .9, tr=-12)
    c.mel(c.part('hn', db=2), 8, B, .9, tr=-12); c.mel(c.part('tpt', db=0), 8, B, .85, tr=-12); c.mel(c.part('vln', db=-1), 8, B, .85)
    c.mel(c.part('dist', db=3, pan=0), 16, 'g4:.5 c5 e5 g5 e5 c5 g4 c5 | a4 d5 f#5 a5 f#5 d5 a4 d5 | b4 e5 g5 b5 g5 e5 b4 e5 | b4:1 d#5:1 f#5:2', .9)
    c.arp(c.part('vc_s', layer=1), 0, 20, '01010101', 40, .85); c.arp(c.part('vla_s', layer=1, db=-2), 0, 20, '01210121', 55, .8)
    c.drums(c.part('perc', layer=1, db=-3, rev=.25), 0, 20, {'taiko': 'x..x..x.', 'taiko2': '..x...xx'}, .9)
    c.pad(c.part('choir', layer=1, db=-3), 0, 20, 55, 71, 3, .8)
    return c


@cue
def swamp():
    c = Cue('swamp', 88, 12, key='E', mode='dor', swing=.3, hall=1.3, wet=.8, level=-17.5)
    c.set('E7 | E7 | A7 | E7 | E7 | G A | E7 | B7 | A7 | C D | E7 | B7')
    c.bassline(c.part('cb_p', db=3), 0, 12, 'R.5.8.7W|R..R5.6W', 28, .85)
    c.comp(c.part('gtr', db=-1), 0, 12, '..x...x.|..x..x.x', 52, 66, 3, .65, leg=.6, strum=.015)
    c.drums(c.part('perc', db=-5, rev=.12, lp=7000), 0, 12, {'cajon': 'x..x....', 'cajon2': '..x...x.', 'shaker': 'o.o.o.o.'}, .75)
    c.hits(c.part('perc', db=-10, rev=.1), 'jaw', [1, 5, 9], .7, off=3)
    A = 'r:.5 b3 d4 e4 g4:1 e4:1 | r:.5 g4 f#4 e4 d4:1 b3:1 | c#4:.5 e4 g4:1.5 e4:.5 c#4:1 | e4:2.5 r:1.5'
    B = 'r:.5 e4 g4 a4 bb4:.5 a4 g4 e4 | g4:1.5 b4:.5 a4:2 | g4:.5 e4 d4 b3 e4:2 | d#4:1 f#4:1 a4:1 r:1'
    C = 'a4:1 g4:.5 e4 c#4:2 | e4:1 g4:1 f#4:1 a4:1 | g#4:.5 e4:.5 b3:1 e4:2 | r:2 b3:.5 c#4 d#4 f#4'
    c.mel(c.part('bsn', db=3), 0, A, .8); c.mel(c.part('harmonica', db=2), 4, B, .75); c.mel(c.part('cl', db=2), 8, C, .75)
    c.mel(c.part('bsn_s', db=-4), 4, 'r:3 e3:.5 g3 | r:4 | r:3 g3:.5 b3 | r:4', .7)
    return c


@cue
def folkdance():
    # a jig: each beat is a dotted crotchet, written in thirds
    c = Cue('folkdance', 120, 16, key='G', hall=1.3, wet=.8, level=-16.5, human=.6)
    c.set('G | C G | G | D | G | C G | Am D | G | Em | C | G | D | Em | C | Am D7 | G D')
    u = 1 / 3
    A = 'g5:2 a5:1 b5:2 g5:1 d5:2 g5:1 b5:3 | c6:2 b5:1 a5:2 g5:1 b5:3 g5:3 | d5:2 g5:1 b5:2 g5:1 d6:2 b5:1 g5:3 | a5:2 f#5:1 d5:2 f#5:1 a5:3 r:3 | g5:2 a5:1 b5:2 g5:1 d5:2 g5:1 b5:3 | c6:2 d6:1 e6:2 c6:1 d6:3 b5:3 | c6:2 a5:1 e5:2 a5:1 f#5:2 a5:1 c6:3 | b5:2 g5:1 d5:2 f#5:1 g5:6'
    B = 'e5:2 g5:1 b5:2 g5:1 e6:3 b5:3 | c6:2 b5:1 g5:2 e5:1 g5:6 | d5:2 g5:1 b5:2 d6:1 b5:3 g5:3 | f#5:2 a5:1 d6:2 a5:1 f#5:6 | g5:2 f#5:1 e5:2 g5:1 b5:3 e6:3 | e6:2 d6:1 c6:2 g5:1 e5:6 | a5:2 c6:1 e6:2 c6:1 a5:2 f#5:1 d5:3 | g5:6 f#5:3 a5:3'
    c.mel(c.part('accord', db=3), 0, A + '|' + B, .85, tr=-12, unit=u, leg=.85)
    c.mel(c.part('solo', db=1, pan=-.3), 0, A + '|' + B, .8, unit=u, leg=.8)
    c.mel(c.part('rec', db=-3), 8, B, .7, unit=u, leg=.8)
    c.bassline(c.part('tuba_s', db=1), 0, 16, 'R..5..R..5..', 33, .8)
    c.comp(c.part('accord', db=-6, pan=-.2), 0, 16, '..x..x..x..x', 55, 67, 3, .7, leg=.7)
    c.comp(c.part('gtr', db=-3, pan=.4), 0, 16, 'x.ux.ux.ux.u', 50, 64, 3, .7, strum=.01)
    c.drums(c.part('perc', db=-3, rev=.15), 0, 16, {'frame': 'x.ox.ox.ox.o', 'tamb': '..x..x..x..x'}, .8)
    c.drums(c.part('perc', layer=1, db=-4, rev=.15), 0, 16, {'clap': '...x.....x..', 'frame2': 'xoxxoxxoxxox'}, .8)
    c.mel(c.part('picc', layer=1, db=-2), 0, A + '|' + B, .7, tr=12, unit=u, leg=.8)
    return c


# ====================================================================== mischief
@cue
def mischief():
    c = Cue('mischief', 112, 16, key='C', swing=.15, hall=1.8)
    c.set('C | A7 | Dm | G7 | C | A7 | D7 G7 | C G7 | F | F#dim7 | C/G | A7 | Dm7 | G7 | C Am | Dm G7')
    c.bassline(c.part('cb_p', db=3), 0, 16, 'R.5.R.5W', 31, .8)
    c.comp(c.part('vla_p', db=-3), 0, 16, '..x...x.', 55, 67, 3, .7)
    A = 'g4:.5 r c5 r e5:.75 d#5:.25 e5:.5 r | c#5:.5 e5 g5 e5 c#5:1 r:1 | d5:.5 r f5 r a5:.75 g#5:.25 a5:.5 r | b5:.5 a5 f5 d5 b4:1 r:1 | c5:.5 e5 g5 c6 b5:.5 c6 g5:.5 r | a5:.5 g5 e5 c#5 a4:1 r:1 | f#4:.5 a4 c5 a4 b4 d5 f5 d5 | c5:.5 r g4 r c5:.5 r r:1'
    B = 'a4:1 c5:.5 a4 f5:1.5 e5:.5 | eb5:1 c5:.5 a4 f#4:2 | g4:.5 c5 e5 g5 e5:1 c5:1 | c#5:.75 d5:.25 e5:.5 g5 a5:1 r:1 | f5:.5 e5 d5 a4 d5:1 f5:1 | g5:.5 f5 d5 b4 g4:1 r:1 | e5:.5 g5 c6:1 a5:.5 e5 c5:1 | d5:.5 f5 a5 f5 g5:.5 f5 d5 b4'
    c.mel(c.part('bsn_s', db=4), 0, A, .85, tr=-12); c.mel(c.part('cl_s', db=0), 4, bars(A, 4), .75)
    c.mel(c.part('cl', db=2), 8, B, .75, leg=.7); c.mel(c.part('xylo', db=-2), 8, B, .6, tr=12)
    c.mel(c.part('fl_s', db=-4), 0, 'r:4 | r:2 e6:.5 c#6 a5 r | r:4 | r:2 g5:.5 b5 d6 f6 | r:4 | r:2 a5:.5 c#6 e6 r | r:4 | r:3 g5:.25 a5 b5 d6', .7)
    c.drums(c.part('perc', db=-10, rev=.2), 0, 16, {'wood': '..x...x.|..x..x.x', 'tri2': 'x.......'}, .6)
    c.arp(c.part('vln_p', layer=1, db=-3), 0, 16, '02130213', 67, .7)
    c.comp(c.part('tbn_s', layer=1, db=-5), 0, 16, 'x..x....', 50, 62, 2, .75)
    c.drums(c.part('perc', layer=1, db=-8, rev=.2), 0, 16, {'sn': '..x.g.x.', 'bd': 'x...x...'}, .7)
    return c


@cue
def sneaky():
    c = Cue('sneaky', 100, 16, key='D', mode='hmin', swing=.2, hall=1.8, level=-18)
    c.set('Dm | Dm | Gm | A7 | Dm | Bb | Gm6 | A7 | Gm | Dm | E7 | A7 | Dm | Bb7 | Em7b5 A7 | Dm A7')
    c.bassline(c.part('cb_p', db=3), 0, 16, 'R.3.5.W.|R..R5.3.', 33, .8)
    A = 'd4:.5 r f4 r a4:.5 g#4 a4 r | r:.5 d4 f4 r e4:.5 r r:1 | g4:.5 r bb4 r d5:.5 c#5 d5 r | c#5:.5 r a4 r e4:1 r:1 | d4:.5 f4 r a4 r d5 c#5 d5 | f5:.5 r d5 r bb4:1 r:1 | bb4:.5 a4 g4 e4 g4:.5 r bb4 r | a4:.5 r e4 r c#4:.5 r r:1'
    B = 'r:.5 d5 d5 r bb4:.5 r g4:1 | r:.5 a4 a4 r f4:.5 r d4:1 | g#4:.5 b4 d5 b4 e5:1 r:1 | e5:.5 c#5 a4 g4 e4:1 r:1 | f4:.5 r a4 r d5:.75 c#5:.25 d5:1 | d5:.5 r ab4 r f4:1 r:1 | g4:.5 bb4 e5 r c#5 a4 g4 e4 | d4:.5 r r:1 e4:.5 g4 a4 c#5'
    c.mel(c.part('bsn_s', db=4), 0, A, .8, tr=-12); c.mel(c.part('cl_s', db=2), 8, B, .75)
    c.mel(c.part('vln_p', db=-2), 4, bars(A, 4), .7, tr=12); c.mel(c.part('tpt_m', db=-5), 12, bars(B, 4), .6, leg=.5)
    c.comp(c.part('vla_p', db=-6), 0, 16, '...x...x', 55, 67, 2, .6)
    c.drums(c.part('perc', db=-12, rev=.2), 0, 16, {'wood2': '..x...x.', 'tap': '....g..g'}, .6)
    c.pad(c.part('vc_t', layer=1, db=-5), 0, 16, 43, 55, 2, .6)
    c.arp(c.part('vln_s', layer=1, db=-6), 0, 16, '0.1.2.1.0.1.3.1.', 62, .6)
    c.drums(c.part('perc', layer=1, db=-8, rev=.2), 0, 16, {'taiko3': 'x..x....', 'rim': '..x...x.'}, .7)
    return c


@cue
def chase():
    c = Cue('chase', 152, 24, key='G', mode='min', hall=1.6, level=-16.5, human=.6)
    P = 'Gm | Gm | Cm | D7 | Gm | Eb | Cm D7 | Gm D7'
    c.set(P + '|' + P + '| Eb | F | Bb | Gm | Cm | Gm/D | Eb | D7')
    A = 'g4:.5 bb4 d5 g5 f#5 g5 d5 bb4 | g4:.5 a4 bb4 c5 d5:1 r:1 | c5:.5 eb5 g5 c6 b5 c6 g5 eb5 | d5:.5 f#5 a5 f#5 d5:1 r:1 | bb5:.5 a5 g5 d5 bb5 a5 g5 d5 | g5:.5 f5 eb5 bb4 g5:1 eb5:1 | c5:.5 eb5 g5 eb5 f#5 d5 a4 f#4 | g4:.5 r d5 r g5:.5 r r:1'
    B = 'g5:1.5 f5:.5 eb5:1 g5:1 | a5:1.5 g5:.5 f5:2 | bb5:1.5 a5:.5 f5:1 d5:1 | g5:3 r:1 | eb5:.5 g5 c6:1 bb5:.5 g5 eb5:1 | d5:.5 g5 bb5:1 a5:.5 g5 d5:1 | eb5:.5 f5 g5 bb5 g5:1 eb5:1 | f#5:.5 g5 a5 bb5 a5:1 f#5:1'
    c.mel(c.part('vln_s', db=3), 0, A, .85); c.mel(c.part('xylo'), 0, A, .7, tr=12)
    c.mel(c.part('cl_s', db=2), 8, A, .85); c.mel(c.part('fl_s', db=0), 8, A, .8, tr=12); c.mel(c.part('tpt_s', db=-2), 8, A, .8)
    c.mel(c.part('hn', db=3), 16, B, .85, tr=-12); c.mel(c.part('vln', db=1), 16, B, .85)
    c.bassline(c.part('tuba_s', db=1), 0, 24, 'R.5.R.5.', 31, .8); c.arp(c.part('vc_s'), 0, 24, '02020202', 43, .75)
    c.comp(c.part('vla_s', db=-4), 0, 24, '.x.x.x.x', 55, 67, 3, .7)
    c.drums(c.part('perc', db=-6, rev=.25), 0, 24, {'sn': '..x.g.xg', 'bd': 'x...x...', 'wood': 'x.x.x.x.'}, .7, {'sn': 'x.xxxxxx', 'bd': 'x...x...'})
    c.hits(c.part('perc', db=-8, rev=.3), 'crash', [0, 8, 16], .7)
    c.comp(c.part('tbn_s', layer=1, db=-2), 0, 24, 'x..x..x.', 50, 62, 3, .85)
    c.bassline(c.part('timp', layer=1), 0, 24, 'R.R.R.RR', 41, .8)
    c.drums(c.part('perc', layer=1, db=-5, rev=.25), 0, 24, {'taiko': 'x..x..x.', 'tamb': 'xxxxxxxx'}, .8)
    return c


@cue
def whimsy():
    c = Cue('whimsy', 132, 24, 3, key='Bb', hall=2.0)
    c.set('Bb | Gm | Eb | F | Bb | D7 | Gm | F7 | Eb | F | Dm | G7 | Cm | F7 | Bb | Bb | Gm | C7 | F | D7 | Gm | Cm F7 | Bb | F7')
    A = 'f5:1 bb5:.5 a5 bb5:1 | d6:1 bb5:1 g5:1 | g5:.5 a5 bb5 g5 eb5:1 | f5:2 r:1 | d5:1 f5:.5 bb5 d6:1 | c6:1 a5:1 f#5:1 | g5:.5 bb5 d6 bb5 g5:1 | a5:2 r:1'
    B = 'bb5:1.5 g5:.5 eb5:1 | c6:1.5 a5:.5 f5:1 | a5:.5 f5 d5 f5 a5:1 | b5:2 g5:1 | c6:.5 b5 c6 g5 eb5:1 | f5:.5 g5 a5 c6 eb6:1 | d6:2 bb5:1 | r:1 d6:.5 c6 bb5 a5'
    C = 'g5:2 d5:1 | e5:1 g5:1 bb5:1 | a5:2 f5:1 | f#5:1 a5:1 c6:1 | bb5:.5 a5 g5 a5 bb5:1 | c6:1 eb6:1 c6:1 | bb5:2 r:1 | r:1 c6:.5 a5 f5 eb5'
    c.mel(c.part('fl', db=2), 0, A, .75, leg=.7); c.mel(c.part('glock'), 0, A, .6)
    c.mel(c.part('ob', db=2), 8, B, .75, tr=-12, leg=.8); c.mel(c.part('celesta'), 8, B, .7)
    c.mel(c.part('cl', db=2), 16, C, .75, tr=-12); c.mel(c.part('vln_p'), 16, C, .8)
    c.bassline(c.part('bsn_s', db=1), 0, 24, 'R..|5..', 41, .8); c.bassline(c.part('cb_p'), 0, 24, 'R..', 31, .7)
    c.comp(c.part('vla_p', db=-3), 0, 24, '.xx', 57, 69, 3, .7)
    c.arp(c.part('harp', db=-6), 8, 24, '024642', 55, .55)
    c.drums(c.part('perc', db=-12, rev=.3), 0, 24, {'tri2': 'x..|...', 'wood': '.oo'}, .6)
    return c


@cue
def romance_comic():
    c = Cue('romance_comic', 138, 24, 3, key='D', mode='hmin', hall=2.4)
    c.set('Dm | Dm | A7 | A7 | A7 | A7 | Dm | Dm | Gm | Gm | Dm | Dm | E7 | E7 | A7 | A7 | F | C7 | F | D7 | Gm | Dm | Bb A7 | Dm')
    A = 'a4:1 d5:2 | f5:3 | e5:1.5 c#5:.5 a4:1 | g4:3 | g4:1 c#5:2 | e5:2 g5:1 | f5:1.5 e5:.5 d5:1 | a4:3'
    B = 'bb4:1 d5:1 g5:1 | bb5:3 | a5:1.5 f5:.5 d5:1 | f5:3 | g#5:1 e5:1 b4:1 | d5:2 e5:1 | c#5:3 | r:1 e5:1 a5:1'
    C = 'a5:2 c6:1 | bb5:2 g5:1 | a5:1 f5:1 c5:1 | f#5:3 | g5:1 bb5:1 d6:1 | a5:2 f5:1 | d5:1.5 c#5:1.5 | d5:2 r:1'
    c.mel(c.part('solo', db=3), 0, A + '|' + B + '|' + C, .85, leg=1)
    c.mel(c.part('vln', db=-2), 8, B + '|' + C, .75); c.mel(c.part('accord', db=-3), 0, A, .65)
    c.counter(c.part('vc', db=-1), 8, 24, 48, 60, .7, True)
    c.bassline(c.part('cb_p', db=2), 0, 24, 'R..|5..', 31, .85)
    c.comp(c.part('accord', db=-7, pan=.3), 0, 24, '.xx', 55, 67, 3, .7, leg=.6); c.comp(c.part('vla_s', db=-5), 0, 24, '.xx', 55, 67, 3, .7)
    h = c.part('harp', db=-4)
    for b in (7, 15, 23): c.gliss(h, c.bar(b) + 1, 2, 55, 86, .6)
    c.hits(c.part('perc', db=-10, rev=.4), 'sus', [8, 16], .6); c.drums(c.part('perc', db=-12, rev=.2), 0, 24, {'cast': 'x.xx..'}, .6)
    return c


# ====================================================================== DuLoc
@cue
def villain():
    c = Cue('villain', 92, 12, key='C', mode='hmin', hall=2.2)
    c.set(LORD_CH + '|' + LORD_CH + '| Ab | Fm | Db | G7')
    c.mel(c.part('tbn', db=3), 0, LORD, .8, tr=-12, leg=.8); c.mel(c.part('bsn', db=1), 0, LORD, .8, tr=-12, leg=.8)
    c.mel(c.part('tpt', db=1), 4, LORD, .8, tr=12, leg=.8); c.mel(c.part('hn', db=1), 4, LORD, .8, leg=.8); c.mel(c.part('cembalo', db=-2), 4, LORD, .7, tr=12)
    c.mel(c.part('ob', db=2), 8, 'eb5:1.5 c5:.5 ab4:2 | c5:1.5 ab4:.5 f4:2 | f5:1.5 db5:.5 ab4:1 db5:1 | d5:2 b4:1 g4:1', .7)
    c.mel(c.part('tpt_m', db=-4), 8, 'r:4 | r:2 c5:.5 ab4 f4:1 | r:4 | r:2 g4:.5 b4 d5 f5', .7)
    c.bassline(c.part('tuba_s', db=1), 0, 12, 'R..5R..5', 31, .8); c.arp(c.part('vc_s', db=-1), 0, 12, '0.2.0.2.', 43, .7)
    c.comp(c.part('cembalo', db=-6), 0, 12, '..x...x.', 60, 72, 3, .7)
    c.pad(c.part('vla_t', db=-9), 0, 12, 55, 67, 2, .5)
    c.bassline(c.part('timp', db=-1), 0, 12, 'R.....R.', 41, .7)
    c.drums(c.part('perc', db=-8, rev=.3), 0, 12, {'sn': 'x..gx.g.'}, .6, {'sn': 'x..gxxxx'})
    c.pad(c.part('choir', layer=1, db=-2), 0, 12, 55, 70, 3, .75)
    c.comp(c.part('hn_s', layer=1, db=-3), 0, 12, 'x..x..x.', 55, 67, 3, .8)
    c.drums(c.part('perc', layer=1, db=-5, rev=.3), 0, 12, {'taiko': 'x..x..x.', 'anvil': '....x...'}, .7)
    return c


@cue
def gameshow():
    c = Cue('gameshow', 128, 16, key='F', swing=.3, hall=1.4, wet=.8, level=-16.5, human=.6)
    c.set('F6 | D7 | Gm7 | C7 | F6 | D7 | Gm7 C7 | F6 C7 | Bb6 | Bdim7 | F/C | D7 | G7 | G7 | C7 | C7')
    c.bassline(c.part('cb_p', db=4), 0, 16, 'R.3.5.6.|8.6.5.3.', 31, .85)
    c.drums(c.part('perc', db=-2, rev=.1), 0, 16, {'r': 'x.x.xx.x', 'k': 'o.o.o.o.', 'h': '..x...x.', 's': '.....g.o'}, .75, {'s': 'x.xxx.xx', 'k': 'x...x...'})
    c.comp(c.part('piano', db=-3), 0, 16, 'x..x..x.', 57, 72, 4, .7, leg=.6)
    A = 'c5:.5 f5 a5 c6 r a5 c6:1 | d6:.5 c6 a5 f#5 r:2 | bb5:.5 a5 g5 d5 r g5 bb5:1 | c6:1.5 bb5:.5 g5:1 r:1 | a5:.5 c6 f6:1 r:.5 e6 f6:1 | f#6:.5 d6 c6 a5 r:2 | g5:.5 bb5 d6 bb5 c6 bb5 g5 e5 | f5:1 r:3'
    B = 'd5:1 f5:.5 g5 r:1 f5:1 | f5:1 g#5:.5 b5 r:2 | c6:.5 a5 f5 c5 f5:1 a5:1 | a5:3 r:1 | b5:.5 r b5 a5 g5:1 d5:1 | f5:.5 r f5 e5 d5:1 b4:1 | c5:.5 e5 g5 bb5 c6:1 e6:1 | e6:.5 r c6 r g5:.5 r r:1'
    c.mel(c.part('tpt', db=3), 0, A + '|' + B, .85, tr=-12, leg=.8); c.mel(c.part('sax', db=1), 0, A + '|' + B, .8, tr=-12, harm=-2, leg=.8)
    c.comp(c.part('tbn_s', db=-3), 0, 16, '.....x.x|x.......', 50, 64, 3, .85)
    c.comp(c.part('vibes', db=-3), 8, 16, '..x...x.', 64, 79, 3, .7)
    c.hits(c.part('perc', db=-5, rev=.1), 'c', [0, 8], .8)
    return c


@cue
def duloc():
    # a clockwork waltz, the same tune the welcome puppets sing
    c = Cue('duloc', 120, 24, 3, key='C', hall=1.5, human=.2)
    c.set(DULOC_A_CH + '|' + DULOC_B_CH + '| Am | E7 | Am | Am | Dm | G7 | C | G7')
    A, B = DULOC_A, DULOC_B
    C = 'a5:2 e5:1 | g#5:2 b5:1 | c6:1 b5:1 a5:1 | e5:3 | f5:1 a5:1 d6:1 | b5:2 g5:1 | c6:1 g5:1 e5:1 | d5:1 f5:1 r:1'
    c.mel(c.part('musicbox', db=4), 0, A + '|' + B + '|' + C, .85); c.mel(c.part('rec', db=0), 0, A + '|' + B, .7, leg=.8)
    c.mel(c.part('cl', db=1), 16, C, .7, tr=-12, leg=.8); c.mel(c.part('glock', db=-2), 8, B, .6)
    c.bassline(c.part('tuba_s'), 0, 24, 'R..|5..', 36, .75); c.bassline(c.part('marimba', db=-4), 0, 24, 'R..', 48, .7)
    c.comp(c.part('cembalo', db=-5), 0, 24, '.xx', 60, 72, 3, .7, leg=.5); c.comp(c.part('vln_p', db=-5), 0, 24, '.xx', 64, 76, 2, .7)
    c.drums(c.part('perc', db=-11, rev=.2), 0, 24, {'wood': 'x..', 'wood2': '.xx', 'tri2': 'x..|...|...|...'}, .6)
    return c


@cue
def fanfare():
    c = Cue('fanfare', 112, 12, key='Bb', hall=2.6)
    c.set('Bb | Eb | F | Bb | Gm | Eb | Cm F | Bb | Ab | Eb | F | F7')
    A = 'f4:1/3 f4 f4 bb4:1.5 d5:.5 f5:1 | g5:1.5 f5:.5 eb5:1 g5:1 | f5:1/3 f5 f5 a5:1.5 g5:.5 f5:1 | d5:3 r:1 | g4:1/3 g4 g4 bb4:1.5 d5:.5 g5:1 | bb5:1.5 g5:.5 eb5:2 | eb5:1 g5:1 f5:1 a5:1 | bb5:3 r:1'
    B = 'c6:2 ab5:1 eb5:1 | g5:2 bb5:2 | a5:1.5 bb5:.5 c6:2 | c6:1 a5:1 f5:1/3 f5 f5 f5:1'
    c.mel(c.part('tpt', db=3), 0, A, .9); c.mel(c.part('tpt', db=-2, pan=-.2), 0, A, .8, harm=-2)
    c.mel(c.part('hn', db=3), 8, B, .9, tr=-12); c.mel(c.part('tpt', db=0), 8, B, .85, tr=-12)
    c.comp(c.part('hn', db=-4), 0, 8, 'x--xx---', 55, 67, 3, .7)
    c.comp(c.part('tbn', db=-3), 0, 12, 'x-----x-', 48, 60, 3, .75); c.bassline(c.part('tuba', db=-1), 0, 12, 'R-----R-', 31, .8)
    c.bassline(c.part('timp', db=1), 0, 12, 'R..RR.R.', 41, .8)
    d = c.part('perc', db=-6, rev=.35); c.drums(d, 0, 12, {'sn': 'x.ggx.gx'}, .65, {'sn': 'xxxxxxxx'}); c.hits(d, 'crash', [0, 4, 8], .8)
    return c


@cue
def wedding():
    c = Cue('wedding', 80, 12, key='D', hall=3.4, wet=1.2)
    c.set('D | A/C# | Bm | G | D/F# | Em7 | Asus4 | A | G | D/F# | Em7 A7 | D')
    A = 'f#5:2 a5:1.5 g5:.5 | e5:3 a4:1 | d5:2 f#5:1.5 e5:.5 | d5:3 b4:1 | a4:2 d5:2 | g5:2 f#5:1 e5:1 | e5:4 | c#5:3 r:1 | b4:2 d5:2 | a5:3 f#5:1 | g5:2 e5:2 | d5:4'
    c.mel(c.part('organ_f', db=0), 0, A, .7, leg=1); c.mel(c.part('tpt', db=-6), 8, bars(A, 8), .6, tr=-12)
    c.pad(c.part('organ', db=-3), 0, 12, 55, 69, 3, .6); c.bassline(c.part('organ', db=-2), 0, 12, 'R---', 36, .7, leg=1)
    c.pad(c.part('choir', db=-2), 0, 12, 57, 72, 3, .6); c.mel(c.part('choir', db=0), 0, A, .6, tr=-12)
    c.pad(c.part('vln', db=-9), 4, 12, 69, 81, 2, .45)
    c.hits(c.part('perc', db=-14, rev=.5), 'sus', [0, 8], .5)
    b = c.part('bells', db=-4); b.n(0, 4, 'd5', .6); b.n(c.bar(8), 4, 'g4', .6)
    return c


# ====================================================================== danger
@cue
def dread():
    c = Cue('dread', 60, 8, key='C#', mode='min', hall=3.2, wet=1.2, level=-19)
    c.set('C#m | C#m | D/C# | C#m | A | F#m | D | G#7sus4 G#')
    c.bassline(c.part('cb', db=2), 0, 8, 'R---', 28, .6, leg=1); c.pad(c.part('vc_t', db=-3), 0, 8, 40, 52, 2, .5, swell=.5)
    c.pad(c.part('vla_t', db=-10), 0, 8, 56, 64, 2, .4, swell=.6)
    c.mel(c.part('hn', db=-1), 0, 'g#3:3 r:1 | g#3:1 a3:1 g#3:2 | r:4 | r:2 e3:2 | e3:3 r:1 | f#3:2 a3:2 | a3:3 f#3:1 | g#3:4', .55)
    c.mel(c.part('bsn', db=-4), 2, 'd3:2 f#3:2 | e3:4', .5)
    c.pad(c.part('ooh', db=-6), 4, 8, 52, 64, 3, .5)
    t = c.part('timp_r', db=-6); t.n(c.bar(3), 4, 49, .5, swell=1); t.n(c.bar(7), 4, 44, .5, swell=1)
    d = c.part('perc', db=-8, rev=.5); c.hits(d, 'bd', [0, 2, 4, 6], .6); c.hits(d, 'gong', [4], .4)
    c.mel(c.part('piano', db=-6), 0, 'c#2:4 | r:4 | d2:4 | r:4 | a1:4 | r:4 | d2:4 | g#1:4', .6)
    return c


@cue
def suspense():
    c = Cue('suspense', 90, 12, key='E', mode='min', hall=2.4, level=-18.5)
    c.set('Em | Em | Cmaj7/E | Em | Am/E | Em | F/E | B7 | Em | C | Am6 | B7')
    c.arp(c.part('vc_p', db=2), 0, 12, '0.0.2.0.|0.0.2.1.', 40, .75)
    c.drums(c.part('perc', db=-10, rev=.3), 0, 12, {'wood2': 'x.o.x.o.', 'tap': '.......g'}, .6)
    c.pad(c.part('vln_t', db=-11), 0, 12, 76, 88, 2, .4, swell=.4); c.bassline(c.part('cb', db=-4), 0, 12, 'R---', 28, .5, leg=1)
    c.mel(c.part('cl', db=0), 0, 'r:2 b3:1 c4:1 | b3:3 r:1 | r:2 g3:1 b3:1 | e4:3 r:1 | r:1 e4:1 f4:1 e4:1 | b3:3 r:1 | c4:2 a3:2 | d#4:3 r:1', .6)
    c.mel(c.part('hn', db=-2), 8, 'e3:3 g3:1 | g3:3 e3:1 | f#3:2 e3:2 | d#3:4', .6)
    c.mel(c.part('celesta', db=-4), 0, 'r:4 | r:3 b5:.5 c6 | r:4 | r:3 e6:.5 b5 | r:4 | r:3 g5:.5 f#5 | r:4 | r:3 f#5:.5 d#5', .6)
    c.arp(c.part('vla_s', layer=1, db=-4), 0, 12, '01020102', 55, .65)
    c.drums(c.part('perc', layer=1, db=-6, rev=.3), 0, 12, {'taiko': 'x..x....', 'frame': '....x.x.'}, .7)
    c.pad(c.part('hn', layer=1, db=-6), 0, 12, 52, 64, 2, .6, swell=.5)
    return c


@cue
def peril():
    c = Cue('peril', 132, 16, key='D', mode='min', hall=2.0, level=-16.5, human=.6)
    c.set('Dm | Dm | Bb | A | Dm | Dm | Gm | A7 | Bb | C | Dm | Dm | Bb | Gm | Eb | A')
    c.arp(c.part('vc_s', db=2), 0, 16, '00100120', 43, .8); c.arp(c.part('vla_s', db=-2), 0, 16, '01201201', 55, .75)
    c.bassline(c.part('cb_s'), 0, 16, 'R..R..R.', 28, .8)
    A = 'd4:3 e4:1 | f4:2 d4:2 | f4:3 g4:1 | e4:4 | a4:3 g4:1 | f4:2 a4:2 | bb4:3 g4:1 | a4:4'
    B = 'd5:1.5 d5:.5 f5:2 | e5:1.5 e5:.5 g5:2 | f5:1.5 e5:.5 d5:2 | a4:4 | bb4:1.5 d5:.5 f5:2 | g5:2 d5:2 | eb5:2 g5:2 | e5:2 c#5:2'
    c.mel(c.part('hn', db=3), 0, A, .85); c.mel(c.part('tbn', db=0), 0, A, .8, tr=-12)
    c.mel(c.part('hn', db=3), 8, B, .9, tr=-12); c.mel(c.part('tpt', db=-1), 8, B, .85); c.mel(c.part('vln', db=-1), 8, B, .85, tr=12)
    c.drums(c.part('perc', db=-3, rev=.3), 0, 16, {'taiko': 'x..x..x.', 'taiko2': '..x...xx', 'sn': '....x..g'}, .8, {'taiko': 'x.x.x.x.', 'sn': 'x.xxxxxx'})
    c.hits(c.part('perc', db=-8, rev=.3), 'crash', [0, 8], .7)
    c.comp(c.part('tbn_s', layer=1, db=-1), 0, 16, 'x..x..x.', 50, 62, 3, .9)
    c.pad(c.part('choir', layer=1, db=-2), 0, 16, 57, 72, 3, .8)
    c.arp(c.part('vln_s', layer=1, db=-4), 0, 16, '0121012101210121', 69, .7)
    return c


@cue
def dragon_theme():
    c = Cue('dragon_theme', 76, 12, key='E', mode='phr', hall=3.0, wet=1.1)
    c.set('E | F | E | Dm | E | F | Am | B7 | C | Dm/C | B7 | E')
    A = 'e3:2 f3:1 g#3:1 | a3:3 f3:1 | g#3:1.5 a3:.5 b3:2 | a3:2 f3:2 | b3:2 c4:1 b3:1 | a3:1.5 g#3:.5 f3:2 | e3:1 a3:1 c4:2 | b3:4'
    B = 'g4:2 e4:1 g4:1 | a4:3 f4:1 | f#4:1.5 d#4:.5 b3:2 | e4:4'
    c.mel(c.part('tbn', db=3), 0, A, .8); c.mel(c.part('hn', db=1), 0, A, .8); c.mel(c.part('tuba', db=-2), 0, A, .7, tr=-12)
    c.mel(c.part('solo', db=2), 8, B, .75); c.mel(c.part('ob', db=-3), 8, B, .65); c.mel(c.part('vc', db=0), 8, B, .7, tr=-12)
    c.bassline(c.part('cb'), 0, 12, 'R---', 28, .7, leg=1); c.arp(c.part('vc_s', db=-3), 0, 12, '0..00.2.', 40, .7)
    c.pad(c.part('choir', db=-4), 0, 12, 52, 67, 3, .6)
    c.pad(c.part('vln_t', db=-10), 4, 12, 71, 83, 2, .5, swell=.5)
    d = c.part('perc', db=-3, rev=.35); c.drums(d, 0, 12, {'taiko': 'x..x....|x..x..xx', 'frame': '....x.o.'}, .8); c.hits(d, 'gong', [0, 8], .6)
    c.comp(c.part('tbn_s', layer=1, db=-2), 0, 12, 'x..x..x.', 48, 60, 3, .85)
    c.drums(c.part('perc', layer=1, db=-4, rev=.3), 0, 12, {'taiko2': 'x.xxx.xx', 'anvil': '....x...'}, .8)
    c.bassline(c.part('timp', layer=1), 0, 12, 'R.RRR.R.', 40, .8)
    return c


@cue
def escape():
    c = Cue('escape', 156, 24, key='C', mode='hmin', hall=2.0, level=-16, human=.5)
    P = 'Cm | Cm | Ab | G | Cm | Fm | Db | G7'
    c.set(P + '|' + P + '| Ab | Bb | Eb | Cm | Fm | Ab | D7 | G7')
    c.arp(c.part('vc_s', db=2), 0, 24, '00200120', 43, .85); c.arp(c.part('vla_s', db=-1), 0, 24, '01201201', 55, .8); c.arp(c.part('vln_s', db=-4), 0, 24, '21012101', 67, .75)
    c.bassline(c.part('cb_s'), 0, 24, 'R.R.R.R.', 28, .85)
    A = 'c4:1.5 c4:.5 g4:2 | g4:1 ab4:1 g4:2 | ab4:1.5 ab4:.5 eb5:2 | d5:4 | c5:1.5 c5:.5 g4:2 | ab4:1 f4:1 c5:2 | db5:2 ab4:2 | b4:2 g4:2'
    B = 'c5:3 eb5:1 | d5:3 f5:1 | eb5:2 g5:2 | g5:4 | ab5:3 f5:1 | eb5:2 c5:2 | f#5:2 a5:2 | g5:2 d5:1 b4:1'
    c.mel(c.part('hn', db=4), 0, A, .9); c.mel(c.part('tbn', db=1), 0, A, .85, tr=-12)
    c.mel(c.part('tpt', db=2), 8, A, .9, tr=12); c.mel(c.part('hn', db=3), 8, A, .9); c.mel(c.part('vln', db=0), 8, A, .85, tr=12)
    c.mel(c.part('vln', db=2), 16, B, .9); c.mel(c.part('hn', db=3), 16, B, .9, tr=-12); c.mel(c.part('tpt', db=-1), 16, B, .85, tr=-12)
    c.comp(c.part('tbn_s', db=-3), 0, 24, 'x..x..x.', 50, 62, 3, .85)
    c.bassline(c.part('timp'), 0, 24, 'R..R..R.', 41, .85)
    d = c.part('perc', db=-3, rev=.3); c.drums(d, 0, 24, {'taiko': 'x..x..x.', 'taiko2': '.x..x..x', 'sn': '..x...xx'}, .85, {'taiko': 'x.x.xxxx', 'sn': 'xxxxxxxx'}); c.hits(d, 'crash', [0, 8, 16, 20], .8)
    c.pad(c.part('choir', layer=1), 0, 24, 57, 74, 3, .85)
    c.comp(c.part('tpt_s', layer=1, db=-4), 0, 24, '..x..x.x', 64, 76, 3, .85)
    c.drums(c.part('perc', layer=1, db=-6, rev=.3), 0, 24, {'taiko3': 'xxxxxxxx', 'anvil': 'x...x...'}, .7)
    return c


@cue
def kungfu():
    c = Cue('kungfu', 136, 16, key='D', mode='pent', hall=1.6, level=-16.5, human=.6)
    c.set('D5 | D5 | Bm | A5 | D5 | Bm | G5 | A5 | Bm | Bm | G5 | A5 | D5 | Em7 | G5 | A5')
    c.drums(c.part('perc', db=1, rev=.25), 0, 16, {'taiko': 'x..x..x.', 'taiko2': '..x..x.x', 'wood': 'x.xxx.x.', 'frame2': '.x...x..'}, .85, {'taiko': 'x.x.x.x.', 'taiko2': 'xxxxxxxx', 'wood': 'x.x.x.x.'})
    c.hits(c.part('perc', db=-6, rev=.3), 'gong', [0, 8], .7); c.hits(c.part('perc', db=-9, rev=.3), 'crash', [4, 12], .6)
    A = 'd5:.5 e5 f#5 a5 b5:1 a5:.5 f#5 | a5:1.5 b5:.5 a5:1 r:1 | b5:.5 a5 f#5 d5 e5:1 f#5:1 | e5:3 r:1 | d5:.5 f#5 a5 d6 b5:1 a5:1 | b5:.5 d6 b5 a5 f#5:2 | e5:.5 f#5 a5 f#5 e5 d5 b4 d5 | e5:2 a4:1 r:1'
    B = 'f#5:1 f#5:.5 a5 b5:2 | d6:1 b5:.5 a5 f#5:2 | a5:.5 b5 d6:1 b5:.5 a5 e5:1 | a5:3 r:1 | d6:.5 b5 a5 f#5 a5:1 d6:1 | e6:1 d6:.5 b5 a5:2 | b5:.5 a5 f#5 e5 d5:1 e5:1 | e5:.5 f#5 a5 b5 a5:2'
    c.mel(c.part('fl', db=4), 0, A + '|' + B, .9, leg=.85); c.mel(c.part('zither', db=3), 0, A + '|' + B, .9, tr=-12)
    c.mel(c.part('ob', db=-1), 8, B, .8, tr=-12)
    c.arp(c.part('zither', db=-4, pan=.4), 0, 16, '01210121', 50, .7)
    c.arp(c.part('vc_s', db=1), 0, 16, '0.010.01', 40, .8); c.bassline(c.part('bass', db=-2), 0, 16, 'R..R..R.', 28, .8)
    z = c.part('zither', db=-3)
    for b in (3, 7, 11, 15): c.gliss(z, c.bar(b) + 3, 1, 62, 86, .7)
    c.comp(c.part('hn_s', layer=1, db=-1), 0, 16, 'x..x..x.', 55, 67, 2, .9)
    c.arp(c.part('vln_s', layer=1, db=-4), 0, 16, '01010101', 69, .8)
    c.drums(c.part('perc', layer=1, db=-3, rev=.15), 0, 16, {'k': 'x..x..x.', 's': '..x...x.'}, .85)
    return c


# ====================================================================== quiet places
@cue
def stars():
    c = Cue('stars', 66, 16, 3, key='E', mode='lyd', hall=3.4, wet=1.2, level=-19.5)
    c.set('Emaj7 | F#/E | Emaj7 | F#/E | C#m7 | G#m7 | Amaj7 | Bsus4 | Emaj7 | F#/E | G#m7 | C#m7 | Amaj7 | F#m7 | Bsus4 | B')
    c.arp(c.part('celesta', db=-1), 0, 16, '024642', 64, .5)
    c.pad(c.part('ooh', db=-4), 0, 16, 56, 71, 3, .5); c.pad(c.part('vla', db=-9), 0, 16, 52, 64, 2, .4); c.bassline(c.part('vc', db=-7), 0, 16, 'R--', 40, .45, leg=1)
    c.mel(c.part('fl', db=0), 0, 'r:3 | r:3 | g#5:2 b5:1 | a#5:3 | g#5:2 e5:1 | d#5:3 | e5:1 g#5:1 c#6:1 | b5:3', .55)
    c.mel(c.part('solo', db=-1), 8, 'b4:2 e5:1 | f#5:3 | d#5:2 b4:1 | e5:3 | c#5:1 e5:1 g#5:1 | a5:2 f#5:1 | e5:3 | d#5:3', .55)
    c.arp(c.part('harp', db=-6), 0, 16, '0.2.4.', 52, .5)
    c.pad(c.part('glass', db=-4), 4, 16, 76, 86, 1, .5)
    return c


@cue
def morning():
    c = Cue('morning', 96, 16, key='G', hall=2.3, level=-18)
    c.set('G | C/G | G | D | Em | C | Am7 | D | C | D | Bm | Em | Am7 | C/D | G | D7')
    A = 'd5:.5 g5 b5:1 a5:.5 g5 d5:1 | e5:.5 g5 c6:1.5 r:1.5 | b5:.5 a5 g5 b5 d6:1 b5:1 | a5:3 r:1 | g5:.5 f#5 e5 g5 b5:1.5 a5:.5 | g5:1 e5:1 c5:2 | c5:.5 e5 a5 g5 e5:1 c5:1 | d5:3 r:1'
    B = 'e5:2 g5:2 | f#5:1.5 e5:.5 d5:2 | d5:2 f#5:2 | g5:3 b5:1 | c6:2 a5:1 e5:1 | g5:2 e5:2 | d5:4 | r:2 f#5:.5 a5 c6 a5'
    c.mel(c.part('fl', db=2), 0, A, .7); c.mel(c.part('vln', db=1), 8, B, .65); c.mel(c.part('cl', db=-3), 8, B, .6, tr=-12)
    c.mel(c.part('picc_s', db=-6), 0, 'r:4 | r:2.5 e6:.25 g6 e6 g6 r:.5 | r:4 | r:2 f#6:.25 a6 f#6:.5 r:1 | r:4 | r:3 g6:.25 e6 g6:.5 | r:4 | r:2 a6:.25 f#6 d6:.5 r:1', .6)
    c.arp(c.part('harp', db=-2), 0, 16, '02464242', 48, .55); c.arp(c.part('cl_s', db=-9), 0, 8, '0.1.2.1.', 55, .5)
    strings(c, 0, 16, .4, db=-4)
    c.hits(c.part('perc', db=-14, rev=.4), 'tri', [0, 4, 8, 12], .5)
    return c


@cue
def lullaby():
    c = Cue('lullaby', 72, 16, 3, key='F', hall=2.4, level=-20, human=.5)
    c.set('F | Dm | Bb | C | F | Am | Bb C | F | Dm | Am | Bb | F | Gm | C7 | F | C7')
    A = 'c6:2 a5:1 | f5:2 a5:1 | d6:2 bb5:1 | g5:3 | a5:1.5 bb5:.5 c6:1 | e6:2 c6:1 | d6:1.5 c6:.5 bb5:1 | a5:3'
    B = 'f5:1 a5:1 d6:1 | c6:3 | bb5:1 a5:1 g5:1 | a5:3 | g5:1.5 a5:.5 bb5:1 | g5:2 e5:1 | f5:3 | r:3'
    c.mel(c.part('musicbox', db=5), 0, A + '|' + B, .8); c.arp(c.part('celesta', db=-6), 0, 16, '0.2.4.', 60, .5)
    c.pad(c.part('ooh', db=-10), 8, 16, 57, 69, 3, .4); c.arp(c.part('harp', db=-8), 0, 16, '0..', 48, .5)
    return c
