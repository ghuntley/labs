"""How each direction in script.mjs is put to Fish Audio Drama 3, in the words a director would use,
and what a good take of it should measure.

say:   readings for spoken dialogue; a retake tries the next one
narr:  the reading for narration, which stays a storyteller's voice
more:  the note given when a take came out too flat
feel:  emotion2vec classes that count as hitting the mark
cue:   a sound that may open a longer spoken line
A:     expected change in arousal against the voice's plain read
V:     +1 for bright readings, -1 for dark ones
gain:  output level offset in dB
hot:   high-energy reads, where the naturalness and identity scorers are lenient
key:   the most dramatic readings, which always get a second take to choose from
"""
import re, zlib


def D(say, narr=None, more='more intense and expressive', feel=(), cue='', A=0.0, V=0, gain=0.0, hot=0, key=0):
    say = [say] if isinstance(say, str) else list(say)
    return dict(say=say, narr=narr or say[0], more=more, feel=tuple(feel), cue=cue, A=A, V=V, gain=gain, hot=hot, key=key)


MOODS = {
    # storytelling
    'tell': D(['conversational and engaged', 'easy, natural delivery'], 'engaging, measured storytelling', 'livelier and more engaged', A=0.02),
    'ask': D(['curious, probing question', 'inquiring, leaning in'], 'thoughtful, turning the question over', 'more curious and insistent', A=0.05),
    'grave': D(['grave and heavy', 'low, serious and weighty'], 'grave, weighty narration', 'heavier and more serious', ('sad',), A=-0.04, V=-1),
    'solemn': D(['solemn and ceremonial', 'slow, solemn oath'], 'solemn, stately narration', 'grander and more solemn', A=0.03, gain=1),
    'awe': D(['awestruck, full of wonder', 'breathless with amazement'], 'hushed awe and wonder', 'more awestruck and amazed', ('surprised', 'happy'), A=0.12, hot=1),
    'resolve': D(['firm, steely resolve', 'determined and unshakable'], 'quiet, firm determination', 'firmer and more determined', A=0.07, gain=0.5),
    # dread and tension
    'tense': D(['tense and wary', 'on edge, alert to danger'], 'taut, suspenseful narration', 'more tense and on edge', ('fearful',), A=0.1, hot=1),
    'urgent': D(['urgent and pressing, speaking fast', 'breathless urgency'], 'fast, urgent, gripping narration', 'faster and more urgent', ('fearful', 'angry'), A=0.18, gain=1.5, hot=1),
    'dread': D(['ominous, low and foreboding', 'hushed, dreadful'], 'ominous, foreboding narration, voice lowered', 'darker and more ominous', ('fearful', 'sad'), A=0.0, gain=-1, V=-1),
    'hush': D(['hushed, barely above a whisper', 'whispering softly'], 'hushed, intimate narration', 'quieter, closer to a whisper', A=-0.05, gain=-3),
    'fear': D(['frightened, voice shaking', 'terrified and breathless'], 'shaken, frightened recollection', 'much more frightened and panicked', ('fearful',), A=0.22, gain=0.5, V=-1, hot=1, key=1),
    'shock': D(['shocked disbelief', 'startled, caught off guard'], 'startled, sudden realisation', 'more shocked and startled', ('surprised', 'fearful'), A=0.2, gain=1.5, hot=1, key=1),
    'doubt': D(['skeptical and suspicious', 'doubtful, unconvinced'], 'doubtful, turning it over suspiciously', 'more skeptical and suspicious', A=0.05),
    # sorrow
    'sad': D(['with heavy sadness', 'sorrowful and subdued'], 'sorrowful, heavy-hearted narration', 'sadder and heavier', ('sad',), A=-0.08, gain=-1, V=-1),
    'grief': D(['grief-stricken, voice breaking', 'choked up with grief, barely holding it together'], 'grief-stricken, voice thick with loss', 'more grief-stricken, let the voice break', ('sad',), A=-0.08, gain=-1.5, V=-1, key=1),
    'weary': D(['weary and exhausted', 'tired, resigned'], 'weary, tired narration', 'more weary and drained', ('sad',), 'sighs', A=-0.1, gain=-1, V=-1),
    'bitter': D(['bitter and resentful', 'sour, bitter resentment'], 'bitter, resentful recollection', 'more bitter and resentful', ('disgusted', 'angry', 'sad'), A=0.02, V=-1),
    'plead': D(['pleading desperately', 'begging, imploring'], 'imploring, desperate', 'more desperate and pleading', ('sad', 'fearful'), A=0.12, gain=0.5, V=-1, hot=1, key=1),
    'pain': D(['strained, in pain', 'gasping through pain, teeth clenched'], 'strained, pained recollection', 'more pained and strained', ('sad', 'fearful'), A=0.1, V=-1, hot=1, key=1),
    # force
    'angry': D(['angry, raising the voice', 'furious, through gritted teeth'], 'angry, heated recollection', 'much angrier and louder', ('angry',), A=0.24, gain=2, V=-1, hot=1, key=1),
    'rage': D(['roaring with fury', 'explosive rage, shouting'], 'furious, raging recollection', 'far more furious, shout it', ('angry',), A=0.34, gain=3, V=-1, hot=1, key=1),
    'shout': D(['shouting loudly over the din of battle', 'yelling at the top of the lungs'], 'shouting', 'much louder, really shout', ('angry', 'fearful'), A=0.3, gain=3, hot=1, key=1),
    'cmd': D(['commanding, with absolute authority', 'sharp, forceful order'], 'commanding', 'more forceful and commanding', ('angry',), A=0.15, gain=1.5, hot=1),
    'rite': D(['thundering ritual incantation', 'booming, fervent incantation'], 'fervent, incantatory', 'more powerful and fervent', ('angry',), A=0.2, gain=2, hot=1, key=1),
    'cold': D(['icy calm, cold and controlled', 'cold, clipped and merciless'], 'cold, detached narration', 'colder and harder', A=0.0, V=-1),
    'menace': D(['low and menacing', 'slow, dangerously quiet threat'], 'low, menacing narration', 'more menacing and threatening', ('angry',), A=0.06, V=-1, key=1),
    'scorn': D(['dripping with contempt', 'sneering, scornful'], 'contemptuous, disdainful narration', 'more contemptuous and scornful', ('disgusted', 'angry'), A=0.12, gain=0.5, V=-1, hot=1),
    # warmth and wit
    'joke': D(['joking, with a grin in the voice', 'playful and amused, teasing'], 'amused, playful storytelling', 'more amused and playful', ('happy',), 'chuckles', A=0.16, gain=0.5, V=1, hot=1, key=1),
    'wry': D(['dry, wry amusement', 'deadpan sarcasm'], 'dry, wry narration with a hint of amusement', 'drier and more sardonic', ('happy',), A=0.07, V=1),
    'warm': D(['warm and kind', 'warm, affectionate'], 'warm, fond recollection', 'warmer and kinder', ('happy',), A=0.04, V=1),
    'tender': D(['tender and intimate', 'soft, gentle and loving'], 'tender, gentle recollection', 'softer and more tender', ('happy', 'sad'), A=-0.04, gain=-1.5, V=1),
    'relief': D(['relieved, letting out a breath', 'with heartfelt relief'], 'relieved, tension easing', 'more relieved', ('happy',), 'sighs', A=0.0, V=1),
    'joy': D(['overjoyed and delighted', 'with bright, joyful excitement'], 'joyful, delighted', 'more joyful and excited', ('happy',), 'laughs', A=0.24, gain=1.5, V=1, hot=1, key=1),
    'eager': D(['eager and excited', 'keen, brimming with enthusiasm'], 'eager, quickening', 'more eager and excited', ('happy', 'surprised'), A=0.15, gain=0.5, V=1, hot=1),
    'proud': D(['proud and dignified', 'with ringing pride'], 'proud, stirring narration', 'prouder and grander', ('happy',), A=0.12, gain=1, V=1, hot=1),
    'smug': D(['smug and self-satisfied', 'haughty, condescending'], 'smug, self-satisfied', 'smugger and more superior', ('happy',), A=0.08, V=1),
    'sly': D(['sly and insinuating', 'silky, cunning, conspiratorial'], 'sly, knowing narration', 'slyer and more insinuating', ('happy',), A=0.06, gain=-0.5),
    'gloat': D(['gloating with cruel delight', 'triumphant, savouring the victory'], 'gloating', 'more gleeful and triumphant', ('happy',), 'chuckles', A=0.16, gain=1, V=1, hot=1, key=1),
    # deliberately lifeless
    'flat': D(['flat, emotionless monotone', 'completely flat and mechanical'], 'flat, emotionless', 'flatter and more monotone', ('neutral',), A=-0.08),
    'daze': D(['dazed, slow and entranced', 'hollow, distant, as if in a trance'], 'dazed and distant', 'slower and more dazed', A=-0.06, gain=-1),
}


def sentences(t):
    return [s for s in re.split(r'(?<=[.!?])\s+(?=[A-Z])', t) if s]


def note(seg, take=0, level=0):
    """level: +1 pushes harder after a flat take, -1 eases off after an overdone one."""
    d = MOODS[seg['mood']]
    if seg['role'] == 'narr' and level <= 0: n = d['narr']
    else: n = d['say'][(zlib.crc32(seg['t'].encode()) + take) % len(d['say'])]
    push = (1 if seg['k'] > 1 else -1 if seg['k'] < 1 else 0) + level
    if push > 0: return f"{n}, {d['more']}"
    if push < 0: return f'{n}, but understated'
    return n


def cue(seg):
    """A sigh or a chuckle now and then, where a spoken line has room for it."""
    c = MOODS[seg['mood']]['cue']
    if not c or seg['role'] != 'say' or seg.get('turn') or len(seg['t']) < 28: return ''
    return c if zlib.crc32(seg['t'].encode()) % 3 == 0 else ''


def direct(seg, text, take=0, level=0):
    """The prompt for one segment. `text` is the spoken form of seg['t']."""
    n = note(seg, take, level)
    c = cue(seg) if take == 0 else ''
    # a single prefix fades over a long line, so the note is restated at later sentences
    out, run = [], 0
    for i, s in enumerate(sentences(text)):
        if i == 0 or run > 45: out.append(f'[{n}] {s}'); run = 0
        else: out.append(s)
        run += len(s)
    body = (f'[{c}] ' if c else '') + ' '.join(out)
    # alternate between the two ways of giving direction, so retakes differ
    return f'Direction: {n}.\nLine: {body}' if (take + zlib.crc32(text.encode())) % 2 == 0 else body
