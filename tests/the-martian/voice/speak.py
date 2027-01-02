# Turns on-screen text into words a speech model reads reliably.
import re
from num2words import num2words

def num(s):
    s = s.replace(',', '')
    if '.' in s:
        a, b = s.split('.')
        return num(a) + ' point ' + ' '.join(num2words(int(d)) for d in b)
    n = int(s)
    # people say "fifteen hundred" and "fourteen twenty-five" more often than "one thousand ..."
    if 1100 <= n < 2000:
        hi, lo = divmod(n, 100)
        return num2words(hi) + (' hundred' if lo == 0 else ' oh ' + num2words(lo) if lo < 10 else ' ' + num2words(lo))
    return num2words(n).replace(' and ', ' ').replace(',', '')

UNITS = {'km/h': ('kilometer per hour', 'kilometers per hour'), 'km/s': ('kilometer per second', 'kilometers per second'),
         'm/s': ('meter per second', 'meters per second'), 'W/m²': ('watt per square meter', 'watts per square meter'),
         'm²': ('square meter', 'square meters'), 'm³': ('cubic meter', 'cubic meters'), 'km': ('kilometer', 'kilometers'),
         'kg': ('kilogram', 'kilograms'), 'kcal': ('calorie', 'calories'), 'kWh': ('kilowatt hour', 'kilowatt hours'),
         'Wh': ('watt hour', 'watt hours'), 'W': ('watt', 'watts'), 'L': ('liter', 'liters'), 'ml': ('milliliter', 'milliliters'),
         'cm': ('centimeter', 'centimeters'), 'm': ('meter', 'meters'), 'atm': ('atmosphere', 'atmospheres'), 'K': ('kelvin', 'kelvin'),
         's': ('second', 'seconds'), 'V': ('volt', 'volts'), 'A': ('amp', 'amps'), 'MB': ('megabyte', 'megabytes'),
         'Pa': ('pascal', 'pascals'), 'g': ('gee', 'gee')}
WORDS = {
    'CO2': 'carbon dioxide', 'O2': 'oxygen', 'MAV': 'Mav', 'EVAs': 'E-V-As', 'AL102': 'A L one oh two', 'CAPCOM': 'Capcom',
    'SatCon': 'Sat Con', 'OK': 'okay', 'EagleEye': 'Eagle Eye', "ABBA's": "Abba's", 'AREC': 'A-rec', 'VAL': 'Val',
    'Schiaparelli': 'Skaparelli', 'Mawrth': 'Mourth', 'Jiuquan': 'Joe-chwan', 'Taiyang': 'Tie-yahng',
    'Zhu': 'Joo', 'Tao': 'Tau', 'Ng': 'Eng', 'Poirot': 'Pwah-roh', 'Trouvelot': 'Troov-lo', 'Becquerel': 'Beck-rel',
    'Hohmann': 'Hohman', 'Hm': 'Hmm', 'Rec': 'rec', 'depress': 'depressurization', 'Presupply': 'Pre-supply',
    'Under Director': 'Under-Director', 'Deimos': 'Day-moss', 'Deneb': 'Den-eb', 'favourite': 'favorite',
    'kilometres': 'kilometers', 'kilometre': 'kilometer', 'metres': 'meters', 'metre': 'meter', 'centimetres': 'centimeters',
    'centimetre': 'centimeter', 'millimetres': 'millimeters', 'millimetre': 'millimeter', 'litres': 'liters', 'litre': 'liter',
    'tonnes': 'tons', 'labour': 'labor', 'armour': 'armor', 'favour': 'favor', 'centre': 'center', 'ploughed': 'plowed',
    'Practise': 'Practice', 'fibre': 'fiber', 'fibres': 'fibers', 'colourful': 'colorful', 'labelled': 'labeled', 'chiselled': 'chiseled',
    'shovelling': 'shoveling', 'stencilled': 'stenciled', 'neighbourhood': 'neighborhood', 'Rumours': 'Rumors', 'grey': 'gray',
    'cancelled': 'canceled', 'sol': 'Sol', 'sols': 'Sols', '45-sol': 'forty-five Sol', 'zero-g': 'zero gee',
    'Deyo': 'Dayo',
}
WORD_RE = re.compile(r"(?<![\w-])(" + '|'.join(re.escape(k) for k in sorted(WORDS, key=len, reverse=True)) + r")(?![\w])")
N = r'(\d[\d,]*(?:\.\d+)?)'

def clock(m):
    h, mi = int(m[1]), int(m[2])
    return num(str(h)) + (' hundred' if mi == 0 else ' oh ' + num(str(mi)) if mi < 10 else ' ' + num(str(mi)))

def speak(t):
    t = t.replace('"', '').replace('“', '').replace('”', '').replace('’', "'")
    t = re.sub(r'\[[\d:]+\]\s*', '', t)
    t = t.replace('Dr. ', 'Doctor ').replace('Mr. ', 'Mister ')
    t = re.sub(r'(\d) a\.m\.(?=\s+[A-Z]|$)', r'\1 ay em.', t); t = re.sub(r'(\d) a\.m\.', r'\1 ay em', t)
    t = t.replace('per km', 'per kilometer').replace('36 V, 10 A', 'thirty-six volt, ten amp').replace('25 L liquid oxygen', 'twenty-five liter liquid oxygen')
    t = t.replace('Rescued on 549', 'Rescued on Sol 549').replace('potatoes to 549', 'potatoes to Sol 549').replace('Presupply 309', 'Presupply three oh nine')
    t = t.replace('A tear under', 'A tare under')
    t = t.replace('I read the logs', 'I red the logs').replace('Read fifty times', 'Red fifty times')
    t = re.sub(r'(\d+):(\d\d)', clock, t)
    t = t.replace('−', 'minus ')
    t = re.sub(r'\b(19\d)0s\b', lambda m: num2words(int(m[1] + '0'), to='year')[:-1] + 'ies', t)
    t = re.sub(r'\b(19[5-9]\d)\b', lambda m: num2words(int(m[1]), to='year'), t)
    t = re.sub(r'\b(Sol|Day) ([1-9])([1-9]\d|0[1-9])\b', lambda m: f"{m[1]} {num(m[2])} {num(m[3]) if m[3][0] != '0' else 'oh ' + num(m[3][1])}", t)
    t = re.sub(r'\b(Sol|Day) (1[1-9])(\d\d)\b', lambda m: f"{m[1]} {num(m[2])} {num(m[3]) if m[3][0] != '0' else ('hundred' if m[3] == '00' else 'oh ' + num(m[3][1]))}", t)
    t = t.replace('plutonium-238', 'plutonium two thirty-eight')
    t = re.sub(N + r'°C(?= (jungle|gas))', lambda m: num(m[1]) + ' degree', t)
    t = re.sub(N + r'°C', lambda m: num(m[1]) + (' degree' if m[1] == '1' else ' degrees') + ' Celsius', t)
    t = re.sub(N + r'°N', lambda m: num(m[1]) + ' degrees north', t); t = re.sub(N + r'°W', lambda m: num(m[1]) + ' degrees west', t)
    t = re.sub(N + r'°', lambda m: num(m[1]) + ' degrees', t)
    t = re.sub(N + r'%', lambda m: num(m[1]) + ' percent', t)
    t = WORD_RE.sub(lambda m: WORDS[m[1]], t)
    units = '|'.join(re.escape(u) for u in sorted(UNITS, key=len, reverse=True))
    def unit(m):
        one, many = UNITS[m[2]]
        attr = re.match(r' (gusts|entry|radius|storm|reserve|suit|broken|patch|blow|impact|drive|outline|opening|drop)\b', m.string[m.end():])
        return num(m[1]) + ' ' + (one if m[1] == '1' or attr else many)
    t = re.sub(r'(?<![\w.])' + N + r' (' + units + r')(?![\w²/])', unit, t)
    t = re.sub(r'(?<![\w])(\d+(?:,\d{3})*(?:\.\d+)?)', lambda m: num(m[1]), t)
    t = re.sub(r'\b(one|full|zero) g\b', r'\1 gee', t); t = re.sub(r'\bTwelve g\b', 'Twelve gees', t)
    t = re.sub(r'\s*—\s*$', '--', t); t = re.sub(r'\s*—\s*', ', ', t)
    t = t.replace('ay em.', 'in the morning.').replace('ay em', 'in the morning')
    t = t.replace('…', '...').replace(';', '.')
    t = re.sub(r'\s+', ' ', t).strip().lstrip('. ')
    t = re.sub(r'(\w)-centimetre', r'\1-centimeter', t); t = re.sub(r'(\w)-metre', r'\1-meter', t)
    t = re.sub(r'[,:]$', '.', t)
    if t and t[-1] not in '.!?' and not t.endswith('--'): t += '.'
    t = re.sub(r'(?<=[a-z][.!?] )([a-z])', lambda m: m[1].upper(), t)
    return t[:1].upper() + t[1:]
