"""Runs one speech model at a time behind a local audio.cpp server."""
import io, json, os, subprocess, time, urllib.error, urllib.request
import soundfile as sf

HOME = os.environ.get('STUDIO', '/tmp/studio')
PORT = int(os.environ.get('STUDIO_PORT', 8137))
MODELS = {
    'drama': dict(family='fish_drama3', task='clon', session_options={
        'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 2048,
        'fish_drama3.codec_window_frames': 32, 'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
        'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
        'fish_drama3.reference_cache_dir': HOME + '/cache', 'fish_drama3.reference_cache_slots': 32}),
    'design': dict(family='qwen3_tts', task='vdes'),
}
_proc, _kind = None, None


def stop():
    global _proc, _kind
    if _proc:
        _proc.terminate()
        try:
            _proc.wait(20)
        except subprocess.TimeoutExpired:
            _proc.kill(); _proc.wait()
    _proc = _kind = None


def start(kind):
    global _proc, _kind
    if _kind == kind and alive():
        return
    stop()
    pidfile = f'{HOME}/server.pid'
    try:
        pid = int(open(pidfile).read())
        if pid > 1 and b'audiocpp_server' in open(f'/proc/{pid}/cmdline', 'rb').read():
            os.kill(pid, 9); time.sleep(3)
    except (OSError, ValueError):
        pass
    while not os.path.exists(f'{HOME}/m/{kind}.gguf'):
        if os.path.exists(f'{HOME}/m/{kind}.failed'):
            raise RuntimeError(f'{kind} model download failed')
        time.sleep(5)
    os.makedirs(f'{HOME}/cache', exist_ok=True)
    cfg = dict(host='127.0.0.1', port=PORT, backend='cpu', threads=os.cpu_count(), lazy_load=False, ui=False,
               models=[dict(id='voice', path=f'{HOME}/m/{kind}.gguf', mode='offline', **MODELS[kind])])
    json.dump(cfg, open(f'{HOME}/server.json', 'w'))
    cmd = [f'{HOME}/acpp/audiocpp_server', '--config', f'{HOME}/server.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read():
        cmd += ['--backend-impl', 'optimized_v1']
    _proc = subprocess.Popen(cmd, stdout=open(f'{HOME}/server.log', 'a'), stderr=subprocess.STDOUT)
    open(pidfile, 'w').write(str(_proc.pid))
    for _ in range(600):
        if _proc.poll() is not None:
            raise RuntimeError('speech server died: ' + open(f'{HOME}/server.log').read()[-800:])
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=2); _kind = kind; return
        except Exception:
            time.sleep(1)
    raise RuntimeError('speech server did not start')


def alive():
    return bool(_proc) and _proc.poll() is None


def speak(text, **kw):
    body = json.dumps({'model': 'voice', 'response_format': 'wav', 'input': text, **kw}).encode()
    req = urllib.request.Request(f'http://127.0.0.1:{PORT}/v1/audio/speech', body, {'Content-Type': 'application/json'})
    try:
        data = urllib.request.urlopen(req, timeout=1500).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode(errors='replace')[:400])
    x, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (x.mean(axis=1) if x.ndim > 1 else x), sr
