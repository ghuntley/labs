"""Rates a take against the performance its line asks for.

A take fails when words are wrong, the voice is not the character's, the audio is poor or the timing is off.
Among passing takes, the one that carries the intended feeling best wins.
"""
import math
import numpy as np

# axis -> [(head, sign)]
AXES = {
    'aro': [('Arousal', 1), ('v_AROU', 1)], 'val': [('Valence', 1), ('v_VALN', 1)], 'dom': [('Submissive_vs._Dominant', 1), ('v_STNC', 1)],
    'expr': [('Monotone_vs._Expressive', 1)], 'harsh': [('Soft_vs._Harsh', 1)], 'cold': [('Warm_vs._Cold', 1)], 'hes': [('Confident_vs._Hesitant', 1)],
    'hum': [('Serious_vs._Humorous', 1)], 'detach': [('Vulnerable_vs._Emotionally_Detached', 1)],
    'anger': [('Anger', 1), ('v_S_RANT', 1)], 'irrit': [('Impatience_and_Irritability', 1)], 'contempt': [('Contempt', 1)], 'malice': [('Malevolence_Malice', 1)],
    'disgust': [('Disgust', 1)], 'bitter': [('Bitterness', 1)], 'sour': [('Sourness', 1)], 'pride': [('Pride', 1)], 'tease': [('Teasing', 1)],
    'amuse': [('Amusement', 1)], 'elation': [('Elation', 1)], 'triumph': [('Triumph', 1)], 'hope': [('Hope_Enthusiasm_Optimism', 1)],
    'content': [('Contentment', 1)], 'affect': [('Affection', 1)], 'sad': [('Sadness', 1)], 'disapp': [('Disappointment', 1)],
    'fear': [('Fear', 1)], 'distress': [('Distress', 1)], 'helpless': [('Helplessness', 1)], 'pain': [('Pain', 1)], 'tired': [('Fatigue_Exhaustion', 1)],
    'numb': [('Emotional_Numbness', 1)], 'awe': [('Awe', 1)], 'surprise': [('Astonishment_Surprise', 1)], 'confus': [('Confusion', 1)], 'doubt': [('Doubt', 1)],
    'focus': [('Concentration', 1)], 'think': [('Contemplation', 1)], 'interest': [('Interest', 1)], 'relief': [('Relief', 1)], 'shame': [('Shame', 1)],
    'whis': [('v_S_WHIS', 1)], 'auth': [('v_S_AUTH', 1)], 'tens': [('v_TENS', 1)], 'vuln': [('v_VULN', 1)], 'breath': [('v_RESP', 1)],
    'play': [('v_S_PLAY', 1)], 'attack': [('v_ATCK', 1)], 'tempo': [('v_TEMP', 1)],
}
# head -> (centre, spread) over a few hundred Drama 3 takes
NORM = {
    'Arousal': (1.667, 0.874), 'v_AROU': (2.725, 1.22), 'Valence': (0.33, 0.881), 'v_VALN': (2.163, 1.105), 'Submissive_vs._Dominant': (0.365, 0.302),
    'v_STNC': (2.197, 1.045), 'Monotone_vs._Expressive': (1.77, 0.562), 'Soft_vs._Harsh': (0.658, 0.382), 'Warm_vs._Cold': (0.408, 0.455),
    'Confident_vs._Hesitant': (1.235, 0.473), 'Serious_vs._Humorous': (0.844, 0.508), 'Vulnerable_vs._Emotionally_Detached': (0.973, 0.441),
    'Anger': (0.773, 0.419), 'v_S_RANT': (1.446, 1.264), 'Impatience_and_Irritability': (0.964, 0.604), 'Contempt': (0.43, 0.279),
    'Malevolence_Malice': (0.644, 0.391), 'Disgust': (0.503, 0.248), 'Bitterness': (0.479, 0.272), 'Sourness': (0.507, 0.233), 'Pride': (0.596, 0.36),
    'Teasing': (0.566, 0.452), 'Amusement': (0.526, 0.425), 'Elation': (1.032, 0.712), 'Triumph': (0.691, 0.446),
    'Hope_Enthusiasm_Optimism': (1.445, 0.9), 'Contentment': (0.807, 0.582), 'Affection': (1.05, 0.445), 'Sadness': (1.228, 0.553),
    'Disappointment': (1.045, 0.456), 'Fear': (0.822, 0.383), 'Distress': (1.227, 0.66), 'Helplessness': (1.066, 0.422), 'Pain': (0.61, 0.307),
    'Fatigue_Exhaustion': (0.492, 0.291), 'Emotional_Numbness': (0.588, 0.392), 'Awe': (0.787, 0.336), 'Astonishment_Surprise': (1.267, 0.726),
    'Confusion': (0.641, 0.36), 'Doubt': (0.54, 0.255), 'Concentration': (0.497, 0.364), 'Contemplation': (0.655, 0.607), 'Interest': (1.315, 0.419),
    'Relief': (1.325, 0.465), 'Shame': (0.645, 0.359), 'v_S_WHIS': (2.945, 1.752), 'v_S_AUTH': (0.92, 0.828), 'v_TENS': (1.942, 0.873),
    'v_VULN': (3.049, 0.868), 'v_RESP': (2.876, 0.864), 'v_S_PLAY': (2.465, 1.437), 'v_ATCK': (2.25, 1.426), 'v_TEMP': (2.005, 1.152),
}


def axes(a):
    return {k: sum(s * (a[h] - NORM[h][0]) / NORM[h][1] for h, s in hs) / len(hs) for k, hs in AXES.items()}


def fit(prof, a, base):
    """How far a take moved from the speaker's resting delivery toward the wanted profile, roughly -1.5..1.5."""
    if not prof: return 0.0
    x, b = axes(a), axes(base); tot = wsum = 0.0
    for k, w in prof.items():
        g = abs(w); d = (x[k] - 0.6 * b[k]) * (1 if w > 0 else -1)
        v = min(d, g * 1.3 + 0.4) if d > 0 else max(d, -2.0)   # credit a little past the goal; the wrong way costs in full
        tot += v * g; wsum += g
    return tot / wsum


PACE = 0.15   # acted lines run about this much (log) longer than estimated


def rate(j, r, e, ref):
    if r.get('silent'):
        r.update(score=-99.0, ok=False, why='silent', fit=-9.0, feel=-9.0, sim=0.0); return r
    a, b = r['attr'], ref['attr']; n, dur, raw, whis = j['words'], r['dur'], j.get('raw'), j.get('whis')
    tiny, short = dur < 1.2, dur < 2.2
    why = []
    # words
    tol = j.get('tol', 0.1 if n > 5 else 0.16 if n > 3 else 0.3 if n > 1 else 0.5) + (0.04 if raw else 0)
    if r['cer'] > tol or r['lost'] > j.get('lost', 11 if n > 5 else 8): why.append('words')
    s = -12 * max(0, r['cer'] - 0.02) - 0.1 * max(0, r['lost'] - 5)
    # voice
    r['sim'] = round(float(np.dot(e[:192], np.asarray(ref['spk'], np.float32))), 3)
    if 'own' in ref: r['sim'] = round(max(r['sim'], float(np.dot(e[:192], ref['own'])) - 0.15), 3)   # or close to this voice's other takes
    rough = raw or j.get('hot') or j.get('event')   # heated or breathy delivery bends likeness and polish scores
    floor = (0.12 if tiny else 0.25 if short else 0.3 if dur < 3 else 0.36) - (0.1 if rough else 0.04 if j.get('airy') else 0) - (0.2 if whis else 0)
    floor = j.get('simmin', floor)
    if r['sim'] < floor: why.append('voice')
    s += (0.8 if whis else 1.5 if raw else 2.5) * min(r['sim'], 0.7) - 6 * max(0, floor + 0.08 - r['sim'])
    # quality
    mf = j.get('mosmin', min(ref.get('mos', 4.4) - 1.2, 1.0 if whis else 1.8 if tiny else 2.2 if rough else 2.5 if short or j.get('airy') else 2.9))
    if r['mos'] < mf: why.append('quality')
    s += (0.2 if whis else 0.4 if raw else 0.7) * min(r['mos'], 4.4) - 2 * max(0, mf + 0.3 - r['mos'])
    s += 0.3 * max(-1, min(a['genuine'], 3)) + 1.0 * (a['Authenticity'] - 3)
    s -= 0.15 * max(0, a['v_S_CART'] - max(5.5, b['v_S_CART'] + 1.5)) + 0.6 * max(0, a['Background_Noise'] - 1.0)
    # feeling
    r['fit'] = round(fit(j.get('prof'), a, ref.get('base', b)), 3)
    r['feel'] = r['fit']
    if j.get('tvec'):   # contrast between this direction and the average one, in VoiceCLAP space
        d = e[192:] - np.asarray(ref['cmean'], np.float32)
        r['match'] = round(max(-3, min(3, float(d @ np.asarray(j['tvec'], np.float32)) / 0.055)), 2)
        r['feel'] = round(0.7 * r['fit'] + 0.25 * r['match'], 3)
    s += (0.6 if tiny or whis else 1.5) * r['feel']
    # pitch, strain and voicing
    r.pop('dst', None); r['over'] = -9.0
    if r['f0'] and ref.get('f0') and not whis:
        st = 12 * math.log2(r['f0'] / ref['f0']); r['dst'] = round(st, 1)
        if not tiny:
            up = climb(r['f0'], ref['f0']); room = allowance(j)
            r['over'] = round(up - room, 1)
            s -= 0.08 * max(0, abs(up - 1.4 * j.get('st', 0)) - 3)
            s -= 0.2 * max(0, up - room) + 0.25 * max(0, up - room - 3) + 0.1 * max(0, -st - 7)
            clean = r['sim'] > 0.55 and r['mos'] > 3.6
            if up - room > (8 if clean else 5.5) or st < -12: why.append('pitch')
    if whis: s += 5 * max(0, ref.get('voiced', 0.75) - r['voiced'])
    if j.get('live') and not tiny: s += 0.08 * min(r['sd'], 5)
    # timing
    q = math.log(max(0.1, dur - r['idle']) / j['exp']) - PACE; r['q'] = round(q, 2)
    s -= 3 * max(0, abs(q) - (0.3 if n > 4 else 0.5))
    if n > 4: s -= 6 * max(0, -q - 0.45)   # gabbling
    loose = 0.4 if j.get('wild') else 0
    if (q > (0.85 if n > 4 else 1.2) + loose or q < -0.75 - loose) and not (n <= 2 and dur < 3): why.append('length')
    if not j.get('event') and not j.get('wild') and 'w0' in r:
        lead, end = (1.8, 2.4) if j.get('airy') else (1.1, 1.7)   # a sigh or laugh may belong to the performance
        s -= 1.5 * max(0, r['w0'] - lead) + 1.5 * max(0, dur - r['w1'] - end)
        if r['w0'] > lead + 1.6 or dur - r['w1'] > end + 2.2: why.append('stray')
    lim = j.get('gap', 1.3)
    s -= 1.0 * max(0, r['gap'] - lim)
    if r['gap'] > lim + 2.5: why.append('pause')
    if r.get('cut'): why.append('cutoff'); s -= 5
    if j.get('first') and r.get('said') == j['first']: s += 0.25   # the written direction, when all else is close
    r.update(score=round(float(s), 3), ok=not why, why=','.join(why))
    return r


def climb(f0, rest):
    """Semitones above the voice's resting pitch. Deep voices have further to go before they strain."""
    st = 12 * math.log2(f0 / rest)
    return st - min(st, max(0.0, 12 * math.log2(140 / rest)) * 0.6) if st > 0 else st


def allowance(j):
    """How far a take may climb before it starts to sound overplayed."""
    if j.get('wild'): return 16
    if j.get('voice') == 'narrator': return 7
    return min(11, 6.5 + max(0, j.get('st', 0)) + (1.5 if j.get('hot') else 0))


def overdone(j, t):
    """A take played too hard."""
    return t.get('over', -9) > (4 if t.get('sim', 0) > 0.55 and t.get('mos', 0) > 3.6 else 2)


def lean(j, t):
    """+1 for an overplayed take, -1 for a flat one."""
    if t.get('silent') or t.get('dur', 0) < 1.2: return None
    if overdone(j, t) or (not t['ok'] and t.get('over', -9) > 0 and any(w in t['why'] for w in ('voice', 'quality', 'pitch'))): return 1
    return -1 if t['ok'] and t['feel'] < j.get('floor', 0.1) and t.get('over', 0) < -3 else 0


def temper(seen, start=1.0):
    """The rung of the ladder to start from for a voice, learned from (rung, lean) pairs of its earlier heated takes."""
    at = start
    for rung, how in seen:
        if not how: at += (start - at) * 0.08 + (rung - 0.5 - at) * 0.05
        elif how > 0: at += max(0.1 if rung >= at - 1 else 0, (rung + 1 - at) * 0.3)
        else: at -= max(0.1 if rung <= at + 1 else 0, (at - rung + 1) * 0.3)
        at = max(0.3, min(2.6, at))
    return at


def best(takes):
    return max(range(len(takes)), key=lambda i: (takes[i]['ok'], takes[i]['score'])) if takes else None


def enough(j, takes):
    """Stop once the minimum is recorded and a good take carries the feeling."""
    good = [t for t in takes if t['ok']]
    if len(takes) < j.get('min', 1) or not good: return False
    if len(good) > j.get('min', 1) or len(takes) >= 3: return True
    return max(t['feel'] for t in good) >= j.get('floor', -9)
