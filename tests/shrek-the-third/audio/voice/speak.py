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
PHRASES = [('&', ' and '), ('…', '...'), ('—', ', '), ('–', ', '), ('’', "'"), ('‘', "'"), ('“', '"'), ('”', '"'), ('♪', '')]

# Single words: abbreviations spelled out and invented names respelled.
WORDS = {
    'Worcestershire': 'Woostersher', 'Farquaad': 'Farkwad', 'Dronkey': 'Dron-key', 'Dronkeys': 'Dron-keys', 'dronkey': 'dron-key', 'dronkeys': 'dron-keys',
    'Gingy': 'Jinjy', 'Pynchley': 'Pinchley', 'Bohort': 'Bo-hort', 'Raul': 'Rah-ool', 'Raúl': 'Rah-ool', 'Guinevere': 'Gwinneveer', 'Rumpelstiltskin': 'Rumple-stilt-skin',
    'DuLoc': 'Doo-lock', 'Duloc': 'Doo-lock', 'OK': 'okay', 'TV': 'T V', 'Mr': 'Mister', 'Mrs': 'Missus', 'Farbucks': 'Far bucks', 'Timberrr': 'Timber', 'Owww': 'Ow', 'Daaadaaa': 'Dada', 'Raaawr': 'Rawr', 'Grrr': 'Grr', 'Eugh': 'Ugh', 'Wheee': 'Whee',
}
WORD_RE = re.compile(r"(?<![\w-])(" + '|'.join(sorted(map(re.escape, WORDS), key=len, reverse=True)) + r")(?![\w])")
STUTTER = re.compile(r'\b((?:[A-Za-z]{1,2}-)+)([A-Za-z]+)')

def _stut(m):
    a, b = m.group(1).split('-')[0].lower(), m.group(2).lower()
    return b.startswith(a) and a != b


def stutters(t): return any(_stut(m) for m in STUTTER.finditer(t))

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
    t = re.sub(r'\bMr\. ', 'Mister ', t); t = re.sub(r'\bMrs\. ', 'Missus ', t)
    t = re.sub(r'\b([A-Z]{3,})\b', lambda m: m.group(1).capitalize(), t)
    t = re.sub(r'\bDr\. ', 'Doctor ', t)
    t = re.sub(r'\b(1[78]\d\d)\b', lambda m: year(int(m.group(1))), t)
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(int(m.group().replace(',', ''))), t)
    if spell: t = STUTTER.sub(lambda m: stutter(m) if _stut(m) else m.group(0), t)
    t = WORD_RE.sub(lambda m: WORDS[m.group(1)], t)
    t = t.replace('/', ' ')
    t = re.sub(r'^"([^"]*)"$', r'\1', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[0].islower(): t = t[0].upper() + t[1:]
    t = re.sub(r'(\w)(-|,)$', r'\1...', t.strip())
    if t and t.rstrip('"\'')[-1:] not in ('.', '!', '?'): t = t.rstrip(',;: ') + '.'
    return t
