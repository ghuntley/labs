"""Automatic listening for baked takes: words (Parakeet), naturalness (UTMOS), speaker identity
(WeSpeaker), arousal/dominance/valence and age/sex (audeering wav2vec2), emotion class
(emotion2vec+), pitch (Praat).
Model files live in $TOOLS; see README.md."""
import difflib, math, os, re, threading, warnings
import numpy as np
from scipy.signal import resample_poly

TOOLS = os.environ.get('TOOLS', '/tmp/tts')
THREADS = int(os.environ.get('JUDGE_THREADS', 4))
_c, _lock = {}, threading.RLock()


def to16(a, sr):
    a = np.asarray(a, np.float32)
    if a.ndim > 1: a = a.mean(1)
    if sr == 16000: return a
    g = math.gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)


def hear(x):
    import sherpa_onnx
    with _lock:
        if 'asr' not in _c:
            _c['asr'] = sherpa_onnx.OfflineRecognizer.from_nemo_ctc(model=TOOLS + '/asr/model.int8.onnx', tokens=TOOLS + '/asr/tokens.txt', num_threads=THREADS)
        s = _c['asr'].create_stream()
        z = np.zeros(4000, np.float32)
        s.accept_waveform(16000, np.concatenate([z, x, z]))
        _c['asr'].decode_stream(s)
        return s.result.text


def letters(t): return re.sub(r'[^a-z]', '', t.lower())


def match(ref, hyp): return difflib.SequenceMatcher(None, letters(ref), letters(hyp), autojunk=False).ratio()


def mos(x):
    import onnxruntime as ort
    x = np.asarray(x[:16000 * 8], np.float32)
    if len(x) < 16000: x = np.pad(x, (0, 16000 - len(x)))
    with _lock:
        if 'mos' not in _c:
            o = ort.SessionOptions(); o.intra_op_num_threads = THREADS
            _c['mos'] = ort.InferenceSession(TOOLS + '/utmos.onnx', o)
        return float(_c['mos'].run(None, {'wave': x[None]})[0][0])


def spk(x):
    import sherpa_onnx
    with _lock:
        if 'spk' not in _c:
            _c['spk'] = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=TOOLS + '/spk.onnx', num_threads=THREADS))
        s = _c['spk'].create_stream(); s.accept_waveform(16000, x); s.input_finished()
        v = np.array(_c['spk'].compute(s), np.float32)
        return v / (np.linalg.norm(v) + 1e-9)


def _w2v(name, heads, x):
    import torch, torch.nn as nn
    with _lock:
        if name not in _c:
            warnings.filterwarnings('ignore')
            os.environ['TRANSFORMERS_VERBOSITY'] = 'error'
            torch.set_num_threads(THREADS)
            from transformers import Wav2Vec2Model, Wav2Vec2Config
            from huggingface_hub import hf_hub_download
            from safetensors.torch import load_file

            class Head(nn.Module):
                def __init__(s, h, n):
                    super().__init__(); s.dense = nn.Linear(h, h); s.out_proj = nn.Linear(h, n)
                def forward(s, v): return s.out_proj(torch.tanh(s.dense(v)))
            cfg = Wav2Vec2Config.from_pretrained(name); sd = load_file(hf_hub_download(name, 'model.safetensors'))
            m = Wav2Vec2Model(cfg)
            w = {k[9:]: v for k, v in sd.items() if k.startswith('wav2vec2.')}
            if m.load_state_dict(w, strict=False).missing_keys:
                w = {k.replace('weight_g', 'parametrizations.weight.original0').replace('weight_v', 'parametrizations.weight.original1'): v for k, v in w.items()}
                assert not m.load_state_dict(w, strict=False).missing_keys
            H = {}
            for h, n in heads.items():
                H[h] = Head(cfg.hidden_size, n); H[h].load_state_dict({k[len(h) + 1:]: v for k, v in sd.items() if k.startswith(h + '.')}); H[h].eval()
            _c[name] = (m.eval(), H)
        m, H = _c[name]
        x = x[:16000 * 10]
        if len(x) < 8000: x = np.pad(x, (0, 8000 - len(x)))
        x = ((x - x.mean()) / (x.std() + 1e-7)).astype(np.float32)
        with torch.no_grad():
            h = m(torch.from_numpy(x[None])).last_hidden_state.mean(1)
            return {k: v(h)[0].numpy() for k, v in H.items()}


def emo(x):
    """arousal, dominance, valence in 0..1"""
    return [float(v) for v in _w2v('audeering/wav2vec2-large-robust-12-ft-emotion-msp-dim', {'classifier': 3}, x)['classifier']]


def age_sex(x):
    r = _w2v('audeering/wav2vec2-large-robust-6-ft-age-gender', {'age': 1, 'gender': 3}, x)
    g = np.exp(r['gender'] - r['gender'].max()); g /= g.sum()
    return float(r['age'][0] * 100), float(g[0] / (g[0] + g[1]))


def pitch(x, lo=60, hi=500):
    """median f0 in Hz and spread in semitones (10th to 90th percentile)"""
    import parselmouth
    if len(x) < 2000: return 0.0, 0.0
    p = parselmouth.Sound(x.astype(np.float64), 16000).to_pitch_ac(pitch_floor=lo, pitch_ceiling=hi).selected_array['frequency']
    p = p[p > 0]
    if len(p) < 8: return 0.0, 0.0
    m = float(np.median(p)); s = 12 * np.log2(p / m)
    return m, float(np.percentile(s, 90) - np.percentile(s, 10))


FEELINGS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'other', 'sad', 'surprised', 'unknown']


def feel(x):
    """emotion2vec+ class probabilities"""
    import onnxruntime as ort
    x = np.asarray(x[:16000 * 12], np.float32)
    if len(x) < 16000: x = np.pad(x, (0, 16000 - len(x)))
    with _lock:
        if 'e2v' not in _c:
            o = ort.SessionOptions(); o.intra_op_num_threads = THREADS; o.log_severity_level = 3
            _c['e2v'] = ort.InferenceSession(TOOLS + '/e2v.onnx', o, providers=['CPUExecutionProvider'])
        s = _c['e2v']
        p = s.run(None, {s.get_inputs()[0].name: x[None]})[-1][0]
    return {k: float(v) for k, v in zip(FEELINGS, p)}


def gap(x):
    """longest pause inside a 16 kHz clip, in seconds"""
    n = len(x) // 320
    if n < 3: return 0.0
    e = np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1))
    on = np.where(e > max(e.max() * 0.03, 1e-4))[0]
    return float((np.diff(on).max() - 1) * 0.02) if len(on) > 1 else 0.0
