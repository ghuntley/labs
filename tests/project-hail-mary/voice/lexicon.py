"""Spoken forms for invented names, abbreviations and numbers, so every actor says a name the same way."""

import re

NAMES = {
    'Astrophage': 'Astrophage',
    'Taumoeba': 'Taumeeba', 'taumoeba': 'taumeeba',
    'xenonite': 'zennonite', 'Xenonite': 'Zennonite',
    'Erid': 'Errid', 'Eridian': 'Eridian', 'Eridians': 'Eridians', 'Eridani': 'Eridani',
    'Ceti': 'Setty', 'Tau': 'Tau',
    'Yáo': 'Yow', 'Yao': 'Yow', 'Li-Jie': 'Lee-Jay',
    'Ilyukhina': 'Ilyookina', 'Olesya': 'Olessia',
    'DuBois': 'Duboyce',
    'Leclerc': 'Leclair', 'François': 'Frahnswah',
    'Lokken': 'Loken', 'Lamai': 'Lamai',
    'Petrovascope': 'Petrova scope', 'Petrova': 'Petrova',
    'Baikonur': 'Baikonur',
    'Stratt': 'Strat',
    'Komorov': 'Komarov',
    'Gough': 'Goff',
    'Cáceres': 'Casseress',
    'Meknikov': 'Meknikoff',
    'Amaterasu': 'Amaterasu',
    'Pulkovo': 'Pulkovo',
    'Gansu': 'Gansoo',
    'Srisuk': 'Sreesook',
    'Voigt': 'Foikt',
    'Xi': 'Shee',
    'meburger': 'mee-burger', 'meburgers': 'mee-burgers',
    'Taulight': 'Tau light',
    'AstroTorch': 'Astro torch',
    'NannyBot': 'Nanny Bot',
    'ArcLight': 'Arc Light',
    'Blip-A': 'Blip A',
    'Threeworld': 'Three World',
    'blackpanel': 'black panel', 'blackpanels': 'black panels', 'Blackpanel': 'Black panel',
    'thrum': 'thrum',
    'Dr': 'Doctor', 'Mr': 'Mister', 'Ms': 'Miz',
    'EVA': 'E V A', 'EVAs': 'E V As',
    'IR': 'I R', 'IV': 'I V', 'SUV': 'S U V', 'DNA': 'D N A', 'FBI': 'F B I', 'UN': 'U N', 'USB': 'U S B', 'TV': 'T V',
    'PhD': 'P H D', 'PhDs': 'P H Ds',
    'JPL': 'J P L', 'ESA': 'E S A', 'JAXA': 'Jacksa', 'CERN': 'Sern',
    
    'CO2': 'C O two', 'N2': 'N two',
    'Zylon': 'Zye-lon',
    'Orlan': 'Orlan',
    'Ryland': 'Ryland',
    'Mitochondria': 'Mitochondria',
}

FIXED = [
    ('Taumoeba-82.5', 'Taumeeba eighty-two point five'), ('Taumoeba-80', 'Taumeeba eighty'), ('Taumoeba-35', 'Taumeeba thirty-five'),
    ('Taumoeba-06', 'Taumeeba oh six'), ('Taumoeba-86', 'Taumeeba eighty-six'), ('Taumoeba-52', 'Taumeeba fifty-two'),
    ('40 Eridani', 'forty Eridani'), ('Tau Ceti e', 'Tau Setty ee'),
    ('96.415', 'ninety-six point four one five'), ('25.984', 'twenty-five point nine eight four'),
    ('4.26', 'four point two six'), ('18.31', 'eighteen point three one'),
    ('0.92c', 'point nine two C'), ('0.93c', 'point nine three C'),
    ('A+', 'A plus'), ('3D', 'three D'), ('e to the two i pi', 'E to the two eye pie'),
]
_rx = re.compile(r"(?<![\w-])(" + '|'.join(sorted(map(re.escape, NAMES), key=len, reverse=True)) + r")(?![\w])")


def clean(text):
    t = text.strip()
    if t.startswith('(') and t.endswith(')'): t = t[1:-1]
    return t


def _num(m):
    from num2words import num2words
    s = m.group(0).replace(',', '')
    if '.' in s:
        a, b = s.split('.')
        return num2words(int(a)) + ' point ' + ' '.join(num2words(int(c)) for c in b)
    n = int(s)
    return num2words(n)


def spoken(text):
    t = clean(text)
    for a, b in FIXED: t = t.replace(a, b)
    t = re.sub(r'(?<=[a-z] )g\b|(?<=One )g\b', 'gee', t)
    t = _rx.sub(lambda m: NAMES[m.group(1)], t)
    t = re.sub(r'(\d)\s?%', r'\1 percent', t)
    t = re.sub(r'(?<![\w])[-−](\d)', r'minus \1', t)
    t = re.sub(r'(\d),(\d{3})', r'\1\2', t)
    t = re.sub(r'(\d),(\d{3})', r'\1\2', t)
    t = re.sub(r'\d+(\.\d+)?', _num, t)
    t = t.replace('"', '').replace('“', '').replace('”', '').replace('…', '...')
    t = re.sub(r'\s*—\s*$', '--', t)
    t = re.sub(r'\s*—\s*', '-- ', t)
    return re.sub(r'\s+', ' ', t).strip()
