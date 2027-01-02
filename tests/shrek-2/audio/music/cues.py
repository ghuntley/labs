"""The score: one function per MUSIC id. Layer 0 is the bed, 1 the tune, 2 the drive."""
from score import Cue, parse, shift
from themes import MAIN, MAIN_B, MAIN_MIN, LOVE, LOVE_B, LOVE_MIN, FAIRY, FAIRY_SWEET, PRINCE, PUSS, CHATTER

CUES = {}
def cue(fn): CUES[fn.__name__] = fn; return fn

# rhythms
OOM = [(0, 1, 0), (2, 1, 2)]
FOUR = [(0, 1, 0), (1, 1, 0), (2, 1, 2), (3, 1, 0)]
EIGHTS = [(i / 2, .5, 0) for i in range(8)]
POP = [(0, 1.5, 0), (1.5, .5, 0), (2, 1, 2), (3, .5, 7), (3.5, .5, 2)]
DRIVE = [(0, .75, 0), (.75, .75, 0), (1.5, .5, 0), (2, .75, 0), (2.75, .75, 2), (3.5, .5, 0)]
OFF = [(i + .5, .4) for i in range(4)]
BACK = [(1, .5), (3, .5)]
WALTZ = [(1, .6), (2, .6)]


def form(c, *sections):
    """Lays themes end to end: (theme, transpose). -> start bars."""
    at, out = 0, []
    for th, *tr in [(s if isinstance(s[0], tuple) else (s, 0)) for s in sections]:
        out.append(at); c.prog(th[0], at, tr[0] if tr else 0); at += len(th[0].split('|'))
    assert at == c.bars, (c.name, at, c.bars)
    return out


def head(th, bars, meter=4): return '|'.join(th[1].split('|')[:bars])
def tail(th, bars): return '|'.join(th[1].split('|')[-bars:])


def tutti(c, b, th, tr=0, layer=1, v=92, big=True):
    c.mel('vln', b, th[1], layer, v, tr); c.mel('hn', b, th[1], layer, v, tr - 12, gain=-1)
    if big: c.mel('tpt', b, th[1], layer, v - 8, tr - 12 if tr > -3 else tr, gain=-5); c.mel('fl', b, th[1], layer, v - 10, tr + 12 if tr < 0 else tr, gain=-6)


def gallop(c, b0, b1, layer=0, v=72, gain=-2):
    c.ost('vc_s', b0, b1, layer, 'X.xxX.xxX.xxX.xx', (0, 0, 0, 2, 2, 2), .25, 43, v, gain)
    c.ost('vla_s', b0, b1, layer, 'x.x.x.x.', (1, 2), .5, 55, v - 8, gain - 3)


def run8(c, b0, b1, layer=0, v=74, gain=-2, inst='vc_s', lo=40):
    c.ost(inst, b0, b1, layer, 'XxxxXxxx', (0, 0, 2, 0, 3, 0, 2, 0), .5, lo, v, gain)


def march(c, b0, b1, layer=2, v=70):
    c.drums('sn', 'X.ooX.o.X.ooX.xx', b0, b1, layer, .25, v); c.drums('bd', 'x...x...', b0, b1, layer, .5, v + 10)


def battle(c, b0, b1, layer=2, v=88):
    c.drums('taiko', 'X..x..x.X.x...x.', b0, b1, layer, .25, v); c.drums('tom', '....x.......x.xx', b0, b1, layer, .25, v - 8)
    c.drums('tom2', '..x...x...x.x...', b0, b1, layer, .25, v - 14); c.drums('sn', '....X..o....X.oo', b0, b1, layer, .25, v - 12)


def crashes(c, bars, layer=2, v=85):
    for b in bars: c.hit('crash', c.bar(b), v, layer)


def brassbed(c, b0, b1, layer=2, v=70, gain=-5):
    c.pad('tbn', b0, b1, layer, 48, 2, v, gain); c.bass('tuba', b0, b1, layer, 'hold', v, 31, gain)


# ------------------------------------------------------------------ storybook and adventure
@cue
def title():
    c = Cue('title', 100, 24, 'D', hall=2.6, lufs=-18); a, b, d = form(c, MAIN, MAIN_B, MAIN)
    c.strings(v=58, gain=-3); c.arp('harp', pat=(0, 2, 3, 4, 5, 4, 3, 2), lo=50, v=58, gain=-3)
    c.mel('hn', a, MAIN[1], v=82, tr=-12); c.mel('fl', a, MAIN[1], v=66, gain=-7)
    c.mel('vln', b, MAIN_B[1], v=84); c.mel('ob', b, MAIN_B[1], v=70, gain=-6); c.counter('vc', b, d, 1, 48, 64, -5)
    tutti(c, d, MAIN, v=90)
    c.mel('glock', d, MAIN[1], 1, 60, 12, gain=-6)
    run8(c, 0, 24, 2, 70, -5); brassbed(c, b, 24); c.pad('choir', d, 24, 2, 60, 3, 66, -4)
    c.timp(0, 24, 2, ((0, 88), (2.5, 70), (3, 76)), -3); march(c, b, 24, 2, 62); crashes(c, (0, 8, 16)); c.roll(c.bar(15), 4, 80, 2)
    c.counter('tbn', d, 24, 2, 50, 70, -6)
    return c


@cue
def storybook():
    c = Cue('storybook', 84, 16, 'F', hall=2.6, lufs=-20); form(c, (MAIN, 3), (MAIN_B, 3))
    c.arp('harp', pat=(0, 1, 2, 3, 4, 5, 4, 2), lo=48, v=56); c.pad('vla', lo=53, n=2, v=46, gain=-6); c.bass('vc', v=50, lo=41, gain=-5)
    c.mel('cel', 0, MAIN[1], v=70, tr=3, gain=-2); c.mel('fl', 0, MAIN[1], v=58, tr=3, gain=-6)
    c.mel('cl', 8, MAIN_B[1], v=72, tr=-9); c.mel('solo', 8, MAIN_B[1], v=60, tr=3, gain=-8)
    c.pad('vln', 0, 16, 2, 67, 2, 56, -5); c.pad('ooh', 0, 16, 2, 58, 3, 56, -4); c.counter('hn', 0, 16, 2, 53, 58, -6)
    c.hit('chimes', 0, 70, 1); c.gliss(c.bar(7) + 2, 2, 60, 91, 50, 1)
    return c


@cue
def heroic():
    c = Cue('heroic', 132, 24, 'D', hall=2.2, lufs=-18); form(c, MAIN, MAIN_B, MAIN)
    gallop(c, 0, 24); c.bass('cb', v=72, lo=33, gain=-3); c.pad('hn', lo=53, n=2, v=58, gain=-7); c.timp(0, 24, 0, ((0, 84), (2, 70)), -4)
    c.mel('hn', 0, MAIN[1], v=96, tr=-12); c.mel('tpt', 0, MAIN[1], v=80, tr=-12, gain=-6)
    c.mel('vln', 8, MAIN_B[1], v=92); c.mel('tbn', 8, MAIN_B[1], v=84, tr=-24, gain=-4)
    tutti(c, 16, MAIN, v=98)
    battle(c, 0, 24, 2, 80); brassbed(c, 0, 24); c.ost('vln_s', 0, 24, 2, 'Xxxx', (0, 2, 1, 2), .5, 67, 76, -6)
    c.pad('choir', 8, 24, 2, 60, 3, 70, -4); crashes(c, (0, 8, 16)); c.counter('tpt', 8, 16, 2, 62, 76, -8)
    return c


@cue
def pompous():
    c = Cue('pompous', 108, 16, 'Bb', hall=2.4, lufs=-19); form(c, PRINCE, PRINCE)
    c.bass('tuba_s', pat=[(0, .8, 0), (2, .8, 2)], v=84, lo=34); c.comp('hn_s', pat=[(1, .5), (3, .5)], lo=55, v=70, gain=-4)
    c.comp('vln_p', pat=[(.5, .4), (1.5, .4), (2.5, .4), (3.5, .4)], lo=62, n=2, v=60, gain=-6)
    c.mel('tpt', 0, PRINCE[1], v=92, gain=-1); c.mel('hn', 0, PRINCE[1], v=80, tr=-12, gain=-5)
    c.mel('vln', 8, PRINCE[1], v=90); c.mel('tpt', 8, PRINCE[1], v=88, gain=-3); c.mel('fl', 8, PRINCE[1], v=70, tr=12, gain=-8)
    march(c, 0, 16, 2, 74); c.timp(0, 16, 2, ((0, 95), (1.5, 70), (2, 85)), -3); c.pad('tbn', 0, 16, 2, 46, 3, 72, -5)
    c.mel('glock', 0, PRINCE[1], 2, 70, 12, gain=-5); c.mel('glock', 8, PRINCE[1], 2, 70, 12, gain=-5); crashes(c, (0, 8))
    return c


@cue
def fanfare():
    th = ('Bb | Eb | F | Bb | Gm | Eb | F7 | Bb',
          "F4:1/3 F4 F4 Bb4:1.5 D5:.5 F5:1 | G5:1.5 F5:.5 Eb5:1 G5:1 | A5:.75 G5:.25 F5:1 C5:.5 F5:.5 A5:1 | Bb5:3 r:1 | "
          "G5:1/3 G5 G5 Bb5:1.5 A5:.5 G5:1 | Eb5:1 G5:1 Bb5:2 | A5:.75 Bb5:.25 C6:1 A5:1 F5:1 | Bb5:3 r:1")
    c = Cue('fanfare', 116, 8, 'Bb', hall=2.6, lufs=-17); form(c, th)
    c.timp(0, 8, 0, ((0, 100), (1, 70), (1.5, 70), (2, 90), (3, 80))); c.pad('tbn', lo=50, n=3, v=80, gain=-3); c.bass('tuba', v=84, lo=34, gain=-2)
    c.mel('tpt', 0, th[1], v=104); c.part('tpt', 1, -4, -0.2, name='tpt2').mel(0, th[1], 92, harm=-2)
    c.mel('hn', 0, th[1], v=92, tr=-12, gain=-3)
    c.drums('sn', 'X.ooX.o.XoXoXxxx', 0, 8, 2, .25, 76); crashes(c, (0, 3, 4, 7), 2, 95); c.strings(0, 8, 2, 80, gain=-3, bass=False)
    return c


@cue
def kingdom():
    th = ('C | G/B | Am | F | C/E | F | Dm7 | G', "E5:1 G5:1 C6:1.5 B5:.5 | B5:1 G5:1 D5:2 | C5:1 E5:1 A5:1.5 G5:.5 | A5:3 r:1 | G5:1 C6:1 E6:1.5 D6:.5 | C6:1 A5:1 F5:2 | F5:1 A5:1 G5:1 F5:1 | D5:3 r:1")
    c = Cue('kingdom', 112, 24, 'C', hall=2.5, lufs=-18.5); form(c, th, (MAIN, -2), th)
    c.strings(v=60, gain=-3); c.arp('harp', pat=(0, 2, 4, 5, 3, 4, 5, 6), lo=48, v=58, gain=-4)
    c.comp('hn_s', pat=[(0, .7, 8), (1.5, .4), (2, .7)], lo=55, n=2, v=66, gain=-7)
    c.mel('hn', 0, th[1], v=88, tr=-12); c.mel('vln', 0, th[1], v=76, tr=-12, gain=-5)
    tutti(c, 8, MAIN, -2, v=88, big=False)
    c.mel('vln', 16, th[1], v=88, tr=-12); c.mel('fl', 16, th[1], v=76, gain=-5); c.mel('tpt', 16, th[1], v=78, tr=-12, gain=-6)
    c.timp(0, 24, 2, ((0, 90), (1.5, 70), (2, 84)), -3); march(c, 0, 24, 2, 64); brassbed(c, 0, 24); c.pad('choir', 8, 24, 2, 60, 3, 66, -4)
    c.mel('glock', 16, th[1], 2, 64, gain=-5); crashes(c, (0, 8, 16)); c.hit('bells', 0, 70, 2, 72)
    return c


@cue
def adventure():
    th = ('G | F | C | G | Em | C | D | D', "D5:.75 G5:.75 B5:.5 A5:1 G5:1 | A5:.75 F5:.75 C5:.5 F5:2 | E5:.75 G5:.75 C6:.5 B5:1 G5:1 | B5:3 r:1 | G5:.75 B5:.75 E6:.5 D6:1 B5:1 | C6:.75 G5:.75 E5:.5 G5:2 | F#5:1 A5:1 D6:1.5 C6:.5 | A5:3 r:1")
    c = Cue('adventure', 126, 24, 'G', 'mix', lufs=-18.5); form(c, th, (MAIN_B, 5), th)
    c.ost('vc_s', pat='X..x..x.X..x..x.', tones=(0, 0, 2, 0, 3, 2), step=.25, lo=43, v=76, gain=-2)
    c.ost('vla_s', pat='..x...x...x...x.', tones=(1, 2), step=.25, lo=55, v=66, gain=-5); c.bass('cb', v=70, lo=31, gain=-4)
    c.drums('frame', 'x..x..x.', v=70, gain=-4)
    c.mel('hn', 0, th[1], v=90, tr=-12); c.mel('cl', 0, th[1], v=74, tr=-12, gain=-6)
    c.mel('vln', 8, MAIN_B[1], v=88, tr=-7); c.mel('fl', 8, MAIN_B[1], v=74, tr=5, gain=-6)
    c.mel('vln', 16, th[1], v=92, tr=-12); c.mel('tpt', 16, th[1], v=84, tr=-12, gain=-5); c.mel('hn', 16, th[1], v=86, tr=-12, gain=-4)
    battle(c, 0, 24, 2, 78); brassbed(c, 0, 24); c.timp(0, 24, 2, ((0, 88), (1.5, 74), (3, 74)), -4); crashes(c, (0, 8, 16))
    c.ost('vln_s', 0, 24, 2, 'Xxxxxx', (0, 1, 2, 3, 2, 1), .5, 67, 72, -7)
    return c


@cue
def travel():
    th = ('A | E/G# | F#m | D | A | C#m | Bm E | A', "C#5:.5 E5:.5 A5:1 G#5:.5 A5:.5 E5:1 | B4:.5 E5:.5 G#5:1.5 F#5:.5 E5:1 | F#5:.5 A5:.5 C#6:1 B5:.5 A5:.5 F#5:1 | A5:2 F#5:1 r:1 | C#5:.5 E5:.5 A5:1 B5:.5 C#6:.5 A5:1 | G#5:1 E5:1 C#5:2 | D5:.5 F#5:.5 B5:1 G#5:.5 E5:.5 D5:1 | C#5:3 r:1")
    c = Cue('travel', 116, 24, 'A', hall=1.8, lufs=-19); form(c, th, (MAIN, -5), th)
    c.strum('steel', pat='D.DU.UDU', v=66, gain=-3); c.bass('cb_p', pat=[(0, 1, 0), (1.5, .5, 0), (2, 1, 2), (3, 1, 1)], v=80, lo=33)
    c.drums('shaker', 'xoxoxoxo', v=70, gain=-3); c.drums('frame', 'x...x.x.', v=64, gain=-6)
    c.mel('fl', 0, th[1], v=82); c.mel('whistle', 0, th[1], v=60, gain=-10)
    c.mel('solo', 8, MAIN[1], v=82, tr=-5); c.mel('cl', 8, MAIN[1], v=66, tr=-5, gain=-7, harm=-2)
    c.mel('vln', 16, th[1], v=84, tr=-12); c.mel('ob', 16, th[1], v=70, gain=-7)
    c.strings(0, 24, 2, 62, gain=-5, bass=False); c.counter('hn', 0, 24, 2, 52, 66, -5)
    c.drums('tamb', '..x...x.', 0, 24, 2, v=76); c.drums('taiko', 'x.....x.', 0, 24, 2, v=66, gain=-6); c.arp('mar', 0, 24, 2, (0, 2, 1, 3), .5, 60, 60, -6)
    return c


@cue
def triumph():
    c = Cue('triumph', 120, 16, 'Eb', hall=2.5, lufs=-17.5); form(c, (MAIN, 1), (MAIN_B, 1))
    c.strings(v=74, gain=-2); run8(c, 0, 16, 0, 76, -4); c.timp(0, 16, 0, ((0, 96), (1.5, 76), (2, 88), (3, 80), (3.5, 80)), -3)
    c.pad('tbn', lo=50, n=3, v=74, gain=-5)
    tutti(c, 0, MAIN, 1, v=100); tutti(c, 8, MAIN_B, 1, v=98)
    c.pad('choir', 0, 16, 2, 60, 4, 80, -2); march(c, 0, 16, 2, 76); crashes(c, (0, 4, 8, 12), 2, 92)
    c.mel('glock', 0, MAIN[1], 2, 74, 13, gain=-4); c.mel('fl', 8, MAIN_B[1], 2, 74, 13, gain=-6)
    c.ost('hn_s', 0, 16, 2, 'X.xX.xX.', (0, 1, 2, 1), .5, 55, 80, -6)
    return c


# ------------------------------------------------------------------ home and heart
@cue
def swamp():
    th = ('G7 | C7 | G7 | G7 | C7 | C7 | G7 | D7', "D5:.5 F5:.5 G5:1 r:.5 F5:.5 D5:1 | E5:.75 G5:.25 Bb5:1 G5:1 r:1 | B4:.5 D5:.5 F5:.5 G5:.5 F5:1 D5:1 | G4:2 r:2 | G5:.5 E5:.5 C5:1 E5:.5 G5:.5 A5:1 | G5:1.5 E5:.5 C5:2 | D5:.5 F5:.5 G5:1 Bb5:.5 B5:.5 G5:1 | F#5:1 D5:1 r:2")
    c = Cue('swamp', 96, 16, 'G', 'mix', swing=.8, hall=1.4, lufs=-19.5); form(c, th, th)
    c.bass('tuba_s', pat=[(0, .8, 0), (2, .8, 2), (3.5, .4, 1)], v=82, lo=31); c.arp('banjo', pat=(0, 2, 3, 4, 1, 3, 2, 4), lo=55, v=62, gain=-2, ring=1)
    c.drums('wood', '..x...x.', v=60, gain=-6); c.drums('frame', 'x..x....', v=64, gain=-6)
    c.mel('bsn', 0, th[1], v=86, tr=-12); c.mel('cl', 4, tail(th, 4), v=66, gain=-8)
    c.mel('solo', 8, th[1], v=80); c.mel('harmonica', 8, th[1], v=60, gain=-10)
    c.strum('gtr', 0, 16, 2, 'D.xUD.xU', v=70, gain=-3); c.kit({'k': 'x...x...', 'r': '..x...x.', 'tamb': 'x.x.x.x.'}, 0, 16, 2, 'brush', v=80)
    c.comp('acc', 0, 16, 2, BACK, 55, 3, 60, -6); c.counter('cl', 8, 16, 2, 60, 60, -8, (1.5, .5, 2))
    return c


@cue
def home():
    c = Cue('home', 80, 16, 'G', hall=2.0, lufs=-20.5); form(c, (LOVE, 2), (LOVE_B, 2))
    c.arp('gtr', pat=(0, 2, 3, 4, 5, 4, 3, 2), lo=43, v=60, ring=3); c.bass('vc', v=50, lo=40, gain=-5); c.pad('vla', lo=55, n=2, v=44, gain=-8)
    c.mel('cl', 0, LOVE[1], v=74, tr=-10); c.mel('fl', 8, LOVE_B[1], v=72, tr=2); c.mel('ob', 12, tail(LOVE_B, 4), v=60, tr=-10, gain=-8)
    c.pad('vln', 0, 16, 2, 64, 2, 58, -5); c.counter('hn', 0, 16, 2, 50, 58, -6); c.arp('harp', 0, 16, 2, (0, 2, 4, 5), 1, 60, 52, -6)
    return c


@cue
def tender():
    c = Cue('tender', 72, 16, 'F', hall=2.6, lufs=-21); form(c, LOVE, LOVE_B)
    c.arp('grand', pat=(0, 2, 3, 4, 5, 4, 3, 2), lo=41, v=50, gain=-2, ring=4); c.pad('vla', lo=53, n=2, v=44, gain=-7); c.bass('vc', v=48, lo=40, gain=-6)
    c.mel('solo', 0, LOVE[1], v=70); c.mel('ob', 8, LOVE_B[1], v=70); c.mel('fl', 12, tail(LOVE_B, 4), v=56, tr=12, gain=-10)
    c.pad('vln', 0, 16, 2, 65, 3, 56, -5, sw=.4); c.counter('hn', 0, 16, 2, 50, 56, -6); c.bass('cb', 0, 16, 2, v=52, lo=29, gain=-5)
    c.arp('harp', 0, 16, 2, (0, 2, 4, 6), 1, 60, 50, -6)
    return c


@cue
def romance():
    c = Cue('romance', 76, 16, 'Ab', hall=2.8, lufs=-19.5); form(c, (LOVE, 3), (LOVE_B, 3))
    c.strings(v=58, gain=-3, sw=.3); c.arp('harp', pat=(0, 1, 2, 3, 4, 5, 6, 5), lo=44, v=56, gain=-3)
    c.mel('vln', 0, LOVE[1], v=84, tr=-9); c.mel('hn', 0, LOVE[1], v=66, tr=-9, gain=-8)
    c.mel('vln', 8, LOVE_B[1], v=88, tr=-9); c.mel('vc', 8, LOVE_B[1], v=80, tr=-21, gain=-3); c.mel('fl', 8, LOVE_B[1], v=66, tr=3, gain=-8)
    c.pad('ooh', 0, 16, 2, 58, 3, 62, -4); c.counter('hn', 8, 16, 2, 55, 70, -4); c.counter('cl', 0, 8, 2, 60, 62, -6, (2, 1, 1))
    c.roll(c.bar(7), 4, 64, 2); c.hit('cym', c.bar(8), 70, 2); c.gliss(c.bar(15) + 1, 2.5, 56, 92, 56, 2)
    return c


@cue
def sorrow():
    c = Cue('sorrow', 66, 12, 'F', 'min', hall=2.8, lufs=-21.5)
    end = ('Db | Bbm | C7sus4 C7 | Fm', "Ab5:2 F5:2 | Db5:2 F5:1.5 Eb5:.5 | F5:2 E5:2 | F5:4")
    form(c, LOVE_MIN, end)
    c.pad('vla', lo=53, n=2, v=48, gain=-4); c.bass('vc', v=54, lo=40, gain=-3); c.arp('grand', pat=(0, None, 2, 3, None, 4, None, None), lo=41, v=44, gain=-5, ring=5)
    c.mel('eh', 0, LOVE_MIN[1], v=74, tr=-12); c.mel('solo', 8, end[1], v=70)
    c.pad('vln', 0, 12, 2, 65, 2, 56, -4, sw=.5); c.bass('cb', 0, 12, 2, v=56, lo=29, gain=-4); c.counter('hn', 0, 12, 2, 50, 56, -7); c.pad('ooh', 4, 12, 2, 58, 3, 50, -7)
    return c


@cue
def heartbreak():
    c = Cue('heartbreak', 63, 12, 'D', 'min', hall=3.0, lufs=-20.5)
    end = ('Bb | Gm | A7sus4 A | Dm', "D5:2 F5:2 | G5:2 Bb5:1.5 A5:.5 | A5:2 G5:1 E5:1 | D5:4")
    form(c, MAIN_MIN, end)
    c.strings(v=60, gain=-2, sw=.4); c.arp('grand', pat=(0, 2, 4, 5), step=1, lo=38, v=52, gain=-5, ring=4)
    c.mel('vc', 0, MAIN_MIN[1], v=88, tr=-12); c.mel('vln', 4, tail(MAIN_MIN, 4), v=80, gain=-3); c.mel('vln', 8, end[1], v=86); c.mel('hn', 8, end[1], v=74, tr=-12, gain=-5)
    c.pad('choir', 0, 12, 2, 57, 3, 66, -3, sw=.5); brassbed(c, 4, 12, 2, 62, -7); c.roll(c.bar(7), 4, 70, 2); c.hit('bd', c.bar(8), 70, 2); c.timp(8, 12, 2, ((0, 70),), -5, 2)
    return c


@cue
def lonely():
    th = ('Am | Fmaj7 | C | G/B | Am | Dm7 | F | E7', "E5:2 C5:1 B4:1 | A4:3 r:1 | G4:1 C5:1 E5:1.5 D5:.5 | D5:3 r:1 | E5:2 A5:1 G5:1 | F5:2 D5:2 | C5:1.5 D5:.5 C5:1 A4:1 | G#4:3 r:1")
    c = Cue('lonely', 72, 16, 'A', 'min', hall=2.6, lufs=-21.5); form(c, th, th)
    c.arp('grand', pat=(0, 2, 4, 2), step=1, lo=45, v=48, ring=3); c.pad('pad', lo=52, n=3, v=40, gain=-10)
    c.mel('cl', 0, th[1], v=70); c.mel('solo', 8, th[1], v=68); c.mel('grand', 8, th[1], v=50, tr=12, gain=-10)
    c.pad('vla', 0, 16, 2, 55, 2, 50, -5); c.bass('vc', 0, 16, 2, v=56, lo=40, gain=-4); c.counter('fl', 0, 16, 2, 72, 50, -9)
    return c


@cue
def sacrifice():
    c = Cue('sacrifice', 69, 16, 'C', 'min', hall=3.0, lufs=-19.5)
    end = ('Ab | Eb/G | Fm | Cm | Db | Ab/C | G7sus4 | G', "C5:2 Eb5:2 | G5:3 F5:1 | Ab5:2 F5:2 | Eb5:4 | F5:2 Ab5:2 | G5:2 Eb5:2 | D5:4 | B4:4")
    form(c, (MAIN_MIN, -2), end)
    c.strings(v=62, gain=-2, sw=.4); c.pad('ooh', lo=55, n=3, v=58, gain=-5); c.timp(0, 16, 0, ((0, 64),), -8, 2)
    c.mel('hn', 0, MAIN_MIN[1], v=86, tr=-14); c.mel('vc', 0, MAIN_MIN[1], v=80, tr=-14, gain=-4)
    c.mel('vln', 8, end[1], v=88); c.mel('fl', 8, end[1], v=70, tr=12, gain=-8); c.mel('choir', 8, end[1], v=74, gain=-5)
    c.pad('choir', 0, 16, 2, 60, 3, 72, -3, sw=.4); brassbed(c, 0, 16, 2, 72, -5); c.timp(0, 16, 2, ((0, 88), (2.5, 66), (3, 74)), -4)
    c.hit('gong', 0, 70, 2); crashes(c, (8,), 2, 75); c.drums('taiko', 'x.......x...x...', 8, 16, 2, .5, 74, -4)
    return c


# ------------------------------------------------------------------ comedy
@cue
def comedy():
    th = ('F | D7 | Gm | C7 | F | Bb Bdim7 | F/C C7 | F', "F4:.5' A4:.5' C5:.5' r:.5 D5:.25 C5:.25 A4:.5' F4:.5' r:.5 | F#4:.5' A4:.5' C5:.5' D5:.5' C5:1 r:1 | G4:.5' Bb4:.5' D5:.5' r:.5 G5:.5 F5:.5 D5:.5' Bb4:.5' | C5:.5' E5:.5' G5:1 r:2 | "
          "A5:.5' G5:.5' F5:.5' C5:.5' A4:1 C5:1 | D5:.5' F5:.5' Bb5:1 Ab5:.5 F5:.5 D5:1 | C5:.5' F5:.5' A5:1 G5:.5 E5:.5 C5:1 | F5:.5' r:.5 F4:.5' r:2.5")
    c = Cue('comedy', 120, 24, 'F', hall=1.6, lufs=-19.5); form(c, th, (CHATTER, -2), th)
    c.bass('cb_p', pat=OOM, v=84, lo=33); c.comp('vla_p', pat=BACK, lo=55, n=3, v=70, gain=-3); c.drums('wood', '......x.......x.', step=.25, v=56, gain=-8)
    c.mel('bsn', 0, th[1], v=88, tr=-12); c.mel('cl_s', 0, th[1], v=70, gain=-7, leg=False)
    c.mel('cl', 8, CHATTER[1], v=84, tr=-2); c.mel('xylo', 8, CHATTER[1], v=64, tr=10, gain=-6)
    c.mel('vln_p', 16, th[1], v=90); c.mel('ob', 16, th[1], v=72, gain=-6); c.mel('bsn', 16, th[1], v=74, tr=-12, gain=-6)
    c.bass('tuba_s', 0, 24, 2, OOM, 80, 34, -4); c.comp('tbn_s', 0, 24, 2, [(1, .4), (3, .4), (3.5, .3, -10)], 50, 2, 70, -7)
    c.kit({'k': 'x...x...', 's': '..o...o.', 'h': 'x.x.x.x.'}, 0, 24, 2, 'brush', v=84); c.drums('tri', 'x...............', 0, 24, 2, v=70)
    c.counter('fl', 0, 24, 2, 74, 60, -9, (.5, .5, 1, 2))
    return c


@cue
def awkward():
    th = ('Dm | Dm | Bb | A | Dm | Gm6 | E7 | A7', "r:1 D4:.5' r:.5 F4:.5' E4:.5' r:1 | r:2 A3:.5' r:1.5 | r:1 D4:.5' F4:.5' r:.5 Bb4:.5' r:1 | A4:1.5 G#4:.5 A4:.5' r:1.5 | r:1 F4:.5' r:.5 E4:.5' D4:.5' r:1 | r:.5 E4:.5' G4:.5' r:2.5 | G#4:1 B4:.5' r:.5 D5:1 r:1 | C#5:.5' r:3.5")
    c = Cue('awkward', 92, 16, 'D', 'min', hall=1.5, lufs=-22); form(c, th, th)
    c.bass('cb_p', pat=[(0, .5, 0), (2.5, .5, 2)], v=76, lo=33); c.comp('vc_p', pat=[(1.5, .4)], lo=50, n=2, v=60, gain=-4)
    c.drums('wood', 'x...x...', v=50, gain=-10)
    c.mel('bsn', 0, th[1], v=84); c.mel('cl', 8, th[1], v=78, tr=12); c.mel('vla_p', 8, th[1], v=70, gain=-6)
    c.pad('vln_t', 0, 16, 2, 74, 2, 44, -12); c.comp('tbn', 0, 16, 2, [(3, .8)], 48, 2, 56, -10); c.drums('tri', '........x.......', 0, 16, 2, v=60, gain=-4)
    c.ost('mar', 0, 16, 2, '..x..x..', (0, 2), .5, 60, 56, -8)
    return c


@cue
def argument():
    th = ('Em | C | Am | B7 | Em | C7 | F#m7b5 B7 | Em', "E4:.5' E4:.5' G4:.5' B4:.5' r:2 | r:2 C5:.5' E5:.5' G5:.5' E5:.5' | A4:.5' A4:.5' C5:.5' E5:.5' r:2 | r:2 D#5:.5' F#5:.5' A5:.5' F#5:.5' | G4:.5 B4:.5 E5:1 D5:.5 B4:.5 G4:1 | Bb4:.5 C5:.5 E5:1 G5:1 E5:1 | F#5:.5 E5:.5 C5:1 B4:.5 D#5:.5 F#5:1 | E5:1 r:3")
    c = Cue('argument', 138, 24, 'E', 'min', hall=1.8, lufs=-19); form(c, th, (MAIN_MIN, 2), th)
    run8(c, 0, 24, 0, 76, -2, 'vc_s', 40); c.comp('vla_s', pat=[(.5, .4), (1.5, .4), (2.5, .4), (3.5, .4)], lo=55, n=2, v=70, gain=-5); c.bass('cb_s', pat=FOUR, v=76, lo=28, gain=-4)
    for b in (0, 16):
        c.mel('tbn', b, th[1], v=90, tr=-12, gain=-1); c.mel('bsn', b, th[1], v=80, tr=-12, gain=-5); c.mel('cl', b, th[1], v=80, gain=-5); c.mel('xylo', b, th[1], v=70, tr=12, gain=-6)
    c.mel('vln', 8, MAIN_MIN[1], v=90, tr=2); c.mel('tpt', 8, MAIN_MIN[1], v=80, tr=-10, gain=-6)
    c.timp(0, 24, 2, ((0, 92), (1, 70), (2, 86), (3.5, 76)), -3); c.drums('sn', 'X.o.x.ooX.o.x.xx', 0, 24, 2, .25, 70); crashes(c, (0, 8, 16))
    c.comp('hn_s', 0, 24, 2, [(0, .5, 10), (1.5, .5), (3, .5)], 55, 3, 80, -5); c.drums('xylo', '............xxxx', 0, 24, 2, .25, 60, -8, 88, 4)
    return c


# ------------------------------------------------------------------ intrigue
@cue
def tension():
    c = Cue('tension', 92, 16, 'C', 'min', hall=2.6, lufs=-21)
    c.prog('Cm | % | Ab | % | Cm | % | Db | G7 | Cm | % | Fm | % | Ab | F#dim7 | G7sus4 | G7')
    c.ost('vc_s', pat='X.xoX.xo', tones=(0,), lo=36, v=66, gain=-2); c.bass('cb', v=60, lo=28, gain=-3); c.pad('vla_t', lo=55, n=2, v=46, gain=-8, sw=.5)
    c.drums('bd_s', 'x.x.............', step=.5, v=80, gain=-2)
    m = "G4:3 Ab4:1 | G4:4 | Eb4:3 F4:1 | Eb4:4 | G4:3 C5:1 | B4:4 | Ab4:2 F4:2 | D4:4"
    c.mel('hn_m', 0, m, v=72); c.mel('cl', 8, "Eb5:3 D5:1 | C5:4 | Ab4:3 C5:1 | F5:4 | Eb5:2 C5:2 | Eb5:2 C5:2 | D5:4 | B4:4", v=70)
    c.ost('vln_s', 0, 16, 2, 'XoxoXoxo', (0, 2, 1, 2), .25, 67, 66, -7); c.pad('tbn', 0, 16, 2, 46, 2, 62, -6, sw=.6)
    c.drums('taiko', 'x.....x.x.......', 0, 16, 2, .5, 76, -4); c.timp(0, 16, 2, ((0, 80), (3.5, 64)), -5, 2); c.pad('vln_t', 0, 16, 2, 72, 2, 54, -9, sw=.6)
    return c


@cue
def scheme():
    c = Cue('scheme', 132, 32, 'C', 'min', meter=3, hall=2.2, lufs=-20); form(c, FAIRY, FAIRY)
    c.bass('cb_p', pat=[(0, 1, 0)], v=84, lo=31); c.comp('vla_p', pat=WALTZ, lo=55, n=3, v=68, gain=-3); c.pad('vc', lo=43, n=1, v=46, gain=-9)
    c.mel('bsn', 0, FAIRY[1], v=84, tr=-12); c.mel('cel', 0, FAIRY[1], v=60, gain=-8)
    c.mel('cl', 16, FAIRY[1], v=82); c.mel('ob', 24, tail(FAIRY, 8), v=70, gain=-6, harm=-2)
    c.pad('vln', 0, 32, 2, 67, 2, 58, -6); c.counter('hn', 0, 32, 2, 50, 64, -6); c.timp(0, 32, 2, ((0, 80),), -5, 2)
    c.bass('tuba_s', 0, 32, 2, [(0, 1, 0)], 74, 31, -6); c.drums('tri', 'x.....', 0, 32, 2, v=64, every=4); c.arp('harp', 0, 32, 2, (0, 1, 2, 3, 4, 5), .5, 55, 54, -7)
    return c


@cue
def mystery():
    c = Cue('mystery', 76, 16, 'E', 'min', hall=3.0, lufs=-21.5)
    c.prog('Emadd9 | % | Cmaj7#11 | % | Am9 | % | B7sus4 | B7 | Emadd9 | % | Cmaj7 | % | Fmaj7#11 | % | B7sus4 | B7')
    c.pad('glass', lo=52, n=3, v=50, gain=-6); c.bass('cb', v=52, lo=28, gain=-4); c.arp('cel', pat=(0, None, 2, None, 4, 3, None, None), lo=64, v=52, gain=-4)
    c.arp('harp', pat=(0, None, None, 2, None, None, 1, None), lo=52, v=50, gain=-5)
    m = "B4:2 G4:1 F#4:1 | E4:4 | r:1 G4:1 F#4:1 E4:1 | B4:4 | C5:2 B4:1 A4:1 | E4:4 | F#4:2 E4:2 | D#4:4"
    c.mel('fl', 0, m, v=68, tr=12); c.mel('vib', 8, m, v=70); c.mel('cl', 8, m, v=58, gain=-7)
    c.pad('vla_t', 0, 16, 2, 55, 2, 50, -7, sw=.6); c.ost('vc_p', 0, 16, 2, 'x..x..x.', (0, 2, 0), .5, 40, 66, -5); c.pad('ooh', 0, 16, 2, 60, 2, 50, -8)
    c.drums('frame', 'x.......', 0, 16, 2, v=66, gain=-5); c.hit('chimes', c.bar(8), 60, 2)
    return c


@cue
def noir():
    c = Cue('noir', 84, 16, 'C', 'min', swing=1, hall=1.8, lufs=-20)
    c.prog('Cm9 | % | Fm9 | % | Dm7b5 | G7b9 | Cm9 | G7b9 | Abmaj7 | % | Fm9 | Bb13 | Ebmaj7 | Dm7b5 G7b9 | Cm9 | Dm7b5 G7b9')
    c.walk('ubass', v=76, lo=34, gain=-3); c.kit({'ride': 'x.xxx.xx', 'p': '..x...x.'}, inst='brush', v=70, gain=-8)
    c.comp('grand', pat=[(0, 1.5), (2.5, 1, -8)], lo=53, n=4, v=62, gain=2)
    m = "r:1 G4:.5 Bb4:.5 C5:2 | Eb5:1.5 D5:.5 C5:1 r:1 | r:1 Ab4:.5 C5:.5 Eb5:2 | G5:2 F5:1 r:1 | F5:1.5 Eb5:.5 D5:1 C5:1 | B4:2 Ab4:1 G4:1 | C5:3 r:1 | r:4 | C5:1 Eb5:1 G5:2 | F5:1 Eb5:1 C5:2 | Ab5:2 G5:1 F5:1 | D5:3 r:1 | G4:1 Bb4:1 D5:2 | F5:2 D5:1 B4:1 | C5:3 r:1 | r:4"
    c.mel('tsax', 0, '|'.join(m.split('|')[:8]), v=84, tr=-12); c.mel('tpt_sm', 8, '|'.join(m.split('|')[8:]), v=80, gain=-2); c.mel('tsax', 8, '|'.join(m.split('|')[8:]), v=70, tr=-12, gain=-5)
    c.pad('vln', 0, 16, 2, 64, 3, 54, -6); c.comp('vib', 0, 16, 2, [(1.5, 1), (3.5, .5)], 62, 3, 56, -6); c.kit({'k': 'o..go..g', 's': '..o..go.'}, 0, 16, 2, 'brush', v=80)
    c.counter('tbn', 0, 16, 2, 48, 58, -8)
    return c


@cue
def sneak():
    c = Cue('sneak', 108, 16, 'G', 'min', hall=1.6, lufs=-21)
    c.prog('Gm | % | Cm | Gm | Eb | D7 | Gm | D7 | Gm | % | Cm | Cm | Am7b5 | D7 | Gm Eb | D7')
    c.bass('cb_p', pat=[(0, .5, 0), (1, .5, 2), (2, .5, 1), (3, .5, -1)], v=80, lo=31); c.comp('vln_p', pat=[(1.5, .3), (3.5, .3)], lo=62, n=2, v=58, gain=-6)
    c.kit({'r': '..o...o.', 'h': 'g.o.g.o.'}, inst='brush', v=70, gain=-4)
    m = "G3:.5' r:.5 Bb3:.5' A3:.5' G3:.5' r:1.5 | r:1 D4:.5' C#4:.5' D4:.5' r:1.5 | Eb4:.5' r:.5 D4:.5' C4:.5' G3:1 r:1 | Bb3:.5' r:3.5 | G3:.5' Bb3:.5' Eb4:.5' r:2.5 | F#3:.5' A3:.5' C4:.5' r:2.5 | D4:.5' C4:.5' Bb3:.5' A3:.5' G3:.5' r:1.5 | r:4"
    c.mel('bsn', 0, m, v=86); c.mel('cl', 8, m, v=80, tr=12); c.mel('bsn_s', 8, m, v=70, gain=-6)
    c.ost('mar', 0, 16, 2, 'x.ox.ox.', (0, 2, 1, 2), .5, 55, 60, -6); c.pad('vla_t', 0, 16, 2, 55, 2, 48, -9); c.comp('hn_m', 0, 16, 2, [(0, 1.5)], 50, 2, 58, -8)
    c.drums('bongo', '...x..x....x.x..', 0, 16, 2, .25, 66, -4); c.drums('frame', 'x.....x.', 0, 16, 2, v=66, gain=-6)
    return c


@cue
def heist():
    c = Cue('heist', 124, 24, 'D', 'dor', swing=.5, hall=1.5, lufs=-19)
    p = 'Dm9 | % | G13 | % | Dm9 | % | Bbmaj7 | A7b9'
    c.prog(' | '.join([p, 'Gm9 | % | Dm9 | % | Em7b5 | A7b9 | Dm9 | A7b9', p]))
    c.bass('ubass', pat=[(0, .75, 0), (.75, .25, 0), (1.5, .5, 2), (2.5, .5, 7), (3, .5, 3), (3.5, .5, 2)], v=88, lo=33)
    c.kit({'k': 'x..x..x.', 's': '..x..g.x', 'h': 'xoxoxoxo'}, v=80, gain=-3); c.comp('ep', pat=[(0, .5), (1.5, .5), (3, .4)], lo=55, n=4, v=62, gain=-5)
    m = "r:.5 D5:.5 F5:.5 A5:1 G5:.5 F5:.5 D5:.5 | E5:1.5 r:2.5 | r:.5 F5:.5 E5:.5 B4:1 D5:.5 F5:1 | E5:1.5 r:2.5 | A5:.5 A5:.5 r:.5 G5:.5 F5:.5 D5:.5 F5:1 | A5:1 C6:1 r:2 | Bb5:1.5 A5:.5 F5:1 D5:1 | C#5:1 E5:1 G5:1 r:1"
    m2 = "D5:2 F5:1 A5:1 | G5:3 r:1 | F5:2 E5:1 D5:1 | A4:3 r:1 | Bb4:1 D5:1 E5:1 G5:1 | G5:1.5 E5:.5 C#5:2 | D5:3 r:1 | r:2 E5:.5 F5:.5 G5:.5 G#5:.5"
    c.mel('fl', 0, m, v=86); c.mel('vib', 0, m, v=70, gain=-6); c.mel('tsax', 8, m2, v=84, tr=-12); c.mel('tpt_sm', 16, m, v=86); c.mel('fl', 16, m, v=76, tr=12, gain=-6)
    c.comp('brass', 0, 24, 2, [(0, .4, 10), (1.5, .4), (3.5, .4)], 58, 3, 78, -5); c.drums('bongo', 'x.oxo.xox.oxo.xx', 0, 24, 2, .25, 70, -3); c.drums('conga', '..x...x.', 0, 24, 2, v=74, gain=-3)
    c.ost('vln_s', 0, 24, 2, 'X.xX.xX.', (0, 2, 1, 3, 2), .5, 67, 72, -7); c.kit({'c': 'x' + '.' * 31, 'tamb': '..x...x.'}, 0, 24, 2, v=76, gain=-4)
    return c


# ------------------------------------------------------------------ magic
@cue
def fairy():
    c = Cue('fairy', 138, 32, 'C', meter=3, hall=2.6, lufs=-19.5); form(c, FAIRY_SWEET, FAIRY_SWEET)
    c.arp('harp', pat=(0, 2, 3, 4, 5, 4), lo=48, v=60); c.bass('vc_p', pat=[(0, 1, 0)], v=72, lo=40, gain=-3); c.pad('vla', lo=55, n=2, v=46, gain=-8)
    c.mel('cel', 0, FAIRY_SWEET[1], v=80); c.mel('fl', 0, FAIRY_SWEET[1], v=66, gain=-5)
    c.mel('vln', 16, FAIRY_SWEET[1], v=80, tr=-12); c.mel('glock', 16, FAIRY_SWEET[1], v=60, gain=-7); c.mel('ob', 16, FAIRY_SWEET[1], v=66, tr=-12, gain=-8)
    c.pad('ooh', 0, 32, 2, 60, 3, 60, -5); c.comp('hn', 0, 32, 2, WALTZ, 53, 2, 58, -9); c.bass('cb', 0, 32, 2, v=60, lo=28, gain=-6)
    c.drums('tri', 'x.....', 0, 32, 2, v=70, every=2); c.drums('sleigh', '..x.x.', 0, 32, 2, v=56, gain=-6)
    for b in (0, 16): c.hit('chimes', c.bar(b), 70, 1)
    return c


@cue
def wonder():
    th = ('E | F#/E | E | F#/E | C#m | A | B7sus4 | B', "B4:1 E5:1 G#5:2 | A#5:1.5 G#5:.5 F#5:2 | G#5:1 B5:1 E6:2 | C#6:3 r:1 | E5:1 G#5:1 C#6:2 | B5:1 A5:1 E5:2 | F#5:4 | D#5:3 r:1")
    c = Cue('wonder', 88, 16, 'E', 'lyd', hall=3.0, lufs=-20); form(c, th, th)
    c.strings(v=54, gain=-3, sw=.4); c.arp('cel', pat=(0, 2, 4, 6, 5, 4, 2, 1), lo=64, v=52, gain=-5); c.arp('harp', pat=(0, 2, 4, 5), step=1, lo=52, v=54, gain=-5)
    c.mel('fl', 0, th[1], v=76); c.mel('hn', 8, th[1], v=80, tr=-12); c.mel('vln', 8, th[1], v=72, tr=-12, gain=-5)
    c.pad('choir', 0, 16, 2, 59, 3, 64, -4, sw=.5); c.counter('hn', 0, 8, 2, 52, 62, -6); c.roll(c.bar(7), 4, 66, 2); c.hit('cym', c.bar(8), 72, 2)
    c.arp('glock', 8, 16, 2, (0, None, 2, None, 4, None, None, None), .5, 76, 50, -8); c.gliss(c.bar(15) + 2, 2, 64, 100, 56, 1)
    return c


@cue
def transformation():
    c = Cue('transformation', 100, 16, 'D', hall=3.0, lufs=-19)
    c.prog('D | E/D | D | E/D | Bm | G | Em | A | F | G/F | F | G/F | Dm | Bb | Gm | A7')
    c.arp('vln_s', pat=(0, 1, 2, 3, 2, 1, 2, 3), step=.25, lo=62, v=58, gain=-6); c.arp('harp', pat=(0, 1, 2, 3, 4, 5, 6, 7), step=.25, lo=50, v=54, gain=-5)
    c.strings(v=58, gain=-4, sw=.6); c.pad('choir', lo=57, n=3, v=60, gain=-5, sw=.6)
    m = "F#5:3 E5:1 | G#5:4 | A5:3 F#5:1 | B5:4 | D6:3 C#6:1 | B5:2 G5:2 | G5:2 B5:2 | A5:4"
    c.mel('hn', 0, m, v=84, tr=-12); c.mel('vln', 8, m, v=86, tr=-9); c.mel('tpt', 8, m, v=76, tr=-9, gain=-7); c.mel('fl', 8, m, v=70, tr=3, gain=-8)
    c.timp(0, 16, 2, ((0, 84), (1.5, 66), (2, 76), (3, 70), (3.5, 76)), -4); brassbed(c, 0, 16, 2, 70, -5); crashes(c, (0, 8, 12), 2, 80)
    c.arp('glock', 0, 16, 2, (0, 2, 3, 2), .5, 72, 56, -8); c.drums('taiko', 'x..x..x.', 8, 16, 2, v=76, gain=-5)
    for b in (7, 15): c.roll(c.bar(b), 4, 80, 2); c.gliss(c.bar(b) + 2, 2, 55, 96, 60, 0)
    return c


@cue
def forest():
    th = ('Em | D | C | B7 | Em | Am | C | B7', "E5:1.5 G5:.5 B5:2 | A5:1 F#5:1 D5:2 | E5:1.5 G5:.5 C6:1.5 B5:.5 | B5:3 r:1 | G5:1 F#5:.5 E5:.5 B4:2 | C5:1 E5:1 A5:2 | G5:1.5 E5:.5 C5:1 E5:1 | D#5:3 r:1")
    c = Cue('forest', 92, 16, 'E', 'min', hall=2.6, lufs=-20.5); form(c, th, th)
    c.arp('harp', pat=(0, 2, 3, 2, 4, 2, 3, 2), lo=45, v=56, gain=-2); c.bass('cb', v=54, lo=28, gain=-5); c.pad('vla', lo=52, n=2, v=46, gain=-7)
    c.drums('frame', 'x..x....', v=60, gain=-8)
    c.mel('cl', 0, th[1], v=76, tr=-12); c.mel('fl', 8, th[1], v=74); c.mel('vc', 8, th[1], v=66, tr=-24, gain=-6)
    c.ost('vc_s', 0, 16, 2, 'X.xx.xX.', (0, 0, 2, 0, 1), .5, 40, 70, -5); c.pad('hn', 0, 16, 2, 50, 2, 60, -7); c.drums('taiko', 'x.....x.x.......', 0, 16, 2, v=70, gain=-6)
    c.drums('frame2', '..x..x.x', 0, 16, 2, v=64, gain=-6); c.pad('vln_t', 0, 16, 2, 67, 2, 50, -10)
    return c


@cue
def factory():
    th = ('Bb | G7 | Cm | F7 | Bb | Eb Edim7 | Bb/F F7 | Bb', "Bb4:.5' D5:.5' F5:.5' D5:.5' G5:.5 F5:.5 D5:1 | B4:.5' D5:.5' F5:.5' G5:.5' F5:1 r:1 | C5:.5' Eb5:.5' G5:.5' Eb5:.5' C6:.5 Bb5:.5 G5:1 | A5:1 F5:1 r:2 | D5:.5' F5:.5' Bb5:1 A5:.5 G5:.5 F5:1 | G5:.5' Bb5:.5' G5:1 E5:.5 G5:.5 Bb5:1 | D6:1 Bb5:1 A5:.5 G5:.5 Eb5:1 | D5:.5' F5:.5' Bb4:1 r:2")
    c = Cue('factory', 128, 24, 'Bb', hall=1.6, lufs=-19.5); form(c, th, FAIRY_FAST, th)
    c.bass('tuba_s', pat=[(0, .5, 0), (1, .5, 2), (2, .5, 0), (3, .5, 2)], v=80, lo=34, gain=-2); c.arp('mar', pat=(0, 2, 1, 3, 0, 2, 4, 2), lo=58, v=66, gain=-3, ring=1)
    c.drums('wood', 'x..x..x.x..x..x.', step=.25, v=60, gain=-8); c.drums('anvil', '....x.......x...', step=.5, v=60, gain=-8)
    c.mel('cl', 0, th[1], v=84); c.mel('xylo', 0, th[1], v=66, tr=12, gain=-7)
    c.mel('bsn', 8, FAIRY_FAST[1], v=86, tr=-12); c.mel('cel', 8, FAIRY_FAST[1], v=70, gain=-5)
    c.mel('fl', 16, th[1], v=82); c.mel('vln_p', 16, th[1], v=84, tr=-12, gain=-3)
    c.comp('tpt_s', 0, 24, 2, [(.5, .3), (2, .3, 8), (3.5, .3)], 60, 3, 72, -8); c.kit({'k': 'x...x...', 's': '..x..x.x', 'h': 'xxxxxxxx'}, 0, 24, 2, v=74, gain=-5)
    c.drums('brake', 'x...............', 0, 24, 2, v=60, gain=-8); c.ost('vc_s', 0, 24, 2, 'xxxxxxxx', (0, 2), .5, 43, 70, -7)
    return c


FAIRY_FAST = ('Gm | Eb | Cm | D7 | Gm | Ab | Cm D7 | D7', "D5:1.5 Bb4:.5 G4:1 Bb4:1 | Eb5:1.5 Bb4:.5 G4:2 | C5:.5 Eb5:.5 G5:1 F#5:.5 G5:.5 Eb5:1 | D5:3 r:1 | D5:1.5 Bb4:.5 G4:1 D5:1 | Eb5:1.5 C5:.5 Ab4:2 | G4:.5 C5:.5 Eb5:1 F#5:.5 A5:.5 C6:1 | A5:2 F#5:1 r:1")


# ------------------------------------------------------------------ action
@cue
def swashbuckle():
    c = Cue('swashbuckle', 120, 24, 'E', 'phr', hall=1.7, lufs=-18.5)
    b = ('Dm | Am | Dm E | Am | C | G | F | E7', "F5:1 E5:.5 D5:.5 F5:1 A5:1 | A5:1.5 G#5:.5 A5:2 | D6:.5 C6:.5 B5:.5 A5:.5 G#5:1 B5:1 | A5:3 r:1 | G5:.5 C6:1 B5:.5 C6:1 G5:1 | B5:.5 D6:1 C6:.5 B5:1 G5:1 | A5:.75 G5:.25 F5:.5 E5:.5 D5:.5 C5:.5 B4:.5 A4:.5 | G#4:1 B4:1 E5:2")
    form(c, PUSS, b, PUSS)
    c.strum('gtr', pat='D.xUD.DUx.DU', step=1 / 3, v=78); c.bass('ubass', pat=[(0, 1, 0), (1.5, .5, 2), (2, 1, 0), (3, .5, 2), (3.5, .5, 1)], v=84, lo=33, gain=-2)
    c.kit({'clap': 'x..x..x...x.x...', 'k': 'x.....x.x.......'}, step=.25, v=72, gain=-5); c.drums('cast', 'x.xxx.x.x.xxx.xx', step=.25, v=70, gain=-3)
    c.mel('gtr2', 0, PUSS[1], v=100, tr=-12, gain=3); c.mel('tpt', 0, PUSS[1], v=74, tr=-12, gain=-7)
    c.mel('tpt', 8, b[1], v=92, tr=-12); c.mel('gtr2', 8, b[1], v=90, tr=-12, gain=-1)
    c.mel('vln', 16, PUSS[1], v=92, tr=-12); c.mel('tpt', 16, PUSS[1], v=86, tr=-12, gain=-4); c.part('tpt', 1, -8, -0.3, name='tpt2').mel(c.bar(16), PUSS[1], 80, -12, harm=-2)
    run8(c, 0, 24, 2, 76, -5); c.pad('hn', 0, 24, 2, 52, 3, 70, -7); c.timp(0, 24, 2, ((0, 90), (1.5, 76), (3, 80)), -4)
    c.drums('tamb', 'x.xxx.xx', 0, 24, 2, v=72, gain=-3); crashes(c, (0, 8, 16), 2, 80); c.drums('taiko', 'x..x..x.', 0, 24, 2, v=74, gain=-6)
    return c


@cue
def fight():
    th = ('Dm | Dm | Bb | C | Dm | Dm | Gm | A', "D5:.75 D5:.75 F5:.5 E5:.5 D5:.5 A4:1 | r:.5 D5:.5 F5:.5 G5:.5 A5:2 | Bb5:.75 A5:.75 G5:.5 F5:1 D5:1 | E5:.75 F5:.75 G5:.5 E5:2 | D5:.75 D5:.75 F5:.5 A5:.5 G5:.5 F5:1 | A5:.75 C6:.75 A5:.5 F5:2 | G5:.5 Bb5:.5 A5:.5 G5:.5 D5:1 G5:1 | E5:1 C#5:1 A4:2")
    c = Cue('fight', 140, 24, 'D', 'min', hall=1.9, lufs=-18); form(c, th, MAIN_MIN, th)
    c.ost('vc_s', pat='XxxXxxXx', tones=(0, 0, 0, 2, 0, 0, 1, 0), lo=38, v=82); c.ost('vla_s', pat='x.xxx.xx', tones=(1, 2, 0), lo=55, v=72, gain=-4)
    c.bass('cb', v=76, lo=28, gain=-3); battle(c, 0, 24, 0, 80)
    c.mel('hn', 0, th[1], v=98, tr=-12); c.mel('vc', 0, th[1], v=90, tr=-12, gain=-4)
    tutti(c, 8, MAIN_MIN, v=96, big=False)
    c.mel('tpt', 16, th[1], v=96); c.mel('vln', 16, th[1], v=92, gain=-3); c.mel('hn', 16, th[1], v=92, tr=-12, gain=-3)
    c.pad('choir', 0, 24, 2, 60, 3, 76, -4); c.comp('tbn_s', 0, 24, 2, [(0, .5, 10), (.75, .5), (1.5, .5), (3, .5)], 50, 3, 86, -5)
    c.timp(0, 24, 2, ((0, 100), (.75, 80), (1.5, 86), (2.5, 80), (3, 90)), -3); crashes(c, (0, 4, 8, 12, 16, 20)); c.ost('vln_s', 0, 24, 2, 'Xxxx', (0, 1, 2, 3), .25, 64, 74, -8)
    c.drums('taiko2', '..x..x....x.x.xx', 0, 24, 2, .25, 80, -4)
    return c


@cue
def chase():
    th = ('Am | F | G | E | Am | F | Dm | E7', "A4:.5 C5:.5 E5:.5 A5:1 G5:.5 E5:1 | F5:.5 A5:.5 C6:1 A5:1 r:1 | G4:.5 B4:.5 D5:.5 G5:1 F5:.5 D5:1 | E5:.5 G#5:.5 B5:1 G#5:1 r:1 | A5:.5 A5:.5 r:.5 A5:.5 C6:1 B5:.5 A5:.5 | F5:.5 F5:.5 r:.5 F5:.5 A5:1 G5:.5 F5:.5 | D5:.5 F5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F5:1 | E5:1 G#5:1 B5:1 r:1")
    c = Cue('chase', 150, 24, 'A', 'min', hall=1.8, lufs=-18.5); form(c, th, (MAIN_MIN, -5), th)
    gallop(c, 0, 24, 0, 80, -1); c.bass('cb_s', pat=FOUR, v=80, lo=28, gain=-3); c.drums('sn', 'x.oox.oox.ooxxoo', step=.25, v=66, gain=-4); c.drums('taiko', 'x...x.x.', v=78, gain=-4)
    c.mel('cl', 0, th[1], v=92); c.mel('xylo', 0, th[1], v=80, gain=-4); c.mel('vln_s', 0, th[1], v=84, gain=-4)
    c.mel('hn', 8, MAIN_MIN[1], v=98, tr=-5); c.mel('tbn', 8, MAIN_MIN[1], v=88, tr=-17, gain=-4)
    c.mel('tpt', 16, th[1], v=94); c.mel('vln', 16, th[1], v=90, gain=-3); c.mel('xylo', 16, th[1], v=76, tr=12, gain=-6)
    c.comp('tbn_s', 0, 24, 2, [(0, .5, 10), (1.5, .5), (2.5, .5)], 50, 3, 84, -5); c.timp(0, 24, 2, ((0, 96), (1, 76), (2, 90), (3, 80)), -3)
    crashes(c, (0, 8, 16)); c.pad('vln_t', 0, 24, 2, 69, 2, 70, -8); c.drums('tom', '..x...x...x.xxxx', 0, 24, 2, .25, 76, -5)
    return c


@cue
def escape():
    th = ('Cm | Ab | Eb | Bb | Cm | Ab | Fm | G', "C5:1 G5:1.5 F5:.5 Eb5:1 | C5:1 Ab5:1.5 G5:.5 Eb5:1 | Bb4:1 G5:1.5 F5:.5 Eb5:1 | D5:2 F5:2 | Eb5:1 G5:1 C6:1.5 Bb5:.5 | Ab5:1.5 G5:.5 Eb5:2 | F5:1 Ab5:1 C6:1 Ab5:1 | G5:2 B4:2")
    c = Cue('escape', 144, 24, 'C', 'min', hall=2.0, lufs=-18.5); form(c, th, th, th)
    c.ost('vc_s', pat='XxxXxxXxXxxXxxXx', tones=(0, 0, 2, 0, 0, 2, 1, 1), step=.25, lo=40, v=76, gain=-2); c.bass('cb', v=76, lo=28, gain=-3)
    c.drums('taiko', 'x..x..x.x..x..x.', step=.5, v=80, gain=-3); c.pad('vla_t', lo=55, n=2, v=60, gain=-7)
    c.mel('hn', 0, th[1], v=94, tr=-12); c.mel('vln', 8, th[1], v=94); c.mel('hn', 8, th[1], v=86, tr=-12, gain=-5)
    tutti(c, 16, th, v=98)
    battle(c, 0, 24, 2, 82); brassbed(c, 0, 24); c.pad('choir', 8, 24, 2, 60, 3, 74, -4); crashes(c, (0, 8, 16, 20)); c.timp(0, 24, 2, ((0, 94), (1.5, 80), (3, 84)), -4)
    c.ost('vln_s', 0, 24, 2, 'XxxxxxXx', (0, 2, 1, 2, 3, 2, 1, 2), .5, 67, 76, -7)
    return c


@cue
def rampage():
    th = ('Gm | Gm | Eb | D | Gm | Gm | Cm | D7', "G3:1.5 G3:.5 Bb3:1 D4:1 | C#4:1 D4:1 r:2 | Eb4:1.5 Eb4:.5 D4:1 Bb3:1 | A3:3 r:1 | G3:1.5 G3:.5 Bb3:1 D4:1 | F4:1 D4:1 Bb3:2 | C4:1 Eb4:1 G4:1 Eb4:1 | F#4:2 D4:2")
    c = Cue('rampage', 120, 24, 'G', 'min', hall=2.4, lufs=-18); form(c, th, (MAIN_MIN, 5), th)
    c.bass('tuba', pat=[(0, 1.5, 0), (1.5, .5, 0), (2, 1, 0), (3, 1, 2)], v=92, lo=29); c.ost('vc_s', pat='X..xX.x.', tones=(0, 0, 0, 2), lo=38, v=86, gain=-1)
    c.drums('taiko', 'X...x.x.X...x.xx', step=.25, v=92); c.drums('bd', 'x...x...', v=90, gain=-2); c.bass('cb', v=80, lo=28, gain=-3)
    c.mel('tbn', 0, th[1], v=104); c.mel('hn', 0, th[1], v=96, tr=12, gain=-3)
    c.mel('hn', 8, MAIN_MIN[1], v=98, tr=-7); c.mel('tpt', 8, MAIN_MIN[1], v=88, tr=-7, gain=-5)
    c.mel('tbn', 16, th[1], v=104); c.mel('hn', 16, th[1], v=100, tr=12, gain=-2); c.mel('vln', 16, th[1], v=92, tr=12, gain=-4); c.mel('tpt', 16, th[1], v=90, tr=12, gain=-6)
    c.pad('choir', 0, 24, 2, 57, 3, 80, -3); c.timp(0, 24, 2, ((0, 104), (1, 80), (2, 96), (2.5, 84), (3, 90)), -2); crashes(c, (0, 8, 16, 20), 2, 95); c.hit('gong', 0, 80, 2)
    c.drums('taiko2', '..x...x...x.xxxx', 0, 24, 2, .25, 84, -3); c.drums('anvil', '....x.......x...', 0, 24, 2, .25, 70, -6); c.pad('vln_t', 0, 24, 2, 67, 3, 74, -7)
    return c


@cue
def siege():
    th = ('Bm | G | D | A | Bm | G | Em | F#', "B4:1.5 F#5:.5 F#5:2 | G5:1.5 F#5:.5 D5:2 | F#5:1 A5:1 D6:1.5 C#6:.5 | C#6:3 r:1 | B5:1.5 A5:.5 F#5:2 | G5:1 B5:1 D6:2 | E6:1.5 D6:.5 B5:1 G5:1 | F#5:3 r:1")
    c = Cue('siege', 132, 24, 'B', 'min', hall=2.4, lufs=-18); form(c, th, (MAIN_MIN, -3), th)
    c.ost('vc_s', pat='X.xX.xX.', tones=(0, 0, 2, 0, 0), lo=40, v=82); c.ost('vla_s', pat='xxxxxxxx', tones=(0, 1, 2, 1), lo=54, v=72, gain=-5)
    c.bass('cb', v=80, lo=28, gain=-2); c.drums('taiko', 'X..x..x.X.x.x...', step=.25, v=88, gain=-1); c.pad('choir', lo=57, n=3, v=66, gain=-6)
    c.mel('hn', 0, th[1], v=100, tr=-12); c.mel('tbn', 0, th[1], v=90, tr=-24, gain=-5)
    tutti(c, 8, MAIN_MIN, -3, v=98)
    tutti(c, 16, th, -12, v=100); c.mel('vla', 16, th[1], 1, 90, -12, gain=-3)
    battle(c, 0, 24, 2, 84); brassbed(c, 0, 24, 2, 80, -4); c.timp(0, 24, 2, ((0, 100), (.75, 80), (1.5, 90), (3, 86)), -3); crashes(c, (0, 4, 8, 12, 16, 20), 2, 92)
    c.mel('choir', 16, th[1], 2, 84, -12, gain=-3); c.ost('vln_s', 0, 16, 2, 'Xxxx', (0, 2, 3, 2), .25, 66, 76, -7)
    return c


@cue
def showdown():
    c = Cue('showdown', 144, 24, 'C', 'min', hall=2.3, lufs=-18)
    f = (shift(FAIRY_FAST[0], 5), FAIRY_FAST[1])
    form(c, f, (MAIN_MIN, -2), f)
    c.ost('vc_s', pat='XxxXxxXx', tones=(0, 0, 1, 0, 0, 2, 0, 1), lo=40, v=84); c.arp('vla_s', pat=(0, 1, 2, 1), step=.25, lo=55, v=70, gain=-6)
    c.bass('cb', v=80, lo=28, gain=-2); c.pad('organ', lo=48, n=3, v=70, gain=-6); battle(c, 0, 24, 0, 82)
    c.mel('tbn', 0, f[1], v=100, tr=-19); c.mel('hn', 0, f[1], v=96, tr=-7, gain=-3)
    tutti(c, 8, MAIN_MIN, -2, v=100)
    c.mel('vln', 16, f[1], v=98, tr=5); c.mel('tpt', 16, f[1], v=94, tr=-7, gain=-3); c.mel('choir', 16, f[1], v=84, tr=-7, gain=-4)
    c.pad('choir', 0, 24, 2, 60, 4, 80, -3); c.timp(0, 24, 2, ((0, 104), (1, 80), (1.5, 84), (2, 96), (3, 84), (3.5, 90)), -3); crashes(c, (0, 4, 8, 12, 16, 20), 2, 95)
    c.comp('tbn_s', 8, 24, 2, [(0, .5, 10), (1.5, .5), (2.5, .5)], 48, 3, 88, -5); c.hit('gong', 0, 84, 2); c.arp('xylo', 0, 24, 2, (0, 1, 2, 3), .5, 72, 66, -9)
    return c


# ------------------------------------------------------------------ songs and genres
@cue
def honeymoon():
    th = ('G | D/F# | Em | C | G | D | C | D', "B4:.5 D5:.5 G5:1 F#5:.5 G5:.5 D5:1 | A4:.5 D5:.5 F#5:1 E5:.5 D5:.5 A4:1 | B4:.5 E5:.5 G5:1 A5:.5 B5:.5 G5:1 | E5:2 r:1 E5:.5 G5:.5 | B5:1 A5:.5 G5:1 D5:.5 G5:1 | A5:1 F#5:.5 D5:1.5 r:1 | E5:.5 G5:.5 C6:1 B5:.5 G5:.5 E5:1 | F#5:1.5 G5:.5 A5:2")
    c = Cue('honeymoon', 120, 24, 'G', hall=1.6, wet=.8, lufs=-18); form(c, th, (MAIN, 5), th)
    c.kit({'k': 'x...x.x.', 's': '..x...x.', 'h': 'xoxoxoxo'}, v=84, gain=-2); c.bass('ebass', pat=POP, v=86, lo=33, gain=-1)
    c.strum('steel', pat='D.DU.UDU', v=70, gain=-4); c.comp('grand', pat=[(0, 1.5), (1.5, 1), (3, 1)], lo=57, n=3, v=62, gain=-6)
    c.mel('glock', 0, th[1], v=74, tr=12, gain=-3); c.mel('fl', 0, th[1], v=84); c.mel('egtr', 0, th[1], v=70, tr=-12, gain=-6)
    c.mel('vln', 8, MAIN[1], v=90, tr=-7); c.mel('hn', 8, MAIN[1], v=80, tr=-7, gain=-6); c.mel('tpt', 8, MAIN[1], v=74, tr=-7, gain=-9)
    c.mel('vln', 16, th[1], v=90); c.mel('brass', 16, th[1], v=80, tr=-12, gain=-5); c.mel('glock', 16, th[1], v=70, tr=12, gain=-6)
    c.strings(0, 24, 2, 70, gain=-5, bass=False); c.kit({'c': 'x' + '.' * 31, 'tamb': 'xoxoxoxo', 'clap': '..x...x.'}, 0, 24, 2, v=80, gain=-4)
    c.comp('brass', 0, 24, 2, [(0, .5, 8), (1.5, .5), (2.5, 1)], 58, 3, 74, -8); c.counter('hn', 0, 24, 2, 52, 68, -7)
    return c


@cue
def showtune():
    th = ('F6 | D7 | Gm7 | C7 | Am7 D7 | Gm7 C7 | F6 Bb7 | F6 C7', "C5:.5' D5:.5' F5:.5' D5:.5' C5:.5' A4:.5' C5:1 | D5:.5' F#5:.5' A5:.5' F#5:.5' D5:1 r:1 | D5:.5' F5:.5' G5:.5' Bb5:.5' A5:.5' G5:.5' F5:1 | E5:.5' G5:.5' Bb5:1 G5:1 r:1 | A5:1 G5:.5 E5:.5 F#5:1 A5:1 | Bb5:1 A5:.5 G5:.5 E5:1 C5:1 | F5:.5 A5:.5 C6:1 D6:.5 C6:.5 Ab5:1 | A5:1 F5:1 r:1 G5:.5 E5:.5")
    b = ('Bbmaj7 | Bbm7 | F/A | D7 | G7 | G7 | C7 | C7', "D5:1.5 F5:.5 A5:2 | Ab5:1.5 F5:.5 Db5:2 | C5:1 F5:1 A5:1.5 C6:.5 | C6:2 A5:2 | B5:1.5 A5:.5 G5:1 F5:1 | D5:1 F5:1 A5:2 | G5:4 | r:2 C5:.5 D5:.5 E5:.5 G5:.5")
    c = Cue('showtune', 132, 24, 'F', swing=.7, hall=1.7, lufs=-18.5); form(c, th, b, th)
    c.walk('ubass', v=88, lo=33); c.comp('grand', pat=[(0, .5, 8), (1.5, .5), (2.5, .5), (3.5, .4)], lo=57, n=4, v=70, gain=-3)
    c.kit({'k': 'x...x...', 's': '..x..g.x', 'ride': 'x.xxx.xx'}, v=80, gain=-3)
    c.mel('cl', 0, th[1], v=90); c.mel('xylo', 0, th[1], v=72, tr=12, gain=-6); c.mel('tpt_sm', 0, th[1], v=76, gain=-7)
    c.mel('vln', 8, b[1], v=92, tr=-12); c.mel('asax', 8, b[1], v=80, tr=-12, gain=-5)
    c.mel('tpt', 16, th[1], v=94); c.part('asax', 1, -5, name='sax2').mel(c.bar(16), th[1], 84, harm=-2); c.mel('fl', 16, th[1], v=80, tr=12, gain=-7)
    c.comp('brass', 0, 24, 2, [(0, .5, 12), (1.5, .4), (3, .75, 6)], 60, 4, 82, -5); c.comp('tbn', 0, 24, 2, [(0, .75), (2.5, 1)], 48, 2, 76, -7)
    c.kit({'c': 'x' + '.' * 31, 's': '.......g.g.g.gxo' + '.' * 16, 'o': '.......x'}, 0, 24, 2, v=80, gain=-5); c.pad('vln', 0, 24, 2, 69, 2, 66, -8); c.gliss(c.bar(7) + 2, 2, 60, 96, 64, 2)
    return c


@cue
def powerballad():
    th = ('Em | C | G | D | Em | C | Am | B7', "E5:1.5 G5:.5 B5:2 | C6:1.5 B5:.5 G5:2 | D5:1 G5:1 B5:1.5 A5:.5 | A5:3 r:1 | B5:1.5 A5:.5 G5:1 E5:1 | G5:1.5 A5:.5 C6:2 | E6:1.5 D6:.5 C6:1 A5:1 | B5:3 r:1")
    b = ('C | D | Bm | Em | C | D | G D/F# | B7', "G5:1 G5:.5 G5:.5 E5:1 G5:1 | A5:1.5 F#5:.5 D5:2 | F#5:1 F#5:.5 A5:.5 D6:1 B5:1 | B5:3 r:1 | C6:1 C6:.5 B5:.5 G5:1 E5:1 | F#5:1 A5:1 D6:2 | D6:1.5 B5:.5 A5:2 | F#5:2 D#5:2")
    c = Cue('powerballad', 120, 24, 'E', 'min', hall=2.4, lufs=-18); form(c, th, b, th)
    c.arp('grand', pat=(0, 2, 3, 4, 5, 4, 3, 2), lo=48, v=66, gain=-2); c.pad('poly', lo=55, n=3, v=62, gain=-3); c.bass('pbass', pat=EIGHTS, v=80, lo=31, gain=-3)
    c.kit({'k': 'x.....x.x.......', 's': '........X.......', 'h': 'x.x.x.x.x.x.x.x.'}, inst='kit80', step=.5, v=88, gain=-2)
    c.mel('lead', 0, th[1], v=84, tr=-12, gain=2); c.mel('odgtr', 0, th[1], v=70, tr=-12, gain=-6)
    c.mel('odgtr', 8, b[1], v=90, tr=-12, gain=3); c.mel('vln', 8, b[1], v=80, tr=-12, gain=-5)
    c.mel('lead', 16, th[1], v=88, tr=-12, gain=2); c.mel('choir', 16, th[1], v=84, tr=-12, gain=-3); c.part('odgtr', 1, -3, name='g2').mel(c.bar(16), th[1], 84, -12, harm=-2)
    for i, t in c.each(0, 24):
        r = c.at(t).low(40); c.part('dgtr', 2, -2).n(t, 2.9, [r, r + 7, r + 12], 90); c.part('dgtr', 2).n(t + 3, .9, [r, r + 7, r + 12], 84)
    c.kit({'c': 'x.......', 'k': '..x...x.', 't1': '.' * 28 + 'xx..', 't3': '.' * 30 + 'xx'}, 0, 24, 2, 'kit80', v=88, gain=-3)
    c.pad('choir', 0, 24, 2, 60, 3, 72, -5); c.pad('sbrass', 8, 24, 2, 55, 3, 66, -6)
    return c


@cue
def fiesta():
    th = ('Am | Dm | G7 | C E7 | Am | Dm | E7 | Am E7', "E5:.5 A5:.5 r:.5 A5:.5 C6:.75 B5:.75 A5:.5 | F5:.5 A5:.5 r:.5 D6:1 C6:.5 A5:1 | D5:.5 G5:.5 r:.5 G5:.5 B5:.75 A5:.75 G5:.5 | E5:.5 G5:.5 C6:1 B5:.5 G#5:.5 E5:1 | A5:.75 C6:.75 E6:.5 D6:.5 C6:.5 A5:1 | D6:.75 C6:.75 A5:.5 F5:1 A5:1 | G#5:.5 B5:.5 D6:.5 B5:.5 G#5:.75 E5:.75 G#5:.5 | A5:1.5 r:1 E5:.5 F#5:.5 G#5:.5")
    b = ('F | G | Em | Am | Dm | G | C | E7', "C6:1.5 A5:.5 F5:1 A5:1 | B5:1.5 G5:.5 D5:2 | B5:1.5 G5:.5 E5:1 G5:1 | A5:3 r:1 | F5:.5 A5:.5 D6:1 C6:.5 A5:.5 F5:1 | G5:.5 B5:.5 D6:1.5 B5:.5 G5:1 | E5:.5 G5:.5 C6:1 E6:1 C6:1 | B5:2 G#5:2")
    c = Cue('fiesta', 120, 24, 'A', 'min', hall=1.4, wet=.8, lufs=-18); form(c, th, b, th)
    c.bass('ebass', pat=[(1.5, 1, 0), (3, 1, 2)], v=92, lo=33); c.bass('ebass', 0, 1, 0, [(0, 1, 0)], 92, 33)
    c.comp('grand', pat=[(0, .4, 8), (.75, .4), (1.5, .4), (2.5, .4), (3, .4), (3.5, .4)], lo=60, n=3, v=72, gain=-4)
    c.drums('clave', 'x..x..x...x.x...', step=.5, v=76, gain=-2); c.drums('tumba', '......xx', v=84); c.drums('conga_t', 'x.x.x.x.', v=70); c.drums('quinto', '..X.....', v=84)
    c.drums('guiro', '..x...x.', v=70); c.drums('guiro_l', 'x...x...', v=66); c.kit({'k': 'x..x..x.'}, v=76, gain=-6)
    c.mel('tpt', 0, th[1], v=96, tr=-12, gain=1); c.part('tpt', 1, -4, -0.25, name='tpt2').mel(0, th[1], 88, -12, harm=-2)
    c.mel('fl', 8, b[1], v=88); c.mel('tsax', 8, b[1], v=82, tr=-12, gain=-4)
    c.mel('tpt', 16, th[1], v=98, tr=-12, gain=1); c.part('tpt', 1, name='tpt2').mel(c.bar(16), th[1], 90, -12, harm=-2); c.mel('tbn', 16, th[1], v=88, tr=-24, gain=-4)
    c.drums('cowbell', 'x.x.x.x.', 0, 24, 2, v=76, gain=-2); c.drums('bongo', 'xoxxxoxx', 0, 24, 2, v=72, gain=-3); c.kit({'t1': '......x.......xx', 't2': '..........x.x...', 'c': 'x' + '.' * 31, 'clap': '..x...x.'}, 0, 24, 2, v=80, gain=-4)
    c.comp('brass', 0, 24, 2, [(0, .4, 10), (.75, .4), (1.5, .6, 6), (3, .4)], 60, 3, 80, -7); c.strum('gtr', 0, 24, 2, 'D.xUD.xU', v=72, gain=-5)
    return c


@cue
def tavern():
    th = ('Dm | C | Dm | Am | Dm | C | Bb A | Dm', "D5:.5 E5:.5 F5:.5 A5:1 G5:.5 | E5:.5 D5:.5 C5:.5 E5:1.5 | F5:.5 G5:.5 A5:.5 D6:1 C6:.5 | A5:2 r:1 | A5:.5 G5:.5 F5:.5 D5:1 F5:.5 | G5:.5 F5:.5 E5:.5 C5:1 E5:.5 | D5:1 F5:.5 E5:1 C#5:.5 | D5:2 r:1")
    b = ('F | C | Dm | Am | Bb | F | Gm | A', "A5:1 C6:.5 A5:1 F5:.5 | G5:1 E5:.5 C5:1.5 | F5:1 A5:.5 F5:1 D5:.5 | E5:2.5 r:.5 | D5:.5 F5:.5 Bb5:.5 A5:1 F5:.5 | A5:1 F5:.5 C5:1.5 | Bb4:.5 D5:.5 G5:.5 F5:1 D5:.5 | C#5:1 E5:.5 A5:1.5")
    c = Cue('tavern', 110, 32, 'D', 'min', meter=3, hall=1.3, wet=.8, lufs=-19); form(c, th, th, b, th)
    c.bass('ubass', pat=[(0, 1.5, 0), (1.5, 1.5, 2)], v=86, lo=33, gain=-1); c.strum('gtr', pat='D.uUDU', v=70, gain=-3)
    c.drums('frame', 'X..x..', v=80, gain=-3); c.drums('frame2', '..x.xx', v=66, gain=-5)
    c.mel('solo', 0, th[1], v=86, gate=.9); c.mel('rec', 8, th[1], v=84, gain=2); c.mel('acc', 8, th[1], v=70, tr=-12, gain=-5)
    c.mel('acc', 16, b[1], v=84, tr=-12, gain=2); c.mel('solo', 16, b[1], v=70, gain=-6)
    c.mel('solo', 24, th[1], v=88); c.mel('rec', 24, th[1], v=78, gain=-3)
    c.comp('acc', 0, 32, 2, [(.5, .5), (1, .5), (2, .5), (2.5, .5)], 55, 3, 64, -6); c.drums('tamb', 'x.xx.x', 0, 32, 2, v=74, gain=-2)
    c.kit({'clap': '...x..', 'k': 'x..x..'}, 0, 32, 2, v=80, gain=-4); c.arp('dulc', 0, 32, 2, (0, 2, 3, 4, 3, 2), .5, 60, 64, -6)
    return c


@cue
def copshow():
    c = Cue('copshow', 100, 16, 'E', 'dor', hall=1.3, wet=.7, lufs=-18.5)
    c.prog('Em7 | % | A7 | % | Em7 | % | C7 | B7 | Em7 | % | A7 | % | G | A | C | B7')
    c.bass('ebass', pat=[(0, .5, 0), (.75, .25, 0), (1.5, .5, 7), (2.5, .25, 0), (2.75, .25, 3), (3.5, .5, 2)], v=92, lo=31)
    c.kit({'k': 'x..x..x...x..x..', 's': '....X..g.g..X...', 'h': 'xoxoxoxoxoxoxoxo'}, step=.25, v=88, gain=-1)
    c.comp('mgtr', pat=[(i * .5 + .25, .2) for i in range(8)], lo=59, n=3, v=70, gain=-4)
    m = "E4:.75 G4:.75 B4:.5 r:1 A4:.5 G4:.5 | E4:1.5 r:2.5 | E4:.75 G4:.75 C#5:.5 r:1 B4:.5 A4:.5 | G4:1.5 r:2.5 | B4:.75 D5:.75 E5:.5 r:1 D5:.5 B4:.5 | G4:1 A4:.5 B4:.5 r:2 | C5:1.5 Bb4:.5 G4:1 E4:1 | F#4:2 D#4:1 r:1"
    c.mel('bsax', 0, m, v=92, gain=2); c.mel('tbn', 0, m, v=84, tr=-12, gain=-4); c.mel('tpt', 8, m, v=94, tr=12); c.mel('tsax', 8, m, v=86, gain=-3)
    c.comp('brass', 0, 16, 2, [(0, .5, 12), (.75, .5), (1.5, .75, 8)], 59, 3, 86, -4); c.pad('hammond', 0, 16, 2, 55, 3, 64, -5)
    for i, t in c.each(0, 16):
        r = c.at(t).low(40)
        for a in (0, .75, 1.5, 2.5, 3): c.part('odgtr', 2, -4).n(t + a, .4, [r, r + 7], 84)
    c.kit({'c': 'x' + '.' * 31, 'tamb': 'xoxoxoxo', 'o': '.......x'}, 0, 16, 2, v=80, gain=-5)
    return c


@cue
def credits():
    c = Cue('credits', 108, 32, 'D', hall=2.6, lufs=-18); form(c, MAIN, (LOVE, -3), MAIN_B, MAIN)
    c.strings(v=62, gain=-3); c.arp('harp', pat=(0, 2, 3, 4, 5, 4, 3, 2), lo=50, v=58, gain=-4); c.arp('grand', 8, 16, 0, (0, 2, 4, 2), 1, 50, 56, -6)
    c.mel('fl', 0, MAIN[1], v=84); c.mel('cl', 0, MAIN[1], v=70, tr=-12, gain=-6)
    c.mel('vln', 8, LOVE[1], v=86, tr=-3); c.mel('hn', 8, LOVE[1], v=70, tr=-15, gain=-7)
    c.mel('hn', 16, MAIN_B[1], v=90, tr=-12); c.mel('vc', 16, MAIN_B[1], v=84, tr=-12, gain=-4)
    tutti(c, 24, MAIN, v=96)
    run8(c, 16, 32, 2, 72, -5); brassbed(c, 16, 32); c.pad('choir', 8, 32, 2, 60, 3, 68, -4); c.timp(16, 32, 2, ((0, 90), (2, 78), (3, 74)), -3)
    march(c, 24, 32, 2, 66); crashes(c, (16, 24)); c.counter('ob', 0, 16, 2, 64, 62, -7); c.mel('glock', 24, MAIN[1], 2, 66, 12, gain=-6)
    return c
