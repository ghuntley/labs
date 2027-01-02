"""Mood families. Each line has its own written direction in direction.txt; the family sets what the
listener expects to hear (shift in arousal and valence from the speaker's resting voice, emotion class),
the pace, the loudness offset in the mix, and a plainer fallback direction for retakes."""


def M(aro, val, db=0.0, pace=1.0, emo='', plain='', avoid=''):
    return dict(aro=aro, val=val, db=db, pace=pace, emo=emo.split(), avoid=avoid.split(), plain=plain)


MOODS = {
    'joke':     M(.08, .10, .5, 1.0, 'happy', 'joking, laughing, playful comic delivery', 'sad angry'),
    'tease':    M(.05, .08, 0, 1.0, 'happy', 'teasing, amused, playful', 'sad angry'),
    'wry':      M(.02, .04, 0, 1.0, '', 'wry, dryly amused'),
    'dry':      M(-.04, 0, -.5, .97, '', 'dry, deadpan understatement'),
    'sly':      M(.02, .03, -.5, .97, '', 'sly, knowing, insinuating'),
    'smug':     M(.05, .06, .5, .97, 'happy', 'smug, self-satisfied'),
    'gloat':    M(.15, .08, 1.5, 1.0, 'happy', 'gloating with cruel delight', 'sad'),
    'taunt':    M(.12, .02, 1, 1.0, '', 'taunting, mocking loudly'),
    'sneer':    M(.05, -.10, .5, .97, 'disgusted angry', 'sneering contempt'),
    'warm':     M(0, .08, 0, 1.0, 'happy', 'warm and friendly', 'angry'),
    'fond':     M(-.06, .06, -1, .95, '', 'tender, affectionate', 'angry'),
    'content':  M(-.06, .07, -.5, .95, 'happy', 'relaxed and content', 'angry'),
    'relief':   M(-.05, .05, -.5, .95, '', 'relieved, letting go of tension', 'angry'),
    'calm':     M(-.08, .02, -.5, .95, '', 'calm and unhurried', 'angry'),
    'joy':      M(.18, .12, 1.5, 1.05, 'happy', 'overjoyed, delighted', 'sad angry'),
    'excite':   M(.20, .08, 2, 1.08, 'happy surprised', 'excited, energetic', 'sad'),
    'eager':    M(.12, .07, .5, 1.08, 'happy', 'eager and enthusiastic', 'sad'),
    'lively':   M(.10, .05, .5, 1.05, '', 'lively, animated storytelling', 'sad'),
    'proud':    M(.10, .06, 1, .97, '', 'proud and triumphant', 'sad'),
    'awe':      M(.04, .05, .5, .94, '', 'filled with awe and wonder', 'angry'),
    'surprise': M(.15, .02, 1, 1.05, 'surprised', 'surprised, taken aback'),
    'realize':  M(.06, 0, 0, .97, '', 'dawning realisation'),
    'curious':  M(.04, .03, 0, 1.0, '', 'curious and interested'),
    'confuse':  M(.05, -.04, 0, .97, '', 'confused, puzzled'),
    'tell':     M(0, 0, 0, 1.0, '', 'engaged, clear storytelling'),
    'muse':     M(-.05, 0, -1, .95, '', 'musing thoughtfully'),
    'formal':   M(.03, 0, .5, 1.0, '', 'formal and precise'),
    'firm':     M(.05, -.05, 1, 1.0, '', 'firm and resolute'),
    'command':  M(.20, -.10, 2.5, .97, 'angry', 'commanding, forceful'),
    'shout':    M(.25, 0, 3, 1.05, '', 'shouting loudly', 'sad'),
    'urgent':   M(.20, -.06, 2, 1.1, '', 'urgent, fast and intense', 'sad'),
    'cold':     M(.02, -.10, 0, .97, '', 'cold and cutting'),
    'menace':   M(-.06, -.10, .5, .92, '', 'low, menacing threat'),
    'scheme':   M(-.04, -.02, -1.5, .95, '', 'conspiratorial, low and scheming'),
    'annoy':    M(.12, -.10, 1, 1.03, 'angry disgusted', 'annoyed and irritated'),
    'indig':    M(.20, -.08, 2, 1.07, 'angry surprised', 'indignant outrage', 'sad'),
    'angry':    M(.22, -.12, 2.5, 1.05, 'angry', 'angry, forceful', 'happy sad'),
    'fury':     M(.28, -.12, 3, 1.05, 'angry', 'furious, shouting in rage', 'sad'),
    'bitter':   M(.05, -.12, .5, .97, 'angry disgusted sad', 'bitter resentment', 'happy'),
    'disgust':  M(.08, -.12, 1, .97, 'disgusted angry', 'disgusted, revolted', 'happy'),
    'worry':    M(.06, -.08, 0, 1.0, 'fearful', 'worried and anxious', 'happy'),
    'nervous':  M(.10, -.08, 0, 1.05, 'fearful', 'nervous and flustered'),
    'fear':     M(.14, -.12, .5, 1.05, 'fearful', 'frightened, trembling', 'happy'),
    'panic':    M(.24, -.12, 2, 1.1, 'fearful', 'panicking, terrified and breathless', 'happy'),
    'shock':    M(.16, -.08, 1.5, 1.03, 'surprised fearful', 'shocked, stunned'),
    'shy':      M(-.04, -.04, -1.5, .95, '', 'shy and hesitant', 'angry'),
    'plead':    M(.08, -.12, 0, 1.0, 'sad fearful', 'pleading desperately', 'happy'),
    'guilt':    M(-.05, -.10, -1, .95, 'sad', 'guilty and ashamed', 'happy'),
    'sad':      M(-.12, -.12, -1.5, .9, 'sad', 'deeply sad, heavy with sorrow', 'happy angry'),
    'wistful':  M(-.08, -.05, -1, .93, 'sad', 'wistful and melancholy', 'angry'),
    'weary':    M(-.10, -.08, -1, .92, 'sad', 'weary and drained', 'happy'),
    'grave':    M(-.05, -.08, 0, .94, '', 'grave and solemn', 'happy'),
    'tense':    M(.10, -.08, .5, 1.03, '', 'tense, suspenseful'),
    'mystery':  M(-.04, -.02, -1, .94, '', 'hushed and mysterious'),
    'flat':     M(-.08, -.02, -.5, 1.0, 'neutral', 'completely flat and emotionless', 'happy angry'),
}
# Words in a written direction that ask for a quieter reading than the family expects.
HUSHED = r'\b(quiet|quietly|calm|calmly|soft|softly|hushed|whisper\w*|murmur\w*|mutter\w*|low|serene|serenely|under (his|her|its) breath|subdued|restrained|measured|icy|cold|coldly|chill\w*|silky|resigned|matter-of-fact|steady|level)\b'
HOT = {'command', 'shout', 'urgent', 'indig', 'angry', 'fury', 'panic', 'fear', 'joy', 'excite', 'shock', 'gloat'}

# Face and aura shown while the line plays.
FACE = {**{k: 'smile' for k in 'joke tease wry sly smug gloat taunt warm fond content relief joy excite eager proud'.split()},
        **{k: 'frown' for k in 'sneer command cold menace annoy indig angry fury bitter disgust worry fear panic sad weary guilt'.split()}}
AURA = {**{k: 'amused' for k in 'joke tease wry sly smug gloat taunt dry'.split()}, **{k: 'pleased' for k in 'warm fond content relief joy excite eager proud'.split()},
        **{k: 'angry' for k in 'sneer command annoy indig angry fury bitter disgust menace'.split()}, **{k: 'sad' for k in 'sad wistful weary guilt plead'.split()},
        **{k: 'uneasy' for k in 'worry nervous fear panic grave tense scheme'.split()}, **{k: 'surprise' for k in 'surprise shock awe'.split()},
        **{k: 'formal' for k in 'formal firm cold'.split()}}
DRONES = {'chamlis', 'mawhrin', 'flere', 'worthil', 'loash', 'ship'}

# Body language while speaking.
MANNER = {**{k: 'hot' for k in 'command shout urgent indig angry fury panic gloat taunt annoy'.split()},
          **{k: 'big' for k in 'joy excite eager lively proud surprise shock'.split()},
          **{k: 'soft' for k in 'sad wistful weary guilt shy plead fond relief scheme mystery'.split()},
          **{k: 'cool' for k in 'cold menace dry sneer bitter disgust grave smug'.split()}}
