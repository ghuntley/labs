"""Reads a line's director's note: which feelings colour it, how strongly, how it is delivered and what the body does."""
import re

# feeling -> words in a note that call it up
WORDS = {
    'calm': 'calm steady serene relaxed patient reasonable routine plain easy easygoing simple unhurried measured matter',
    'flat': 'flat deadpan mechanical impersonal indifferent unmoved droning recitation announcement relaying reporting clinical humourless monotone bored',
    'curious': 'curious curiosity intrigued probing testing interested fascinated observant studying tasting question searching piecing',
    'earnest': 'earnest sincere sincerity honesty honest conviction confessing confession loyalty genuine persuasive heart',
    'warm': 'warm warmth friendly friendly kindness kindly kind grateful hospitable encouraging helpful reassuring reassurance comforting',
    'hopeful': 'hopeful hope optimism optimism dawning inspiration',
    'relieved': 'relieved relief relenting peace',
    'smile': 'smile smiling happy cheerful cheerfulness admiration admiring',
    'amused': 'amused amusement laugh laughs laughing chuckle chuckles chuckling hearty humour',
    'playful': 'playful teasing giggle chatty',
    'wry': 'wry dry sardonic sarcastic rueful gallows understated knowing offhand',
    'smug': 'smug cocky gloating condescending satisfaction pompous haughty savouring relishing brassy',
    'joy': 'joy joyful delighted delight delight overjoyed triumph triumphant eager eagerness excited dazzled',
    'tender': 'tender tenderness gentle gently gentleness loving fond coaxing soothing compassion intimacy moved delicate',
    'wistful': 'wistful nostalgic longing remembering remembered melancholy dreamy dreamlike fading faded drifting',
    'sad': 'sad sorrow sorrowful mournful hurt wounded ache aching regret disappointed lonely bleak hollow pity',
    'weary': 'weary tired exhausted drained worn spent groggy resigned frail weak winded heavy',
    'guilty': 'guilty guilt ashamed shame sheepish apologetic apology embarrassed evasive excuses',
    'pleading': 'pleading pleading begging appeal desperate whining',
    'grief': 'grief despair despairing heartbroken tearful anguish anguished devastated devastation hopeless defeated collapsing crying broken',
    'pain': 'pain wincing straining strained struggling effort choking gritted dying',
    'firm': 'firm firmness resolve resolute determined determination decisive certain certainty blunt harder hard steel absolute final finality controlled steadying',
    'stern': 'stern commanding command imperious demanding demand gruff grave grave clipped order lecturing pointed',
    'cold': 'cold icy chilling unmoved merciless',
    'menace': 'menace menacing threatening sinister ominous venomous cruel possessive hissing',
    'defiant': 'defiant defiance fierce challenging fervent relentless reckless denial',
    'irritated': 'irritated irritation impatient exasperated frustrated frustration grumbling bristling displeased complaint',
    'angry': 'angry anger outraged accusing',
    'furious': 'furious fury rage explosive exploding',
    'contempt': 'contempt scorn scornful disdain dismissive mockery sneering needling cutting disgust revolted petty',
    'bitter': 'bitter bitterness sour aggrieved betrayed reproach reproachful brooding',
    'anxious': 'anxious uneasy worried nervous fretful troubled unsettled flustered awkward concerned concern hesitant faltering stammering halting',
    'tense': 'tense wary guarded suspicious suspicion watchful defensive edge secretive conspiratorial intense intent',
    'urgent': 'urgent urgency pressing hurried insistent insistence warning frantic quickly brisk scrambling',
    'fear': 'fear fearful afraid frightened dread dreading shaken alarmed alarm trembling cowering chilled disturbed trapped',
    'panic': 'panic terror terrified horrified horror hysterical spiralling',
    'surprise': 'surprise surprised startled stunned astonished astonishment shocked shock incredulous disbelief disbelieving thrown',
    'awe': 'awe awestruck wonder reverent overwhelmed',
    'proud': 'proud pride confident confidence grand',
    'solemn': 'solemn ceremonial scripture weight crushing',
    'confused': 'confused puzzled puzzlement bewildered bewilderment baffled disoriented lost doubtful unconvinced sceptical thrown',
    'eerie': 'eerie unsettling unnervingly hypnotic haunted silken strange',
    'manic': 'manic raving',
}
LEX = {}
for m, ws in WORDS.items():
    for w in ws.split(): LEX.setdefault(w, m)

DELIVERY = [
    ('whisper', r'whisper|barely (audible|voiced|breathing)|under (his |her )?breath'),
    ('shout', r'shout|scream|yell|holler|roar|thunderous|bellow|calling|cry of|crying out|explosi|exploding|shrill'),
    ('laugh', r'laugh|chuckl|giggl'),
    ('cry', r'tearful|sobbing|heartbroken|anguish|breaking|cracking|despair|crying(?! out)'),
    ('strained', r'strain|gritted|struggl|effort|hoarse|rasp|choking|pain|winded'),
    ('gasp', r'gasp|breathless'),
    ('soft', r'quiet|soft|hush|murmur|mutter|low\b|gentle|gently|tender|faint|confid|to himself|to herself|inner'),
    ('stammer', r'stammer|halting|faltering|hesitant|stumbling'),
]
UP = r'very|deeply|absolute|explosive|exploding|all her|all his|overwhelm|sudden|raw|fierce|intense|truly|desperate|frantic|hysterical|scream|shout|thunderous|crushing'
DOWN = r'a little|slightly|faint|half|thin|understated|restrained|quiet|soft|mild|almost|polite|casual|offhand|dry|controlled|hiding|false|forced'

# what the body is likely to do with such a line
CUES = [
    ('shrug', r'shrug|offhand|dismissive|waving them off|casual'),
    ('lean', r'leaning|confid|conspiratorial|secretive|pressing|insisten|persuasive|probing|coaxing|forward'),
    ('back', r'recoil|startled|stunned|shocked|thrown|appalled|revolted|disgust|alarmed|caught out|stepping back'),
    ('away', r'looking (out|away)|evasive|ashamed|shame|to himself|to herself|muttering|murmuring|distant|remembering|nostalgic|drifting|dreamy'),
    ('command', r'command|order|demand|imperious|dispatching|dismissive|pointed|wagging'),
    ('plead', r'plead|begging|desperate|appeal|with all'),
    ('explain', r'explain|lectur|methodical|deduction|cataloguing|briefing|relaying|reporting|clinical|piecing'),
    ('read', r'reading|recitation|announcement'),
    ('think', r'thoughtful|puzzl|searching|piecing|concentrat|tasting|groping|recognition|recognising|realisation|dawning'),
    ('sigh', r'sigh|resigned|exhausted|weary|tired|drained|relief|relieved'),
    ('self', r'to himself|to herself|muttering|inner voice|grumbling'),
    ('shake', r'trembl|shaking|shaky|stammer|frantic|raving|hysterical'),
    ('rise', r'rising|growing|escalating|building|dawning|breaking through'),
    ('fall', r'trailing|fading|collapsing|unable to finish|faltering'),
    ('call', r'calling|shouting (down|into)|from the next room|across'),
]


def feelings(note):
    """[(mood, weight)] in the order the note names them."""
    out = {}
    for i, w in enumerate(re.findall(r"[a-z]+", note.lower())):
        m = LEX.get(w) or LEX.get(re.sub(r'ly$', '', w)) or LEX.get(re.sub(r'ly$', 'e', w)) or LEX.get(re.sub(r'ily$', 'y', w))
        if m: out[m] = out.get(m, 0) + 1 / (1 + 0.2 * i)
    return list(out.items())


def read(mood, note):
    note = note or ''
    ev = ''
    m = re.match(r'\[([^\]]+)\]\s*(.*)', note)
    if m: ev, note = m[1].lower(), m[2]
    low = note.lower()
    turn = re.split(r',? then | turning (?:in)?to | giving way to | slipping into | hardening into | softening into ', low, maxsplit=1)
    first, second = None, None
    if len(turn) == 2 and feelings(turn[0]) and feelings(turn[1]):
        first = max(feelings(turn[0]), key=lambda x: x[1])[0]; second = max(feelings(turn[1]), key=lambda x: x[1])[0]
    F = sorted(feelings(low), key=lambda x: -x[1])
    tint = next((f for f, _ in F if f != mood), None)
    k = 1.0 + 0.15 * len(re.findall(UP, low)) - 0.15 * len(re.findall(DOWN, low))
    both = ev + ' ' + low
    delivery = [d for d, p in DELIVERY if re.search(p, both)]
    if mood == 'whisper' and 'whisper' not in delivery: delivery.insert(0, 'whisper')
    if mood == 'furious' and 'shout' not in delivery: delivery.append('shout')
    cues = [c for c, p in CUES if re.search(p, both)]
    event = 'laugh' if re.search('laugh|chuckl', ev) else 'sigh' if 'sigh' in ev else 'gasp' if 'gasp' in ev else ''
    return dict(mood=mood, tint=tint, first=first, second=second, k=max(0.7, min(1.3, k)), delivery=delivery, cues=cues, event=event)
