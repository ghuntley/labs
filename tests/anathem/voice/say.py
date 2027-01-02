# Turns written story text into something a speech model reads well:
# numbers spelled out and some invented words respelled. Most invented names
# read well as written; hyphenated respellings came out choppy.
import re
from num2words import num2words

LEX = {
    'fraa': 'frah', 'fraas': 'frahs', 'grandfraa': 'grand frah', 'suur': 'soor', 'grandsuur': 'grand soor',
    'aut': 'out', 'avout': 'avowt', 'vout': 'vowt', 'arbre': 'arber',
    'saecular': 'secular', 'saeculars': 'seculars', 'saeculum': 'seckulum', 'praesidium': 'presidium',
    'cnoüs': 'kuhnoos', 'cnoöns': 'kuhnoons', 'deät': 'day ott', 'aculoä': 'aculowa', 'gnel': 'nell',
    "zh'vaern": 'zhuvairn', 'laterre': 'latair', 'laterran': 'latairan', 'guo': 'gwo', 'lise': 'leez',
    'bulshytt': 'bullshitt', 'vlor': 'vuhlor', 'fthos': 'futhos', 'fthosian': 'futhosian', 'valers': 'vaylers',
    'diax': 'dyeax', 'diasp': 'dyeasp', 'matarrhites': 'mattarites', 'matarrhite': 'mattarite',
    'unarian': 'yoonarian', 'unarians': 'yoonarians', 'uthentine': 'yoothenteen', 'taunga': 'townga',
    'thelenes': 'theleneez', 'metekoranes': 'metekoraneez', 'adrakhones': 'adrakoneez', 'delrakhones': 'delrakoneez',
    'adrakhonic': 'adrakonic', 'mentaxenes': 'mentaxeneez', 'kefedokhles': 'kefedokleez', 'haligastreme': 'haligastreem',
    'praxes': 'praxeez', 'hemn': 'hem', 'yul': 'yule', 'doyn': 'doin', 'doyns': 'doins', 'trantae': 'trantay',
    'photomnemonic': 'photo nemonic', 'fauxburbs': 'foe burbs', 'baritoe': 'barrytoe', 'ylma': 'ilma',
    'newmatter': 'new matter', 'worldtrack': 'world track', 'worldtracks': 'world tracks', 'orbstack': 'orb stack',
    'allswell': 'all swell', 'starhenge': 'star henge', 'starhenges': 'star henges', 'starblossom': 'star blossom',
    'antiswarm': 'anti swarm', 'skelehands': 'skelly hands', 'upsight': 'up sight', 
    'hylaea': 'hyleea', 'hylaean': 'hyleean', 'periklyne': 'perikline', 'periklynian': 'periklinian',
    'cosmi': 'cozmye', 'mynster': 'minster', 'bly': 'bligh', 'kaos': 'chaos', 'brajj': 'braj', 'faan': 'fahn',
    'faanians': 'fahnians', 'halikaarn': 'halikarn', 'halikaarnians': 'halikarnians', 'mahsht': 'masht',
    'syndev': 'sin dev', 'inbrase': 'inbrace', 'pangee': 'panjee', 'vrone': 'vuhrone', 'lodoghir': 'lodogeer',
    'deolater': 'deeolater', 'deolaters': 'deeolaters',
    'ita': 'eeta', 'rhetor': 'rettor', 'rhetors': 'rettors',
    'chronochasm': 'chrono chasm', 'caravansery': 'caravansary', 'quator': 'kwator', 
    'counterfires': 'counter fires', 'paqd': 'packed', 'rabemekes': 'rabemekeez', 'autipete': 'owtipetee', 'transquaestiation': 'transquestiation', 'etrevanean': 'etrevaynian', 'counter-counterfires': 'counter counter fires', 'throwback-turned-mystagogue': 'throwback turned mystagogue',
}
LEX = {k: v for k, v in LEX.items() if v and v != k}
_lex = re.compile(r"(?<!\w)(" + '|'.join(sorted(map(re.escape, LEX), key=len, reverse=True)) + r")(?![\w])", re.I)


def _word(m):
    w = m.group(0); r = LEX[w.lower()]
    return r[0].upper() + r[1:] if w[0].isupper() and r[0].islower() else r


def _num(m):
    s = m.group(0)
    neg = s.startswith('-'); s = s.lstrip('-')
    o = re.match(r'(\d+)(st|nd|rd|th)$', s)
    if o: return num2words(int(o.group(1)), to='ordinal')
    if '.' in s: return num2words(float(s))
    n = int(s.replace(',', ''))
    if ',' not in s and 1000 <= n <= 9999 and n % 1000: r = num2words(n, to='year')
    else: r = num2words(n)
    return ('minus ' if neg else '') + r


def say(t, plain=False):
    t = t.replace('A.R.', 'A R').replace('Dr.', 'Doctor').replace('"', '').replace('Cell 317', 'Cell three seventeen')
    t = re.sub(r"(?<!\w)'|'(?!\w)", '', t)
    t = re.sub(r'(?<![\w])-?\d[\d,]*(?:\.\d+)?(?:st|nd|rd|th)?(?<!,)', _num, t)
    if not plain: t = _lex.sub(_word, t)
    else: t = t.translate(str.maketrans('üöä', 'uoa'))
    t = t.replace('—', ', ').replace('–', ', ')
    return re.sub(r'\s+', ' ', t).strip()


def chunks(t, limit=200):
    """Split long passages at sentence ends, keeping the pieces even."""
    if len(t) <= limit + 20: return [t]
    parts = re.split(r'(?<=[.!?])(?<![.!?]["\'])\s+|(?<=[.!?]["\'])\s+', t)
    n = -(-len(t) // limit); goal = len(t) / n; out = []
    for p in parts:
        if out and (len(out[-1]) + len(p) / 2 < goal or len(p) < 25 or len(out[-1]) < 25) and len(out[-1]) + len(p) < limit + 30: out[-1] += ' ' + p
        else: out.append(p)
    return out


if __name__ == '__main__':
    import sys
    for a in sys.argv[1:]: print(chunks(say(a)))
