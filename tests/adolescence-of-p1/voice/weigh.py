"""Weighs measured takes of a line and decides what to record next.

A take must carry the right words in the right voice, cleanly and at a plausible length.
Among those that do, the one that best carries the intended feeling wins, as long as it
still sounds like the same person."""
import difflib, math, re

FILLER = set('oh ah uh ugh aw hm hmm um ha hah haha huh mm ooh and hundred thousand'.split())
ODD = re.compile(r'okay|right|gonna|going|doctor|mister|crysto|cryo|kime|chaim|kruk|kruck|fortran|hundley|matlack|virdell|dell|belford|jacklin|macfarland|waterton|ectomorph|babbage|chekhov|ool|kay|itay|alright|wanna|gotta|center|centre|gray|grey|delta|pie|wodehouse|texturi|loma|pone|hartke|tolstoy|pinocchio|potomac|bernel|resume|rezum|thou|thaw|dylan|\bem\b|\bm\b')


NAMES = {'greg', 'linda', 'burke', 'mike', 'rosen', 'connors', 'simpson', 'weston'}


def words(t):
    t = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    return [w for w in re.findall(r"[a-z']+", t) if w not in FILLER]


def dropped(t, j):
    """Words lost, added or swapped outright, which letter-level agreement can forgive."""
    if t['acc'] >= 0.995 or re.search(r'\d', t['heard']): return 0
    b = words(t['heard']); best = None
    for want in j['want']:
        a, n = words(want), 0
        for o, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            x, y = ' '.join(a[i1:i2]), ' '.join(b[j1:j2])
            if o == 'equal' or ODD.search(x + ' ' + y) or (difflib.SequenceMatcher(None, x, y).ratio() >= 0.6 and not any(n in a[i1:i2] and n not in y.replace(' ', '') for n in NAMES)): continue
            if o == 'replace' and "'" in x and x.split("'")[0] == y.split()[0] and j2 - j1 == 2: continue
            n += max(i2 - i1, j2 - j1) * (0.4 if x in ('the', 'a') else 1)
        best = n if best is None else min(best, n)
    return best or 0


def whole(o, j):
    """Whether the last words of the line were heard."""
    tail = lambda t: re.sub(r'[^a-z]', '', t.lower())[-8:]
    return o['acc'] >= 0.9 and max(difflib.SequenceMatcher(None, tail(w), tail(o['heard'])).ratio() for w in j['want']) >= 0.6


def ratio(o, j): return (o['speech'] - o.get('idle', max(0, o['gap'] - 0.8))) / j['exp']


def climb(o, j):
    """Semitones above the voice's resting pitch. Deep voices may climb a little further."""
    if j.get('hush') or not (o.get('f0') and j.get('f0')) or o.get('speech', 0) < 1.2: return 0.0
    st = 12 * math.log2(o['f0'] / j['f0'])
    return st - min(st, max(0.0, 12 * math.log2(140 / j['f0'])) * 0.6) if st > 0 else st


def room(j): return min(12, 7 + j.get('rise', 0))
def ceiling(j): return 0.78 if j.get('who') == 'n' else min(0.95, max(0.9 if j.get('hot') else 0.84, j.get('rest', 0.48) + 0.14))


def excess(o, j):
    """How far a take overshoots, in semitones past what the mood allows."""
    if o.get('speech', 0) < 1.2 or j.get('hush') or 'aro' not in o: return -9.0
    return max(climb(o, j) - room(j), (o['aro'] - ceiling(j)) * 50)


def clean(o): return o.get('sim', 0) > 0.62 and o.get('mos', 0) > 3.8 and o.get('aro', 0) < 0.97
def overdone(o, j): return excess(o, j) > (4 if clean(o) else 2.5 if j.get('hot') else 1.5)


def off(d, want):
    """Falling short of the intended feeling costs more than going past it."""
    e = d - want
    if abs(want) < 0.04: return 0.6 * max(0, abs(e) - 0.12)
    return max(0, abs(e) - 0.04) * (0.5 if e * want > 0 else 1.0)


def feeling(o, j, base=None):
    f = j.get('feel') or {}
    ra, rv = base or (j.get('rest', 0.48), j.get('restv', 0.4))
    a, v = f.get('a', 0.0), f.get('v', 0.0)
    a = min(a, max(0.0, 0.88 - ra)) if a > 0 else max(a, min(0.0, 0.2 - ra))
    da, dv = o['aro'] - ra, o['val'] - rv
    emo = o.get('emo', {})
    hit = min(1, sum(emo.get(e, 0) for e in f.get('emo', [])))
    wrong = min(1, sum(emo.get(e, 0) for e in f.get('avoid', [])))
    miss = min(1.2, off(da, a) * 4) + 0.4 * min(1.0, off(dv, v) * 3)
    o['miss'] = round(miss * (1 - 0.6 * hit) + 0.3 * wrong, 3)
    o['da'], o['dv'] = round(da, 3), round(dv, 3)
    return -miss + 0.6 * hit - 0.3 * wrong + (min(o['rng'], 12) / 12 * 0.3 if f.get('live') else 0)


def score(o, j, base=None):
    sp, w = o['speech'], j['words']
    o['miss'], o['feel'] = 9, -9
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.85)
    rt = ratio(o, j); tiny, hot, hush = sp < 1.6, j.get('hot'), j.get('hush')
    simmin = j.get('simmin', 0.0 if tiny else 0.25 if sp < 3 else 0.35)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.3 if sp < 3 else 2.7)
    if tiny: simmin, mosmin = 0.0, min(mosmin, 1.5)
    lost = dropped(o, j); o['lost'] = lost
    leak = re.match(r'\W*(direction|line)\b', o.get('heard', ''), re.I) and not any(re.match(r'\W*(direction|line)\b', x, re.I) for x in j['want'])
    ex = excess(o, j)
    why = [n for n, bad in (('words', o['acc'] < need or leak or lost >= 1), ('length', not 0.45 <= rt <= (3.2 if w <= 3 else 2.3)), ('pause', o['gap'] > 6),
                            ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped')),
                            ('overdone', not tiny and ex > (8 if j.get('hot') else 5) and not clean(o))) if bad]
    o['feel'] = round(feeling(o, j, base), 3); st = o['st'] = round(climb(o, j), 1)
    # past a safe level, polish and likeness stop competing with the acting
    s = 7 * min(o['acc'], 0.98) + (0.25 if hush else 0.5) * min(o['mos'], 3.8 if hot else 4.3)
    s += (0.8 if hush else 2.0) * min(o['sim'], 0.62 if hot else 0.75) + (0.6 if tiny else 1.3) * o['feel']
    if not (tiny or hush):
        over = max(0, st - room(j))
        s -= 0.8 * max(0, (3.1 if hot else 3.5) - o['mos']) + 0.2 * over + 0.25 * max(0, over - 3) + 0.1 * max(0, -st - 7) + 8 * max(0, o['aro'] - ceiling(j))
    if not hush and 0.8 < sp: s -= 3 * max(0, (0.3 if tiny else 0.45) - o['sim'])
    if not hush and tiny: s -= 0.8 * max(0, 2.8 - o['mos'])
    s -= 1.5 * lost + max(0, rt - 1.3) * 2.2 + max(0, 0.65 - rt) * 4 + max(0, o['gap'] - 1.2) * 0.5 + (3 if o.get('capped') else 0)
    return round(s, 3), not why, ','.join(why)


def drawn(j, takes):
    good = [t for t in takes if t['ok']]
    return bool(good) and j['words'] > 4 and all(ratio(t, j) > 1.55 for t in good)


def upcoming(j, takes):
    """Which takes of a line to record next. An empty list means the line is finished."""
    have = {t['i'] for t in takes}; left = [i for i in range(len(j['takes'])) if i not in have]
    least = min(j.get('min', 1), len(j['takes']))
    if len(takes) < least: return left[:least - len(takes)]
    if not left: return []
    good = [t for t in takes if t['ok']]
    if not good:
        if len(takes) >= least + 4: return []
        return [i for i in left if not j['takes'][i].get('more')][:2] or left[:1]
    if len(takes) > least:
        # still overplayed after one gentler try: try once more
        if len(takes) == least + 1 and all(overdone(t, j) for t in good): return [i for i in left if j['takes'][i].get('mild')][:1]
        return []
    if all(overdone(t, j) for t in good) or drawn(j, takes) or min(t.get('miss', 0) for t in good) > j.get('miss', 9):
        return [i for i in left if j['takes'][i].get('more')][:1]
    return []


def wording(j, i, takes):
    t = j['takes'][i]; good = [x for x in takes if x['ok']]
    wild = (good and all(overdone(x, j) for x in good)) or (not good and any(overdone(x, j) or 'overdone' in x.get('why', '') for x in takes))
    if wild and t.get('mild'): return t['mild']
    if t.get('brisk') and drawn(j, takes): return t['brisk']
    return t['text']


def resting(seen, ra, rv):
    """Where a voice sits at ease: its reference, drifting toward what its takes have shown."""
    if not seen: return ra, rv
    w = min(1, len(seen) / 6)
    return tuple(r + w * max(-0.2, min(0.2, sorted(x[n] for x in seen)[len(seen) // 2] - r)) for n, r in enumerate((ra, rv)))


def evidence(o, j):
    """What one take says about its voice at rest."""
    if j.get('hot') or j.get('hush') or o.get('speech', 0) < 2 or o.get('acc', 0) < 0.8: return None
    f = j.get('feel') or {}
    return [o['aro'] - 0.7 * f.get('a', 0), o['val'] - 0.5 * f.get('v', 0)]
