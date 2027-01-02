"""Lip sync for a finished line: a loudness envelope, a track of mouth shapes and word times.

Shapes: A open, E mid, I wide, O round, U pursed, M closed (m b p, silence), F lip under teeth (f v).
The envelope is one character per frame from ALPHABET (0..31); the shapes are run lengths such as 'M3A4E2'.
"""
import difflib, re, unicodedata
import numpy as np
from scipy import signal

HZ = 25
ALPHABET = '0123456789abcdefghijklmnopqrstuv'

# Spelling -> shapes. Lower-case letters are consonants that only colour the mouth a little.
WORDS = {'one': 'UAE', 'once': 'UAE', 'two': 'U', 'who': 'U', 'whom': 'UM', 'whose': 'U', 'you': 'IU', 'your': 'IO', "you're": 'IO', 'to': 'U', 'do': 'U', 'of': 'AF',
         'the': 'E', 'a': 'A', 'i': 'AI', "i'm": 'AIM', "i've": 'AIF', "i'll": 'AI', 'are': 'A', 'was': 'UA', 'were': 'UE', 'what': 'UA', 'said': 'E', 'says': 'E',
         'have': 'AF', 'give': 'IF', 'live': 'IF', 'love': 'AF', 'move': 'MUF', 'come': 'AM', 'some': 'AM', 'done': 'A', 'gone': 'O', 'none': 'A', 'eye': 'AI', 'eyes': 'AI',
         'people': 'MIMU', 'women': 'UIME', 'woman': 'UMA', 'busy': 'MII', 'any': 'EI', 'many': 'MEI', 'been': 'MI', 'does': 'A', 'great': 'EI', 'heart': 'A', 'friend': 'FE',
         'again': 'AE', 'because': 'MIO', 'sure': 'UO', 'sugar': 'UA', 'through': 'U', 'though': 'OU', 'thought': 'O', 'enough': 'IAF', 'rough': 'AF', 'tough': 'AF',
         'laugh': 'AF', 'cough': 'OF', 'oh': 'OU', 'no': 'OU', 'so': 'OU', 'go': 'OU', 'okay': 'OUEI', 'is': 'I', 'his': 'I', 'this': 'I', 'yes': 'IE', 'me': 'MI', 'he': 'I',
         'she': 'I', 'we': 'UI', 'be': 'MI', 'my': 'MAI', 'by': 'MAI', 'why': 'UAI', 'our': 'AU', 'hour': 'AU', 'four': 'FO', 'eight': 'EI', 'buy': 'MAI', 'guy': 'AI',
         'shrek': 'UE', 'fiona': 'FIOA', 'donkey': 'OI', 'puss': 'MU', 'put': 'MU', 'push': 'MU', 'pull': 'MU', 'full': 'FU', 'could': 'U', 'would': 'UU', 'should': 'U',
         'know': 'OU', 'now': 'AU', 'how': 'AU', 'wow': 'UAU', 'cow': 'AU', 'ow': 'AU', 'ouch': 'AU', 'ooh': 'U', 'ew': 'IU', 'hmm': 'M', 'mm': 'M', 'mmm': 'M', 'hmph': 'MF'}
RULES = [('eau', 'U'), ('iage', 'I'), ('tion', 'UE'), ('sion', 'UE'), ('ough', 'O'), ('augh', 'O'), ('eigh', 'EI'), ('igh', 'AI'), ('ture', 'UE'), ('sure', 'UE'), ('ph', 'F'), ('wh', 'U'), ('qu', 'U'),
         ('sch', 'e'), ('sh', 'u'), ('ch', 'u'), ('tch', 'u'), ('th', 'e'), ('ck', 'e'), ('ng', 'e'), ('gh', ''), ('kn', 'e'), ('wr', 'u'), ('mb$', 'M'), ('dg', 'u'),
         ('ee', 'I'), ('ea', 'I'), ('ie$', 'AI'), ('ie', 'I'), ('ei', 'EI'), ('ey$', 'I'), ('oo', 'U'), ('ou', 'AU'), ('ow$', 'OU'), ('ow', 'AU'), ('oa', 'OU'), ('oe', 'OU'),
         ('oi', 'OI'), ('oy', 'OI'), ('ai', 'EI'), ('ay', 'EI'), ('au', 'O'), ('aw', 'O'), ('ew', 'U'), ('eu', 'U'), ('ue', 'U'), ('ui', 'U'),
         ('ar', 'A'), ('or', 'O'), ('er', 'E'), ('ir', 'E'), ('ur', 'E'), ('all', 'O'), ('alk', 'O'), ('wa', 'UO'), ('old', 'OU'), ('ind', 'AI'), ('ild', 'AI')]
LONG = {'a': 'EI', 'i': 'AI', 'o': 'OU', 'u': 'U', 'e': 'I'}
ONE = {'a': 'A', 'e': 'E', 'i': 'I', 'o': 'O', 'u': 'A', 'y': 'I', 'm': 'M', 'b': 'M', 'p': 'M', 'f': 'F', 'v': 'F', 'w': 'u', 'r': 'u', 'j': 'u'}
OPEN = {'A': 1.0, 'E': 0.8, 'I': 0.62, 'O': 0.85, 'U': 0.55, 'M': 0.0, 'F': 0.3}


def norm(w):
    w = unicodedata.normalize('NFKD', w.lower().replace('’', "'")).encode('ascii', 'ignore').decode()
    return re.sub(r"[^a-z0-9']", '', w).strip("'")


def shapes(word):
    """-> [(shape, weight)] for one written word."""
    w = norm(word)
    if not w: return []
    if w.isdigit():
        from num2words import num2words
        return [s for p in re.split(r'[ -]', num2words(int(w[:6]))) for s in shapes(p)]
    if w in WORDS: s = WORDS[w]
    else:
        w = re.sub(r"(.)\1{2,}", r'\1\1', w.replace("'", ''))
        if re.fullmatch(r'h?m+p?h?', w): s = 'M'
        elif re.fullmatch(r'[aeiou]+h*', w) and len(set(w.rstrip('h'))) == 1: s = {'a': 'A', 'e': 'E', 'i': 'I', 'o': 'O', 'u': 'A'}[w[0]]
        else:
            s, i, magic = '', 0, re.search(r'([aeiou])([b-df-hj-np-tv-z])e(s|d)?$', w) if len(w) > 3 else None
            end = len(w)
            if magic or (len(w) > 3 and re.search(r'[b-df-hj-np-tv-z]e$', w) and re.search('[aeiouy]', w[:-2]) and not w.endswith('le')): end = w.rfind('e')
            while i < end:
                if magic and i == magic.start(1): s += LONG[w[i]]; i += 1; continue
                for a, b in RULES:
                    a2 = a.rstrip('$')
                    if w.startswith(a2, i) and (not a.endswith('$') or i + len(a2) == len(w)) and (a not in ('kn', 'wr') or i == 0):
                        s += b; i += len(a2); break
                else:
                    c = w[i]
                    if c == 'y' and i == 0: s += 'i'
                    elif c == 'y' and not re.search('[aeiou]', w): s += 'AI'
                    elif c == 'o' and i == len(w) - 1: s += 'OU'
                    elif c == 'u' and i < len(w) - 1 and w[i + 1] not in 'aeiou' and (i + 2 < len(w) and w[i + 2] in 'aeiou'): s += 'U'
                    else: s += ONE.get(c, 'e')
                    i += 1
            if w.endswith('re') and end < len(w) and not magic: s += 'E'
    out = []
    for c in s:
        wt = 2.2 if c in 'AEIOU' else 1.1 if c in 'MF' else 0.8
        if out and out[-1][0] == c: continue
        out.append((c, wt))
    return out or [('E', 2.0)]


def tokens(text):
    return [t for t in re.split(r'[\s—–/]+', text.replace('...', ' ').replace('…', ' ')) if norm(t)]


def align(text, heard, t0, t1):
    """Times for the written words from the recognised ones. heard: [(word, start)]."""
    W = tokens(text)
    if not W: return []
    A, B = [norm(w) for w in W], [norm(w) for w, _ in heard]
    T = [None] * len(W)
    for a, b, n in difflib.SequenceMatcher(None, A, B, autojunk=False).get_matching_blocks():
        for k in range(n): T[a + k] = heard[b + k][1]
    if all(t is None for t in T) and heard:
        T[0] = heard[0][1]
        if len(W) > 1 and len(heard) > 1: T[-1] = heard[-1][1]
    wt = [len(a) + 1.5 for a in A]
    anchors = [(-1, t0 - 0.0)] + [(i, t) for i, t in enumerate(T) if t is not None] + [(len(W), t1)]
    if T[0] is None: T[0] = t0; anchors.insert(1, (0, t0))
    for (i, a), (j, b) in zip(anchors, anchors[1:]):
        if j - i < 2 or i < 0: continue
        tot, acc = sum(wt[i:j]), wt[i]
        for k in range(i + 1, j): T[k] = a + (b - a) * acc / tot; acc += wt[k]
    out, last = [], 0.0
    for t, w in zip(T, W):
        last = max(last, min(t, t1)); out.append((round(last, 2), w))
    return out


def envelope(x, sr):
    y = signal.sosfilt(signal.butter(2, [150, 4000], 'band', fs=sr, output='sos'), x)
    h = sr // HZ; n = max(1, int(np.ceil(len(x) / h)))
    y = np.pad(y, (0, n * h - len(y)))
    e = 10 * np.log10((y.reshape(n, h) ** 2).mean(1) + 1e-10)
    top = np.percentile(e, 95)
    v = np.clip((e - (top - 30)) / 28, 0, 1) ** 1.3
    # bring out syllables: dip between them so the jaw moves with each one
    sm = np.convolve(np.pad(v, 3, mode='edge'), np.ones(7) / 7, 'valid')
    v = np.clip(v + 0.8 * (v - sm), 0, 1) * (v > 0.05)
    return v


def track(x, sr, text, heard):
    """-> (envelope string, shape string, [[seconds, word]])"""
    v = envelope(x, sr); n = len(v)
    on = np.where(v > 0.08)[0]
    t0, t1 = (on[0] / HZ, (on[-1] + 1) / HZ) if len(on) else (0, n / HZ)
    words = align(text, heard, t0, t1)
    S = ['M'] * n; kept = set()
    for i, (t, w) in enumerate(words):
        a = int(round(t * HZ)); b = int(round((words[i + 1][0] if i + 1 < len(words) else t1) * HZ))
        b = min(n, max(a + 1, b))
        seg = np.where(v[a:b] > 0.06)[0]
        if len(seg): b = min(b, a + seg[-1] + 1 + (1 if i + 1 == len(words) else 0))
        b = min(b, a + int(HZ * (0.25 + 0.13 * len(w))))
        sh = shapes(w); tot = sum(q for _, q in sh); acc = 0.0; span = b - a
        if span <= 0: continue
        # consonants take the colour of the vowel beside them
        vow = [c if c.isupper() else next((d for d, _ in sh[k:] if d in 'AEIOU'), next((d for d, _ in sh[:k][::-1] if d in 'AEIOU'), 'E')) for k, (c, _) in enumerate(sh)]
        vow = ['U' if c == 'u' and d not in 'OU' and k == 0 else d for k, ((c, _), d) in enumerate(zip(sh, vow))]
        for (c, q), d in zip(sh, vow):
            i0, i1 = a + int(acc / tot * span), a + int((acc + q) / tot * span); acc += q
            if c in 'MF' and i1 == i0: i1 = min(n, i0 + 1)
            if c == 'M': i1 = min(i1, i0 + 3)
            for f in range(i0, min(n, i1)):
                if c not in 'MF' and S[f] in 'MF' and f in kept: continue
                S[f] = d
                if c in 'MF': kept.add(f)
            if c == 'M':
                for f in range(i1, min(n, a + int(acc / tot * span))): S[f] = 'E'
    quiet = v <= 0.06
    for f in range(n):
        if quiet[max(0, f - 2):f + 3].all() or (quiet[f] and S[f] == 'F' and quiet[max(0, f - 1):f + 2].all()): S[f] = 'M'
        elif v[f] > 0.3 and S[f] == 'M' and not words: S[f] = 'A' if v[f] > 0.6 else 'E'
    # voiced frames no word claimed (a laugh, a sigh) follow loudness
    for f in range(n):
        if S[f] == 'M' and v[f] > 0.35:
            near = [S[g] for g in range(max(0, f - 3), min(n, f + 4)) if S[g] != 'M']
            if not near: S[f] = 'A' if v[f] > 0.65 else 'E'
    out = np.array([v[f] * (0.45 + 0.55 * OPEN[S[f]]) if S[f] != 'M' else min(v[f], 0.6) * 0.12 for f in range(n)])
    out = np.convolve(np.pad(out, 1, mode='edge'), [0.2, 0.6, 0.2], 'valid')
    env = ''.join(ALPHABET[int(round(q * 31))] for q in out)
    runs, k = [], 0
    while k < n:
        j = k
        while j < n and S[j] == S[k]: j += 1
        runs.append(f'{S[k]}{j - k}'); k = j
    return env, ''.join(runs), [[t, w.strip('"“”(),;:')] for t, w in words]
