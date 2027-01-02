"""Performs queued lines with Fish Audio Drama 3 and keeps the best take of each.
  python studio.py QUEUE WORKER WORKERS

QUEUE/refs/<voice>.wav + refs.json {voice: {text, aro, val, f0}}
QUEUE/jobs/<phase>.json  [{id, w, voice, want, exp, words, feel: {aro, val, emo, live}, takes: [{text, seed, opt}], min, floor}]
QUEUE/out/<phase>/<id>.flac and <id>.json
A STOP file in QUEUE ends every worker. QUEUE/WORKERS sets how many share the work; any beyond
that number finish their line and leave. Changing a script in QUEUE/kit reloads it.
"""
import glob, hashlib, io, json, math, os, random, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request
import soundfile as sf
import listen as L

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
H = os.environ.get('TTS_HOME', '/tmp/rd'); W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True)
URL = 'http://127.0.0.1:8097'
IDLE = float(os.environ.get('TTS_IDLE', 60))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv = None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)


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
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': 8097, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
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


REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=L.voiceprint(L.load(p)))
    return REFS[v]


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO(); sf.write(b, audio[0], audio[1], format='FLAC'); put(f'{d}/{jid}.flac', b.getvalue())
    put(f'{d}/{jid}.json', json.dumps(meta).encode())


def feeling(o, f, r):
    """How well a take lands on the intended feeling, roughly -1.5..1."""
    if not f: return 0.0
    def off(x, t, rest):  # falling short costs more than going too far
        e, way = x - t, t - rest
        return abs(e) * (0.35 if abs(way) > 0.03 and e * way > 0 else 1.0)
    s = -min(1, off(o['aro'], f['aro'], r['aro']) * 3) - 0.6 * min(1, off(o['val'], f['val'], r['val']) * 2.5)
    if f.get('emo'): s += 0.7 * min(1, sum(o['emo'].get(e, 0) for e in f['emo']))
    if f.get('avoid'): s -= 0.5 * min(1, sum(o['emo'].get(e, 0) for e in f['avoid']))
    if f.get('live'): s += 0.3 * min(o['rng'], 12) / 12
    return s


def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.86)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot = sp < 1.6, j.get('hot')
    simmin = j.get('simmin', 0.0 if tiny else 0.25 if sp < 3 or hot else 0.35)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.2 if sp < 3 or hot else 2.9)
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > 14), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)),
                            ('pause', o['gap'] > 4), ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    s = 8 * o['acc'] + 0.5 * o['mos'] + 2.0 * min(o['sim'], 0.75) + o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + (3 if o.get('capped') else 0)
    if o['f0'] and r.get('f0') and not hot: s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)


def line(phase, j):
    start(); r = ref(j['voice'])
    cap = int(min(800, (j['exp'] * 2.5 + 3) * 21.5)); takes, audio = [], {}
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= j.get('min', 1) and (max(x['feel'] for x in good) >= j.get('floor', -9) or i > j.get('min', 1)): break
        t0 = time.time()
        try: a, sr = gen({'input': t['text'], 'voice_ref': r['path'], 'reference_text': r['text'], 'seed': t['seed'], 'options': {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start()
            continue
        o = L.listen(L.to16(a, sr), j['want'], r['vp']); o['capped'] = o['dur'] * 21.5 > cap - 4; o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio: return save(phase, j['id'], None, {'takes': takes, 'best': None})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})


def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception: return None


def workers():
    try: return int(open(f'{Q}/WORKERS').read())
    except Exception: return N


def claimed():
    """Lines other workers are on now."""
    out = set()
    for f in glob.glob(f'{Q}/status/*.json'):
        try:
            s = json.load(open(f))
            if os.path.basename(f) != f'{ME}.json' and s.get('job') and time.time() - s['t'] < 600: out.add((s['phase'], s['job']))
        except Exception: pass
    return out


def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp(); idle = done = 0; failed = set()
    while not os.path.exists(f'{Q}/STOP'):
        did = False
        n = workers()
        if ME >= n: break
        files = sorted(glob.glob(f'{Q}/jobs/*.json')); busy_now = claimed()
        for helping in (False, True):
          if did: break
          for pf in files:
            phase = os.path.basename(pf)[:-5]
            try: jobs = json.load(open(pf))
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (phase, j['id']) not in busy_now]
            mine = [j for j in todo if j['w'] % n == ME]; order = mine
            if helping:  # nothing of our own left anywhere: take from the far end of the longest share
                load = {}
                for j in todo: load[j['w'] % n] = load.get(j['w'] % n, 0) + 1
                if not load: continue
                order = [j for j in todo if j['w'] % n == max(load, key=load.get)][::-1][:4]
                random.shuffle(order); mine = []
            ahead = [f for f in files if f < pf]
            for j in order:
                if os.path.exists(f'{d}/{j["id"]}.json'): continue
                if any(f < pf and f not in ahead for f in glob.glob(f'{Q}/jobs/*.json')): did = True; break
                if os.path.exists(f'{Q}/STOP') or workers() != n: break
                if stamp() not in (None, st): halt(); sys.exit(3)
                status(phase=phase, job=j['id'], done=done, left=len(mine))
                try: line(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if not mine: break
            if did: break
        if did: idle = 0; continue
        if stamp() not in (None, st): halt(); sys.exit(3)
        status(phase='idle', done=done); idle += 10; time.sleep(10)
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__': main()
