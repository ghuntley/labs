"""How each direction in d1..d5.txt is put to Fish Audio Drama 3, in a director's words.

say    readings for dialogue; a retake tries the next
narr   the narrator's reading, which stays a storyteller's voice
push   the reading tried when a take came out too flat
fam    which of the speaker's reference clips suits it (see refs.py)
cue    a sound that may open the line"""
import os, re, zlib

HERE = os.path.dirname(os.path.abspath(__file__))


def D(say, narr, push, fam='', cue=''):
    return dict(say=say.split(' / '), narr=narr, push=push, fam=fam, cue=cue)


DIR = {
    # the storyteller
    'tell':    D('natural and engaged / easy, conversational', 'engaging, warm storytelling', 'livelier and more engaged'),
    'lore':    D('explaining with interest', 'a curious, companionable aside from the narrator', 'with more curiosity and charm'),
    'guide':   D('inviting and clear', 'inviting, clear guidance from the narrator', 'warmer and more inviting'),
    'title':   D('stately and grave', 'stately, cinematic chapter announcement', 'grander, more cinematic announcement'),
    'epic':    D('with grand, rising conviction / solemn and momentous, building in power', 'grand, stirring and powerful narration', 'with overwhelming grandeur and power', 'hot'),
    'wonder':  D('awestruck, full of wonder / hushed amazement', 'hushed wonder and awe', 'breathless with awe and wonder'),
    'grave':   D('grave and solemn / low, serious and weighty', 'grave, solemn narration', 'heavier, darker and more solemn', 'low'),
    'ominous': D('ominous, low and foreboding', 'ominous, foreboding narration, voice lowered', 'darker, slower and more ominous', 'low'),
    'tense':   D('tense and on edge / taut, wary of danger', 'taut, suspenseful narration', 'more tense, gripping suspense'),
    'hush':    D('hushed, barely above a whisper / softly, so no one overhears', 'soft, intimate narration, sharing a secret', 'quieter, closer to a whisper'),
    'muse':    D('thoughtful and reflective / musing aloud', 'thoughtful, reflective narration', 'more pensive and reflective'),
    # light
    'wry':     D('dry, wry amusement / deadpan, with a knowing smile', 'dry, wry narration with a hint of amusement', 'drier and more sardonic, clearly amused'),
    'joke':    D('joking, with a grin in the voice / playful and amused', 'amused, playful storytelling', 'much more amused and playful, enjoying the joke', 'glad'),
    'laugh':   D('laughing with delight / thoroughly amused', 'amused, delighted narration', 'bursting with laughter and delight', 'glad', 'laughs'),
    'joy':     D('overjoyed and excited / with bright, joyful excitement', 'joyful, delighted narration', 'ecstatic, bursting with joy', 'glad'),
    'triumph': D('triumphant and exultant / ringing with triumph', 'triumphant, stirring narration', 'fiercely triumphant, savouring the victory', 'hot'),
    'warm':    D('warm and kind / gently, with a smile in the voice', 'warm, fond narration', 'warmer, kinder and more affectionate'),
    'eager':   D('eager and enthusiastic / keen, brimming with excitement', 'eager, quickening narration', 'much more eager and excited', 'glad'),
    'smug':    D('smug and self-satisfied / savouring the upper hand', 'knowing narration, savouring the turn', 'smugger, dripping with self-satisfaction'),
    'sly':     D('sly and insinuating / silky and conspiratorial', 'sly, knowing narration', 'slyer, more cunning and insinuating'),
    'pomp':    D('pompous and self-important / grandly, full of self-regard', 'mock-pompous narration', 'absurdly pompous and grandiose'),
    # inquiry and resolve
    'ask':     D('genuinely curious / inquiring with interest', 'curious, posing the question to the listener', 'more curious and intrigued'),
    'probe':   D('pointed, suspicious questioning / probing, testing the answer', 'suspicious, probing narration', 'sharper and more suspicious'),
    'calm':    D('calm, with quiet confidence / composed and unhurried', 'calm, assured narration', 'utterly calm and assured'),
    'firm':    D('firm and decisive / with steely resolve', 'firm, resolute narration', 'firmer, harder and more forceful'),
    'command': D('sharp, loud command / commanding loudly with authority', 'commanding narration', 'much more forceful and commanding', 'hot'),
    'passion': D('impassioned and intense / passionate, raising the voice', 'impassioned, rising narration', 'far more passionate and intense', 'hot'),
    'rite':    D('solemn, ceremonial incantation / intoning with fervent ceremony', 'solemn, ceremonial narration', 'thundering, fervent ritual proclamation'),
    # edge
    'irked':   D('irritated and impatient / exasperated', 'exasperated narration', 'more irritated and snappish'),
    'angry':   D('angry and indignant / angry, raising the voice', 'angry, heated narration', 'much angrier and louder', 'hot'),
    'rage':    D('furious, explosive rage / roaring with fury', 'furious narration', 'in a towering rage, shouting', 'hot'),
    'menace':  D('low and menacing / slow, dangerously quiet threat', 'low, menacing narration', 'colder, quieter and far more menacing'),
    'cold':    D('cold and dismissive / icy, clipped calm', 'cold, clipped narration', 'icier and more contemptuous'),
    'scorn':   D('contemptuous and scornful / sneering with disgust', 'disdainful narration', 'with withering, open contempt'),
    # alarm
    'shock':   D('shocked and astonished / gasping in disbelief', 'startled, sudden realisation', 'utterly shocked and incredulous'),
    'urgent':  D('urgent and alarmed, speaking fast / pressing, breathless urgency', 'fast, urgent narration', 'faster, more urgent and alarmed', 'hot'),
    'worry':   D('worried and uneasy / anxious, hesitant', 'uneasy, anxious narration', 'much more anxious and worried'),
    'fear':    D('frightened and desperate / terrified, voice shaking', 'shaken, frightened narration', 'panicked and terrified'),
    # sorrow
    'sad':     D('deeply sad and heavy-hearted / sorrowful, voice heavy with grief', 'sorrowful, heavy-hearted narration', 'heartbroken, voice close to breaking', 'low'),
    'sigh':    D('weary and resigned / tired, giving in', 'weary, resigned narration', 'utterly weary and defeated', 'low', 'sighs'),
    'regret':  D('rueful and disappointed / with quiet regret', 'rueful narration, a touch of regret', 'more rueful and disappointed'),
    # deliberately lifeless
    'flat':    D('flat, bored monotone / bored, mechanical and indifferent', 'flat, lifeless narration', 'completely flat and bored'),
}
NARR_PUSH = {'epic': 'stirring, powerful and momentous narration', 'sad': 'deeply sorrowful, mournful narration', 'fear': 'alarmed, frightened narration',
             'triumph': 'exultant, victorious narration', 'joke': 'amused, playful narration', 'tense': 'gripping, suspenseful narration',
             'cold': 'cold, hard narration', 'passion': 'impassioned, stirring narration', 'angry': 'indignant, heated narration',
             'urgent': 'breathless, urgent narration', 'shock': 'astonished narration', 'scorn': 'scornful, disdainful narration',
             'rage': 'furious narration', 'command': 'forceful, commanding narration', 'joy': 'joyful, delighted narration',
             'eager': 'eager, excited narration', 'laugh': 'amused narration', 'rite': 'solemn, incantatory narration'}

# A touch of each principal's habitual manner, added to their milder lines.
MANNER = {
    'Gaal': 'earnest young man', 'Seldon': 'gentle old scholar', 'Jerril': 'smooth and affable', 'Avakim': 'dry and precise',
    'Advocate': 'prosecutorial', 'Chen': 'soft, sparing, aristocratic', 'Hardin': 'easygoing and unflappable', 'Hardin3': 'seasoned and unflappable',
    'Pirenne': 'fussy academic', 'Rodric': 'bluff soldier', 'Fara': 'slow and ponderous', 'Dorwin': 'languid, affected aristocrat',
    'Lee': 'gruff', 'Lee3': 'gruff old fixer', 'Sermak': 'fiery young agitator', 'Verisof': 'genial and urbane', 'Lepold': 'boyish',
    'Wienis': 'dangerous aristocrat', 'Bort': 'excitable', 'Aporat': 'sonorous priest', 'Ponyets': 'roguish salesman',
    'Master': 'petulant ancient ruler', 'Gorov': 'earnest and stubborn', 'Pherl': 'soft and calculating', 'Mallow': 'blunt, laconic captain',
    'Sutt5': 'icy and precise', 'Twer': 'anxious and talkative', 'Parma': 'melodramatic preacher', 'Asper': 'wheedling and crafty',
    'Licia': 'haughty', 'Barr': 'weary, dignified old man', 'Tech': 'vain and fussy', 'Jael': 'worldly old operator',
}
MILD = {'tell', 'ask', 'probe', 'calm', 'firm', 'muse', 'wry', 'sly', 'smug', 'cold', 'warm', 'grave', 'pomp', 'irked'}
SOUNDS = ('sighs', 'laughs', 'short pause')


def notes():
    """Hand-written direction for particular lines: `id | direction` or `id | = full prompt`."""
    out = {}
    for row in open(os.path.join(HERE, 'notes.txt'), encoding='utf8'):
        if '|' in row and not row.startswith('#'):
            k, v = row.split('|', 1); out[k.strip()] = v.strip()
    return out


NOTES = notes()


def brief(who, mood, kind, text, take=0, push=False):
    d = DIR[mood]
    if who == 'N':
        if push: return NARR_PUSH.get(mood, d['push'])
        if kind == 'detail' and mood not in ('lore', 'tell'): return 'lightly, ' + d['narr']
        return d['narr']
    if push: return d['push']
    n = d['say'][(zlib.crc32(text.encode()) + take) % len(d['say'])]
    return f"{n}, {MANNER[who]}" if mood in MILD and who in MANNER and take == 0 else n


def d_push(who, mood): return NARR_PUSH.get(mood, DIR[mood]['push']) if who == 'N' else DIR[mood]['push']


def lead(n, words, cue='', again=False):
    # One note fades over a long line, so strong readings restate it at a later sentence.
    out, run = [], 0
    for i, s in enumerate(re.split(r'(?<=[.!?])\s+(?=[A-Z])', words)):
        if i == 0: out.append(f'[{n}] ' + (f'[{cue}] ' if cue else '') + s)
        elif again and run > 50: out.append(f'[{n}] {s}'); run = 0
        else: out.append(s)
        run += len(s)
    return ' '.join(out)


def prompt(lid, who, mood, kind, text, take=0, push=False, say=lambda t: t, again=False):
    """The prompt for one take. `say` respells the spoken words, leaving directions alone."""
    own = NOTES.get(lid, '')
    words = say(text)
    if own.startswith('='):
        full = ''.join(p if p[:1] in '[<' else say(p) for p in re.split(r'(\[[^\]]*\]|<[^>]*>)', own[1:].strip()))
        tags = [t for t in re.findall(r'\[([^\]]*)\]', full) if t not in SOUNDS]
        if take == 0 or push: return full
        arc = tags[0] if len(tags) == 1 else f'{tags[0]}, then {tags[-1]}'
        return f'[{arc}] {words}' if take == 1 else f'[{brief(who, mood, kind, text, take)}] {words}'
    again = again and take < 2
    if own and push: return lead(f'{own}, {d_push(who, mood)}', words, again=again)
    if own and take < 2: return lead(own, words, again=again)
    n = brief(who, mood, kind, text, take, push)
    c = DIR[mood]['cue'] if who != 'N' and take == 0 and not push else ''
    return lead(n, words, c, again)
