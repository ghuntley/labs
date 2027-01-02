"""Judges a rendered take: transcript error, speaker similarity, naturalness and prosody."""
import os, re, warnings, logging
warnings.filterwarnings('ignore'); logging.disable(logging.WARNING)
import numpy as np, torch, torchaudio, soundfile as sf, parselmouth, onnxruntime as ort, torchaudio.compliance.kaldi as kaldi
TH = int(os.environ.get('TH', os.cpu_count() or 4))
torch.set_num_threads(TH)
_c = {}

def load(f):
    a, sr = sf.read(f, dtype='float32', always_2d=True); a = a.mean(1)
    if sr != 16000: a = torchaudio.functional.resample(torch.from_numpy(a.copy()), sr, 16000).numpy()
    return a

def asr(a, alt=False):
    if 'asr' not in _c:
        from faster_whisper import WhisperModel
        _c['asr'] = WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=TH)
    x = np.concatenate([np.zeros(8000, np.float32), a / (np.abs(a).max() + 1e-6) * 0.7, np.zeros(8000, np.float32)])
    kw = dict(beam_size=5, without_timestamps=False) if alt else dict(beam_size=3, without_timestamps=True)
    seg, _ = _c['asr'].transcribe(x, language='en', condition_on_previous_text=False, vad_filter=False, **kw)
    return ' '.join(s.text.strip() for s in seg)

def emb(a):
    if 'spk' not in _c:
        o = ort.SessionOptions(); o.intra_op_num_threads = 2
        _c['spk'] = ort.InferenceSession(os.environ.get('CAMPPLUS', 'campplus.onnx'), sess_options=o, providers=['CPUExecutionProvider'])
    f = kaldi.fbank(torch.from_numpy(a)[None], num_mel_bins=80, dither=0, sample_frequency=16000); f = f - f.mean(0, keepdim=True)
    e = _c['spk'].run(None, {_c['spk'].get_inputs()[0].name: f[None].numpy()})[0].flatten()
    return e / np.linalg.norm(e)

def mos(a):
    if 'mos' not in _c: _c['mos'] = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True, verbose=False)
    with torch.no_grad(): return float(_c['mos'](torch.from_numpy(a.copy())[None], 16000))

def norm(t):
    from num2words import num2words
    t = re.sub(r'\[[^\]]*\]|<[^>]*>', ' ', t).lower().replace('’', "'").replace('-', ' ')
    t = re.sub(r'(\d+):(\d+)', r'\1 \2', t).replace('%', ' percent').replace('&', ' and ').replace('$', '')
    t = re.sub(r'(?<=\d),(?=\d)', '', t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', lambda m: ' ' + num2words(int(m.group(1)), to='ordinal') + ' ', t)
    t = re.sub(r'\b(1[1-9]\d\d)\b', lambda m: ' ' + num2words(int(m.group()), to='year') + ' ', t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group())) + ' ', t).replace('-', ' ')
    for a, b in [(r'\bmr\b', 'mister'), (r'\bok\b', 'okay'), (r'\bgrey\b', 'gray'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'),
                 (r'\b(ha|haha|hah|ah|oh|uh|um|hmm|mm|huh|ooh)\b', ' '), (r"'cause|\bcause\b", 'because'), (r"in'(?=\W|$)", 'ing')]:
        t = re.sub(a, b, t)
    return re.findall(r"[a-z]+", t.replace("'", ''))

def cer(ref, hyp):
    import jiwer
    r, h = ''.join(norm(ref)), ''.join(norm(hyp))
    if not r: return 0.0
    return float(jiwer.cer(r, h)) if h else 1.0

def feats(a):
    n = len(a) // 320
    fr = a[:n * 320].reshape(-1, 320); db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
    act = db > max(db.max() - 35, -55)
    idx = np.where(act)[0]
    if len(idx) < 3: return {'speech': 0.0, 'gap': 0.0, 't0': 0.0, 't1': 0.0, 'lvl': -90.0, 'f0': 0.0, 'rng': 0.0}
    core = act[idx[0]:idx[-1] + 1]; gap = cur = 0
    for v in core:
        cur = 0 if v else cur + 1; gap = max(gap, cur)
    p = parselmouth.Sound(a.astype(np.float64), 16000).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
    f0 = float(np.median(p)) if len(p) > 5 else 0.0
    rng = float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))) if len(p) > 5 else 0.0
    return {'speech': round(len(core) * 0.02, 2), 'gap': round(gap * 0.02, 2), 't0': round(idx[0] * 0.02, 2), 't1': round((idx[-1] + 1) * 0.02, 2),
            'lvl': round(float(db[act].mean()), 1), 'f0': round(f0), 'rng': round(rng, 1)}

def judge(f, refs, ref_emb=None):
    """refs: acceptable spellings of the intended text."""
    a = load(f); o = {'dur': round(len(a) / 16000, 2)}
    if len(a) < 1600: return {**o, 'cer': 1.0, 'asr': '', 'speech': 0, 'gap': 0, 'mos': 0, 'sim': 0, 'f0': 0, 'rng': 0, 'lvl': -90, 't0': 0, 't1': 0}
    o.update(feats(a))
    if o['speech'] < 0.1: return {**o, 'cer': 1.0, 'asr': '', 'mos': 0, 'sim': 0}
    best = lambda h: min(cer(r, h) for r in refs)
    h = asr(a); c = best(h)
    if c > 0.08:
        h2 = asr(a, alt=True); c2 = best(h2)
        if c2 < c: h, c = h2, c2
    o['asr'] = h; o['cer'] = round(c, 3)
    seg = a[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    if len(seg) < 8000: seg = a if len(a) >= 8000 else np.pad(a, (0, 8000 - len(a)))
    o['mos'] = round(mos(seg), 2)
    e = emb(seg)
    if ref_emb is not None: o['sim'] = round(float(e @ ref_emb), 3)
    else: o['emb'] = [round(float(v), 4) for v in e]
    return o
