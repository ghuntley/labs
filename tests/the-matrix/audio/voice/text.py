"""Line keys, spoken spellings and transcript comparison."""
import difflib, glob, hashlib, json, os, re
import judge as J

VERSION = '3'
CHAPTERS = ('trace rooftops white-rabbit metacortex interrogation adams-street red-pill pod neb construct dojo jump red-dress sentinel '
            'cypher back-in oracle ambush walls unplugged plan lobby bullet-time helicopter subway chase fire-escape the-one flight barks').split()


def key(l):
    """Identity of a performance: speaker, words and direction."""
    s = json.dumps([VERSION, l['who'], l['text'], l.get('emo'), round(float(l.get('int', 0.6)), 2), l.get('dir', '')], ensure_ascii=False)
    return hashlib.sha1(s.encode()).hexdigest()[:16]


def load_lines(d):
    out = []
    rank = {c: i for i, c in enumerate(CHAPTERS)}
    for f in sorted(glob.glob(os.path.join(d, '*.json')), key=lambda f: rank.get(os.path.basename(f)[:-5], 99)):
        j = json.load(open(f))
        for l in j['lines']:
            if l.get('dir') == 'placeholder': continue
            out.append({**l, 'ch': j['chapter']})
    return out


SAY = [(r'\bEMP\b', 'E M P'), (r'\bA\.I\.', 'A I'), (r'\bTV\b', 'TV'), (r'\bMr\.', 'Mister'), (r'\bMrs\.', 'Missus'), (r'\bDr\.', 'Doctor'),
       (r'\b1999\b', 'nineteen ninety-nine'), (r'\b2199\b', 'twenty-one ninety-nine'), (r'\b2069\b', 'twenty sixty-nine'),
       (r'\b303\b', 'three oh three'), (r'\bOK\b', 'okay'), (r'\bB two', 'B two'), (r'\.\.\.+', '...')]
# Alternative spellings tried on later takes when a name is misheard.
ALT = [(r'\bApoc\b', 'Aypock'), (r'\bDujour\b', 'Doo-zhoor'), (r'\bSavate\b', 'Savaht'), (r'\bReagan\b', 'Raygun'), (r'\bChoi\b', 'Choy'),
       (r'\bCypher', 'Cipher'), (r'\bE M P\b', 'E.M.P.'), (r'\bA I\b', 'A.I.'), (r'[Dd][ée]j[àa] vu', 'deja vu'), (r'\bTrin\b', 'Trinn'),
       (r'\bJujitsu|jujitsu', 'jiu-jitsu'), (r'\bSquiddy', 'Squiddie'), (r'\bunemployment\b', 'un-employment'), (r'\bB two', 'Bee two')]


def spoken(t, alt=False):
    t = t.replace('’', "'").replace('‘', "'").replace('…', '...').replace('“', '').replace('”', '').replace('"', '')
    t = re.sub(r'\s*(—|–|--)\s*$', '...', t)
    t = re.sub(r'\s*(—|–|--)\s*', ', ', t)
    t = re.sub(r'A\.I\.$', 'A I.', t)
    for a, b in SAY: t = re.sub(a, b, t)
    if alt:
        for a, b in ALT: t = re.sub(a, b, t)
        t = t.replace('E.M.P..', 'E.M.P.').replace('A.I..', 'A.I.')
    t = re.sub(r'^\s*(\.\.\.|,)\s*', '', t)
    t = re.sub(r'[\[\]()<>]', ' ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[-1] not in '.?!': t += '.'
    return t[:1].upper() + t[1:]


HEARD = {'apock': 'apoc', 'epoch': 'apoc', 'apac': 'apoc', 'apok': 'apoc', 'aypock': 'apoc', 'apox': 'apoc', 'epic': 'apoc', 'apoc': 'apoc', 'apak': 'apoc',
         'cipher': 'cypher', 'nio': 'neo', 'morphius': 'morpheus', 'doser': 'dozer', 'choy': 'choi', 'squidy': 'squiddy', 'squiddie': 'squiddy',
         'raygun': 'reagan', 'regan': 'reagan', 'reagen': 'reagan', 'bee': 'b', 'savaht': 'savate', 'savat': 'savate', 'dialing': 'dialling',
         'gray': 'grey', 'traveled': 'travelled', 'trinn': 'trin', 'practiced': 'practised', 'blondes': 'blonds', 'blonde': 'blond',
         'maam': 'mam', 'ma': 'mam', 'ok': 'ok', 'ya': 'you', 'em': 'them', 'yup': 'yes',
         # homophones
         'locke': 'lock', 'ciphers': 'cyphers', 'waist': 'waste', 'waistlines': 'wastelines', 'mussel': 'muscle'}
NAMES = {'apoc', 'dujour', 'savate', 'cypher', 'choi', 'squiddy', 'trin', 'nebuchadnezzar', 'dejavu', 'emp', 'reagan', 'dozer', 'wabash', 'balboa', 'jujitsu'}


def canon(t):
    for a, b in SAY:
        if a[2:3].isdigit(): t = re.sub(a, b, t)
    t = re.sub(r'\bE\.?\s?-?M\.?\s?-?P\b\.?', 'emp', t, flags=re.I)
    t = re.sub(r'\bA\.?\s?-?I\b\.?', 'ai', t)
    t = re.sub(r'\bT\.?\s?V\b\.?', 'tv', t)
    t = re.sub(r'\b303\b', 'three oh three', t)
    t = re.sub(r'\b(B|Bee)\s?-?212\b', 'b two twelve', t, flags=re.I)
    t = re.sub(r'\b212\b', 'two twelve', t)
    t = re.sub(r'\bthree[ -](zero|o|0)[ -]three\b', 'three oh three', t, flags=re.I)
    t = re.sub(r'\b(21st)\b', 'twenty first', t)
    t = re.sub(r'\b2,000\b', 'two thousand', t)
    t = re.sub(r'\bA+r*g*h+\b|\bA{3,}\w*', 'ah', t, flags=re.I)
    t = re.sub(r'\b(o+h+|a+h+|u+h+|u+g+h+|m{2,}|h+m+|s+h+|h+a+h*|w+h?o+a+h*|h+u+h+|o+w+|n+g+h+|g+a+h+)\b', ' ', t, flags=re.I)
    t = re.sub(r'd[eé]j[aà][ -]?v[uü]e?|dayzha voo|deja-vu', 'dejavu', t, flags=re.I)
    t = re.sub(r'\b(du|doo|dew|de|do|deux)[ -]?(jour|zhure|zhoor|jure|zhor|sure)\w*', 'dujour', t, flags=re.I)
    t = re.sub(r'\bji?u[ -]?j[iu]tsu|\bjujitsu|\bju[ -]?jitsu', 'jujitsu', t, flags=re.I)
    t = re.sub(r'\bma\'am\b', 'mam', t, flags=re.I)
    t = re.sub(r'\bpay ?phone\b', 'payphone', t, flags=re.I)
    t = re.sub(r'\bnon[ -]?stop\b', 'nonstop', t, flags=re.I)
    t = re.sub(r'\bcell ?phone\b', 'cellphone', t, flags=re.I)
    t = re.sub(r'\bcheck ?point\b', 'checkpoint', t, flags=re.I)
    t = re.sub(r'\bback ?up\b', 'backup', t, flags=re.I)
    t = re.sub(r'\bany ?more\b', 'anymore', t, flags=re.I)
    t = re.sub(r'\bkung[ -]?fu\b', 'kungfu', t, flags=re.I)
    # spellings that sound alike
    t = re.sub(r"\byou['’]re\b", 'your', t, flags=re.I)
    t = re.sub(r"\b(it|that|there|what|here)['’]s\b", r'\1 is', t, flags=re.I)
    t = re.sub(r"\b(I|we|you|they)['’]ve(?= [fv])", r'\1', t, flags=re.I)   # the v merges into the next consonant
    t = re.sub(r'\bwaste ?lines\b', 'wastelines', t, flags=re.I)
    t = re.sub(r'\b(charg|puls)es\b', r'\1e is', t, flags=re.I)
    t = re.sub(r"\bsquiddie['’]?s\b", 'squiddys', t, flags=re.I)
    t = t.replace('...', ' ')
    return [HEARD.get(w, w) for w in J.words(t)]


def errors(ref, hyp):
    """-> (wer, cer, longest dropped or invented stretch in letters)."""
    r, h = canon(ref), canon(hyp)
    if not r: return (0.0, 0.0, 0) if len(h) <= 2 else (1.0, 1.0, len(''.join(h)))
    if len(r) == len(h): h = [x if x in NAMES else y for x, y in zip(r, h)]
    else:
        # an invented name heard as two words, or merged with a neighbour
        for n in set(r) & NAMES:
            if n not in h:
                i = r.index(n); pre, post = r[:i], r[i + 1:]
                if h[:i] == pre and (not post or h[-len(post):] == post) and 0 < len(h) - len(pre) - len(post) <= 2: h = list(r)
    a, b = ''.join(r), ''.join(h)
    lost = max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if op != 'equal'] or [0])
    return J._lev(r, h) / len(r), J._lev(a, b) / len(a), lost
