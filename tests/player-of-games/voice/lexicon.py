"""Spoken forms for invented names, abbreviations and numbers, so every actor says a name the same way."""

import re

NAMES = {
    'Gurgeh': 'Gurgay', 'Gurgey': 'Gurgay', 'Gurgee': 'Gurjee', 'Jernau': 'Jerno', 'Jernow': 'Jerno', 'Gernow': 'Gerno',
    'Chamlis': 'Shamliss', 'Mawhrin-Skel': 'Mawrin Skell', 'Flere-Imsaho': 'Flair Imsaho',
    'Chiark': 'Cheeark', 'Chiark-Gevantsa': 'Cheeark Gevantsa', 'Hassease': 'Hasseez',
    'Eä': 'Ayah', 'Eächic': 'Ayahkic', 'Echronedal': 'Ekronedal',
    'Groasnachek': 'Groaznachek', 'Pequil': 'Peckwill', 'Monenine': 'Monnanine',
    'Shohobohaum': 'Shohobohowm', 'Srilist': 'Sreelist',
    'Tounse': 'Toonse', 'Olos': 'Ohloss',
    'Troshae': 'Troshay', 'troshae': 'troshay',
    'Molsce': 'Molsh', 'Urutypaig': 'Oorootipaig',
    'Boruelal': 'Borooelal', 'Ikroh': 'Ickro', 'Shequi': 'Shecky',
    'Shuro': 'Shooro', 'Fors': 'Force',
    'Elrstrid': 'Elstrid', 'Preashipleyl': 'Preeshiplail', 'Bonise': 'Boneese', 'Waverians': 'Wayveerians',
    'Styglian': 'Stijjian', 'Bataos': 'Battaoss',
    'Loash': 'Lowash', 'Armasco-Iap': 'Armasco Eeap', 'Wu-Handrahen': 'Woo Handrahen', 'Xato': 'Zatto', 'Koum': 'Koom',
    'Makil': 'Mackil',
    'Trabiti': 'Trabeety', 'feyl': 'fale', 'tzile': 'tseel',
    'bolls': 'bowls',
    'Mr': 'Mister',
    're-form': 'ree-form', 'protégée': 'protezhay',
}

FIXED = [
    ('(D)ROU', 'D R O U'), ('GSVs', 'G S Vs'), ('GSV', 'G S V'), ('GCU', 'G C U'), ('GOU 50017', 'G O U five zero zero one seven'),
    ('AG ', 'A G '), ('GO HOME ALIEN', 'Go home, alien!'), ('5,523', 'five thousand, five hundred and twenty-three'),
    ('5,522', 'five thousand, five hundred and twenty-two'),
    ('tears through', 'tares through'), ('tears up', 'tares up'), ('"We."', 'We?'),
    ('four-hundred-square-kilometre', 'four hundred square kilometre'),
]
_rx = re.compile(r"(?<![\w-])(" + '|'.join(sorted(map(re.escape, NAMES), key=len, reverse=True)) + r")(?![\w])")


def clean(text):
    t = text.strip()
    if t.startswith('(') and t.endswith(')'): t = t[1:-1]
    return t


def spoken(text):
    t = clean(text)
    for a, b in FIXED: t = t.replace(a, b)
    t = _rx.sub(lambda m: NAMES[m.group(1)], t)
    t = t.replace('"', '').replace('…', '...')
    t = re.sub(r'\s*—\s*$', '--', t)
    t = re.sub(r'\s*—\s*', '-- ', t)
    return re.sub(r'\s+', ' ', t).strip()
