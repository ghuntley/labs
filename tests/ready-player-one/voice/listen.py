# Automatic listening panel used to choose between takes. None of these models ship with the game.
# Words: Parakeet TDT. Speaker: CAM++. Naturalness: UTMOS22. Pitch: Praat.
# Feeling: VoiceCLAP-commercial with its attribute, genuineness and VoiceNet heads (laion, CC-BY-4.0).
import difflib, glob, math, os, re, warnings
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from num2words import num2words
warnings.filterwarnings('ignore')

H = os.environ.get('STUDIO', '/tmp/studio'); M = H + '/m'; EV = H + '/ev'
TH = int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4))
_c = {}

def to16(a, sr):
    if a.ndim > 1: a = a.mean(1)
    if sr == 16000: return a.astype(np.float32)
    g = math.gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)

def load(p): return to16(*sf.read(p, dtype='float32'))
def pad(x, n=16000): return np.pad(x, (0, max(0, n - len(x))))
def loop(x, n=40000):
    """Judges need a couple of seconds; repeat a very short clip."""
    return x if len(x) >= n else np.concatenate([x, np.zeros(2400, np.float32)] * math.ceil(n / (len(x) + 2400)))

def hear(x):
    """-> transcript and [(word, start seconds)]"""
    import sherpa_onnx
    if 'asr' not in _c:
        d = M + '/asr/'
        _c['asr'] = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=d + 'encoder.int8.onnx', decoder=d + 'decoder.int8.onnx', joiner=d + 'joiner.int8.onnx',
                                                                  tokens=d + 'tokens.txt', num_threads=TH, model_type='nemo_transducer')
    z = np.zeros(4800, np.float32); s = _c['asr'].create_stream()
    s.accept_waveform(16000, np.concatenate([z, x / (np.abs(x).max() + 1e-6) * 0.7, z]).astype(np.float32))
    _c['asr'].decode_stream(s); r = s.result; w = []
    for tok, t in zip(r.tokens, r.timestamps):
        if tok.startswith((' ', '▁')) or not w: w.append([tok.strip(' ▁'), round(max(0, t - 0.3), 2)])
        else: w[-1][0] += tok
    return r.text.strip(), w

def voiceprint(x):
    import sherpa_onnx
    if 'spk' not in _c: _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=M + '/spk.onnx', num_threads=TH))
    s = _c['spk'].create_stream(); s.accept_waveform(16000, pad(x)); s.input_finished()
    v = np.array(_c['spk'].compute(s), np.float32)
    return v / (np.linalg.norm(v) + 1e-9)

def mos(x):
    if 'mos' not in _c:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = TH; o.log_severity_level = 3; o.enable_cpu_mem_arena = False
        _c['mos'] = ort.InferenceSession(f'{M}/utmos.onnx', o, providers=['CPUExecutionProvider'])
    s = _c['mos']
    return float(s.run(None, {s.get_inputs()[0].name: np.ascontiguousarray(pad(x[:16000 * 12]), np.float32)[None]})[-1][0])

def pitch(x):
    import parselmouth
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    if len(p) < 6: return 0, 0.0
    st = 12 * np.log2(p / np.median(p)); st = st[np.abs(st) < 14]
    return round(float(np.median(p))), round(float(st.std()), 2)

# ---- feeling
def _clap():
    if 'clap' in _c: return
    import torch
    from transformers import AutoModel
    torch.set_num_threads(TH)
    _c['t'] = torch; _c['clap'] = AutoModel.from_pretrained(f'{EV}/vclap', trust_remote_code=True).eval()
    L = lambda p: torch.load(p, map_location='cpu', weights_only=False)
    T = lambda a: torch.tensor(np.asarray(a), dtype=torch.float32).reshape(-1)
    b = L(f'{EV}/heads/heads.pt'); mu, sd = b['emb_mu'].float(), b['emb_sd'].float()
    hs = [(k, mu, sd, s) for k, s in b['heads'].items()]
    g = L(f'{EV}/gen/genuineness_head.pt'); hs.append(('genuine', T(g['mu']), T(g['sd']), g['state_dict']))
    for p in sorted(glob.glob(f'{EV}/vnet/regression/*.pt')):
        c = L(p); hs.append(('v_' + os.path.basename(p)[:-3], T(c['mu']), T(c['sd']), c['state_dict']))
    _c['heads'] = hs

def feel(x):
    """-> {attribute: score}, embedding"""
    _clap(); t = _c['t']; F = t.nn.functional
    with t.inference_mode():
        with t.autocast('cpu', dtype=t.bfloat16):
            e = _c['clap'].encode_waveform(t.from_numpy(np.ascontiguousarray(x[:16000 * 30], np.float32))).reshape(-1).float()
        out = {}
        for k, mu, sd, s in _c['heads']:
            h = F.linear((e - mu) / sd, s['f1.weight'], s['f1.bias'])
            if 'f3.weight' in s:
                h = F.gelu(F.layer_norm(h, h.shape[-1:], s['ln.weight'], s['ln.bias']))
                h = F.linear(F.gelu(F.linear(h, s['f2.weight'], s['f2.bias'])), s['f3.weight'], s['f3.bias'])
            else: h = F.linear(F.gelu(h), s['f2.weight'], s['f2.bias'])
            out[k] = round(float(h[0]), 2)
    return out, e.numpy()

def describe(texts):
    _clap(); t = _c['t']
    from transformers import AutoTokenizer
    if 'tok' not in _c: _c['tok'] = AutoTokenizer.from_pretrained(f'{EV}/vclap', trust_remote_code=True)
    k = _c['tok'](list(texts), padding=True, truncation=True, max_length=128, return_tensors='pt')
    with t.inference_mode(): return _c['clap'].encode_text(k['input_ids'], attention_mask=k['attention_mask']).float().numpy()

# ---- words
SAME = [(r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'), (r'\bms\b', 'miz'), (r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'),
        (r'\balright\b', 'all right'), (r'\bgrey\b', 'gray'), (r'\bzee\b', 'z'), (r'\b(aitch|h)\b', 'h'), (r'\beye rock\b', 'irok'),
        (r'\b(h?(a|ha)+h?|heh|hehe|ah+|oh+|uh+|um+|hm+|mm+|huh|ooh|whoa|woah|ugh|whew|phew)\b', ' '), (r'\b(and|a|an|one|hundred|thousand|million|billion|point|the)\b', ' '),
        (r'our(s|ed|ite|ites)?\b', r'or\1'), (r'tre(s)?\b', r'ter\1'), (r'is(e|ed|ing|ation)\b', r'iz\1'), (r'll', 'l'), (r'ph', 'f'), (r'ck', 'k')]

def letters(t, year=False):
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('%', ' percent').replace('&', ' and ').replace('-', ' ')
    t = t.replace('art3mis', 'artemis').replace('r0k', 'rok')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)\.(\d+)', lambda m: f' {num2words(int(m.group(1)))} point ' + ' '.join(num2words(int(c)) for c in m.group(2)) + ' ', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + (num2words(int(m.group()), to='year') if year and 1000 <= int(m.group()) < 3000 else num2words(int(m.group()))) + ' ', t).replace('-', ' ')
    for a, b in SAME: t = re.sub(a, b, t)
    return re.sub(r'[^a-z]', '', t)

def match(want, got):
    """Letter agreement, and the longest run of letters dropped or invented."""
    a = letters(want)
    if not a: return (1.0, 0) if len(letters(got)) < 8 else (0.5, len(letters(got)))
    best = (0.0, 99)
    for year in ((False, True) if re.search(r'\d{4}', got) else (False,)):
        sm = difflib.SequenceMatcher(None, a, letters(got, year), autojunk=False)
        r = sm.ratio()
        if r > best[0]: best = (r, max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0]))
    return best

def shape(x):
    n = len(x) // 320
    none = dict(t0=0, t1=0, speech=0, gap=0, idle=0, lvl=-90)
    if n < 3: return none
    db = 20 * np.log10(np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) + 1e-9)
    on = np.where(db > max(db.max() - 38, -55))[0]
    if len(on) < 3: return none
    g = (np.diff(on) - 1) * 0.02
    return dict(t0=round(float(on[0]) * 0.02, 2), t1=round(float(on[-1] + 1) * 0.02, 2), speech=round(float(on[-1] - on[0] + 1) * 0.02, 2),
                gap=round(float(g.max()), 2), idle=round(float(np.maximum(0, g - 0.8).sum()), 2), lvl=round(float(db[on].mean()), 1))

def listen(x, wants, ref=None):
    """-> measurements, (voiceprint, feeling embedding)"""
    o = dict(dur=round(len(x) / 16000, 2), **shape(x))
    if o['speech'] < 0.12: return dict(o, silent=1), None
    seg = x[max(0, int(o['t0'] * 16000) - 800):int(o['t1'] * 16000) + 1600]
    o['heard'], w = hear(seg)
    acc, lost = max(match(t, o['heard']) for t in wants)
    o.update(acc=round(acc, 3), lost=lost)
    if w: o['lead'], o['tail'] = w[0][1], round(max(0, len(seg) / 16000 - w[-1][1]), 2)  # sound before the first word, after the last
    v = voiceprint(seg)
    o['sim'] = round(float(v @ ref), 3) if ref is not None else 1.0
    o['mos'] = round(mos(seg), 2); o['f0'], o['sd'] = pitch(seg)
    o['attr'], e = feel(loop(seg))
    return o, (v, e)
