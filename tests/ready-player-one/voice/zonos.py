# Client for a local zonos3-server (github.com/Zyphra/ZONOS3, servers/ggml).
import base64, io, json, os, subprocess, tempfile, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf

ROOT = os.environ.get('ZONOS', '/tmp/rpo/v/zonos')
URL = os.environ.get('ZONOS_URL', 'http://127.0.0.1:1919')
STEER = f'{ROOT}/assets/steering'
SETS = json.load(open(f'{STEER}/studio_bundle_mect60k_x10.json'))['sets']
SETS['emo'] = 'speaker_emotions_mect60k'  # within-speaker emotion shifts in embedding space
RAW = {'identity', 'pitch', 'accents_en', 'accents_l1', 'mandarin', 'texture', 'room', 'emo'}
SR = 44100

_d = {}
def direction(k):
    if k not in _d:
        s, n = k.split('.')
        _d[k] = np.load(f'{STEER}/{SETS[s]}/{n}.npy').astype(np.float32).reshape(-1)
    return _d[k]

def steer(e, ctl):
    d = np.zeros_like(e)
    for k, v in ctl.items():
        if v and k.split('.')[0] in RAW: d += v * direction(k)
    o = e + d
    return (o * np.linalg.norm(e) / np.linalg.norm(o)).astype(np.float32)

def b64(e):
    b = io.BytesIO(); np.save(b, np.asarray(e, np.float32)); return base64.b64encode(b.getvalue()).decode()

def encode(wav):
    g = f'{ROOT}/servers/ggml'
    with tempfile.TemporaryDirectory() as t:
        subprocess.run([f'{g}/build/spk-encoder-cli', f'{g}/gguf/spk-encoder.gguf', '--audio', wav, f'{t}/e.npy', '--cpu'], check=True, capture_output=True)
        return np.load(f'{t}/e.npy').astype(np.float32).reshape(-1)

def gen(text, e, ctl=None, seed=1, **kw):
    ctl = ctl or {}
    req = dict(text=text, stream=False, stream_decode='whole', format='wav', seed=seed, text_normalization=False,
               speaker_embedding_base64=b64(steer(e, ctl)), speaker_mode='embedding', **kw)
    hid = {k: round(v, 3) for k, v in ctl.items() if v and k.split('.')[0] not in RAW}
    if hid: req['controls'] = hid
    r = urllib.request.Request(URL + '/v2/generate', json.dumps(req).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as err: raise RuntimeError(err.read().decode()[:400])
    return sf.read(io.BytesIO(data), dtype='float32')[0]

def many(fn, jobs, n=4):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(fn, jobs))

def blend(a, b, t):
    na, nb = np.linalg.norm(a), np.linalg.norm(b); u, v = a / na, b / nb
    th = np.arccos(np.clip(u @ v, -1, 1))
    o = (np.sin((1 - t) * th) * u + np.sin(t * th) * v) / np.sin(th)
    return (o * (na * (1 - t) + nb * t)).astype(np.float32)
