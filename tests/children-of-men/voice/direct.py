"""How each mood in js/core/moods.js is judged and mixed.

Every line has its own director's note in notes.txt, which Fish Audio Drama 3
reads ahead of the words. The table here says what that mood should sound like
to the automatic listener, how loud it sits in the mix, and what plainer note
to fall back on if the written one keeps failing.
"""
import os, re
from collections import namedtuple

HERE = os.path.dirname(os.path.abspath(__file__))

# gain: dB in the mix. ar, va: intended shift in arousal and valence from the voice at rest.
# strength: 0..3. plain: a fallback note.
M = namedtuple('Mood', 'gain ar va strength plain')


MOODS = {
    'calm': M(0, 0.0, 0.0, 0, 'calm, natural and engaged'),
    'flat': M(-0.5, -0.05, -0.03, 0, 'flat and emotionless'),
    'curious': M(0, 0.05, 0.02, 1, 'curious and interested'),
    'earnest': M(0.5, 0.06, 0.0, 1, 'earnest and sincere'),
    'warm': M(0, 0.03, 0.1, 1, 'warm and affectionate'),
    'hopeful': M(0.5, 0.06, 0.08, 1, 'hopeful and gently optimistic'),
    'relieved': M(0, 0.0, 0.08, 1, 'relieved, letting go of tension'),
    'smile': M(0.5, 0.07, 0.12, 1, 'smiling warmly'),
    'amused': M(0.5, 0.1, 0.14, 2, 'genuinely amused, with a laugh in the voice'),
    'playful': M(1, 0.12, 0.12, 2, 'playful and teasing'),
    'wry': M(0, 0.03, 0.05, 1, 'dry, wry amusement'),
    'smug': M(0, 0.05, 0.06, 1, 'smug and self-satisfied'),
    'joy': M(2, 0.2, 0.16, 3, 'overjoyed and delighted'),
    'tender': M(-1.5, -0.04, 0.04, 1, 'soft, tender and loving'),
    'whisper': M(-4, 0.0, 0.0, 1, 'whispering quietly'),
    'wistful': M(-1, -0.05, -0.03, 1, 'wistful and nostalgic'),
    'sad': M(-1.5, 0.0, -0.1, 2, 'with heavy sadness'),
    'weary': M(-1.5, -0.06, -0.06, 1, 'weary and tired'),
    'guilty': M(-1, -0.03, -0.08, 1, 'guilty and ashamed'),
    'pleading': M(0.5, 0.12, -0.08, 2, 'pleading desperately'),
    'grief': M(0, 0.0, -0.12, 3, 'grief-stricken, close to tears'),
    'pain': M(0.5, 0.12, -0.12, 3, 'strained, in pain'),
    'firm': M(1, 0.08, -0.04, 1, 'firm and resolute'),
    'stern': M(1, 0.1, -0.07, 1, 'stern and severe'),
    'cold': M(0, 0.0, -0.08, 1, 'cold and controlled'),
    'menace': M(0, 0.04, -0.1, 2, 'low and menacing'),
    'defiant': M(1.5, 0.14, -0.06, 2, 'defiant and unyielding'),
    'irritated': M(1, 0.14, -0.08, 2, 'irritated and impatient'),
    'angry': M(2.5, 0.2, -0.12, 3, 'angry, raising the voice'),
    'furious': M(3.5, 0.28, -0.14, 3, 'furious, shouting in rage'),
    'contempt': M(0.5, 0.1, -0.1, 2, 'dripping with contempt'),
    'bitter': M(0, 0.03, -0.1, 1, 'bitter and resentful'),
    'anxious': M(0, 0.1, -0.07, 1, 'anxious and worried'),
    'tense': M(0, 0.05, -0.07, 1, 'tense and on edge'),
    'urgent': M(1.5, 0.18, -0.05, 2, 'urgent and pressing, speaking fast'),
    'fear': M(1.5, 0.18, -0.12, 3, 'frightened, voice shaking'),
    'panic': M(2.5, 0.26, -0.12, 3, 'panicking, terrified'),
    'surprise': M(1, 0.16, 0.02, 2, 'surprised and startled'),
    'awe': M(0, 0.04, 0.06, 1, 'hushed awe and wonder'),
    'proud': M(1, 0.1, 0.06, 1, 'proud and confident'),
    'solemn': M(0, -0.02, -0.06, 1, 'solemn and grave'),
}


# A standing note for voices the model would otherwise let drift.
PERSONA = {
    'theoboy': 'a twelve-year-old English schoolboy',
    'xanboy': 'a twelve-year-old English schoolboy',
    'daisy': 'a frail elderly woman',
    'of': 'an elderly English woman',
}


# Voices the model holds less firmly. They are sampled more cautiously, several
# times over, and every take is kept so the youngest-sounding can be chosen.
CAREFUL = {'theoboy': 4, 'xanboy': 4}
CAREFUL_OPT = {'temperature': 0.7, 'top_p': 0.7}


def voice_of(role):
    """The diary is Theo's own, so narration is in his voice."""
    return 'theo' if role == 'narr' else role


def notes():
    out = {}
    for ln in open(os.path.join(HERE, 'notes.txt'), encoding='utf8'):
        p = [s.strip() for s in ln.split(' | ')]
        if len(p) >= 3 and not ln.startswith('#'): out[p[0]] = (p[1], p[2])
    return out


def split_note(note):
    m = re.match(r'\[([^\]]+)\]\s*(.*)', note)
    return (m[1], m[2]) if m else ('', note)


def feel(role, mood):
    """What the listener should hear. A narrator recalls feeling, so the extremes are tempered."""
    m = MOODS[mood]; k = 0.6 if role == 'narr' else 1.0
    f = {}
    if abs(m.ar) >= 0.03: f['aro'] = round(m.ar * k, 3)
    if abs(m.va) >= 0.03: f['val'] = round(m.va * k, 3)
    if mood == 'whisper': f['hush'] = 1
    elif mood != 'flat': f['live'] = 1
    return f


def gain(role, mood):
    return MOODS[mood].gain * (0.5 if role == 'narr' else 1.0)


# What to ask for when a take falls short of its mood.
MORE = {
    'amused': 'more amused, with a smile in the voice', 'playful': 'more playful and lively', 'joy': 'much happier and more excited',
    'whisper': 'whisper it for real, no voice at all', 'sad': 'sadder and heavier', 'pleading': 'more desperate and pleading',
    'grief': 'more heartbroken, closer to tears', 'pain': 'more strained, in greater pain', 'menace': 'more menacing and threatening',
    'defiant': 'more defiant and forceful', 'irritated': 'more irritated and impatient', 'angry': 'angrier and more heated',
    'furious': 'far more furious, shouting', 'contempt': 'more contemptuous and scornful', 'urgent': 'more urgent and pressing',
    'fear': 'more frightened and shaken', 'panic': 'more panicked and terrified', 'surprise': 'more surprised and startled',
    'smile': 'warmer, smiling more', 'warm': 'warmer and more affectionate', 'hopeful': 'more hopeful', 'tender': 'softer and more tender',
    'weary': 'wearier and more drained', 'wistful': 'more wistful', 'guilty': 'more ashamed', 'firm': 'firmer', 'stern': 'sterner and harder',
    'cold': 'colder', 'bitter': 'more bitter', 'anxious': 'more anxious', 'tense': 'more tense', 'awe': 'more awestruck',
    'proud': 'prouder', 'solemn': 'more solemn and grave', 'earnest': 'more earnest', 'smug': 'smugger', 'wry': 'drier and more amused',
    'curious': 'more curious', 'relieved': 'more relieved', 'flat': 'flatter and more emotionless', 'calm': 'calmer',
}
