# Turns written script text into the words the voice model should say.
import re
from num2words import num2words

SPELL = {
    'B-B-B-Boss': 'Buh, buh, buh, Boss', 'B-b-b-boss': 'Buh, buh, buh, boss', 'Gooooo': 'Goooo', 'Pspsps.': 'Psst, psst, psst.',
    "Sic 'em": "Sick 'em",
    'O.K.': 'okay,', 'XXX': 'triple X', 'MOAB': 'Moab',
    'Albert II': 'Albert the Second', 'Gustavo 3': 'Gustavo the Third',
    'Mexx-55': 'Mex fifty-five', '7C': 'seven C', '3040': 'thirty forty', 'Valtay Corp ': 'Valtay Corporation ',
    'Kua-Tin': 'Kwa-Tin', 'kua-tin': 'kwa-tin', 'Clurichaun': 'Cluricaun', 'clurichaun': 'cluricaun',
    'Qwist': 'Kwist', 'Cici': 'Cece', 'Acher': 'Aker', 'Purrfect': 'Purr-fect',
    'Hm?': 'Hmm?', 'storey': 'story', 'Frequent Dier': 'Frequent Dyer', 'Ew.': 'Eww.',
    'funpowder': 'fun powder', 'Funpowder': 'Fun powder', 'Multi kill': 'Multi-kill',
    '666': 'six sixty-six', 'Unique*.': 'Unique.',
    'GC, BWR, NW': 'G C, B double-you R, N double-you', 'AMW': 'A M double-you', 'Rebecca W': 'Rebecca double-you', 'B.A.,': 'B.A.,', 'Le Mouvement': 'Luh Moov-mon', 'Thwum': 'Thwump',
}
KEEP = {'AI', 'ID', 'NPC', 'VIP', 'TV', 'OK', 'GC', 'BWR', 'NW', 'AMW'}
NAMES = ['carl', 'frank', 'beatrice', 'american', 'oasis', 'zev', 'pied piper', 'miss', 'donut', 'yolanda', 'mongo', 'mordecai']

def num(m):
    s = m.group(0).replace(',', '')
    if '.' in s: return num2words(float(s))
    n = int(s)
    if ',' not in m.group(0) and 1900 <= n <= 1999: return num2words(n, to='year')
    return num2words(n).replace(',', '').replace(' and ', ' ')

def spoken(t, lang='en', stress=False):
    """The text to speak. With `stress`, shouted words inside a sentence get an emphasis tag."""
    t = re.sub(r'(#?[\d,]+) "', r'\1, "', t) if '#' in t else t
    t = t.replace('"', '').replace('“', '').replace('”', '').replace('—', ', ').replace(';', ',')
    t = re.sub(r'[()\[\]<>*]', '', t)
    if lang != 'en': return t.strip()
    letters = [c for c in t if c.isalpha()]
    shouting = letters and sum(c.isupper() for c in letters) / len(letters) > 0.7
    for a, b in SPELL.items(): t = t.replace(a, b)
    t = re.sub(r'\bEXP\b', 'experience', t)
    if shouting:
        t = re.sub(r'\bcarl (?=[a-z])', 'Carl, ', t, flags=re.I)
        t = re.sub(r'(?<=[a-z]) carl\b', ', Carl', t, flags=re.I)
    count = [0]
    def caps(m):
        run = m.group(0).split(' ')
        if any(w.split("'")[0] in KEEP for w in run): return ' '.join(w if w.split("'")[0] in KEEP else w.lower() for w in run)
        w = ' '.join(x.title() if x.lower() in NAMES else x.lower() for x in run)
        if stress and not shouting and count[0] < 1 and len(run) <= 2: count[0] += 1; return f'<emphasis>{w}</emphasis>'
        return w
    t = re.sub(r"\b[A-Z]{2,}(?:'[A-Z]+)?(?: [A-Z]{2,}(?:'[A-Z]+)?)*\b", caps, t)
    if shouting:
        t = re.sub(r"\bi\b", 'I', t)
        for n in NAMES: t = re.sub(r'\b' + n + r'\b', n.title(), t)
    t = re.sub(r'#\s*(\d)', r'number \1', t)
    t = re.sub(r'\bx(\d+)\b', lambda m: 'times ' + m.group(1), t)
    t = re.sub(r'\+(\d)', r'plus \1', t).replace(' + ', ' and ')
    t = re.sub(r'(\d)%', r'\1 percent', t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: num2words(int(m.group(1)), to='ordinal'), t)
    t = re.sub(r'\b(19\d)0s\b', lambda m: num2words(int(m.group(1) + '0'), to='year')[:-1] + 'ies', t)
    t = re.sub(r'\d[\d,]*\d(\.\d+)?|\d(\.\d+)?', num, t)
    t = t.replace('!!', '!')
    t = re.sub(r'(^|(?<!\.\.)[.!?]\s+)((?:<emphasis>)?)([a-z])', lambda m: m.group(1) + m.group(2) + m.group(3).upper(), t)
    return re.sub(r'\s+', ' ', t).strip()

def bare(t): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t)).strip()
def words(t): return re.findall(r"[\w']+", bare(t).lower())
