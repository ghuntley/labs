"""Records auditions, then hands over to the batched studio.
  python studio.py QUEUE WORKER
QUEUE/jobs/*.json lists auditions {id, text, design, seed}; results go to QUEUE/out/<phase>/."""
import glob, io, json, os, random, shutil, subprocess, sys, time, urllib.request
import soundfile as sf

Q, ME = sys.argv[1], sys.argv[2]
S = os.environ.get('STUDIO', '/tmp/studio'); W = S + '/w'; HERE = os.path.dirname(os.path.abspath(__file__))
URL = 'http://127.0.0.1:8141'


def status(**k):
    os.makedirs(f'{Q}/status', exist_ok=True)
    try: json.dump({'t': int(time.time()), **k}, open(f'{Q}/status/{ME}.json', 'w'))
    except OSError: pass


def todo():
    out = []
    for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]; d = f'{Q}/out/{ph}'; os.makedirs(d, exist_ok=True); have = set(os.listdir(d))
        out += [(d, j) for j in json.load(open(pf)) if j['id'] + '.json' not in have]
    return out


def auditions():
    import listen as L
    json.dump({'host': '127.0.0.1', 'port': 8141, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
               'models': [{'id': 'm', 'family': 'qwen3_tts', 'path': f'{S}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}]}, open(f'{W}/srv.json', 'w'))
    srv = subprocess.Popen([f'{S}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui'], stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT)
    open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(300):
        try: urllib.request.urlopen(URL + '/health', timeout=2); break
        except Exception: time.sleep(1)
    try:
        while not os.path.exists(f'{Q}/STOP'):
            left = todo()
            if not left: break
            d, j = random.choice(left[:4]); status(phase='cast', job=j['id'], left=len(left)); t0 = time.time()
            body = {'model': 'm', 'response_format': 'wav', 'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 300}
            r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps(body).encode(), {'Content-Type': 'application/json'})
            a, sr = sf.read(io.BytesIO(urllib.request.urlopen(r, timeout=600).read()), dtype='float32')
            if a.ndim > 1: a = a.mean(1)
            o = L.listen(L.to16(a, sr), [j['text']], keep=True, cast=True)
            b = io.BytesIO(); sf.write(b, a, sr, format='FLAC'); open(f"{d}/{j['id']}.flac", 'wb').write(b.getvalue())
            json.dump(o, open(f"{d}/{j['id']}.json", 'w'))
            print(j['id'], o.get('age'), o.get('g'), o['f0'], o['mos'], o['acc'], round(time.time() - t0), flush=True)
    finally:
        srv.kill(); srv.wait()


if os.path.exists(f'{S}/m/qwen.gguf') and todo(): auditions()
if os.path.exists(f'{Q}/STOP'): sys.exit(0)
if 'amx_int8' not in open('/proc/cpuinfo').read(): status(phase='error', err='no amx'); sys.exit(0)
while not os.path.exists(f'{S}/m/v2.gguf'):
    if os.path.exists(f'{S}/m/drama.failed'): sys.exit(1)
    status(phase='download'); time.sleep(5)
if not os.path.exists(f'{S}/d3srv'):
    shutil.copyfile(f'{Q}/engine/d3srv', f'{S}/d3srv.part'); os.chmod(f'{S}/d3srv.part', 0o755); os.replace(f'{S}/d3srv.part', f'{S}/d3srv')
if os.environ.get('CAST_ONLY'): sys.exit(0)
os.execv(sys.executable, [sys.executable, '-u', f'{HERE}/batch.py', Q, ME])
