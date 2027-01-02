"""Designs an original reference voice for each role from the written descriptions in cast.json,
using Qwen3-TTS VoiceDesign. Several candidates are tried and the most natural one in range is kept.
  python cast.py QUEUE [role ...]"""
import io, json, os, subprocess, sys, time, urllib.request
import numpy as np, soundfile as sf
import listen as L

H = os.environ.get('STUDIO', '/tmp/dr'); HERE = os.path.dirname(os.path.abspath(__file__))
MAIN = {'john', 'emma', 'bumstead', 'schreber', 'hand', 'book', 'walenski', 'karl'}
URL = 'http://127.0.0.1:8096'


def serve():
    cfg = f'{H}/qwen.json'
    json.dump({'host': '127.0.0.1', 'port': 8096, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False,
               'models': [{'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}]}, open(cfg, 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', cfg, '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(cfg + '.log', 'a'), stderr=subprocess.STDOUT)
    for _ in range(300):
        if srv.poll() is not None: sys.exit(open(cfg + '.log').read()[-800:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); return srv
        except Exception: time.sleep(1)
    srv.kill(); sys.exit('no server')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    return sf.read(io.BytesIO(urllib.request.urlopen(r, timeout=900).read()), dtype='float32')


def main():
    q, only = sys.argv[1], sys.argv[2:]
    C = json.load(open(f'{HERE}/cast.json')); os.makedirs(f'{q}/refs', exist_ok=True)
    mp = f'{q}/refs/refs.json'; meta = json.load(open(mp)) if os.path.exists(mp) else {}
    srv = serve()
    try:
        for v, c in C.items():
            if (only and v not in only) or (not only and v in meta): continue
            best = None
            for i in range(3 if v in MAIN else 2):
                if i >= 1 and best and v not in MAIN and best[0] > 4.0: break
                a, sr = gen({'input': c['text'], 'instruct': c['instruct'], 'language': 'English', 'seed': c['seed'] + i, 'max_tokens': 400})
                o = L.listen(L.to16(a, sr), [c['text']])
                lo, hi = c['f0']
                off = 0 if lo <= o['f0'] <= hi else min(abs(o['f0'] - lo), abs(o['f0'] - hi)) / lo
                s = o['mos'] + 4 * (o['acc'] - 1) - 4 * off - max(0, o['gap'] - 1.2) + 0.03 * min(o['rng'], 10)
                print(v, i, f"s={s:.2f} mos={o['mos']} f0={o['f0']} acc={o['acc']} rng={o['rng']} {o['speech']}s", flush=True)
                if not best or s > best[0]: best = (s, a, sr, o, c['seed'] + i)
            s, a, sr, o, seed = best
            a = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.25) * sr)]
            a = a * min(4, 0.1 / (np.sqrt((a ** 2).mean()) + 1e-9)); a = a / max(1, np.abs(a).max() / 0.95)
            sf.write(f'{q}/refs/{v}.wav', a, sr, subtype='PCM_16')
            meta[v] = {'text': c['text'], 'aro': o['aro'], 'val': o['val'], 'f0': o['f0'], 'mos': o['mos'], 'seed': seed}
            json.dump(meta, open(mp, 'w'), indent=0)
    finally: srv.terminate()


main()
