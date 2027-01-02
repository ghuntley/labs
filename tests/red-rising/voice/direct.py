"""Directs every line of the script and queues it for recording with Fish Audio Drama 3.

  node tests/red-rising/compile.mjs --lines lines.json
  python direct.py lines.json QUEUE PHASE [first-last chapter] [ids file for steadier retakes]

Each line gets an acting direction built from its emotion, the speaker's manner, whether it is
narration, a battle cry or a question, and any note written on the line itself. The judge then
prefers the take whose arousal, valence and emotion land nearest the aim.
"""
import json, os, re, sys, zlib

# emotion: (direction, alternative, milder, arousal shift, valence shift, wanted, avoided, flags, pace, gain dB)
M = {
    'calm': ('calm, natural and assured', 'easy, conversational confidence', 'calm and natural', 0, 0, [], ['angry'], '', 1.0, 0),
    'warm': ('warm and friendly, smiling', 'fond, good-humored warmth', 'warm and friendly', .03, .08, ['happy'], ['angry'], '', 1.0, 0),
    'joy': ('warmly delighted', 'excited and eager', 'cheerful and pleased', .16, .12, ['happy'], ['sad'], 'wide', .95, 1),
    'laugh': ('half laughing, playful', 'laughing, amused and playful', 'amused and light', .12, .12, ['happy'], ['sad'], 'wide', 1.0, .5),
    'wry': ('wry, dry amusement', 'deadpan, teasing irony', 'dry and amused', 0, .05, [], ['sad'], '', 1.0, 0),
    'proud': ('proud and confident', 'bold, swaggering pride', 'confident', .08, .06, [], ['sad', 'fearful'], '', 1.0, .5),
    'angry': ('fierce and resentful', 'angry and heated', 'irritated and sharp', .2, -.1, ['angry'], ['happy', 'sad'], 'hot', .95, 1.5),
    'cold': ('cold and controlled, quiet menace', 'icy, clipped and hard', 'cool and firm', -.02, -.08, [], ['happy'], '', 1.05, 0),
    'scorn': ('scornful and contemptuous', 'sneering, mocking disdain', 'dismissive', .08, -.08, ['disgusted', 'angry'], ['sad'], '', 1.0, .5),
    'sad': ('sad and quiet', 'sorrowful, heavy-hearted', 'subdued', -.1, -.1, ['sad'], ['happy'], '', 1.1, -1),
    'grief': ('heartbroken, voice thick with grief', 'grieving, sorrowful', 'deeply sad', -.06, -.12, ['sad'], ['happy'], 'wide', 1.15, -.5),
    'fear': ('anxious and flustered, fearful', 'frightened and breathless', 'nervous and uneasy', .15, -.1, ['fearful', 'surprised'], ['happy'], 'wide', .95, .5),
    'dread': ('low, uneasy dread', 'ominous and foreboding', 'uneasy and serious', -.03, -.08, ['fearful', 'sad'], ['happy'], '', 1.08, 0),
    'awe': ('awestruck, full of wonder', 'breathless amazement', 'impressed and wondering', .05, .06, ['surprised', 'happy'], ['angry'], '', 1.08, 0),
    'tense': ('tense and on edge', 'urgent tension', 'wary', .1, -.06, [], ['happy'], '', 1.0, 0),
    'urgent': ('urgent and pressing', 'hurried and pressing', 'brisk and insistent', .18, -.05, [], ['sad'], 'hot', .9, 1.5),
    'weary': ('weary and tired', 'exhausted, drained', 'tired', -.1, -.05, [], ['happy'], '', 1.08, -.5),
    'grave': ('grave and solemn', 'weighty, serious and deliberate', 'serious', -.04, -.07, [], ['happy'], '', 1.08, 0),
    'sly': ('sly and knowing', 'cunning, conspiratorial', 'knowing', .02, .03, [], ['sad'], '', 1.03, 0),
    'tender': ('gentle and tender', 'soft, heartfelt kindness', 'gentle', -.08, .05, [], ['angry'], '', 1.1, -1),
    'curious': ('curious and intrigued', 'inquisitive, lively interest', 'curious', .05, .02, [], ['angry'], '', 1.0, 0),
    'fierce': ('fierce and defiant', 'defiant and indignant', 'forceful and determined', .2, -.05, ['angry'], ['sad'], 'hot', .95, 1.5),
    'resolve': ('resolute and determined', 'steely, unshakable conviction', 'firm', .07, 0, [], ['fearful'], '', 1.03, .5),
    'hushed': ('hushed, near a whisper', 'quiet, secretive whisper', 'quiet and soft', -.12, 0, [], [], 'soft', 1.05, -2.5),
    'pain': ('strained, through gritted teeth in pain', 'strained and hurt', 'strained', .1, -.1, ['sad', 'fearful'], ['happy'], 'wide', 1.1, 0),
    'shock': ('startled and astonished', 'shocked and stunned', 'surprised', .15, -.03, ['surprised'], [], 'wide', 1.0, 1),
    'command': ('commanding and authoritative', 'commanding', 'firm and authoritative', .15, -.02, [], ['sad', 'fearful'], 'wide', 1.0, 1.5),
    'triumph': ('triumphant', 'proud and exultant', 'proud and glad', .22, .1, ['happy'], ['sad'], 'hot', 1.0, 2),
    'think': ('thoughtful and reflective', 'musing, working it out', 'thoughtful', -.05, 0, [], ['angry'], '', 1.05, -.5),
    'sing': ('singing a slow, haunting folk melody', 'softly singing an old folk song', 'chanting softly', 0, 0, [], ['angry'], 'sing', 1.7, 0),
    'smug': ('smug and self-satisfied', 'condescending, savoring superiority', 'pleased with yourself', .05, .04, [], ['sad', 'fearful'], '', 1.03, 0),
    'plead': ('earnest and pleading', 'pleading and desperate', 'earnest and imploring', .12, -.1, ['sad', 'fearful'], ['happy'], 'wide', 1.0, .5),
}
MANNER = {
    'darrow': '', 'eo': 'spirited', 'narol': 'gruff', 'cassius': 'aristocratic charm', 'sevro': 'blunt and scrappy', 'mustang': 'quick-witted',
    'roque': 'gentle and poetic', 'fitchner': 'cynical drawl', 'augustus': 'imperious', 'dancer': 'steady and fatherly', 'harmony': 'hard-edged',
    'mickey': 'theatrical', 'matteo': 'prim and precise', 'titus': 'brutish', 'antonia': 'silken and venomous', 'pax': 'hearty',
    'tactus': 'languid drawl', 'jackal': 'soft and eerily controlled', 'apollo': 'silky and vain', 'quinn': 'lively', 'julian': 'earnest',
    'vixus': 'sneering', 'lea': 'timid', 'milia': 'terse', 'nyla': 'quiet dignity', 'tamara': 'guarded', 'lilath': 'hollow and flat',
    'novas': 'steely', 'jupiter': 'deep and imposing', 'mercury': 'mischievous', 'ceres': 'languid', 'pollux': 'hoarse', 'kieran': 'worried',
    'loran': 'cocky', 'barlow': 'wheezy', 'mother': 'dry', 'dan': 'gruff', 'dago': 'laconic', 'podginus': 'pompous', 'lune': 'regal',
    'ralph': 'jumpy', 'evey': 'shy', 'bouncer': 'gruff', 'clerk': 'officious', 'priam': 'formal', 'thistle': 'cocky', 'clintus': 'crisp',
}
SAY = [(r'\bEo\b', 'Ayo'), (r'\bRoque\b', 'Rock'), (r'\bau\b', 'ow'), (r'\bcu\b', 'koo'), (r'\bAgea\b', 'Ah-jee-ah'),
       (r'\bCaius\b', 'Ky-us'), (r'\bChi\b', 'Kai'), (r'\bMu\b', 'Moo'), (r'\bLea\b', 'Leah'), (r'\bDio\b', 'Dio'), (r'Aureate', 'Aureate'),
       (r'haemanthus', 'hee-manthus'), (r'Valles Marineris', 'Vallis Marineris'), (r'([bB])loodydamn', r'\1loody damn'), (r'([gG])orydamn', r'\1ory damn'),
       (r'\bmedBots', 'med bots'), (r'\bionBlades', 'ion blades'), (r'goodman', 'good man'), (r'N-nobody', 'Nuh, nobody'), (r'Helldiver', 'Hell diver')]
NAMES = re.compile(r'Ayo|Rock|ow |koo|Lykos|Ah-jee|Ky-us|Kai|Moo|Dio|Aureate|hee-manthus|Marineris|Darrow|Cassius|Fitchner|Matteo|Bellona|Persephone|Polemides|Imperator|Primus|Kieran|Barlow|Leanna|Tamara|Quinn|Antonia|Minerva|Ceres|Pax|Nyla|Lilath|Mustang|sling|grav|ghost|jam field|bloodback|Oathbreaker|damn|Telemanus|Andromedus|Podginus|Timony|Bondilus|Tancrus|Adrius|Ladros|Kravat|Narol|Sevro|Vixus|Tactus|Milia|Evey|Dago|Arcos|Lorn|Novas|concenter|ruster|Ares|Deimos|Phobos|Laureltide|Webbery')


# The model plays strong directions hard: "angry and heated" or "shouting" lifts the pitch by more than
# an octave and the voice stops sounding like itself. So the first take uses steadier words that still
# carry the feeling, and full force is kept for the second take of key lines and battle cries.
# These are the readings used for the inner voice (first, second, milder) and for retakes.
INNER = {
    'angry': ('seething bitterness', 'bitter and resentful', 'resentful and tense'),
    'fierce': ('unshakable determination, defiant', 'fierce, determined narration', 'determined'),
    'urgent': ('pressing narration', 'urgent tension', 'tense'),
    'triumph': ('proud and exultant', 'proud, rising satisfaction', 'pleased and proud'),
    'joy': ('delighted and excited', 'warmly delighted', 'pleased'),
    'laugh': ('laughing, amused and playful', 'amused, with a grin', 'lightly amused'),
    'fear': ('tense and on edge, fearful', 'fearful narration', 'uneasy'),
    'shock': ('incredulous, stunned', 'narration with sudden surprise', 'taken aback'),
    'command': ('firm and assured', 'commanding', 'firm'),
    'plead': ('earnest and aching', 'earnest', 'earnest'),
    'pain': ('strained, through gritted teeth in pain', 'strained and hurt', 'tired'),
    'grief': ('heavy-hearted sorrow', 'mournful narration', 'sad'),
    'tense': ('suspenseful narration', 'urgent tension', 'tense'),
}
CALMER = {
    'angry': 'bitter and resentful', 'fierce': 'unshakable determination', 'urgent': 'pressing', 'triumph': 'proud and glad',
    'joy': 'glad and smiling', 'laugh': 'amused', 'fear': 'nervous and uneasy', 'shock': 'taken aback', 'command': 'firm and assured',
    'plead': 'earnest and sad', 'pain': 'weary and strained', 'grief': 'sad and heavy-hearted', 'proud': 'quietly proud',
}
# Understated readings for lines that came out shouted.
STEADY = {
    'angry': ('seething bitterness', 'bitter and resentful, tense'), 'fierce': ('unshakable determination', 'calm defiance'),
    'urgent': ('urgent tension', 'pressing'), 'triumph': ('proud and glad', 'proud and confident'), 'joy': ('warmly delighted', 'glad and smiling'),
    'laugh': ('amused, with a grin', 'wry and amused'), 'fear': ('nervous and uneasy', 'tense and on edge'), 'shock': ('incredulous', 'taken aback'),
    'command': ('firm and assured', 'resolute'), 'plead': ('earnest', 'earnest and aching'), 'pain': ('strained', 'weary and strained'),
    'grief': ('grieving, sorrowful', 'sad and heavy-hearted'),
}
LOUD = {'angry', 'fierce', 'urgent', 'triumph', 'joy', 'laugh', 'fear', 'shock', 'command', 'plead', 'pain', 'grief'}


def spoken(t):
    for a, b in SAY: t = re.sub(a, b, t)
    t = re.sub(r'([a-z])([A-Z])', lambda m: m[1] + ' ' + m[2].lower(), t)
    return t


def job(l, salt=0, least=None, ref=None):
    e, who = l['e'], l['w']
    d1, d2, mild, aro, val, emo, avoid, flag, pace, _ = M[e]
    t = spoken(l['x']); n = len(t.split()); key = l.get('key'); nar = l.get('n'); bark = 'at' in l
    manner = MANNER.get(who, '')
    if l.get('as') == 'lucian': manner = 'meek, feigning weakness'
    if l.get('as') == 'lure': manner = 'eerie, slightly off'
    if l.get('as') == 'voice': manner = (manner + ', calling from a distance').strip(', ')
    loud = e in LOUD
    mild = CALMER.get(e, mild); last = 'calm and natural'
    k = 1.0
    if nar:
        k = .7
        if e in INNER: d1, d2, mild = INNER[e]
        if 'narration' not in d1: d1 = f'{d1}, intimate first-person narration'
        if 'narration' not in d2: d2 = f'{d2}, inner thought, close'
        mild = f'{mild}, inner thought'
        if flag == 'soft': d1, d2 = 'quiet and soft, confiding inner voice', 'low and intimate, confiding'
    else:
        if bark and e in ('angry', 'fierce', 'urgent', 'fear', 'triumph'): d1, d2 = d2, d1
        if manner and flag != 'sing': d1 = f'{manner}, {d1}'
        if t.endswith('?') and e in ('calm', 'think', 'cold', 'warm'): d1 += ', questioning'
        if key and aro <= .05: d1, d2 = f'deeply felt, {d2}', d1
        if key and loud and who in ('jackal', 'augustus'): d2 = f'weighty, {M[e][0]}'
    if l.get('note'): d1 = l['note']
    lead2 = '[laughs] ' if e == 'laugh' and not nar and n > 3 and not t.startswith('Ha') else ''
    s = zlib.crc32(l['id'].encode()) % 100000 + salt * 7919
    say = lambda d, x=t: f'[{d}] {x}'
    takes = [{'text': say(d1), 'seed': s}, {'text': say(d2, lead2 + t), 'seed': s + 1, 'mild': say(mild)},
             {'text': say(d1), 'seed': s + 2, 'mild': say(mild)}, {'text': say(mild), 'seed': s + 3},
             {'text': say(d1), 'seed': s + 4, 'mild': say(last), 'temp': .8, 'top_p': .8}, {'text': say(last), 'seed': s + 5, 'temp': .8, 'top_p': .8}]
    # Measured arousal moves about twice as far as the table says, and each voice rests at its own level.
    r = ref or {}; ra, rv = r.get('aro', .48), r.get('val', .4)
    a = aro * k * (1.5 if aro > 0 else 1)
    if aro > 0: a = max(.06 if aro >= .05 else a, min(a, .82 - ra))
    elif aro < 0: a = min(-.05, max(a, .25 - ra))
    v = val * k
    if v > 0: v = max(0, min(v, .8 - rv))
    elif v < 0: v = min(0, max(v, .18 - rv))
    aim = {'aro': round(a, 3), 'val': round(v, 3)}
    if emo: aim['emo'] = emo
    if avoid: aim['avoid'] = avoid
    top = min(.95, max(.84 if nar else .88, ra + .24))
    j = {'id': l['id'], 'who': who, 'mood': e, 'voice': who, 'want': sorted({l['x'], t}), 'exp': round((.3 + len(t) * .07) * pace, 2), 'words': n,
         'aim': aim, 'takes': takes, 'least': least or (3 if flag == 'sing' else 2 if key else 1), 'top': round(top, 2), 'wide': 1, 'rounds': 2}
    if loud and not nar:
        j['hot'] = 1; j['top'] = round(min(1.0, max(.94, ra + .28)), 2); j['mosmin'] = 1.9 if e in ('angry', 'fierce', 'urgent', 'triumph', 'plead', 'pain') else 2.2
        j['simmin'] = .2 if n > 5 else .1
    elif loud or e == 'proud':
        j['mosmin'] = 2.5; j['simmin'] = .28 if n > 5 else .15
        if not nar: j['top'] = round(max(top, .9), 2)
    elif n <= 5: j['simmin'] = .15
    if flag == 'soft':
        j['soft'] = 1; aim['live'] = .1; j.pop('simmin', None)
    if flag == 'sing': j.update(need=.6, edge=12, lost=16, simmin=.1, mosmin=1.5, extra=1.5)
    elif NAMES.search(t): j['need'] = .5 if n <= 4 else .78; j['edge'] = 9
    if lead2: j['extra'] = 1.5
    elif e == 'laugh' and not nar: j['extra'] = 1.2
    if n <= 2 and e != 'sing': j['need'] = .4
    if (abs(aro) >= .1 or abs(val) >= .1) and n > 3 and flag != 'soft': j['floor'] = -.3
    return j


def retake(l, ref):
    """Two steadier readings of a line whose earlier takes were shouted or unclear."""
    j = job(l, salt=3, least=2, ref=ref); e = l['e']
    a, b = STEADY.get(e, (M[e][2], M[e][0]))
    if l.get('n'): a, b = f'{a}, inner thought', f'{b}, inner thought'
    t = spoken(l['x']); soft = t if 'at' in l else re.sub(r'!+', '.', t).replace('?.', '?')
    s = j['takes'][0]['seed']
    j['takes'] = [{'text': f'[{a}] {t}', 'seed': s}, {'text': f'[{b}] {soft}', 'seed': s + 1, 'temp': .8, 'top_p': .8}]
    j['aim']['aro'] = round(j['aim']['aro'] * .6, 3); j['rounds'] = 0; j.pop('floor', None)
    if e != 'sing': j.pop('extra', None)
    return j


def batches(jobs, size=480):
    """Voices stay together so each reference is prepared once per round."""
    out, cur, load = [], [], 0
    for j in sorted(jobs, key=lambda j: j['voice']):
        c = j['exp'] * j['least']
        if cur and load + c > size: out.append(cur); cur, load = [], 0
        cur.append(j); load += c
    if cur:
        if out and load < size * .4: out[-1] += cur
        else: out.append(cur)
    return out


if __name__ == '__main__':
    lines, q, phase = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    a, b = map(int, (sys.argv[4] if len(sys.argv) > 4 else '1-99').split('-'))
    only = set(open(sys.argv[5]).read().split()) if len(sys.argv) > 5 else None
    refs = json.load(open(f'{q}/refs/refs.json'))
    seen, jobs = set(), []
    for l in lines:
        if l['id'] in seen or not a <= l['ch'] <= b or (only is not None and l['id'] not in only): continue
        assert l['w'] in refs, l['w']
        seen.add(l['id']); jobs.append(retake(l, refs[l['w']]) if only else job(l, ref=refs[l['w']]))
    i = 0
    for c in batches(jobs):
        while os.path.exists(f'{q}/batch/{phase}_{i:03d}.json'): i += 1
        json.dump({'keep': 2, 'lines': c}, open(f'{q}/batch/{phase}_{i:03d}.json', 'w'))
    print(len(jobs), 'lines', round(sum(j['exp'] * j['least'] for j in jobs) / 60, 1), 'min')
