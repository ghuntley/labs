"""Builds one performance pack per chapter, assets/act/lips<N>.bin, from the alignments of align.py.

Each line a visible character speaks gets
  seg   viseme segments: [gap since the previous start in 10 ms, viseme << 4 | strength]
        A gap over 255 is carried by a filler segment with code 255.
  env   loudness at 20 Hz, two frames a byte
Every line, Siri's and the narrator's included, gets cues for the body and for listeners:
  [time in 10 ms, kind, strength 0..9] flattened.

  python lips.py          needs numpy, scipy, cmudict, num2words, ffmpeg
"""
import json, os, re, sys
import numpy as np
from scipy.signal import find_peaks
from scipy.ndimage import gaussian_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '../art')]
from align import lines, pcm, WORK, GAME
from pack import Pack

VIS = ["sil", "PP", "FF", "TH", "DD", "kk", "CH", "SS", "nn", "RR", "aa", "E", "I", "O", "U"]
V = {v: i for i, v in enumerate(VIS)}
MOODS = ["neutral", "warm", "joy", "amused", "smug", "sly", "cold", "stern", "angry", "afraid", "surprised", "awe", "sad", "grief", "pain", "tired", "disgust", "determined", "urgent", "thinking"]
CUES = ['beat', 'start', 'end', 'ask', 'yes', 'no', 'laugh', 'sigh', 'cough', 'gasp', 'shrug', 'turn', 'exclaim', 'self', 'you', 'think']
C = {c: i for i, c in enumerate(CUES)}
FLAGS = ['shout', 'whisper', 'tremble', 'tears', 'close', 'grin', 'stiff', 'teeth', 'breath', 'away']

# story mood -> (face mood, intensity 0..1, energy 0..1)
STORY = {'warm': ('warm', .8, .45), 'tender': ('warm', .7, .25), 'joy': ('joy', 1, .85), 'joke': ('amused', .9, .65), 'tease': ('amused', .7, .55),
         'wonder': ('awe', .9, .45), 'curious': ('thinking', .7, .55), 'think': ('thinking', .55, .45), 'firm': ('determined', .7, .55),
         'brave': ('determined', .8, .65), 'urgent': ('urgent', .9, .85), 'fear': ('afraid', .85, .7), 'dread': ('afraid', .5, .3),
         'sad': ('sad', .75, .25), 'grief': ('grief', 1, .5), 'weary': ('tired', .8, .2), 'whisper': ('afraid', .45, .25), 'plead': ('grief', .8, .75),
         'shy': ('warm', .45, .3), 'confused': ('surprised', .5, .5), 'panic': ('afraid', 1, 1), 'tense': ('afraid', .4, .5), 'surprise': ('surprised', .9, .7),
         'angry': ('angry', 1, .95), 'cross': ('angry', .6, .65), 'scorn': ('disgust', .7, .6), 'menace': ('cold', .9, .35), 'bitter': ('disgust', .6, .4),
         'cold': ('cold', .6, .3), 'solemn': ('stern', .6, .3), 'eerie': ('sly', .5, .3), 'sly': ('sly', .75, .45), 'hope': ('warm', .75, .5),
         'grand': ('determined', .9, .8), 'proud': ('smug', .75, .6), 'dry': ('smug', .35, .35), 'hollow': ('tired', .6, .15)}

# Words in the acting note that colour or replace the face.
NOTE = [
    (r'pain|agony|rasp|croak|cough|stiff jaw|struggl|weak|faint|barely|giving up', 'pain', .6),
    (r'tear|sob|sobbing|heartbroken|breaking|cracking|stricken|despair', 'grief', .9),
    (r'laugh|grin|amuse|humor|jok|playful|gleeful|cheeky|teas', 'amused', .85),
    (r'smug|pleased with|triumphant|savoring|relish|insolent|mocking|sweetness|sugary|prying|manipulative|sweetly', 'smug', .8),
    (r'fury|temper|outrag|roaring|snapping|growl|fierce', 'angry', .95),
    (r'contempt|disdain|disgust|acid|dismissive|insult|jab', 'disgust', .75),
    (r'terrif|horrif|shriek|hysteric|frantic|fear|unnerved|shaken', 'afraid', .9),
    (r'incredul|disbelie|stunned|startled|aghast|catching on|impressed', 'surprised', .75),
    (r'awe|raptur|wonder|radiant|electrified', 'awe', .9),
    (r'delight|gushing|enthusias|eager|excit', 'joy', .8),
    (r'gentle|gently|kind|compassion|reassur|affection|fond|soothing|forgiving|sympathy|grateful|relieved|heartfelt|sincere|smiling|farewell', 'warm', .7),
    (r'regret|guilt|wistful|disappoint|deflated|rueful|wounded|hurt|sorrow|pity|subdued', 'sad', .7),
    (r'exhaust|drained|weary|tired', 'tired', .8),
    (r'skeptic|unconvinced|doubt|probing|weighing|musing|thoughtful|wary|guarded', 'thinking', .7),
    (r'command|resolute|decisive|unflinching|immovable|certain|stubborn', 'determined', .8),
    (r'icy|cold|flat|empty|hollow|hungry', 'cold', .7),
]
FLAGW = {'shout': r'shout|roar|shriek|calling out|hysteric|bursting', 'whisper': r'whisper|hushed|under her breath|mutter|murmur|barely|faint|confid|conspirat',
         'tremble': r'trembl|shak|stammer|falter|halting|hesitant|stricken|dazed', 'tears': r'tear|sob|heartbroken|cracking|breaking',
         'close': r'close|confession|confid|farewell|heartfelt|very quiet|holding back|breaking|stricken|desperate|fury|menac|hungry|terrible|sobbing|confession|guilt|grief',
         'grin': r'grin|smil|laugh|amuse|humor|delight', 'stiff': r'stiff jaw|clench|through (his|her) teeth|growl|controlled|hissing',
         'teeth': r'all his teeth|hungry|growl|hissing', 'breath': r'breath|panting|running|frantic|scrambling', 'away': r'awkward|shy|aside|to herself|mutter|prayer|apolog|guilt|regret|distant|dreamy|wistful'}

LEX = {'scrambler': 'S K R AE1 M B L ER0', 'scramblers': 'S K R AE1 M B L ER0 Z', 'jukka': 'Y UH1 K AH0', "jukka's": 'Y UH1 K AH0 Z',
       'synthesist': 'S IH1 N TH AH0 S IH0 S T', 'meteorites': 'M IY1 T IY0 ER0 AY2 T S', 'szpindel': 'SH P IH1 N D AH0 L', 'sascha': 'S AA1 SH AH0',
       'outmatched': 'AW2 T M AE1 CH T', 'blindsight': 'B L AY1 N D S AY2 T', 'sarasti': 'S AH0 R AE1 S T IY0', 'mongrel': 'M AA1 NG G R AH0 L',
       'stealthed': 'S T EH1 L TH T', 'refrozen': 'R IY2 F R OW1 Z AH0 N', 'burnsie': 'B ER1 N Z IY0', 'oasa': 'OW0 AA1 S AH0', 'torqued': 'T AO1 R K T',
       'ladar': 'L EY1 D AA2 R', 'neuroaestheticist': 'N UH2 R OW0 EH0 S TH EH1 T AH0 S IH0 S T', 'scramjets': 'S K R AE1 M JH EH2 T S',
       'hobblinites': 'HH AA1 B AH0 L IH0 N AY2 T S', 'baklava': 'B AA1 K L AH0 V AH0', 'klver': 'K L UW1 V ER0', 'synesthete': 'S IH1 N AH0 S TH IY2 T',
       'yitgadal': 'Y IH0 T G AH0 D AA1 L', "v'yitkadash": 'V AH0 Y IH0 T K AH0 D AA1 SH', 'shmei': 'SH M EY1', 'raba': 'R AA1 B AH0', 'pidgin': 'P IH1 JH AH0 N',
       'cyg': 'S IH1 G', 'misreads': 'M IH0 S R IY1 D Z', 'firefall': 'F AY1 ER0 F AO2 L', 'sentient': 'S EH1 N SH AH0 N T', 'charybdis': 'K AH0 R IH1 B D IH0 S',
       'rorschach': 'R AO1 R SH AA2 K', 'theseus': 'TH IY1 S IY0 AH0 S', 'scylla': 'S IH1 L AH0', 'keeton': 'K IY1 T AH0 N', 'pag': 'P AE1 G', 'oort': 'AO1 R T',
       'em': 'IY1 EH1 M', 'au': 'EY1 Y UW1', 'cotard': 'K OW0 T AA1 R', 'kaddish': 'K AA1 D IH0 SH', "qubit's": 'K Y UW1 B IH0 T S', 'kuiper': 'K AY1 P ER0',
       'cygnus': 'S IH1 G N AH0 S', 'icarus': 'IH1 K ER0 AH0 S', 'chernoff': 'CH ER1 N AO0 F'}

ARPA = {'AA': ['aa'], 'AE': ['aa'], 'AH': ['aa'], 'AY': ['aa', 'I'], 'AW': ['aa', 'U'], 'EH': ['E'], 'EY': ['E', 'I'], 'IH': ['I'], 'IY': ['I'], 'Y': ['I'],
        'AO': ['O'], 'OW': ['O', 'U'], 'OY': ['O', 'I'], 'UH': ['U'], 'UW': ['U'], 'W': ['U'], 'ER': ['RR'], 'R': ['RR'],
        'M': ['PP'], 'B': ['PP'], 'P': ['PP'], 'F': ['FF'], 'V': ['FF'], 'TH': ['TH'], 'DH': ['TH'], 'T': ['DD'], 'D': ['DD'], 'K': ['kk'], 'G': ['kk'],
        'NG': ['kk'], 'CH': ['CH'], 'JH': ['CH'], 'SH': ['CH'], 'ZH': ['CH'], 'S': ['SS'], 'Z': ['SS'], 'N': ['nn'], 'L': ['nn'], 'HH': []}
# letters that usually spell each phoneme, for pinning phonemes to aligned letters
SPELL = {'AA': 'ao', 'AE': 'a', 'AH': 'aeiou', 'AY': 'iy', 'AW': 'ou', 'EH': 'ea', 'EY': 'ae', 'IH': 'iey', 'IY': 'eiy', 'AO': 'oa', 'OW': 'o', 'OY': 'o',
         'UH': 'uo', 'UW': 'uoe', 'ER': 'eioru', 'R': 'r', 'M': 'm', 'B': 'b', 'P': 'p', 'F': 'fpg', 'V': 'vf', 'TH': 't', 'DH': 't', 'T': 'td', 'D': 'd',
         'K': 'kcqx', 'G': 'gx', 'NG': 'n', 'CH': 'ct', 'JH': 'jgd', 'SH': 'sct', 'ZH': 'sg', 'S': 'scxz', 'Z': 'zxs', 'N': 'nk', 'L': 'l', 'HH': 'hw', 'W': 'wou', 'Y': 'yui'}
GUESS = [('sch', 'SH'), ('sh', 'SH'), ('ch', 'CH'), ('th', 'TH'), ('ph', 'F'), ('oo', 'UW1'), ('ee', 'IY1'), ('ck', 'K'), ('ng', 'NG'), ('qu', 'K W'),
         ('a', 'AE1'), ('e', 'EH1'), ('i', 'IH1'), ('o', 'AA1'), ('u', 'AH1'), ('y', 'IY0'), ('c', 'K'), ('x', 'K S'), ('j', 'JH'), ('q', 'K')]
_d = None


def phones(w):
    global _d
    if _d is None:
        import cmudict; _d = cmudict.dict()
    if w in LEX: return LEX[w].split()
    if w in _d: return _d[w][0]
    for suf, add in (("'s", ['Z']), ('s', ['Z']), ('ed', ['D']), ('ing', ['IH0', 'NG'])):
        if w.endswith(suf) and w[:-len(suf)] in _d: return _d[w[:-len(suf)]][0] + add
    out, i = [], 0
    while i < len(w):
        for g, p in GUESS:
            if w.startswith(g, i): out += p.split(); i += len(g); break
        else:
            if w[i].upper() in ARPA: out.append(w[i].upper())
            i += 1
    return out or ['AH0']


def pin(w, ph):
    """Index of the letter each phoneme most likely sits on (monotonic alignment)."""
    n, m = len(w), len(ph); INF = 1e9
    cost = np.full((m + 1, n + 1), INF); back = {}; cost[0, 0] = 0
    for i in range(m + 1):
        for j in range(n + 1):
            c = cost[i, j]
            if c >= INF: continue
            if i < m and j < n:
                k = 0 if w[j] in SPELL[ph[i]] else 1.2
                if c + k < cost[i + 1, j + 1]: cost[i + 1, j + 1] = c + k; back[i + 1, j + 1] = (i, j, True)
            if j < n:
                k = 0.3 if (j and w[j] == w[j - 1]) or w[j] in "he'w" or (j and w[j] in 'aeiouy' and w[j - 1] in 'aeiouy') else 0.9
                if c + k < cost[i, j + 1]: cost[i, j + 1] = c + k; back[i, j + 1] = (i, j, False)
            if i < m and c + 1.5 < cost[i + 1, j]: cost[i + 1, j] = c + 1.5; back[i + 1, j] = (i, j, False)
    at = [None] * m; i, j = m, n
    while (i, j) != (0, 0):
        a, b, hit = back[i, j]
        if a < i: at[a] = b if hit else min(b, n - 1) + (0 if b == 0 else -0.5)
        i, j = a, b
    return at


def weight(x, st):
    if st >= 0: return (1.9 if len(ARPA[x]) == 2 else 1.5 if st == 1 else 1.0) * (1.0 if st else 0.85)
    return {'P': .8, 'B': .7, 'T': .6, 'D': .55, 'K': .8, 'G': .7, 'S': 1.1, 'SH': 1.1, 'F': 1.0, 'HH': .6, 'R': .7, 'L': .7}.get(x, .8)


def envelope(a, hz=100):
    n = 16000 // hz; k = len(a) // n + 1; x = np.pad(a, (0, k * n - len(a))).reshape(k, n)
    return np.sqrt((x ** 2).mean(1))


def pitch(a, hz=100):
    """Rough f0 in Hz per frame by autocorrelation; 0 where unvoiced."""
    hop, win = 16000 // hz, 640; out = np.zeros(len(a) // hop + 1)
    x = np.pad(a, (win // 2, win))
    for i in range(0, len(out), 2):
        f = x[i * hop:i * hop + win]; f = f - f.mean(); e = (f * f).sum()
        if e < 1e-5: continue
        s = np.fft.rfft(f, 2048); r = np.fft.irfft(s * np.conj(s))[:260]
        lo = 40; k = lo + np.argmax(r[lo:260])
        if r[k] / r[0] > 0.35: out[i:i + 2] = 16000 / k
    return out


def direct(l):
    note = re.sub(r'\s*\([^)]*\)$', '', l['direction']) if l['direction'].endswith(')') else ''
    return note.lower()


def colour(mood, note):
    face, k, e = STORY.get(mood, ('neutral', .4, .4))
    for rx, f, kk in NOTE:
        if re.search(rx, note):
            if f == face: k = max(k, kk)
            elif mood in ('cold', 'dry', 'think', 'tense', 'firm', 'solemn', 'confused', 'weary', 'curious', 'whisper', 'bitter', 'cross', 'scorn', 'warm', 'dread', 'hollow'):
                face, k = f, kk * (0.75 if mood in ('cold', 'dry') else 1)
            break
    if re.search(r'faint|trace|mild|slightly|almost|quiet|soft|restrain|controlled|understated', note): k *= .85; e *= .85
    if re.search(r'shout|roar|shriek|frantic|hysteric|intense|rapid|hurried|excited|bursting', note): e = min(1, e + .2); k = min(1, k + .1)
    return face, k, e


def build(l, al, a, visible):
    dur = len(a) / 16000
    env = envelope(a); top = np.percentile(env, 95) + 1e-6; env = np.clip(env / top, 0, 1.3)
    sm = gaussian_filter1d(env, 2)
    E = lambda t0, t1: float(env[min(len(env) - 1, int(t0 * 100)):max(int(t0 * 100) + 1, int(t1 * 100))].max())
    ws, sp = al['w'], al['s']
    segs, cues, stress = [], [], []
    note = direct(l)
    f0 = pitch(a) if visible else np.zeros(len(env))
    voiced = f0[f0 > 0]; med = np.median(voiced) if len(voiced) > 5 else 0
    spans = [(s[0][0], s[-1][1]) if s else None for s in sp]
    score = np.mean([c[3] for s in sp for c in s]) if sp else 0
    if not sp or any(s is None for s in spans):  # spread words evenly over the voiced part
        on = np.where(sm > .15)[0]; t0, t1 = (on[0] / 100, on[-1] / 100) if len(on) else (0, dur)
        tot = sum(len(w) for w, _ in ws) or 1; t = t0; sp = []; spans = []
        for w, _ in ws:
            d = (t1 - t0) * len(w) / tot; sp.append([[t + d * i / len(w), t + d * (i + 1) / len(w), i, 0] for i in range(len(w))]); spans.append((t, t + d)); t += d
    # phrases
    phr = []
    for i, (w, p) in enumerate(ws):
        t0, t1 = spans[i]
        nxt = spans[i + 1][0] if i + 1 < len(ws) else dur
        # CTC spikes end early: let the last sound ring on while there is voice
        end = min(nxt, t1 + 0.06)
        while end < min(nxt - 0.02, t1 + 0.3) and int(end * 100) < len(sm) and sm[int(end * 100)] > 0.18: end += 0.01
        gap = nxt - end
        close = i + 1 == len(ws) or gap > 0.16 or (p and gap > 0.08)
        if not close: end = nxt
        start = max(0, t0 - 0.03) if not phr or phr[-1][2] else t0
        if not phr or phr[-1][2]: cues.append((start, 'start', 6)); phr.append([start, end, False])
        phr[-1][1] = end; phr[-1][2] = close
        raw = phones(w); ph = [re.sub(r'\d', '', x) for x in raw]; st = [int(x[-1]) if x[-1].isdigit() else -1 for x in raw]
        at = pin(w, ph)
        lt = {c[2]: c[0] for c in sp[i]}; ks = sorted(lt)
        T = lambda x: float(np.interp(x, ks, [lt[k] for k in ks])) if x <= ks[-1] else lt[ks[-1]] + (end - lt[ks[-1]]) * (x - ks[-1]) / max(1, len(w) - ks[-1])
        # CTC spikes are loose inside a word: share the word out by typical sound lengths, leaning on the spikes
        wts = np.array([weight(x, y) for x, y in zip(ph, st)]); span = max(end - start, 0.02 * len(ph))
        prior = start + np.concatenate([[0], np.cumsum(wts)[:-1]]) / wts.sum() * span
        ts = [start] + [0.65 * prior[j] + 0.35 * T(at[j]) for j in range(1, len(ph))]
        lo = wts / wts.sum() * span * 0.6
        for j in range(1, len(ts)): ts[j] = max(ts[j], ts[j - 1] + lo[j - 1])
        lim = start + span
        for j in range(len(ts) - 1, 0, -1): lim -= lo[j]; ts[j] = min(ts[j], lim); lim = ts[j]
        if len(ts) > 1 and ts[1] < start: ts = list(prior)
        for j, x in enumerate(ph):
            a0, a1 = ts[j], ts[j + 1] if j + 1 < len(ts) else end
            if st[j] == 1 or (st[j] == 2 and len(w) > 7):
                seg = f0[int(a0 * 100):int(a1 * 100) + 3]; seg = seg[seg > 0]
                lift = np.clip(np.log2(np.median(seg) / med) * 4, -0.5, 1) if med and len(seg) else 0
                fn = w in STOP
                stress.append((a0 + 0.03, E(a0, a1 + 0.05) + 0.6 * lift + min(0.3, (a1 - a0) * 2) - (0.5 if fn else 0) + (0.2 if '!' in p else 0)))
            if not visible: continue
            vs = ARPA[x]
            if not vs: continue
            loud = E(a0, a1)
            if st[j] >= 0: g = (0.45 + 0.6 * min(1, loud)) * (1.1 if st[j] == 1 else 0.95 if st[j] == 2 else 0.72)
            else: g = 0.9 if x in ('M', 'B', 'P', 'F', 'V') else 0.55 + 0.3 * min(1, loud)
            if x == 'AH' and st[j] == 0: g *= 0.8
            if len(vs) == 2 and a1 - a0 > 0.09:
                segs.append((a0, vs[0], g)); segs.append((a0 + (a1 - a0) * 0.6, vs[1], g * 0.85))
            else: segs.append((a0, vs[0], g))
        if close:
            if visible: segs.append((end, 'sil', 0))
            cues.append((end, 'ask' if '?' in p else 'exclaim' if '!' in p else 'end', 7 if p else 4))
        if i == 0 or ws[i - 1][1]:
            if w in ('yes', 'yeah', 'right', 'exactly', 'sure', 'of', 'agreed', 'correct', 'true', 'fine', 'okay', 'certainly', 'absolutely', 'glad') and (w != 'of' or (i + 1 < len(ws) and ws[i + 1][0] == 'course')): cues.append((t0, 'yes', 7))
            if w in ('no', 'nope', 'never', 'nothing', 'nobody'): cues.append((t0, 'no', 7))
            if w in ('well', 'maybe', 'perhaps', 'so', 'but') and i == 0: cues.append((t0, 'think', 5))
        elif w in ('never', 'nothing', "don't", "can't", "won't", "isn't", "didn't", "doesn't", 'not'): cues.append((t0, 'no', 4))
        if w in ('i', "i'm", 'me', 'my', "i've", "i'd", "i'll", 'myself'): cues.append((t0, 'self', 4))
        if w in ('you', "you're", 'your', "you've", "you'll", "you'd", 'yourself'): cues.append((t0, 'you', 4))
    # the strongest accents, kept apart
    beats = []
    for t, s in sorted(stress, key=lambda x: -x[1]):
        if (s > 0.6 or not beats) and all(abs(t - b) > 0.5 for b, _ in beats): beats.append((t, s))
    for t, s in beats: cues.append((t, 'beat', int(np.clip((s - 0.3) * 8, 3, 9))))
    # sounds before the first word
    first = spans[0][0] if spans else dur
    for snd in re.findall(r'\{(\w+)\}', l['say']):
        on = np.where(sm[:max(1, int(first * 100))] > 0.12)[0]
        t0 = on[0] / 100 if len(on) else 0.05
        kind = snd if snd in C else 'gasp'
        cues.append((t0, kind, 8))
        if visible and first - t0 > 0.15:
            pk, _ = find_peaks(sm[int(t0 * 100):int(first * 100)], height=0.2, distance=12)
            for q in (pk if len(pk) else [0]):
                t = t0 + q / 100; segs.append((max(0, t - 0.05), 'aa' if kind != 'sigh' else 'E', 0.9 if kind != 'sigh' else 0.5)); segs.append((min(first - 0.05, t + 0.1), 'sil', 0))
    if 'laugh' in note and '{laugh}' not in l['say']: cues.append((first, 'laugh', 5))
    if 'sigh' in note and '{sigh}' not in l['say']: cues.append((max(0, first - 0.2), 'sigh', 6))
    if 'cough' in note and '{cough}' not in l['say']: cues.append((first, 'cough', 6))
    if 'shrug' in note or re.match(r"(i don't know|who knows|maybe|whatever)", l['text'].lower()): cues.append((first + 0.1, 'shrug', 7))
    if 'nodding' in note: cues.append((first, 'yes', 8))
    if re.search(r'gasp|startled|aghast', note): cues.append((max(0, first - 0.15), 'gasp', 6))

    parts = re.split(r',? then(?=[ @]) ?', note, maxsplit=1)
    face, k, e = colour(l['mood'], parts[0]); turn = None
    if len(parts) == 2:
        second = parts[1]; wi = len(ws) // 2
        if second.startswith('@'):
            at, second = second[1:].split(' ', 1)
            wi = next((i for i, (w, _) in enumerate(ws) if i and w.startswith(at[:2])), wi)
        f2, k2, e2 = colour(l['mood'], second)
        for rx, f, kk in NOTE:
            if re.search(rx, second): f2, k2 = f, kk; break
        if 'insult' in second: f2, k2, e2 = 'amused', 1, .8
        if wi < len(ws): turn = [MOODS.index(f2), round(k2, 2), round(max(e, e2), 2)]; cues.append((spans[wi][0], 'turn', 8))
    flags = 0
    for i, f in enumerate(FLAGS):
        if re.search(FLAGW[f], note): flags |= 1 << i
    if l['mood'] == 'whisper': flags |= 1 << FLAGS.index('whisper')
    if l['mood'] in ('grief', 'tender', 'menace', 'plead', 'panic', 'angry', 'hollow'): flags |= 1 << FLAGS.index('close')
    if l['mood'] in ('panic', 'angry') and '!' in l['text']: flags |= 1 << FLAGS.index('shout')
    if l['mood'] in ('fear', 'panic'): flags |= 1 << FLAGS.index('breath')

    cues.sort()
    meta = {'m': MOODS.index(face), 'k': round(k, 2), 'e': round(e, 2), 'd': round(dur, 2), 'f': flags,
            'c': [v for t, c, s in cues for v in (int(round(max(0, t) * 100)), C[c] * 10 + s)]}
    if turn: meta['t'] = turn
    blob, eblob = b'', b''
    if visible:
        segs.sort(key=lambda s: s[0]); out = bytearray(); last = 0; prev = None
        for t, v, g in segs:
            q = max(last, int(round(t * 100)))
            if v == prev and v != 'sil': continue
            if v == 'sil' and prev == 'sil': continue
            while q - last > 255: out += bytes([255, 255]); last += 255
            out += bytes([q - last, (V[v] << 4) | (0 if v == 'sil' else int(np.clip(round(g * 13), 1, 15)))]); last = q; prev = v
        blob = bytes(out)
        n = len(env) // 5 + 1; e20 = np.pad(env, (0, n * 5 - len(env))).reshape(n, 5).mean(1)
        q = np.clip(np.round(e20 * 14), 0, 15).astype(np.uint8); q = np.pad(q, (0, len(q) % 2))
        eblob = ((q[0::2] << 4) | q[1::2]).astype(np.uint8).tobytes()
    return meta, blob, eblob, score


STOP = set('a an the of to in on at and or but is are was were be been it its that this for with as by from i you he she we they me my your his her our their do does did have has had will would can could'.split())


def visible(l, bodies):
    return l['body'] in bodies or (l['speaker'] == 'captain' and l['scene'] == 'boarded')


def main():
    cast = json.load(open(os.path.join(HERE, '../cast-list.json')))['cast']
    bodies = {m for c in cast for m in c['models']}
    os.makedirs(os.path.join(GAME, 'assets/act'), exist_ok=True)
    chs = {}
    for l in lines(): chs.setdefault(l['chapter'], []).append(l)
    low = []
    for ch, ls in sorted(chs.items()):
        pk = Pack(kind='lips', ch=ch, vis=VIS, moods=MOODS, cues=CUES, flags=FLAGS, lines={}); seg, env = bytearray(), bytearray()
        for l in ls:
            al = json.load(open(f'{WORK}/align/{ch}-{l["id"]}.json'))
            meta, b, e, sc = build(l, al, pcm(l), visible(l, bodies))
            if sc < 0.5: low.append((round(float(sc), 2), l['speaker'], l['text'][:50]))
            if b: meta['s'] = [len(seg), len(b)]; meta['v'] = [len(env), len(e)]; seg += b; env += e
            pk.meta['lines'][l['id']] = meta
        pk.add('seg', np.frombuffer(bytes(seg) or b'\0\0', np.uint8)); pk.add('env', np.frombuffer(bytes(env) or b'\0', np.uint8))
        pk.save(f'act/lips{ch}.bin')
    print(len(low), 'weak alignments'); [print(*x) for x in sorted(low)[:25]]


if __name__ == '__main__': main()
