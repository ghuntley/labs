"""Turns compiled story lines into recording batches for batch.py.
  node ../story/compile.mjs lines.json
  python direct.py lines.json QUEUE PHASE [chapter...]
Every line carries a mood and, often, its own acting note. Two takes are recorded first;
retakes follow with fresh seeds and then a steadier sampler."""
import glob, json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
MOODS = json.load(open(os.path.join(HERE, 'moods.json')))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
SOUND = {'laugh': '[laughs]', 'chuckle': '[chuckles]', 'sigh': '[sighs]', 'gasp': '[gasps]', 'breath': '[takes a breath]', 'scoff': '[scoffs]', 'cough': '[coughs]'}
SAY = {
    'Acererak': 'Ah-sair-ack', 'Cimber': 'Simber', 'Asharra': 'Ah-sharra', 'Azaka': 'Ah-zahka', 'Drufi': 'Droo-fee', 'Ekene-Afa': 'Eh-keenee Ahfa',
    'Eku': 'Eekoo', 'Elok': 'Eelock', 'Jaharwon': 'Ja-har-wahn', 'Faroul': 'Fa-rool', 'Fenthaza': 'Fen-thahza', 'Gondolo': 'Gondolo',
    'Zitembe': 'Zeh-tembay', 'Ifan': 'Eefahn', "Talro'a": 'Tal-roah', 'Jobal': 'Jo-bawl', 'Kupalue': 'Koopa-looay', 'Kwayothe': 'Kway-oh-thay',
    'Liara': 'Lee-ara', 'Portyr': 'Porteer', 'Musharib': 'Moosha-reeb', 'Mwaxanaré': 'Mwah-kseh-nah-ray', "Pu'pu": 'Poopoo', 'Ortimay': 'Ortemay',
    'Ocrammas': 'Ock-rawmus', 'Qawasha': 'Kawasha', 'Nsi': 'Nuh-see', 'Saja': 'Sawja', "N'baza": 'Nuh-bahza', 'Salida': 'Sa-leeda', 'Shago': 'Shawgo',
    'Silvane': 'Silvain', "O'tamu": 'Oh-tahmoo', 'Xandala': 'Zandala', 'Zalkore': 'Zawl-koray', 'Zaroum': 'Zah-room', 'Zhanthi': 'Johnthee',
    "Obo'laka": 'Ohbo-lahka', 'Papazotl': 'Papazohtul', 'Shagambi': 'Shagombee', 'Unkh': 'Oonk', "I'jin": 'Eejeen', 'Kubazan': 'Koobazan',
    'Nyanzaru': 'Nyan-zahroo', 'Omu': 'Ohmoo', 'Omuan': 'Ohmooan', 'Omuans': 'Ohmooans', 'Ubtao': 'Oob-tay-oh', 'Tiryki': 'Teereekee',
    'yklwa': 'yickulwa', 'chwinga': 'cheh-winga', 'chwingas': 'cheh-wingas', 'eblis': 'ebblee', 'Ytepka': 'Yeh-tepka', 'jaculi': 'jakooli',
    'jaculis': 'jakoolis', 'pterafolk': 'terra-folk', 'Pterafolk': 'Terra-folk', 'almiraj': 'awlmeeraj', "Ch'gakare": 'Chuh-gah-kah-ree',
    'Belchorzh': 'Belkorj', 'Castigliar': 'Casteeliar', 'aarakocra': 'air-a-kokra', 'Aarakocra': 'Air-a-kokra', 'yuan-ti': 'yoo-ahn tee',
    'Yuan-ti': 'Yoo-ahn tee', 'tej': 'tej', "Krr'ook": 'Krookk', 'Hrakhamar': 'Rah-kahmar', 'Tzindelor': 'Zindelor', 'Mbala': 'Umbala',
    'Ataaz': 'Atahz', 'Muhahah': 'Moohaha', 'Kahakla': 'Kahakla', 'Yklwazi': 'Yickulwahzee', 'Thay': 'Thay', 'Szass': 'Zass',
    "K'lahu": 'Kuh-lahoo', 'couatl': 'koh-ah-tul', 'slaad': 'slahd', 'Sune': 'Sooney', 'Tymora': 'Tie-mora', 'Waukeen': 'Waukeen',
    'G\'lyh\'rul': 'Guh-leeroo', 'Ygga': 'Igga', 'Raxyg': 'Raksig', 'Ione': 'Eye-ohnee', 'Nangalore': 'Nangalore', 'Thiru-taya': 'Theeroo-tie-ya',
    'Hvalspyd': 'Vahlspid', 'Luo': 'Loo-oh', 'Dengo': 'Dengo', 'Natombe': 'Nah-tombay', 'Omu\'s': "Ohmoo's", 'Ukurlahmu': 'Ooker-lahmoo',
    'Kossuth': 'Kawsooth', 'dao': 'dow', 'Orcus': 'Orcus', 'Mezro': 'Mezro', 'otyugh': 'ott-yug', 'otyughs': 'ott-yugs', 'Ishau': 'Eeshow',
    'nothic': 'nothick', 'nothics': 'nothicks', 'Bwayes': 'Bwayess', 'Khomara': 'Komara', 'Canaith': 'Kanayth', 'Zaltec': 'Zaltec',
    'su-monster': 'soo monster', 'su-monsters': 'soo monsters', 'Su-monsters': 'Soo monsters', 'wight': 'wight', 'Aaqa': 'Ahka',
    'Tamoachan': 'Tamoachan', 'girallon': 'jeer-alon', 'girallons': 'jeer-alons', 'Girallons': 'Jeer-alons', 'deinonychus': 'die-nonnikus', "N'buso": 'Nuh-booso', 'Na': 'Nah', 'Waard': 'Ward', 'Nrak': 'Nuh-rak', 'Zhentarim': 'Zhentarim', 'Cyas': 'Sigh-us',
    'Halruaan': 'Hal-roo-ahn', 'Odalys': 'Odaliss', 'vegepygmies': 'veggie-pigmies', 'Thasselandra': 'Thassalandra', 'Geddarm': 'Geh-darm', 'D\'you': 'Do you',
    'Wyrmheart': 'Wormheart', 'Wyrm': 'Worm', 'Eshowe': 'Esh-oh-way', 'tabaxi': 'ta-backsee', 'Tabaxi': 'Ta-backsee', 'kamadans': 'kamma-dans', 'Psst': 'Psst',
}
SAYRE = re.compile(r"(?<![\w'])(" + '|'.join(sorted(map(re.escape, SAY), key=len, reverse=True)) + r")(?![\w])")
COMMON = set('''I The A An And But Or So If In On At To Of For With We You He She It They My Your Our His Her Their This That These Those What Who Why How Where When
There Here Then Now Not No Yes Oh Ah Well Come Look Let Do Don Is Are Was Be Go Get Keep Stay Take Tell Thank Thanks Please Just Maybe Perhaps One Two Three
Every Some Someone Something Nothing Everyone Nobody All Good Great Right Fine Hold Wait Help Run Stop Leave Give Bring Find Follow Watch Listen Remember
Tomb Chult Port Camp Fort River Lake Bay Valley King Queen Prince Princess Lady Lord Sister Grandfather Nanny Widow Mister Captain Commander Chief Temple Hall
Grand Red Old New Great Night Day Death Soulmonger Ring Winter Heart Peaks Flame Lost Honor Dread Embers Ash Smoke Gods God Nine Seven Winds Dance Feathers
Fane Serpent Forbidden City Company Yellow Banner Flaming Fist Wizards Harpers Order Gauntlet Emerald Enclave Lords Alliance Black Opal Crown Eye Moon Navel
Skull Chalice Sewn Sisters Bag Nails Flask Wine Mist Dragonbait Tinder Summerwise Star Goddess Narwhal Needle Bones Firefinger Wyrmheart Mine Cauldron
Executioner Run Thundering Lizard House Repose Bazaar Souk Market Coliseum Gold Goldenthrone Throat Anchorage Merchant Princes Teacher Common Mother Father
Sun Starfallen Fox Strawbundle Clay Face Threadneedle Gears Hate Cradle Rotten Halls Dungeon Deception Vault Reflection Chambers Horror Skeleton Gate
Welcome Sorry Careful Easy Hmm Ha Hush Hah Ooh Ugh Hey Hello Greetings Friends Friend Mortals Mortal Travellers Enough Enough'''.split())
PACE = {'saja': 1.12, 'rasnsi': 1.1, 'acererak': 1.1, 'aremag': 1.15, 'drufi': 1.1, 'unkh': 1.15, 'syndra': 1.08, 'asharra': 1.08, 'n': 1.03}
ODD = {'aremag', 'drufi', 'acererak', 'grabstab', 'krrook', 'pupu', 'groat', 'wongo', 'tinder', 'kubazan'}
NARR = {'calm': 'engaging, vivid storytelling', 'tense': 'tense, suspenseful narration', 'dread': 'low, ominous narration', 'wonder': 'wonder-filled storytelling',
        'warm': 'warm storytelling', 'wry': 'wry, amused storytelling', 'grim': 'grim, grave narration', 'sad': 'sad, gentle narration', 'triumph': 'proud, triumphant narration',
        'grand': 'grand, epic narration', 'joke': 'playful, amused storytelling', 'urgent': 'urgent, breathless narration', 'eerie': 'eerie, hushed narration',
        'solemn': 'solemn, weighty narration', 'tender': 'soft, tender narration', 'think': 'thoughtful narration', 'sly': 'sly, conspiratorial storytelling'}


def spoken(t): return SAYRE.sub(lambda m: SAY[m.group(1)], t)
def sounds(t): return re.sub(r'\{([a-z]+)\}', lambda m: SOUND[m.group(1)], t)


def odd_names(t):
    if SAYRE.search(t): return True
    return any(w not in COMMON for w in re.findall(r"(?<=[a-z,;] )([A-Z][\w']+)", t))


def job(l, salt=0, least=2):
    m = MOODS[l['m']]; who = l['w']; narr = who == 'n'
    t = sounds(spoken(l['say'])); plain = re.sub(r'\{[a-z]+\}\s*', '', spoken(l['say'])).strip(); n = len(plain.split())
    extra = 1.2 * l['say'].count('{')
    exp = (0.4 + len(plain) / 14.0) * m['pace'] * PACE.get(who, 1)
    base = NARR.get(l['m'], m['dir'] + ' narration') if narr else m['dir']
    alt = m['alt'] if not (narr and m.get('hot')) else base
    first = l['note'] or base
    aim = dict(m['aim'])
    if narr:
        for k in ('aro', 'val'):
            if k in aim: aim[k] = round(aim[k] * 0.8, 3)
    s = zlib.crc32(l['v'].encode()) % 100000 + salt * 7919
    d = lambda note, x=t: f'[{note}] {x}'
    mild = d(base)
    takes = [{'text': d(first)}, {'text': d(alt)}, {'text': d(first), 'mild': mild}, {'text': d(f'{first}, {m["dir"]}' if l['note'] else alt), 'mild': mild},
             {'text': d(base, plain), 'mild': d('natural and engaged', plain), 'temp': 0.8, 'top_p': 0.8},
             {'text': d(base, plain), 'mild': d('natural and engaged', plain), 'temp': 0.8, 'top_p': 0.8}]
    for i, k in enumerate(takes): k['seed'] = s + i
    hot = bool(m.get('hot')) and not narr
    j = {'id': l['v'], 'voice': who, 'mood': l['m'], 'want': sorted({l['t'], plain}), 'exp': round(exp, 2), 'words': n, 'aim': aim, 'takes': takes,
         'least': least, 'top': 0.8 if narr else 0.92 if hot else 0.86, 'floor': -0.3}
    if hot: j['hot'] = 1
    if m.get('soft') or 'whisper' in l['note']: j['soft'] = 1
    if extra: j['extra'] = extra
    if odd_names(l['t']): j.update(need=0.6 if n <= 4 else 0.78, edge=10, lost=14)
    if who in ODD: j.update(mosmin=2.0, simmin=0.25, wide=1, top=0.95)
    return j


def queued(q):
    seen = set()
    for f in glob.glob(f'{q}/batch/*.json'): seen |= {j['id'] for j in json.load(open(f))['lines']}
    return seen


if __name__ == '__main__':
    book, q, phase = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
    only = set(sys.argv[4:]); seen = queued(q); jobs = []
    least = int(os.environ.get('LEAST', 2))
    for c, ls in book.items():
        if only and c not in only: continue
        for l in ls:
            if l['v'] in seen: continue
            seen.add(l['v']); jobs.append(job(l, least=least))
    jobs.sort(key=lambda j: j['voice'])
    size = 36; k = 0
    # keep story order loosely but group voices inside each batch
    for i in range(0, len(jobs), size):
        part = jobs[i:i + size]
        tmp = f'{q}/b.tmp'; json.dump({'keep': 1, 'lines': part}, open(tmp, 'w')); os.replace(tmp, f'{q}/batch/{phase}_{k:03d}.json'); k += 1
    print(len(jobs), 'lines in', k, 'batches,', round(sum(j['exp'] for j in jobs) / 60, 1), 'minutes expected')
