"""Chooses among takes of a line."""
import math, re


def rest(r):
    """A voice's resting arousal and valence, drawn a little toward the common middle."""
    return 0.7 * r.get('aro', 0.47) + 0.3 * 0.47, 0.6 * r.get('val', 0.37) + 0.4 * 0.37


def feeling(o, f, r):
    """How well a take lands on the intended feeling, about -1.5..1.5. f holds shifts from the voice's rest."""
    if not f or o['speech'] < 0.7:
        return 0.0
    ra, rv = rest(r)

    def off(got, want, slack):  # falling short of the feeling costs more than going past it
        e = got - want
        if abs(want) < 0.05:
            return 0.6 * max(0, abs(e) - 0.12)
        return 0.6 * max(0, abs(e) - slack) if e * want > 0 else max(0, abs(e) - 0.03)
    s = -min(1.0, off(o['aro'] - ra, f.get('aro', 0.0), 0.15) * 5)
    s -= 0.35 * min(1.0, off(o['val'] - rv, f.get('val', 0.0), 0.2) * 3)  # valence mostly follows the words
    s += 0.6 * min(1, sum(o['emo'].get(e, 0) for e in f.get('emo', [])))
    s -= 0.4 * min(1, sum(o['emo'].get(e, 0) for e in f.get('avoid', [])))
    if f.get('hush'):
        s += max(0, 0.6 - o['voiced']) * 0.8
    elif f.get('live'):
        s += 0.35 * min(o['rng'], 12) / 12
    return s * (0.6 if o['speech'] < 1.6 else 1.0)


def score(o, j, r):
    """Gates on words, length, identity and quality. Beyond a modest bar identity and quality stop counting,
    since both fall for strongly acted speech, and the feeling decides."""
    sp, w = o['speech'], j['words']
    if sp < 0.15:
        return -99, False, 'silent'
    f = j.get('feel') or {}
    need = j.get('need', 0.55 if w <= 2 else 0.75 if w <= 4 else 0.88)
    extra = j.get('extra', 0)  # seconds allowed for a laugh or a sigh
    ratio = (sp - o['idle'] - min(extra, o['lead'] + o['tail'])) / j['exp']
    tiny, hot, hush = sp < 1.5, bool(j.get('hot')), bool(f.get('hush'))
    simmin = j.get('simmin', 0.0 if tiny else (0.3 if sp < 3 else 0.42 if sp < 6 else 0.48) - (0.1 if hot else 0) - (0.12 if hush else 0))
    mosmin = j.get('mosmin', 0.0 if tiny else (2.5 if sp < 3 else 3.2) - (0.5 if hot else 0) - (0.6 if hush else 0))
    drift = 12 * math.log2(o['f0'] / r['f0']) if o['f0'] and r.get('f0') else 0.0
    room = max(0.0, 12 * math.log2(135 / r['f0'])) * 0.6 if drift > 0 else 0.0  # deep voices climb further when raised
    drift -= min(room, drift) if drift > 0 else 0
    why = [n for n, bad in (
        ('words', o['acc'] < need or o['lost'] > j.get('lost', 11) or (re.match(r'\W*direction', o['heard'], re.I) and not re.match(r'\W*direction', j['want'][0], re.I))),
        ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)),
        ('noise', o['lead'] + o['tail'] > 2.0 + extra),
        ('pause', o['gap'] > 3.5),
        ('voice', o['sim'] < simmin or (not tiny and abs(drift) > (15 if hot else 12))),
        ('quality', o['mos'] < mosmin),
        ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, f, r), 3)
    loose = hot or hush
    s = 8 * min(o['acc'], 0.97) + (0.15 if hush else 0.5) * min(o['mos'], 3.8 if loose else 4.2)
    s += 1.8 * min(o['sim'], 0.6 if loose else 0.72) + 1.3 * o['feel']
    if not tiny:  # past this the voice stops sounding like its owner
        s -= 0.8 * max(0, (3.4 if loose else 3.8) - o['mos']) + 0.1 * max(0, abs(drift) - (10 if hot else 7))
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.7 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + max(0, o['lead'] + o['tail'] - 1 - extra) * 0.5
    s -= 3 if o.get('capped') else 0
    return round(s, 3), not why, ','.join(why)


def overdone(o, j, r):
    f = j.get('feel') or {}
    return ('voice' in o.get('why', '') or 'quality' in o.get('why', '')) and o['aro'] > rest(r)[0] + max(0.1, f.get('aro', 0))
