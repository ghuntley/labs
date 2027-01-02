# Client for a local audio.cpp server. Fish Audio Drama 3 performs the lines;
# Qwen3-TTS VoiceDesign invents reference voices. One model is loaded at a time.
import io, json, os, signal, subprocess, time, urllib.error, urllib.request
import soundfile as sf

HOME = os.environ.get('STUDIO', '/tmp/studio')
W = f'{HOME}/w'
PORT = int(os.environ.get('STUDIO_PORT', 8141))
URL = f'http://127.0.0.1:{PORT}'
FPS = 44100 / 2048  # acoustic frames per second
# The experts stay memory-mapped so the 14 GB model shares 16 GB with the listeners.
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536,
           'fish_drama3.codec_window_frames': 32, 'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
           'fish_drama3.reference_cache_slots': 40, 'fish_drama3.reference_cache_dir': f'{W}/cache'}
FAMILY = {'drama': ('fish_drama3', 'clon'), 'design': ('qwen3_tts', 'vdes')}
WEIGHTS = {'drama': 'v2', 'design': 'design'}
PID, CFG, LOG = (f'{W}/server.{e}' for e in ('pid', 'json', 'log'))
_proc = None

def alive():
    try: urllib.request.urlopen(URL + '/health', timeout=3); return True
    except Exception: return False

def _config(kind, extra=None):
    fam, task = FAMILY[kind]
    m = {'id': 'm', 'family': fam, 'path': f"{HOME}/m/{WEIGHTS[kind]}.gguf", 'task': task, 'mode': 'offline'}
    if kind == 'drama': m['session_options'] = {**SESSION, **(extra or {})}
    return {'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}

def stop():
    global _proc
    try:
        pid = int(open(PID).read())
        if pid > 1 and b'audiocpp_server' in open(f'/proc/{pid}/cmdline', 'rb').read():
            os.kill(pid, signal.SIGTERM)
            for _ in range(40):
                if _proc: _proc.poll()
                if not os.path.exists(f'/proc/{pid}') or (_proc and _proc.returncode is not None): break
                time.sleep(0.5)
            else: os.kill(pid, signal.SIGKILL); time.sleep(2)
    except (OSError, ValueError): pass
    _proc = None

def start(kind='drama', extra=None):
    """Starts the server, or adopts one left running with the same settings."""
    global _proc
    cfg = _config(kind, extra)
    try:
        if json.load(open(CFG)) == cfg and alive(): return
    except (OSError, ValueError): pass
    stop(); os.makedirs(f'{W}/cache', exist_ok=True)
    while not os.path.exists(f'{HOME}/m/{WEIGHTS[kind]}.gguf'):
        if os.path.exists(f'{HOME}/m/{kind}.failed'): raise RuntimeError(f'{kind} weights could not be fetched')
        time.sleep(5)
    json.dump(cfg, open(CFG, 'w'))
    cmd = [f'{HOME}/acpp/audiocpp_server', '--config', CFG, '--no-ui', '--peak-policy', 'lookahead']
    if 'avx512f' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    _proc = subprocess.Popen(cmd, stdout=open(LOG, 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    open(PID, 'w').write(str(_proc.pid))
    for _ in range(600):
        if _proc.poll() is not None: raise RuntimeError('speech server died: ' + open(LOG).read()[-800:])
        if alive(): return
        time.sleep(1)
    stop(); raise RuntimeError('speech server did not start')

def _post(body, timeout=900):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=timeout).read()
    except urllib.error.HTTPError as e: raise RuntimeError(f'{e.code} {e.read().decode(errors="replace")[:300]}')
    except Exception as e: stop(); raise RuntimeError(f'speech server failed: {e}')
    x, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (x.mean(1) if x.ndim > 1 else x), sr

def perform(text, ref, ref_text, seed=1, cap=12.0, **opt):
    """-> 44.1 kHz samples."""
    o = {'max_tokens': int(cap * FPS), 'text_chunk_size': 800, 'temperature': 1.0, 'top_p': 0.9, 'top_k': 4097, **opt}
    x, sr = _post({'input': text, 'voice_ref': ref, 'reference_text': ref_text, 'seed': seed, 'options': o}, 180 + cap * 20)
    assert sr == 44100, sr
    return x

def design(text, desc, seed=1):
    return _post({'input': text, 'instruct': desc, 'language': 'English', 'seed': seed, 'max_tokens': 320})
