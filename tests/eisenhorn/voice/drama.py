"""Client for Fish Audio Drama 3 served by audio.cpp (see README.md)."""
import io, json, os, subprocess, time
import numpy as np, requests, soundfile as sf

URL = os.environ.get('DRAMA_URL', 'http://127.0.0.1:8130')
SR = 44100
FPS = 21.5  # acoustic frames per second
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536,
           'fish_drama3.codec_window_frames': 32, 'fish_drama3.reuse_reference_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
_proc = None


def up():
    try: return requests.get(URL + '/health', timeout=2).ok
    except requests.RequestException: return False


def serve(binary, model, work='/tmp/drama-srv'):
    """Start a CPU server unless one is answering."""
    global _proc
    if up(): return
    os.makedirs(work, exist_ok=True)
    cfg = {'host': '127.0.0.1', 'port': int(URL.rsplit(':', 1)[1]), 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False,
           'models': [{'id': 'd3', 'family': 'fish_drama3', 'path': model, 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}]}
    json.dump(cfg, open(work + '/srv.json', 'w'))
    cmd = [binary, '--config', work + '/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    _proc = subprocess.Popen(cmd, stdout=open(work + '/srv.log', 'a'), stderr=subprocess.STDOUT)
    for _ in range(400):
        if up(): return
        if _proc.poll() is not None: break
        time.sleep(1)
    raise RuntimeError('Drama 3 server failed: ' + open(work + '/srv.log').read()[-1500:])


def stop():
    global _proc
    if _proc: _proc.terminate(); _proc.wait(); _proc = None


def budget(text, slack=2.4):
    return int(min(900, (len(text) / 13 * slack + 3.5) * FPS))


def gen(prompt, ref, ref_text, seed=0, max_tokens=600, **opt):
    """Returns (audio at 44.1 kHz, whether the frame budget ran out)."""
    o = {'max_tokens': max_tokens, 'text_chunk_size': 1200, **opt}
    body = {'model': 'd3', 'response_format': 'wav', 'input': prompt, 'voice_ref': ref, 'reference_text': ref_text, 'seed': seed, 'options': o}
    r = requests.post(URL + '/v1/audio/speech', json=body, timeout=1200)
    if not r.ok: raise RuntimeError(f'{r.status_code} {r.text[:300]}')
    a, sr = sf.read(io.BytesIO(r.content), dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    assert sr == SR, sr
    return a, len(a) / sr * FPS > max_tokens - 5


if __name__ == '__main__':  # python drama.py <audiocpp_server> <model.gguf>
    import sys
    serve(sys.argv[1], os.path.abspath(sys.argv[2]))
    print('Drama 3 is serving on', URL, flush=True)
    try: _proc.wait()
    finally: stop()
