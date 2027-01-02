# Performs queued lines with Fish Audio Drama 3, listens to every take and keeps the best.
#
#   python studio.py QUEUE WORKER WORKERS        (studio.sh installs everything and runs this)
#
# QUEUE/refs/<voice>.wav + refs.json   {voice: {text, A, V, f0}}
# QUEUE/jobs/<phase>.json              lists of jobs; phases run in name order
# QUEUE/out/<phase>/<id>.flac, .json   the chosen take and what was heard in every take
# QUEUE/tune.json                      optional overrides of TUNE
# A STOP file in QUEUE ends every worker. Editing the scripts in QUEUE/kit reloads them.
#
# Design job: {id, kind: 'design', text, design, seed, lang}
# Line job:   {id, voice, want: [spellings], exp, words, feel: {a, v, emo, avoid, live}, hot,
#              takes: [{text, seed, opt, ref}], min, floor, keep}
#              or {id, voice, segs: [{want, exp, words, feel, takes, gap, mood, ...}]} performed piece by piece
import glob, hashlib, io, json, math, os, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request
import numpy as np, soundfile as sf
import listen as L

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
H = os.environ.get('STUDIO', '/tmp/dcc-studio'); W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True); os.makedirs(W + '/cache', exist_ok=True)
PORT = 8095; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('STUDIO_IDLE', 5400))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
           'fish_drama3.reference_cache_slots': 16}
TUNE = dict(sim=0.4, sim_soft=0.25, mos=2.8, mos_soft=2.4, reach_a=0.25, reach_v=0.2, gap=3.5, join=0.28, floor=0.0, cap=2.0, hot_k=0.6, feel_k=1.4, rush=19.5)
srv = kind = None
barren = 0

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

def read(path, default=None):
    try: return json.load(open(path))
    except Exception: return default

# ---------------------------------------------------------------- the model server
def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try: srv.wait(20)
        except Exception: srv.kill(); srv.wait()
    srv = kind = None
barren = 0

def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None: return
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    if k == 'design': m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/design.gguf', 'task': 'vdes', 'mode': 'offline'}
    else: m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': {**SESSION, **read(f'{Q}/session.json', {})}}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if k == 'drama' and 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')

def gen(body, timeout=1200):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=timeout).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    except Exception: halt(); raise
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr

REFS = {}
def ref(v):
    if v not in REFS:
        meta = json.load(open(f'{Q}/refs/refs.json'))[v]
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = dict(meta, path=p, spk=L.speaker(L.load(p)))
    return REFS[v]

def flac(a, sr):
    b = io.BytesIO(); sf.write(b, a, sr, format='FLAC'); return b.getvalue()

def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None: put(f'{d}/{jid}.flac', flac(*audio))
    put(f'{d}/{jid}.json', json.dumps(meta).encode())

# ---------------------------------------------------------------- judging
def rest(r):
    """Where this voice sits when speaking plainly: halfway between its reference and the average voice,
    pulled toward what its own takes have sounded like."""
    seen = r.setdefault('seen', [])
    A, V = 0.5 * r.get('A', 0.45) + 0.5 * 0.45, 0.5 * r.get('V', 0.42) + 0.5 * 0.42
    if seen:
        k = min(0.7, len(seen) / 12)
        A = (1 - k) * A + k * float(np.mean([s[0] for s in seen])); V = (1 - k) * V + k * float(np.mean([s[1] for s in seen]))
    return A, V

def feeling(o, f, r):
    """How well a take lands on the intended feeling, about -1.5..1.2."""
    if not f or o['speech'] < 0.8: return 0.0
    def off(x, base, want, reach):
        e = x - min(0.92, max(0.12, base + want * reach))
        over = abs(want) > 0.2 and e * want > 0   # falling short costs more than going too far
        return abs(e) * (0.25 if over else 1.0)
    A, V = rest(r)
    s = -min(1, max(0, off(o['A'], A, f.get('a', 0), TUNE['reach_a']) - 0.03) * 3.5)
    s -= 0.4 * min(1, max(0, off(o['V'], V, f.get('v', 0), TUNE['reach_v']) - 0.03) * 3)
    emo = o.get('emo', {})
    if f.get('emo'): s += 0.6 * min(1, sum(emo.get(e, 0) for e in f['emo']))
    if f.get('avoid'): s -= 0.4 * min(1, sum(emo.get(e, 0) for e in f['avoid']))
    if f.get('live'): s += 0.3 * min(o['rng'], 12) / 12
    if f.get('hush'): s += 0.8 * max(0, 0.6 - o['voiced'])
    return s

def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    tol = j.get('tol', 0.5 if w <= 2 else 0.3 if w <= 4 else 0.2 if w <= 8 else 0.15)
    ratio = (sp - o['idle']) / j['exp']
    tiny, soft = sp < 1.6, sp < 3 or j.get('hot')
    simmin = j.get('simmin', 0.0 if tiny else TUNE['sim_soft' if soft else 'sim'])
    mosmin = j.get('mosmin', 0.0 if tiny else min(TUNE['mos_soft' if soft else 'mos'], r.get('mos', 4.5) - 0.9))
    cps = len(j['want'][0]) / max(0.1, sp - o['idle']) if w > 6 and not j.get('hot') else 0
    why = [n for n, bad in (('words', o['miss'] > tol or o['lost'] > j.get('lost', 13)), ('length', not (0.3 if w <= 4 else 0.45) <= ratio <= (3.5 if w <= 3 else 2.3)), ('rushed', cps > TUNE['rush']),
                            ('pause', o['gap'] > TUNE['gap']), ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    # shouting and whispering pull every voice away from its reference, so feeling counts for more there
    k = TUNE['hot_k'] if j.get('hot') else 1.0
    s = -8 * o['miss'] + k * (0.4 * min(o['mos'], 4.5) + 1.5 * min(o['sim'], 0.6)) + TUNE['feel_k'] * o['feel']
    s -= max(0, cps - TUNE['rush'] + 2) * 0.25
    s -= max(0, ratio - 1.6) * 2 + max(0, 0.6 - ratio) * 4 + max(0, o['gap'] - 1.5) * 0.5 + (3 if o.get('capped') else 0)
    if o['f0'] and r.get('f0') and not j.get('hot'): s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)

# ---------------------------------------------------------------- jobs
def design(phase, j):
    start('design')
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': j.get('lang', 'English'), 'seed': j['seed'], 'max_tokens': 400})
    o = L.listen(L.to16(a, sr), [j['text']], asr=j.get('lang', 'English') == 'English')
    if 'spk' in o: o['spk'] = [round(float(v), 4) for v in o['spk']]
    save(phase, j['id'], (a, sr), o); log(j['id'], o['speech'], o['mos'], o['f0'])

def crop(a, sr, lead=0.04, tail=0.12):
    s = L.shape(L.to16(a, sr))
    if not s['speech']: return a
    y = a[int(max(0, s['t0'] - lead) * sr):int((s['t1'] + tail) * sr)].copy()
    n = min(len(y) // 4, int(0.012 * sr)); y[:n] *= np.linspace(0, 1, n); y[-n:] *= np.linspace(1, 0, n)
    return y

def perform(j, t, r):
    cap = int(min(700, (j['exp'] * TUNE['cap'] + 2.5) * 21.5))
    a, sr = gen({'input': t['text'], 'voice_ref': r['path'], 'reference_text': r['text'], 'seed': t['seed'],
                 'options': {'max_tokens': cap, 'text_chunk_size': 700, **t.get('opt', {})}}, 240 + cap)
    return a, sr, len(a) / sr * 21.5 > cap - 4

def best_of(jid, j, r):
    """Performs takes until one is good enough. -> (takes, best take, audio by take)"""
    takes, audio = [], {}
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= j.get('min', 1) and (max(x['feel'] for x in good) >= j.get('floor', -9) + TUNE['floor'] or i >= max(2, j.get('min', 1))): break
        t0 = time.time()
        try: a, sr, capped = perform(j, t, ref(t['ref']) if t.get('ref') else r)
        except Exception as e:
            log('failed', jid, e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv is None or srv.poll() is not None: start('drama')
            continue
        o = L.listen(L.to16(a, sr), j['want'], r['spk'], asr=not j.get('noasr'))
        # running on in silence after every word was said is harmless
        o['capped'] = bool(capped) and not (o['miss'] < 0.05 and o['dur'] - o['t1'] > 1.0 and not j.get('noasr')); o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr)
        log(jid, j.get('voice', ''), i, f"miss={o['miss']} sim={o['sim']} mos={o['mos']} A={o['A']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio: return takes, None, audio
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    f = j.get('feel') or {}
    if b['ok'] and b['speech'] > 1.5:
        r.setdefault('seen', []).append((b['A'] - f.get('a', 0) * TUNE['reach_a'], b['V'] - f.get('v', 0) * TUNE['reach_v']))
    return takes, b, audio

def line(phase, j):
    global barren
    start('drama'); r = ref(j['voice'])
    if 'segs' in j:
        out, meta, at, sr = [], [], 0.0, 44100
        for k, g in enumerate(j['segs']):
            takes, b, audio = best_of(f"{j['id']}.{k}", {**g, 'voice': j['voice']}, r)
            meta.append({'takes': takes, 'best': b['i'] if b else None, 'mood': g.get('mood')})
            if b is None: out = None; break
            a, sr = audio[b['i']]; a = crop(a, sr)
            if out: z = np.zeros(int(sr * g.get('gap', TUNE['join'])), np.float32); out.append(z); at += len(z) / sr
            meta[-1]['at'] = [round(at, 3), round(at + len(a) / sr, 3)]; at += len(a) / sr; out.append(a)
        if out is None: return nothing(phase, j, {'segs': meta, 'takes': meta[-1]['takes'], 'best': None, 'w': ME})
        barren = 0
        return save(phase, j['id'], (np.concatenate(out), sr), {'segs': meta, 'best': 0, 'w': ME})
    takes, b, audio = best_of(j['id'], j, r)
    if b is None: return nothing(phase, j, {'takes': takes, 'best': None, 'w': ME})
    barren = 0
    if j.get('keep'):
        os.makedirs(f'{Q}/out/{phase}', exist_ok=True)
        for i, (a, sr) in audio.items():
            if i != b['i']: put(f"{Q}/out/{phase}/{j['id']}.{i}.flac", flac(a, sr))
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})

def nothing(phase, j, meta):
    global barren
    barren += 1
    if barren >= 3: status(phase='stopped', err=meta['takes'][-1].get('err')); halt(); sys.exit(5)
    save(phase, j['id'], None, meta)

def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception: return None

def others():
    """What the other live workers are doing."""
    out = {}
    for f in glob.glob(f'{Q}/status/*.json'):
        w = os.path.basename(f)[:-5]; s = read(f, {})
        if w.isdigit() and int(w) != ME and s.get('phase') != 'stopped' and time.time() - s.get('t', 0) < 1200: out[int(w)] = s
    return out

LAST = [None]
def share(todo, phase):
    """The next jobs for this worker. Jobs come in runs of one voice; each worker holds a run
    until it is done, so workers can join and leave whenever they like."""
    crew = others()
    held = {s.get('run') for s in crew.values() if s.get('phase') == phase}
    lost = {s.get('run') for w, s in crew.items() if s.get('phase') == phase and w < ME}
    runs = {}
    for j in todo: runs.setdefault(j.get('run', j.get('voice', j['id'])), []).append(j)
    if LAST[0] in runs and LAST[0] not in lost: return LAST[0], runs[LAST[0]]
    free = [r for r in runs if r not in held]
    if free:
        # spread out workers that start together
        rank = sum(1 for w, s in crew.items() if w < ME and s.get('phase') != phase)
        r = free[min(rank, len(free) - 1)]; LAST[0] = r; return r, runs[r]
    r = max(runs, key=lambda r: len(runs[r]))   # everything is held: help from the far end of the longest run
    return r, runs[r][:0:-1][:2]

def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp(); idle = done = 0; failed = set()
    changed = lambda: stamp() not in (None, st)
    status(phase='starting', done=0)
    while not os.path.exists(f'{Q}/STOP'):
        did = False
        TUNE.update(read(f'{Q}/tune.json', {}))
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            jobs = read(pf)
            if not jobs: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            cast = read(f'{Q}/refs/refs.json', {})
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (j.get('kind') == 'design' or j['voice'] in cast or j['voice'] in REFS)]
            if not todo: continue
            run, mine = share(todo, phase)
            for j in mine[:6]:
                if os.path.exists(f"{d}/{j['id']}.json"): continue
                if os.path.exists(f'{Q}/STOP'): break
                if changed(): halt(); sys.exit(3)
                status(phase=phase, run=run, job=j['id'], done=done, left=len(todo))
                try: (design if j.get('kind') == 'design' else line)(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6: status(phase='stopped', err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
            if did: break
        if did: idle = 0; continue
        if changed(): halt(); sys.exit(3)
        status(phase='idle', done=done); idle += 15; time.sleep(15)
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)

if __name__ == '__main__': main()
