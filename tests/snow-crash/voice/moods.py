"""How directions become instructions for the voice model.

Each line of direction.txt reads `<chapter.beat.line> <direction>`. A direction
is free text, or a one-character code from MOODS optionally followed by more.
  `A / B`    turns to B at the last sentence; `A /3/ B` from the third sentence.
  `{sighs}`  puts a sound before the words.
  `*word*`   stresses that word.
Every direction falls into a family, which sets the feeling used to choose
between takes and a plainer wording for a later take.
"""
import re, zlib

MOODS = {
 'n': 'natural and engaged', 'i': 'lively, informative storytelling', 'w': 'wry and amused', 'j': 'joking playfully, with a grin',
 's': 'sarcastic and dry', 'd': 'deadpan, dry humor', 'c': 'cocky and confident', 'k': 'smug and self-satisfied',
 'a': 'angry', 'A': 'furious, shouting', 'U': 'shouting urgently', 'x': 'annoyed and exasperated', 'o': 'cold contempt, scornful',
 'u': 'urgent and tense', 'p': 'panicked and frightened', 'f': 'nervous and anxious', 'e': 'uneasy and wary',
 'q': 'curious', 'Q': 'suspicious and probing', 'z': 'surprised', 'Z': 'shocked disbelief',
 'r': 'sudden realization', 't': 'thoughtful, musing', 'h': 'hushed and secretive', 'm': 'menacing',
 'g': 'grim and grave', 'O': 'ominous and suspenseful', 'D': 'dramatic and intense', 'b': 'brisk and businesslike',
 'l': 'calm and reassuring', 'L': 'laid-back and casual', 'F': 'firm and commanding', 'P': 'polite and courteous',
 'y': 'warm and kind', 'Y': 'tender and gentle', 'v': 'wistful and nostalgic', 'S': 'sad and sorrowful', 'T': 'weary and tired',
 'R': 'relieved', 'E': 'excited and enthusiastic', 'V': 'triumphant and exhilarated', 'G': 'awestruck, full of wonder',
 'I': 'indignant, protesting', 'B': 'defiant', 'M': 'mocking and taunting', 'H': 'earnest and sincere', 'K': 'skeptical',
 'C': 'confused and puzzled', 'N': 'focused and determined', 'J': 'sheepish and embarrassed', 'X': 'cheesy, over-the-top announcer',
 'W': 'pleading and worried', '1': 'flat, emotionless monotone', '2': 'chanting in a trance', '3': 'blissful and dreamy',
 '4': 'conspiratorial and intriguing', '5': 'officious and stiff', '6': 'dismissive and offhand', '7': 'impressed and admiring',
 '8': 'apologetic', '9': 'in pain, strained', '0': 'scholarly, explaining patiently',
}

# Other ways of saying the commonest codes, so that narration keeps moving.
VARY = {
 'w': ['wry and amused', 'dryly amused storytelling', 'sardonic, savoring the irony', 'wry, with a knowing smile', 'arch and amused'],
 'g': ['grim and grave', 'somber and weighty', 'grave, low and steady', 'bleak and serious'],
 'O': ['ominous and suspenseful', 'foreboding, building dread', 'low and ominous', 'tense and suspenseful'],
 'i': ['lively, informative storytelling', 'engaging storyteller, brisk and clear', 'vivid and informative', 'crisp, engaging narration'],
 '4': ['conspiratorial and intriguing', 'leaning in, intriguing', 'low and intriguing, sharing a secret'],
 'D': ['dramatic and intense', 'gripping, high-stakes narration', 'fast and dramatic'],
 'd': ['deadpan, dry humor', 'bone-dry deadpan'],
 'b': ['brisk and businesslike', 'quick and crisp'],
}

# family: (plain wording, arousal shift, valence shift, emotions expected, emotions out of place, keywords)
# Shifts are relative to the speaker's usual delivery.
FAMILIES = {
 'flat': ('flat and emotionless', -0.08, -0.05, 'neutral', 'happy angry', r'monotone|robotic|emotionless|\bdull\b|hollow|blank'),
 'rage': ('furious, shouting in anger', 0.28, -0.2, 'angry', '', r'furious|\brage\b|scream|explosive'),
 'shout': ('shouting urgently', 0.25, -0.05, 'angry surprised', 'sad', r'shout|yell|calling out loudly|bellow'),
 'fear': ('frightened and panicked', 0.2, -0.2, 'fearful surprised angry', 'happy', r'panic|frighten|terrif|frantic|scared|fearful|flustered'),
 'anger': ('angry and forceful', 0.18, -0.2, 'angry disgusted', 'happy', r'angr|fury|outrag|indignant(?!, complain)|protest|seething|harsh|fierce|offended|bitter, controlled'),
 'joy': ('joyful and excited', 0.18, 0.2, 'happy', 'sad', r'excit|enthusias|triumph|exhilarat|joy|delight|gleeful|elated|cheer|perky|boisterous|hyped|upbeat|rousing|thrill|rapping'),
 'show': ('over-the-top cheesy announcer', 0.2, 0.2, 'happy', 'sad', r'cheesy|announcer|commercial|flashy'),
 'shock': ('shocked and astonished', 0.15, -0.05, 'surprised fearful', 'happy', r'shock|astonish|stunned|startl|surpris|incredul|horrif|alarm|sudden(?! re)'),
 'urgent': ('urgent and pressing', 0.15, -0.1, 'angry fearful', '', r'urgent|\btense|breathless|driving|feverish'),
 'sad': ('sad and heavy-hearted', -0.15, -0.2, 'sad', 'happy', r'\bsad|sorrow|grief|heartbrok|mourn|regret|deflated|disappoint|glum|pity'),
 'weary': ('weary and tired', -0.12, -0.1, 'sad', 'happy', r'weary|tired|sigh|groan|resign|bored|drowsy|dazed|distant|grudging|exhaust|worn out|sleepy'),
 'pain': ('in pain, straining', 0.05, -0.2, 'sad fearful angry', 'happy', r'in pain|pained|strained|struggl'),
 'hush': ('hushed and secretive', -0.12, 0, '', '', r'hush|whisper|secret|under (his|her) breath|murmur'),
 'tender': ('tender and gentle', -0.1, 0.1, 'happy sad', 'angry', r'tender|gentle|confiding|soft|intimate|compassion|touched'),
 'dream': ('dreamy and serene', -0.08, 0.2, 'happy', 'angry', r'dream|bliss|trance|chant|incantation|serene'),
 'wistful': ('wistful and reflective', -0.1, 0, 'sad', 'angry', r'wistful|nostalg|bittersweet|reflect|faded'),
 'menace': ('cold and menacing', 0, -0.2, 'angry disgusted', 'happy', r'menac|threat|tempting|sinister|chilling|icy|cruel|dangerous|\bcold\b|vengeful'),
 'dread': ('ominous and suspenseful', -0.03, -0.15, 'fearful sad', 'happy', r'ominous|suspense|eerie|spooky|dread|myster|cryptic|atmospheric'),
 'grave': ('grave and serious', -0.03, -0.15, 'sad', 'happy', r'warning|grim|grave|solemn|bleak|sober|serious|gritty|final|reciting'),
 'worry': ('nervous and worried', 0.05, -0.15, 'fearful sad', 'happy', r'nervous|anxious|worr|uneasy|wary|plead|desperate|hesitant|shaken|cautious|guarded|evasive|meek|timid|concern|dismay|deferential|gulp|scrambl|dawning fear'),
 'annoy': ('annoyed and exasperated', 0.1, -0.15, 'angry disgusted', '', r'annoy|exasperat|irritat|impatient|grumbl|complain|whin|cranky|sour|disgust|distaste|bitter|curt|defensive|frustrat|snap'),
 'scorn': ('scornful and dismissive', 0.03, -0.12, 'disgusted angry', '', r'scorn|contempt|condescend|dismiss|unimpressed|scoff|cynic|disapprov|offhand|brushing'),
 'mock': ('mocking and taunting', 0.1, 0, 'happy disgusted', 'sad', r'(?<!self-)mock(ing|ery)|taunt|gloat|sneer'),
 'joke': ('joking playfully, clearly amused', 0.1, 0.18, 'happy', 'sad angry', r'jok|playful|teas|cheeky|laugh|chuckl|\bgrin|whimsic|mischie|banter|self-mock|comeback|mock (complaint|offended|surprise)'),
 'wry': ('wry and dryly amused', 0.02, 0.1, 'happy', '', r'wry|amus|satir|iron|smirk|knowing|rueful|sarcas|sly|schem|oily|falsely|\barch\b|sardonic'),
 'deadpan': ('deadpan and understated', -0.05, 0, 'neutral', '', r'deadpan|\bflat(ly)?\b|\bdry\b|understat|matter-of-fact|indifferent|shrug|\bplain\b|laconic|unmoved|unflappable|clinical'),
 'cocky': ('cocky and confident', 0.1, 0.1, 'happy', 'sad', r'cocky|smug|brag|swagger|self-satisf|proud|pride|showing off|bossy|arrogan|grand|confiden|satisf|gloat|possessive|greedy|puff|pumped|name-drop'),
 'drama': ('dramatic and intense', 0.12, -0.05, '', '', r'dramat|intense|epic|vivid|climax|soaring|reveal|building|passionate|inspired|fervent'),
 'awe': ('awestruck and full of wonder', 0.03, 0.1, 'surprised happy', 'angry', r'awe|wond|amaz|overwhelm|sweeping'),
 'command': ('firm and commanding', 0.1, -0.05, '', 'sad', r'(?<!quiet )command|firm|stern|defian|stubborn|determin|resolute|decisive|forceful|demand|insist|blunt|focused|pointed|deliberate|controlled|ordering|order|orders|summons|resolv|convict|no argument'),
 'warm': ('warm and kind', 0, 0.15, 'happy', 'angry disgusted', r'warm|kind|fond|reassur|relie|gracious|generous|grateful|sympath|friendly|approv|pleased|content|hopeful|hospit|touched|appreciat|forgiving'),
 'admire': ('impressed and admiring', 0.08, 0.15, 'happy surprised', 'sad', r'impress|admir'),
 'curious': ('curious and intrigued', 0.03, 0.03, '', '', r'curious|baffled|question|intrigu|conspirat|probing|suspic|skeptic|doubt|puzzl|confus|recogn'),
 'realize': ('sudden realization', 0.1, 0, 'surprised', '', r'realiz|alert|piecing'),
 'sheepish': ('sheepish and awkward', -0.03, -0.05, '', '', r'sheepish|embarrass|apolog|awkward|chagrin|conced'),
 'casual': ('relaxed and casual', -0.03, 0.05, '', 'angry', r'laid-back|casual|breezy|relax|calm|folksy|rambl|careless|easy'),
 'brisk': ('brisk and businesslike', 0.05, 0, '', '', r'brisk|business|quick|hurried|rapid|\bfast|eager|clipped|officious|stiff|haggl|salesman|pushy'),
 'think': ('thoughtful and musing', -0.03, 0, '', 'angry', r'thought|mus|philosoph|consider|measured|calculat|analyt|steady|mull|connecting|guess|patient'),
 'tell': ('engaged and expressive', 0.03, 0.05, '', '', r'.'),
}
CODE = {'n': 'tell', 'i': 'tell', '0': 'tell', 'P': 'tell', 'H': 'tell', 'w': 'wry', 'j': 'joke', 's': 'wry', 'd': 'deadpan', 'c': 'cocky', 'k': 'cocky',
        'a': 'anger', 'A': 'rage', 'U': 'shout', 'x': 'annoy', 'o': 'scorn', 'u': 'urgent', 'p': 'fear', 'f': 'worry', 'e': 'worry', 'q': 'curious',
        'Q': 'curious', 'z': 'shock', 'Z': 'shock', 'r': 'realize', 't': 'think', 'h': 'hush', 'm': 'menace', 'g': 'grave', 'O': 'dread', 'D': 'drama',
        'b': 'brisk', 'l': 'warm', 'L': 'casual', 'F': 'command', 'y': 'warm', 'Y': 'tender', 'v': 'wistful', 'S': 'sad', 'T': 'weary', 'R': 'warm',
        'E': 'joy', 'V': 'joy', 'G': 'awe', 'I': 'anger', 'B': 'command', 'M': 'mock', 'K': 'curious', 'C': 'curious', 'N': 'command', 'J': 'sheepish',
        'X': 'show', 'W': 'worry', '1': 'flat', '2': 'dream', '3': 'dream', '4': 'curious', '5': 'brisk', '6': 'scorn', '7': 'admire', '8': 'sheepish', '9': 'pain'}
STRONG = {'rage', 'shout', 'fear', 'anger', 'joy', 'show', 'shock', 'sad', 'urgent', 'joke', 'pain', 'mock'}
HOT = {'rage', 'shout', 'fear', 'anger', 'shock', 'joy', 'show', 'pain'}
FIRST = ('flat', 'rage', 'shout', 'show', 'fear', 'menace', 'dream', 'mock', 'hush')


def family(text):
    text = text.lower().replace('narration', '')
    hits = {f: m.start() for f, v in FAMILIES.items() if f != 'tell' and (m := re.search(v[5], text))}
    if 'deadpan' in hits and len(hits) > 1 and not re.match(r'(utterly |perfectly |unflappable |unmoved )?deadpan', text) and not (set(hits) <= {'deadpan', 'cocky', 'command', 'weary', 'brisk', 'casual', 'think', 'curious'}): del hits['deadpan']
    if not hits:
        for f, kw in LOOSE:
            if re.search(kw, text): return f
        return 'tell'
    for f in FIRST:
        if f in hits: return f
    return min(hits, key=hits.get)  # the leading word decides


# Words that only decide when nothing clearer is present.
LOOSE = [('wry', r'ironic|understat'), ('curious', r'intrigu|interest'), ('command', r'direct|insist|instruction'), ('warm', r'encourag|helpful|coax'),
         ('think', r'speculat|observ'), ('brisk', r'brief|report|summary|factual|formal'), ('dread', r'chilling|unsettling|meaningful'), ('annoy', r'clipp'),
         ('casual', r'easy|unbothered|light'), ('cocky', r'enjoying|upper hand'), ('grave', r'heavy|solemn|confession|admission'), ('joy', r'bursting'),
         ('awe', r'soaring|sweeping'), ('sad', r'miserable|heavy-heart'), ('hush', r'quiet|low voice|to (him|her)self')]


def expand(s, key=''):
    """One direction -> (wording, family)."""
    s = s.strip()
    m = re.match(r'^(\S)(?:,\s*(.*))?$', s)
    if not m: return s, family(s)
    code, extra = m.group(1), m.group(2)
    f = CODE[code]
    base = MOODS[code]
    if not extra and code in VARY: base = VARY[code][zlib.crc32(key.encode()) % len(VARY[code])]
    if extra:
        g = family(extra)
        if (g in ('rage', 'shout', 'fear', 'hush', 'flat', 'show', 'menace') and f not in ('rage', 'shout', 'fear', 'hush')) or (f in PLAIN and g != 'tell'): f = g
        if extra in base: extra = None
    return base + (', ' + extra if extra else ''), f


PLAIN = ('tell', 'think', 'curious', 'casual', 'brisk')


def parse(s, key=''):
    """-> {'parts': [(from sentence, wording, family)], 'sound': tag, 'stress': [words]}"""
    stress = re.findall(r'\*([^*]+)\*', s)
    s = re.sub(r'\s*\*[^*]+\*', '', s).strip()
    sound = None
    m = re.match(r'^\{([^}]+)\}\s*', s)
    if m: sound, s = m.group(1), s[m.end():]
    bits = re.split(r'\s+/(\d*)/?\s+', s)  # [text, number or '', text, ...]
    parts = []
    for i in range(0, len(bits), 2):
        at = 1 if not i else int(bits[i - 1]) if bits[i - 1] else -1
        parts.append((at, *expand(bits[i], key)))
    return {'parts': parts, 'sound': sound, 'stress': stress}


def lead(d):
    """The family that best describes the whole line: its strongest turn."""
    fams = [p[2] for p in d['parts']]
    return next((f for f in fams if f in STRONG), fams[0])


def sentences(t):
    out = []
    for p in re.split(r'(?:(?<=[.!?])|(?<=[.!?]"))\s+(?=[A-Z"\'])', t):
        if out and re.search(r'(?:(?<![A-Z]\.)\b[A-Z]|a\.m)\.$', out[-1]): out[-1] += ' ' + p
        else: out.append(p)
    return out


def cues(d, n):
    """Sentence index -> (wording, family)."""
    cue = {}
    for at, words, fam in d['parts']:
        k = n - 1 if at < 0 else min(n - 1, at - 1)
        cue[k] = (words, fam) if k not in cue else (cue[k][0] + ', then ' + words, cue[k][1])
    return cue


# Added to a first take so that the feeling is unmistakable.
ANCHOR = {'rage': 'losing control', 'shout': 'loud and forceful', 'fear': 'breathless and afraid', 'anger': 'heated', 'joy': 'high energy',
          'show': 'big and overexcited', 'shock': 'caught off guard', 'urgent': 'fast and pressing', 'sad': 'voice breaking slightly', 'joke': 'clearly amused',
          'pain': 'wincing', 'mock': 'with relish', 'weary': 'drained', 'drama': 'gripping', 'annoy': 'fed up', 'worry': 'on edge'}


def perform(d, text, manner='', narr=False, plain=False, lift=False):
    """The script handed to the voice model."""
    S = sentences(text)
    if not plain:
        for w in d['stress']:
            for i, s in enumerate(S):
                if re.search(rf'\b{w}\b', s): S[i] = re.sub(rf'\b{w}\b', f'<emphasis>{w}</emphasis>', s, count=1); break
    cue = {}
    for k, (words, fam) in cues(d, len(S)).items():
        if plain: words = FAMILIES[fam][0]
        elif lift and fam in ANCHOR and ANCHOR[fam] not in words: words += ', ' + ANCHOR[fam]
        elif fam in PLAIN and manner and not narr and len(words.split()) <= 4 and not set(re.findall(r'\w{4,}', manner)) & set(re.findall(r'\w{4,}', words)): words += ', ' + manner
        if narr and not re.search('narrat|storytell|announcer|commercial|robotic', words): words = 'narrating, ' + words
        cue[k] = words
    out = []
    for i, s in enumerate(S):
        if i in cue: out.append(f'[{cue[i]}]')
        if i == 0 and d['sound'] and not plain: out.append(f"[{d['sound']}]")
        out.append(s)
    return ' '.join(out)
