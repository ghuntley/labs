"""One entry for each mood in games/big-lebowski/js/core/moods.js.

Every line has its own written direction. The mood adds a plain anchor for that direction, stronger and
gentler ways to ask, what the listeners in judge.py should hear (a shift along each axis), the pace,
the loudness offset in the mix, the expected rise in pitch, and words that show a note already names the mood.
`heat` is how much of the direction to follow in moods the model tends to overplay; 1 follows it fully.
"""
import re


def parse(s): return {k: float(v) for k, v in re.findall(r'([a-z]+)(-?[\d.]+)', s)}


def M(say, strong, prof, cues, pace=1.0, db=0.0, st=0.0, heat=1.0, soft=''):
    return dict(say=say, strong=strong, prof=parse(prof), cues=cues, pace=pace, db=db, st=st, heat=heat, soft=soft or 'slightly ' + say)


MOODS = {
    'calm':        M('calm and natural', 'serene and unhurried', 'aro-.5 tens-.6 content.5', 'calm serene steady compos relax even', .98, 0, -.5),
    'mellow':      M('mellow and laid-back', 'utterly relaxed and easygoing', 'aro-.7 tens-.7 content.9 tempo-.5 val.4', 'mellow relax laid easy loose unhurried chill breezy content', .94, -.5, -.5),
    'warm':        M('warm and friendly', 'warm, affectionate and smiling', 'val.8 cold-.8 affect.8 content.5', 'warm fond genial affection kind gentle friendly cordial', .98, 0, .5),
    'smile':       M('smiling warmly', 'beaming, with a big smile in the voice', 'val1 content.7 amuse.5 cold-.6', 'smil grin beam', 1.0, .5, 1),
    'tender':      M('tender and gentle', 'deeply tender and loving', 'affect1.1 harsh-.8 detach-.6 cold-.6 aro-.5', 'tender gentle loving sooth soft', .93, -1.5, 0),
    'joy':         M('joyful and delighted', 'overjoyed, beaming with happiness', 'elation1.3 val1.1 aro.9 hope.6', 'joy delight glee happ thrill glad', 1.04, 1.5, 3, .8, 'happy and delighted'),
    'excited':     M('excited and eager', 'bursting with excitement', 'aro1.2 hope1 elation.9 val.7 expr.6', 'excit eager enthus exhilarat glee thrill', 1.08, 2, 3, .75, 'eager and enthusiastic'),
    'amused':      M('amused, with a smile in the voice', 'genuinely amused, half laughing', 'amuse1.3 hum1.1 val.6 tease.4', 'amus laugh chuckl humor humour funn grin', 1.0, .5, 1.5),
    'laugh':       M('laughing while speaking', 'laughing helplessly through the words', 'amuse1.5 hum1.2 val.7 aro.6', 'laugh chuckl giggl cackl', 1.0, 1, 2.5, .85, 'amused, chuckling'),
    'playful':     M('playful and teasing', 'cheeky, teasing and playful', 'tease1.2 play1 hum.9 amuse.6', 'play teas cheek flirt coy mischie', 1.03, .5, 1.5),
    'wry':         M('wry and dryly amused', 'sardonic, dryly amused', 'hum.9 amuse.7 tease.5', 'wry dry iron sardonic amus rueful', 1.0, 0, .5),
    'sarcastic':   M('sarcastic and mocking', 'dripping with sarcasm', 'tease1 contempt.8 irrit.6 hum.5', 'sarcas mock iron sneer snide', 1.0, .5, .5),
    'smug':        M('smug and self-satisfied', 'smug, gloating with relish', 'pride1 tease.6 dom.6 contempt.5 hum.4', 'smug cocky gloat satisf condescend', .97, .5, .5),
    'sly':         M('sly and insinuating', 'sly, scheming and insinuating', 'malice.6 tease.6 hum.4 dom.4', 'sly insinuat knowing cunning coax', .97, -.5, 0),
    'scheming':    M('conspiratorial, low and scheming', 'hushed and conspiratorial, hatching a plan', 'whis.6 malice.5 focus.5 aro-.4 dom.3', 'conspir schem plott hush low secret', .96, -1.5, -.5),
    'hopeful':     M('hopeful and optimistic', 'hopeful, heartfelt and uplifting', 'hope1.3 val.8 aro.3', 'hope optimis bright', 1.0, 0, 1),
    'relieved':    M('relieved', 'deeply relieved, letting out a breath', 'relief1.3 val.7 tens-.6 content.5', 'relie', .95, -.5, 0),
    'innocent':    M('innocent and guileless', 'wide-eyed, sweet and guileless', 'dom-.8 val.6 hes.4 interest.5 malice-.8', 'innocen guile naiv sweet wide-eyed', 1.0, 0, 1),
    'earnest':     M('earnest and sincere', 'deeply sincere, from the heart', 'vuln.6 hum-.7 affect.4 focus.4', 'earnest sincere honest heartfelt', .98, 0, 0),
    'awe':         M('awed, full of wonder', 'overwhelmed with awe and wonder', 'awe1.3 surprise.7 expr.4 val.3', 'awe wonder amaz marvel impress', .94, 0, 1),
    'surprise':    M('surprised', 'astonished, taken aback', 'surprise1.4 aro.9 expr.5', 'surpris astonish startl shock stunn', 1.04, 1, 3, .85, 'mildly surprised'),
    'incredulous': M('incredulous, in disbelief', 'utterly incredulous, cannot believe it', 'surprise1.2 doubt1 confus.6 aro.7', 'incredul disbelie unbeliev flabbergast', 1.03, 1, 2.5, .82, 'skeptical and doubtful'),
    'curious':     M('curious and interested', 'intensely curious and intrigued', 'interest1.1 expr.5 surprise.3', 'curio intrigu wonder inquir', 1.0, 0, 1),
    'confused':    M('confused and puzzled', 'bewildered and confused', 'confus1.3 doubt.8 hes.6', 'confus puzzl baffl bewilder befuddl', .97, 0, 1.5),
    'dazed':       M('dazed and groggy', 'woozy, dazed and drifting', 'confus1 tempo-.8 aro-.6 tired.6', 'daze grogg wooz stupor drift fogg', .9, -1, -.5),
    'firm':        M('firm and resolute', 'determined and unshakable', 'hes-.8 dom.7 auth.6 doubt-.6 hum-.5', 'firm determin resol decisive stead', 1.0, 1, .5),
    'stern':       M('stern and severe', 'stern, commanding and severe', 'dom1 auth1 harsh.6 irrit.5 hum-.7', 'stern severe command authorit reprimand', 1.0, 1, 1, .85, 'firm and authoritative'),
    'defiant':     M('defiant and unyielding', 'fiercely defiant', 'dom1 hes-.9 anger.7 aro.8 auth.5', 'defian unyield stubborn challeng', 1.02, 1.5, 2.5, .78, 'firm and unyielding'),
    'proud':       M('proud and pleased', 'bursting with pride, chest puffed out', 'pride1.3 triumph.6 dom.6 val.6', 'proud pride boast puff', .98, 1, 1),
    'pompous':     M('pompous and self-important', 'grandiose, orating pompously', 'pride1 auth.8 expr.8 dom.7', 'pomp grand orat self-important declaim lofty', .96, 1, 1.5, .85, 'self-important and formal'),
    'cold':        M('cold and cutting', 'ice cold and unfeeling', 'cold1 detach.8 expr-.5 val-.6 hum-.6', 'cold icy chill frosty', .97, 0, -1),
    'menace':      M('low and menacing', 'cold, threatening menace', 'malice1.3 dom.8 cold.8 val-.8 harsh.4', 'menac threat danger sinister', .93, 0, -1),
    'contempt':    M('contemptuous and disdainful', 'sneering with contempt', 'contempt1.4 disgust.6 dom.6 val-.7', 'contempt disdain sneer scorn dismiss', .97, .5, 0),
    'bitter':      M('bitter and resentful', 'seething with bitterness', 'bitter1.3 sour.7 contempt.6 val-.8', 'bitter resent', .97, .5, 0),
    'irritated':   M('irritated and impatient', 'thoroughly irritated and impatient', 'irrit1.3 anger.6 val-.6 harsh.5', 'irrit annoy impatien testy cranky', 1.04, 1, 1.5, .85, 'mildly irritated'),
    'exasperated': M('exasperated, at the end of patience', 'utterly exasperated', 'irrit1.3 disapp.7 anger.5 aro.6', 'exasperat frustrat fed-up', 1.05, 1, 2, .82, 'mildly exasperated'),
    'angry':       M('angry', 'angry and heated', 'anger1.4 irrit.7 contempt.6 aro.9 val-.7 dom.6', 'angr fur rage mad', 1.04, 2.5, 3.5, .67, 'angry, holding it in'),
    'furious':     M('furious and outraged', 'furious, seething with rage', 'anger1.7 irrit.8 aro1.2 val-.9 dom.7', 'furio rage livid incens', 1.05, 3, 4.5, .64, 'angry, barely contained'),
    'outraged':    M('outraged and indignant', 'spluttering with outrage', 'anger1.2 irrit1 surprise.7 aro1', 'outrag indignan offend affront', 1.06, 2.5, 3.5, .68, 'indignant and offended'),
    'shout':       M('calling out loudly', 'shouting loudly', 'aro1.5 attack1 harsh.6 dom.6', 'shout yell call holler bellow roar bark', 1.04, 3, 4.5, .66, 'forceful and insistent'),
    'urgent':      M('urgent and pressing', 'frantically urgent', 'aro1 tens.9 attack.8 tempo.6 hum-.5', 'urgen frantic press hurr', 1.1, 2, 3, .8, 'pressing and insistent'),
    'tense':       M('tense and on edge', 'intensely tense and strained', 'tens1.1 fear.5 val-.6 hum-.6 aro.4', 'tens taut uneas edge strain', 1.03, .5, 1),
    'anxious':     M('worried and anxious', 'deeply anxious and worried', 'tens.8 fear.7 hes.8 doubt.5 val-.5', 'anxious worr nervous uneas fret', 1.03, 0, 1.5),
    'flustered':   M('nervous and flustered', 'flustered, tripping over the words', 'hes1.1 tens.8 tempo.6 shame.5', 'fluster nervous stammer rattl fumbl', 1.07, .5, 2, .85, 'a little flustered'),
    'fear':        M('frightened', 'terrified, voice trembling with fear', 'fear1.4 distress1 breath.7 helpless.6 val-.8', 'fear fright terrif scar alarm', 1.04, .5, 3, .8, 'uneasy and scared'),
    'panic':       M('panicking', 'in a frantic panic', 'fear1.2 distress1 aro1.2 tempo.8 helpless.6', 'panic frantic hysteric', 1.1, 2, 4, .72, 'frightened, trying to stay calm'),
    'pleading':    M('pleading', 'pleading desperately', 'helpless1 distress1 tens.7 aro.6 vuln.6 breath.5', 'plea beg implor appeal desperat', 1.0, 0, 2.5, .77, 'appealing earnestly'),
    'pain':        M('in pain, strained', 'groaning in pain', 'pain1.4 distress1.1 val-1 tens.7 breath.6', 'pain hurt winc groan strain', .94, .5, 2, .82, 'wincing slightly'),
    'groan':       M('groaning in dismay', 'groaning miserably', 'disapp1.1 tired.7 val-.8 pain.4', 'groan moan dismay', .92, 0, 0),
    'sad':         M('sad and sorrowful', 'deeply sad, voice heavy with sorrow', 'sad1.2 val-.9 vuln.8 aro-.6 attack-.6 tired.5', 'sad sorrow mourn heartbroken', .9, -1.5, -1),
    'grief':       M('grieving, heartbroken', 'heartbroken, voice breaking with grief', 'sad1.4 distress.8 val-1 vuln1 affect.5', 'grie heartbroken mourn devastat', .88, -1, 0, .88, 'heartbroken, holding it together'),
    'wistful':     M('wistful and melancholy', 'deeply wistful, lost in memory', 'sad.7 think.8 aro-.6 affect.5', 'wistful melanchol nostalg fond', .93, -1, -.5),
    'weary':       M('weary and tired', 'utterly exhausted and drained', 'tired1.4 aro-.6 disapp.6 vuln.5', 'wear tired exhaust drain resign', .92, -1, -1),
    'guilty':      M('guilty and ashamed', 'consumed by guilt and shame', 'shame1.3 sad.7 val-.9 vuln.6', 'guilt asham shame regret remorse apolog', .95, -1, -.5),
    'solemn':      M('solemn and grave', 'deeply solemn and grave', 'hum-.9 auth.5 dom.4 val-.5 aro-.4', 'solemn grave somber sombre', .93, 0, -1),
    'whisper':     M('whispering quietly', 'whispering urgently', 'whis2 aro-.5 harsh-.5', 'whisper', .97, -4, 0),
    'flat':        M('flat, emotionless monotone', 'completely flat, toneless monotone', 'expr-1.4 detach1 numb.8', 'flat toneless monotone', .98, -.5, 0),
    'deadpan':     M('deadpan, perfectly straight-faced', 'utterly deadpan, bone dry', 'expr-.8 hum.5 detach.6 aro-.4', 'deadpan dry straight-faced flat', .97, -.5, -.5),
    'bored':       M('bored and unimpressed', 'utterly bored, flat and unimpressed', 'expr-1.1 tired.8 aro-.8 detach.7', 'bored unimpress listless dull', .94, -1, -1),
    'folksy':      M('folksy, unhurried storytelling', 'warm, rambling, folksy storytelling', 'content.7 amuse.4 tempo-.5 cold-.6', 'folksy storytell yarn rambl ambl', .94, 0, 0),
}
# Delivery that bends likeness and polish scores.
RAW = {'shout', 'urgent', 'outraged', 'angry', 'furious', 'panic', 'fear', 'joy', 'excited', 'defiant', 'laugh', 'grief', 'pain', 'pleading'}
# Feelings the listeners read reliably, worth another take when missed.
CLEAR = RAW | {'irritated', 'exasperated', 'amused', 'surprise', 'incredulous', 'sad', 'weary', 'awe', 'confused', 'contempt', 'proud', 'stern', 'flustered'}
# Moods in which a sigh, laugh or breath before the words belongs.
AIRY = {'amused', 'wry', 'smug', 'panic', 'tender', 'weary', 'sad', 'pain', 'fear', 'grief', 'exasperated', 'flustered', 'dazed', 'bored', 'relieved', 'wistful', 'groan', 'laugh'}
LEVEL = {'deadpan', 'flat', 'cold', 'bored'}
# Words in a written direction that ask for a quieter reading than the mood expects.
HUSHED = r'\b(quiet|quietly|calm|calmly|soft|softly|hushed|whisper\w*|murmur\w*|mutter\w*|low|serene|serenely|under (his|her|its) breath|subdued|restrained|measured|icy|silky|resigned|matter-of-fact|through (his |her |clenched |gritted )?(teeth|gritted teeth))\b'
