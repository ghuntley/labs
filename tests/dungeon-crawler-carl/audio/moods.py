# Delivery presets. Each line's direction names one of these.
#
# say    how to brief the actor            alt   a plainer wording for a retake
# a, v   expected arousal and valence, -1..1, used to choose between takes
# emo    emotion classes that fit          avoid classes that contradict it
# rate   expected pace                     db    loudness offset in the mix
# pre    a sound before the line           beat  hold a beat before the last sentence

def M(say, alt, a=0.0, v=0.0, emo='', avoid='', rate=1.0, db=0.0, pre='', beat=False, live=True):
    return dict(say=say, alt=alt, a=a, v=v, emo=emo.split(), avoid=avoid.split(), rate=rate, db=db, pre=pre, beat=beat, live=live)

H, A, S, F, U, G = 'happy', 'angry', 'sad', 'fearful', 'surprised', 'disgusted'
MOODS = {
    # narration and plain speech
    'narr': M('engaging storyteller, vivid and unhurried', 'warm, engaging narration', 0.05, 0.1),
    'talk': M('natural and conversational, engaged', 'conversational', 0.05, 0.15),
    'explain': M('explaining briskly, clear and engaged', 'explaining clearly', 0.1, 0.1, rate=1.04),
    'read': M('reading aloud carefully', 'reading aloud', 0, 0, rate=0.95, live=False),
    'formal': M('formal and authoritative, official proclamation', 'formal and authoritative', 0.1, 0, rate=0.97),
    'action': M('fast, intense, thrilling action narration', 'intense and fast-paced', 0.7, 0, avoid=S, rate=1.1, db=1),
    'calm': M('calm and steady, reassuring', 'calm', -0.3, 0.25, avoid=A, rate=0.96),
    'firm': M('firm and resolute', 'firm, decisive', 0.25, -0.05, db=0.5),
    'flat': M('flat, emotionless monotone', 'flat monotone', -0.5, -0.2, live=False),
    'stilted': M('stilted and awkward, badly pretending to be casual', 'awkward and stilted', 0.1, 0.2, rate=0.92),

    # warmth and joy
    'warm': M('warm and affectionate, smiling', 'warm and friendly', -0.1, 0.6, H, A, rate=0.97),
    'tender': M('soft, tender and gentle', 'tender and gentle', -0.35, 0.4, avoid=A, rate=0.93, db=-1.5),
    'hopeful': M('hopeful, quietly optimistic', 'hopeful', 0.15, 0.5, H, A),
    'relieved': M('relieved, letting out a breath', 'relieved', -0.2, 0.5, H, A, rate=0.96),
    'bliss': M('blissful and dreamy, savoring every word', 'blissful delight', 0, 0.8, H, A, rate=0.93),
    'eager': M('eager and enthusiastic', 'eager, excited', 0.6, 0.7, H, S, rate=1.07, db=0.5),
    'chipper': M('bright and chipper, upbeat', 'cheerful and upbeat', 0.45, 0.8, H, S, rate=1.06),
    'joy': M('overjoyed, bursting with delight', 'overjoyed and excited', 0.85, 1.0, H, S, rate=1.06, db=1.5),
    'giddy': M('giddy and giggly, a little tipsy', 'giddy, giggling', 0.6, 0.9, H, S, pre='giggles'),
    'impressed': M('genuinely impressed, pleasantly surprised', 'impressed', 0.4, 0.6, f'{H} {U}', A),
    'awe': M('awestruck, hushed with wonder', 'awestruck', 0.25, 0.35, f'{U} {H}', A, rate=0.93),
    'wonder': M('filled with soft wonder', 'full of wonder', 0.1, 0.6, f'{U} {H}', A, rate=0.94, db=-1),
    'curious': M('curious and intrigued', 'curious', 0.2, 0.2),

    # comedy
    'amused': M('amused, with a grin in the voice', 'amused, chuckling', 0.35, 0.8, H, f'{A} {S}'),
    'wry': M('wry, dry humor, landing the joke', 'wry and dryly amused', 0, 0.25, avoid=F, rate=0.97, beat=True),
    'sarc': M('dripping with sarcasm', 'heavy sarcasm', 0.1, -0.2, rate=0.95, beat=True),
    'deadpan': M('bone-dry deadpan, comedic timing', 'flat deadpan', -0.4, -0.25, avoid=H, rate=0.97, beat=True, live=False),
    'mock': M('mocking and gleeful, condescending amusement', 'mocking, gleeful', 0.45, 0.5, H, S, beat=True),
    'sneer': M('sneering with contempt', 'contemptuous sneer', 0.3, -0.5, f'{G} {A}', rate=0.97),
    'sly': M('sly and knowing, conspiratorial', 'sly and mischievous', 0.1, 0.4, avoid=S, rate=0.97),
    'smug': M('smug and self-satisfied', 'smug', 0.25, 0.6, H, f'{S} {F}'),
    'proud': M('proud and triumphant', 'proud', 0.45, 0.6, H, S, db=0.5),
    'haughty': M('haughty and disdainful, looking down on them', 'haughty, imperious', 0.25, 0.1),
    'bossy': M('bossy and demanding', 'bossy, commanding', 0.55, 0, rate=1.06, db=1),
    'glee': M('gleeful and over the top, relishing it', 'gleeful excitement', 0.7, 0.9, H, S, rate=1.06, db=1),
    'hype': M('booming hype announcer, explosive excitement', 'excited hype announcer', 1.0, 0.8, H, S, rate=1.08, db=2),
    'grand': M('grand and theatrical, booming proclamation', 'grand and booming', 0.5, 0.4, rate=0.96, db=1.5),
    'creep': M('unsettlingly breathy and intimate, creepy delight', 'creepy, breathy and unsettling', -0.1, 0.5, rate=0.9, db=-0.5),
    'dopey': M('slow and dopey, dim-witted', 'slow and dopey', -0.2, 0.3, rate=0.9),
    'melodrama': M('comically melodramatic, overwrought despair', 'melodramatic wailing', 0.2, -0.5, S, rate=0.92),
    'sheepish': M('sheepish and embarrassed', 'sheepish', 0, 0.1, db=-1),
    'flustered': M('flustered, stumbling over the words', 'flustered', 0.6, -0.1, rate=1.1),
    'defensive': M('defensive and indignant', 'defensive', 0.45, -0.3, rate=1.08),

    # anger
    'annoyed': M('annoyed and exasperated', 'annoyed', 0.35, -0.6, A, H, rate=1.04),
    'gruff': M('gruff and irritable', 'gruff', 0.15, -0.4, A, H, db=0.5),
    'angry': M('furious, shouting in anger', 'angry', 0.8, -0.9, A, H, rate=1.05, db=2),
    'outrage': M('outraged and indignant', 'outraged', 0.85, -0.7, f'{A} {U}', S, rate=1.06, db=1.5),
    'shout': M('shouting loudly over the chaos', 'shouting', 1.0, -0.2, avoid=S, rate=1.06, db=2.5),
    'fierce': M('fierce battle cry, fired up', 'fierce and forceful', 0.8, 0, f'{A} {H}', S, rate=1.05, db=1.5),
    'defiant': M('low, defiant, through gritted teeth', 'defiant and determined', 0.45, -0.6, A, H, rate=0.92, db=1, beat=True),
    'menace': M('low and menacing, quietly threatening', 'menacing', 0.1, -0.8, A, H, rate=0.92, beat=True),
    'cold': M('cold and clipped', 'cold, icy', -0.3, -0.6, avoid=H, rate=0.97, live=False),
    'bitter': M('bitter and resentful', 'bitter', 0, -0.8, avoid=H, rate=0.97),
    'disgust': M('utterly disgusted, revolted', 'disgusted', 0.35, -0.8, f'{G} {A}', H),
    'strain': M('straining with effort, through clenched teeth', 'strained, gritting teeth', 0.5, -0.5, avoid=H, rate=0.95, db=0.5),
    'pain': M('in pain, wincing', 'in pain, wincing', 0.7, -0.9, avoid=H, db=1),

    # fear and surprise
    'shock': M('shocked, stunned', 'shocked', 0.85, -0.3, U, S, db=1.5),
    'disbelief': M('incredulous disbelief', 'incredulous', 0.5, -0.1, U),
    'confused': M('confused and bewildered', 'confused', 0.1, -0.1, rate=0.97),
    'alarm': M('alarmed, sudden danger', 'alarmed', 0.8, -0.5, f'{F} {U}', H, rate=1.08, db=1.5),
    'urgent': M('urgent and pressing, talking fast', 'urgent', 0.75, -0.3, avoid=S, rate=1.1, db=1),
    'frantic': M('frantic and breathless', 'frantic', 0.9, -0.5, F, H, rate=1.12, db=1.5),
    'panic': M('terrified, panicking', 'panicked, terrified', 1.0, -0.9, F, H, rate=1.12, db=2),
    'fear': M('frightened, voice trembling', 'frightened', 0.4, -0.8, F, H, db=-1),
    'horror': M('horrified, aghast', 'horrified', 0.4, -0.9, f'{F} {U}', H, rate=0.95),
    'nervous': M('nervous and jittery', 'nervous', 0.4, -0.5, F, rate=1.05, db=-0.5),
    'worried': M('worried and anxious', 'worried', 0.1, -0.6, f'{F} {S}', H, db=-0.5),
    'uneasy': M('uneasy, unsettled', 'uneasy', 0, -0.5, F, H, rate=0.97, db=-0.5),
    'wary': M('wary and suspicious', 'wary, cautious', 0.1, -0.4, avoid=H, rate=0.98),
    'tense': M('tense and on edge', 'tense', 0.45, -0.5, avoid=H, rate=1.04),
    'desperate': M('desperate, pleading', 'desperate', 0.85, -0.9, f'{F} {S}', H, rate=1.06, db=1.5),
    'hush': M('whispering quietly', 'hushed, low whisper', -0.2, -0.2, rate=0.97, db=-3),
    'dread': M('heavy with dread, slow and ominous', 'dread, ominous', 0.05, -0.9, F, H, rate=0.93, beat=True),
    'ominous': M('ominous and foreboding', 'ominous', -0.1, -0.8, avoid=H, rate=0.93, beat=True),

    # sorrow
    'grave': M('grave and solemn', 'grave, serious', -0.25, -0.5, avoid=H, rate=0.94),
    'grim': M('grim and hardened', 'grim', -0.1, -0.7, avoid=H, rate=0.97),
    'somber': M('somber and heavy-hearted', 'somber', -0.5, -0.6, S, H, rate=0.93, db=-1),
    'sad': M('heartbroken, quietly grieving', 'sad, grieving', -0.55, -0.9, S, f'{H} {A}', rate=0.91, db=-1.5),
    'despair': M('in anguish, voice breaking with despair', 'despairing', 0.2, -1.0, S, H, rate=0.93),
    'wistful': M('wistful and reflective', 'wistful', -0.4, -0.2, S, A, rate=0.94, db=-1),
    'weary': M('weary and exhausted', 'weary, tired', -0.6, -0.4, S, H, rate=0.94, db=-1),
    'sleepy': M('drowsy and half asleep', 'sleepy', -0.9, 0.1, rate=0.9, db=-1.5),
    'sigh': M('resigned and exasperated', 'resigned', -0.4, -0.5, avoid=H, rate=0.95, db=-0.5, pre='sighs'),
    'letdown': M('disappointed and deflated', 'disappointed', -0.3, -0.7, S, H, rate=0.96),
    'sorry': M('guilty and apologetic', 'apologetic', -0.3, -0.6, S, H, rate=0.96, db=-1),
}

# How the leads color particular moods.
FLAVOR = {
    'n': {
        'narr': 'engaging storyteller, vivid and unhurried',
        'wry': 'wry, amused storyteller with a knowing smile',
        'tense': 'tense, suspenseful, on edge',
        'amused': 'amused storyteller, smiling at the absurdity',
        'somber': 'somber, heavy-hearted narration',
        'sad': 'sorrowful, grieving narration',

        'wistful': 'wistful, reflective narration',
        'ominous': 'ominous, foreboding narration',
        'dread': 'slow narration heavy with dread',
        'awe': 'awestruck narration, full of wonder',
        'hush': 'hushed, intimate narration',
        'relieved': 'relieved, easing narration',
        'tender': 'tender, gentle narration',
        'grim': 'grim, hard-edged narration',
        'sly': 'sly, knowing narration',
        'deadpan': 'dry, deadpan storyteller',
        'hype': 'parody of an overexcited infomercial',
    },
    'sys': {
        'mock': 'gleeful game show host, mocking and condescending',
        'glee': 'over-the-top gleeful game show host',
        'hype': 'monster truck rally announcer, explosive hype',
        'formal': 'brisk, matter-of-fact game show host reading the rules',
        'sly': 'sly, scheming game show host',
        'ominous': 'game show host turning sinister and ominous',
        'grand': 'grand, booming game show announcer',
        'creep': 'unsettlingly breathy, creepy and intimate',
        'cold': 'game show host gone suddenly cold',
        'deadpan': 'game show host in flat, bored deadpan',
        'impressed': 'game show host, grudgingly impressed',
        'alarm': 'blaring alarm announcement',
    },
    'donut': {
        'smug': 'smug, self-satisfied diva',
        'haughty': 'haughty aristocrat, dripping with disdain',
        'joy': 'overjoyed, thrilled diva',
        'eager': 'eager and theatrical',
        'disgust': 'utterly revolted, scandalized diva',
        'outrage': 'scandalized, theatrical outrage',
        'bossy': 'imperious and bossy',
        'shout': 'shouting urgently, commanding',
        'panic': 'terrified and frantic',
        'sly': 'sly, purring charm',
        'tender': 'surprisingly soft and tender',
    },
    'carl': {
        'firm': 'firm, no-nonsense',
        'deadpan': 'bone-dry deadpan',
        'wry': 'dry, understated humor',
        'annoyed': 'exasperated, losing patience',
        'defiant': 'low, seething defiance through gritted teeth',
        'shout': 'shouting a command',
        'tender': 'gruff but gentle',
        'curious': 'curious, thinking it through',
        'wary': 'wary and guarded',
        'hush': 'low, urgent whisper',
    },
    'mordecai': {
        'explain': 'cranky old teacher explaining impatiently',
        'grave': 'grave, world-weary seriousness',
        'amused': 'amused, chuckling old cynic',
        'wry': 'wry old cynic',
        'annoyed': 'cranky and irritated',
    },
    'odette': {
        'sly': 'silky, knowing talk show host',
        'amused': 'charming, amused talk show host',
        'firm': 'dropping the act, firm and serious',
        'hush': 'leaning in, confidential whisper',
    },
    'herald': {m: 'cold, mechanical, imposing proclamation' for m in ('grand', 'formal', 'sly', 'menace', 'mock', 'chipper')},
    'ann': {'chipper': 'breezy, casual manager on a loudspeaker', 'wry': 'breezy and offhand, darkly casual', 'hype': 'rousing pep talk over a loudspeaker'},
    'host': {'hype': 'frenzied sports commentator'},
    'maestro': {'mock': 'cruel, mocking shock jock', 'hype': 'obnoxious shock jock hyping the crowd', 'menace': 'cruel, gloating menace'},
    'zev': {'chipper': 'chipper, eager publicist'},
    'agatha': {'angry': 'cackling, furious old woman', 'shout': 'cackling old woman yelling'},
    'juicer': {'dopey': 'slow, dim-witted bodybuilder'},
}

# Other wordings for the directions heard most, so that no two scenes sound stamped out.
VARY = {
    ('sys', 'mock'): ['gleeful game show host, mocking and condescending', 'smug game show host, savoring the insult', 'playfully cruel announcer, grinning', 'gleefully mocking host, laughing at your misfortune'],
    ('sys', 'glee'): ['over-the-top gleeful game show host', 'delighted, manic game show host', 'boisterous, cheerful announcer'],
    ('sys', 'hype'): ['monster truck rally announcer, explosive hype', 'wildly excited announcer, hyping the crowd', 'electrifying game show hype'],
    ('mordecai', 'explain'): ['cranky old teacher explaining impatiently', 'gruff old mentor explaining briskly', 'world-weary teacher, matter-of-fact'],
    ('carl', 'curious'): ['curious, thinking it through', 'curious, probing', 'interested, asking plainly'],
    ('carl', 'firm'): ['firm, no-nonsense', 'steady and decisive', 'firm, taking charge'],
    ('carl', 'wary'): ['wary and guarded', 'cautious, suspicious', 'on guard, uneasy'],
    ('carl', 'deadpan'): ['bone-dry deadpan', 'flat, unimpressed deadpan', 'dry and deadpan'],
    ('carl', 'shout'): ['shouting a command', 'yelling urgently', 'barking an order'],
    ('n', 'action'): ['intense, urgent, fast-paced action, adrenaline pumping', 'breathless and urgent, high-stakes action', 'forceful, gripping, fast-paced action'],
    ('n', 'narr'): ['engaging storyteller, vivid and unhurried', 'warm, lively storyteller', 'engaging narration with a hint of intrigue'],
    ('donut', 'smug'): ['smug, self-satisfied diva', 'smug and preening', 'supremely pleased with herself'],
    ('donut', 'disgust'): ['utterly revolted, scandalized diva', 'disgusted, recoiling in horror', 'appalled and revolted'],
    ('donut', 'haughty'): ['haughty aristocrat, dripping with disdain', 'imperious and dismissive', 'regal, looking down her nose'],
    ('donut', 'joy'): ['overjoyed, thrilled diva', 'delighted and excited', 'overjoyed and gushing'],
}

def brief(who, mood, seed=0):
    v = VARY.get((who, mood))
    return v[seed % len(v)] if v else FLAVOR.get(who, {}).get(mood, MOODS[mood]['say'])
