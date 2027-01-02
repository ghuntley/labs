"""Lip sync for every recording: force-aligns the words to the audio, phoneme by phoneme, and writes the
track of mouth shapes that games/big-lebowski/js/core/speech.js plays.

produce.py pack calls track() for each clip. `python lips.py clip.mp3 "some words"` prints one alignment.
Needs numpy, onnxruntime and praat-parselmouth (setup.sh installs them). The aligner is wav2vec2-lv-60-espeak-cv-ft (Apache-2.0) and
pronunciations come from CMUdict (BSD); neither ships with the game.
"""
import json, os, re, struct, subprocess, sys, unicodedata, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
M = os.path.join(os.environ.get('STUDIO', '/tmp/hv'), 'm', 'align')
REPO = 'https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX/resolve/c69750f5043e5e1f8a71ab95dd3b98338c280c92/'
SR, HOP = 16000, 0.02

_js = open(os.path.join(HERE, '../../../games/big-lebowski/js/core/speech.js')).read()
VIS = re.findall(r"'(\w+)'", re.search(r'VISEMES = \[(.*?)\]', _js)[1])
V = {v: i for i, v in enumerate(VIS)}
EVENTS = [None] + re.findall(r"'(\w+)'", re.search(r'EVENTS = \[(.*?)\]', _js)[1])
ENERGY = {k: float(v) for k, v in re.findall(r'(\w+): ([\d.]+)', re.search(r'ENERGY = \{(.*?)\};', _js, re.S)[1])}
LEAD = {'sighs': 'sigh', 'exhales': 'sigh', 'laughs': 'laugh', 'giggles': 'laugh', 'chuckles': 'chuckle', 'gasps': 'gasp', 'groans': 'groan',
        'clears throat': 'clear', 'scoffs': 'scoff', 'snorts': 'scoff', 'sniffs': 'sniff', 'yawns': 'yawn', 'coughs': 'cough'}

# ARPAbet -> (tokens of the aligner that may stand for it, mouth shapes)
PH = {
    'AA': ('ɑː ɑ a ɔ aː ɒ ɑːɹ', 'aa'), 'AE': ('æ a ɛ', 'aa'), 'AH': ('ʌ ə ɐ ɜ', 'aa'), 'AX': ('ə ɐ ᵻ ɪ ʌ ɚ', 'uh'),
    'AO': ('ɔː ɔ oː ɑː o ɔːɹ oːɹ', 'oh'), 'AW': ('aʊ æ', 'aa oo'), 'AY': ('aɪ aɪɚ aɪə', 'aa ee'), 'EH': ('ɛ e ɛɹ æ', 'eh'),
    'ER': ('ɚ ɜː ɜ ə', 'rr'), 'EY': ('eɪ e ɛ', 'eh ee'), 'IH': ('ɪ ᵻ i ɪɹ ə', 'ee'), 'IY': ('iː i ɪ', 'ee'),
    'OW': ('oʊ əʊ o oː', 'oh oo'), 'OY': ('ɔɪ oɪ', 'oh ee'), 'UH': ('ʊ u ʊɹ', 'oo'), 'UW': ('uː u ʊ', 'oo'),
    'B': ('b', 'mm'), 'P': ('p', 'mm'), 'M': ('m', 'mm'), 'F': ('f', 'ff'), 'V': ('v', 'ff'), 'TH': ('θ', 'th'), 'DH': ('ð d', 'th'),
    'T': ('t ɾ ʔ', 'dd'), 'D': ('d ɾ', 'dd'), 'N': ('n n̩ ŋ', 'dd'), 'L': ('l əl ɫ', 'dd'), 'K': ('k', 'kk'), 'G': ('ɡ', 'kk'),
    'NG': ('ŋ n', 'kk'), 'HH': ('h', None), 'S': ('s z', 'ss'), 'Z': ('z s', 'ss'), 'SH': ('ʃ', 'ch'), 'ZH': ('ʒ ʃ', 'ch'),
    'CH': ('tʃ', 'ch'), 'JH': ('dʒ', 'ch'), 'R': ('ɹ r ɚ ɑːɹ ɔːɹ oːɹ ɛɹ ɪɹ ʊɹ', 'rr'), 'W': ('w', 'oo'), 'Y': ('j', 'ee'),
}
# Lax vowels are made with a smaller movement than their tense neighbours.
LAX = {'AH': 0.75, 'IH': 0.75, 'UH': 0.8, 'AE': 0.9, 'EH': 0.9, 'ER': 0.8}
VOWELS = set('AA AE AH AX AO AW AY EH ER EY IH IY OW OY UH UW'.split())
OWN = {'lebowski': 'L AH0 B AW1 S K IY0', "lebowski's": 'L AH0 B AW1 S K IY0 Z', 'keentana': 'K IY0 N T AA1 N AH0', 'soos': 'S UW1 S',
       'duderino': 'D UW2 D ER0 IY1 N OW0', 'el': 'EH1 L', 'duder': 'D UW1 D ER0', 'autobahn': 'AW1 T OW0 B AA2 N', 'nihilist': 'N AY1 AH0 L IH0 S T',
       'nihilists': 'N AY1 AH0 L IH0 S T S', 'hmm': 'HH M', 'hm': 'HH M', 'mm': 'M', 'mmm': 'M', 'shh': 'SH', 'psst': 'P S T', 'mhm': 'M HH M',
       'treehorn': 'T R IY1 HH AO2 R N', 'oolie': 'UW1 L IY0', 'shabbis': 'SH AA1 B IH0 S', 'creedence': 'K R IY1 D AH0 N S', 'feeno': 'F IY1 N OW0',
       'lingonberry': 'L IH1 NG G AH0 N B EH2 R IY0', 'sobchak': 'S AA1 B CH AE2 K', 'marmot': 'M AA1 R M AH0 T', 'hungus': 'HH AH1 NG G AH0 S',
       'ehrev': 'EH1 R EH0 V', 'shaymus': 'SH EY1 M AH0 S', 'kanootsen': 'K AH0 N UW1 T S AH0 N', 'kanootsens': 'K AH0 N UW1 T S AH0 N Z', 'pyjamas': 'P AH0 JH AA1 M AH0 Z',
       'dooderino': 'D UW2 D ER0 IY1 N OW0', 'dudeness': 'D UW1 D N AH0 S', 'showmer': 'SH OW1 M ER0', 'kalooah': 'K AH0 L UW1 AH0', 'rollvog': 'R OW1 L V AO2 G',
       'nize': 'N AY1 Z', 'seeda': 'S IY1 D AH0', 'sarsaparilla': 'S AE2 S P AH0 R IH1 L AH0', 'eeah': 'IY1 AH0', "s'pose": 'S P OW1 Z', 'woohoo': 'W UW1 HH UW1',
       'evenin': 'IY1 V N IH0 N', 'oof': 'UH1 F', 'fied': 'F AY1 D', 'tais': 'T AY1 S', 'ruffians': 'R AH1 F IY0 AH0 N Z', 'toady': 'T OW1 D IY0', 'toadies': 'T OW1 D IY0 Z',
       'ugh': 'AH1 G', 'ooh': 'UW1', 'whoa': 'W OW1', 'pfft': 'P F', 'tsk': 'T S', 'brr': 'B ER1', 'grr': 'G ER1'}
SMALL = set("a an the of to in on at and or but is it i you he she we they be my me your his her for as so do am are was that with from by if".split())
G2P = [('tion', 'SH AH0 N'), ('sch', 'SH'), ('tch', 'CH'), ('igh', 'AY1'), ('th', 'TH'), ('sh', 'SH'), ('ch', 'CH'), ('ph', 'F'), ('ck', 'K'), ('ng', 'NG'),
       ('qu', 'K W'), ('wh', 'W'), ('ee', 'IY1'), ('ea', 'IY1'), ('oo', 'UW1'), ('ou', 'AW1'), ('ow', 'OW1'), ('oa', 'OW1'), ('ai', 'EY1'), ('ay', 'EY1'),
       ('oi', 'OY1'), ('oy', 'OY1'), ('au', 'AO1'), ('aw', 'AO1'), ('ie', 'IY1'), ('ei', 'AY1'), ('er', 'ER0'), ('ir', 'ER1'), ('ur', 'ER1')]
ONE = dict(a='AE1', b='B', c='K', d='D', e='EH1', f='F', g='G', h='HH', i='IH1', j='JH', k='K', l='L', m='M', n='N', o='AA1', p='P', q='K', r='R',
           s='S', t='T', u='AH1', v='V', w='W', x='K S', y='IY0', z='Z')

_c = {}


def fetch():
    os.makedirs(M, exist_ok=True)
    for f, u in [('cmudict.dict', 'https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict')] + [('vocab.json', REPO + 'vocab.json'), ('model_int8.onnx', REPO + 'onnx/model_int8.onnx')]:
        p = f'{M}/{f}'
        if not os.path.exists(p): urllib.request.urlretrieve(u, p + '.part'); os.replace(p + '.part', p)


def lexicon():
    if 'lex' not in _c:
        fetch(); d = {}
        for l in open(f'{M}/cmudict.dict', encoding='utf8'):
            w, _, p = l.split('#')[0].strip().partition(' ')
            if w and '(' not in w: d[w] = p
        d.update(OWN); _c['lex'] = d
    return _c['lex']


def guess(w):
    w = re.sub(r'(.)\1{2,}', r'\1\1', w.replace("'", ''))
    if len(w) > 3 and re.search(r'[^aeiou]e$', w): w = w[:-1]
    out, i = [], 0
    while i < len(w):
        for s, p in G2P:
            if w.startswith(s, i): out += p.split(); i += len(s); break
        else:
            c = w[i]; i += 1
            if i > 1 and w[i - 2] == c and c not in 'aeiou': continue
            out += ('S' if c == 'c' and w[i:i + 1] in ('e', 'i', 'y') else ONE.get(c, '')).split()
    return out


def pronounce(w):
    d = lexicon()
    if w in d: return d[w].split()
    for a, b in (("in'", 'ing'), ("'", ''), ('in', 'ing')):
        k = w[:-len(a)] + b if w.endswith(a) else None
        if k in d: return d[k].split()
    k = w.strip("'")
    if k in d: return d[k].split()
    k2 = re.sub(r'(.)\1{2,}', r'\1', k)
    if k2 in d: return d[k2].split()
    if k.endswith("'s") and k[:-2] in d: return d[k[:-2]].split() + ['Z']
    k3 = re.sub(r'(.)\1+', r'\1', k)
    if k3 in d: return d[k3].split()
    us = k.replace('our', 'or').replace('ence', 'ense').replace('tred', 'tered')
    if us in d: return d[us].split()
    for a, b, tail in (('s', '', 'Z'), ('ed', '', 'D'), ('ed', 'e', 'D'), ('ing', '', 'IH0 NG'), ('ing', 'e', 'IH0 NG'), ('est', 'e', 'AH0 S T')):
        if k.endswith(a) and k[:-len(a)] + b in d: return (d[k[:-len(a)] + b] + ' ' + tail).split()
    # compounds: handoff, dirtbag, freeloading
    for i in range(len(k) - 3, 2, -1):
        if k[:i] in d and k[i:] in d and len(k) >= 6: return d[k[:i]].split() + d[k[i:]].replace('1', '2').split()
    return guess(k)


def words(text):
    """-> [(word, starts a phrase)]"""
    t = unicodedata.normalize('NFKD', text.replace('’', "'")).encode('ascii', 'ignore').decode().lower()
    t = re.sub(r'\[[^\]]*\]', ' ', t).replace('--', ', ')
    out, start = [], True
    for tok in re.findall(r"[a-z']+|[.,!?;:]+", t):
        if tok[0] in '.,!?;:': start = True; continue
        if not tok.strip("'"): continue
        out.append((tok if tok in lexicon() else tok.strip("'"), start)); start = False
    return out


def model():
    if 'm' not in _c:
        import onnxruntime as ort
        fetch(); o = ort.SessionOptions(); o.intra_op_num_threads = int(os.environ.get('LIPS_THREADS', os.cpu_count() or 4))
        _c['m'] = ort.InferenceSession(f'{M}/model_int8.onnx', o, providers=['CPUExecutionProvider'])
        voc = json.load(open(f'{M}/vocab.json'))
        _c['ix'] = {k: i for i, k in enumerate(PH)}
        G = np.zeros((len(voc), len(PH)), np.float32)
        for i, k in enumerate(PH):
            for j, tok in enumerate(PH[k][0].split()): G[voc[tok], i] = 1.0 if j == 0 else 0.5
        _c['G'] = G
    return _c['m']


def emissions(a):
    """-> log P(blank), log P(each phone) per 20 ms frame."""
    m = model()
    x = (a - a.mean()) / np.sqrt(a.var() + 1e-7)
    x = np.pad(x, (1600, 1600)).astype(np.float32)
    l = m.run(None, {'input_values': x[None]})[0][0]
    l = l[5:5 + max(1, len(a) // 320)]
    p = np.exp(l - l.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
    g = p @ _c['G']
    return np.log(p[:, 0] + 1e-8), np.log(np.minimum(g, 1) + 1e-6)


def viterbi(blank, em, seq):
    """CTC forced alignment. -> first and last frame of each token."""
    T, N = len(blank), len(seq)
    if N == 0 or T < N: return None
    S = 2 * N + 1; lab = np.array(seq)
    E = np.empty((T, S), np.float32); E[:, 0::2] = blank[:, None]; E[:, 1::2] = em[:, lab]
    skip = np.zeros(S, bool); skip[3::2] = lab[1:] != lab[:-1]
    NEG = -1e9; sc = np.full(S, NEG, np.float32); sc[0] = E[0, 0]; sc[1] = E[0, 1]
    bp = np.zeros((T, S), np.int8)
    for t in range(1, T):
        a = np.concatenate(([NEG], sc[:-1])); b = np.concatenate(([NEG, NEG], sc[:-2])); b = np.where(skip, b, NEG)
        st = np.stack([sc, a, b]); k = st.argmax(0); bp[t] = k; sc = st[k, np.arange(S)] + E[t]
    s = S - 1 if sc[S - 1] > sc[S - 2] else S - 2
    first, last, conf = np.zeros(N, int), np.full(N, -1), np.zeros(N)
    for t in range(T - 1, -1, -1):
        if s % 2:
            i = s // 2; first[i] = t
            if last[i] < 0: last[i] = t
            conf[i] = max(conf[i], float(np.exp(em[t, lab[i]])))
        s -= int(bp[t, s])
    return first, last, conf


def envelope(a):
    n = len(a) // 320 + 1; x = np.pad(a, (160, n * 320 - len(a) + 160))[:n * 320 + 320]
    e = np.array([np.sqrt((x[i * 320:i * 320 + 480] ** 2).mean()) for i in range(n)]) if n else np.zeros(1)
    return e


def pitch(a):
    """Semitones per 20 ms frame, nan where unvoiced."""
    try:
        import parselmouth
        p = parselmouth.Sound(a.astype(np.float64), SR).to_pitch(time_step=HOP, pitch_floor=70, pitch_ceiling=450)
        f = p.selected_array['frequency']; out = np.full(len(a) // 320 + 1, np.nan)
        idx = np.clip((p.xs() / HOP).astype(int), 0, len(out) - 1); ok = f > 0
        out[idx[ok]] = 12 * np.log2(f[ok] / 100); return out
    except Exception: return np.full(len(a) // 320 + 1, np.nan)


def align(a, text):
    """-> [(start, end, phone, stress, word index, phrase start)], confidence"""
    W = words(text); toks = []
    for wi, (w, st) in enumerate(W):
        for j, p in enumerate(pronounce(w)):
            s = int(p[-1]) if p[-1].isdigit() else -1; b = p.rstrip('012')
            if b == 'AH' and s == 0: b = 'AX'
            if w in SMALL and s == 1: s = 0
            toks.append((b, s, wi, st and j == 0))
    if not toks or len(a) < 1600: return [], 0.0
    blank, em = emissions(a)
    r = viterbi(blank, em, [_c['ix'][t[0]] for t in toks])
    if r is None: return [], 0.0
    first, last, conf = r
    return [(f * HOP, (l + 1) * HOP, *t) for f, l, t in zip(first, last, toks)], float(np.mean(conf))


def energy_of(mood, note='', text=''):
    e = ENERGY.get(mood, 0.4)
    if re.search(r'\b(quiet|quietly|soft|softly|hushed|whisper\w*|murmur\w*|mutter\w*|under (his|her|their) breath|subdued|restrained|barely|faint\w*|muffled|drowsy)\b', note, re.I): e -= 0.15
    if re.search(r'\b(shout\w*|yell\w*|bellow\w*|roar\w*|scream\w*|boom\w*|bark\w*|explod\w*|explosive|erupt\w*|thunder\w*|furious\w*|frantic\w*|loudly|loud|top of)\b', note, re.I): e += 0.15
    e += min(0.12, 0.06 * text.count('!'))
    return float(np.clip(e, 0.05, 1))


def shapes(a, text, lead=None):
    """-> [(time, shape, loudness, flags)], lead end, confidence. flags: 1 phrase start, 2 stressed."""
    al, conf = align(a, text)
    env = envelope(a); top = np.percentile(env, 95) + 1e-6; E = np.clip(env / top, 0, 1.3)
    fr = lambda t: int(np.clip(round(t / HOP), 0, len(E) - 1))
    loud = lambda t0, t1: float(E[fr(t0):max(fr(t0) + 1, fr(t1))].max())
    ev = []
    if al and conf > 0.12:
        f0 = pitch(a); voiced = f0[~np.isnan(f0)]; mid = np.median(voiced) if len(voiced) else 0
        # each phone runs from just before its spike to just before the next, unless silence intervenes
        spans = []
        for i, (t0, t1, p, s, wi, st) in enumerate(al):
            a0 = max(0, t0 - (0.02 if p in VOWELS else 0.04))
            nxt = al[i + 1][0] - (0.02 if al[i + 1][2] in VOWELS else 0.04) if i + 1 < len(al) else len(a) / SR
            same = i + 1 < len(al) and al[i + 1][4] == wi
            lim = 0.5 if p in VOWELS else 0.16
            b0 = min(nxt, a0 + lim) if not same else min(nxt, a0 + 0.6)
            if not same:
                k = fr(t1)
                while k < fr(b0) and E[k] > 0.12: k += 1
                b0 = min(nxt, max(t1 + 0.03, k * HOP))
            spans.append([a0, max(b0, a0 + 0.02)])
        # prominence of each vowel
        prom = {}
        for i, (t0, t1, p, s, wi, st) in enumerate(al):
            if p not in VOWELS: continue
            a0, b0 = spans[i]; seg = f0[fr(a0):max(fr(a0) + 1, fr(b0))]; seg = seg[~np.isnan(seg)]
            prom[i] = loud(a0, b0) + (0.35 if s == 1 else 0.1 if s == 2 else -0.2) + (0.08 * np.clip(seg.max() - mid, -4, 8) if len(seg) else 0) + min(b0 - a0, 0.3)
        beats = set()
        if prom:
            thr = max(np.percentile(list(prom.values()), 60), 0.9)
            for i in sorted(prom, key=lambda i: -prom[i]):
                if prom[i] < thr and beats: break
                if all(abs(spans[i][0] - spans[j][0]) > 0.6 for j in beats): beats.add(i)
        end = 0.0
        for i, (t0, t1, p, s, wi, st) in enumerate(al):
            a0, b0 = spans[i]
            gap = a0 - end
            if gap > (0.14 if st else 0.24) and ev: ev.append((end + 0.03, 'rest', 0, 0))
            elif ev and gap > 0: a0 = end
            sh = PH[p][1]
            if sh is None:  # h takes the shape of what follows
                nx = al[i + 1][2] if i + 1 < len(al) and al[i + 1][4] == wi else 'AX'; sh = (PH[nx][1] or 'uh').split()[0]
            sh = sh.split(); k = min(1, loud(a0, b0)); k = 0.35 + 0.65 * k if p in VOWELS else 0.6
            if p in VOWELS and s == 0: k *= 0.8
            k *= LAX.get(p, 1)
            fl = (1 if not ev or ev[-1][1] == 'rest' else 0) | (2 if i in beats else 0)
            if ev and ev[-1][1] == sh[0] and not fl & 1:
                t_, s_, k_, f_ = ev[-1]; ev[-1] = (t_, s_, max(k, k_), f_ | fl)
            else: ev.append((a0, sh[0], k, fl))
            if len(sh) == 2: ev.append((a0 + (b0 - a0) * 0.6, sh[1], k * 0.9, 0))
            end = b0
        ev.append((end, 'rest', 0, 0))
    # sound outside the words: laughter, sighs, groans
    t_first = ev[0][0] if ev else len(a) / SR; t_last = ev[-1][0] if ev else 0
    extra, lead_end = [], 0.0
    shape = {'laugh': 'aa', 'chuckle': 'uh', 'gasp': 'oh', 'groan': 'uh', 'sigh': 'uh', 'yawn': 'aa', 'cough': 'uh', 'scoff': 'uh', 'clear': 'uh', 'sniff': None}.get(lead, 'uh')
    def fill(t0, t1, into):
        i, j = fr(t0), fr(t1); on = False; lastv = 0
        while i < j:
            if E[i] > 0.18 and not on: on = True; s0 = i
            elif on and (E[i] < 0.12 or i == j - 1):
                on = False
                if i - s0 >= 3 and shape:
                    pk = float(E[s0:i].max()); into.append((s0 * HOP, shape, min(1, 0.3 + pk * (0.9 if lead in ('laugh', 'gasp', 'yawn') else 0.5)), 0)); into.append((i * HOP, 'rest', 0, 0)); lastv = i * HOP
            i += 1
        return lastv
    if t_first > 0.2: lead_end = fill(0, t_first - 0.06, extra)
    tail = []
    if ev and len(a) / SR - t_last > 0.3: fill(t_last + 0.08, len(a) / SR, tail)
    if extra and ev and extra[-1][0] >= ev[0][0]: extra = extra[:-1]
    return extra + ev + tail, lead_end, conf


def pack(ev, energy, lead=None, lead_end=0.0):
    q = lambda s: int(np.clip(round(s / 0.005), 0, 65535))
    b = bytearray(struct.pack('<BBBBH', 1, int(round(energy * 255)), EVENTS.index(lead) if lead in EVENTS else 0, 0, q(lead_end)))
    prev = 0
    for t, s, k, f in ev:
        prev = max(prev, q(t)); b += struct.pack('<HBB', prev, V[s] | (f << 6), int(round(np.clip(k, 0, 1) * 255)))
    return bytes(b)


def pcm(src):
    inp = ['-i', 'pipe:0'] if isinstance(src, bytes) else ['-i', src]
    r = subprocess.run(['ffmpeg', '-v', 'quiet', *inp, '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'], input=src if isinstance(src, bytes) else None, capture_output=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def track(a, text, mood='calm', note='', shown='', lead=None, arousal=0.0):
    """a: 16 kHz mono. -> packed track, confidence"""
    lead = LEAD.get(lead, lead)
    ev, lead_end, conf = shapes(a, text, lead)
    if len(ev) < 2: ev = [(0.0, 'rest', 0, 0), (len(a) / SR, 'rest', 0, 0)]
    return pack(ev, float(np.clip(energy_of(mood, note, shown or text) + arousal, 0.05, 1)), lead, lead_end), conf


if __name__ == '__main__':
    a = pcm(sys.argv[1]); ev, le, conf = shapes(a, sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
    print(f'confidence {conf:.2f}, lead ends {le:.2f}')
    print(' '.join(f"{t:.2f}:{'*' if f & 2 else ''}{'|' if f & 1 else ''}{s}" for t, s, k, f in ev))
