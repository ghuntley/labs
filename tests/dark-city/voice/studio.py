"""Performs queued lines with Fish Audio Drama 3 and keeps the best take of each.

  python studio.py QUEUE WORKER WORKERS

QUEUE/refs/<voice>.wav with refs.json {voice: {text, aro, val, f0, mos}}
QUEUE/jobs/<phase>.json  [{id, w, voice, want, exp, words, feel, takes: [{text, seed, opt, prev, redo}], min, floor}]
QUEUE/out/<phase>/<id>.flac and <id>.json
A take's `prev` {src, text} names an earlier recording that its note refers to;
`redo` does the same with the best take of this job so far. `keep` saves every take.
A STOP file in QUEUE ends every worker. Changing a script in QUEUE/kit reloads it.
"""
import glob, hashlib, io, json, math, os, shutil, subprocess, sys, threading, time, traceback, urllib.error, urllib.request
import soundfile as sf
import listen as L

H = os.environ.get('STUDIO', '/tmp/dr'); W = f'{H}/w'
URL = 'http://127.0.0.1:8097'
IDLE = float(os.environ.get('STUDIO_IDLE', 5400))
FPS = 21.5
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.fused_moe': True, 'fish_drama3.device_sampling': True, 'fish_drama3.kv_cache_alignment': 256,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.reference_cache_slots': 48,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
Q, ME, N = '', 0, 1
srv = None
beat = time.time()


def log(*a):
    global beat
    beat = time.time(); print(time.strftime('%H:%M:%S'), *a, flush=True)


def watchdog(limit=600):
    """A wedged server or listener ends the process; studio.sh starts it again."""
    while time.time() - beat < limit: time.sleep(15)
    print('stalled, restarting', flush=True)
    if srv: srv.kill()
    os._exit(5)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)


def flac(a, sr):
    b = io.BytesIO(); sf.write(b, a, sr, format='FLAC'); return b.getvalue()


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
    m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/drama.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': SESSION}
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
    try: data = urllib.request.urlopen(r, timeout=int(60 + 1.5 * body['options']['max_tokens'])).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=L.voiceprint(L.load(p)))
    return REFS[v]


def earlier(src):
    p = f"{W}/{src.replace('/', '_')}.wav"
    a, sr = sf.read(f'{Q}/out/{src}.flac', dtype='float32'); sf.write(p, a, sr)
    return p


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None: put(f'{d}/{jid}.flac', flac(*audio))
    put(f'{d}/{jid}.json', json.dumps(meta).encode())


def feeling(o, f, r):
    """How well a take lands on the intended feeling, roughly -1.6..1. f holds shifts from the voice's rest."""
    def off(got, want):  # falling short costs more than going too far
        e = got - want
        return abs(e) * (0.35 if e * want > 0 else 1.0)
    s = 0.0
    if 'aro' in f: s -= min(1, off(o['aro'] - r['aro'], f['aro']) * 3)
    if 'val' in f: s -= 0.6 * min(1, off(o['val'] - r['val'], f['val']) * 2.5)
    if f.get('live'): s += 0.3 * f['live'] * min(o['rng'], 12) / 12
    if f.get('hush'): s += max(0, 0.6 - o['voiced']) / 0.6
    return s


def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    f = j.get('feel') or {}
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.86)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot, hush = sp < 1.6, j.get('hot'), f.get('hush')
    loose = sp < 3 or hot
    simmin = j.get('simmin', 0.0 if tiny or hush else 0.22 if loose else 0.32)
    mosmin = j.get('mosmin', 0.0 if tiny or hush else min(2.2 if loose else 2.9, r.get('mos', 4.3) - 1.2))
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > 12), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.2)),
                            ('pause', o['gap'] > 4), ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, f, r), 3)
    s = 8 * o['acc'] + (0.15 if hush else 0.5) * o['mos'] + (0.5 if hush else 2.0) * min(o['sim'], 0.75) + o['feel']
    s -= max(0, ratio - 1.6) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.4) * 0.5 + (3 if o.get('capped') else 0)
    if o['f0'] and r.get('f0') and not hot and not hush: s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)


def trim(a, sr, o, lead=0.3): return a[max(0, int((o['t0'] - lead) * sr)):int((o['t1'] + 0.4) * sr)], sr


def line(phase, j):
    start(); r = ref(j.get('ref', j['voice']))
    cap = int(min(800, (j['exp'] * 2.5 + 3) * FPS)); takes, audio = [], {}
    least = j.get('min', 1)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or i > least + j.get('tries', 0)): break
        if t.get('redo') and not good: continue
        t0 = time.time()
        opt = {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}
        if t.get('prev'): opt['previous_takes'] = json.dumps([{'text': t['prev']['text'], 'audio_path': earlier(t['prev']['src'])}])
        if t.get('redo'):
            g = max(good, key=lambda x: x['score']); p = f'{W}/redo.wav'; sf.write(p, *audio[g['i']])
            opt['previous_takes'] = json.dumps([{'text': j['takes'][g['i']]['text'], 'audio_path': p}])
        body = {'input': t['text'], 'voice_ref': r['path'], 'reference_text': r['text'], 'seed': t['seed'], 'options': opt}
        try: a, sr = gen(body)
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start()
            continue
        o = L.listen(L.to16(a, sr), j['want'], r['vp']); o['capped'] = o['dur'] * FPS > cap - 4; o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = trim(a, sr, o, j.get('lead', 0.3))
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} aro={o['aro']} val={o['val']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s", '' if o['ok'] else o['heard'])
    if not audio: return save(phase, j['id'], None, {'takes': takes, 'best': None})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    if j.get('keep'):
        os.makedirs(f'{Q}/out/{phase}', exist_ok=True)
        for i, au in audio.items():
            if i != b['i']: put(f'{Q}/out/{phase}/{j["id"]}.{i}.flac', flac(*au))
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})


def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception: return None


def main():
    global Q, ME, N
    Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    os.makedirs(W + '/refs', exist_ok=True); os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp(); idle = done = 0; failed = set()
    threading.Thread(target=watchdog, daemon=True).start()
    while not os.path.exists(f'{Q}/STOP'):
        did = False
        try: n = int(open(f'{Q}/WORKERS').read())
        except Exception: n = N
        me = ME % n
        phases = sorted(glob.glob(f'{Q}/jobs/*.json'))
        for pf in phases:
            phase = os.path.basename(pf)[:-5]
            try: jobs = json.load(open(pf))
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed]
            mine = [j for j in todo if j['w'] % n == me]; order = mine
            if not mine and todo:  # help from the far end of the others' shares, each helper in its own place
                free = [j for w in {j['w'] % n for j in todo} for j in [j for j in todo if j['w'] % n == w][1:]][::-1]
                order = free[ME % n::n] or free[ME % max(1, len(free)):][:1]
            for j in order:
                if os.path.exists(f'{d}/{j["id"]}.json'): continue
                if os.path.exists(f'{Q}/STOP'): break
                if any(f < pf and f not in phases for f in glob.glob(f'{Q}/jobs/*.json')): did = True; break
                if stamp() not in (None, st): halt(); sys.exit(3)
                status(phase=phase, job=j['id'], done=done, left=len(todo))
                globals()['beat'] = time.time()
                try: line(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if not mine: break
            if did: break
        if did: idle = 0; continue
        if stamp() not in (None, st): halt(); sys.exit(3)
        status(phase='idle', done=done); idle += 10; time.sleep(10); globals()['beat'] = time.time()
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__': main()
