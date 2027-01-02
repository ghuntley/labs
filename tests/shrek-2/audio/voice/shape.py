"""Client for ZONOS3-Mini (Apache 2.0), whose speaker space has directions for accent, pitch,
age and texture. Casting uses it to shape each designed voice. Needs a built checkout in $ZONOS
and a running zonos3-server (see zonos.sh)."""
import base64, glob, io, json, os, subprocess, tempfile, urllib.error, urllib.request
import numpy as np, soundfile as sf

ROOT = os.environ.get('ZONOS', '/tmp/z/ZONOS3-Mini')
G = f'{ROOT}/servers/ggml'
URL = os.environ.get('ZONOS_URL', 'http://127.0.0.1:1919')
SETS = {'id': 'speaker_attributes_mect60k_x10', 'pitch': 'pitch_mect60k_x10', 'en': 'english_accents_mect60k_x10', 'l1': 'speaker_accents_mect60k_x10',
        'tex': 'voice_quality_mect60k_x10', 'room': 'channel_mect60k_x10'}
ACCENT = {'scot': 'en.scottish', 'brit': 'en.british', 'us': 'en.american', 'es': 'l1.spa', 'de': 'l1.deu', 'fr': 'l1.fra'}

_d = {}
def axis(k):
    if k not in _d:
        s, n = k.split('.'); _d[k] = np.load(f'{ROOT}/assets/steering/{SETS[s]}/{n}.npy').astype(np.float32).ravel()
    return _d[k]

unit = lambda v: v / (np.linalg.norm(v) + 1e-9)
lean = lambda e, k: float(unit(e) @ unit(axis(k)))


def encode(x, sr):
    with tempfile.TemporaryDirectory() as t:
        sf.write(f'{t}/a.wav', x, sr, subtype='PCM_16')
        subprocess.run([f'{G}/build/spk-encoder-cli', f'{G}/gguf/spk-encoder.gguf', '--audio', f'{t}/a.wav', f'{t}/e.npy', '--cpu'], check=True, capture_output=True)
        return np.load(f'{t}/e.npy').astype(np.float32).ravel()


def steer(e, ctl):
    o = e + sum((v * axis(k) for k, v in ctl.items()), np.zeros_like(e))
    return (unit(o) * np.linalg.norm(e)).astype(np.float32)


def stock(name):
    return np.load(glob.glob(f'{ROOT}/assets/default_voices/*/{name}_*.embedding.npy')[0]).astype(np.float32).ravel()


def blend(a, b, t):
    n = np.linalg.norm(a) * (1 - t) + np.linalg.norm(b) * t
    return (unit(unit(a) * (1 - t) + unit(b) * t) * n).astype(np.float32)


def speak(e, text, seed=1, rate=15.0, lang='en_us', controls=None):
    b = io.BytesIO(); np.save(b, np.asarray(e, np.float32))
    req = dict(text=text, language=lang, stream=False, format='pcm', laci=True, speaker_embedding_base64=base64.b64encode(b.getvalue()).decode(), speaker_mode='embedding',
               seed=seed, condition_values={'speaking_rate': rate, 'loudness': -20, 'fmax': 20000}, max_tokens=400, stream_decode='whole')
    if controls: req['controls'] = controls
    r = urllib.request.Request(URL + '/v2/generate', json.dumps(req).encode(), {'Content-Type': 'application/json'})
    try: return np.frombuffer(urllib.request.urlopen(r, timeout=900).read(), '<f4').copy()
    except urllib.error.HTTPError as err: raise RuntimeError(err.read().decode()[:400])
