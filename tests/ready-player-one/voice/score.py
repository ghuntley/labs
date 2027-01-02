# Rate a take against the performance its line asks for.
# Hard checks: right words, the character's own voice, clean audio, plausible length.
# Soft score: how well the delivery lands on the intended feeling, then genuineness and naturalness.
import math, re

# axis -> (listener head, typical spread)
AX = {
 'aro': ('Arousal', 0.6), 'val': ('Valence', 0.8), 'dom': ('Submissive_vs._Dominant', 0.4), 'expr': ('Monotone_vs._Expressive', 0.6),
 'harsh': ('Soft_vs._Harsh', 0.45), 'cold': ('Warm_vs._Cold', 0.55), 'hes': ('Confident_vs._Hesitant', 0.55), 'hum': ('Serious_vs._Humorous', 0.7),
 'detach': ('Vulnerable_vs._Emotionally_Detached', 0.5),
 'anger': ('Anger', 0.6), 'irrit': ('Impatience_and_Irritability', 0.7), 'contempt': ('Contempt', 0.45), 'malice': ('Malevolence_Malice', 0.45),
 'disgust': ('Disgust', 0.4), 'bitter': ('Bitterness', 0.4), 'sour': ('Sourness', 0.4), 'pride': ('Pride', 0.45), 'tease': ('Teasing', 0.55),
 'amuse': ('Amusement', 0.8), 'elation': ('Elation', 0.7), 'triumph': ('Triumph', 0.45), 'hope': ('Hope_Enthusiasm_Optimism', 0.8),
 'content': ('Contentment', 0.5), 'affect': ('Affection', 0.6), 'longing': ('Longing', 0.4), 'sad': ('Sadness', 0.4), 'disapp': ('Disappointment', 0.5),
 'fear': ('Fear', 0.35), 'distress': ('Distress', 0.45), 'helpless': ('Helplessness', 0.35), 'tired': ('Fatigue_Exhaustion', 0.4),
 'numb': ('Emotional_Numbness', 0.4), 'awe': ('Awe', 0.35), 'surprise': ('Astonishment_Surprise', 0.6), 'confus': ('Confusion', 0.5), 'doubt': ('Doubt', 0.4),
 'focus': ('Concentration', 0.7), 'think': ('Contemplation', 0.6), 'interest': ('Interest', 0.6), 'relief': ('Relief', 0.5), 'embarr': ('Embarrassment', 0.5),
 'whis': ('v_S_WHIS', 1.0), 'auth': ('v_S_AUTH', 1.0), 'tens': ('v_TENS', 1.0), 'vuln': ('v_VULN', 1.0), 'warm': ('v_WARM', 1.0),
 'play': ('v_S_PLAY', 1.0), 'dram': ('v_S_DRAM', 1.0), 'attack': ('v_ATCK', 1.0), 'conv': ('v_S_CONV', 1.0), 'story': ('v_S_STRY', 1.0),
 'v_aro': ('v_AROU', 1.0), 'v_val': ('v_VALN', 1.0), 'stance': ('v_STNC', 1.0),
}
KEEP = sorted({h for h, _ in AX.values()} | {'genuine', 'Authenticity', 'score_content_enjoyment', 'v_S_CART', 'Background_Noise', 'v_ESTH', 'v_GEND', 'v_AGEV'})

def parse(s): return {k: float(v) for k, v in re.findall(r'([a-z_]+)(-?[\d.]+)', s)}

def axes(a):
    o = {k: a[h] / sd for k, (h, sd) in AX.items()}
    o['aro'] = 0.5 * (o['aro'] + o['v_aro']); o['val'] = 0.5 * (o['val'] + o['v_val']); o['dom'] = 0.6 * o['dom'] + 0.4 * o['stance']
    return o

def feeling(want, a, base):
    """How far a take moved from the speaker's resting delivery toward the wanted one, about -1.5..1.5."""
    if not want: return 0.0
    x, b = axes(a), axes(base); tot = ws = 0.0
    for k, w in want.items():
        d = (x[k] - b[k]) * (1 if w > 0 else -1); g = abs(w)
        tot += (min(d, g * 1.3 + 0.3) if d > 0 else max(d, -2.0)) * g; ws += g
    return tot / ws

def rate(o, j, r):
    """Fills in score, ok, why and fit."""
    if o.get('silent'):
        o.update(score=-99.0, ok=False, why='silent', fit=-9.0); return o
    a, b = o['attr'], r['base']; kind = j.get('kind', ''); w = j['words']; sp = o['speech']
    raw = kind in ('hot', 'raw'); tiny = sp < 1.3; why = []
    # words
    need = j.get('need', 0.6 if w <= 2 else 0.76 if w <= 4 else 0.86) - (0.04 if raw else 0)
    if o['acc'] < need or o['lost'] > j.get('lost', 11 if w > 5 else 8): why.append('words')
    s = -12 * max(0, 0.98 - o['acc'])
    # identity: expressive delivery lowers similarity, so it only counts up to a ceiling
    floor = j.get('simmin', (0.15 if tiny else 0.3 if sp < 2.5 else 0.4) - (0.1 if raw else 0) - r.get('slack', 0))
    if o['sim'] < floor: why.append('voice')
    s += (1.5 if raw else 2.5) * min(o['sim'], 0.7) - 6 * max(0, floor + 0.08 - o['sim'])
    # naturalness
    mf = j.get('mosmin', min(r.get('qmin', 9), 1.8 if tiny else 2.3 if raw else 2.9 if sp < 2.5 else 3.3))
    if o['mos'] < mf: why.append('quality')
    s += (0.4 if raw else 0.8) * min(o['mos'], 4.4) - 2 * max(0, mf + 0.3 - o['mos'])
    if kind != 'level': s += 0.35 * min(a['genuine'], 3.5) + 1.0 * (a['Authenticity'] - 3)
    s += 1.5 * (a['score_content_enjoyment'] - 4.8) + 0.3 * (a['v_ESTH'] - 3)
    s -= 0.4 * max(0, a['v_S_CART'] - max(3.0, b['v_S_CART'] + 0.5)) + 0.6 * max(0, a['Background_Noise'] - 1.0)
    # feeling
    o['fit'] = round(feeling(j.get('feel'), a, b), 3)
    s += (0.6 if kind in ('mild', 'level') else 1.4) * o['fit']
    if 'match' in o: s += 0.2 * max(-2.5, min(2.5, o['match']))
    # pitch
    if o['f0'] and r.get('f0') and j.get('d') != 'hushed':
        st = 12 * math.log2(o['f0'] / r['f0']); o['st'] = round(st, 1); off = abs(st - j.get('st', 0))
        s -= 0.12 * max(0, off - 2.5)
        if off > (12 if raw else 10) and not tiny: why.append('pitch')
    if kind not in ('level',) and not tiny: s += 0.08 * min(o['sd'], 5)
    # timing
    q = math.log(max(0.1, sp - o['idle']) / j['exp']); o['q'] = round(q, 2)
    s -= 3 * max(0, abs(q) - (0.25 if w > 4 else 0.45))
    if abs(q) > (0.75 if w > 4 else 1.1) and not (w <= 3 and sp < 3): why.append('length')
    lim = j.get('gap', 1.3)
    s -= 1.5 * max(0, o['gap'] - lim)
    if o['gap'] > lim + 1.5: why.append('pause')
    extra = 1.2 if j.get('event') else 0
    if o.get('tail', 0) > 2.5 + extra or o.get('lead', 0) > 2.0 + extra: why.append('noise')
    s -= 0.8 * max(0, o.get('tail', 0) - 1.2 - extra)
    if o.get('capped'): why.append('cutoff'); s -= 5
    o['score'] = round(float(s), 3); o['ok'] = not why; o['why'] = ','.join(why)
    return o

def best(takes):
    return max(takes, key=lambda t: (t['ok'], t['score'])) if takes else None

def enough(j, takes):
    """Stop once the minimum is recorded and some good take carries the feeling."""
    good = [t for t in takes if t['ok']]
    if len(takes) < j.get('min', 1) or not good: return False
    if len(takes) >= j.get('max', 99): return True
    return max(t['fit'] for t in good) >= j.get('floor', -9)
