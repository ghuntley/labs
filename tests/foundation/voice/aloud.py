"""Turns written Chronicle text into what the cast reads aloud."""
import re
from num2words import num2words

PHRASES = [
    ('Born 11,988 G.E., died 12,069 (−79 to 1 F.E.), to', 'Born in eleven thousand, nine hundred and eighty-eight of the Galactic Era. Died in twelve thousand and sixty-nine, '
     'that is, from seventy-nine years before the Foundational Era to its first year. Born to'),
    ('published in 1020 F.E. by the Encyclopedia Galactica Publishing Co. on', 'published in ten twenty of the Foundational Era by the Encyclopedia Galactica Publishing Company on'),
    ('spelling TAXIS TO ALL POINTS.', 'spelling: Taxis to all points.'),
    ('Eyes, arms (grapples), fists (atom blasts), heart, voice, breath (ventilation) and soul,', 'Eyes. Arms, the grapples. Fists, the atom blasts. Heart, voice, breath, the ventilation. And soul,'),
    ('March 14th', 'March the fourteenth'), ('61 Cygni', 'sixty-one Cygni'), ('Planet V.', 'Planet Five.'),
    ('Cleon II', 'Cleon the Second'), ('Cleon I,', 'Cleon the First,'), ('Lepold I', 'Lepold the First'),
    ('Glyptal IV', 'Glyptal Four'), ('Orsha II', 'Orsha Two'),
    ('three letters: K S P.', 'three letters: K, S, P.'), ('KSP', 'K S P'), ('with UV', 'with U V'),
    ('Q-beam', 'cue beam'), ('Dr. ', 'Doctor '), ("'visor", 'visor'), ('per cent', 'percent'),
    ('Giddy-ap', 'Giddy up'), ('Ex-Minister', 'Ex Minister'), ('You ah looking', 'You are looking'), ("ahn't", "aren't"),
]
# Respelt for the voice only; the listener still expects the ordinary spelling.
SAY = {
    'Gaal': 'Gahl', 'Hari': 'Harry', 'Wienis': 'Weenis', 'Pirenne': 'Pirenn',
    'Jael': 'Jayel', 'Jaim': 'Jame', 'Twer': 'Twair', 'Linge': 'Linj', 'Nyak': 'Nye-ack', 'Commdora': 'Commodora', 'Commdor': 'Commodor',
    'Pluema': 'Plooayma', 'Lepold': 'Leepold', 'Zeonian': 'Zeeonian', 'Daribow': 'Daribo',
    'Poly': 'Polly', 'Les': 'Less', 'Jorane': 'Jorain', 'Licia': 'Lisha', 'Lucreza': 'Lucrayza', 'Bler': 'Blair', 'Grun': 'Groon',
    'Smyrno': 'Smurno', 'Smyrnian': 'Smurnian', 'Synnax': 'Sinnax', 'Pherl': 'Furl', 'Sutt': 'Sut', 'Lera': 'Leera',
    'Cygni': 'Signee', 'haut': 'hote', 'Haut': 'Hote', 'Vandyke': 'Van Dyke', 'storey': 'story',
    'visigraphed': 'vizzy-graphed', 'visiphone': 'vizzy-phone', 'visiplate': 'vizzy-plate', 'trimensional': 'try-mensional',
    'Puissant': 'Pweessant', 'lorgnettes': 'lornyets', 'desuetude': 'desswitoode', 'Debarkation': 'Deebarkation',
    # Lord Dorwin's affectation
    'Hahdin': 'Hah-din', 'foah': 'faw', 'gweat': 'gwait', 'yoahs': 'yaws', 'bahbawous': 'bah-bawous', 'thowoughly': 'thuh-wuh-ly',
    'heah': 'hee-ah', 'Pewiphewy': 'Pewiffewy', 'othah': 'uthah', 'cowwect': 'cuh-wect', 'insuffewably': 'insuffa-wably',
    'cwude': 'cwood', 'weally': 'wee-ally', 'undahstand': 'undah-stand', 'moah': 'maw', 'oah': 'our', 'powah': 'pow-ah',
}
SENSE = [('has read ', 'has red '), ('have read ', 'have red '), ('lead-cased', 'led-cased')]
_re = re.compile(r'\b(' + '|'.join(sorted(map(re.escape, SAY), key=len, reverse=True)) + r')\b')
# What a listener hears Lord Dorwin say.
HEARD = {'Hahdin': 'Hardin', 'foah': 'for', 'gweat': 'great', 'yoahs': 'yours', 'bahbawous': 'barbarous', 'thowoughly': 'thoroughly',
         'heah': 'here', 'Pewiphewy': 'Periphery', 'othah': 'other', 'disagweements': 'disagreements', 'pwobably': 'probably',
         'cowwect': 'correct', 'insuffewably': 'insufferably', 'cwude': 'crude', 'weally': 'really', 'undahstand': 'understand',
         'moah': 'more', 'oah': 'our', 'powah': 'power'}


def num(s):
    s = s.replace(',', '')
    if '.' in s:
        a, b = s.split('.')
        return num(a) + ' point ' + ' '.join(num2words(int(c)) for c in b)
    return num2words(int(s)).replace(',', '')


def plain(t):
    """The words as spoken, in ordinary spelling."""
    for a, b in PHRASES: t = t.replace(a, b)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: num2words(int(m[1]), to='ordinal'), t)
    t = re.sub(r'(\d[\d,]*(?:\.\d+)?)%', lambda m: num(m[1]) + ' percent', t)
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(m[0]), t)
    t = re.sub(r"(^|[\s(])'([^']+?)'(?=[\s.,!?;:)]|$)", r'\1\2', t)
    t = t.replace('"', '').replace(';', ',')
    t = re.sub(r'\s*\(([^)]*)\)', r', \1,', t).replace(',,', ',').replace(',.', '.')
    t = re.sub(r'^\.\.\.\s*', '', t)
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'(^|[.!?] )([a-z])', lambda m: m[1] + m[2].upper(), t)
    if t[-1] in ',:': t = t[:-1] + '.'
    if t[-1].isalnum(): t += '.'
    return t


def heard(t): return re.sub(r'\b\w+\b', lambda m: HEARD.get(m[0], m[0]), t)


def spoken(t):
    for a, b in SENSE: t = t.replace(a, b)
    return _re.sub(lambda m: SAY[m[0]], t).replace('—', '...')


def chunks(t, limit=240):
    """Split a long passage at the sentence end nearest its middle."""
    if len(t) <= limit: return [t]
    cuts = [m.end() for m in re.finditer(r'[.!?]\s+', t)]
    if not cuts: return [t]
    c = min(cuts, key=lambda i: abs(i - len(t) / 2))
    return chunks(t[:c].strip(), limit) + chunks(t[c:].strip(), limit)
