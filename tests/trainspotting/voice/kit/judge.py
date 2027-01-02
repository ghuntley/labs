"""Chooses among takes of a line.
Hard checks cover the words, the voice, clean audio and a plausible length.
Past those, the take that best carries the intended feeling wins."""
import math


def rest(r, k):
    return r.get(k, {'aro': 0.48, 'val': 0.4}[k])


def landed(o, aim, r):
    """How well a take lands on its direction, roughly -2..1.5. Targets are shifts from the
    speaker's resting voice. Falling short costs more than going too far."""
    if not aim or o['speech'] < 0.6: return 0.0
    s = 0.0
    for k, w, slope in (('aro', 1.0, 4.0), ('val', 0.6, 3.0)):
        want = aim.get(k, 0.0); e = (o[k] - rest(r, k)) - want
        if abs(want) < 0.05: s -= w * min(0.6, max(0, abs(e) - 0.14) * 2)
        elif e * want > 0: s -= w * min(1.0, max(0, abs(e) - 0.1) * slope * 0.6)
        else: s -= w * min(1.0, max(0, abs(e) - 0.05) * slope)
    if aim.get('emo'): s += 0.6 * min(1, sum(o['emo'].get(e, 0) for e in aim['emo']))
    if aim.get('avoid'): s -= 0.5 * min(1, sum(o['emo'].get(e, 0) for e in aim['avoid']))
    s += aim.get('live', 0.35) * min(o['rng'], 12) / 12
    return s * aim.get('k', 1.0) * (0.6 if o['speech'] < 1.6 else 1.0)


def drift(o, r):
    return 12 * math.log2(o['f0'] / r['f0']) if o.get('f0') and r.get('f0') else 0.0


def judge(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    hot, soft, extra = j.get('hot'), j.get('soft'), j.get('extra', 0)
    loose = hot or soft
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.86)
    stray = o.get('lead', 0) + o.get('tail', 0)
    ratio = (sp - o['idle'] - min(extra, stray)) / j['exp']
    tiny = sp < 1.6
    simmin = j.get('simmin', 0.0 if tiny else 0.1 if soft else (0.25 if sp < 3 else 0.35 if sp < 6 else 0.4) - (0.1 if hot else 0))
    mosmin = j.get('mosmin', 0.0 if tiny else 1.3 if soft else (2.6 if sp < 3 else 3.0) - (0.7 if hot else 0) - (0.4 if extra else 0))
    st = drift(o, r); top = j.get('top', 0.9 if hot else 0.84)
    words = o['acc'] >= need and o['lost'] <= j.get('lost', 12) and o['edge'] <= j.get('edge', 6)
    # a short shout can still be plainly overblown
    blown = tiny and hot and not soft and sp >= 0.6 and j.get('mosmin', 1) > 0 and (st > 16.5 or o['mos'] < 1.8)
    why = [n for n, bad in (('words', not words), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)), ('pause', o['gap'] > 3.2),
                            ('stray', stray > 2.2 + extra),
                            ('voice', o['sim'] < simmin or (not (loose or tiny) and abs(st) > (15 if j.get('wide') else 12)) or (hot and not soft and not tiny and st > 16) or blown),
                            ('overdone', not (soft or tiny) and o['aro'] > top + 0.08),
                            ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(landed(o, j.get('aim'), r), 3)
    # Beyond a safe level, polish and likeness stop competing with the acting.
    s = 7 * min(o['acc'], 0.97) + (0.2 if soft else 0.5) * min(o['mos'], 3.5 if loose else 4.2)
    s += (0.6 if soft else 1.6) * min(o['sim'], 0.55 if hot else 0.7) + 1.3 * o['feel']
    s -= max(0, ratio - 1.45) * 2 + max(0, 0.7 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.6 + max(0, stray - 1.0 - extra) * 0.6
    s -= (3 if o.get('capped') else 0) + 10 * max(0, o['aro'] - top)
    if not loose: s -= 0.12 * max(0, abs(st) - (10 if j.get('wide') else 7)) + (0 if tiny else 0.8 * max(0, 3.6 - o['mos']))
    elif hot: s -= 0.15 * max(0, st - 10) + (0 if tiny else 0.6 * max(0, 3.0 - o['mos']))
    if soft: s -= 1.5 * o['vf']  # a whisper has little pitch
    if j.get('rush'): s -= 3 * max(0, ratio - 1.0)
    if 'burr' in o and r.get('burr'): s += (0.5 if loose else 1.0) * min(1.0, o['burr'] / max(0.3, r['burr']))  # keeps its accent
    return round(s, 3), not why, ','.join(why)


def overdone(o, j, r):
    """A take played too hard."""
    return 'aro' in o and (o['aro'] > j.get('top', 0.9 if j.get('hot') else 0.84) - 0.02 or drift(o, r) > (14 if j.get('hot') or j.get('wide') else 10))


def underdone(takes, j, r):
    """Takes that all fell short of the energy asked for."""
    want = (j.get('aim') or {}).get('aro', 0); T = [t for t in takes if 'aro' in t]
    return bool(T) and want >= 0.08 and all(t['ok'] and t['aro'] - rest(r, 'aro') < want - 0.08 for t in T)


def upcoming(j, takes, rnd, everything=False):
    """Which takes of a line to record in this round."""
    have = {t['i'] for t in takes}; left = [i for i in range(len(j['takes'])) if i not in have]
    if everything: return left
    least = j.get('least', 1)
    if len(takes) < least: return left[:least - len(takes)]
    if rnd > j.get('rounds', 3): return []
    good = [t for t in takes if t['ok']]
    if not good: return left[:2]
    if rnd > 1: return []
    if len(takes) < least + j.get('more', 1) and max(t['feel'] for t in good) < j.get('floor', -9): return left[:1]
    return []
