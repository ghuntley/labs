"""Turns on-screen text into the words a voice should say."""
import re
from num2words import num2words

FIXED = [
    ('0330', 'oh three thirty'), ('0400', 'oh four hundred'), ('0520', 'oh five twenty'), ('1050', 'ten fifty'),
    ('2000 hours', 'twenty hundred hours'), ('at 2010.', 'at twenty ten.'),
    ('Time-Life/Fax', 'Time Life Fax'), ("K's", 'Kays'), ('Hope II', 'Hope Two'), ('T-16', 'T sixteen'),
    ('Dr. ', 'Doctor '), ('Mr. ', 'Mister '), ('ALSC', 'A L S C'), ('NCO', 'N C O'), ('ESP', 'E S P'), ('IQ', 'I Q'),
    ("th' lord", 'the Lord'), ('Tench-hut!', 'Ten-hut!'),
    ('28.9554', 'twenty-eight point nine five five four'), ('crèches', 'creshes'),
    ('tha, ther, thim', 'thuh, thur, thim'), ('O negative', 'Oh negative'),
    ('Sade-138', 'Sahday one thirty-eight'), ('Aleph-null', 'Aleph null'), ('Dien Bien Phu', 'Dyen Byen Foo'),
    ('Szydlowska', 'Shidlovska'), ('Hilleboe', 'Hillaboe'), ('Aurigae', 'Aurigee'), ('Charon', 'Karon'),
    ('Maejima', 'My-jeema'), ('Laasonen', 'Lahsonen'), ('Schon', 'Shone'), ('Singhe', 'Singh'), ('Heyrovsky', 'Hayrovsky'),
    ('Masaryk', 'Massarik'), ('Torischeva', 'Torisheva'), ('Imparciales', 'Imparsiales'), ('Al-Sadat', 'Al Sadat'),
    ('stimtab', 'stim tab'), ('permaplast', 'perma-plast'), ('slidewalks', 'slide walks'),
    ('UNEF', 'Youneff'),  # one word in the novel
]


def words(n):
    return num2words(n).replace(' and ', ' ').replace(',', '')


def year(n):
    if 2000 <= n <= 2009:
        return words(n)
    hi, lo = divmod(n, 100)
    return words(hi) + ' ' + ('hundred' if lo == 0 else ('oh ' + words(lo) if lo < 10 else words(lo)))


def say(text):
    t = text
    for a, b in FIXED:
        t = t.replace(a, b)
    t = re.sub(r'(?<![\d\w])\.(\d+)c\b', lambda m: 'point ' + ' '.join(words(int(c)) for c in m[1]) + ' C', t)
    t = re.sub(r'(?<=\w) c\b', ' C', t)
    t = re.sub(r'(?<=\w) g\b', ' G', t)
    t = re.sub(r'\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December)\b',
               lambda m: 'the ' + num2words(int(m[1]), to='ordinal') + ' of ' + m[2], t)
    t = re.sub(r'\b(19|2[0-4])(\d\d)\b', lambda m: year(int(m[0])), t)
    t = re.sub(r'([A-Za-z]+)-(\d+)', lambda m: m[1] + ' ' + words(int(m[2])), t)
    t = re.sub(r'\d[\d,]*(?:\.\d+)?', lambda m: words(float(m[0]) if '.' in m[0] else int(m[0].replace(',', ''))) + (',' if m[0].endswith(',') else ''), t)
    t = re.sub(r'(?<=[a-z] )K\b', 'Kays', t)  # kilocalories, the currency of 2024
    t = re.sub(r'\b[A-Z]{2,}\b', lambda m: m[0].lower(), t)
    t = t.replace('"', '')
    t = re.sub(r'^…\s*', '', t)
    t = re.sub(r'([.!?])\s*…\s*', r'\1 ... ', t)
    t = re.sub(r'\s*…\s*$', '...', t)
    t = re.sub(r'\s*…\s*', '... ', t)
    t = re.sub(r'—$', '--', t)
    t = re.sub(r'((?<!\.)[.!?]) ([a-z])', lambda m: m[1] + ' ' + m[2].upper(), t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t[0].upper() + t[1:]


def sentences(t):
    """Split after each sentence end."""
    return [s for s in re.split(r'(?<=[.!?])\s+(?:\.\.\. )?(?=[A-Z])', t) if s]


def chunks(t, limit=230):
    """Split long passages at sentence ends."""
    if len(t) <= limit:
        return [t]
    parts = sentences(t)
    n = -(-len(t) // limit)
    goal = len(t) / n
    out = ['']
    for p in parts:
        if out[-1] and len(out[-1]) + len(p) / 2 > goal and len(out) < n:
            out.append(p)
        else:
            out[-1] = (out[-1] + ' ' + p).strip()
    return out
