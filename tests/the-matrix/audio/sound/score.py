"""The score: one function per MUSIC cue. Original material throughout.
python score.py [cue...]   renders to $MXA_WORK/music/<cue>.<layer>.wav"""
import json, os, sys
import numpy as np
import dsp, orch
from orch import Cue, M, root, voice, chord

CUES = {}
def cue(f): CUES[f.__name__] = f; return f
_ = None

# The score's own cell: a rising fourth, a semitone lean and a fall. Scale steps from the tonic.
CELL = [(0, 1.5), (5, 0.5), (6, 1), (5, 1), (1, 2), (0, 2)]
CELL2 = [(0, 0.75), (7, 0.75), (8, 0.5), (7, 1), (3, 1), (2, 1.5), (-2, 0.5), (0, 2)]


def cell(c, inst, tonic, beat, k=1.0, which=CELL, **kw):
    for s, d in which: c.n(inst, M(tonic) + s, beat, d * k, **kw); beat += d * k
    return beat


def prog(c, syms, per=1):
    """-> [(bar, beat, sym, dur_beats)]"""
    return [(i * per, i * per * c.beats, s, per * c.beats) for i, s in enumerate(syms)]


def ost(sym, lo=40, shape=(0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 0, 7, 0, 12, 7), acc=(0, 3, 6, 8, 11, 14)):
    r = root(sym, lo); third = chord(sym)[1][1] if len(chord(sym)[1]) > 2 else 7
    return [None if s is None else (r + (third if s == 't' else s), 1.25 if i in acc else 0.8) for i, s in enumerate(shape)]


def cluster(c, beat, dur, lo=52, vel=0.8, g=1.0, n=5, spread=(0, 1, 2, 6, 7, 11)):
    """Dissonant brass cluster entering voice by voice."""
    for i, s in enumerate(spread[:n]):
        m = lo + s; inst = 'tbn' if m < 55 else 'hn' if m < 64 else 'tpt'
        c.n(inst, m, beat + i * 0.18, dur - i * 0.18, vel, g=g * 0.6, att=0.25 + 0.1 * i)


def bend_cluster(c, beat, dur, lo=55, vel=0.7, g=0.8):
    """Horns sliding apart from a unison."""
    for s in (-1, 1, 2, -2.5):
        c.n('hn', lo, beat, dur, vel, g=g * 0.5, att=0.4, bend=np.array([0, 0, s * 0.6, s]))


def drive_kit(c, bar, bars, g=1.0, big=False):
    c.pat('taiko', 'X..x..x.X..x..x.', bar, bars, g=g)
    c.pat('tom', '....x.......x.xx', bar, bars, g=0.6 * g, pan=-0.3)
    c.pat('tom_h', '..o...o...o.o...', bar, bars, g=0.5 * g, pan=0.3)
    c.pat('kick', 'x.......x.......', bar, bars, g=0.7 * g, send=0.1)
    if big:
        c.pat('snare', '....X..o....X.oo', bar, bars, g=0.7 * g)
        c.pat('hat', 'xoxoxoxoxoxoxoxo', bar, bars, g=0.35 * g, send=0.1)


def fill(c, bar, g=0.8):
    c.pat('tom_h', '........xxxx....', bar, 1, g=g, pan=0.3); c.pat('tom', '............xxXX', bar, 1, g=g, pan=-0.3)


# ------------------------------------------------------------------ cues
@cue
def title():
    c = Cue('title', 72, 12, rt=3.4, wet=0.4, lufs=-19)
    P = ['Em', 'C', 'Am', 'F', 'Em', 'Bb']
    c.n('dark', 'E1', 0, 48, 0.7, g=0.8); c.n('sub', 'E1', 0, 48, 0.5, g=0.5, att=2, rel=2)
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.n('cb', root(s, 28), t, d, 0.6, att=1.0); c.n('vc', root(s, 40), t, d, 0.55, att=1.0)
        c.ch('vla', voice(s, 52, 3), t, d, 0.45, att=1.5)
        c.ch('ooh', voice(s, 60, 3), t, d, 0.5, att=1.5, g=0.8)
        c.seq('glassb', [voice(s, 76, 4)[j] if j is not None else _ for j in (0, _, 2, _, _, 1, _, 3, _, _, 2, _, 1, _, _, _)], b, 1, 0.5, vel=0.5, g=0.5, send=1.5)
        c.h('bd_soft', t, 0.7)
    cell(c, 'hn', 'E3', 8, 2, vel=0.6, g=1.2, att=0.15)
    cell(c, 'hn', 'E3', 32, 2, CELL2, vel=0.65, g=1.2, att=0.15)
    cluster(c, 24, 6, 52, 0.6, 0.8); bend_cluster(c, 42, 6, 57, 0.6)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 40), b, 2, vel=0.7); c.seq('vla_s', ost(s, 52, (0, _, 't', 7, _, 't', 12, _)), b, 2, vel=0.6, g=0.7)
        c.ch('vln', voice(s, 67, 3), t, d, 0.6, att=0.8); c.ch('choir', voice(s, 64, 3), t, d, 0.6, att=1)
        c.h('taiko', t, 0.9); c.h('taiko', t + 3, 0.6); c.h('taiko', t + 4, 0.8); c.h('bd', t + 6.5, 0.6)
        c.n('timp', root(s, 40), t, 2, 0.8)
    cell(c, 'tbn', 'E3', 8, 2, vel=0.7); cell(c, 'tpt', 'E4', 32, 2, CELL2, vel=0.6, g=0.7)
    c.swell(8, 0.8); c.swell(32, 0.8); c.h('crash_m', 32, g=0.5)
    return c


@cue
def mystery():
    c = Cue('mystery', 66, 10, rt=3.6, wet=0.45, lufs=-22)
    P = ['CmM7', 'Ab', 'Cm', 'F#dim', 'DbM7']
    c.n('dark', 'C2', 0, 40, 0.6, g=0.7)
    for b, t, s, d in prog(c, P, 2):
        c.n('cb', root(s, 28), t, d, 0.5, att=1.5); c.ch('air', voice(s, 60, 4), t, d, 0.6, g=0.9)
        v = voice(s, 67, 4)
        c.seq('pno', [v[0], _, _, v[2], _, _, v[1], _, _, _, v[3], _, _, _, _, _], b, 1, 0.5, dur=3, vel=0.35, g=1.4, send=1.4)
        c.n('harp', v[1] - 12, t + 5, 2, 0.5, g=0.7)
    c.mel('cl', 'r:4 G4:3 Ab4:1 G4:4 r:6 Eb4:2 D4:6 r:4 F4:3 E4:1', 0, 0.45, g=1.5, att=0.2)
    c.h('bow', 6, 0.6, g=0.8, pitch=-1); c.h('bow', 26, 0.6, g=0.8, pitch=-1)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        c.ch('vln_t', voice(s, 72, 3), t, d, 0.45, att=1.2); c.n('vc_t', root(s, 40), t, d, 0.5, att=1)
        c.seq('vla_p', [voice(s, 55, 3)[j] if j is not None else _ for j in (0, 1, 2, 1, 0, _, 2, _)], b, 2, 0.5, vel=0.55)
        c.seq('pluck', ost(s, 48, (0, _, 7, _, 12, _, 7, 12), ()), b, 2, 0.5, vel=0.4, g=0.5, send=1.5)
        c.pat('heart', 'x.......x.......', b, 2, g=0.6, send=0.2)
    bend_cluster(c, 20, 6, 55, 0.5, 0.6)
    return c


@cue
def tension():
    c = Cue('tension', 100, 16, rt=2.6, lufs=-20)
    P = ['Dm', 'Dm', 'Eb', 'Dm', 'Dm', 'Bb', 'Gm', 'A']
    for b, t, s, d in prog(c, P, 2):
        r = root(s, 38)
        c.n('cb', r - 12 if r > 40 else r, t, d, 0.6, att=0.5); c.n('dark', r - 12, t, d, 0.6, g=0.6)
        c.seq('bass', [(r, 1.2), (r, .6), _, (r, .8), (r, 1), _, (r, .7), (r + 12, .6)], b, 2, 0.5, vel=0.5, g=0.7, send=0.2)
        c.ch('vln_t', [root(s, 74), root(s, 74) + 1], t, d, 0.35, att=1.5, g=0.8)
        c.pat('tick', 'x.o.x.o.x.o.x.oo', b, 2, g=0.5, send=0.4)
        c.pat('heart', 'x.......x.......', b, 2, g=0.7, send=0.2)
    bend_cluster(c, 12, 6, 57, 0.55, 0.7); bend_cluster(c, 44, 6, 58, 0.6, 0.7)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 38, (0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 6, 0, 0, 1, 0, 0)), b, 2, vel=0.75)
        c.seq('vla_s', ost(s, 50, (0, _, 0, 7, _, 0, 8, _, 0, _, 0, 7, _, 8, 7, _)), b, 2, vel=0.65, g=0.8)
        c.pat('taiko', 'X.....x...x.....', b, 2, g=0.9); c.pat('anvil', '....x.......x...', b, 2, g=0.25)
        c.brass([root(s, 38), root(s, 38) + 7, root(s, 50) + 1], t, 1, 0.8, '_s')
        c.brass([root(s, 38), root(s, 50), root(s, 50) + 6], t + 5.5, 1, 0.75, '_s')
    cluster(c, 28, 4, 55, 0.75); cluster(c, 60, 4, 56, 0.8); c.riser(56, 8, 0.4)
    return c


@cue
def dread():
    c = Cue('dread', 60, 10, rt=4.0, wet=0.45, lufs=-21)
    c.n('dark', 'C#1', 0, 40, 0.8, g=1.0); c.n('cb_t', 'C#2', 0, 40, 0.5, att=3, rel=2)
    for i, (t, m) in enumerate([(0, 49), (10, 50), (20, 48), (30, 49)]):
        c.n('vc', m, t, 10, 0.5, att=2.5, rel=2, bend=np.array([0, 0.1, -0.4, -0.8]))
        c.n('vla_t', m + 6, t + 3, 7, 0.4, att=2.5, rel=1.5)
        c.n('vln', m + 25 + i % 2, t + 5, 6, 0.35, att=3, rel=2, g=0.8)
        c.n('pno', m - 12, t, 6, 0.6, g=1.0, send=1.5); c.n('pno', m - 11, t + 0.05, 6, 0.5, g=0.7, send=1.5)
    for t in (4, 17, 27, 35): c.h('bow', t, 0.7, g=1.0)
    c.h('scrape', 12, 0.6, g=0.5); c.h('gong_s', 20, 0.8)
    c.L = 1
    for t in range(0, 40, 8):
        c.n('braam', 'C#2', t, 5, 0.7, g=0.8); c.h('boom', t, 0.7, g=0.7)
        c.ch('tbn_b', [49, 50, 55], t + 4, 3, 0.6, att=0.8, g=0.8)
        c.ch('vln_t', [85, 86, 87], t, 8, 0.5, att=2)
        c.pat('taiko_m', 'x..x............', t // 4, 2, g=0.8)
    bend_cluster(c, 14, 8, 56, 0.7); bend_cluster(c, 30, 8, 54, 0.7)
    return c


@cue
def chase():
    c = Cue('chase', 152, 20, rt=2.0, wet=0.26, lufs=-18)
    P = ['F#m', 'F#m', 'G', 'F#m', 'D', 'E', 'C#m', 'G', 'F#m', 'C']
    run = (0, 0, 12, 0, 't', 0, 7, 0, 0, 12, 0, 't', 0, 7, 8, 7)
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 40, run), b, 2, vel=0.8); c.seq('cb_s', ost(s, 28, (0, _, _, 0, _, _, 0, _)), b, 2, vel=0.8)
        c.seq('bass', ost(s, 28, (0, 0, 12, 0, 0, 0, 12, 0)), b, 2, 0.5, vel=0.7, g=0.6, send=0.1)
        c.pat('kick', 'x..x..x.x..x..x.', b, 2, g=0.8, send=0.1); c.pat('sn', '....X.......X..o', b, 2, g=0.6, send=0.3)
        c.pat('hat', 'xoxoxoxoxoxoxoxo', b, 2, g=0.4, send=0.1); c.pat('taiko', 'X.....X...X.....', b, 2, g=0.8)
        c.ch('vla', voice(s, 54, 3), t, d, 0.5, g=0.7)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        v = voice(s, 66, 4)
        c.seq('vln_s', [(v[j], 1.2 if k % 3 == 0 else .8) for k, j in enumerate((0, 1, 2, 0, 1, 2, 3, 2, 0, 1, 2, 0, 1, 2, 3, 1))], b, 2, vel=0.75, g=0.8)
        for o in (0, 1.5, 3, 5.5): c.brass([root(s, 40), root(s, 40) + 12] + voice(s, 58, 3), t + o, 0.5, 0.9, '_s', g=0.9)
        c.pat('tom', '..x...x...x.x.xx', b, 2, g=0.6); c.h('crash', t, 0.7, g=0.6) if i % 2 == 0 else None
        c.n('timp', root(s, 41), t, 1, 0.9)
    for t, k in ((8, 'F#3'), (40, 'F#3')): cell(c, 'hn', k, t, 2, CELL2, vel=0.95, g=1.5)
    cell(c, 'tpt', 'D4', 32, 1, vel=0.8); cell(c, 'tpt', 'F#4', 64, 1, vel=0.85)
    fill(c, 9); fill(c, 19); c.riser(72, 8, 0.4)
    return c


@cue
def action():
    c = Cue('action', 132, 16, rt=2.2, wet=0.28, lufs=-18)
    P = ['Em', 'Em', 'C', 'D', 'Em', 'F', 'Am', 'B']
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 40), b, 2, vel=0.8); c.seq('vla_s', ost(s, 52, (7, _, 't', 7, _, 't', 12, 7)), b, 2, vel=0.65, g=0.7)
        c.n('cb', root(s, 28), t, d, 0.7); drive_kit(c, b, 2, 0.9)
        c.seq('reese', [root(s, 28), _, _, root(s, 28), _, _, root(s, 28), _], b, 2, 0.5, dur=1.2, vel=0.7, g=0.6, send=0.1)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.pat('snare', '....X..o.o..X.o.', b, 2, g=0.7); c.pat('isn', '....x.......x...', b, 2, g=0.4)
        c.ch('vln', voice(s, 67, 3), t, d, 0.75); c.ch('vln_t', voice(s, 79, 2), t, d, 0.5, g=0.6)
        for o in (0, 0.75, 2.5, 4, 6.5): c.brass([root(s, 40)] + voice(s, 55, 3), t + o, 0.5, 0.9, '_s')
        if i % 2 == 0: c.h('crash', t, 0.8, g=0.6)
        c.n('timp', root(s, 40), t, 1, 0.9); c.n('timp', root(s, 40), t + 7, 1, 0.7)
    cell(c, 'hn', 'E3', 0, 2, vel=0.95, g=1.6); cell(c, 'hn', 'G3', 16, 2, vel=0.95, g=1.6)
    cell(c, 'hn', 'E3', 32, 2, CELL2, vel=0.95, g=1.6); cell(c, 'tpt', 'A4', 48, 2, vel=0.8, g=0.9)
    fill(c, 7); fill(c, 15)
    return c


@cue
def action_big():
    c = Cue('action_big', 140, 16, rt=2.6, wet=0.3, lufs=-17)
    P = ['Cm', 'Ab', 'Fm', 'G', 'Cm', 'Db', 'Ab', 'G']
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 36), b, 2, vel=0.9); c.seq('cb_s', ost(s, 28, (0, _, 0, _, 0, 0, _, 0)), b, 2, vel=0.9)
        c.seq('vla_s', ost(s, 48, (0, 7, 12, 7, 't', 7, 12, 7)), b, 2, vel=0.8, g=0.8)
        drive_kit(c, b, 2, 1.0, True); c.n('braam', root(s, 28), t, 3, 0.8, g=0.7)
        c.ch('tbn', [root(s, 40), root(s, 40) + 7], t, d, 0.8)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.ch('choir', voice(s, 60, 4), t, d, 0.9, g=1.3); c.ch('vln', voice(s, 72, 3), t, d, 0.9)
        c.seq('vln_s', [(voice(s, 72, 4)[j], 1) for j in (0, 2, 1, 3, 0, 2, 1, 3)], b, 2, 0.5, vel=0.8, g=0.6)
        for o in (0, 1.5, 3, 4, 5.5, 7): c.brass(voice(s, 60, 3) + [root(s, 48)], t + o, 0.5, 1.0, '_s')
        c.h('crash', t, 0.9, g=0.7); c.h('boom', t, 0.8, g=0.6); c.n('timp', root(s, 40), t, 1, 1.0); c.n('timp', root(s, 40), t + 4, 1, 0.9)
    mel = 'C4:3 Eb4:1 G4:4 | Ab4:3 G4:1 Eb4:4 | F4:3 Ab4:1 C5:4 | B4:6 r:2 | C5:3 Bb4:1 G4:4 | Ab4:3 F4:1 Db4:4 | Eb4:2 Ab4:2 C5:4 | D5:4 B4:4'
    c.mel('hn', mel, 0, 1.0, tr=-12, g=1.8); c.mel('tpt', mel, 0, 0.85, g=0.9)
    fill(c, 7, 1); fill(c, 15, 1)
    return c


@cue
def club():
    c = Cue('club', 128, 16, rt=1.4, wet=0.18, lufs=-16)
    c.meta['tone'] = 3
    c.pat('ikick', 'x...x...x...x...', 0, 16, g=1.1, send=0.05)
    c.pat('ohat', '..x...x...x...x.', 0, 16, g=0.5, send=0.1); c.pat('hat', 'xo.oxo.oxo.oxo.o', 0, 16, g=0.4, send=0.1)
    c.pat('clap', '....x.......x...', 0, 16, g=0.6, send=0.5)
    line = [40, 40, 52, 40, _, 40, 43, 40, 40, 52, _, 40, 46, 40, 45, 43]
    for b in range(16):
        tr = (0, 0, 0, 3, 0, 0, 5, 6)[b % 8]
        c.seq('acid', [None if m is None else (m, 1.3 if i % 5 == 0 else 0.7 + 0.03 * b) for i, m in enumerate(line)], b, 1, vel=0.6, tr=tr, g=1.4, send=0.2)
        c.seq('reese', [_, 28, _, 28, _, 28, _, 28], b, 1, 0.5, dur=0.4, vel=0.8, tr=tr, g=0.7, send=0)
    c.ch('dark', [52, 55, 58, 59], 0, 32, 0.6, g=0.3); c.ch('dark', [52, 55, 59, 62], 32, 32, 0.6, g=0.3)
    c.L = 1
    c.pat('isn', '....X..x.x..X.x.', 0, 16, g=0.6, send=0.4); c.pat('clank', 'x.....x...x.....', 0, 16, g=0.5, send=0.8)
    c.pat('anvil', '.......x.......x', 0, 16, g=0.3); c.pat('etom', '..........x..x.x', 1, 1, g=0.6)
    for b in range(0, 16, 2):
        for o in (0, 0.75, 2.5, 4.5, 6): c.ch('stab', [64, 67, 71, 74] if b % 4 == 0 else [65, 68, 71, 74], b * 4 + o, 0.5, 0.9, g=1.0)
        c.ch('gtr', [40, 47, 52], b * 4, 1.5, 0.9, g=0.9); c.ch('gtr', [40, 47, 52], b * 4 + 3, 0.5, 0.9, g=0.9)
    for b in (3, 7, 11, 15): c.pat('etom', '........x.x.xxxx', b, 1, g=0.7); c.pat('isn', '............xxxx', b, 1, g=0.5)
    c.riser(24, 8, 0.5); c.riser(56, 8, 0.5); c.h('crash', 0, 0.8, g=0.5); c.h('crash', 32, 0.8, g=0.5)
    return c


@cue
def noir():
    c = Cue('noir', 84, 12, rt=2.8, wet=0.38, lufs=-21, swing=0.12); c.meta['lift'] = 0
    P = ['Cm9', 'Cm9', 'AbM7', 'G7', 'Fm9', 'Fm9', 'Dhd', 'G7', 'Cm9', 'EbM7', 'AbM7', 'G7']
    for b, t, s, d in prog(c, P):
        r = root(s, 31); third = chord(s)[1][1]
        for i, o in enumerate((0, third, 7, 6 if b % 2 else 10)): c.n('cb_p', r + o, t + i, 1, 0.75, g=1.0)
        c.ch('epiano', voice(s, 55, 4), t + (0 if b % 2 else 1.5), 2.5, 0.45, g=1.5)
        c.pat('ride', 'x...x.o.', b, 1, 0.5, vel=0.5, g=0.35); c.pat('snare_g', '..o...o.', b, 1, 0.5, vel=0.4, g=0.4)
        c.pat('shaker', 'x.o.x.o.', b, 1, 0.5, vel=0.5, g=0.3)
    c.mel('tpt_m', 'r:2 G4:1 Bb4:1 | D5:3 C5:1 | r:4 | r:1 B4:.5 Ab4:.5 G4:2 | r:2 C5:1 Ab4:1 | G4:4 | r:4 | F4:1.5 Eb4:.5 D4:2 | r:4 | r:1 Bb4:1 D5:2 | C5:3 r:1 | B4:2 r:2', 0, 0.55, g=2.0, send=1.3)
    c.L = 1
    for b, t, s, d in prog(c, P):
        c.strings(voice(s, 48, 4, True), t, d, 0.5, att=0.6)
        c.pat('kick', 'x.....x...x.....', b, 1, g=0.6, send=0.1); c.pat('sn', '....x.......x...', b, 1, g=0.35)
        c.seq('vla_s', ost(s, 50, (0, _, 7, _, 't', _, 7, 10), (0, 3)), b, 1, 0.5, vel=0.55, g=0.7)
        c.n('sub', root(s, 28), t, 3, 0.6, g=0.5)
    return c


@cue
def wonder():
    c = Cue('wonder', 70, 10, rt=3.8, wet=0.45, lufs=-21)
    c.meta['tone'] = 2
    P = ['D', 'E', 'Bm9', 'GM7', 'Asus']
    for b, t, s, d in prog(c, P, 2):
        c.ch('air', voice(s, 62, 4), t, d, 0.7, g=1.0); c.n('vc', root(s, 38), t, d, 0.4, att=1.5)
        v = voice(s, 62, 6)
        c.seq('celesta', [v[j] for j in (0, 2, 4, 1, 3, 5, 2, 4)], b, 2, 0.5, vel=0.4, g=0.7, send=1.4)
        c.ch('harp', voice(s, 50, 6), t, 4, 0.5, roll=0.09)
    c.h('belltree', 0, 0.6, g=0.6); c.h('chimes', 16, 0.6, g=0.6); c.h('belltree', 24, 0.6, g=0.6)
    c.mel('fl', 'r:4 A5:3 F#5:1 | G#5:6 r:2 | F#5:3 E5:1 D5:4 | r:8 | E5:4 C#5:4', 0, 0.45, g=0.8, att=0.2)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        c.strings([root(s, 38)] + voice(s, 55, 4, True) + [root(s, 74)], t, d, 0.6, att=1.2)
        c.ch('choir', voice(s, 62, 3), t, d, 0.55, att=1.2); c.ch('hn', voice(s, 50, 3), t, d, 0.45, att=1)
    return c


@cue
def wasteland():
    c = Cue('wasteland', 56, 10, rt=4.5, wet=0.5, lufs=-21)
    t = c.len
    w = dsp.svf(dsp.pink(t + 2), 500 + 300 * dsp.wander(t + 2, 0.3), 3, 'bp') * (0.6 + 0.4 * dsp.wander(t + 2, 0.2))
    c.put(dsp.widen(dsp.loopify(w, t, 2)), 0, 0.25, 0.5)
    c.n('dark', 'D1', 0, 40, 0.8); c.n('cb', 'D2', 0, 20, 0.5, att=3, rel=3); c.n('cb', 'C2', 20, 20, 0.5, att=3, rel=3)
    c.mel('solo', 'r:4 A4:3 Bb4:1 A4:4 r:4 | D5:3 C5:1 A4:2 G4:2 F4:6 r:2 | E4:4 r:4', 0, 0.5, g=0.9, att=0.5, send=1.4)
    for b, m in ((2, 'D3'), (11, 'Ab3'), (21, 'C3'), (31, 'F#3')): c.n('pno', m, b, 6, 0.5, send=1.6)
    c.h('gong_s', 0, 0.8); c.h('metal', 14, 0.5, g=0.4, pitch=-12, send=2); c.h('metal', 33, 0.5, g=0.4, pitch=-10, send=2)
    c.L = 1
    for b, s in ((0, [38, 45, 50, 53]), (10, [38, 46, 50, 53]), (20, [36, 43, 48, 51]), (30, [37, 44, 49, 52])):
        c.strings(s, b, 10, 0.65, att=2, rel=1.5); c.ch('choir', [x + 12 for x in s[1:]], b, 10, 0.6, att=2, rel=1.5)
        c.ch('tbn', s[:2], b + 2, 7, 0.55, att=1.5); c.h('bd', b, 0.8); c.h('taiko_m', b + 6, 0.6)
    return c


@cue
def ship():
    c = Cue('ship', 76, 12, rt=2.4, wet=0.35, lufs=-22)
    P = ['Am', 'F', 'C', 'G', 'Am', 'Em']
    for b, t, s, d in prog(c, P, 2):
        c.n('pad', root(s, 40), t, d, 0.5, g=0.6); c.ch('pad', voice(s, 55, 3), t, d, 0.45, g=0.7)
        c.n('vc', root(s, 40), t, d, 0.45, att=1, g=0.6)
        v = voice(s, 60, 4)
        c.seq('pno', [v[0], _, v[2], _, v[1], _, v[3], _], b, 1, 0.5, dur=2, vel=0.35, g=1.3)
        c.seq('pno', [v[2], _, _, v[1], _, _, _, _], b + 1, 1, 0.5, dur=2, vel=0.3, g=1.3)
        c.pat('clank', 'x..........o....', b, 1, vel=0.4, g=0.25, send=1.5)
        c.pat('tick', '..o...o...o...o.', b, 2, g=0.3)
    c.mel('vc', 'r:8 C4:4 B3:2 A3:2 | G3:8 | r:8 | E4:6 D4:2 | B3:8', 0, 0.5, att=0.4)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        c.ch('vln', voice(s, 64, 3), t, d, 0.55, att=1); c.n('hn', voice(s, 55, 2)[0], t, d, 0.5, att=0.8)
        c.seq('pluck', ost(s, 45, (0, 7, 12, 7, 't', 7, 12, 7), (0, 4)), b, 2, 0.5, vel=0.5, g=0.6, send=1.2)
        c.pat('kick', 'x.......x.x.....', b, 2, g=0.5, send=0.1); c.pat('tom', '............x.x.', b + 1, 1, g=0.5)
        c.pat('hat', '..x...x...x...x.', b, 2, g=0.3)
    return c


@cue
def dojo():
    c = Cue('dojo', 96, 16, rt=2.2, wet=0.32, lufs=-19)
    # D in-scale colour: D Eb G A Bb
    sc = [62, 63, 67, 69, 70, 74, 75, 79]
    c.n('dark', 'D2', 0, 64, 0.6, g=0.6); c.n('cb', 'D2', 0, 32, 0.5, att=1); c.n('cb', 'D2', 32, 32, 0.5, att=1)
    for b in range(16):
        fig = [(0, 2, 3, _, 4, 3, 2, _), (5, _, 4, 3, _, 2, _, 1), (0, 2, 3, 5, _, 6, 5, 3), (4, _, 3, _, 2, _, 0, _)][b % 4]
        c.seq('koto', [None if j is None else sc[j] - (12 if b >= 8 and b < 12 else 0) for j in fig], b, 1, 0.5, vel=0.7, g=1.0)
        c.pat('taiko', 'X.......x.x.....' if b % 2 == 0 else 'X.....x...x.....', b, 1, g=0.9)
        c.pat('rim', '....x.......x..x', b, 1, g=0.4); c.pat('log_h', '..x..x....x..x..', b, 1, g=0.35, pan=0.4)
    c.mel('fl', 'r:4 A4:3 Bb4:1 A4:4 r:8 | D5:4 Eb5:1 D5:1 Bb4:2 A4:6 r:10 | G4:2 A4:2 D5:8', 0, 0.6, g=1.1, att=0.15, send=1.3)
    c.h('gong', 0, 0.7, g=0.6); c.h('bowl', 32, 0.7, g=0.5)
    c.L = 1
    c.pat('taiko_m', 'x..x..x...x.x...', 0, 16, g=0.9); c.pat('tom', '..x...x.x.....xx', 0, 16, g=0.7, pan=-0.4); c.pat('tom_h', '.x...x.....x.x..', 0, 16, g=0.6, pan=0.4)
    c.pat('kick', 'x.....x.x.......', 0, 16, g=0.6, send=0.1)
    for b in range(16):
        r = 38 if (b // 4) % 2 == 0 else 39 if b % 4 == 3 else 43
        c.seq('vc_s', [(r + o, 1.2 if i % 3 == 0 else .8) for i, o in enumerate((0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 0, 8, 7, 1, 0))], b, 1, vel=0.8, g=0.6)
        if b % 4 == 0: c.brass([r, r + 7, r + 12], b * 4, 3, 0.85); c.ch('vln_t', [74, 75, 81], b * 4, 14, 0.5, att=1, g=0.7); c.h('crash_m', b * 4, 0.7, g=0.5)
    for b in (3, 7, 11, 15): fill(c, b)
    return c


@cue
def training():
    c = Cue('training', 112, 16, rt=2.0, wet=0.26, lufs=-19)
    P = ['Gm', 'Eb', 'Bb', 'F', 'Gm', 'Eb', 'Cm', 'D']
    for b, t, s, d in prog(c, P, 2):
        c.seq('pluck', ost(s, 55, (0, 7, 12, 't', 7, 12, 't', 7), (0, 3, 6)), b, 2, vel=0.6, g=0.6, send=0.8)
        c.seq('vc_s', ost(s, 40, (0, _, 0, 0, _, 0, 12, _)), b, 2, 0.5, vel=0.7)
        c.seq('bass', ost(s, 28, (0, _, _, 0, _, _, 0, _)), b, 2, 0.5, dur=1, vel=0.6, g=0.7, send=0.1)
        c.pat('kick', 'x.....x...x.....', b, 2, g=0.8, send=0.1); c.pat('clap', '....x.......x...', b, 2, g=0.4)
        c.pat('hat', 'x.xox.xox.xox.xo', b, 2, g=0.35, send=0.1); c.ch('pad', voice(s, 55, 3), t, d, 0.5, g=0.6)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.pat('taiko', 'X..x..x.X.x...x.', b, 2, g=0.9); c.pat('snare', '....x.......x.xx', b, 2, g=0.6)
        c.ch('vln', voice(s, 67, 3), t, d, 0.7)
        c.seq('vla_s', ost(s, 50), b, 2, vel=0.7, g=0.8)
        for o in (0, 1.5, 3): c.brass([root(s, 43)] + voice(s, 58, 3), t + o, 0.5, 0.85, '_s')
        if i % 4 == 0: c.h('crash', t, 0.7, g=0.5)
    mel = 'G4:3 Bb4:1 D5:4 | Eb5:3 D5:1 Bb4:4 | D5:3 C5:1 Bb4:2 F4:2 | A4:6 r:2 | G4:3 Bb4:1 D5:2 G5:2 | G5:3 F5:1 Eb5:4 | Eb5:2 D5:2 C5:4 | D5:6 r:2'
    c.mel('hn', mel, 0, 0.9, tr=-12, g=1.6)
    fill(c, 7); fill(c, 15)
    return c


@cue
def oracle():
    c = Cue('oracle', 78, 12, rt=2.2, wet=0.3, lufs=-22, swing=0.1); c.meta['lift'] = 0
    P = ['FM9', 'Dm9', 'Gm9', 'C9', 'Am7', 'D7', 'Gm9', 'C9', 'FM9', 'BbM7', 'Bbm6', 'C9']
    for b, t, s, d in prog(c, P):
        r = root(s, 33)
        c.n('upright', r, t, 1.5, 0.7, g=1.2); c.n('upright', r + 7, t + 2, 1, 0.6, g=1.1); c.n('upright', r + (9 if b % 2 else 10), t + 3.5, 0.5, 0.5)
        c.ch('epiano', voice(s, 57, 4), t, 1.5, 0.5, roll=0.02); c.ch('epiano', voice(s, 57, 4), t + 2.5, 1.2, 0.4, roll=0.02)
        c.pat('shaker', 'x.o.x.o.', b, 1, 0.5, vel=0.5, g=0.3); c.pat('conga', '......x.', b, 1, 0.5, vel=0.4, g=0.3)
        c.h('kick', t, 0.4, g=0.4, send=0.1)
    c.mel('vibes', 'r:1 A5:.5 C6:.5 E6:2 | D6:3 r:1 | r:2 Bb5:1 A5:1 | G5:3 r:1 | r:4 | F#5:1 A5:1 C6:2 | Bb5:3 r:1 | r:4 | C6:1.5 A5:.5 G5:2 | F5:4 | Db5:3 r:1 | E5:2 G5:2', 0, 0.5, g=1.1)
    c.L = 1
    for b, t, s, d in prog(c, P):
        c.strings(voice(s, 55, 4, True), t, d, 0.45, att=0.5)
        c.seq('harp', voice(s, 60, 4) + voice(s, 72, 4), b, 1, 0.5, vel=0.45, g=0.6)
        c.pat('ride', 'x...x.o.', b, 1, 0.5, vel=0.5, g=0.3)
    c.mel('fl', 'r:16 E5:2 G5:2 F#5:4 r:8 | A5:4 G5:2 F5:2 F5:4 r:4', 0, 0.4, g=0.7, att=0.2)
    return c


@cue
def betrayal():
    c = Cue('betrayal', 88, 12, rt=3.0, wet=0.38, lufs=-20)
    P = ['Bm', 'Bm', 'C', 'Bm', 'G', 'F']
    for b, t, s, d in prog(c, P, 2):
        r = root(s, 35)
        c.n('cb_t', r, t, d, 0.6, att=0.6); c.n('dark', r, t, d, 0.6, g=0.6)
        c.seq('vc_p', [(r + 12, 1.2), _, (r + 12, .7), (r + 13, .9), _, (r + 12, .7), (r + 18, 1), _], b, 2, 0.5, vel=0.7, g=1.2)
        c.ch('vln', [r + 36 + 1, r + 36 + 6], t, d, 0.35, att=2, g=0.7)
        c.pat('heart', 'x.......x...x...', b, 2, g=0.7, send=0.2)
        c.n('pno', r + 25, t + 3, 3, 0.5, send=1.5); c.n('pno', r + 24, t + 3.5, 3, 0.5, send=1.5)
    c.mel('bn', 'r:4 F#3:3 G3:1 F#3:4 r:4 | C4:3 B3:1 G3:4 r:8 | D4:4 C#4:4 | C4:6 r:2', 0, 0.6, g=1.0)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        r = root(s, 35)
        c.seq('vc_s', ost(s, 35, (0, 0, 1, 0, 6, 0, 1, 0)), b, 2, vel=0.8)
        c.ch('vla_t', [r + 19, r + 20, r + 24], t, d, 0.6, att=0.5)
        c.brass([r + 12, r + 13, r + 18], t, 1, 0.9, '_s'); c.brass([r + 12, r + 18], t + 3.5, 1, 0.8, '_s')
        c.pat('taiko', 'X..x......x..x..', b, 2, g=0.9); c.n('timp_r', root(s, 41), t + 4, 4, 0.6, att=1.5, g=0.7)
    bend_cluster(c, 16, 6, 59, 0.7); cluster(c, 40, 6, 53, 0.8)
    return c


@cue
def sorrow():
    c = Cue('sorrow', 60, 10, rt=3.6, wet=0.42, lufs=-22, layers=1)
    P = ['Am', 'F', 'C', 'Em', 'Dm', 'Am', 'F', 'E', 'Am', 'E']
    for b, t, s, d in prog(c, P):
        c.n('vc', root(s, 40), t, d, 0.45, att=0.8, rel=1, g=0.7); c.ch('vla', voice(s, 55, 3), t, d, 0.35, att=1, rel=1)
        v = voice(s, 60, 3); c.seq('pno', [root(s, 45), v[0], v[1], v[2]], b, 1, 1, dur=3, vel=0.35, g=0.9)
    c.mel('solo', 'E5:3 C5:1 | A4:4 | G4:2 C5:2 | B4:4 | r:2 D5:1 F5:1 | E5:3 C5:1 | A5:3 F5:1 | G#5:4 | E5:4 | r:4', 0, 0.5, g=1.4, att=0.3)
    return c


@cue
def resolve():
    c = Cue('resolve', 92, 12, rt=2.8, wet=0.34, lufs=-19)
    P = ['Em', 'C', 'G', 'D', 'Am', 'B']
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 40, (0, 0, 7, 0, 0, 7, 0, 7), (0, 3, 6)), b, 2, 0.5, vel=0.65)
        c.n('cb', root(s, 28), t, d, 0.6, att=0.4); c.ch('vla', voice(s, 55, 3), t, d, 0.5, att=0.6)
        c.pat('taiko_m', 'x.......x.....x.', b, 2, g=0.7); c.n('sub', root(s, 28), t, d, 0.5, g=0.4, att=0.3, rel=0.5)
    mel = 'B3:3 E4:1 G4:4 | G4:3 E4:1 C4:4 | D4:3 G4:1 B4:4 | A4:6 F#4:2 | E4:3 A4:1 C5:4 | B4:8'
    c.mel('hn', mel, 0, 0.7, g=1.4, att=0.08)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.seq('vla_s', ost(s, 52), b, 2, vel=0.7, g=0.8); c.ch('choir', voice(s, 60, 3), t, d, 0.7, att=0.5)
        c.ch('tbn', [root(s, 43), root(s, 43) + 7], t, d, 0.7)
        c.pat('taiko', 'X..x..x.X...x.x.', b, 2, g=0.9); c.pat('snare', '....x.......x..x', b, 2, g=0.5)
        c.n('timp', root(s, 40), t, 1, 0.9)
        if i % 2 == 0: c.h('crash_m', t, 0.8, g=0.6)
    c.mel('vln', mel, 0, 0.8, tr=12, g=1.3); c.mel('tbn', mel, 0, 0.7, tr=-12, g=0.8)
    return c


@cue
def lobby():
    c = Cue('lobby', 138, 16, rt=1.8, wet=0.22, lufs=-17)
    # breakbeat hybrid
    c.meta['lift'] = 0.5; c.meta['tone'] = 2
    for b in range(16):
        r = (40, 40, 40, 41, 40, 40, 43, 42)[b % 8]
        c.pat('ikick', 'x.x.......xx....' if b % 2 == 0 else 'x.x.......x..x..', b, 1, g=1.5, send=0.05)
        c.pat('sn', '....X..o.o..X...' if b % 2 == 0 else '....X..o.o..X.oX', b, 1, g=1.2, send=0.3)
        c.pat('hat', 'xoxoxoxoxoxoxoxo', b, 1, g=0.7, send=0.1)
        c.seq('reese', [(r - 12, 1), _, _, (r - 12, .8), _, _, (r - 12, 1), (r, .7)], b, 1, 0.5, dur=0.9, vel=0.9, g=1.6, send=0.05)
        c.seq('vc_s', [(r + o, 1.25 if i in (0, 3, 6, 10, 12) else .75) for i, o in enumerate((0, 0, 0, 12, 0, 0, 13, 0, 0, 0, 12, 0, 6, 0, 7, 6))], b, 1, vel=0.85, g=0.8)
        if b % 2 == 0: c.ch('gtr', [r, r + 7, r + 12], b * 4, 0.75, 1.0, g=1.4); c.ch('gtr', [r, r + 7, r + 12], b * 4 + 1.5, 0.5, 1.0, g=1.4)
    c.L = 1
    for b in range(0, 16, 2):
        t = b * 4; r = 52 if b % 8 < 4 else 55
        for o, k in ((0, 0), (0.75, 0), (2.5, 1), (4, 0), (5.5, 6), (6.5, 5)):
            c.brass([r - 12 + k, r + k, r + 1 + k, r + 7 + k, r + 12 + k], t + o, 0.5, 1.0, '_s', g=1.1)
        c.ch('vln_t', [r + 24, r + 25, r + 30], t, 8, 0.7, g=0.8)
        c.seq('vln_s', [r + 12 + o for o in (0, 1, 6, 7, 12, 7, 6, 1)], b, 2, 0.5, vel=0.8, g=0.7)
        c.pat('taiko', 'X..X..X...X.X...', b, 2, g=0.6); c.h('crash', t, 0.9, g=0.6); c.h('clank', t + 3, 0.8, g=0.5)
    cluster(c, 12, 4, 58, 0.9); cluster(c, 44, 4, 59, 0.9)
    cell(c, 'hn', 'E3', 16, 2, CELL2, vel=1.0, g=1.6); cell(c, 'tpt', 'E4', 48, 2, vel=0.9)
    c.riser(56, 8, 0.5); fill(c, 15, 1)
    return c


@cue
def bullet_time():
    c = Cue('bullet_time', 60, 8, rt=4.5, wet=0.5, lufs=-19, layers=1)
    c.n('dark', 'E1', 0, 32, 0.9, g=1.0); c.n('sub', 'E1', 0, 32, 0.6, g=0.6, att=1, rel=1)
    for i, t in enumerate(range(0, 32, 8)):
        r = (40, 41, 40, 46)[i]
        c.h('boom', t, 0.9, g=0.8)
        c.put(dsp.speed(orch.hit('crash', 0.8), 0.5), t, 0.6, 1.5)
        c.put(dsp.speed(orch.hit('taiko', 1.0), 0.6), t + 4, 1.0, 1.2)
        for k, s in enumerate((0, 7, 12, 13, 19)):
            inst = ('vc', 'vc', 'vla', 'vla', 'vln')[k]
            c.n(inst, r + s, t, 8, 0.6, att=1.5, rel=1.5, g=0.6, bend=np.array([0.5, 0, -0.3, -1.0]))
        c.n('hn', r + 12, t + 2, 6, 0.7, att=1, rel=1.5, bend=np.array([0, 0, 1, 1.5]))
        c.n('tbn', r, t + 2, 6, 0.7, att=1, rel=1.5, bend=np.array([0, -0.5, -1, -2]))
        c.ch('ooh', [r + 24, r + 27, r + 31], t, 8, 0.6, att=2, rel=2)
        c.pat('heart', 'x...x...x...x...', t // 4, 2, 0.5, g=0.6, send=0.5)
    t = c.len
    w = dsp.svf(dsp.pink(t + 2), 300 + 900 * (0.5 + 0.5 * dsp.lfo(t + 2, 4 / t)), 4, 'bp')
    c.put(dsp.widen(dsp.loopify(w, t, 2), 17), 0, 0.5, 1)
    return c


@cue
def rescue():
    c = Cue('rescue', 126, 16, rt=2.4, wet=0.3, lufs=-18)
    P = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A']
    for b, t, s, d in prog(c, P, 2):
        c.seq('vc_s', ost(s, 38, (0, 0, 7, 0, 0, 7, 12, 7, 0, 0, 7, 0, 't', 0, 7, 12)), b, 2, vel=0.8)
        c.n('cb', root(s, 28), t, d, 0.7); drive_kit(c, b, 2, 0.9)
        c.seq('bass', ost(s, 26, (0, 0, 0, 12, 0, 0, 0, 12)), b, 2, 0.5, vel=0.7, g=0.6, send=0.1)
        c.ch('pad', voice(s, 57, 3), t, d, 0.5, g=0.5)
    c.L = 1
    mel = 'D4:1.5 A4:1.5 G4:1 F4:2 E4:2 | F4:1.5 D4:1.5 F4:1 Bb4:4 | A4:1.5 C5:1.5 A4:1 G4:2 F4:2 | G4:6 r:2 | D5:1.5 A4:1.5 D5:1 E5:2 F5:2 | F5:3 D5:1 Bb4:4 | Bb4:1.5 D5:1.5 C5:1 Bb4:2 G4:2 | A4:4 C#5:4'
    c.mel('hn', mel, 0, 0.95, tr=-12, g=1.7); c.mel('tpt', mel, 0, 0.8, g=0.8); c.mel('vln', mel, 0, 0.85, tr=12, g=1.0)
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.pat('snare', '....X..x.x..X.xx', b, 2, g=0.6); c.pat('hat', 'xoxoxoxoxoxoxoxo', b, 2, g=0.3)
        c.seq('vla_s', ost(s, 50, (0, 7, 't', 7)), b, 2, vel=0.75, g=0.7)
        c.ch('tbn', [root(s, 43), root(s, 43) + 7, root(s, 43) + 12], t, d, 0.75)
        c.ch('choir', voice(s, 62, 3), t, d, 0.7)
        if i % 2 == 0: c.h('crash', t, 0.85, g=0.6)
        c.n('timp', root(s, 40), t, 1, 0.9); c.n('timp', root(s, 40), t + 3.5, 1, 0.7)
    fill(c, 7); fill(c, 15)
    return c


@cue
def duel():
    c = Cue('duel', 120, 16, beats=4, rt=2.6, wet=0.3, lufs=-18)
    # 3+3+2 swagger in C# minor
    P = ['C#m', 'C#m', 'D', 'C#m', 'A', 'G', 'F#m', 'G#']
    for b, t, s, d in prog(c, P, 2):
        r = root(s, 37)
        c.seq('vc_s', [(r, 1.3), (r, .7), (r, .7), (r + 12, 1.3), (r, .7), (r, .7), (r + 1, 1.2), (r, .8)], b, 2, 0.5, vel=0.85)
        c.seq('tba_s', [r, _, _, r, _, _, r + 1, _], b, 2, 0.5, vel=0.85, g=0.9)
        c.pat('taiko', 'X.....X.....X...', b, 2, g=1.0); c.pat('tom', '...x.....x....xx', b, 2, g=0.6)
        c.pat('anvil', '......x.....x...', b, 2, g=0.3); c.n('cb', r - 12 if r > 39 else r, t, d, 0.7)
        c.n('reese', r - 12 if r > 39 else r, t, d, 0.6, g=0.4, send=0.1)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        r = root(s, 49)
        c.seq('vln_s', [(r + 12 + o, 1.2 if k in (0, 6, 12) else .75) for k, o in enumerate((0, 3, 7, 3, 8, 7, 0, 3, 7, 3, 8, 7, 12, 8, 7, 3))], b, 2, vel=0.8, g=0.8)
        for o in (0, 1.5, 3): c.brass([r, r + 7, r + 12, r + 13], t + o, 0.5, 0.95, '_s')
        c.ch('choir', voice(s, 61, 3), t, d, 0.8)
        c.pat('snare', 'x..x..x.x..x..xx', b, 2, g=0.5)
        if i % 2 == 0: c.h('crash', t, 0.85, g=0.6); c.h('gong', t, 0.6, g=0.4)
    mel = 'C#4:3 G#4:3 G4:2 | G#4:6 r:2 | A4:3 F#4:3 D4:2 | C#4:6 r:2 | E4:3 A4:3 C#5:2 | B4:3 G4:3 D4:2 | C#4:3 F#4:3 A4:2 | G#4:8'
    c.mel('hn', mel, 0, 1.0, g=1.6); c.mel('tbn', mel, 0, 0.9, tr=-12, g=1.0)
    fill(c, 7); fill(c, 15)
    return c


@cue
def death():
    c = Cue('death', 50, 8, rt=4.5, wet=0.5, lufs=-23, layers=1)
    c.n('dark', 'A1', 0, 32, 0.6, g=0.7)
    c.n('vln', 'E6', 0, 30, 0.3, att=4, rel=3, g=0.6)
    for t, s in ((0, [45, 52, 60]), (8, [41, 53, 57, 60]), (16, [38, 53, 57, 62]), (24, [40, 52, 56, 59])):
        c.strings(s, t, 8, 0.4, att=2.5, rel=2.5); c.ch('ooh', [x + 12 for x in s[1:]], t, 8, 0.4, att=3, rel=2.5, g=0.8)
    c.mel('pno', 'r:2 E5:2 C5:2 B4:2 | A4:6 r:2 | r:2 F5:2 E5:2 D5:2 | B4:6 r:2', 0, 0.4, g=1.0, send=1.5)
    for t in range(0, 32, 4): c.h('heart', t, 0.5, g=0.5, send=0.6)
    return c


@cue
def rebirth():
    c = Cue('rebirth', 66, 10, rt=4.0, wet=0.45, lufs=-19)
    P = ['Am', 'F', 'C', 'G', 'E']
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.ch('ooh', voice(s, 57, 4), t, d, 0.6, att=1.5, rel=1.5, g=1.2)
        c.strings([root(s, 33), root(s, 45)] + voice(s, 57, 3), t, d, 0.5, att=1.5, rel=1.2)
        c.ch('air', voice(s, 72, 3), t, d, 0.6, g=0.7)
        v = voice(s, 69, 4); c.seq('glassb', [v[0], _, v[2], _, v[1], _, v[3], _], b, 2, 0.5, vel=0.45, g=0.5, send=1.5)
    c.mel('solo', 'A5:6 B5:2 | C6:8 | G5:6 E5:2 | D5:8 | E5:4 G#5:4', 0, 0.5, att=0.6)
    c.L = 1
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.ch('choir', voice(s, 60, 4) + [root(s, 48)], t, d, 0.9, att=0.8, rel=1.2, g=1.6)
        c.ch('vln', voice(s, 72, 3), t, d, 0.8, att=0.8)
        c.brass([root(s, 36), root(s, 48), root(s, 48) + 7] + voice(s, 57, 3), t, d, 0.75, att=0.6)
        c.n('timp_r', root(s, 40), t + 4, 4, 0.7, att=2.5, g=0.8); c.n('timp', root(s, 40), t, 2, 0.9); c.h('bd', t, 0.9)
        c.swell(t, 0.9)
    c.h('crash', 0, 0.8, g=0.6)
    return c


@cue
def finale():
    c = Cue('finale', 100, 16, rt=3.2, wet=0.36, lufs=-17)
    P = ['Em', 'C', 'G', 'D', 'C', 'D', 'Bm', 'E']
    mel = 'E4:3 G4:1 B4:4 | C5:3 B4:1 G4:4 | D5:3 B4:1 G4:2 B4:2 | A4:8 | G4:3 C5:1 E5:4 | F#5:3 E5:1 D5:4 | D5:3 B4:1 F#4:4 | G#4:4 B4:4'
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.seq('vc_s', ost(s, 40), b, 2, vel=0.8); c.seq('vla_s', ost(s, 52, (0, 7, 12, 7, 't', 7, 12, 7)), b, 2, vel=0.7, g=0.7)
        c.n('cb', root(s, 28), t, d, 0.8); c.ch('choir', voice(s, 55, 4), t, d, 0.8, g=1.5)
        drive_kit(c, b, 2, 0.9, True); c.n('timp', root(s, 40), t, 1, 0.9); c.n('timp', root(s, 40), t + 4, 1, 0.8)
        c.seq('bass', ost(s, 28, (0, 0, 12, 0, 0, 0, 12, 0)), b, 2, 0.5, vel=0.7, g=0.5, send=0.1)
    c.mel('choir', mel, 0, 0.9, g=1.8); c.mel('hn', mel, 0, 0.85, tr=-12, g=1.3)
    c.L = 1
    c.mel('choir', mel, 0, 1.0, tr=12, g=1.6); c.mel('vln', mel, 0, 0.95, tr=12, g=1.3); c.mel('tpt', mel, 0, 0.85, g=0.9)
    c.mel('choir', mel, 0, 0.9, tr=-12, g=1.2)
    for i, (b, t, s, d) in enumerate(prog(c, P, 2)):
        c.brass([root(s, 36), root(s, 48)] + voice(s, 55, 3), t, d, 0.85)
        for o in (0, 1.5, 3, 4, 5.5): c.ch('tbn_s', voice(s, 50, 3), t + o, 0.5, 0.9, g=0.8)
        c.ch('organ', voice(s, 48, 4), t, d, 0.6, g=0.6)
        c.h('crash', t, 0.9, g=0.6); c.h('boom', t, 0.7, g=0.5)
        c.seq('glock', voice(s, 84, 4), b, 2, 1, vel=0.5, g=0.5)
    fill(c, 7, 1); fill(c, 15, 1)
    return c


@cue
def stealth():
    c = Cue('stealth', 92, 12, rt=2.4, wet=0.32, lufs=-22)
    P = ['E5', 'E5', 'F5', 'E5', 'G5', 'F5']
    for b, t, s, d in prog(c, P, 2):
        r = root(s, 40)
        c.seq('cb_p', [(r - 12, 1.2), _, _, (r - 12, .7), _, _, (r - 11, .9), _], b, 2, 0.5, vel=0.7, g=1.1)
        c.seq('vc_p', [_, _, r + 7, _, _, r + 6, _, r + 7], b, 2, 0.5, vel=0.5, g=1.3)
        c.n('dark', r - 12, t, d, 0.6, g=0.7); c.ch('vla_t', [r + 12, r + 13], t, d, 0.3, att=1.5, g=0.7)
        c.pat('tick', 'x..o..x...o..o..', b, 2, g=0.45); c.pat('log_l', '......x.......x.', b, 2, vel=0.5, g=0.35, pan=-0.3)
        c.pat('kick', 'x.........x.....', b, 2, vel=0.6, g=0.5, send=0.1)
    c.n('hn_m', 'B3', 12, 5, 0.5, att=1); c.n('hn_m', 'C4', 36, 5, 0.5, att=1)
    c.L = 1
    for b, t, s, d in prog(c, P, 2):
        r = root(s, 40)
        c.seq('vc_s', ost(s, 40, (0, _, 0, 1, _, 0, _, 0, 0, _, 6, _, 0, _, 1, _)), b, 2, vel=0.65)
        c.seq('bass', [(r - 12, 1), _, (r - 12, .6), (r - 12, .8), _, (r - 12, .6), (r - 11, .8), _], b, 2, 0.5, vel=0.6, g=0.6, send=0.1)
        c.ch('vln_t', [r + 36, r + 37], t, d, 0.45, att=1, g=0.8)
        c.pat('taiko_m', 'x.....x...x.....', b, 2, g=0.8); c.pat('hat', '..x...x...x...xx', b, 2, g=0.3)
        c.brass([r, r + 6], t + 6, 1.5, 0.6, att=0.5)
    return c


def build(name, out):
    c = CUES[name](); L = c.render()
    for i, x in enumerate(L): dsp.save(f'{out}/{name}.{i}.wav', x)
    meta = {'len': len(L[0]) / dsp.SR, 'bar': round(c.beats * c.spb, 4), 'layers': len(L), 'once': c.once}
    json.dump(meta, open(f'{out}/{name}.json', 'w'))
    print(name, f"{meta['len']:.1f}s", ' '.join(f'{dsp.lufs(x):.1f}' for x in L), flush=True)


if __name__ == '__main__':
    out = os.path.join(dsp.WORK, 'music'); os.makedirs(out, exist_ok=True)
    names = sys.argv[1:] or list(CUES)
    if len(names) > 3:
        from multiprocessing import Pool
        with Pool(int(os.environ.get('JOBS', 4))) as p: p.starmap(build, [(n, out) for n in names], 1)
    else:
        for n in names: build(n, out)
