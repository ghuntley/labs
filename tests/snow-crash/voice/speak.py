"""Turns written lines into text the voice model reads correctly."""
import re

NUM = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TEN = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()


def words(n):
    if n < 20: return NUM[n]
    if n < 100: return TEN[n // 10] + ('' if n % 10 == 0 else '-' + NUM[n % 10])
    if n < 1000: return NUM[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' ' + words(n % 100))
    if n < 10 ** 6: return words(n // 1000) + ' thousand' + ('' if n % 1000 == 0 else ' ' + words(n % 1000))
    return words(n // 10 ** 6) + ' million' + ('' if n % 10 ** 6 == 0 else ' ' + words(n % 10 ** 6))


def pair(n):
    """1944 -> nineteen forty-four, 1906 -> nineteen oh six, 1900 -> nineteen hundred."""
    a, b = divmod(n, 100)
    if b == 0: return words(a) + ' hundred'
    return words(a) + ' ' + ('oh ' + NUM[b] if b < 10 else words(b))


digits = lambda s: ' '.join(NUM[int(c)] for c in s)

# Whole phrases first.
PHRASES = [
    ("ROOM 968A, MAIL STOP MS-1569835, BUILDING LA-6, UNITED STATES OF AMERICA.",
     "Room nine sixty-eight A, mail stop M S, one five six nine eight three five, building L.A. six, United States of America."),
    ("1-800-THE COPS", "one eight hundred, The Cops"), ("1-800-HONG KONG", "one eight hundred, Hong Kong"),
    ("1-800-CALL-MOM", "one eight hundred, call mom"), ("1-800", "one eight hundred"),
    ("1. Information", "One. Information"), ("2. Totally", "Two. Totally"), ("3. Strict", "Three. Strict"),
    ("Raft Warriors V", "Raft Warriors Five"), ("Mark IVs", "Mark Fours"), ("Sargon II's", "Sargon the Second's"),
    ("Sargon II", "Sargon the Second"), ("Louis XIV", "Louis the Fourteenth"), ("Phase XVII", "Phase Seventeen"),
    ("L.A.-Tokyo", "L.A. Tokyo"), ('"G."', 'G.'), ("Y.T. I have", "Y.T., I have"), ("Y.T. 'Sup?", "Y.T. What's up?"),
    (": THAT WAS STALE.", '. "That was stale."'), (": SMOOTH MOVE, EX-LAX.", '. "Smooth move, Ex Lax."'), (": SUE ME.", ': "Sue me."'),
    (": POOR IMPULSE CONTROL.", ': "Poor impulse control."'), ("A NO OUTLET sign", 'A "No outlet" sign'), ("ELVIS SHOT JFK", "Elvis Shot JFK"),
    ("HAD THIS BEEN A REAL VIRUS, YOU'D ALREADY BE DEAD. LUCKILY FOR YOU, IT WASN'T. THE METAVERSE CAN BE HAZARDOUS. IS YOUR SECURITY UP TO IT? RING HIRO PROTAGONIST SECURITY ASSOCIATES. YOUR FIRST CONSULTATION IS FREE.",
     "Had this been a real virus, you'd already be dead. Luckily for you, it wasn't. The Metaverse can be hazardous. Is your security up to it? Ring Hiro Protagonist Security Associates. Your first consultation is free."),
    ("a la mode", "ah la mode"), ("20:00.", "Twenty minutes."), ("722 B.C.", "seven twenty-two B.C."), ("B-782", "B seven eight two"),
    ("the 405", "the four oh five"), ("I-5", "I five"), ("Cal-12", "Cal twelve"), ("2K", "two K"),
    ("10-by-10s", "ten-by-tens"), ("20-by-30", "twenty-by-thirty"), ("'42", "forty-two"),
    ("Spectrum 2000", "Spectrum two thousand"), ("3verse", "Threeverse"), ("Babel/Infopocalypse", "Babel Infopockalypse"),
    ("(music, movies & microcode)", "music, movies and microcode"), ("intel music", "intel: music"),
    ("Thankyouforyourdonation.", "Thankyouforyourdonation."), ("501,762", "five oh one, seven six two"), ("Code Hs", "Code Aitches"),
    ("BTDUs", "B T D Us"), ("'n'", "and"), ("110 percent", "a hundred and ten percent"), ("120 mph", "a hundred and twenty miles an hour"), ("Five-O", "Five Oh"), ("U-Stor-It", "You Store It"),
    ("Pull-Thrus", "Pull Throughs"), ("room 564", "room five sixty-four"), ("room 543", "room five forty-three"),
    ("in 381", "in three eighty-one"), ("Inc.", "Incorporated"), ("fillerup", "fill 'er up"), ("wacked", "whacked"),
    ("THE UKOD SEZ:", "The You-kod says:"), ("EX-LAX", "Ex-Lax"), ("Ex-Lax", "Ex Lax"), ("PRERELEASE", "Pre-release"),
    ("ULTIMA RATIO REGUM", "Ultima ratio regum"),
    # Sumerian "me", the divine decrees
    ("Better me.", "Better may."), ("the me.", "the may."), ("the me while", "the may while"), ("ninety-four me", "ninety-four may"),
    ("great me", "great may"), ("her me and", "her may and"), ("dispensed me", "dispensed may"), ("new me", "new may"),
    ("bread me", "bread may"), ("Rife's me", "Rife's may"), ("with me and breaks", "with may and breaks"),
]

WORDS = {
    'Da5id': 'David', 'Ng': 'Ing', 'Kourier': 'Courier', 'Kouriers': 'Couriers', 'RadiKS': 'Radix', 'Radikal': 'Radical',
    'CosaNostra': 'Cosa Nostra', 'MetaCop': 'Meta Cop', 'MetaCops': 'Meta Cops', 'SnowScan': 'Snow Scan', 'MagnaPoons': 'Magna Poons',
    'DynaVictorian': 'Dyna Victorian', 'NeoAquarian': 'Neo Aquarian', 'WorldBeat': 'World Beat',
    'daemon': 'demon', 'daemons': 'demons', 'Daemons': 'Demons', 'Daemon': 'Demon',
    'FOQNE': 'Focknee', 'UKOD': 'You-kod', 'EBGOC': 'Ebgock', 'TROKK': 'Trock', 'HUD': 'hud', 'MPEG': 'empeg', 'PROMs': 'proms', 'TMAWH': 'Tee-maw',
    'LAX': 'L.A.X.', 'POW': 'pee oh double-you', 'LED': 'L.E.D.', 'VA': 'V.A.', 'CIC': 'C.I.C.', 'ACM': 'A.C.M.',
    'Refus': 'Reffoos', 'loglo': 'log-glow', 'bios': 'bye-oss', 'Aleut': 'Alleyoot', 'Aleuts': 'Alleyoots',
    'Tadzhikistan': 'Tajikistan', 'Gila': 'Heela', 'Ajaccio': 'Ayacho', 'Taaffe': 'Taff', 'Jaime': 'Jamie',
    "ba'al": 'bahl', "Ba'al": 'Bahl', 
}
SPELL = 'ACM CIA CIC CSV DNA FBI ID JFK KGB LAX LED NSA POW TMAWH TP TV UCLA VA YT'.split()
NAMES = {'HIRO', 'PROTAGONIST', 'MAFIA', 'ENZO', 'UNCLE', 'ELVIS', 'METAVERSE', 'BABEL', 'CLINK', 'SECURITY', 'ASSOCIATES'}


def end(rep):
    """Keeps the full stop of an abbreviation that closes a sentence."""
    def f(m):
        nxt = m.string[m.end():]
        return rep + ('.' if not nxt or re.match(r'\s+[A-Z][a-z]', nxt) else '')
    return f


def speak(t):
    for a, b in PHRASES: t = t.replace(a, b)
    t = t.replace("Y.T.'s", "YT's")
    t = re.sub(r'Y\.T\.', end('YT'), t)
    t = re.sub(r'\b([LTF])\. (?=[A-Z])', r'\1 ', t)
    t = re.sub(r'\bMr\.', 'Mister', t); t = re.sub(r'\bMs\.', 'Miz', t); t = re.sub(r'\bDr\.', 'Doctor', t)
    for a, b in WORDS.items(): t = re.sub(r'(?<![\w-])' + re.escape(a) + r'\b', b, t)
    t = re.sub(r'([A-Z]\.)\.', r'\1', t)
    t = re.sub(r'\.([?!])', r'\1', t)
    t = re.sub(r'\bCSV-(\d)', r'CSV \1', t)
    # shouted capitals
    t = re.sub(r"(?<=[A-Z]{2} )A (?=[A-Z]{2})", 'a ', t)
    t = re.sub(r"\b[A-Z][A-Z]+(?:'[A-Z]+)?\b", lambda m: m.group() if m.group() in SPELL else m.group().capitalize() if m.group() in NAMES else m.group().lower(), t)
    t = re.sub(r'\b(\d+):(\d\d)\b', lambda m: words(int(m.group(1))) + ' ' + ('hundred' if m.group(2) == '00' else ('oh ' + NUM[int(m.group(2))] if m.group(2)[0] == '0' else words(int(m.group(2))))), t)
    t = re.sub(r'\$(\d+) (million|billion)', lambda m: f'{words(int(m.group(1)))} {m.group(2)} dollars', t)
    t = re.sub(r'\$(\d+)', lambda m: words(int(m.group(1))) + ' dollars', t)
    t = re.sub(r'#(\d+)', lambda m: 'number ' + pair(int(m.group(1))), t)
    t = re.sub(r'\b(\d+)\.(\d+)\b', lambda m: words(int(m.group(1))) + ' point ' + digits(m.group(2)), t)
    t = re.sub(r'\b(\d+) km\b', r'\1 kilometers', t); t = re.sub(r'\b(\d+) mph\b', r'\1 miles an hour', t)
    t = re.sub(r'\b(1[1-9]\d\d)\b', lambda m: pair(int(m.group(1))), t)
    t = re.sub(r'\b\d{1,3}(,\d{3})+\b|\b\d+\b', lambda m: words(int(m.group().replace(',', ''))), t)
    t = t.replace('&', 'and').replace(';', '.')
    t = re.sub(r'(^|(?<![.A-Z])(?<!a\.m)[.!?]"?\s+)("?)([a-z])', lambda m: m.group(1) + m.group(2) + m.group(3).upper(), t)
    return re.sub(r'\s+', ' ', t).strip()


# Glossolalia and Sumerian chant: syllables joined into words so they flow.
SYL = {'a': 'ah', 'i': 'ee', 'e': 'eh', 'u': 'oo', 'ge': 'geh', 'ne': 'neh', 'ze': 'zeh', 'me': 'meh', 'lu': 'loo', 'mu': 'moo', 'nu': 'noo',
       'zu': 'zoo', 'su': 'soo', 'du': 'doo', 'ma': 'mah', 'ba': 'bah', 'ka': 'kah', 'na': 'nah', 'la': 'lah', 'ga': 'gah', 'da': 'dah',
       'pa': 'pah', 'ra': 'rah', 'ta': 'tah', 'sa': 'sah', 'gi': 'gee', 'ni': 'nee', 'ri': 'ree', 'ki': 'kee', 'ia': 'eeah', 'aria': 'ahreeah',
       'ria': 'reeah', 'amu': 'ahmoo', 'ami': 'ahmee', 'ye': 'yeh', 'is': 'iss', 'us': 'oos', 'no': 'noh', 'go': 'goh', 'men': 'men', 'um': 'oom'}


def chant(t):
    end = re.search(r'[.]*$', t).group()
    syl = [SYL.get(w, w) for w in re.findall(r'[a-z]+', t)]
    out, i, k = [], 0, 0
    while i < len(syl):
        n = (2, 3, 2, 2, 3)[k % 5]
        if len(syl) - i - n == 1: n += 1
        out.append('-'.join(syl[i:i + n])); i += n; k += 1
    return ' '.join(w + (',' if j % 3 == 2 and j < len(out) - 1 else '') for j, w in enumerate(out)) + end
