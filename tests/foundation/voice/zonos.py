"""Client for a local zonos3-server (see studio.sh). Voices are 192-d speaker embeddings;
embedding-space directions are applied here, hidden-space ones by the server."""
import base64, glob, io, json, os, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np

H = os.environ.get('TTS_HOME', '/tmp/fvo')
ROOT = os.environ.get('ZONOS', f'{H}/zonos')
URL = os.environ.get('ZONOS_URL', 'http://127.0.0.1:1919')
SR = 44100
RAW = ['speaker_emotions_mect60k', 'speaker_attributes_mect60k_x10', 'pitch_mect60k_x10', 'voice_quality_mect60k_x10',
       'english_accents_mect60k_x10', 'channel_mect60k_x10']
_dirs = {}


def direction(k):
    if not _dirs:
        _dirs.update({os.path.basename(f)[:-4]: np.load(f).astype(np.float32).ravel() for d in RAW for f in glob.glob(f'{ROOT}/assets/steering/{d}/*.npy')})
    return _dirs[k]


def unit(v): return v / (np.linalg.norm(v) + 1e-9)
def cos(a, b): return float(unit(a) @ unit(b))


def steer(e, doses):
    o = e.astype(np.float32).copy()
    for k, v in doses.items():
        if v: o += v * direction(k)
    return (unit(o) * np.linalg.norm(e)).astype(np.float32)


def blend(a, b, t):
    u, v = unit(a), unit(b); th = np.arccos(np.clip(u @ v, -1, 1)) + 1e-6
    o = (np.sin((1 - t) * th) * u + np.sin(t * th) * v) / np.sin(th)
    return (o * (np.linalg.norm(a) * (1 - t) + np.linalg.norm(b) * t)).astype(np.float32)


def pack(v): return base64.b64encode(np.asarray(v, '<f2').tobytes()).decode()
def unpack(s): return np.frombuffer(base64.b64decode(s), '<f2').astype(np.float32)


def b64(e):
    b = io.BytesIO(); np.save(b, np.asarray(e, np.float32)); return base64.b64encode(b.getvalue()).decode()


def api(path, body=None):
    r = urllib.request.Request(URL + path, json.dumps(body).encode() if body else None, {'Content-Type': 'application/json', 'X-TTS-Session-ID': 'foundation'})
    return json.load(urllib.request.urlopen(r, timeout=300))


def encode(wav):
    s = api('/v2/speakers', {'label': os.path.basename(wav), 'speaker_audio_base64': base64.b64encode(open(wav, 'rb').read()).decode(), 'speaker_audio_name': 'a.wav'})
    return np.array(api(f"/v2/speakers/{s['id']}/embedding")['embedding'], np.float32)


def gen(text, e, ctl=None, seed=1, rate=None, loud=-20, **kw):
    cond = {'fmax': 20000, 'loudness': loud}
    if rate: cond['speaking_rate'] = round(rate, 2)
    req = dict(text=text, language='en_us', stream=False, stream_decode='whole', format='pcm', laci=True, text_normalization=False,
               speaker_embedding_base64=b64(e), speaker_mode='embedding', seed=int(seed) % 2 ** 31, condition_values=cond,
               max_tokens=int(min(900, 90 + len(text) * 2.6)))
    ctl = {k: round(v, 2) for k, v in (ctl or {}).items() if abs(v) >= 0.01}
    if ctl: req['controls'] = ctl
    req.update(kw)
    r = urllib.request.Request(URL + '/v2/generate', json.dumps(req).encode(), {'Content-Type': 'application/json'})
    for i in range(4):
        try: return np.nan_to_num(np.frombuffer(urllib.request.urlopen(r, timeout=900).read(), '<f4').copy())
        except urllib.error.HTTPError as err: raise RuntimeError(f'{err.read().decode()[:300]} :: {text}')
        except (urllib.error.URLError, ConnectionError):
            if i == 3: raise
            time.sleep(5)


def many(fn, jobs, n=8):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(fn, jobs))


def trim(a, sr=SR, lead=0.06, tail=0.18):
    h = sr // 100; n = len(a) // h
    if n < 5: return a
    e = np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1))
    on = np.where(e > max(e.max() * 0.015, 2e-4))[0]
    if not len(on): return a[:0]
    return a[max(0, on[0] - int(lead * 100)) * h:min(len(a), (on[-1] + 1 + int(tail * 100)) * h)]
