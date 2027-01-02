"""Turns exported dialogue into directed recording jobs for Fish Audio Drama 3.

  python direct.py LINES QUEUE [--only chapter ...] [--show N] [--dry]

LINES holds <chapter>.json files written by tools/lines.mjs. Each line's job id hashes its
speaker, words and direction, so an edited line is recorded again and nothing else is.
New jobs are written to QUEUE/jobs/m-<NN>-<chapter>-<n>.json; QUEUE/index.json maps lines to jobs.
"""
import glob, hashlib, json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'kit')]
from cast import CAST, ALIAS, LEADS, FEATURED
from moods import MOODS, RAW, PLAIN, STRONG, TEMPER, TEMPER_NARR, BREATHY, TYPICAL
from speak import speak, tidy, calm, stutters, unstutter

CHAPTERS = ('prologue honeymoon homecoming invitation journey arrival dinner godmother deal poison-apple diary ambush teardrop morning factory heist potion '
            'handsome impostor eavesdrop red-carpet knights tea jailbreak mongo siege showdown midnight fiesta barks').split()

# Game mood -> performed mood.
BASE = dict(neutral='tell', calm='calm', warm='warm', tender='tender', cheerful='cheery', excited='excited', amused='joke', joking='joke', smug='smug', sly='sly',
            sarcastic='sarcastic', flirty='flirt', grandiose='pompous', triumphant='triumph', singing='sing', annoyed='annoyed', angry='angry', furious='fury',
            shouting='shout', menacing='menace', cold='cold', commanding='command', determined='resolve', urgent='urgent', afraid='fear', panicked='panic',
            anxious='nervous', desperate='desperate', pleading='plead', sad='sad', grieving='grief', weary='weary', embarrassed='sheepish', pained='pain',
            surprised='surprise', awed='awe', confused='baffled', disgusted='disgust', bored='bored', whisper='whisper')

# Words in a writer's note that point at a more exact performance: (pattern, mood, game moods it may replace or None for any).
REFINE = [
    (r'deadpan|dead-pan|bone[- ]dry|perfectly flat|straight[- ]face|\bflat\b|monotone|toneless', 'deadpan', 'neutral calm sarcastic annoyed bored amused confused joking cold weary smug'),
    (r'relie(f|ved)', 'relief', 'embarrassed calm warm cheerful tender surprised weary amused anxious triumphant'),
    (r'indignan|outrag|offended|scandali|affront|how dare', 'indignant', 'annoyed angry surprised disgusted shouting confused'),
    (r'fluster|stammer|stutter|splutter|babbl|fumbl', 'flustered', 'anxious embarrassed confused afraid desperate surprised'),
    (r'guilt|ashamed|remorse|contrit', 'guilt', 'sad embarrassed anxious weary tender calm'),
    (r'bitter|resent', 'bitter', 'annoyed angry sad sarcastic cold weary'),
    (r'sullen|sulk', 'gloom', 'sad weary bored'),
    (r'contempt|scorn|sneer|disdain|condescend|snooty|snobb|dismissive|withering', 'scorn', 'sarcastic cold disgusted annoyed smug amused'),
    (r'whin|petulan|pout', 'whine', 'annoyed bored weary pleading sad desperate anxious'),
    (r'\bhope', 'hope', 'warm cheerful calm tender embarrassed anxious amused neutral awed confused'),
    (r'sincere|earnest|heartfelt|from the heart|honest', 'sincere', 'warm calm neutral cheerful determined tender'),
    (r'curious|intrigu|inquisitive', 'curious', 'neutral calm confused warm cheerful surprised'),
    (r'suspicio|skeptic|sceptic|doubt|wary|dubious', 'doubt', 'neutral calm confused annoyed cold sarcastic'),
    (r'thoughtful|musing|ponder|reflective|wistful', 'think', 'neutral calm warm'),
    (r'\bepic\b|heroic|majestic|sweeping|ceremonial|noble', 'epic', 'grandiose determined awed commanding'),
    (r'dread|ominous|forebod', 'dread', 'menacing afraid anxious sad cold calm'),
    (r'grave|solemn|grim|somber|sombre', 'grim', 'sad calm cold determined disgusted neutral weary'),
    (r'shock|aghast|stunned|horrified|appalled|startled|alarm', 'shock', 'surprised confused disgusted afraid'),
    (r'breezy|offhand|off-hand|nonchalan|casual|airy|tossed off|shrugg', 'breezy', 'neutral calm cheerful smug joking amused determined'),
    (r'polite|courteous|gracious|formal', 'polite', 'neutral calm warm cheerful'),
    (r'bluff|cover[- ]up|lying|evasive|making it up|improvis', 'bluff', 'anxious embarrassed smug cheerful calm neutral'),
    (r'manic|frenzied|unhinged|giddy', 'manic', 'excited cheerful triumphant singing sarcastic'),
    (r'hysteric|frantic', 'hysterical', 'panicked desperate anxious'),
    (r'overjoyed|ecstatic|elated|joyful|jubilant|delight', 'joy', 'cheerful excited triumphant'),
    (r'\btense|on edge|strained', 'tense', 'anxious calm urgent neutral'),
    (r'glum|gloom|morose|miserable', 'gloom', 'sad weary bored annoyed'),
    (r'explain|matter[- ]of[- ]fact|informative|businesslike|brisk', 'explain', 'neutral calm'),
    (r'\bdry\b|drier|\bwry|ironic|smug|silky|sardonic|knowing', 'wry', 'sarcastic amused neutral calm smug annoyed'),
    (r'innocen|quietly proud', 'sincere', 'sly smug'),
    (r'menac|threat', 'menace', 'bored annoyed sly'),
    (r'outrag', 'indignant', 'afraid'),
    (r'innocen|overdoing', 'bluff', 'shouting'),
]
# Words that already carry a mood, so the stock wording need not be added.
CUES = dict(tell='', calm='calm steady sooth serene compos patient reassur measured gentle', warm='warm kind fond friendl gracious encourag reassur gentle', tender='tender gentle soft loving fond affection doting intimate',
            cheery='cheer bright happy sunny perky chipp chirp merry upbeat jolly pleasant', excited='excit eager thrill enthus glee bounc', joy='joy delight elat ecstatic overjoy',
            wry='wry dry drier amus iron', joke='jok teas play laugh chuckl giggl amus cheek comic', smug='smug gloat cocky boast self-satisf puffed vain', sly='sly schem conspirat knowing cunning mischiev insinuat',
            sarcastic='sarcas mock snide sardonic iron', flirt='flirt seduc suave charming smooth purr', pompous='pomp grand grandiose proclaim bombast', epic='epic heroic majestic sweep ceremon',
            triumph='triumph victor exult vindicat', sing='sing song sung chant croon belt ballad opera melodic warbl', annoyed='annoy irrit exasperat impatien grumbl fed', indignant='indignan outrag offend scandali',
            angry='angr rage fury furious', fury='furi fury rage livid', shout='shout yell bellow roar scream shriek holler', menace='menac threat sinister danger lethal', cold='cold icy ice chill frigid',
            command='command order authorit bark', resolve='determin resol firm steel', urgent='urgen hurr press frantic', fear='fear fright scar afraid terrif trembl', panic='panic', nervous='nervous anxious uneasy worr fret',
            desperate='desperat frantic', plead='plead beg implor', sad='sad sorrow hurt heartbroken melanchol dejected', grief='grie heartbroken devastat sob weep mourn', weary='wear tired exhaust drain',
            sheepish='embarrass sheepish awkward mortif shy bashful', pain='pain hurt winc groan agony', surprise='surpris astonish amaz', shock='shock aghast stunn horrif appal startl alarm', awe='awe wonder marvel starstruck reveren',
            baffled='confus baffl puzzl bewilder', disgust='disgust revolt repuls sicken queasy squeam gross', bored='bored unimpress tedio', whisper='whisper hush', deadpan='deadpan flat dry monotone',
            relief='relie', flustered='fluster stammer stutter splutter', guilt='guilt asham remorse regret', bitter='bitter resent sullen sulk', scorn='contempt scorn sneer disdain condescend snoot dismiss',
            whine='whin petulan pout', hope='hope optimis', sincere='sincere earnest heartfelt', curious='curio intrigu', doubt='suspicio skepti scepti doubt wary dubious', think='thought musing ponder reflect wistful',
            dread='dread ominous forebod', grim='grave solemn grim somb', breezy='breezy offhand off-hand nonchalan casual airy', polite='polite courteous gracious formal', bluff='bluff lying evasive cover',
            manic='manic frenz giddy unhinged', hysterical='hysteric frantic', tense='tense strained edge', gloom='glum gloom morose miserab', explain='explain matter-of-fact brisk businesslike')

# Delivery modifiers found in a note: name -> (pattern, words, feeling shift, pace, dB, semitones)
MODS = {
    'whisper': (r'(?<!a )(?<!at a )whisper(?!ed secret)|hissed|stage[- ]whisper', 'hushed whisper', 'hush1.2 aro-.4', 1.0, -3.5, 0),
    'soft': (r'\bsoft(ly|er)?\b|quiet|hush|murmur|mutter|mumbl|under (his|her|their|my|one\'s) breath|\bfaint\b|barely audible|intimate|gentl|lower(ing|s)? (his|her|their|the)? ?voice|confidential|aside|to (him|her|it|them)sel', 'softly', 'aro-.5 soft.5', 0.98, -2, -0.5),
    'loud': (r'\bloud|boom|bellow|holler|calling (out|from|across|up|down)|\bcall(ing)?\b(?! (it|off))|over the (noise|crowd|furnace|music|din|alarm)|full[- ]throat', 'loudly', 'aro.7 dom.4', 1.0, 2, 1.5),
    'shout': (r'shout|yell|scream|shriek|\broar|bellow|holler|wail|battle cry|\bhowl', 'shouting', 'aro1 soft-.5', 1.02, 2.5, 3),
    'fast': (r'\bfast|quick|rapid|rapid[- ]fire|hurr|rush|rattl|brisk|gabbl|tumbl|patter|breathless rush|speeding|accelerat|top speed|at speed', 'quickly', 'tempo.8', 1.1, 0, 0.5),
    'slow': (r'\bslow|unhurried|deliberate|measured|drawn[- ]out|linger|languid|each word|every word|dragging|savo(u)?r', 'slowly', 'tempo-.8', 0.9, 0, 0),
    'breath': (r'breathless|winded|panting|out of breath|puffing|gasping|after a (run|chase|hug)', 'breathless', 'breath1', 1.0, -0.5, 0.5),
    'low': (r'\blow\b|deeper|\bdeep\b(?! (breath|content|sigh|down))|gravel|growl|\brumbl|drop(ping)? (low|the voice)', 'low voice', 'dom.3', 0.98, 0, -1.5),
    'high': (r'squeak|shrill|high[- ]pitched|\bhigh\b(?![- ](class|society|energy|stakes|spirits))|falsetto|octave|strangled|squeal|squawk', 'high and tight', '', 1.0, 0, 3),
    'teeth': (r'(gritted|clenched) teeth|through (his|her|their) teeth|fixed smile|frozen grin|forced smile|through a smile', 'through gritted teeth', 'tens.6 irrit.4', 0.97, 0, 0),
    'mouthful': (r'mouth (half )?full|mouthful|chewing|with food|through (gravy|food)|munching', 'talking with a mouth full of food', '', 0.95, 0, 0),
    'cry': (r'\bsob(?! story)|\bsobs\b|\bcrying|tearful|\bin tears|weeping|sniffl|voice (breaking|cracking|catching)(?! into (gigg|laugh))|choked up|holding back tears', 'voice breaking, close to tears', 'sad.8 vuln.8 distress.6', 0.95, -0.5, 1),
    'shaky': (r'trembl|shak(y|ing)|quaver|shiver|stammer|falter', 'voice shaking', 'fear.5 hes.5', 1.0, 0, 0.5),
    'laughing': (r'laughing|chuckling|giggling|cackling|through (a )?laugh|half[- ]laugh|barely holding in a laugh|trying not to laugh', 'laughing', 'hum.8', 1.0, 0.5, 1),
    'mock': (r'imitat|impression|mimic|mocking (his|her|their)? ?voice|putting on a|fake (posh|accent|scottish)|parody|baby talk|overact', 'mocking imitation', 'tease.8', 1.0, 0, 2),
    'story': (r'narrat|storybook|story[- ]tell|voice[- ]?over|reading (aloud|grandly|from)', 'storybook narration', '', 0.97, 0, 0),
    'dreamy': (r'dream|dazed|swoon|starry|entranced|spellbound|drowsy|sleep(?!less)|besotted|smitten', 'dreamily', 'awe.6 aro-.3', 0.93, -0.5, 0),
    'drunk': (r'drunk|tipsy|slurr|dizzy|woozy', 'slurred and woozy', 'dflu.6', 0.93, 0, 0),
}
# Vocal events: (pattern in the note, tag)
EVENTS = [(r'\bsigh|exhal|relieved breath', 'sighs'), (r'belly laugh|hearty laugh|big laugh|loud laugh|cackle[s]?\b|guffaw[s]?\b|\blaughs?\b(?! (dying|dies))|bursts? (out )?laughing', 'laughs'),
          (r'chuckle[sd]?\b|giggle[sd]?\b|snicker[s]?\b|titter[s]?\b|small .*laugh|weak laugh|nervous laugh|forced laugh|fake laugh|apologetic laugh|tinkly laugh|little laugh', 'chuckles'),
          (r'\bgasp(s|ed)?\b', 'gasps'), (r'\bgroan(s|ed)?\b', 'groans'), (r'clear(s|ing)? (his |her |their |the )?throat|throat[- ]clear', 'clears throat'), (r'\bcough(s|ing)?\b(?! up)|choking|\bchoke\b|\bgag', 'coughs'),
          (r'\bsniff(?!y)|sniffle', 'sniffs'), (r'\byawn(s|ing)?\b', 'yawns'), (r'\bscoff(s|ed)?\b|\bsnort(s)?\b|\bhuff(s)?\b', 'scoffs'), (r'\bgulp|swallow(s|ing)?\b', 'gulps'), (r'\bsob(s|bing)?\b(?! story)', 'sobs'),
          (r'inhale|deep breath|takes a breath|(nervous|sharp|a) breath\b', 'inhales'), (r'\bgrunt', 'grunts'), (r'\bwhimper', 'whimpers')]
MOVE_EVENT = {'laugh': 'laughs', 'sigh': 'sighs', 'gasp': 'gasps', 'cough': 'coughs', 'yawn': 'yawns', 'sniff': 'sniffs'}
# Interjections that already voice an event.
VOICED = {'laughs': r'\b(ha|hah|haha|haw|heh|hee)\b', 'chuckles': r'\b(ha|heh|hehe|hee)\b', 'sighs': r'\b(ah+|ha+h|whew|phew|sigh)\b', 'gasps': r'\b(oh|ah|gasp)\b', 'clears throat': r'ahem',
          'groans': r'\b(ugh|urgh|argh|oh+|ughh|aw+)\b', 'scoffs': r'\b(hmph|pff+t?|tch|ha|heh|pah|bah)\b', 'coughs': r'ahem|cough|\bh+r+k\b|\bhack\b', 'sobs': r'\b(boo+ ?hoo+|wa+h+)\b', 'grunts': r'\b(oof|ugh|hngh|unh)\b', 'gulps': r'gulp', 'yawns': r'\b(yawn|aah+)\b', 'inhales': r'\bah+\b'}

QUOTE = r'["“”]([^"“”]{1,40})["“”]|(?<![A-Za-z])[\'‘]([^\'’]{2,40}?)[\'’](?![A-Za-z])'
NOISE_CLAUSE = re.compile(r'^(an? )?(original (tune|melody|song|lyrics?|chant|words|verse|rhyme)|no (real|borrowed)|not the (real|film)|keep (his|her|their|the) voice|same voice|in unison|together with|part of one|continuing the sentence|picking up the cut|'
                          r'(about to be |that gets )?cut off|(sprawled|slumped|sitting|standing|riding|lying|kneeling|clinging|hanging|dangling|sliding|swinging|leaping|diving|striding|charging|storming|edging|scrambling|running|climbing|twisting|falling to|dropping in|being hauled|alone with|after a sip|eyes closed|mid-\w+)\b|the very first time|the reveal$|(a |one )?(short |brief |long |slight |small |comic )?(beat|pause)( of \w+)?$|after a (long |short |brief )?(beat|pause|tense pause)$|'
                          r'(he|she|they) (is|are) speaking|the narrator is|so keep|overlapping)', re.I)
STAGE = re.compile(r'\b(gestur\w*|pointing|arms (raised|crossed|folded)|hand (to|on)|looking (at|up|down|around)|not looking|staring|glanc\w*|nudg\w*|patting|rubbing|tugging|offering|ushering|backing (away|off)|stepping|leaning (in|closer)|'
                   r'waving|jabbing|rolling up|cracking knuckles|fixing (his|her)|flicking dust|straightening|slamming|flinging|rising from|already (packing|backing|turning|back)|darting|turning (to|away|toward)|steering|chin up|head out|winding up|stretching out|crouching|stomping|scurrying|trotting|walking|'
                   r'holding (up|out)|lifting|setting the|picking over|tossing the|swishing|elbowing|throwing up|avoiding|eyes still|never looks|squinting|eyeing|peering|scanning|approaching|catching up|fleeing|retreating|running out|mid-prance|popping in|'
                   r'after (bonking|checking|a blank)|at the (door|window|piano|cauldron)|through (a speaker|glass|the door)|in the background|from the (sidelines|door|pavement|coach|top|carriage|shadows|balcony)|'
                   r'while (dangling|swinging|running|dodging|talking)|from (inside|behind|a distance|afar|another)|at a nearby|rain drumming|under the moon|echoing off|that stops the music|across the square)\b', re.I)


def key(ch, l):
    """Content hash of everything that shapes a performance."""
    parts = [l['who'], l['text'], l.get('mood', ''), f"{float(l.get('power', 0.6)):.2f}", l.get('dir', ''), l.get('say', ''), l.get('name', ''), str(l.get('actor', '')), l.get('move', '') if l.get('move') in MOVE_EVENT else '']
    return hashlib.sha1('\x1f'.join(parts).encode()).hexdigest()[:12]


def cast_for(ch, l):
    """-> (voice, treatment, manner)"""
    who, tag = l['who'], f"{l.get('name', '')} {l.get('actor', '')}".lower()
    d = (l.get('dir') or '').lower()
    if who == 'frog':
        lady = re.search(r'lady|miss|mrs|madam|girl|female|dame', tag) or (ch == 'poison-apple' and 'harold' not in tag and 'king' not in tag)
        return ('frogwife', 'frog', 'husky and flirtatious') if lady else ALIAS['frog']
    if who in ('kid', 'tiny'):
        girl = re.search(r'gretel|girl|thumbelina|daughter|sister|she\b', tag)
        return (('girl' if girl else 'boy'), '', '') if who == 'kid' else (('toy' if girl else 'elf'), 'mouse', 'tiny and polite')
    if who in ('guard', 'guard2') and re.search(r'captain|commander|chief|sergeant', tag): return 'captain', '', CAST['captain']['manner']
    if who == 'pig' and re.search(r'dieter|heim', tag): return 'pig2', 'pig', CAST['pig2']['manner']
    if who == 'herald' and re.search(r'announcer|master of ceremonies|emcee', tag): return 'announcer', '', CAST['announcer']['manner']
    if who == 'narrator' and (ch == 'knights' or re.search(r'\btv\b|television|cop show|reality|announcer', tag + ' ' + d)): return 'tvhost', '', CAST['tvhost']['manner']
    if who == 'announcer' and (ch in ('knights', 'red-carpet') or re.search(r'\btv\b|television', tag)): return 'tvhost', '', CAST['tvhost']['manner']
    if who == 'furniture' and (l.get('mood') == 'singing' or re.search(r'chorus|chirp|choir|backup|mirror|wardrobe|dresser', d + tag)) and ch != 'impostor': return 'chorus', 'chorus', 'chirpy chorus'
    if re.search(r'\b(doves?|birds?|pigeons?)\b(?! keeper)', tag) and who not in ('man', 'woman', 'servant'): return ALIAS['dove']
    if who == 'elf' and re.search(r'\b(she|her|woman|female|girl)\b', tag): return 'maiden2', 'elf', 'chirpy'
    if who in ALIAS: return ALIAS[who]
    if who in CAST: return who, CAST[who]['fx'], CAST[who]['manner']
    return 'man', '', ''


def quotes(s): return [a or b for a, b in re.findall(QUOTE, s)]


def clauses(d):
    d = re.sub(r'\([^)]*\)', ' ', d)
    return [c.strip(' .!;,:') for c in re.split(r'[;.](?:\s|$)|,\s|\s—\s|\s-\s|:\s', d) if c and c.strip(' .!;,:')]


def clean(c):
    """A clause fit to sit inside a bracketed direction."""
    c = re.sub(r'[\[\]<>(){}"“”]', '', c)
    c = re.sub(r'\b(his|their) (own )?', 'your ', c, flags=re.I)
    c = re.sub(r'\bher (own )?(?=(voice|breath|teeth|shoulder|head|hand|hands|eyes|feet|chest|heart|throat|nose|lips|mouth|face|arms|mind|best|worst|usual|old|new|manners|composure|polish|sweetness|cool|ground|temper|patience|pride|guard|words|lines?|name)\b)', 'your ', c, flags=re.I)
    c = re.sub(r'\b(him|her|them)sel(f|ves)\b', 'yourself', c, flags=re.I)
    c = re.sub(r'^(he|she|they|it) (is|are) ', '', c, flags=re.I)
    c = re.sub(r'^(same|even|still) ', '', c, flags=re.I)
    return c.strip().lower()


def find(text, frag):
    frag = speak(frag).strip(' .,!?…')
    if not frag: return None
    return re.search(r'(?<![\w\'-])' + re.escape(frag) + r"(?:'s)?(?![\w-])", text, re.I) or (re.search(r'(?<![\w\'-])' + re.escape(frag) + r'\w{0,3}(?![\w-])', text, re.I) if len(frag) > 3 else None)


def sentences(t):
    """Split points: indices where a new sentence starts."""
    return [m.end() for m in re.finditer(r'(?:[.!?]+|\.\.\.|—)\s+(?=\S)', t)]


def frac(t, i):
    n = lambda s: len(re.sub(r'<[^>]+>|\[[^\]]+\]', '', s))
    return round(n(t[:i]) / max(1, n(t)), 3)


def parse(l, text):
    """Reads a writer's note. -> dict of what to do with the line."""
    d = re.sub(r'^(short )?(combat |battle )?bark\b[.:]?\s*', '', (l.get('dir') or '').strip(), flags=re.I)
    d = re.sub(r'^(an? )?(instant|sudden|quick|immediate|abrupt|sharp)? ?(switch|shift|snap|change|flip|pivot) (back )?(in)?to ', '', d, flags=re.I)
    low = d.lower()
    P = dict(note='', turn='', events=[], emph=[], slow=[], hush=[], beats=[], mods=[])
    if low in ('', 'placeholder', 'test'): return P
    gm = l.get('mood', 'neutral')

    # scoped directions on quoted words
    for m in re.finditer(r'([a-z\' -]{0,40}?)(?:\b(on|at|before|after|over|of|for|around)\s+)?(?:the (?:word|words|name|phrase|line)\s+)?(?:' + QUOTE + ')', d, re.I):
        lead, prep, frag = (m.group(1) or '').lower(), (m.group(2) or '').lower(), m.group(3) or m.group(4)
        hit = find(text, frag)
        if not hit: continue
        span = (hit.start(), hit.end())
        ev = next((tag for pat, tag in EVENTS if re.search(pat, lead)), None)
        if ev and prep in ('before', 'after'): P['events'].append((ev, span[0] if prep == 'before' else span[1])); continue
        if re.search(r'beat|pause|hesitat|wait|hold|stop|gap|break', lead) and prep in ('before', 'after', 'around'):
            P['beats'].append(span[0] if prep != 'after' else span[1]); continue
        if re.search(r'whisper|hush|under', lead): P['hush'].append(span)
        elif re.search(r'slow|stretch|draw|linger|savo|elongat|extend|drag|caress|drawn', lead): P['slow'].append(span)
        elif re.search(r'stress|emphasi|punch|lean|hit|land|hammer|accent|weight|bit|snap|spit|pop|push|hard|heavy|relish|chew|milk|enjoy|lift|climb|rise|rising|peak|point|dig|crisp|firm|drop|fall', lead) or prep == 'on':
            P['emph'].append(span)

    # What remains of the note once the instructions about single words are taken out.
    def strip(c):
        if not re.search(QUOTE, c): return c
        m = re.search(r'(.*?)\b(?:(?:with )?(?:an? |the )?(?:[a-z-]+ ){0,2}?)?(?:stress|emphas|punch|lean|hit|land|hammer|linger|savo|stretch|draw|slow|caress|whisper|paus|beat|lift|bounc|pout|glanc|climb|drop|ris|fall|weight|accent|relish|dwell|hold|hesitat|sniff|sigh|laugh|chuckl|gasp)\w*\b[^"“]*?(?:' + QUOTE + ')', c, re.I)
        if m:
            head = c[:m.end(1)].strip()
            if re.search(r'voice\s*$|\b(a|an|the|and|with)\s*$', head, re.I) or len(head.split()) < 1: return ''
            return head
        return '' if re.search(r'\b(on|before|after|at)\s+(the \w+ )?(?:' + QUOTE + ')', c) else re.sub(QUOTE, lambda q: q.group(1) or q.group(2), c)
    parts = re.split(r'([;,]\s*|\.\s+)', d)
    body = ''.join(strip(p) if i % 2 == 0 else p for i, p in enumerate(parts))
    body = re.sub(r'([;,.])\s*(?=[;,.])', '', body).strip(' ;,')
    body = re.sub(r'(^|[.;]\s*)original (tune|melody|song|chant|lyrics?)\b\.?', r'\1', body, flags=re.I)
    body = re.sub(r'\boriginal (?=(tune|melody|song|chant|lyrics?)\b)', '', body, flags=re.I).strip(' ;,')
    blow = body.lower()

    heard = re.sub(r'\bafter an? [a-z ]*?(burp|slurp|crash|bang|thud|scream|roar|shout)\b', '', blow)
    for name, (pat, *_r) in MODS.items():
        if re.search(pat, heard): P['mods'].append(name)
    mods = P['mods']
    if 'whisper' in mods and re.search(r'(last|final|end)[a-z ]*whisper|whisper[a-z]* (on|at|for) the (last|final|end)|drop(s|ping)? (in)?to a whisper|almost whisper|to a whisper', blow):
        mods.remove('whisper'); P['hushlast'] = True
    if 'whisper' in mods and re.search(r'above a whisper', blow): mods.remove('whisper'); mods.append('soft') if 'soft' not in mods else None
    if 'loud' in mods and re.search(r'call(ing)? soft|soft(ly)? call|quiet call|each time', blow): mods.remove('loud')
    if 'shout' in mods and re.search(r'ending in a|ends in a|into a (scream|shriek|roar)', blow): mods.remove('shout')
    if gm == 'whisper' and 'whisper' in mods: mods.remove('whisper')
    if 'whisper' in mods or gm == 'whisper': P['mods'] = mods = [m for m in mods if m not in ('soft', 'loud', 'shout')]
    if 'shout' in mods:
        if 'loud' in mods: mods.remove('loud')
        if gm in ('shouting', 'singing') or 'soft' in mods: mods.remove('shout')
    if 'fast' in mods and 'slow' in mods: mods.remove('fast'); mods.remove('slow')
    if 'soft' in mods and ('loud' in mods or gm in ('shouting', 'furious')): mods.remove('soft')
    if re.search(r'building (to|into|up)|builds? to|crescendo', blow): P['mods'] = mods = [m for m in mods if m not in ('soft', 'loud', 'slow', 'fast')]

    # a turn partway through: "X, then Y"
    first, second = body, ''
    m = None if P.get('hushlast') else re.search(r'[,;.]?\s*\b(?:and |but )?then\b[, ]+(.+)', body, re.I | re.S)
    if m and m.start() > 0: first, second = body[:m.start()], m.group(1).strip(' ,;')
    else:
        m = None if P.get('hushlast') else re.search(r'^(.*?)[,;]?\s*(?:before |until )?\b(shift|turn|switch|slid|break|melt|dissolv|giv|collaps|flipp?|pivot|sink|sank|build|end|cur|erupt|soften|harden|drop|fad)(?:s|es|e|ing|ping|ding|ning|l|ls|ling)?\s+(?:way\s+)?(?:in)?(?:to|into|in|with)\s+(?:an? |the )?(.+)', body, re.I)
        if m and len(m.group(1)) > 3 and not re.search(r'cut off|tears$', m.group(3)) and not (m.group(2).lower() in ('drop', 'turn', 'break', 'end') and not re.search(r'into|in an? |with an? |to an? ', m.group(0)[len(m.group(1)):len(m.group(1)) + 22], re.I)):
            first, second = m.group(1).strip(' ,;'), m.group(3).strip(' ,;')
            if m.group(2).lower() == 'end': P['late'] = True
            if m.group(2).lower() in ('soften', 'harden', 'melt', 'fad', 'drop'): second = {'soften': 'softer, ', 'harden': 'harder, ', 'melt': 'melting, ', 'fad': 'fading, ', 'drop': 'dropping, '}[m.group(2).lower()] + second
    if re.match(r'\s*(an? )?((short|brief|long|slight|small|comic|awkward) )?(beat|pause)\b[^,;]*$', first, re.I) and second: first, second = second, ''

    def event_in(s):
        for pat, tag in EVENTS:
            if re.search(pat, s, re.I):
                if tag == 'laughs' and re.search(r'(small|weak|nervous|forced|fake|apologetic|tinkly|little|polite|awkward|sad|soft|half|dry|short|breathless|embarrassed)[a-z ]*laugh', s, re.I): return 'chuckles'
                if tag in ('laughs', 'chuckles') and re.search(r'not (to )?laugh|holding (in|back)|without laugh|no laugh|laugh(ter)? (dying|dies|fading|stops)|stops laughing|instead of laugh', s, re.I): return None
                if tag == 'gasps' and re.search(r'gasping', s, re.I) and 'breath' in mods: return None
                return tag
        return None

    if not P['events']:
        e1, e2 = event_in(first), event_in(second) if second else None
        if not e1 and not e2 and l.get('move') in MOVE_EVENT: e1 = MOVE_EVENT[l['move']]
        cuts = sentences(text)
        if e1:
            after = re.search(r'\b(to finish|ending|ends?|finish(es|ing)?|clos(es|ing)) (with|in|on)\b[^.;]*', first, re.I)
            tail = bool((after and event_in(after.group(0))) or re.search(r'(sigh|exhale|laugh|chuckle|giggle|groan|gasp|cough|huff|sniff|snort|scoff)[a-z]*\s+(after(wards?)?\s*($|[.,;])|at the end|to finish|to close)', first, re.I))
            if re.search(r'into an? [a-z ]*(sigh|laugh|groan|chuckle|sob)', first, re.I): tail = True
            P['events'].append((e1, len(text) if tail else 0))
            if second and not e2 and len(clauses(first)) <= 1 and not re.search(r'\b(and|but)\b', first):
                first, second = second, ''  # "Throat clear, then pompous proclamation"
        if e2:
            P['events'].append((e2, cuts[0] if cuts and len(second.split()) > 3 else len(text)))
            if len(second.split()) <= 4 and ',' not in second: second = ''
    P['events'] = [(e, i) for e, i in P['events'] if not (e in VOICED and re.search(VOICED[e], text.lower()))][:1]
    retch = bool(re.search(r'\bh+u?r+r?k\b|\bretch', text.lower() + ' ' + low)) and len(text.split()) <= 5
    if is_noise(text) or retch: P['events'] = []; P['retch'] = retch

    # comic beats
    cuts = sentences(text)
    if not P['beats'] and re.search(r'\bbeat\b|\bpause|comic timing|hesitat|double[- ]take|wait for it|punch ?line|let (it|that) (land|sink)|delayed|takes a moment|hold(s)? (it|for)', low):
        if re.search(r'(before|ahead of|then) (the )?(last|final|punch|kicker|button|tag|name)|punch ?line|kicker', low) and (cuts or 'before the name' in low):
            P['beats'].append(cuts[-1] if cuts else text.rstrip('.').rfind(' ') + 1)
        elif re.search(r'(at the end|held pause at|trailing)', blow): pass
        elif re.search(r'after an? (long |short |tense )?(beat|pause)', low): pass
        elif cuts: P['beats'].append(cuts[0] if re.match(r'\s*(a )?(short |brief |long )?beat', blow) or len(cuts) == 1 else cuts[-1])
        else:
            c = [m.end() for m in re.finditer(r',\s', text)]
            if c: P['beats'].append(c[-1])
    if not P.get('retch') and not {'fast', 'shout'} & set(mods) and gm not in ('panicked', 'urgent', 'furious', 'shouting'):
        for m in re.finditer(r'\.\.\.\s*(?=\w)', text):  # written ellipses are beats too
            if not any(abs(b - m.end()) < 3 for b in P['beats']): P['beats'].append(m.end())
    if re.search(r'each word|every word|word by word|one word at a time|staccato', blow) and len(cuts) >= 2: P['beats'] = cuts[:4]
    P['beats'] = sorted(set(b for b in P['beats'] if 0 < b < len(text)))[:4]

    def condense(s, limit, keep_end=False):
        out = []
        for c in clauses(s):
            if NOISE_CLAUSE.search(c): continue
            if STAGE.search(c):
                hit = STAGE.search(c)
                c2 = re.split(r'\s(?:as|while|after|from|with|at|over|across|inside|under|behind|through|in the|that)\s', c)[0] if re.match(r'(after|at|through|in|from|while|under|across|that|rain|echoing)\b', hit.group(0), re.I) else c[:hit.start()].strip()
                c2 = re.sub(r'(^|\s+)((with|at|in|on|to|of|for|from) )?(an?|the)$', '', c2)
                c2 = re.sub(r'(^|\s+)(and|while|as|already|still|now)$', '', c2)
                adv = re.search(r'\b([a-z]+ly)$', c)
                if len(c2) < 4 or re.fullmatch(r'(an?|the) \w+', c2, re.I):
                    if adv and not STAGE.search(adv.group(1)): c2 = adv.group(1)
                    else: continue
                c = c2
            c = re.sub(r'\s(as|while) (he|she|they|it|a|an|the)\b.*', '', c, flags=re.I)
            c = re.sub(r',?\s*\bmid-\w+', '', c, flags=re.I) if not re.search(r'mid-word|mid-sentence', c) else c
            c = re.sub(r'\s+(with a megaphone|on a radio|under a hood|at a gallop|on the battlements|from the (air|counter|stage)|at the (keys|drawbridge|top of the stairs)|over the cups|down the shaft|through the barrage|to (his|her|your) friends|for the camera)$', '', c, flags=re.I)
            c = re.sub(r'\s(that gets |about to be )?cut off.*|\s(and )?an? (held |long |short )?pause.*|(?<!at),? ?(first|after|afterwards)$|\s+at first$|\s(after|before) an? [a-z ]*(pause|beat)$', '', c, flags=re.I)
            c = re.sub(r'\s+at the end$', '', c, flags=re.I) if not keep_end else c
            c = re.sub(r'\b(in unison|together) with .*', '', c, flags=re.I)
            c = re.sub(r'^(and|but|so|still|now) ', '', clean(c))
            if not c or len(c) < 3: continue
            if sum(len(x) for x in out) + len(c) > limit: break
            out.append(c)
        return ', '.join(out)
    P['note'] = condense(first, 70, True)
    P['turn'] = condense(second, 45) if second else ''
    if P['turn'] and not cuts:
        c = [m.end() for m in re.finditer(r',\s', text)]
        if c and len(text) > 30: P['at'] = c[len(c) // 2]
        else: P['note'] = (P['note'] + ', then ' + P['turn']).strip(', ')[:100]; P['turn'] = ''
    elif P['turn']:
        ell = [c for c in cuts if text[:c].rstrip().endswith('...')]
        P['at'] = cuts[-1] if P.get('late') or (len(cuts) >= 3 and re.search(r'last|final|end', second, re.I)) else ell[0] if ell else cuts[1] if len(cuts) > 1 and cuts[0] < 8 else cuts[0]
    P.pop('late', None)
    if re.search(r'(at the end|on the last|last (word|bit|line|part)|final (word|line))', low) and not P['turn'] and cuts:
        cl = [c for c in clauses(body) if re.search(r'at the end|on the last|last (word|bit|line|part)|final (word|line)', c, re.I)]
        if cl and not event_in(cl[0]):
            t2 = clean(re.sub(r'\s*(by|on|at|for|in)? ?(the )?(very )?(end|last|final)( (words|word|bit|lines?|part))?\b( is)?', ' ', cl[0], flags=re.I)).strip()
            t2 = re.sub(r'^with ', '', t2)
            if len(t2) > 3:
                P['turn'], P['at'] = t2, cuts[-1]
                P['note'] = ', '.join(x for x in P['note'].split(', ') if x != clean(cl[0]))
    if P.pop('hushlast', False):
        i = cuts[-1] if cuts else (text.rfind(' ') + 1)
        if '...' in text[:-3]: i = text.rfind('...', 0, len(text) - 3) + 3; i += len(text[i:]) - len(text[i:].lstrip())
        P['hush'].append((i, len(text.rstrip('.!?'))))
        P['note'] = ', '.join(x for x in P['note'].split(', ') if 'whisper' not in x)
    if P['events']:  # the tag carries the event; keep only its colour
        P['note'] = re.sub(r'^(after|with) an? ', '', P['note']).strip(' ,')
    # capitals inside a sentence mark stress
    if not P['emph'] and re.search(r'[a-z]{2}', l.get('say') or l['text']):
        for m in re.finditer(r"\b[A-Z][A-Z']{1,}\b", l.get('say') or l['text']):
            if m.group(0) in ('TV', 'OK', 'VIP', 'DJ'): continue
            hit = find(text, m.group(0))
            if hit and len(P['emph']) < 2 and not is_noise(m.group(0)): P['emph'].append((hit.start(), hit.end()))
    return P


def refine(gm, note):
    base = BASE.get(gm, 'tell')
    note = re.sub(r'\b(not|never|without|no|less|instead of|rather than|more than|than) (at all |being |sounding )?[a-z]+', ' ', note)
    if 'story' in note or re.search(r'narrat|storybook|storytell', note):
        if gm == 'grandiose': return 'epic'
    for pat, mood, allowed in REFINE:
        if gm in allowed.split() and re.search(pat, note): return mood
    return base


def has(note, mood): return any(re.search(r'\b' + c, note) for c in CUES.get(mood, '').split())


def mark(text, P, emph=True, events=True, turn=True, beats=True):
    """Writes tags into the line."""
    ins = []  # (pos, order, string)
    spans = []
    def add(span, tag):
        a, b = span
        if a >= b or any(a < y and x < b for x, y in spans): return
        spans.append(span); ins.append((a, 3, f'<{tag}>')); ins.append((b, 0, f'</{tag}>'))
    if emph:
        for s in P['hush'][:1]: add(s, 'whisper')
        for s in P['slow'][:1]: add(s, 'slow')
        for s in P['emph'][:2]: add(s, 'emphasis')
    inside = lambda i: any(a < i < b for a, b in spans)
    if beats:
        for b in P['beats']:
            if not inside(b): ins.append((b, 1, '[pause] ' if text[b - 1:b] == ' ' else ' [pause] '))
    if turn and P.get('turn') and not inside(P['at']): ins.append((P['at'], 2, f"[{P['turn']}] "))
    if events:
        for e, i in P['events']:
            if inside(i): continue
            ins.append((i, 2, f' [{e}]' if i >= len(text) else f'[{e}] ' if i == 0 or text[i - 1] == ' ' else f' [{e}] '))
    out = text
    for i, _, s in sorted(ins, key=lambda x: (x[0], x[1]), reverse=True): out = out[:i] + s + out[i:]
    return re.sub(r'\s+', ' ', out).strip()


def level(power):
    return 0 if power < 0.42 else 2 if power >= 0.82 else 1


def direction(mood, lv, P, manner, narr):
    M = MOODS[mood]
    stock = M['tell'][1 if lv else 0] if narr else M['say'][lv]
    note = P['note']
    if not note:
        s = stock if narr or not manner or mood not in PLAIN else f'{stock}, {manner}'
    elif has(note, mood) or mood == 'tell' or (P.get('turn') and not narr):
        s = note
    else:
        lead = LEAD.get(mood) or stock.split(',')[0]
        if mood == 'sing': lead = 'singing'
        if mood == 'joke': lead = 'amused'
        s = f'{lead}, {note}'
    if narr and 'narrat' not in s and 'story' not in s: s = 'narrating, ' + s
    for m in P['mods']:
        if m in ('whisper', 'shout') and not re.search(MODS[m][0], s): s = f'{MODS[m][1]}, {s}'
    if mood == 'sing' and not re.search(r'sing|sung|song|chant|croon|belt', s): s = 'singing, ' + s
    return s[:120].rsplit(' ', 1)[0] if len(s) > 120 else s


LEAD = {'cheery': 'cheerful', 'excited': 'excited', 'awe': 'awed', 'pompous': 'grandiose', 'sly': 'sly', 'weary': 'weary', 'baffled': 'puzzled', 'flirt': 'flirtatious',
        'smug': 'smug', 'surprise': 'surprised', 'triumph': 'triumphant', 'resolve': 'determined', 'disgust': 'disgusted', 'nervous': 'nervous', 'tender': 'tender',
        'warm': 'warmly', 'urgent': 'urgent', 'annoyed': 'annoyed', 'desperate': 'desperate', 'panic': 'panicked', 'fury': 'furious', 'wry': 'wryly', 'sheepish': 'sheepish'}


def temper_of(mood, narr): return (TEMPER_NARR if narr else TEMPER).get(mood)


def is_noise(text):
    import listen
    return not listen.words(re.sub(r'\bh[aei]+e*-yah\b', '', text, flags=re.I))


# These run hot in this cast: scale on their tempering.
COOL = dict(excited=.85, cheery=.85, panic=.88, desperate=.85, urgent=.8, indignant=.9, hysterical=.88, manic=.88, angry=.92, fury=.95, triumph=.92, command=.9, shout=.95)
HEART = {'tender', 'sad', 'grief', 'guilt', 'sincere'}
TENDER = r'sincere|vulnerab|devastat|crushed|aching|anguish|heartbroken|moved\b|through tears|catching|reproach|weight|certain|loving|humble|final|alone|confession|from the heart|admi(t|ssion)|hurt|remorse|ashamed|farewell'


def job(ch, l, refs, voice=None, salt=0, extra=''):
    v, fx, manner = cast_for(ch, l)
    v = voice or v
    C, r = CAST[v], refs.get(v, {})
    gm, power = l.get('mood', 'neutral'), float(l.get('power', 0.6))
    raw_text = l.get('say') or l['text']
    text = speak(raw_text)
    P = parse(l, text)
    narr = v == 'narrator'
    if C['hz'][0] >= 160 and C['g'] != 'f' or C['g'] == 'c': P['mods'] = [m for m in P['mods'] if m != 'high']
    if C['hz'][1] <= 125 and 'low' in P['mods'] and not re.search(r'\blow(er)?\b|deeper', P['note']): P['mods'].remove('low')
    mood = refine(gm, P['note'] or (l.get('dir') or '').lower()[:160]) if gm not in ('singing', 'whisper') else BASE[gm]
    if 'whisper' in P['mods'] and mood in ('tell', 'calm', 'resolve', 'firm', 'explain'): mood = 'whisper'; P['mods'].remove('whisper')
    M = MOODS[mood]; lv = level(power)
    k = round(max(0.6, min(1.35, 0.45 + power * 0.95)), 2) * (0.8 if narr else 1)
    k = round(k, 2)
    words = len(text.split())
    jid = key(ch, l) + extra
    seed = zlib.crc32(jid.encode()) % 900000 + salt * 1000

    feel = dict(M['feel']); pace, db, st = M['pace'], M['db'] * min(1.2, k), M['st'] * k
    for m in P['mods']:
        _, _, f, mp, mdb, mst = MODS[m]
        for a, w in re.findall(r'([a-z]+)(-?[\d.]+)', f): feel[a] = round(feel.get(a, 0) + float(w) / k, 2)
        pace *= mp; db += mdb; st += mst
    if ('whisper' in P['mods'] or 'soft' in P['mods']) and feel.get('aro', 0) > 0: feel['aro'] = round(feel['aro'] * 0.4, 2); st = min(st, 1.5)

    d1 = direction(mood, lv, P, manner, narr)
    stock = (lambda i: M['tell'][min(1, i)]) if narr else (lambda i: M['say'][max(0, min(2, i))])
    colour = ', '.join(MODS[m][1] for m in P['mods'] if m in ('whisper', 'shout', 'fast', 'slow', 'soft', 'cry', 'breath', 'mouthful', 'laughing', 'teeth'))
    if not colour and manner and mood in PLAIN and not narr: colour = manner
    with_c = lambda s: f'{s}, {colour}' if colour and colour not in s else s
    d2 = with_c(stock(lv + 1)) if lv < 2 or (P['note'] and not temper_of(mood, narr)) else with_c(stock(1 if lv == 2 else lv))
    if P['turn'] and P['note']: d2 = with_c(P['note'])
    d3 = with_c(stock(lv)); d4 = with_c(stock(0)) if 'shout' not in P['mods'] else stock(0)

    full, tagged, bare = mark(text, P), mark(text, P, events=False), mark(text, P, emph=False, events=False, turn=False, beats=False)
    cps = r.get('cps', 15.5) * C.get('pace', 1.0)
    stops = len(re.findall(r'[.!?]+(?=\s*\S)', text))
    evs = 0.8 if P['events'] else 0
    exp = (1.08 * len(text) / cps / pace + 0.22 * stops + 0.35 + 0.45 * len(P['beats']) + evs + (0.3 if stutters(text) else 0))
    noise = is_noise(text) and is_noise(l['text'])
    if noise: exp = max(exp, 0.9 + 0.08 * len(text))

    temper = (TEMPER_NARR if narr else TEMPER).get(mood)
    if temper: temper = round(min(0.95, temper + (0.08 if lv == 2 else -0.1 if lv == 0 else 0)), 2)
    if temper: temper = round(temper * COOL.get(mood, 0.95), 2)
    if 'shout' in P['mods']: temper = min(temper or 1, 0.62)
    if gm == 'shouting': temper = min(temper or 1, 0.6)
    if noise: temper = None
    if mood == 'whisper' or 'whisper' in P['mods']: temper = 0.72
    alt = re.sub(r'</?\w+>', '', mark(text, P, emph=False, events=False, turn=False))
    if temper and mood in COOL: alt = calm(alt)  # exclamation marks alone push these over the top

    def take(i, d, body, **o):
        t = {'text': f'[{d}] {body}' if d else body, 'seed': seed + i}
        mix = o.pop('mix', temper if d else None)
        if mix and mix < 0.97: t.update(mix=round(max(0.35, mix), 2), alt=alt, adj=True)
        if P['events'] and f"[{P['events'][0][0]}]" not in body: t['dry'] = True
        t.update(o); return t

    lead = v in LEADS or v in FEATURED
    bark = ch == 'barks'
    # Two readings up front for the lines a scene turns on; the rest earn a second only when the first falls short.
    comic = bool(re.search(r'\bbeat\b|punch ?line|double[- ]take|comic timing|kicker', (l.get('dir') or '').lower()))
    note = (l.get('dir') or '').lower()
    heart = v in LEADS and words > 1 and ((mood in HEART and (power >= 0.7 or (power >= 0.5 and (ch in ('tea', 'midnight') or re.search(TENDER, note)))))
                                          or (mood in ('warm', 'hope', 'resolve', 'weary', 'plead') and bool(re.search(TENDER, note))))
    action = mood in ('shout', 'urgent', 'panic', 'command', 'triumph', 'excited', 'fear') and power < 1
    big = ((lead and words > 2 and not action and (power >= 0.9 or (mood in STRONG and power >= (0.8 if mood in ('sarcastic', 'scorn', 'deadpan', 'angry', 'fury', 'menace') else 0.85)))) or (lead and action and power >= 0.9 and words > 4) or power >= 0.95 or heart
           or (bool(P['events']) and lead and power >= 0.6) or (bool(P['turn']) and lead and power >= 0.6) or mood in ('sing', 'whisper') or 'whisper' in P['mods']
           or (comic and bool(P['beats']) and lead) or noise)
    if bark: big = False
    takes = [take(0, d1, full)]
    if big:
        if mood == 'whisper' or 'whisper' in P['mods']: takes.append(take(1, d1, tagged, mix=0.5))
        elif mood == 'sing': takes.append(take(1, f"singing a catchy melody, {P['note'] or 'musical theatre'}"[:110], tagged)); takes.append(take(7, 'singing', bare))
        elif temper: takes.append(take(1, d2, tagged, mix=temper + (0.04 if mood in COOL else 0.12)))
        else: takes.append(take(1, d2 if P['note'] else d1, tagged))
    n0 = len(takes)
    takes.append(take(2, d2 if not temper else d1, tagged, **{'if': 'good'}, mix=(temper + 0.2) if temper else None))
    soft = {'text': f'[{d1}] {tagged}', 'seed': seed + 3, 'mix': round(temper * 0.65, 2) if temper else 0.6, 'alt': alt if not temper else '[calm, even and conversational] ' + calm(alt), 'if': 'soft'}
    if P['events']: soft['dry'] = True
    takes.append(soft)
    takes.append(take(4, d3, tagged, **{'if': 'bad'}, opt={'temperature': 0.9}))
    takes.append(take(5, d4, calm(bare) if temper else bare, **{'if': 'bad'}, opt={'temperature': 0.8, 'top_p': 0.85}, mix=(temper - 0.1) if temper else None))
    takes.append(take(6, '', unstutter(bare), **{'if': 'last'}, opt={'temperature': 0.8, 'top_p': 0.85}))

    want = list(dict.fromkeys([unstutter(tidy(l['text'])), unstutter(text), text]))
    if re.search(r'\brawr\b', text, re.I): want.append(re.sub(r'\brawr\b', 'raw', text, flags=re.I))
    j = dict(id=jid, ch=ch, line=l['id'], who='narr' if narr else l['who'], voice=v, mood=mood, gm=gm, k=k, want=want, words=words, exp=round(exp, 2), takes=takes, min=n0,
             dir=d1, plain=text, g=f'{v}{zlib.crc32(jid.encode()) % 6}', db=round(max(-5, min(3.5, db)), 1))
    j['own'] = bool(P['note'])
    if P['mods']: j['feel'] = feel; j['st'] = round(st, 1); j['mods'] = P['mods']
    if fx: j['fx'] = fx
    if P['events']: j.update(event=True, evs=evs)
    if P['beats']: j['pauses'] = [frac(text, b) for b in P['beats']]
    if P['beats'] and (comic or re.search(r'\bpause|deadpan|let (it|that) (land|sink)', (l.get('dir') or '').lower())): j['comic'] = True
    if P['beats'] or '...' in text or 'slow' in P['mods']: j['beat'] = True
    if mood in BREATHY or P['events'] or {'breath', 'cry', 'soft', 'whisper'} & set(P['mods']): j['airy'] = True
    if mood == 'whisper' or 'whisper' in P['mods']: j['raw'] = True
    if {'shout', 'loud'} & set(P['mods']) or gm == 'shouting': j['loud'] = True
    tol = 0.1 if words > 6 else 0.15 if words > 4 else 0.25 if words > 2 else 0.45
    bump = 0
    if re.sub(r'[\W\d]', '', text.lower()) != re.sub(r'[\W\d]', '', l['text'].lower()): bump += 0.08; j['slack'] = 4
    if C['acc'] == 'de' and re.search(r'\b(z[aei]\w*|v[aei]\w*|haff|und|ja)\b', text.lower()):
        bump += 0.1; j['slack'] = 5; want.append(re.sub(r'\b([Vv])(?=[aeiou])', 'w', re.sub(r'\b([Zz])(?=[aei])', 'th', text)).replace('haff', 'have'))
    if j.get('raw'): bump += 0.08
    if stutters(text): bump += 0.1; j['slack'] = 4
    if re.search(r'([a-z])\1\1', text.lower()):
        bump += 0.1; j['slack'] = 5
        if words <= 3: j.update(wild=True, simadj=-0.1, mosadj=-0.8); bump += 0.2
    if mood == 'sing' or noise or {'mock', 'high', 'mouthful', 'drunk'} & set(P['mods']) or (mood in ('shout', 'fury', 'panic') and words <= 4):
        j['wild'] = True; j['simadj'] = -0.08; j['mosadj'] = -0.5
        if mood == 'sing': bump += 0.1; j['slack'] = 5; j['cap'] = round(min(40, exp * 2.8 + 4), 1)
    if noise or P.get('retch'): j['noise'] = True; j['cap'] = round(exp * 2.5 + 2.5, 1)
    if noise: j.update(tol=9, slack=99)
    if P.get('retch'): j.update(wild=True, simadj=-0.15, mosadj=-1.2); bump += 0.5
    if bump and not noise: j['tol'] = round(min(0.6, tol + bump), 2)
    if mood in TYPICAL and words > 2 and not bark and not j.get('noise') and ((lead and mood in STRONG and power >= 0.5) or power >= 0.75):
        j['floor'] = round(max(-0.3, min(0.4, TYPICAL[mood] * k - 0.95)), 2)
    j['max'] = 3 if bark else 5 if lead or big else 4
    j['desc'] = (P['note'] + (', then ' + P['turn'] if P['turn'] else '')) if P['note'] else stock(lv)
    if P['note'] and not has(P['note'], mood) and mood != 'tell': j['desc'] = f"{stock(lv)}, {j['desc']}"
    return j


CROWD = ['townsman', 'townswoman', 'villager', 'woman', 'guard2']


def jobs_for(ch, l, refs):
    v, fx, _ = cast_for(ch, l)
    if fx == 'crowd':
        out = [job(ch, l, refs, voice=c, extra=f'c{i}') for i, c in enumerate(CROWD[:3])]
    elif fx in ('chorus', 'dove'):
        out = [job(ch, l, refs, voice=c, extra=f'c{i}') for i, c in enumerate(['chorus', 'elf', 'maiden'] if fx == 'chorus' else ['maiden2', 'elf', 'chorus'])]
    else: return [job(ch, l, refs)]
    for i, j in enumerate(out):
        j['part'] = i
        if i: j['takes'] = [j['takes'][0]] + [t for t in j['takes'] if t.get('if') in ('bad', 'last')]; j['min'] = 1; j.pop('floor', None); j['max'] = 3
    return out


def load_lines(d):
    out = {}
    for f in sorted(glob.glob(f'{d}/*.json')):
        try: c = json.load(open(f))
        except ValueError: continue
        out[c['chapter']] = [l for l in c['lines'] if l.get('dir') != 'placeholder' and l.get('text')]
    return out


def load_refs(q): return {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{q}/refs/*.json')}


def write(path, data):
    tmp = path + '.tmp'; json.dump(data, open(tmp, 'w')); os.replace(tmp, path)


def embed(jobs):
    import judge
    uniq = sorted({j['desc'] for j in jobs})
    vec = dict(zip(uniq, judge.describe(uniq))) if uniq else {}
    for j in jobs: j['tv'] = vec[j['desc']]


def plan(lines_dir, q, only=(), dry=False, vectors=True):
    """Queues every line that has no job yet. -> number queued."""
    L, refs = load_lines(lines_dir), load_refs(q)
    os.makedirs(f'{q}/jobs', exist_ok=True)
    queued = {}
    for f in sorted(glob.glob(f'{q}/jobs/m-*.json')):
        for j in json.load(open(f)): queued[j['id']] = os.path.basename(f)[:-5]
    index, total, missing = {}, 0, set()
    for ch in sorted(L, key=lambda c: CHAPTERS.index(c) if c in CHAPTERS else 99):
        new = []
        for l in L[ch]:
            js = jobs_for(ch, l, refs)
            index.setdefault(ch, {})[l['id']] = [j['id'] for j in js]
            if only and ch not in only: continue
            for j in js:
                if j['id'] in queued: continue
                if j['voice'] not in refs and not dry: missing.add(j['voice']); continue
                queued[j['id']] = ''; new.append(j)
        if new and not dry:
            if vectors: embed(new)
            n = CHAPTERS.index(ch) + 1 if ch in CHAPTERS else 50
            # barks and the opening chapters go first; later edits of a chapter queue behind fresh work of the same rank
            rank = '00' if ch in ('barks',) else f'{n:02d}'
            i = len(glob.glob(f'{q}/jobs/m-{rank}-{ch}-*.json'))
            for s in range(0, len(new), 60):
                write(f'{q}/jobs/m-{rank}-{ch}-{i}.json', new[s:s + 60]); i += 1
        total += len(new)
        if dry: index[ch] = new
    if dry: return index
    write(f'{q}/index.json', index)
    if missing: print('waiting for voices:', ' '.join(sorted(missing)))
    return total


if __name__ == '__main__':
    a = sys.argv[1:]
    only = a[a.index('--only') + 1:] if '--only' in a else []
    if '--show' in a:
        n = int(a[a.index('--show') + 1]); L = load_lines(a[0]); refs = load_refs(a[1])
        for ch in (only or L):
            for l in L[ch][:n]:
                j = jobs_for(ch, l, refs)[0]
                print(f"{ch}/{l['id']} {j['voice']} {l['mood']}->{j['mood']} k={j['k']} min={j['min']} exp={j['exp']} {j.get('mods', '')} {' '.join(x for x in ('wild', 'noise', 'raw', 'event', 'loud') if j.get(x))}")
                print('   //', l.get('dir')); print('   ', j['takes'][0]['text'], j['takes'][0].get('mix', ''))
                if j['min'] > 1: print('   ', j['takes'][1]['text'], j['takes'][1].get('mix', ''))
    else: print(plan(a[0], a[1], only), 'jobs queued')
