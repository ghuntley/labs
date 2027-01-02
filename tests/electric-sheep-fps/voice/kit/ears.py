"""Automatic listening for choosing takes. None of these models ship with the game.

  words      Parakeet TDT 0.6B v2 transcription
  voice      ReDimNet2+ speaker embedding
  quality    UTMOS22 predicted naturalness
  feeling    VoiceCLAP embedding with attribute, genuineness and VoiceNet heads
  delivery   pitch, voicing, loudness and pauses
"""
import difflib, glob, os, re, unicodedata, warnings
warnings.filterwarnings('ignore')
import numpy as np, soundfile as sf, soxr

M = os.path.join(os.environ.get('HV_HOME', '/tmp/hv'), 'm')
SR = 16000
THREADS = int(os.environ.get('HV_THREADS', os.cpu_count() or 4))
_c = {}


def to16(a, sr=44100):
    a = np.asarray(a, np.float32)
    if a.ndim > 1: a = a.mean(1)
    return a if sr == SR else soxr.resample(a, sr, SR).astype(np.float32)


def load(path): return to16(*sf.read(path, dtype='float32'))


def stretch(x, secs):
    """Repeats a very short clip so that models trained on sentences have something to hear."""
    n = int(secs * SR)
    if len(x) >= n: return x
    unit = np.concatenate([x, np.zeros(1600, np.float32)])
    return np.tile(unit, n // len(unit) + 1)[:n]


# ------------------------------------------------------------------ words
def hear(x):
    """-> [(word, start seconds)]"""
    if 'asr' not in _c:
        import sherpa_onnx
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx',
                                                                  joiner=d + 'joiner.int8.onnx', tokens=d + 'tokens.txt', num_threads=THREADS, model_type='nemo_transducer')
    z = np.zeros(6400, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(SR, np.concatenate([z, x, z]).astype(np.float32)); _c['asr'].decode_stream(s)
    out = []
    for tok, t in zip(s.result.tokens, s.result.timestamps):
        if tok[:1] in (' ', '▁') or not out: out.append([tok.strip(' ▁'), round(max(0, t - 0.4), 2)])
        else: out[-1][0] += tok
    return [w for w in out if w[0]]


SAME = {'ok': 'okay', 'mr': 'mister', 'ms': 'miz', 'miss': 'miz', 'mrs': 'missus', 'dr': 'doctor', 'alright': 'all right', 'grey': 'gray',
        'outta': 'out of', 'gonna': 'going to', 'cannot': 'can not', 'goodbye': 'good bye', 'mum': 'mom', 'mummy': 'mommy', 'toward': 'towards',
        'ageing': 'aging', 'travelled': 'traveled', 'analogue': 'analog', 'centre': 'center', 'metres': 'meters', 'kilometre': 'kilometer',
        'kilometres': 'kilometers', 'sceptics': 'skeptics', 'sceptic': 'skeptic', 'traveller': 'traveler', 'travellers': 'travelers', 'travelling': 'traveling', 'defence': 'defense', 'plough': 'plow', 'practise': 'practice', 'practising': 'practicing', 'draughts': 'drafts', 'sulphur': 'sulfur', 'loath': 'loth', 'mould': 'mold', 'kerb': 'curb', 'storey': 'story', 'judgement': 'judgment', 'axe': 'ax', 'theatre': 'theater', 'fore': 'before', 'ad': 'a d'}
FILL = set('um uh ah oh ahh ahhh aah ha haha hahaha hah heh hmm hm mm mmm huh ooh er eh aw aww ugh whoa woah and'.split())


def _num(m):
    from num2words import num2words
    s = m.group(0).replace(',', '')
    try:
        if re.fullmatch(r'\d+(st|nd|rd|th)', s): return ' ' + num2words(int(s[:-2]), to='ordinal') + ' '
        if re.fullmatch(r'1[5-9]\d\d', s): return ' ' + num2words(int(s), to='year') + ' '
        return ' ' + num2words(float(s) if '.' in s else int(s)) + ' '
    except Exception: return ' '


def plain(t):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).replace('²', ' squared').replace('’', "'")
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower()
    t = re.sub(r'\b(?:([a-z]{1,2})-)+(?=\1)', '', t)                 # g-g-going
    t = re.sub(r'\b(?:[a-z]h?uh|ih), ', '', t)                       # guh, guh, going
    t = re.sub(r'\b([a-z]{1,2})[ ,]+(?=\1)', '', t)                  # go go going
    t = re.sub(r'(\d+):(\d+)', r' \1 \2 ', t).replace('%', ' percent').replace('a.d.', 'ad')
    t = re.sub(r'\b0(\d)', r'oh \1', t)
    t = re.sub(r'\d[\d,]*(?:\.\d+)?(?:st|nd|rd|th)?', _num, t)
    t = re.sub(r'[^a-z]+', ' ', t.replace("'", ''))
    t = ' '.join(SAME.get(w, w) for w in t.split())
    t = re.sub(r'our(s|able|ed)?\b', r'or\1', t); t = re.sub(r'is(e|ed|es|ing)\b', r'iz\1', t)
    return ''.join(w for w in t.split() if w not in FILL)


def _dist(a, b):
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1): cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def errors(want, heard):
    """-> (character error rate, longest run of letters lost or added). `want` may list several spellings.
    A word written ~Name~ is invented: however the recogniser spells it, it costs little."""
    h = plain(heard); best = (9.0, 0)
    if re.search(r'\d', heard):
        # "six seventy" and "nine thirty" come back as 670 and 9.30
        alt = re.sub(r'\b(\d)[.:]?(\d\d)\b', r'\1 \2', heard)
        alt2 = re.sub(r'\b(\d\d)(\d\d)\b', r'\1 \2', heard)
        alt3 = re.sub(r'\$(\d[\d,]*)', r'\1 dollars', heard)
        for a in {alt, alt2, alt3} - {heard}: best = min(best, errors(want, a.replace('.', ' ')))
    for w in ([want] if isinstance(want, str) else want):
        parts = re.split(r'~([^~]+)~', w)
        segs = [plain(p) for p in parts]; r = ''.join(segs)
        if not r: return (0.0 if len(h) <= 6 else 1.0), 0
        free = [i % 2 == 1 for i, p in enumerate(segs) for _ in p]
        if not h: best = min(best, (1.0, len(r))); continue
        if not any(free):
            e = min(1.5, _dist(r, h) / len(r))
            lost = max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, r, h, autojunk=False).get_opcodes() if op != 'equal'] or [0])
        else:
            e = lost = 0; run = 0; known = max(8, free.count(False))
            for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, r, h, autojunk=False).get_opcodes():
                if op == 'equal':
                    if i2 - i1 > 2: run = 0
                    continue
                nf = sum(free[i1:i2]); near = nf or (i1 == i2 and ((i1 > 0 and free[i1 - 1]) or (i1 < len(r) and free[i1])))
                d = max(i2 - i1, j2 - j1)
                if near:
                    slack = nf + 3
                    d = max(0, (i2 - i1 - nf), (j2 - j1) - slack) + 0.15 * nf
                    hard = max(0, (i2 - i1 - nf), (j2 - j1) - slack)
                    if j2 == j1 and nf > 2: d += 0.5 * nf; hard += nf // 2   # the name went missing
                else: hard = d
                e += d; run += hard; lost = max(lost, run)
            e = min(1.5, e / known)
        best = min(best, (round(e, 3), lost))
    return best


# ------------------------------------------------------------------ delivery
def frames(x, sr=SR):
    n = sr // 100; m = len(x) // n
    if not m: return np.array([-120.0])
    return 10 * np.log10((x[:m * n].reshape(m, n) ** 2).mean(1) + 1e-12)


def bounds(x, sr=SR, rel=38, floor=-62):
    """-> (first sample, last sample, per-10ms mask of sound)"""
    d = frames(x, sr); on = d > max(floor, np.percentile(d, 98) - rel); i = np.where(on)[0]
    if not len(i): return 0, 0, on
    n = sr // 100
    return int(i[0] * n), min(len(x), int((i[-1] + 1) * n)), on[i[0]:i[-1] + 1]


def shape(x):
    import parselmouth
    a, b, on = bounds(x); y = x[a:b]
    if len(y) < 1600: return dict(dur=0.0, db=-90.0)
    edges = np.flatnonzero(np.diff(np.concatenate([[1], on.astype(int), [1]])))
    gaps = (edges[1::2] - edges[::2]) / 100
    r = dict(dur=round(len(y) / SR, 2), lead=round(a / SR, 2), tail=round((len(x) - b) / SR, 2), db=round(float(10 * np.log10((y ** 2).mean() + 1e-12)), 1),
             gap=round(float(gaps.max()) if len(gaps) else 0.0, 2), idle=round(float(np.maximum(0, gaps - 0.7).sum()), 2))
    f = parselmouth.Sound(y.astype(np.float64), SR).to_pitch_ac(time_step=0.01, pitch_floor=60, pitch_ceiling=650).selected_array['frequency']
    v = f[f > 0]
    r['voiced'] = round(float(min(1, len(v) / max(1, on.sum()))), 2)
    if len(v) > 5:
        med = float(np.median(v)); st = 12 * np.log2(v / med); st = st[np.abs(st) < 14]
        r.update(f0=round(med, 1), sd=round(float(st.std()), 2))
    else: r.update(f0=0.0, sd=0.0)
    return r


# ------------------------------------------------------------------ models
def _onnx(name, x):
    if name not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.inter_op_num_threads = 1; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _c[name] = ort.InferenceSession(f'{M}/{name}.onnx', o, providers=['CPUExecutionProvider'])
    s = _c[name]
    return s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(x, np.float32)[None]})[0].reshape(-1)


def voiceprint(x):
    e = _onnx('spk', stretch(x[:SR * 15], 1.5)); return e / (np.linalg.norm(e) + 1e-9)


def natural(x): return float(_onnx('utmos', stretch(x[:SR * 12], 1.0))[0])


def _clap():
    if 'clap' in _c: return _c['clap']
    import torch
    from transformers import AutoModel
    torch.set_num_threads(THREADS)
    model = AutoModel.from_pretrained(M + '/clap', trust_remote_code=True).eval()
    L = lambda p: torch.load(p, map_location='cpu', weights_only=False)
    T = lambda v: torch.tensor(np.asarray(v), dtype=torch.float32).reshape(-1)
    b = L(M + '/heads/heads.pt'); mu, sd = T(b['emb_mu']), T(b['emb_sd'])
    heads = [(k, mu, sd, s) for k, s in b['heads'].items()]
    for k, p in [('genuine', M + '/genuine/genuineness_head.pt')] + [('v_' + os.path.basename(p)[:-3], p) for p in sorted(glob.glob(M + '/vnet/regression/*.pt'))]:
        c = L(p); heads.append((k, T(c['mu']), T(c['sd']), c['state_dict']))
    _c['clap'] = (torch, model, heads)
    return _c['clap']


AMX = os.path.exists('/proc/cpuinfo') and 'amx_bf16' in open('/proc/cpuinfo').read()


def embed(x):
    torch, model, _ = _clap()
    with torch.inference_mode(), torch.autocast('cpu', dtype=torch.bfloat16, enabled=AMX):
        return model.encode_waveform(torch.from_numpy(np.ascontiguousarray(stretch(x[:SR * 30], 2.0)))).reshape(-1).float().numpy()


def describe(texts):
    """VoiceCLAP embeddings of written descriptions."""
    torch, model, _ = _clap()
    if 'tok' not in _c:
        from transformers import AutoTokenizer
        _c['tok'] = AutoTokenizer.from_pretrained(M + '/clap', trust_remote_code=True)
    out = []
    for i in range(0, len(texts), 64):
        t = _c['tok'](list(texts[i:i + 64]), padding=True, truncation=True, max_length=128, return_tensors='pt')
        with torch.inference_mode(): out.append(model.encode_text(t['input_ids'], attention_mask=t['attention_mask']).float().numpy())
    return np.concatenate(out)


def attrs(e):
    torch, _, heads = _clap(); F = torch.nn.functional; e = torch.from_numpy(np.asarray(e, np.float32)); out = {}
    with torch.inference_mode():
        for k, mu, sd, s in heads:
            h = F.linear((e - mu) / sd, s['f1.weight'], s['f1.bias'])
            if 'f3.weight' in s:
                h = F.gelu(F.layer_norm(h, h.shape[-1:], s['ln.weight'], s['ln.bias']))
                h = F.linear(F.gelu(F.linear(h, s['f2.weight'], s['f2.bias'])), s['f3.weight'], s['f3.bias'])
            else: h = F.linear(F.gelu(h), s['f2.weight'], s['f2.bias'])
            out[k] = round(float(h[0]), 2)
    return out


def measure(a, sr, want):
    """-> (measurements, 960-wide embedding: 192 voice + 768 delivery)"""
    x = to16(a, sr); r = shape(x)
    if r['dur'] < 0.12 or r['db'] < -65: return dict(r, silent=True), np.zeros(960, np.float32)
    s, e, _ = bounds(x); y = x[max(0, s - 800):e + 1600]
    y = y / (np.abs(y).max() + 1e-6) * 0.7
    w = hear(y); r['heard'] = ' '.join(t for t, _ in w)
    r['cer'], r['lost'] = errors(want, r['heard'])
    if w: r['w0'], r['w1'] = w[0][1], w[-1][1]
    r['mos'] = round(natural(y), 2)
    v, c = voiceprint(y), embed(y); r['attr'] = attrs(c)
    return r, np.concatenate([v, c]).astype(np.float32)
