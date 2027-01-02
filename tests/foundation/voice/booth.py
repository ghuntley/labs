"""Voice booth worker. Performs directed lines with Fish Audio Drama 3, listens back
to every take and keeps the best.

  python booth.py QUEUE WORKER

QUEUE/jobs/<phase>.json  lists of jobs, taken in name order
QUEUE/refs/<ref>.flac    reference clips; refs.json holds {ref: {text, aro, dom, val, f0, spk}}
QUEUE/out/<phase>/       <id>.flac and <id>.json

A job: {id, ref, voice, want: [spellings], exp, words, feel: {aro, val, emo}, hot,
        takes: [{text, seed, ref?, opt?, when?}], min, floor}
`when` keeps a take for the case where none is usable ('fix') or the best is flat ('push').
Any number of workers may come and go. They stop when QUEUE/STOP or QUEUE/STOP.<worker>
exists, or soon after the queue runs dry (later while QUEUE/HOLD exists)."""
import glob, hashlib, io, json, math, os, subprocess, sys, time, traceback, urllib.error, urllib.request, zlib
import numpy as np, soundfile as sf
import judge as J

Q, ME = (sys.argv[1], sys.argv[2]) if len(sys.argv) > 2 else ('', '0')
H = J.H; W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True); os.makedirs(W + '/cache', exist_ok=True)
PORT = 8093; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('TTS_IDLE', 240))
KEEP, FPS = 24000, 44100 / 2048
# Experts stay memory-mapped so the 10 GB model shares a 16 GB machine with the judges.
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64,
           'fish_drama3.tower_prefill_cache_mb': 64, 'fish_drama3.reference_cache_dir': f'{W}/cache', 'fish_drama3.reference_cache_slots': 24}
srv = None
last_ref = None
DONE = [0]


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data if isinstance(data, bytes) else json.dumps(data).encode())
    os.replace(tmp, path)


def status(**k):
    try: put(f'{Q}/status/{ME}.json', {'t': int(time.time()), **k})
    except Exception: pass


def stopped(): return os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}')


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
    opts = dict(SESSION)
    try: opts.update(json.load(open(f'{Q}/session.json')))
    except Exception: pass
    m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': opts}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui', '--peak-policy', 'lookahead']
    if 'avx512f' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(600):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=1500).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode(errors='replace')[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}
def ref(v):
    if v not in REFS:
        meta = json.load(open(f'{Q}/refs/refs.json'))[v]
        a, sr = sf.read(io.BytesIO(open(f'{Q}/refs/{v}.flac', 'rb').read()), dtype='float32')
        p = f'{W}/refs/{v}.wav'; sf.write(p, a, sr, subtype='PCM_16')
        e = np.array(meta['spk'], np.float32) if 'spk' in meta else J.speaker(J.rs(a, sr))
        REFS[v] = dict(meta, path=p, emb=e / np.linalg.norm(e))
    return REFS[v]


def flac(a, sr):
    b = io.BytesIO(); sf.write(b, np.clip(a, -1, 1), sr, format='FLAC', subtype='PCM_16'); return b.getvalue()


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None: put(f'{d}/{jid}.flac', flac(*audio))
    put(f'{d}/{jid}.json', meta)


def cut(a, sr, o):
    if o['speech']: a = a[max(0, int((o['t0'] - 0.08) * sr)):int((o['t1'] + 0.25) * sr)]
    return J.rs(a, sr, KEEP), KEEP


def feeling(o, f, r):
    """How well a take lands on its direction, about -2..1.5. Targets are offsets from the
    speaker's resting voice; falling short costs more than overshooting."""
    if not f or 'aro' not in o: return 0.0
    s = 0.0
    for k, w in (('aro', 1.0), ('val', 0.5)):
        if k not in f: continue
        rest = r.get(k, 0.45); want = f[k]
        if k == 'aro': want *= float(np.clip((0.95 - rest) / 0.5, 0.5, 1.1)) if want > 0 else float(np.clip((rest - 0.15) / 0.3, 0.4, 1.2))
        got = o[k] - rest - (0.03 if k == 'val' else 0.0)
        o['d' + k] = round(got, 3)
        e = got - want
        # These measures are noisy: only a clear miss in a clear direction costs much.
        cost = 1.0 if abs(want) < 0.05 else 0.8 if e * want > 0 else 4.5
        s -= w * min(1.0, max(0, abs(e) - 0.06) * cost)
    if f.get('emo'):
        o['hit'] = round(min(1, sum(o['emo'].get(e, 0) for e in f['emo'])), 2); s += 0.6 * o['hit']
    s += (0.4 if f.get('live', 1) else -0.4) * min(o['rng'], 12) / 12
    return s


def score(o, j, r):
    sp, n = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    hot = j.get('hot', 0)
    need = j.get('need', 0.55 if n <= 2 else 0.72 if n <= 4 else 0.85)
    ratio = (sp - o['idle']) / j['exp']
    tiny, short = sp < 1.6, sp < 3
    simmin = j.get('simmin', 0.0 if tiny else (0.2 if hot else 0.28) if short else (0.28 if hot else 0.4))
    mosmin = j.get('mosmin', 0.0 if tiny else (2.0 if hot else 2.5) if short else (2.4 if hot else 3.0))
    why = [w for w, bad in (('words', o['acc'] < need or o['lost'] > j.get('lost', 12)), ('length', not 0.5 <= ratio <= (3.2 if n <= 3 else 2.1)),
                            ('pause', o['gap'] > 3.0), ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    # Past a safe level, naturalness and likeness stop competing with the acting.
    s = 6 * min(o['acc'], 0.96) + 0.5 * min(o['mos'], 3.5 if hot else 4.1) + 1.8 * min(o['sim'], 0.55 if hot else 0.7) + j.get('fw', 1.0) * o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.68 - ratio) * 4 + max(0, o['gap'] - 1.2) * 0.6 + (3 if o.get('capped') else 0)
    if o['f0'] and r.get('f0') and not hot and not tiny: s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)


def line(phase, j):
    global last_ref
    start(); r = ref(j.get('voice', j['ref']))
    cap = int(min(800, (j['exp'] * 2.2 + 3) * FPS)); takes, audio = [], {}
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        best = max((x['feel'] for x in good), default=-9)
        if t.get('when') == 'fix' and good: continue
        if t.get('when') == 'push' and good and best >= j.get('floor', -9): continue
        if not t.get('when') and good and i >= j.get('min', 1) and best >= j.get('floor', -9): break
        t0 = time.time(); v = ref(t.get('ref', j['ref']))
        try: a, sr = gen({'input': t['text'], 'voice_ref': v['path'], 'reference_text': v['text'], 'seed': t['seed'], 'options': {'max_tokens': cap, 'text_chunk_size': 900, **t.get('opt', {})}})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start()
            continue
        last_ref = j.get('w', j['ref'])
        o = J.measure(J.rs(a, sr), j['want'], r['emb'], feel=bool(j.get('feel')))
        o['capped'] = bool(o['dur'] * FPS > cap - 4); o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
        if j.get('all'):
            os.makedirs(f'{Q}/out/{phase}', exist_ok=True); put(f"{Q}/out/{phase}/{j['id']}_{i}.flac", flac(*cut(a, sr, o)))
        status(phase=phase, job=j['id'], grp=last_ref, done=DONE[0])
    if not audio:
        if not any('no audio' in x['err'].lower() or 'empty' in x['err'].lower() for x in takes): raise RuntimeError(takes[0]['err'])
        return save(phase, j['id'], None, {'takes': takes, 'best': None, 'w': ME})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    save(phase, j['id'], cut(*audio[b['i']], b), {'takes': takes, 'best': b['i'], 'w': ME})


def version(d):
    try: return hashlib.sha1(b''.join(open(f'{d}/{f}', 'rb').read() for f in ('judge.py', 'booth.py'))).hexdigest()
    except Exception: return None
MINE = version(os.path.dirname(os.path.abspath(__file__)))
def stale():
    v = version(f'{Q}/kit'); return v is not None and v != MINE


def team():
    """Workers heard from lately, and what each holds."""
    now, out, held = time.time(), {ME}, {}
    for f in glob.glob(f'{Q}/status/*.json'):
        w = os.path.basename(f)[:-5]
        if w == ME: continue
        try:
            d = json.load(open(f))
            if now - d['t'] < 900 and d.get('phase') not in ('stopped', 'error', 'setup'):
                out.add(w)
                if d.get('job'): held[w] = d
        except Exception: pass
    return sorted(out), held


def pick(phase, todo):
    ws, held = team()
    busy = {d['job'] for d in held.values() if d.get('phase') == phase}
    theirs = {d.get('grp') for d in held.values()}
    todo = [j for j in todo if j['id'] not in busy]
    if not todo: return None
    grp = lambda j: j.get('w', j['ref'])
    # Stay with one group of lines in one voice, since switching costs a fresh prefill.
    for j in todo:
        if grp(j) == last_ref: return j
    free = [j for j in todo if grp(j) not in theirs]
    if not free: return todo[-1 - zlib.crc32(ME.encode()) % min(4, len(todo))]
    own = {}
    for j in free:
        b = grp(j)
        if b not in own: own[b] = max(ws, key=lambda w: zlib.crc32(f'{w}/{b}'.encode()))
        if own[b] == ME: return j
    return free[zlib.crc32(ME.encode()) % len(free)]


def main():
    os.makedirs(f'{Q}/status', exist_ok=True); status(phase='ready')
    idle = 0; failed = set(); cache = {}
    while not stopped():
        if stale(): halt(); sys.exit(3)
        did = False
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            try:
                mt = os.path.getmtime(pf)
                if cache.get(pf, (0,))[0] != mt: cache[pf] = (mt, json.load(open(pf)))
                jobs = cache[pf][1]
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed]
            j = pick(phase, todo) if todo else None
            if not j: continue
            status(phase=phase, job=j['id'], grp=j.get('w', j['ref']), done=DONE[0], left=len(todo))
            try: line(phase, j); DONE[0] += 1
            except Exception:
                traceback.print_exc(); failed.add((phase, j['id']))
                if len(failed) > 5: status(phase='error', err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
            did = True; break
        if did: idle = 0; continue
        status(phase='idle', done=DONE[0]); idle += 10; time.sleep(10)
        if idle > IDLE and not (os.path.exists(f'{Q}/HOLD') and idle < 5400): break
    halt(); status(phase='stopped', done=DONE[0])


if __name__ == '__main__': main()
