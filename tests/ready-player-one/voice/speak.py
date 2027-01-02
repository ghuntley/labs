# Turn on-screen text into what the cast actually says.
import re
from num2words import num2words

EXACT = {
    '07:53 OST · 10 February 2045': 'Seven fifty-three, Oasis Standard Time. The tenth of February, twenty forty-five.',
    'EXTENDED COLOR BASIC 1.1 — OK': 'Extended Color Basic, one point one. Okay.',
    '6:12 a.m. IOI-655321 — 328,000. The Second Gate is open.': 'Six twelve in the morning. I-O-I, six five five, three two one. Three hundred and twenty-eight thousand. The Second Gate is open.',
    '2112. Rush, 1976. A world ruled by priests who banned music, and one man who finds a guitar behind a waterfall.': 'Twenty-one twelve. Rush, nineteen seventy-six. A world ruled by priests who banned music, and one man who finds a guitar behind a waterfall.',
    '(Fail this one on purpose.) Who created the OASIS?': 'Who created the Oasis?',
    'COURTESY VIOLATION logged. Call time 2:07. Customer rating: 6 out of 10.': 'Courtesy violation logged. Call time, two minutes seven seconds. Customer rating, six out of ten.',
    'The credits end with OASIS PORT BY J. D. HALLIDAY. Then a symbol: a red star inside a circle. I know that star. It\'s on the cover of my favourite album.': 'The credits end with, Oasis port by J D Halliday. Then a symbol: a red star inside a circle. I know that star. It\'s on the cover of my favourite album.',
    'Tennis for Two, 1958. Spacewar!, 1962. And a bronze Halliday nobody has managed to scratch.': 'Tennis for Two, nineteen fifty-eight. Space War, nineteen sixty-two. And a bronze Halliday nobody has managed to scratch.',
    'You have no new messages. You have no new messages. You have...': 'You have no new messages. You have no new messages. You have...',
    'It is ON!': 'It is on!',
    'READY PLAYER ONE': 'Ready, player one.',
    'Z, you don\'t have to—': "Zee, you don't have to...",
    '"Petimus scholam ut litteras discamus" means…': 'Petimus skolam oot litteras diskamus means...?',
}

WORDS = [
    (r"Art3mis|ART3MIS", 'Artemis'), (r"I-r0k", 'Eye Rock'), (r"\bAech\b", 'Aitch'), (r"\bWade3\b", 'Wade Three'),
    (r"\bOASIS\b", 'Oasis'), (r"IOI-1\b", 'I-O-I One'), (r"\bIOI\b", 'I-O-I'), (r"\bJDH\b", 'J-D-H'), (r"\bGSS\b", 'G-S-S'),
    (r"\bPvP\b", 'P-V-P'), (r"\bD&D\b", 'D and D'), (r"&", 'and'),
    (r"\bRX-78\b", 'R-X seventy-eight'), (r"\bXYZZY\b", 'zizzy'), (r"\b42G\b", 'forty-two G'), (r"Representative II", 'Representative Two'),
    (r"\b338645\b", 'three three eight, six four five'), (r"Atari 2600", 'Atari twenty-six hundred'), (r"2600 hertz", 'twenty-six hundred hertz'),
    (r"\b2112\b", 'twenty-one twelve'), (r"7:18", 'seven eighteen'), (r"Warrior/Mage", 'Warrior Mage'),
    (r"\bMr\.", 'Mister'), (r"\bMrs\. G\.", 'Missus G.'), (r"\bMrs\.", 'Missus'),
    (r"\bZ\b", 'Zee'), (r"\bX marks", 'Ex marks'), (r"calligraphic A\b", 'calligraphic letter A'), (r"lettered A to J", 'lettered A through J'),
    (r"WarGames", 'War Games'), (r"LaserDiscs", 'laser discs'), (r"Cap'n", 'Captain'), (r"phreak", 'freak'), (r"Ba'Heer", 'Bah Heer'),
    (r"Chthonia", 'Thonia'), (r"Gygax", 'Guygax'), (r"Acererak", 'Asserrerak'), (r"\b[Oo]olog", 'oh-olog'),
    (r"Voight-Kampff", 'Voit Kamf'), (r"Theurer", 'Toyrer'), (r"Leucosia", 'Loocosia'), (r"Archaide", 'Arcade'), (r"Neonoir", 'Neo-nwar'),
    (r"Fyndoro", 'Findoro'), (r"Flicksyncs", 'Flick syncs'), (r"\bgrue\b", 'grew'), (r"\bNi\b", 'Nee'), (r"\bska\b", 'skah'),
    (r"\brec room", 'wreck room'), (r"K-cars", 'Kay cars'), (r"Hab-units", 'Hab units'), (r"Soyburger", 'Soy burger'),
    (r"Pac-Man", 'Pac Man'), (r"Parzival-san", 'Parzival san'), (r"café", 'cafe'), (r"\bWil\b", 'Will'), (r"Ladyhawke", 'Ladyhawk'),
    (r"\b[Ll]udus\b", 'Loodus'), (r"discere", 'diskereh'), (r"Petimus scholam ut litteras discamus", 'Petimus skolam oot litteras diskamus'),
    (r"Daisho", 'Dysho'), (r"Daito", 'Dyto'), (r"Akihide", 'Akiheedey'), (r"Raideen", 'Rydeen'),
    (r"Cataclyst", 'Cataclist'), (r"Zaphod|ZAPHOD", 'Zayfod'), (r"Setec", 'Seeteck'), (r"\bHale Mail", 'Hail Mail'),
    (r"\bObject\.", 'Object!'), (r"\bOg\b", 'Ogg'), (r"\bOK\b", 'okay'),
    (r"\bI've read", "I've red"),
]
WORDS = [(re.compile(a), b) for a, b in WORDS]

def num(m):
    s = m.group(0)
    if s.endswith('s'):
        y = num2words(int(s[:-1]), to='year'); return y[:-1] + 'ies' if y.endswith('y') else y + 's'
    if re.search(r'(st|nd|rd|th)$', s): return num2words(int(s[:-2]), to='ordinal')
    n = int(s.replace(',', ''))
    if ',' not in s and 1900 <= n <= 2099: return num2words(n, to='year')
    return num2words(n)

def speak(text):
    if text in EXACT: return EXACT[text]
    t = text.replace('’', "'").replace('"', '')
    t = re.sub(r'\b([A-Za-z])-(?i:\1)-([A-Za-z])', lambda m: m.group(2).upper() if m.group(1).isupper() else m.group(2), t)  # stutter is added as an effect
    if sum(c.isupper() for c in t) > 0.6 * sum(c.isalpha() for c in t):  # shouted capitals read as a sentence
        t = re.sub(r'(^|[.!?]\s+)([a-z])', lambda m: m.group(1) + m.group(2).upper(), t.lower())
        t = re.sub(r'\bparzival\b', 'Parzival', t)
    for a, b in WORDS: t = a.sub(b, t)
    t = re.sub(r"\b[A-Z]{2,}\b", lambda m: m.group(0) if m.group(0) in ('TV', 'RV') else m.group(0).capitalize(), t)
    t = re.sub(r'\d{4}s\b|\d+(st|nd|rd|th)\b|\d{1,3}(,\d{3})+|\d+', num, t)
    t = re.sub(r'\s*\(([^)]*)\)', r', \1,', t)
    t = t.replace(' — ', ', ').replace('—', ', ').replace('…', '...').replace('?!', '?').replace('!!', '!')
    t = re.sub(r'^\.\.\.', '', t)
    t = re.sub(r'\s+', ' ', t).strip()
    t = t.rstrip(',')
    if t[-1] not in '.!?': t += '.'
    return t[0].upper() + t[1:]

def plain(t): return re.sub(r'\s+', ' ', re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t)).strip()
