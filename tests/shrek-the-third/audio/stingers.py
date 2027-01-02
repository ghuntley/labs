"""Interface sounds and musical stingers, played by the same orchestra as the score."""
import numpy as np
import orchestra as O
from orchestra import Score, mel, SR


def S(bpm=120): return Score(bpm, 4, seed=7)
def cut(a, most):
    a = a.mean(1)[:int(most * SR)]
    e = np.abs(a); on = np.where(e > e.max() * .004)[0]
    a = a[:on[-1] + 1] if len(on) else a
    f = min(len(a) // 3, int(.25 * SR)); a = a.copy(); a[-f:] *= np.linspace(1, 0, f) ** 2
    return a


def make():
    out = {}
    def add(name, s, most=3, db=-20, room=.6): out[name] = (cut(s.render('st_' + name, 1, 2.5, room), most), db)
    def one(name, inst, notes, most=1.5, db=-22, bpm=120, vel=100, **k):
        s = S(bpm); s.inst(inst, rev=40); s.mel(inst, 0, notes, vel, **k); add(name, s, most, db)

    one('ui_move', 'mar', 'A5:.2', .25, -28, 240, 70)
    one('ui_ok', 'mar', 'D6:.5 A6:1', .6, -24, 240)
    one('ui_back', 'mar', 'A5:.5 D5:1', .5, -25, 240)
    one('ui_error', 'bsn', 'E3:.5 D#3:1', .6, -24, 200)
    one('tick', 'xyl', 'D6:.2', .2, -27, 240, 80)
    one('prompt', 'cel', 'A5:.5 D6:.5 E6:1', .9, -23, 260)
    one('prompt_hit', 'glock', 'D6:.5 A6:1', .8, -23, 260)
    one('prompt_miss', 'pizz', 'F4:.5 E4:1', .5, -24, 220)
    one('pickup', 'harp', 'D5:.5 E5 A5 D6:1', .9, -23, 300)
    one('count', 'mar', 'A5:1', .5, -22)
    for i, n in enumerate(('D5', 'E5', 'A5', 'D6')):
        s = S(200); s.n('mar', 0, 1, O.pitch(n), 110); s.n('glock', 0, 1, O.pitch(n) + 12, 60); add('note_' + 'abcd'[i], s, .7, -22)
    s = S(300); s.mel('glock', 0, 'A6:.5 D7:2', 110); s.n('cel', .5, 2, 98, 90); add('coin', s, .6, -24)
    s = S(240); s.mel('cel', 0, 'D5:.5 E5 A5 D6 E6 A6:2', 100); s.n('slow', 0, 4, [62, 69, 74], 70); add('heal', s, 1.4, -22)
    one('chime', 'cel', 'A5:.5 D6:2', 1.4, -23, 200)
    s = S(120); s.gliss('harp', 0, 1.5, 62, 98, 90); add('harp', s, 2.2, -22)
    s = S(160); s.mel('harp', 0, 'D5:.5 A5 D6:2', 100); s.n('fl', 1, 1.5, 86, 70); add('objective', s, 1.4, -23)
    s = S(160); s.mel('cel', 0, 'E5:.5 A5 D6:2', 90); s.n('harp', 0, 3, [50, 57, 62], 80); add('checkpoint', s, 1.6, -24)
    s = S(150); s.mel('tpt', 0, 'A4:.5 D5:.5 F#5:.5 A5:2', 100); s.n('str', 1.5, 2, [62, 66, 69, 74], 90); s.n('timp', 1.5, 1, 50, 90); add('success', s, 2.2, -20)
    s = S(150); s.mel('brass', 0, 'D5:1/3 D5 D5 G5:1.5 F#5:.5 G5:2', 105); s.n('tbn', 1, 4, [55, 59, 62], 90); s.n('timp', 3, 1, 43, 110); s.n('odr', 3, 2, 57, 80); s.n('brass', 3, 2, [67, 71, 74], 100); add('tada', s, 3, -19)
    s = S(130); s.mel('tpt', 0, 'D5:.5 D5:.25 D5:.25 A5:1 F#5:.5 A5:.5 D6:2.5', 108); s.mel('tpt', 0, 'A4:.5 A4:.25 A4:.25 F#5:1 D5:.5 F#5:.5 A5:2.5', 95)
    s.n('horn', 3, 2.5, [62, 66, 69], 100); s.n('tuba', 3, 2.5, 38, 100); s.roll('timp', 2, 1, 45, 60, 110); s.n('timp', 3, 1, 50, 115); s.n('odr', 3, 2, 57, 90); add('fanfare', s, 3.6, -19)
    s = S(110); s.mel('tbn', 0, 'A3:.75 G#3:.75 F#3:.75 F3:2.5', 100); s.n('tuba', 2.25, 2.5, 41, 90); s.n('timp', 2.25, 1, 41, 90); add('fail', s, 3, -21)
    s = S(100); s.mel('mtpt', 0, 'D4:.8 C#4:.8 C4:.8 B3:3', 110); s.expr('mtpt', 2.4, 5.4, 127, 60); s.mel('tbn', 0, 'D4:.8 C#4:.8 C4:.8 B3:3', 70); add('sad_trombone', s, 3.4, -21)
    s = S(220); s.mel('cel', 0, 'D6:.5 E6 G6 A6 B6 D7 E7:3', 105); s.mel('harp', 0, 'G5:.5 B5 D6 G6:3', 90); s.n('str', 2, 5, [67, 71, 74, 78], 80); s.n('glock', 3, 3, 98, 90); add('secret', s, 2.8, -20)
    s = S(200); s.n('brass', 0, 1.5, [62, 69, 74, 78], 115); s.n('timp', 0, 1, 50, 110); add('go', s, 1.2, -20)
    s = S(120); s.n('hit', 0, 1, 50, 120); s.n('trem', 0, 3, [50, 51, 56, 62, 63], 110); s.n('tbn', 0, 2, [38, 44], 110); s.n('timp', 0, 1, 38, 120); s.expr('trem', 0, 3, 127, 20); add('sting', s, 2.4, -19)
    s = S(120); s.n('brass', 0, .4, [50, 53, 57], 115); s.n('brass', .6, 2.5, [49, 52, 58], 120); s.n('tuba', .6, 2.5, 37, 110); s.n('timp', 0, .5, 38, 110); s.n('timp', .6, 1, 37, 120); s.n('trem', .6, 2.5, [61, 64, 70], 90); add('dun', s, 2.4, -19)
    s = S(120); s.n('pno', 0, 3, [26, 38, 39, 44, 50, 51, 56], 127); s.n('pno', 0, 3, [86, 87, 92], 110); add('piano_sting', s, 2.6, -19)
    s = S(300); s.mel('xyl', 0, 'C7:.5 G6 E6 C6 G5 E5 C5:1', 110); s.n('bsn', 3, 1, 48, 110); add('ko', s, 1.1, -22)
    s = S(260); s.mel('fl', 0, 'E6:.5 G6 E6 G6 D6 F6 D6 F6', 90); s.mel('cel', 0, 'B6:1 G6 A6 F6', 80); add('dizzy', s, 1.2, -25)
    s = S(120); s.gliss('harp', 0, 1.6, 50, 86, 90); s.n('trem', 0, 2, [62, 69, 74], 90); s.expr('trem', 0, 1.8, 30, 127); add('charge', s, 1.2, -23)
    return out
