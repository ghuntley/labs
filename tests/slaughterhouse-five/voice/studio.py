"""Records queued voice jobs with audio.cpp and keeps the best take of each line.
  python studio.py QUEUE WORKER WORKERS

QUEUE/jobs/<phase>.json   lists of jobs, worked in file name order
QUEUE/refs/<voice>.wav    one designed reference per character; refs.json holds {voice: {text, aro, val, f0}}
QUEUE/out/<phase>/        <id>.flac and <id>.json
Workers share the queue freely and stop once it is empty or QUEUE/STOP exists.

Casting job: {id, w, kind: 'cast', text, design, seed}           (Qwen3-TTS VoiceDesign)
Line job:    {id, w, voice, want, exp, words, feel, takes: [{text, seed, opt}], min, floor}   (Fish Audio Drama 3)
"""
import glob, hashlib, io, json, math, os, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request
import soundfile as sf
import listen as L

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
H = os.environ.get('S5_VOICE', '/tmp/s5v'); W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True); os.makedirs(f'{H}/cache', exist_ok=True)
PORT = 8123; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('S5_IDLE', 60))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
           'fish_drama3.reference_cache_dir': f'{H}/cache'}
srv = kind = None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)


def status(**k):
    try: put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}).encode())
    except Exception: pass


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
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if pid > 1 and 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    model = f'{H}/m/{"qwen" if k == "cast" else "drama"}.gguf'
    for _ in range(720):
        if os.path.exists(model): break
        time.sleep(5)
    else: raise RuntimeError('missing ' + model)
    m = {'id': 'm', 'family': 'qwen3_tts', 'path': model, 'task': 'vdes', 'mode': 'offline'} if k == 'cast' else \
        {'id': 'm', 'family': 'fish_drama3', 'path': model, 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=1200).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}
def ref(v, take=None):
    key = (v, take)
    if key not in REFS:
        p = f'{W}/refs/{v}-{take or 0}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[key] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=L.voiceprint(L.load(p)))
    return REFS[key]


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO(); sf.write(b, audio[0], audio[1], format='FLAC'); put(f'{d}/{jid}.flac', b.getvalue())
    put(f'{d}/{jid}.json', json.dumps(meta).encode())


def feeling(o, f, r):
    """How well a take lands on the intended feeling, about -1.5 to 1. Falling short costs more than going too far."""
    if not f: return 0.0
    def off(k):
        e, way = o[k] - f[k], f[k] - r[k]
        return abs(e) * (0.35 if abs(way) > 0.03 and e * way > 0 else 1.0)
    s = -min(1, off('aro') * 3) - 0.6 * min(1, off('val') * 2.5)
    if f.get('emo'): s += 0.7 * min(1, sum(o['emo'].get(e, 0) for e in f['emo']))
    if f.get('avoid'): s -= 0.5 * min(1, sum(o['emo'].get(e, 0) for e in f['avoid']))
    if f.get('live'): s += 0.3 * min(o['rng'], 12) / 12
    return s


def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.78 if w <= 4 else 0.87)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot = sp < 1.6, j.get('hot')
    simmin = j.get('simmin', 0.0 if tiny else 0.25 if sp < 3 or hot else 0.35)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.2 if sp < 3 or hot else 2.9)
    slack = j.get('slack', 0)
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > j.get('lost', 13)),
                            ('length', not j.get('lo', 0.5) <= ratio <= (3.2 if w <= 3 else 2.1) + slack * 0.3),
                            ('pause', o['gap'] > 4), ('noise', o['pre'] > 1.8 + slack or o['post'] > 2.4 + slack),
                            ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped')),
                            ('pitch', j.get('f0max') and o['f0'] > j['f0max'] and sp > 2.5)) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    s = 8 * o['acc'] + 0.5 * o['mos'] + 2.0 * min(o['sim'], 0.75) + o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + (3 if o.get('capped') else 0)
    s -= 0.5 * max(0, o['post'] - 1.2 - slack) + 0.5 * max(0, o['pre'] - 1.0 - slack) + (0.5 if o['tail'] > -12 else 0)
    if o['f0'] and r.get('f0') and not hot: s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)


def cast(phase, j):
    start('cast'); t0 = time.time()
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 300})
    o = L.listen(L.to16(a, sr), [j['text']]); o['wall'] = round(time.time() - t0, 1)
    log(j['id'], f"acc={o['acc']} mos={o['mos']} f0={o['f0']} {o['speech']}s in {o['wall']}s")
    save(phase, j['id'], (a, sr), o)


def line(phase, j):
    start('drama'); r = ref(j['voice'], j.get('ref'))
    cap = int(min(800, (j['exp'] * 2.5 + 3 + j.get('slack', 0)) * 21.5)); takes, audio = [], {}
    least = j.get('min', 1)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or i > least): break
        t0 = time.time()
        try: a, sr = gen({'input': t['text'], 'voice_ref': r['path'], 'reference_text': r['text'], 'seed': t['seed'], 'options': {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start('drama')
            continue
        o = L.listen(L.to16(a, sr), j['want'], r['vp']); o['capped'] = o['dur'] * 21.5 > cap - 4; o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr)
        if j.get('keep'): save(phase + '-all', f"{j['id']}.{i}", (a, sr), o)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} aro={o['aro']} val={o['val']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s | {o['heard']}")
    if not audio: return save(phase, j['id'], None, {'takes': takes, 'best': None})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME, 'ref': r.get('take')})


def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception: return None


def others():
    """Jobs other live workers hold, and the voices they are recording."""
    held, voices = set(), set()
    for f in glob.glob(f'{Q}/status/*.json'):
        if os.path.basename(f) == f'{ME}.json': continue
        try: s = json.load(open(f))
        except Exception: continue
        if s.get('job') and time.time() - s.get('t', 0) < 900: held.add((s['phase'], s['job'])); voices.add(s.get('voice'))
    return held, voices


def pick(failed, last):
    """The next free job. Workers drift toward different parts of the queue and stay with one voice."""
    held, voices = others()
    for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
        phase = os.path.basename(pf)[:-5]
        try: jobs = json.load(open(pf))
        except Exception: continue
        d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
        todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (phase, j['id']) not in held]
        if not todo: continue
        same = [j for j in todo if last and j.get('voice') == last and j.get('kind') != 'cast']
        if last in voices: same = [j for j in same if j['w'] % N == ME % N] or same[ME % max(1, len(same)):][:1]   # several workers share this voice
        if same: return phase, same[0], len(todo)
        mine = [j for j in todo if j['w'] % N == ME % N and j.get('voice') not in voices] or [j for j in todo if j.get('voice') not in voices] or todo
        return phase, mine[0], len(todo)
    return None


def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp(); idle = done = 0; failed = set(); last = None
    while not os.path.exists(f'{Q}/STOP'):
        if stamp() not in (None, st): halt(); sys.exit(3)
        p = pick(failed, last)
        if not p:
            status(phase='idle', done=done); idle += 10
            if idle > IDLE: break
            time.sleep(10); continue
        idle = 0; phase, j, left = p; last = j.get('voice')
        status(phase=phase, job=j['id'], voice=last, done=done, left=left)
        try: (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1
        except Exception:
            traceback.print_exc(); failed.add((phase, j['id']))
            if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__': main()
