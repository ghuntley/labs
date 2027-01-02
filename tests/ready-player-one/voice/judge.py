# Automatic listening panel: intelligibility, emotion, naturalness and speaker traits.
import os, sys, json, warnings, logging, subprocess
warnings.filterwarnings('ignore'); os.environ['TRANSFORMERS_VERBOSITY'] = 'error'
import numpy as np, torch, torch.nn as nn, parselmouth
from scipy.signal import resample_poly
import soundfile as sf
torch.set_num_threads(int(os.environ.get('JT', '4')))
_m = {}

def load(p, sr=16000):
    try:
        x, s = sf.read(p, dtype='float32')
    except Exception:
        raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True).stdout
        return np.frombuffer(raw, np.float32).copy()
    if x.ndim > 1: x = x.mean(1)
    if s != sr:
        from math import gcd
        g = gcd(s, sr); x = resample_poly(x, sr // g, s // g).astype(np.float32)
    return x

def _w2v():
    from transformers.models.wav2vec2.modeling_wav2vec2 import Wav2Vec2Model, Wav2Vec2PreTrainedModel
    class Head(nn.Module):
        def __init__(s, c, n):
            super().__init__(); s.dense = nn.Linear(c.hidden_size, c.hidden_size); s.dropout = nn.Dropout(c.final_dropout); s.out_proj = nn.Linear(c.hidden_size, n)
        def forward(s, x): return s.out_proj(torch.tanh(s.dense(x)))
    class Emo(Wav2Vec2PreTrainedModel):
        def __init__(s, c):
            super().__init__(c); s.config = c; s.wav2vec2 = Wav2Vec2Model(c); s.classifier = Head(c, c.num_labels); s.post_init()
        def forward(s, x): return s.classifier(s.wav2vec2(x)[0].mean(1))
    class AG(Wav2Vec2PreTrainedModel):
        def __init__(s, c):
            super().__init__(c); s.config = c; s.wav2vec2 = Wav2Vec2Model(c); s.age = Head(c, 1); s.gender = Head(c, 3); s.post_init()
        def forward(s, x):
            h = s.wav2vec2(x)[0].mean(1); return torch.hstack([s.age(h), torch.softmax(s.gender(h), 1)])
    return Emo, AG

def norm(x): return torch.from_numpy(((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32))[None]

@torch.no_grad()
def dims(x):
    if 'e' not in _m: _m['e'] = _w2v()[0].from_pretrained('audeering/wav2vec2-large-robust-12-ft-emotion-msp-dim').eval()
    a, d, v = _m['e'](norm(x))[0].tolist(); return dict(aro=round(a, 3), dom=round(d, 3), val=round(v, 3))

@torch.no_grad()
def who(x):
    if 'a' not in _m: _m['a'] = _w2v()[1].from_pretrained('audeering/wav2vec2-large-robust-24-ft-age-gender').eval()
    a, f, m, c = _m['a'](norm(x[:16000 * 10]))[0].tolist(); return dict(age=round(a * 100), fem=round(f, 2), kid=round(c, 2))

@torch.no_grad()
def mos(x):
    if 'q' not in _m: _m['q'] = torch.hub.load(os.environ["SPEECHMOS"], "utmos22_strong", source="local", verbose=False)
    return round(_m['q'](torch.from_numpy(x[:16000 * 20])[None], 16000).item(), 2)

def emo(x):
    if 'c' not in _m:
        logging.disable(logging.WARNING)
        from funasr import AutoModel
        import contextlib, io
        with contextlib.redirect_stdout(io.StringIO()): _m["c"] = AutoModel(model='iic/emotion2vec_plus_large', hub='hf', disable_update=True, disable_pbar=True, disable_log=True, log_level='ERROR')
    r = _m['c'].generate(x, granularity='utterance', extract_embedding=False, disable_pbar=True)[0]
    return {l.split('/')[-1]: round(s, 3) for l, s in zip(r['labels'], r['scores'])}

def asr(x, careful=False):
    """Transcribe. `careful` asks a larger model for a second opinion."""
    k = 'small.en' if careful else os.environ.get('WM', 'base.en')
    if k not in _m:
        from faster_whisper import WhisperModel
        _m[k] = WhisperModel(k, device='cpu', compute_type='float32', cpu_threads=int(os.environ.get('JT', '4')))
    pad = np.zeros(4000, np.float32)
    x = np.concatenate([pad, x / (np.abs(x).max() + 1e-6) * 0.7, pad]).astype(np.float32)
    segs, _ = _m[k].transcribe(x, beam_size=3 if careful else 1, condition_on_previous_text=False, without_timestamps=True)
    return ' '.join(s.text.strip() for s in segs)

def spk(x):
    """CAM++ speaker embedding, to keep each character recognisable."""
    if 's' not in _m:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = 2
        _m['s'] = ort.InferenceSession(os.environ['CAMPPLUS'], sess_options=o, providers=['CPUExecutionProvider'])
    import torchaudio.compliance.kaldi as kaldi
    f = kaldi.fbank(torch.from_numpy(np.ascontiguousarray(x, np.float32))[None], num_mel_bins=80, dither=0, sample_frequency=16000)
    f = f - f.mean(0, keepdim=True)
    e = _m['s'].run(None, {_m['s'].get_inputs()[0].name: f[None].numpy()})[0].flatten()
    return e / np.linalg.norm(e)

def gap(x):
    """Longest silence inside a take, in seconds."""
    n = len(x) // 320
    if n < 5: return 0.0
    e = np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)); on = e > e.max() * 0.03
    i = np.where(on)[0]
    return float(np.diff(i).max() - 1) * 0.02 if len(i) > 1 else 0.0

def pros(x):
    f = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch(pitch_floor=65, pitch_ceiling=600).selected_array['frequency']
    f = f[f > 0]
    if len(f) < 5: return dict(f0=0, sd=0, rng=0)
    st = 12 * np.log2(f / np.median(f))
    return dict(f0=round(float(np.median(f))), sd=round(float(st.std()), 2), rng=round(float(np.percentile(st, 95) - np.percentile(st, 5)), 1))

import re, difflib
from num2words import num2words
def words(t):
    t = t.lower().replace('’', "'")
    t = re.sub(r'(\d+):(\d+)', r'\1 \2', t)
    for a, b in [(r'\bmr\b', 'mister'), (r'\bmrs\b', 'missus'), (r'\bok\b', 'okay'), (r'\bgrey\b', 'gray'), (r'our\b', 'or'), (r'\b(ha|haha|ah|oh|uh|um|huh)\b', ' ')]:
        t = re.sub(a, b, t)
    t = re.sub(r'(\d),(\d)', r'\1\2', t)
    t = re.sub(r'\d+(st|nd|rd|th)\b', lambda m: num2words(int(m.group(0)[:-2]), to='ordinal'), t)
    t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group(0)), to='year' if 1900 <= int(m.group(0)) < 2100 else 'cardinal') + ' ', t)
    t = t.replace('&', ' and ').replace('-', ' ').replace('%', ' percent')
    w = re.sub(r"[^a-z ]", '', t.replace("'", '')).split()
    return [x for x in w if x not in ('and', 'hundred', 'thousand')] or w

def match(want, got):
    """Character similarity, forgiving of respelled names."""
    a, b = ''.join(words(want)), ''.join(words(got))
    if not a or not b: return 0.0
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()

def to16(x, sr=44100):
    from math import gcd
    g = gcd(sr, 16000); return resample_poly(x, 16000 // g, sr // g).astype(np.float32)
