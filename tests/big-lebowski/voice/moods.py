"""One entry for each mood in games/big-lebowski/js/core/moods.js. Every line has its own written direction;
the mood sets what the listener expects to hear (shift in arousal and valence from the speaker's resting
voice, emotion class), the pace, the loudness offset in the mix, and a plainer fallback direction for retakes."""


def M(aro, val, db=0.0, pace=1.0, emo='', plain='', avoid=''):
    return dict(aro=aro, val=val, db=db, pace=pace, emo=emo.split(), avoid=avoid.split(), plain=plain)


MOODS = {
    'calm':        M(-.04, .02, 0, .98, '', 'calm, natural and engaged', 'angry'),
    'warm':        M(0, .08, 0, .98, 'happy', 'warm and friendly', 'angry'),
    'tender':      M(-.06, .06, -1.5, .93, '', 'soft, tender and affectionate', 'angry'),
    'joy':         M(.18, .12, 1.5, 1.05, 'happy', 'overjoyed, delighted', 'sad angry'),
    'amused':      M(.08, .10, .5, 1.0, 'happy', 'genuinely amused, with a laugh in the voice', 'sad angry'),
    'wry':         M(.02, .04, 0, 1.0, '', 'wry, dryly amused'),
    'smug':        M(.05, .06, .5, .97, 'happy', 'smug and self-satisfied'),
    'playful':     M(.10, .10, .5, 1.03, 'happy', 'playful and teasing', 'sad angry'),
    'hopeful':     M(.05, .07, 0, 1.0, 'happy', 'hopeful and optimistic', 'angry'),
    'relieved':    M(-.05, .06, -.5, .95, '', 'relieved, letting go of tension', 'angry'),
    'awe':         M(.04, .05, 0, .94, '', 'filled with awe and wonder', 'angry'),
    'surprise':    M(.15, .02, 1, 1.05, 'surprised', 'surprised, taken aback'),
    'curious':     M(.04, .03, 0, 1.0, '', 'curious and interested'),
    'earnest':     M(.05, .02, 0, 1.0, '', 'earnest and sincere', 'angry'),
    'firm':        M(.06, -.05, 1, 1.0, '', 'firm and resolute'),
    'stern':       M(.10, -.08, 1, .98, 'angry', 'stern and severe', 'happy'),
    'defiant':     M(.15, -.06, 1.5, 1.0, 'angry', 'defiant and unyielding', 'sad'),
    'proud':       M(.10, .06, 1, .97, '', 'proud and triumphant', 'sad'),
    'cold':        M(0, -.10, 0, .97, '', 'cold and cutting', 'happy'),
    'menace':      M(-.04, -.10, 0, .92, '', 'low, menacing threat', 'happy'),
    'contempt':    M(.06, -.10, .5, .97, 'disgusted angry', 'sneering contempt'),
    'bitter':      M(.05, -.12, .5, .97, 'angry disgusted sad', 'bitter resentment', 'happy'),
    'irritated':   M(.12, -.10, 1, 1.03, 'angry disgusted', 'irritated and impatient'),
    'angry':       M(.22, -.12, 2.5, 1.05, 'angry', 'angry, forceful', 'happy sad'),
    'furious':     M(.28, -.12, 3, 1.05, 'angry', 'furious, shouting in rage', 'sad'),
    'urgent':      M(.20, -.06, 2, 1.1, '', 'urgent, fast and intense', 'sad'),
    'anxious':     M(.08, -.08, 0, 1.03, 'fearful', 'worried and anxious', 'happy'),
    'fear':        M(.14, -.12, .5, 1.05, 'fearful', 'frightened, trembling', 'happy'),
    'panic':       M(.24, -.12, 2, 1.1, 'fearful', 'panicking, terrified and breathless', 'happy'),
    'pleading':    M(.10, -.12, 0, 1.0, 'sad fearful', 'pleading desperately', 'happy'),
    'sad':         M(-.10, -.12, -1.5, .9, 'sad', 'deeply sad, heavy with sorrow', 'happy angry'),
    'grief':       M(-.06, -.14, -1, .88, 'sad', 'grief-stricken, close to tears', 'happy angry'),
    'weary':       M(-.10, -.07, -1, .92, 'sad', 'weary and drained', 'happy'),
    'wistful':     M(-.08, -.04, -1, .93, 'sad', 'wistful and melancholy', 'angry'),
    'guilty':      M(-.05, -.10, -1, .95, 'sad', 'guilty and ashamed', 'happy'),
    'pain':        M(.14, -.12, .5, .95, '', 'strained, wincing in pain', 'happy'),
    'solemn':      M(-.05, -.07, 0, .92, '', 'grave and solemn', 'happy'),
    'tense':       M(.10, -.08, .5, 1.03, '', 'tense and on edge'),
    'whisper':     M(-.08, 0, -4, .97, '', 'whispering quietly'),
    'flat':        M(-.08, -.02, -.5, 1.0, 'neutral', 'completely flat and emotionless', 'happy angry'),
    'smile':       M(.05, .10, .5, 1.0, 'happy', 'smiling warmly', 'angry sad'),
    'mellow':      M(-.08, .06, -.5, .92, '', 'mellow, relaxed and unhurried', 'angry'),
    'deadpan':     M(-.06, 0, -.5, .97, 'neutral', 'dry, deadpan understatement', 'angry'),
    'confused':    M(.05, -.04, 0, .97, '', 'confused, puzzled'),
    'exasperated': M(.14, -.08, 1, 1.05, 'angry disgusted', 'exasperated, at the end of patience'),
    'incredulous': M(.15, -.03, 1, 1.03, 'surprised', 'incredulous, in total disbelief'),
    'outraged':    M(.22, -.10, 2.5, 1.06, 'angry surprised', 'outraged, indignant, raising the voice', 'sad'),
    'excited':     M(.20, .08, 2, 1.08, 'happy surprised', 'excited, energetic', 'sad'),
    'scheming':    M(-.03, -.02, -1.5, .95, '', 'conspiratorial, low and scheming'),
    'pompous':     M(.10, .02, 1, .95, '', 'pompous, grand and self-important', 'sad'),
    'flustered':   M(.12, -.06, .5, 1.08, 'fearful', 'nervous and flustered'),
    'innocent':    M(.03, .06, 0, 1.0, 'happy', 'innocent, sweet and guileless', 'angry'),
    'bored':       M(-.10, -.04, -1, .93, '', 'bored and unimpressed', 'angry'),
    'dazed':       M(-.08, -.02, -1, .88, '', 'dazed, groggy and slow', 'angry'),
    'sly':         M(.02, .03, -.5, .97, '', 'sly, knowing, insinuating'),
    'sarcastic':   M(.04, -.03, 0, 1.0, '', 'dripping with sarcasm'),
    'folksy':      M(-.03, .06, 0, .93, '', 'folksy, warm and unhurried storytelling', 'angry'),
    'laugh':       M(.15, .12, 1, 1.0, 'happy', 'laughing while speaking', 'sad angry'),
    'shout':       M(.25, 0, 3, 1.05, '', 'shouting loudly', 'sad'),
    'groan':       M(.0, -.10, 0, .9, '', 'groaning in dismay', 'happy'),
}
# Words in a written direction that ask for a quieter reading than the mood expects.
HUSHED = r'\b(quiet|quietly|calm|calmly|soft|softly|hushed|whisper\w*|murmur\w*|mutter\w*|low|serene|serenely|under (his|her|its) breath|subdued|restrained|measured|icy|cold|coldly|chill\w*|silky|resigned|matter-of-fact|steady|level|through (his|her|clenched|gritted)? ?(teeth|gritted teeth))\b'
HOT = {'shout', 'urgent', 'outraged', 'angry', 'furious', 'panic', 'fear', 'joy', 'excited', 'defiant', 'laugh'}
COMIC = {'amused', 'playful', 'pleading', 'surprise', 'incredulous', 'exasperated', 'flustered', 'pompous'}
LEVEL = {'deadpan', 'flat', 'cold', 'calm', 'sad', 'weary', 'bored', 'dazed', 'mellow', 'whisper', 'menace'}
