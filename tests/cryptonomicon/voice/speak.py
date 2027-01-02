# Turns written game text into the words the voice model should say.
import re
from num2words import num2words

def num(n): return num2words(int(n)).replace('-', ' ').replace(',', '')
def ordn(n): return num2words(int(n), to='ordinal').replace('-', ' ')
def year(n): return num2words(int(n), to='year').replace('-', ' ')
def pairs(s):
    s = str(s)
    if len(s) == 4: return year(s)
    if len(s) == 3: return num(s[0]) + ' ' + (('oh ' + num(s[2])) if s[1] == '0' else num(s[1:]))
    return num(s)
def spell(s): return ' '.join(c if c.isalpha() else ('oh' if c == '0' else num(c)) for c in s.upper() if c.isalnum())

FIXED = [
    ("15°17'41.32\" N, 121°57'0.55\" E", 'Fifteen degrees, seventeen minutes north. One hundred twenty one degrees, fifty seven minutes east'),
    ('2.31 x 10^71', 'two point three one times ten to the seventy first'),
    ('AF 10 06 E9', 'A F, one oh, oh six, E nine'), ('67 81 A4 AE', 'six seven, eight one, A four, A E'),
    ('RIST 11A4', 'Rist one one A four'), ('RIST 9E03', 'Rist nine E oh three'),
    ('0000 or 0001', 'zero zero zero zero or zero zero zero one'), ('0577', 'oh five seven seven'),
    ('$120 million', 'a hundred and twenty million dollars'), ('$1000', 'a thousand dollars'), ('$100,000', 'hundred thousand dollar'),
    ('old .45', 'old forty five'), ('It is 1645', 'It is sixteen forty five'), ('9:35', 'nine thirty five'),
    ('2 a.m.,', 'two A M,'), ('2 a.m.', 'two A M'), ('C++', 'C plus plus'), ('TCP/IP', 'T C P I P'), ('Ultra/Magic', 'Ultra Magic'),
    ('C-O-M-S-T-O-C-K', 'C, O, M, S, T, O, C, K'), ('C38m', 'C thirty eight M'), ('RC4', 'R C four'), ('T1 line', 'T one line'),
    ('Code 3A', 'Code three A'), ('3D', 'three D'), ('747', 'seven forty seven'), ('4096-bit', 'four thousand ninety six bit'),
    ('3823', 'three thousand eight hundred twenty three'), ('553 is 7 times 79', 'five fifty three is seven times seventy nine'),
    ('I.N.R.I.', 'I N R I.'), ('R.I.P.', 'R I P.'), ('U.S.', 'U S'), ('G.I.', 'G I'), ('G. E. B.', 'G E B'),
    ('calls me M.A.', 'calls me M A.'), ('M.A.', 'M A'), ('World War II', 'World War Two'), ('Waterhouse IV', 'Waterhouse the Fourth'),
    ('Glory IV', 'Glory Four'), ('Epiphyte(1)', 'Epiphyte One'), ('Epiphyte(2)', 'Epiphyte Two'),
    ('root@pallas.eruditorum.org', 'root at pallas dot eruditorum dot org'), ('root@eruditorum.org', 'root at eruditorum dot org'),
    ('dwarf@siblings.net', 'dwarf at siblings dot net'), ('laundry.org', 'laundry dot org'),
    ('DONOT USEPC plus KDWUP ONOWT gives OSKJJ JGTMW', 'The message, do not use P C, plus the keystream, gives scrambled letters'),
    ('OSKJJ JGTMW', 'O S K J J, J G T M W'), ('KIRAK SFJAN', 'K I R A K, S F J A N'), ('TWOBY into UQWQO', 'T W O B Y into U Q W Q O'),
    ('YUH and ABG', 'Y U H and A B G'), ('NIZ-ARCH', 'Niz Ark'), ('WAAFs', 'Waffs'), ('LACs', 'L A Cs'), ('NDAs', 'N D As'), ('Mr. G. Bishop', 'Mister G Bishop'), ('CDs', 'CDs'),
    ('V-J Day', 'V J Day'), ('V-Million', 'V Million'), ("Cap'n", 'Captain'), ('BeOS', 'Be O S'), ('FiliTel', 'Fili Tel'),
    ('by n links, modulo its length l.', 'by N links, modulo its length L.'), ('along x ', 'along X '), ('along y.', 'along Y.'), ('up y.', 'up Y.'),
    (' / ', ', '), (' – ', ', '), ('cCmndhd', 'Kuhmindid'), ('Windows 95', 'Windows ninety five'),
]
SAY = {  # respellings
    'Qwghlmiana': 'Tagumiana', 'Qwghlm': 'Tagum', 'Qwghlmian': 'Tagumian', 'Qwghlmians': 'Tagumians', 'skrrgh': 'skerg', 'Skrrghs': 'Skergs', 'Skrrgh': 'Skerg', 'skrrghs': 'skergs', 'Sghrs': 'skers', 'sghr': 'sker', 'Ghnxh': 'Ganakh', 'Qrtt': 'Kritt',
    'Dürers': 'Durers', 'ASCII': 'Askey', 'Göta': 'Yerta',
    'Malacañang': 'Malakanyang', 'attaché': 'attashay', 'porte-cochère': 'port coshair',
    'Entscheidungsproblem': 'Entshydoongs problem', 'van Eck': 'van Eck', 'Van Eck': 'Van Eck', 
    'Funkspiel': 'Foonk shpeel', 'Huk': 'Hook', 'Huks': 'Hooks', 'Kiukiang': 'Kyookyang',
    'NAIA': 'Naya', 'ANZAC': 'Anzac', 'AVCLA': 'Avcla', 'IDTRO': 'Idtro', 'NOHGI': 'Nogi', 
    'RIST': 'Rist', 'ROTC': 'Rotsee', 'Finux': 'Fynux', 
    'AADAA': 'A A D A A', 'abaci': 'abbasigh', 'Abaci': 'Abbasigh',
    'Nguyen': 'Win', 'Jose': 'Hosay', 'Geb': 'Jeb', 'Societas': 'Sochietas', 'Seclorum': 'Seclorum', 'Baudot': 'Bodo', 
    'Cantor': 'Cantor', 'Wilhelmshaven': 'Vilhelmshaven',
    'Hacklheber': 'Hackle hayber', 'Oberleutnant': 'Ober loytnant', 'Norrsbruck': 'Norsbrook', 'Quiapo': 'Keeapo', 'Leyte': 'Laytee',
    'Antaeus': 'Anteeus', 'Metis': 'Meetis', 'metis': 'meetis', 
    'Erichthonius': 'Erick thonius', 'Octomelis': 'Octomelis', 'Ulab': 'Oolab', 'patah': 'patah', 'bayast': 'bayast', 'antesala': 'antesala',
    'Rui Faleiro': 'Rooey Falayro', 'Faleiro': 'Falayro', 'schnorkel': 'snorkel', 'Holz': 'Holts', 'Kesselring': 'Kesselring',
    'Novopaschenny': 'Novopashenny', 'Shekondar': 'Shekondar', 'Arethusa': 'Arethusa', 
    'sampaguita': 'sampageeta', 'lechon': 'lechon', 'lahar': 'lahar', 'Lahars': 'Lahars',
    'Branph': 'Branf', 'Kuehl': 'Keel', 'Gowicki': 'Gowitsky', 'Asdic': 'Azdic', 'lucipher': 'lucifer', 
    'Eutropian': 'Yootropian', 'Eutropians': 'Yootropians', 'memome': 'meemome', 'swidden': 'swidden', 
    'pamboat': 'pam boat', 'banca': 'banka', 'Yasukuni': 'Yasukuni',
    'St.': 'Saint', 'Dr.': 'Doctor', 'Mr.': 'Mister', 'Mrs.': 'Missus', 'Lt.': 'Lieutenant', 'Rev.': 'Reverend',
    'km': 'kilometers', 'kg': 'kilograms', 'mph': 'miles per hour', 
}
SAY = {k: v for k, v in SAY.items() if k != v}
SPELL = {'BBC', 'CFO', 'CNN', 'ETC', 'GPS', 'GSM', 'LED', 'NPA', 'NRE', 'NSA', 'NT', 'PC', 'RCA', 'RDAE', 'ROV', 'SAS', 'SOS', 'VCR', 'VP'}
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'

def speak(t):
    for a, b in FIXED: t = t.replace(a, b)
    t = re.sub(r'\b(St|Dr|Mr|Mrs|Lt|Rev)\.', lambda m: SAY[m.group(0)], t)
    t = re.sub(r'[^\W\d_]+(?:-[^\W\d_]+)?', lambda m: SAY.get(m.group(0)) or '-'.join(SAY.get(w, w) for w in m.group(0).split('-')), t)
    t = re.sub(r'\b([UPB])-(\d+)(s?)\b', lambda m: f"{m.group(1)} {pairs(m.group(2))}{'s' if m.group(3) else ''}".replace('ys', 'ies'), t)
    t = re.sub(r'\b(27\d\d)\b', lambda m: pairs(m.group(1)), t)
    t = re.sub(r'\b(the )?(\d{1,2}) (' + MONTHS + r')\b', lambda m: f'the {ordn(m.group(2))} of {m.group(3)}', t)
    t = re.sub(r'\b(\d+)-(\d+)\b', lambda m: f'{num(m.group(1))} to {num(m.group(2))}', t)
    t = re.sub(r'\b(1\d{3})s\b', lambda m: re.sub(r'y$', 'ie', year(m.group(1))) + 's', t)
    t = re.sub(r'\b(\d+)(st|nd|rd|th)\b', lambda m: ordn(m.group(1)), t)
    t = re.sub(r'\b(1[1-9]\d\d)\b', lambda m: year(m.group(1)), t)
    t = re.sub(r'\d[\d,]*(?<=\d)|\d', lambda m: num(m.group(0).replace(',', '')), t)
    t = re.sub(r'\b[A-Z]{2,}\b', lambda m: spell(m.group(0)) if m.group(0) in SPELL else m.group(0).capitalize(), t)
    t = t.replace('"', '').replace('“', '').replace('”', '').replace('…', '...')
    t = re.sub(r'\s+', ' ', t).strip()
    if t and t[-1] not in '.!?': t += '.'
    return t[0].upper() + t[1:]
