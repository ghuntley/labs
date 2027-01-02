"""Turns a story line into the script handed to the voice model."""
import re
from num2words import num2words
from moods import MOODS

SAY = {
    'Zampanò': 'Zampano', 'cafés': 'cafes', 'fiancée': 'fiancee', 'Muss es sein?': 'Mooss ess zine?', 'Unheimlich': 'Oon-hime-lick',
    'La Poubelle': 'La Poobell', 'Simone Weil': 'Simone Vay', 'Jung ': 'Yoong ', 'bat kol': 'baht kole', 'Kua ': 'Kwah ',
    'Heine ': 'High-nuh ', 'Rilke': 'Rilka', 'Chapter XXI': 'Chapter twenty-one', 'C.M.': 'C. M.', 'Mr.': 'Mister',
    'long s for the letter f': 'long ess for the letter eff',
    'will-o’-the-wisp': 'will of the wisp', 'draught': 'draft', 'moulding': 'molding', '’88': 'eighty-eight', '’93': 'ninety-three',
    'Care...': 'Care—', 'A-maze-ment': 'a, maze, ment', 'kilometre': 'kilometer', 'storey': 'story',
}
TAGS = {'breath': 'exhales'}
KEY = dict(tell='engaging storytelling', curio='intrigued', muse='thoughtful', wry='dry amusement', joke='joking', joy='joyful', eager='excited',
           smug='smug', warm='warm and tender', hope='hopeful', relief='relieved', calm='serene', awe='awestruck', shock='shocked', puzzle='puzzled',
           dread='ominous dread', grave='solemn', tense='tense', fear='frightened', panic='panicked', urgent='urgent', shout='shouting', firm='resolute',
           angry='angry', cross='irritated', bitter='bitter', cold='cold', plead='pleading', guilt='ashamed', sad='sad', grief='heartbroken',
           pain='in pain', weary='weary', hush='whispering', manic='frantic', prim='crisp and formal', flat='flat and numb')


def spoken(t):
    for a, b in SAY.items():
        t = t.replace(a, b)
    t = t.replace('’', "'")
    t = re.sub(r'(\d+):(\d\d)', lambda m: f'{num2words(int(m[1]))} {"oh " if m[2][0] == "0" else ""}{num2words(int(m[2]))}', t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: num2words(int(m[1]), to='ordinal'), t)
    t = re.sub(r'\b(1[6-9]\d\d)\b', lambda m: num2words(int(m[1]), to='year'), t)
    t = re.sub(r'\d+', lambda m: num2words(int(m[0])), t)
    t = re.sub(r'\[(\w+)\]', lambda m: f'[{TAGS.get(m[1], m[1])}]', t)
    return t.strip()


def bare(t):
    """The same words with no inline cues, for a last-resort take."""
    return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]', '', re.sub(r'</?\w+>', '', t))).strip()


SOFT = re.compile(r'whisper|hush|quiet|soft|murmur|under (his|her|my) breath|barely|restrain|contained|subdued|muted|faint', re.I)


def soft(l):
    return bool(SOFT.search(l['dir'] or ''))


def direction(l, plain=False, more=False):
    """The actor's note: the family of feeling, sharpened by the note written for this line."""
    say = MOODS[l['mood']]['say']
    if more:  # a second reading when the first fell flat
        return f"deeply {KEY[l['mood']]}, {l['dir']}".replace('’', "'").replace('deeply in pain', 'in real pain') if l['dir'] else f'intensely, {say}'
    if plain or not l['dir']:
        return say
    key, note = KEY[l['mood']], l['dir'].replace('’', "'")
    stem = key.split()[-1 if key.startswith('in ') else 0][:5].lower()
    return note if stem in note.lower() else f'{key}, {note}'


def script(l, how='note'):
    t = spoken(l['said'])
    if how == 'more':
        return f"[{direction(l, more=True)}] {t}"
    if how == 'bare':
        return f'[{direction(l, True)}] {bare(t)}'
    return f"[{direction(l, how == 'plain')}] {t}"


def seconds(l):
    """Roughly how long the line should take."""
    t = bare(spoken(l['said']))
    syl = sum(max(1, len(re.findall(r'[aeiouy]+', w.lower())) - (1 if w.lower().endswith('e') and len(w) > 3 else 0)) for w in re.findall(r"[A-Za-z']+", t))
    stops = len(re.findall(r'[.?!…—]+(?=\s)', t)) * 0.35 + t.count(',') * 0.15
    cues = l['said'].count('[') * 0.6
    return round(max(0.7, (syl / 3.75 + stops) / MOODS[l['mood']]['pace'] + cues), 2)
