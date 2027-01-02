"""Turns written lines into text the voice model reads well."""
import re
from num2words import num2words

# Respellings for names and foreign words the English model stumbles on.
SAY = {
    'Gingy': 'Jinjee', 'Farquaad': 'Farkwad', 'Duloc': 'Doo-lock', 'dronkey': 'dronky', 'dronkeys': 'dronkies', 'Dronkey': 'Dronky', 'Dronkeys': 'Dronkies',
    'señor': 'senyor', 'Señor': 'Senyor', 'senor': 'senyor', 'Senor': 'Senyor', 'señorita': 'senyorita', 'Señorita': 'Senyorita', 'senorita': 'senyorita',
    'señora': 'senyora', 'Señora': 'Senyora', 'señores': 'senyores', 'adiós': 'ah-dee-ose', 'Adiós': 'Ah-dee-ose', 'adios': 'ah-dee-ose', 'Adios': 'Ah-dee-ose',
    'olé': 'oh-lay', 'Olé': 'Oh-lay', 'sí': 'see', 'Sí': 'See', 'gracias': 'grah-see-us', 'Gracias': 'Grah-see-us',
    'amigo': 'ah-meego', 'Amigo': 'Ah-meego', 'amigos': 'ah-meegos', 'mi amigo': 'mee ah-meego', 'Mi amigo': 'Mee ah-meego', 'por favor': 'por fah-vor', 'Por favor': 'Por fah-vor',
    'madre mía': 'mah-dray meeya', 'Madre mía': 'Mah-dray meeya', 'Dios mío': 'Dee-ose meeyo', 'ay caramba': 'eye caramba', 'Ay caramba': 'Eye caramba',
    'hola': 'oh-la', 'Hola': 'Oh-la', 'vámonos': 'vah-moh-nos', 'Vámonos': 'Vah-moh-nos', 'vamonos': 'vah-moh-nos', 'Vamonos': 'Vah-moh-nos',
    'qué': 'kay', 'Qué': 'Kay', 'muy bien': 'mwee bee-en', 'Muy bien': 'Mwee bee-en', 'buenas noches': 'bway-nas no-chess', 'Buenas noches': 'Bway-nas no-chess',
    'buenos días': 'bway-nos dee-us', 'Buenos días': 'Bway-nos dee-us', 'mi amor': 'mee ah-more', 'Mi amor': 'Mee ah-more', 'gato': 'gah-toe', 'El Gato': 'El Gah-toe',
    'Magnifico': 'Mahn-yee-fee-co', 'Magnífico': 'Mahn-yee-fee-co', 'magnifico': 'mahn-yee-fee-co', 'En garde': 'On guard', 'en garde': 'on guard',
    'Ja': 'Yah', 'ja': 'yah', 'Jawohl': 'Yah-vole', 'jawohl': 'yah-vole', 'und': 'oont', 'Nein': 'Nine', 'nein': 'nine', 'Danke': 'Dahn-kuh', 'danke': 'dahn-kuh',
    'Wunderbar': 'Voonder-bar', 'wunderbar': 'voonder-bar', 'Achtung': 'Ahk-toong', 'Schnell': 'Shnell', 'schnell': 'shnell', 'meine': 'mine-uh', 'Meine': 'Mine-uh',
    'Horst': 'Horst', 'Dieter': 'Deeter', 'Heim': 'Hime', 'Ach': 'Ahk', 'ach': 'ahk',
    'Bon appétit': 'Bon appa-tee', 'Bon appetit': 'Bon appa-tee', 'bon appétit': 'bon appa-tee', 'bon appetit': 'bon appa-tee', 'Voilà': 'Vwah-lah', 'voilà': 'vwah-lah',
    'Voila': 'Vwah-lah', 'voila': 'vwah-lah', 'Monsieur': 'Muh-syur', 'monsieur': 'muh-syur', 'Oui': 'Wee', 'oui': 'wee',
    'K.N.I.G.H.T.S.': 'Knights.', 'K.N.I.G.H.T.S': 'Knights', 'A.K.A.': 'A K A', 'a.k.a.': 'A K A', 'aka': 'A K A', 'TV': 'T V', 'OK': 'okay', 'VIP': 'V I P', 'VIPs': 'V I Ps',
    'Mr.': 'Mister', 'Mr': 'Mister', 'Mrs.': 'Missus', 'Mrs': 'Missus', 'Dr.': 'Doctor', 'St.': 'Saint', '&': 'and',
    'Shh': 'Shush', 'shh': 'shush', 'Shhh': 'Shush', 'shhh': 'shush', 'Shhhh': 'Shush', 'Psst': 'Pssst', 'psst': 'pssst',
    'Hiii-yah': 'Heee-yah', 'Hai-yah': 'Hee-yah', 'C minor': 'See minor', 'What\'ve': 'What have', 'Hii-yah': 'Hee-yah', 'Hiyah': 'Hee-yah', 'Hi-yah': 'Hee-yah', 'Hmph': 'Hmph', 'Mmph': 'Mmph',
    'Rumpelstiltskin': 'Rumple-stilt-skin', 'croquet': 'crow-kay', 'Piñata': 'Pin-yata', 'piñata': 'pin-yata', 'hrk': 'hurk', 'Hrk': 'Hurk', 'hrrk': 'hurrk', 'Hrrk': 'Hurrk',
}
SAY = {k: v for k, v in SAY.items() if k != v}
SAYRE = re.compile(r'(?<![\w-])(' + '|'.join(re.escape(k) for k in sorted(SAY, key=len, reverse=True)) + r')(?![\w])')
KEEP_CAPS = {'I', 'A', 'TV', 'OK', 'VIP', 'DJ', 'FBI', 'USA', 'UK', 'II', 'III', 'IV'}


def num(m):
    s = m.group(0).replace(',', '')
    o = re.fullmatch(r'(\d+)(st|nd|rd|th)', s)
    if o: return num2words(int(o.group(1)), to='ordinal')
    if '.' in s: return num2words(float(s))
    n = int(s)
    return num2words(n, to='year') if 1100 <= n <= 2099 and ',' not in m.group(0) else num2words(n)


def tidy(t):
    """Plain written form: straight quotes, no markup."""
    t = t.replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"').replace('…', '...').replace('–', '—').replace('--', '—')
    t = re.sub(r'[*_~♪♫#<>{}\[\]]', ' ', t)
    t = re.sub(r'\(([^)]*)\)', r', \1, ', t)  # round brackets would be read as an aside at best
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'^,\s*', '', t); t = re.sub(r',\s*([.!?,])', r'\1', t); t = re.sub(r',$', '.', t)
    return t


def speak(t):
    t = tidy(t).replace('¡', '').replace('¿', '')
    t = SAYRE.sub(lambda m: SAY[m.group(1)], t)
    t = t.replace('"', '')
    t = re.sub(r"(?<!\w)'([^']{2,}?)'(?!\w)", r'\1', t)
    t = re.sub(r'(\d+):(\d\d)', lambda m: num2words(int(m.group(1))) + (' o\'clock' if m.group(2) == '00' else ' ' + num2words(int(m.group(2)))), t)
    t = re.sub(r'(\d+)%', r'\1 percent', t)
    t = re.sub(r'\d+(?:,\d{3})*(?:\.\d+)?(?:st|nd|rd|th)?', num, t)
    # shouted capitals are read letter by letter otherwise
    t = re.sub(r"\b[A-Z][A-Z']+\b", lambda m: m.group(0) if m.group(0) in KEEP_CAPS else "I" + m.group(0)[1:].lower() if m.group(0).startswith("I'") else
               m.group(0).capitalize() if re.search(r'(^|[.!?]\s+|\.\.\.\s*)$', m.string[:m.start()]) else m.group(0).lower(), t)
    t = re.sub(r'\b((?:[A-Z]\.){2,})', lambda m: ' '.join(m.group(1).replace('.', '')), t)
    t = re.sub(r'\s*/\s*', ', ', t)
    t = re.sub(r'\s*—\s*$', '—', t)
    t = re.sub(r'\s*—\s*', ' — ', t)
    t = re.sub(r'\s*—$', '—', t)
    t = re.sub(r'([.!?])\s*\.\.\.\s*', r'\1 ', t)
    t = re.sub(r'^[\s.,—-]+', '', t)
    t = re.sub(r'([!?])\1+', r'\1', t)
    t = re.sub(r'\.{4,}', '...', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[0].islower(): t = t[0].upper() + t[1:]
    if t and t[-1] not in '.!?—': t = t.rstrip(',;: ') + '.'
    return t


STUTTER = re.compile(r"\b((?:[A-Za-z]{1,2}-)+)([A-Za-z']+)")


def stutters(t): return any(m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) for m in STUTTER.finditer(t))


def unstutter(t): return STUTTER.sub(lambda m: (m.group(2)[0].upper() + m.group(2)[1:] if m.group(1)[0].isupper() else m.group(2)) if m.group(2).lower().startswith(m.group(1).split('-')[0].lower()) else m.group(0), t)


def calm(t):
    """The same words without exclamation marks, which push the model up an octave."""
    return re.sub(r'\?+|!', lambda m: '?' if '?' in m.group(0) else '.', t.replace('?!', '?').replace('!?', '?'))
