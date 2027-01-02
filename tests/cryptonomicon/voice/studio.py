# Records queued voice jobs and keeps the best take of each.
#   python studio.py QUEUE WORKER
# QUEUE/jobs/<phase>.json  lists of jobs, taken in name order
# QUEUE/refs/<voice>.flac  one designed reference per character; refs.json holds {voice: {text}}
# QUEUE/out/<phase>/       <id>.flac and <id>.json
# A STOP file in QUEUE ends every worker.
import glob, hashlib, io, json, os, subprocess, sys, threading, time, traceback, urllib.error, urllib.request
import numpy as np, soundfile as sf
import listen as L

Q, ME = sys.argv[1], sys.argv[2]
H = os.environ.get('CN_HOME', '/tmp/cn'); W = H + '/w'; os.makedirs(W + '/refs', exist_ok=True)
PORT = 8097; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('CN_IDLE', 5400))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1792, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
           'fish_drama3.reference_cache_slots': 16, 'fish_drama3.reference_cache_dir': W + '/cache'}
srv = kind = None
STATE = {'phase': 'ready'}

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)
def put(path, data):
    b = data if isinstance(data, bytes) else json.dumps(data).encode()
    for i in range(6):
        try:
            tmp = f'{path}.{ME}.tmp'
            with open(tmp, 'wb') as f: f.write(b)
            os.replace(tmp, path); return
        except OSError:
            if i == 5: raise
            time.sleep(2 + 3 * i)
def read(path):
    for i in range(4):
        try:
            with open(path, 'rb') as f: return f.read()
        except OSError:
            if i == 3: raise
            time.sleep(2 + 2 * i)
def status(**k):
    if k: STATE.clear(); STATE.update(k)
    try: put(f'{Q}/status/{ME}.json', {'t': int(time.time()), **STATE})
    except Exception: pass
def beat():
    while True:
        time.sleep(90); status()

def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try: srv.wait(20)
        except Exception: srv.kill(); srv.wait()
    srv = kind = None

def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None: return
    if kind: halt(); sys.exit(3)  # come back with a clean slate for the other model
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if pid > 1 and 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    if k == 'cast': m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    else:
        while not os.path.exists(f'{H}/m/drama.gguf'):
            if os.path.exists(f'{H}/m/drama.failed'): raise SystemExit('model download failed')
            time.sleep(5)
        os.makedirs(W + '/cache', exist_ok=True)
        m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(300):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')

def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr

def wav(src, dst):
    a, sr = sf.read(io.BytesIO(read(src)), dtype='float32'); sf.write(dst, a, sr, subtype='PCM_16'); return a, sr

REFS = {}
def ref(v):
    if v not in REFS:
        meta = json.loads(read(f'{Q}/refs/refs.json'))[v]; p = f'{W}/refs/{v}.wav'
        a, sr = wav(f'{Q}/refs/{v}.flac', p)
        REFS[v] = dict(meta, path=p, vp=L.voiceprint(L.rs(a, sr)))
    return REFS[v]

def flac(path, audio):
    b = io.BytesIO(); sf.write(b, np.clip(audio, -1, 1), 24000, format='FLAC', subtype='PCM_16'); put(path, b.getvalue()); return hashlib.sha1(b.getvalue()).hexdigest()[:12]
def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if os.path.exists(f'{d}/{jid}.json'): return  # another worker finished it first
    if audio is not None: meta['sha'] = flac(f'{d}/{jid}.flac', audio)
    put(f'{d}/{jid}.json', meta)

def feeling(o, f, r):
    """How well a take lands on its direction, roughly -2..2.
    o['fit']: how much more it sounds like its mood than like the others. f: aro, val as shifts from this voice's usual level."""
    if not f or 'aro' not in o: return 0.0
    def off(k, base, scale):
        if k not in f: return 0.0
        want = f[k]; d = (o[k] - base) - want
        past = abs(want) > 0.03 and (d > 0) == (want > 0)  # overshooting costs less than falling short
        return min(1, max(0, abs(d) * (0.4 if past else 1) - 0.04) * scale)
    s = -0.6 * off('aro', r.get('base', 0.55), 4) - 0.3 * off('val', r.get('vbase', 0.42), 3)
    if 'fit' in o:
        s += max(-1.5, min(2, o['fit'])) * 0.8
        at = o['attr']; g0, x0 = f.get('mid', (1, 1.8)); s += max(-1, min(1, at['genuine'] - g0)) * 0.3
        if f.get('live', 1): s += max(-1, min(1, at['Monotone_vs._Expressive'] - x0)) * 0.2
    elif f.get('live', 1): s += min(o['rng'], 12) / 12 * 0.3
    return s

def score(o, j, r):
    sp, n = o['speech'], j['chars']
    if sp < 0.15: return -99, False, 'silent'
    short = n < 30
    need = j.get('need', 0.6 if n < 14 else 0.72 if short else 0.84)
    ratio = (sp - o.get('idle', 0)) / j['exp']
    tiny = sp < 1.6
    simmin = j.get('simmin', 0.22 if sp < 3 else 0.32); mosmin = j.get('mosmin', 2.3 if sp < 3 else 2.7)
    if tiny: simmin = mosmin = 0.0
    why = [w for w, bad in (('words', o['acc'] < need or o['miss'] > j.get('miss', 14)), ('length', not 0.5 <= ratio <= (3.0 if short else 2.1)),
                            ('pause', o['gap'] > 5), ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin),
                            ('noise', o.get('tail', 0) > 3.5 or o.get('lead', 0) > 3.5), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    hush = j.get('mosmin', 9) <= 1.0  # naturalness and identity judges distrust whispers
    s = 6 * o['acc'] + (0.1 if hush else 0.4) * min(o['mos'], 4.3) + (0.5 if hush else 1.5) * min(o['sim'], 0.65) + o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.4) * 0.4 + (3 if o.get('capped') else 0)
    return round(s, 3), not why, ','.join(why)

def cut(a, sr, o):
    return L.rs(a[max(0, int((o['t0'] - 0.08) * sr)):int((o['t1'] + 0.2) * sr)], sr, 24000)

def cast(phase, j):
    start('cast'); t0 = time.time()
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 300})
    o = L.judge(L.rs(a, sr), [j['text']], who=True); o['wall'] = round(time.time() - t0, 1)
    log(j['id'], f"acc={o['acc']} mos={o['mos']} f0={o['f0']} age={o.get('age')} male={o.get('male')} aro={o.get('aro')} {o['speech']}s in {o['wall']}s")
    save(phase, j['id'], cut(a, sr, o) if o['speech'] else None, o)

def line(phase, j):
    start('drama'); r = ref(j['voice'])
    cap = int(min(900, (j['exp'] * 2.3 + 3 + j.get('extra', 0)) * 21.5)); takes, audio = [], {}
    least = j.get('min', 1)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or i >= least + j.get('more', 1)): break
        t0 = time.time(); c = ref(t['ref']) if t.get('ref') else r
        opt = {'max_tokens': cap, 'text_chunk_size': 700, **t.get('opt', {})}
        try:
            if t.get('prev'):
                wav(f"{Q}/out/{t['prev']['f']}", f'{W}/prev.wav')
                opt['previous_takes'] = json.dumps([{'text': t['prev']['text'], 'audio_path': f'{W}/prev.wav'}])
            a, sr = gen({'input': t['text'], 'voice_ref': c['path'], 'reference_text': c['text'], 'seed': t['seed'], 'options': opt})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None or isinstance(e, (TimeoutError, urllib.error.URLError)): halt(); start('drama')
            continue
        o = L.judge(L.rs(a, sr), j['want'], r['vp'], feel=bool(j.get('feel')), who=bool(j.get('who')), keep=bool(j.get('vp')), mood=j.get('feel', {}).get('mood'))
        o['capped'] = o['dur'] * 21.5 > cap - 4; o['feel'] = -9
        o['score'], o['ok'], o['why'] = score(o, j, r); o['score'] = round(o['score'] + t.get('bias', 0), 3)
        o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = cut(a, sr, o) if o['speech'] else L.rs(a, sr, 24000)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} aro={o.get('aro')} fit={o.get('fit')} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio:
        if len(takes) > 1 and not any('no audio' in x['err'].lower() for x in takes): raise RuntimeError(takes[0]['err'])
        return save(phase, j['id'], None, {'takes': takes, 'best': None, 'w': ME})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    if j.get('keep'):
        os.makedirs(f'{Q}/out/{phase}/alt', exist_ok=True)
        for i, a in audio.items(): flac(f"{Q}/out/{phase}/alt/{j['id']}.{i}.flac", a)
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})

def digest(d): return hashlib.sha1(b''.join(open(f'{d}/{f}', 'rb').read() for f in ('listen.py', 'studio.py'))).hexdigest()
MINE = digest(os.path.dirname(os.path.abspath(__file__)))
def stale():
    try: return digest(f'{Q}/kit') != MINE
    except Exception: return False

def live():
    """Workers heard from recently. Any number may join or leave."""
    now, out = time.time(), {ME}
    for f in glob.glob(f'{Q}/status/*.json'):
        try:
            d = json.load(open(f))
            if now - d['t'] < 300 and d.get('phase') not in ('stopped', 'error'): out.add(os.path.basename(f)[:-5])
        except Exception: pass
    return sorted(out)

def main():
    os.makedirs(f'{Q}/status', exist_ok=True); status(phase='ready')
    threading.Thread(target=beat, daemon=True).start()
    idle = done = fails = 0; failed = set(); cache = {}
    while not os.path.exists(f'{Q}/STOP'):
        if stale(): halt(); sys.exit(3)
        did = False
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            try:
                mt = os.path.getmtime(pf)
                if cache.get(pf, (0,))[0] != mt: cache[pf] = (mt, json.load(open(pf)))
                jobs = cache[pf][1]
                d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            except Exception: continue
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed]
            if not todo: continue
            team = live(); me = team.index(ME); own = {}
            def owner(j):
                b = j['w']
                if b not in own: own[b] = team[int(hashlib.md5(str(b).encode()).hexdigest()[:8], 16) % len(team)]
                return own[b]
            mine = [j for j in todo if owner(j) == ME]; order = mine
            if not mine:  # lend a hand from the far end of the busiest share
                load = {}
                for j in todo: load[owner(j)] = load.get(owner(j), 0) + 1
                busy = sorted((w for w in load if load[w] > 1), key=lambda w: -load[w])
                if busy: order = [j for j in todo if owner(j) == busy[me % min(3, len(busy))]][::-1][:-1]
            t0 = time.time()
            for k, j in enumerate(order):
                if os.path.exists(f'{Q}/STOP'): break
                if k and time.time() - t0 > 150: break  # look again at who is working and what is queued
                if k and stale(): halt(); sys.exit(3)
                if os.path.exists(f"{d}/{j['id']}.json"): continue
                status(phase=phase, job=j['id'], done=done, left=len(mine) - k)
                try: (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1; fails = 0
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id'])); fails += 1
                    if fails > 5 or len(failed) > 25: status(phase='error', err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if not mine: break
            if did: break
        if did: idle = 0; continue
        status(phase='idle', done=done); idle += 10; time.sleep(10)
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)

main()
