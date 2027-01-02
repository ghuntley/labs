"""Prepares written lines for the voice model: clean-up, punctuation, chunking and respelling."""
import re

# Respellings for Rosharan names the voice model tends to misread.
LEX = {
    'Jasnah': 'Yasnah', 'Jezrien': 'Yezrien', 'Jezerezeh': 'Yezerezeh', 'Jah': 'Yah', 'Jushu': 'Yooshoo',
    'Jochi': 'Yochi', 'Szeth': 'Zeth', 'Sadeas': 'Sadeyus', 'Urithiru': 'Oorithiroo', 'Eshonai': 'Eshonigh',
    'Mraize': 'Muhraze', 'Braize': 'Braze', 'Rlain': 'Rillain', 'Rysn': 'Rissen', 'Roshone': 'Roshown',
    'Ialai': 'Yahligh', 'Chiri': 'Cheery', 'Kharbranth': 'Karbranth', 'Kharbranthian': 'Karbranthian', 'Kholin': 'Kolin',
    'Kholinar': 'Kolinar', 'Kholins': 'Kolins', 'Khen': 'Ken', 'Huio': 'Weeyo', 'Roion': 'Royon', 'Tvlakv': 'Tuvlack',
    'Vstim': 'Vustim', 'Drehy': 'Dray', 'Gawx': 'Gox', 'Wyndle': 'Windle', 'Aesudan': 'Aysoodan', 'Thude': 'Thood',
    'Glys': 'Gliss', 'Drlwan': 'Durlwan', 'Kstled': 'Kestled', 'Aqasix': 'Akasix', 'Aharietiam': 'Aharryettiam',
    'Moelach': 'Moelack', 'Iyatil': 'Yateel', 'Yaezir': 'Yayzeer', 'Puuli': 'Pooly', 'Eylita': 'Ayleeta',
    'Aimia': 'Aymia', 'cosmere': 'cozmeer', 'Cosmere': 'Cozmeer', 'Recreance': 'Reckreeance', 'Iriali': 'Eereeahlee',
    'Hauka': 'Howka', "Talenel'Elin": 'Talenel Ellin', 'Taln': 'Tallen', 'Ym': 'Eem', 'Kmakl': 'Kumackel',
    'Kdralk': 'Kudralk', 'Mrall': 'Murall', 'Arshqqam': 'Arshkahm', 'Nissiqqan': 'Nisseekahn', "Ua'pam": 'Oowapam',
    'Vazrmeb': 'Vazzermeb', 'Vrandl': 'Vrandel', 'Febrth': 'Febberth', 'Turlm': 'Turlem', 'Smta': 'Smeeta',
    'Vlxim': 'Vulxim', 'Brekv': 'Breck', 'Klisn': 'Klissen', 'Fimkn': 'Fimkin', 'Kylrm': 'Killerm', 'Ulvlk': 'Ulvelk',
    'gtet': 'gutet', 'Gthlebn': 'Guthlebben', 'Huqin': 'Hookin',
    "Numuhukumakiaki'aialunamor": 'Noomoo hookoo macky acky, eye ah loo nah more',
    "Hualinam'lunanaki'akilu": 'Wahleenam loonanacky akeeloo',
    'Thanksthanksthanksthanks': 'Thanks, thanks, thanks, thanks',
    "I'mfinethatwasanexperiment": "I'm fine, that was an experiment", 'Hrmm': 'Hmm', 'Mmmmm': 'Mmm', 'Mmmm': 'Mmm',
    'Hmmm': 'Hmm', 'Ooooh': 'Ooh', 'Oooh': 'Ooh', 'Aaahh': 'Aah', 'Nale': 'Nail', 'Syl': 'Sill', 'Sylphrena': 'Silfrena',
    'broam': 'brome', 'broams': 'bromes', 'Broams': 'Bromes', 'skyeels': 'sky eels', 'skyeel': 'sky eel',
    'Skyeels': 'Sky eels', 'axehound': 'axe hound', 'axehounds': 'axe hounds', 'Axehounds': 'Axe hounds',
    'Sekeir': 'Sekeer', 'Thaidakar': 'Thydakar', 'Nergaoul': 'Nergowl', 'Ico': 'Eeko', 'Riino': 'Reeno', 'Vai': 'Vye',
    'shiqua': 'sheekwa', 'Ryshadium': 'Ryshaydium', 'Hierocracy': 'Highrockracy', 'aviar': 'ayveear', 'Aviar': 'Ayveear',
    'seon': 'seeon', 'Seon': 'Seeon', 'Chemoarish': 'Kemmoarish', 'Restares': 'Restaress', 'Cephandrius': 'Seffandrius',
    'Tranquiline': 'Tranquillyne',
}
PHR = {
    'Q: ': 'Question. ',
    ' A: ': ' Answer. ',
    'Shshshsh?': 'Shh?',
    'ReShephir': 'Ray Shephir',
    'bristling V.': 'bristling vee.',
    'the U in': 'the you in',
    'Re-Shephir': 'Ray Shephir',
    'Ba-Ado-Mishram': 'Bah Ahdo Mishram',
    'Tai-na': 'Tynah',
    'tai-na': 'tynah',
    'Sja-anat': 'Shyanaht',
    'Yelig-nar': 'Yellignar',
    'Dai-Gonarthis': 'Dye Gonarthis',
    '-nimi': ' neemee',
    'Number 0013017-36': 'Number zero zero one three zero one seven, three six',
    'in 480': 'in four eighty',
    'CP4': 'see pee four',
}
_rx = re.compile(r"(?<![A-Za-z'])(" + '|'.join(sorted(map(re.escape, LEX), key=len, reverse=True)) + r")(?![A-Za-z])")

def respell(t):
    for a, b in PHR.items(): t = t.replace(a, b)
    t = re.sub(r"\b(GO|AM|NO|HA|WE|YOU|NOW|SYL|BE|ME|MY|NOT|ALL|DO|IS|IT|US|WHY|HOW|WHO|RUN|DIE|YES|OUT|OFF|ONE)\b", lambda m: m[1].capitalize(), t)
    return _rx.sub(lambda m: LEX[m[1]], t)

def clean(t):
    t = t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', '...').strip().lstrip('|')
    t = t.replace(' / ', ', ').replace('/', ' ')
    letters = re.sub(r'[^A-Za-z]', '', t)
    if len(letters) > 3 and sum(c.isupper() for c in letters) > 0.8 * len(letters):
        t = t.lower(); t = re.sub(r"(^|[.!?]\s+)([a-z])", lambda m: m[1] + m[2].upper(), t); t = re.sub(r"\bi\b", 'I', t)
        t = re.sub(r"[A-Za-z]+", lambda m: PROPER.get(m[0].lower(), m[0]), t)
    else:
        t = re.sub(r"\b[A-Z]{4,}\b", lambda m: PROPER.get(m[0].lower(), m[0].lower()), t)
    t = t.replace('"', '')
    t = re.sub(r"(^|[\s(])'(?=\w)", r"\1", t); t = re.sub(r"(?<=[.,!?])'", '', t); t = re.sub(r"(?<=[^s\s])'(?=[\s.,!?]|$)", '', t)
    t = re.sub(r"^\s*(\.{2,}|—)\s*", '', t)
    t = re.sub(r"\s*—\s*$", '...', t); t = re.sub(r"\s*—\s*", ', ', t)
    t = re.sub(r"\.{4,}", '...', t)
    t = re.sub(r"\s+", ' ', t).strip()
    return t

PROPER = {}
def learn_proper(names):
    for n in names:
        for w in re.findall(r"[A-Z][a-z]+", n):
            if w.lower() not in ('the', 'of', 'voice', 'storm', 'one', 'heart', 'honor', 'cook', 'guard', 'red', 'rock', 'lift', 'wit', 'pattern', 'ash', 'design', 'song', 'maps', 'beard', 'shadow', 'whisper', 'graves', 'felt', 'radiant', 'cultivation', 'darkness', 'child', 'man', 'men', 'god'):
                PROPER[w.lower()] = w
    for w in 'Honor Radiant Radiants Cultivation Odium Stormfather Tanavast Vyre Bondsmith Dalinar Kaladin Adolin Shallan Navani Jasnah Kholin Roshar Alethkar Urithiru'.split():
        PROPER[w.lower()] = w

def shape(t, e, k, m):
    """Punctuation is the cheapest stage direction."""
    if not t: return t
    hot = e in ('anger', 'excite', 'triumph', 'joy', 'urgent', 'fear', 'surprise', 'command', 'pain')
    if (k == 3 and hot or 'shout' in m) and t.endswith('.') and not t.endswith('..'):
        t = t[:-1] + '!'
        if k == 3: t = re.sub(r"(?<!\.)\. ", '! ', t)
    if k == 3 and 'shout' in m and t.endswith('?'): t = t[:-1] + '?!'
    if e in ('sad', 'grief', 'weary', 'guilt') and k >= 2 and t.endswith('!'): t = t[:-1] + '.'
    if e == 'flat': t = t.replace('!', '.')
    if t[-1] in ',;:': t = t[:-1] + '.'
    if t[-1].isalnum(): t += '.'
    return t

def chunks(t, limit=230):
    if len(t) <= limit: return [t]
    parts = re.split(r"(?<=[.!?;])\s+", t); out = ['']
    for p in parts:
        while len(p) > limit + 60:
            c = p.rfind(', ', 0, limit); c = c if c > 60 else p.rfind(' ', 0, limit)
            if out[-1]: out.append('')
            out[-1] = p[:c + 1].strip(); out.append(''); p = p[c + 1:].strip()
        if out[-1] and len(out[-1]) + len(p) > limit: out.append(p)
        else: out[-1] = (out[-1] + ' ' + p).strip()
    out = [o for o in out if o]
    if len(out) > 1 and len(out[-1]) < 40: out[-2:] = [out[-2] + ' ' + out[-1]]
    return out
