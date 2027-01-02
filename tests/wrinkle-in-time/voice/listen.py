"""Automatic listening: pitch, arousal/valence, emotion class and predicted naturalness.
Used only to choose between takes; none of these models ship with the game."""
import logging, os, warnings
warnings.filterwarnings('ignore')
import numpy as np, torch, torch.nn as nn, librosa, soundfile as sf

torch.set_num_threads(int(os.environ.get('WIT_THREADS', '4')))
M = os.environ.get('WIT_MODELS', '/tmp/wit/tts/models')
_c = {}


def load(p):
    y, sr = sf.read(p, dtype='float32')
    if y.ndim > 1: y = y.mean(1)
    if sr != 16000: y = librosa.resample(y, orig_sr=sr, target_sr=16000)
    return np.pad(y, (0, max(0, 8000 - len(y))))


def backbone(w, sd):
    want = w.state_dict(); got = {}
    for k, v in sd.items():
        if not k.startswith('wav2vec2.'): continue
        k = k[9:]
        if k not in want: k = k.replace('weight_g', 'parametrizations.weight.original0').replace('weight_v', 'parametrizations.weight.original1')
        got[k] = v
    w.load_state_dict(got)


def emotion(y):
    if 'e' not in _c:
        from funasr import AutoModel
        logging.disable(logging.WARNING)
        _c['e'] = AutoModel(model=M + '/e2v', disable_update=True, disable_pbar=True, device='cpu', log_level='ERROR')
    r = _c['e'].generate(y, granularity='utterance', extract_embedding=False, disable_pbar=True)[0]
    return {l.split('/')[-1]: round(float(s), 3) for l, s in zip(r['labels'], r['scores'])}


def dims(y):
    if 'd' not in _c:
        from transformers import Wav2Vec2Config
        from transformers.models.wav2vec2.modeling_wav2vec2 import Wav2Vec2Model
        from safetensors.torch import load_file
        cfg = Wav2Vec2Config.from_pretrained(M + '/dim')
        w = Wav2Vec2Model(cfg); h = nn.Sequential(nn.Linear(cfg.hidden_size, cfg.hidden_size), nn.Tanh(), nn.Linear(cfg.hidden_size, 3))
        sd = load_file(M + '/dim/model.safetensors')
        backbone(w, sd)
        h[0].load_state_dict({'weight': sd['classifier.dense.weight'], 'bias': sd['classifier.dense.bias']})
        h[2].load_state_dict({'weight': sd['classifier.out_proj.weight'], 'bias': sd['classifier.out_proj.bias']})
        _c['d'] = (w.eval(), h.eval())
    w, h = _c['d']; x = (y - y.mean()) / (y.std() + 1e-7)
    with torch.no_grad(): o = h(w(torch.from_numpy(x)[None])[0].mean(1))[0].numpy()
    return dict(aro=round(float(o[0]), 3), dom=round(float(o[1]), 3), val=round(float(o[2]), 3))


def mos(y):
    if 'm' not in _c: _c['m'] = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True, verbose=False)
    with torch.no_grad(): return round(float(_c['m'](torch.from_numpy(y)[None], 16000)[0]), 2)


def prosody(y):
    f0 = librosa.yin(y, fmin=65, fmax=600, sr=16000, frame_length=1024, hop_length=256)
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=256)[0]
    n = min(len(f0), len(rms)); f0, rms = f0[:n], rms[:n]
    f = f0[rms > max(rms.max() * 0.12, 1e-3)]; f = f[(f > 70) & (f < 590)]
    if len(f) < 5: f = np.array([150.])
    st = 12 * np.log2(f / np.median(f))
    return dict(f0=round(float(np.median(f))), rng=round(float(np.percentile(st, 90) - np.percentile(st, 10)), 1), dur=round(len(y) / 16000, 2))


def listen(p, full=True):
    y = load(p); d = prosody(y); d.update(dims(y))
    if full: d['emo'] = emotion(y); d['mos'] = mos(y)
    return d


def persona(y):
    """Estimated age in years and the odds of a female, male or child voice."""
    if 'a' not in _c:
        from transformers import Wav2Vec2Config
        from transformers.models.wav2vec2.modeling_wav2vec2 import Wav2Vec2Model
        from safetensors.torch import load_file
        cfg = Wav2Vec2Config.from_pretrained(M + '/ag'); sd = load_file(M + '/ag/model.safetensors')
        w = Wav2Vec2Model(cfg); backbone(w, sd)
        def head(n, k):
            h = nn.Sequential(nn.Linear(cfg.hidden_size, cfg.hidden_size), nn.Tanh(), nn.Linear(cfg.hidden_size, k))
            h[0].load_state_dict({'weight': sd[n + '.dense.weight'], 'bias': sd[n + '.dense.bias']}); h[2].load_state_dict({'weight': sd[n + '.out_proj.weight'], 'bias': sd[n + '.out_proj.bias']})
            return h.eval()
        _c['a'] = (w.eval(), head('age', 1), head('gender', 3))
    w, a, g = _c['a']; x = (y - y.mean()) / (y.std() + 1e-7)
    with torch.no_grad():
        e = w(torch.from_numpy(x)[None])[0].mean(1); age = float(a(e)[0, 0]) * 100; p = torch.softmax(g(e), 1)[0].tolist()
    return dict(age=round(age), fem=round(p[0], 2), male=round(p[1], 2), child=round(p[2], 2))
