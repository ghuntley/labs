"""Approximate pronunciation for quotations in other languages, and detection of such phrases inside English."""
import re, unicodedata

# (pattern, phones) tried in order at each position. Patterns see the lowercased word with its accents.
V = 'aeiouyàâäéèêëîïôöùûüœáíóúãõìò'
C = {'b': 'B', 'd': 'D', 'f': 'F', 'k': 'K', 'l': 'L', 'm': 'M', 'n': 'N', 'p': 'P', 'q': 'K', 'r': 'R', 's': 'S', 't': 'T', 'v': 'V', 'w': 'V', 'x': 'K S', 'z': 'Z', 'c': 'K', 'g': 'G'}
NAS = r'(?=[^aeiouyéèêàâîôûmn]|$|[mn][^aeiouyéèêàâîôû])'

RULES = {
    'fr': [('eaux?$', 'OW'), ('eau', 'OW'), ('au', 'OW'), ('œu|oeu|eu', 'ER'), ('œ|oe', 'EH'), ('ou|où|oû', 'UW'), ('oin', 'W EH'), ('oi|oy', 'W AA'), ('ain|ein|aim' , 'EH'),
           ('ai|ei|ay|è|ê|ë', 'EH'), ('é|er$|ez$|et$', 'EY'), ('(?<=[^aeiouy]{2})ent$', ''), ('ien' + NAS, 'Y EH'), ('en|em' + NAS, 'AA'), ('an|am' + NAS, 'AA'), ('on|om' + NAS, 'AO'), ('in|im|un|um|yn' + NAS, 'EH'),
           ('tion', 'S Y AO'), ('(?<=[aeou])ill?', 'Y'), ('ill', 'IY Y'), ('ch', 'SH'), ('gn', 'N Y'), ('ph', 'F'), ('th', 'T'), ('qu', 'K'), ('gu(?=[eéèêiy])', 'G'), ('g(?=[eéèêiy])', 'ZH'), ('ge(?=[aou])', 'ZH'),
           ('c(?=[eéèêiy])|ç', 'S'), ('j', 'ZH'), ('h', ''), ('(?<=[aeiouyéèêàâîôû])s(?=[aeiouyéèê])', 'Z'), ('es?$', ''), ('[stdxzp]+$', ''),
           ('i(?=[aeoâé])', 'Y'), ('[iîïy]', 'IY'), ('[uùû]', 'UW'), ('[oô]', 'OW'), ('[aàâ]', 'AA'), ('e(?=[^aeiou]{2})', 'EH'), ('e', 'AH')],
    'es': [('ch', 'CH'), ('ll', 'Y'), ('qu(?=[eéií])', 'K'), ('gu(?=[eéií])', 'G'), ('gü', 'G W'), ('c(?=[eéií])|z', 'S'), ('g(?=[eéií])|j', 'HH'), ('h', ''), ('ñ', 'N Y'), ('v', 'B'),
           ('y$', 'IY'), ('y', 'Y'), ('ue', 'W EH'), ('ua', 'W AA'), ('i(?=[aeoáéó])', 'Y'), ('[aá]', 'AA'), ('[eé]', 'EH'), ('[ií]', 'IY'), ('[oó]', 'OW'), ('[uúü]', 'UW')],
    'it': [('sci(?=[aou])', 'SH'), ('sc(?=[ei])', 'SH'), ('sch', 'S K'), ('ch', 'K'), ('gh', 'G'), ('gn', 'N Y'), ('gli', 'L Y'), ('ci(?=[aou])', 'CH'), ('c(?=[eièé])', 'CH'), ('gi(?=[aou])', 'JH'),
           ('g(?=[eièé])', 'JH'), ('h', ''), ('qu', 'K W'), ('gu(?=[aeio])', 'G W'), ('zz?', 'T S'), ('(?<=[aeiou])s(?=[aeiou])', 'Z'), ('i(?=[aoue])', 'Y'), ('u(?=[aio])', 'W'),
           ('[aà]', 'AA'), ('[eèé]', 'EH'), ('[iìy]', 'IY'), ('[oòó]', 'OW'), ('[uù]', 'UW'), ('j', 'Y')],
    'de': [('tsch', 'CH'), ('sch', 'SH'), ('^sp', 'SH P'), ('^st', 'SH T'), ('chs', 'K S'), ('(?<=[eiäöüylnr])ch', 'SH'), ('ch', 'K'), ('ck', 'K'), ('ph', 'F'), ('th', 'T'), ('qu', 'K V'), ('tz|z', 'T S'),
           ('ei|ai|ey|ay', 'AY'), ('ie', 'IY'), ('eu|äu', 'OY'), ('au', 'AW'), ('ig$', 'IH K'), ('er$', 'ER'), ('en$', 'AH N'), ('el$', 'AH L'), ('^be(?=[^aeiou])', 'B AH'), ('^ge(?=[^aeiou])', 'G AH'), ('^s(?=[aeiouäöü])|(?<=[aeiouäöü])s(?=[aeiouäöü])', 'Z'), ('ß', 'S'),
           ('v', 'F'), ('w', 'V'), ('j', 'Y'), ('(?<=[aeiouäöü])h', ''), ('b$', 'P'), ('d$', 'T'), ('g$', 'K'), ('aa?', 'AA'), ('ä', 'EH'), ('ö', 'ER'), ('[üy]', 'UW'),
           ('e$', 'AH'), ('ee?', 'EH'), ('i', 'IH'), ('oo?', 'OW'), ('u', 'UW')],
    'la': [('ae|oe', 'AY'), ('au', 'AW'), ('ch', 'K'), ('ph', 'F'), ('th', 'T'), ('qu', 'K W'), ('gu(?=[aei])', 'G W'), ('v', 'W'), ('j', 'Y'), ('^i(?=[aeou])', 'Y'), ('h', 'HH'),
           ('a', 'AA'), ('e', 'EH'), ('[iy]', 'IY'), ('o', 'OW'), ('u', 'UW')],
    'pt': [('ção', 'S AW'), ('ão|am$', 'AW'), ('õe', 'OY'), ('ch', 'SH'), ('lh', 'L Y'), ('nh', 'N Y'), ('qu(?=[eié])', 'K'), ('gu(?=[eié])', 'G'), ('c(?=[eiéê])|ç', 'S'), ('g(?=[eiéê])|j', 'ZH'),
           ('h', ''), ('(?<=[aeiou])s(?=[aeiou])', 'Z'), ('ou', 'OW'), ('ei', 'EY'), ('o$', 'UW'), ('e$', 'IY'), ('[aáâãà]', 'AA'), ('[eéê]', 'EH'), ('[ií]', 'IY'), ('[oóôõ]', 'OW'), ('[uú]', 'UW')],
}
RULES = {k: [(re.compile(p), v.split()) for p, v in rs] for k, rs in RULES.items()}
WORDS = {
    'fr': {'et': 'EY', 'est': 'EH', 'les': 'L EY', 'des': 'D EY', 'mes': 'M EY', 'ses': 'S EY', 'tes': 'T EY', 'ces': 'S EY', 'le': 'L AH', 'de': 'D AH', 'ne': 'N AH', 'je': 'ZH AH', 'me': 'M AH',
           'te': 'T AH', 'se': 'S AH', 'ce': 'S AH', 'que': 'K AH', 'un': 'AH', 'une': 'UW N', 'en': 'AA', 'on': 'AO', 'oui': 'W IY', 'monsieur': 'M AH S Y ER', 'femme': 'F AA M', 'fils': 'F IY S',
           'plus': 'P L UW', 'tout': 'T UW', 'tous': 'T UW', 'avec': 'AA V EH K', 'six': 'S IY S', 'dix': 'D IY S', 'sept': 'S EH T', 'huit': 'W IY T', 'es': 'EH', 'eu': 'UW', 'ils': 'IY L', 'elle': 'EH L',
           'elles': 'EH L', 'ville': 'V IY L', 'mille': 'M IY L', 'fille': 'F IY Y', 'pays': 'P EY IY', 'ai': 'EY', 'y': 'IY', 'a': 'AA', 'à': 'AA', 'cœur': 'K ER R', 'coeur': 'K ER R', 'sœur': 'S ER R',
           'soeur': 'S ER R', 'oeil': 'ER Y', 'œil': 'ER Y', 'yeux': 'Y ER', 'mer': 'M EH R', 'fer': 'F EH R', 'hier': 'Y EH R', 'cher': 'SH EH R', 'hiver': 'IY V EH R', 'bus': 'B UW S', 'sens': 'S AA S',
           'ours': 'UW R S', 'net': 'N EH T', 'sud': 'S UW D', 'ouest': 'W EH S T', 'donc': 'D AO K', 'quand': 'K AA', 'temps': 'T AA', 'gens': 'ZH AA', 'cent': 'S AA', 'vent': 'V AA', 'souvent': 'S UW V AA', 'argent': 'AA R ZH AA', 'client': 'K L IY AA', 'patient': 'P AA S Y AA', 'parent': 'P AA R AA',
           'comment': 'K OW M AA', 'moment': 'M OW M AA', 'vraiment': 'V R EH M AA', 'seulement': 'S ER L M AA', 'maintenant': 'M EH T N AA', 'tranquille': 'T R AA K IY L', 'examen': 'EH G Z AA M EH',
           'mars': 'M AA R S', 'hélas': 'EY L AA S', 'jadis': 'ZH AA D IY S', 'août': 'UW', 'oeuf': 'ER F', 'œuf': 'ER F', 'clef': 'K L EY'},
    'de': {'ich': 'IH SH', 'nicht': 'N IH SH T', 'und': 'UH N T', 'ist': 'IH S T', 'das': 'D AA S', 'der': 'D EH R', 'die': 'D IY', 'ein': 'AY N', 'von': 'F AO N', 'wir': 'V IY R', 'ja': 'Y AA'},
    'es': {'y': 'IY', 'o': 'OW', 'a': 'AA', 'que': 'K EH', 'muy': 'M W IY'},
    'it': {'e': 'EH', 'è': 'EH', 'gli': 'L Y IY', 'che': 'K EH', 'chi': 'K IY'},
    'la': {'et': 'EH T', 'est': 'EH S T', 'in': 'IH N', 'non': 'N OW N'},
}
NAMES = {'french': 'fr', 'francais': 'fr', 'spanish': 'es', 'espanol': 'es', 'italian': 'it', 'italiano': 'it', 'german': 'de', 'deutsch': 'de', 'latin': 'la', 'portuguese': 'pt', 'english': 'en'}


def code(lang):
    l = (lang or 'en').lower().replace('_', '-')
    return NAMES.get(l, l.split('-')[0])


def supported(lang): return code(lang) in RULES


def _plain(s): return ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c))


def pronounce(word, lang):
    """-> [ARPAbet] or None when the language has no rules."""
    L = code(lang)
    if L not in RULES: return None
    w = unicodedata.normalize('NFC', word.lower().replace('’', "'"))
    out = []
    for part in re.split(r"['\-\s]+", w):
        part = ''.join(c for c in part if c.isalpha())
        if not part: continue
        if part in WORDS.get(L, {}): out += WORDS[L][part].split(); continue
        if L == 'la': part = _plain(part).replace('æ', 'ae').replace('œ', 'oe')
        if len(part) == 1 and part in C: out += C[part].split(); continue
        part = re.sub(r'([bcdfglmnprstvz])\1', r'\1', part) if L != 'es' else re.sub(r'([bcdfmnprst])\1', r'\1', part)
        i, ph = 0, []
        while i < len(part):
            for rx, v in RULES[L]:
                m = rx.match(part, i)
                if m and m.end() > i:
                    # keep the only vowel of a short French word
                    if L == 'fr' and not v and not any(p[-1] not in 'BCDFGHJKLMNPRSTVWYZ' or len(p) == 2 and p[0] in 'AEIOU' for p in ph) and part[i] in V: continue
                    ph += v; i = m.end(); break
            else:
                c = _plain(part[i])[:1]
                ph += C[c].split() if c in C else ['HH'] if c == 'h' else []
                i += 1
        out += ph
    vow = [i for i, p in enumerate(out) if p[0] in 'AEIOU']
    if not out: return None
    if not vow: out.append('AH'); vow = [len(out) - 1]
    k = vow[-1] if L == 'fr' else vow[0] if L == 'de' else vow[-2] if len(vow) > 1 else vow[0]
    if L in ('es', 'it', 'pt') and len(vow) > 1:
        groups = [m.group() for m in re.finditer(f'[{V}]+', w)]
        acc = next((i for i, g in enumerate(groups) if re.search('[áéíóúàèìòùâêô]', g)), None)
        if acc is not None and len(groups) == len(vow): k = vow[acc]
        elif acc is None and L != 'it' and w[-1:] not in 'aeiouns' + ('m' if L == 'pt' else ''): k = vow[-1]
    return [p + ('1' if i == k else '0') if i in vow else p for i, p in enumerate(out)]


# Function words and common vocabulary that mark a language.
MARK = {k: set(v.split()) for k, v in {
    'fr': """le la les des du un une est et que qui dans pour pas sur avec je tu il elle nous vous ils elles mais ou où ce cette ces mon ma mes ton ta tes ses sa son leur leurs au aux ne plus
        très être avoir fait faire suis es sommes sont était étaient été avait ont peut peuvent c'est j'ai qu'il n'est cœur coeur raison raisons rien tout tous toute bien merci bonjour oui
        monsieur madame mademoiselle voilà déjà toujours jamais chez sans sous entre après avant comme quand pourquoi comment beaucoup peu aussi alors donc selon depuis pendant notre votre
        nos vos cet celui celle ceux dont chaque quelques plusieurs autre autres même encore ici là sera serait homme femme jour temps vie monde maison eau pays ville guerre roi dieu ami
        amour mort nuit chose choses fois année années siècle siècles deux trois quatre cinq""",
    'es': """el los las un una es y que en por para con pero como más muy yo tú usted nosotros ellos está estoy son fue ser estar tiene tengo hay donde cuando porque también siempre nunca
        nada todo toda todos gracias señor señora amigo hola bueno buenos días noche vida mundo hombre mujer sabe burro viejo caballo corazón tiempo ahora aquí del al lo le les se su sus mi
        mis nos este esta estos estas ese esa eso entre sobre hasta desde durante según sin tras cada otro otra otros algunos fueron era eran estaba estaban sido han ha había puede pueden
        podría hace hacer años año día casa ciudad país gente parte forma manera lugar después antes luego qué cómo cuál quien quienes dos tres cuatro cinco gran grande nuevo nueva primer""",
    'it': """il lo gli le un una è e che di del della dello dei delle degli nel nella nei negli per con non ma come più molto io tu lui lei noi voi sono sei siamo era erano essere avere
        questo questa questi queste quello quella quelli anche sempre mai niente tutto tutti grazie signore buongiorno ciao perché quando dove vita mondo uomo donna cuore tempo adesso qui
        dolce mezzo alla alle allo agli ai dal dalla dai sul sulla sui tra fra altro altra altri altre suo sua suoi sue loro mio mia nostro nostra ogni alcuni alcune stato stata stati sarà
        ha hanno aveva avevano può possono fatto fare dopo prima durante secondo senza sotto sopra anni anno giorno casa città paese parte due tre quattro cinque grande nuovo""",
    'de': """der die das den dem des ein eine einen einem einer eines ist sind war waren wurde wurden und oder aber nicht ich du er sie wir ihr es mit von zu auf für aus bei nach über unter
        auch noch nur schon sehr wie was wer wenn dass weil kein keine haben habe hat hatte hatten bin bist wird werden kann können könnte muss müssen sollte weiß alles nichts immer nie
        danke bitte herr frau leben welt mensch herz zeit jetzt hier im am zum zur vom beim ins an um durch gegen ohne während wegen zwischen vor hinter neben seit bis als ob sondern denn
        doch dann da dort diese dieser dieses diesen diesem jede jeder jeden jedes alle allen einige mehrere andere anderen seine seiner seinen ihre ihrer ihren mein meine unser unsere
        gibt gab geht kommt sagte zwei drei vier fünf erste ersten große großen neue neuen jahr jahre jahren tag stadt land haus""",
    'la': """et in est non ad cum quod qui quae sed ut per ex ab de sub sine pro sunt esse erat erant erit fuit fuisse esset sit sint sumus estis omnia omnibus nihil semper numquam ego nos
        vos mihi tibi hoc haec hic ille illa ipse atque aut enim ergo igitur etiam tamen sicut vita vitam mors amor deus dei homo homines hominum mundi mundus tempus carpe diem flagrante
        delicto vox populi populus alea iacta memento mori cogito sum veni vidi vici fiat lux veritas veritatem vovere impendere vero honesto virum bonum deterret rerum res ratio regum
        ultima animus anima animam corpus terra terrae caelum lucem tenebris pax bellum fides spes caritas sapientia scientia virtus fortuna gloria imperium senatus rex regis lex legis nunc
        tunc olim saepe ubi unde quo qua quam quis quid quia quoniam dum donec ante post inter contra apud propter nisi si ne nec neque vel velut quasi magis minus maxime valde satis iam
        adhuc iterum unus duo tres primus magnus magna magnum parvus bonus bona malus mala malum novus nova meus mea meum tuus tua tuum suus sua suum noster nostra habet habent habere facit
        facere fecit dicit dixit videt videre scio scit nescio volo vult potest possum possunt debet oportet licet experientia docet""",
    'pt': """uma é não nas dos das pelo pela pelos pelas muito você ele ela nós são foi estão está também obrigado obrigada coração então isto isso aquilo seu sua seus suas meu minha nosso
        nossa quando onde porque sempre nunca ainda depois antes agora aqui tudo nada coisa pessoas""",
}.items()}
EN = set("the and of to is are was were be been it that this these those with for from have has had you your we our they their he she his her my not but what which who will would can could should there here when where why how all any some into about than then them him its i'm don't it's".split())
SPELL = {'fr': r'[èêëîïûùœçé]|eau|oux|oir$|ais$|aient', 'es': r'ñ|ción|[áíóú]', 'it': r'zione|gli|cch|[ìòù]$', 'de': r'[äöüß]|sch|tz|ung$|keit|heit', 'la': r'(ibus|orum|arum|um|ae|que|tur|ntur)$', 'pt': r'[ãõ]|ção|lh|nh'}
# Marker words that also turn up in English count for little.
SHARED = set("""a i me on son ma mi la le lo die den man was war will am an in is as at so no do to per pro de ex ad cum sub sine non est et si ne res pax lux duo sum sit come con sin era
    se su un da due fare o e y al es plus pas ces sous entre gens eau roi ami mort hic sic vel post ante inter contra circa dum quo qua rex lex dos ha er um vor bis da im ab ad nos don""".split())
ELIDE = {'l', 'd', 'j', 'qu', 'n', 's', 'c', 'm', 't', 'dell', 'un', 'nell', 'all', 'dall', 'sull', 'quest'}


def detect(text, known):
    """Language of a clause, or None for English. `known(word)` says whether a word is ordinary English."""
    toks = re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?", text.lower().replace('’', "'"))
    if len(toks) < 2 or sum(t in EN for t in toks) > len(toks) * 0.15: return None
    odd = sum(1 for t in toks if not known(_plain(t)) or _plain(t) != t)
    best, bs = None, 0
    for L, M in MARK.items():
        strong = weak = 0
        for t in toks:
            if t in M or (L in ('fr', 'it') and "'" in t and t.split("'")[0] in ELIDE and len(t.split("'")[1]) > 2):
                if t in SHARED: weak += 1
                else: strong += 1
        sp = sum(1 for t in toks if re.search(SPELL[L], t) and not known(t))
        s = strong + 0.4 * weak + 0.5 * sp
        if not strong or strong + weak < max(2, len(toks) * 0.2) or s <= bs: continue
        # the English dictionary holds many foreign names, so a clause made mostly of markers needs no unknown word
        if odd >= max(1, len(toks) * 0.15) or (strong >= 2 and strong + weak >= len(toks) * 0.6): best, bs = L, s
    return best if bs >= 1.8 else None


def split(text):
    """Clauses of a line, each keeping its trailing punctuation."""
    return [c for c in re.findall(r'[^.!?;:—–"“”«»()\[\]]*(?:[.!?;:—–"“”«»()\[\]]+\s*|$)', text or '') if c]
