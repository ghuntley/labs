"""Pronunciations for lip sync: the CMU dictionary, a few Scots words and names, and rules for the rest."""
import re

# The sounds a track is made of. js/cast/move/track.js reads this list from each pack.
PHONES = ('sil AA AE AH AX EH IH IY AO UH UW ER P B M F V TH DH T D N L S Z SH ZH CH JH R W Y K G NG HH '
          'voice laugh breath').split()
VOWELS = set(PHONES[1:13])
# Diphthongs glide from one vowel to another.
GLIDE = {'AY': ('AA', 'IH'), 'AW': ('AA', 'UH'), 'EY': ('EH', 'IH'), 'OW': ('AO', 'UH'), 'OY': ('AO', 'IH')}

OWN = {w.strip(): p.split() for w, p in (l.split(':') for l in '''
aye:AY1|wee:W IY1|weans:W EY1 N Z|grandweans:G R AE1 N D W EY2 N Z|begbie:B EH1 G B IY0|begbie's:B EH1 G B IY0 Z|swanney:S W AA1 N IY0
rents:R EH1 N T S|gav:G AE1 V|gav's:G AE1 V Z|dug:D AH1 G|radge:R AE1 JH|leccy:L EH1 K IY0|thole:TH OW1 L|youse:Y UW1 Z|polis:P AA1 L IH0 S
polis'll:P AA1 L IH0 S AH0 L|corstorphine:K ER0 S T AO1 R F IH0 N|crianlarich:K R IY2 AH0 N L AE1 R IH0 K|saughton:S AO1 T AH0 N
musselburgh:M AH1 S AH0 L B AH0 R AH0|edinburgh:EH1 D IH0 N B AH0 R AH0|roald:R UW1 AA0 L D|toco:T AA1 K OW0|bijou:B IY1 ZH UW0
leith:L IY1 TH|leith's:L IY1 TH S|hibs:HH IH1 B Z|hampden:HH AE1 M D AH0 N|catboy:K AE1 T B OY2|toerag:T OW1 R AE2 G|giro:JH AY1 R OW0
skiver:S K AY1 V ER0|rockys:R AA1 K IY0 Z|och:AA1 K|ach:AE1 K|nae:N EY1|no':N OW1|ken:K EH1 N|aagh:AA1|aaagh:AA1|raaagh:R AA1|argh:AA1
mmf:M|mmph:M|shh:SH|shhh:SH|hmm:HH M|mm:M|mmm:M|ooh:UW1|oooh:UW1|oi:OY1|eh:EY1|ugh:AH1 G|ya:Y AA1|fella:F EH1 L AH0|fellas:F EH1 L AH0 Z
fiver:F AY1 V ER0|jewellery:JH UW1 AH0 L R IY0|jeweller:JH UW1 AH0 L ER0|loneliest:L OW1 N L IY0 AH0 S T|straightener:S T R EY1 T AH0 N ER0
hungover:HH AH1 NG OW1 V ER0|ohhh:OW1|settee:S EH0 T IY1|brigadoon:B R IH2 G AH0 D UW1 N|sherpa:SH ER1 P AH0|characterful:K AE1 R IH0 K T ER0 F AH0 L
gazumping:G AH0 Z AH1 M P IH0 NG|headbutted:HH EH1 D B AH2 T IH0 D|toxoplasmosis:T AA2 K S AH0 P L AE0 Z M OW1 S IH0 S|offence:AH0 F EH1 N S
despoiling:D IH0 S P OY1 L IH0 NG|clickety:K L IH1 K AH0 T IY0|dodgy:D AA1 JH IY0|programmes:P R OW1 G R AE2 M Z|chequebook:CH EH1 K B UH2 K
juventus:Y UW0 V EH1 N T AH0 S|casa:K AA1 S AH0|mi:M IY1|andreas:AE0 N D R EY1 AH0 S|dahl:D AA1 L|berwick:B EH1 R IH0 K
'''.replace('\n', '|').split('|') if l.strip())}

_d = None


def lexicon():
    global _d
    if _d is None:
        import cmudict
        _d = {w: p[0] for w, p in cmudict.dict().items()}
        _d.update(OWN)
    return _d


RULES = [('tch', 'CH'), ('sch', 'S K'), ('igh', 'AY1'), ('ough', 'AO1'), ('augh', 'AO1'), ('tion', 'SH AH0 N'), ('sion', 'ZH AH0 N'), ('eigh', 'EY1'),
         ('ch', 'CH'), ('sh', 'SH'), ('th', 'TH'), ('ph', 'F'), ('wh', 'W'), ('ck', 'K'), ('ng', 'NG'), ('qu', 'K W'), ('gh', 'G'), ('kn', 'N'), ('wr', 'R'),
         ('ee', 'IY1'), ('ea', 'IY1'), ('oo', 'UW1'), ('ou', 'AW1'), ('ow', 'OW1'), ('oa', 'OW1'), ('ai', 'EY1'), ('ay', 'EY1'), ('oi', 'OY1'), ('oy', 'OY1'),
         ('au', 'AO1'), ('aw', 'AO1'), ('ie', 'IY1'), ('ei', 'EY1'), ('ew', 'UW1'), ('ue', 'UW1'), ('ar', 'AA1 R'), ('er', 'ER0'), ('ir', 'ER1'), ('ur', 'ER1'), ('or', 'AO1 R')]
ONE = dict(a='AE1', b='B', c='K', d='D', e='EH1', f='F', g='G', h='HH', i='IH1', j='JH', k='K', l='L', m='M', n='N', o='AA1', p='P', r='R', s='S', t='T',
           u='AH1', v='V', w='W', x='K S', y='IY0', z='Z')
LONG = dict(a='EY1', e='IY1', i='AY1', o='OW1', u='UW1')
NAMES = dict(a='EY1', b='B IY1', c='S IY1', d='D IY1', e='IY1', f='EH1 F', g='JH IY1', h='EY1 CH', i='AY1', j='JH EY1', k='K EY1', l='EH1 L', m='EH1 M',
             n='EH1 N', o='OW1', p='P IY1', q='K Y UW1', r='AA1 R', s='EH1 S', t='T IY1', u='Y UW1', v='V IY1', w='D AH1 B AH0 L Y UW0', x='EH1 K S', y='W AY1', z='Z EH1 D')


def guess(w):
    w = re.sub(r'(.)\1+', r'\1', w.replace("'", ''))
    if not w: return []
    magic = len(w) > 2 and w[-1] == 'e' and w[-2] not in 'aeiouy' and w[-3] in LONG
    if magic: w = w[:-1]
    out, i, stressed = [], 0, False
    while i < len(w):
        for g, p in RULES:
            if w.startswith(g, i): out += p.split(); i += len(g); break
        else:
            c = w[i]
            if magic and i == len(w) - 2: out.append(LONG[c])
            elif c in 'cg' and w[i + 1:i + 2] in ('e', 'i', 'y'): out.append('S' if c == 'c' else 'JH')
            elif c == 'y' and i == 0: out.append('Y')
            elif c == 'e' and i == len(w) - 1 and i > 1 and out: pass
            elif c in ONE: out += ONE[c].split()
            i += 1
    res = []
    for p in out:
        if p.endswith('1'):
            if stressed: p = p[:-1] + '0'
            stressed = True
        res.append(p)
    return res


def say(w):
    """ARPABET with stress digits for one lower-case word."""
    D = lexicon()
    if w in D: return D[w]
    b = w.strip("'")
    if b in D: return D[b]
    if w.endswith("'") and b + 'g' in D: return D[b + 'g'][:-1] + ['N']
    for suf, add in (("'s", ['Z']), ("s'", ['Z']), ("'ll", ['AH0', 'L']), ("'d", ['D']), ("'re", ['ER0']), ("'ve", ['V']), ("n't", ['N', 'T']), ("in'", ['IH0', 'N'])):
        if w.endswith(suf):
            stem = w[:-len(suf)]
            if suf == "s'": stem += 's'
            if stem in D: return D[stem] + ([] if suf == "s'" else add)
    if b.endswith('s') and b[:-1] in D: return D[b[:-1]] + ['Z']
    for a, z in (('is(e|ed|es|ing|ation)$', r'iz\1'), ('our(s?)$', r'or\1'), ('ll(ed|ing|er)$', r'l\1'), ('tre$', 'ter'), ('ogue$', 'og')):  # British spellings
        u = re.sub(a, z, b)
        if u != b and u in D: return D[u]
    for k in range(len(b) - 3, 2, -1):  # compounds
        if b[:k] in D and b[k:] in D and len(b) > 6: return D[b[:k]] + [p.replace('1', '2') for p in D[b[k:]]]
    return guess(b)


def words(text):
    """[[word, [phones], punctuation after]] for text already written out in words."""
    out = []
    toks = re.findall(r"[A-Za-z']+|[.,!?;:…]+", text.replace('’', "'").replace('-', ' '))
    for i, t in enumerate(toks):
        if not re.search('[A-Za-z]', t):
            if out: out[-1][2] += t
            continue
        w = t.lower()
        if len(t) == 1 and t.isupper() and t not in 'IA' or len(t) == 1 and t in 'IA' and any(len(x) == 1 and x.isupper() and x not in 'IA' for x in toks[max(0, i - 1):i + 2]):
            p = NAMES[w].split()
        else:
            key = w.lstrip("'")
            if key.endswith("'") and key not in lexicon() and not key.endswith("in'") and not key.endswith("s'"): key = key.rstrip("'")
            p = say(key)
        if p: out.append([w.strip("'"), list(p), ''])
    return out
