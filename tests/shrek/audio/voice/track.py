"""Measured speech tracks for lip sync and acting (engine/speech.js, read by audio/pack.js).

Phonemes of the text (CMU dictionary) are force-aligned to the audio with a wav2vec2 phoneme recogniser
(mouthfool/wav2vec2-xls-r-300m-english-phoneme, Apache-2.0). Where the Montreal Forced Aligner (mfa.py) agrees,
its sharper boundaries are used. Stress comes from how loud, high and long each
word's main vowel is, together with the word the writer marked. Pitch is measured against the speaker's norm.

Encoding, read by `lips` in games/shrek/audio/pack.js. Every character stands for 0..63.
  phones  for each word: gap before it, stress, number of phones, then (phone, length) pairs. Times are in
          hundredths; 63 means "and the next character too". The index after the last phone is a pause inside a word. After a '~' come sounds outside the words
          (laughs, gasps) as (gap, phone, length).
  pitch   one value every 80 ms: 0 unvoiced, 1..63 for -1..1.
"""
import json, os, re, unicodedata
import numpy as np, soxr
import lips

M = os.path.join(lips.M, 'phones')
MODEL = ('mouthfool/wav2vec2-xls-r-300m-english-phoneme', '97a69df191fc0a9e0de7b08e7e0aa5b720719f71')
ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
PHONES = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split()
IDX = {p: i for i, p in enumerate(PHONES)}
VOWELS = set(PHONES[:15])
IPA = dict(zip(PHONES,
               'ɑ æ ə ɑ aʊ aɪ ɛ ɝ eɪ ɪ i oʊ ɔɪ ʊ u b ʧ d ð f g h ʤ k l m n ŋ p ɹ s ʃ t θ v w j z ʃ'.split()))
STOPS = {'P', 'B', 'T', 'D', 'K', 'G', 'CH', 'JH'}
HISS = {'S', 'Z', 'SH', 'ZH', 'F', 'V', 'TH', 'HH'}
# How far before the recogniser's mark a sound begins after silence.
LEAD = lambda p: .08 if p in VOWELS else .05
# Where the boundary between two sounds falls, as a share of the time between their marks plus a shift.
# Fitted by calibrate.py against forced alignments of read and acted speech.
BOUNDS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bounds.json')))


def between(p, q, m0, m1):
    g = m1 - m0; a, b = BOUNDS['after'][p], BOUNDS['before'][q]; h = min(g, .3)
    d = (BOUNDS['share'] + a[0] + b[0]) * h + BOUNDS['shift'] + a[1] + b[1]
    d = min(max(d, -.02), h + .02)
    if g > .3:   # a long stretch: consonants keep their usual length and the vowel takes the rest
        d += (g - .3) * (1 if p in VOWELS and q not in VOWELS else 0 if q in VOWELS and p not in VOWELS else .5)
    return m0 + d
# Usual length of a sound, seconds.
USUAL = lambda p: .16 if p in ('AY', 'AW', 'OY', 'EY', 'OW') else .11 if p in VOWELS else .1 if p in ('S', 'SH', 'CH', 'Z') else .075

EXTRA = {'ahem': 'AH0 HH EH1 M', 'topmost': 'T AA1 P M OW2 S T', 'oof': 'UH1 F', 'wakey': 'W EY1 K IY0', 'hup': 'HH AH1 P', 'aaaieee': 'AY1 IY0', 'aieee': 'AY1 IY0',
         'yeeow': 'Y IY1 AW0', 'yeow': 'Y IY1 AW0', 'whee': 'W IY1', 'hai': 'HH AY1', 'yah': 'Y AA1', 'gordo': 'G AO1 R D OW0', 'wha': 'W AH1', 'wouldst': 'W UH1 D S T',
         "wouldn'tst": 'W UH1 D AH0 N T S T', "shan't": 'SH AE1 N T', 'mrs': 'M IH1 S IH0 Z', 'mr': 'M IH1 S T ER0', 'ta': 'T AA1', 'whoo': 'W UW1',
         'bachelorette': 'B AE2 CH AH0 L ER0 EH1 T', 'bachelorettes': 'B AE2 CH AH0 L ER0 EH1 T S', 'whatsits': 'W AH1 T S IH0 T S', 'dearie': 'D IH1 R IY0',
         'saviour': 'S EY1 V Y ER0', 'saviour\'s': 'S EY1 V Y ER0 Z', 'counselling': 'K AW1 N S AH0 L IH0 NG', 'twingeing': 'T W IH1 N JH IH0 NG', 'garde': 'G AA1 R D',
         'hmph': 'HH M F', 'pfft': 'P F T', 'tsk': 'T S K', 'grr': 'G ER1', 'belle': 'B EH1 L', 'oui': 'W IY1', 'mais': 'M EY1', 'ze': 'Z AH0', 'zis': 'Z IH1 S', 'unhand': 'AH0 N HH AE1 N D',
         'dragonfly': 'D R AE1 G AH0 N F L AY2', 'bloodcurdling': 'B L AH1 D K ER2 D L IH0 NG', 'jabbering': 'JH AE1 B ER0 IH0 NG', 'mm': 'M', 'mmm': 'M', 'hmm': 'HH M', 'hm': 'HH M', 'mhm': 'M HH M', 'psst': 'P S T',
         'candlelit': 'K AE1 N D AH0 L L IH2 T', 'cogs': 'K AA1 G Z', 'blech': 'B L EH1 K', 'outstayed': 'AW2 T S T EY1 D', 'cherie': 'SH EH0 R IY1'}
SMALL = set('a an the of to in on at for and or but is am are was be it its i you he she we they me my your his her our as by with that this do so if from have has had will would can could'.split())
_c = {}


# ------------------------------------------------------------------ pronunciation
def _known(w):
    if w in EXTRA: return EXTRA[w].split()
    if w in lips.EXTRA: return lips.EXTRA[w].split()
    return lips.dictionary().get(w)


def _stem(w):
    for suf, add in (('iest', 'IY0 AH0 S T'), ('ier', 'IY0 ER0'), ('ing', 'IH0 NG'), ('eth', 'AH0 TH'), ('ers', 'ER0 Z'), ('er', 'ER0'), ('ed', 'D'), ('es', 'IH0 Z'), ('ily', 'AH0 L IY0'),
                     ('ly', 'L IY0'), ('y', 'IY0'), ('s', 'Z'), ("'s", 'Z')):
        if not w.endswith(suf) or len(w) - len(suf) < 3: continue
        b = w[:-len(suf)]
        for c in ([b + 'y'] if suf in ('iest', 'ier', 'ily') else [b, b + 'e'] + ([b[:-1]] if b[-1] == b[-2] else [])):
            k = _known(c)
            if k:
                a = add.split()
                if suf in ('iest', 'ier', 'ily'): k = k[:-1]
                if suf == 'ed': a = ['IH0', 'D'] if k[-1] in ('T', 'D') else ['T'] if k[-1] in ('P', 'K', 'F', 'S', 'SH', 'CH', 'TH') else ['D']
                if suf in ('s', "'s") and k[-1] in ('P', 'T', 'K', 'F', 'TH'): a = ['S']
                return list(k) + a
    return None


def pronounce(w):
    w = w.lower().strip("'")
    for c in (w, re.sub(r'(.)\1{2,}', r'\1\1', w), re.sub(r'(.)\1{2,}', r'\1', w)):
        k = _known(c) or _stem(c)
        if k: return list(k)
    s = re.sub(r'(.)\1{2,}', r'\1\1', w)
    best = None
    for i in range(3, len(s) - 3):   # compounds: gate+crashing
        a, b = _known(s[:i]), _known(s[i:]) or _stem(s[i:])
        if a and b and (best is None or min(i, len(s) - i) > best[0]): best = (min(i, len(s) - i), list(a) + [p.replace('1', '2') for p in b])
    if best: return best[1]
    return lips.guess(re.sub(r'(.)\1{2,}', r'\1', w))


def plain(text): return ''.join(c if ord(c) < 128 else ' ' for c in unicodedata.normalize('NFKD', text.replace('’', "'")))


def tokens(text):
    """[(word, end)] split exactly as engine/speech.js does."""
    t = plain(text)
    out = []
    for m in re.finditer(r"([A-Za-z']+)([^A-Za-z']*)", t):
        w, tail = m[1].strip("'"), m[2]
        if w: out.append((w, '?' if '?' in tail else '!' if '!' in tail else '.' if '.' in tail else ',' if re.search(r'[,;:]|--', tail) else ''))
    return out


def spoken(text):
    """-> [(word, end, phonemes)]. Stutters ('G-get') sound as the first consonant of the word."""
    T = tokens(text); P = [pronounce(w) for w, _ in T]
    for i, m in enumerate(m for m in re.finditer(r"[A-Za-z']+", plain(text)) if m[0].strip("'")):
        if m[0].lower() == "'cause": P[i] = pronounce('because')   # speak.py has it said in full
    # An accented letter splits a word in two for the engine; share the whole word's sounds between the halves.
    i = 0
    for m in re.finditer(r"[^\W\d_]+(?:'[^\W\d_]+)*", text.replace('’', "'")):
        parts = tokens(m[0])
        if len(parts) > 1 and [w for w, _ in parts] == [w for w, _ in T[i:i + len(parts)]]:
            whole = pronounce(''.join(c for c in unicodedata.normalize('NFKD', m[0]) if ord(c) < 128)); at = 0; tot = sum(len(w) for w, _ in parts); seen = 0
            for k, (w, _) in enumerate(parts):
                seen += len(w); b = len(whole) if k == len(parts) - 1 else min(len(whole) - (len(parts) - 1 - k), max(at + 1, round(len(whole) * seen / tot)))
                P[i + k] = whole[at:b] or ['AH0']; at = b
        i += len(parts)
    for i in range(len(T) - 2, -1, -1):
        a, b = T[i][0].lower(), T[i + 1][0].lower()
        if len(a) <= 2 and b.startswith(a) and re.search(re.escape(T[i][0]) + '-' + re.escape(T[i + 1][0]), text, re.I) and a not in ('i', 'a', 'no', 'so', 'go', 'oh', 'ha', 'ho', 'he', 'we', 'me', 'my', 'to', 'in', 'on', 'is', 'it'):
            P[i] = [P[i + 1][0], 'AH0'] if P[i + 1][0].rstrip('012') not in VOWELS else [P[i + 1][0]]
    return [(w, e, p) for (w, e), p in zip(T, P)]


# ------------------------------------------------------------------ alignment
def fetch():
    if not os.path.exists(M + '/model.safetensors'):
        from huggingface_hub import snapshot_download
        snapshot_download(MODEL[0], revision=MODEL[1], local_dir=M, allow_patterns=['config.json', 'model.safetensors', 'vocab.json'])


def model():
    if 'm' not in _c:
        import torch, transformers
        from transformers import Wav2Vec2ForCTC
        transformers.logging.set_verbosity_error(); transformers.logging.disable_progress_bar()
        torch.set_num_threads(int(os.environ.get('LIPS_THREADS', os.cpu_count() or 4)))
        _c['m'] = Wav2Vec2ForCTC.from_pretrained(M).eval(); _c['v'] = json.load(open(M + '/vocab.json'))
    return _c['m'], _c['v']


def posteriors(x):
    """-> log-probabilities per 20 ms over PHONES, with silence last."""
    import torch
    m, V = model(); x = np.pad(x, (1600, 1600)); x = (x - x.mean()) / (x.std() + 1e-7)
    with torch.inference_mode(): z = torch.log_softmax(m(torch.from_numpy(x.astype(np.float32))[None]).logits[0], -1).numpy()
    z = z[5:-5] if len(z) > 12 else z
    col = lambda *s: np.logaddexp.reduce(np.stack([z[:, V[q]] for q in s]), 0)
    E = np.stack([col(IPA[p], 'ɾ') if p in ('T', 'D') else col(IPA[p]) for p in PHONES] + [col('[PAD]')], 1)
    return E


def viterbi(E, seq, wild=None, near=None):
    """CTC forced alignment. -> [(first frame, last frame)] per phone, or None.
    `near` gives (first, last) frames within which each phone is expected."""
    T, n = len(E), len(seq); S = 2 * n + 1; blank = len(PHONES)
    if not n or T < n: return None
    lab = np.full(S, blank); lab[1::2] = seq
    em = E[:, lab].copy()
    if near is not None:
        t = np.arange(T)[:, None]; lo, hi = np.array(near, float).T
        em[:, 1::2] -= 30. * ((t < lo) | (t > hi))
    if wild is not None:   # sounds before and after the words are allowed
        em[:, 0] = np.maximum(em[:, 0], wild); em[:, -1] = np.maximum(em[:, -1], wild)
    skip = np.zeros(S, bool); skip[3::2] = lab[3::2] != lab[1:-2:2]
    NEG = -1e9; dp = np.full(S, NEG); dp[0] = em[0, 0]; dp[1] = em[0, 1]; bp = np.zeros((T, S), np.int8); ar = np.arange(S)
    for t in range(1, T):
        b = np.concatenate([[NEG], dp[:-1]]); c = np.where(skip, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        st = np.stack([dp, b, c]); k = st.argmax(0); bp[t] = k; dp = st[k, ar] + em[t]
    s = S - 1 if dp[S - 1] > dp[S - 2] else S - 2; path = np.zeros(T, int)
    for t in range(T - 1, -1, -1): path[t] = s; s -= int(bp[t, s])
    out = [[-1, -1] for _ in seq]
    for t, s in enumerate(path):
        if s % 2:
            q = out[s // 2]
            if q[0] < 0: q[0] = t
            q[1] = t
    return None if any(q[0] < 0 for q in out) else out


def energy(a, sr=24000):
    n = sr // 100; m = len(a) // n
    return 10 * np.log10((a[:m * n].reshape(m, n) ** 2).mean(1) + 1e-10) if m else np.array([-100.])


def spans(marks, ph, owner, e, total, ends=()):
    """Turns the recogniser's marks into [t0, t1] for each phone, using the energy to find where speech stops."""
    top = np.percentile(e, 95); sm = np.convolve(np.pad(e, 1, mode='edge'), np.ones(3) / 3, 'valid'); n = len(marks)
    start = [max(0, marks[0] - LEAD(ph[0]))] + [between(ph[i - 1], ph[i], marks[i - 1], marks[i]) for i in range(1, n)]
    for i in range(1, n): start[i] = max(start[i], start[i - 1] + .02)
    end = [0.] * n
    floor = lambda p: top - (26 if p in HISS or p == 'DH' else 20)
    def run(t, lim, d, fl):   # how far sound continues from t toward lim
        k = int(t * 100); stop = int(lim * 100)
        while (k < stop if d > 0 else k > stop) and 0 <= k < len(sm) and (sm[max(0, k - 2):k + 3] > fl).any(): k += d
        return k / 100
    most = lambda p: 3. if p in VOWELS else .5 if p in ('M', 'N', 'NG', 'S', 'SH', 'Z', 'F', 'L') else .15 if p in STOPS else .25
    start[0] = max(0, run(start[0], max(0, start[0] - .03), -1, top - 24))
    for i in range(n):
        nxt = start[i + 1] if i + 1 < n else total; p = ph[i]
        if i + 1 < n:
            gap = nxt - marks[i]; punct = owner[i] != owner[i + 1] and owner[i] < len(ends) and ends[owner[i]]
            if (owner[i] == owner[i + 1] and gap < .4) or gap < (.14 if punct else .16): end[i] = nxt; continue
            # the longest quiet stretch between the two sounds, if there is one
            q = ph[i + 1]; inner = owner[i] == owner[i + 1]; fl = top - (30 if inner else 18 if punct or gap > .35 else 24)
            a, b = int((marks[i] + .04) * 100), min(len(sm), int((marks[i + 1] - .01) * 100)); best, k = (0, 0), a
            while k < b:
                if sm[k] > fl: k += 1; continue
                j = k
                while j < b and sm[j] <= fl: j += 1
                if j - k > best[1] - best[0]: best = (k, j)
                k = j
            if best[1] - best[0] < (25 if inner else 13 if q in STOPS else 9):
                end[i] = nxt if inner or p in VOWELS or nxt - start[i] < most(p) + .15 else min(nxt, start[i] + most(p)); continue
            end[i] = max(marks[i] + .03, min(best[0] / 100 + .01, marks[i] + most(p) + .05))
            on = best[1] / 100; nxt = marks[i + 1] - LEAD(q)
            start[i + 1] = max(end[i], max(on - .03, nxt - .03) if q in STOPS else min(marks[i + 1] - .02, max(on, nxt - .05)))
            continue
        stop = run(marks[i] + .04, min(nxt, marks[i] + most(p)), 1, floor(p))
        end[i] = min(nxt, max(marks[i] + .04, stop + .02))
    return [[s, max(s + .02, t)] for s, t in zip(start, end)]


def hear(a, sr=24000):
    """What the recogniser hears in a clip, for `measure(..., E=)`."""
    if len(a) < sr * .15: return np.zeros((0, len(PHONES) + 1), np.float32)
    return posteriors(soxr.resample(a, sr, 16000).astype(np.float32))


def fuse(sp, fine, marks):
    """Takes the finer boundaries of a second aligner wherever it agrees with the recogniser's marks."""
    n = len(sp)
    ok = [fine[i][0] - .05 <= marks[i] <= fine[i][1] + .05 and abs(fine[i][0] - sp[i][0]) < .2 and abs(fine[i][1] - sp[i][1]) < .25 for i in range(n)]
    # a lone agreeing sound in a stretch that disagrees is chance
    ok = [ok[i] and (n == 1 or (i and ok[i - 1]) or (i + 1 < n and ok[i + 1])) for i in range(n)]
    out = [list(fine[i][:2]) if ok[i] else list(sp[i]) for i in range(n)]
    for i in range(1, n):
        if ok[i] == ok[i - 1]: continue
        a, b = out[i - 1], out[i]
        joined = sp[i][0] - sp[i - 1][1] < .005 and fine[i][0] - fine[i - 1][1] < .005
        if joined or a[1] > b[0]:
            t = (a[1] + b[0]) / 2; t = min(max(t, a[0] + .02), max(a[0] + .02, b[1] - .02)); a[1] = b[0] = t
    for i in range(n):
        if i: out[i][0] = max(out[i][0], out[i - 1][1])
        out[i][1] = max(out[i][1], out[i][0] + .02)
    return out


def align(a, W, sr=24000, E=None, fine=None, near=None):
    """-> ([[t0, t1, phone, word index]], confidence 0..1) or (None, 0).
    `fine` holds spans from mfa.py for the same phones; `near` holds where each is expected."""
    ph, owner = [], []
    for i, (_, _, P) in enumerate(W):
        for p in P: ph.append(p.rstrip('012')); owner.append(i)
    if not ph or len(a) < sr * .15: return None, 0
    if E is None: E = hear(a, sr)
    seq = [IDX[p] for p in ph]; hop = len(a) / sr / max(1, len(E))
    path = viterbi(E, seq, near=[((p - .4) / hop, (q + .4) / hop) for p, q in near]) if near else viterbi(E, seq, E[:, :-1].max(1) - 4)
    if path is None: return None, 0
    conf = float(np.mean([np.exp(E[i:j + 1, q].max()) for (i, j), q in zip(path, seq)]))
    marks = [i * hop for i, _ in path]
    sp = spans(marks, ph, owner, energy(a, sr), len(a) / sr, [w[1] for w in W])
    if fine and len(fine) == len(sp): sp = fuse(sp, fine, marks)
    return [[s, t, p, o] for (s, t), p, o in zip(sp, ph, owner)], conf


def spread(P, t0, t1):
    w = [USUAL(p.rstrip('012')) * (1.3 if p.endswith('1') else .8 if p.endswith('0') else 1) for p in P]; tot = sum(w) or 1; out, t = [], t0
    for p, k in zip(P, w):
        d = (t1 - t0) * k / tot; out.append([t, t + d, p.rstrip('012')]); t += d
    return out


DIPH = {'AY', 'AW', 'EY', 'OW', 'OY'}


def sung(notes):
    """notes: [[t, len, [phonemes], word index, [(t, len, midi)], on the beat]] -> segments.
    Consonants stay short, a little ahead of the beat, and the vowel fills the note."""
    out = []
    for t, d, P, o, *_ in notes:
        base = [p.rstrip('012') for p in P]; v = next((i for i, p in enumerate(base) if p in VOWELS), None); t = max(0, t - .04)
        if v is None: out += [[*s, o] for s in spread(P, t, t + d)]; continue
        c = min(.07, d * .4 / max(1, len(base) - 1)); at = t
        for i, p in enumerate(base):
            L = d - c * (len(base) - 1) if i == v else c; out.append([at, at + L, p, o]); at += L
    return out


def lyrics(notes):
    """The sung words as `spoken` gives them."""
    W = {}
    for _, _, P, o, *_ in notes: W.setdefault(o, []).extend(P)
    return [('', '', W.get(i, [])) for i in range(max(W) + 1 if W else 0)]


def linger(segs):
    """A held diphthong lingers on its first sound."""
    out = []
    for s, t, p, o in segs:
        if p in DIPH and t - s > .4: out += [[s, t - .4, {'A': 'AA', 'E': 'EH', 'O': 'AO'}[p[0]], o], [t - .4, t, p, o]]
        else: out.append([s, t, p, o])
    return out


def sung_pitch(notes, n):
    f = np.zeros(n)
    for *_, tune, _ in notes:
        for t, d, m in tune: f[max(0, int(t * 100)):max(0, int((t + d) * 100))] = 440 * 2 ** ((m - 69) / 12)
    return f


def sung_stress(W, notes, want):
    out = [.3] * len(W); ms = [n[4][0][2] for n in notes]; mid = np.median(ms) if ms else 60
    for t, d, P, o, tune, on in notes:
        if o >= len(W): continue
        sc = (.7 if on else .3) + .03 * (tune[0][2] - mid) + .08 * min(1.5, d)
        out[o] = max(out[o], float(np.clip(sc, .1, .9)))
    for i in want: out[i] = max(.85, min(1, out[i] + .2))
    return out


# ------------------------------------------------------------------ pitch and stress
def f0(a, sr, norm):
    import parselmouth
    n = int(np.ceil(len(a) / sr * 100))
    try:
        lo = max(55, norm * .5) if norm else 65; hi = min(1100, max(400, norm * 3.5)) if norm else 700
        p = parselmouth.Sound(a.astype(np.float64), sr).to_pitch_ac(time_step=.01, pitch_floor=lo, pitch_ceiling=hi, octave_jump_cost=.6)
        xs, v = p.xs(), p.selected_array['frequency']
        if not len(xs): return np.zeros(n)
        k = np.clip(np.searchsorted(xs, np.arange(n) / 100 + .005), 0, len(xs) - 1); out = v[k].copy()
        out[(np.arange(n) / 100 < xs[0] - .01) | (np.arange(n) / 100 > xs[-1] + .01)] = 0
        return out
    except Exception: return np.zeros(n)


def pitch_curve(f, norm):
    """Semitones around the speaker's norm, squeezed into -1..1, one value per 80 ms."""
    v = f[f > 0]; n = max(1, -(-len(f) // 8))
    if len(v) < 8: return np.zeros(n), np.zeros(n, bool)
    mid = np.median(v); ref = norm or mid
    # a third of the line's overall shift is kept, so a raised voice reads higher without pinning the curve
    ref = mid * 2 ** (np.clip(12 * np.log2(ref / mid) / 3, -2.5, 2.5) / 12)
    st = np.where(f > 0, 12 * np.log2(np.maximum(f, 1) / ref), 0)
    # wide, swooping voices are scaled down a little; flat ones stay flat
    k = float(np.clip((np.percentile(st[f > 0], 90) - np.percentile(st[f > 0], 10)) * .8, 7, 14))
    out, on = np.zeros(n), np.zeros(n, bool)
    for i in range(n):
        sl = slice(max(0, i * 8 - 6), i * 8 + 7); w = st[sl][f[sl] > 0]
        if len(w) >= 3: out[i] = np.tanh(np.median(w) / k); on[i] = True
    sm = out.copy()
    for i in range(n):
        if on[i]:
            nb = [out[q] for q in (i - 1, i + 1) if 0 <= q < n and on[q]]
            sm[i] = (2 * out[i] + sum(nb)) / (2 + len(nb))
    return sm, on


def stresses(W, segs, e, f, want):
    """-> stress 0..1 per word."""
    feats = []
    for i, (w, end, P) in enumerate(W):
        S = [s for s in segs if s[3] == i]
        if not S: feats.append(None); continue
        vs = [k for k, p in enumerate(P) if p.rstrip('012') in VOWELS]
        k = next((k for k in vs if P[k].endswith('1')), vs[0] if vs else 0)
        s = S[min(k, len(S) - 1)] if len(S) == len(P) else max(S, key=lambda q: q[1] - q[0])
        a, b = int(s[0] * 100), max(int(s[0] * 100) + 1, int(s[1] * 100))
        E = e[a:b]; F = f[a:b]; F = F[F > 0]
        last = bool(end) or i == len(W) - 1
        feats.append((float(np.max(E)) if len(E) else -80, 12 * np.log2(np.percentile(F, 80)) if len(F) else None,
                      np.log(max(.03, s[1] - s[0]) / USUAL(s[2]) / (1.4 if last else 1)), s[0]))
    def z(col):
        # loudness and pitch drift down over a line, so compare against that drift
        v = np.array([(q[3], q[col]) for q in feats if q and q[col] is not None])
        if len(v) < 2: return lambda q: 0.
        k, m = np.polyfit(v[:, 0], v[:, 1], 1) if len(v) >= 5 and col < 2 else (0., v[:, 1].mean())
        k = min(0., k); m = v[:, 1].mean() - k * v[:, 0].mean()
        sd = max((v[:, 1] - m - k * v[:, 0]).std(), (2., 1.5, .25)[col])
        return lambda q: 0. if q[col] is None else float(np.clip((q[col] - m - k * q[3]) / sd, -2.5, 2.5))
    Z = [z(c) for c in range(3)]; out = []
    for i, ((w, end, P), q) in enumerate(zip(W, feats)):
        b = w.lower(); prior = .2 if b in SMALL else .5 if any(p.endswith('1') for p in P) else .4
        sc = float(np.clip(prior + (.2 * (.4 * Z[0](q) + .35 * Z[1](q) + .25 * Z[2](q)) if q else 0), .05, .82))
        if i in want: sc = max(.88, min(1, sc + .4))
        out.append(sc)
    if out and max(out) < .7: out[int(np.argmax(out))] = .75
    return out


def marked(stress, W):
    """-> indices of the words the writer stressed. `stress` is the line's `stress` field, or (prompt with <emphasis> tags, field)."""
    prompt, field = stress if isinstance(stress, (tuple, list)) and len(stress) == 2 and '<' in str(stress[0]) else ('', stress[1] if isinstance(stress, tuple) else stress)
    words = [w.lower() for w, *_ in W]; out = set()
    norm = lambda w: {'farkwad': 'farquaad', "farkwad's": "farquaad's", 'missus': 'mrs', 'mister': 'mr', 'tah': 'ta', 'because': 'cause' if 'cause' in words else 'because', 'woo': 'whoo', 'hi': 'hai' if 'hai' in words else 'hi'}.get(w, w)
    if prompt:
        body = re.sub(r'\[[^\]]*\]', ' ', prompt.split('Line:')[-1]); k = 0
        for n, part in enumerate(re.split(r'</?emphasis>', body)):
            for w, _ in tokens(part):
                w = norm(w.lower())
                for q in range(k, min(len(words), k + 4)):
                    if words[q] == w:
                        k = q + 1
                        if n % 2: out.add(q)
                        break
    if out: return out
    s = ' '.join(field) if isinstance(field, list) else str(field or '')
    for part in s.split(','):
        want = [w.lower() for w, _ in tokens(part)]
        for i in range(len(words) - len(want) + 1):
            if want and words[i:i + len(want)] == want: out |= set(range(i, i + len(want))); break
    return out


# ------------------------------------------------------------------ encoding
def num(v):
    v = max(0, int(round(v))); return ABC[63] * (v // 63) + ABC[v % 63]


def encode(words):
    """words: [(stress, [[t0, t1, phone], ...])] -> string."""
    out, at = [], 0
    cs = lambda t: int(round(t * 100))
    for st, S in words:
        S = [q for k, s in enumerate(S) for q in ([[S[k - 1][1], s[0], '']] if k and cs(s[0]) > cs(S[k - 1][1]) + 1 else []) + [s]]
        t0 = max(at, cs(S[0][0])) if S else at
        out += [num(t0 - at), ABC[int(round(np.clip(st, 0, 1) * 63))], num(len(S))]; at = t0
        for s, t, p in S:
            e = max(at + 1, cs(t)); out += [ABC[IDX.get(p, len(PHONES))], num(e - at)]; at = e
    return ''.join(out)


def encode_pitch(c, on):
    return ''.join(ABC[1 + int(round((v + 1) / 2 * 62))] if o else ABC[0] for v, o in zip(c, on))


def outside(segs, e, E=None, hop=.02):
    """Sound the words don't cover, such as a laugh or a sigh before the line."""
    top = np.percentile(e, 95); free = e > top - 20
    for s, t, *_ in segs: free[max(0, int(s * 100) - 5):int(t * 100) + 5] = False
    out, i = [], 0
    while i < len(free):
        if not free[i]: i += 1; continue
        j = i
        while j < len(free) and free[j:j + 4].any(): j += 1
        mid = segs and segs[0][0] * 100 < i < segs[-1][1] * 100
        if j - i >= (15 if mid else 6) and (not mid or e[i:j].max() > top - 12):
            p = 'AH'
            if E is not None and len(E):
                w = np.exp(E[int(i / 100 / hop):int(j / 100 / hop) + 1, :15]).max(0) if int(i / 100 / hop) < len(E) else np.zeros(15)
                if w.max() > .3: p = PHONES[int(w.argmax())]
                elif e[i:j].max() > top - 8: p = 'AA'
            out.append([i / 100, j / 100, p])
        i = j
    return out


def loudness(a, sr=24000, late=0.):
    """0..1 every 40 ms, each value centred on its moment."""
    n = sr // lips.FPS; x = np.concatenate([np.zeros(n // 2 + int(late * sr), np.float32), a]); m = -(-len(a) // n)
    x = np.pad(x, (0, max(0, m * n - len(x))))[:m * n]
    e = 10 * np.log10((x.reshape(m, n) ** 2).mean(1) + 1e-10)
    top = np.percentile(e, 95); return np.clip((e - (top - 30)) / 30, 0, 1) ** 1.3


def measure(a, text, stress=None, norm=0, sr=24000, notes=None, E=None, late=0., fine=None):
    """-> dict(env, phones, pitch, conf). `notes` gives sung timing; `E` is the output of hear() if already at hand;
    `fine` holds spans from mfa.py; `late` moves the whole track later, to match what a decoder plays."""
    W = spoken(text); e = energy(a, sr); total = len(a) / sr; want = marked(stress, W)
    v = loudness(a, sr, late)
    if notes:
        segs, conf = sung(notes), 1.
        if E is not None:   # singers stray from the notes, so follow what was sung
            got, conf = align(a, lyrics(notes), sr, E, fine, [(s, t) for s, t, *_ in segs])
            if got and conf > .25: segs = got
        segs = linger(segs)
    else:
        if E is None: E = hear(a, sr)
        segs, conf = align(a, W, sr, E, fine)
    if segs is None:
        on = np.where(e > np.percentile(e, 95) - 30)[0]; t0, t1 = (on[0] / 100, (on[-1] + 1) / 100) if len(on) else (0, total)
        L = np.cumsum([0] + [len(w) for w, _, _ in W]) / max(1, sum(len(w) for w, _, _ in W))
        segs = [[*s, i] for i, (_, _, P) in enumerate(W) for s in spread(P, t0 + (t1 - t0) * L[i], t0 + (t1 - t0) * L[i + 1])]
    segs = [[s, min(t, total), p, o] for s, t, p, o in segs if s < total - .01]
    for x, y in zip(segs, segs[1:]):   # inside a word one sound runs into the next
        if x[3] == y[3] and (notes or y[0] - x[1] < .15): x[1] = y[0]
    f = sung_pitch(notes, int(np.ceil(total * 100))) if notes else f0(a, sr, norm)
    c, on = pitch_curve(np.concatenate([np.zeros(int(round(late * 100))), f]), norm)
    st = sung_stress(W, notes, want) if notes else stresses(W, segs, e, f, want)
    by = [[] for _ in W]
    for s, t, p, o in segs:
        if o < len(W): by[o].append([s + late, t + late, p])
    extra = [] if notes else [[s + late, t + late, p] for s, t, p in outside(segs, e, E, total / max(1, len(E)))]
    phones = encode(list(zip(st, by))) + ('~' + encode_extra(extra) if extra else '')
    return dict(env=''.join(lips.LEVELS[int(round(x * 31))] for x in v), phones=phones, pitch=encode_pitch(c, on), conf=round(conf, 3))


def decode(phones):
    """-> ([(stress, [[t0, t1, phone], ...])], [[t0, t1, phone], ...])"""
    main, _, rest = phones.partition('~')
    def reader(s):
        it = iter(ABC.index(ch) for ch in s)
        def num():
            v = 0
            while True:
                d = next(it); v += d
                if d < 63: return v
        return it, num
    it, num = reader(main); words, at = [], 0
    try:
        while True:
            at += num(); st = next(it) / 63; S = []
            for _ in range(num()):
                p = next(it); d = num()
                if p < len(PHONES): S.append([at / 100, (at + d) / 100, PHONES[p]])
                at += d
            words.append((st, S))
    except StopIteration: pass
    it, num = reader(rest); extra, at = [], 0
    try:
        while True:
            at += num(); p = PHONES[next(it)]; d = num(); extra.append([at / 100, (at + d) / 100, p]); at += d
    except StopIteration: pass
    return words, extra


def encode_extra(extra):
    out, at = [], 0
    for s, t, p in extra:
        t0 = max(at, int(round(s * 100))); e = max(t0 + 1, int(round(t * 100))); out += [num(t0 - at), ABC[IDX[p]], num(e - t0)]; at = e
    return ''.join(out)
