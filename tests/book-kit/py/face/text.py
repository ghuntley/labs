"""Text front end: markup, normalisation, pronunciation."""
import os, re, unicodedata, functools
from . import langs as LG

HOME = os.environ.get('FACE_HOME', '/tmp/kit/face')

VOWELS = {'AA', 'AE', 'AH', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW', 'AW', 'AY', 'AO'}
CONS = {'B', 'CH', 'D', 'DH', 'F', 'G', 'HH', 'JH', 'K', 'L', 'M', 'N', 'NG', 'P', 'R', 'S', 'SH', 'T', 'TH', 'V', 'W', 'Y', 'Z', 'ZH'}

# ------------------------------------------------------------------ numbers
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
ORD = {'one': 'first', 'two': 'second', 'three': 'third', 'five': 'fifth', 'eight': 'eighth', 'nine': 'ninth', 'twelve': 'twelfth'}


def cardinal(n):
    if n < 0: return 'minus ' + cardinal(-n)
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + (' ' + ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + ' hundred' + (' ' + cardinal(n % 100) if n % 100 else '')
    for v, w in ((10 ** 12, 'trillion'), (10 ** 9, 'billion'), (10 ** 6, 'million'), (1000, 'thousand')):
        if n >= v: return cardinal(n // v) + ' ' + w + (' ' + cardinal(n % v) if n % v else '')


def ordinal(n):
    w = cardinal(n).split(); l = w[-1]
    w[-1] = ORD.get(l) or (l[:-1] + 'ieth' if l.endswith('y') else l + 'th')
    return ' '.join(w)


def year(n):
    if 2000 <= n <= 2009: return cardinal(n)
    a, b = divmod(n, 100)
    return cardinal(a) + (' hundred' if b == 0 else ' oh ' + ONES[b] if b < 10 else ' ' + cardinal(b))


def digits(s): return ' '.join(ONES[int(c)] for c in s if c.isdigit())


def number(s):
    s = s.replace(',', '')
    if '.' in s:
        a, b = s.split('.', 1); return (cardinal(int(a)) if a else 'zero') + ' point ' + digits(b)
    if len(s) > 12 or (len(s) > 1 and s[0] == '0'): return digits(s)
    return cardinal(int(s))


ABBR = {'mr': 'mister', 'mrs': 'missus', 'ms': 'miz', 'dr': 'doctor', 'prof': 'professor', 'st': 'saint', 'jr': 'junior', 'sr': 'senior', 'vs': 'versus',
        'etc': 'et cetera', 'lt': 'lieutenant', 'sgt': 'sergeant', 'capt': 'captain', 'col': 'colonel', 'gen': 'general', 'cmdr': 'commander', 'mt': 'mount',
        'approx': 'approximately', 'e.g': 'for example', 'i.e': 'that is', 'ok': 'okay', 'km': 'kilometers', 'kg': 'kilograms', 'cm': 'centimeters', 'mm': None}
LETTER = {'a': 'EY1', 'b': 'B IY1', 'c': 'S IY1', 'd': 'D IY1', 'e': 'IY1', 'f': 'EH1 F', 'g': 'JH IY1', 'h': 'EY1 CH', 'i': 'AY1', 'j': 'JH EY1', 'k': 'K EY1',
          'l': 'EH1 L', 'm': 'EH1 M', 'n': 'EH1 N', 'o': 'OW1', 'p': 'P IY1', 'q': 'K Y UW1', 'r': 'AA1 R', 's': 'EH1 S', 't': 'T IY1', 'u': 'Y UW1',
          'v': 'V IY1', 'w': 'D AH1 B AH0 L Y UW0', 'x': 'EH1 K S', 'y': 'W AY1', 'z': 'Z IY1'}
ROMAN = {'ii': 2, 'iii': 3, 'iv': 4, 'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9, 'xi': 11, 'xii': 12, 'xiii': 13, 'xiv': 14, 'xv': 15, 'xvi': 16, 'xx': 20}


def normalise(t):
    t = t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', '...').replace('–', ' — ').replace('--', ' — ')
    t = re.sub(r'[*_~`#^|\\]', ' ', t)
    t = re.sub(r'\b(e\.g|i\.e)\.', lambda m: ABBR[m.group(1).lower()], t, flags=re.I)
    t = re.sub(r'\b([A-Za-z]{2,6})\.(?=\s|$|,)', lambda m: ABBR[m.group(1).lower()] if ABBR.get(m.group(1).lower()) and m.group(1).lower() not in ('ok', 'gen', 'col', 'km') else m.group(0), t)
    t = re.sub(r'\bNo\.\s*(?=\d)', 'number ', t)
    t = re.sub(r'([$£€])\s?(\d[\d,]*(?:\.\d+)?)(\s(?:million|billion|thousand))?', lambda m: m.group(2) + (m.group(3) or '') + {'$': ' dollars', '£': ' pounds', '€': ' euros'}[m.group(1)], t)
    t = re.sub(r'(\d)\s?%', r'\1 percent', t)
    t = re.sub(r'(\d)\s?°\s?([CF])?', lambda m: m.group(1) + ' degrees ' + {'C': 'celsius', 'F': 'fahrenheit'}.get(m.group(2), ''), t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)\b', lambda m: cardinal(int(m.group(1))) + ' ' + ("o'clock" if m.group(2) == '00' else ('oh ' if m.group(2)[0] == '0' else '') + cardinal(int(m.group(2)))), t)
    t = re.sub(r'\b(1[1-9]\d|20\d)0s\b', lambda m: re.sub(r'y$', 'ie', year(int(m.group(1) + '0'))) + 's', t)
    t = re.sub(r"'?(\d)0s\b", lambda m: re.sub(r'y$', 'ie', cardinal(int(m.group(1)) * 10)) + 's', t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: ordinal(int(m.group(1)[:9])), t)
    t = re.sub(r'(?<![\d,.])\b(1[1-9]\d\d|20\d\d)\b(?![,.]\d)', lambda m: year(int(m.group(1))), t)
    t = re.sub(r'(?<=\d)\s?[-–]\s?(?=\d)', ' to ', t)
    t = re.sub(r'(?<![\w.])-(?=\d)', 'minus ', t)
    t = re.sub(r'\b(\d+)\s?(km|kg|cm|mm)\b', lambda m: m.group(1) + ' ' + (ABBR[m.group(2)] or 'millimeters'), t)
    t = re.sub(r'\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?', lambda m: ' ' + number(m.group(0)) + ' ', t)
    t = t.replace('&', ' and ').replace('+', ' plus ').replace('=', ' equals ').replace('@', ' at ').replace('%', ' percent ')
    t = re.sub(r'\b((?:[A-Za-z]\.){2,})', lambda m: ' '.join('§' + c for c in m.group(1) if c != '.') + ' ', t)   # F.B.I.
    return t


def fold(w):
    w = w.replace('ß', 'ss').replace('æ', 'ae').replace('œ', 'oe').replace('ø', 'o').replace('ł', 'l').replace('đ', 'd').replace('þ', 'th').replace('ð', 'th')
    return ''.join(c for c in unicodedata.normalize('NFKD', w) if not unicodedata.combining(c))


# ------------------------------------------------------------------ lexicon
@functools.lru_cache(None)
def cmudict():
    d = {}
    p = os.path.join(HOME, 'cmudict.dict')
    if not os.path.exists(p): return d
    for line in open(p, encoding='utf-8', errors='ignore'):
        line = line.split('#')[0].split()
        if len(line) < 2: continue
        w = line[0].split('(')[0]
        d.setdefault(w, []).append(line[1:])
    return d


EXTRA = {k: v.split() for k, v in {
    'hmm': 'HH M', 'hm': 'HH M', 'mm': 'M', 'mmm': 'M', 'mhm': 'M HH M', 'uh': 'AH1', 'um': 'AH1 M', 'er': 'ER1', 'erm': 'ER1 M', 'ah': 'AA1', 'ahh': 'AA1',
    'oh': 'OW1', 'ooh': 'UW1', 'huh': 'HH AH1', 'shh': 'SH', 'sh': 'SH', 'psst': 'P S T', 'tsk': 'T S K', 'ugh': 'AH1 G', 'argh': 'AA1 R G', 'ha': 'HH AA1',
    'haha': 'HH AH0 HH AA1', 'hah': 'HH AA1', 'heh': 'HH EH1', 'eh': 'EY1', 'ow': 'AW1', 'whoa': 'W OW1', 'okay': 'OW2 K EY1', 'ok': 'OW2 K EY1',
    'gonna': 'G AH1 N AH0', 'wanna': 'W AA1 N AH0', 'gotta': 'G AA1 T AH0', 'yeah': 'Y AE1', 'nah': 'N AE1', 'aye': 'AY1', 'shhh': 'SH', 'grr': 'G R',
    'brr': 'B R', 'pfft': 'P F T', 'ahem': 'AH0 HH EH1 M', 'phew': 'F Y UW1', 'whew': 'W UW1', 'oops': 'UW1 P S', 'yep': 'Y EH1 P', 'nope': 'N OW1 P',
}.items()}

# ------------------------------------------------------------------ letter to sound
# Context rules, longest first. Used for invented names and other words outside the dictionary.
V_ = 'aeiouy'
RULES = [
    ('tion', 'SH AH0 N'), ('sion', 'ZH AH0 N'), ('ture', 'CH ER0'), ('ough', 'AO1'), ('augh', 'AO1'), ('eigh', 'EY1'), ('igh', 'AY1'), ('tch', 'CH'), ('dge', 'JH'),
    ('sch', 'SH'), ('tsch', 'CH'), ('chr', 'K R'), ('shr', 'SH R'), ('thr', 'TH R'), ('str', 'S T R'), ('scr', 'S K R'), ('spr', 'S P R'), ('spl', 'S P L'),
    ('eau', 'OW1'), ('iew', 'Y UW1'), ('eous', 'IY0 AH0 S'), ('ious', 'IY0 AH0 S'), ('ous', 'AH0 S'), ('que', 'K'), ('gue', 'G'),
    ('ch', 'CH'), ('sh', 'SH'), ('th', 'TH'), ('ph', 'F'), ('wh', 'W'), ('ck', 'K'), ('gh', 'G'), ('kh', 'K'), ('zh', 'ZH'), ('ng', 'NG'), ('qu', 'K W'), ('dj', 'JH'), ('ts', 'T S'),
    ('ee', 'IY1'), ('ea', 'IY1'), ('ie', 'IY1'), ('ei', 'EY1'), ('ey', 'IY0'), ('ai', 'EY1'), ('ay', 'EY1'), ('oa', 'OW1'), ('oo', 'UW1'), ('ou', 'AW1'), ('oi', 'OY1'), ('oy', 'OY1'),
    ('au', 'AO1'), ('aw', 'AO1'), ('eu', 'Y UW1'), ('ew', 'UW1'), ('ue', 'UW1'), ('ui', 'UW1'), ('ua', 'W AA1'), ('uo', 'W OW1'), ('ia', 'IY0 AH0'), ('io', 'IY0 OW0'), ('eo', 'IY0 OW0'),
    ('ae', 'IY1'), ('oe', 'OW1'), ('aa', 'AA1'), ('uu', 'UW1'), ('ii', 'IY1'),
    ('ar', 'AA1 R'), ('er', 'ER1'), ('ir', 'ER1'), ('ur', 'ER1'), ('or', 'AO1 R'), ('yr', 'ER1'),
]
RULES.sort(key=lambda r: -len(r[0]))
ONE = {'b': 'B', 'c': 'K', 'd': 'D', 'f': 'F', 'g': 'G', 'h': 'HH', 'j': 'JH', 'k': 'K', 'l': 'L', 'm': 'M', 'n': 'N', 'p': 'P', 'q': 'K', 'r': 'R', 's': 'S', 't': 'T',
       'v': 'V', 'w': 'W', 'x': 'K S', 'z': 'Z'}
SHORT = {'a': 'AE1', 'e': 'EH1', 'i': 'IH1', 'o': 'AA1', 'u': 'AH1', 'y': 'IH1'}
LONG = {'a': 'EY1', 'e': 'IY1', 'i': 'AY1', 'o': 'OW1', 'u': 'UW1', 'y': 'AY1'}
OPEN = {'a': 'AA1', 'e': 'EH1', 'i': 'IY1', 'o': 'OW1', 'u': 'UW1', 'y': 'IY1'}   # continental reading


def foreignish(w):
    """Spelling that suggests a non-English reading."""
    return bool(re.search(r'(kh|zh|sz|cz|tsch|sch|ij|aa|uu|ii|ao|uo|[bdfjklmnvz]h[^aeiourw]|^x|^z[^aeiou]|^ts|^vl|^ng|[aeiou]v[aeiou]|enko|ovich|ski$|ova$|escu|[^aeiouy]{5})', w)) or \
        (len(w) > 4 and w[-1] in 'aiou' and not re.search(r'(tion|ing|ght|ck|wh)', w) and len(re.findall(r'[^aeiou][aeiou]', w)) >= 3)


def g2p(w, foreign=None):
    w = re.sub(r'[^a-z]', '', w.lower())
    if not w: return []
    if not any(c in V_ for c in w):
        return [p for c in w for p in LETTER[c].split()] if len(w) <= 4 else [p for c in w for p in (ONE.get(c, '').split() + ['AH0'])]
    fo = foreignish(w) if foreign is None else foreign
    out, i, n = [], 0, len(w)
    if w.startswith(('kn', 'gn', 'pn', 'wr', 'ps')) and not fo: i = 1
    if w.startswith('x'): out.append('Z'); i = 1
    if w.startswith('mc') and n > 4: out += ['M', 'AH0', 'K']; i = 2
    nvow = len(re.findall(r'[aeiouy]+', w))
    while i < n:
        c, r = w[i], w[i:]
        nxt = w[i + 1] if i + 1 < n else ''
        if c == nxt and c not in V_ and c != 'c': i += 1; continue
        if c == 'c' and nxt == 'c':
            out += ['K']; i += 1; continue
        # endings
        if not fo and out:
            if r == 'e' and nvow > 1: break
            if r == 'es' and nvow > 1 and i > 1: out += (['IH0', 'Z'] if w[i - 1] in 'sxzcg' or w[i - 2:i] in ('sh', 'ch') else ['Z']); break
            if r == 'ed' and nvow > 1 and i > 1: out += (['IH0', 'D'] if w[i - 1] in 'td' else ['T'] if w[i - 1] in 'kpsf' else ['D']); break
            if r in ('le', 'el') and w[i - 1] not in V_: out += ['AH0', 'L']; break
            if r == 'ing' and i > 1: out += ['IH0', 'NG']; break
            if r in ('er', 'or', 'ar') and i > 1: out += ['ER0']; break
            if r == 'y' and i > 0: out += ['IY0' if nvow > 1 else 'AY1']; break
            if r == 'ly': out += ['L', 'IY0']; break
            if r == 'al' and nvow > 1: out += ['AH0', 'L']; break
            if r == 'ow': out += ['OW1']; break
            if r in ('a',): out += ['AH0']; break
            if r in ('i',): out += ['IY0']; break
            if r in ('o',): out += ['OW0']; break
            if r == 'ful': out += ['F', 'AH0', 'L']; break
            if r == 'ness': out += ['N', 'AH0', 'S']; break
            if r == 'ment': out += ['M', 'AH0', 'N', 'T']; break
        if r.startswith('ow'): out += ['AW1' if not fo else 'OW1']; i += 2; continue
        if not fo and c in 'stc' and i > 0 and re.match(r'[stc]i[au]', r) and (c != 's' or w[i - 1] == 's' or w[i - 1] not in V_):
            out += ['SH', 'AH0']; i += 3; continue
        hit = None
        for k, v in RULES:
            if r.startswith(k):
                if fo and k in ('tion', 'sion', 'ture', 'ough', 'augh', 'eigh', 'igh', 'ous', 'que', 'gue', 'eous', 'ious', 'er', 'ir', 'ur', 'yr', 'ar', 'or', 'ea', 'oa', 'ee', 'oo', 'ou', 'aw', 'ew'): continue
                if k in ('ar', 'er', 'ir', 'ur', 'or', 'yr') and i + 2 < n and w[i + 2] in V_ and not (w[i + 2:] == 'e'): continue
                if k in ('que', 'gue') and len(r) > 3: continue
                if k == 'gh' and i > 0 and not fo: hit = (k, ''); break
                if k == 'ng' and i + 2 < n and w[i + 2] in V_: hit = (k, 'NG G'); break
                if k == 'ts' and not fo: continue
                if fo and k == 'au': v = 'AW1'
                if fo and k in ('ai', 'ay'): v = 'AY1'
                if fo and k == 'ei': v = 'EY1'
                if fo and k == 'ch' and re.search(r'(sch|ach|och|uch|kh)', w): v = 'K'
                hit = (k, v); break
        if hit:
            out += hit[1].split(); i += len(hit[0]); continue
        if c == 'y' and nxt and nxt in 'aeiou': out.append('Y'); i += 1; continue
        if c in V_:
            if fo: out.append(OPEN[c])
            else:
                magic = re.match(r'[aeiouy][^aeiouy]e(s|d)?$', r) or re.match(r'[aeiou][^aeiouylr]le$', r)
                opensyl = re.match(r'[aeiou][^aeiouywx][aeiou]', r) and len(r) > 3
                if magic: out.append(LONG[c])
                elif opensyl and c in 'ou': out.append(LONG[c])
                elif opensyl and c == 'a' and nvow > 2: out.append('AA1')
                elif i == n - 1: out.append(LONG[c] if c != 'a' else 'AA1')
                else: out.append(SHORT[c])
            i += 1; continue
        if c == 'c': out.append('S' if nxt and nxt in 'eiy' and not fo else 'K')
        elif c == 'g': out.append('JH' if nxt and nxt in 'eiy' and not fo and i > 0 else 'G')
        elif c == 's' and 0 < i < n - 1 and w[i - 1] in V_ and nxt in V_: out.append('Z')
        elif c == 'h' and i > 0 and (not nxt or nxt not in V_): pass
        else: out += ONE[c].split()
        i += 1
    return stress(out, fo)


def stress(ph, fo=False):
    """One primary stress per word."""
    vi = [i for i, p in enumerate(ph) if p[-1].isdigit()]
    if not vi: return ph
    cand = [i for i in vi if p_strong(ph[i])] or vi
    if len(vi) == 1: k = vi[0]
    elif fo: k = min(cand, key=lambda i: abs(vi.index(i) - (len(vi) - 2)))
    elif len(vi) >= 4 or (len(vi) == 3 and len(cand) == 3 and ph[vi[2] - 1] in ('SH', 'ZH')): k = min(cand, key=lambda i: abs(vi.index(i) - (len(vi) - 3 if ph[vi[-1] - 1] not in ('SH', 'ZH') else len(vi) - 2)))
    else: k = cand[0]
    out = list(ph)
    for i in vi:
        b = ph[i][:-1]
        if i == k: out[i] = b + '1'
        else:
            if not fo and b in ('AH', 'AE', 'EH', 'AA') and len(vi) > 1 and ph[i][-1] != '2': b = 'AH'
            out[i] = b + '0'
    return out


def p_strong(p): return p[-1] == '1'


def compound(w):
    """Split an unknown word into two known ones (helldiver, bloodsong)."""
    d = cmudict(); best = None
    for i in range(3, len(w) - 2):
        a, b = w[:i], w[i:]
        if a in d and b in d:
            s = min(len(a), len(b))
            if not best or s > best[0]: best = (s, a, b)
    if best and best[0] >= 4:
        out = d[best[1]][0] + [p[:-1] + '2' if p.endswith('1') else p for p in d[best[2]][0]]
        return [p for i, p in enumerate(out) if i == 0 or p != out[i - 1]]
    return None


class Lexicon:
    def __init__(self, extra=None):
        self.user = {}; self.phrases = []
        for k, v in (extra or {}).items():
            k = fold(k.lower()); v = v.strip()
            # a hyphenated or spaced name is looked up whole
            if re.search(r'[\s-]', k): self.phrases.append((re.compile(r'(?<![^\W\d_])' + r'[\s-]+'.join(map(re.escape, re.split(r'[\s-]+', k))) + r'(?![^\W\d_])', re.I), k.replace('-', '_').replace(' ', '_')))
            k = re.sub(r'[\s-]+', '_', k)
            if v.startswith('/'): self.user[k] = v.strip('/').split()
            else: self.user[k] = [p for part in re.split(r'[\s-]+', fold(v.lower())) if part for p in (self.lookup(part)[0][0] if self.lookup(part)[1] else g2p(part))]

    def lookup(self, w):
        """-> ([pronunciations], known)"""
        if w in self.user: return [self.user[w]], True
        if w in EXTRA: return [EXTRA[w]], True
        d = cmudict()
        if w in d: return d[w][:3], True
        if w.endswith("'s"):
            p, k = self.lookup(w[:-2]); last = p[0][-1] if p[0] else ''
            suf = ['IH0', 'Z'] if last in ('S', 'Z', 'SH', 'ZH', 'CH', 'JH') else ['S'] if last in ('P', 'T', 'K', 'F', 'TH') else ['Z']
            return [p[0] + suf], k
        if w.endswith("s'"): return self.lookup(w[:-1])
        if "'" in w:
            parts = [x for x in w.split("'") if x]
            if len(parts) > 1:
                got = [self.lookup(x) if len(x) > 1 else ([ONE.get(x, SHORT.get(x, '')).split()], True) for x in parts]
                return [[p for g, _ in got for p in g[0]]], all(k for _, k in got)
            return self.lookup(w.replace("'", ''))
        if w.endswith('in') and w + 'g' in d and len(w) > 4: return [[('N' if p == 'NG' else p) for p in d[w + 'g'][0]]], True
        if w.endswith('s') and w[:-1] in d and len(w) > 4: return [d[w[:-1]][0] + ['Z']], True
        c = compound(w)
        if c: return [c, g2p(w)], True
        return [g2p(w)], False


# ------------------------------------------------------------------ markup and tokens
CUES = [('laugh', r'laugh|chuckl|giggl|cackl|snicker|guffaw|titter'), ('sigh', r'sigh|exhal'), ('gasp', r'gasp|inhal'), ('breath', r'breath|pant|wheez'),
        ('sob', r'\bsob|cry|cries|crying|weep|sniff|whimper'), ('other', r'cough|groan|grunt|scoff|snort|clear|yawn|scream|shriek|growl|huff|gulp|swallow|hmm?\b|tsk|moan|sneez|spit|hiss|roar|howl|shriek')]


def cue_of(tag):
    t = tag.lower()
    if len(t.split()) > 5: return None
    for k, r in CUES:
        if re.search(r, t): return k
    return None


class Word:
    __slots__ = ('w', 'raw', 'prons', 'known', 'brk', 'q', 'excl', 'caps', 'sent', 'mute', 'func', 'tag', 'foreign', 'lang', 'free')
    def __init__(self, w, raw, prons, known):
        self.w, self.raw, self.prons, self.known = w, raw, prons, known
        self.lang = 'en'; self.free = False
        self.brk = 0; self.q = False; self.excl = False; self.caps = False; self.sent = 0; self.mute = False; self.func = w in FUNC; self.tag = None; self.foreign = False
    def __repr__(self): return f'<{self.w}:{" ".join(self.prons[0])}>'


FUNC = set("a an the of to in on at by for with from as and or but nor so if is am are was were be been being do does did have has had will would shall should can could may might must i me my you your he him his she her it its we us our they them their this that these those there than then 's s".split())

MARK = re.compile(r'\[([^\]]*)\]|\{([^}]*)\}|<(/?)([a-zA-Z][^<>]*)>|\(([^)]*)\)')


def parse(text, lex=None, replace=(), lang='en', detect=True):
    """-> (words, tags, cues). tags: [(word index, text)], cues: [(word index, kind)].
    Inside English, clauses that read as another known language get that language's pronunciation."""
    lex = lex or Lexicon()
    text = text or ''
    lang = LG.code(lang)
    for a, b in replace: text = re.sub(a, re.sub(r'\$(\d)', r'\\\1', b), text)
    words, tags, cues = [], [], []
    pos, sent = 0, 0
    letters = [c for c in MARK.sub('', text) if c.isalpha()]
    shouting = len(letters) > 6 and sum(c.isupper() for c in letters) / len(letters) > 0.8

    def emit(chunk):
        if lang == 'en' and detect and chunk.strip():
            run, cur = '', 'en'
            for c in LG.split(chunk):
                l = LG.detect(c, lambda w: w in cmudict() or w in lex.user) or 'en'
                if l != cur and run: emit1(run, cur); run = ''
                run += c; cur = l
            if run: emit1(run, cur)
        elif chunk: emit1(chunk, lang)

    def emit1(chunk, lang):
        nonlocal sent
        chunk = normalise(chunk)
        for rx, key in lex.phrases: chunk = rx.sub('¤' + key.replace('_', '¤'), chunk)
        chunk = re.sub(r'(?<=[a-z])(?=[A-Z][a-z])', ' ', chunk) if not re.search(r'\b(Mc|Mac|De|O|La|Le|Di|Van)[A-Z]', chunk) else chunk
        for m in re.finditer(r"§[A-Za-z]|¤[^\s.,;:!?—/\x22()]+|[^\W\d_]+(?:['’][^\W\d_]+)*'?|[.,;:!?—]+|\s-\s|/", chunk):
            tok = m.group(0)
            if not (tok[0].isalpha() or tok[0] in '§¤'):
                if words:
                    w = words[-1]
                    if '...' in tok or '..' in tok: w.brk = max(w.brk, 3)
                    elif re.search(r'[.!?]', tok): w.brk = max(w.brk, 2)
                    else: w.brk = max(w.brk, 1)
                    if '?' in tok: w.q = True
                    if '!' in tok: w.excl = True
                    if w.brk >= 2 and sent == w.sent: sent += 1
                continue
            if tok[0] == '¤':
                key = tok[1:].replace('¤', '_'); wd = Word(key.replace('_', '-'), key.replace('_', '-'), [lex.user.get(key, [])], True)
            elif tok[0] == '§':
                c = tok[1].lower(); wd = Word(c, tok[1], [LETTER[c].split()], True); wd.func = False
            else:
                raw = tok.rstrip("'") if not tok.endswith("s'") else tok
                f = fold(raw); low = f.lower()
                if not re.search('[a-z]', low):
                    # non-Latin script: placeholder syllables, corrected from audio
                    wd = Word(raw, raw, [['T', 'AH1'] * max(1, min(6, len(raw)))], False); wd.foreign = True
                else:
                    accented = f != raw
                    own = LG.pronounce(raw, lang) if lang != 'en' and low not in lex.user else None
                    if own:
                        # another language: its own reading first, an English one second, and the aligner may overrule both
                        alt, k0 = lex.lookup(low); prons, known = [own] + ([alt[0]] if k0 else []), False
                    elif lang != 'en' and low not in lex.user and len(low) == 1 and low in V_:
                        prons, known = [[OPEN[low]]], False
                    elif raw in ('I', 'A') or len(low) == 1 and low in 'ai':
                        prons, known = lex.lookup(low)
                    elif len(low) == 1 and low in LETTER:
                        prons, known = [LETTER[low].split()], True
                    elif raw.isupper() and low in ROMAN and words:
                        prons, known = [sum((lex.lookup(x)[0][0] for x in ordinal(ROMAN[low]).split()), [])], True
                    elif raw.isupper() and 2 <= len(low) <= 5 and not shouting and low not in lex.user and (low not in cmudict() or not any(c in V_ for c in low)):
                        prons, known = [[p for c in low if c in LETTER for p in LETTER[c].split()]], True
                        if any(c in V_ for c in low) and len(low) >= 3: prons.append(g2p(low))
                    else:
                        # stretched spellings: nooo, sooo
                        sq = re.sub(r'(.)\1{2,}', r'\1', low)
                        prons, known = lex.lookup(low)
                        if lang != 'en' and low not in lex.user:
                            # another language: its own likely reading first, and the aligner may overrule it
                            prons, known = [g2p(low, True)] + ([prons[0]] if known else []), False
                        elif not known and sq != low:
                            for cand in (sq, re.sub(r'(.)\1{2,}', r'\1\1', low)):
                                p2, k2 = lex.lookup(cand)
                                if k2: prons, known, low = p2, True, cand; break
                        if not known and lang != 'en':
                            if raw.endswith('é'): prons = [g2p(low[:-1], True) + ['EY1']] + prons[1:]
                        elif not known and accented:
                            prons = [g2p(low, True)]
                            if raw.endswith('é'): prons = [g2p(low[:-1], True) + ['EY1']]
                        elif not known and len(low) > 3:
                            alt = g2p(low, not foreignish(low))
                            if alt != prons[0]: prons = prons + [alt]
                    wd = Word(low, raw, prons, known); wd.foreign = accented or not known
                    if lang != 'en': wd.lang = lang; wd.foreign = True; wd.func = len(low) <= 3
                    wd.caps = raw.isupper() and len(raw) > 1 and not shouting and low in cmudict()
            if not wd.prons[0]: continue
            wd.sent = sent; words.append(wd)

    for m in MARK.finditer(text):
        emit(text[pos:m.start()]); pos = m.end()
        sq, cu, close, xml, par = m.groups()
        if xml is not None:
            if not close: tags.append((len(words), xml))
            continue
        body = (sq if sq is not None else cu if cu is not None else par).strip()
        c = cue_of(body)
        if par is not None and not c and not re.match(r'(?i)(whisper|shout|quiet|soft|loud|pause|beat|aside|to |smil|angr|sad|cold|beat)', par):
            emit(' , ' + par + ' , '); continue      # an ordinary parenthesis is spoken
        if c: cues.append((len(words), c))
        if body and not (c and len(body.split()) <= 2): tags.append((len(words), body))
        if re.search(r'(?i)pause|beat|silence', body) and words: words[-1].brk = max(words[-1].brk, 2)
    emit(text[pos:])
    if words: words[-1].brk = max(words[-1].brk, 2)
    return words, tags, cues
