# How every line is directed for Fish Audio Drama 3. Each delivery tag in
# games/electric-sheep/core/voice.js has a few ways of being briefed; script.txt holds
# notes written for particular lines.
import os, re, zlib
import notes
from cast import CAST

HERE = os.path.dirname(os.path.abspath(__file__))

def M(say, narr, aro=0, val=0, emo=(), avoid=(), db=0, pace=1.0, hot=False):
    return dict(say=say, narr=narr, aro=aro, val=val, emo=list(emo), avoid=list(avoid), db=db, pace=pace, hot=hot)

# aro, val: shift from the voice's resting delivery that a good take should show. pace > 1 is slower.
MOODS = {
    'neutral': M(['natural and conversational', 'engaged, conversational'], ['engaging, intimate storytelling']),
    'warm':    M(['warm and sincere', 'gentle and affectionate', 'kindly, with a soft smile'], ['warm, tender narration', 'fond, gentle storytelling'], .03, .08, ['happy'], ['angry'], -0.5),
    'joy':     M(['with bright, eager excitement', 'overjoyed, beaming', 'delighted and thrilled'], ['joyful, uplifting narration'], .2, .12, ['happy'], ['sad', 'angry'], 1.5, .95, True),
    'joke':    M(['joking playfully, with comic timing', 'playful and amused, landing the punchline', 'teasing, with a grin in the voice'], ['playful, comic narration'], .12, .1, ['happy'], ['sad'], 0.5),
    'wry':     M(['dry and wryly amused', 'with dry, sardonic humour', 'wry, half smiling'], ['wry, knowing narration with dry irony', 'narrating with a knowing, ironic smile'], .03, .05),
    'smug':    M(['smug and self-satisfied', 'condescending, quietly superior', 'with a superior little smirk'], ['sly, knowing narration'], .05, .03, (), ['sad'], 0.5),
    'cold':    M(['cold and cutting', 'icy and controlled', 'cold, clipped and unmoved'], ['cold, detached narration'], 0, -.06, (), ['happy'], -0.5),
    'flat':    M(['flat and emotionless', 'in a dull, lifeless monotone', 'blank and affectless'], ['flat, hollow narration'], -.08, 0, ['neutral'], ['happy', 'angry'], -1),
    'stern':   M(['firm and commanding', 'stern and unyielding', 'blunt and forceful'], ['stern, weighty narration'], .1, -.05, ['angry'], ['happy'], 1),
    'angry':   M(['angry and forceful', 'furious, voice raised', 'snapping with anger'], ['angry, forceful narration'], .25, -.1, ['angry'], ['happy', 'neutral'], 2.5, .95, True),
    'menace':  M(['low, quiet and menacing', 'with cold, deliberate menace'], ['menacing, ominous narration'], 0, -.08, ['angry'], ['happy'], 0.5, 1.1),
    'sad':     M(['sad and subdued', 'quietly sorrowful', 'with heavy, deflated sadness'], ['sorrowful, melancholy narration', 'wistful, melancholy narration'], -.1, -.08, ['sad'], ['happy'], -1.5, 1.1),
    'grief':   M(['heartbroken, voice breaking with grief', 'devastated, fighting back tears', 'anguished and grief-stricken'], ['grief-stricken, heavy narration'], -.05, -.1, ['sad'], ['happy'], -1, 1.15, True),
    'plead':   M(['pleading earnestly', 'imploring, desperate to be believed', 'softly pleading'], ['pleading narration'], .08, -.06, ['sad', 'fearful'], ['happy'], 0),
    'fear':    M(['frightened and breathless', 'scared, voice trembling', 'in rising panic'], ['frightened, dreadful narration'], .2, -.08, ['fearful'], ['happy'], 1, .95, True),
    'nervous': M(['nervous and hesitant', 'anxious and uneasy', 'flustered, a little rushed'], ['uneasy, anxious narration'], .08, -.04, ['fearful'], (), -0.5),
    'tense':   M(['tense and on edge', 'urgent and guarded', 'tight with tension'], ['tense, suspenseful narration', 'low, suspenseful narration'], .1, -.05, (), ['happy'], 0),
    'shock':   M(['shocked and incredulous', 'stunned disbelief', 'startled, taken aback'], ['startled, astonished narration'], .2, 0, ['surprised'], ['sad'], 1.5, 1, True),
    'awe':     M(['filled with awe and wonder', 'hushed, reverent wonder', 'amazed, barely believing it'], ['awestruck narration, full of wonder', 'narrating with quiet wonder'], .05, .06, ['surprised', 'happy'], ['angry'], -0.5, 1.08),
    'disgust': M(['with open disgust', 'revolted and appalled', 'with contemptuous distaste'], ['narrating with distaste'], .1, -.08, ['disgusted', 'angry'], ['happy'], 1),
    'tired':   M(['weary and resigned', 'exhausted, drained', 'tired and world-weary'], ['weary, world-worn narration'], -.1, -.05, ['sad'], ['happy'], -1.5, 1.08),
    'hushed':  M(['hushed and intimate', 'quietly, almost confidentially', 'soft and low'], ['hushed, suspenseful narration, close to the microphone', 'hushed, intimate narration'], -.1, 0, (), ['angry'], -2.5, 1.08),
    'doubt':   M(['skeptical and doubting', 'puzzled and uncertain', 'suspicious, probing'], ['doubtful, questioning narration'], .04, 0),
    'pain':    M(['in pain, wincing', 'hurt and strained'], ['pained narration'], .1, -.1, ['sad', 'fearful'], ['happy'], 0.5, 1, True),
    'grave':   M(['grave and serious', 'solemn and weighty', 'low and grave'], ['grave, cinematic narration', 'solemn, measured storytelling'], -.03, -.05, (), ['happy'], 0, 1.05),
}

# How the examiner reads each kind of test question.
EXAM = {'warm': ['an examiner opening an interview, easy and professional', 'casual, putting the subject at ease'],
        'grave': ['an examiner reading a test question evenly, watching closely', 'measured and deliberate, reading from a test'],
        'stern': ['an examiner pressing firmly'], 'tense': ['an examiner, low and deliberate, building pressure'],
        'cold': ['an examiner springing a trap, cool and offhand']}

# A character's own colour on a mood.
COLOUR = {
    ('deckard', 'angry'): ['angry, through gritted teeth', 'angry and indignant'],
    ('deckard', 'joke'): ['deadpan joke, dry humour', 'dry, teasing joke'],
    ('deckard', 'wry'): ['dry, hard-boiled wit', 'laconic and wry'],
    ('deckard', 'stern'): ['firm, no-nonsense detective'],
    ('deckard', 'tired'): ['bone-tired and resigned', 'weary, worn down'],
    ('isidore', 'joy'): ['eager, innocent delight', 'happy and hopeful, bubbling over'],
    ('isidore', 'angry'): ['indignant, hurt protest'],
    ('isidore', 'stern'): ['gathering courage, trying to sound firm'],
    ('isidore', 'joke'): ['with a shy, good-natured chuckle'],
    ('isidore', 'warm'): ['gentle, earnest kindness', 'shy and friendly'],
    ('rachael', 'angry'): ['sharp, controlled anger', 'icy fury'],
    ('rachael', 'joke'): ['breezy and arch'],
    ('rachael', 'smug'): ['cool, superior amusement'],
    ('rachael', 'sad'): ['quiet, restrained sadness'],
    ('roy', 'joy'): ['with unsettling, hollow cheer'],
    ('roy', 'joke'): ['sardonic, darkly amused'],
    ('roy', 'smug'): ['mocking, sardonic'],
    ('resch', 'joke'): ['with a thin, sardonic laugh'],
    ('resch', 'wry'): ['clipped and sardonic'],
    ('garland', 'angry'): ['indignant, losing his polish'],
    ('garland', 'joke'): ['with urbane amusement'],
    ('bryant', 'joke'): ['gruff, grudging humour'],
    ('bryant', 'warm'): ['gruff approval'],
    ('buster', 'joy'): ['booming television host, working the crowd', 'brash, high-energy showman'],
    ('buster', 'joke'): ['hammy television comedian, milking the laugh'],
    ('buster', 'smug'): ['gloating showman savouring a scoop'],
    ('announcer', 'joy'): ['glossy, enthusiastic radio commercial'],
    ('announcer', 'hushed'): ['an announcer lowering his voice confidentially'],
    ('mercer', 'warm'): ['ancient, gentle compassion'],
    ('mercer', 'grave'): ['ancient, solemn and sorrowful'],
    ('mercer', 'wry'): ['ancient, with faint gentle irony'],
    ('mercer', 'sad'): ['ancient, sorrowful tenderness'],
    ('dealer', 'joy'): ['oily, enthusiastic salesman'],
    ('dealer', 'smug'): ['slick, flattering salesman'],
    ('polokov', 'joy'): ['booming, jovial bonhomie'],
    ('polokov', 'joke'): ['hearty, with laughter in the voice'],
    ('irmgard', 'joke'): ['chirpy, careless cruelty'],
    ('barbour', 'joy'): ['hearty, boastful delight'],
    ('hedy', 'flat'): ['exhausted and flat, barely any energy'],
    ('crams', 'flat'): ['bored, plodding monotone'],
    ('researcher', 'flat'): ['dry, pedantic lecture'],
}

def brief(who, kind, mood, key, n=0):
    m = MOODS[mood]
    if kind == 'narr': opts = m['narr']
    elif kind == 'vk' and who == 'deckard' and mood in EXAM: opts = EXAM[mood]
    else: opts = COLOUR.get((who, mood)) or m['say']
    d = opts[(zlib.crc32(key.encode()) + n) % len(opts)]
    return f'inner thoughts, {d}' if kind == 'think' else d

# ---------------------------------------------------------------- spoken text
SAY = [(r'\bJ\. R\.', 'J.R.'), (r'\bM-Mrs\.', 'M-Missus'), (r'\bMr\.', 'Mister'), (r'\bMrs\.', 'Missus'), (r'\bDr\.', 'Doctor'),
       (r'Voigt-Kampff', 'Voyt Kampf'), (r'\bResch\b', 'Resh'), (r'\bBaty\b', 'Batey'), (r'\bKadalyi\b', 'Kadahyi'), (r'\bMunch\b', 'Moonk'),
       (r'\bDonne\b', 'Dunn'), (r'\bWespe\b', 'Vespa'), (r'\bIran\b', 'Eye-ran'), (r'exposé', 'expozay'), (r'lead shielding', 'led shielding'),
       (r'nonkipple', 'non-kipple'), (r'Nexus-6', 'Nexus six'), (r'Nexus-7', 'Nexus seven'), (r'\b382\b', 'three eighty-two'), (r'\b481\b', 'four eighty-one'),
       (r'\b888\b', 'eight eighty-eight'), (r'\b594\b', 'five ninety-four'), (r'\b104\b', 'one oh four'), (r'dial 3\b', 'dial three'),
       (r'\bPris\b', 'Priss'), (r'\bSine wave', 'Sign wave'), (r'\bPamina\b', 'Pameena'), (r'\bConapt\b', 'Con-apt'),
       (r'\bHm\b', 'Hmm'), (r'\bAhh!', 'Aah!'), (r'"', ''), (r'^\.\.\.', ''), (r'…', '...')]

def _say(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t

def spoken(t):
    t = _say(t).strip()
    if t and t[-1] not in '.?!': t += '.'
    return t[0].upper() + t[1:]

# ---------------------------------------------------------------- per-line notes
def load_script(path=os.path.join(HERE, 'script.txt')):
    """`opening words | direction` or `who: opening words | direction`.
    A direction holding a `[` is the whole marked-up line."""
    out = []
    if os.path.exists(path):
        for row in open(path, encoding='utf-8'):
            row = row.strip()
            if not row or row.startswith('#') or ' | ' not in row: continue
            k, d = row.split(' | ', 1); who = None
            m = re.match(r'^([a-z]+): (.*)$', k)
            if m and m.group(1) in CAST: who, k = m.groups()
            out.append((k.strip(), who, d.strip()))
    return sorted(out, key=lambda x: -len(x[0]))
SCRIPT = load_script()

def matches(k, who, l): return (who is None or who == l['voice']) and (l['text'] == k or (len(k) > 10 and l['text'].startswith(k)))

def note_for(l):
    for k, who, d in SCRIPT:
        if matches(k, who, l): return d
    return None

def mood_of(s): return (notes.note(s['text']) or 'neutral') if s['mood'] == 'neutral' else s['mood']

def spans(l):
    out = []
    for s in l['spans']:
        m = mood_of(s)
        if out and out[-1][0] == m: out[-1] = (m, out[-1][1] + ' ' + s['text'])
        else: out.append((m, s['text']))
    return out

def marked(d): return ''.join(p if p[:1] in '[<' else _say(p) for p in re.split(r'(\[[^\]]*\]|<[^>]*>)', d)).strip()

def direct(l, n=0):
    """The marked-up line for take n. Later takes fall back to plainer briefs."""
    sp = spans(l); d = note_for(l) if n < 2 else None
    if d and '[' in d: return marked(d if n == 0 else re.sub(r'\s*\[pause\]', '', d))
    if d: return f"[{d}] {spoken(l['text'])}"
    if l['kind'] == 'narr' and re.match(r'Chapter [\w-]+\. ', l['text']):
        a, b = l['text'].split('. ', 1)
        if n >= 2: return f'[an audiobook narrator announcing a chapter] {a}, {spoken(b)}'
        return f'[an audiobook narrator announcing a chapter, rich and measured] {a}... {spoken(b)}'
    return ' '.join(f"[{brief(l['voice'], l['kind'], m, l['id'], n)}] {spoken(t)}" for m, t in sp)

bare = lambda t: re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t)).strip()
STRONG = {'sad', 'joke', 'plead', 'disgust', 'menace'}

def job(l, salt='', least=None, more=None):
    sp = spans(l); mood = max(sp, key=lambda s: len(s[1]))[0]; m = MOODS[mood]
    text = spoken(l['text']); story = l['packs'][0].startswith('c')
    k = 0.7 if l['kind'] in ('narr', 'think') else 1.0
    feel = dict(aro=round(m['aro'] * k, 3), val=round(m['val'] * k, 3), emo=m['emo'], avoid=m['avoid'], live=mood not in ('flat', 'tired', 'hushed'))
    first = direct(l, 0)
    events = len(re.findall(r'\[[^\]]*\b(sighs?|laughs?|chuckles?|pause|gasps?|breath|sobs?|clears throat|hesitates|scoffs|groans|sniffs)\b[^\]]*\]', first))
    exp = round((0.35 + len(text) / 14.5) * m['pace'] + 0.6 * events, 2)
    seed = zlib.crc32((l['id'] + salt).encode()) % 1000000
    takes = [dict(text=first, seed=seed), dict(text=first, seed=seed + 1, opt={'temperature': 0.85}),
             dict(text=direct(l, 2), seed=seed + 2, opt={'temperature': 0.8, 'top_p': 0.85}),
             dict(text=direct(l, 3), seed=seed + 3, opt={'temperature': 0.7, 'top_p': 0.8})]
    # last resorts, only reached when nothing before them was usable
    takes += [dict(text=f"[{brief(l['voice'], l['kind'], mood, l['id'], 4)}] {text}", seed=seed + 4, opt={'temperature': 0.9}),
              dict(text=text, seed=seed + 5, opt={'temperature': 0.9})]
    tags = ' '.join(re.findall(r'\[([^\]]*)\]', first)).lower()
    strong = m['hot'] or mood in STRONG
    mixed = len(sp) > 1 or len([t for t in re.findall(r'\[([^\]]*)\]', first) if not re.fullmatch(r'(sighs|laughs|chuckles|pause|small laugh)', t)]) > 1
    if least is None: least = 1
    if more is None: more = 1 if story and strong and not mixed and l['kind'] != 'narr' and len(text) > 16 else 0
    j = dict(id=l['id'], voice=l['voice'], mood=mood, kind=l['kind'], want=[text, l['text']], exp=exp, takes=takes, min=least, more=more, feel=feel, hot=m['hot'])
    if more: j['floor'] = 0.4
    if re.search(r'whisper|barely audible|under his breath|tears|squeal|scream|cry of|crying out', tags): j['hot'] = True
    if re.search(r'whisper|barely audible', tags): j.update(simmin=0.2, mosmin=2.0, whisper=True)
    if len(text) < 14: j['feel'] = None
    return j
