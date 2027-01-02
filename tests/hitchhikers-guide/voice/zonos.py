# Shapes designed voices with ZONOS3-Mini (Zyphra, Apache 2.0): encodes a clip as a speaker
# embedding, steers its accent and pitch, and speaks a reference passage in the result.
# Expects a ZONOS3-Mini checkout with its ggml server in $ZONOS, serving on port 1919.
import base64, glob, io, json, os, subprocess, tempfile, urllib.request, urllib.error
import numpy as np, soundfile as sf

Z = os.environ.get('ZONOS', '/tmp/z/ZONOS3-Mini')
G = f'{Z}/servers/ggml'
URL = 'http://127.0.0.1:1919'
SR = 44100
DIRS = {}
for d in ['speaker_attributes_mect60k_x10', 'pitch_mect60k_x10', 'voice_quality_mect60k_x10', 'english_accents_mect60k_x10',
          'channel_mect60k_x10', 'speaker_accents_mect60k_x10']:
    for f in glob.glob(f'{Z}/assets/steering/{d}/*.npy'): DIRS[os.path.basename(f)[:-4]] = np.load(f).astype(np.float32).ravel()


def unit(v): return v / np.linalg.norm(v)
def lean(e, d): return float(unit(e) @ unit(DIRS[d]))


def steer(e, d):
    n = np.linalg.norm(e); o = e.copy()
    for k, v in d.items(): o = o + v * DIRS[k]
    return (unit(o) * n).astype(np.float32)


def toward(e, d, want, most=1.6):
    """How far to steer along d to reach the given lean."""
    return float(np.clip((want - lean(e, d)) * np.linalg.norm(e) / np.linalg.norm(DIRS[d]), 0, most))


def encode(x, sr):
    with tempfile.TemporaryDirectory() as t:
        sf.write(f'{t}/a.wav', x, sr)
        subprocess.run([f'{G}/build/spk-encoder-cli', f'{G}/gguf/spk-encoder.gguf', '--audio', f'{t}/a.wav', f'{t}/e.npy', '--cpu'],
                       capture_output=True, check=True, env={**os.environ, 'LD_LIBRARY_PATH': f'{G}/build/ggml/src'})
        return np.load(f'{t}/e.npy').astype(np.float32).ravel()


def speak(e, text, seed=1, lang='en_gb', rate=14.5, controls=None):
    b = io.BytesIO(); np.save(b, e.astype(np.float32))
    req = dict(text=text, language=lang, stream=False, format='pcm', laci=True, speaker_embedding_base64=base64.b64encode(b.getvalue()).decode(),
               speaker_mode='embedding', seed=seed, condition_values={'speaking_rate': round(rate, 1)}, max_tokens=int(80 + len(text) * 2.4))
    if controls: req['controls'] = controls
    r = urllib.request.Request(URL + '/v2/generate', json.dumps(req).encode(), {'Content-Type': 'application/json'})
    try: a = np.frombuffer(urllib.request.urlopen(r, timeout=900).read(), '<f4').copy()
    except urllib.error.HTTPError as err: raise RuntimeError(err.read().decode())
    h = SR // 100; n = len(a) // h
    if n < 5: return a
    v = np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1)); on = np.where(v > max(v.max() * 0.02, 1e-4))[0]
    return a[max(0, on[0] - 8) * h:(on[-1] + 25) * h] if len(on) else a
