"""Directs every line for Fish Audio Drama 3 and says what a good take should measure.

A direction is built from the line's mood (js/core/moods.js), the speaker's manner, the
chapter it falls in, whether it is narration, and the shape of the words themselves.
notes.txt may hold a hand-written note for any line: `key | note`.
"""
import os, re, zlib
from collections import namedtuple
from say import parts, seconds

HERE = os.path.dirname(os.path.abspath(__file__))

# say, alt, mild: first reading, another way in, and a steadier one. aro, val: shift from the voice at rest.
# emo, avoid: emotions the listener should and should not hear. kind: hot, wide, soft, flat or ''.
# pace: expected length. db: level in the mix. lvl: 0..3, how much acting the line carries.
M = namedtuple('M', 'say alt mild aro val emo avoid kind pace db lvl')
H, A, S, F, U, D = 'happy', 'angry', 'sad', 'fearful', 'surprised', 'disgusted'

MOODS = {
    'calm': M('relaxed, natural conversation', 'easy and conversational', 'calm and natural', 0, 0, [], [A, F], '', 1.0, 0, 0),
    'warm': M('warm and affectionate', 'fond warmth, smiling', 'warm and friendly', .03, .09, [H], [A, D], '', 1.0, 0, 1),
    'tender': M('soft, tender and loving', 'gentle, heartfelt tenderness', 'gentle and kind', -.07, .05, [], [A, D], '', 1.08, -1.5, 1),
    'joy': M('delighted and elated', 'excited and delighted', 'cheerful and pleased', .18, .13, [H], [S, A], 'hot', .95, 1.5, 3),
    'amused': M('genuinely amused, a laugh in the voice', 'half laughing, tickled', 'amused, with a smile', .1, .12, [H], [S, A], '', 1.0, .5, 2),
    'wry': M('wry, dry amusement', 'sardonic, knowing irony', 'dry and amused', .02, .05, [], [S], '', 1.0, 0, 1),
    'smug': M('smug and self-satisfied', 'smug condescension, savouring it', 'pleased with yourself', .04, .05, [], [S, F], '', 1.03, 0, 1),
    'playful': M('playful and teasing', 'cheeky, mischievous fun', 'light and playful', .12, .11, [H], [S, A], '', .97, 1, 2),
    'hopeful': M('hopeful, gently optimistic', 'hopeful, voice lifting', 'quietly hopeful', .05, .07, [H], [A, D], '', 1.0, .5, 1),
    'relieved': M('relieved, letting out a breath', 'washed with relief', 'relieved', 0, .07, [H], [A], '', 1.03, 0, 1),
    'awe': M('hushed awe and wonder', 'awestruck, marvelling', 'wondering', .03, .05, [U], [A, D], '', 1.08, 0, 1),
    'surprise': M('surprised, caught off guard', 'startled and astonished', 'taken aback', .15, 0, [U], [], 'wide', 1.0, 1, 2),
    'curious': M('curious and interested', 'intrigued, probing', 'curious', .05, .02, [], [A, S], '', 1.0, 0, 1),
    'earnest': M('earnest and sincere', 'heartfelt, meaning every word', 'sincere', .06, 0, [], [D], '', 1.0, .5, 1),
    'firm': M('firm and resolute', 'firm, brooking no argument', 'firm and steady', .08, -.03, [], [F, S], '', 1.0, 1, 1),
    'stern': M('stern and severe', 'stern, hard authority', 'stern', .1, -.07, [A], [H], '', 1.02, 1, 1),
    'defiant': M('defiant and unyielding', 'fierce, indignant defiance', 'determined and defiant', .15, -.06, [A], [S], 'hot', .98, 1.5, 2),
    'proud': M('proud and confident', 'swaggering pride', 'quietly proud', .1, .06, [H], [S, F], '', 1.0, 1, 1),
    'cold': M('cold and controlled', 'icy, clipped and hard', 'cool and detached', -.02, -.08, [], [H], '', 1.04, 0, 1),
    'menace': M('low, quiet menace', 'soft, sinister threat', 'low and threatening', .02, -.1, [A], [H, S], '', 1.06, 0, 2),
    'contempt': M('dripping with contempt', 'sneering, scornful disdain', 'dismissive and scornful', .08, -.09, [D, A], [S], '', 1.0, .5, 2),
    'bitter': M('bitter and resentful', 'seething bitterness', 'resentful', .03, -.1, [A, D], [H], '', 1.02, 0, 1),
    'irritated': M('irritated and impatient', 'annoyed, clipped and curt', 'curt and annoyed', .13, -.08, [A, D], [H], 'wide', .96, 1, 2),
    'angry': M('angry, low and forceful', 'angry, through gritted teeth', 'angry but controlled', .2, -.11, [A], [H, S], 'hot', .95, 2.5, 3),
    'furious': M('furious, hard and forceful', 'seething fury, through gritted teeth', 'angry and forceful', .26, -.13, [A], [H, S], 'hot', .93, 3.5, 3),
    'urgent': M('urgent and pressing', 'hurried, urgent insistence', 'brisk and insistent', .17, -.05, [], [S], 'hot', .9, 1.5, 2),
    'anxious': M('anxious and worried', 'nervous and jittery', 'uneasy', .1, -.07, [F], [H], '', .97, 0, 1),
    'fear': M('frightened, voice shaking', 'scared and breathless', 'nervous and fearful', .17, -.11, [F], [H], 'hot', .96, 1, 3),
    'panic': M('panicking, hurried and breathless', 'frantic and alarmed', 'frightened and hurried', .24, -.12, [F], [H], 'hot', .88, 2.5, 3),
    'pleading': M('pleading, imploring', 'begging earnestly', 'earnest and imploring', .12, -.09, [S, F], [H], 'wide', 1.0, .5, 2),
    'sad': M('heavy with sadness', 'sorrowful and downcast', 'subdued and sad', -.08, -.11, [S], [H], '', 1.08, -1.5, 2),
    'grief': M('grief-stricken, close to tears', 'heartbroken, voice breaking', 'deeply sad', -.03, -.13, [S], [H], 'wide', 1.12, -.5, 3),
    'weary': M('weary and tired', 'exhausted, drained', 'tired', -.1, -.06, [S], [H], '', 1.08, -1.5, 1),
    'wistful': M('wistful and nostalgic', 'wistful, fond regret', 'reflective', -.06, -.02, [], [A], '', 1.07, -1, 1),
    'guilty': M('guilty and ashamed', 'heavy with guilt and regret', 'ashamed', -.05, -.09, [S], [H], '', 1.05, -1, 1),
    'pain': M('strained, in pain', 'wincing, through gritted teeth', 'strained and hurt', .12, -.11, [S, F], [H], 'wide', 1.08, .5, 3),
    'solemn': M('solemn and grave', 'slow, solemn and weighty', 'serious', -.05, -.06, [], [H], '', 1.08, 0, 1),
    'tense': M('tense and on edge', 'taut, guarded tension', 'wary', .08, -.07, [], [H], '', 1.0, 0, 1),
    'whisper': M('whispering, barely audible', 'hushed, secretive whisper', 'hushed and quiet', -.08, 0, [], [], 'soft', 1.05, -4, 1),
    'flat': M('flat and emotionless', 'hollow, toneless', 'flat', -.07, -.04, [], [H, A], 'flat', 1.03, -.5, 0),
    'manic': M('manic and giddy, words tumbling out fast', 'wired and excitable, talking fast', 'fast and excitable', .22, .06, [H, U], [S], 'hot', .85, 1.5, 3),
    'bored': M('bored and uninterested', 'tedious boredom, drawling', 'unenthused', -.1, -.04, [], [A, F], 'flat', 1.06, -.5, 1),
    'disgust': M('revolted, disgusted', 'utter revulsion', 'distasteful', .08, -.11, [D], [H], '', 1.03, .5, 2),
    'drunk': M('drunk, slurring and loose', 'tipsy, rambling and slurred', 'loose and tipsy', .03, .03, [], [], 'wide', 1.12, .5, 2),
    'dazed': M('dazed and woozy, drifting', 'groggy, far away', 'slow and hazy', -.1, -.02, [], [A], '', 1.15, -1, 1),
    'shout': M('raised voice, projecting to be heard', 'calling out firmly', 'firm, clear and projected', .16, 0, [], [S], 'hot', .97, 3, 2),
    'sly': M('sly and conspiratorial', 'sly, insinuating', 'knowing', .01, .02, [], [S], '', 1.03, -.5, 1),
    'deadpan': M('bone-dry deadpan', 'flat, deadpan comic timing', 'dry and flat', -.05, 0, [], [A, F], 'flat', 1.02, 0, 1),
    'showman': M('cheesy showman patter', 'theatrical, upbeat presenter', 'upbeat presenter', .18, .1, [H], [S, F], 'hot', .97, 1.5, 2),
    'breathless': M('out of breath, panting', 'breathless and gasping from running', 'hurried and breathless', .18, -.03, [], [], 'hot', 1.0, 1, 2),
    'embarrassed': M('embarrassed and awkward', 'cringing, sheepish', 'awkward', .04, -.05, [], [A], '', 1.02, -.5, 1),
    'confused': M('confused and puzzled', 'utterly baffled', 'puzzled', .04, -.03, [U], [], '', 1.04, 0, 1),
    'desperate': M('desperate and strained', 'urgent desperation', 'distressed and pleading', .18, -.12, [F, S], [H], 'hot', .95, 1.5, 3),
    'smile': M('smiling warmly', 'beaming, cheerful', 'friendly', .07, .11, [H], [A, S], '', 1.0, .5, 1),
}

# The colour each character brings to an ordinary line.
MANNER = {
    'renton': 'quick and dry', 'spud': 'soft and eager', 'sickboy': 'smooth and vain', 'begbie': 'hard-edged',
    'tommy': 'open and good-natured', 'swanney': 'oily and unctuous', 'allison': 'tired and guarded', 'mikey': 'wheedling',
    'gav': 'chatty and blunt', 'lizzy': 'sharp', 'gail': 'brisk', 'mum': 'motherly', 'dad': 'gruff', 'mrsmurphy': 'quiet and worn',
    'mrshouston': 'prim and fussy', 'mrhouston': 'hearty', 'panel1': 'fussy and formal', 'panel2': 'dry and sceptical', 'panel3': 'prim and polite',
    'sheriff': 'grave and authoritative', 'doctor': 'calm and clinical', 'host': 'like a cheesy game-show host', 'caller': 'like a bingo caller',
    'boss': 'brash', 'andreas': 'guarded and polite', 'buyer': 'unflappable, quietly amused', 'man2': 'heavy and gruff',
    'man3': 'cocky', 'woman2': 'no-nonsense', 'oldman': 'frail and elderly', 'oldwoman': 'frail and elderly', 'guard': 'gruff', 'cop': 'official',
    'tourist': 'friendly and naive',
}
# Where a character plays a mood their own way.
OWN = {
    ('begbie', 'calm'): 'clipped, with an edge of threat', ('begbie', 'amused'): 'harsh, barking amusement', ('begbie', 'joy'): 'triumphant, rough glee',
    ('begbie', 'proud'): 'boastful hard-man swagger', ('begbie', 'menace'): 'quiet, terrifying menace', ('begbie', 'warm'): 'gruff, overbearing camaraderie',
    ('begbie', 'furious'): 'furious, hard and aggressive', ('begbie', 'angry'): 'hard, aggressive anger', ('begbie', 'playful'): 'rough, needling banter',
    ('spud', 'calm'): 'soft, rambling and eager', ('spud', 'manic'): 'giddy, excitable babbling, talking fast', ('spud', 'anxious'): 'nervous, apologetic rambling',
    ('spud', 'earnest'): 'sweet, wide-eyed sincerity', ('spud', 'joy'): 'giddy, childlike delight', ('spud', 'embarrassed'): 'sheepish, mumbling apology',
    ('sickboy', 'calm'): 'smooth, languid self-assurance', ('sickboy', 'smug'): 'silky, insufferable smugness', ('sickboy', 'contempt'): 'silky, withering contempt',
    ('sickboy', 'proud'): 'preening, theatrical pride', ('sickboy', 'sly'): 'silky and scheming', ('sickboy', 'wry'): 'arch, superior amusement',
    ('sickboy', 'earnest'): 'smooth, rehearsed sincerity', ('sickboy', 'showman'): 'suave, theatrical showboating',
    ('renton', 'calm'): 'quick, dry and offhand', ('renton', 'wry'): 'quick, sardonic wit', ('renton', 'deadpan'): 'dry, cynical deadpan',
    ('renton', 'sly'): 'sly, calculating charm', ('renton', 'contempt'): 'cutting, cynical contempt',
    ('tommy', 'calm'): 'open, friendly and straightforward', ('tommy', 'earnest'): 'open-hearted sincerity', ('tommy', 'hopeful'): 'bright, guileless hope',
    ('swanney', 'warm'): 'oily, exaggerated hospitality', ('swanney', 'sly'): 'oily, insinuating temptation', ('swanney', 'calm'): 'languid, mock-genteel drawl',
    ('swanney', 'showman'): 'camp, theatrical flourish', ('mikey', 'calm'): 'wheedling and shifty', ('mikey', 'sly'): 'wheedling, slippery persuasion',
    ('mum', 'stern'): 'stern but loving', ('mum', 'anxious'): 'fretful motherly worry', ('dad', 'warm'): 'gruff, awkward affection',
    ('dad', 'tender'): 'gruff tenderness, holding back feeling', ('buyer', 'calm'): 'silky, unflappable calm', ('buyer', 'firm'): 'quiet, immovable firmness',
    ('host', 'joy'): 'cheesy game-show exuberance', ('host', 'calm'): 'slick game-show patter', ('sheriff', 'stern'): 'severe judicial condemnation',
}
# Narration recalls feeling, so the loudest moods are told rather than shouted.
INNER = {
    'angry': 'seething, bitter narration', 'furious': 'fierce, spitting contempt', 'panic': 'racing, frantic thoughts', 'fear': 'fearful, tightening dread',
    'shout': 'forceful, driving narration', 'joy': 'elated, exhilarated', 'urgent': 'brisk, driving urgency', 'desperate': 'raw, aching desperation',
    'defiant': 'defiant conviction', 'manic': 'racing, wired exhilaration', 'breathless': 'breathless, racing pace', 'showman': 'mock-grand showmanship',
    'grief': 'hollow, grieving', 'pain': 'strained and pained', 'whisper': 'hushed, confiding', 'pleading': 'aching and earnest',
}
# What to ask for when a take falls short of its mood, and a sound that may lead it.
MORE = {
    'joy': ('overjoyed, bursting with excitement', 'laughs'), 'amused': ('cracking up, laughing through the words', 'laughs'), 'playful': ('gleeful, lively teasing', 'chuckles'),
    'shout': ('calling out with energy, projecting', ''), 'breathless': ('gasping for air, completely out of breath from sprinting', 'gasps'),
    'urgent': ('pressing urgency, fast and insistent', ''), 'panic': ('panicking, alarmed and frantic', 'gasps'), 'fear': ('badly frightened, shaking', 'gasps'),
    'desperate': ('utterly desperate', ''), 'angry': ('heated, forceful anger', ''), 'furious': ('furious and explosive', ''), 'defiant': ('fierce, forceful defiance', ''),
    'irritated': ('thoroughly exasperated', ''), 'surprise': ('astonished, completely taken aback', 'gasps'), 'pleading': ('desperate pleading', ''),
    'pain': ('in real pain, groaning', 'groans'), 'grief': ('sobbing with grief', 'sobs'), 'sad': ('deeply sad, heavy-hearted', 'sighs'),
    'manic': ('wildly manic, racing', ''), 'showman': ('big, booming showman enthusiasm', ''), 'disgust': ('thoroughly revolted', ''),
    'contempt': ('withering, scornful contempt', 'scoffs'), 'menace': ('cold, threatening menace', ''), 'drunk': ('very drunk, slurring heavily', ''),
}
LATE = {'withdrawal', 'lucky', 'london', 'guests', 'funeral', 'deal', 'getaway'}

# Scene direction: (chapter, block ids, speakers or '', what to add). A leading '=' replaces the mood's direction,
# a leading '~' limits it to narration and a leading '!' to lines spoken aloud. The last match wins.
SCENES = [
    ('chase', r'litany[123]|freeze', 'renton', '=driving, rhythmic litany, sardonic and relentless'),
    ('chase', r'litany4', 'renton', '=bitter, contemptuous litany, spitting it out'),
    ('fives', r'litany', 'renton', 'sardonic, driving litany'),
    ('fives', r'(sick|spud|beg)(Freeze|Intro)', 'renton', 'introducing a character with wry affection'),
    ('swanney', r'wake|spud|bond.*|allison.*|lookSick', 'spud allison sickboy', 'languid and drowsy'),
    ('swanney', r'worryBarks', '', 'nagging voice inside his head'),
    ('method', r'open|soup|mush|ice|water|mags|music|bed|bucket.|tv|boards|stocked', 'renton', '~mock-instructional, like a training film'),
    ('method', r'telly', '', '=cheesy television announcer'),
    ('method', r'inside', 'man3', '=fast, excited horse-racing commentator'),
    ('method', r'cramp.*|closed.*|askLoo|bet[AB]', 'renton', '!clenched, in desperate discomfort'),
    ('method', r'dream|deep.*|pearl.|surface', 'renton', '~hushed and dreamlike'),
    ('park', r'bondVoice', '', '=mock-suave secret agent'),
    ('interview', r'r\d(keen|mid)', 'renton', 'putting on a polite interview voice'),
    ('interview', r's\d.*|patter|sEnd', 'spud', 'wired and giddy, racing along'),
    ('begbie', r'tell.*|backs|stare|heroMiss', 'begbie', 'boastful pub storyteller, holding court'),
    ('begbie', r'hero.*', 'tommy', '=fawning, exaggerated admiration'),
    ('begbie', r'truth.*|crisp', 'tommy', '~confiding the true story'),
    ('morning', r'goal', 'man3', '=excited football commentator'),
    ('morning', r'w4', 'gail', 'calling from another room'),
    ('outdoors', r'ride.', '', 'over the noise of a train'),
    ('outdoors', r'rant[AB1].*', 'renton', '!in the middle of a tirade'),
    ('relapse', r'home1|home2|homeCall', 'mum dad', 'calling from another room'),
    ('relapse', r'd\d+', 'renton', '~stunned and hollow'),
    ('relapse', r'd2|d6', 'allison', '=anguished sobbing, crying out'),
    ('relapse', r'cat.', 'renton', '=flat, unsparing confession'),
    ('caught', r'clerk', 'man', '=formal court announcement'),
    ('caught', r'defence', 'panel2', '=earnest courtroom plea'),
    ('caught', r'thanksA', 'renton', '=overplayed, theatrical remorse'),
    ('caught', r'wink', 'sickboy', '=mock-sincere, with a hidden wink'),
    ('overdose', r'menu.*|table|bill.*|cash|check.*|starter.*|wish2', 'swanney', '=obsequious head waiter, mock-refined'),
    ('overdose', r'menu.*|table|bill.*|checkA|starterA', 'renton', 'playing along as a posh diner'),
    ('overdose', r'sink.*|cab|trolley|dragVo|loadVo|dumpVo', 'renton', '=slow, sinking, far away'),
    ('overdose', r'hold', 'renton', '=fading, fighting to stay conscious'),
    ('overdose', r'echo', '', 'distant remembered voice'),
    ('withdrawal', r'plea.*|beg|shut|waves|rattle', 'renton', '!shaking and sick'),
    ('withdrawal', r'begbie.*|sickboy.*|spud.*', 'begbie sickboy spud', 'eerie, like a fever dream'),
    ('withdrawal', r'quiz.*|q\d.*', 'mum dad', 'nervous quiz contestant'),
    ('withdrawal', r'verdict.*|sonR', 'host', '=slow, grave game-show host, all warmth gone'),
    ('lucky', r'calls', 'caller', '=sing-song bingo caller, bored routine'),
    ('london', r'script.*|jug|inside|s\d[a]|s4c', 'renton', '=slick estate-agent patter, forced charm'),
    ('london', r's[12]c', 'renton', 'unconvincing sales patter'),
    ('guests', r'letter.*', 'mum', '=reading a letter aloud, motherly'),
    ('guests', r'race', 'londoner', '=excited horse-racing commentator'),
    ('guests', r'sneakBark', '', '=mumbling half asleep'),
    ('funeral', r'eulogy.|rise', 'panel1', '=sonorous, pious funeral eulogy'),
    ('funeral', r'gav.|story[1-5]|how.*|guess.*|what.*', 'gav renton', '=gossiping in a hushed whisper'),
    ('funeral', r'story6', 'gav', 'hushed and grave'),
    ('funeral', r'intro', 'spud', '=nervous and heartfelt'),
    ('deal', r'spud.*|sickCoach', '', 'keeping voices low on a night bus'),
    ('deal', r'count.*', 'buyer', '=counting out money, unhurried'),
    ('getaway', r'stir', '', '=mumbling in sleep'),
    ('getaway', r'dawn|mirror|ease|watched', 'renton', 'hushed and careful'),
    ('getaway', r'why[23]?', 'renton', '=candid, unrepentant confession, close and clear'),
    ('getaway', r'litany[1-8]', 'renton', '=exuberant, driving litany, grinning and gathering speed'),
]
# How a voice is carried when it is not in the room.
CARRY = {('swanney', 'worryBarks'): 'echo', ('overdose', 'echo'): 'echo', ('method', 'telly'): 'tv', ('method', 'inside'): 'tv', ('morning', 'goal'): 'tv',
         ('guests', 'race'): 'tv', ('morning', 'w4'): 'afar', ('relapse', 'home1'): 'afar', ('relapse', 'home2'): 'afar', ('relapse', 'homeCall'): 'afar',
         ('relapse', 'd2'): 'afar', ('relapse', 'd6'): 'afar'}
# Blocks where someone other than Renton narrates. Elsewhere `~` marks a voice heard off screen.
TELLS = {('begbie', 'begbie'), ('begbie', 'tommy'), ('morning', 'spud'), ('guests', 'mum'), ('funeral', 'gav')}
LOUD = {('volcano', ''), ('guests', 'club'), ('guests', 'clubber'), ('guests', 'joke'), ('guests', 'flare'), ('guests', 'flareA'), ('guests', 'flareB')}
QUIET_IN_LOUD = {'cloak', 'leaveA', 'leaveC', 'leaveCr'}


def block(l): return l.get('id', '').rsplit('.', 1)[0]


def narrates(l): return bool(l.get('vo')) and (l['who'] == 'renton' or (l.get('ch'), l['who']) in TELLS)


def scene(l):
    out = ''
    for ch, b, who, d in SCENES:
        if ch != l.get('ch') or not re.fullmatch(b, block(l)) or (who and l['who'] not in who.split()): continue
        if (d[0] == '~' and not l.get('vo')) or (d[0] == '!' and l.get('vo')): continue
        out = d.lstrip('~!')
    return out


def loud(l):
    ch, b = l.get('ch'), block(l)
    return not l.get('vo') and ((ch, b) in LOUD or ((ch, '') in LOUD and b not in QUIET_IN_LOUD))


def notes():
    p = os.path.join(HERE, 'notes.txt'); out = {}
    if os.path.exists(p):
        for ln in open(p, encoding='utf8'):
            if ln.startswith('#') or '|' not in ln: continue
            k, n = [s.strip() for s in ln.split('|')[:2]]
            if n: out[k] = n
    return out


def voice_of(l):
    """Tommy is the same man later on, hollowed out."""
    return 'tommyill' if l['who'] == 'tommy' and l.get('ch') in LATE else l['who']


def kind_of(l):
    """Special treatment asked for by a block's id or by the text."""
    c = CARRY.get((l.get('ch'), block(l)))
    if c and l.get('vo') and l['who'] != 'renton': return c
    b = re.sub(r'([a-z])([A-Z])', r'\1_\2', block(l)).lower()
    if re.search(r'(^|[^a-z])(song|songs|sing|sings|singing|sung|serenade)($|[^a-z])', b) or re.search('[♪♫]', l['text']): return 'sing'
    if re.search(r'phone|tannoy|intercom', b) and not (l['who'] == 'renton' and 'both' not in b): return 'phone'
    if l['who'] == 'caller': return 'pa'
    return ''


def gain(l):
    m = MOODS.get(l['mood'], MOODS['calm'])
    return m.db * (0.5 if narrates(l) else 1.0) + (1.0 if loud(l) and m.db < 2 else 0)


# A character's manner colours only the moods it sits well with.
FITS = {'calm', 'warm', 'wry', 'smug', 'curious', 'earnest', 'firm', 'stern', 'proud', 'hopeful', 'relieved', 'sly', 'tense', 'bored', 'deadpan', 'confused', 'smile', 'cold', 'bitter'}
CLASH = {('renton', 'warm'), ('renton', 'earnest'), ('renton', 'hopeful'), ('renton', 'relieved'), ('spud', 'cold'), ('spud', 'stern'), ('spud', 'bitter'), ('spud', 'firm'),
         ('begbie', 'warm'), ('begbie', 'hopeful'), ('begbie', 'relieved'), ('begbie', 'earnest'), ('tommy', 'cold'), ('tommy', 'bitter'), ('tommy', 'sly'), ('mum', 'sly'), ('mum', 'smug'),
         ('sickboy', 'earnest'), ('dad', 'hopeful'), ('dad', 'sly'), ('allison', 'hopeful'), ('allison', 'proud')}
# Sounds that are not words.
CRIES = [(r'^r+a+r*gh\W*$', 'roaring in fury', 'Raaargh!'), (r'^a+r*gh\W*$', 'crying out in shock', 'Aaargh!'), (r'^sh+\W*$', 'shushing sharply', 'Shhhh!')]


def cry(t):
    for pat, d, x in CRIES:
        if re.match(pat, t.strip(), re.I): return d, x


def held(t): return re.sub(r'!+', '.', t).replace('?.', '?')


def rushed(t):
    """Runs sentences together so that they tumble out."""
    t = re.sub(r"(?<!\.)\. (?!(?:I\b|I'|Saint|Franco))([A-Z])", lambda m: ', ' + m[1].lower(), t)
    t = re.sub(r"(?<!\.)\. ", ', ', t)
    return t[:-1] + '!' if t.endswith('.') and not t.endswith('..') else t


def shape(t, mood):
    """A touch of delivery read off the words themselves."""
    n = len(t.split())
    if t.endswith('?') and mood in ('calm', 'warm', 'firm', 'cold', 'wry', 'earnest', 'flat', 'tense', 'stern'): return 'questioning'
    if t.count(',') >= 4 and n > 14: return 'rattling through the list' if MOODS[mood].aro >= 0 else 'letting the list pile up'
    if t.endswith('...'): return 'trailing off'
    if n <= 3 and mood in ('wry', 'deadpan', 'smug', 'contempt', 'bored'): return 'with comic timing'
    if re.match(r"(\w)\w?-\1|\b(\w+), \2\b", t, re.I): return 'stammering'
    return ''


def event(t, mood, h):
    """A sound before the words, now and then."""
    if len(t.split()) < 5 or h % 4: return ''
    return {'amused': 'chuckles', 'joy': 'laughs', 'weary': 'sighs', 'relieved': 'exhales', 'bored': 'sighs', 'surprise': 'gasps', 'contempt': 'scoffs'}.get(mood, '')


def aim(mood, vo, r):
    m = MOODS[mood]; k = .7 if vo else 1.0
    ra, rv = r.get('aro', .48), r.get('val', .4)
    a = m.aro * k * (1.4 if m.aro > 0 else 1)
    if m.aro > 0: a = max(.05 if m.aro >= .05 else a, min(a, .84 - ra))
    elif m.aro < 0: a = min(-.05, max(a, .25 - ra))
    v = m.val * k
    v = max(0, min(v, .8 - rv)) if v > 0 else min(0, max(v, .18 - rv))
    o = {'aro': round(a, 3), 'val': round(v, 3)}
    if m.emo: o['emo'] = m.emo
    if m.avoid: o['avoid'] = m.avoid
    if m.kind in ('flat', 'soft'): o['live'] = .05
    return o


def couplets(L):
    """Sung lines that run on into the next are performed together and cut apart afterwards."""
    out, i = [], 0
    while i < len(L):
        a = L[i]; b = L[i + 1] if i + 1 < len(L) else None
        if b and kind_of(a) == 'sing' and kind_of(b) == 'sing' and a['who'] == b['who'] and block(a) == block(b) and a['text'].rstrip().endswith(','):
            out.append({**a, 'text': f"{a['text']} {b['text']}", 'pair': [a['text'], b['text']], 'keys': [a['key'], b['key']]}); i += 2
        else: out.append(a); i += 1
    return out


# Respellings added after recording began; lines that use them are recorded afresh.
FIXED_SINCE = re.compile(r'\bclohss\b')


def jid(l, i):
    """One recording per speaker, words and direction."""
    fix = ''.join(FIXED_SINCE.findall(parts(l['text'])[i][0]))
    tag = zlib.crc32(fix.encode() + f"{''.join(l.get('keys', []))}|{l['mood']}|{int(narrates(l))}|{voice_of(l)}|{kind_of(l)}|{scene(l)}|{int(loud(l))}".encode()) % 46656
    return f"{l['key']}-{tag:x}-{i}"


def hushed(sc): return bool(re.search(r'drowsy|dreamlike|hushed|low on|careful|confiding', sc))


def stronger(l, mood, t, vo, v, kind, sc):
    """[(direction, text)] for a line whose first takes came out flat."""
    if mood not in MORE or kind == 'sing' or v == 'tommyill' or sc.startswith('=') or hushed(sc): return None
    d, ev = MORE[mood]
    if vo: return [(f'{INNER.get(mood, MOODS[mood].alt)}, with real feeling, voice-over', t)] * 2
    up = t[:-1] + '!' if t.endswith('.') and not t.endswith('..') and mood in ('joy', 'urgent', 'showman', 'manic') else t
    return [(d, f'[{ev}] {held(t)}' if ev else up), (f'{d}, with energy', held(t))]


def jobs(l, refs, note='', salt=0):
    mood = l['mood'] if l['mood'] in MOODS else 'calm'
    m = MOODS[mood]; who = l['who']; v = voice_of(l); r = refs.get(v, {}); vo = narrates(l); kind = kind_of(l); sc = scene(l); noisy = loud(l) and mood != 'shout' and m.kind != 'soft'
    P = parts(l['text']); out = []
    for i, (t, shown) in enumerate(P):
        k = jid(l, i); h = zlib.crc32(k.encode()); s = h % 100000 + salt * 7919
        n = len(t.split()); hot = m.kind == 'hot'
        d1, d2, mild = OWN.get((who, mood), m.say), m.alt, m.mild
        if (zlib.crc32(f"{l.get('ch')}{block(l)}{who}".encode()) >> 4) % 2 and (who, mood) not in OWN: d1, d2 = d2, d1  # vary between scenes
        touch = shape(t, mood)
        ev = ''
        if kind == 'sing':
            d1, d2, mild = 'singing a slow, sentimental ballad, tender and a little off-key', 'softly singing a sad, heartfelt song', 'half singing, gently crooning'
        elif sc.startswith('='):
            d1 = sc[1:] + ('' if mood in ('calm', 'whisper', 'flat', 'showman', 'solemn', 'bored', 'dazed') else f', {m.mild}')
            d2 = f'{m.say}, {sc[1:]}' if mood != 'whisper' else sc[1:]
            if vo and who == 'renton': d1 += ', close voice-over'
        elif vo:
            if mood in INNER: d1 = INNER[mood]; d2 = f'{m.mild}, with feeling'
            if sc: touch = sc
            d1 = f"{d1}{', ' + touch if touch else ''}, intimate voice-over, close to the mic"
            d2 = f'{d2}, dry confiding narration' if who == 'renton' else f'{d2}, telling the story'
            mild = f'{mild}, inner voice'
        else:
            manner = 'hollow, weak and exhausted' if v == 'tommyill' else MANNER.get(who, '')
            if v == 'tommyill': d1, d2, mild = f'{manner}, {m.mild}', f'{m.say}, frail and hollow', f'weak and tired, {m.mild}'
            elif manner and (who, mood) not in OWN and mood in FITS and (who, mood) not in CLASH and not sc: d1 = f'{d1}, {manner}'
            if sc and m.kind != 'soft':
                d1 = f'{d1}, {sc}' if 'racing along' not in sc or mood != 'manic' else d1; d2 = f'{d2}, {sc}' if 'racing along' not in sc or mood != 'manic' else d2
            elif touch and m.kind != 'soft': d1 += f', {touch}'
            if noisy: d1 += ', raised voice over loud music'; d2 += ', projecting'; mild += ', raised voice'
            if not i and not sc: ev = event(t, mood, h >> 8)
        if note and kind != 'sing':
            e = re.match(r'\[([^\]]+)\]\s*(.*)', note)
            if e: ev, d1 = (e[1] if not i else ''), e[2]
            else: d1 = note
        tag = r.get('tag', '')
        say = lambda d, x=t: f"[{tag + ', ' if tag else ''}{d}] {x}"
        body = t
        if m.kind == 'soft' and not vo: body = f'<whisper>{t}</whisper>'
        # Exclamation marks and heated directions push this model up an octave, so loud lines are read without them and held down.
        loudish = not vo and kind != 'sing' and (hot or noisy or mood == 'irritated' or ('!' in t and m.aro > 0.05))
        if loudish:
            g1, g2 = held(body), held(t)
            if mood == 'shout' and l.get('ch') in ('volcano', 'guests'): d1, d2 = 'raised voice over club music, animated', 'projecting to be heard, lively'
            h1, h2 = (d1, d2) if (m.val > 0.05 or mood == 'breathless') and not noisy else (f'{d1}, grounded chest voice', f'{d2}, low and controlled')
            takes = [{'text': say(h1, g1)}, {'text': say(h2, g2), 'mild': say(f'{mild}, with restraint', g2)},
                     {'text': say(f'{d1}, with restraint', g2), 'mild': say(f'{mild}, grounded', g2)}, {'text': say(f'{mild}, grounded', g2)},
                     {'text': say(mild, g2), 'mild': say('intense but controlled', g2), 'temp': .8, 'top_p': .8}, {'text': say('firm and engaged', held(shown)), 'temp': .8, 'top_p': .8}]
            ev = ''
            if mood == 'breathless' and not noisy and not sc and n >= 3:
                ev = 'gasps'; takes[0]['text'] = say(h1, f'[gasps] {g1}')
        else:
            lead = f'[{ev}] ' if ev else ''
            last = 'natural and engaged'
            takes = [{'text': say(d1, lead + body)}, {'text': say(d2, body), 'mild': say(mild, held(t))},
                     {'text': say(d1, held(body)), 'mild': say(mild, held(t))}, {'text': say(mild, held(t))},
                     {'text': say(mild, held(t)), 'mild': say(last, held(t)), 'temp': .8, 'top_p': .8}, {'text': say(last, held(shown)), 'temp': .8, 'top_p': .8}]
        rush = 'racing along' in sc
        if rush:
            takes[:4] = [{'text': say('hyperactive, giddy, talking very fast', rushed(t))}, {'text': say('overexcited, words tumbling out at top speed', t)},
                         {'text': say('frantic, excitable babbling, rapid-fire', rushed(t)), 'mild': say('excitable and hurried', held(t))}, {'text': say('excitable and hurried', held(t))}]
            ev = ''
        elif who == 'host' and not sc and mood in ('showman', 'joy', 'amused'):
            takes[0] = {'text': say('exuberant TV game-show host, booming enthusiasm', t)}; takes[1] = {'text': say('cheesy, over-the-top quiz host', held(t)), 'mild': say('upbeat presenter', held(t))}
        if m.kind == 'soft' and not vo: takes[1] = {'text': say(d2, t)}; takes[3] = {'text': f'<whisper>{t}</whisper>'}
        more = stronger(l, mood, t, vo, v, kind, sc)
        if more:
            for x, y in zip(takes[1:4], more): x['push'] = say(*y)
        c = cry(l['text'])
        if c: takes = [{'text': say(c[0], c[1])}, {'text': say(c[0], c[1])}, {'text': say(m.say, c[1])}]; ev = ''
        for j, x in enumerate(takes): x['seed'] = s + j
        ra = r.get('aro', .48)
        least = 3 if kind == 'sing' else 2 if (m.lvl >= 3 or note or sc.startswith('=') and m.lvl >= 1 or (m.lvl >= 2 and n >= 8 and not vo)) and n >= 4 else 1
        pace = 1.6 if kind == 'sing' else m.pace * r.get('pace', 1) * (1.12 if v == 'tommyill' else 1) * (.88 if 'racing along' in sc else 1.12 if 'sinking' in sc or 'fading' in sc else 1)
        j = {'id': k, 'key': l['key'], 'part': i, 'who': who, 'voice': v, 'mood': mood, 'ch': l.get('ch', ''), 'want': list(dict.fromkeys([shown, t])),
             'exp': round(seconds(t) * 0.8 * pace + (.6 if ev else 0), 2), 'words': n, 'aim': aim(mood, vo, r), 'takes': takes, 'least': least, 'lvl': m.lvl,
             'top': round(min(.95, max(.84 if vo else .88, ra + .24)), 2), 'rounds': 2}
        if vo: j['vo'] = 1
        if hushed(sc): j['calm'] = 1
        if r.get('accent') in ('scot', 'eng'): j['accent'] = r['accent']
        if (h >> 12) % 8 == 0: j['probe'] = 1
        if rush:
            j['rush'] = 1; j['hot'] = 1; j['top'] = .95; j['least'] = 2; j['aim'] = {'aro': .2, 'val': .08, 'emo': [H], 'avoid': [S]}; j.pop('extra', None)
        if noisy: j['aim']['aro'] = round(max(j['aim']['aro'], .12), 3); j['wide'] = 1; j['mosmin'] = 2.4; j['top'] = max(j['top'], .93)
        if (hot or m.kind == 'wide' or loudish) and not vo:
            j['hot'] = 1; j['top'] = round(min(1.0, max(.95, ra + .3)), 2)
            if mood in ('drunk', 'breathless', 'manic', 'grief', 'pain', 'shout', 'furious'): j['mosmin'] = 2.0
        elif hot or m.kind == 'wide': j['wide'] = 1; j['mosmin'] = 2.5
        if m.kind == 'soft' and not vo: j['soft'] = 1; j['rounds'] = 1
        if ev: j['extra'] = 1.4
        elif more and MORE[mood][1] and not vo and m.lvl >= 2 and n > 3: j['extra'] = 1.0
        if mood in ('breathless', 'grief', 'pain', 'amused', 'joy') and not vo: j['extra'] = max(j.get('extra', 0), 1.2)
        if t != shown or re.search(r"(?<=[a-z,] )[A-Z][a-z]{2,}", t): j.update(need=.5 if n <= 2 else .7 if n <= 4 else .8, edge=9, lost=14)
        if n <= 4 and re.search(r'\b[A-Z][a-z]+', t[1:]): j.update(need=min(j.get('need', 1), .6), edge=9)
        if n <= 2: j['need'] = .45
        if kind == 'sing':
            j.update(need=.6, edge=12, lost=16, simmin=.1, mosmin=1.5, extra=2.0, wide=1, sing=1); j['aim'] = {'live': .6}
            takes[0]['text'] = say('singing a slow, tender folk ballad, unaccompanied, a little unsteady', t)
            takes[1] = {'text': say('softly singing a sad, heartfelt song', t), 'seed': s + 1}
            takes[2] = {'text': say('singing gently, with a simple melody', t), 'seed': s + 2}
            if l.get('pair'): j['split'] = len(l['pair'][0]) / len(l['text'])
        elif m.lvl >= 2 and n > 3: j['floor'] = -.35
        if c: j.update(need=0, edge=99, lost=99, simmin=0, mosmin=0, extra=2.0, hot=1, top=1.0, exp=1.2, least=2); j.pop('soft', None); j['aim'] = {}
        if mood == 'drunk': j.update(need=min(j.get('need', .8), .75), lost=14)
        out.append(j)
    return out


def again(l, i, refs, best, note='', salt=1):
    """Fresh readings chosen against what went wrong with the best take so far."""
    j = jobs(l, refs, note, salt)[i]; m = MOODS[j['mood']]; t, shown = parts(l['text'])[i]
    s = j['takes'][0]['seed']; tail = ', inner voice' if j.get('vo') else ''
    tag = refs.get(j['voice'], {}).get('tag', ''); tag = tag + ', ' if tag else ''
    T = lambda d, x: f'[{tag}{d}{tail}] {x}'
    why = best.get('why', ''); own = OWN.get((l['who'], j['mood']), m.say); first = j['takes'][0]['text']
    r = refs.get(j['voice'], {}); more = stronger(l, j['mood'], t, bool(j.get('vo')), j['voice'], kind_of(l), scene(l))
    flat = 'aro' in best and best['aro'] - r.get('aro', .48) < j['aim'].get('aro', 0) - .06
    if j.get('sing') or j.get('rush') or cry(l['text']): reads = [x['text'] for x in j['takes'][:3]]
    elif 'words' in why: reads = [T(f'{m.mild}, clearly', held(t)), T(m.say, held(shown)), T('clear and natural', held(t))]
    elif not best.get('ok') or best.get('mos', 4) < 2.8: reads = [T(f'{m.mild}, grounded', held(t)), T(f'{m.say}, with restraint', held(t)), T(m.mild, held(t))]
    elif more and flat: reads = [f'[{tag}{d}] {x}' for d, x in more] + [T(f'{m.alt}, with energy', held(t))]
    elif more and not j.get('vo') and MORE[j['mood']][1]: reads = [f'[{tag}{d}] {x}' for d, x in more] + [first]
    elif j.get('hot'): reads = [first, T(f'{m.alt}, grounded chest voice', held(t)), T(f'{own}, low and controlled', held(t))]
    else: reads = [T(f'{m.alt}, with real feeling', t), first, T(own, held(t))]
    if j.get('soft'): reads = [T(m.say, f'<whisper>{t}</whisper>'), T('whispering', f'<whisper>{t}</whisper>')]
    j['takes'] = [{'text': x, 'seed': s + n} for n, x in enumerate(reads)]
    j['least'] = 2; j['rounds'] = 0 if best.get('ok') else 1; j.pop('floor', None)
    if not j.get('sing') and j['mood'] not in ('breathless', 'grief', 'pain'): j.pop('extra', None)
    if any('] [' in x for x in reads): j['extra'] = max(j.get('extra', 0), 1.4)
    return j
