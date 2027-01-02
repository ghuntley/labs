"""Turns on-screen text into what the voice model should read: numbers, money, times
and abbreviations written out the British way, and Scots words and place names respelt
where the model is apt to misread them."""
import re
from num2words import num2words


def num(n): return num2words(int(n), lang='en_GB').replace(',', '')
def ordinal(n): return num2words(int(n), to='ordinal', lang='en_GB').replace(',', '')
def year(n): return num2words(int(n), to='year', lang='en_GB')
def digits(s): return ' '.join('oh' if c == '0' else num(c) for c in s)
def plural(w): return w[:-1] + 'ies' if w.endswith('y') else w + ('es' if w.endswith('x') else 's')


# Respellings, matched whatever the capitals.
SAY = {
    # people and places
    'edinburgh': 'Edinburra', 'musselburgh': 'Musselburra', 'jedburgh': 'Jedburra', 'helensburgh': 'Helensburra',
    'leith': 'Leeth', 'dalkeith': 'Dalkeeth', 'buccleuch': 'Buh-cloo', 'kirkcaldy': 'Kir-cawdy', 'milngavie': 'Mull-guy',
    'hawick': 'Hoyk', 'berwick': 'Berrick', 'glamis': 'Glahms', 'islay': 'Eye-la', 'culzean': 'Cullane', 'anstruther': 'Anster',
    'corrour': 'Corr-oor', 'rannoch': 'Rannock', 'tyndrum': 'Tine-drum', 'crianlarich': 'Cree-an-larrick', 'loch': 'lock', 'lochs': 'locks',
    'lochaber': 'Lock-abber', 'lochside': 'lock-side', 'saughton': 'Sawton', 'broughton': 'Brawton', 'holyrood': 'Holly-rood',
    'muirhouse': 'Mure-house', 'penicuik': 'Pennycook', 'sauchiehall': 'Socky-hall', 'govan': 'Guvvan', 'wemyss': 'Weems',
    'hibs': 'Hibbs', 'hibees': 'High-bees', 'ibrox': 'Eye-brox', 'celtic': 'Seltic', 'dalglish': 'Dal-gleesh', 'souness': 'Soo-ness',
    'holborn': 'Hoe-burn', 'marylebone': 'Marlibun', 'southwark': 'Suthuck', 'greenwich': 'Grennitch', 'leicester': 'Lester',
    'menzies': 'Mingis', 'cockburn': 'Co-burn', 'mackay': 'Muh-kye', 'macleod': 'Muh-cloud', 'mcleod': 'Muh-cloud', 'strachan': 'Strawn',
    'andreas': 'An-dray-us', 'kierkegaard': 'Keerka-gaard', 'søren': 'Suren', 'soren': 'Suren',
    'lazenby': 'Layzenby', 'blofeld': 'Blow-feld', 'siouxsie': 'Suzie', 'irn-bru': 'Iron Brew', 'irn bru': 'Iron Brew',
    'camus': 'Camoo', 'sartre': 'Sartra', 'eilidh': 'Aylee', 'ruairidh': 'Rory', 'siobhan': 'Shivawn',
    # Scots
    'cannae': 'canny', 'dinnae': 'dinny', 'didnae': 'didny', 'wisnae': 'wizny', 'wasnae': 'wuzny', 'couldnae': 'couldny',
    'wouldnae': 'wouldny', 'shouldnae': 'shouldny', 'willnae': 'willny', 'winnae': 'winny', 'isnae': 'izny', 'hasnae': 'hazny',
    'havenae': 'havny', 'hadnae': 'hadny', 'doesnae': 'dizny', 'disnae': 'dizny', 'daesnae': 'dizny', 'arenae': 'arny',
    'werenae': 'wurny', 'wurnae': 'wurny', 'neednae': 'needny', 'isna': 'izna', 'wisna': 'wizna',
    'nae': 'nay', 'naebody': 'nay-body', 'naething': 'nay-thing', 'tae': 'tay', 'intae': 'in-tay', 'ontae': 'on-tay',
    'gonnae': 'gonny', 'wannae': 'wanny', 'gaun': 'gawn', 'gaunnae': 'gonny', 'gie': 'ghee', "gie's": "ghee's", 'gies': 'gheez', 'gied': 'gheed',
    'hae': 'hay', 'dae': 'day', 'daein': 'dayin', 'fae': 'fay', 'frae': 'fray', 'sae': 'say', 'whae': 'whay', 'twa': 'twah', 'wha': 'whah',
    "wi'": 'wi', "a'": 'aw', "o'": 'uh', 'awa': 'awah', "awa'": 'awah', 'fitba': 'fitbaw', "fitba'": 'fitbaw',
    'wean': 'wain', 'weans': 'wains', 'dreich': 'dreek', 'glaikit': 'glaykit', 'haar': 'harr', 'swally': 'swolly', 'swallie': 'swolly',
    'haver': 'hayver', 'havering': 'hayvering', 'haverin': 'hayverin', 'heid': 'heed', 'heids': 'heeds', 'deid': 'deed', 'stairheid': 'stair-heed',
    'och': 'ock', 'wheisht': 'wheesht', 'haud': 'hawd', 'cauld': 'cawld', 'auld': 'awld', 'guid': 'gid', 'youse': 'yooz', 'yous': 'yooz',
    'sassenach': 'sassenack', 'sassenachs': 'sassenacks', 'ceilidh': 'kaylee', 'slainte': 'slancha', 'slàinte': 'slancha', 'brae': 'bray', 'braes': 'brays',
    'polis': 'pollis', 'schemie': 'scheemy', 'schemies': 'scheemies', 'teuchter': 'tyookter', 'teuchters': 'tyookters',
    'giro': 'jyro', 'giros': 'jyros', 'wide-o': 'wide-oh', 'wis': 'wiz', 'haun': 'hawn', 'hauns': 'hawnz', 'staun': 'stawn',
    'stoater': 'stoter', 'stoatin': 'stotin', 'stoating': 'stoting', 'pechin': 'peckin', 'peching': 'pecking', 'droukit': 'drookit',
    'bampot': 'bam-pot', 'catboy': 'cat-boy', 'likesay': 'like say', 'cmon': "c'mon", 'kennin': 'kennin',
    'grandweans': 'grand-wains', 'corstorphine': 'Cor-storfin', 'hampden': 'Hamden', 'roald dahl': 'Roo-ald Dahl', 'juventus': 'You-ventus',
    'leccy': 'lecky', 'skiver': 'skyver', 'thole': 'thole', 'specky': 'specky',
    'mi casa': 'mee cahsa', 'bijou': 'beezhoo', 'toco': 'tocko', 'hi-fi': 'high-fi', 'rockys': 'Rockies', 
    'clickety click': 'clickety-click', 'lavvy': 'lavvy', 'radge': 'radge', 'mmf': 'mmph', 'yesss': 'yesss', "no'": 'no', 'ach': 'ach',
    'raaagh': 'raaargh', 'aaagh': 'aaargh', 'aagh': 'argh',
    # other
    'café': 'caffay', 'cliché': 'cleeshay', 'naïve': 'naive', 'déjà vu': 'dayzha voo', 'voilà': 'vwahla', 'voila': 'vwahla',
    'garçon': 'garson', 'garcon': 'garson', "maître d'": 'mayter dee', "maitre d'": 'mayter dee', 'en suite': 'on sweet', 'en-suite': 'on sweet',
    'ensuite': 'on sweet', 'pied-à-terre': 'pyay-da-tair', 'pied-a-terre': 'pyay-da-tair', 'bon appétit': 'bon appeteet', 'bon appetit': 'bon appeteet',
    "c'est la vie": 'say la vee', 'hors d\'oeuvres': 'or durves', 'crudités': 'crooditay', 'crudites': 'crooditay',
    'glycoprotein': 'glyco-protein', 'lymphocyte': 'limfo-site', 'lymphocytes': 'limfo-sites',
    'gondii': 'gon-dee-eye', "kaposi's": "Ka-poshee's", 'gaol': 'jail', 'draught': 'draft', 'draughts': 'drafts', 'draughty': 'drafty',
}
SAY = {k: v for k, v in SAY.items() if k != v.lower()}
# Words whose sound depends on the phrase.
PHRASE = [(r"\b((?:[Nn]obody|[Ss]omebody|[Aa]nybody|[Ee]verybody)'s|(?:I|[Yy]ou|[Ww]e|[Tt]hey)'ve|have|has|had|never|already) read\b", r'\1 red'),
          (r"\bI read your\b", 'I red your'), (r"\bLead wrapped\b", 'Leed wrapped'), (r"\b(dog|his|its) lead\b(?! (role|singer))", r'\1 leed'),
          (r"\bThere's a do on\b", "There's a doo on"),
          (r"\b(own|the|my|our|his|her) close\b(?=[,.!?]|$)", r'\1 clohss')]  # a tenement stair
_SAY = re.compile(r"(?<![\w'])(" + '|'.join(re.escape(k) for k in sorted(SAY, key=len, reverse=True)) + r")(?![\w])", re.I)

# Initialisms read letter by letter.
SPELL = 'HIV TV BBC ITV NHS CD DJ GP DSS DHSS MOT VAT ID OBE RAF SAS GB UK USA EU GCSE CSE IQ PC VCR VHS LP EP ATM B&B A&E M&S C&A HMV RBS SFA SPL FA UEFA HQ RIP OK ASAP DIY PMT OTT PS PSST'.split()
SPELL = [s for s in SPELL if s not in ('OK', 'UEFA', 'PSST')]
FIXED = {'007': 'double oh seven', 'A&E': 'A and E', 'B&B': 'B and B', 'M&S': 'M and S', 'C&A': 'C and A', 'R&B': 'R and B',
         'CD4': 'C D four', 'BBC2': 'B B C two', 'BBC1': 'B B C one', 'CD-4': 'C D four', 'T4': 'T four', 'T-4': 'T four', 'gp120': 'G P one twenty', 'GP120': 'G P one twenty',
         'A1': 'A one', 'M1': 'M one', 'M8': 'M eight', 'M25': 'M twenty-five', 'A9': 'A nine', 'A90': 'A ninety', 'A82': 'A eighty-two',
         'OK': 'okay', 'O.K.': 'okay', 'Ok': 'okay', 'ok': 'okay', 'AIDS': 'Aids', 'NATO': 'Nato', 'ASBO': 'Azbo', 'UEFA': 'You-ayfa', 'FIFA': 'Feefa',
         '24/7': 'twenty-four seven', '50/50': 'fifty-fifty', '50-50': 'fifty-fifty', '999': 'nine nine nine', '9-5': 'nine to five', '9 to 5': 'nine to five',
         'SW1': 'S W one', 'W1': 'W one', 'N1': 'N one', 'E1': 'E one', 'SE1': 'S E one', 'NW1': 'N W one', 'EH6': 'E H six', '2CV': 'two C V',
         'Dr No': 'Doctor No', 'Dr. No': 'Doctor No', 'X-ray': 'ex-ray', 'x-ray': 'ex-ray', 'T-shirt': 'tee-shirt', 't-shirt': 'tee-shirt', 'T-cell': 'tee cell',
         'T-cells': 'tee cells', 'T cells': 'tee cells', 'U-turn': 'you-turn', 'e.g.': 'for example', 'i.e.': 'that is', 'etc.': 'et cetera.', 'etc': 'et cetera',
         'vs': 'versus', 'vs.': 'versus', 'approx.': 'approximately', 'p.m.': 'P M', 'a.m.': 'A M'}
_FIXED = re.compile(r"(?<![\w.])(" + '|'.join(re.escape(k) for k in sorted(FIXED, key=len, reverse=True)) + r")(?![\w])")
_SPELL = re.compile(r"\b(" + '|'.join(s for s in SPELL if '&' not in s) + r")(s|'s)?\b")
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'


def money(m):
    whole, frac, mult = int(m[1].replace(',', '')), m[2], (m[3] or '').lower()
    if mult:
        scale = {'k': 'thousand', 'grand': 'grand', 'm': 'million', 'million': 'million', 'bn': 'billion', 'billion': 'billion', 'thousand': 'thousand'}[mult]
        n = num(whole) + (f' point {digits(frac)}' if frac else '')
        return f'{n} grand' if scale == 'grand' else f'{n} {scale} pounds'
    p = int((frac or '0').ljust(2, '0')[:2])
    if not whole: return f'{num(p)} p'
    s = f"{num(whole)} pound{'' if whole == 1 else 's'}"
    if not p: return s
    return f"{num(whole)} pound {num(p) if p >= 10 else 'and ' + num(p) + ' p'}"


def clock(m):
    h, mi = int(m[1]), int(m[2])
    return f"{num(h)} o'clock" if not mi else f'{num(h)} oh {num(mi)}' if mi < 10 else f'{num(h)} {num(mi)}'


def plain(t):
    """Numbers and abbreviations written out, names left as spelt."""
    src = t
    t = t.replace('’', "'").replace('‘', "'").replace('“', '').replace('”', '').replace('"', '').replace('…', '...').replace('*', '').replace('_', ' ')
    t = re.sub(r'[♪♫#~^<>\[\]{}|]', ' ', t)
    t = re.sub(r'\s*\(([^)]*)\)\s*', r', \1, ', t)
    t = _FIXED.sub(lambda m: FIXED[m[1]], t)
    t = re.sub(r'\bNo\.\s?(?=\d)', 'number ', t)
    t = re.sub(r"\bMrs\.?(?=\s)", 'Missus', t); t = re.sub(r"\bMr\.?(?=\s)", 'Mister', t); t = re.sub(r"\bMs\.?(?=\s+[A-Z])", 'Miz', t)
    t = re.sub(r"\bDr\.?(?=\s+[A-Z])", 'Doctor', t); t = re.sub(r"(?<=[a-z] )St\b(?=[,.!?]|$)", 'Street', t); t = re.sub(r"\bSt\.?(?=\s+[A-Z])", 'Saint', t)
    t = re.sub(r"\bProf\.", 'Professor', t); t = re.sub(r"\bSgt\.?", 'Sergeant', t); t = re.sub(r"\bJr\b\.?", 'Junior', t)
    t = re.sub(r'£\s?(\d[\d,]*)(?:\.(\d+))?(?:\s?(k|grand|m|million|bn|billion|thousand)\b)?', money, t)
    t = re.sub(r'\$(\d[\d,]*)(?:\.(\d\d))?', lambda m: f"{num(m[1].replace(',', ''))} dollars" + (f' {num(m[2])}' if m[2] else ''), t)
    t = re.sub(r'\b(\d+)p\b', lambda m: f'{num(m[1])} p', t)
    t = re.sub(r'\b(\d+)k\b', lambda m: f'{num(m[1])} K', t)
    t = re.sub(r'(\d+(?:\.\d+)?)\s?%', lambda m: m[1] + ' percent', t)
    t = re.sub(r'\b(\d{1,2})[:.](\d\d)\s?(am|pm|a\.m\.|p\.m\.|A M|P M)', lambda m: (num(m[1]) if m[2] == '00' else clock(m)) + ' ' + ' '.join(m[3].replace('.', '').replace(' ', '').upper()), t)
    t = re.sub(r'\b(\d{1,2})\s?(am|pm)\b', lambda m: f"{num(m[1])} {' '.join(m[2].upper())}", t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)\b', clock, t)
    t = re.sub(rf'\b(\d{{1,2}})(?:st|nd|rd|th)? (?:of )?({MONTHS})', lambda m: f'the {ordinal(m[1])} of {m[2]}', t).replace('the the ', 'the ')
    t = re.sub(rf'\b({MONTHS}) (\d{{1,2}})(?:st|nd|rd|th)?\b', lambda m: f'{m[1]} the {ordinal(m[2])}', t)
    t = re.sub(r"(?<!\w)'?(\d0|\d{3}0)'?s\b", lambda m: plural(year(m[1]) if len(m[1]) == 4 else num(m[1])), t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: ordinal(m[1]), t)
    t = re.sub(r'\b(\d{1,2})\s?[-–:]\s?(\d{1,2})\b', lambda m: f"{num(m[1]) if m[1] != '0' else 'nil'} {'nil' if m[2] == '0' else num(m[2])}", t)  # scores and odds
    t = re.sub(r'\b(\d+)/(\d+)\b', lambda m: {('1', '2'): 'a half', ('1', '4'): 'a quarter', ('3', '4'): 'three quarters'}.get((m[1], m[2]), f'{num(m[1])} to {num(m[2])}'), t)
    t = re.sub(r'\b0\d{2,4}[ -]?\d{3,4}[ -]?\d{3,4}\b', lambda m: ', '.join(digits(g) for g in re.split(r'[ -]', m[0])), t)
    t = re.sub(r'\b(\d+)\.(\d+)\b', lambda m: f'{num(m[1])} point {digits(m[2])}', t)
    t = re.sub(r'\b(\d+)\s?(kg|km|mph|ml|mg|cm|mm|ft|lb|lbs|mins?|secs?|hrs?)\b', lambda m: num(m[1]) + ' ' + {'kg': 'kilos', 'km': 'kilometres', 'mph': 'miles an hour', 'ml': 'mil',
               'mg': 'milligrams', 'cm': 'centimetres', 'mm': 'millimetres', 'ft': 'feet', 'lb': 'pounds', 'lbs': 'pounds', 'min': 'min', 'mins': 'mins', 'sec': 'sec', 'secs': 'secs', 'hr': 'hour', 'hrs': 'hours'}[m[2]], t)
    t = re.sub(r'\b\d{1,3}(?:,\d{3})+\b', lambda m: num(m[0].replace(',', '')), t)
    t = re.sub(r'\b(1[5-9]\d\d|20[0-3]\d)\b(?!\s*(?:pounds|quid|people|miles|pints|times|quid))', lambda m: year(m[1]), t)
    t = re.sub(r'\b([A-Z]{1,4})(\d+)\b', lambda m: f"{' '.join(m[1])} {num(m[2])}", t)
    t = re.sub(r'\d+', lambda m: num(m[0]), t)
    t = _SPELL.sub(lambda m: ' '.join(m[1]) + ("'s" if m[2] else ''), t)
    t = t.replace('&', ' and ').replace('+', ' plus ').replace('=', ' equals ').replace('@', ' at ')
    t = re.sub(r'(?<=[a-z])/(?=[a-z])', ' or ', t)
    # Shouted capitals are read as ordinary words; the direction carries the volume.
    letters = [c for c in t if c.isalpha()]
    if len(letters) > 6 and sum(c.isupper() for c in letters) > 0.7 * len(letters):
        t = re.sub(r"(^|[.!?]\s+)([a-z])", lambda m: m[1] + m[2].upper(), t.lower()); t = re.sub(r"\bi\b", 'I', t)
    else: t = re.sub(r"\b[A-Z][A-Z']{2,}\b", lambda m: m[0].capitalize(), t)
    t = re.sub(r'\s*(—|–|--)\s*$', '...', t.strip())
    t = re.sub(r'\s*(—|–|--)\s*', ', ', t)
    t = re.sub(r'\s+-\s+', ', ', t)
    t = re.sub(r'!{2,}', '!', t); t = re.sub(r'\?{2,}', '?', t); t = re.sub(r'\?!|!\?', '?', t); t = re.sub(r'\.{4,}', '...', t)
    t = re.sub(r'^[\s.,]+', '', t)
    t = re.sub(r'([a-z])\1{3,}', r'\1\1\1', t)
    t = re.sub(r',\s*([,.!?])', r'\1', t); t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'[,:;]+$', '.', t)
    if t and t[-1] not in ".!?": t += '.'
    elif t.endswith("'") and not re.search(r"[.!?]'$", t): t += '.'
    return re.sub(r"(^|[.!?]\s+)([a-z])", lambda m: m[1] + m[2].upper(), t) if re.search(r'\d', src) else t


def _respell(m):
    w, r = m[1], SAY[m[1].lower()]
    return r[0].upper() + r[1:] if w[0].isupper() else r


def spoken(t):
    t = plain(t)
    for a, b in PHRASE: t = re.sub(a, b, t)
    t = _SAY.sub(_respell, t)
    t = re.sub(r"\b([a-zA-Z]{2,}in)'(?=[\s,.!?]|$)", r'\1', t)  # dropped g
    return t


def chunks(t, limit=240):
    """Long passages are performed in a few parts, cut at sentence ends."""
    if len(t) <= limit: return [t]
    n = -(-len(t) // limit); goal = len(t) / n
    parts, cur = [], ''
    bits = []
    for s in re.split(r'(?<=[.!?])\s+', t):
        while len(s) > limit * 1.3:  # one breathless sentence: cut at a comma
            cut = max((m.end() for m in re.finditer(r'[,;:] ', s[:limit])), default=0) or s.rfind(' ', 0, limit) + 1
            if cut <= 0: break
            bits.append(s[:cut].strip()); s = s[cut:]
        bits.append(s)
    for s in bits:
        if cur and len(parts) < n - 1 and len(cur) + len(s) / 2 > goal: parts.append(cur); cur = s
        else: cur = (cur + ' ' + s).strip()
    return parts + [cur]


def parts(t):
    """[(spoken, plain)] for each part of a line."""
    return [(spoken(c), c) for c in chunks(plain(t))]


def seconds(t):
    stops = max(0, len(re.findall(r'[.!?]+(?:\s|$)', t)) - 1)
    return round(0.3 + len(t) / 14 + 0.3 * stops + 0.15 * len(re.findall(r'[,;:]', t)), 2)
