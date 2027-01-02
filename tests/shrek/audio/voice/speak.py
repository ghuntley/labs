"""Turns written lines into text the voice model reads well."""
import re

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()


def num(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('-' + ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + ' hundred' + (' and ' + num(n % 100) if n % 100 else '')
    return num(n // 1000) + ' thousand' + ((' and ' if n % 1000 < 100 else ' ') + num(n % 1000) if n % 1000 else '')


PHRASES = [("'Cause", 'Because'), ("'cause", 'because'), ('Mm-hm', 'Mm-hmm'), ('Uh oh', 'Uh-oh'),
           ('Whoo-hoo', 'Woo-hoo'), ('Hai-yah', 'Hi-yah'), ('drop-it-and-forget-it', 'drop it and forget it'), ('...!', '...')]
WORDS = {'DuLoc': 'Duloc', 'Farquaad': 'Farkwad', 'Grubnose': 'Grub-nose', 'Gutbucket': 'Gut-bucket', 'Aaaieee': 'Aaaaieee', 'Mrs': 'Missus', 'Mr': 'Mister',
         'Shreeek': 'Shreeeek', 'Ta': 'Tah'}
WORD_RE = re.compile(r"(?<![\w-])(" + '|'.join(sorted(map(re.escape, WORDS), key=len, reverse=True)) + r")(?![\w])")
STUTTER = re.compile(r'\b((?:[A-Za-z]{1,2}-)+)([A-Za-z]+)')


def stutters(t): return any(m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) for m in STUTTER.finditer(t))


def stutter(m):
    reps, word = m.group(1), m.group(2)
    if not word.lower().startswith(reps.split('-')[0].lower()): return m.group(0)
    bit = reps.split('-')[0].lower()
    sound = {'c': 'kuh', 'i': 'ih', 'w': 'wuh', 'th': 'thuh'}.get(bit, bit + 'uh')
    out = ', '.join([sound] * reps.count('-') + [word])
    return out[0].upper() + out[1:] if m.string[:m.start()].rstrip()[-1:] in ('', '.', '!', '?') else out


def tidy(t):
    t = t.strip().replace('…', '...').replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('—', ', ').replace('–', ', ')
    t = re.sub(r'[\[\]<>()*_~]', ' ', t)
    t = re.sub(r'^"([^"]*)"$', r'\1', t)
    return re.sub(r'\s+', ' ', t).strip()


def speak(t, spell=False):
    t = tidy(t)
    for a, b in PHRASES: t = t.replace(a, b)
    t = re.sub(r'^\.\.\.\s*', '', t)
    t = re.sub(r'([.!?])\s*\.\.\.\s*', r'\1 ... ', t)
    t = re.sub(r'\b([A-Z]{3,})\b', lambda m: m.group(1).capitalize(), t)
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(int(m.group().replace(',', ''))), t)
    t = t.replace('&', ' and ').replace('%', ' percent')
    if spell: t = STUTTER.sub(stutter, t)
    t = WORD_RE.sub(lambda m: WORDS[m.group(1)], t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[0].islower(): t = t[0].upper() + t[1:]
    if t and t.rstrip('"\'')[-1:] not in ('.', '!', '?'): t = t.rstrip(',;: ') + '.'
    return t


def even(t):
    """The same words without exclamation marks, which on their own can push the model into a shriek."""
    return re.sub(r'\?!|!\?', '?', t).replace('!', '.')
