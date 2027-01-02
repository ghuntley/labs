"""Turns written lines into text the voice model reads well."""
import re

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()

def num(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('-' + ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + ' hundred' + (' and ' + num(n % 100) if n % 100 else '')
    return num(n // 1000) + ' thousand' + ((' and ' if n % 1000 < 100 else ' ') + num(n % 1000) if n % 1000 else '')

def year(n): return num(n // 100) + ' ' + (num(n % 100) if n % 100 >= 10 else 'oh ' + num(n % 100))

# Whole phrases, applied first.
PHRASES = [
    ('Now lat us ryde, and herkneth what I seye.', 'Now lat us ride, and herkneth what I say.'),
    ('Mare Infinitus', 'Mah-ray Infinitus'),
    ('AIDS II', 'AIDS two'), ('TC²', 'T C squared'), ('A.D. 1795', 'A D seventeen ninety-five'),
    ("The Dying Earth X", 'The Dying Earth Ten'), ("'38", 'thirty-eight'), ('07:30', 'oh seven thirty'), ('02:15', 'oh two fifteen'),
    ("gray-hair'd", 'gray-haired'), ("'casted", 'casted'), ('pre-Hegira', 'pre-Hejira'),
    ('BLESSED BE SHE. BLESSED BE THE MOTHER OF OUR SALVATION. BLESSED BE THE INSTRUMENT OF OUR ATONEMENT.',
     'Blessed be she! Blessed be the mother of our salvation! Blessed be the instrument of our atonement!'),
]

# Single words: abbreviations spelled out and invented names respelled.
WORDS = {
    'FORCE': 'Force', 'HTN': 'H T N', 'HS': 'H S', 'SDF': 'S D F', 'BB': 'Bee Bee',
    'AllWeb': 'All Web', 'TransWeb': 'Trans Web', 'TechnoCore': 'Techno Core', 'Worldweb': 'World Web', 'Firstsite': 'First Site',
    'Duré': 'Durray', 'Schrön': 'Shrone', 'Mnemosyne': 'Nemosinee', 'Hegira': 'Hejira', 'Silenus': 'Syleenus', 'Pacem': 'Pahtchem',
    'Hrothgar': 'Rothgar', 'Cislunar': 'Sis-lunar', 'Perecebo': 'Peresaybo', 'Sempervirens': 'Semper-vyrens',
    'cybrid': 'sybrid', 'cybrids': 'sybrids', 'comlog': 'com log', 'datumplane': 'datum plane', 'deathwand': 'death wand',
    'deathwands': 'death wands', 'hellwhip': 'hell whip', 'hellwhips': 'hell whips', 'windwagon': 'wind wagon', 'treeship': 'tree ship',
    'treeships': 'tree ships', 'seedship': 'seed ship', 'fatline': 'fat line', 'Fatline': 'Fat line', 'farcaster': 'far caster',
    'holodramas': 'holo dramas', 'shiptime': 'ship time', 'indigenies': 'indigenees', 'tricorne': 'tricorn', 'flechette': 'fleshet',
}
WORD_RE = re.compile(r"(?<![\w-])(" + '|'.join(sorted(map(re.escape, WORDS), key=len, reverse=True)) + r")(?![\w])")
STUTTER = re.compile(r'\b((?:[A-Za-z]{1,2}-)+)([A-Za-z]+)')

def stutters(t): return any(m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) for m in STUTTER.finditer(t))

def stutter(m):
    # "g-g-going" -> "guh, guh, going", for when bare stuttered letters are skipped
    reps, word = m.group(1), m.group(2)
    bit = reps.split('-')[0].lower()
    sound = {'g': 'guh', 'f': 'fuh', 'l': 'luh', 'd': 'duh', 'm': 'muh', 'c': 'kuh', 'k': 'kuh', 'p': 'puh', 'i': 'ih', 'h': 'huh', 'sh': 'shuh', 's': 'suh'}.get(bit, bit + 'uh')
    out = ', '.join([sound] * reps.count('-') + [word])
    return out[0].upper() + out[1:] if m.string[:m.start()].rstrip()[-1:] in ('', '.', '!', '?') else out

def speak(t, spell=False):
    t = t.strip()
    for a, b in PHRASES: t = t.replace(a, b)
    t = re.sub(r'\bM\. (?=Lamia)', 'Miz ', t)
    t = re.sub(r'\bM\. ', 'Mister ', t)
    t = re.sub(r'\bDr\. ', 'Doctor ', t)
    t = re.sub(r'\b(1[78]\d\d)\b', lambda m: year(int(m.group(1))), t)
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(int(m.group().replace(',', ''))), t)
    if spell: t = STUTTER.sub(lambda m: stutter(m) if m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) else m.group(0), t)
    t = WORD_RE.sub(lambda m: WORDS[m.group(1)], t)
    if '/' in t:  # dolphin speech
        t = ' '.join(w[0].upper() + w[1:] + ('' if w[-1] in '.?!' else '.') for w in (x.strip().replace('-', ' ') for x in t.split('/')))
    t = re.sub(r'^"([^"]*)"$', r'\1', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[0].islower(): t = t[0].upper() + t[1:]
    if t and t.rstrip('"')[-1:] not in ('.', '!', '?'): t = t.rstrip(',;:') + '.'
    return t
