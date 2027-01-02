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
    'menace':   ('menacing and dangerous', 'gleefully menacing villain', 'more menacing', 'malice1.3 dom.8 cold.8 val-.8 harsh.4', .92, 0, -1),
    'command':  ('commanding and authoritative', 'barking a sharp command', 'more commanding', 'dom1.1 auth1 hes-.7 aro.6 attack.5', 1.03, 2, 1.5),
    'resolve':  ('determined and firm', 'fiercely determined and unshakable', 'more determined', 'hes-.8 dom.7 auth.6 doubt-.6 hum-.5', 1.0, .5, .5),
    'cold': ('cold and detached', 'ice cold and unfeeling', 'colder', 'cold1 detach.8 numb.7 expr-.6 val-.6 hum-.6', .96, 0, -1),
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
    'silly':    ('silly and goofy', 'wildly silly and goofy, clowning around', 'sillier', 'play1.3 hum1.1 expr.8 val.6', 1.03, .5, 2.5),
    'proud':    ('proud and pleased', 'bursting with pride, chest puffed out', 'prouder', 'pride1.3 triumph.6 dom.6 val.6', .98, 1, 1),
    'grand':    ('grand and theatrical', 'wildly over-the-top and melodramatic, performing for a crowd', 'more theatrical', 'expr1.3 aro.7 pride.6 play.5', .98, 1.5, 2),
    'bored':    ('bored and unimpressed', 'utterly bored, flat and unimpressed', 'more bored', 'expr-1.1 tired.8 aro-.8 detach.7', .95, -1, -1),
    'panic':    ('panicking', 'in a frantic, hysterical panic', 'more panicked', 'fear1.2 distress1 aro1.2 tempo.8 helpless.6', 1.1, 2, 4),
    'awkward':  ('awkward and sheepish', 'painfully awkward and flustered', 'more awkward', 'hes1.1 shame.7 vuln.6 hum.3', .98, -1, 1),
    'cry':      ('tearful, crying', 'sobbing uncontrollably through tears', 'more tearful', 'sad1.3 distress1.1 vuln1 breath.6', .92, 0, 2.5),
    'dreamy':   ('dreamy and wistful', 'lost in a blissful daydream', 'dreamier', 'content.9 aro-.7 affect.6 val.6 tempo-.5', .92, -1.5, .5),
    'sing':     ('singing melodically', 'singing out grandly, like a musical number', 'more musical, really singing', 'expr1 aro.6 play.5 val.5', .85, 1.5, 4),
    'flat':     ('flat, emotionless monotone', 'completely flat, toneless monotone', 'flatter and more monotone', 'expr-1.4 detach1 numb.8', .95, 0, 0),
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
HOT = {'panic', 'anger', 'urgent', 'excite', 'triumph', 'joy', 'command', 'surprise'}
RAW = {'panic', 'cry', 'sing', 'grand', 'silly', 'anger', 'urgent', 'fear', 'grief', 'pain', 'plead', 'triumph', 'excite', 'joy'}   # delivery that bends likeness and polish scores
BIG = {'grief', 'cry', 'sing'}
CLEAR = {'panic', 'cry', 'joke', 'anger', 'annoy', 'fear', 'joy', 'excite', 'triumph', 'surprise', 'urgent', 'sad', 'grief', 'weary', 'awe', 'confuse'}   # feelings the judge reads reliably
# words in a note that already carry the emotion
CUES = {
    'silly': 'sill goof daft clown zan wack loon', 'proud': 'proud pride boast puff', 'grand': 'theatric grand melodram dramat over-the-top hammy pomp declaim proclaim', 'bored': 'bored unimpress flat dull listless',
    'panic': 'panic frantic hysteric', 'awkward': 'awkward sheepish fluster embarrass cring', 'cry': 'cry sob weep tear blubber wail', 'dreamy': 'dream wistful swoon', 'sing': 'sing song chant croon',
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
    'weary': 'wear tired exhaust drain', 'tender': 'tender gentle loving sooth', 'calm': 'calm serene steady compos', 'flat': 'flat toneless monotone',
}
MODCUES = {'whisper': 'whisper', 'soft': 'soft hush quiet gentle', 'loud': 'loud boom call', 'shout': 'shout yell scream bark cry', 'slow': 'slow unhurried', 'fast': 'quick fast rush rapid brisk hurried',
           'breath': 'breath winded', 'laugh': 'laugh chuckl'}


def parse(s): return {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', s)}
def has(note, cues): return any(c in note.lower() for c in cues.split())


# Notes that already set a delivery of their own, where the stock anchor would fight them.
OWN = re.compile(r'deadpan|\bflat\b|bone dry|\bdry\b|matter-of-fact|mock |\bwry\b|ominous|mysterious|\bsweetness|gentle|sincere|reassur|\bcalm|apologetic|disdain|dismissive|unimpressed|sceptical')
# A character's usual manner gives way in moods that contradict it.
BRIGHT = {'upbeat and chatty', 'jolly', 'chirpy', 'hearty', 'flamboyant', 'whimsical', 'cackling', 'sassy', 'gallant and suave', 'rowdy', 'announcing grandly'}
HARD = {'gruff', 'surly', 'haughty', 'prim', 'cocky', 'blunt', 'jeering', 'deadpan', 'salty pirate'}


def manner(p, s):
    m = p.get('manner', ''); emo = p['emo']
    if not m or len(s) >= 90 or emo in TEMPER or emo in ('sing', 'grief', 'cry', 'sad', 'tender'): return ''
    low = s.lower()
    if any(w[:5] in low for w in m.split() if len(w) > 3) or (m == 'storytelling' and 'story' in low) or (m == 'announcing grandly' and 'announc' in low): return ''
    if m in BRIGHT and emo in ('nervous', 'awkward', 'disgust', 'weary', 'confuse', 'bored', 'resolve', 'dreamy', 'menace'): return ''
    if m in HARD and emo in ('dreamy', 'awe'): return ''
    if m == 'drowsy' and emo in ('disgust', 'resolve'): return ''
    if m == 'nervous and boyish' and emo in ('smug', 'resolve'): return ''
    if m == 'theatrical' and emo in ('nervous', 'confuse', 'awkward'): return ''
    return m


def tidy(n):
    """Drops stage business and stress marks the model can't act on."""
    n = re.sub(r'[.,;]?\s*(?:with a \w+ on|(?:stress(?:ing)?|lingering|landing|punching|emphasi[sz]ing|savouring)(?: on)?) "[^"]*"', '', n)
    n = re.sub(r'(?:on|with a \w+ on) "([^"]*)"', r'on the word \1', n)
    n = re.sub(r',?\s*(?:cut off|interrupted) by (?:a|the) [\w ]+', '', n)
    n = re.sub(r'(?:,| and)?\s*(?:off screen|clapping(?: along| hooves)?|cracking his knuckles|with a snap of fingers|snapping fingers|popping out of a box|hat in hand|arms wide|wind in his hair|looking around|pointing emphatically|mid-battle|in a diaper|sitting in the mud|closing the door|catching a flying baby|drawing claws|tugging his cheek|rapping the bar|hiding his hook|glancing down|eyeing the toolkit|thumping his chest|shaking a fist|shaking a bent sword|pounding on (?:a door|the glass)|darting around|staring out to sea|dusting off his hands|patting out a small flame|stumbling forward|shifting in a huge gown|eyes squeezed shut|herding everyone along|from the (?:other )?pillow|at the window|from behind the door|just before tumbling down the steps)', '', n)
    n = re.sub(r'\s+', ' ', n).strip(' ,.;')
    n = re.sub(r'whispering, (\w)', lambda m: m.group(1).lower(), n)
    return n[0].lower() + n[1:] if re.match(r'A ', n) else n


def style(p, level=0):
    """The bracketed direction. level 0: the writer's note anchored by its emotion; 1: plainer and stronger; 2: plainest."""
    emo, k, note = p['emo'], p['k'], tidy(p.get('note', '').strip().rstrip('.'))
    anchor, strong = E[emo][0], E[emo][1]
    base = strong if k == 3 and emo not in TEMPER else anchor
    if level == 0 and note:
        lead = anchor.split(' and ')[0].split(',')[0]
        if k == 1 and emo not in ('calm', 'flat'): lead = 'slightly ' + lead
        own = has(note, CUES[emo]) or (k == 1 and emo in ('calm', 'think', 'resolve', 'solemn')) or emo == 'calm' and len(note) > 8 or (OWN.search(note.lower()) and emo not in ('sing', 'cry', 'grief', 'panic', 'fear', 'anger'))
        s = note if own else f'{lead}, {note}'
        m = manner(p, s)
        if m: s = f'{s}, {m}'
    elif level == 1: s = strong if k >= 2 else anchor
    else: s = anchor
    if stutters(p['text']): s += ', stammering'
    for m in p.get('mods', []):
        w = MODS[m][0]
        if w and not has(s, MODCUES[m]): s = f'calling out loudly, {s}' if m == 'shout' else f'{w}, {s}' if m == 'whisper' else f'{s}, {w}'
    return s


def body(p, level=0, spell=False):
    t = speak(p['text'], spell); mods = p.get('mods', [])
    if 'shout' in mods and t.endswith('.') and not t.endswith('..'): t = t[:-1] + '!'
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
                db=round(max(-5, min(4, db)), 1), st=round(st, 1), raw=raw, whis='whisper' in mods, live=emo not in ('flat', 'cold'),
                gap=1.8 if 'slow' in mods or emo in ('grief', 'sad', 'dread', 'pain', 'weary') or '...' in t else 1.3)


def describe(p):
    w = ', '.join(MODS[m][0] for m in p.get('mods', []) if MODS[m][0])
    return f"A person speaking in a {E[p['emo']][1 if p['k'] == 3 else 0]} way{', ' + w if w else ''}. {p.get('note', '')}."


# How much of the direction to follow in moods the model tends to overplay.
TEMPER = {'anger': .62, 'panic': .68, 'fear': .78, 'triumph': .75, 'command': .82, 'excite': .72, 'urgent': .78, 'joy': .78, 'annoy': .82, 'grief': .85, 'plead': .72, 'surprise': .85, 'cry': .7, 'silly': .8, 'pain': .8, 'grand': .8}
SOFT = {'anger': 'angry, holding it in', 'panic': 'frightened, trying to stay calm', 'fear': 'uneasy and scared', 'triumph': 'pleased and victorious', 'command': 'firm and authoritative',
        'excite': 'eager and enthusiastic', 'urgent': 'pressing and insistent', 'joy': 'happy and delighted', 'annoy': 'mildly irritated', 'grief': 'heartbroken, holding it together',
        'plead': 'appealing earnestly', 'surprise': 'mildly surprised', 'cry': 'tearful, holding back sobs', 'silly': 'playful and goofy', 'pain': 'wincing slightly', 'grand': 'theatrical and self-important'}
TAME = [(r'(?i)\b(shriek|screech)\w*', 'crying out'), (r'(?i)\bscream\w*', 'calling out'), (r'(?i)\b(bellow|roar|holler)\w*', 'calling loudly'), (r'(?i)\bhysteric\w*', 'frantic'),
        (r'(?i)\b(shout|yell)\w*', 'calling out'), (r'(?i)\bwail\w*', 'lamenting'), (r'(?i)\bexplosive\b', 'forceful'), (r'(?i)\bunhinged\b', 'giddy'), (r'(?i)\bwild(ly)?\b', 'lively')]
SENT = re.compile(r'(?<=[.!?])\s+(?=[A-Z"])')


def tame(n):
    for a, b in TAME: n = re.sub(a, b, n)
    return n


def soften(t): return re.sub(r'\?!|!\?', '?', t).replace('!', '.')


AFTER = {'dry on the last sentence': 'dryly', 'a cackle': 'cackling', 'pointing': 'curtly', 'turning to ask': 'suddenly casual', 'a sheepish tip': 'sheepish', 'the jab': 'mocking',
         'resolve': 'determined', 'barks': 'curt and bossy', 'too firm': 'overly firm'}
# Hand-placed turns: start of the line -> (before, where the turn falls, after)
TURNS = {
    'Not in front of the prisoners': ('through a clenched smile', 'Now excuse us', 'breezy'),
    'The kingdom gets its happy ending': ('grand and theatrical', 'Et cetera', 'bored'),
    'This scrap of a boy': ('mocking disgust', 'Hold still', 'cold'),
    'Okay. Two birds': ('reluctant', 'Two birds', 'drawn in'),
    'Right. We': ('thoughtful', "We're doomed", 'deadpan'),
    'You there, with the fancy stick': ('bossy', 'Name?', 'curt'),
    'Hard to believe': ('light and joking', 'but folk', 'sincere and vulnerable'),
    "You're all right, Shrek": ('shy warmth', 'Less shouting', 'teasing'),
    'And now, welcome our new mascot': ('pompous', 'the... ogre?', 'confused'),
    'Arr! My peg leg': ('battle cry', 'My peg leg', 'dismayed'),
    'Wonderful. Wake me': ('fake enthusiasm', 'Wake me', 'yawning'),
    'Gently, Mister Percival': ('patient teacher', 'Ease off', 'alarmed'),
    'Okay. Okay!': ('nervous', 'I can do this', 'courageous'),
    'Our happy ending is so close': ('soft devotion', "And they'll", 'menacing'),
    'Then we try screaming therapy': ('cheerful', 'Let it all out', 'shouting wildly'),
    'Wait! Not the face!': ('panicking', "We're on", 'scrambling into a sales pitch'),
    'No. You': ('soft and fragile', 'This ends', 'firm resolve'),
    'Break a leg tonight': ('dry', 'Actually', 'threatening'),
    'Finding the future king': ('dry storyteller', 'Shrek brought', 'dryly amused'),
    'Meanwhile, the princesses': ('wry storyteller', 'Waiting.', 'deadpan'),
    'Our heroes were home': ('warm storyteller', 'Mostly', 'wry'),
    'Morning in the forest': ('calm storyteller', 'Suspiciously', 'lowering his voice, suspicious'),
    'The voyage home began': ('gentle storyteller', 'It did not', 'mischievous'),
}


def turned(p, sp):
    """'first, then second' changes delivery partway through the line."""
    t = body(p, 0, sp)
    for head, (a, at, b) in TURNS.items():
        if t.startswith(head) and at in t:
            i = t.index(at); return f'[{a}] {t[:i].strip()} [{b}] {t[i:]}'
    parts = re.split(r',? then ', p.get('note', ''), maxsplit=1)
    sents = SENT.split(t)
    if len(parts) != 2 or len(sents) < 2 or len(parts[1]) < 4: return None
    k = len(sents) - 1 if len(sents) > 2 and len(sents[-1]) > 12 else max(1, len(sents) // 2)
    b = parts[1].rstrip('.')
    return f"[{style(dict(p, note=parts[0]), 0)}] {' '.join(sents[:k])} [{AFTER.get(b, b)}] {' '.join(sents[k:])}"


def mend(p):
    """Undoes cues read from words that describe something else."""
    n = p.get('note', '').lower(); mods = list(p.get('mods', [])); p = dict(p)
    if 'shout' in mods and re.search(r'by a roar|for a roar', n): mods.remove('shout')
    if 'whisper' in mods and re.search(r'whisper-shout|from a whisper|above a whisper|whispered confusion', n):
        mods.remove('whisper')
        if 'above a whisper' in n or 'confusion' in n: mods.append('soft')
    if 'whisper' in mods and p['who'] == 'narrator': mods[mods.index('whisper')] = 'soft'
    if 'laugh' in mods and re.search(r'\bha\b', p['text'].lower()): mods.remove('laugh')
    if re.search(r'deadpan|\bflat\b|bone dry', n) and p['emo'] in ('annoy', 'joke', 'silly'):
        p['emo'] = 'wry' if p['emo'] == 'joke' else 'bored' if p['emo'] == 'silly' else 'annoy'
        if p['emo'] == 'annoy': p['flat'] = 1
    p['mods'] = mods
    return p


LOW = 'keeping the voice low and grounded'
LOUD = re.compile(r'shout|scream|shriek|yell|bellow|roar|fury|furious|rage|outrag|outburst|panic|desperat|frantic|tantrum|ecstatic|jubilant|thunder|battle cry|war cry|meltdown|explos|explod|ferocious|fierce|hysteric|wail|howl|calling out|booming', re.I)
HUSH = re.compile(r'quiet|hush|soft|whisper|hiss|murmur|mumbl|\blow\b|restrain|gentl|\bflat\b|deadpan|under (his|her) breath|gritted teeth|clenched teeth|tiny|weak', re.I)


def heated(p, t):
    """Whether the model is likely to play this line at full volume."""
    emo, note = p['emo'], p.get('note', '')
    if emo == 'sing' or p.get('flat') or 'whisper' in p.get('mods', []): return False
    if 'shout' in p.get('mods', []) or LOUD.search(note): return True
    if HUSH.search(note): return False
    return emo in TEMPER or ('!' in t and (p['k'] == 3 or emo in ('grand', 'proud', 'disgust', 'resolve', 'nervous', 'menace')))


def job(line, i, voice, rnd=0):
    p = mend(line['parts'][i]); jid = f"{line['id']}_{i}"; seed = zlib.crc32(jid.encode()) % 100000 + rnd * 1000
    x = expect(p); t = speak(p['text']); emo, k = p['emo'], p['k']
    if p.get('flat'): x.update(prof={'expr': -.7, 'irrit': .6, 'hum': .4}, st=0, db=0, raw=False)
    want = list(dict.fromkeys([t, p['text'], p.get('orig', p['text'])]))
    sp = stutters(p['text'])   # bare stuttered letters are mostly skipped
    narr, bark, crowd = voice == 'narrator', line.get('kind') == 'bark', 'mix' in p
    shout = 'shout' in p.get('mods', [])
    d0 = style(p, 0); b0 = body(p, 0, sp); plain = body(p, 2, sp); easy = soften(plain)
    turn = turned(p, sp); first = turn or f'[{d0}] {b0}'
    anchor = 'flatly unimpressed' if p.get('flat') else E[emo][1 if k == 3 and emo not in TEMPER else 0]
    note = tidy(p.get('note', ''))
    second = f"[{anchor if not note or has(note, CUES[emo]) and len(note) > 60 else anchor + ', ' + note}] {b0}"
    if narr: second = f"[{anchor}, warm storytelling] {b0}"
    soft = SOFT.get(emo, f'slightly {E[emo][0]}')
    calm = {'temperature': 0.85, 'top_p': 0.85}
    heat = heated(p, t)
    low = f'[{tame(d0)}, {LOW}] {soften(b0)}'
    j = dict(id=jid, voice=voice, who=p['who'], want=want, plain=easy, min=1 if bark or crowd else 2, **x)
    if heat:
        # A ladder from full force to gentle. batch.py starts from the rung that has suited this voice.
        m = .62 if shout else TEMPER.get(emo, .8)
        m = min(.85, m + {1: .08, 2: 0, 3: -.03}[k] - (.08 if narr else 0))
        j['rungs'] = [{'text': first},
                      {'text': first, 'mix': round(min(.88, m + .05), 2)},
                      {'text': soften(turn) if turn else low},
                      {'text': second, 'mix': round(max(.42, m - .15), 2)},
                      {'text': f'[{soft}, {LOW}] {easy}', 'mix': .6}]
        j['start'] = (1.0 if m < .7 else 0.6) + (0.6 if narr else 0)
        j['hot'] = 1
        takes = [{'text': j['rungs'][1]['text'], 'seed': seed, 'step': 0}, {'text': low, 'seed': seed + 1, 'step': 1},
                 {'text': low, 'seed': seed + 2, 'step': 'fix'}, {'text': low, 'seed': seed + 3, 'step': 'fix'},
                 {'text': f'[{soft}] {easy}', 'seed': seed + 4, 'opt': calm, 'mix': .6},
                 {'text': f'[{E[emo][0]}, {LOW}] {easy}', 'seed': seed + 5, 'if': 'last', 'opt': {'temperature': 0.8, 'top_p': 0.8}}]
        if bark or crowd: takes[0]['step'] = 1 if crowd else 0
    else:
        takes = [{'text': first, 'seed': seed}, {'text': second, 'seed': seed + 1},
                 {'text': f"[{'deadpan and unamused' if p.get('flat') else E[emo][1]}] {b0}", 'seed': seed + 2, 'if': 'good'},
                 {'text': low, 'seed': seed + 3, 'if': 'soft'},
                 {'text': f"[{d0}] {plain}", 'seed': seed + 4, 'opt': calm},
                 {'text': f"[{soft}] {easy}", 'seed': seed + 5, 'if': 'soft', 'opt': calm},
                 {'text': f"[{E[emo][0]}] {plain}", 'seed': seed + 6, 'if': 'last', 'opt': {'temperature': 0.8, 'top_p': 0.8}}]
    big = bool(p.get('key')) or (emo in BIG and k >= 2)
    if x['whis']:   # a bracketed note alone often stays voiced; try the scoped tag as well
        takes = [{'text': f"[{d0}] <whisper>{plain}</whisper>", 'seed': seed}, {'text': f'[{d0}] {plain}', 'seed': seed + 1},
                 {'text': f"[hushed, low and confidential] {plain}", 'seed': seed + 2}, {'text': f"[{style(p, 2)}] <whisper>{plain}</whisper>", 'seed': seed + 3, 'opt': calm}]
    j['takes'] = takes
    if shout: j['st'] = min(j['st'] + 1, 6)
    if narr or re.search(r'pause|beat', note): j['gap'] = max(j['gap'], 1.6)
    if emo in ('weary', 'joke', 'wry', 'pain', 'sad', 'grief', 'disgust', 'awkward', 'fear', 'panic', 'dreamy', 'cry', 'tender', 'smug') or re.search(r'laugh|sigh|gasp|groan|chuckl|cackl|cough|yawn|throat|sniff|exhale|inhale|gag|grunt|whimper|sob', note): j['airy'] = 1
    if sp: j.update(tol=0.25, lost=14)
    if emo == 'sing': j.update(tol=0.25, lost=16, simmin=0.15, mosmin=1.8, cap=round(min(40, x['exp'] * 3 + 4), 1), wild=1)
    if crowd: j.update(tol=0.45, lost=20, simmin=0.1, mosmin=1.6, wild=1)
    if any(m in TAGS for m in p.get('mods', [])): j['event'] = 1
    if k >= 2 and not p.get('flat') and (emo in CLEAR or big) and x['words'] > 2 and not bark and not crowd: j['floor'] = 0.3 if big else 0.15
    j['desc'] = describe(p)
    return j


# A second way of asking, for lines whose first takes missed.
ALT = {
    'panic': ('panicking, frantic and scared', '[gasps]'), 'cry': ('crying and sobbing', ''), 'silly': ('goofy and playful', '[laughs]'),
    'grand': ('booming, pompous stage actor', ''), 'proud': ('proud and boastful', ''), 'awkward': ('embarrassed and stammering', ''),
    'joke': ('amused, chuckling, telling a funny story', '[laughs]'), 'wry': ('dryly amused, with a smirk', ''), 'anger': ('angry and indignant', ''),
    'annoy': ('annoyed, exasperated', '[sighs]'), 'fear': ('scared, panicking', '[gasps]'), 'joy': ('happy and laughing with joy', ''),
    'excite': ('thrilled and enthusiastic', ''), 'triumph': ('proud and victorious', ''), 'surprise': ('shocked and amazed', '[gasps]'),
    'urgent': ('panicked, rushing', ''), 'sad': ('sorrowful, on the verge of tears', '[sighs]'), 'grief': ('crying, devastated by grief', ''),
    'weary': ('exhausted, sighing', '[sighs]'), 'awe': ('amazed and full of wonder', ''), 'confuse': ('puzzled, unsure', ''),
    'smug': ('smug and cocky, very pleased with yourself', ''), 'dread': ('ominous, dark and foreboding', ''), 'bitter': ('bitter and resentful', ''),
    'nervous': ('nervous and worried', ''), 'tense': ('tense and anxious', ''), 'sly': ('sly and cunning', ''),
    'pain': ('hurting badly, groaning in pain', ''), 'plead': ('begging desperately', ''), 'menace': ('threatening, sinister', ''),
}


def again(p, j, was):
    """Takes for a later round. `was` is the best earlier take, or None."""
    p = mend(p); emo, seed, sp = p['emo'], j['takes'][0]['seed'], stutters(p['text'])
    if not was or not was['ok']:
        if j.get('rungs'):
            R = j['rungs']; return [dict(R[r], seed=seed + n) for n, r in enumerate((2, 3, 1, 4))] + [t for t in j['takes'] if 'step' not in t]
        return [t for t in j['takes'] if t.get('if') != 'good']
    words, tag = ALT.get(emo, (E[emo][1], ''))
    t = body(p, 2, sp); m = TEMPER.get(emo, 1)
    if emo in HOT and t.endswith('.') and not t.endswith('..'): t = t[:-1] + '!'
    M = {'mix': round(m + .1, 2)} if m < .83 else {}
    return [{'text': f"[{words}] {t}", 'seed': seed, **M}, {'text': f"[{E[emo][1]}] {tag + ' ' if tag else ''}{t}", 'seed': seed + 1, **M},
            {'text': f"[{style(p, 0)}, more expressive] {body(p, 0, sp)}", 'seed': seed + 2, **M}]
