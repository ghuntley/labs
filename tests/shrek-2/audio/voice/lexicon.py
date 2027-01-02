"""Pronunciations for lip sync: CMUdict, a few names and noises of our own, and guesses for the rest.

Phones are ARPAbet with CMUdict stress digits (1 primary, 2 secondary, 0 none).
"""
import functools, os, re, unicodedata

HOME = os.environ.get('LIPS_HOME', '/tmp/lips')
VOWELS = set('AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split())
DIPH = {'AW', 'AY', 'EY', 'OW', 'OY'}

# Names, foreign words and noises the dictionary lacks or reads differently from the cast.
OWN = {k: v for k, v in (e.split(':') for e in '''
gingy:JH IH1 N JH IY0|mongo:M AA1 NG G OW0|farquaad:F AA1 R K W AA0 D|duloc:D UW1 L AA0 K|dronkey:D R AA1 NG K IY0|dronkeys:D R AA1 NG K IY0 Z|treant:T R IY1 AH0 N T
rumpelstiltskin:R AH2 M P AH0 L S T IH1 L T S K IH0 N|fluffington:F L AH1 F IH0 NG T AH0 N|magnifico:M AA0 N Y IY1 F IY0 K OW0|lovelocks:L AH1 V L AA2 K S
senor:S EH0 N Y AO1 R|senora:S EH0 N Y AO1 R AH0|senorita:S EH2 N Y AO0 R IY1 T AH0|senores:S EH0 N Y AO1 R EH0 S|adios:AA2 D IY0 OW1 S|ole:OW0 L EY1|si:S IY1
gracias:G R AA1 S IY0 AH0 S|hola:OW1 L AA0|amigo:AA0 M IY1 G OW0|amigos:AA0 M IY1 G OW0 S|vamonos:V AA1 M OW0 N OW0 S|oye:OW1 Y EY0|caballo:K AA0 B AY1 OW0|tonto:T OW1 N T OW0
gato:G AA1 T OW0|pinata:P IH0 N Y AA1 T AH0|ay:AY1|aye:AY1|que:K EY1|muy:M W IY1|bien:B Y EH1 N|amor:AA0 M AO1 R|caramba:K AH0 R AA1 M B AH0|fiesta:F IY0 EH1 S T AH0
ja:Y AA1|jawohl:Y AA0 V OW1 L|und:UH1 N T|nein:N AY1 N|danke:D AA1 NG K AH0|wunderbar:V UH1 N D ER0 B AA2 R|achtung:AA1 K T UH2 NG|schnell:SH N EH1 L|meine:M AY1 N AH0
ach:AA1 K|zat:Z AE1 T|zis:Z IH1 S|vill:V IH1 L|haff:HH AE1 F|dieter:D IY1 T ER0|oui:W IY1|voila:V W AA2 L AA1|appetit:AE2 P AH0 T IY1|garde:G AA1 R D|croquet:K R OW0 K EY1
mr:M IH1 S T ER0|mrs:M IH1 S IH0 Z|dr:D AA1 K T ER0|tv:T IY2 V IY1|ok:OW2 K EY1|vip:V IY2 AY2 P IY1|vips:V IY2 AY2 P IY1 Z|aka:EY2 K EY2 EY1
ow:AW1|ouch:AW1 CH|owch:AW1 CH|yow:Y AW1|yeow:Y AW1|yowch:Y AW1 CH|yeowch:Y AW1 CH|yeeowch:Y IY2 AW1 CH|ew:IY1 UW1|ugh:AH1|urgh:ER1|argh:AA1 R|aargh:AA1 R|agh:AA1|arg:AA1 R
arr:AA1 R|ar:AA1 R|rawr:R AO1 R|rah:R AA1|gah:G AA1|eugh:Y AH1|yech:Y EH1 K|bleh:B L EH1|meh:M EH1|oof:UH1 F|uff:AH1 F|oomph:UH1 M F|unh:AH1 N|urk:ER1 K|hrk:HH ER1 K|hurk:HH ER1 K
hmm:HH M|hm:HH M|mm:M|mhm:M HH M|hmph:HH M F|humph:HH AH1 M F|mmph:M F|mmf:M F|mf:M F|ahem:AH0 HH EH1 M|psst:P S T|pst:P S T|pfft:P F T|pff:P F|tsk:T S|grr:G ER1|gr:G ER1
brr:B ER1|br:B ER1|sh:SH|shh:SH|eek:IY1 K|eep:IY1 P|oa:OW1 AH0|oho:OW2 HH OW1|tra:T R AA1|hai:HH AY1|hiyah:HH IY2 Y AA1|hyah:HH Y AA1|yeehaw:Y IY2 HH AO1|woohoo:W UW2 HH UW1
er:ER1|erm:ER1 M|whoa:W OW1|woah:W OW1|whee:W IY1|whoo:W UW1|phew:F Y UW1|aw:AO1|oi:OY1|oy:OY1|tut:T AH1 T|pshaw:SH AO1|ribbit:R IH1 B IH0 T
poppet:P AA1 P AH0 T|dearie:D IH1 R IY0|roomie:R UW1 M IY0|wakey:W EY1 K IY0|clop:K L AA1 P|crumbly:K R AH1 M B L IY0|doublet:D AH1 B L AH0 T|gassy:G AE1 S IY0
whinny:W IH1 N IY0|smite:S M AY1 T|dismount:D IH0 S M AW1 N T|crumpet:K R AH1 M P AH0 T|teardrop:T IH1 R D R AA2 P|ruffian:R AH1 F IY0 AH0 N|queenship:K W IY1 N SH IH2 P|giddying:G IH1 D IY0 IH0 NG|postcode:P OW1 S T K OW2 D
'''.replace('\n', '|').split('|') if e)}

# Words that rarely carry the beat of a sentence.
LIGHT = set('''a an the and or but nor so if as than that this these those of to in on at by for from with into onto upon about over under off up out
i me my mine you your yours he him his she her hers it its we us our ours they them their theirs myself yourself himself herself itself ourselves themselves
is am are was were be been being do does did have has had will would shall should can could may might must 's
i'm i've i'll i'd you're you've you'll you'd he's he'll he'd she's she'll she'd it's it'll we're we've we'll we'd they're they've they'll they'd that's there's here's what's who's let's
isn't aren't wasn't weren't don't doesn't didn't haven't hasn't hadn't won't wouldn't can't couldn't shouldn't ain't gonna wanna gotta
some any there here then when where which who whom whose what how just very too also not'''.split())
# Among those, the ones that take a beat more readily.
MID = set("not don't didn't won't can't couldn't never this that these those what who why how where when you me my your mine all now then up out off down away".split())

# Words that tend to carry the point of a sentence.
STRONG = set("no never not nothing nobody none stop wait why what who yes please help love hate always everything everyone everybody all only mine really impossible enough now".split())

_D = None


def load():
    global _D
    if _D is None:
        _D = {}
        for ln in open(f'{HOME}/cmudict.dict', encoding='utf8'):
            w, *p = ln.split('#')[0].split()
            _D.setdefault(re.sub(r'\(\d+\)$', '', w), []).append(tuple(p))
        for k, v in OWN.items(): _D[k] = [tuple(v.split())]
    return _D


def base(p): return p.rstrip('012')
def stress(p): return int(p[-1]) if p[-1].isdigit() else -1
def vowel(p): return p[-1].isdigit()


def norm(w):
    w = unicodedata.normalize('NFKD', w.lower().replace('’', "'").replace('‘', "'")).encode('ascii', 'ignore').decode()
    return re.sub(r"[^a-z0-9']", '', w)


def demote(ps): return tuple(p[:-1] + '2' if p.endswith('1') else p for p in ps)


def plural(ps):
    e = base(ps[-1])
    return ps + (('IH0', 'Z') if e in ('S', 'Z', 'SH', 'ZH', 'CH', 'JH') else ('S',) if e in ('P', 'T', 'K', 'F', 'TH') else ('Z',))


def past(ps):
    e = base(ps[-1])
    return ps + (('IH0', 'D') if e in ('T', 'D') else ('T',) if e in ('P', 'K', 'F', 'TH', 'S', 'SH', 'CH') else ('D',))


def known(w):
    D = load()
    if w in D: return D[w][0]
    return None


def stems(s):
    out = [s, s + 'e']
    if len(s) > 2 and s[-1] == s[-2]: out.insert(0, s[:-1])
    if s.endswith('i'): out.insert(0, s[:-1] + 'y')
    return out


def derive(w):
    """Inflections, British spellings, affixes and compounds of known words."""
    if w.endswith("'s") or w.endswith("s'"):
        r = w[:-2] if w.endswith("'s") else w[:-1]; b = derive(r) or guess(r)
        return plural(b) if w.endswith("'s") else b
    k = known(w)
    if k: return k
    for a, b in (('our', 'or'), ('ise', 'ize'), ('isa', 'iza'), ('tre', 'ter'), ('ll', 'l'), ('ae', 'e')):
        if a in w:
            k = known(w.replace(a, b))
            if k: return k
    for suf, f in (('ies', plural), ('es', plural), ('s', plural), ('ied', past), ('ed', past), ('d', past),
                   ('ing', lambda p: p + ('IH0', 'NG')), ('iest', lambda p: p + ('AH0', 'S', 'T')), ('est', lambda p: p + ('AH0', 'S', 'T')),
                   ('ier', lambda p: p + ('ER0',)), ('er', lambda p: p + ('ER0',)), ('ers', lambda p: p + ('ER0', 'Z')), ('ily', lambda p: p + ('L', 'IY0')), ('ly', lambda p: p + ('L', 'IY0')),
                   ('ness', lambda p: p + ('N', 'AH0', 'S')), ('ish', lambda p: p + ('IH0', 'SH')), ('ful', lambda p: p + ('F', 'AH0', 'L')), ('less', lambda p: p + ('L', 'AH0', 'S')),
                   ('y', lambda p: p + ('IY0',)), ('ie', lambda p: p + ('IY0',)), ('ship', lambda p: p + ('SH', 'IH2', 'P')), ('ling', lambda p: p + ('L', 'IH0', 'NG'))):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            s = w[:-len(suf)] + ('i' if suf in ('ies', 'ied', 'iest', 'ier', 'ily') else '')
            for c in stems(s):
                k = known(c)
                if k and len(c) >= 3: return f(k)
    for pre, ph in (('un', 'AH0 N'), ('re', 'R IY0'), ('over', 'OW2 V ER0'), ('under', 'AH2 N D ER0'), ('out', 'AW2 T'), ('mis', 'M IH0 S'), ('dis', 'D IH0 S'), ('super', 'S UW2 P ER0')):
        if w.startswith(pre) and len(w) - len(pre) >= 3:
            k = known(w[len(pre):])
            if k: return tuple(ph.split()) + k
    best = None
    for i in range(3, len(w) - 2):
        a, b = known(w[:i]), known(w[i:]) or (derive(w[i:]) if len(w) - i > 4 and i > 3 else None)
        if a and b and any(map(vowel, a)) and any(map(vowel, b)):
            sc = min(i, len(w) - i)
            if not best or sc > best[0]: best = (sc, a + demote(b))
    if best: return best[1]
    for a, b in (('our', 'or'), ('ise', 'ize'), ('is', 'iz')):
        if a in w:
            r = derive(w.replace(a, b))
            if r: return r
    return None


# Letter to sound, longest first. Only for words nothing else explains.
G2P = [('tion', 'SH AH0 N'), ('sion', 'ZH AH0 N'), ('ough', 'AO1'), ('augh', 'AO1'), ('eigh', 'EY1'), ('igh', 'AY1'), ('tch', 'CH'), ('sch', 'SH'), ('ture', 'CH ER0'), ('eau', 'OW1'),
       ('ch', 'CH'), ('sh', 'SH'), ('th', 'TH'), ('ph', 'F'), ('wh', 'W'), ('ck', 'K'), ('ng', 'NG'), ('nk', 'NG K'), ('qu', 'K W'), ('gh', ''), ('dg', 'JH'),
       ('ee', 'IY1'), ('ea', 'IY1'), ('ie', 'IY1'), ('ei', 'EY1'), ('ey', 'IY1'), ('oo', 'UW1'), ('ou', 'AW1'), ('ow', 'OW1'), ('oa', 'OW1'), ('oe', 'OW1'), ('oi', 'OY1'), ('oy', 'OY1'),
       ('ai', 'EY1'), ('ay', 'EY1'), ('au', 'AO1'), ('aw', 'AO1'), ('ew', 'UW1'), ('eu', 'UW1'), ('ue', 'UW1'), ('ui', 'UW1'),
       ('ar', 'AA1 R'), ('or', 'AO1 R'), ('er', 'ER1'), ('ir', 'ER1'), ('ur', 'ER1'), ('ah', 'AA1'), ('oh', 'OW1'), ('uh', 'AH1'), ('eh', 'EH1')]
ONE = dict(a='AE1', e='EH1', i='IH1', o='AA1', u='AH1', y='IH1', b='B', c='K', d='D', f='F', g='G', h='HH', j='JH', k='K', l='L', m='M', n='N', p='P', q='K', r='R', s='S', t='T', v='V', w='W', x='K S', z='Z')
LONG = dict(a='EY1', e='IY1', i='AY1', o='OW1', u='UW1')


def guess(w):
    w = re.sub(r'[^a-z]', '', w)
    if not w: return ('AH0',)
    if re.fullmatch(r'(kn|wr|ps)', w[:2]): w = w[1:]
    magic = re.search(r'([aeiou])([b-df-hj-np-tv-z])e$', w) if len(w) > 3 else None
    end = len(w) - 1 if len(w) > 3 and w.endswith('e') and not w.endswith(('le', 'ee', 'ie', 'ye')) and re.search('[aeiouy]', w[:-1]) else len(w)
    out, i = [], 0
    while i < end:
        c, nx = w[i], w[i + 1:i + 2]
        if magic and i == magic.start(1): out.append(LONG[c]); i += 1; continue
        for a, b in G2P:
            if w.startswith(a, i) and not (a in ('er', 'ar', 'or', 'ir', 'ur') and w[i + 2:i + 3] in tuple('aeiou')):
                out += b.split(); i += len(a); break
        else:
            if c == nx and c not in 'aeiou': i += 1; continue
            if c == 'y': out.append('Y' if i == 0 or (nx and nx in 'aeiou') else 'IY1' if i == len(w) - 1 and out and any(map(vowel, out)) else 'AY1' if not re.search('[aeiou]', w) else 'IH1')
            elif c == 'c' and nx in ('e', 'i', 'y'): out.append('S')
            elif c == 'g' and nx in ('e', 'i', 'y') and i > 0: out.append('JH')
            elif c == 'h' and i > 0 and (not nx or nx not in 'aeiouy'): pass
            elif i == len(w) - 1 and c in 'aou' and i > 0: out.append({'a': 'AH0', 'o': 'OW1', 'u': 'UW1'}[c])
            elif i == len(w) - 1 and c in 'aeiou': out.append({'a': 'AA1', 'e': 'IY1', 'i': 'AY1', 'o': 'OW1', 'u': 'UW1'}[c])
            elif c == 'l' and w[i:] == 'le': out += ['AH0', 'L']; break
            else: out += ONE[c].split()
            i += 1
    vs = [k for k, p in enumerate(out) if vowel(p)]
    if not vs: return tuple(out) if set(out) <= {'M', 'HH', 'S', 'SH', 'F', 'P', 'T', 'Z', 'N'} and out else tuple(out) + ('AH1',)
    main = next((k for k in vs if out[k].endswith('1')), vs[0])
    if len(vs) > 2 and main == vs[0]: main = vs[-2]
    return tuple((base(p) + ('1' if k == main else '0')) if vowel(p) else p for k, p in enumerate(out))


def noise(w):
    """Cries and hums spelled any which way."""
    s = re.sub(r'(.)\1+', r'\1', w)
    table = {'a': 'AA1', 'ah': 'AA1', 'ha': 'HH AA1', 'hah': 'HH AA1', 'o': 'OW1', 'oh': 'OW1', 'u': 'AH1', 'uh': 'AH1', 'e': 'EH1', 'eh': 'EH1', 'i': 'AY1', 'm': 'M', 'hm': 'HH M',
             'aw': 'AO1', 'wa': 'W AA1', 'wah': 'W AA1', 'ya': 'Y AA1', 'yah': 'Y AA1', 'yagh': 'Y AA1', 'agh': 'AA1', 'argh': 'AA1 R', 'ar': 'AA1 R', 'ugh': 'AH1', 'ew': 'IY1 UW1',
             'wo': 'W UW1', 'woh': 'W OW1', 'who': 'HH UW1', 'whoa': 'W OW1', 'oa': 'OW1 AH0', 'gr': 'G ER1', 'br': 'B ER1', 'sh': 'SH', 'pst': 'P S T', 'pft': 'P F T', 'hrk': 'HH ER1 K',
             'hmph': 'HH M F', 'mph': 'M F', 'mf': 'M F', 'um': 'AH1 M', 'ra': 'R AA1', 'rah': 'R AA1', 'rawr': 'R AO1 R', 'ow': 'AW1', 'huh': 'HH AH1', 'heh': 'HH EH1', 'gah': 'G AA1'}
    if re.fullmatch(r'o{2,}h*', w): return ('UW1',)
    if re.fullmatch(r'e{2,}', w): return ('IY1',)
    if re.fullmatch(r'ho{2,}', w): return ('HH', 'UW1')
    if re.fullmatch(r'he{2,}', w): return ('HH', 'IY1')
    if re.fullmatch(r'ye{2,}', w): return ('Y', 'IY1')
    if re.fullmatch(r'(ha){2,}h?', s): return ('HH', 'AH0') * (s.count('h') - 1 - s.endswith('h')) + ('HH', 'AA1')
    if re.fullmatch(r'(he){2,}h?', s): return ('HH', 'EH0') * (s.count('h') - 1 - s.endswith('h')) + ('HH', 'EH1')
    if re.fullmatch(r'(ho){2,}', s): return ('HH', 'OW0') * (s.count('h') - 1) + ('HH', 'OW1')
    if s in table and (s != w or w not in load()): return tuple(table[s].split())
    return None


def number(w):
    from speak import num
    m = re.fullmatch(r'\d+(?:\.\d+)?(?:st|nd|rd|th)?', w)
    return num(m) if m else ''


@functools.lru_cache(None)
def say(w):
    """-> tuple of alternative pronunciations for one normalised word."""
    D = load()
    if w in D: return tuple(D[w][:4])
    if w.endswith("in'") and w[:-1] + 'g' in D: return (tuple('N' if p == 'NG' else p for p in D[w[:-1] + 'g'][0]),)
    w = w.strip("'")
    if not w: return ()
    if w in D: return tuple(D[w][:4])
    if re.fullmatch(r'\d+(st|nd|rd|th)?', w):
        return (tuple(p for part in re.split(r'[\s,-]+', number(w)) if part for p in say(part)[0]),)
    n = noise(w)
    if n and re.search(r'(.)\1\1|^(ha|he|ho){2}', w): return (n,)
    if re.search(r'(.)\1\1', w):
        for k in ((r'\1', r'\1\1') if re.search(r'([aiouy])\1{2,}$', w) and not re.search('[aeiou]', re.sub(r'(.)\1{2,}$', '', w)) else (r'\1\1', r'\1')):
            c = re.sub(r'(.)\1{2,}', k, w)
            if c in D: return tuple(D[c][:2])
        c = re.sub(r'([aeiou])\1{2,}', r'\1', re.sub(r'([^aeiou])\1{2,}', r'\1', w))
        if c in D: return tuple(D[c][:2])
        w = re.sub(r'(.)\1{2,}', r'\1', w)
    d = derive(w)
    if d: return (d,)
    if n: return (n,)
    if "'" in w:
        d = derive(w.replace("'", ''))
        if d: return (d,)
    return (guess(w),)


def drawn(w): return bool(re.search(r'([a-z])\1\1', w.lower()))
