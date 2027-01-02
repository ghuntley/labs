"""Turns on-screen text into what the voice model should read."""
import re
from num2words import num2words

SAY = {'Schreber': 'Shryber', 'K. H.': 'Kay Aitch,', 'J. something': 'Jay something', 'J. Murdoch': 'Jay Murdoch', 'Avenue M': 'Avenue Em', 'Avenue C': 'Avenue See', 'Doctor Sh...': 'Doctor Shh.'}


MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'


def plain(t):
    """Numbers and abbreviations written out, names left as spelt."""
    t = re.sub(r'\bDr\b', 'Doctor', t); t = re.sub(r'\bMrs\b', 'Missus', t); t = re.sub(r'\bMr\b', 'Mister', t)
    t = re.sub(rf'\b(\d{{1,2}}) ({MONTHS}) (\d{{4}})', lambda m: f'the {num2words(int(m[1]), to="ordinal")} of {m[2]}, {m[3]}', t)
    t = re.sub(r'(?m)^(\d)\. ', lambda m: num2words(int(m[1])).capitalize() + '. ', t)
    t = re.sub(r'\b(1[5-9]\d\d|20\d\d)\b', lambda m: num2words(int(m[1]), to='year'), t)
    t = re.sub(r'\d+', lambda m: num2words(int(m[0])), t)
    t = t.replace(' – ', ' to ').replace('–', ', ').replace('—', ', ').replace('"', '').replace('“', '').replace('”', '')
    t = re.sub(r'([^.!?,:;\s])\s*\n+', r'\1. ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'[,:;]$', '.', t)
    if t and t[-1] not in '.!?': t += '.'
    return t


def spoken(t):
    for a, b in SAY.items(): t = re.sub(r'(?<![A-Za-z])' + re.escape(a) + r'(?![A-Za-z])', b, t)
    return plain(t)


def chunks(t, limit=260):
    """Long passages are performed in a few parts, cut at sentence ends."""
    if len(t) <= limit: return [t]
    n = -(-len(t) // limit); goal = len(t) / n
    parts, cur = [], ''
    for s in re.split(r'(?<=[.!?])\s+', t):
        if cur and len(parts) < n - 1 and len(cur) + len(s) / 2 > goal: parts.append(cur); cur = s
        else: cur = (cur + ' ' + s).strip()
    return parts + [cur]


def parts(t):
    """[(spoken, plain)] for each part of a line."""
    a, b = chunks(spoken(t)), chunks(plain(t))
    return list(zip(a, b if len(a) == len(b) else a))


def seconds(t):
    stops = max(0, len(re.findall(r'[.!?]+(?:\s|$)', t)) - 1)
    return round(0.15 + 0.07 * len(t) + 0.45 * stops + 0.3 * len(re.findall(r'[,;:]', t)), 2)
