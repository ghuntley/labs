# Turns subtitle text into the words the voice model should say.
import re
from num2words import num2words

FIX = [
    ('09:46 GMT, 11 September 2077', 'Nine forty-six G M T, the eleventh of September, twenty seventy-seven'),
    ('SPACEGUARD REPORTS ULTRA HIGH SPEED VEHICLE LAUNCHED FROM MERCURY TEN TO TWELVE DAYS AGO ON RAMA INTERCEPT. ARRIVAL DAY 322, 15 HOURS. EVACUATION MAY BE NECESSARY. C-IN-C.',
     'Spaceguard reports ultra high speed vehicle launched from Mercury ten to twelve days ago on Rama intercept. Arrival day three twenty-two, fifteen hours. Evacuation may be necessary. Commander in Chief.'),
    ('C-in-C', 'Commander in Chief'), ('DO NOT DISTURB', 'the do not disturb sign'),
    ('14:00', 'fourteen hundred'), ('22:00', 'twenty-two hundred'), ('0400', 'oh four hundred'),
    ('31/439', 'thirty-one, four thirty-nine'), ('Day 315', 'day three fifteen'),
    ('0.015 g.', 'fifteen thousandths of a gee.'), ('0.02 at', 'two hundredths at'), ("It's 0.6", "It's point six"),
    ('0.2 degrees', 'a fifth of a degree'), ('270 below', 'two seventy below'),
    ('Jupiter VIII', 'Jupiter Eight'), ('UP banquets', 'U P banquets'), ('Lieut-Commander', 'Lieutenant Commander'),
    ('H. G. Wells', 'H G Wells'), ('J. D. Bernal', 'J D Bernal'), ('Henry K. Jones', 'Henry K Jones'),
    ('the OK sign', 'the okay sign'), ('Triple-A', 'Triple A'), ('500-calorie', 'five hundred calorie'),
    ('the UP Science', 'the U P Science'), ('PLANETCOM', 'Planetcom'), ('Planetcom', 'Planet-com'), ("Tsunami of '68", 'Tsunami of sixty-eight'),
    ('on 14 February 1779', 'on the fourteenth of February, seventeen seventy-nine'), ('Biot-Watcher-in-Chief', 'bye-ot watcher in chief'),
    ('a faint Y ', 'a faint why '), ('1768 to 1771', 'seventeen sixty-eight to seventeen seventy-one'), ('1,600 km/h', 'sixteen hundred kilometres an hour'), ('1,500 degrees', 'fifteen hundred degrees'),
    ('500 to 1,000 megaton', 'five hundred to one thousand megaton'),
]
# Respellings for names the voice model is likely to misread.
SAY = {'Pieter': 'Peter', 'biot': 'bye-ot', 'biots': 'bye-ots', 'Biot': 'Bye-ot', 'Tsien': 'Chien', 'EVA': 'E V A',
       'Kealakekua': 'Kay-ah-lah-keh-koo-ah', 'Superchimpanzee': 'Super Chimpanzee'}

def num(m):
    s = m.group(0).replace(',', '')
    if '.' in s: return num2words(float(s))
    n = int(s)
    return (num2words(n, to='year') if 1900 <= n <= 2199 and ',' not in m.group(0) else num2words(n)).replace(',', '')

def speak(t):
    for a, b in FIX: t = t.replace(a, b)
    t = re.sub(r'\bDr\b', 'Doctor', t); t = re.sub(r'\bMr\b', 'Mister', t)
    t = t.replace(' km/h', ' kilometres an hour').replace(' km/s', ' kilometres a second')
    t = re.sub(r'\d[\d,]*\d(\.\d+)?|\d(\.\d+)?', num, t)
    t = re.sub(r"[A-Za-z]+(-[a-z]+)?", lambda m: SAY.get(m.group(0), m.group(0)), t)
    t = t.replace('Keep "I won\'t take chances"?', 'Keep the words, I won\'t take chances?')
    t = t.replace('"', '').replace(';', ',')
    return t[0].upper() + t[1:]
