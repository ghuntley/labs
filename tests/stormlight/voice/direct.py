"""Turns a director's note (emotion, intensity, modifiers) into a Drama 3 prompt
and the measurements a good take should land near.

Drama 3 answers strong labels with full-throated delivery, so ordinary lines are
directed the way a film actor would be: specific, grounded, conversational."""
import re, zlib

# emotion: subtle | clear | strong. Alternatives are separated by ';'.
G = {
 'warm': "friendly;kindly;with easy warmth | warm and sincere;with genuine affection;kind and reassuring | deeply affectionate and moved;heartfelt, overflowing with gratitude",
 'joy': "pleased;in good spirits;glad | happy and delighted;warmly delighted;cheerful, smiling | truly overjoyed, laughing with happiness;radiant with joy",
 'excite': "eager;keen and interested | enthusiastic and eager;excited and enthusiastic;with bright eager excitement | thrilled, can hardly believe it;bursting with excitement",
 'triumph': "quietly proud;satisfied | triumphant and proud;with victorious confidence;proud and confident | exultant and proud;triumphant, savoring the victory",
 'playful': "lightly teasing;with a hint of a smile;breezy | playful, with a smile in the voice;joking, amused;cheeky banter | mischievous, barely holding back laughter;gleefully teasing",
 'wry': "dryly amused;with dry understatement;lightly ironic | wry, dry humor;sardonic and amused;with ironic wit;deadpan, dryly funny | dripping with sarcasm;bitingly sardonic",
 'smug': "self-satisfied;a little superior | smug and condescending;arrogant, looking down on them;with a sneer | gloating, mocking arrogance;openly mocking and contemptuous",
 'sly': "knowing;insinuating | sly and insinuating;smoothly persuasive, with hidden intent;slyly suggestive | scheming, conspiratorial and persuasive;cunning and manipulative",
 'menace': "quietly threatening;with an edge of warning | cold and menacing;low and dangerous;sinister, intimidating | deadly, chilling menace;quiet, venomous threat",
 'anger': "irritated;with restrained anger;curt | angry;indignant and angry;angry, holding it in;heated and resentful | furious;outraged, voice shaking with anger;seething with rage",
 'annoy': "mildly annoyed;a little impatient;testy | annoyed and exasperated;impatient and irritable;grumbling | thoroughly exasperated;at the end of my patience",
 'disgust': "disdainful;distasteful | with contempt and disgust;scornful;revolted | utter contempt, revolted;with withering contempt",
 'command': "firm;businesslike;crisp and in charge | authoritative and assured;giving orders, calm and firm;commanding | commanding, expecting instant obedience;rallying with fierce authority",
 'resolve': "steady;sincere and sure;with quiet conviction | determined and resolute;steadfast, unwavering;with firm conviction | unshakable determination;vowing with everything I have;defiant and resolute",
 'solemn': "serious;grave;with quiet gravity | solemn and grave;weighty and reverent;with ceremonial gravity | deeply solemn, weighty and reverent;with profound, sacred solemnity",
 'awe': "impressed;with quiet wonder | filled with wonder;amazed and reverent;marveling | awestruck, breathless with amazement;overwhelmed with awe",
 'surprise': "mildly surprised;caught off guard | surprised;taken aback;startled | stunned disbelief;shocked and incredulous",
 'curious': "interested;inquiring;genuinely asking | curious and intrigued;genuinely curious;inquisitive, leaning in | intensely curious, fascinated;burning with curiosity",
 'think': "thoughtful;considering;reflective | thoughtful and measured;musing aloud;reasoning carefully;explaining thoughtfully | deep in thought, reasoning it out;intensely focused, working it through",
 'confuse': "puzzled;uncertain | confused;unsure and perplexed;bewildered | completely bewildered;utterly baffled",
 'nervous': "a little uneasy;hesitant;slightly worried | nervous and worried;anxious;uneasy and hesitant | anxious, on edge, voice unsteady;frantic with worry",
 'fear': "uneasy and afraid;apprehensive | frightened, voice tight;afraid;scared | terrified;horrified, trembling with fear",
 'urgent': "pressing;brisk and insistent | urgent and insistent;hurried and insistent;alarmed and urgent | desperate urgency;frantic, no time to lose",
 'plead': "appealing;earnestly asking | pleading;imploring;entreating earnestly | begging desperately;pleading with all my heart",
 'sad': "wistful;a little melancholy;with quiet regret | sad;sorrowful;with heavy regret;melancholy | deeply sorrowful, voice heavy with sadness;with heavy, deflated sadness",
 'grief': "mournful;grieving quietly | grieving, heartbroken;anguished;with aching grief | devastated grief, voice breaking, close to tears;heartbroken, fighting back tears",
 'guilt': "apologetic;sheepish | ashamed and guilty;remorseful;deeply apologetic | crushed by guilt and shame;tormented by remorse",
 'bitter': "cynical;jaded | bitter and resentful;embittered;with sour resentment | seething with bitter resentment;consumed by bitterness",
 'weary': "tired;a little worn | weary and resigned;exhausted;bone-tired | utterly exhausted;drained, at the end of my strength",
 'pain': "wincing;strained | strained, in pain;through gritted teeth, hurting | in agony, forcing the words out",
 'tender': "gentle;softly kind | tender and gentle;comforting;with intimate tenderness | deeply tender and comforting;with aching tenderness",
 'relief': "relieved;easing | with relief;breathing easier, relieved | overwhelmed with relief;flooded with relief",
 'hope': "hopeful;encouraged | hopeful;moved and hopeful;with quiet, rising hope | deeply moved, full of hope;stirred and inspired",
 'tense': "guarded;wary;cautious | tense and guarded;suspicious;on edge, watchful | extremely tense, on a knife edge;taut with tension",
 'dread': "uneasy;with a hint of foreboding | ominous, with foreboding;with growing dread;with uneasy foreboding | heavy with dread;gripped by dread",
 'cold': "cool;curt;aloof | cold and clipped;icy and controlled;frosty | icy, controlled hostility;with glacial contempt",
 'flat': "flat;matter-of-fact | flat and emotionless;toneless | completely numb and hollow",
}
G = {e: [s.split(';') for s in v.split(' | ')] for e, v in G.items()}

# The narrator colours a scene; the narrator does not become a character in it.
N = {
 'warm': 'warm, fond storytelling', 'joy': 'bright, cheerful storytelling', 'excite': 'lively, excited narration', 'triumph': 'triumphant, stirring narration',
 'playful': 'light, playful storytelling', 'wry': 'wry, amused storytelling;dryly humorous narration', 'smug': 'sly, knowing narration', 'sly': 'knowing, conspiratorial narration',
 'menace': 'menacing, sinister narration', 'anger': 'intense, hard-edged narration', 'annoy': 'dry, exasperated narration', 'disgust': 'disdainful narration',
 'command': 'commanding, forceful narration', 'resolve': 'steady, resolute narration', 'solemn': 'solemn, grave narration;weighty storytelling', 'awe': 'narration filled with wonder;marveling storytelling',
 'surprise': 'startled narration', 'curious': 'intrigued storytelling;curious narration', 'think': 'engaging, thoughtful storytelling;engaging storytelling;thoughtful narration', 'confuse': 'puzzled narration',
 'nervous': 'uneasy, anxious narration', 'fear': 'fearful, tense narration', 'urgent': 'urgent, fast-paced narration;breathless, driving narration', 'plead': 'earnest, pleading narration',
 'sad': 'sorrowful narration;melancholy storytelling', 'grief': 'mournful, grieving narration', 'guilt': 'regretful narration', 'bitter': 'bitter narration', 'weary': 'weary narration',
 'pain': 'strained, grim narration', 'tender': 'gentle, tender narration', 'relief': 'relieved narration', 'hope': 'hopeful, uplifting narration',
 'tense': 'tense, suspenseful narration;suspenseful storytelling', 'dread': 'ominous narration, low and foreboding;eerie, suspenseful storytelling;with growing foreboding, suspenseful narration', 'cold': 'cold, stark narration', 'flat': 'plain, level narration',
}

# arousal shift, valence shift, loudness dB at clear intensity
T = {'warm': (.02, .10, 0), 'joy': (.10, .16, .5), 'excite': (.15, .12, 1), 'triumph': (.14, .10, 1.5), 'playful': (.07, .12, 0), 'wry': (0, .04, 0),
 'smug': (.04, .02, 0), 'sly': (-.02, .02, -1), 'menace': (0, -.10, 0), 'anger': (.18, -.14, 2), 'annoy': (.08, -.08, .5), 'disgust': (.06, -.12, 0),
 'command': (.10, -.02, 1.5), 'resolve': (.07, 0, .5), 'solemn': (-.06, -.04, 0), 'awe': (.04, .08, 0), 'surprise': (.13, 0, 1), 'curious': (.04, .05, 0),
 'think': (-.02, 0, 0), 'confuse': (.03, -.04, 0), 'nervous': (.05, -.08, -.5), 'fear': (.14, -.12, .5), 'urgent': (.14, -.06, 1), 'plead': (.08, -.10, 0),
 'sad': (-.10, -.10, -1), 'grief': (-.05, -.14, -.5), 'guilt': (-.06, -.10, -1), 'bitter': (.04, -.10, 0), 'weary': (-.10, -.06, -1), 'pain': (.10, -.12, .5),
 'tender': (-.08, .06, -1.5), 'relief': (-.02, .10, -.5), 'hope': (.05, .10, 0), 'tense': (.04, -.06, 0), 'dread': (-.03, -.08, -.5), 'cold': (0, -.08, 0), 'flat': (-.08, -.04, -.5)}

MANNER = {
 'Kaladin': 'earnest', 'Dalinar': 'blunt and weighty', 'Shallan': 'quick-witted', 'Adolin': 'easygoing and charming',
 'Navani': 'regal and assured', 'Jasnah': 'precise and imperious', 'Syl': 'airy and whimsical', 'Venli': 'guarded',
 'Wit': 'theatrical and eloquent', 'Lift': 'brash and cheeky', 'Raboniel': 'cultured and unhurried', 'Stormfather': 'vast and grave',
 'Teft': 'gruff', 'Pattern': 'eager and literal', 'Taravangian': 'frail and kindly', 'Lirin': 'calm and precise', 'Moash': 'hard-edged',
 'Wyndle': 'fussy and prim', 'Rysn': 'earnest', 'Sadeas': 'silky and cultured', 'Eshonai': 'proud', 'Szeth': 'quiet and haunted',
 'Elhokar': 'impetuous', 'Rock': 'hearty', 'Mraize': 'smooth and predatory', 'Odium': 'intimate and immense', 'Rlain': 'patient and dignified',
 'Lopen': 'lively and joking', 'Gavilar': 'charismatic', 'Renarin': 'shy and hesitant', 'Amaram': 'polished', 'Leshwi': 'serene and stately',
 'Nale': 'cold and implacable', 'Sigzil': 'formal and careful', 'Azure': 'blunt', 'Fen': 'blunt and salty', 'Ulim': 'snide and slick',
 'Veil': 'streetwise and relaxed', 'Radiant': 'clipped and formal', 'Gaz': 'sneering', 'Zahel': 'grumpy', 'Ialai': 'languorous',
 'Sebarial': 'lazy drawl', 'Tvlakv': 'wheedling', 'Notum': 'pompous', 'Nightblood': 'chatty and innocent', 'Maya': 'forcing out each word',
 'The Pursuer': 'snarling', 'Kelek': 'jittery', 'Taln': 'hollow and ragged', 'The Sibling': 'wary', 'Honor': 'noble and weary',
}
TAG = {'laugh': '[laughs]', 'chuckle': '[chuckles]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[exhales]', 'scoff': '[scoffs]',
       'sob': '[sniffles]', 'cough': '[coughs]', 'groan': '[groans]'}
SCALE = {1: 0.55, 2: 1.0, 3: 1.5}
HOT = {'anger', 'excite', 'triumph', 'joy', 'urgent', 'fear', 'surprise', 'command', 'pain'}
# Moods in which a character's habitual colouring fits.
LIGHT = {'warm', 'playful', 'wry', 'curious', 'think', 'smug', 'sly', 'relief', 'hope'}
GRAVE = {'think', 'resolve', 'command', 'cold', 'solemn', 'tense', 'annoy', 'bitter', 'curious', 'wry'}
DARK = {'sly', 'menace', 'smug', 'cold', 'think', 'curious', 'wry', 'tense'}
WORN = {'nervous', 'weary', 'think', 'confuse', 'tense', 'sad', 'guilt', 'annoy', 'dread'}
FITS = {**{w: LIGHT for w in 'Shallan Adolin Syl Wit Lift Pattern Rock Lopen Nightblood Sebarial'.split()},
        **{w: DARK for w in 'Sadeas Mraize Odium Ulim Gaz Ialai Tvlakv Raboniel'.split()}, 'The Pursuer': DARK | {'anger', 'disgust', 'command'},
        **{w: WORN for w in 'Wyndle Renarin Kelek Szeth Taln Honor Taravangian'.split()}, 'The Sibling': WORN, 'Elhokar': WORN | GRAVE,
        'Maya': set(G), 'Nale': GRAVE | {'flat'}, 'Venli': GRAVE | WORN}
ALWAYS = {'Maya', 'Taln', 'Nale'}

def pick(L, h): return L[h % len(L)]

def style(e, k, m, narr=False, who='', h=0):
    if narr:
        s = pick(N[e].split(';'), h)
        if k == 1: s = 'engaging storytelling, ' + pick(G[e][0], h)
        elif k == 3: s = pick(G[e][1 if e in HOT or e in ('grief', 'plead', 'bitter', 'nervous') else 2], h) + ', dramatic narration'
    else: s = pick(G[e][(min(k, 2) if 'whisper' in m else k) - 1], h)
    extra = []
    if 'whisper' in m: extra.append('hushed' if narr else 'whispering')
    elif 'shout' in m: extra.append('forceful' if narr else 'calling out loudly')
    elif 'loud' in m: extra.append('raised voice')
    elif 'soft' in m: extra.append('softly')
    if 'thought' in m and not narr: extra.append('inner thought, quietly to oneself')
    if 'fast' in m: extra.append('quickly')
    if 'slow' in m: extra.append('slowly')
    if who in MANNER and k < 3 and not extra and e in FITS.get(who, GRAVE) and (who in ALWAYS or (h >> 5) % 3 == 0): extra.append(MANNER[who])
    return ', '.join([s] + extra)

def prompt(text, d, who='', care=False, take=0, mode='', form='tag', plain=False):
    """mode '': full direction; 'again': another wording; 'soft': gentler; 'hard': stronger; 'last': plain."""
    e, k, m = d['e'], d['k'], set(d.get('m', [])); narr = who.startswith('Narrator')
    h = zlib.crc32(f'{text}{take}'.encode()); t = text
    if mode == 'last': return t
    if care and e in ('grief', 'sad', 'guilt', 'weary', 'pain'): k = min(k, 2)
    if mode == 'soft':
        if narr or e not in TEMPER: k = max(1, k - 1)
        m = m & {'whisper', 'shout', 'soft', 'thought'}
        if 'shout' in m: m = (m - {'shout'}) | {'loud'}; k = min(k, 2)
        if 'whisper' in m: m = (m - {'whisper'}) | {'soft'}; k = min(k, 2)
    if mode == 'hard' and (narr or e not in TEMPER) and not (care and e in ('grief', 'sad', 'guilt', 'weary', 'pain')): k = min(3, k + 1)
    if mode in ('', 'hard'):
        w = d.get('emph')
        if w and not narr and len(w) > 2:
            t = re.sub(r"(?<![\w'])" + re.escape(w) + r"(?![\w'])", lambda q: f'<emphasis>{q[0]}</emphasis>', t, count=1)
    v = d.get('v')
    if v and not narr and mode in ('', 'hard', 'soft'):
        name, _, at = v.partition('@')
        if not (care and name in ('sob', 'groan')) and name in TAG:
            t = f'{t} {TAG[name]}' if at == 'end' else f'{TAG[name]} {t}'
    s = style(e, k, m, narr, who if mode == '' else '', h)
    if plain: s = style(e, min(k, 2), m - {'whisper'}, narr, who if mode == '' else '', h)
    return f'Direction: {s}. Line: {t}' if form == 'note' else f'[{s}] {t}'

# Where directed takes of each emotion land, relative to the reference clip (measured, then tempered).
EMP = {'warm': (0.1, -0.06), 'joy': (0.28, -0.01), 'excite': (0.31, -0.11), 'triumph': (0.29, -0.15), 'playful': (0.23, -0.01), 'wry': (0.14, 0.01), 'smug': (0.19, -0.14), 'sly': (0.04, -0.05), 'menace': (0.07, -0.21), 'anger': (0.39, -0.36), 'annoy': (0.34, -0.23), 'disgust': (0.3, -0.25), 'command': (0.27, -0.09), 'resolve': (0.2, -0.16), 'solemn': (0.08, -0.08), 'awe': (0.15, -0.14), 'surprise': (0.25, -0.16), 'curious': (0.15, -0.08), 'think': (0.04, -0.06), 'confuse': (0.15, -0.2), 'nervous': (0.09, -0.14), 'fear': (0.26, -0.24), 'urgent': (0.33, -0.15), 'plead': (0.27, -0.25), 'sad': (-0.06, -0.17), 'grief': (0.08, -0.25), 'guilt': (0.0, -0.24), 'bitter': (0.29, -0.19), 'weary': (-0.06, -0.2), 'pain': (0.25, -0.22), 'tender': (-0.04, -0.11), 'relief': (0.08, -0.01), 'hope': (0.11, -0.03), 'tense': (0.16, -0.16), 'dread': (0.1, -0.17), 'cold': (0.12, -0.14), 'flat': (-0.04, -0.16)}

# How much of the direction to follow for emotions the model tends to overplay.
TEMPER = {'anger': .6, 'excite': .6, 'urgent': .7, 'triumph': .7, 'fear': .7}

def strength(d, who='', mode=''):
    """Weight of the directed prompt against a plain one; 1 means undiluted."""
    e, k, m = d['e'], d['k'], set(d.get('m', []))
    if who.startswith('Narrator') or mode == 'last': return 1.0
    if 'whisper' in m: return {'soft': 1.0, 'hard': .7}.get(mode, .55)
    if 'shout' in m: return {'soft': .6, 'hard': .85}.get(mode, .7)
    w = TEMPER.get(e, 1.0)
    if w < 1: w = {1: w - .1, 2: w, 3: min(1, w + .1)}[k]
    if mode == 'soft': w = max(.4, w * .7) if w < 1 else .6
    if mode == 'hard': w = min(1.0, w + .25)
    return round(w, 2)

def anchor(text, d, who='', care=False, take=0, mode=''):
    """The prompt a tempered take is blended with: the bare line, or for a whisper the same direction spoken aloud."""
    d = {k: v for k, v in d.items() if k != 'emph'}
    if 'whisper' in d.get('m', []) and mode != 'soft': return prompt(text, d, who, care, take, mode, plain=True)
    return re.sub(r'^\[[^\]]*\] ', '', prompt(text, d, '', care, mode='again' if mode == 'again' else ''))

def target(d, narr=False):
    e, k, m = d['e'], d['k'], set(d.get('m', [])); a, v = EMP[e]; s = SCALE[k] * (0.75 if narr else 1)
    a = 0.06 + (a - 0.06) * s; v = -0.08 + (v + 0.08) * s; db = T[e][2] * SCALE[k] * (0.6 if narr else 1)
    if 'shout' in m: a += 0.12; db += 2
    if 'loud' in m: a += 0.06; db += 1.2
    if 'whisper' in m: a -= 0.05; db -= 3
    if 'soft' in m: a -= 0.05; db -= 2
    if 'thought' in m: a -= 0.04; db -= 1.5
    if 'fast' in m: a += 0.04
    hot = 'shout' in m or 'loud' in m or (k == 3 and e in HOT | {'grief', 'plead', 'nervous', 'dread', 'guilt'}) or e in ('grief', 'pain') or bool(d.get('v'))
    top = 0.98 if 'shout' in m or (k == 3 and not narr) else 0.9 if k == 3 or 'loud' in m or (e in HOT and not narr) else 0.84
    return dict(a=round(a, 3), v=round(v, 3), db=round(db, 1), hot=hot, top=top, **({'shout': 1} if 'shout' in m and not narr else {}), **({'hush': 1} if 'whisper' in m else {}))

def expect(text, d):
    m = set(d.get('m', [])); x = 0.3 + len(text) / 12.5
    if 'slow' in m: x *= 1.15
    if 'fast' in m: x *= 0.9
    if 'whisper' in m: x *= 1.1
    if d.get('v'): x += 0.8
    return round(x, 2)
