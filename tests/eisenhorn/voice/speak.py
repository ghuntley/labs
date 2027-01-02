"""Turns written story text into something a speech model reads well."""
import re

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()


def num(n):
    n = int(n)
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('-' + ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + ' hundred' + (' and ' + num(n % 100) if n % 100 else '')
    return num(n // 1000) + ' thousand' + ((' and ' if n % 1000 < 100 else ' ') + num(n % 1000) if n % 1000 else '')


def digits(s): return ' '.join(ONES[int(c)] for c in s)


def code(s):
    return ', '.join(' '.join(ONES[int(c)] if c.isdigit() else c.upper() for c in part) for part in s.split(':'))


def year(m):
    y = m.group(1)
    return (digits(y) if y[0] == '0' else num(y)) + ', M forty-one'


# Respelling of invented names, so every take says them the same way.
SAY = {
    'Fischig': 'Fishig', 'Bequin': 'Bekwin', 'Aemos': 'Aymos', 'Eyclone': 'Eyeclone', 'Quixos': 'Kwiksos',
    'Cherubael': 'Cherubale', 'Bael': 'Bale', 'Aegis': 'Eejis', 'aegis': 'eejis', 'Nayl': 'Nail', 'Thracian': 'Thrayshan',
    'Gudrun': 'Goodrun', 'Gudrunite': 'Goodrunite', 'Gudrunites': 'Goodrunites', 'Lyko': 'Lyeko', 'Alizebeth': 'Alizabeth',
    'Codicium': 'Codissium', 'Necroteuch': 'Necrotewk', 'Esarhaddon': 'Essarhaddon', 'Ghul': 'Gool', 'Guilar': 'Gilar',
    'Verveuk': 'Vervook', 'Essene': 'Esseen', 'Kasrkin': 'Kazrkin', 'Kasr': 'Kazr', 'Lugenbrau': 'Loogenbrow',
    'Schongard': 'Shongard', 'Rhizor': 'Ryzor', 'Cynewolf': 'Kinwolf', 'Brytnoth': 'Britnoth', 'Arianrhod': 'Areeanrod',
    'Cinchare': 'Sinchair', 'Kaleil': 'Kalale', 'Froigre': 'Froyger', 'Haar': 'Har', 'Cruor': 'Croo-or', 'Uclid': 'Euclid',
    'Arbites': 'Arbiteez', 'arbites': 'arbiteez', 'Saemon': 'Saymon', 'Macheles': 'Makellis', 'Scythus': 'Sithus',
    'Esw': 'Essoo', 'Sweydyr': 'Swaydeer', 'Husmaan': 'Husman', 'Spaeton': 'Spayton', 'Gevae': 'Jevay', 'Aaa': 'Ahh',
    'Aen': 'Ayn', 'Albaara': 'Albara', "T'harth": 'Tarth', 'Astartes': 'Astartees', 'Carthae': 'Carthay',
    'Carthaens': 'Carthayans', 'Carthean': 'Carthayan', 'Dahault': 'Daholt', 'DeKere': 'Dekeer', 'Echbar': 'Ekbar',
    'Eemanda': 'Emanda', 'Fayde': 'Fade', 'Fybes': 'Fibes', 'Gaethon': 'Gaython', 'Gaude': 'Gowday', 'Ghan': 'Gan',
    'Goddes': 'Gods', 'Gorgone': 'Gorgon', 'Gruj': 'Grooj', 'Gyves': 'Jives', 'joiliq': 'joylick', 'Jokaero': 'Jokairo',
    'Kuuma': 'Kooma', 'Lamsarrote': 'Lamsarot', 'Lethe': 'Leethee', 'Macharius': 'Makarius', 'Madorthene': 'Madortheen',
    'Medicae': 'Medicky', 'Miquol': 'Meekol', 'Mirepoix': 'Meerpwah', 'Phlebas': 'Fleebas', 'Primaeval': 'Primeval',
    'Psullus': 'Sullus', 'Pye': 'Pie', 'Qus': 'Koos', 'Quater': 'Kwater', 'Ricci': 'Reechee', 'Slaanesh': 'Slanesh',
    'Szober': 'Zober', 'Thysser': 'Tisser', 'Uhlren': 'Oolren', 'Uwe': 'Ooway', 'uwe': 'ooway', 'uin': 'win', 'tahn': 'tan',
    'wyla': 'wila', 'bei': 'bay', 'ewl': 'yool', 'caer': 'kire', 'Wylk': 'Wilk', 'Yssarile': 'Issareel', 'Ymshalus': 'Imshalus',
    'daemon': 'demon', 'daemons': 'demons', 'Daemon': 'Demon', 'Daemons': 'Demons', 'daemonhost': 'demon host',
    'daemonhosts': 'demon hosts', 'daemonsword': 'demon sword', 'psyker': 'siker', 'psykers': 'sikers', 'Psyker': 'Siker',
    'haemonculus': 'hemonculus', 'daesumnor': 'daysumnor', 'foetid': 'fetid', 'aeons': 'eons', 'séance': 'sayance',
    'sautéed': 'sotayed', 'communiqués': 'communickays', 'Fete': 'Fate', 'fete': 'fate', 'Mr': 'Mister', 'U': 'you',
    'wyrd': 'weird', 'las': 'laz', 'lasgun': 'lazgun', 'lasrifle': 'lazrifle', 'Psi': 'Sigh', 'psi': 'sigh', 'Psy': 'Sigh',
    'Whoooo': 'Ooh', 'Whoo': 'Woohoo', 'Yessss': 'Yesss', 'Uber': 'Oober', 'Gej': 'Gedge', 'abduco': 'abdooko', 'Vade': 'Vahday', 'esm': 'essm', 'elquum': 'elkwum',
    'esoque': 'essokway', 'tasabae': 'tasabay', 'Nunc': 'Noonk', 'Please-by-the-Golden-Throne-no': 'Please by the Golden Throne, no',
    'Schism': 'Sizm', 'Scholam': 'Skolam', 'Beati': 'Bayati', 'Buboe': 'Boobo', 'Chaotica': 'Kayotica', 'Eino': 'Ayno',
    'Eising': 'Izing', 'Joam': 'Jome', 'Joakells': 'Jokells', 'Blaek': 'Blake', 'Poul': 'Pool', 'Anemae': 'Anemay',
    'Mensurae': 'Mensuray', 'Fulvatorae': 'Fulvatoray', 'Vensii': 'Vensee', 'Phaenomena': 'Phenomena',
    'Archprieste': 'Archpriest', 'Scaveleur': 'Scavalur', 'Leoncour': 'Leoncoor', 'Locastre': 'Locaster',
    'Sathascine': 'Sathasseen', 'Solveig': 'Solvay', 'Orchese': 'Orkayzay', 'Giova': 'Jova', 'Girolamo': 'Jirolamo',
    'Frovys': 'Frovis', 'Eirswald': 'Airswald', 'Actte': 'Act', 'Witte': 'Wit', 'Pridde': 'Prid', 'Praxitelles': 'Praxitelleez',
    'Palastemes': 'Palastemeez', 'Admylladox': 'Admilladox', 'phorydnum': 'foridnum', 'strousine': 'stroozeen',
    'sulleq': 'sullek', 'badgene': 'badjeen', 'Crotes': 'Croats', 'Neve': 'Neev', 'Bure': 'Byoor', 'Crezia': 'Cretsia',
    'Berschilde': 'Bershild', 'Samargue': 'Samarg', 'Arnaut': 'Arno', 'Lange': 'Lang', 'athame': 'athamay', 'Chrism': 'Krism',
    'Phabes': 'Faybes', 'asf': 'asif', 'snow-trak': 'snow track', 'Khanjar': 'Kanjar', 'khanjar': 'Kanjar', 'Kharnagar': 'Karnagar',
    'Laoacus': 'Layoakus', 'Akwitane': 'Akwitain', 'cygnids': 'signids', 'phi': 'fie', 'cycads': 'syecads', 'aquila': 'ackwila',
    'Avignor': 'Avinyor', 'torc': 'tork', 'Raum': 'Rowm', 'Krauss': 'Krowse', 'oubliette': 'oobleeyet', 'grimoire': 'grimwar',
    'ecclesiarch': 'ekleeziark', 'augmetic': 'awgmetic', 'runestaff': 'rune staff', 'Inx': 'Inks', 'Kobalt': 'Cobalt',
}
WORD = re.compile(r"[A-Za-zé][A-Za-zé'\-]*[A-Za-zé]|[A-Za-z]")
ROMAN = {'II': 'Two', 'IV': 'Four', 'VII': 'Seven', 'IX': 'Nine'}


def word(m):
    w = m.group(0)
    if w in SAY: return SAY[w]
    if w in ROMAN: return ROMAN[w]
    if w.endswith("'s") and w[:-2] in SAY: return SAY[w[:-2]] + "'s"
    if '-' in w: return ' '.join(SAY.get(p, p) for p in w.split('-'))
    return w


def speak(t):
    t = t.replace('"', '').replace('’', "'")
    t = re.sub(r'\b(\d+:\w+:\w+:\w+)', lambda m: code(m.group(1)), t)
    t = re.sub(r'\b(\d{3})\.M41', year, t)
    t = t.replace('KCX-1288', 'K C X, twelve eighty-eight').replace('56-Izar', 'fifty-six Izar').replace('12011', 'twelve oh eleven')
    t = t.replace('5213X', 'five two one three X').replace('50th', 'Fiftieth').replace('S.I. IX', 'S I Nine').replace('G. E.', 'G E.')
    t = t.replace('Window 146', 'Window one four six').replace('Vital 235', 'Vital two thirty-five').replace('of 240', 'of two forty')
    t = re.sub(r'\d[\d,]*\d|\d', lambda m: num(m.group(0).replace(',', '')), t)
    t = re.sub(r"\b[Ss]'(?=[a-z])", 'suh ', t)
    t = t.replace("'perials", 'perials').replace("'em", 'em')
    t = re.sub(r"(^|\s)'([^']+)'", r'\1\2', t)
    t = re.sub(r'\b(Y-)+Y', 'Ih, Y', t)
    t = re.sub(r"\b[A-Z][A-Z']{2,}\b(?:[ ,]+[A-Z][A-Z']*\b)*", lambda m: m.group(0).capitalize(), t)
    t = re.sub(r'\b(F|M)-(?=[a-z])', lambda m: {'F': 'Fuh, ', 'M': 'Muh, '}[m.group(1)], t)
    t = WORD.sub(word, t)
    t = re.sub(r"(\w)s'(?=\s)", r'\1s', t)
    t = re.sub(r'^\.\.\.\s*', '', t)
    t = re.sub(r'\s*\.\.\.\s*(?=\w)', '... ', t)
    t = re.sub(r'—\s*$', '...', t).replace('—', ', ')
    t = t.replace(';', '.').replace(':', ',')
    t = re.sub(r',\s*$', '...', t.strip())
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[-1] not in '.!?': t += '.'
    return t[0].upper() + t[1:] if t else t
