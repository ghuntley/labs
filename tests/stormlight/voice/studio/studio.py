"""Batched Drama 3 studio worker.  python studio.py QUEUE NAME
QUEUE/cfg.json            {lanes, cap, temp, top_p, top_k, tk}
QUEUE/refs/<pack>.tar     <id>.flac or <id>.codes files ; refs.json {id: {text, aro, val, f0, vp}}
QUEUE/jobs/<phase>_<n>.json  {lines: [{id, ref, want, exp, words, feel, takes: [{text, seed, ...}], min}], rounds, all, ...}
QUEUE/out/<job>.tar       <id>.<take>.ogg and log.jsonl
Several workers may share one queue. A file named STOP ends them."""
import glob, hashlib, io, json, os, random, shutil, subprocess, sys, tarfile, threading, time, traceback, urllib.error, urllib.request

Q, ME = sys.argv[1], sys.argv[2]
H = os.environ.get('STUDIO', '/tmp/st'); W = f'{H}/w'
for d in ('refs', 'snap', 'out', 'later'): os.makedirs(f'{W}/{d}', exist_ok=True)
URL = 'http://127.0.0.1:8097'; IDLE = float(os.environ.get('IDLE', 3600))
srv = mode = None; cur = {'claim': None, 'msg': ''}

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)
def put(p, b):
    for i in range(10):
        try:
            with open(p, 'wb') as f: f.write(b if isinstance(b, bytes) else b.encode())
            return
        except OSError: time.sleep(4 * (i + 1))
    raise OSError('cannot write ' + p)
def get(p):
    for i in range(8):
        try: return open(p, 'rb').read()
        except OSError: time.sleep(3 * (i + 1))
    return open(p, 'rb').read()
def rj(p):
    for i in range(6):
        try: return json.loads(get(p))
        except ValueError: time.sleep(3)
    return json.loads(get(p))
def status(m):
    cur['msg'] = m
    try: put(f'{Q}/status/{ME}', time.strftime('%H:%M:%S ') + m + '\n')
    except OSError: pass
def beat():
    while True:
        time.sleep(60)
        try:
            if cur['claim']:
                put(cur['claim'], f'{ME} {time.time()}')
                if cur.get('gen'):
                    tail = [l for l in open(f'{W}/srv.log', errors='replace').readlines()[-30:] if l.startswith('[lanes]')]
                    if tail: put(f'{Q}/status/{ME}', time.strftime('%H:%M:%S ') + cur['msg'] + ' ' + tail[-1])
        except Exception: pass

def halt():
    global srv, mode
    if srv: srv.kill(); srv.wait()
    srv = mode = None
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if 'd3srv' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(2)
    except Exception: pass

def start(m):
    global srv, mode
    if mode == m and srv and srv.poll() is None: return
    halt()
    S = {"moe_cpu_expert_layers": 40, "moe_cpu_expert_mmap": True, "fish_drama3.context_length": 256, "fish_drama3.codec_window_frames": 32,
         "fish_drama3.backbone_prefill_cache_mb": 0, "fish_drama3.tower_prefill_cache_mb": 0}
    json.dump({'host': '127.0.0.1', 'port': 8097, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
               'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/v2.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': S}]}, open(f'{W}/srv.json', 'w'))
    env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
    env['D3_NOCODEC' if m == 'gen' else 'D3_DECODE'] = '1'
    srv = subprocess.Popen([f'{H}/d3srv', '--config', f'{W}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'], stdout=open(f'{W}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
    open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(300):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-800:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); mode = m; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')

def call(job):
    json.dump(job, open(f'{W}/job.json', 'w'))
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {W}/job.json'}).encode(), {'Content-Type': 'application/json'})
    try: urllib.request.urlopen(r, timeout=20000).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:500])
    except Exception as e: raise RuntimeError(f'{e}: ' + open(f'{W}/srv.log', errors='replace').read()[-800:])

def refs_for(ids, O):
    R = rj(f'{Q}/refs/refs.json')
    need = sorted({j for i in ids for j in R[i].get('multi', [i])})
    have = lambda i: os.path.exists(f'{W}/refs/{i}.codes')
    if not all(map(have, need)):
        for f in sorted(os.listdir(f'{Q}/refs')):
            if f.endswith('.tar') and not os.path.exists(f'{W}/refs/.{f}'):
                with tarfile.open(fileobj=io.BytesIO(get(f'{Q}/refs/{f}'))) as t: t.extractall(f'{W}/refs')
                open(f'{W}/refs/.{f}', 'w').close()
    miss = [i for i in need if not have(i)]
    if miss:
        import soundfile as sf
        for i in miss: sf.write(f'{W}/refs/{i}.wav', *sf.read(f'{W}/refs/{i}.flac', dtype='float32'), subtype='PCM_16')
        status(f'encoding {len(miss)} refs'); start('dec')
        call({'log': f'{O}/dec.log', 'refs': {i: {'text': 'x', 'wav': f'{W}/refs/{i}.wav', 'codes': f'{W}/refs/{i}.codes'} for i in miss}})
        for i in miss: os.remove(f'{W}/refs/{i}.wav')
    one = lambda i: {'text': R[i]['text'], 'codes': f'{W}/refs/{i}.codes'}
    return R, {i: [one(j) for j in R[i].get('multi', [i])] for i in ids}

def choose(l, T, rnd, rounds, every=False):
    """Which takes of a line to render in this round."""
    have = {t['i'] for t in T}
    if rnd == 0: return [i for i in range(min(l.get('min', 1), len(l['takes']))) if i not in have]
    if every: return []
    left = [i for i in range(len(l['takes'])) if i not in have]
    good = [t for t in T if t['ok']]
    kind = lambda i: l['takes'][i].get('for', '')
    if good:
        # A usable take that missed its mark earns one more try in the suggested direction.
        want = max(good, key=lambda t: t['score']).get('again')
        return [i for i in left if kind(i) == want][:1] if want and rnd == 1 else []
    why = T[-1].get('why', '') if T else ''
    rank = {'soft': 0, '': 1, 'hard': 2, 'last': 3} if ('quality' in why or 'voice' in why or rnd > 1) else {'': 0, 'soft': 1, 'hard': 2, 'last': 3}
    order = sorted(left, key=lambda i: rank.get(kind(i), 1))
    if rnd == rounds - 1: order = [i for i in left if kind(i) == 'last'] or order
    return order[:l.get('per', 1)]

def work(name, B):
    cfg = rj(f'{Q}/cfg.json'); cfg.update(B.get('cfg', {}))
    O = f'{W}/out/{name}'; os.makedirs(O, exist_ok=True)
    R, refs = refs_for({l['ref'] for l in B['lines']}, O)
    stp = f'{O}/state.json'
    st = json.load(open(stp)) if os.path.exists(stp) else {'takes': {}, 'round': 0, 'stats': []}
    rounds = B.get('rounds', cfg.get('rounds', 3))
    defer = B.get('defer')
    for rnd in range(st['round'], 1 if defer else rounds):
        todo = [(l, i) for l in B['lines'] for i in choose(l, st['takes'].get(l['id'], []), rnd, rounds, B.get('all'))]
        if not todo:
            if rnd: break
            continue
        todo.sort(key=lambda q: (q[0]['ref'], -q[0]['exp']))
        items = []
        for l, i in todo:
            t = l['takes'][i]; cap = int(min(cfg.get('maxcap', 640), (l['exp'] * cfg.get('capx', 2.3) + 2.5) * 21.53))
            it = {'out': f"{O}/{l['id']}.{i}", 'ref': l['ref'], 'max': cap, **{k: v for k, v in t.items() if k in ('text', 'seed', 'temp', 'top_p', 'top_k', 'tk', 'max', 'alt', 'mix', 'mixn')}}
            items.append(it)
        status(f'{name} r{rnd} gen {len(items)}')
        start('gen'); cur['gen'] = True; t0 = time.time()
        job = {k: cfg[k] for k in ('lanes', 'cap', 'temp', 'top_p', 'top_k', 'tk', 'refill', 'maxpre', 'mixn', 'mixtower') if k in cfg}
        call({**job, 'lanes': min(job.get('lanes', 16), sum(2 if 'alt' in it else 1 for it in items)), 'nowav': True, 'log': f'{O}/gen.log', 'refs': refs, 'items': items, 'cache': f'{W}/snap'})
        cur['gen'] = False; tg = time.time() - t0
        G = {}; tot = {}
        for line in open(f'{O}/gen.log'):
            g = json.loads(line)
            if 'out' in g: G[g['out']] = g
            else: tot = {k: round(v) for k, v in g.items()}
        status(f'{name} r{rnd} decode'); start('dec'); t0 = time.time()
        call({'log': f'{O}/dec.log', 'decode': [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if os.path.exists(it['out'] + '.codes')]})
        halt(); td = time.time() - t0
        status(f'{name} r{rnd} listen'); t0 = time.time()
        ev = [{'id': l['id'], 'i': i, 'path': it['out'], 'line': {k: v for k, v in l.items() if k != 'takes'}, 'for': l['takes'][i].get('for', ''), 'ref': R[l['ref']], 'g': G.get(it['out'], {}), 'last': rnd == rounds - 1}
              for (l, i), it in zip(todo, items)]
        json.dump({'ev': ev, 'cfg': cfg, 'all': B.get('all', False), 'vp': B.get('vp', False), 'codes': B.get('codes', False)}, open(f'{O}/ev.json', 'w'))
        subprocess.run([sys.executable, f'{H}/listen.py', f'{O}/ev.json', f'{O}/ev.out'], check=True)
        for r in json.load(open(f'{O}/ev.out')): st['takes'].setdefault(r.pop('id'), []).append(r)
        st['stats'].append({'round': rnd, 'n': len(items), 'gen': round(tg), 'dec': round(td), 'ev': round(time.time() - t0), 'audio': round(sum(G.get(it['out'], {}).get('frames', 0) for it in items) / 21.53), **{k: tot.get(k) for k in ('bb', 'tw', 'pre', 'steps')}})
        log(name, st['stats'][-1]); st['round'] = rnd + 1
        json.dump(st, open(stp + '.t', 'w')); os.replace(stp + '.t', stp)
        for it in items:
            if os.path.exists(it['out'] + '.wav'): os.remove(it['out'] + '.wav')
    halt()
    keep = []
    with open(f'{O}/log.jsonl', 'w') as f:
        f.write(json.dumps({'stats': st['stats'], 'by': ME}) + '\n')
        for l in B['lines']:
            T = st['takes'].get(l['id'], []); good = [t for t in T if os.path.exists(f"{O}/{l['id']}.{t['i']}.ogg")]
            b = max(good, key=lambda t: (t['ok'], t['score'])) if good else None
            f.write(json.dumps({'id': l['id'], 'best': b['i'] if b else None, 'takes': T}) + '\n')
            for t in (good if B.get('all') else [b] if b else []):
                keep.append(f"{l['id']}.{t['i']}.ogg")
                if B.get('codes'): keep.append(f"{l['id']}.{t['i']}.codes")
    with tarfile.open(f'{W}/part.tar', 'w') as t:
        for fn in ['log.jsonl'] + keep: t.add(f'{O}/{fn}', f'{name}/{fn}')
        if B.get('codes'):
            for v in refs.values():
                for r in v: t.add(r['codes'], f"{name}/ref_{os.path.basename(r['codes'])}")
    if defer:
        # Retakes wait here until there are enough to fill the lanes.
        later = []
        for l in B['lines']:
            T = st['takes'].get(l['id'], []); idx = choose(l, T, 1, rounds)
            if not idx: continue
            rest = [i for i in range(len(l['takes'])) if i not in idx and i not in {t['i'] for t in T}]
            ok = any(t['ok'] for t in T)
            order = idx if ok else idx + [i for i in rest if l['takes'][i].get('for') != 'hard']
            later.append({**{k: v for k, v in l.items() if k not in ('min', 'retry', 'per')}, 'takes': [l['takes'][i] for i in order], 'min': len(idx)})
        json.dump(later, open(f'{W}/later/{name}.json', 'w'))
    put(f'{Q}/out/{name}.tar', open(f'{W}/part.tar', 'rb').read()); shutil.rmtree(O)

def backlog():
    L = []
    for f in sorted(glob.glob(f'{W}/later/*.json')): L += json.load(open(f))
    return L

def flush(force=False):
    """Publishes waiting retakes as one shared job, so any worker can take it."""
    L = backlog()
    if not L: return False
    if not force and sum(l['exp'] for l in L) < rj(f'{Q}/cfg.json').get('batch', 600): return False
    name = f"0r_{ME}_{int(time.time())}"
    put(f'{Q}/jobs/{name}.json', json.dumps({'lines': L, 'rounds': 3}))
    for f in glob.glob(f'{W}/later/*.json'): os.remove(f)
    return True

def stamp():
    try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py'))) + str(os.path.getsize(f'{Q}/kit/d3srv')).encode()).hexdigest()
    except OSError: return None
def fresh(p, ttl=420):
    try:
        who, ts = open(p).read().split(); return who != ME and time.time() - float(ts) < ttl
    except Exception: return False

def main():
    halt(); st = stamp(); idle = time.time(); fails = {}; status('ready')
    threading.Thread(target=beat, daemon=True).start()
    while not os.path.exists(f'{Q}/STOP'):
        if stamp() not in (None, st): halt(); sys.exit(3)
        try:
            names = os.listdir(f'{Q}/out'); done = {n[:-4] for n in names if n.endswith('.tar')}; claims = {n[:-6] for n in names if n.endswith('.claim')}
            jobs = sorted(n[:-5] for n in os.listdir(f'{Q}/jobs') if n.endswith('.json'))
        except OSError: time.sleep(10); continue
        todo = [j for j in jobs if j not in done and fails.get(j, 0) < 2 and not (j in claims and fresh(f'{Q}/out/{j}.claim'))]
        if not todo:
            if flush(True): continue
            try: lim = json.load(open(f'{Q}/cfg.json')).get('idle', IDLE)
            except Exception: lim = IDLE
            if time.time() - idle > lim: break
            status('idle'); time.sleep(15); continue
        mine = [j for j in todo if os.path.isdir(f'{W}/out/{j}')]
        ph = todo[0].split('_')[0]; j = mine[0] if mine else random.choice([j for j in todo if j.split('_')[0] == ph][:24])
        cp = f'{Q}/out/{j}.claim'; put(cp, f'{ME} {time.time()}'); time.sleep(5)
        try:
            if open(cp).read().split()[0] != ME: continue
        except (OSError, IndexError): continue
        cur['claim'] = cp
        try:
            t0 = time.time(); work(j, rj(f'{Q}/jobs/{j}.json')); cur['claim'] = None
            status(f'{j} done in {time.time() - t0:.0f}s'); idle = time.time()
            flush()
            for s in glob.glob(f'{W}/snap/*'): os.remove(s)
        except Exception:
            cur['claim'] = None; cur['gen'] = False; halt()
            fails[j] = fails.get(j, 0) + 1; put(f'{Q}/status/{ME}.{j}.err', traceback.format_exc()); status(f'{j} failed'); time.sleep(10)
            try: os.remove(cp)
            except OSError: pass
    halt(); status('exit')

main()
