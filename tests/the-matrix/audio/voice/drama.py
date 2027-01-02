"""Client for a local audio.cpp server: Fish Audio Drama 3 (drama3-small GGUF) performs lines,
Qwen3-TTS VoiceDesign invents reference voices."""
import io, json, os, signal, subprocess, time, urllib.error, urllib.request
import soundfile as sf

WORK = os.environ.get('MXA_WORK', '/tmp/a')
HOME = os.path.join(WORK, 'd3')
PORT = int(os.environ.get('MXA_DRAMA_PORT', '8137'))
URL = f'http://127.0.0.1:{PORT}'
FPS = 44100 / 2048  # acoustic frames per second
QWEN = ('audio-cpp/audio.cpp-gguf', '0dc9c9307387635eb7731ae879671026c6994824', 'Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf')

# Experts stay memory-mapped so the 10 GB model shares a 16 GB machine with the judges.
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536,
           'fish_drama3.codec_window_frames': 32, 'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
           'fish_drama3.reference_cache_slots': 16}
_proc = None
PIDF, CFGF, LOGF = (os.path.join(HOME, f'srv{PORT}.{e}') for e in ('pid', 'json', 'log'))


def alive():
    try:
        urllib.request.urlopen(URL + '/health', timeout=3); return True
    except Exception:
        return False


def running():
    try:
        return json.load(open(CFGF))['models'][0]['family'] if alive() else None
    except Exception:
        return None


def stop():
    global _proc
    try:
        pid = int(open(PIDF).read())
        if pid > 1 and b'audiocpp_server' in open(f'/proc/{pid}/cmdline', 'rb').read():
            os.kill(pid, signal.SIGTERM)
            for _ in range(40):
                if _proc: _proc.poll()
                if not os.path.exists(f'/proc/{pid}') or (_proc and _proc.returncode is not None): break
                time.sleep(0.5)
            else: os.kill(pid, signal.SIGKILL)
    except (OSError, ValueError):
        pass
    _proc = None


def start(kind='drama'):
    fam = 'fish_drama3' if kind == 'drama' else 'qwen3_tts'
    if running() == fam: return
    stop()
    global _proc
    if kind == 'drama':
        cache = os.path.join(HOME, 'refcache'); os.makedirs(cache, exist_ok=True)
        m = {'id': 'm', 'family': fam, 'path': os.path.join(HOME, 'drama3-small-IQ3_XXS.gguf'), 'task': 'clon', 'mode': 'offline',
             'session_options': {**SESSION, 'fish_drama3.reference_cache_dir': cache}}
    else:
        p = os.path.join(WORK, 'am', QWEN[2])
        if not os.path.exists(p):
            subprocess.run(['hf', 'download', QWEN[0], QWEN[2], '--revision', QWEN[1], '--local-dir', os.path.join(WORK, 'am')], check=True, stdout=subprocess.DEVNULL)
        m = {'id': 'm', 'family': fam, 'path': p, 'task': 'vdes', 'mode': 'offline'}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(CFGF, 'w'))
    cmd = [os.path.join(HOME, 'acpp/audiocpp_server'), '--config', CFGF, '--no-ui', '--peak-policy', 'lookahead']
    if 'avx512f' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    _proc = subprocess.Popen(cmd, stdout=open(LOGF, 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    open(PIDF, 'w').write(str(_proc.pid))
    for _ in range(600):
        if _proc.poll() is not None: raise RuntimeError('server died: ' + open(LOGF).read()[-800:])
        if alive(): return
        time.sleep(1)
    raise RuntimeError('server did not start')


def _post(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try:
        data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'{e.code} {e.read().decode(errors="replace")[:300]}')
    except TimeoutError:
        stop(); raise RuntimeError('timed out')
    except OSError as e:
        raise RuntimeError(f'connection: {e}')
    try: x, sr = sf.read(io.BytesIO(data), dtype='float32')
    except Exception as e: raise RuntimeError(f'bad audio: {e}')
    return (x.mean(1) if x.ndim > 1 else x), sr


def gen(text, ref, ref_text, seed=1, max_sec=12, **opt):
    """-> float32 mono samples at 44.1 kHz."""
    x, sr = _post({'input': text, 'voice_ref': ref, 'reference_text': ref_text, 'seed': seed,
                   'options': {'max_tokens': int(max_sec * FPS), 'text_chunk_size': 600, **opt}})
    assert sr == 44100, sr
    return x


def design(text, desc, seed=1):
    return _post({'input': text, 'instruct': desc, 'language': 'English', 'seed': seed, 'max_tokens': 260})
