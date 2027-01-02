"""Rate a take against the performance its line asks for.

Hard checks: the words are right, the voice is the character's, the audio is clean and the length is plausible.
Soft score: how well the delivery lands on the intended feeling, plus naturalness and genuineness.
"""
import math
import numpy as np

# short name -> (head, typical spread). A negative spread flips the sign: despite their names, the harsh and cold
# heads rise with softness and warmth (r = +0.8 with valence).
H = {
 'aro': ('Arousal', 0.6), 'val': ('Valence', 0.8), 'dom': ('Submissive_vs._Dominant', 0.4), 'expr': ('Monotone_vs._Expressive', 0.6),
 'harsh': ('Soft_vs._Harsh', -0.45), 'cold': ('Warm_vs._Cold', -0.55), 'hes': ('Confident_vs._Hesitant', 0.55), 'hum': ('Serious_vs._Humorous', 0.7),
 'detach': ('Vulnerable_vs._Emotionally_Detached', 0.5), 'low': ('High-Pitched_vs._Low-Pitched', 0.3),
 'anger': ('Anger', 0.6), 'irrit': ('Impatience_and_Irritability', 0.7), 'contempt': ('Contempt', 0.45), 'malice': ('Malevolence_Malice', 0.45),
 'disgust': ('Disgust', 0.4), 'bitter': ('Bitterness', 0.4), 'sour': ('Sourness', 0.4), 'pride': ('Pride', 0.45), 'tease': ('Teasing', 0.55),
 'amuse': ('Amusement', 0.8), 'elation': ('Elation', 0.7), 'triumph': ('Triumph', 0.45), 'hope': ('Hope_Enthusiasm_Optimism', 0.8),
 'content': ('Contentment', 0.5), 'affect': ('Affection', 0.6), 'longing': ('Longing', 0.4), 'sad': ('Sadness', 0.4), 'disapp': ('Disappointment', 0.5),
 'fear': ('Fear', 0.35), 'distress': ('Distress', 0.45), 'helpless': ('Helplessness', 0.35), 'pain': ('Pain', 0.3), 'tired': ('Fatigue_Exhaustion', 0.4),
 'numb': ('Emotional_Numbness', 0.4), 'awe': ('Awe', 0.35), 'surprise': ('Astonishment_Surprise', 0.6), 'confus': ('Confusion', 0.5), 'doubt': ('Doubt', 0.4),
 'focus': ('Concentration', 0.7), 'think': ('Contemplation', 0.6), 'interest': ('Interest', 0.6), 'relief': ('Relief', 0.5), 'shame': ('Shame', 0.35),
 'embarr': ('Embarrassment', 0.5), 'pleasure': ('Pleasure_Ecstasy', 0.5), 'thanks': ('Thankfulness_Gratitude', 0.6),
 'whis': ('v_S_WHIS', 1.0), 'auth': ('v_S_AUTH', 1.0), 'tens': ('v_TENS', 1.0), 'vuln': ('v_VULN', 1.0), 'warm': ('v_WARM', 1.0), 'breath': ('v_RESP', 1.0),
 'rant': ('v_S_RANT', 1.0), 'play': ('v_S_PLAY', 1.0), 'dram': ('v_S_DRAM', 1.0), 'volt': ('v_VOLT', 1.0), 'attack': ('v_ATCK', 1.0), 'dflu': ('v_DFLU', 1.0),
 'v_aro': ('v_AROU', 1.0), 'v_val': ('v_VALN', 1.0), 'stance': ('v_STNC', 1.0), 'conv': ('v_S_CONV', 1.0), 'emph': ('v_EMPH', 1.0), 'arc': ('v_DARC', 1.0),
}

# emo: (profile in spreads at int 0.7, pace, loudness dB, pitch shift in semitones)
P = {
 'neutral':    ('', 1.0, 0, 0),
 'calm':       ('aro-.6 tens-.5 content.5 think.4', 0.95, -1, -0.5),
 'warm':       ('val.8 cold-.8 affect.8 content.5 warm.6', 0.97, -0.5, 0.5),
 'tender':     ('aro-.6 harsh-.8 affect1 detach-.7 cold-.6 whis.5', 0.9, -2.5, -0.5),
 'amused':     ('amuse1.2 hum1 val.7 aro.3', 1.0, 0, 1.5),
 'joking':     ('hum1.3 amuse1 tease.8 play.7 aro.5', 1.04, 0.5, 2),
 'smug':       ('pride1 contempt.7 tease.6 dom.7', 0.95, 0, 0),
 'cold':       ('cold1 detach.8 expr-.7 val-.6 harsh.3', 0.96, -0.5, -1),
 'menacing':   ('malice1.2 dom.8 cold.8 val-.8 harsh.5 contempt.5', 0.9, -0.5, -0.5),
 'angry':      ('anger1.3 irrit.8 aro1 val-.8 harsh.8 dom.5', 1.04, 2, 3.5),
 'furious':    ('anger1.8 aro1.6 val-1 harsh1.2 rant1 dom.6', 1.05, 3.5, 6),
 'afraid':     ('fear1.2 distress.8 tens.8 val-.8 dom-.7 hes.5', 1.02, 0, 2.5),
 'panicked':   ('fear1.4 distress1.2 aro1.4 tens1 helpless.8 val-.8', 1.12, 2.5, 5.5),
 'anxious':    ('tens.8 fear.6 hes.7 doubt.6 val-.5', 1.02, -0.5, 1.5),
 'sad':        ('sad1.3 val-1 aro-.7 disapp.6 detach-.6', 0.9, -1.5, -1.5),
 'grieving':   ('sad1.6 distress1 val-1.2 vuln1 detach-.9 pain.6', 0.87, -1, 0),
 'desperate':  ('distress1.3 helpless1 aro1.1 val-.9 tens.8', 1.07, 2, 4),
 'awed':       ('awe1.2 surprise.8 val.4', 0.92, -1, 1),
 'surprised':  ('surprise1.4 aro.9', 1.03, 1, 3.5),
 'confused':   ('confus1.2 doubt.8 hes.7', 0.97, 0, 1.5),
 'determined': ('hes-.8 dom.7 focus.6 hum-.6 aro.4', 1.0, 0.5, 0.5),
 'commanding': ('dom1 auth1 hes-.7 aro.6 attack.5', 1.03, 1.5, 1.5),
 'urgent':     ('aro1.1 tens.9 attack.5 hum-.5', 1.1, 1.5, 3),
 'weary':      ('tired1.3 aro-.9 disapp.6 val-.6', 0.92, -1.5, -1.5),
 'pained':     ('pain1.4 distress1 val-.9 tens.7 breath.6', 0.93, 0.5, 2.5),
 'disgusted':  ('disgust1.3 contempt.9 val-.9 harsh.5', 0.95, 0, 0),
 'sarcastic':  ('bitter.9 contempt.7 sour.6 tease.5 val-.4', 1.0, 0, 0.5),
 'reverent':   ('awe.8 hope.6 hum-.7 think.5 dram.5', 0.9, -0.5, -0.5),
 'whisper':    ('whis2 aro-.6 harsh-.5', 0.97, -5, 0),
 'shouting':   ('aro1.7 attack1 dom.7 harsh.7', 1.05, 3.5, 6),
 'triumphant': ('triumph1.3 elation1.1 aro1.1 val1 dom.5', 1.03, 2, 4),
 'pleading':   ('helpless1.2 distress.9 dom-.9 vuln.9 detach-.6', 1.0, 0, 3),
}
HOT = {'angry', 'furious', 'panicked', 'shouting', 'urgent', 'desperate', 'triumphant'}
RAW = HOT | {'pained', 'grieving', 'whisper', 'afraid', 'pleading'}   # delivery that bends identity and naturalness scores


def parse(s):
    import re
    return {k: float(v) for k, v in re.findall(r'([a-z_]+)(-?[\d.]+)', s)}


def axes(a):
    """Attributes in spread units, with the two arousal and valence estimates averaged."""
    o = {k: a[h] / sd for k, (h, sd) in H.items()}
    o['aro'] = 0.5 * (o['aro'] + o['v_aro']); o['val'] = 0.5 * (o['val'] + o['v_val']); o['dom'] = 0.6 * o['dom'] + 0.4 * o['stance']
    return o


def feeling(prof, a, base):
    """How far a take moved from the speaker's resting delivery toward the wanted profile, about -1.5..1.5."""
    if not prof: return 0.0
    x, b = axes(a), axes(base)
    tot = wsum = 0.0
    for k, w in prof.items():
        d = (x[k] - b[k]) * (1 if w > 0 else -1)
        goal = abs(w)
        # credit up to a little past the goal; moving the wrong way costs in full
        v = min(d, goal * 1.3 + 0.3) if d > 0 else max(d, -2.0)
        tot += v * goal; wsum += goal
    return tot / wsum


def rate(job, r, e, ref):
    if r.get('silent'):
        r.update(score=-99.0, ok=False, why='silent', fit=-9.0); return r
    a, b = r['attr'], ref['attr']
    emo = job['emo']; nw = job['nw']; dur = r['dur']
    raw = emo in RAW or job.get('raw'); whis = job.get('whis')
    tiny = dur < 1.2
    why = []
    # words
    tol = job.get('tol', 0.1 if nw > 5 else 0.16 if nw > 3 else 0.3 if nw > 1 else 0.5)
    if raw: tol += 0.05
    if r['cer'] > tol or r['lost'] > (12 if nw > 5 else 8): why.append('words')
    s = -12 * max(0, r['cer'] - 0.02)
    # identity
    r['sim'] = round(float(np.dot(e[:192], np.asarray(ref['spk'], np.float32))), 3)
    floor = 0.18 if tiny else 0.3 if dur < 2 else 0.38
    if raw: floor -= 0.1 if nw > 3 else 0.2
    if whis: floor -= 0.12
    floor = job.get('simmin', floor)
    if r['sim'] < floor: why.append('voice')
    s += (1.5 if raw else 2.5) * min(r['sim'], 0.7) - 6 * max(0, floor + 0.08 - r['sim'])
    # naturalness
    mf = job.get('mosmin', 1.8 if tiny else 2.2 if raw else 2.8 if dur < 2 else 3.2)
    if r['mos'] < mf: why.append('quality')
    s += (0.4 if raw else 0.8) * min(r['mos'], 4.4) - 2 * max(0, mf + 0.3 - r['mos'])
    s += 0.35 * min(a['genuine'], 3.5) + 1.0 * (a['Authenticity'] - 3) + 1.5 * (a['score_content_enjoyment'] - 4.8)
    s -= 0.4 * max(0, a['v_S_CART'] - max(3.0, b['v_S_CART'] + 0.5)) + 0.6 * max(0, a['Background_Noise'] - 1.0)
    # feeling
    r['fit'] = round(feeling(job['prof'], a, ref.get('base', b)), 3)
    s += 1.3 * r['fit']
    if 'tvec' in job:   # contrast between this direction and the average one, in VoiceCLAP space
        m = float(e[192:] @ np.asarray(job['tvec'], np.float32)) / 0.04
        r['match'] = round(m, 3); s += 0.25 * max(-2.5, min(2.5, m))
    # pitch
    if r['f0'] and ref['f0'] and not whis:
        st = 12 * math.log2(r['f0'] / ref['f0']); r['st'] = round(st, 2)
        off = abs(st - job['st'])
        s -= 0.1 * max(0, off - 2)
        # shouts may climb an octave; beyond that, or into a shriek, the take is overcooked
        shriek = r['f0'] > (360 if ref['f0'] < 165 else 520) and st > 9
        if (off > (12 if raw else 9) or shriek) and not tiny: why.append('pitch')
        if shriek: s -= 2
    if whis: s += 2.0 * max(0, ref['voiced'] - r['voiced'])
    if job.get('live') and not tiny: s += 0.08 * min(r['f0sd'], 5)
    # timing
    q = math.log(max(0.1, dur) / job['exp']); r['q'] = round(q, 3)
    slack = 0.25 if nw > 4 else 0.45
    s -= 3 * max(0, abs(q) - slack)
    if (q > (0.8 if nw > 4 else 1.1) or q < -0.7) and not (nw <= 2 and dur < 3): why.append('length')
    lim = job.get('gap', 1.3)
    if r['pause'] > lim: s -= 1.5 * (r['pause'] - lim)
    if r['pause'] > lim + 1.5: why.append('pause')
    if r.get('capped'): why.append('cutoff'); s -= 5
    r['score'] = round(float(s), 3); r['ok'] = not why; r['why'] = ','.join(why)
    return r


def best(takes):
    return max(range(len(takes)), key=lambda i: (takes[i]['ok'], takes[i]['score'])) if takes else None


def enough(job, takes):
    """Stop once the minimum is recorded and some good take carries the feeling."""
    good = [t for t in takes if t['ok']]
    if len(takes) < job.get('min', 1) or not good: return False
    if len(takes) >= job.get('max', 99): return True
    return max(t['fit'] for t in good) >= job.get('floor', -9)
