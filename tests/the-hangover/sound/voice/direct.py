"""Turns a line's direction (emotion, intensity, modifiers, note) into prompts for Fish Audio Drama 3
and into the expectations judge.py holds each take against."""
import re, zlib
from speak import speak, stutters

# emotion: (plain anchor, stronger anchor, comparative for a retake, expected shift in judge axes, pace, loudness dB, pitch semitones)
E = {
    'warm':     ('warm and friendly', 'warm, affectionate and smiling', 'warmer', 'val.8 cold-.8 affect.8 content.5', .97, -.5, .5),
    'joy':      ('joyful and delighted', 'overjoyed, beaming with happiness', 'happier and more joyful', 'elation1.3 val1.1 aro.9 hope.6', 1.03, 1, 3),
    'excite':   ('excited and eager', 'bursting with excitement', 'more excited', 'aro1.2 hope1 elation.9 val.7 expr.6', 1.08, 1.5, 3),
    'triumph':  ('triumphant and proud', 'exultant, triumphant and ringing', 'more triumphant', 'triumph1.3 pride.8 aro1 val.8 dom.6', 1.0, 2, 3),
    'joke':     ('joking, amused and playful', 'joking with a laugh in the voice, clearly amused', 'more amused and playful', 'hum1.2 amuse1.2 tease.8 play.5 val.5', 1.02, .5, 1.5),
    'wry':      ('wry and dryly amused', 'sardonic, dryly amused', 'more wry and amused', 'hum.9 amuse.7 tease.5', 1.0, 0, .5),
    'smug':     ('smug and self-satisfied', 'smug, gloating with relish', 'smugger', 'pride1 tease.6 dom.6 contempt.5 hum.4', .97, .5, .5),
    'sly':      ('sly and insinuating', 'sly, scheming and insinuating', 'slyer', 'malice.6 tease.6 hum.4 dom.4', .95, -1, 0),
    'hope':     ('hopeful and earnest', 'hopeful, heartfelt and uplifting', 'more hopeful', 'hope1.3 val.8 aro.3', 1.0, 0, 1),
    'relief':   ('relieved', 'deeply relieved, letting out a breath', 'more relieved', 'relief1.3 val.7 tens-.6 content.5', .95, -1, 0),
    'awe':      ('awed, full of wonder', 'overwhelmed with awe and wonder', 'more awed', 'awe1.3 surprise.7 expr.4 val.3', .93, 0, 1),
    'surprise': ('surprised', 'astonished, in disbelief', 'more surprised', 'surprise1.4 aro.9 expr.5', 1.03, 1.5, 3),
    'curious':  ('curious and intrigued', 'intensely curious and intrigued', 'more curious', 'interest1.1 expr.5 surprise.3', 1.0, 0, 1),
    'think':    ('thoughtful and reflective', 'deep in thought, musing', 'more thoughtful', 'think1.2 aro-.5 attack-.5', .95, -.5, -.5),
    'confuse':  ('confused and puzzled', 'bewildered and confused', 'more confused', 'confus1.3 doubt.8 hes.6', .97, 0, 1.5),
    'anger':    ('angry', 'furious, seething with rage', 'angrier', 'anger1.4 irrit.7 contempt.6 aro.9 val-.7 dom.6', 1.04, 2.5, 3.5),
    'annoy':    ('irritated and impatient', 'exasperated and irritated', 'more irritated', 'irrit1.3 anger.6 val-.6 harsh.5', 1.05, 1, 1.5),
    'disgust':  ('disgusted and contemptuous', 'revolted, full of disgust', 'more disgusted', 'disgust1.3 contempt.9 val-.9 harsh.5', .96, .5, 0),
    'bitter':   ('bitter and resentful', 'seething with bitterness', 'more bitter', 'bitter1.3 sour.7 contempt.6 val-.8', .97, 0, 0),
    'menace':   ('menacing and dangerous', 'cold, murderous menace', 'more menacing', 'malice1.3 dom.8 cold.8 val-.8 harsh.4', .92, 0, -1),
    'command':  ('commanding and authoritative', 'barking a sharp command', 'more commanding', 'dom1.1 auth1 hes-.7 aro.6 attack.5', 1.03, 2, 1.5),
    'resolve':  ('determined and firm', 'fiercely determined and unshakable', 'more determined', 'hes-.8 dom.7 auth.6 doubt-.6 hum-.5', 1.0, .5, .5),
    'cold':     ('cold and detached', 'ice cold and unfeeling', 'colder', 'cold1 detach.8 numb.7 expr-.6 val-.6 hum-.6', .96, 0, -1),
    'solemn':   ('solemn and grave', 'deeply solemn and grave', 'more solemn', 'hum-.9 auth.5 dom.4 val-.5 aro-.4', .93, 0, -1),
    'tense':    ('tense and on edge', 'intensely tense, suspenseful', 'more tense', 'tens1.1 fear.5 val-.6 hum-.6 aro.4', 1.02, 0, 1),
    'dread':    ('ominous, filled with dread', 'heavy with dread and foreboding', 'more ominous', 'fear.8 malice.6 val-.8 hum-.8 cold.5', .9, -1, -1),
    'nervous':  ('nervous and anxious', 'anxious and flustered', 'more nervous', 'tens.8 fear.7 hes.8 doubt.5 val-.5', 1.03, -.5, 1.5),
    'fear':     ('frightened', 'terrified, voice trembling with fear', 'more frightened', 'fear1.4 distress1 breath.7 helpless.6 val-.8', 1.04, .5, 3),
    'urgent':   ('urgent and pressing', 'frantically urgent', 'more urgent', 'aro1 tens.9 attack.8 tempo.6 hum-.5', 1.1, 1.5, 3),
    'plead':    ('pleading', 'pleading desperately', 'more desperate', 'helpless1 distress1 tens.7 aro.6 vuln.6 breath.5', 1.0, 0, 2.5),
    'pain':     ('in pain, strained', 'agonized, gasping in pain', 'more pained', 'pain1.4 distress1.1 val-1 tens.7 breath.6', .92, 0, 2),
    'sad':      ('sad and sorrowful', 'deeply sad, voice heavy with sorrow', 'sadder', 'sad1.2 val-.9 vuln.8 aro-.6 attack-.6 tired.5', .9, -1.5, -1),
    'grief':    ('grieving, heartbroken', 'heartbroken, voice breaking with grief', 'more heartbroken', 'sad1.4 distress.8 val-1 vuln1 affect.5', .87, -1.5, 0),
    'guilt':    ('guilty and ashamed', 'consumed by guilt and shame', 'more ashamed', 'shame1.3 sad.7 val-.9 vuln.6', .93, -1.5, -.5),
    'weary':    ('weary and tired', 'utterly exhausted and drained', 'wearier', 'tired1.4 aro-.6 disapp.6 vuln.5', .92, -1.5, -1),
    'tender':   ('tender and gentle', 'deeply tender and loving', 'more tender', 'affect1.1 harsh-.8 detach-.6 cold-.6 aro-.5', .92, -2, 0),
    'calm':     ('calm and steady', 'serene and peaceful', 'calmer', 'aro-.6 tens-.6 content.5', .97, 0, -.5),
    'flat':     ('flat, emotionless monotone', 'completely flat, toneless monotone', 'flatter and more monotone', 'expr-1.4 detach1 numb.8', .95, 0, 0),
    'plain':    ('natural, conversational', 'engaged and conversational', 'more engaged', 'expr.2', 1.02, 0, 0),
    'deadpan':  ('deadpan, dry and understated', 'utterly deadpan, bone dry', 'more deadpan', 'expr-.8 hum.5 detach.5', .98, 0, -.5),
    'sarcasm':  ('sarcastic', 'dripping with sarcasm', 'more sarcastic', 'tease.8 contempt.7 hum.6 irrit.4', 1.0, .5, 1),
    'sheepish': ('sheepish and embarrassed', 'deeply embarrassed, sheepish', 'more sheepish', 'shame.8 hes.6 vuln.5 hum.3', .98, -1, .5),
    'awkward':  ('awkward and hesitant', 'painfully awkward', 'more awkward', 'hes1 tens.5 vuln.4', .97, -1, .5),
    'earnest':  ('earnest and sincere', 'deeply earnest and heartfelt', 'more earnest', 'hope.7 affect.5 val.4', 1.0, 0, .5),
    'giddy':    ('giddy and giggly', 'giddy, deliriously giddy with laughter', 'giddier', 'elation1.2 amuse1 aro1 val.9 play.6', 1.06, 1, 3),
    'proud':    ('proud', 'beaming with pride', 'prouder', 'pride1.2 triumph.6 dom.5 val.5', 1.0, 1, 1),
    'panic':    ('panicking', 'in full panic, frantic and hysterical', 'more panicked', 'fear1.2 distress1 aro1.2 tens.8 tempo.6', 1.1, 2, 4),
    'suspect':  ('suspicious', 'deeply suspicious and wary', 'more suspicious', 'doubt1.1 tens.5 focus.5', .96, 0, 0),
    'sing':     ('singing melodically', 'singing out with full feeling, melodic', 'more melodic and sung', 'expr.8 play.6 affect.4', .75, 1, 3),
    'drunk':    ('tipsy and loose', 'drunk, slurring and giddy', 'drunker', 'amuse.8 play.6 tempo-.5 val.6', .92, 1, 1),
}
# modifier: (words for the prompt, expected shift, pace, loudness dB, pitch)
MODS = {
    'whisper': ('whispering', 'whis2 aro-.5 harsh-.5', .95, -4, 0),
    'soft':    ('softly', 'aro-.5 harsh-.5 whis.5', .97, -2.5, 0),
    'loud':    ('loudly', 'aro.8 attack.5', 1.0, 2, 2),
    'shout':   ('shouting', 'aro1.5 attack1 harsh.6', 1.03, 3, 4),
    'slow':    ('slowly', 'tempo-.8', .88, 0, 0),
    'fast':    ('quickly', 'tempo.8 aro.3', 1.12, 0, .5),
    'breath':  ('breathless', 'breath1.2', .97, -1, 0),
    'sigh':    ('', 'relief.5', 1.0, -1, 0),
    'laugh':   ('laughing', 'amuse1 hum.6', 1.0, .5, 1),
    'gasp':    ('', 'surprise.6', 1.0, .5, 0),
}
TAGS = {'sigh': '[sighs]', 'laugh': '[laughs]', 'gasp': '[gasps]'}
SCALE = {1: .65, 2: 1.0, 3: 1.35}
HOT = {'panic', 'giddy', 'anger', 'urgent', 'excite', 'triumph', 'joy', 'command', 'surprise'}
RAW = {'panic', 'giddy', 'sing', 'drunk', 'anger', 'urgent', 'fear', 'grief', 'pain', 'plead', 'triumph', 'excite', 'joy'}   # delivery that bends likeness and polish scores
BIG = {'panic', 'giddy', 'sing', 'anger', 'grief', 'fear', 'joy', 'triumph', 'excite', 'pain', 'plead', 'menace'}
CLEAR = {'panic', 'giddy', 'joke', 'anger', 'annoy', 'fear', 'joy', 'excite', 'triumph', 'surprise', 'urgent', 'sad', 'grief', 'weary', 'awe', 'confuse'}   # feelings the judge reads reliably
# words in a note that already carry the emotion
CUES = {
    'warm': 'warm fond genial gracious affection kind gentle friendly loving cordial courteous easygoing encourag', 'joy': 'joy delight glee happ glad grateful bliss',
    'excite': 'excit eager enthus exhilarat glee animat passion', 'triumph': 'triumph exult proud pride ecstatic vindicat',
    'joke': 'jok amus teas comic humor humour play laugh glee banter wit roguish breezy bravado', 'wry': 'wry dry iron sardonic amus rueful humor skeptic deadpan flippant',
    'smug': 'smug cocky boast gloat satisf condescend sardonic', 'sly': 'sly insinuat knowing schem oily coax calculat', 'hope': 'hope', 'relief': 'relie',
    'awe': 'awe wonder amaz rapt astonish reveren enchant marvel exult', 'surprise': 'surpris astonish startl shock stunn incredul disbelie', 'curious': 'curio intrigu wonder prob',
    'think': 'thought reflect mus reason ponder analy deduc speculat', 'confuse': 'confus puzzl baffl bewilder befuddl', 'anger': 'angr fur rage outrag indignan',
    'annoy': 'irrit annoy impatien exasperat grumbl cranky frustrat', 'disgust': 'disgust revul contempt distaste disdain', 'bitter': 'bitter resent',
    'menace': 'menac danger ruthless murderous', 'command': 'command order authorit bark demand', 'resolve': 'determin resol firm unshak unyield decisive stubborn stead',
    'cold': 'cold icy chill indifferen', 'solemn': 'solemn grave', 'tense': 'tens taut uneas suspense', 'dread': 'dread ominous forebod haunt',
    'nervous': 'nervous anxious worr uneasy', 'fear': 'fear fright terrif panic horr alarm', 'urgent': 'urgen frantic press', 'plead': 'plea beg appeal desperat',
    'pain': 'pain agon writh', 'sad': 'sad sorrow melanchol mourn wistful heartbroken loss', 'grief': 'grie heartbroken mourn devastat weep', 'guilt': 'guilt asham shame regret remorse loath',
    'plain': 'natural convers casual', 'deadpan': 'deadpan dry flat understat', 'sarcasm': 'sarcas mock', 'sheepish': 'sheep embarrass bashful', 'awkward': 'awkward hesita stilted',
    'earnest': 'earnest sincere heartfelt', 'giddy': 'giddy giggl', 'proud': 'proud pride', 'panic': 'panic frantic hysteri', 'suspect': 'suspic wary skept', 'sing': 'sing sung chant croon melod', 'drunk': 'drunk tipsy slur',
    'weary': 'wear tired exhaust drain', 'tender': 'tender gentle loving sooth', 'calm': 'calm serene steady compos', 'flat': 'flat toneless monotone',
}
MODCUES = {'whisper': 'whisper', 'soft': 'soft hush quiet gentle', 'loud': 'loud boom call', 'shout': 'shout yell scream bark cry', 'slow': 'slow unhurried', 'fast': 'quick fast rush rapid brisk hurried',
           'breath': 'breath winded', 'laugh': 'laugh chuckl'}


def parse(s): return {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', s)}
def has(note, cues): return any(re.search(r'\b' + c, note.lower()) for c in cues.split())


def style(p, level=0):
    """The bracketed direction. level 0: the writer's note anchored by its emotion; 1: plainer and stronger; 2: plainest."""
    emo, k, note = p['emo'], p['k'], p.get('note', '').strip().rstrip('.')
    anchor, strong = E[emo][0], E[emo][1]
    base = strong if k == 3 else anchor
    if level == 0 and note:
        lead = anchor.split(' and ')[0].split(',')[0]
        if k == 1 and emo not in ('calm', 'flat'): lead = 'slightly ' + lead
        s = note if has(note, CUES[emo]) or (k == 1 and emo in ('calm', 'think', 'resolve', 'solemn')) else f'{lead}, {note}'
    elif level == 1: s = strong if k >= 2 else anchor
    else: s = anchor
    if stutters(p['text']): s += ', stammering'
    for m in p.get('mods', []):
        w = MODS[m][0]
        if w and not has(s, MODCUES[m]): s = f'{w}, {s}' if m in ('whisper', 'shout') else f'{s}, {w}'
    return s


def body(p, level=0, spell=False):
    t = speak(p['text'], spell); mods = p.get('mods', [])
    if ('shout' in mods or (p['emo'] in HOT and p['k'] == 3 and level == 1)) and t.endswith('.') and not t.endswith('..'): t = t[:-1] + '!'
    if level < 2:
        w = p.get('emph')
        if w: t = re.sub(r'\b' + re.escape(w) + r'\b', f'<emphasis>{w}</emphasis>', t, count=1)
        for m in mods:
            if m in TAGS: t = f'{TAGS[m]} {t}'
    return t


def prompt(p, level=0, spell=False): return f'[{style(p, level)}] {body(p, level, spell)}'


def expect(p):
    """What a good take of this part should measure like."""
    emo, k, mods = p['emo'], p['k'], p.get('mods', [])
    _, _, _, prof, pace, db, st = E[emo]; g = SCALE[k]
    prof = {a: v * g for a, v in parse(prof).items()}; db *= g; st *= g; pace = 1 + (pace - 1) * g
    for m in mods:
        _, mp, mpace, mdb, mst = MODS[m]
        for a, v in parse(mp).items(): prof[a] = prof.get(a, 0) + v
        pace *= mpace; db += mdb; st += mst
    if 'whisper' in mods or 'soft' in mods:
        if prof.get('aro', 0) > 0: prof['aro'] *= .4
        st = min(st, 1)
    t = speak(p['text']); n = len(t.split())
    stops = len(re.findall(r'[.?!;:]+["]?\s', t)) + t.count('...')
    exp = (0.3 + len(t) / 15) / pace + 0.25 * stops + (0.8 if any(m in TAGS for m in mods) else 0) + (0.25 * t.count('-') if stutters(p['text']) else 0)
    raw = (emo in RAW and k >= 2) or (k == 3 and emo not in ('calm', 'flat', 'solemn', 'cold', 'resolve')) or bool({'shout', 'whisper', 'laugh'} & set(mods))
    return dict(emo=emo, k=k, prof={a: round(v, 2) for a, v in prof.items()}, exp=round(exp, 2), cap=round(min(40, exp * 2.2 + 3), 1), words=n,
                db=round(max(-5, min(4, db)), 1), st=round(st, 1), raw=raw, whis='whisper' in mods, live=emo not in ('flat', 'cold', 'deadpan'),
                gap=1.8 if 'slow' in mods or emo in ('grief', 'sad', 'dread', 'pain', 'weary') or '...' in t else 1.3)


def describe(p):
    w = ', '.join(MODS[m][0] for m in p.get('mods', []) if MODS[m][0])
    return f"A person speaking in a {E[p['emo']][1 if p['k'] == 3 else 0]} way{', ' + w if w else ''}. {p.get('note', '')}."


def job(line, i, voice, rnd=0):
    p = line['parts'][i]; jid = f"{line['id']}_{i}"; seed = zlib.crc32(jid.encode()) % 100000 + rnd * 1000
    x = expect(p); t = speak(p['text'])
    want = list(dict.fromkeys([t, p['text']]))
    sp = stutters(p['text'])   # bare stuttered letters are mostly skipped
    first, more, plain = prompt(p, 0, sp), prompt(p, 1, sp), prompt(p, 2, sp)
    push = f"[{E[p['emo']][2]}{' and more expressive' if x['live'] else ''} versus previous] {body(p, 1, sp)}"
    takes = [{'text': first, 'seed': seed},
             {'text': first, 'seed': seed + 1, 'more': more, 'opt': {'temperature': 0.9}},
             {'text': plain, 'seed': seed + 2, 'push': push, 'opt': {'temperature': 0.85}},
             {'text': plain, 'seed': seed + 3, 'opt': {'temperature': 0.8, 'top_p': 0.85}}]
    big = p['k'] == 3 or (p['emo'] in BIG and p['k'] >= 2)
    if x['whis']:   # a bracketed note alone often stays voiced; try the scoped tag as well
        hush = f"[{style(p, 0)}] <whisper>{body(p, 2)}</whisper>"
        takes = [{'text': hush, 'seed': seed}, {'text': first, 'seed': seed + 1},
                 {'text': f"[{style(p, 1)}] <whisper>{body(p, 2)}</whisper>", 'seed': seed + 2, 'opt': {'temperature': 0.9}},
                 {'text': plain, 'seed': seed + 3, 'opt': {'temperature': 0.85}}]
    j = dict(id=jid, voice=voice, who=p['who'], want=want, takes=takes, min=2 if x['whis'] or (big and x['words'] > 1) else 1, **x)
    if sp: j.update(tol=0.25, lost=14)
    if p['emo'] == 'sing':
        t = body(p, 2, sp)
        asks = ['chanting to a beat', 'singing along loudly and happily', 'rhythmic chanting, half sung'] if p.get('song') == 'chant' else \
            ['singing a melody, holding the notes', 'singing a song a cappella', 'crooning a tune, sustained notes']
        chant = p.get('song') == 'chant'
        j['takes'] = [{'text': f"[{p.get('note') or 'singing'}, {asks[0]}] {t}", 'seed': seed}, {'text': f'[{asks[1]}] {t}', 'seed': seed + 1},
                      {'text': f'[{asks[2]}] {t}', 'seed': seed + 2}, {'text': f'[{asks[1]}] {t}', 'seed': seed + 3},
                      {'text': f"[{'singing' if not chant else asks[0]}] {t}", 'seed': seed + 4}]
        j.update(tol=0.25, lost=16, simmin=0.2, mosmin=1.6, raw=True, gap=2.0, cap=round(min(40, x['exp'] * 2.6 + 4), 1), min=3, sung='chant' if chant else True)
    if p['emo'] == 'plain': j['min'] = 1
    if p['k'] >= 2 and p['emo'] in CLEAR and x['words'] > 2: j['floor'] = 0.1
    j['desc'] = describe(p)
    return j


# A second way of asking, for lines whose first takes missed.
ALT = {
    'joke': ('amused, chuckling, telling a funny story', '[laughs]'), 'wry': ('dryly amused, with a smirk', ''), 'anger': ('shouting in anger', ''),
    'annoy': ('annoyed, exasperated', '[sighs]'), 'fear': ('scared, panicking', '[gasps]'), 'joy': ('happy and laughing with joy', ''),
    'excite': ('thrilled and enthusiastic', ''), 'triumph': ('proud and victorious', ''), 'surprise': ('shocked and amazed', '[gasps]'),
    'urgent': ('panicked, rushing', ''), 'sad': ('sorrowful, on the verge of tears', '[sighs]'), 'grief': ('crying, devastated by grief', ''),
    'weary': ('exhausted, sighing', '[sighs]'), 'awe': ('amazed and full of wonder', ''), 'confuse': ('puzzled, unsure', ''),
    'smug': ('smug and cocky, very pleased with yourself', ''), 'dread': ('ominous, dark and foreboding', ''), 'bitter': ('bitter and resentful', ''),
    'nervous': ('nervous and worried', ''), 'tense': ('tense and anxious', ''), 'sly': ('sly and cunning', ''),
    'panic': ('freaking out, frantic and panicked', ''), 'giddy': ('giddy and giggling', '[laughs]'), 'sing': ('singing a tune, musical and rhythmic', ''), 'sarcasm': ('sarcastic, rolling your eyes', ''),
    'pain': ('hurting badly, groaning in pain', ''), 'plead': ('begging desperately', ''), 'menace': ('threatening, sinister', ''),
}


def again(p, j, was):
    """Takes for a later round. `was` is the best earlier take, or None."""
    emo, seed, sp = p['emo'], j['takes'][0]['seed'], stutters(p['text'])
    calm = {'temperature': 0.8, 'top_p': 0.85}
    if not was or not was['ok']:
        why = was['why'] if was else ''
        mild = f"[{E[emo][0]}] {body(p, 2, sp)}"
        if 'words' in why or 'length' in why or 'pause' in why or 'cutoff' in why:
            return [{'text': mild, 'seed': seed, 'opt': calm}, {'text': prompt(p, 0, False), 'seed': seed + 1, 'opt': calm},
                    {'text': body(p, 2, False), 'seed': seed + 2, 'opt': calm}, {'text': mild, 'seed': seed + 3}]
        return [{'text': prompt(p, 0, sp), 'seed': seed, 'opt': calm}, {'text': mild, 'seed': seed + 1, 'opt': calm},
                {'text': f"[slightly {E[emo][0]}] {body(p, 2, sp)}", 'seed': seed + 2}, {'text': body(p, 2, sp), 'seed': seed + 3, 'opt': calm}]
    words, tag = ALT.get(emo, (E[emo][1], ''))
    t = body(p, 2, sp)
    if emo in HOT and t.endswith('.') and not t.endswith('..'): t = t[:-1] + '!'
    prev = {k: was[k] for k in ('src', 'i', 'text')}
    return [{'text': f"[{words}] {t}", 'seed': seed},
            {'text': f"[{E[emo][2]}, much more expressive versus previous] {t}", 'seed': seed + 1, 'prev': prev},
            {'text': f"[{E[emo][1]}] {tag + ' ' if tag else ''}{t}", 'seed': seed + 2}]
