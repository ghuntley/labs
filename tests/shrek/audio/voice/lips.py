"""Lip sync for a finished line: a loudness envelope and a track of mouth shapes.

Letters are aligned to the audio with a wav2vec2 CTC model; each word's pronunciation (CMU dictionary)
is spread over the span of its letters. Both tracks run at 25 frames a second.
"""
import json, os, re, subprocess, unicodedata
import numpy as np, soxr

M = os.path.join(os.environ.get('HV_HOME', '/tmp/hv'), 'm')
FPS = 25
SHAPES = 'rAEIOUMFL'          # r = rest
LEVELS = '0123456789abcdefghijklmnopqrstuv'
VIS = {'AA': 'A', 'AE': 'A', 'AH': 'A', 'AY': 'AI', 'AW': 'AU', 'EH': 'E', 'EY': 'EI', 'ER': 'E', 'IH': 'I', 'IY': 'I', 'OW': 'OU', 'OY': 'OI', 'AO': 'O', 'UH': 'U', 'UW': 'U',
       'M': 'M', 'B': 'M', 'P': 'M', 'F': 'F', 'V': 'F', 'L': 'L', 'TH': 'L', 'DH': 'L', 'W': 'U', 'R': 'U', 'SH': 'U', 'ZH': 'U', 'CH': 'U', 'JH': 'U'}
EXTRA = {'duloc': 'D UW1 L AA0 K', 'farquaad': 'F AA1 R K W AA0 D', 'farkwad': 'F AA1 R K W AA0 D', 'ogres': 'OW1 G ER0 Z', 'nonny': 'N AA1 N IY0', 'monsieur': 'M AH0 S Y ER1',
         'loo': 'L UW1', 'lo': 'L OW1', 'la': 'L AA1', 'lee': 'L IY1', 'shrek': 'SH R EH1 K', 'fiona': 'F IY0 OW1 N AH0', 'thelonius': 'TH AH0 L OW1 N IY0 AH0 S',
         'aye': 'AY1', 'wee': 'W IY1', 'ooh': 'UW1', 'oh': 'OW1', 'ah': 'AA1', 'whoa': 'W OW1', 'hey': 'HH EY1', 'yeah': 'Y AE1', 'gonna': 'G AA1 N AH0', 'gingy': 'JH IH1 N JH IY0'}
_c = {}
CTC = 'https://huggingface.co/onnx-community/wav2vec2-base-960h-ONNX/resolve/main/'
FETCH = {'ctc.onnx': CTC + 'onnx/model_quantized.onnx', 'ctc.json': CTC + 'vocab.json', 'cmudict.dict': 'https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict'}


def fetch():
    os.makedirs(M, exist_ok=True)
    for f, u in FETCH.items():
        if not os.path.exists(f'{M}/{f}'):
            subprocess.run(['curl', '-fsSL', '--retry', '5', '-o', f'{M}/{f}.part', u], check=True); os.replace(f'{M}/{f}.part', f'{M}/{f}')



def dictionary():
    if 'd' not in _c:
        d = {}
        for line in open(os.path.join(M, 'cmudict.dict')):
            w, *ph = line.split('#')[0].split()
            d.setdefault(re.sub(r'\(\d+\)$', '', w), ph)
        d.update({k: v.split() for k, v in EXTRA.items()}); _c['d'] = d
    return _c['d']


GUESS = [('tion', 'SH AH0 N'), ('igh', 'AY1'), ('ough', 'AO1'), ('tch', 'CH'), ('sch', 'SH'), ('ch', 'CH'), ('sh', 'SH'), ('th', 'TH'), ('ph', 'F'), ('wh', 'W'), ('ck', 'K'), ('ng', 'NG'), ('qu', 'K W'),
         ('ee', 'IY1'), ('ea', 'IY1'), ('oo', 'UW1'), ('ou', 'AW1'), ('ow', 'OW1'), ('oa', 'OW1'), ('ai', 'EY1'), ('ay', 'EY1'), ('oi', 'OY1'), ('oy', 'OY1'), ('au', 'AO1'), ('aw', 'AO1'),
         ('ie', 'IY1'), ('ei', 'EY1'), ('eu', 'UW1'), ('ar', 'AA1 R'), ('er', 'ER0'), ('ir', 'ER1'), ('ur', 'ER1'), ('or', 'AO1 R'), ('ll', 'L'), ('ss', 'S'), ('tt', 'T'), ('ff', 'F'), ('mm', 'M'), ('nn', 'N'), ('pp', 'P'), ('rr', 'R'), ('dd', 'D'), ('gg', 'G'), ('bb', 'B')]
ONE = dict(a='AE1', b='B', c='K', d='D', e='EH1', f='F', g='G', h='HH', i='IH1', j='JH', k='K', l='L', m='M', n='N', o='AA1', p='P', r='R', s='S', t='T', u='AH1', v='V', w='W', x='K S', y='IY0', z='Z')


def guess(w):
    w = re.sub('[^a-z]', '', w)
    if len(w) > 3 and w.endswith('e') and w[-2] not in 'aeiou': w = w[:-1]
    out, i = [], 0
    while i < len(w):
        for g, p in GUESS:
            if w.startswith(g, i): out += p.split(); i += len(g); break
        else:
            if w[i] == 'y' and i == 0: out.append('Y')
            elif w[i] in ONE: out += ONE[w[i]].split()
            i += 1
    seen = False
    for k, p in enumerate(out):
        if p[-1].isdigit():
            if seen: out[k] = p[:-1] + '0'
            seen = True
    return out or ['AH0']


def pronounce(w):
    d = dictionary(); w = w.lower().strip("'")
    if w in d: return d[w]
    s = re.sub(r'(.)\1{2,}', r'\1', w)
    for c in (s, re.sub(r'(.)\1{2,}', r'\1\1', w)):
        if c in d: return d[c]
    if s.endswith("'s") and s[:-2] in d: return d[s[:-2]] + ['Z']
    if s.endswith('s') and s[:-1] in d: return d[s[:-1]] + ['Z']
    return guess(s)


def words(text):
    t = unicodedata.normalize('NFKD', text.replace('’', "'")).encode('ascii', 'ignore').decode()
    return [w for w in (x.strip("'") for x in re.findall(r"[A-Za-z']+", t)) if w]


def _ctc(x):
    if 'ctc' not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = int(os.environ.get('LIPS_THREADS', 2)); o.log_severity_level = 3
        _c['ctc'] = (ort.InferenceSession(os.path.join(M, 'ctc.onnx'), o, providers=['CPUExecutionProvider']), json.load(open(os.path.join(M, 'ctc.json'))))
    s, V = _c['ctc']; x = (x - x.mean()) / (x.std() + 1e-7)
    z = s.run(None, {s.get_inputs()[0].name: x[None].astype(np.float32)})[0][0]
    z = z - z.max(1, keepdims=True); return z - np.log(np.exp(z).sum(1, keepdims=True)), V


def align(x16, ws):
    """-> [(start, end)] seconds for each word, or None."""
    if len(x16) < 3200 or not ws: return None
    lp, V = _ctc(x16); toks, owner = [], []
    for i, w in enumerate(ws):
        if i: toks.append(V['|']); owner.append(-1)
        for ch in re.sub(r'(.)\1{2,}', r'\1\1', w.upper()): toks.append(V[ch]); owner.append(i)
    T, S = len(lp), 2 * len(toks) + 1
    if T < len(toks): return None
    lab = np.zeros(S, int); lab[1::2] = toks
    skip = np.zeros(S, bool); skip[3::2] = lab[3::2] != lab[1:-2:2]
    NEG = -1e9; dp = np.full(S, NEG); dp[0] = lp[0, 0]; dp[1] = lp[0, lab[1]]; bp = np.zeros((T, S), np.int8)
    for t in range(1, T):
        a = dp; b = np.concatenate([[NEG], dp[:-1]]); c = np.where(skip, np.concatenate([[NEG, NEG], dp[:-2]]), NEG)
        st = np.stack([a, b, c]); k = st.argmax(0); bp[t] = k; dp = st[k, np.arange(S)] + lp[t, lab]
    s = S - 1 if dp[S - 1] > dp[S - 2] else S - 2; path = np.zeros(T, int)
    for t in range(T - 1, -1, -1): path[t] = s; s -= int(bp[t, s])
    hop = len(x16) / 16000 / T; span = [[None, None] for _ in ws]
    for t, s in enumerate(path):
        if s % 2 and owner[s // 2] >= 0:
            q = span[owner[s // 2]]
            if q[0] is None: q[0] = t * hop
            q[1] = (t + 1) * hop
    if any(q[0] is None for q in span): return None
    # CTC spikes sit inside the sound: widen each word toward its neighbours
    out = []
    for i, (a, b) in enumerate(span):
        lo = (span[i - 1][1] + a) / 2 if i else 0; hi = (b + span[i + 1][0]) / 2 if i + 1 < len(ws) else len(x16) / 16000
        out.append((max(lo, a - 0.06), min(hi, b + 0.1)))
    return out


def envelope(a, sr=24000):
    n = sr // FPS; m = max(1, -(-len(a) // n)); x = np.pad(a, (0, m * n - len(a)))
    e = 10 * np.log10((x.reshape(m, n) ** 2).mean(1) + 1e-10)
    top = np.percentile(e, 95); v = np.clip((e - (top - 30)) / 30, 0, 1) ** 1.3
    return v


def spread(ph, a, b):
    """Lays phonemes over [a, b] as [(start, end, shape)]."""
    seq = []
    for p in ph:
        base = p.rstrip('012'); vow = p[-1].isdigit()
        sh = VIS.get(base, 'E'); w = (2.6 if p.endswith('1') else 1.8) if vow else 1.0
        for c in sh: seq.append((c, w / len(sh), vow))
    tot = sum(w for _, w, _ in seq) or 1; t = a; out = []
    for c, w, vow in seq:
        d = (b - a) * w / tot; out.append((t, t + d, c, vow)); t += d
    return out


def track(a, text, sr=24000, spans=None):
    """-> (envelope string, viseme string, [[seconds, word], ...])"""
    v = envelope(a, sr); n = len(v); ws = words(text)
    if spans is None:
        try: spans = align(soxr.resample(a, sr, 16000).astype(np.float32), ws)
        except Exception: spans = None
    on = np.where(v > 0.1)[0]
    if spans is None and ws:
        t0, t1 = ((on[0] / FPS, (on[-1] + 1) / FPS) if len(on) else (0, n / FPS)); L = np.cumsum([0] + [len(w) for w in ws]) / sum(map(len, ws))
        spans = [(t0 + (t1 - t0) * L[i], t0 + (t1 - t0) * L[i + 1]) for i in range(len(ws))]
    segs = [s for w, (p, q) in zip(ws, spans or []) for s in spread(pronounce(w), p, q)]
    vis = ['r'] * n; pri = [0] * n
    for p, q, c, vow in segs:
        i0, i1 = int(p * FPS), max(int(p * FPS) + 1, int(round(q * FPS)))
        k = 3 if c in 'MF' else 2 if vow else 1
        for i in range(i0, min(n, i1 if k < 3 else max(i0 + 1, min(i1, i0 + 3)))):
            if k >= pri[i]: vis[i], pri[i] = c, k
    # fill short holes inside speech from the nearest shape; silence rests
    last = 'A'
    for i in range(n):
        if v[i] < 0.06 and vis[i] not in 'MF': vis[i] = 'r'
        elif vis[i] == 'r': vis[i] = last if v[i] > 0.25 else 'r'
        elif vis[i] in 'AEIOU': last = vis[i]
    for i in range(n):
        if vis[i] == 'M': v[i] = min(v[i], 0.12)
        elif vis[i] == 'F': v[i] = min(v[i], 0.3)
    env = ''.join(LEVELS[int(round(x * 31))] for x in v)
    return env, ''.join(vis), [[round(p, 2), w] for w, (p, _) in zip(ws, spans or [])]


def rle(s):
    """'AAAM' -> 'A3M'"""
    return ''.join(m.group(1) + (str(len(m.group(0))) if len(m.group(0)) > 1 else '') for m in re.finditer(r'(.)\1*', s))
