"""The score: twenty-six original cues. Each returns a Score; notes written with s.layer = 1 form the intensity layer."""
from score import Score, midi, parse

CUES = {}
def cue(level=0.1, room=0.7, kbps=56, **mix):
    def d(f):
        def make(): s = f(); s.mix.update(mix); return s
        CUES[f.__name__] = (make, level, room, kbps); return f
    return d

def band(s, *spec):
    """band(s, 'horn:100:-.3', 'lead=trumpet:90:.2:50')"""
    for x in spec:
        nm, *v = x.split(':'); nm, _, prog = nm.partition('='); v = [float(q) for q in v] + [None] * 4
        s.inst(nm, prog or nm, int(v[0] or 100), v[1] or 0, int(v[2] if v[2] is not None else 60), int(v[3] or 0))
    return s


# The hero's tune, in C: up a sixth, a wink of a neighbour note, then off over the horizon.
HERO = "g4:.5 e5:1 d#5:.25 e5:.25 g5:1.5 e5:.5 | a5:1 g5:.5 e5:.5 c5:1.5 d5:.5 | e5:.75 f5:.25 g5:1 c6:1.5 b5:.5 | a5:.5 g5:.5 e5:.5 c#5:.5 d5:2"
HERO2 = "g4:.5 e5:1 d#5:.25 e5:.25 g5:1.5 e5:.5 | a5:1 c6:.5 a5:.5 f5:1.5 ab5:.5 | g5:.75 e5:.25 c5:1 d5:.75 e5:.25 f5:.5 b4:.5 | c5:3 r:1"
HERO_CH = "C | F C | Am Em | A7 D7"
HERO2_CH = "C | F Fm | C/G G7 | C"
# The villain's tune, in C minor: heavy boots and a sneer.
VILL = "c4:1 c4:.75 eb4:.25 g4:1.5 ab4:.5 | g4:.75 f4:.25 eb4:.75 d4:.25 db4:1.5 r:.5 | c4:1 c4:.75 eb4:.25 ab4:1.5 bb4:.5 | b4:.75 ab4:.25 g4:.75 f4:.25 g4:1.5 r:.5"
VILL2 = "eb4:1 eb4:.75 g4:.25 c5:1.5 db5:.5 | c5:.75 bb4:.25 ab4:.75 g4:.25 f#4:1.5 r:.5 | f4:.75 ab4:.25 c5:1 d5:.75 c5:.25 ab4:1 | g4:.75 f4:.25 d4:.75 b3:.25 c4:1.5 r:.5"
VILL_CH = "Cm | Cm Db | Ab | G"
VILL2_CH = "Cm | Ab D7 | Fm Fm | G7 Cm"
# The love theme, in C.
LOVE = "e5:1.5 g5:.5 d6:1.5 c6:.5 | b5:3 a5:.5 g5:.5 | a5:1.5 c6:.5 e6:1.5 d6:.5 | d6:3 r:1"
LOVE2 = "e5:1.5 g5:.5 d6:1.5 c6:.5 | b5:1.5 g5:.5 e5:1.5 g5:.5 | f5:1 a5:1 c6:1 b5:1 | c6:3 r:1"
LOVE_CH = "C | Em7 Am7 | FM7 | Dm7 G7"
LOVE2_CH = "C | Em7 A7 | Dm7 G7 | C"


def timp(s, a, b, pat='x...x.x.', vel=80, step=.5):
    s.line('timp', pat, a, b, lo=41, vel=vel, step=step, ln=1)


# ------------------------------------------------------------------ main title
@cue(0.12, 0.8, 64, perc=2, kit=1, horn=-2)
def theme():
    s = band(Score(126, 20), 'trumpet:100:.15', 'horn:108:-.3', 'trombone:100:.35', 'tuba:100:.2', 'strings:100:-.4', 'hi=strings:92:-.2', 'cello:100:.4', 'bass:100:.5', 'flute:90:-.1', 'glock:70:.3', 'timp:110:0', 'brass:85:.1', 'harp:90:-.5', 'pizz:100:.3', 'bassoon:100:.1')
    s.chords("C | Ab | Bb | G7 | " + HERO_CH + " | " + HERO2_CH + " | Am | F | Dm | E7 | " + HERO2_CH)
    # fanfare
    fan = "c5:.5'> c5:.25' c5:.25' g5:1> e5:.5' g5:.5' c6:1> | c6:1.5 bb5:.5 ab5:2 | d6:.5'> d6:.25' d6:.25' bb5:1 f5:1 bb5:1 | b5:2 g5:.5 a5:.5 b5:.5 d6:.5"
    s.mel('trumpet', 0, fan, 100); s.mel('horn', 0, fan, 96, -12); s.mel('brass', 0, fan, 80, harm=-4)
    s.pad('strings', 0, 4, 67, 4, 80); s.pad('trombone', 0, 4, 52, 3, 85); s.line('tuba', 'x--.x.x.', 0, 4, 31, 100); s.line('bass', 'x--.x.x.', 0, 4, 36, 95)
    timp(s, 0, 4, 'X..xx.x.', 100); s.hit('cr', 0, 110); s.hit('cr', 8, 100); s.roll('timp', 14, 2, 43, 50, 115)
    # tune
    s.mel('trumpet', 4, HERO, 96); s.mel('horn', 4, HERO, 84, -12); s.mel('hi', 8, HERO2, 100); s.mel('flute', 8, HERO2, 80, 12); s.mel('horn', 8, HERO2, 84, -12)
    s.line('cello', '1.1.5.1.', 4, 12, 43, 90, ln=.6); s.line('bass', 'x...5...', 4, 12, 31, 95); s.comp('strings', '..x...x.', 4, 12, 64, 3, 78, ln=.6)
    s.comp('trombone', 'x.....x.', 4, 12, 53, 3, 72); timp(s, 4, 12, 'x.....x.', 80)
    s.drums({'s': 'x.oox.ox', 'cr': 'x' + '.' * 31}, 4, 12, 62)
    s.gliss('harp', 31, 1, 60, 84, 70)
    # a cheeky aside
    aside = "a4:.5' r c5' r e5' d#5' e5' r | f5' r e5' r c5:1 r | d5:.5' r f5' r a5' ab5' a5' r | g#5:1 b5 g#5 e5"
    s.mel('bassoon', 12, aside, 100, -12); s.mel('pizz', 12, aside, 100); s.mel('glock', 12, aside, 55, 12)
    s.line('tuba', "x...5...", 12, 16, 33, 90, ln=.7); s.comp('pizz', '..x...x.', 12, 16, 60, 3, 80)
    s.roll('kit', 62, 2, 's', 30, 100); s.roll('timp', 62, 2, 40, 50, 110)
    # home again, full
    s.mel('trumpet', 16, HERO2, 104); s.mel('hi', 16, HERO2, 104); s.mel('horn', 16, HERO2, 96, -12); s.mel('glock', 16, HERO2, 60, 12); s.mel('flute', 16, HERO2, 80, 12)
    s.pad('strings', 16, 20, 62, 4, 80); s.pad('trombone', 16, 20, 52, 3, 80); s.line('tuba', 'x.x.5.x.', 16, 20, 31, 100); s.line('cello', '11115111', 16, 20, 43, 90, ln=.6)
    timp(s, 16, 20, 'X.x.x.xx', 95); s.hit('cr', 64, 115); s.hit('cr', 76, 110)
    s.drums({'s': 'x.xxx.xx'}, 16, 19, 66)
    s.mel('brass', 19, "r:1 g4+c5+e5:.5' g4+c5+e5' r:1 g4+b4+d5:.5' g4+b4+d5'", 95)
    return s


@cue(0.115, 0.8, 64, perc=3, kit=3, horn=-2, pad=1)
def villain():
    s = band(Score(104, 16), 'trombone:112:.2', 'tuba:110:.1', 'horn:108:-.3', 'trumpet:96:.25', 'strings:100:-.4', 'low=strings:105:.3', 'bass:105:.4', 'timp:115:0', 'choir:90:0', 'bassoon:105:-.1', 'piccolo:70:-.2', 'brass:90:0')
    s.chords(VILL_CH + ' | ' + VILL2_CH + ' | ' + VILL_CH + ' | ' + VILL2_CH)
    march = 'x..xx.x.'
    s.line('low', '1..11.1.1..11.5.', 0, 16, 36, 96, .25, .7); s.line('tuba', 'x...5...', 0, 16, 29, 100, ln=1.2); s.line('bass', 'x...x...', 0, 16, 36, 95)
    s.comp('horn', '..x...x.', 0, 8, 58, 3, 70, ln=.6)
    s.mel('trombone', 0, VILL, 104); s.mel('bassoon', 0, VILL, 90); s.mel('trombone', 4, VILL2, 106); s.mel('horn', 4, VILL2, 96)
    timp(s, 0, 16, 'X..xx.x.', 92)
    s.drums({'s': 'x..gx.g.x.g.x.gg', 'k': 'x.......x.......'}, 0, 16, 80, .25)
    for b in (0, 8): s.hit('cr', b * 4, 105)
    s.mel('trumpet', 8, VILL, 100, 12); s.mel('horn', 8, VILL, 100); s.mel('piccolo', 8, VILL, 60, 24)
    s.mel('trumpet', 12, VILL2, 104, 12); s.mel('trombone', 12, VILL2, 104); s.mel('strings', 12, VILL2, 100, 12)
    s.pad('strings', 4, 12, 64, 4, 72); s.pad('choir', 8, 16, 62, 4, 80); s.comp('brass', 'x..x....', 8, 16, 55, 3, 85)
    s.roll('timp', 30, 2, 43, 50, 115); s.roll('timp', 62, 2, 43, 50, 110)
    s.layer = 1
    s.inst('hi2', 'strings', 95, -.4); s.arp('hi2', (0, 2, 1, 2, 3, 2, 1, 2), 0, 16, 64, 80, .25, .6)
    s.drums({'ft': 'x.x...x.x.x.x.xx', 'cr': 'x' + '.' * 31}, 0, 16, 90, .25)
    s.inst('brass2', 'brass', 90, .2); s.comp('brass2', 'x.xx..x.', 0, 16, 60, 3, 90)
    return s


@cue(0.1, 0.8, kit=-3, pad=1)
def royal():
    s = band(Score(100, 16, tr=2), 'trumpet:92:.2', 'horn:100:-.3', 'strings:100:-.3', 'harpsi:85:.4', 'oboe:95:-.1', 'flute:90:.1', 'cello:100:.3', 'timp:100:0', 'trombone:90:.3', 'glock:65:.4', 'harp:90:-.4')
    A = "C | G/B | Am | Em/G | F | C/E | Dm7 G7 | C"
    B = "Am | Em | F | C | Dm | Am/C | D7 | G7"
    s.chords(A + ' | ' + B)
    m1 = "c5:1.5 g4:.5 c5:1 e5 | d5:1.5 b4:.5 g4:2 | a4:1.5 c5:.5 e5:1 a5 | g5:3 r:1 | f5:1.5 e5:.5 d5:1 f5 | e5:1.5 d5:.5 c5:2 | d5:1 f5 e5 d5 | c5:3 r:1"
    m2 = "e5:2 a5:1.5 g5:.5 | g5:2 e5 | f5:1 a5 g5 f5 | e5:3 g5:1 | f5:1.5 e5:.5 d5:1 f5 | e5:1.5 d5:.5 c5:2 | d5:1 f#5 a5 c6 | b5:2 g5:.75 g5:.25 a5:.5 b5:.5"
    s.mel('trumpet', 0, m1, 84); s.mel('horn', 0, m1, 76, -12, harm=-4); s.mel('strings', 8, m2, 92); s.mel('oboe', 8, m2, 78); s.mel('flute', 8, m2, 66, 12)
    s.pad('strings', 0, 8, 60, 4, 62); s.pad('horn', 8, 16, 57, 3, 58); s.pad('trombone', 0, 8, 50, 2, 55)
    s.line('cello', 'x-.x x-x-', 0, 16, 38, 84); s.arp('harpsi', (0, 1, 2, 3, 4, 3, 2, 1), 0, 16, 55, 62)
    timp(s, 0, 8, 'x..x x...', 78); s.roll('timp', 62, 2, 45, 40, 100); s.hit('cr', 0, 80)
    s.drums({'s': 'x..xx.x.'}, 0, 8, 45)
    s.gliss('harp', 31, 1, 57, 86, 64)
    s.arp('glock', (4, None, 3, None, 2, None, None, None), 8, 16, 64, 50)
    return s


@cue(0.1, 0.95, pad=3, bass=-2)
def wedding():
    # A stately processional of our own for the chapel organ.
    s = band(Score(84, 12, tr=-2), 'church:100:0:90', 'soft=reed:80:-.2:90', 'ped=church:95:0:80', 'bells:70:.3:90', 'strings:70:-.3:90')
    s.chords("C | F/C | C | G | Am | Dm | G7 | C | F | C/E | Dm G7 | C G7")
    m = "e5:1.5 e5:.5 g5:1 e5 | f5:1.5 e5:.5 f5:1 a5 | g5:2 e5:1 c5 | d5:3 r:1 | c5:1.5 c5:.5 e5:1 a5 | a5:1.5 g5:.5 f5:1 d5 | g5:1 f5 e5 d5 | c5:3 r:1 | a5:2 g5:1 f5 | g5:2 e5 | f5:1 a5 g5 f5 | e5:2 d5"
    s.mel('church', 0, m, 92, leg=0.92); s.mel('church', 0, m, 70, harm=-4, leg=0.92)
    s.pad('soft', 0, 12, 58, 3, 80); s.line('ped', 'x-5-', 0, 12, 36, 85, 1, .9)
    s.pad('strings', 8, 12, 67, 3, 50)
    for b, p in ((0, 72), (16, 69), (32, 77), (44, 72)): s.n('bells', b, 3, p - 2, 70)
    return s


@cue(0.095, 0.5, kit=1, pad=-1)
def cruise():
    # Easy-going seventies cruising.
    s = band(Score(98, 16, swing=0.06), 'epiano:100:-.3:50:60', 'finger:108:0:20', 'vibes:100:.3:60', 'flute:92:.1:60', 'cleangtr:80:.5:40:50', 'strings:80:-.2:70', 'whistle:70:.2:60')
    A = "FM7 | Em7 A7 | Dm7 | Gm7 C7 | FM7 | Am7 D7 | Gm7 | C7"
    B = "BbM7 | Bbm6 | Am7 | D7 | Gm7 | C7 | FM7 | Gm7 C7"
    s.chords(A + ' | ' + B)
    s.comp('epiano', 'x--..x-.x--..x..', 0, 16, 62, 4, 66, .5, .9)
    s.line('finger', '1-.1..5.8-..5.7c', 0, 16, 33, 92, .25, .9)
    s.comp('cleangtr', '..x...x...x..x.x', 0, 16, 67, 3, 55, .25, .5)
    s.drums({'k': 'x.....x...x.....', 'rim': '....x.......x...', 'h': 'xoxoxoxoxoxoxoxo', 'shk': '.o.o.o.o.o.o.o.o'}, 0, 16, 64, .25)
    m1 = "r:.5 a4 c5 e5 g5:1.5 e5:.5 | d5:1 b4 c#5:1.5 e5:.5 | f5:1 e5:.5 d5 c5:1 a4 | bb4:1.5 d5:.5 e5:2 | r:.5 a4 c5 e5 a5:1.5 g5:.5 | e5:1 c5 f#5:1.5 a5:.5 | g5:1 f5:.5 d5 bb4:1 d5 | c5:3 r:1"
    m2 = "d5:1.5 f5:.5 a5:2 | ab5:1.5 f5:.5 db5:2 | c5:1 e5 g5:1.5 e5:.5 | f#5:3 r:1 | g5:1 f5:.5 d5:.5 f5:1 g5 | e5:1.5 c5:.5 bb4:2 | a4:1 c5 e5 g5 | f5:2 e5"
    s.mel('vibes', 0, m1, 92); s.mel('flute', 8, m2, 88); s.mel('vibes', 8, m2, 55, -12)
    s.pad('strings', 8, 16, 67, 3, 52)
    return s


@cue(0.11, 0.35, kit=5, bass=3, comp=3)
def funk():
    s = band(Score(108, 16, swing=0.03), 'slap:112:0:15', 'clav:95:-.4:20', 'mutegtr:95:.5:20', 'brass:105:.15:40', 'tenor:100:-.2:40', 'bari:100:-.1:30', 'organ:70:.3:40:40', 'trumpet:95:.3:40')
    s.chords("E9 | E9 | E9 | A9 E9 | E9 | E9 | G A | B7 | A9 | A9 | E9 | E9 | C7 | B7 | E9 | B7")
    s.line('slap', '1..8.1.7 8.1..5b8', 0, 16, 28, 100, .25, .7)
    s.comp('clav', '.x.x..x.x..x.x..', 0, 16, 62, 3, 78, .25, .6)
    s.comp('mutegtr', 'xoxxxoxxxoxxxoxx', 0, 16, 70, 2, 62, .25, .4)
    s.drums({'k': 'x..x..x...x..x..', 's': '....X..g.g..X..g', 'h': 'xoxoxoxoxoxoxoxo'}, 0, 16, 92, .25)
    s.drums({'oh': '..............x.'}, 0, 16, 70, .25)
    riff = "e4:.25' r g4' g#4 b4:.5 r:.25 d5 e5:.5 r b4:.25' d5' e5:.5 | r:1.5 e5:.25' e5' r:.5 d5:.25 b4 g4:1"
    s.mel('tenor', 0, riff, 100, times=2); s.mel('bari', 0, riff, 100, -12, times=2)
    s.mel('brass', 4, riff, 96, 12, times=1); s.mel('trumpet', 6, "g5:.5' g5' r b5 a5' a5' r c#6 | b5:1.5 a5:.5 f#5:.5' d#5' r:1", 100)
    s.comp('brass', 'x..x......x..x..', 6, 8, 66, 3, 90, .25)
    m = "r:.5 c#5 e5:.25 g5 a5:.75 g5:.25 e5:.5 c#5:1 | e5:1.5 r:.5 g5:.25' g5' r:.5 e5:1 | g#5:.75 f#5:.25 e5:.5 b4 d5:1 e5 | r:2 b4:.25 d5 e5 g5 g#5:.5 b5 | bb5:1 g5:.5 e5 c5:1 e5 | d#5:1 f#5:.5 a5 b5:2"
    s.mel('tenor', 8, m, 100, -12); s.mel('trumpet', 8, m, 84); s.pad('organ', 8, 16, 64, 3, 60)
    s.mel('brass', 14, riff, 96, 12); s.mel('bari', 14, riff, 100, -12)
    s.roll('kit', 63, 1, 's', 60, 110); s.hit('cr', 0, 95); s.hit('cr', 32, 95)
    return s


@cue(0.1, 0.5, kit=-2)
def mob():
    # A back-room tarantella gone sour, then a smoky swagger.
    s = band(Score(138, 24, meter=3), 'accordion:100:-.2', 'bandoneon:95:.3', 'clarinet:95:.1', 'upright:110:0:30', 'pizz:100:.4', 'mute:95:.2', 'trombone:95:-.3', 'nylon:95:-.4', 'timp:90:0')
    s.chords("Am | Am | E7 | Am | Dm | Am | E7 | Am | F | Dm | Am | E7 | Am | Dm | E7 | Am | Dm | G7 | C | F | Bdim | E7 | Am | E7")
    s.line('upright', 'x..5..', 0, 24, 33, 100, .5, 1.2); s.comp('pizz', '.xx.xx', 0, 24, 60, 3, 78); s.comp('nylon', 'x.xx.x', 0, 24, 55, 4, 60)
    m = "e5:.5 a5 g#5 a5 e5 c5 | a4 c5 e5 a5:1 e5:.5 | g#5 b5 g#5 e5 d5 b4 | c5 e5 c5 a4:1.5 | d5:.5 f5 a5 d6 c6 a5 | c6 b5 a5 e5:1 c5:.5 | b4 d5 f5 e5 d5 b4 | a4:1.5 r"
    s.mel('accordion', 0, m, 92, leg=.8); s.mel('accordion', 8, "a5:.5 g5 f5 c5 f5 a5 | a5 g5 f5 d5:1 f5:.5 | e5 a5 c6 b5 a5 e5 | g#5:1.5 e5", 94, leg=.8)
    s.mel('clarinet', 12, "e5:.5 a5 g#5 a5 e5 c5 | f5 a5 d6 a5:1 f5:.5 | g#5 b5 g#5 e5 d5 b4 | a4:1.5 r", 96, leg=.8); s.mel('accordion', 12, "e5:.5 a5 g#5 a5 e5 c5 | f5 a5 d6 a5:1 f5:.5 | g#5 b5 g#5 e5 d5 b4 | a4:1.5 r", 80, -12, leg=.8)
    m2 = "f5:1.5 d5 | g5:1 f5:.5 d5:1.5 | e5:1 g5:.5 c6:1.5 | a5:3 | f5:1.5 d5 | e5:1 d5:.5 b4:1.5 | c5:1 e5:.5 a5:1.5 | g#5:1.5 b5"
    s.mel('mute', 16, m2, 96); s.pad('bandoneon', 16, 24, 60, 3, 70); s.counter('trombone', 16, 24, 50, 80, (1.5, 1.5))
    s.pad('bandoneon', 8, 16, 57, 3, 55)
    s.drums({'tamb': 'x..x.o', 'k': 'x.....'}, 0, 24, 60)
    s.line('timp', 'x.....', 16, 24, 40, 70)
    return s


@cue(0.11, 0.6, kit=2, comp=1)
def chase():
    s = band(Score(152, 20, tr=2), 'strings:100:-.4', 'hi=strings:100:-.2', 'xylo:95:.3', 'trumpet:100:.2', 'trombone:100:.35', 'horn:100:-.3', 'tuba:100:.1', 'bass:100:.4', 'timp:105:0', 'clarinet:95:-.1', 'piccolo:75:0', 'bassoon:100:0')
    s.chords("Cm | Cm | Ab | G7 | Cm | Cm | Fm G7 | Cm | Eb | Bb | Ab | G7 | Fm | Cm | D7 | G7 | Cm | Ab | Fm G7 | G7")
    s.line('strings', '1.115.51', 0, 20, 48, 92, ln=.5); s.line('bass', 'x.x.x.x.', 0, 20, 36, 95, ln=.6); s.line('tuba', 'x...5...', 0, 20, 31, 95)
    run = "c5:.5' eb5' g5' c6' b5' c6' g5' eb5' | f5' eb5' d5' eb5' c5:1 r | c5:.5' eb5' ab5' c6' bb5' ab5' g5' f5' | g5' f#5' g5' ab5' g5:1 d5"
    s.mel('xylo', 0, run, 100); s.mel('clarinet', 0, run, 96, leg=.6); s.mel('hi', 4, run, 100, leg=.6); s.mel('piccolo', 4, run, 70, 12, leg=.6)
    s.mel('bassoon', 0, "r:3 g3:.25' a3' b3' d4' | r:4 | r:4 | r:2 g3:.5' f3' eb3' d3'", 100)
    s.comp('trombone', 'x..x..x.', 0, 20, 53, 3, 82, ln=.7)
    # the hero's tune, hurried and in a panic
    s.mel('trumpet', 8, "bb4:.5 g5:1 f#5:.25 g5:.25 bb5:1.5 g5:.5 | bb5:1 f5:.5 d5:.5 f5:2 | c5:.5 ab5:1 g5:.25 ab5:.25 c6:1.5 ab5:.5 | b5:1 g5 d5 b4", 100)
    s.mel('horn', 12, "f4:1 ab4 c5 ab4 | g4:1 c5 eb5 c5 | f#4:1 a4 c5 a4 | b4:.5 c5 d5 eb5 f5:2", 100)
    s.arp('hi', (0, 1, 2, 3, 4, 3, 2, 1), 8, 16, 67, 84, .25, .7)
    s.mel('xylo', 16, run, 100); s.mel('trumpet', 16, run, 92, leg=.6); s.mel('hi', 16, run, 96, leg=.6)
    timp(s, 0, 20, 'x.x.x.xx', 88); s.drums({'s': 'x.oxx.ox', 'k': 'x...x...', 'cr': 'x' + '.' * 31}, 0, 20, 72)
    s.inst('kit2', 'kit', 100, 0, 30); s.inst('br2', 'brass', 95, 0); s.layer = 1
    s.drums({'s': 'xoxxxoxxxoxxxxxx', 'ft': 'x...x...x...x.x.'}, 0, 20, 80, .25, 'kit2'); s.comp('br2', 'x.x..x.x', 0, 20, 64, 3, 88, ln=.6)
    return s


@cue(0.115, 0.8, 64, perc=2, pad=1)
def heroic():
    s = band(Score(116, 16, tr=-2), 'horn:112:-.25', 'trumpet:100:.2', 'trombone:100:.35', 'tuba:100:.2', 'strings:100:-.4', 'hi=strings:100:-.2', 'cello:105:.4', 'bass:100:.5', 'timp:110:0', 'flute:85:0', 'choir:85:0', 'harp:90:-.5', 'glock:65:.3')
    s.chords(HERO_CH + ' | ' + HERO2_CH + " | Ab | Eb/G | Fm | C | Db | Bbm | G7sus | G7")
    s.mel('horn', 0, HERO, 100, -12); s.mel('cello', 0, HERO, 84, -12)
    s.mel('trumpet', 4, HERO2, 98); s.mel('hi', 4, HERO2, 96); s.mel('horn', 4, HERO2, 90, -12)
    s.line('strings', '11213121', 0, 16, 55, 74, ln=.6); s.line('bass', 'x..xx.x.', 0, 16, 33, 95); s.line('tuba', 'x---x---', 4, 16, 29, 85)
    s.pad('trombone', 4, 16, 52, 3, 70); s.pad('choir', 8, 16, 64, 3, 70)
    B = "eb5:2 ab5:1.5 g5:.5 | g5:3 eb5:1 | f5:1.5 g5:.5 ab5:1 c6 | c6:3 g5:1 | ab5:2 f5:1 db6 | db6:2 bb5:1 f5 | g5:4 | g5:1 f5 d5 b4"
    s.mel('hi', 8, B, 100); s.mel('horn', 8, B, 96, -12); s.mel('flute', 8, B, 70, 12); s.counter('cello', 8, 16, 52, 84, (2, 1, 1))
    timp(s, 0, 16, 'x..xx...', 84); s.roll('timp', 60, 4, 41, 40, 115)
    for b in (16, 32, 48): s.hit('cr', b, 100)
    s.drums({'s': 'x..ox.o.'}, 4, 16, 55); s.gliss('harp', 31, 1, 55, 84, 70, (0, 2, 3, 5, 7, 8, 10))
    s.inst('kit2', 'kit', 100, 0, 40); s.inst('br2', 'brass', 95, .1); s.inst('t2', 'timp', 105, 0); s.layer = 1
    s.drums({'s': 'x.gxx.gxx.gxxgxx', 'k': 'x.....x.x.......', 'cr': 'x' + '.' * 31}, 0, 16, 80, .25, 'kit2')
    s.comp('br2', 'x..x..x.', 0, 16, 62, 3, 88, ln=.7); s.line('t2', '..x...xx', 0, 16, 41, 90)
    return s


@cue(0.085, 0.85, kit=-2, pad=2)
def desert():
    s = band(Score(76, 12), 'coranglais:100:-.1:80', 'flute:90:.2:90', 'slow:95:-.3:80', 'bass:100:.2:60', 'harp:95:.4:80', 'trem:70:.3:80', 'ooh:80:0:90', 'horn:85:-.3:80', 'cello:95:.3:70')
    s.chords("Dm | Eb/D | Dm | C/D | Dm | Gm | Eb | A | Bb | Gm | Eb | A7")
    s.line('bass', 'x-------', 0, 12, 36, 80, ln=1); s.pad('slow', 0, 12, 57, 3, 55)
    m = "r:1 a4 d5:1.5 e5:.5 | f5:1 eb5:.5 d5 eb5:2 | d5:1.5 c#5:.5 d5:1 f5 | e5:3 r:1 | r:1 a4 d5:1.5 f5:.5 | g5:1.5 f5:.5 d5:2 | eb5:1 g5 bb5:1.5 g5:.5 | a5:3 r:1"
    s.mel('coranglais', 0, m, 92); s.mel('flute', 8, "d6:2 c6:1 bb5 | bb5:1.5 a5:.5 g5:2 | g5:1 bb5 eb6:1.5 d6:.5 | c#6:3 r:1", 80, -12)
    s.mel('horn', 8, "f4:4 | d4 | eb4 | e4", 70)
    s.arp('harp', (0, None, 2, 3, None, 4, None, None), 0, 12, 50, 60, .5, 3)
    s.pad('ooh', 4, 12, 64, 3, 50); s.pad('trem', 8, 12, 74, 2, 40)
    s.drums({'ft': 'x.....o.x.......', 'lc': '...o..x....o..o.', 'tamb': '........o.......'}, 0, 12, 62, .25)
    return s


@cue(0.09, 0.9, pad=2, inner=1, arp=1)
def romance():
    s = band(Score(72, 12, tr=5), 'violin:95:-.2:80', 'strings:100:-.3:85', 'slow:100:.2:85', 'cello:100:.35:80', 'harp:100:-.4:80', 'horn:90:-.2:85', 'flute:85:.2:85', 'oboe:90:.1:80', 'bass:95:.4:70', 'celesta:70:.4:80')
    s.chords(LOVE_CH + ' | ' + LOVE2_CH + " | Ab | Fm6 | C/G | G7")
    s.mel('oboe', 0, LOVE, 84, -12); s.mel('strings', 4, LOVE2, 92); s.mel('violin', 4, LOVE2, 70); s.mel('flute', 4, LOVE2, 55)
    s.mel('horn', 8, "c5:2 eb5:1.5 d5:.5 | c5:2 ab4 | g4:1.5 c5:.5 e5:2 | d5:3 r:1", 86); s.mel('strings', 8, "c5:2 eb5:1.5 d5:.5 | c5:2 ab4 | g4:1.5 c5:.5 e5:2 | d5:3 r:1", 70, 12)
    s.pad('slow', 0, 12, 60, 4, 58); s.line('bass', 'x---5---', 0, 12, 36, 78, ln=1)
    s.arp('harp', (0, 1, 2, 3, 4, 5, 4, 3, 2, 3, 4, 5), 0, 12, 48, 62, 1 / 3, 3)
    s.counter('cello', 0, 12, 53, 76, (2, 1, 1)); s.counter('horn', 4, 8, 58, 62, (3, 1))
    s.expr('strings', 16, 24, 80, 127); s.expr('strings', 28, 32, 127, 90); s.expr('strings', 32, 33, 100, 110)
    s.gliss('harp', 15, 1, 55, 88, 60); s.arp('celesta', (5, None, None, 4, None, None, 3, None), 8, 12, 64, 50)
    return s


@cue(0.095, 0.5, kit=1)
def dinks():
    # A bouncy little procession.
    s = band(Score(120, 16, tr=7), 'marimba:110:-.3:40', 'xylo:85:.3:40', 'pizz:105:.2:50', 'bassoon:105:-.1:40', 'piccolo:72:.1:50', 'tuba:100:0:40', 'glock:70:.4:50', 'clarinet:95:-.2:50', 'kalimba:100:.4:50')
    s.chords("C | C | F | C | G | G | C | C G | Am | F | C | G | F | C | D7 G | C")
    s.line('tuba', 'x.5.x.5.', 0, 16, 31, 96, ln=.5); s.comp('pizz', '.x.x.x.x', 0, 16, 60, 3, 85)
    s.arp('marimba', (0, 2, 1, 2, 3, 2, 1, 2), 0, 16, 60, 64, .5, .8)
    m = "c5:.5' c5' e5' c5' g5:1 e5 | g5:.5' g5' e5' g5' c6:1.5 r:.5 | a5:.5' a5' f5' a5' c6:1 a5 | g5:.5' e5' c5' e5' g5:1.5 r:.5 | f5:.5' f5' d5' f5' b5:1 g5 | f5:.5' d5' b4' d5' g5:1.5 r:.5 | e5:.5' g5' c6' g5' e5' g5' c6:1 | c6:.5' r g5' r c5:1 r"
    s.mel('xylo', 0, m, 96); s.mel('clarinet', 0, m, 80, leg=.55); s.mel('bassoon', 4, "g3:.5' r b3' r d4:1 r | g3:.5' r b3' r d4:1 r | c4:.5' r g3' r c4:1 r | c4:.5' r g3' r c3:1 r", 95)
    m2 = "a5:1 e5:.5' e5' a5:1 c6 | c6:1 a5:.5' a5' f5:1.5 r:.5 | g5:1 e5:.5' e5' g5:1 c6 | b5:1 g5 d5:1.5 r:.5 | f5:.5' g5' a5' f5' c6:1 a5 | e5:.5' f5' g5' e5' c6:1 g5 | f#5:.5' a5' c6' a5' b5:1 g5 | c6:.5' g5' e5' g5' c5:1 r"
    s.mel('piccolo', 8, m2, 80, leg=.7); s.mel('xylo', 8, m2, 90); s.mel('glock', 8, m2, 55, 12); s.line('bassoon', "1.3.5.3.", 8, 16, 48, 90, ln=.5)
    s.drums({'wb': 'x.x.xxx.', 'wb2': '...x...x', 'k': 'x...x...', 'clap': '..x...x.', 'mar': 'oxoxoxox'}, 0, 16, 72)
    return s


@cue(0.08, 0.9, arp=2, pad=1)
def mystery():
    s = band(Score(80, 12), 'celesta:100:.3:90', 'vibes:90:-.3:90', 'trem:85:-.2:80', 'clarinet:95:.1:80', 'bass:100:.2:70', 'harp:90:-.4:90', 'pizz:95:.3:70', 'horn:80:-.3:90', 'flute:80:.2:90')
    s.chords("Em9 | Cmaj7 | Em9 | F#m7b5 | Am9 | Fmaj7 | Em9 | B7b9 | Cmaj7 | Am6 | F#m7b5 | B7")
    s.pad('trem', 0, 12, 60, 4, 48); s.line('bass', 'x-----..', 0, 12, 33, 85, ln=1)
    s.arp('celesta', (0, None, 2, 4, None, 3, 1, None), 0, 12, 67, 66, .5, 2); s.line('pizz', '1..5..3.', 0, 12, 45, 70)
    m = "r:1 b4 e5 f#5 | g5:3 e5:1 | f#5:1.5 e5:.5 b4:2 | c5:3 r:1 | r:1 c5 e5 b5 | a5:3 e5:1 | g5:1.5 f#5:.5 e5:2 | d#5:3 r:1"
    s.mel('clarinet', 0, m, 84); s.mel('flute', 8, "e5:2 g5:1 b5 | c6:2 a5:1 f#5 | a5:2 e5 | d#5:3 r:1", 78)
    s.mel('horn', 8, "g4:4 | e4 | e4 | d#4", 64); s.gliss('harp', 31, 1, 88, 60, 55, (0, 3, 4, 6, 7, 8, 11))
    return s


@cue(0.085, 1.0, pad=5, arp=1)
def temple():
    s = band(Score(66, 10), 'choir:100:0:100', 'ooh:95:-.3:100', 'slow:95:.3:90', 'bass:100:0:80', 'bells:75:.4:100', 'flute:90:-.2:100', 'harp:95:.3:90', 'horn:90:-.2:100', 'celesta:75:-.4:100', 'timp:90:0:90')
    s.chords("Am | F | D/F# | Am | C | G/B | F | E | F G | Am")
    s.pad('choir', 0, 10, 60, 4, 66); s.pad('slow', 0, 10, 52, 3, 55); s.line('bass', 'x-------', 0, 10, 33, 80, ln=1)
    m = "e5:2 a5:1.5 b5:.5 | c6:3 a5:1 | a5:2 f#5:1 d5 | e5:4 | g5:2 c6:1.5 d6:.5 | d6:3 b5:1 | c6:2 a5:1 f5 | g#5:4"
    s.mel('flute', 0, m, 80, -12); s.mel('horn', 4, "g5:2 c6:1.5 d6:.5 | d6:3 b5:1 | c6:2 a5:1 f5 | g#5:4 | a5:2 b5 | a5:4", 76, -12)
    s.pad('ooh', 4, 10, 70, 3, 55)
    for i in range(0, 10, 2): s.n('bells', i * 4, 4, s.at(i * 4).tone(0, 64), 70); s.n('timp', i * 4, 2, s.at(i * 4).root(40), 70)
    s.arp('harp', (0, 2, 4, 5, 7, 5, 4, 2), 0, 10, 45, 58, .5, 3); s.arp('celesta', (None, None, 6, 5, None, 4, None, None), 4, 10, 64, 50)
    s.roll('timp', 38, 2, 45, 30, 80)
    return s


@cue(0.09, 0.5, kit=-1, bass=1)
def sneak():
    s = band(Score(112, 16), 'pizz:115:-.3:50', 'pz2=pizz:110:.35:50', 'bassoon:108:.1:45', 'clarinet:95:-.1:50', 'upright:110:0:30', 'mute:90:.3:50', 'xylo:80:.4:50', 'vibes:80:-.4:60', 'trombone:85:.2:50')
    s.chords("Dm | Dm | Gm | A7 | Dm | Dm | Bb7 A7 | Dm | Gm | Gm | Dm | Dm | E7 | A7 | Dm Bb7 | A7")
    s.line('upright', "1.5.1.5c", 0, 16, 33, 96, ln=.5); s.comp('pz2', '.x...x.x', 0, 16, 60, 3, 80)
    m = "d4:.5' r f4' r a4' g#4' a4' r | d5' r c#5' d5' a4:1 r | bb4:.5' r g4' r d4' r g4' bb4' | a4' r g4' e4' c#4:1 r | d4:.5' r f4' r a4' g#4' a4' r | f5' r e5' d5' a4:1 r | ab4:.5' f4' d4' f4' g4' e4' c#4' e4' | d4' r a3' r d4:1 r"
    s.mel('bassoon', 0, m, 104, -12); s.mel('pizz', 0, m, 100, 12); s.mel('xylo', 4, "d4:.5' r f4' r a4' g#4' a4' r | f5' r e5' d5' a4:1 r", 60, 12)
    m2 = "g4:1.5 bb4:.5' d5:1 r | c#5:.5' d5' bb4' g4' d4:1 r | f4:1.5 a4:.5' d5:1 r | e5:.5' f5' d5' a4' f4:1 r | g#4:.5' b4' d5' e5' d5' b4' g#4' e4' | g4:.5' a4' c#5' e5' g5:1 r | f5:.5' d5' a4' d5' f5' d5' bb4' ab4' | a4' r c#5' r e5:.25' f5' g5' g#5' a5:.5' r"
    s.mel('clarinet', 8, m2, 96); s.mel('pizz', 8, m2, 90); s.mel('mute', 12, "g#4:.5' b4' d5' e5' d5' b4' g#4' e4' | g4:.5' a4' c#5' e5' g5:1 r", 80)
    s.mel('trombone', 7, "r:2 a3:1.5 r:.5", 84); s.bend('trombone', 29.9, 0); s.slide('trombone', 30.5, 31.5, 0, -2); s.bend('trombone', 32, 0)
    s.drums({'rim': '..x...x.', 'k': 'x...x...', 'ph': '..x...x.', 'wb': '.......o'}, 0, 16, 60)
    s.layer = 1; s.inst('kit2', 'kit', 100, 0, 30); s.inst('tr2', 'trem', 90, 0)
    s.drums({'s': '..x..o.x..x..o.x', 'h': 'xoxoxoxoxoxoxoxo', 'k': 'x.....x...x.....'}, 0, 16, 80, .25, 'kit2'); s.pad('tr2', 0, 16, 67, 3, 70)
    return s


@cue(0.115, 0.65, kit=3, perc=3, comp=2)
def action():
    s = band(Score(144, 20), 'low=strings:108:.3', 'hi=strings:100:-.4', 'trombone:108:.3', 'horn:110:-.3', 'trumpet:100:.2', 'tuba:105:.1', 'bass:105:.4', 'timp:112:0', 'brass:95:0', 'xylo:80:.3', 'taiko:110:0')
    s.chords("Dm | Dm | Bb | C | Dm | Dm | Gm A | Dm | F | C | Dm | Bb | Gm | Dm/F | Eb | A | Dm | Bb | Gm | A7")
    s.line('low', '11151181', 0, 20, 45, 96, .5, .6); s.line('low', '.1.1.1.1.1.1.1.1', 0, 20, 45, 70, .25, .6)
    s.line('bass', 'x..x..x.', 0, 20, 33, 100); s.line('tuba', 'x..x..x.', 0, 20, 29, 95)
    s.comp('trombone', 'x..x..x.', 0, 20, 52, 3, 92, ln=.8)
    m = "d4:1.5 a4:.5 a4:2 | bb4:.5 a4 g4 f4 e4:1 d4 | f4:1.5 bb4:.5 d5:2 | c5:3 r:1 | d4:1.5 a4:.5 a4:2 | c5:.5 bb4 a4 g4 a4:1 f4 | g4:1 bb4 a4 c#5 | d5:3 r:1"
    s.mel('horn', 0, m, 106); s.mel('trumpet', 4, "d4:1.5 a4:.5 a4:2 | c5:.5 bb4 a4 g4 a4:1 f4 | g4:1 bb4 a4 c#5 | d5:3 r:1", 96, 12)
    # hero theme rides over the top
    s.mel('trumpet', 8, "c5:.5 a5:1 g#5:.25 a5:.25 c6:1.5 a5:.5 | g5:1 e5:.5 c5:.5 e5:2 | a4:.5 f5:1 e5:.25 f5:.25 a5:1.5 f5:.5 | f5:1 d5:.5 bb4:.5 d5:2", 102)
    s.mel('hi', 8, "c5:.5 a5:1 g#5:.25 a5:.25 c6:1.5 a5:.5 | g5:1 e5:.5 c5:.5 e5:2 | a4:.5 f5:1 e5:.25 f5:.25 a5:1.5 f5:.5 | f5:1 d5:.5 bb4:.5 d5:2", 100)
    s.mel('horn', 12, "g4:2 bb4 | a4:2 f4 | g4:2 bb4:1 eb5 | c#5:4", 104); s.arp('hi', (0, 1, 2, 3, 2, 1, 2, 3), 12, 20, 67, 88, .25, .7); s.arp('xylo', (0, 2, 1, 3), 12, 16, 64, 70, .25)
    s.mel('trumpet', 16, "d5:.75'> d5:.25' f5:.5' a5 d6:2 | d6:1.5 c6:.5 bb5:2 | bb5:.75' bb5:.25' a5:.5' g5 d5:2 | e5:.5 f5 g5 a5 c#6:2", 100); s.mel('horn', 16, "d5:.75'> d5:.25' f5:.5' a5 d6:2 | d6:1.5 c6:.5 bb5:2 | bb5:.75' bb5:.25' a5:.5' g5 d5:2 | e5:.5 f5 g5 a5 c#6:2", 100, -12)
    timp(s, 0, 20, 'X..x..x.', 96); s.line('taiko', 'x..x..x.x.x...x.', 0, 20, 40, 100, .5)
    s.drums({'s': 'x.gxx.g.x.gxxgxx', 'k': 'x.....x.....x...', 'cr': 'x' + '.' * 63}, 0, 20, 78, .25)
    s.layer = 1; s.inst('kit2', 'kit', 105, 0, 40); s.inst('ch2', 'choir', 100, 0)
    s.drums({'ft': 'x.x.x.xxx.x.x.xx', 'cr2': 'x' + '.' * 31, 'ht': '.............x.x'}, 0, 20, 90, .25, 'kit2'); s.pad('ch2', 0, 20, 64, 3, 90); s.comp('brass', '.x.x.x.x', 0, 20, 64, 3, 85, ln=.5)
    return s


@cue(0.115, 0.8, perc=3, kit=2, pad=3)
def maid():
    # Colossal, mechanical, and faintly domestic: the villain's march dressed as a hoover commercial.
    s = band(Score(92, 12), 'trombone:112:.25', 'tuba:112:.1', 'horn:110:-.3', 'trumpet:98:.2', 'choir:105:0:80', 'low=strings:108:.3', 'strings:100:-.4', 'church:80:0:80', 'timp:115:0', 'glock:80:.4', 'bass:105:.4', 'brass:95:0')
    s.chords("Bbm | Bbm | Gb | F | Bbm | Ebm | Gb F | Bbm | Db | Ab | Gb | F7")
    s.line('low', '1.1.1.11', 0, 12, 41, 100, ln=.7); s.line('tuba', 'x---x---', 0, 12, 29, 105); s.line('bass', 'x.x.x.x.', 0, 12, 34, 95)
    s.pad('choir', 0, 12, 63, 4, 85); s.pad('church', 0, 12, 55, 3, 60); s.pad('strings', 4, 12, 70, 3, 75)
    s.mel('trombone', 0, VILL, 108, -2); s.mel('horn', 0, VILL, 104, -2)
    s.mel('trumpet', 4, VILL2, 100, 10); s.mel('trombone', 4, VILL2, 106, -2)
    # a saccharine jingle on top of all that iron
    j = "f5:1 ab5 f5 db5 | eb5:1 ab5 c6:2 | db6:1 bb5 gb5 bb5 | a5:2 c6:1 r"
    s.mel('glock', 8, j, 90, 12); s.mel('horn', 8, j, 100, -12); s.mel('strings', 8, j, 95)
    timp(s, 0, 12, 'X...X.xx', 100); s.roll('timp', 46, 2, 41, 50, 120)
    s.drums({'k': 'X...x...', 's': '....X..g', 'cr': 'x' + '.' * 15, 'ch': '.......o'}, 0, 12, 90)
    return s


@cue(0.115, 0.75, perc=3, kit=2, comp=2, pad=2)
def duel():
    s = band(Score(132, 16, tr=-1), 'choir:108:0:80', 'low=strings:108:.3', 'hi=strings:100:-.4', 'trombone:110:.3', 'horn:110:-.3', 'trumpet:100:.2', 'tuba:105:.1', 'bass:105:.4', 'timp:112:0', 'trem:90:-.2', 'piano:100:0')
    s.chords(VILL_CH + ' | ' + VILL2_CH + " | Ab | Eb | Fm | Cm | Db | Ab/C | Ddim | G7")
    s.arp('low', (0, 0, 2, 0, 1, 0, 2, 3), 0, 16, 45, 98, .5, .6); s.line('piano', '1.1.1.11', 0, 16, 33, 100); s.line('bass', 'x..x..x.', 0, 16, 33, 100); s.line('tuba', 'x---x---', 0, 16, 29, 95)
    s.mel('choir', 0, VILL, 110, 12); s.mel('trombone', 0, VILL, 104); s.mel('choir', 4, VILL2, 110, 12); s.mel('horn', 4, VILL2, 104)
    s.pad('trem', 0, 8, 64, 3, 70)
    H = "eb5:.5 c6:1 b5:.25 c6:.25 eb6:1.5 c6:.5 | bb5:1 g5:.5 eb5:.5 g5:2 | c5:.5 ab5:1 g5:.25 ab5:.25 c6:1.5 ab5:.5 | g5:1 eb5:.5 c5:.5 eb5:2 | f5:2 ab5:1 db6 | c6:2 ab5 | ab5:1 f5 d5 f5 | g5:2 b5:1 d6"
    s.mel('trumpet', 8, H, 100, -12); s.mel('hi', 8, H, 104); s.mel('horn', 8, H, 100, -12); s.pad('choir', 8, 16, 62, 4, 95); s.comp('trombone', 'x..x..x.', 8, 16, 52, 3, 92)
    timp(s, 0, 16, 'X.xxX.x.', 98); s.roll('timp', 62, 2, 42, 60, 120)
    s.drums({'k': 'X..x..x.', 's': '..x...x.', 'cr': 'x' + '.' * 31}, 0, 16, 88)
    s.layer = 1; s.inst('kit2', 'kit', 105, 0, 40); s.inst('s2', 'strings', 100, -.3)
    s.drums({'s': 'xgxgxgxxxgxgxxxx', 'ft': 'x..x..x.x..x..x.'}, 0, 16, 85, .25, 'kit2'); s.arp('s2', (3, 2, 1, 0, 1, 2, 3, 4), 0, 16, 64, 90, .25, .7)
    return s


@cue(0.115, 0.6, kit=4, comp=2)
def escape():
    s = band(Score(160, 20), 'low=strings:108:.3', 'hi=strings:102:-.4', 'brass:105:.1', 'trumpet:102:.2', 'horn:108:-.3', 'trombone:105:.3', 'bass:105:.4', 'timp:110:0', 'xylo:85:.3', 'piccolo:72:0', 'synbass:80:0:20')
    s.chords("Em | Em | C | D | Em | Em | Am B7 | Em | G | D | Em | C | Am | Em | F | B7 | Em | C | Am | B7")
    s.line('low', '11111151', 0, 20, 45, 98, ln=.55); s.line('synbass', '18181818', 0, 20, 33, 80, ln=.6); s.line('bass', 'x.x.x.x.', 0, 20, 33, 95)
    s.comp('brass', 'x..x..x...x.x...', 0, 20, 60, 3, 90, .25, 1.2)
    alarm = "b5:.5' e6' b5' e6' b5' e6' g5:1 | f#5:.5' g5' a5' g5' f#5:1 e5 | g5:.5' c6' g5' c6' g5' c6' e5:1 | f#5:.5' g5' a5' b5' a5:2"
    s.mel('hi', 0, alarm, 100, leg=.7); s.mel('xylo', 0, alarm, 85); s.mel('trumpet', 4, alarm, 96, -12, leg=.7); s.mel('piccolo', 4, alarm, 66, leg=.7)
    H = "d5:.5 b5:1 a#5:.25 b5:.25 d6:1.5 b5:.5 | a5:1 f#5:.5 d5:.5 f#5:2 | b4:.5 g5:1 f#5:.25 g5:.25 b5:1.5 g5:.5 | g5:1 e5:.5 c5:.5 e5:2"
    s.mel('trumpet', 8, H, 102, -12); s.mel('horn', 8, H, 100, -12); s.mel('hi', 8, H, 96)
    s.mel('horn', 12, "a4:1 c5 e5 c5 | b4:1 e5 g5 e5 | f5:2 e5:1 c5 | d#5:4", 104); s.arp('hi', (0, 1, 2, 3, 4, 5, 4, 3), 12, 16, 64, 90, .25, .7)
    s.mel('hi', 16, alarm, 100, leg=.7); s.mel('trumpet', 16, alarm, 96, -12, leg=.7); s.mel('xylo', 16, alarm, 85)
    s.comp('trombone', 'x...x.x.', 0, 20, 50, 2, 90)
    timp(s, 0, 20, 'x.x.x.xx', 94); s.drums({'k': 'x...x...', 's': '..X...X.', 'h': 'xxxxxxxx', 'cr': 'x' + '.' * 31}, 0, 20, 86)
    s.layer = 1; s.inst('kit2', 'kit', 105, 0, 30); s.inst('t2', 'taiko', 110, 0)
    s.drums({'s': 'g.g.g.ggg.g.gggg', 'oh': '..x...x...x...x.', 'ft': 'x.....x.x.....x.'}, 0, 20, 90, .25, 'kit2'); s.line('t2', 'x.xxx.xx', 0, 20, 40, 100)
    return s


@cue(0.115, 0.85, 64, perc=2, pad=2)
def triumph():
    s = band(Score(108, 12, tr=2), 'trumpet:104:.2', 'horn:110:-.3', 'trombone:100:.35', 'tuba:100:.2', 'strings:100:-.4', 'hi=strings:104:-.2', 'cello:100:.4', 'bass:100:.5', 'timp:112:0', 'glock:72:.3', 'choir:95:0:80', 'flute:85:0', 'harp:95:-.5', 'brass:90:0')
    s.chords(HERO_CH + ' | ' + HERO2_CH + " | Ab | Bb | F G | C")
    for bar, m in ((0, HERO), (4, HERO2)):
        s.mel('trumpet', bar, m, 100); s.mel('hi', bar, m, 104); s.mel('horn', bar, m, 98, -12); s.mel('glock', bar, m, 62, 12); s.mel('flute', bar, m, 64, 12)
    C = "c6:2 eb6:1.5 c6:.5 | d6:2 f6:1.5 d6:.5 | c6:1 a5 b5 d6 | c6:3 r:1"
    s.mel('trumpet', 8, C, 104, -12); s.mel('hi', 8, C, 104); s.mel('horn', 8, C, 100, -12); s.mel('glock', 8, C, 60)
    s.pad('strings', 0, 12, 62, 4, 78); s.pad('choir', 0, 12, 64, 4, 80); s.pad('trombone', 0, 12, 52, 3, 78)
    s.line('tuba', 'x--.5-x.', 0, 12, 31, 98); s.line('bass', 'x..xx.x.', 0, 12, 36, 95); s.line('cello', '15151515', 0, 12, 43, 84, ln=.7)
    timp(s, 0, 12, 'X..xx.x.', 96); s.roll('timp', 42, 2, 45, 60, 120); s.roll('timp', 46, 2, 45, 50, 110)
    for b in (0, 16, 32, 44): s.hit('cr', b, 110)
    s.drums({'s': 'x..xx.xx'}, 0, 11, 60); s.gliss('harp', 31, 1, 55, 90, 64, (0, 2, 3, 5, 7, 8, 10)); s.gliss('harp', 43, 1, 55, 90, 72)
    return s


@cue(0.095, 0.4, kit=3, bass=1)
def diner():
    # Roadside boogie.
    s = band(Score(132, 12, swing=0.16), 'piano:105:-.25:35', 'lh=piano:100:-.1:30', 'upright:110:0:20', 'tenor:100:.25:40', 'cleangtr:90:.45:35', 'organ:70:.3:40')
    s.chords("F7 | Bb7 | F7 | F7 | Bb7 | Bb7 | F7 | D7 | Gm7 | C7 | F7 D7 | Gm7 C7")
    s.line('upright', '1 3 5 6 8 6 5 3'.replace(' ', ''), 0, 10, 33, 98, .5, .8); s.line('upright', '1358', 10, 12, 33, 98, .5, .8)
    for i in range(96):
        t = i * .5; ch = s.at(t); r = ch.root(41); s.n('lh', t, .4, [r, r + (7, 7, 9, 9, 10, 10, 9, 9)[i % 8]], 70)
    s.comp('cleangtr', '.x.x.x.x', 0, 12, 62, 3, 66, ln=.4)
    s.drums({'k': 'x...x...', 's': '..x...x.', 'rd': 'x.xxx.xx'}, 0, 12, 78)
    p1 = "c6:.5 a5 f5 ab5 a5 f5 d5 c5 | d5 f5 ab5:1 g5:.5 f5 d5:1 | c5:.5 eb5 e5 f5 a5:1 f5 | r:2 c5:.5 d5 f5 g5"
    s.mel('piano', 0, p1, 96); s.mel('piano', 0, p1, 70, -12)
    s.mel('tenor', 4, "f4:.5 ab4 bb4 d5 f5:1 d5 | db5:.5 bb4 ab4 f4 ab4:1.5 r:.5 | a4:.5 c5 d5 f5 eb5 c5 a4 f4 | f#4:1 a4 c5 d5 | d5:.5 bb4 g4 bb4 d5:1 f5 | e5:.5 c5 bb4 g4 e4:1 g4", 98)
    s.mel('piano', 10, "a5:.5 f5 c5 a4 f#5 a5 c6 a5 | bb5 g5 d5 bb4 c6:1 r", 96); s.comp('piano', '..x...x.', 4, 10, 64, 3, 70, ln=.5)
    s.pad('organ', 4, 10, 64, 3, 55)
    return s


@cue(0.1, 0.4, kit=-2, comp=2)
def ragtime():
    s = band(Score(184, 24, tr=-4), 'piano:110:0:35', 'lh=piano:105:-.15:35', 'tuba:90:.1:30', 'banjo:70:.4:30', 'clarinet:85:-.3:40', 'xylo:75:.3:40', 'trombone:80:.2:40')
    A = "C | C | A7 | A7 | D7 | G7 | C | G7 | C | C7 | F | F#dim7 | C/G | A7 | D7 G7 | C"
    s.chords(A + " | F | F | C | A7 | D7 | G7 | C | G7")
    for i in range(96):
        ch = s.at(i)
        if i % 2 == 0: r = ch.root(36) + (7 if i % 4 == 2 and ch.root(36) < 41 else -5 if i % 4 == 2 else 0); s.n('lh', i, .8, [r, r + 12], 84); s.n('tuba', i, .6, r if r < 46 else r - 12, 70)
        else: s.n('lh', i, .5, ch.voice(57, 3), 72); s.n('banjo', i, .4, ch.voice(64, 3), 60)
    m = "e5:.5 g5 c6:1 g5:.5 e5:1 g5:.5 | c6:.5 b5 c6 g5:1 e5:.5 c5:1 | c#5:.5 e5 a5:1 e5:.5 c#5:1 e5:.5 | g5:.5 f#5 g5 e5:1 c#5:.5 a4:1 | f#5:.5 a5 c6:1 a5:.5 f#5:1 d5:.5 | f5:.5 g5 b5:1 g5:.5 f5:1 d5:.5 | e5:.5 g5 c6 e6:1 d6:.5 c6 g5 | b5:1 g5 f5 d5"
    m2 = "e5:.5 g5 c6:1 g5:.5 e5:1 g5:.5 | bb5:.5 a5 bb5 g5:1 e5:.5 c5:1 | a5:.5 c6 f6:1 c6:.5 a5:1 f5:.5 | a5:.5 c6 eb6:1 c6:.5 a5:1 f#5:.5 | g5:.5 c6 e6:1 c6:.5 g5:1 e5:.5 | g5:.5 e5 c#5 e5:1 g5:.5 a5:1 | f#5:.5 a5 c6 a5 f5 g5 b5 d6 | c6:1 g5:.5 e5 c5:1 r"
    m3 = "a5:1.5 c6:.5 a5:1 f5 | g5:.5 a5 c6 a5:1.5 f5:1 | g5:1.5 e5:.5 c5:2 | c#5:.5 e5 g5 a5:1.5 g5:1 | f#5:1 a5 c6 a5 | b5:1.5 a5:.5 g5:1 f5 | e5:.5 g5 c6 e6:1 c6:.5 g5 e5 | d5:1 f5 g5 b5"
    for bar, mm in ((0, m), (8, m2), (16, m3)): s.mel('piano', bar, mm, 98, leg=.85); s.mel('piano', bar, mm, 64, -12, leg=.85)
    s.mel('xylo', 8, m2, 70); s.mel('clarinet', 16, m3, 84); s.counter('trombone', 16, 24, 52, 76, (1.5, .5, 2))
    s.drums({'k': 'x...x...', 's': '..x...x.', 'wb': 'x..x..x.'}, 0, 24, 58)
    return s


@cue(0.08, 0.9, pad=2, arp=1)
def sad():
    s = band(Score(64, 8), 'oboe:95:-.1:85', 'slow:100:.2:85', 'strings:95:-.3:85', 'cello:100:.3:80', 'piano:95:-.2:80', 'horn:80:-.2:90', 'bass:90:.3:80', 'clarinet:90:.1:85')
    s.chords("Am | F | C/G | E7 | Am | Dm | F E7 | Am")
    # the love theme, bereft
    s.mel('oboe', 0, "c5:1.5 e5:.5 b5:1.5 a5:.5 | a5:3 g5:.5 f5:.5 | e5:1.5 g5:.5 c6:1.5 b5:.5 | g#5:3 r:1", 84)
    s.mel('strings', 4, "c5:1.5 e5:.5 b5:1.5 a5:.5 | f5:1.5 a5:.5 d6:1.5 c6:.5 | c6:1 a5 g#5 b5 | a5:3 r:1", 84)
    s.pad('slow', 0, 8, 57, 4, 55); s.line('bass', 'x-------', 0, 8, 33, 75, ln=1)
    s.arp('piano', (0, 2, 3, 4, 3, 2, 1, 2), 0, 8, 45, 52, .5, 3); s.counter('cello', 0, 8, 50, 74, (2, 2)); s.counter('horn', 4, 8, 57, 56, (4,))
    return s


@cue(0.09, 0.8, comp=5, pad=4, perc=3, bass=2)
def tension():
    s = band(Score(100, 16), 'low=strings:105:.3', 'trem:95:-.3:80', 'bass:105:.2', 'timp:105:0', 'horn:100:-.3:80', 'trombone:100:.3', 'piano:100:0:70', 'harp:90:-.4:80', 'clarinet:90:.1:80', 'tuba:95:0')
    s.chords("Cm | Cm | Cm | Db/C | Cm | Cm | Ab | G | Cm | Cm | Fm | Db | Ab | F#dim7 | G | G7")
    s.line('low', '1.11..1.', 0, 16, 43, 84, ln=.5); s.line('bass', 'x-------', 0, 16, 34, 80, ln=1)
    s.pad('trem', 0, 16, 67, 3, 50); s.line('timp', 'x..o....', 0, 16, 41, 76)
    s.line('piano', 'x.......', 0, 16, 28, 90, ln=4)
    # fragments of the villain
    s.mel('horn', 2, "c4:1 c4:.75 eb4:.25 g4:2 | ab4:3 r:1", 80); s.mel('clarinet', 4, "r:2 g4:.5 ab4 g4 eb4 | c4:3 r:1", 74)
    s.mel('horn', 6, "eb4:1.5 ab4:.5 c5:2 | b4:3 r:1", 84); s.mel('trombone', 10, "f3:1 f3:.75 ab3:.25 c4:2 | db4:3 r:1", 86)
    s.mel('horn', 12, "c5:2 eb5 | eb5:2 c5 | d5:4 | b4:2 r", 86); s.pad('trombone', 12, 16, 50, 3, 70)
    s.expr('trem', 0, 60, 70, 127); s.expr('trem', 60, 64, 127, 70)
    s.arp('harp', (0, None, None, 2, None, None, 4, None), 0, 16, 55, 56, .5, 2)
    s.roll('timp', 60, 4, 43, 30, 100)
    s.drums({'k': 'x..o....'}, 0, 16, 70)
    s.layer = 1; s.inst('kit2', 'kit', 100, 0, 40); s.inst('s2', 'strings', 100, -.3); s.inst('b2', 'brass', 90, .2)
    s.drums({'s': 'x.g.x.ggx.g.x.xx', 'ft': 'x.....x.x.......', 'h': 'x.x.x.x.x.x.x.x.'}, 0, 16, 80, .25, 'kit2'); s.arp('s2', (0, 1, 2, 1), 0, 16, 60, 84, .25, .6); s.comp('b2', 'x.....x.', 0, 16, 58, 3, 84)
    return s


@cue(0.09, 0.4, comp=2)
def shop():
    # Shopping-channel bossa.
    s = band(Score(124, 16), 'vibes:105:.25:50', 'nylon:100:-.35:40', 'upright:108:0:25', 'flute:95:.1:55', 'epiano:85:.4:40:40', 'marimba:85:-.2:40', 'whistle:75:0:50', 'strings:75:0:60')
    s.chords("Cmaj7 | Cmaj7 | D7 | D7 | Dm7 | G7 | Cmaj7 | G7 | Fmaj7 | Fm6 | Em7 | A7 | Dm7 | G7 | C6 | Dm7 G7")
    s.comp('nylon', 'x..x..x...x..x..', 0, 16, 60, 4, 74, .5, 1.2); s.line('upright', '1-.51-.5', 0, 16, 33, 96, ln=.9)
    s.drums({'clave': 'x..x..x...x..x..', 'shk': 'xoxoxoxo', 'k': 'x..xx..x', 'rim': 'x..x..x...x..x..'}, 0, 16, 62)
    m = "e5:1.5 g5:.5 r b5:1 g5:.5 | e5:3 r:1 | f#5:1.5 a5:.5 r c6:1 a5:.5 | f#5:3 r:1 | f5:1.5 a5:.5 r c6:1 a5:.5 | g5:1 f5 d5 b4 | c5:.5 e5 g5 b5:1.5 r:1 | r:2 d5:.5 e5 f5 g5"
    m2 = "a5:1.5 g5:.5 f5:1 c5 | ab5:1.5 g5:.5 f5:2 | g5:1.5 e5:.5 d5:1 b4 | c#5:1 e5 g5:2 | f5:.5 e5 f5 a5:1 f5:.5 d5:1 | b4:.5 d5 f5 a5:1 g5:.5 f5:1 | e5:3 r:1 | r:4"
    s.mel('vibes', 0, m, 96); s.mel('flute', 8, m2, 90); s.mel('vibes', 8, m2, 60, -12); s.mel('whistle', 4, "f5:1.5 a5:.5 r c6:1 a5:.5 | g5:1 f5 d5 b4 | c5:.5 e5 g5 b5:1.5 r:1", 60)
    s.comp('epiano', '...x.....x......', 0, 16, 67, 3, 55); s.pad('strings', 8, 16, 67, 3, 48)
    s.arp('marimba', (0, 2, 4, 2, 1, 3, 4, 3), 14, 16, 60, 70, .5)
    return s


@cue(0.105, 0.5, kit=2, bass=1)
def circus():
    s = band(Score(168, 24), 'calliope:90:-.2:45', 'trumpet:98:.25:45', 'trombone:105:.3:45', 'tuba:108:0:35', 'clarinet:98:-.3:45', 'piccolo:78:0:45', 'xylo:90:.35:45', 'glock:70:-.4:45', 'horn:95:-.1:45')
    s.chords("F | F | C7 | C7 | C7 | C7 | F | F | F | F7 | Bb | Bdim7 | F/C | D7 | G7 C7 | F | Bb | Bb | F | F | G7 | G7 | C7 | C7")
    s.line('tuba', 'x...5...', 0, 24, 31, 104, ln=1.3); s.comp('horn', '..x...x.', 0, 24, 60, 3, 84, ln=.8); s.comp('calliope', '..x...x.', 0, 24, 67, 3, 60, ln=.7)
    m = "c6:1 a5:.5 f5 a5:1 c6 | f6:1.5 e6:.5 d6:1 c6 | bb5:1 g5:.5 e5 g5:1 bb5 | e6:3 r:1 | c6:1 bb5:.5 g5 e5:1 g5 | c6:1.5 bb5:.5 a5:1 g5 | a5:1 f5:.5 a5 c6:1 a5 | f5:2 r:1 c5"
    m2 = "c6:1 a5:.5 f5 a5:1 c6 | eb6:1.5 d6:.5 c6:1 a5 | bb5:1 d6 f6 d6 | d6:1 b5 g#5 b5 | c6:1 a5 f5 a5 | c6:1 a5 f#5 a5 | b5:1 g5 bb5 e5 | f5:1 a5 f5 r"
    m3 = "d5:2 f5 | bb5:3 a5:1 | a5:2 f5 | c5:4 | d5:1 g5 b5 g5 | d6:2 b5 | c6:1 bb5 g5 e5 | c5:.5 d5 e5 f5 g5 a5 bb5 b5"
    s.mel('trumpet', 0, m, 96, -12, leg=.8); s.mel('xylo', 0, m, 90); s.mel('clarinet', 0, m, 84, -12, leg=.8)
    s.mel('trumpet', 8, m2, 98, -12, leg=.8); s.mel('piccolo', 8, m2, 64, leg=.8); s.mel('xylo', 8, m2, 90); s.mel('calliope', 8, m2, 70, -12)
    s.mel('trombone', 16, m3, 108, -12); s.mel('clarinet', 16, m3, 90); s.mel('glock', 16, m3, 60, 12)
    s.bend('trombone', 0, 0)
    for b in (14, 30, 62):
        s.bend('trombone', b - .05, -2); s.n('trombone', b, 1.8, 53, 104); s.slide('trombone', b, b + 1.2, -2, 0)
    s.drums({'k': 'x...x...', 's': '..x.x.x.', 'cr': '..x...x.'}, 0, 24, 62); s.hit('cr', 0, 110); s.hit('cr2', 64, 105)
    return s
