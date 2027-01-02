# Records queued lines with Fish Audio Drama 3, listens back and keeps the best take of each.
#   python studio.py QUEUE WORKER WORKERS [KIT]
# QUEUE/refs/<voice>.wav with refs.json {voice: {text, f0}}
# QUEUE/jobs/<phase>.json lists jobs (see direct.py); phases run in name order.
# Every take lands in QUEUE/out/<phase>/<id>.flac, end to end, with measurements in <id>.json.
# Workers leave once the queue has been empty for a short while, or when QUEUE/STOP exists.
import glob, hashlib, io, json, os, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request
import numpy as np, soundfile as sf
import listen as L, score as S

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
KIT = sys.argv[4] if len(sys.argv) > 4 else os.path.dirname(os.path.abspath(__file__))
H = os.environ.get('STUDIO', '/tmp/studio'); W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True); os.makedirs(W + '/cache', exist_ok=True)
URL = 'http://127.0.0.1:8147'; FPS = 44100 / 2048
IDLE = float(os.environ.get('STUDIO_IDLE', 240))
# Experts stay memory-mapped so the 10 GB model shares a 16 GB machine with the listeners.
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1792, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.reference_cache_slots': 16,
           'fish_drama3.reference_cache_dir': W + '/cache', 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv = None

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)

def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    for i in range(5):
        try:
            with open(tmp, 'wb') as f: f.write(data)
            os.replace(tmp, path); return
        except OSError:
            if i == 4: raise
            time.sleep(3 * (i + 1))

def status(**k):
    try: put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}).encode())
    except Exception: pass

def halt():
    global srv
    if srv:
        srv.terminate()
        try: srv.wait(20)
        except Exception: srv.kill(); srv.wait()
    srv = None

def start():
    global srv
    if srv and srv.poll() is None: return
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if pid > 1 and 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    while not os.path.exists(f'{H}/m/drama.gguf'):
        if os.path.exists(f'{H}/m/drama.failed'): raise RuntimeError('model download failed')
        status(phase='download'); time.sleep(5)
    m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': 8147, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512f' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')

def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr

REFS, VEC = {}, {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        x = L.load(p); r = REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=L.voiceprint(x), seen=[])
        if 'base' not in r: a, _ = L.feel(x); r['base'] = {k: a[k] for k in S.KEEP}
        r['rest'] = r['base']
    return REFS[v]

def settle(r, a):
    """Lean the resting voice toward how this speaker usually sounds."""
    r['seen'].append(a); w = min(0.8, len(r['seen']) / 40)
    r['base'] = {k: (1 - w) * b + w * float(np.mean([s[k] for s in r['seen']])) for k, b in r['rest'].items()}

def vec(d):
    if not VEC and os.path.exists(f'{Q}/refs/vec.json'): VEC.update({k: np.array(v, np.float32) for k, v in json.load(open(f'{Q}/refs/vec.json')).items()})
    return VEC.get(d)

def earlier(src):
    """An earlier take as a WAV file: 'phase/id#i'."""
    name, i = src.split('#'); m = json.load(open(f'{Q}/out/{name}.json'))['takes'][int(i)]
    a, sr = sf.read(f'{Q}/out/{name}.flac', dtype='float32', start=m['at'], frames=m['n'])
    p = f'{W}/prev.wav'; sf.write(p, a, sr, subtype='PCM_16')
    return {'text': m['text'], 'audio_path': p}

def trim(a, sr):
    h = sr // 100; n = len(a) // h
    if n < 5: return a
    db = 10 * np.log10((a[:n * h].reshape(n, h) ** 2).mean(1) + 1e-10); on = np.where(db > max(db.max() - 45, -65))[0]
    return a[max(0, on[0] - 10) * h:min(n, on[-1] + 25) * h] if len(on) else a

def line(phase, j):
    start(); r = ref(j['voice'])
    cap = int(min(900, (j['exp'] * 2.4 + 3) * FPS)); takes, audio = [], []
    for i, t in enumerate(j['takes']):
        if S.enough(j, takes): break
        good = [x for x in takes if x['ok']]
        if t.get('when') == 'miss' and not good: continue
        if t.get('when') == 'fail' and good: continue
        t0 = time.time(); rr = ref(t['ref']) if t.get('ref') else r
        opt = {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}
        if t.get('prev'):
            if t['prev'] == 'best':
                b = S.best(good); sf.write(f'{W}/prev.wav', audio[takes.index(b)], 44100, subtype='PCM_16'); prev = {'text': b['text'], 'audio_path': f'{W}/prev.wav'}
            else: prev = earlier(t['prev'])
            opt['previous_takes'] = json.dumps([prev])
        try: a, sr = gen({'input': t['text'], 'voice_ref': rr['path'], 'reference_text': rr['text'], 'seed': t['seed'], 'options': opt})
        except Exception as e:
            log('failed', j['id'], e)
            if srv.poll() is not None: start()
            continue
        wall = time.time() - t0; capped = len(a) / sr * FPS > cap - 4; a = trim(a, sr)
        o, e = L.listen(L.to16(a, sr), j['want'], r['vp'])
        if e is not None:
            v = vec(j.get('d'))
            if v is not None: o['match'] = round(float(e[1] @ v) / 0.04, 2)
            o['attr'] = {k: o['attr'][k] for k in S.KEEP}
            if i == 0: settle(r, o['attr'])
        o.update(i=i, text=t['text'], how=t.get('how', ''), capped=capped, wall=round(wall, 1))
        S.rate(o, j, r); takes.append(o); audio.append(a)
        log(j['id'], i, f"{o['score']} {o['why'] or 'ok'} acc={o.get('acc')} sim={o.get('sim')} mos={o.get('mos')} fit={o['fit']} {o['speech']}/{j['exp']}s in {wall:.0f}s | {t['text']}")
        if os.path.exists(f'{Q}/STOP') or os.path.exists(f"{Q}/out/{phase}/{j['id']}.json"): return
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if takes:
        at = 0
        for o, a in zip(takes, audio): o['at'], o['n'] = at, len(a); at += len(a)
        b = io.BytesIO(); sf.write(b, np.concatenate(audio), 44100, format='FLAC', subtype='PCM_16'); put(f"{d}/{j['id']}.flac", b.getvalue())
    b = S.best(takes)
    put(f"{d}/{j['id']}.json", json.dumps({'takes': takes, 'best': takes.index(b) if b else None, 'w': ME, 'rest': r['rest']}, separators=(',', ':')).encode())

def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{KIT}/*.py')))).hexdigest()
    except Exception: return None

CACHE = {}
def jobs(pf):
    try:
        st = os.stat(pf); k = (st.st_mtime, st.st_size)
        if CACHE.get(pf, (0,))[0] != k: CACHE[pf] = (k, json.load(open(pf)))
        return CACHE[pf][1]
    except Exception: return []

def held():
    out = set()
    for f in glob.glob(f'{Q}/status/*.json'):
        try:
            s = json.load(open(f))
            if os.path.basename(f) != f'{ME}.json' and time.time() - s['t'] < 900 and s.get('job'): out.add((s['phase'], s['job']))
        except Exception: pass
    return out

def choose(failed):
    busy = held()
    for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
        ph = os.path.basename(pf)[:-5]; d = f'{Q}/out/{ph}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        todo = [j for j in jobs(pf) if j['id'] + '.json' not in have and (ph, j['id']) not in failed and (ph, j['id']) not in busy]
        if not todo: continue
        mine = [j for j in todo if j['w'] % N == ME]
        if mine: return ph, mine[0], len(mine)
        load = {}  # help the busiest worker from the far end of its share
        for j in todo: load[j['w'] % N] = load.get(j['w'] % N, 0) + 1
        w = max(load, key=load.get)
        return ph, [j for j in todo if j['w'] % N == w][-1], 0
    return None, None, 0

def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp(); idle = done = errs = 0; failed = set()
    while not os.path.exists(f'{Q}/STOP'):
        if stamp() not in (None, st): halt(); sys.exit(3)
        ph, j, left = choose(failed)
        if not j:
            if idle >= IDLE: break
            status(phase='idle', done=done); idle += 10; time.sleep(10); continue
        idle = 0; status(phase=ph, job=j['id'], done=done, left=left)
        try: line(ph, j); done += 1; errs = 0
        except Exception:
            traceback.print_exc(); failed.add((ph, j['id'])); errs += 1
            if errs > 4: status(phase='error', err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
            time.sleep(5)
    halt(); status(phase='stopped', done=done)

if __name__ == '__main__': main()
