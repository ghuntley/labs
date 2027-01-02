"""Runs the casting models through audio.cpp: Qwen3-TTS VoiceDesign invents voices from
descriptions, ZONOS3-Mini blends and reshapes timbres as speaker embeddings."""
import glob, json, os, shutil, subprocess, tempfile
import numpy as np, soundfile as sf

H = os.environ.get('STUDIO', '/tmp/dr')
CLI = f'{H}/acpp/audiocpp_cli'
ASSETS = f'{H}/zr/assets'
MODELS = {'qwen': ('vdes', 'qwen3_tts', f'{H}/m/qwen.gguf'), 'zonos': ('clon', 'zonos3', f'{H}/z/backbone-ptq.gguf')}


def run(model, reqs, out, extra=()):
    """reqs: [{id, text, seed, options, ...}] -> writes out/<id>.wav for each one missing."""
    os.makedirs(out, exist_ok=True)
    assert not any('.' in r['id'] for r in reqs), 'ids may not hold dots'
    todo = [r for r in reqs if not os.path.exists(f"{out}/{r['id']}.wav")]
    task, fam, path = MODELS[model]
    for i in range(0, len(todo), 12):
        part = [{**r, 'options': {k: str(v) for k, v in r.get('options', {}).items()}} for r in todo[i:i + 12]]
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f: json.dump(part, f)
        cmd = [CLI, '--task', task, '--family', fam, '--model', path, '--backend', 'cpu', '--threads', str(os.cpu_count()),
               '--request-sequence', f.name, '--out-dir', out, *extra]
        if model == 'zonos': cmd += ['--model-spec-override', f'{H}/acpp/model_specs']
        if model == 'qwen': cmd += ['--backend-impl', 'optimized_v1']
        r = subprocess.run(cmd, capture_output=True, text=True)
        os.remove(f.name)
        if r.returncode: print('engine failed', model, (r.stdout + r.stderr)[-600:], flush=True)
        print(model, min(i + 12, len(todo)), '/', len(todo), flush=True)


def trim(a, sr, lead=0.06, tail=0.2):
    h = sr // 100; n = len(a) // h
    if n < 5: return a
    e = np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1)); on = np.where(e > max(e.max() * 0.02, 2e-4))[0]
    if not len(on): return a
    return a[max(0, on[0] - int(lead * 100)) * h:min(len(a), (on[-1] + int(tail * 100)) * h)]


def wav(src, dst, secs=None):
    a, sr = sf.read(src, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    a = trim(a, sr)
    if secs: a = a[:int(secs * sr)]
    sf.write(dst, a / (np.abs(a).max() + 1e-9) * 0.8, sr, subtype='PCM_16')
    return dst


# ---- ZONOS3 embeddings
def encode(files, cache):
    """{name: audio path} -> {name: embedding}"""
    os.makedirs(cache, exist_ok=True)
    todo = [k for k in files if not os.path.exists(f'{cache}/{k}.npy')]
    if todo:
        with tempfile.TemporaryDirectory(dir=H) as d:
            reqs = [{'id': k, 'voice_ref': wav(files[k], f'{d}/{k}.wav', 10), 'options': {'encode_reference_only': 'true'}} for k in todo]
            run('zonos', reqs, d + '/o')
            for k in todo:
                p = f'{d}/o/{k}/zonos3_speaker_embedding.npy'
                if os.path.exists(p): shutil.move(p, f'{cache}/{k}.npy')
    return {k: np.load(f'{cache}/{k}.npy').astype(np.float32).ravel() for k in files if os.path.exists(f'{cache}/{k}.npy')}


_dirs = {}
def direction(k):
    if not _dirs:
        for d in ['speaker_emotions_mect60k', 'speaker_attributes_mect60k_x10', 'pitch_mect60k_x10', 'voice_quality_mect60k_x10',
                  'english_accents_mect60k_x10', 'channel_mect60k_x10', 'speaker_accents_mect60k_x10']:
            for f in glob.glob(f'{ASSETS}/steering/{d}/*.npy'): _dirs[os.path.basename(f)[:-4]] = np.load(f).astype(np.float32).ravel()
    return _dirs[k]


def unit(v): return v / (np.linalg.norm(v) + 1e-9)


def steer(e, **dose):
    o = e.astype(np.float32).copy()
    for k, v in dose.items():
        if v: o += v * direction(k)
    return (unit(o) * np.linalg.norm(e)).astype(np.float32)


def mix(parts):
    """[(embedding, weight)] -> one embedding"""
    tot = sum(w for _, w in parts)
    u = sum(unit(e) * w for e, w in parts); n = sum(np.linalg.norm(e) * w for e, w in parts) / tot
    return (unit(u) * n).astype(np.float32)


def preset(name):
    return np.load(glob.glob(f'{ASSETS}/default_voices/*/{name}_*.embedding.npy')[0]).astype(np.float32).ravel()


def speak(jobs, out):
    """jobs: [{id, e, text, seed, rate}] -> out/<id>.wav"""
    os.makedirs(out + '/e', exist_ok=True); reqs = []
    for j in jobs:
        p = os.path.abspath(f"{out}/e/{j['id']}.npy"); np.save(p, j['e'].astype(np.float32))
        o = {'speaker_embedding_file': p, 'loudness': -20, 'fmax': 20000, 'speaking_rate_bps': round(j.get('rate', 15), 1),
             'max_tokens': int(60 + len(j['text']) * 2.2), 'text_normalization': 'false'}
        if j.get('cfg'): o['guidance_scale'] = j['cfg']
        reqs.append({'id': j['id'], 'text': j['text'], 'seed': j.get('seed', 7), 'options': o})
    run('zonos', reqs, out)
