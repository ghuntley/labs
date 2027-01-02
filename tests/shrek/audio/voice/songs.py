"""Settings for the sung lines, written out note by note with a backing in the style of each scene.
A lyric edited later is fitted to the beat automatically."""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../music'))
import lips
from score import chords, SCALES, pc, Cue, Chord
from sampler import key as K

EXTRA = {'ding': 'D IH1 NG', 'dong': 'D AO1 NG', 'ling': 'L IH1 NG', 'a': 'AH0', 'the': 'DH AH0', 'to': 'T UW1', 'cogs': 'K AA1 G Z', "lordship's": 'L AO1 R D SH IH2 P S',
         'admire': 'AE0 D M AY1 R', 'our': 'AW1 R', 'fire': 'F AY1 R', 'muttering': 'M AH1 T ER0 IH0 NG', 'happier': 'HH AE1 P IY0 ER0', 'happiest': 'HH AE1 P IY0 AH0 S T', "family's": 'F AE1 M L IY0 Z',
         'glorious': 'G L AO1 R IY0 AH0 S', 'ze': 'Z AH0', 'every': 'EH1 V R IY0', 'lay': 'L EY1', 'miles': 'M AY1 AH0 L Z', 'tower': 'T AW1 ER0', 'wind': 'W AY1 N D',
         'nobody': 'N OW1 B AH0 D IY0', "nobody's": 'N OW1 B AH0 D IY0 Z', 'hooves': 'HH UW1 V Z', 'lonesome': 'L OW1 N S AH0 M', 'surcharge': 'S ER1 CH AA2 R JH', 'hysterical': 'HH IH0 S T EH1 R IH0 K AH0 L',
         'terribly': 'T EH1 R AH0 B L IY0', 'mightiest': 'M AY1 T IY0 AH0 S T', 'magnificent': 'M AE0 G N IH1 F AH0 S AH0 N T', 'portrait': 'P AO1 R T R EY2 T', 'highway': 'HH AY1 W EY2'}
WEAK = set('a an the and or of to in on for at is as with by from my your his her our their i you he she we it me him them be am are was will shall that if so then but have has do can'.split())
ONSETS = {'P R', 'B R', 'T R', 'D R', 'K R', 'G R', 'F R', 'TH R', 'P L', 'B L', 'K L', 'G L', 'F L', 'S L', 'S P', 'S T', 'S K', 'S M', 'S N', 'S W', 'T W', 'K W', 'G W', 'P Y', 'B Y', 'F Y', 'M Y', 'K Y', 'HH Y', 'V Y', 'S P R', 'S T R', 'S K R', 'S P L'}
vowel = lambda p: p[-1].isdigit()


def pronounce(w):
    w = w.lower()
    if w in EXTRA: return EXTRA[w].split()
    s = re.sub(r'(.)\1{2,}', r'\1', w)
    if s in ('la', 'le', 'lee', 'lo', 'loo'): return lips.pronounce({'le': 'lee'}.get(s, s))
    ph = lips.pronounce(w)
    return ph if any(map(vowel, ph)) else ph + ['AH0']


def syllables(ph):
    v = [i for i, p in enumerate(ph) if vowel(p)]; cuts = [0]
    for a, b in zip(v, v[1:]):
        k = b
        while k - 1 > a and (k == b and ph[k - 1] != 'NG' or ' '.join(ph[k - 1:b]) in ONSETS): k -= 1
        cuts.append(k)
    cuts.append(len(ph))
    return [ph[a:b] for a, b in zip(cuts, cuts[1:])]


def scan(text):
    """-> [phrase: [{w, i, ph, s}]] with s the stress 0..2."""
    out, cur, i = [], [], 0
    for m in re.finditer(r"[A-Za-z']+|[.!?]+", text.replace('’', "'")):
        t = m.group(0)
        if t[0] in '.!?':
            if cur: out.append(cur); cur = []
            continue
        w = t.strip("'")
        if not w: continue
        sy = syllables(pronounce(w))
        for k, s in enumerate(sy):
            v = next(p for p in s if vowel(p)); st = {'1': 2, '2': 1, '0': 0}[v[-1]]
            if len(sy) == 1: st = 0 if w.lower() in WEAK else 2
            cur.append({'w': w, 'i': i, 'ph': s, 's': st, 'k': k})
        i += 1
    if cur: out.append(cur)
    for ph in out:
        j = len(ph) - 1
        if ph[j]['s'] == 0 and ph[j]['k'] == 0: ph[j]['s'] = 2
    return out


def written(text, unit=1.0):
    """'c5:1 d5 e5+g5:.5+1 r:1 |' -> [(beat, len, midi, kind, syllable)]"""
    out, t, d, k = [], 0.0, [1.0], 0
    for tok in text.replace('|', ' ').split():
        n, _, l = tok.partition(':')
        if l: d = [float(x) for x in l.split('+')]
        if n == 'r': t += d[0] * unit; continue
        ns = n.split('+'); ls = d if len(d) == len(ns) else [d[0]] * len(ns)
        for j, (q, L) in enumerate(zip(ns, ls)): out.append((t, L * unit, K(q), 3 if j else 2, k)); t += L * unit
        k += 1
    return out


def feet_of(mark, flat):
    """'the BELL in the TOW-er goes DING /' marks stresses in capitals and phrase ends with /.
    -> [[(syllable, stressed)]] per phrase"""
    out, cur, k = [], [], 0
    for tok in mark.split():
        if tok == '/': out.append(cur); cur = []; continue
        for part in tok.split('-'):
            cur.append((flat[k], part[0].isupper())); k += 1
    if cur: out.append(cur)
    assert k == len(flat), (k, len(flat), mark)
    return out


def lay(mark, tune, flat, S):
    """Fits marked lyrics to a tune written as pitch/chord per stressed syllable, e.g. 'c5/Am' or 'c5/Am:3'.
    Unstressed syllables share the rest of the pulse and step toward the next stress. -> grid, chords"""
    P = S.get('pulse', 1.0); feel = S.get('feel', 'even'); hold = S.get('hold', 2 * P); final = S.get('final', hold)
    key = pc(S.get('key', 'C')); sc = [(key + i) % 12 for i in SCALES[S.get('mode', 'maj')]]
    split = {'even': {1: [1], 2: [.5, .5], 3: [.5, .25, .25], 4: [.25] * 4}, 'lilt': {1: [1], 2: [2 / 3, 1 / 3], 3: [1 / 3] * 3, 4: [1 / 3, 1 / 3, 1 / 6, 1 / 6]},
             'swing': {1: [1], 2: [.6, .4], 3: [.4, .2, .4], 4: [.3, .3, .2, .2]}}[feel]
    T = []
    for tok in tune.replace('|', ' ').split():
        a, _, l = tok.partition(':'); n, _, c = a.partition('/'); T.append(([K(x) for x in n.split('+')], c, float(l) if l else None))
    ti = 0; phrases = feet_of(mark, flat); out, prog = [], []; t = 0.0
    up = lambda q, d: next(r for r in range(q + d, q + 4 * d, d) if r % 12 in sc)
    def toward(a, b, n):
        if not n: return []
        d = 1 if b >= a else -1
        steps = [q for q in range(a + d, b, d) if q % 12 in sc] if a != b else []
        if len(steps) >= n: return [steps[int((i + .5) * len(steps) / n)] for i in range(n)]
        nb = up(a, 1 if b <= a else -1)
        return [nb if i % 2 == 0 else a for i in range(n)]
    def below(a, n):
        res = [up(a, -1)]
        while len(res) < n: res.insert(0, up(res[0], -1))
        return res[-n:] if n else []
    pick = lambda n: ((P / 3 if feel == 'lilt' else P / 2) if n <= 2 else P / n)
    for pi, ph in enumerate(phrases):
        last = pi == len(phrases) - 1
        i = next(j for j, (_, st) in enumerate(ph) if st)
        pre = [s for s, _ in ph[:i]]; F = []
        for s, st in ph[i:]:
            if st: F.append([s])
            else: F[-1].append(s)
        if pre:
            d = pick(len(pre))
            if t == 0: t = P
            for j, (s, q) in enumerate(zip(pre, below(T[ti][0][0], len(pre)))): out.append((t - (len(pre) - j) * d, d, q, 2, s))
        for fi, f in enumerate(F):
            ns, ch, l = T[ti]; ti += 1; end = fi == len(F) - 1
            span = l or ((final if last else hold) if end else P)
            if ch: prog.append(Chord(ch, t, span))
            elif prog: prog[-1].d = t + span - prog[-1].t
            nxt = T[ti][0][0] if ti < len(T) else ns[-1] - 3
            room = span
            if end and not last:
                lead = next(j for j, (_, st) in enumerate(phrases[pi + 1]) if st)
                room = max(span * .5, span - lead * pick(lead) - min(.2, S.get('gap', .15) * P))
            if end and len(f) > 1:
                u = min(P * (2 / 3 if feel == 'lilt' else .5), room / len(f)); ds = [u] * (len(f) - 1) + [room - u * (len(f) - 1)]
            elif end: ds = [room]
            else: ds = [span * x for x in split[len(f)]]
            ps = [ns[0]] + toward(ns[-1], nxt, len(f) - 1); a = t
            for j, (s, d) in enumerate(zip(f, ds)):
                if j == 0 and len(ns) > 1:
                    e = d / (len(ns) + 1)
                    for m, q in enumerate(ns): out.append((a + m * e, e * (2 if m == len(ns) - 1 else 1), q, 3 if m else 2, s))
                else: out.append((a, d, ps[j], 2, s))
                a += d
            t += span
    assert ti == len(T), (ti, len(T), mark)
    return out, prog


def auto(phrases, S):
    """Fallback for a lyric with no written setting."""
    for ph in phrases:
        if not any(s['s'] == 2 for s in ph): ph[0]['s'] = 2
        run = 0
        for s in ph:
            run = 0 if s['s'] == 2 else run + 1
            if run > 2: s['s'] = 2; run = 0
    mark = ' / '.join(' '.join('X' if s['s'] == 2 else 'x' for s in ph) for ph in phrases)
    flat = [s for ph in phrases for s in ph]; o = 5 if S.get('range', (55,))[0] >= 60 else 4
    shape = [f'e{o}/C', f'g{o}', f'a{o}/F', f'f{o}', f'd{o}/G', f'g{o}', f'e{o}/C', f'c{o}']
    n = mark.count('X')
    return lay(mark, ' '.join(shape[i % 8] for i in range(n - 1)) + f' c{o}/C', flat, S)


def song(base=None, mark=None, tune=None, **k): return {**(base or {}), 'mark': mark, 'tune': tune, **k}


# DuLoc: a clockwork waltz in C, one bar to each foot.
# `flow`: the next line carries straight on in time. `gap`: breath between phrases, in pulses.
W = dict(bpm=200, meter=3, pulse=3, feel='lilt', hold=3, final=3, gap=.3, flow=True, key='C', style='waltz', voices=[('cinderella', 0, 1), ('villagerf', -2, .55), ('townsman', -12, .4)])
# The same tune as the duloc cue.
WA, WB = 'e5/C c5/C a4/F g4/C | f5/G7 b4/G7 e5/C c5/C', 'g4/C a4/Am f5/Dm b4/G | c5/F g4/C d5/G7'
WR = 'e5/C c5/C e5/C c5/C'
# Hood: a 6/8 musette in G.
J = dict(bpm=120, meter=2, pulse=1, feel='lilt', hold=2, final=2, gap=.3, flow=True, split=True, key='G', style='jig')
MEN = [('merryman', 0, 1), ('man2', 2, .6), ('villager', -12, .6)]
JA, JB = 'g3/G b3/Em d4/G | c4/C a3/Am f#3/D', 'b3/Em d4/G | '
# The wedding party: soul-pop in B flat.
E = dict(bpm=120, meter=4, pulse=1, feel='even', hold=1, final=1, gap=.3, key='Bb', style='party', flow=True, split=True)

SONGS = {
    'duloc/song.1': song(W, 'the BELL in the TOW-er goes DING-a-ling-DONG / we WIND up our KEYS and go MAR-ching a-LONG', WA),
    'duloc/song.2': song(W, 'at EIGHT we eat POR-ridge at NINE we sa-LUTE / at TEN we ad-MIRE his mag-NIF-i-cent BOOT', WB + ' c5/C'),
    'duloc/song.3': song(W, 'DING DONG DING DONG the GEARS go a-ROUND / no HAP-pi-er COGS in the LAND can be FOUND', WR + ' d5/G7 b4/G7 | c5/Am a4/F b4/G7 c5/C'),
    'duloc/song.4': song(W, "at NOON we all LAUGH at his LORD-ship's best JOKE / at ONE we re-PORT a-ny MUT-ter-ing FOLK", WA),
    'duloc/song.5': song(W, 'at TWO we all MEAS-ure how TALL he has GROWN / the MIGHT-i-est GI-ant that EV-er was KNOWN', WB + ' e5/C'),
    'duloc/song.6': song(W, 'DING DONG DING DONG now STAND ve-ry STILL / and SMILE for your POR-trait / you MUST and you WILL', WR + ' a4/F b4/G | c5/Am d5/Dm | d5/G7 e5/C:7', flow=False),
    'merrymen/song.1': song(J, 'if a DAM-sel is CAUGHT in a JAM / she has ON-ly to CALL here i AM', JA),
    'merrymen/song.2': song(J, 'i SWING down on a VINE / LOO-king TER-ri-bly FINE', 'b3/Em:2 d4/G | c4/C d4/D:2 e4/C'),
    'merrymen/song.3': song(J, 'then he CHAR-ges for LOD-ging and HAM', 'c4/C a3/D7 g3/G:4', voices=MEN),
    'merrymen/song.4': song(J, "there's a SUR-charge for O-gres my DEAR / and a TAX on hys-TER-i-cal FEAR", JA.replace('a3/Am', 'a3/Am:2').replace('f#3/D', 'f#3/D:3')),
    'merrymen/song.5': song(J, 'for one KISS on your GLOVE / i take PAY-ment in LOVE', 'b3/Em:2 d4/G | c4/Am:2 e4/C'),
    'merrymen/song.6': song(J, 'plus the DEED to your CAS-tle each YEAR', 'c4/C a3/D7 g3/G:4', voices=MEN),
    'merrymen/song.7': song(J, 'so pre-PARE you great LUMP for the SHOW / i shall FELL you with ONE migh-ty BLOW', 'b3/G d4/Bm e4/C | d4/G e4/C g4/G', db=1),
    'merrymen/song.8': song(J, 'with a LUNGE and a TWIRL / i will DAZ-zle ze GIRL / and my GLO-ri-ous LE-gend WILL', 'b3/Em d4/G | c4/Am e4/C | d4/G e4/C g4/D7sus4:1.5', db=1, cut=True, flow=False),
    'everafter/song.1': song(E, "GRAB a PART-ner SHAKE the FLOOR / NO-bo-dy's LONE-some A-ny MORE", 'd4/Bb f4 eb4/F7 c4:3 | d4/Gm7 f4 eb4/Eb d4/Bb:3'),
    'everafter/song.2': song(E, "O-gres DON-keys DRA-gons TOO / this odd FAM-ily's HERE for YOU", 'f4/Bb g4/Gm7 g4/Eb d4/Bb:3 | eb4/Eb:2 f4/F7 f4/Bb:3'),
    'everafter/song.3': song(E, 'HERE for YOU / HERE for YOU', 'g4/Eb f4/Bb:3 | eb4/F7 d4/Bb:3', voices=[('man2', -12, .9), ('villagerf', 0, .8), ('villager', -12, .7), ('cinderella', 0, .6)]),
    'everafter/song.4': song(E, 'KICK up MUD and SHAKE the GROUND / HAP-pi-est SWAMP for MI-les a-ROUND', 'eb4/Eb g4 f4/Bb d4 | f4/Gm7 g4/Eb f4/F7:2 f4/Bb:4', flow=False),
    'objection/pep.5': song(dict(bpm=84, meter=4, pulse=1, feel='swing', hold=2, final=4, key='Eb', style='soul'),
                            'then GIVE her a LIT-tle SU-gar / GIVE her a LIT-tle SOUL / oh YEAH', 'bb3/Eb g3 c4/Ab | c4/Cm bb3/Bb g3/Eb | eb4+f4+g4+f4+eb4/Eb'),
    'squatters/road.1': song(dict(bpm=126, meter=4, pulse=1, feel='swing', hold=1, final=3, key='G', style='travel', split=True),
                             'HOOVES on the HIGH-way DUST in the AIR / SING a-long SHREK / OFF we GO with-OUT a CARE', 'b3/G d4 c4/C b3/G | a3/D d4 | b3/G d4 e4/C d4/G'),
    'tagalong/why.2': song(dict(bpm=104, meter=4, pulse=1, feel='even', hold=2, final=4, key='A', mode='min', style='ballad', wobble=1),
                           'NO-bo-dy WALKS be-SIDE me NOW / NO-bo-dy CALLS my NAME / but a FEL-la NEEDS a FRIEND', 'a3/Am c4 b3/G a3/F | c4/Am e4 d4/G:3 | e4/C f4/Dm e4/Am'),
    'tagalong/outside.3': song(dict(bpm=80, meter=4, pulse=1, feel='even', hold=2, final=3, key='A', mode='min', style='lonely', wobble=1, db=-5),
                               'NO-bo-dy WALKS be-SIDE me NOW', 'a3/Am c4 b3/G a3/F'),
    # `lift`: sung this many semitones lower, inside the singer's range, and raised afterwards.
    'songbird/duel.1': song(bpm=112, key='C', style='air', notes='e4:.5 g4:.5 c5:1.5 r:.5 c5:.5 g4:.5 g4:1.5', ch='C:4 | G:4'),
    'songbird/duel.2': song(bpm=112, key='C', style='air', notes='g4:.5 c5:.5 e5:1.5 r:.5 e5:.5 c5:.5 a4+c5:.75+1.25', ch='C:4 | F:4'),
    'songbird/duel.3': song(bpm=112, key='C', style='air', notes='b4:.5 d5:.5 g5:1 r:.5 c5:.5 e5:.5 f5+g5+a5:.5+.5+2.5', ch='G:2.5 C:1.5 F:4', lift=5),
    'songbird/duel.4': song(bpm=100, key='C', style='air', notes='a5+c6:.4+9', ch='F:10', held=True, lift=8, before='e5:.5 g5:.5 a5:.75'),
}
DEFAULT = {'f': dict(bpm=100, meter=4, key='C', style='air', range=(60, 72)), 'm': dict(bpm=100, meter=4, key='C', style='travel', range=(50, 62))}


def compose(key, line, g='m', strict=False, room=.8):
    """-> dict(notes=[(sec, len, midi, phonemes, kind, word, index)], beats, prog, S, grid, lead)"""
    S = SONGS.get(key); ph = scan(line['text']); flat = [s for p in ph for s in p]; grid = None
    try:
        if S and S.get('notes'):
            w = written(S['notes']); assert w[-1][4] == len(flat) - 1
            grid = [(t, d, p, k, flat[i]) for t, d, p, k, i in w]; prog = chords(S['ch'], 4)
        elif S: grid, prog = lay(S['mark'], S['tune'], flat, S)
    except (AssertionError, IndexError, StopIteration, KeyError) as e:
        if strict: raise
        print('refitting', key, e)
    if grid is None:
        S = {**DEFAULT['f' if g in 'fc' else 'm'], **{k: v for k, v in (S or {}).items() if k in ('voices', 'style')}}
        grid, prog = auto(ph, S)
    spb = 60 / S['bpm']; meter = S.get('meter', 4); lead = prog[0].t
    end = grid[-1][0] + grid[-1][1]; total = lead + -(-(end - lead - 1e-6) // meter) * meter
    if S.get('flow'):   # leave room for the next line's upbeat
        over = end - (total - room / spb)
        if over > 0:
            t, d, *rest = grid[-1]; grid[-1] = (t, max(d * .4, d - over), *rest)
    prog[-1].d = total - prog[-1].t
    notes = [(t * spb, d * spb, p, s['ph'], k, s['w'], s['i']) for t, d, p, k, s in grid]
    return dict(notes=notes, beats=total, prog=prog, S=S, grid=grid, lead=lead)


def harmony(p, steps, S):
    if steps in (0, 12, -12): return p + steps
    sc = [(pc(S.get('key', 'C')) + i) % 12 for i in SCALES[S.get('mode', 'maj')]]; d = 1 if steps > 0 else -1
    for _ in range(abs(steps)):
        p += d
        while p % 12 not in sc: p += d
    return p


def accompany(song_):
    """A short backing for one sung line, as a Cue."""
    S, prog, lead = song_['S'], song_['prog'], song_['lead']; meter = S.get('meter', 4); nb = int(round((song_['beats'] - lead) / meter)); st = S.get('style', 'air')
    c = Cue('song-' + st, S['bpm'], max(1, nb), meter, key=S.get('key', 'C'), mode=S.get('mode', 'maj'), hall=1.3 if st != 'air' else 2.2, human=.5)
    c.prog = [Chord(q.name, q.t - lead, q.d) for q in prog if q.t >= lead - 1e-6]
    if st == 'waltz':
        c.bassline(c.part('tuba_s'), 0, nb, 'R..|5..', 36, .75); c.comp(c.part('cembalo', db=-4), 0, nb, '.xx', 60, 72, 3, .7, leg=.5)
        c.comp(c.part('vln_p', db=-5), 0, nb, '.xx', 64, 76, 2, .7); c.drums(c.part('perc', db=-9), 0, nb, {'wood': 'x..', 'wood2': '.xx'}, .6)
        g = c.part('glock', db=-6)
        for t, d, p, *_ in song_['grid']:
            if t >= lead: g.n(t - lead, d, p + 24, .6)
    elif st == 'jig':
        c.bassline(c.part('tuba_s'), 0, nb, 'R..5..', 33, .8); c.comp(c.part('accord', db=-3), 0, nb, '..x..x', 55, 67, 3, .7, leg=.7)
        c.comp(c.part('gtr', db=-3), 0, nb, 'x.ux.u', 50, 64, 3, .7, strum=.01); c.drums(c.part('perc', db=-4), 0, nb, {'frame': 'x.ox.o', 'tamb': '..x..x'}, .8)
        f = c.part('solo', db=-9)
        for t, d, p, *_ in song_['grid']:
            if t >= lead: f.n(t - lead, d * .8, p + 12, .6)
    elif st == 'party':
        c.drums(c.part('perc', db=2, rev=.1), 0, nb, {'k': 'x.x.x.x.', 's': '..x...x.', 'h': 'xoxoxoxo', 'clap': '..x...x.'}, .85)
        c.bassline(c.part('bass', db=2), 0, nb, 'R.8RR.85', 28, .85, leg=.7); c.comp(c.part('piano', db=-2), 0, nb, 'x..x..x.', 60, 74, 3, .7, leg=.6)
        c.comp(c.part('tpt_s', db=-5), 0, nb, '.......x|......x.', 64, 76, 3, .8); c.comp(c.part('egtr', db=-5), 0, nb, '.x.x.x.x', 58, 70, 3, .7, leg=.5)
    elif st == 'soul':
        c.pad(c.part('hammond', db=2), 0, nb, 55, 70, 4, .7); c.comp(c.part('piano', db=0), 0, nb, 'x..x..x.', 58, 72, 4, .7)
        c.bassline(c.part('bass', db=1), 0, nb, 'R-.5R-.8', 28, .8); c.drums(c.part('perc', db=-2), 0, nb, {'k': 'x..x....', 's': '..x...x.', 'h': 'xoxoxoxo'}, .7)
        c.pad(c.part('ooh', db=-4), 0, nb, 60, 72, 3, .6)
    elif st == 'travel':
        c.comp(c.part('uke', db=2), 0, nb, 'x.xux.xu', 60, 74, 3, .7, strum=.01); c.bassline(c.part('cb_p', db=2), 0, nb, 'R.5.R.5.', 31, .8)
        c.drums(c.part('perc', db=-6), 0, nb, {'wood': 'x.x.x.x.', 'shaker': 'xoxoxoxo'}, .7)
    elif st == 'ballad':
        c.arp(c.part('piano', db=2), 0, nb, '02460246', 45, .6); c.pad(c.part('vln', db=-3), 0, nb, 64, 79, 2, .6, swell=.6)
        c.pad(c.part('vc', db=-4), 0, nb, 45, 57, 1, .6); c.arp(c.part('harp', db=-5), 0, nb, '0.2.4.6.', 52, .6)
    elif st == 'lonely':
        c.comp(c.part('piano'), 0, nb, 'x-------', 52, 67, 3, .4, leg=1, strum=.04)
    else:
        c.arp(c.part('harp'), 0, nb, '0246....', 55, .5); c.pad(c.part('vla', db=-8), 0, nb, 55, 67, 2, .4)
    return c
