"""Turns written lines into text the voice model reads well."""
import re

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()

def num(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('-' + ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + ' hundred' + (' ' + num(n % 100) if n % 100 else '')
    if n < 1000000: return num(n // 1000) + ' thousand' + (' ' + num(n % 1000) if n % 1000 else '')
    return num(n // 1000000) + ' million' + (' ' + num(n % 1000000) if n % 1000000 else '')

def pair(n): return num(n // 100) + ' ' + (num(n % 100) if n % 100 >= 10 else 'oh ' + num(n % 100))
def ordinal(n):
    w = num(n); head, _, last = w.rpartition('-') if '-' in w.split(' ')[-1] else w.rpartition(' ')
    sep = '-' if '-' in w.split(' ')[-1] else ' '
    irr = {'one': 'first', 'two': 'second', 'three': 'third', 'five': 'fifth', 'eight': 'eighth', 'nine': 'ninth', 'twelve': 'twelfth'}
    last = irr.get(last) or (last[:-1] + 'ieth' if last.endswith('y') else last + 'th')
    return head + sep + last if head else last

WORDS = {'ATM': 'A T M', 'SUV': 'S U V', 'LA': 'L A', 'L.A.': 'L A', 'ID': 'I D', 'TV': 'T V', 'VIP': 'V I P', '911': 'nine one one', 'OK': 'okay', 'DJ': 'D J',
         'Neeco': 'Neeko', 'Wenneck': 'Wenneck', 'GPS': 'G P S', 'CPR': 'C P R', 'ER': 'E R', 'AC': 'A C', 'A/C': 'A C', 'DUI': 'D U I', 'FBI': 'F B I', 'PD': 'P D', 'mph': 'miles an hour'}
WORD_RE = re.compile(r"(?<![\w-])(" + '|'.join(sorted(map(re.escape, WORDS), key=len, reverse=True)) + r")(?![\w])")
STUTTER = re.compile(r'\b((?:[A-Za-z]{1,2}-)+)([A-Za-z]+)')

def stutters(t): return any(m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) for m in STUTTER.finditer(t))

def stutter(m):
    reps, word = m.group(1), m.group(2)
    bit = reps.split('-')[0].lower()
    sound = {'g': 'guh', 'f': 'fuh', 'l': 'luh', 'd': 'duh', 'm': 'muh', 'c': 'kuh', 'k': 'kuh', 'p': 'puh', 'i': 'ih', 'h': 'huh', 'sh': 'shuh', 's': 'suh', 'w': 'wuh', 'wh': 'wuh'}.get(bit, bit + 'uh')
    out = ', '.join([sound] * reps.count('-') + [word])
    return out[0].upper() + out[1:] if m.string[:m.start()].rstrip()[-1:] in ('', '.', '!', '?') else out

def money(m):
    whole, cents, k = int(m.group(1).replace(',', '')), m.group(2), m.group(3)
    if k: return num(whole * (1000 if k.lower() == 'k' else 1)) + ('' if k.lower() == 'k' else ' ' + k) + ' dollars'
    if cents and int(cents): return f'{num(whole)} {num(int(cents)) if int(cents) >= 10 else "oh " + num(int(cents))}'
    return num(whole) + (' dollar' if whole == 1 else ' dollars')

def clock(m):
    h, mi = int(m.group(1)), int(m.group(2))
    return num(h) + ('' if mi == 0 and m.group(3) else " o'clock" if mi == 0 else ' ' + (num(mi) if mi >= 10 else 'oh ' + num(mi))) + (' ' + m.group(3)[0].upper() + ' M' if m.group(3) else '')

def speak(t, spell=False):
    t = t.strip().replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', '...').replace('♪', '').replace('*', '')
    t = re.sub(r'\s*[—–]\s*$', '...', t); t = re.sub(r'\s*(—|–|--)\s*', ', ', t)
    t = re.sub(r'[\[\]()<>{}]', ' ', t)
    t = re.sub(r'\bMr\.? ', 'Mister ', t); t = re.sub(r'\bMrs\.? ', 'Missus ', t); t = re.sub(r'\bMs\. ', 'Miz ', t); t = re.sub(r'\bDr\. ', 'Doctor ', t)
    t = WORD_RE.sub(lambda m: WORDS[m.group(1)], t)
    t = re.sub(r'\$(\d[\d,]*)(?:\.(\d\d))?(?:\s?(k|K|grand|thousand|million)\b)?', money, t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)(?:\s?([aApP])\.?[mM]\b\.?)?', clock, t)
    t = re.sub(r'\b(\d{1,2})\s?([aApP])\.?[mM]\b\.?', lambda m: num(int(m.group(1))) + ' ' + m.group(2).upper() + ' M', t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: ordinal(int(m.group(1))), t)
    t = re.sub(r'\b(\d+)[kK]\b', lambda m: num(int(m.group(1))) + ' thousand', t)
    t = re.sub(r'(?i)\b(room|apartment|suite|unit|number|apt\.?)\s+(\d{3,4})\b', lambda m: m.group(1) + ' ' + pair(int(m.group(2))), t)
    t = re.sub(r'(?<![\d,$])\b(825)\b', 'eight twenty-five', t)
    t = re.sub(r'(?<![\d,])\b(19\d\d|20[1-9]\d)\b(?!,)', lambda m: pair(int(m.group(1))), t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: num(int(m.group(1))) + ' point ' + ' '.join(ONES[int(d)] for d in m.group(2)), t)
    t = t.replace('%', ' percent').replace('&', ' and ').replace('24/7', 'twenty-four seven')
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(int(m.group().replace(',', ''))), t)
    if spell: t = STUTTER.sub(lambda m: stutter(m) if m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) else m.group(0), t)
    t = re.sub(r'\b([ap])\.m\.', lambda m: m.group(1).upper() + ' M.', t)
    t = re.sub(r'\b[A-Z]{4,}\b', lambda m: m.group(0).capitalize(), t)   # shouted capitals
    t = t.replace(' / ', ', ').replace('/', ' ')
    t = re.sub(r'^"([^"]*)"$', r'\1', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[0].islower(): t = t[0].upper() + t[1:]
    if t and t.rstrip('"\'')[-1:] not in ('.', '!', '?'): t = t.rstrip(',;:- ') + '.'
    return t
